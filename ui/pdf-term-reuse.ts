import {watchCorrectionTerms} from './correction-term-suggestions';
import {relevantProjectTerms} from '../core/document/project-term-references';
import {documentGlossaryControl} from './document-glossary';
import { t, msg } from '../core/i18n/ui-language';
import type {DocumentConfirmedTerm,DocumentMemorySnapshot,DocumentTermSource,DocumentTermSelection} from '../core/document/document-memory-repository';
import type {DocumentMemoryLocator,DocumentMemoryResponse,DocumentTermSourcesResponse,RuntimeMessage} from '../core/messaging/messages';
import {type TermSource,termSourceUrl,normalizeReusedTermKey} from '../core/document/term-provenance';
import {supportedTargetLanguageLabel,type SupportedTargetLanguage} from '../core/language/supported-target-languages';

function describeSource(container:HTMLElement,source:TermSource,compact=false):void{
  const text=`${source.title}${compact?'':' · '+source.documentId}${source.pageNumber?msg` · 第 ${source.pageNumber} 页`:''}`;
  const url=termSourceUrl(source.sourceUrl);
  if(url){const link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.textContent=text;container.append(link)}else container.append(document.createTextNode(text));
}
export function bindPdfTermReuse(options:{
  locator:()=>DocumentMemoryLocator;
  paperLocator:()=>DocumentMemoryLocator;
  context:()=>TermSource;
  language:()=>SupportedTargetLanguage;
  onMemory:(memory:DocumentMemorySnapshot,passive?:boolean)=>void;
  evidenceText?:()=>string;
  matchProse:()=>((term:string)=>boolean);
  onGlossaryChange?:()=>void;
}){
  const el=<T extends HTMLElement>(id:string)=>document.getElementById(id) as T;
  const panel=el<HTMLDetailsElement>('pdf-term-reuse'),source=el<HTMLSelectElement>('pdf-term-reuse-source'),list=el<HTMLElement>('pdf-term-reuse-list');
  const confirm=el<HTMLInputElement>('pdf-term-reuse-confirm'),apply=el<HTMLButtonElement>('pdf-term-reuse-apply'),status=el<HTMLElement>('pdf-term-reuse-status');
  const selected=new Map<string,DocumentTermSelection>();let currentTerms:import('../core/translation/types').GlossaryEntry[]=[],hintsUnavailable=false,hintsPending=false,retryTerms:()=>Promise<void>=async()=>{};let terms:DocumentConfirmedTerm[]=[],sources:DocumentTermSource[]=[],loadedKey='',generation=0,pending=false;
  const dialog=el<HTMLDialogElement>('pdf-terms-dialog');let glossaryController:AbortController|undefined,glossary:ReturnType<typeof documentGlossaryControl>|undefined;dialog.addEventListener('close',()=>{if(!dialog.open)glossaryController?.abort()});
  const key=()=>JSON.stringify([options.context().documentId,options.language(),options.paperLocator().pdfLibraryId]);
  const projectOption = 'project';
  let recommendations:DocumentTermSelection[]=[];
  function sync(){apply.disabled=pending||!confirm.checked||!selected.size;confirm.disabled=pending;el<HTMLButtonElement>('pdf-term-reuse-refresh').disabled=pending;apply.textContent=msg`确认复用${selected.size?`（${selected.size}）`:''}`}
  function render(keepChecked=false){
    const previous=keepChecked ? new Set(selected.keys()) : undefined;
    selected.clear();confirm.checked=false;list.replaceChildren();sync();
    const item=sources.find(item=>item.documentId===source.value);
    const entries=source.value===projectOption ? recommendations :
      item?.terms.map(term=>({documentId:item.documentId,term})) ?? [];
    const existing=new Map(terms.map(term=>[normalizeReusedTermKey(term.source),term]));
    for(const selection of entries){
      const {documentId,term}=selection;
      const rowKey=JSON.stringify([documentId,term.id]);
      const row=document.createElement('label');row.className='pdf-term-reuse-row';
      const check=document.createElement('input');check.type='checkbox';const conflict=existing.get(normalizeReusedTermKey(term.source));check.disabled=Boolean(conflict)||pending;
      const description=document.createElement('span'),title=document.createElement('strong');title.textContent=`${term.source} → ${term.target}`;
      const evidence=document.createElement('small');
      if (!item && term.provenance) describeSource(evidence,term.provenance.confirmed,true);
      else if(term.provenance){evidence.append(t('原始来源：'));describeSource(evidence,term.provenance.origin);evidence.append(msg`；已确认用于${supportedTargetLanguageLabel(term.provenance.confirmed.targetLanguage)}`)}
      else if(item) evidence.textContent=msg`来源：${item.label} · ${item.documentId}；旧词条未记录语言与原页码，请核实。`;
      if(conflict)evidence.append(conflict.target===term.target?t('；本文已有相同约定，不重复导入。'):msg`；与本文“${conflict.target}”冲突，保留本文约定。`);
      description.append(title,evidence);row.append(check,description);list.append(row);
      if(!check.disabled && previous?.has(rowKey)) {
        check.checked=true;
        selected.set(rowKey,selection);
      }
      check.addEventListener('change',()=>{
        confirm.checked=false;
        status.textContent='';
        if(check.checked)selected.set(rowKey,selection);else selected.delete(rowKey);
        sync();
      });
    }
    if(previous)sync();
  }
  async function load(){
    recommendations=[];
    const revision=++generation,current=key();loadedKey='';pending=true;sources=[];source.replaceChildren();list.replaceChildren();selected.clear();confirm.checked=false;sync();status.textContent=t('正在读取本机已确认词条…');
    try{
      const response=await browser.runtime.sendMessage({type:'LIST_DOCUMENT_TERM_SOURCES',payload:{...options.paperLocator(),targetLanguage:options.language()}} satisfies RuntimeMessage) as DocumentTermSourcesResponse;
      if(revision!==generation||current!==key())return;if(!response.ok)throw new Error(response.error.message);
      sources=response.data.sources;loadedKey=current;
      if(sources.some(item=>item.projectMatches)){
        recommendations=relevantProjectTerms(sources,terms,options.matchProse());
        if(recommendations.length)source.append(new Option(msg`同项目 · 本文用到 ${recommendations.length} 条`,projectOption));
      }
      for(const item of sources){
        const duplicate=sources.some(other=>other!==item&&other.label===item.label);
        const name=duplicate ? item.label+' · '+item.documentId : item.label;
        source.append(new Option(`${name}（${item.terms.length}）`,item.documentId));
      }
      status.textContent=sources.length?'':t('其他文档中还没有适用的已确认词条。');
    }catch(error){if(revision===generation)status.textContent=error instanceof Error?error.message:t('无法读取词条，请刷新。')}
    finally{if(revision===generation){pending=false;source.disabled=!sources.length;render()}}
  }
  function update(memory:DocumentMemorySnapshot){
    // A glossary refresh can finish after the user has reviewed the preview.
    // Do not reset its checkbox or focus if this paper's terms are unchanged.
    // The source, selected entries and project still get checked at commit.
    const termsChanged=JSON.stringify(terms)!==JSON.stringify(memory.confirmedTerms);
    terms=memory.confirmedTerms;
    // A term may have been confirmed in the adjacent form or via a manually
    // chosen paper. Keep unrelated selections, never carry consent forward.
    if(recommendations.length){
      const existing=new Set(terms.map(term=>normalizeReusedTermKey(term.source)));
      recommendations=recommendations.filter(item=>!existing.has(normalizeReusedTermKey(item.term.source)));
      const project=source.querySelector('option[value="project"]');
      if(project) project.textContent=recommendations.length
        ?msg`同项目 · 本文用到 ${recommendations.length} 条`:t('同项目 · 暂无新词条');
    }
    if(termsChanged&&!pending&&panel.open&&loadedKey===key())render(true);
    const current=el<HTMLElement>('pdf-confirmed-terms-list');current.replaceChildren();
    for(const term of terms){const details=document.createElement('details'),summary=document.createElement('summary'),evidence=document.createElement('p');summary.textContent=`${term.source} → ${term.target}`;
      if(term.provenance){evidence.append(t('原始来源：'));describeSource(evidence,term.provenance.origin);evidence.append(msg`；本文确认：${new Date(term.provenance.confirmed.at).toLocaleString()} · ${supportedTargetLanguageLabel(term.provenance.confirmed.targetLanguage)}`);if(term.provenance.via)evidence.append(msg`；本次从 ${term.provenance.via.title} · ${term.provenance.via.documentId} 的已确认词条复用。`)}
      else evidence.textContent=t('旧词条未记录来源和目标语言；不会自动推测。');details.append(summary,evidence);current.append(details);
    }
  }
  panel.addEventListener('toggle',()=>{if(panel.open)void load()});
  source.addEventListener('change',()=>{status.textContent='';render()});
  confirm.addEventListener('change',sync);
  el<HTMLButtonElement>('pdf-term-reuse-refresh').addEventListener('click',()=>void load());
  apply.addEventListener('click',()=>{const submissionGeneration=generation;void(async()=>{
    if(pending||!confirm.checked||!selected.size)return;
    if(loadedKey!==key())throw new Error('当前文档或语言已变化，请刷新后重新确认。');
    const revision=generation,current=key(),fromButton=document.activeElement===apply;
    pending=true;sync();source.disabled=true;list.querySelectorAll<HTMLInputElement>('input').forEach(input=>input.disabled=true);
    try{
      const response=await browser.runtime.sendMessage({type:'REUSE_DOCUMENT_TERMS',payload:{...options.paperLocator(),context:options.context(),targetLanguage:options.language(),selections:[...selected.values()]}} satisfies RuntimeMessage) as DocumentMemoryResponse;
      if(revision!==generation||current!==key())return;if(!response.ok)throw new Error(response.error.message);
      options.onMemory(response.data.memory);update(response.data.memory);
      status.textContent=t('已存为本文术语，旧译文未改变。');
    }finally{
      if(revision===generation){
        pending=false;source.disabled=!sources.length;render();
        if(fromButton&&panel.open&&dialog.open&&current===key()&&
            (document.activeElement===document.body||document.activeElement===apply)){
          source.focus({preventScroll:true});
        }
      }
    }
  })().catch(error=>{if(submissionGeneration===generation)status.textContent=error instanceof Error?error.message:t('复用未保存，请刷新后重新确认。')})});
  return {update,currentTerms:()=>currentTerms,termHints:()=>glossary?.termHints()??[],hintsUnavailable:()=>hintsUnavailable,hintsPending:()=>hintsPending,schemeUnavailable:()=>glossary?.unavailable()??false,retryTerms:()=>retryTerms(),reset(memory:DocumentMemorySnapshot){
    glossaryController?.abort();glossaryController=new AbortController();currentTerms=[];hintsUnavailable=false;hintsPending=false;const manage=el<HTMLElement>('pdf-terms-manage');manage.parentElement?.querySelector('.document-glossary')?.remove();glossary=documentGlossaryControl(options.locator(),glossaryController.signal,{targetLanguage:options.language,...(options.evidenceText?{evidenceText:options.evidenceText}:{}),onChange:()=>{options.onGlossaryChange?.();if(glossary&&!glossary.unavailable()&&hintsUnavailable)void retryTerms()}});manage.before(glossary.element);retryTerms=watchCorrectionTerms({locator:options.locator(),language:options.language(),evidence:options.evidenceText?.()??'',signal:glossaryController.signal,onPending:()=>{hintsPending=true;hintsUnavailable=false;currentTerms=[];options.onGlossaryChange?.()},onChange:(next,memory)=>{hintsPending=false;hintsUnavailable=false;currentTerms=next;update(memory);options.onMemory(memory,true)},onUnavailable:()=>{hintsPending=false;hintsUnavailable=true;currentTerms=[];options.onGlossaryChange?.()}});
    generation++;pending=false;update(memory);panel.open=false;selected.clear();sources=[];recommendations=[];loadedKey='';source.replaceChildren();list.replaceChildren();confirm.checked=false;status.textContent='';sync();
    el<HTMLElement>('pdf-term-reuse-language').textContent=msg`适用于本文的${supportedTargetLanguageLabel(options.language())}译文`;
  }};
}
