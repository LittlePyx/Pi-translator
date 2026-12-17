import { describe, expect, it } from 'vitest';
import { confirmedSelectionTerm } from '../core/dictionary/document-lookup';
import type { DocumentConfirmedTerm } from '../core/document/document-memory-repository';
import type { TranslateRequest } from '../core/translation/types';
import { lookupSourceLabel } from '../ui/translation-timing';

const source = { documentId: 'doc-article', title: 'Source' };
const term: DocumentConfirmedTerm = {
  source: 'Reader', target: '阅读客户端', id: 'term-1', createdAt: 1, updatedAt: 1,
  provenance: { origin: source, confirmed: { ...source, targetLanguage: 'zh-CN', at: 1 } },
};
const oldTerm: DocumentConfirmedTerm = { source: 'reader', target: '读者', id: 'old', createdAt: 1, updatedAt: 1 };
function lookup(overrides: Partial<TranslateRequest> = {}, terms = [term], documentId = source.documentId) {
  return confirmedSelectionTerm({
    requestId: 'select', pageUrl: 'https://example.org/article', sourceLanguage: 'auto', targetLanguage: 'zh-CN',
    text: 'reader', style: 'academic', contentMode: 'plain', ...overrides,
  }, { confirmedTerms: terms, documentId });
}

describe('document-scoped selection lookup', () => {
  it('only uses a complete, unambiguous selection and its explicitly confirmed language', () => {
    expect(lookup({ text: '  READER  ' })).toEqual({ source: 'Reader', target: '阅读客户端', scope: 'document' });
    expect(lookup({ targetLanguage: 'en' })).toBeUndefined();
    expect(lookup({ targetLanguage: 'zh-TW' })).toBeUndefined();
    expect(lookup({}, [term], 'doc-other')).toBeUndefined();
    expect(lookup({}, [term, { ...term, id: 'different', target: '阅读器' }])).toBeUndefined();
    expect(lookup({ text: 'PDF   Reader' }, [{ ...term, source: 'PDF reader' }])?.target).toBe(term.target);
    expect(lookup({ text: 'TCP' }, [{ ...term, source: 'TCP', target: 'TCP' }])?.target).toBe('TCP');
  });
  it('keeps full translations, revision commands, independent lookups and formulas separate', () => {
    for (const text of ['readers', 'a reader', 'reader.', 'read', 'reader$1$', 'read\ner']) {
      expect(lookup({ text })).toBeUndefined();
    }
    expect(lookup({ pageUrl: 'chrome-extension://pi-quick-lookup/' })).toBeUndefined();
    expect(lookup({ segments: [{id: 'segment', text: 'reader'}] })).toBeUndefined();
    expect(lookup({ contentMode: 'latex' })).toBeUndefined();
    expect(lookup({ revision: {rootRequestId: 'one', kind:'natural', label:'润色', instruction:'Keep a manual change'} })).toBeUndefined();
    expect(lookup({}, [])).toBeUndefined();
  });
  it('keeps legacy mappings usable only in a compatible direction', () => {
    expect(lookup({}, [oldTerm])?.target).toBe('读者');
    expect(lookup({ targetLanguage: 'de' }, [oldTerm])).toBeUndefined();
    expect(lookup({}, [{ ...oldTerm, target:'リーダー' }])).toBeUndefined();
    expect(lookup({ targetLanguage: 'en', text:'读者' }, [{...oldTerm,source:'读者',target:'reader'}])?.target).toBe('reader');
    expect(lookup({}, [{...oldTerm, target:'different value'}])).toBeUndefined();
  });
  it('distinguishes origins without assigning contexts to local entries', () => {
    expect(lookupSourceLabel({ offlineEngine:'document-term' })).toBe('本文术语');
    expect(lookupSourceLabel({ offlineEngine:'lexicon' })).toBe('本地词表');
    expect(lookupSourceLabel({ offlineEngine:'lexicon',lookupLemma:'read' })).toContain('read');
    expect(lookupSourceLabel({})).toBe('当前语境');
  });
});
