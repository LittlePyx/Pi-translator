import { describe, expect, it } from 'vitest';
import { pdfHybridPreview, pdfHybridPurpose } from '../core/pdf/hybrid-translation';
import type { PdfDocumentTranslationBlock } from '../core/pdf/document-translation';

const prose: PdfDocumentTranslationBlock = {
  id: 'p1', pageNumber: 1, blockIndex: 0, text: 'The paper presents a novel method.',
};

describe('opt-in PDF hybrid translation', () => {
  it.each(['The result is E=mc^2.', 'We evaluate p(x) here.', 'The targets it scores Qθ on.',
    'We sample θ from the prior.', 'The text layer lost this glyph �.', 'A\u0003B'])(
    'keeps mathematical and damaged text on the visual path: %s', text => {
      expect(pdfHybridPurpose({...prose, text})).toBe('formula');
    });
  it.each([prose.text, 'The library is at https://example.com/p(x)?a=1&b=2.', 'Το κείμενο είναι ελληνικό.',
    'The model DGUNet+ is compared with its predecessor.'])('batches ordinary text: %s', text => {
    expect(pdfHybridPurpose({...prose, text})).toBe('document');
  });
  it('preserves layout evidence and prioritizes the correct visual object prompt', () => {
    expect(pdfHybridPurpose({...prose, kind:'formula'})).toBe('formula');
    expect(pdfHybridPurpose({...prose, equationNumbers:['3']})).toBe('formula');
    expect(pdfHybridPurpose({...prose, sourceFontHints:[{letter:'X',variant:'bold'}]})).toBe('formula');
    for (const kind of ['figure','table'] as const) {
      expect(pdfHybridPurpose({...prose, kind, text:'E = mc²'})).toBe(kind);
    }
  });
  it('counts dense regions individually and excludes preserved references from both routes', () => {
    const unit = {text: 'Flattened', sourceRegions: [], equationNumbers: []};
    expect(pdfHybridPreview([prose, {...prose, kind:'figure'}, {...prose, kind:'table'},
      {...prose, visualUnits:[unit, unit]}, {...prose, referencePreserved:true, text:'A = B'}]))
      .toEqual({textBlocks:1, imageRequests:4, unifiedRequests:5, avoidedImages:1});
  });
});
