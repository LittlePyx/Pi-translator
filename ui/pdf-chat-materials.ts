import { t, msg } from '../core/i18n/ui-language';
import { chatPageRange, type ChatTarget, type PinnedEvidence } from '../core/pdf/reading-conversations';

export interface ChatMaterials {
  page():number;
  count():number;
  chapters():Extract<ChatTarget,{first:number}>[];
  excerpts(page:number):Promise<PinnedEvidence[]>;
}

export function chatButton(label:string, fn:()=>void, style='') {
  const el=document.createElement('button');
  el.type='button';
  el.textContent=label;
  el.className=style;
  el.onclick=fn;
  return el;
}
export function chatText(tag:'h3'|'p'|'span',text:string) {
  const el=document.createElement(tag);
  el.textContent=text;
  return el;
}
function row(...children:HTMLElement[]) {
  const box=document.createElement('div');
  box.className='pdf-chat-row';
  box.append(...children);
  return box;
}
export function pinned(scope:'selection'|'custom'|'passage',evidence:PinnedEvidence) {
  return {scope,evidence,id:crypto.randomUUID()};
}
export function targetName(target:ChatTarget):string {
  switch (target.scope) {
    case 'paper': return t('全文');
    case 'page': return msg`第 ${target.first} 页`;
    case 'range': return msg`第 ${target.first}–${target.last} 页`;
    case 'chapter': return target.title??t('章节');
    case 'passage': return t('本段');
    case 'selection': return t('选中文字');
    case 'custom': return msg`自选 ${target.evidence.input.sources.length} 段`;
  }
}
function combine(items:PinnedEvidence[]):PinnedEvidence {
  return {
    input:{...items[0]!.input,sources:items.flatMap(x=>x.input.sources)},
    refs:items.flatMap(x=>x.refs),
  };
}

export function showMaterials(host:HTMLElement, reader:ChatMaterials, target:ChatTarget,
  selection:PinnedEvidence|undefined, use:(value:ChatTarget)=>void) {
  const count=reader.count(), page=reader.page();
  const note=chatText('p','');
  note.role='status';
  const pageField=(label:string,value:number)=>{
    const input=document.createElement('input');
    input.type='number';
    input.min='1';
    input.max=String(count);
    input.value=String(value);
    input.ariaLabel=label;
    return input;
  };
  const selectedText=chatText('p','');
  const askSelected=chatButton(t('用选区提问'),()=>{
    if (selection) use(pinned('selection',selection));
  },'primary');
  const selected=document.createElement('section');
  selected.append(chatText('h3',t('选中文字')),selectedText,askSelected);
  host.append(selected);

  const start=pageField(t('起始页'),target.scope==='range'?target.first:page);
  const end=pageField(t('结束页'),target.scope==='range'?target.last:Math.min(page+1,count));
  host.append(chatText('h3',t('指定页码')),row(start,chatText('span','–'),end,chatButton(t('使用页码'),()=>{
    const range=chatPageRange(start.valueAsNumber,end.valueAsNumber,count);
    if (range) use(range);
    else note.textContent=msg`请输入从 1 到 ${count} 的有效页码范围。`;
  })),note);

  const chapters=reader.chapters();
  host.append(chatText('h3',t('章节')));
  if (chapters.length) {
    const select=document.createElement('select');
    select.ariaLabel=t('选择章节');
    chapters.forEach((chapter,index)=>{
      select.append(new Option(chapter.title+' · '+chapter.first+'–'+chapter.last,String(index)));
      if (target.scope==='chapter' ? chapter.title===target.title && chapter.first===target.first
        : chapter.first<=page && page<=chapter.last) select.selectedIndex=index;
    });
    host.append(row(select,chatButton(t('使用章节'),()=>use(chapters[select.selectedIndex]!))),
      chatText('p',t('按 PDF 目录的起止页检索，同页相邻章节可能重叠。')));
  } else host.append(chatText('p',t('未找到可用的 PDF 目录，可改用指定页码。')));

  const chosen:PinnedEvidence[]=[];
  if (target.scope==='custom') {
    const {input,refs}=target.evidence;
    input.sources.forEach((source,i)=>chosen.push({input:{...input,sources:[source]},refs:[refs[i]!]}));
  }
  const basket=document.createElement('div'), candidates=document.createElement('div');
  const field=pageField(t('选材页码'),page);
  const status=chatText('p','');
  status.role='status';
  const apply=chatButton(t('使用所选材料'),()=>{ if (chosen.length) use(pinned('custom',combine(chosen))); },'primary');
  const key=(item:PinnedEvidence)=>JSON.stringify([item.refs,item.input.sources[0]!.originalText]);
  function refresh() {
    basket.replaceChildren();
    for (const [i,item] of chosen.entries()) {
      const source=item.input.sources[0]!;
      const remove=chatButton(source.label+'  ×',()=>{chosen.splice(i,1);refresh();},'pdf-chat-chip');
      remove.ariaLabel=msg`移除 ${source.label}`;
      remove.title=source.originalText.slice(0,240);
      basket.append(remove);
    }
    apply.disabled=!chosen.length;
    status.textContent='';
  }
  function add(item:PinnedEvidence) {
    if (chosen.some(other=>key(item)===key(other))) {status.textContent=t('已添加这条材料。');return;}
    if (chosen.length>=3) {status.textContent=t('最多选三段，请先移除已有材料。');return;}
    chosen.push(item);
    refresh();
  }
  let version=0;
  async function showPage() {
    const n=field.valueAsNumber;
    const id=++version;
    candidates.replaceChildren();
    if (!chatPageRange(n,n,count)) {status.textContent=msg`请输入从 1 到 ${count} 的有效页码范围。`;return;}
    status.textContent=t('正在本地准备上下文…');
    try {
      const items=await reader.excerpts(n);
      if (id!==version || !candidates.isConnected) return;
      status.textContent=items.length?'':t('没有可检索的文字。扫描页请先进行文字识别。');
      for (const item of items) {
        const source=item.input.sources[0]!;
        const button=chatButton('',()=>add(item),'pdf-chat-candidate');
        button.append(chatText('span','＋ '+source.label),chatText('span',source.originalText.slice(0,180)));
        candidates.append(button);
      }
    } catch { if (id===version) status.textContent=t('暂时无法读取此页，请重试。'); }
  }
  const custom=document.createElement('details'),summary=document.createElement('summary');
  custom.className='pdf-chat-custom';
  summary.textContent=t('自定义材料');
  custom.append(summary,chatText('p',t('跨页选择最多三段原文或公式。发送前可以逐段核对。')),
    row(field,chatButton(t('读取本页材料'),()=>void showPage())),basket);
  const addSelected=chatButton(t('添加选中文字'),()=>{if(selection)add(selection);});
  const updateSelection=(value:PinnedEvidence|undefined)=>{
    selection=value;
    selectedText.textContent=value?.input.sources[0]?.originalText.slice(0,110)??'';
    selected.hidden=addSelected.hidden=!value;
  };
  updateSelection(selection);
  custom.append(addSelected,apply,status,candidates);
  host.append(custom);
  refresh();
  custom.ontoggle=()=>{if(custom.open && !version && custom.isConnected)void showPage();};
  custom.open=target.scope==='custom';
  return updateSelection;
}
