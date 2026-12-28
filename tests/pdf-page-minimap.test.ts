import { describe, expect, it } from 'vitest';
import { computePdfPageStatuses } from '../entrypoints/pdf/pdf-page-minimap';

describe('pdf-page-minimap', () => {
  it('classifies per-page statuses cleanly by priority (review > annotated > translated > idle)', () => {
    const statuses = computePdfPageStatuses({
      pageCount: 4,
      annotatedPages: new Set([2, 3]),
      blocks: [
        { pageNumber: 1, status: 'done', translatedText: '第一页译文' },
        { pageNumber: 2, status: 'done', translatedText: '第二页译文' },
        { pageNumber: 3, status: 'done', translatedText: '第三页', formulaReviewMessage: '公式待核对' },
        { pageNumber: 4, status: 'idle', translatedText: '' },
      ],
    });

    expect(statuses.map((s) => [s.pageNumber, s.status])).toEqual([
      [1, 'translated'],
      [2, 'annotated'],
      [3, 'review'],
      [4, 'idle'],
    ]);
  });

  it('returns empty list for zero pages', () => {
    expect(computePdfPageStatuses({ pageCount: 0, blocks: [] })).toEqual([]);
  });
});
