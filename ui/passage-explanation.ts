import {t,msg,localizeErrorMessage} from '../core/i18n/ui-language';
import {validPassageInput,type PassageExplanationAngle,type PassageInput} from '../core/content/passage-explanation';
import type {TranslateResult} from '../core/translation/types';
import type {NoteSummaryPoint} from '../core/content/note-summary';
import type {RuntimeMessage,RuntimeResponse} from '../core/messaging/messages';
import {layoutTaskDialog} from './task-dialog';
import {renderTranslationContent} from './translation-content';
import styles from './note-summary.css?inline';

export function resultPassageInput(result:TranslateResult):PassageInput{
  return {title:'',sources:[{originalText:result.originalText,translatedText:result.translatedText,label:t('当前原文')}],terms:(result.appliedGlossaryTerms??[]).slice(0,20).map(({source,target})=>({source,target}))};
}
const ANGLE_OPTIONS: readonly [PassageExplanationAngle, string][] = [
  ['general', '综合含义'],
  ['formula', '符号与推导'],
  ['syntax', '长难句拆解'],
  ['argument', '论点与作用'],
];
function withAngle(base: PassageInput, angle: PassageExplanationAngle): PassageInput {
  const { angle: _ignored, ...rest } = base;
  return angle === 'general' ? rest : { ...rest, angle };
}
const sessions=new WeakMap<HTMLElement|ShadowRoot,{key:string;resume:()=>void;dispose:()=>void;isCurrent:()=>boolean}>();
export function openPassageExplanation(baseInput:PassageInput,options:{host?:HTMLElement|ShadowRoot;isCurrent:()=>boolean;refreshInput?:()=>Promise<PassageInput>;onLocate?:(index:number)=>void}):void{
  const host=options.host??document.body;
  let currentBase: PassageInput = withAngle(baseInput, 'general');
  let activeAngle: PassageExplanationAngle = baseInput.angle ?? 'general';
  let input: PassageInput = withAngle(currentBase, activeAngle);
  let key=JSON.stringify(currentBase);
  const existing=sessions.get(host);
  if(existing?.key===key&&existing.isCurrent()){existing.resume();return}existing?.dispose();
  const origin=host instanceof ShadowRoot?host.activeElement:document.activeElement;
  const dialog=document.createElement('dialog');dialog.className='pi-note-summary pi-passage-explanation';dialog.ariaLabel=t('解释本段');
  const style=document.createElement('style');style.textContent=styles+'\n.pi-passage-explanation:not([open]){display:none}.pi-passage-explanation .passage-preview{white-space:pre-wrap;max-height:160px;overflow:auto;color:var(--pi-muted,#666)}.pi-passage-explanation .passage-angle-bar{display:flex;flex-wrap:wrap;gap:6px;margin:2px 0 8px}.pi-passage-explanation .passage-angle-chip{min-height:28px;padding:3px 10px;border:1px solid var(--pi-line,#ddd);border-radius:999px;background:var(--pi-surface,#fff);color:var(--pi-muted,#666);font:500 12px/1.3 var(--pi-font,inherit);cursor:pointer}.pi-passage-explanation .passage-angle-chip[aria-pressed="true"]{border-color:var(--pi-primary,#222);background:var(--pi-subtle,#f2f2f1);color:var(--pi-text,#222)}.pi-passage-explanation .passage-angle-chip:disabled{opacity:.55;cursor:default}';
  const title=document.createElement('h2'),intro=document.createElement('p'),angleBar=document.createElement('div'),range=document.createElement('details'),summary=document.createElement('summary'),content=document.createElement('div'),status=document.createElement('p'),result=document.createElement('section'),actions=document.createElement('div'),close=document.createElement('button'),copyBtn=document.createElement('button'),generate=document.createElement('button');
  title.textContent=t('解释本段');intro.textContent=t('结合所列上下文解释含义与译法；AI 解释供参考，可返回原文核对。');
  angleBar.className='passage-angle-bar';angleBar.setAttribute('role','group');angleBar.setAttribute('aria-label',t('解释视角'));
  const angleChips = new Map<PassageExplanationAngle, HTMLButtonElement>();
  for (const [angleValue, labelText] of ANGLE_OPTIONS) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'passage-angle-chip';
    chip.dataset.passageAngle = angleValue;
    chip.textContent = t(labelText);
    chip.setAttribute('aria-pressed', String(angleValue === activeAngle));
    angleBar.append(chip);
    angleChips.set(angleValue, chip);
  }
  summary.textContent=t('查看发送内容');range.append(summary,content);status.role='status';actions.className='note-summary-actions';close.type=copyBtn.type=generate.type='button';close.textContent=t('关闭');copyBtn.textContent=t('复制解释');copyBtn.hidden=true;generate.textContent=t('生成解释');generate.className='primary';actions.append(close,copyBtn,generate);
  function renderInput(){content.replaceChildren();if(input.title){const p=document.createElement('p');p.textContent=input.title;content.append(p)}
  for(const source of input.sources){const heading=document.createElement('strong'),p=document.createElement('p');heading.textContent=source.label;p.className='passage-preview';p.textContent=[source.originalText,source.translatedText].filter(Boolean).join('\n\n');content.append(heading,p)}
  if(input.terms.length){const p=document.createElement('p');p.textContent=input.terms.map(term=>`${term.source} → ${term.target}`).join(' · ');content.append(p)}}renderInput();
  layoutTaskDialog(dialog,title,[intro,angleBar,range,result],actions,status);dialog.append(style);host.append(dialog);
  const refresh=document.createElement('button');refresh.type='button';refresh.textContent=t('重新预览');refresh.hidden=true;actions.insertBefore(refresh,generate);
  const resultNote=document.createElement('p');resultNote.className='note-summary-snapshot';resultNote.hidden=true;result.before(resultNote);
  const resultsByAngle = new Map<PassageExplanationAngle, { points: NoteSummaryPoint[]; configuration: string }>();
  let preview:{configuration:string;model:string;language:string}|undefined,busy=false,loading=false,disposed=false,requestId:string|undefined,epoch=0,hasResult=false,stale=false,contextDirty=false,resultConfiguration:string|undefined,renderedPoints:NoteSummaryPoint[]=[];
  const send=async<T>(message:RuntimeMessage)=>{const r=await browser.runtime.sendMessage(message) as RuntimeResponse<T>;if(!r.ok)throw new Error(r.error.message);return r.data};
  const current=()=>!disposed&&options.isCurrent();
  function renderPoints(points: NoteSummaryPoint[]): void {
    renderedPoints = points;
    result.replaceChildren();
    for(const point of points){const article=document.createElement('article'),p=document.createElement('p'),sources=document.createElement('div');void renderTranslationContent(p,point.text,true);sources.className='note-summary-sources';for(const id of point.sources){const index=Number(id.slice(1))-1,source=input.sources[index];if(!source)continue;const button=document.createElement('button');button.type='button';button.textContent=source.label;button.addEventListener('click',()=>{if(!current()){status.textContent=t('本段或上下文已变化，请从当前段落重新打开解释。');return}if(options.onLocate){dialog.close();options.onLocate(index)}else{range.open=true;content.scrollIntoView({block:'nearest'})}});sources.append(button)}article.append(p,sources);result.append(article)}
  }
  const sync=()=>{
    for (const [angleValue, chip] of angleChips) {
      chip.setAttribute('aria-pressed', String(angleValue === activeAngle));
      chip.disabled = busy || loading;
    }
    copyBtn.hidden=!hasResult||!renderedPoints.length;
    copyBtn.disabled=busy;
    generate.hidden=hasResult&&(!stale||!preview);generate.textContent=t(hasResult?'更新解释':'生成解释');generate.disabled=busy||loading||!preview||!current()||hasResult&&!stale;refresh.hidden=Boolean(preview);refresh.disabled=busy||loading;resultNote.hidden=!hasResult||!stale;resultNote.textContent=t('先前解释 · 上下文或设置已变化，请核对后更新。');close.textContent=busy?t('取消生成'):t('关闭');
  };
  const cancel=()=>{if(requestId){void send({type:'CANCEL_PASSAGE_EXPLANATION',payload:{requestId}}).catch(()=>undefined);requestId=undefined}};
  async function load(){const revision=++epoch;loading=true;sync();try{
    if(options.refreshInput&&contextDirty){const nextInput=await options.refreshInput();if(disposed||revision!==epoch)return;if(!current())throw new Error('本段或上下文已变化，请从当前段落重新打开解释。');const nextBase=withAngle(nextInput,'general');const candidate=withAngle(nextBase,activeAngle);if(!validPassageInput(candidate))throw new Error('本段上下文超出范围，请缩小内容后重试。');currentBase=nextBase;input=candidate;key=JSON.stringify(currentBase);sessions.set(host,{key,resume,dispose,isCurrent:current});renderInput()}
    if(!validPassageInput(input))throw new Error('本段上下文超出范围，请缩小内容后重试。');
    const next=await send<typeof preview & {}>({type:'PREVIEW_PASSAGE_EXPLANATION',payload:{input}});
    if(disposed||revision!==epoch)return;if(!current())throw new Error('本段或上下文已变化，请从当前段落重新打开解释。');
    stale=hasResult&&resultConfiguration!==next.configuration;preview=next;contextDirty=false;
    status.textContent=hasResult&&!stale?t('已复用本次阅读中的解释。'):msg`点击生成后发送所列内容至 ${next.model}，可能产生 API 费用；不自动重试。`;
  }catch(e){if(!disposed&&revision===epoch){preview=undefined;status.textContent=localizeErrorMessage(e instanceof Error?e.message:String(e))}}finally{if(revision===epoch){loading=false;sync()}}}
  for (const [angleValue, chip] of angleChips) {
    chip.addEventListener('click', () => {
      if (busy || loading || angleValue === activeAngle) return;
      activeAngle = angleValue;
      input = withAngle(currentBase, activeAngle);
      const cached = resultsByAngle.get(activeAngle);
      if (cached) {
        renderPoints(cached.points);
        hasResult = true;
        resultConfiguration = cached.configuration;
        stale = contextDirty;
      } else {
        renderedPoints = [];
        result.replaceChildren();
        hasResult = false;
        resultConfiguration = undefined;
        stale = false;
      }
      preview = undefined;
      void load();
    });
  }
  copyBtn.addEventListener('click', () => {
    if (!renderedPoints.length || !navigator.clipboard?.writeText) return;
    const lines = renderedPoints.map((point) => {
      const labels = point.sources
        .map((id) => input.sources[Number(id.slice(1)) - 1]?.label)
        .filter(Boolean)
        .join('、');
      return labels ? `- ${point.text}（${labels}）` : `- ${point.text}`;
    });
    void navigator.clipboard.writeText(lines.join('\n')).then(() => {
      status.textContent = t('解释已复制到剪贴板。');
    }).catch(() => {
      status.textContent = t('复制失败，请重试。');
    });
  });
  function resume(){if(!current()){dispose();return}if(!dialog.open)dialog.showModal();close.focus({preventScroll:true});void load()}
  function dispose(){if(disposed)return;disposed=true;epoch++;cancel();browser.storage.onChanged.removeListener(changed);window.removeEventListener('pagehide',dispose);dialog.remove();if(sessions.get(host)?.key===key)sessions.delete(host)}
  function changed(changes:Record<string,unknown>,area:string){if(area==='local'&&['extensionSettings','documentTranslationMemoryV1','apiKey','apiKeysByProfile'].some(k=>k in changes)){epoch++;cancel();busy=loading=false;preview=undefined;contextDirty=true;stale=hasResult;status.textContent=t(hasResult?'设置或术语已变化，先前解释保留；请重新预览后更新。':'设置或术语已变化，请重新预览。');sync()}}
  browser.storage.onChanged.addListener(changed);window.addEventListener('pagehide',dispose,{once:true});
  refresh.addEventListener('click',()=>{if(!busy&&!loading)void load()});
  close.addEventListener('click',()=>dialog.close());dialog.addEventListener('close',()=>{epoch++;cancel();busy=loading=false;sync();if(origin instanceof HTMLElement&&origin.isConnected)origin.focus({preventScroll:true})});
  generate.addEventListener('click',()=>{if(busy||loading||!preview||!current()||hasResult&&!stale)return;const revision=++epoch,configuration=preview.configuration,requestedAngle=activeAngle;busy=true;requestId=crypto.randomUUID();sync();status.textContent=t('正在解释，可随时取消…');
    void send<{points:NoteSummaryPoint[]}>({type:'GENERATE_PASSAGE_EXPLANATION',payload:{input,requestId,configuration}}).then(data=>{
      if(disposed||revision!==epoch)return;if(!current())throw new Error('本段或上下文已变化，请从当前段落重新打开解释。');
      renderPoints(data.points);
      hasResult=true;stale=false;resultConfiguration=configuration;
      resultsByAngle.set(requestedAngle,{points:data.points,configuration});
      range.open=false;status.textContent=t('AI 解释已生成，原译文未改变。');
    }).catch(e=>{if(!disposed&&revision===epoch)status.textContent=localizeErrorMessage(e instanceof Error?e.message:String(e))}).finally(()=>{if(!disposed&&revision===epoch){busy=false;requestId=undefined;sync()}});
  });
  sessions.set(host,{key,resume,dispose,isCurrent:current});resume();
}
