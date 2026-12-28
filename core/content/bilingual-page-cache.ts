import type { BilingualPageSessionDescriptor } from '../translation/bilingual-page-session';

export const BILINGUAL_PARAGRAPH_CACHE_STORAGE_KEY = 'piBilingualParagraphCacheV1';

const MAX_CACHED_ENTRIES = 400;
const MAX_TOTAL_CHARACTERS = 320_000;
const MAX_ENTRY_LENGTH = 16_000;
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface CachedBilingualParagraphEntry {
  scopeKey: string;
  signature: string;
  translatedText: string;
  updatedAt: number;
}

interface StoredParagraphCache {
  version: 1;
  entries: CachedBilingualParagraphEntry[];
}

export interface ParagraphCacheStorageAdapter {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
}

function defaultStorageAdapter(): ParagraphCacheStorageAdapter | undefined {
  if (typeof browser === 'undefined' || !browser.storage?.local) return undefined;
  return {
    get: (key) => browser.storage.local.get(key) as Promise<Record<string, unknown>>,
    set: (items) => browser.storage.local.set(items),
  };
}

export function bilingualParagraphCacheScopeKey(
  descriptor: BilingualPageSessionDescriptor,
): string {
  return [
    descriptor.pageKey,
    descriptor.targetLanguage,
    descriptor.sourceLanguage,
    descriptor.style,
    descriptor.contentMode,
  ].join('|');
}

function isValidEntry(value: unknown): value is CachedBilingualParagraphEntry {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.scopeKey === 'string' &&
    candidate.scopeKey.length > 0 &&
    candidate.scopeKey.length <= 160 &&
    typeof candidate.signature === 'string' &&
    candidate.signature.length > 0 &&
    candidate.signature.length <= 64 &&
    typeof candidate.translatedText === 'string' &&
    candidate.translatedText.length > 0 &&
    candidate.translatedText.length <= MAX_ENTRY_LENGTH &&
    typeof candidate.updatedAt === 'number' &&
    Number.isFinite(candidate.updatedAt)
  );
}

export function pruneParagraphCacheEntries(
  entries: CachedBilingualParagraphEntry[],
  now = Date.now(),
): CachedBilingualParagraphEntry[] {
  const cutoff = now - CACHE_TTL_MS;
  const deduped = new Map<string, CachedBilingualParagraphEntry>();
  for (const entry of entries) {
    if (!isValidEntry(entry)) continue;
    if (entry.updatedAt < cutoff) continue;
    const compositeKey = `${entry.scopeKey}\u0000${entry.signature}`;
    const existing = deduped.get(compositeKey);
    if (!existing || entry.updatedAt >= existing.updatedAt) {
      deduped.set(compositeKey, entry);
    }
  }
  const sorted = [...deduped.values()].sort((a, b) => b.updatedAt - a.updatedAt);
  const kept: CachedBilingualParagraphEntry[] = [];
  let totalChars = 0;
  for (const entry of sorted) {
    if (kept.length >= MAX_CACHED_ENTRIES) break;
    if (totalChars + entry.translatedText.length > MAX_TOTAL_CHARACTERS) continue;
    kept.push(entry);
    totalChars += entry.translatedText.length;
  }
  return kept;
}

async function readRawEntries(
  adapter: ParagraphCacheStorageAdapter,
  now: number,
): Promise<CachedBilingualParagraphEntry[]> {
  try {
    const raw = await adapter.get(BILINGUAL_PARAGRAPH_CACHE_STORAGE_KEY);
    const payload = raw[BILINGUAL_PARAGRAPH_CACHE_STORAGE_KEY] as Partial<StoredParagraphCache> | undefined;
    if (!payload || payload.version !== 1 || !Array.isArray(payload.entries)) return [];
    return pruneParagraphCacheEntries(payload.entries, now);
  } catch {
    return [];
  }
}

export async function readCachedPageParagraphs(
  descriptor: BilingualPageSessionDescriptor,
  options: { storage?: ParagraphCacheStorageAdapter; now?: number } = {},
): Promise<Map<string, string>> {
  const adapter = options.storage ?? defaultStorageAdapter();
  const result = new Map<string, string>();
  if (!adapter) return result;
  const scopeKey = bilingualParagraphCacheScopeKey(descriptor);
  const entries = await readRawEntries(adapter, options.now ?? Date.now());
  for (const entry of entries) {
    if (entry.scopeKey === scopeKey) {
      result.set(entry.signature, entry.translatedText);
    }
  }
  return result;
}

let writeQueue: Promise<void> = Promise.resolve();

export function writeCachedPageParagraphs(
  descriptor: BilingualPageSessionDescriptor,
  paragraphs: ReadonlyArray<{ signature: string; translatedText: string }>,
  options: { storage?: ParagraphCacheStorageAdapter; now?: number } = {},
): Promise<void> {
  const adapter = options.storage ?? defaultStorageAdapter();
  if (!adapter || !paragraphs.length) return Promise.resolve();
  const scopeKey = bilingualParagraphCacheScopeKey(descriptor);
  const now = options.now ?? Date.now();
  const run = async () => {
    const existing = await readRawEntries(adapter, now);
    const additions: CachedBilingualParagraphEntry[] = [];
    for (const item of paragraphs) {
      const trimmed = item.translatedText.trim();
      if (!item.signature || !trimmed || trimmed.length > MAX_ENTRY_LENGTH) continue;
      additions.push({
        scopeKey,
        signature: item.signature,
        translatedText: trimmed,
        updatedAt: now,
      });
    }
    if (!additions.length) return;
    const merged = pruneParagraphCacheEntries([...existing, ...additions], now);
    await adapter.set({
      [BILINGUAL_PARAGRAPH_CACHE_STORAGE_KEY]: {
        version: 1,
        entries: merged,
      } satisfies StoredParagraphCache,
    });
  };
  writeQueue = writeQueue.catch(() => undefined).then(run);
  return writeQueue.catch(() => undefined);
}

export function clearCachedPageParagraphs(
  descriptor: BilingualPageSessionDescriptor,
  options: { storage?: ParagraphCacheStorageAdapter; now?: number } = {},
): Promise<void> {
  const adapter = options.storage ?? defaultStorageAdapter();
  if (!adapter) return Promise.resolve();
  const scopeKey = bilingualParagraphCacheScopeKey(descriptor);
  const now = options.now ?? Date.now();
  const run = async () => {
    const existing = await readRawEntries(adapter, now);
    const remaining = existing.filter((entry) => entry.scopeKey !== scopeKey);
    if (remaining.length === existing.length) return;
    await adapter.set({
      [BILINGUAL_PARAGRAPH_CACHE_STORAGE_KEY]: {
        version: 1,
        entries: remaining,
      } satisfies StoredParagraphCache,
    });
  };
  writeQueue = writeQueue.catch(() => undefined).then(run);
  return writeQueue.catch(() => undefined);
}
