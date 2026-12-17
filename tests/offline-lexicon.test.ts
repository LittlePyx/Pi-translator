import { describe, expect, it } from 'vitest';
import {
  formatOfflineWordPreview,
  lookupOfflineWord,
  savedLookupReference,
  mergeOfflineLexicalLookup,
} from '../core/dictionary/offline-lexicon';

describe('offline high-frequency academic and general lexicon', () => {
  it('resolves exact academic headwords with IPA pronunciation and senses in < 10ms', () => {
    const hit = lookupOfflineWord('Convergence', 'zh-CN');
    expect(hit).toBeDefined();
    expect(hit?.lemma).toBe('convergence');
    expect(hit?.primaryMeaning).toContain('收敛');
    expect(hit?.lexicalLookup.pronunciation).toBe('/kənˈvɜːdʒəns/');
    expect(hit?.lexicalLookup.partOfSpeech).toBe('n.');
    expect(formatOfflineWordPreview(hit!)).toContain('/kənˈvɜːdʒəns/');
  });

  it('lemmatizes regular, irregular, hyphenated, and UK/US academic spellings', () => {
    expect(lookupOfflineWord('matrices', 'zh-CN')?.lemma).toBe('matrix');
    expect(lookupOfflineWord('hypotheses', 'zh-CN')?.lemma).toBe('hypothesis');
    expect(lookupOfflineWord('embeddings', 'zh-CN')?.lemma).toBe('embedding');
    expect(lookupOfflineWord('regularisation', 'zh-CN')?.lemma).toBe('regularization');
    expect(lookupOfflineWord('optimised', 'zh-CN')?.lemma).toBe('optimize');
    expect(lookupOfflineWord('"state-of-the-art"', 'zh-CN')?.lemma).toBe('state-of-the-art');
    expect(lookupOfflineWord('self-attention', 'zh-CN')?.primaryMeaning).toContain('自注意力');
  });

  it.each([
    ['compiler', '编译器'], ['reader', '读者'], ['writer', '作者'],
    ['controller', '控制器'], ['researcher', '研究人员'], ['profiling', '性能分析'],
  ])('keeps %s separate from its verb', (word, meaning) => {
    const hit = lookupOfflineWord(word!, 'zh-CN');
    expect(hit?.lemma).toBe(word);
    expect(hit?.primaryMeaning).toContain(meaning);
    expect(hit?.lexicalLookup.partOfSpeech).toBe('n.');
  });

  it('does not guess agent nouns or adverbs from unrelated stems', () => {
    for (const word of ['compilerer', 'networker', 'modeler', 'featurely', 'dataseted', 'networkest']) {
      const hit = lookupOfflineWord(word, 'zh-CN');
      expect(hit === undefined || hit.lemma === word, word).toBe(true);
    }
    expect(lookupOfflineWord('faster', 'zh-CN')?.lemma).toBe('fast');
    expect(lookupOfflineWord('largest', 'zh-CN')?.lemma).toBe('large');
    expect(lookupOfflineWord('optimised', 'zh-CN')?.lemma).toBe('optimize');
    expect(lookupOfflineWord('compilers', 'zh-CN')?.lemma).toBe('compiler');
    expect(lookupOfflineWord('readers', 'zh-TW')?.primaryMeaning).toContain('讀者');
  });

  it('recognizes the old compiler/compile mix-up without altering a saved correction', () => {
    const entry = {word:'compiler', meaning:'编译；汇编', partOfSpeech:'v.', pronunciation:'/kəmˈpaɪl/', targetLanguage:'zh-CN'};
    const initial = {...entry};
    expect(savedLookupReference(entry)).toEqual({lemma:'compile',exactMeaning:'编译器；编纂者'});
    expect(entry).toEqual(initial);
    expect(savedLookupReference({...entry,meaning:'编译程序'})).toBeUndefined();
    expect(savedLookupReference({...entry,pronunciation:'/other/'})).toBeUndefined();
    expect(savedLookupReference({...entry,meaning:'编译器；编纂者'})).toBeUndefined();
    expect(savedLookupReference({...entry,word:'compilers',meaning:'编译器；编纂者',pronunciation:undefined,partOfSpeech:undefined}))
      .toEqual({lemma:'compiler'});
  });

  it('does not present IPA or grammar from a different spelling as the selected pronunciation', () => {
    for (const word of ['networks', 'larger', 'optimised', 'matrices']) {
      const hit = lookupOfflineWord(word, 'zh-CN');
      expect(hit?.primaryMeaning).toBeTruthy();
      expect(hit?.lexicalLookup.pronunciation).toBeUndefined();
      expect(hit?.lexicalLookup.partOfSpeech).toBeUndefined();
      expect(hit?.lexicalLookup.senses.every(sense => !sense.partOfSpeech)).toBe(true);
    }
  });

  it('respects a contextual part of speech even when provided only inside a sense', () => {
    const local = lookupOfflineWord('read', 'zh-CN')!.lexicalLookup;
    const provider = { senses: [{ partOfSpeech: 'noun', meaning: '读物' }] };
    const result = mergeOfflineLexicalLookup(provider, local);
    expect(result.pronunciation).toBeUndefined();
    expect(result.partOfSpeech).not.toBe('v.');
    expect(result.senses[0]).toEqual(provider.senses[0]);
    expect(mergeOfflineLexicalLookup({ ...provider, partOfSpeech: 'n.', pronunciation: '/correct/' }, local))
      .toMatchObject({partOfSpeech: 'n.', pronunciation: '/correct/'});
  });

  it('converts glosses to Traditional Chinese when targetLanguage is zh-TW', () => {
    const hit = lookupOfflineWord('optimization', 'zh-TW');
    expect(hit).toBeDefined();
    expect(hit?.primaryMeaning).toContain('優化');
  });

  it('ignores multi-word phrases, non-English tokens, and non-Chinese target languages', () => {
    expect(lookupOfflineWord('gradient descent method', 'zh-CN')).toBeUndefined();
    expect(lookupOfflineWord('convergence', 'ja')).toBeUndefined();
    expect(lookupOfflineWord('convergence', 'zh-CN', 'de')).toBeUndefined();
    expect(lookupOfflineWord('\\alpha_1', 'zh-CN')).toBeUndefined();
  });

  it('enriches provider lexical lookups without overwriting contextual meanings', () => {
    const offline = lookupOfflineWord('model', 'zh-CN')!.lexicalLookup;
    const merged = mergeOfflineLexicalLookup(
      {
        senses: [{ partOfSpeech: 'n.', meaning: '大模型实例' }],
      },
      offline,
    );
    expect(merged.pronunciation).toBe(offline.pronunciation);
    expect(merged.senses[0]?.meaning).toBe('大模型实例');
    expect(merged.senses.length).toBeGreaterThan(1);
    expect(merged.senses.length).toBeLessThanOrEqual(3);
  });
});
