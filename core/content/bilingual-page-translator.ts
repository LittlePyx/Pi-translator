import {bindTheme} from '../../ui/theme';
import { t, msg, uiHtml } from '../i18n/ui-language';
import type {
  BilingualPageSessionResponse,
  RuntimeMessage,
  TranslationBatchRuntimeResponse,
  TranslateRuntimeResponse,
} from '../messaging/messages';
import productTheme from '../../ui/product-theme.css?inline';
import productBilingualControl from '../../ui/product-bilingual-control.css?inline';
import { translationErrorMessage } from '../messaging/user-facing-error';
import { isLikelyTargetLanguage } from '../language/target-language';
import {
  isSupportedTargetLanguage,
  SUPPORTED_TARGET_LANGUAGES,
  type SupportedTargetLanguage,
} from '../language/supported-target-languages';
import { isLikelySourceCode } from '../selection/passive-selection-intent';
import {
  removeUnextractableRenderedMath,
  replaceRenderedMathWithLatex,
} from '../selection/rendered-math';
import type { ViewportRect } from '../selection/types';
import type {
  TranslationContentMode,
  TranslationStyle,
} from '../translation/types';
import {
  estimateDocumentTranslationBatchCount,
  takeDocumentTranslationBatch,
} from '../translation/document-batch';
import {
  buildDocumentTranslationExport,
  documentTranslationDownload,
  triggerDocumentTranslationDownload,
  type DocumentTranslationExport,
  type DocumentTranslationExportFormat,
} from '../translation/document-export';
import {
  bilingualPageLanguageSwitchConfirmation,
  bilingualPageDisplayMode,
  bilingualPageCurrentChapterRange,
  bilingualPageNeedsStartConfirmation,
  bilingualPageReadingAnchorIndex,
  bilingualPageViewportPriority,
  buildBilingualPageReferenceContext,
  EMPTY_BILINGUAL_PAGE_STATE,
  BILINGUAL_PAGE_STYLE_STORAGE_KEY,
  isBilingualPageTextCandidate,
  isIsolatedBilingualBlockError,
  normalizeBilingualPageStyle,
  normalizeBilingualPageText,
  type BilingualPageAction,
  type BilingualPageDisplayMode,
  type BilingualPageState,
  type BilingualPageTranslationStyle,
} from '../translation/bilingual-page';
import {
  bilingualPageSessionBlockSignature,
  bilingualPageSessionMatchesDocument,
  bilingualPageSessionPageKey,
  type BilingualPageSessionActivity,
  type BilingualPageSessionBlock,
  type BilingualPageSessionDescriptor,
  type BilingualPageSessionSnapshot,
  type BilingualPageSessionUpdate,
} from '../translation/bilingual-page-session';
import { renderTranslationContent } from '../../ui/translation-content';

const TRANSLATION_ATTRIBUTE = 'data-pi-bilingual-translation';
const TRANSLATION_TEXT_ATTRIBUTE = 'data-pi-bilingual-text';
const TRANSLATION_ACTIONS_ATTRIBUTE = 'data-pi-bilingual-actions';
const TRANSLATION_FEEDBACK_ATTRIBUTE = 'data-pi-bilingual-feedback';
const TRANSLATION_FORMULA_NOTICE_ATTRIBUTE = 'data-pi-bilingual-formula-notice';
const TRANSLATION_HIDDEN_ATTRIBUTE = 'data-pi-bilingual-hidden';
const TRANSLATION_GLOBAL_HIDDEN_ATTRIBUTE = 'data-pi-bilingual-global-hidden';
const SOURCE_HIDDEN_ATTRIBUTE = 'data-pi-bilingual-source-hidden';
const TRANSLATION_BUSY_ATTRIBUTE = 'data-pi-bilingual-busy';
const TRANSLATION_HINT_ATTRIBUTE = 'data-pi-bilingual-hint';
const TRANSLATION_TOUCH_EXPANDED_ATTRIBUTE = 'data-pi-bilingual-touch-expanded';
const TRANSLATION_PENDING_ATTRIBUTE = 'data-pi-bilingual-pending';
const ACTIONS_HINT_STORAGE_KEY = 'bilingualParagraphActionsHintSeen';
const ACTIONS_HINT_DURATION_MS = 3_200;
const ACTIONS_HINT_MOUSE_MESSAGE = '悬停译文，点“•••”管理本段';
const ACTIONS_HINT_TOUCH_MESSAGE = '点“•••”可复制、重译或隐藏';
const BILINGUAL_DISCOVERY_PREVIEW_LIMIT = 240;
const BILINGUAL_DISCOVERY_BATCH_SIZE = 240;
const MAX_BILINGUAL_BLOCKS = 1_200;
const DYNAMIC_SCAN_DELAY_MS = 280;
const TRANSLATION_PENDING_DELAY_MS = 350;
const FORMULA_RECOGNITION_SCROLL_SETTLE_MS = 180;
const ARTICLE_CHANGED_MESSAGE = '页面正文已更新，请重新开始正文翻译。';
const ERROR_ATTRIBUTE = 'data-pi-bilingual-error';
const CONTROL_HOST_ID = 'pi-translator-bilingual-page-control';
const LAUNCHER_HOST_ID = 'pi-translator-bilingual-page-launcher';
const STYLE_ID = 'pi-translator-bilingual-page-style';
const SCOPE_STYLE_ID = 'pi-translator-bilingual-page-scope-style';
const SCOPE_PREVIEW_ATTRIBUTE = 'data-pi-bilingual-scope-preview';
const sourceSurfaceColorCache = new WeakMap<HTMLElement, string>();
const MIN_LAUNCHER_BLOCKS = 4;
const MIN_LAUNCHER_TEXT_LENGTH = 480;
const BLOCK_SELECTOR = 'h1, h2, h3, h4, p, blockquote, figcaption, li';
const EXCLUDED_ANCESTOR_SELECTOR = [
  'nav',
  'header',
  'footer',
  'aside',
  'form',
  'table',
  'dialog',
  'pre',
  'code',
  'kbd',
  'samp',
  'script',
  'style',
  'noscript',
  'template',
  'canvas',
  'svg',
  'math',
  '[hidden]',
  '[aria-hidden="true"]',
  '[contenteditable="true"]',
  '[role="navigation"]',
  '[role="menu"]',
  '[role="toolbar"]',
  '[role="dialog"]',
  '.katex-display',
  '.MathJax_Display',
  `[${TRANSLATION_ATTRIBUTE}]`,
  `[${TRANSLATION_PENDING_ATTRIBUTE}]`,
  `[${ERROR_ATTRIBUTE}]`,
  `#${CONTROL_HOST_ID}`,
  `#${LAUNCHER_HOST_ID}`,
].join(',');

type BlockStatus = 'idle' | 'queued' | 'translating' | 'done' | 'error';
type ScopePreset = 'all' | 'chapter' | 'from-here' | 'custom';

interface BilingualBlock {
  element: HTMLElement;
  text: string;
  status: BlockStatus;
  sessionSignature?: string;
  restoredFromSession?: boolean;
  restoredFromLocal?: boolean;
  translatedText?: string;
  hasUnextractableFormula?: boolean;
  translation?: HTMLElement;
  pendingElement?: HTMLElement;
  pendingTimer?: number;
  errorElement?: HTMLElement;
  urgentQueue?: boolean;
  batchFallbackNext?: boolean;
  bypassCacheNext?: boolean;
  restoreStateAfterRetranslation?: Pick<
    BilingualPageState,
    'phase' | 'message' | 'pauseReason'
  >;
}

interface BilingualCandidateDiscovery {
  blocks: BilingualBlock[];
  truncated: boolean;
}

interface BilingualArticleSelection extends BilingualCandidateDiscovery {
  root: HTMLElement;
}

export interface BilingualPageRequestConfig {
  sourceLanguage: 'auto' | string;
  style: TranslationStyle;
  contentMode: TranslationContentMode;
}

interface BilingualPageTranslatorOptions {
  pageUrl(): string;
  requestConfig(): BilingualPageRequestConfig;
  preferredTargetLanguage(): SupportedTargetLanguage;
  launcherEnabled(): boolean;
  launcherSuppressed(): boolean;
  onRecognizeVisualFormula(rect: ViewportRect): void;
  onStateChange(state: BilingualPageState): void;
}

export interface BilingualPageTranslator {
  start(targetLanguage: SupportedTargetLanguage): Promise<BilingualPageState>;
  translateParagraph(element:HTMLElement,targetLanguage:SupportedTargetLanguage):Promise<BilingualPageState>;
  restoreSession(): Promise<BilingualPageState | undefined>;
  control(action: BilingualPageAction): Promise<BilingualPageState>;
  suspendForInteractiveTranslation(): string | undefined;
  resumeAfterInteractiveTranslation(token: string | undefined): void;
  refreshDiscovery(): void;
  refreshLayout(): void;
  state(): BilingualPageState;
  exportResult(): DocumentTranslationExport;
  dispose(): void;
}

function elementVisible(element: HTMLElement): boolean {
  // Translation-only mode deliberately hides completed source blocks. They must
  // remain discoverable so dynamic rescans do not mistake our own presentation
  // CSS for an article replacement.
  if (element.hasAttribute(SOURCE_HIDDEN_ATTRIBUTE)) return true;
  const style = getComputedStyle(element);
  return style.display !== 'none' && style.visibility !== 'hidden' && element.getClientRects().length > 0;
}

function hasExcludedAncestor(element: HTMLElement): boolean {
  const excluded = element.closest(EXCLUDED_ANCESTOR_SELECTOR);
  if (!excluded) return false;
  // applyBlockDisplayMode adds aria-hidden to the source itself. All other
  // excluded ancestors (including an originally hidden source) still win.
  return excluded !== element || !element.hasAttribute(SOURCE_HIDDEN_ATTRIBUTE);
}

function readableElementContent(element: HTMLElement): {
  text: string;
  hasUnextractableFormula: boolean;
} {
  const clone = element.cloneNode(true) as HTMLElement;
  clone.querySelectorAll<HTMLElement>('code, kbd, samp').forEach((node) => {
    const code = normalizeBilingualPageText(node.textContent ?? '');
    node.replaceWith(document.createTextNode(code ? ` \`${code}\` ` : ''));
  });
  replaceRenderedMathWithLatex(clone);
  const hasUnextractableFormula = removeUnextractableRenderedMath(clone) > 0;
  clone.querySelectorAll([
    'script',
    'style',
    'noscript',
    'template',
    'button',
    'input',
    'select',
    'textarea',
    `[${TRANSLATION_ATTRIBUTE}]`,
    `[${TRANSLATION_PENDING_ATTRIBUTE}]`,
    `[${ERROR_ATTRIBUTE}]`,
  ].join(',')).forEach((node) => node.remove());
  return {
    text: normalizeBilingualPageText(clone.textContent ?? ''),
    hasUnextractableFormula,
  };
}

function readableElementText(element: HTMLElement): string {
  return readableElementContent(element).text;
}

function linkTextLength(element: HTMLElement): number {
  return [...element.querySelectorAll<HTMLAnchorElement>('a')]
    .reduce((total, link) => total + normalizeBilingualPageText(link.textContent ?? '').length, 0);
}

function hasExcludedSourceDescendant(element: HTMLElement): boolean {
  const selector = [
    'button',
    'input',
    'select',
    'textarea',
    'pre',
  ].join(',');
  return [...element.querySelectorAll(selector)].some((descendant) => !descendant.closest([
    `[${TRANSLATION_ATTRIBUTE}]`,
    `[${TRANSLATION_PENDING_ATTRIBUTE}]`,
    `[${ERROR_ATTRIBUTE}]`,
  ].join(',')));
}

function candidateBlock(
  element: HTMLElement,
  targetLanguage: string,
  excludedElements?: ReadonlySet<HTMLElement>,
): BilingualBlock | undefined {
  if (
    excludedElements?.has(element) ||
    hasExcludedAncestor(element) ||
    !elementVisible(element) ||
    hasExcludedSourceDescendant(element) ||
    (element.tagName === 'LI' && Boolean(element.querySelector('p, blockquote, ul, ol, li'))) ||
    (element.tagName === 'BLOCKQUOTE' && Boolean(element.querySelector('p, blockquote')))
  ) return undefined;
  const { text, hasUnextractableFormula } = readableElementContent(element);
  if (
    !isBilingualPageTextCandidate(text, element.tagName, linkTextLength(element)) ||
    isLikelySourceCode(text) ||
    isLikelyTargetLanguage(text, targetLanguage)
  ) return undefined;
  return {
    element,
    text,
    status: 'idle',
    ...(hasUnextractableFormula ? { hasUnextractableFormula: true } : {}),
  };
}

function candidateElements(
  root: ParentNode,
  targetLanguage: string,
  excludedElements?: ReadonlySet<HTMLElement>,
  maximum = MAX_BILINGUAL_BLOCKS,
): BilingualCandidateDiscovery {
  const limit = Math.max(1, Math.min(MAX_BILINGUAL_BLOCKS, Math.floor(maximum)));
  const blocks: BilingualBlock[] = [];
  for (const element of root.querySelectorAll<HTMLElement>(BLOCK_SELECTOR)) {
    const block = candidateBlock(element, targetLanguage, excludedElements);
    if (!block) continue;
    if (blocks.length >= limit) return { blocks, truncated: true };
    blocks.push(block);
  }
  return { blocks, truncated: false };
}

async function candidateElementsProgressively(
  root: ParentNode,
  targetLanguage: string,
  excludedElements?: ReadonlySet<HTMLElement>,
): Promise<BilingualCandidateDiscovery> {
  const elements = [...root.querySelectorAll<HTMLElement>(BLOCK_SELECTOR)];
  const blocks: BilingualBlock[] = [];
  for (let offset = 0; offset < elements.length; offset += BILINGUAL_DISCOVERY_BATCH_SIZE) {
    const batch = elements.slice(offset, offset + BILINGUAL_DISCOVERY_BATCH_SIZE);
    for (const element of batch) {
      const block = candidateBlock(element, targetLanguage, excludedElements);
      if (!block) continue;
      if (blocks.length >= MAX_BILINGUAL_BLOCKS) return { blocks, truncated: true };
      blocks.push(block);
    }
    if (offset + BILINGUAL_DISCOVERY_BATCH_SIZE < elements.length) {
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    }
  }
  return { blocks, truncated: false };
}

function articleRoot(
  targetLanguage: string,
  excludedElements?: ReadonlySet<HTMLElement>,
  maximum = MAX_BILINGUAL_BLOCKS,
): BilingualArticleSelection {
  const containers = [...document.querySelectorAll<HTMLElement>('article, main, [role="main"]')]
    .filter((element) => !element.closest(EXCLUDED_ANCESTOR_SELECTOR) && elementVisible(element));
  let best: (BilingualArticleSelection & { score: number }) | undefined;
  for (const root of containers) {
    const discovery = candidateElements(root, targetLanguage, excludedElements, maximum);
    const score = discovery.blocks.reduce(
      (total, block) => total + Math.min(block.text.length, 800),
      0,
    );
    if (!best || score > best.score) best = { root, ...discovery, score };
  }
  if (best && (best.blocks.length >= 2 || best.score >= 240)) return best;
  const root = document.body;
  return {
    root,
    ...(root
      ? candidateElements(root, targetLanguage, excludedElements, maximum)
      : { blocks: [], truncated: false }),
  };
}

function launcherCandidate(blocks: BilingualBlock[]): boolean {
  if (blocks.length < MIN_LAUNCHER_BLOCKS) return false;
  const textLength = blocks.reduce(
    (total, block) => total + Math.min(block.text.length, 800),
    0,
  );
  return textLength >= MIN_LAUNCHER_TEXT_LENGTH;
}

function blockSignature(block: Pick<BilingualBlock, 'element' | 'text'>): string {
  return `${block.element.tagName}\u0000${block.text}`;
}

function matchingBlockSignatureCount(
  previous: BilingualBlock[],
  next: BilingualBlock[],
): number {
  const remaining = new Map<string, number>();
  for (const block of previous) {
    const signature = blockSignature(block);
    remaining.set(signature, (remaining.get(signature) ?? 0) + 1);
  }
  let matched = 0;
  for (const block of next) {
    const signature = blockSignature(block);
    const count = remaining.get(signature) ?? 0;
    if (!count) continue;
    matched += 1;
    if (count === 1) remaining.delete(signature);
    else remaining.set(signature, count - 1);
  }
  return matched;
}

function leadingHeadingText(blocks: BilingualBlock[]): string | undefined {
  return blocks.find((block) => /^H[1-4]$/u.test(block.element.tagName))?.text;
}

function looksLikeArticleReplacement(
  previous: BilingualBlock[],
  next: BilingualBlock[],
): boolean {
  const baseline = Math.min(previous.length, next.length);
  if (baseline < 2) return false;
  const matched = matchingBlockSignatureCount(previous, next);
  const overlap = matched / baseline;
  if (baseline >= 3 && overlap < .34) return true;
  const previousHeading = leadingHeadingText(previous);
  const nextHeading = leadingHeadingText(next);
  return Boolean(previousHeading && nextHeading && previousHeading !== nextHeading && overlap < .6);
}

function targetLanguageHtmlCode(targetLanguage: string): string {
  return targetLanguage === 'zh-CN' ? 'zh-CN' : targetLanguage;
}

interface BilingualTranslationActions {
  copy(): void;
  retranslate(): void;
  toggleHidden(): void;
  toggleMore(): void;
  recognizeFormula?: () => void;
}

function translationActionButton(
  action: 'copy' | 'retranslate' | 'visibility' | 'more',
  label: string,
  listener: () => void,
): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.action = action;
  button.textContent = label;
  button.addEventListener('click', listener);
  return button;
}

function formulaRecognitionNotice(listener: () => void): HTMLElement {
  const notice = document.createElement('span');
  notice.setAttribute(TRANSLATION_FORMULA_NOTICE_ATTRIBUTE, '');
  const message = document.createElement('span');
  message.textContent = t('本段公式无法读取，已保留原文');
  const recognize = document.createElement('button');
  recognize.type = 'button';
  recognize.dataset.action = 'recognize-formula';
  recognize.textContent = t('框选识别');
  recognize.title = t('预先框选本段，确认后使用多模态模型识别公式');
  recognize.addEventListener('click', listener);
  notice.append(message, recognize);
  return notice;
}

function translationElement(
  block: BilingualBlock,
  translatedText: string,
  targetLanguage: string,
  actions: BilingualTranslationActions,
): HTMLElement {
  const translation = document.createElement('pi-translator-bilingual');
  translation.setAttribute(TRANSLATION_ATTRIBUTE, '');
  translation.setAttribute('lang', targetLanguageHtmlCode(targetLanguage));
  translation.setAttribute('aria-label', t('Pi Translator 双语译文'));
  const text = document.createElement('span');
  text.setAttribute(TRANSLATION_TEXT_ATTRIBUTE, '');
  text.textContent = translatedText.trim();
  const toolbar = document.createElement('span');
  toolbar.setAttribute(TRANSLATION_ACTIONS_ATTRIBUTE, '');
  toolbar.setAttribute('role', 'toolbar');
  toolbar.setAttribute('aria-label', t('本段译文操作'));
  const feedback = document.createElement('span');
  feedback.setAttribute(TRANSLATION_FEEDBACK_ATTRIBUTE, '');
  feedback.setAttribute('role', 'status');
  feedback.setAttribute('aria-live', 'polite');
  toolbar.append(
    translationActionButton('copy', t('复制'), actions.copy),
    translationActionButton('retranslate', t('重译本段'), actions.retranslate),
    translationActionButton('visibility', t('隐藏'), actions.toggleHidden),
    translationActionButton('more', '•••', actions.toggleMore),
  );
  const more = toolbar.querySelector<HTMLButtonElement>('button[data-action="more"]');
  more?.setAttribute('aria-expanded', 'false');
  more?.setAttribute('aria-label', t('展开本段操作'));
  more?.setAttribute('title', t('本段操作'));
  translation.append(text);
  if (actions.recognizeFormula) translation.append(formulaRecognitionNotice(actions.recognizeFormula));
  translation.append(feedback, toolbar);
  applySourceTypography(translation, block, 18);
  return translation;
}

function applySourceTypography(
  target: HTMLElement,
  block: BilingualBlock,
  maximumFontSize: number,
): void {
  const sourceHiddenMode = block.element.getAttribute(SOURCE_HIDDEN_ATTRIBUTE);
  if (sourceHiddenMode !== null) block.element.removeAttribute(SOURCE_HIDDEN_ATTRIBUTE);
  const sourceStyle = getComputedStyle(block.element);
  const sourceFontSize = Number.parseFloat(sourceStyle.fontSize);
  target.style.setProperty('--pi-bilingual-color', sourceStyle.color);
  target.style.setProperty(
    '--pi-bilingual-surface',
    sourceSurfaceColor(block.element, sourceStyle.backgroundColor),
  );
  target.style.setProperty('--pi-bilingual-font', sourceStyle.fontFamily);
  target.style.setProperty(
    '--pi-bilingual-size',
    Number.isFinite(sourceFontSize)
      ? `${Math.min(maximumFontSize, sourceFontSize)}px`
      : sourceStyle.fontSize,
  );
  if (sourceHiddenMode !== null) {
    block.element.setAttribute(SOURCE_HIDDEN_ATTRIBUTE, sourceHiddenMode);
  }
}

function sourceSurfaceColor(element: HTMLElement, knownColor?: string): string {
  const cached = sourceSurfaceColorCache.get(element);
  if (cached) return cached;
  const ownColor = knownColor ?? getComputedStyle(element).backgroundColor;
  const color = cssColorAlpha(ownColor) >= .82
    ? ownColor
    : element.parentElement
      ? sourceSurfaceColor(element.parentElement)
      : '#fff';
  sourceSurfaceColorCache.set(element, color);
  return color;
}

function cssColorAlpha(value: string): number {
  if (!value || value === 'transparent') return 0;
  const legacy = value.match(/^rgba\([^)]*,\s*([\d.]+)\s*\)$/iu);
  if (legacy) return Number.parseFloat(legacy[1] ?? '0');
  const modern = value.match(/\/\s*([\d.]+)(%)?\s*\)$/u);
  if (!modern) return 1;
  const alpha = Number.parseFloat(modern[1] ?? '0');
  return modern[2] ? alpha / 100 : alpha;
}

const sidenoteLayouts = new WeakMap<HTMLElement, () => void>();
function maintainSidenoteLayout(element: HTMLElement): void {
  const note = element.closest<HTMLElement>('.sidenote-margin');
  const column = note?.parentElement;
  if (!note || !column?.classList.contains('sidenote-column') || sidenoteLayouts.has(column)) return;
  const notes = [...column.querySelectorAll<HTMLElement>(':scope > .sidenote-margin')];
  if (!notes.length || !notes.every(item => Number.isFinite(Number.parseFloat(item.style.top)))) return;
  const original = notes.map(item => ({item, top:item.style.getPropertyValue('top'), priority:item.style.getPropertyPriority('top'), base:Number.parseFloat(item.style.top)}));
  let frame = 0;
  const update = () => {
    frame = 0;
    if (!column.isConnected || !column.querySelector(`[${TRANSLATION_ATTRIBUTE}],[${TRANSLATION_PENDING_ATTRIBUTE}],[${ERROR_ATTRIBUTE}]`)) {
      resize.disconnect(); mutations.disconnect();
      for (const entry of original) entry.item.style.setProperty('top', entry.top, entry.priority);
      sidenoteLayouts.delete(column);
      return;
    }
    if (getComputedStyle(note).position !== 'absolute' || !note.offsetWidth) return;
    let bottom = -10;
    for (const entry of original) {
      const top = Math.max(entry.base, bottom + 10);
      if (entry.item.style.top !== `${top}px`) entry.item.style.top = `${top}px`;
      bottom = top + entry.item.offsetHeight;
    }
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
  const resize = new ResizeObserver(schedule);
  const mutations = new MutationObserver(schedule);
  notes.forEach(item => resize.observe(item));
  mutations.observe(column, {childList:true, subtree:true, characterData:true});
  sidenoteLayouts.set(column, schedule);
  schedule();
}

function insertAfterSource(block: BilingualBlock, element: HTMLElement): void {
  if (block.element.tagName === 'LI') block.element.append(element);
  else block.element.insertAdjacentElement('afterend', element);
  maintainSidenoteLayout(element);
}

function visibleElementRegion(element: HTMLElement, padding = 6): ViewportRect | undefined {
  const bounds = element.getBoundingClientRect();
  const left = Math.max(0, bounds.left - padding);
  const top = Math.max(0, bounds.top - padding);
  const right = Math.min(innerWidth, bounds.right + padding);
  const bottom = Math.min(innerHeight, bounds.bottom + padding);
  if (right - left < 24 || bottom - top < 24) return undefined;
  return { left, top, right, bottom };
}

function clearBlockPending(block: BilingualBlock, removeElement = true): void {
  if (block.pendingTimer !== undefined) window.clearTimeout(block.pendingTimer);
  delete block.pendingTimer;
  if (removeElement) block.pendingElement?.remove();
  delete block.pendingElement;
}

function replacePendingOrInsert(block: BilingualBlock, element: HTMLElement): void {
  if (block.pendingTimer !== undefined) window.clearTimeout(block.pendingTimer);
  delete block.pendingTimer;
  if (block.pendingElement?.isConnected) block.pendingElement.replaceWith(element);
  else insertAfterSource(block, element);
  delete block.pendingElement;
}

function insertTranslation(block: BilingualBlock, translation: HTMLElement): void {
  if (block.translation?.isConnected) {
    clearBlockPending(block);
    block.translation.replaceWith(translation);
  } else replacePendingOrInsert(block, translation);
  block.translation = translation;
}

function renderBilingualTranslation(
  translation: HTMLElement,
  translatedText: string,
): void {
  const content = translation.querySelector<HTMLElement>(`[${TRANSLATION_TEXT_ATTRIBUTE}]`);
  if (!content) return;
  void renderTranslationContent(content, translatedText.trim(), true);
}

function blockPendingElement(block: BilingualBlock,cancel?:()=>void): HTMLElement {
  const pending = document.createElement('pi-translator-bilingual-pending');
  pending.setAttribute(TRANSLATION_PENDING_ATTRIBUTE, '');
  pending.setAttribute('role', 'status');
  pending.setAttribute('aria-label', t('Pi Translator 正在翻译本段'));
  pending.textContent = t('正在翻译此段…');
  if(cancel){const button=document.createElement('button');button.type='button';button.textContent=t('取消');button.ariaLabel=t('取消本段翻译');button.addEventListener('click',cancel);pending.append(button);pending.style.setProperty('opacity','1','important')}
  applySourceTypography(pending, block, 14);
  return pending;
}

function blockErrorElement(
  block: BilingualBlock,
  message: string,
  retry: () => void,
): HTMLElement {
  const error = document.createElement('pi-translator-bilingual-error');
  error.setAttribute(ERROR_ATTRIBUTE, '');
  error.setAttribute('role', 'status');
  error.setAttribute('aria-label', t('Pi Translator 本段翻译失败'));
  const copy = document.createElement('span');
  copy.textContent = msg`本段未译：${message.split('\n')[0] ?? message}`;
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = t('重试本段');
  button.addEventListener('click', retry);
  error.append(copy, button);
  applySourceTypography(error, block, 14);
  return error;
}

function installTranslationStyle(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    [${TRANSLATION_ATTRIBUTE}] {
      all: initial !important;
      display: block !important;
      position: relative !important;
      box-sizing: border-box !important;
      width: auto !important;
      margin: .36em 0 .92em !important;
      border-left: 1.5px solid color-mix(in srgb, var(--pi-bilingual-color) 22%, transparent) !important;
      border-radius: 0 !important;
      padding: .16em .55em .2em .78em !important;
      color: var(--pi-bilingual-color) !important;
      background: transparent !important;
      font-family: var(--pi-bilingual-font) !important;
      font-size: var(--pi-bilingual-size) !important;
      font-style: normal !important;
      font-weight: 400 !important;
      line-height: 1.65 !important;
      letter-spacing: normal !important;
      opacity: .9 !important;
      text-align: left !important;
      text-decoration: none !important;
      text-transform: none !important;
      white-space: pre-wrap !important;
      overflow-wrap: anywhere !important;
    }
    [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_GLOBAL_HIDDEN_ATTRIBUTE}] {
      display: none !important;
    }
    html[data-pi-bilingual-style="quote"] [${TRANSLATION_ATTRIBUTE}] {
      border-left: 2.5px solid color-mix(in srgb, var(--pi-bilingual-color) 34%, transparent) !important;
      border-radius: 0 7px 7px 0 !important;
      padding: .32em .7em .36em .84em !important;
      background: color-mix(in srgb, var(--pi-bilingual-color) 5.5%, transparent) !important;
    }
    html[data-pi-bilingual-style="blur"] [${TRANSLATION_ATTRIBUTE}] [${TRANSLATION_TEXT_ATTRIBUTE}] {
      transition: filter .16s ease, opacity .16s ease !important;
    }
    html[data-pi-bilingual-style="blur"]:not([data-pi-bilingual-translation-only]) [${TRANSLATION_ATTRIBUTE}]:not(:hover):not(:focus-within):not([data-pi-bilingual-revealed]) [${TRANSLATION_TEXT_ATTRIBUTE}] {
      filter: blur(5.5px) !important;
      opacity: .68 !important;
      user-select: none !important;
      cursor: pointer !important;
    }
    [${SOURCE_HIDDEN_ATTRIBUTE}="block"] {
      display: none !important;
    }
    [${SOURCE_HIDDEN_ATTRIBUTE}="inline"] {
      color: transparent !important;
      font-size: 0 !important;
      line-height: 0 !important;
    }
    [${SOURCE_HIDDEN_ATTRIBUTE}="inline"] > :not([${TRANSLATION_ATTRIBUTE}]) {
      display: none !important;
    }
    [${TRANSLATION_PENDING_ATTRIBUTE}] {
      all: initial !important;
      display: block !important;
      box-sizing: border-box !important;
      width: auto !important;
      margin: .26em 0 .68em !important;
      border-left: 2px solid color-mix(in srgb, var(--pi-bilingual-color) 16%, #6558d9 84%) !important;
      padding: .04em 0 .04em .72em !important;
      color: var(--pi-bilingual-color) !important;
      background: transparent !important;
      font-family: var(--pi-bilingual-font) !important;
      font-size: var(--pi-bilingual-size) !important;
      font-style: normal !important;
      font-weight: 400 !important;
      line-height: 1.45 !important;
      letter-spacing: normal !important;
      opacity: .56 !important;
      text-align: left !important;
      text-decoration: none !important;
      text-transform: none !important;
      white-space: nowrap !important;
    }
    [${TRANSLATION_PENDING_ATTRIBUTE}] > button {
      all: initial !important;
      display: inline-block !important;
      margin-left: .65em !important;
      padding: 4px !important;
      min-height: 28px !important;
      color: inherit !important;
      font: inherit !important;
      text-decoration: underline !important;
      cursor: pointer !important;
    }
    [${TRANSLATION_PENDING_ATTRIBUTE}] > button:focus-visible { outline: 2px solid currentColor !important; outline-offset: 2px !important; }
    [${TRANSLATION_TEXT_ATTRIBUTE}] {
      all: initial !important;
      display: block !important;
      color: inherit !important;
      font: inherit !important;
      line-height: inherit !important;
      letter-spacing: inherit !important;
      white-space: pre-wrap !important;
      overflow-wrap: anywhere !important;
    }
    [${TRANSLATION_TEXT_ATTRIBUTE}] .pi-rich-strong {
      font-weight: 700 !important;
    }
    [${TRANSLATION_TEXT_ATTRIBUTE}] .pi-math-inline {
      display: inline-flex !important;
      max-width: 100% !important;
      vertical-align: -.14em !important;
      white-space: normal !important;
    }
    [${TRANSLATION_TEXT_ATTRIBUTE}] .pi-math-display {
      display: block !important;
      width: 100% !important;
      margin: .62em 0 !important;
      overflow-x: auto !important;
      overflow-y: hidden !important;
      text-align: center !important;
      line-height: 1.28 !important;
      white-space: normal !important;
    }
    [${TRANSLATION_TEXT_ATTRIBUTE}] .pi-math-display.pi-math-numbered {
      display: grid !important;
      grid-template-columns: minmax(0, 1fr) max-content !important;
      align-items: center !important;
      column-gap: 6px !important;
      overflow: visible !important;
    }
    [${TRANSLATION_TEXT_ATTRIBUTE}] .pi-math-scroll {
      min-width: 0 !important;
      max-width: 100% !important;
      overflow-x: auto !important;
      overflow-y: hidden !important;
      text-align: center !important;
    }
    [${TRANSLATION_TEXT_ATTRIBUTE}] .pi-equation-tag {
      align-self: center !important;
      font-family: "Cambria Math", "STIX Two Math", "Latin Modern Math", serif !important;
      font-size: .9em !important;
      font-variant-numeric: tabular-nums !important;
      line-height: 1 !important;
      white-space: nowrap !important;
    }
    [${TRANSLATION_TEXT_ATTRIBUTE}] .pi-math math {
      color: inherit !important;
      font-family: "Cambria Math", "STIX Two Math", "Latin Modern Math", serif !important;
      font-synthesis: none !important;
    }
    [${TRANSLATION_FORMULA_NOTICE_ATTRIBUTE}] {
      all: initial !important;
      display: flex !important;
      width: fit-content !important;
      max-width: 100% !important;
      box-sizing: border-box !important;
      margin-top: .36em !important;
      align-items: center !important;
      gap: .38em !important;
      color: color-mix(in srgb, var(--pi-bilingual-color) 66%, #64748b 34%) !important;
      font-family: var(--pi-bilingual-font) !important;
      font-size: max(11px, calc(var(--pi-bilingual-size) * .72)) !important;
      font-style: normal !important;
      font-weight: 400 !important;
      line-height: 1.35 !important;
    }
    [${TRANSLATION_FORMULA_NOTICE_ATTRIBUTE}] button {
      all: initial !important;
      min-height: 24px !important;
      box-sizing: border-box !important;
      border: 1px solid color-mix(in srgb, #6558d9 28%, transparent) !important;
      border-radius: 999px !important;
      padding: 2px 8px !important;
      color: #5548c8 !important;
      background: color-mix(in srgb, #6558d9 7%, transparent) !important;
      cursor: pointer !important;
      font: 600 11px/1.2 var(--pi-bilingual-font) !important;
      white-space: nowrap !important;
    }
    [${TRANSLATION_FORMULA_NOTICE_ATTRIBUTE}] button:hover {
      background: color-mix(in srgb, #6558d9 13%, transparent) !important;
    }
    [${TRANSLATION_FORMULA_NOTICE_ATTRIBUTE}] button:focus-visible {
      outline: 2px solid rgba(101, 88, 217, .42) !important;
      outline-offset: 2px !important;
    }
    [${TRANSLATION_ACTIONS_ATTRIBUTE}] {
      all: initial !important;
      display: flex !important;
      position: absolute !important;
      top: .08em !important;
      left: -32px !important;
      z-index: 2 !important;
      box-sizing: border-box !important;
      width: 26px !important;
      height: 26px !important;
      margin: 0 !important;
      align-items: center !important;
      justify-content: center !important;
      gap: 3px !important;
      border: 0 !important;
      border-radius: 999px !important;
      padding: 0 !important;
      overflow: visible !important;
      opacity: 0 !important;
      pointer-events: none !important;
      transition: opacity 120ms ease, transform 120ms ease !important;
      color: color-mix(in srgb, var(--pi-bilingual-color) 64%, #4f46e5 36%) !important;
      background: transparent !important;
      box-shadow: none !important;
      font: 500 11px/1.2 var(--pi-bilingual-font) !important;
    }
    [${TRANSLATION_ATTRIBUTE}]:hover > [${TRANSLATION_ACTIONS_ATTRIBUTE}],
    [${TRANSLATION_ATTRIBUTE}]:focus-within > [${TRANSLATION_ACTIONS_ATTRIBUTE}],
    [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_HIDDEN_ATTRIBUTE}] > [${TRANSLATION_ACTIONS_ATTRIBUTE}],
    [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_BUSY_ATTRIBUTE}] > [${TRANSLATION_ACTIONS_ATTRIBUTE}],
    [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_HINT_ATTRIBUTE}] > [${TRANSLATION_ACTIONS_ATTRIBUTE}] {
      opacity: .78 !important;
      pointer-events: auto !important;
    }
    [${TRANSLATION_FEEDBACK_ATTRIBUTE}] {
      all: initial !important;
      display: block !important;
      width: fit-content !important;
      max-width: 100% !important;
      min-height: 0 !important;
      margin-top: .26em !important;
      color: color-mix(in srgb, var(--pi-bilingual-color) 62%, #64748b 38%) !important;
      font: 500 max(10px, calc(var(--pi-bilingual-size) * .66))/1.35 var(--pi-bilingual-font) !important;
      overflow: hidden !important;
      text-overflow: ellipsis !important;
      white-space: nowrap !important;
    }
    [${TRANSLATION_FEEDBACK_ATTRIBUTE}]:empty { display: none !important; }
    [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button {
      all: initial !important;
      min-height: 26px !important;
      box-sizing: border-box !important;
      border: 0 !important;
      border-radius: 7px !important;
      padding: 4px 8px !important;
      color: inherit !important;
      background: transparent !important;
      font: 600 10.5px/1.2 var(--pi-bilingual-font) !important;
      cursor: pointer !important;
      white-space: nowrap !important;
    }
    [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button:hover {
      color: color-mix(in srgb, currentColor 76%, #4f46e5 24%) !important;
      background: color-mix(in srgb, currentColor 9%, transparent) !important;
    }
    [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button:focus-visible {
      outline: 2px solid #6366f1 !important;
      outline-offset: 1px !important;
    }
    [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button:disabled {
      opacity: .55 !important;
      cursor: default !important;
    }
    [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button[hidden] { display: none !important; }
    [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button[data-action="copy"],
    [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button[data-action="retranslate"],
    [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button[data-action="visibility"] {
      display: none !important;
    }
    [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button[data-action="more"] {
      display: grid !important;
      width: 26px !important;
      height: 26px !important;
      min-height: 26px !important;
      padding: 0 0 4px !important;
      place-items: center !important;
      border: 1px solid color-mix(in srgb, currentColor 14%, transparent) !important;
      border-radius: 999px !important;
      background: color-mix(in srgb, var(--pi-bilingual-surface) 94%, #6558d9 6%) !important;
      box-shadow: 0 2px 8px color-mix(in srgb, var(--pi-bilingual-color) 10%, transparent) !important;
      font-size: 12px !important;
      letter-spacing: 1px !important;
    }
    [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_TOUCH_EXPANDED_ATTRIBUTE}]
      > [${TRANSLATION_ACTIONS_ATTRIBUTE}] {
      position: relative !important;
      inset: auto !important;
      width: fit-content !important;
      height: auto !important;
      max-width: 100% !important;
      margin: .36em 0 0 auto !important;
      justify-content: flex-end !important;
      border: 1px solid color-mix(in srgb, var(--pi-bilingual-color) 12%, transparent) !important;
      border-radius: 9px !important;
      padding: 2px !important;
      opacity: .92 !important;
      pointer-events: auto !important;
      background: color-mix(in srgb, var(--pi-bilingual-surface) 97%, #6558d9 3%) !important;
      box-shadow: 0 5px 16px color-mix(in srgb, var(--pi-bilingual-color) 10%, transparent) !important;
    }
    [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_TOUCH_EXPANDED_ATTRIBUTE}]
      > [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button[data-action="copy"],
    [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_TOUCH_EXPANDED_ATTRIBUTE}]
      > [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button[data-action="retranslate"],
    [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_TOUCH_EXPANDED_ATTRIBUTE}]
      > [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button[data-action="visibility"] {
      display: inline-flex !important;
      align-items: center !important;
    }
    [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_HIDDEN_ATTRIBUTE}] > [${TRANSLATION_ACTIONS_ATTRIBUTE}] {
      position: relative !important;
      inset: auto !important;
      width: fit-content !important;
      height: auto !important;
      margin-top: .28em !important;
      border: 0 !important;
      padding: 0 !important;
      background: transparent !important;
      box-shadow: none !important;
    }
    [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_HIDDEN_ATTRIBUTE}]
      > [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button[data-action="visibility"] {
      display: inline-flex !important;
      align-items: center !important;
    }
    [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_HIDDEN_ATTRIBUTE}]
      > [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button[data-action="more"] {
      display: none !important;
    }
    [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_HIDDEN_ATTRIBUTE}] > [${TRANSLATION_TEXT_ATTRIBUTE}] {
      display: none !important;
    }
    [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_HIDDEN_ATTRIBUTE}] {
      margin-bottom: .5em !important;
      opacity: .72 !important;
    }
    @media (any-hover: none) {
      [${TRANSLATION_ACTIONS_ATTRIBUTE}] {
        position: relative !important;
        inset: auto !important;
        width: fit-content !important;
        height: auto !important;
        margin-top: .28em !important;
        border: 0 !important;
        padding: 0 !important;
        opacity: .72 !important;
        pointer-events: auto !important;
        background: transparent !important;
        box-shadow: none !important;
      }
      [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button[data-action="more"] {
        display: inline-flex !important;
        align-items: center !important;
      }
      [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_TOUCH_EXPANDED_ATTRIBUTE}]
        > [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button[data-action="copy"],
      [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_TOUCH_EXPANDED_ATTRIBUTE}]
        > [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button[data-action="retranslate"],
      [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_TOUCH_EXPANDED_ATTRIBUTE}]
        > [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button[data-action="visibility"] {
        display: inline-flex !important;
        align-items: center !important;
      }
      [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_HIDDEN_ATTRIBUTE}]
        > [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button[data-action="visibility"] {
        display: inline-flex !important;
        align-items: center !important;
      }
      [${TRANSLATION_ATTRIBUTE}][${TRANSLATION_HIDDEN_ATTRIBUTE}]
        > [${TRANSLATION_ACTIONS_ATTRIBUTE}] > button[data-action="more"] {
        display: none !important;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      [${TRANSLATION_ACTIONS_ATTRIBUTE}] { transition: none !important; }
    }
    li > [${TRANSLATION_ATTRIBUTE}] { margin-bottom: .35em !important; }
    li > [${TRANSLATION_PENDING_ATTRIBUTE}] { margin-bottom: .35em !important; }
    [${ERROR_ATTRIBUTE}] {
      all: initial !important;
      display: flex !important;
      box-sizing: border-box !important;
      width: auto !important;
      margin: .28em 0 .72em !important;
      align-items: center !important;
      gap: .65em !important;
      border-left: 2px solid color-mix(in srgb, var(--pi-bilingual-color) 20%, #d97706 80%) !important;
      padding: .18em 0 .18em .72em !important;
      color: color-mix(in srgb, var(--pi-bilingual-color) 78%, #92400e 22%) !important;
      background: transparent !important;
      font-family: var(--pi-bilingual-font) !important;
      font-size: var(--pi-bilingual-size) !important;
      font-style: normal !important;
      font-weight: 400 !important;
      line-height: 1.45 !important;
    }
    [${ERROR_ATTRIBUTE}] > span {
      all: initial !important;
      min-width: 0 !important;
      flex: 1 1 auto !important;
      color: inherit !important;
      font: inherit !important;
      overflow-wrap: anywhere !important;
    }
    [${ERROR_ATTRIBUTE}] > button {
      all: initial !important;
      flex: 0 0 auto !important;
      min-height: 28px !important;
      box-sizing: border-box !important;
      border: 1px solid color-mix(in srgb, currentColor 20%, transparent) !important;
      border-radius: 6px !important;
      padding: 4px 8px !important;
      color: inherit !important;
      background: color-mix(in srgb, currentColor 7%, transparent) !important;
      font: 600 11px/1.2 var(--pi-bilingual-font) !important;
      cursor: pointer !important;
      white-space: nowrap !important;
    }
    [${ERROR_ATTRIBUTE}] > button:hover { background: color-mix(in srgb, currentColor 12%, transparent) !important; }
    [${ERROR_ATTRIBUTE}] > button:focus-visible { outline: 2px solid #6366f1 !important; outline-offset: 2px !important; }
    li > [${ERROR_ATTRIBUTE}] { margin-bottom: .35em !important; }
  `;
  (document.head ?? document.documentElement).append(style);
}

function removeTranslationStyle(): void {
  document.getElementById(STYLE_ID)?.remove();
}

function pageIdentity(value: string): string {
  try {
    const url = new URL(value);
    url.hash = '';
    return url.href;
  } catch {
    return value.split('#')[0] ?? value;
  }
}

export function createBilingualPageTranslator(
  options: BilingualPageTranslatorOptions,
): BilingualPageTranslator {
  const logoUrl = browser.runtime.getURL('/brand/pi_logo.png');
  let currentState: BilingualPageState = { ...EMPTY_BILINGUAL_PAGE_STATE };
  let translationStyle: BilingualPageTranslationStyle = 'standard';

  const syncDocumentStyleAttributes = (): void => {
    const active = currentState.phase !== 'idle' || blocks.some((block) => Boolean(block.translation?.isConnected));
    if (!active || translationStyle === 'standard') {
      document.documentElement.removeAttribute('data-pi-bilingual-style');
    } else {
      document.documentElement.setAttribute('data-pi-bilingual-style', translationStyle);
    }
    if (!active || bilingualPageDisplayMode(currentState) !== 'translation') {
      document.documentElement.removeAttribute('data-pi-bilingual-translation-only');
    } else {
      document.documentElement.setAttribute('data-pi-bilingual-translation-only', 'true');
    }
  };

  const handleBilingualStyleStorageChange = (
    changes: Record<string, { newValue?: unknown }>,
    area: string,
  ): void => {
    if (disposed || area !== 'local' || !(BILINGUAL_PAGE_STYLE_STORAGE_KEY in changes)) return;
    const nextStyle = normalizeBilingualPageStyle(changes[BILINGUAL_PAGE_STYLE_STORAGE_KEY]?.newValue);
    if (nextStyle === translationStyle) return;
    translationStyle = nextStyle;
    syncDocumentStyleAttributes();
    publishState();
  };
  const handleBlurRevealClick = (event: MouseEvent): void => {
    if (translationStyle !== 'blur' || bilingualPageDisplayMode(currentState) === 'translation') return;
    const target = event.target instanceof Element ? event.target : null;
    if (!target || target.closest(`[${TRANSLATION_ACTIONS_ATTRIBUTE}], button, a`)) return;
    const blockEl = target.closest<HTMLElement>(`[${TRANSLATION_ATTRIBUTE}]`);
    if (!blockEl) return;
    const selection = window.getSelection();
    if (selection && !selection.isCollapsed) return;
    blockEl.toggleAttribute('data-pi-bilingual-revealed');
  };
  document.addEventListener('click', handleBlurRevealClick);
  browser.storage.onChanged.addListener(handleBilingualStyleStorageChange);
  void browser.storage.local.get(BILINGUAL_PAGE_STYLE_STORAGE_KEY).then((stored) => {
    if (disposed) return;
    const initialStyle = normalizeBilingualPageStyle(stored[BILINGUAL_PAGE_STYLE_STORAGE_KEY]);
    if (initialStyle !== translationStyle) {
      translationStyle = initialStyle;
      syncDocumentStyleAttributes();
      if (currentState.phase !== 'idle') publishState();
    }
  }).catch(() => undefined);
  let blocks: BilingualBlock[] = [];
  let queue: BilingualBlock[] = [];
  let observer: IntersectionObserver | undefined;
  let activeRequestId: string | undefined;
  let activeTask: Promise<void> | undefined;
  let taskRevision = 0;
  let sourcePageIdentity = '';
  let articleContainer: HTMLElement | undefined;
  let mutationObserver: MutationObserver | undefined;
  let mutationTimer: number | undefined;
  let emptyCandidateScans = 0;
  let navigationTimer: number | undefined;
  let disposed = false;
  let singleParagraphMode=false;
  let controlHost: HTMLElement | undefined;
  let controlThemeCleanup: (() => void) | undefined;
  let controlCollapsed = false;
  let controlCollapseUserSet = false;
  let launcherHost: HTMLElement | undefined;
  let launcherThemeCleanup: (() => void) | undefined;
  let launcherRefreshTimer: number | undefined;
  let launcherNavigationTimer: number | undefined;
  let launcherPlacementTimer: number | undefined;
  let launcherLastScrollAt = 0;
  let launcherPageIdentity = '';
  let launcherDismissedPageIdentity = '';
  let launcherCandidateCount = 0;
  let launcherCandidateTruncated = false;
  let consecutiveIsolatedFailures = 0;
  let actionsHintClaimed = false;
  const interactiveSuspensions = new Set<string>();
  const interactionPreemptedRequestIds = new Set<string>();
  let resumeAfterInteractive = false;
  let pendingLanguageSwitch: SupportedTargetLanguage | undefined;
  let scopePreviewActive = false;
  let resumeAfterScopePreview = false;
  let scopePreviewBlocks: BilingualBlock[] = [];
  let scopeDraftExcludedElements = new Set<HTMLElement>();
  let scopeActivePreset: ScopePreset = 'custom';
  const scopeExcludedElements = new Set<HTMLElement>();
  let activeSessionDescriptor: BilingualPageSessionDescriptor | undefined;
  let sessionDocumentSignatures: string[] = [];
  let sessionExcludedSignatures = new Set<string>();
  let sessionPersistenceTimer: number | undefined;
  let sessionWriteTail: Promise<void> = Promise.resolve();
  let resultCopyFeedback: string | undefined;
  let resultCopyFeedbackTimer: number | undefined;
  let scheduleSessionStatePersistence: () => void = () => undefined;
  let persistSessionBlock: (block: BilingualBlock) => Promise<void> = async () => undefined;
  let applyBlockDisplayMode: (block: BilingualBlock) => void = () => undefined;
  let restoreBlockSource: (block: BilingualBlock) => void = () => undefined;
  const originalSourceAriaHidden = new WeakMap<HTMLElement, string | null>();

  const exportResult = (): DocumentTranslationExport => buildDocumentTranslationExport(
    blocks.map((block) => ({
      sourceText: block.text,
      ...(block.status === 'done' && block.translatedText
        ? { translatedText: block.translatedText }
        : {}),
    })),
    { contentTruncated: currentState.contentTruncated === true },
  );

  const copyFullTranslationResult = async (
    mode: 'translation' | 'bilingual',
  ): Promise<void> => {
    const result = exportResult();
    const text = mode === 'translation' ? result.translationText : result.bilingualMarkdown;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      resultCopyFeedback = mode === 'translation'
        ? msg`已复制 ${result.blockCount} 段译文`
        : msg`已复制双语 Markdown · ${result.blockCount} 段`;
    } catch {
      resultCopyFeedback = t('复制失败，请检查剪贴板权限');
    }
    if (resultCopyFeedbackTimer !== undefined) window.clearTimeout(resultCopyFeedbackTimer);
    renderControl();
    resultCopyFeedbackTimer = window.setTimeout(() => {
      resultCopyFeedback = undefined;
      resultCopyFeedbackTimer = undefined;
      renderControl();
    }, 2_600);
  };

  const downloadFullTranslationResult = (
    format: DocumentTranslationExportFormat,
  ): void => {
    try {
      const result = exportResult();
      const download = documentTranslationDownload(result, format, 'webpage');
      triggerDocumentTranslationDownload(download);
      const partialLabel = result.complete
        ? ''
        : result.contentTruncated
          ? t(' · 部分结果 · 页面仍有后续正文')
          : msg` · 部分结果 ${result.blockCount}/${result.totalBlockCount} 段`;
      resultCopyFeedback = (format === 'translation-markdown'
        ? t('已下载纯译文 Markdown')
        : format === 'bilingual-markdown'
          ? t('已下载双语 Markdown')
          : t('已下载可打印 HTML')) + partialLabel;
    } catch (error) {
      resultCopyFeedback = error instanceof Error ? error.message : t('导出失败，请重试');
    }
    if (resultCopyFeedbackTimer !== undefined) window.clearTimeout(resultCopyFeedbackTimer);
    renderControl();
    resultCopyFeedbackTimer = window.setTimeout(() => {
      resultCopyFeedback = undefined;
      resultCopyFeedbackTimer = undefined;
      renderControl();
    }, 2_800);
  };

  const assignSessionSignatures = (candidates: BilingualBlock[]): void => {
    const occurrences = new Map<string, number>();
    for (const block of candidates) {
      const base = blockSignature(block);
      const occurrence = occurrences.get(base) ?? 0;
      occurrences.set(base, occurrence + 1);
      block.sessionSignature = bilingualPageSessionBlockSignature(
        block.element.tagName,
        block.text,
        occurrence,
      );
    }
  };

  const sessionDescriptor = (
    targetLanguage: SupportedTargetLanguage,
  ): BilingualPageSessionDescriptor => {
    const config = options.requestConfig();
    return {
      pageKey: bilingualPageSessionPageKey(pageIdentity(options.pageUrl())),
      targetLanguage,
      sourceLanguage: config.sourceLanguage,
      style: config.style,
      contentMode: config.contentMode,
    };
  };

  const sessionActivity = (): BilingualPageSessionActivity => {
    if (currentState.phase === 'paused' && currentState.pauseReason === 'user') return 'paused';
    if (currentState.phase === 'stopped' || currentState.phase === 'error') return 'stopped';
    return 'active';
  };

  const sessionUpdate = (block?: BilingualPageSessionBlock): BilingualPageSessionUpdate | undefined => {
    if (!activeSessionDescriptor || !sessionDocumentSignatures.length) return undefined;
    return {
      descriptor: activeSessionDescriptor,
      documentSignatures: [...sessionDocumentSignatures],
      excludedSignatures: [...sessionExcludedSignatures]
        .filter((signature) => sessionDocumentSignatures.includes(signature)),
      displayMode: bilingualPageDisplayMode(currentState),
      translationsHidden: currentState.translationsHidden,
      controlCollapsed,
      activity: sessionActivity(),
      ...(block ? { block } : {}),
    };
  };

  const fullSessionUpdate = (): BilingualPageSessionUpdate | undefined => {
    const update = sessionUpdate();
    if (!update) return undefined;
    return {
      ...update,
      blocks: blocks.flatMap((block) => {
        const translatedText = block.translatedText?.trim();
        return block.status === 'done' && block.sessionSignature && translatedText
          ? [{
              signature: block.sessionSignature,
              translatedText,
              hidden: block.translation?.hasAttribute(TRANSLATION_HIDDEN_ATTRIBUTE) ?? false,
            }]
          : [];
      }),
      replaceBlocks: true,
    };
  };

  const enqueueSessionWrite = (update: BilingualPageSessionUpdate): Promise<void> => {
    const retainLocally = currentState.retainedLocally === true;
    const write = sessionWriteTail.catch(() => undefined).then(async () => {
      const response = await browser.runtime.sendMessage({
        type: 'SAVE_BILINGUAL_PAGE_SESSION',
        payload: update,
      } satisfies RuntimeMessage) as BilingualPageSessionResponse;
      if (!response.ok) throw new Error(response.error.message);
      if (retainLocally) {
        try {
          const retainedResponse = await browser.runtime.sendMessage({
            type: 'SAVE_RETAINED_BILINGUAL_PAGE_SESSION',
            payload: update,
          } satisfies RuntimeMessage) as BilingualPageSessionResponse;
          if (!retainedResponse.ok) throw new Error(retainedResponse.error.message);
          if (currentState.retentionError) {
            delete currentState.retentionError;
            delete currentState.retentionMessage;
            publishState();
          }
        } catch (error) {
          currentState = {
            ...currentState,
            retentionMessage: error instanceof Error
              ? error.message
              : t('无法更新本机保留的网页译文。'),
            retentionError: true,
          };
          publishState();
          throw error;
        }
      }
    });
    sessionWriteTail = write.catch(() => undefined);
    return sessionWriteTail;
  };

  const enqueueRetainedSessionWrite = (
    update: BilingualPageSessionUpdate,
  ): Promise<void> => {
    const write = sessionWriteTail.catch(() => undefined).then(async () => {
      const response = await browser.runtime.sendMessage({
        type: 'SAVE_RETAINED_BILINGUAL_PAGE_SESSION',
        payload: update,
      } satisfies RuntimeMessage) as BilingualPageSessionResponse;
      if (!response.ok) throw new Error(response.error.message);
    });
    sessionWriteTail = write.catch(() => undefined);
    return write;
  };

  const persistSessionState = async (): Promise<void> => {
    const update = sessionUpdate();
    if (update) await enqueueSessionWrite(update);
  };

  scheduleSessionStatePersistence = (): void => {
    if (!activeSessionDescriptor || !sessionDocumentSignatures.length || disposed) return;
    if (sessionPersistenceTimer !== undefined) window.clearTimeout(sessionPersistenceTimer);
    sessionPersistenceTimer = window.setTimeout(() => {
      sessionPersistenceTimer = undefined;
      void persistSessionState();
    }, 120);
  };

  const discardSession = async (
    descriptor = activeSessionDescriptor,
  ): Promise<void> => {
    if (!descriptor) return;
    if (sessionPersistenceTimer !== undefined) window.clearTimeout(sessionPersistenceTimer);
    sessionPersistenceTimer = undefined;
    await sessionWriteTail.catch(() => undefined);
    await browser.runtime.sendMessage({
      type: 'CLEAR_BILINGUAL_PAGE_SESSION',
      payload: { descriptor },
    } satisfies RuntimeMessage).catch(() => undefined);
  };

  const discardRetainedSession = async (
    descriptor = activeSessionDescriptor,
  ): Promise<void> => {
    if (!descriptor) return;
    await sessionWriteTail.catch(() => undefined);
    await browser.runtime.sendMessage({
      type: 'CLEAR_RETAINED_BILINGUAL_PAGE_SESSION',
      payload: { descriptor },
    } satisfies RuntimeMessage).then((response: BilingualPageSessionResponse) => {
      if (!response.ok) throw new Error(response.error.message);
    });
  };

  const readSession = async (
    descriptor: BilingualPageSessionDescriptor,
  ): Promise<BilingualPageSessionSnapshot | undefined> => {
    try {
      const response = await browser.runtime.sendMessage({
        type: 'GET_BILINGUAL_PAGE_SESSION',
        payload: { descriptor },
      } satisfies RuntimeMessage) as BilingualPageSessionResponse;
      return response.ok ? response.data.session : undefined;
    } catch {
      return undefined;
    }
  };

  const readRetainedSession = async (
    descriptor: BilingualPageSessionDescriptor,
  ): Promise<BilingualPageSessionSnapshot | undefined> => {
    try {
      const response = await browser.runtime.sendMessage({
        type: 'GET_RETAINED_BILINGUAL_PAGE_SESSION',
        payload: { descriptor },
      } satisfies RuntimeMessage) as BilingualPageSessionResponse;
      return response.ok ? response.data.session : undefined;
    } catch {
      return undefined;
    }
  };

  const snapshot = (): BilingualPageState => ({
    ...currentState,
    ...(translationStyle !== 'standard' ? { translationStyle } : {}),
  });

  const publishState = (): void => {
    if (disposed) return;
    syncDocumentStyleAttributes();
    renderControl();
    options.onStateChange(snapshot());
  };

  const publish = (): void => {
    publishState();
    scheduleSessionStatePersistence();
  };

  const setRetention = async (enabled: boolean): Promise<BilingualPageState> => {
    const descriptor = activeSessionDescriptor;
    if (!descriptor || currentState.phase === 'idle') return snapshot();
    if (enabled === (currentState.retainedLocally === true) && !currentState.retentionError) {
      return snapshot();
    }
    delete currentState.retentionMessage;
    delete currentState.retentionError;
    currentState = { ...currentState, retainedLocally: enabled };
    publishState();
    try {
      if (enabled) {
        const update = fullSessionUpdate();
        if (!update) throw new Error('当前网页译文尚未准备好。');
        await enqueueRetainedSessionWrite(update);
      } else {
        await discardRetainedSession(descriptor);
      }
      publish();
    } catch (error) {
      currentState = {
        ...currentState,
        retainedLocally: !enabled,
        retentionMessage: error instanceof Error
          ? error.message
          : enabled
            ? t('无法在本机保留当前网页译文。')
            : t('无法清除本机保留的网页译文。'),
        retentionError: true,
      };
      publishState();
    }
    return snapshot();
  };

  const setState = (next: Partial<BilingualPageState>): void => {
    currentState = { ...currentState, ...next };
    publish();
  };

  const translatedCount = (): number => blocks.filter((block) => block.status === 'done').length;
  const failedCount = (): number => blocks.filter((block) => block.status === 'error').length;

  const syncCounts = (): void => {
    const restoredBlocks = blocks.filter(
      (block) => block.status === 'done' && block.restoredFromSession,
    );
    const restored = restoredBlocks.length;
    currentState = {
      ...currentState,
      total: blocks.length,
      translated: translatedCount(),
      failed: failedCount(),
      ...(restored ? { restored } : {}),
      ...(restored ? {
        restoredFrom: restoredBlocks.some((block) => block.restoredFromLocal)
          ? 'local' as const
          : 'session' as const,
      } : {}),
    };
    if (!restored) {
      delete currentState.restored;
      delete currentState.restoredFrom;
    }
  };

  const cancelActiveRequest = (): void => {
    if (!activeRequestId) return;
    const requestId = activeRequestId;
    activeRequestId = undefined;
    void browser.runtime.sendMessage({
      type: 'CANCEL_TRANSLATION',
      payload: { requestId },
    } satisfies RuntimeMessage).catch(() => undefined);
  };

  const removeInjectedContent = (): void => {
    mutationObserver?.disconnect();
    mutationObserver = undefined;
    if (mutationTimer !== undefined) window.clearTimeout(mutationTimer);
    mutationTimer = undefined;
    for (const block of blocks) {
      clearBlockPending(block);
      restoreBlockSource(block);
      block.translation?.remove();
      block.errorElement?.remove();
    }
    document.querySelectorAll(
      `[${TRANSLATION_ATTRIBUTE}], [${TRANSLATION_PENDING_ATTRIBUTE}], [${ERROR_ATTRIBUTE}]`,
    ).forEach((element) => element.remove());
    blocks = [];
    queue = [];
    observer?.disconnect();
    observer = undefined;
    articleContainer = undefined;
    emptyCandidateScans = 0;
    removeTranslationStyle();
  };

  const destroyControl = (): void => {
    window.removeEventListener('resize', placeControl);
    window.visualViewport?.removeEventListener('resize', placeControl);
    controlThemeCleanup?.();
    controlThemeCleanup = undefined;
    controlHost?.remove();
    controlHost = undefined;
  };

  const scheduleLauncherPlacement = (delayMs = 0): void => {
    if (launcherPlacementTimer !== undefined) window.clearTimeout(launcherPlacementTimer);
    launcherPlacementTimer = window.setTimeout(placeLauncher, delayMs);
  };

  const handleLauncherScroll = (): void => {
    launcherLastScrollAt = Date.now();
    scheduleLauncherPlacement(220);
  };

  const handleLauncherViewportChange = (): void => scheduleLauncherPlacement();

  const destroyLauncher = (): void => {
    if (launcherPlacementTimer !== undefined) window.clearTimeout(launcherPlacementTimer);
    launcherPlacementTimer = undefined;
    window.removeEventListener('scroll', handleLauncherScroll, true);
    window.removeEventListener('resize', handleLauncherViewportChange);
    window.visualViewport?.removeEventListener('resize', handleLauncherViewportChange);
    launcherThemeCleanup?.();
    launcherThemeCleanup = undefined;
    launcherHost?.remove();
    launcherHost = undefined;
  };

  const stopLauncherNavigationMonitor = (): void => {
    if (launcherNavigationTimer !== undefined) window.clearInterval(launcherNavigationTimer);
    launcherNavigationTimer = undefined;
  };

  const ensureLauncherNavigationMonitor = (): void => {
    if (launcherNavigationTimer !== undefined) return;
    launcherNavigationTimer = window.setInterval(() => {
      if (pageIdentity(options.pageUrl()) !== launcherPageIdentity) {
        discoverLauncher();
      } else if (Date.now() - launcherLastScrollAt > 240) {
        scheduleLauncherPlacement();
      }
    }, 1_000);
  };

  const rectanglesOverlap = (first: DOMRect, second: DOMRect, gap = 8): boolean => (
    first.left < second.right + gap &&
    first.right > second.left - gap &&
    first.top < second.bottom + gap &&
    first.bottom > second.top - gap
  );

  const piOverlayObstacles = (): DOMRect[] => {
    const overlay = document.getElementById('tex-selection-translator-root');
    const root = overlay?.shadowRoot;
    if (!overlay || !root) return [];
    const view = overlay.dataset.piView;
    const selector = view === 'sidebar'
      ? '.surface.sidebar'
      : view === 'sidebar-collapsed'
        ? '.collapsed-tab'
        : view === 'card' || view === 'notice'
          ? '.surface.card'
          : '';
    if (!selector) return [];
    return [...root.querySelectorAll<HTMLElement>(selector)]
      .filter((element) => elementVisible(element))
      .map((element) => element.getBoundingClientRect())
      .filter((rect) => rect.width >= 20 && rect.height >= 20);
  };

  function placeControl(): void {
    if (!controlHost?.isConnected) return;
    const rect = controlHost.getBoundingClientRect();
    const obstacles = piOverlayObstacles();
    // Prefer free space beside the selection card/sidebar. On narrow screens
    // the control remains above it so confirmation and cancel stay reachable.
    const right = new DOMRect(innerWidth - 16 - rect.width, rect.top, rect.width, rect.height);
    const left = new DOMRect(16, rect.top, rect.width, rect.height);
    const useLeft = obstacles.some(obstacle => rectanglesOverlap(right, obstacle)) &&
      !obstacles.some(obstacle => rectanglesOverlap(left, obstacle));
    controlHost.style.left = useLeft ? '16px' : 'auto';
    controlHost.style.right = useLeft ? 'auto' : '16px';
  }

  const fixedPageObstaclesAt = (rect: DOMRect): DOMRect[] => {
    const margin = 8;
    const left = Math.max(1, rect.left - margin);
    const right = Math.min(innerWidth - 1, rect.right + margin);
    const top = Math.max(1, rect.top - margin);
    const bottom = Math.min(innerHeight - 1, rect.bottom + margin);
    const xValues = [left, (left + right) / 2, right];
    const yValues = [top, (top + bottom) / 2, bottom];
    const obstacles = new Map<HTMLElement, DOMRect>();
    for (const x of xValues) {
      for (const y of yValues) {
        for (const element of document.elementsFromPoint(x, y)) {
          if (
            element === launcherHost ||
            element === document.documentElement ||
            element === document.body ||
            element.id === LAUNCHER_HOST_ID ||
            element.id === CONTROL_HOST_ID ||
            element.id === 'tex-selection-translator-root'
          ) continue;
          let candidate = element instanceof HTMLElement ? element : element.parentElement;
          while (candidate && candidate !== document.body) {
            const style = getComputedStyle(candidate);
            if (style.position === 'fixed' || style.position === 'sticky') {
              const candidateRect = candidate.getBoundingClientRect();
              const viewportArea = Math.max(1, innerWidth * innerHeight);
              if (
                style.display !== 'none' &&
                style.visibility !== 'hidden' &&
                style.pointerEvents !== 'none' &&
                Number.parseFloat(style.opacity || '1') > 0.05 &&
                candidateRect.width >= 20 &&
                candidateRect.height >= 20 &&
                candidateRect.width * candidateRect.height < viewportArea * 0.58
              ) obstacles.set(candidate, candidateRect);
              break;
            }
            candidate = candidate.parentElement;
          }
        }
      }
    }
    return [...obstacles.values()];
  };

  function placeLauncher(): void {
    launcherPlacementTimer = undefined;
    if (!launcherHost?.isConnected) return;
    const currentRect = launcherHost.getBoundingClientRect();
    const width = Math.max(1, currentRect.width);
    const height = Math.max(1, currentRect.height);
    const edge = 14;
    const baseBottom = 18;
    const lift = Math.max(52, height + 14);
    const piObstacles = piOverlayObstacles();
    const rightSideOccupied = piObstacles.some((rect) => (
      rect.right > innerWidth / 2 && rect.height > innerHeight * 0.35
    ));
    const preferredSide: 'left' | 'right' = rightSideOccupied ? 'left' : 'right';
    const alternateSide: 'left' | 'right' = preferredSide === 'right' ? 'left' : 'right';
    const placements: Array<{ side: 'left' | 'right'; level: number; bottom?: number }> = [
      { side: preferredSide, level: 0 },
      { side: preferredSide, level: 1 },
      { side: alternateSide, level: 0 },
      { side: preferredSide, level: 2 },
      { side: alternateSide, level: 1 },
      { side: preferredSide, level: 3 },
      { side: alternateSide, level: 2 },
      { side: alternateSide, level: 3 },
    ];
    // A tall card can occupy every fixed lift. Try its actual upper edge too.
    for (const obstacle of piObstacles) {
      const bottom = innerHeight - obstacle.top + 8;
      placements.push({ side: preferredSide, level: 4, bottom }, { side: alternateSide, level: 4, bottom });
    }
    let selected = placements[0]!;
    let selectedBottom = baseBottom;
    let found = false;
    for (const placement of placements) {
      const bottomOffset = placement.bottom ?? baseBottom + placement.level * lift;
      const left = placement.side === 'left' ? edge : innerWidth - edge - width;
      const top = innerHeight - bottomOffset - height;
      if (left < 0 || top < 4) continue;
      const candidateRect = new DOMRect(left, top, width, height);
      const obstacles = [...piObstacles, ...fixedPageObstaclesAt(candidateRect)];
      if (obstacles.some((obstacle) => rectanglesOverlap(candidateRect, obstacle))) continue;
      selected = placement;
      selectedBottom = bottomOffset;
      found = true;
      break;
    }
    if (!found && piObstacles.length && document.getElementById('tex-selection-translator-root')?.dataset.piView === 'card') {
      // An idle launcher yields to the active card when no viewport space fits.
      launcherHost.style.visibility = 'hidden';
      launcherHost.dataset.piPlacement = 'suppressed-by-card';
      return;
    }
    launcherHost.style.left = selected.side === 'left' ? `${edge}px` : 'auto';
    launcherHost.style.right = selected.side === 'right' ? `${edge}px` : 'auto';
    launcherHost.style.bottom = `${selectedBottom}px`;
    launcherHost.style.visibility = 'visible';
    launcherHost.dataset.piPlacement = selected.bottom !== undefined
      ? `above-${selected.side}`
      : selected.level === 0
      ? `bottom-${selected.side}`
      : `raised-${selected.side}-${selected.level}`;
  }

  const renderLauncher = (): void => {
    if (
      disposed ||
      currentState.phase !== 'idle' ||
      scopePreviewActive ||
      launcherCandidateCount === 0
    ) {
      destroyLauncher();
      return;
    }
    if (!launcherHost?.isConnected) {
      launcherHost = document.createElement('div');
      launcherHost.id = LAUNCHER_HOST_ID;
      launcherHost.style.cssText = 'all:initial;position:fixed;z-index:2147483647;right:14px;bottom:18px;visibility:hidden;';
      const shadow = launcherHost.attachShadow({ mode: 'open' });
      shadow.innerHTML = uiHtml`
        <style>
          :host { color-scheme: light dark; }
          .launcher { position:relative;display:flex;align-items:center;gap:0;box-sizing:border-box;border:1px solid rgba(148,163,184,.3);border-radius:11px;padding:3px 4px;color:#30394c;background:rgba(255,255,255,.97);box-shadow:0 3px 12px rgba(15,23,42,.08);font:11px/1.2 Inter,"Segoe UI","Microsoft YaHei",sans-serif;backdrop-filter:blur(10px); }
          button { min-height:32px;box-sizing:border-box;border:0;border-radius:7px;padding:5px 8px;color:#5b6170;background:transparent;cursor:pointer;font:620 11px/1.2 inherit;white-space:nowrap; }
          button:hover { color:#4f46d8;background:#f5f5fb; }
          button[data-action="start"] { display:inline-flex;align-items:center;padding:4px 10px 4px 7px;color:#30394c;background:transparent; }
          button[data-action="start"]:hover { color:#4f46d8;background:#f5f5fb; }
          .mark-shell { display:grid;width:22px;height:22px;margin-right:6px;place-items:center; }
          .mark { display:block;width:16px;height:14px;object-fit:contain; }
          .launcher-copy { display:flex;align-items:baseline; }
          .launcher-copy strong { font:750 11.5px/1.2 inherit; }
          .count { margin-left:4px;opacity:.82;font-size:10px;font-weight:550; }
          button[data-action="scope"] { position:relative;margin-left:2px;padding-left:10px;color:#727b8b; }
          button[data-action="scope"]::before { position:absolute;left:0;top:8px;width:1px;height:16px;background:#e4e7ec;content:""; }
          button[data-action="dismiss"] { min-width:28px;padding-inline:4px;color:#98a0ae;font-size:15px;font-weight:450; }
          details.more { position:relative;display:none; }
          details.more > summary { display:grid;place-items:center;width:30px;min-height:30px;box-sizing:border-box;border-radius:999px;color:#697386;cursor:pointer;font:700 14px/1 inherit;list-style:none; }
          details.more > summary::-webkit-details-marker { display:none; }
          details.more > summary:hover,details.more[open] > summary { background:#f0efff;color:#5a50d6; }
          .menu { position:absolute;right:0;bottom:calc(100% + 7px);display:grid;min-width:112px;box-sizing:border-box;border:1px solid rgba(99,102,241,.2);border-radius:10px;padding:5px;background:rgba(255,255,255,.98);box-shadow:0 10px 28px rgba(15,23,42,.18); }
          .menu button { width:100%;border-radius:7px;text-align:left; }
          @media (prefers-color-scheme: dark) { .launcher{color:#e5e9f0;border-color:#3c4553;background:rgba(24,31,43,.97);box-shadow:0 4px 14px rgba(0,0,0,.24)} .mark{filter:brightness(0) invert(1)} button,button[data-action="start"]{color:#d8dde6} button:hover,button[data-action="start"]:hover,details.more > summary:hover,details.more[open] > summary{color:#c7c3ff;background:#2a3140} button[data-action="scope"]{color:#aab2c0}button[data-action="scope"]::before{background:#3c4553}button[data-action="dismiss"],details.more > summary{color:#8f99aa}.menu{border-color:#3c4553;background:rgba(24,31,43,.98);box-shadow:0 10px 28px rgba(0,0,0,.32)} }
          @media (max-width:520px) { .launcher{padding:2px} button{min-height:32px}.count,.launcher>button[data-action="scope"],.launcher>button[data-action="dismiss"]{display:none}details.more{display:block} }
          ${productTheme}
          ${productBilingualControl}
        </style>
        <div class="launcher" role="group" aria-label="网页正文翻译">
          <button type="button" data-action="start"><span class="mark-shell"><img class="mark" src="${logoUrl}" alt="" aria-hidden="true" /></span><span class="launcher-copy"><strong>译全文</strong><span class="count"></span></span></button>
          <button type="button" data-action="scope">范围</button>
          <button type="button" data-action="dismiss" aria-label="暂时隐藏译全文入口" title="暂时隐藏">×</button>
          <details class="more">
            <summary aria-label="更多正文翻译操作" title="更多">•••</summary>
            <div class="menu" role="menu">
              <button type="button" data-action="scope-menu" role="menuitem">调整范围</button>
              <button type="button" data-action="dismiss-menu" role="menuitem">暂时隐藏</button>
            </div>
          </details>
        </div>`;
      shadow.querySelector<HTMLButtonElement>('button[data-action="start"]')
        ?.addEventListener('click', () => {
          destroyLauncher();
          void start(options.preferredTargetLanguage());
        });
      shadow.querySelectorAll<HTMLButtonElement>(
        'button[data-action="scope"],button[data-action="scope-menu"]',
      ).forEach((button) => button.addEventListener('click', () => beginScopePreview()));
      shadow.querySelectorAll<HTMLButtonElement>(
        'button[data-action="dismiss"],button[data-action="dismiss-menu"]',
      ).forEach((button) => button.addEventListener('click', () => {
          launcherDismissedPageIdentity = pageIdentity(options.pageUrl());
          destroyLauncher();
        }));
      document.documentElement.append(launcherHost);
      launcherThemeCleanup = bindTheme(shadow, true);
      window.addEventListener('scroll', handleLauncherScroll, true);
      window.addEventListener('resize', handleLauncherViewportChange);
      window.visualViewport?.addEventListener('resize', handleLauncherViewportChange);
    }
    const shadow = launcherHost.shadowRoot;
    const count = shadow?.querySelector<HTMLElement>('.count');
    const startButton = shadow?.querySelector<HTMLButtonElement>('button[data-action="start"]');
    if (count) count.textContent = msg`· ${launcherCandidateCount}${launcherCandidateTruncated ? '+' : ''} 段`;
    startButton?.setAttribute(
      'aria-label',
      launcherCandidateTruncated
        ? msg`翻译网页正文，已快速识别至少 ${launcherCandidateCount} 段`
        : msg`翻译网页正文，已识别 ${launcherCandidateCount} 段`,
    );
    scheduleLauncherPlacement();
  };

  const discoverLauncher = (): void => {
    if (launcherRefreshTimer !== undefined) window.clearTimeout(launcherRefreshTimer);
    launcherRefreshTimer = undefined;
    if (disposed || !options.launcherEnabled() || options.launcherSuppressed()) {
      destroyLauncher();
      stopLauncherNavigationMonitor();
      return;
    }
    if (currentState.phase !== 'idle' || scopePreviewActive) {
      destroyLauncher();
      stopLauncherNavigationMonitor();
      return;
    }
    ensureLauncherNavigationMonitor();
    const identity = pageIdentity(options.pageUrl());
    if (launcherPageIdentity && launcherPageIdentity !== identity) {
      launcherDismissedPageIdentity = '';
      scopeExcludedElements.clear();
    }
    launcherPageIdentity = identity;
    if (launcherDismissedPageIdentity === identity) {
      destroyLauncher();
      return;
    }
    const selection = articleRoot(
      options.preferredTargetLanguage(),
      scopeExcludedElements,
      BILINGUAL_DISCOVERY_PREVIEW_LIMIT,
    );
    launcherCandidateCount = launcherCandidate(selection.blocks)
      ? selection.blocks.length
      : 0;
    launcherCandidateTruncated = launcherCandidateCount > 0 && selection.truncated;
    renderLauncher();
  };

  const scheduleLauncherDiscovery = (delayMs = 650): void => {
    if (launcherRefreshTimer !== undefined) window.clearTimeout(launcherRefreshTimer);
    launcherRefreshTimer = window.setTimeout(discoverLauncher, delayMs);
  };

  const refreshDiscovery = (): void => scheduleLauncherDiscovery();

  const removeScopePreviewPresentation = (): void => {
    document.removeEventListener('click', handleScopePreviewClick, true);
    document.removeEventListener('keydown', handleScopePreviewKeydown, true);
    for (const block of scopePreviewBlocks) {
      block.element.removeAttribute(SCOPE_PREVIEW_ATTRIBUTE);
    }
    document.getElementById(SCOPE_STYLE_ID)?.remove();
  };

  const scopeSelectedCount = (): number => scopePreviewBlocks.filter(
    (block) => !scopeDraftExcludedElements.has(block.element),
  ).length;

  const scopeTranslatedRemovalCount = (): number => scopePreviewBlocks.filter(
    (candidate) =>
      scopeDraftExcludedElements.has(candidate.element) &&
      blocks.some((block) => block.element === candidate.element && block.status === 'done'),
  ).length;

  const renderScopePreviewBlocks = (): void => {
    for (const block of scopePreviewBlocks) {
      block.element.setAttribute(
        SCOPE_PREVIEW_ATTRIBUTE,
        scopeDraftExcludedElements.has(block.element) ? 'excluded' : 'included',
      );
    }
  };

  function handleScopePreviewClick(event: MouseEvent): void {
    if (!scopePreviewActive || !(event.target instanceof Element)) return;
    const element = event.target.closest<HTMLElement>(`[${SCOPE_PREVIEW_ATTRIBUTE}]`);
    if (!element) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (scopeDraftExcludedElements.has(element)) scopeDraftExcludedElements.delete(element);
    else scopeDraftExcludedElements.add(element);
    scopeActivePreset = 'custom';
    renderScopePreviewBlocks();
    renderControl();
  }

  const applyScopeRange = (
    startIndex: number,
    endIndex: number,
    preset: Exclude<ScopePreset, 'custom'>,
  ): void => {
    const safeStart = Math.max(0, Math.min(scopePreviewBlocks.length, startIndex));
    const safeEnd = Math.max(safeStart, Math.min(scopePreviewBlocks.length, endIndex));
    scopeDraftExcludedElements = new Set(
      scopePreviewBlocks.flatMap((block, index) => (
        index >= safeStart && index < safeEnd ? [] : [block.element]
      )),
    );
    scopeActivePreset = preset;
    renderScopePreviewBlocks();
    renderControl();
  };

  const applyScopePreset = (preset: Exclude<ScopePreset, 'custom'>): void => {
    if (!scopePreviewActive || !scopePreviewBlocks.length) return;
    if (preset === 'all') {
      applyScopeRange(0, scopePreviewBlocks.length, preset);
      return;
    }
    const activeBlocksByElement = new Map(blocks.map((block) => [block.element, block]));
    const currentIndex = bilingualPageReadingAnchorIndex(
      scopePreviewBlocks.map((block) => {
        if (block.element.getClientRects().length) return block.element.getBoundingClientRect();
        const translation = activeBlocksByElement.get(block.element)?.translation;
        return translation?.isConnected
          ? translation.getBoundingClientRect()
          : block.element.getBoundingClientRect();
      }),
      window.innerHeight || document.documentElement.clientHeight,
    );
    if (currentIndex === undefined) return;
    if (preset === 'from-here') {
      applyScopeRange(currentIndex, scopePreviewBlocks.length, preset);
      return;
    }
    const chapter = bilingualPageCurrentChapterRange(
      scopePreviewBlocks.map((block) => block.element.tagName),
      currentIndex,
    );
    if (chapter) applyScopeRange(chapter.startIndex, chapter.endIndex, preset);
  };

  function handleScopePreviewKeydown(event: KeyboardEvent): void {
    if (!scopePreviewActive || event.key !== 'Escape') return;
    event.preventDefault();
    finishScopePreview(true);
  }

  const installScopePreviewStyle = (): void => {
    document.getElementById(SCOPE_STYLE_ID)?.remove();
    const style = document.createElement('style');
    style.id = SCOPE_STYLE_ID;
    style.textContent = `
      [${SCOPE_PREVIEW_ATTRIBUTE}] {
        outline: 2px solid rgba(91, 82, 214, .48) !important;
        outline-offset: 3px !important;
        border-radius: 3px !important;
        cursor: pointer !important;
        transition: outline-color .14s ease, background-color .14s ease !important;
      }
      [${SCOPE_PREVIEW_ATTRIBUTE}="included"]:hover {
        outline-color: rgba(79, 70, 229, .86) !important;
        background-color: rgba(99, 102, 241, .055) !important;
      }
      [${SCOPE_PREVIEW_ATTRIBUTE}="excluded"] {
        outline-style: dashed !important;
        outline-color: rgba(120, 128, 145, .62) !important;
        background-color: rgba(148, 163, 184, .09) !important;
      }
    `;
    document.documentElement.append(style);
  };

  const beginScopePreview = (): void => {
    if (disposed || scopePreviewActive || currentState.pauseReason === 'interactive') return;
    const targetLanguage = isSupportedTargetLanguage(currentState.targetLanguage)
      ? currentState.targetLanguage
      : options.preferredTargetLanguage();
    const selection = articleContainer?.isConnected
      ? {
          root: articleContainer,
          ...candidateElements(articleContainer, targetLanguage),
        }
      : articleRoot(targetLanguage);
    if (!selection.blocks.length) return;
    assignSessionSignatures(selection.blocks);
    scopePreviewBlocks = selection.blocks;
    scopeDraftExcludedElements = new Set(
      selection.blocks
        .map((block) => block.element)
        .filter((element, index) => (
          scopeExcludedElements.has(element) ||
          sessionExcludedSignatures.has(selection.blocks[index]?.sessionSignature ?? '')
        )),
    );
    scopeActivePreset = scopeDraftExcludedElements.size ? 'custom' : 'all';
    resumeAfterScopePreview = currentState.phase === 'running';
    scopePreviewActive = true;
    if (resumeAfterScopePreview) {
      currentState = {
        ...currentState,
        phase: 'paused',
        pauseReason: 'user',
        message: t('正在调整正文范围。'),
      };
    }
    destroyLauncher();
    stopLauncherNavigationMonitor();
    installScopePreviewStyle();
    renderScopePreviewBlocks();
    document.addEventListener('click', handleScopePreviewClick, true);
    document.addEventListener('keydown', handleScopePreviewKeydown, true);
    publish();
  };

  const finishScopePreview = (resumePreviousState: boolean): void => {
    if (!scopePreviewActive) return;
    removeScopePreviewPresentation();
    scopePreviewActive = false;
    scopePreviewBlocks = [];
    scopeDraftExcludedElements = new Set();
    scopeActivePreset = 'custom';
    const shouldResume = resumePreviousState && resumeAfterScopePreview;
    resumeAfterScopePreview = false;
    if (
      shouldResume &&
      currentState.phase === 'paused' &&
      currentState.pauseReason === 'user'
    ) {
      resume(false);
      return;
    }
    if (currentState.phase === 'idle') {
      destroyControl();
      scheduleLauncherDiscovery(0);
    } else publish();
  };

  const applyScopePreview = (): void => {
    if (!scopePreviewActive || scopeSelectedCount() === 0) return;
    scopeExcludedElements.clear();
    sessionExcludedSignatures.clear();
    for (const element of scopeDraftExcludedElements) scopeExcludedElements.add(element);
    for (const block of scopePreviewBlocks) {
      if (
        scopeDraftExcludedElements.has(block.element) &&
        block.sessionSignature
      ) sessionExcludedSignatures.add(block.sessionSignature);
    }
    const shouldStart = currentState.phase === 'idle' || currentState.phase === 'preview';
    if (!shouldStart && articleContainer?.isConnected && currentState.targetLanguage) {
      const activeBlock = blocks.find((block) => block.status === 'translating');
      if (activeBlock && scopeExcludedElements.has(activeBlock.element)) cancelActiveRequest();
      const discovery = candidateElements(
        articleContainer,
        currentState.targetLanguage,
        scopeExcludedElements,
      );
      reconcileDynamicBlocks(
        discovery.blocks,
        articleContainer,
        discovery.truncated,
      );
    }
    finishScopePreview(!shouldStart);
    scheduleSessionStatePersistence();
    if (shouldStart) {
      const targetLanguage = isSupportedTargetLanguage(currentState.targetLanguage)
        ? currentState.targetLanguage
        : options.preferredTargetLanguage();
      currentState = { ...EMPTY_BILINGUAL_PAGE_STATE };
      articleContainer = undefined;
      sourcePageIdentity = '';
      void begin(targetLanguage, false, true);
    }
  };

  const clear = (notify = true): void => {
    if (scopePreviewActive) {
      removeScopePreviewPresentation();
      scopePreviewActive = false;
      resumeAfterScopePreview = false;
      scopePreviewBlocks = [];
      scopeDraftExcludedElements = new Set();
      scopeActivePreset = 'custom';
    }
    taskRevision += 1;
    cancelActiveRequest();
    removeInjectedContent();
    if (navigationTimer !== undefined) window.clearInterval(navigationTimer);
    navigationTimer = undefined;
    if (sessionPersistenceTimer !== undefined) window.clearTimeout(sessionPersistenceTimer);
    sessionPersistenceTimer = undefined;
    activeSessionDescriptor = undefined;
    sessionDocumentSignatures = [];
    sessionExcludedSignatures.clear();
    sourcePageIdentity = '';
    consecutiveIsolatedFailures = 0;
    interactiveSuspensions.clear();
    interactionPreemptedRequestIds.clear();
    resumeAfterInteractive = false;
    pendingLanguageSwitch = undefined;
    currentState = { ...EMPTY_BILINGUAL_PAGE_STATE };
    syncDocumentStyleAttributes();
    controlCollapsed = false;
    controlCollapseUserSet = false;
    destroyControl();
    destroyLauncher();
    stopLauncherNavigationMonitor();
    if (notify) {
      options.onStateChange(snapshot());
      scheduleLauncherDiscovery();
    }
  };

  const resetForArticleChange = (message = ARTICLE_CHANGED_MESSAGE): void => {
    const targetLanguage = currentState.targetLanguage;
    clear(false);
    scopeExcludedElements.clear();
    launcherDismissedPageIdentity = '';
    currentState = {
      phase: 'error',
      total: 0,
      translated: 0,
      failed: 0,
      displayMode: 'bilingual',
      translationsHidden: false,
      ...(targetLanguage ? { targetLanguage } : {}),
      message,
    };
    publish();
  };

  const enqueue = (block: BilingualBlock, position: 'front' | 'end' = 'end'): void => {
    if (block.status !== 'idle') return;
    block.status = 'queued';
    if (position === 'front') {
      block.urgentQueue = true;
      queue.unshift(block);
    } else {
      delete block.urgentQueue;
      queue.push(block);
    }
  };

  const prioritizeQueueForViewport = (): void => {
    if (queue.length < 2) return;
    const viewportHeight = Math.max(
      1,
      window.innerHeight || document.documentElement.clientHeight,
    );
    const queueOrder = new Map(queue.map((block, index) => [block, index] as const));
    const documentOrder = new Map(blocks.map((block, index) => [block, index] as const));
    const priorities = new Map(queue.map((block) => [
      block,
      bilingualPageViewportPriority(block.element.getBoundingClientRect(), viewportHeight),
    ] as const));
    queue.sort((left, right) => {
      if (left.urgentQueue !== right.urgentQueue) return left.urgentQueue ? -1 : 1;
      if (left.urgentQueue && right.urgentQueue) {
        return (queueOrder.get(left) ?? 0) - (queueOrder.get(right) ?? 0);
      }
      const leftPriority = priorities.get(left)!;
      const rightPriority = priorities.get(right)!;
      if (leftPriority.tier !== rightPriority.tier) {
        return leftPriority.tier - rightPriority.tier;
      }
      if (leftPriority.distance !== rightPriority.distance) {
        return leftPriority.distance - rightPriority.distance;
      }
      return (documentOrder.get(left) ?? 0) - (documentOrder.get(right) ?? 0);
    });
  };

  const translationText = (block: BilingualBlock): string => block.translatedText?.trim() ?? '';

  persistSessionBlock = async (block: BilingualBlock): Promise<void> => {
    const translatedText = translationText(block);
    if (!block.sessionSignature || !translatedText) return;
    if (sessionPersistenceTimer !== undefined) window.clearTimeout(sessionPersistenceTimer);
    sessionPersistenceTimer = undefined;
    const update = sessionUpdate({
      signature: block.sessionSignature,
      translatedText,
      hidden: block.translation?.hasAttribute(TRANSLATION_HIDDEN_ATTRIBUTE) ?? false,
    });
    if (update) await enqueueSessionWrite(update);
  };

  const articleTitleText = (): string | undefined => {
    const heading = blocks.find((block) => block.element.tagName === 'H1')?.text;
    if (heading) return heading;
    return normalizeBilingualPageText(document.title) || undefined;
  };

  const referenceContextForBlock = (block: BilingualBlock): string | undefined => {
    const index = blocks.indexOf(block);
    const previous = index > 0 ? blocks[index - 1] : undefined;
    const articleTitle = articleTitleText();
    const previousTranslation = previous?.status === 'done'
      ? translationText(previous)
      : undefined;
    return buildBilingualPageReferenceContext({
      currentText: block.text,
      ...(articleTitle ? { articleTitle } : {}),
      ...(previous ? { previousSource: previous.text } : {}),
      ...(previousTranslation ? { previousTranslation } : {}),
    });
  };

  const setTranslationFeedback = (
    block: BilingualBlock,
    message: string,
    timeoutMs = 1_600,
  ): void => {
    const translation = block.translation;
    const feedback = translation
      ?.querySelector<HTMLElement>(`[${TRANSLATION_FEEDBACK_ATTRIBUTE}]`);
    if (!translation || !feedback) return;
    feedback.textContent = message;
    if (timeoutMs <= 0) return;
    window.setTimeout(() => {
      if (translation.isConnected && feedback.textContent === message) feedback.textContent = '';
    }, timeoutMs);
  };

  const dismissTranslationActionsHint = (block: BilingualBlock): void => {
    const translation = block.translation;
    if (!translation?.hasAttribute(TRANSLATION_HINT_ATTRIBUTE)) return;
    translation.removeAttribute(TRANSLATION_HINT_ATTRIBUTE);
    const feedback = translation.querySelector<HTMLElement>(
      `[${TRANSLATION_FEEDBACK_ATTRIBUTE}]`,
    );
    if (
      feedback?.textContent === t(ACTIONS_HINT_MOUSE_MESSAGE) ||
      feedback?.textContent === t(ACTIONS_HINT_TOUCH_MESSAGE)
    ) feedback.textContent = '';
  };

  const setTouchActionsExpanded = (block: BilingualBlock, expanded: boolean): void => {
    const translation = block.translation;
    if (!translation) return;
    dismissTranslationActionsHint(block);
    if (expanded) {
      for (const candidate of blocks) {
        if (candidate === block || !candidate.translation) continue;
        candidate.translation.removeAttribute(TRANSLATION_TOUCH_EXPANDED_ATTRIBUTE);
        const candidateMore = candidate.translation.querySelector<HTMLButtonElement>(
          'button[data-action="more"]',
        );
        if (!candidateMore) continue;
        candidateMore.setAttribute('aria-expanded', 'false');
        candidateMore.setAttribute('aria-label', t('展开本段操作'));
        candidateMore.textContent = '•••';
      }
    }
    translation.toggleAttribute(TRANSLATION_TOUCH_EXPANDED_ATTRIBUTE, expanded);
    const more = translation.querySelector<HTMLButtonElement>('button[data-action="more"]');
    if (more) {
      more.setAttribute('aria-expanded', String(expanded));
      more.setAttribute('aria-label', expanded ? t('收起本段操作') : t('展开本段操作'));
      more.textContent = expanded ? '×' : '•••';
    }
  };

  const revealTranslationActionsHint = async (block: BilingualBlock): Promise<void> => {
    if (actionsHintClaimed) return;
    actionsHintClaimed = true;
    try {
      const stored = await browser.storage.session.get(ACTIONS_HINT_STORAGE_KEY);
      if (stored[ACTIONS_HINT_STORAGE_KEY] === true) return;
    } catch {
      // The in-memory claim still prevents repeated hints if session storage is unavailable.
    }
    const translation = block.translation;
    if (!translation?.isConnected || block.status !== 'done') return;
    try {
      await browser.storage.session.set({ [ACTIONS_HINT_STORAGE_KEY]: true });
    } catch {
      // A storage failure only limits the hint to once per current page instance.
    }
    if (!translation.isConnected || block.translation !== translation) return;
    const touchOnly = window.matchMedia('(any-hover: none)').matches;
    const message = t(touchOnly ? ACTIONS_HINT_TOUCH_MESSAGE : ACTIONS_HINT_MOUSE_MESSAGE);
    const feedback = translation.querySelector<HTMLElement>(
      `[${TRANSLATION_FEEDBACK_ATTRIBUTE}]`,
    );
    translation.setAttribute(TRANSLATION_HINT_ATTRIBUTE, '');
    if (feedback) feedback.textContent = message;
    window.setTimeout(() => {
      if (translation.isConnected) translation.removeAttribute(TRANSLATION_HINT_ATTRIBUTE);
      if (feedback?.textContent === message) feedback.textContent = '';
    }, ACTIONS_HINT_DURATION_MS);
  };

  const setTranslationBusy = (block: BilingualBlock, busy: boolean): void => {
    const translation = block.translation;
    if (!translation) return;
    translation.toggleAttribute(TRANSLATION_BUSY_ATTRIBUTE, busy);
    const button = translation.querySelector<HTMLButtonElement>(
      `[${TRANSLATION_ACTIONS_ATTRIBUTE}] > button[data-action="retranslate"]`,
    );
    if (button) {
      button.disabled = busy;
      button.textContent = busy ? t('重译中…') : t('重译本段');
    }
    if (busy) setTranslationFeedback(block, t('正在重新翻译本段…'), 0);
  };

  const setTranslationHidden = (block: BilingualBlock, hidden: boolean): void => {
    const translation = block.translation;
    if (!translation) return;
    setTouchActionsExpanded(block, false);
    translation.toggleAttribute(TRANSLATION_HIDDEN_ATTRIBUTE, hidden);
    const copy = translation.querySelector<HTMLButtonElement>('button[data-action="copy"]');
    const retranslate = translation.querySelector<HTMLButtonElement>(
      'button[data-action="retranslate"]',
    );
    const visibility = translation.querySelector<HTMLButtonElement>(
      'button[data-action="visibility"]',
    );
    if (copy) copy.hidden = hidden;
    if (retranslate) retranslate.hidden = hidden;
    if (visibility) visibility.textContent = hidden ? t('显示译文') : t('隐藏');
    applyBlockDisplayMode(block);
    setTranslationFeedback(block, hidden ? t('本段译文已隐藏') : '', 0);
    void persistSessionBlock(block);
  };

  const showBlockPending = (
    block: BilingualBlock,
    requestId: string,
    revision: number,
  ): void => {
    delete block.pendingTimer;
    if (
      disposed ||
      revision !== taskRevision ||
      activeRequestId !== requestId ||
      block.status !== 'translating' ||
      !block.element.isConnected ||
      block.translation?.isConnected ||
      currentState.translationsHidden
    ) return;
    clearBlockPending(block);
    const pending = blockPendingElement(block,singleParagraphMode?()=>{
      if(activeRequestId!==requestId||revision!==taskRevision)return;
      void control('stop').then(()=>controlHost?.shadowRoot?.querySelector<HTMLButtonElement>('button[data-action="pause"]')?.focus({preventScroll:true}));
    }:undefined);
    insertAfterSource(block, pending);
    block.pendingElement = pending;
  };

  const scheduleBlockPending = (
    block: BilingualBlock,
    requestId: string,
    revision: number,
    delayMs = TRANSLATION_PENDING_DELAY_MS,
  ): void => {
    clearBlockPending(block);
    if (currentState.translationsHidden || block.translation?.isConnected) return;
    block.pendingTimer = window.setTimeout(
      () => showBlockPending(block, requestId, revision),
      delayMs,
    );
  };

  restoreBlockSource = (block: BilingualBlock): void => {
    block.element.removeAttribute(SOURCE_HIDDEN_ATTRIBUTE);
    if (!originalSourceAriaHidden.has(block.element)) return;
    const original = originalSourceAriaHidden.get(block.element);
    originalSourceAriaHidden.delete(block.element);
    if (original === null || original === undefined) block.element.removeAttribute('aria-hidden');
    else block.element.setAttribute('aria-hidden', original);
  };

  applyBlockDisplayMode = (block: BilingualBlock): void => {
    const mode = bilingualPageDisplayMode(currentState);
    const hideTranslation = mode === 'source';
    block.translation?.toggleAttribute(
      TRANSLATION_GLOBAL_HIDDEN_ATTRIBUTE,
      hideTranslation,
    );
    const hideSource = mode === 'translation' &&
      block.status === 'done' &&
      Boolean(block.translation?.isConnected) &&
      !block.translation?.hasAttribute(TRANSLATION_HIDDEN_ATTRIBUTE) &&
      !block.hasUnextractableFormula;
    if (!hideSource) {
      restoreBlockSource(block);
      return;
    }
    const inlineSource = block.element.tagName === 'LI';
    block.element.setAttribute(
      SOURCE_HIDDEN_ATTRIBUTE,
      inlineSource ? 'inline' : 'block',
    );
    // List translations live inside the <li>; aria-hidden on that container
    // would also hide the visible translation from assistive technology.
    if (!inlineSource) {
      if (!originalSourceAriaHidden.has(block.element)) {
        originalSourceAriaHidden.set(block.element, block.element.getAttribute('aria-hidden'));
      }
      block.element.setAttribute('aria-hidden', 'true');
    }
  };

  const setDisplayMode = (mode: BilingualPageDisplayMode): void => {
    currentState = {
      ...currentState,
      displayMode: mode,
      translationsHidden: mode === 'source',
    };
    for (const block of blocks) {
      applyBlockDisplayMode(block);
      if (mode === 'source' && block.status === 'translating') clearBlockPending(block);
    }
    if (mode !== 'source' && activeRequestId) {
      const activeBlock = blocks.find((block) => (
        block.status === 'translating' && !block.translation?.isConnected
      ));
      if (activeBlock) scheduleBlockPending(activeBlock, activeRequestId, taskRevision, 0);
    }
    publish();
  };

  const copyBlockTranslation = async (block: BilingualBlock): Promise<void> => {
    setTouchActionsExpanded(block, false);
    const text = translationText(block);
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      const button = block.translation?.querySelector<HTMLButtonElement>(
        'button[data-action="copy"]',
      );
      if (button) button.textContent = t('已复制');
      setTranslationFeedback(block, t('译文已复制'));
      window.setTimeout(() => {
        if (button?.isConnected && button.textContent === t('已复制')) button.textContent = t('复制');
      }, 1_600);
    } catch {
      setTranslationFeedback(block, t('复制失败，请重试'));
    }
  };

  const recognizeBlockVisualFormula = (block: BilingualBlock): void => {
    setTouchActionsExpanded(block, false);
    const start = (): boolean => {
      const rect = visibleElementRegion(block.element);
      if (!rect) return false;
      options.onRecognizeVisualFormula(rect);
      return true;
    };
    let settleTimer: number | undefined;
    const finish = (): void => {
      window.removeEventListener('scroll', schedule, true);
      if (settleTimer !== undefined) window.clearTimeout(settleTimer);
      settleTimer = undefined;
      if (!start()) setTranslationFeedback(block, t('当前段落不在可见区域，请滚动后重试'));
    };
    const schedule = (): void => {
      if (settleTimer !== undefined) window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(finish, FORMULA_RECOGNITION_SCROLL_SETTLE_MS);
    };
    window.addEventListener('scroll', schedule, true);
    if (!visibleElementRegion(block.element)) {
      block.element.scrollIntoView({ block: 'center', inline: 'nearest' });
    }
    schedule();
  };

  const syncBlockFormulaNotice = (block: BilingualBlock): void => {
    const translation = block.translation;
    if (!translation) return;
    const existing = translation.querySelector<HTMLElement>(
      `[${TRANSLATION_FORMULA_NOTICE_ATTRIBUTE}]`,
    );
    if (!block.hasUnextractableFormula) {
      existing?.remove();
      return;
    }
    if (existing) return;
    const toolbar = translation.querySelector<HTMLElement>(`[${TRANSLATION_ACTIONS_ATTRIBUTE}]`);
    const notice = formulaRecognitionNotice(() => recognizeBlockVisualFormula(block));
    if (toolbar) translation.insertBefore(notice, toolbar);
    else translation.append(notice);
  };

  const renderControl = (): void => {
    if (currentState.phase === 'idle' && !scopePreviewActive) {
      destroyControl();
      return;
    }
    destroyLauncher();
    if (!controlHost?.isConnected) {
      controlHost = document.createElement('div');
      controlHost.id = CONTROL_HOST_ID;
      controlHost.style.cssText = 'all:initial;position:fixed;z-index:2147483647;right:16px;bottom:16px;';
      const shadow = controlHost.attachShadow({ mode: 'open' });
      shadow.innerHTML = uiHtml`
        <style>
          :host { color-scheme: light dark; }
          .bar { position:relative;display:flex;width:min(520px,calc(100vw - 32px));flex-wrap:wrap;align-items:center;gap:6px;max-width:min(560px,calc(100vw - 32px));min-height:40px;box-sizing:border-box;overflow:visible;border:1px solid rgba(148,163,184,.3);border-radius:11px;padding:6px 70px 8px 9px;color:#253047;background:rgba(255,255,255,.97);box-shadow:0 4px 16px rgba(15,23,42,.09);font:12px/1.3 Inter,"Segoe UI","Microsoft YaHei",sans-serif;backdrop-filter:blur(10px);transition:max-width 140ms ease,border-radius 140ms ease,padding 140ms ease;}
          .bar[data-collapsed="true"] { width:auto;flex-wrap:nowrap;max-width:min(390px,calc(100vw - 24px));border-radius:10px;padding:5px 36px 5px 9px;gap:6px; }
          .bar[data-collapsed="true"] .status-copy { display:block;flex:0 1 auto;max-width:min(235px,calc(100vw - 150px)); }
          .bar[data-collapsed="true"] .control-title,.bar[data-collapsed="true"] .progress,.bar[data-collapsed="true"] .language,.bar[data-collapsed="true"] button[data-action="pause"],.bar[data-collapsed="true"] details.more { display:none; }
          .mark { flex:0 0 auto;width:16px;height:14px;object-fit:contain; }
          .status-copy { display:grid;min-width:126px;flex:1 1 148px;gap:0; }
          .control-title { color:#343b4a;font-size:9.5px;font-weight:700;letter-spacing:.01em; }
          output { min-width:0;overflow:hidden;color:#71798a;font-size:10.25px;text-overflow:ellipsis;white-space:nowrap; }
          .progress { position:absolute;right:9px;bottom:0;left:9px;height:2px;overflow:hidden;border-radius:999px;background:#eceef3; }
          .progress i { display:block;width:var(--pi-bilingual-progress,0%);height:100%;border-radius:inherit;background:#5b57dc;transition:width .24s ease; }
          .bar[data-phase="complete"] .progress i { background:#229578; }
          .bar[data-phase="error"] .progress i { background:#cf5367; }
          .bar[data-phase="warning"] .progress i { background:#cf922d; }
          .language,.display { display:inline-flex;flex:0 0 auto;align-items:center;gap:3px;color:#657084;font-size:10.5px;white-space:nowrap; }
          .language>span,.display>span { position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%); }
          select { min-height:28px;box-sizing:border-box;border:0;border-radius:6px;padding:3px 20px 3px 4px;color:#4f46d8;background:transparent;cursor:pointer;font:600 11px/1.2 inherit; }
          select:hover { background:#f5f5fb; }
          select:disabled { opacity:.62;cursor:default; }
          button { min-width:30px;min-height:28px;border:0;border-radius:6px;padding:4px 7px;color:#5c6474;background:transparent;cursor:pointer;font:620 11px/1.2 inherit;white-space:nowrap; }
          button:hover { color:#4f46d8;background:#f5f5fb; }
          button:disabled { opacity:.62;cursor:default; }
          details.more { position:absolute;top:6px;right:37px;flex:0 0 auto; }
          details.more > summary { display:grid;place-items:center;min-width:30px;min-height:28px;box-sizing:border-box;border-radius:6px;color:#657084;cursor:pointer;font:700 14px/1 inherit;list-style:none; }
          details.more > summary::-webkit-details-marker { display:none; }
          details.more > summary:hover,details.more[open] > summary { color:#4f46d8;background:#f5f5fb; }
          .menu { position:absolute;right:0;bottom:calc(100% + 7px);display:grid;min-width:194px;max-height:min(420px,calc(100vh - 76px));overflow-y:auto;box-sizing:border-box;border:1px solid rgba(99,102,241,.22);border-radius:9px;padding:4px;background:rgba(255,255,255,.98);box-shadow:0 9px 28px rgba(15,23,42,.2); }
          .menu button { width:100%;justify-content:flex-start;color:#566176;background:transparent;text-align:left; }
          .menu button:hover { color:#4f46e5;background:#f0efff; }
          .menu-style { display:flex;align-items:center;justify-content:space-between;gap:6px;min-height:28px;padding:2px 7px;color:#566176;font-size:11px; }
          .menu-style select { padding:2px 18px 2px 4px;font-size:11px; }
          .menu [role="separator"] { height:1px;margin:4px 5px;background:rgba(100,116,139,.2); }
          button[data-action="pause"] { order:10;min-width:48px;color:#4f46d8;background:#f1f1fb; }
          button[data-action="pause"]:hover { color:#4338ca;background:#e8e8f8; }
          button[data-action="compact"] { position:absolute;top:6px;right:6px;min-width:28px;padding-inline:5px;color:#7a8290;background:transparent;font-size:13px; }
          .bar[data-collapsed="true"] button[data-action="compact"] { top:5px;right:4px; }
          .language-confirmation { order:20;display:flex;flex:1 0 100%;align-items:center;gap:6px;border-top:1px solid rgba(99,102,241,.16);padding-top:6px;color:#566176; }
          .language-confirmation[hidden] { display:none; }
          .language-confirmation span { min-width:0;flex:1 1 auto;line-height:1.45; }
          .language-confirmation button[data-action="cancel-language"] { color:#657084;background:transparent; }
          .scope-panel { order:20;display:flex;flex:1 0 100%;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:5px 6px;border-top:1px solid rgba(99,102,241,.16);padding-top:6px;color:#566176; }
          .scope-panel[hidden] { display:none; }
          .scope-message { min-width:0;flex:1 0 100%;line-height:1.45; }
          .scope-presets,.scope-actions { display:flex;align-items:center;gap:3px; }
          .scope-presets { min-width:0;flex:1 1 auto; }
          .scope-actions { flex:0 0 auto; }
          .scope-presets button { min-width:0;padding-inline:6px;color:#657084;background:transparent; }
          .scope-presets button[aria-pressed="true"] { color:#4f46d8;background:#f0efff; }
          .scope-panel button[data-action="cancel-scope"] { color:#657084;background:transparent; }
          .start-confirmation { order:20;display:flex;flex:1 0 100%;align-items:center;justify-content:flex-end;gap:6px;border-top:1px solid rgba(99,102,241,.16);padding-top:6px;color:#566176; }
          .start-confirmation[hidden] { display:none; }
          .start-confirmation span { min-width:0;flex:1 1 auto;line-height:1.45; }
          .start-confirmation button[data-action="cancel-start"],.start-confirmation button[data-action="adjust-start"] { color:#657084;background:transparent; }
          .start-confirmation button[data-action="confirm-start"] { color:#fff;background:#5650db; }
          .start-confirmation button[data-action="confirm-start"]:hover { color:#fff;background:#4842c9; }
          @media (prefers-color-scheme: dark) { .bar{color:#edf1f7;border-color:#3c4553;background:rgba(24,31,43,.97);box-shadow:0 5px 18px rgba(0,0,0,.25)} .mark{filter:brightness(0) invert(1)} .control-title{color:#e5e9f0} output{color:#aab3c2}.progress{background:#343d4e}.language,.display{color:#aab3c2} select{color:#c7c3ff;background:transparent}select:hover{background:#2a3140}button{color:#b7bfcc;background:transparent}button:hover{color:#c7c3ff;background:#2a3140}button[data-action="pause"]{color:#c7c3ff;background:#30334f}button[data-action="pause"]:hover{color:#dedbff;background:#3a3d5d} details.more>summary,button[data-action="compact"],.language-confirmation button[data-action="cancel-language"],.scope-panel button[data-action="cancel-scope"],.scope-presets button,.start-confirmation button[data-action="cancel-start"],.start-confirmation button[data-action="adjust-start"]{color:#aab3c2;background:transparent}.scope-presets button[aria-pressed="true"]{color:#cbc7ff;background:#30334f}details.more>summary:hover,details.more[open]>summary,.menu button:hover{color:#cbc7ff;background:#2a3140}.menu{border-color:#3c4553;background:rgba(24,31,43,.98);box-shadow:0 10px 28px rgba(0,0,0,.32)}.menu button{color:#cbd2dd;background:transparent}.language-confirmation,.scope-panel,.start-confirmation{color:#cbd2dd;border-top-color:#3b4352} }
          @media (max-width:480px) { .bar{gap:5px;padding-left:8px} .mark{display:none} button{padding-inline:6px}.language>span,.display>span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.scope-presets{flex:1 0 100%;justify-content:flex-start}.scope-actions{margin-left:auto} }
        </style>
        <style>${productTheme}${productBilingualControl}</style>
        <div class="bar">
          <img class="mark" src="${logoUrl}" alt="" aria-hidden="true" />
          <span class="status-copy"><strong class="control-title">网页全文翻译</strong><output role="status" aria-live="polite"></output></span>
          <label class="language"><span>译为</span><select data-action="language" aria-label="正文目标语言">${SUPPORTED_TARGET_LANGUAGES.map((language) => `<option value="${language.value}">${language.shortLabel}</option>`).join('')}</select></label>
          <label class="display"><span>显示</span><select data-action="display" aria-label="正文显示方式"><option value="bilingual">双语</option><option value="translation">译文</option><option value="source">原文</option></select></label>
          <button type="button" data-action="pause"></button>
          <details class="more">
            <summary aria-label="更多正文操作" title="更多正文操作">•••</summary>
            <div class="menu">
              <label class="menu-style"><span>译文样式</span><select data-action="style" aria-label="双语译文样式"><option value="standard">标准线条</option><option value="quote">柔和底色</option><option value="blur">悬停显形</option></select></label>
              <span role="separator"></span>
              <button type="button" data-action="copy-translation">复制纯译文</button>
              <button type="button" data-action="copy-bilingual">复制双语 Markdown</button>
              <span role="separator"></span>
              <button type="button" data-action="download-translation">下载纯译文 .md</button>
              <button type="button" data-action="download-bilingual">下载双语 .md</button>
              <button type="button" data-action="download-html">下载可打印 HTML</button>
              <span role="separator"></span>
              <button type="button" data-action="stop">停止翻译</button>
              <button type="button" data-action="scope">调整范围</button>
              <button type="button" data-action="retention" title="只保存匿名页面指纹和译文，不保存网页原文或网址">关闭后保留译文</button>
              <button type="button" data-action="clear">清除译文</button>
            </div>
          </details>
          <button type="button" data-action="compact"></button>
          <span class="progress" role="progressbar" aria-label="网页全文翻译进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></span>
          <div class="language-confirmation" role="alert" hidden>
            <span></span>
            <button type="button" data-action="cancel-language">取消</button>
            <button type="button" data-action="confirm-language">清除并改译</button>
          </div>
          <div class="scope-panel" hidden>
            <span class="scope-message"></span>
            <div class="scope-presets" role="group" aria-label="正文范围预设">
              <button type="button" data-action="scope-all" aria-pressed="false">全部正文</button>
              <button type="button" data-action="scope-chapter" aria-pressed="false">当前章节</button>
              <button type="button" data-action="scope-from-here" aria-pressed="false">从当前位置</button>
            </div>
            <div class="scope-actions">
              <button type="button" data-action="cancel-scope">取消</button>
              <button type="button" data-action="apply-scope">应用范围</button>
            </div>
          </div>
          <div class="start-confirmation" role="alert" hidden>
            <span></span>
            <button type="button" data-action="cancel-start">取消</button>
            <button type="button" data-action="adjust-start">调整范围</button>
            <button type="button" data-action="confirm-start">翻译全部</button>
          </div>
        </div>`;
      shadow.querySelectorAll<HTMLButtonElement>('button').forEach((button) => {
        button.addEventListener('click', () => {
          const action = button.dataset.action;
          button.closest('details')?.removeAttribute('open');
          if (action === 'compact') {
            controlCollapsed = !controlCollapsed;
            controlCollapseUserSet = true;
            renderControl();
            scheduleSessionStatePersistence();
          } else if (action === 'pause') {
            const shouldResume = currentState.phase === 'paused' ||
              currentState.phase === 'error' ||
              currentState.phase === 'stopped' ||
              (currentState.phase === 'complete' && currentState.failed > 0);
            void control(shouldResume ? 'resume' : 'pause');
          } else if (action === 'stop' || action === 'clear') {
            void control(action);
          } else if (action === 'copy-translation' || action === 'copy-bilingual') {
            void copyFullTranslationResult(
              action === 'copy-translation' ? 'translation' : 'bilingual',
            );
          } else if (
            action === 'download-translation' ||
            action === 'download-bilingual' ||
            action === 'download-html'
          ) {
            downloadFullTranslationResult(
              action === 'download-translation'
                ? 'translation-markdown'
                : action === 'download-bilingual'
                  ? 'bilingual-markdown'
                  : 'printable-html',
            );
          } else if (action === 'scope') {
            beginScopePreview();
          } else if (action === 'retention') {
            void setRetention(currentState.retainedLocally !== true);
          } else if (action === 'scope-all') {
            applyScopePreset('all');
          } else if (action === 'scope-chapter') {
            applyScopePreset('chapter');
          } else if (action === 'scope-from-here') {
            applyScopePreset('from-here');
          } else if (action === 'cancel-scope') {
            finishScopePreview(true);
          } else if (action === 'apply-scope') {
            applyScopePreview();
          } else if (action === 'cancel-start') {
            void control('clear');
          } else if (action === 'adjust-start') {
            void control('adjust-scope');
          } else if (action === 'confirm-start') {
            void control('confirm-start');
          } else if (action === 'cancel-language') {
            pendingLanguageSwitch = undefined;
            renderControl();
          } else if (action === 'confirm-language' && pendingLanguageSwitch) {
            const requestedLanguage = pendingLanguageSwitch;
            pendingLanguageSwitch = undefined;
            void start(requestedLanguage);
          }
        });
      });
      shadow.querySelector<HTMLSelectElement>('select[data-action="language"]')
        ?.addEventListener('change', (event) => {
          const select = event.currentTarget as HTMLSelectElement;
          const requestedLanguage = select.value;
          const currentLanguage = currentState.targetLanguage;
          if (
            !isSupportedTargetLanguage(requestedLanguage) ||
            !isSupportedTargetLanguage(currentLanguage) ||
            requestedLanguage === currentLanguage
          ) return;
          select.value = currentLanguage;
          if (bilingualPageLanguageSwitchConfirmation(currentState, requestedLanguage)) {
            pendingLanguageSwitch = requestedLanguage;
            renderControl();
          } else {
            pendingLanguageSwitch = undefined;
            void start(requestedLanguage);
          }
        });
      shadow.querySelector<HTMLSelectElement>('select[data-action="display"]')
        ?.addEventListener('change', (event) => {
          const select = event.currentTarget as HTMLSelectElement;
          if (!['bilingual', 'translation', 'source'].includes(select.value)) {
            select.value = bilingualPageDisplayMode(currentState);
            return;
          }
          void control(`display-${select.value}` as BilingualPageAction);
        });
      shadow.querySelector<HTMLSelectElement>('select[data-action="style"]')
        ?.addEventListener('change', (event) => {
          const select = event.currentTarget as HTMLSelectElement;
          const nextStyle = normalizeBilingualPageStyle(select.value);
          void control(`style-${nextStyle}` as BilingualPageAction);
        });
      document.documentElement.append(controlHost);
      controlThemeCleanup = bindTheme(shadow, true);
      window.addEventListener('resize', placeControl);
      window.visualViewport?.addEventListener('resize', placeControl);
    }
    queueMicrotask(placeControl);
    const shadow = controlHost.shadowRoot;
    const bar = shadow?.querySelector<HTMLElement>('.bar');
    const controlTitle = shadow?.querySelector<HTMLElement>('.control-title');
    const output = shadow?.querySelector<HTMLOutputElement>('output');
    const progress = shadow?.querySelector<HTMLElement>('.progress');
    const display = shadow?.querySelector<HTMLSelectElement>('[data-action="display"]');
    const displayControl = shadow?.querySelector<HTMLElement>('.display');
    const pause = shadow?.querySelector<HTMLButtonElement>('[data-action="pause"]');
    const stop = shadow?.querySelector<HTMLButtonElement>('[data-action="stop"]');
    const scope = shadow?.querySelector<HTMLButtonElement>('[data-action="scope"]');
    const retention = shadow?.querySelector<HTMLButtonElement>('[data-action="retention"]');
    const clearButton = shadow?.querySelector<HTMLButtonElement>('[data-action="clear"]');
    const copyTranslation = shadow?.querySelector<HTMLButtonElement>(
      '[data-action="copy-translation"]',
    );
    const copyBilingual = shadow?.querySelector<HTMLButtonElement>(
      '[data-action="copy-bilingual"]',
    );
    const downloadButtons = [...(shadow?.querySelectorAll<HTMLButtonElement>(
      '[data-action="download-translation"],[data-action="download-bilingual"],[data-action="download-html"]',
    ) ?? [])];
    const compact = shadow?.querySelector<HTMLButtonElement>('[data-action="compact"]');
    const more = shadow?.querySelector<HTMLDetailsElement>('details.more');
    const language = shadow?.querySelector<HTMLSelectElement>('[data-action="language"]');
    const languageControl = shadow?.querySelector<HTMLElement>('.language');
    const languageConfirmation = shadow?.querySelector<HTMLElement>('.language-confirmation');
    const scopePanel = shadow?.querySelector<HTMLElement>('.scope-panel');
    const startConfirmation = shadow?.querySelector<HTMLElement>('.start-confirmation');
    if (bar) {
      const progressPercent = scopePreviewActive
        ? Math.round((scopeSelectedCount() / Math.max(1, scopePreviewBlocks.length)) * 100)
        : Math.round((currentState.translated / Math.max(1, currentState.total)) * 100);
      bar.dataset.collapsed = String(
        controlCollapsed && !scopePreviewActive && currentState.phase !== 'preview',
      );
      bar.dataset.phase = scopePreviewActive
        ? 'scope'
        : currentState.phase === 'error'
          ? 'error'
          : currentState.failed || (currentState.phase === 'complete' && currentState.contentTruncated)
            ? 'warning'
            : currentState.phase;
      bar.style.setProperty('--pi-bilingual-progress', `${Math.min(100, progressPercent)}%`);
      progress?.setAttribute('aria-valuenow', String(Math.min(100, progressPercent)));
      progress?.setAttribute(
        'aria-valuetext',
        scopePreviewActive
          ? msg`已选择 ${scopeSelectedCount()}/${scopePreviewBlocks.length} 段`
          : msg`已翻译 ${currentState.translated} 段，待处理 ${Math.max(
            0,
            currentState.total - currentState.translated - currentState.failed,
          )} 段，共发现 ${currentState.total} 段${currentState.contentTruncated ? t('，页面仍有后续正文') : ''}`,
      );
    }
    if (scopePreviewActive) {
      const selected = scopeSelectedCount();
      const translatedRemoval = scopeTranslatedRemovalCount();
      const estimatedBatchCount = estimateDocumentTranslationBatchCount(
        scopePreviewBlocks
          .filter((block) => !scopeDraftExcludedElements.has(block.element))
          .map((block) => block.text),
      );
      if (output) {
        output.textContent = currentState.phase === 'preview'
          ? msg`正文范围 ${selected}/${scopePreviewBlocks.length} 段 · 预计约 ${estimatedBatchCount} 次批量请求`
          : msg`正文范围 ${selected}/${scopePreviewBlocks.length} 段 · 点击正文排除或恢复`;
      }
      if (controlTitle) controlTitle.textContent = t('选择翻译范围');
      if (languageControl) languageControl.hidden = true;
      if (displayControl) displayControl.hidden = true;
      if (pause) pause.hidden = true;
      if (stop) stop.hidden = true;
      if (scope) scope.hidden = true;
      if (retention) retention.hidden = true;
      if (clearButton) clearButton.hidden = true;
      if (copyTranslation) copyTranslation.hidden = true;
      if (copyBilingual) copyBilingual.hidden = true;
      downloadButtons.forEach((button) => { button.hidden = true; });
      if (compact) compact.hidden = true;
      if (more) more.hidden = true;
      if (languageConfirmation) languageConfirmation.hidden = true;
      if (scopePanel) {
        scopePanel.hidden = false;
        const message = scopePanel.querySelector('.scope-message');
        if (message) {
          message.textContent = translatedRemoval
            ? msg`将清除已译 ${translatedRemoval} 段；不会重译其余内容。`
            : scopeActivePreset === 'chapter'
              ? t('已选择当前章节；仍可点击正文微调。')
              : scopeActivePreset === 'from-here'
                ? t('已选择当前位置以下正文；仍可点击正文微调。')
                : scopeActivePreset === 'all'
                  ? t('已选择全部正文；仍可点击正文排除。')
                  : t('紫色为保留，灰色虚线为排除；预览不会调用接口。');
        }
        const hasChapterHeading = scopePreviewBlocks.some((block) => (
          /^H[1-4]$/u.test(block.element.tagName)
        ));
        scopePanel.querySelectorAll<HTMLButtonElement>('.scope-presets button')
          .forEach((button) => {
            const preset = button.dataset.action?.replace('scope-', '') as ScopePreset;
            button.setAttribute('aria-pressed', String(scopeActivePreset === preset));
            button.disabled = preset === 'chapter' && !hasChapterHeading;
            button.title = button.disabled
              ? t('当前正文没有可识别的章节标题')
              : t('只修改本地预览，应用前不会调用接口');
          });
        const apply = scopePanel.querySelector<HTMLButtonElement>('[data-action="apply-scope"]');
        if (apply) {
          apply.disabled = selected === 0;
          apply.textContent = currentState.phase === 'idle' || currentState.phase === 'preview'
            ? t('按此范围翻译')
            : translatedRemoval
              ? msg`清除 ${translatedRemoval} 段并应用`
              : t('应用范围');
        }
      }
      if (startConfirmation) startConfirmation.hidden = true;
      return;
    }
    if (currentState.phase === 'preview') {
      if (controlTitle) controlTitle.textContent = t('确认全文翻译');
      if (output) {
        output.textContent = msg`已识别 ${currentState.total} 段 · 预计约 ${currentState.estimatedBatchCount ?? 0} 次批量请求`;
      }
      if (progress) progress.hidden = true;
      if (languageControl) languageControl.hidden = false;
      if (displayControl) displayControl.hidden = true;
      if (pause) pause.hidden = true;
      if (stop) stop.hidden = true;
      if (scope) scope.hidden = true;
      if (retention) retention.hidden = true;
      if (clearButton) clearButton.hidden = true;
      if (copyTranslation) copyTranslation.hidden = true;
      if (copyBilingual) copyBilingual.hidden = true;
      downloadButtons.forEach((button) => { button.hidden = true; });
      if (compact) compact.hidden = true;
      if (more) more.hidden = true;
      if (languageConfirmation) languageConfirmation.hidden = true;
      if (scopePanel) scopePanel.hidden = true;
      if (startConfirmation) {
        startConfirmation.hidden = false;
        const message = startConfirmation.querySelector('span');
        if (message) message.textContent = t('确认前不会调用翻译接口。');
      }
      if (language && isSupportedTargetLanguage(currentState.targetLanguage)) {
        language.value = currentState.targetLanguage;
        language.disabled = false;
      }
      return;
    }
    if (controlTitle) controlTitle.textContent = singleParagraphMode?t('单段翻译'):t('网页全文翻译');
    if (progress) progress.hidden = false;
    if (languageControl) languageControl.hidden = false;
    if (displayControl) displayControl.hidden = currentState.translated === 0;
    if (compact) {
      compact.hidden = false;
      compact.textContent = controlCollapsed ? '⌃' : '⌄';
      compact.title = controlCollapsed ? t('展开正文翻译控制') : t('收起正文翻译控制');
      compact.setAttribute('aria-label', compact.title);
      compact.setAttribute('aria-expanded', String(!controlCollapsed));
    }
    if (more) more.hidden = false;
    if (scopePanel) scopePanel.hidden = true;
    if (startConfirmation) startConfirmation.hidden = true;
    if (scope) {
      scope.hidden = currentState.total === 0;
      scope.disabled = currentState.pauseReason === 'interactive';
      scope.textContent = currentState.total
        ? msg`范围 ${currentState.total}${currentState.contentTruncated ? '+' : ''}`
        : t('范围');
      scope.title = t('查看并调整当前正文范围');
    }
    if (retention) {
      retention.hidden = false;
      retention.textContent = currentState.retainedLocally
        ? t('不再本机保留')
        : t('关闭后保留译文');
      retention.title = currentState.retentionError && currentState.retentionMessage
        ? currentState.retentionMessage
        : currentState.retainedLocally
          ? t('已保存匿名页面指纹和译文；点击后清除本机副本')
          : t('只保存匿名页面指纹和译文，不保存网页原文或网址');
    }
    if (clearButton) clearButton.hidden = false;
    if (copyTranslation) copyTranslation.hidden = currentState.translated === 0;
    if (copyBilingual) copyBilingual.hidden = currentState.translated === 0;
    downloadButtons.forEach((button) => {
      button.hidden = currentState.translated === 0;
    });
    if (output && resultCopyFeedback) {
      output.textContent = resultCopyFeedback;
    } else if (output) {
      const restoredPrefix = currentState.restored
        ? msg`${currentState.restoredFrom === 'local' ? t('已从本机恢复') : t('已恢复')} ${currentState.restored} 段 · `
        : '';
      output.textContent = restoredPrefix + (currentState.phase === 'error'
        ? currentState.message ?? t('正文翻译暂时中断')
        : currentState.phase === 'complete'
          ? currentState.failed
            ? msg`双语正文 ${currentState.translated}/${currentState.total} · ${currentState.failed} 段待重试`
            : currentState.contentTruncated
              ? msg`已完成已识别的 ${currentState.translated} 段 · 页面仍有后续正文`
              : msg`双语正文已完成 ${currentState.translated}/${currentState.total}`
          : currentState.phase === 'paused'
            ? currentState.pauseReason === 'interactive'
              ? msg`正在处理划词，正文稍后继续 · ${currentState.translated}/${currentState.total}`
              : msg`双语正文已暂停 ${currentState.translated}/${currentState.total}${currentState.contentTruncated ? t(' · 页面仍有后续正文') : ''}${currentState.failed ? msg` · ${currentState.failed} 段待重试` : ''}`
            : currentState.phase === 'stopped'
              ? msg`双语正文已停止 ${currentState.translated}/${currentState.total}${currentState.contentTruncated ? t(' · 页面仍有后续正文') : ''}${currentState.failed ? msg` · ${currentState.failed} 段待重试` : ''}`
              : msg`双语正文已翻译 ${currentState.translated} · 待处理 ${Math.max(
                0,
                currentState.total - currentState.translated - currentState.failed,
              )} · 共发现 ${currentState.total}${currentState.contentTruncated ? t(' · 页面仍有后续正文') : ''}${currentState.failed ? msg` · ${currentState.failed} 段待重试` : ''} · 全文翻译中`);
    }
    if (display) {
      display.value = bilingualPageDisplayMode(currentState);
      display.disabled = currentState.pauseReason === 'interactive';
    }
    const styleSelect = shadow?.querySelector<HTMLSelectElement>('[data-action="style"]');
    if (styleSelect) {
      styleSelect.value = translationStyle;
      styleSelect.disabled = currentState.pauseReason === 'interactive';
    }
    if (pause) {
      const retryCompleted = currentState.phase === 'complete' && currentState.failed > 0;
      pause.textContent = currentState.pauseReason === 'interactive'
        ? t('稍后继续')
        : retryCompleted
        ? msg`重试 ${currentState.failed} 段`
        : currentState.phase === 'paused' || currentState.phase === 'error' || currentState.phase === 'stopped'
          ? t('继续')
          : t('暂停');
      pause.hidden = (currentState.phase === 'complete' && !currentState.failed) || currentState.total === 0;
      pause.disabled = currentState.pauseReason === 'interactive';
    }
    if (stop) stop.hidden = currentState.phase === 'complete' || currentState.phase === 'stopped';
    if (language && isSupportedTargetLanguage(currentState.targetLanguage)) {
      language.value = currentState.targetLanguage;
      language.disabled = currentState.pauseReason === 'interactive';
    }
    if (languageConfirmation) {
      const confirmation = pendingLanguageSwitch
        ? bilingualPageLanguageSwitchConfirmation(currentState, pendingLanguageSwitch)
        : undefined;
      languageConfirmation.hidden = !confirmation;
      const message = languageConfirmation.querySelector('span');
      if (message) message.textContent = confirmation ?? '';
      languageConfirmation.querySelectorAll<HTMLButtonElement>('button')
        .forEach((button) => { button.disabled = currentState.pauseReason === 'interactive'; });
      if (!confirmation) pendingLanguageSwitch = undefined;
    }
  };

  const observeBlocks = (): void => {
    observer?.disconnect();
    observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const block = blocks.find((candidate) => candidate.element === entry.target);
        if (block) enqueue(block);
      }
      void processQueue();
    }, { rootMargin: '100% 0px 140% 0px' });
    blocks.forEach((block) => observer?.observe(block.element));
  };

  const extensionOwnedMutationNode = (node: Node): boolean => {
    const element = node.nodeType === Node.ELEMENT_NODE
      ? node as Element
      : node.parentElement;
    return Boolean(element?.closest(
      `[${TRANSLATION_ATTRIBUTE}], [${TRANSLATION_PENDING_ATTRIBUTE}], [${ERROR_ATTRIBUTE}], #${CONTROL_HOST_ID}, #${LAUNCHER_HOST_ID}`,
    ));
  };

  const mutationNeedsDynamicScan = (mutation: MutationRecord): boolean => {
    if (mutation.type === 'characterData') return !extensionOwnedMutationNode(mutation.target);
    const changedNodes = [...mutation.addedNodes, ...mutation.removedNodes];
    return changedNodes.length === 0 || changedNodes.some(
      (node) => !extensionOwnedMutationNode(node),
    );
  };

  const scheduleDynamicScan = (delayMs = DYNAMIC_SCAN_DELAY_MS): void => {
    if (disposed || currentState.phase === 'idle') return;
    if (mutationTimer !== undefined) window.clearTimeout(mutationTimer);
    mutationTimer = window.setTimeout(() => {
      mutationTimer = undefined;
      refreshDynamicBlocks();
    }, delayMs);
  };

  const observeArticleMutations = (): void => {
    mutationObserver?.disconnect();
    mutationObserver = undefined;
    if (!articleContainer?.isConnected) return;
    mutationObserver = new MutationObserver((mutations) => {
      if (mutations.some(mutationNeedsDynamicScan)) scheduleDynamicScan();
    });
    mutationObserver.observe(articleContainer, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  };

  const reconcileDynamicBlocks = (
    candidates: BilingualBlock[],
    nextRoot: HTMLElement,
    contentTruncated: boolean,
  ): void => {
    if (!candidates.length) {
      emptyCandidateScans += 1;
      if (emptyCandidateScans < 2) scheduleDynamicScan(480);
      else resetForArticleChange();
      return;
    }
    emptyCandidateScans = 0;
    if (blocks.length && looksLikeArticleReplacement(blocks, candidates)) {
      resetForArticleChange();
      return;
    }

    const truncationChanged = Boolean(currentState.contentTruncated) !== contentTruncated;
    currentState = { ...currentState, contentTruncated };
    const previousBlocks = blocks;
    const previousByElement = new Map(
      previousBlocks.map((block) => [block.element, block] as const),
    );
    const disconnectedBySignature = new Map<string, BilingualBlock[]>();
    for (const block of previousBlocks) {
      if (block.element.isConnected) continue;
      const signature = blockSignature(block);
      const matching = disconnectedBySignature.get(signature) ?? [];
      matching.push(block);
      disconnectedBySignature.set(signature, matching);
    }

    const used = new Set<BilingualBlock>();
    const nextBlocks: BilingualBlock[] = [];
    let newWork = false;
    let structureChanged = articleContainer !== nextRoot;
    for (const candidate of candidates) {
      let block = previousByElement.get(candidate.element);
      if (block && !used.has(block)) {
        used.add(block);
        if (candidate.hasUnextractableFormula) block.hasUnextractableFormula = true;
        else delete block.hasUnextractableFormula;
        if (block.text !== candidate.text) {
          clearBlockPending(block);
          restoreBlockSource(block);
          block.translation?.remove();
          block.errorElement?.remove();
          delete block.translation;
          delete block.translatedText;
          delete block.errorElement;
          delete block.bypassCacheNext;
          delete block.restoreStateAfterRetranslation;
          delete block.restoredFromSession;
          delete block.restoredFromLocal;
          block.text = candidate.text;
          block.status = 'idle';
          newWork = true;
        }
        syncBlockFormulaNotice(block);
        if (candidate.sessionSignature) block.sessionSignature = candidate.sessionSignature;
        else delete block.sessionSignature;
      } else {
        const reusable = disconnectedBySignature.get(blockSignature(candidate));
        block = reusable?.find((item) => !used.has(item));
        if (block) {
          observer?.unobserve(block.element);
          block.element = candidate.element;
          if (candidate.hasUnextractableFormula) block.hasUnextractableFormula = true;
          else delete block.hasUnextractableFormula;
          if (candidate.sessionSignature) block.sessionSignature = candidate.sessionSignature;
          else delete block.sessionSignature;
          used.add(block);
          if (block.status === 'done' && block.translation) {
            insertAfterSource(block, block.translation);
            applySourceTypography(block.translation, block, 18);
          } else if (block.status === 'error' && block.errorElement) {
            insertAfterSource(block, block.errorElement);
            applySourceTypography(block.errorElement, block, 14);
          } else if (block.status === 'translating' && block.pendingElement) {
            insertAfterSource(block, block.pendingElement);
            applySourceTypography(block.pendingElement, block, 14);
          } else if (block.status === 'done' || block.status === 'error') {
            block.status = 'idle';
            newWork = true;
          }
          syncBlockFormulaNotice(block);
          structureChanged = true;
        } else {
          block = candidate;
          used.add(block);
          newWork = true;
          structureChanged = true;
        }
      }
      nextBlocks.push(block);
    }

    for (const block of previousBlocks) {
      if (used.has(block)) continue;
      clearBlockPending(block);
      restoreBlockSource(block);
      block.translation?.remove();
      block.errorElement?.remove();
      structureChanged = true;
    }
    const retained = new Set(nextBlocks);
    queue = queue.filter((block) => retained.has(block) && block.status === 'queued');
    blocks = nextBlocks;
    blocks.forEach(applyBlockDisplayMode);
    if (articleContainer !== nextRoot) {
      articleContainer = nextRoot;
      observeArticleMutations();
    }
    if (structureChanged) observeBlocks();
    if (!newWork && !structureChanged && !truncationChanged) return;

    if (newWork && currentState.phase === 'complete') {
      currentState = { ...currentState, phase: 'running' };
      delete currentState.message;
      delete currentState.pauseReason;
      if (!controlCollapseUserSet) controlCollapsed = false;
    }
    if (currentState.phase === 'running') {
      for (const block of blocks) {
        if (block.status === 'idle') enqueue(block);
      }
    }
    syncCounts();
    if (
      currentState.phase === 'running' &&
      currentState.translated + currentState.failed === currentState.total
    ) {
      settleCompletedState();
      return;
    }
    publish();
    if (currentState.phase === 'running') void processQueue();
  };

  const refreshDynamicBlocks = (): void => {
    const targetLanguage = currentState.targetLanguage;
    if (!targetLanguage || currentState.phase === 'idle') return;
    const selection = articleContainer?.isConnected
      ? {
          root: articleContainer,
          ...candidateElements(articleContainer, targetLanguage),
        }
      : articleRoot(targetLanguage);
    assignSessionSignatures(selection.blocks);
    sessionDocumentSignatures = selection.blocks
      .map((block) => block.sessionSignature)
      .filter((signature): signature is string => Boolean(signature));
    scopeExcludedElements.clear();
    for (const block of selection.blocks) {
      if (
        block.sessionSignature &&
        sessionExcludedSignatures.has(block.sessionSignature)
      ) scopeExcludedElements.add(block.element);
    }
    reconcileDynamicBlocks(
      selection.blocks.filter((block) => !scopeExcludedElements.has(block.element)),
      selection.root,
      selection.truncated,
    );
  };

  const removeBlockError = (block: BilingualBlock): void => {
    block.errorElement?.remove();
    delete block.errorElement;
  };

  const settleCompletedState = (): boolean => {
    syncCounts();
    if (currentState.translated + currentState.failed < currentState.total) return false;
    if (currentState.contentTruncated) {
      currentState.message = msg`已完成已识别的 ${currentState.total} 段；页面仍有后续正文超出安全上限。`;
    } else delete currentState.message;
    delete currentState.pauseReason;
    resumeAfterInteractive = false;
    if (!controlCollapseUserSet) controlCollapsed = true;
    setState({ phase: 'complete' });
    return true;
  };

  const retryBlock = (block: BilingualBlock): void => {
    if (block.status !== 'error' || !block.element.isConnected) return;
    removeBlockError(block);
    queue = queue.filter((candidate) => candidate !== block);
    block.status = 'idle';
    enqueue(block, 'front');
    for (const candidate of blocks) {
      if (candidate.status === 'idle') enqueue(candidate);
    }
    syncCounts();
    consecutiveIsolatedFailures = 0;
    delete currentState.message;
    setState({ phase: 'running' });
    void processQueue();
  };

  const markIsolatedFailure = (block: BilingualBlock, message: string): void => {
    block.status = 'error';
    removeBlockError(block);
    const error = blockErrorElement(block, message, () => retryBlock(block));
    replacePendingOrInsert(block, error);
    block.errorElement = error;
    consecutiveIsolatedFailures += 1;
    if (settleCompletedState()) return;
    if (consecutiveIsolatedFailures >= 3) {
      setState({
        phase: 'error',
        message: t('连续多个段落翻译失败，已暂停后续请求；可稍后重试失败段。'),
      });
      return;
    }
    publish();
  };

  const restorePageStateAfterRetranslation = (block: BilingualBlock): boolean => {
    const restore = block.restoreStateAfterRetranslation;
    delete block.restoreStateAfterRetranslation;
    if (!restore) return false;
    currentState = { ...currentState, phase: restore.phase };
    delete currentState.message;
    delete currentState.pauseReason;
    if (restore.message !== undefined) currentState.message = restore.message;
    if (restore.pauseReason !== undefined) currentState.pauseReason = restore.pauseReason;
    syncCounts();
    publish();
    return true;
  };

  const finishRetranslationFailure = (
    block: BilingualBlock,
    message: string,
    globalFailure: boolean,
  ): void => {
    delete block.bypassCacheNext;
    block.status = 'done';
    setTranslationBusy(block, false);
    setTranslationFeedback(
      block,
      msg`重译失败：${message.split('\n')[0]?.slice(0, 100) || t('请重试')}`,
      3_000,
    );
    if (restorePageStateAfterRetranslation(block)) return;
    syncCounts();
    if (globalFailure) {
      delete currentState.pauseReason;
      setState({ phase: 'error', message: msg`本段重译失败：${message}` });
      return;
    }
    if (!settleCompletedState()) publish();
  };

  const requestBlockRetranslation = (block: BilingualBlock): void => {
    if (block.status !== 'done' || !block.translation?.isConnected) return;
    setTouchActionsExpanded(block, false);
    if (interactiveSuspensions.size) {
      setTranslationFeedback(block, t('当前选区翻译完成后再重试本段'));
      return;
    }
    if (['paused', 'stopped', 'error'].includes(currentState.phase)) {
      block.restoreStateAfterRetranslation = {
        phase: currentState.phase,
        ...(currentState.message !== undefined ? { message: currentState.message } : {}),
        ...(currentState.pauseReason !== undefined
          ? { pauseReason: currentState.pauseReason }
          : {}),
      };
    } else delete block.restoreStateAfterRetranslation;
    queue = queue.filter((candidate) => candidate !== block);
    block.bypassCacheNext = true;
    block.status = 'idle';
    enqueue(block, 'front');
    setTranslationBusy(block, true);
    syncCounts();
    consecutiveIsolatedFailures = 0;
    delete currentState.message;
    delete currentState.pauseReason;
    setState({ phase: 'running' });
    void processQueue();
  };

  const blockRequestStillCurrent = (block: BilingualBlock, requestedText: string): boolean =>
    blocks.includes(block) &&
    block.element.isConnected &&
    block.text === requestedText &&
    readableElementText(block.element) === requestedText;

  const discardStaleBlockRequest = (
    block: BilingualBlock,
    requestId: string,
  ): void => {
    interactionPreemptedRequestIds.delete(requestId);
    clearBlockPending(block);
    if (blocks.includes(block) && block.status === 'translating') block.status = 'idle';
    syncCounts();
    publish();
    scheduleDynamicScan(0);
  };

  const completeBlockTranslation = (
    block: BilingualBlock,
    translatedText: string,
    options: {
      preserveHidden?: boolean;
      replacingTranslation?: boolean;
      revealActionsHint?: boolean;
    } = {},
  ): void => {
    const translation = translationElement(
      block,
      translatedText,
      currentState.targetLanguage!,
      {
        copy: () => void copyBlockTranslation(block),
        retranslate: () => requestBlockRetranslation(block),
        toggleHidden: () => setTranslationHidden(
          block,
          !block.translation?.hasAttribute(TRANSLATION_HIDDEN_ATTRIBUTE),
        ),
        toggleMore: () => setTouchActionsExpanded(
          block,
          !block.translation?.hasAttribute(TRANSLATION_TOUCH_EXPANDED_ATTRIBUTE),
        ),
        ...(block.hasUnextractableFormula
          ? { recognizeFormula: () => recognizeBlockVisualFormula(block) }
          : {}),
      },
    );
    translation.toggleAttribute(
      TRANSLATION_GLOBAL_HIDDEN_ATTRIBUTE,
      currentState.translationsHidden,
    );
    insertTranslation(block, translation);
    block.translatedText = translatedText.trim();
    renderBilingualTranslation(translation, block.translatedText);
    if (options.preserveHidden) setTranslationHidden(block, true);
    block.status = 'done';
    delete block.restoredFromSession;
    delete block.restoredFromLocal;
    delete block.batchFallbackNext;
    applyBlockDisplayMode(block);
    consecutiveIsolatedFailures = 0;
    if (
      options.revealActionsHint !== false &&
      !options.replacingTranslation &&
      !currentState.translationsHidden
    ) void revealTranslationActionsHint(block);
    if (options.replacingTranslation && restorePageStateAfterRetranslation(block)) {
      void persistSessionBlock(block);
      return;
    }
    if (!settleCompletedState()) publish();
    void persistSessionBlock(block);
  };

  const translateBlock = async (block: BilingualBlock, revision: number): Promise<void> => {
    const requestId = crypto.randomUUID();
    const requestedText = block.text;
    const replacingTranslation = Boolean(block.translation);
    const preserveHidden = block.translation?.hasAttribute(TRANSLATION_HIDDEN_ATTRIBUTE) ?? false;
    activeRequestId = requestId;
    block.status = 'translating';
    if (!replacingTranslation) scheduleBlockPending(block, requestId, revision);
    const config = options.requestConfig();
    const contextText = referenceContextForBlock(block);
    try {
      const response = await browser.runtime.sendMessage({
        type: 'TRANSLATE_BILINGUAL_PAGE_SEGMENT',
        payload: {
          requestId,
          text: block.text,
          pageUrl: options.pageUrl(),
          targetLanguage: currentState.targetLanguage!,
          sourceLanguage: config.sourceLanguage,
          style: config.style,
          contentMode: config.contentMode,
          ...(contextText ? { contextText } : {}),
          ...(block.bypassCacheNext ? { bypassCache: true } : {}),
        },
      } satisfies RuntimeMessage) as TranslateRuntimeResponse;
      if (disposed || revision !== taskRevision || activeRequestId !== requestId) return;
      activeRequestId = undefined;
      if (!blockRequestStillCurrent(block, requestedText)) {
        discardStaleBlockRequest(block, requestId);
        return;
      }
      if (!response.ok) {
        if (interactionPreemptedRequestIds.delete(requestId)) {
          clearBlockPending(block);
          block.status = 'idle';
          enqueue(block, 'front');
          syncCounts();
          publish();
          return;
        }
        const message = translationErrorMessage(response.error.code, response.error.message);
        if (replacingTranslation) {
          finishRetranslationFailure(
            block,
            message,
            !isIsolatedBilingualBlockError(response.error.code),
          );
          return;
        }
        if (isIsolatedBilingualBlockError(response.error.code)) {
          markIsolatedFailure(block, message);
          return;
        }
        block.status = 'error';
        clearBlockPending(block);
        syncCounts();
        setState({
          phase: 'error',
          message,
        });
        return;
      }
      if (!block.element.isConnected) {
        if (replacingTranslation) {
          finishRetranslationFailure(block, t('网页正文已经变化，请重新开始正文翻译。'), true);
          return;
        }
        block.status = 'error';
        clearBlockPending(block);
        syncCounts();
        setState({ phase: 'error', message: t('网页正文已经变化，请清除后重新开始。') });
        return;
      }
      interactionPreemptedRequestIds.delete(requestId);
      delete block.bypassCacheNext;
      completeBlockTranslation(block, response.data.result.translatedText, {
        preserveHidden,
        replacingTranslation,
      });
    } catch (error) {
      if (disposed || revision !== taskRevision || activeRequestId !== requestId) return;
      activeRequestId = undefined;
      if (!blockRequestStillCurrent(block, requestedText)) {
        discardStaleBlockRequest(block, requestId);
        return;
      }
      if (interactionPreemptedRequestIds.delete(requestId)) {
        clearBlockPending(block);
        block.status = 'idle';
        enqueue(block, 'front');
        syncCounts();
        publish();
        return;
      }
      if (replacingTranslation) {
        finishRetranslationFailure(
          block,
          error instanceof Error ? error.message : t('无法重新翻译本段。'),
          true,
        );
        return;
      }
      block.status = 'error';
      clearBlockPending(block);
      syncCounts();
      setState({
        phase: 'error',
        message: error instanceof Error ? error.message : t('无法继续翻译网页正文。'),
      });
    }
  };

  const requeueBatch = (
    batch: readonly BilingualBlock[],
    options: { fallbackToSingles?: boolean } = {},
  ): void => {
    for (const block of [...batch].reverse()) {
      clearBlockPending(block);
      if (!blocks.includes(block) || !block.element.isConnected) continue;
      block.status = 'idle';
      if (options.fallbackToSingles) block.batchFallbackNext = true;
      enqueue(block, 'front');
    }
    syncCounts();
    publish();
  };

  const translateBlockBatch = async (
    batch: readonly BilingualBlock[],
    revision: number,
  ): Promise<void> => {
    const requestId = crypto.randomUUID();
    const requestedTexts = new Map(batch.map((block) => [block, block.text]));
    const itemIds = new Map(batch.map((block, index) => [block, `B${index + 1}`]));
    activeRequestId = requestId;
    for (const block of batch) block.status = 'translating';
    const pendingBlock = batch.find((block) => !block.translation?.isConnected) ?? batch[0];
    if (pendingBlock) scheduleBlockPending(pendingBlock, requestId, revision);
    syncCounts();
    publish();
    const config = options.requestConfig();
    const contextText = batch[0] ? referenceContextForBlock(batch[0]) : undefined;
    try {
      const response = await browser.runtime.sendMessage({
        type: 'TRANSLATE_DOCUMENT_BATCH',
        payload: {
          requestId,
          items: batch.map((block) => ({
            id: itemIds.get(block)!,
            text: block.text,
          })),
          pageUrl: options.pageUrl(),
          targetLanguage: currentState.targetLanguage!,
          sourceLanguage: config.sourceLanguage,
          style: config.style,
          contentMode: config.contentMode,
          ...(contextText ? { contextText } : {}),
        },
      } satisfies RuntimeMessage) as TranslationBatchRuntimeResponse;
      if (disposed || revision !== taskRevision || activeRequestId !== requestId) return;
      activeRequestId = undefined;
      if (interactionPreemptedRequestIds.delete(requestId)) {
        requeueBatch(batch);
        return;
      }
      if (!response.ok) {
        if (isIsolatedBilingualBlockError(response.error.code)) {
          requeueBatch(batch, { fallbackToSingles: true });
          return;
        }
        const message = translationErrorMessage(response.error.code, response.error.message);
        batch.forEach((block, index) => {
          clearBlockPending(block);
          block.status = index === 0 ? 'error' : 'queued';
        });
        syncCounts();
        setState({ phase: 'error', message });
        return;
      }

      const translatedById = new Map(
        response.data.items.map((item) => [item.id, item.translatedText]),
      );
      const fallback: BilingualBlock[] = [];
      let revealedHint = false;
      for (const block of batch) {
        clearBlockPending(block);
        const requestedText = requestedTexts.get(block)!;
        if (!blockRequestStillCurrent(block, requestedText)) {
          if (blocks.includes(block) && block.status === 'translating') block.status = 'idle';
          scheduleDynamicScan(0);
          continue;
        }
        const translatedText = translatedById.get(itemIds.get(block)!);
        if (!translatedText?.trim()) {
          block.status = 'idle';
          block.batchFallbackNext = true;
          fallback.push(block);
          continue;
        }
        completeBlockTranslation(block, translatedText, {
          revealActionsHint: !revealedHint,
        });
        revealedHint = true;
      }
      for (const block of [...fallback].reverse()) enqueue(block, 'front');
      syncCounts();
      if (!settleCompletedState()) publish();
    } catch (error) {
      if (disposed || revision !== taskRevision || activeRequestId !== requestId) return;
      activeRequestId = undefined;
      if (interactionPreemptedRequestIds.delete(requestId)) {
        requeueBatch(batch);
        return;
      }
      batch.forEach((block, index) => {
        clearBlockPending(block);
        block.status = index === 0 ? 'error' : 'queued';
      });
      syncCounts();
      setState({
        phase: 'error',
        message: error instanceof Error ? error.message : t('无法继续翻译网页正文。'),
      });
    }
  };

  const processQueue = async (): Promise<void> => {
    if (activeTask || currentState.phase !== 'running') return;
    const revision = taskRevision;
    activeTask = (async () => {
      while (currentState.phase === 'running' && revision === taskRevision) {
        prioritizeQueueForViewport();
        const block = queue.shift();
        if (!block) break;
        if (block.status !== 'queued') continue;
        const singleRequest = Boolean(
          block.urgentQueue ||
          block.batchFallbackNext ||
          block.bypassCacheNext ||
          block.translation?.isConnected,
        );
        delete block.urgentQueue;
        if (singleRequest) {
          delete block.batchFallbackNext;
          await translateBlock(block, revision);
        } else {
          const firstBounds = block.element.getBoundingClientRect();
          const nearViewport = firstBounds.bottom >= -80 && firstBounds.top <= window.innerHeight + 240;
          const candidates = [block, ...queue]
            .filter((candidate) => candidate.status === 'queued')
            .map((candidate) => ({
              value: candidate,
              text: candidate.text,
              urgent: Boolean(
                candidate.urgentQueue ||
                candidate.batchFallbackNext ||
                candidate.bypassCacheNext ||
                candidate.translation?.isConnected,
              ),
            }));
          const selected = takeDocumentTranslationBatch(candidates, {
            maximumItems: nearViewport ? 2 : 6,
          }).map((candidate) => candidate.value);
          if (selected.length < 2) {
            await translateBlock(block, revision);
          } else {
            const selectedSet = new Set(selected.slice(1));
            queue = queue.filter((candidate) => !selectedSet.has(candidate));
            await translateBlockBatch(selected, revision);
          }
        }
        if (currentState.phase !== 'running') break;
      }
    })().finally(() => {
      activeTask = undefined;
      if (currentState.phase === 'running' && queue.length) void processQueue();
    });
    await activeTask;
  };

  const resume = (retryFailed = true): void => {
    consecutiveIsolatedFailures = 0;
    const failedBlocks = retryFailed
      ? blocks.filter((block) => block.status === 'error')
      : [];
    queue = queue.filter((block) => block.status === 'queued');
    for (const block of [...failedBlocks].reverse()) {
      removeBlockError(block);
      block.status = 'idle';
      enqueue(block, 'front');
    }
    for (const block of blocks) {
      if (block.status === 'idle') enqueue(block);
    }
    syncCounts();
    delete currentState.message;
    delete currentState.pauseReason;
    setState({ phase: 'running' });
    void processQueue();
  };

  const suspendForInteractiveTranslation = (): string | undefined => {
    blocks
      .filter((block) => block.status === 'translating')
      .forEach((block) => clearBlockPending(block));
    if (currentState.phase === 'paused' && currentState.pauseReason === 'user') {
      if (activeRequestId) interactionPreemptedRequestIds.add(activeRequestId);
      return undefined;
    }
    if (
      currentState.phase !== 'running' &&
      !(currentState.phase === 'paused' && currentState.pauseReason === 'interactive')
    ) return undefined;
    const token = crypto.randomUUID();
    interactiveSuspensions.add(token);
    if (currentState.phase === 'running') {
      resumeAfterInteractive = true;
      if (activeRequestId) interactionPreemptedRequestIds.add(activeRequestId);
      setState({
        phase: 'paused',
        pauseReason: 'interactive',
        message: t('正在处理划词，正文稍后继续。'),
      });
    }
    return token;
  };

  const resumeAfterInteractiveTranslation = (token: string | undefined): void => {
    if (!token || !interactiveSuspensions.delete(token) || interactiveSuspensions.size) return;
    if (
      !resumeAfterInteractive ||
      currentState.phase !== 'paused' ||
      currentState.pauseReason !== 'interactive'
    ) return;
    resumeAfterInteractive = false;
    resume(false);
  };

  const begin = async (
    targetLanguage: SupportedTargetLanguage,
    requireStoredSession: boolean,
    skipLongPageConfirmation = false,
    singleElement?:HTMLElement,
  ): Promise<BilingualPageState | undefined> => {
    if (disposed) return snapshot();
    destroyLauncher();
    stopLauncherNavigationMonitor();
    pendingLanguageSwitch = undefined;
    if (currentState.phase !== 'idle') {
      const shouldRedetect = currentState.targetLanguage === targetLanguage &&
        currentState.phase === 'error' && currentState.total === 0;
      if (currentState.targetLanguage === targetLanguage && !shouldRedetect) {
        if (
          ['paused', 'stopped', 'error'].includes(currentState.phase) ||
          (currentState.phase === 'complete' && currentState.failed > 0)
        ) resume();
        return snapshot();
      }
      await discardSession();
      await discardRetainedSession();
      clear(false);
    }
    const discoveryRevision = ++taskRevision;
    const quickSelection = articleRoot(
      targetLanguage,
      undefined,
      BILINGUAL_DISCOVERY_PREVIEW_LIMIT,
    );
    const discovery = singleElement?{blocks:[candidateBlock(singleElement,targetLanguage)].filter((block):block is BilingualBlock=>Boolean(block)),truncated:false}:await candidateElementsProgressively(
      quickSelection.root,
      targetLanguage,
    );
    if (disposed || discoveryRevision !== taskRevision) return snapshot();
    const selection: BilingualArticleSelection = {
      root: quickSelection.root,
      ...discovery,
    };
    assignSessionSignatures(selection.blocks);
    const descriptor = sessionDescriptor(targetLanguage);
    let [stored, retained] = singleElement?[undefined,undefined]:await Promise.all([
      readSession(descriptor),
      readRetainedSession(descriptor),
    ]);
    if (disposed) return snapshot();
    const documentSignatures = selection.blocks
      .map((block) => block.sessionSignature)
      .filter((signature): signature is string => Boolean(signature));
    if (stored && !bilingualPageSessionMatchesDocument(
      stored.documentSignatures,
      documentSignatures,
    )) {
      await discardSession(descriptor);
      stored = undefined;
    }
    const retainedMatchesDocument = Boolean(retained && bilingualPageSessionMatchesDocument(
      retained.documentSignatures,
      documentSignatures,
    ));
    const retainedForRestore = retainedMatchesDocument ? retained : undefined;
    if (requireStoredSession && !stored && !retainedForRestore) return undefined;
    const presentation = stored ?? retainedForRestore;

    const selectedScopeSignatures = new Set(
      selection.blocks
        .filter((block) => scopeExcludedElements.has(block.element))
        .map((block) => block.sessionSignature)
        .filter((signature): signature is string => Boolean(signature)),
    );
    const selectedBlocks = selection.blocks.filter(
      (block) => !scopeExcludedElements.has(block.element),
    );
    if (
      !requireStoredSession &&
      !presentation &&
      !skipLongPageConfirmation &&
      bilingualPageNeedsStartConfirmation(selectedBlocks.length)
    ) {
      const estimatedBatchCount = estimateDocumentTranslationBatchCount(
        selectedBlocks.map((block) => block.text),
      );
      articleContainer = selection.root;
      sourcePageIdentity = pageIdentity(options.pageUrl());
      sessionExcludedSignatures = selectedScopeSignatures;
      currentState = {
        phase: 'preview',
        total: selectedBlocks.length,
        translated: 0,
        failed: 0,
        estimatedBatchCount,
        contentTruncated: selection.truncated,
        displayMode: 'bilingual',
        translationsHidden: false,
        targetLanguage,
        message: msg`已识别 ${selectedBlocks.length} 段，预计约 ${estimatedBatchCount} 次批量请求；确认前不会调用翻译接口。`,
      };
      controlCollapsed = false;
      controlCollapseUserSet = false;
      publishState();
      return snapshot();
    }
    activeSessionDescriptor = singleElement?undefined:descriptor;
    sessionDocumentSignatures = documentSignatures;
    sessionExcludedSignatures = new Set(
      presentation?.excludedSignatures ?? selectedScopeSignatures,
    );
    scopeExcludedElements.clear();
    for (const block of selection.blocks) {
      if (
        block.sessionSignature &&
        sessionExcludedSignatures.has(block.sessionSignature)
      ) scopeExcludedElements.add(block.element);
    }
    blocks = selection.blocks.filter((block) => !scopeExcludedElements.has(block.element));
    articleContainer = selection.root;
    sourcePageIdentity = pageIdentity(options.pageUrl());
    currentState = {
      phase: blocks.length ? 'running' : 'error',
      total: blocks.length,
      translated: 0,
      failed: 0,
      contentTruncated: selection.truncated,
      displayMode: presentation?.displayMode ?? 'bilingual',
      translationsHidden: presentation?.displayMode === 'source',
      targetLanguage,
      retainedLocally: Boolean(retained),
      ...(!blocks.length ? { message: t('当前页面没有识别到适合双语阅读的正文。') } : {}),
    };
    controlCollapsed = presentation?.controlCollapsed ?? false;
    controlCollapseUserSet = Boolean(presentation);
    if (stored || retainedForRestore) {
      const storedBlocks = new Map<
        string,
        { block: BilingualPageSessionBlock; source: 'session' | 'local' }
      >();
      for (const block of retainedForRestore?.blocks ?? []) {
        storedBlocks.set(block.signature, { block, source: 'local' });
      }
      for (const block of stored?.blocks ?? []) {
        storedBlocks.set(block.signature, { block, source: 'session' });
      }
      for (const block of blocks) {
        const restored = block.sessionSignature
          ? storedBlocks.get(block.sessionSignature)
          : undefined;
        if (!restored) continue;
        const translation = translationElement(
          block,
          restored.block.translatedText,
          targetLanguage,
          {
            copy: () => void copyBlockTranslation(block),
            retranslate: () => requestBlockRetranslation(block),
            toggleHidden: () => setTranslationHidden(
              block,
              !block.translation?.hasAttribute(TRANSLATION_HIDDEN_ATTRIBUTE),
            ),
            toggleMore: () => setTouchActionsExpanded(
              block,
              !block.translation?.hasAttribute(TRANSLATION_TOUCH_EXPANDED_ATTRIBUTE),
            ),
            ...(block.hasUnextractableFormula
              ? { recognizeFormula: () => recognizeBlockVisualFormula(block) }
              : {}),
          },
        );
        translation.toggleAttribute(
          TRANSLATION_GLOBAL_HIDDEN_ATTRIBUTE,
          currentState.translationsHidden,
        );
        insertTranslation(block, translation);
        block.translatedText = restored.block.translatedText;
        renderBilingualTranslation(translation, block.translatedText);
        if (restored.block.hidden) setTranslationHidden(block, true);
        block.status = 'done';
        block.restoredFromSession = true;
        if (restored.source === 'local') block.restoredFromLocal = true;
        applyBlockDisplayMode(block);
      }
      syncCounts();
      if (presentation?.activity === 'paused') {
        currentState.phase = 'paused';
        currentState.pauseReason = 'user';
        currentState.message = retainedForRestore && !stored
          ? t('已从本机恢复上次暂停的正文翻译。')
          : t('已恢复上次暂停的正文翻译。');
      } else if (presentation?.activity === 'stopped') {
        currentState.phase = 'stopped';
        currentState.message = retainedForRestore && !stored
          ? t('已从本机恢复上次停止时的正文译文。')
          : t('已恢复上次停止时的正文译文。');
      } else if (currentState.translated === currentState.total) {
        currentState.phase = 'complete';
      }
    }
    publish();
    if (!blocks.length) return snapshot();
    installTranslationStyle();
    taskRevision += 1;
    observeBlocks();
    if(!singleParagraphMode)observeArticleMutations();
    if (currentState.phase === 'running') {
      blocks.filter((block) => block.status === 'idle').forEach((block) => enqueue(block));
      const firstPendingBlock = blocks.find((block) => block.status === 'idle');
      if (!queue.length && firstPendingBlock) enqueue(firstPendingBlock);
    }
    navigationTimer = window.setInterval(() => {
      if (pageIdentity(options.pageUrl()) !== sourcePageIdentity) {
        resetForArticleChange(t('页面已切换，请重新开始正文翻译。'));
        return;
      }
      if (!articleContainer?.isConnected) scheduleDynamicScan(0);
    }, 750);
    void persistSessionState();
    if (currentState.phase === 'running') void processQueue();
    return snapshot();
  };

  const start = async (targetLanguage: SupportedTargetLanguage): Promise<BilingualPageState> => {
    if(singleParagraphMode){singleParagraphMode=false;clear(false)}
    return await begin(targetLanguage,false)??snapshot();
  };
  const translateParagraph=async(element:HTMLElement,targetLanguage:SupportedTargetLanguage):Promise<BilingualPageState>=>{
    if(disposed||!element.isConnected||!candidateBlock(element,targetLanguage))return snapshot();
    if(currentState.targetLanguage===targetLanguage){
      const existing=blocks.find(block=>block.element===element);
      if(existing){
        if(existing.status==='done'){existing.translation?.removeAttribute(TRANSLATION_HIDDEN_ATTRIBUTE);return snapshot()}
        if(existing.status==='error'&&singleParagraphMode)retryBlock(existing);
        if(singleParagraphMode&&existing.status==='idle'&&currentState.phase==='running')await control('stop');
        if(singleParagraphMode&&existing.status==='idle'&&['stopped','complete'].includes(currentState.phase)){
          blocks=blocks.filter(block=>block.status!=='idle'||block===existing);
          enqueue(existing,'front');syncCounts();delete currentState.message;delete currentState.pauseReason;
          setState({phase:'running'});void processQueue();
        }
        return snapshot();
      }
    }
    if(currentState.phase!=='idle'&&(!singleParagraphMode||currentState.targetLanguage!==targetLanguage))return snapshot();
    if(currentState.phase==='idle'){singleParagraphMode=true;return await begin(targetLanguage,false,true,element)??snapshot()}
    if(singleParagraphMode&&currentState.phase==='running')await control('stop');
    if(!['complete','stopped'].includes(currentState.phase))return snapshot();
    blocks=blocks.filter(block=>block.status!=='idle');
    const block=candidateBlock(element,targetLanguage);if(!block)return snapshot();blocks.push(block);assignSessionSignatures(blocks);sessionDocumentSignatures=blocks.map(item=>item.sessionSignature!).filter(Boolean);
    enqueue(block);syncCounts();setState({phase:'running'});void processQueue();return snapshot();
  };

  const restoreSession = async (): Promise<BilingualPageState | undefined> => {
    if (disposed || currentState.phase !== 'idle') return undefined;
    return begin(options.preferredTargetLanguage(), true);
  };

  const control = async (action: BilingualPageAction): Promise<BilingualPageState> => {
    if (action === 'clear') {
      await discardSession();
      await discardRetainedSession();
      clear();
      return snapshot();
    }
    if (action === 'enable-retention' || action === 'disable-retention') {
      return setRetention(action === 'enable-retention');
    }
    if (action === 'adjust-scope') {
      if (currentState.phase === 'preview') beginScopePreview();
      return snapshot();
    }
    if (action === 'confirm-start') {
      if (
        currentState.phase !== 'preview' ||
        !isSupportedTargetLanguage(currentState.targetLanguage)
      ) return snapshot();
      const targetLanguage = currentState.targetLanguage;
      currentState = { ...EMPTY_BILINGUAL_PAGE_STATE };
      articleContainer = undefined;
      sourcePageIdentity = '';
      return await begin(targetLanguage, false, true) ?? snapshot();
    }
    if (action === 'toggle-translations') {
      if (currentState.phase !== 'idle' && currentState.translated > 0) {
        setDisplayMode(
          bilingualPageDisplayMode(currentState) === 'source' ? 'bilingual' : 'source',
        );
      }
      return snapshot();
    }
    if (
      action === 'style-standard' ||
      action === 'style-quote' ||
      action === 'style-blur'
    ) {
      const nextStyle = normalizeBilingualPageStyle(action.replace('style-', ''));
      translationStyle = nextStyle;
      if (nextStyle === 'standard') {
        void browser.storage.local.remove(BILINGUAL_PAGE_STYLE_STORAGE_KEY).catch(() => undefined);
      } else {
        void browser.storage.local.set({ [BILINGUAL_PAGE_STYLE_STORAGE_KEY]: nextStyle }).catch(() => undefined);
      }
      if (nextStyle !== 'blur') {
        document.querySelectorAll<HTMLElement>(`[${TRANSLATION_ATTRIBUTE}][data-pi-bilingual-revealed]`)
          .forEach((el) => el.removeAttribute('data-pi-bilingual-revealed'));
      }
      publishState();
      return snapshot();
    }
    if (
      action === 'display-bilingual' ||
      action === 'display-translation' ||
      action === 'display-source'
    ) {
      if (currentState.phase !== 'idle' && currentState.translated > 0) {
        setDisplayMode(action.replace('display-', '') as BilingualPageDisplayMode);
      }
      return snapshot();
    }
    if (
      currentState.phase === 'idle' ||
      (currentState.phase === 'complete' && currentState.failed === 0)
    ) return snapshot();
    if (action === 'pause' && currentState.phase === 'running') {
      resumeAfterInteractive = false;
      delete currentState.message;
      setState({ phase: 'paused', pauseReason: 'user' });
    } else if (
      action === 'resume' && (
        ['paused', 'stopped', 'error'].includes(currentState.phase) ||
        (currentState.phase === 'complete' && currentState.failed > 0)
      )
    ) {
      if (currentState.pauseReason === 'interactive' && interactiveSuspensions.size) {
        return snapshot();
      }
      resumeAfterInteractive = false;
      resume();
    } else if (action === 'stop') {
      taskRevision += 1;
      cancelActiveRequest();
      resumeAfterInteractive = false;
      interactionPreemptedRequestIds.clear();
      blocks.forEach((block) => {
        if (block.status !== 'queued' && block.status !== 'translating') return;
        clearBlockPending(block);
        block.status = block.translation?.isConnected ? 'done' : 'idle';
        delete block.batchFallbackNext;
        delete block.bypassCacheNext;
        delete block.restoreStateAfterRetranslation;
        setTranslationBusy(block, false);
      });
      queue = [];
      syncCounts();
      delete currentState.message;
      delete currentState.pauseReason;
      setState({ phase: 'stopped' });
    }
    return snapshot();
  };

  return {
    start,
    translateParagraph,
    restoreSession,
    control,
    refreshDiscovery,
    refreshLayout: () => { queueMicrotask(placeControl); scheduleLauncherPlacement(); },
    suspendForInteractiveTranslation,
    resumeAfterInteractiveTranslation,
    state: snapshot,
    exportResult,
    dispose: () => {
      if (disposed) return;
      if (launcherRefreshTimer !== undefined) window.clearTimeout(launcherRefreshTimer);
      launcherRefreshTimer = undefined;
      if (resultCopyFeedbackTimer !== undefined) window.clearTimeout(resultCopyFeedbackTimer);
      resultCopyFeedbackTimer = undefined;
      void persistSessionState();
      clear(false);
      document.removeEventListener('click', handleBlurRevealClick);
      browser.storage.onChanged.removeListener(handleBilingualStyleStorageChange);
      document.documentElement.removeAttribute('data-pi-bilingual-style');
      document.documentElement.removeAttribute('data-pi-bilingual-translation-only');
      scopeExcludedElements.clear();
      stopLauncherNavigationMonitor();
      disposed = true;
    },
  };
}
