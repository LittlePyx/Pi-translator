import { msg, t } from '../../core/i18n/ui-language';

export interface PdfPortalPinPayload {
  label: string;
  pageNumber: number;
  ratio?: number | undefined;
  dataUrl: string;
}

export interface PdfPortalController {
  pin(payload: PdfPortalPinPayload): void;
  clearAll(): void;
  count(): number;
}

const MAX_PORTALS = 2;

/**
 * Sioyek-inspired Picture-in-Picture Portal pin window for Pi PDF.
 * Lets readers keep up to 2 figures, tables, or equations pinned in view
 * while scrolling freely through the rest of the paper.
 */
export function createPdfPortalController(options: {
  onJump: (target: { pageNumber: number; ratio: number }) => void;
}): PdfPortalController {
  const portals: HTMLElement[] = [];

  const clampPortalToViewport = (card: HTMLElement) => {
    if (!card.style.left || card.style.left === 'auto') return;
    const rect = card.getBoundingClientRect();
    const maxX = Math.max(8, window.innerWidth - Math.min(rect.width, window.innerWidth - 16) - 8);
    const maxY = Math.max(8, window.innerHeight - Math.min(rect.height, window.innerHeight - 16) - 8);
    const nextLeft = Math.max(8, Math.min(maxX, rect.left));
    const nextTop = Math.max(8, Math.min(maxY, rect.top));
    card.style.left = `${nextLeft}px`;
    card.style.top = `${nextTop}px`;
  };

  const onWindowResize = () => {
    for (const card of portals) clampPortalToViewport(card);
  };

  let resizeBound = false;
  const syncResizeListener = () => {
    if (portals.length > 0 && !resizeBound) {
      window.addEventListener('resize', onWindowResize);
      resizeBound = true;
    } else if (portals.length === 0 && resizeBound) {
      window.removeEventListener('resize', onWindowResize);
      resizeBound = false;
    }
  };

  const removePortal = (card: HTMLElement) => {
    const idx = portals.indexOf(card);
    if (idx >= 0) portals.splice(idx, 1);
    card.remove();
    syncResizeListener();
  };

  const pin = (payload: PdfPortalPinPayload) => {
    while (portals.length >= MAX_PORTALS) {
      const oldest = portals.shift();
      oldest?.remove();
    }

    const card = document.createElement('aside');
    card.className = 'pdf-portal-card';
    card.setAttribute('aria-label', msg`已钉住：${payload.label}`);

    const offsetIndex = portals.length;
    card.style.right = `${20 + offsetIndex * 24}px`;
    card.style.bottom = `${20 + offsetIndex * 28}px`;

    const header = document.createElement('header');
    header.className = 'pdf-portal-header';

    const titleBtn = document.createElement('button');
    titleBtn.type = 'button';
    titleBtn.className = 'pdf-portal-title';
    titleBtn.title = msg`跳转到第 ${payload.pageNumber} 页`;
    titleBtn.textContent = payload.label.includes(String(payload.pageNumber))
      ? payload.label
      : `${msg`第 ${payload.pageNumber} 页`} · ${payload.label}`;
    titleBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      options.onJump({ pageNumber: payload.pageNumber, ratio: payload.ratio ?? 0 });
    });

    const controls = document.createElement('div');
    controls.className = 'pdf-portal-controls';

    let scale = 1;
    const img = document.createElement('img');
    img.className = 'pdf-portal-image';
    img.src = payload.dataUrl;
    img.alt = payload.label;
    img.draggable = false;

    const applyScale = (next: number) => {
      scale = Math.max(0.6, Math.min(2.4, Number(next.toFixed(2))));
      img.style.width = `${Math.round(scale * 100)}%`;
    };

    const zoomOut = document.createElement('button');
    zoomOut.type = 'button';
    zoomOut.textContent = '−';
    zoomOut.title = t('缩小画中画');
    zoomOut.setAttribute('aria-label', t('缩小画中画'));
    zoomOut.addEventListener('click', (e) => { e.stopPropagation(); applyScale(scale - 0.2); });

    const zoomIn = document.createElement('button');
    zoomIn.type = 'button';
    zoomIn.textContent = '+';
    zoomIn.title = t('放大画中画');
    zoomIn.setAttribute('aria-label', t('放大画中画'));
    zoomIn.addEventListener('click', (e) => { e.stopPropagation(); applyScale(scale + 0.2); });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '×';
    closeBtn.title = t('取消钉住');
    closeBtn.setAttribute('aria-label', t('取消钉住'));
    closeBtn.addEventListener('click', (e) => { e.stopPropagation(); removePortal(card); });

    controls.append(zoomOut, zoomIn, closeBtn);
    header.append(titleBtn, controls);

    const viewport = document.createElement('div');
    viewport.className = 'pdf-portal-viewport';
    viewport.append(img);
    viewport.addEventListener(
      'wheel',
      (event) => {
        if (!event.ctrlKey && !event.metaKey) return;
        event.preventDefault();
        applyScale(scale + (event.deltaY < 0 ? 0.15 : -0.15));
      },
      { passive: false },
    );

    // Smooth dragging by header
    let dragOrigin: { startX: number; startY: number; left: number; top: number } | null = null;
    header.addEventListener('pointerdown', (event) => {
      if ((event.target as Element | null)?.closest('button')) return;
      const rect = card.getBoundingClientRect();
      card.style.left = `${rect.left}px`;
      card.style.top = `${rect.top}px`;
      card.style.right = 'auto';
      card.style.bottom = 'auto';
      dragOrigin = {
        startX: event.clientX,
        startY: event.clientY,
        left: rect.left,
        top: rect.top,
      };
      header.setPointerCapture(event.pointerId);
    });
    header.addEventListener('pointermove', (event) => {
      if (!dragOrigin) return;
      const maxX = Math.max(8, window.innerWidth - card.offsetWidth - 8);
      const maxY = Math.max(8, window.innerHeight - card.offsetHeight - 8);
      const nextLeft = Math.max(8, Math.min(maxX, dragOrigin.left + (event.clientX - dragOrigin.startX)));
      const nextTop = Math.max(8, Math.min(maxY, dragOrigin.top + (event.clientY - dragOrigin.startY)));
      card.style.left = `${nextLeft}px`;
      card.style.top = `${nextTop}px`;
    });
    const endDrag = () => { dragOrigin = null; };
    header.addEventListener('pointerup', endDrag);
    header.addEventListener('pointercancel', endDrag);

    card.append(header, viewport);
    document.body.append(card);
    portals.push(card);
    syncResizeListener();
  };

  return {
    pin,
    clearAll() {
      while (portals.length) portals.pop()?.remove();
      syncResizeListener();
    },
    count: () => portals.length,
  };
}
