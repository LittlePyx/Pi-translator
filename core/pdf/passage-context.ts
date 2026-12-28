import type { PassageSource } from '../content/passage-explanation';
import { lookupKey } from '../dictionary/lookup-identity';
import type { GlossaryEntry } from '../translation/types';
import {
  pdfDocumentTranslationSourceRegions, type PdfDocumentTranslationBlock, type PdfDocumentTranslationPageInput,
  type PdfDocumentTranslationSourceAnchor, type PdfDocumentTranslationSourceRegion,
} from './document-translation';
import {
  buildResearchReferenceIndex, researchReferenceMatches,
  type ResearchReferenceBlock, type ResearchReferenceMatch, type ResearchReferenceTarget,
} from './research-references';
import { pdfProseMatcher } from './term-consistency';
import { pdfTranslationProse } from './translation-completeness';

interface PassageBlock extends ResearchReferenceBlock {
  referencePreserved?: boolean;
}

/** Some locked blocks contain the paragraph introducing an equation as well
 * as the equation itself. Only offer the read-only action for actual prose. */
export function pdfCanExplainParagraph(block: PassageBlock): boolean {
  if (!block.included || block.referencePreserved || !block.text.trim() ||
    block.kind === 'figure' || block.kind === 'table' || block.kind === 'code') return false;
  if (block.kind !== 'formula') return true;
  const text = pdfTranslationProse(block.text);
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]{5}/u.test(text)) return true;
  const words = text.match(/\p{L}{2,}/gu) ?? [];
  return /(?:\p{L}{1,32}\s+){2}\p{L}{2}/u.test(text) &&
    words.filter(word => /\p{Ll}{2}/u.test(word) && !/^(?:sin|cos|tan|log|exp|min|max|lim|arg)$/iu.test(word)).length >= 3;
}

export interface PdfPassageChoice<T extends PassageBlock> {
  block: T;
  adjacent?: 'before' | 'after';
  matches: ResearchReferenceMatch[];
}

/** Only explicit references in the original can suggest extra context. A
 * paragraph containing several equations still occupies a single slot. */
export function pdfPassageChoices<T extends PassageBlock>(blocks: readonly T[], focus: T): PdfPassageChoice<T>[] {
  const position = blocks.indexOf(focus);
  const usable = (item: T) => item.included !== false && !item.referencePreserved && item.text.trim().length > 0;
  if (position < 0 || !usable(focus)) return [];
  const available = blocks.filter(usable);
  const byId = new Map(available.map(item => [item.id, item]));
  if (byId.size !== available.length) return [];
  const index = buildResearchReferenceIndex(available);
  const choices = new Map<string, PdfPassageChoice<T>>();
  for (const match of researchReferenceMatches(focus.text, index)) {
    const block = byId.get(match.target.blockId);
    if (!block || block === focus || (!match.target.equationId && block.kind !== 'figure' && block.kind !== 'table')) continue;
    const choice = choices.get(block.id) ?? { block, matches: [] as ResearchReferenceMatch[] };
    choice.matches.push(match);
    choices.set(block.id, choice);
  }
  for (const direction of ['before', 'after'] as const) {
    const block = blocks[position + (direction === 'before' ? -1 : 1)];
    if (!block || !usable(block)) continue;
    const choice = choices.get(block.id);
    if (choice) choice.adjacent = direction;
    else choices.set(block.id, { block, adjacent: direction, matches: [] });
  }
  return [...choices.values()];
}

/** The caller supplies confirmed terms before profile terms. Do not let a
 * lower-priority hint reintroduce a conflicting translation for the same word. */
export function pdfPassageTerms(sources: readonly PassageSource[], ordered: readonly GlossaryEntry[]): GlossaryEntry[] {
  const matches = pdfProseMatcher(sources.map(source => ({ text: source.originalText, included: true })));
  const found = new Map<string, GlossaryEntry>();
  for (const { source, target } of ordered) {
    const key = lookupKey(source);
    if (!key || found.has(key) || !target.trim() || source.length > 120 || target.length > 120 || !matches(source)) continue;
    found.set(key, { source, target });
    if (found.size === 20) break;
  }
  return [...found.values()];
}

type PassageRegionBlock = Pick<PdfDocumentTranslationBlock, 'id' | 'pageNumber' | 'sourceAnchor' | 'sourceRegions' | 'sourceEquations'>;
export interface PassageRegion extends PdfDocumentTranslationSourceRegion {
  /** The local label row, not the bounding box of a mathematical expression. */
  emphasis?: PdfDocumentTranslationSourceAnchor;
  /** Exact printed number, only for an isolated row. Page-relative. */
  printedLabel?: PdfDocumentTranslationSourceAnchor;
}

// Snap the small preview to the gap between lines in its own column. Leave
// the document's actual region and all saved layout metadata untouched.
function lineGap(page: PdfDocumentTranslationPageInput, box: PdfDocumentTranslationSourceAnchor, edge: number) {
  const lines = page.items.flatMap(item => {
    if (item.top === undefined || !item.height || item.left === undefined || !item.width) return [];
    const x = (item.left + item.width / 2) / page.pageWidth;
    if (x < box.leftRatio || x > box.leftRatio + box.widthRatio) return [];
    const top = item.top / page.pageHeight;
    const bottom = (item.top + item.height + (item.descent ?? 0)) / page.pageHeight;
    return bottom >= edge - .026 && top <= edge + .026 ? [{ top, bottom }] : [];
  }).sort((a,b) => a.top - b.top);
  let best = edge, distance = .016, last = -Infinity;
  for (const {top, bottom} of lines) {
    const gap = (last + top) / 2;
    if (top > last && Math.abs(gap - edge) < distance) { best = gap; distance = Math.abs(gap - edge); }
    last = Math.max(last, bottom);
  }
  return best;
}

/** Match a printed equation label to its owning column, including fragments
 * across a page break. Coordinates in a saved formula alone are insufficient. */
export function pdfPassageRegion(
  block: PassageRegionBlock, target?: ResearchReferenceTarget,
  pages?: readonly PdfDocumentTranslationPageInput[],
): PassageRegion | undefined {
  const regions = pdfDocumentTranslationSourceRegions(block);
  if (!target) return regions[0];
  if (target.blockId !== block.id) return;
  if (!target.equationId) return regions.find(region => region.pageNumber === target.pageNumber);
  const equation = block.sourceEquations?.find(item => item.id === target.equationId);
  const location = equation && /^eq-p(\d{1,5})-x(\d{1,6})-y(\d{1,6})$/u.exec(equation.id);
  if (!location) return;
  const x = Number(location[2]) / 100000, y = Number(location[3]) / 100000;
  const owners = regions.filter(({ pageNumber, sourceAnchor: box }) =>
    pageNumber === Number(location[1]) &&
    x >= box.leftRatio && x <= box.leftRatio + box.widthRatio &&
    y >= box.topRatio && y <= box.topRatio + box.heightRatio);
  if (owners.length !== 1) return;
  const { pageNumber, sourceAnchor } = owners[0]!;
  const margin = Math.max(.06, (equation.rowCount ?? 1) * .019);
  const page = pages?.find(p => p.pageNumber === pageNumber);
  const top = y - margin, end = y + margin;
  const topRatio = Math.max(sourceAnchor.topRatio, page ? lineGap(page, sourceAnchor, top) : top);
  const bottom = Math.min(sourceAnchor.topRatio + sourceAnchor.heightRatio, page ? lineGap(page, sourceAnchor, end) : end);
  const region: PassageRegion = { pageNumber, sourceAnchor: { ...sourceAnchor, topRatio, heightRatio: bottom - topRatio } };
  const labels = page?.items.filter(item => item.str.trim() === '(' + equation.number + ')' &&
    item.left !== undefined && item.top !== undefined && item.height &&
    Math.round(item.left / page.pageWidth * 100000) === Number(location[2]) &&
    Math.round((item.top + item.height) / page.pageHeight * 100000) === Number(location[3]));
  if (page && labels?.length === 1) {
    const h = labels[0]!.height! / page.pageHeight;
    if (labels[0]!.width && (equation.rowCount ?? 1) === 1) {
      region.printedLabel = {leftRatio:x,topRatio:y-h,widthRatio:labels[0]!.width / page.pageWidth,heightRatio:h};
    }
    const rowTop = Math.max(topRatio, y - h * 1.2);
    const rowBottom = Math.min(bottom, y + h * .5);
    region.emphasis = { ...sourceAnchor, topRatio:rowTop, heightRatio:rowBottom - rowTop };
  }
  return region;
}
