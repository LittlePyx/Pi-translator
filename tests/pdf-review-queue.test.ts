import {describe,expect,it} from 'vitest';
import {pdfReviewQueue,pdfReviewPage,pdfReviewConfirmation,pdfReviewConfirmed,pdfReviewNotice,type PdfReviewBlock} from '../core/pdf/review-queue';
const base: PdfReviewBlock={id:'B1',pageNumber:1,included:true,status:'done',translatedText:'正文译文'};
describe('PDF review queue',()=>{
  it('makes every item reachable, sorts by reading impact, and hides confirmations only in pending views',()=>{
    const items:PdfReviewBlock[]=Array.from({length:57},(_,i)=>({...base,id:'B'+i,formulaReviewMessage:'局部待核对'}));
    items[2]!.reviewConfirmation=pdfReviewConfirmation(items[2]!);
    items[50]={...base,id:'failed',status:'error'};
    items[51]={...base,id:'fallback',visualFallbackMessage:'未通过校验'};
    items[52]={...base,id:'draft',formulaReviewMessage:'草稿',formulaReviewDraft:true};
    const queue=pdfReviewQueue(items);
    const all=[0,1,2].flatMap(p=>pdfReviewPage(queue,'all',p).rows.map(row=>row.block.id));
    expect(all.slice(0,3)).toEqual(['failed','fallback','draft']);
    expect(new Set(all).size).toBe(56);
    expect(all.at(-1)).toBe('B56');
    expect(all).not.toContain('B2');
    expect(pdfReviewPage(queue,'confirmed',2)).toMatchObject({page:0,pages:1,rows:[{block:{id:'B2'}}]});
    expect(pdfReviewPage(queue,'original',2).rows.map(row=>row.block.id)).toEqual(['fallback']);
    expect(pdfReviewPage(queue,'formula',0).items).toHaveLength(54);
    expect(pdfReviewPage(queue,'untranslated',2)).toMatchObject({page:0,pages:1,rows:[]});
    expect(items[2]!.formulaReviewMessage).toBe('局部待核对');
  });
  const empty={version:1 as const,sourceTemplate:'',translationTemplate:'译文',formulas:[],issues:[]};
  const math={...empty,sourceTemplate:'{{m1}}',translationTemplate:'译文 {{m1}}',formulas:[{id:'m1',latex:'x',display:false}]};
  it('describes what to inspect even if the image response contains a registry',()=>{
    for(const formulaDocument of [undefined,empty,math]){
      const block={...(formulaDocument?{formulaDocument}:{}),formulaReviewMessage:'模型报告局部内容不确定：名称'};
      for(const context of ['reader','export'] as const){
        expect(pdfReviewNotice(block,context)).toBe('局部内容待核对');
        expect(pdfReviewNotice({...block,kind:'figure'},context)).toContain('标签待核对');
        expect(pdfReviewNotice({...block,kind:'table'},context)).toContain('数据待核对');
        expect(pdfReviewNotice({...block,formulaReviewDraft:true},context)).toContain('待核对译文');
        expect(pdfReviewNotice({...block,formulaReviewMessage:'区域 2：脚注或引文标记未对应：[3]'},context)).toBe('脚注或引文待核对');
        expect(pdfReviewNotice({...block,formulaReviewMessage:'正文译文较短，完整性待核对'},context)).not.toContain('公式待核对');
      }
    }
  });
  it.each(['正文中存在未登记或破损的数学内容，请对照原文','模型未登记本段公式','原文字体未保留：A',
    '脚注或引文标记未对应：[2]；m1: 模型标记为无法确认','未对应原文公式编号：1'])('keeps genuine math checks visible: %s',formulaReviewMessage=>{
    for(const formulaDocument of [empty,math]){
      const block={formulaDocument,formulaReviewMessage};
      expect(pdfReviewNotice(block)).toContain('公式待核对');
      expect(pdfReviewNotice(block,'export')).toBe('公式待核对');
    }
  });
  it('keeps intentional references and excluded blocks out of the queue',()=>{
    expect(pdfReviewQueue([{...base,referencePreserved:true,visualFallbackMessage:'保留'}, {...base,included:false,status:'idle'},base])).toEqual([]);
  });
  it('filters unfinished, failed, formula review and preserved original blocks',()=>{
    const items=[{...base,status:'idle' as const},{...base,status:'error' as const},
      {...base,formulaReviewMessage:'编号缺失'},{...base,visualFallbackMessage:'未翻译'}];
    expect(pdfReviewQueue(items).map(item=>item.kind)).toEqual(['untranslated','failed','formula','original']);
    expect(pdfReviewQueue(items,'formula')).toHaveLength(1);
  });
  it('records user confirmation without removing warnings and invalidates it on changed results',()=>{
    const item={...base,formulaReviewMessage:'公式待核对'};
    const confirmed={...item,reviewConfirmation:pdfReviewConfirmation(item)};
    expect(pdfReviewConfirmed(confirmed)).toBe(true);
    expect(pdfReviewQueue([confirmed])[0]?.block.formulaReviewMessage).toBe('公式待核对');
    expect(pdfReviewConfirmed({...confirmed,translatedText:'另一版译文'})).toBe(false);
    expect(pdfReviewConfirmed({...confirmed,status:'error'})).toBe(false);
  });
  it('invalidates confirmation when the formula changes even if its reference ID stays the same',()=>{
    const item={...base,translatedText:'说明 {{m1}}',formulaReviewMessage:'待核对',formulaDocument:{version:1 as const,
      sourceTemplate:'{{m1}}',translationTemplate:'说明 {{m1}}',formulas:[{id:'m1',latex:'x=y',display:true}],issues:[]}};
    const confirmed={...item,reviewConfirmation:pdfReviewConfirmation(item)};
    expect(pdfReviewConfirmed({...confirmed,translatedText:'说明 \\[x=y\\]'})).toBe(true);
    expect(pdfReviewConfirmed({...confirmed,formulaDocument:{...item.formulaDocument,formulas:[{display:true,latex:'x=y',id:'m1'}]}})).toBe(true);
    expect(pdfReviewConfirmed({...confirmed,formulaDocument:{...item.formulaDocument,formulas:[{id:'m1',latex:'x=z',display:true}]}})).toBe(false);
  });
});
