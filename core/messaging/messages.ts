import { normalizePdfReadingState, type PdfReadingState } from '../pdf/reading-state';
import {validNoteSummaryTarget} from '../content/note-summary';
import {validPassageInput,type PassageInput} from '../content/passage-explanation';
import { MAX_SELECTION_LENGTH, type SelectionSnapshot } from '../selection/types';
import {preparePdfFormulaProseRepair,type RepairPdfFormulaProseRequest} from '../pdf/formula-prose-repair';
import type {
  ContextMode,
  GeneralPageMode,
  HistoryLimit,
  SidebarMode,
  SidebarSide,
} from '../settings/schema';
import type {
  TranslationContentMode,
  TranslationStyle,
} from '../translation/types';
import type {
  GlossaryEntry,
  TranslateBatchRequest,
  TranslateRequest,
  TranslateImageRegionRequest,
  TranslateResult,
  TranslationCorrectionReceipt,
  TranslationCorrectionTermInput,
  TranslationHistoryEntry,
  TranslationBatchItemResult,
  TranslationMemoryScope,
  TranslationRevisionScope,
} from '../translation/types';
import type { TranslationErrorCode } from './errors';
import { validTranslationBatchItems } from '../translation/document-batch';
import type { SettingsFocus, TranslationProviderRole } from './user-facing-error';
import type { DocumentMemorySnapshot,DocumentTermInput,DocumentTermSource,DocumentTermSelection } from '../document/document-memory-repository';
import type {TermSource} from '../document/term-provenance';
import type { PdfSourceLocation } from '../translation/types';
import { validPreviousLookup } from '../translation/lexical-lookup';
import type {
  CoordinateOcrPage,
  RecognizePdfPageRequest,
} from '../pdf/ocr-text-layer';
import {
  isSupportedTargetLanguage,
  type SupportedTargetLanguage,
} from '../language/supported-target-languages';
import {
  isBilingualPageState,
  type BilingualPageAction,
  type BilingualPageState,
} from '../translation/bilingual-page';
import {
  isBilingualPageSessionDescriptor,
  isBilingualPageSessionUpdate,
  type BilingualPageSessionDescriptor,
  type BilingualPageSessionSnapshot,
  type BilingualPageSessionUpdate,
} from '../translation/bilingual-page-session';
import type { DocumentTranslationExport } from '../translation/document-export';

export interface DocumentMemoryLocator {
  /** Local, opaque retained-PDF identity, used only for opt-in project term reuse. */
  pdfLibraryId?: string;
  glossaryDocumentId?:string;
  pageUrl: string;
  documentId?: string;
  sourceLabel?: string;
  sourceLocation?: PdfSourceLocation;
}

export interface SettingsRecoveryRequest {
  role: TranslationProviderRole;
  errorCode: TranslationErrorCode;
  failedRequestId: string;
  hadPartialOutput: boolean;
  autoResume: boolean;
  clientId?: string;
  nativePdfTabId?: number;
}

export interface SettingsRecoveryDescriptor {
  token: string;
  role: TranslationProviderRole;
  focus: SettingsFocus;
  errorCode: TranslationErrorCode;
  hadPartialOutput: boolean;
  autoResume: boolean;
  expiresAt: number;
}

export interface SettingsRecoveryReadyPayload {
  token: string;
  role: TranslationProviderRole;
  failedRequestId: string;
  hadPartialOutput: boolean;
  autoResume: boolean;
  targetKind: 'content-script' | 'extension-page' | 'native-pdf';
  sourceTabId: number;
  clientId?: string;
}

export interface PublicSettings {
  themePreference?: 'auto' | 'light' | 'dark';
  palettePreference?: 'neutral' | 'blue' | 'graphite' | 'paper' | 'sage' | 'teal' | 'violet' | 'rose';
  /** Display only; independent of translation configuration and saved content. */
  uiLanguage?: 'zh-CN' | 'en';
  /** Sent only when uiLanguage === 'en' so content scripts omit the 430 KB dictionary bundle. */
  englishUi?: Readonly<Record<string, string>>;
  modelPrices?: import('../translation/cost-estimate').ModelTokenPrice[];
  costTextSource?: import('../translation/cost-estimate').UsageSource;
  sourceLanguage: 'auto' | string;
  targetLanguage: string;
  /** Exact current-site default; absent for PDF and unremembered sites. */
  siteTargetLanguage?: SupportedTargetLanguage | undefined;
  style: TranslationStyle;
  contentMode: TranslationContentMode;
  showFloatingButtonOnOverleaf: boolean;
  hideFloatingButtonForTargetLanguage: boolean;
  generalPageMode: GeneralPageMode;
  siteAllowlist: string[];
  pausedSiteHosts: string[];
  sentenceAlignmentDefault: boolean;
  autoRenderLatex: boolean;
  historyLimit: HistoryLimit;
  sidebarMode: SidebarMode;
  sidebarSide: SidebarSide;
  sidebarWidth: number;
  contextMode: ContextMode;
  paragraphShortcut?: 'off'|'alt'|'shift';
  quickTranslateKeyEnabled?: boolean;
  enableStreaming: boolean;
  protectSensitiveFields: boolean;
  pdfKeyboardShortcutsEnabled: boolean;
  pdfRegionShortcutKey: string;
  activeApiProfileId: string;
  visionApiProfileId?: string;
  visionModel?: string;
  apiProfiles: Array<{ id: string; name: string; model: string }>;
}

export interface ApiDiagnosticReport {
  origin: string;
  permissionGranted: boolean;
  authenticated: boolean;
  modelCount: number;
  configuredModelAvailable: boolean;
  chatCompletion: boolean;
  structuredOutput: boolean;
  sentenceAlignment: boolean;
  latencyMs?: number;
  notes: string[];
}

export interface LocalRenderPerformancePayload {
  operation: 'render-result';
  timings: {
    totalMs: number;
    textRenderMs: number;
    mathRenderMs: number;
  };
  errorCode?: 'INVALID_RESPONSE';
}

export type TranslationProgressStage =
  | 'provider'
  | 'validating-latex'
  | 'committing';

// An open port signals an in-memory edit in the browser sidebar. No selected
// text or draft passes through it, and closing the panel releases it.
export const SIDEBAR_EDIT_PORT = 'pi-sidebar-correction';

export interface PdfSidePanelSession {
  tabId: number;
  sourceKind?: 'pdf' | 'web';
  /** Current-tab override used by the browser side panel; it is not a global setting. */
  targetLanguage?: string;
  requestId: string;
  sourceText: string;
  pageUrl: string;
  pageNumber?: number;
  sourceLabel: string;
  status: 'translating' | 'complete' | 'error';
  startedAt: number;
  partialText?: string;
  completedChunks?: number;
  totalChunks?: number;
  /** Transient translation stage; contains no user or provider content. */
  progressStage?: TranslationProgressStage;
  providerContext?: {
    role: 'text' | 'vision';
    profileName: string;
    model: string;
  };
  result?: TranslateResult;
  error?: {
    code: TranslationErrorCode;
    message: string;
    retryable: boolean;
  };
  settingsRecoveryConfirmation?: {
    failedRequestId: string;
    hadPartialOutput: boolean;
  };
  correctionReceipt?: TranslationCorrectionReceipt;
}

export type RuntimeMessage =
  | {type:'READING_HINT';payload:{target:import('../content/note-summary').NoteSummaryTarget;action:'snapshot'|'claim'|'dismiss'}}
  | {type:'PREVIEW_NOTE_SUMMARY';payload:{target:import('../content/note-summary').NoteSummaryTarget}}
  | {type:'PREVIEW_PASSAGE_EXPLANATION';payload:{input:PassageInput}}
  | {type:'GENERATE_PASSAGE_EXPLANATION';payload:{input:PassageInput;requestId:string;configuration:string}}
  | {type:'PASSAGE_EXPLANATION_PROGRESS';payload:{requestId:string;points:string[]}}
  | {type:'CANCEL_PASSAGE_EXPLANATION';payload:{requestId:string}}
  | {type:'GENERATE_NOTE_SUMMARY';payload:{target:import('../content/note-summary').NoteSummaryTarget;requestId:string;configuration:string;selections:import('../content/note-summary').NoteSummarySelection[];purpose?:import('../settings/purpose-preferences').PurposeId}}
  | {type:'CANCEL_NOTE_SUMMARY';payload:{requestId:string}}
  | {type:'GET_WEB_EXCERPTS';payload:{pageUrl:string}}
  | {type:'SAVE_WEB_EXCERPT';payload:{pageUrl:string;excerpt:import('../content/web-excerpt-repository').WebExcerpt}}
  | {type:'REMOVE_WEB_EXCERPT';payload:{pageUrl:string;markerId:string}}
  | { type: 'TRANSLATE_SELECTION'; payload: TranslateRequest }
  | { type: 'TRANSLATE_SELECTION_IN_BROWSER_SIDEBAR'; payload: TranslateRequest }
  | { type: 'TRANSLATE_BILINGUAL_PAGE_SEGMENT'; payload: TranslateRequest }
  | { type: 'TRANSLATE_DOCUMENT_BATCH'; payload: TranslateBatchRequest }
  | { type: 'TRANSLATE_PDF_DOCUMENT_VISUAL_BLOCK'; payload: TranslateImageRegionRequest }
  | { type: 'TRANSLATE_IMAGE_REGION'; payload: TranslateImageRegionRequest }
  | { type:'REPAIR_PDF_FORMULA_PROSE';payload:RepairPdfFormulaProseRequest }
  | { type: 'RECOGNIZE_PDF_PAGE'; payload: RecognizePdfPageRequest }
  | { type: 'CAPTURE_VISIBLE_TAB' }
  | { type: 'CANCEL_TRANSLATION'; payload: { requestId: string } }
  | { type: 'TRIGGER_TRANSLATE' }
  | {
      type: 'START_BILINGUAL_PAGE';
      payload: { tabId: number; targetLanguage: SupportedTargetLanguage };
    }
  | { type: 'GET_BILINGUAL_PAGE_STATE'; payload: { tabId: number } }
  | { type: 'GET_BILINGUAL_PAGE_EXPORT'; payload: { tabId: number } }
  | {
      type: 'CONTROL_BILINGUAL_PAGE';
      payload: { tabId: number; action: BilingualPageAction };
    }
  | {
      type: 'START_BILINGUAL_PAGE_IN_TAB';
      payload: { targetLanguage: SupportedTargetLanguage };
    }
  | { type: 'GET_BILINGUAL_PAGE_STATE_IN_TAB' }
  | { type: 'GET_BILINGUAL_PAGE_EXPORT_IN_TAB' }
  | {
      type: 'CONTROL_BILINGUAL_PAGE_IN_TAB';
      payload: { action: BilingualPageAction };
    }
  | { type: 'BILINGUAL_PAGE_STATE_UPDATED'; payload: { state: BilingualPageState } }
  | {
      type: 'BILINGUAL_PAGE_TAB_STATE_UPDATED';
      payload: { tabId: number; state: BilingualPageState };
    }
  | {
      type: 'GET_BILINGUAL_PAGE_SESSION';
      payload: { descriptor: BilingualPageSessionDescriptor };
    }
  | {
      type: 'SAVE_BILINGUAL_PAGE_SESSION';
      payload: BilingualPageSessionUpdate;
    }
  | {
      type: 'CLEAR_BILINGUAL_PAGE_SESSION';
      payload: { descriptor: BilingualPageSessionDescriptor };
    }
  | {
      type: 'GET_RETAINED_BILINGUAL_PAGE_SESSION';
      payload: { descriptor: BilingualPageSessionDescriptor };
    }
  | {
      type: 'SAVE_RETAINED_BILINGUAL_PAGE_SESSION';
      payload: BilingualPageSessionUpdate;
    }
  | {
      type: 'CLEAR_RETAINED_BILINGUAL_PAGE_SESSION';
      payload: { descriptor: BilingualPageSessionDescriptor };
    }
  | {
      type: 'START_WEB_REGION_SELECTION';
      payload?: { restorePreviousRegion?: boolean };
    }
  | {
      type: 'PREPARE_WEB_CAPTURE_PERMISSION';
      payload?: { intent?: 'start' | 'restore' };
    }
  | { type: 'GET_CURRENT_WEB_CAPTURE_PERMISSION_PROMPT' }
  | { type: 'CLEAR_WEB_CAPTURE_PERMISSION_PROMPT' }
  | { type: 'OPEN_WEB_CAPTURE_PERMISSION_PANEL' }
  | { type: 'GET_WEB_CAPTURE_PERMISSION_PROMPT'; payload: { tabId: number } }
  | { type: 'WEB_CAPTURE_PERMISSION_PANEL_OPENED'; payload: { tabId: number } }
  | {
      type: 'OPEN_OPTIONS_PAGE';
      payload?: { focus?: SettingsFocus; recovery?: SettingsRecoveryRequest; vocabulary?: string };
    }
  | { type: 'GET_SETTINGS_RECOVERY'; payload: { token: string } }
  | {
      type: 'COMPLETE_SETTINGS_RECOVERY';
      payload: { token: string; configurationRevision: string };
    }
  | { type: 'SETTINGS_RECOVERY_READY'; payload: SettingsRecoveryReadyPayload }
  | { type: 'GET_ACTIVE_PDF_SOURCE' }
  | {
      type: 'OPEN_PDF_VIEWER';
      payload?: { url?: string; page?: number; allowViewerPermissionPrompt?: boolean };
    }
  | { type: 'GET_PDF_SIDE_PANEL_SESSION'; payload: { tabId: number } }
  | {
      type: 'RETRY_PDF_SIDE_PANEL_TRANSLATION';
      payload: { tabId: number; expectedRequestId: string };
    }
  | {
      type: 'RETRANSLATE_SIDE_PANEL_TRANSLATION';
      payload: {
        tabId: number;
        expectedRequestId: string;
        targetLanguage: SupportedTargetLanguage;
      };
    }
  | {
      type: 'RETRANSLATE_WEB_SIDE_PANEL_TRANSLATION';
      payload: {
        expectedRequestId: string;
        targetLanguage: SupportedTargetLanguage;
        result?: TranslateResult;
      };
    }
  | {
      type: 'CANCEL_PDF_SIDE_PANEL_TRANSLATION';
      payload: { tabId: number; expectedRequestId: string };
    }
  | { type: 'PDF_SIDE_PANEL_SESSION_UPDATED'; payload: PdfSidePanelSession }
  | { type: 'OPEN_SIDEBAR'; payload?: { result: TranslateResult; history: TranslationHistoryEntry[] } }
  | {
      type: 'OPEN_BROWSER_SIDEBAR';
      payload?: {
        result?: TranslateResult;
        pageUrl?: string;
        sourceLabel?: string;
        persistPreference?: boolean;
      };
    }
  | { type: 'USE_FLOATING_SIDEBAR'; payload?: { tabId: number; requestId?: string } }
  | { type: 'BROWSER_SIDEBAR_ACTIVE'; passive?: 'resume' | 'tab' }
  | { type: 'BROWSER_SIDEBAR_CLOSED'; switchingTab?: true }
  | { type: 'GET_CONTINUOUS_TRANSLATION_STATE'; payload?: { tabId: number } }
  | {
      type: 'SET_CONTINUOUS_TRANSLATION_PAUSED';
      payload: { paused: boolean; tabId?: number };
    }
  | {
      type: 'CONTINUOUS_TRANSLATION_STATE_UPDATED';
      payload: { tabId: number; paused: boolean };
    }
  | { type: 'GET_SIDEBAR_OBSTRUCTION_HINT' }
  | { type: 'DISMISS_SIDEBAR_OBSTRUCTION_HINT' }
  | { type: 'SET_SIDEBAR_WIDTH'; payload: { width: number } }
  | { type: 'PAUSE_CURRENT_SITE'; payload: { pageUrl: string } }
  | { type: 'GET_DOCUMENT_GLOSSARY'; payload: DocumentMemoryLocator & {evidenceText?:string} }
  | { type: 'SET_DOCUMENT_GLOSSARY'; payload: DocumentMemoryLocator & {profileId:string;expectedId:string;expectedSuggestion?:{defaultId:string;evidenceText:string;profileSnapshot:string}} }
  | { type: 'GET_DOCUMENT_MEMORY'; payload: DocumentMemoryLocator }
  | { type: 'LIST_DOCUMENT_TERM_SOURCES'; payload: DocumentMemoryLocator & {targetLanguage:SupportedTargetLanguage} }
  | { type: 'REUSE_DOCUMENT_TERMS'; payload: DocumentMemoryLocator & {context:TermSource;targetLanguage:SupportedTargetLanguage;selections:DocumentTermSelection[]} }
  | { type: 'CONFIRM_DOCUMENT_TERM'; payload: DocumentMemoryLocator & { candidateId: string } }
  | {
      type: 'UPSERT_DOCUMENT_TERM';
      payload: DocumentMemoryLocator & { term: DocumentTermInput };
    }
  | { type: 'REMOVE_DOCUMENT_TERM'; payload: DocumentMemoryLocator & { termId: string; expectedVersion?: string } }
  | { type: 'DISMISS_DOCUMENT_TERM_CANDIDATE'; payload: DocumentMemoryLocator & { candidateId: string } }
  | { type: 'RESOLVE_DOCUMENT_REVIEW'; payload: DocumentMemoryLocator & { reviewId: string } }
  | { type: 'CLEAR_DOCUMENT_MEMORY'; payload: DocumentMemoryLocator }
  | {
      type: 'UPDATE_TRANSLATION_RESULT';
      payload: DocumentMemoryLocator & {
        result: TranslateResult;
        rememberForDocument?: boolean;
        scope?: TranslationMemoryScope;
        previousTranslatedText: string;
        baseRequestId: string;
        term?: TranslationCorrectionTermInput;
      };
    }
  | {
      type: 'UNDO_TRANSLATION_RESULT';
      payload: DocumentMemoryLocator & {
        result: TranslateResult;
        receipt: TranslationCorrectionReceipt;
      };
    }
  | {
      type: 'UPDATE_TRANSLATION_SEGMENT';
      payload: DocumentMemoryLocator & {
        result: TranslateResult;
        segmentId: string;
        expectedTranslatedText: string;
        correctedTranslatedText: string;
      };
    }
  | {
      type: 'UPDATE_PDF_SIDE_PANEL_TRANSLATION_RESULT';
      payload: {
        tabId: number;
        expectedRequestId: string;
        expectedResultRequestId: string;
        translatedText: string;
        scope: TranslationMemoryScope;
        term?: TranslationCorrectionTermInput;
      };
    }
  | {
      type: 'UNDO_PDF_SIDE_PANEL_TRANSLATION_RESULT';
      payload: {
        tabId: number;
        expectedRequestId: string;
        expectedResultRequestId: string;
        expectedCorrectedRequestId: string;
      };
    }
  | { type: 'RENDER_LATEX_MATHML'; payload: { tex: string; displayMode: boolean } }
  | {
      type: 'RENDER_LATEX_MATHML_BATCH';
      payload: { items: Array<{ tex: string; displayMode: boolean }> };
    }
  | {
      type: 'TRANSLATION_PROGRESS';
      payload: {
        requestId: string;
        partialText?: string;
        completedChunks: number;
        totalChunks: number;
        progressStage?: TranslationProgressStage;
        result?: TranslateResult;
      };
    }
  | { type: 'CONTEXT_MENU_TRANSLATE'; payload: SelectionSnapshot }
  | { type: 'GET_PUBLIC_SETTINGS' }
  | { type: 'GET_TEXT_API_STATE' }
  | { type: 'TEXT_API_STATE_CHANGED' }
  | { type: 'OPEN_READING_SOURCE'; payload: {url:string} }
  | { type: 'REUSE_READING_SOURCE'; payload: {url:string;tabId:number} }
  | { type: 'SAVE_PDF_READING_STATE'; payload: { fingerprint: string; state: PdfReadingState; document?:{title:string;pageCount?:number};opened?:true } }
  | { type: 'PUBLIC_SETTINGS_UPDATED'; payload: PublicSettings }
  | { type: 'DOCUMENT_MEMORY_UPDATED'; payload: {documentId:string} }
  | {
      type: 'TEST_API_CONNECTION';
      payload: { apiKey?: string; apiBaseUrl: string; model: string; profileId?: string };
    }
  | {
      type: 'TEST_VISION_CAPABILITY';
      payload: { apiKey?: string; apiBaseUrl: string; model: string; profileId?: string };
    }
  | {
      type: 'LIST_API_MODELS';
      payload: { apiKey?: string; apiBaseUrl: string; profileId?: string };
    }
  | {
      type: 'DIAGNOSE_API';
      payload: { apiKey?: string; apiBaseUrl: string; model: string; profileId?: string };
    }
  | { type: 'RECORD_LOCAL_PERFORMANCE'; payload: LocalRenderPerformancePayload }
  | { type: 'GET_LOCAL_DIAGNOSTIC_REPORT' }
  | {
      type: 'GET_VOCABULARY_STATUS'; payload: {word:string};
    }
  | { type:'GET_VOCABULARY_SOURCE_IN_TAB'; payload:{requestId:string;pageUrl:string;word:string} }
  | { type:'PREVIEW_VOCABULARY_SOURCE'; payload:{entry:import('../dictionary/vocabulary-repository').SaveVocabularyInput} }
  | { type:'SET_VOCABULARY_SAVED'; payload: {entry:import('../dictionary/vocabulary-repository').SaveVocabularyInput;saved:boolean;version?:string} }
  | {
      type: 'QUICK_TRANSLATE_TEXT';
      payload: { requestId: string; text: string; targetLanguage: SupportedTargetLanguage };
    };

export type QuickTranslateTextResponse = RuntimeResponse<{
  result: TranslateResult;
  effectiveTargetLanguage: SupportedTargetLanguage;
  autoReversed: boolean;
}>;

export type RuntimeResponse<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      error: {
        code: TranslationErrorCode;
        message: string;
        retryable: boolean;
      };
    };

export interface TranslationSessionResult {
  result: TranslateResult;
  history: TranslationHistoryEntry[];
  correctionReceipt?: TranslationCorrectionReceipt;
  termRollbackSkipped?: boolean;
}

export type TranslateRuntimeResponse = RuntimeResponse<TranslationSessionResult>;
export type TranslationBatchRuntimeResponse = RuntimeResponse<{
  usage?: import('../translation/provider-usage').ProviderTokenUsage;
  usageSource?: import('../translation/cost-estimate').UsageSource;
  items: TranslationBatchItemResult[];
  missingItemIds: string[];
}>;
export type BilingualPageStateResponse = RuntimeResponse<{ state: BilingualPageState }>;
export type BilingualPageExportResponse = RuntimeResponse<{ export: DocumentTranslationExport }>;
export type BilingualPageSessionResponse = RuntimeResponse<{
  session?: BilingualPageSessionSnapshot;
}>;
export type RecognizePdfPageResponse = RuntimeResponse<{ page: CoordinateOcrPage }>;
export type ConnectionTestResponse = RuntimeResponse<{
  connected: true;
  sampleSource: string;
  sampleTranslation: string;
}>;
export type VisionCapabilityTestResponse = RuntimeResponse<{
  supported: true;
  latencyMs: number;
}>;
export type ModelListResponse = RuntimeResponse<{ models: string[] }>;
export type ApiDiagnosticResponse = RuntimeResponse<ApiDiagnosticReport>;
export type PublicSettingsResponse = RuntimeResponse<PublicSettings>;
export type LocalDiagnosticReportResponse = RuntimeResponse<{ report: string }>;
export type DocumentMemoryResponse = RuntimeResponse<{ memory: DocumentMemorySnapshot }>;
export type DocumentTermSourcesResponse = RuntimeResponse<{sources:DocumentTermSource[]}>;
export type UpdateTranslationResultResponse = RuntimeResponse<TranslationSessionResult>;
export type ActivePdfSourceResponse = RuntimeResponse<{
  detected: boolean;
  sourceUrl?: string;
}>;
export type OpenOptionsPageResponse = RuntimeResponse<{
  opened: true;
  recoveryToken?: string;
}>;
export type SettingsRecoveryResponse = RuntimeResponse<{
  recovery: SettingsRecoveryDescriptor;
}>;
export type CompleteSettingsRecoveryResponse = RuntimeResponse<{
  returned: boolean;
  resumed: boolean;
  requiresConfirmation: boolean;
}>;
export type LatexMathMlResponse = RuntimeResponse<{ html?: string }>;
export type LatexMathMlBatchResponse = RuntimeResponse<{ html: Array<string | null> }>;

type UnknownRecord = Record<string, unknown>;

function record(value: unknown): UnknownRecord | undefined {
  return value && typeof value === 'object' ? value as UnknownRecord : undefined;
}

function nonEmptyString(value: unknown, maximumLength: number): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maximumLength;
}

function validTranslationScope(value: unknown): value is TranslationRevisionScope {
  return value === 'current' || value === 'document' || value === 'global';
}

function validTranslationMemoryScope(value: unknown): value is TranslationMemoryScope {
  return value === 'current' || value === 'document';
}

function validTranslationTermScope(value: unknown): value is TranslationCorrectionTermInput['scope'] {
  return value === 'document' || value === 'global';
}

function validTerm(value: unknown): value is GlossaryEntry {
  const term = record(value);
  return Boolean(
    term &&
    nonEmptyString(term.source, 120) &&
    nonEmptyString(term.target, 120),
  );
}

function validCorrectionTermInput(value: unknown): value is TranslationCorrectionTermInput {
  const term = record(value);
  return Boolean(term && validTerm(term) && validTranslationTermScope(term.scope));
}

function validCorrectionTermReceipt(value: unknown): boolean {
  const term = record(value);
  return Boolean(
    term &&
    (term.scope === 'document' || term.scope === 'global') &&
    nonEmptyString(term.source, 120) &&
    nonEmptyString(term.appliedTarget, 120) &&
    (term.previousTarget === undefined || nonEmptyString(term.previousTarget, 120)) &&
    (term.documentTermId === undefined || nonEmptyString(term.documentTermId, 256)),
  );
}

function validDocumentConfirmedTerm(value: unknown): boolean {
  const term = record(value);
  return Boolean(
    term &&
    validTerm(term) &&
    nonEmptyString(term.id, 256) &&
    typeof term.createdAt === 'number' && Number.isFinite(term.createdAt) &&
    typeof term.updatedAt === 'number' && Number.isFinite(term.updatedAt),
  );
}

function validDocumentTermCandidate(value: unknown): boolean {
  const term = record(value);
  return Boolean(
    term &&
    validTerm(term) &&
    nonEmptyString(term.id, 256) &&
    typeof term.createdAt === 'number' && Number.isFinite(term.createdAt),
  );
}

function validDocumentTermChangeReceipt(value: unknown): boolean {
  const change = record(value);
  return Boolean(
    change &&
    nonEmptyString(change.sourceKey, 120) &&
    (change.applied === undefined || validDocumentConfirmedTerm(change.applied)) &&
    (change.previous === undefined || validDocumentConfirmedTerm(change.previous)) &&
    Array.isArray(change.removedCandidates) &&
    change.removedCandidates.length <= 20 &&
    change.removedCandidates.every(validDocumentTermCandidate) &&
    Array.isArray(change.introducedCandidates) &&
    change.introducedCandidates.length <= 20 &&
    change.introducedCandidates.every(validDocumentTermCandidate),
  );
}

function validSegmentCorrectionReceipt(value: unknown): boolean {
  const change = record(value);
  return Boolean(
    change &&
    nonEmptyString(change.segmentId, 256) &&
    nonEmptyString(change.previousTranslatedText, MAX_SELECTION_LENGTH * 4) &&
    nonEmptyString(change.correctedTranslatedText, MAX_SELECTION_LENGTH * 4) &&
    change.previousTranslatedText !== change.correctedTranslatedText,
  );
}

/** Runtime/storage guard for the short-lived manual-correction undo receipt. */
export function isTranslationCorrectionReceipt(
  value: unknown,
): value is TranslationCorrectionReceipt {
  const receipt = record(value);
  const termChange = receipt?.termChange;
  return Boolean(
    receipt &&
    nonEmptyString(receipt.baseRequestId, 256) &&
    nonEmptyString(receipt.correctedRequestId, 256) &&
    receipt.baseRequestId !== receipt.correctedRequestId &&
    validTranslationMemoryScope(receipt.scope) &&
    nonEmptyString(receipt.previousTranslation, MAX_SELECTION_LENGTH * 4) &&
    nonEmptyString(receipt.correctedTranslation, MAX_SELECTION_LENGTH * 4) &&
    receipt.previousTranslation !== receipt.correctedTranslation &&
    (receipt.previousLookup === undefined || (
      receipt.scope === 'document' && validPreviousLookup(receipt.previousLookup)
    )) &&
    (termChange === undefined || validCorrectionTermReceipt(termChange)) &&
    (receipt.documentTermChange === undefined || (
      receipt.scope === 'document' &&
      termChange !== undefined &&
      record(termChange)?.scope === 'document' &&
      validDocumentTermChangeReceipt(receipt.documentTermChange)
    )) &&
    (receipt.segmentChange === undefined || validSegmentCorrectionReceipt(receipt.segmentChange)),
  );
}

function validCorrectionResult(value: unknown): value is TranslateResult {
  const result = record(value);
  return Boolean(
    result &&
    nonEmptyString(result.requestId, 256) &&
    nonEmptyString(result.originalText, MAX_SELECTION_LENGTH) &&
    nonEmptyString(result.translatedText, MAX_SELECTION_LENGTH * 4) &&
    Array.isArray(result.warnings),
  );
}

function validUpdateTranslationPayload(value: unknown): boolean {
  const payload = record(value);
  return Boolean(
    payload &&
    nonEmptyString(payload.pageUrl, 16_384) &&
    validCorrectionResult(payload.result) &&
    (payload.rememberForDocument === undefined || typeof payload.rememberForDocument === 'boolean') &&
    (payload.scope === undefined || validTranslationMemoryScope(payload.scope)) &&
    nonEmptyString(payload.previousTranslatedText, MAX_SELECTION_LENGTH * 4) &&
    nonEmptyString(payload.baseRequestId, 256) &&
    (payload.term === undefined || validCorrectionTermInput(payload.term)),
  );
}

function validUndoTranslationPayload(value: unknown): boolean {
  const payload = record(value);
  return Boolean(
    payload &&
    nonEmptyString(payload.pageUrl, 16_384) &&
    validCorrectionResult(payload.result) &&
    isTranslationCorrectionReceipt(payload.receipt),
  );
}

function validUpdateTranslationSegmentPayload(value: unknown): boolean {
  const payload = record(value);
  return Boolean(
    payload &&
    nonEmptyString(payload.pageUrl, 16_384) &&
    validCorrectionResult(payload.result) &&
    nonEmptyString(payload.segmentId, 256) &&
    nonEmptyString(payload.expectedTranslatedText, MAX_SELECTION_LENGTH * 4) &&
    nonEmptyString(payload.correctedTranslatedText, MAX_SELECTION_LENGTH * 4),
  );
}

function validPdfCorrectionUpdatePayload(value: unknown): boolean {
  const payload = record(value);
  return Boolean(
    payload &&
    Number.isSafeInteger(payload.tabId) &&
    (payload.tabId as number) >= 0 &&
    nonEmptyString(payload.expectedRequestId, 256) &&
    nonEmptyString(payload.expectedResultRequestId, 256) &&
    nonEmptyString(payload.translatedText, MAX_SELECTION_LENGTH * 4) &&
    validTranslationMemoryScope(payload.scope) &&
    (payload.term === undefined || validCorrectionTermInput(payload.term)),
  );
}

function validPdfCorrectionUndoPayload(value: unknown): boolean {
  const payload = record(value);
  return Boolean(
    payload &&
    Number.isSafeInteger(payload.tabId) &&
    (payload.tabId as number) >= 0 &&
    nonEmptyString(payload.expectedRequestId, 256) &&
    nonEmptyString(payload.expectedResultRequestId, 256) &&
    nonEmptyString(payload.expectedCorrectedRequestId, 256),
  );
}

function validPdfSidePanelRequestPayload(value: unknown): boolean {
  const payload = record(value);
  return Boolean(
    payload &&
    Number.isSafeInteger(payload.tabId) &&
    (payload.tabId as number) >= 0 &&
    nonEmptyString(payload.expectedRequestId, 256),
  );
}

function validTabId(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

function validBilingualPageAction(value: unknown): value is BilingualPageAction {
  return value === 'confirm-start' ||
    value === 'adjust-scope' ||
    value === 'inspect-paragraph' ||
    value === 'inspect-changes' ||
    value === 'pause' ||
    value === 'resume' ||
    value === 'stop' ||
    value === 'clear' ||
    value === 'enable-retention' ||
    value === 'disable-retention' ||
    value === 'toggle-translations' ||
    value === 'display-bilingual' ||
    value === 'display-translation' ||
    value === 'display-source' ||
    value === 'style-standard' ||
    value === 'style-quote' ||
    value === 'style-blur';
}

function hasOnlyKeys(value: UnknownRecord, allowed: readonly string[]): boolean {
  const allowlist = new Set(allowed);
  return Object.keys(value).every((key) => allowlist.has(key));
}

function validPerformanceDuration(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1_800_000;
}

function validLocalRenderPerformancePayload(value: unknown): boolean {
  const payload = record(value);
  const timings = record(payload?.timings);
  return Boolean(
    payload &&
    timings &&
    hasOnlyKeys(payload, ['operation', 'timings', 'errorCode']) &&
    hasOnlyKeys(timings, ['totalMs', 'textRenderMs', 'mathRenderMs']) &&
    payload.operation === 'render-result' &&
    validPerformanceDuration(timings.totalMs) &&
    validPerformanceDuration(timings.textRenderMs) &&
    validPerformanceDuration(timings.mathRenderMs) &&
    (payload.errorCode === undefined || payload.errorCode === 'INVALID_RESPONSE')
  );
}

function validTranslationProgressStage(value: unknown): value is TranslationProgressStage {
  return value === 'provider' || value === 'validating-latex' || value === 'committing';
}

function validTranslationProgressPayload(value: unknown): boolean {
  const payload = record(value);
  if (!payload || !hasOnlyKeys(payload, [
    'requestId',
    'partialText',
    'completedChunks',
    'totalChunks',
    'progressStage',
    'result',
  ])) return false;
  return Boolean(
    nonEmptyString(payload.requestId, 256) &&
    (payload.partialText === undefined || (
      typeof payload.partialText === 'string' &&
      payload.partialText.length <= MAX_SELECTION_LENGTH * 4
    )) &&
    Number.isSafeInteger(payload.completedChunks) &&
    (payload.completedChunks as number) >= 0 &&
    Number.isSafeInteger(payload.totalChunks) &&
    (payload.totalChunks as number) >= 1 &&
    (payload.completedChunks as number) <= (payload.totalChunks as number) &&
    (payload.progressStage === undefined || validTranslationProgressStage(payload.progressStage)) &&
    (payload.result === undefined || validCorrectionResult(payload.result))
  );
}

/** Only the book or an opaque record reference can travel in a settings URL. */
export function isVocabularyTarget(value: unknown): value is string {
  return typeof value === 'string' && /^(?:book|[a-f0-9]{64}|[a-f0-9-]{36})$/u.test(value);
}

export function isRuntimeMessage(value: unknown): value is RuntimeMessage {
  if (!value || typeof value !== 'object' || !('type' in value)) {
    return false;
  }

  const message = value as { type: unknown; payload?: unknown };
  const type = message.type;
  if(type==='PASSAGE_EXPLANATION_PROGRESS'){
    const p=record(message.payload);
    return Boolean(p&&hasOnlyKeys(p,['requestId','points'])&&nonEmptyString(p.requestId,240)&&Array.isArray(p.points)&&p.points.length<=5&&p.points.every(item=>typeof item==='string'&&item.length<=1200));
  }
  if(type==='PREVIEW_PASSAGE_EXPLANATION'||type==='GENERATE_PASSAGE_EXPLANATION'||type==='CANCEL_PASSAGE_EXPLANATION'){
    const p=record(message.payload);if(!p)return false;
    if(type==='CANCEL_PASSAGE_EXPLANATION')return hasOnlyKeys(p,['requestId'])&&nonEmptyString(p.requestId,240);
    if(!validPassageInput(p.input))return false;
    return type==='PREVIEW_PASSAGE_EXPLANATION'?hasOnlyKeys(p,['input']):hasOnlyKeys(p,['input','requestId','configuration'])&&nonEmptyString(p.requestId,240)&&typeof p.configuration==='string'&&/^[a-f0-9]{64}$/u.test(p.configuration);
  }
  if(type==='READING_HINT'){
    const payload=record(message.payload);return Boolean(payload&&hasOnlyKeys(payload,['target','action'])&&validNoteSummaryTarget(payload.target)&&['snapshot','claim','dismiss'].includes(String(payload.action)));
  }
  if(type==='PREVIEW_NOTE_SUMMARY'||type==='GENERATE_NOTE_SUMMARY'||type==='CANCEL_NOTE_SUMMARY'){
    const payload=record(message.payload);
    if(!payload)return false;
    if(type==='CANCEL_NOTE_SUMMARY')return hasOnlyKeys(payload,['requestId'])&&nonEmptyString(payload.requestId,240);
    if(!validNoteSummaryTarget(payload.target))return false;
    if(type==='PREVIEW_NOTE_SUMMARY')return hasOnlyKeys(payload,['target']);
    return hasOnlyKeys(payload,['target','requestId','configuration','selections','purpose'])&&(payload.purpose===undefined||['daily','research','learning'].includes(String(payload.purpose)))&&nonEmptyString(payload.requestId,240)&&typeof payload.configuration==='string'&&/^[a-f0-9]{64}$/u.test(payload.configuration)&&Array.isArray(payload.selections)&&payload.selections.length>0&&payload.selections.length<=30&&payload.selections.every(value=>{const item=record(value);return item&&hasOnlyKeys(item,['id','revision'])&&nonEmptyString(item.id,7000)&&typeof item.revision==='string'&&/^[a-f0-9]{64}$/u.test(item.revision)})&&new Set(payload.selections.map(value=>record(value)?.id)).size===payload.selections.length;
  }
  if(type==='OPEN_READING_SOURCE'||type==='REUSE_READING_SOURCE'){
    const payload=record(message.payload);
    return Boolean(payload&&typeof payload.url==='string'&&payload.url.length>0&&payload.url.length<=4000&&hasOnlyKeys(payload,type==='REUSE_READING_SOURCE'?['url','tabId']:['url'])&&(type!=='REUSE_READING_SOURCE'||Number.isSafeInteger(payload.tabId)&&Number(payload.tabId)>=0));
  }
  if(type==='GET_VOCABULARY_SOURCE_IN_TAB'){
    const p=record(message.payload);
    return Boolean(p&&hasOnlyKeys(p,['requestId','pageUrl','word'])&&nonEmptyString(p.requestId,240)&&nonEmptyString(p.pageUrl,4000)&&nonEmptyString(p.word,120));
  }
  if (type==='GET_VOCABULARY_STATUS') {
    const p=record(message.payload);
    return Boolean(p && hasOnlyKeys(p,['word']) && nonEmptyString(p.word,120));
  }
  if (type==='OPEN_OPTIONS_PAGE' && record(message.payload)?.vocabulary !== undefined) {
    const p = record(message.payload)!;
    return hasOnlyKeys(p, ['focus','vocabulary']) && p.focus === 'storage' &&
      isVocabularyTarget(p.vocabulary);
  }
  if (type==='SET_VOCABULARY_SAVED' || type==='PREVIEW_VOCABULARY_SOURCE') {
    const p=record(message.payload), entry=record(p?.entry);
    if (!p || !entry) return false;
    if (type==='PREVIEW_VOCABULARY_SOURCE') {
      if (!hasOnlyKeys(p,['entry'])) return false;
    } else {
      // A valid legacy removal receives a read-only error in the handler.
      if (!hasOnlyKeys(p,['entry','saved','version']) || typeof p.saved!=='boolean') return false;
      if ((!p.saved || p.version!==undefined) &&
          (typeof p.version!=='string' || !/^[a-f0-9]{64}$/u.test(p.version))) return false;
    }
    return hasOnlyKeys(entry,['word','meaning','pronunciation','partOfSpeech','sourceTitle','sourceUrl','contextSentence','targetLanguage','origin','documentId']) &&
      nonEmptyString(entry.word,120) && nonEmptyString(entry.meaning,600) &&
      ['pronunciation','partOfSpeech','sourceTitle','sourceUrl','contextSentence'].every(key=>entry[key]===undefined||typeof entry[key]==='string'&&entry[key].length<=4000) &&
      (entry.targetLanguage===undefined||typeof entry.targetLanguage==='string'&&isSupportedTargetLanguage(entry.targetLanguage)) &&
      (entry.documentId===undefined||typeof entry.documentId==='string'&&/^doc-[a-z0-9]{1,8}$/u.test(entry.documentId)) &&
      (entry.origin===undefined||Boolean(record(entry.origin))&&JSON.stringify(entry.origin).length<=3000);
  }
  if(type==='QUICK_TRANSLATE_TEXT'){
    const payload=record(message.payload);
    return Boolean(payload&&hasOnlyKeys(payload,['requestId','text','targetLanguage'])&&nonEmptyString(payload.requestId,240)&&typeof payload.text==='string'&&payload.text.trim().length>0&&payload.text.length<=4000&&isSupportedTargetLanguage(payload.targetLanguage));
  }
  if (type === 'SAVE_PDF_READING_STATE') {
    const payload = record(message.payload);
      const document=payload?.document===undefined?undefined:record(payload.document);
      const validDocument=payload?.document===undefined||Boolean(document&&hasOnlyKeys(document,['title','pageCount'])&&typeof document.title==='string'&&document.title.trim()&&document.title.length<=120&&(document.pageCount===undefined||typeof document.pageCount==='number'&&Number.isSafeInteger(document.pageCount)&&document.pageCount>0));
      return Boolean(payload && validDocument && (payload.opened===undefined||payload.opened===true&&document!==undefined) && hasOnlyKeys(payload, ['fingerprint', 'state','document','opened']) &&
      typeof payload.fingerprint === 'string' && /^[a-f0-9]{64}$/u.test(payload.fingerprint) &&
      normalizePdfReadingState(payload.state));
  }
  if(type==='REPAIR_PDF_FORMULA_PROSE'){
    const payload=record(message.payload);
    return Boolean(payload&&(payload.sourceTabId===undefined||Number.isSafeInteger(payload.sourceTabId)&&Number(payload.sourceTabId)>=0)&&typeof payload.requestId==='string'&&payload.requestId.length>0&&payload.requestId.length<=240&&
      isSupportedTargetLanguage(payload.targetLanguage)&&typeof payload.sourceLanguage==='string'&&payload.sourceLanguage.length<=80&&
      ['academic','literal','general'].includes(String(payload.style))&&preparePdfFormulaProseRepair(payload.document,payload.targetLanguage));
  }
  if(type==='GET_DOCUMENT_GLOSSARY'||type==='SET_DOCUMENT_GLOSSARY'){
    const payload=record(message.payload);
    return Boolean(payload&&typeof payload.pageUrl==='string'&&payload.pageUrl.length<=9000&&
      (payload.documentId===undefined||typeof payload.documentId==='string'&&payload.documentId.length<=9000)&&
      (payload.glossaryDocumentId===undefined||typeof payload.glossaryDocumentId==='string'&&/^doc-[a-z0-9]{1,8}$/u.test(payload.glossaryDocumentId))&&
      (payload.evidenceText===undefined||type==='GET_DOCUMENT_GLOSSARY'&&typeof payload.evidenceText==='string'&&payload.evidenceText.length<=6000)&&
      (type==='GET_DOCUMENT_GLOSSARY'||typeof payload.profileId==='string'&&payload.profileId.length<=64&&typeof payload.expectedId==='string'&&payload.expectedId.length<=64&&
        (payload.expectedSuggestion===undefined||(()=>{const expected=record(payload.expectedSuggestion);return Boolean(expected&&typeof expected.defaultId==='string'&&expected.defaultId.length<=64&&typeof expected.evidenceText==='string'&&expected.evidenceText.length<=6000&&typeof expected.profileSnapshot==='string'&&expected.profileSnapshot.length<=160000)})())));
  }
  if(type==='GET_WEB_EXCERPTS'||type==='SAVE_WEB_EXCERPT'||type==='REMOVE_WEB_EXCERPT'){
    const payload=record(message.payload);
    return Boolean(payload&&typeof payload.pageUrl==='string'&&payload.pageUrl.length<=4000&&
      (type==='GET_WEB_EXCERPTS'||type==='SAVE_WEB_EXCERPT'&&record(payload.excerpt)||type==='REMOVE_WEB_EXCERPT'&&typeof payload.markerId==='string'&&payload.markerId.length<=240));
  }
  if (type === 'START_BILINGUAL_PAGE') {
    const payload = record(message.payload);
    return Boolean(
      payload &&
      hasOnlyKeys(payload, ['tabId', 'targetLanguage']) &&
      validTabId(payload.tabId) &&
      isSupportedTargetLanguage(payload.targetLanguage),
    );
  }
  if (type === 'GET_BILINGUAL_PAGE_STATE') {
    const payload = record(message.payload);
    return Boolean(
      payload &&
      hasOnlyKeys(payload, ['tabId']) &&
      validTabId(payload.tabId),
    );
  }
  if (type === 'GET_BILINGUAL_PAGE_EXPORT') {
    const payload = record(message.payload);
    return Boolean(
      payload &&
      hasOnlyKeys(payload, ['tabId']) &&
      validTabId(payload.tabId),
    );
  }
  if (type === 'CONTROL_BILINGUAL_PAGE') {
    const payload = record(message.payload);
    return Boolean(
      payload &&
      hasOnlyKeys(payload, ['tabId', 'action']) &&
      validTabId(payload.tabId) &&
      validBilingualPageAction(payload.action),
    );
  }
  if (type === 'START_BILINGUAL_PAGE_IN_TAB') {
    const payload = record(message.payload);
    return Boolean(
      payload &&
      hasOnlyKeys(payload, ['targetLanguage']) &&
      isSupportedTargetLanguage(payload.targetLanguage),
    );
  }
  if (type === 'GET_BILINGUAL_PAGE_STATE_IN_TAB') {
    return message.payload === undefined;
  }
  if (type === 'GET_BILINGUAL_PAGE_EXPORT_IN_TAB') {
    return message.payload === undefined;
  }
  if (type === 'CONTROL_BILINGUAL_PAGE_IN_TAB') {
    const payload = record(message.payload);
    return Boolean(
      payload &&
      hasOnlyKeys(payload, ['action']) &&
      validBilingualPageAction(payload.action),
    );
  }
  if (type === 'BILINGUAL_PAGE_STATE_UPDATED') {
    const payload = record(message.payload);
    return Boolean(
      payload &&
      hasOnlyKeys(payload, ['state']) &&
      isBilingualPageState(payload.state),
    );
  }
  if (type === 'BILINGUAL_PAGE_TAB_STATE_UPDATED') {
    const payload = record(message.payload);
    return Boolean(
      payload &&
      hasOnlyKeys(payload, ['tabId', 'state']) &&
      validTabId(payload.tabId) &&
      isBilingualPageState(payload.state),
    );
  }
  if (
    type === 'GET_BILINGUAL_PAGE_SESSION' ||
    type === 'CLEAR_BILINGUAL_PAGE_SESSION' ||
    type === 'GET_RETAINED_BILINGUAL_PAGE_SESSION' ||
    type === 'CLEAR_RETAINED_BILINGUAL_PAGE_SESSION'
  ) {
    const payload = record(message.payload);
    return Boolean(
      payload &&
      hasOnlyKeys(payload, ['descriptor']) &&
      isBilingualPageSessionDescriptor(payload.descriptor)
    );
  }
  if (
    type === 'SAVE_BILINGUAL_PAGE_SESSION' ||
    type === 'SAVE_RETAINED_BILINGUAL_PAGE_SESSION'
  ) {
    return isBilingualPageSessionUpdate(message.payload);
  }
  if (type === 'GET_CONTINUOUS_TRANSLATION_STATE') {
    if (message.payload === undefined) return true;
    const payload = record(message.payload);
    return Boolean(
      payload &&
      hasOnlyKeys(payload, ['tabId']) &&
      Number.isSafeInteger(payload.tabId) &&
      (payload.tabId as number) >= 0,
    );
  }
  if (type === 'SET_CONTINUOUS_TRANSLATION_PAUSED') {
    const payload = record(message.payload);
    return Boolean(
      payload &&
      hasOnlyKeys(payload, ['paused', 'tabId']) &&
      typeof payload.paused === 'boolean' &&
      (payload.tabId === undefined || (
        Number.isSafeInteger(payload.tabId) && (payload.tabId as number) >= 0
      )),
    );
  }
  if (type === 'CONTINUOUS_TRANSLATION_STATE_UPDATED') {
    const payload = record(message.payload);
    return Boolean(
      payload &&
      hasOnlyKeys(payload, ['tabId', 'paused']) &&
      Number.isSafeInteger(payload.tabId) &&
      (payload.tabId as number) >= 0 &&
      typeof payload.paused === 'boolean',
    );
  }
  if (type === 'UPDATE_TRANSLATION_RESULT') {
    return validUpdateTranslationPayload(message.payload);
  }
  if (type === 'UNDO_TRANSLATION_RESULT') {
    return validUndoTranslationPayload(message.payload);
  }
  if (type === 'UPDATE_TRANSLATION_SEGMENT') {
    return validUpdateTranslationSegmentPayload(message.payload);
  }
  if (type === 'UPDATE_PDF_SIDE_PANEL_TRANSLATION_RESULT') {
    return validPdfCorrectionUpdatePayload(message.payload);
  }
  if (type === 'UNDO_PDF_SIDE_PANEL_TRANSLATION_RESULT') {
    return validPdfCorrectionUndoPayload(message.payload);
  }
  if (type === 'CANCEL_PDF_SIDE_PANEL_TRANSLATION') {
    return validPdfSidePanelRequestPayload(message.payload);
  }
  if (type === 'RETRANSLATE_SIDE_PANEL_TRANSLATION') {
    const payload = record(message.payload);
    return Boolean(
      payload &&
      hasOnlyKeys(payload, ['tabId', 'expectedRequestId', 'targetLanguage']) &&
      Number.isSafeInteger(payload.tabId) &&
      (payload.tabId as number) >= 0 &&
      nonEmptyString(payload.expectedRequestId, 256) &&
      isSupportedTargetLanguage(payload.targetLanguage),
    );
  }
  if (type === 'RETRANSLATE_WEB_SIDE_PANEL_TRANSLATION') {
    const payload = record(message.payload);
    return Boolean(
      payload &&
      hasOnlyKeys(payload, ['expectedRequestId', 'targetLanguage', 'result']) &&
      nonEmptyString(payload.expectedRequestId, 256) &&
      isSupportedTargetLanguage(payload.targetLanguage) &&
      (payload.result === undefined || validCorrectionResult(payload.result)),
    );
  }
  if (type === 'RECORD_LOCAL_PERFORMANCE') {
    return validLocalRenderPerformancePayload(message.payload);
  }
  if (type === 'TRANSLATION_PROGRESS') {
    return validTranslationProgressPayload(message.payload);
  }
  if (type === 'TRANSLATE_DOCUMENT_BATCH') {
    const payload = record(message.payload);
    return Boolean(
      payload &&
      hasOnlyKeys(payload, [
        'requestId',
        'items',
        'documentId',
        'glossaryDocumentId',
        'pageUrl',
        'sourceLabel',
        'targetLanguage',
        'sourceLanguage',
        'style',
        'contentMode',
        'contextText',
        'bypassCache',
      ]) &&
      nonEmptyString(payload.requestId, 256) &&
      validTranslationBatchItems(payload.items) &&
      nonEmptyString(payload.pageUrl, 8_192) &&
      nonEmptyString(payload.targetLanguage, 64) &&
      nonEmptyString(payload.sourceLanguage, 64) &&
      ['academic', 'general', 'literal'].includes(String(payload.style)) &&
      ['auto', 'plain', 'latex'].includes(String(payload.contentMode)) &&
      (payload.documentId === undefined || nonEmptyString(payload.documentId, 512)) &&
      (payload.glossaryDocumentId===undefined||typeof payload.glossaryDocumentId==='string'&&/^doc-[a-z0-9]{1,8}$/u.test(payload.glossaryDocumentId)) &&
      (payload.sourceLabel === undefined || nonEmptyString(payload.sourceLabel, 512)) &&
      (payload.contextText === undefined || (
        typeof payload.contextText === 'string' && payload.contextText.length <= 4_000
      )) &&
      (payload.bypassCache === undefined || typeof payload.bypassCache === 'boolean')
    );
  }
  if(type==='DOCUMENT_MEMORY_UPDATED'){const payload=record(message.payload);return Boolean(payload&&typeof payload.documentId==='string'&&/^doc-[a-z0-9]{1,8}$/u.test(payload.documentId)&&Object.keys(payload).length===1)}
  return (
    type === 'TRANSLATE_SELECTION' ||
    type === 'TRANSLATE_SELECTION_IN_BROWSER_SIDEBAR' ||
    type === 'TRANSLATE_BILINGUAL_PAGE_SEGMENT' ||
    type === 'TRANSLATE_PDF_DOCUMENT_VISUAL_BLOCK' ||
    type === 'TRANSLATE_IMAGE_REGION' ||
    type === 'RECOGNIZE_PDF_PAGE' ||
    type === 'CAPTURE_VISIBLE_TAB' ||
    type === 'CANCEL_TRANSLATION' ||
    type === 'TRIGGER_TRANSLATE' ||
    type === 'START_WEB_REGION_SELECTION' ||
    type === 'PREPARE_WEB_CAPTURE_PERMISSION' ||
    type === 'GET_CURRENT_WEB_CAPTURE_PERMISSION_PROMPT' ||
    type === 'CLEAR_WEB_CAPTURE_PERMISSION_PROMPT' ||
    type === 'OPEN_WEB_CAPTURE_PERMISSION_PANEL' ||
    type === 'GET_WEB_CAPTURE_PERMISSION_PROMPT' ||
    type === 'WEB_CAPTURE_PERMISSION_PANEL_OPENED' ||
    type === 'OPEN_OPTIONS_PAGE' ||
    type === 'GET_SETTINGS_RECOVERY' ||
    type === 'COMPLETE_SETTINGS_RECOVERY' ||
    type === 'SETTINGS_RECOVERY_READY' ||
    type === 'GET_ACTIVE_PDF_SOURCE' ||
    type === 'OPEN_PDF_VIEWER' ||
    type === 'GET_PDF_SIDE_PANEL_SESSION' ||
    type === 'RETRY_PDF_SIDE_PANEL_TRANSLATION' ||
    type === 'RETRANSLATE_SIDE_PANEL_TRANSLATION' ||
    type === 'RETRANSLATE_WEB_SIDE_PANEL_TRANSLATION' ||
    type === 'PDF_SIDE_PANEL_SESSION_UPDATED' ||
    type === 'OPEN_SIDEBAR' ||
    type === 'OPEN_BROWSER_SIDEBAR' ||
    type === 'USE_FLOATING_SIDEBAR' ||
    type === 'BROWSER_SIDEBAR_ACTIVE' ||
    type === 'BROWSER_SIDEBAR_CLOSED' ||
    type === 'GET_CONTINUOUS_TRANSLATION_STATE' ||
    type === 'SET_CONTINUOUS_TRANSLATION_PAUSED' ||
    type === 'CONTINUOUS_TRANSLATION_STATE_UPDATED' ||
    type === 'GET_SIDEBAR_OBSTRUCTION_HINT' ||
    type === 'DISMISS_SIDEBAR_OBSTRUCTION_HINT' ||
    type === 'SET_SIDEBAR_WIDTH' ||
    type === 'PAUSE_CURRENT_SITE' ||
    type === 'GET_DOCUMENT_GLOSSARY' ||
    type === 'SET_DOCUMENT_GLOSSARY' ||
    type === 'GET_DOCUMENT_MEMORY' ||
    type === 'LIST_DOCUMENT_TERM_SOURCES' ||
    type === 'REUSE_DOCUMENT_TERMS' ||
    type === 'GET_WEB_EXCERPTS' ||
    type === 'SAVE_WEB_EXCERPT' ||
    type === 'REMOVE_WEB_EXCERPT' ||
    type === 'CONFIRM_DOCUMENT_TERM' ||
    type === 'UPSERT_DOCUMENT_TERM' ||
    type === 'REMOVE_DOCUMENT_TERM' ||
    type === 'DISMISS_DOCUMENT_TERM_CANDIDATE' ||
    type === 'RESOLVE_DOCUMENT_REVIEW' ||
    type === 'CLEAR_DOCUMENT_MEMORY' ||
    type === 'RENDER_LATEX_MATHML' ||
    type === 'RENDER_LATEX_MATHML_BATCH' ||
    type === 'CONTEXT_MENU_TRANSLATE' ||
    type === 'GET_PUBLIC_SETTINGS' ||
    type === 'GET_TEXT_API_STATE' ||
    type === 'TEXT_API_STATE_CHANGED' ||
    type === 'PUBLIC_SETTINGS_UPDATED' ||
    type === 'TEST_API_CONNECTION' ||
    type === 'TEST_VISION_CAPABILITY' ||
    type === 'LIST_API_MODELS' ||
    type === 'DIAGNOSE_API' ||
    type === 'RECORD_LOCAL_PERFORMANCE' ||
    type === 'GET_LOCAL_DIAGNOSTIC_REPORT'
  );
}
