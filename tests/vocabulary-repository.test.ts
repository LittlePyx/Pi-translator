import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  exportVocabularyAnkiTsv,
  exportVocabularyMarkdown,
  isVocabularyWordSaved,
  listVocabularyEntries,
  normalizeVocabularyKey,
  removeVocabularyEntry,
  saveVocabularyEntry,
  toggleVocabularyEntry,
  VOCABULARY_BOOK_STORAGE_KEY,
} from '../core/dictionary/vocabulary-repository';

describe('vocabulary book repository and Anki export', () => {
  let localStore: Record<string, unknown> = {};

  beforeEach(() => {
    localStore = {};
    vi.stubGlobal('browser', {
      storage: {
        local: {
          get: vi.fn(async (key: string) => ({ [key]: localStore[key] })),
          set: vi.fn(async (values: Record<string, unknown>) => {
            Object.assign(localStore, structuredClone(values));
          }),
          remove: vi.fn(async (key: string) => {
            delete localStore[key];
          }),
        },
      },
    });
  });

  it('normalizes keys, toggles saved entries, and cleans storage when empty', async () => {
    expect(normalizeVocabularyKey('  Convergence  Rate ')).toBe('convergence rate');
    expect(await isVocabularyWordSaved('convergence')).toBe(false);

    const added = await toggleVocabularyEntry({
      word: 'convergence',
      pronunciation: '/kənˈvɜːdʒəns/',
      partOfSpeech: 'n.',
      meaning: '收敛；汇合',
      contextSentence: 'Uniform convergence holds on compact sets.',
      sourceTitle: 'Analysis Notes',
      sourceUrl: 'https://arxiv.org/abs/2312.00752',
    });
    expect(added).toBe(true);
    expect(await isVocabularyWordSaved('  CONVERGENCE ')).toBe(true);

    const updated = await saveVocabularyEntry({
      word: 'Convergence',
      meaning: '（数学）收敛性',
    });
    expect(updated.lookupCount).toBe(2);
    expect(updated.pronunciation).toBe('/kənˈvɜːdʒəns/');

    const entries = await listVocabularyEntries();
    expect(entries).toHaveLength(1);

    const removedByToggle = await toggleVocabularyEntry({
      word: 'convergence',
      meaning: '收敛',
    });
    expect(removedByToggle).toBe(false);
    expect(await listVocabularyEntries()).toEqual([]);
    expect(VOCABULARY_BOOK_STORAGE_KEY in localStore).toBe(false);
    expect(await removeVocabularyEntry('nonexistent')).toBe(false);
  });

  it('exports Anki TSV and Markdown while escaping tabs, HTML, and unsafe URLs', async () => {
    const saved = await saveVocabularyEntry({
      word: 'eigenvalue',
      pronunciation: '/ˈaɪɡənˌvæljuː/',
      partOfSpeech: 'n.',
      meaning: '特征值\t<本征值>\n线性代数核心概念',
      contextSentence: 'Let λ > 0 be the largest eigenvalue.',
      sourceTitle: 'Matrix Paper',
      sourceUrl: 'javascript:alert(1)',
    });
    expect(saved.sourceUrl).toBeUndefined();

    const tsv = exportVocabularyAnkiTsv([saved]);
    expect(tsv).toContain('#separator:tab\n#html:true');
    expect(tsv).toContain('eigenvalue\t/ˈaɪɡənˌvæljuː/\tn.\t特征值 &lt;本征值&gt; 线性代数核心概念\tLet λ &gt; 0 be the largest eigenvalue.\tMatrix Paper');

    const md = exportVocabularyMarkdown([saved]);
    expect(md).toContain('# Pi Translator 生词本');
    expect(md).toContain('## eigenvalue (/ˈaɪɡənˌvæljuː/ · n.)');
    expect(md).toContain('- **释义**：特征值 <本征值> 线性代数核心概念');
  });
});
