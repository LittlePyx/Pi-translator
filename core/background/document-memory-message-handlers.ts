import {
  listWebExcerpts,
  removeWebExcerpt,
  saveWebExcerpt,
  webExcerptPageUrl,
} from '../content/web-excerpt-repository';
import { lookupTarget } from '../dictionary/lookup-language';
import {
  inspectVocabularySource,
  safeWordSourceUrl,
  setVocabularySaved,
  vocabularyStatus,
} from '../dictionary/vocabulary-repository';
import { documentIdentity } from '../document/document-identity';
import {
  clearDocumentMemory,
  confirmDocumentTerm,
  dismissDocumentTermCandidate,
  DocumentTermCapacityError,
  getDocumentMemory,
  listDocumentTermSources,
  removeDocumentTerm,
  resolveDocumentReview,
  reuseDocumentTerms,
  upsertDocumentTerm,
} from '../document/document-memory-repository';
import { DocumentTermReuseError } from '../document/term-provenance';
import { initializeUiLanguage } from '../i18n/ui-language';
import { toTranslationError, TranslationError } from '../messaging/errors';
import type {
  QuickTranslateTextResponse,
  TranslateRuntimeResponse,
} from '../messaging/messages';
import {
  documentGlossarySelection,
  GENERAL_GLOSSARY_ID,
  glossaryDocumentId,
} from '../settings/glossary-profiles';
import { getSettings, mutateSettings } from '../settings/repository';
import { isInjectableWebUrl } from '../settings/site-access';
import type { TranslateRequest } from '../translation/types';
import type { RuntimeMessageHandlers } from './runtime-message-router';
import { errorResponse } from './runtime-response';

// Real tab IDs are non-negative. Only simultaneous extension documents need
// separate slots. Reuse idle slots so the tab lifecycle table stays bounded.
const quickLookupSlots = new Map<number, { document: string }>();

function beginQuickLookup(document: string) {
  let slot = -9001;
  for (const [id, value] of quickLookupSlots) {
    if (value.document === document) {
      slot = id;
      break;
    }
  }
  while (quickLookupSlots.has(slot) && quickLookupSlots.get(slot)?.document !== document) {
    slot -= 1;
  }
  const owner = { document };
  quickLookupSlots.set(slot, owner);
  const current = () => quickLookupSlots.get(slot) === owner;
  return {
    slot,
    current,
    release: () => {
      if (current()) quickLookupSlots.delete(slot);
    },
  };
}

function termMemoryErrorResponse(error: unknown) {
  return errorResponse(
    new TranslationError(
      'INVALID_RESPONSE',
      error instanceof DocumentTermCapacityError
        ? '本文术语表已满（最多 100 条），请先在本文侧栏中整理术语。'
        : error instanceof DocumentTermReuseError
          ? error.message
          : '本机术语读取或保存失败，请检查容量后刷新；现有记录未改变。',
    ),
  );
}

export interface DocumentMemoryMessageHandlerDependencies {
  translateTransientLookup: (
    request: TranslateRequest,
    slot: number,
  ) => Promise<TranslateRuntimeResponse>;
}

export function createDocumentMemoryMessageHandlers(
  deps: DocumentMemoryMessageHandlerDependencies,
): RuntimeMessageHandlers {
  const handleVocabulary = async (
    message: Parameters<NonNullable<RuntimeMessageHandlers['SET_VOCABULARY_SAVED']>>[0] |
      Parameters<NonNullable<RuntimeMessageHandlers['PREVIEW_VOCABULARY_SOURCE']>>[0],
    sender: Browser.runtime.MessageSender,
  ) => {
    try {
      const extension = sender.url?.startsWith(browser.runtime.getURL('/'));
      const web = sender.tab?.id !== undefined && sender.url && isInjectableWebUrl(sender.url);
      if (!extension && !web) throw new Error('请从翻译结果中操作生词本。');
      const {entry} = message.payload;
      if (!extension && (
        entry.origin?.kind === 'pdf' ||
        (entry.sourceUrl && safeWordSourceUrl(sender.url) !== safeWordSourceUrl(entry.sourceUrl)) ||
        (entry.documentId && entry.documentId !== documentIdentity({pageUrl:sender.url ?? ''}).documentId)
      )) throw new Error('网页来源已变化，请重新划词。');
      // Only the library can remove an entry. Reject toggles from older content
      // scripts that are still alive during an extension upgrade.
      if (message.type === 'SET_VOCABULARY_SAVED' && message.payload.saved !== true) {
        throw new Error('请在生词本中移除词条。');
      }
      const data = message.type === 'PREVIEW_VOCABULARY_SOURCE'
        ? await inspectVocabularySource(entry)
        : await setVocabularySaved(entry, true, message.payload.version);
      return {ok:true as const, data};
    } catch (error) {
      return errorResponse(new TranslationError('UNKNOWN_ERROR',
        error instanceof Error ? error.message : '生词本保存失败，请重试。', true));
    }
  };
  const handleDocumentGlossary = async (
    message: Extract<
      Parameters<NonNullable<RuntimeMessageHandlers['GET_DOCUMENT_GLOSSARY']>>[0]
      | Parameters<NonNullable<RuntimeMessageHandlers['SET_DOCUMENT_GLOSSARY']>>[0],
      { type: 'GET_DOCUMENT_GLOSSARY' | 'SET_DOCUMENT_GLOSSARY' }
    >,
    sender: Browser.runtime.MessageSender,
  ) => {
    const locator = message.payload;
    if (
      !locator ||
      typeof locator.pageUrl !== 'string' ||
      locator.pageUrl.length > 9000 ||
      (locator.documentId !== undefined && typeof locator.documentId !== 'string')
    ) {
      throw new Error('文档地址无效。');
    }
    if (
      sender.url &&
      !sender.url.startsWith(browser.runtime.getURL('')) &&
      documentIdentity({ pageUrl: sender.url }).documentId !==
        documentIdentity({ pageUrl: locator.pageUrl }).documentId
    ) {
      throw new Error('术语方案与当前页面不匹配。');
    }
    const identity = {
      ...documentIdentity(locator),
      documentId: glossaryDocumentId(locator, documentIdentity(locator).documentId),
    };
    if (message.type === 'GET_DOCUMENT_GLOSSARY') {
      return {
        ok: true as const,
        data: documentGlossarySelection(
          await getSettings(),
          identity.documentId,
          message.payload.evidenceText ?? '',
        ),
      };
    }
    const { profileId, expectedId, expectedSuggestion } = message.payload;
    const result = await mutateSettings((settings) => {
      const current = settings.documentGlossaryProfiles?.[identity.documentId] ?? '';
      if (current !== expectedId) {
        throw new TranslationError('INVALID_RESPONSE', '另一窗口已更改本文方案，请重新打开后再选择。');
      }
      if (expectedSuggestion) {
        const latest = documentGlossarySelection(
          settings,
          identity.documentId,
          expectedSuggestion.evidenceText,
        );
        if (
          latest.defaultId !== expectedSuggestion.defaultId ||
          latest.suggestion?.profileId !== profileId ||
          latest.suggestion.profileSnapshot !== expectedSuggestion.profileSnapshot
        ) {
          throw new TranslationError(
            'INVALID_RESPONSE',
            '本文推荐已变化，请核对最新建议；草稿仍保留。',
          );
        }
      }
      if (
        typeof profileId !== 'string' ||
        (profileId !== '' &&
          profileId !== GENERAL_GLOSSARY_ID &&
          !settings.glossaryProfiles?.some((p) => p.id === profileId))
      ) {
        throw new Error('该术语方案已不存在，请重新打开后选择。');
      }
      const bindings = { ...settings.documentGlossaryProfiles };
      if (profileId) bindings[identity.documentId] = profileId;
      else delete bindings[identity.documentId];
      if (Object.keys(bindings).length > 400) {
        throw new Error('本文术语方案记录已达 400 份，请先将不用的文档改为跟随默认方案。');
      }
      const next = { ...settings, documentGlossaryProfiles: bindings };
      return {
        nextSettings: current === profileId ? null : next,
        value: documentGlossarySelection(next, identity.documentId),
      };
    });
    return { ok: true as const, data: result.value };
  };

  const handleWebExcerpts = async (
    request: Extract<
      | Parameters<NonNullable<RuntimeMessageHandlers['GET_WEB_EXCERPTS']>>[0]
      | Parameters<NonNullable<RuntimeMessageHandlers['SAVE_WEB_EXCERPT']>>[0]
      | Parameters<NonNullable<RuntimeMessageHandlers['REMOVE_WEB_EXCERPT']>>[0],
      { type: 'GET_WEB_EXCERPTS' | 'SAVE_WEB_EXCERPT' | 'REMOVE_WEB_EXCERPT' }
    >,
    sender: Browser.runtime.MessageSender,
  ) => {
    if (!request.payload || typeof request.payload.pageUrl !== 'string') {
      throw new Error('网页地址无效。');
    }
    const url = webExcerptPageUrl(request.payload.pageUrl);
    if (
      sender.url &&
      !sender.url.startsWith(browser.runtime.getURL('')) &&
      webExcerptPageUrl(sender.url) !== url
    ) {
      throw new Error('网页摘录与当前页面不匹配。');
    }
    if (request.type === 'SAVE_WEB_EXCERPT') {
      if (!request.payload.excerpt || webExcerptPageUrl(request.payload.excerpt.pageUrl) !== url) {
        throw new Error('网页摘录来源不匹配。');
      }
      try {
        await saveWebExcerpt(request.payload.excerpt);
      } catch (error) {
        if (error instanceof TranslationError && error.code === 'REQUEST_ABORTED') {
          const excerpts = await listWebExcerpts(url);
          const anchor = JSON.stringify(request.payload.excerpt.anchor);
          const existing = excerpts.find(
            (item) =>
              item.markerId !== request.payload.excerpt.markerId &&
              JSON.stringify(item.anchor) === anchor,
          );
          if (existing) {
            return { ok: true as const, data: { excerpts, existingMarkerId: existing.markerId } };
          }
        }
        throw error;
      }
    } else if (request.type === 'REMOVE_WEB_EXCERPT') {
      if (typeof request.payload.markerId !== 'string') throw new Error('摘录标识无效。');
      await removeWebExcerpt(url, request.payload.markerId);
    }
    return { ok: true as const, data: { excerpts: await listWebExcerpts(url) } };
  };

  return {
    GET_DOCUMENT_GLOSSARY: (message, sender) =>
      handleDocumentGlossary(message, sender).catch((error: unknown) => errorResponse(error)),
    SET_DOCUMENT_GLOSSARY: (message, sender) =>
      handleDocumentGlossary(message, sender).catch((error: unknown) => errorResponse(error)),
    GET_DOCUMENT_MEMORY: (message) =>
      getDocumentMemory(documentIdentity(message.payload))
        .then((memory) => ({ ok: true as const, data: { memory } }))
        .catch((error: unknown) => errorResponse(error)),
    LIST_DOCUMENT_TERM_SOURCES: (message, sender) =>
      (async () => {
        if (
          !sender.url?.startsWith(browser.runtime.getURL('/pdf.html')) ||
          !message.payload ||
          typeof message.payload.pageUrl !== 'string'
        ) {
          throw new Error('请从 PDF 阅读器选择要复用的词条。');
        }
        const identity = documentIdentity(message.payload);
        return {
          ok: true as const,
          data: { sources: await listDocumentTermSources(identity, message.payload.targetLanguage, message.payload.pdfLibraryId) },
        };
      })().catch((error: unknown) => termMemoryErrorResponse(error)),
    REUSE_DOCUMENT_TERMS: (message, sender) =>
      (async () => {
        if (
          !sender.url?.startsWith(browser.runtime.getURL('/pdf.html')) ||
          !message.payload ||
          typeof message.payload.pageUrl !== 'string'
        ) {
          throw new Error('请从 PDF 阅读器选择要复用的词条。');
        }
        const identity = documentIdentity(message.payload);
        return {
          ok: true as const,
          data: {
            memory: await reuseDocumentTerms(
              identity,
              message.payload.context,
              message.payload.targetLanguage,
              message.payload.selections,
              message.payload.pdfLibraryId,
            ),
          },
        };
      })().catch((error: unknown) => termMemoryErrorResponse(error)),
    GET_WEB_EXCERPTS: (message, sender) =>
      handleWebExcerpts(message, sender).catch((error: unknown) => errorResponse(error)),
    SAVE_WEB_EXCERPT: (message, sender) =>
      handleWebExcerpts(message, sender).catch((error: unknown) => errorResponse(error)),
    REMOVE_WEB_EXCERPT: (message, sender) =>
      handleWebExcerpts(message, sender).catch((error: unknown) => errorResponse(error)),
    CONFIRM_DOCUMENT_TERM: (message) =>
      confirmDocumentTerm(documentIdentity(message.payload), message.payload.candidateId)
        .then((memory) => ({ ok: true as const, data: { memory } }))
        .catch((error: unknown) => termMemoryErrorResponse(error)),
    UPSERT_DOCUMENT_TERM: (message, sender) =>
      upsertDocumentTerm(documentIdentity(message.payload), message.payload.term,
        sender?.url?.startsWith(browser.runtime.getURL('/pdf.html')) ? message.payload.pdfLibraryId : undefined)
        .then((memory) => ({ ok: true as const, data: { memory } }))
        .catch((error: unknown) => termMemoryErrorResponse(error)),
    REMOVE_DOCUMENT_TERM: (message) =>
      removeDocumentTerm(documentIdentity(message.payload), message.payload.termId, message.payload.expectedVersion)
        .then((memory) => ({ ok: true as const, data: { memory } }))
        .catch((error: unknown) => termMemoryErrorResponse(error)),
    DISMISS_DOCUMENT_TERM_CANDIDATE: (message) =>
      dismissDocumentTermCandidate(documentIdentity(message.payload), message.payload.candidateId)
        .then((memory) => ({ ok: true as const, data: { memory } }))
        .catch((error: unknown) => errorResponse(error)),
    RESOLVE_DOCUMENT_REVIEW: (message) =>
      resolveDocumentReview(documentIdentity(message.payload), message.payload.reviewId)
        .then((memory) => ({ ok: true as const, data: { memory } }))
        .catch((error: unknown) => errorResponse(error)),
    CLEAR_DOCUMENT_MEMORY: (message) =>
      clearDocumentMemory(documentIdentity(message.payload))
        .then((memory) => ({ ok: true as const, data: { memory } }))
        .catch((error: unknown) => errorResponse(error)),
    GET_VOCABULARY_STATUS: (message, sender) =>
      (async () => {
        const extension = sender.url?.startsWith(browser.runtime.getURL('/'));
        const web = Boolean(
          sender.tab?.id !== undefined && sender.url && isInjectableWebUrl(sender.url),
        );
        if (!extension && !web) throw new Error('请从翻译结果中操作生词本。');
        return { ok: true as const, data: await vocabularyStatus(message.payload.word) };
      })().catch((error: unknown) =>
        errorResponse(
          new TranslationError(
            'UNKNOWN_ERROR',
            error instanceof Error ? error.message : '生词本保存失败，请重试。',
            true,
          ),
        ),
      ),
    PREVIEW_VOCABULARY_SOURCE: handleVocabulary,
    SET_VOCABULARY_SAVED: handleVocabulary,
    QUICK_TRANSLATE_TEXT: (message, sender) => {
      const extensionOrigin = browser.runtime.getURL('/');
      if (!sender.url?.startsWith(extensionOrigin)) {
        return Promise.resolve(
          errorResponse(
            new TranslationError('UNSUPPORTED_PAGE', '快速查词请求必须来自扩展面板。', false),
          ),
        );
      }
      const senderDocId =
        (sender as { documentId?: string }).documentId ??
        (sender.tab?.id !== undefined ? `tab:${sender.tab.id}` : message.payload.requestId);
      const lookup = beginQuickLookup(senderDocId);
      return (async (): Promise<QuickTranslateTextResponse> => {
        await initializeUiLanguage();
        const settings = await getSettings();
        if (!lookup.current()) {
          return errorResponse(
            new TranslationError('REQUEST_ABORTED', 'The request was replaced.', false),
          );
        }
        const cleanText = message.payload.text.trim();
        const requestedTarget = message.payload.targetLanguage;
        const effectiveTargetLanguage = lookupTarget(cleanText, requestedTarget);
        const autoReversed = effectiveTargetLanguage !== requestedTarget;
        const translated = await deps.translateTransientLookup(
          {
            requestId: message.payload.requestId,
            text: cleanText,
            sourceLanguage: autoReversed ? 'auto' : settings.sourceLanguage,
            targetLanguage: effectiveTargetLanguage,
            style: settings.style,
            contentMode: settings.contentMode,
            pageUrl: 'chrome-extension://pi-quick-lookup/',
          },
          lookup.slot,
        );
        if (!translated.ok) return translated;
        return {
          ok: true,
          data: {
            result: translated.data.result,
            effectiveTargetLanguage,
            autoReversed,
          },
        };
      })()
        .catch((error: unknown) => errorResponse(toTranslationError(error)))
        .finally(lookup.release);
    },
  };
}
