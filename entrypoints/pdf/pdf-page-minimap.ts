import { msg, t } from '../../core/i18n/ui-language';

export type PdfPageMinimapStatus = 'idle' | 'translated' | 'annotated' | 'review';

export interface PdfPageMinimapEntry {
  pageNumber: number;
  status: PdfPageMinimapStatus;
  doneBlocks: number;
  totalBlocks: number;
  hasAnnotation: boolean;
  hasReview: boolean;
}

export interface PdfPageMinimapBlockInput {
  pageNumber: number;
  included?: boolean | undefined;
  status?: string | undefined;
  retranslation?: boolean | undefined;
  translatedText?: string | undefined;
  formulaReviewMessage?: string | undefined;
  visualFallbackMessage?: string | undefined;
}

export function computePdfPageStatuses(input: {
  pageCount: number;
  blocks: readonly PdfPageMinimapBlockInput[];
  annotatedPages?: ReadonlySet<number> | undefined;
}): PdfPageMinimapEntry[] {
  const count = Math.max(0, Math.floor(input.pageCount));
  if (count === 0) return [];

  const byPage = new Map<
    number,
    { done: number; total: number; review: boolean }
  >();
  for (const block of input.blocks) {
    if (block.included === false) continue;
    if (block.pageNumber < 1 || block.pageNumber > count) continue;
    const entry = byPage.get(block.pageNumber) ?? { done: 0, total: 0, review: false };
    entry.total += 1;
    const ready = (block.status === 'done' || Boolean(block.retranslation)) && Boolean(block.translatedText?.trim());
    if (ready) entry.done += 1;
    if (block.formulaReviewMessage || block.visualFallbackMessage || block.status === 'error') {
      entry.review = true;
    }
    byPage.set(block.pageNumber, entry);
  }

  const results: PdfPageMinimapEntry[] = [];
  for (let pageNumber = 1; pageNumber <= count; pageNumber += 1) {
    const stats = byPage.get(pageNumber) ?? { done: 0, total: 0, review: false };
    const hasAnnotation = Boolean(input.annotatedPages?.has(pageNumber));
    const status: PdfPageMinimapStatus = stats.review
      ? 'review'
      : hasAnnotation
        ? 'annotated'
        : stats.done > 0
          ? 'translated'
          : 'idle';
    results.push({
      pageNumber,
      status,
      doneBlocks: stats.done,
      totalBlocks: stats.total,
      hasAnnotation,
      hasReview: stats.review,
    });
  }
  return results;
}

export interface PdfPageMinimapController {
  update(input: {
    pageCount: number;
    currentPage: number;
    blocks: readonly PdfPageMinimapBlockInput[];
    annotatedPages?: ReadonlySet<number> | undefined;
  }): void;
  clear(): void;
}

const MAX_MINIMAP_TICKS = 80;

export function createPdfPageMinimap(options: {
  container: HTMLElement | null;
  onJump: (pageNumber: number) => void;
}): PdfPageMinimapController {
  const { container, onJump } = options;

  const clear = () => {
    if (!container) return;
    container.hidden = true;
    container.replaceChildren();
  };

  const update: PdfPageMinimapController['update'] = (input) => {
    if (!container) return;
    const entries = computePdfPageStatuses(input);
    const hasAnySignal = entries.some((e) => e.status !== 'idle');
    if (entries.length < 2 || !hasAnySignal) {
      clear();
      return;
    }

    container.hidden = false;
    const step = entries.length > MAX_MINIMAP_TICKS ? Math.ceil(entries.length / MAX_MINIMAP_TICKS) : 1;
    const fragment = document.createDocumentFragment();

    for (let i = 0; i < entries.length; i += step) {
      const slice = entries.slice(i, i + step);
      const first = slice[0]!;
      const last = slice[slice.length - 1]!;
      const hasReview = slice.some((e) => e.hasReview);
      const hasAnnotation = slice.some((e) => e.hasAnnotation);
      const doneBlocks = slice.reduce((acc, e) => acc + e.doneBlocks, 0);
      const totalBlocks = slice.reduce((acc, e) => acc + e.totalBlocks, 0);
      const isCurrent = input.currentPage >= first.pageNumber && input.currentPage <= last.pageNumber;
      const status: PdfPageMinimapStatus = hasReview
        ? 'review'
        : hasAnnotation
          ? 'annotated'
          : doneBlocks > 0
            ? 'translated'
            : 'idle';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pdf-minimap-tick';
      btn.dataset.status = status;
      if (isCurrent) btn.dataset.current = 'true';

      const pageTitle = first.pageNumber === last.pageNumber
        ? msg`第 ${first.pageNumber} 页`
        : msg`第 ${first.pageNumber}–${last.pageNumber} 页`;
      const parts = [pageTitle];
      if (doneBlocks > 0) parts.push(msg`已译 ${doneBlocks}/${totalBlocks || doneBlocks} 段`);
      if (hasAnnotation) parts.push(t('含批注'));
      if (hasReview) parts.push(t('待核对'));
      btn.title = parts.join(' · ');
      btn.setAttribute('aria-label', btn.title);
      btn.addEventListener('click', () => onJump(first.pageNumber));
      fragment.append(btn);
    }

    container.replaceChildren(fragment);
  };

  return { update, clear };
}
