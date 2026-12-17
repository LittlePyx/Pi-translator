import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { PdfDocumentTranslationBlock, PdfDocumentTranslationPageInput } from '../core/pdf/document-translation';
import { passageCaptionCandidates, linkedPassageCaptions } from '../core/pdf/passage-linked-captions';
import { pdfPassagePlan } from '../ui/pdf-passage-plan';

const box = { leftRatio: .1, widthRatio: .8, topRatio: .48, heightRatio: .05 };
const caption = { id:'caption', pageNumber:2, blockIndex:0, text:'Figure 5.3: Error curves.', sourceAnchor:box };
const other = { id:'next', pageNumber:3, blockIndex:0, text:'An ordinary paragraph.' };
const focus = { id:'here', pageNumber:4, blockIndex:2, text:'Lower errors (see Figure 5.3).' };
const blocks = [caption, other, focus];
const pages: PdfDocumentTranslationPageInput[] = [
  { pageNumber:2, pageWidth:1000, pageHeight:1000,
    items:[{str:caption.text, top:480, left:100, height:12, width:800}] },
  { pageNumber:4, pageWidth:1000, pageHeight:1000,
    items:[{str:focus.text, top:120, left:100, height:12, width:220}] },
];
const link = { annotationType:2, dest:'figure.caption.31', rect:[230,120,306,132] };
function fixture(annotations: unknown[] = [link], page = 1) {
  const getDestination = vi.fn(async () => [page, {name:'XYZ'}, 100, 200]);
  const pdf = {
    numPages:4, getDestination,
    getPage:async () => ({
      getViewport:() => ({ width:1000, height:1000, convertToViewportPoint:(x:number,y:number)=>[x,y],
        convertToViewportRectangle:(rect:number[])=>rect }),
      getAnnotations:async () => annotations,
    }),
  } as unknown as PDFDocumentProxy;
  return {pdf,getDestination};
}
const candidates = passageCaptionCandidates(blocks, focus);
const resolve = (pdf:PDFDocumentProxy, source = pages) => linkedPassageCaptions(pdf,2,source,4,candidates);

describe('original PDF links for chapter-numbered figures and tables', () => {
  afterEach(() => vi.useRealTimers());
  it('uses the link position, printed number and caption anchor together, never the serial in the link name', async () => {
    const {pdf,getDestination} = fixture();
    const [item] = await resolve(pdf);
    expect(getDestination).toHaveBeenCalledWith('figure.caption.31');
    expect(item?.match.target.label).toBe('图 5.3');
    expect(focus.text.slice(item!.match.start,item!.match.end)).toBe('Figure 5.3');
    expect(item?.previewOnly).toBe(false);
    expect(item?.region.pageNumber).toBe(2);
    expect(item?.region.sourceAnchor.topRatio).toBe(.2);
    expect(item?.region.sourceAnchor.heightRatio).toBeCloseTo(.33);
    expect(caption.sourceAnchor).toEqual(box);
  });

  it('requires a unique in-scope owner and refuses section, range, excluded, preserved and self references', () => {
    const rejected: (PdfDocumentTranslationBlock & { included?:boolean; referencePreserved?:boolean })[][] = [
      [{...caption,included:false},focus],
      [{...caption,referencePreserved:true},focus],
      [caption,{...caption,id:'second'},focus],
      [caption,{...caption,id:'third',kind:'figure',text:'Figure 5.3. Original figure.'},focus],
      [{...caption,kind:'table'},focus],
      [{...caption,text:caption.text+' Table 5.3: Multiple matches.'},focus],
      [caption,other,{...focus,text:'Figures 5.3–5.5 and Section 5.3.'}],
      [other,{...focus,text:caption.text+' See Figure 5.3.'}],
    ];
    for (const list of rejected) expect(passageCaptionCandidates(list,list.at(-1)!)).toEqual([]);
    const ref = {...focus,text:'表 5.3 汇总了误差。'};
    expect(passageCaptionCandidates([{...caption,text:'Table 5.3: Errors.'},ref],ref)[0]?.match.target.label).toBe('表 5.3');
  });

  it('rejects off-row, ambiguous, external and non-caption links before any destination lookup', async () => {
    for (const annotations of [
      [], [{...link,rect:[230,150,306,162]}], [{...link,url:'https://example.org'}],
      [{...link,dest:'equation.5.3'}], [{...link,dest:'table.caption.31'}],
      [link,{...link,dest:'figure.caption.32'}],
    ]) {
      const {pdf,getDestination} = fixture(annotations);
      expect(await resolve(pdf)).toEqual([]);
      expect(getDestination).not.toHaveBeenCalled();
    }
  });

  it('requires the same target page and one exact printed caption on that page', async () => {
    expect(await resolve(fixture([link],2).pdf)).toEqual([]);
    const a=pages[0]!, b=pages[1]!, glyph=a.items[0]!;
    for(const items of [[],[glyph,glyph],[{...glyph,str:'Figure 5.1: Other.',top:321},glyph],
      [{...glyph, str:'Figure 5.30: Later.'}],[{...glyph,top:150}]]) {
      expect(await resolve(fixture().pdf,[{...a,items},b])).toEqual([]);
    }
    const split = [{...glyph,str:'Figure',width:40},{...glyph,str:'5.3: Error curves.',left:144,width:756}];
    expect(await resolve(fixture().pdf,[{...a,items:split},b])).toHaveLength(1);
    expect(await resolve(fixture().pdf,[{...a,items:split.map((it,i)=>i?{...it,top:521}:it)},b])).toEqual([]);
  });

  it('can view a mixed adjacent block without passing its unrelated text, translation or terminology to the model', async () => {
    const mixed={...caption,text:'Another experiment. '+caption.text,translatedText:'不相关的译文'};
    const locate=vi.fn();
    const plan=await pdfPassagePlan([mixed,focus],focus,{
      key:'local',language:'zh-CN',pdf:fixture().pdf,pages,linkType:2,rotation:()=>0,locate,
      readTerms:async()=>[{source:'experiment',target:'实验'}],
    }).prepare();
    expect(plan.choices).toMatchObject([{id:'caption',previewOnly:true,adjacent:false}]);
    expect(plan.choices[0]?.text).not.toContain('experiment');
    plan.locate('caption',0,{kind:'passage',onCancel(){},resume(){}});
    expect(locate).toHaveBeenCalledWith(mixed,expect.objectContaining({pageNumber:2}),expect.anything());
    for(const build of [plan.resolve,await plan.refresh()]){
      const input=build(['caption']);
      expect(input.sources).toHaveLength(1);
      expect(input.terms).toEqual([]);
      expect(JSON.stringify(input)).not.toMatch(/experiment|不相关|caption|31|leftRatio/);
    }
  });

  it('keeps ordinary text explanation usable if internal links fail or never resolve',async()=>{
    vi.useFakeTimers();
    const {pdf}=fixture();
    const plan = () => pdfPassagePlan(blocks,focus,{key:'local', language:'zh-CN',pdf,pages,linkType:2,
      rotation:()=>0,readTerms:async()=>[],locate:vi.fn()}).prepare();
    const fail = vi.spyOn(pdf,'getPage').mockRejectedValueOnce(new Error('missing page'));
    expect((await plan()).choices.map(c=>c.id)).toEqual(['next']);
    fail.mockImplementationOnce(()=>new Promise(()=>{}));
    const pending=plan();
    await vi.advanceTimersByTimeAsync(1501);
    expect((await pending).choices.map(c=>c.id)).toEqual(['next']);
    expect(vi.getTimerCount()).toBe(0);
  });
});
