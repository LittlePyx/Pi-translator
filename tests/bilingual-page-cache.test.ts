import { describe, expect, it } from 'vitest';
import {
  clearCachedPageParagraphs,
  pruneParagraphCacheEntries,
  readCachedPageParagraphs,
  writeCachedPageParagraphs,
  type ParagraphCacheStorageAdapter,
} from '../core/content/bilingual-page-cache';
import type { BilingualPageSessionDescriptor } from '../core/translation/bilingual-page-session';

function createMemoryStorage(): ParagraphCacheStorageAdapter {
  const store = new Map<string, unknown>();
  return {
    async get(key) {
      return store.has(key) ? { [key]: store.get(key) } : {};
    },
    async set(items) {
      for (const [key, value] of Object.entries(items)) {
        store.set(key, value);
      }
    },
  };
}

const baseDescriptor: BilingualPageSessionDescriptor = {
  pageKey: 'page-abc123',
  targetLanguage: 'zh-CN',
  sourceLanguage: 'auto',
  style: 'academic',
  contentMode: 'auto',
};

describe('bilingual page local paragraph cache', () => {
  it('stores and restores translated paragraphs for matching page descriptors', async () => {
    const storage = createMemoryStorage();
    const now = 1_700_000_000_000;
    await writeCachedPageParagraphs(
      baseDescriptor,
      [
        { signature: 'block-1', translatedText: '第一段译文' },
        { signature: 'block-2', translatedText: '第二段译文' },
      ],
      { storage, now },
    );

    const restored = await readCachedPageParagraphs(baseDescriptor, { storage, now: now + 1000 });
    expect(restored.get('block-1')).toBe('第一段译文');
    expect(restored.get('block-2')).toBe('第二段译文');
  });

  it('isolates cached entries across target languages and pages', async () => {
    const storage = createMemoryStorage();
    const now = 1_700_000_000_000;
    await writeCachedPageParagraphs(
      baseDescriptor,
      [{ signature: 'block-1', translatedText: '中文译文' }],
      { storage, now },
    );

    const otherLang = await readCachedPageParagraphs(
      { ...baseDescriptor, targetLanguage: 'ja' },
      { storage, now: now + 1000 },
    );
    expect(otherLang.size).toBe(0);

    const otherPage = await readCachedPageParagraphs(
      { ...baseDescriptor, pageKey: 'page-other999' },
      { storage, now: now + 1000 },
    );
    expect(otherPage.size).toBe(0);
  });

  it('expires entries older than 7 days and respects bounded eviction', () => {
    const now = 1_700_000_000_000;
    const eightDaysAgo = now - 8 * 24 * 60 * 60 * 1000;
    const entries = [
      { scopeKey: 's1', signature: 'old', translatedText: '过期译文', updatedAt: eightDaysAgo },
      { scopeKey: 's1', signature: 'fresh', translatedText: '有效译文', updatedAt: now - 1000 },
    ];
    const pruned = pruneParagraphCacheEntries(entries, now);
    expect(pruned.map((e) => e.signature)).toEqual(['fresh']);
  });

  it('clears cached paragraphs for a specific descriptor without touching other pages', async () => {
    const storage = createMemoryStorage();
    const now = 1_700_000_000_000;
    const otherDescriptor: BilingualPageSessionDescriptor = {
      ...baseDescriptor,
      pageKey: 'page-xyz987',
    };
    await writeCachedPageParagraphs(
      baseDescriptor,
      [{ signature: 'block-1', translatedText: 'A' }],
      { storage, now },
    );
    await writeCachedPageParagraphs(
      otherDescriptor,
      [{ signature: 'block-1', translatedText: 'B' }],
      { storage, now },
    );
    await clearCachedPageParagraphs(baseDescriptor, { storage, now: now + 500 });

    expect((await readCachedPageParagraphs(baseDescriptor, { storage, now: now + 1000 })).size).toBe(0);
    expect((await readCachedPageParagraphs(otherDescriptor, { storage, now: now + 1000 })).get('block-1')).toBe('B');
  });
});
