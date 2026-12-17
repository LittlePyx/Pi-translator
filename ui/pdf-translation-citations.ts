import type { PDFDocumentProxy } from 'pdfjs-dist';
import { t } from '../core/i18n/ui-language';
import { pdfDocumentTranslationSourceRegions, type PdfDocumentTranslationBlock } from '../core/pdf/document-translation';
import {
  positionedPdfLinkRect, resolvePdfLinkDestination, safePdfLinkAnnotations,
  type ResolvedPdfLinkDestination,
} from '../core/pdf/link-annotations';
import { matchPdfCitationLinks, pdfCitationMentions, type PdfCitationLink } from '../core/pdf/translation-citations';
import type { PdfLinkPeekController } from './pdf-link-peek';

async function pageCitations(pdf: PDFDocumentProxy, pageNumber: number, linkType: number): Promise<PdfCitationLink[]> {
  const page = await pdf.getPage(pageNumber);
  // Source regions are always measured before the reader's view rotation.
  const viewport = page.getViewport({ scale: 1 });
  const annotations = await page.getAnnotations({ intent: 'display' });
  const links: PdfCitationLink[] = [];
  for (const { action, rect } of safePdfLinkAnnotations(annotations, linkType)) {
    if (action.kind !== 'destination' || typeof action.destination !== 'string') continue;
    const box = positionedPdfLinkRect(rect, viewport);
    if (!box) continue;
    links.push({
      pageNumber, destination: action.destination,
      x: (box.left + box.width / 2) / viewport.width,
      y: (box.top + box.height / 2) / viewport.height,
    });
  }
  return links;
}

function decorate(row: HTMLElement, targets: Map<string, ResolvedPdfLinkDestination>, peek: PdfLinkPeekController): void {
  const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (!node.parentElement?.closest('a,button,summary,math,mjx-container,code,pre,textarea,input,svg,.pi-math,[data-formula-id],.pdf-retranslation-note,.pdf-translation-citation')) {
      nodes.push(node);
    }
  }
  for (const node of nodes) {
    const fragment = document.createDocumentFragment();
    let offset = 0;
    for (const { key, start, end } of pdfCitationMentions(node.data)) {
      const target = targets.get(key);
      if (!target) continue;
      const link = document.createElement('span');
      link.className = 'pdf-translation-citation';
      link.role = 'button';
      link.dataset.citation = key;
      link.tabIndex = 0;
      link.title = ''; // Suppress the surrounding paragraph's jump tooltip.
      link.textContent = node.data.slice(start, end);
      link.ariaLabel = `${link.textContent} · ${t('引用预览')} · ${target.destinationLabel}`;
      peek.bindInternalLink(link, target, true);
      fragment.append(node.data.slice(offset, start), link);
      offset = end;
    }
    if (offset) {
      fragment.append(node.data.slice(offset));
      node.replaceWith(fragment);
    }
  }
}

/** Annotate visible translated prose only. Never write derived links back to
 * the translation, correction history, search index or saved document. */
export function createPdfTranslationCitations(options: {
  root: HTMLElement;
  pdf: () => PDFDocumentProxy | undefined;
  linkType: () => number | undefined;
  rotation: () => number;
  peek: PdfLinkPeekController;
}) {
  let rows = new WeakMap<HTMLElement, { block: PdfDocumentTranslationBlock; ready?: Promise<void> }>();
  const pages = new Map<number, Promise<PdfCitationLink[]>>();
  const deferred = new Set<HTMLElement>();

  function pageLinks(pdf: PDFDocumentProxy, pageNumber: number, type: number) {
    let pending = pages.get(pageNumber);
    if (!pending) {
      pending = pageCitations(pdf, pageNumber, type);
      pages.set(pageNumber, pending);
      if (pages.size > 12) pages.delete(pages.keys().next().value!);
      const request = pending;
      void pending.catch(() => {
        if (pages.get(pageNumber) === request) pages.delete(pageNumber);
      });
    }
    return pending;
  }

  async function resolve(row: HTMLElement): Promise<void> {
    const entry = rows.get(row), pdf = options.pdf(), type = options.linkType();
    if (!entry || !pdf || type === undefined) return;
    const { block } = entry;
    const current = rows, rotation = options.rotation();
    const valid = () => current === rows && rows.get(row) === entry && options.root.contains(row) &&
      options.pdf() === pdf && options.rotation() === rotation;
    const regions = pdfDocumentTranslationSourceRegions(block);
    const numbers = [...new Set(regions.map(r => r.pageNumber))];
    const links = await Promise.all(numbers.map(n => pageLinks(pdf, n, type)));
    if (!valid()) return;
    const unique = matchPdfCitationLinks(block.text, regions, links.flat());
    const targets = new Map<string, ResolvedPdfLinkDestination>();
    await Promise.all([...unique].map(async ([key, destination]) => {
      const target = await resolvePdfLinkDestination(pdf, destination, rotation).catch(() => undefined);
      if (target) targets.set(key, target);
    }));
    if (!valid() || !targets.size) return;
    const selection = document.getSelection();
    if (selection?.rangeCount && !selection.isCollapsed && selection.getRangeAt(0).intersectsNode(row)) {
      deferred.add(row);
      return;
    }
    decorate(row, targets, options.peek);
  }

  function prepare(row: HTMLElement): Promise<void> {
    observer.unobserve(row);
    const entry = rows.get(row);
    if (!entry) return Promise.resolve();
    // Share work with keyboard returns after a rotation. Never partially
    // match a multi-page paragraph if one of the link layers fails to load.
    return entry.ready ??= resolve(row).catch(() => undefined);
  }

  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) void prepare(entry.target as HTMLElement);
    }
  }, { root: options.root, rootMargin: '300px 0px' });

  function resume(): void {
    if (!deferred.size || !document.getSelection()?.isCollapsed) return;
    for (const row of deferred) {
      const entry = rows.get(row);
      if (!entry || !options.root.contains(row)) continue;
      delete entry.ready;
      observer.observe(row);
    }
    deferred.clear();
  }
  document.addEventListener('selectionchange', resume);

  function reset(): void {
    options.peek.dismiss();
    observer.disconnect();
    rows = new WeakMap();
    deferred.clear();
    pages.clear();
  }
  return {
    reset, prepare,
    forget(row: HTMLElement): void {
      if (row.querySelector('.pdf-translation-citation[aria-expanded="true"]')) options.peek.dismiss();
      observer.unobserve(row);
      deferred.delete(row);
      rows.delete(row);
    },
    track(row: HTMLElement, block: PdfDocumentTranslationBlock): void {
      if (!options.pdf() || !pdfCitationMentions(block.text).length) return;
      rows.set(row, { block });
      observer.observe(row);
    },
    refreshRotation(): void {
      const previous = rows;
      reset();
      for (const row of options.root.querySelectorAll<HTMLElement>('[data-translation-block]')) {
        const entry = previous.get(row);
        if (!entry) continue;
        for (const link of row.querySelectorAll('.pdf-translation-citation')) link.replaceWith(link.textContent ?? '');
        rows.set(row, { block: entry.block });
        observer.observe(row);
      }
    },
    dispose(): void {
      reset();
      document.removeEventListener('selectionchange', resume);
    },
  };
}
