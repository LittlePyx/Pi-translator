import { lookupOfflineWord } from '../core/dictionary/offline-lexicon';
import { t, msg } from '../core/i18n/ui-language';
import { isLikelyTargetLanguage } from '../core/language/target-language';
import {
  isSupportedTargetLanguage,
  supportedTargetLanguageLabel,
  type SupportedTargetLanguage,
} from '../core/language/supported-target-languages';
import type { QuickTranslateTextResponse, RuntimeMessage } from '../core/messaging/messages';
import { translationErrorMessage, type SettingsFocus } from '../core/messaging/user-facing-error';
import type { LexicalLookup } from '../core/translation/types';
import { normalizeLatexForClipboard } from './latex-copy';
import { normalizedSpeechLanguage, selectLocalSpeechVoice } from './local-speech';
import { renderTranslationContent } from './translation-content';

export interface QuickLookupBoxOptions {
  host: HTMLElement;
  getTargetLanguage: () => SupportedTargetLanguage;
  onOpenSettings: (focus?: SettingsFocus) => void;
  onSaveVocabularyWord?: (entry: {
    word: string;
    pronunciation?: string;
    partOfSpeech?: string;
    meaning: string;
  }) => Promise<boolean>;
  isVocabularyWordSaved?: (word: string) => Promise<boolean>;
}

const QUICK_LOOKUP_STYLE_ID = 'pi-quick-lookup-style';
const QUICK_LOOKUP_CSS = `
.quick-lookup-host { display:grid; gap:6px; margin:8px 0 0; min-width:0; }
.pi-quick-lookup-form { display:flex; align-items:center; gap:5px; min-width:0; padding:3px 4px 3px 9px; border:1px solid var(--pi-line); border-radius:var(--pi-radius); background:var(--pi-subtle); transition:border-color .14s ease,background-color .14s ease; }
.pi-quick-lookup-form:focus-within { border-color:var(--pi-focus); background:var(--pi-surface); }
.pi-quick-lookup-input { flex:1 1 0%; width:auto; min-width:48px; min-height:28px; height:28px; margin:0; padding:0; border:0!important; outline:none!important; box-shadow:none!important; background:transparent!important; color:var(--pi-text); font:12.5px/1.4 var(--pi-font); }
.pi-quick-lookup-input::placeholder { color:var(--pi-muted); }
.pi-quick-lookup-submit { flex:0 0 auto; width:auto; min-height:26px; padding:3px 9px; border:1px solid var(--pi-line); border-radius:calc(var(--pi-radius) - 2px); color:var(--pi-text); background:var(--pi-surface); font-size:11.5px; font-weight:550; cursor:pointer; white-space:nowrap; }
.pi-quick-lookup-submit:hover:not(:disabled) { border-color:var(--pi-primary); color:var(--pi-primary); }
.pi-quick-lookup-result { display:grid; gap:6px; min-width:0; padding:9px 10px; border:1px solid var(--pi-line); border-radius:var(--pi-radius); background:var(--pi-surface); font-size:12.5px; line-height:1.55; }
.pi-quick-lookup-result[hidden] { display:none; }
.pi-quick-lookup-head { display:flex; flex-wrap:wrap; align-items:center; gap:6px; min-width:0; color:var(--pi-muted); font-size:11px; }
.pi-quick-lookup-badge { display:inline-flex; align-items:center; padding:1px 6px; border-radius:999px; background:var(--pi-subtle); color:var(--pi-primary); font-weight:600; font-size:10.5px; }
.pi-quick-lookup-phonetic { font-family:ui-sans-serif,system-ui,-apple-system,sans-serif; color:var(--pi-muted); }
.pi-quick-lookup-pos { color:var(--pi-text); font-weight:600; }
.pi-quick-lookup-body { min-width:0; color:var(--pi-text); overflow-wrap:anywhere; white-space:pre-wrap; max-height:180px; overflow:auto; }
.pi-quick-lookup-senses { display:grid; gap:3px; margin:0; padding:0; list-style:none; font-size:11.5px; color:var(--pi-muted); }
.pi-quick-lookup-senses b { color:var(--pi-text); margin-right:4px; }
.pi-quick-lookup-actions { display:flex; flex-wrap:wrap; align-items:center; gap:6px; padding-top:4px; border-top:1px solid var(--pi-line); }
.pi-quick-lookup-actions button { width:auto; min-height:25px; padding:2px 8px; border:1px solid var(--pi-line); border-radius:calc(var(--pi-radius) - 2px); background:transparent; color:var(--pi-muted); font-size:11px; cursor:pointer; }
.pi-quick-lookup-actions button:hover { color:var(--pi-text); background:var(--pi-subtle); }
.pi-quick-lookup-actions .pi-quick-lookup-hint { margin-left:auto; color:var(--pi-muted); font-size:10.5px; }
.pi-quick-lookup-error { color:var(--pi-danger, #b4233b); font-size:12px; }
`;

function ensureQuickLookupStyle(doc: Document): void {
  if (doc.getElementById(QUICK_LOOKUP_STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = QUICK_LOOKUP_STYLE_ID;
  style.textContent = QUICK_LOOKUP_CSS;
  doc.head.append(style);
}

export function bindQuickLookupBox(options: QuickLookupBoxOptions): {
  refreshPreview: () => void;
  focus: () => void;
} {
  const doc = options.host.ownerDocument;
  ensureQuickLookupStyle(doc);

  const form = doc.createElement('form');
  form.className = 'pi-quick-lookup-form';
  const input = doc.createElement('input');
  input.id = 'quick-lookup-input';
  input.className = 'pi-quick-lookup-input';
  input.type = 'search';
  input.maxLength = 2000;
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.placeholder = t('输入单词或句子查词 / 互译…');
  input.ariaLabel = t('输入单词或句子查词与互译');

  const submit = doc.createElement('button');
  submit.id = 'quick-lookup-submit';
  submit.className = 'pi-quick-lookup-submit';
  submit.type = 'submit';
  submit.textContent = t('翻译');

  const panel = doc.createElement('div');
  panel.id = 'quick-lookup-result';
  panel.className = 'pi-quick-lookup-result';
  panel.hidden = true;
  panel.setAttribute('aria-live', 'polite');

  form.append(input, submit);
  options.host.replaceChildren(form, panel);

  let activeEpoch = 0;

  function speakWord(word: string): void {
    const synth = globalThis.speechSynthesis;
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(word);
    utterance.lang = normalizedSpeechLanguage('en') ?? 'en-US';
    const voice = selectLocalSpeechVoice(synth.getVoices(), 'en');
    if (voice) utterance.voice = voice;
    synth.speak(utterance);
  }

  function renderLexicalCard(input: {
    sourceWord: string;
    primaryMeaning: string;
    lexical?: LexicalLookup;
    badge: string;
    hint?: string;
    showSetupButton?: boolean;
  }): void {
    panel.hidden = false;
    panel.replaceChildren();

    const head = doc.createElement('div');
    head.className = 'pi-quick-lookup-head';
    const badge = doc.createElement('span');
    badge.className = 'pi-quick-lookup-badge';
    badge.textContent = input.badge;
    head.append(badge);

    if (input.lexical?.pronunciation) {
      const phonetic = doc.createElement('span');
      phonetic.className = 'pi-quick-lookup-phonetic';
      phonetic.textContent = input.lexical.pronunciation;
      head.append(phonetic);
    }
    if (input.lexical?.partOfSpeech) {
      const pos = doc.createElement('span');
      pos.className = 'pi-quick-lookup-pos';
      pos.textContent = input.lexical.partOfSpeech;
      head.append(pos);
    }
    panel.append(head);

    const body = doc.createElement('div');
    body.className = 'pi-quick-lookup-body';
    void renderTranslationContent(body, input.primaryMeaning, true);
    panel.append(body);

    if (input.lexical?.senses.length && input.lexical.senses.length > 1) {
      const list = doc.createElement('ul');
      list.className = 'pi-quick-lookup-senses';
      for (const sense of input.lexical.senses.slice(0, 3)) {
        const li = doc.createElement('li');
        if (sense.partOfSpeech) {
          const b = doc.createElement('b');
          b.textContent = sense.partOfSpeech;
          li.append(b);
        }
        li.append(doc.createTextNode(sense.meaning));
        list.append(li);
      }
      panel.append(list);
    }

    const actions = doc.createElement('div');
    actions.className = 'pi-quick-lookup-actions';

    const copy = doc.createElement('button');
    copy.type = 'button';
    copy.className = 'pi-quick-lookup-copy';
    copy.textContent = t('复制');
    copy.addEventListener('click', () => {
      void navigator.clipboard.writeText(normalizeLatexForClipboard(input.primaryMeaning)).then(() => {
        copy.textContent = t('已复制');
        setTimeout(() => {
          copy.textContent = t('复制');
        }, 1500);
      }).catch(() => undefined);
    });
    actions.append(copy);

    if (/^[A-Za-z][A-Za-z'-]{0,40}$/u.test(input.sourceWord)) {
      const speak = doc.createElement('button');
      speak.type = 'button';
      speak.textContent = t('朗读');
      speak.addEventListener('click', () => speakWord(input.sourceWord));
      actions.append(speak);
    }

    const isVocabCandidate =
      Boolean(input.lexical) ||
      (/^[A-Za-z][A-Za-z0-9' -]{0,47}$/u.test(input.sourceWord) &&
        input.sourceWord.trim().split(/\s+/u).length <= 4);
    if (options.onSaveVocabularyWord && isVocabCandidate) {
      const vocabBtn = doc.createElement('button');
      vocabBtn.type = 'button';
      vocabBtn.className = 'pi-quick-lookup-vocab';
      vocabBtn.textContent = t('☆ 生词本');
      void options.isVocabularyWordSaved?.(input.sourceWord).then((saved) => {
        if (saved) vocabBtn.textContent = t('★ 已收藏');
      }).catch(() => undefined);
      vocabBtn.addEventListener('click', () => {
        vocabBtn.disabled = true;
        void options.onSaveVocabularyWord!({
          word: input.sourceWord,
          ...(input.lexical?.pronunciation ? { pronunciation: input.lexical.pronunciation } : {}),
          ...(input.lexical?.partOfSpeech ? { partOfSpeech: input.lexical.partOfSpeech } : {}),
          meaning: input.primaryMeaning,
        }).then((saved) => {
          vocabBtn.textContent = saved ? t('★ 已收藏') : t('☆ 生词本');
        }).finally(() => {
          vocabBtn.disabled = false;
        });
      });
      actions.append(vocabBtn);
    }

    if (input.showSetupButton) {
      const setup = doc.createElement('button');
      setup.type = 'button';
      setup.textContent = t('配置 API');
      setup.addEventListener('click', () => options.onOpenSettings('api'));
      actions.append(setup);
    }

    if (input.hint) {
      const hint = doc.createElement('span');
      hint.className = 'pi-quick-lookup-hint';
      hint.textContent = input.hint;
      actions.append(hint);
    }
    panel.append(actions);
  }

  function refreshPreview(): void {
    const raw = input.value.trim();
    if (!raw) {
      activeEpoch += 1;
      panel.hidden = true;
      panel.replaceChildren();
      return;
    }
    const configuredTarget = options.getTargetLanguage();
    const effectiveTarget: SupportedTargetLanguage = isLikelyTargetLanguage(raw, configuredTarget)
      ? (configuredTarget === 'en' ? 'zh-CN' : 'en')
      : configuredTarget;
    const offline = lookupOfflineWord(raw, effectiveTarget);
    if (offline) {
      renderLexicalCard({
        sourceWord: raw,
        primaryMeaning: offline.primaryMeaning,
        lexical: offline.lexicalLookup,
        badge: t('本地秒查'),
        hint: t('回车请求 AI 精译'),
      });
    }
  }

  async function runTranslate(): Promise<void> {
    const raw = input.value.trim();
    if (!raw) {
      refreshPreview();
      return;
    }
    const epoch = ++activeEpoch;
    const requestedTarget = isSupportedTargetLanguage(options.getTargetLanguage())
      ? options.getTargetLanguage()
      : 'zh-CN';
    submit.disabled = true;
    if (panel.hidden) {
      panel.hidden = false;
      panel.textContent = t('正在翻译…');
    }
    try {
      const response = (await browser.runtime.sendMessage({
        type: 'QUICK_TRANSLATE_TEXT',
        payload: {
          requestId: crypto.randomUUID(),
          text: raw,
          targetLanguage: requestedTarget,
        },
      } satisfies RuntimeMessage)) as QuickTranslateTextResponse;
      if (epoch !== activeEpoch) return;
      if (!response.ok) {
        panel.hidden = false;
        panel.replaceChildren();
        const err = doc.createElement('div');
        err.className = 'pi-quick-lookup-error';
        err.textContent = translationErrorMessage(response.error.code, response.error.message);
        panel.append(err);
        if (response.error.code === 'NO_API_KEY' || response.error.code === 'API_PERMISSION_REQUIRED') {
          const actions = doc.createElement('div');
          actions.className = 'pi-quick-lookup-actions';
          const setup = doc.createElement('button');
          setup.type = 'button';
          setup.textContent = t('配置 API');
          setup.addEventListener('click', () => options.onOpenSettings('api'));
          actions.append(setup);
          panel.append(actions);
        }
        return;
      }
      const { result, effectiveTargetLanguage, autoReversed } = response.data;
      const badge = result.offlineFallback
        ? t('本地词表')
        : autoReversed
          ? msg`自动互译 → ${supportedTargetLanguageLabel(effectiveTargetLanguage)}`
          : supportedTargetLanguageLabel(effectiveTargetLanguage);
      renderLexicalCard({
        sourceWord: raw,
        primaryMeaning: result.translatedText,
        ...(result.lexicalLookup ? { lexical: result.lexicalLookup } : {}),
        badge,
        showSetupButton: Boolean(result.offlineFallback),
        ...(result.offlineFallback ? { hint: t('未配置 API') } : {}),
      });
    } catch (error) {
      if (epoch !== activeEpoch) return;
      panel.hidden = false;
      panel.replaceChildren();
      const err = doc.createElement('div');
      err.className = 'pi-quick-lookup-error';
      err.textContent = error instanceof Error ? error.message : t('翻译失败，请重试。');
      panel.append(err);
    } finally {
      if (epoch === activeEpoch) submit.disabled = false;
    }
  }

  input.addEventListener('input', refreshPreview);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void runTranslate();
  });

  return {
    refreshPreview,
    focus: () => input.focus(),
  };
}
