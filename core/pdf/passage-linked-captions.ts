import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { PdfDocumentTranslationBlock, PdfDocumentTranslationPageInput } from './document-translation';
import type { PassageRegion } from './passage-context';
import { positionedPdfLinkRect, resolvePdfLinkDestination, safePdfLinkAnnotations } from './link-annotations';
import { researchCaption, researchReferenceKey, researchReferenceMatches, type ResearchReferenceMatch, type ResearchReferenceTarget } from './research-references';

type Block = PdfDocumentTranslationBlock & { included?: boolean; referencePreserved?: boolean };
export interface LinkedCaption<T extends Block> {
  block: T;
  match: ResearchReferenceMatch;
  region: PassageRegion;
  previewOnly: boolean;
}

// Existing session plans can contain a chapter-numbered caption in a prose
// block. Recover the original locally without regrouping any translation block.
const caption = /(?<![a-z])(Figure|Fig\.?|Table|Tab\.?|图|表)\s*(\d{1,4}(?:\.\d{1,2}){1,3}[a-z]?)\s*[:：]/giu;
const kind = (name: string) => /^(?:fig|图)/iu.test(name) ? 'figure' : 'table';
function captionKey(match: RegExpMatchArray) {
  return researchReferenceKey(kind(match[1]!), match[2]!);
}

export function passageCaptionCandidates<T extends Block>(blocks: readonly T[], focus: T) {
  if (focus.included === false || focus.referencePreserved || !blocks.includes(focus) ||
      !/(?:fig(?:ure)?s?\.?|tab(?:le)?s?\.?|图|表)\s*\d+\.\d/iu.test(focus.text)) return [];
  const index = new Map<string, ResearchReferenceTarget>();
  const ambiguous = new Set<string>();
  const owners = new Map<string, T>();
  for (const block of blocks) {
    if (owners.has(block.id)) return [];
    owners.set(block.id, block);
    // An existing visual block owns its number even if its caption uses a
    // different separator. Never create a second destination from prose.
    if (block.kind === 'figure' || block.kind === 'table') {
      const typed = researchCaption(block);
      if (typed) ambiguous.add(researchReferenceKey(typed.kind, typed.number));
      continue;
    }
    const headings = [...block.text.matchAll(caption)];
    for (const heading of headings) {
      const key = captionKey(heading);
      if (headings.length > 1 || index.has(key) || block === focus || block.included === false ||
          block.referencePreserved || block.paperRole || block.kind && block.kind !== 'formula') {
        ambiguous.add(key);
        continue;
      }
      const prefix = kind(heading[1]!) === 'figure' ? '图' : '表';
      index.set(key, { blockId: block.id, pageNumber: block.pageNumber, label: prefix + ' ' + heading[2] });
    }
  }
  for (const key of ambiguous) index.delete(key);
  const found = new Set<string>();
  return researchReferenceMatches(focus.text, index).flatMap(match => {
    const { blockId } = match.target;
    if (found.has(blockId)) return [];
    found.add(blockId);
    const block = owners.get(blockId)!;
    const type = kind(match.target.label);
    const key = researchReferenceKey(type, match.target.label.slice(2));
    return [{ block, match, type, key }];
  });
}

type Candidate<T extends Block> = ReturnType<typeof passageCaptionCandidates<T>>[number];

// A PDF's "figure.caption.31" does not mean Figure 31. Check the printed
// reference at the link and the printed caption at the destination separately.
function captionPosition(page: PdfDocumentTranslationPageInput, key: string) {
  const matches = page.items.filter((item, i) => {
    if (item.top === undefined || item.left === undefined || !item.height) return false;
    let line = item.str;
    const next = page.items[i + 1];
    if (/^\s*(?:figure|fig\.?|table|tab\.?|图|表)\s*$/iu.test(line) &&
        next?.top !== undefined && next.left !== undefined && item.width &&
        Math.abs(next.top - item.top) < item.height * .5 &&
        Math.abs(next.left - item.left - item.width) < item.height) line += ' ' + next.str;
    const heading = line.trimStart().matchAll(caption).next().value;
    return heading?.index === 0 && captionKey(heading) === key;
  });
  return matches.length === 1 ? matches[0] : undefined;
}

async function resolveCaption<T extends Block>(
  pdf: PDFDocumentProxy, source: PdfDocumentTranslationPageInput, target: PdfDocumentTranslationPageInput,
  links: { destination: string; x: number; y: number }[], candidate: Candidate<T>,
): Promise<LinkedCaption<T> | undefined> {
  const { key, type, match, block } = candidate;
  const printed = captionPosition(target, key);
  if (!printed) return;
  const index = new Map([[key, match.target]]);
  const names = new Set(links.filter(({ destination, x, y }) =>
    destination.toLowerCase().startsWith(type + '.caption.') &&
    source.items.some(item => item.top !== undefined && item.left !== undefined && item.height && item.width &&
      x >= item.left - 1 && x <= item.left + item.width + 1 &&
      y >= item.top - 1 && y <= item.top + item.height + 1 && researchReferenceMatches(item.str, index).length)
  ).map(link => link.destination));
  if (names.size !== 1) return;
  const dest = await resolvePdfLinkDestination(pdf, [...names][0]!);
  if (!dest || dest.pageNumber !== target.pageNumber || dest.leftRatio === undefined) return;
  const top = dest.ratio, left = dest.leftRatio;
  const captionTop = printed.top! / target.pageHeight;
  if (top <= 0 || left > printed.left! / target.pageWidth + .01 ||
      captionTop - top < .02 || captionTop - top > .8) return;

  const box = block.sourceAnchor;
  const separate = !block.kind && !block.sourceRegions?.length && box &&
    block.text.trimStart().matchAll(caption).next().value?.index === 0 &&
    box.heightRatio < .16 && Math.abs(box.topRatio - captionTop) < .012;
  // Stop at the first caption line if it runs into another paragraph. In that
  // case the reference remains a local viewing aid and cannot add that text.
  const bottom = separate ? box.topRatio + box.heightRatio : captionTop + printed.height! * 1.25 / target.pageHeight;
  const right = target.items.reduce((max, item) => Math.max(max, ((item.left ?? 0) + (item.width ?? 0)) / target.pageWidth), 0);
  if (![left, right, top, bottom].every(Number.isFinite) ||
      bottom <= captionTop || bottom > 1 || right > 1 || right - left < .12) return;
  // A destination pointing above a different figure on the same page is
  // not enough evidence to frame the requested figure.
  if (target.items.some(item => item !== printed && item.left !== undefined && item.top !== undefined &&
    item.left / target.pageWidth >= left - .01 && item.top / target.pageHeight >= top &&
    item.top / target.pageHeight < captionTop && item.str.trimStart().matchAll(caption).next().value?.index === 0)) return;
  return {
    block, match, previewOnly: !separate, region: { pageNumber: target.pageNumber,
      sourceAnchor: { leftRatio: left, widthRatio: right - left, topRatio: top, heightRatio: bottom - top } },
  };
}

export async function linkedPassageCaptions<T extends Block>(
  pdf: PDFDocumentProxy, linkType: number, pages: readonly PdfDocumentTranslationPageInput[],
  pageNumber: number, candidates: readonly Candidate<T>[],
): Promise<LinkedCaption<T>[]> {
  const source = pages.find(p => p.pageNumber === pageNumber);
  if (!source || !candidates.length || candidates.length > 12) return [];
  const page = await pdf.getPage(pageNumber);
  const viewport = page.getViewport({ scale: 1 });
  const raw = await page.getAnnotations({ intent: 'display' });
  const links = safePdfLinkAnnotations(raw, linkType).flatMap(({ action, rect }) => {
    if (action.kind !== 'destination' || typeof action.destination !== 'string' ||
        !/^(?:figure|table)\.caption\.\d{1,6}$/iu.test(action.destination)) return [];
    const area = positionedPdfLinkRect(rect, viewport);
    return area ? [{ destination: action.destination, x: area.left + area.width / 2, y: area.top + area.height / 2 }] : [];
  });
  if (!links.length || links.length > 48) return [];
  const results = await Promise.all(candidates.map(candidate => {
    const target = pages.find(p => p.pageNumber === candidate.block.pageNumber);
    return target && resolveCaption(pdf, source, target, links, candidate).catch(() => undefined);
  }));
  return results.filter((row): row is LinkedCaption<T> => !!row);
}
