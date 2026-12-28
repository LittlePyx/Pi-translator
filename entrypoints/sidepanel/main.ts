import {setCopyStateLabel} from '../../ui/copy-feedback';
import {bindTheme} from '../../ui/theme';
import {createCommandPalette, type CommandPaletteItem} from '../../ui/command-palette';
import {
  createBilingualStyleCommands,
  createPaletteCommands,
  createReadingPresetCommands,
  createThemeCommands,
} from '../../core/app/command-registry';
import {
  createProfileSwitchCommands,
  summarizeSwitchableProfiles,
  type SwitchableProfileSummary,
} from '../../core/app/profile-switcher';
import { activateApiProfile, getSettings as getSidepanelSettings } from '../../core/settings/repository';
import { detectActiveReadingPreset } from '../../core/settings/reading-presets';
import { t, msg, initializeUiLanguage, localizeUiDocument } from '../../core/i18n/ui-language';
import { browserBrandCopy, browserExtensionDetailsUrl, currentBrowserBrand } from '../../core/platform/browser-brand';
import {openPassageExplanation,resultPassageInput} from '../../ui/passage-explanation';
import {bindActionHints} from '../../ui/action-feedback';
import {bindActionGuide} from '../../ui/action-guide';
import {bindQuickLookupBox} from '../../ui/quick-lookup-box';
import {bindVocabularyButton, dismissVocabularyChoices, releaseVocabularyButton} from '../../ui/vocabulary-button';
import {safeWordSourceUrl,type SaveVocabularyInput} from '../../core/dictionary/vocabulary-repository';
import { bindAnchoredMenus } from '../../ui/anchored-menu';
import {correctionTermSuggestions,deduplicateCorrectionTerms} from '../../core/translation/correction-term-suggestions';
import {renderCorrectionTermSuggestions,renderCorrectionTermReadFailure,watchCorrectionTerms} from '../../ui/correction-term-suggestions';
import {SIDEBAR_EDIT_PORT} from '../../core/messaging/messages';
import type {
  OpenOptionsPageResponse,
  BilingualPageExportResponse,
  BilingualPageStateResponse,
  PdfSidePanelSession,
  RuntimeMessage,
  RuntimeResponse,
  SettingsRecoveryRequest,
  TranslationSessionResult,
} from '../../core/messaging/messages';
import type {
  TranslationCorrectionTermInput,
  TranslationHistoryEntry,
  TranslationMemoryScope,
} from '../../core/translation/types';
import {
  translationCorrectionErrorMessage,
  translationErrorMessage,
  translationErrorRecovery,
  type SettingsFocus,
  type TranslationProviderRole,
} from '../../core/messaging/user-facing-error';
import {
  edgePdfSourceUrl,
  isEdgeNativePdfContext,
  parsePdfSourceUrl,
  pdfInitialPage,
  pdfPermissionPattern,
} from '../../core/pdf/source';
import {
  createLatestRequestGate,
  isSamePdfSidePanelSession,
} from '../../core/pdf/sidepanel-session';
import type { TextApiState } from '../../core/settings/text-api-state';
import { readTextApiState } from '../../ui/text-api-state';
import { API_KEYS_STORAGE_KEY, getSettings } from '../../core/settings/repository';
import {
  isInjectableWebUrl,
  isOverleafProjectUrl,
  VISIBLE_TAB_CAPTURE_PERMISSION,
} from '../../core/settings/site-access';
import { containsRenderableLatex } from '../../core/translation/latex-display';
import { normalizeVisionLatexText } from '../../core/translation/formula-output-validation';
import {
  renderTranslationContent,
  renderTranslationContents,
  type TranslationContentTarget,
  type TranslationRenderPerformance,
} from '../../ui/translation-content';
import {
  shouldFollowStreamPreview,
  TranslationProgressFeedbackController,
  type TranslationProgressFeedback,
  type TranslationProgressIdentity,
  type TranslationProgressStage,
} from '../../ui/translation-progress-feedback';
import { normalizeLatexForClipboard } from '../../ui/latex-copy';
import { translationCompletionStatus, lookupSourceLabel, isPersonalLookup } from '../../ui/translation-timing';
import {
  applyManualCorrection,
  createManualCorrectionDraft,
  createManualCorrectionSession,
  ManualCorrectionError,
  type ManualCorrectionEdit,
} from '../../core/translation/manual-correction';
import { lookupSpeechLanguage, selectLocalSpeechVoice } from '../../ui/local-speech';
import {
  getTranslationHistory,
  TRANSLATION_HISTORY_STORAGE_KEY,
} from '../../core/translation/history-repository';
import {
  isSupportedTargetLanguage,
  supportedTargetLanguageLabel,
  type SupportedTargetLanguage,
} from '../../core/language/supported-target-languages';
import {
  bilingualPageDisplayMode,
  bilingualPageLanguageSwitchConfirmation,
  EMPTY_BILINGUAL_PAGE_STATE,
  normalizeBilingualPageStyle,
  type BilingualPageAction,
  type BilingualPageDisplayMode,
  type BilingualPageState,
} from '../../core/translation/bilingual-page';
import {
  documentTranslationDownload,
  triggerDocumentTranslationDownload,
  type DocumentTranslationExportFormat,
} from '../../core/translation/document-export';

async function startUi(): Promise<void> {
  await initializeUiLanguage();
  localizeUiDocument();
  bindTheme(document);
  bindActionHints();
  bindActionGuide(document,['.panel-menu'],[
    {label:t('复制译文'),selector:'#copy'},
    {label:t('修正'),selector:'#correct'},
    {label:t('原文'),selector:'#source-text'},
    {label:t('框选网页'),selector:'#start-web-region'},
    {label:t('用 Pi 打开'),selector:'#open-pi-reader'},
    {label:t('设置'),selector:'#open-settings'},
  ]);


function element<T extends HTMLElement>(id: string): T {
  const value = document.getElementById(id);
  if (!value) throw new Error(`Missing side panel element #${id}`);
  return value as T;
}

const emptyState = element<HTMLElement>('empty-state');
const emptyTitle = element<HTMLElement>('empty-title');
const emptyDescription = element<HTMLElement>('empty-description');
const emptyAction = element<HTMLButtonElement>('empty-action');
const emptySetup = element<HTMLButtonElement>('empty-setup');
let setupRevision = 0;
let textApiState: TextApiState | undefined;

function syncLookupSetup(session: PdfSidePanelSession | null | undefined) {
  const ready = textApiState === 'ready';
  lookupSetup.hidden = !session?.result?.offlineFallback || (ready && viewingWebHistory);
  lookupSetup.disabled = ready && (targetLanguagePending || session?.status !== 'complete' ||
    translationText.classList.contains('correction-mode'));
  lookupSetup.textContent = ready ? t('用 API 翻译') : textApiState === 'api-permission' ? t('授权接口') : t('配置 API');
}

async function syncSetupActions() {
  const revision = ++setupRevision;
  const access = await readTextApiState();
  if (revision !== setupRevision || !access) return;
  textApiState = access;
  emptySetup.hidden = access === 'ready';
  emptySetup.textContent = access === 'api-permission' ? t('授权接口') : t('配置翻译 API');
  syncLookupSetup(currentSession);
  if (!currentSession && emptyContext.kind === 'web') {
    emptyTitle.textContent = access !== 'ready' ? t('网页划词翻译') : t('浏览器侧栏已就绪');
  }
}
const emptyStatus = element<HTMLElement>('empty-status');
const appSubtitle = element<HTMLElement>('app-subtitle');
const appHeader = document.querySelector<HTMLElement>('.app-header')!;
const continuousTranslationToggle = element<HTMLButtonElement>('continuous-translation-toggle');
const continuousTranslationLabel = element<HTMLElement>('continuous-translation-label');
const startWebRegion = element<HTMLButtonElement>('start-web-region');
const startWebRegionLabel = element<HTMLElement>('start-web-region-label');
const bilingualPageControl = element<HTMLElement>('bilingual-page-control');
const bilingualPageStatus = element<HTMLElement>('bilingual-page-status');
const bilingualReview = document.createElement('button');
bilingualReview.id = 'bilingual-page-review';
bilingualReview.type = 'button';
const translatedPrefix = document.createTextNode('');
const bilingualPageProgress = element<HTMLElement>('bilingual-page-progress');
const bilingualPageRetention = element<HTMLElement>('bilingual-page-retention');
const bilingualPageRetentionStatus = element<HTMLElement>('bilingual-page-retention-status');
const bilingualPageRetentionManage = element<HTMLButtonElement>('bilingual-page-retention-manage');
const bilingualPageRetentionToggle = element<HTMLInputElement>('bilingual-page-retention-toggle');
const bilingualPagePrimary = element<HTMLButtonElement>('bilingual-page-primary');
const bilingualPageScope = element<HTMLButtonElement>('bilingual-page-scope');
const bilingualPageInspect = element<HTMLButtonElement>('bilingual-page-inspect');
const bilingualPageDisplayControl = element<HTMLElement>('bilingual-page-display-control');
const bilingualPageDisplay = element<HTMLSelectElement>('bilingual-page-display');
const bilingualPageStyle = element<HTMLSelectElement>('bilingual-page-style');
const bilingualPageCopyMenu = element<HTMLDetailsElement>('bilingual-page-copy-menu');
const bilingualPageCopyTranslation = element<HTMLButtonElement>(
  'bilingual-page-copy-translation',
);
const bilingualPageCopyBilingual = element<HTMLButtonElement>(
  'bilingual-page-copy-bilingual',
);
const bilingualPageDownloadTranslation = element<HTMLButtonElement>(
  'bilingual-page-download-translation',
);
const bilingualPageDownloadBilingual = element<HTMLButtonElement>(
  'bilingual-page-download-bilingual',
);
const bilingualPageDownloadHtml = element<HTMLButtonElement>('bilingual-page-download-html');
const bilingualPageCopyFeedback = element<HTMLElement>('bilingual-page-copy-feedback');
const bilingualPageClear = element<HTMLButtonElement>('bilingual-page-clear');
const bilingualPageLanguage = element<HTMLSelectElement>('bilingual-page-language');
const bilingualPageLanguageConfirmation = element<HTMLElement>(
  'bilingual-page-language-confirmation',
);
const bilingualPageLanguageMessage = element<HTMLElement>('bilingual-page-language-message');
const bilingualPageLanguageCancel = element<HTMLButtonElement>('bilingual-page-language-cancel');
const bilingualPageLanguageConfirm = element<HTMLButtonElement>('bilingual-page-language-confirm');
const sessionSection = element<HTMLElement>('session');
const sourceKindLabel = element<HTMLElement>('source-kind-label');
const sourceLabel = element<HTMLElement>('source-label');
const sourceSection = element<HTMLElement>('source-section');
const sourceText = element<HTMLElement>('source-text');
const sourceToggle = element<HTMLButtonElement>('source-toggle');
const translationState = element<HTMLElement>('translation-state');
const translationHeading = element<HTMLElement>('translation-heading');
const targetLanguageControl = element<HTMLElement>('target-language-control');
const targetLanguage = element<HTMLSelectElement>('target-language');
const resultSection = element<HTMLElement>('result-section');
const stopTranslation = element<HTMLButtonElement>('stop-translation');
const translationText = element<HTMLElement>('translation-text');
const lexicalLookup = element<HTMLElement>('lexical-lookup');
const lexicalPronunciation = element<HTMLElement>('lexical-pronunciation');
const lexicalPartOfSpeech = element<HTMLElement>('lexical-part-of-speech');
const lexicalSenses = element<HTMLElement>('lexical-senses');
const lexicalDetails = element<HTMLDetailsElement>('lexical-details');
const lexicalSummary = element<HTMLElement>('lexical-summary');
const speakSource = element<HTMLButtonElement>('speak-source');
const saveVocabularyWord = element<HTMLButtonElement>('save-vocabulary-word');
const errorMessage = element<HTMLElement>('error-message');
const translationViewSwitch = element<HTMLElement>('translation-view-switch');
const translationViewFull = element<HTMLButtonElement>('translation-view-full');
const translationViewAligned = element<HTMLButtonElement>('translation-view-aligned');
const formulaView = element<HTMLButtonElement>('formula-view');
const progressTrack = element<HTMLElement>('progress-track');
const errorActions = element<HTMLElement>('error-actions');
const retry = element<HTMLButtonElement>('retry');
const copy = element<HTMLButtonElement>('copy');
const copyFeedback = element<HTMLElement>('copy-feedback');
const correct = element<HTMLButtonElement>('correct');
const explainPassageButton=document.createElement('button');explainPassageButton.type='button';explainPassageButton.textContent=t('解释本段');explainPassageButton.hidden=true;element<HTMLElement>('panel-assistance-actions').append(explainPassageButton);
const correctionUndo = element<HTMLElement>('correction-undo');
const correctionUndoMessage = element<HTMLElement>('correction-undo-message');
const undoCorrection = element<HTMLButtonElement>('undo-correction');
const readingNavigation = element<HTMLElement>('reading-navigation');
const readingProgress = element<HTMLOutputElement>('reading-progress');
const readingTop = element<HTMLButtonElement>('reading-top');
const readingBottom = element<HTMLButtonElement>('reading-bottom');
const status = element<HTMLElement>('status');
const sessionActions = element<HTMLElement>('session-actions');
const openPiReader = element<HTMLButtonElement>('open-pi-reader');
const webHistoryNavigation = element<HTMLElement>('web-history-navigation');
const webHistoryOlder = element<HTMLButtonElement>('web-history-older');
const webHistoryCounter = element<HTMLOutputElement>('web-history-counter');
const webHistoryNewer = element<HTMLButtonElement>('web-history-newer');
const readerHintText = element<HTMLElement>('reader-hint-text');
const pdfReaderGuideAction = element<HTMLButtonElement>('pdf-reader-guide-action');
const nativePdfReaderTip = element<HTMLElement>('native-pdf-reader-tip');
const nativePdfReaderTipDismiss = element<HTMLButtonElement>('native-pdf-reader-tip-dismiss');
const webSidebarSwitch = element<HTMLButtonElement>('web-sidebar-switch');
const openSettings = element<HTMLButtonElement>('open-settings');
const lookupSetup = element<HTMLButtonElement>('lookup-setup');
const errorSettings = element<HTMLButtonElement>('error-settings');
const pdfAccessAlert = element<HTMLElement>('pdf-access-alert');
const pdfAccessTitle = element<HTMLElement>('pdf-access-title');
const pdfAccessMessage = element<HTMLElement>('pdf-access-message');
const pdfAccessSteps = element<HTMLOListElement>('pdf-access-steps');
const openExtensionManagement = element<HTMLButtonElement>('open-extension-management');
const retryPdfAccess = element<HTMLButtonElement>('retry-pdf-access');

let activeTabId: number | undefined;
let activeWindowId: number | undefined;
let activeTabUrl: string | undefined;
let currentSession: PdfSidePanelSession | undefined;
const nativePdfTipDismissedKey = 'nativePdfReaderGuideDismissedV1';
const pdfReaderUsedKey = 'featureDiscoveryV1:completed:pdf-reader';
let nativePdfTipAllowed = false;
let nativePdfTipRevision = 0;

function syncNativePdfReaderTip(): void {
  const session = currentSession;
  nativePdfReaderTip.hidden = !nativePdfTipAllowed || !session || session.sourceKind === 'web'
    || session.status !== 'complete' || !parsePdfSourceUrl(session.pageUrl)
    || session.providerContext?.role === 'vision'
    || translationText.classList.contains('correction-mode');
}
let latestWebSession: PdfSidePanelSession | undefined;
let webHistory: TranslationHistoryEntry[] = [];
let webHistoryIndex = 0;
let webHistoryLimit = 5;
let webHistoryLoadRevision = 0;
let viewingWebHistory = false;
type SidePanelEmptyContext =
  | { kind: 'loading' }
  | { kind: 'pdf'; sourceUrl?: string; pageNumber?: number }
  | { kind: 'web' }
  | { kind: 'other' };
let emptyContext: SidePanelEmptyContext = { kind: 'loading' };
let emptyContextRevision = 0;
let autoRenderLatex = true;
let formulaRenderOverride: boolean | undefined;
let alignedViewPreferred = false;
let retryFocusPending = false;
let retryStatusFocusPending = false;
let retryFocusTabId: number | undefined;
let stopPendingRequestId: string | undefined;
let copyResetTimer: number | undefined;
let sourceExpanded = false;
let sourceCanExpand = false;
let sourceLayoutFrame: number | undefined;
let webRegionStartPending = false;
let webCapturePermissionRecoveryPending = false;
let webRegionFeedbackTimer: number | undefined;
let continuousTranslationPaused = false;
let continuousTranslationPending = false;
let bilingualPageState: BilingualPageState = { ...EMPTY_BILINGUAL_PAGE_STATE };
let bilingualPagePending = false;
let bilingualPageFeatureEnabled = true;
let defaultTargetLanguage: SupportedTargetLanguage = 'zh-CN';
let bilingualPagePreferredTargetLanguage: SupportedTargetLanguage | undefined;
let pendingBilingualPageLanguageSwitch: SupportedTargetLanguage | undefined;
let bilingualPageCopyPending = false;
let bilingualPageCopyFeedbackTimer: number | undefined;
let targetLanguagePending = false;
let targetLanguagePendingRequestId: string | undefined;
let targetLanguagePendingTimer: number | undefined;
const sessionLoadGate = createLatestRequestGate();
let activeProgressIdentity: TranslationProgressIdentity | undefined;
let activeProgressStage: TranslationProgressStage | undefined;
let activeProgressFeedback: TranslationProgressFeedback | undefined;
let translationRenderRevision = 0;
let activeSpeechRequestId: string | undefined;
type ReadingRenderIntent = 'automatic' | 'start' | 'restore';
type ResolvedReadingRenderIntent = Exclude<ReadingRenderIntent, 'automatic'> | 'none';
interface SidePanelReadingPosition {
  progress: number;
  scrollTop: number;
  atBottom: boolean;
  segmentId?: string;
  segmentOffset?: number;
}
const readingPositions = new Map<string, SidePanelReadingPosition>();
let pendingReadingStartIdentity: string | undefined;
let pendingReadingStartInteractionRevision = 0;
let readingInteractionRevision = 0;

function resetWebHistoryState(): void {
  webHistoryLoadRevision += 1;
  latestWebSession = undefined;
  webHistory = [];
  webHistoryIndex = 0;
  viewingWebHistory = false;
  webHistoryNavigation.hidden = true;
}

function webNavigationHistory(): TranslationHistoryEntry[] {
  const latestResult = latestWebSession?.status === 'complete'
    ? latestWebSession.result
    : undefined;
  const candidates: TranslationHistoryEntry[] = [
    ...(latestResult && latestWebSession
      ? [{
          ...latestResult,
          historyId: `current-${latestResult.requestId}`,
          createdAt: latestWebSession.startedAt,
        }]
      : []),
    ...webHistory,
  ];
  const seen = new Set<string>();
  return candidates.filter((entry) => {
    if (seen.has(entry.requestId)) return false;
    seen.add(entry.requestId);
    return true;
  }).slice(0, webHistoryLimit);
}

function historicalWebSession(entry: TranslationHistoryEntry): PdfSidePanelSession | undefined {
  if (!latestWebSession) return undefined;
  const {
    error: _error,
    progressStage: _progressStage,
    settingsRecoveryConfirmation: _settingsRecoveryConfirmation,
    correctionReceipt: _correctionReceipt,
    ...base
  } = latestWebSession;
  const chunkCount = entry.chunkCount ?? 1;
  return {
    ...base,
    requestId: entry.requestId,
    sourceText: entry.originalText,
    status: 'complete',
    startedAt: entry.createdAt,
    partialText: entry.translatedText,
    completedChunks: chunkCount,
    totalChunks: chunkCount,
    result: entry,
  };
}

function syncWebHistoryNavigation(session: PdfSidePanelSession | undefined): void {
  const history = webNavigationHistory();
  const index = session?.sourceKind === 'web' && session.status === 'complete'
    ? history.findIndex((entry) => entry.requestId === (session.result?.requestId ?? session.requestId))
    : -1;
  const visible = index >= 0 && history.length > 1 && !translationText.classList.contains('correction-mode');
  webHistoryNavigation.hidden = !visible;
  if (!visible) return;
  webHistoryIndex = index;
  viewingWebHistory = index > 0;
  webHistoryCounter.value = `${index + 1} / ${history.length}`;
  webHistoryCounter.textContent = webHistoryCounter.value;
  webHistoryCounter.setAttribute(
    'aria-label',
    msg`第 ${index + 1} 条，共 ${history.length} 条最近译文`,
  );
  webHistoryOlder.disabled = index >= history.length - 1;
  webHistoryNewer.disabled = index <= 0;
}

function showWebHistoryEntry(index: number): void {
  if (translationText.classList.contains('correction-mode')) return;
  const history = webNavigationHistory();
  const entry = history[index];
  if (!entry || !latestWebSession) return;
  const session = index === 0 && latestWebSession.result?.requestId === entry.requestId
    ? latestWebSession
    : historicalWebSession(entry);
  if (!session) return;
  webHistoryIndex = index;
  viewingWebHistory = index > 0;
  render(session, 'restore');
}

async function refreshWebHistory(tabId: number, refreshView = false): Promise<void> {
  const revision = ++webHistoryLoadRevision;
  const history = await getTranslationHistory(tabId);
  if (revision !== webHistoryLoadRevision || activeTabId !== tabId) return;
  webHistory = history.slice(0, webHistoryLimit);
  if (!latestWebSession || latestWebSession.tabId !== tabId) return;
  if (translationText.classList.contains('correction-mode')) { syncWebHistoryNavigation(currentSession); return; }
  if (latestWebSession.status !== 'complete') {
    syncWebHistoryNavigation(currentSession);
    return;
  }
  const navigation = webNavigationHistory();
  // Read the visible result after the await. A correction or an undo gets a
  // fresh result ID, but keeps the same selection and session ID.
  const viewedRequestId = currentSession?.sourceKind === 'web'
    ? currentSession.result?.requestId ?? currentSession.requestId
    : undefined;
  const preservedIndex = viewedRequestId
    ? navigation.findIndex((entry) => entry.requestId === viewedRequestId)
    : -1;
  if (!refreshView && preservedIndex >= 0 && viewingWebHistory === (preservedIndex > 0)) {
    // Refreshing the counter must not replace the text while it is being read.
    syncWebHistoryNavigation(currentSession);
    return;
  }
  showWebHistoryEntry(preservedIndex >= 0 ? preservedIndex : 0);
}

function renderIncomingSession(session: PdfSidePanelSession | null | undefined): void {
  if (translationText.classList.contains('correction-mode')) {
    // A result already in flight, or requested explicitly, can still arrive.
    // Keep the editor bound to its original request until save or cancel.
    if (session) deferredSession = session;
    return;
  }
  if (session?.sourceKind === 'web') {
    latestWebSession = session;
    webHistoryIndex = 0;
    viewingWebHistory = false;
    render(session);
    if (session.status === 'complete') {
      void refreshWebHistory(session.tabId).catch(() => undefined);
    }
    return;
  }
  resetWebHistoryState();
  render(session);
}

function stopSpeaking(): void {
  if (typeof window.speechSynthesis !== 'undefined') window.speechSynthesis.cancel();
  activeSpeechRequestId = undefined;
  speakSource.classList.remove('active');
  speakSource.setAttribute('aria-pressed', 'false');
}

function renderLexicalLookup(session: PdfSidePanelSession): void {
  const result = session.result;
  const lookup = result?.lexicalLookup;
  translationHeading.textContent = result && (lookup || result.offlineFallback) ? lookupSourceLabel(result) : t('译文');
  syncLookupSetup(session);
  lexicalLookup.hidden = !lookup;
  if (!lookup) {
    lexicalDetails.hidden = true;
    lexicalDetails.open = false;
    delete lexicalDetails.dataset.requestId;
    lexicalPronunciation.textContent = '';
    lexicalPartOfSpeech.textContent = '';
    lexicalSenses.replaceChildren();
    stopSpeaking();
    return;
  }
  lexicalPronunciation.textContent = lookup.pronunciation ?? '';
  lexicalPronunciation.hidden = !lookup.pronunciation;
  lexicalPartOfSpeech.textContent = lookup.partOfSpeech ?? '';
  lexicalPartOfSpeech.hidden = !lookup.partOfSpeech;
  speakSource.hidden = typeof window.speechSynthesis === 'undefined' ||
    typeof SpeechSynthesisUtterance === 'undefined';
  bindVocabularyButton(saveVocabularyWord,{
    word:result.originalText,meaning:result.translatedText,pronunciation:lookup.pronunciation,
    partOfSpeech:lookup.partOfSpeech,sourceTitle:session.sourceLabel,sourceUrl:safeWordSourceUrl(session.pageUrl),
    ...(result.documentId ? {documentId:result.documentId} : {}),
    ...(isSupportedTargetLanguage(result.targetLanguage) ? {targetLanguage:result.targetLanguage} : {}),
  },message=>setStatus(message),async()=>{
    if(session.sourceKind!=='web'||!safeWordSourceUrl(session.pageUrl))return {};
    // Only request a quote on an explicit save, from the tab that produced this result.
    const reply=await browser.tabs.sendMessage(session.tabId,{
      type:'GET_VOCABULARY_SOURCE_IN_TAB',
      payload:{requestId:result.requestId,pageUrl:session.pageUrl,word:result.originalText},
    } satisfies RuntimeMessage).catch(()=>undefined) as RuntimeResponse<Partial<SaveVocabularyInput>>|undefined;
    return reply?.ok?reply.data:{};
  });
  const primary = result.translatedText.trim().replace(/\s+/gu, ' ').toLocaleLowerCase();
  const senses = lookup.senses.filter((sense) => (
    sense.meaning.trim().replace(/\s+/gu, ' ').toLocaleLowerCase() !== primary
  ));
  lexicalDetails.hidden = !senses.length;
  lexicalSummary.textContent = msg`补充释义（${senses.length}）`;
  if (lexicalDetails.dataset.requestId !== result.requestId) {
    lexicalDetails.open = !isPersonalLookup(result) && primary === result.originalText.trim().replace(/\s+/gu, ' ').toLocaleLowerCase();
    lexicalDetails.dataset.requestId = result.requestId;
  }
  lexicalSenses.replaceChildren(...senses.map((sense) => {
    const row = document.createElement('div');
    row.className = 'lexical-sense';
    const part = document.createElement('span');
    part.textContent = sense.partOfSpeech ?? lookup.partOfSpeech ?? t('释义');
    const meaning = document.createElement('span');
    meaning.textContent = sense.meaning;
    row.append(part, meaning);
    return row;
  }));
  lexicalSenses.hidden = !senses.length;
}

function emptyContextForTabUrl(tabUrl: string | undefined): SidePanelEmptyContext {
  if (!isEdgeNativePdfContext({ ...(tabUrl ? { tabUrl } : {}) })) {
    return tabUrl && /^https?:/iu.test(tabUrl) ? { kind: 'web' } : { kind: 'other' };
  }
  const sourceUrl = edgePdfSourceUrl({ ...(tabUrl ? { tabUrl } : {}) });
  const pageNumber = pdfInitialPage(tabUrl) ?? pdfInitialPage(sourceUrl);
  return {
    kind: 'pdf',
    ...(sourceUrl ? { sourceUrl } : {}),
    ...(pageNumber ? { pageNumber } : {}),
  };
}

async function resolveEmptyContext(
  _tabId: number | undefined,
  tabUrl: string | undefined,
): Promise<SidePanelEmptyContext> {
  // Once ordinary webpages can use the same native side panel, an enabled
  // tab-specific panel no longer proves that an unavailable URL belongs to a
  // native PDF. Keep the empty state neutral until the tab URL or a session
  // identifies the source.
  return emptyContextForTabUrl(tabUrl);
}

function showEmptyContext(context: SidePanelEmptyContext): void {
  emptyContext = context;
  emptyContextRevision += 1;
  emptyState.dataset.context = context.kind;
  emptyState.toggleAttribute('aria-busy', context.kind === 'loading');
  emptyAction.disabled = false;
  emptyAction.removeAttribute('aria-busy');
  emptyStatus.textContent = '';
  emptyStatus.setAttribute('role', 'status');
  emptyStatus.setAttribute('aria-live', 'polite');
  syncWebRegionAction(context.kind === 'web');
  syncContinuousTranslationControl(context.kind === 'web');
  if (context.kind === 'loading') {
    appSubtitle.textContent = t('网页与 PDF 翻译');
    emptyTitle.textContent = t('正在检查当前页面…');
    emptyDescription.textContent = t('确认当前标签页可以使用哪种翻译方式。');
    emptyAction.hidden = true;
    return;
  }
  emptyAction.hidden = false;
  if (context.kind === 'pdf') {
    appSubtitle.textContent = t('PDF 划词翻译');
    emptyTitle.textContent = t('当前 PDF 已就绪');
    emptyDescription.textContent = t(browserBrandCopy().sidePanelPdfEmptyDescription);
    emptyAction.textContent = context.sourceUrl ? t('用 Pi 打开当前 PDF') : t('打开 Pi PDF 阅读器');
    return;
  }
  if (context.kind === 'web') {
    appSubtitle.textContent = t('网页划词翻译');
    emptyTitle.textContent = textApiState && textApiState !== 'ready' ? t('网页划词翻译') : t('浏览器侧栏已就绪');
    emptyDescription.textContent = webContinuousTranslationDescription();
    emptyAction.textContent = t('改用网页浮动侧栏');
    return;
  }
  appSubtitle.textContent = t('网页与 PDF 翻译');
  emptyTitle.textContent = t('切换到网页或打开 PDF');
  emptyDescription.textContent = t('在普通网页或 PDF 中选中文字即可在此连续翻译；也可在上方直接输入查词互译，或打开本地 PDF。');
  emptyAction.textContent = t('打开 Pi PDF 阅读器');
}

function setEmptyStatus(message: string, error = false): void {
  emptyStatus.setAttribute('role', error ? 'alert' : 'status');
  emptyStatus.setAttribute('aria-live', error ? 'assertive' : 'polite');
  emptyStatus.textContent = message;
}

async function requestEmptyPdfSourceAccess(sourceUrl: string): Promise<boolean> {
  const source = parsePdfSourceUrl(sourceUrl);
  if (!source) return false;
  if (
    source.protocol === 'file:' &&
    !(await browser.extension.isAllowedFileSchemeAccess())
  ) {
    setEmptyStatus(t(browserBrandCopy().enableFileUrlInDetails), true);
    return false;
  }
  const origin = pdfPermissionPattern(sourceUrl);
  if (!origin) return true;
  let granted = false;
  try {
    granted = await browser.permissions.request({ origins: [origin] });
  } catch {
    granted = false;
  }
  if (!granted) {
    setEmptyStatus(t('未获得当前 PDF 来源的读取权限，文件尚未打开。'), true);
    return false;
  }
  return true;
}

function progressIdentity(session: PdfSidePanelSession): TranslationProgressIdentity {
  return {
    requestId: session.requestId,
    revisionKey: session.startedAt,
  };
}

function isSameProgressIdentity(
  left: TranslationProgressIdentity | undefined,
  right: TranslationProgressIdentity,
): boolean {
  return left?.requestId === right.requestId && left.revisionKey === right.revisionKey;
}

function isCurrentProgressFeedback(feedback: TranslationProgressFeedback): boolean {
  const session = currentSession;
  if (!session) return false;
  return session.requestId === feedback.requestId && session.startedAt === feedback.revisionKey;
}

const progressFeedback = new TranslationProgressFeedbackController((feedback) => {
  if (!isCurrentProgressFeedback(feedback)) return;
  const session = currentSession;
  if (
    session?.status !== 'translating'
    && !(session?.status === 'complete' && feedback.stage === 'rendering')
  ) {
    return;
  }
  activeProgressFeedback = feedback;
  delete translationState.dataset.metadata;
  translationState.textContent = feedback.message;
});

function finishProgress(): void {
  if (activeProgressIdentity) progressFeedback.finish(activeProgressIdentity);
  activeProgressIdentity = undefined;
  activeProgressStage = undefined;
  activeProgressFeedback = undefined;
}

function baseTranslationProgressText(session: PdfSidePanelSession): string {
  const total = session.totalChunks ?? 1;
  const completed = session.completedChunks ?? 0;
  return total > 1
    ? msg`翻译中 ${Math.min(completed + 1, total)}/${total}`
    : t('翻译中');
}

function syncTranslationProgress(session: PdfSidePanelSession): void {
  const identity = progressIdentity(session);
  const stage = session.progressStage ?? 'provider';
  const hasPartial = Boolean(session.partialText);
  const identityChanged = !isSameProgressIdentity(activeProgressIdentity, identity);
  const stageChanged = activeProgressStage !== stage;

  if (identityChanged) {
    finishProgress();
    activeProgressIdentity = identity;
    activeProgressStage = stage;
    translationState.textContent = baseTranslationProgressText(session);
    progressFeedback.begin(identity, stage, { hasPartial });
    return;
  }

  if (stageChanged) {
    activeProgressStage = stage;
    activeProgressFeedback = undefined;
    translationState.textContent = baseTranslationProgressText(session);
    progressFeedback.enterStage(identity, stage, { hasPartial });
    return;
  }

  if (activeProgressFeedback?.stage === stage) {
    translationState.textContent = activeProgressFeedback.message;
  } else {
    translationState.textContent = baseTranslationProgressText(session);
  }
  if (stage === 'provider' && hasPartial) progressFeedback.providerPartial(identity);
}

function recoveryRole(session: PdfSidePanelSession): TranslationProviderRole {
  if (session.providerContext?.role) return session.providerContext.role;
  return [
    'VISION_NOT_CONFIGURED',
    'VISION_MODEL_UNSUPPORTED',
    'OCR_NOT_SUPPORTED',
    'OCR_INVALID_RESPONSE',
    'IMAGE_REGION_INVALID',
  ].includes(session.error?.code ?? '')
    ? 'vision'
    : 'text';
}

function settingsRecoveryRequest(
  session: PdfSidePanelSession,
): SettingsRecoveryRequest | undefined {
  if (!session.error) return undefined;
  const recovery = translationErrorRecovery(
    session.error.code,
    session.error.retryable,
    recoveryRole(session),
  );
  if (!recovery.settingsFocus) return undefined;
  return {
    role: recoveryRole(session),
    errorCode: session.error.code,
    failedRequestId: session.requestId,
    hadPartialOutput: Boolean(session.partialText?.trim()),
    autoResume: recoveryRole(session) === 'vision' ? false : recovery.autoResumeAfterSettings === true,
    ...(session.sourceKind === 'web' ? {} : { nativePdfTabId: session.tabId }),
  };
}

function syncWebRegionAction(available: boolean): void {
  startWebRegion.hidden = !available || translationText.classList.contains('correction-mode');
  if (webRegionStartPending) return;
  if (available) {
    startWebRegionLabel.textContent = webCapturePermissionRecoveryPending
      ? t('允许截图并重试')
      : t('框选网页');
    startWebRegionLabel.dataset.shortLabel = webCapturePermissionRecoveryPending ? t('授权') : t('框选');
    startWebRegion.title = webCapturePermissionRecoveryPending
      ? t(browserBrandCopy().webCaptureRetryButtonTitle)
      : t('在当前网页拖动框选文字、公式、图表或图像');
    return;
  }
  if (webRegionFeedbackTimer !== undefined) window.clearTimeout(webRegionFeedbackTimer);
  webRegionFeedbackTimer = undefined;
  startWebRegion.disabled = false;
  startWebRegion.removeAttribute('aria-busy');
  webCapturePermissionRecoveryPending = false;
  startWebRegionLabel.textContent = t('框选网页');
  startWebRegionLabel.dataset.shortLabel = t('框选');
  startWebRegion.title = t('在当前网页拖动框选文字、公式、图表或图像');
}

function webContinuousTranslationDescription(): string {
  return continuousTranslationPaused
    ? t('自动划词已暂停；仍可从顶部框选网页，也可使用右键菜单或快捷键主动翻译。')
    : t('可直接从顶部框选当前网页；划选文字后，译文也会连续显示在这里。');
}

function syncContinuousTranslationControl(available: boolean): void {
  continuousTranslationToggle.hidden = !available || translationText.classList.contains('correction-mode');
  continuousTranslationToggle.disabled = continuousTranslationPending;
  continuousTranslationToggle.classList.toggle('paused', continuousTranslationPaused);
  continuousTranslationToggle.setAttribute('aria-pressed', String(continuousTranslationPaused));
  continuousTranslationLabel.textContent = continuousTranslationPending
    ? t('正在更新…')
    : continuousTranslationPaused ? t('已暂停') : t('自动翻译中');
  continuousTranslationLabel.dataset.shortLabel = continuousTranslationPending
    ? t('稍候')
    : continuousTranslationPaused ? t('暂停') : t('自动');
  continuousTranslationToggle.title = continuousTranslationPaused
    ? t('继续当前标签页的自动连续翻译')
    : t('暂停当前标签页的自动连续翻译');
  continuousTranslationToggle.ariaLabel = continuousTranslationToggle.title;
  if (emptyContext.kind === 'web') {
    emptyDescription.textContent = webContinuousTranslationDescription();
  }
}

function applyContinuousTranslationState(paused: boolean): void {
  continuousTranslationPaused = paused;
  syncContinuousTranslationControl(
    emptyContext.kind === 'web' || currentSession?.sourceKind === 'web',
  );
}

async function setCurrentContinuousTranslationPaused(paused: boolean): Promise<void> {
  if (continuousTranslationPending || activeTabId === undefined) return;
  const tabId = activeTabId;
  continuousTranslationPending = true;
  syncContinuousTranslationControl(true);
  try {
    const response = await browser.runtime.sendMessage({
      type: 'SET_CONTINUOUS_TRANSLATION_PAUSED',
      payload: { tabId, paused },
    } satisfies RuntimeMessage) as RuntimeResponse<{ paused: boolean }>;
    if (!response.ok) throw new Error(response.error.message);
    if (activeTabId !== tabId) return;
    continuousTranslationPaused = response.data.paused;
    const message = response.data.paused
      ? t('已暂停当前标签页的自动连续翻译')
      : t('已继续当前标签页的自动连续翻译');
    if (currentSession) setStatus(message);
    else setEmptyStatus(message);
  } catch (error) {
    if (activeTabId !== tabId) return;
    const message = error instanceof Error ? error.message : t('无法调整自动连续翻译状态。');
    if (currentSession) setStatus(message);
    else setEmptyStatus(message, true);
  } finally {
    if (activeTabId === tabId) {
      continuousTranslationPending = false;
      syncContinuousTranslationControl(true);
    }
  }
}

function bilingualPageAvailable(): boolean {
  return Boolean(
    !translationText.classList.contains('correction-mode') &&
    activeTabId !== undefined &&
    activeTabUrl &&
    bilingualPageFeatureEnabled &&
    isInjectableWebUrl(activeTabUrl) &&
    !isOverleafProjectUrl(activeTabUrl) &&
    !isEdgeNativePdfContext({ tabUrl: activeTabUrl })
  );
}

function currentBilingualPageTargetLanguage(): SupportedTargetLanguage {
  if (isSupportedTargetLanguage(bilingualPageState.targetLanguage)) {
    return bilingualPageState.targetLanguage;
  }
  return bilingualPagePreferredTargetLanguage ?? sessionTargetLanguage(currentSession);
}

function syncBilingualPageControl(): void {
  const available = bilingualPageAvailable();
  bilingualPageControl.hidden = !available;
  if (!available) return;
  const state = bilingualPageState;
  const progressPercent = state.total
    ? Math.min(100, Math.round((state.translated / state.total) * 100))
    : 0;
  const pendingCount = Math.max(0, state.total - state.translated - state.failed);
  bilingualPageControl.dataset.phase = state.phase === 'error'
    ? 'error'
    : state.failed || (state.phase === 'complete' && state.contentTruncated)
      ? 'warning'
      : state.phase;
  bilingualPageControl.style.setProperty('--bilingual-progress', `${progressPercent}%`);
  bilingualPageProgress.hidden = state.phase === 'idle' || state.phase === 'preview';
  bilingualPageProgress.setAttribute('aria-valuenow', String(progressPercent));
  bilingualPageProgress.setAttribute(
    'aria-valuetext',
    state.total
      ? msg`已翻译 ${state.translated} 段，待处理 ${pendingCount} 段，共发现 ${state.total} 段${state.contentTruncated ? t('，页面仍有后续正文') : ''}`
      : t('尚未开始'),
  );
  if (
    state.phase === 'idle' ||
    pendingBilingualPageLanguageSwitch === state.targetLanguage
  ) pendingBilingualPageLanguageSwitch = undefined;
  const currentTargetLanguage = currentBilingualPageTargetLanguage();
  bilingualPageLanguage.value = currentTargetLanguage;
  bilingualPageLanguage.disabled = bilingualPagePending || state.pauseReason === 'interactive';
  const languageConfirmation = pendingBilingualPageLanguageSwitch
    ? bilingualPageLanguageSwitchConfirmation(state, pendingBilingualPageLanguageSwitch)
    : undefined;
  bilingualPageLanguageConfirmation.hidden = !languageConfirmation;
  bilingualPageLanguageMessage.textContent = languageConfirmation ?? '';
  bilingualPageLanguageCancel.disabled = bilingualPagePending || state.pauseReason === 'interactive';
  bilingualPageLanguageConfirm.disabled = bilingualPagePending || state.pauseReason === 'interactive';
  if (!languageConfirmation) pendingBilingualPageLanguageSwitch = undefined;
  const restoredPrefix = state.restored
    ? msg`${state.restoredFrom === 'local' ? t('已从本机恢复') : t('已恢复')} ${state.restored} 段 · `
    : '';
  const statusText = restoredPrefix + (state.phase === 'preview'
    ? msg`发现 ${state.total} 段 · 预计约 ${state.estimatedBatchCount ?? 0} 次批量请求 · 确认前不会调用接口`
    : state.phase === 'running'
      ? msg`已翻译 ${state.translated} · 待处理 ${pendingCount} · 共发现 ${state.total}${state.contentTruncated ? t(' · 页面仍有后续正文') : ''}${state.failed ? msg` · ${state.failed} 段待重试` : ''} · 全文翻译中`
      : state.phase === 'paused'
        ? state.pauseReason === 'interactive'
          ? msg`正在处理划词，正文稍后继续 · ${state.translated}/${state.total} 段`
          : msg`已暂停 · ${state.translated}/${state.total} 段${state.contentTruncated ? t(' · 页面仍有后续正文') : ''}${state.failed ? msg` · ${state.failed} 段待重试` : ''}`
        : state.phase === 'stopped'
          ? msg`已停止 · 保留 ${state.translated}/${state.total} 段${state.contentTruncated ? t(' · 页面仍有后续正文') : ''}${state.failed ? msg` · ${state.failed} 段待重试` : ''}`
          : state.phase === 'complete'
            ? state.failed
              ? msg`已完成 ${state.translated}/${state.total} 段 · ${state.failed} 段待重试`
              : state.contentTruncated
                ? msg`已完成已识别的 ${state.translated} 段 · 页面仍有后续正文`
                : state.reviewCount
                  ? msg`已译 ${state.translated} 段 · ${state.reviewCount} 段待检查`
                  : msg`已完成 ${state.translated}/${state.total} 段`
            : state.phase === 'error'
              ? state.message ?? msg`中断于 ${state.translated}/${state.total} 段`
              : t('在原段落下方渐进显示译文'));
  if (state.reviewCount && state.phase === 'complete' && !state.translationsHidden && !state.failed && !state.contentTruncated) {
    const prefix = msg`已译 ${state.translated} 段 · `;
    const label = msg`${state.reviewCount} 段待检查`;
    if (translatedPrefix.data !== prefix) translatedPrefix.data = prefix;
    if (bilingualReview.textContent !== label) bilingualReview.textContent = label;
    bilingualReview.disabled = bilingualPagePending || !!pendingBilingualPageLanguageSwitch;
    if (bilingualReview.parentElement !== bilingualPageStatus) bilingualPageStatus.replaceChildren(translatedPrefix,bilingualReview);
  } else if (!state.total && state.phase === 'complete') {
    bilingualPageStatus.textContent = t('等待正文加载');
  } else if (bilingualReview.isConnected || bilingualPageStatus.textContent !== statusText) {
    bilingualPageStatus.textContent = statusText;
  }
  bilingualPagePrimary.textContent = bilingualPagePending
    ? t('稍候…')
    : state.pauseReason === 'interactive'
      ? t('稍后继续')
      : state.phase === 'preview'
        ? t('翻译全部')
        : state.phase === 'running'
          ? t('暂停')
          : state.phase === 'paused' || state.phase === 'stopped'
            ? t('继续')
            : state.phase === 'error' && state.total > 0
              ? t('重试')
              : state.phase === 'complete' && state.failed > 0
                ? msg`重试 ${state.failed} 段`
                : t('开始');
  bilingualPagePrimary.hidden = state.phase === 'complete' && state.failed === 0;
  bilingualPagePrimary.disabled = bilingualPagePending || state.pauseReason === 'interactive';
  bilingualPageScope.hidden = state.phase !== 'preview';
  bilingualPageScope.disabled = bilingualPagePending;
  bilingualPageInspect.disabled = bilingualPagePending || !!pendingBilingualPageLanguageSwitch;
  bilingualPageInspect.hidden = state.total === 0;
  bilingualPageDisplay.value = bilingualPageDisplayMode(state);
  bilingualPageDisplayControl.hidden = state.phase === 'idle' || state.translated === 0 && !state.reviewCount;
  bilingualPageDisplay.disabled = bilingualPagePending || state.pauseReason === 'interactive';
  bilingualPageStyle.value = normalizeBilingualPageStyle(state.translationStyle);
  bilingualPageStyle.disabled = bilingualPagePending || state.pauseReason === 'interactive';
  bilingualPageCopyMenu.hidden = state.phase === 'idle' || state.phase === 'preview';
  element<HTMLElement>('bilingual-page-export-actions').hidden = state.translated === 0;
  const clearHome = state.phase === 'preview'
    ? bilingualPageControl.querySelector('.bilingual-page-footer')!
    : element<HTMLElement>('bilingual-page-more-actions');
  if (bilingualPageClear.parentElement !== clearHome) clearHome.append(bilingualPageClear);
  const retentionError = element<HTMLElement>('bilingual-page-retention-error');
  retentionError.hidden = !state.retentionError;
  retentionError.textContent = state.retentionError ? state.retentionMessage ?? t('未能保存译文，请在更多中检查。') : '';
  for (const button of [
    bilingualPageCopyTranslation,
    bilingualPageCopyBilingual,
    bilingualPageDownloadTranslation,
    bilingualPageDownloadBilingual,
    bilingualPageDownloadHtml,
  ]) button.disabled = bilingualPageCopyPending;
  bilingualPageRetention.hidden = state.phase === 'idle' || state.phase === 'preview';
  bilingualPageRetention.dataset.tone = state.retentionError ? 'error' : 'normal';
  if (!bilingualPagePending) {
    bilingualPageRetentionToggle.checked = state.retainedLocally === true;
  }
  bilingualPageRetentionToggle.disabled = bilingualPagePending || state.pauseReason === 'interactive';
  bilingualPageRetentionToggle.setAttribute(
    'aria-label',
    t(browserBrandCopy().retainWebToggleAria),
  );
  bilingualPageRetentionStatus.textContent = state.retentionError && state.retentionMessage
    ? state.retentionMessage
    : state.retainedLocally
      ? t('仅保存匿名页面指纹和译文，不保存原文与网址')
      : t(browserBrandCopy().defaultRetainSessionOnly);
  bilingualPageClear.hidden = state.phase === 'idle';
  bilingualPageClear.disabled = bilingualPagePending;
  bilingualPageClear.textContent = state.phase === 'preview' ? t('取消') : t('清除');
  bilingualPageClear.title = state.phase === 'preview'
    ? t('取消本次网页全文翻译')
    : t('清除当前网页的全文译文');
}

function setBilingualPageCopyFeedback(message: string, error = false): void {
  if (bilingualPageCopyFeedbackTimer !== undefined) {
    window.clearTimeout(bilingualPageCopyFeedbackTimer);
  }
  bilingualPageCopyFeedback.textContent = message;
  bilingualPageCopyFeedback.dataset.tone = error ? 'error' : 'success';
  bilingualPageCopyFeedbackTimer = window.setTimeout(() => {
    bilingualPageCopyFeedback.textContent = '';
    delete bilingualPageCopyFeedback.dataset.tone;
    bilingualPageCopyFeedbackTimer = undefined;
  }, 2_800);
}

type BilingualPageExportAction =
  | 'copy-translation'
  | 'copy-bilingual'
  | DocumentTranslationExportFormat;

async function handleBilingualPageExport(action: BilingualPageExportAction): Promise<void> {
  if (bilingualPageCopyPending || activeTabId === undefined || bilingualPageState.translated === 0) {
    return;
  }
  const tabId = activeTabId;
  bilingualPageCopyPending = true;
  syncBilingualPageControl();
  try {
    const response = await browser.runtime.sendMessage({
      type: 'GET_BILINGUAL_PAGE_EXPORT',
      payload: { tabId },
    } satisfies RuntimeMessage) as BilingualPageExportResponse;
    if (!response.ok) throw new Error(response.error.message);
    if (activeTabId !== tabId) return;
    const result = response.data.export;
    const partialLabel = result.complete
      ? ''
      : result.contentTruncated
        ? t(` · 部分结果 · 页面仍有后续正文`)
        : msg` · 部分结果 ${result.blockCount}/${result.totalBlockCount} 段`;
    let message: string;
    if (action === 'copy-translation' || action === 'copy-bilingual') {
      const text = action === 'copy-translation'
        ? result.translationText
        : result.bilingualMarkdown;
      if (!text) throw new Error('当前还没有可复制的已完成译文。');
      await navigator.clipboard.writeText(text);
      message = action === 'copy-translation'
        ? msg`已复制 ${result.blockCount} 段译文`
        : msg`已复制双语 Markdown · ${result.blockCount} 段`;
    } else {
      const download = documentTranslationDownload(result, action, 'webpage');
      triggerDocumentTranslationDownload(download);
      message = action === 'translation-markdown'
        ? t('已下载纯译文 Markdown')
        : action === 'bilingual-markdown'
          ? t('已下载双语 Markdown')
          : t('已下载可打印 HTML');
    }
    bilingualPageCopyMenu.open = false;
    setBilingualPageCopyFeedback(`${message}${partialLabel}`);
  } catch (error) {
    if (activeTabId !== tabId) return;
    setBilingualPageCopyFeedback(
      error instanceof Error ? error.message : t('复制失败，请检查剪贴板权限。'),
      true,
    );
  } finally {
    if (activeTabId === tabId) {
      bilingualPageCopyPending = false;
      syncBilingualPageControl();
    }
  }
}

function bilingualPagePrimaryAction(): 'start' | BilingualPageAction {
  if (bilingualPageState.phase === 'preview') return 'confirm-start';
  if (bilingualPageState.phase === 'running') return 'pause';
  if (
    bilingualPageState.phase === 'paused' ||
    bilingualPageState.phase === 'stopped' ||
    (bilingualPageState.phase === 'error' && bilingualPageState.total > 0) ||
    (bilingualPageState.phase === 'complete' && bilingualPageState.failed > 0)
  ) return 'resume';
  return 'start';
}

async function updateBilingualPage(
  action: 'start' | BilingualPageAction,
  requestedTargetLanguage = currentBilingualPageTargetLanguage(),
): Promise<void> {
  if (bilingualPagePending || activeTabId === undefined || !bilingualPageAvailable()) return;
  const tabId = activeTabId;
  bilingualPagePending = true;
  syncBilingualPageControl();
  try {
    const response = await browser.runtime.sendMessage(action === 'start'
      ? {
          type: 'START_BILINGUAL_PAGE',
          payload: {
            tabId,
            targetLanguage: requestedTargetLanguage,
          },
        } satisfies RuntimeMessage
      : {
          type: 'CONTROL_BILINGUAL_PAGE',
          payload: { tabId, action },
        } satisfies RuntimeMessage) as BilingualPageStateResponse;
    if (!response.ok) throw new Error(
      translationErrorMessage(response.error.code, response.error.message),
    );
    if (activeTabId !== tabId) return;
    bilingualPageState = response.data.state;
    if (isSupportedTargetLanguage(response.data.state.targetLanguage)) {
      bilingualPagePreferredTargetLanguage = response.data.state.targetLanguage;
    }
    if (action !== 'inspect-paragraph' && action !== 'inspect-changes') pendingBilingualPageLanguageSwitch = undefined;
  } catch (error) {
    if (activeTabId !== tabId) return;
    bilingualPageState = {
      ...bilingualPageState,
      phase: 'error',
      message: error instanceof Error ? error.message : t('无法更新网页正文翻译。'),
    };
  } finally {
    if (activeTabId === tabId) {
      bilingualPagePending = false;
      syncBilingualPageControl();
    }
  }
}

function sessionTargetLanguage(
  session: PdfSidePanelSession | null | undefined,
): SupportedTargetLanguage {
  for (const value of [session?.targetLanguage, session?.result?.targetLanguage]) {
    if (isSupportedTargetLanguage(value)) return value;
  }
  return defaultTargetLanguage;
}

function clearTargetLanguagePending(): void {
  targetLanguagePending = false;
  targetLanguagePendingRequestId = undefined;
  if (targetLanguagePendingTimer !== undefined) {
    window.clearTimeout(targetLanguagePendingTimer);
    targetLanguagePendingTimer = undefined;
  }
}

function syncTargetLanguageControl(
  session: PdfSidePanelSession | null | undefined,
): void {
  targetLanguageControl.hidden = !session;
  if (!session) {
    targetLanguage.disabled = true;
    targetLanguage.value = defaultTargetLanguage;
    quickLookup.syncTarget();
    return;
  }
  if (
    targetLanguagePending &&
    targetLanguagePendingRequestId &&
    session.requestId !== targetLanguagePendingRequestId
  ) {
    clearTargetLanguagePending();
  }
  targetLanguage.value = sessionTargetLanguage(session);
  quickLookup.syncTarget();
  const unavailable = (
    !session.sourceText.trim() ||
    session.status === 'translating' ||
    viewingWebHistory ||
    translationText.classList.contains('correction-mode')
  );
  targetLanguage.disabled = targetLanguagePending || unavailable;
  syncLookupSetup(session);
  targetLanguage.title = viewingWebHistory
    ? t('请先回到最新译文再切换目标语言')
    : session.status === 'translating'
      ? t('当前翻译完成后可切换目标语言')
      : t('切换当前标签页的目标语言并重新翻译');
}

async function retranslateCurrentSessionInLanguage(
  requestedLanguage: SupportedTargetLanguage,
  fromLocalResult = false,
): Promise<void> {
  const session = activeSession();
  if (
    !session ||
    targetLanguagePending ||
    session.status === 'translating' ||
    viewingWebHistory ||
    !session.sourceText.trim()
  ) {
    syncTargetLanguageControl(currentSession);
    return;
  }
  const previousLanguage = sessionTargetLanguage(session);
  if (fromLocalResult) {
    if (textApiState !== 'ready' || !session.result?.offlineFallback || requestedLanguage !== previousLanguage ||
        session.status !== 'complete' || translationText.classList.contains('correction-mode')) return;
  } else if (requestedLanguage === previousLanguage) return;

  targetLanguagePending = true;
  targetLanguagePendingRequestId = session.requestId;
  syncTargetLanguageControl(session);
  setStatus(fromLocalResult ? t('正在翻译…') : msg`正在切换为${supportedTargetLanguageLabel(requestedLanguage)}并重新翻译…`);
  let started = false;
  try {
    const response = await browser.runtime.sendMessage({
      type: 'RETRANSLATE_SIDE_PANEL_TRANSLATION',
      payload: {
        tabId: session.tabId,
        expectedRequestId: session.requestId,
        targetLanguage: requestedLanguage,
      },
    } satisfies RuntimeMessage) as RuntimeResponse<{ started: true }>;
    if (!response.ok) throw new Error(response.error.message);
    started = true;
    if (!fromLocalResult) setStatus(msg`已切换为${supportedTargetLanguageLabel(requestedLanguage)}`);
    if (
      targetLanguagePending &&
      targetLanguagePendingRequestId === session.requestId
    ) {
      targetLanguagePendingTimer = window.setTimeout(() => {
        targetLanguagePendingTimer = undefined;
        if (targetLanguagePendingRequestId !== session.requestId) return;
        clearTargetLanguagePending();
        syncTargetLanguageControl(currentSession);
      }, 4_000);
    }
  } catch (error) {
    targetLanguage.value = previousLanguage;
    setStatus(error instanceof Error ? error.message : fromLocalResult ? t('翻译失败') : t('无法切换目标语言'));
  } finally {
    if (!started) {
      clearTargetLanguagePending();
      syncTargetLanguageControl(currentSession);
    }
  }
}

function setWebRegionFeedback(message: string, error = false): void {
  if (currentSession) setStatus(message);
  else setEmptyStatus(message, error);
}

function showWebCapturePermissionRecovery(tabId: number): void {
  if (activeTabId !== tabId || startWebRegion.hidden) return;
  webCapturePermissionRecoveryPending = true;
  syncWebRegionAction(true);
  setWebRegionFeedback(t(browserBrandCopy().webCaptureRetryStepHint));
  queueMicrotask(() => startWebRegion.focus({ preventScroll: true }));
}

async function startCurrentWebRegionSelection(): Promise<void> {
  if (webRegionStartPending || startWebRegion.hidden || activeTabId === undefined) return;
  webRegionStartPending = true;
  if (webRegionFeedbackTimer !== undefined) window.clearTimeout(webRegionFeedbackTimer);
  webRegionFeedbackTimer = undefined;
  startWebRegion.disabled = true;
  startWebRegion.setAttribute('aria-busy', 'true');
  startWebRegionLabel.textContent = t('检查权限…');
  startWebRegionLabel.dataset.shortLabel = t('检查');
  setWebRegionFeedback(t(browserBrandCopy().webCaptureFirstUseHint));
  try {
    if (!activeTabUrl || !isInjectableWebUrl(activeTabUrl)) {
      throw new Error('当前标签页不支持网页框选。');
    }
    // Keep this as the first asynchronous browser call in the click path so
    // Edge preserves the user's activation for the optional permission prompt.
    // captureVisibleTab cannot use activeTab granted by a click inside the
    // browser side panel, so this direct entry needs the declared broad web
    // permission. It remains optional and is requested only from this gesture.
    const granted = await browser.permissions.request({
      origins: [VISIBLE_TAB_CAPTURE_PERMISSION],
    });
    if (!granted) {
      throw new Error(
        t(browserBrandCopy().webCaptureDeniedRetryError),
      );
    }
    startWebRegionLabel.textContent = t('启动中…');
    startWebRegionLabel.dataset.shortLabel = t('启动');
    setWebRegionFeedback('');
    const response = await browser.runtime.sendMessage({
      type: 'START_WEB_REGION_SELECTION',
      ...(webCapturePermissionRecoveryPending
        ? { payload: { restorePreviousRegion: true } }
        : {}),
    } satisfies RuntimeMessage) as RuntimeResponse<{ started: true }>;
    if (!response.ok) {
      throw new Error(translationErrorMessage(response.error.code, response.error.message));
    }
    webCapturePermissionRecoveryPending = false;
    startWebRegionLabel.textContent = t('已进入框选');
    startWebRegionLabel.dataset.shortLabel = t('框选');
    setWebRegionFeedback(t('请在当前网页拖动框选；按 Esc 可取消'));
    webRegionFeedbackTimer = window.setTimeout(() => {
      webRegionFeedbackTimer = undefined;
      if (startWebRegion.hidden) return;
      syncWebRegionAction(true);
    }, 1_200);
  } catch (error) {
    const message = error instanceof Error ? error.message : t('当前网页无法开始框选。');
    startWebRegionLabel.textContent = webCapturePermissionRecoveryPending
      ? t('重试授权')
      : t('重试框选');
    startWebRegionLabel.dataset.shortLabel = t('重试');
    startWebRegion.title = message;
    setWebRegionFeedback(message, true);
  } finally {
    webRegionStartPending = false;
    startWebRegion.disabled = false;
    startWebRegion.removeAttribute('aria-busy');
  }
}

const recordedRenderPerformance = new Set<string>();

function recordResultRenderPerformance(
  requestId: string,
  metrics: TranslationRenderPerformance,
): void {
  if (recordedRenderPerformance.has(requestId)) return;
  recordedRenderPerformance.add(requestId);
  if (recordedRenderPerformance.size > 100) {
    const oldest = recordedRenderPerformance.values().next().value as string | undefined;
    if (oldest) recordedRenderPerformance.delete(oldest);
  }
  void browser.runtime.sendMessage({
    type: 'RECORD_LOCAL_PERFORMANCE',
    payload: {
      operation: 'render-result',
      timings: {
        totalMs: metrics.textRenderMs + metrics.mathRenderMs,
        textRenderMs: metrics.textRenderMs,
        mathRenderMs: metrics.mathRenderMs,
      },
      ...(metrics.mathRenderFailed ? { errorCode: 'INVALID_RESPONSE' as const } : {}),
    },
  } satisfies RuntimeMessage).catch(() => undefined);
}

function renderTranslationText(
  text: string,
  renderLatex: boolean,
  requestId: string,
): Promise<TranslationRenderPerformance> {
  return renderTranslationContent(
    translationText,
    text,
    renderLatex,
    (metrics) => recordResultRenderPerformance(requestId, metrics),
  );
}

function alignedSegments(session: PdfSidePanelSession) {
  const segments = session.result?.alignedSegments;
  if (!segments?.length || segments.some((segment) => (
    !segment.originalText.trim() || !segment.translatedText.trim()
  ))) {
    return [];
  }
  return segments;
}

function renderAlignedTranslation(
  session: PdfSidePanelSession,
  renderLatex: boolean,
  requestId: string,
): Promise<TranslationRenderPerformance> {
  const targets: TranslationContentTarget[] = [];
  const rows = alignedSegments(session).map((segment, index) => {
    const row = document.createElement('article');
    row.className = 'aligned-segment';
    row.dataset.segmentId = segment.id;
    const source = document.createElement('div');
    source.className = 'aligned-segment-source';
    source.setAttribute('aria-label', msg`第 ${index + 1} 句原文`);
    source.textContent = presentationText(session, segment.originalText);
    const target = document.createElement('div');
    target.className = 'aligned-segment-target';
    target.setAttribute('aria-label', msg`第 ${index + 1} 句译文`);
    targets.push({
      container: target,
      text: presentationText(session, segment.translatedText),
      renderLatex,
    });
    row.append(source, target);
    return row;
  });
  translationText.replaceChildren(...rows);
  return renderTranslationContents(
    targets,
    (metrics) => recordResultRenderPerformance(requestId, metrics),
  );
}

function syncTranslationViewSwitch(session: PdfSidePanelSession): boolean {
  const available = session.status === 'complete' && alignedSegments(session).length > 0;
  translationViewSwitch.hidden = !available;
  const aligned = available && alignedViewPreferred;
  translationViewFull.classList.toggle('active', !aligned);
  translationViewFull.setAttribute('aria-pressed', String(!aligned));
  translationViewAligned.classList.toggle('active', aligned);
  translationViewAligned.setAttribute('aria-pressed', String(aligned));
  translationText.classList.toggle('aligned-view', aligned);
  sourceSection.hidden = aligned;
  return aligned;
}

function presentationText(session: PdfSidePanelSession, text: string): string {
  return session.result?.sourceKind === 'image-region' || session.providerContext?.role === 'vision'
    ? normalizeVisionLatexText(text)
    : text;
}

function providerErrorContext(session: PdfSidePanelSession): string | undefined {
  const context = session.providerContext;
  const providerError = session.error && [
    'NO_API_KEY',
    'API_PERMISSION_REQUIRED',
    'API_ENDPOINT_INVALID',
    'AUTH_FAILED',
    'PAYMENT_REQUIRED',
    'MODEL_NOT_FOUND',
    'RATE_LIMITED',
    'REQUEST_TIMEOUT',
    'NETWORK_ERROR',
    'PROVIDER_ERROR',
    'EMPTY_RESPONSE',
    'INVALID_RESPONSE',
    'LATEX_VALIDATION_FAILED',
  ].includes(session.error.code);
  if (!context || !providerError) return undefined;
  const role = context.role === 'vision' ? t('PDF 公式 API') : t('文字 API');
  return msg`本次使用：${role}「${context.profileName}」 · ${context.model}`;
}

function syncSessionActions(): void {
  const hasAction = !copy.hidden || !correct.hidden || !correctionUndo.hidden;
  sessionActions.hidden = !hasAction && !status.textContent;
  const more = element<HTMLDetailsElement>('panel-more');
  const inFooter = !sessionSection.hidden && !sessionActions.hidden;
  more.classList.toggle('in-footer', inFooter);
  const parent = inFooter ? sessionActions : element<HTMLElement>('panel-more-home');
  if (more.parentElement !== parent) {
    const restoreFocus = more.contains(document.activeElement);
    more.open = false;
    parent.append(more);
    if (restoreFocus) more.querySelector<HTMLElement>(':scope > summary')?.focus({preventScroll:true});
  }
}

function setStatus(message: string, timeoutMs = 2_200): void {
  status.textContent = message;
  syncSessionActions();
  if (!message || timeoutMs <= 0) return;
  window.setTimeout(() => {
    if (status.textContent !== message) return;
    status.textContent = '';
    syncSessionActions();
  }, timeoutMs);
}

function copyActionLabel(session: PdfSidePanelSession): string {
  return session.status === 'error' && session.partialText?.trim()
    ? t('复制部分译文')
    : t('复制译文');
}

function setCopyLabel(label: string): void {
  copy.textContent = label;
  copy.ariaLabel = label;
  copy.title = label;
}

function clearCopyFeedback(): void {
  if (copyResetTimer !== undefined) window.clearTimeout(copyResetTimer);
  copyResetTimer = undefined;
  copy.removeAttribute('data-state');
  setCopyStateLabel(copy,'');
  copy.removeAttribute('aria-busy');
  copyFeedback.textContent = '';
}

function showCopySuccess(session: PdfSidePanelSession): void {
  if (currentSession !== session) return;
  clearCopyFeedback();
  setStatus('');
  copy.dataset.state = 'success';
  setCopyStateLabel(copy,t('已复制'));
  setCopyLabel(t('已复制'));
  window.requestAnimationFrame(() => {
    if (currentSession === session && copy.dataset.state === 'success') {
      copyFeedback.textContent = t('译文已复制到剪贴板');
    }
  });
  copyResetTimer = window.setTimeout(() => {
    copyResetTimer = undefined;
    if (currentSession !== session || copy.dataset.state !== 'success') return;
    copy.removeAttribute('data-state');
    setCopyStateLabel(copy,'');
    setCopyLabel(copyActionLabel(session));
    copyFeedback.textContent = '';
  }, 1_800);
}

function syncSourceDisclosure(session: PdfSidePanelSession, renderRevision: number): void {
  if (sourceLayoutFrame !== undefined) window.cancelAnimationFrame(sourceLayoutFrame);
  sourceLayoutFrame = undefined;
  if (!sourceExpanded) sourceText.scrollTop = 0;
  sourceText.classList.toggle('expanded', sourceExpanded);
  sourceToggle.textContent = sourceExpanded ? t('收起') : t('展开');
  sourceToggle.setAttribute('aria-expanded', String(sourceExpanded));
  sourceToggle.setAttribute('aria-label', sourceExpanded ? t('收起原文') : t('展开完整原文'));
  sourceToggle.title=sourceToggle.getAttribute('aria-label')!;
  sourceToggle.hidden = !sourceCanExpand;
  if (sourceExpanded) return;

  sourceLayoutFrame = window.requestAnimationFrame(() => {
    sourceLayoutFrame = undefined;
    if (
      renderRevision !== translationRenderRevision
      || !isSamePdfSidePanelSession(currentSession, session)
    ) return;
    sourceCanExpand = sourceText.scrollHeight > sourceText.clientHeight + 1;
    sourceToggle.hidden = !sourceCanExpand;
  });
}

function scheduleStreamViewportFollow(
  session: PdfSidePanelSession,
  renderRevision: number,
  shouldFollow: boolean,
): void {
  if (!shouldFollow) return;
  queueMicrotask(() => {
    const scrollRoot = document.scrollingElement;
    if (
      !scrollRoot
      || renderRevision !== translationRenderRevision
      || !isSamePdfSidePanelSession(currentSession, session)
      || bilingualPageCopyMenu.open
    ) return;
    setReadingScrollTop(scrollRoot.scrollHeight);
  });
}

function readingIdentity(session: PdfSidePanelSession | null | undefined): string | undefined {
  if (!session) return undefined;
  return `${session.tabId}:${session.result?.requestId ?? session.requestId}`;
}

function readingBounds(): {
  top: number;
  bottom: number;
  range: number;
  viewportTop: number;
} | undefined {
  const scrollRoot = document.scrollingElement;
  if (!scrollRoot || resultSection.hidden) return undefined;
  const historyHeight = webHistoryNavigation.hidden
    ? 0
    : webHistoryNavigation.getBoundingClientRect().height;
  const viewportTop = appHeader.getBoundingClientRect().bottom + historyHeight + 8;
  const absoluteResultTop = scrollRoot.scrollTop + resultSection.getBoundingClientRect().top;
  const bottom = Math.max(0, scrollRoot.scrollHeight - scrollRoot.clientHeight);
  const top = Math.min(bottom, Math.max(0, absoluteResultTop - viewportTop));
  return { top, bottom, range: Math.max(0, bottom - top), viewportTop };
}

function setReadingScrollTop(scrollTop: number): void {
  const scrollRoot = document.scrollingElement;
  if (!scrollRoot) return;
  scrollRoot.scrollTop = Math.max(0, Math.min(
    scrollTop,
    scrollRoot.scrollHeight - scrollRoot.clientHeight,
  ));
}

function markReadingInteraction(): void {
  readingInteractionRevision += 1;
}

function rememberCurrentReadingPosition(): void {
  const session = currentSession;
  const identity = readingIdentity(session);
  const scrollRoot = document.scrollingElement;
  const bounds = readingBounds();
  if (
    !session
    || session.status !== 'complete'
    || !identity
    || !scrollRoot
    || !bounds
    || translationText.classList.contains('correction-mode')
    || pendingReadingStartIdentity === identity
  ) return;
  const progress = bounds.range > 0
    ? Math.min(1, Math.max(0, (scrollRoot.scrollTop - bounds.top) / bounds.range))
    : 0;
  const position: SidePanelReadingPosition = {
    progress,
    scrollTop: scrollRoot.scrollTop,
    atBottom: bounds.bottom - scrollRoot.scrollTop <= 1,
  };
  const segment = [...translationText.querySelectorAll<HTMLElement>('.aligned-segment')]
    .find((candidate) => candidate.getBoundingClientRect().bottom > bounds.viewportTop + 1);
  if (segment?.dataset.segmentId) {
    position.segmentId = segment.dataset.segmentId;
    position.segmentOffset = segment.getBoundingClientRect().top - bounds.viewportTop;
  }
  storeReadingPosition(identity, position);
}

function storeReadingPosition(identity: string, position: SidePanelReadingPosition): void {
  readingPositions.delete(identity);
  readingPositions.set(identity, position);
  while (readingPositions.size > 40) {
    const oldest = readingPositions.keys().next().value as string | undefined;
    if (!oldest) break;
    readingPositions.delete(oldest);
  }
}

function resolveReadingRenderIntent(
  session: PdfSidePanelSession | null | undefined,
  requested: ReadingRenderIntent,
  previousIdentity: string | undefined,
  previousComplete: boolean,
): ResolvedReadingRenderIntent {
  const nextIdentity = readingIdentity(session);
  if (!nextIdentity) return 'none';
  const markPendingStart = () => {
    if (pendingReadingStartIdentity === nextIdentity) return;
    pendingReadingStartIdentity = nextIdentity;
    pendingReadingStartInteractionRevision = readingInteractionRevision;
  };
  const clearPendingStart = () => {
    if (pendingReadingStartIdentity !== nextIdentity) return;
    pendingReadingStartIdentity = undefined;
    pendingReadingStartInteractionRevision = readingInteractionRevision;
  };
  if (requested === 'start') {
    markPendingStart();
    return 'start';
  }
  if (requested === 'restore') {
    if (readingPositions.has(nextIdentity)) {
      clearPendingStart();
      return 'restore';
    }
    markPendingStart();
    return 'start';
  }
  if (pendingReadingStartIdentity === nextIdentity && session?.status === 'complete') {
    if (pendingReadingStartInteractionRevision !== readingInteractionRevision) {
      clearPendingStart();
      return 'none';
    }
    return 'start';
  }
  if (nextIdentity !== previousIdentity) {
    if (readingPositions.has(nextIdentity)) {
      clearPendingStart();
      return 'restore';
    }
    markPendingStart();
    return 'start';
  }
  if (previousComplete && session?.status === 'complete') {
    return readingPositions.has(nextIdentity) ? 'restore' : 'start';
  }
  if (!previousComplete && session?.status === 'complete') {
    if (readingPositions.has(nextIdentity)) return 'restore';
    markPendingStart();
    return 'start';
  }
  return 'none';
}

function updateReadingNavigation(): void {
  const scrollRoot = document.scrollingElement;
  const bounds = readingBounds();
  const longResult = Boolean(
    currentSession?.status === 'complete'
    && !translationText.classList.contains('correction-mode')
    && scrollRoot
    && bounds
    && bounds.range > Math.max(24, scrollRoot.clientHeight * .08)
  );
  const visibilityChanged = readingNavigation.hidden === longResult;
  readingNavigation.hidden = !longResult;
  if (!longResult || !scrollRoot || !bounds) {
    readingTop.disabled = true;
    readingBottom.disabled = true;
    return;
  }
  const ratio = bounds.range > 0
    ? Math.min(1, Math.max(0, (scrollRoot.scrollTop - bounds.top) / bounds.range))
    : 0;
  const percentage = Math.round(ratio * 100);
  const atTop = scrollRoot.scrollTop <= bounds.top + 1;
  const atBottom = bounds.bottom - scrollRoot.scrollTop <= 1;
  readingProgress.value = atTop ? t('顶部') : atBottom ? t('底部') : `${percentage}%`;
  readingProgress.textContent = readingProgress.value;
  readingProgress.setAttribute('aria-label', msg`译文阅读进度 ${percentage}%`);
  readingTop.disabled = atTop;
  readingBottom.disabled = atBottom;
  if (visibilityChanged) window.requestAnimationFrame(updateReadingNavigation);
}

function applyReadingPosition(
  session: PdfSidePanelSession,
  intent: ResolvedReadingRenderIntent,
  savedPosition?: SidePanelReadingPosition,
): void {
  if (intent === 'none' || translationText.classList.contains('correction-mode')) return;
  const identity = readingIdentity(session);
  // A late translation render must not move the webpage menu the user opened.
  if (bilingualPageCopyMenu.open) {
    if (session.status === 'complete' && pendingReadingStartIdentity === identity) {
      pendingReadingStartIdentity = undefined;
    }
    return;
  }
  const bounds = readingBounds();
  const scrollRoot = document.scrollingElement;
  if (!identity || !bounds || !scrollRoot) return;
  const position = intent === 'restore' ? savedPosition ?? readingPositions.get(identity) : undefined;
  if (!position) {
    setReadingScrollTop(bounds.top);
    if (session.status === 'complete' && pendingReadingStartIdentity === identity) {
      pendingReadingStartIdentity = undefined;
    }
    return;
  }
  if (position.atBottom) {
    setReadingScrollTop(bounds.bottom);
    return;
  }
  const segment = position.segmentId
    ? [...translationText.querySelectorAll<HTMLElement>('.aligned-segment')]
      .find((candidate) => candidate.dataset.segmentId === position.segmentId)
    : undefined;
  if (segment && position.segmentOffset !== undefined) {
    setReadingScrollTop(
      scrollRoot.scrollTop
      + segment.getBoundingClientRect().top
      - bounds.viewportTop
      - position.segmentOffset,
    );
    return;
  }
  setReadingScrollTop(
    bounds.range > 0 ? bounds.top + position.progress * bounds.range : position.scrollTop,
  );
}

function scheduleReadingState(
  session: PdfSidePanelSession,
  renderRevision: number,
  intent: ResolvedReadingRenderIntent,
  interactionRevision: number,
  savedPosition?: SidePanelReadingPosition,
): void {
  window.requestAnimationFrame(() => {
    if (
      renderRevision !== translationRenderRevision
      || readingIdentity(currentSession) !== readingIdentity(session)
    ) return;
    // Navigation visibility affects the scroll range. Measure after showing it.
    updateReadingNavigation();
    if (interactionRevision === readingInteractionRevision) {
      applyReadingPosition(session, intent, savedPosition);
    }
    updateReadingNavigation();
  });
}

function scrollReadingToEdge(edge: 'top' | 'bottom'): void {
  if (!readingBounds() || readingNavigation.hidden) return;
  const moveFocus = document.activeElement === readingTop || document.activeElement === readingBottom;
  markReadingInteraction();
  const interactionRevision = readingInteractionRevision;
  const applyEdge = () => {
    if (interactionRevision !== readingInteractionRevision) return;
    const bounds = readingBounds();
    if (!bounds) return;
    setReadingScrollTop(edge === 'top' ? bounds.top : bounds.bottom);
    rememberCurrentReadingPosition();
    updateReadingNavigation();
  };
  applyEdge();
  // Re-anchor after sticky controls and late font/layout work have settled.
  window.requestAnimationFrame(applyEdge);
  if (moveFocus) {
    window.queueMicrotask(() => (edge === 'top' ? readingBottom : readingTop)
      .focus({ preventScroll: true }));
  }
}

function hidePdfAccessAlert(): void {
  pdfAccessAlert.hidden = true;
}

function showPdfAccessAlert(title: string, message: string, steps: string[]): void {
  pdfAccessTitle.textContent = title;
  pdfAccessMessage.textContent = message;
  pdfAccessSteps.replaceChildren(...steps.map((text) => {
    const item = document.createElement('li');
    item.textContent = text;
    return item;
  }));
  pdfAccessAlert.hidden = false;
}

function showHiddenPdfSourceAlert(): void {
  const brandCopy = browserBrandCopy();
  showPdfAccessAlert(
    t(brandCopy.hiddenPdfSourceTitle),
    t('如果这是本地 PDF，通常是 Pi Translator 尚未获准访问文件 URL。'),
    [
      t(brandCopy.openExtensionDetailsStep),
      t('开启“允许访问文件 URL”，回到原 PDF 后重新检测。'),
    ],
  );
}

async function requestPdfSourceAccess(sourceUrl: string): Promise<boolean> {
  const source = parsePdfSourceUrl(sourceUrl);
  if (!source) return false;
  if (
    source.protocol === 'file:' &&
    !(await browser.extension.isAllowedFileSchemeAccess())
  ) {
    const brandCopy = browserBrandCopy();
    showPdfAccessAlert(
      t('还差一步：允许读取本地 PDF'),
      t(brandCopy.fileUrlDefaultBlockedDetail),
      [
        t(brandCopy.openExtensionDetailsStep),
        t('开启“允许访问文件 URL”，回到原 PDF 后重新检测。'),
      ],
    );
    return false;
  }
  const origin = pdfPermissionPattern(sourceUrl);
  if (!origin) return true;
  let granted = false;
  try {
    // Preserve Edge's transient user activation: request directly from the
    // click path instead of awaiting a separate contains() call first.
    granted = await browser.permissions.request({ origins: [origin] });
  } catch {
    granted = false;
  }
  if (!granted) {
    showPdfAccessAlert(
      t('需要当前 PDF 所在站点的读取权限'),
      msg`Pi PDF 只会申请 ${source.protocol === 'file:' ? t('本地文件') : source.origin}，不会因此读取其他网站。`,
      [
        t(browserBrandCopy().allowInBrowserPromptStep),
        t('授权后再次点击“用 Pi 打开”。'),
      ],
    );
    return false;
  }
  hidePdfAccessAlert();
  return true;
}

async function recoverActivePdfSource(): Promise<string | undefined> {
  const session = activeSession();
  if (!session) return undefined;
  const tab = await browser.tabs.get(session.tabId);
  const sourceUrl = edgePdfSourceUrl({ ...(tab.url ? { tabUrl: tab.url } : {}) });
  if (!sourceUrl) return undefined;
  currentSession = {
    ...session,
    pageUrl: sourceUrl,
    sourceLabel: parsePdfSourceUrl(sourceUrl)?.pathname.split('/').at(-1) || session.sourceLabel,
  };
  render(currentSession);
  return sourceUrl;
}

let correctionTermsController:AbortController|undefined;
let correctionPort: ReturnType<typeof browser.tabs.connect> | undefined;
let deferredSession: PdfSidePanelSession | undefined;
let deferredTab: {tabId: number; windowId: number} | undefined;

function finishCorrection(saved: boolean, anchor: SidePanelReadingPosition | undefined): void {
  const nextTab = deferredTab, incoming = deferredSession;
  deferredSession = undefined;
  deferredTab = undefined;
  // A saved correction can have a new result ID. Carry the position of the
  // translation across that ID change, never the scroll offset of the form.
  const identity = readingIdentity(currentSession);
  if (anchor && identity) storeReadingPosition(identity, anchor);
  translationText.classList.remove('correction-mode');
  syncBilingualPageControl();
  correctionPort?.disconnect();
  correctionPort = undefined;
  if (nextTab) {
    activateSidebarTab(nextTab);
    return;
  }
  if (incoming && (!saved || incoming.requestId !== currentSession?.requestId)) {
    renderIncomingSession(incoming);
    return;
  }
  if (saved && latestWebSession?.requestId === currentSession?.requestId) {
    latestWebSession = currentSession;
  }
  render(currentSession, 'restore');
  queueMicrotask(() => (saved ? undoCorrection : document.querySelector<HTMLElement>('#panel-more > summary'))?.focus({preventScroll:true}));
}

function render(
  session: PdfSidePanelSession | null | undefined,
  readingIntent: ReadingRenderIntent = 'automatic',
): void {
  if (translationText.classList.contains('correction-mode')) return;
  const previousIdentity = readingIdentity(currentSession);
  const previousComplete = currentSession?.status === 'complete';
  // Capture the previous layout before making its completed status visible again.
  if (previousComplete && !translationText.querySelector('.correction-editor')) rememberCurrentReadingPosition();
  const sameSession = Boolean(session && isSamePdfSidePanelSession(currentSession, session));
  const nextIdentity = readingIdentity(session);
  if (sameSession && previousComplete && previousIdentity && nextIdentity
    && previousIdentity !== nextIdentity && session?.result?.revision?.kind === 'manual') {
    // The committed undo may be broadcast before the button receives its reply.
    const position = readingPositions.get(previousIdentity);
    if (position) storeReadingPosition(nextIdentity, position);
  }
  delete translationState.dataset.metadata;
  lookupSetup.hidden = true;
  releaseVocabularyButton(saveVocabularyWord);
  translationHeading.removeAttribute('title');
  const resolvedReadingIntent = resolveReadingRenderIntent(
    session,
    readingIntent,
    previousIdentity,
    previousComplete,
  );
  const readingInteractionAtRender = readingInteractionRevision;
  // Keep one pre-render anchor for both text and asynchronous formula rendering.
  // Scroll events from intermediate layouts must not become the restore target.
  const readingPositionAtRender = resolvedReadingIntent === 'restore'
    ? readingPositions.get(readingIdentity(session)!)
    : undefined;
  if (!sameSession) element<HTMLDetailsElement>('panel-more').open = false;
  openPiReader.hidden = !session;
  const scrollRoot = document.scrollingElement;
  const followStreamOutput = Boolean(
    sameSession
    && currentSession?.status === 'translating'
    && scrollRoot
    && shouldFollowStreamPreview({
      scrollTop: scrollRoot.scrollTop,
      scrollHeight: scrollRoot.scrollHeight,
      clientHeight: scrollRoot.clientHeight,
    }),
  );
  if (!sameSession) {
    formulaRenderOverride = undefined;
    sourceExpanded = false;
    sourceCanExpand = false;
  }
  if (sourceLayoutFrame !== undefined) window.cancelAnimationFrame(sourceLayoutFrame);
  sourceLayoutFrame = undefined;
  clearCopyFeedback();
  correctionTermsController?.abort();correctionTermsController=undefined;
  translationText.classList.remove('aligned-view');
  translationViewSwitch.hidden = true;
  sourceSection.hidden = false;
  readingNavigation.hidden = true;
  currentSession = session ?? undefined;
  syncNativePdfReaderTip();
  syncWebHistoryNavigation(currentSession);
  syncTargetLanguageControl(currentSession);
  const renderRevision = ++translationRenderRevision;
  if (session) {
    scheduleStreamViewportFollow(
      session,
      renderRevision,
      followStreamOutput && resolvedReadingIntent === 'none',
    );
    if (session.status !== 'complete') {
      scheduleReadingState(
        session,
        renderRevision,
        resolvedReadingIntent,
        readingInteractionAtRender,
        readingPositionAtRender,
      );
    }
  }
  emptyState.hidden = Boolean(session);
  sessionSection.hidden = !session;
  if (!session) {
    translationHeading.textContent = t('译文');
    lexicalLookup.hidden = true;
    stopSpeaking();
    finishProgress();
    retryFocusPending = false;
    retryStatusFocusPending = false;
    retryFocusTabId = undefined;
    stopPendingRequestId = undefined;
    stopTranslation.hidden = true;
    errorMessage.hidden = true;
    errorMessage.textContent = '';
    correct.hidden = true;
    explainPassageButton.hidden = true;
    correctionUndo.hidden = true;
    copy.hidden = true;
    sessionActions.hidden = true;
    element<HTMLDetailsElement>('panel-more').open = false;
    element<HTMLElement>('panel-more-home').append(element<HTMLDetailsElement>('panel-more'));
    element<HTMLDetailsElement>('panel-more').classList.remove('in-footer');
    sourceToggle.hidden = true;
    sourceText.classList.remove('expanded');
    return;
  }
  if (retryFocusPending && retryFocusTabId !== session.tabId) {
    retryFocusPending = false;
    retryStatusFocusPending = false;
    retryFocusTabId = undefined;
  }

  sourceLabel.textContent = session.sourceLabel;
  sourceLabel.title = session.sourceLabel;
  const isWebSession = session.sourceKind === 'web';
  webSidebarSwitch.hidden = !isWebSession || session.status !== 'complete';
  syncWebRegionAction(isWebSession);
  syncContinuousTranslationControl(isWebSession);
  const historicalWebResult = isWebSession && viewingWebHistory;
  appSubtitle.textContent = isWebSession ? t('网页划词翻译') : t('PDF 划词翻译');
  sourceKindLabel.textContent = isWebSession ? t('当前网页') : t('当前 PDF');
  sourceLabel.title=`${sourceKindLabel.textContent} · ${session.sourceLabel}`;
  appSubtitle.title=appSubtitle.textContent??'';
  sourceText.textContent = presentationText(session, session.sourceText);
  syncSourceDisclosure(session, renderRevision);
  const pdfSource = isWebSession ? undefined : parsePdfSourceUrl(session.pageUrl);
  const pageNumber = session.pageNumber ?? pdfInitialPage(session.pageUrl);
  const needsVisionHint = session.providerContext?.role === 'vision';
  pdfReaderGuideAction.hidden = isWebSession;
  pdfReaderGuideAction.textContent = pdfSource ? t('用 Pi 打开 PDF') : t('查看读取权限');
  readerHintText.hidden = isWebSession || !needsVisionHint;
  const pageSuffix = pageNumber ? msg`，并定位到第 ${pageNumber} 页` : '';
  readerHintText.textContent = needsVisionHint
    ? currentBrowserBrand() === 'chrome'
      ? msg`Chrome 原生阅读器未提供选区图像；本次只传递选中文字。复杂公式可用 Pi 打开后截图识别${pageSuffix}。`
      : msg`Edge 原生阅读器未提供选区图像；本次只传递选中文字。复杂公式可用 Pi 打开后截图识别${pageSuffix}。`
    : '';
  openPiReader.textContent = isWebSession
    ? t('改用浮动侧栏')
    : pdfSource
      ? t('用 Pi 打开')
      : t('解决 PDF 读取权限');
  if (isWebSession || pdfSource) hidePdfAccessAlert();
  else showHiddenPdfSourceAlert();

  const isTranslating = session.status === 'translating';
  const explicitlyStopped = session.status === 'error' &&
    session.error?.code === 'REQUEST_ABORTED' &&
    !session.error.retryable;
  const stoppedFromControl = !isTranslating && stopPendingRequestId === session.requestId;
  if (!isTranslating || stopPendingRequestId !== session.requestId) {
    stopPendingRequestId = undefined;
  }
  const preservedPartial = session.status === 'error' ? session.partialText?.trim() : undefined;
  const copyableText = session.status === 'complete'
    ? session.result?.translatedText
    : preservedPartial;
  progressTrack.hidden = !isTranslating;
  stopTranslation.hidden = !isTranslating;
  stopTranslation.disabled = stopPendingRequestId === session.requestId;
  stopTranslation.textContent = stopTranslation.disabled ? t('停止中') : t('停止');
  stopTranslation.title = stopTranslation.disabled ? t('正在停止翻译') : t('停止翻译');
  errorMessage.hidden = true;
  errorMessage.textContent = '';
  errorActions.hidden = session.status !== 'error';
  retry.hidden = false;
  retry.disabled = false;
  retry.textContent = t('重试');
  retry.title = '';
  retry.classList.remove('primary');
  errorSettings.hidden = false;
  errorSettings.textContent = t('检查设置');
  errorSettings.classList.remove('primary');
  errorSettings.classList.add('secondary');
  copy.hidden = !copyableText;
  copy.disabled = !copyableText;
  setCopyLabel(copyActionLabel(session));
  correct.hidden = historicalWebResult || session.status !== 'complete' || !session.result?.translatedText;
  correct.disabled = correct.hidden;
  explainPassageButton.hidden=correct.hidden;
  correctionUndo.hidden = historicalWebResult || !session.correctionReceipt || session.status !== 'complete';
  correctionUndo.classList.remove('is-error');
  correctionUndo.removeAttribute('aria-busy');
  correctionUndo.setAttribute('role', 'status');
  correctionUndo.setAttribute('aria-live', 'polite');
  correctionUndoMessage.textContent = t('已修正 ·');
  undoCorrection.disabled = correctionUndo.hidden;
  undoCorrection.textContent = t('撤销');
  syncSessionActions();
  translationText.classList.toggle('pending', isTranslating && !session.partialText);
  translationText.classList.toggle(
    'error',
    session.status === 'error' && !preservedPartial && !explicitlyStopped,
  );
  if (session.status !== 'complete') {
    translationHeading.textContent = t('译文');
    lexicalLookup.hidden = true;
    stopSpeaking();
  }

  if (isTranslating) {
    formulaView.hidden = true;
    syncTranslationProgress(session);
    translationText.textContent = session.partialText || '';
    if (retryStatusFocusPending) {
      queueMicrotask(() => {
        if (!retryStatusFocusPending) return;
        retryStatusFocusPending = false;
        if (currentSession?.status === 'translating') {
          translationState.focus({ preventScroll: true });
        }
      });
    }
    return;
  }

  finishProgress();

  if (session.status === 'error' && session.error) {
    formulaView.hidden = true;
    const waitingForConfirmation =
      session.settingsRecoveryConfirmation?.failedRequestId === session.requestId;
    if (waitingForConfirmation) {
      translationState.textContent = t('配置已完成 · 等待确认');
      retry.hidden = false;
      retry.textContent = t('确认重新翻译');
      retry.title = t('使用刚保存的配置发起一次新的翻译请求');
      retry.classList.add('primary');
      errorSettings.hidden = true;
      errorActions.hidden = false;
      translationText.textContent = preservedPartial
        ? presentationText(session, preservedPartial)
        : t('配置已完成。为避免意外调用 API，请确认后再重新翻译。');
      if (preservedPartial) {
        errorMessage.textContent = t('上方部分译文已保留；为避免重复调用 API，请确认后再重新翻译。');
        errorMessage.hidden = false;
      }
      return;
    }
    translationState.textContent = explicitlyStopped
      ? preservedPartial
        ? t('已停止 · 已保留部分译文')
        : t('已停止')
      : preservedPartial
        ? t('翻译中断 · 已保留部分译文')
        : t('翻译失败');
    const exactPdfMessage = [
      'EMPTY_SELECTION',
      'REQUEST_ABORTED',
      'UNSUPPORTED_PAGE',
    ].includes(session.error.code);
    const message =
      exactPdfMessage && session.error.message
        ? session.error.message
        : translationErrorMessage(session.error.code, session.error.message);
    const recovery = translationErrorRecovery(
      session.error.code,
      session.error.retryable,
      recoveryRole(session),
    );
    retry.hidden = !recovery.showRetry;
    errorSettings.hidden = !recovery.settingsFocus;
    errorSettings.textContent = recovery.settingsLabel ?? t('检查设置');
    errorSettings.dataset.settingsFocus = recovery.settingsFocus ?? '';
    errorSettings.classList.toggle('secondary', recovery.showRetry);
    errorSettings.classList.toggle('primary', !recovery.showRetry && Boolean(recovery.settingsFocus));
    errorActions.hidden = !recovery.showRetry && !recovery.settingsFocus;
    const providerContext = providerErrorContext(session);
    const errorText = providerContext
      ? `${message}\n\n${providerContext}`
      : message;
    if (preservedPartial) {
      translationText.textContent = presentationText(session, preservedPartial);
      if (!explicitlyStopped) {
        errorMessage.textContent = errorText;
        errorMessage.hidden = false;
      }
    } else {
      translationText.textContent = errorText;
    }
    if (retryFocusPending) {
      const shouldRestoreFocus = retryStatusFocusPending || document.activeElement === translationState;
      retryFocusPending = false;
      retryStatusFocusPending = false;
      retryFocusTabId = undefined;
      const focusTarget = recovery.showRetry
        ? retry
        : recovery.settingsFocus
          ? errorSettings
          : translationState;
      if (shouldRestoreFocus) queueMicrotask(() => focusTarget.focus({ preventScroll: true }));
    }
    if (stoppedFromControl) {
      queueMicrotask(() => (preservedPartial ? copy : translationState).focus({ preventScroll: true }));
    }
    return;
  }

  const completedState = translationCompletionStatus(session.result ?? {});
  renderLexicalLookup(session);
  translationState.textContent = completedState;
  translationState.dataset.metadata='true';
  translationHeading.title=completedState;
  translationHeading.setAttribute('aria-describedby',translationState.id);
  const translatedText = presentationText(
    session,
    session.result?.translatedText ?? session.partialText ?? '',
  );
  const hasLatex = containsRenderableLatex(translatedText);
  const renderLatex = formulaRenderOverride ?? autoRenderLatex;
  const renderAligned = syncTranslationViewSwitch(session);
  formulaView.hidden = !hasLatex;
  formulaView.textContent = renderLatex ? t('源码') : t('公式');
  formulaView.title = renderLatex ? t('显示可编辑的 LaTeX 源码') : t('渲染译文中的 LaTeX 公式');
  formulaView.setAttribute('aria-pressed', String(renderLatex));
  const resultRequestId = session.result?.requestId ?? session.requestId;
  const renderPromise = renderAligned
    ? renderAlignedTranslation(session, hasLatex && renderLatex, resultRequestId)
    : renderTranslationText(translatedText, hasLatex && renderLatex, resultRequestId);
  // Queue after source disclosure measurement, which can change the page height.
  scheduleReadingState(
    session,
    renderRevision,
    resolvedReadingIntent,
    readingInteractionAtRender,
    readingPositionAtRender,
  );
  if (hasLatex && renderLatex) {
    const identity = progressIdentity(session);
    activeProgressIdentity = identity;
    activeProgressStage = 'rendering';
    activeProgressFeedback = undefined;
    progressFeedback.begin(identity, 'rendering');
    void renderPromise.finally(() => {
      if (
        renderRevision !== translationRenderRevision
        || currentSession?.status !== 'complete'
        || currentSession.requestId !== identity.requestId
        || currentSession.startedAt !== identity.revisionKey
      ) {
        return;
      }
      finishProgress();
      translationState.textContent = completedState;
      translationState.dataset.metadata='true';
      translationHeading.title=completedState;
      scheduleReadingState(
        session,
        renderRevision,
        resolvedReadingIntent,
        readingInteractionAtRender,
        readingPositionAtRender,
      );
    }).catch(() => undefined);
  }
  if (retryFocusPending) {
    const shouldRestoreFocus = retryStatusFocusPending || document.activeElement === translationState;
    retryFocusPending = false;
    retryStatusFocusPending = false;
    retryFocusTabId = undefined;
    if (shouldRestoreFocus) queueMicrotask(() => copy.focus({ preventScroll: true }));
  }
}

speakSource.addEventListener('click', () => {
  const result = currentSession?.result;
  if (!result || typeof window.speechSynthesis === 'undefined' ||
      typeof SpeechSynthesisUtterance === 'undefined') return;
  if (activeSpeechRequestId === result.requestId) {
    stopSpeaking();
    return;
  }
  stopSpeaking();
  const language = lookupSpeechLanguage(result.originalText,result.detectedLanguage);
  const voice = language && selectLocalSpeechVoice(window.speechSynthesis.getVoices(), language);
  if (!voice) {
    setStatus(t('未找到可用的本机语音'));
    return;
  }
  activeSpeechRequestId = result.requestId;
  speakSource.classList.add('active');
  speakSource.setAttribute('aria-pressed', 'true');
  const utterance = new SpeechSynthesisUtterance(result.originalText);
  utterance.voice = voice;
  utterance.lang = voice.lang;
  const finish = (): void => {
    if (activeSpeechRequestId !== result.requestId) return;
    activeSpeechRequestId = undefined;
    speakSource.classList.remove('active');
    speakSource.setAttribute('aria-pressed', 'false');
  };
  utterance.onend = finish;
  utterance.onerror = finish;
  window.speechSynthesis.speak(utterance);
});

async function loadActiveSession(
  activated?: { tabId: number; windowId: number },
): Promise<void> {
  const isCurrentLoad = sessionLoadGate.begin();
  let requestedTabId: number | undefined;
  let requestedTabUrl: string | undefined;
  if (activated) {
    requestedTabId = activated.tabId;
    activeWindowId = activated.windowId;
    const tab = await browser.tabs.get(requestedTabId).catch(() => undefined);
    if (!isCurrentLoad()) return;
    requestedTabUrl = tab?.url;
  } else {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (!isCurrentLoad()) return;
    requestedTabId = tab?.id;
    requestedTabUrl = tab?.url;
    activeWindowId = tab?.windowId;
  }
  if (activeTabId !== requestedTabId) {
    resetWebHistoryState();
    continuousTranslationPaused = false;
    continuousTranslationPending = false;
    bilingualPageState = { ...EMPTY_BILINGUAL_PAGE_STATE };
    bilingualPagePending = false;
    clearTargetLanguagePending();
  }
  activeTabId = requestedTabId;
  activeTabUrl = requestedTabUrl;
  const nextEmptyContext = await resolveEmptyContext(requestedTabId, requestedTabUrl);
  if (!isCurrentLoad()) return;
  showEmptyContext(nextEmptyContext);
  syncBilingualPageControl();
  if (requestedTabId === undefined) {
    render(undefined);
    return;
  }
  const [
    response,
    capturePermissionPrompt,
    continuousTranslationState,
    bilingualStateResponse,
  ] = await Promise.all([
    browser.runtime.sendMessage({
      type: 'GET_PDF_SIDE_PANEL_SESSION',
      payload: { tabId: requestedTabId },
    } satisfies RuntimeMessage) as Promise<RuntimeResponse<{
      session: PdfSidePanelSession | null;
    }>>,
    browser.runtime.sendMessage({
      type: 'GET_WEB_CAPTURE_PERMISSION_PROMPT',
      payload: { tabId: requestedTabId },
    } satisfies RuntimeMessage) as Promise<RuntimeResponse<{ pending: boolean }>>,
    nextEmptyContext.kind === 'web'
      ? browser.runtime.sendMessage({
          type: 'GET_CONTINUOUS_TRANSLATION_STATE',
          payload: { tabId: requestedTabId },
        } satisfies RuntimeMessage) as Promise<RuntimeResponse<{ paused: boolean }>>
      : Promise.resolve(undefined),
    bilingualPageAvailable()
      ? browser.runtime.sendMessage({
          type: 'GET_BILINGUAL_PAGE_STATE',
          payload: { tabId: requestedTabId },
        } satisfies RuntimeMessage) as Promise<BilingualPageStateResponse>
      : Promise.resolve(undefined),
  ]);
  if (!isCurrentLoad() || activeTabId !== requestedTabId) return;
  if (continuousTranslationState?.ok) {
    applyContinuousTranslationState(continuousTranslationState.data.paused);
  }
  if (bilingualStateResponse?.ok) {
    bilingualPageState = bilingualStateResponse.data.state;
  }
  syncBilingualPageControl();
  const capturePermissionRecoveryPending = capturePermissionPrompt.ok &&
    capturePermissionPrompt.data.pending;
  // Opening the side panel only to authorize webpage capture must not switch
  // translation surfaces or dismiss the failed region's recovery controls.
  if (nextEmptyContext.kind === 'web' && !capturePermissionRecoveryPending) {
    // Chromium may recreate the panel when switching tabs or returning from
    // settings. Mounting a panel is never proof that the user chose to switch
    // this page away from its floating trigger. Explicit openers signal that
    // separately, after the corresponding user gesture succeeds.
    void browser.tabs.sendMessage(requestedTabId, {
      type: 'BROWSER_SIDEBAR_ACTIVE',
      passive: response.ok && response.data.session ? 'resume' : 'tab',
    } satisfies RuntimeMessage).catch(() => undefined);
  }
  if (!response.ok) {
    render(undefined);
    setEmptyStatus(translationErrorMessage(response.error.code, response.error.message), true);
    return;
  }
  renderIncomingSession(response.data.session);
  if (capturePermissionRecoveryPending) {
    showWebCapturePermissionRecovery(requestedTabId);
  }
}

function activeSession(): PdfSidePanelSession | undefined {
  if (currentSession?.tabId === activeTabId) return currentSession;
  setStatus(t('当前标签页已切换，正在刷新翻译会话'));
  void loadActiveSession().catch(() => setStatus(t('无法读取当前翻译会话')));
  return undefined;
}

webHistoryOlder.addEventListener('click', () => {
  showWebHistoryEntry(webHistoryIndex + 1);
});

webHistoryNewer.addEventListener('click', () => {
  showWebHistoryEntry(webHistoryIndex - 1);
});

function openCorrectionEditor(): void {
  const session = activeSession();
  if (!session?.result || session.status !== 'complete' || translationText.classList.contains('correction-mode')) return;
  rememberCurrentReadingPosition();
  const readingAnchor = readingPositions.get(readingIdentity(session)!);
  const sessionResult = session.result;
  const correctionSession = createManualCorrectionSession({
    translatedText: sessionResult.translatedText,
    sourceText: session.sourceText,
  });
  const draft = createManualCorrectionDraft(correctionSession);
  const panel = document.createElement('div');
  panel.className = 'correction-editor';
  panel.setAttribute('role', 'group');
  panel.setAttribute('aria-label', t('修正译文，公式已锁定'));
  const parts = document.createElement('div');
  parts.className = 'correction-parts';
  const inputs = new Map<string, HTMLTextAreaElement>();
  let textPartNumber = 0;
  let formulaNumber = 0;
  for (const part of draft.parts) {
    if (part.kind === 'text') {
      if (!part.text.length) continue;
      textPartNumber += 1;
      const input = document.createElement('textarea');
      input.className = 'correction-text-part';
      input.value = part.text;
      input.maxLength = 24000;
      input.setAttribute('aria-label', msg`可编辑译文第 ${textPartNumber} 段`);
      inputs.set(part.id, input);
      parts.append(input);
    } else {
      formulaNumber += 1;
      const formula = document.createElement('div');
      formula.className = 'correction-latex';
      formula.textContent = part.text;
      formula.setAttribute('aria-label', msg`受保护公式 ${formulaNumber}，不可编辑`);
      formula.setAttribute('role', 'textbox');
      formula.setAttribute('aria-readonly', 'true');
      formula.tabIndex = 0;
      parts.append(formula);
    }
  }
  const note = document.createElement('p');
  note.className = 'correction-note';
  note.textContent = formulaNumber
    ? t('公式片段已锁定；保存只修改自然语言，不调用 API。')
    : t('保存修改不会调用 API。');
  if (session.result.alignedSegments?.length) {
    note.textContent += t(' 保存整段修正后将退出逐句对照。');
  }
  const scopeLabel = document.createElement('label');
  scopeLabel.className = 'correction-scope';
  scopeLabel.append(t('译文保存'));
  const scope = document.createElement('select');
  scope.ariaLabel = t('修正译文的保存范围');
  const stableDocument = Boolean(session.pageUrl.trim() || session.result.documentId);
  for (const [value, label] of [
    ['current', t('仅本次')],
    ['document', t('记住本文')],
  ] as const) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = label;
    option.disabled = value === 'document' && !stableDocument;
    scope.append(option);
  }
  scopeLabel.append(scope);
  const termDisclosure = document.createElement('details');
  termDisclosure.className = 'correction-term-disclosure';
  const termSummary = document.createElement('summary');
  termSummary.textContent = t('＋ 固定术语（可选）');
  const termFields = document.createElement('fieldset');
  termFields.className = 'correction-term-fields';
  const sourceLabel = document.createElement('label');
  sourceLabel.append(t('原文术语'));
  const source = document.createElement('input');
  source.maxLength = 120;
  source.placeholder = t('例如 adaptive sensing');
  source.ariaLabel = t('原文术语');
  sourceLabel.append(source);
  const targetLabel = document.createElement('label');
  targetLabel.append(t('固定译法'));
  const target = document.createElement('input');
  target.maxLength = 120;
  target.placeholder = t('例如 自适应感知');
  target.ariaLabel = t('固定译法');
  targetLabel.append(target);
  const termScopeLabel = document.createElement('label');
  termScopeLabel.className = 'correction-term-scope';
  termScopeLabel.append(t('保存到'));
  const termScope = document.createElement('select');
  termScope.ariaLabel = t('术语保存范围');
  for (const [value, label] of [
    ['document', t('本文')],
    ['global', t('全局')],
  ] as const) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = label;
    option.disabled = value === 'document' && !stableDocument;
    termScope.append(option);
  }
  if (!stableDocument) termScope.value = 'global';
  termScopeLabel.append(termScope);
  termFields.append(sourceLabel, targetLabel, termScopeLabel);
  termDisclosure.append(termSummary, termFields);
  const actions = document.createElement('div');
  actions.className = 'correction-actions';
  const feedback = document.createElement('span');
  feedback.id = 'pi-pdf-side-panel-correction-status';
  feedback.className = 'correction-feedback';
  feedback.setAttribute('role', 'status');
  feedback.setAttribute('aria-live', 'polite');
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.textContent = t('取消');
  const save = document.createElement('button');
  save.type = 'button';
  save.className = 'save';
  save.textContent = t('保存');
  actions.append(feedback, cancel, save);
  panel.append(parts, note, scopeLabel, termDisclosure, actions);
  for (const input of inputs.values()) input.setAttribute('aria-describedby', feedback.id);
  source.setAttribute('aria-describedby', feedback.id);
  target.setAttribute('aria-describedby', feedback.id);
  translationText.classList.add('correction-mode');
  syncWebRegionAction(false);
  syncContinuousTranslationControl(false);
  syncBilingualPageControl();
  sessionLoadGate.invalidate();
  if (session.sourceKind === 'web') {
    try {
      const port = browser.tabs.connect(session.tabId, {name: SIDEBAR_EDIT_PORT});
      correctionPort = port;
      port.onDisconnect.addListener(() => {
        // The original page may have navigated or may not have a content script.
        void browser.runtime.lastError;
        if (correctionPort === port) correctionPort = undefined;
      });
    } catch { /* Preserve the local editor even after a tab has closed. */ }
  }
  syncWebHistoryNavigation(session);
  syncNativePdfReaderTip();
  translationText.replaceChildren(panel);
  syncTargetLanguageControl(session);
  translationViewSwitch.hidden = true;
  sourceSection.hidden = false;
  readingNavigation.hidden = true;
  formulaView.hidden = true;
  copy.hidden = true;
  copy.disabled = true;
  correct.hidden = true;
  explainPassageButton.hidden = true;
  correctionUndo.hidden = true;
  syncSessionActions();

  cancel.addEventListener('click', () => {
    if (!isSamePdfSidePanelSession(currentSession, session)) return;
    finishCorrection(false, readingAnchor);
  });
  panel.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    cancel.click();
  });
  panel.addEventListener('focusin', (event) => {
    const control = event.target;
    if (!(control instanceof HTMLElement) || actions.contains(control)) return;
    window.requestAnimationFrame(() => {
      if (!control.isConnected) return;
      const overlap = control.getBoundingClientRect().bottom
        - actions.getBoundingClientRect().top
        + 8;
      if (overlap > 0) window.scrollBy({ top: overlap, behavior: 'auto' });
    });
  });
  const setCorrectionStatus = (message: string, isError = false): void => {
    feedback.textContent = message;
    feedback.classList.toggle('is-error', isError);
    feedback.setAttribute('role', isError ? 'alert' : 'status');
    feedback.setAttribute('aria-live', isError ? 'assertive' : 'polite');
  };
  const showSaveFailure = (message: string): void => {
    setCorrectionStatus(message, true);
    save.textContent = t('重试');
    queueMicrotask(() => {
      feedback.scrollIntoView({ block: 'nearest' });
      save.focus({ preventScroll: true });
    });
  };
  const resetSaveError = (): void => {
    if (!feedback.classList.contains('is-error')) return;
    setCorrectionStatus('');
    save.textContent = t('保存');
  };
  const clearTermErrors = (): void => {
    source.removeAttribute('aria-invalid');
    target.removeAttribute('aria-invalid');
  };
  const updateTermSummary = (): void => {
    const hasSource = Boolean(source.value.trim());
    const hasTarget = Boolean(target.value.trim());
    termDisclosure.classList.toggle('has-value', hasSource && hasTarget);
    termDisclosure.classList.toggle('has-error', hasSource !== hasTarget);
    termSummary.textContent = hasSource && hasTarget
      ? t('✓ 已填写固定术语')
      : hasSource !== hasTarget
        ? t('！固定术语待补充')
        : t('＋ 固定术语（可选）');
  };
  const showTermValidationFailure = (): void => {
    const sourceMissing = !source.value.trim();
    const targetMissing = !target.value.trim();
    const pairInvalid = !sourceMissing && !targetMissing;
    source.setAttribute('aria-invalid', String(sourceMissing || pairInvalid));
    target.setAttribute('aria-invalid', String(targetMissing || pairInvalid));
    termDisclosure.classList.remove('has-value');
    termDisclosure.classList.add('has-error');
    termSummary.textContent = t('！固定术语需检查');
    termDisclosure.open = true;
    queueMicrotask(() => (sourceMissing ? source : targetMissing ? target : source)
      .focus({ preventScroll: true }));
  };
  const focusFirstTextPart = (): void => {
    queueMicrotask(() => (inputs.values().next().value ?? scope).focus());
  };
  for (const input of inputs.values()) input.addEventListener('input', resetSaveError);
  const onTermInput = (): void => {
    clearTermErrors();
    updateTermSummary();
    resetSaveError();
  };
  source.addEventListener('input', onTermInput);
  target.addEventListener('input', onTermInput);
  const suggestions=document.createElement('div');termDisclosure.before(suggestions);
  let currentTerms:import('../../core/translation/types').GlossaryEntry[]|undefined,readUnavailable=false,retryTerms:()=>Promise<void>=async()=>{};
  const refreshSuggestions=()=>{
    if(readUnavailable){renderCorrectionTermReadFailure(suggestions,retryTerms);return}
    const corrected=draft.parts.map(part=>part.kind==='text'?(inputs.get(part.id)?.value??part.text):part.text).join('');
    renderCorrectionTermSuggestions(suggestions,(currentTerms?deduplicateCorrectionTerms(correctionTermSuggestions(session.sourceText,sessionResult.translatedText,corrected,[...(sessionResult.appliedGlossaryTerms??[]),...currentTerms]),currentTerms):[]).map(item=>({...item,context:session.sourceText.slice(0,180)})),item=>{
      if(save.disabled)return;
      if((source.value.trim()&&source.value!==item.source)||(target.value.trim()&&target.value!==item.target)){setCorrectionStatus(t('已有词条草稿已保留，请先处理当前输入。'));termDisclosure.open=true;source.focus();return}
      source.value=item.source;target.value=item.target;onTermInput();setCorrectionStatus(t('词条已填入，保存修正时一并确认。'));termDisclosure.open=true;target.focus();
    });
  };
  for(const input of inputs.values())input.addEventListener('input',refreshSuggestions);refreshSuggestions();
  correctionTermsController?.abort();correctionTermsController=new AbortController();retryTerms=watchCorrectionTerms({locator:{pageUrl:session.pageUrl,sourceLabel:session.sourceLabel,...(sessionResult.documentId?{documentId:sessionResult.documentId}:{})},language:sessionResult.targetLanguage??session.targetLanguage??'',evidence:session.sourceText,signal:correctionTermsController.signal,onPending:()=>{currentTerms=undefined;readUnavailable=false;refreshSuggestions()},onChange:terms=>{currentTerms=terms;readUnavailable=false;refreshSuggestions()},onUnavailable:()=>{currentTerms=undefined;readUnavailable=true;refreshSuggestions()}});
  save.addEventListener('click', () => {
    const selectedScope = scope.value as TranslationMemoryScope;
    const edits: ManualCorrectionEdit[] = [...inputs].map(([partId, input]) => ({
      partId,
      text: input.value,
    }));
    const hasTermInput = Boolean(source.value.trim() || target.value.trim());
    const explicitTermCandidate = hasTermInput
      ? { source: source.value, target: target.value }
      : undefined;
    let translatedText: string;
    let term: TranslationCorrectionTermInput | undefined;
    clearTermErrors();
    try {
      const applied = applyManualCorrection(correctionSession, {
        revision: draft.revision,
        edits,
        ...(explicitTermCandidate ? { explicitTermCandidate } : {}),
      });
      translatedText = applied.correction.correctedTranslation;
      term = applied.correction.termCandidateDraft
        ? {
            source: applied.correction.termCandidateDraft.source,
            target: applied.correction.termCandidateDraft.target,
            scope: termScope.value as TranslationCorrectionTermInput['scope'],
          }
        : undefined;
    } catch (error) {
      setCorrectionStatus(error instanceof ManualCorrectionError
        ? error.code === 'NO_CHANGES'
          ? t('译文没有变化')
          : error.code === 'LATEX_CHANGED'
            ? t('公式已锁定，请只修改文字')
            : error.code === 'INVALID_TERM_CANDIDATE'
              ? t('请完整填写不含公式的简短术语和固定译法')
              : t('修正内容不完整，请检查')
        : t('无法保存修正'), true);
      if (error instanceof ManualCorrectionError && error.code === 'INVALID_TERM_CANDIDATE') {
        showTermValidationFailure();
      } else {
        focusFirstTextPart();
      }
      return;
    }
    save.textContent = t('保存');
    panel.setAttribute('aria-busy', 'true');
    save.disabled = true;
    cancel.disabled = true;
    scope.disabled = true;
    termScope.disabled = true;
    for (const input of inputs.values()) input.disabled = true;
    source.disabled = true;
    target.disabled = true;
    suggestions.querySelectorAll('button').forEach(button=>button.disabled=true);
    setCorrectionStatus(t('正在保存…'));
    void (async () => {
      const response = await browser.runtime.sendMessage({
        type: 'UPDATE_PDF_SIDE_PANEL_TRANSLATION_RESULT',
        payload: {
          tabId: session.tabId,
          expectedRequestId: session.requestId,
          expectedResultRequestId: sessionResult.requestId,
          translatedText,
          scope: selectedScope,
          ...(term ? { term } : {}),
        },
      } satisfies RuntimeMessage) as RuntimeResponse<TranslationSessionResult>;
      if (!isSamePdfSidePanelSession(currentSession, session)) return;
      if (!response.ok) {
        throw new Error(
          translationCorrectionErrorMessage(response.error.code, response.error.message),
        );
      }
      currentSession = {
        ...session,
        result: response.data.result,
        partialText: response.data.result.translatedText,
        ...(response.data.correctionReceipt
          ? { correctionReceipt: response.data.correctionReceipt }
          : {}),
      };
      finishCorrection(true, readingAnchor);
    })().catch((error: unknown) => {
      if (!isSamePdfSidePanelSession(currentSession, session)) return;
      panel.removeAttribute('aria-busy');
      save.disabled = false;
      cancel.disabled = false;
      scope.disabled = false;
      for (const input of inputs.values()) input.disabled = false;
      source.disabled = false;
      target.disabled = false;
      termScope.disabled = false;
      suggestions.querySelectorAll('button').forEach(button=>button.disabled=false);
      showSaveFailure(error instanceof Error ? error.message : t('保存失败，请重试'));
    });
  });
  queueMicrotask(() => (inputs.values().next().value ?? scope).focus());
}

function undoCurrentCorrection(): void {
  const session = activeSession();
  if (!session?.correctionReceipt || !session.result) return;
  const sessionResult = session.result;
  const correctionReceipt = session.correctionReceipt;
  correctionUndo.classList.remove('is-error');
  correctionUndo.setAttribute('aria-busy', 'true');
  correctionUndo.setAttribute('role', 'status');
  correctionUndo.setAttribute('aria-live', 'polite');
  correctionUndoMessage.textContent = t('正在撤销…');
  undoCorrection.textContent = t('撤销');
  undoCorrection.disabled = true;
  setStatus('');
  void (async () => {
    const response = await browser.runtime.sendMessage({
      type: 'UNDO_PDF_SIDE_PANEL_TRANSLATION_RESULT',
      payload: {
        tabId: session.tabId,
        expectedRequestId: session.requestId,
        expectedResultRequestId: sessionResult.requestId,
        expectedCorrectedRequestId: correctionReceipt.correctedRequestId,
      },
    } satisfies RuntimeMessage) as RuntimeResponse<TranslationSessionResult>;
    if (!isSamePdfSidePanelSession(currentSession, session)) return;
    if (!response.ok) {
      throw new Error(
        translationCorrectionErrorMessage(response.error.code, response.error.message),
      );
    }
    if (translationText.classList.contains('correction-mode')) return;
    if (currentSession.result?.requestId === sessionResult.requestId) {
      const { correctionReceipt: _receipt, ...withoutReceipt } = session;
      renderIncomingSession({
        ...withoutReceipt,
        result: response.data.result,
        partialText: response.data.result.translatedText,
      });
    } else if (currentSession.result?.requestId !== response.data.result.requestId) {
      return;
    }
    const bounds = readingBounds();
    const atEnd = bounds && bounds.range > 0 && bounds.bottom - (document.scrollingElement?.scrollTop ?? 0) <= 1;
    const rollbackSkipped = Boolean(response.data.termRollbackSkipped);
    setStatus(
      rollbackSkipped
        ? t('译文已撤销；术语后来被修改，未自动覆盖')
        : t('已撤销修正'),
      rollbackSkipped ? 8_000 : 2_200,
    );
    if (atEnd) {
      setReadingScrollTop(readingBounds()?.bottom ?? bounds.bottom);
      updateReadingNavigation();
    }
    if (document.activeElement === document.body || document.activeElement === undoCorrection) {
      document.querySelector<HTMLElement>('#panel-more > summary')?.focus({ preventScroll: true });
    }
  })().catch((error: unknown) => {
    if (!isSamePdfSidePanelSession(currentSession, session)
      || currentSession.result?.requestId !== sessionResult.requestId
      || translationText.classList.contains('correction-mode')) return;
    correctionUndo.removeAttribute('aria-busy');
    undoCorrection.disabled = false;
    undoCorrection.textContent = t('重试');
    correctionUndo.classList.add('is-error');
    correctionUndo.setAttribute('role', 'alert');
    correctionUndo.setAttribute('aria-live', 'assertive');
    correctionUndoMessage.textContent = error instanceof Error
      ? `${error.message} ·`
      : t('撤销失败 ·');
    queueMicrotask(() => {
      correctionUndo.scrollIntoView({ block: 'nearest' });
      undoCorrection.focus({ preventScroll: true });
    });
  });
}

function openFullSettings(
  focus?: SettingsFocus,
  recovery?: SettingsRecoveryRequest,
): Promise<void> {
  return (async () => {
    const response = await browser.runtime.sendMessage({
      type: 'OPEN_OPTIONS_PAGE',
      ...(focus || recovery
        ? {
            payload: {
              ...(focus ? { focus } : {}),
              ...(recovery ? { recovery } : {}),
            },
          }
        : {}),
    } satisfies RuntimeMessage) as OpenOptionsPageResponse;
    if (!response.ok) setStatus(t('无法打开完整设置，请从扩展菜单进入 Pi Translator 设置'));
  })().catch(() => setStatus(t('无法打开完整设置，请从扩展菜单进入 Pi Translator 设置')));
}

openSettings.addEventListener('click', () => openFullSettings());
const openTextSetup = () => openFullSettings(textApiState === 'api-permission' ? 'api-permission' : 'api');
lookupSetup.addEventListener('click', () => {
  if (textApiState !== 'ready') return void openTextSetup();
  if (currentSession) void retranslateCurrentSessionInLanguage(sessionTargetLanguage(currentSession), true);
});
emptySetup.addEventListener('click', openTextSetup);
browser.permissions.onAdded.addListener(() => { void syncSetupActions(); });
browser.permissions.onRemoved.addListener(() => { void syncSetupActions(); });
void syncSetupActions();
const quickLookup = bindQuickLookupBox({
  host: element<HTMLElement>('quick-lookup-host'),
  hasSetupAction: () => !emptySetup.hidden && !currentSession,
  getTargetLanguage: () =>
    isSupportedTargetLanguage(targetLanguage.value)
      ? targetLanguage.value
      : defaultTargetLanguage,
  onOpenSettings: (focus) => {
    void openFullSettings(focus);
  },
});
bilingualPageStyle.addEventListener('change', () => {
  const nextStyle = normalizeBilingualPageStyle(bilingualPageStyle.value);
  void updateBilingualPage(`style-${nextStyle}` as BilingualPageAction);
});
targetLanguage.addEventListener('change', () => quickLookup.refreshPreview());
const panelMore = element<HTMLDetailsElement>('panel-more');
bindAnchoredMenus('#panel-more, #bilingual-page-copy-menu', ':scope > div');
panelMore.addEventListener('click', event => {
  if (!(event.target instanceof Element) || !event.target.closest('button')) return;
  if (event.target.closest('.panel-palette-swatches')) return;
  panelMore.open = false;
  if (event.target.closest('#formula-view')) queueMicrotask(() => panelMore.querySelector('summary')?.focus({preventScroll:true}));
});
targetLanguage.addEventListener('change', () => {
  if (!isSupportedTargetLanguage(targetLanguage.value)) {
    syncTargetLanguageControl(currentSession);
    return;
  }
  void retranslateCurrentSessionInLanguage(targetLanguage.value);
});
continuousTranslationToggle.addEventListener('click', () => {
  void setCurrentContinuousTranslationPaused(!continuousTranslationPaused);
});
bilingualPagePrimary.addEventListener('click', () => {
  void updateBilingualPage(bilingualPagePrimaryAction());
});
bilingualPageInspect.addEventListener('click', () => {
  bilingualPageCopyMenu.open = false;
  void updateBilingualPage('inspect-paragraph');
});
bilingualReview.addEventListener('click', () => {
  bilingualPageCopyMenu.open = false;
  void updateBilingualPage('inspect-changes');
});
bilingualPageScope.addEventListener('click', () => {
  void updateBilingualPage('adjust-scope');
});
bilingualPageDisplay.addEventListener('change', () => {
  const mode = bilingualPageDisplay.value as BilingualPageDisplayMode;
  if (!['bilingual', 'translation', 'source'].includes(mode)) {
    syncBilingualPageControl();
    return;
  }
  void updateBilingualPage(`display-${mode}` as BilingualPageAction);
});
bilingualPageClear.addEventListener('click', () => {
  void updateBilingualPage('clear');
});
bilingualPageRetentionToggle.addEventListener('change', () => {
  void updateBilingualPage(
    bilingualPageRetentionToggle.checked ? 'enable-retention' : 'disable-retention',
  );
});
bilingualPageRetentionManage.addEventListener('click', () => openFullSettings('storage'));
bilingualPageCopyTranslation.addEventListener('click', () => {
  void handleBilingualPageExport('copy-translation');
});
bilingualPageCopyBilingual.addEventListener('click', () => {
  void handleBilingualPageExport('copy-bilingual');
});
bilingualPageDownloadTranslation.addEventListener('click', () => {
  void handleBilingualPageExport('translation-markdown');
});
bilingualPageDownloadBilingual.addEventListener('click', () => {
  void handleBilingualPageExport('bilingual-markdown');
});
bilingualPageDownloadHtml.addEventListener('click', () => {
  void handleBilingualPageExport('printable-html');
});
bilingualPageLanguage.addEventListener('change', () => {
  if (!isSupportedTargetLanguage(bilingualPageLanguage.value)) {
    syncBilingualPageControl();
    return;
  }
  const requestedLanguage = bilingualPageLanguage.value;
  const currentLanguage = currentBilingualPageTargetLanguage();
  if (requestedLanguage === currentLanguage) return;
  bilingualPageLanguage.value = currentLanguage;
  if (bilingualPageState.phase === 'idle') {
    bilingualPagePreferredTargetLanguage = requestedLanguage;
    syncBilingualPageControl();
    return;
  }
  if (bilingualPageLanguageSwitchConfirmation(bilingualPageState, requestedLanguage)) {
    pendingBilingualPageLanguageSwitch = requestedLanguage;
    syncBilingualPageControl();
    return;
  }
  bilingualPagePreferredTargetLanguage = requestedLanguage;
  void updateBilingualPage('start', requestedLanguage);
});
bilingualPageLanguageCancel.addEventListener('click', () => {
  pendingBilingualPageLanguageSwitch = undefined;
  syncBilingualPageControl();
});
bilingualPageLanguageConfirm.addEventListener('click', () => {
  const requestedLanguage = pendingBilingualPageLanguageSwitch;
  if (!requestedLanguage) return;
  bilingualPagePreferredTargetLanguage = requestedLanguage;
  void updateBilingualPage('start', requestedLanguage);
});
startWebRegion.addEventListener('click', () => {
  void startCurrentWebRegionSelection();
});
emptyAction.addEventListener('click', () => {
  if (emptyContext.kind === 'loading') return;
  const revision = emptyContextRevision;
  const sourceUrl = emptyContext.kind === 'pdf' ? emptyContext.sourceUrl : undefined;
  const pageNumber = emptyContext.kind === 'pdf' ? emptyContext.pageNumber : undefined;
  const idleLabel = emptyAction.textContent;
  emptyAction.disabled = true;
  emptyAction.setAttribute('aria-busy', 'true');
  emptyAction.textContent = t('正在打开…');
  setEmptyStatus('');
  void (async () => {
    if (emptyContext.kind === 'web') {
      const response = await browser.runtime.sendMessage({
        type: 'USE_FLOATING_SIDEBAR',
        ...(activeTabId === undefined ? {} : { payload: { tabId: activeTabId } }),
      } satisfies RuntimeMessage) as RuntimeResponse<{ opened: true }>;
      if (!response.ok) throw new Error(response.error.message);
      return;
    }
    if (sourceUrl && !await requestEmptyPdfSourceAccess(sourceUrl)) return;
    if (revision !== emptyContextRevision) return;
    const response = await browser.runtime.sendMessage({
      type: 'OPEN_PDF_VIEWER',
      ...(sourceUrl
        ? { payload: { url: sourceUrl, ...(pageNumber ? { page: pageNumber } : {}) } }
        : {}),
    } satisfies RuntimeMessage) as RuntimeResponse<{ opened: true }> | undefined;
    if (!response?.ok) throw new Error(response?.error.message ?? 'PDF reader did not open.');
  })().catch((error: unknown) => {
    if (revision !== emptyContextRevision) return;
    setEmptyStatus(
      error instanceof Error
        ? error.message
        : emptyContext.kind === 'web'
          ? t('无法切换到网页浮动侧栏。')
          : t('无法打开 Pi PDF 阅读器。'),
      true,
    );
  }).finally(() => {
    if (revision !== emptyContextRevision) return;
    emptyAction.disabled = false;
    emptyAction.removeAttribute('aria-busy');
    emptyAction.textContent = idleLabel;
  });
});
errorSettings.addEventListener('click', () => {
  if (errorSettings.disabled) return;
  const session = activeSession();
  if (!session) return;
  const focus = errorSettings.dataset.settingsFocus as SettingsFocus | undefined;
  errorSettings.disabled = true;
  void openFullSettings(focus || undefined, settingsRecoveryRequest(session))
    .finally(() => { errorSettings.disabled = false; });
});
formulaView.addEventListener('click', () => {
  if (!currentSession?.result?.translatedText) return;
  const rendered = formulaRenderOverride ?? autoRenderLatex;
  formulaRenderOverride = !rendered;
  render(currentSession, 'restore');
});

translationViewFull.addEventListener('click', () => {
  if (!currentSession || translationViewSwitch.hidden) return;
  alignedViewPreferred = false;
  render(currentSession, 'restore');
});

translationViewAligned.addEventListener('click', () => {
  if (!currentSession || translationViewSwitch.hidden) return;
  alignedViewPreferred = true;
  render(currentSession, 'restore');
});

readingTop.addEventListener('click', () => scrollReadingToEdge('top'));
readingBottom.addEventListener('click', () => scrollReadingToEdge('bottom'));

retry.addEventListener('click', () => {
  const session = activeSession();
  if (!session) return;
  if (session.settingsRecoveryConfirmation?.failedRequestId === session.requestId) {
    setStatus(t('正在使用刚保存的配置重新翻译'));
  }
  retryFocusPending = document.activeElement === retry;
  retryStatusFocusPending = retryFocusPending;
  retryFocusTabId = retryFocusPending ? session.tabId : undefined;
  retry.disabled = true;
  void (async () => {
    const response = (await browser.runtime.sendMessage({
      type: 'RETRY_PDF_SIDE_PANEL_TRANSLATION',
      payload: { tabId: session.tabId, expectedRequestId: session.requestId },
    } satisfies RuntimeMessage)) as RuntimeResponse<{ started: true }>;
    if (currentSession?.tabId !== session.tabId || activeTabId !== session.tabId) return;
    if (!response.ok) {
      retry.disabled = false;
      retryFocusPending = false;
      retryStatusFocusPending = false;
      retryFocusTabId = undefined;
      setStatus(translationErrorMessage(response.error.code, response.error.message));
      queueMicrotask(() => retry.focus({ preventScroll: true }));
    }
  })().catch(() => {
    retry.disabled = false;
    retryFocusPending = false;
    retryStatusFocusPending = false;
    retryFocusTabId = undefined;
    setStatus(t('无法重新开始翻译'));
    queueMicrotask(() => retry.focus({ preventScroll: true }));
  });
});

stopTranslation.addEventListener('click', () => {
  const session = activeSession();
  if (!session || session.status !== 'translating' || stopPendingRequestId) return;
  stopPendingRequestId = session.requestId;
  render(session);
  void (async () => {
    const response = (await browser.runtime.sendMessage({
      type: 'CANCEL_PDF_SIDE_PANEL_TRANSLATION',
      payload: { tabId: session.tabId, expectedRequestId: session.requestId },
    } satisfies RuntimeMessage)) as RuntimeResponse<{ cancelled: boolean }>;
    if (
      currentSession?.tabId !== session.tabId ||
      currentSession.requestId !== session.requestId ||
      activeTabId !== session.tabId
    ) return;
    if (!response.ok || !response.data.cancelled) {
      stopPendingRequestId = undefined;
      render(currentSession);
      setStatus(response.ok
        ? t('翻译任务已经结束，无需再次停止')
        : translationErrorMessage(response.error.code, response.error.message));
      return;
    }
    if (currentSession.status === 'translating') {
      await loadActiveSession();
    }
  })().catch(() => {
    if (
      currentSession?.tabId !== session.tabId ||
      currentSession.requestId !== session.requestId
    ) return;
    stopPendingRequestId = undefined;
    render(currentSession);
    setStatus(t('暂时无法停止翻译，请稍后重试'));
  });
});

copy.addEventListener('click', () => {
  const session = currentSession;
  const text = session?.result?.translatedText ??
    (session?.status === 'error' ? session.partialText : undefined);
  if (!session || !text || copy.disabled) return;
  const restoreFocus = document.activeElement === copy;
  clearCopyFeedback();
  setCopyLabel(copyActionLabel(session));
  copy.disabled = true;
  copy.dataset.state = 'pending';
  setCopyStateLabel(copy,t('正在复制'));
  copy.setAttribute('aria-busy','true');
  void navigator.clipboard.writeText(
    normalizeLatexForClipboard(presentationText(session, text)),
  )
    .then(() => {
      if (currentSession !== session) return;
      copy.disabled = false;
      if (restoreFocus && document.activeElement === document.body) copy.focus({preventScroll:true});
      showCopySuccess(session);
    })
    .catch(() => {
      if (currentSession !== session) return;
      clearCopyFeedback();
      copy.disabled = false;
      if (restoreFocus && document.activeElement === document.body) copy.focus({preventScroll:true});
      copy.dataset.state = 'error';
      setCopyStateLabel(copy,t('复制失败'));
      setCopyLabel(t('复制失败'));
      copyFeedback.textContent = t('复制失败，请检查剪贴板权限');
      copyResetTimer = window.setTimeout(() => {
        if (currentSession !== session) return;
        clearCopyFeedback();
        setCopyLabel(copyActionLabel(session));
      }, 3_200);
    });
});

sourceToggle.addEventListener('click', () => {
  const session = activeSession();
  if (!session || !sourceCanExpand) return;
  sourceExpanded = !sourceExpanded;
  syncSourceDisclosure(session, translationRenderRevision);
});
window.addEventListener('resize', () => {
  const session = currentSession;
  if (!session) return;
  syncSourceDisclosure(session, translationRenderRevision);
  window.requestAnimationFrame(updateReadingNavigation);
});
window.addEventListener('wheel', markReadingInteraction, { passive: true });
window.addEventListener('touchmove', markReadingInteraction, { passive: true });
window.addEventListener('pointerdown', (event) => {
  if (
    event.pointerType === 'mouse'
    && event.clientX >= document.documentElement.clientWidth
  ) markReadingInteraction();
}, { passive: true });
window.addEventListener('scroll', () => {
  rememberCurrentReadingPosition();
  updateReadingNavigation();
}, { passive: true });
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && dismissVocabularyChoices(document)) {
    event.preventDefault();
    return;
  }
  if (
    event.altKey
    || event.ctrlKey
    || event.metaKey
    || event.shiftKey
  ) return;
  const target = event.target;
  if (
    target instanceof HTMLInputElement
    || target instanceof HTMLTextAreaElement
    || target instanceof HTMLSelectElement
    || (target instanceof HTMLElement && target.isContentEditable)
  ) return;
  if (event.key !== 'Home' && event.key !== 'End') {
    if (
      !['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', ' '].includes(event.key)
      || (target instanceof HTMLElement && target.closest('button, a, [role="button"]'))
    ) return;
    markReadingInteraction();
    return;
  }
  if (readingNavigation.hidden) return;
  event.preventDefault();
  scrollReadingToEdge(event.key === 'Home' ? 'top' : 'bottom');
});
correct.addEventListener('click', openCorrectionEditor);
explainPassageButton.addEventListener('click',()=>{const session=activeSession(),result=session?.result;if(!result||session?.status!=='complete')return;const input=resultPassageInput(result);openPassageExplanation(input,{isCurrent:()=>activeSession()?.result===result&&JSON.stringify(resultPassageInput(result))===JSON.stringify(input)})});
undoCorrection.addEventListener('click', undoCurrentCorrection);

pdfReaderGuideAction.addEventListener('click', () => openPiReader.click());
nativePdfReaderTipDismiss.addEventListener('click', () => {
  nativePdfTipRevision++;
  nativePdfTipAllowed = false;
  syncNativePdfReaderTip();
  pdfReaderGuideAction.focus({preventScroll:true});
  void browser.storage.local.set({[nativePdfTipDismissedKey]: true}).catch(() => {
    setStatus(t('本次已隐藏提示，但未能保存该选择。'));
  });
});
function protectSidebarDraftBeforeSwitch(): boolean {
  if (translationText.classList.contains('correction-mode') || document.querySelector('dialog[open]')) {
    setStatus(t('请先完成或取消当前编辑，再切换侧栏。草稿仍在这里。'));
    const editor = translationText.querySelector<HTMLElement>('textarea, input, select')
      ?? document.querySelector<HTMLElement>('dialog[open] textarea, dialog[open] input, dialog[open] button');
    editor?.focus({preventScroll:true});
    return true;
  }
  return false;
}
webSidebarSwitch.addEventListener('click', () => {
  if (protectSidebarDraftBeforeSwitch()) return;
  openPiReader.click();
});
openPiReader.addEventListener('click', () => {
  void (async () => {
    const session = activeSession();
    if (!session) return;
    if (session.sourceKind === 'web') {
      if (protectSidebarDraftBeforeSwitch()) return;
      const response = await browser.runtime.sendMessage({
        type: 'USE_FLOATING_SIDEBAR',
        payload: { tabId: session.tabId, requestId: session.requestId },
      } satisfies RuntimeMessage) as RuntimeResponse<{ opened: true }>;
      if (!response.ok) throw new Error(response.error.message);
      return;
    }
    const source = parsePdfSourceUrl(session.pageUrl);
    const sourceUrl = source?.href;
    const pageNumber = session.pageNumber ?? pdfInitialPage(sourceUrl);
    if (!sourceUrl) {
      showHiddenPdfSourceAlert();
      return;
    }
    if (!await requestPdfSourceAccess(sourceUrl)) return;
    if (
      activeTabId !== session.tabId ||
      !isSamePdfSidePanelSession(currentSession, session)
    ) {
      setStatus(t('标签页已切换，请在当前 PDF 中重新操作'));
      return;
    }
    const response = (await browser.runtime.sendMessage({
      type: 'OPEN_PDF_VIEWER',
      ...(sourceUrl
        ? {
            payload: {
              url: sourceUrl,
              ...(pageNumber ? { page: pageNumber } : {}),
            },
          }
        : {}),
    } satisfies RuntimeMessage)) as RuntimeResponse<{ opened: true }> | undefined;
    if (!response?.ok) throw new Error(response?.error.message ?? 'PDF reader did not open.');
  })().catch((error: unknown) => setStatus(
    error instanceof Error ? error.message : t('无法打开 Pi PDF 阅读器'),
  ));
});

openExtensionManagement.textContent = t(browserBrandCopy().openExtensionManagement);
openExtensionManagement.addEventListener('click', () => {
  void browser.tabs.create({
    url: browserExtensionDetailsUrl(browser.runtime.id),
    active: true,
  }).catch(() => setStatus(t(browserBrandCopy().manualOpenExtensionsDetail)));
});

retryPdfAccess.addEventListener('click', () => {
  void (async () => {
    const session = activeSession();
    if (!session) return;
    const sourceUrl = parsePdfSourceUrl(session.pageUrl)?.href ?? await recoverActivePdfSource();
    if (!sourceUrl) {
      showHiddenPdfSourceAlert();
      return;
    }
    if (await requestPdfSourceAccess(sourceUrl)) {
      setStatus(t('PDF 读取权限已就绪'));
    }
  })().catch(() => showHiddenPdfSourceAlert());
});

browser.runtime.onMessage.addListener((message: unknown) => {
  if (!message || typeof message !== 'object' || !('type' in message)) return;
  const typed = message as RuntimeMessage;
  if (
    typed.type === 'PDF_SIDE_PANEL_SESSION_UPDATED' &&
    typed.payload.tabId === activeTabId
  ) {
    renderIncomingSession(typed.payload);
  }
  if (typed.type === 'WEB_CAPTURE_PERMISSION_PANEL_OPENED') {
    showWebCapturePermissionRecovery(typed.payload.tabId);
  }
  if (
    typed.type === 'CONTINUOUS_TRANSLATION_STATE_UPDATED' &&
    typed.payload.tabId === activeTabId
  ) {
    applyContinuousTranslationState(typed.payload.paused);
  }
  if (
    typed.type === 'BILINGUAL_PAGE_TAB_STATE_UPDATED' &&
    typed.payload.tabId === activeTabId
  ) {
    bilingualPageState = typed.payload.state;
    syncBilingualPageControl();
  }
});

function activateSidebarTab(activated: {tabId: number; windowId: number}): void {
  if (activeWindowId !== undefined && activated.windowId !== activeWindowId) return;
  if (translationText.classList.contains('correction-mode')) {
    deferredTab = activated.tabId === activeTabId ? undefined : activated;
    setStatus(deferredTab ? t('请先完成或取消当前编辑，再切换侧栏。草稿仍在这里。') : '', 0);
    return;
  }
  const previousTabId = activeTabId;
  if (previousTabId !== undefined && previousTabId !== activated.tabId) {
    void browser.tabs.sendMessage(previousTabId, {
      type: 'BROWSER_SIDEBAR_CLOSED', switchingTab: true,
    } satisfies RuntimeMessage).catch(() => undefined);
  }
  sessionLoadGate.invalidate();
  resetWebHistoryState();
  clearTargetLanguagePending();
  bilingualPageState = { ...EMPTY_BILINGUAL_PAGE_STATE };
  bilingualPagePending = false;
  bilingualPagePreferredTargetLanguage = undefined;
  pendingBilingualPageLanguageSwitch = undefined;
  activeTabId = activated.tabId;
  activeTabUrl = undefined;
  syncBilingualPageControl();
  showEmptyContext({ kind: 'loading' });
  render(undefined);
  void loadActiveSession(activated)
    .catch(() => setEmptyStatus(t('无法读取当前翻译会话。'), true));
}
browser.tabs.onActivated.addListener(activateSidebarTab);

browser.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (tabId !== activeTabId || !changeInfo.url) return;
  activeTabUrl = changeInfo.url;
  syncBilingualPageControl();
  if (currentSession) return;
  sessionLoadGate.invalidate();
  showEmptyContext(emptyContextForTabUrl(changeInfo.url));
  void loadActiveSession({ tabId, windowId: tab.windowId })
    .catch(() => setEmptyStatus(t('无法刷新当前页面状态。'), true));
});

browser.storage.onChanged.addListener((changes, areaName) => {
  if ((areaName === 'local' && changes.extensionSettings) || changes[API_KEYS_STORAGE_KEY] || changes.apiKey) {
    void syncSetupActions();
  }
  if (areaName === 'session' && changes[TRANSLATION_HISTORY_STORAGE_KEY]) {
    if (activeTabId !== undefined && latestWebSession?.tabId === activeTabId) {
      void refreshWebHistory(activeTabId).catch(() => undefined);
    }
    return;
  }
  if (areaName === 'local' && (changes[nativePdfTipDismissedKey] || changes[pdfReaderUsedKey])) {
    nativePdfTipRevision++;
    if (changes[nativePdfTipDismissedKey]?.newValue === true || changes[pdfReaderUsedKey]?.newValue === true) {
      nativePdfTipAllowed = false;
      syncNativePdfReaderTip();
    }
  }
  if (areaName !== 'local' || !changes.extensionSettings) return;
  void getSettings().then((settings) => {
    autoRenderLatex = settings.autoRenderLatex;
    webHistoryLimit = settings.historyLimit;
    bilingualPageFeatureEnabled = settings.generalPageMode !== 'off';
    if (isSupportedTargetLanguage(settings.targetLanguage)) {
      defaultTargetLanguage = settings.targetLanguage;
      if (bilingualPageState.phase === 'idle') {
        bilingualPagePreferredTargetLanguage = settings.targetLanguage;
      }
    }
    formulaRenderOverride = undefined;
    syncBilingualPageControl();
    if (activeTabId !== undefined && latestWebSession?.tabId === activeTabId) {
      void refreshWebHistory(activeTabId, true).catch(() => undefined);
    } else if (!translationText.classList.contains('correction-mode')) {
      render(currentSession);
    }
  });
});

window.addEventListener('pagehide', () => {
  clearTargetLanguagePending();
  if (activeTabId === undefined) return;
  void browser.tabs.sendMessage(activeTabId, {
    type: 'BROWSER_SIDEBAR_CLOSED',
  } satisfies RuntimeMessage).catch(() => undefined);
});

const nativePdfTipReadRevision = nativePdfTipRevision;
void browser.storage.local.get([nativePdfTipDismissedKey, pdfReaderUsedKey]).then((stored) => {
  if (nativePdfTipReadRevision !== nativePdfTipRevision) return;
  nativePdfTipAllowed = stored[nativePdfTipDismissedKey] !== true && stored[pdfReaderUsedKey] !== true;
  syncNativePdfReaderTip();
}).catch(() => undefined);
void getSettings().then((settings) => {
  quickLookup.seedSettings(settings);
  autoRenderLatex = settings.autoRenderLatex;
  webHistoryLimit = settings.historyLimit;
  bilingualPageFeatureEnabled = settings.generalPageMode !== 'off';
  if (isSupportedTargetLanguage(settings.targetLanguage)) {
    defaultTargetLanguage = settings.targetLanguage;
    if (bilingualPageState.phase === 'idle') {
      bilingualPagePreferredTargetLanguage = settings.targetLanguage;
    }
  }
  syncBilingualPageControl();
  if (activeTabId !== undefined && latestWebSession?.tabId === activeTabId) {
    void refreshWebHistory(activeTabId, true).catch(() => undefined);
  } else {
    render(currentSession);
  }
});
void loadActiveSession().catch(() => {
  render(undefined);
  setEmptyStatus(t('无法读取当前翻译会话，请重新加载扩展后重试。'), true);
});

let switchableSidepanelProfiles: SwitchableProfileSummary[] = [];
const refreshSidepanelProfiles = () => {
  void getSidepanelSettings().then((s) => {
    switchableSidepanelProfiles = summarizeSwitchableProfiles(s);
  }).catch(() => undefined);
};
refreshSidepanelProfiles();
browser.storage.onChanged.addListener((_, area) => {
  if (area === 'local') refreshSidepanelProfiles();
});

createCommandPalette({
  followPageTheme: false,
  contextLabel: t('Pi 侧栏'),
  placeholder: t('搜索侧栏操作、双语样式或切换色板…'),
  getItems: (): CommandPaletteItem[] => {
    const items: CommandPaletteItem[] = [];
    if (!bilingualPageControl.hidden) {
      items.push({
        id: 'sp-bilingual-primary',
        label: `${t('网页全文翻译')}：${bilingualPagePrimary.textContent?.trim() || t('开始')}`,
        group: t('快捷操作'),
        icon: 'translate',
        keywords: ['bilingual', 'page', 'translate', '全文', '双语'],
        run: () => bilingualPagePrimary.click(),
      });
      if (bilingualPageState.phase !== 'idle' && bilingualPageState.phase !== 'preview') {
        items.push(
          ...createBilingualStyleCommands(
            'sp',
            normalizeBilingualPageStyle(bilingualPageState.translationStyle),
            (style) => void updateBilingualPage(`style-${style}` as BilingualPageAction),
          ),
        );
      }
    }
    const regionBtn = document.getElementById('start-web-region') as HTMLButtonElement | null;
    if (regionBtn && !regionBtn.hidden) {
      items.push({
        id: 'sp-web-region',
        label: t('框选当前网页'),
        group: t('快捷操作'),
        icon: 'region',
        keywords: ['region', 'box', 'ocr', '框选'],
        run: () => regionBtn.click(),
      });
    }
    const openPdfBtn = document.getElementById('open-pi-reader') as HTMLButtonElement | null;
    if (openPdfBtn && !openPdfBtn.hidden) {
      items.push({
        id: 'sp-open-pdf',
        label: t('用 Pi PDF 阅读器打开'),
        group: t('快捷操作'),
        icon: 'file',
        keywords: ['pdf', 'reader'],
        run: () => openPdfBtn.click(),
      });
    }
    items.push(
      {
        id: 'sp-settings',
        label: t('打开完整设置'),
        group: t('工具与设置'),
        icon: 'settings',
        keywords: ['settings', 'options', '设置'],
        run: () => element<HTMLButtonElement>('open-settings').click(),
      },
      ...createReadingPresetCommands(
        'sp',
        detectActiveReadingPreset({
          bilingualPageStyle: normalizeBilingualPageStyle(bilingualPageState.translationStyle),
        }),
        (preset) => {
          if (bilingualPageState.phase !== 'idle' && bilingualPageState.phase !== 'preview') {
            void updateBilingualPage(`style-${preset.bilingualPageStyle}` as BilingualPageAction);
          }
        },
      ),
      ...createProfileSwitchCommands('sp', switchableSidepanelProfiles, (profileId) => {
        void activateApiProfile(profileId).then((updated) => {
          switchableSidepanelProfiles = summarizeSwitchableProfiles(updated);
        }).catch(() => undefined);
      }),
      ...createPaletteCommands('sp', (palette) => browser.storage.local.set({ piPalettePreference: palette })),
      ...createThemeCommands('sp', (theme) => browser.storage.local.set({ piThemePreference: theme })),
    );
    return items;
  },
});

}

void startUi();
