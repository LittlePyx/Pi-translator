import {t,msg,localizeErrorMessage} from '../core/i18n/ui-language';
import {validPassageInput,type PassageExplanationAngle,type PassageInput} from '../core/content/passage-explanation';
import type {TranslateResult} from '../core/translation/types';
import type {NoteSummaryPoint} from '../core/content/note-summary';
import type {RuntimeMessage,RuntimeResponse} from '../core/messaging/messages';
import {layoutTaskDialog} from './task-dialog';
import {renderTranslationContent} from './translation-content';
import styles from './note-summary.css?inline';
import passageStyles from './passage-explanation.css?inline';
import { passageSources, type PassagePlan } from './passage-sources';
import { createReadingChat, type PassageDiscussion } from './reading-chat';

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
interface Session {
  key: string;
  resume(): void;
  dispose(): void;
  isCurrent(): boolean;
}
interface Preview {
  configuration: string;
  model: string;
  language: string;
  setupFocus?: 'api' | 'api-permission';
}
interface Result {
  points: NoteSummaryPoint[];
  configuration: string;
}
const sessions = new WeakMap<HTMLElement | ShadowRoot, Session>();
const MAX_RESULTS = 12;

export function clearPassageExplanation(host: HTMLElement | ShadowRoot = document.body) {
  sessions.get(host)?.dispose();
}

export function openPassageExplanation(baseInput: PassageInput, options: {
  host?: HTMLElement | ShadowRoot;
  isCurrent: () => boolean;
  plan?: PassagePlan;
  discuss?: (source: PassageDiscussion) => void;
}): void {
  const { plan } = options;
  const host = options.host ?? document.body;
  const key = plan?.key ?? JSON.stringify(withAngle(baseInput, 'general'));
  const existing = sessions.get(host);
  if (existing?.key === key && existing.isCurrent()) { existing.resume(); return; }
  existing?.dispose();

  const origin = host instanceof ShadowRoot ? host.activeElement : document.activeElement;
  const dialog = document.createElement('dialog');
  dialog.className = 'pi-note-summary pi-passage-explanation';
  dialog.ariaLabel = t('解释本段');
  const style = document.createElement('style');
  style.textContent = styles + '\n' + passageStyles;
  const title = document.createElement('h2'), angleBar = document.createElement('div');
  const range = document.createElement('details'), summary = document.createElement('summary');
  const content = document.createElement('div'), status = document.createElement('p');
  const result = document.createElement('section'), resultNote = document.createElement('p');
  const actions = document.createElement('div'), close = document.createElement('button');
  const refresh = document.createElement('button'), copyBtn = document.createElement('button'), generate = document.createElement('button');
  title.textContent = t('解释本段');
  angleBar.className = 'passage-angle-bar';
  angleBar.role = 'group';
  angleBar.ariaLabel = t('解释视角');
  const angleChips = new Map<PassageExplanationAngle, HTMLButtonElement>();
  for (const [value, label] of ANGLE_OPTIONS) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'passage-angle-chip';
    chip.dataset.passageAngle = value;
    chip.textContent = t(label);
    chip.addEventListener('click', () => {
      if (busy || value === angle) return;
      angle = value;
      changeInput();
    });
    angleBar.append(chip);
    angleChips.set(value, chip);
  }
  summary.textContent = t('查看发送内容');
  range.append(summary, content);
  status.role = 'status';
  resultNote.className = 'note-summary-snapshot';
  actions.className = 'note-summary-actions';
  close.type = copyBtn.type = generate.type = refresh.type = 'button';
  copyBtn.textContent = t('复制解释');
  const follow = document.createElement('button');
  follow.type = 'button';
  follow.textContent = t('追问本段');
  follow.className = 'passage-follow-up';
  let inlineChat: ReturnType<typeof createReadingChat> | undefined;
  generate.className = 'primary';
  refresh.textContent = t('重新预览');
  actions.append(close, copyBtn, follow, refresh, generate);
  const sources = plan && passageSources(plan, baseInput.sources[0]!.originalText, summary, changeInput, locate);
  const heading = document.createElement('div');
  heading.className = 'passage-heading';
  const back = document.createElement('button');
  back.type = 'button';
  back.textContent = t('← 返回解释');
  back.hidden = true;
  heading.append(title, angleBar, back);
  const body = [...(sources ? [sources.container] : []), range, resultNote, result];
  layoutTaskDialog(dialog, heading, body, actions, status);
  dialog.append(style);
  host.append(dialog);

  // s1, s2, s3 have meaning only inside one ordered selection. Never display
  // or copy a cached point using labels from another selection.
  const results = new Map<string, Result>();
  let angle: PassageExplanationAngle = baseInput.angle ?? 'general';
  let resolve = plan?.resolve;
  const selection = () => sources?.selection() ?? [];
  const cacheKey = () => JSON.stringify([angle, selection(), sources?.includeTerms()]);
  const buildInput = () => {
    const next = withAngle(resolve ? resolve(selection()) : baseInput, angle);
    sources?.updateTermCount(next.terms.length);
    return sources && !sources.includeTerms() ? { ...next, terms: [] } : next;
  };
  let input = buildInput(), answer: Result | undefined, preview: Preview | undefined;
  let busy = false, loading = false, disposed = false, dirty = false, stale = false;
  let requestId: string | undefined, epoch = 0, forgetReturn: (() => void) | undefined;
  const current = () => !disposed && options.isCurrent();
  const outdated = () => t('本段或上下文已变化，请从当前段落重新打开解释。');
  const send = async <T>(message: RuntimeMessage) => {
    const response = await browser.runtime.sendMessage(message) as RuntimeResponse<T>;
    if (!response.ok) throw new Error(response.error.message);
    return response.data;
  };
  function renderInput() {
    content.replaceChildren();
    if (input.terms.length) {
      const p = document.createElement('p');
      p.className = 'passage-terms';
      p.textContent = input.terms.map(term => `${term.source} → ${term.target}`).join(' · ');
      content.append(p);
    }
    if (input.title) {
      const p = document.createElement('p');
      p.className = 'passage-paper-title';
      p.textContent = input.title;
      content.append(p);
    }
    for (const source of input.sources) {
      const heading = document.createElement('strong'), p = document.createElement('p');
      heading.textContent = source.label;
      p.className = 'passage-preview';
      p.textContent = [source.originalText, source.translatedText].filter(Boolean).join('\n\n');
      content.append(heading, p);
    }
  }
  function referenceLabels(ids: readonly string[], original: PassageInput, index: number) {
    // One passage can contain multiple printed rows. Preserve the user's
    // ability to choose the precise one in both the explanation and chat.
    const refs = plan?.choices.find(c=>c.id===ids[index-1])?.references;
    return refs && refs.length>1 ? refs.map(ref=>ref.label) : [original.sources[index]!.label];
  }
  function renderStreamingPoints(partialPoints: readonly string[]) {
    if (!partialPoints.length || (inlineChat && result.contains(inlineChat.root))) return;
    result.replaceChildren();
    partialPoints.forEach((text, idx) => {
      const article = document.createElement('article');
      article.className = 'passage-streaming-point';
      const p = document.createElement('p');
      p.textContent = text;
      if (idx === partialPoints.length - 1) {
        const caret = document.createElement('span');
        caret.className = 'passage-stream-caret';
        caret.setAttribute('aria-hidden', 'true');
        p.append(caret);
      }
      article.append(p);
      result.append(article);
    });
    status.textContent = t('正在接收解释…');
  }
  function onProgressMessage(message: unknown) {
    if (!busy || !requestId || disposed || !message || typeof message !== 'object') return;
    const msgObj = message as { type?: string; payload?: { requestId?: string; points?: string[] } };
    if (msgObj.type !== 'PASSAGE_EXPLANATION_PROGRESS') return;
    if (msgObj.payload?.requestId !== requestId || !Array.isArray(msgObj.payload.points)) return;
    renderStreamingPoints(msgObj.payload.points);
  }
  function renderPoints() {
    result.replaceChildren();
    const ids = selection();
    for (const point of answer?.points ?? []) {
      const article = document.createElement('article'), p = document.createElement('p'), links = document.createElement('div');
      void renderTranslationContent(p, point.text, true);
      links.className = 'note-summary-sources';
      for (const id of point.sources) {
        const index = Number(id.slice(1)) - 1, source = input.sources[index];
        if (!source) continue;
        const block = ids[index - 1];
        referenceLabels(ids,input,index).forEach((label, refIndex) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = label;
          button.addEventListener('click', () => {
            if (!current()) { status.textContent = outdated(); return; }
            if (plan) locate(block, refIndex);
            else { range.open = true; content.scrollIntoView({ block: 'nearest' }); }
          });
          links.append(button);
        });
      }
      article.append(p, links);
      result.append(article);
    }
  }
  function sync() {
    const chatting = !!inlineChat && result.contains(inlineChat.root);
    dialog.toggleAttribute('data-follow-up', chatting);
    back.hidden = !chatting;
    title.hidden = angleBar.hidden = chatting;
    if (chatting && close.parentElement !== heading) heading.append(close);
    if (!chatting && close.parentElement !== actions) actions.prepend(close);
    for (const [value, chip] of angleChips) {
      chip.setAttribute('aria-pressed', String(value === angle));
      chip.disabled = busy;
    }
    sources?.setBusy(busy);
    if (!chatting) for (const control of result.querySelectorAll('button')) control.disabled = busy;
    copyBtn.hidden = !answer;
    follow.hidden = !answer || stale || chatting || !preview;
    follow.disabled = busy || loading || !current();
    copyBtn.disabled = busy;
    generate.hidden = Boolean(answer && (!stale || !preview));
    generate.textContent = preview?.setupFocus
      ? t(preview.setupFocus === 'api' ? '配置 API' : '授权接口')
      : t(answer ? '更新解释' : '生成解释');
    generate.disabled = busy || loading || !preview || !current() || Boolean(answer && !stale);
    refresh.hidden = Boolean(preview) || loading;
    refresh.disabled = busy;
    resultNote.hidden = !answer || !stale;
    resultNote.textContent = t('先前解释 · 上下文或设置已变化，请核对后更新。');
    close.textContent = busy ? t('取消生成') : t('关闭');
  }
  function changeInput() {
    if (busy || disposed) return;
    inlineChat?.dispose();
    inlineChat = undefined;
    input = buildInput();
    answer = results.get(cacheKey());
    stale = Boolean(answer && dirty);
    renderInput();
    renderPoints();
    void load();
  }
  async function load() {
    const revision = ++epoch;
    preview = undefined;
    loading = true;
    status.textContent = '';
    sync();
    try {
      if (!current()) throw new Error(outdated());
      if (plan && dirty) {
        const next = await plan.refresh();
        if (disposed || revision !== epoch) return;
        if (!current()) throw new Error(outdated());
        resolve = next;
        input = buildInput();
        renderInput();
      }
      if (!validPassageInput(input)) throw new Error('本段上下文超出范围，请缩小内容后重试。');
      const next = await send<Preview>({ type:'PREVIEW_PASSAGE_EXPLANATION', payload:{ input } });
      if (disposed || revision !== epoch) return;
      if (!current()) throw new Error(outdated());
      stale = Boolean(answer && answer.configuration !== next.configuration);
      preview = next;
      dirty = false;
      status.textContent = answer && !stale ? t('已复用本次阅读中的解释。')
        : next.setupFocus
          ? t(next.setupFocus === 'api' ? '请先配置文字翻译接口的 API Key。' : '当前文字接口尚未授权，请在设置中完成配置。')
          : msg`生成时向 ${next.model} 发送所选文字，可能产生费用。`;
    } catch (error) {
      if (!disposed && revision === epoch) {
        if (answer) stale = true;
        status.textContent = localizeErrorMessage(error instanceof Error ? error.message : String(error));
      }
    } finally {
      if (revision === epoch) { loading = false; sync(); }
    }
  }
  const cancel = () => {
    const wasBusy = busy;
    epoch++;
    if (requestId) {
      void send({ type:'CANCEL_PASSAGE_EXPLANATION', payload:{ requestId } }).catch(() => undefined);
      requestId = undefined;
    }
    busy = loading = false;
    if (wasBusy && !(inlineChat && result.contains(inlineChat.root))) {
      renderPoints();
    }
  };
  function changed(changes: Record<string, unknown>, area: string) {
    if (!(area === 'local' && (changes.extensionSettings || changes.documentTranslationMemoryV1) ||
          changes.apiKey || changes.apiKeysByProfile)) return;
    cancel();
    preview = undefined;
    if (inlineChat) { inlineChat.dispose(); inlineChat = undefined; renderPoints(); }
    dirty = true;
    stale = Boolean(answer);
    status.textContent = t(answer ? '设置或术语已变化，先前解释保留；请重新预览后更新。' : '设置或术语已变化，请重新预览。');
    sync();
  }
  function resume() {
    if (!current()) { dispose(); return; }
    if (dialog.open) return;
    forgetReturn?.();
    dialog.showModal();
    if (inlineChat && result.contains(inlineChat.root)) inlineChat.resume();
    else close.focus({ preventScroll:true });
    sources?.resume();
    void load();
  }
  function dismiss() {
    cancel();
    inlineChat?.pause();
    sources?.pause();
    dialog.close();
    if (origin instanceof HTMLElement && origin.isConnected) origin.focus({ preventScroll:true });
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    forgetReturn?.();
    cancel();
    sources?.pause();
    results.clear();
    inlineChat?.dispose();
    browser.storage.onChanged.removeListener(changed);
    browser.runtime?.onMessage?.removeListener(onProgressMessage);
    window.removeEventListener('pagehide', dispose);
    dialog.remove();
    sessions.delete(host);
  }
  function locate(id: string | undefined, reference: number, fromChat = false) {
    if (!plan || busy || (!dialog.open && !fromChat)) return;
    if (!current()) { status.textContent = outdated(); return; }
    const focus = document.activeElement;
    const scroller = dialog.querySelector<HTMLElement>('.pi-task-body')!;
    const scroll = scroller.scrollTop;
    if (dialog.open) dismiss();
    let cleanup: (() => void) | undefined;
    const forget = () => { forgetReturn = undefined; cleanup?.(); };
    forgetReturn = forget;
    plan.locate(id, reference, {
      kind:'passage',
      onCancel: fn => { cleanup = fn; },
      resume() {
        if (forgetReturn !== forget || disposed) return;
        resume();
        if (!dialog.open) return;
        if (focus instanceof HTMLElement && dialog.contains(focus)) focus.focus({ preventScroll:true });
        scroller.scrollTop = scroll;
      },
    });
  }
  browser.storage.onChanged.addListener(changed);
  browser.runtime?.onMessage?.addListener(onProgressMessage);
  window.addEventListener('pagehide', dispose, { once:true });
  refresh.addEventListener('click', () => { if (!busy && !loading) void load(); });
  back.onclick = () => {
    inlineChat?.pause();
    renderPoints();
    sync();
    follow.focus({preventScroll:true});
  };
  follow.addEventListener('click', () => {
    if (!current() || !answer || !preview || stale || busy || loading) return;
    const ids = selection(), original = input;
    const seed: PassageDiscussion = {
      input: original, points: answer.points, current: () => current() && input === original && !dirty,
      ...(plan?.references ? {refs:plan.references(ids,original)} : {}),
      referenceLabels: index => referenceLabels(ids,original,index),
      locate(index,reference=0) {
        if (plan) locate(ids[index-1],reference,true);
        else { range.open = true; content.scrollIntoView({block:'nearest'}); }
      },
    };
    if (options.discuss) {
      dismiss();
      options.discuss(seed);
      return;
    }
    range.open = false;
    inlineChat ??= createReadingChat({scope:'passage',current:seed.current,seed,prepare:async()=>seed});
    result.replaceChildren(inlineChat.root);
    inlineChat.resume();
    sync();
  });
  close.addEventListener('click', dismiss);
  dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
  copyBtn.addEventListener('click', () => {
    if (!answer || !navigator.clipboard?.writeText) return;
    const revision = epoch;
    const lines = answer.points.map(point => {
      const labels = point.sources.map(id => input.sources[Number(id.slice(1)) - 1]?.label).filter(Boolean).join('、');
      return labels ? `- ${point.text}（${labels}）` : `- ${point.text}`;
    });
    void navigator.clipboard.writeText(lines.join('\n')).then(() => {
      if (revision === epoch) status.textContent = t('解释已复制到剪贴板。');
    }).catch(() => {
      if (revision === epoch) status.textContent = t('复制失败，请重试。');
    });
  });
  generate.addEventListener('click', async () => {
    if (busy || loading || !preview || !dialog.open || answer && !stale) return;
    if (!current()) { status.textContent = outdated(); sync(); return; }
    if (preview.setupFocus) {
      const ticket = epoch;
      void send({type:'OPEN_OPTIONS_PAGE', payload:{focus:preview.setupFocus}}).catch(error => {
        if (!disposed && ticket === epoch) status.textContent = localizeErrorMessage(error.message);
      });
      return;
    }
    const revision = ++epoch, configuration = preview.configuration, requested = cacheKey();
    busy = true;
    requestId = crypto.randomUUID();
    sync();
    status.textContent = t('正在解释，可随时取消…');
    try {
      const data = await send<{ points: NoteSummaryPoint[] }>({
        type:'GENERATE_PASSAGE_EXPLANATION', payload:{ input, requestId, configuration },
      });
      if (disposed || revision !== epoch) return;
      if (!current()) throw new Error(outdated());
      answer = { points:data.points, configuration };
      stale = false;
      results.delete(requested);
      results.set(requested, answer);
      if (results.size > MAX_RESULTS) results.delete(results.keys().next().value!);
      renderPoints();
      range.open = false;
      sources?.collapse();
      status.textContent = t('AI 解释已生成，原译文未改变。');
    } catch (error) {
      if (!disposed && revision === epoch) {
        renderPoints();
        status.textContent = localizeErrorMessage(error instanceof Error ? error.message : String(error));
      }
    } finally {
      if (!disposed && revision === epoch) { busy = false; requestId = undefined; sync(); }
    }
  });
  renderInput();
  sessions.set(host, { key, resume, dispose, isCurrent: current });
  resume();
}
