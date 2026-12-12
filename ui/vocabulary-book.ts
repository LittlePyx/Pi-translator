import {
  exportVocabularyAnkiTsv,
  exportVocabularyMarkdown,
  listVocabularyEntries,
  removeVocabularyEntry,
  VOCABULARY_BOOK_STORAGE_KEY,
  type VocabularyEntry,
} from '../core/dictionary/vocabulary-repository';
import { localizeErrorMessage, msg, t } from '../core/i18n/ui-language';
import { normalizedSpeechLanguage, selectLocalSpeechVoice } from './local-speech';

function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function bindVocabularyBookLibrary(): { refresh: () => Promise<void> } {
  const panel = document.querySelector<HTMLDetailsElement>('#vocabulary-book-library');
  const countBadge = document.querySelector<HTMLElement>('#vocabulary-book-count');
  const searchInput = document.querySelector<HTMLInputElement>('#vocabulary-book-search');
  const exportAnkiBtn = document.querySelector<HTMLButtonElement>('#export-vocabulary-anki');
  const exportMarkdownBtn = document.querySelector<HTMLButtonElement>('#export-vocabulary-markdown');
  const statusEl = document.querySelector<HTMLElement>('#vocabulary-book-status');
  const listEl = document.querySelector<HTMLElement>('#vocabulary-book-list');

  if (!panel || !countBadge || !searchInput || !exportAnkiBtn || !exportMarkdownBtn || !statusEl || !listEl) {
    return { refresh: async () => undefined };
  }

  let allEntries: VocabularyEntry[] = [];

  const filteredEntries = (): VocabularyEntry[] => {
    const query = searchInput.value.trim().toLocaleLowerCase();
    if (!query) return allEntries;
    return allEntries.filter((entry) =>
      [entry.word, entry.meaning, entry.pronunciation ?? '', entry.partOfSpeech ?? '', entry.contextSentence ?? '', entry.sourceTitle ?? '']
        .some((field) => field.toLocaleLowerCase().includes(query)),
    );
  };

  const speakWord = (word: string): void => {
    const synth = globalThis.speechSynthesis;
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(word);
    utterance.lang = normalizedSpeechLanguage('en') ?? 'en-US';
    const voice = selectLocalSpeechVoice(synth.getVoices(), 'en');
    if (voice) utterance.voice = voice;
    synth.speak(utterance);
  };

  const renderList = (): void => {
    countBadge.hidden = allEntries.length === 0;
    countBadge.textContent = allEntries.length ? String(allEntries.length) : '';
    exportAnkiBtn.disabled = allEntries.length === 0;
    exportMarkdownBtn.disabled = allEntries.length === 0;

    listEl.replaceChildren();
    const visible = filteredEntries();
    if (!allEntries.length) {
      const empty = document.createElement('div');
      empty.className = 'vocabulary-book-empty';
      const title = document.createElement('p');
      title.textContent = t('还没有收藏生词。');
      const hint = document.createElement('p');
      hint.textContent = t('在划词释义卡、翻译侧栏或快捷查词框点击“生词本”，即可收入此处并一键导出 Anki 卡片。');
      empty.append(title, hint);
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

    for (const entry of visible) {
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

      if (entry.pronunciation) {
        const phonetic = document.createElement('span');
        phonetic.className = 'vocabulary-book-phonetic';
        phonetic.textContent = entry.pronunciation;
        head.append(phonetic);
      }
      if (entry.partOfSpeech) {
        const pos = document.createElement('span');
        pos.className = 'vocabulary-book-pos';
        pos.textContent = entry.partOfSpeech;
        head.append(pos);
      }
      main.append(head);

      const meaning = document.createElement('p');
      meaning.className = 'vocabulary-book-meaning';
      meaning.textContent = entry.meaning;
      main.append(meaning);

      if (entry.contextSentence || entry.sourceTitle) {
        const meta = document.createElement('small');
        meta.className = 'vocabulary-book-meta';
        meta.textContent = [entry.contextSentence, entry.sourceTitle].filter(Boolean).join(' · ');
        main.append(meta);
      }

      const actions = document.createElement('div');
      actions.className = 'vocabulary-book-actions';
      if (canSpeak) {
        const speak = document.createElement('button');
        speak.type = 'button';
        speak.textContent = t('朗读');
        speak.addEventListener('click', () => speakWord(entry.word));
        actions.append(speak);
      }
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'danger-text';
      remove.textContent = t('移除');
      remove.addEventListener('click', () => {
        remove.disabled = true;
        void removeVocabularyEntry(entry.key)
          .then(async () => {
            await refresh();
            statusEl.hidden = false;
            statusEl.textContent = msg`已从生词本移除“${entry.word}”。`;
          })
          .catch((error: unknown) => {
            remove.disabled = false;
            statusEl.hidden = false;
            statusEl.textContent = localizeErrorMessage(
              error instanceof Error ? error.message : t('移除失败，请重试。'),
            );
          });
      });
      actions.append(remove);

      row.append(main, actions);
      listEl.append(row);
    }
  };

  const refresh = async (): Promise<void> => {
    allEntries = await listVocabularyEntries();
    renderList();
  };

  searchInput.addEventListener('input', () => {
    statusEl.hidden = true;
    statusEl.textContent = '';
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
    if (area === 'local' && VOCABULARY_BOOK_STORAGE_KEY in changes) {
      void refresh();
    }
  });

  void refresh();
  return { refresh };
}
