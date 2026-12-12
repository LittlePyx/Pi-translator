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

  const clearHideTimer = (): void => {
    if (hideTimer !== undefined) {
      window.clearTimeout(hideTimer);
      hideTimer = undefined;
    }
  };

  const destroyBar = (): void => {
    clearHideTimer();
    if (feedbackTimer !== undefined) {
      window.clearTimeout(feedbackTimer);
      feedbackTimer = undefined;
    }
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
    const barRect = bar.getBoundingClientRect();
    const width = barRect.width || 164;
    const height = barRect.height || 28;
    const top = rect.top >= height + 10
      ? rect.top - height - 6
      : Math.min(window.innerHeight - height - 8, rect.bottom + 6);
    const preferredLeft = rect.right - width;
    const left = Math.max(8, Math.min(window.innerWidth - width - 8, preferredLeft));
    bar.style.top = `${Math.max(6, Math.round(top))}px`;
    bar.style.left = `${Math.round(left)}px`;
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
        if (!activeMath) return;
        const payload = kind === 'latex'
          ? activeMath.dataset.piTex?.trim()
          : extractFormulaMathMl(activeMath);
        if (!payload || !navigator.clipboard?.writeText) return;
        void navigator.clipboard.writeText(payload).then(() => {
          if (!button.isConnected) return;
          const originalLabel = kind === 'latex' ? t('复制 LaTeX') : t('复制 MathML');
          button.textContent = t('已复制');
          button.dataset.copied = 'true';
          if (feedbackTimer !== undefined) window.clearTimeout(feedbackTimer);
          feedbackTimer = window.setTimeout(() => {
            feedbackTimer = undefined;
            if (button.isConnected) {
              button.textContent = originalLabel;
              delete button.dataset.copied;
            }
          }, 1400);
        }).catch(() => undefined);
      };

      copyLatex.addEventListener('click', (event) => handleCopy('latex', copyLatex, event));
      copyMathMl.addEventListener('click', (event) => handleCopy('mathml', copyMathMl, event));
      bar.addEventListener('pointerenter', clearHideTimer);
      bar.addEventListener('pointerleave', scheduleHide);
      bar.append(copyLatex, copyMathMl);

      const mountTarget = root instanceof Document ? root.body : root;
      mountTarget?.append(bar);
    } else {
      const latexBtn = bar.querySelector<HTMLButtonElement>('[data-formula-copy="latex"]');
      const mathMlBtn = bar.querySelector<HTMLButtonElement>('[data-formula-copy="mathml"]');
      if (latexBtn) {
        latexBtn.textContent = t('复制 LaTeX');
        delete latexBtn.dataset.copied;
      }
      if (mathMlBtn) {
        mathMlBtn.textContent = t('复制 MathML');
        delete mathMlBtn.dataset.copied;
      }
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

  window.addEventListener('scroll', () => {
    if (bar) destroyBar();
  }, { capture: true, passive: true });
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
