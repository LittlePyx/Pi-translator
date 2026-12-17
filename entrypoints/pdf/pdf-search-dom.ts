import type { PDFPageProxy } from 'pdfjs-dist';
import { selectableOcrBlocks, type CoordinateOcrPage } from '../../core/pdf/ocr-text-layer';
import { rotatePdfViewRect, type PdfViewRotation } from '../../core/pdf/reader-view';
import { normalizePdfSearchText, type PdfSearchTextItem } from '../../core/pdf/search';

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum);
}

export function renderedSearchSpans(pageElement: HTMLElement): HTMLElement[] {
  const textLayer = pageElement.querySelector<HTMLElement>('.textLayer');
  if (!textLayer) return [];
  return [...textLayer.querySelectorAll<HTMLElement>('span')].filter((span) => (
    !span.classList.contains('markedContent') &&
    span.getAttribute('role') !== 'img' &&
    Boolean(normalizePdfSearchText(span.textContent ?? ''))
  ));
}

export function originalOffsetForNormalizedOffset(value: string, normalizedOffset: number): number {
  const leadingWhitespace = value.length - value.trimStart().length;
  const trimmed = value.trim();
  if (normalizedOffset <= 0) return leadingWhitespace;
  for (let offset = 1; offset <= trimmed.length; offset += 1) {
    if (normalizePdfSearchText(trimmed.slice(0, offset)).length >= normalizedOffset) {
      return leadingWhitespace + offset;
    }
  }
  return leadingWhitespace + trimmed.length;
}

export function textPositionAtOffset(
  element: HTMLElement,
  requestedOffset: number,
): { node: Text; offset: number } | undefined {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  let remaining = Math.max(0, requestedOffset);
  let last: Text | undefined;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node as Text;
    last = text;
    if (remaining <= text.data.length) return { node: text, offset: remaining };
    remaining -= text.data.length;
  }
  return last ? { node: last, offset: last.data.length } : undefined;
}

export function rangeForSearchPart(
  span: HTMLElement | undefined,
  startOffset: number,
  endOffset: number,
): Range | undefined {
  if (!span) return undefined;
  const value = span.textContent ?? '';
  const start = textPositionAtOffset(
    span,
    originalOffsetForNormalizedOffset(value, startOffset),
  );
  const end = textPositionAtOffset(
    span,
    originalOffsetForNormalizedOffset(value, endOffset),
  );
  if (!start || !end) return undefined;
  const range = document.createRange();
  range.setStart(start.node, start.offset);
  range.setEnd(end.node, end.offset);
  return range.collapsed ? undefined : range;
}

export function searchTextItemsForTemporaryOcrPage(
  page: CoordinateOcrPage | undefined,
  viewRotation: PdfViewRotation,
): PdfSearchTextItem[] {
  if (!page) return [];
  return selectableOcrBlocks(page).map((block) => ({
    str: block.text,
    hasEOL: true,
    topRatio: clamp(
      rotatePdfViewRect(
        {
          leftRatio: block.box.left,
          topRatio: block.box.top,
          widthRatio: block.box.width,
          heightRatio: block.box.height,
        },
        viewRotation,
      ).topRatio,
      0,
      1,
    ),
  }));
}

export async function searchTextItemsForPdfPage(
  page: PDFPageProxy,
  viewRotation: PdfViewRotation,
  temporaryOcrPage: CoordinateOcrPage | undefined,
): Promise<PdfSearchTextItem[]> {
  const content = await page.getTextContent();
  const viewport = page.getViewport({ scale: 1, rotation: (page.rotate + viewRotation) % 360 });
  const items: PdfSearchTextItem[] = [];
  for (const item of content.items) {
    if (!('str' in item) || !normalizePdfSearchText(item.str)) continue;
    const point = viewport.convertToViewportPoint(item.transform[4], item.transform[5]);
    const topRatio = viewport.height > 0
      ? clamp(point[1]! / viewport.height, 0, 1)
      : undefined;
    items.push({
      str: item.str,
      ...(item.hasEOL ? { hasEOL: true } : {}),
      ...(topRatio === undefined ? {} : { topRatio }),
    });
  }
  return items.length
    ? items
    : searchTextItemsForTemporaryOcrPage(temporaryOcrPage, viewRotation);
}
