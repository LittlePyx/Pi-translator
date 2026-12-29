import {bindTheme} from '../../ui/theme';
import {createCommandPalette, type CommandPaletteItem} from '../../ui/command-palette';
import {createPaletteCommands, createThemeCommands} from '../../core/app/command-registry';
import {createProfileSwitchCommands, summarizeSwitchableProfiles, type SwitchableProfileSummary} from '../../core/app/profile-switcher';
import {activateApiProfile} from '../../core/settings/repository';
import {bindPdfExportDialog, createPdfCompareSyncScrollController} from './pdf-export-and-sync';
import {createPdfPortalController} from './pdf-portal-pin';
import {createPdfPageMinimap} from './pdf-page-minimap';
import {bindPdfKeyboardController} from './pdf-keyboard-controller';
import {buildPdfBookmarksFragment, buildPdfOutlineFragment} from './pdf-navigation-renderers';
import {createSurfaceStore} from '../../core/app/surface-store';
import {createReadingHistoryStack} from '../../core/pdf/reading-history-stack';
import {estimatePdfReadingTime, formatReadingTimeHint} from '../../core/pdf/reading-time-estimate';
import {readingRecapPage} from '../../core/content/reading-hints';
import {hasReadingDraft,pdfReadingTarget,readingSelectionText,type ReadingSummaryReturn} from '../../core/content/reading-navigation';
import {bindReadingHints} from '../../ui/reading-hints';
import type {NoteSummaryTarget} from '../../core/content/note-summary';
import {isRuntimeMessage} from '../../core/messaging/messages';
import {keyEventDialog} from '../../ui/dialog-navigation';
import {pdfCitationMetadata} from '../../core/content/local-citation';
import type {CitationMetadata} from '../../core/content/citation-metadata';
import {paragraphCorrectionTerms,deduplicateCorrectionTerms,correctionTermSuggestions,type CorrectionTermSuggestion} from '../../core/translation/correction-term-suggestions';
import {pdfPassagePlan} from '../../ui/pdf-passage-plan';
import {bindPdfReaderChat} from '../../ui/pdf-reader-chat';
import {readingPage,searchReading,type ReadingExcerpt,type ReadingSupplement} from '../../core/pdf/reading-search';
import {chatChapters,type PinnedEvidence,type ChatReference} from '../../core/pdf/reading-conversations';
import {pdfCanExplainParagraph} from '../../core/pdf/passage-context';
import type {PassageReturn} from '../../ui/passage-sources';
import {effectiveSettingsGlossary, glossaryDocumentId} from '../../core/settings/glossary-profiles';
import {getSettings} from '../../core/settings/repository';
import {documentTermVersion} from '../../core/document/document-memory-repository';
import {normalizeGlossaryTermKey} from '../../core/translation/glossary';
import {renderCorrectionTermSuggestions,renderCorrectionTermReadFailure} from '../../ui/correction-term-suggestions';
import {bindPdfThumbnails} from '../../ui/pdf-thumbnails';
import {rotatePdfViewRect,type PdfViewRotation} from '../../core/pdf/reader-view';
import { t, msg, uiHtml, initializeUiLanguage, localizeUiDocument, localizeErrorMessage } from '../../core/i18n/ui-language';
import { browserBrandCopy, browserExtensionDetailsUrl } from '../../core/platform/browser-brand';
import {bindCompactHelp} from '../../ui/compact-help';
import {bindActionHints} from '../../ui/action-feedback';
import {bindActionGuide} from '../../ui/action-guide';
import {bindPdfOriginalCopy} from '../../ui/pdf-original-copy';
import {pdfReadingStateId} from '../../core/pdf/reading-state';
import {pdfDocumentProgress} from '../../core/pdf/document-progress';
import {bindPdfTermReuse} from '../../ui/pdf-term-reuse';
import {documentIdentity} from '../../core/document/document-identity';
import {termSourceUrl,termAppliesToLanguage,type TermSource} from '../../core/document/term-provenance';
import {containsPdfTerm, pdfProseMatcher, pdfTermProse} from '../../core/pdf/term-consistency';
import {bindPdfResearchReferences} from '../../ui/pdf-research-references';
import { createPdfLinkPeekController } from '../../ui/pdf-link-peek';
import { pdfParagraphActions } from '../../ui/pdf-paragraph-actions';
import { createPdfTranslationCitations } from '../../ui/pdf-translation-citations';
import type { PdfLinkPreviewFocus } from '../../core/pdf/link-preview';
import { bindAnchoredMenus } from '../../ui/anchored-menu';
import {bindPdfReadingAnnotations} from '../../ui/pdf-reading-annotations';
import {bindPdfRecentReading} from '../../ui/pdf-recent-reading';
import { initPdfEmptyLaunchpad } from '../../ui/pdf-empty-launchpad';
import {bindPdfExcerptSource} from '../../ui/pdf-excerpt-source';
import {retainedDocumentId} from '../../core/translation/fixed-document-storage';
import {addDocumentToProject} from '../../core/translation/library-projects';
import {layoutTaskDialog} from '../../ui/task-dialog';
import {listRetainedPdfDocumentTranslations,retainedPdfRecordsForBackup} from '../../core/pdf/document-translation-session';
import {retainedWebRecordsForBackup} from '../../core/translation/bilingual-page-session';
import {listRetainedDocuments} from '../../core/translation/retained-document-library';
import {applyPdfParagraphCorrection,pdfCorrectionParts,type PdfCorrectionValue} from '../../core/pdf/document-correction';
import {checkPdfTermConsistency,previewPdfTermCorrection,type PdfTermCandidate,type ConfirmedPdfTerm} from '../../core/pdf/term-consistency';
import type {
  PDFDocumentLoadingTask,
  PDFDocumentProxy,
  PDFPageProxy,
  RenderTask,
} from 'pdfjs-dist';
import type { TextLayerBuilder as PdfTextLayerBuilder } from 'pdfjs-dist/web/pdf_viewer.mjs';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  startSelectionTranslator,
  type ImageRegionTranslationCapture,
  type PdfRegionTextTranslationCapture,
} from '../../core/content/selection-translator';
import type { SelectionSnapshot } from '../../core/selection/types';
import { extractPdfRegionText, type PositionedPdfText } from '../../core/pdf/region-text';
import { resolvePdfFormulaCaptureRegion } from '../../core/pdf/formula-capture-region';
import {
  type PdfTextSelectionSnap,
} from '../../core/pdf/text-selection-snap';
import {
  closestTextLayer,
  compactSelectionGestureText,
  snapPdfSelectionSmartlyInDom,
} from './pdf-selection-dom';
import { createPdfSearchController } from './pdf-search-controller';
import type { ImageTranslationPurpose, PdfSourceLocation } from '../../core/translation/types';
import { pdfHybridHasMath, pdfHybridPreview, pdfHybridPurpose } from '../../core/pdf/hybrid-translation';
import { shouldUseVisionForPdfFormula } from '../../core/translation/formula-detection';
import { formulaDocumentIssues, formulaDocumentText, type FormulaDocument } from '../../core/translation/formula-document';
import { renderFormulaDocument as renderFormulaDocumentBase } from '../../ui/formula-document-view';
import { pdfReviewQueue, pdfReviewPage, PDF_REVIEW_PAGE_SIZE, pdfReviewConfirmation, pdfReviewConfirmed,
  pdfReviewNotice, type PdfReviewFilter } from '../../core/pdf/review-queue';
import {paragraphValue,paragraphRevision,withParagraphHistory,restoredParagraphRevision,MAX_PDF_PARAGRAPH_REVISIONS,type PdfParagraphHistory,type PdfParagraphRevision} from '../../core/pdf/paragraph-history';
import { pdfLeftBraceGlyphMetrics } from '../../core/pdf/tex-font-glyphs';
import {pdfNativeMathFontHints,pdfFontHintText} from '../../core/pdf/math-font-evidence';
import {
  openPdfLayoutTranslationPreview,
  populateAndPrintPdfLayoutTranslationPreview,
  renderPdfDocumentMarkdownTable,
  showPdfLayoutTranslationPreviewError,
} from '../../core/pdf/layout-preview-and-table';
import { bindPdfEquationNumbers } from '../../core/pdf/equation-binding';
import { addPdfReportedTokens, consumePdfRequest, releasePdfRequest, emptyPdfRequestUsage, validPdfRequestLimit, type PdfRequestUsage } from '../../core/pdf/request-budget';
import { findModelPrice, formatCost, reportedCost, roughTextCost } from '../../core/translation/cost-estimate';
import {
  parsePdfSourceUrl,
  pdfDocumentIdentity,
  pdfFilename,
  pdfInitialPage,
  pdfPermissionPattern,
} from '../../core/pdf/source';
import {
  captureCanvasRegion,
  isUsableRegion,
  moveRegion,
  normalizeRegion,
  resizeRegion,
  suggestedPageRecognitionRegion,
  type Point,
  type RegionRect,
  type RegionResizeHandle,
} from '../../core/pdf/region-capture';
import type {
  PublicSettings,
  RecognizePdfPageResponse,
  RuntimeMessage,
  RuntimeResponse,
  TranslateRuntimeResponse,
  TranslationBatchRuntimeResponse,
} from '../../core/messaging/messages';
import {
  translationErrorRecovery,
  translationErrorMessage,
  type SettingsFocus,
} from '../../core/messaging/user-facing-error';
import { isIsolatedBilingualBlockError } from '../../core/translation/bilingual-page';
import { takeDocumentTranslationBatch } from '../../core/translation/document-batch';
import {
  buildDocumentTranslationExport,
  documentTranslationDownload,
  triggerDocumentTranslationDownload,
  type DocumentTranslationExportFormat,
  type DocumentTranslationExportPageImage,
} from '../../core/translation/document-export';
import {
  buildPdfLayoutTranslationExport,
  type PdfLayoutTranslationBlock,
  type PdfLayoutTranslationPageImage,
} from '../../core/translation/pdf-layout-export';
import { isSupportedTargetLanguage } from '../../core/language/supported-target-languages';
import {
  comparePdfDocumentTranslationPriority,
  pdfDocumentTranslationBlockContainsFormula as pdfHasDetectedFormula,
  pdfDocumentTranslationStartsProseListItem,
  pdfDocumentTranslationHeadingLevel,
  pdfDocumentTranslationContinuity,
  pdfDocumentTranslationItemsFromOcr,
  pdfDocumentTranslationSourceRegions,
  preparePdfDocumentTranslationPages,
  pdfBlockTouchesScope,
  pdfSupplementarySourcePages,
  type PdfDocumentTranslationBlock,
  type PdfDocumentTranslationPageInput,
  type PdfDocumentTranslationTextItem,
} from '../../core/pdf/document-translation';
import {
  isPdfBackgroundDocumentMessage,
  pdfBackgroundVisualOutcome,
  recordPdfProseRepairInterruption,
  pdfBackgroundTextOutcome,
  PDF_BACKGROUND_CACHE_NAME,
  type PdfBackgroundDocumentMessage,
  type PdfBackgroundTranslationSnapshot,
  type PdfBackgroundTranslationOutcome,
} from '../../core/pdf/background-document-translation';
import { capturePdfVisualRegions, pdfReviewImageSize } from '../../core/pdf/document-visual-capture';
import { pdfFormulaSourcePreviews } from '../../core/pdf/formula-source-preview';
import { addFormulaSourceImage, alignPrintedEquation } from './formula-source-image';
import { combinePdfVisualOutcomes, pdfVisualUnitContext } from '../../core/pdf/visual-unit-translation';
import {
  classifyPdfDocumentTranslationSections,
  parsePdfDocumentPageRange,
  pdfDocumentTranslationReferenceEntryStaysOriginal,
  type PdfDocumentTranslationSection,
} from '../../core/pdf/document-translation-range';
import { DEFAULT_SETTINGS } from '../../core/settings/schema';
import {
  clearRetainedPdfDocumentTranslationSession,
  clearPdfDocumentTranslationSession,
  getRetainedPdfDocumentTranslationSession,
  pdfTranslationProfileKey,
  readPdfTranslationLanguage,
  pdfTranslationSourceCompatible,
  reusablePdfTranslationBlocks,
  archivedPdfTranslationBlocks,
  type PdfDocumentTranslationSessionBlock,
  getPdfDocumentTranslationSession,
  pdfDocumentTranslationSessionBlockSignature,
  pdfDocumentTranslationSessionDocumentKey,
  saveRetainedPdfDocumentTranslationSession,
  savePdfDocumentTranslationSession,
  capturePdfRepairStorage,
  commitPdfRepairStorage,
  commitPdfTermCorrection,
  inspectPdfRepairStorage,
  resolvePdfRepairConflict,
  beginPdfArchivedRestore,
  listPdfRepairArchives,
  pdfRepairArchiveCapacity,
  MAX_PDF_REPAIR_ARCHIVES,
  MAX_PDF_REPAIR_ARCHIVE_BYTES,
  PDF_REPAIR_ARCHIVE_KEY,
  pdfRepairVersionDifferences,
  confirmPdfRepairStorage,
  getPdfRepairGuard,
  PDF_REPAIR_GUARD_KEY,
  samePdfRepairInputs,
  type PdfRepairStorageSnapshot,
  type PdfDocumentTranslationSessionActivity,
  type PdfDocumentTranslationSessionDescriptor,
} from '../../core/pdf/document-translation-session';
import {
  renderTranslationContent as renderTranslationContentBase,
  renderTranslationContents as renderTranslationContentsBase,
} from '../../ui/translation-content';
import {
  mapCoordinateOcrPageToRegion,
  selectableOcrBlocks,
  type CoordinateOcrPage,
} from '../../core/pdf/ocr-text-layer';
import {readPdfOcrSession,savePdfOcrSessionPage} from '../../core/pdf/ocr-session-repository';
import {preparePdfFormulaProseRepair} from '../../core/pdf/formula-prose-repair';
import {
  DEFAULT_PDF_REGION_SHORTCUT_KEY,
  resolvePdfRegionShortcut,
} from '../../core/pdf/region-shortcuts';
import {
  getPdfReadingState,
  savePdfReadingState,
  type PdfReadingState,
  type PdfTranslationReadingAnchor,
} from '../../core/pdf/reading-state';
import {
  getPdfReadingBookmarkState,
  MAX_PDF_BOOKMARK_LABEL_LENGTH,
  MAX_PDF_BOOKMARK_NOTE_LENGTH,
  MAX_PDF_BOOKMARKS_PER_DOCUMENT,
  normalizePdfReadingBookmark,
  savePdfReadingBookmarks,
  type PdfReadingBookmark,
} from '../../core/pdf/reading-bookmark-repository';
import { pdfWheelZoomDelta, pdfWheelZoomStepCount } from '../../core/pdf/wheel-zoom';
import {
  hasPdfFileSignature,
  pdfOpenErrorMessage,
  validateLocalPdfFiles,
} from '../../core/pdf/local-file';
import {
  clearPdfTranslationMarkers,
  getPdfTranslationMarkerState,
  savePdfTranslationMarkers,
  setPdfTranslationMarkerPersistence,
} from '../../core/pdf/translation-marker-repository';
import {
  buildPdfOutlineEntries,
  flattenPdfOutlineEntries,
  pdfOutlineEntryForPage,
  type PdfOutlineEntry,
  type PdfOutlineSourceItem,
} from '../../core/pdf/outline';
import {
  positionedPdfLinkRect,
  resolvedPdfLinkAction,
  type ResolvedPdfLinkDestination,
  safePdfLinkAnnotations,
} from '../../core/pdf/link-annotations';

const pendingPdfTranslationRenders = new Set<Promise<unknown>>();
function trackPdfTranslationRender<T>(render: Promise<T>): Promise<T> {
  pendingPdfTranslationRenders.add(render);
  void render.then(() => pendingPdfTranslationRenders.delete(render), () => pendingPdfTranslationRenders.delete(render));
  return render;
}
function renderFormulaDocument(...args: Parameters<typeof renderFormulaDocumentBase>) {
  return trackPdfTranslationRender(renderFormulaDocumentBase(...args));
}
function renderTranslationContent(...args: Parameters<typeof renderTranslationContentBase>) {
  return trackPdfTranslationRender(renderTranslationContentBase(...args));
}
function renderTranslationContents(...args: Parameters<typeof renderTranslationContentsBase>) {
  return trackPdfTranslationRender(renderTranslationContentsBase(...args));
}

async function startUi(): Promise<void> {
  await initializeUiLanguage();
  localizeUiDocument();
  bindTheme(document);
  bindActionHints();
  bindCompactHelp();
  bindActionGuide(document,['.pdf-reader-menu-content','#pdf-document-translation-copy-menu > div'],[
    {label:t('打开 PDF'),selector:'#choose-file'},
    {label:t('搜索 PDF'),selector:'#open-search'},
    {label:t('目录'),selector:'#open-outline'},
    {label:t('批注'),selector:'#pdf-open-annotations'},
    {label:t('译全文'),selector:'#translate-document'},
    {label:t('检查术语'),selector:'#pdf-document-terms'},
    {label:t('校订历史'),selector:'#pdf-document-history'},
    {label:t('搜索译文'),selector:'#pdf-library-search'},
    {label:t('返回原页'),selector:'#pdf-document-translation-close'},
  ]);


type PdfJsModule = typeof import('pdfjs-dist');
type PdfViewerModule = typeof import('pdfjs-dist/web/pdf_viewer.mjs');

interface PdfRuntime {
  getDocument: PdfJsModule['getDocument'];
  OPS: PdfJsModule['OPS'];
  AnnotationType: PdfJsModule['AnnotationType'];
  TextLayerBuilder: PdfViewerModule['TextLayerBuilder'];
}

let pdfRuntime: PdfRuntime | undefined;
let pdfRuntimePromise: Promise<PdfRuntime> | undefined;

function loadPdfRuntime(): Promise<PdfRuntime> {
  if (pdfRuntime) return Promise.resolve(pdfRuntime);
  if (!pdfRuntimePromise) {
    pdfRuntimePromise = import('pdfjs-dist').then(async (pdfjs) => {
      // The viewer module reads PDF.js from its global compatibility hook
      // while it initializes, so the core module must finish first.
      const pdfViewer = await import('pdfjs-dist/web/pdf_viewer.mjs');
      pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
      pdfRuntime = {
        getDocument: pdfjs.getDocument,
        OPS: pdfjs.OPS,
        AnnotationType: pdfjs.AnnotationType,
        TextLayerBuilder: pdfViewer.TextLayerBuilder,
      };
      return pdfRuntime;
    }).catch((error: unknown) => {
      pdfRuntimePromise = undefined;
      throw error;
    });
  }
  return pdfRuntimePromise;
}

function element<T extends HTMLElement>(id: string): T {
  const value = document.getElementById(id);
  if (!value) throw new Error(`Missing PDF viewer element #${id}`);
  return value as T;
}

const fileInput = element<HTMLInputElement>('file-input');
let loadedPassageExplanation: typeof import('../../ui/passage-explanation') | undefined;
let loadedShortcutsHelp: ReturnType<typeof import('./pdf-shortcuts-help').bindPdfShortcutsHelp> | undefined;
const toolbar = element<HTMLElement>('pdf-toolbar');
const readerMenu = element<HTMLDetailsElement>('pdf-reader-menu');
// Reuse the same controls and listeners at both widths; never duplicate IDs or state.
const zoomControls = toolbar.querySelector<HTMLElement>('.zoom-controls')!;
const toolbarZoom = element<HTMLElement>('pdf-toolbar-zoom');
const menuViewTools = element<HTMLElement>('pdf-reader-view-tools');
const compactToolbar = matchMedia('(max-width: 720px)');
const placeZoomControls = () => {
  const focused = document.activeElement instanceof HTMLElement && zoomControls.contains(document.activeElement)
    ? document.activeElement : undefined;
  if (compactToolbar.matches) menuViewTools.insertBefore(zoomControls, element('fit-page'));
  else toolbarZoom.append(zoomControls);
  if (focused) {
    if (compactToolbar.matches && !readerMenu.open) readerMenu.querySelector<HTMLElement>('summary')?.focus({preventScroll:true});
    else focused.focus({preventScroll:true});
  }
};
compactToolbar.addEventListener('change', placeZoomControls);
placeZoomControls();
bindAnchoredMenus('#pdf-reader-menu, #pdf-document-translation-copy-menu', ':scope > div');
readerMenu.addEventListener('click', event => {
  if (!(event.target instanceof Element)) return;
  const button = event.target.closest('button');
  if (button && !button.closest('.zoom-controls, .pdf-palette-swatches, .pdf-font-scale-controls')) readerMenu.open = false;
});
const toolbarObserver = new ResizeObserver(() => {
  document.documentElement.style.setProperty('--pdf-toolbar-height', `${toolbar.getBoundingClientRect().height}px`);
});
toolbarObserver.observe(toolbar);
const chooseFile = element<HTMLButtonElement>('choose-file');
const emptyOpen = element<HTMLButtonElement>('empty-open');
const documentName = element<HTMLElement>('document-name');
const pageJump = element<HTMLElement>('page-jump');
const pageNumberInput = element<HTMLInputElement>('page-number');
let pageJumpCommittedByEnter: string | undefined;
const pageCount = element<HTMLOutputElement>('page-count');
const openOutline = element<HTMLButtonElement>('open-outline');
const outlinePanel = element<HTMLElement>('pdf-outline');
const outlineStatus = element<HTMLElement>('pdf-outline-status');
const outlineTree = element<HTMLElement>('pdf-outline-tree');
const outlineClose = element<HTMLButtonElement>('pdf-outline-close');
const outlineTab = element<HTMLButtonElement>('pdf-navigation-outline-tab');
const bookmarksTab = element<HTMLButtonElement>('pdf-navigation-bookmarks-tab');
const thumbnailsTab = element<HTMLButtonElement>('pdf-navigation-thumbnails-tab');
const thumbnailsPanel = element<HTMLElement>('pdf-thumbnails');
const thumbnails = bindPdfThumbnails(thumbnailsPanel, pageNumber => {
  const epoch = documentEpoch;
  // Fitting a differently sized destination can scroll before the jump itself.
  pushPdfLinkHistory(visiblePageAnchor());
  if (!documentTranslationPanel.hidden && pdfDocumentTranslationViewMode === 'reading') setPdfDocumentTranslationViewMode('compare');
  void (async () => {
    if (fitWidthActive || fitPageActive) await fitDocumentToAvailableWidth({pageNumber,ratio:0});
    if (epoch !== documentEpoch) return;
    jumpToPdfLinkDestination({pageNumber,ratio:0,destinationLabel:msg`第 ${pageNumber} 页`},false);
  })();
});
const bookmarksPanel = element<HTMLElement>('pdf-bookmarks');
const bookmarkAdd = element<HTMLButtonElement>('pdf-bookmark-add');
const bookmarkStatus = element<HTMLElement>('pdf-bookmark-status');
const bookmarkList = element<HTMLElement>('pdf-bookmark-list');
const bookmarkEmpty = element<HTMLElement>('pdf-bookmark-empty');
const openSearch = element<HTMLButtonElement>('open-search');
const translateDocument = element<HTMLButtonElement>('translate-document');
const documentTranslationPanel = element<HTMLElement>('pdf-document-translation');
const documentTranslationStatus = element<HTMLElement>('pdf-document-translation-status');
const pdfCorrectionFollowup=document.createElement('div');pdfCorrectionFollowup.id='pdf-correction-followup';pdfCorrectionFollowup.className='pdf-correction-followup';pdfCorrectionFollowup.hidden=true;documentTranslationStatus.after(pdfCorrectionFollowup);
function showPdfCorrectionFollowup(message:string,action:()=>void,label=t('检查相关用法')):void{const text=document.createElement('span'),button=document.createElement('button'),dismiss=document.createElement('button');text.textContent=message;button.type=dismiss.type='button';button.textContent=label;button.addEventListener('click',action);dismiss.textContent=t('忽略');dismiss.addEventListener('click',()=>{pdfCorrectionFollowup.hidden=true});pdfCorrectionFollowup.replaceChildren(text,button,dismiss);pdfCorrectionFollowup.hidden=false}
const pdfRepairStorageCheck=document.createElement('button');pdfRepairStorageCheck.type='button';pdfRepairStorageCheck.className='pdf-repair-storage-check';pdfRepairStorageCheck.textContent=t('核对保存状态');pdfRepairStorageCheck.hidden=true;documentTranslationStatus.after(pdfRepairStorageCheck);
const pdfRepairVersions=document.createElement('details');pdfRepairVersions.className='pdf-repair-versions';pdfRepairVersions.hidden=true;pdfRepairStorageCheck.after(pdfRepairVersions);
const pdfRepairBackup=document.createElement('button');pdfRepairBackup.type='button';pdfRepairBackup.className='pdf-repair-backup';pdfRepairBackup.textContent=t('查看备份与恢复');pdfRepairBackup.title=t('在新标签打开备份与恢复，返回本页后重新核对。');pdfRepairBackup.hidden=true;pdfRepairVersions.after(pdfRepairBackup);pdfRepairBackup.addEventListener('click',()=>{void browser.tabs.create({url:browser.runtime.getURL('/options.html#storage')})});
const pdfRepairBackupNote=document.createElement('small');pdfRepairBackupNote.className='pdf-repair-backup-note';pdfRepairBackupNote.textContent=t('普通备份包含本机保留版本，不含当前会话版本。');pdfRepairBackupNote.hidden=true;pdfRepairBackup.after(pdfRepairBackupNote);
const pdfRepairArchiveView=document.createElement('button');pdfRepairArchiveView.type='button';pdfRepairArchiveView.className='pdf-repair-backup';pdfRepairArchiveView.textContent=t('查看保留的分歧版本');pdfRepairArchiveView.hidden=true;pdfRepairBackupNote.after(pdfRepairArchiveView);
const pdfArchiveCapacityNote=document.createElement('small');pdfArchiveCapacityNote.className='pdf-repair-backup-note';pdfArchiveCapacityNote.setAttribute('role','status');pdfArchiveCapacityNote.hidden=true;pdfRepairArchiveView.after(pdfArchiveCapacityNote);
const pdfArchiveCapacityBackup=document.createElement('button');pdfArchiveCapacityBackup.type='button';pdfArchiveCapacityBackup.className='pdf-repair-backup';pdfArchiveCapacityBackup.textContent=t('查看备份与恢复');pdfArchiveCapacityBackup.hidden=true;pdfArchiveCapacityNote.after(pdfArchiveCapacityBackup);
function openPdfBackupInNewTab():void{void browser.tabs.create({url:browser.runtime.getURL('/options.html#storage')})}
pdfArchiveCapacityBackup.addEventListener('click',openPdfBackupInNewTab);
const documentTranslationName = element<HTMLElement>('pdf-document-translation-document-name');
const documentTranslationClose = element<HTMLButtonElement>('pdf-document-translation-close');
const documentTranslationProgress = element<HTMLElement>('pdf-document-translation-progress');
const documentTranslationPrimary = element<HTMLButtonElement>('pdf-document-translation-primary');
const documentTranslationStop = element<HTMLButtonElement>('pdf-document-translation-stop');
const documentTranslationClear = element<HTMLButtonElement>('pdf-document-translation-clear');
const documentTranslationCopyMenu = element<HTMLDetailsElement>(
  'pdf-document-translation-copy-menu',
);
const documentTranslationExportActions = element<HTMLElement>('pdf-document-translation-export-actions');
const documentTranslationExportOpen = document.getElementById('pdf-document-translation-export-open') as HTMLButtonElement | null;
const pdfExportDialog = document.getElementById('pdf-export-dialog') as HTMLDialogElement | null;
const pdfExportDialogClose = document.getElementById('pdf-export-dialog-close') as HTMLButtonElement | null;
const pdfDocumentSyncScroll = document.getElementById('pdf-document-sync-scroll') as HTMLButtonElement | null;
const pdfFocusReadingButton = document.getElementById('pdf-focus-reading-toggle') as HTMLButtonElement | null;
const pdfFontSmallerButton = document.getElementById('pdf-font-smaller') as HTMLButtonElement | null;
const pdfFontLargerButton = document.getElementById('pdf-font-larger') as HTMLButtonElement | null;
const pdfFontScaleValue = document.getElementById('pdf-font-scale-value') as HTMLOutputElement | null;
const pdfReaderStore = createSurfaceStore({
  canonical: {
    focusReading: (() => {
      try { return localStorage.getItem('piPdfFocusReading') === '1'; } catch { return false; }
    })(),
    translationFontScale: (() => {
      try {
        const parsed = Number(localStorage.getItem('piPdfTranslationFontScale'));
        return Number.isFinite(parsed) && parsed >= 0.85 && parsed <= 1.35 ? parsed : 1;
      } catch { return 1; }
    })(),
  },
  operational: {
    activePortalCount: 0,
  },
});
function applyPdfFocusReadingUi(): void {
  const { focusReading, translationFontScale } = pdfReaderStore.getCanonical();
  const pagesEl = document.getElementById('pdf-document-translation-pages');
  if (pagesEl) {
    pagesEl.dataset.focusReading = focusReading ? 'true' : 'false';
    pagesEl.style.setProperty('--pdf-translation-font-scale', String(translationFontScale));
  }
  pdfFocusReadingButton?.setAttribute('aria-pressed', String(focusReading));
  if (pdfFontScaleValue) pdfFontScaleValue.textContent = `${Math.round(translationFontScale * 100)}%`;
  if (pdfFontSmallerButton) pdfFontSmallerButton.disabled = translationFontScale <= 0.85;
  if (pdfFontLargerButton) pdfFontLargerButton.disabled = translationFontScale >= 1.35;
}
pdfReaderStore.select(
  (s) => s.canonical.focusReading,
  (enabled) => {
    applyPdfFocusReadingUi();
    try { localStorage.setItem('piPdfFocusReading', enabled ? '1' : '0'); } catch { /* ignore */ }
  },
);
pdfReaderStore.select(
  (s) => s.canonical.translationFontScale,
  (scale) => {
    applyPdfFocusReadingUi();
    try { localStorage.setItem('piPdfTranslationFontScale', String(scale)); } catch { /* ignore */ }
  },
);
function adjustPdfTranslationFontScale(delta: number): void {
  pdfReaderStore.setCanonical((c) => {
    const next = delta === 0 ? 1 : clamp(Number((c.translationFontScale + delta).toFixed(2)), 0.85, 1.35);
    return next === c.translationFontScale ? c : { ...c, translationFontScale: next };
  });
}
pdfFontSmallerButton?.addEventListener('click', (e) => { e.stopPropagation(); adjustPdfTranslationFontScale(-0.05); });
pdfFontLargerButton?.addEventListener('click', (e) => { e.stopPropagation(); adjustPdfTranslationFontScale(0.05); });
function togglePdfFocusReading(): void {
  pdfReaderStore.setCanonical((c) => ({ ...c, focusReading: !c.focusReading }));
  const enabled = pdfReaderStore.getCanonical().focusReading;
  showNotice(enabled ? t('已开启聚光灯专注模式（按 F 切换）') : t('已关闭聚光灯专注模式'), { transient: true });
}
pdfFocusReadingButton?.addEventListener('click', togglePdfFocusReading);
applyPdfFocusReadingUi();
const pdfReadingProgressBar = document.getElementById('pdf-reading-progress');
const pdfPageMinimap = createPdfPageMinimap({
  container: document.getElementById('pdf-page-minimap'),
  onJump: (pageNumber) => {
    jumpToPdfLinkDestination({ pageNumber, ratio: 0, destinationLabel: msg`第 ${pageNumber} 页` }, true, false);
  },
});
const pdfReadingTimeHint = document.getElementById('pdf-reading-time-hint');
const expandedInlineSourceBlocks = new Set<string>();
let getPdfAnnotatedPages: (() => Set<number>) | undefined;
function refreshPdfPageMinimap(currentPage?: number): void {
  const total = pdfDocument?.numPages ?? 0;
  const page = currentPage ?? visiblePageAnchor(false).pageNumber;
  if (pdfReadingTimeHint) {
    const estimate = estimatePdfReadingTime({
      blocks: pdfDocumentTranslationBlocksState,
      currentPage: page,
    });
    const label = formatReadingTimeHint(estimate, page);
    pdfReadingTimeHint.textContent = label;
    pdfReadingTimeHint.hidden = !label;
  }
  if (!total) {
    pdfPageMinimap.clear();
    return;
  }
  pdfPageMinimap.update({
    pageCount: total,
    currentPage: page,
    blocks: pdfDocumentTranslationBlocksState,
    annotatedPages: getPdfAnnotatedPages?.(),
  });
}
function updatePdfReadingProgress(anchor?: { pageNumber: number; ratio: number }): void {
  if (!pdfReadingProgressBar) return;
  const total = pdfDocument?.numPages ?? 0;
  if (!total) {
    pdfReadingProgressBar.style.setProperty('--pdf-read-progress', '0%');
    pdfPageMinimap.clear();
    return;
  }
  const current = anchor ?? visiblePageAnchor(false);
  const progress = clamp(((current.pageNumber - 1 + clamp(current.ratio, 0, 1)) / total) * 100, 0, 100);
  pdfReadingProgressBar.style.setProperty('--pdf-read-progress', `${progress.toFixed(1)}%`);
  refreshPdfPageMinimap(current.pageNumber);
}
const documentTranslationShowSettings = element<HTMLButtonElement>('pdf-document-translation-show-settings');
const documentTranslationSettingsSeparator = element<HTMLElement>('pdf-document-translation-settings-separator');
const documentTranslationRestartSeparator = element<HTMLElement>('pdf-document-translation-restart-separator');
const documentTranslationCopyTranslation = element<HTMLButtonElement>(
  'pdf-document-translation-copy-translation',
);
const documentTranslationCopyBilingual = element<HTMLButtonElement>(
  'pdf-document-translation-copy-bilingual',
);
const documentTranslationDownloadArchive = element<HTMLButtonElement>('pdf-document-translation-download-archive');
const documentTranslationDownloadTranslation = element<HTMLButtonElement>(
  'pdf-document-translation-download-translation',
);
const documentTranslationDownloadBilingual = element<HTMLButtonElement>(
  'pdf-document-translation-download-bilingual',
);
const documentTranslationDownloadHtml = element<HTMLButtonElement>(
  'pdf-document-translation-download-html',
);
const documentTranslationPrintLayout = element<HTMLButtonElement>(
  'pdf-document-translation-print-layout',
);
const documentTranslationDownloadJson = element<HTMLButtonElement>(
  'pdf-document-translation-download-json',
);
const documentTranslationImportJson = document.getElementById(
  'pdf-document-translation-import-json',
) as HTMLButtonElement | null;
const documentTranslationCopyFeedback = element<HTMLElement>(
  'pdf-document-translation-copy-feedback',
);
const documentTranslationRetention = element<HTMLElement>(
  'pdf-document-translation-retention',
);
const documentTranslationRetentionStatus = element<HTMLElement>(
  'pdf-document-translation-retention-status',
);
const documentTranslationRetentionManage = element<HTMLButtonElement>(
  'pdf-document-translation-retention-manage',
);
const documentTranslationRetentionToggle = element<HTMLInputElement>(
  'pdf-document-translation-retention-toggle',
);
const documentTranslationTargetLanguage = element<HTMLSelectElement>('pdf-document-target-language');
const documentTranslationRange = element<HTMLSelectElement>('pdf-document-translation-range');
const documentTranslationRangeCurrent = element<HTMLOptionElement>(
  'pdf-document-translation-range-current',
);
const documentTranslationCustomRange = element<HTMLFormElement>(
  'pdf-document-translation-custom-range',
);
const documentTranslationCustomPages = element<HTMLInputElement>(
  'pdf-document-translation-custom-pages',
);
const documentTranslationSkipReferences = element<HTMLInputElement>(
  'pdf-document-translation-skip-references',
);
const documentTranslationSkipAppendix = element<HTMLInputElement>(
  'pdf-document-translation-skip-appendix',
);
const documentTranslationRangeFeedback = element<HTMLElement>(
  'pdf-document-translation-range-feedback',
);
const documentTranslationMultimodal = element<HTMLElement>(
  'pdf-document-translation-multimodal',
);
const documentTranslationMultimodalToggle = element<HTMLInputElement>(
  'pdf-document-translation-multimodal-toggle',
);
const documentTranslationStrategy = element<HTMLSelectElement>('pdf-document-translation-strategy');
const documentTranslationMultimodalStatus = element<HTMLElement>(
  'pdf-document-translation-multimodal-status',
);
const documentTranslationOcr = element<HTMLElement>('pdf-document-translation-ocr');
const documentTranslationOcrStatus = element<HTMLElement>(
  'pdf-document-translation-ocr-status',
);
const documentTranslationOcrAction = element<HTMLButtonElement>(
  'pdf-document-translation-ocr-action',
);
const documentTranslationNote = element<HTMLElement>('pdf-document-translation-note');
const documentTranslationProcessingDetails = element<HTMLElement>('pdf-document-processing-details');
const documentReview = element<HTMLDetailsElement>('pdf-document-review');
const documentReviewSummary = element<HTMLElement>('pdf-document-review-summary');
const documentReviewFilter = element<HTMLSelectElement>('pdf-document-review-filter');
const documentReviewList = element<HTMLElement>('pdf-document-review-list');
const reviewPages = element<HTMLElement>('pdf-review-pages');
const reviewPageLabel = element<HTMLElement>('pdf-review-page');
const reviewPrev = element<HTMLButtonElement>('pdf-review-prev');
const reviewNext = element<HTMLButtonElement>('pdf-review-next');
const reviewJump = element<HTMLButtonElement>('pdf-review-jump');
let reviewPage = 0, reviewSelection = '';
const documentTrial = element<HTMLDetailsElement>('pdf-document-trial');
const documentTrialBlock = element<HTMLSelectElement>('pdf-document-trial-block');
const documentTrialStart = element<HTMLButtonElement>('pdf-document-trial-start');
const documentTrialNote = element<HTMLElement>('pdf-document-trial-note');
const documentRequestLimit = element<HTMLInputElement>('pdf-document-request-limit');
const documentRequestUsage = element<HTMLOutputElement>('pdf-document-request-usage');
const documentCostEstimate = element<HTMLOutputElement>('pdf-document-cost-estimate');
const documentTranslationSettings = element<HTMLDetailsElement>(
  'pdf-document-translation-settings',
);
const documentTranslationSettingsSummary = element<HTMLElement>(
  'pdf-document-translation-settings-summary',
);
const documentTranslationReader = element<HTMLElement>('pdf-document-translation-reader');
const documentTranslationViewReading = element<HTMLButtonElement>(
  'pdf-document-translation-view-reading',
);
const documentTranslationViewCompare = element<HTMLButtonElement>(
  'pdf-document-translation-view-compare',
);
const documentTranslationPagePrevious = element<HTMLButtonElement>(
  'pdf-document-translation-page-previous',
);
const documentTranslationPageStatus = element<HTMLOutputElement>(
  'pdf-document-translation-page-status',
);
const documentTranslationPageNext = element<HTMLButtonElement>(
  'pdf-document-translation-page-next',
);
const documentTranslationPageEmpty = element<HTMLElement>(
  'pdf-document-translation-page-empty',
);
const documentTranslationPages = element<HTMLElement>('pdf-document-translation-pages');
const searchPanel = element<HTMLElement>('pdf-search');
const searchQuery = element<HTMLInputElement>('pdf-search-query');
const searchScope = element<HTMLSelectElement>('pdf-search-scope');
const searchStatus = element<HTMLOutputElement>('pdf-search-status');
const searchPrevious = element<HTMLButtonElement>('pdf-search-previous');
const searchNext = element<HTMLButtonElement>('pdf-search-next');
const searchResultsToggle = element<HTMLButtonElement>('pdf-search-results-toggle');
const searchResults = element<HTMLElement>('pdf-search-results');
const searchClose = element<HTMLButtonElement>('pdf-search-close');
const recognizePage = element<HTMLButtonElement>('recognize-page');
const regionTranslate = element<HTMLButtonElement>('region-translate');
const regionQueueButton = element<HTMLButtonElement>('region-queue');
const regionQueueCount = element<HTMLElement>('region-queue-count');
const regionQueuePanel = element<HTMLElement>('region-queue-panel');
const regionQueueList = element<HTMLElement>('region-queue-list');
const zoomOut = element<HTMLButtonElement>('zoom-out');
const zoomIn = element<HTMLButtonElement>('zoom-in');
const zoomValue = element<HTMLOutputElement>('zoom-value');
const fitWidth = element<HTMLButtonElement>('fit-width');
const fitPage = element<HTMLButtonElement>('fit-page');
const rotatePage = element<HTMLButtonElement>('rotate-page');
const readerFullscreen = element<HTMLButtonElement>('reader-fullscreen');
const pdfNightPageFilter = element<HTMLButtonElement>('pdf-night-page-filter');
const openSettings = element<HTMLButtonElement>('open-settings');
const stage = element<HTMLElement>('document-stage');
const emptyState = element<HTMLElement>('empty-state');
const loading = element<HTMLElement>('loading');
const loadingText = element<HTMLElement>('loading-text');
const notice = element<HTMLElement>('notice');
const pdfLinkReturn = element<HTMLButtonElement>('pdf-link-return');
const pdfToolbarBrand = toolbar.querySelector<HTMLElement>('.brand')!;
const translationTitle = documentTranslationPanel.querySelector<HTMLElement>('.pdf-document-translation-title')!;
const viewer = element<HTMLElement>('pdf-viewer');
const dropOverlay = element<HTMLElement>('pdf-drop-overlay');
const dropTitle = element<HTMLElement>('pdf-drop-title');
const dropDescription = element<HTMLElement>('pdf-drop-description');

const ZOOM_LEVELS = [0.5, 0.67, 0.8, 1, 1.25, 1.5, 1.75, 2, 2.5, 3] as const;
const RETAINED_PAGE_RADIUS = 2;
const MAX_PAGE_CANVAS_PIXELS = 12_000_000;
let zoomLevel = 1.25;
let pdfDocument: PDFDocumentProxy | undefined;
let currentPdfCitation: CitationMetadata = {};
let currentPdfBackgroundData: Uint8Array | undefined;
let currentSourceUrl = location.href;
let nativePdfSource: string | undefined;

async function openInNativePdfReader(source = nativePdfSource): Promise<void> {
  if (!source) return;
  const url = parsePdfSourceUrl(source);
  if (!url) return;
  if (pdfDocument && source === currentSourceUrl) {
    const hash = new URLSearchParams(url.hash.slice(1));
    hash.set('page', String(visiblePageAnchor().pageNumber));
    url.hash = hash.toString();
  }
  const result = await browser.runtime.sendMessage({ type: 'PI_PDF_READER_NATIVE', url: url.href });
  if (!result?.ok) showNotice(t(result?.error ?? '未能打开浏览器阅读器。'), { tone: 'error' });
}
const nativePdfButton = element<HTMLButtonElement>('pdf-open-native');
readerMenu.addEventListener('toggle', () => { nativePdfButton.hidden = !nativePdfSource; });
nativePdfButton.addEventListener('click', () => {
  readerMenu.open = false;
  void openInNativePdfReader().catch(() => showNotice(t('未能打开浏览器阅读器。'), { tone: 'error' }));
});
let currentSourceLabel: string | undefined;
let renderGeneration = 0;
let documentEpoch = 0;
let currentDocumentSessionId = crypto.randomUUID();
let openOperationId = 0;
let openAbortController: AbortController | undefined;
let openLoadingTask: PDFDocumentLoadingTask | undefined;
let pageObserver: IntersectionObserver | undefined;
const activeRenderTasks = new Map<HTMLElement, RenderTask>();
const activeTextLayerBuilders = new Map<HTMLElement, PdfTextLayerBuilder>();
const temporaryOcrPages = new Map<number, CoordinateOcrPage>();
const pageRenderRevisions = new WeakMap<HTMLElement, number>();
const invalidationCallbacks: Array<() => void> = [];
type RegionSelectionMode = 'off' | 'single' | 'continuous';

let regionMode: RegionSelectionMode = 'off';
let pdfKeyboardShortcutsEnabled = true;
let pdfRegionShortcutKey = DEFAULT_PDF_REGION_SHORTCUT_KEY;
let scanHintShownForDocument = false;
let activePageRecognitionRequestId: string | undefined;
let noticeRevision = 0;
let noticeTimer: ReturnType<typeof setTimeout> | undefined;
let retentionFrame: number | undefined;
let fitWidthActive = false;
let fitPageActive = false;
let viewRotation: PdfViewRotation = 0;
let fitWidthTimer: ReturnType<typeof setTimeout> | undefined;
let fitWidthTask: Promise<void> | undefined;
let readingCoversOriginal = false;
let wheelZoomTimer: ReturnType<typeof setTimeout> | undefined;
let wheelZoomAccumulatedDelta = 0;
let wheelZoomAnchor: PageAnchor | undefined;
let textSelectionSnapFrame: number | undefined;
let continuousSidebarActive = false;
let readingStateSaveTimer: ReturnType<typeof setTimeout> | undefined;
let lastReadingActivityAt: number | undefined;
let currentReadingIdentity: string | undefined;
let restoringReadingState = false;
let fileDragDepth = 0;
let libraryRestoreId: string | undefined = new URLSearchParams(location.search).get('restore') ?? undefined;
type CachedReadingContext=({kind:'pdf';record:Awaited<ReturnType<typeof retainedPdfRecordsForBackup>>[number]}|{kind:'web';record:Awaited<ReturnType<typeof retainedWebRecordsForBackup>>[number]})&{id:string;name:string};
let cachedReadingContext:CachedReadingContext|undefined;
let libraryRestoreDocumentKey: string | undefined;
let currentPdfContentFingerprint: string | undefined;
let readingHintTarget:NoteSummaryTarget|undefined;
let readingHintResumePage:number|undefined;
let activeParagraphEdit:{block:PdfDocumentTranslationRuntimeBlock;stamp:string;documentSessionId:string}|undefined;
let lastParagraphCorrection:{block:PdfDocumentTranslationRuntimeBlock;stamp:string;before:PdfCorrectionValue;confirmation?:string;documentSessionId:string}|undefined;
let pdfOutlineEntries: PdfOutlineEntry[] = [];
let pdfOutlineEntryMap = new Map<string, PdfOutlineEntry>();
let pdfOutlineExpandedIds = new Set<string>();
let currentPdfOutlineEntryId: string | undefined;
let outlineReturnFocus: HTMLElement | undefined;
type PdfNavigationView = 'outline' | 'bookmarks' | 'thumbnails';
let activePdfNavigationView: PdfNavigationView = 'bookmarks';
let pdfReadingBookmarks: PdfReadingBookmark[] = [];
let editingPdfBookmarkId: string | undefined;
let bookmarkSaveRevision = 0;
let bookmarkSaveQueue: Promise<void> = Promise.resolve();

type PdfDocumentTranslationPhase =
  | 'idle'
  | 'preparing'
  | 'ready'
  | 'running'
  | 'paused'
  | 'stopped'
  | 'complete'
  | 'error';

interface PdfDocumentTranslationRuntimeBlock extends PdfDocumentTranslationBlock {
  savedHeadingLevel?:1|2|3;
  omitReadingMetadata?:true;
  manualCorrection?:true;
  retranslation?:true;
  revisions?:PdfParagraphRevision[];
  sessionSignature: string;
  section: PdfDocumentTranslationSection;
  included: boolean;
  status: 'idle' | 'translating' | 'done' | 'error';
  translatedText?: string;
  errorMessage?: string;
  singleRetry?: boolean;
  visualFallbackMessage?: string;
  formulaReviewMessage?: string;
  formulaReviewDraft?: true;
  formulaDocument?: FormulaDocument;
  reviewConfirmation?: string;
  visualProcessed?: boolean;
  referencePreserved?: boolean;
}

let pdfDocumentTranslationPhase: PdfDocumentTranslationPhase = 'idle';
let pdfRepairStorageUncertain = false;
let pdfRepairComparisonEpoch=0;
let pdfRepairContinuationActive = false;
const pdfUncertainRepairDocuments=new Map<string,string>();
let pdfGuardObservation=0;
let pdfRequestUsage: PdfRequestUsage = emptyPdfRequestUsage();
let pdfTrialRunning = false;
let pdfDocumentTranslationBlocksState: PdfDocumentTranslationRuntimeBlock[] = [];
let pdfDocumentTranslationArchivedBlocks: PdfDocumentTranslationSessionBlock[] = [];
let pdfDocumentTranslationPageInputs: PdfDocumentTranslationPageInput[] = [];
const stagedPdfReplacements=new WeakMap<PdfDocumentTranslationRuntimeBlock,PdfParagraphHistory>();
const pendingFormulaRepairs=new WeakMap<PdfDocumentTranslationRuntimeBlock,{document:FormulaDocument;stamp:string}>();
const pendingValidatedRepairs=new WeakMap<PdfDocumentTranslationRuntimeBlock,{replacement:PdfDocumentTranslationSessionBlock;snapshot:PdfRepairStorageSnapshot;stamp:string}>();
let pdfDocumentTranslationUnreadablePages = 0;
let pdfDocumentTranslationUnreadablePageNumbers: number[] = [];
let pdfDocumentTranslationMultiColumnPages = 0;
let pdfDocumentTranslationRemovedMarginLines = 0;
let pdfDocumentTranslationRequestId: string | undefined;
let pdfDocumentTranslationTask: Promise<void> | undefined;
let pdfDocumentBackgroundJobId: string | undefined;
let pdfDocumentBackgroundSnapshotRevision = 0;
let pdfDocumentTranslationRevision = 0;
let pdfDocumentTranslationMessage: string | undefined;
let pdfDocumentTranslationOcrRunning = false;
let pdfDocumentTranslationOcrProgress = { completed: 0, total: 0 };
let pdfDocumentTranslationOcrMessage: string | undefined;
let pdfDocumentTranslationOcrError = false;
let pdfDocumentTranslationOcrRevision = 0;
let pdfDocumentTranslationOcrRequestId: string | undefined;
let pdfDocumentTranslationCopyPending = false;
let pdfDocumentTranslationCopyFeedbackTimer: number | undefined;
let pdfDocumentTranslationRetainedLocally = false;
let pdfDocumentTranslationSessionWriteDirty = false;
let pdfDocumentTranslationRetentionWriteDirty = false;
let pdfDocumentTranslationRetentionPending = false;
let pdfDocumentTranslationRetentionMessage: string | undefined;
let pdfDocumentTranslationRetentionError = false;
let pdfDocumentTranslationSavesInFlight = 0;
type PdfDocumentTranslationRangeMode = 'all' | 'current' | 'custom';
type PdfDocumentTranslationViewMode = 'reading' | 'compare';
let pdfDocumentTranslationRangeMode: PdfDocumentTranslationRangeMode = 'all';
let pdfDocumentTranslationRangePages: number[] = [];
let pdfDocumentTranslationRangeSummary = '';
let pdfDocumentTranslationRangeError: string | undefined;
let pdfDocumentTranslationSkipReferencesEnabled = false;
let pdfDocumentTranslationSkipAppendixEnabled = false;
let pdfDocumentTranslationViewMode: PdfDocumentTranslationViewMode = 'compare';
let pdfDocumentTranslationDisplayedPage = 0;
let pdfDocumentTranslationReadingScrollTop = 0;
let pdfTranslationReadingAnchor: PdfTranslationReadingAnchor | undefined;
let pdfDocumentTranslationMultimodalEnabled = true;
let pdfSmartHybrid = false;
let pdfDocumentTranslationMultimodalAuthorized = false;
interface PdfDocumentTranslationSessionContext {
  descriptor: PdfDocumentTranslationSessionDescriptor;
  behaviorKey: string;
}
let pdfDocumentTranslationSessionContext: PdfDocumentTranslationSessionContext | undefined;
// The reader follows the global default until the user selects a language for this document.
let pdfDefaultTargetLanguage: PublicSettings['targetLanguage'] = 'zh-CN';
let pdfTargetOverride: PublicSettings['targetLanguage'] | undefined;
let pendingPdfLanguageChange: object | undefined;
let pdfDocumentTranslationSettings: Pick<
  PublicSettings,
  | 'sourceLanguage'
  | 'targetLanguage'
  | 'style'
  | 'contentMode'
  | 'autoRenderLatex'
  | 'activeApiProfileId'
  | 'visionApiProfileId'
  | 'visionModel'
  | 'apiProfiles'
  | 'modelPrices'
  | 'costTextSource'
> = {
  sourceLanguage: 'auto',
  targetLanguage: 'zh-CN',
  style: 'academic',
  contentMode: 'auto',
  autoRenderLatex: true,
  activeApiProfileId: 'default',
  visionApiProfileId: '',
  visionModel: '',
  apiProfiles: [],
};

interface TextSelectionGesture {
  pointerId: number;
  startX: number;
  startY: number;
  precise: boolean;
  pageElement: HTMLElement;
}

let textSelectionGesture: TextSelectionGesture | undefined;

interface CompletedTextSelectionGesture {
  documentEpoch: number;
  pageElement: HTMLElement;
  region: RegionRect;
  selectedText: string;
  capturedAt: number;
  startColumn?: 'left' | 'right';
  crossColumn?: 'constrained' | 'explicit';
  retainedSpanningContent?: boolean;
  tableLike?: boolean;
}

let completedTextSelectionGesture: CompletedTextSelectionGesture | undefined;

interface PdfSidebarLayout {
  expanded: boolean;
  side: 'left' | 'right';
  width: number;
}

let pdfSidebarLayout: PdfSidebarLayout = {
  expanded: false,
  side: 'right',
  width: 390,
};

type RegionInteraction =
  | { kind: 'draw'; pointerId: number; start: Point }
  | { kind: 'move'; pointerId: number; start: Point; initialRegion: RegionRect }
  | {
    kind: 'resize';
    pointerId: number;
    handle: RegionResizeHandle;
    start: Point;
    initialRegion: RegionRect;
  };

interface ActiveRegionSelection {
  documentEpoch: number;
  pageElement: HTMLElement;
  canvas: HTMLCanvasElement;
  region: RegionRect;
  box: HTMLElement;
  confirm?: HTMLElement;
  purpose: 'translate' | 'page-recognition';
  interaction: RegionInteraction | undefined;
}

let activeRegion: ActiveRegionSelection | undefined;
let pendingSourceNavigation: AbortController | undefined;
let sourceRegionHighlights: HTMLElement[] = [];
let sourceRegionHighlightTimer: ReturnType<typeof setTimeout> | undefined;
let sourceRegionHoverPreviews: HTMLElement[] = [];

function clearSourceRegionHoverPreview(): void {
  for (const preview of sourceRegionHoverPreviews) preview.remove();
  sourceRegionHoverPreviews = [];
}

function clearSourceRegionHighlight(): void {
  clearSourceRegionHoverPreview();
  for (const highlight of sourceRegionHighlights) highlight.remove();
  sourceRegionHighlights = [];
  if (sourceRegionHighlightTimer) clearTimeout(sourceRegionHighlightTimer);
  sourceRegionHighlightTimer = undefined;
}

type QueuedRegionTranslationPayload =
  | { kind: 'image'; capture: ImageRegionTranslationCapture }
  | { kind: 'text'; capture: PdfRegionTextTranslationCapture };

interface QueuedRegionTranslation {
  id: string;
  documentEpoch: number;
  pageLabel: string;
  cancelled: boolean;
  enqueuedAt: number;
  payload: QueuedRegionTranslationPayload;
}

const MAX_REGION_TRANSLATION_QUEUE = 3;
const regionTranslationQueue: QueuedRegionTranslation[] = [];
let regionTranslationRunning = false;
let activeRegionTranslation: QueuedRegionTranslation | undefined;

interface PageAnchor {
  pageNumber: number;
  ratio: number;
  rotation?: PdfViewRotation;
  reading?: {mode:PdfDocumentTranslationViewMode;hidden:boolean;top:number;left:number;sourceLeft:number;page:number};
}

const PDF_LINK_HISTORY_LIMIT = 20;
interface TranslationOrigin {
  blockId: string;
  signature: string | undefined;
  citation: number;
  key: string | undefined;
  offset: number;
}
let translationNavigation = 0;
const pdfLinkHistory: (PageAnchor & {
  summaryReturn?: ReadingSummaryReturn | PassageReturn;
  translationOrigin?: TranslationOrigin;
})[] = [];
const readingNavStack = createReadingHistoryStack(30);
const pdfPortal = createPdfPortalController({
  onJump: ({ pageNumber, ratio }) => {
    jumpToPdfLinkDestination({ pageNumber, ratio, destinationLabel: msg`第 ${pageNumber} 页` }, true, false);
  },
});
function pinCurrentPdfPageToPortal(): void {
  const anchor = visiblePageAnchor(false);
  const pageEl = viewer.querySelector<HTMLElement>(`.pdf-page[data-page-number="${anchor.pageNumber}"]`);
  const canvas = pageEl?.querySelector<HTMLCanvasElement>('canvas');
  if (!canvas || !canvas.width || !canvas.height) {
    showNotice(t('当前页尚未渲染完成，请稍后再试。'), { transient: true });
    return;
  }
  try {
    pdfPortal.pin({
      label: msg`第 ${anchor.pageNumber} 页参考视图`,
      pageNumber: anchor.pageNumber,
      ratio: anchor.ratio,
      dataUrl: canvas.toDataURL('image/png'),
    });
  } catch {
    showNotice(t('无法截取当前页画中画。'), { transient: true });
  }
}
const pdfLinkPeek = createPdfLinkPeekController({
  getPdfDocument: () => pdfDocument,
  getDocumentEpoch: () => documentEpoch,
  getViewRotation: () => viewRotation,
  isBusyInteracting: () => regionMode !== 'off' || Boolean(textSelectionGesture || document.querySelector('dialog[open]')),
  onJump: (target, keyboard, origin, focus) => {
    if (documentTranslationPages.contains(origin)) {
      void openTranslatedDestination(target, origin, keyboard, focus);
    } else {
      jumpToPdfLinkDestination(target, true, keyboard);
    }
  },
  onPin: (portal) => pdfPortal.pin(portal),
  scrollContainer: stage,
  translationContainer: documentTranslationPages,
});
const translatedCitations = createPdfTranslationCitations({
  root: documentTranslationPages,
  pdf: () => pdfDocument,
  linkType: () => pdfRuntime?.AnnotationType.LINK,
  rotation: () => viewRotation,
  peek: pdfLinkPeek,
});

interface DocumentOpenOperation {
  id: number;
  epoch: number;
  controller: AbortController;
}

function currentZoom(): number {
  return zoomLevel;
}

type PdfLoadingStage = 'reading-local' | 'reading-online' | 'runtime' | 'parsing' | 'pages';

function setLoading(message: string | undefined, stageName?: PdfLoadingStage): void {
  loading.hidden = !message;
  if (message) {
    loadingText.textContent = message;
    if (stageName) loading.dataset.stage = stageName;
    else loading.removeAttribute('data-stage');
  } else {
    loading.removeAttribute('data-stage');
  }
}

type PdfNoticeTone = 'info' | 'success' | 'warning' | 'error';

function showNotice(
  message: string | undefined,
  options: {
    transient?: boolean;
    tone?: PdfNoticeTone;
    sourceOnly?: boolean;
    action?: { label: string; ariaLabel?: string; onClick: () => void };
  } = {},
): void {
  if (noticeTimer) clearTimeout(noticeTimer);
  noticeTimer = undefined;
  noticeRevision += 1;
  notice.hidden = !message;
  notice.dataset.sourceOnly = String(Boolean(options.sourceOnly));
  notice.replaceChildren();
  if (!message) {
    notice.removeAttribute('data-tone');
    notice.setAttribute('role', 'status');
    notice.setAttribute('aria-live', 'polite');
  } else {
    const tone = options.tone ?? 'info';
    notice.dataset.tone = tone;
    notice.setAttribute('role', tone === 'error' ? 'alert' : 'status');
    notice.setAttribute('aria-live', tone === 'error' ? 'assertive' : 'polite');
    notice.append(document.createTextNode(message));
  }
  if (message && options.action) {
    const action = document.createElement('button');
    action.className = 'notice-action';
    action.type = 'button';
    action.textContent = options.action.label;
    action.setAttribute('aria-label', options.action.ariaLabel ?? options.action.label);
    action.addEventListener('click', () => options.action?.onClick());
    notice.append(action);
  }
  notice.classList.toggle('transient', Boolean(message && options.transient));
  if (!message || !options.transient) return;
  const revision = noticeRevision;
  noticeTimer = setTimeout(() => {
    if (noticeRevision !== revision) return;
    notice.hidden = true;
    notice.textContent = '';
    notice.classList.remove('transient');
    notice.removeAttribute('data-tone');
    notice.setAttribute('role', 'status');
    notice.setAttribute('aria-live', 'polite');
    noticeTimer = undefined;
  }, options.action || options.tone === 'error' ? 8000 : 4500);
}

async function openPdfSettings(focus?:SettingsFocus):Promise<boolean>{
  try{
    const response=await browser.runtime.sendMessage({type:'OPEN_OPTIONS_PAGE',...(focus?{payload:{focus}}:{})} satisfies RuntimeMessage) as RuntimeResponse<{opened:true}>;
    if(response.ok)return true;
  }catch{}
  showNotice(t(browserBrandCopy().openSettingsFromMenuError), {
    tone: 'error',
  });
  return false;
}

function setDocumentControls(enabled: boolean): void {
  element<HTMLButtonElement>('pdf-original-copy').disabled=!enabled;
  toolbar.dataset.loaded = String(enabled);
  element<HTMLElement>('pdf-reader-view-tools').hidden = !enabled;
  element<HTMLElement>('pdf-reader-recognition-tools').hidden = !enabled;
  chooseFile.textContent = enabled ? t('更换 PDF') : t('打开 PDF');
  chooseFile.title = enabled ? t('选择另一份本地 PDF 替换当前文档') : t('选择一份本地 PDF');
  chooseFile.setAttribute(
    'aria-label',
    enabled ? t('更换当前 PDF 文档') : t('打开本地 PDF 文档'),
  );
  zoomOut.disabled = !enabled || currentZoom() <= ZOOM_LEVELS[0] + 0.001;
  zoomIn.disabled = !enabled || currentZoom() >= ZOOM_LEVELS.at(-1)! - 0.001;
  fitWidth.disabled = !enabled;
  fitWidth.setAttribute('aria-pressed',String(fitWidthActive));
  fitPage.disabled = !enabled;
  fitPage.setAttribute('aria-pressed',String(fitPageActive));
  rotatePage.disabled = !enabled;
  readerFullscreen.disabled = !enabled || !document.fullscreenEnabled;
  openOutline.disabled = !enabled;
  openOutline.hidden = !enabled;
  openSearch.disabled = !enabled;
  translateDocument.disabled = !enabled;
  zoomValue.value = `${Math.round(currentZoom() * 100)}%`;
  recognizePage.hidden = !enabled;
  recognizePage.disabled = !enabled;
  regionTranslate.disabled = !enabled;
  updateRegionAction();
}

function resetPdfDocumentTranslationScope(): void {
  pdfDocumentTranslationRangeMode = 'all';
  pdfDocumentTranslationRangePages = [];
  pdfDocumentTranslationRangeSummary = '';
  pdfDocumentTranslationRangeError = undefined;
  pdfDocumentTranslationSkipReferencesEnabled = false;
  pdfDocumentTranslationSkipAppendixEnabled = false;
  documentTranslationRange.value = 'all';
  documentTranslationCustomRange.hidden = true;
  documentTranslationCustomPages.value = '';
  documentTranslationSkipReferences.checked = false;
  documentTranslationSkipAppendix.checked = false;
}

function pdfDocumentTranslationPageInRange(pageNumber: number): boolean {
  return pdfDocumentTranslationRangeMode === 'all' ||
    pdfDocumentTranslationRangePages.includes(pageNumber);
}

function pdfDocumentTranslationUnreadablePagesInScope(): number[] {
  return pdfDocumentTranslationUnreadablePageNumbers.filter(
    (pageNumber) => pdfDocumentTranslationPageInRange(pageNumber),
  );
}

function pdfDocumentTranslationBlockInScope(
  block: PdfDocumentTranslationRuntimeBlock,
): boolean {
  if (!pdfBlockTouchesScope(block, pdfDocumentTranslationPageInRange)) return false;
  if (
    pdfDocumentTranslationSkipReferencesEnabled &&
    block.section === 'references'
  ) return false;
  if (
    pdfDocumentTranslationSkipAppendixEnabled &&
    block.section === 'appendix'
  ) return false;
  return true;
}

function scopedPdfDocumentTranslationBlocks(): PdfDocumentTranslationRuntimeBlock[] {
  return pdfDocumentTranslationBlocksState.filter((block) => block.included);
}

function pdfDocumentTranslationBlockContainsFormula(block: PdfDocumentTranslationBlock): boolean {
  return pdfSmartHybrid ? pdfHybridHasMath(block) : pdfHasDetectedFormula(block);
}

function pdfDocumentTranslationFormulaBlocks(): PdfDocumentTranslationRuntimeBlock[] {
  return pdfDocumentTranslationBlocksState.filter((block) => (
    !block.referencePreserved && pdfDocumentTranslationBlockContainsFormula(block)
  ));
}

function pdfDocumentTranslationFormulaBlocksInScope(): PdfDocumentTranslationRuntimeBlock[] {
  return scopedPdfDocumentTranslationBlocks().filter((block) => (
    !block.referencePreserved && pdfDocumentTranslationBlockContainsFormula(block)
  ));
}

function pdfDocumentTranslationVisualPurpose(
  block: PdfDocumentTranslationRuntimeBlock,
): ImageTranslationPurpose {
  if (pdfSmartHybrid) return pdfHybridPurpose(block);
  if (block.kind === 'figure' || block.kind === 'table') return block.kind;
  return pdfDocumentTranslationBlockContainsFormula(block) ? 'formula' : 'document';
}

function pdfDocumentTranslationVisualObjectsInScope(): PdfDocumentTranslationRuntimeBlock[] {
  return scopedPdfDocumentTranslationBlocks().filter(
    (block) => !block.referencePreserved && (
      block.kind === 'figure' || block.kind === 'table'
    ),
  );
}

function pdfDocumentTranslationUsesUnifiedVision(): boolean {
  return pdfDocumentTranslationMultimodalEnabled && !pdfSmartHybrid &&
    pdfDocumentTranslationBlocksState.some(block => !block.referencePreserved && pdfHasDetectedFormula(block));
}

function pdfDocumentTranslationBlockUsesVision(
  block: PdfDocumentTranslationRuntimeBlock,
): boolean {
  return pdfDocumentTranslationMultimodalAuthorized && pdfTrialUsesVision(block);
}

function pdfDocumentTranslationCounts(): {
  translated: number;
  failed: number;
  total: number;
} {
  const progress = pdfDocumentProgress(pdfDocumentTranslationBlocksState);
  return {
    translated: progress.processed,
    failed: progress.failed,
    total: progress.total,
  };
}

function pdfDocumentTranslationScopeFeedback(): string {
  const scoped = scopedPdfDocumentTranslationBlocks();
  if (!scoped.length) return '';
  const selectedPages = new Set(scoped.flatMap(block => {
    const regions = pdfDocumentTranslationSourceRegions(block);
    return regions.length ? regions.map(region => region.pageNumber) : [block.pageNumber];
  })).size;
  const supplements = pdfSupplementarySourcePages(scoped, pdfDocumentTranslationPageInRange);
  const baseLabel = pdfDocumentTranslationRangeMode === 'all'
    ? t('整篇文档')
    : pdfDocumentTranslationRangeMode === 'current'
      ? msg`第 ${pdfDocumentTranslationRangePages[0] ?? 1} 页`
      : msg`${pdfDocumentTranslationRangeSummary} 页`;
  const skippedReferences = pdfDocumentTranslationSkipReferencesEnabled
    ? pdfDocumentTranslationBlocksState.filter((block) => (
        pdfDocumentTranslationPageInRange(block.pageNumber) && block.section === 'references'
      )).length
    : 0;
  const skippedAppendix = pdfDocumentTranslationSkipAppendixEnabled
    ? pdfDocumentTranslationBlocksState.filter((block) => (
        pdfDocumentTranslationPageInRange(block.pageNumber) && block.section === 'appendix'
      )).length
    : 0;
  const preservedReferences = scoped.filter((block) => block.referencePreserved).length;
  const skipped = [
    skippedReferences ? msg`参考文献 ${skippedReferences} 段` : '',
    skippedAppendix ? msg`附录 ${skippedAppendix} 段` : '',
  ].filter(Boolean);
  return msg`${baseLabel}${supplements.length ? msg` · 已自动补齐第 ${supplements.join('、')} 页续段` : ''} · ${selectedPages} 页 / ${scoped.length} 段${
    skipped.length ? msg` · 已跳过${skipped.join('、')}` : ''
  }${preservedReferences ? msg` · 参考文献 ${preservedReferences} 段保留原文` : ''}`;
}

function currentPdfDocumentTranslationSessionContext(
  previousBehaviorKey = pdfDocumentTranslationSessionContext?.behaviorKey,
): PdfDocumentTranslationSessionContext | undefined {
  if(cachedReadingContext?.kind==='pdf'){
    const {documentKey,targetLanguage,sourceLanguage,style,contentMode,behaviorKey}=cachedReadingContext.record;
    return {descriptor:{documentKey,targetLanguage,sourceLanguage,style,contentMode},behaviorKey};
  }
  const identity = currentReadingIdentity;
  const targetLanguage = pdfDocumentTranslationSettings.targetLanguage;
  if (!identity || !isSupportedTargetLanguage(targetLanguage)) return undefined;
  const activeProfile = pdfDocumentTranslationSettings.apiProfiles.find(
    (profile) => profile.id === pdfDocumentTranslationSettings.activeApiProfileId,
  );
  return {
    descriptor: {
      documentKey: libraryRestoreDocumentKey ?? pdfDocumentTranslationSessionDocumentKey(identity),
      targetLanguage,
      sourceLanguage: pdfDocumentTranslationSettings.sourceLanguage,
      style: pdfDocumentTranslationSettings.style,
      contentMode: pdfDocumentTranslationSettings.contentMode,
    },
    behaviorKey: pdfTranslationProfileKey(
      pdfSmartHybrid ? 'smart-hybrid' : pdfDocumentTranslationUsesUnifiedVision()
        ? 'unified-vision'
        : pdfDocumentTranslationMultimodalEnabled &&
            pdfDocumentTranslationVisualObjectsInScope().length
          ? 'hybrid-vision'
          : 'text',
      { id: pdfDocumentTranslationSettings.activeApiProfileId, model: activeProfile?.model ?? '' },
      { id: pdfDocumentTranslationSettings.visionApiProfileId ?? '', model: pdfDocumentTranslationSettings.visionModel ?? '' },
      DEFAULT_SETTINGS.visionModel, previousBehaviorKey,
    ),
  };
}

function samePdfDocumentTranslationSessionContext(
  left: PdfDocumentTranslationSessionContext | undefined,
  right: PdfDocumentTranslationSessionContext | undefined,
): boolean {
  if (!left || !right) return left === right;
  return left.behaviorKey === right.behaviorKey &&
    JSON.stringify(left.descriptor) === JSON.stringify(right.descriptor);
}

function pdfDocumentTranslationSessionActivity(): PdfDocumentTranslationSessionActivity {
  if (pdfDocumentTranslationPhase === 'complete') return 'complete';
  if (pdfDocumentTranslationPhase === 'stopped') return 'stopped';
  if (pdfDocumentTranslationPhase === 'running') return 'active';
  return 'paused';
}

function pdfDocumentTranslationSessionUpdate(
  context: PdfDocumentTranslationSessionContext,
  blocks: readonly PdfDocumentTranslationRuntimeBlock[],
  replaceBlocks = false,
) {
  const completed = [...new Set([...blocks,...pdfDocumentTranslationBlocksState.filter(block=>block.retranslation)])].flatMap((block) => (
    (block.status === 'done'||block.retranslation) && !block.referencePreserved && block.translatedText?.trim()
      ? [{ signature: block.sessionSignature, translatedText: block.formulaDocument
          ? block.formulaDocument.translationTemplate : block.translatedText.trim(),
          ...(!block.omitReadingMetadata?{pageNumber:block.pageNumber,...(pdfDisplayHeadingLevel(block)?{headingLevel:pdfDisplayHeadingLevel(block)!}:{})}:{}),
          ...(block.paperRole?{paperRole:block.paperRole}:{}),
          ...(block.manualCorrection?{manualCorrection:true as const}:{}),
          ...(block.retranslation?{retranslation:true as const}:{}),
          ...(block.revisions?{revisions:block.revisions}:{}),
          ...(block.reviewConfirmation ? { reviewConfirmation: block.reviewConfirmation } : {}),
          ...(block.formulaReviewMessage ? { formulaReviewMessage: block.formulaReviewMessage } : {}),
          ...(block.formulaReviewDraft ? { formulaReviewDraft: true as const } : {}),
          ...(block.formulaDocument ? { formulaDocument: block.formulaDocument } : {}),
          ...(block.visualFallbackMessage ? { visualFallbackMessage: block.visualFallbackMessage } : {}),
        }]
      : []
  ));
  const documentSignatures = pdfDocumentTranslationBlocksState.map(block => block.sessionSignature);
  const currentSignatures = new Set(documentSignatures);
  const archivedBlocks = pdfDocumentTranslationArchivedBlocks.filter(block => !currentSignatures.has(block.signature));
  return {
    descriptor: context.descriptor,
    documentSignatures,
    scopeSignatures: pdfDocumentTranslationBlocksState.filter(block => block.included).map(block => block.sessionSignature),
    preservedSignatures: pdfDocumentTranslationBlocksState.filter(block => block.referencePreserved && block.status === 'done').map(block => block.sessionSignature),
    ...(archivedBlocks.length ? {archivedBlocks} : {}),
    activity: pdfDocumentTranslationSessionActivity(),
    ...(currentPdfContentFingerprint ? {sourceFingerprint:currentPdfContentFingerprint} : {}),
    plan: {
      mode: pdfDocumentTranslationRangeMode,
      pages: [...pdfDocumentTranslationRangePages],
      skipReferences: pdfDocumentTranslationSkipReferencesEnabled,
      skipAppendix: pdfDocumentTranslationSkipAppendixEnabled,
      multimodal: pdfDocumentTranslationMultimodalEnabled,
      ...(pdfSmartHybrid ? {smartHybrid:true as const} : {}),
      requestLimit: pdfRequestLimit(),
    },
    ...(completed.length ? { blocks: completed } : {}),
    ...(replaceBlocks ? { replaceBlocks: true } : {}),
  };
}

async function persistPdfDocumentTranslationSession(
  blocks: readonly PdfDocumentTranslationRuntimeBlock[] = [],
  replaceBlocks = false,
): Promise<boolean> {
  if(pdfRepairStorageUncertain){pdfDocumentTranslationMessage=t('保存中断，存储状态暂不确定；请核对保存状态，勿重复操作。');syncPdfDocumentTranslationUi();return false}
  if(cachedReadingContext)return persistCachedReading();
  // Missing OCR text is not a replacement for the last nonempty translation.
  if (!pdfDocumentTranslationBlocksState.length && pdfDocumentTranslationArchivedBlocks.length) return false;
  const context = pdfDocumentTranslationSessionContext;
  if (!context) return false;
  const update = pdfDocumentTranslationSessionUpdate(context, blocks, replaceBlocks);
  const sessionNeedsFull = pdfDocumentTranslationSessionWriteDirty;
  const retainedNeedsFull = pdfDocumentTranslationRetentionWriteDirty;
  const retainLocally = pdfDocumentTranslationRetainedLocally;
  const fullUpdate = sessionNeedsFull || retainedNeedsFull
    ? pdfDocumentTranslationSessionUpdate(context, pdfDocumentTranslationBlocksState.filter(block => block.status === 'done'), true)
    : update;
  const current = () => samePdfDocumentTranslationSessionContext(context, pdfDocumentTranslationSessionContext);
  let sessionSaved = false;
  let retainedSaved = false;
  let sessionResult:Awaited<ReturnType<typeof savePdfDocumentTranslationSession>>|undefined;
  if(current()){pdfDocumentTranslationSavesInFlight++;syncPdfDocumentTranslationUi()}
  try {
  try {
    const saved=await savePdfDocumentTranslationSession(sessionNeedsFull ? fullUpdate : update, context.behaviorKey);
    sessionResult=saved;
    if(current())for(const result of saved.blocks){const block=pdfDocumentTranslationBlocksState.find(block=>block.sessionSignature===result.signature);if(block&&result.revisions)block.revisions=result.revisions}
    sessionSaved = true;
    if (current()) pdfDocumentTranslationSessionWriteDirty = false;
  } catch {
    if (current()) pdfDocumentTranslationSessionWriteDirty = true;
    // Session checkpoints are best effort and must never stop translation.
  }
  if (retainLocally) {
    try {
      const pending=retainedNeedsFull ? fullUpdate : update;
      const retainedUpdate=sessionResult&&pending.blocks?{...pending,blocks:pending.blocks.map(block=>{
        const submitted=(sessionNeedsFull?fullUpdate:update).blocks?.find(item=>item.signature===block.signature);
        const stored=sessionResult!.blocks.find(item=>item.signature===block.signature);
        return submitted&&JSON.stringify(submitted)===JSON.stringify(block)&&stored?.revisions?{...block,revisions:stored.revisions}:block;
      })}:pending;
      await saveRetainedPdfDocumentTranslationSession(retainedUpdate, context.behaviorKey);
      retainedSaved = true;
      if (current()) pdfDocumentTranslationRetentionWriteDirty = false;
      if (current() && pdfDocumentTranslationRetentionError) {
        pdfDocumentTranslationRetentionError = false;
        pdfDocumentTranslationRetentionMessage = undefined;
      }
    } catch (error) {
      if (!current()) return sessionSaved;
      pdfDocumentTranslationRetentionWriteDirty = true;
      pdfDocumentTranslationRetentionError = true;
      pdfDocumentTranslationRetentionMessage =
        error instanceof Error ? error.message : t(browserBrandCopy().localRetainFailedSessionSafe);
      syncPdfDocumentTranslationUi();
    }
  }
  for(const block of blocks){
    const before=stagedPdfReplacements.get(block);if(!before)continue;
    if(!sessionSaved&&!retainedSaved&&current()){
      applyPdfParagraphValue(block,before);block.retranslation=true;block.status='error';block.errorMessage=t('新译文尚未保存，继续保留旧稿。请检查存储后重试。');renderPdfDocumentTranslationBlock(block);
    }
    stagedPdfReplacements.delete(block);
  }
  return sessionSaved || retainedSaved;
  } finally {
    if(current()){pdfDocumentTranslationSavesInFlight=Math.max(0,pdfDocumentTranslationSavesInFlight-1);syncPdfDocumentTranslationUi()}
  }
}

function showPdfParagraphSaveScope(): void {
  if (pdfDocumentTranslationRetentionWriteDirty) {
    showNotice(t('修正已保留在当前会话，本机保存暂未成功。'), {tone: 'warning'});
  } else if (pdfDocumentTranslationSessionWriteDirty && pdfDocumentTranslationRetainedLocally) {
    showNotice(t('修正已保留到本机，当前会话写入暂未成功。'), {tone: 'warning'});
  }
}

async function setPdfDocumentTranslationRetention(enabled: boolean): Promise<void> {
  if(pdfRepairStorageUncertain||pdfRepairContinuationActive){syncPdfDocumentTranslationUi();return}
  const context = pdfDocumentTranslationSessionContext;
  if (!context || pdfDocumentTranslationRetentionPending) return;
  pdfDocumentTranslationRetentionPending = true;
  pdfDocumentTranslationRetentionError = false;
  pdfDocumentTranslationRetentionMessage = enabled ? t('正在保存到本机…') : t('正在清除本机保存…');
  pdfDocumentTranslationRetainedLocally = enabled;
  syncPdfDocumentTranslationUi();
  try {
    if (enabled) {
      pdfDocumentTranslationRetainedLocally = true;
      await saveRetainedPdfDocumentTranslationSession(
        pdfDocumentTranslationSessionUpdate(
          context,
          pdfDocumentTranslationBlocksState,
          true,
        ),
        context.behaviorKey,
      );
      pdfDocumentTranslationRetentionMessage =
        t('已保留到本机；再次打开同一 PDF 会自动恢复。');
      const projectId=new URL(location.href).searchParams.get('project');
      if(projectId){try{const name=await addDocumentToProject(retainedDocumentId('pdf',context.descriptor),projectId);pdfDocumentTranslationRetentionMessage=msg`已保留到本机 · 已加入项目 ${name}`}
      catch{pdfDocumentTranslationRetentionMessage=t('已保留到本机，但未加入项目；可在文档库重新选择。')}}
    } else {
      await clearRetainedPdfDocumentTranslationSession(context.descriptor);
      pdfDocumentTranslationRetentionMessage = t('本机保存已清除；当前会话中的译文不受影响。');
    }
  } catch {
    pdfDocumentTranslationRetainedLocally = !enabled;
    pdfDocumentTranslationRetentionError = true;
    pdfDocumentTranslationRetentionMessage = enabled
      ? t('无法保留到本机，请检查扩展存储空间后重试。')
      : t('无法清除本机保存，请稍后重试。');
  } finally {
    pdfDocumentTranslationRetentionPending = false;
    syncPdfDocumentTranslationUi();
  }
}

function rebuildPdfDocumentTranslationResults(): void {
  translatedCitations.reset();
  documentTranslationPages.replaceChildren();
  for (const block of pdfDocumentTranslationBlocksState) {
    if (!block.included || block.status === 'idle') continue;
    renderPdfDocumentTranslationBlock(block);
  }
  syncPdfDocumentTranslationCurrentPage();
}

function applyPdfDocumentTranslationScope(): boolean {
  const included = pdfDocumentTranslationBlocksState.map(
    (block) => pdfDocumentTranslationBlockInScope(block),
  );
  if (pdfDocumentTranslationBlocksState.length && !included.some(Boolean)) {
    pdfDocumentTranslationRangeError = t('这个范围没有可翻译正文，请调整页码或跳过选项。');
    syncPdfDocumentTranslationUi();
    return false;
  }
  const changed = included.some(
    (value, index) => value !== pdfDocumentTranslationBlocksState[index]?.included,
  );
  const previousPhase = pdfDocumentTranslationPhase;
  if (changed && (
    pdfDocumentBackgroundJobId ||
    pdfDocumentTranslationRequestId ||
    pdfDocumentTranslationBlocksState.some((block) => block.status === 'translating')
  )) {
    pdfDocumentTranslationRevision += 1;
    disposePdfDocumentBackgroundJob();
    cancelPdfDocumentTranslationRequest();
    for (const block of pdfDocumentTranslationBlocksState) {
      if (block.status === 'translating') block.status = 'idle';
    }
  }
  pdfDocumentTranslationBlocksState.forEach((block, index) => {
    block.included = included[index] ?? false;
  });
  if (changed) pdfDocumentTranslationMultimodalAuthorized = false;
  pdfDocumentTranslationRangeError = undefined;
  rebuildPdfDocumentTranslationResults();
  if (pdfDocumentTranslationRangeMode !== 'all' && !pdfDocumentTranslationPageInRange(visiblePageAnchor().pageNumber)) {
    const pageNumber = pdfDocumentTranslationRangePages[0];
    if (pageNumber) { scrollToPageAnchor({pageNumber, ratio: 0}); updatePageControl({pageNumber, ratio: 0}); syncPdfDocumentTranslationCurrentPage(pageNumber); }
  }
  if (!pdfDocumentTranslationBlocksState.length) {
    syncPdfDocumentTranslationUi();
    return true;
  }
  const scoped = scopedPdfDocumentTranslationBlocks();
  const allSettled = scoped.every((block) => ['done', 'error'].includes(block.status));
  const translated = scoped.some((block) => block.status === 'done');
  if (allSettled) {
    pdfDocumentTranslationPhase = 'complete';
  } else if (previousPhase === 'stopped') {
    pdfDocumentTranslationPhase = 'stopped';
  } else if (
    previousPhase === 'running' ||
    previousPhase === 'paused' ||
    previousPhase === 'complete' ||
    previousPhase === 'error' ||
    translated
  ) {
    pdfDocumentTranslationPhase = 'paused';
  } else if (pdfDocumentTranslationBlocksState.length) {
    pdfDocumentTranslationPhase = 'ready';
  }
  pdfDocumentTranslationMessage = previousPhase === 'running' && changed
    ? t('范围已更新，全文翻译已暂停。')
    : undefined;
  syncPdfDocumentTranslationUi();
  if (pdfDocumentTranslationSessionContext) void persistPdfDocumentTranslationSession();
  return true;
}

function updatePdfDocumentTranslationRange(
  mode: PdfDocumentTranslationRangeMode,
  pages: number[],
  summary = '',
): boolean {
  const previous = {
    mode: pdfDocumentTranslationRangeMode,
    pages: [...pdfDocumentTranslationRangePages],
    summary: pdfDocumentTranslationRangeSummary,
  };
  pdfDocumentTranslationRangeMode = mode;
  pdfDocumentTranslationRangePages = [...pages];
  pdfDocumentTranslationRangeSummary = summary;
  documentTranslationRange.value = mode;
  documentTranslationCustomRange.hidden = mode !== 'custom';
  pdfDocumentTranslationOcrMessage = undefined;
  pdfDocumentTranslationOcrError = false;
  if (applyPdfDocumentTranslationScope()) return true;
  pdfDocumentTranslationRangeMode = previous.mode;
  pdfDocumentTranslationRangePages = previous.pages;
  pdfDocumentTranslationRangeSummary = previous.summary;
  documentTranslationRange.value = previous.mode;
  documentTranslationCustomRange.hidden = previous.mode !== 'custom';
  syncPdfDocumentTranslationUi();
  return false;
}

function updatePdfDocumentTranslationInset(): void {
  translateDocument.setAttribute('aria-expanded', String(!documentTranslationPanel.hidden));
  placePdfLinkReturn();
  // A full-width translation consumes no sidebar space. Only fit the original
  // when it becomes visible, including when the inset remains zero on return.
  const covered = !documentTranslationPanel.hidden && pdfDocumentTranslationViewMode === 'reading';
  const width = !documentTranslationPanel.hidden && !covered && !matchMedia('(max-width: 620px)').matches
    ? Math.round(documentTranslationPanel.getBoundingClientRect().width)
    : 0;
  if (covered === readingCoversOriginal && stage.style.getPropertyValue('--pdf-document-sidebar-right') === `${width}px`) return;
  readingCoversOriginal = covered;
  stage.style.setProperty('--pdf-document-sidebar-right', `${width}px`);
  scheduleFitWidthRefresh();
}

// Match the toolbar's dominant page when a source jump leaves the bottom of
// the preceding page visible. The reading offset is only for restoring scroll.
function syncPdfDocumentTranslationCurrentPage(pageNumber = visiblePageAnchor(false).pageNumber): void {
  const totalPages = pdfDocument?.numPages ?? 0;
  const safePageNumber = totalPages
    ? clamp(Math.round(pageNumber), 1, totalPages)
    : Math.max(1, Math.round(pageNumber));
  const displayedPageChanged = pdfDocumentTranslationDisplayedPage !== safePageNumber;
  pdfDocumentTranslationDisplayedPage = safePageNumber;
  documentTranslationPanel.dataset.viewMode = pdfDocumentTranslationViewMode;
  documentTranslationReader.dataset.viewMode = pdfDocumentTranslationViewMode;
  documentTranslationViewReading.setAttribute(
    'aria-pressed',
    String(pdfDocumentTranslationViewMode === 'reading'),
  );
  documentTranslationViewCompare.setAttribute(
    'aria-pressed',
    String(pdfDocumentTranslationViewMode === 'compare'),
  );
  const pageNavigation = documentTranslationPageStatus.closest<HTMLElement>('nav');
  if (pageNavigation) pageNavigation.hidden = pdfDocumentTranslationViewMode !== 'compare';
  documentTranslationPageStatus.textContent = `${safePageNumber} / ${Math.max(1, totalPages)}`;
  documentTranslationPagePrevious.disabled = !totalPages || safePageNumber <= 1;
  documentTranslationPageNext.disabled = !totalPages || safePageNumber >= totalPages;
  for (const section of documentTranslationPages.querySelectorAll<HTMLElement>(
    '.pdf-document-translation-page[data-page-number]',
  )) {
    section.toggleAttribute(
      'data-current',
      Number(section.dataset.pageNumber) === safePageNumber,
    );
  }
  const currentSection = documentTranslationPages.querySelector<HTMLElement>(
    `.pdf-document-translation-page[data-page-number="${safePageNumber}"]`,
  );
  const currentBlocks = pdfDocumentTranslationBlocksState.filter((block) => (
    block.included && block.pageNumber === safePageNumber
  ));
  documentTranslationPageEmpty.hidden = pdfDocumentTranslationViewMode !== 'compare' ||
    Boolean(currentSection);
  if (!documentTranslationPageEmpty.hidden) {
    const awaitingOcr = pdfDocumentTranslationPageInRange(safePageNumber) &&
      pdfDocumentTranslationUnreadablePageNumbers.includes(safePageNumber);
    documentTranslationPageEmpty.textContent = awaitingOcr
      ? pdfDocumentTranslationOcrRunning ? t('正在识别本页文字…') : t('本页需要先识别文字。')
      : pdfDocumentTranslationPhase === 'ready'
        ? t('选择翻译范围，开始后在这里阅读译文。')
      : !currentBlocks.length
      ? msg`第 ${safePageNumber} 页不在当前翻译范围内。`
      : currentBlocks.some((block) => block.status === 'idle')
        ? msg`第 ${safePageNumber} 页译文尚未完成，全文翻译会继续在后台处理。`
        : msg`第 ${safePageNumber} 页暂时没有可显示的译文。`;
  }
  if (displayedPageChanged && pdfDocumentTranslationViewMode === 'compare') {
    documentTranslationPages.scrollTop = 0;
  }
}

function setPdfDocumentTranslationViewMode(mode: PdfDocumentTranslationViewMode): void {
  if (pdfDocumentTranslationViewMode === mode) return;
  if (pdfDocumentTranslationViewMode === 'reading') {
    pdfTranslationReadingAnchor=currentPdfTranslationReadingAnchor();
    pdfDocumentTranslationReadingScrollTop = documentTranslationPages.scrollTop;
  }
  pdfDocumentTranslationViewMode = mode;
  documentTranslationPages.scrollTop = 0;
  syncPdfDocumentTranslationCurrentPage();
  if (mode === 'reading') {
    documentTranslationSettings.open = false;
    (documentTrial as HTMLDetailsElement).open = false;
    documentTranslationPages.scrollTop = pdfDocumentTranslationReadingScrollTop;
    if(!pdfDocumentTranslationReadingScrollTop && pdfTranslationReadingAnchor?.mode==='compare'){
      pdfTranslationReadingAnchor={...pdfTranslationReadingAnchor,mode:'reading'};
      restorePdfTranslationReadingAnchor();
    }
  }
  updatePdfDocumentTranslationInset();
  scheduleReadingStateSave();
}

function movePdfDocumentTranslationReadingPage(direction: -1 | 1): void {
  const totalPages = pdfDocument?.numPages ?? 0;
  if (!totalPages) return;
  const pageNumber = clamp(pdfDocumentTranslationDisplayedPage + direction, 1, totalPages);
  if (pageNumber === pdfDocumentTranslationDisplayedPage) return;
  scrollToPageAnchor({ pageNumber, ratio: 0 });
  updatePageControl({ pageNumber, ratio: 0 });
  schedulePageRetention();
}

function pdfRequestLimit(): number {
  const limit = documentRequestLimit.valueAsNumber;
  return validPdfRequestLimit(limit) ? limit : 0;
}

function takePdfTaskRequest(kind: 'text' | 'vision' | 'ocr'): void {
  try { consumePdfRequest(pdfRequestUsage, kind, pdfRequestLimit()); }
  catch (error) {
    pdfDocumentTranslationPhase = 'paused';
    pdfDocumentTranslationMessage = error instanceof Error ? error.message : t('已达到任务请求上限。');
    syncPdfDocumentTranslationUi();
    throw error;
  }
}

function pdfTrialUsesVision(block: PdfDocumentTranslationRuntimeBlock): boolean {
  return !block.referencePreserved && pdfDocumentTranslationMultimodalEnabled && (pdfDocumentTranslationUsesUnifiedVision() ||
    pdfDocumentTranslationVisualPurpose(block) !== 'document');
}

function syncPdfTrialUi(): void {
  const candidates = pdfDocumentTranslationBlocksState.filter((block) => block.included &&
    !block.referencePreserved && (block.status === 'idle' || block.status === 'error'));
  documentTrial.hidden = !candidates.length || ['idle', 'preparing', 'complete'].includes(pdfDocumentTranslationPhase) ||
    (!pdfTrialRunning && (pdfDocumentTranslationPhase === 'running' || pdfDocumentTranslationOcrRunning));
  if (pdfTrialRunning) {
    documentTrialStart.disabled = true;
    documentTrialNote.textContent = t('正在试译所选段落…');
    return;
  }
  const selected = documentTrialBlock.value;
  const available = candidates.map((block) => block.id).join(',');
  if (documentTrialBlock.dataset.available !== available) {
    documentTrialBlock.replaceChildren(...candidates.map((block) => {
      const option = document.createElement('option');
      option.value = block.id;
      option.textContent = msg`第 ${block.pageNumber} 页 · ${block.text.replace(/\s+/gu, ' ').slice(0, 55)}`;
      return option;
    }));
    documentTrialBlock.dataset.available = available;
    if (candidates.some((block) => block.id === selected)) documentTrialBlock.value = selected;
  }
  const block = candidates.find((candidate) => candidate.id === documentTrialBlock.value);
  const busy = pdfDocumentTranslationPhase === 'running' || pdfDocumentTranslationOcrRunning;
  const preservedFormula = block?.kind === 'formula' && !pdfTrialUsesVision(block);
  documentTrialStart.disabled = pdfRepairStorageUncertain || !block || busy || preservedFormula;
  documentTrialBlock.disabled = busy || !candidates.length;
  documentTrialNote.textContent = preservedFormula
    ? t('本段包含公式，纯文本模式会保留原文。开启智能多模态后可试译，或选择其他文字段落。')
    : block && pdfTrialUsesVision(block)
    ? msg`只发送本段原文区域，预计 ${block.visualUnits?.length ?? 1} 次视觉请求；点击后开始发送。`
    : t('只发送本段文字；已完成结果可供后续全文任务复用。');
}

async function trialPdfDocumentBlock(blockId = documentTrialBlock.value): Promise<void> {
  if(pdfRepairStorageUncertain)return;
  if (pdfTrialRunning || ['running', 'preparing'].includes(pdfDocumentTranslationPhase) || pdfDocumentTranslationOcrRunning) return;
  if (!documentRequestLimit.checkValidity()) { documentRequestLimit.reportValidity(); return; }
  const block = pdfDocumentTranslationBlocksState.find((candidate) => candidate.id === blockId && candidate.included);
  if (!block) return;
  if (block.kind === 'formula' && !pdfTrialUsesVision(block)) { syncPdfTrialUi(); return; }
  const previous = { ...block };
  await sendPdfDocumentBackgroundControl('dispose');
  const revision = pdfDocumentTranslationRevision;
  pdfTrialRunning = true;
  pdfDocumentTranslationPhase = 'running';
  syncPdfDocumentTranslationUi();
  try {
    if (pdfTrialUsesVision(block)) {
      const completed = await processPdfDocumentTranslationVisualBlock(block, revision, false, previous.status === 'done');
      if (!completed && revision === pdfDocumentTranslationRevision) {
        Object.assign(block, previous);
        renderPdfDocumentTranslationBlock(block);
      }
    } else if (block.kind === 'formula') {
      block.status = 'done';
      block.translatedText = block.text;
      block.visualFallbackMessage = '纯文本模式下公式保持原样';
      renderPdfDocumentTranslationBlock(block);
      await persistPdfDocumentTranslationSession([block]);
    } else {
      takePdfTaskRequest('text');
      const requestId = crypto.randomUUID();
      pdfDocumentTranslationRequestId = requestId;
      if(previous.translatedText)block.retranslation=true;
      block.status = 'translating';
      renderPdfDocumentTranslationBlock(block);
      const response = await browser.runtime.sendMessage({ type: 'TRANSLATE_DOCUMENT_BATCH', payload: {
        requestId, items: [{ id: block.id, text: block.text }],
        ...(previous.translatedText?{bypassCache:true}:{}),
        ...pdfGlossaryLocator(),
        documentId: currentReadingIdentity ?? currentDocumentSessionId, pageUrl: currentSourceUrl ?? location.href,
        targetLanguage: pdfDocumentTranslationSettings.targetLanguage, sourceLanguage: pdfDocumentTranslationSettings.sourceLanguage,
        style: pdfDocumentTranslationSettings.style, contentMode: pdfDocumentTranslationSettings.contentMode,
      } } satisfies RuntimeMessage) as TranslationBatchRuntimeResponse;
      if (revision !== pdfDocumentTranslationRevision) return;
      pdfDocumentTranslationRequestId = undefined;
      if (!response.ok) throw new Error(translationErrorMessage(response.error.code, response.error.message));
      addPdfReportedTokens(pdfRequestUsage, response.data.usage, response.data.usageSource);
      const text = response.data.items.find((item) => item.id === block.id)?.translatedText.trim();
      if (!text) throw new Error('模型未返回所选段落的译文。');
      applyPdfTranslationOutcome(block,pdfBackgroundTextOutcome(block,text,pdfDocumentTranslationSettings.targetLanguage));
      renderPdfDocumentTranslationBlock(block);
      await persistPdfDocumentTranslationSession([block]);
    }
    if (revision === pdfDocumentTranslationRevision && pdfDocumentTranslationPhase === 'running') {
      pdfDocumentTranslationPhase = 'paused';
      const progress = pdfDocumentTranslationCounts();
      pdfDocumentTranslationMessage = block.status==='error'?block.errorMessage:msg`试译完成 · ${progress.translated}/${progress.total}`;
      documentTranslationSettings.open = false;
      documentTrial.open = false;
    }
  } catch (error) {
    if (revision !== pdfDocumentTranslationRevision) return;
    Object.assign(block, previous);
    if(!previous.retranslation)delete block.retranslation;
    pdfDocumentTranslationPhase = 'paused';
    pdfDocumentTranslationMessage = error instanceof Error ? error.message : t('试译失败。');
    renderPdfDocumentTranslationBlock(block);
  } finally {
    pdfTrialRunning = false;
    syncPdfDocumentTranslationUi();
  }
}

function selectReviewPage(page:number) {
  reviewPage=page;
  reviewSelection='';
  documentReview.scrollTop=0;
  syncPdfReviewQueue();
}

function locateReviewItem(block:PdfDocumentTranslationRuntimeBlock) {
  reviewSelection=block.id;
  const row=documentTranslationPages.querySelector<HTMLElement>(`[data-translation-block="${CSS.escape(block.id)}"]`);
  activatePdfDocumentTranslationSource(block,row??undefined);
  syncPdfReviewQueue();
  const selected=documentReviewList.querySelector<HTMLElement>('[aria-current="true"]');
  if (selected) selected.scrollIntoView({block:'nearest'});
}

function syncPdfReviewQueue(): void {
  const all = pdfReviewQueue(pdfDocumentTranslationBlocksState);
  documentReview.hidden = !pdfDocumentTranslationBlocksState.length || all.length === 0 ||
    all.every(item=>item.kind==='untranslated' && !item.block.formulaReviewMessage && !item.block.visualFallbackMessage && !item.block.errorMessage);
  const confirmed = all.filter((item) => item.confirmed).length;
  documentReviewSummary.textContent = msg`核对清单 · ${all.length - confirmed} 段待处理${confirmed ? msg` · ${confirmed} 段已人工核对` : ''}`;
  if (!documentReview.open) return;
  const labels = { untranslated: t('尚未翻译'), failed: t('翻译失败'), formula: t('译文待核对'), original: t('保留原文') };
  const {items,rows,page,pages} = pdfReviewPage(all,documentReviewFilter.value as PdfReviewFilter,reviewPage);
  reviewPage=page;
  reviewPages.hidden=pages<=1;
  reviewPageLabel.textContent=`${page+1} / ${pages}`;
  reviewPrev.disabled=page===0;
  reviewNext.disabled=page+1===pages;
  reviewJump.hidden=!items.length;
  reviewJump.onclick=()=>{
    const index=items.findIndex(item=>item.block.id===reviewSelection);
    const next=index<0 ? page*PDF_REVIEW_PAGE_SIZE : (index+1)%items.length;
    reviewPage=Math.floor(next/PDF_REVIEW_PAGE_SIZE);
    locateReviewItem(items[next]!.block);
  };
  const fragment = document.createDocumentFragment();
  for (const { block, kind, confirmed: reviewed } of rows) {
    const source = block;
    const row = document.createElement('div');
    row.className = 'pdf-document-review-item';
    row.dataset.reviewBlock = block.id;
    const locate = document.createElement('button');
    locate.type = 'button';
    const reason=kind==='formula'?pdfReviewNotice(block,'export'):labels[kind];
    locate.textContent = msg`第 ${block.pageNumber} 页 · ${block.id} · ${reason}`;
    locate.setAttribute('aria-current',String(block.id===reviewSelection));
    locate.title = block.formulaReviewMessage ?? block.visualFallbackMessage ?? block.errorMessage ?? t('返回本段原文');
    locate.addEventListener('click', () => locateReviewItem(source));
    row.append(locate);
    if (!reviewed && kind !== 'untranslated' && !block.manualCorrection &&
        !(kind==='original' && !pdfDocumentTranslationMultimodalEnabled && block.kind==='formula')) {
      const pending=pendingFormulaRepairs.get(block);
      const textOnly=pending && currentPdfContentFingerprint && pending.stamp===pdfParagraphStamp(block);
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = textOnly ? t('仅修正文') : t('重试本段');
      retry.title = textOnly ? t('仅发送本段文字修复请求，不重新发送图像。')
        : pdfTrialUsesVision(source) ? t('重新发送本段原文区域进行视觉翻译') : t('重新发送本段文字');
      retry.disabled = ['running', 'preparing'].includes(pdfDocumentTranslationPhase) || pdfDocumentTranslationOcrRunning ||
        pdfRepairStorageUncertain || !!activeParagraphEdit;
      retry.addEventListener('click', () => {
        if (textOnly) { void continuePdfFormulaRepair(source); return; }
        foregroundVisualUnits.delete(source);
        void trialPdfDocumentBlock(source.id);
      });
      row.append(retry);
    }
    if (kind === 'formula' || kind === 'original') {
      const acknowledge = document.createElement('button');
      acknowledge.type = 'button';
      acknowledge.textContent = reviewed ? t('撤销确认') : t('标记已核对');
      acknowledge.title = t('只记录人工核对状态，保留模型警告与原文');
      acknowledge.disabled = ['running', 'preparing'].includes(pdfDocumentTranslationPhase);
      acknowledge.addEventListener('click', async () => {
        acknowledge.disabled = true;
        acknowledge.textContent = t('正在保存…');
        const previous = source.reviewConfirmation;
        if (reviewed) delete source.reviewConfirmation;
        else source.reviewConfirmation = pdfReviewConfirmation(source);
        const saved = await persistPdfDocumentTranslationSession([source]);
        if (!saved) {
          if (previous) source.reviewConfirmation = previous;
          else delete source.reviewConfirmation;
          showNotice(t('核对状态未能保存，请稍后再试。'), { tone: 'error' });
        }
        syncPdfReviewQueue();
      });
      row.append(acknowledge);
    }
    fragment.append(row);
  }
  if (!items.length) fragment.append(document.createTextNode(t(confirmed && confirmed===all.length ?
    '已全部核对，可在“已人工核对”中查看。':'没有符合筛选条件的段落。')));
  documentReviewList.replaceChildren(fragment);
}

function syncPdfDocumentTranslationSetupUi(): void {
  const preparing = ['idle', 'preparing'].includes(pdfDocumentTranslationPhase);
  const preflight = pdfDocumentTranslationPhase === 'ready' && !pdfDocumentTranslationOcrRunning &&
    !pdfDocumentTranslationBlocksState.some((block) => block.included && block.status === 'done');
  documentTranslationPanel.dataset.setup = String(preflight);
  documentTranslationSettings.hidden = preparing || (!preflight && !documentTranslationSettings.open);
  documentTranslationShowSettings.hidden = preparing || preflight;
}

function syncPdfDocumentTranslationUi(): void {
  refreshPdfPageMinimap();
  element<HTMLButtonElement>('pdf-note-summary').hidden=!currentPdfContentFingerprint;
  if((document.getElementById('pdf-terms-dialog') as HTMLDialogElement|null)?.open)renderPdfCorrectionSuggestions();
  const canEdit=!['running','preparing'].includes(pdfDocumentTranslationPhase)&&!pdfDocumentTranslationOcrRunning;
  for(const button of documentTranslationPages.querySelectorAll<HTMLButtonElement>('.pdf-paragraph-edit-action,.pdf-paragraph-explain-action'))button.disabled=!canEdit;
  element<HTMLButtonElement>('pdf-document-undo-correction').hidden=!canEdit||!lastParagraphCorrection||lastParagraphCorrection.documentSessionId!==currentDocumentSessionId||lastParagraphCorrection.stamp!==pdfParagraphStamp(lastParagraphCorrection.block);
  element<HTMLButtonElement>('pdf-document-history').hidden=!canEdit||!pdfDocumentTranslationBlocksState.some(block=>block.revisions?.length);
  element<HTMLButtonElement>('pdf-document-terms').hidden=!canEdit||!pdfDocument||!pdfDocumentTranslationBlocksState.some(block=>block.status==='done'&&!block.referencePreserved);
  if(cachedReadingContext){syncCachedReadingUi();return}
  syncPdfDocumentTranslationSetupUi();
  documentTranslationName.textContent = documentName.textContent;
  syncPdfReviewQueue();
  syncPdfTrialUi();
  documentRequestLimit.disabled = pdfDocumentTranslationPhase === 'running' || pdfTrialRunning;
  documentRequestUsage.textContent = msg`任务请求：文字 ${pdfRequestUsage.text} 次 · 视觉 ${pdfRequestUsage.vision} 次 · OCR ${pdfRequestUsage.ocr} 次` +
    (pdfRequestUsage.reportedTokens ? msg` · 接口已报告 ${pdfRequestUsage.reportedTokens.totalTokens} tokens（未报告部分不计）` : t(' · 接口用量未报告'));
  const prices = pdfDocumentTranslationSettings.modelPrices ?? [];
  const costs = reportedCost(pdfRequestUsage.byModel ?? [], prices);
  const amounts = Object.entries(costs.amounts).map(([currency, amount]) => formatCost(amount!, currency as 'CNY' | 'USD'));
  const textSource = pdfDocumentTranslationSettings.costTextSource;
  const price = textSource ? findModelPrice(prices, textSource) : undefined;
  const pendingCharacters = pdfDocumentTranslationBlocksState.filter((block) => block.included && block.status !== 'done' && !block.referencePreserved && !pdfTrialUsesVision(block) && block.kind !== 'formula' && block.kind !== 'code')
    .reduce((sum, block) => sum + block.text.length, 0);
  const forecast = price && pendingCharacters ? roughTextCost(pendingCharacters, price).map((amount) => formatCost(amount, price.currency)).join('–') : '';
  documentCostEstimate.textContent = msg`已报告用量费用：${amounts.join(' + ') || t('未知')}` +
    (costs.unpricedModels.length ? msg` · 未设单价：${costs.unpricedModels.join('、')}` : '') +
    (forecast ? msg`。剩余文字粗估 ${forecast}` : !price ? t('。可在设置中填写模型单价') : '');
  const { translated, failed, total } = pdfDocumentTranslationCounts();
  const pending = Math.max(0, total - translated - failed);
  const progressPercent = total
    ? Math.min(100, Math.round((translated / total) * 100))
    : 0;
  const hasPreparedBlocks = pdfDocumentTranslationBlocksState.length > 0;
  const unreadablePagesInScope = pdfDocumentTranslationUnreadablePagesInScope();
  const documentFormulaBlocks = pdfDocumentTranslationFormulaBlocks();
  const formulaBlocksInScope = pdfDocumentTranslationFormulaBlocksInScope();
  const visualObjectsInScope = pdfDocumentTranslationVisualObjectsInScope();
  const preservedReferencesInScope = scopedPdfDocumentTranslationBlocks().filter(
    (block) => block.referencePreserved,
  ).length;
  const requestableBlocksInScope = Math.max(0, total - preservedReferencesInScope);
  const visualRequestsInScope = scopedPdfDocumentTranslationBlocks().filter((block) => !block.referencePreserved)
    .reduce((count, block) => count + (block.visualUnits?.length ?? 1), 0);
  const referencePreservationNote = preservedReferencesInScope
    ? msg`；${preservedReferencesInScope} 段参考文献保留原文且不发送请求`
    : '';
  const referenceDetail = preservedReferencesInScope
    ? t('参考文献条目按原文保留且不发送翻译请求。')
    : '';
  const figureObjectsInScope = visualObjectsInScope.filter((block) => block.kind === 'figure');
  const tableObjectsInScope = visualObjectsInScope.filter((block) => block.kind === 'table');
  const usesUnifiedVision = pdfDocumentTranslationUsesUnifiedVision();
  const hybrid = pdfSmartHybrid
    ? pdfHybridPreview(scopedPdfDocumentTranslationBlocks().filter(block => block.status !== 'done'))
    : undefined;
  const visualFallbackCount = scopedPdfDocumentTranslationBlocks().filter(
    (block) => !pdfReviewConfirmed(block) && Boolean(block.visualFallbackMessage) && !block.formulaReviewMessage && block.visualFallbackMessage !== '纯文本模式下公式保持原样',
  ).length;
  const formulaReviewCount = scopedPdfDocumentTranslationBlocks().filter(
    (block) => !pdfReviewConfirmed(block) && Boolean(block.formulaReviewMessage),
  ).length;
  const scopeEnabled = (
    hasPreparedBlocks || pdfDocumentTranslationUnreadablePageNumbers.length > 0
  ) && pdfDocumentTranslationPhase !== 'preparing' && !pdfDocumentTranslationOcrRunning;
  const currentRangePage = pdfDocumentTranslationRangeMode === 'current'
    ? pdfDocumentTranslationRangePages[0] ?? visiblePageAnchor().pageNumber
    : visiblePageAnchor().pageNumber;
  documentTranslationPanel.dataset.phase = pdfDocumentTranslationPhase === 'error'
    ? 'error'
    : failed && !['running','preparing'].includes(pdfDocumentTranslationPhase)
      ? 'warning'
      : pdfDocumentTranslationPhase;
  documentTranslationPanel.style.setProperty(
    '--pdf-document-translation-progress',
    `${progressPercent}%`,
  );
  documentTranslationProgress.hidden = !hasPreparedBlocks || ['ready', 'complete'].includes(pdfDocumentTranslationPhase);
  documentTranslationProgress.setAttribute('aria-valuenow', String(progressPercent));
  documentTranslationProgress.setAttribute(
    'aria-valuetext',
    total ? msg`已翻译 ${translated}/${total} 段` : t('尚未识别正文'),
  );
  if (isSupportedTargetLanguage(pdfDocumentTranslationSettings.targetLanguage)) {
    documentTranslationTargetLanguage.value = pdfDocumentTranslationSettings.targetLanguage;
  }
  documentTranslationTargetLanguage.disabled =
    !scopeEnabled || Boolean(pendingPdfLanguageChange) || pdfLanguageChangeBlocked();
  documentTranslationRangeCurrent.textContent = msg`当前页（第 ${currentRangePage} 页）`;
  documentTranslationRange.disabled = !scopeEnabled;
  documentTranslationCustomRange.hidden = documentTranslationRange.value !== 'custom';
  documentTranslationCustomPages.disabled = !scopeEnabled;
  documentTranslationCustomRange.querySelector<HTMLButtonElement>('button')!.disabled = !scopeEnabled;
  const hasReferences = pdfDocumentTranslationBlocksState.some(
    (block) => block.section === 'references',
  );
  const hasAppendix = pdfDocumentTranslationBlocksState.some(
    (block) => block.section === 'appendix',
  );
  documentTranslationSkipReferences.disabled = !scopeEnabled || !hasReferences;
  documentTranslationSkipAppendix.disabled = !scopeEnabled || !hasAppendix;
  documentTranslationRangeFeedback.textContent = pdfDocumentTranslationRangeError ??
    pdfDocumentTranslationScopeFeedback();
  documentTranslationRangeFeedback.dataset.tone = pdfDocumentTranslationRangeError
    ? 'error'
    : 'info';
  const settingsScopeLabel = pdfDocumentTranslationRangeMode === 'all'
    ? t('整篇文档')
    : pdfDocumentTranslationRangeMode === 'current'
      ? msg`第 ${pdfDocumentTranslationRangePages[0] ?? currentRangePage} 页`
      : msg`${pdfDocumentTranslationRangeSummary || t('指定页码')} 页`;
  documentTranslationSettingsSummary.textContent = `${settingsScopeLabel} · ${
    pdfDocumentTranslationMultimodalEnabled
      ? hybrid ? t('智能混合') : usesUnifiedVision
        ? t('统一多模态')
        : t('按内容选择接口')
      : t('仅文字接口')
  }`;
  documentTranslationMultimodal.dataset.mode = pdfDocumentTranslationMultimodalEnabled
    ? 'smart'
    : 'text';
  documentTranslationMultimodalToggle.checked = pdfDocumentTranslationMultimodalEnabled;
  documentTranslationMultimodalToggle.disabled = pdfDocumentTranslationPhase === 'preparing' ||
    pdfDocumentTranslationOcrRunning ||
    pdfDocumentTranslationPhase === 'running' ||
    translated > 0 || pdfDocumentTranslationBlocksState.some(block => !block.referencePreserved && block.status === 'done');
  documentTranslationStrategy.hidden = !pdfDocumentTranslationMultimodalEnabled ||
    (!documentFormulaBlocks.length && !unreadablePagesInScope.length && !pdfSmartHybrid);
  documentTranslationStrategy.value = pdfSmartHybrid ? 'hybrid' : 'unified';
  documentTranslationStrategy.disabled = documentTranslationMultimodalToggle.disabled;
  documentTranslationMultimodalStatus.textContent = pdfDocumentTranslationMultimodalEnabled
    ? hybrid
      ? msg`普通正文由文字接口批量翻译，含公式段落、图表和表格使用视觉接口。相比统一视觉，已识别内容预计少发 ${hybrid.avoidedImages} 次图像请求。扫描识别和修复另计。${referenceDetail}`
      : usesUnifiedVision
      ? msg`文档检测到 ${documentFormulaBlocks.length} 个含公式段落；点击开始后，当前范围 ${requestableBlocksInScope} 段统一使用视觉模型，预计 ${visualRequestsInScope} 次视觉请求${referencePreservationNote}`
      : unreadablePagesInScope.length
        ? msg`点击开始后识别 ${unreadablePagesInScope.length} 个扫描页；若发现公式，当前范围全部段落改用视觉模型`
        : visualObjectsInScope.length
          ? msg`普通正文使用文字接口；${figureObjectsInScope.length ? msg`${figureObjectsInScope.length} 个图表` : ''}${figureObjectsInScope.length && tableObjectsInScope.length ? '、' : ''}${tableObjectsInScope.length ? msg`${tableObjectsInScope.length} 个表格` : ''}将整块使用视觉模型，预计 ${visualObjectsInScope.length} 次视觉请求${referencePreservationNote}`
          : msg`文档未检测到公式、图表或表格对象；普通正文使用文字接口${referencePreservationNote}`
    : msg`${formulaBlocksInScope.length ? t('不会发送公式或正文图像；独立公式原样保留；') : ''}${visualObjectsInScope.length ? t('图表与表格不会发送图像，只保留合并后的文字结构；') : ''}${unreadablePagesInScope.length ? msg`${unreadablePagesInScope.length} 个扫描页不会发送；` : ''}其他正文只使用文字接口${referencePreservationNote}`;
  documentTranslationMultimodalStatus.title = documentTranslationMultimodalStatus.textContent;
  documentTranslationMultimodalStatus.textContent = pdfDocumentTranslationMultimodalEnabled
    ? hybrid ? unreadablePagesInScope.length ? t('扫描页先识别，再按内容翻译')
      : msg`文字 ${hybrid.textBlocks} 段 · 预计发图 ${hybrid.imageRequests} 次`
      : usesUnifiedVision ? msg`当前范围使用视觉模型 · 预计 ${visualRequestsInScope} 次请求` : unreadablePagesInScope.length ? t('扫描页将先识别文字，再翻译') : visualObjectsInScope.length ? t('正文用文字接口，图表用视觉模型') : t('当前正文使用文字接口')
    : formulaBlocksInScope.length ? t('正文用文字接口；公式保留原文') : t('使用文字接口');
  const defaultStatus = pdfDocumentTranslationPhase === 'idle'
    ? t('尚未读取正文')
    : pdfDocumentTranslationPhase === 'preparing'
      ? t('正在本地读取文字层…')
      : pdfDocumentTranslationPhase === 'ready'
        ? msg`已识别 ${total} 段，等待确认`
        : pdfDocumentTranslationPhase === 'running'
          ? msg`全文翻译中 · ${translated}/${total}`
          : pdfDocumentTranslationPhase === 'paused'
            ? msg`已暂停 · ${translated}/${total}`
            : pdfDocumentTranslationPhase === 'stopped'
              ? msg`已停止 · ${translated}/${total}`
              : pdfDocumentTranslationPhase === 'complete'
                ? failed
                  ? msg`已完成 ${translated}/${total} · ${failed} 段待重试`
                  : msg`已完成 ${translated}/${total}`
                : msg`翻译中断 · ${translated}/${total}`;
  const saveState=pdfDocumentTranslationSavesInFlight||pdfDocumentTranslationRetentionPending?'saving'
    :pdfRepairStorageUncertain||pdfDocumentTranslationRetentionError||pdfDocumentTranslationRetentionWriteDirty||pdfDocumentTranslationSessionWriteDirty&&!pdfDocumentTranslationRetainedLocally?'error'
    :pdfDocumentTranslationRetainedLocally?'retained':'session';
  documentTranslationStatus.dataset.saveState=saveState;
  const saveLabel=saveState==='saving'?t('正在保存'):saveState==='error'
    ?pdfRepairStorageUncertain||pdfDocumentTranslationRetentionError||pdfDocumentTranslationRetentionWriteDirty?t('本机保存失败'):t('最新进度未保存')
    :saveState==='retained'?t('已保存到本机'):t('仅当前会话');
  documentTranslationStatus.textContent = (pdfDocumentTranslationOcrRunning
    ? msg`正在识别扫描页 · ${pdfDocumentTranslationOcrProgress.completed}/${pdfDocumentTranslationOcrProgress.total}`
    : pdfDocumentTranslationMessage ?? defaultStatus) +
    (formulaReviewCount ? msg` · ${formulaReviewCount} 段译文待核对` : '') +
    (visualFallbackCount ? msg` · ${visualFallbackCount} 段保留原文` : '') +
    (translated && pdfDocumentTranslationPhase!=='running' ? ` · ${saveLabel}` : '');
  pdfRepairStorageCheck.hidden=!pdfRepairStorageUncertain;
  pdfRepairBackup.hidden=!pdfRepairStorageUncertain;
  pdfRepairBackupNote.hidden=!pdfRepairStorageUncertain;
  const editorCheck=element<HTMLButtonElement>('pdf-paragraph-editor-check');editorCheck.hidden=!pdfRepairStorageUncertain;editorCheck.textContent=t('核对保存状态');
  pdfRepairStorageCheck.textContent=t('核对保存状态');
  pdfRepairStorageCheck.disabled=['running','preparing'].includes(pdfDocumentTranslationPhase)||pdfDocumentTranslationOcrRunning;
  editorCheck.disabled=pdfRepairStorageCheck.disabled;
  const progress = pdfDocumentProgress(pdfDocumentTranslationBlocksState);
  documentTranslationStatus.title = msg`已处理 ${progress.processed}/${progress.total} 段，其中 ${progress.translated} 段译文、${progress.preserved} 段参考文献保留原文；${progress.review} 段待核对，${progress.confirmed} 段已人工核对。`;
  for (const button of documentTranslationPages.querySelectorAll<HTMLButtonElement>('[data-review-retry]')) {
    button.disabled = pdfRepairStorageUncertain || ['running', 'preparing'].includes(pdfDocumentTranslationPhase) || pdfDocumentTranslationOcrRunning;
  }
  const canStartVisionOnly = pdfDocumentTranslationMultimodalEnabled &&
    !pdfDocumentTranslationMultimodalAuthorized &&
    unreadablePagesInScope.length > 0;
  documentTranslationPrimary.disabled = pdfRepairStorageUncertain || pdfDocumentTranslationPhase === 'preparing' ||
    (Boolean(pdfDocumentTranslationRangeError) && pdfDocumentTranslationPhase !== 'running') ||
    pdfDocumentTranslationOcrRunning || (total === 0 && !canStartVisionOnly);
  documentTranslationPrimary.hidden = pdfDocumentTranslationOcrRunning || pdfDocumentTranslationPhase === 'preparing' ||
    (pdfDocumentTranslationPhase === 'complete' && failed === 0);
  documentTranslationPrimary.textContent = pdfDocumentTranslationOcrRunning ? t('正在识别…') : pdfDocumentTranslationPhase === 'running'
    ? t('暂停')
    : pdfDocumentTranslationPhase === 'paused'
      ? t('继续')
      : pdfDocumentTranslationPhase === 'complete' && failed > 0
        ? msg`重试 ${failed} 段`
        : pdfDocumentTranslationPhase === 'error'
          ? t('继续')
          : canStartVisionOnly && total === 0
            ? t('开始识别并翻译')
            : translated > 0 && pending > 0
            ? t('继续翻译')
            : hybrid ? t('开始混合翻译')
            : usesUnifiedVision
              ? t('开始多模态全文翻译')
              : pdfDocumentTranslationMultimodalEnabled && (
                  unreadablePagesInScope.length || visualObjectsInScope.length
                )
                ? t('开始智能翻译')
              : t('开始翻译');
  documentTranslationStop.hidden = !pdfDocumentTranslationBlocksState.some(block=>block.retranslation)&&!pdfDocumentTranslationOcrRunning && ![
    'running',
    'paused',
  ].includes(pdfDocumentTranslationPhase);
  documentTranslationStop.textContent = pdfDocumentTranslationOcrRunning ? t('停止识别') : t('停止');
  documentTranslationClear.hidden = !total || (
    translated === 0 && failed === 0 && pdfDocumentTranslationPhase === 'ready'
  ) || pdfDocumentTranslationPhase === 'preparing';
  documentTranslationClear.textContent = t('重新翻译');
  documentTranslationClear.title = t('保留人工修正；其他段落的新结果通过校验并保存后替换旧稿');
  documentTranslationDownloadArchive.hidden = pdfDocumentTranslationArchivedBlocks.length === 0;
  const canExport=pdfDocumentTranslationBlocksState.some(block=>block.included&&(block.status==='done'||block.retranslation)&&Boolean(block.translatedText?.trim()));
  const canImport = Boolean(pdfDocument && !cachedReadingContext && pdfDocumentTranslationBlocksState.length > 0 && !['running', 'preparing'].includes(pdfDocumentTranslationPhase));
  pdfExportModal.setAvailability(canExport || canImport || pdfDocumentTranslationArchivedBlocks.length > 0, pdfDocumentTranslationCopyPending);
  if (documentTranslationImportJson) {
    documentTranslationImportJson.hidden = !canImport;
    documentTranslationImportJson.disabled = pdfDocumentTranslationCopyPending;
  }
  documentTranslationSettingsSeparator.hidden = documentTranslationShowSettings.hidden ||
    documentTranslationClear.hidden;
  documentTranslationRestartSeparator.hidden = true;
  const documentHistoryEl = element<HTMLButtonElement>('pdf-document-history');
  const documentTermsEl = element<HTMLButtonElement>('pdf-document-terms');
  documentTranslationCopyMenu.hidden = documentTranslationClear.hidden && documentTranslationShowSettings.hidden && documentHistoryEl.hidden && documentTermsEl.hidden;
  if (documentTranslationCopyMenu.hidden) documentTranslationCopyMenu.open = false;
  for (const button of [
    documentTranslationCopyTranslation,
    documentTranslationCopyBilingual,
    documentTranslationDownloadTranslation,
    documentTranslationDownloadBilingual,
    documentTranslationDownloadHtml,
    documentTranslationPrintLayout,
    documentTranslationDownloadJson,
  ]) {
    button.hidden = !canExport;
    button.disabled = pdfDocumentTranslationCopyPending;
  }
  documentTranslationExportActions.querySelectorAll<HTMLElement>('span[role="separator"]').forEach(separator => {separator.hidden = !canExport;});
  documentTranslationRetention.hidden = !pdfDocumentTranslationSessionContext ||
    ['idle', 'preparing'].includes(pdfDocumentTranslationPhase);
  documentTranslationRetention.dataset.tone = pdfDocumentTranslationRetentionError
    ? 'error'
    : 'info';
  documentTranslationRetentionToggle.checked = pdfDocumentTranslationRetainedLocally;
  documentTranslationRetentionToggle.disabled = pdfRepairStorageUncertain || pdfRepairContinuationActive || pdfDocumentTranslationRetentionPending ||
    !pdfDocumentTranslationSessionContext;
  documentTranslationRetentionToggle.setAttribute(
    'aria-label',
    t(browserBrandCopy().retainPdfToggleAria),
  );
  documentTranslationRetentionStatus.textContent = pdfDocumentTranslationRetentionMessage ?? (
    pdfDocumentTranslationRetainedLocally
      ? t('只保存译文和匿名段落标识；打开同一 PDF 自动恢复')
      : t(browserBrandCopy().defaultRetainSessionOnly)
  );
  documentTranslationOcr.hidden = !pdfDocumentTranslationOcrRunning &&
    unreadablePagesInScope.length === 0;
  documentTranslationOcr.dataset.tone = pdfDocumentTranslationOcrError ? 'error' : 'info';
  documentTranslationOcrAction.disabled = pdfDocumentTranslationPhase === 'preparing' ||
    (pdfDocumentTranslationPhase === 'running' && !pdfDocumentTranslationOcrRunning);
  documentTranslationOcrAction.textContent = pdfDocumentTranslationOcrRunning
    ? t('停止识别')
    : msg`识别 ${unreadablePagesInScope.length} 页`;
  documentTranslationOcrStatus.textContent = pdfDocumentTranslationOcrRunning
    ? msg`正在逐页识别 · ${pdfDocumentTranslationOcrProgress.completed}/${pdfDocumentTranslationOcrProgress.total}`
    : pdfDocumentTranslationOcrMessage ??
      msg`${unreadablePagesInScope.length} 页没有文字层；智能多模态开启时将在开始后自动识别`;
  translateDocument.setAttribute('aria-expanded', String(!documentTranslationPanel.hidden));
  translateDocument.title = total
    ? msg`PDF 全文翻译 · ${translated}/${total}${failed ? msg` · ${failed} 段待重试` : ''}`
    : t('翻译整篇 PDF');
  const localLayoutNotes = [
    pdfDocumentTranslationMultiColumnPages
      ? msg`已按阅读顺序整理 ${pdfDocumentTranslationMultiColumnPages} 页多栏正文`
      : '',
    pdfDocumentTranslationRemovedMarginLines
      ? msg`已跳过 ${pdfDocumentTranslationRemovedMarginLines} 行重复页眉页脚`
      : '',
  ].filter(Boolean).join('；');
  const retentionNote = pdfDocumentTranslationRetainedLocally
    ? t('已完成译文会保留在本机；不会保存原文、PDF 文件或页面图像。')
    : t(browserBrandCopy().completedRetainSessionOnly);
  const visualFallbackNote = (visualFallbackCount
    ? msg` ${visualFallbackCount} 段暂保留原文，具体原因见核对清单。`
    : '') + (formulaReviewCount
      ? msg` ${formulaReviewCount} 段有内容待核对，已保留返回译文，可展开原文截图对照。` : '');
  documentTranslationProcessingDetails.textContent = hybrid
    ? documentTranslationMultimodalStatus.title + retentionNote + visualFallbackNote + (localLayoutNotes ? ' ' + localLayoutNotes : '')
    : pdfDocumentTranslationUnreadablePages
    ? msg`预览与范围调整零请求；点击开始即确认当前任务的正文和多模态处理。检测到公式后，当前范围全部可翻译段落统一使用视觉模型。${referenceDetail}${retentionNote}仍有 ${pdfDocumentTranslationUnreadablePages} 页没有可用文字层。${localLayoutNotes ? ` ${localLayoutNotes}。` : ''}${visualFallbackNote} 原始 PDF 始终保留。`
    : usesUnifiedVision
      ? msg`文档含公式，当前范围全部可翻译段落统一使用视觉模型，以保持术语、语气和公式处理一致。${referenceDetail}${retentionNote}原始 PDF、公式和图表始终保留。${localLayoutNotes ? ` ${localLayoutNotes}。` : ''}${visualFallbackNote} 译文按页排列，点击可返回原文。`
      : visualObjectsInScope.length && pdfDocumentTranslationMultimodalEnabled
        ? msg`普通正文使用文字接口；图表与表格按完整对象各发送一次图像，避免把刻度、图例或单元格拆成零散译文。${referenceDetail}${retentionNote}原始 PDF 始终保留。${localLayoutNotes ? ` ${localLayoutNotes}。` : ''}${visualFallbackNote} 点击对象译文可返回并高亮整块原文。`
        : msg`文档未检测到需要整块视觉处理的公式、图表或表格，普通正文使用文字接口。${referenceDetail}${retentionNote}原始 PDF、公式和图表始终保留。${localLayoutNotes ? ` ${localLayoutNotes}。` : ''}${visualFallbackNote} 译文按页排列，点击可返回原文。`;
  documentTranslationNote.textContent = t('预览在本地完成；开始后发送所选内容及必要的相邻页续段。');
  syncPdfDocumentTranslationCurrentPage();
}

function setPdfDocumentTranslationCopyFeedback(message: string, error = false): void {
  if (pdfDocumentTranslationCopyFeedbackTimer !== undefined) {
    window.clearTimeout(pdfDocumentTranslationCopyFeedbackTimer);
  }
  documentTranslationCopyFeedback.textContent = message;
  documentTranslationCopyFeedback.dataset.tone = error ? 'error' : 'success';
  pdfDocumentTranslationCopyFeedbackTimer = window.setTimeout(() => {
    documentTranslationCopyFeedback.textContent = '';
    delete documentTranslationCopyFeedback.dataset.tone;
    pdfDocumentTranslationCopyFeedbackTimer = undefined;
  }, 2_800);
}

function pdfDocumentTranslationExportNotice(block: PdfDocumentTranslationRuntimeBlock): string {
  const notice = block.formulaReviewMessage
    ? msg`${pdfReviewNotice(block, 'export')}：${block.formulaReviewMessage}。已保留返回内容，请对照原 PDF 第 ${block.pageNumber} 页核对。`
    : block.visualFallbackMessage ? msg`本段保留原文：${block.visualFallbackMessage}。` : '';
  const review=notice && pdfReviewConfirmed(block) ? msg`已人工核对。原警告：${block.formulaReviewMessage ?? block.visualFallbackMessage}。` : notice;
  return [block.retranslation?t('重译尚未完成，以下保留上次译文。'):'',review].filter(Boolean).join('\n\n');
}

function pdfDocumentTranslationExportText(block: PdfDocumentTranslationRuntimeBlock): string {
  return [pdfDocumentTranslationExportNotice(block), block.formulaDocument
    ? formulaDocumentText(block.formulaDocument) : block.translatedText ?? ''].filter(Boolean).join('\n\n');
}

function pdfDisplayHeadingLevel(block: PdfDocumentTranslationRuntimeBlock): 1 | 2 | 3 | undefined {
  return block.paperRole || block.formulaReviewMessage || block.visualFallbackMessage || block.referencePreserved
    ? undefined : block.savedHeadingLevel??pdfDocumentTranslationHeadingLevel(block);
}

function pdfDocumentTranslationExportResult(
  pageImages: readonly DocumentTranslationExportPageImage[] = [],
  visualImages: ReadonlyMap<string, { dataUrl: string; alt: string }> = new Map(),
) {
  return buildDocumentTranslationExport(
    pdfDocumentTranslationBlocksState.flatMap((block) => block.included
      ? [{
          sourceText: block.text,
          headingLevel: pdfDisplayHeadingLevel(block),
          paperRole: block.paperRole,
          ...((block.status === 'done'||block.retranslation) && block.translatedText
            ? { translatedText: pdfDocumentTranslationExportText(block) }
            : {}),
          ...(block.referencePreserved ? { sourceOnly: true } : {}),
          ...(visualImages.get(block.id)
            ? {
                sourceImageDataUrl: visualImages.get(block.id)!.dataUrl,
                sourceImageAlt: visualImages.get(block.id)!.alt,
              }
            : {}),
          pageNumber: block.pageNumber,
        }]
      : []),
    {
      unavailablePageCount: pdfDocumentTranslationUnreadablePagesInScope().length,
      pageImages,
    },
  );
}

function hasLinkedLibraryPdf(): boolean {
  return Boolean(pdfDocument && cachedReadingContext?.kind === 'pdf' && currentPdfContentFingerprint &&
    cachedReadingContext.record.sourceFingerprint === currentPdfContentFingerprint);
}

function hasSavedSourcePage(block: PdfDocumentTranslationRuntimeBlock): boolean {
  return hasLinkedLibraryPdf() && !block.omitReadingMetadata && Number.isInteger(block.pageNumber) &&
    block.pageNumber >= 1 && block.pageNumber <= pdfDocument!.numPages;
}

function displayCachedReading(cached: CachedReadingContext): void {
  cachedReadingContext = cached;
  if (hasLinkedLibraryPdf()) {
    // The source-only scan prompt was created for the initially rendered
    // page. It may point to a different page after returning from a scan.
    scanHintShownForDocument = true;
    if (notice.dataset.sourceOnly === 'true') showNotice(undefined);
  }
  document.documentElement.dataset.libraryReading = 'true';
  documentTranslationPanel.hidden = false;
  documentTranslationSettings.open = false;
  translatedCitations.reset();
  documentTranslationPages.replaceChildren();
  const records = cached.record;
  pdfDocumentTranslationArchivedBlocks = cached.kind === 'pdf' ? [...(cached.record.archivedBlocks ?? [])] : [];
  const order = new Map(records.documentSignatures.map((signature, index) => [signature, index]));
  pdfDocumentTranslationBlocksState = [...records.blocks]
    .sort((a, b) => (order.get(a.signature) ?? -1) - (order.get(b.signature) ?? -1))
    .map((value, index) => {
      const saved = value as PdfDocumentTranslationSessionBlock;
      const page = saved.pageNumber && (!pdfDocument || saved.pageNumber <= pdfDocument.numPages)
        ? saved.pageNumber : undefined;
      return {
        ...saved, id: `saved-${index}`, sessionSignature: saved.signature, pageNumber: page ?? 1,
        ...(!page ? { omitReadingMetadata: true } : {}),
        blockIndex: index, text: '', section: 'body', included: true, status: 'done',
        translatedText: saved.formulaDocument ? formulaDocumentText(saved.formulaDocument) : saved.translatedText,
        ...(saved.headingLevel ? { savedHeadingLevel: saved.headingLevel } : {}),
      };
    });
  pdfDocumentTranslationPhase = 'complete';
  pdfDocumentTranslationRetainedLocally = true;
  pdfDocumentTranslationSessionContext = currentPdfDocumentTranslationSessionContext();
  pdfDocumentTranslationViewMode = 'reading';
  syncPdfDocumentTranslationCurrentPage();
  for (const block of pdfDocumentTranslationBlocksState) renderPdfDocumentTranslationBlock(block);
  const unknown = new Set(pdfDocumentTranslationBlocksState.filter(b => b.omitReadingMetadata).map(b => b.pageNumber));
  for (const page of documentTranslationPages.querySelectorAll<HTMLElement>('.pdf-document-translation-page')) {
    const header = page.querySelector<HTMLElement>(':scope > header');
    if (!header) continue;
    if (unknown.has(Number(page.dataset.pageNumber))) header.hidden = true;
    const jump = header.querySelector('button');
    if (jump) jump.disabled = !hasLinkedLibraryPdf();
  }
  const signature = new URL(location.href).searchParams.get('block');
  const requested = pdfDocumentTranslationBlocksState.find(block => block.sessionSignature === signature);
  if (requested) {
    pdfTranslationReadingAnchor = { mode: 'reading', signature: requested.sessionSignature, pageNumber: requested.pageNumber, offsetRatio: 0 };
  } else if (pdfTranslationReadingAnchor) {
    pdfTranslationReadingAnchor = { ...pdfTranslationReadingAnchor, mode: 'reading' };
  }
  syncCachedReadingUi();
  updatePdfDocumentTranslationInset();
  if (cached.kind === 'pdf') void refreshPdfReadingHints();
  restorePdfTranslationReadingAnchor();
  scheduleReadingStateSave();
}

function syncCachedReadingUi():void{
  const cached=cachedReadingContext;if(!cached)return;
  documentTranslationPanel.dataset.phase='complete';
  searchScope.value='translation';searchScope.disabled=true;
  documentTranslationName.textContent=cached.name;
  documentTranslationPanel.querySelector('.pdf-document-translation-title strong')!.textContent=t('译文阅读');
  documentTranslationViewReading.setAttribute('aria-pressed','true');documentTranslationViewCompare.hidden=true;
  const linked = hasLinkedLibraryPdf();
  documentTranslationClose.textContent = linked ? t('查看原文') : t('文档库');
  documentTranslationClose.title = documentTranslationClose.ariaLabel = linked ? t('查看原文') : t('返回文档库');
  const archivedOnly = !cached.record.blocks.length && pdfDocumentTranslationArchivedBlocks.length > 0;
  const hint = linked
    ? pdfDocumentTranslationBlocksState.some(hasSavedSourcePage) ? t(' · 点击段落查看原页') : ''
    : cached.record.blocks.some(block => 'retranslation' in block && block.retranslation)
      ? t(' · 部分段落保留旧稿，选择原 PDF 后可继续重译') : '';
  documentTranslationStatus.textContent = pdfDocumentTranslationRetentionError ? t('最新修改尚未保存到本机')
    : archivedOnly ? t('仅有旧分段，可在「更多」中下载。')
    : msg`已保存译文 · ${cached.record.blocks.length} 段${hint}`;
  documentTranslationCopyMenu.hidden=false;
  const allowed=new Set(['pdf-library-search','pdf-library-back','pdf-document-translation-copy-translation','pdf-document-translation-download-translation','pdf-document-translation-download-json']);
  pdfExportModal.setAvailability(true, false);
  if (cached.kind === 'pdf') {
    if (!linked) allowed.add('pdf-library-source');
    if (currentPdfContentFingerprint) allowed.add('pdf-note-summary');
    if (pdfDocumentTranslationBlocksState.some(block => block.revisions?.length)) allowed.add('pdf-document-history');
    if (pdfDocumentTranslationArchivedBlocks.length) allowed.add('pdf-document-translation-download-archive');
    if (archivedOnly) {
      allowed.delete('pdf-document-translation-copy-translation');
      allowed.delete('pdf-document-translation-download-translation');
      allowed.delete('pdf-document-translation-download-json');
    }
  }
  for(const button of [...documentTranslationCopyMenu.querySelectorAll<HTMLButtonElement>('button'), ...documentTranslationExportActions.querySelectorAll<HTMLButtonElement>('button')]){button.hidden=!allowed.has(button.id);if(allowed.has(button.id))button.disabled=false}
  documentTranslationPages.querySelectorAll<HTMLButtonElement>('.pdf-paragraph-edit-action').forEach(button=>{button.hidden=cached.kind!=='pdf';button.disabled=false});
}

async function persistCachedReading():Promise<boolean>{
  const cached=cachedReadingContext;if(!cached||cached.kind!=='pdf')return false;
  const context=currentPdfDocumentTranslationSessionContext()!;
  const values=pdfDocumentTranslationSessionUpdate(context,pdfDocumentTranslationBlocksState,true).blocks??[];
  const original=new Map(cached.record.blocks.map(block=>[block.signature,block]));
  const blocks:PdfDocumentTranslationSessionBlock[]=values.map(value=>{
    const block:PdfDocumentTranslationSessionBlock={...value};
    const old = original.get(block.signature);
    if (old?.pageNumber) block.pageNumber = old.pageNumber;
    else delete block.pageNumber;
    return block;
  });
  try{
    const result=await saveRetainedPdfDocumentTranslationSession({descriptor:context.descriptor,documentSignatures:cached.record.documentSignatures,
      ...(cached.record.scopeSignatures?{scopeSignatures:cached.record.scopeSignatures}:{}),...(cached.record.preservedSignatures?{preservedSignatures:cached.record.preservedSignatures}:{}),
      ...(cached.record.sourceFingerprint?{sourceFingerprint:cached.record.sourceFingerprint}:{}),...(cached.record.archivedBlocks?{archivedBlocks:cached.record.archivedBlocks}:{}),
      ...(cached.record.plan?{plan:cached.record.plan}:{}),activity:cached.record.activity,blocks,replaceBlocks:true},cached.record.behaviorKey);
    if(cachedReadingContext!==cached)return false;
    cached.record={...result,behaviorKey:cached.record.behaviorKey};pdfDocumentTranslationRetentionError=false;
    for(const block of pdfDocumentTranslationBlocksState){const saved=result.blocks.find(item=>item.signature===block.sessionSignature);if(saved?.revisions)block.revisions=saved.revisions}
    syncCachedReadingUi();return true;
  }catch{pdfDocumentTranslationRetentionError=true;syncCachedReadingUi();return false}
}

async function openCachedLibraryReading(id:string):Promise<void>{
  try{
    const entries=await listRetainedDocuments(),entry=entries.find(entry=>entry.id===id);
    if(!entry)throw new Error('这份译文已被移除，请返回文档库刷新。');
    if(entry.kind==='pdf'){
      const record=(await retainedPdfRecordsForBackup()).find(record=>retainedDocumentId('pdf',record)===id);if(!record)throw new Error('译文记录不可用。');
      cachedReadingContext={id,name:entry.name,kind:'pdf',record};currentPdfContentFingerprint=record.sourceFingerprint;void refreshPdfRepairArchiveView();
    }else{
      const record=(await retainedWebRecordsForBackup()).find(record=>retainedDocumentId('web',record)===id);if(!record)throw new Error('译文记录不可用。');
      cachedReadingContext={id,name:entry.name,kind:'web',record};
    }
    currentReadingIdentity=`library:${id}`;
    if (isSupportedTargetLanguage(cachedReadingContext.record.targetLanguage)) {
      pdfTargetOverride=cachedReadingContext.record.targetLanguage;
      pdfDocumentTranslationSettings={...pdfDocumentTranslationSettings,targetLanguage:pdfTargetOverride};
    }
    const identity=currentPdfContentFingerprint?`pdf-content:${currentPdfContentFingerprint}`:currentReadingIdentity;
    const [shared,legacy]=await Promise.all([getPdfReadingState(identity),getPdfReadingState(currentReadingIdentity)]);
    const latestReading=shared&&(!legacy||shared.updatedAt>=legacy.updatedAt)?shared:legacy;
    pdfTranslationReadingAnchor=latestReading?.translation??(latestReading?{mode:'reading',pageNumber:latestReading.pageNumber,offsetRatio:0}:undefined);
    documentName.textContent = entry.name;
    document.title = `${entry.name} - Pi Translator`;
    emptyState.hidden = true;
    displayCachedReading(cachedReadingContext);
    const query=new URL(location.href).searchParams.get('query');
    if(query)pdfSearchController.searchFor(query);
    const url=new URL(location.href);url.searchParams.delete('query');url.searchParams.delete('block');history.replaceState(null,'',url);
  }catch(error){showNotice(error instanceof Error?error.message:t('无法打开保留译文。'),{tone:'error'})}
}

async function capturePdfDocumentTranslationExportPageImages(
  mode: 'html' | 'layout' = 'html',
): Promise<
  PdfLayoutTranslationPageImage[]
> {
  const pdf = pdfDocument;
  if (!pdf) return [];
  const epoch = documentEpoch;
  const pages = [...new Set(pdfDocumentTranslationBlocksState.flatMap((block) => (
    block.included && block.status === 'done' ? pdfDocumentTranslationSourceRegions(block).map((region) => region.pageNumber) : []
  )))].sort((left, right) => left - right);
  const images: PdfLayoutTranslationPageImage[] = [];
  for (const pageNumber of pages) {
    if (documentEpoch !== epoch || pdfDocument !== pdf) break;
    try {
      const page = await pdf.getPage(pageNumber);
      const baseViewport = page.getViewport({ scale: 1 });
      const scale = Math.min(mode === 'layout' ? 2.8 : 1.8, Math.max(
        .75,
        (mode === 'layout' ? 2_200 : 1_400) /
          Math.max(baseViewport.width, baseViewport.height, 1),
      ));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.ceil(viewport.width));
      canvas.height = Math.max(1, Math.ceil(viewport.height));
      const context = canvas.getContext('2d', { alpha: false });
      if (!context) continue;
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: context, viewport }).promise;
      if (documentEpoch !== epoch || pdfDocument !== pdf) break;
      images.push({
        pageNumber,
        dataUrl: canvas.toDataURL('image/jpeg', mode === 'layout' ? .9 : .78),
        pageWidth: baseViewport.width,
        pageHeight: baseViewport.height,
      });
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    } catch {
      // A page-image failure must not prevent exporting the completed text.
    }
  }
  return images;
}

async function capturePdfDocumentTranslationMarkdownVisualImages(): Promise<
  Map<string, { dataUrl: string; alt: string }>
> {
  const pdf = pdfDocument;
  if (!pdf) return new Map();
  const epoch = documentEpoch;
  const images = new Map<string, { dataUrl: string; alt: string }>();
  const visualBlocks = pdfDocumentTranslationBlocksState.filter((block) => (
    block.included && block.status === 'done' && Boolean(block.translatedText?.trim()) &&
    (block.kind === 'figure' || block.kind === 'table' || Boolean(block.formulaReviewMessage) ||
      (block.kind === 'formula' && Boolean(block.visualFallbackMessage))) &&
    pdfDocumentTranslationSourceRegions(block).length > 0
  ));
  for (const block of visualBlocks) {
    if (documentEpoch !== epoch || pdfDocument !== pdf) break;
    try {
      const capture = await capturePdfDocumentTranslationVisualBlock(pdf, block, {
        maxEdge: 1_400,
        maxBytes: 900 * 1_024,
      });
      if (documentEpoch !== epoch || pdfDocument !== pdf) break;
      const subject = block.kind === 'table' ? t('表格') : block.kind === 'figure' ? t('图表')
        : block.formulaDocument?.formulas.length || pdfDocumentTranslationBlockContainsFormula(block) ? t('含公式原文') : t('原文');
      images.set(block.id, {
        dataUrl: capture.imageDataUrl,
        alt: msg`原 PDF 第 ${block.pageNumber} 页${subject}截图`,
      });
    } catch {
      // A local crop failure must not prevent downloading the completed text.
    }
    await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
  }
  return images;
}

type PdfDocumentTranslationExportAction =
  | 'copy-translation'
  | 'copy-bilingual'
  | 'layout-pdf'
  | 'structured-json'
  | DocumentTranslationExportFormat;

function pdfLayoutTranslationBlocks(): PdfLayoutTranslationBlock[] {
  return pdfDocumentTranslationBlocksState.flatMap((block) => (
    block.included && (block.status === 'done'||block.retranslation) && block.translatedText
      ? [{
          id: block.id,
          pageNumber: block.pageNumber,
          translatedText: pdfDocumentTranslationExportText(block),
          headingLevel: pdfDisplayHeadingLevel(block),
          paperRole: block.paperRole,
          ...(block.formulaDocument ? { formulaDocument: block.formulaDocument } : {}),
          ...(block.formulaReviewDraft ? { formulaReviewDraft: true as const } : {}),
          ...(block.sourceAnchor ? { sourceAnchor: block.sourceAnchor } : {}),
          role: block.kind === 'code' || block.kind === 'table' || block.kind === 'figure' ||
            block.kind === 'footnote'
            ? block.kind
            : pdfDocumentTranslationBlockContainsFormula(block)
              ? 'formula' as const
              : 'text' as const,
        }]
      : []
  ));
}

async function renderPdfDocumentTranslationExportHtml(html: string): Promise<string> {
  const exportBlocks = pdfDocumentTranslationBlocksState.filter((block) => (
    block.included && (block.status === 'done'||block.retranslation) && Boolean(block.text.trim()) &&
    Boolean(block.translatedText?.trim())
  ));
  const exportDocument = new DOMParser().parseFromString(html, 'text/html');
  const pairs = [...exportDocument.querySelectorAll<HTMLElement>('.page-translations > .pair')];
  if (pairs.length !== exportBlocks.length) return html;
  const targets: Array<{ container: HTMLElement; text: string; renderLatex: boolean }> = [];
  const formulaTargets: Promise<void>[] = [];
  pairs.forEach((pair, index) => {
    const block = exportBlocks[index]!;
    const renderLatex = block.kind !== 'code';
    const sourceShell = pair.querySelector<HTMLElement>(':scope > .source');
    const source = sourceShell?.querySelector<HTMLElement>('.document-section-title,.document-paper-title') ?? sourceShell;
    if (source) targets.push({ container: source, text: block.text, renderLatex });
    const translationShell = pair.querySelector<HTMLElement>(':scope > .translation');
    const translation = translationShell?.querySelector<HTMLElement>('.document-section-title,.document-paper-title') ?? translationShell;
    if (translation && block.translatedText) {
      if (block.kind === 'table' && !block.formulaDocument) {
        formulaTargets.push(renderPdfDocumentTranslationTable(translation, pdfDocumentTranslationExportText(block), true)
          .then(async (rendered) => { if (!rendered) await renderTranslationContents([{container:translation,text:pdfDocumentTranslationExportText(block),renderLatex}]); }));
      } else if (block.formulaDocument) {
        const notice = exportDocument.createElement('p');
        notice.textContent = pdfDocumentTranslationExportNotice(block);
        const content = exportDocument.createElement('div');
        content.style.whiteSpace = 'pre-wrap';
        translation.replaceChildren(...(notice.textContent ? [notice] : []), content);
        formulaTargets.push(renderFormulaDocument(content, block.formulaDocument, renderLatex));
      } else targets.push({ container: translation, text: pdfDocumentTranslationExportText(block),
        renderLatex: renderLatex && !block.formulaReviewDraft });
    }
  });
  await renderTranslationContents(targets);
  await Promise.all(formulaTargets);
  return `<!doctype html>\n${exportDocument.documentElement.outerHTML}`;
}

async function renderPdfLayoutTranslationFragments(
  blocks: readonly PdfLayoutTranslationBlock[],
): Promise<Map<string, Node[]>> {
  const host = document.createElement('div');
  host.hidden = true;
  document.body.append(host);
  const containers = blocks.map((block) => {
    const container = document.createElement('div');
    container.dataset.layoutBlockId = block.id;
    host.append(container);
    return { block, container };
  });
  try {
    await renderTranslationContents(containers.filter(({ block }) => !block.formulaDocument && block.role !== 'table').map(({ block, container }) => ({
      container,
      text: block.translatedText,
      renderLatex: block.role !== 'code' && !block.formulaReviewDraft,
    })));
    await Promise.all(containers.filter(({block}) => block.role === 'table' && !block.formulaDocument).map(async ({block,container}) => {
      if (!await renderPdfDocumentTranslationTable(container, block.translatedText, true)) {
        await renderTranslationContents([{container,text:block.translatedText,renderLatex:!block.formulaReviewDraft}]);
      }
    }));
    await Promise.all(containers.filter(({ block }) => block.formulaDocument).map(async ({ block, container }) => {
      const runtime = pdfDocumentTranslationBlocksState.find((entry) => entry.id === block.id);
      const notice = document.createElement('p');
      notice.textContent = runtime ? pdfDocumentTranslationExportNotice(runtime) : '';
      const content = document.createElement('div');
      content.style.whiteSpace = 'pre-wrap';
      container.replaceChildren(...(notice.textContent ? [notice] : []), content);
      await renderFormulaDocument(content, block.formulaDocument!, true);
    }));
    return new Map(containers.map(({ block, container }) => [
      block.id,
      [...container.childNodes].map((node) => node.cloneNode(true)),
    ]));
  } finally {
    host.remove();
  }
}

async function handlePdfDocumentTranslationExport(
  action: PdfDocumentTranslationExportAction,
): Promise<void> {
  if(cachedReadingContext){
    const text=pdfDocumentTranslationBlocksState.map(block=>pdfDocumentTranslationExportText(block)).join('\n\n');
    if(action==='copy-translation')await navigator.clipboard.writeText(text);
    else if(action==='structured-json'){
      const { buildPdfStructuredKnowledgePack, formatPdfStructuredKnowledgePackFileName } = await import('./pdf-structured-export');
      const pack=buildPdfStructuredKnowledgePack({
        title:cachedReadingContext.name,
        pageCount:pdfDocument?.numPages??Math.max(0,...pdfDocumentTranslationBlocksState.map(b=>b.pageNumber)),
        targetLanguage:pdfDocumentTranslationSettings.targetLanguage,
        blocks:pdfDocumentTranslationBlocksState.map(block=>({...block,translatedText:pdfDocumentTranslationExportText(block)})),
        terms:pdfConfirmedTerms,
      });
      triggerDocumentTranslationDownload({content:JSON.stringify(pack,null,2),filename:formatPdfStructuredKnowledgePackFileName(cachedReadingContext.name),mimeType:'application/json;charset=utf-8'});
    }
    else if(action==='translation-markdown')triggerDocumentTranslationDownload({content:msg`# ${cachedReadingContext.name.replace(/[\r\n]/gu,' ')}\n\n仅导出已保存译文，不含原文和来源。\n\n${text}`,filename:`${cachedReadingContext.name.replace(/[<>:"/\\|?*\u0000-\u001f]/gu,'_').slice(0,80)}.md`,mimeType:'text/markdown;charset=utf-8'});
    setPdfDocumentTranslationCopyFeedback(action==='copy-translation'?t('译文已复制。'):t('译文已导出。'));return;
  }
  if (pdfDocumentTranslationCopyPending) return;
  const layoutPreview = action === 'layout-pdf'
    ? openPdfLayoutTranslationPreview()
    : undefined;
  if (action === 'layout-pdf' && !layoutPreview) {
    setPdfDocumentTranslationCopyFeedback(t('无法打开原页对照翻译页，请允许此页面打开新窗口。'), true);
    return;
  }
  let result = pdfDocumentTranslationExportResult();
  if (!result.blockCount) {
    layoutPreview?.close();
    return;
  }
  pdfDocumentTranslationCopyPending = true;
  syncPdfDocumentTranslationUi();
  try {
    if (action === 'layout-pdf') {
      if (!layoutPreview) throw new Error('原页对照翻译页未打开。');
      setPdfDocumentTranslationCopyFeedback(t('正在本地生成原页对照翻译页…'));
      const blocks = pdfLayoutTranslationBlocks();
      const [pageImages, fragments] = await Promise.all([
        capturePdfDocumentTranslationExportPageImages('layout'),
        renderPdfLayoutTranslationFragments(blocks),
      ]);
      const layout = buildPdfLayoutTranslationExport(blocks, pageImages, {
        totalBlockCount: result.totalBlockCount,
        unavailablePageCount: result.unavailablePageCount,
      });
      await populateAndPrintPdfLayoutTranslationPreview(
        layoutPreview,
        layout.html,
        fragments,
      );
      documentTranslationCopyMenu.open = false;
      setPdfDocumentTranslationCopyFeedback(
        msg`已打开原页对照打印页 · ${layout.pageCount} 个原页 · ${layout.blockCount} 段译文`,
      );
      return;
    }
    if (action === 'printable-html') {
      setPdfDocumentTranslationCopyFeedback(t('正在本地生成带原页图的双语 HTML…'));
      result = pdfDocumentTranslationExportResult(
        await capturePdfDocumentTranslationExportPageImages(),
      );
      result = {
        ...result,
        printableHtml: await renderPdfDocumentTranslationExportHtml(result.printableHtml),
      };
    }
    if (action === 'bilingual-markdown') {
      setPdfDocumentTranslationCopyFeedback(t('正在本地截取图表并生成双语 Markdown…'));
      result = pdfDocumentTranslationExportResult(
        [],
        await capturePdfDocumentTranslationMarkdownVisualImages(),
      );
    }
    const pageLabel = result.pageCount ? msg` · ${result.pageCount} 页` : '';
    const partialLabel = result.complete
      ? ''
      : msg` · 部分结果 ${result.blockCount}/${result.totalBlockCount} 段${result.unavailablePageCount ? msg`，${result.unavailablePageCount} 页未识别` : ''}`;
    let message: string;
    if (action === 'copy-translation' || action === 'copy-bilingual') {
      await navigator.clipboard.writeText(action === 'copy-translation'
        ? result.translationText
        : result.bilingualMarkdown);
      message = action === 'copy-translation'
        ? msg`已复制 ${result.blockCount} 段译文${pageLabel}`
        : msg`已复制双语 Markdown · ${result.blockCount} 段${pageLabel}`;
    } else if (action === 'structured-json') {
      const { buildPdfStructuredKnowledgePack, formatPdfStructuredKnowledgePackFileName } = await import('./pdf-structured-export');
      const title = documentName.textContent?.trim() || 'pi-paper';
      const pack = buildPdfStructuredKnowledgePack({
        title,
        pageCount: pdfDocument?.numPages ?? result.pageCount,
        targetLanguage: pdfDocumentTranslationSettings.targetLanguage,
        blocks: pdfDocumentTranslationBlocksState.map((block) => ({
          ...block,
          translatedText: block.translatedText ? pdfDocumentTranslationExportText(block) : undefined,
        })),
        terms: pdfConfirmedTerms,
      });
      triggerDocumentTranslationDownload({
        content: JSON.stringify(pack, null, 2),
        filename: formatPdfStructuredKnowledgePackFileName(title),
        mimeType: 'application/json;charset=utf-8',
      });
      message = msg`已导出结构化知识包 JSON · ${pack.blocks.length} 段${pack.terms.length ? msg` · ${pack.terms.length} 条术语` : ''}${pageLabel}`;
    } else {
      const download = documentTranslationDownload(result, action, 'pdf');
      triggerDocumentTranslationDownload(download);
      message = action === 'translation-markdown'
        ? t('已下载纯译文 Markdown')
        : action === 'bilingual-markdown'
          ? msg`已下载图文双语 Markdown${result.embeddedImageCount
            ? msg` · ${result.embeddedImageCount} 张图表截图`
            : t(' · 未检测到可嵌入图表')}`
          : t('已下载带原页图的可打印 HTML');
      message += pageLabel;
    }
    documentTranslationCopyMenu.open = false;
    setPdfDocumentTranslationCopyFeedback(`${message}${partialLabel}`);
  } catch (error) {
    if (layoutPreview) {
      showPdfLayoutTranslationPreviewError(
        layoutPreview,
        error instanceof Error ? error.message : t('未知错误。'),
      );
    }
    setPdfDocumentTranslationCopyFeedback(
      error instanceof Error ? error.message : t('导出失败，请重试。'),
      true,
    );
  } finally {
    pdfDocumentTranslationCopyPending = false;
    syncPdfDocumentTranslationUi();
  }
}

function ensurePdfDocumentTranslationPage(pageNumber: number): HTMLElement {
  const existing = documentTranslationPages.querySelector<HTMLElement>(
    `.pdf-document-translation-page[data-page-number="${pageNumber}"]`,
  );
  if (existing) return existing;
  const section = document.createElement('section');
  section.className = 'pdf-document-translation-page';
  section.dataset.pageNumber = String(pageNumber);
  const header = document.createElement('header');
  const jump = document.createElement('button');
  jump.type = 'button';
  jump.textContent = msg`第 ${pageNumber} 页`;
  jump.title = msg`回到 PDF 第 ${pageNumber} 页`;
  jump.addEventListener('click', event => {
    if (hasLinkedLibraryPdf()) {
      const first = section.querySelector<HTMLElement>('[data-translation-block]');
      if (first) openSavedSourcePage(first, pageNumber, event.detail === 0);
      return;
    }
    scrollToPageAnchor({ pageNumber, ratio: 0 });
    updatePageControl({ pageNumber, ratio: 0 });
  });
  const progress = document.createElement('small');
  progress.dataset.pageProgress = '';
  header.append(jump, progress);
  section.append(header);
  const next = [...documentTranslationPages.querySelectorAll<HTMLElement>(
    '.pdf-document-translation-page[data-page-number]',
  )].find((candidate) => Number(candidate.dataset.pageNumber) > pageNumber);
  documentTranslationPages.insertBefore(section, next ?? null);
  syncPdfDocumentTranslationCurrentPage();
  return section;
}

function updatePdfDocumentTranslationPageProgress(pageNumber: number): void {
  const section = documentTranslationPages.querySelector<HTMLElement>(
    `.pdf-document-translation-page[data-page-number="${pageNumber}"]`,
  );
  if (!section) return;
  const pageBlocks = pdfDocumentTranslationBlocksState.filter(
    (block) => block.included && block.pageNumber === pageNumber,
  );
  if (!pageBlocks.length) {
    section.remove();
    return;
  }
  const done = pageBlocks.filter((block) => block.status === 'done').length;
  const failed = pageBlocks.filter((block) => block.status === 'error').length;
  const progress = section.querySelector<HTMLElement>('[data-page-progress]');
  if (progress) progress.textContent = `${done}/${pageBlocks.length}${failed ? msg` · ${failed} 待重试` : ''}`;
}

function pdfDocumentTranslationSourceLocation(
  block: PdfDocumentTranslationRuntimeBlock,
): PdfSourceLocation | undefined {
  return pdfDocumentTranslationSourceLocations(block)[0];
}

function pdfDocumentTranslationSourceLocations(
  block: PdfDocumentTranslationRuntimeBlock,
): PdfSourceLocation[] {
  return pdfDocumentTranslationSourceRegions(block).map((region) => ({
    documentId: currentDocumentSessionId,
    pageNumber: region.pageNumber,
    ...region.sourceAnchor,
  }));
}

function showSourceForTranslation(origin: HTMLElement | undefined, sourceOnly: boolean, back?: PassageReturn): void {
  pdfLinkPeek.dismiss();
  if (origin) pushPdfLinkHistory(visiblePageAnchor(), back, origin);
  if ((sourceOnly && pdfDocumentTranslationViewMode === 'reading') || matchMedia('(max-width: 620px)').matches) {
    // On small screens the compare panel would completely cover the PDF.
    // Only hide it: keep the editor, corrections and current translation DOM.
    pdfTranslationReadingAnchor = currentPdfTranslationReadingAnchor();
    documentTranslationPanel.hidden = true;
    updatePdfDocumentTranslationInset();
  } else {
    setPdfDocumentTranslationViewMode('compare');
  }
}

function visibleSavedParagraph(): HTMLElement | undefined {
  // The top edge is an exact scroll anchor, but can show only the tail of
  // the previous page. The toolbar acts on the paragraph nearest the middle.
  const view = documentTranslationPages.getBoundingClientRect();
  const center = (view.top + view.bottom) / 2;
  let closest: HTMLElement | undefined;
  let distance = Infinity;
  for (const row of documentTranslationPages.querySelectorAll<HTMLElement>('[data-translation-block]')) {
    const rect = row.getBoundingClientRect();
    if (!rect.height || rect.bottom <= view.top || rect.top >= view.bottom) continue;
    const gap = Math.max(rect.top - center, center - rect.bottom, 0);
    if (gap < distance) {
      closest = row;
      distance = gap;
    }
    if (rect.bottom >= center) break;
  }
  return closest;
}

function openSavedSourcePage(origin: HTMLElement, pageNumber: number, keyboard: boolean): void {
  // A saved OCR result can identify the page without a reusable text layer.
  // Do not invent a region, a citation, or a highlighted paragraph.
  void openTranslatedDestination({ pageNumber, ratio: 0, destinationLabel: msg`第 ${pageNumber} 页` }, origin, keyboard);
}

function activatePdfDocumentTranslationSource(
  block: PdfDocumentTranslationRuntimeBlock,
  origin?: HTMLElement,
  keyboard = false,
): void {
  if (origin && hasSavedSourcePage(block)) {
    openSavedSourcePage(origin, block.pageNumber, keyboard);
    return;
  }
  const references = pdfDocumentTranslationSourceLocations(block);
  const reference = references[0];
  if (!reference || !pdfDocument) return;
  const navigation = ++translationNavigation;
  const current = () => navigation === translationNavigation;
  showSourceForTranslation(origin, false);
  if (origin && keyboard) pdfLinkReturn.focus({ preventScroll: true });
  void navigateToPdfRegions(references, current).then(located => {
    if (!located || !current()) return;
    updatePageControl({ pageNumber: block.pageNumber, ratio: reference.topRatio });
    syncPdfDocumentTranslationCurrentPage(block.pageNumber);
    if (origin?.isConnected && !documentTranslationPanel.hidden && pdfDocumentTranslationViewMode === 'compare') {
      revealTranslationRow(origin);
    }
  });
}

function revealTranslationRow(element: HTMLElement): void {
  const panel = documentTranslationPages.getBoundingClientRect();
  const row = element.getBoundingClientRect();
  if (!row.height) return;
  const highlight = sourceRegionHighlights[0]?.getBoundingClientRect();
  if (!highlight && row.top >= panel.top && row.bottom <= panel.bottom) return;
  const center = highlight ? highlight.top + highlight.height / 2 : panel.top + panel.height / 2;
  const top = clamp(center - row.height / 2, panel.top + 12, Math.max(panel.top + 12, panel.bottom - row.height - 12));
  documentTranslationPages.scrollTop += row.top - top;
}

function revealCitedReference(region: PdfSourceLocation): void {
  if (documentTranslationPanel.hidden || pdfDocumentTranslationViewMode !== 'compare') return;
  // The preview starts on the first line of the entry. Only follow a unique
  // preserved reference under that line, never an adjacent paragraph.
  const x = region.leftRatio + region.widthRatio / 2;
  const y = region.topRatio + Math.min(0.006, region.heightRatio / 2);
  const matches = pdfDocumentTranslationBlocksState.filter(block =>
    block.included && block.referencePreserved && block.pageNumber === region.pageNumber &&
    pdfDocumentTranslationSourceRegions(block).some(({ pageNumber, sourceAnchor: rect }) =>
      pageNumber === region.pageNumber && x >= rect.leftRatio && x <= rect.leftRatio + rect.widthRatio &&
      y >= rect.topRatio && y <= rect.topRatio + rect.heightRatio));
  if (matches.length !== 1) return;
  const row = documentTranslationPages.querySelector<HTMLElement>(`[data-translation-block="${matches[0]!.id}"]`);
  if (!row) return;
  revealTranslationRow(row);
  row.classList.add('pdf-cited-reference');
  window.setTimeout(() => row.classList.remove('pdf-cited-reference'), 1800);
}

async function openTranslatedDestination(
  target: ResolvedPdfLinkDestination,
  origin: HTMLElement,
  keyboard: boolean,
  focus?: PdfLinkPreviewFocus,
): Promise<void> {
  const pdf = pdfDocument, navigation = ++translationNavigation;
  if (!pdf) return;
  showSourceForTranslation(origin, true);
  if (keyboard) pdfLinkReturn.focus({ preventScroll: true });
  const current = () => navigation === translationNavigation && pdf === pdfDocument;
  if (focus?.column && focus.bottomRatio && !viewRotation) {
    const region = {
      documentId: currentDocumentSessionId, pageNumber: target.pageNumber,
      leftRatio: focus.leftRatio, widthRatio: focus.widthRatio,
      topRatio: focus.topRatio, heightRatio: focus.bottomRatio - focus.topRatio,
    };
    const located = await navigateToPdfRegions([region], current);
    if (located && current()) {
      updatePageControl(target);
      revealCitedReference(region);
    }
  } else {
    await settlePdfSourceLayout(target, current);
    if (current()) jumpToPdfLinkDestination(target, false, keyboard);
  }
}

async function renderPdfDocumentTranslationTable(
  container: HTMLElement,
  text: string,
  renderLatex = pdfDocumentTranslationSettings.autoRenderLatex,
): Promise<boolean> {
  return renderPdfDocumentMarkdownTable(container, text, renderLatex, renderTranslationContents);
}

async function retryPdfFormulaReview(block: PdfDocumentTranslationRuntimeBlock): Promise<void> {
  if(pdfRepairStorageUncertain)return;
  if (['running', 'preparing'].includes(pdfDocumentTranslationPhase) || pdfDocumentTranslationOcrRunning ||
      !pdfDocumentTranslationMultimodalEnabled) return;
  // The explicit per-block retry authorizes this image request, not the queue.
  pdfDocumentTranslationMultimodalAuthorized = true;
  const revision = pdfDocumentTranslationRevision;
  const previous = { ...block };
  const previousPhase = pdfDocumentTranslationPhase;
  const previousTask = pdfDocumentTranslationTask;
  // Keep the old foreground queue stopped while awaiting its in-flight work.
  pdfDocumentTranslationPhase = 'preparing';
  pdfDocumentTranslationMessage = t('正在重试本段；其他段落不会重新请求。');
  syncPdfDocumentTranslationUi();
  await sendPdfDocumentBackgroundControl('dispose');
  await previousTask?.catch(() => undefined);
  if (revision !== pdfDocumentTranslationRevision) return;
  for (const pending of pdfDocumentTranslationBlocksState) {
    if (pending !== block && pending.status === 'translating') {
      pending.status = 'idle';
      renderPdfDocumentTranslationBlock(pending);
    }
  }
  pdfDocumentTranslationPhase = 'running';
  // Retry only this visual block; do not resume a paused document queue.
  if(previous.translatedText)block.retranslation=true;
  const task = (async () => {
    const completed = await processPdfDocumentTranslationVisualBlock(block, revision, true, true);
    if (revision !== pdfDocumentTranslationRevision) return;
    if (!completed) {
      const failure = pdfDocumentTranslationMessage;
      Object.assign(block, previous);
      if(!previous.retranslation)delete block.retranslation;
      pdfDocumentTranslationMessage = msg`本段重试未完成，已保留先前结果。${failure ?? ''}`;
    }
    const scoped=scopedPdfDocumentTranslationBlocks();
    pdfDocumentTranslationPhase = previousPhase === 'complete' || scoped.length>0 &&
      scoped.every(entry=>entry.status==='done'&&!entry.retranslation) && !pdfDocumentTranslationUnreadablePageNumbers.length ? 'complete' : 'paused';
    renderPdfDocumentTranslationBlock(block);
    syncPdfDocumentTranslationUi();
    await persistPdfDocumentTranslationSession([block]);
  })();
  pdfDocumentTranslationTask = task;
  try { await task; } finally {
    if (pdfDocumentTranslationTask === task) pdfDocumentTranslationTask = undefined;
  }
}

async function continuePdfFormulaRepair(block:PdfDocumentTranslationRuntimeBlock):Promise<void>{
  if(pdfRepairStorageUncertain)return;
  const candidate=pendingFormulaRepairs.get(block),context=pdfDocumentTranslationSessionContext;
  if(!candidate||!context||!currentPdfContentFingerprint||cachedReadingContext||candidate.stamp!==pdfParagraphStamp(block)||block.manualCorrection||activeParagraphEdit||
    ['running','preparing'].includes(pdfDocumentTranslationPhase)||pdfDocumentTranslationOcrRunning||!documentRequestLimit.checkValidity())return;
  const revision=pdfDocumentTranslationRevision,previousPhase=pdfDocumentTranslationPhase;
  const current=()=>revision===pdfDocumentTranslationRevision&&pdfDocumentTranslationBlocksState.includes(block)&&candidate.stamp===pdfParagraphStamp(block)&&!activeParagraphEdit&&samePdfDocumentTranslationSessionContext(context,pdfDocumentTranslationSessionContext);
  pdfRepairContinuationActive=true;pdfDocumentTranslationPhase='preparing';syncPdfDocumentTranslationUi();
  let budgetBlocked=false,requestId:string|undefined;
  try{
    await sendPdfDocumentBackgroundControl('dispose');await pdfDocumentBackgroundSnapshotQueue;
    if(!current())throw new Error(t('本段已变化，请重新打开核对。'));
    const expected=pdfDocumentTranslationSessionUpdate(context,[block]).blocks?.[0];
    if(!expected)throw new Error(t('本段保存状态已变化，请重新打开核对。'));
    const snapshot=await capturePdfRepairStorage(context.descriptor,context.behaviorKey,block.sessionSignature,expected,pdfDocumentTranslationRetainedLocally,currentPdfContentFingerprint);
    if(!current())throw new Error(t('本段已变化，请重新打开核对。'));
    takePdfTaskRequest('text');pdfDocumentTranslationPhase='running';requestId=crypto.randomUUID();pdfDocumentTranslationRequestId=requestId;syncPdfDocumentTranslationUi();
    const repaired=await browser.runtime.sendMessage({type:'REPAIR_PDF_FORMULA_PROSE',payload:{requestId,...termLocator(),document:candidate.document,targetLanguage:pdfDocumentTranslationSettings.targetLanguage,sourceLanguage:pdfDocumentTranslationSettings.sourceLanguage,style:pdfDocumentTranslationSettings.style}} satisfies RuntimeMessage) as TranslateRuntimeResponse;
    if(!current()||pdfDocumentTranslationRequestId!==requestId)return;
    if(!repaired.ok){if(repaired.error.code==='DOCUMENT_TERMS_READ_FAILED')releasePdfRequest(pdfRequestUsage,'text');throw new Error(translationErrorMessage(repaired.error.code,repaired.error.message))}
    addPdfReportedTokens(pdfRequestUsage,repaired.data.result.usage,repaired.data.result.usageSource);
    const outcome=pdfBackgroundVisualOutcome({id:block.id,text:block.text,containsFormula:pdfDocumentTranslationBlockContainsFormula(block),visualPurpose:pdfDocumentTranslationVisualPurpose(block),...(block.equationNumbers?{equationNumbers:block.equationNumbers}:{}),...(block.sourceFontHints?{sourceFontHints:block.sourceFontHints}:{}),...(block.sourceEquations?{sourceEquations:block.sourceEquations}:{})},repaired.data.result,pdfDocumentTranslationSettings.targetLanguage);
    if(outcome.formulaReviewMessage||outcome.visualFallbackMessage||outcome.formulaReviewDraft)throw new Error(t('修复结果仍需核对，先前结果已保留。'));
    const replacement:PdfDocumentTranslationSessionBlock={signature:block.sessionSignature,...paragraphValue(outcome),...(expected.pageNumber?{pageNumber:expected.pageNumber}:{}),...(expected.headingLevel?{headingLevel:expected.headingLevel}:{}),...(expected.paperRole?{paperRole:expected.paperRole}:{})};
    const saved=await commitPdfRepairStorage(snapshot,replacement,()=>current()&&pdfDocumentTranslationRequestId===requestId);
    if(saved.status==='conflict'||saved.status==='failed'){pendingFormulaRepairs.delete(block);pendingValidatedRepairs.set(block,{replacement,snapshot,stamp:pdfParagraphStamp(block)});throw new Error(t('修复结果暂未保存，可重新核对后保存，不会再次请求。'))}
    if(saved.status==='uncertain'){pdfRepairStorageUncertain=true;if(currentPdfContentFingerprint)pdfUncertainRepairDocuments.set(currentPdfContentFingerprint,block.sessionSignature);pendingFormulaRepairs.delete(block);throw new Error(t('保存中断，存储状态暂不确定；请核对保存状态，勿重复操作。'))}
    if(saved.status!=='saved')return;
    if(!current())return;
    applyPdfParagraphValue(block,saved.block);block.status='done';if(outcome.visualProcessed)block.visualProcessed=true;else delete block.visualProcessed;delete block.errorMessage;delete block.singleRetry;pendingFormulaRepairs.delete(block);pendingValidatedRepairs.delete(block);
    pdfDocumentTranslationMessage=t('正文修复已保存。');
  }catch(error){budgetBlocked=Boolean(error&&typeof error==='object'&&'code' in error&&error.code==='REQUEST_BUDGET_REACHED');if(revision===pdfDocumentTranslationRevision)pdfDocumentTranslationMessage=error instanceof Error?localizeErrorMessage(error.message):t('正文修复未完成，请稍后重试。')}
  finally{pdfRepairContinuationActive=false;if(revision===pdfDocumentTranslationRevision&&(!requestId||pdfDocumentTranslationRequestId===requestId)){pdfDocumentTranslationRequestId=undefined;pdfDocumentTranslationPhase=budgetBlocked?'paused':previousPhase;renderPdfDocumentTranslationBlock(block)}syncPdfDocumentTranslationUi()}
}

async function savePendingPdfRepair(block:PdfDocumentTranslationRuntimeBlock):Promise<void>{
  const pending=pendingValidatedRepairs.get(block),context=pdfDocumentTranslationSessionContext;
  if(!pending||!context||!currentPdfContentFingerprint||pdfRepairStorageUncertain||activeParagraphEdit||['running','preparing'].includes(pdfDocumentTranslationPhase)||pdfDocumentTranslationOcrRunning)return;
  const revision=pdfDocumentTranslationRevision,previousPhase=pdfDocumentTranslationPhase;
  const current=()=>revision===pdfDocumentTranslationRevision&&pdfDocumentTranslationBlocksState.includes(block)&&pending.stamp===pdfParagraphStamp(block)&&!activeParagraphEdit&&samePdfDocumentTranslationSessionContext(context,pdfDocumentTranslationSessionContext);
  pdfRepairContinuationActive=true;pdfDocumentTranslationPhase='preparing';syncPdfDocumentTranslationUi();
  try{
    if(!current())throw new Error(t('本段已变化，请重新打开核对。'));
    const expected=pdfDocumentTranslationSessionUpdate(context,[block]).blocks?.[0];if(!expected)throw new Error(t('本段保存状态已变化，请重新打开核对。'));
    const snapshot=await capturePdfRepairStorage(context.descriptor,context.behaviorKey,block.sessionSignature,expected,pdfDocumentTranslationRetainedLocally,currentPdfContentFingerprint);
    if(!samePdfRepairInputs(snapshot,pending.snapshot))throw new Error(t('术语或设置已变化，暂不能保存这份修复结果。'));
    const saved=await commitPdfRepairStorage(snapshot,pending.replacement,current);
    if(saved.status==='conflict')throw new Error(t('资料再次变化，修复结果仍保留在本次阅读中。'));
    if(saved.status==='failed')throw new Error(t('修复未保存，先前资料已恢复。'));
    if(saved.status==='uncertain'){pdfRepairStorageUncertain=true;if(currentPdfContentFingerprint)pdfUncertainRepairDocuments.set(currentPdfContentFingerprint,block.sessionSignature);pendingValidatedRepairs.delete(block);throw new Error(t('保存中断，存储状态暂不确定；请核对保存状态，勿重复操作。'))}
    if(saved.status!=='saved'||!current())return;
    applyPdfParagraphValue(block,saved.block);block.status='done';block.visualProcessed=true;delete block.errorMessage;delete block.singleRetry;pendingValidatedRepairs.delete(block);pdfDocumentTranslationMessage=t('正文修复已保存。');
  }catch(error){if(revision===pdfDocumentTranslationRevision)pdfDocumentTranslationMessage=error instanceof Error?localizeErrorMessage(error.message):t('本机核对未完成，请稍后重试。')}
  finally{pdfRepairContinuationActive=false;if(revision===pdfDocumentTranslationRevision){pdfDocumentTranslationPhase=previousPhase;renderPdfDocumentTranslationBlock(block)}syncPdfDocumentTranslationUi()}
}

pdfRepairStorageCheck.addEventListener('click',()=>{
  if(!pdfRepairStorageUncertain||pdfRepairStorageCheck.disabled)return;
  const context=pdfDocumentTranslationSessionContext,fingerprint=currentPdfContentFingerprint,signature=fingerprint?pdfUncertainRepairDocuments.get(fingerprint):undefined;
  if(fingerprint&&!signature){
    const edit=activeParagraphEdit;pdfRepairStorageCheck.disabled=true;element<HTMLButtonElement>('pdf-paragraph-editor-check').disabled=true;
    void getPdfRepairGuard(fingerprint).then(guard=>{
      if(currentPdfContentFingerprint!==fingerprint)return;
      if(guard){pdfUncertainRepairDocuments.set(fingerprint,guard.signature);pdfDocumentTranslationMessage=t('已读取保存状态，请再次核对本段。');if(edit&&activeParagraphEdit===edit)element<HTMLElement>('pdf-paragraph-editor-status').textContent=t('已读取保存状态，请再次核对本段。')}
      else{pdfRepairStorageUncertain=false;pdfDocumentTranslationMessage=t('保存状态已核对，可以继续阅读。');if(edit&&activeParagraphEdit===edit)element<HTMLElement>('pdf-paragraph-editor-status').textContent=t('保存状态已核对，草稿仍在这里。')}
    }).catch(()=>{pdfDocumentTranslationMessage=t('暂时无法核对本段，请在资料库检查保存版本。');if(edit&&activeParagraphEdit===edit)element<HTMLElement>('pdf-paragraph-editor-status').textContent=t('暂时无法核对，草稿仍在这里。')}).finally(()=>{pdfRepairStorageCheck.disabled=false;syncPdfDocumentTranslationUi()});return;
  }
  const block=pdfDocumentTranslationBlocksState.find(item=>item.sessionSignature===signature);
  if(!context||!fingerprint||!block){pdfDocumentTranslationMessage=t('暂时无法核对本段，请在资料库检查保存版本。');if(activeParagraphEdit)element<HTMLElement>('pdf-paragraph-editor-status').textContent=t('暂时无法核对，草稿仍在这里。');syncPdfDocumentTranslationUi();return}
  const expected=pdfDocumentTranslationSessionUpdate(context,[block]).blocks?.[0],stamp=pdfParagraphStamp(block),epoch=pdfRepairComparisonEpoch,edit=activeParagraphEdit;
  if(!expected)return;pdfRepairStorageCheck.disabled=true;element<HTMLButtonElement>('pdf-paragraph-editor-check').disabled=true;
  void inspectPdfRepairStorage(context.descriptor,context.behaviorKey,block.sessionSignature,expected,pdfDocumentTranslationRetainedLocally).then(async result=>{
    if(epoch!==pdfRepairComparisonEpoch||currentPdfContentFingerprint!==fingerprint||!pdfDocumentTranslationBlocksState.includes(block)||stamp!==pdfParagraphStamp(block)||activeParagraphEdit!==edit){pdfDocumentTranslationMessage=t('保存内容已变化，请重新核对。');return}
    if(result.consistent){
      const confirmed=await confirmPdfRepairStorage(context.descriptor,context.behaviorKey,block.sessionSignature,expected,pdfDocumentTranslationRetainedLocally,fingerprint,()=>epoch===pdfRepairComparisonEpoch&&currentPdfContentFingerprint===fingerprint&&pdfDocumentTranslationBlocksState.includes(block)&&stamp===pdfParagraphStamp(block)&&activeParagraphEdit===edit);
      if(!confirmed)throw new Error('保存版本已变化');pdfUncertainRepairDocuments.delete(fingerprint);pdfRepairStorageUncertain=false;pdfRepairVersions.hidden=true;pdfRepairVersions.replaceChildren();pdfDocumentTranslationMessage=t(result.session?'保存状态已核对一致，可以继续阅读。':'会话记录已结束，本机版本已核对，可以继续阅读。')
      if(edit)element<HTMLElement>('pdf-paragraph-editor-status').textContent=t('保存状态已核对，草稿仍在这里。');
    }
    else{
      pdfDocumentTranslationMessage=t('保存内容与当前阅读不一致，可展开对照。');
      if(edit)element<HTMLElement>('pdf-paragraph-editor-status').textContent=t('保存版本不一致，当前草稿仍在这里。');
      const summary=document.createElement('summary');summary.textContent=t('查看保存版本');const nodes:HTMLElement[]=[summary];
      const hint=document.createElement('p');hint.textContent=t('以下与当前阅读内容对照；资料不会自动覆盖。');nodes.push(hint);
      for(const [label,value] of [[t('当前会话'),result.session],[t('本机保留'),result.local]] as const){
        if(!value&&label===t('本机保留'))continue;const section=document.createElement('section'),heading=document.createElement('strong'),body=document.createElement('div');heading.textContent=label+(value?.manualCorrection?` · ${t('人工修正')}`:'')+(value?.revisions?.length?msg` · ${value.revisions.length} 条修订`:'');section.append(heading,body);nodes.push(section);
        if(!value){body.textContent=t('当前会话没有保存记录。');continue}
        const names={text:t('译文'),formula:t('公式'),manual:t('人工修正'),history:t('修订历史'),review:t('核对状态'),other:t('保存信息')};const differences=pdfRepairVersionDifferences(value,expected);const difference=document.createElement('p');difference.className='pdf-repair-difference';difference.textContent=differences.length?`${t('与当前阅读不同')}：${differences.map(item=>names[item]).join('、')}`:t('与当前阅读一致');section.insertBefore(difference,body);
        if(value.formulaDocument&&!value.formulaReviewDraft)void renderFormulaDocument(body,value.formulaDocument,pdfDocumentTranslationSettings.autoRenderLatex);else body.textContent=value.translatedText;
        if(result.session&&result.local){const choose=document.createElement('button');choose.type='button';choose.className='pdf-repair-backup';choose.textContent=t('使用此版本…');choose.addEventListener('click',()=>{
          if(activeParagraphEdit){pdfDocumentTranslationMessage=t('请先处理打开的修正草稿，再选择版本。');syncPdfDocumentTranslationUi();return}
          const dialog=document.createElement('dialog'),heading=document.createElement('h2'),description=document.createElement('p'),status=document.createElement('p'),actions=document.createElement('div'),cancel=document.createElement('button'),confirm=document.createElement('button');dialog.className='citation-export-dialog';dialog.ariaLabel=t('确认使用此版本');heading.textContent=t('确认使用此版本');description.textContent=t('先在本机保留两份版本及其修订，再使用所选版本。若资料变化或保存失败，将继续暂停。');status.role='status';actions.className='support-task-actions';cancel.type=confirm.type='button';cancel.textContent=t('取消');confirm.textContent=t('确认使用');confirm.className='primary';actions.append(cancel,confirm);layoutTaskDialog(dialog,heading,[description],actions,status);document.body.append(dialog);let busy=false;cancel.addEventListener('click',()=>dialog.close());dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault()});dialog.addEventListener('close',()=>{dialog.remove();if(choose.isConnected)choose.focus({preventScroll:true})},{once:true});
          confirm.addEventListener('click',()=>{if(busy)return;busy=true;cancel.disabled=confirm.disabled=true;pdfRepairContinuationActive=true;const scroll=documentTranslationPages.scrollTop;
            const current=()=>epoch===pdfRepairComparisonEpoch&&currentPdfContentFingerprint===fingerprint&&pdfDocumentTranslationBlocksState.includes(block)&&stamp===pdfParagraphStamp(block)&&!activeParagraphEdit;
            void resolvePdfRepairConflict(context.descriptor,context.behaviorKey,block.sessionSignature,fingerprint,expected,{session:result.session!,local:result.local!},value===result.session?'session':'local',current).then(saved=>{
              if(saved.status!=='saved'){status.textContent=t(saved.status==='conflict'?'保存内容已变化，请重新核对。':saved.status==='uncertain'?'保存中断，存储状态暂不确定；请核对保存状态，勿重复操作。':'暂时无法保存所选版本；原内容仍受保护。');return}
              if(!current())return;applyPdfParagraphValue(block,saved.block);block.status='done';renderPdfDocumentTranslationBlock(block);documentTranslationPages.scrollTop=scroll;pdfUncertainRepairDocuments.delete(fingerprint);pdfRepairStorageUncertain=false;pdfRepairVersions.hidden=true;pdfRepairVersions.replaceChildren();pdfDocumentTranslationMessage=t('已保存所选版本，另一份已保留。');dialog.close();
            }).catch(()=>{status.textContent=t('暂时无法保存所选版本；原内容仍受保护。')}).finally(()=>{busy=false;pdfRepairContinuationActive=false;cancel.disabled=confirm.disabled=false;syncPdfDocumentTranslationUi()});
          });dialog.showModal();cancel.focus();
        });section.append(choose)}
      }
      pdfRepairVersions.replaceChildren(...nodes);pdfRepairVersions.hidden=false;
    }
  }).catch(()=>{pdfDocumentTranslationMessage=t('暂时无法核对本段，请在资料库检查保存版本。');if(edit&&activeParagraphEdit===edit)element<HTMLElement>('pdf-paragraph-editor-status').textContent=t('暂时无法核对，草稿仍在这里。')}).finally(()=>{pdfRepairStorageCheck.disabled=false;syncPdfDocumentTranslationUi()});
});
browser.storage.onChanged.addListener((changes,area)=>{
  if (area === 'local' && (changes.extensionSettings || changes.documentTranslationMemoryV1)) assistVersion++;
  if(area==='local'&&changes[PDF_REPAIR_ARCHIVE_KEY])void refreshPdfRepairArchiveView();
  if(pdfRepairStorageUncertain&&!pdfRepairContinuationActive&&((area==='session'&&changes.pdfDocumentTranslationSessionsV1)||(area==='local'&&(changes.pdfDocumentTranslationRetainedV1||Object.keys(changes).some(key=>key.startsWith('fixedDocumentTranslationV1:')))))){
    pdfRepairComparisonEpoch++;if(!pdfRepairVersions.hidden){pdfRepairVersions.hidden=true;pdfRepairVersions.replaceChildren();pdfDocumentTranslationMessage=t('保存内容已变化，请重新核对。');syncPdfDocumentTranslationUi()}
  }
  if(area!=='local'||!changes[PDF_REPAIR_GUARD_KEY])return;const revision=++pdfGuardObservation;
  const fingerprint=currentPdfContentFingerprint;if(!fingerprint||pdfRepairContinuationActive)return;
  void getPdfRepairGuard(fingerprint).then(guard=>{
    if(!guard||revision!==pdfGuardObservation||pdfRepairContinuationActive||currentPdfContentFingerprint!==fingerprint)return;
    pdfUncertainRepairDocuments.set(fingerprint,guard.signature);pdfRepairStorageUncertain=true;pdfDocumentTranslationMessage=t('保存中断，存储状态暂不确定；请核对保存状态，勿重复操作。');if(activeParagraphEdit)element<HTMLElement>('pdf-paragraph-editor-status').textContent=t('保存状态待核对，当前草稿仍在这里。');syncPdfDocumentTranslationUi();
  }).catch(()=>{if(revision===pdfGuardObservation&&!pdfRepairContinuationActive&&currentPdfContentFingerprint===fingerprint){pdfRepairStorageUncertain=true;syncPdfDocumentTranslationUi()}});
});

let pdfArchiveCapacityRevision=0;
async function refreshPdfRepairArchiveView():Promise<void>{
  const revision=++pdfArchiveCapacityRevision,fingerprint=currentPdfContentFingerprint;if(!fingerprint){pdfRepairArchiveView.hidden=pdfArchiveCapacityNote.hidden=pdfArchiveCapacityBackup.hidden=true;return}
  try{const capacity=await pdfRepairArchiveCapacity(fingerprint);if(currentPdfContentFingerprint===fingerprint&&revision===pdfArchiveCapacityRevision){pdfRepairArchiveView.hidden=!capacity.documentCount;pdfRepairArchiveView.textContent=t('查看保留的分歧版本');const near=capacity.count>=MAX_PDF_REPAIR_ARCHIVES*.8||capacity.bytes>=MAX_PDF_REPAIR_ARCHIVE_BYTES*.8;pdfArchiveCapacityNote.hidden=pdfArchiveCapacityBackup.hidden=!near;if(near)pdfArchiveCapacityNote.textContent=t('分歧版本存档空间接近上限；备份不会释放空间，包含本机保留内容，不含当前会话版本和未保存草稿。')}}catch{if(currentPdfContentFingerprint===fingerprint&&revision===pdfArchiveCapacityRevision){pdfRepairArchiveView.hidden=false;pdfRepairArchiveView.textContent=t('重试读取保留版本');pdfArchiveCapacityNote.hidden=pdfArchiveCapacityBackup.hidden=true}}
}
pdfRepairArchiveView.addEventListener('click',()=>{const fingerprint=currentPdfContentFingerprint;if(!fingerprint)return;void listPdfRepairArchives(fingerprint).then(archives=>{
  if(currentPdfContentFingerprint!==fingerprint)return;void refreshPdfRepairArchiveView();if(!archives.length){pdfRepairArchiveView.hidden=true;return}pdfRepairArchiveView.textContent=t('查看保留的分歧版本');
  const dialog=document.createElement('dialog'),heading=document.createElement('h2'),intro=document.createElement('p'),list=document.createElement('div'),status=document.createElement('p'),actions=document.createElement('div'),close=document.createElement('button');
  dialog.className='citation-export-dialog';dialog.ariaLabel=t('保留的分歧版本');heading.textContent=t('保留的分歧版本');intro.textContent=t('以下为本机存档，包含各版本修订；可查看、恢复或随文档库备份。');status.role='status';actions.className='support-task-actions';close.type='button';close.textContent=t('关闭');actions.append(close);
  for(const archive of [...archives].reverse()){
    const group=document.createElement('details'),summary=document.createElement('summary');summary.textContent=`${archive.visible.pageNumber?msg`第 ${archive.visible.pageNumber} 页`:t('已保存段落')} · ${new Date(archive.createdAt).toLocaleString()}`;group.append(summary);
    for(const [label,value,branch] of [[t('当前会话'),archive.session,'session'],[t('本机保留'),archive.local,'local'],[t('当时阅读'),archive.visible,'visible']] as const){
      const section=document.createElement('section'),title=document.createElement('strong'),body=document.createElement('div'),copy=document.createElement('button');title.textContent=label;section.append(title,body);if(value.formulaDocument&&!value.formulaReviewDraft)void renderFormulaDocument(body,value.formulaDocument,true);else body.textContent=value.translatedText;
      copy.type='button';copy.className='pdf-repair-backup';copy.textContent=t('复制译文');copy.addEventListener('click',()=>{void navigator.clipboard.writeText(value.formulaDocument?formulaDocumentText(value.formulaDocument):value.translatedText).then(()=>{status.textContent=t('已复制')}).catch(()=>{status.textContent=t('复制失败，请重试。')})});section.append(copy);
      const restore=document.createElement('button');restore.type='button';restore.className='pdf-repair-backup';restore.textContent=t('恢复此版本…');restore.addEventListener('click',()=>{
        const context=pdfDocumentTranslationSessionContext,block=pdfDocumentTranslationBlocksState.find(item=>item.sessionSignature===archive.signature);
        if(!context||!block||!pdfDocumentTranslationRetainedLocally||pdfRepairStorageUncertain||activeParagraphEdit||['running','preparing'].includes(pdfDocumentTranslationPhase)||context.behaviorKey!==archive.behaviorKey||(['documentKey','targetLanguage','sourceLanguage','style','contentMode'] as const).some(key=>context.descriptor[key]!==archive.descriptor[key])){status.textContent=t('请先打开并保留对应译文，完成当前编辑后再恢复。');return}
        const expected=pdfDocumentTranslationSessionUpdate(context,[block]).blocks?.[0],stamp=pdfParagraphStamp(block),epoch=pdfRepairComparisonEpoch;if(!expected)return;
        const confirmDialog=document.createElement('dialog'),title=document.createElement('h2'),description=document.createElement('p'),message=document.createElement('p'),buttons=document.createElement('div'),cancel=document.createElement('button'),confirm=document.createElement('button');confirmDialog.className='citation-export-dialog';confirmDialog.ariaLabel=t('确认恢复此版本');title.textContent=t('确认恢复此版本');description.textContent=t('先保留当前版本及修订，再恢复所选存档。');message.role='status';buttons.className='support-task-actions';cancel.type=confirm.type='button';cancel.textContent=t('取消');confirm.textContent=t('确认恢复');confirm.className='primary';buttons.append(cancel,confirm);layoutTaskDialog(confirmDialog,title,[description],buttons,message);document.body.append(confirmDialog);let busy=false;cancel.addEventListener('click',()=>confirmDialog.close());confirmDialog.addEventListener('cancel',event=>{if(busy)event.preventDefault()});confirmDialog.addEventListener('close',()=>{confirmDialog.remove();if(restore.isConnected)restore.focus({preventScroll:true})},{once:true});
        confirm.addEventListener('click',()=>{if(busy)return;busy=true;cancel.disabled=confirm.disabled=true;pdfRepairContinuationActive=true;const scroll=documentTranslationPages.scrollTop,current=()=>epoch===pdfRepairComparisonEpoch&&currentPdfContentFingerprint===fingerprint&&pdfDocumentTranslationBlocksState.includes(block)&&stamp===pdfParagraphStamp(block)&&!activeParagraphEdit;
          void beginPdfArchivedRestore(context.descriptor,context.behaviorKey,block.sessionSignature,fingerprint,expected,current).then(async start=>{
            if(start.status==='conflict'){message.textContent=t('保存内容已变化，请重新核对。');return}
            pdfRepairStorageUncertain=true;pdfUncertainRepairDocuments.set(fingerprint,block.sessionSignature);
            if(start.status!=='ready'){message.textContent=t('保存中断，存储状态暂不确定；请核对保存状态，勿重复操作。');return}
            const saved=await resolvePdfRepairConflict(context.descriptor,context.behaviorKey,block.sessionSignature,fingerprint,expected,start.preview,'session',current,{archive,branch});
            if(saved.status!=='saved'){message.textContent=t(saved.status==='conflict'?'保存内容已变化，请重新核对。':saved.status==='uncertain'?'保存中断，存储状态暂不确定；请核对保存状态，勿重复操作。':'暂时无法保存所选版本；原内容仍受保护。');return}
            if(!current())return;applyPdfParagraphValue(block,saved.block);block.status='done';renderPdfDocumentTranslationBlock(block);documentTranslationPages.scrollTop=scroll;pdfUncertainRepairDocuments.delete(fingerprint);pdfRepairStorageUncertain=false;pdfDocumentTranslationMessage=t('已恢复所选版本，先前版本已保留。');confirmDialog.close();dialog.close();
          }).catch(()=>{message.textContent=t('暂时无法保存所选版本；原内容仍受保护。')}).finally(()=>{busy=false;pdfRepairContinuationActive=false;cancel.disabled=confirm.disabled=false;syncPdfDocumentTranslationUi()});
        });confirmDialog.showModal();cancel.focus();
      });section.append(restore);
      if(value.revisions?.length){const history=document.createElement('details'),label=document.createElement('summary');label.textContent=msg`${value.revisions.length} 条修订`;history.append(label);for(const revision of value.revisions){const row=document.createElement('p');row.textContent=revision.formulaDocument?formulaDocumentText(revision.formulaDocument):revision.translatedText;history.append(row)}section.append(history)}group.append(section);
    }list.append(group);
  }
  layoutTaskDialog(dialog,heading,[intro,list],actions,status);document.body.append(dialog);close.addEventListener('click',()=>dialog.close());dialog.addEventListener('close',()=>{dialog.remove();if(pdfRepairArchiveView.isConnected)pdfRepairArchiveView.focus({preventScroll:true})},{once:true});dialog.showModal();close.focus();
}).catch(()=>showNotice(t('暂时无法读取保留的分歧版本。'),{tone:'error'}))});

function localizeFormulaRepairReadFailure(value:string):string{
  const reason='暂时无法读取本文术语，未发送正文修复；本段请对照原文核对。重试本段会重新发送图像。';
  return value.replace(reason,t(reason)).replace('正文修复未完成：',t('正文修复未完成：'));
}

function renderPdfFormulaReview(
  container: HTMLElement,
  block: PdfDocumentTranslationRuntimeBlock,
): void {
  if(cachedReadingContext){
    container.replaceChildren();const note=document.createElement('small');note.className='pdf-retranslation-note';
    const status = pdfReviewConfirmed(block) ? t('已人工核对（原警告保留）') : t('待核对');
    const reason = localizeFormulaRepairReadFailure(block.formulaReviewMessage ?? block.visualFallbackMessage ?? '');
    note.textContent = hasLinkedLibraryPdf() ? msg`${status}：${reason}` : msg`${status}：${reason}；可在更多菜单选择原 PDF 对照。`;
    const text=document.createElement('div');container.append(note,text);
    if(block.formulaReviewDraft)text.textContent=block.translatedText??'';
    else if(block.formulaDocument)void renderFormulaDocument(text,block.formulaDocument,true);else void renderTranslationContent(text,block.translatedText??'',true);
    return;
  }
  container.replaceChildren();
  const notice = document.createElement('div');
  notice.className = 'pdf-formula-review-notice';
  notice.textContent = block.formulaReviewMessage
    ? pdfReviewNotice(block)
    : block.visualFallbackMessage === '纯文本模式下公式保持原样'
      ? t('当前仅文字模式 · 本段保留原文')
      : t('未取得可靠译文 · 暂保留原文');
  const content = document.createElement('div');
  content.className = 'pdf-formula-review-content';
  container.append(notice, content);
  const details = document.createElement('details');
  details.className = 'pdf-formula-review-details';
  const pdf = pdfDocument;
  const current = () => pdfDocument === pdf && content.isConnected;
  const openSource = () => {
    details.open = !details.open || !details.classList.contains('pdf-printed-details');
    if (details.open) details.scrollIntoView({ block: 'nearest' });
  };
  const originalFormula = pdf && block.kind === 'formula' && block.visualFallbackMessage &&
    !block.manualCorrection && !block.formulaDocument && !block.formulaReviewDraft &&
    block.translatedText === block.text;
  if (originalFormula) {
    const raw = document.createElement('span');
    raw.textContent = block.text;
    content.append(raw);
    addFormulaSourceImage(content, pdf, pdfDocumentTranslationSourceRegions(block),
      pdfDocumentTranslationPageInputs, msg`原 PDF 第 ${block.pageNumber} 页原式`, current,
      () => { details.append(raw); });
  } else if (block.formulaDocument && (!block.formulaReviewDraft || block.manualCorrection)) {
    void renderFormulaDocument(content, block.formulaDocument, pdfDocumentTranslationSettings.autoRenderLatex,
      openSource);
    if (pdf) {
      const previews = pdfFormulaSourcePreviews(block, block.formulaDocument, pdfDocumentTranslationPageInputs);
      const buttons = content.querySelectorAll<HTMLButtonElement>('button.pdf-formula-reference-review');
      let ready = 0;
      // Fold the block-level message only if it describes exactly the same
      // warnings as the on-page controls. Never hide an unrelated prose issue.
      const reviews = block.formulaDocument.formulas.filter(entry => entry.review);
      const onlyPrinted = reviews.length === buttons.length && !block.visualFallbackMessage &&
        block.formulaReviewMessage === reviews.map(entry => entry.id + ': ' + entry.review).join('；');
      for (const button of buttons) {
        const region = previews.get(button.dataset.formulaId!);
        if (!region) continue;
        button.classList.add('pdf-printed-pending');
        addFormulaSourceImage(button, pdf, [region], pdfDocumentTranslationPageInputs,
          msg`第 ${region.pageNumber} 页原式所在区域，待核对`, current, (preview,image) => {
            const width = alignPrintedEquation(preview,image,region);
            const badge = document.createElement('span');
            badge.className = 'pdf-printed-badge';
            badge.textContent = t('待核对');
            button.replaceChildren(badge,preview);
            button.classList.add('pdf-printed-ready');
            if (width && width <= 4.25) button.classList.add('pdf-printed-short');
            button.title = msg`公式 (${region.number}) 待核对，查看原因与原文截图`;
            button.setAttribute('aria-label',button.title);
            button.setAttribute('aria-expanded',String(details.open));
            if (++ready !== buttons.length || !onlyPrinted) return;
            notice.hidden = true;
            showPrintedControls(reviews.map(entry => entry.review!));
          });
      }
      if (previews.size) {
        details.addEventListener('toggle', () => {
          for (const button of buttons) button.setAttribute('aria-expanded',String(details.open));
        });
        // Template newlines between two display rows should not add another
        // full line of spacing on top of the rows' own vertical margins.
        const display = '.pdf-formula-reference-display, .pdf-printed-pending';
        for (const row of content.querySelectorAll(display)) {
          const next = row.nextSibling;
          if (next?.nodeType === Node.TEXT_NODE && !next.textContent?.trim() &&
              next.nextSibling === row.nextElementSibling && row.nextElementSibling?.matches(display)) next.remove();
        }
      }
    }
  } else void renderTranslationContent(content, block.translatedText ?? block.text,
    Boolean(block.formulaReviewMessage) && !block.formulaReviewDraft && pdfDocumentTranslationSettings.autoRenderLatex);
  const summary = document.createElement('summary');
  summary.textContent = t('查看原因与原文截图');
  const reason = document.createElement('p');
  reason.textContent = localizeFormulaRepairReadFailure(block.formulaReviewMessage ?? block.visualFallbackMessage ?? '');
  const imageHost = document.createElement('div');
  const size = pdfReviewImageSize(pdfDocumentTranslationSourceRegions(block), pdfDocumentTranslationPageInputs);
  if (size && !originalFormula) {
    imageHost.className = 'pdf-review-image';
    imageHost.style.aspectRatio = `${size.width} / ${size.height}`;
  }
  details.append(summary, reason, imageHost);
  let loading = false;
  function loadSourceImage() {
    const pdf = pdfDocument;
    if (!details.open || imageHost.hidden || loading || !pdf || !details.isConnected) return;
    if (originalFormula && content.querySelector('pi-formula-source')) return;
    loading = true;
    imageHost.textContent = t('正在本地生成原文截图…');
    void capturePdfDocumentTranslationVisualBlock(pdf, block).then((capture) => {
      if (!details.isConnected || pdfDocument !== pdf) return;
      const img = document.createElement('img');
      img.width = capture.imageWidth;
      img.height = capture.imageHeight;
      img.src = capture.imageDataUrl;
      img.alt = msg`第 ${block.pageNumber} 页完整原文区域，以原 PDF 为准`;
      imageHost.replaceChildren(img);
    }).catch(() => {
      if (!details.isConnected || pdfDocument !== pdf) return;
      imageHost.classList.remove('pdf-review-image');
      imageHost.style.removeProperty('aspect-ratio');
      imageHost.textContent = t('无法生成本地截图，请点击本段返回原 PDF 核对。');
      loading = false;
    });
  }
  details.addEventListener('toggle', loadSourceImage);

  // When the original expression is already inline, opening its badge should
  // reveal actions only. Show the full source in the same space on demand.
  function showPrintedControls(reviews: string[]) {
    details.classList.add('pdf-printed-details');
    summary.hidden = true;
    const actions = document.createElement('div');
    actions.className = 'pdf-printed-actions';
    const causes = new Set(reviews.flatMap(review => review.split('；')));
    reason.textContent = [...causes].map(cause => cause === '模型标记为无法确认'
      ? t('识别存疑，已用原式') : cause).join('；');
    const view = document.createElement('button');
    view.type = 'button';
    const retry = container.querySelector('.pdf-formula-review-retry');
    actions.append(reason,view);
    if (retry) actions.append(retry);
    details.append(actions);
    const switchView = (original: boolean) => {
      content.hidden = original;
      imageHost.hidden = !original;
      view.textContent = original ? t('返回译文') : t('查看原文');
      if (original) loadSourceImage();
    };
    switchView(false);
    view.onclick = () => switchView(imageHost.hidden);
    details.addEventListener('toggle', () => {
      if (!details.open) switchView(false);
    });
    details.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      if (content.hidden) switchView(false);
      else {
        details.open = false;
        content.querySelector<HTMLButtonElement>('.pdf-printed-ready')?.focus({preventScroll:true});
      }
    });
  }
  const pending=pendingFormulaRepairs.get(block);
  if(pending&&currentPdfContentFingerprint&&pending.stamp===pdfParagraphStamp(block)&&!block.manualCorrection){
    const resume=document.createElement('button');resume.type='button';resume.dataset.reviewRetry='';resume.className='pdf-formula-continue';resume.textContent=t('继续正文修复（仅文字）');resume.title=t('仅发送本段文字修复请求，不重新发送图像。');resume.disabled=['running','preparing'].includes(pdfDocumentTranslationPhase)||pdfDocumentTranslationOcrRunning;resume.addEventListener('click',()=>void continuePdfFormulaRepair(block));container.append(resume);
  }
  const validated=pendingValidatedRepairs.get(block);
  if(validated&&currentPdfContentFingerprint&&validated.stamp===pdfParagraphStamp(block)&&!block.manualCorrection){
    const preview=document.createElement('details'),summary=document.createElement('summary'),body=document.createElement('div');preview.className='pdf-formula-review-details pdf-pending-repair';summary.textContent=t('查看待保存修复');preview.append(summary,body);container.append(preview);
    if(validated.replacement.formulaDocument)void renderFormulaDocument(body,validated.replacement.formulaDocument,pdfDocumentTranslationSettings.autoRenderLatex);else body.textContent=validated.replacement.translatedText;
    const save=document.createElement('button');save.type='button';save.dataset.reviewRetry='';save.className='pdf-formula-continue';save.textContent=t('重新核对并保存');save.title=t('只核对本机资料并保存，不再次发送请求。');save.disabled=pdfRepairStorageUncertain||['running','preparing'].includes(pdfDocumentTranslationPhase)||pdfDocumentTranslationOcrRunning;save.addEventListener('click',()=>void savePendingPdfRepair(block));container.append(save);
  }
  if (pdfDocumentTranslationMultimodalEnabled) {
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'pdf-formula-review-retry';
    retry.dataset.reviewRetry = '';
    retry.textContent = t('重试本段');
    const useImage = !pdfSmartHybrid || pdfTrialUsesVision(block);
    retry.title = useImage
      ? msg`重新发送本段图像，预计 ${block.visualUnits?.length ?? 1} 次视觉请求；必要时补一次公式锁定的正文修复，也计入任务上限。批量翻译期间请先暂停`
      : t('重新发送本段文字');
    retry.disabled = ['running', 'preparing'].includes(pdfDocumentTranslationPhase) || pdfDocumentTranslationOcrRunning;
    retry.addEventListener('click', () => { void (useImage ? retryPdfFormulaReview(block) : trialPdfDocumentBlock(block.id)); });
    container.append(retry);
  }
  // Creating the crop is asynchronous. Keep pending edits and actions above
  // it so a late image cannot move the user's target during a click.
  container.append(details);
}

function renderPdfDocumentTranslationBlock(block: PdfDocumentTranslationRuntimeBlock): void {
  if (!block.included || block.status === 'idle' && !block.retranslation) {
    const row = documentTranslationPages.querySelector<HTMLElement>(`[data-translation-block="${block.id}"]`);
    if (row) translatedCitations.forget(row);
    row?.remove();
    updatePdfDocumentTranslationPageProgress(block.pageNumber);
    return;
  }
  const section = ensurePdfDocumentTranslationPage(block.pageNumber);
  let container = section.querySelector<HTMLElement>(
    `[data-translation-block="${block.id}"]`,
  );
  if (container) translatedCitations.forget(container);
  if (!container) {
    container = document.createElement('article');
    container.className = 'pdf-document-translation-block';
    container.dataset.translationBlock = block.id;
    if (pdfDocumentTranslationSourceRegions(block).length || hasSavedSourcePage(block)) {
      container.addEventListener('click', (event) => {
        if ((event.target as Element | null)?.closest('button, details, .pdf-translation-citation, .pdf-paragraph-inline-source')) return;
        // Gaps between review controls are not part of the translated text.
        if (event.detail && event.target === container && (block.formulaReviewMessage || block.visualFallbackMessage)) return;
        const selection = window.getSelection();
        if (selection?.rangeCount && !selection.isCollapsed && selection.getRangeAt(0).intersectsNode(container!)) return;
        activatePdfDocumentTranslationSource(block, container!, event.detail === 0);
      });
      container.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        if ((event.target as Element | null)?.closest('button, details, .pdf-translation-citation, .pdf-paragraph-inline-source')) return;
        event.preventDefault();
        activatePdfDocumentTranslationSource(block, container!, true);
      });
    }
    const next = [...section.querySelectorAll<HTMLElement>('[data-translation-block]')]
      .find((candidate) => {
        const other = pdfDocumentTranslationBlocksState.find(
          (item) => item.id === candidate.dataset.translationBlock,
        );
        return other ? other.blockIndex > block.blockIndex : false;
      });
    section.insertBefore(container, next ?? null);
  }
  container.dataset.status = block.status;
  const paperRole=!block.formulaReviewMessage&&!block.visualFallbackMessage?block.paperRole:undefined;
  if(paperRole)container.dataset.paperRole=paperRole;else delete container.dataset.paperRole;
  container.dataset.readingSignature=block.sessionSignature;
  container.toggleAttribute('data-retranslation',Boolean(block.retranslation));
  container.toggleAttribute('data-manual-correction',Boolean(block.manualCorrection));
  container.toggleAttribute('data-list-item', pdfDocumentTranslationStartsProseListItem(block.text));
  const headingLevel = block.status === 'done' || block.retranslation ? pdfDisplayHeadingLevel(block) : undefined;
  if (headingLevel) container.dataset.headingLevel = String(headingLevel);
  else delete container.dataset.headingLevel;
  container.toggleAttribute('data-review-draft', Boolean(block.formulaReviewDraft));
  container.toggleAttribute('data-formula-document', Boolean(block.formulaDocument));
  if (block.kind === 'figure' || block.kind === 'table') {
    container.dataset.objectRole = block.kind;
  } else {
    delete container.dataset.objectRole;
  }
  if (block.kind === 'footnote') container.dataset.noteRole = 'footnote';
  else delete container.dataset.noteRole;
  if (block.referencePreserved) container.dataset.referenceRole = 'source';
  else delete container.dataset.referenceRole;
  const sourceAvailable = Boolean(
    pdfDocumentTranslationSourceRegions(block).length && block.status === 'done',
  );
  const pageOnly = hasSavedSourcePage(block);
  container.toggleAttribute('data-source-anchor', sourceAvailable);
  container.toggleAttribute('data-source-page-only', pageOnly);
  if (pageOnly) {
    container.tabIndex = 0;
    container.setAttribute('role', 'link');
    container.title = container.ariaLabel = msg`回到 PDF 第 ${block.pageNumber} 页`;
  } else if (sourceAvailable) {
    container.tabIndex = 0;
    container.setAttribute('role', 'link');
    container.setAttribute('aria-label', msg`返回第 ${block.pageNumber} 页对应原文`);
    container.title = t('点击返回并高亮 PDF 原文；在原页按住 Alt 点击可反向定位译文');
  } else {
    container.removeAttribute('tabindex');
    container.removeAttribute('role');
    container.removeAttribute('aria-label');
    container.removeAttribute('title');
  }
  if (block.formulaReviewMessage) {
    container.dataset.translationMode = 'review';
    container.dataset.visualRole = 'formula';
  } else if (block.visualProcessed) {
    container.dataset.translationMode = 'vision';
    container.dataset.visualRole = pdfDocumentTranslationVisualPurpose(block);
  } else if (block.visualFallbackMessage) {
    container.dataset.translationMode = 'preserved';
    container.dataset.visualRole = pdfDocumentTranslationVisualPurpose(block);
  } else {
    delete container.dataset.translationMode;
    delete container.dataset.visualRole;
  }
  if (sourceAvailable && block.referencePreserved) {
    container.title = t('参考文献条目按原文保留，未发送翻译请求；点击返回并高亮原文');
  } else if (sourceAvailable && block.formulaReviewMessage) {
    container.title = [pdfReviewNotice(block), t('返回本段原文')].join(' · ');
  } else if (sourceAvailable && block.visualProcessed) {
    const purpose = pdfDocumentTranslationVisualPurpose(block);
    container.title = block.kind === 'footnote'
      ? t('脚注已完整翻译；点击返回并高亮整条脚注')
      : purpose === 'figure'
        ? t('图表已作为完整对象翻译；点击返回并高亮整张图表')
        : purpose === 'table'
          ? t('表格已按完整行列结构翻译；点击返回并高亮整张表格')
          : purpose === 'formula'
            ? t('含公式段落已通过视觉模型识别；点击返回并高亮 PDF 原文')
            : t('本段已使用统一视觉模型翻译；点击返回并高亮 PDF 原文');
  } else if (sourceAvailable && block.visualFallbackMessage) {
    container.title = msg`${block.visualFallbackMessage}；已保留${
      pdfDocumentTranslationBlockContainsFormula(block) ? t('原式') : t('原文')
    }，点击可返回 PDF 原文`;
  }
  if ((block.status === 'done'||block.retranslation) && block.translatedText) {
    if (block.formulaReviewMessage || block.visualFallbackMessage) {
      renderPdfFormulaReview(container, block);
    } else if (paperRole==='publication') {
      const open=container.querySelector<HTMLDetailsElement>('.pdf-paper-publication')?.open??false;
      const details=document.createElement('details');details.className='pdf-paper-publication';details.open=open;
      const summary=document.createElement('summary');
      const label=document.createElement('span');label.textContent=t('出版信息');
      const excerpt=document.createElement('span');excerpt.className='pdf-paper-publication-excerpt';excerpt.textContent=block.translatedText.replace(/\s+/gu,' ').trim();
      summary.append(label,excerpt);const content=document.createElement('div');content.className='pdf-paper-publication-content';details.append(summary,content);container.replaceChildren(details);
      if(block.formulaDocument)void renderFormulaDocument(content,block.formulaDocument,pdfDocumentTranslationSettings.autoRenderLatex);
      else void renderTranslationContent(content,block.translatedText,pdfDocumentTranslationSettings.autoRenderLatex);
    } else if (paperRole==='title') {
      const title=document.createElement('h1');title.className='pdf-paper-title';container.replaceChildren(title);
      if(block.formulaDocument)void renderFormulaDocument(title,block.formulaDocument,pdfDocumentTranslationSettings.autoRenderLatex);
      else void renderTranslationContent(title,block.translatedText,pdfDocumentTranslationSettings.autoRenderLatex);
    } else if (headingLevel) {
      const title = document.createElement(`h${headingLevel + 1}`);
      title.className = 'pdf-section-title';
      container.replaceChildren(title);
      if (block.formulaDocument) void renderFormulaDocument(title, block.formulaDocument, pdfDocumentTranslationSettings.autoRenderLatex);
      else void renderTranslationContent(title, block.translatedText, pdfDocumentTranslationSettings.autoRenderLatex);
    } else if (block.formulaDocument) {
      void renderFormulaDocument(container, block.formulaDocument, pdfDocumentTranslationSettings.autoRenderLatex);
    } else if (block.kind === 'table') {
      void renderPdfDocumentTranslationTable(container, block.translatedText).then((rendered) => {
        if (rendered) return;
        return renderTranslationContent(
          container!,
          block.translatedText!,
          pdfDocumentTranslationSettings.autoRenderLatex,
        );
      });
    } else {
      void renderTranslationContent(
        container,
        block.translatedText,
        pdfDocumentTranslationSettings.autoRenderLatex,
      );
    }
  } else if (block.status === 'error') {
    container.replaceChildren(document.createTextNode(block.errorMessage ?? t('本段翻译失败。')));
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = t('重试本段');
    retry.addEventListener('click', () => {
      disposePdfDocumentBackgroundJob();
      block.status = 'idle';
      block.singleRetry = true;
      delete block.errorMessage;
      pdfDocumentTranslationPhase = 'running';
      pdfDocumentTranslationMessage = undefined;
      renderPdfDocumentTranslationBlock(block);
      syncPdfDocumentTranslationUi();
      void startPdfDocumentBackgroundTranslation().then((started) => {
        if (!started) void processPdfDocumentTranslationQueue();
      });
    });
    container.append(retry);
  } else {
    container.textContent = t('正在翻译本页内容…');
  }
  if(block.retranslation){const note=document.createElement('small');note.className='pdf-retranslation-note';note.textContent=block.errorMessage??t('重译中保留旧稿，新结果通过校验并保存后替换。');container.prepend(note)}
  updatePdfDocumentTranslationPageProgress(block.pageNumber);
  if (sourceAvailable && !block.referencePreserved && !block.visualFallbackMessage &&
      !block.formulaReviewMessage && !paperRole && !headingLevel &&
      (!block.kind || block.kind === 'footnote')) {
    translatedCitations.track(container, block);
  }
  container.querySelector('.pdf-paragraph-actions')?.remove();
  container.querySelector('.pdf-paragraph-inline-source')?.remove();
  const canEdit = !['figure', 'table', 'formula', 'code'].includes(block.kind ?? 'paragraph');
  const canExplain = pdfCanExplainParagraph(block);
  const originalSource = block.text?.trim() ?? '';
  const canToggleSource = Boolean(originalSource && originalSource !== block.translatedText?.trim());
  const renderInlineSource = (expanded: boolean) => {
    container!.querySelector('.pdf-paragraph-inline-source')?.remove();
    if (!expanded || !originalSource) return;
    const sourceEl = document.createElement('p');
    sourceEl.className = 'pdf-paragraph-inline-source';
    sourceEl.textContent = originalSource;
    container!.append(sourceEl);
  };
  if (block.status === 'done' && block.translatedText && !block.referencePreserved) {
    const initiallyExpanded = canToggleSource && expandedInlineSourceBlocks.has(block.id);
    if (initiallyExpanded) renderInlineSource(true);
    container.append(pdfParagraphActions({
      pageNumber: block.pageNumber,
      disabled: ['running', 'preparing'].includes(pdfDocumentTranslationPhase) || pdfDocumentTranslationOcrRunning,
      sourceExpanded: initiallyExpanded,
      toggleSource: canToggleSource
        ? () => {
            const next = !expandedInlineSourceBlocks.has(block.id);
            if (next) expandedInlineSourceBlocks.add(block.id);
            else expandedInlineSourceBlocks.delete(block.id);
            renderInlineSource(next);
            return next;
          }
        : undefined,
      copy: async () => {
        try {
          await navigator.clipboard.writeText(pdfDocumentTranslationExportText(block));
          return true;
        } catch {
          return false;
        }
      },
      edit: canEdit ? () => void openPdfParagraphEditor(block) : undefined,
      explain: canExplain ? () => void explainPdfParagraph(block) : undefined,
    }));
  }
  pdfSearchController.scheduleTranslationMatchRefresh();
}

interface PdfBackgroundCommandResponse {
  ok: boolean;
  snapshot?: PdfBackgroundTranslationSnapshot;
  error?: string;
}

function pdfParagraphValue(block:PdfDocumentTranslationRuntimeBlock):PdfCorrectionValue{
  return {translatedText:block.translatedText??'',...(block.formulaDocument?{formulaDocument:structuredClone(block.formulaDocument)}:{})};
}
function pdfParagraphHistoryValue(block:PdfDocumentTranslationRuntimeBlock):PdfParagraphHistory{
  return {...paragraphValue({...block,translatedText:block.translatedText??''}),...(block.revisions?{revisions:block.revisions}:{}),...(block.retranslation?{retranslation:true}: {})};
}
function applyPdfParagraphValue(block:PdfDocumentTranslationRuntimeBlock,value:PdfParagraphHistory):void{
  for(const key of ['formulaDocument','reviewConfirmation','formulaReviewMessage','formulaReviewDraft','visualFallbackMessage','manualCorrection','revisions','retranslation'] as const)delete block[key];
  Object.assign(block,value);
  block.translatedText=value.formulaDocument?formulaDocumentText(value.formulaDocument):value.translatedText;
}
function applyPdfTranslationOutcome(block:PdfDocumentTranslationRuntimeBlock,outcome:PdfBackgroundTranslationOutcome):void{
  if(block.manualCorrection&&!block.retranslation)return;
  if(!block.retranslation&&block.status==='done'&&block.translatedText===outcome.translatedText&&JSON.stringify(block.formulaDocument)===JSON.stringify(outcome.formulaDocument)&&block.formulaReviewMessage===outcome.formulaReviewMessage&&block.visualFallbackMessage===outcome.visualFallbackMessage&&block.formulaReviewDraft===outcome.formulaReviewDraft)return;
  const before=block.translatedText?pdfParagraphHistoryValue(block):undefined;
  if(before&&block.retranslation&&(outcome.formulaReviewMessage||outcome.visualFallbackMessage)){
    const candidate=paragraphRevision(outcome,'unaccepted');
    const previous=block.revisions??[];
    const duplicate=previous.some(item=>item.reason==='unaccepted'&&JSON.stringify(paragraphValue(item))===JSON.stringify(paragraphValue(candidate)));
    if(!duplicate&&previous.length<MAX_PDF_PARAGRAPH_REVISIONS)block.revisions=[candidate,...previous];
    block.status='error';block.errorMessage=t(!duplicate&&previous.length>=MAX_PDF_PARAGRAPH_REVISIONS?'本段修订历史已满，暂不能保存新版本；已有记录和草稿保留。':'新结果未通过校验，继续显示旧译文；返回内容在校订历史中待核对。');
    return;
  }
  let next:PdfParagraphHistory;
  try{next=withParagraphHistory(before,{...paragraphValue(outcome),...(block.revisions?{revisions:block.revisions}:{})})}catch(error){if(!(error instanceof Error)||error.message!=='本段修订历史已满，暂不能保存新版本；已有记录和草稿保留。')throw error;block.status='error';block.errorMessage=t('本段修订历史已满，暂不能保存新版本；已有记录和草稿保留。');return}
  if(before&&block.retranslation)stagedPdfReplacements.set(block,before);
  applyPdfParagraphValue(block,next);block.status='done';
  pendingFormulaRepairs.delete(block);
  if(outcome.pendingFormulaRepair&&!before&&!block.manualCorrection)pendingFormulaRepairs.set(block,{document:outcome.pendingFormulaRepair,stamp:pdfParagraphStamp(block)});
  delete block.omitReadingMetadata;
  if(outcome.visualProcessed)block.visualProcessed=true;else delete block.visualProcessed;
  delete block.errorMessage;delete block.singleRetry;
}
function pdfParagraphStamp(block:PdfDocumentTranslationRuntimeBlock):string{
  return JSON.stringify([currentDocumentSessionId,currentPdfDocumentTranslationSessionContext(),block.sessionSignature,pdfParagraphValue(block),block.formulaReviewMessage,block.visualFallbackMessage]);
}
let passageOpening = 0, assistVersion = 0;
async function pdfAssistTerms() {
  // A suggestion based on the paper's opening pages can omit a glossary term
  // that first occurs much later. Read only the effective profile locally.
  const locator = termLocator(), language = termTargetLanguage(), revision = assistVersion;
  const [memory, settings] = await Promise.all([
    browser.runtime.sendMessage({type:'GET_DOCUMENT_MEMORY',payload:locator} satisfies RuntimeMessage) as Promise<import('../../core/messaging/messages').DocumentMemoryResponse>,
    getSettings().catch(() => undefined),
  ]);
  if (!memory.ok || !settings) throw new Error('暂时无法读取本文术语，请稍后重试；译文和草稿保留。');
  if (revision !== assistVersion || language !== termTargetLanguage()) throw new Error('设置或术语已变化，请重新预览。');
  const id = glossaryDocumentId(locator, documentIdentity(locator).documentId);
  return [
    ...memory.data.memory.confirmedTerms.filter(term => termAppliesToLanguage(term, language)),
    ...effectiveSettingsGlossary(settings, id),
  ].map(({ source, target }) => ({ source, target }));
}

async function explainPdfParagraph(block: PdfDocumentTranslationRuntimeBlock): Promise<void> {
  const blocks = pdfDocumentTranslationBlocksState;
  if (['running','preparing'].includes(pdfDocumentTranslationPhase) || pdfDocumentTranslationOcrRunning ||
      !blocks.includes(block) || !pdfCanExplainParagraph(block)) return;
  const opening = ++passageOpening, epoch = documentEpoch, language = termTargetLanguage();
  const source = pdfPassagePlan(blocks, block, {
    key: JSON.stringify([currentDocumentSessionId, language, block.id, block.sessionSignature]),
    language, pdf:pdfDocument, pages:pdfDocumentTranslationPageInputs, linkType:pdfRuntime?.AnnotationType.LINK,
    rotation:() => viewRotation, readTerms:pdfAssistTerms,
    locate: (target, region, back) => {
      const origin = documentTranslationPages.querySelector<HTMLElement>(`[data-translation-block="${CSS.escape(block.id)}"]`);
      if (!origin || !pdfDocument || !current()) { back.resume(); return; }
      const navigation = ++translationNavigation;
      const valid = () => navigation === translationNavigation && epoch === documentEpoch;
      showSourceForTranslation(origin, true, back);
      pdfLinkReturn.focus({ preventScroll:true });
      const page = region?.pageNumber ?? target.pageNumber;
      const anchor = { pageNumber:page, ratio:region?.sourceAnchor.topRatio ?? 0 };
      const move = region
        ? navigateToPdfRegions([{ documentId:currentDocumentSessionId, pageNumber:page, ...region.sourceAnchor }], valid)
        : settlePdfSourceLayout(anchor, valid).then(() => {
            if (!valid()) return false;
            jumpToPdfLinkDestination({ ...anchor, destinationLabel:msg`第 ${page} 页` }, false, true);
            return true;
          });
      void move.then(located => { if (located && valid()) updatePageControl(anchor); }).catch(() => {
        if (valid()) showNotice(t('暂时无法定位原页，可返回解释。'));
      });
    },
  });
  const current = () => documentEpoch === epoch && blocks === pdfDocumentTranslationBlocksState &&
    pdfDocumentTranslationSettings.targetLanguage === language &&
    !['running','preparing'].includes(pdfDocumentTranslationPhase) && source.current();
  // A PDF destination or term read may finish after the user has turned
  // a page or opened an editor. Never open a late modal over their work.
  const pending = new AbortController();
  cancelOnReaderInput(pending);
  const stillOpening = () => !pending.signal.aborted && opening === passageOpening && current();
  try {
    const plan = await source.prepare();
    if (!stillOpening()) return;
    const passageMod = await import('../../ui/passage-explanation');
    loadedPassageExplanation = passageMod;
    if (!stillOpening()) return;
    passageMod.openPassageExplanation(plan.resolve([]), { isCurrent:current, plan, ...(pdfDocument ? {discuss:readerChat.discuss} : {}) });
  } catch (error) {
    if (stillOpening()) showPdfCorrectionFollowup(
      error instanceof Error ? localizeErrorMessage(error.message) : t('解释暂不可用。'),
      () => void explainPdfParagraph(block), t('重试读取'));
  } finally {
    pending.abort();
  }
}
async function openPdfParagraphEditor(block:PdfDocumentTranslationRuntimeBlock):Promise<void>{
  if(['running','preparing'].includes(pdfDocumentTranslationPhase)||pdfDocumentTranslationOcrRunning||block.status!=='done')return;
  await sendPdfDocumentBackgroundControl('dispose');
  await pdfDocumentBackgroundSnapshotQueue;
  if(!pdfDocumentTranslationBlocksState.includes(block)||block.status!=='done')return;
  activeParagraphEdit={block,stamp:pdfParagraphStamp(block),documentSessionId:currentDocumentSessionId};
  const parts=element<HTMLElement>('pdf-paragraph-editor-parts');parts.replaceChildren();
  for(const part of pdfCorrectionParts(pdfParagraphValue(block))){
    if(part.kind==='text'){
      const label=document.createElement('label');const caption=document.createElement('span');caption.textContent=t('译文');const input=document.createElement('textarea');input.value=part.text;input.dataset.partId=part.id;input.rows=Math.min(8,Math.max(2,Math.ceil(part.text.length/45)));input.ariaLabel=t('本段可编辑译文');label.append(caption,input);parts.append(label);
    }else{
      const label=document.createElement('small');label.textContent=t('公式 / 命令 · 只读');const source=document.createElement('pre');source.className='pdf-paragraph-locked';source.textContent=part.label??part.text;parts.append(label,source);
    }
  }
  element<HTMLElement>('pdf-paragraph-editor-context').textContent=`${block.omitReadingMetadata?t('已保存段落'):msg`第 ${block.pageNumber} 页`} · ${t('公式与命令保持锁定')}`;
  element<HTMLDetailsElement>('pdf-paragraph-editor-capacity').open=false;
  renderPdfRevisionCapacity(block,'pdf-paragraph-editor');
  element<HTMLElement>('pdf-paragraph-editor-status').textContent='';delete element<HTMLElement>('pdf-paragraph-editor-status').dataset.state;
  element<HTMLDialogElement>('pdf-paragraph-editor').showModal();
  parts.querySelector('textarea')?.focus();
}

const pdfHistoryDialog=element<HTMLDialogElement>('pdf-history-dialog');
const pdfTermsDialog=element<HTMLDialogElement>('pdf-terms-dialog');
let pdfConfirmedTerms:ConfirmedPdfTerm[]=[],pdfTermCandidates:PdfTermCandidate[]=[];
let pdfTermPreview:{block:PdfDocumentTranslationRuntimeBlock;stamp:string;value:PdfCorrectionValue}|undefined;
const termCandidateSelect=element<HTMLSelectElement>('pdf-terms-candidate');
const termFrom=element<HTMLInputElement>('pdf-terms-from'),termTo=element<HTMLInputElement>('pdf-terms-to');
const termApply=element<HTMLButtonElement>('pdf-terms-apply'),termStatus=element<HTMLElement>('pdf-terms-status');
const pdfGlossaryDocumentId=()=>currentPdfContentFingerprint?documentIdentity({pageUrl:'',documentId:`pdf-content:${currentPdfContentFingerprint}`}).documentId:undefined;
const pdfGlossaryLocator=()=>pdfGlossaryDocumentId()?{glossaryDocumentId:pdfGlossaryDocumentId()!}:{};
const termLocator=()=>({...pdfGlossaryLocator(),pageUrl:currentSourceUrl??location.href,
  ...(currentReadingIdentity?{documentId:currentReadingIdentity}:{}),
  ...(currentSourceLabel?{sourceLabel:currentSourceLabel}:{})});
// Project membership only matters for confirming or borrowing a term. Keep
// the retained key out of routine reading, search and formula repair requests.
const paperTermLocator=()=>{
  const descriptor=currentPdfDocumentTranslationSessionContext()?.descriptor;
  return {...termLocator(),...(descriptor?{pdfLibraryId:retainedDocumentId('pdf',descriptor)}:{})};
};
function termSourceContext(source?:string):TermSource{
  const identity=documentIdentity(termLocator());
  const matches=source ? pdfDocumentTranslationBlocksState.filter(block =>
    block.included && !block.referencePreserved && containsPdfTerm(pdfTermProse({translatedText:block.text}), source)
  ) : [];
  const title=(pdfDocumentTranslationBlocksState.find(block=>block.paperRole==='title')?.text||currentPdfCitation.title||currentSourceLabel||t('当前 PDF 文档')).trim().slice(0,160);
  const sourceUrl=termSourceUrl(currentSourceUrl);
  return {documentId:identity.documentId,title,...(sourceUrl?{sourceUrl}:{}),...(matches.length===1?{pageNumber:matches[0]!.pageNumber}:{})};
}
function termTargetLanguage(){const language=pdfDocumentTranslationSettings.targetLanguage;if(!isSupportedTargetLanguage(language))throw new Error('当前目标语言不支持术语复用。');return language}
const pdfCorrectionSuggestions=document.createElement('details');pdfCorrectionSuggestions.id='pdf-correction-term-suggestions';pdfCorrectionSuggestions.hidden=true;
const pdfCorrectionSummary=document.createElement('summary'),pdfCorrectionList=document.createElement('div');pdfCorrectionSuggestions.append(pdfCorrectionSummary,pdfCorrectionList);element<HTMLElement>('pdf-terms-manage').after(pdfCorrectionSuggestions);
const pdfTermReuse=bindPdfTermReuse({locator:termLocator,paperLocator:paperTermLocator,context:termSourceContext,language:termTargetLanguage,
  matchProse:()=>pdfProseMatcher(pdfDocumentTranslationBlocksState),
  evidenceText:()=>pdfDocumentTranslationBlocksState.map(block=>block.text).join('\n').slice(0,6000),
  onGlossaryChange:renderPdfCorrectionSuggestions,onMemory:(memory,passive)=>{pdfConfirmedTerms=memory.confirmedTerms.filter(term=>termAppliesToLanguage(term,termTargetLanguage()));if(pdfSearchController.hasActiveQuery())pdfSearchController.updateMatches(true);if(passive)renderPdfCorrectionSuggestions();else refreshPdfTermCandidates()}});
function renderPdfCorrectionSuggestions():void{
  if(pdfTermReuse.hintsPending()){pdfCorrectionSuggestions.hidden=true;pdfCorrectionList.replaceChildren();return}
  if(pdfTermReuse.hintsUnavailable()){if(pdfTermReuse.schemeUnavailable()){pdfCorrectionSuggestions.hidden=true;pdfCorrectionList.replaceChildren();return}pdfCorrectionSuggestions.hidden=false;pdfCorrectionSummary.textContent=t('术语建议暂不可用');renderCorrectionTermReadFailure(pdfCorrectionList,()=>pdfTermReuse.retryTerms());return}
  const suggestions=pdfDocumentTranslationBlocksState.flatMap(block=>{
    if(block.status!=='done'||block.referencePreserved)return [];
    return paragraphCorrectionTerms(block.text,{...block,translatedText:block.translatedText??''},[...pdfConfirmedTerms,...pdfTermReuse.termHints()]).map(item=>({...item,context:msg`第 ${block.pageNumber} 页 · ${block.text.slice(0,180)}`}));
  });
  const unique=deduplicateCorrectionTerms(suggestions,[...pdfConfirmedTerms,...pdfTermReuse.currentTerms()]).slice(0,20);
  pdfCorrectionSuggestions.hidden=!unique.length;pdfCorrectionSummary.textContent=msg`从人工修正整理（${unique.length}）`;
  renderCorrectionTermSuggestions(pdfCorrectionList,unique,item=>{
    const form=element<HTMLFormElement>('pdf-terms-add');if(form.querySelector<HTMLButtonElement>('button')!.disabled)return;
    const source=element<HTMLInputElement>('pdf-term-source'),target=element<HTMLInputElement>('pdf-term-target');
    element<HTMLDetailsElement>('pdf-terms-manage').open=true;
    if((source.value.trim()&&source.value!==item.source)||(target.value.trim()&&target.value!==item.target)){termStatus.textContent=t('已有词条草稿已保留，请先处理当前输入。');source.focus();return}
    source.value=item.source;target.value=item.target;source.dispatchEvent(new Event('input',{bubbles:true}));target.dispatchEvent(new Event('input',{bubbles:true}));termStatus.textContent=t('词条已填入，点击“保存词条”后用于本文。');target.focus();
  });
}
function resetPdfTermPreview():void{pdfTermPreview=undefined;termApply.textContent=t('预览修改');element<HTMLElement>('pdf-terms-preview').hidden=true}
function renderPdfTermCandidate():void{
  resetPdfTermPreview();termStatus.textContent='';delete termStatus.dataset.state;
  const candidate=pdfTermCandidates[Number(termCandidateSelect.value)],block=candidate&&pdfDocumentTranslationBlocksState.find(block=>block.id===candidate.blockId);
  const current=element<HTMLElement>('pdf-terms-current');current.replaceChildren();
  termApply.disabled=!candidate||candidate.protected;element<HTMLElement>('pdf-terms-edit').hidden=!candidate||candidate.protected;
  element<HTMLElement>('pdf-terms-explanation').textContent=candidate?msg`约定译法：${candidate.source} → ${candidate.target}。本段未找到约定译法，请结合原文判断。${candidate.protected?t('本段已人工校订，默认保留。'):''}`:pdfConfirmedTerms.length?t('未发现缺少约定译法的已完成段落。这不代表全篇语义已通过核验。'):t('尚无已确认术语，请先添加本文词条。');
  element<HTMLElement>('pdf-terms-context').textContent=candidate?.context??'';
  if(block?.translatedText){if(block.formulaDocument)void renderFormulaDocument(current,block.formulaDocument,true);else void renderTranslationContent(current,block.translatedText,true)}
  termFrom.value=candidate&&block?.translatedText?.toLocaleLowerCase().includes(candidate.source.toLocaleLowerCase())?candidate.source:'';termTo.value=candidate?.target??'';
  termFrom.dataset.initialValue=termFrom.value;termTo.dataset.initialValue=termTo.value;
}
function refreshPdfTermCandidates():void{
  const draft={from:termFrom.value,to:termTo.value,candidate:pdfTermCandidates[Number(termCandidateSelect.value)]},dirty=draft.from!==(termFrom.dataset.initialValue??'')||draft.to!==(termTo.dataset.initialValue??'');
  pdfTermCandidates=checkPdfTermConsistency(pdfDocumentTranslationBlocksState.map(block=>({...block,translatedText:block.translatedText??''})),pdfConfirmedTerms);
  termCandidateSelect.replaceChildren(...pdfTermCandidates.map((candidate,index)=>{const option=document.createElement('option');option.value=String(index);const block=pdfDocumentTranslationBlocksState.find(block=>block.id===candidate.blockId);option.textContent=msg`第 ${block?.pageNumber} 页 · ${candidate.source}${candidate.protected?t(' · 已校订'):''}`;return option}));
  termCandidateSelect.disabled=!pdfTermCandidates.length;
  renderPdfTermCandidate();
  if(dirty){const index=pdfTermCandidates.findIndex(c=>c.blockId===draft.candidate?.blockId&&c.source===draft.candidate.source&&c.target===draft.candidate.target);if(index>=0){termCandidateSelect.value=String(index);renderPdfTermCandidate()}else termApply.disabled=true;termFrom.value=draft.from;termTo.value=draft.to}
  renderPdfCorrectionSuggestions();
  termStatus.textContent=dirty?t('已有段落替换草稿已保留，请重新预览后再应用。'):pdfTermCandidates.length?msg`${pdfTermCandidates.length===200?t('前 '):''}${pdfTermCandidates.length} 处候选 · 仅检查已完成且有原文的段落`:t('本地检查完成，未调用翻译接口。');
}
async function openPdfTermsDialog(throwReadFailure=false):Promise<boolean>{
  documentTranslationCopyMenu.open=false;const epoch=documentEpoch;
  if(!pdfDocument||['running','preparing'].includes(pdfDocumentTranslationPhase))return false;
  let response:import('../../core/messaging/messages').DocumentMemoryResponse;
  try{response=await browser.runtime.sendMessage({type:'GET_DOCUMENT_MEMORY',payload:termLocator()} satisfies RuntimeMessage) as import('../../core/messaging/messages').DocumentMemoryResponse;if(!response.ok)throw new Error('local term read failed')}catch{if(throwReadFailure)throw new Error('暂时无法读取本文术语，请稍后重试；译文和草稿保留。');if(epoch===documentEpoch)showPdfCorrectionFollowup(t('暂时无法读取本文术语，请稍后重试；译文和草稿保留。'),()=>void openPdfTermsDialog(),t('重试读取'));return false}if(epoch!==documentEpoch)return false;
  pdfConfirmedTerms=response.data.memory.confirmedTerms.filter(term=>termAppliesToLanguage(term,termTargetLanguage()));pdfTermReuse.reset(response.data.memory);element<HTMLDetailsElement>('pdf-terms-manage').open=!pdfConfirmedTerms.length;refreshPdfTermCandidates();
  if(!pdfTermsDialog.open)pdfTermsDialog.showModal();return true;
}
element<HTMLButtonElement>('pdf-document-terms').addEventListener('click',()=>{void openPdfTermsDialog().catch(error=>showNotice(error instanceof Error?error.message:t('术语检查暂不可用。'),{tone:'error'}))});
let pdfPreparedTermContext:{documentId:string;language:string;onSaved?:(source:string,target:string)=>void}|undefined;
for(const id of ['pdf-term-source','pdf-term-target'])element<HTMLInputElement>(id).addEventListener('input',()=>{if(!element<HTMLInputElement>('pdf-term-source').value&&!element<HTMLInputElement>('pdf-term-target').value)pdfPreparedTermContext=undefined});
async function preparePdfCorrectionTerm(item:CorrectionTermSuggestion,current:()=>boolean,onSaved?:(source:string,target:string)=>void):Promise<void>{
  if(!current()||activeParagraphEdit||element<HTMLFormElement>('pdf-terms-add').querySelector<HTMLButtonElement>('button')!.disabled)return;
  if(!await openPdfTermsDialog(true)||!current())return;
  const source=element<HTMLInputElement>('pdf-term-source'),target=element<HTMLInputElement>('pdf-term-target');element<HTMLDetailsElement>('pdf-terms-manage').open=true;
  if(source.value.trim()||target.value.trim()){
    if(source.value!==item.source||target.value!==item.target){termStatus.textContent=t('已有词条草稿已保留，请先处理当前输入，再返回填入修正词条。');source.focus();return}
  }
  source.value=item.source;target.value=item.target;pdfPreparedTermContext={documentId:documentIdentity(termLocator()).documentId,language:termTargetLanguage(),...(onSaved?{onSaved:(source,target)=>{if(normalizeGlossaryTermKey(source)===normalizeGlossaryTermKey(item.source))onSaved(source,target)}}:{})};source.dispatchEvent(new Event('input',{bubbles:true}));target.dispatchEvent(new Event('input',{bubbles:true}));termStatus.textContent=t('词条已填入，点击“保存词条”后用于本文。');target.focus();
}
function confirmPdfTermReplacement(source:string,oldTarget:string,newTarget:string):Promise<boolean>{
  return new Promise(resolve=>{const dialog=document.createElement('dialog'),heading=document.createElement('h2'),intro=document.createElement('p'),previous=document.createElement('p'),next=document.createElement('p'),actions=document.createElement('div'),cancel=document.createElement('button'),confirm=document.createElement('button');dialog.className='citation-export-dialog';dialog.ariaLabel=t('更新本文词条');heading.textContent=t('更新本文词条');intro.textContent=t('本文已有同名词条。确认后用于后续翻译，旧译文和人工修正保留。');previous.textContent=`${t('当前词条')}：${source} → ${oldTarget}`;next.textContent=`${t('建议词条')}：${source} → ${newTarget}`;previous.ariaLabel=t('当前词条');next.ariaLabel=t('建议词条');actions.className='support-task-actions';cancel.type=confirm.type='button';cancel.textContent=t('取消');confirm.textContent=t('确认更新');confirm.className='primary';actions.append(cancel,confirm);layoutTaskDialog(dialog,heading,[intro,previous,next],actions);document.body.append(dialog);let accepted=false;cancel.addEventListener('click',()=>dialog.close());confirm.addEventListener('click',()=>{accepted=true;dialog.close()});dialog.addEventListener('close',()=>{dialog.remove();resolve(accepted)},{once:true});dialog.showModal();cancel.focus();});
}
element<HTMLButtonElement>('pdf-terms-close').addEventListener('click',()=>pdfTermsDialog.close());
termCandidateSelect.addEventListener('change',renderPdfTermCandidate);
termFrom.addEventListener('input',resetPdfTermPreview);termTo.addEventListener('input',resetPdfTermPreview);
element<HTMLFormElement>('pdf-terms-add').addEventListener('submit',event=>{event.preventDefault();void(async()=>{
  const epoch=documentEpoch,form=element<HTMLFormElement>('pdf-terms-add'),button=form.querySelector('button')!;if(button.disabled)return;button.disabled=true;
  try{const sourceInput=element<HTMLInputElement>('pdf-term-source'),targetInput=element<HTMLInputElement>('pdf-term-target'),source=sourceInput.value,target=targetInput.value,context=termSourceContext(source),locator=paperTermLocator(),language=termTargetLanguage();
    if(pdfPreparedTermContext&&(pdfPreparedTermContext.documentId!==documentIdentity(locator).documentId||pdfPreparedTermContext.language!==language))throw new Error('修正词条的文档或语言已变化，草稿保留；请重新准备词条。');
    const latest=await browser.runtime.sendMessage({type:'GET_DOCUMENT_MEMORY',payload:locator} satisfies RuntimeMessage) as import('../../core/messaging/messages').DocumentMemoryResponse;
    if(!latest.ok)throw new Error('暂时无法读取本文术语，请稍后重试；译文和草稿保留。');if(epoch!==documentEpoch||language!==termTargetLanguage())throw new Error('本文术语上下文已变化，草稿保留，请重新核对。');
    const existing=latest.data.memory.confirmedTerms.find(term=>normalizeGlossaryTermKey(term.source)===normalizeGlossaryTermKey(source));
    if(existing?.target===target.trim()&&termAppliesToLanguage(existing,language)){pdfPreparedTermContext?.onSaved?.(existing.source,existing.target);termStatus.textContent=t('本文已有相同词条，未重复保存；草稿保留。');return}
    if(existing&&!await confirmPdfTermReplacement(source,existing.target,target))return;
    if(epoch!==documentEpoch||language!==termTargetLanguage())throw new Error('本文术语上下文已变化，草稿保留，请重新核对。');
    const response=await browser.runtime.sendMessage({type:'UPSERT_DOCUMENT_TERM',payload:{...locator,term:{source,target,expectedVersion:documentTermVersion(existing),provenance:{origin:context,confirmed:{...context,targetLanguage:language,at:Date.now()}}}}} satisfies RuntimeMessage) as import('../../core/messaging/messages').DocumentMemoryResponse;
    if(!response.ok)throw new Error(response.error.message);if(epoch!==documentEpoch)return;
    const savedTerm=response.data.memory.confirmedTerms.find(term=>normalizeGlossaryTermKey(term.source)===normalizeGlossaryTermKey(source));if(savedTerm)pdfPreparedTermContext?.onSaved?.(savedTerm.source,savedTerm.target);
    const continued=sourceInput.value!==source||targetInput.value!==target;
    pdfConfirmedTerms=response.data.memory.confirmedTerms.filter(term=>termAppliesToLanguage(term,termTargetLanguage()));pdfTermReuse.update(response.data.memory);if(!continued){form.reset();pdfPreparedTermContext=undefined}refreshPdfTermCandidates();
    termStatus.dataset.state='saved';termStatus.textContent=t(continued?'已保存提交时的本文术语，后续输入仍在草稿中。':'本文术语已保存；旧译文和人工修正保留。');if(!continued&&pdfTermsDialog.open)sourceInput.focus({preventScroll:true});
  }finally{button.disabled=false}
})().catch(error=>{delete termStatus.dataset.state;termStatus.textContent=error instanceof Error?error.message:t('词条保存失败。')})});
termApply.addEventListener('click',()=>{void(async()=>{
  const candidate=pdfTermCandidates[Number(termCandidateSelect.value)],block=candidate&&pdfDocumentTranslationBlocksState.find(block=>block.id===candidate.blockId);
  if(!block||candidate.protected||block.manualCorrection||block.status!=='done'||!pdfDocument)throw new Error('这段译文已变化，请重新检查。');
  if(!pdfTermPreview){
    const value=previewPdfTermCorrection(pdfParagraphValue(block),termFrom.value.trim(),termTo.value.trim());
    pdfTermPreview={block,stamp:pdfParagraphStamp(block),value};const preview=element<HTMLElement>('pdf-terms-preview');preview.hidden=false;
    const content=preview.querySelector<HTMLElement>('div')!;content.replaceChildren();if(value.formulaDocument)await renderFormulaDocument(content,value.formulaDocument,true);else await renderTranslationContent(content,value.translatedText,true);
    termApply.textContent=t('应用到本段');termStatus.textContent=t('仅替换本段可编辑文字；公式与命令保持不变。');return;
  }
  const edit=pdfTermPreview;if(edit.block!==block||edit.stamp!==pdfParagraphStamp(block))throw new Error('本段已变化，请重新预览。');
  termApply.disabled=true;
  try{
    await sendPdfDocumentBackgroundControl('dispose');await pdfDocumentBackgroundSnapshotQueue;
    if(edit.stamp!==pdfParagraphStamp(block))throw new Error('本段已变化，请重新预览。');
    const before=pdfParagraphHistoryValue(block);
    applyPdfParagraphValue(block,withParagraphHistory(before,{...paragraphValue({...before,...edit.value}),manualCorrection:true},'correction'));delete block.reviewConfirmation;
    if(!await persistPdfDocumentTranslationSession(pdfDocumentTranslationBlocksState.filter(block=>block.status==='done'),true)){applyPdfParagraphValue(block,before);throw new Error('修正保存失败，旧译文已保留。')}
    lastParagraphCorrection=undefined;renderPdfDocumentTranslationBlock(block);syncPdfDocumentTranslationUi();refreshPdfTermCandidates();termStatus.textContent=t('本段修正已保存，可在校订历史中恢复。');
  }finally{termApply.disabled=!pdfTermCandidates.length||Boolean(pdfTermCandidates[Number(termCandidateSelect.value)]?.protected)}
})().catch(error=>{delete termStatus.dataset.state;termStatus.textContent=error instanceof Error?error.message:t('术语修正失败。');resetPdfTermPreview()})});
const pdfHistoryParagraph=element<HTMLSelectElement>('pdf-history-paragraph');
const pdfHistoryVersion=element<HTMLSelectElement>('pdf-history-version');
let pdfHistoryRestoreRequest:object|undefined;
let pdfHistoryViewRevision=0;
function selectedPdfHistoryBlock(){return pdfDocumentTranslationBlocksState.find(block=>block.sessionSignature===pdfHistoryParagraph.value)}
function renderPdfHistoryVersion():void{
  const block=selectedPdfHistoryBlock(),version=block?.revisions?.find(item=>item.id===pdfHistoryVersion.value);
  renderPdfRevisionCapacity(block,'pdf-history');
  const current=element<HTMLElement>('pdf-history-current'),previous=element<HTMLElement>('pdf-history-previous');
  current.replaceChildren();previous.replaceChildren();
  if(block?.translatedText){if(block.formulaDocument)void renderFormulaDocument(current,block.formulaDocument,true);else void renderTranslationContent(current,block.translatedText,true)}
  if(version){if(version.reason==='unaccepted')previous.textContent=version.formulaDocument?formulaDocumentText(version.formulaDocument):version.translatedText;else if(version.formulaDocument)void renderFormulaDocument(previous,version.formulaDocument,true);else void renderTranslationContent(previous,version.translatedText,true)}
  element<HTMLElement>('pdf-history-status').textContent=version?.reason==='unaccepted'?msg`未采用的新结果：${version.formulaReviewMessage??version.visualFallbackMessage??t('尚未通过校验')}。旧稿仍保留。`:version?.formulaReviewMessage??version?.visualFallbackMessage??t('恢复只影响本段；当前版本也会保留在历史中。');
  pdfHistoryParagraph.disabled=pdfHistoryVersion.disabled=Boolean(pdfHistoryRestoreRequest);
  element<HTMLButtonElement>('pdf-history-restore').disabled=Boolean(pdfHistoryRestoreRequest)||!version||version.reason==='unaccepted';
  if(pdfHistoryRestoreRequest)element<HTMLElement>('pdf-history-status').textContent=t('正在恢复，请稍候…');
}
function renderPdfHistoryParagraph(preferredVersion?:string):void{
  const labels={correction:t('修正前'),translation:t('重译前'),restore:t('恢复前'),unaccepted:t('未采用 · 待核对'),import:t('导入时保留的版本')};
  pdfHistoryVersion.replaceChildren(...(selectedPdfHistoryBlock()?.revisions??[]).map(version=>{const option=document.createElement('option');option.value=version.id;option.textContent=`${labels[version.reason]} · ${new Date(version.createdAt).toLocaleString()}`;return option}));
  if(preferredVersion&&[...pdfHistoryVersion.options].some(option=>option.value===preferredVersion))pdfHistoryVersion.value=preferredVersion;
  renderPdfHistoryVersion();
}
element<HTMLButtonElement>('pdf-document-history').addEventListener('click',()=>{
  pdfHistoryViewRevision++;
  documentTranslationCopyMenu.open=false;
  pdfHistoryParagraph.replaceChildren(...pdfDocumentTranslationBlocksState.filter(block=>block.revisions?.length).map(block=>{const option=document.createElement('option');option.value=block.sessionSignature;option.textContent=`${block.omitReadingMetadata?t('已保存段落'):msg`第 ${block.pageNumber} 页`} · ${block.translatedText?.replace(/\s+/gu,' ').slice(0,48)}`;return option}));
  renderPdfHistoryParagraph();pdfHistoryDialog.showModal();
});
pdfHistoryParagraph.addEventListener('change',()=>renderPdfHistoryParagraph());pdfHistoryVersion.addEventListener('change',renderPdfHistoryVersion);
element<HTMLButtonElement>('pdf-history-close').addEventListener('click',()=>pdfHistoryDialog.close());
element<HTMLButtonElement>('pdf-history-restore').addEventListener('click',()=>{void(async()=>{
  const block=selectedPdfHistoryBlock(),versionId=pdfHistoryVersion.value;
  if(pdfHistoryRestoreRequest||!block||!block.revisions?.some(item=>item.id===versionId&&item.reason!=='unaccepted'))return;
  const request={},epoch=documentEpoch,viewRevision=pdfHistoryViewRevision;
  const current=()=>epoch===documentEpoch&&pdfDocumentTranslationBlocksState.includes(block);
  const before=pdfParagraphHistoryValue(block),stamp=pdfParagraphStamp(block);
  pdfHistoryRestoreRequest=request;renderPdfHistoryVersion();
  let failure:string|undefined;
  try{
    await sendPdfDocumentBackgroundControl('dispose');await pdfDocumentBackgroundSnapshotQueue;
    if(!current())return;
    if(stamp!==pdfParagraphStamp(block))throw new Error('本段已变化，请重新打开历史。');
    applyPdfParagraphValue(block,restoredParagraphRevision(before,versionId));block.status='done';
    if(!await persistPdfDocumentTranslationSession(pdfDocumentTranslationBlocksState,true)){applyPdfParagraphValue(block,before);throw new Error('恢复未能保存，当前译文已保留。')}
    if(!current())return;
    lastParagraphCorrection=undefined;renderPdfDocumentTranslationBlock(block);syncPdfDocumentTranslationUi();
    if(viewRevision===pdfHistoryViewRevision)pdfHistoryDialog.close();
    showPdfParagraphSaveScope();
  }catch(error){failure=error instanceof Error?error.message:t('恢复失败，当前译文已保留。')}
  finally{
    if(pdfHistoryRestoreRequest===request){
      pdfHistoryRestoreRequest=undefined;
      if(current()){
        renderPdfHistoryParagraph(pdfHistoryVersion.value);
        if(failure)element<HTMLElement>('pdf-history-status').textContent=failure;
      }
    }
  }
})()});
const paragraphEditor=element<HTMLDialogElement>('pdf-paragraph-editor');
async function suggestPdfCorrectionFollowup(origin:PdfDocumentTranslationRuntimeBlock,before:PdfCorrectionValue):Promise<void>{
  const epoch=documentEpoch,stamp=pdfParagraphStamp(origin);
  const currentOrigin=()=>epoch===documentEpoch&&stamp===pdfParagraphStamp(origin);
  try{
    const terms=await pdfAssistTerms();if(!currentOrigin())return;
    const suggestions=deduplicateCorrectionTerms(correctionTermSuggestions(origin.text,before.formulaDocument?.translationTemplate??before.translatedText,origin.formulaDocument?.translationTemplate??origin.translatedText??'',terms),[]);
    const findRelated=(items:readonly CorrectionTermSuggestion[]) => {
      if (!items.length) return [];
      const prose = pdfDocumentTranslationBlocksState
        .filter(b=>b!==origin&&b.included&&b.status==='done'&&!b.referencePreserved)
        .map(block=>({block, source:pdfTermProse({translatedText:block.text}), target:pdfTermProse(pdfParagraphValue(block))}));
      return items.flatMap(term => prose
        .filter(({source,target})=>containsPdfTerm(source,term.source)&&!containsPdfTerm(target,term.target))
        .map(({block})=>({term,block})));
    };
    const related=findRelated(suggestions);if(!suggestions.length)return;
    showPdfCorrectionFollowup(related.length?msg`本篇另有 ${related.length} 处相关用法，可检查是否统一。`:t('修正可整理为本文术语，供后续翻译使用。'),()=>{
      if(!currentOrigin()){pdfCorrectionFollowup.hidden=true;return}
      if(!related.length&&suggestions.length===1){const prepare=()=>void preparePdfCorrectionTerm(suggestions[0]!,currentOrigin,()=>{pdfCorrectionFollowup.hidden=true}).catch(e=>showPdfCorrectionFollowup(localizeErrorMessage(e instanceof Error?e.message:String(e)),prepare,t('重试读取')));prepare();return}
      const dialog=document.createElement('dialog'),title=document.createElement('h2'),intro=document.createElement('p'),list=document.createElement('div'),status=document.createElement('p'),actions=document.createElement('div'),close=document.createElement('button'),recheck=document.createElement('button');
      dialog.className='citation-export-dialog';dialog.ariaLabel=title.textContent=t(related.length?'检查相关用法':'存为本文术语');intro.textContent=t('相关用法不一定需要统一。逐处预览后保存，已人工校订的段落保留。');status.role='status';actions.className='support-task-actions';close.type=recheck.type='button';close.textContent=t('关闭');recheck.textContent=t('重新检查');recheck.hidden=true;actions.append(recheck,close);
      let busy=false,checking=false,stale=false,observation=0,closed=false;
      const wordViews=new Map<string,{item:CorrectionTermSuggestion;pair:HTMLElement;button:HTMLButtonElement;saved:boolean}>();
      const rowViews=new Map<string,{block:PdfDocumentTranslationRuntimeBlock;source:string;update:(term:CorrectionTermSuggestion)=>void;invalidate:()=>void;sync:()=>void}>();
      const keyOf=(source:string)=>normalizeGlossaryTermKey(source);
      function sync(){close.disabled=busy;recheck.hidden=!stale;recheck.disabled=busy||checking;for(const row of rowViews.values())row.sync();for(const view of wordViews.values())view.button.disabled=busy||checking||view.saved}
      function markStale(){observation++;stale=true;for(const row of rowViews.values())row.invalidate();status.textContent=t('本文术语已变化，可在此重新检查相关用法。');sync()}
      for(const proposal of suggestions){
        const item={...proposal},row=document.createElement('div'),pair=document.createElement('span'),button=document.createElement('button');row.className='pdf-related-term';pair.textContent=`${item.source} → ${item.target}`;button.type='button';button.textContent=t('存为本文术语');row.append(pair,button);list.append(row);const view={item,pair,button,saved:false};wordViews.set(keyOf(item.source),view);
        button.addEventListener('click',()=>{if(busy||checking)return;if(!currentOrigin()){status.textContent=t('本段已变化，请重新检查相关用法。');return}button.disabled=true;
          void preparePdfCorrectionTerm(item,currentOrigin,(source,target)=>{if(closed||!currentOrigin())return;view.item.target=target;pair.textContent=`${source} → ${target}`;view.saved=true;button.textContent=t('已保存本文术语');pdfCorrectionFollowup.hidden=true;markStale()}).catch(e=>{status.textContent=localizeErrorMessage(e instanceof Error?e.message:String(e))}).finally(sync);
        });
      }
      function addRow(proposal:CorrectionTermSuggestion,block:PdfDocumentTranslationRuntimeBlock){
        const key=JSON.stringify([block.sessionSignature,keyOf(proposal.source)]),existing=rowViews.get(key);if(existing){existing.update(proposal);return}if(rowViews.size>=20)return;
        const section=document.createElement('details'),heading=document.createElement('summary'),source=document.createElement('p'),preview=document.createElement('p'),button=document.createElement('button');button.type='button';preview.style.whiteSpace='pre-wrap';section.append(heading,source,preview,button);list.append(section);
        let term={...proposal},blockStamp=pdfParagraphStamp(block),beforeValue=pdfParagraphValue(block),confirmation=block.reviewConfirmation,snapshot:PdfRepairStorageSnapshot|undefined;
        const satisfied=()=>containsPdfTerm(pdfTermProse(pdfParagraphValue(block)),term.target);
        const syncRow=()=>{button.disabled=busy||checking||stale||pdfRepairStorageUncertain||Boolean(block.manualCorrection||block.formulaReviewDraft)||satisfied()||button.dataset.saved==='true'};
        const update=(next:CorrectionTermSuggestion)=>{term={...next};snapshot=undefined;blockStamp=pdfParagraphStamp(block);beforeValue=pdfParagraphValue(block);confirmation=block.reviewConfirmation;heading.textContent=msg`第 ${block.pageNumber} 页 · ${term.source} → ${term.target}${block.manualCorrection?t(' · 已校订'):''}`;source.textContent=block.text;preview.textContent=block.formulaDocument?formulaDocumentText(block.formulaDocument):block.translatedText??'';button.textContent=t(button.dataset.saved==='true'?'已保存':satisfied()?'已符合本文术语':'预览修改');syncRow()};
        const invalidate=()=>{snapshot=undefined;if(button.dataset.saved!=='true')button.textContent=t('预览修改')};rowViews.set(key,{block,source:keyOf(term.source),update,invalidate,sync:syncRow});update(term);
        button.addEventListener('click',()=>{if(busy||checking||stale||pdfRepairStorageUncertain||activeParagraphEdit)return;const context=pdfDocumentTranslationSessionContext,fingerprint=currentPdfContentFingerprint;
          const current=()=>!closed&&!stale&&currentOrigin()&&blockStamp===pdfParagraphStamp(block)&&pdfDocumentTranslationBlocksState.includes(block)&&!activeParagraphEdit;
          if(!context||!fingerprint||!current()){status.textContent=t('本段已变化，请重新检查相关用法。');return}busy=true;sync();
          void(async()=>{
            if(!snapshot){const expected=pdfDocumentTranslationSessionUpdate(context,[block]).blocks?.[0];if(!expected)return;const next=await capturePdfRepairStorage(context.descriptor,context.behaviorKey,block.sessionSignature,expected,pdfDocumentTranslationRetainedLocally,fingerprint);if(!current())throw new Error('本段已变化，请重新检查相关用法。');
              const memories=next.termsRaw as Record<string,Pick<import('../../core/document/document-memory-repository').DocumentMemorySnapshot,'confirmedTerms'>>|undefined;
              const confirmed=memories?.[documentIdentity(termLocator()).documentId]?.confirmedTerms?.find(item=>keyOf(item.source)===keyOf(term.source));
              if(confirmed&&confirmed.target!==term.previousTarget&&confirmed.target!==term.target){markStale();throw new Error('本文词条已有其他译法，请在此重新检查相关用法。')}
              const value=previewPdfTermCorrection(pdfParagraphValue(block),term.previousTarget,term.target);preview.textContent=`${t('修改前')}：${block.formulaDocument?formulaDocumentText(block.formulaDocument):block.translatedText}\n\n${t('修改后')}：${value.formulaDocument?formulaDocumentText(value.formulaDocument):value.translatedText}`;snapshot=next;button.textContent=t('保存本段');status.textContent=t('仅替换本段可编辑文字；公式与命令保持不变。');return;
            }
            pdfRepairContinuationActive=true;const saved=await commitPdfTermCorrection(snapshot,term.previousTarget,term.target,current);
            if(saved.status==='uncertain'){pdfRepairStorageUncertain=true;pdfUncertainRepairDocuments.set(fingerprint,block.sessionSignature);throw new Error('保存中断，存储状态暂不确定；请核对保存状态，勿重复操作。')}
            if(saved.status!=='saved')throw new Error(saved.status==='conflict'?'本段已在其他窗口变化，请重新打开核对。':'修正保存失败，旧译文已保留。');
            applyPdfParagraphValue(block,saved.block);renderPdfDocumentTranslationBlock(block);button.textContent=t('已保存');button.dataset.saved='true';pdfCorrectionFollowup.hidden=true;lastParagraphCorrection={block,stamp:pdfParagraphStamp(block),before:beforeValue,...(confirmation?{confirmation}:{}),documentSessionId:currentDocumentSessionId};status.textContent=t('本段修正已保存，可在校订历史中恢复。');
          })().catch(e=>{snapshot=undefined;button.textContent=t('预览修改');status.textContent=localizeErrorMessage(e instanceof Error?e.message:String(e))}).finally(()=>{busy=false;pdfRepairContinuationActive=false;sync();syncPdfDocumentTranslationUi()});
        });
      }
      for(const {term,block} of related.slice(0,20))addRow(term,block);
      const limit=document.createElement('p');limit.textContent=t('仅列出前 20 处相关用法。');limit.hidden=related.length<=20;list.append(limit);
      recheck.addEventListener('click',()=>{if(busy||checking)return;if(!currentOrigin()){status.textContent=t('本段已变化，请重新打开核对。');return}const version=observation,scroll=dialog.querySelector<HTMLElement>('.pi-task-body')!.scrollTop;checking=true;sync();
        void(async()=>{const response=await browser.runtime.sendMessage({type:'GET_DOCUMENT_MEMORY',payload:termLocator()} satisfies RuntimeMessage) as import('../../core/messaging/messages').DocumentMemoryResponse;
          if(closed)return;if(!response.ok)throw new Error('暂时无法读取本文术语，请稍后重试；译文和草稿保留。');if(!currentOrigin()||version!==observation)throw new Error('本文术语再次变化，请重新检查。');
          const confirmed=response.data.memory.confirmedTerms.filter(term=>termAppliesToLanguage(term,termTargetLanguage()));const latest=suggestions.map(base=>{const term=confirmed.find(t=>keyOf(t.source)===keyOf(base.source));const view=wordViews.get(keyOf(base.source))!;view.item.target=term&&(view.saved||term.target!==base.previousTarget||term.target===base.target)?term.target:base.target;view.saved=Boolean(term&&term.target===view.item.target);view.pair.textContent=`${base.source} → ${view.item.target}`;view.button.textContent=t(view.saved?'已保存本文术语':'存为本文术语');return {...base,target:view.item.target}});
          stale=false;for(const row of rowViews.values()){const term=latest.find(t=>keyOf(t.source)===row.source);if(term)row.update(term)}
          // Existing DOM nodes are reused so open previews and list position survive.
          const matches=findRelated(latest);for(const {term,block} of matches.slice(0,20))addRow(term,block);list.append(limit);limit.hidden=matches.length<=20;status.textContent=t('已按最新本文术语重新检查，逐处预览后再保存。');dialog.querySelector<HTMLElement>('.pi-task-body')!.scrollTop=scroll;
        })().catch(e=>{if(!closed)status.textContent=localizeErrorMessage(e instanceof Error?e.message:String(e))}).finally(()=>{checking=false;if(!closed)sync()});
      });
      const termsChanged=(changes:Record<string,unknown>,area:string)=>{if(area==='local'&&(changes.documentTranslationMemoryV1||changes.extensionSettings)&&!closed)markStale()};browser.storage.onChanged.addListener(termsChanged);
      layoutTaskDialog(dialog,title,[intro,list],actions,status);document.body.append(dialog);close.addEventListener('click',()=>dialog.close());dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});dialog.addEventListener('close',()=>{closed=true;observation++;browser.storage.onChanged.removeListener(termsChanged);dialog.remove()},{once:true});dialog.showModal();close.focus();sync();
    },related.length?t('检查相关用法'):t('存为本文术语'));
  }catch{if(currentOrigin()){showPdfCorrectionFollowup(t('修正已保存，暂时无法读取相关术语。'),()=>void suggestPdfCorrectionFollowup(origin,before));pdfCorrectionFollowup.querySelector('button')!.textContent=t('重试读取')}}
}
function renderPdfRevisionCapacity(block:PdfDocumentTranslationRuntimeBlock|undefined,prefix:'pdf-paragraph-editor'|'pdf-history'):void{
  const count=block?.revisions?.length??0,note=element<HTMLElement>(`${prefix}-capacity`),button=element<HTMLButtonElement>(`${prefix}-backup`);
  note.hidden=button.hidden=count<MAX_PDF_PARAGRAPH_REVISIONS*.8;
  if(!note.hidden){
    if(prefix==='pdf-paragraph-editor'){
      note.querySelector('summary')!.textContent=count>=MAX_PDF_PARAGRAPH_REVISIONS?msg`修订已满 · ${count}/50 条`:msg`修订接近上限 · ${count}/50 条`;
      note.querySelector('p')!.textContent=t('已有修订会保留，满额后暂停新写入。备份不释放空间，也不包含未归档的会话版本和未保存草稿。');
    }else note.textContent=msg`本段当前阅读版本有 ${count} 条修订，上限 50 条。备份不会释放空间，包含本机保留内容，不含当前会话版本和未保存草稿。`;
  }
  button.textContent=t('查看备份与恢复');
}
for(const id of ['pdf-paragraph-editor-backup','pdf-history-backup'])element<HTMLButtonElement>(id).addEventListener('click',openPdfBackupInNewTab);
element<HTMLButtonElement>('pdf-paragraph-editor-check').addEventListener('click',()=>pdfRepairStorageCheck.click());
for(const id of ['pdf-paragraph-editor-close','pdf-paragraph-editor-cancel'])element<HTMLButtonElement>(id).addEventListener('click',()=>paragraphEditor.close());
paragraphEditor.addEventListener('close',()=>{
  const block=activeParagraphEdit?.block;activeParagraphEdit=undefined;
  syncPdfDocumentTranslationUi();
  if(block)documentTranslationPages.querySelector<HTMLButtonElement>(`[data-translation-block="${block.id}"] .pdf-paragraph-edit-action`)?.focus({preventScroll:true});
});
element<HTMLFormElement>('pdf-paragraph-edit-form').addEventListener('submit',event=>{
  event.preventDefault();const edit=activeParagraphEdit;if(!edit)return;
  if(pdfRepairStorageUncertain){element<HTMLElement>('pdf-paragraph-editor-status').textContent=t('保存状态待核对，当前草稿仍在这里。');return}
  const save=element<HTMLButtonElement>('pdf-paragraph-editor-save');if(save.disabled)return;save.disabled=true;
  void(async()=>{
    if(edit.documentSessionId!==currentDocumentSessionId||!pdfDocumentTranslationBlocksState.includes(edit.block)||edit.stamp!==pdfParagraphStamp(edit.block))throw new Error('这段译文已变化，请关闭后重新打开修正。');
    const before=pdfParagraphValue(edit.block);const historyBefore=pdfParagraphHistoryValue(edit.block);const confirmation=edit.block.reviewConfirmation;
    const edits=new Map([...paragraphEditor.querySelectorAll<HTMLTextAreaElement>('textarea[data-part-id]')].map(input=>[input.dataset.partId!,input.value]));
    const after=applyPdfParagraphCorrection(before,edits);
    if(!cachedReadingContext)delete edit.block.omitReadingMetadata;
    applyPdfParagraphValue(edit.block,withParagraphHistory(historyBefore,{...paragraphValue({...historyBefore,...after}),manualCorrection:true},'correction'));delete edit.block.reviewConfirmation;
    const saved=await persistPdfDocumentTranslationSession(pdfDocumentTranslationBlocksState.filter(block=>block.status==='done'),true);
    if(!saved){applyPdfParagraphValue(edit.block,historyBefore);throw new Error('保存失败，原译文已保留，请重试。');}
    if(edit.documentSessionId!==currentDocumentSessionId||!pdfDocumentTranslationBlocksState.includes(edit.block))return;
    lastParagraphCorrection={block:edit.block,stamp:pdfParagraphStamp(edit.block),before,...(confirmation?{confirmation}:{}),documentSessionId:currentDocumentSessionId};
    renderPdfDocumentTranslationBlock(edit.block);syncPdfDocumentTranslationUi();
    if(activeParagraphEdit!==edit)return;
    const currentEdits=[...paragraphEditor.querySelectorAll<HTMLTextAreaElement>('textarea[data-part-id]')].map(input=>[input.dataset.partId!,input.value]);
    if(JSON.stringify(currentEdits)!==JSON.stringify([...edits])){edit.stamp=pdfParagraphStamp(edit.block);renderPdfRevisionCapacity(edit.block,'pdf-paragraph-editor');const status=element<HTMLElement>('pdf-paragraph-editor-status');status.dataset.state='saved';status.textContent=t('已保存提交时的修正，后续输入仍在草稿中。');return}
    paragraphEditor.close();
    setPdfDocumentTranslationCopyFeedback(t('本段修正已保存，可在更多菜单中撤销。'));
    showPdfParagraphSaveScope();
    if(!cachedReadingContext)void suggestPdfCorrectionFollowup(edit.block,before);
  })().catch(error=>{
    const code=(error as {code?:string}).code;
    delete element<HTMLElement>('pdf-paragraph-editor-status').dataset.state;
    element<HTMLElement>('pdf-paragraph-editor-status').textContent=code==='NO_CHANGES'?t('译文没有变化。'):code==='LATEX_CHANGED'?t('只能修改自然语言，公式和命令必须保持不变。'):code==='EMPTY_TRANSLATION'?t('译文不能为空。'):error instanceof Error?error.message:t('保存失败，请重试。');
  }).finally(()=>{save.disabled=false});
});
element<HTMLButtonElement>('pdf-document-undo-correction').addEventListener('click',()=>{
  const undo=lastParagraphCorrection;if(!undo||undo.documentSessionId!==currentDocumentSessionId||undo.stamp!==pdfParagraphStamp(undo.block))return;
  documentTranslationCopyMenu.open=false;
  void(async()=>{
    const current=pdfParagraphValue(undo.block);const currentConfirmation=undo.block.reviewConfirmation;Object.assign(undo.block,undo.before);
    if(undo.confirmation)undo.block.reviewConfirmation=undo.confirmation;else delete undo.block.reviewConfirmation;
    if(!await persistPdfDocumentTranslationSession(pdfDocumentTranslationBlocksState.filter(block=>block.status==='done'),true)){Object.assign(undo.block,current);if(currentConfirmation)undo.block.reviewConfirmation=currentConfirmation;else delete undo.block.reviewConfirmation;throw new Error('撤销保存失败，请重试。');}
    if(undo.documentSessionId!==currentDocumentSessionId||!pdfDocumentTranslationBlocksState.includes(undo.block))return;
    lastParagraphCorrection=undefined;renderPdfDocumentTranslationBlock(undo.block);syncPdfDocumentTranslationUi();
    setPdfDocumentTranslationCopyFeedback(t('已恢复修正前的译文。'));
    showPdfParagraphSaveScope();
  })().catch(error=>showNotice(error instanceof Error?error.message:t('撤销失败。'),{tone:'error'}));
});

let pdfDocumentBackgroundSnapshotQueue: Promise<void> = Promise.resolve();
let pdfDocumentBackgroundControlQueue: Promise<void> = Promise.resolve();
let pdfDocumentBackgroundStartAttempt = 0;

async function applyPdfDocumentBackgroundSnapshot(
  snapshot: PdfBackgroundTranslationSnapshot,
): Promise<void> {
  if (
    snapshot.jobId !== pdfDocumentBackgroundJobId ||
    snapshot.documentSessionId !== currentDocumentSessionId
  ) return;
  if (snapshot.revision !== undefined) {
    if (snapshot.revision <= pdfDocumentBackgroundSnapshotRevision) return;
    pdfDocumentBackgroundSnapshotRevision = snapshot.revision;
  }
  const completedById = new Map(
    snapshot.completed.map((outcome) => [outcome.blockId, outcome]),
  );
  const changed: PdfDocumentTranslationRuntimeBlock[] = [];
  for (const block of pdfDocumentTranslationBlocksState) {
    const outcome = completedById.get(block.id);
    if (outcome) {
      if (
        block.status !== 'done' ||
        block.translatedText !== outcome.translatedText ||
        block.visualProcessed !== outcome.visualProcessed ||
        block.visualFallbackMessage !== outcome.visualFallbackMessage ||
        block.formulaReviewMessage !== outcome.formulaReviewMessage ||
        block.formulaReviewDraft !== outcome.formulaReviewDraft ||
        JSON.stringify(block.formulaDocument) !== JSON.stringify(outcome.formulaDocument)
      ) changed.push(block);
      applyPdfTranslationOutcome(block,outcome);
    } else if (block.included && block.status === 'translating') {
      block.status = block.id === snapshot.activeBlockId ? 'translating' : 'idle';
    } else if (
      block.included &&
      block.id === snapshot.activeBlockId &&
      block.status === 'idle'
    ) {
      block.status = 'translating';
    }
    if (block.included && (changed.includes(block) || block.id === snapshot.activeBlockId)) {
      renderPdfDocumentTranslationBlock(block);
    }
  }
  pdfDocumentTranslationPhase = snapshot.phase;
  if (snapshot.requestUsage) pdfRequestUsage = { ...snapshot.requestUsage };
  pdfDocumentTranslationMessage = snapshot.errorMessage;
  syncPdfDocumentTranslationUi();
  if (changed.length) await persistPdfDocumentTranslationSession(changed);
  if (snapshot.phase === 'complete') await persistPdfDocumentTranslationSession();
}

function queuePdfDocumentBackgroundSnapshot(snapshot: PdfBackgroundTranslationSnapshot): void {
  pdfDocumentBackgroundSnapshotQueue = pdfDocumentBackgroundSnapshotQueue
    .then(() => applyPdfDocumentBackgroundSnapshot(snapshot))
    .catch(() => undefined);
}

function sendPdfDocumentBackgroundControl(
  action: 'pause' | 'resume' | 'stop' | 'dispose',
): Promise<void> {
  const jobId = pdfDocumentBackgroundJobId;
  if (!jobId) return Promise.resolve();
  if (action === 'dispose') pdfDocumentBackgroundJobId = undefined;
  const operation = pdfDocumentBackgroundControlQueue.then(async () => {
    const response = await browser.runtime.sendMessage({
      type: 'CONTROL_PDF_BACKGROUND_DOCUMENT_TRANSLATION',
      target: 'pdf-background',
      payload: { jobId, action, ...(action === 'resume' ? { requestLimit: pdfRequestLimit() } : {}) },
    } satisfies PdfBackgroundDocumentMessage).catch(() => undefined) as
      | PdfBackgroundCommandResponse
      | undefined;
    if (
      action !== 'dispose' &&
      pdfDocumentBackgroundJobId === jobId &&
      response?.snapshot
    ) queuePdfDocumentBackgroundSnapshot(response.snapshot);
  });
  pdfDocumentBackgroundControlQueue = operation.catch(() => undefined);
  return operation;
}

async function disposePdfDocumentBackgroundJobById(jobId: string): Promise<void> {
  await browser.runtime.sendMessage({
    type: 'CONTROL_PDF_BACKGROUND_DOCUMENT_TRANSLATION',
    target: 'pdf-background',
    payload: { jobId, action: 'dispose' },
  } satisfies PdfBackgroundDocumentMessage).catch(() => undefined);
}

function disposePdfDocumentBackgroundJob(): void {
  void sendPdfDocumentBackgroundControl('dispose');
}

async function syncPdfDocumentBackgroundTranslation(): Promise<void> {
  const jobId = pdfDocumentBackgroundJobId;
  if (!jobId) return;
  const response = await browser.runtime.sendMessage({
    type: 'GET_PDF_BACKGROUND_DOCUMENT_TRANSLATION',
    target: 'pdf-background',
    payload: { jobId },
  } satisfies PdfBackgroundDocumentMessage).catch(() => undefined) as
    | PdfBackgroundCommandResponse
    | undefined;
  if (response?.snapshot) queuePdfDocumentBackgroundSnapshot(response.snapshot);
}

async function startPdfDocumentBackgroundTranslation(): Promise<boolean> {
  const epoch = documentEpoch;
  const revision = pdfDocumentTranslationRevision;
  const documentSessionId = currentDocumentSessionId;
  const attempt = ++pdfDocumentBackgroundStartAttempt;
  const mayStart = () => epoch === documentEpoch && revision === pdfDocumentTranslationRevision &&
    attempt === pdfDocumentBackgroundStartAttempt && documentSessionId === currentDocumentSessionId &&
    pdfDocumentTranslationPhase === 'running';
  const backgroundData = currentPdfBackgroundData;
  const pending = pdfDocumentTranslationBlocksState.filter(
    (block) => block.included && block.status === 'idle',
  );
  if (!pending.length) return false;
  const mode: 'text' | 'vision' | 'hybrid' =
    pdfDocumentTranslationMultimodalEnabled && pdfDocumentTranslationMultimodalAuthorized
      ? pdfDocumentTranslationUsesUnifiedVision()
        ? 'vision'
        : pending.some((block) => pdfDocumentTranslationVisualPurpose(block) !== 'document')
          ? 'hybrid'
          : 'text'
      : 'text';
  if (mode !== 'text' && !backgroundData) return false;
  const ready = await browser.runtime.sendMessage({
    type: 'ENSURE_PDF_BACKGROUND_DOCUMENT',
  }).catch(() => undefined) as { ok?: boolean } | undefined;
  // A cancelled start is already handled; do not launch the local fallback queue.
  if (!mayStart()) return true;
  if (!ready?.ok) return false;
  const jobId = crypto.randomUUID();
  const pdfResourceUrl = mode !== 'text'
    ? `https://pi-translator.invalid/__pdf-background/${encodeURIComponent(jobId)}.pdf`
    : undefined;
  if (pdfResourceUrl) {
    try {
      const cache = await caches.open(PDF_BACKGROUND_CACHE_NAME);
      await cache.put(
        pdfResourceUrl,
        new Response(backgroundData!.slice().buffer as ArrayBuffer, {
          headers: { 'Content-Type': 'application/pdf' },
        }),
      );
    } catch {
      return !mayStart();
    }
    if (!mayStart()) {
      void caches.open(PDF_BACKGROUND_CACHE_NAME)
        .then((cache) => cache.delete(pdfResourceUrl))
        .catch(() => undefined);
      return true;
    }
  }
  pdfDocumentBackgroundJobId = jobId;
  pdfDocumentBackgroundSnapshotRevision = 0;
  const pendingIds = new Set(pending.map((block) => block.id));
  const response = await browser.runtime.sendMessage({
    type: 'START_PDF_BACKGROUND_DOCUMENT_TRANSLATION',
    target: 'pdf-background',
    payload: {
      jobId,
      documentSessionId,
      mode,
      ...(pdfResourceUrl ? { pdfResourceUrl } : {}),
      blocks: pending.map((block) => {
        const index = pdfDocumentTranslationBlocksState.indexOf(block);
        const continuity = pdfDocumentTranslationContinuity(
          pdfDocumentTranslationBlocksState,
          index,
        );
        const previous = continuity.previousIndex === undefined
          ? undefined
          : pdfDocumentTranslationBlocksState[continuity.previousIndex];
        const contextText = pdfDocumentTranslationContext(block);
        return {
          id: block.id,
          pageNumber: block.pageNumber,
          text: block.text,
          containsFormula: pdfDocumentTranslationBlockContainsFormula(block),
          ...(block.visualUnits ? { visualUnits: block.visualUnits } : {}),
          ...(block.equationNumbers ? { equationNumbers: block.equationNumbers } : {}),
          ...(block.sourceEquations ? { sourceEquations: block.sourceEquations } : {}),
          ...(block.sourceFontHints ? {sourceFontHints:block.sourceFontHints}:{}),
          preserveInTextMode: block.kind === 'formula',
          visualPurpose: pdfDocumentTranslationVisualPurpose(block),
          sourceRegions: pdfDocumentTranslationSourceRegions(block).map((region) => ({
            ...region,
            sourceAnchor: { ...region.sourceAnchor },
          })),
          ...(continuity.continuesPrevious && previous && pendingIds.has(previous.id) && canSharePdfContext(block, previous)
            ? { previousBlockId: previous.id }
            : {}),
          ...(contextText ? { contextText } : {}),
        };
      }),
      settings: {
        ...pdfGlossaryLocator(),
        requestLimit: pdfRequestLimit(),
        requestUsage: { ...pdfRequestUsage },
        ...(currentReadingIdentity || currentDocumentSessionId
          ? { documentId: currentReadingIdentity ?? currentDocumentSessionId }
          : {}),
        pageUrl: currentSourceUrl,
        ...(currentSourceLabel ? { sourceLabel: currentSourceLabel } : {}),
        targetLanguage: pdfDocumentTranslationSettings.targetLanguage,
        sourceLanguage: pdfDocumentTranslationSettings.sourceLanguage,
        style: pdfDocumentTranslationSettings.style,
        contentMode: pdfDocumentTranslationSettings.contentMode,
      },
    },
  } satisfies PdfBackgroundDocumentMessage).catch(() => undefined) as
    | PdfBackgroundCommandResponse
    | undefined;
  if (
    pdfDocumentBackgroundJobId !== jobId || epoch !== documentEpoch ||
    documentSessionId !== currentDocumentSessionId
  ) {
    await disposePdfDocumentBackgroundJobById(jobId);
    return true;
  }
  if (!response?.ok) {
    pdfDocumentBackgroundJobId = undefined;
    if (pdfResourceUrl) {
      void caches.open(PDF_BACKGROUND_CACHE_NAME)
        .then((cache) => cache.delete(pdfResourceUrl))
        .catch(() => undefined);
    }
    return false;
  }
  if (response.snapshot) queuePdfDocumentBackgroundSnapshot(response.snapshot);
  return true;
}

function cancelPdfDocumentTranslationRequest(): void {
  if (!pdfDocumentTranslationRequestId) return;
  const requestId = pdfDocumentTranslationRequestId;
  pdfDocumentTranslationRequestId = undefined;
  void browser.runtime.sendMessage({
    type: 'CANCEL_TRANSLATION',
    payload: { requestId },
  } satisfies RuntimeMessage).catch(() => undefined);
}

function cancelPdfDocumentTranslationOcrRequest(): void {
  if (!pdfDocumentTranslationOcrRequestId) return;
  const requestId = pdfDocumentTranslationOcrRequestId;
  pdfDocumentTranslationOcrRequestId = undefined;
  void browser.runtime.sendMessage({
    type: 'CANCEL_TRANSLATION',
    payload: { requestId },
  } satisfies RuntimeMessage).catch(() => undefined);
}

function resetPdfDocumentTranslation(closePanel = false, switchingLanguage = false): void {
  reviewPage=0;
  reviewSelection='';
  documentReviewFilter.value='all';
  documentReview.scrollTop=0;
  passageOpening++;
  loadedPassageExplanation?.clearPassageExplanation();
  if (!switchingLanguage) {
    pdfRequestUsage = emptyPdfRequestUsage();
    documentRequestLimit.value = '0';
    pdfDocumentTranslationMultimodalEnabled = true;
    pdfSmartHybrid = false;
    documentTranslationMultimodalToggle.checked = true;
    resetPdfDocumentTranslationScope();
  }
  pdfTrialRunning = false;
  pdfDocumentTranslationRevision += 1;
  disposePdfDocumentBackgroundJob();
  cancelPdfDocumentTranslationRequest();
  pdfDocumentTranslationOcrRevision += 1;
  cancelPdfDocumentTranslationOcrRequest();
  pdfDocumentTranslationBlocksState = [];
  pdfDocumentTranslationArchivedBlocks = [];
  pdfDocumentTranslationUnreadablePages = 0;
  pdfDocumentTranslationUnreadablePageNumbers = [];
  pdfDocumentTranslationMultiColumnPages = 0;
  pdfDocumentTranslationRemovedMarginLines = 0;
  pdfDocumentTranslationPhase = 'idle';
  pdfDocumentTranslationMessage = undefined;
  pdfDocumentTranslationOcrRunning = false;
  pdfDocumentTranslationOcrProgress = { completed: 0, total: 0 };
  pdfDocumentTranslationOcrMessage = undefined;
  pdfDocumentTranslationOcrError = false;
  pdfDocumentTranslationMultimodalAuthorized = false;
  pdfDocumentTranslationRetainedLocally = false;
  pdfDocumentTranslationSessionWriteDirty = false;
  pdfDocumentTranslationRetentionWriteDirty = false;
  pdfDocumentTranslationRetentionPending = false;
  pdfDocumentTranslationRetentionMessage = undefined;
  pdfDocumentTranslationRetentionError = false;
  pdfDocumentTranslationSavesInFlight = 0;
  pdfDocumentTranslationTask = undefined;
  pdfDocumentTranslationSessionContext = undefined;
  pdfDocumentTranslationViewMode = 'compare';
  pdfDocumentTranslationDisplayedPage = 0;
  pdfDocumentTranslationReadingScrollTop = 0;
  documentTranslationSettings.open = true;
  translatedCitations.reset();
  documentTranslationPages.replaceChildren();
  if (closePanel) documentTranslationPanel.hidden = true;
  updatePdfDocumentTranslationInset();
  syncPdfDocumentTranslationUi();
}

function mergePdfFormulaReviewMessage(previous: string | undefined, doc: FormulaDocument | undefined): string {
  // Keep the saved warning byte-for-byte so unchanged results retain review confirmation.
  // Newly discovered issues still invalidate confirmation and remain visible.
  const existing = `；${previous ?? ''}；`;
  const added = doc ? formulaDocumentIssues(doc).filter((issue) => !existing.includes(`；${issue}；`)) : [];
  return [previous, ...added].filter(Boolean).join('；');
}

function reviewRestoredPdfTranslationProse(block: PdfDocumentTranslationRuntimeBlock): void {
  // A saved fallback contains the app's source copy, not necessarily a model
  // echo. Its original cause must not be invented during restoration.
  if (block.referencePreserved || block.visualFallbackMessage) return;
  const outcome = pdfBackgroundTextOutcome(block, block.translatedText ?? '', pdfDocumentTranslationSettings.targetLanguage,
    pdfTrialUsesVision(block) || block.formulaDocument ? 'restored-visual' : 'text');
  if (outcome.visualFallbackMessage && !block.visualFallbackMessage?.includes(outcome.visualFallbackMessage)) {
    block.visualFallbackMessage = [block.visualFallbackMessage, outcome.visualFallbackMessage].filter(Boolean).join('；');
  }
  if (outcome.formulaReviewMessage && !block.formulaReviewMessage?.includes(outcome.formulaReviewMessage)) {
    block.formulaReviewMessage = [block.formulaReviewMessage, outcome.formulaReviewMessage].filter(Boolean).join('；');
    if (!block.formulaDocument) block.formulaReviewDraft = true;
  }
}

async function readLayoutPage(pdf: PDFDocumentProxy, pageNumber: number, includeFonts = true): Promise<PdfDocumentTranslationPageInput> {
  const page = await pdf.getPage(pageNumber);
  const content = await page.getTextContent();
  const viewport = page.getViewport({ scale: 1 });
  const braceMetrics = includeFonts && viewport.rotation === 0
    ? await pdfLeftBraceGlyphMetrics(page, content, (await loadPdfRuntime()).OPS) : new Map();
  const mathFonts=includeFonts && viewport.rotation===0?await pdfNativeMathFontHints(page,content,(await loadPdfRuntime()).OPS):new Map();
  let items: PdfDocumentTranslationTextItem[] = content.items.flatMap((item) => {
    if (!('str' in item) || typeof item.str !== 'string') return [];
    const text = item.str.trim();
    if (!text) return [];
    if (viewport.rotation % 180 !== 0) {
      return [{ str: item.str, hasEOL: item.hasEOL }];
    }
    const baseline = viewport.convertToViewportPoint(item.transform[4], item.transform[5]);
    const height = Math.max(
      Math.abs(item.height),
      Math.hypot(item.transform[2], item.transform[3]) * viewport.scale,
    );
    const width = Math.abs(item.width) * viewport.scale;
    return [{
      str: item.str,
      hasEOL: item.hasEOL,
      ...(mathFonts.has(item)?{mathFont:mathFonts.get(item)!}:{}),
      ...(Number.isFinite(baseline[0]) && Number.isFinite(baseline[1]) &&
        Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0
        ? {
            left: baseline[0],
            top: baseline[1] - height,
            width,
            height,
            descent: Math.max(0, -(content.styles[item.fontName]?.descent ?? 0)) * height,
            ...(braceMetrics.has(item) ? {leftBraceInkBounds: {
              top: baseline[1] - braceMetrics.get(item)!.ascent * height,
              bottom: baseline[1] + braceMetrics.get(item)!.descent * height,
            }} : {}),
          }
        : {}),
    }];
  });
  if (!items.length) {
    const temporaryOcrPage = temporaryOcrPages.get(pageNumber);
    if (temporaryOcrPage) {
      items = pdfDocumentTranslationItemsFromOcr(
        temporaryOcrPage,
        viewport.width,
        viewport.height,
      );
    }
  }
  return {
    pageNumber,
    pageWidth: viewport.width,
    pageHeight: viewport.height,
    items,
  };
}

async function preparePdfDocumentTranslation(language?: Awaited<ReturnType<typeof readPdfTranslationLanguage>>): Promise<void> {
  const pdf = pdfDocument;
  if (!pdf || pdfDocumentTranslationPhase === 'preparing') return;
  const revision = ++pdfDocumentTranslationRevision;
  const epoch = documentEpoch;
  pdfDocumentTranslationPhase = 'preparing';
  pdfDocumentTranslationMessage = t('正在本地读取文字层…');
  pdfDocumentTranslationBlocksState = [];
  pdfDocumentTranslationArchivedBlocks = [];
  pdfDocumentTranslationSessionContext = undefined;
  pdfDocumentTranslationUnreadablePages = 0;
  pdfDocumentTranslationUnreadablePageNumbers = [];
  pdfDocumentTranslationMultiColumnPages = 0;
  pdfDocumentTranslationRemovedMarginLines = 0;
  translatedCitations.reset();
  documentTranslationPages.replaceChildren();
  documentTranslationSettings.open = true;
  if (!language) element<HTMLDetailsElement>('pdf-document-options-more').open = false;
  syncPdfDocumentTranslationUi();
  // The text layer and all temporary OCR items are already in memory for this PDF.
  const pages: PdfDocumentTranslationPageInput[] = language ? pdfDocumentTranslationPageInputs : [];
  if(!language && currentPdfContentFingerprint){
    try{
      const recovered=await readPdfOcrSession(currentPdfContentFingerprint,pdf.numPages);
      if(revision!==pdfDocumentTranslationRevision||epoch!==documentEpoch)return;
      for(const page of recovered)if(!temporaryOcrPages.has(page.pageNumber)){
        temporaryOcrPages.set(page.pageNumber,page);pdfSearchController.updateFromTemporaryOcrPage(page.pageNumber,page);
        const element=viewer.querySelector<HTMLElement>(`.pdf-page[data-page-number="${page.pageNumber}"]`);
        if(element&&renderTemporaryOcrTextLayer(element,page))element.dataset.hasText='true';
      }
    }catch{showNotice(t('临时识别结果未能恢复；当前窗口已有内容不变，可稍后重试。'),{tone:'error'})}
  }
  for (let pageNumber = 1; !language && pageNumber <= pdf.numPages; pageNumber += 1) {
    if (
      revision !== pdfDocumentTranslationRevision ||
      epoch !== documentEpoch ||
      pdfDocument !== pdf
    ) return;
    try {
      pages.push(await readLayoutPage(pdf, pageNumber));
    } catch {
      // Missing pages are identified after the local preparation pass.
    }
    if (pageNumber % 4 === 0 || pageNumber === pdf.numPages) {
      pdfDocumentTranslationMessage = msg`正在本地读取文字层 · ${pageNumber}/${pdf.numPages} 页`;
      syncPdfDocumentTranslationUi();
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    }
  }
  if (revision !== pdfDocumentTranslationRevision || epoch !== documentEpoch) return;
  const prepared = preparePdfDocumentTranslationPages(pages);
  pdfDocumentTranslationPageInputs=pages;
  questionPages.clear();
  const sections = classifyPdfDocumentTranslationSections(prepared.blocks);
  const signatureOccurrences = new Map<string, number>();
  const discovered: PdfDocumentTranslationRuntimeBlock[] = prepared.blocks.map((block, index) => {
    const occurrenceKey = `${block.pageNumber}\u0000${block.text}`;
    const occurrence = signatureOccurrences.get(occurrenceKey) ?? 0;
    signatureOccurrences.set(occurrenceKey, occurrence + 1);
    return {
      ...block,
      sessionSignature: pdfDocumentTranslationSessionBlockSignature(
        block.pageNumber,
        block.text,
        occurrence,
      ),
      section: sections[index] ?? 'body',
      ...(pdfDocumentTranslationReferenceEntryStaysOriginal(
        block.text,
        sections[index] ?? 'body',
      ) ? { referencePreserved: true } : {}),
      included: true,
      status: 'idle' as const,
    };
  });
  const readablePageNumbers = new Set(prepared.blocks.flatMap((block) => [block.pageNumber,
    ...pdfDocumentTranslationSourceRegions(block).map((region) => region.pageNumber)]));
  pdfDocumentTranslationUnreadablePageNumbers = Array.from(
    { length: pdf.numPages },
    (_, index) => index + 1,
  ).filter((pageNumber) => !readablePageNumbers.has(pageNumber));
  pdfDocumentTranslationUnreadablePages = pdfDocumentTranslationUnreadablePageNumbers.length;
  pdfDocumentTranslationMultiColumnPages = prepared.multiColumnPages;
  pdfDocumentTranslationRemovedMarginLines = prepared.removedRepeatedMarginLines;
  pdfDocumentTranslationBlocksState = discovered;
  if (!language) documentTranslationCustomPages.value = pdf.numPages > 1 ? `1-${pdf.numPages}` : '1';
  const initialContext = currentPdfDocumentTranslationSessionContext();
  let snapshot = language;
  if (language) {
    // Preserve the selected range and the unsubmitted range input independently.
    // Never widen a finite budget or carry over permission to send images.
    const plan = language.plan;
    if (plan) {
      if (plan.requestLimit && (!pdfRequestLimit() || plan.requestLimit < pdfRequestLimit())) {
        documentRequestLimit.value = String(plan.requestLimit);
      }
      pdfDocumentTranslationMultimodalEnabled = plan.multimodal;
      pdfSmartHybrid = plan.smartHybrid === true;
      documentTranslationMultimodalToggle.checked = plan.multimodal;
    }
    discovered.forEach(block => {block.included = pdfDocumentTranslationBlockInScope(block)});
  } else if (initialContext) {
    try {
      snapshot = await readPdfTranslationLanguage(initialContext.descriptor);
      const plan = snapshot.plan;
      if (revision !== pdfDocumentTranslationRevision || epoch !== documentEpoch) return;
      if (plan && plan.pages.every(page => page <= pdf.numPages)) {
        pdfDocumentTranslationRangeMode = plan.mode;
        pdfDocumentTranslationRangePages = [...plan.pages];
        const parsed = plan.pages.length ? parsePdfDocumentPageRange(plan.pages.join(','), pdf.numPages) : undefined;
        pdfDocumentTranslationRangeSummary = parsed?.ok ? parsed.summary : '';
        documentTranslationRange.value = plan.mode;
        documentTranslationCustomRange.hidden = plan.mode !== 'custom';
        if (plan.pages.length) documentTranslationCustomPages.value = plan.pages.join(',');
        pdfDocumentTranslationSkipReferencesEnabled = plan.skipReferences;
        pdfDocumentTranslationSkipAppendixEnabled = plan.skipAppendix;
        documentTranslationSkipReferences.checked = plan.skipReferences;
        documentTranslationSkipAppendix.checked = plan.skipAppendix;
        pdfDocumentTranslationMultimodalEnabled = plan.multimodal;
        pdfSmartHybrid = plan.smartHybrid === true;
        documentTranslationMultimodalToggle.checked = plan.multimodal;
        documentRequestLimit.value = String(plan.requestLimit);
        discovered.forEach(block => {block.included = pdfDocumentTranslationBlockInScope(block)});
      }
    } catch {
      // Local task choices do not authorize requests or prevent fresh preview.
    }
  }
  const sessionContext = currentPdfDocumentTranslationSessionContext(snapshot?.previousBehaviorKey);
  pdfDocumentTranslationSessionContext = sessionContext;
  let restoredCount = 0;
  let restoredFromLocalCount = 0;
  if (sessionContext) {
    try {
      const [restored, retained] = snapshot ? snapshot.records(sessionContext.behaviorKey) : await Promise.all([
        getPdfDocumentTranslationSession(
          sessionContext.descriptor,
          sessionContext.behaviorKey,
        ),
        getRetainedPdfDocumentTranslationSession(
          sessionContext.descriptor,
          sessionContext.behaviorKey,
        ),
      ]);
      if (
        revision !== pdfDocumentTranslationRevision ||
        epoch !== documentEpoch ||
        !samePdfDocumentTranslationSessionContext(
          sessionContext,
          currentPdfDocumentTranslationSessionContext(),
        )
      ) return;
      const signatures = discovered.map(block => block.sessionSignature);
      pdfDocumentTranslationRetainedLocally = Boolean(retained && (pdfTranslationSourceCompatible(retained, signatures, currentPdfContentFingerprint) || reusablePdfTranslationBlocks(retained, signatures, currentPdfContentFingerprint, {allowUpdatedDocument:!libraryRestoreId}).length));
      const retainedBySignature = new Map(reusablePdfTranslationBlocks(retained, signatures, currentPdfContentFingerprint, {allowUpdatedDocument:!libraryRestoreId}).map(block => [block.signature, block]));
      const sessionBySignature = new Map(reusablePdfTranslationBlocks(restored, signatures, currentPdfContentFingerprint, {allowUpdatedDocument:!libraryRestoreId}).map(block => [block.signature, block]));
      pdfDocumentTranslationArchivedBlocks = [...new Map([restored, retained].filter(record => record !== undefined)
        .sort((a, b) => a.updatedAt - b.updatedAt)
        .flatMap(record => archivedPdfTranslationBlocks(record, signatures, currentPdfContentFingerprint))
        .map(block => [block.signature, block])).values()];
      for (const block of discovered) {
        const fromSession = sessionBySignature.get(block.sessionSignature);
        const fromLocal = retainedBySignature.get(block.sessionSignature);
        const saved = (retained?.updatedAt ?? 0) > (restored?.updatedAt ?? 0)
          ? fromLocal ?? fromSession : fromSession ?? fromLocal;
        const translatedText = saved?.translatedText.trim();
        if (!translatedText) continue;
        const formulaDocument = saved?.formulaDocument && bindPdfEquationNumbers(saved.formulaDocument, block.sourceEquations);
        const review = mergePdfFormulaReviewMessage(saved?.formulaReviewMessage, formulaDocument);
        block.status = saved?.retranslation?'idle':'done';
        if(saved?.retranslation)block.retranslation=true;
        if(saved?.manualCorrection)block.manualCorrection=true;
        if(saved?.revisions)block.revisions=saved.revisions;
        if(!saved?.pageNumber)block.omitReadingMetadata=true;
        block.translatedText = formulaDocument ? formulaDocumentText(formulaDocument) : translatedText;
        if (review) block.formulaReviewMessage = review;
        if (saved?.reviewConfirmation) block.reviewConfirmation = saved.reviewConfirmation;
        if (saved?.formulaReviewDraft) block.formulaReviewDraft = true;
        if (formulaDocument) block.formulaDocument = formulaDocument;
        if (saved?.visualFallbackMessage) block.visualFallbackMessage = saved.visualFallbackMessage;
        reviewRestoredPdfTranslationProse(block);
        if (pdfTrialUsesVision(block) &&
            !block.formulaReviewMessage && !block.visualFallbackMessage) block.visualProcessed = true;
        restoredCount += 1;
        if (!fromSession && fromLocal) restoredFromLocalCount += 1;
        renderPdfDocumentTranslationBlock(block);
      }
    } catch {
      // A storage failure must not prevent a fresh full-document translation.
    }
  }
  if (restoredCount) preservePdfDocumentTranslationReferenceEntries();
  const scoped = scopedPdfDocumentTranslationBlocks();
  const restoredInScope = scoped.filter(block => block.status === 'done').length;
  pdfDocumentTranslationMessage = restoredInScope
    ? restoredInScope === scoped.length
      ? msg`${restoredFromLocalCount ? t('已从本机恢复') : t('已恢复')} ${restoredInScope}/${scoped.length} 段，无需重复翻译`
      : msg`${restoredFromLocalCount ? t('已从本机恢复') : t('已恢复')} ${restoredInScope}/${scoped.length} 段，可继续翻译`
    : undefined;
  pdfDocumentTranslationPhase = scoped.length
    ? restoredInScope === scoped.length
      ? 'complete'
      : restoredInScope > 0
        ? 'paused'
        : 'ready'
    : 'error';
  if (restoredCount) documentTranslationSettings.open = false;
  if (!discovered.length) {
    pdfDocumentTranslationMessage = pdfDocumentTranslationUnreadablePages
      ? t('没有读取到文字层；可在下方确认识别扫描页。')
      : t('没有读取到可翻译正文。');
  }
  syncPdfDocumentTranslationUi();
  restorePdfTranslationReadingAnchor();
  if (!language && discovered.length && pdfDocumentTranslationRetainedLocally && !libraryRestoreId) {
    void persistPdfDocumentTranslationSession(
      pdfDocumentTranslationBlocksState.filter((block) => block.status === 'done'),
      true,
    );
  }
}

async function capturePdfDocumentTranslationOcrPage(
  pdf: PDFDocumentProxy,
  pageNumber: number,
): Promise<{
  imageDataUrl: string;
  imageWidth: number;
  imageHeight: number;
  pageWidth: number;
  pageHeight: number;
  captureMs: number;
}> {
  const startedAt = performance.now();
  const page = await pdf.getPage(pageNumber);
  const baseViewport = page.getViewport({ scale: 1 });
  const scale = Math.min(2.25, Math.max(
    0.5,
    1_800 / Math.max(baseViewport.width, baseViewport.height, 1),
  ));
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(viewport.width));
  canvas.height = Math.max(1, Math.ceil(viewport.height));
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('当前浏览器无法生成 OCR 页面图像。');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvas, canvasContext: context, viewport }).promise;
  return {
    imageDataUrl: canvas.toDataURL('image/jpeg', .84),
    imageWidth: canvas.width,
    imageHeight: canvas.height,
    pageWidth: baseViewport.width,
    pageHeight: baseViewport.height,
    captureMs: Math.max(0, performance.now() - startedAt),
  };
}

async function capturePdfDocumentTranslationVisualBlock(
  pdf: PDFDocumentProxy, block: PdfDocumentTranslationRuntimeBlock,
  options: { maxEdge?: number; maxBytes?: number } = {},
) {
  return capturePdfVisualRegions(pdf, pdfDocumentTranslationSourceRegions(block), options);
}

function addPdfDocumentTranslationOcrPage(
  page: CoordinateOcrPage,
  pageWidth: number,
  pageHeight: number,
): number {
  const items = pdfDocumentTranslationItemsFromOcr(page, pageWidth, pageHeight);
  const input={
    pageNumber: page.pageNumber,
    pageWidth,
    pageHeight,
    items,
  };
  if(!preparePdfDocumentTranslationPages([input]).blocks.length)return 0;
  const oldContext=pdfDocumentTranslationSessionContext;
  const oldSaved=(oldContext?pdfDocumentTranslationSessionUpdate(oldContext,pdfDocumentTranslationBlocksState).blocks:[])??[];
  const previous=new Map(pdfDocumentTranslationBlocksState.map(block=>[block.sessionSignature,block]));
  pdfDocumentTranslationPageInputs=[...pdfDocumentTranslationPageInputs.filter(value=>value.pageNumber!==page.pageNumber),input].sort((a,b)=>a.pageNumber-b.pageNumber);
  questionPages.delete(page.pageNumber);
  const prepared=preparePdfDocumentTranslationPages(pdfDocumentTranslationPageInputs);
  const signatureOccurrences = new Map<string, number>();
  const added: PdfDocumentTranslationRuntimeBlock[] = prepared.blocks.map((block) => {
    const occurrenceKey = `${block.pageNumber}\u0000${block.text}`;
    const occurrence = signatureOccurrences.get(occurrenceKey) ?? 0;
    signatureOccurrences.set(occurrenceKey, occurrence + 1);
    const signature=pdfDocumentTranslationSessionBlockSignature(block.pageNumber,block.text,occurrence);
    return {
      ...(previous.get(signature)??{}),
      ...block,
      sessionSignature: signature,
      section: 'body',
      included: true,
      status: previous.get(signature)?.status??'idle',
    };
  });
  const signatures=new Set(added.map(block=>block.sessionSignature));
  const archived=new Map(pdfDocumentTranslationArchivedBlocks.map(block=>[block.signature,block]));
  for(const block of oldSaved)if(!signatures.has(block.signature))archived.set(block.signature,block);
  pdfDocumentTranslationArchivedBlocks=[...archived.values()].filter(block=>!signatures.has(block.signature));
  pdfDocumentTranslationBlocksState=added;
  const sections = classifyPdfDocumentTranslationSections(pdfDocumentTranslationBlocksState);
  pdfDocumentTranslationBlocksState.forEach((block, index) => {
    block.section = sections[index] ?? 'body';
    if (pdfDocumentTranslationReferenceEntryStaysOriginal(block.text, block.section)) {
      block.referencePreserved = true;
    } else {
      delete block.referencePreserved;
    }
    block.included = pdfDocumentTranslationBlockInScope(block);
  });
  rebuildPdfDocumentTranslationResults();
  return added.length;
}

async function restorePdfDocumentTranslationIdleBlocks(): Promise<{
  restored: number;
  fromLocal: number;
}> {
  const context = pdfDocumentTranslationSessionContext;
  if (!context) return { restored: 0, fromLocal: 0 };
  try {
    const [session, retained] = await Promise.all([
      getPdfDocumentTranslationSession(context.descriptor, context.behaviorKey),
      getRetainedPdfDocumentTranslationSession(context.descriptor, context.behaviorKey),
    ]);
    if (!samePdfDocumentTranslationSessionContext(
      context,
      currentPdfDocumentTranslationSessionContext(),
    )) return { restored: 0, fromLocal: 0 };
    const signatures = pdfDocumentTranslationBlocksState.map(block => block.sessionSignature);
    if (retained && (pdfTranslationSourceCompatible(retained, signatures, currentPdfContentFingerprint) || reusablePdfTranslationBlocks(retained, signatures, currentPdfContentFingerprint, {allowUpdatedDocument:!libraryRestoreId}).length)) pdfDocumentTranslationRetainedLocally = true;
    const sessionBySignature = new Map(reusablePdfTranslationBlocks(session, signatures, currentPdfContentFingerprint, {allowUpdatedDocument:!libraryRestoreId}).map(block => [block.signature, block]));
    const retainedBySignature = new Map(reusablePdfTranslationBlocks(retained, signatures, currentPdfContentFingerprint, {allowUpdatedDocument:!libraryRestoreId}).map(block => [block.signature, block]));
    let restored = 0;
    let fromLocal = 0;
    for (const block of pdfDocumentTranslationBlocksState) {
      if (block.status !== 'idle'||block.retranslation) continue;
      const currentSessionText = sessionBySignature.get(block.sessionSignature);
      const localText = retainedBySignature.get(block.sessionSignature);
      const saved = (retained?.updatedAt ?? 0) > (session?.updatedAt ?? 0)
        ? localText ?? currentSessionText : currentSessionText ?? localText;
      const translatedText = saved?.translatedText.trim();
      if (!translatedText) continue;
      const formulaDocument = saved?.formulaDocument && bindPdfEquationNumbers(saved.formulaDocument, block.sourceEquations);
      const review = mergePdfFormulaReviewMessage(saved?.formulaReviewMessage, formulaDocument);
      block.status = saved?.retranslation?'idle':'done';
      if(saved?.retranslation)block.retranslation=true;
      if(saved?.manualCorrection)block.manualCorrection=true;
      if(saved?.revisions)block.revisions=saved.revisions;
        if(!saved?.pageNumber)block.omitReadingMetadata=true;
      block.translatedText = formulaDocument ? formulaDocumentText(formulaDocument) : translatedText;
      if (review) block.formulaReviewMessage = review;
      else delete block.formulaReviewMessage;
      if (saved?.reviewConfirmation) block.reviewConfirmation = saved.reviewConfirmation;
      else delete block.reviewConfirmation;
      if (saved?.formulaReviewDraft) block.formulaReviewDraft = true;
      else delete block.formulaReviewDraft;
      if (formulaDocument) block.formulaDocument = formulaDocument;
      else delete block.formulaDocument;
      if (saved?.visualFallbackMessage) block.visualFallbackMessage = saved.visualFallbackMessage;
      else delete block.visualFallbackMessage;
      reviewRestoredPdfTranslationProse(block);
      if (pdfTrialUsesVision(block) &&
          !block.formulaReviewMessage && !block.visualFallbackMessage) block.visualProcessed = true;
      restored += 1;
      if (!currentSessionText && localText) fromLocal += 1;
      renderPdfDocumentTranslationBlock(block);
    }
    return { restored, fromLocal };
  } catch {
    return { restored: 0, fromLocal: 0 };
  }
}

function settlePdfDocumentTranslationAfterOcr(previousPhase: PdfDocumentTranslationPhase): void {
  const scoped = scopedPdfDocumentTranslationBlocks();
  const hasPending = scoped.some((block) => block.status === 'idle');
  const hasTranslated = scoped.some((block) => block.status === 'done');
  if (!scoped.length) {
    pdfDocumentTranslationPhase = 'error';
  } else if (!hasPending && scoped.every((block) => block.status === 'done')) {
    pdfDocumentTranslationPhase = 'complete';
  } else if (previousPhase === 'stopped') {
    pdfDocumentTranslationPhase = 'stopped';
  } else if (hasTranslated || ['paused', 'complete'].includes(previousPhase)) {
    pdfDocumentTranslationPhase = 'paused';
  } else {
    pdfDocumentTranslationPhase = 'ready';
  }
}

function stopPdfDocumentTranslationOcr(): void {
  if (!pdfDocumentTranslationOcrRunning) return;
  pdfDocumentTranslationOcrRevision += 1;
  cancelPdfDocumentTranslationOcrRequest();
  pdfDocumentTranslationOcrRunning = false;
  pdfDocumentTranslationMultimodalAuthorized = false;
  pdfDocumentTranslationOcrMessage = t('识别已停止；成功页面已保留，可继续识别剩余页面。');
  pdfDocumentTranslationMessage = pdfDocumentTranslationOcrMessage;
  pdfDocumentTranslationOcrError = false;
  syncPdfDocumentTranslationUi();
}

async function recognizePdfDocumentTranslationPages(): Promise<void> {
  if (pdfDocumentTranslationOcrRunning) {
    stopPdfDocumentTranslationOcr();
    return;
  }
  const pdf = pdfDocument;
  const targets = pdfDocumentTranslationUnreadablePagesInScope();
  if (!pdf || !targets.length || pdfDocumentTranslationPhase === 'preparing') return;
  const revision = ++pdfDocumentTranslationOcrRevision;
  const epoch = documentEpoch;
  const previousPhase = pdfDocumentTranslationPhase;
  pdfDocumentTranslationOcrRunning = true;
  pdfDocumentTranslationOcrProgress = { completed: 0, total: targets.length };
  pdfDocumentTranslationOcrMessage = undefined;
  pdfDocumentTranslationOcrError = false;
  syncPdfDocumentTranslationUi();
  let recognizedPages = 0;
  let failedPages = 0;
  let latestError: string | undefined;
  let budgetError: string | undefined;
  for (const [index, pageNumber] of targets.entries()) {
    if (
      revision !== pdfDocumentTranslationOcrRevision ||
      epoch !== documentEpoch ||
      pdfDocument !== pdf
    ) return;
    pdfDocumentTranslationOcrProgress = { completed: index, total: targets.length };
    syncPdfDocumentTranslationUi();
    try {
      const capture = await capturePdfDocumentTranslationOcrPage(pdf, pageNumber);
      if (revision !== pdfDocumentTranslationOcrRevision || epoch !== documentEpoch) return;
      const requestId = crypto.randomUUID();
      pdfDocumentTranslationOcrRequestId = requestId;
      takePdfTaskRequest('ocr');
      const response = await browser.runtime.sendMessage({
        type: 'RECOGNIZE_PDF_PAGE',
        payload: {
          requestId,
          imageDataUrl: capture.imageDataUrl,
          imageWidth: capture.imageWidth,
          imageHeight: capture.imageHeight,
          pageNumber,
          clientPerformance: { captureMs: capture.captureMs },
        },
      } satisfies RuntimeMessage) as RecognizePdfPageResponse;
      if (
        revision !== pdfDocumentTranslationOcrRevision ||
        epoch !== documentEpoch ||
        pdfDocument !== pdf
      ) return;
      pdfDocumentTranslationOcrRequestId = undefined;
      if (!response.ok) {
        latestError = translationErrorMessage(response.error.code, response.error.message);
        failedPages += 1;
        const recovery = translationErrorRecovery(
          response.error.code,
          response.error.retryable,
          'vision',
        );
        if (recovery.settingsFocus) {
          showNotice(latestError, {
            tone: 'error',
            action: {
              label: recovery.settingsLabel ?? t('检查图像 API'),
              onClick: () => { void openPdfSettings(recovery.settingsFocus); },
            },
          });
          break;
        }
        continue;
      }
      const page = response.data.page;
      const added = addPdfDocumentTranslationOcrPage(
        page,
        capture.pageWidth,
        capture.pageHeight,
      );
      if (!added) throw new Error('OCR 没有返回足够可靠的正文，请调整后重试。');
      temporaryOcrPages.set(pageNumber, page);
      questionPages.delete(pageNumber);
      if(currentPdfContentFingerprint){
        try{await savePdfOcrSessionPage(currentPdfContentFingerprint,pdf.numPages,page)}
        catch{showNotice(t('识别结果在当前窗口可用，但临时保存失败；关闭后可能需要重新识别。'),{tone:'error'})}
        if(revision!==pdfDocumentTranslationOcrRevision||epoch!==documentEpoch)return;
      }
      pdfSearchController.updateFromTemporaryOcrPage(pageNumber, page);
      const pageElement = viewer.querySelector<HTMLElement>(
        `.pdf-page[data-page-number="${pageNumber}"]`,
      );
      if (pageElement) {
        const lineCount = renderTemporaryOcrTextLayer(pageElement, page);
        if (lineCount) pageElement.dataset.hasText = 'true';
      }
      pdfDocumentTranslationUnreadablePageNumbers =
        pdfDocumentTranslationUnreadablePageNumbers.filter((value) => value !== pageNumber);
      pdfDocumentTranslationUnreadablePages = pdfDocumentTranslationUnreadablePageNumbers.length;
      recognizedPages += 1;
    } catch (error) {
      latestError = error instanceof Error ? error.message : t('页面识别失败。');
      if (error && typeof error === 'object' && 'code' in error && error.code === 'REQUEST_BUDGET_REACHED') {
        budgetError = latestError;
        break;
      }
      failedPages += 1;
    } finally {
      pdfDocumentTranslationOcrRequestId = undefined;
      pdfDocumentTranslationOcrProgress = { completed: index + 1, total: targets.length };
      syncPdfDocumentTranslationUi();
    }
  }
  if (revision !== pdfDocumentTranslationOcrRevision || epoch !== documentEpoch) return;
  pdfDocumentTranslationOcrRunning = false;
  const nextSessionContext = currentPdfDocumentTranslationSessionContext();
  if (!samePdfDocumentTranslationSessionContext(
    pdfDocumentTranslationSessionContext,
    nextSessionContext,
  )) {
    for (const block of pdfDocumentTranslationBlocksState) {
      if (block.status !== 'done') continue;
      block.status = 'idle';
      delete block.translatedText;
      delete block.visualProcessed;
      delete block.visualFallbackMessage;
      delete block.formulaReviewMessage;
      delete block.formulaReviewDraft;
      delete block.formulaDocument;
    }
    pdfDocumentTranslationSessionContext = nextSessionContext;
    // OCR changes the block signatures, not the user's choice to retain this document.
    rebuildPdfDocumentTranslationResults();
  }
  const restoredAfterOcr = await restorePdfDocumentTranslationIdleBlocks();
  if (revision !== pdfDocumentTranslationOcrRevision || epoch !== documentEpoch) return;
  settlePdfDocumentTranslationAfterOcr(previousPhase);
  if (budgetError) {
    pdfDocumentTranslationPhase = 'paused';
    pdfDocumentTranslationMultimodalAuthorized = false;
  }
  pdfDocumentTranslationOcrError = failedPages > 0;
  pdfDocumentTranslationOcrMessage = failedPages
    ? msg`${recognizedPages ? msg`已识别 ${recognizedPages} 页；` : ''}${failedPages} 页未识别${latestError ? `：${latestError}` : ''}`
    : undefined;
  pdfDocumentTranslationMessage = restoredAfterOcr.restored
    ? msg`${restoredAfterOcr.fromLocal ? t('已从本机恢复') : t('已恢复')} ${restoredAfterOcr.restored} 段扫描页译文`
    : recognizedPages
      ? msg`扫描页已加入正文 · 新增 ${recognizedPages} 页`
    : pdfDocumentTranslationMessage;
  if (budgetError) pdfDocumentTranslationMessage = budgetError;
  syncPdfDocumentTranslationUi();
  void persistPdfDocumentTranslationSession(
    pdfDocumentTranslationBlocksState.filter((block) => block.status === 'done'),
  );
}

const foregroundVisualUnits = new WeakMap<PdfDocumentTranslationRuntimeBlock, PdfBackgroundTranslationOutcome[]>();

async function processPdfDocumentTranslationVisualBlock(
  block: PdfDocumentTranslationRuntimeBlock,
  revision: number,
  includeContext = true,
  bypassCache = false,
): Promise<boolean> {
  const pdf = pdfDocument;
  const containsFormula = pdfDocumentTranslationBlockContainsFormula(block);
  if (!pdf || !pdfDocumentTranslationSourceRegions(block).length) {
    delete block.formulaReviewMessage;
    delete block.formulaReviewDraft;
    delete block.formulaDocument;
    if (containsFormula) {
      block.status = 'done';
      block.translatedText = block.text;
      block.visualFallbackMessage = '含公式段落缺少可靠的原文位置';
    } else {
      block.status = 'error';
      block.errorMessage = t('本段缺少可靠的视觉定位，未改用文字接口。');
    }
    delete block.visualProcessed;
    renderPdfDocumentTranslationBlock(block);
    syncPdfDocumentTranslationUi();
    if (block.status === 'done') await persistPdfDocumentTranslationSession([block]);
    return true;
  }
  const requestId = crypto.randomUUID();
  pdfDocumentTranslationRequestId = requestId;
  block.status = 'translating';
  if(!block.translatedText){
    delete block.formulaReviewMessage;
    delete block.formulaReviewDraft;
    delete block.formulaDocument;
    delete block.visualFallbackMessage;
    delete block.visualProcessed;
  }
  renderPdfDocumentTranslationBlock(block);
  syncPdfDocumentTranslationUi();
  let response: TranslateRuntimeResponse | undefined;
  const units = block.visualUnits ?? [{ text: block.text, sourceRegions: pdfDocumentTranslationSourceRegions(block),
    ...(block.sourceFontHints ? {sourceFontHints:block.sourceFontHints}:{}),
    ...(block.sourceEquations ? { sourceEquations: block.sourceEquations } : {}),
    equationNumbers: [...(block.equationNumbers ?? [])] }];
  const completed = foregroundVisualUnits.get(block) ?? [];
  foregroundVisualUnits.set(block, completed);
  try {
    while (completed.length < units.length) {
    const unit = units[completed.length]!;
    const capture = await capturePdfVisualRegions(pdf, unit.sourceRegions);
    if (
      revision !== pdfDocumentTranslationRevision ||
      pdfDocumentTranslationRequestId !== requestId
    ) return false;
    const first = unit.sourceRegions[0];
    const sourceLocation = first ? { documentId: currentDocumentSessionId, pageNumber: first.pageNumber, ...first.sourceAnchor } : undefined;
    const contextText = units.length > 1 ? pdfVisualUnitContext(units, completed.length, includeContext ? pdfDocumentTranslationContext(block) : undefined)
      : includeContext ? pdfDocumentTranslationContext(block) : undefined;
    takePdfTaskRequest('vision');
    response = await browser.runtime.sendMessage({
      type: 'TRANSLATE_PDF_DOCUMENT_VISUAL_BLOCK',
      payload: {
        requestId,
        ...pdfGlossaryLocator(),
        documentId: currentReadingIdentity ?? currentDocumentSessionId,
        ...(bypassCache ? { bypassCache: true } : {}),
        imageDataUrl: capture.imageDataUrl,
        imageWidth: capture.imageWidth,
        imageHeight: capture.imageHeight,
        visualPurpose: pdfDocumentTranslationVisualPurpose(block),
        recognizedTextHint: pdfFontHintText(unit.text,unit.sourceFontHints),
        ...(unit.sourceEquations ? { sourceEquations: unit.sourceEquations } : {}),
        ...(contextText ? { contextText } : {}),
        pageUrl: currentSourceUrl,
        ...(currentSourceLabel ? { sourceLabel: currentSourceLabel } : {}),
        targetLanguage: pdfDocumentTranslationSettings.targetLanguage,
        sourceLanguage: pdfDocumentTranslationSettings.sourceLanguage,
        style: pdfDocumentTranslationSettings.style,
        ...(sourceLocation ? { sourceLocation } : {}),
        clientPerformance: { captureMs: capture.captureMs },
      },
    } satisfies RuntimeMessage) as TranslateRuntimeResponse;
    if(revision!==pdfDocumentTranslationRevision||pdfDocumentTranslationRequestId!==requestId)return false;
    if (!response.ok) break;
    if (!response.data.result.cached) addPdfReportedTokens(pdfRequestUsage, response.data.result.usage, response.data.result.usageSource);
    let repairNote:string|undefined;
    if(pdfDocumentTranslationPhase==='running'&&preparePdfFormulaProseRepair(response.data.result.formulaDocument,pdfDocumentTranslationSettings.targetLanguage)){
      let repairAuthorized=true;
      try{takePdfTaskRequest('text')}catch{repairAuthorized=false;repairNote=t('任务请求上限不足，未发送正文修复。')}
      if(repairAuthorized){
        const repaired=await browser.runtime.sendMessage({type:'REPAIR_PDF_FORMULA_PROSE',payload:{requestId,...termLocator(),document:response.data.result.formulaDocument!,targetLanguage:pdfDocumentTranslationSettings.targetLanguage,sourceLanguage:pdfDocumentTranslationSettings.sourceLanguage,style:pdfDocumentTranslationSettings.style}} satisfies RuntimeMessage) as TranslateRuntimeResponse;
        if(revision!==pdfDocumentTranslationRevision||pdfDocumentTranslationRequestId!==requestId)return false;
        if(repaired.ok){
          response=repaired;
          addPdfReportedTokens(pdfRequestUsage,repaired.data.result.usage,repaired.data.result.usageSource);
        }else{
          if(repaired.error.code==='DOCUMENT_TERMS_READ_FAILED')releasePdfRequest(pdfRequestUsage,'text');
          repairNote=msg`正文修复未完成：${translationErrorMessage(repaired.error.code,repaired.error.message)}`;
        }
      }
    }
    const equationNumbers = block.visualUnits ? unit.equationNumbers : block.equationNumbers;
    const outcome=pdfBackgroundVisualOutcome({ id: block.id, text: unit.text, ...(equationNumbers ? { equationNumbers } : {}),
      ...(unit.sourceFontHints?{sourceFontHints:unit.sourceFontHints}:{}),
      ...(unit.sourceEquations ? { sourceEquations: unit.sourceEquations } : {}),
      containsFormula, visualPurpose: pdfDocumentTranslationVisualPurpose(block) }, response.data.result,
    pdfDocumentTranslationSettings.targetLanguage);
    if(repairNote)recordPdfProseRepairInterruption(outcome,response.data.result,repairNote);
    completed.push(outcome);
    if (revision !== pdfDocumentTranslationRevision || pdfDocumentTranslationRequestId !== requestId) return false;
    }
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'REQUEST_BUDGET_REACHED') {
      block.status = 'idle';
      pdfDocumentTranslationRequestId = undefined;
      renderPdfDocumentTranslationBlock(block);
      return false;
    }
    response = {
      ok: false,
      error: {
        code: 'NETWORK_ERROR',
        message: error instanceof Error ? error.message : t('PDF 多模态翻译请求失败。'),
        retryable: true,
      },
    };
  }
  if (
    revision !== pdfDocumentTranslationRevision ||
    pdfDocumentTranslationRequestId !== requestId
  ) return false;
  pdfDocumentTranslationRequestId = undefined;
  if (response && !response.ok && response.error.code === 'REQUEST_ABORTED') {
    block.status = 'idle';
    renderPdfDocumentTranslationBlock(block);
    pdfDocumentTranslationPhase = 'paused';
    pdfDocumentTranslationMessage = t('其他划词或框选翻译已优先处理，全文翻译可继续。');
    syncPdfDocumentTranslationUi();
    return false;
  }
  if (response && !response.ok) {
    block.status = 'idle';
    renderPdfDocumentTranslationBlock(block);
    pdfDocumentTranslationPhase = 'error';
    pdfDocumentTranslationMessage = translationErrorMessage(
      response.error.code,
      response.error.message,
    );
    syncPdfDocumentTranslationUi();
    return false;
  }
  const outcome = combinePdfVisualOutcomes(block.id, completed);
  foregroundVisualUnits.delete(block);
  applyPdfTranslationOutcome(block,outcome);
  renderPdfDocumentTranslationBlock(block);
  await persistPdfDocumentTranslationSession([block]);
  pdfDocumentTranslationMessage = block.visualFallbackMessage
    ? t('部分多模态结果未通过校验，已保留原文并继续翻译。')
    : undefined;
  syncPdfDocumentTranslationUi();
  return true;
}

// Text and image services may be configured with different providers. Keep
// adjacent excerpts and the background's live translation on the same route.
function canSharePdfContext(block: PdfDocumentTranslationRuntimeBlock, neighbor: PdfDocumentTranslationRuntimeBlock): boolean {
  return !pdfSmartHybrid || (neighbor.included && !neighbor.referencePreserved &&
    pdfTrialUsesVision(block) === pdfTrialUsesVision(neighbor));
}

function pdfDocumentTranslationContext(block: PdfDocumentTranslationRuntimeBlock): string | undefined {
  const index = pdfDocumentTranslationBlocksState.indexOf(block);
  const continuity = pdfDocumentTranslationContinuity(pdfDocumentTranslationBlocksState, index);
  const neighbor = (index: number | undefined) => {
    const other = index === undefined ? undefined : pdfDocumentTranslationBlocksState[index];
    return other && canSharePdfContext(block, other) ? other : undefined;
  };
  const previous = neighbor(continuity.previousIndex);
  const next = neighbor(continuity.nextIndex);
  const relationship = [
    continuity.continuesPrevious
      ? t('本块承接上一连续块中尚未结束的句子；只翻译当前块，不得重复上一块。')
      : '',
    continuity.continuesNext
      ? t('当前句在下一连续块中继续；不得提前补写下一块。')
      : '',
    continuity.skippedBefore || continuity.skippedAfter
      ? t('连续正文之间夹有图注、表格或代码等版式结构；这些结构不代表句子自动结束。')
      : '',
  ].filter(Boolean).join(' ');
  const parts = [
    documentName.textContent ? msg`文档：${documentName.textContent.slice(0, 120)}` : '',
    relationship ? msg`阅读衔接：${relationship}` : '',
    previous?.text ? msg`上一连续块原文：${previous.text.slice(-280)}` : '',
    previous?.translatedText && !previous.formulaReviewMessage && !previous.visualFallbackMessage
      ? msg`上一连续块译文：${previous.translatedText.slice(-340)}` : '',
    next?.text ? msg`下一连续块原文：${next.text.slice(0, 280)}` : '',
  ].filter(Boolean);
  const context = parts.join('\n').slice(-1_200).trim();
  return context || undefined;
}

function pdfDocumentTranslationContinuityPrerequisite(
  preferred: PdfDocumentTranslationRuntimeBlock,
): PdfDocumentTranslationRuntimeBlock {
  let target = preferred;
  const visited = new Set<PdfDocumentTranslationRuntimeBlock>();
  while (!visited.has(target)) {
    visited.add(target);
    const index = pdfDocumentTranslationBlocksState.indexOf(target);
    const continuity = pdfDocumentTranslationContinuity(pdfDocumentTranslationBlocksState, index);
    if (!continuity.continuesPrevious || continuity.previousIndex === undefined) break;
    const previous = pdfDocumentTranslationBlocksState[continuity.previousIndex];
    if (
      !previous ||
      !previous.included ||
      previous.status !== 'idle' ||
      !pdfDocumentTranslationSourceRegions(previous).length ||
      !pdfDocumentTranslationBlockUsesVision(previous)
    ) break;
    target = previous;
  }
  return target;
}

async function processPdfDocumentTranslationQueue(): Promise<void> {
  if (pdfDocumentTranslationTask || pdfDocumentTranslationPhase !== 'running') return;
  const revision = pdfDocumentTranslationRevision;
  pdfDocumentTranslationTask = (async () => {
    while (
      pdfDocumentTranslationPhase === 'running' &&
      revision === pdfDocumentTranslationRevision
    ) {
      const currentPage = visiblePageAnchor().pageNumber;
      const pending = pdfDocumentTranslationBlocksState
        .filter((block) => block.included && block.status === 'idle')
        .sort((left, right) => comparePdfDocumentTranslationPriority(left, right, currentPage));
      const first = pending[0];
      if (!first) break;
      if (pdfDocumentTranslationBlockUsesVision(first)) {
        const visualTarget = pdfDocumentTranslationContinuityPrerequisite(first);
        if (!await processPdfDocumentTranslationVisualBlock(visualTarget, revision)) return;
        continue;
      }
      if (first.kind === 'formula') {
        if (
          pdfDocumentTranslationMultimodalEnabled &&
          pdfDocumentTranslationMultimodalAuthorized
        ) {
          if (!await processPdfDocumentTranslationVisualBlock(first, revision)) return;
        } else {
          first.status = 'done';
          first.translatedText = first.text;
          first.visualFallbackMessage = '纯文本模式下公式保持原样';
          delete first.visualProcessed;
          renderPdfDocumentTranslationBlock(first);
          await persistPdfDocumentTranslationSession([first]);
          syncPdfDocumentTranslationUi();
        }
        continue;
      }
      const textPending = pending.filter((block) => !pdfDocumentTranslationBlockUsesVision(block));
      const selected = takeDocumentTranslationBatch(
        textPending.map((block) => ({
          value: block,
          text: block.text,
          urgent: Boolean(block.singleRetry),
        })),
        { maximumItems: first.pageNumber === currentPage ? 3 : 6 },
      ).map((candidate) => candidate.value);
      const requestId = crypto.randomUUID();
      pdfDocumentTranslationRequestId = requestId;
      for (const block of selected) {
        block.status = 'translating';
        renderPdfDocumentTranslationBlock(block);
      }
      syncPdfDocumentTranslationUi();
      const contextText = pdfDocumentTranslationContext(first);
      let response: TranslationBatchRuntimeResponse;
      try {
        takePdfTaskRequest('text');
        response = await browser.runtime.sendMessage({
          type: 'TRANSLATE_DOCUMENT_BATCH',
          payload: {
            requestId,
            items: selected.map((block) => ({ id: block.id, text: block.text })),
            ...pdfGlossaryLocator(),
            documentId: currentReadingIdentity ?? currentDocumentSessionId,
            pageUrl: currentSourceUrl ?? location.href,
            ...(currentSourceLabel ? { sourceLabel: currentSourceLabel } : {}),
            targetLanguage: pdfDocumentTranslationSettings.targetLanguage,
            sourceLanguage: pdfDocumentTranslationSettings.sourceLanguage,
            style: pdfDocumentTranslationSettings.style,
            contentMode: pdfDocumentTranslationSettings.contentMode,
            ...(contextText ? { contextText } : {}),
          },
        } satisfies RuntimeMessage) as TranslationBatchRuntimeResponse;
      } catch (error) {
        if (error && typeof error === 'object' && 'code' in error && error.code === 'REQUEST_BUDGET_REACHED') {
          selected.forEach((block) => { block.status = 'idle'; renderPdfDocumentTranslationBlock(block); });
          pdfDocumentTranslationRequestId = undefined;
          return;
        }
        response = {
          ok: false,
          error: {
            code: 'NETWORK_ERROR',
            message: error instanceof Error ? error.message : t('PDF 全文翻译请求失败。'),
            retryable: true,
          },
        };
      }
      if (
        revision !== pdfDocumentTranslationRevision ||
        pdfDocumentTranslationRequestId !== requestId
      ) return;
      pdfDocumentTranslationRequestId = undefined;
      if (!response.ok) {
        if (response.error.code === 'REQUEST_ABORTED') {
          selected.forEach((block) => {
            block.status = 'idle';
            renderPdfDocumentTranslationBlock(block);
          });
          pdfDocumentTranslationPhase = 'paused';
          pdfDocumentTranslationMessage = t('其他划词或框选翻译已优先处理，全文翻译可继续。');
          syncPdfDocumentTranslationUi();
          return;
        }
        if (isIsolatedBilingualBlockError(response.error.code)) {
          if (selected.length > 1) {
            selected.forEach((block) => {
              block.status = 'idle';
              block.singleRetry = true;
              renderPdfDocumentTranslationBlock(block);
            });
            continue;
          }
          first.status = 'error';
          first.errorMessage = translationErrorMessage(response.error.code, response.error.message);
          renderPdfDocumentTranslationBlock(first);
          continue;
        }
        selected.forEach((block) => {
          block.status = 'idle';
          renderPdfDocumentTranslationBlock(block);
        });
        pdfDocumentTranslationPhase = 'error';
        pdfDocumentTranslationMessage = translationErrorMessage(
          response.error.code,
          response.error.message,
        );
        syncPdfDocumentTranslationUi();
        return;
      }
      addPdfReportedTokens(pdfRequestUsage, response.data.usage, response.data.usageSource);
      const translated = new Map(response.data.items.map((item) => [item.id, item.translatedText]));
      for (const block of selected) {
        const translatedText = translated.get(block.id)?.trim();
        if (translatedText) {
          const outcome = pdfBackgroundTextOutcome(block, translatedText, pdfDocumentTranslationSettings.targetLanguage);
          applyPdfTranslationOutcome(block,outcome);
        } else if (block.singleRetry) {
          block.status = 'error';
          block.errorMessage = t('模型没有返回这一段的译文。');
        } else {
          block.status = 'idle';
          block.singleRetry = true;
        }
        renderPdfDocumentTranslationBlock(block);
      }
      await persistPdfDocumentTranslationSession(selected);
      if (revision !== pdfDocumentTranslationRevision) return;
      pdfDocumentTranslationMessage = undefined;
      syncPdfDocumentTranslationUi();
    }
    if (
      revision === pdfDocumentTranslationRevision &&
      pdfDocumentTranslationPhase === 'running'
    ) {
      pdfDocumentTranslationPhase = 'complete';
      syncPdfDocumentTranslationUi();
      await persistPdfDocumentTranslationSession();
    }
  })().finally(() => {
    pdfDocumentTranslationTask = undefined;
    if (
      pdfDocumentTranslationPhase === 'running' &&
      pdfDocumentTranslationBlocksState.some(
        (block) => block.included && block.status === 'idle',
      )
    ) void processPdfDocumentTranslationQueue();
  });
  await pdfDocumentTranslationTask;
}

async function openPdfDocumentTranslation(): Promise<void> {
  if (!pdfDocument) return;
  const controller = await selectionTranslator;
  // A delayed selection refresh must not resurrect the previous trigger after
  // switching to document translation. Keep result history, clear only selection.
  window.getSelection()?.removeAllRanges();
  controller.deactivateSidebar();
  documentTranslationPanel.hidden = false;
  updatePdfDocumentTranslationInset();
  syncPdfDocumentTranslationUi();
  if (pdfDocumentTranslationPhase === 'idle') await preparePdfDocumentTranslation();
}

function closePdfDocumentTranslation(
  options: { restoreFocus?: boolean } = {},
): void {
  documentTranslationPanel.hidden = true;
  updatePdfDocumentTranslationInset();
  syncPdfDocumentTranslationUi();
  if (options.restoreFocus !== false) translateDocument.focus({ preventScroll: true });
}

function preservePdfDocumentTranslationReferenceEntries(): void {
  for (const block of pdfDocumentTranslationBlocksState) {
    if (!block.included || !block.referencePreserved || block.status !== 'idle') continue;
    block.status = 'done';
    block.translatedText = block.text;
    delete block.errorMessage;
    delete block.singleRetry;
    delete block.visualFallbackMessage;
    delete block.formulaReviewMessage;
    delete block.formulaReviewDraft;
    delete block.formulaDocument;
    delete block.visualProcessed;
    renderPdfDocumentTranslationBlock(block);
  }
}

async function startOrTogglePdfDocumentTranslation(): Promise<void> {
  if(pdfRepairStorageUncertain)return;
  if (pdfTrialRunning) return;
  if (!documentRequestLimit.checkValidity()) { documentRequestLimit.reportValidity(); return; }
  if (pdfDocumentTranslationOcrRunning) return;
  if (pdfDocumentTranslationPhase === 'running') {
    pdfDocumentTranslationPhase = 'paused';
    pdfDocumentTranslationMessage = undefined;
    syncPdfDocumentTranslationUi();
    void sendPdfDocumentBackgroundControl('pause');
    void persistPdfDocumentTranslationSession();
    return;
  }
  if (pdfDocumentTranslationPhase === 'complete') {
    for (const block of pdfDocumentTranslationBlocksState) {
      if (!block.included || block.status !== 'error') continue;
      block.status = 'idle';
      block.singleRetry = true;
      delete block.errorMessage;
      renderPdfDocumentTranslationBlock(block);
    }
  }
  documentTranslationSettings.open = false;
  documentTrial.open = false;
  if (
    pdfDocumentTranslationMultimodalEnabled &&
    !pdfDocumentTranslationMultimodalAuthorized
  ) {
    pdfDocumentTranslationMultimodalAuthorized = true;
    const unreadablePages = pdfDocumentTranslationUnreadablePagesInScope();
    if (unreadablePages.length) {
      pdfDocumentTranslationMessage = msg`已确认智能多模态 · 正在识别 ${unreadablePages.length} 个扫描页…`;
      syncPdfDocumentTranslationUi();
      const ocrRevisionBefore = pdfDocumentTranslationOcrRevision;
      await recognizePdfDocumentTranslationPages();
      if (pdfDocumentTranslationOcrRevision !== ocrRevisionBefore + 1) return;
      if (!scopedPdfDocumentTranslationBlocks().length) {
        documentTranslationSettings.open = true;
        return;
      }
      const limit = pdfRequestLimit();
      if (limit > 0 && pdfRequestUsage.text + pdfRequestUsage.vision + pdfRequestUsage.ocr >= limit) {
        pdfDocumentTranslationPhase = 'paused';
        pdfDocumentTranslationMessage = msg`已达到 ${limit} 次任务请求上限；识别结果已保留，可提高上限后继续。`;
        syncPdfDocumentTranslationUi();
        return;
      }
    }
  }
  preservePdfDocumentTranslationReferenceEntries();
  pdfDocumentTranslationPhase = 'running';
  pdfDocumentTranslationMessage = undefined;
  syncPdfDocumentTranslationUi();
  void persistPdfDocumentTranslationSession();
  if (pdfDocumentBackgroundJobId) {
    void sendPdfDocumentBackgroundControl('resume');
    return;
  }
  if (!await startPdfDocumentBackgroundTranslation()) {
    void processPdfDocumentTranslationQueue();
  }
}

function stopPdfDocumentTranslation(): void {
  if (pdfDocumentTranslationOcrRunning) {
    stopPdfDocumentTranslationOcr();
    return;
  }
  pdfDocumentTranslationRevision += 1;
  void sendPdfDocumentBackgroundControl('stop');
  cancelPdfDocumentTranslationRequest();
  for (const block of pdfDocumentTranslationBlocksState) {
    if(block.retranslation){delete block.retranslation;delete block.errorMessage;block.status='done';renderPdfDocumentTranslationBlock(block);continue}
    if (block.status !== 'translating') continue;
    block.status = 'idle';
    renderPdfDocumentTranslationBlock(block);
  }
  pdfDocumentTranslationPhase = 'stopped';
  pdfDocumentTranslationMessage = undefined;
  pdfDocumentTranslationTask = undefined;
  syncPdfDocumentTranslationUi();
  void persistPdfDocumentTranslationSession(pdfDocumentTranslationBlocksState.filter(block=>block.status==='done'));
}

async function restartPdfDocumentTranslation(): Promise<void> {
  if(pdfRepairStorageUncertain)return;
  pdfDocumentTranslationRevision += 1;
  const revision = pdfDocumentTranslationRevision;
  const previousTask = pdfDocumentTranslationTask;
  disposePdfDocumentBackgroundJob();
  cancelPdfDocumentTranslationRequest();
  for (const block of pdfDocumentTranslationBlocksState) {
    if (!block.included || block.manualCorrection || block.referencePreserved) continue;
    if(block.translatedText?.trim())block.retranslation=true;
    block.status='idle';delete block.errorMessage;delete block.singleRetry;
  }
  pdfDocumentTranslationPhase = 'preparing';
  pdfDocumentTranslationMessage = t('保留旧稿与人工修正，准备重新翻译…');
  for(const block of pdfDocumentTranslationBlocksState)renderPdfDocumentTranslationBlock(block);
  syncPdfDocumentTranslationUi();
  await previousTask?.catch(() => undefined);
  if (revision !== pdfDocumentTranslationRevision) return;
  pdfDocumentTranslationTask = undefined;
  const saved=await persistPdfDocumentTranslationSession(
    pdfDocumentTranslationBlocksState.filter(
      (block) => block.status === 'done' || Boolean(block.retranslation),
    ),
    true,
  );
  if(!saved){pdfDocumentTranslationPhase='error';pdfDocumentTranslationMessage=t('重译准备未能保存，旧译文仍保留。请检查存储后重试。');syncPdfDocumentTranslationUi();return}
  if (revision !== pdfDocumentTranslationRevision) return;
  pdfDocumentTranslationPhase = scopedPdfDocumentTranslationBlocks().length ||
    pdfDocumentTranslationUnreadablePagesInScope().length
    ? 'ready'
    : 'idle';
  pdfDocumentTranslationMultimodalAuthorized = false;
  pdfDocumentTranslationMessage = undefined;
  syncPdfDocumentTranslationUi();
  await startOrTogglePdfDocumentTranslation();
}

function isRegionModeActive(): boolean {
  return regionMode !== 'off';
}

function pendingRegionTranslationCount(): number {
  const active = activeRegionTranslation &&
    activeRegionTranslation.documentEpoch === documentEpoch &&
    !activeRegionTranslation.cancelled
    ? 1
    : 0;
  return regionTranslationQueue.filter(
    (task) => task.documentEpoch === documentEpoch && !task.cancelled,
  ).length + active;
}

function currentRegionTranslationTasks(): QueuedRegionTranslation[] {
  return [
    ...(activeRegionTranslation &&
      activeRegionTranslation.documentEpoch === documentEpoch &&
      !activeRegionTranslation.cancelled
      ? [activeRegionTranslation]
      : []),
    ...regionTranslationQueue.filter(
      (task) => task.documentEpoch === documentEpoch && !task.cancelled,
    ),
  ];
}

function closeRegionQueuePanel(): void {
  regionQueuePanel.hidden = true;
  regionQueueButton.setAttribute('aria-expanded', 'false');
}

function cancelRegionTranslation(taskId: string): void {
  const queuedIndex = regionTranslationQueue.findIndex((task) => task.id === taskId);
  let feedback: { message: string; tone: PdfNoticeTone } | undefined;
  if (queuedIndex >= 0) {
    regionTranslationQueue.splice(queuedIndex, 1);
    feedback = { message: t('已从翻译队列移除。'), tone: 'success' };
  } else if (activeRegionTranslation?.id === taskId) {
    activeRegionTranslation.cancelled = true;
    void selectionTranslator.then((controller) => controller.cancelActiveTranslation());
    feedback = { message: t('正在取消当前框选翻译…'), tone: 'info' };
  }
  updateRegionAction();
  if (feedback && regionQueuePanel.hidden) {
    showNotice(feedback.message, { transient: true, tone: feedback.tone });
  }
}

function renderRegionQueue(): void {
  const tasks = currentRegionTranslationTasks();
  regionQueueButton.hidden = tasks.length === 0;
  regionQueueCount.textContent = String(tasks.length);
  if (!tasks.length) {
    closeRegionQueuePanel();
    regionQueueList.replaceChildren();
    return;
  }
  regionQueueList.replaceChildren(...tasks.map((task) => {
    const item = document.createElement('div');
    item.className = 'queue-item';
    const description = document.createElement('span');
    const label = document.createElement('strong');
    label.textContent = task.pageLabel;
    const status = document.createElement('small');
    status.textContent = task === activeRegionTranslation ? t('翻译中') : t('等待中');
    description.append(label, status);
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.textContent = t('取消');
    cancel.addEventListener('click', () => cancelRegionTranslation(task.id));
    item.append(description, cancel);
    return item;
  }));
}

function updateRegionAction(): void {
  const pending = pendingRegionTranslationCount();
  const shortcut = pdfRegionShortcutKey.toUpperCase();
  const shortcutHint = pdfKeyboardShortcutsEnabled
    ? msg`；${shortcut} 框选一次，Shift+${shortcut} 连续框选`
    : '';
  regionTranslate.dataset.regionMode = regionMode;
  regionTranslate.setAttribute('aria-pressed', String(regionMode === 'continuous'));
  regionTranslate.setAttribute(
    'aria-label',
    msg`${regionMode === 'continuous' ? t('关闭') : t('开启')}连续框选翻译${pending ? msg`，队列中 ${pending} 项` : ''}`,
  );
  regionTranslate.title = regionMode === 'continuous'
    ? msg`连续框选已开启；点击关闭${pdfKeyboardShortcutsEnabled ? msg`，或按 Shift+${shortcut}` : ''}`
    : msg`点击开启连续框选${shortcutHint}`;
  renderRegionQueue();
}

function snapPdfSelectionSmartly(
  gesture?: TextSelectionGesture,
  gestureEndX?: number,
  gestureEndY?: number,
): PdfTextSelectionSnap | undefined {
  return snapPdfSelectionSmartlyInDom({
    gesture,
    gestureEndX,
    gestureEndY,
    allowExplicitCrossColumn: !continuousSidebarActive,
  });
}

function rememberCompletedTextSelectionGesture(
  gesture: TextSelectionGesture,
  endX: number,
  endY: number,
  snap?: PdfTextSelectionSnap,
): void {
  const pageBounds = gesture.pageElement.getBoundingClientRect();
  const selectedText = compactSelectionGestureText(window.getSelection()?.toString() ?? '');
  if (!selectedText || pageBounds.width <= 0 || pageBounds.height <= 0) {
    completedTextSelectionGesture = undefined;
    return;
  }
  completedTextSelectionGesture = {
    documentEpoch,
    pageElement: gesture.pageElement,
    region: normalizeRegion(
      { x: gesture.startX - pageBounds.left, y: gesture.startY - pageBounds.top },
      { x: endX - pageBounds.left, y: endY - pageBounds.top },
      { left: 0, top: 0, width: pageBounds.width, height: pageBounds.height },
    ),
    selectedText,
    capturedAt: Date.now(),
    ...(snap?.startColumn ? { startColumn: snap.startColumn } : {}),
    ...(snap?.crossColumn ? { crossColumn: snap.crossColumn } : {}),
    ...(snap?.retainedSpanningContent ? { retainedSpanningContent: true } : {}),
    ...(snap?.tableLike ? { tableLike: true } : {}),
  };
}

function pdfSelectionPreview(snapshot: SelectionSnapshot) {
  const text = compactSelectionGestureText(snapshot.sourceText);
  if (!text) return undefined;
  const gesture = completedTextSelectionGesture;
  const matchesGesture = Boolean(
    gesture &&
    gesture.documentEpoch === documentEpoch &&
    Date.now() - gesture.capturedAt <= 30_000 &&
    gesture.selectedText === text,
  );
  if (matchesGesture && gesture?.tableLike) {
    return {
      text,
      warning: t('检测到表格或多列内容，划词顺序可能不可靠'),
      actionLabel: t('改用框选'),
      onAction: useCompletedTextSelectionAsRegion,
      suppressAutoTranslate: true,
    };
  }
  const warning = matchesGesture
    ? gesture?.crossColumn === 'constrained'
      ? msg`已保留${gesture.startColumn === 'right' ? t('右') : t('左')}栏${gesture.retainedSpanningContent ? t('及横跨两栏的内容') : ''}，可重新划选调整`
      : gesture?.crossColumn === 'explicit'
        ? t('跨栏选区 · 将按 PDF 原始顺序发送')
        : gesture?.retainedSpanningContent
          ? t('横跨两栏的内容已保留 · 按 PDF 原始顺序发送')
        : undefined
    : undefined;
  return { text, ...(warning ? { warning } : {}) };
}

function useCompletedTextSelectionAsRegion(): void {
  const gesture = completedTextSelectionGesture;
  if (
    !gesture ||
    gesture.documentEpoch !== documentEpoch ||
    Date.now() - gesture.capturedAt > 30_000 ||
    gesture.pageElement.dataset.rendered !== 'ready'
  ) {
    setRegionMode('single');
    showNotice(t('请在表格或多列内容外沿重新拖动框选。'), {
      transient: true,
      tone: 'info',
    });
    return;
  }
  const canvas = gesture.pageElement.querySelector<HTMLCanvasElement>('canvas');
  const pageBounds = gesture.pageElement.getBoundingClientRect();
  if (!canvas || pageBounds.width <= 0 || pageBounds.height <= 0) {
    setRegionMode('single');
    return;
  }
  const padding = Math.max(6, Math.min(pageBounds.width, pageBounds.height) * 0.008);
  const region = normalizeRegion(
    {
      x: gesture.region.left - padding,
      y: gesture.region.top - padding,
    },
    {
      x: gesture.region.right + padding,
      y: gesture.region.bottom + padding,
    },
    { left: 0, top: 0, width: pageBounds.width, height: pageBounds.height },
  );
  setRegionMode('single');
  if (!isUsableRegion(region, 11)) return;
  const selection = createActiveRegion(gesture.pageElement, canvas, region);
  createRegionConfirmation(
    selection,
    t('检测到表格或多列内容；请核对框选范围后再发送'),
  );
  showNotice(undefined);
}

function explicitFormulaGestureRegion(
  snapshot: SelectionSnapshot,
  pageElement: HTMLElement,
  selectionRegion: RegionRect,
): RegionRect | undefined {
  const gesture = completedTextSelectionGesture;
  if (
    !gesture ||
    gesture.documentEpoch !== documentEpoch ||
    gesture.pageElement !== pageElement ||
    Date.now() - gesture.capturedAt > 30_000 ||
    compactSelectionGestureText(snapshot.sourceText) !== gesture.selectedText
  ) return undefined;
  const horizontalGap = Math.max(
    0,
    Math.max(selectionRegion.left, gesture.region.left) -
      Math.min(selectionRegion.right, gesture.region.right),
  );
  const verticalGap = Math.max(
    0,
    Math.max(selectionRegion.top, gesture.region.top) -
      Math.min(selectionRegion.bottom, gesture.region.bottom),
  );
  if (horizontalGap > 4 || verticalGap > 4) return undefined;
  return gesture.region;
}

function beginSmartTextSelection(event: PointerEvent): void {
  if (
    isRegionModeActive() ||
    event.button !== 0 ||
    !event.isPrimary ||
    !['mouse', 'pen'].includes(event.pointerType) ||
    !(event.target instanceof Element) ||
    !event.target.closest('.textLayer')
  ) return;
  const pageElement = event.target.closest<HTMLElement>('.pdf-page[data-rendered="ready"]');
  if (!pageElement) return;
  completedTextSelectionGesture = undefined;
  textSelectionGesture = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    precise: event.altKey,
    pageElement,
  };
}

function finishSmartTextSelection(event: PointerEvent): void {
  const gesture = textSelectionGesture;
  if (!gesture || gesture.pointerId !== event.pointerId) return;
  textSelectionGesture = undefined;
  const moved = Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) >= 3;
  if (!moved) return;
  rememberCompletedTextSelectionGesture(gesture, event.clientX, event.clientY);
  if (gesture.precise || event.altKey) return;
  if (textSelectionSnapFrame !== undefined) cancelAnimationFrame(textSelectionSnapFrame);
  textSelectionSnapFrame = requestAnimationFrame(() => {
    textSelectionSnapFrame = undefined;
    const snap = snapPdfSelectionSmartly(gesture, event.clientX, event.clientY);
    rememberCompletedTextSelectionGesture(gesture, event.clientX, event.clientY, snap);
    if (snap?.tableLike) {
      showNotice(
        continuousSidebarActive
          ? t('检测到表格或多列内容，本次没有自动发送；请使用“框选翻译”核对范围。')
          : t('检测到表格或多列内容，划词顺序可能不可靠；可在选区预览中改用框选。'),
        { transient: true, tone: 'warning' },
      );
    } else if (snap?.crossColumn === 'constrained') {
      showNotice(msg`检测到选区带入另一栏，已保留起始栏${snap.retainedSpanningContent ? t('和选中的通栏') : ''}内容。可重新划选调整。`, {
        transient: true,
        tone: 'info',
      });
    } else if (snap?.crossColumn === 'explicit') {
      showNotice(t('已选择左右两栏；将按 PDF 原始文字顺序发送，请先核对选区预览。'), {
        transient: true,
        tone: 'warning',
      });
    } else if (snap?.retainedSpanningContent) {
      showNotice(t('已保留选中的通栏内容，并按 PDF 原始文字顺序发送。'), {
        transient: true,
        tone: 'info',
      });
    }
  });
}

function cancelSmartTextSelection(event: PointerEvent): void {
  if (textSelectionGesture?.pointerId !== event.pointerId) return;
  textSelectionGesture = undefined;
  completedTextSelectionGesture = undefined;
}

function sidebarLayoutInset(layout: PdfSidebarLayout): number {
  if (!layout.expanded || matchMedia('(max-width: 620px)').matches) return 0;
  return Math.min(
    Math.max(0, layout.width + 20),
    Math.max(0, innerWidth - 280),
  );
}

function applyPdfSidebarLayout(layout: PdfSidebarLayout): void {
  pdfSidebarLayout = layout;
  const inset = sidebarLayoutInset(layout);
  stage.style.setProperty('--pdf-sidebar-left', `${layout.side === 'left' ? inset : 0}px`);
  stage.style.setProperty('--pdf-sidebar-right', `${layout.side === 'right' ? inset : 0}px`);
  stage.classList.toggle('translation-sidebar-expanded', inset > 0);
  scheduleFitWidthRefresh();
  scheduleReadingStateSave();
}

function isCurrentOpen(operation: DocumentOpenOperation): boolean {
  return (
    operation.id === openOperationId &&
    operation.epoch === documentEpoch &&
    !operation.controller.signal.aborted
  );
}

function beginDocumentOpen(
  message: string,
  loadingStage: Extract<PdfLoadingStage, 'reading-local' | 'reading-online'>,
): DocumentOpenOperation {
  readerChat.reset();
  questionPages.clear();
  element<HTMLDialogElement>('pdf-paragraph-editor').close();
  element<HTMLDialogElement>('pdf-terms-dialog').close();
  pdfHistoryDialog.close();
  pdfHistoryRestoreRequest=undefined;
  activeParagraphEdit=undefined;lastParagraphCorrection=undefined;
  void persistReadingState();
  lastReadingActivityAt = undefined;
  cachedReadingContext=undefined;delete document.documentElement.dataset.libraryReading;
  searchScope.disabled=false;
  documentTranslationViewCompare.hidden=false;documentTranslationClose.textContent=t('返回原页');
  documentTranslationPanel.querySelector('.pdf-document-translation-title strong')!.textContent=t('PDF 全文翻译');
  element<HTMLButtonElement>('pdf-library-source').hidden=true;element<HTMLButtonElement>('pdf-library-back').hidden=true;
  pdfTranslationReadingAnchor=undefined;
  pendingPdfLanguageChange = undefined;
  pdfTargetOverride = undefined;
  pdfDocumentTranslationSettings = {...pdfDocumentTranslationSettings,targetLanguage:pdfDefaultTargetLanguage};
  currentPdfContentFingerprint=undefined;pdfArchiveCapacityRevision++;pdfCorrectionFollowup.hidden=true;pdfRepairArchiveView.hidden=pdfArchiveCapacityNote.hidden=pdfArchiveCapacityBackup.hidden=true;libraryRestoreDocumentKey=undefined;
  resetPdfDocumentTranslation(true);
  currentPdfBackgroundData = undefined;
  currentReadingIdentity = undefined;
  restoringReadingState = false;
  completedTextSelectionGesture = undefined;
  resetPdfOutline();
  viewRotation = 0; fitPageActive = false;
  pdfSearchController.reset();
  resetPdfLinkHistory();
  openOperationId += 1;
  documentEpoch += 1;
  currentDocumentSessionId = crypto.randomUUID();
  openAbortController?.abort();
  openAbortController = new AbortController();
  if (openLoadingTask) {
    void openLoadingTask.destroy().catch(() => undefined);
    openLoadingTask = undefined;
  }
  const previousDocument = pdfDocument;
  pdfDocument = undefined;
  currentPdfCitation = {};
  delete documentName.dataset.citationState;
  if (previousDocument) void previousDocument.destroy().catch(() => undefined);
  regionTranslationQueue.length = 0;
  temporaryOcrPages.clear();
  pdfDocumentTranslationPageInputs=[];
  if (activeRegionTranslation) activeRegionTranslation.cancelled = true;
  updateRegionAction();
  clearDocument();
  readingHintTarget=undefined;readingHintResumePage=undefined;pdfReadingHints.reset();
  readingAnnotations.reset();
  void selectionTranslator.then((controller) => controller.reset());
  setDocumentControls(false);
  pageJump.hidden = true;
  setLoading(message, loadingStage);
  showNotice(undefined);
  emptyState.hidden = true;
  viewer.hidden = true;
  return {
    id: openOperationId,
    epoch: documentEpoch,
    controller: openAbortController,
  };
}

function completeDocumentOpen(operation: DocumentOpenOperation): void {
  if (!isCurrentOpen(operation)) return;
  openAbortController = undefined;
  openLoadingTask = undefined;
  setLoading(undefined);
}

function clearRegionSelection(): void {
  if (activePageRecognitionRequestId) {
    const requestId = activePageRecognitionRequestId;
    activePageRecognitionRequestId = undefined;
    void browser.runtime.sendMessage({
      type: 'CANCEL_TRANSLATION',
      payload: { requestId },
    } satisfies RuntimeMessage).catch(() => undefined);
  }
  activeRegion?.box.remove();
  activeRegion?.confirm?.remove();
  activeRegion = undefined;
}

function setRegionMode(mode: RegionSelectionMode): void {
  regionMode = pdfDocument ? mode : 'off';
  clearRegionSelection();
  viewer.classList.toggle('region-mode', isRegionModeActive());
  updateRegionAction();
  if (isRegionModeActive()) {
    window.getSelection()?.removeAllRanges();
    showNotice(
      regionMode === 'continuous'
        ? t('连续框选已开启 · 可逐个发送 · Esc 退出')
        : t('拖动框选一次 · Esc 取消'),
      { transient: true, tone: 'info' },
    );
  } else {
    showNotice(undefined);
  }
}

function clearDocument(): void {
  pdfLinkPeek.dismiss();
  pdfLinkPeek.clearCache();
  clearPendingWheelZoom();
  setRegionMode('off');
  clearSourceRegionHighlight();
  renderGeneration += 1;
  if (retentionFrame !== undefined) cancelAnimationFrame(retentionFrame);
  retentionFrame = undefined;
  pageObserver?.disconnect();
  pageObserver = undefined;
  for (const task of activeRenderTasks.values()) task.cancel();
  activeRenderTasks.clear();
  for (const builder of activeTextLayerBuilders.values()) builder.cancel();
  activeTextLayerBuilders.clear();
  viewer.replaceChildren();
  window.getSelection()?.removeAllRanges();
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function visiblePageAnchor(preferReadingPoint = true): PageAnchor {
  const pages = [...viewer.querySelectorAll<HTMLElement>('.pdf-page')];
  if (pages.length === 0) return { pageNumber: 1, ratio: 0 };
  const stageRect = stage.getBoundingClientRect();
  const anchorY = stageRect.top + 12;
  let closestPage = pages[0]!;
  let closestDistance = Number.POSITIVE_INFINITY;
  let anchorPage: HTMLElement | undefined;
  let anchorPageVisibleHeight = 0;
  let dominantPage = pages[0]!;
  let dominantVisibleHeight = 0;
  for (const page of pages) {
    const rect = page.getBoundingClientRect();
    const visibleHeight = Math.max(
      0,
      Math.min(rect.bottom, stageRect.bottom) - Math.max(rect.top, stageRect.top),
    );
    if (visibleHeight > dominantVisibleHeight) {
      dominantPage = page;
      dominantVisibleHeight = visibleHeight;
    }
    if (rect.top <= anchorY && rect.bottom >= anchorY) {
      anchorPage = page;
      anchorPageVisibleHeight = visibleHeight;
    }
    const distance = Math.min(Math.abs(rect.top - anchorY), Math.abs(rect.bottom - anchorY));
    if (distance >= closestDistance) continue;
    closestPage = page;
    closestDistance = distance;
  }
  // Preserve the point actually being read, including a short page above a
  // taller neighbour. A dominant-page heuristic loses that offset on restore.
  const selectedPage = anchorPage && (preferReadingPoint || dominantPage === anchorPage ||
    dominantVisibleHeight < anchorPageVisibleHeight * 1.5)
    ? anchorPage : dominantVisibleHeight > 0 ? dominantPage : closestPage;
  const rect = selectedPage.getBoundingClientRect();
  return {
    pageNumber: Number(selectedPage.dataset.pageNumber) || 1,
    ratio: rect.height > 0 ? clamp((anchorY - rect.top) / rect.height, 0, 1) : 0,
  };
}

function currentPdfReadingState(): PdfReadingState | undefined {
  if (!(pdfDocument||cachedReadingContext) || !(currentReadingIdentity || currentPdfContentFingerprint) || restoringReadingState) return undefined;
  const anchor = visiblePageAnchor();
  const translation=currentPdfTranslationReadingAnchor();
  return {
    pageNumber: anchor.pageNumber,
    pageRatio: anchor.ratio,
    zoomLevel: currentZoom(),
    fitWidth: fitWidthActive,
    ...(fitPageActive ? {fitPage:true as const} : {}),
    ...(viewRotation ? {rotation:viewRotation as 90|180|270} : {}),
    sidebarExpanded: pdfSidebarLayout.expanded,
    updatedAt: lastReadingActivityAt ?? Date.now(),
    ...(translation ? {translation} : {}),
  };
}

function currentPdfTranslationReadingAnchor(): PdfTranslationReadingAnchor | undefined {
  if (documentTranslationPanel.hidden || !pdfDocumentTranslationBlocksState.length) return pdfTranslationReadingAnchor;
  if (pdfDocumentTranslationViewMode === 'compare') return {...pdfTranslationReadingAnchor,
    mode: 'compare', pageNumber: visiblePageAnchor().pageNumber, offsetRatio: pdfTranslationReadingAnchor?.offsetRatio ?? 0};
  const bounds = documentTranslationPages.getBoundingClientRect();
  const element = [...documentTranslationPages.querySelectorAll<HTMLElement>('[data-translation-block]')].find(node => {
    const rect=node.getBoundingClientRect();return rect.height>0 && rect.bottom>bounds.top+4 && rect.top<bounds.bottom;
  });
  const block = pdfDocumentTranslationBlocksState.find(block=>block.id===element?.dataset.translationBlock);
  if (!element || !block) return pdfTranslationReadingAnchor;
  const rect=element.getBoundingClientRect();
  return {mode:'reading',signature:block.sessionSignature,pageNumber:block.pageNumber,
    offsetRatio:clamp((bounds.top-rect.top)/Math.max(1,rect.height),0,1)};
}

function restorePdfTranslationReadingAnchor(): void {
  const anchor=pdfTranslationReadingAnchor;
  if (!anchor || documentTranslationPanel.hidden) return;
  setPdfDocumentTranslationViewMode(anchor.mode);
  if (anchor.mode !== 'reading') return;
  // Local MathML rendering replaces formula placeholders asynchronously. Wait
  // for that one render and its fonts before measuring the saved paragraph.
  void Promise.allSettled([...pendingPdfTranslationRenders]).then(() => {
    void documentTranslationPages.offsetHeight;
    return document.fonts.ready;
  }).then(() => requestAnimationFrame(()=>{
    if (pdfTranslationReadingAnchor!==anchor || documentTranslationPanel.hidden) return;
    const visible=pdfDocumentTranslationBlocksState.filter(block=>block.included&&block.status!=='idle');
    const block=visible.find(block=>block.sessionSignature===anchor.signature) ??
      [...visible].sort((a,b)=>Math.abs(a.pageNumber-anchor.pageNumber)-Math.abs(b.pageNumber-anchor.pageNumber))[0];
    const element=block&&documentTranslationPages.querySelector<HTMLElement>(`[data-translation-block="${block.id}"]`);
    if (!element) return;
    const bounds=documentTranslationPages.getBoundingClientRect(),rect=element.getBoundingClientRect();
    documentTranslationPages.scrollTop+=rect.top-bounds.top+rect.height*anchor.offsetRatio;
    pdfDocumentTranslationReadingScrollTop=documentTranslationPages.scrollTop;
    scheduleReadingStateSave();
  }));
}

async function persistReadingState(opened=false): Promise<void> {
  if (readingStateSaveTimer) clearTimeout(readingStateSaveTimer);
  readingStateSaveTimer = undefined;
  const identity = currentPdfContentFingerprint ? `pdf-content:${currentPdfContentFingerprint}` : currentReadingIdentity;
  const state = currentPdfReadingState();
  if (!identity || !state) return;
  if (currentPdfContentFingerprint) {
    // The worker finishes this write even when the reader closes immediately.
    await browser.runtime.sendMessage({
      type: 'SAVE_PDF_READING_STATE',
      payload: { fingerprint: currentPdfContentFingerprint, state,...(opened?{opened:true as const}:{}),
        document:{title:(documentName.textContent?.trim()||'PDF').slice(0,120),...(pdfDocument?{pageCount:pdfDocument.numPages}:{})} },
    } satisfies RuntimeMessage).catch(() => undefined);
  } else {
    await savePdfReadingState(identity, state).catch(() => undefined);
  }
}

function scheduleReadingStateSave(): void {
  if (!(currentReadingIdentity || currentPdfContentFingerprint) || restoringReadingState) return;
  // Compare reading activity across windows, including when a pending save is flushed on close.
  lastReadingActivityAt = Date.now();
  if (readingStateSaveTimer) clearTimeout(readingStateSaveTimer);
  readingStateSaveTimer = setTimeout(() => {
    readingStateSaveTimer = undefined;
    void persistReadingState();
  }, 320);
}

const pdfExportModal = bindPdfExportDialog({
  openButton: documentTranslationExportOpen,
  dialog: pdfExportDialog,
  closeButton: pdfExportDialogClose,
  actionsContainer: documentTranslationExportActions,
});
const pdfSyncScroll = createPdfCompareSyncScrollController({
  toggleButton: pdfDocumentSyncScroll,
  translationPages: documentTranslationPages,
  isCompareActive: () => !documentTranslationPanel.hidden && pdfDocumentTranslationViewMode === 'compare',
  getDisplayedPage: () => pdfDocumentTranslationDisplayedPage,
  getVisibleAnchor: () => visiblePageAnchor(false),
});

documentTranslationPages.addEventListener('scroll', () => {
  pdfSyncScroll.onRightPaneScroll();
  if (pdfDocumentTranslationViewMode === 'reading') scheduleReadingStateSave();
}, {passive:true});

function scrollToPageAnchor(anchor: PageAnchor): void {
  const page = viewer.querySelector<HTMLElement>(
    `.pdf-page[data-page-number="${anchor.pageNumber}"]`,
  );
  if (!page) return;
  stage.scrollTop = Math.max(0, page.offsetTop + page.offsetHeight * clamp(anchor.ratio, 0, 1) - 12);
}

function placePdfLinkReturn(): void {
  // A single return action stays out of the text. In a narrow reading
  // view the open search panel covers the title, but has a spare scope row.
  const reading = !documentTranslationPanel.hidden && pdfDocumentTranslationViewMode === 'reading';
  if (pdfLinkHistory.length && reading && !searchPanel.hidden && matchMedia('(max-width: 760px)').matches) {
    if (pdfLinkReturn.parentElement !== searchPanel) searchResults.before(pdfLinkReturn);
    return;
  }
  const host = !pdfLinkHistory.length ? stage : reading ? translationTitle : pdfToolbarBrand;
  if (pdfLinkReturn.parentElement !== host) host.prepend(pdfLinkReturn);
}

function updatePdfLinkReturn(): void {
  const target = pdfLinkHistory.at(-1);
  placePdfLinkReturn();
  pdfLinkReturn.hidden = !target;
  if (!target) {
    pdfLinkReturn.textContent = t('← 返回');
    pdfLinkReturn.removeAttribute('title');
    pdfLinkReturn.removeAttribute('aria-label');
    return;
  }
  if (target.summaryReturn?.kind === 'passage') {
    pdfLinkReturn.textContent = t('← 返回解释');
    pdfLinkReturn.title = pdfLinkReturn.ariaLabel = t('返回刚才的解释');
    return;
  }
  if (target.translationOrigin) {
    pdfLinkReturn.textContent = t('← 返回译文');
    pdfLinkReturn.title = msg`返回查阅前的第 ${target.reading?.page ?? target.pageNumber} 页`;
    pdfLinkReturn.ariaLabel = pdfLinkReturn.textContent;
    return;
  }
  if(target.summaryReturn){const recap=target.summaryReturn.kind==='recap';pdfLinkReturn.textContent=recap?t('← 返回回顾'):t('← 返回小结');pdfLinkReturn.title=pdfLinkReturn.ariaLabel=recap?t('返回刚才的阅读回顾'):t('返回刚才的小结');return}
  const page=target.reading?.page??target.pageNumber;
  pdfLinkReturn.textContent = msg`← 返回第 ${page} 页`;
  pdfLinkReturn.title = msg`返回查阅前的第 ${page} 页`;
  pdfLinkReturn.setAttribute('aria-label', pdfLinkReturn.title);
}

function resetPdfLinkHistory(): void {
  pendingSourceNavigation?.abort();
  translationNavigation++;
  pdfLinkHistory.length = 0;
  updatePdfLinkReturn();
}

function captureTranslationOrigin(origin: HTMLElement): TranslationOrigin | undefined {
  const block = origin.closest<HTMLElement>('[data-translation-block]');
  if (!block?.dataset.translationBlock) return;
  return {
    blockId: block.dataset.translationBlock,
    signature: block.dataset.readingSignature,
    citation: [...block.querySelectorAll<HTMLElement>('.pdf-translation-citation')].indexOf(origin),
    key: origin.dataset.citation,
    offset: origin.getBoundingClientRect().top - documentTranslationPages.getBoundingClientRect().top,
  };
}

function restoreTranslationOrigin(origin: TranslationOrigin): HTMLElement | undefined {
  const block = documentTranslationPages.querySelector<HTMLElement>(
    `[data-translation-block="${CSS.escape(origin.blockId)}"]`,
  );
  if (!block || block.dataset.readingSignature !== origin.signature || !block.getClientRects().length) return;
  const align = (item: HTMLElement) => {
    // Compensate for changed line wrapping after a resize or a window switch.
    const offset = item.getBoundingClientRect().top - documentTranslationPages.getBoundingClientRect().top;
    if (Math.abs(offset - origin.offset) > 1) documentTranslationPages.scrollTop += offset - origin.offset;
    return item;
  };
  if (origin.citation < 0) return align(block);
  const find = () => block.querySelectorAll<HTMLElement>('.pdf-translation-citation')[origin.citation];
  const citation = find();
  if (citation) return citation.dataset.citation === origin.key ? align(citation) : block;
  // Rotation invalidates PDF coordinates. Focus the row immediately, then
  // refine the focus only if the user is still waiting at the same spot.
  const top = documentTranslationPages.scrollTop, navigation = translationNavigation;
  void translatedCitations.prepare(block).then(() => {
    const link = find();
    if (link && link.dataset.citation === origin.key && navigation === translationNavigation &&
        document.activeElement === block && documentTranslationPages.scrollTop === top &&
        document.getSelection()?.isCollapsed && link.getClientRects().length) {
      align(link).focus({ preventScroll: true });
    }
  });
  return block;
}

function pushPdfLinkHistory(anchor: PageAnchor, summaryReturn?: ReadingSummaryReturn | PassageReturn, origin?: HTMLElement): void {
  if (!origin) translationNavigation++;
  const translationOrigin = origin && captureTranslationOrigin(origin);
  const originPage = origin?.closest<HTMLElement>('.pdf-document-translation-page')?.dataset.pageNumber;
  const reading = {
    mode: pdfDocumentTranslationViewMode, hidden: documentTranslationPanel.hidden,
    top: documentTranslationPages.scrollTop, left: documentTranslationPages.scrollLeft, sourceLeft: stage.scrollLeft,
    // Keep the exact top edge in anchor, but label the return with the
    // page being read. The top few lines may belong to the previous page.
    page: !documentTranslationPanel.hidden && pdfDocumentTranslationViewMode === 'reading'
      ? Number(originPage) || currentPdfTranslationReadingAnchor()?.pageNumber || anchor.pageNumber
      : translationOrigin ? pdfDocumentTranslationDisplayedPage : visiblePageAnchor(false).pageNumber,
  };
  const previous = pdfLinkHistory.at(-1);
  if (
    !summaryReturn && !previous?.summaryReturn && previous?.pageNumber === anchor.pageNumber &&
    Math.abs(previous.ratio - anchor.ratio) < 0.01 && previous.rotation === viewRotation &&
    JSON.stringify(previous.reading) === JSON.stringify(reading) &&
    JSON.stringify(previous.translationOrigin) === JSON.stringify(translationOrigin)
  ) return;
  const entry = { ...anchor, rotation: viewRotation, reading,
    ...(summaryReturn ? { summaryReturn } : {}), ...(translationOrigin ? { translationOrigin } : {}) };
  pdfLinkHistory.push(entry);
  summaryReturn?.onCancel(()=>{delete entry.summaryReturn;updatePdfLinkReturn()});
  if (pdfLinkHistory.length > PDF_LINK_HISTORY_LIMIT) pdfLinkHistory.shift();
  updatePdfLinkReturn();
}

function jumpToPdfLinkDestination(
  target: ResolvedPdfLinkDestination,
  rememberOrigin = true,
  focusReturn = false,
): void {
  const pdf = pdfDocument;
  if (!pdf) return;
  if (rememberOrigin) {
    const origin = visiblePageAnchor();
    pushPdfLinkHistory(origin);
    readingNavStack.recordJump(origin, { pageNumber: target.pageNumber, ratio: target.ratio ?? 0 });
  }
  scrollToPageAnchor(target);
  const pageElement = viewer.querySelector<HTMLElement>(
    `.pdf-page[data-page-number="${target.pageNumber}"]`,
  );
  if (pageElement) requestPageRender(pdf, pageElement, renderGeneration);
  updatePageControl(target);
  schedulePageRetention();
  scheduleReadingStateSave();
  updatePdfLinkReturn();
  if (focusReturn) pdfLinkReturn.focus({ preventScroll: true });
}

async function restorePdfLinkHistory(action: 'back' | 'reading'): Promise<void> {
  const summary = pdfLinkHistory.at(-1)?.summaryReturn;
  if (summary && hasReadingDraft()) {
    showNotice(summary.kind === 'passage'
      ? t('请先保存或取消未完成的编辑，再返回解释。')
      : summary.kind === 'recap'
      ? t('请先保存或取消未完成的编辑，再返回阅读回顾。')
      : t('请先保存或取消未完成的编辑，再返回小结。'));
    return;
  }
  if (pdfSearchController.hasSavedSourceReturn()) pdfSearchController.close(false);
  const target = pdfLinkHistory.pop();
  if (!target) return;
  pendingSourceNavigation?.abort();
  const epoch = documentEpoch, navigation = ++translationNavigation;
  pdfLinkPeek.dismiss();
  if (target.translationOrigin) clearSourceRegionHighlight();
  const { reading } = target;
  if (reading) {
    documentTranslationPanel.hidden = reading.hidden;
    // Suppress the mode switch's old compare anchor. This snapshot owns return.
    pdfTranslationReadingAnchor = undefined;
    pdfDocumentTranslationReadingScrollTop = reading.top;
    setPdfDocumentTranslationViewMode(reading.mode);
    updatePdfDocumentTranslationInset();
  }
  // Switching back to reading must leave the PDF on the page just inspected.
  // Only explicit history navigation rewinds the original page and rotation.
  if (action === 'back') {
    if (target.rotation !== undefined && target.rotation !== viewRotation) await changeViewRotation(target.rotation);
    if (epoch !== documentEpoch || navigation !== translationNavigation) return;
    if (fitWidthActive || fitPageActive) await fitDocumentToAvailableWidth(target);
    if (epoch !== documentEpoch || navigation !== translationNavigation) return;
    jumpToPdfLinkDestination({ ...target, destinationLabel: msg`第 ${target.pageNumber} 页` }, false);
    if (reading) {
      if (reading.hidden || reading.mode === 'compare') {
        updatePageControl({ pageNumber: reading.page, ratio: target.ratio });
      } else {
        syncPdfDocumentTranslationCurrentPage(reading.page);
      }
      stage.scrollLeft = reading.sourceLeft;
    }
  }
  if (reading) {
    documentTranslationPages.scrollTop = reading.top;
    documentTranslationPages.scrollLeft = reading.left;
    scheduleReadingStateSave();
  }
  updatePdfLinkReturn();
  const origin = target.translationOrigin && restoreTranslationOrigin(target.translationOrigin);
  if (origin) origin.focus({ preventScroll: true });
  else if (!pdfLinkReturn.hidden) pdfLinkReturn.focus({ preventScroll: true });
  else stage.focus({ preventScroll: true });
  target.summaryReturn?.resume();
}

pdfLinkReturn.addEventListener('click', () => void restorePdfLinkHistory('back'));

function updatePageControl(anchor = visiblePageAnchor(false)): void {
  updatePdfReadingProgress(anchor);
  const committed = pageJumpCommittedByEnter === pageNumberInput.value;
  if (document.activeElement !== pageNumberInput || committed) {
    const next = String(anchor.pageNumber);
    if (pageNumberInput.value !== next) {
      pageNumberInput.value = next;
      // A committed jump keeps the number selected for the next jump. Follow
      // source links while focused, but never overwrite an unsubmitted edit.
      if (committed) pageJumpCommittedByEnter = next;
    }
  }
  thumbnails.markCurrent(anchor.pageNumber);
  syncPdfOutlineCurrent(anchor.pageNumber);
  syncPdfBookmarkCurrent(anchor.pageNumber);
  syncPdfDocumentTranslationCurrentPage(anchor.pageNumber);
}

function currentPdfBookmark(pageNumber = visiblePageAnchor().pageNumber): PdfReadingBookmark | undefined {
  return pdfReadingBookmarks.find((bookmark) => bookmark.pageNumber === pageNumber);
}

function updatePdfNavigationStatus(): void {
  outlineStatus.textContent = activePdfNavigationView === 'outline'
    ? msg`${pdfOutlineEntryMap.size} 项`
    : activePdfNavigationView === 'thumbnails' ? msg`共 ${pdfDocument?.numPages ?? 0} 页`
    : msg`${pdfReadingBookmarks.length} 个书签`;
}

function syncPdfBookmarkCurrent(pageNumber: number): void {
  const current = currentPdfBookmark(pageNumber);
  for (const item of bookmarkList.querySelectorAll<HTMLElement>('.pdf-bookmark-item')) {
    const isCurrent = Number(item.dataset.bookmarkPage) === pageNumber;
    item.classList.toggle('is-current', isCurrent);
    const jump = item.querySelector<HTMLElement>('.pdf-bookmark-jump');
    if (isCurrent) jump?.setAttribute('aria-current', 'location');
    else jump?.removeAttribute('aria-current');
  }
  bookmarkAdd.disabled = !currentReadingIdentity || Boolean(current) ||
    pdfReadingBookmarks.length >= MAX_PDF_BOOKMARKS_PER_DOCUMENT;
  bookmarkAdd.textContent = current ? t('✓ 当前页已添加') : t('＋ 添加当前页');
  bookmarkAdd.title = !currentReadingIdentity
    ? t('当前文档无法建立本地匿名标识')
    : current
      ? t('当前页已有书签')
      : pdfReadingBookmarks.length >= MAX_PDF_BOOKMARKS_PER_DOCUMENT
        ? msg`每份 PDF 最多 ${MAX_PDF_BOOKMARKS_PER_DOCUMENT} 个书签`
        : t('将当前阅读页加入书签');
  bookmarkStatus.textContent = `${pdfReadingBookmarks.length} / ${MAX_PDF_BOOKMARKS_PER_DOCUMENT}`;
}

function persistPdfBookmarks(): void {
  const identity = currentPdfContentFingerprint?`pdf-content:${currentPdfContentFingerprint}`:currentReadingIdentity;
  if (!identity) return;
  const epoch = documentEpoch;
  const revision = ++bookmarkSaveRevision;
  const snapshot = pdfReadingBookmarks.map((bookmark) => ({ ...bookmark }));
  bookmarkSaveQueue = bookmarkSaveQueue.catch(() => undefined).then(async () => {
    try {
      const saved = await savePdfReadingBookmarks(identity, snapshot);
      if (
        (currentPdfContentFingerprint?`pdf-content:${currentPdfContentFingerprint}`:currentReadingIdentity) !== identity ||
        documentEpoch !== epoch ||
        bookmarkSaveRevision !== revision
      ) return;
      pdfReadingBookmarks = saved.bookmarks;
      renderPdfBookmarks();
    } catch {
      if ((currentPdfContentFingerprint?`pdf-content:${currentPdfContentFingerprint}`:currentReadingIdentity) === identity && documentEpoch === epoch) {
        showNotice(t('书签暂时无法保存，请稍后重试。'), { tone: 'warning', transient: true });
      }
    }
  });
}

function navigateToPdfBookmark(bookmark: PdfReadingBookmark): void {
  const pdf = pdfDocument;
  if (!pdf) return;
  scrollToPageAnchor({ pageNumber: bookmark.pageNumber, ratio: 0 });
  const pageElement = viewer.querySelector<HTMLElement>(
    `.pdf-page[data-page-number="${bookmark.pageNumber}"]`,
  );
  if (pageElement) requestPageRender(pdf, pageElement, renderGeneration);
  updatePageControl({ pageNumber: bookmark.pageNumber, ratio: 0 });
  schedulePageRetention();
  scheduleReadingStateSave();
  if (matchMedia('(max-width: 560px)').matches) {
    closePdfOutline(false);
    stage.focus({ preventScroll: true });
  }
}

function renderPdfBookmarkEditor(
  item: HTMLElement,
  bookmark: PdfReadingBookmark,
): void {
  const editor = document.createElement('form');
  editor.className = 'pdf-bookmark-editor';
  const label = document.createElement('input');
  label.type = 'text';
  label.maxLength = MAX_PDF_BOOKMARK_LABEL_LENGTH;
  label.value = bookmark.label;
  label.placeholder = msg`第 ${bookmark.pageNumber} 页`;
  label.setAttribute('aria-label', t('书签名称'));
  const note = document.createElement('textarea');
  note.maxLength = MAX_PDF_BOOKMARK_NOTE_LENGTH;
  note.value = bookmark.note;
  note.placeholder = t('备注（可选）');
  note.setAttribute('aria-label', t('书签备注'));
  const actions = document.createElement('div');
  actions.className = 'pdf-bookmark-editor-actions';
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.textContent = t('取消');
  const save = document.createElement('button');
  save.type = 'submit';
  save.className = 'save';
  save.textContent = t('保存');
  actions.append(cancel, save);
  editor.append(label, note, actions);
  cancel.addEventListener('click', () => {
    editingPdfBookmarkId = undefined;
    renderPdfBookmarks();
  });
  editor.addEventListener('submit', (event) => {
    event.preventDefault();
    const updated = normalizePdfReadingBookmark({
      ...bookmark,
      label: label.value,
      note: note.value,
      updatedAt: Date.now(),
    });
    if (!updated) return;
    pdfReadingBookmarks = pdfReadingBookmarks.map((candidate) => (
      candidate.id === bookmark.id ? updated : candidate
    ));
    editingPdfBookmarkId = undefined;
    renderPdfBookmarks();
    persistPdfBookmarks();
  });
  editor.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    editingPdfBookmarkId = undefined;
    renderPdfBookmarks();
  });
  item.append(editor);
  queueMicrotask(() => label.focus({ preventScroll: true }));
}

function renderPdfBookmarks(focusId?: string): void {
  const fragment = buildPdfBookmarksFragment({
    bookmarks: pdfReadingBookmarks,
    editingBookmarkId: editingPdfBookmarkId,
    onJump: (bookmark) => navigateToPdfBookmark(bookmark),
    onEdit: (bookmark) => {
      editingPdfBookmarkId = bookmark.id;
      renderPdfBookmarks();
    },
    onDelete: (bookmark) => {
      pdfReadingBookmarks = pdfReadingBookmarks.filter((candidate) => candidate.id !== bookmark.id);
      if (editingPdfBookmarkId === bookmark.id) editingPdfBookmarkId = undefined;
      renderPdfBookmarks();
      persistPdfBookmarks();
    },
    onRenderEditor: (container, bookmark) => renderPdfBookmarkEditor(container, bookmark),
  });
  bookmarkList.replaceChildren(fragment);
  bookmarkEmpty.hidden = pdfReadingBookmarks.length > 0;
  updatePdfNavigationStatus();
  syncPdfBookmarkCurrent(visiblePageAnchor().pageNumber);
  if (!focusId) return;
  const focusTarget = [...bookmarkList.querySelectorAll<HTMLButtonElement>('.pdf-bookmark-jump')]
    .find((button) => button.closest<HTMLElement>('.pdf-bookmark-item')?.dataset.bookmarkId === focusId);
  focusTarget?.focus({ preventScroll: true });
}

function addCurrentPdfBookmark(): void {
  if (!currentReadingIdentity || !pdfDocument) return;
  const pageNumber = visiblePageAnchor().pageNumber;
  if (currentPdfBookmark(pageNumber) || pdfReadingBookmarks.length >= MAX_PDF_BOOKMARKS_PER_DOCUMENT) {
    syncPdfBookmarkCurrent(pageNumber);
    return;
  }
  const now = Date.now();
  const bookmark = normalizePdfReadingBookmark({
    id: crypto.randomUUID(),
    pageNumber,
    label: msg`第 ${pageNumber} 页`,
    note: '',
    createdAt: now,
    updatedAt: now,
  });
  if (!bookmark) return;
  pdfReadingBookmarks = [...pdfReadingBookmarks, bookmark]
    .sort((left, right) => left.pageNumber - right.pageNumber);
  renderPdfBookmarks(bookmark.id);
  persistPdfBookmarks();
}

function setPdfNavigationView(view: PdfNavigationView, focusTab = false): void {
  activePdfNavigationView = view === 'outline' && !pdfOutlineEntries.length ? 'bookmarks' : view;
  outlineTab.hidden = !pdfOutlineEntries.length;
  for (const [tab,name] of [[outlineTab,'outline'],[thumbnailsTab,'thumbnails'],[bookmarksTab,'bookmarks']] as const) {
    const selected = activePdfNavigationView === name;
    tab.setAttribute('aria-selected',String(selected)); tab.tabIndex = selected ? 0 : -1;
    if (selected && focusTab) tab.focus({preventScroll:true});
  }
  outlineTree.hidden = activePdfNavigationView !== 'outline';
  bookmarksPanel.hidden = activePdfNavigationView !== 'bookmarks';
  thumbnailsPanel.hidden = activePdfNavigationView !== 'thumbnails';
  thumbnails.show(!outlinePanel.hidden && !thumbnailsPanel.hidden,visiblePageAnchor(false).pageNumber);
  updatePdfNavigationStatus();
  if (!bookmarksPanel.hidden) renderPdfBookmarks();
}

function visiblePdfOutlineEntryId(): string | undefined {
  let entry = currentPdfOutlineEntryId
    ? pdfOutlineEntryMap.get(currentPdfOutlineEntryId)
    : undefined;
  while (entry?.parentId && !pdfOutlineExpandedIds.has(entry.parentId)) {
    entry = pdfOutlineEntryMap.get(entry.parentId);
  }
  return entry?.id;
}

function applyPdfOutlineCurrentState(): void {
  for (const action of outlineTree.querySelectorAll<HTMLElement>('.pdf-outline-action')) {
    action.classList.remove('is-current');
    action.removeAttribute('aria-current');
  }
  const visibleId = visiblePdfOutlineEntryId();
  if (!visibleId) return;
  const action = outlineTree.querySelector<HTMLElement>(
    `.pdf-outline-action[data-outline-id="${visibleId}"]`,
  );
  action?.classList.add('is-current');
  action?.setAttribute('aria-current', 'location');
}

function syncPdfOutlineCurrent(pageNumber: number): void {
  const nextId = pdfOutlineEntryForPage(pdfOutlineEntries, pageNumber)?.id;
  if (nextId === currentPdfOutlineEntryId) return;
  currentPdfOutlineEntryId = nextId;
  applyPdfOutlineCurrentState();
}

function renderPdfOutline(focusId?: string): void {
  const fragment = buildPdfOutlineFragment(pdfOutlineEntries, pdfOutlineExpandedIds);
  outlineTree.replaceChildren(fragment);
  applyPdfOutlineCurrentState();
  if (!focusId) return;
  outlineTree.querySelector<HTMLButtonElement>(
    `.pdf-outline-action[data-outline-id="${focusId}"]`,
  )?.focus({ preventScroll: true });
}

function togglePdfOutlineEntry(entryId: string, focusAfter = true): void {
  const entry = pdfOutlineEntryMap.get(entryId);
  if (!entry?.children.length) return;
  if (pdfOutlineExpandedIds.has(entryId)) pdfOutlineExpandedIds.delete(entryId);
  else pdfOutlineExpandedIds.add(entryId);
  renderPdfOutline(focusAfter ? entryId : undefined);
}

function revealCurrentPdfOutlineEntry(): void {
  let entry = currentPdfOutlineEntryId
    ? pdfOutlineEntryMap.get(currentPdfOutlineEntryId)
    : undefined;
  while (entry?.parentId) {
    pdfOutlineExpandedIds.add(entry.parentId);
    entry = pdfOutlineEntryMap.get(entry.parentId);
  }
}

function closePdfOutline(restoreFocus = true): void {
  if (outlinePanel.hidden) return;
  outlinePanel.hidden = true;
  thumbnails.show(false);
  openOutline.setAttribute('aria-expanded', 'false');
  if (restoreFocus) {
    const target = outlineReturnFocus?.isConnected ? outlineReturnFocus : openOutline;
    const menu = target.closest<HTMLDetailsElement>('details:not([open])');
    (menu?.querySelector<HTMLElement>(':scope > summary') ?? target).focus({ preventScroll: true });
  }
  outlineReturnFocus = undefined;
}

function openPdfOutline(): void {
  if (!pdfDocument) return;
  pdfSearchController.close(false);
  outlineReturnFocus = document.activeElement instanceof HTMLElement
    ? document.activeElement
    : openOutline;
  outlinePanel.hidden = false;
  openOutline.setAttribute('aria-expanded', 'true');
  setPdfNavigationView(activePdfNavigationView);
  if (activePdfNavigationView === 'outline') {
    revealCurrentPdfOutlineEntry();
    renderPdfOutline();
    const focusId = visiblePdfOutlineEntryId();
    const target = focusId
      ? outlineTree.querySelector<HTMLButtonElement>(
          `.pdf-outline-action[data-outline-id="${focusId}"]`,
        )
      : outlineTree.querySelector<HTMLButtonElement>('.pdf-outline-action');
    target?.focus({ preventScroll: true });
  } else if (activePdfNavigationView === 'thumbnails') {
    thumbnailsPanel.querySelector<HTMLElement>('[aria-current="page"]')?.focus({preventScroll:true});
  } else {
    renderPdfBookmarks();
    const current = currentPdfBookmark();
    const target = current
      ? [...bookmarkList.querySelectorAll<HTMLButtonElement>('.pdf-bookmark-jump')]
        .find((button) => (
          button.closest<HTMLElement>('.pdf-bookmark-item')?.dataset.bookmarkId === current.id
        ))
      : undefined;
    (target ?? bookmarkAdd).focus({ preventScroll: true });
  }
}

function resetPdfOutline(): void {
  closePdfOutline(false);
  thumbnails.reset();
  pdfOutlineEntries = [];
  pdfOutlineEntryMap = new Map();
  pdfOutlineExpandedIds = new Set();
  currentPdfOutlineEntryId = undefined;
  outlineReturnFocus = undefined;
  activePdfNavigationView = 'bookmarks';
  pdfReadingBookmarks = [];
  editingPdfBookmarkId = undefined;
  bookmarkSaveRevision += 1;
  outlineTree.replaceChildren();
  bookmarkList.replaceChildren();
  bookmarkEmpty.hidden = false;
  outlineTab.hidden = true;
  setPdfNavigationView('bookmarks');
  outlineStatus.textContent = '';
  openOutline.hidden = true;
  openOutline.disabled = true;
  openOutline.setAttribute('aria-expanded', 'false');
}

async function resolvePdfOutlineDestination(
  pdf: PDFDocumentProxy,
  destination: string | unknown[],
  namedDestinations: Map<string, Promise<unknown[] | null>>,
  pageReferences: Map<string, Promise<number | undefined>>,
): Promise<number | undefined> {
  let explicitDestination: unknown[] | null;
  if (typeof destination === 'string') {
    let pending = namedDestinations.get(destination);
    if (!pending) {
      pending = pdf.getDestination(destination) as Promise<unknown[] | null>;
      namedDestinations.set(destination, pending);
    }
    explicitDestination = await pending;
  } else {
    explicitDestination = destination;
  }
  if (!explicitDestination?.length) return undefined;
  const reference = explicitDestination[0];
  if (typeof reference === 'number' && Number.isInteger(reference)) {
    const pageNumber = reference + 1;
    return pageNumber >= 1 && pageNumber <= pdf.numPages ? pageNumber : undefined;
  }
  if (!reference || typeof reference !== 'object' || !('num' in reference)) return undefined;
  const candidate = reference as { num: unknown; gen?: unknown };
  if (!Number.isInteger(candidate.num)) return undefined;
  const key = `${String(candidate.num)}:${String(candidate.gen ?? 0)}`;
  let pendingPage = pageReferences.get(key);
  if (!pendingPage) {
    pendingPage = pdf.getPageIndex(
      reference as Parameters<PDFDocumentProxy['getPageIndex']>[0],
    ).then((pageIndex) => {
      const pageNumber = pageIndex + 1;
      return pageNumber >= 1 && pageNumber <= pdf.numPages ? pageNumber : undefined;
    }).catch(() => undefined);
    pageReferences.set(key, pendingPage);
  }
  return pendingPage;
}

async function loadPdfOutline(pdf: PDFDocumentProxy, epoch: number): Promise<void> {
  try {
    const source = await pdf.getOutline();
    if (pdfDocument !== pdf || documentEpoch !== epoch || !Array.isArray(source)) return;
    const namedDestinations = new Map<string, Promise<unknown[] | null>>();
    const pageReferences = new Map<string, Promise<number | undefined>>();
    const result = await buildPdfOutlineEntries(
      source as unknown as PdfOutlineSourceItem[],
      (destination) => resolvePdfOutlineDestination(
        pdf,
        destination,
        namedDestinations,
        pageReferences,
      ),
    );
    if (pdfDocument !== pdf || documentEpoch !== epoch) return;
    pdfOutlineEntries = result.entries;
    const flattened = flattenPdfOutlineEntries(result.entries);
    pdfOutlineEntryMap = new Map(flattened.map((entry) => [entry.id, entry]));
    pdfOutlineExpandedIds = new Set(
      flattened.filter((entry) => entry.initiallyExpanded).map((entry) => entry.id),
    );
    currentPdfOutlineEntryId = pdfOutlineEntryForPage(
      pdfOutlineEntries,
      visiblePageAnchor().pageNumber,
    )?.id;
    outlineTab.title = result.truncated ? msg`显示前 ${flattened.length} 项` : '';
    if (flattened.length && outlinePanel.hidden) activePdfNavigationView = 'outline';
    setPdfNavigationView(activePdfNavigationView);
  } catch {
    if (pdfDocument !== pdf || documentEpoch !== epoch) return;
    pdfOutlineEntries = [];
    pdfOutlineEntryMap = new Map();
    pdfOutlineExpandedIds = new Set();
    currentPdfOutlineEntryId = undefined;
    outlineTree.replaceChildren();
    setPdfNavigationView('bookmarks');
  }
}

function navigateToPdfOutlineEntry(entry: PdfOutlineEntry): void {
  const pdf = pdfDocument;
  if (!pdf || entry.pageNumber === undefined) {
    togglePdfOutlineEntry(entry.id);
    return;
  }
  scrollToPageAnchor({ pageNumber: entry.pageNumber, ratio: 0 });
  const pageElement = viewer.querySelector<HTMLElement>(
    `.pdf-page[data-page-number="${entry.pageNumber}"]`,
  );
  if (pageElement) requestPageRender(pdf, pageElement, renderGeneration);
  updatePageControl({ pageNumber: entry.pageNumber, ratio: 0 });
  schedulePageRetention();
  scheduleReadingStateSave();
  if (matchMedia('(max-width: 560px)').matches) {
    closePdfOutline(false);
    stage.focus({ preventScroll: true });
  }
}

// Register before the selection overlay's window capture handler so Escape in
// an open PDF menu or active PDF search closes it before collapsing the sidebar.
function isEscapeInOpenPdfMenu(event: KeyboardEvent): boolean {
  return (
    event.key === 'Escape' &&
    event.target instanceof Element &&
    Boolean(event.target.closest('#pdf-reader-menu[open], #pdf-document-translation-copy-menu[open]'))
  );
}
window.addEventListener(
  'keydown',
  (event) => {
    if (keyEventDialog(event)) return;
    if (isEscapeInOpenPdfMenu(event)) {
      // The overlay also listens in window capture; close this focused menu before
      // it can consume Escape and collapse the restored reading sidebar instead.
      const menu = (event.target as Element).closest<HTMLDetailsElement>(
        '#pdf-reader-menu[open], #pdf-document-translation-copy-menu[open]',
      )!;
      event.preventDefault();
      event.stopImmediatePropagation();
      menu.open = false;
      menu.querySelector<HTMLElement>(':scope > summary')?.focus({ preventScroll: true });
    }
  },
  true,
);

const pdfSearchController = createPdfSearchController({
  elements: {
    openSearch,
    searchPanel,
    searchQuery,
    searchScope,
    searchStatus,
    searchPrevious,
    searchNext,
    searchResultsToggle,
    searchResults,
    searchClose,
    viewer,
    documentTranslationPanel,
    documentTranslationPages,
    outlinePanel,
    openOutline,
    stage,
  },
  getPdfDocument: () => pdfDocument,
  hasCachedReadingContext: () => Boolean(cachedReadingContext),
  getDocumentEpoch: () => documentEpoch,
  getViewRotation: () => viewRotation,
  getTemporaryOcrPage: (pageNumber) => temporaryOcrPages.get(pageNumber),
  getConfirmedTerms: () => pdfConfirmedTerms,
  getTranslationBlocks: () => pdfDocumentTranslationBlocksState,
  getTranslationViewMode: () => pdfDocumentTranslationViewMode,
  setTranslationViewMode: (mode) => setPdfDocumentTranslationViewMode(mode),
  updateDocumentTranslationInset: () => updatePdfDocumentTranslationInset(),
  syncDocumentTranslationCurrentPage: () => syncPdfDocumentTranslationCurrentPage(),
  closeOutline: (restoreFocus) => closePdfOutline(restoreFocus),
  placeLinkReturn: () => placePdfLinkReturn(),
  visiblePageAnchor: () => visiblePageAnchor(),
  pushLinkHistory: (anchor) => pushPdfLinkHistory(anchor),
  scrollToPageAnchor: (anchor) => scrollToPageAnchor(anchor),
  updatePageControl: (anchor) => updatePageControl(anchor),
  requestPageRender: (pdf, pageElement) => requestPageRender(pdf, pageElement, renderGeneration),
  schedulePageRetention: () => schedulePageRetention(),
});

openOutline.addEventListener('click', () => {
  if (outlinePanel.hidden) openPdfOutline();
  else closePdfOutline();
});
outlineClose.addEventListener('click', () => closePdfOutline());
outlineTab.addEventListener('click', () => setPdfNavigationView('outline'));
bookmarksTab.addEventListener('click', () => setPdfNavigationView('bookmarks'));
thumbnailsTab.addEventListener('click', () => setPdfNavigationView('thumbnails'));
for (const tab of [outlineTab, thumbnailsTab, bookmarksTab]) {
  tab.addEventListener('keydown', event => {
    if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
    event.preventDefault();
    const tabs = [outlineTab,thumbnailsTab,bookmarksTab].filter(tab => !tab.hidden);
    const index = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length-1 :
      (tabs.indexOf(tab)+(event.key==='ArrowLeft'?-1:1)+tabs.length)%tabs.length;
    const next = tabs[index]!;
    setPdfNavigationView(next===outlineTab?'outline':next===thumbnailsTab?'thumbnails':'bookmarks',true);
  });
}
bookmarkAdd.addEventListener('click', addCurrentPdfBookmark);
bookmarkList.addEventListener('keydown', (event) => {
  const jump = event.target instanceof Element
    ? event.target.closest<HTMLButtonElement>('.pdf-bookmark-jump')
    : null;
  if (!jump) return;
  const actions = [...bookmarkList.querySelectorAll<HTMLButtonElement>('.pdf-bookmark-jump')];
  const currentIndex = actions.indexOf(jump);
  let nextIndex: number | undefined;
  if (event.key === 'ArrowDown') nextIndex = Math.min(actions.length - 1, currentIndex + 1);
  else if (event.key === 'ArrowUp') nextIndex = Math.max(0, currentIndex - 1);
  else if (event.key === 'Home') nextIndex = 0;
  else if (event.key === 'End') nextIndex = actions.length - 1;
  if (nextIndex === undefined || nextIndex === currentIndex) return;
  event.preventDefault();
  actions[nextIndex]?.focus({ preventScroll: true });
});
outlineTree.addEventListener('click', (event) => {
  const target = event.target instanceof Element ? event.target : null;
  const toggle = target?.closest<HTMLButtonElement>('.pdf-outline-toggle[data-outline-toggle-id]');
  if (toggle?.dataset.outlineToggleId) {
    togglePdfOutlineEntry(toggle.dataset.outlineToggleId);
    return;
  }
  const action = target?.closest<HTMLButtonElement>('.pdf-outline-action[data-outline-id]');
  const entry = action?.dataset.outlineId
    ? pdfOutlineEntryMap.get(action.dataset.outlineId)
    : undefined;
  if (entry) navigateToPdfOutlineEntry(entry);
});
outlineTree.addEventListener('keydown', (event) => {
  const action = event.target instanceof Element
    ? event.target.closest<HTMLButtonElement>('.pdf-outline-action[data-outline-id]')
    : null;
  const entry = action?.dataset.outlineId
    ? pdfOutlineEntryMap.get(action.dataset.outlineId)
    : undefined;
  if (!action || !entry) return;
  const actions = [...outlineTree.querySelectorAll<HTMLButtonElement>('.pdf-outline-action')];
  const actionIndex = actions.indexOf(action);
  let focusTarget: HTMLButtonElement | undefined;
  if (event.key === 'ArrowDown') {
    focusTarget = actions[Math.min(actions.length - 1, actionIndex + 1)];
  } else if (event.key === 'ArrowUp') {
    focusTarget = actions[Math.max(0, actionIndex - 1)];
  } else if (event.key === 'Home') {
    focusTarget = actions[0];
  } else if (event.key === 'End') {
    focusTarget = actions.at(-1);
  } else if (event.key === 'ArrowRight' && entry.children.length) {
    if (!pdfOutlineExpandedIds.has(entry.id)) {
      event.preventDefault();
      togglePdfOutlineEntry(entry.id);
      return;
    }
    focusTarget = actions.find((candidate) => (
      pdfOutlineEntryMap.get(candidate.dataset.outlineId ?? '')?.parentId === entry.id
    ));
  } else if (event.key === 'ArrowLeft') {
    if (entry.children.length && pdfOutlineExpandedIds.has(entry.id)) {
      event.preventDefault();
      togglePdfOutlineEntry(entry.id);
      return;
    }
    focusTarget = entry.parentId
      ? outlineTree.querySelector<HTMLButtonElement>(
          `.pdf-outline-action[data-outline-id="${entry.parentId}"]`,
        ) ?? undefined
      : undefined;
  }
  if (!focusTarget) return;
  event.preventDefault();
  focusTarget.focus({ preventScroll: true });
});
document.addEventListener('keydown', (event) => {
  if (keyEventDialog(event)||outlinePanel.hidden || event.key !== 'Escape') return;
  if (editingPdfBookmarkId) {
    event.preventDefault();
    event.stopImmediatePropagation();
    editingPdfBookmarkId = undefined;
    renderPdfBookmarks();
    return;
  }
  event.preventDefault();
  event.stopImmediatePropagation();
  closePdfOutline();
}, true);

function evictPage(pageElement: HTMLElement): void {
  if (activeRegion?.pageElement === pageElement) return;
  pageRenderRevisions.set(pageElement, (pageRenderRevisions.get(pageElement) ?? 0) + 1);
  activeRenderTasks.get(pageElement)?.cancel();
  activeRenderTasks.delete(pageElement);
  activeTextLayerBuilders.get(pageElement)?.cancel();
  activeTextLayerBuilders.delete(pageElement);
  const canvas = pageElement.querySelector<HTMLCanvasElement>('canvas');
  if (canvas) {
    canvas.width = 0;
    canvas.height = 0;
  }
  pageElement.querySelector<HTMLElement>('.textLayer')?.replaceChildren();
  pageElement.querySelector<HTMLElement>('.pdf-link-layer')?.replaceChildren();
  delete pageElement.dataset.rendered;
  delete pageElement.dataset.hasText;
  delete pageElement.dataset.linkCount;
  pageElement.removeAttribute('title');
}

function retainNearbyPages(): void {
  retentionFrame = undefined;
  if (!pdfDocument) return;
  const anchor = visiblePageAnchor();
  updatePageControl();
  const pdf = pdfDocument;
  const generation = renderGeneration;
  for (const page of viewer.querySelectorAll<HTMLElement>('.pdf-page')) {
    const pageNumber = Number(page.dataset.pageNumber);
    if (Math.abs(pageNumber - anchor.pageNumber) <= RETAINED_PAGE_RADIUS) {
      requestPageRender(pdf, page, generation);
    } else if (page.dataset.rendered) {
      evictPage(page);
    }
  }
}

function schedulePageRetention(): void {
  if (retentionFrame !== undefined) return;
  retentionFrame = requestAnimationFrame(retainNearbyPages);
}

function updatePageDimensions(
  pageElement: HTMLElement,
  width: number,
  height: number,
): void {
  const widthChanged = Math.abs(pageElement.offsetWidth - width) > 0.5;
  const heightChanged = Math.abs(pageElement.offsetHeight - height) > 0.5;
  if (!widthChanged && !heightChanged) return;
  const anchor = visiblePageAnchor();
  pageElement.style.width = `${width}px`;
  pageElement.style.height = `${height}px`;
  scrollToPageAnchor(anchor);
}

function requestPageRender(
  pdf: PDFDocumentProxy,
  pageElement: HTMLElement,
  generation: number,
): void {
  if (pageElement.dataset.rendered === 'error') {
    delete pageElement.dataset.rendered;
    pageElement.removeAttribute('title');
  }
  if (pageElement.dataset.rendered) return;
  const pageRevision = (pageRenderRevisions.get(pageElement) ?? 0) + 1;
  pageRenderRevisions.set(pageElement, pageRevision);
  pageElement.dataset.rendered = 'queued';
  const pageNumber = Number(pageElement.dataset.pageNumber);
  void pdf.getPage(pageNumber)
    .then((page) => renderPage(pdf, page, pageElement, generation, pageRevision))
    .catch((error: unknown) => {
      if (
        generation !== renderGeneration ||
        !['queued', 'loading'].includes(pageElement.dataset.rendered ?? '')
      ) return;
      pageElement.dataset.rendered = 'error';
      pageElement.title = error instanceof Error ? error.message : String(error);
    });
}

async function renderPdfLinkLayer(
  pdf: PDFDocumentProxy,
  page: PDFPageProxy,
  pageElement: HTMLElement,
  viewport: ReturnType<PDFPageProxy['getViewport']>,
  annotations: readonly unknown[],
  generation: number,
  pageRevision: number,
): Promise<void> {
  const isCurrent = (): boolean => (
    pdfDocument === pdf &&
    generation === renderGeneration &&
    pageRenderRevisions.get(pageElement) === pageRevision &&
    pageElement.dataset.rendered === 'ready'
  );
  if (!isCurrent()) return;
  const runtime = pdfRuntime;
  const layer = pageElement.querySelector<HTMLElement>('.pdf-link-layer');
  if (!runtime || !layer) return;
  const links = safePdfLinkAnnotations(
    annotations,
    runtime.AnnotationType.LINK,
    currentSourceUrl,
  );
  const prepared = await Promise.all(links.map(async (link) => ({
    link,
    action: await resolvedPdfLinkAction(pdf, link.action, page.pageNumber, viewRotation),
  })));
  if (!isCurrent()) return;
  const fragment = document.createDocumentFragment();
  let renderedCount = 0;
  for (const { link, action } of prepared) {
    if (!action) continue;
    const bounds = positionedPdfLinkRect(link.rect, viewport);
    if (!bounds) continue;
    const anchor = document.createElement('a');
    anchor.dataset.pdfLinkId = link.id;
    anchor.dataset.pdfLinkKind = action.kind;
    anchor.style.left = `${bounds.left}px`;
    anchor.style.top = `${bounds.top}px`;
    anchor.style.width = `${bounds.width}px`;
    anchor.style.height = `${bounds.height}px`;
    if (action.kind === 'external') {
      const hostname = new URL(action.url).hostname;
      anchor.href = action.url;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer nofollow';
      anchor.referrerPolicy = 'no-referrer';
      anchor.title = msg`打开外部链接：${hostname}`;
      anchor.setAttribute('aria-label', anchor.title);
    } else {
      anchor.href = `#page=${action.target.pageNumber}`;
      anchor.setAttribute('aria-label', msg`跳转到${action.target.destinationLabel}`);
      pdfLinkPeek.bindInternalLink(anchor, action.target);
      anchor.addEventListener('click', (event) => {
        event.preventDefault();
        pdfLinkPeek.dismiss();
        jumpToPdfLinkDestination(action.target, true, event.detail === 0);
      });
      anchor.addEventListener('auxclick', (event) => event.preventDefault());
    }
    fragment.append(anchor);
    renderedCount += 1;
  }
  layer.replaceChildren(fragment);
  pageElement.dataset.linkCount = String(renderedCount);
}

async function renderPage(
  pdf: PDFDocumentProxy,
  page: PDFPageProxy,
  pageElement: HTMLElement,
  generation: number,
  pageRevision: number,
): Promise<void> {
  if (
    (pageElement.dataset.rendered && pageElement.dataset.rendered !== 'queued') ||
    generation !== renderGeneration ||
    pageRenderRevisions.get(pageElement) !== pageRevision
  ) return;
  const isCurrentPageRender = (): boolean => (
    generation === renderGeneration &&
    pageRenderRevisions.get(pageElement) === pageRevision
  );
  pageElement.dataset.rendered = 'loading';
  const scale = currentZoom();
  const viewport = page.getViewport({ scale, rotation:(page.rotate+viewRotation)%360 });
  updatePageDimensions(pageElement, viewport.width, viewport.height);
  const canvas = pageElement.querySelector<HTMLCanvasElement>('canvas');
  const textContainer = pageElement.querySelector<HTMLElement>('.textLayer');
  if (!canvas || !textContainer) return;

  // Render above the CSS pixel density so thin paper fonts stay crisp at the
  // default zoom. Pages are lazy-rendered, and the dimension cap prevents an
  // unusually large page or zoom level from exhausting canvas memory.
  const desiredOutputScale = Math.min(
    Math.max((window.devicePixelRatio || 1) * 1.35, 2),
    3,
  );
  const outputScale = Math.min(
    desiredOutputScale,
    8192 / Math.max(viewport.width, 1),
    8192 / Math.max(viewport.height, 1),
    Math.sqrt(
      MAX_PAGE_CANVAS_PIXELS /
      Math.max(viewport.width * viewport.height, 1),
    ),
  );
  canvas.width = Math.max(1, Math.floor(viewport.width * outputScale));
  canvas.height = Math.max(1, Math.floor(viewport.height * outputScale));
  canvas.style.width = `${viewport.width}px`;
  canvas.style.height = `${viewport.height}px`;
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('Canvas rendering is unavailable.');

  const renderTask = page.render({
    canvas,
    canvasContext: context,
    viewport,
    ...(outputScale === 1
      ? {}
      : { transform: [outputScale, 0, 0, outputScale, 0, 0] }),
  });
  activeRenderTasks.set(pageElement, renderTask);
  const TextLayerBuilder = pdfRuntime?.TextLayerBuilder;
  if (!TextLayerBuilder) throw new Error('PDF 阅读组件尚未加载。');
  const textLayerBuilder = new TextLayerBuilder({ pdfPage: page });
  activeTextLayerBuilders.get(pageElement)?.cancel();
  activeTextLayerBuilders.set(pageElement, textLayerBuilder);
  textContainer.replaceWith(textLayerBuilder.div);
  const annotationsPromise = page.getAnnotations({ intent: 'display' }).catch(() => []);
  try {
    await Promise.all([
      renderTask.promise,
      textLayerBuilder.render({ viewport }),
    ]);
    if (!isCurrentPageRender()) return;
    pageElement.dataset.rendered = 'ready';
    const hasNativeText = Boolean(textLayerBuilder.div.textContent?.trim());
    const temporaryOcrCount = hasNativeText
      ? 0
      : renderTemporaryOcrTextLayer(
          pageElement,
          temporaryOcrPages.get(page.pageNumber),
        );
    const hasText = hasNativeText || temporaryOcrCount > 0;
    pageElement.dataset.hasText = String(hasText);
    pageElement.dataset.hasNativeText = String(hasNativeText);
    void annotationsPromise.then((annotations) => renderPdfLinkLayer(
      pdf,
      page,
      pageElement,
      viewport,
      annotations,
      generation,
      pageRevision,
    )).catch(() => {
      if (isCurrentPageRender()) pageElement.dataset.linkCount = '0';
    });
    if (!hasText && !scanHintShownForDocument && !isRegionModeActive()) {
      scanHintShownForDocument = true;
      showNotice(t('可能是扫描版 PDF'), {
        transient: true,
        tone: 'warning',
        sourceOnly: true,
        action: {
          label: t('识别本页'),
          ariaLabel: msg`识别第 ${pageElement.dataset.pageNumber ?? t('当前')} 页并生成临时文字层`,
          onClick: () => createPageRecognitionRegion(pageElement),
        },
      });
    }
    pdfSearchController.refreshHighlights();
    schedulePageRetention();
  } finally {
    if (activeRenderTasks.get(pageElement) === renderTask) {
      activeRenderTasks.delete(pageElement);
    }
    if (!isCurrentPageRender() && activeTextLayerBuilders.get(pageElement) === textLayerBuilder) {
      textLayerBuilder.cancel();
      activeTextLayerBuilders.delete(pageElement);
    }
  }
}

async function buildPages(
  pdf: PDFDocumentProxy,
  targetAnchor: PageAnchor = { pageNumber: 1, ratio: 0 },
): Promise<void> {
  clearDocument();
  const generation = renderGeneration;
  const scale = currentZoom();
  viewer.style.setProperty('--scale-factor', String(scale));
  viewer.hidden = false;
  pageObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const pageElement = entry.target as HTMLElement;
        requestPageRender(pdf, pageElement, generation);
      }
    },
    { root: stage, rootMargin: '900px 0px' },
  );

  const firstPage = await pdf.getPage(1);
  if (generation !== renderGeneration) return;
  const defaultViewport = firstPage.getViewport({ scale, rotation:(firstPage.rotate+viewRotation)%360 });
  const safeTargetPage = Math.min(pdf.numPages, Math.max(1, Math.round(targetAnchor.pageNumber)));
  // Mixed-size documents can otherwise appear too short to scroll while every
  // placeholder still has page 1's height. Resolve only the nearby window's
  // dimensions before applying the saved anchor; rendering remains lazy.
  const nearbyViewports = new Map<number, typeof defaultViewport>();
  await Promise.all(Array.from(
    { length: Math.min(pdf.numPages, safeTargetPage + RETAINED_PAGE_RADIUS) - Math.max(1, safeTargetPage - RETAINED_PAGE_RADIUS) + 1 },
    async (_, offset) => {
      const pageNumber = Math.max(1, safeTargetPage - RETAINED_PAGE_RADIUS) + offset;
      const page = await pdf.getPage(pageNumber);
      nearbyViewports.set(pageNumber, page.getViewport({ scale, rotation:(page.rotate+viewRotation)%360 }));
    },
  ));
  if (generation !== renderGeneration) return;
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const pageElement = document.createElement('article');
    pageElement.className = 'pdf-page';
    pageElement.dataset.pageNumber = String(pageNumber);
    pageElement.dataset.viewRotation = String(viewRotation);
    pageElement.ariaLabel = msg`第 ${pageNumber} 页`;
    const viewport = nearbyViewports.get(pageNumber) ?? defaultViewport;
    pageElement.style.width = `${viewport.width}px`;
    pageElement.style.height = `${viewport.height}px`;
    const canvas = document.createElement('canvas');
    canvas.ariaHidden = 'true';
    const textLayer = document.createElement('div');
    textLayer.className = 'textLayer';
    const linkLayer = document.createElement('div');
    linkLayer.className = 'pdf-link-layer';
    pageElement.append(canvas, textLayer, linkLayer);
    viewer.append(pageElement);
    pageObserver.observe(pageElement);
  }
  scrollToPageAnchor({ pageNumber: safeTargetPage, ratio: targetAnchor.ratio });
  updatePageControl({ pageNumber: safeTargetPage, ratio: targetAnchor.ratio });
  schedulePageRetention();
}

async function openPdfData(
  data: Uint8Array,
  name: string,
  operation: DocumentOpenOperation,
  sourceUrl?: string,
  initialPage?: number,
  readingIdentity?: string,
): Promise<void> {
  if (!isCurrentOpen(operation)) return;
  nativePdfSource = sourceUrl;
  setLoading(t('正在加载阅读组件…'), 'runtime');
  let nextDocument: PDFDocumentProxy | undefined;
  const nextPdfBackgroundData = data.slice();
  try {
    const readingStatePromise = readingIdentity
      ? getPdfReadingState(readingIdentity).catch(() => undefined)
      : Promise.resolve(undefined);
    const bookmarkStatePromise = readingIdentity
      ? getPdfReadingBookmarkState(readingIdentity).catch(() => ({ bookmarks: [], updatedAt: 0 }))
      : Promise.resolve({ bookmarks: [], updatedAt: 0 });
    const runtime = await loadPdfRuntime();
    if (!isCurrentOpen(operation)) return;
    setLoading(t('正在解析 PDF…'), 'parsing');
    const task = runtime.getDocument({ data, isEvalSupported: false });
    openLoadingTask = task;
    nextDocument = await task.promise;
    if (!isCurrentOpen(operation)) {
      await nextDocument.destroy();
      return;
    }
    openLoadingTask = undefined;
    let [restoredState, restoredBookmarks] = await Promise.all([
      readingStatePromise,
      bookmarkStatePromise,
    ]);
    if (!isCurrentOpen(operation)) {
      await nextDocument.destroy();
      return;
    }
    pdfDocument = nextDocument;
    currentPdfBackgroundData = nextPdfBackgroundData;
    const digest=await crypto.subtle.digest('SHA-256',nextPdfBackgroundData);
    if(!isCurrentOpen(operation))return;
    const fingerprint=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
    try{const guard=await getPdfRepairGuard(fingerprint);if(guard)pdfUncertainRepairDocuments.set(fingerprint,guard.signature);pdfRepairStorageUncertain=Boolean(guard)||pdfUncertainRepairDocuments.has(fingerprint)}catch{pdfRepairStorageUncertain=true}
    pdfRepairVersions.hidden=true;pdfRepairVersions.replaceChildren();
    await recentReading.verify(fingerprint);
    if(!isCurrentOpen(operation))return;
    currentPdfContentFingerprint=fingerprint;
    void refreshPdfRepairArchiveView();
    const contentReadingState=await getPdfReadingState(`pdf-content:${currentPdfContentFingerprint}`).catch(()=>undefined);
    if(!isCurrentOpen(operation))return;
    restoredState=contentReadingState??restoredState;
    readingHintResumePage=readingRecapPage(contentReadingState);
    const contentBookmarks=await getPdfReadingBookmarkState(`pdf-content:${currentPdfContentFingerprint}`).catch(()=>undefined);
    if(contentBookmarks&&contentBookmarks.updatedAt>=restoredBookmarks.updatedAt)restoredBookmarks=contentBookmarks;
    if(!isCurrentOpen(operation))return;
    pdfTranslationReadingAnchor=restoredState?.translation;
    libraryRestoreDocumentKey=undefined;
    currentReadingIdentity = readingIdentity;
    pdfReadingBookmarks = restoredBookmarks.bookmarks;
    renderPdfBookmarks();
    restoringReadingState = Boolean(restoredState);
    zoomLevel = restoredState?.zoomLevel ?? 1.25;
    fitWidthActive = restoredState?.fitWidth ?? false;
    fitPageActive = restoredState?.fitPage ?? false;
    viewRotation = restoredState?.rotation ?? 0;
    thumbnails.reset(nextDocument,viewRotation);
    scanHintShownForDocument = false;
    currentSourceUrl = sourceUrl ?? location.href;
    currentSourceLabel = sourceUrl ? undefined : name;
    documentName.textContent = name;
    documentName.title = name;
    documentName.closest<HTMLElement>('.brand')?.setAttribute('title', name);
    document.title = `${name} - Pi PDF`;
    pageJump.hidden = false;
    pageCount.value = String(nextDocument.numPages);
    pageNumberInput.max = String(nextDocument.numPages);
    const targetPage = clamp(
      Math.round(initialPage ?? restoredState?.pageNumber ?? recentReading.fallbackPage() ?? 1),
      1,
      nextDocument.numPages,
    );
    const targetRatio = initialPage === undefined ? restoredState?.pageRatio ?? 0 : 0;
    pageNumberInput.value = String(targetPage);
    setDocumentControls(true);
    setLoading(t('正在准备页面…'), 'pages');
    await buildPages(nextDocument, { pageNumber: targetPage, ratio: targetRatio });
    if (!isCurrentOpen(operation)) return;
    // Read local bibliographic data after the visible page is ready. Never
    // delay reading/OCR or let an older file's metadata attach to a new file.
    documentName.dataset.citationState='reading';
    void Promise.all([
      nextDocument.getMetadata().catch(()=>undefined),
      nextDocument.getPage(1).then(page=>page.getTextContent()).then(content=>content.items.map(item=>'str' in item?item.str:'').join(' ').slice(0,12_000)).catch(()=>''),
    ]).then(([metadata,firstPage])=>{
      if(!isCurrentOpen(operation)||pdfDocument!==nextDocument)return;
      const xmp=Object.fromEntries(['dc:title','dc:creator','prism:doi','prism:publicationdate','prism:url'].map(key=>[key,metadata?.metadata?.get(key)]));
      currentPdfCitation=pdfCitationMetadata((metadata?.info??{}) as Record<string,unknown>,xmp,firstPage);
      documentName.dataset.citationState='ready';
    });
    void loadPdfOutline(nextDocument, operation.epoch);
    restoringReadingState = false;
    const controller = await selectionTranslator;
    if (!isCurrentOpen(operation)) return;
    await controller.refreshPersistentMarkers();
    await readingAnnotations.reload().catch(error=>showNotice(error instanceof Error?error.message:String(error),{tone:'error'}));
    if (!isCurrentOpen(operation)) return;
    if (restoredState?.sidebarExpanded) {
      if (isCurrentOpen(operation)) controller.openSidebar();
    }
    if (fitWidthActive || fitPageActive) scheduleFitWidthRefresh();
    scheduleReadingStateSave();
    if(libraryRestoreId)await restorePdfLibraryReading();
    if(isCurrentOpen(operation))await excerptSource.restore();
    if(isCurrentOpen(operation)){
      void refreshPdfReadingHints();
      recentReading.complete();
      await persistReadingState(true);
      await originalCopy.refresh();
    }
  } catch (error) {
    if (!isCurrentOpen(operation)) return;
    if (pdfDocument === nextDocument) {
      pdfDocument = undefined;
      currentPdfBackgroundData = undefined;
    }
    if (nextDocument) void nextDocument.destroy().catch(() => undefined);
    emptyState.hidden = false;
    viewer.hidden = true;
    pageJump.hidden = true;
    setDocumentControls(false);
    showNotice(pdfOpenErrorMessage(error), {
      tone: 'error',
      ...(sourceUrl && parsePdfSourceUrl(sourceUrl) ? { action: {
        label: t('用浏览器阅读器打开'), onClick: () => {
          void openInNativePdfReader(sourceUrl).catch(() => showNotice(t('未能打开浏览器阅读器。'), { tone: 'error' }));
        },
      } } : {}),
    });
  } finally {
    if (openLoadingTask && isCurrentOpen(operation)) openLoadingTask = undefined;
    completeDocumentOpen(operation);
  }
}

async function restorePdfLibraryReading():Promise<void>{
  const id = libraryRestoreId, pdf = pdfDocument, epoch = documentEpoch;
  if (!id || !pdf) return;
  const current = () => libraryRestoreId === id && pdfDocument === pdf && documentEpoch === epoch;
  const finish = () => {
    libraryRestoreId = undefined;
    const url = new URL(location.href);
    url.searchParams.delete('restore');
    url.searchParams.delete('block');
    history.replaceState(null, '', url);
  };
  try{
    const saved=(await listRetainedPdfDocumentTranslations()).find(record=>retainedDocumentId('pdf',record)===id);
    if (!current()) return;
    if(!saved)throw new Error('这份译文已被移除，请返回文档库刷新。');
    if(saved.sourceFingerprint?saved.sourceFingerprint!==currentPdfContentFingerprint:saved.documentKey!==pdfDocumentTranslationSessionDocumentKey(currentReadingIdentity??''))throw new Error('这不是保留译文对应的原 PDF。请选择原文件；尚未改动保留记录。');
    libraryRestoreDocumentKey=saved.documentKey;
    pdfTargetOverride=saved.targetLanguage;
    pdfDocumentTranslationSettings={...pdfDocumentTranslationSettings,targetLanguage:saved.targetLanguage,sourceLanguage:saved.sourceLanguage,style:saved.style,contentMode:saved.contentMode};
    await openPdfDocumentTranslation();
    if (!current()) return;
    const signatures=pdfDocumentTranslationBlocksState.map(block=>block.sessionSignature);
    if(!pdfTranslationSourceCompatible(saved,signatures,currentPdfContentFingerprint))throw new Error('文件内容或段落结构与保留记录不一致，未套用旧译文。');
    if (!signatures.length) {
      // The PDF matched, but its temporary OCR layer is unavailable. Keep
      // the saved paragraphs in their own order. Empty discovery must not
      // move active translations to the previous-segmentation archive.
      if (saved.sourceFingerprint && saved.blocks.length) {
        const record = (await retainedPdfRecordsForBackup()).find(r => retainedDocumentId('pdf', r) === id);
        if (!current()) return;
        if (!record || record.sourceFingerprint !== currentPdfContentFingerprint || !record.blocks.length) {
          throw new Error(t('保存内容已变化，请重新核对。'));
        }
        const name = documentName.textContent?.trim() || 'PDF';
        displayCachedReading({ kind: 'pdf', id, record, name });
      } else if (saved.archivedBlocks?.length) {
        pdfDocumentTranslationArchivedBlocks = [...saved.archivedBlocks];
        pdfDocumentTranslationMessage = t('仅有旧分段，可在「更多」中下载。');
        syncPdfDocumentTranslationUi();
      }
      finish();
      return;
    }
    pdfDocumentTranslationArchivedBlocks=archivedPdfTranslationBlocks(saved,signatures,currentPdfContentFingerprint);
    const bySignature=new Map(reusablePdfTranslationBlocks(saved,signatures,currentPdfContentFingerprint).map(block=>[block.signature,block]));
    for(const block of pdfDocumentTranslationBlocksState){
      const result=bySignature.get(block.sessionSignature);if(!result||block.status==='done')continue;
      const formulaDocument=result.formulaDocument&&bindPdfEquationNumbers(result.formulaDocument,block.sourceEquations);
      block.status=result.retranslation?'idle':'done';
      if(result.retranslation)block.retranslation=true;
      if(result.manualCorrection)block.manualCorrection=true;
      if(result.revisions)block.revisions=result.revisions;
      if(!result.pageNumber)block.omitReadingMetadata=true;
      block.translatedText=formulaDocument?formulaDocumentText(formulaDocument):result.translatedText;
      if(formulaDocument)block.formulaDocument=formulaDocument;
      const review=mergePdfFormulaReviewMessage(result.formulaReviewMessage,formulaDocument);
      if(review)block.formulaReviewMessage=review;
      if(result.formulaReviewDraft)block.formulaReviewDraft=true;
      if(result.visualFallbackMessage)block.visualFallbackMessage=result.visualFallbackMessage;
      if(result.reviewConfirmation)block.reviewConfirmation=result.reviewConfirmation;
      reviewRestoredPdfTranslationProse(block);
      if(pdfTrialUsesVision(block)&&!block.formulaReviewMessage&&!block.visualFallbackMessage)block.visualProcessed=true;
      renderPdfDocumentTranslationBlock(block);
    }
    pdfDocumentTranslationSessionContext=currentPdfDocumentTranslationSessionContext();
    pdfDocumentTranslationRetainedLocally=true;
    preservePdfDocumentTranslationReferenceEntries();
    const scoped=pdfDocumentTranslationBlocksState.filter(block=>block.included);
    pdfDocumentTranslationPhase=scoped.every(block=>block.status==='done')?'complete':'paused';
    pdfDocumentTranslationMessage=msg`已从文档库恢复 ${scoped.filter(block=>block.status==='done').length}/${scoped.length} 段`;
    if(scoped.some(block=>block.status==='done'))documentTranslationSettings.open=false;
    const requestedSignature=new URL(location.href).searchParams.get('block');
    const requestedBlock=pdfDocumentTranslationBlocksState.find(block=>block.sessionSignature===requestedSignature);
    if(requestedBlock)pdfTranslationReadingAnchor={mode:'reading',signature:requestedBlock.sessionSignature,pageNumber:requestedBlock.pageNumber,offsetRatio:0};
    syncPdfDocumentTranslationUi();setPdfDocumentTranslationViewMode(pdfTranslationReadingAnchor?.mode??'reading');
    restorePdfTranslationReadingAnchor();
    finish();
    await persistPdfDocumentTranslationSession(pdfDocumentTranslationBlocksState,true);
  }catch(error){
    if (epoch !== documentEpoch || pdfDocument !== pdf) return;
    libraryRestoreDocumentKey=undefined;
    pdfDocumentTranslationSessionContext=currentPdfDocumentTranslationSessionContext();
    pdfDocumentTranslationRetainedLocally=false;
    showNotice(error instanceof Error?error.message:t('恢复失败，请重新选择原文件。'),{tone:'error'});
  }
}

async function openLocalFile(file: File, canOpen:()=>boolean=()=>true): Promise<void> {
  const validation = validateLocalPdfFiles([file]);
  if (!validation.ok) {
    showNotice(validation.message, { transient: true, tone: 'warning' });
    return;
  }
  try {
    const prefix = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
    if (!hasPdfFileSignature(prefix)) {
      showNotice(t('无法打开 PDF：文件可能已损坏，或并不是有效的 PDF。'), {
        tone: 'error',
      });
      return;
    }
  } catch (error) {
    showNotice(error instanceof Error ? msg`无法读取 PDF：${error.message}` : t('无法读取这个 PDF。'), {
      tone: 'error',
    });
    return;
  }
  if(!canOpen())return;
  const operation = beginDocumentOpen(t('正在读取本地 PDF…'), 'reading-local');
  try {
    const data = new Uint8Array(await file.arrayBuffer());
    if (!isCurrentOpen(operation)) return;
    await openPdfData(
      data,
      file.name,
      operation,
      undefined,
      undefined,
      `local:${file.name}:${file.size}:${file.lastModified}`,
    );
  } catch (error) {
    if (!isCurrentOpen(operation)) return;
    emptyState.hidden = false;
    showNotice(error instanceof Error ? msg`无法读取 PDF：${error.message}` : t('无法读取这个 PDF。'), {
      tone: 'error',
    });
    completeDocumentOpen(operation);
  }
}

function pageRegionBounds(selection: ActiveRegionSelection): RegionRect {
  const pageBounds = selection.pageElement.getBoundingClientRect();
  return normalizeRegion({ x: 0, y: 0 }, { x: pageBounds.width, y: pageBounds.height }, {
    left: 0,
    top: 0,
    width: pageBounds.width,
    height: pageBounds.height,
  });
}

function positionRegionConfirmation(selection: ActiveRegionSelection): void {
  const confirmation = selection.confirm;
  if (!confirmation) return;
  const pageBounds = selection.pageElement.getBoundingClientRect();
  const popupWidth = confirmation.offsetWidth;
  const popupHeight = confirmation.offsetHeight;
  const left = Math.min(
    Math.max(4, selection.region.right - popupWidth),
    Math.max(4, pageBounds.width - popupWidth - 4),
  );
  const top = selection.region.bottom + popupHeight + 5 <= pageBounds.height
    ? selection.region.bottom + 5
    : Math.max(4, selection.region.top - popupHeight - 5);
  confirmation.style.left = `${left}px`;
  confirmation.style.top = `${top}px`;
}

function renderRegionBox(selection: ActiveRegionSelection): void {
  const bounds = pageRegionBounds(selection);
  const handleRadius = 16;
  selection.box.style.left = `${selection.region.left}px`;
  selection.box.style.top = `${selection.region.top}px`;
  selection.box.style.width = `${selection.region.width}px`;
  selection.box.style.height = `${selection.region.height}px`;
  selection.box.classList.toggle('edge-left', selection.region.left <= handleRadius);
  selection.box.classList.toggle('edge-top', selection.region.top <= handleRadius);
  selection.box.classList.toggle(
    'edge-right',
    selection.region.right >= bounds.width - handleRadius,
  );
  selection.box.classList.toggle(
    'edge-bottom',
    selection.region.bottom >= bounds.height - handleRadius,
  );
  positionRegionConfirmation(selection);
}

function updateRegionFromPointer(selection: ActiveRegionSelection, point: Point): void {
  const interaction = selection.interaction;
  if (!interaction) return;
  const bounds = pageRegionBounds(selection);
  if (interaction.kind === 'draw') {
    selection.region = normalizeRegion(interaction.start, point, bounds);
  } else if (interaction.kind === 'move') {
    selection.region = moveRegion(
      interaction.initialRegion,
      { x: point.x - interaction.start.x, y: point.y - interaction.start.y },
      bounds,
    );
  } else {
    const resizePoint = {
      x: (interaction.handle.includes('w')
        ? interaction.initialRegion.left
        : interaction.initialRegion.right) + point.x - interaction.start.x,
      y: (interaction.handle.includes('n')
        ? interaction.initialRegion.top
        : interaction.initialRegion.bottom) + point.y - interaction.start.y,
    };
    selection.region = resizeRegion(
      interaction.initialRegion,
      interaction.handle,
      resizePoint,
      bounds,
    );
  }
  renderRegionBox(selection);
}

function pointWithinPage(event: PointerEvent, pageElement: HTMLElement): Point {
  const bounds = pageElement.getBoundingClientRect();
  return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
}

function createActiveRegion(
  pageElement: HTMLElement,
  canvas: HTMLCanvasElement,
  region: RegionRect,
  interaction?: RegionInteraction,
  purpose: ActiveRegionSelection['purpose'] = 'translate',
): ActiveRegionSelection {
  clearRegionSelection();
  const box = document.createElement('div');
  box.className = 'region-selection-box';
  pageElement.append(box);
  const selection: ActiveRegionSelection = {
    documentEpoch,
    pageElement,
    canvas,
    region,
    purpose,
    box,
    interaction,
  };
  activeRegion = selection;
  renderRegionBox(selection);
  return selection;
}

function createKeyboardRegion(): void {
  const anchor = visiblePageAnchor();
  const pageElement = viewer.querySelector<HTMLElement>(
    `.pdf-page[data-page-number="${anchor.pageNumber}"][data-rendered="ready"]`,
  ) ?? viewer.querySelector<HTMLElement>('.pdf-page[data-rendered="ready"]');
  const canvas = pageElement?.querySelector<HTMLCanvasElement>('canvas');
  if (!pageElement || !canvas) {
    showNotice(t('页面仍在渲染，请稍后再试。'), { transient: true, tone: 'warning' });
    return;
  }
  const bounds = pageElement.getBoundingClientRect();
  const width = Math.max(18, Math.min(bounds.width * 0.62, bounds.width - 24));
  const height = Math.max(18, Math.min(bounds.height * 0.38, bounds.height - 24));
  const left = Math.max(0, (bounds.width - width) / 2);
  const top = Math.max(0, bounds.height * clamp(anchor.ratio, 0, 1) - height / 2);
  const region = normalizeRegion(
    { x: left, y: top },
    { x: left + width, y: top + height },
    { left: 0, top: 0, width: bounds.width, height: bounds.height },
  );
  const selection = createActiveRegion(pageElement, canvas, region);
  createRegionConfirmation(selection);
}

function createPageRecognitionRegion(pageElement: HTMLElement): void {
  if (viewRotation) {
    const pageNumber = Number(pageElement.dataset.pageNumber), epoch = documentEpoch;
    void changeViewRotation(0).then(async () => {
      const original = viewer.querySelector<HTMLElement>(`.pdf-page[data-page-number="${pageNumber}"]`);
      if (!original || epoch !== documentEpoch || !await waitForPageReady(original,epoch)) return;
      createPageRecognitionRegion(original);
    });
    return;
  }
  const canvas = pageElement.querySelector<HTMLCanvasElement>('canvas');
  if (pageElement.dataset.rendered !== 'ready' || !canvas) {
    showNotice(t('页面仍在渲染，请稍后再试。'), { transient: true, tone: 'warning' });
    return;
  }
  const bounds = pageElement.getBoundingClientRect();
  if (bounds.width <= 0 || bounds.height <= 0) {
    showNotice(t('当前页面不可见，请滚动到页面后重试。'), {
      transient: true,
      tone: 'warning',
    });
    return;
  }
  setRegionMode('single');
  const selection = createActiveRegion(
    pageElement,
    canvas,
    suggestedPageRecognitionRegion({ width: bounds.width, height: bounds.height }),
    undefined,
    'page-recognition',
  );
  createRegionConfirmation(
    selection,
    t('仅发送本页选定区域；使用同一 Qwen Key 调用 qwen3.5-ocr，可先排除页眉与页脚'),
  );
  showNotice(undefined);
}

function sourceLocationForRegion(
  pageNumber: number,
  region: RegionRect,
  pageBounds: Pick<DOMRect, 'width' | 'height'>,
): PdfSourceLocation {
  return {
    documentId: currentDocumentSessionId,
    pageNumber,
    ...rotatePdfViewRect({leftRatio:region.left/pageBounds.width,topRatio:region.top/pageBounds.height,
      widthRatio:region.width/pageBounds.width,heightRatio:region.height/pageBounds.height},-viewRotation),
  };
}

function regionViewportRect(selection: ActiveRegionSelection): {
  left: number;
  top: number;
  right: number;
  bottom: number;
} {
  const pageBounds = selection.pageElement.getBoundingClientRect();
  return {
    left: pageBounds.left + selection.region.left,
    top: pageBounds.top + selection.region.top,
    right: pageBounds.left + selection.region.right,
    bottom: pageBounds.top + selection.region.bottom,
  };
}

function extractReliableTextFromRegion(
  selection: ActiveRegionSelection,
): string | undefined {
  const pageBounds = selection.pageElement.getBoundingClientRect();
  const items: PositionedPdfText[] = [...selection.pageElement.querySelectorAll<HTMLElement>(
    '.textLayer span',
  )].map((span) => {
    const bounds = span.getBoundingClientRect();
    return {
      text: span.textContent ?? '',
      rect: {
        left: bounds.left - pageBounds.left,
        top: bounds.top - pageBounds.top,
        right: bounds.right - pageBounds.left,
        bottom: bounds.bottom - pageBounds.top,
        width: bounds.width,
        height: bounds.height,
      },
    };
  });
  const extraction = extractPdfRegionText(items, selection.region);
  return extraction.reliable ? extraction.text : undefined;
}

function renderTemporaryOcrTextLayer(
  pageElement: HTMLElement,
  page: CoordinateOcrPage | undefined,
): number {
  const textLayer = pageElement.querySelector<HTMLElement>('.textLayer');
  if (!textLayer) return 0;
  for (const previous of textLayer.querySelectorAll('[data-pi-ocr-block]')) previous.remove();
  if (!page) {
    textLayer.classList.remove('pi-ocr-text-layer');
    return 0;
  }
  const blocks = selectableOcrBlocks(page);
  const pageBounds = pageElement.getBoundingClientRect();
  const quarterTurn = viewRotation % 180 !== 0;
  const originalWidth = quarterTurn ? pageBounds.height : pageBounds.width;
  const originalHeight = quarterTurn ? pageBounds.width : pageBounds.height;
  for (const block of blocks) {
    const span = document.createElement('span');
    span.dataset.piOcrBlock = block.id;
    span.textContent = block.text;
    const point = rotatePdfViewRect({leftRatio:block.box.left,topRatio:block.box.top,widthRatio:0,heightRatio:0},viewRotation);
    span.style.left = `${point.leftRatio * 100}%`;
    span.style.top = `${point.topRatio * 100}%`;
    span.style.fontSize = `${Math.max(6, block.box.height * originalHeight * 0.88)}px`;
    textLayer.append(span);
    const naturalWidth = span.getBoundingClientRect().width;
    const targetWidth = block.box.width * originalWidth;
    if (naturalWidth > 0 && targetWidth > 0) {
      span.style.transform = `rotate(${viewRotation}deg) scaleX(${Math.min(4, Math.max(0.25, targetWidth / naturalWidth))})`;
    }
  }
  textLayer.classList.toggle('pi-ocr-text-layer', blocks.length > 0);
  return blocks.length;
}

async function capturePdfFormulaSelection(
  snapshot: SelectionSnapshot,
  padding = 8,
): Promise<ImageRegionTranslationCapture | undefined> {
  if (
    !snapshot.rect ||
    !shouldUseVisionForPdfFormula(snapshot.normalizedText)
  ) return undefined;

  const selection = window.getSelection();
  const pageElement = closestTextLayer(selection?.anchorNode ?? null)
    ?.closest<HTMLElement>('.pdf-page[data-rendered="ready"]');
  const canvas = pageElement?.querySelector<HTMLCanvasElement>('canvas');
  if (!pageElement || !canvas) return undefined;

  const pageBounds = pageElement.getBoundingClientRect();
  const selectionRegion = normalizeRegion(
    {
      x: snapshot.rect.left - pageBounds.left,
      y: snapshot.rect.top - pageBounds.top,
    },
    {
      x: snapshot.rect.right - pageBounds.left,
      y: snapshot.rect.bottom - pageBounds.top,
    },
    { left: 0, top: 0, width: pageBounds.width, height: pageBounds.height },
  );
  const explicitGesture = explicitFormulaGestureRegion(snapshot, pageElement, selectionRegion);
  const captureRegion = resolvePdfFormulaCaptureRegion(
    selectionRegion,
    explicitGesture,
    { left: 0, top: 0, width: pageBounds.width, height: pageBounds.height },
  );
  const region = normalizeRegion(
    { x: captureRegion.left - padding, y: captureRegion.top - padding },
    { x: captureRegion.right + padding, y: captureRegion.bottom + padding },
    { left: 0, top: 0, width: pageBounds.width, height: pageBounds.height },
  );
  if (!isUsableRegion(region, 11)) return undefined;

  const pageNumber = Math.max(1, Number(pageElement.dataset.pageNumber) || 1);
  const capture = await captureCanvasRegion(
    canvas,
    { left: 0, top: 0, width: pageBounds.width, height: pageBounds.height },
    region,
  );
  return {
    imageDataUrl: capture.dataUrl,
    imageWidth: capture.width,
    imageHeight: capture.height,
    recognizedTextHint: snapshot.normalizedText,
    rect: snapshot.rect,
    pageUrl: currentSourceUrl,
    ...(currentSourceLabel ? { sourceLabel: currentSourceLabel } : {}),
    selectionReference: sourceLocationForRegion(pageNumber, region, pageBounds),
    sourceSelection: snapshot,
  };
}

function waitForPageReady(
  pageElement: HTMLElement,
  expectedDocumentEpoch: number,
  navigation?: AbortSignal,
): Promise<boolean> {
  if (navigation?.aborted || !pageElement.isConnected || documentEpoch !== expectedDocumentEpoch) return Promise.resolve(false);
  if (pageElement.dataset.rendered === 'ready') return Promise.resolve(true);
  return new Promise((resolve) => {
    let settled = false;
    const stop = () => finish(false);
    const finish = (ready: boolean): void => {
      if (settled) return;
      settled = true;
      observer.disconnect();
      navigation?.removeEventListener('abort', stop);
      clearTimeout(timeout);
      resolve(ready);
    };
    const observer = new MutationObserver(() => {
      if (documentEpoch !== expectedDocumentEpoch || !pageElement.isConnected) finish(false);
      else if (pageElement.dataset.rendered === 'ready') finish(true);
      else if (pageElement.dataset.rendered === 'error' || !pageElement.dataset.rendered) finish(false);
    });
    // A read-only jump can follow an in-flight render until it settles or the
    // reader takes over. Keep the short capture deadline for selection/OCR.
    const timeout = setTimeout(stop, navigation ? 15_000 : 3_000);
    navigation?.addEventListener('abort', stop, { once: true });
    observer.observe(pageElement, { attributes: true, attributeFilter: ['data-rendered'] });
    observer.observe(viewer, { childList: true });
  });
}

async function pageForSourceLocation(
  reference: PdfSourceLocation,
  navigation?: { signal: AbortSignal; valid: () => boolean },
): Promise<HTMLElement | undefined> {
  if (reference.documentId !== currentDocumentSessionId || !pdfDocument) {
    showNotice(t('原 PDF 已发生变化，无法恢复这个选区。'), {
      transient: true,
      tone: 'warning',
    });
    return undefined;
  }
  const pageElement = viewer.querySelector<HTMLElement>(
    `.pdf-page[data-page-number="${reference.pageNumber}"]`,
  );
  if (!pageElement) {
    showNotice(t('找不到原选区所在页面。'), { transient: true, tone: 'warning' });
    return undefined;
  }
  scrollToPageAnchor({ pageNumber: reference.pageNumber, ratio:rotatePdfViewRect(reference,viewRotation).topRatio });
  requestPageRender(pdfDocument, pageElement, renderGeneration);
  if (!await waitForPageReady(pageElement, documentEpoch, navigation?.signal)) {
    if (!pageElement.isConnected || (navigation && !navigation.valid())) return undefined;
    showNotice(t('页面尚未渲染完成，请稍后再试。'), {
      transient: true,
      tone: 'warning',
    });
    return undefined;
  }
  return pageElement;
}

function regionFromSourceLocation(
  reference: PdfSourceLocation,
  pageElement: HTMLElement,
): RegionRect {
  const width = pageElement.clientWidth;
  const height = pageElement.clientHeight;
  const rotated = rotatePdfViewRect(reference,viewRotation);
  return normalizeRegion(
    { x: rotated.leftRatio * width, y: rotated.topRatio * height },
    {x:(rotated.leftRatio+rotated.widthRatio)*width,y:(rotated.topRatio+rotated.heightRatio)*height},
    { left: 0, top: 0, width, height },
  );
}

function scrollPdfSourceLocationsIntoView(
  references: readonly PdfSourceLocation[],
  pageElement: HTMLElement,
): void {
  const pageNumber = Number(pageElement.dataset.pageNumber);
  const samePage = references.filter((reference) => reference.pageNumber === pageNumber)
    .map(reference => rotatePdfViewRect(reference,viewRotation));
  if (!samePage.length) return;
  const pageHeight = pageElement.offsetHeight;
  const top = Math.min(...samePage.map((reference) => reference.topRatio)) * pageHeight;
  const bottom = Math.max(...samePage.map((reference) => (
    reference.topRatio + reference.heightRatio
  ))) * pageHeight;
  const envelopeHeight = Math.max(0, bottom - top);
  const viewportHeight = stage.clientHeight;
  const padding = 12;
  const targetOffset = envelopeHeight <= Math.max(0, viewportHeight - padding * 2)
    ? top - (viewportHeight - envelopeHeight) / 2
    : top - padding;
  stage.scrollTop = Math.max(0, pageElement.offsetTop + targetOffset);
  // At a fixed zoom the right column may be entirely outside a narrow stage.
  const page = pageElement.getBoundingClientRect(), view = stage.getBoundingClientRect();
  const left = page.left + page.width * Math.min(...samePage.map(r => r.leftRatio));
  const right = page.left + page.width * Math.max(...samePage.map(r => r.leftRatio + r.widthRatio));
  if (left < view.left || right > view.left + stage.clientWidth) {
    stage.scrollLeft += left - view.left - Math.max(padding, (stage.clientWidth - (right - left)) / 2);
  }
}

function pdfMarkerRects(reference: PdfSourceLocation): Array<{
  top: number;
  right: number;
  bottom: number;
  left: number;
}> {
  if (reference.documentId !== currentDocumentSessionId) return [];
  const pageElement = viewer.querySelector<HTMLElement>(
    `.pdf-page[data-page-number="${reference.pageNumber}"]`,
  );
  if (!pageElement) return [];
  const pageBounds = pageElement.getBoundingClientRect();
  const region = regionFromSourceLocation(reference, pageElement);
  return [{
    top: pageBounds.top + region.top,
    right: pageBounds.left + region.right,
    bottom: pageBounds.top + region.bottom,
    left: pageBounds.left + region.left,
  }];
}

async function restorePdfRegionSelection(reference: PdfSourceLocation): Promise<void> {
  const pageElement = await pageForSourceLocation(reference);
  if (!pageElement) return;
  clearSourceRegionHighlight();
  const canvas = pageElement.querySelector<HTMLCanvasElement>('canvas');
  if (!canvas) {
    showNotice(t('无法恢复原选区，请重新框选。'), { transient: true, tone: 'warning' });
    return;
  }
  if (regionMode === 'off') setRegionMode('single');
  const region = regionFromSourceLocation(reference, pageElement);
  const selection = createActiveRegion(pageElement, canvas, region);
  createRegionConfirmation(selection);
  showNotice(t('已恢复原选区，可拖动或调整角点后重新发送。'), {
    transient: true,
    tone: 'success',
  });
}

async function navigateToPdfRegion(reference: PdfSourceLocation): Promise<void> {
  await navigateToPdfRegions([reference]);
}

async function settlePdfSourceLayout(anchor: PageAnchor, current: () => boolean): Promise<void> {
  // Finish any pending width adjustment before locating the destination.
  const refit = Boolean(fitWidthTimer);
  if (fitWidthTimer) clearTimeout(fitWidthTimer);
  fitWidthTimer = undefined;
  await fitWidthTask;
  if (refit && current()) await fitDocumentToAvailableWidth(anchor);
}

function cancelOnReaderInput(controller: AbortController): void {
  const { signal } = controller;
  const stop = () => controller.abort();
  const options = { signal, capture: true, passive: true };
  window.addEventListener('wheel', stop, options);
  window.addEventListener('pointerdown', stop, options);
  window.addEventListener('keydown', event => {
    if (['Escape','Tab','PageUp','PageDown','Home','End','ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(event.key)) stop();
  }, options);
}

async function navigateToPdfRegions(
  references: readonly PdfSourceLocation[],
  current: () => boolean = () => true,
): Promise<boolean> {
  pendingSourceNavigation?.abort();
  const controller = pendingSourceNavigation = new AbortController();
  const { signal } = controller;
  const epoch = documentEpoch;
  const valid = () => !signal.aborted && epoch === documentEpoch && current();
  cancelOnReaderInput(controller);
  try {
    return await highlightPdfRegions(references, { signal, valid }, 2);
  } finally {
    controller.abort();
    if (pendingSourceNavigation === controller) pendingSourceNavigation = undefined;
  }
}

async function highlightPdfRegions(
  references: readonly PdfSourceLocation[],
  navigation: { signal: AbortSignal; valid: () => boolean },
  remainingLayoutRetries: number,
): Promise<boolean> {
  const first = references[0];
  const { valid, signal } = navigation;
  if (!first || !valid()) return false;
  await settlePdfSourceLayout({ pageNumber: first.pageNumber, ratio: first.topRatio }, valid);
  if (!valid()) return false;
  const navigationGeneration = renderGeneration;
  const retryLayout = () => remainingLayoutRetries > 0 && valid()
    ? highlightPdfRegions(references, navigation, remainingLayoutRetries - 1) : Promise.resolve(false);
  const pageElement = await pageForSourceLocation({
    ...first,
    documentId: currentDocumentSessionId,
  }, navigation);
  if (!valid()) return false;
  if (!pageElement) {
    return navigationGeneration !== renderGeneration ? retryLayout() : false;
  }
  clearSourceRegionHighlight();
  const epoch = documentEpoch;
  const pages = new Map<number, HTMLElement>([[first.pageNumber, pageElement]]);
  for (const reference of references) {
    if (pages.has(reference.pageNumber)) continue;
    const other = viewer.querySelector<HTMLElement>(`.pdf-page[data-page-number="${reference.pageNumber}"]`);
    if (!other || !pdfDocument) continue;
    requestPageRender(pdfDocument, other, renderGeneration);
    const ready = await waitForPageReady(other, epoch, signal);
    if (!valid()) return false;
    if (!ready) {
      if (navigationGeneration !== renderGeneration) return retryLayout();
      showNotice(t('页面尚未渲染完成，请稍后再试。'), { transient:true, tone:'warning' });
      return false;
    }
    pages.set(reference.pageNumber, other);
  }
  if (navigationGeneration !== renderGeneration || fitWidthTimer || fitWidthTask ||
      [...pages.values()].some((page) => !page.isConnected)) {
    return retryLayout();
  }
  const highlights = references.flatMap((reference) => {
      const target = pages.get(reference.pageNumber);
      if (!target) return [];
      const region = regionFromSourceLocation(reference, target);
      const highlight = document.createElement('div');
      highlight.className = 'region-source-highlight';
      highlight.style.left = `${region.left}px`;
      highlight.style.top = `${region.top}px`;
      highlight.style.width = `${region.width}px`;
      highlight.style.height = `${region.height}px`;
      highlight.setAttribute('aria-hidden', 'true');
      target.append(highlight);
      return [highlight];
    });
  sourceRegionHighlights = highlights;
  scrollPdfSourceLocationsIntoView(references, pageElement);
  sourceRegionHighlightTimer = setTimeout(() => {
    for (const highlight of highlights) highlight.remove();
    if (sourceRegionHighlights === highlights) {
      sourceRegionHighlights = [];
      sourceRegionHighlightTimer = undefined;
    }
  }, pages.size > 1 ? 8000 : 1800);
  return true;
}

async function navigateToPdfReadingSource(pageNumber:number,remember=true,summaryReturn?:ReadingSummaryReturn):Promise<void>{
  if(!pdfDocument)return;
  if(remember)pushPdfLinkHistory(visiblePageAnchor(),summaryReturn);
  if(!documentTranslationPanel.hidden&&pdfDocumentTranslationViewMode==='reading')setPdfDocumentTranslationViewMode('compare');
  await navigateToPdfMarkerPage(pageNumber);
}

async function navigateToPdfMarkerPage(pageNumber: number): Promise<void> {
  if (!pdfDocument) return;
  const pageElement = viewer.querySelector<HTMLElement>(
    `.pdf-page[data-page-number="${pageNumber}"]`,
  );
  if (!pageElement) return;
  scrollToPageAnchor({ pageNumber, ratio: 0 });
  requestPageRender(pdfDocument, pageElement, renderGeneration);
  await waitForPageReady(pageElement, documentEpoch);
}

function enqueueRegionTranslation(
  task: Omit<QueuedRegionTranslation, 'id' | 'cancelled' | 'enqueuedAt'>,
): boolean {
  if (pendingRegionTranslationCount() >= MAX_REGION_TRANSLATION_QUEUE) {
    showNotice(t('翻译队列已满（最多 3 项），请等待当前任务完成。'), {
      transient: true,
      tone: 'warning',
    });
    return false;
  }
  regionTranslationQueue.push({
    ...task,
    id: crypto.randomUUID(),
    cancelled: false,
    enqueuedAt: performance.now(),
  });
  updateRegionAction();
  showNotice(msg`已加入翻译队列 · ${pendingRegionTranslationCount()}/3`, {
    transient: true,
    tone: 'success',
  });
  void drainRegionTranslationQueue();
  return true;
}

async function drainRegionTranslationQueue(): Promise<void> {
  if (regionTranslationRunning) return;
  regionTranslationRunning = true;
  updateRegionAction();
  try {
    while (regionTranslationQueue.length) {
      const task = regionTranslationQueue.shift();
      if (!task || task.cancelled || task.documentEpoch !== documentEpoch) continue;
      activeRegionTranslation = task;
      updateRegionAction();
      try {
        const controller = await selectionTranslator;
        if (task.cancelled || task.documentEpoch !== documentEpoch) continue;
        const queueMs = Math.max(0, performance.now() - task.enqueuedAt);
        if (task.payload.kind === 'text') {
          task.payload.capture.clientPerformance = {
            ...task.payload.capture.clientPerformance,
            queueMs,
          };
          await controller.translatePdfRegionText(task.payload.capture);
        } else {
          task.payload.capture.clientPerformance = {
            ...task.payload.capture.clientPerformance,
            queueMs,
          };
          await controller.translateImageRegion(task.payload.capture);
        }
      } catch (error) {
        if (task.cancelled || task.documentEpoch !== documentEpoch) continue;
        showNotice(
          error instanceof Error ? error.message : t('框选翻译失败，请稍后重试。'),
          { transient: true, tone: 'error' },
        );
      } finally {
        if (activeRegionTranslation === task) activeRegionTranslation = undefined;
        updateRegionAction();
      }
    }
  } finally {
    regionTranslationRunning = false;
    activeRegionTranslation = undefined;
    updateRegionAction();
  }
}

function createRegionConfirmation(
  selection: ActiveRegionSelection,
  noteText = t('优先本地提取文字，必要时仅发送此区域'),
): void {
  if (notice.classList.contains('transient')) showNotice(undefined);
  selection.confirm?.remove();
  const confirmation = document.createElement('div');
  confirmation.className = 'region-confirm';
  confirmation.setAttribute('role', 'group');
  confirmation.setAttribute(
    'aria-label',
    selection.purpose === 'page-recognition' ? t('扫描页文字识别确认') : t('框选翻译确认'),
  );
  const note = document.createElement('span');
  note.className = 'region-confirm-note';
  note.textContent = noteText;
  const actions = document.createElement('div');
  actions.className = 'region-confirm-actions';
  const confirm = document.createElement('button');
  confirm.className = 'confirm';
  confirm.type = 'button';
  confirm.textContent = selection.purpose === 'page-recognition' ? t('识别文字') : t('发送并翻译');
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.textContent = t('取消');
  const saveAreaNote=document.createElement('button');saveAreaNote.type='button';saveAreaNote.textContent=t('区域笔记');
  saveAreaNote.addEventListener('click',()=>{if(activeRegion!==selection||selection.documentEpoch!==documentEpoch)return;const bounds=selection.pageElement.getBoundingClientRect(),anchor=sourceLocationForRegion(Number(selection.pageElement.dataset.pageNumber),selection.region,bounds);clearRegionSelection();setRegionMode('off');readingAnnotations.annotateArea({kind:'region',...anchor})});
  const pinArea=document.createElement('button');pinArea.type='button';pinArea.textContent=t('钉住对比');pinArea.title=t('将此公式或图表钉住为悬浮画中画，滚动阅读时随时对照');
  pinArea.addEventListener('click',()=>{
    if(activeRegion!==selection||selection.documentEpoch!==documentEpoch)return;
    const pageNumber=Number(selection.pageElement.dataset.pageNumber)||1;
    const bounds=selection.pageElement.getBoundingClientRect();
    const scaleX=bounds.width>0?selection.canvas.width/bounds.width:1;
    const scaleY=bounds.height>0?selection.canvas.height/bounds.height:1;
    const sx=Math.max(0,Math.floor(selection.region.left*scaleX));
    const sy=Math.max(0,Math.floor(selection.region.top*scaleY));
    const sw=Math.max(1,Math.min(selection.canvas.width-sx,Math.ceil((selection.region.right-selection.region.left)*scaleX)));
    const sh=Math.max(1,Math.min(selection.canvas.height-sy,Math.ceil((selection.region.bottom-selection.region.top)*scaleY)));
    const crop=document.createElement('canvas');crop.width=sw;crop.height=sh;
    const ctx2d=crop.getContext('2d');
    if(ctx2d){
      ctx2d.drawImage(selection.canvas,sx,sy,sw,sh,0,0,sw,sh);
      const ratio=bounds.height>0?Math.max(0,Math.min(1,selection.region.top/bounds.height)):0;
      pdfPortal.pin({label:msg`第 ${pageNumber} 页选区`,pageNumber,ratio,dataUrl:crop.toDataURL('image/png')});
      clearRegionSelection();
      if(regionMode==='single')setRegionMode('off');
      showNotice(msg`已钉住第 ${pageNumber} 页选区，可拖拽或拉伸右下角缩放`,{transient:true,tone:'success'});
    }
  });
  actions.append(confirm,pinArea,saveAreaNote,cancel);
  confirmation.append(note, actions);
  selection.pageElement.append(confirmation);
  selection.confirm = confirmation;
  selection.box.classList.add('adjustable');
  selection.box.title = t('拖动选框可移动，拖动角点可调整大小');
  selection.box.tabIndex = 0;
  selection.box.setAttribute('role', 'group');
  selection.box.setAttribute(
    'aria-label',
    t('翻译选区。方向键移动，Shift 加方向键调整宽度或高度。按 Tab 进入确认按钮。'),
  );
  for (const handle of ['nw', 'ne', 'se', 'sw'] satisfies RegionResizeHandle[]) {
    const grip = document.createElement('span');
    grip.className = `region-resize-handle ${handle}`;
    grip.dataset.regionHandle = handle;
    grip.ariaHidden = 'true';
    selection.box.append(grip);
  }
  selection.box.addEventListener('keydown', (event) => {
    if (activeRegion !== selection || selection.documentEpoch !== documentEpoch) return;
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    const step = event.ctrlKey ? 1 : 6;
    const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
    const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
    const bounds = pageRegionBounds(selection);
    selection.region = event.shiftKey
      ? resizeRegion(
        selection.region,
        'se',
        {
          x: selection.region.right + dx,
          y: selection.region.bottom + dy,
        },
        bounds,
      )
      : moveRegion(selection.region, { x: dx, y: dy }, bounds);
    renderRegionBox(selection);
    event.preventDefault();
    event.stopPropagation();
  });
  positionRegionConfirmation(selection);
  queueMicrotask(() => selection.box.focus({ preventScroll: true }));
  cancel.addEventListener('click', () => {
    if (activePageRecognitionRequestId) {
      clearRegionSelection();
      if (regionMode === 'single') setRegionMode('off');
      showNotice(t('已取消本页识别。'), { transient: true, tone: 'success' });
      return;
    }
    if (regionMode === 'continuous') {
      clearRegionSelection();
      showNotice(t('连续框选已开启 · 可继续拖动框选 · Esc 退出'), {
        transient: true,
        tone: 'info',
      });
    } else {
      setRegionMode('off');
    }
  });
  confirm.addEventListener('click', () => {
    if (pendingRegionTranslationCount() >= MAX_REGION_TRANSLATION_QUEUE) {
      showNotice(t('翻译队列已满（最多 3 项），请等待当前任务完成。'), {
        transient: true,
        tone: 'warning',
      });
      return;
    }
    confirm.disabled = true;
    cancel.disabled = true;
    showNotice(
      selection.purpose === 'page-recognition'
        ? t('正在识别本页文字…')
        : t('正在检查框选内容…'),
      { tone: 'info' },
    );
    const captureEpoch = selection.documentEpoch;
    const requestPageUrl = currentSourceUrl;
    const requestSourceLabel = currentSourceLabel ?? documentName.textContent ?? 'PDF';
    const requestRegion = { ...selection.region };
    const currentBounds = selection.pageElement.getBoundingClientRect();
    const pageNumber = selection.pageElement.dataset.pageNumber ?? '';
    const numericPageNumber = Math.max(1, Number(pageNumber) || 1);
    const rect = regionViewportRect(selection);
    const sourceLocation = sourceLocationForRegion(
      numericPageNumber,
      requestRegion,
      currentBounds,
    );
    const sourceLabel = requestSourceLabel;
    const extractedText = extractReliableTextFromRegion(selection);
    const finishSelection = (): void => {
      clearRegionSelection();
      if (regionMode === 'single') setRegionMode('off');
      else if (regionMode === 'continuous') {
        showNotice(t('连续框选已开启 · 可继续拖动框选 · Esc 退出'), {
          transient: true,
          tone: 'info',
        });
      }
    };
    if (selection.purpose === 'page-recognition') {
      const recognitionRequestId = crypto.randomUUID();
      activePageRecognitionRequestId = recognitionRequestId;
      cancel.disabled = false;
      cancel.textContent = t('取消识别');
      void (async () => {
        const captureStartedAt = performance.now();
        const captured = await captureCanvasRegion(
          selection.canvas,
          { left: 0, top: 0, width: currentBounds.width, height: currentBounds.height },
          requestRegion,
        );
        if (documentEpoch !== captureEpoch || activeRegion !== selection) return;
        const response = await browser.runtime.sendMessage({
          type: 'RECOGNIZE_PDF_PAGE',
          payload: {
            requestId: recognitionRequestId,
            imageDataUrl: captured.dataUrl,
            imageWidth: captured.width,
            imageHeight: captured.height,
            pageNumber: numericPageNumber,
            clientPerformance: {
              captureMs: Math.max(0, performance.now() - captureStartedAt),
            },
          },
        } satisfies RuntimeMessage) as RecognizePdfPageResponse;
        if (
          activePageRecognitionRequestId !== recognitionRequestId ||
          documentEpoch !== captureEpoch ||
          activeRegion !== selection
        ) return;
        if (!response.ok) {
          activePageRecognitionRequestId = undefined;
          confirm.disabled = false;
          cancel.disabled = false;
          cancel.textContent = t('取消');
          const recovery=translationErrorRecovery(response.error.code,response.error.retryable,'vision');
          showNotice(
            translationErrorMessage(response.error.code,response.error.message),
            {
              tone: 'error',
              ...(recovery.settingsFocus?{action:{label:recovery.settingsLabel??t('检查图像 API'),onClick:()=>{void openPdfSettings(recovery.settingsFocus)}}}:{}),
            },
          );
          return;
        }
        const mapped = mapCoordinateOcrPageToRegion(response.data.page, {
          left: requestRegion.left / currentBounds.width,
          top: requestRegion.top / currentBounds.height,
          width: requestRegion.width / currentBounds.width,
          height: requestRegion.height / currentBounds.height,
        });
        if (!mapped.ok) throw new Error(mapped.reason);
        temporaryOcrPages.set(numericPageNumber, mapped.page);
        questionPages.delete(numericPageNumber);
        const lineCount = renderTemporaryOcrTextLayer(selection.pageElement, mapped.page);
        if (!lineCount) throw new Error('OCR 没有返回可安全选择的文字行。');
        pdfSearchController.updateFromTemporaryOcrPage(numericPageNumber, mapped.page);
        selection.pageElement.dataset.hasText = 'true';
        activePageRecognitionRequestId = undefined;
        finishSelection();
        showNotice(msg`已生成临时文字层 · ${lineCount} 行 · 现在可以直接划选翻译`, {
          transient: true,
          tone: 'success',
        });
      })().catch((error: unknown) => {
        if (
          activePageRecognitionRequestId !== recognitionRequestId ||
          documentEpoch !== captureEpoch ||
          activeRegion !== selection
        ) return;
        activePageRecognitionRequestId = undefined;
        confirm.disabled = false;
        cancel.disabled = false;
        cancel.textContent = t('取消');
        showNotice(error instanceof Error ? error.message : t('本页文字识别失败，请继续使用框选翻译。'), {
          tone: 'error',
        });
      });
      return;
    }
    if (extractedText && !shouldUseVisionForPdfFormula(extractedText)) {
      const captureRequest: PdfRegionTextTranslationCapture = {
        text: extractedText,
        rect,
        pageUrl: requestPageUrl,
        sourceLabel,
        sourceLocation,
      };
      finishSelection();
      enqueueRegionTranslation({
        documentEpoch: captureEpoch,
        payload: { kind: 'text', capture: captureRequest },
        pageLabel: pageNumber ? msg`第 ${pageNumber} 页框选` : t('PDF 框选区域'),
      });
      return;
    }
    void (async () => {
      const createImageCapture = async (
        region: RegionRect,
      ): Promise<ImageRegionTranslationCapture | undefined> => {
        if (documentEpoch !== captureEpoch || !selection.canvas.isConnected) return undefined;
        const pageBounds = selection.pageElement.getBoundingClientRect();
        const captureStartedAt = performance.now();
        const capture = await captureCanvasRegion(
          selection.canvas,
          { left: 0, top: 0, width: pageBounds.width, height: pageBounds.height },
          region,
        );
        const captureRequest: ImageRegionTranslationCapture = {
          imageDataUrl: capture.dataUrl,
          imageWidth: capture.width,
          imageHeight: capture.height,
          ...(extractedText ? { recognizedTextHint: extractedText } : {}),
          rect,
          pageUrl: requestPageUrl,
          sourceLabel,
          selectionReference: sourceLocation,
          clientPerformance: {
            captureMs: Math.max(0, performance.now() - captureStartedAt),
          },
        };
        return captureRequest;
      };
      const captureRequest = await createImageCapture(requestRegion);
      if (!captureRequest) return;
      if (documentEpoch !== captureEpoch || activeRegion !== selection) return;
      finishSelection();
      enqueueRegionTranslation({
        documentEpoch: captureEpoch,
        payload: { kind: 'image', capture: captureRequest },
        pageLabel: pageNumber ? msg`第 ${pageNumber} 页框选` : t('PDF 框选区域'),
      });
    })().catch((error: unknown) => {
      if (documentEpoch !== captureEpoch || activeRegion !== selection) return;
      confirm.disabled = false;
      cancel.disabled = false;
      showNotice(error instanceof Error ? error.message : t('无法处理框选区域，请重新框选。'), {
        tone: 'error',
      });
    });
  });
}

viewer.addEventListener('pointerdown', (event) => {
  if (!isRegionModeActive() || event.button !== 0) return;
  const target = event.target;
  if (!(target instanceof Element)) return;
  if (target.closest('.region-confirm')) return;
  const existing = activeRegion;
  if (
    existing?.documentEpoch === documentEpoch &&
    target.closest('.region-selection-box') === existing.box
  ) {
    const handleElement = target.closest<HTMLElement>('[data-region-handle]');
    const handle = handleElement?.dataset.regionHandle as RegionResizeHandle | undefined;
    const point = pointWithinPage(event, existing.pageElement);
    existing.interaction = handle
      ? {
        kind: 'resize',
        pointerId: event.pointerId,
        handle,
        start: point,
        initialRegion: existing.region,
      }
      : {
        kind: 'move',
        pointerId: event.pointerId,
        start: point,
        initialRegion: existing.region,
      };
    existing.pageElement.setPointerCapture(event.pointerId);
    event.preventDefault();
    return;
  }
  const pageElement = target.closest<HTMLElement>('.pdf-page[data-rendered="ready"]');
  const canvas = pageElement?.querySelector<HTMLCanvasElement>('canvas');
  if (!pageElement || !canvas) return;
  const start = pointWithinPage(event, pageElement);
  const region = normalizeRegion(start, start, {
    left: 0,
    top: 0,
    width: pageElement.clientWidth,
    height: pageElement.clientHeight,
  });
  createActiveRegion(
    pageElement,
    canvas,
    region,
    { kind: 'draw', pointerId: event.pointerId, start },
  );
  pageElement.setPointerCapture(event.pointerId);
  event.preventDefault();
});

viewer.addEventListener('pointermove', (event) => {
  const selection = activeRegion;
  if (!selection || selection.interaction?.pointerId !== event.pointerId) return;
  updateRegionFromPointer(selection, pointWithinPage(event, selection.pageElement));
  event.preventDefault();
});

viewer.addEventListener('pointerup', (event) => {
  const selection = activeRegion;
  const interaction = selection?.interaction;
  if (!selection || !interaction || interaction.pointerId !== event.pointerId) return;
  updateRegionFromPointer(selection, pointWithinPage(event, selection.pageElement));
  if (selection.pageElement.hasPointerCapture(event.pointerId)) {
    selection.pageElement.releasePointerCapture(event.pointerId);
  }
  selection.interaction = undefined;
  if (interaction.kind === 'draw' && !isUsableRegion(selection.region)) {
    clearRegionSelection();
    showNotice(t('框选范围太小，请拖动选择更大的文字或图片区域。'), {
      transient: true,
      tone: 'warning',
    });
    return;
  }
  if (interaction.kind === 'draw') createRegionConfirmation(selection);
  else positionRegionConfirmation(selection);
  event.preventDefault();
});

viewer.addEventListener('pointercancel', (event) => {
  const selection = activeRegion;
  const interaction = selection?.interaction;
  if (!selection || !interaction || interaction.pointerId !== event.pointerId) return;
  if (interaction.kind === 'draw') {
    clearRegionSelection();
    showNotice(undefined);
    return;
  }
  selection.region = interaction.initialRegion;
  selection.interaction = undefined;
  renderRegionBox(selection);
});

regionTranslate.addEventListener('click', (event) => {
  const enable = regionMode !== 'continuous';
  setRegionMode(enable ? 'continuous' : 'off');
  if (enable && event.detail === 0) requestAnimationFrame(createKeyboardRegion);
});

recognizePage.addEventListener('click', () => {
  if (!pdfDocument || recognizePage.disabled) return;
  const pageNumber = visiblePageAnchor().pageNumber;
  const pageElement = viewer.querySelector<HTMLElement>(
    `.pdf-page[data-page-number="${pageNumber}"]`,
  );
  if (!pageElement) {
    showNotice(t('找不到当前页，请稍后重试。'), { transient: true, tone: 'warning' });
    return;
  }
  createPageRecognitionRegion(pageElement);
});
regionQueueButton.addEventListener('click', () => {
  const open = regionQueuePanel.hidden;
  if (open && notice.classList.contains('transient')) showNotice(undefined);
  regionQueuePanel.hidden = !open;
  regionQueueButton.setAttribute('aria-expanded', String(open));
});
document.addEventListener('pointerdown', (event) => {
  if (regionQueuePanel.hidden || !(event.target instanceof Node)) return;
  if (!regionQueuePanel.contains(event.target) && !regionQueueButton.contains(event.target)) {
    closeRegionQueuePanel();
  }
});

function ownsTextInput(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest('input, textarea, select, button, [contenteditable="true"], [role="textbox"]'),
  );
}

function isPdfReadingShortcutContext(event: KeyboardEvent): boolean {
  if (
    !pdfDocument ||
    activeRegion?.confirm ||
    event.composedPath().some((target) => ownsTextInput(target))
  ) return false;
  const active = document.activeElement;
  if (!active || active === document.body) return true;
  if (ownsTextInput(active)) return false;
  return active === stage || active === viewer || Boolean(active.closest('.pdf-page'));
}

document.addEventListener('keydown', (event) => {
  // Focused dialogs and menus keep background search/selection intact.
  if(keyEventDialog(event)||isEscapeInOpenPdfMenu(event))return;
  if (event.key === 'Escape' && !regionQueuePanel.hidden) {
    closeRegionQueuePanel();
    event.preventDefault();
    event.stopImmediatePropagation();
    return;
  }
  if (event.key === 'Escape' && isRegionModeActive()) {
    if (activeRegion && regionMode === 'continuous') {
      clearRegionSelection();
      showNotice(t('连续框选已开启 · 可继续拖动框选 · Esc 再次退出'), {
        transient: true,
        tone: 'info',
      });
    } else {
      setRegionMode('off');
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    return;
  }
  if (!isPdfReadingShortcutContext(event)) return;
  const shortcut = resolvePdfRegionShortcut(
    event,
    pdfKeyboardShortcutsEnabled,
    pdfRegionShortcutKey,
  );
  if (!shortcut) return;
  if (shortcut === 'single') {
    setRegionMode(regionMode === 'single' ? 'off' : 'single');
  } else {
    setRegionMode(regionMode === 'continuous' ? 'off' : 'continuous');
  }
  event.preventDefault();
  event.stopImmediatePropagation();
}, true);

async function openPdfSource(source: URL, initialPage?: number): Promise<void> {
  nativePdfSource = source.href;
  const operation = beginDocumentOpen(
    source.protocol === 'file:' ? t('正在读取本地 PDF…') : t('正在读取在线 PDF…'),
    source.protocol === 'file:' ? 'reading-local' : 'reading-online',
  );
  try {
    if (
      source.protocol === 'file:' &&
      !(await browser.extension.isAllowedFileSchemeAccess())
    ) {
      emptyState.hidden = false;
      const brandCopy = browserBrandCopy();
      showNotice(
        t(brandCopy.fileUrlBlockedNotice),
        {
          tone: 'warning',
          action: {
            label: t('打开扩展管理页'),
            onClick: () => {
              void browser.tabs.create({
                url: browserExtensionDetailsUrl(browser.runtime.id),
                active: true,
              }).catch(() => showNotice(t(brandCopy.manualOpenExtensionsNotice), {
                tone: 'error',
              }));
            },
          },
        },
      );
      completeDocumentOpen(operation);
      return;
    }
    const permission = pdfPermissionPattern(source.href);
    if (permission && !await browser.permissions.contains({ origins: [permission] })) {
      emptyState.hidden = false;
      showNotice(
        t('Pi PDF 还没有当前 PDF 地址的读取权限。授权只针对当前文件来源。'),
        {
          tone: 'warning',
          action: {
            label: t('授权并重试'),
            onClick: () => {
              void browser.permissions.request({ origins: [permission] }).then((granted) => {
                if (granted) void openPdfSource(source, initialPage);
              }).catch(() => showNotice(t('未能发起 PDF 地址授权，请返回快捷面板后重试。'), {
                tone: 'error',
              }));
            },
          },
        },
      );
      completeDocumentOpen(operation);
      return;
    }
    const response = await fetch(
      source.href,
      source.protocol === 'file:'
        ? { signal: operation.controller.signal }
        : { credentials: 'include', signal: operation.controller.signal },
    );
    if (!isCurrentOpen(operation)) return;
    const isOverleafSource = /(^|\.)overleaf\.com$/iu.test(source.hostname);
    if (!response.ok) {
      if (isOverleafSource && [401, 403].includes(response.status)) {
        throw new Error('Overleaf 登录态或编译下载链接已失效。请在 Overleaf 下载当前编译 PDF，再用 Pi PDF 打开下载文件');
      }
      throw new Error(`下载失败（HTTP ${response.status}）`);
    }
    const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
    if (contentType.includes('text/html') || contentType.includes('application/json')) {
      throw new Error(isOverleafSource
        ? t('Overleaf 返回了登录页或项目页面，而不是 PDF。请在 Overleaf 下载当前编译 PDF，再用 Pi PDF 打开下载文件')
        : t('这个地址返回的不是 PDF 文件'));
    }
    const data = new Uint8Array(await response.arrayBuffer());
    const responseStart = new TextDecoder().decode(data.subarray(0, 256)).trimStart();
    if (/^(?:<!doctype\s+html|<html\b|\{\s*["'])/iu.test(responseStart)) {
      throw new Error(isOverleafSource
        ? t('Overleaf 返回了登录页或项目页面，而不是 PDF。请在 Overleaf 下载当前编译 PDF，再用 Pi PDF 打开下载文件')
        : t('这个地址返回的不是 PDF 文件'));
    }
    if (!isCurrentOpen(operation)) return;
    await openPdfData(
      data,
      pdfFilename(source.href),
      operation,
      source.href,
      initialPage,
      pdfDocumentIdentity(source.href) ?? source.href,
    );
  } catch (error) {
    if (!isCurrentOpen(operation)) return;
    emptyState.hidden = false;
    showNotice(
      msg`${error instanceof Error ? error.message : t('在线 PDF 读取失败')}。你仍可点击“打开 PDF”选择已下载的本地文件。`,
      { tone: 'error', action: { label: t('用浏览器阅读器打开'), onClick: () => {
        void openInNativePdfReader(source.href).catch(() => showNotice(t('未能打开浏览器阅读器。'), { tone: 'error' }));
      } } },
    );
    completeDocumentOpen(operation);
  } finally {
    if (isCurrentOpen(operation) && !pdfDocument) completeDocumentOpen(operation);
  }
}

function chooseLocalPdf(): void {
  fileInput.click();
}

function isFileDrag(transfer: DataTransfer | null): transfer is DataTransfer {
  return Boolean(transfer && [...transfer.types].includes('Files'));
}

function dropPresentation(transfer: DataTransfer): {
  invalid: boolean;
  title: string;
  description: string;
} {
  const items = [...transfer.items].filter((item) => item.kind === 'file');
  if (items.length > 1) {
    return {
      invalid: true,
      title: t('一次只能打开一份 PDF'),
      description: t('请只保留一个文件后重试'),
    };
  }
  const knownType = items[0]?.type.toLowerCase();
  if (
    knownType &&
    !['application/pdf', 'application/x-pdf', 'application/octet-stream'].includes(knownType)
  ) {
    return {
      invalid: true,
      title: t('这里只能打开 PDF'),
      description: t('当前拖入的文件类型不受支持'),
    };
  }
  return {
    invalid: false,
    title: pdfDocument ? t('松开以更换当前 PDF') : t('松开以打开 PDF'),
    description: pdfDocument
      ? t('新文档将在当前阅读器中打开')
      : t('文件只在当前标签页中读取'),
  };
}

function showDropOverlay(transfer: DataTransfer): void {
  const presentation = dropPresentation(transfer);
  dropTitle.textContent = presentation.title;
  dropDescription.textContent = presentation.description;
  dropOverlay.dataset.tone = presentation.invalid ? 'invalid' : 'ready';
  dropOverlay.hidden = false;
}

function hideDropOverlay(): void {
  fileDragDepth = 0;
  dropOverlay.hidden = true;
  dropOverlay.removeAttribute('data-tone');
}

window.addEventListener('dragenter', (event) => {
  if (!isFileDrag(event.dataTransfer)) return;
  event.preventDefault();
  fileDragDepth += 1;
  showDropOverlay(event.dataTransfer);
});
window.addEventListener('dragover', (event) => {
  if (!isFileDrag(event.dataTransfer)) return;
  event.preventDefault();
  const presentation = dropPresentation(event.dataTransfer);
  event.dataTransfer.dropEffect = presentation.invalid ? 'none' : 'copy';
  showDropOverlay(event.dataTransfer);
});
window.addEventListener('dragleave', (event) => {
  if (dropOverlay.hidden || !isFileDrag(event.dataTransfer)) return;
  fileDragDepth = Math.max(0, fileDragDepth - 1);
  if (fileDragDepth === 0) hideDropOverlay();
});
window.addEventListener('dragend', hideDropOverlay);
window.addEventListener('blur', hideDropOverlay);
window.addEventListener('drop', (event) => {
  if (!isFileDrag(event.dataTransfer)) return;
  event.preventDefault();
  const files = [...event.dataTransfer.files];
  hideDropOverlay();
  const validation = validateLocalPdfFiles(files);
  if (!validation.ok) {
    showNotice(validation.message, { transient: true, tone: 'warning' });
    return;
  }
  void openLocalFile(validation.file);
});

chooseFile.addEventListener('click', chooseLocalPdf);
emptyOpen.addEventListener('click', chooseLocalPdf);
function openSelectedLocalPdf():void {
  const file = fileInput.files?.[0];
  if (file) void openLocalFile(file);
  fileInput.value = '';
}
fileInput.addEventListener('change', openSelectedLocalPdf);

function steppedZoom(direction: -1 | 1, fromZoom = currentZoom()): number {
  if (direction < 0) {
    return [...ZOOM_LEVELS].reverse().find((level) => level < fromZoom - 0.001)
      ?? ZOOM_LEVELS[0];
  }
  return ZOOM_LEVELS.find((level) => level > fromZoom + 0.001)
    ?? ZOOM_LEVELS.at(-1)!;
}

function clearPendingWheelZoom(): void {
  if (wheelZoomTimer) clearTimeout(wheelZoomTimer);
  wheelZoomTimer = undefined;
  wheelZoomAccumulatedDelta = 0;
  wheelZoomAnchor = undefined;
}

function commitWheelZoom(): void {
  wheelZoomTimer = undefined;
  const delta = wheelZoomAccumulatedDelta;
  const anchor = wheelZoomAnchor ?? visiblePageAnchor();
  wheelZoomAccumulatedDelta = 0;
  wheelZoomAnchor = undefined;
  if (!pdfDocument || delta === 0) return;

  const direction: -1 | 1 = delta > 0 ? -1 : 1;
  let nextZoom = currentZoom();
  for (let index = 0; index < pdfWheelZoomStepCount(delta); index += 1) {
    nextZoom = steppedZoom(direction, nextZoom);
  }
  if (Math.abs(nextZoom - currentZoom()) < 0.001) return;
  fitWidthActive = false; fitPageActive = false;
  rebuildAtZoom(nextZoom, anchor);
}

viewer.addEventListener('wheel', (event) => {
  const delta = pdfWheelZoomDelta(event);
  if (!pdfDocument || delta === undefined) return;

  // Prevent Chromium from zooming the complete extension page. Plain wheel
  // scrolling and Ctrl + wheel outside the PDF document remain untouched.
  event.preventDefault();
  wheelZoomAccumulatedDelta += delta;
  wheelZoomAnchor ??= visiblePageAnchor();
  if (wheelZoomTimer) clearTimeout(wheelZoomTimer);
  wheelZoomTimer = setTimeout(commitWheelZoom, 80);
}, { passive: false });

function fitDocumentToAvailableWidth(anchor = visiblePageAnchor()): Promise<void> {
  const pdf = pdfDocument;
  if (!pdf || readingCoversOriginal) return Promise.resolve();
  const epoch = documentEpoch;
  const rotation = viewRotation;
  const task = pdf.getPage(anchor.pageNumber).then((page) => {
    if (readingCoversOriginal || pdfDocument !== pdf || documentEpoch !== epoch || viewRotation !== rotation || !(fitWidthActive || fitPageActive)) return;
    const baseViewport = page.getViewport({ scale: 1, rotation:(page.rotate+viewRotation)%360 });
    const horizontalPadding = matchMedia('(max-width: 720px)').matches ? 28 : 68;
    const availableWidth = Math.max(100, stage.clientWidth - horizontalPadding - 2);
    const widthZoom = availableWidth / Math.max(1, baseViewport.width);
    const nextZoom = clamp(fitPageActive ? Math.min(widthZoom,Math.max(80,stage.clientHeight-44)/Math.max(1,baseViewport.height)) : widthZoom,0.1,ZOOM_LEVELS.at(-1)!);
    if (Math.abs(nextZoom - currentZoom()) < .001) { setDocumentControls(true); return; }
    return rebuildAtZoom(nextZoom, anchor);
  }).catch((error: unknown) => {
    if (pdfDocument !== pdf || documentEpoch !== epoch) return;
    showNotice(error instanceof Error ? error.message : t('无法计算适合宽度。'), {
      tone: 'error',
    });
  });
  fitWidthTask = task;
  void task.finally(() => { if (fitWidthTask === task) fitWidthTask = undefined; });
  return task;
}

function scheduleFitWidthRefresh(): void {
  if (fitWidthTimer) clearTimeout(fitWidthTimer);
  fitWidthTimer = undefined;
  if (readingCoversOriginal || !(fitWidthActive || fitPageActive) || !pdfDocument) return;
  fitWidthTimer = setTimeout(() => {
    fitWidthTimer = undefined;
    fitDocumentToAvailableWidth();
  }, 120);
}

function rebuildAtZoom(nextZoom: number, anchor = visiblePageAnchor()): Promise<void> {
  if (!pdfDocument) return Promise.resolve();
  pdfLinkPeek.dismiss();
  completedTextSelectionGesture = undefined;
  zoomLevel = clamp(nextZoom, fitWidthActive || fitPageActive ? 0.1 : ZOOM_LEVELS[0], ZOOM_LEVELS.at(-1)!);
  setDocumentControls(true);
  const task = buildPages(pdfDocument, anchor);
  scheduleReadingStateSave();
  return task;
}

zoomOut.addEventListener('click', () => {
  if (!pdfDocument || zoomOut.disabled) return;
  fitWidthActive = false; fitPageActive = false;
  rebuildAtZoom(steppedZoom(-1));
});
zoomIn.addEventListener('click', () => {
  if (!pdfDocument || zoomIn.disabled) return;
  fitWidthActive = false; fitPageActive = false;
  rebuildAtZoom(steppedZoom(1));
});
fitWidth.addEventListener('click', () => {
  if (!pdfDocument) return;
  fitWidthActive = true; fitPageActive = false;
  fitDocumentToAvailableWidth();
  scheduleReadingStateSave();
});

fitPage.addEventListener('click', () => {
  if (!pdfDocument) return;
  fitPageActive = true; fitWidthActive = false;
  fitDocumentToAvailableWidth({pageNumber:visiblePageAnchor(false).pageNumber,ratio:0});
  scheduleReadingStateSave();
});

async function changeViewRotation(rotation: PdfViewRotation): Promise<void> {
  if (!pdfDocument) return;
  const pdf = pdfDocument, epoch = documentEpoch;
  const anchor = visiblePageAnchor();
  pdfLinkPeek.dismiss();
  pdfLinkPeek.clearCache();
  viewRotation = rotation;
  translatedCitations.refreshRotation();
  thumbnails.reset(pdfDocument,rotation);
  pdfSearchController.clearPageIndexes();
  if (fitWidthActive || fitPageActive) await fitDocumentToAvailableWidth(anchor);
  if (pdfDocument !== pdf || documentEpoch !== epoch || viewRotation !== rotation) return;
  // Fit can yield the same zoom (e.g. a square page), but orientation still needs rebuilding.
  if (viewer.querySelector('.pdf-page')?.getAttribute('data-view-rotation') !== String(rotation)) {
    await rebuildAtZoom(currentZoom(),anchor);
  }
  if (pdfDocument !== pdf || documentEpoch !== epoch || viewRotation !== rotation) return;
  pdfSearchController.resumeIndexing();
  scheduleReadingStateSave();
}
rotatePage.addEventListener('click', () => { void changeViewRotation(((viewRotation+90)%360) as PdfViewRotation); });
const PDF_NIGHT_PAGE_FILTER_KEY = 'piPdfNightPageFilter';
function applyPdfNightPageFilter(enabled: boolean): void {
  document.documentElement.dataset.pdfNightFilter = String(enabled);
  pdfNightPageFilter.setAttribute('aria-pressed', String(enabled));
}
void browser.storage.local.get(PDF_NIGHT_PAGE_FILTER_KEY).then((stored) => {
  applyPdfNightPageFilter(Boolean(stored[PDF_NIGHT_PAGE_FILTER_KEY]));
}).catch(() => undefined);
browser.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[PDF_NIGHT_PAGE_FILTER_KEY]) {
    applyPdfNightPageFilter(Boolean(changes[PDF_NIGHT_PAGE_FILTER_KEY].newValue));
  }
});
pdfNightPageFilter.addEventListener('click', () => {
  const next = pdfNightPageFilter.getAttribute('aria-pressed') !== 'true';
  applyPdfNightPageFilter(next);
  void browser.storage.local.set({ [PDF_NIGHT_PAGE_FILTER_KEY]: next }).catch(() => undefined);
});
readerFullscreen.addEventListener('click', () => {
  const task = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  void task.catch(() => showNotice(t('无法进入全屏，请使用浏览器的全屏功能。'),{tone:'warning',transient:true}));
});
document.addEventListener('fullscreenchange', () => {
  const active = Boolean(document.fullscreenElement);
  readerFullscreen.textContent = active ? t('退出全屏') : t('全屏阅读');
  readerFullscreen.setAttribute('aria-pressed',String(active));
  scheduleFitWidthRefresh();
});

function commitPageJump(): void {
  const total = pdfDocument?.numPages ?? 0;
  if (!total) return;
  const requested = Number(pageNumberInput.value);
  const pageNumber = clamp(Number.isFinite(requested) ? Math.round(requested) : 1, 1, total);
  pageNumberInput.value = String(pageNumber);
  scrollToPageAnchor({ pageNumber, ratio: 0 });
  schedulePageRetention();
}

pageNumberInput.addEventListener('input', () => { pageJumpCommittedByEnter = undefined; });
pageNumberInput.addEventListener('change', () => {
  const alreadyCommitted = pageJumpCommittedByEnter === pageNumberInput.value;
  pageJumpCommittedByEnter = undefined;
  if (!alreadyCommitted) commitPageJump();
});
pageNumberInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    commitPageJump();
    pageJumpCommittedByEnter = pageNumberInput.value;
    pageNumberInput.select();
  } else if (event.key === 'Escape') {
    updatePageControl();
    pageNumberInput.blur();
  }
});
let lastStageTop = stage.scrollTop;
stage.addEventListener('scroll', () => {
  // Record reading activity even when the page does not change. A resize
  // can clamp scrollLeft while the toolbar is moving; only a vertical scroll
  // should recalculate the current page from the visible page heights.
  scheduleReadingStateSave();
  if (lastStageTop === stage.scrollTop) return;
  lastStageTop = stage.scrollTop;
  schedulePageRetention();
  if (
    !documentTranslationPanel.hidden &&
    pdfDocumentTranslationRangeMode !== 'current'
  ) {
    documentTranslationRangeCurrent.textContent =
      msg`当前页（第 ${visiblePageAnchor().pageNumber} 页）`;
  }
  pdfSyncScroll.syncFromStage();
  updatePdfReadingProgress();
}, { passive: true });
stage.addEventListener('pointerdown', () => closePdfOutline(false), { passive: true });
document.addEventListener('pointerdown', beginSmartTextSelection, true);
document.addEventListener('pointerup', finishSmartTextSelection, true);
document.addEventListener('pointercancel', cancelSmartTextSelection, true);
openSettings.addEventListener('click', () => {
  void openPdfSettings();
});
translateDocument.addEventListener('click', () => {
  if (documentTranslationPanel.hidden) readerChat.makeRoomForTranslation();
  const last = pdfLinkHistory.at(-1);
  if (!documentTranslationPanel.hidden) closePdfDocumentTranslation();
  else if (last?.translationOrigin) void restorePdfLinkHistory(last.reading?.mode === 'reading' ? 'reading' : 'back');
  else void openPdfDocumentTranslation();
});
function returnToLibrary(): void {
  void persistReadingState().finally(() => { location.href = browser.runtime.getURL('/options.html#storage'); });
}

documentTranslationClose.addEventListener('click', event => {
  if (hasLinkedLibraryPdf()) {
    const row = visibleSavedParagraph();
    const block = row && pdfDocumentTranslationBlocksState.find(b => b.id === row.dataset.translationBlock);
    if (block && row && hasSavedSourcePage(block)) {
      openSavedSourcePage(row, block.pageNumber, event.detail === 0);
    } else {
      showSourceForTranslation(row, true);
    }
  } else if (cachedReadingContext) returnToLibrary();
  else closePdfDocumentTranslation();
});
element<HTMLButtonElement>('pdf-library-back').addEventListener('click', returnToLibrary);
element<HTMLButtonElement>('pdf-library-search').addEventListener('click',()=>{documentTranslationCopyMenu.open=false;pdfSearchController.open()});
async function locatePdfSummarySource(source:import('../../core/content/note-summary').NoteSummarySource,summaryReturn?:ReadingSummaryReturn):Promise<boolean>{
  const result=await excerptSource.tryReuse(source.id,summaryReturn);return result.matched&&!result.draft;
}
element<HTMLButtonElement>('pdf-note-summary').addEventListener('click',()=>{const fingerprint=currentPdfContentFingerprint;if(!fingerprint){showNotice(t('请先选择原 PDF 核验文档身份。'));return}documentTranslationCopyMenu.open=false;void Promise.all([pdfReadingStateId(`pdf-content:${fingerprint}`),import('../../ui/note-summary')]).then(([documentId,{openNoteSummary}])=>{if(currentPdfContentFingerprint===fingerprint)openNoteSummary({kind:'pdf',documentId},{isCurrent:()=>currentPdfContentFingerprint===fingerprint,onLocateSource:locatePdfSummarySource})}).catch(error=>showNotice(String(error)))});
element<HTMLButtonElement>('pdf-library-source').addEventListener('click',()=>{
  if(cachedReadingContext?.kind!=='pdf')return;
  libraryRestoreId=cachedReadingContext.id;
  const url=new URL(location.href);url.searchParams.delete('library');url.searchParams.set('restore',libraryRestoreId);history.replaceState(null,'',url);
  documentTranslationCopyMenu.open=false;
  const fingerprint=cachedReadingContext.record.sourceFingerprint;
  void(async()=>{if(!fingerprint||!await originalCopy.open(await pdfReadingStateId(`pdf-content:${fingerprint}`)))fileInput.click()})().catch(error=>showNotice(error instanceof Error?error.message:t('请重新选择原 PDF。'),{tone:'error'}));
});
documentReview.addEventListener('toggle', syncPdfReviewQueue);
documentReviewFilter.addEventListener('change', () => selectReviewPage(0));
reviewPrev.onclick=()=>selectReviewPage(reviewPage-1);
reviewNext.onclick=()=>selectReviewPage(reviewPage+1);
documentTrialBlock.addEventListener('change', syncPdfTrialUi);
documentTrialStart.addEventListener('click', () => { void trialPdfDocumentBlock(); });
documentRequestLimit.addEventListener('change', syncPdfDocumentTranslationUi);
documentTranslationViewReading.addEventListener('click', () => {
  const last = pdfLinkHistory.at(-1);
  if (last?.translationOrigin && last.reading?.mode === 'reading') void restorePdfLinkHistory('reading');
  else setPdfDocumentTranslationViewMode('reading');
});
documentTranslationViewCompare.addEventListener('click', () => {
  setPdfDocumentTranslationViewMode('compare');
});
documentTranslationPagePrevious.addEventListener('click', () => {
  movePdfDocumentTranslationReadingPage(-1);
});
documentTranslationPageNext.addEventListener('click', () => {
  movePdfDocumentTranslationReadingPage(1);
});
documentTranslationPrimary.addEventListener('click', () => {
  void startOrTogglePdfDocumentTranslation();
});
documentTranslationStop.addEventListener('click', stopPdfDocumentTranslation);
documentTranslationClear.addEventListener('click', () => {
  documentTranslationCopyMenu.open = false;
  void restartPdfDocumentTranslation();
});
documentTranslationSettings.addEventListener('toggle', syncPdfDocumentTranslationSetupUi);
documentTranslationShowSettings.addEventListener('click', () => {
  documentTranslationCopyMenu.open = false;
  documentTranslationSettings.open = true;
  syncPdfDocumentTranslationSetupUi();
  documentTranslationSettings.querySelector('summary')?.focus();
});
documentTranslationCopyMenu.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !documentTranslationCopyMenu.open) return;
  event.preventDefault();
  event.stopPropagation();
  documentTranslationCopyMenu.open = false;
  documentTranslationCopyMenu.querySelector('summary')?.focus();
});
document.addEventListener('pointerdown', (event) => {
  if (!documentTranslationCopyMenu.contains(event.target as Node)) documentTranslationCopyMenu.open = false;
});
documentTranslationCopyTranslation.addEventListener('click', () => {
  void handlePdfDocumentTranslationExport('copy-translation');
});
documentTranslationCopyBilingual.addEventListener('click', () => {
  void handlePdfDocumentTranslationExport('copy-bilingual');
});
documentTranslationDownloadArchive.addEventListener('click', () => {
  const text = t('# 旧分段译文备查\n\n这些结果来自同一 PDF 的旧分段，未套用到当前段落。公式、人工修正和核对提示按原记录保留。\n\n') +
    pdfDocumentTranslationArchivedBlocks.map(block => `## ${block.signature}\n\n${block.formulaDocument ? formulaDocumentText(block.formulaDocument) : block.translatedText}\n\n${[block.formulaReviewDraft ? t('未确认草稿') : '', block.formulaReviewMessage, block.visualFallbackMessage, block.reviewConfirmation ? t('已人工核对') : ''].filter(Boolean).join('；')}`).join('\n\n');
  const url = URL.createObjectURL(new Blob([text], {type:'text/markdown;charset=utf-8'}));
  const anchor = document.createElement('a');anchor.href = url;anchor.download = t('旧分段译文.md');anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);documentTranslationCopyMenu.open = false;
});
documentTranslationDownloadTranslation.addEventListener('click', () => {
  void handlePdfDocumentTranslationExport('translation-markdown');
});
documentTranslationDownloadBilingual.addEventListener('click', () => {
  void handlePdfDocumentTranslationExport('bilingual-markdown');
});
documentTranslationDownloadHtml.addEventListener('click', () => {
  void handlePdfDocumentTranslationExport('printable-html');
});
documentTranslationPrintLayout.addEventListener('click', () => {
  void handlePdfDocumentTranslationExport('layout-pdf');
});
documentTranslationDownloadJson.addEventListener('click', () => {
  void handlePdfDocumentTranslationExport('structured-json');
});
documentTranslationImportJson?.addEventListener('click', () => {
  if (!pdfDocument || cachedReadingContext || !pdfDocumentTranslationBlocksState.length) return;
  const picker = document.createElement('input');
  picker.type = 'file';
  picker.accept = 'application/json,.json';
  picker.addEventListener('change', () => {
    const file = picker.files?.[0];
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      setPdfDocumentTranslationCopyFeedback(t('知识包文件超过 25 MB 上限，无法读取。'), true);
      return;
    }
    void Promise.all([file.text(), import('./pdf-structured-export')]).then(([raw, { parsePdfStructuredKnowledgePack, matchImportedKnowledgeBlocks }]) => {
      const pack = parsePdfStructuredKnowledgePack(raw);
      if (!pack) {
        setPdfDocumentTranslationCopyFeedback(t('未能识别该文件：请选择由 Pi PDF 导出的结构化知识包 .json。'), true);
        return;
      }
      const { matched, unmatchedCount } = matchImportedKnowledgeBlocks(pdfDocumentTranslationBlocksState, pack);
      if (!matched.length) {
        setPdfDocumentTranslationCopyFeedback(t('未匹配到与当前论文相同的段落，请确认导入的是同一篇 PDF 的知识包。'), true);
        return;
      }
      const updatedBlocks: PdfDocumentTranslationRuntimeBlock[] = [];
      for (const hit of matched) {
        const block = pdfDocumentTranslationBlocksState[hit.blockIndex];
        if (!block) continue;
        block.translatedText = hit.translatedText;
        block.status = 'done';
        if (hit.manualCorrection) block.manualCorrection = true;
        delete block.errorMessage;
        renderPdfDocumentTranslationBlock(block);
        updatedBlocks.push(block);
      }
      syncPdfDocumentTranslationUi();
      if (updatedBlocks.length) {
        void persistPdfDocumentTranslationSession(updatedBlocks);
      }
      setPdfDocumentTranslationCopyFeedback(
        unmatchedCount
          ? msg`已从知识包恢复 ${matched.length} 段译文（另有 ${unmatchedCount} 段未匹配）`
          : msg`已从知识包秒速恢复 ${matched.length} 段译文`,
      );
    }).catch(() => {
      setPdfDocumentTranslationCopyFeedback(t('读取知识包失败，请重试。'), true);
    });
  });
  picker.click();
});
documentTranslationRetentionToggle.addEventListener('change', () => {
  void setPdfDocumentTranslationRetention(documentTranslationRetentionToggle.checked);
});
documentTranslationRetentionManage.addEventListener('click', () => {
  void openPdfSettings('storage');
});
documentTranslationOcrAction.addEventListener('click', () => {
  void recognizePdfDocumentTranslationPages();
});
function changePdfTranslationStrategy() {
  if (documentTranslationMultimodalToggle.disabled) return;
  // A paused job with no completed blocks still has its previous request plan.
  if (pdfDocumentBackgroundJobId) disposePdfDocumentBackgroundJob();
  pdfDocumentTranslationMultimodalEnabled = documentTranslationMultimodalToggle.checked;
  pdfSmartHybrid = pdfDocumentTranslationMultimodalEnabled && documentTranslationStrategy.value === 'hybrid';
  pdfDocumentTranslationMultimodalAuthorized = false;
  pdfDocumentTranslationSessionContext = currentPdfDocumentTranslationSessionContext();
  pdfDocumentTranslationRetainedLocally = false;
  pdfDocumentTranslationMessage = undefined;
  syncPdfDocumentTranslationUi();
}
documentTranslationMultimodalToggle.addEventListener('change', changePdfTranslationStrategy);
documentTranslationStrategy.addEventListener('change', changePdfTranslationStrategy);
function showSourceRegionHoverPreview(block: PdfDocumentTranslationRuntimeBlock): void {
  clearSourceRegionHoverPreview();
  if (
    !pdfDocument ||
    documentTranslationPanel.hidden ||
    pdfDocumentTranslationViewMode !== 'compare' ||
    sourceRegionHighlights.length > 0
  ) return;
  const references = pdfDocumentTranslationSourceLocations(block);
  for (const reference of references) {
    const pageElement = viewer.querySelector<HTMLElement>(
      `.pdf-page[data-page-number="${reference.pageNumber}"]`,
    );
    if (!pageElement || pageElement.clientWidth <= 0 || pageElement.clientHeight <= 0) continue;
    const region = regionFromSourceLocation(reference, pageElement);
    const preview = document.createElement('div');
    preview.className = 'region-source-hover-preview';
    preview.style.left = `${region.left}px`;
    preview.style.top = `${region.top}px`;
    preview.style.width = `${region.width}px`;
    preview.style.height = `${region.height}px`;
    preview.setAttribute('aria-hidden', 'true');
    pageElement.append(preview);
    sourceRegionHoverPreviews.push(preview);
  }
}

documentTranslationPages.addEventListener('pointerover', (event) => {
  const card = event.target instanceof Element
    ? event.target.closest<HTMLElement>('.pdf-document-translation-block[data-source-anchor]')
    : null;
  if (!card) {
    clearSourceRegionHoverPreview();
    return;
  }
  const block = pdfDocumentTranslationBlocksState.find((item) => item.id === card.dataset.translationBlock);
  if (block) showSourceRegionHoverPreview(block);
});
documentTranslationPages.addEventListener('pointerleave', clearSourceRegionHoverPreview);
documentTranslationPages.addEventListener('focusin', (event) => {
  const card = event.target instanceof Element
    ? event.target.closest<HTMLElement>('.pdf-document-translation-block[data-source-anchor]')
    : null;
  const block = card
    ? pdfDocumentTranslationBlocksState.find((item) => item.id === card.dataset.translationBlock)
    : undefined;
  if (block) showSourceRegionHoverPreview(block);
});
documentTranslationPages.addEventListener('focusout', clearSourceRegionHoverPreview);

viewer.addEventListener('click', (event) => {
  if (
    !event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    isRegionModeActive() ||
    documentTranslationPanel.hidden ||
    !pdfDocument
  ) return;
  const selection = window.getSelection();
  if (selection && !selection.isCollapsed) return;
  const pageElement = event.target instanceof Element
    ? event.target.closest<HTMLElement>('.pdf-page[data-page-number]')
    : null;
  if (!pageElement) return;
  const rect = pageElement.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  const pageNumber = Number(pageElement.dataset.pageNumber);
  const xRatio = clamp((event.clientX - rect.left) / rect.width, 0, 1);
  const yRatio = clamp((event.clientY - rect.top) / rect.height, 0, 1);
  const candidates = pdfDocumentTranslationBlocksState.filter(
    (block) => block.included && block.status !== 'idle',
  );
  let bestBlock: PdfDocumentTranslationRuntimeBlock | undefined;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const block of candidates) {
    for (const loc of pdfDocumentTranslationSourceLocations(block)) {
      if (loc.pageNumber !== pageNumber) continue;
      const rotated = rotatePdfViewRect(loc, viewRotation);
      const right = rotated.leftRatio + rotated.widthRatio;
      const bottom = rotated.topRatio + rotated.heightRatio;
      const dx = xRatio < rotated.leftRatio
        ? rotated.leftRatio - xRatio
        : xRatio > right ? xRatio - right : 0;
      const dy = yRatio < rotated.topRatio
        ? rotated.topRatio - yRatio
        : yRatio > bottom ? yRatio - bottom : 0;
      const inside = dx <= 0.015 && dy <= 0.015;
      const score = inside ? dx + dy : 1 + dy * 4 + dx;
      if (score < bestScore && (inside || dy <= 0.06)) {
        bestScore = score;
        bestBlock = block;
      }
    }
  }
  if (!bestBlock) return;
  const targetCard = documentTranslationPages.querySelector<HTMLElement>(
    `[data-translation-block="${bestBlock.id}"]`,
  );
  if (!targetCard) return;
  event.preventDefault();
  documentTranslationPages.scrollTop +=
    targetCard.getBoundingClientRect().top - documentTranslationPages.getBoundingClientRect().top - 18;
  targetCard.classList.add('pdf-research-destination');
  window.setTimeout(() => targetCard.classList.remove('pdf-research-destination'), 1600);
  syncPdfDocumentTranslationCurrentPage(bestBlock.pageNumber);
});

function pdfLanguageChangeBlocked(): boolean {
  return !pdfDocument || Boolean(cachedReadingContext) || pdfDocumentTranslationOcrRunning ||
    ['running','preparing'].includes(pdfDocumentTranslationPhase) || pdfTrialRunning ||
    pdfRepairStorageUncertain || pdfRepairContinuationActive || Boolean(activeParagraphEdit) ||
    pdfDocumentTranslationSavesInFlight > 0 || pdfDocumentTranslationRetentionPending ||
    pdfDocumentTranslationRetentionWriteDirty ||
    (pdfDocumentTranslationSessionWriteDirty && !pdfDocumentTranslationRetainedLocally);
}

function hasPdfLanguageEdit(): boolean {
  return Boolean(activeParagraphEdit || document.querySelector('dialog[open]') ||
    ['pdf-term-source','pdf-term-target'].some(id => element<HTMLInputElement>(id).value.trim()));
}

documentTranslationTargetLanguage.addEventListener('change', async () => {
  const requested = documentTranslationTargetLanguage.value;
  const initial = currentPdfDocumentTranslationSessionContext();
  if (!initial || !isSupportedTargetLanguage(requested) || requested === pdfDocumentTranslationSettings.targetLanguage ||
      documentTranslationTargetLanguage.disabled || pendingPdfLanguageChange || pdfLanguageChangeBlocked()) {
    syncPdfDocumentTranslationUi();
    return;
  }
  if (hasPdfLanguageEdit() || !documentRequestLimit.checkValidity() || !documentRequestLimit.value) {
    showNotice(t('请先完成当前编辑，再切换译文语言。'),{transient:true});
    syncPdfDocumentTranslationUi();
    return;
  }
  const change = {}, revision = pdfDocumentTranslationRevision;
  pendingPdfLanguageChange = change;
  documentTranslationTargetLanguage.disabled = true;
  try {
    const snapshot = await readPdfTranslationLanguage({...initial.descriptor, targetLanguage:requested});
    if (pendingPdfLanguageChange !== change || revision !== pdfDocumentTranslationRevision ||
        documentTranslationPanel.hidden || pdfLanguageChangeBlocked() || hasPdfLanguageEdit() ||
        !samePdfDocumentTranslationSessionContext(initial,currentPdfDocumentTranslationSessionContext())) return;
    pdfTranslationReadingAnchor = currentPdfTranslationReadingAnchor();
    pdfTargetOverride = requested;
    pdfDocumentTranslationSettings = {...pdfDocumentTranslationSettings,targetLanguage:requested};
    pdfConfirmedTerms = [];
    resetPdfTermPreview();
    pdfCorrectionFollowup.hidden = true;
    resetPdfDocumentTranslation(false,true);
    await preparePdfDocumentTranslation(snapshot);
  } catch {
    if (pendingPdfLanguageChange === change) {
      showNotice(t('暂时无法读取该语言的译文，请稍后重试。'),{tone:'error'});
    }
  } finally {
    if (pendingPdfLanguageChange === change) {
      pendingPdfLanguageChange = undefined;
      syncPdfDocumentTranslationUi();
    }
  }
});

documentTranslationRange.addEventListener('change', () => {
  pdfDocumentTranslationRangeError = undefined;
  if (documentTranslationRange.value === 'all') {
    updatePdfDocumentTranslationRange('all', []);
    return;
  }
  if (documentTranslationRange.value === 'current') {
    const pageNumber = visiblePageAnchor().pageNumber;
    updatePdfDocumentTranslationRange('current', [pageNumber], String(pageNumber));
    return;
  }
  documentTranslationCustomRange.hidden = false;
  const parsed = parsePdfDocumentPageRange(
    documentTranslationCustomPages.value,
    pdfDocument?.numPages ?? 0,
  );
  if (parsed.ok) {
    updatePdfDocumentTranslationRange('custom', parsed.pages, parsed.summary);
  } else {
    pdfDocumentTranslationRangeError = parsed.message;
    syncPdfDocumentTranslationUi();
  }
  if (!documentTranslationCustomRange.hidden) {
    documentTranslationCustomPages.focus();
    documentTranslationCustomPages.select();
  }
});
documentTranslationCustomRange.addEventListener('submit', (event) => {
  event.preventDefault();
  const parsed = parsePdfDocumentPageRange(
    documentTranslationCustomPages.value,
    pdfDocument?.numPages ?? 0,
  );
  if (!parsed.ok) {
    pdfDocumentTranslationRangeError = parsed.message;
    syncPdfDocumentTranslationUi();
    documentTranslationCustomPages.focus();
    return;
  }
  pdfDocumentTranslationRangeError = undefined;
  updatePdfDocumentTranslationRange('custom', parsed.pages, parsed.summary);
});
documentTranslationSkipReferences.addEventListener('change', () => {
  const previous = pdfDocumentTranslationSkipReferencesEnabled;
  pdfDocumentTranslationSkipReferencesEnabled = documentTranslationSkipReferences.checked;
  if (applyPdfDocumentTranslationScope()) return;
  pdfDocumentTranslationSkipReferencesEnabled = previous;
  documentTranslationSkipReferences.checked = previous;
  syncPdfDocumentTranslationUi();
});
documentTranslationSkipAppendix.addEventListener('change', () => {
  const previous = pdfDocumentTranslationSkipAppendixEnabled;
  pdfDocumentTranslationSkipAppendixEnabled = documentTranslationSkipAppendix.checked;
  if (applyPdfDocumentTranslationScope()) return;
  pdfDocumentTranslationSkipAppendixEnabled = previous;
  documentTranslationSkipAppendix.checked = previous;
  syncPdfDocumentTranslationUi();
});

let pdfMarkerSnapshot:{identity:string;markers:Awaited<ReturnType<typeof getPdfTranslationMarkerState>>['markers']}|undefined;
const pdfReadingHints=bindReadingHints({host:document.body,target:()=>readingHintTarget,resumePage:()=>readingHintResumePage,locate:locatePdfSummarySource});
async function refreshPdfReadingHints():Promise<void>{
  const fingerprint=currentPdfContentFingerprint;if(!fingerprint)return;
  const documentId=await pdfReadingStateId(`pdf-content:${fingerprint}`);
  if(currentPdfContentFingerprint!==fingerprint)return;readingHintTarget={kind:'pdf',documentId};await pdfReadingHints.refresh();
}
const readingAnnotations=bindPdfReadingAnnotations({
  rotation:()=>viewRotation,
  viewer,
  modeHost:document.querySelector<HTMLElement>('.document-actions')!,
  currentDocument:()=>pdfDocument&&currentPdfContentFingerprint?{identity:`pdf-content:${currentPdfContentFingerprint}`,title:documentName.textContent?.trim()||'PDF',url:currentSourceUrl,citation:currentPdfCitation}:undefined,
  navigate:navigateToPdfReadingSource,
  notice:(text,transient)=>showNotice(text,{...(transient?{transient:true}:{})}),
  onNewProjectNote:async(kind,documentId,noteId)=>{const projectId=new URL(location.href).searchParams.get('project');return projectId?addDocumentToProject(JSON.stringify([kind,documentId,noteId]),projectId):undefined},
  onModeChange:async enabled=>{
    (await selectionTranslator).setReadingAnnotationMode(enabled);
  },
});
getPdfAnnotatedPages = () => readingAnnotations.getAnnotatedPages();
const originalCopy=bindPdfOriginalCopy({current:()=>pdfDocument&&currentPdfBackgroundData&&currentPdfContentFingerprint?{data:currentPdfBackgroundData,name:documentName.textContent?.trim()||'PDF',fingerprint:currentPdfContentFingerprint}:undefined,open:openLocalFile,notice:text=>showNotice(text,{transient:true})});
const recentReading=bindPdfRecentReading({empty:emptyState,notice:text=>showNotice(text),openCopy:originalCopy.open});
const excerptOpenOperation=openOperationId;
const excerptSource=bindPdfExcerptSource({
  empty:emptyState,viewer,
  openCopy:originalCopy.open,canAutoOpen:()=>openOperationId===excerptOpenOperation,
  current:()=>pdfDocument&&currentPdfContentFingerprint?{fingerprint:currentPdfContentFingerprint,identity:currentReadingIdentity,rotation:viewRotation}:undefined,
  navigate:navigateToPdfReadingSource,
  notice:text=>showNotice(text),
});
element<HTMLButtonElement>('pdf-open-annotations').addEventListener('click',()=>{
  element<HTMLDetailsElement>('pdf-reader-menu').open=false;readingAnnotations.open();
});
const selectionTranslator = startSelectionTranslator(
  { onInvalidated: (callback) => invalidationCallbacks.push(callback) },
  'pdf',
  {
    pageUrl: () => currentSourceUrl,
    citationMetadata: () => currentPdfCitation,
    sourceLabel: () => currentSourceLabel,
    documentId: () => currentReadingIdentity,
    pdfFingerprint: () => currentPdfContentFingerprint,
    glossaryDocumentId:pdfGlossaryDocumentId,
    allowSitePause: false,
    viewportInsets: () => ({ top: toolbar.getBoundingClientRect().bottom }),
    shouldIgnoreSelection: (selection) => Boolean(
      (selection.anchorNode && documentTranslationPanel.contains(selection.anchorNode)) ||
      (selection.focusNode && documentTranslationPanel.contains(selection.focusNode)) ||
      (selection.anchorNode && readingAnnotations.contains(selection.anchorNode)) ||
      (selection.focusNode && readingAnnotations.contains(selection.focusNode)) ||
      (document.activeElement && readingAnnotations.contains(document.activeElement)),
    ),
    onSidebarLayoutChange: applyPdfSidebarLayout,
    onSidebarActiveChange: (active) => {
      continuousSidebarActive = active;
      if (active && !documentTranslationPanel.hidden) {
        closePdfDocumentTranslation({ restoreFocus: false });
      }
    },
    selectionPreview: pdfSelectionPreview,
    onAnnotateSelection:readingAnnotations.annotateSelection,
    onAdjustPdfRegion: restorePdfRegionSelection,
    onNavigateToPdfRegion: navigateToPdfRegion,
    onNavigateToPdfMarker: navigateToPdfMarkerPage,
    resolvePdfRegionRects: pdfMarkerRects,
    captureVisualSelection: capturePdfFormulaSelection,
    pdfMarkerPersistence: {
      isAvailable: () => Boolean(currentReadingIdentity && pdfDocument),
      currentDocumentId: () => currentDocumentSessionId,
      load: async () => {
        const identity = currentReadingIdentity;
        if(!identity)return {enabled:false,markers:[],updatedAt:0};
        const state=await getPdfTranslationMarkerState(identity);
        if(currentReadingIdentity===identity)pdfMarkerSnapshot={identity,markers:state.markers};
        return state;
      },
      setEnabled: async (enabled) => {
        const identity = currentReadingIdentity;
        if (identity) await setPdfTranslationMarkerPersistence(identity, enabled);
      },
      save: async (markers) => {
        const identity = currentReadingIdentity;
        if(!identity)return;
        if(pdfMarkerSnapshot?.identity!==identity)throw new Error('PDF 摘录尚未读取完成，请稍后再试。');
        const oldIds=new Set(pdfMarkerSnapshot.markers.map(marker=>marker.markerId)),newIds=markers.filter(marker=>!oldIds.has(marker.markerId)).map(marker=>marker.markerId),projectId=new URL(location.href).searchParams.get('project');
        const saved=await savePdfTranslationMarkers(identity,markers,pdfMarkerSnapshot.markers);
        if(currentReadingIdentity===identity)pdfMarkerSnapshot={identity,markers:saved.markers};
        if(projectId&&newIds.length)try{const documentId=await pdfReadingStateId(identity);for(const noteId of newIds)await addDocumentToProject(JSON.stringify(['pdf',documentId,noteId]),projectId)}catch{showNotice(t('笔记已保存，但未加入项目；可在文档库重新选择。'),{tone:'warning'})}
      },
      clear: async () => {
        const identity = currentReadingIdentity;
        if (identity){await clearPdfTranslationMarkers(identity);if(currentReadingIdentity===identity)pdfMarkerSnapshot={identity,markers:[]}}
      },
    },
    onPublicSettingsChange: (settings) => {
      const previousSessionContext = pdfDocumentTranslationSessionContext;
      pdfDefaultTargetLanguage = settings.targetLanguage;
      if (previousSessionContext && pdfLanguageChangeBlocked()) {
        pdfTargetOverride ??= previousSessionContext.descriptor.targetLanguage;
      }
      pdfDocumentTranslationSettings = {
        sourceLanguage: settings.sourceLanguage,
        targetLanguage: pdfTargetOverride ?? pdfDefaultTargetLanguage,
        style: settings.style,
        contentMode: settings.contentMode,
        autoRenderLatex: settings.autoRenderLatex,
        activeApiProfileId: settings.activeApiProfileId,
        visionApiProfileId: settings.visionApiProfileId ?? '',
        visionModel: settings.visionModel ?? '',
        apiProfiles: settings.apiProfiles,
        modelPrices: settings.modelPrices ?? [],
        ...(settings.costTextSource ? {costTextSource: settings.costTextSource} : {}),
      };
      if (
        previousSessionContext &&
        !samePdfDocumentTranslationSessionContext(
          previousSessionContext,
          currentPdfDocumentTranslationSessionContext(),
        )
      ) {
        const reopen = !documentTranslationPanel.hidden;
        resetPdfDocumentTranslation(false);
        if (reopen) void preparePdfDocumentTranslation();
      }
      pdfKeyboardShortcutsEnabled = settings.pdfKeyboardShortcutsEnabled;
      pdfRegionShortcutKey = settings.pdfRegionShortcutKey;
      updateRegionAction();
      syncPdfDocumentTranslationUi();
    },
  },
);

const onPdfViewportResize = (): void => {
  scheduleFitWidthRefresh();
  applyPdfSidebarLayout(pdfSidebarLayout);
  updatePdfDocumentTranslationInset();
};
window.addEventListener('resize', onPdfViewportResize, { passive: true });

let readingSourceTabId:number|undefined;
void browser.tabs.getCurrent().then(tab=>{readingSourceTabId=tab?.id});
browser.runtime.onMessage.addListener((value:unknown)=>{
  if(!isRuntimeMessage(value)||value.type!=='REUSE_READING_SOURCE'||value.payload.tabId!==readingSourceTabId)return;
  return (async()=>{
    const target=pdfReadingTarget(value.payload.url,browser.runtime.getURL('/pdf.html'));
    const fingerprint=currentPdfContentFingerprint;
    if(!target||!pdfDocument||!fingerprint)return {ok:true,data:{matched:false}};
    if(target.kind==='excerpt')return {ok:true,data:await excerptSource.tryReuse(target.id)};
    const matched=await recentReading.matches(fingerprint,target.id);
    return {ok:true,data:{matched:matched&&fingerprint===currentPdfContentFingerprint,...(hasReadingDraft()?{draft:true}:{})}};
  })().catch(()=>({ok:true,data:{matched:false}}));
});

browser.runtime.onMessage.addListener((value: unknown): undefined => {
  if (
    !isPdfBackgroundDocumentMessage(value) ||
    value.type !== 'PDF_BACKGROUND_DOCUMENT_TRANSLATION_UPDATED'
  ) return undefined;
  queuePdfDocumentBackgroundSnapshot(value.payload);
  return undefined;
});

const syncBackgroundTranslationWhenForegrounded = (): void => {
  if (document.visibilityState === 'visible') void syncPdfDocumentBackgroundTranslation();
};
document.addEventListener('visibilitychange', syncBackgroundTranslationWhenForegrounded);
document.addEventListener('resume', syncBackgroundTranslationWhenForegrounded);
window.addEventListener('focus', syncBackgroundTranslationWhenForegrounded);

window.addEventListener('beforeunload', () => {
  hideDropOverlay();
  pdfSearchController.stopIndexing();
  if (fitWidthTimer) clearTimeout(fitWidthTimer);
  if (textSelectionSnapFrame !== undefined) cancelAnimationFrame(textSelectionSnapFrame);
  void persistReadingState();
  window.removeEventListener('resize', onPdfViewportResize);
  window.removeEventListener('focus', syncBackgroundTranslationWhenForegrounded);
  document.removeEventListener('visibilitychange', syncBackgroundTranslationWhenForegrounded);
  document.removeEventListener('resume', syncBackgroundTranslationWhenForegrounded);
  document.removeEventListener('pointerdown', beginSmartTextSelection, true);
  document.removeEventListener('pointerup', finishSmartTextSelection, true);
  document.removeEventListener('pointercancel', cancelSmartTextSelection, true);
  openAbortController?.abort();
  resetPdfDocumentTranslation(true);
  currentPdfBackgroundData = undefined;
  if (openLoadingTask) void openLoadingTask.destroy().catch(() => undefined);
  clearDocument();
  translatedCitations.dispose();
  pdfLinkPeek.dispose();
  void pdfDocument?.destroy();
  for (const callback of invalidationCallbacks) callback();
});

const questionPages = new Map<number, Promise<ReadingExcerpt[]>>();
function questionPage(pdf:PDFDocumentProxy,n:number) {
  let reading=questionPages.get(n);
  if (!reading) {
    const prepared=pdfDocumentTranslationPageInputs.find(page=>page.pageNumber===n);
    reading=(prepared?Promise.resolve(prepared):readLayoutPage(pdf,n,false)).then(readingPage);
    questionPages.set(n,reading);
    const clear=()=>{if (questionPages.get(n)===reading) questionPages.delete(n);};
    void reading.then(rows=>{if (!rows.length) clear();},clear);
  }
  return reading;
}
function questionReference(hit:ReadingExcerpt):ChatReference {
  const anchor=hit.region?.emphasis??hit.region?.sourceAnchor;
  return {page:hit.page,...(anchor?{anchor}:{}),
    label:hit.equation?msg`第 ${hit.page} 页 · 式（${hit.equation.number}）`:msg`第 ${hit.page} 页 · 第 ${hit.paragraph} 段`};
}
function selectedChatEvidence():PinnedEvidence|undefined {
  if (!pdfDocument) return;
  const selection=window.getSelection();
  // In Chromium a PDF selection can leave the chat textarea focused. Use
  // only the verified PDF DOM range, never the focused control's value.
  if (!selection || !readingSelectionText(selection,[viewer,documentTranslationPages],null)) return;
  const range=selection.getRangeAt(0);
  const text=range.toString().trim();
  if (!text || text.length>8000) return;
  const start=range.startContainer instanceof Element?range.startContainer:range.startContainer.parentElement;
  const pageEl=start?.closest<HTMLElement>('.pdf-page[data-page-number]');
  let ref:ChatReference;
  if (pageEl && pageEl.contains(range.endContainer)) {
    const box=pageEl.getBoundingClientRect(),rect=range.getBoundingClientRect();
    if (!box.width || !box.height || !rect.width || !rect.height) return;
    const page=Number(pageEl.dataset.pageNumber);
    const anchor=rotatePdfViewRect({leftRatio:(rect.left-box.left)/box.width,topRatio:(rect.top-box.top)/box.height,
      widthRatio:rect.width/box.width,heightRatio:rect.height/box.height},-viewRotation);
    ref={page,anchor,label:msg`第 ${page} 页 · 选中文字`};
  } else {
    const el=start?.closest<HTMLElement>('[data-translation-block]');
    if (!el || !el.contains(range.endContainer)) return;
    const block=pdfDocumentTranslationBlocksState.find(b=>b.id===el.dataset.translationBlock);
    if (!block || block.status!=='done' || block.formulaReviewDraft || block.formulaReviewMessage || block.visualFallbackMessage) return;
    const loc=pdfDocumentTranslationSourceLocations(block)[0];
    const page=loc?.pageNumber??block.pageNumber;
    ref={page,label:msg`第 ${page} 页 · 选中译文`,...(loc?{anchor:{topRatio:loc.topRatio,leftRatio:loc.leftRatio,
      widthRatio:loc.widthRatio,heightRatio:loc.heightRatio}}:{})};
  }
  return {input:{title:'',sources:[{originalText:text,label:ref.label}],terms:[],targetLanguage:termTargetLanguage()},refs:[[ref]]};
}
const readerChat = bindPdfReaderChat({
  documentId: () => currentDocumentSessionId,
  fingerprint:()=>currentPdfContentFingerprint,
  count:()=>pdfDocument?.numPages??0,
  chapters:()=>chatChapters(pdfOutlineEntries,pdfDocument?.numPages??0),
  selection:selectedChatEvidence,
  async excerpts(n) {
    const pdf=pdfDocument;
    if (!pdf || n<1 || n>pdf.numPages) return [];
    const rows=await questionPage(pdf,n);
    if (pdf!==pdfDocument) return [];
    return rows.map(hit=>{
      const ref=questionReference(hit);
      const start=hit.equation?Math.max(0,hit.text.indexOf(hit.equation.hint)-900):0;
      const originalText=(start?'…':'')+hit.text.slice(start,start+2800)+(hit.text.length>start+2800?'…':'');
      return {input:{title:'',sources:[{originalText,label:ref.label}],terms:[],targetLanguage:termTargetLanguage()},refs:[[ref]]};
    });
  },
  locate({page,anchor,label}) {
    const pdf=pdfDocument,epoch=documentEpoch;
    if (!pdf || page<1 || page>pdf.numPages) {showNotice(t('请先打开原 PDF。'));return;}
    const valid=()=>pdf===pdfDocument && epoch===documentEpoch;
    if (!documentTranslationPanel.hidden) showSourceForTranslation(undefined,true);
    const destination={pageNumber:page,ratio:anchor?.topRatio??0,destinationLabel:label};
    if (!anchor) {jumpToPdfLinkDestination(destination);return;}
    pushPdfLinkHistory(visiblePageAnchor());
    void navigateToPdfRegions([{...anchor,documentId:currentDocumentSessionId,pageNumber:page}],valid)
      .then(ok=>{if(ok && valid())updatePageControl(destination);})
      .catch(()=>{if(valid()) showNotice(t('暂时无法定位原页，可返回解释。'));});
  },
  page: () => !documentTranslationPanel.hidden && pdfDocumentTranslationViewMode === 'reading'
    ? pdfDocumentTranslationDisplayedPage || 1 : visiblePageAnchor(false).pageNumber,
  async saveNote({ question, text, page }) {
    if (!currentReadingIdentity || !pdfDocument) return false;
    const total = pdfDocument.numPages;
    const pageNumber = Math.min(Math.max(1, Math.round(page ?? visiblePageAnchor(false).pageNumber)), total);
    const existing = currentPdfBookmark(pageNumber);
    const snippet = text.replace(/\s+/gu, ' ').trim();
    const qLabel = question.replace(/\s+/gu, ' ').trim().slice(0, MAX_PDF_BOOKMARK_LABEL_LENGTH);
    const now = Date.now();
    if (existing) {
      const mergedNote = existing.note ? `${existing.note}\n${snippet}` : snippet;
      const updated = normalizePdfReadingBookmark({
        ...existing,
        note: mergedNote.slice(0, MAX_PDF_BOOKMARK_NOTE_LENGTH),
        updatedAt: now,
      });
      if (!updated) return false;
      pdfReadingBookmarks = pdfReadingBookmarks.map((b) => (b.id === existing.id ? updated : b));
    } else {
      if (pdfReadingBookmarks.length >= MAX_PDF_BOOKMARKS_PER_DOCUMENT) return false;
      const created = normalizePdfReadingBookmark({
        id: crypto.randomUUID(),
        pageNumber,
        label: qLabel || msg`第 ${pageNumber} 页`,
        note: snippet.slice(0, MAX_PDF_BOOKMARK_NOTE_LENGTH),
        createdAt: now,
        updatedAt: now,
      });
      if (!created) return false;
      pdfReadingBookmarks = [...pdfReadingBookmarks, created]
        .sort((left, right) => left.pageNumber - right.pageNumber);
    }
    renderPdfBookmarks();
    persistPdfBookmarks();
    return true;
  },
  layout: () => { updatePdfDocumentTranslationInset(); scheduleFitWidthRefresh(); },
  async prepare({first,last,bounded},question,history,signal) {
    const pdf = pdfDocument, epoch = documentEpoch;
    if (!pdf) throw new Error(t('请先打开原 PDF。'));
    const valid = () => epoch === documentEpoch && pdf === pdfDocument;
    const excerpts: ReadingExcerpt[] = [];
    let skipped = 0;
    for (let n=first;n<=last;n++) {
      signal.throwIfAborted();
      if (!valid()) throw new Error(t('内容已变化，请重新打开对话。'));
      const cached=questionPages.has(n);
      const rows=await questionPage(pdf,n).catch(()=>[]);
      signal.throwIfAborted();
      if (!valid()) throw new Error(t('内容已变化，请重新打开对话。'));
      if (rows.length) excerpts.push(...rows);
      else skipped++;
      if (!cached && n%12===0) await new Promise<void>(resolve=>setTimeout(resolve,0));
    }
    if (!excerpts.length) throw new Error(t('没有可检索的文字。扫描页请先进行文字识别。'));
    // Unverified drafts are never evidence. Only locally bound rows may add TeX.
    const byText = new Map<string,string>(), byRow = new Map<string,string>();
    for (const block of pdfDocumentTranslationBlocksState) {
      if (block.pageNumber<first || block.pageNumber>last) continue;
      if (block.status !== 'done' || block.formulaReviewMessage || block.visualFallbackMessage || block.formulaReviewDraft) continue;
      if (block.translatedText) byText.set(block.pageNumber+'|'+block.text,block.translatedText);
      const doc = block.formulaDocument;
      if (doc && !formulaDocumentIssues(doc).length) for (const row of doc.formulas) {
        if (row.display && row.sourceEquationId && row.equationNumber && !row.review)
          byRow.set(row.sourceEquationId+'|'+row.equationNumber,row.latex);
      }
    }
    const result = searchReading(excerpts,question,history, item=>{
      const data: ReadingSupplement = {};
      const translation = byText.get(item.page+'|'+item.text);
      const latex = item.equation && byRow.get(item.equation.id+'|'+item.equation.number);
      if (translation) data.translation = translation;
      if (latex) data.latex = latex;
      return data;
    },bounded);
    if (result.unresolved.length) throw new Error(msg`无法唯一定位公式 ${result.unresolved.join('、')}，请检查编号或切换提问范围。`);
    if (result.noMatch) throw new Error(t('没有匹配的段落。请试试原文关键词、页码或公式编号。'));
    if (!result.hits.length) throw new Error(t('当前范围没有对应的页面，请调整提问范围。'));
    const refs=result.hits.map(hit=>[questionReference(hit)]);
    const sources=result.hits.map((hit,i)=>({originalText:hit.original,label:refs[i]![0]!.label}));
    return {
      refs,
      input:{title:'',sources,terms:[],targetLanguage:termTargetLanguage()},
      note: [
        result.sampled?t('已从选定页码抽取代表段落，请核对发送内容。'):'',
        skipped ? msg`${skipped} 页没有可用文字，已跳过。` : '',
        result.hits.some(hit=>hit.equation) ? t('提取的公式可能缺少符号，请对照原页。') : '',
      ].filter(Boolean).join(' '),
    };
  },
});
setDocumentControls(false);
syncPdfDocumentTranslationUi();
bindPdfResearchReferences(documentTranslationPages,element<HTMLButtonElement>('pdf-research-return'),{
  preview:async(target,host,signal)=>{
    const pdf=pdfDocument,epoch=documentEpoch,block=pdfDocumentTranslationBlocksState.find(item=>item.id===target.blockId);
    if(!pdf){const message=document.createElement('p');message.textContent=t('未加载原 PDF，可跳转到已保存译文；原始图表需选择原文件后查看。');host.append(message);return}
    const page=await pdf.getPage(target.pageNumber);signal.throwIfAborted();if(pdfDocument!==pdf||documentEpoch!==epoch)return;
    const base=page.getViewport({scale:1,rotation:(page.rotate+viewRotation)%360}),scale=Math.min(1,620/base.width,Math.sqrt(2_000_000/(base.width*base.height)));
    const viewport=page.getViewport({scale,rotation:base.rotation}),canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);canvas.style.maxWidth='100%';canvas.ariaLabel=t('原 PDF 页面预览');
    const context=canvas.getContext('2d');if(!context)throw new Error('无法创建来源预览。');host.append(canvas);
    const render=page.render({canvas,canvasContext:context,viewport}),cancel=()=>render.cancel();signal.addEventListener('abort',cancel,{once:true});
    try{await render.promise;signal.throwIfAborted();if(documentEpoch!==epoch){canvas.remove();return}if(block?.sourceAnchor){const rect=rotatePdfViewRect(block.sourceAnchor,viewRotation);host.scrollTop=Math.max(0,rect.topRatio*canvas.height-16)}}finally{signal.removeEventListener('abort',cancel)}
  },
  documentKey:()=>currentReadingIdentity??currentDocumentSessionId,
  blocks:()=>pdfDocumentTranslationBlocksState.map(block=>({...block,headingLevel:pdfDisplayHeadingLevel(block)})),
  capture:()=>({mode:pdfDocumentTranslationViewMode,scrollTop:documentTranslationPages.scrollTop,source:visiblePageAnchor()}),
  restore:state=>{setPdfDocumentTranslationViewMode(state.mode);documentTranslationPages.scrollTop=state.scrollTop;if(state.mode==='compare')scrollToPageAnchor(state.source);scheduleReadingStateSave()},
  navigate:target=>{
    const block=pdfDocumentTranslationBlocksState.find(block=>block.id===target.blockId);
    if(!block)return;
    if(block.status!=='done'){activatePdfDocumentTranslationSource(block);return}
    setPdfDocumentTranslationViewMode('reading');
    const host=documentTranslationPages.querySelector<HTMLElement>(`[data-translation-block="${block.id}"]`);
    const destination=target.equationId?host?.querySelector<HTMLElement>(`[data-source-equation-id="${target.equationId}"]`)??host:host;
    if(!destination)return;
    documentTranslationPages.scrollTop+=destination.getBoundingClientRect().top-documentTranslationPages.getBoundingClientRect().top-16;
    destination.classList.add('pdf-research-destination');setTimeout(()=>destination.classList.remove('pdf-research-destination'),1800);
    if(!destination.hasAttribute('tabindex'))destination.tabIndex=-1;destination.focus({preventScroll:true});syncPdfDocumentTranslationCurrentPage(block.pageNumber);scheduleReadingStateSave();
  },
});
if(libraryRestoreId){
  emptyState.querySelector('h1')!.textContent=t('选择原 PDF 恢复阅读');
  const context=element<HTMLElement>('pdf-open-context');
  context.textContent=t('在本机核验文件后恢复保留译文，不发送新的翻译请求。');context.hidden=false;
}
const initialSource = parsePdfSourceUrl(
  new URLSearchParams(location.search).get('url') ?? undefined,
);
const initialPage = pdfInitialPage(location.href) ?? pdfInitialPage(initialSource?.href);
if (initialSource) void openPdfSource(initialSource, initialPage);
const initialLibraryId=new URL(location.href).searchParams.get('library');
if(initialLibraryId)void openCachedLibraryReading(initialLibraryId);
void excerptSource.prepare();
void recentReading.prepare();
const startupSearchParams = new URLSearchParams(location.search);
const isPlainEmptyLaunchpad =
  !libraryRestoreId &&
  !initialSource &&
  !initialLibraryId &&
  !startupSearchParams.has('recent') &&
  !startupSearchParams.has('excerpt');
if (isPlainEmptyLaunchpad) {
  initPdfEmptyLaunchpad({
    emptyState,
    openPdfSource,
    openOriginalCopy: (id) => originalCopy.open(id),
    showNotice,
  });
}
// The user may have selected a file while UI language initialization was waiting.
// Start it only after the reader and its annotation controls are fully bound.
chooseFile.disabled=emptyOpen.disabled=false;
if(fileInput.files?.length)openSelectedLocalPdf();

const pdfShortcutsHelp = {
  open() {
    if (loadedShortcutsHelp) { loadedShortcutsHelp.open(); return; }
    void import('./pdf-shortcuts-help').then(({ bindPdfShortcutsHelp }) => {
      loadedShortcutsHelp ??= bindPdfShortcutsHelp();
      loadedShortcutsHelp.open();
    });
  },
};
document.addEventListener('keydown', (event) => {
  if (event.key !== '?' || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
  const target = event.target as HTMLElement | null;
  if (target && (target.matches('input, textarea, select') || target.isContentEditable)) return;
  if (loadedShortcutsHelp) return;
  event.preventDefault();
  pdfShortcutsHelp.open();
});
let switchablePdfProfiles: SwitchableProfileSummary[] = [];
const refreshSwitchablePdfProfiles = () => {
  void getSettings().then((s) => {
    switchablePdfProfiles = summarizeSwitchableProfiles(s);
  }).catch(() => undefined);
};
refreshSwitchablePdfProfiles();
browser.storage.onChanged.addListener((_, area) => {
  if (area === 'local') refreshSwitchablePdfProfiles();
});
document.getElementById('pdf-launchpad-shortcuts-hint')?.addEventListener('click', () => pdfShortcutsHelp.open());
const pdfCommandPalette = createCommandPalette({
  followPageTheme: false,
  contextLabel: 'Pi PDF',
  placeholder: t('搜索 PDF 阅读命令、导出、搜索或切换色板…'),
  getItems: (): CommandPaletteItem[] => {
    const items: CommandPaletteItem[] = [];
    if (pdfDocument) {
      items.push(
        {
          id: 'pdf-translate-doc',
          label: documentTranslationPanel.hidden ? t('开启全文双语翻译') : t('收起全文翻译面板'),
          group: t('快捷操作'),
          icon: 'translate',
          keywords: ['translate', 'document', 'bilingual', '全文', '翻译'],
          run: () => translateDocument.click(),
        },
        {
          id: 'pdf-region',
          label: t('框选公式 / 图表翻译'),
          group: t('快捷操作'),
          icon: 'region',
          keywords: ['region', 'formula', 'ocr', 'box', '框选', '公式', '图表'],
          run: () => regionTranslate.click(),
        },
        {
          id: 'pdf-ask-ai',
          label: t('向 AI 提问本页 / 全文'),
          group: t('快捷操作'),
          icon: 'chat',
          keywords: ['ask', 'chat', 'ai', 'question', '提问', '问答'],
          run: () => element<HTMLButtonElement>('pdf-ask').click(),
        },
        {
          id: 'pdf-search-cmd',
          label: t('搜索 PDF（原文 / 译文）'),
          group: t('快捷操作'),
          icon: 'search',
          keywords: ['search', 'find', '搜索'],
          badge: 'Ctrl+F',
          run: () => openSearch.click(),
        },
        {
          id: 'pdf-pin-portal-cmd',
          label: t('钉住当前页到画中画（Portal）'),
          group: t('快捷操作'),
          icon: 'view',
          hint: t('悬浮在角落随翻页持续对照图表或公式'),
          keywords: ['portal', 'pin', 'pip', 'figure', 'equation', '钉住', '画中画', '对照'],
          run: () => pinCurrentPdfPageToPortal(),
        },
        ...(pdfPortal.count() > 0 ? [{
          id: 'pdf-clear-portals-cmd',
          label: t('关闭所有画中画钉图'),
          group: t('快捷操作'),
          icon: 'view' as const,
          keywords: ['portal', 'clear', 'close', '画中画', '关闭'],
          run: () => pdfPortal.clearAll(),
        }] : []),
        {
          id: 'pdf-outline-cmd',
          label: t('打开文档导航'),
          group: t('快捷操作'),
          icon: 'outline',
          hint: t('目录、缩略图与阅读书签'),
          keywords: ['outline', 'toc', 'bookmarks', '目录', '书签'],
          run: () => openOutline.click(),
        },
      );
      if (documentTranslationExportOpen && !documentTranslationExportOpen.hidden) {
        items.push({
          id: 'pdf-export-cmd',
          label: t('复制与导出译文…'),
          group: t('译文与校订'),
          icon: 'export',
          hint: t('Markdown、图文双语、HTML、原页对照 PDF'),
          keywords: ['export', 'download', 'markdown', 'html', 'copy', '导出', '下载'],
          run: () => pdfExportModal.open(),
        });
      }
      if (!documentTranslationPanel.hidden) {
        items.push(
          {
            id: 'pdf-view-compare',
            label: t('原页与译文对照'),
            group: t('译文与校订'),
            icon: 'view',
            keywords: ['compare', 'side', '视图', '对照'],
            badge: pdfDocumentTranslationViewMode === 'compare' ? t('当前') : undefined,
            run: () => setPdfDocumentTranslationViewMode('compare'),
          },
          {
            id: 'pdf-view-reading',
            label: t('沉浸纯译文阅读'),
            group: t('译文与校订'),
            icon: 'view',
            keywords: ['reading', 'full', '视图', '阅读'],
            badge: pdfDocumentTranslationViewMode === 'reading' ? t('当前') : undefined,
            run: () => setPdfDocumentTranslationViewMode('reading'),
          },
          {
            id: 'pdf-sync-scroll-cmd',
            label: pdfSyncScroll.isEnabled() ? t('关闭对照同步滚动') : t('开启对照同步滚动'),
            group: t('译文与校订'),
            icon: 'sync',
            keywords: ['sync', 'scroll', '同步', '滚动'],
            run: () => pdfSyncScroll.toggle(),
          },
          {
            id: 'pdf-focus-reading-cmd',
            label: pdfReaderStore.getCanonical().focusReading ? t('关闭聚光灯专注阅读') : t('开启聚光灯专注阅读'),
            group: t('译文与校订'),
            icon: 'view',
            badge: 'F',
            keywords: ['focus', 'spotlight', 'dim', 'readwise', '专注', '聚光灯', '护眼'],
            run: () => togglePdfFocusReading(),
          },
          {
            id: 'pdf-font-larger-cmd',
            label: t('放大译文字号 (A+)'),
            group: t('译文与校订'),
            icon: 'view',
            keywords: ['font', 'size', 'larger', 'bigger', '字号', '放大'],
            run: () => adjustPdfTranslationFontScale(0.1),
          },
          {
            id: 'pdf-font-smaller-cmd',
            label: t('缩小译文字号 (A−)'),
            group: t('译文与校订'),
            icon: 'view',
            keywords: ['font', 'size', 'smaller', '字号', '缩小'],
            run: () => adjustPdfTranslationFontScale(-0.1),
          },
        );
      }
      const termsBtn = element<HTMLButtonElement>('pdf-document-terms');
      if (!termsBtn.hidden) {
        items.push({
          id: 'pdf-terms-cmd',
          label: t('检查本文术语一致性'),
          group: t('译文与校订'),
          icon: 'terms',
          keywords: ['terms', 'glossary', '术语'],
          run: () => termsBtn.click(),
        });
      }
    }
    items.push(
      {
        id: 'pdf-open-local',
        label: t('选择本地 PDF 文件'),
        group: t('文档与设置'),
        icon: 'file',
        keywords: ['open', 'file', 'local', '打开', '文件'],
        run: () => chooseFile.click(),
      },
      {
        id: 'pdf-night-filter',
        label: t('切换页面夜间护眼滤镜'),
        group: t('文档与设置'),
        icon: 'theme',
        keywords: ['night', 'dark', 'eye', '夜间', '护眼'],
        run: () => element<HTMLButtonElement>('pdf-night-page-filter').click(),
      },
      {
        id: 'pdf-shortcuts-cmd',
        label: t('查看快捷键速查表'),
        group: t('文档与设置'),
        icon: 'settings',
        badge: '?',
        keywords: ['shortcuts', 'keys', 'hotkey', 'help', '快捷键', '帮助'],
        run: () => pdfShortcutsHelp.open(),
      },
      {
        id: 'pdf-settings-cmd',
        label: t('打开完整设置'),
        group: t('文档与设置'),
        icon: 'settings',
        keywords: ['settings', 'options', '设置'],
        run: () => openSettings.click(),
      },
      ...createProfileSwitchCommands('pdf', switchablePdfProfiles, (profileId) => {
        void activateApiProfile(profileId).then((updated) => {
          switchablePdfProfiles = summarizeSwitchableProfiles(updated);
          const active = switchablePdfProfiles.find((p) => p.active);
          if (active) showNotice(msg`已切换模型配置：${active.name}`, { transient: true });
        }).catch(() => undefined);
      }),
      ...createPaletteCommands('pdf', (palette) => browser.storage.local.set({ piPalettePreference: palette })),
      ...createThemeCommands('pdf', (theme) => browser.storage.local.set({ piThemePreference: theme })),
    );
    return items;
  },
});
document.getElementById('pdf-launchpad-palette-hint')?.addEventListener('click', () => pdfCommandPalette.open());
bindPdfKeyboardController({
  hasDocument: () => Boolean(pdfDocument),
  canSearch: () => !openSearch.disabled,
  isTranslationPanelVisible: () => !documentTranslationPanel.hidden,
  onHistoryBack: () => {
    const prev = readingNavStack.back(visiblePageAnchor(false));
    if (!prev) {
      showNotice(t('已在阅读历史起点'), { transient: true });
      return false;
    }
    jumpToPdfLinkDestination({ ...prev, destinationLabel: msg`第 ${prev.pageNumber} 页` }, false, false);
    return true;
  },
  onHistoryForward: () => {
    const next = readingNavStack.forward(visiblePageAnchor(false));
    if (!next) {
      showNotice(t('已在阅读历史终点'), { transient: true });
      return false;
    }
    jumpToPdfLinkDestination({ ...next, destinationLabel: msg`第 ${next.pageNumber} 页` }, false, false);
    return true;
  },
  onOpenSearch: () => openSearch.click(),
  onToggleViewMode: () => {
    const nextMode = pdfDocumentTranslationViewMode === 'compare' ? 'reading' : 'compare';
    setPdfDocumentTranslationViewMode(nextMode);
    showNotice(
      nextMode === 'reading' ? t('已切换为沉浸纯译文（按 V 返回对照）') : t('已切换为原页与译文对照'),
      { transient: true },
    );
  },
  onToggleFocusReading: () => {
    const nextEnabled = !pdfReaderStore.getState().canonical.focusReading;
    togglePdfFocusReading();
    showNotice(
      nextEnabled ? t('聚光灯专注模式已开启 · 按 F 关闭') : t('已关闭聚光灯专注模式'),
      { transient: true },
    );
  },
});

}

void startUi();
