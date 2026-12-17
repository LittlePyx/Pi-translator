import type { VocabularyEntry } from '../core/dictionary/vocabulary-repository';
import { savedLookupReference } from '../core/dictionary/offline-lexicon';
import { safeWordSourceUrl } from '../core/dictionary/vocabulary-repository';
import { documentTermVersion, type DocumentConfirmedTerm } from '../core/document/document-memory-repository';
import { termAppliesToLanguage } from '../core/document/term-provenance';
import { normalizeGlossaryTermKey } from '../core/translation/glossary';
import { supportedTargetLanguageLabel } from '../core/language/supported-target-languages';
import type { DocumentMemoryResponse, RuntimeMessage } from '../core/messaging/messages';
import { t, msg, localizeErrorMessage } from '../core/i18n/ui-language';
import { layoutTaskDialog } from './task-dialog';

const drafts=new Map<string,string>();

/** Confirm one mapping in the source document only. No model request or global glossary write. */
export function openVocabularyTerm(entry:VocabularyEntry, origin:HTMLElement, done:(message:string)=>void):void{
  const {documentId,targetLanguage,word}=entry;
  if(!documentId||!targetLanguage||document.querySelector('#vocabulary-term-dialog'))return;
  const key=JSON.stringify([documentId,targetLanguage,entry.key]);
  const sourceUrl=safeWordSourceUrl(entry.sourceUrl);
  const locator={pageUrl:sourceUrl??'',documentId};
  const pageNumber=entry.origin?.kind==='pdf'?entry.origin.anchor.pageNumber:undefined;
  const source={documentId,title:(entry.sourceTitle||word).slice(0,160),...(sourceUrl?{sourceUrl}:{}),...(pageNumber?{pageNumber}:{})};
  const dialog=document.createElement('dialog'),form=document.createElement('form');
  dialog.id='vocabulary-term-dialog';
  dialog.className='citation-export-dialog';
  const title=document.createElement('h2'),documentName=document.createElement('p'),label=document.createElement('label');
  title.textContent=t('设为本文术语');
  title.id='vocabulary-term-heading';
  dialog.setAttribute('aria-labelledby',title.id);
  documentName.textContent=source.title+(pageNumber?msg` · 第 ${pageNumber} 页`:'');
  const heading=document.createElement('strong');
  heading.textContent=word;
  const target=document.createElement('input');
  target.name='target';
  target.autocomplete='off';
  target.required=true;
  target.maxLength=120;
  const reference = savedLookupReference(entry);
  const suggestion = reference ? reference.exactMeaning ?? '' : entry.meaning;
  target.value = drafts.get(key) ?? suggestion.split(/[；;]/u)[0]!.trim();
  label.append(document.createTextNode(msg`译为${supportedTargetLanguageLabel(targetLanguage)}`),target);
  const status=document.createElement('div'),actions=document.createElement('div');
  status.className='status';status.setAttribute('role','status');
  actions.className='support-task-actions';
  const close=document.createElement('button'),save=document.createElement('button');
  close.type='button';close.textContent=t('关闭');
  save.type='submit';save.className='primary';save.textContent=t('保存');save.disabled=true;
  actions.append(close,save);
  layoutTaskDialog(dialog,title,[documentName,heading,label],actions,status,form);
  document.body.append(dialog);
  let loading=false,saving=false,ready=false,existing:DocumentConfirmedTerm|undefined;
  const clean=()=>target.value.trim().replace(/\s+/gu,' ');
  const compatible=()=>!existing||termAppliesToLanguage(existing,targetLanguage);
  const sync=()=>{
    if(!ready)return;
    const duplicate=existing?.target===clean()&&compatible();
    save.disabled=loading||saving||!compatible()||!clean()||clean().length>120||duplicate;
    save.textContent=t(existing&&!duplicate?'确认替换':'保存');
    status.classList.toggle('error',!compatible()||clean().length>120);
    status.textContent=!compatible()?t('此词已有其他语言的译法，请在本文术语中核对。')
      :clean().length>120?t('译法最多 120 个字符。')
      :duplicate?t('本文已有相同译法。')
      :existing?msg`本文已有译法「${existing.target}」`:'';
  };
  const load=async()=>{
    loading=true;save.disabled=true;status.textContent=t('正在读取本文术语…');
    try{
      const response=await browser.runtime.sendMessage({type:'GET_DOCUMENT_MEMORY',payload:locator} satisfies RuntimeMessage) as DocumentMemoryResponse;
      if(!dialog.open)return;
      if(!response.ok||response.data.memory.documentId!==documentId)throw new Error();
      existing=response.data.memory.confirmedTerms.find(term=>normalizeGlossaryTermKey(term.source)===normalizeGlossaryTermKey(word));
      if (existing && compatible() && !drafts.has(key)) {
        target.value=existing.target;
        if (document.activeElement===target) target.select();
      }
      ready=true;
    }catch{
      if(!dialog.open)return;
      status.textContent=t('暂时无法读取本文术语，请稍后重试；译文和草稿保留。');
      status.classList.add('error');
      save.textContent=t('重试读取');save.disabled=false;
    }finally{loading=false;sync()}
  };
  target.addEventListener('input',()=>{drafts.set(key,target.value);sync()});
  close.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('cancel',event=>{if(saving)event.preventDefault()});
  dialog.addEventListener('close',()=>{dialog.remove();if(origin.isConnected)origin.focus({preventScroll:true})});
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(loading||saving||save.disabled)return;
    if(!ready){await load();return}
    const value=clean();
    saving=true;save.disabled=true;close.disabled=true;target.readOnly=true;
    try{
      const term={source:word,target:value,expectedVersion:documentTermVersion(existing),
        provenance:{origin:source,confirmed:{...source,targetLanguage,at:Date.now()}}};
      const response=await browser.runtime.sendMessage({type:'UPSERT_DOCUMENT_TERM',payload:{...locator,term}} satisfies RuntimeMessage) as DocumentMemoryResponse;
      if(!response.ok)throw new Error(response.error.message);
      if(response.data.memory.documentId!==documentId||!response.data.memory.confirmedTerms.some(item=>
          normalizeGlossaryTermKey(item.source)===normalizeGlossaryTermKey(word)&&item.target===value&&termAppliesToLanguage(item,targetLanguage)))throw new Error(t('请重新核对本文术语。'));
      drafts.delete(key);
      dialog.close();
      done(msg`已保存本文术语「${word} → ${value}」`);
    }catch(error){
      ready=false;
      status.textContent=localizeErrorMessage(error instanceof Error?error.message:t('保存失败，编辑内容仍保留。'));
      status.classList.add('error');save.textContent=t('重新核对');save.disabled=false;
    }finally{saving=false;close.disabled=false;target.readOnly=false}
  });
  dialog.showModal();target.focus();target.select();void load();
}
