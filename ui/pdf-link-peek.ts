import type { PDFDocumentProxy } from 'pdfjs-dist';
import { t } from '../core/i18n/ui-language';
import type { ResolvedPdfLinkDestination } from '../core/pdf/link-annotations';
import { pdfLinkPreviewFocus, type PdfLinkPreviewFocus } from '../core/pdf/link-preview';
import type { PdfSelectionTextItem } from '../core/pdf/text-selection-snap';

const MAX_CACHED_PEEK_PAGES = 6;
const MAX_PEEK_PAGE_PIXELS = 2_200_000;

export interface PdfLinkPeekOptions {
  getPdfDocument: () => PDFDocumentProxy | undefined;
  getDocumentEpoch: () => number;
  getViewRotation: () => number;
  isBusyInteracting?: () => boolean;
  onJump: (target: ResolvedPdfLinkDestination, keyboard: boolean, origin: HTMLElement, focus?: PdfLinkPreviewFocus) => void;
  onPin?: (portal: { label: string; pageNumber: number; ratio?: number | undefined; dataUrl: string }) => void;
  translationContainer?: HTMLElement;
  scrollContainer: HTMLElement;
}

export interface PdfLinkPeekController {
  bindInternalLink(anchor: HTMLElement, target: ResolvedPdfLinkDestination, previewOnClick?: boolean): void;
  dismiss(): void;
  clearCache(): void;
  dispose(): void;
}

interface CachedPageBitmap {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  items: PdfSelectionTextItem[];
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

export function createPdfLinkPeekController(options: PdfLinkPeekOptions): PdfLinkPeekController {
  const pageCache = new Map<string, CachedPageBitmap>();
  let activeCard: HTMLElement | undefined;
  let activeAnchor: HTMLElement | undefined;
  let activeAbort: AbortController | undefined;
  let previewViewport: number[] | undefined;
  let hoverTimer: ReturnType<typeof setTimeout> | undefined;
  let leaveTimer: ReturnType<typeof setTimeout> | undefined;
  let lastCachedEpoch = -1;

  function clearTimers(): void {
    if (hoverTimer !== undefined) {
      clearTimeout(hoverTimer);
      hoverTimer = undefined;
    }
    if (leaveTimer !== undefined) {
      clearTimeout(leaveTimer);
      leaveTimer = undefined;
    }
  }

  function releaseBitmap(bitmap: CachedPageBitmap): void {
    bitmap.items.length = 0;
    bitmap.canvas.width = 0;
    bitmap.canvas.height = 0;
  }

  function clearCache(): void {
    for (const bitmap of pageCache.values()) releaseBitmap(bitmap);
    pageCache.clear();
  }

  function dismiss(): void {
    clearTimers();
    activeAbort?.abort();
    activeAbort = undefined;
    previewViewport = undefined;
    if (activeAnchor?.hasAttribute('aria-expanded')) {
      activeAnchor.ariaExpanded = 'false';
      activeAnchor.removeAttribute('aria-controls');
    }
    activeAnchor = undefined;
    if (activeCard) {
      for (const c of activeCard.querySelectorAll('canvas')) {
        c.width = 0;
        c.height = 0;
      }
      activeCard.remove();
      activeCard = undefined;
    }
  }

  function viewport(): number[] {
    const { scrollContainer: source, translationContainer: translation } = options;
    return [innerWidth, innerHeight, source.scrollLeft, source.scrollTop,
      translation?.scrollLeft ?? 0, translation?.scrollTop ?? 0];
  }

  function onViewportChange(): void {
    // A scroll or resize from before the keypress can arrive one frame after
    // the citation opens. Dismiss only if the viewport actually moved since.
    const before = previewViewport;
    if (before && activeAnchor?.isConnected && viewport().every((value, i) => value === before[i])) return;
    dismiss();
  }

  async function renderOrGetPageBitmap(
    pdf: PDFDocumentProxy,
    epoch: number,
    pageNumber: number,
    rotationOffset: number,
    signal: AbortSignal,
  ): Promise<CachedPageBitmap> {
    if (epoch !== lastCachedEpoch) {
      clearCache();
      lastCachedEpoch = epoch;
    }
    const key = `${epoch}:${pageNumber}:${rotationOffset}`;
    const hit = pageCache.get(key);
    if (hit) {
      pageCache.delete(key);
      pageCache.set(key, hit);
      return hit;
    }

    // Only one preview is active. Never reuse the aborted render of a
    // neighbouring citation on the same page.
    const page = await pdf.getPage(pageNumber);
    signal.throwIfAborted();
    const base = page.getViewport({ scale: 1, rotation: (page.rotate + rotationOffset) % 360 });
    const scale = Math.min(2.25, Math.sqrt(MAX_PEEK_PAGE_PIXELS / Math.max(1, base.width * base.height)));
    const viewport = page.getViewport({ scale, rotation: base.rotation });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(viewport.width));
    canvas.height = Math.max(1, Math.ceil(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    const bitmap: CachedPageBitmap = { canvas, width: canvas.width, height: canvas.height, items: [] };
    const renderTask = page.render({ canvas, canvasContext: ctx, viewport });
    const onAbort = () => renderTask.cancel();
    signal.addEventListener('abort', onAbort, { once: true });
    try {
      const [, content] = await Promise.all([
        renderTask.promise,
        viewport.rotation === 0 ? page.getTextContent().catch(() => undefined) : undefined,
      ]);
      signal.throwIfAborted();
      if (options.getDocumentEpoch() !== epoch || options.getViewRotation() !== rotationOffset) {
        throw new DOMException('Stale PDF preview', 'AbortError');
      }
      if (content && content.items.length <= 5000) {
        for (const item of content.items) {
          if (!('str' in item) || !item.str.trim() || item.width <= 0 || item.height <= 0) continue;
          const [left, bottom] = viewport.convertToViewportPoint(item.transform[4], item.transform[5]);
          if (left === undefined || bottom === undefined) continue;
          bitmap.items.push({
            text: item.str.trimStart().slice(0, 64), left, bottom,
            right: left + item.width * scale * page.userUnit,
            top: bottom - item.height * scale * page.userUnit,
          });
        }
      }
    } catch (err) {
      releaseBitmap(bitmap);
      throw err;
    } finally {
      signal.removeEventListener('abort', onAbort);
    }
    pageCache.set(key, bitmap);
    while (pageCache.size > MAX_CACHED_PEEK_PAGES) {
      const oldestKey = pageCache.keys().next().value!;
      releaseBitmap(pageCache.get(oldestKey)!);
      pageCache.delete(oldestKey);
    }
    return bitmap;
  }

  function positionCard(
    card: HTMLElement, body: HTMLElement, anchor: HTMLElement, expanded: boolean, referenceAspect?: number,
    point?: { x: number; y: number },
  ): void {
    const rect = anchor.getBoundingClientRect();
    const lines = [...anchor.getClientRects()];
    const line = (point && lines.find(r => point.x >= r.left && point.x <= r.right &&
      point.y >= r.top && point.y <= r.bottom)) ?? lines[0] ?? rect;
    const margin = 10;
    const gap = 7;
    const width = Math.max(1, Math.min(expanded ? 720 : 436, innerWidth - margin * 2));
    card.style.width = `${width}px`;
    const header = card.offsetHeight - body.offsetHeight;
    const above = rect.top - margin - gap;
    const below = innerHeight - rect.bottom - margin - gap;
    const desired = card.dataset.unavailable ? 52 : expanded ? 310 : referenceAspect
      ? clamp(Math.ceil(referenceAspect * width) + 24, 84, 192)
      : 162;
    const height = Math.min(desired, innerHeight - header - margin * 2,
      Math.max(64, Math.floor(Math.max(above, below) - header)));
    body.style.height = `${Math.max(1, height)}px`;
    const total = card.offsetHeight;
    const top = below < total && above > below ? rect.top - total - gap : rect.bottom + gap;
    card.style.left = `${Math.round(clamp(line.left - 18, margin, innerWidth - width - margin))}px`;
    card.style.top = `${Math.round(clamp(top, margin, innerHeight - total - margin))}px`;
  }

  function drawPreview(
    body: HTMLElement, bitmap: CachedPageBitmap, focus: PdfLinkPreviewFocus, expanded: boolean,
  ): void {
    const canvas = document.createElement('canvas');
    const dpr = clamp(window.devicePixelRatio, 1, 2);
    canvas.width = Math.round(body.clientWidth * dpr);
    canvas.height = Math.round(body.clientHeight * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    // The inner margin in a two-column PDF can be only a few pixels wide.
    // Leave space at the gutter edge without pulling in the neighbouring text.
    const gutter = focus.column ? Math.min(Math.round(10 * dpr), Math.floor(canvas.width / 8)) : 0;
    const drawWidth = canvas.width - gutter;
    const width = bitmap.width * focus.widthRatio;
    const scale = drawWidth / width;
    const height = Math.min(bitmap.height, canvas.height / scale);
    const y = focus.topRatio * bitmap.height;
    const lead = focus.bottomRatio ? (height - (focus.bottomRatio - focus.topRatio) * bitmap.height) / 2 : height * .22;
    const top = clamp(y - clamp(lead, 0, height * .4), 0, bitmap.height - height);
    const offset = (canvas.height - height * scale) / 2;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap.canvas, focus.leftRatio * bitmap.width, top, width, height,
      focus.column === 'right' ? gutter : 0, offset, drawWidth, height * scale);
    canvas.setAttribute('aria-hidden', 'true');
    body.replaceChildren(canvas);
    if (focus.topRatio <= .01) return;
    const start = clamp(offset + (y - top) * scale - 2 * dpr, 0, canvas.height - 4);
    const end = focus.bottomRatio
      ? clamp(offset + (focus.bottomRatio * bitmap.height - top) * scale, start, canvas.height)
      : Math.min(canvas.height, start + 17 * dpr);
    if (focus.bottomRatio) {
      ctx.fillStyle = expanded ? 'rgba(255,255,255,.72)' : '#fff';
      ctx.fillRect(0, 0, canvas.width, start);
      ctx.fillRect(0, end, canvas.width, canvas.height - end);
    }
    const marker = document.createElement('span');
    marker.className = 'pdf-link-peek-marker';
    marker.style.top = `${start / dpr}px`;
    marker.style.height = `${(end - start) / dpr}px`;
    body.append(marker);
  }

  function selectingText(): boolean {
    // Only suppress the preview for selected reader text, not a page number
    // left selected in the toolbar input.
    const selected = document.getSelection();
    if (!selected?.rangeCount || selected.isCollapsed || !selected.toString()) return false;
    const range = selected.getRangeAt(0);
    return range.intersectsNode(options.scrollContainer) ||
      Boolean(options.translationContainer && range.intersectsNode(options.translationContainer));
  }

  function showForLink(anchor: HTMLElement, target: ResolvedPdfLinkDestination, point?: { x: number; y: number }): void {
    const pdf = options.getPdfDocument();
    if (!pdf || !anchor.isConnected || !anchor.getClientRects().length ||
        options.isBusyInteracting?.() || selectingText()) return;
    if (activeAnchor === anchor && activeCard?.isConnected) return;
    dismiss();
    activeAnchor = anchor;
    const controller = new AbortController();
    activeAbort = controller;
    const epoch = options.getDocumentEpoch();
    const rotation = options.getViewRotation();
    const card = document.createElement('aside');
    card.className = 'pdf-link-peek-card';
    if (anchor.hasAttribute('aria-expanded')) {
      card.id = 'pdf-translation-citation-preview';
      anchor.ariaExpanded = 'true';
      anchor.setAttribute('aria-controls', card.id);
    }
    card.setAttribute('role', 'region');
    card.dataset.targetPage = String(target.pageNumber);

    const head = document.createElement('div');
    head.className = 'pdf-link-peek-head';
    const label = document.createElement('span');
    label.className = 'pdf-link-peek-label';
    label.textContent = `${t('引用预览')} · ${target.destinationLabel}`;
    card.setAttribute('aria-label', label.textContent);

    const body = document.createElement('div');
    body.className = 'pdf-link-peek-body';
    body.textContent = t('正在加载预览…');
    let expanded = false;
    let bitmap: CachedPageBitmap | undefined;
    let focus: PdfLinkPreviewFocus | undefined;
    const expand = document.createElement('button');
    expand.type = 'button';
    expand.className = 'pdf-link-peek-expand';
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 20 20');
    svg.setAttribute('width', '16');
    svg.setAttribute('height', '16');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(svg.namespaceURI, 'path');
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '1.6');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    svg.append(path);
    expand.append(svg);
    const layout = () => {
      expand.title = t(expanded ? '还原预览' : '放大预览');
      expand.setAttribute('aria-label', expand.title);
      expand.setAttribute('aria-pressed', String(expanded));
      path.setAttribute('d', expanded
        ? 'M3 12h5v5M17 8h-5V3M8 12l-5 5M12 8l5-5'
        : 'M3 12v5h5M17 8V3h-5M3 17l6-6M17 3l-6 6');
      const aspect = bitmap && focus?.bottomRatio
        ? (focus.bottomRatio - focus.topRatio) * bitmap.height / (focus.widthRatio * bitmap.width)
        : undefined;
      positionCard(card, body, anchor, expanded, aspect, point);
      if (bitmap && focus) drawPreview(body, bitmap, focus, expanded);
    };
    expand.addEventListener('click', () => {
      expanded = !expanded;
      layout();
    });
    const jump = document.createElement('button');
    jump.type = 'button';
    jump.className = 'pdf-link-peek-jump';
    const fromTranslation = options.translationContainer?.contains(anchor);
    if (fromTranslation) previewViewport = viewport();
    jump.textContent = fromTranslation ? t('查看原文') : t('跳转 →');
    // A FitH link has no horizontal coordinate. Wait for the preview to
    // locate the column before navigating a translated citation.
    jump.disabled = Boolean(fromTranslation);
    jump.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      dismiss();
      if (epoch === options.getDocumentEpoch() && rotation === options.getViewRotation() &&
          anchor.isConnected && anchor.getClientRects().length && !options.isBusyInteracting?.()) {
        options.onJump(target, event.detail === 0, anchor, focus);
      }
    });
    const pinBtn = options.onPin ? document.createElement('button') : undefined;
    if (pinBtn) {
      pinBtn.type = 'button';
      pinBtn.className = 'pdf-link-peek-pin';
      pinBtn.textContent = t('钉住');
      pinBtn.title = t('钉住到角落画中画，翻页时持续对照');
      pinBtn.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        const canvas = body.querySelector('canvas');
        if (!canvas || !canvas.width || !canvas.height) return;
        try {
          const dataUrl = canvas.toDataURL('image/png');
          options.onPin?.({
            label: target.destinationLabel,
            pageNumber: target.pageNumber,
            ratio: target.ratio,
            dataUrl,
          });
          dismiss();
        } catch {
          // Ignore tainted canvas errors
        }
      });
    }
    head.append(label, expand, jump, ...(pinBtn ? [pinBtn] : []));
    card.append(head, body);
    card.addEventListener('pointerenter', clearTimers);
    card.addEventListener('pointerleave', scheduleDismiss);
    card.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return;
      if ((event.shiftKey && event.target === (expand.hidden ? jump : expand)) ||
          (!event.shiftKey && event.target === (jump.disabled ? expand : jump))) {
        // Resume the document's tab order rather than the end of document.body.
        if (event.shiftKey) event.preventDefault();
        dismiss();
        anchor.focus({ preventScroll: true });
      }
    });
    const leave = (event: Event) => {
      if (event.target instanceof Node && !card.contains(event.target) && event.target !== anchor) dismiss();
    };
    document.addEventListener('focusin', leave, { capture: true, signal: controller.signal });
    document.addEventListener('pointerdown', leave, { capture: true, signal: controller.signal });
    document.addEventListener('selectionchange', () => {
      if (selectingText()) dismiss();
    }, { signal: controller.signal });
    document.body.append(card);
    activeCard = card;
    layout();

    void renderOrGetPageBitmap(pdf, epoch, target.pageNumber, rotation, controller.signal)
      .then(rendered => {
        if (controller.signal.aborted || activeCard !== card) return;
        if (!anchor.isConnected || !anchor.getClientRects().length || epoch !== options.getDocumentEpoch() ||
            rotation !== options.getViewRotation() || options.isBusyInteracting?.()) return dismiss();
        bitmap = rendered;
        focus = pdfLinkPreviewFocus(bitmap.items, bitmap.width, bitmap.height, target);
        jump.disabled = false;
        if (focus.column) card.dataset.column = focus.column;
        layout();
      })
      .catch(() => {
        if (controller.signal.aborted || activeCard !== card) return;
        if (!fromTranslation || !anchor.isConnected || epoch !== options.getDocumentEpoch() ||
            rotation !== options.getViewRotation()) return dismiss();
        // A failed bitmap must not strand a verified link.
        card.dataset.unavailable = 'true';
        body.textContent = t('预览不可用，仍可跳转到此页');
        if (document.activeElement === expand) anchor.focus({ preventScroll: true });
        expand.hidden = true;
        jump.disabled = false;
        positionCard(card, body, anchor, false, undefined, point);
      });
  }

  function scheduleDismiss(): void {
    if (leaveTimer !== undefined) clearTimeout(leaveTimer);
    leaveTimer = setTimeout(() => {
      if (!activeCard?.contains(document.activeElement)) dismiss();
    }, 160);
  }

  function bindInternalLink(
    anchor: HTMLElement,
    target: ResolvedPdfLinkDestination,
    previewOnClick = false,
  ): void {
    anchor.setAttribute('aria-keyshortcuts', 'Alt+Enter');
    anchor.addEventListener('pointerenter', event => {
      if (event.pointerType === 'touch' || activeCard?.contains(document.activeElement)) return;
      // Moving across another citation cancels its pending hover. Retire the
      // previous preview now so a quick exit cannot cancel its only close timer.
      if (activeAnchor && activeAnchor !== anchor) dismiss();
      else clearTimers();
      if (activeAnchor === anchor && activeCard?.isConnected) return;
      hoverTimer = setTimeout(() => {
        hoverTimer = undefined;
        showForLink(anchor, target, { x: event.clientX, y: event.clientY });
      }, event.altKey ? 40 : 260);
    });
    anchor.addEventListener('pointerleave', () => {
      if (hoverTimer !== undefined) {
        clearTimeout(hoverTimer);
        hoverTimer = undefined;
      }
      if (activeAnchor === anchor) scheduleDismiss();
    });
    if (previewOnClick) {
      anchor.ariaExpanded = 'false';
      anchor.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();
        clearTimers();
        showForLink(anchor, target, { x: event.clientX, y: event.clientY });
      });
    } else {
      anchor.addEventListener('pointerdown', dismiss);
    }
    anchor.addEventListener('keydown', event => {
      if ((event.altKey && event.key === 'Enter') || (previewOnClick && ['Enter', ' '].includes(event.key))) {
        event.preventDefault();
        event.stopPropagation();
        clearTimers();
        showForLink(anchor, target);
      } else if (event.key === 'Tab' && !event.shiftKey && activeAnchor === anchor && activeCard) {
        event.preventDefault();
        activeCard.querySelector<HTMLButtonElement>('button:not([hidden]):enabled')?.focus({ preventScroll: true });
      }
    });
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !activeCard) return;
    const restore = activeCard.contains(document.activeElement) ? activeAnchor : undefined;
    const ownsFocus = restore || document.activeElement === activeAnchor ||
      (activeAnchor && options.translationContainer?.contains(activeAnchor));
    dismiss();
    if (ownsFocus) {
      event.preventDefault();
      event.stopImmediatePropagation();
      restore?.focus({ preventScroll: true });
    }
  };
  options.scrollContainer.addEventListener('scroll', onViewportChange, { passive: true });
  options.translationContainer?.addEventListener('scroll', onViewportChange, { passive: true });
  window.addEventListener('resize', onViewportChange, { passive: true });
  window.addEventListener('keydown', onKeyDown, true);

  return {
    bindInternalLink,
    dismiss,
    clearCache,
    dispose() {
      dismiss();
      clearCache();
      options.scrollContainer.removeEventListener('scroll', onViewportChange);
      options.translationContainer?.removeEventListener('scroll', onViewportChange);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('keydown', onKeyDown, true);
    },
  };
}
