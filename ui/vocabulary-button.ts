import type { SaveVocabularyInput, VocabularyStatus } from '../core/dictionary/vocabulary-repository';
import type { RuntimeMessage, RuntimeResponse } from '../core/messaging/messages';
import { t, msg, localizeErrorMessage } from '../core/i18n/ui-language';

type Request = Extract<RuntimeMessage, {type:'GET_VOCABULARY_STATUS'|'SET_VOCABULARY_SAVED'|'PREVIEW_VOCABULARY_SOURCE'}>;
async function request(message: Request): Promise<VocabularyStatus> {
  const reply = await browser.runtime.sendMessage(message) as RuntimeResponse<VocabularyStatus> | undefined;
  if (!reply?.ok) throw new Error(reply?.error.message || t('无法访问生词本，请重试。'));
  return reply.data;
}

const bindings = new WeakMap<HTMLButtonElement, () => void>();

export function releaseVocabularyButton(button: HTMLButtonElement): void {
  bindings.get(button)?.();
  bindings.delete(button);
  button.removeAttribute('aria-expanded');
  button.onclick = null;
}

export function dismissVocabularyChoices(root: Document | ShadowRoot): boolean {
  const opener = root.querySelector<HTMLButtonElement>('[data-vocabulary-open]');
  if (!opener) return false;
  bindings.get(opener)?.();
  opener.focus({preventScroll:true});
  return true;
}

const STAR_ICON_PATH = 'M12 2.8l2.85 5.77 6.37.93-4.61 4.49 1.09 6.35L12 17.34l-5.7 3 1.09-6.35-4.61-4.49 6.37-.93L12 2.8Z';
function renderStarIcon(button: HTMLButtonElement, filled: boolean): void {
  const svg = button.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'pi-vocab-star-icon');
  const path = button.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', STAR_ICON_PATH);
  if (filled) path.setAttribute('fill', 'currentColor');
  svg.append(path);
  button.replaceChildren(svg);
}

/** One click saves a new word. A saved star can only reveal or add a source.
 * The first read contains no quote. Only an intentional click obtains one. */
export function bindVocabularyButton(
  button: HTMLButtonElement,
  input: SaveVocabularyInput,
  feedback?: (message:string, error:boolean)=>void,
  source?: () => Promise<Partial<SaveVocabularyInput>>,
  onSaved?: () => void,
): void {
  releaseVocabularyButton(button);
  let choices: HTMLElement | undefined;
  const dismiss = () => {
    choices?.remove();
    choices = undefined;
    delete button.dataset.vocabularyOpen;
    if (button.hasAttribute('aria-expanded')) button.setAttribute('aria-expanded','false');
  };
  bindings.set(button, dismiss);
  const current = () => bindings.get(button) === dismiss && button.isConnected;
  let status: VocabularyStatus | undefined;
  const iconOnly = button.dataset.iconOnly === 'true';
  const display = (next: VocabularyStatus) => {
    status = next;
    if (iconOnly && !next.full) {
      renderStarIcon(button, next.saved);
    } else {
      button.textContent = next.saved ? t('★ 已收藏') : next.full ? t('生词本已满') : t('☆ 生词本');
    }
    button.classList.toggle('active',next.saved);
    button.setAttribute('aria-pressed',String(next.saved));
    button.title = next.saved
      ? source ? t('已收藏，查看或补充出处') : t('在生词本中查看')
      : next.full ? t('生词本已满，打开生词本整理') : t('收藏到生词本');
    button.setAttribute('aria-label',button.title);
    if (next.saved && source) button.setAttribute('aria-expanded', String(Boolean(choices)));
    else button.removeAttribute('aria-expanded');
  };
  const failed = (e: unknown) => {
    if (!current()) return;
    dismiss();
    status = undefined;
    const message=localizeErrorMessage(e instanceof Error ? e.message : t('无法访问生词本，请重试。'));
    button.removeAttribute('aria-expanded');
    button.textContent=t('重试读取');
    button.title=message;
    button.setAttribute('aria-label',button.textContent);
    button.removeAttribute('aria-pressed');
    button.classList.remove('active');
    feedback?.(message,true);
  };
  const read = async () => {
    const next = await request({type:'GET_VOCABULARY_STATUS',payload:{word:input.word}});
    if (current()) {
      display(next);
      if (next.saved) onSaved?.();
    }
    return next;
  };
  const capture = async (): Promise<SaveVocabularyInput> => ({
    ...input, ...(await source?.()), word:input.word.trim(), meaning:input.meaning.trim().slice(0,600),
  });
  const run = async (action: () => Promise<void>) => {
    if (!current() || button.disabled) return;
    button.disabled=true;
    try { await action(); } catch(e) { failed(e); }
    finally { if(current()) button.disabled=false; }
  };
  const openBook = async (info: VocabularyStatus) => {
    const vocabulary = info.full ? 'book' : info.sourceId ?? info.version;
    if (!vocabulary || !current()) return;
    const response = await browser.runtime.sendMessage({
      type:'OPEN_OPTIONS_PAGE', payload:{focus:'storage',vocabulary},
    } satisfies RuntimeMessage) as RuntimeResponse<{opened:boolean}> | undefined;
    if (!response?.ok) throw new Error(t('无法访问生词本，请重试。'));
  };
  const save = async (entry: SaveVocabularyInput, version?: string) => {
    if (!current()) return;
    let next: VocabularyStatus;
    try {
      next = await request({
        type:'SET_VOCABULARY_SAVED',payload:{entry,saved:true,...(version ? {version} : {})},
      });
    } catch (error) {
      if (!current()) return;
      // A rejected write can mean a changed version or a full book. Reconcile
      // the star without attempting another write or collecting another quote.
      dismiss();
      await read();
      if (current()) feedback?.(localizeErrorMessage(error instanceof Error ? error.message : t('无法访问生词本，请重试。')),true);
      return;
    }
    if (!current()) return;
    dismiss();
    display(next);
    feedback?.(version ? t('已补充出处') : t('已加入生词本'),false);
  };
  const showChoices = (entry: SaveVocabularyInput, info: VocabularyStatus) => {
    const group = document.createElement('div');
    choices = group;
    group.className='pi-vocabulary-choices';
    group.setAttribute('role','group');
    group.setAttribute('aria-label', t('生词本'));
    const action = (label:string, task:()=>Promise<void>) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.textContent = label;
      item.onclick = () => {
        if (group !== choices || button.disabled) return;
        for (const control of group.querySelectorAll('button')) control.disabled=true;
        void run(task).finally(() => {
          if (current() && !choices) button.focus({preventScroll:true});
        });
      };
      group.append(item);
    };
    if (info.canAppend && info.version) {
      action(t('收藏此处'), async () => {
        const next = await capture();
        if (!current() || group !== choices) return;
        if (!next.origin || next.sourceUrl !== entry.sourceUrl || next.documentId !== entry.documentId ||
            JSON.stringify(next.origin) !== JSON.stringify(entry.origin)) {
          throw new Error(t('原文位置已变化，请重新划词。'));
        }
        await save(next, info.version);
      });
    } else if (info.sourceId) {
      const label = document.createElement('span');
      label.textContent = info.previousMeaning ? msg`此处已收藏 · ${info.previousMeaning}` : t('此处已收藏');
      group.append(label);
    }
    action(t('查看生词本'),async()=>{ dismiss(); await openBook(info); });
    const head = button.closest('.lexical-head, .lexical-meta') ?? button;
    head.after(group);
    button.dataset.vocabularyOpen='';
    button.setAttribute('aria-expanded','true');
    group.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      dismiss();
      button.focus({preventScroll:true});
    });
    const first = group.querySelector('button');
    first?.focus({preventScroll:true});
    first?.scrollIntoView({block:'nearest', container:'nearest'} as ScrollIntoViewOptions);
  };
  button.hidden = !input.word.trim() || input.word.trim().length>120 || !input.meaning.trim();
  button.onclick=null;
  if (button.hidden) return;
  if (iconOnly) renderStarIcon(button, false);
  else button.textContent=t('☆ 生词本');
  button.removeAttribute('aria-pressed');
  button.classList.remove('active');
  button.disabled=true;
  void read().catch(failed).finally(()=>{ if (current()) button.disabled=false; });
  button.onclick=() => {
    if (choices) { dismiss(); return; }
    void run(async () => {
      if (!status) { await read(); if (current()) feedback?.('',false); return; }
      if (status.full) {
        const latest = await read();
        if (latest.full) await openBook(latest);
        return;
      }
      if (!status.saved) { await save(await capture()); return; }
      if (!source) { await openBook(await read()); return; }
      const entry = await capture();
      if (!current()) return;
      const info = await request({type:'PREVIEW_VOCABULARY_SOURCE',payload:{entry}});
      if (!current()) return;
      display(info);
      if (!info.saved) {
        feedback?.(t('词条已在其他窗口更新，请重新核对。'),true);
        return;
      }
      showChoices(entry, info);
    });
  };
}
