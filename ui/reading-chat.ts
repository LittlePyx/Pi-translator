import { t, msg, localizeErrorMessage } from '../core/i18n/ui-language';
import { MAX_QUESTION, readingQuestionInput, validPassageInput,
  type PassageInput, type ReadingScope, type ReadingTurn } from '../core/content/passage-explanation';
import type { NoteSummaryPoint } from '../core/content/note-summary';
import { conversationHistory, type ChatReference, type SavedAnswer } from '../core/pdf/reading-conversations';
import {
  compactCitationExcerpt,
  matchChatSlashCommands,
  suggestChatFollowUps,
  type ChatSlashCommand,
} from '../core/pdf/reading-chat-helpers';
import type { RuntimeMessage, RuntimeResponse } from '../core/messaging/messages';
import { renderTranslationContent } from './translation-content';
import { normalizeLatexForClipboard } from './latex-copy';
import styles from './reading-chat.css?inline';

export interface ChatEvidence {
  input: PassageInput;
  refs?: ChatReference[][];
  referenceLabels?(index: number): string[];
  locate(index: number, reference?: number): void;
  note?: string;
}
export interface PassageDiscussion extends ChatEvidence {
  points: NoteSummaryPoint[];
  current(): boolean;
}
interface ChatOptions {
  scope: ReadingScope;
  current(): boolean;
  prepare(question: string, previous: readonly ReadingTurn[], signal: AbortSignal, context: ChatContext): Promise<ChatEvidence>;
  seed?: PassageDiscussion;
  archive?: {
    turns:SavedAnswer[];
    persistent:boolean;
    context(question:string):ChatContext;
    tools:HTMLButtonElement;
    quote?:HTMLButtonElement;
    draft:string;
    mode:'all'|'same'|'off';
    modeChanged(mode:'all'|'same'|'off'):void;
    busyChanged(busy:boolean):void;
    save(answer:SavedAnswer):void;
    clear():void;
    locate(ref:ChatReference):void;
    saveNote?(payload:{question:string;text:string;page?:number;label?:string}):Promise<boolean>;
  };
}
interface ChatContext {
  scope:ReadingScope;
  key:string;
  label:string;
  page?:number;
}
interface Preview {
  model: string; configuration: string; local?: boolean; setupFocus?: 'api' | 'api-permission';
}
async function send<T>(message: RuntimeMessage) {
  const response = await browser.runtime.sendMessage(message) as RuntimeResponse<T>;
  if (!response.ok) throw new Error(response.error.message);
  return response.data;
}
function node<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = '') {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  return el;
}
function button(label: string, style = '') {
  const el = node('button', style, label);
  el.type = 'button';
  return el;
}
function svgIcon(paths: string, className = 'pi-chat-icon') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', className);
  svg.innerHTML = paths;
  return svg;
}
const ICON_COPY = '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>';
const ICON_CHECK = '<path d="M5 12.5 9.5 17 19 7.5"/>';
const ICON_BOOKMARK = '<path d="M6 4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v17l-6-3.8L6 21V4Z"/>';
const ICON_BOOKMARK_CHECK = '<path d="M6 4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v17l-6-3.8L6 21V4Z"/><path d="m9.5 10.5 1.8 1.8 3.4-3.6"/>';
const ICON_REFRESH = '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>';
const ICON_EDIT = '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>';
const ICON_SLASH = '<path d="M15 4 9 20"/>';
const ICON_MEMORY = '<path d="M4 12a8 8 0 0 1 14-5.3L20 9"/><path d="M20 4v5h-5"/><path d="M20 12a8 8 0 0 1-14 5.3L4 15"/><path d="M4 20v-5h5"/>';

const MEMORY_ORDER: readonly ('same' | 'all' | 'off')[] = ['same', 'all', 'off'];
function memoryShortLabel(mode: 'same' | 'all' | 'off'): string {
  return mode === 'same' ? t('同范围') : mode === 'all' ? t('跨范围') : t('无历史');
}
function memoryTooltip(mode: 'same' | 'all' | 'off'): string {
  return mode === 'same'
    ? t('当前携带同范围历史对话，点击切换')
    : mode === 'all'
      ? t('当前携带跨范围历史对话，点击切换')
      : t('当前不带历史对话，点击切换');
}

/** The PDF host owns history. Other surfaces keep only their in-memory transcript. */
export function createReadingChat(options: ChatOptions) {
  const archive = options.archive;
  const root = node('div', 'pi-reading-chat');
  const log = node('div', 'pi-chat-log');
  log.setAttribute('role','log');
  const pending=node('div','pi-chat-user');
  const intro = node('div', 'pi-chat-intro');
  const passage = options.scope === 'passage';
  const selectionScope = options.scope === 'selection';
  const introTitle = node('h3', 'pi-chat-intro-title', t(passage ? '继续追问本段' : selectionScope ? '围绕选中文字提问' : '围绕当前内容提问'));
  const introCopy = node('p', 'pi-chat-intro-copy', t(passage ? '可直接追问推导细节、假设条件或反例' : selectionScope ? '已自动附带当前所选片段作为上下文' : '可随时切换本页或全文，输入 / 可唤出快捷指令'));
  const promptList: Array<{ label: string; prompt: string }> = passage
    ? [
        { label: '用通俗语言再解释一遍', prompt: '用通俗语言再解释一遍' },
        { label: '拆解这段的关键符号与推导', prompt: '拆解这段的关键符号与推导' },
        { label: '这段在全文中起什么作用', prompt: '这段在全文中起什么作用' },
      ]
    : [
        {
          label: '30 秒结构化导读',
          prompt: '请分 4 点概括核心内容：研究问题、核心方法、关键公式与主要结论，并尽量标注页码。',
        },
        { label: '拆解核心方法与关键公式', prompt: '拆解核心方法与关键公式，并标注对应页码。' },
        { label: '梳理实验结论与局限性', prompt: '梳理主要实验结论与局限性，并标注对应页码。' },
      ];
  const promptChips = node('div', 'pi-chat-prompt-list');
  for (const item of promptList) {
    const chip = button('', 'pi-chat-prompt-item');
    chip.title = t('点击立即提问，按住 Shift 点击仅填入输入框');
    const textSpan = node('span', 'pi-chat-prompt-text', t(item.label));
    const arrowSpan = node('span', 'pi-chat-prompt-arrow', '↗');
    arrowSpan.setAttribute('aria-hidden', 'true');
    chip.append(textSpan, arrowSpan);
    chip.onclick = (event) => {
      if (job || queued) return;
      field.value = t(item.prompt);
      autoGrow();
      if (event.shiftKey) {
        schedule();
        field.focus({ preventScroll: true });
      } else {
        schedule(true);
      }
    };
    promptChips.append(chip);
  }
  intro.append(introTitle, introCopy, promptChips);
  log.append(intro);

  // Contextual follow-up suggestion row appended after the latest AI turn
  const followUpRow = node('div', 'pi-chat-followups');
  followUpRow.hidden = true;

  // Citation hover peek card (pure typography, zero pointer interception)
  const refPeek = node('div', 'pi-chat-ref-peek');
  refPeek.hidden = true;
  refPeek.setAttribute('role', 'tooltip');
  const refPeekHeader = node('div', 'pi-chat-ref-peek-header');
  const refPeekBody = node('p', 'pi-chat-ref-peek-body');
  const refPeekHint = node('span', 'pi-chat-ref-peek-hint', t('点击跳转到原文'));
  refPeek.append(refPeekHeader, refPeekBody, refPeekHint);

  const thinking = node('div', 'pi-chat-thinking');
  thinking.setAttribute('role', 'status');
  thinking.setAttribute('aria-live', 'polite');
  const thinkingDots = node('span', 'pi-chat-thinking-dots');
  thinkingDots.setAttribute('aria-hidden', 'true');
  thinkingDots.append(document.createElement('i'), document.createElement('i'), document.createElement('i'));
  const thinkingLabel = node('span', 'pi-chat-thinking-label', t('正在生成回答…'));
  thinking.append(thinkingDots, thinkingLabel);
  const streaming = node('div', 'pi-chat-streaming');
  streaming.setAttribute('aria-live', 'polite');
  const streamingPoints = node('div', 'pi-chat-points');
  streaming.append(streamingPoints);
  const preview = node('details','pi-chat-preview');
  const summary = node('summary','',t('查看发送内容')), payload = node('div','pi-chat-payload');
  preview.append(summary,payload);
  const status = node('div','pi-chat-status');
  status.setAttribute('role','status');
  const compose = node('div','pi-chat-compose');

  // Slash command menu anchored right above compose box
  const slashMenu = node('div', 'pi-chat-slash-menu');
  slashMenu.setAttribute('role', 'listbox');
  slashMenu.ariaLabel = t('快捷提问指令');
  slashMenu.hidden = true;

  const field = node('textarea','pi-chat-question');
  field.placeholder = t(passage ? '继续提问，或输入 / 快捷指令…' : '输入问题，或键入 / 快捷指令…');
  field.rows = 1;
  field.maxLength = MAX_QUESTION;
  field.ariaLabel = t('输入问题');
  const tools = node('div','pi-chat-tools');
  const clear = button(t('清空对话')), submit = button(t('发送'),'pi-chat-submit');
  const retry = button(t('重新预览'));
  const memory=node('select','pi-chat-memory');
  memory.ariaLabel=t('发送的历史对话');
  memory.append(new Option(t('同范围历史'),'same'),new Option(t('跨范围历史'),'all'),new Option(t('不带历史'),'off'));
  memory.value=archive?.mode??'same';
  let memoryPill: HTMLButtonElement | undefined;
  let memoryTextSpan: HTMLSpanElement | undefined;
  const syncMemoryPill = () => {
    if (!memoryPill || !memoryTextSpan || !archive) return;
    memoryTextSpan.textContent = memoryShortLabel(archive.mode);
    memoryPill.dataset.mode = archive.mode;
    memoryPill.title = memoryPill.ariaLabel = memoryTooltip(archive.mode);
  };
  const setMemoryMode = (next: 'same' | 'all' | 'off') => {
    if (!archive) return;
    archive.mode = next;
    memory.value = next;
    syncMemoryPill();
    archive.modeChanged(next);
    if (!paused && field.value.trim()) schedule();
  };
  memory.onchange = () => {
    setMemoryMode(memory.value as 'same' | 'all' | 'off');
  };
  const slashTrigger = button('', 'pi-chat-tool-icon pi-chat-slash-trigger');
  slashTrigger.title = slashTrigger.ariaLabel = t('快捷提问指令 (/)');
  slashTrigger.append(svgIcon(ICON_SLASH));
  slashTrigger.onmousedown = (event) => {
    event.preventDefault();
    if (job || queued) return;
    if (!slashMenu.hidden) {
      hideSlashMenu();
      return;
    }
    slashDismissedForValue = '';
    if (!field.value.trim().startsWith('/')) {
      field.value = '/';
      autoGrow();
    }
    renderSlashMenu();
    field.focus({ preventScroll: true });
  };
  if (archive) {
    field.value=archive.draft;
    memoryPill = button('', 'pi-chat-memory-pill');
    memoryTextSpan = node('span', 'pi-chat-memory-label');
    memoryPill.append(svgIcon(ICON_MEMORY, 'pi-chat-icon pi-chat-icon-sm'), memoryTextSpan);
    syncMemoryPill();
    memoryPill.onclick = () => {
      if (job || queued) return;
      const idx = MEMORY_ORDER.indexOf(archive.mode);
      const next = MEMORY_ORDER[(idx + 1) % MEMORY_ORDER.length]!;
      setMemoryMode(next);
    };
    tools.append(archive.tools, slashTrigger, memoryPill);
    if (archive.quote) compose.append(archive.quote);
  } else tools.append(clear, slashTrigger);
  tools.append(retry,submit);
  compose.append(slashMenu,field,tools);
  root.append(node('style','',styles),log,refPeek,preview,status,compose);

  let turns: ReadingTurn[] = [];
  let snapshot: {evidence: ChatEvidence; input: PassageInput; config: Preview; context:ChatContext} | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined, controller: AbortController | undefined;
  let thinkingTimer: ReturnType<typeof setInterval> | undefined;
  let job: string | undefined, paused = false, disposed = false;
  let queued=false;
  let slashMatches: readonly ChatSlashCommand[] = [];
  let slashActiveIndex = 0;
  let slashDismissedForValue = '';
  const scopeLabel = archive?.tools.querySelector<HTMLSpanElement>('.pdf-chat-more-label');
  const initialScopeText = scopeLabel?.textContent ?? archive?.tools.textContent ?? '';
  const initialScopeCustom = archive?.tools.dataset.custom ?? 'false';
  let implicitScopeApplied = false;
  const current = () => !disposed && !paused && options.current();
  const outdated = () => t('内容已变化，请重新打开对话。');
  const idle = () => t(archive?.persistent?'Enter 发送 · / 指令 · 本机保存':'Enter 发送 · / 指令');
  const showError = (e: unknown) => localizeErrorMessage(e instanceof Error ? e.message : String(e));
  function setStatus(text: string, tone: 'idle' | 'busy' | 'error' = 'idle') {
    status.textContent = text;
    status.dataset.tone = tone;
  }
  function autoGrow() {
    field.style.height = 'auto';
    const next = Math.min(Math.max(field.scrollHeight, 38), 136);
    field.style.height = `${next}px`;
  }
  function hideRefPeek() {
    refPeek.hidden = true;
  }
  function showRefPeek(anchorEl: HTMLElement, label: string, excerpt: string) {
    if (!excerpt || disposed) { hideRefPeek(); return; }
    refPeekHeader.textContent = label;
    refPeekBody.textContent = excerpt;
    refPeek.hidden = false;
    const rootRect = root.getBoundingClientRect();
    const btnRect = anchorEl.getBoundingClientRect();
    const peekRect = refPeek.getBoundingClientRect();
    const margin = 10;
    const preferTop = btnRect.top - rootRect.top - peekRect.height - 8;
    const top = preferTop >= margin
      ? preferTop
      : Math.min(rootRect.height - peekRect.height - margin, btnRect.bottom - rootRect.top + 8);
    const left = Math.min(
      Math.max(margin, btnRect.left - rootRect.left),
      Math.max(margin, rootRect.width - peekRect.width - margin),
    );
    refPeek.style.top = `${Math.max(margin, top)}px`;
    refPeek.style.left = `${left}px`;
  }
  function hideSlashMenu() {
    slashMatches = [];
    slashMenu.hidden = true;
    slashMenu.replaceChildren();
  }
  function applySlashCommand(cmd: ChatSlashCommand, editOnly: boolean) {
    hideSlashMenu();
    slashDismissedForValue = '';
    field.value = t(cmd.prompt);
    autoGrow();
    if (editOnly) {
      schedule();
      field.focus({ preventScroll: true });
    } else {
      schedule(true);
    }
  }
  function renderSlashMenu() {
    if (job || queued || field.value === slashDismissedForValue) {
      hideSlashMenu();
      return;
    }
    const matches = matchChatSlashCommands(field.value);
    if (!matches.length) {
      hideSlashMenu();
      return;
    }
    slashMatches = matches;
    if (slashActiveIndex >= matches.length) slashActiveIndex = 0;
    slashMenu.replaceChildren();
    matches.forEach((cmd, idx) => {
      const row = button('', 'pi-chat-slash-item');
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', String(idx === slashActiveIndex));
      const copy = node('span', 'pi-chat-slash-copy');
      copy.append(
        node('span', 'pi-chat-slash-title', t(cmd.title)),
        node('span', 'pi-chat-slash-desc', t(cmd.description)),
      );
      const code = node('code', 'pi-chat-slash-cmd', cmd.command);
      row.append(copy, code);
      row.onmousedown = (event) => {
        event.preventDefault();
        applySlashCommand(cmd, event.shiftKey);
      };
      row.onmouseenter = () => {
        slashActiveIndex = idx;
        for (const [i, el] of [...slashMenu.children].entries()) {
          el.setAttribute('aria-selected', String(i === slashActiveIndex));
        }
      };
      slashMenu.append(row);
    });
    slashMenu.hidden = false;
  }
  function updateFollowUps(question: string, points: readonly NoteSummaryPoint[], scope: ReadingScope) {
    const items = suggestChatFollowUps(question, points, scope);
    followUpRow.replaceChildren();
    if (!items.length) {
      followUpRow.hidden = true;
      followUpRow.remove();
      return;
    }
    for (const item of items) {
      const chip = button(t(item.label), 'pi-chat-followup-chip');
      chip.title = t('点击立即追问，按住 Shift 点击仅填入输入框');
      chip.onclick = (event) => {
        if (job || queued) return;
        field.value = t(item.prompt);
        autoGrow();
        if (event.shiftKey) {
          schedule();
          field.focus({ preventScroll: true });
        } else {
          schedule(true);
        }
      };
      followUpRow.append(chip);
    }
    followUpRow.hidden = false;
    log.append(followUpRow);
  }
  function clearThinking() {
    if (thinkingTimer !== undefined) {
      clearInterval(thinkingTimer);
      thinkingTimer = undefined;
    }
    thinking.remove();
  }
  function clearStreaming() {
    streamingPoints.replaceChildren();
    streaming.remove();
  }
  function renderStreaming(partialPoints: readonly string[]) {
    if (!partialPoints.length) return;
    const nearBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 96;
    clearThinking();
    streamingPoints.replaceChildren();
    partialPoints.forEach((text, idx) => {
      const item = node('div', 'pi-chat-point');
      const answer = node('div', 'pi-chat-answer', text);
      if (idx === partialPoints.length - 1) {
        const caret = node('span', 'pi-chat-caret');
        caret.setAttribute('aria-hidden', 'true');
        answer.append(caret);
      }
      item.append(answer);
      streamingPoints.append(item);
    });
    if (!streaming.isConnected) log.append(streaming);
    setStatus(t('正在接收回答…'), 'busy');
    if (nearBottom) log.scrollTop = log.scrollHeight;
  }
  function startThinking() {
    clearThinking();
    followUpRow.hidden = true;
    const started = Date.now();
    thinkingLabel.textContent = t('正在生成回答…');
    log.append(thinking);
    thinkingTimer = setInterval(() => {
      const sec = Math.floor((Date.now() - started) / 1000);
      if (sec >= 2) thinkingLabel.textContent = msg`正在生成回答 · ${sec}s`;
    }, 1000);
  }
  function sync() {
    preview.hidden = !snapshot || !!job;
    if (archive) {
      const implicitPage = options.scope === 'paper' && snapshot?.context.scope === 'page';
      if (scopeLabel) {
        if (implicitPage) {
          scopeLabel.textContent = snapshot!.context.label;
          archive.tools.dataset.custom = 'true';
          implicitScopeApplied = true;
        } else if (implicitScopeApplied) {
          scopeLabel.textContent = initialScopeText;
          archive.tools.dataset.custom = initialScopeCustom;
          implicitScopeApplied = false;
        }
      } else if (implicitPage) {
        archive.tools.textContent = snapshot!.context.label;
        implicitScopeApplied = true;
      } else if (implicitScopeApplied) {
        archive.tools.textContent = initialScopeText;
        implicitScopeApplied = false;
      }
    }
    intro.hidden = !!log.querySelector('.pi-chat-turn') || !!job || !!queued || !!field.value.trim();
    if (followUpRow.childElementCount) followUpRow.hidden = !!job || !!queued;
    field.disabled = !!job;
    memory.disabled = !!job;
    slashTrigger.disabled = !!job || !!queued;
    if (memoryPill) memoryPill.disabled = !!job || !!queued;
    clear.disabled = !turns.length && !archive?.turns.length && !field.value;
    retry.hidden = !!job || !!snapshot || !field.value.trim() || !!controller || !slashMenu.hidden;
    submit.disabled = !job && !snapshot && !controller;
    const setup=snapshot?.config.setupFocus;
    const label=job||queued?t('停止'):setup?t(setup==='api'?'配置 API':'授权接口'):t('发送');
    submit.title=submit.ariaLabel=label;
    submit.textContent=label;
    submit.dataset.action=job||queued?'stop':setup?'setup':'send';
    if (archive) archive.tools.disabled=!!job||queued;
    if (archive?.quote) archive.quote.disabled=!!job||queued;
    archive?.busyChanged(!!job||queued);
    for (const btn of log.querySelectorAll('button')) btn.disabled = !!job || !!queued;
  }
  function stop() {
    queued=false;
    clearTimeout(timer);
    clearThinking();
    clearStreaming();
    hideRefPeek();
    controller?.abort();
    controller = undefined;
    if (job) void send({type:'CANCEL_PASSAGE_EXPLANATION',payload:{requestId:job}}).catch(()=>undefined);
    if (pending.parentElement) {
      field.value=pending.textContent??'';
      autoGrow();
    }
    pending.remove();
    job = undefined;
    snapshot = undefined;
    payload.replaceChildren();
    sync();
  }
  function articleFor(
    question: string,
    points: NoteSummaryPoint[],
    seed: boolean,
    label: string,
    references: (index: number) => Array<{ label: string; excerpt?: string; page?: number }>,
    locate: (index: number, reference: number) => void,
  ) {
    const article = node('div','pi-chat-turn');
    const user=node('div', seed ? 'pi-chat-seed' : 'pi-chat-user', question);
    if (label) user.title=label;
    article.append(user);
    const body = node('div', 'pi-chat-points');
    let firstCitedPage: number | undefined;
    for (const point of points) {
      const item = node('div', 'pi-chat-point');
      const answer = node('div','pi-chat-answer');
      const refs = node('div','pi-chat-refs');
      for (const id of point.sources) {
        const index = Number(id.slice(1))-1;
        const refItems = references(index);
        refItems.forEach((refItem, reference) => {
          if (firstCitedPage === undefined && refItem.page) firstCitedPage = refItem.page;
          const link = button(refItem.label);
          link.onclick = () => {
            hideRefPeek();
            if (!current()) { setStatus(outdated(), 'error'); return; }
            locate(index, reference);
          };
          if (refItem.excerpt) {
            link.addEventListener('mouseenter', () => showRefPeek(link, refItem.label, refItem.excerpt!));
            link.addEventListener('mouseleave', hideRefPeek);
            link.addEventListener('focus', () => showRefPeek(link, refItem.label, refItem.excerpt!));
            link.addEventListener('blur', hideRefPeek);
          }
          refs.append(link);
        });
      }
      item.append(answer);
      if (refs.childElementCount) item.append(refs);
      body.append(item);
      void renderTranslationContent(answer,point.text,true);
    }
    article.append(body);
    if (points.length) {
      const turnActions = node('div', 'pi-chat-turn-actions');
      const copyAnswer = button('', 'pi-chat-turn-action pi-chat-copy-answer');
      copyAnswer.title = copyAnswer.ariaLabel = t('复制回答');
      copyAnswer.append(svgIcon(ICON_COPY));
      let copyTimer = 0;
      copyAnswer.onclick = () => {
        const plain = points.map((p) => normalizeLatexForClipboard(p.text)).join('\n\n');
        void navigator.clipboard.writeText(plain).then(() => {
          window.clearTimeout(copyTimer);
          copyAnswer.dataset.copied = 'true';
          copyAnswer.title = copyAnswer.ariaLabel = t('已复制');
          copyAnswer.replaceChildren(svgIcon(ICON_CHECK));
          copyTimer = window.setTimeout(() => {
            delete copyAnswer.dataset.copied;
            copyAnswer.title = copyAnswer.ariaLabel = t('复制回答');
            copyAnswer.replaceChildren(svgIcon(ICON_COPY));
          }, 1400);
        }).catch(() => undefined);
      };
      turnActions.append(copyAnswer);
      if (archive?.saveNote) {
        const saveNoteBtn = button('', 'pi-chat-turn-action pi-chat-save-note');
        saveNoteBtn.title = saveNoteBtn.ariaLabel = t('将本轮回答存入对应页的 PDF 书签笔记');
        saveNoteBtn.append(svgIcon(ICON_BOOKMARK));
        let noteTimer = 0;
        saveNoteBtn.onclick = () => {
          if (job || queued) return;
          const plain = points.map((p) => normalizeLatexForClipboard(p.text)).join(' ');
          void archive.saveNote!({
            question,
            text: plain,
            ...(firstCitedPage ? { page: firstCitedPage } : {}),
            ...(label ? { label } : {}),
          }).then((ok) => {
            window.clearTimeout(noteTimer);
            saveNoteBtn.dataset.saved = ok ? 'true' : 'false';
            saveNoteBtn.title = saveNoteBtn.ariaLabel = ok ? t('已存笔记') : t('保存失败');
            saveNoteBtn.replaceChildren(svgIcon(ok ? ICON_BOOKMARK_CHECK : ICON_BOOKMARK));
            noteTimer = window.setTimeout(() => {
              delete saveNoteBtn.dataset.saved;
              saveNoteBtn.title = saveNoteBtn.ariaLabel = t('将本轮回答存入对应页的 PDF 书签笔记');
              saveNoteBtn.replaceChildren(svgIcon(ICON_BOOKMARK));
            }, 1600);
          }).catch(() => undefined);
        };
        turnActions.append(saveNoteBtn);
      }
      if (!seed) {
        const regenerate = button('', 'pi-chat-turn-action');
        regenerate.title = regenerate.ariaLabel = t('重新生成');
        regenerate.append(svgIcon(ICON_REFRESH));
        regenerate.onclick = () => {
          if (job || queued) return;
          field.value = question;
          autoGrow();
          schedule(true);
        };
        const editResend = button('', 'pi-chat-turn-action');
        editResend.title = editResend.ariaLabel = t('编辑重发');
        editResend.append(svgIcon(ICON_EDIT));
        editResend.onclick = () => {
          if (job || queued) return;
          field.value = question;
          autoGrow();
          schedule();
          field.focus({ preventScroll: true });
          field.setSelectionRange(field.value.length, field.value.length);
        };
        turnActions.append(regenerate, editResend);
      }
      article.append(turnActions);
    }
    return article;
  }
  function append(question: string, points: NoteSummaryPoint[], evidence: ChatEvidence, seed = false, context=archive?.context(question)) {
    const enrichedRefs = evidence.refs?.map((group, idx) => {
      const source = evidence.input.sources[idx];
      const snippet = compactCitationExcerpt(source?.originalText || source?.translatedText);
      return group.map((ref) => ({ ...ref, ...(snippet && !ref.excerpt ? { excerpt: snippet } : {}) }));
    });
    const article = articleFor(
      question,
      points,
      seed,
      context?.label ?? '',
      (index) => {
        const source = evidence.input.sources[index];
        const snippet = compactCitationExcerpt(source?.originalText || source?.translatedText);
        if (enrichedRefs?.[index]?.length) {
          return enrichedRefs[index]!.map((ref) => ({
            label: ref.label,
            page: ref.page,
            ...(ref.excerpt || snippet ? { excerpt: ref.excerpt || snippet } : {}),
          }));
        }
        const labels = evidence.referenceLabels?.(index) ?? [source?.label ?? ''];
        return labels.map((refLabel) => ({ label: refLabel, ...(snippet ? { excerpt: snippet } : {}) }));
      },
      (index, reference) => evidence.locate(index, reference),
    );
    if (archive && enrichedRefs && context) {
      archive.save({question,points,refs:enrichedRefs,scope:context.scope,key:context.key,label:context.label,seed});
    } else turns.push({question,answer:points.map(p=>p.text).join('\n')});
    intro.hidden = true;
    followUpRow.remove();
    log.append(article);
    if (!seed) updateFollowUps(question, points, context?.scope ?? options.scope);
    if (turns.length > 24) { turns.shift(); log.querySelector('.pi-chat-turn')?.remove(); }
    if (!seed) requestAnimationFrame(()=>{
      if (!article.isConnected || log.hidden) return;
      const top = article.getBoundingClientRect().top-log.getBoundingClientRect().top+log.scrollTop;
      log.scrollTop = Math.min(top,log.scrollHeight-log.clientHeight);
    });
  }
  function restore() {
    if (!archive?.turns.length) return;
    intro.hidden=true;
    const earlier=button(t('加载更早的对话'),'pi-chat-earlier');
    log.append(earlier);
    let end=archive.turns.length;
    const showEarlier=()=>{
      const start=Math.max(0,end-12), height=log.scrollHeight;
      const fragment=document.createDocumentFragment();
      for (const turn of archive.turns.slice(start,end)) {
        fragment.append(articleFor(
          turn.question,
          turn.points,
          !!turn.seed,
          turn.label,
          (i) => (turn.refs[i] ?? []).map((ref) => ({
            label: ref.label,
            page: ref.page,
            ...(ref.excerpt ? { excerpt: ref.excerpt } : {}),
          })),
          (i, j) => archive.locate(turn.refs[i]![j]!),
        ));
      }
      earlier.after(fragment);
      end=start;
      earlier.hidden=!end;
      if (height) log.scrollTop+=log.scrollHeight-height;
    };
    earlier.onclick=showEarlier;
    showEarlier();
    const lastTurn = archive.turns.at(-1);
    if (lastTurn && !lastTurn.seed) {
      updateFollowUps(lastTurn.question, lastTurn.points, lastTurn.scope);
    }
    requestAnimationFrame(()=>{ log.scrollTop=log.scrollHeight; });
  }
  function renderPreview(input: PassageInput) {
    const {history,question} = input.discussion!;
    summary.textContent = msg`查看发送内容 · ${input.sources.length} 段原文 · ${history.length} 轮上下文`;
    payload.replaceChildren();
    if (input.title) payload.append(node('strong','',input.title));
    for (const source of input.sources) {
      payload.append(node('strong','',source.label),node('p','',[source.originalText,source.translatedText].filter(Boolean).join('\n')));
    }
    if (input.terms.length) payload.append(node('p','',input.terms.map(x=>x.source+' → '+x.target).join(' · ')));
    for (const turn of history) payload.append(node('strong','',turn.question),node('p','',turn.answer));
    payload.append(node('strong','',question));
  }
  function schedule(autoSend = false) {
    stop();
    const question = field.value.trim();
    setStatus(idle(), 'idle');
    if (!question || !current()) {
      if (!current()) setStatus(outdated(), 'error');
      return;
    }
    if (!autoSend && matchChatSlashCommands(field.value).length) {
      return;
    }
    if (autoSend) {
      queued = true;
      setStatus(t('正在本地准备上下文…'), 'busy');
    }
    const task = controller = new AbortController();
    const active = () => controller === task && !task.signal.aborted;
    sync();
    timer = setTimeout(async () => {
      try {
        const context=archive?.context(question)??{scope:options.scope,label:'',key:''};
        const prior=archive ? conversationHistory(archive.turns,context.key,archive.mode) : turns;
        const evidence = await options.prepare(question,prior,task.signal,context);
        if (!active()) return;
        if (!current()) throw new Error(outdated());
        const input = readingQuestionInput(evidence.input,context.scope,question,prior);
        if (!validPassageInput(input)) throw new Error(t('本段上下文超出范围，请缩小内容后重试。'));
        const config = await send<Preview>({type:'PREVIEW_PASSAGE_EXPLANATION',payload:{input}});
        if (!active()) return;
        if (!current()) throw new Error(outdated());
        snapshot = {input,config,evidence,context};
        renderPreview(input);
        const modelNotice = config.local
          ? msg`发送至本地模型 ${config.model}（无外发费用）。`
          : msg`发送至 ${config.model}，可能产生费用。`;
        setStatus([evidence.note, modelNotice].filter(Boolean).join(' '), 'idle');
      } catch (e) {
        if (active()) setStatus(showError(e), 'error');
      } finally {
        if (active()) {
          controller=undefined;
          const proceed=queued && snapshot && !snapshot.config.setupFocus && field.value.trim()===question;
          queued=false;
          sync();
          if (proceed) void ask();
        }
      }
    }, autoSend ? 40 : 220);
  }
  async function ask() {
    if (job || queued) { stop(); setStatus(t('已停止，问题已保留。'), 'idle'); field.focus(); return; }
    hideSlashMenu();
    if (!snapshot) {
      if (controller) {
        queued=true;
        setStatus(t('正在本地准备上下文…'), 'busy');
        sync();
      }
      return;
    }
    if (!current()) { stop(); setStatus(outdated(), 'error'); return; }
    const {input,config,evidence,context} = snapshot;
    if (config.setupFocus) {
      await send({type:'OPEN_OPTIONS_PAGE',payload:{focus:config.setupFocus}}).catch(e=>{setStatus(showError(e), 'error')});
      return;
    }
    const requestId = job = crypto.randomUUID();
    pending.textContent=field.value;
    field.value='';
    autoGrow();
    log.append(pending);
    startThinking();
    preview.open = false;
    setStatus(t('正在回答…'), 'busy');
    sync();
    log.scrollTop=log.scrollHeight;
    try {
      const data = await send<{points:NoteSummaryPoint[]}>({type:'GENERATE_PASSAGE_EXPLANATION',
        payload:{input,configuration:config.configuration,requestId}});
      if (job !== requestId) return;
      if (!current()) throw new Error(outdated());
      clearThinking();
      clearStreaming();
      append(input.discussion!.question,data.points,evidence,false,context);
      pending.textContent='';
      setStatus(idle(), 'idle');
    } catch (e) {
      if (job === requestId) setStatus(showError(e), 'error');
    } finally {
      if (job === requestId) { job = undefined; stop(); field.focus({preventScroll:true}); }
    }
  }
  function reset() {
    if (archive?.turns.length && !window.confirm(t('清空这条对话的全部消息？此操作无法撤销。'))) return;
    stop();
    hideSlashMenu();
    turns = [];
    followUpRow.replaceChildren();
    followUpRow.hidden = true;
    log.replaceChildren(intro);
    intro.hidden = false;
    field.value = '';
    autoGrow();
    preview.open = false;
    archive?.clear();
    setStatus(idle(), 'idle');
    sync();
  }
  log.addEventListener('scroll', hideRefPeek, { passive: true });
  field.addEventListener('input', () => {
    if (field.value !== slashDismissedForValue) slashDismissedForValue = '';
    autoGrow();
    renderSlashMenu();
    schedule();
  });
  field.addEventListener('keydown',event=>{
    if (!slashMenu.hidden && slashMatches.length && !event.isComposing && event.keyCode !== 229) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const delta = event.key === 'ArrowDown' ? 1 : -1;
        slashActiveIndex = (slashActiveIndex + delta + slashMatches.length) % slashMatches.length;
        for (const [i, el] of [...slashMenu.children].entries()) {
          el.setAttribute('aria-selected', String(i === slashActiveIndex));
        }
        return;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault();
        const chosen = slashMatches[slashActiveIndex];
        if (chosen) applySlashCommand(chosen, event.shiftKey || event.key === 'Tab');
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        slashDismissedForValue = field.value;
        hideSlashMenu();
        return;
      }
    }
    if (event.key === 'ArrowUp' && !field.value && !event.isComposing && event.keyCode !== 229) {
      const lastQuestion = archive?.turns.filter((item) => !item.seed).at(-1)?.question ?? turns.at(-1)?.question;
      if (lastQuestion) {
        event.preventDefault();
        field.value = lastQuestion;
        autoGrow();
        schedule();
        field.setSelectionRange(field.value.length, field.value.length);
      }
      return;
    }
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.keyCode!==229) {
      event.preventDefault();
      if (!job && !queued && !event.repeat) void ask();
    }
  });
  clear.onclick = () => { reset(); field.focus(); };
  submit.onclick = () => void ask();
  retry.onclick = () => schedule();
  function changed(changes: Record<string,unknown>, area: string) {
    if (area==='local' && (changes.extensionSettings || changes.documentTranslationMemoryV1) || changes.apiKey || changes.apiKeysByProfile) {
      stop();
      setStatus(t('设置或术语已变化，请重新预览。'), 'idle');
    }
  }
  function onRuntimeMessage(message: unknown) {
    if (!job || disposed || paused || !message || typeof message !== 'object') return;
    const msgObj = message as { type?: string; payload?: { requestId?: string; points?: string[] } };
    if (msgObj.type !== 'PASSAGE_EXPLANATION_PROGRESS') return;
    if (msgObj.payload?.requestId !== job || !Array.isArray(msgObj.payload.points)) return;
    renderStreaming(msgObj.payload.points);
  }
  browser.storage.onChanged.addListener(changed);
  browser.runtime?.onMessage?.addListener(onRuntimeMessage);
  if (archive?.turns.length) restore();
  else if (options.seed) append(t('解释本段'),options.seed.points,options.seed,true);
  setStatus(idle(), 'idle');
  autoGrow();
  sync();
  return {
    root,clear,memory,
    busy:()=>!!job||queued,
    draft:()=>field.value,
    resume(focus=true) { paused = false; syncMemoryPill(); autoGrow(); if(focus) field.focus({preventScroll:true}); if (field.value.trim()) schedule(); },
    pause() { paused = true; hideSlashMenu(); stop(); setStatus(idle(), 'idle'); },
    dispose() { disposed = true; hideSlashMenu(); stop(); browser.storage.onChanged.removeListener(changed); browser.runtime?.onMessage?.removeListener(onRuntimeMessage); root.remove(); },
  };
}
