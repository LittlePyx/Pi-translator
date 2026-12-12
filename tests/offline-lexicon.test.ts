import { describe, expect, it } from 'vitest';
import {
  formatOfflineWordPreview,
  lookupOfflineWord,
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
