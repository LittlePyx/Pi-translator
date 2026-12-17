import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { lookupReadingText, type LookupInput } from '../core/dictionary/reading-lookup';
import { lookupOfflineWord } from '../core/dictionary/offline-lexicon';
import { READING_WORDS } from '../core/dictionary/reading-words';
import { READING_PHRASES } from '../core/dictionary/reading-phrases';
import { translationResearchField } from '../core/settings/purpose-preferences';
import { lookupSourceLabel } from '../ui/translation-timing';
import type { ReadingHints } from '../core/dictionary/reading-context';
import { protectLatex, restoreLatex } from '../core/latex/protector';
import { pdfProseMatcher } from '../core/pdf/term-consistency';

const selection = (text:string, hints:ReadingHints = {}, overrides:Partial<LookupInput>={}) =>
  lookupReadingText({text,sourceLanguage:'auto',targetLanguage:'zh-CN',contentMode:'plain',...overrides}, hints);

describe('offline reading quality', () => {
  // Frozen source vocabularies, not user documents or passages. No live sites,
  // installed browser language packs or model calls are needed in CI.
  const samples: Array<{id:string; baseline:number; words:string;sha256:string}> = JSON.parse(
    readFileSync(new URL('./fixtures/lookup/reading.json', import.meta.url), 'utf8'));
  const minimum = new Map([['cnp',166],['flows',233],['git',136],['vpinns',102],['math',85],['tex',30]]);
  it.each(samples)('retains the coverage improvement for $id', ({id,words,baseline,sha256}) => {
    const tokens=words.split(' ');
    expect(sha256).toMatch(/^[a-f0-9]{64}$/u);
    expect([...new Set(tokens)].sort()).toEqual(tokens);
    expect(tokens.every(token=>/^[a-z]{4,}$/u.test(token))).toBe(true);
    const found=tokens.filter(token=>lookupOfflineWord(token,'zh-CN'));
    expect(found.length).toBeGreaterThan(baseline);
    expect(found.length).toBeGreaterThanOrEqual(minimum.get(id)!);
    console.info(id, baseline, '→', found.length, '/', tokens.length, 'word types');
  });

  it('leaves the equation, label and cross-reference in the Overleaf example to the TeX pipeline', () => {
    const math=[
      '\\begin{equation}',
      '\\Delta T = T_{\\mathrm{sun}} - T_{\\mathrm{shade}}',
      '\\label{eq:cooling}',
      '\\end{equation}',
    ].join('\n');
    const ref='\\eqref{eq:cooling}';
    const passage=math+'\nA positive value in Equation~'+ref+' indicates a cooler shaded surface.';
    const protectedText=protectLatex(passage);
    expect(protectedText.fragments.map(item=>item.raw)).toEqual([math,ref]);
    for(const input of [math,ref,passage,protectedText.protectedText,'$T_{\\mathrm{shade}}$']){
      expect(selection(input,{researchField:'物理学'})).toBeUndefined();
    }
    const match=pdfProseMatcher([{included:true,text:passage}]);
    expect(match('positive value')).toBe(true);
    for(const hidden of ['shade','sun','cooling','Delta','eqref']) expect(match(hidden),hidden).toBe(false);
    const [formula,citation]=protectedText.fragments;
    const translated=restoreLatex(formula!.token+'\n式'+citation!.token+'中的正值表明阴影处的表面温度较低。',protectedText);
    expect(translated.text).toEqual(math+'\n式'+ref+'中的正值表明阴影处的表面温度较低。');
    expect(()=>restoreLatex(formula!.token,protectedText)).toThrow();
  });

  it('keeps all additions unique, reachable in the actual selector, and free of empty senses', () => {
    const forms = new Set<string>();
    const existing = readFileSync(new URL('../core/dictionary/offline-lexicon.ts', import.meta.url), 'utf8');
    const original = new Set([...existing.matchAll(/^([a-z-]+)\|/gimu)].map(match => match[1]!.toLowerCase()));
    expect(original.size).toBeGreaterThan(2000);
    for (const line of READING_WORDS.trim().split('\n')) {
      const [word, , senses] = line.split('|');
      expect(original.has(word!), word).toBe(false);
      expect(line).toMatch(/^[a-z]+(?:-[a-z]+)*\|(?:\/[^|]+\/)?\|[a-z]+\.:.+$/u);
      expect(forms.has(word!)).toBe(false);
      forms.add(word!);
      const hit = selection(word!);
      expect(hit?.lemma,word).toBe(word);
      expect(hit?.lexicalLookup.senses.map(s=>s.meaning),word).toEqual(senses!.split(';').map(s=>s.split(':')[1]));
    }
    let count=0;
    for(const line of READING_PHRASES.trim().split('\n')){
      const [key,meaning]=line.split('|');
      const base=key!.replace(/\(e?s\)$/u,'');
      for (const form of new Set([base,key!.replace(/[()]/gu,'')])) {
        expect(forms.has(form),form).toBe(false);
        forms.add(form);
        expect(selection(form)?.primaryMeaning,form).toBe(meaning);
        expect(selection(form)?.basis,form).toBe('phrase');
        count++;
      }
    }
    expect(count).toBeGreaterThan(800);
  });

  it.each([
    ['hardly','几乎不'],['barely','几乎不'],['scarcely','几乎不'],['rarely','很少'],
    ['lately','最近'],['shortly','不久'],['fully','完全地'],['readily','很容易地'],
    ['closely','密切地'],['effectively','有效地'],['approximately','大约'],
    ['computationally','在计算上'],['statistically','在统计上'],['numerically','从数值上'],
  ])('reads %s as its own adverb rather than borrowing the adjective', (word, gloss) => {
    const meaning=selection(word!);
    expect(meaning?.lemma).toBe(word);
    expect(meaning?.primaryMeaning).toContain(gloss);
    expect(meaning?.lexicalLookup.partOfSpeech).toBe('adv.');
  });

  it('retains the original IPA when additional vocabulary is indexed case-insensitively',()=>{
    for (const word of ['Gaussian','gaussian','Jacobian','jacobian']) {
      expect(selection(word)?.lexicalLookup.pronunciation,word).toBeTruthy();
    }
  });

  it.each([
    ['better','更好'],['best','最好'],['worse','更差'],['worst','最差'],
    ['harder','更难'],['flown','飞'],['tying','系'],['died','死亡'],['married','结婚'],
    ['variational inference','变分推断'], ['Neural   networks','神经网络'],
    ['normalizing flows','归一化流'], ['conditional neural processes','条件神经过程'],
    ['directed acyclic graph','有向无环图'], ['debug symbols','调试符号'],
    ['version control systems','版本控制系统'], ['working directory','工作目录'],
    ['“large language models”','大语言模型'], ['partial differential equations','偏微分方程'],
    ['gradient descent method','梯度下降法'], ['learning rate','学习率'],
    ['as well as','以及'], ['take into account','考虑到'], ['at most','至多'],
    ['self‑attention mechanism','自注意力机制'], ['peer review','同行评审'],
    ['IT','信息技术'], ['it','它'], ['WHO','世界卫生组织'], ['who','谁'],
    ['US','美国'], ['us','我们'], ['LLMs','大语言模型'], ['TCP','传输控制协议'],
    ['training','训练'], ['trained','已训练的'], ['parents','父级'], ['blobs','数据块'],
    ['readers','读者'], ['unlabelled','未标注的'], ['optimisers','优化器'],
    ['children','儿童'], ['mice','鼠标'], ['committing','提交'], ['lying','位于'],
    ['wider','宽'],['running','运行'],['studies','研究'],['learned','学'],['learnt','学'],
    ['happening','发生'],['mapped','映射'],['reading','阅读'],['richer','丰'],['easiest','容易'],
  ])('preserves the intended sense of %s', (word, meaning) => {
    expect(selection(word!)?.primaryMeaning).toContain(meaning);
  });

  it.each([
    ['kernel','机器学习','核函数'], ['kernel','操作系统','内核'],
    ['attention','NLP','注意力机制'], ['training','深度学习','训练'],
    ['inference','统计学','推断'], ['inference','ML','推理'],
    ['field','高等代数','域'], ['field','物理学','场'],
    ['power','生物统计','统计功效'], ['token','Linux','令牌'],
    ['cell','分子生物学','细胞'], ['parent','版本控制','父提交'],
    ['stress','语言学','重音'], ['bias','统计学','偏差'],
  ])('uses a saved field for %s in %s', (text, researchField, meaning) => {
    const hit=selection(text!,{researchField});
    expect(hit).toMatchObject({basis:'field',primaryMeaning:meaning});
    expect(lookupSourceLabel({offlineEngine:'lexicon',lookupBasis:hit?.basis})).toBe('领域参考');
  });

  it.each([
    ['kernel','The Linux kernel handles system calls.','内核'],
    ['kernel','We chose a convolution kernel with a stride of two.','卷积核'],
    ['kernel','An SVM with a Gaussian kernel fits the sample.','核函数'],
    ['inference','Variational inference approximates the posterior.','推断'],
    ['attention','Pay close attention to the instructions.','注意'],
    ['bias','We evaluate the variance and bias of the estimator.','偏差'],
    ['precision','Both precision and recall improved.','精确率'],
    ['precision','Use double precision floating point.','精度'],
    ['token','Store your access token safely.','令牌'],
    ['transformer','The transformer adjusts the voltage.','变压器'],
    ['memory','GPU memory is limited.','显存'],
    ['process','The parent process waits.','进程'],
    ['prior','We compare against prior work.','先前的'],
    ['train','The train arrived at the station.','火车'],
    ['training','The workshop offers staff training.','培训'],
    ['cell','Open the spreadsheet and select a cell.','单元格'],
    ['blob','A blob stores the file contents in Git.','文件内容对象'],
    ['current','The current flows through the resistor.','电流'],
    ['paper','Insert a fresh sheet of paper.','纸张'],
    ['paper','Our paper introduces a consistency test.','论文'],
    ['figure','The sales figure fell sharply.','数值'],
    ['figure','Figure 3 explains this design.','图'],
    ['figure','Can you figure out where the link goes?','弄清'],
    ['draft','We draft an abstract after collecting the results.','起草'],
    ['draft','The revised draft addresses those issues.','草稿'],
    ['scale','Scale each image before uploading.','缩放'],
    ['scale','Choose a map scale suitable for the region.','比例尺'],
    ['scale','We use a common length scale.','尺度'],
    ['bound','An identifier is bound in the inner scope.','绑定的'],
    ['bound','There is a lower bound for the estimate.','界'],
    ['state','Please state whether you agree.','陈述'],
    ['state','We record the initial state.','状态'],
    ['sample','They independently sample points at intervals.','采样'],
    ['sample','The sample mean was close to zero.','样本'],
  ])('lets clear text overrule a field for %s in %s',(word,contextText,meaning)=>{
    const hit=selection(word!,{researchField:'机器学习',contextText});
    expect(hit).toMatchObject({primaryMeaning:meaning,basis:'sentence'});
    expect(hit?.lexicalLookup.senses[0]?.meaning).toBe(meaning);
  });

  it.each([
    ['overlapping','overlap'],['clipped','clip'],['emitting','emit'],['equipped','equip'],
    ['logging','log'],['mimicking','mimic'],['overfitting','overfit'],['plotted','plot'],
    ['scanned','scan'],['trimming','trim'],['adapting','adapt'],['labelled','label'],
  ])('recognises a licensed surface form without dropping a consonant in %s',(form,lemma)=>{
    const hit=selection(form!);
    expect(hit).toBeDefined();
    expect([form,lemma]).toContain(hit?.lemma);
  });
  it('does not force a field, split a sentence into guesses, or bypass existing protections',()=>{
    const off=translationResearchField({purposes:['research'],researchField:'机器学习'});
    expect(selection('kernel',{researchField:off})?.basis).toBeUndefined();
    expect(selection('kernel',{researchField:'机器学习、操作系统'})?.basis).toBeUndefined();
    expect(selection('kernel',{researchField:'机器学习',contextText:'Linux kernel and convolution kernel'})?.basis).toBeUndefined();
    expect(selection('kernel',{researchField:'email marketing'})?.basis).toBeUndefined();
    expect(selection('figure',{contextText:'Round the figure shown in Figure 2.'})?.basis).toBeUndefined();
    expect(selection('sample',{contextText:'We sample new points for each sample.'})?.basis).toBeUndefined();
    expect(selection('state',{researchField:'机器学习',contextText:'She moved to Washington state.'})?.basis).toBeUndefined();
    expect(selection('draft',{contextText:'We read a short draft.'})?.basis).toBeUndefined();
    for(const word of ['gradient method descent','new neural network','variational\ninference','neural networks!',
      'can you help me','\u005csection{Test}','E=mc^2','学习率','models of','model_name','\\alpha','alpha + beta',
      'attention $QK^T$','\u27e6P0\u27e7','gpu_k','networkest','modeler','wents','userer',
      'gooder','goodest','badder','recentest','childs','mans','taskes','predictiones','syntaxs',
      'readed','knowed','goed','losed','useing','seeed','differenter','trainingses','planingg',
      'simplely','simplly','completly','densly','basicly','weakally','naturalally','fastly','flyed']){
      expect(selection(word),word).toBeUndefined();
    }
    for (const overrides of [
      {targetLanguage:'ja'}, {sourceLanguage:'de'}, {contentMode:'latex' as const},
      {segments:[{id:'i',text:'neural network'}]},
      {revision:{rootRequestId:'a',kind:'natural' as const,label:'rewrite',instruction:'revise'}},
    ])expect(selection('neural network',{},overrides)).toBeUndefined();
  });
  it.each([
    ['attention mechanism','注意力機制'],['training set','訓練集'],['operating systems','操作系統'],
    ['time complexity','時間複雜度'],['data model','數據模型'],['neural networks','神經網絡'],
  ])('checks the traditional reading of %s', (text,meaning) => {
    expect(selection(text!,{}, {targetLanguage:'zh-TW'})?.primaryMeaning).toBe(meaning);
  });
});
