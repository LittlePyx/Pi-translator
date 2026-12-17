import { citationUrl } from '../content/excerpt-citation';
import { webExcerptPageUrl } from '../content/web-excerpt-repository';
import type { PersistedPdfTranslationMarkerAnchor } from '../content/session-translation-markers';
import { termSourceUrl } from '../document/term-provenance';
import { isSupportedTargetLanguage, type SupportedTargetLanguage } from '../language/supported-target-languages';
import { withDocumentStorageLock } from '../translation/document-storage-lock';
import { savedReadingReference } from './vocabulary-reference';

export const VOCABULARY_BOOK_STORAGE_KEY = 'piVocabularyBookV1';
export const MAX_VOCABULARY_ENTRIES = 2_000;

export type VocabularyOrigin =
  | { kind: 'web'; prefix: string; suffix: string }
  | { kind: 'pdf'; readingId: string; anchor: PersistedPdfTranslationMarkerAnchor };

export interface VocabularySource {
  documentId?: string;
  origin?: VocabularyOrigin;
  targetLanguage?: SupportedTargetLanguage;
}

export interface VocabularyRecord extends VocabularySource {
  sourceId?: string;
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

/** The original V1 record stays in place, including its source and manual
 * meaning. Further occurrences are flat records, each with its own anchor. */
export interface VocabularyEntry extends VocabularyRecord {
  additionalSources?: VocabularyRecord[];
}

export function vocabularyRecords(entry: VocabularyEntry): VocabularyRecord[] {
  const { additionalSources, ...original } = entry;
  return [original, ...(additionalSources ?? [])];
}

export function vocabularyRecordById(entries: VocabularyEntry[], id: string): VocabularyRecord | undefined {
  for (const entry of entries) {
    if (entry.sourceId === id) return entry;
    const match = entry.additionalSources?.find(record => record.sourceId === id);
    if (match) return match;
  }
  return undefined;
}

export interface SaveVocabularyInput extends VocabularySource {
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
  // Do not store a half surrogate pair or a space at a new truncation boundary.
  return normalized.slice(0, maxLength).replace(/[\uD800-\uDBFF]$/u, '').trimEnd() || undefined;
}

export function normalizeVocabularyKey(word: string): string {
  return word.replace(/\s+/gu, ' ').trim().toLocaleLowerCase().slice(0, 120);
}

export function safeWordSourceUrl(raw: unknown): string | undefined {
  const url = termSourceUrl(raw);
  if (!url) return undefined;
  const parsed = new URL(url);
  parsed.hash = '';
  return parsed.href;
}

/** Older entries may have full signed URLs. Keep the original in its local
 * record, but never copy a transient access link into a portable file. */
export function portableVocabularyEntry(entry: VocabularyEntry): VocabularyEntry {
  const { additionalSources, ...first } = entry;
  const original = portableRecord(first);
  return additionalSources
    ? { ...original, additionalSources: additionalSources.map(portableRecord) }
    : original;
}

function portableRecord(entry: VocabularyRecord): VocabularyRecord {
  if (!entry.sourceUrl) return entry;
  const sourceUrl=safeWordSourceUrl(entry.sourceUrl);
  if (sourceUrl===entry.sourceUrl) return entry;
  const copy={...entry};
  if (copy.sourceTitle===copy.sourceUrl) delete copy.sourceTitle;
  if (sourceUrl) copy.sourceUrl=sourceUrl;
  else {
    delete copy.sourceUrl;
    if (copy.origin?.kind==='web') {
      delete copy.origin;
      delete copy.sourceId;
    }
  }
  return copy;
}

function readOrigin(raw: unknown, word: string): VocabularyOrigin | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const origin = raw as VocabularyOrigin;
  const context = (part: unknown) => typeof part === 'string' && part.length <= 256;
  if (origin.kind === 'web' && context(origin.prefix) && context(origin.suffix)) {
    return {kind:'web', prefix:origin.prefix, suffix:origin.suffix};
  }
  if (origin.kind !== 'pdf' || typeof origin.readingId !== 'string' || !/^[a-f0-9]{32}$/u.test(origin.readingId)) return undefined;
  const a = origin.anchor;
  if (!a || !Number.isSafeInteger(a.pageNumber) || a.pageNumber < 1 || a.pageNumber > 100000) return undefined;
  if (a.kind === 'text-quote' && context(a.prefix) && context(a.suffix) && typeof a.sourceText === 'string' &&
      a.sourceText.length <= 256 && normalizeVocabularyKey(a.sourceText) === normalizeVocabularyKey(word)) {
    return {kind:'pdf',readingId:origin.readingId,anchor:{kind:a.kind,pageNumber:a.pageNumber,sourceText:a.sourceText,prefix:a.prefix,suffix:a.suffix}};
  }
  if (a.kind === 'region') {
    const {pageNumber,leftRatio,topRatio,widthRatio,heightRatio} = a;
    if ([leftRatio,topRatio,widthRatio,heightRatio].every(v=>Number.isFinite(v)&&v>=0&&v<=1)
        && widthRatio>0 && heightRatio>0 && leftRatio+widthRatio<=1.000001 && topRatio+heightRatio<=1.000001) {
      return {kind:'pdf',readingId:origin.readingId,anchor:{kind:a.kind,pageNumber,leftRatio,topRatio,widthRatio,heightRatio}};
    }
  }
  return undefined;
}

function sanitizeRecord(raw: unknown, preserveV1Clipping = false): VocabularyRecord | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const candidate = raw as Record<string, unknown>;
  const readText = (value: unknown, limit: number): string | undefined => {
    const text = cleanSingleLine(value, limit);
    // 0.22.0 trimmed before slicing. At the exact field limit, retain its
    // original boundary byte-for-byte, including a clipped trailing space.
    if (preserveV1Clipping && text && typeof value === 'string' && value.length === limit &&
        /[ \uD800-\uDBFF]$/u.test(value) && value.replace(/\s+/gu, ' ').trimStart() === value) {
      return value;
    }
    return text;
  };
  const word = readText(candidate.word, 120);
  const meaning = readText(candidate.meaning, 600);
  if (!word || !meaning) return undefined;
  const key = normalizeVocabularyKey(word);
  if (!key) return undefined;
  const pronunciation = readText(candidate.pronunciation, 120);
  const partOfSpeech = readText(candidate.partOfSpeech, 60);
  const contextSentence = readText(candidate.contextSentence, 600);
  const sourceTitle = readText(candidate.sourceTitle, 200);
  const sourceUrl = citationUrl(candidate.sourceUrl);
  const origin = readOrigin(candidate.origin, word);
  if (candidate.origin !== undefined && (!origin || (origin.kind === 'web' && !sourceUrl))) return undefined;
  const sourceId = candidate.sourceId;
  if (sourceId!==undefined && (typeof sourceId!=='string'||!/^[a-f0-9-]{36}$/u.test(sourceId))) return undefined;
  const documentId = candidate.documentId;
  if (documentId !== undefined && (typeof documentId !== 'string' || !/^doc-[a-z0-9]{1,8}$/u.test(documentId))) return undefined;
  const targetLanguage = candidate.targetLanguage;
  if (targetLanguage !== undefined && (typeof targetLanguage !== 'string' || !isSupportedTargetLanguage(targetLanguage))) return undefined;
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
    ...(origin ? {origin} : {}),
    ...(sourceId ? {sourceId} : {}),
    ...(documentId ? {documentId} : {}),
    ...(targetLanguage ? {targetLanguage} : {}),
    createdAt,
    updatedAt,
    lookupCount,
  };
}

/** Quotes follow the same identity rules as saved notes. Ignore tracking
 * parameters, timestamps, display titles, snippets and alternative glosses. */
function locationKey(record: VocabularyRecord): string | undefined {
  const origin = record.origin;
  if (!origin) return;
  if (origin.kind === 'web') {
    if (!record.sourceUrl) return;
    return JSON.stringify(['web', webExcerptPageUrl(record.sourceUrl), origin.prefix, origin.suffix]);
  }
  const { readingId, anchor } = origin;
  if (anchor.kind === 'text-quote') {
    return JSON.stringify(['pdf', readingId, anchor.pageNumber, anchor.prefix, anchor.suffix]);
  }
  return JSON.stringify(['region', readingId, anchor.pageNumber, anchor.leftRatio, anchor.topRatio, anchor.widthRatio, anchor.heightRatio]);
}

function sanitizeStoredEntry(raw: unknown, preserveV1Clipping = false): VocabularyEntry | undefined {
  const primary = sanitizeRecord(raw, preserveV1Clipping);
  if (!primary) return;
  const extra = (raw as Record<string, unknown>).additionalSources;
  if (extra === undefined) return primary;
  if (!Array.isArray(extra) || !extra.length) return;
  const locations = new Set([locationKey(primary)]);
  const additionalSources: VocabularyRecord[] = [];
  for (const value of extra) {
    const record = sanitizeRecord(value, preserveV1Clipping);
    if (!record || record.key !== primary.key || !record.origin || !record.sourceId ||
        'additionalSources' in value || (record.sourceUrl && safeWordSourceUrl(record.sourceUrl) !== record.sourceUrl)) return;
    const location = locationKey(record);
    if (!location || locations.has(location)) return;
    locations.add(location);
    additionalSources.push(record);
  }
  return { ...primary, additionalSources };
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

function sameStoredValue(raw: unknown, normalized: unknown): boolean {
  if (raw === normalized) return true;
  if (!raw || !normalized || typeof raw !== 'object' || typeof normalized !== 'object') return false;
  if (Array.isArray(raw) !== Array.isArray(normalized)) return false;
  if (Array.isArray(raw) && Array.isArray(normalized) && raw.length !== normalized.length) return false;
  const a = raw as Record<string,unknown>, b = normalized as Record<string,unknown>;
  return Object.keys(a).length === Object.keys(b).length &&
    Object.keys(b).every(key=>Object.hasOwn(a,key) && sameStoredValue(a[key],b[key]));
}

/** A failed read or an unrecognised record must never become an empty book on write. */
export function checkedVocabularyEntries(raw: unknown): VocabularyEntry[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > MAX_VOCABULARY_ENTRIES) throw new Error('生词本格式或容量异常，原记录未改变。');
  const entries: VocabularyEntry[] = [];
  const keys = new Set<string>();
  const ids = new Set<string>();
  for (const value of raw) {
    const entry = sanitizeStoredEntry(value, true);
    if (!entry || keys.has(entry.key) || (entry.origin && !entry.sourceId) || !sameStoredValue(value,entry)) {
      throw new Error('生词本含无效或重复词条，原记录未改变。');
    }
    for (const item of [entry, ...entry.additionalSources ?? []]) {
      if (!item.sourceId) continue;
      if (ids.has(item.sourceId)) throw new Error('生词本含无效或重复词条，原记录未改变。');
      ids.add(item.sourceId);
    }
    keys.add(entry.key);
    entries.push(entry);
  }
  return entries.sort((a,b)=>b.updatedAt-a.updatedAt);
}

export async function listVocabularyEntries(): Promise<VocabularyEntry[]> {
  let stored: Record<string,unknown>;
  try {
    stored = await browser.storage.local.get(VOCABULARY_BOOK_STORAGE_KEY);
  } catch {
    throw new Error('生词本读取失败，请重试。');
  }
  return checkedVocabularyEntries(stored[VOCABULARY_BOOK_STORAGE_KEY]);
}

function addLocations(entry: VocabularyEntry, incoming: VocabularyRecord[], now?: number): VocabularyEntry {
  const known = new Set(vocabularyRecords(entry).map(locationKey));
  const added: VocabularyRecord[] = [];
  let updatedAt = entry.updatedAt;
  for (const record of incoming) {
    const location = locationKey(record);
    if (!location || known.has(location)) continue;
    known.add(location);
    added.push(record);
    updatedAt = Math.max(updatedAt, record.updatedAt);
  }
  if (!added.length) return entry;
  return {
    ...entry,
    additionalSources: [...(entry.additionalSources ?? []), ...added],
    updatedAt: now ?? updatedAt,
    lookupCount: entry.lookupCount + added.length,
  };
}

export function mergeVocabularyEntries(current: VocabularyEntry[], incoming: VocabularyEntry[]): VocabularyEntry[] {
  const byKey = new Map(current.map(item => [item.key, item]));
  for (const item of incoming) {
    const existing = byKey.get(item.key);
    byKey.set(item.key, existing ? addLocations(existing, vocabularyRecords(item)) : item);
  }
  if (byKey.size > MAX_VOCABULARY_ENTRIES) throw new Error('生词本已达 2000 条上限，请先导出备份并清理部分旧词条。');
  return checkedVocabularyEntries([...byKey.values()]);
}

export async function isVocabularyWordSaved(word: string): Promise<boolean> {
  const key = normalizeVocabularyKey(word);
  return Boolean(key) && (await listVocabularyEntries()).some(item => item.key === key);
}

export async function vocabularyVersion(entry: VocabularyEntry): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(entry)));
  return [...new Uint8Array(digest)].map(n => n.toString(16).padStart(2,'0')).join('');
}

export interface VocabularyStatus { saved: boolean; full?: boolean; version?: string; canAppend?: boolean; sourceId?: string; previousMeaning?: string }
async function statusFor(entry: VocabularyEntry | undefined, size = 0): Promise<VocabularyStatus> {
  if (entry) return {saved:true,version:await vocabularyVersion(entry)};
  return size >= MAX_VOCABULARY_ENTRIES ? {saved:false, full:true} : {saved:false};
}

export async function vocabularyStatus(word: string): Promise<VocabularyStatus> {
  const key = normalizeVocabularyKey(word);
  const entries = await listVocabularyEntries();
  return statusFor(entries.find(entry=>entry.key===key), entries.length);
}

function newRecord(input: SaveVocabularyInput, now: number): VocabularyRecord {
  if (!input.word.trim() || input.word.trim().length > 120 || !input.meaning.trim()) {
    throw new Error('生词与释义不能为空。');
  }
  const record = sanitizeRecord({
    ...input, sourceUrl: safeWordSourceUrl(input.sourceUrl),
    sourceId: input.origin ? crypto.randomUUID() : undefined,
    createdAt: now, updatedAt: now, lookupCount: 1,
  });
  if (!record) throw new Error('生词来源无效，原记录未改变。');
  return record;
}

/** Never return other documents, contexts or notes to a page. */
export async function inspectVocabularySource(input: SaveVocabularyInput): Promise<VocabularyStatus> {
  const candidate = newRecord(input, Date.now());
  const entries = await listVocabularyEntries();
  const current = entries.find(item => item.key === candidate.key);
  if (!current) return statusFor(undefined, entries.length);
  const location = locationKey(candidate);
  const match = location ? vocabularyRecords(current).find(item => locationKey(item) === location) : undefined;
  // Only after the user opens the saved star. An unbound quick lookup,
  // another article or a different translation direction is not this quote.
  const previous = match && candidate.documentId && match.documentId === candidate.documentId && candidate.targetLanguage
    ? savedReadingReference([match], candidate.word, candidate.targetLanguage) : undefined;
  return {
    ...await statusFor(current),
    canAppend: Boolean(location && !match),
    ...(previous && previous.meaning !== candidate.meaning ? { previousMeaning: previous.meaning } : {}),
    ...(match?.sourceId ? { sourceId: match.sourceId } : {}),
  };
}

async function writeBook(entries: VocabularyEntry[]): Promise<void> {
  if (entries.length > MAX_VOCABULARY_ENTRIES) throw new Error('生词本已达 2000 条上限，请先导出备份并清理部分旧词条。');
  checkedVocabularyEntries(entries);
  try {
    if (entries.length) await browser.storage.local.set({[VOCABULARY_BOOK_STORAGE_KEY]:entries});
    else await browser.storage.local.remove(VOCABULARY_BOOK_STORAGE_KEY);
  } catch {
    throw new Error('生词本保存失败，请检查存储空间后重试。');
  }
}

async function saveLocked(
  current: VocabularyEntry[],
  input: SaveVocabularyInput,
  appendOnly = false,
): Promise<VocabularyEntry> {
  const key = normalizeVocabularyKey(input.word);
  const previous = current.find(item => item.key === key);
  const now = Math.max(Date.now(), (previous?.updatedAt ?? 0) + 1);
  const record = newRecord(input, now);
  let entry: VocabularyEntry;
  if (!previous) {
    entry = record;
  } else if (appendOnly || (record.origin && locationKey(record) !== locationKey(previous))) {
    entry = addLocations(previous, [record], now);
    if (entry === previous) return previous;
  } else {
    // Explicit edits retain the original anchor, its ID and all other examples.
    entry = {
      ...previous, ...record,
      ...(previous.sourceId ? { sourceId: previous.sourceId } : {}),
      createdAt: previous.createdAt, lookupCount: previous.lookupCount + 1,
    };
  }
  await writeBook([entry, ...current.filter(item => item.key !== key)]);
  return entry;
}

export function saveVocabularyEntry(input: SaveVocabularyInput): Promise<VocabularyEntry> {
  return withDocumentStorageLock(async()=>saveLocked(await listVocabularyEntries(),input));
}

async function removeLocked(current: VocabularyEntry[], key: string, version?: string): Promise<boolean> {
  const existing = current.find(item=>item.key===key);
  if (!existing) return false;
  if (version !== undefined && version !== await vocabularyVersion(existing)) {
    throw new Error('词条已在其他窗口更新，请重新核对。');
  }
  await writeBook(current.filter(item=>item.key!==key));
  return true;
}

export function removeVocabularyEntry(wordOrKey: string, expectedVersion?: string): Promise<boolean> {
  return withDocumentStorageLock(async()=>removeLocked(await listVocabularyEntries(),normalizeVocabularyKey(wordOrKey),expectedVersion));
}

/** Only the focused occurrence is removed; notes and confirmed terms live in
 * independent repositories. The returned version is required for undo. */
export function removeVocabularySource(
  key: string, sourceId: string, expectedVersion: string,
): Promise<string> {
  return withDocumentStorageLock(async () => {
    const current = await listVocabularyEntries();
    const existing = current.find(entry => entry.key === key);
    if (!existing?.additionalSources || await vocabularyVersion(existing) !== expectedVersion) {
      throw new Error('词条已在其他窗口更新，请重新核对。');
    }
    const records = vocabularyRecords(existing);
    const remaining = records.filter(record => record.sourceId !== sourceId || !record.origin);
    if (!remaining.length || remaining.length !== records.length - 1) {
      throw new Error('词条已在其他窗口更新，请重新核对。');
    }
    const [primary, ...others] = remaining;
    const entry: VocabularyEntry = {
      ...primary!,
      createdAt: existing.createdAt,
      updatedAt: Math.max(Date.now(), existing.updatedAt + 1),
      lookupCount: existing.lookupCount,
      ...(others.length ? { additionalSources: others } : {}),
    };
    const version = await vocabularyVersion(entry);
    await writeBook(current.map(row => row.key === key ? entry : row));
    return version;
  });
}

export function restoreVocabularyEntry(entry: VocabularyEntry, afterRemoval?: string): Promise<void> {
  return withDocumentStorageLock(async()=>{
    const current = await listVocabularyEntries();
    const existing = current.find(item => item.key === entry.key);
    if (afterRemoval === undefined ? Boolean(existing) : !existing || afterRemoval !== await vocabularyVersion(existing)) {
      throw new Error('词条已在其他窗口更新，请重新核对。');
    }
    const restored = checkedVocabularyEntries([entry]);
    await writeBook(mergeVocabularyEntries(current.filter(item => item.key !== entry.key), restored));
  });
}

/** The UI sends a desired state. Two stale “save” buttons must never delete a word. */
export function setVocabularySaved(input: SaveVocabularyInput, saved: boolean, version?: string): Promise<VocabularyStatus> {
  return withDocumentStorageLock(async()=>{
    const current = await listVocabularyEntries();
    const key=normalizeVocabularyKey(input.word);
    if (!saved) {
      if (!version) throw new Error('请先核对生词本状态。');
      await removeLocked(current,key,version);
      return {saved:false};
    }
    const existing = current.find(item => item.key === key);
    if (version !== undefined && (!existing || version !== await vocabularyVersion(existing))) {
      throw new Error('词条已在其他窗口更新，请重新核对。');
    }
    return statusFor(await saveLocked(current, input, true));
  });
}

export function toggleVocabularyEntry(input: SaveVocabularyInput): Promise<boolean> {
  return withDocumentStorageLock(async()=>{
    const current=await listVocabularyEntries();
    if (await removeLocked(current,normalizeVocabularyKey(input.word))) return false;
    await saveLocked(current,input);
    return true;
  });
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

function sourceLabel(record: VocabularyRecord): string {
  const title = record.sourceTitle || (record.origin?.kind === 'pdf' ? 'PDF' : record.sourceUrl) || '';
  return record.origin?.kind === 'pdf' ? `${title} · p. ${record.origin.anchor.pageNumber}` : title;
}

export function exportVocabularyAnkiTsv(entries: readonly VocabularyEntry[]): string {
  const header = [
    '#separator:tab',
    '#html:true',
    '#columns:Word\tPhonetic\tPartOfSpeech\tMeaning\tContext\tSource',
  ];
  const rows = entries.map(portableVocabularyEntry).map(entry => {
    const records = vocabularyRecords(entry);
    const sources = records.map(record => {
      const label = escapeAnkiField(sourceLabel(record));
      return record.sourceUrl ? `${label} (${escapeAnkiField(record.sourceUrl)})` : label;
    });
    return [
      escapeAnkiField(entry.word),
      escapeAnkiField(entry.pronunciation),
      escapeAnkiField(entry.partOfSpeech),
      [...new Set(records.map(item => escapeAnkiField(item.meaning)))].join('<br>'),
      records.map(item => escapeAnkiField(item.contextSentence)).join('<br>'),
      sources.join('<br>'),
    ].join('\t');
  });
  return [...header, ...rows, ''].join('\n');
}

export function exportVocabularyMarkdown(entries: readonly VocabularyEntry[]): string {
  const lines: string[] = ['# Pi Translator 生词本', '', `共 ${entries.length} 个词条`, ''];
  for (const entry of entries.map(portableVocabularyEntry)) {
    const meta = [entry.pronunciation, entry.partOfSpeech].filter(Boolean).join(' · ');
    lines.push(`## ${entry.word}${meta ? ` (${meta})` : ''}`, '');
    for (const record of vocabularyRecords(entry)) {
      lines.push(`- **释义**：${record.meaning}`);
      if (record.contextSentence) lines.push(`- **语境**：${record.contextSentence}`);
      const title = sourceLabel(record);
      if (title) lines.push(record.sourceUrl
        ? `- **来源**：[${title.replace(/[[\]]/gu, '')}](${record.sourceUrl})`
        : `- **来源**：${title}`);
      lines.push('');
    }
  }
  return lines.join('\n');
}
