import { describe, expect, it } from 'vitest';
import { pdfCanExplainParagraph, pdfPassageChoices, pdfPassageRegion, pdfPassageTerms } from '../core/pdf/passage-context';
import { pdfPassagePlan } from '../ui/pdf-passage-plan';
import type { PdfDocumentTranslationBlock } from '../core/pdf/document-translation';

const equation = { id: 'eq-p5-x44582-y23404', number: '10', rowHint: 'f(z)' };
const sourceAnchor = { leftRatio: .08, topRatio: .19, widthRatio: .4, heightRatio: .32 };
const equations = {
  id: 'eq', blockIndex: 2, text: 'We define f(z) in the following equation.', kind: 'formula', pageNumber: 4,
  sourceEquations: [equation, { id: 'eq-p5-x44582-y42000', number: '11', rowHint: 'g(z)' }],
  sourceRegions: [
    { pageNumber: 4, sourceAnchor },
    { pageNumber: 5, sourceAnchor: { ...sourceAnchor, leftRatio: .52 } },
    { pageNumber: 5, sourceAnchor },
  ],
} satisfies PdfDocumentTranslationBlock;
const figure = { id: 'fig', blockIndex: 0, kind: 'figure' as const, pageNumber: 7, text: 'Figure 3. Density plots' };
const table = { ...figure, id: 'tbl', kind: 'table' as const, pageNumber: 4, text: 'Table 1. Results' };
const focus = { id: 'here', blockIndex: 1, pageNumber: 7, text: 'Figure 3(b) uses equation (10). Eq. (11) and Table 1 support Fig. 3.' };
const after = { ...focus, id: 'next', text: 'Results continued.' };

describe('paper context for a single explanation', () => {
  it('offers read-only explanation for body text sharing a locked equation, without exposing a bare equation or a caption', () => {
    const mixed = { ...equations, included:true, text:'F(x) = x + g(x). The residual block is shown in Figure 6.2.' };
    expect(pdfCanExplainParagraph(mixed)).toBe(true);
    expect(pdfCanExplainParagraph({ ...mixed, text:'残差连接的结构见图 6.2，F(x) = x + g(x)。' })).toBe(true);
    for (const text of ['', 'F(x) = x + g(x) (6.2)', 'arg max log f(x)', 'F(x) = ReLU(W x) + x',
      '\\[\\text{layers in the residual network} = n + 2\\]']) {
      expect(pdfCanExplainParagraph({ ...mixed,text })).toBe(false);
    }
    expect(pdfCanExplainParagraph({...mixed,included:false})).toBe(false);
    expect(pdfCanExplainParagraph({...mixed,referencePreserved:true})).toBe(false);
    for (const kind of ['code','table','figure'] as const) expect(pdfCanExplainParagraph({...mixed,kind})).toBe(false);
  });
  it('keeps review drafts out of both the focus and supporting materials, and notices a change in review state', async () => {
    const body = { ...focus, translatedText:'未确认的内容', formulaReviewDraft:true };
    const raw = { ...equations, translatedText:'译文待核对', formulaReviewMessage:'正文不完整' };
    const retained = { ...after, translatedText:'已保留原式', visualFallbackMessage:'尚未识别' };
    const blocks = [raw,body,retained];
    const before = structuredClone(blocks);
    const plan = pdfPassagePlan(blocks,body,{
      key:'local',language:'zh-CN',pdf:undefined,rotation:()=>0,readTerms:async()=>[],locate:()=>{},
    });
    const {sources} = (await plan.prepare()).resolve([raw.id,retained.id]);
    expect(sources.map(s => s.originalText)).toEqual([body.text,raw.text,retained.text]);
    expect(sources.every(s => !s.translatedText)).toBe(true);
    expect(blocks).toEqual(before);
    expect(plan.current()).toBe(true);
    body.formulaReviewDraft = false;
    expect(plan.current()).toBe(false);
  });

  it('groups equations and repeated subfigures by source block, retaining the original two neighbour defaults', () => {
    const blocks = [equations, table, figure, focus, after];
    const snapshot = structuredClone(blocks);
    const choices = pdfPassageChoices(blocks, focus);
    expect(choices.map(c => [c.block.id, c.adjacent, c.matches.map(m => m.target.label)])).toEqual([
      ['fig', 'before', ['图 3', '图 3']], ['eq', undefined, ['式 10', '式 11']],
      ['tbl', undefined, ['表 1']], ['next', 'after', []],
    ]);
    expect(blocks).toEqual(snapshot);
  });
  it('does not follow translated references, headings, unknown numbers, self-references, ranges or nested references', () => {
    const body = { ...focus, text: 'Section 1. Eq. (88), Eqs. (10)–(11). See Table 1.', translatedText: '图 3' };
    const heading = { ...after, text: '1. Results', id: 'sec', headingLevel: 1 };
    const blocks = [heading, equations, figure, { ...table, text: 'Table 1. Compare Fig. 3.' }, after, body];
    expect(pdfPassageChoices(blocks, body).map(c => c.block.id)).toEqual(['tbl', 'next']);
    expect(pdfPassageChoices([body, after, figure], figure).map(c => c.block.id)).toEqual(['next']);
    expect(pdfPassageChoices(blocks, { ...body })).toEqual([]);
  });
  it('skips ambiguous and excluded targets, empty blocks and preserved bibliography entries even next to the focus', () => {
    const blocks = [equations, { ...equations, id: 'collision' }, { ...table, included: false },
      { ...figure, referencePreserved: true }, focus, { ...after, text: '   ' }];
    expect(pdfPassageChoices(blocks, focus)).toEqual([]);
    expect(pdfPassageChoices([after, focus, { ...after }], focus)).toEqual([]);
  });
  it('keeps the exact printed row on its own page and column without changing the original crop', () => {
    const target = { blockId: 'eq', label: '式 10', pageNumber: 4, equationId: equation.id };
    const crop = pdfPassageRegion(equations, target)!;
    expect(crop.pageNumber).toBe(5);
    expect(crop.sourceAnchor.leftRatio).toBe(.08);
    expect(crop.sourceAnchor.topRatio).toBe(.19);
    expect(crop.sourceAnchor.topRatio + crop.sourceAnchor.heightRatio).toBeCloseTo(.29404);
    expect(sourceAnchor.heightRatio).toBe(.32);
    expect(pdfPassageRegion(equations, { ...target, blockId: 'different' })).toBeUndefined();
    expect(pdfPassageRegion(equations, { ...target, equationId: 'eq-p5-x44582-y10000' })).toBeUndefined();
    expect(pdfPassageRegion({ ...equations, sourceRegions: [...equations.sourceRegions, { pageNumber: 5, sourceAnchor }] }, target)).toBeUndefined();
    expect(pdfPassageRegion({ ...table, sourceAnchor }, { blockId: 'tbl', label: '表 1', pageNumber: 4 })).toEqual({pageNumber:4,sourceAnchor});
  });
  it('emphasizes the requested local label only when its glyph and exact PDF coordinates agree', () => {
    const target = { blockId:'eq', label:'式 10', pageNumber:4, equationId:equation.id };
    const glyph = {str:'(10)',left:445.82,top:224.04,width:22,height:10};
    const page = {pageNumber:5,pageWidth:1000,pageHeight:1000,items:[glyph]};
    const crop = pdfPassageRegion(equations, target, [page])!;
    expect(crop.emphasis!.topRatio).toBeCloseTo(.22204);
    expect(crop.emphasis!.heightRatio).toBeCloseTo(.017);
    expect(crop.sourceAnchor.heightRatio).toBeGreaterThan(crop.emphasis!.heightRatio);
    for (const items of [[glyph,glyph],[{...glyph,str:'(11)'}],[{...glyph,left:446}],[{...glyph,top:250}]]) {
      expect(pdfPassageRegion(equations,target,[{...page,items}])!.emphasis).toBeUndefined();
    }
  });
  it('resolves each equation in a shared block without duplicating its text or sending coordinates', async () => {
    const blocks = [structuredClone(equations), after, focus];
    const locations: number[] = [];
    const pending = pdfPassagePlan(blocks,focus,{
      key:'local', language:'zh-CN', pdf:undefined, rotation:()=>0, readTerms:async()=>[],
      locate:(_block,region)=>locations.push(region!.sourceAnchor.topRatio),
    });
    const plan = await pending.prepare();
    const selected = plan.resolve(['eq']);
    expect(selected.sources).toHaveLength(2);
    expect(selected.sources[1]!.originalText).toBe(equations.text);
    expect(JSON.stringify(selected)).not.toMatch(/sourceRegions|eq-p5-|rowHint|leftRatio/);
    const entry = plan.choices.find(c=>c.id==='eq')!;
    expect(entry.references.map(r=>r.label)).toEqual(['式（10） · 第 5 页','式（11） · 第 5 页']);
    for (const index of [0,1]) plan.locate('eq',index,{kind:'passage',onCancel:()=>{},resume:()=>{}});
    expect(locations[0]).toBeLessThan(locations[1]!);
    expect(pending.current()).toBe(true);
    blocks[0]!.text = 'changed';
    expect(pending.current()).toBe(false);
  });
  it('rebuilds just the selected terms, with priority, case distinctions, and formula and paragraph boundaries intact', () => {
    const sources = [{ originalText: 'Policy determines the $loss$ function. AI studies normalizing', label: 'a' },
      { originalText: 'flow density plots', label: 'b' }];
    const ordered = [
      { source: 'policy', target: '策略' }, { source: 'Policy', target: '政策' }, { source: 'unrelated', target: '其他' },
      { source: 'AI', target: '人工智能' }, { source: 'ai', target: '错误' }, { source: 'loss', target: '损失' },
      { source: 'the function', target: '函数' }, { source: 'normalizing flow', target: '归一化流' },
      { source: 'density', target: '密度' },
    ];
    expect(pdfPassageTerms(sources, ordered)).toEqual([ordered[0], ordered[3], ordered[8]]);
    expect(pdfPassageTerms(sources.slice(0, 1), ordered)).toEqual([ordered[0], ordered[3]]);
  });
  it('caps only the terms shown to the reader and strips metadata', () => {
    const terms = Array.from({ length: 24 }, (_, i) => ({ source: 't' + i, target: '词', note: 'private' }));
    const result = pdfPassageTerms([{ originalText: terms.map(t => t.source).join(' '), label: '' }], terms);
    expect(result).toHaveLength(20);
    expect(result[19]).toEqual({ source: 't19', target: '词' });
  });
});
