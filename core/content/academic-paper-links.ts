import { t } from '../i18n/ui-language';
import type { RuntimeMessage } from '../messaging/messages';

export type AcademicPaperPlatform =
  | 'arxiv'
  | 'openreview'
  | 'huggingface'
  | 'acl'
  | 'cvf'
  | 'pmlr'
  | 'pmc';

export interface AcademicPaperPdfTarget {
  platform: AcademicPaperPlatform;
  pdfUrl: string;
  anchor: HTMLAnchorElement;
}

const ENTRY_ATTR = 'data-pi-academic-pdf-entry';
const STYLE_ID = 'pi-academic-pdf-entry-style';

function parseHttpUrl(raw: string | undefined, base?: string): URL | undefined {
  if (!raw) return undefined;
  try {
    const parsed = base ? new URL(raw, base) : new URL(raw);
    return !parsed.username && !parsed.password &&
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') ? parsed : undefined;
  } catch {
    return undefined;
  }
}

function paperHost(host: string, domain: string): boolean {
  return host === domain || host.endsWith('.' + domain);
}

function sameArxivPaper(articleId: string, pdfId: string): boolean {
  return pdfId === articleId || pdfId.replace(/v\d+$/iu, '') === articleId;
}

export function detectAcademicPaperPlatform(
  pageUrl: string,
): AcademicPaperPlatform | undefined {
  const url = parseHttpUrl(pageUrl);
  if (!url) return undefined;
  const host = url.hostname.toLowerCase();
  if (paperHost(host, 'arxiv.org') && url.pathname.startsWith('/abs/')) {
    return 'arxiv';
  }
  if (
    paperHost(host, 'openreview.net') &&
    (url.pathname === '/forum' || url.pathname.startsWith('/forum/'))
  ) {
    return 'openreview';
  }
  if (
    (host === 'huggingface.co' || host === 'www.huggingface.co') &&
    /^\/papers\/\d{4}\.\d{4,5}(?:v\d+)?\/?$/iu.test(url.pathname)
  ) {
    return 'huggingface';
  }
  if (
    paperHost(host, 'aclanthology.org') &&
    /^\/[A-Za-z0-9._-]+\/?$/u.test(url.pathname) &&
    !/\.pdf$/iu.test(url.pathname) &&
    !/^\/(?:events|venues|sigs|people|volumes|anthology|faq|info|posts)\/?$/iu.test(url.pathname)
  ) {
    return 'acl';
  }
  if (host === 'openaccess.thecvf.com' && /\/html\/[^/]+\.html$/iu.test(url.pathname)) {
    return 'cvf';
  }
  if (host === 'proceedings.mlr.press' && /^\/v\d+\/[^/]+\.html$/iu.test(url.pathname)) {
    return 'pmlr';
  }
  if (
    ((host === 'pmc.ncbi.nlm.nih.gov' && /^\/articles\/PMC\d+\/?$/iu.test(url.pathname)) ||
      ((host === 'ncbi.nlm.nih.gov' || host === 'www.ncbi.nlm.nih.gov') &&
        /^\/pmc\/articles\/PMC\d+\/?$/iu.test(url.pathname)))
  ) {
    return 'pmc';
  }
  return undefined;
}

type PaperLink = Pick<AcademicPaperPdfTarget, 'anchor' | 'pdfUrl'>;

function articlePdfLink(
  platform: Exclude<AcademicPaperPlatform, 'openreview' | 'arxiv'>,
  page: URL,
  doc: Document,
): PaperLink | undefined {
  const slug = page.pathname.split('/').filter(Boolean).at(-1)!.replace(/\.html$/iu, '');
  const volume = page.pathname.split('/')[1];
  const candidates = new Map<string, PaperLink>();
  let abstract: PaperLink | undefined;
  for (const anchor of doc.querySelectorAll<HTMLAnchorElement>('a[href]')) {
    const href = anchor.getAttribute('href');
    if (!href || !/(?:\.pdf(?:[?#]|$)|(?:^|\/)(?:pdf|abs)(?:[/?#]|$))/iu.test(href)) continue;
    const url = parseHttpUrl(href, page.href);
    if (!url) continue;
    const path = url.pathname;
    if (platform === 'huggingface') {
      if (!paperHost(url.hostname, 'arxiv.org')) continue;
      const match = /^\/(pdf|abs)\/(\d{4}\.\d{4,5}(?:v\d+)?)(?:\.pdf)?\/?$/iu.exec(path);
      if (!match) continue;
      const id = match[2]!;
      if (!sameArxivPaper(slug, id)) continue;
      if (match[1] === 'abs') {
        if (id === slug) abstract = { anchor, pdfUrl: 'https://arxiv.org/pdf/' + id };
        continue;
      }
      if (id === slug) return { anchor, pdfUrl: url.href };
    } else if (platform === 'pmc') {
      if (!['pmc.ncbi.nlm.nih.gov', 'ncbi.nlm.nih.gov', 'www.ncbi.nlm.nih.gov'].includes(url.hostname)) continue;
      const match = /^\/(?:pmc\/)?articles\/(PMC\d+)\/pdf(?:\/([^/]*))?$/iu.exec(path);
      if (!match || match[1] !== slug) continue;
      const filename = match[2] ?? '';
      if (filename && (!/\.pdf$/iu.test(filename) ||
          /(?:^|[._-])(?:supp(?:l|lement(?:al|ary)?)?|appendix|mmc|s\d+|si)\d*(?:[._-]|$)/iu.test(filename))) continue;
    } else {
      if (url.hostname !== page.hostname) continue;
      if (platform === 'acl' && path !== '/' + slug + '.pdf') continue;
      if (platform === 'cvf') {
        const prefix = page.pathname.slice(0, page.pathname.lastIndexOf('/html/'));
        const paper = '/papers/' + slug + '.pdf';
        if (path !== prefix + paper && path !== '/content' + paper) continue;
      }
      if (platform === 'pmlr' && path !== '/' + volume + '/' + slug + '.pdf' &&
          path !== '/' + volume + '/' + slug + '/' + slug + '.pdf') continue;
    }
    if (!candidates.has(url.href)) candidates.set(url.href, { anchor, pdfUrl: url.href });
  }
  if (abstract || !candidates.size) return abstract;
  if (candidates.size === 1) return candidates.values().next().value;

  // A primary button or citation metadata may break a tie, but it cannot
  // promote a different article, an attachment or an arbitrary external URL.
  const metadata = doc.querySelector<HTMLMetaElement>('meta[name="citation_pdf_url"]');
  const preferred = parseHttpUrl(metadata?.getAttribute('content') ?? undefined, page.href);
  if (preferred && candidates.has(preferred.href)) return candidates.get(preferred.href);
  const primary = [...candidates.values()].filter(({ anchor }) =>
    anchor.matches?.('.acl-paper-link-block a, a.btn-primary, a.citation_pdf_url, a[data-action="download-pdf"]'));
  return primary.length === 1 ? primary[0] : undefined;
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
    if (!resolved || !paperHost(resolved.hostname, 'arxiv.org') || !resolved.pathname.startsWith('/pdf/')) {
      return undefined;
    }
    const id = new URL(pageUrl).pathname.slice('/abs/'.length).replace(/\/$/u, '');
    const pdfId = resolved.pathname.slice('/pdf/'.length).replace(/(?:\.pdf)?\/?$/iu, '');
    if (!id || !sameArxivPaper(id, pdfId)) return undefined;
    return { platform, pdfUrl: resolved.href, anchor };
  }

  if (platform === 'openreview') {
    const primary = doc.querySelector<HTMLAnchorElement>('a.citation_pdf_url[href]') ??
      doc.querySelector<HTMLAnchorElement>('a.note_content_pdf[href]');
    // A marked revision can change IDs in place. Unmarked links in comments
    // are only relevant when they identify the current forum submission.
    const forumId = new URL(pageUrl).searchParams.get('id');
    const anchors = primary ? [primary] : doc.querySelectorAll<HTMLAnchorElement>('a[href*="/pdf?"]');
    for (const anchor of anchors) {
      const pdf = parseHttpUrl(anchor.getAttribute('href') ?? undefined, pageUrl);
      if (!pdf || !paperHost(pdf.hostname, 'openreview.net') || !/^\/pdf\/?$/u.test(pdf.pathname)) continue;
      const id = pdf.searchParams.get('id');
      if (!id?.trim() || (!primary && id !== forumId)) continue;
      return { platform, pdfUrl: pdf.href, anchor };
    }
    return undefined;
  }

  const match = articlePdfLink(platform, new URL(pageUrl), doc);
  return match ? { platform, ...match } : undefined;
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
      gap: 6px;
      margin: 0;
      padding: 3px 10px 3px 8px;
      border: 1px solid rgba(29, 53, 115, 0.24);
      border-radius: 7px;
      background: rgba(29, 53, 115, 0.05);
      color: #1d3573;
      font: 550 12px/1.45 Inter, "Segoe UI", system-ui, -apple-system, sans-serif;
      text-decoration: none;
      cursor: pointer;
      vertical-align: middle;
      transition: background-color 120ms ease, border-color 120ms ease;
    }
    [${ENTRY_ATTR}] .pi-academic-entry-logo {
      display: block;
      width: 14px;
      height: 14px;
      flex: none;
      object-fit: contain;
    }
    [${ENTRY_ATTR}]:hover {
      background: rgba(29, 53, 115, 0.11);
      border-color: rgba(29, 53, 115, 0.42);
    }
    [${ENTRY_ATTR}]:focus-visible {
      outline: 2px solid #2563eb;
      outline-offset: 2px;
    }
    [${ENTRY_ATTR}]:not([${ENTRY_ATTR}="arxiv"]) {
      margin-left: 8px;
    }
    li[data-pi-academic-pdf-item="arxiv"] {
      margin-top: 4px;
      list-style: none;
    }
    @media (prefers-color-scheme: dark) {
      [${ENTRY_ATTR}] {
        border-color: rgba(255, 255, 255, 0.2);
        background: rgba(255, 255, 255, 0.08);
        color: #ededed;
      }
      [${ENTRY_ATTR}] .pi-academic-entry-logo {
        filter: brightness(0) invert(0.92);
      }
      [${ENTRY_ATTR}]:hover {
        background: rgba(255, 255, 255, 0.14);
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
  const logoUrl =
    typeof browser !== 'undefined' && typeof browser.runtime?.getURL === 'function'
      ? browser.runtime.getURL('/brand/pi_logo.png')
      : '';
  const applyButtonLabels = (button: HTMLButtonElement): void => {
    const labelText = t('用 Pi 阅读');
    const title = t('在 Pi PDF 阅读器中打开并支持双栏双语精读');
    if (logoUrl) {
      let img = button.querySelector?.<HTMLImageElement>('img.pi-academic-entry-logo') ?? null;
      let span = button.querySelector?.<HTMLSpanElement>('span.pi-academic-entry-label') ?? null;
      if (!img || !span) {
        button.textContent = '';
        img = doc.createElement('img');
        img.setAttribute('class', 'pi-academic-entry-logo');
        img.setAttribute('src', logoUrl);
        img.setAttribute('alt', '');
        span = doc.createElement('span');
        span.setAttribute('class', 'pi-academic-entry-label');
        button.append(img, span);
      }
      if (span.textContent !== labelText) span.textContent = labelText;
    } else if (button.textContent !== labelText) {
      button.textContent = labelText;
    }
    if (button.title !== title) button.title = title;
    if (button.getAttribute('aria-label') !== title) button.setAttribute('aria-label', title);
  };

  const dynamicSpa = platform === 'openreview' || platform === 'huggingface';
  let disposed = false;
  const sync = (): void => {
    if (disposed) return;
    const target = resolveAcademicPaperPdfTarget(currentUrl(), doc);
    const existing = doc.querySelector<HTMLButtonElement>(`button[${ENTRY_ATTR}]`);
    if (!target) {
      existing?.remove();
      return;
    }
    if (existing) {
      if (existing.dataset.piPdfUrl !== target.pdfUrl) {
        existing.dataset.piPdfUrl = target.pdfUrl;
      }
      if (dynamicSpa && target.anchor.nextElementSibling !== existing) {
        target.anchor.after(existing);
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
      const current = resolveAcademicPaperPdfTarget(currentUrl(), doc);
      if (!current || current.pdfUrl !== button.dataset.piPdfUrl) {
        sync();
        return;
      }
      openPdf(current.pdfUrl);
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
  if (dynamicSpa && typeof MutationObserver !== 'undefined' && doc.body) {
    observer = new MutationObserver(() => {
      if (scheduled) return;
      scheduled = true;
      queueMicrotask(() => {
        scheduled = false;
        sync();
      });
    });
    observer.observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['href'] });
  }

  const cleanup = (): void => {
    disposed = true;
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
