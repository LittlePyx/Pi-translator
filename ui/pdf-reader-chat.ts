import { msg, t } from '../core/i18n/ui-language';
import { implicitReadingPage } from '../core/pdf/reading-search';
import type { ReadingTurn } from '../core/content/passage-explanation';
import { ConversationConflict, formatConversationMarkdown, listConversations, targetKey, writeConversation,
  type ChatReference, type ChatTarget, type PinnedEvidence, type ReadingConversation } from '../core/pdf/reading-conversations';
import { filterReadingConversations } from '../core/pdf/reading-chat-helpers';
import { createReadingChat, type PassageDiscussion } from './reading-chat';
import { normalizeLatexForClipboard } from './latex-copy';
import { chatButton, chatText, pinned, showMaterials, targetName, type ChatMaterials } from './pdf-chat-materials';

interface ReaderOptions extends ChatMaterials {
  documentId():string;
  fingerprint():string|undefined;
  layout():void;
  selection():PinnedEvidence|undefined;
  locate(ref:ChatReference):void;
  saveNote?(payload:{question:string;text:string;page?:number;label?:string}):Promise<boolean>;
  prepare(bounds:{first:number;last:number;bounded:boolean},question:string,history:readonly ReadingTurn[],signal:AbortSignal):
    Promise<PinnedEvidence & {note?:string}>;
}

function formatRelativeChatTime(timestamp: number): string {
  const diffMin = Math.max(0, Math.floor((Date.now() - timestamp) / 60_000));
  if (diffMin < 1) return t('刚刚');
  if (diffMin < 60) return msg`${diffMin} 分钟前`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return msg`${diffHour} 小时前`;
  const d = new Date(timestamp);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

function pdfChatSvg(paths: string) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'pdf-chat-tool-svg');
  svg.innerHTML = paths;
  return svg;
}
const ICON_SCOPE = '<path d="M4 6h16M7 12h10M10 18h4"/>';
const ICON_RENAME = '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>';
const ICON_TRASH = '<path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>';

export function bindPdfReaderChat(reader:ReaderOptions) {
  const panel=document.getElementById('pdf-chat')!;
  const get=(id:string)=>panel.querySelector<HTMLButtonElement>('#pdf-chat-'+id)!;
  const triggers=['pdf-ask','pdf-ask-reading'].map(id=>document.getElementById(id)!);
  const tabs=[...panel.querySelectorAll<HTMLButtonElement>('[data-scope]')];
  const history=get('history'),back=get('back'),start=get('new'),exportBtn=panel.querySelector<HTMLButtonElement>('#pdf-chat-export');
  const scopes=document.getElementById('pdf-chat-scopes')!,title=document.getElementById('pdf-chat-title')!;
  const more=chatButton('',()=>toggleDrawer(more));
  more.id='pdf-chat-more';
  more.setAttribute('aria-controls','pdf-chat-drawer');
  more.ariaLabel=t('选择提问范围');
  const moreLabel=document.createElement('span');
  moreLabel.className='pdf-chat-more-label';
  more.append(pdfChatSvg(ICON_SCOPE), moreLabel);
  const notice=document.getElementById('pdf-chat-notice')!,drawer=document.getElementById('pdf-chat-drawer')!;
  history.title=history.ariaLabel=t('对话历史');
  back.title=back.ariaLabel=t('返回问答');
  start.title=start.ariaLabel=t('新对话');
  if (exportBtn) exportBtn.title=exportBtn.ariaLabel=t('复制全部对话为 Markdown');
  get('close').title=t('关闭对话');
  let exportTimer=0;
  let origin:HTMLElement|undefined, selection:PinnedEvidence|undefined;
  let updateSelection:ReturnType<typeof showMaterials>|undefined;
  let chat:ReturnType<typeof createReadingChat>|undefined;
  let rows:ReadingConversation[]=[], active:ReadingConversation|undefined;
  let generation=0,load:Promise<void>|undefined,writing=Promise.resolve();
  let persist=false;
  const drafts=new Map<string,string>();
  const modes=new Map<string,'same'|'all'|'off'>();
  const problems=new Map<string,string>();
  const pageTarget=(page=reader.page()):ChatTarget=>({scope:'page',first:page,last:page});
  function message(text='') { notice.textContent=text;notice.hidden=!text; }
  function status() {
    message(problems.get(active?.id??'') || (persist?'':t('本机存储不可用，对话仅保留到关闭文档。')));
  }
  function sync() {
    if (!active) return;
    const target=active.target;
    const inHistory=!drawer.hidden && history.getAttribute('aria-expanded')==='true';
    title.textContent=drawer.hidden?t('问答'):inHistory?t('对话历史'):t('提问范围');
    title.title=drawer.hidden?active.title:'';
    back.hidden=drawer.hidden;
    history.hidden=start.hidden=!drawer.hidden;
    if (exportBtn) exportBtn.hidden=!drawer.hidden || !active.turns.length;
    scopes.hidden=inHistory;
    for (const tab of tabs) {
      tab.hidden=tab.dataset.scope==='passage'&&!active.passage;
      tab.setAttribute('aria-pressed',String(tab.dataset.scope===target.scope));
      if (tab.dataset.scope==='page') {
        tab.textContent=target.scope==='page'?targetName(target):t('本页');
        tab.title=t('点击切换到正在阅读的页面');
      }
    }
    const isCustomScope=target.scope!=='paper' && target.scope!=='page' && target.scope!=='passage';
    moreLabel.textContent=isCustomScope?targetName(target):'';
    more.dataset.custom=String(isCustomScope);
    more.title=more.ariaLabel=isCustomScope?msg`提问范围：${targetName(target)}`:t('选择页码、章节或自定义范围');
    status();
  }
  function save(row:ReadingConversation,remove=false) {
    row.updated=Date.now();
    if (!persist) return Promise.resolve(true);
    const snapshot=structuredClone(row),token=generation;
    const operation=writing.then(async()=>{
      try {
        await writeConversation({...snapshot,revision:row.revision},remove);
        row.revision++;
        if (token===generation) problems.delete(row.id);
        return true;
      } catch (error) {
        if (token===generation) problems.set(row.id,error instanceof ConversationConflict
          ?t('其他窗口已更改这条对话，本次修改未保存。请重新打开文档。')
          :t('保存失败，请检查本机存储空间。'));
        return false;
      } finally { if (token===generation && active===row) status(); }
    });
    writing=operation.then(()=>undefined);
    return operation;
  }
  function detach() {
    if (chat && active) drafts.set(active.id,chat.draft());
    chat?.dispose();
    chat=undefined;
  }
  function closeDrawer() {
    updateSelection=undefined;
    drawer.replaceChildren();
    drawer.hidden=true;
    history.setAttribute('aria-expanded','false');
    more.setAttribute('aria-expanded','false');
    if (chat) chat.root.hidden=false;
    sync();
  }
  function close(restoreFocus=true) {
    clearTimeout(pending);
    if (panel.hidden) return;
    chat?.pause();
    closeDrawer();
    panel.hidden=true;
    for (const trigger of triggers) trigger.setAttribute('aria-expanded','false');
    reader.layout();
    if (restoreFocus) origin?.focus({preventScroll:true});
  }
  function reset() {
    generation++;
    close();
    detach();
    rows=[];
    load=active=selection=origin=undefined;
    drafts.clear();
    problems.clear();
    modes.clear();
    persist=false;
  }
  function locate(ref:ChatReference) {
    if (matchMedia('(max-width:899px)').matches) close();
    reader.locate(ref);
  }
  function mount(row:ReadingConversation,seed?:PassageDiscussion,focus=true) {
    detach();
    active=row;
    closeDrawer();
    const identity=reader.documentId(),target=row.target;
    const current=()=>row===active && identity===reader.documentId();
    let quote:HTMLButtonElement|undefined;
    if (target.scope==='selection') {
      const source=target.evidence.input.sources[0]!;
      quote=chatButton(source.originalText,()=>{
        selection=undefined;
        use({scope:'paper'});
      },'pi-chat-quote');
      quote.id='pdf-chat-quote';
      quote.title=quote.ariaLabel=t('移除选中文字');
    }
    const evidence=(data:PinnedEvidence & {note?:string})=>({
      ...data,
      referenceLabels:(i:number)=>data.refs[i]!.map(ref=>ref.label),
      locate:(i:number,j=0)=>locate(data.refs[i]![j]!),
    });
    chat=createReadingChat({
      scope:target.scope,current,
      ...(seed && 'id' in target ? {seed:{...seed,...evidence(target.evidence)}}:{}),
      archive:{
        tools:more,...(quote?{quote}:{}),turns:row.turns,persistent:persist,
        context(question) {
          // Keep a question about "this page" local even when the user hasn't
          // opened the source picker. Page and paper histories stay separate.
          const last=row.turns.at(-1);
          const previous=last?.scope==='page' && modes.get(row.id)!=='off' ? last.refs[0]?.[0]?.page : undefined;
          const page=target.scope==='paper' && implicitReadingPage(question,reader.page(),previous);
          const chosen=page ? pageTarget(page) : target;
          return {scope:chosen.scope,key:targetKey(chosen),label:targetName(chosen),
            ...(chosen.scope==='page'?{page:chosen.first}:{})};
        },
        draft:drafts.get(row.id)??'',mode:modes.get(row.id)??'same',
        modeChanged:mode=>modes.set(row.id,mode),locate,
        ...(reader.saveNote ? { saveNote: reader.saveNote } : {}),
        busyChanged:busy=>{
          history.disabled=start.disabled=busy;
          if (exportBtn) exportBtn.disabled=busy;
          for (const tab of tabs) tab.disabled=busy;
        },
        save(turn) {
          if (!current()) return;
          row.turns.push(turn);
          if (!row.title && !turn.seed) row.title=turn.question.slice(0,60);
          drafts.delete(row.id);
          void save(row);
          sync();
        },
        clear() {
          row.turns.length=0;
          drafts.delete(row.id);
          void save(row);
          closeDrawer();
          chat?.resume();
        },
      },
      async prepare(question,prior,signal,context) {
        if ('id' in target) return evidence(target.evidence);
        const bounds=context.page?{first:context.page,last:context.page}
          :target.scope==='paper'?{first:1,last:reader.count()}:target;
        return evidence(await reader.prepare({...bounds,bounded:context.scope!=='paper'},question,prior,signal));
      },
    });
    panel.append(chat.root);
    chat.resume(focus);
  }
  function create(target:ChatTarget={scope:'paper'},seed?:PassageDiscussion) {
    const row:ReadingConversation={
      document:reader.fingerprint()??'',id:crypto.randomUUID(),title:'',updated:Date.now(),revision:0,turns:[],target,
      ...('id' in target && target.scope==='passage'?{passage:target}:{}),
    };
    rows.unshift(row);
    mount(row,seed);
  }
  function use(target:ChatTarget) {
    if (!active) return;
    if (targetKey(target)===targetKey(active.target)) {if(!drawer.hidden)returnToChat();return;}
    active.target=target;
    mount(active);
  }
  function showHistory(initialQuery = '') {
    drawer.replaceChildren();
    const sorted=[...rows].sort((a,b)=>b.updated-a.updated);
    if (!sorted.length || (sorted.length===1 && !sorted[0]!.turns.length)) {
      const empty=chatText('p',t('暂无已保存的对话，提问后自动归档。'));
      empty.className='pdf-chat-history-empty';
      drawer.append(empty);
      return;
    }
    const searchWrap = document.createElement('div');
    searchWrap.className = 'pdf-chat-history-search-wrap';
    const searchIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    searchIcon.setAttribute('viewBox', '0 0 24 24');
    searchIcon.setAttribute('aria-hidden', 'true');
    searchIcon.setAttribute('class', 'pdf-chat-history-search-icon');
    searchIcon.innerHTML = '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>';
    const searchInput = document.createElement('input');
    searchInput.type = 'search';
    searchInput.className = 'pdf-chat-history-search';
    searchInput.placeholder = t('搜索对话标题或内容…');
    searchInput.ariaLabel = t('搜索对话历史');
    searchInput.value = initialQuery;
    searchWrap.append(searchIcon, searchInput);
    const listBox = document.createElement('div');
    listBox.className = 'pdf-chat-history-list';
    drawer.append(searchWrap, listBox);

    const renderList = () => {
      listBox.replaceChildren();
      const filtered = filterReadingConversations(sorted, searchInput.value);
      if (!filtered.length) {
        const noMatch = chatText('p', t('没有匹配的对话记录。'));
        noMatch.className = 'pdf-chat-history-empty';
        listBox.append(noMatch);
        return;
      }
      for (const row of filtered) {
        const line=document.createElement('div');
        line.className='pdf-chat-history-line';
        const title=row.title || row.turns[0]?.question || t('新对话');
        const pick=chatButton('',()=>mount(row));
        pick.setAttribute('aria-current',String(row===active));
        pick.append(chatText('span',title),chatText('span',msg`${row.turns.length} 轮 · ${targetName(row.target)} · ${formatRelativeChatTime(row.updated)}`));
        const rename=chatButton('',()=>{
          const input=document.createElement('input');
          input.type='text';
          input.ariaLabel=t('对话名称');
          input.maxLength=80;
          input.value=title;
          const commit=()=>{
            if (!input.value.trim()) return;
            row.title=input.value.trim();
            void save(row).then(ok=>{if(!ok&&line.isConnected)message(problems.get(row.id));});
            sync();
            showHistory(searchInput.value);
          };
          input.onkeydown=e=>{if (e.key==='Enter'&&!e.isComposing)commit();};
          line.replaceChildren(input,chatButton(t('保存'),commit),chatButton(t('取消'),()=>showHistory(searchInput.value)));
          input.select();
        }, 'pdf-chat-history-icon-btn');
        rename.title=rename.ariaLabel=t('重命名');
        rename.append(pdfChatSvg(ICON_RENAME));
        const remove=chatButton('',async()=>{
          if (!window.confirm(msg`删除对话“${title}”及全部历史？此操作无法撤销。`)) return;
          const token=generation;
          drawer.inert=true;
          const ok=await save(row,true);
          drawer.inert=false;
          if (generation!==token) return;
          if (!ok) {message(problems.get(row.id));return;}
          rows=rows.filter(item=>item!==row);
          drafts.delete(row.id);
          modes.delete(row.id);
          if (active===row) {
            chat?.dispose();chat=undefined;active=undefined;
            if (rows[0]) mount(rows[0]);else create();
          } else if (line.isConnected) showHistory(searchInput.value);
        }, 'pdf-chat-history-icon-btn pdf-chat-history-delete');
        remove.title=remove.ariaLabel=t('删除');
        remove.append(pdfChatSvg(ICON_TRASH));
        line.append(pick,rename,remove);
        listBox.append(line);
      }
    };
    searchInput.addEventListener('input', renderList);
    renderList();
    if (chat && active?.turns.length) {
      chat.clear.className='pdf-chat-clear';
      drawer.append(chat.clear);
    }
  }
  function returnToChat() {closeDrawer();chat?.resume();}
  function toggleDrawer(button:HTMLButtonElement) {
    const closing=button.getAttribute('aria-expanded')==='true';
    closeDrawer();
    if (closing) {chat?.resume();return;}
    if (!chat || !active || chat.busy()) return;
    chat.pause();
    chat.root.hidden=true;
    drawer.hidden=false;
    drawer.scrollTop=0;
    scopes.hidden=button!==more;
    button.setAttribute('aria-expanded','true');
    if (button===history) showHistory();
    else {
      const memory=document.createElement('label');
      memory.className='pdf-chat-memory-setting';
      memory.append(t('发送的历史对话'),chat.memory);
      drawer.append(memory);
      updateSelection=showMaterials(drawer,reader,active.target,selection,use);
    }
    sync();
    back.focus({preventScroll:true});
  }
  async function open(trigger:HTMLElement,source?:PassageDiscussion) {
    const token=generation;
    const fingerprint=reader.fingerprint();
    origin=trigger;
    if (!load) load=(async()=>{
      if (!fingerprint || browser.extension?.inIncognitoContext) return;
      try {
        await writing;
        const available=await listConversations(fingerprint);
        if (generation===token) {rows=available;persist=true;}
      } catch { /* A session-only chat is still possible. */ }
    })();
    await load;
    if (token!==generation) return;
    panel.hidden=false;
    for (const el of triggers) el.setAttribute('aria-expanded','true');
    reader.layout();
    if (source?.refs) create(pinned('passage',{input:source.input,refs:source.refs}),source);
    else if (selection) {
      const target=pinned('selection',selection);
      if (active) use(target);else create(target);
    }
    else if (chat) {sync();chat.resume();}
    else if (rows[0]) mount(rows[0]);
    else create();
  }
  function capture() {
    const chosen=reader.selection();
    selection=chosen;
    updateSelection?.(selection);
    if (!chosen || !active || panel.hidden || !drawer.hidden || chat?.busy()) return;
    if (active.target.scope==='selection' && JSON.stringify(active.target.evidence)===JSON.stringify(chosen)) return;
    // Selecting text must never move keyboard focus away from the PDF.
    active.target=pinned('selection',chosen);
    mount(active,undefined,false);
  }
  let pending:ReturnType<typeof setTimeout>|undefined;
  document.addEventListener('selectionchange',()=>{
    clearTimeout(pending);
    const s=window.getSelection();
    if (!panel.hidden && s && !s.isCollapsed && !panel.contains(s.anchorNode)) pending=setTimeout(capture,140);
  });
  for (const tab of tabs) tab.onclick=()=>{
    if (!active || chat?.busy()) return;
    if (tab.dataset.scope==='page') use(pageTarget());
    else if (tab.dataset.scope==='paper') use({scope:'paper'});
    else if (active.passage) use(active.passage);
  };
  if (exportBtn) {
    exportBtn.onclick=()=>{
      if (!active || !active.turns.length || !navigator.clipboard?.writeText) return;
      const md=formatConversationMarkdown(active,normalizeLatexForClipboard);
      void navigator.clipboard.writeText(md).then(()=>{
        window.clearTimeout(exportTimer);
        exportBtn.dataset.copied='true';
        exportBtn.title=exportBtn.ariaLabel=t('已复制对话');
        message(t('已将当前对话复制为 Markdown。'));
        exportTimer=window.setTimeout(()=>{
          delete exportBtn.dataset.copied;
          exportBtn.title=exportBtn.ariaLabel=t('复制全部对话为 Markdown');
          status();
        },1600);
      }).catch(()=>undefined);
    };
  }
  history.onclick=()=>toggleDrawer(history);
  start.onclick=()=>{if(!chat?.busy())create();};
  back.onclick=returnToChat;
  for (const trigger of triggers) {
    trigger.addEventListener('pointerdown',()=>{if(panel.hidden) capture();});
    trigger.addEventListener('keydown',event=>{if(panel.hidden && (event.key==='Enter'||event.key===' '))capture();});
    trigger.onclick=()=>panel.hidden?void open(trigger):close();
  }
  get('close').onclick=()=>close();
  panel.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!event.isComposing) {
      event.preventDefault();
      if (!drawer.hidden) returnToChat(); else close();
    }
    event.stopPropagation();
  });
  window.addEventListener('pagehide',reset);
  return {reset,makeRoomForTranslation() {
    if (!chat?.busy()) close(false);
  },discuss(source:PassageDiscussion) {
    void open(triggers.find(el=>el.getClientRects().length)??triggers[0]!,source);
  }};
}
