import { msg, t } from '../core/i18n/ui-language';
import type { SettingsFocus } from '../core/messaging/user-facing-error';
import { validateImageFormulaResult } from '../core/translation/formula-output-validation';
import {
  ACADEMIC_ENGLISH_LATEX_POLISH_INSTRUCTION,
  OVERLEAF_WRITING_ACTIONS,
} from '../core/translation/overleaf-academic-writing';
import type {
  ScopedGlossaryTerm,
  TranslateResult,
  TranslationRevisionKind,
  TranslationRevisionScope,
  TranslationStyle,
} from '../core/translation/types';
import {
  normalizeFormulaLatexForClipboard,
  normalizeLatexForClipboard,
} from './latex-copy';

export type OverlayButtonFactory = (
  text: string,
  className: string,
  title?: string,
) => HTMLButtonElement;

export interface OverlayAdjustmentPayload {
  kind: Exclude<TranslationRevisionKind, 'manual'>;
  label: string;
  instruction: string;
  scope: TranslationRevisionScope;
  targetLanguage?: string;
  style?: TranslationStyle;
  contentMode?: 'auto' | 'plain' | 'latex';
  omitPreviousTranslation?: boolean;
}

export function normalizeResultForPresentation(
  result: TranslateResult,
  normalizeFormulaPresentation: boolean,
): TranslateResult {
  if (result.sourceKind !== 'image-region' && !normalizeFormulaPresentation) return result;
  const normalized: TranslateResult = {
    ...result,
    originalText: normalizeLatexForClipboard(result.originalText),
    translatedText: normalizeLatexForClipboard(result.translatedText),
    ...(result.formulaLatex
      ? { formulaLatex: result.formulaLatex.map(normalizeFormulaLatexForClipboard) }
      : {}),
    ...(result.alignedSegments
      ? {
          alignedSegments: result.alignedSegments.map((segment) => ({
            ...segment,
            originalText: normalizeLatexForClipboard(segment.originalText),
            translatedText: normalizeLatexForClipboard(segment.translatedText),
          })),
        }
      : {}),
  };
  if (result.sourceKind !== 'image-region' || !normalized.formulaNeedsReview) return normalized;
  const validation = validateImageFormulaResult({
    recognizedText: normalized.originalText,
    translatedText: normalized.translatedText,
    formulaLatex: normalized.formulaLatex ?? [],
    uncertainSpans: normalized.uncertainSpans ?? [],
  });
  if (!validation.valid) return normalized;
  return {
    ...normalized,
    formulaNeedsReview: false,
    uncertainSpans:
      normalized.uncertainSpans?.filter(
        (span) => !span.startsWith('公式 LaTeX 未通过自动校验'),
      ) ?? [],
  };
}

export function buildAppliedGlossaryTermsPanel(options: {
  result: TranslateResult;
  createButton: OverlayButtonFactory;
  onOpenDocumentTerm: (source: string) => void;
  bindSettingsButton: (button: HTMLButtonElement, focus: SettingsFocus) => void;
}): HTMLDetailsElement | undefined {
  const { result, createButton, onOpenDocumentTerm, bindSettingsButton } = options;
  const terms = result.appliedGlossaryTerms;
  if (!terms?.length) return undefined;
  const details = document.createElement('details');
  details.className = 'applied-terms';
  const summary = document.createElement('summary');
  summary.ariaLabel = msg`查看本次采用的 ${terms.length} 个术语`;
  const count = document.createElement('span');
  count.className = 'applied-term-count';
  count.textContent = msg`已采用术语 ${terms.length}`;
  const documentCount = terms.filter((term) => term.scope === 'document').length;
  const globalCount = terms.length - documentCount;
  const scopes = document.createElement('span');
  scopes.className = 'applied-term-scope-summary';
  scopes.textContent = [
    documentCount ? msg`本文 ${documentCount}` : '',
    globalCount ? msg`全局 ${globalCount}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  summary.append(count, scopes);
  details.append(summary);
  const list = document.createElement('div');
  list.className = 'applied-term-list';
  for (const term of terms) {
    const row = document.createElement('div');
    row.className = 'applied-term-row';
    const pair = document.createElement('div');
    pair.className = 'applied-term-pair';
    pair.title = `${term.source} → ${term.target}`;
    const source = document.createElement('span');
    source.className = 'applied-term-source';
    source.textContent = term.source;
    const arrow = document.createElement('span');
    arrow.className = 'applied-term-arrow';
    arrow.textContent = '→';
    const target = document.createElement('span');
    target.className = 'applied-term-target';
    target.textContent = term.target;
    pair.append(source, arrow, target);
    const actions = document.createElement('div');
    actions.className = 'applied-term-actions';
    const scope = document.createElement('span');
    scope.className = 'applied-term-scope';
    scope.textContent = term.scope === 'document' ? t('本文') : t('全局');
    const edit = createButton(
      t('调整'),
      'applied-term-edit',
      term.scope === 'document'
        ? msg`调整本文术语 ${term.source}`
        : msg`在设置中调整全局术语 ${term.source}`,
    );
    if (term.scope === 'document') {
      edit.addEventListener('click', () => onOpenDocumentTerm(term.source));
    } else {
      bindSettingsButton(edit, 'glossary');
    }
    actions.append(scope, edit);
    row.append(pair, actions);
    list.append(row);
  }
  details.append(list);
  return details;
}

export function buildGlossaryTermsReviewPanel(options: {
  result: TranslateResult;
  canCorrect: boolean;
  createButton: OverlayButtonFactory;
  onCorrectTerm: (trigger: HTMLButtonElement, term: ScopedGlossaryTerm) => void;
  onOpenDocumentTerm: (source: string) => void;
  bindSettingsButton: (button: HTMLButtonElement, focus: SettingsFocus) => void;
}): HTMLDetailsElement | undefined {
  const {
    result,
    canCorrect,
    createButton,
    onCorrectTerm,
    onOpenDocumentTerm,
    bindSettingsButton,
  } = options;
  const terms = result.glossaryTermsNeedingReview;
  if (!terms?.length) return undefined;
  const details = document.createElement('details');
  details.className = 'glossary-review';
  const summary = document.createElement('summary');
  summary.ariaLabel = msg`查看 ${terms.length} 个待核对术语`;
  const count = document.createElement('span');
  count.className = 'glossary-review-count';
  count.textContent = msg`术语待核对 ${terms.length}`;
  const documentCount = terms.filter((term) => term.scope === 'document').length;
  const globalCount = terms.length - documentCount;
  const scopes = document.createElement('span');
  scopes.className = 'applied-term-scope-summary';
  scopes.textContent = [
    documentCount ? msg`本文 ${documentCount}` : '',
    globalCount ? msg`全局 ${globalCount}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  summary.append(count, scopes);
  details.append(summary);
  const intro = document.createElement('div');
  intro.className = 'glossary-review-intro';
  intro.textContent = t(
    '原文出现了固定术语，但当前译文中未找到对应目标译法；同义表达也可能触发，请按需核对。',
  );
  details.append(intro);
  const list = document.createElement('div');
  list.className = 'applied-term-list';
  for (const term of terms) {
    const row = document.createElement('div');
    row.className = 'applied-term-row glossary-review-row';
    const pair = document.createElement('div');
    pair.className = 'applied-term-pair';
    pair.title = `${term.source} → ${term.target}`;
    const source = document.createElement('span');
    source.className = 'applied-term-source';
    source.textContent = term.source;
    const arrow = document.createElement('span');
    arrow.className = 'applied-term-arrow';
    arrow.textContent = '→';
    const target = document.createElement('span');
    target.className = 'applied-term-target';
    target.textContent = term.target;
    pair.append(source, arrow, target);
    const actions = document.createElement('div');
    actions.className = 'applied-term-actions';
    const scope = document.createElement('span');
    scope.className = 'applied-term-scope';
    scope.textContent = term.scope === 'document' ? t('本文') : t('全局');
    actions.append(scope);
    if (canCorrect) {
      const correct = createButton(
        t('修正'),
        'applied-term-edit',
        msg`本地修正术语 ${term.source}`,
      );
      correct.addEventListener('click', () => onCorrectTerm(correct, term));
      actions.append(correct);
    }
    const manage = createButton(
      t('管理'),
      'applied-term-edit',
      term.scope === 'document'
        ? msg`管理本文术语 ${term.source}`
        : msg`在设置中管理全局术语 ${term.source}`,
    );
    if (term.scope === 'document') {
      manage.addEventListener('click', () => onOpenDocumentTerm(term.source));
    } else {
      bindSettingsButton(manage, 'glossary');
    }
    actions.append(manage);
    row.append(pair, actions);
    list.append(row);
  }
  details.append(list);
  return details;
}

export function buildOverleafAdjustmentPayload(
  preset: (typeof OVERLEAF_WRITING_ACTIONS)[number],
  resultTargetLanguage?: string,
): OverlayAdjustmentPayload {
  return {
    kind: 'academic-polish',
    label: t(preset.revisionLabel),
    instruction: preset.instruction,
    scope: 'current',
    targetLanguage: 'en',
    style: 'academic',
    contentMode: 'latex',
    omitPreviousTranslation: resultTargetLanguage !== 'en',
  };
}

export function buildOverleafWritingBar(options: {
  result: TranslateResult;
  createButton: OverlayButtonFactory;
  onAdjust: (adjustment: OverlayAdjustmentPayload) => void;
}): HTMLDivElement {
  const { result, createButton, onAdjust } = options;
  const writingBar = document.createElement('div');
  writingBar.className = 'overleaf-writing-bar';
  writingBar.setAttribute('role', 'group');
  writingBar.setAttribute('aria-label', t('学术写作快捷润色（锁定 LaTeX）'));
  for (const preset of OVERLEAF_WRITING_ACTIONS) {
    const btn = createButton(t(preset.shortLabel), 'overleaf-writing-action');
    btn.title = t(preset.menuLabel);
    btn.addEventListener('click', () => {
      onAdjust(buildOverleafAdjustmentPayload(preset, result.targetLanguage));
    });
    writingBar.append(btn);
  }
  return writingBar;
}

export function buildModelAdjustmentPanel(options: {
  result: TranslateResult;
  createButton: OverlayButtonFactory;
  onAdjust: (adjustment: OverlayAdjustmentPayload) => void;
  onCancel: () => void;
}): HTMLDivElement {
  const { result, createButton, onAdjust, onCancel } = options;
  const panel = document.createElement('div');
  panel.className = 'revision-panel';
  const note = document.createElement('p');
  note.className = 'revision-note';
  note.textContent = t('模型调整会发送原文和当前译稿，并产生一次新的 API 请求。');
  panel.append(note);
  const scopeLabel = document.createElement('label');
  scopeLabel.className = 'revision-scope';
  const scopeText = document.createElement('span');
  scopeText.textContent = t('作用范围');
  const scope = document.createElement('select');
  scope.ariaLabel = t('译文调整作用范围');
  for (const [value, label] of [
    ['current', t('仅本次')],
    ['document', t('用于本文')],
  ] as const) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = label;
    scope.append(option);
  }
  scopeLabel.append(scopeText, scope);
  panel.append(scopeLabel);
  const selectedScope = () => scope.value as TranslationRevisionScope;
  const divider = document.createElement('div');
  divider.className = 'revision-divider';
  divider.textContent = t('选择调整方式');
  panel.append(divider);
  const choices = document.createElement('div');
  choices.className = 'revision-choices';
  const run = (adjustment: Omit<OverlayAdjustmentPayload, 'scope'>) => {
    onAdjust({ ...adjustment, scope: selectedScope() });
  };
  const faithful = createButton(t('更忠实原文'), 'revision-choice');
  faithful.addEventListener('click', () =>
    run({
      kind: 'faithful',
      label: t('更忠实'),
      instruction:
        'Keep the translation especially faithful to the source meaning, logical relations, qualifiers, and technical detail. Avoid paraphrasing or adding information.',
    }),
  );
  const natural = createButton(t('更自然简洁'), 'revision-choice');
  natural.addEventListener('click', () =>
    run({
      kind: 'natural',
      label: t('更自然'),
      instruction:
        'Use natural, concise target-language phrasing while preserving every technical claim and qualification in the source.',
    }),
  );
  const terminology = createButton(t('修正术语与公式'), 'revision-choice');
  terminology.addEventListener('click', () =>
    run({
      kind: 'terminology-formula',
      label: t('术语与公式'),
      instruction:
        'Prioritize consistent academic terminology and exact preservation of every protected formula, symbol, variable, equation number, and LaTeX structure.',
    }),
  );
  const academicPolish = createButton(t('英文润色（保留 LaTeX）'), 'revision-choice');
  academicPolish.addEventListener('click', () =>
    run({
      kind: 'academic-polish',
      label: t('学术润色'),
      instruction: ACADEMIC_ENGLISH_LATEX_POLISH_INSTRUCTION,
      targetLanguage: 'en',
      style: 'academic',
      contentMode: 'latex',
      omitPreviousTranslation: result.targetLanguage !== 'en',
    }),
  );
  const customToggle = createButton(t('自定义调整要求…'), 'revision-choice');
  choices.append(faithful, natural, terminology, academicPolish, customToggle);
  panel.append(choices);
  const custom = document.createElement('div');
  custom.className = 'revision-custom';
  custom.hidden = true;
  const customInput = document.createElement('textarea');
  customInput.maxLength = 500;
  customInput.placeholder = t('例如：将 sensing 统一译为“感知”，语气更正式');
  customInput.setAttribute('aria-label', t('自定义调整要求'));
  const customCount = document.createElement('span');
  customCount.textContent = '0/500';
  const customApply = createButton(t('按要求重译'), 'action primary');
  custom.append(customInput, customCount, customApply);
  panel.append(custom);
  customToggle.addEventListener('click', () => {
    custom.hidden = !custom.hidden;
    if (!custom.hidden) queueMicrotask(() => customInput.focus());
  });
  customInput.addEventListener('input', () => {
    customCount.textContent = `${customInput.value.length}/500`;
  });
  customApply.addEventListener('click', () => {
    const instruction = customInput.value.trim();
    if (!instruction) {
      customInput.focus();
      return;
    }
    run({ kind: 'custom', label: t('自定义调整'), instruction });
  });
  const actions = document.createElement('div');
  actions.className = 'revision-actions';
  const cancel = createButton(t('返回'), 'action correction-cancel');
  cancel.addEventListener('click', onCancel);
  actions.append(cancel);
  panel.append(actions);
  return panel;
}

export function buildRecognizedSourceDetails(options: {
  result: TranslateResult;
  label: string;
  createButton: OverlayButtonFactory;
  onCopy: (
    button: HTMLButtonElement,
    text: string,
    shortLabel: string,
    liveMessage: string,
  ) => void;
  onBeginEdit: () => void;
  onCommitEdit: (text: string) => void;
  onCancelEdit: () => void;
}): HTMLDetailsElement {
  const { result, label, createButton, onCopy, onBeginEdit, onCommitEdit, onCancelEdit } =
    options;
  const recognizedText = normalizeLatexForClipboard(result.originalText);
  const recognized = document.createElement('details');
  recognized.className = 'recognized-source';
  const summary = document.createElement('summary');
  summary.textContent = label;
  const content = document.createElement('div');
  content.className = 'recognized-content';
  const source = document.createElement('div');
  source.className = 'recognized-text';
  source.textContent = recognizedText;
  const actions = document.createElement('div');
  actions.className = 'recognized-actions';
  const copy = createButton(t('复制原文'), '');
  const edit = createButton(t('编辑后重译'), '');
  actions.append(copy, edit);
  content.append(source, actions);
  recognized.append(summary, content);
  if (result.formulaLatex?.length) {
    const formulaSource = result.formulaLatex
      .map(normalizeFormulaLatexForClipboard)
      .join('\n\n');
    const formulas = document.createElement('pre');
    formulas.className = 'formula-latex';
    formulas.textContent = formulaSource;
    content.insertBefore(formulas, actions);
    const copyFormula = createButton(t('复制公式 LaTeX'), '');
    copyFormula.title = t('复制标准单反斜杠 LaTeX');
    copyFormula.addEventListener('click', () =>
      onCopy(copyFormula, formulaSource, t('已复制 LaTeX'), t('公式 LaTeX 已复制到剪贴板')),
    );
    actions.prepend(copyFormula);
  }
  copy.addEventListener('click', () =>
    onCopy(copy, recognizedText, t('已复制'), t('识别原文已复制到剪贴板')),
  );
  edit.addEventListener('click', () => {
    const editor = document.createElement('textarea');
    editor.className = 'recognized-editor';
    editor.value = recognizedText;
    editor.setAttribute('aria-label', t('编辑识别原文'));
    source.replaceWith(editor);
    actions.replaceChildren();
    onBeginEdit();
    const commit = createButton(t('用修正文本重译'), 'commit');
    const cancel = createButton(t('取消编辑'), 'correction-cancel');
    actions.append(commit, cancel);
    commit.addEventListener('click', () => {
      const text = editor.value.trim();
      if (!text) {
        editor.focus();
        return;
      }
      onCommitEdit(text);
    });
    cancel.addEventListener('click', onCancelEdit);
    queueMicrotask(() => {
      editor.focus();
      editor.setSelectionRange(editor.value.length, editor.value.length);
    });
  });
  return recognized;
}

export function buildSidebarObstructionHint(options: {
  createButton: OverlayButtonFactory;
  onSwitchToBrowserSidebar: () => Promise<void>;
  onKeepPageSidebar: () => void;
}): HTMLElement {
  const { createButton, onSwitchToBrowserSidebar, onKeepPageSidebar } = options;
  const hint = document.createElement('aside');
  hint.className = 'sidebar-obstruction-hint';
  hint.setAttribute('role', 'status');
  hint.setAttribute('aria-label', t('页面侧栏遮挡提示'));
  const icon = document.createElement('span');
  icon.className = 'sidebar-obstruction-icon';
  icon.ariaHidden = 'true';
  icon.textContent = '↔';
  const copy = document.createElement('div');
  copy.className = 'sidebar-obstruction-copy';
  const title = document.createElement('strong');
  title.textContent = t('网页内容可能被侧栏遮住');
  const detail = document.createElement('span');
  detail.textContent = t('浏览器侧栏不会覆盖页面，可以按需切换。');
  copy.append(title, detail);
  const actions = document.createElement('div');
  actions.className = 'sidebar-obstruction-actions';
  const switchButton = createButton(t('改用浏览器侧栏'), 'sidebar-obstruction-switch');
  const keepButton = createButton(
    t('继续使用'),
    'sidebar-obstruction-keep',
    t('继续使用页面侧栏，本网站不再提示'),
  );
  const status = document.createElement('span');
  status.className = 'sidebar-obstruction-status';
  status.setAttribute('role', 'alert');
  switchButton.addEventListener('click', () => {
    switchButton.disabled = true;
    keepButton.disabled = true;
    switchButton.textContent = t('正在切换…');
    void onSwitchToBrowserSidebar().catch(() => {
      if (!switchButton.isConnected) return;
      switchButton.disabled = false;
      keepButton.disabled = false;
      switchButton.textContent = t('改用浏览器侧栏');
      status.textContent = t('暂时无法打开，请稍后重试。');
    });
  });
  keepButton.addEventListener('click', () => {
    hint.remove();
    onKeepPageSidebar();
  });
  actions.append(switchButton, keepButton);
  hint.append(icon, copy, actions, status);
  return hint;
}
