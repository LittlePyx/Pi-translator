import {describe,it,expect} from 'vitest';
import {pdfProseUnits,pdfProseBindingIssues,pdfFormulaProseIssues,pdfCitationIssues} from '../core/pdf/prose-bindings';
describe('academic prose bindings',()=>{
  it('keeps sentence-initial formula references intact on both sides of a translation',()=>{
    const sourceTemplate='We observe the function at ({{m1}}).\n{{m2}} consists of {{m3}} observations.';
    const translationTemplate='我们在（{{m1}}）处观测函数。{{m2}} 由 {{m3}} 次观测组成。';
    for(const template of [sourceTemplate,translationTemplate]){
      const units=pdfProseUnits(template);
      expect(units).toHaveLength(2);
      expect(units[1]!.text.startsWith('{{m2}}')).toBe(true);
      expect(units.map(unit=>unit.text+unit.after).join('')).toBe(template);
    }
    const doc={version:1 as const,sourceTemplate,translationTemplate,formulas:[],issues:[]};
    expect(pdfFormulaProseIssues(doc,'zh-CN')).toEqual([]);
    expect(pdfFormulaProseIssues({...doc,translationTemplate:'我们在（{{m1}}）处观测函数 {{m2}}。共有 {{m3}} 次观测。'},'zh-CN'))
      .toContain('公式跨越了原文句子或语义单元');
  });
  it('distinguishes a new formula-led sentence from academic abbreviations',()=>{
    const source='See Eq. {{m1}} and Fig. {{m2}}, i.e. {{m3}}. {{m10}} defines a distribution.';
    expect(pdfProseUnits(source).map(unit=>unit.text)).toEqual([
      'See Eq. {{m1}} and Fig. {{m2}}, i.e. {{m3}}.', '{{m10}} defines a distribution.']);
    expect(pdfProseUnits('Minimize {{m1}} s.t. {{m2}}, where {{m3}} is fixed.')).toHaveLength(1);
    expect(pdfProseUnits('训练 预测 {{m1}} {{m2}} ... {{m3}} {{m4}} ...')).toHaveLength(1);
  });
  it('counts complete citation tokens despite separator spacing and typography',()=>{
    expect(pdfCitationIssues('See [1, 2] and [3–5].','见 [ 1，2 ] 和 [3 - 5]。')).toEqual([]);
    expect(pdfCitationIssues('See [1, 2] twice [1,2].','见 [1,2]。')).toEqual(['脚注或引文标记未对应：[1, 2]']);
    expect(pdfCitationIssues('See [1,2].','见 [1,2] 和 [1, 2]。')).toHaveLength(1);
    for(const target of ['[2,1]','[1–2]','[1 2]','[12]','[1,3]',''])expect(pdfCitationIssues('[1, 2]',target)).toHaveLength(1);
    expect(pdfCitationIssues('See ¹ and ¹².','见 ¹ 和 ¹²。')).toEqual([]);
    expect(pdfCitationIssues('See ¹.','见 ¹²。')).toEqual(['脚注或引文标记未对应：¹']);
    expect(pdfCitationIssues('\\cite{a, b}','\\cite{a,b}')).toHaveLength(1);
  });
  it('keeps soft wraps, conditions, sentence endings and source paragraph breaks intact',()=>{
    const source='If {{m1}} counters\n{{m2}}, then {{m3}} counters {{m4}}.\nHence an equilibrium point exists. This need not hold in general².';
    const units=pdfProseUnits(source);expect(units).toHaveLength(3);expect(units[0]!.text).toContain('counters\n{{m2}}');expect(units.map(unit=>unit.text+unit.after).join('')).toBe(source);
  });
  it('detects variables crossing condition/conclusion boundaries and reversed relations',()=>{
    const source='If {{m1}} counters {{m2}}, then {{m3}} counters {{m4}}.';
    expect(pdfProseBindingIssues(source,'若 {{m1}} 反制 {{m2}}，则 {{m3}} 反制 {{m4}}。','zh-CN')).toEqual([]);
    expect(pdfProseBindingIssues(source,'若 {{m3}} 反制 {{m4}}，则 {{m1}} 反制 {{m2}}。','zh-CN')).toContain('条件与结论中的公式指代不对应');
    expect(pdfProseBindingIssues(source,'若 {{m1}} 反制 {{m2}}，则 {{m4}} 反制 {{m3}}。','zh-CN')).toContain('变量关系的主语与对象可能颠倒');
    expect(pdfProseBindingIssues('{{m1}} counters {{m2}}.','{{m2}} 被 {{m1}} 反制。','zh-CN')).toEqual([]);
  });
  it('allows an English trailing condition to move before its conclusion in Chinese',()=>{
    const source='One {{m1}}-tuple counters another if the strategies of {{m2}} players in the countered {{m3}}-tuple are fixed.';
    expect(pdfProseBindingIssues(source,'如果被反制的 {{m3}} 元组中 {{m2}} 位参与者的策略已固定，则该 {{m1}} 元组反制另一个。','zh-CN')).toEqual([]);
  });
  it('detects participant quantities attached to strategies or tuples instead of people',()=>{
    const source='Against the {{m1}} strategies of the other players in the {{m2}}-tuple.';
    expect(pdfProseBindingIssues(source,'针对该 {{m2}} 元组中其他 {{m1}} 位参与者的策略。','zh-CN')).toEqual([]);
    expect(pdfProseBindingIssues(source,'针对 {{m1}} 个策略和 {{m2}} 元组。','zh-CN')).toContain('参与者数量与策略或元组的指代可能错位');
  });
  it('detects missing final qualifications, inference markers and footnotes',()=>{
    expect(pdfProseBindingIssues('This need not hold in general.','一般情况下总是成立。','zh-CN')).toContain('原文的否定或例外条件可能遗漏');
    expect(pdfProseBindingIssues('Hence an equilibrium point exists.','存在均衡点。','zh-CN')).toContain('结论句的推导关系可能遗漏');
    expect(pdfCitationIssues('The theorem¹ and main theorem² follow from [3].','定理¹与主要定理源自[3]。')).toEqual(['脚注或引文标记未对应：²']);
  });
  it('checks sentence ownership and citations even when registry counts are valid',()=>{
    const document={version:1 as const,sourceTemplate:'The first domain {{m1}} is fixed. The second domain {{m2}} is independent¹.',translationTemplate:'第一定义域 {{m2}} 固定。第二定义域 {{m1}} 独立。',formulas:[{id:'m1',latex:'P',display:false},{id:'m2',latex:'Q',display:false}],issues:[]};
    expect(pdfFormulaProseIssues(document,'zh-CN')).toContain('脚注或引文标记未对应：¹');
  });
});
