import { uiHtml } from '../i18n/ui-language';
import { splitMarkdownTableRow } from '../translation/table-output-validation';

export interface PdfDocumentMarkdownTable {
  caption: string;
  headers: string[];
  rows: string[][];
  trailing: string;
}

export interface PdfTranslationContentTarget {
  container: HTMLElement;
  text: string;
  renderLatex: boolean;
}

export function parsePdfDocumentMarkdownTable(
  value: string,
): PdfDocumentMarkdownTable | undefined {
  const lines = value.replace(/\r\n?/gu, '\n').split('\n');
  for (let separatorIndex = 1; separatorIndex < lines.length; separatorIndex += 1) {
    const separator = lines[separatorIndex]!.trim();
    if (!/^\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)*\|?$/u.test(separator)) continue;
    const headers = splitMarkdownTableRow(lines[separatorIndex - 1]!);
    const separators = splitMarkdownTableRow(separator);
    if (headers.length < 1 || separators.length !== headers.length) continue;
    const rows: string[][] = [];
    let cursor = separatorIndex + 1;
    while (cursor < lines.length) {
      const line = lines[cursor]!.trim();
      if (!line.includes('|')) break;
      const cells = splitMarkdownTableRow(line);
      if (cells.length !== headers.length) break;
      rows.push(cells);
      cursor += 1;
    }
    if (!rows.length) continue;
    return {
      caption: lines.slice(0, separatorIndex - 1).join('\n').trim(),
      headers,
      rows,
      trailing: lines.slice(cursor).join('\n').trim(),
    };
  }
  return undefined;
}

export async function renderPdfDocumentMarkdownTable(
  container: HTMLElement,
  text: string,
  renderLatex: boolean,
  renderContents: (targets: PdfTranslationContentTarget[]) => Promise<unknown>,
): Promise<boolean> {
  const parsed = parsePdfDocumentMarkdownTable(text);
  if (!parsed) return false;
  const doc = container.ownerDocument;
  container.replaceChildren();
  const renderTargets: PdfTranslationContentTarget[] = [];
  if (parsed.caption) {
    const caption = doc.createElement('div');
    caption.className = 'pdf-document-table-caption';
    container.append(caption);
    renderTargets.push({
      container: caption,
      text: parsed.caption,
      renderLatex,
    });
  }
  const scroll = doc.createElement('div');
  scroll.className = 'pdf-document-table-scroll';
  const table = doc.createElement('table');
  table.className = 'pdf-document-table';
  const head = doc.createElement('thead');
  const headRow = doc.createElement('tr');
  for (const headerText of parsed.headers) {
    const cell = doc.createElement('th');
    cell.scope = 'col';
    headRow.append(cell);
    renderTargets.push({
      container: cell,
      text: headerText,
      renderLatex,
    });
  }
  head.append(headRow);
  const body = doc.createElement('tbody');
  for (const row of parsed.rows) {
    const rowElement = doc.createElement('tr');
    for (const cellText of row) {
      const cell = doc.createElement('td');
      rowElement.append(cell);
      renderTargets.push({
        container: cell,
        text: cellText,
        renderLatex,
      });
    }
    body.append(rowElement);
  }
  table.append(head, body);
  scroll.append(table);
  container.append(scroll);
  if (parsed.trailing) {
    const trailing = doc.createElement('div');
    trailing.className = 'pdf-document-table-trailing';
    container.append(trailing);
    renderTargets.push({
      container: trailing,
      text: parsed.trailing,
      renderLatex,
    });
  }
  await renderContents(renderTargets);
  return true;
}

export function openPdfLayoutTranslationPreview(): Window | undefined {
  const preview = window.open('', '_blank');
  if (!preview) return undefined;
  preview.document.open();
  preview.document.write(uiHtml`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>正在生成原页对照翻译 PDF</title><style>body{display:grid;min-height:100vh;margin:0;place-items:center;background:#f4f5f8;color:#364152;font:14px/1.6 "Segoe UI","Microsoft YaHei",sans-serif}main{max-width:420px;padding:28px;text-align:center}strong{display:block;margin-bottom:8px;color:#302d85;font-size:18px}</style></head><body><main><strong>正在本地生成原页对照翻译页…</strong><span>每张原页会完整保留；不会产生新的翻译或 OCR 请求。</span></main></body></html>`);
  preview.document.close();
  return preview;
}

export function showPdfLayoutTranslationPreviewError(
  preview: Window,
  message: string,
): void {
  if (preview.closed) return;
  preview.document.open();
  preview.document.write(uiHtml`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>原页对照翻译 PDF 生成失败</title><style>body{display:grid;min-height:100vh;margin:0;place-items:center;background:#f8f5f5;color:#5f2730;font:14px/1.65 "Segoe UI","Microsoft YaHei",sans-serif}main{max-width:520px;padding:30px}strong{display:block;margin-bottom:8px;font-size:18px}</style></head><body><main><strong>原页对照翻译 PDF 生成失败</strong><span>${message.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')}</span></main></body></html>`);
  preview.document.close();
}

export function hydratePdfLayoutTranslationFragments(
  preview: Window,
  fragments: ReadonlyMap<string, readonly Node[]>,
): void {
  for (const placeholder of preview.document.querySelectorAll<HTMLElement>(
    '[data-layout-block-id]',
  )) {
    const blockId = placeholder.dataset.layoutBlockId;
    const nodes = blockId ? fragments.get(blockId) : undefined;
    if (!nodes?.length) continue;
    const content = placeholder.querySelector<HTMLElement>('.pdf-layout-block-content');
    if (!content) continue;
    content.replaceChildren(...nodes.map((node) => preview.document.importNode(node, true)));
  }
}

function pdfLayoutElementOverflows(element: HTMLElement): boolean {
  return (
    element.scrollHeight > element.clientHeight + 1 ||
    element.scrollWidth > element.clientWidth + 1
  );
}

/** Split rendered prose at grapheme boundaries; formula registries and MathML remain indivisible. */
function splitPdfLayoutOverflowItem(
  item: HTMLElement,
  page: HTMLElement,
): HTMLElement | undefined {
  const content = item.querySelector<HTMLElement>('.pdf-layout-block-content');
  if (!content || item.hasAttribute('data-heading-level')) return undefined;
  const original = content.cloneNode(true);
  const doc = item.ownerDocument;
  const boundaries: Array<{ node: Node; offset: number }> = [];
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  const visit = (parent: Node): void => {
    [...parent.childNodes].forEach((node, index) => {
      if (node.nodeType === Node.TEXT_NODE) {
        for (const part of segmenter.segment(node.textContent ?? '')) {
          boundaries.push({ node, offset: part.index + part.segment.length });
        }
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        if (
          (node as Element).matches(
            '.pi-math,math,[data-formula-id],.pdf-equation-row-group,svg,img,table,pre,code,br',
          )
        ) {
          boundaries.push({ node: parent, offset: index + 1 });
        } else {
          visit(node);
        }
      }
    });
  };
  visit(original);
  const fragment = (end: number, tail = false): DocumentFragment => {
    const range = doc.createRange();
    range.selectNodeContents(original);
    const point = boundaries[end - 1]!;
    if (tail) range.setStart(point.node, point.offset);
    else range.setEnd(point.node, point.offset);
    return range.cloneContents();
  };
  let low = 1;
  let high = boundaries.length - 1;
  let best = 0;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    content.replaceChildren(fragment(mid));
    if (pdfLayoutElementOverflows(page)) high = mid - 1;
    else {
      best = mid;
      low = mid + 1;
    }
  }
  if (!best) {
    content.replaceChildren(...original.childNodes);
    return undefined;
  }
  content.replaceChildren(fragment(best));
  const remainder = item.cloneNode(true) as HTMLElement;
  remainder.querySelector('.pdf-layout-block-content')!.replaceChildren(fragment(best, true));
  return remainder;
}

export function paginatePdfLayoutTranslationContinuations(preview: Window): void {
  const basePages = [
    ...preview.document.querySelectorAll<HTMLElement>(
      '.pdf-layout-continuation:not([hidden])',
    ),
  ];
  for (const base of basePages) {
    const baseList = base.querySelector<HTMLElement>('[data-layout-runtime-overflow]');
    if (!baseList) continue;
    const items = [...baseList.children].map((item) => item.cloneNode(true) as HTMLElement);
    baseList.replaceChildren();
    let currentPage = base;
    let currentList = baseList;
    let sequence = 1;
    for (let index = 0; index < items.length; index += 1) {
      const item = items[index]!;
      currentList.append(item);
      if (!pdfLayoutElementOverflows(currentPage)) continue;
      if (currentList.children.length > 1) {
        const previousList = currentList;
        const titles: Element[] = [];
        for (
          let prior = item.previousElementSibling;
          prior?.hasAttribute('data-heading-level');
          prior = prior.previousElementSibling
        ) {
          titles.unshift(prior);
        }
        // Move a section lead with its following block when the pair fits a
        // fresh page. Never create an empty page or clip an oversized pair.
        if (titles.length === currentList.children.length - 1) titles.length = 0;
        item.remove();
        sequence += 1;
        const nextPage = base.cloneNode(true) as HTMLElement;
        nextPage.removeAttribute('hidden');
        nextPage.dataset.layoutContinuationSequence = String(sequence);
        nextPage.dataset.layoutTranslationSequence = String(sequence);
        const heading = nextPage.querySelector<HTMLElement>('header strong');
        if (heading) heading.textContent += ` · ${sequence}`;
        const nextList = nextPage.querySelector<HTMLElement>('[data-layout-runtime-overflow]');
        if (!nextList) continue;
        nextList.replaceChildren(...titles, item);
        currentPage.after(nextPage);
        if (titles.length && pdfLayoutElementOverflows(nextPage)) previousList.append(...titles);
        currentPage = nextPage;
        currentList = nextList;
      }
      // Keep a short list together; a list taller than a whole page must be
      // allowed to continue between items rather than getting clipped.
      if (
        pdfLayoutElementOverflows(currentPage) &&
        item.matches('[data-layout-list]') &&
        item.children.length > 1
      ) {
        const fragments = [...item.children].map((child) => {
          const fragment = item.cloneNode(false) as HTMLElement;
          fragment.append(child);
          return fragment;
        });
        item.remove();
        items.splice(index, 1, ...fragments);
        index -= 1;
      } else if (pdfLayoutElementOverflows(currentPage)) {
        // A list wrapper with one item still needs paragraph-level pagination.
        const article = item.matches('[data-layout-list]')
          ? (item.firstElementChild as HTMLElement)
          : item;
        const remainder = article && splitPdfLayoutOverflowItem(article, currentPage);
        if (remainder) {
          const next = item.matches('[data-layout-list]')
            ? (item.cloneNode(false) as HTMLElement)
            : remainder;
          if (next !== remainder) next.append(remainder);
          items.splice(index + 1, 0, next);
        } else {
          // An indivisible object or heading can exceed a very short original
          // page. Give only this translation page room; never shrink its text.
          const height = Math.ceil(currentPage.scrollHeight * 0.75 + 2);
          const width = Math.ceil(currentPage.clientWidth * 0.75);
          const name = `pi-layout-tall-${base.dataset.layoutTranslationPage}-${sequence}`;
          currentPage.style.setProperty('--page-height', `${height}pt`);
          currentPage.style.page = name;
          const style = preview.document.createElement('style');
          style.textContent = `@page ${name}{size:${width}pt ${height}pt;margin:0}`;
          preview.document.head.append(style);
        }
      }
    }
  }
}

async function waitForPdfLayoutTranslationPreview(preview: Window): Promise<void> {
  const images = [...preview.document.images];
  await Promise.all(images.map((image) => image.decode().catch(() => undefined)));
  await preview.document.fonts?.ready;
  await new Promise<void>((resolve) => preview.requestAnimationFrame(() => resolve()));
  await new Promise<void>((resolve) => preview.requestAnimationFrame(() => resolve()));
}

export async function populateAndPrintPdfLayoutTranslationPreview(
  preview: Window,
  html: string,
  fragments: ReadonlyMap<string, readonly Node[]>,
): Promise<void> {
  if (preview.closed) throw new Error('原页对照翻译页已被关闭。');
  preview.document.open();
  preview.document.write(html);
  preview.document.close();
  hydratePdfLayoutTranslationFragments(preview, fragments);
  await waitForPdfLayoutTranslationPreview(preview);
  paginatePdfLayoutTranslationContinuations(preview);
  preview.document.body.dataset.piLayoutReady = 'true';
  preview.document.getElementById('pi-layout-print')?.addEventListener('click', () => {
    preview.document.documentElement.dataset.piPrintRequested = 'true';
    preview.print();
  });
  preview.opener = null;
  preview.focus();
}
