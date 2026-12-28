import { describe, expect, it } from 'vitest';
import {
  buildPdfStructuredKnowledgePack,
  extractStructuredFormulas,
  formatPdfStructuredKnowledgePackFileName,
  matchImportedKnowledgeBlocks,
  parsePdfStructuredKnowledgePack,
} from '../entrypoints/pdf/pdf-structured-export';

describe('pdf-structured-export', () => {
  it('builds a clean Agent-Ready knowledge pack with formulas and deduplicated terms', () => {
    const pack = buildPdfStructuredKnowledgePack({
      title: 'Attention Is All You Need.pdf',
      pageCount: 15,
      targetLanguage: 'zh-CN',
      exportedAt: '2026-12-28T06:00:00.000Z',
      terms: [
        { source: 'Multi-Head Attention', target: '多头注意力' },
        { source: 'multi-head attention', target: '重复项应去重' },
        { source: '  ', target: 'ignored' },
      ],
      blocks: [
        {
          id: 'p1-b1',
          pageNumber: 1,
          included: true,
          status: 'done',
          paperRole: 'title',
          text: 'Attention Is All You Need',
          translatedText: '注意力就是你所需要的全部',
          manualCorrection: true,
        },
        {
          id: 'p3-b4',
          pageNumber: 3,
          included: true,
          status: 'done',
          kind: 'paragraph',
          text: 'We compute scaled dot-product attention as $\\mathrm{Attention}(Q,K,V)$.',
          translatedText: '我们计算缩放点积注意力为 $\\mathrm{Attention}(Q,K,V)$，并采用 $$\\mathrm{softmax}\\left(\\frac{QK^T}{\\sqrt{d_k}}\\right)V$$。',
        },
        {
          id: 'p4-b1',
          pageNumber: 4,
          included: true,
          status: 'idle',
          text: 'Pending paragraph',
          translatedText: '',
        },
        {
          id: 'p14-b9',
          pageNumber: 14,
          included: false,
          status: 'done',
          text: 'Excluded appendix',
          translatedText: '已跳过的附录',
        },
      ],
    });

    expect(pack.schema).toBe('pi-translator/pdf-knowledge-pack/v1');
    expect(pack.version).toBe(1);
    expect(pack.document).toEqual({
      title: 'Attention Is All You Need.pdf',
      pageCount: 15,
      targetLanguage: 'zh-CN',
      exportedBlockCount: 2,
      totalBlockCount: 3,
    });
    expect(pack.terms).toEqual([
      { source: 'Multi-Head Attention', target: '多头注意力' },
    ]);
    expect(pack.blocks).toHaveLength(2);
    expect(pack.blocks[0]).toMatchObject({
      id: 'p1-b1',
      role: 'title',
      manualCorrection: true,
      formulas: [],
    });
    expect(pack.blocks[1]?.formulas).toEqual([
      '$\\mathrm{Attention}(Q,K,V)$',
      '$$\\mathrm{softmax}\\left(\\frac{QK^T}{\\sqrt{d_k}}\\right)V$$',
    ]);
  });

  it('extracts locked formulas from FormulaDocument without duplicates', () => {
    const formulas = extractStructuredFormulas({
      id: 'b1',
      pageNumber: 2,
      text: 'Let $x_i \\in \\mathbb{R}^d$',
      translatedText: '设 $x_i \\in \\mathbb{R}^d$',
      formulaDocument: {
        formulas: [
          { id: 'm1', latex: 'x_i \\in \\mathbb{R}^d', display: false },
          { id: 'm2', latex: '\\nabla \\mathcal{L}(\\theta) = 0', display: true },
        ],
      },
    });
    expect(formulas).toEqual([
      '$x_i \\in \\mathbb{R}^d$',
      '$$\\nabla \\mathcal{L}(\\theta) = 0$$',
    ]);
  });

  it('sanitizes filenames cleanly', () => {
    expect(formatPdfStructuredKnowledgePackFileName('Paper: A/B*Test?.pdf')).toBe(
      'Paper_ A_B_Test_-knowledge-pack.json',
    );
  });

  it('parses valid knowledge packs and restores translations by paragraph fingerprint', () => {
    const pack = buildPdfStructuredKnowledgePack({
      title: 'Transformer.pdf',
      pageCount: 5,
      targetLanguage: 'zh-CN',
      blocks: [
        {
          id: 'old-1',
          pageNumber: 1,
          status: 'done',
          text: 'Attention Is  All You Need',
          translatedText: '注意力就是你所需要的全部',
          manualCorrection: true,
        },
      ],
      terms: [{ source: 'Transformer', target: 'Transformer' }],
    });
    const parsed = parsePdfStructuredKnowledgePack(JSON.stringify(pack));
    expect(parsed).toBeDefined();
    expect(parsed?.blocks).toHaveLength(1);
    expect(parsePdfStructuredKnowledgePack('{"schema":"other"}')).toBeUndefined();
    expect(parsePdfStructuredKnowledgePack('not-json')).toBeUndefined();

    const { matched, unmatchedCount } = matchImportedKnowledgeBlocks(
      [
        { id: 'new-99', pageNumber: 1, text: 'attention is all you need', included: true },
        { id: 'new-100', pageNumber: 2, text: 'other paragraph', included: true },
      ],
      parsed!,
    );
    expect(unmatchedCount).toBe(0);
    expect(matched).toEqual([
      {
        blockIndex: 0,
        translatedText: '注意力就是你所需要的全部',
        manualCorrection: true,
      },
    ]);
  });
});
