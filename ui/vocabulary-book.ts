import {
  exportVocabularyAnkiTsv,
  exportVocabularyMarkdown,
  listVocabularyEntries,
  vocabularyRecords,
  removeVocabularySource,
  safeWordSourceUrl,
  type VocabularyRecord,
  removeVocabularyEntry,
  vocabularyVersion,
  restoreVocabularyEntry,
  VOCABULARY_BOOK_STORAGE_KEY,
  type VocabularyEntry,
} from '../core/dictionary/vocabulary-repository';
import {
  countDueReviews,
  exportVocabularyObsidianFlashcards,
  formatReviewIntervalDays,
  isReviewDue,
  loadVocabularyReviewMap,
  removeVocabularyReviewRecord,
  saveVocabularyReviewRecord,
  scheduleSm2Review,
  VOCABULARY_REVIEW_STORAGE_KEY,
  type ReviewRating,
  type VocabularyReviewMap,
} from '../core/dictionary/spaced-repetition';
import { localizeErrorMessage, msg, t } from '../core/i18n/ui-language';
import { savedLookupReference } from '../core/dictionary/offline-lexicon';
import { lookupSourceLabel } from './translation-timing';
import {wordSourceHref} from '../core/dictionary/vocabulary-reading';
import {showUndoNotice} from './action-feedback';
import {layoutTaskDialog} from './task-dialog';
import {reuseReadingSource} from './reading-source-link';
import {openVocabularyTerm} from './vocabulary-term';
import { speakLocalLookup } from './local-speech';

function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const sourceId = (record: VocabularyRecord) => record.sourceId ?? 'first';

function recordMatches(record: VocabularyRecord, query: string): boolean {
  return [record.word, record.meaning, record.pronunciation, record.partOfSpeech, record.contextSentence,
    record.sourceTitle, safeWordSourceUrl(record.sourceUrl)]
    .some(value => value?.toLocaleLowerCase().includes(query));
}

function confirmWordRemoval(entry: VocabularyEntry, count: number): Promise<boolean> {
  return new Promise(resolve => {
    const dialog = document.createElement('dialog');
    dialog.className = 'citation-export-dialog';
    dialog.id = 'vocabulary-remove-dialog';
    const heading = document.createElement('h2');
    heading.id = 'vocabulary-remove-title';
    dialog.setAttribute('aria-labelledby',heading.id);
    heading.textContent = msg`移除“${entry.word}”？`;
    const detail = document.createElement('p');
    detail.textContent = msg`将移除整个词条和 ${count} 个出处。笔记和本文术语保留。`;
    const actions = document.createElement('div');
    actions.className = 'support-task-actions';
    const cancel = document.createElement('button');
    const confirm = document.createElement('button');
    cancel.type = confirm.type = 'button';
    cancel.textContent = t('取消');
    cancel.autofocus = true;
    confirm.textContent = t('移除整个词条');
    confirm.className = 'danger-text';
    cancel.addEventListener('click', () => dialog.close());
    confirm.addEventListener('click', () => dialog.close('remove'));
    actions.append(cancel,confirm);
    layoutTaskDialog(dialog,heading,[detail],actions);
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(dialog.returnValue === 'remove');
    }, {once:true});
    document.body.append(dialog);
    dialog.showModal();
  });
}

interface VocabularyBookController {
  refresh: () => Promise<void>;
  reveal: (id:string) => Promise<void>;
}

export function bindVocabularyBookLibrary(openNote:(entry:VocabularyEntry,onClose:()=>void)=>Promise<void>): VocabularyBookController {
  const panel = document.querySelector<HTMLDetailsElement>('#vocabulary-book-library');
  const countBadge = document.querySelector<HTMLElement>('#vocabulary-book-count');
  const searchInput = document.querySelector<HTMLInputElement>('#vocabulary-book-search');
  const reviewToggleBtn = document.querySelector<HTMLButtonElement>('#vocabulary-review-toggle');
  const reviewSummaryEl = document.querySelector<HTMLElement>('#vocabulary-review-summary');
  const reviewDueTextEl = document.querySelector<HTMLElement>('#vocabulary-review-due-text');
  const reviewDueOnlyBtn = document.querySelector<HTMLButtonElement>('#vocabulary-review-due-only');
  const exportAnkiBtn = document.querySelector<HTMLButtonElement>('#export-vocabulary-anki');
  const exportObsidianBtn = document.querySelector<HTMLButtonElement>('#export-vocabulary-obsidian');
  const exportMarkdownBtn = document.querySelector<HTMLButtonElement>('#export-vocabulary-markdown');
  const statusEl = document.querySelector<HTMLElement>('#vocabulary-book-status');
  const listEl = document.querySelector<HTMLElement>('#vocabulary-book-list');

  if (!panel || !countBadge || !searchInput || !exportAnkiBtn || !exportMarkdownBtn || !statusEl || !listEl) {
    return { refresh: async () => undefined, reveal: async () => undefined };
  }

  let allEntries: VocabularyEntry[] = [];
  let reviewMap: VocabularyReviewMap = {};
  let revision=0;
  let readFailed=false;
  let limit=40;
  const selected = new Map<string,string>();
  const rowWithKey = (key:string) => [...listEl.querySelectorAll<HTMLElement>('.vocabulary-book-item')]
    .find(node => node.dataset.vocabularyKey === key);
  const notice=(message:string,error=false)=>{
    statusEl.hidden=false;
    statusEl.classList.toggle('error',error);
    statusEl.textContent=localizeErrorMessage(message);
  };

  let reviewMode = false;
  let dueOnly = false;

  const filteredEntries = (): VocabularyEntry[] => {
    const query = searchInput.value.trim().toLocaleLowerCase();
    let list = query
      ? allEntries.filter(entry => vocabularyRecords(entry).some(record => recordMatches(record,query)))
      : allEntries;
    if (reviewMode && dueOnly) {
      const now = Date.now();
      list = list.filter(entry => isReviewDue(reviewMap[entry.key], now));
    }
    return list;
  };

  if (reviewToggleBtn) {
    reviewToggleBtn.addEventListener('click', () => {
      reviewMode = !reviewMode;
      if (!reviewMode) dueOnly = false;
      panel.dataset.reviewMode = reviewMode ? 'blur' : 'off';
      reviewToggleBtn.setAttribute('aria-pressed', String(reviewMode));
      reviewDueOnlyBtn?.setAttribute('aria-pressed', String(dueOnly));
      renderList();
    });
  }
  if (reviewDueOnlyBtn) {
    reviewDueOnlyBtn.addEventListener('click', () => {
      dueOnly = !dueOnly;
      reviewDueOnlyBtn.setAttribute('aria-pressed', String(dueOnly));
      renderList();
    });
  }
  listEl.addEventListener('click', (event) => {
    if (!reviewMode) return;
    const meaning = (event.target as Element | null)?.closest<HTMLElement>('.vocabulary-book-meaning');
    if (!meaning) return;
    if (meaning.dataset.revealed === 'true') delete meaning.dataset.revealed;
    else meaning.dataset.revealed = 'true';
  });

  const renderList = (): void => {
    countBadge.hidden = allEntries.length === 0;
    countBadge.textContent = allEntries.length ? String(allEntries.length) : '';
    const visible = filteredEntries();
    const now = Date.now();
    const dueCount = countDueReviews(allEntries.map(item => item.key), reviewMap, now);
    if (reviewToggleBtn) reviewToggleBtn.disabled = readFailed || allEntries.length === 0;
    if (reviewSummaryEl && reviewDueTextEl) {
      reviewSummaryEl.hidden = !reviewMode || readFailed || allEntries.length === 0;
      reviewDueTextEl.textContent = dueCount > 0
        ? msg`今日待复习 ${dueCount} / ${allEntries.length} 词（SM-2 遗忘曲线）`
        : msg`全部 ${allEntries.length} 词已完成今日复习`;
    }
    exportAnkiBtn.disabled = readFailed || visible.length === 0;
    if (exportObsidianBtn) exportObsidianBtn.disabled = readFailed || visible.length === 0;
    exportMarkdownBtn.disabled = readFailed || visible.length === 0;

    listEl.replaceChildren();
    if (readFailed) {
      const retry=document.createElement('button');
      retry.type='button';retry.className='text-button';retry.textContent=t('重试读取');
      retry.addEventListener('click',()=>{retry.disabled=true;void refresh()});
      listEl.append(retry);
      return;
    }
    if(!panel.open)return;
    if (!allEntries.length) {
      const empty = document.createElement('div');
      empty.className = 'vocabulary-book-empty';
      const title = document.createElement('p');
      title.textContent = t('还没有收藏生词。');
      empty.append(title);
      listEl.append(empty);
      return;
    }

    if (!visible.length) {
      const empty = document.createElement('div');
      empty.className = 'vocabulary-book-empty';
      const title = document.createElement('p');
      title.textContent = t('没有匹配的生词。');
      empty.append(title);
      listEl.append(empty);
      return;
    }

    const canSpeak =
      typeof globalThis.speechSynthesis !== 'undefined' &&
      typeof SpeechSynthesisUtterance !== 'undefined';

    const query = searchInput.value.trim().toLocaleLowerCase();
    for (const group of visible.slice(0,limit)) {
      const records = vocabularyRecords(group);
      const choice = selected.get(group.key);
      const entry = records.find(record => sourceId(record) === choice)
        ?? (query ? records.find(record => recordMatches(record,query)) : undefined)
        ?? records.find(record => record.origin) ?? records[0]!;
      const row = document.createElement('article');
      row.className = 'vocabulary-book-item';
      row.dataset.vocabularyKey = entry.key;

      const main = document.createElement('div');
      main.className = 'vocabulary-book-main';

      const head = document.createElement('div');
      head.className = 'vocabulary-book-head';
      const wordEl = document.createElement('strong');
      wordEl.className = 'vocabulary-book-word';
      wordEl.textContent = entry.word;
      head.append(wordEl);

      const reference = savedLookupReference(entry);
      if (reference) {
        const hint = document.createElement('span');
        hint.className = 'vocabulary-book-phonetic';
        hint.textContent = lookupSourceLabel({lookupLemma:reference.lemma});
        head.append(hint);
      } else if (entry.pronunciation) {
        const phonetic = document.createElement('span');
        phonetic.className = 'vocabulary-book-phonetic';
        phonetic.textContent = entry.pronunciation;
        head.append(phonetic);
      }
      if (!reference && entry.partOfSpeech) {
        const pos = document.createElement('span');
        pos.className = 'vocabulary-book-pos';
        pos.textContent = entry.partOfSpeech;
        head.append(pos);
      }
      if (records.length > 1) {
        const chooser = document.createElement('select');
        chooser.className = 'vocabulary-source-choice';
        chooser.setAttribute('aria-label', msg`切换“${group.word}”的出处`);
        const locations = records.filter(item => item.origin);
        let index = 0;
        for (const record of records) {
          const option = document.createElement('option');
          option.value = sourceId(record);
          option.textContent = record.origin ? msg`出处 ${++index} / ${locations.length}` : t('首次收藏');
          option.selected = record === entry;
          chooser.append(option);
        }
        chooser.addEventListener('change', () => {
          selected.set(group.key,chooser.value);
          const top = row.getBoundingClientRect().top;
          renderList();
          const next = rowWithKey(group.key);
          next?.querySelector<HTMLSelectElement>('.vocabulary-source-choice')?.focus({preventScroll:true});
          if (next) window.scrollBy({top:next.getBoundingClientRect().top-top,behavior:'instant'});
        });
        head.append(chooser);
      }
      main.append(head);

      const meaning = document.createElement('p');
      meaning.className = 'vocabulary-book-meaning';
      meaning.textContent = entry.meaning;
      main.append(meaning);

      if (reviewMode) {
        const currentReview = reviewMap[entry.key];
        const due = isReviewDue(currentReview, now);
        const scheduleBadge = document.createElement('span');
        scheduleBadge.className = `vocabulary-review-badge${due ? ' is-due' : ''}`;
        if (due) {
          scheduleBadge.textContent = t('待复习');
        } else if (currentReview) {
          const remainingMs = Math.max(0, currentReview.nextReviewAt - now);
          if (remainingMs < 60 * 60 * 1000) {
            const minsLeft = Math.max(1, Math.ceil(remainingMs / (60 * 1000)));
            scheduleBadge.textContent = msg`${minsLeft} 分钟后重测`;
          } else {
            const daysLeft = Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
            scheduleBadge.textContent = msg`${formatReviewIntervalDays(daysLeft)}后复习`;
          }
        }
        head.append(scheduleBadge);

        const ratings = document.createElement('div');
        ratings.className = 'vocabulary-review-ratings';
        ratings.setAttribute('role', 'group');
        ratings.setAttribute('aria-label', msg`标记“${entry.word}”的记忆程度`);
        const choices: Array<{ rating: ReviewRating; label: string }> = [
          { rating: 'again', label: t('忘记') },
          { rating: 'hard', label: t('模糊') },
          { rating: 'good', label: t('认识') },
        ];
        for (const choice of choices) {
          const preview = scheduleSm2Review(currentReview, choice.rating, now);
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `vocabulary-rate-btn rate-${choice.rating}`;
          btn.textContent = `${choice.label} · ${formatReviewIntervalDays(preview.intervalDays)}`;
          btn.addEventListener('click', () => {
            const nextState = scheduleSm2Review(reviewMap[entry.key], choice.rating, Date.now());
            reviewMap = { ...reviewMap, [entry.key]: nextState };
            void saveVocabularyReviewRecord(entry.key, nextState).catch(() => undefined);
            renderList();
          });
          ratings.append(btn);
        }
        main.append(ratings);
      }

      if(entry.contextSentence) {
        const context=document.createElement('p');
        context.className='vocabulary-book-context';
        context.textContent=entry.contextSentence;
        main.append(context);
      }
      const href=wordSourceHref(entry);
      if(href||entry.sourceTitle){
        const source=document.createElement(href?'a':'div');
        source.className='vocabulary-book-source';
        const title=document.createElement('span');
        const page=entry.origin?.kind==='pdf'?entry.origin.anchor.pageNumber:undefined;
        title.textContent=entry.sourceTitle||t('原文');
        source.append(title);
        if(source instanceof HTMLAnchorElement && href){
          source.href=href;source.target='_blank';source.rel='noopener noreferrer';
          const label=title.textContent+(page?msg` · 第 ${page} 页`:'');
          source.title=msg`返回原文：${label}`;
          source.setAttribute('aria-label',source.title);
          const open=document.createElement('small');
          open.textContent=page?msg`第 ${page} 页 · 返回原文`:t('返回原文');
          source.append(open);
          reuseReadingSource(source);
        }
        main.append(source);
      }

      const actions=document.createElement('div');
      actions.className='vocabulary-book-actions';
      const more=document.createElement('details'),toggle=document.createElement('summary'),menu=document.createElement('div');
      more.className='library-menu';toggle.dataset.piIcon='more';toggle.textContent='···';
      toggle.title=toggle.ariaLabel=msg`${entry.word} 的更多操作`;
      menu.className='library-actions';more.append(toggle,menu);
      const action=(name:string,run:()=>void,container:HTMLElement=menu)=>{
        const button=document.createElement('button');
        button.type='button';button.textContent=t(name);
        button.addEventListener('click',()=>{more.open=false;run()});
        container.append(button);
        return button;
      };
      if(entry.origin){
        action('写笔记',()=>{
          const scroll=window.scrollY;
          const restore=()=>{
            panel.open=true;
            const row=[...listEl.querySelectorAll<HTMLElement>('.vocabulary-book-item')].find(node=>node.dataset.vocabularyKey===entry.key);
            (row?.querySelector<HTMLElement>('.vocabulary-book-actions > button')??searchInput).focus({preventScroll:true});
            window.scrollTo({top:scroll,behavior:'instant'});
          };
          void openNote(entry,restore).catch(error=>notice(error instanceof Error?error.message:t('读取摘录失败，原记录未改变。'),true));
        },actions);
      }
      if(entry.documentId&&entry.targetLanguage){
        action('设为本文术语',()=>openVocabularyTerm(entry,toggle,notice));
      }
      if(canSpeak) {
        const feedback=document.createElement('small');
        feedback.setAttribute('role','status');
        feedback.hidden=true;
        action('朗读',()=>{
          feedback.hidden=speakLocalLookup(entry.word);
          feedback.textContent=feedback.hidden?'':t('未找到可用的本机语音');
        },entry.origin?menu:actions);
        main.append(feedback);
      }
      const removeItem = async (onlySource:boolean) => {
        const version = await vocabularyVersion(group);
        const sourceCount = records.filter(item => item.origin).length;
        if (!onlySource && records.length > 1 && !await confirmWordRemoval(group,sourceCount)) {
          toggle.focus({preventScroll:true});
          return;
        }
        let receipt: string | undefined;
        const previousReview = onlySource ? undefined : reviewMap[group.key];
        if (onlySource) {
          if (!entry.origin || !entry.sourceId) throw new Error(t('词条已在其他窗口更新，请重新核对。'));
          receipt = await removeVocabularySource(group.key,entry.sourceId,version);
        } else if (!await removeVocabularyEntry(group.key,version)) {
          await refresh();
          return;
        } else if (previousReview) {
          reviewMap = await removeVocabularyReviewRecord(group.key).catch(() => reviewMap);
        }
        selected.delete(group.key);
        showUndoNotice(onlySource ? t('已移除此处') : msg`已从生词本移除“${entry.word}”。`,async()=>{
          await restoreVocabularyEntry(group,receipt);
          if (previousReview) {
            reviewMap = await saveVocabularyReviewRecord(group.key, previousReview).catch(() => reviewMap);
          }
          selected.set(group.key,sourceId(entry));
          await refresh();
          rowWithKey(group.key)?.querySelector('summary')?.focus({preventScroll:true});
        });
        await refresh();
        searchInput.focus({preventScroll:true});
      };
      const removal = (label:string,onlySource:boolean) => {
        const remove = action(label, () => {
          remove.disabled=true;
          void removeItem(onlySource).catch(error=>{
            notice(error instanceof Error?error.message:t('移除失败，请重试。'),true);
          }).finally(()=>{remove.disabled=false});
        });
        remove.className='danger-text';
      };
      if (records.length > 1 && entry.origin) removal('移除此处',true);
      removal(records.length > 1 ? '移除整个词条' : '移除',false);
      actions.append(more);
      row.append(main,actions);
      listEl.append(row);
    }
    if(visible.length>limit){
      const next=document.createElement('button');next.type='button';next.className='text-button';next.textContent=t('显示更多');
      next.addEventListener('click',()=>{
        const index=limit;limit+=40;renderList();
        listEl.querySelectorAll<HTMLElement>('.vocabulary-book-item')[index]?.querySelector('summary')?.focus();
      });
      listEl.append(next);
    }
  };

  const refresh = async (): Promise<void> => {
    const current=++revision;
    try{
      const [entries, reviews]=await Promise.all([listVocabularyEntries(), loadVocabularyReviewMap()]);
      if(current!==revision)return;
      allEntries=entries;
      reviewMap=reviews;
      if(readFailed){statusEl.hidden=true;statusEl.textContent=''}
      readFailed=false;
    }catch(error){
      if(current!==revision)return;
      readFailed=true;
      notice(error instanceof Error?error.message:t('生词本读取失败，请重试。'),true);
    }
    renderList();
  };

  searchInput.addEventListener('input', () => {
    limit=40;
    selected.clear();
    if(!readFailed){statusEl.hidden = true;statusEl.textContent = '';}
    renderList();
  });

  exportAnkiBtn.addEventListener('click', () => {
    const target = filteredEntries();
    if (!target.length) return;
    downloadTextFile(
      'pi-translator-vocabulary-anki.tsv',
      exportVocabularyAnkiTsv(target),
      'text/tab-separated-values;charset=utf-8',
    );
    statusEl.hidden = false;
    statusEl.textContent = msg`已导出 ${target.length} 条 Anki 生词卡片（.tsv）。`;
  });

  exportObsidianBtn?.addEventListener('click', () => {
    const target = filteredEntries();
    if (!target.length) return;
    downloadTextFile(
      'pi-translator-obsidian-flashcards.md',
      exportVocabularyObsidianFlashcards(target),
      'text/markdown;charset=utf-8',
    );
    statusEl.hidden = false;
    statusEl.textContent = msg`已导出 ${target.length} 条 Obsidian 闪卡（含 #flashcards 标签）。`;
  });

  exportMarkdownBtn.addEventListener('click', () => {
    const target = filteredEntries();
    if (!target.length) return;
    downloadTextFile(
      'pi-translator-vocabulary.md',
      exportVocabularyMarkdown(target),
      'text/markdown;charset=utf-8',
    );
    statusEl.hidden = false;
    statusEl.textContent = msg`已导出 ${target.length} 条生词 Markdown。`;
  });

  panel.addEventListener('toggle', () => {
    if (panel.open) void refresh();
  });

  browser.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && (VOCABULARY_BOOK_STORAGE_KEY in changes || VOCABULARY_REVIEW_STORAGE_KEY in changes)) {
      void refresh();
    }
  });

  async function reveal(id:string): Promise<void> {
    if (!panel || !searchInput || !listEl) return;
    const initial = searchInput.value;
    await refresh();
    if (readFailed || searchInput.value !== initial) return;
    if (id === 'book') {
      panel.open=true;
      panel.scrollIntoView({block:'start'});
      searchInput.focus({preventScroll:true});
      return;
    }
    const snapshot = allEntries;
    let match: VocabularyEntry | undefined;
    if (id.length === 36) {
      match = snapshot.find(group => vocabularyRecords(group).some(record => record.sourceId === id));
    } else {
      // Quick lookups may predate source IDs. Check opaque versions locally in
      // small groups without putting search text or page URLs in the address bar.
      for (let i = 0; i < snapshot.length && !match; i += 32) {
        const batch = snapshot.slice(i,i+32);
        const index = (await Promise.all(batch.map(vocabularyVersion))).indexOf(id);
        if (index >= 0) match = batch[index];
      }
    }
    if (searchInput.value !== initial) return;
    panel.open=true;
    if (!match || snapshot !== allEntries) {
      notice(t('词条已在其他窗口更新，请重新核对。'),true);
      searchInput.focus();
      return;
    }
    searchInput.value=match.word;
    selected.set(match.key,id.length===36 ? id : sourceId(match));
    limit=Math.max(40,filteredEntries().indexOf(match)+1);
    renderList();
    panel.scrollIntoView({block:'start'});
    const item=rowWithKey(match.key);
    item?.scrollIntoView({block:'nearest'});
    searchInput.focus({preventScroll:true});
  }

  void refresh();
  return { refresh, reveal };
}
