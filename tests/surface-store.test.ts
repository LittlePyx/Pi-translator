import { describe, expect, it, vi } from 'vitest';
import { createSurfaceStore, shallowEqual } from '../core/app/surface-store';

describe('createSurfaceStore', () => {
  it('separates canonical domain state from operational UI state', () => {
    const store = createSurfaceStore({
      canonical: { targetLanguage: 'zh-CN', terms: [{ source: 'attention', target: '注意力' }] },
      operational: { loading: false, activeDialog: null as string | null },
    });

    const canonicalWatcher = vi.fn();
    const operationalWatcher = vi.fn();
    store.select((s) => s.canonical, canonicalWatcher);
    store.select((s) => s.operational, operationalWatcher);

    store.setOperational((op) => ({ ...op, loading: true }));
    expect(operationalWatcher).toHaveBeenCalledTimes(1);
    expect(canonicalWatcher).not.toHaveBeenCalled();

    store.setCanonical((c) => ({ ...c, targetLanguage: 'en' }));
    expect(canonicalWatcher).toHaveBeenCalledTimes(1);
    expect(operationalWatcher).toHaveBeenCalledTimes(1);

    const snapshot = store.snapshotCanonical();
    expect(snapshot).toEqual({
      targetLanguage: 'en',
      terms: [{ source: 'attention', target: '注意力' }],
    });
    expect('loading' in (snapshot as Record<string, unknown>)).toBe(false);
  });

  it('deduplicates selector notifications via shallow equality and supports unsubscribe', () => {
    const store = createSurfaceStore({
      canonical: { page: 1, zoom: 1.25 },
      operational: { scrolling: false },
    });

    const pageOnly = vi.fn();
    const unsubscribe = store.select(
      (s) => ({ page: s.canonical.page }),
      pageOnly,
    );

    store.setCanonical((c) => ({ ...c, zoom: 1.5 }));
    expect(pageOnly).not.toHaveBeenCalled();

    store.setCanonical((c) => ({ ...c, page: 2 }));
    expect(pageOnly).toHaveBeenCalledTimes(1);
    expect(pageOnly).toHaveBeenLastCalledWith({ page: 2 }, { page: 1 });

    unsubscribe();
    store.setCanonical((c) => ({ ...c, page: 3 }));
    expect(pageOnly).toHaveBeenCalledTimes(1);
  });

  it('skips notifications when updater returns the identical reference', () => {
    const store = createSurfaceStore({
      canonical: { count: 0 },
      operational: { open: false },
    });
    const listener = vi.fn();
    store.subscribe(listener);

    expect(store.setCanonical((c) => c)).toBe(false);
    expect(store.setOperational((o) => o)).toBe(false);
    expect(listener).not.toHaveBeenCalled();
  });

  it('compares primitives, arrays, and flat objects in shallowEqual', () => {
    expect(shallowEqual([1, 2], [1, 2])).toBe(true);
    expect(shallowEqual([1, 2], [1, 3])).toBe(false);
    expect(shallowEqual({ a: 1, b: 'x' }, { a: 1, b: 'x' })).toBe(true);
    expect(shallowEqual({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(shallowEqual(NaN, NaN)).toBe(true);
  });
});
