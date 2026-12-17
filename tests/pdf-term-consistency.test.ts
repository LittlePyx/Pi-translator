import {describe,it,expect} from 'vitest';
import {checkPdfTermConsistency,containsPdfTerm,pdfProseMatcher,previewPdfTermCorrection} from '../core/pdf/term-consistency';
import {correctionTermSuggestions} from '../core/translation/correction-term-suggestions';
import {parseFormulaDocument} from '../core/translation/formula-document';
const term={source:'kernel',target:'核函数'};
describe('local PDF terminology review',()=>{
  it.each(['$x$', '\\(x\\)', '\\cite{paper}', '{{m1}}'])('keeps a %s gap out of phrase and correction suggestions', gap => {
    const phrase = {source:'neural network', target:'神经网络'};
    const split = 'A neural '+gap+' network improves the forecast.';
    const block = {id:'p',text:split,translatedText:'神经网络增强了预测。',pageNumber:1,included:true,status:'done'};
    const changed = '神经网增强了预测。';
    expect(pdfProseMatcher([block])(phrase.source)).toBe(false);
    expect(checkPdfTermConsistency([{...block,translatedText:changed}],[phrase])).toEqual([]);
    expect(correctionTermSuggestions(split,block.translatedText,changed,[phrase])).toEqual([]);
    const intact = 'A neural network improves the forecast '+gap+' without supervision.';
    expect(pdfProseMatcher([{...block,text:intact}])(phrase.source)).toBe(true);
    const matches = checkPdfTermConsistency([{...block,text:intact,translatedText:changed}],[phrase]);
    expect(matches).toHaveLength(1);
    expect(matches[0]?.context).toContain('neural network');
    expect(matches[0]?.context).not.toMatch(/\0/u);
    expect(correctionTermSuggestions(intact,block.translatedText,changed,[phrase]))
      .toEqual([{...phrase,target:'神经网',previousTarget:'神经网络'}]);
  });
  it('does not mark an English target as satisfied across a locked formula',()=>{
    const phrase={source:'神经网络',target:'neural network'};
    const block={id:'p',pageNumber:1,included:true,status:'done',text:'神经网络增强了预测。',
      translatedText:'A neural $x$ network improves the forecast.'};
    expect(checkPdfTermConsistency([block],[phrase])).toHaveLength(1);
    expect(checkPdfTermConsistency([{...block,translatedText:'A neural network improves the forecast.'}],[phrase])).toHaveLength(0);
  });
  it('shows the occurrence that matched, even after a pronoun or a longer word',()=>{
    const block={id:'p',pageNumber:1,included:true,status:'done',translatedText:'待检查。',
      text:'It lets us train many kernels. '+'Several models are trained. '.repeat(38)+'A US lab trains one kernel.'};
    const matches=checkPdfTermConsistency([block],[term,{source:'US',target:'美国'},{source:'us',target:'我们'}]);
    expect(matches).toHaveLength(3);
    for(const source of ['kernel','US'])expect(matches.find(item=>item.source===source)?.context).toContain('US lab trains one kernel');
    expect(matches.find(item=>item.source==='us')?.context).toContain('lets us train');
  });
  it('matches complete source terms, respects confirmed wording and labels manual edits as protected',()=>{
    expect(containsPdfTerm('The kernels and unkernelled object','kernel')).toBe(false);expect(containsPdfTerm('A KERNEL maps data','kernel')).toBe(true);
    const block={id:'P1B1',pageNumber:1,text:'The kernel maps data.',translatedText:'内核映射数据。',included:true,status:'done'};
    expect(checkPdfTermConsistency([block,{...block,id:'manual',manualCorrection:true},{...block,id:'ok',translatedText:'核函数映射数据。'},{...block,id:'ref',referencePreserved:true},{...block,id:'draft',formulaReviewDraft:true},{...block,id:'missing',status:'idle'}],[term])).toMatchObject([{blockId:'P1B1',protected:false},{blockId:'manual',protected:true}]);
  });
  it('does not accept a fixed term found only inside a formula as translated prose',()=>{
    const formulaDocument=parseFormulaDocument({recognizedText:'{{m1}}',translation:'计算 {{m1}}',formulas:[{id:'m1',latex:'\\text{核函数}',display:false}]});
    expect(checkPdfTermConsistency([{id:'a',pageNumber:1,text:'The kernel',translatedText:formulaDocument.translationTemplate,formulaDocument,included:true,status:'done'}],[term])).toHaveLength(1);
  });
  it('previews a targeted prose change while preserving formula identities, numbers and font commands',()=>{
    const formulaDocument=parseFormulaDocument({recognizedText:'{{m1}}',translation:'内核与 {{m1}} 中的内核',formulas:[{id:'m1',latex:'\\mathcal{K}+\\text{内核}',display:true,equationNumber:'3'}]});
    const corrected=previewPdfTermCorrection({translatedText:formulaDocument.translationTemplate,formulaDocument},'内核','核函数');
    expect(corrected.formulaDocument?.formulas).toEqual(formulaDocument.formulas);expect(corrected.formulaDocument?.translationTemplate).toBe('核函数与 {{m1}} 中的核函数');
    expect(()=>previewPdfTermCorrection(corrected,'核函数','$x$')).toThrow();expect(()=>previewPdfTermCorrection(corrected,'\\mathcal{K}','K')).toThrow('未在本段');
  });
});
