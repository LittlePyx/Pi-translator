import type { ResolvedPdfLinkDestination } from './link-annotations';
import { detectPdfTwoColumnLayout, type PdfColumn, type PdfSelectionTextItem } from './text-selection-snap';

export interface PdfLinkPreviewFocus {
  leftRatio: number;
  widthRatio: number;
  topRatio: number;
  bottomRatio?: number;
  column?: PdfColumn;
}

function authorKey(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

function referenceAuthor(item: PdfSelectionTextItem, next?: PdfSelectionTextItem): string {
  let text = item.text.replace(/^\s*(?:\[\d+\]|\d+\.)?\s*(?:\p{Lu}\.\s+)?/u, '');
  // Some embedded fonts encode the accent as a separate, overlapping glyph.
  // Only join its continuation on the same baseline, never across a line break.
  if (/^\p{L}+[¨´ˆ˜]$/u.test(text)) {
    const em = item.bottom - item.top;
    if (!next || Math.abs(next.bottom - item.bottom) > em * 0.1 ||
        Math.abs(next.left - item.right) > em * 0.5) return '';
    text = text.slice(0, -1) + next.text;
  }
  return authorKey(text.match(/^[\p{L}\p{M}]+/u)?.[0] ?? '');
}

/** Crop only with positive evidence for the destination column. FitH destinations
 * often have no horizontal coordinate, even for references in a two-column paper. */
export function pdfLinkPreviewFocus(
  items: PdfSelectionTextItem[],
  width: number,
  height: number,
  target: ResolvedPdfLinkDestination,
): PdfLinkPreviewFocus {
  const full = { leftRatio: 0, widthRatio: 1, topRatio: target.ratio };
  if (!target.ratio || !items.length || width <= 0 || height <= 0) return full;
  const layout = detectPdfTwoColumnLayout(items, width, height);
  const split = layout ? (layout.gutterLeft + layout.gutterRight) / 2 : width / 2;
  const y = target.ratio * height;
  const near = items.filter(item => Math.abs(item.top - y) <= (item.bottom - item.top) * 1.5);
  if (!near.length || near.some(item =>
    item.left < (layout?.gutterLeft ?? split) && item.right > (layout?.gutterRight ?? split))) {
    return full;
  }

  const side = (item: PdfSelectionTextItem): PdfColumn => item.left >= split ? 'right' : 'left';
  const hint = target.citationHint && authorKey(target.citationHint);
  const named = hint ? near.filter((item, i) => referenceAuthor(item, near[i + 1]) === hint) : [];
  const x = target.leftRatio;
  const coordinate = x !== undefined && x > 0.02 && x < 0.98
    ? (x * width >= split ? 'right' : 'left') : undefined;
  const matching = coordinate ? named.filter(item => side(item) === coordinate) : named;
  if (!coordinate && matching.length !== 1) return full;
  const reference = matching.length === 1 ? matching[0] : undefined;
  const column = coordinate ?? (reference && side(reference));
  if (!column) return full;
  if (!near.some(item => side(item) === column)) return full;

  if (!layout) {
    // A final bibliography page may have only one populated half. A page
    // header can still span the entire sheet, so inspect its body separately.
    if (!reference) return full;
    const body = items.filter(item => item.top >= height * 0.075 && item.bottom <= height * 0.95);
    if (body.length < 6 || body.some(item => column === 'left' ? item.right > split : item.left < split)) {
      return full;
    }
  }
  const columnItems = items.filter(item => column === 'left' ? item.right <= split : item.left >= split);
  const pad = width * 0.022;
  const left = column === 'left' ? Math.max(0, Math.min(...columnItems.map(i => i.left)) - pad) : split;
  const right = column === 'left' ? split : Math.min(width, Math.max(...columnItems.map(i => i.right)) + pad);
  if (right - left < width * 0.25 || right - left > width * 0.65) return full;
  const focus: PdfLinkPreviewFocus = {
    column, leftRatio: left / width, widthRatio: (right - left) / width, topRatio: target.ratio,
  };
  if (reference) {
    focus.topRatio = reference.top / height;
    const lineHeight = reference.bottom - reference.top;
    // Hanging indents separate the lines of a reference from the next author.
    const next = columnItems.filter(item =>
      item.top >= reference.bottom && item.left <= reference.left + lineHeight * 0.4);
    const end = next.length
      ? Math.min(...next.map(item => item.top)) - lineHeight * 0.3
      : Math.min(height, Math.max(...columnItems.map(item => item.bottom)) + lineHeight * 0.2);
    const hanging = columnItems.some(item => item.top >= reference.bottom && item.bottom <= end &&
      item.left > reference.left + lineHeight * 0.4 && item.left < reference.left + lineHeight * 3);
    if (hanging && end <= reference.top + 10 * lineHeight) {
      focus.bottomRatio = end / height;
    }
  }
  return focus;
}
