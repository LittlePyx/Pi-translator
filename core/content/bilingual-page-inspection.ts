import { t, uiHtml } from '../i18n/ui-language';
import { renderTranslationContent } from '../../ui/translation-content';

export interface ParagraphReport {
  message: string;
  source?: string;
  translation?: string;
  action?: { label: string; run(): void };
}

/** A temporary panel next to the existing article controls. A selection is
 * remembered only as an element, never copied into a log or a new request. */
export function createParagraphInspection(shadow: ShadowRoot, options: {
  beforeOpen(): void;
  inspect(target: HTMLElement): ParagraphReport;
  problems(): HTMLElement[];
  place(): void;
}) {
  const bar = shadow.querySelector<HTMLElement>('.bar')!;
  const more = shadow.querySelector<HTMLDetailsElement>('details.more')!;
  const summary = more.querySelector('summary')!;
  const check = shadow.querySelector<HTMLButtonElement>('[data-action="inspect"]')!;
  const view = shadow.querySelector<HTMLButtonElement>('[data-action="view-obscured"]')!;
  const compact = shadow.querySelector<HTMLButtonElement>('[data-action="compact"]')!;
  const panel = document.createElement('section');
  panel.className = 'paragraph-check';
  panel.hidden = true;
  panel.tabIndex = -1;
  panel.setAttribute('aria-label',t('检查段落'));
  panel.innerHTML = uiHtml`
    <div class="check-heading">
      <strong role="status" aria-live="polite"></strong>
      <div class="check-pages">
        <button type="button" aria-label="上一处"><svg width="16" height="16" viewBox="0 0 16 16"><path d="M10 3 5 8l5 5"/></svg></button>
        <span></span>
        <button type="button" aria-label="下一处"><svg width="16" height="16" viewBox="0 0 16 16"><path d="m6 3 5 5-5 5"/></svg></button>
      </div>
      <button type="button" class="check-close" aria-label="关闭"><svg width="16" height="16" viewBox="0 0 16 16"><path d="m3 3 10 10M13 3 3 13"/></svg></button>
    </div>
    <p class="check-source"></p>
    <div class="check-translation" tabindex="0"></div>
    <button class="check-action" type="button"></button>`;
  bar.append(panel);
  const heading = panel.querySelector('strong')!;
  const source = panel.querySelector('p')!;
  const translation = panel.querySelector<HTMLElement>('.check-translation')!;
  const action = panel.querySelector<HTMLButtonElement>('.check-action')!;
  const pages = panel.querySelector<HTMLElement>('.check-pages')!;
  const position = pages.querySelector('span')!;
  const size = new ResizeObserver(() => { if (!panel.hidden) options.place(); });
  size.observe(panel);
  let selected: HTMLElement | undefined;
  let target: HTMLElement | undefined;
  let browsing = false;
  let rendered: ParagraphReport | undefined;

  function remember() {
    const range = document.getSelection();
    if (!range || range.isCollapsed || !range.rangeCount) return;
    const node = range.getRangeAt(0).commonAncestorContainer;
    const el = node instanceof HTMLElement ? node : node.parentElement;
    if (el?.getRootNode() === document) selected = el;
  }
  function close(restoreFocus = false) {
    selected = undefined;
    if (panel.hidden) return;
    panel.hidden = true;
    document.removeEventListener('click', click, true);
    document.removeEventListener('keydown', escape, true);
    heading.textContent = source.textContent = translation.textContent = '';
    action.onclick = null;
    target = undefined;
    rendered = undefined;
    if (restoreFocus) {
      const origin = browsing && !view.hidden ? view : bar.dataset.collapsed === 'true' ? compact : summary;
      origin.focus({preventScroll:true});
    }
    browsing = false;
  }

  function show(el: HTMLElement | undefined, focus = true) {
    const list = browsing ? options.problems() : [];
    const item = el && el.isConnected ? el : list[0];
    if (browsing && !item) { close(); return; }
    const report: ParagraphReport = item ? options.inspect(item) : {message:t('点选要检查的原文')};
    const index = item ? list.indexOf(item) : -1;
    pages.hidden = index < 0 || list.length <= 1;
    position.textContent = pages.hidden ? '' : `${index + 1} / ${list.length}`;
    // A rescan may replace the action's source object without changing any
    // visible labels. Rebind its guard without disturbing focus or scroll.
    action.onclick = () => {
      close();
      report.action?.run();
    };
    if (item === target && rendered?.message === report.message && !focus &&
        rendered.source === report.source && rendered.translation === report.translation &&
        rendered.action?.label === report.action?.label) return;
    target = item;
    rendered = report;
    heading.textContent = report.message;
    source.hidden = !report.source;
    source.textContent = report.source ?? '';
    translation.hidden = !report.translation;
    translation.replaceChildren();
    if (report.translation) void renderTranslationContent(translation,report.translation,true);
    action.hidden = !report.action;
    action.textContent = report.action?.label ?? '';
    panel.hidden = false;
    panel.scrollTop = translation.scrollTop = 0;
    options.place();
    if (focus) panel.focus({preventScroll:true});
    document.addEventListener('click', click, true);
    document.addEventListener('keydown', escape, true);
  }

  function escape(e: KeyboardEvent) {
    if (e.key !== 'Escape' || e.isComposing ||
        e.target instanceof Element && e.target.id === 'tex-selection-translator-root') return;
    e.preventDefault();
    e.stopPropagation();
    close(true);
  }
  function click(e: MouseEvent) {
    if (e.composedPath().includes(panel)) return;
    const element = e.target;
    if (element instanceof Element && element.id === 'tex-selection-translator-root') return;
    if (target || !(element instanceof HTMLElement) || element === shadow.host ||
      element.isContentEditable || element.closest('a,button,input,textarea,select,label,summary,[role="button"],[role="textbox"],[role="link"],[contenteditable],dialog')) {
      close();
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    show(element);
  }
  function step(delta: number) {
    options.beforeOpen();
    if (panel.hidden) return;
    const list = options.problems();
    if (!list.length) { close(true); return; }
    const at = target ? list.indexOf(target) : 0;
    show(list[(at + delta + list.length) % list.length], false);
  }
  // Capture before the menu takes focus. A later click in the document
  // invalidates this reference, including when a selection has collapsed.
  bar.addEventListener('pointerdown', remember, true);
  bar.addEventListener('focusin', remember, true);
  document.addEventListener('pointerdown', outside, true);
  function outside(e: PointerEvent) {
    if (e.target !== shadow.host) selected = undefined;
  }
  panel.querySelector('.check-close')!.addEventListener('click', () => close(true));
  pages.querySelector('button:first-child')!.addEventListener('click', () => step(-1));
  pages.querySelector('button:last-child')!.addEventListener('click', () => step(1));
  function inspectSelection(anchor?: HTMLElement, firstChange?: HTMLElement) {
    options.beforeOpen();
    if (!bar.isConnected) return;
    if (!anchor) remember();
    more.open = false;
    browsing = !anchor && !selected && !!firstChange;
    show(anchor ?? selected ?? firstChange);
    selected = undefined;
  }
  check.addEventListener('click', () => inspectSelection());
  view.addEventListener('click', () => {
    options.beforeOpen();
    if (!bar.isConnected) return;
    more.open = false;
    browsing = true;
    const list = options.problems();
    const nearby = list.find(el => {
      const box = el.getBoundingClientRect();
      return box.bottom > 0 && box.top < innerHeight;
    });
    show(nearby ?? list[0]);
  });

  return {
    close,
    inspectSelection,
    target: () => panel.hidden ? undefined : target,
    follow(source: HTMLElement | undefined) {
      if (panel.hidden || !target) return;
      if (!source) close();
      else show(source,false);
    },
    open(el: HTMLElement) {
      browsing = true;
      show(el);
    },
    refresh() {
      if (panel.hidden || !target) return;
      if (!target.isConnected || browsing && !options.problems().includes(target)) close();
      else show(target,false);
    },
    destroy() {
      close();
      size.disconnect();
      document.removeEventListener('pointerdown',outside,true);
      panel.remove();
    },
  };
}
