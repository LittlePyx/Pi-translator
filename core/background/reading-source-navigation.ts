import {readingPageUrl,pdfReadingTarget} from '../content/reading-navigation';
import type {RuntimeMessage} from '../messaging/messages';

interface SourceTab {id?:number|undefined;windowId?:number|undefined;url?:string|undefined;active?:boolean|undefined;lastAccessed?:number|undefined}
interface ExtensionTabContext {tabId?:number|undefined;documentUrl?:string|undefined}
interface SourceBrowser {
  runtime:{
    getURL:(path:'/pdf.html')=>string;
    sendMessage:(message:RuntimeMessage)=>Promise<unknown>;
    getContexts?:(filter:{contextTypes:Array<'TAB'>})=>Promise<ExtensionTabContext[]>;
  };
  tabs:{query:(query:{})=>Promise<SourceTab[]>;sendMessage:(id:number,message:RuntimeMessage)=>Promise<unknown>;update:(id:number,properties:{active:true})=>Promise<unknown>};
  windows:{update:(id:number,properties:{focused:true})=>Promise<unknown>};
}
export async function openReadingSource(value:string,api:SourceBrowser):Promise<{opened:boolean;reused:boolean;draft?:boolean}>{
  const viewer=new URL(api.runtime.getURL('/pdf.html'));
  const pdf=pdfReadingTarget(value,viewer.href);
  const web=readingPageUrl(value);
  if(!pdf&&!web)throw new Error('来源链接无效。');
  const chromiumRuntime=(globalThis as typeof globalThis & {chrome?:{runtime?:{getContexts?:(filter:{contextTypes:Array<'TAB'>})=>Promise<ExtensionTabContext[]>}}}).chrome?.runtime;
  const getContexts=api.runtime.getContexts?api.runtime.getContexts.bind(api.runtime):chromiumRuntime?.getContexts?chromiumRuntime.getContexts.bind(chromiumRuntime):undefined;
  const rawTabs=await api.tabs.query({});
  const contextUrls=new Map<number,string>();
  if(pdf&&getContexts&&rawTabs.some(tab=>tab.id!==undefined&&!tab.url)){
    const contexts=await getContexts({contextTypes:['TAB']}).catch(()=>[]);
    for(const ctx of contexts){
      if(typeof ctx.tabId==='number'&&typeof ctx.documentUrl==='string'&&!contextUrls.has(ctx.tabId)){
        contextUrls.set(ctx.tabId,ctx.documentUrl);
      }
    }
  }
  const tabs=rawTabs.filter(tab=>{
    if(tab.id===undefined)return false;
    const tabUrl=tab.url||contextUrls.get(tab.id);
    if(!tabUrl)return false;
    if(!pdf)return readingPageUrl(tabUrl)===web;
    try{const candidate=new URL(tabUrl);return candidate.protocol===viewer.protocol&&candidate.host===viewer.host&&candidate.pathname===viewer.pathname}catch{return false}
  }).sort((a,b)=>Number(Boolean(b.active))-Number(Boolean(a.active))||(b.lastAccessed??0)-(a.lastAccessed??0));
  for(const tab of tabs){
    try{
      const message:RuntimeMessage={type:'REUSE_READING_SOURCE',payload:{url:value,tabId:tab.id!}};
      // Extension readers receive runtime messages; web content scripts receive tab messages.
      const response=await (pdf?api.runtime.sendMessage(message):api.tabs.sendMessage(tab.id!,message)) as {ok?:boolean;data?:{matched?:boolean;draft?:boolean}};
      if(!response?.ok||response.data?.matched!==true)continue;
      await api.tabs.update(tab.id!,{active:true});if(tab.windowId!==undefined)await api.windows.update(tab.windowId,{focused:true}).catch(()=>undefined);
      return {opened:true,reused:true,...(response.data.draft?{draft:true}:{})};
    }catch{/* A closed tab or a page without the reader uses the original open path. */}
  }
  // The original anchor owns fallback, including native opener/new-tab behavior.
  return {opened:false,reused:false};
}
