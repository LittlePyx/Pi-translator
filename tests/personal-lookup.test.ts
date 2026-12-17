import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { confirmedSelectionTerm, configuredSelectionTerm, rememberedLookup } from '../core/dictionary/document-lookup';
import { sameLookupText } from '../core/dictionary/lookup-identity';
import { savedReadingReference } from '../core/dictionary/vocabulary-reference';
import {
  inspectVocabularySource, saveVocabularyEntry, vocabularyStatus, type VocabularyRecord,
} from '../core/dictionary/vocabulary-repository';
import {
  getDocumentMemory, listDocumentTermSources, rememberDocumentCorrection, rememberDocumentTranslation,
  restoreDocumentCorrectionIfCurrent, reuseDocumentTerms, rollbackDocumentCorrectionChange, upsertDocumentTerm,
} from '../core/document/document-memory-repository';
import { isPdfLibraryId, relevantProjectTerms } from '../core/document/project-term-references';
import { checkPdfTermConsistency, containsPdfTerm, pdfProseMatcher, previewPdfTermCorrection } from '../core/pdf/term-consistency';
import { findGlossaryTermEvidence } from '../core/translation/applied-glossary';
import { effectiveSettingsGlossary } from '../core/settings/glossary-profiles';
import { DEFAULT_SETTINGS } from '../core/settings/schema';
import { LIBRARY_PROJECTS_KEY, type LibraryProjects } from '../core/translation/library-projects';
import type { TranslateRequest, TranslateResult } from '../core/translation/types';
import { isPersonalLookup, lookupSourceLabel } from '../ui/translation-timing';

const storage: Record<string, unknown> = {};
let rejectWrite = false;
beforeEach(() => {
  for (const key of Object.keys(storage)) delete storage[key];
  rejectWrite = false;
  vi.stubGlobal('browser', { storage: { local: {
    get: async (key:string) => ({ [key]: structuredClone(storage[key]) }),
    set: async (values:Record<string, unknown>) => {
      if (rejectWrite) throw new Error('quota');
      Object.assign(storage, structuredClone(values));
    },
  } } });
});
afterEach(() => vi.unstubAllGlobals());

const a = {documentId:'doc-a1', label:'A.pdf'};
const b = {documentId:'doc-b2', label:'B.pdf'};
const c = {documentId:'doc-c3', label:'C.pdf'};
const request: TranslateRequest = {
  requestId:'select', pageUrl:'https://example.org/paper', style:'academic', contentMode:'auto',
  sourceLanguage:'auto', targetLanguage:'zh-CN', text:'kernel',
};
const original: TranslateResult = {
  requestId:'older', originalText:'kernel', translatedText:'内核', detectedLanguage:'en', warnings:[],
  targetLanguage:'zh-CN', sourceKind:'text',
};
const edit: TranslateResult = {
  ...original, requestId:'edited', translatedText:'核算子',
  revision:{kind:'manual',scope:'document',rootRequestId:original.requestId,label:'修正'},
};
const quick = 'chrome-extension://pi-quick-lookup/';

describe('explicit preferences in a short selection', () => {
  it('resolves the pinned scheme, the default scheme and general terms independently', () => {
    const settings = {
      ...DEFAULT_SETTINGS, academicGlossary:[{source:'kernel',target:'核心'},{source:'source',target:'来源'}],
      glossaryProfiles:[
        {id:'ml',name:'学习',entries:[{source:'kernel',target:'核函数'}]},
        {id:'os',name:'系统',entries:[{source:'kernel',target:'内核'}]},
      ],activeGlossaryProfileId:'ml',documentGlossaryProfiles:{[a.documentId]:'os'},
    };
    const local = effectiveSettingsGlossary(settings,a.documentId);
    expect(configuredSelectionTerm(request,local)?.target).toBe('内核');
    expect(configuredSelectionTerm(request,effectiveSettingsGlossary(settings))?.target).toBe('核函数');
    expect(configuredSelectionTerm({...request,text:'Source'},local)?.target).toBe('来源');
    expect(configuredSelectionTerm(request,[...local,{source:'kernel',target:'核'}])).toBeUndefined();
    expect(configuredSelectionTerm(request,[...local,{source:'kernel',target:'coeur'}])).toBeUndefined();
  });

  it('does not infer a language from a short ambiguous target or apply a term to a batch', () => {
    const entries = [{source:'kernel',target:'核函数'}];
    for (const patch of [{text:'kernels'},{text:'the kernel'},{targetLanguage:'ja'},{sourceLanguage:'de'},
      {targetLanguage:'zh-TW'}, {segments:[]}, {contentMode:'latex' as const}]) {
      expect(configuredSelectionTerm({...request,...patch},entries)).toBeUndefined();
    }
    for (const target of ['Kernel','カーネル核','핵心','']) {
      expect(configuredSelectionTerm(request,[{source:'kernel',target}])).toBeUndefined();
    }
    const reverse={...request,text:'核函数',targetLanguage:'en'};
    expect(configuredSelectionTerm(reverse,[{source:'核函数', target:'kernel'}])?.target).toBe('kernel');
    expect(configuredSelectionTerm({...reverse,sourceLanguage:'en'},[{source:'核函数',target:'kernel'}])).toBeUndefined();
  });

  it('keeps case collisions out of all personal results',async()=>{
    for (const pair of ['US','IT','WHO','ML','CV','RAM']) expect(sameLookupText(pair,pair.toLowerCase())).toBe(false);
    expect(sameLookupText('It','it')).toBe(true);
    expect(sameLookupText('ＭＬ','ML')).toBe(true);
    expect(sameLookupText('Neural   Network','neural network')).toBe(true);
    const memory=await upsertDocumentTerm(a,{source:'US',target:'美国'});
    expect(confirmedSelectionTerm({...request,text:'us'},memory)).toBeUndefined();
    expect(configuredSelectionTerm({...request,text:'us'},memory.confirmedTerms)).toBeUndefined();
    await rememberDocumentCorrection(a,{...edit,originalText:'IT',translatedText:'信息技术'});
    const after=await rememberDocumentTranslation(a,{...original,originalText:'it',translatedText:'它',requestId:'it'});
    expect(rememberedLookup({...request,text:'it'},after)).toBeUndefined();
    expect(rememberedLookup({...request,text:'IT'},after)).toBe('信息技术');
  });

  it('tags only the explicit document edit, protects it from late results and honours undo',async()=>{
    const base=await rememberDocumentTranslation(a,original);
    expect(rememberedLookup(request,base)).toBeUndefined();
    const saved=await rememberDocumentCorrection(a,edit);
    expect(rememberedLookup(request,saved.memory)).toBe('核算子');
    expect(rememberedLookup({...request,sourceLanguage:'en-US'},saved.memory)).toBe('核算子');
    expect(rememberedLookup(request,await getDocumentMemory(b))).toBeUndefined();
    for(const patch of [{sourceLanguage:'de'},{targetLanguage:'zh-TW'},{pageUrl:quick},{bypassCache:true},
      {segments:[]},{contentMode:'latex' as const},{text:'kernel function'}]){
      expect(rememberedLookup({...request,...patch},saved.memory)).toBeUndefined();
    }
    await rememberDocumentTranslation(a,{...original,requestId:'other-language',targetLanguage:'fr',translatedText:'noyau'});
    const after=await rememberDocumentTranslation(a,{...original,requestId:'late-response'});
    expect(after.recentTranslations.map(item=>item.requestId).sort()).toEqual(['edited','other-language']);
    expect(rememberedLookup(request,after)).toBe('核算子');
    const undo=await restoreDocumentCorrectionIfCurrent(a,edit,original);
    expect(undo.restored).toBe(true);
    expect(rememberedLookup(request,undo.memory)).toBeUndefined();
    expect(undo.memory.recentTranslations.find(item=>item.targetLanguage==='fr')?.translatedText).toBe('noyau');
    await rollbackDocumentCorrectionChange(a,undo.change!);
    expect(rememberedLookup(request,await getDocumentMemory(a))).toBe('核算子');
  });

  it('restores the previous explicit lookup when undoing a second correction',async()=>{
    await rememberDocumentTranslation(a,original);
    const first=await rememberDocumentCorrection(a,edit);
    expect(first.previousLookup).toBeUndefined();
    const newer={...edit,requestId:'second',translatedText:'核算子（第二稿）'};
    const second=await rememberDocumentCorrection(a,newer);
    expect(second.previousLookup).toMatchObject({documentId:a.documentId,source:'kernel',target:'核算子'});
    const restored={...edit,requestId:'undo',revision:{...edit.revision!,label:'撤销修改'}};
    const undo=await restoreDocumentCorrectionIfCurrent(a,newer,restored,undefined,second.previousLookup);
    expect(undo.restored).toBe(true);
    expect(rememberedLookup({...request,sourceLanguage:'en'},undo.memory)).toBe('核算子');
    await rememberDocumentTranslation(a,{...original,requestId:'late'});
    expect(rememberedLookup(request,await getDocumentMemory(a))).toBe('核算子');
    await rollbackDocumentCorrectionChange(a,undo.change!);
    expect(rememberedLookup(request,await getDocumentMemory(a))).toBe(newer.translatedText);
  });

  it('keeps the stored word separate from an intervening temporary result when undoing',async()=>{
    await rememberDocumentCorrection(a,edit);
    const newer={...edit,requestId:'second',translatedText:'核函数'};
    const second=await rememberDocumentCorrection(a,newer);
    const temporary={...original,requestId:'temp',translatedText:'只改本次',detectedLanguage:'fr'};
    const undo=await restoreDocumentCorrectionIfCurrent(a,newer,temporary,undefined,second.previousLookup);
    expect(rememberedLookup({...request,sourceLanguage:'en'},undo.memory)).toBe('核算子');
    expect(rememberedLookup({...request,sourceLanguage:'fr'},undo.memory)).toBeUndefined();
    expect(undo.memory.recentTranslations[0]?.translatedText).not.toBe('只改本次');
    for(const patch of [{documentId:b.documentId},{targetLanguage:'fr'},{source:'algorithm'},{target:'$K$'}]){
      await rememberDocumentCorrection(a,newer);
      const wrong={...second.previousLookup!,...patch};
      const next=await restoreDocumentCorrectionIfCurrent(a,newer,temporary,undefined,wrong);
      expect(rememberedLookup(request,next.memory)).toBeUndefined();
    }
  });

  it('preserves a later edit when another window tries to undo the first',async()=>{
    await rememberDocumentCorrection(a,edit);
    const newer={...edit,requestId:'second',translatedText:'人工改写的核'};
    await rememberDocumentCorrection(a,newer);
    const undo=await restoreDocumentCorrectionIfCurrent(a,edit,original);
    expect(undo.restored).toBe(false);
    expect(rememberedLookup(request,undo.memory)).toBe(newer.translatedText);
  });

  it('never replays temporary edits, old cache results, formula fragments or uncertain OCR',async()=>{
    for (const value of [original,{...edit,revision:{...edit.revision!,scope:'current' as const}},
      {...edit,formulaNeedsReview:true},{...edit,sourceKind:'image-region' as const},
      {...edit,uncertainSpans:['kernel']},{...edit,translatedText:'$K(x,y)$'},
      {...edit,translatedText:'核'.repeat(121)},{...edit,originalText:'$kernel$'}]){
      const {memory}=await rememberDocumentCorrection(a,value);
      expect(memory.recentTranslations.some(entry=>entry.manualLookup)).toBe(false);
    }
  });

  it('distinguishes deliberate spellings from output that needs a fallback',()=>{
    for(const [offlineEngine,label] of [['document-term','本文术语'],['document-edit','本文修正'],['glossary','我的术语']] as const){
      expect(isPersonalLookup({offlineEngine})).toBe(true);
      expect(lookupSourceLabel({offlineEngine})).toBe(label);
    }
    expect(isPersonalLookup({offlineEngine:'lexicon'})).toBe(false);
    expect(isPersonalLookup({})).toBe(false);
  });
});

describe('wordbook evidence',()=>{
  const saved: VocabularyRecord = {word:'kernel',key:'kernel',targetLanguage:'zh-CN',meaning:'函数核',createdAt:1,updatedAt:1,lookupCount:1};
  it('returns just one unambiguous language-specific meaning and never assembles a guess',()=>{
    const latest={...saved,updatedAt:2};
    expect(savedReadingReference([saved,latest],'Kernel','zh-CN')).toBe(latest);
    expect(savedReadingReference([saved,{...latest,meaning:'内核'}],'kernel','zh-CN')).toBeUndefined();
    expect(savedReadingReference([saved],'kernels','zh-CN')).toBeUndefined();
    expect(savedReadingReference([saved],'kernel','ja')).toBeUndefined();
    expect(savedReadingReference([{...saved,meaning:'$K$'}],'kernel','zh-CN')).toBeUndefined();
    expect(savedReadingReference([{...saved,word:'IT'}],'it','zh-CN')).toBeUndefined();
  });
  it('only reveals the former wording at this exact quote, never via general status',async()=>{
    const value={word:'kernel',targetLanguage:'zh-CN',meaning:'函数核',documentId:a.documentId,
      sourceUrl:'https://example.org/article',origin:{kind:'web',prefix:'The ',suffix:' is a map.'}} as const;
    await saveVocabularyEntry(value);
    const before=structuredClone(storage);
    expect(await vocabularyStatus('kernel')).not.toHaveProperty('previousMeaning');
    const candidate={...value,meaning:'核函数'};
    expect(await inspectVocabularySource(candidate)).toMatchObject({previousMeaning:'函数核',canAppend:false});
    for(const item of [value,{...candidate,documentId:b.documentId},{...candidate,targetLanguage:'en' as const},
      {...candidate,origin:{...candidate.origin,prefix:'A '}}]){
      expect(await inspectVocabularySource(item)).not.toHaveProperty('previousMeaning');
    }
    expect(storage).toEqual(before);
  });
});

const owner=(doc:typeof a,language='zh-CN')=>JSON.stringify(['pdf','pdf-'+doc.documentId.slice(4),language,'auto','academic','auto']);
const where=(doc:typeof a)=>({documentId:doc.documentId,title:doc.label,pageNumber:2});
function project(){
  const state:LibraryProjects={projects:{one:{name:'课题',updatedAt:1},other:{name:'另一课题',updatedAt:1}},
    members:Object.fromEntries([a,b,c].map(doc=>[owner(doc),{projects:['one'],updatedAt:1}]))};
  storage[LIBRARY_PROJECTS_KEY]=state;
  return state;
}
function confirm(doc:typeof a,source:string,target:string,language:'zh-CN'|'en'='zh-CN'){
  const origin=where(doc);
  return upsertDocumentTerm(doc,{source,target,provenance:{origin,confirmed:{...origin,at:1,targetLanguage:language}}},owner(doc,language));
}
const catalog=()=>listDocumentTermSources(b,'zh-CN',owner(b));
const suggestions=async(text='The kernel gives the mapping.')=>relevantProjectTerms(await catalog(),
  (await getDocumentMemory(b)).confirmedTerms,pdfProseMatcher([{text,included:true}]));

describe('explicit project reuse',()=>{
  it('keeps pronouns separate from acronym evidence, consistency warnings and manual replacement',()=>{
    const glossary=[{source:'US',target:'美国',scope:'document' as const}];
    const plain='It helps us see who trained the model.';
    expect(findGlossaryTermEvidence(plain,'它帮助我们。',glossary)).toEqual({applied:[],needsReview:[]});
    expect(findGlossaryTermEvidence('US data','美国的数据',glossary).applied).toEqual(glossary);
    expect(containsPdfTerm(plain,'IT')).toBe(false);
    expect(containsPdfTerm(plain,'it')).toBe(true);
    expect(containsPdfTerm(plain,'WHO')).toBe(false);
    expect(containsPdfTerm('A ＵＳ patent','US')).toBe(true);
    const source={id:'paragraph',pageNumber:1,status:'done',included:true,text:plain,translatedText:'它帮助我们。'};
    expect(checkPdfTermConsistency([source],glossary)).toHaveLength(0);
    expect(checkPdfTermConsistency([{...source,text:'From US labs.'}],glossary)).toHaveLength(1);
    const preview=previewPdfTermCorrection({translatedText:'It lets us cite US data. $US$'},'US','美国');
    expect(preview.translatedText).toBe('It lets us cite 美国 data. $US$');
  });

  it('keeps the same whole-word matches with a large project and a long paper',()=>{
    const block={included:true,text:'It lets us use an SVM kernel with a neural network. 误差的上界。 ＦＬＯＷ x_1, 2-D data.'};
    const matcher=pdfProseMatcher(Array(900).fill(block));
    for(let i=0;i<400;i++)expect(matcher('unknown-'+i)).toBe(false);
    for(const word of ['flow','误差','2-D','data','It','it','us','SVM','NEURAL NETWORK','a neural network']){
      expect(matcher(word),word).toBe(true);
    }
    for(const word of ['US','IT','kernels','net','neural kernel','x','2-D data. It','network. It','差界','上界误差']){
      expect(matcher(word),word).toBe(false);
    }
  });

  it('excludes math, references, accidental word boundaries, skipped text and adjacent fragments',()=>{
    const match=pdfProseMatcher([
      {included:true,text:'The kernel and a sampling distribution. It is ours. US data.'},
      {included:true,text:'neural $attention$ network and $x=velocity$'},
      {included:true,text:'control'}, {included:true,text:'group'},
      {included:false,text:'excluded'}, {included:true,text:'title',referencePreserved:true},
    ]);
    for(const word of ['kernel','sampling distribution','US','it']) expect(match(word),word).toBe(true);
    for(const word of ['attention','velocity','sample','title','excluded','neural network','control group','us','IT']){
      expect(match(word),word).toBe(false);
    }
  });
  it('does not treat file names, raw URLs, unrelated projects or legacy records as matches',async()=>{
    for(const invalid of ['paper.pdf','https://example.org','["pdf","../secret"]',owner(a)+' ','',undefined]){
      expect(isPdfLibraryId(invalid)).toBe(false);
    }
    const state=project();
    await confirm(a,'kernel','核函数');
    await upsertDocumentTerm(c,{source:'mapping',target:'映射'});
    await confirm(c,'different','other','en');
    const before=structuredClone(storage);
    expect((await suggestions()).map(item=>item.term.target)).toEqual(['核函数']);
    expect(storage).toEqual(before);
    expect(await getDocumentMemory(a)).not.toHaveProperty('pdfTermOwners');
    state.members[owner(a)]!.projects=['other'];
    expect(await suggestions()).toEqual([]);
    state.members[owner(a)]!.projects=['one'];
    state.projects.one!.deleted=true;
    expect(await suggestions()).toEqual([]);
    storage[LIBRARY_PROJECTS_KEY]={broken:true};
    expect(await suggestions()).toEqual([]);
    expect((await catalog()).flatMap(s=>s.terms.map(t=>t.source)).sort()).toEqual(['kernel','mapping']);
  });
  it('respects a term-level project override, suppresses duplicate/conflicting and already adopted terms',async()=>{
    const state=project();
    await confirm(a,'kernel','核函数');
    await confirm(c,'kernel','核函数');
    expect(await suggestions()).toHaveLength(1);
    await confirm(c,'kernel','内核');
    expect(await suggestions()).toEqual([]);
    const fromC=(await getDocumentMemory(c)).confirmedTerms[0]!;
    state.members[JSON.stringify(['term',c.documentId,fromC.id])]={projects:['other'],updatedAt:2};
    expect((await suggestions())[0]?.term.target).toBe('核函数');
    await confirm(b,'kernel','另一条人工约定');
    expect(await suggestions()).toEqual([]);
  });
  it('rechecks the selected paper and the destination before a single atomic write',async()=>{
    const state=project();
    await confirm(a,'kernel','核函数');
    await rememberDocumentTranslation(b,original);
    const items=await suggestions();
    const use=()=>reuseDocumentTerms(b,where(b),'zh-CN',items,owner(b));
    for(const doc of [a,b]){
      state.members[owner(doc)]!.updatedAt=2;
      const before=structuredClone(storage);
      await expect(use()).rejects.toThrow('项目归属已变化');
      expect(storage).toEqual(before);
      state.members[owner(doc)]!.updatedAt=1;
    }
    const before=structuredClone(storage);
    rejectWrite=true;
    await expect(use()).rejects.toThrow('quota');
    expect(storage).toEqual(before);
    rejectWrite=false;
    const result=await use();
    expect(result.recentTranslations[0]?.translatedText).toBe(original.translatedText);
    expect(result.confirmedTerms[0]?.provenance).toMatchObject({origin:where(a),confirmed:where(b),via:{documentId:a.documentId}});
    expect(confirmedSelectionTerm(request,result)?.target).toBe('核函数');
    expect(result).not.toHaveProperty('pdfTermOwners');
    expect(await suggestions()).toEqual([]);
  });
  it('refuses new disagreement from a third paper and still permits explicit manual review',async()=>{
    project();
    await confirm(a,'kernel','核函数');
    const items=await suggestions();
    await confirm(c,'kernel','内核');
    const before=structuredClone(storage);
    await expect(reuseDocumentTerms(b,where(b),'zh-CN',items,owner(b))).rejects.toThrow('不同译法');
    expect(storage).toEqual(before);
    const {documentId,term}=items[0]!;
    expect((await reuseDocumentTerms(b,where(b),'zh-CN',[{documentId,term}],owner(b))).confirmedTerms[0]?.target).toBe('核函数');
  });
});
