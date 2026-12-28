import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { msg, t } from '../../core/i18n/ui-language';
import {
  readingSelectionText,
  selectedReadingQuery,
} from '../../core/content/reading-navigation';
import type { CoordinateOcrPage } from '../../core/pdf/ocr-text-layer';
import type { PdfViewRotation } from '../../core/pdf/reader-view';
import {
  buildPdfSearchPageIndex,
  buildPdfSearchSnippet,
  findPdfSearchMatches,
  normalizePdfSearchText,
  type PdfSearchMatch,
  type PdfSearchPageIndex,
  type PdfSearchTextItem,
} from '../../core/pdf/search';
import type { ConfirmedPdfTerm } from '../../core/pdf/term-consistency';
import { formulaDocumentText, type FormulaDocument } from '../../core/translation/formula-document';
import { searchWithConfirmedTerms } from '../../core/translation/search-assistance';
import { keyEventDialog } from '../../ui/dialog-navigation';
import { appendSearchAssistance } from '../../ui/search-assistance';
import {
  rangeForSearchPart,
  renderedSearchSpans,
  searchTextItemsForPdfPage,
  searchTextItemsForTemporaryOcrPage,
} from './pdf-search-dom';

const PDF_SEARCH_RESULT_LIMIT = 5_000;
const PDF_SEARCH_PREVIEW_LIMIT = 80;
const PDF_SEARCH_HIGHLIGHT_NAME = 'pi-pdf-search-match';
const PDF_SEARCH_CURRENT_HIGHLIGHT_NAME = 'pi-pdf-search-current';

export interface PdfSearchPageAnchor {
  pageNumber: number;
  ratio: number;
}

export type ReaderSearchMatch = PdfSearchMatch & {
  translationBlockId?: string;
  matchedQuery?: string;
};

export function searchMatchIdentity(match: ReaderSearchMatch | undefined): string | undefined {
  return match
    ? `${match.translationBlockId ?? 'source'}:${match.pageNumber}:${match.start}:${match.end}`
    : undefined;
}

export function computeVisibleSearchWindow(
  totalMatches: number,
  currentIndex: number,
  limit = PDF_SEARCH_PREVIEW_LIMIT,
): { start: number; end: number } {
  if (totalMatches <= limit) {
    return { start: 0, end: totalMatches };
  }
  const halfWindow = Math.floor(limit / 2);
  const start = Math.min(totalMatches - limit, Math.max(0, currentIndex - halfWindow));
  return { start, end: start + limit };
}

export function defaultSearchScopeForView(view: 'source' | 'compare' | 'reading'): string {
  return view === 'reading' ? 'translation' : view === 'compare' ? 'all' : 'source';
}

export interface PdfSearchTranslationBlock {
  id: string;
  pageNumber: number;
  included: boolean;
  status: string;
  translatedText?: string;
  formulaDocument?: FormulaDocument;
}

export interface PdfSearchControllerElements {
  openSearch: HTMLButtonElement;
  searchPanel: HTMLElement;
  searchQuery: HTMLInputElement;
  searchScope: HTMLSelectElement;
  searchStatus: HTMLOutputElement;
  searchPrevious: HTMLButtonElement;
  searchNext: HTMLButtonElement;
  searchResultsToggle: HTMLButtonElement;
  searchResults: HTMLElement;
  searchClose: HTMLButtonElement;
  viewer: HTMLElement;
  documentTranslationPanel: HTMLElement;
  documentTranslationPages: HTMLElement;
  outlinePanel: HTMLElement;
  openOutline: HTMLButtonElement;
  stage: HTMLElement;
}

export interface PdfSearchControllerDeps {
  elements: PdfSearchControllerElements;
  getPdfDocument: () => PDFDocumentProxy | undefined;
  hasCachedReadingContext: () => boolean;
  getDocumentEpoch: () => number;
  getViewRotation: () => PdfViewRotation;
  getTemporaryOcrPage: (pageNumber: number) => CoordinateOcrPage | undefined;
  getConfirmedTerms: () => ConfirmedPdfTerm[];
  getTranslationBlocks: () => ReadonlyArray<PdfSearchTranslationBlock>;
  getTranslationViewMode: () => 'compare' | 'reading';
  setTranslationViewMode: (mode: 'compare' | 'reading') => void;
  updateDocumentTranslationInset: () => void;
  syncDocumentTranslationCurrentPage: () => void;
  closeOutline: (restoreFocus?: boolean) => void;
  placeLinkReturn: () => void;
  visiblePageAnchor: () => PdfSearchPageAnchor;
  pushLinkHistory: (anchor: PdfSearchPageAnchor) => void;
  scrollToPageAnchor: (anchor: PdfSearchPageAnchor) => void;
  updatePageControl: (anchor: PdfSearchPageAnchor) => void;
  requestPageRender: (pdf: PDFDocumentProxy, pageElement: HTMLElement) => void;
  schedulePageRetention: () => void;
}

export interface PdfSearchController {
  open(): void;
  close(restoreFocus?: boolean): void;
  reset(): void;
  searchFor(query: string): void;
  scheduleTranslationMatchRefresh(): void;
  updateMatches(preserveCurrent: boolean): void;
  clearPageIndexes(): void;
  resumeIndexing(): void;
  stopIndexing(): void;
  updateFromTemporaryOcrPage(pageNumber: number, page: CoordinateOcrPage): void;
  refreshHighlights(): void;
  refreshHighlightsForPage(pageElement: HTMLElement): void;
  hasActiveQuery(): boolean;
  hasSavedSourceReturn(): boolean;
  isOpen(): boolean;
  dispose(): void;
}

export function createPdfSearchController(deps: PdfSearchControllerDeps): PdfSearchController {
  const {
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
  } = deps.elements;

  const searchPageIndexes = new Map<number, PdfSearchPageIndex>();
  const translationSearchIndexes = new Map<string, PdfSearchPageIndex>();
  let searchMatches: ReaderSearchMatch[] = [];
  let searchViewContext = '';
  let assistedSearchOrigin: { query: string; scope: string } | undefined;
  let translationSearchFrame = 0;
  let searchResultIndex = -1;
  let activeSearchQuery = '';
  let confirmedSearchAliases: string[] = [];
  let searchIndexRunId = 0;
  let searchIndexing = false;
  let searchReturnFocus: HTMLElement | undefined;
  let searchSourceReturnSaved = false;
  let searchQueryEdited = false;
  let searchResultsExpanded = true;

  let searchAssistance = searchPanel.querySelector<HTMLElement>('#pdf-search-assistance');
  if (!searchAssistance) {
    searchAssistance = document.createElement('div');
    searchAssistance.id = 'pdf-search-assistance';
    searchAssistance.style.gridColumn = '1 / -1';
    searchAssistance.hidden = true;
    searchPanel.append(searchAssistance);
  }

  function setSearchStatus(message: string): void {
    searchStatus.value = message;
    searchStatus.textContent = message;
  }

  function stopSearchIndexing(): void {
    searchIndexRunId += 1;
    searchIndexing = false;
  }

  function refreshHighlightsForPage(pageElement: HTMLElement): void {
    const spans = renderedSearchSpans(pageElement);
    for (const span of spans) {
      span.classList.remove('pi-pdf-search-match', 'pi-pdf-search-current');
    }
    if (searchPanel.hidden || !activeSearchQuery || !searchMatches.length) return;
    const pageNumber = Number(pageElement.dataset.pageNumber);
    const pageMatches = searchMatches.filter(
      (match) => !match.translationBlockId && match.pageNumber === pageNumber,
    );
    for (const match of pageMatches) {
      for (const itemIndex of match.itemIndexes) {
        spans[itemIndex]?.classList.add('pi-pdf-search-match');
      }
    }
    const current = searchMatches[searchResultIndex];
    if (current?.translationBlockId || current?.pageNumber !== pageNumber) return;
    for (const itemIndex of current.itemIndexes) {
      spans[itemIndex]?.classList.add('pi-pdf-search-current');
    }
  }

  function refreshHighlights(): void {
    for (const block of documentTranslationPages.querySelectorAll<HTMLElement>(
      '[data-translation-block]',
    )) {
      const id = block.dataset.translationBlock;
      block.classList.toggle(
        'pdf-search-translation-match',
        !searchPanel.hidden && searchMatches.some((match) => match.translationBlockId === id),
      );
      block.classList.toggle(
        'pdf-search-translation-current',
        !searchPanel.hidden && searchMatches[searchResultIndex]?.translationBlockId === id,
      );
    }
    const renderedPages = [
      ...viewer.querySelectorAll<HTMLElement>('.pdf-page[data-rendered="ready"]'),
    ];
    for (const page of renderedPages) {
      refreshHighlightsForPage(page);
    }
    const highlightRegistry =
      typeof CSS !== 'undefined'
        ? (CSS as typeof CSS & { highlights?: HighlightRegistry }).highlights
        : undefined;
    if (!highlightRegistry || typeof Highlight === 'undefined') return;
    highlightRegistry.delete(PDF_SEARCH_HIGHLIGHT_NAME);
    highlightRegistry.delete(PDF_SEARCH_CURRENT_HIGHLIGHT_NAME);
    if (searchPanel.hidden || !activeSearchQuery || !searchMatches.length) return;
    const current = searchMatches[searchResultIndex];
    const matchRanges: Range[] = [];
    const currentRanges: Range[] = [];
    for (const page of renderedPages) {
      const pageNumber = Number(page.dataset.pageNumber);
      const spans = renderedSearchSpans(page);
      for (const match of searchMatches) {
        if (match.translationBlockId || match.pageNumber !== pageNumber) continue;
        const target = match === current ? currentRanges : matchRanges;
        for (const part of match.itemParts) {
          const range = rangeForSearchPart(
            spans[part.itemIndex],
            part.startOffset,
            part.endOffset,
          );
          if (range) target.push(range);
        }
      }
    }
    if (matchRanges.length) {
      highlightRegistry.set(PDF_SEARCH_HIGHLIGHT_NAME, new Highlight(...matchRanges));
    }
    if (currentRanges.length) {
      highlightRegistry.set(
        PDF_SEARCH_CURRENT_HIGHLIGHT_NAME,
        new Highlight(...currentRanges),
      );
    }
  }

  function visibleResultWindow(): { start: number; end: number } {
    return computeVisibleSearchWindow(
      searchMatches.length,
      searchResultIndex,
      PDF_SEARCH_PREVIEW_LIMIT,
    );
  }

  function keepResultVisible(button: HTMLElement): void {
    const top = button.offsetTop;
    const bottom = top + button.offsetHeight;
    if (top < searchResults.scrollTop) {
      searchResults.scrollTop = top;
    } else if (bottom > searchResults.scrollTop + searchResults.clientHeight) {
      searchResults.scrollTop = bottom - searchResults.clientHeight;
    }
  }

  function renderResults(): void {
    const restoreResultFocus =
      document.activeElement instanceof HTMLElement &&
      searchResults.contains(document.activeElement);
    const hasMatches = Boolean(activeSearchQuery && searchMatches.length);
    searchResultsToggle.hidden = !hasMatches;
    searchResultsToggle.setAttribute('aria-expanded', String(searchResultsExpanded));
    const toggleLabel = searchResultsExpanded ? t('收起搜索结果') : t('展开搜索结果');
    searchResultsToggle.title = toggleLabel;
    searchResultsToggle.setAttribute('aria-label', toggleLabel);
    searchResults.hidden = searchPanel.hidden || !hasMatches || !searchResultsExpanded;
    if (!hasMatches) {
      searchResults.replaceChildren();
      return;
    }

    const { start, end } = visibleResultWindow();
    const fragment = document.createDocumentFragment();
    if (searchMatches.length > PDF_SEARCH_PREVIEW_LIMIT) {
      const range = document.createElement('div');
      range.className = 'pdf-search-results-range';
      range.textContent = msg`显示第 ${start + 1}–${end} 项 · 共 ${searchMatches.length} 项`;
      fragment.append(range);
    }
    searchMatches.slice(start, end).forEach((match, offset) => {
      const resultIndex = start + offset;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'pdf-search-result';
      button.dataset.searchResultIndex = String(resultIndex);
      button.setAttribute(
        'aria-label',
        msg`第 ${match.pageNumber} 页，搜索结果 ${resultIndex + 1}`,
      );
      button.setAttribute('aria-posinset', String(resultIndex + 1));
      button.setAttribute('aria-setsize', String(searchMatches.length));
      if (resultIndex === searchResultIndex) {
        button.classList.add('is-current');
        button.setAttribute('aria-current', 'true');
      }
      const page = document.createElement('span');
      page.className = 'pdf-search-result-page';
      page.textContent = msg`第 ${match.pageNumber} 页${searchScope.value === 'all' ? (match.translationBlockId ? t(' · 译文') : t(' · 原文')) : ''}`;
      const excerpt = document.createElement('span');
      excerpt.className = 'pdf-search-result-excerpt';
      const indexedPage = match.translationBlockId
        ? translationSearchIndexes.get(match.translationBlockId)
        : searchPageIndexes.get(match.pageNumber);
      const snippet = indexedPage
        ? buildPdfSearchSnippet(indexedPage, match)
        : { before: '', match: match.matchedQuery ?? activeSearchQuery, after: '' };
      excerpt.append(document.createTextNode(snippet.before));
      const mark = document.createElement('mark');
      mark.textContent = snippet.match || match.matchedQuery || activeSearchQuery;
      excerpt.append(mark, document.createTextNode(snippet.after));
      button.append(page, excerpt);
      fragment.append(button);
    });
    searchResults.replaceChildren(fragment);
    const current = searchResults.querySelector<HTMLElement>('.pdf-search-result.is-current');
    if (current && !searchResults.hidden) {
      if (restoreResultFocus) current.focus({ preventScroll: true });
      keepResultVisible(current);
    }
  }

  function focusResult(index: number): void {
    const button = searchResults.querySelector<HTMLButtonElement>(
      `.pdf-search-result[data-search-result-index="${index}"]`,
    );
    if (!button) return;
    button.focus({ preventScroll: true });
    keepResultVisible(button);
  }

  function renderAssistance(): void {
    const assistanceHost = searchAssistance!;
    assistanceHost.replaceChildren();
    assistanceHost.hidden = true;
    if (!activeSearchQuery) return;
    const epoch = deps.getDocumentEpoch();
    const query = activeSearchQuery;
    const scope = searchScope.value;
    const applyAssisted = () => {
      stopSearchIndexing();
      activeSearchQuery = normalizePdfSearchText(searchQuery.value);
      updateMatches(false);
      if (searchMatches.length) navigateToResult(0);
      if (activeSearchQuery) startIndexing();
    };
    const change = (value: string, nextScope = scope) => {
      if (epoch !== deps.getDocumentEpoch() || query !== activeSearchQuery) return;
      assistedSearchOrigin ??= { query: searchQuery.value, scope: searchScope.value };
      searchQuery.value = value;
      searchScope.value = nextScope;
      searchQueryEdited = true;
      applyAssisted();
      searchQuery.focus({ preventScroll: true });
    };
    const noResults = !searchMatches.length && !searchIndexing;
    const pdfDocument = deps.getPdfDocument();
    const hasDoneTranslations = deps
      .getTranslationBlocks()
      .some((block) => block.included && block.status === 'done' && block.translatedText);
    appendSearchAssistance(assistanceHost, {
      query: noResults ? query : '',
      terms: deps.getConfirmedTerms(),
      onQuery: (value) => change(value),
      matchedTerms: confirmedSearchAliases,
      ...(noResults &&
      scope !== 'all' &&
      ((scope === 'translation' && pdfDocument) ||
        (scope === 'source' && hasDoneTranslations))
        ? {
            broaden: {
              label: t('同时查原文与译文'),
              run: () => change(query, 'all'),
            },
          }
        : {}),
      ...(assistedSearchOrigin
        ? {
            restore: () => {
              if (epoch !== deps.getDocumentEpoch()) return;
              const saved = assistedSearchOrigin;
              if (!saved) return;
              assistedSearchOrigin = undefined;
              searchQuery.value = saved.query;
              searchScope.value = saved.scope;
              applyAssisted();
              searchQuery.focus({ preventScroll: true });
            },
          }
        : {}),
    });
    assistanceHost.hidden = !assistanceHost.childElementCount;
  }

  function syncStatus(): void {
    const hasMatches = searchMatches.length > 0;
    searchPrevious.disabled = !hasMatches;
    searchNext.disabled = !hasMatches;
    renderResults();
    renderAssistance();
    if (!activeSearchQuery) {
      setSearchStatus(t('输入关键词'));
      return;
    }
    const totalPages = deps.getPdfDocument()?.numPages ?? 0;
    const indexedPages = searchPageIndexes.size;
    if (hasMatches) {
      const capped = searchMatches.length >= PDF_SEARCH_RESULT_LIMIT;
      const total = `${searchMatches.length}${capped ? '+' : ''}`;
      const progress =
        searchIndexing && indexedPages < totalPages
          ? msg` · ${indexedPages}/${totalPages} 页`
          : '';
      setSearchStatus(`${searchResultIndex + 1} / ${total}${progress}`);
      return;
    }
    if (searchIndexing && indexedPages < totalPages) {
      setSearchStatus(msg`正在搜索 ${indexedPages}/${totalPages} 页`);
      return;
    }
    const hasSearchableText =
      searchScope.value === 'translation'
        ? translationSearchIndexes.size > 0
        : [...searchPageIndexes.values()].some((page) => page.text);
    setSearchStatus(hasSearchableText ? t('未找到') : t('当前文档没有可搜索文字'));
  }

  function updateMatches(preserveCurrent: boolean): void {
    const currentIdentity = preserveCurrent
      ? searchMatchIdentity(searchMatches[searchResultIndex])
      : undefined;
    translationSearchIndexes.clear();
    if (searchScope.value !== 'source') {
      for (const block of deps.getTranslationBlocks()) {
        if (block.included && block.status === 'done' && block.translatedText) {
          translationSearchIndexes.set(
            block.id,
            buildPdfSearchPageIndex(block.pageNumber, [
              {
                str: block.formulaDocument
                  ? formulaDocumentText(block.formulaDocument)
                  : block.translatedText,
              },
            ]),
          );
        }
      }
    }
    const find = (query: string): ReaderSearchMatch[] => {
      const matches: ReaderSearchMatch[] =
        searchScope.value === 'translation'
          ? []
          : findPdfSearchMatches(searchPageIndexes.values(), query, PDF_SEARCH_RESULT_LIMIT);
      for (const [id, index] of translationSearchIndexes) {
        matches.push(
          ...findPdfSearchMatches(
            [index],
            query,
            Math.max(0, PDF_SEARCH_RESULT_LIMIT - matches.length),
          ).map((match) => ({ ...match, translationBlockId: id })),
        );
      }
      return matches.sort((left, right) => left.pageNumber - right.pageNumber);
    };
    const pdfDocument = deps.getPdfDocument();
    const ready =
      !searchIndexing &&
      (searchScope.value === 'translation' ||
        !pdfDocument ||
        searchPageIndexes.size >= pdfDocument.numPages);
    const found = searchWithConfirmedTerms(
      activeSearchQuery,
      ready ? deps.getConfirmedTerms() : [],
      find,
      (match) => searchMatchIdentity(match)!,
    );
    confirmedSearchAliases = found.aliases;
    searchMatches = found.matches
      .slice(0, PDF_SEARCH_RESULT_LIMIT)
      .map(({ item, query }) => ({ ...item, matchedQuery: query }))
      .sort((left, right) => left.pageNumber - right.pageNumber);
    const preservedIndex = currentIdentity
      ? searchMatches.findIndex((match) => searchMatchIdentity(match) === currentIdentity)
      : -1;
    searchResultIndex = preservedIndex >= 0 ? preservedIndex : searchMatches.length ? 0 : -1;
    syncStatus();
    refreshHighlights();
  }

  function navigateToResult(index: number): void {
    const pdf = deps.getPdfDocument();
    if ((!pdf && !deps.hasCachedReadingContext()) || !searchMatches.length) return;
    searchResultIndex = (index + searchMatches.length) % searchMatches.length;
    const match = searchMatches[searchResultIndex]!;
    if (!searchSourceReturnSaved) {
      deps.pushLinkHistory(deps.visiblePageAnchor());
      searchSourceReturnSaved = true;
    }
    if (match.translationBlockId) {
      if (documentTranslationPanel.hidden) {
        documentTranslationPanel.hidden = false;
        deps.updateDocumentTranslationInset();
      }
      deps.scrollToPageAnchor({ pageNumber: match.pageNumber, ratio: 0 });
      deps.updatePageControl({ pageNumber: match.pageNumber, ratio: 0 });
      deps.syncDocumentTranslationCurrentPage();
      const block = documentTranslationPages.querySelector<HTMLElement>(
        `[data-translation-block="${match.translationBlockId}"]`,
      );
      if (block) {
        documentTranslationPages.scrollTop +=
          block.getBoundingClientRect().top -
          documentTranslationPages.getBoundingClientRect().top -
          16;
      }
      refreshHighlights();
      syncStatus();
      return;
    }
    if (!pdf) return;
    if (!documentTranslationPanel.hidden && deps.getTranslationViewMode() === 'reading') {
      deps.setTranslationViewMode('compare');
    }
    deps.scrollToPageAnchor({
      pageNumber: match.pageNumber,
      ratio: Math.max(0, match.topRatio - 0.06),
    });
    const pageElement = viewer.querySelector<HTMLElement>(
      `.pdf-page[data-page-number="${match.pageNumber}"]`,
    );
    if (pageElement) {
      deps.requestPageRender(pdf, pageElement);
      refreshHighlights();
    }
    deps.updatePageControl({ pageNumber: match.pageNumber, ratio: match.topRatio });
    deps.schedulePageRetention();
    syncStatus();
  }

  async function searchTextItemsForPage(page: PDFPageProxy): Promise<PdfSearchTextItem[]> {
    return searchTextItemsForPdfPage(
      page,
      deps.getViewRotation(),
      deps.getTemporaryOcrPage(page.pageNumber),
    );
  }

  function updateFromTemporaryOcrPage(pageNumber: number, page: CoordinateOcrPage): void {
    const hadMatches = searchMatches.length > 0;
    searchPageIndexes.set(
      pageNumber,
      buildPdfSearchPageIndex(
        pageNumber,
        searchTextItemsForTemporaryOcrPage(page, deps.getViewRotation()),
      ),
    );
    if (!activeSearchQuery) return;
    updateMatches(true);
    if (!searchPanel.hidden && !hadMatches && searchMatches.length) {
      navigateToResult(searchResultIndex);
    }
  }

  function yieldSearchIndexing(): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, 0));
  }

  function startIndexing(): void {
    const pdf = deps.getPdfDocument();
    if (
      !pdf ||
      !activeSearchQuery ||
      searchPanel.hidden ||
      searchIndexing ||
      searchScope.value === 'translation'
    ) {
      return;
    }
    const epoch = deps.getDocumentEpoch();
    const runId = ++searchIndexRunId;
    searchIndexing = true;
    syncStatus();
    void (async () => {
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
        if (
          runId !== searchIndexRunId ||
          deps.getPdfDocument() !== pdf ||
          deps.getDocumentEpoch() !== epoch ||
          searchPanel.hidden ||
          !activeSearchQuery
        ) {
          return;
        }
        if (!searchPageIndexes.has(pageNumber)) {
          let index: PdfSearchPageIndex;
          try {
            const page = await pdf.getPage(pageNumber);
            if (
              runId !== searchIndexRunId ||
              deps.getPdfDocument() !== pdf ||
              deps.getDocumentEpoch() !== epoch
            ) {
              return;
            }
            index = buildPdfSearchPageIndex(pageNumber, await searchTextItemsForPage(page));
          } catch {
            index = buildPdfSearchPageIndex(pageNumber, []);
          }
          if (
            runId !== searchIndexRunId ||
            deps.getPdfDocument() !== pdf ||
            deps.getDocumentEpoch() !== epoch
          ) {
            return;
          }
          const hadMatches = searchMatches.length > 0;
          searchPageIndexes.set(pageNumber, index);
          updateMatches(true);
          if (!hadMatches && searchMatches.length) navigateToResult(searchResultIndex);
        }
        await yieldSearchIndexing();
      }
      if (runId !== searchIndexRunId) return;
      searchIndexing = false;
      const hadMatches = searchMatches.length > 0;
      updateMatches(true);
      if (!hadMatches && searchMatches.length) navigateToResult(searchResultIndex);
    })().catch(() => {
      if (runId !== searchIndexRunId) return;
      searchIndexing = false;
      syncStatus();
    });
  }

  function applyQuery(): void {
    const nextQuery = normalizePdfSearchText(searchQuery.value);
    if (nextQuery === activeSearchQuery) {
      if (nextQuery) startIndexing();
      return;
    }
    activeSearchQuery = nextQuery;
    stopSearchIndexing();
    updateMatches(false);
    if (searchMatches.length) navigateToResult(0);
    if (activeSearchQuery) startIndexing();
  }

  function open(): void {
    if (!deps.getPdfDocument() && !deps.hasCachedReadingContext()) return;
    const selected = selectedReadingQuery(
      readingSelectionText(
        getSelection(),
        [viewer, documentTranslationPages],
        document.activeElement,
      ),
      searchQueryEdited,
    );
    if (selected !== undefined) searchQuery.value = selected;
    const returnFocus = !outlinePanel.hidden
      ? openOutline
      : document.activeElement instanceof HTMLElement
        ? document.activeElement
        : undefined;
    deps.closeOutline(false);
    const view = documentTranslationPanel.hidden ? 'source' : deps.getTranslationViewMode();
    if (view !== searchViewContext) {
      assistedSearchOrigin = undefined;
      searchViewContext = view;
      searchScope.value = defaultSearchScopeForView(view);
      stopSearchIndexing();
      updateMatches(false);
    }
    if (searchPanel.hidden) {
      searchReturnFocus = returnFocus;
      searchPanel.hidden = false;
      deps.placeLinkReturn();
    }
    searchQuery.focus({ preventScroll: true });
    searchQuery.select();
    applyQuery();
    syncStatus();
  }

  function close(restoreFocus = true): void {
    if (searchPanel.hidden) return;
    searchPanel.hidden = true;
    deps.placeLinkReturn();
    stopSearchIndexing();
    refreshHighlights();
    renderResults();
    if (restoreFocus) {
      const target = searchReturnFocus?.isConnected ? searchReturnFocus : stage;
      const menu = target.closest<HTMLDetailsElement>('details:not([open])');
      (menu?.querySelector<HTMLElement>(':scope > summary') ?? target).focus({
        preventScroll: true,
      });
    }
    searchReturnFocus = undefined;
    searchSourceReturnSaved = false;
  }

  function reset(): void {
    close(false);
    stopSearchIndexing();
    if (translationSearchFrame) {
      cancelAnimationFrame(translationSearchFrame);
      translationSearchFrame = 0;
    }
    searchPageIndexes.clear();
    searchMatches = [];
    confirmedSearchAliases = [];
    searchResultIndex = -1;
    activeSearchQuery = '';
    searchQuery.value = '';
    searchQueryEdited = false;
    searchReturnFocus = undefined;
    searchResultsExpanded = true;
    searchViewContext = '';
    assistedSearchOrigin = undefined;
    searchScope.value = 'source';
    syncStatus();
  }

  function searchFor(query: string): void {
    open();
    searchQuery.value = query;
    searchQueryEdited = true;
    applyQuery();
  }

  function scheduleTranslationMatchRefresh(): void {
    if (searchPanel.hidden || searchScope.value === 'source' || translationSearchFrame) return;
    translationSearchFrame = requestAnimationFrame(() => {
      translationSearchFrame = 0;
      updateMatches(true);
    });
  }

  const onOpenClick = () => open();
  const onCloseClick = () => close();
  const onPrevClick = () => navigateToResult(searchResultIndex - 1);
  const onNextClick = () => navigateToResult(searchResultIndex + 1);
  const onToggleResults = () => {
    searchResultsExpanded = !searchResultsExpanded;
    renderResults();
  };
  const onResultsClick = (event: MouseEvent) => {
    const button =
      event.target instanceof Element
        ? event.target.closest<HTMLButtonElement>('.pdf-search-result[data-search-result-index]')
        : null;
    const index = Number(button?.dataset.searchResultIndex);
    if (!button || !Number.isInteger(index)) return;
    navigateToResult(index);
    focusResult(index);
  };
  const onResultsKeyDown = (event: KeyboardEvent) => {
    const button =
      event.target instanceof Element
        ? event.target.closest<HTMLButtonElement>('.pdf-search-result[data-search-result-index]')
        : null;
    const currentIndex = Number(button?.dataset.searchResultIndex);
    if (!button || !Number.isInteger(currentIndex) || !searchMatches.length) return;
    let nextIndex: number | undefined;
    if (event.key === 'ArrowDown') nextIndex = (currentIndex + 1) % searchMatches.length;
    else if (event.key === 'ArrowUp') {
      nextIndex = (currentIndex - 1 + searchMatches.length) % searchMatches.length;
    } else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = searchMatches.length - 1;
    if (nextIndex === undefined) return;
    event.preventDefault();
    navigateToResult(nextIndex);
    focusResult(nextIndex);
  };
  const onQueryInput = () => {
    assistedSearchOrigin = undefined;
    searchQueryEdited = true;
    applyQuery();
  };
  const onScopeChange = () => {
    assistedSearchOrigin = undefined;
    stopSearchIndexing();
    updateMatches(false);
    if (searchMatches.length) navigateToResult(0);
    startIndexing();
  };
  const onQueryKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowDown' || !searchMatches.length || !searchResultsExpanded) return;
    event.preventDefault();
    focusResult(Math.max(0, searchResultIndex));
  };
  const onWindowKeyDown = (event: KeyboardEvent) => {
    if (keyEventDialog(event)) return;
    const searchShortcut =
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      event.key.toLocaleLowerCase() === 'f';
    if (searchShortcut && (deps.getPdfDocument() || deps.hasCachedReadingContext())) {
      event.preventDefault();
      event.stopImmediatePropagation();
      open();
      return;
    }
    if (searchPanel.hidden) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      close();
      return;
    }
    if (event.key === 'Enter' && event.target === searchQuery) {
      event.preventDefault();
      event.stopImmediatePropagation();
      navigateToResult(searchResultIndex + (event.shiftKey ? -1 : 1));
    }
  };

  openSearch.addEventListener('click', onOpenClick);
  searchClose.addEventListener('click', onCloseClick);
  searchPrevious.addEventListener('click', onPrevClick);
  searchNext.addEventListener('click', onNextClick);
  searchResultsToggle.addEventListener('click', onToggleResults);
  searchResults.addEventListener('click', onResultsClick);
  searchResults.addEventListener('keydown', onResultsKeyDown);
  searchQuery.addEventListener('input', onQueryInput);
  searchScope.addEventListener('change', onScopeChange);
  searchQuery.addEventListener('keydown', onQueryKeyDown);
  window.addEventListener('keydown', onWindowKeyDown, true);

  return {
    open,
    close,
    reset,
    searchFor,
    scheduleTranslationMatchRefresh,
    updateMatches,
    clearPageIndexes() {
      stopSearchIndexing();
      searchPageIndexes.clear();
    },
    resumeIndexing() {
      updateMatches(true);
      startIndexing();
    },
    stopIndexing: stopSearchIndexing,
    updateFromTemporaryOcrPage,
    refreshHighlights,
    refreshHighlightsForPage,
    hasActiveQuery: () => Boolean(activeSearchQuery),
    hasSavedSourceReturn: () => searchSourceReturnSaved,
    isOpen: () => !searchPanel.hidden,
    dispose() {
      stopSearchIndexing();
      if (translationSearchFrame) {
        cancelAnimationFrame(translationSearchFrame);
        translationSearchFrame = 0;
      }
      openSearch.removeEventListener('click', onOpenClick);
      searchClose.removeEventListener('click', onCloseClick);
      searchPrevious.removeEventListener('click', onPrevClick);
      searchNext.removeEventListener('click', onNextClick);
      searchResultsToggle.removeEventListener('click', onToggleResults);
      searchResults.removeEventListener('click', onResultsClick);
      searchResults.removeEventListener('keydown', onResultsKeyDown);
      searchQuery.removeEventListener('input', onQueryInput);
      searchScope.removeEventListener('change', onScopeChange);
      searchQuery.removeEventListener('keydown', onQueryKeyDown);
      window.removeEventListener('keydown', onWindowKeyDown, true);
    },
  };
}
