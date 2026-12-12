import { t } from '../i18n/ui-language';
import type { RuntimeMessage } from '../messaging/messages';

export interface AcademicPaperPdfTarget {
  platform: 'arxiv' | 'openreview';
  pdfUrl: string;
  anchor: HTMLAnchorElement;
}

const ENTRY_ATTR = 'data-pi-academic-pdf-entry';
const STYLE_ID = 'pi-academic-pdf-entry-style';

function parseHttpUrl(raw: string | undefined, base?: string): URL | undefined {
  if (!raw) return undefined;
  try {
    const parsed = base ? new URL(raw, base) : new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed : undefined;
  } catch {
    return undefined;
  }
}

export function detectAcademicPaperPlatform(
  pageUrl: string,
): 'arxiv' | 'openreview' | undefined {
  const url = parseHttpUrl(pageUrl);
  if (!url) return undefined;
  const host = url.hostname.toLowerCase();
  if ((host === 'arxiv.org' || host.endsWith('.arxiv.org')) && url.pathname.startsWith('/abs/')) {
    return 'arxiv';
  }
  if (
    (host === 'openreview.net' || host.endsWith('.openreview.net')) &&
    (url.pathname === '/forum' || url.pathname.startsWith('/forum/'))
  ) {
    return 'openreview';
  }
  return undefined;
}

export function resolveAcademicPaperPdfTarget(
  pageUrl: string,
  doc: Document,
): AcademicPaperPdfTarget | undefined {
  const platform = detectAcademicPaperPlatform(pageUrl);
  if (!platform) return undefined;

  if (platform === 'arxiv') {
    const anchor =
      doc.querySelector<HTMLAnchorElement>('a.download-pdf[href]') ??
      doc.querySelector<HTMLAnchorElement>('.full-text ul li a[href*="/pdf/"]');
    if (!anchor) return undefined;
    const resolved = parseHttpUrl(anchor.getAttribute('href') ?? undefined, pageUrl);
    if (!resolved) return undefined;
    return {
      platform: 'arxiv',
      pdfUrl: resolved.href,
      anchor,
    };
  }

  const anchor =
    doc.querySelector<HTMLAnchorElement>('a.citation_pdf_url[href]') ??
    doc.querySelector<HTMLAnchorElement>('a.note_content_pdf[href]') ??
    doc.querySelector<HTMLAnchorElement>('a[href^="/pdf?id="], a[href*="openreview.net/pdf?id="]');
  if (!anchor) return undefined;
  const resolved = parseHttpUrl(anchor.getAttribute('href') ?? undefined, pageUrl);
  if (!resolved) return undefined;
  return {
    platform: 'openreview',
    pdfUrl: resolved.href,
    anchor,
  };
}

function ensureAcademicEntryStyles(doc: Document): void {
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    [${ENTRY_ATTR}] {
      box-sizing: border-box;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      margin: 0;
      padding: 3px 9px;
      border: 1px solid rgba(79, 70, 229, 0.28);
      border-radius: 6px;
      background: rgba(79, 70, 229, 0.06);
      color: #4338ca;
      font: 600 12px/1.45 Inter, "Segoe UI", system-ui, -apple-system, sans-serif;
      text-decoration: none;
      cursor: pointer;
      vertical-align: middle;
      transition: background-color 120ms ease, border-color 120ms ease;
    }
    [${ENTRY_ATTR}]:hover {
      background: rgba(79, 70, 229, 0.12);
      border-color: rgba(79, 70, 229, 0.45);
    }
    [${ENTRY_ATTR}]:focus-visible {
      outline: 2px solid #4f46e5;
      outline-offset: 2px;
    }
    [${ENTRY_ATTR}="openreview"] {
      margin-left: 8px;
    }
    li[data-pi-academic-pdf-item="arxiv"] {
      margin-top: 4px;
      list-style: none;
    }
    @media (prefers-color-scheme: dark) {
      [${ENTRY_ATTR}] {
        border-color: rgba(165, 180, 252, 0.32);
        background: rgba(99, 102, 241, 0.14);
        color: #c7d2fe;
      }
      [${ENTRY_ATTR}]:hover {
        background: rgba(99, 102, 241, 0.22);
      }
    }
  `;
  (doc.head ?? doc.documentElement).append(style);
}

function defaultOpenInPiReader(pdfUrl: string): void {
  void browser.runtime
    .sendMessage({
      type: 'OPEN_PDF_VIEWER',
      payload: {
        url: pdfUrl,
        allowViewerPermissionPrompt: true,
      },
    } satisfies RuntimeMessage)
    .catch(() => undefined);
}

export interface EnhanceAcademicPaperLinksOptions {
  doc?: Document;
  pageUrl?: string;
  onOpenPdf?: (pdfUrl: string) => void;
  onInvalidated?: (cleanup: () => void) => void;
}

export interface AcademicPaperLinksController {
  cleanup(): void;
  refreshLabels(): void;
}

export function enhanceAcademicPaperLinks(
  options: EnhanceAcademicPaperLinksOptions = {},
): AcademicPaperLinksController {
  const doc = options.doc ?? document;
  const currentUrl = () => options.pageUrl ?? doc.defaultView?.location?.href ?? location.href;
  const platform = detectAcademicPaperPlatform(currentUrl());
  if (!platform) return { cleanup() {}, refreshLabels() {} };

  const openPdf = options.onOpenPdf ?? defaultOpenInPiReader;
  const applyButtonLabels = (button: HTMLButtonElement): void => {
    button.textContent = `π ${t('用 Pi 阅读')}`;
    button.title = t('在 Pi PDF 阅读器中打开并支持双栏双语精读');
    button.setAttribute('aria-label', button.title);
  };

  const sync = (): void => {
    const target = resolveAcademicPaperPdfTarget(currentUrl(), doc);
    if (!target) return;
    const existing = doc.querySelector<HTMLButtonElement>(`button[${ENTRY_ATTR}]`);
    if (existing) {
      if (existing.dataset.piPdfUrl !== target.pdfUrl) {
        existing.dataset.piPdfUrl = target.pdfUrl;
      }
      applyButtonLabels(existing);
      return;
    }

    ensureAcademicEntryStyles(doc);
    const button = doc.createElement('button');
    button.type = 'button';
    button.setAttribute(ENTRY_ATTR, target.platform);
    button.dataset.piPdfUrl = target.pdfUrl;
    applyButtonLabels(button);
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      const destination = button.dataset.piPdfUrl ?? target.pdfUrl;
      openPdf(destination);
    });

    if (target.platform === 'arxiv') {
      const parentLi = target.anchor.closest('li');
      if (parentLi?.parentElement) {
        const item = doc.createElement('li');
        item.dataset.piAcademicPdfItem = 'arxiv';
        item.append(button);
        parentLi.after(item);
        return;
      }
    }
    target.anchor.after(button);
  };

  sync();

  let observer: MutationObserver | undefined;
  let scheduled = false;
  if (platform === 'openreview' && typeof MutationObserver !== 'undefined' && doc.body) {
    observer = new MutationObserver(() => {
      if (scheduled) return;
      scheduled = true;
      queueMicrotask(() => {
        scheduled = false;
        sync();
      });
    });
    observer.observe(doc.body, { childList: true, subtree: true });
  }

  const cleanup = (): void => {
    observer?.disconnect();
    observer = undefined;
    for (const item of doc.querySelectorAll('[data-pi-academic-pdf-item]')) item.remove();
    for (const button of doc.querySelectorAll(`[${ENTRY_ATTR}]`)) button.remove();
    doc.getElementById(STYLE_ID)?.remove();
  };

  const refreshLabels = (): void => {
    for (const button of doc.querySelectorAll<HTMLButtonElement>(`[${ENTRY_ATTR}]`)) {
      applyButtonLabels(button);
    }
  };

  options.onInvalidated?.(cleanup);
  return { cleanup, refreshLabels };
}
