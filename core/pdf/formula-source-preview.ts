import { formulaDocumentParts, type FormulaDocument } from '../translation/formula-document';
import type { PdfDocumentTranslationBlock, PdfDocumentTranslationPageInput } from './document-translation';
import { pdfPassageRegion, type PassageRegion } from './passage-context';

export interface PrintedEquation extends PassageRegion {
  number: string;
}

/** Locate whitespace only. A local label is necessary but insufficient:
 * tall rows, crowded labels and non-white backgrounds keep the intact crop. */
export function printedBodyBounds(row: PrintedEquation, width: number, height: number, rgba: Uint8ClampedArray) {
  const {sourceAnchor:box, printedLabel:label} = row;
  if (!label || rgba.length !== width * height * 4) return;
  const em = height * label.heightRatio / box.heightRatio;
  const left = (label.leftRatio - box.leftRatio) * width / box.widthRatio;
  const right = left + width * label.widthRatio / box.widthRatio;
  const top = height * (label.topRatio - box.topRatio) / box.heightRatio;
  if (!(em >= 8 && height <= 2.4*em && left > width/2 && right <= width+2)) return;
  const split = Math.round(left - .3*em);
  let first = width, last = -1, hasNumber = false;
  for (let y=0; y<height; y++) {
    for (let x=0; x<width; x++) {
      const i = (y*width+x)*4;
      if (Math.min(rgba[i]!,rgba[i+1]!,rgba[i+2]!) >= 245) continue;
      if (x >= split) {
        if (x < left-.15*em || x > right+.15*em || y < top-.25*em || y > top+1.35*em) return;
        hasNumber = true;
      } else {
        first = Math.min(first,x);
        last = Math.max(last,x);
      }
    }
  }
  if (!hasNumber || last < first || left-last < em) return;
  const start = Math.max(0,first-2);
  return {start, width:last+3-start, em};
}

/** A crop shows the printed neighbourhood, never a verified transcription.
 * Require a one-to-one local row binding in the current PDF. A formula's
 * position in the registry or the text of an inline symbol is not geometry. */
export function pdfFormulaSourcePreviews(
  block: PdfDocumentTranslationBlock, doc: FormulaDocument, pages: readonly PdfDocumentTranslationPageInput[],
): Map<string, PrintedEquation> {
  const previews = new Map<string, PrintedEquation>();
  if (!block.sourceEquations?.length || !pages.length) return previews;
  const parts = formulaDocumentParts(doc);
  for (const part of parts) {
    if (!('formula' in part)) continue;
    const { id, review, display, sourceEquationId, equationNumber } = part.formula;
    if (!review || !display || !sourceEquationId || !equationNumber) continue;
    const matches = block.sourceEquations.filter(eq => eq.id === sourceEquationId);
    if (matches.length !== 1 || matches[0]!.number !== equationNumber || matches[0]!.groupId ||
        parts.filter(p => 'formula' in p && p.formula.sourceEquationId === sourceEquationId).length !== 1 ||
        doc.sourceTemplate.split('{{' + id + '}}').length !== 2) continue;
    const region = pdfPassageRegion(block, { blockId:block.id, pageNumber:block.pageNumber,
      equationId:sourceEquationId, label:equationNumber }, pages);
    // Confirm the printed label, including its baseline and owner column.
    if (!region?.emphasis) continue;
    const box = region.sourceAnchor;
    const crowded = block.sourceEquations.some(other => {
      if (other.id === sourceEquationId) return false;
      const position = /^eq-p(\d+)-x(\d+)-y(\d+)$/u.exec(other.id);
      if (!position || Number(position[1]) !== region.pageNumber) return false;
      const x = Number(position[2])/100000, y = Number(position[3])/100000;
      return x >= box.leftRatio && x <= box.leftRatio + box.widthRatio &&
        y >= box.topRatio && y <= box.topRatio + box.heightRatio;
    });
    if (!crowded) previews.set(id, {...region,number:equationNumber});
  }
  return previews;
}
