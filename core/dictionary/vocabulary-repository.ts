import { citationUrl } from '../content/excerpt-citation';

export const VOCABULARY_BOOK_STORAGE_KEY = 'piVocabularyBookV1';
export const MAX_VOCABULARY_ENTRIES = 2_000;

export interface VocabularyEntry {
  key: string;
  word: string;
  pronunciation?: string;
  partOfSpeech?: string;
  meaning: string;
  contextSentence?: string;
  sourceTitle?: string;
  sourceUrl?: string;
  createdAt: number;
  updatedAt: number;
  lookupCount: number;
}

export interface SaveVocabularyInput {
  word: string;
  pronunciation?: string | undefined;
  partOfSpeech?: string | undefined;
  meaning: string;
  contextSentence?: string | undefined;
  sourceTitle?: string | undefined;
  sourceUrl?: string | undefined;
}

function cleanSingleLine(value: unknown, maxLength: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const normalized = value.replace(/\s+/gu, ' ').trim();
  if (!normalized) return undefined;
  return normalized.slice(0, maxLength);
}

export function normalizeVocabularyKey(word: string): string {
  return word.replace(/\s+/gu, ' ').trim().toLocaleLowerCase().slice(0, 120);
}

function sanitizeStoredEntry(raw: unknown): VocabularyEntry | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const candidate = raw as Record<string, unknown>;
  const word = cleanSingleLine(candidate.word, 120);
  const meaning = cleanSingleLine(candidate.meaning, 600);
  if (!word || !meaning) return undefined;
  const key = normalizeVocabularyKey(word);
  if (!key) return undefined;
  const pronunciation = cleanSingleLine(candidate.pronunciation, 120);
  const partOfSpeech = cleanSingleLine(candidate.partOfSpeech, 60);
  const contextSentence = cleanSingleLine(candidate.contextSentence, 600);
  const sourceTitle = cleanSingleLine(candidate.sourceTitle, 200);
  const sourceUrl = citationUrl(candidate.sourceUrl);
  const createdAt =
    typeof candidate.createdAt === 'number' && Number.isFinite(candidate.createdAt)
      ? Math.max(0, Math.trunc(candidate.createdAt))
      : 0;
  const updatedAt =
    typeof candidate.updatedAt === 'number' && Number.isFinite(candidate.updatedAt)
      ? Math.max(createdAt, Math.trunc(candidate.updatedAt))
      : createdAt;
  const lookupCount =
    typeof candidate.lookupCount === 'number' && Number.isFinite(candidate.lookupCount)
      ? Math.max(1, Math.trunc(candidate.lookupCount))
      : 1;
  return {
    key,
    word,
    ...(pronunciation ? { pronunciation } : {}),
    ...(partOfSpeech ? { partOfSpeech } : {}),
    meaning,
    ...(contextSentence ? { contextSentence } : {}),
    ...(sourceTitle ? { sourceTitle } : {}),
    ...(sourceUrl ? { sourceUrl } : {}),
    createdAt,
    updatedAt,
    lookupCount,
  };
}

export function normalizeVocabularyBook(raw: unknown): VocabularyEntry[] {
  if (!Array.isArray(raw)) return [];
  const byKey = new Map<string, VocabularyEntry>();
  for (const item of raw) {
    const entry = sanitizeStoredEntry(item);
    if (!entry) continue;
    const existing = byKey.get(entry.key);
    if (!existing || entry.updatedAt >= existing.updatedAt) {
      byKey.set(entry.key, entry);
    }
  }
  return [...byKey.values()].sort((left, right) => right.updatedAt - left.updatedAt);
}

export async function listVocabularyEntries(): Promise<VocabularyEntry[]> {
  try {
    const stored = await browser.storage.local.get(VOCABULARY_BOOK_STORAGE_KEY);
    return normalizeVocabularyBook(stored[VOCABULARY_BOOK_STORAGE_KEY]);
  } catch {
    return [];
  }
}

export async function isVocabularyWordSaved(word: string): Promise<boolean> {
  const key = normalizeVocabularyKey(word);
  if (!key) return false;
  const entries = await listVocabularyEntries();
  return entries.some((entry) => entry.key === key);
}

export async function saveVocabularyEntry(input: SaveVocabularyInput): Promise<VocabularyEntry> {
  const word = cleanSingleLine(input.word, 120);
  const meaning = cleanSingleLine(input.meaning, 600);
  if (!word || !meaning) {
    throw new Error('生词与释义不能为空。');
  }
  const key = normalizeVocabularyKey(word);
  const current = await listVocabularyEntries();
  const existing = current.find((entry) => entry.key === key);
  if (!existing && current.length >= MAX_VOCABULARY_ENTRIES) {
    throw new Error('生词本已达 2000 条上限，请先导出备份并清理部分旧词条。');
  }
  const now = Date.now();
  const pronunciation = cleanSingleLine(input.pronunciation, 120) ?? existing?.pronunciation;
  const partOfSpeech = cleanSingleLine(input.partOfSpeech, 60) ?? existing?.partOfSpeech;
  const contextSentence = cleanSingleLine(input.contextSentence, 600) ?? existing?.contextSentence;
  const sourceTitle = cleanSingleLine(input.sourceTitle, 200) ?? existing?.sourceTitle;
  const sourceUrl = citationUrl(input.sourceUrl) ?? existing?.sourceUrl;
  const nextEntry: VocabularyEntry = {
    key,
    word,
    ...(pronunciation ? { pronunciation } : {}),
    ...(partOfSpeech ? { partOfSpeech } : {}),
    meaning,
    ...(contextSentence ? { contextSentence } : {}),
    ...(sourceTitle ? { sourceTitle } : {}),
    ...(sourceUrl ? { sourceUrl } : {}),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    lookupCount: (existing?.lookupCount ?? 0) + 1,
  };
  const nextList = [nextEntry, ...current.filter((entry) => entry.key !== key)];
  await browser.storage.local.set({ [VOCABULARY_BOOK_STORAGE_KEY]: nextList });
  return nextEntry;
}

export async function removeVocabularyEntry(wordOrKey: string): Promise<boolean> {
  const key = normalizeVocabularyKey(wordOrKey);
  if (!key) return false;
  const current = await listVocabularyEntries();
  const nextList = current.filter((entry) => entry.key !== key);
  if (nextList.length === current.length) return false;
  if (nextList.length === 0) {
    await browser.storage.local.remove(VOCABULARY_BOOK_STORAGE_KEY);
  } else {
    await browser.storage.local.set({ [VOCABULARY_BOOK_STORAGE_KEY]: nextList });
  }
  return true;
}

export async function toggleVocabularyEntry(input: SaveVocabularyInput): Promise<boolean> {
  const key = normalizeVocabularyKey(input.word);
  if (!key) return false;
  const current = await listVocabularyEntries();
  if (current.some((entry) => entry.key === key)) {
    await removeVocabularyEntry(key);
    return false;
  }
  await saveVocabularyEntry(input);
  return true;
}

function escapeAnkiField(value: string | undefined): string {
  if (!value) return '';
  return value
    .replace(/&/gu, '&amp;')
    .replace(/</gu, '&lt;')
    .replace(/>/gu, '&gt;')
    .replace(/\t/gu, ' ')
    .replace(/\r?\n/gu, '<br>');
}

export function exportVocabularyAnkiTsv(entries: readonly VocabularyEntry[]): string {
  const header = [
    '#separator:tab',
    '#html:true',
    '#columns:Word\tPhonetic\tPartOfSpeech\tMeaning\tContext\tSource',
  ];
  const rows = entries.map((entry) => {
    const source = entry.sourceUrl
      ? `${escapeAnkiField(entry.sourceTitle || entry.sourceUrl)} (${escapeAnkiField(entry.sourceUrl)})`
      : escapeAnkiField(entry.sourceTitle);
    return [
      escapeAnkiField(entry.word),
      escapeAnkiField(entry.pronunciation),
      escapeAnkiField(entry.partOfSpeech),
      escapeAnkiField(entry.meaning),
      escapeAnkiField(entry.contextSentence),
      source,
    ].join('\t');
  });
  return [...header, ...rows, ''].join('\n');
}

export function exportVocabularyMarkdown(entries: readonly VocabularyEntry[]): string {
  const lines: string[] = [
    '# Pi Translator 生词本',
    '',
    `共 ${entries.length} 个词条`,
    '',
  ];
  for (const entry of entries) {
    const meta = [entry.pronunciation, entry.partOfSpeech].filter(Boolean).join(' · ');
    lines.push(`## ${entry.word}${meta ? ` (${meta})` : ''}`);
    lines.push('');
    lines.push(`- **释义**：${entry.meaning}`);
    if (entry.contextSentence) {
      lines.push(`- **语境**：${entry.contextSentence}`);
    }
    if (entry.sourceTitle || entry.sourceUrl) {
      const sourceLabel = entry.sourceTitle || entry.sourceUrl!;
      lines.push(
        entry.sourceUrl
          ? `- **来源**：[${sourceLabel.replace(/[[\]]/gu, '')}](${entry.sourceUrl})`
          : `- **来源**：${sourceLabel}`,
      );
    }
    lines.push('');
  }
  return lines.join('\n');
}
