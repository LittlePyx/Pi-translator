import {pdfCorrectionParts,applyPdfParagraphCorrection,type PdfCorrectionValue} from './document-correction';
import {ambiguousCase, caseSensitiveWordIndex, caseSensitiveWordKeys, lookupKey, sameLookupText} from '../dictionary/lookup-identity';
export interface ConfirmedPdfTerm {source:string;target:string}
export interface TermCheckBlock extends PdfCorrectionValue {id:string;pageNumber:number;text:string;manualCorrection?:true;referencePreserved?:boolean;formulaReviewDraft?:true;status:string;included:boolean}
export interface PdfTermCandidate {blockId:string;source:string;target:string;context:string;protected:boolean}
const normalized=(text:string)=>text.normalize('NFKC').replace(/\s+/gu,' ').trim().toLocaleLowerCase();
export function containsPdfTerm(text:string,term:string):boolean{
  return termIndex(text.normalize('NFKC').replace(/\s+/gu,' ').trim(),term) >= 0;
}
function termIndex(text:string,term:string):number {
  const needle = normalized(term);
  return ambiguousCase(needle)
    ? caseSensitiveWordIndex(text,term)
    : normalizedTermIndex(text.toLocaleLowerCase(),needle);
}

/** A formula is a boundary. Its neighbours are not a continuous phrase. */
export function pdfTermProse(value: PdfCorrectionValue): string {
  if (!value.formulaDocument && !/[\\%$\{]/u.test(value.translatedText)) {
    return value.translatedText.normalize('NFKC').replace(/\s+/gu, ' ').trim();
  }
  return pdfCorrectionParts(value).filter(part => part.kind === 'text')
    .map(part => part.text.normalize('NFKC').replace(/\s+/gu, ' ').trim()).join('\0');
}
const requiresBoundary = (needle:string) => /^[\p{Script=Latin}\p{N}_]|[\p{Script=Latin}\p{N}_]$/u.test(needle);
const atBoundaries = (text:string, index:number, length:number) =>
  !/[\p{L}\p{N}_]/u.test(text[index - 1] ?? '') && !/[\p{L}\p{N}_]/u.test(text[index + length] ?? '');

/** Restrict phrase checks to occurrences of the least frequent whole word.
 * Offsets are in the same normalized string used by the direct matcher. */
function indexWords(text:string) {
  const occurrences = new Map<string, number[]>();
  for (const part of text.matchAll(/[\p{L}\p{N}_]+/gu)) {
    const positions = occurrences.get(part[0]);
    if (positions) positions.push(part.index);
    else occurrences.set(part[0], [part.index]);
  }
  return (needle:string) => {
    let anchor: number[] | undefined;
    let offset = 0;
    for (const part of needle.matchAll(/[\p{L}\p{N}_]+/gu)) {
      const positions = occurrences.get(part[0]);
      if (!positions) return false;
      if (part[0] === needle) return true;
      if (!anchor || positions.length < anchor.length) {
        anchor = positions;
        offset = part.index;
      }
    }
    return anchor?.some(position => {
      const index = position - offset;
      return index >= 0 && text.startsWith(needle, index) && atBoundaries(text, index, needle.length);
    }) ?? false;
  };
}

// A bounded negative filter also works for Chinese, which has no word spaces.
// Collisions only cost an exact match check. An index hit never proves a match.
function indexCharacterPairs(text:string) {
  const pairs = new Uint8Array(65_536);
  const key = (s:string, i:number) => (s.charCodeAt(i - 1) * 131 + s.charCodeAt(i)) & 0xffff;
  for (let i = 1; i < text.length; i++) pairs[key(text, i)] = 1;
  return (needle:string) => {
    for (let i = 1; i < needle.length; i++) if (!pairs[key(needle, i)]) return false;
    return true;
  };
}
/** Build this once on opening the chooser. Preserve paragraph and math
 * boundaries so adjacent fragments cannot form a false project recommendation. */
export function pdfProseMatcher(blocks:readonly {text:string;included:boolean;referencePreserved?:boolean}[]){
  const original=blocks.filter(b=>b.included&&!b.referencePreserved)
    .map(b=>pdfTermProse({translatedText:b.text})).join('\0');
  const text=original.toLocaleLowerCase();
  let initials: Set<string> | undefined;
  let matchesWords: ReturnType<typeof indexWords> | undefined;
  let hasPairs: ReturnType<typeof indexCharacterPairs> | undefined;
  let scans = 0;
  return (term:string)=>{
    const needle = normalized(term);
    if (ambiguousCase(needle)) {
      initials ??= caseSensitiveWordKeys(original);
      return initials.has(lookupKey(term));
    }
    // Small projects usually have only a handful of relevant terms.
    if (++scans > 32 && text.length > 12_000) {
      if (requiresBoundary(needle)) {
        matchesWords ??= indexWords(text);
        return matchesWords(needle);
      }
      hasPairs ??= indexCharacterPairs(text);
      if (!hasPairs(needle)) return false;
    }
    return normalizedTermIndex(text,needle) >= 0;
  };
}
function normalizedTermIndex(haystack:string,needle:string):number{
  if(!needle)return -1;
  const word=requiresBoundary(needle);
  for(let index=haystack.indexOf(needle);index>=0;index=haystack.indexOf(needle,index+1)){
    if(!word||atBoundaries(haystack,index,needle.length))return index;
  }return -1;
}
export function checkPdfTermConsistency(blocks:readonly TermCheckBlock[],terms:readonly ConfirmedPdfTerm[],maximum=200):PdfTermCandidate[]{
  const result:PdfTermCandidate[]=[];
  const unique=[...new Map(terms.filter(term=>term.source.trim()&&term.target.trim()).map(term=>[lookupKey(term.source),term])).values()];
  if (!unique.length) return result;
  for(const block of blocks){
    if(!block.included||block.status!=='done'||block.referencePreserved||block.formulaReviewDraft)continue;
    const source=pdfTermProse({translatedText:block.text});
    const target=pdfTermProse(block);
    for(const term of unique){
      const at=termIndex(source,term.source);
      if(at < 0 || termIndex(target,term.target) >= 0)continue;
      const start = Math.max(0,at-160);
      const context=source.slice(start,start+800).replace(/\0+/gu,' … ').slice(0,800);
      result.push({blockId:block.id,source:term.source,target:term.target,context,protected:Boolean(block.manualCorrection)});
      if(result.length>=maximum)return result;
    }
  }return result;
}
/** Only user-specified wording inside editable prose may be replaced. */
export function previewPdfTermCorrection(value:PdfCorrectionValue,from:string,to:string):PdfCorrectionValue{
  if(!from.trim()||!to.trim()||from===to||from.length>120||to.length>120)throw new Error('请填写需要替换的现有译法和建议译法（各不超过 120 字符）。');
  const edits=new Map<string,string>();
  for(const part of pdfCorrectionParts(value)){
    if(part.kind!=='text')continue;
    const escaped=from.replace(/[.*+?^${}()|[\]\\]/gu,'\\$&');
    const pattern=new RegExp(/^[A-Za-z0-9_]|[A-Za-z0-9_]$/u.test(from)?`(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`:escaped,'giu');
    const changed=part.text.replace(pattern,match=>ambiguousCase(from)&&!sameLookupText(match,from)?match:to);
    if(changed!==part.text)edits.set(part.id,changed);
  }
  if(!edits.size)throw new Error('未在本段可编辑文字中找到该译法；公式和命令不会参与替换。');
  return applyPdfParagraphCorrection(value,edits);
}
