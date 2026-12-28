import { pdfDocumentTranslationBlockContainsFormula, type PdfDocumentTranslationBlock } from './document-translation';
import { hasPdfInlineNotation } from '../translation/formula-detection';

type Block = PdfDocumentTranslationBlock & { referencePreserved?: boolean };

/** A flattened text layer can lose mathematical operators. Keep the whole
 * semantic block on the image path when layout or embedded fonts identify it. */
export function pdfHybridHasMath(block: PdfDocumentTranslationBlock): boolean {
  return Boolean(block.sourceEquations?.length || block.equationNumbers?.length ||
    block.visualUnits?.length || block.sourceFontHints?.length) ||
    pdfDocumentTranslationBlockContainsFormula(block) || hasPdfInlineNotation(block.text);
}

export function pdfHybridPurpose(block: PdfDocumentTranslationBlock) {
  if (block.kind === 'figure' || block.kind === 'table') return block.kind;
  return pdfHybridHasMath(block) ? 'formula' : 'document';
}

/** Count primary image requests, including each subregion of a dense block.
 * OCR, cache hits, repairs and retries cannot be predicted from local layout. */
export function pdfHybridPreview(blocks: readonly Block[]) {
  let textBlocks = 0, imageRequests = 0, unifiedRequests = 0;
  for (const block of blocks) {
    if (block.referencePreserved) continue;
    const count = block.visualUnits?.length || 1;
    unifiedRequests += count;
    if (pdfHybridPurpose(block) === 'document') textBlocks++;
    else imageRequests += count;
  }
  return {textBlocks, imageRequests, unifiedRequests, avoidedImages:unifiedRequests-imageRequests};
}
