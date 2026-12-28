import { describe, expect, it } from 'vitest';
import {
  computeVisibleSearchWindow,
  defaultSearchScopeForView,
  searchMatchIdentity,
} from '../entrypoints/pdf/pdf-search-controller';

describe('pdf-search-controller helpers', () => {
  it('builds stable match identities for source and translated matches', () => {
    expect(searchMatchIdentity(undefined)).toBeUndefined();
    expect(
      searchMatchIdentity({
        pageNumber: 3,
        start: 10,
        end: 18,
        itemIndexes: [0],
        itemParts: [],
        topRatio: 0.2,
      }),
    ).toBe('source:3:10:18');
    expect(
      searchMatchIdentity({
        pageNumber: 3,
        start: 0,
        end: 4,
        itemIndexes: [0],
        itemParts: [],
        topRatio: 0,
        translationBlockId: 'blk-9',
      }),
    ).toBe('blk-9:3:0:4');
  });

  it('computes centered sliding result windows cleanly within bounds', () => {
    expect(computeVisibleSearchWindow(12, 3, 80)).toEqual({ start: 0, end: 12 });
    expect(computeVisibleSearchWindow(200, 0, 80)).toEqual({ start: 0, end: 80 });
    expect(computeVisibleSearchWindow(200, 100, 80)).toEqual({ start: 60, end: 140 });
    expect(computeVisibleSearchWindow(200, 195, 80)).toEqual({ start: 120, end: 200 });
  });

  it('maps reader view modes to default search scope', () => {
    expect(defaultSearchScopeForView('source')).toBe('source');
    expect(defaultSearchScopeForView('compare')).toBe('all');
    expect(defaultSearchScopeForView('reading')).toBe('translation');
  });
});
