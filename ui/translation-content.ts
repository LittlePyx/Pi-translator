import type {
  LatexMathMlBatchResponse,
  RuntimeMessage,
} from '../core/messaging/messages';
import {
  latexRenderParts,
  splitLatexDisplaySegments,
} from '../core/translation/latex-display';
import { splitLightMarkupWithRanges } from '../core/translation/light-markup';
import { t } from '../core/i18n/ui-language';

const boundFormulaCopyRoots = new WeakSet<Document | ShadowRoot>();

export function extractFormulaMathMl(mathContainer: ParentNode): string | undefined {
  if (typeof mathContainer.querySelector !== 'function') return undefined;
  const math = mathContainer.querySelector('math');
  if (!math) return undefined;
  const raw = math.outerHTML;
  if (!raw) return undefined;
  if (/\bxmlns\s*=/iu.test(raw)) return raw;
  return raw.replace(/^<math\b/iu, '<math xmlns="http://www.w3.org/1998/Math/MathML"');
}

function ensureFormulaCopyController(rootNode: Node): void {
  if (typeof Document === 'undefined' || typeof window === 'undefined') return;
  const isLiveDocument = rootNode instanceof Document && rootNode === document;
  const isShadow =
    typeof ShadowRoot !== 'undefined' &&
    rootNode instanceof ShadowRoot &&
    rootNode.host?.ownerDocument === document;
  if (!isLiveDocument && !isShadow) return;
  const root = rootNode as Document | ShadowRoot;
  if (boundFormulaCopyRoots.has(root)) return;
  boundFormulaCopyRoots.add(root);

  let activeMath: HTMLElement | undefined;
  let bar: HTMLDivElement | undefined;
  let hideTimer: number | undefined;
  let feedbackTimer: number | undefined;
  let visibleEvents: AbortController | undefined;
  let copyRevision = 0;

  const clearHideTimer = (): void => {
    if (hideTimer !== undefined) {
      window.clearTimeout(hideTimer);
      hideTimer = undefined;
    }
  };

  const resetFeedback = (): void => {
    if (feedbackTimer !== undefined) {
      window.clearTimeout(feedbackTimer);
      feedbackTimer = undefined;
    }
    const copied = bar?.querySelector<HTMLButtonElement>('[data-copied]');
    if (copied) {
      copied.textContent = copied.dataset.formulaCopy === 'latex' ? t('复制 LaTeX') : t('复制 MathML');
      copied.style.removeProperty('width');
      delete copied.dataset.copied;
    }
  };

  const destroyBar = (): void => {
    clearHideTimer();
    resetFeedback();
    visibleEvents?.abort();
    visibleEvents = undefined;
    activeMath?.removeAttribute('data-pi-formula-hover');
    activeMath = undefined;
    bar?.remove();
    bar = undefined;
  };

  const scheduleHide = (): void => {
    clearHideTimer();
    hideTimer = window.setTimeout(() => {
      hideTimer = undefined;
      destroyBar();
    }, 180);
  };

  const positionBar = (): void => {
    if (!bar || !activeMath || !activeMath.isConnected) {
      destroyBar();
      return;
    }
    const rect = activeMath.getBoundingClientRect();
    if (rect.width <= 0 && rect.height <= 0) {
      destroyBar();
      return;
    }
    // The bar is a sibling of the card. Keep it out of the card's scrolling
    // and backdrop-filter context, but constrain it to the same visible area.
    const panel = isShadow ? activeMath.closest<HTMLElement>('.surface') : null;
    const bounds = panel?.getBoundingClientRect();
    const leftEdge = Math.max(0, bounds?.left ?? 0) + 8;
    const rightEdge = Math.min(window.innerWidth, bounds?.right ?? window.innerWidth) - 8;
    const topEdge = Math.max(0, bounds?.top ?? 0) + 6;
    const bottomEdge = Math.min(window.innerHeight, bounds?.bottom ?? window.innerHeight) - 6;
    if (rect.bottom <= topEdge || rect.top >= bottomEdge || rect.right <= leftEdge || rect.left >= rightEdge) {
      destroyBar();
      return;
    }
    bar.style.maxWidth = `${Math.max(1, rightEdge - leftEdge)}px`;
    const { width, height } = bar.getBoundingClientRect();
    const gap = 6;
    const above = rect.top - topEdge;
    const below = bottomEdge - rect.bottom;
    const header = panel?.querySelector(':scope > .header')?.getBoundingClientRect();
    const aboveHeader = Math.max(topEdge, header?.bottom ?? topEdge);
    const placeAbove = rect.top - gap - height >= aboveHeader ||
      (below < height + gap && above >= below);
    const top = placeAbove ? rect.top - height - gap : rect.bottom + gap;
    const left = (Math.max(leftEdge, rect.left) + Math.min(rightEdge, rect.right) - width) / 2;
    bar.dataset.placement = placeAbove ? 'above' : 'below';
    bar.style.top = `${Math.max(topEdge, Math.min(bottomEdge - height, top))}px`;
    bar.style.left = `${Math.max(leftEdge, Math.min(rightEdge - width, left))}px`;
  };

  const showBarFor = (mathEl: HTMLElement): void => {
    const tex = mathEl.dataset.piTex?.trim();
    if (!tex) return;
    clearHideTimer();
    if (activeMath === mathEl && bar?.isConnected) {
      positionBar();
      return;
    }
    activeMath?.removeAttribute('data-pi-formula-hover');
    resetFeedback();
    copyRevision += 1;
    activeMath = mathEl;
    activeMath.setAttribute('data-pi-formula-hover', 'true');

    if (!bar || !bar.isConnected) {
      bar = document.createElement('div');
      bar.className = 'pi-formula-copy-bar';
      bar.setAttribute('role', 'toolbar');
      bar.setAttribute('aria-label', t('公式复制'));

      const copyLatex = document.createElement('button');
      copyLatex.type = 'button';
      copyLatex.className = 'pi-formula-copy-btn';
      copyLatex.dataset.formulaCopy = 'latex';
      copyLatex.textContent = t('复制 LaTeX');

      const copyMathMl = document.createElement('button');
      copyMathMl.type = 'button';
      copyMathMl.className = 'pi-formula-copy-btn';
      copyMathMl.dataset.formulaCopy = 'mathml';
      copyMathMl.textContent = t('复制 MathML');

      const handleCopy = (kind: 'latex' | 'mathml', button: HTMLButtonElement, event: MouseEvent): void => {
        event.preventDefault();
        event.stopPropagation();
        const source = activeMath;
        if (!source?.isConnected) return;
        const payload = kind === 'latex'
          ? source.dataset.piTex?.trim()
          : extractFormulaMathMl(source);
        if (!payload || !navigator.clipboard?.writeText) return;
        const revision = ++copyRevision;
        void navigator.clipboard.writeText(payload).then(() => {
          if (!button.isConnected || source !== activeMath || revision !== copyRevision) return;
          resetFeedback();
          // Keep both targets in place while the confirmation is visible.
          button.style.width = `${button.getBoundingClientRect().width}px`;
          button.textContent = t('已复制');
          button.dataset.copied = 'true';
          feedbackTimer = window.setTimeout(resetFeedback, 1400);
        }).catch(() => undefined);
      };

      copyLatex.addEventListener('click', (event) => handleCopy('latex', copyLatex, event));
      copyMathMl.addEventListener('click', (event) => handleCopy('mathml', copyMathMl, event));
      bar.addEventListener('pointerenter', clearHideTimer);
      bar.addEventListener('pointerleave', scheduleHide);
      bar.append(copyLatex, copyMathMl);

      const mountTarget = root instanceof Document ? root.body : root;
      mountTarget?.append(bar);
      visibleEvents?.abort();
      visibleEvents = new AbortController();
      const options = { capture: true, passive: true, signal: visibleEvents.signal };
      window.addEventListener('scroll', destroyBar, options);
      // Shadow-tree scroll events do not reach the owning window.
      if (isShadow) root.addEventListener('scroll', destroyBar, options);
      window.addEventListener('resize', destroyBar, options);
    }

    const mathMlBtn = bar.querySelector<HTMLButtonElement>('[data-formula-copy="mathml"]');
    if (mathMlBtn) {
      mathMlBtn.hidden = !extractFormulaMathMl(mathEl);
    }
    positionBar();
  };

  root.addEventListener('pointerover', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    if (target.closest('.pi-formula-copy-bar')) {
      clearHideTimer();
      return;
    }
    const mathEl = target.closest<HTMLElement>('.pi-math[data-pi-tex]');
    if (mathEl) showBarFor(mathEl);
  });

  root.addEventListener('pointerout', (event) => {
    if (!activeMath) return;
    const pointerEvent = event as PointerEvent;
    const related = pointerEvent.relatedTarget instanceof Element ? pointerEvent.relatedTarget : null;
    if (related && (related.closest('.pi-formula-copy-bar') || related.closest('.pi-math[data-pi-tex]') === activeMath)) {
      return;
    }
    scheduleHide();
  });

  root.addEventListener('focusin', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    if (target.closest('.pi-formula-copy-bar')) {
      clearHideTimer();
      return;
    }
    const mathEl = target.closest<HTMLElement>('.pi-math[data-pi-tex]');
    if (mathEl) showBarFor(mathEl);
  });

  root.addEventListener('focusout', (event) => {
    if (!activeMath) return;
    const focusEvent = event as FocusEvent;
    const related = focusEvent.relatedTarget instanceof Element ? focusEvent.relatedTarget : null;
    if (related && (related.closest('.pi-formula-copy-bar') || related.closest('.pi-math[data-pi-tex]') === activeMath)) {
      return;
    }
    scheduleHide();
  });
}

interface MathRenderJob {
  element: HTMLElement;
  tex: string;
  displayMode: boolean;
  equationTag?: string;
}

export interface TranslationContentTarget {
  container: HTMLElement;
  text: string;
  renderLatex: boolean;
  /** Registry entries already carry layout; do not infer it from isolated text. */
  formulaDisplayMode?: boolean;
  /** Verified local source label, independent of model-generated TeX. */
  equationNumber?: string;
}

export interface TranslationRenderPerformance {
  /** Time spent synchronously building the text and math placeholder DOM. */
  textRenderMs: number;
  /** Time from the completed placeholder DOM until every MathML batch settles. */
  mathRenderMs: number;
  mathBatchCount: number;
  mathRenderFailed: boolean;
}

export type TranslationRenderPerformanceCallback = (
  performance: TranslationRenderPerformance,
) => void;

const RENDER_BATCH_SIZE = 64;

function appendStyledText(parent: HTMLElement, text: string, strong: boolean): void {
  if (!text) return;
  if (strong) {
    const strong = document.createElement('strong');
    strong.className = 'pi-rich-strong';
    strong.textContent = text;
    parent.append(strong);
    return;
  }
  parent.append(document.createTextNode(text));
}

function applyRenderedMath(job: MathRenderJob, html: string | null | undefined): void {
  if (!html || !job.element.isConnected) return;
  if (!job.equationTag) {
    job.element.innerHTML = html;
  } else {
    const scroll = document.createElement('span');
    scroll.className = 'pi-math-scroll';
    scroll.innerHTML = html;
    const tag = document.createElement('span');
    tag.className = 'pi-equation-tag';
    tag.textContent = `(${job.equationTag})`;
    job.element.classList.add('pi-math-numbered');
    job.element.replaceChildren(scroll, tag);
  }
  if (job.element.dataset) {
    job.element.dataset.piTex = job.tex;
    job.element.dataset.piDisplay = String(job.displayMode);
  }
  if (typeof job.element.getRootNode === 'function') {
    ensureFormulaCopyController(job.element.getRootNode());
  }
}

function requestMathBatch(jobs: MathRenderJob[]): Promise<boolean> {
  try {
    return browser.runtime.sendMessage({
      type: 'RENDER_LATEX_MATHML_BATCH',
      payload: {
        items: jobs.map(({ tex, displayMode }) => ({ tex, displayMode })),
      },
    } satisfies RuntimeMessage).then((response: LatexMathMlBatchResponse) => {
      if (!response.ok) return false;
      let renderedEveryFormula = response.data.html.length === jobs.length;
      jobs.forEach((job, index) => {
        const html = response.data.html[index];
        if (!html) renderedEveryFormula = false;
        applyRenderedMath(job, html);
      });
      return renderedEveryFormula;
    }).catch(() => false);
  } catch {
    return Promise.resolve(false);
  }
}

function notifyPerformance(
  callback: TranslationRenderPerformanceCallback | undefined,
  metrics: TranslationRenderPerformance,
): void {
  try {
    callback?.(metrics);
  } catch {
    // Performance diagnostics must never interfere with result rendering.
  }
}

/**
 * Shared result renderer for page overlays and the Edge native PDF side panel.
 * Copy/export continues to use the untouched translation string.
 */
export function renderTranslationContent(
  container: HTMLElement,
  text: string,
  renderLatex: boolean,
  onPerformance?: TranslationRenderPerformanceCallback,
): Promise<TranslationRenderPerformance> {
  return renderTranslationContents([{ container, text, renderLatex }], onPerformance);
}

/**
 * Renders several result containers while sharing one MathML request queue.
 * This keeps sentence-aligned results from sending one extension message per
 * sentence when many rows contain formulae.
 */
export function renderTranslationContents(
  targets: TranslationContentTarget[],
  onPerformance?: TranslationRenderPerformanceCallback,
): Promise<TranslationRenderPerformance> {
  const renderStartedAt = performance.now();
  const jobs: MathRenderJob[] = [];
  for (const target of targets) {
    target.container.replaceChildren();
    for (const markup of splitLightMarkupWithRanges(target.text)) {
      const isStrong = markup.kind === 'strong';
      for (const segment of splitLatexDisplaySegments(markup.text, {
        sourceText: target.text,
        sourceOffset: markup.sourceStart,
      })) {
        if (segment.kind === 'text') {
          appendStyledText(target.container, segment.text, isStrong);
          continue;
        }
        if (!target.renderLatex) {
          appendStyledText(target.container, segment.raw + (target.equationNumber ? ` (${target.equationNumber})` : ''), isStrong);
          continue;
        }
        const displayMode = target.formulaDisplayMode ?? segment.displayMode;
        const math = document.createElement(displayMode ? 'div' : 'span');
        math.className = `pi-math ${displayMode ? 'pi-math-display' : 'pi-math-inline'}`;
        if (isStrong) math.classList.add('pi-rich-strong');
        math.textContent = segment.raw + (target.equationNumber ? ` (${target.equationNumber})` : '');
        target.container.append(math);
        const parts = latexRenderParts(segment.tex, displayMode);
        jobs.push({
          element: math,
          tex: parts.tex,
          displayMode,
          ...((target.equationNumber ?? parts.equationTag) ? { equationTag: target.equationNumber ?? parts.equationTag } : {}),
        });
      }
    }
  }
  const textRenderedAt = performance.now();
  const textRenderMs = Math.max(0, textRenderedAt - renderStartedAt);
  if (!jobs.length) {
    const metrics: TranslationRenderPerformance = {
      textRenderMs,
      mathRenderMs: 0,
      mathBatchCount: 0,
      mathRenderFailed: false,
    };
    notifyPerformance(onPerformance, metrics);
    return Promise.resolve(metrics);
  }

  const batches: Array<Promise<boolean>> = [];
  for (let offset = 0; offset < jobs.length; offset += RENDER_BATCH_SIZE) {
    batches.push(requestMathBatch(jobs.slice(offset, offset + RENDER_BATCH_SIZE)));
  }
  return Promise.all(batches).then((outcomes) => {
    const metrics: TranslationRenderPerformance = {
      textRenderMs,
      mathRenderMs: Math.max(0, performance.now() - textRenderedAt),
      mathBatchCount: batches.length,
      mathRenderFailed: outcomes.some((outcome) => !outcome),
    };
    notifyPerformance(onPerformance, metrics);
    return metrics;
  });
}
