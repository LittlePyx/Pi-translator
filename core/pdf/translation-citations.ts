import type { PdfDocumentTranslationSourceRegion } from './document-translation';

export interface PdfCitationLink {
  pageNumber: number;
  x: number;
  y: number;
  destination: string;
}

interface Citation {
  start: number;
  end: number;
  key: string;
}

// Require an author and an unambiguous year, or one explicitly numbered citation.
// Use Latin boundaries rather than \b so Chinese prose can touch the author.
const MENTION = /(?<![\p{Script=Latin}\p{M}\d_'’-])(\p{Lu}[\p{Script=Latin}\p{M}'’-]{1,39})(?:\s+et\s+al\.?|\s*等人?|\s*(?:&|and\b|和|与)\s*\p{Lu}[\p{Script=Latin}\p{M}'’-]{1,39})?(\s*[,，]\s*|\s*[(（]\s*|\s+)((?:19|20)\d{2})(?![\d\p{Script=Latin}])|[\[［]([1-9]\d{0,3})[\]］]/gu;
const DESTINATION = /^(?:cite|bib)[.:](?:([\p{Script=Latin}\p{M}'’-]{2,40}?)[._:-]?((?:19|20)\d{2})(?!\d)[\w.:-]{0,128}|([1-9]\d{0,3}))$/iu;

function key(author: string, year: string): string {
  return author.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase() + ':' + year;
}

export function pdfCitationMentions(text: string): Citation[] {
  const citations: Citation[] = [];
  for (const match of text.matchAll(MENTION)) {
    const start = match.index;
    let end = start + match[0].length;
    if (match[2] && /[(（]/u.test(match[2])) {
      if (!/[)）]/u.test(text.charAt(end))) continue;
      end++;
    }
    citations.push({ start, end, key: match[4] ?? key(match[1]!, match[3]!) });
  }
  return citations;
}

/** A PDF can annotate an author's name and the year separately. Deduplicate
 * by destination, never by page: two different works may share a page. */
export function matchPdfCitationLinks(
  source: string,
  regions: readonly PdfDocumentTranslationSourceRegion[],
  links: readonly PdfCitationLink[],
): Map<string, string> {
  const keys = new Set(pdfCitationMentions(source).map(item => item.key));
  const candidates = new Map<string, Set<string>>();
  for (const { pageNumber, x, y, destination } of links) {
    const match = DESTINATION.exec(destination);
    if (!match) continue;
    const id = match[3] ?? key(match[1]!, match[2]!);
    if (!keys.has(id) || !regions.some(({ pageNumber: page, sourceAnchor: rect }) =>
      page === pageNumber &&
      x >= rect.leftRatio && x <= rect.leftRatio + rect.widthRatio &&
      y >= rect.topRatio && y <= rect.topRatio + rect.heightRatio)) continue;
    const targets = candidates.get(id) ?? new Set<string>();
    targets.add(destination);
    candidates.set(id, targets);
  }
  const unique = new Map<string, string>();
  for (const [id, targets] of candidates) {
    if (targets.size === 1) unique.set(id, [...targets][0]!);
  }
  return unique;
}
