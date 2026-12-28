import { lookupReadingText } from '../core/dictionary/reading-lookup';
import { configuredSelectionTerm } from '../core/dictionary/document-lookup';
import { savedReadingReference } from '../core/dictionary/vocabulary-reference';
import { listVocabularyEntries, normalizeVocabularyKey, vocabularyRecords, VOCABULARY_BOOK_STORAGE_KEY } from '../core/dictionary/vocabulary-repository';
import { isLexicalLookupCandidate } from '../core/translation/lexical-lookup';
import { effectiveSettingsGlossary } from '../core/settings/glossary-profiles';
import { translationResearchField } from '../core/settings/purpose-preferences';
import type { ExtensionSettings } from '../core/settings/schema';
import { settingsFromStorage } from '../core/settings/repository';
import { t, msg } from '../core/i18n/ui-language';
import { bindVocabularyButton } from './vocabulary-button';
import { lookupSourceLabel } from './translation-timing';
import { lookupTarget } from '../core/dictionary/lookup-language';
import {
  isSupportedTargetLanguage,
  supportedTargetLanguageLabel,
  type SupportedTargetLanguage,
} from '../core/language/supported-target-languages';
import type { QuickTranslateTextResponse, RuntimeMessage } from '../core/messaging/messages';
import { translationErrorMessage, type SettingsFocus } from '../core/messaging/user-facing-error';
import type { LexicalLookup } from '../core/translation/types';
import { normalizeLatexForClipboard } from './latex-copy';
import { speakLocalLookup } from './local-speech';
import { renderTranslationContent } from './translation-content';

export interface QuickLookupBoxOptions {
  host: HTMLElement;
  hasSetupAction?: () => boolean;
  getTargetLanguage: () => SupportedTargetLanguage;
  onOpenSettings: (focus?: SettingsFocus) => void;
}

const QUICK_LOOKUP_STYLE_ID = 'pi-quick-lookup-style';
const QUICK_LOOKUP_CSS = `
.quick-lookup-host { display:grid; gap:6px; margin:8px 0 0; min-width:0; }
.pi-quick-lookup-form { display:flex; align-items:center; gap:4px; min-width:0; padding:3px 4px 3px 10px; border:1px solid color-mix(in srgb, var(--pi-line) 90%, transparent); border-radius:var(--pi-radius); background:var(--pi-surface); transition:border-color .14s ease,background-color .14s ease,box-shadow .14s ease; }
.pi-quick-lookup-form:focus-within { border-color:var(--pi-focus); background:var(--pi-surface); box-shadow:0 0 0 2px color-mix(in srgb, var(--pi-focus) 14%, transparent); }
.pi-quick-lookup-input { flex:1 1 0%; width:auto; min-width:48px; min-height:28px; height:28px; margin:0; padding:0; border:0!important; outline:none!important; box-shadow:none!important; background:transparent!important; color:var(--pi-text); font:12.5px/1.4 var(--pi-font); }
.pi-quick-lookup-input::-webkit-search-cancel-button { -webkit-appearance:none; appearance:none; }
.pi-quick-lookup-input::placeholder { color:var(--pi-muted); }
.pi-quick-lookup-clear { flex:0 0 auto; display:grid; place-items:center; width:22px; height:22px; min-height:22px; padding:0; border:0; border-radius:50%; background:transparent; color:var(--pi-muted); font-size:14px; line-height:1; cursor:pointer; }
.pi-quick-lookup-clear[hidden] { display:none; }
.pi-quick-lookup-clear:hover { color:var(--pi-text); background:var(--pi-subtle); }
.pi-quick-lookup-submit { flex:0 0 auto; width:auto; min-height:26px; padding:3px 10px; border:0; border-radius:calc(var(--pi-radius) - 2px); color:var(--pi-muted); background:transparent; font-size:12px; font-weight:550; cursor:pointer; white-space:nowrap; transition:background-color .12s ease,color .12s ease; }
.pi-quick-lookup-form:has(.pi-quick-lookup-input:not(:placeholder-shown)) .pi-quick-lookup-submit { color:var(--pi-primary-text); background:var(--pi-primary); }
.pi-quick-lookup-form:has(.pi-quick-lookup-input:not(:placeholder-shown)) .pi-quick-lookup-submit:hover:not(:disabled) { background:var(--pi-primary-hover); color:var(--pi-primary-text); }
.pi-quick-lookup-submit:hover:not(:disabled) { color:var(--pi-text); background:var(--pi-hover); }
.pi-quick-lookup-result { display:grid; gap:6px; min-width:0; padding:10px 11px; border:1px solid color-mix(in srgb, var(--pi-line) 82%, transparent); border-radius:var(--pi-radius); background:var(--pi-surface); font-size:12.5px; line-height:1.55; }
.pi-quick-lookup-result[hidden] { display:none; }
.pi-quick-lookup-head { display:flex; flex-wrap:wrap; align-items:center; gap:6px; min-width:0; color:var(--pi-muted); font-size:11.5px; }
.pi-quick-lookup-dismiss { margin-left:auto; display:grid; place-items:center; width:22px; height:22px; min-height:22px; padding:0; border:0; border-radius:5px; background:transparent; color:var(--pi-muted); font-size:15px; line-height:1; cursor:pointer; }
.pi-quick-lookup-dismiss:hover { background:var(--pi-subtle); color:var(--pi-text); }
.pi-quick-lookup-badge { display:inline-flex; align-items:center; padding:0; border-radius:0; background:transparent; color:var(--pi-muted); font-weight:550; font-size:11.5px; }
.pi-quick-lookup-phonetic { font-family:ui-sans-serif,system-ui,-apple-system,sans-serif; color:var(--pi-muted); }
.pi-quick-lookup-pos { color:var(--pi-muted); font-style:italic; font-weight:500; }
.pi-quick-lookup-body { min-width:0; color:var(--pi-text); overflow-wrap:anywhere; white-space:pre-wrap; max-height:180px; overflow:auto; scrollbar-width:auto; }
.pi-quick-lookup-body::-webkit-scrollbar { width:5px; height:5px; }
.pi-quick-lookup-body::-webkit-scrollbar-track { background:transparent; }
.pi-quick-lookup-body::-webkit-scrollbar-thumb { border-radius:999px; background:color-mix(in srgb, var(--pi-muted) 28%, transparent); }
.pi-quick-lookup-body::-webkit-scrollbar-button { display:none; width:0; height:0; }
.pi-quick-lookup-extra { min-width:0; font-size:12px; color:var(--pi-muted); }
.pi-quick-lookup-extra > summary { width:fit-content; padding:2px 0; cursor:pointer; font:inherit; }
.pi-quick-lookup-extra > summary:hover { color:var(--pi-text); }
.pi-quick-lookup-extra > summary:focus-visible { outline:2px solid var(--pi-focus); outline-offset:1px; }
.pi-quick-lookup-senses { display:grid; gap:3px; margin:3px 0 0; padding:0; list-style:none; overflow-wrap:anywhere; }
.pi-quick-lookup-senses b { color:var(--pi-text); margin-right:4px; }
.pi-quick-lookup-saved { color:var(--pi-muted); font-size:12px; overflow-wrap:anywhere; }
.pi-quick-lookup-actions { display:flex; flex-wrap:wrap; align-items:center; gap:2px; padding-top:4px; margin-left:-5px; border-top:0; }
.pi-quick-lookup-actions button { width:auto; min-height:24px; padding:2px 6px; border:0; border-radius:6px; background:transparent; color:var(--pi-muted); font-size:11.5px; font-weight:500; cursor:pointer; }
.pi-quick-lookup-actions button.pi-ql-icon-btn { display:inline-grid; place-items:center; width:26px; height:26px; min-height:26px; padding:0; }
.pi-quick-lookup-actions button.pi-ql-icon-btn[data-copied="true"] { color:var(--pi-success); }
.pi-quick-lookup-actions button.pi-ql-icon-btn.active { color:var(--pi-primary); }
.pi-quick-lookup-actions svg { width:14.5px; height:14.5px; fill:none; stroke:currentColor; stroke-width:1.75; stroke-linecap:round; stroke-linejoin:round; }
.pi-quick-lookup-actions button:hover { color:var(--pi-text); background:var(--pi-subtle); }
.pi-quick-lookup-unavailable { font-size:12px; color:var(--pi-muted); line-height:1.55; }
.pi-quick-lookup-actions .pi-quick-lookup-error { flex-basis:100%; overflow-wrap:anywhere; }
.pi-quick-lookup-error { color:var(--pi-danger, #b4233b); font-size:12px; }
`;

const QL_ICON_COPY = '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>';
const QL_ICON_CHECK = '<path d="M5 12.5 9.5 17 19 7.5"/>';
const QL_ICON_SPEAK = '<path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 6a8.5 8.5 0 0 1 0 12"/>';

function quickLookupSvg(doc: Document, paths: string): SVGSVGElement {
  const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = paths;
  return svg;
}

function ensureQuickLookupStyle(doc: Document): void {
  if (doc.getElementById(QUICK_LOOKUP_STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = QUICK_LOOKUP_STYLE_ID;
  style.textContent = QUICK_LOOKUP_CSS;
  doc.head.append(style);
}

export function bindQuickLookupBox(options: QuickLookupBoxOptions): {
  refreshPreview: () => void;
  syncTarget: () => void;
  seedSettings: (settings: ExtensionSettings) => void;
  focus: () => void;
} {
  const doc = options.host.ownerDocument;
  ensureQuickLookupStyle(doc);

  const form = doc.createElement('form');
  form.className = 'pi-quick-lookup-form';
  const input = doc.createElement('input');
  input.id = 'quick-lookup-input';
  input.className = 'pi-quick-lookup-input';
  input.type = 'search';
  input.maxLength = 2000;
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.placeholder = t('输入单词或句子查词 / 互译…');
  input.ariaLabel = t('输入单词或句子查词与互译');

  const clearBtn = doc.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'pi-quick-lookup-clear';
  clearBtn.textContent = '×';
  clearBtn.title = clearBtn.ariaLabel = t('清空输入');
  clearBtn.hidden = true;

  const submit = doc.createElement('button');
  submit.id = 'quick-lookup-submit';
  submit.className = 'pi-quick-lookup-submit';
  submit.type = 'submit';
  submit.textContent = t('翻译');

  const panel = doc.createElement('div');
  panel.id = 'quick-lookup-result';
  panel.className = 'pi-quick-lookup-result';
  panel.hidden = true;
  panel.setAttribute('aria-live', 'polite');

  form.append(input, clearBtn, submit);
  options.host.replaceChildren(form, panel);

  const syncClearButton = () => {
    clearBtn.hidden = input.value.length === 0;
  };
  input.addEventListener('input', syncClearButton);
  clearBtn.addEventListener('click', () => {
    activeEpoch += 1;
    previewing = false;
    input.value = '';
    syncClearButton();
    panel.hidden = true;
    panel.replaceChildren();
    input.focus({ preventScroll: true });
  });

  let activeEpoch = 0;
  let activeLanguage = options.getTargetLanguage();
  let previewSettings: {
    glossary: ReturnType<typeof effectiveSettingsGlossary>;
    field: string | undefined;
    sourceLanguage: string;
    contentMode: ExtensionSettings['contentMode'];
  } | undefined;
  let previewing = false;
  let hasSettingsEvent = false;
  let savedTimer: number | undefined;

  function syncPreviewSettings(settings: ExtensionSettings | undefined) {
    // Only the saved default scheme belongs to an independent lookup.
    // Preserve the text, focus and completed API response across other edits.
    let next: typeof previewSettings;
    if (settings) {
      next = { glossary: effectiveSettingsGlossary(settings),
        field: translationResearchField(settings.purposePreferences),
        sourceLanguage: settings.sourceLanguage, contentMode: settings.contentMode };
    }
    const changed = JSON.stringify(next) !== JSON.stringify(previewSettings);
    previewSettings = next;
    if (changed && previewing && input.value.trim()) refreshPreview();
  }

  function renderLexicalCard(input: {
    sourceWord: string;
    primaryMeaning: string;
    lexical?: LexicalLookup;
    target: SupportedTargetLanguage;
    badge: string;
    showSetupButton?: boolean;
    onSaved?: () => void;
  }): void {
    panel.hidden = false;
    panel.replaceChildren();

    const head = doc.createElement('div');
    head.className = 'pi-quick-lookup-head';
    const badge = doc.createElement('span');
    badge.className = 'pi-quick-lookup-badge';
    badge.textContent = input.badge;
    head.append(badge);

    if (input.lexical?.pronunciation) {
      const phonetic = doc.createElement('span');
      phonetic.className = 'pi-quick-lookup-phonetic';
      phonetic.textContent = input.lexical.pronunciation;
      head.append(phonetic);
    }
    if (input.lexical?.partOfSpeech) {
      const pos = doc.createElement('span');
      pos.className = 'pi-quick-lookup-pos';
      pos.textContent = input.lexical.partOfSpeech;
      head.append(pos);
    }
    const dismiss = doc.createElement('button');
    dismiss.type = 'button';
    dismiss.className = 'pi-quick-lookup-dismiss';
    dismiss.textContent = '×';
    dismiss.title = dismiss.ariaLabel = t('收起查词结果');
    dismiss.addEventListener('click', () => {
      activeEpoch += 1;
      previewing = false;
      form.reset();
      syncClearButton();
      panel.hidden = true;
      panel.replaceChildren();
    });
    head.append(dismiss);
    panel.append(head);

    const body = doc.createElement('div');
    body.className = 'pi-quick-lookup-body';
    void renderTranslationContent(body, input.primaryMeaning, true);
    panel.append(body);

    const extra = input.lexical?.senses.filter(sense => sense.meaning.trim() !== input.primaryMeaning.trim()).slice(0,3);
    if (extra?.length) {
      const details = doc.createElement('details');
      details.className = 'pi-quick-lookup-extra';
      const summary = doc.createElement('summary');
      summary.textContent = msg`补充释义（${extra.length}）`;
      const list = doc.createElement('ul');
      list.className = 'pi-quick-lookup-senses';
      for (const sense of extra) {
        const li = doc.createElement('li');
        if (sense.partOfSpeech) {
          const b = doc.createElement('b');
          b.textContent = sense.partOfSpeech;
          li.append(b);
        }
        li.append(doc.createTextNode(sense.meaning));
        list.append(li);
      }
      details.append(summary,list);
      panel.append(details);
    }

    const actions = doc.createElement('div');
    actions.className = 'pi-quick-lookup-actions';
    panel.append(actions);

    const copy = doc.createElement('button');
    copy.type = 'button';
    copy.className = 'pi-quick-lookup-copy pi-ql-icon-btn';
    copy.title = copy.ariaLabel = t('复制');
    copy.append(quickLookupSvg(doc, QL_ICON_COPY));
    let copyReset = 0;
    copy.addEventListener('click', () => {
      void navigator.clipboard.writeText(normalizeLatexForClipboard(input.primaryMeaning)).then(() => {
        window.clearTimeout(copyReset);
        copy.dataset.copied = 'true';
        copy.title = copy.ariaLabel = t('已复制');
        copy.replaceChildren(quickLookupSvg(doc, QL_ICON_CHECK));
        copyReset = window.setTimeout(() => {
          delete copy.dataset.copied;
          copy.title = copy.ariaLabel = t('复制');
          copy.replaceChildren(quickLookupSvg(doc, QL_ICON_COPY));
        }, 1500);
      }).catch(() => undefined);
    });
    actions.append(copy);

    if (/^[A-Za-z][A-Za-z'’ \u2010\u2011-]{0,63}$/u.test(input.sourceWord) &&
        isLexicalLookupCandidate({text:input.sourceWord,contentMode:'plain'})) {
      const speak = doc.createElement('button');
      speak.type = 'button';
      speak.className = 'pi-ql-icon-btn';
      speak.title = speak.ariaLabel = t('朗读');
      speak.append(quickLookupSvg(doc, QL_ICON_SPEAK));
      const message = doc.createElement('div');
      message.className = 'pi-quick-lookup-unavailable';
      message.setAttribute('role','status');
      message.hidden = true;
      speak.addEventListener('click', () => {
        message.hidden = speakLocalLookup(input.sourceWord, previewSettings?.sourceLanguage);
        message.textContent = message.hidden ? '' : t('未找到可用的本机语音');
      });
      actions.append(speak);
      panel.append(message);
    }

    const isVocabCandidate =
      Boolean(input.lexical) ||
      (/^[A-Za-z][A-Za-z0-9' -]{0,47}$/u.test(input.sourceWord) &&
        input.sourceWord.trim().split(/\s+/u).length <= 4);
    if (isVocabCandidate) {
      const vocabBtn = doc.createElement('button');
      vocabBtn.type = 'button';
      vocabBtn.className = 'pi-quick-lookup-vocab pi-ql-icon-btn';
      vocabBtn.dataset.iconOnly = 'true';
      const issue = doc.createElement('span');
      issue.className = 'pi-quick-lookup-error';
      issue.setAttribute('role','status');
      issue.hidden = true;
      bindVocabularyButton(vocabBtn,{
        word:input.sourceWord,meaning:input.primaryMeaning,targetLanguage:input.target,
        pronunciation:input.lexical?.pronunciation,partOfSpeech:input.lexical?.partOfSpeech,
      },(message,error)=>{
        issue.hidden = !error;
        issue.textContent = error ? message : '';
      }, undefined, input.onSaved);
      actions.append(vocabBtn, issue);
    }

    if (input.showSetupButton && !options.hasSetupAction?.()) {
      const setup = doc.createElement('button');
      setup.type = 'button';
      setup.textContent = t('配置 API');
      setup.addEventListener('click', () => options.onOpenSettings('api'));
      actions.append(setup);
    }

  }

  // The independent lookup lives in an extension page. Read the matching
  // sense locally and never add book contents to a translation request.
  async function showSaved(raw: string, target: SupportedTargetLanguage, epoch: number, primary?: string) {
    if (epoch !== activeEpoch || !isLexicalLookupCandidate({text:raw,contentMode:previewSettings?.contentMode ?? 'auto'})) return false;
    const entries = await listVocabularyEntries().catch(() => undefined);
    if (epoch !== activeEpoch || !entries) return false;
    const key = normalizeVocabularyKey(raw);
    const group = entries.find(item=>item.key===key);
    const reference = group && savedReadingReference(vocabularyRecords(group), raw, target);
    if (!reference || reference.meaning.trim() === primary?.trim()) return false;
    if (!primary) {
      renderLexicalCard({sourceWord: raw, target, primaryMeaning: reference.meaning,
        lexical: {senses:[]}, badge: t('收藏参考')});
    } else {
      const hint = doc.createElement('div');
      hint.className = 'pi-quick-lookup-saved';
      hint.textContent = msg`生词本 · ${reference.meaning}`;
      panel.querySelector('.pi-quick-lookup-saved')?.remove();
      panel.querySelector('.pi-quick-lookup-body')?.after(hint);
    }
    return true;
  }

  function refreshPreview(): void {
    window.clearTimeout(savedTimer);
    previewing = true;
    const raw = input.value.trim();
    // Every edit (including a miss, target change or clear) supersedes the previous request.
    activeEpoch += 1;
    activeLanguage = options.getTargetLanguage();
    submit.disabled = false;
    panel.removeAttribute('aria-busy');
    panel.hidden = true;
    panel.replaceChildren();
    if (!raw) return;
    const effectiveTarget = lookupTarget(raw, activeLanguage);
    const query = {
      text: raw, targetLanguage: effectiveTarget,
      sourceLanguage: activeLanguage !== effectiveTarget ? 'auto' : previewSettings?.sourceLanguage ?? 'auto',
      contentMode: previewSettings?.contentMode ?? 'auto',
    } as const;
    const term = configuredSelectionTerm(query, previewSettings?.glossary ?? []);
    const offline = lookupReadingText(query, { researchField: previewSettings?.field });
    const epoch = activeEpoch;
    const checkSaved = () => {
      if (epoch !== activeEpoch || !['auto', 'en'].includes(query.sourceLanguage)) return;
      savedTimer = window.setTimeout(() => { void showSaved(raw, effectiveTarget, epoch, term?.target ?? offline?.primaryMeaning); }, 150);
    };
    if (term || offline) {
      const lemma = offline && offline.lemma !== offline.word.toLowerCase() ? offline.lemma : undefined;
      renderLexicalCard({
        sourceWord: raw,
        primaryMeaning: term?.target ?? offline!.primaryMeaning,
        onSaved: checkSaved,
        lexical: term ? { senses: !lemma && offline ? offline.lexicalLookup.senses : [] } : offline!.lexicalLookup,
        target: effectiveTarget,
        badge: lookupSourceLabel(term ? { offlineEngine: 'glossary' } : {
          offlineEngine: 'lexicon', lookupBasis: offline?.basis,
          ...(lemma ? { lookupLemma: lemma } : {}),
        }),
      });
    } else checkSaved();
  }

  async function runTranslate(): Promise<void> {
    const raw = input.value.trim();
    if (!raw) {
      refreshPreview();
      return;
    }
    if (submit.disabled) return;
    window.clearTimeout(savedTimer);
    previewing = false;
    const epoch = ++activeEpoch;
    const requestedTarget = isSupportedTargetLanguage(options.getTargetLanguage())
      ? options.getTargetLanguage()
      : 'zh-CN';
    activeLanguage = requestedTarget;
    submit.disabled = true;
    panel.setAttribute('aria-busy', 'true');
    if (panel.hidden) {
      panel.hidden = false;
      panel.textContent = t('正在翻译…');
    }
    try {
      const response = (await browser.runtime.sendMessage({
        type: 'QUICK_TRANSLATE_TEXT',
        payload: {
          requestId: crypto.randomUUID(),
          text: raw,
          targetLanguage: requestedTarget,
        },
      } satisfies RuntimeMessage)) as QuickTranslateTextResponse;
      if (epoch !== activeEpoch) return;
      if (!response.ok) {
        if (response.error.code === 'NO_API_KEY' &&
            ['auto','en'].includes(previewSettings?.sourceLanguage ?? 'auto') &&
            await showSaved(raw, lookupTarget(raw,requestedTarget),epoch)) {
          previewing = true;
          return;
        }
        if (epoch !== activeEpoch) return;
        panel.hidden = false;
        panel.replaceChildren();
        const err = doc.createElement('div');
        err.className = 'pi-quick-lookup-error';
        if (response.error.code === 'NO_API_KEY') {
          err.className = 'pi-quick-lookup-unavailable';
          err.textContent = t('这段文字需要翻译 API。');
        } else {
          err.textContent = translationErrorMessage(response.error.code, response.error.message);
        }
        panel.append(err);
        if (!options.hasSetupAction?.() &&
            (response.error.code === 'NO_API_KEY' || response.error.code === 'API_PERMISSION_REQUIRED')) {
          const actions = doc.createElement('div');
          actions.className = 'pi-quick-lookup-actions';
          const setup = doc.createElement('button');
          setup.type = 'button';
          setup.textContent = t('配置 API');
          setup.addEventListener('click', () => options.onOpenSettings('api'));
          actions.append(setup);
          panel.append(actions);
        }
        return;
      }
      const { result, effectiveTargetLanguage, autoReversed } = response.data;
      previewing = result.offlineEngine === 'lexicon' || result.offlineEngine === 'glossary';
      const badge = result.offlineEngine || result.offlineFallback
        ? lookupSourceLabel(result)
        : autoReversed
          ? msg`自动互译 → ${supportedTargetLanguageLabel(effectiveTargetLanguage)}`
          : supportedTargetLanguageLabel(effectiveTargetLanguage);
      renderLexicalCard({
        sourceWord: raw,
        primaryMeaning: result.translatedText,
        ...(result.lexicalLookup ? { lexical: result.lexicalLookup } : {}),
        target: effectiveTargetLanguage,
        badge,
        ...(previewing && ['auto','en'].includes(previewSettings?.sourceLanguage ?? 'auto')
          ? {onSaved: () => { void showSaved(raw, effectiveTargetLanguage, epoch, result.translatedText); }} : {}),
        showSetupButton: Boolean(result.offlineFallback),
      });
    } catch (error) {
      if (epoch !== activeEpoch) return;
      panel.hidden = false;
      panel.replaceChildren();
      const err = doc.createElement('div');
      err.className = 'pi-quick-lookup-error';
      err.textContent = error instanceof Error ? error.message : t('翻译失败，请重试。');
      panel.append(err);
    } finally {
      if (epoch === activeEpoch) {
        submit.disabled = false;
        panel.removeAttribute('aria-busy');
      }
    }
  }

  input.addEventListener('input', refreshPreview);
  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.extensionSettings) {
      // Events are ordered. A late initial get() must not replace this value.
      hasSettingsEvent = true;
      try { syncPreviewSettings(settingsFromStorage(changes.extensionSettings.newValue)); }
      catch { syncPreviewSettings(undefined); }
    }
    if (changes[VOCABULARY_BOOK_STORAGE_KEY] && previewing && input.value.trim()) {
      const focused = doc.activeElement?.classList.contains('pi-quick-lookup-vocab');
      refreshPreview();
      if (focused) panel.querySelector<HTMLElement>('.pi-quick-lookup-vocab')?.focus({preventScroll: true});
    }
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void runTranslate();
  });

  return {
    refreshPreview,
    seedSettings: settings => { if (!hasSettingsEvent) syncPreviewSettings(settings); },
    syncTarget: () => { if (activeLanguage !== options.getTargetLanguage()) refreshPreview() },
    focus: () => input.focus(),
  };
}
