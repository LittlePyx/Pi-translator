import {describe,expect,it} from 'vitest';
import {pdfFormulaSourcePreviews,printedBodyBounds} from '../core/pdf/formula-source-preview';
import type {PdfDocumentTranslationBlock,PdfDocumentTranslationPageInput} from '../core/pdf/document-translation';
import type {FormulaDocument} from '../core/translation/formula-document';

const id='eq-p2-x80000-y40000';
const region={pageNumber:2,sourceAnchor:{leftRatio:.51,topRatio:.27,widthRatio:.38,heightRatio:.26}};
const block:PdfDocumentTranslationBlock={id:'B1',blockIndex:0,pageNumber:1,text:'A relation',
  sourceRegions:[region],sourceEquations:[{id,number:'4',rowHint:'y=x (4)'}]};
const doc:FormulaDocument={version:1,sourceTemplate:'A relation {{m1}}',translationTemplate:'关系式 {{m1}}',
  formulas:[{id:'m1',display:true,latex:'y=x',sourceEquationId:id,equationNumber:'4',review:'符号不确定'}],issues:[]};
const page:PdfDocumentTranslationPageInput={pageNumber:2,pageWidth:1000,pageHeight:1000,
  items:[{str:'(4)',top:388,left:800,width:19,height:12,hasEOL:true}]};
describe('local source images for uncertain display equations',()=>{
  it('uses the uniquely bound printed label in the owning page and column',()=>{
    const crop=pdfFormulaSourcePreviews(block,doc,[page]).get('m1')!;
    expect(crop.pageNumber).toBe(2);
    expect(crop.sourceAnchor.leftRatio).toBe(.51);
    expect(crop.sourceAnchor.heightRatio).toBeCloseTo(.12);
    expect(crop.printedLabel).toMatchObject({leftRatio:.8,widthRatio:.019,heightRatio:.012});
    expect(pdfFormulaSourcePreviews(block,doc,[]).size).toBe(0);
  });
  it('requires an isolated printed number and a blank gutter before aligning original pixels',()=>{
    const row={number:'1',pageNumber:1,sourceAnchor:{leftRatio:0,topRatio:0,widthRatio:1,heightRatio:1},
      printedLabel:{leftRatio:.85,topRatio:.2,widthRatio:.14,heightRatio:.6}};
    const pixels=new Uint8ClampedArray(100*20*4).fill(255);
    const ink=(x:number)=>{pixels[(100*10+x)*4]=0};
    ink(5);ink(32);
    expect(printedBodyBounds(row,100,20,pixels)).toBeUndefined();
    ink(86);ink(98);
    expect(printedBodyBounds(row,100,20,pixels)).toEqual({start:3,width:32,em:12});
    expect(printedBodyBounds({...row,printedLabel:{...row.printedLabel,heightRatio:.3}},100,20,pixels)).toBeUndefined();
    ink(76);
    expect(printedBodyBounds(row,100,20,pixels)).toBeUndefined();
  });
  it('never guesses a symbol, duplicate claim, ambiguous crop, or stale number',()=>{
    const entry=doc.formulas[0]!;
    const trusted={...entry};
    delete trusted.review;
    for(const modified of [{...entry,display:false},{...entry,equationNumber:'9'},trusted])
      expect(pdfFormulaSourcePreviews(block,{...doc,formulas:[modified]},[page]).size).toBe(0);
    expect(pdfFormulaSourcePreviews(block,{...doc,translationTemplate:'{{m1}} {{m1}}'},[page]).size).toBe(0);
    expect(pdfFormulaSourcePreviews({...block,sourceRegions:[region,region]},doc,[page]).size).toBe(0);
    const crowded={...block,sourceEquations:[...block.sourceEquations!,{id:'eq-p2-x80000-y42000',number:'5',rowHint:'a=b (5)'}]};
    expect(pdfFormulaSourcePreviews(crowded,doc,[page]).size).toBe(0);
  });
});
