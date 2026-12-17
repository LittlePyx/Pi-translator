/**
 * A translation can be complete in memory and absent on screen. This observer
 * only owns the nodes created by this tab. It has no queue, session or API.
 */
interface Pair {
  element: HTMLElement;
  translation?: HTMLElement;
  translatedText?: string;
}

interface Entry<T> {
  block: T;
  source: HTMLElement;
  panel: HTMLElement;
  text: HTMLElement;
  controls: HTMLElement[];
  ancestors: HTMLElement[];
  repairs: number;
  since: number;
}

export type LayoutIssue = 'clipped' | 'narrow' | 'overlap' | 'hidden' | 'removed';

interface LayoutOptions<T> {
  canRestore(block: T): boolean;
  insert(block: T, panel: HTMLElement, inside: boolean): void;
  render(panel: HTMLElement, text: string): void;
  change(blocks: T[]): void;
}

const TEXT = '[data-pi-bilingual-text]';
const PANEL = '[data-pi-bilingual-translation]';
const OBSCURED = 'data-pi-bilingual-obscured';
const INACTIVE = 'data-pi-bilingual-inactive';
const SOURCE_HIDDEN = 'data-pi-bilingual-source-hidden';
const MAX_BATCH = 48;
const MAX_ANCESTORS = 6;

type Fix = [HTMLElement, string, string];

function alpha(color: string): number {
  if (!color || color === 'transparent') return 0;
  const channel = color.match(/^rgba\([^)]*,\s*([\d.]+)\s*\)$/iu) ??
    color.match(/\/\s*([\d.]+)(%)?\s*\)$/u);
  if (!channel) return 1;
  const value = parseFloat(channel[1] ?? '0');
  return channel[2] ? value / 100 : value;
}

type SurfaceCache = WeakMap<HTMLElement, string>;

function surfaceColor(source: HTMLElement, cache: SurfaceCache): string {
  const prior = cache.get(source);
  if (prior) return prior;
  const own = getComputedStyle(source).backgroundColor;
  const color = alpha(own) >= .82 ? own :
    source.parentElement ? surfaceColor(source.parentElement,cache) : '#fff';
  cache.set(source,color);
  return color;
}

/** Styles are sampled before any writes. Cache shared ancestors for this
 * frame only, so a page changing its palette cannot leave dark text on dark. */
function typographyChange(target: HTMLElement, source: HTMLElement, maximum: number, cache: SurfaceCache) {
  // Translation-only lists suppress their own text using size zero. Keep that
  // suppression in place throughout measurement.
  const visible = source.getAttribute(SOURCE_HIDDEN) === 'inline' ? source.parentElement ?? source : source;
  const style = getComputedStyle(visible);
  const size = parseFloat(style.fontSize);
  const values = {
    '--pi-bilingual-color': style.color,
    '--pi-bilingual-surface': surfaceColor(visible,cache),
    '--pi-bilingual-font': style.fontFamily,
    '--pi-bilingual-size': `${size > 0 ? Math.min(maximum,size) : maximum}px`,
  };
  const changed = Object.entries(values).filter(([key,value]) => target.style.getPropertyValue(key) !== value);
  if (changed.length) return () => {
    for (const [key,value] of changed) target.style.setProperty(key,value);
  };
}

export function applySourceTypography(target: HTMLElement, block: Pair, maximum: number): void {
  typographyChange(target,block.element,maximum,new WeakMap())?.();
}

// A new sibling is a new track/item in a grid or horizontal flexbox. Keep
// the result with its own item without wrapping or reparenting page nodes.
export function translationInsideSource(source: HTMLElement): boolean {
  if (source.tagName === 'LI') return true;
  let parent = source.parentElement;
  for (let i = 0; parent && i < MAX_ANCESTORS; i++, parent = parent.parentElement) {
    const css = getComputedStyle(parent);
    if (css.display === 'contents') continue;
    return css.display === 'grid' || css.display === 'inline-grid' ||
      (css.display === 'flex' || css.display === 'inline-flex') && css.flexDirection !== 'column';
  }
  return false;
}

function misplaced({source, panel}: Entry<unknown>, inside: boolean): boolean {
  return inside
    ? panel.parentElement !== source || panel !== source.lastElementChild
    : source.nextElementSibling !== panel;
}

function intersects(anchor: DOMRect, rect: DOMRect): boolean {
  return Math.min(anchor.right, rect.right) - Math.max(anchor.left, rect.left) > 4 &&
    Math.min(anchor.bottom, rect.bottom) - Math.max(anchor.top, rect.top) > 3;
}

const PROSE = 'p,h1,h2,h3,h4,li,dd,blockquote,figcaption,[role="paragraph"]';

function overlaps(source: HTMLElement, panel: HTMLElement, rect: DOMRect): boolean {
  if (panel.parentElement !== source && !source.hasAttribute(SOURCE_HIDDEN) &&
      intersects(source.getBoundingClientRect(), rect)) return true;
  // A fixed-height card can let its translation spill onto the next card.
  // Only follow the adjacent branch. Confirm against actual text lines, not
  // the empty padding of a stretched grid cell or a surrounding backdrop.
  let node: Element | null = panel;
  for (let depth = 0; node && depth < MAX_ANCESTORS; depth++, node = node.parentElement) {
    const sibling = node.nextElementSibling;
    if (!sibling) {
      const parent = node.parentElement;
      if (!parent || parent === document.body || rect.bottom <= parent.getBoundingClientRect().bottom + 2) break;
      continue;
    }
    if (!intersects(sibling.getBoundingClientRect(), rect)) break;
    const next = sibling.matches(PROSE) ? sibling : sibling.querySelector(PROSE);
    if (!next || next.hasAttribute(SOURCE_HIDDEN) || next.closest('form,[contenteditable],[hidden],[aria-hidden="true"]')) break;
    const range = document.createRange();
    range.selectNodeContents(next);
    const output = next.querySelector(':scope > ' + PANEL);
    if (output) range.setEndBefore(output);
    return Array.from(range.getClientRects()).some(line => intersects(line, rect));
  }
  return false;
}

function clipped(panel: HTMLElement, rect: DOMRect): LayoutIssue | undefined {
  // A viewport or an ordinary scrolling pane is not a clip. Do not touch the
  // page's overflow, dimensions or positioning, even in the fallback case.
  let owner = panel.parentElement;
  for (let depth = 0; owner && owner !== document.body && depth < MAX_ANCESTORS; depth++, owner = owner.parentElement) {
    const style = getComputedStyle(owner);
    if (style.display === 'contents') continue;
    const vertical = ['hidden','clip'].includes(style.overflowY);
    const horizontal = ['hidden','clip'].includes(style.overflowX);
    if (!vertical && !horizontal) continue;
    const box = owner.getBoundingClientRect();
    if (vertical && box.height > 0 && (rect.bottom > box.bottom + 2 || rect.top < box.top - 2)) return 'clipped';
    if (horizontal && box.width > 0 && (rect.right > box.right + 2 || rect.left < box.left - 2)) return 'narrow';
  }
  return undefined;
}

function layoutOf({source, panel, text}: Entry<unknown>): { fixes: Fix[]; issue?: LayoutIssue } {
  const fixes: Fix[] = [];
  for (const el of [panel, text]) {
    const css = getComputedStyle(el);
    const fix = (name: string, value: string) => fixes.push([el, name, value]);
    if (css.display === 'none') fix('display', 'block');
    if (css.visibility !== 'visible') fix('visibility', 'visible');
    if (css.contentVisibility === 'hidden') fix('content-visibility', 'visible');
    if (Number(css.opacity) === 0) fix('opacity', el === panel ? '.9' : '1');
    if (alpha(css.color) === 0) fix('color', el === panel ? 'var(--pi-bilingual-color)' : 'inherit');
    if (alpha(css.webkitTextFillColor) === 0) fix('-webkit-text-fill-color', 'currentColor');
    if (parseFloat(css.fontSize) === 0) fix('font-size', el === panel ? 'var(--pi-bilingual-size)' : 'inherit');
    if (parseFloat(css.lineHeight) === 0) fix('line-height', '1.65');
    if (css.position === 'fixed' || css.position === 'absolute' || css.position === 'sticky') {
      fix('position', el === panel ? 'relative' : 'static');
    }
    if (css.position === 'relative' && [css.top,css.left,css.bottom,css.right].some(v => parseFloat(v))) fix('inset','auto');
    if (css.transform !== 'none') fix('transform', 'none');
    if (css.translate && css.translate !== 'none') fix('translate', 'none');
    if (css.float !== 'none') fix('float', 'none');
    if (css.clipPath !== 'none' && !(el === panel && el.hasAttribute(OBSCURED))) fix('clip-path','none');
    if (parseFloat(css.maxHeight) === 0 || parseFloat(css.height) === 0 && el.scrollHeight > 0) {
      fix('max-height', 'none');
      fix('height','auto');
    }
    if (parseFloat(css.maxWidth) === 0 || parseFloat(css.width) === 0 && el.scrollWidth > 0) {
      fix('max-width', '100%');
      fix('width','auto');
    }
    if (css.whiteSpace === 'nowrap' || css.whiteSpace === 'pre') fix('white-space', 'pre-wrap');
    if (css.overflowWrap !== 'anywhere') fix('overflow-wrap', 'anywhere');
    const parentWidth = el.parentElement?.clientWidth ?? 0;
    if (parentWidth && el.offsetWidth > parentWidth + 2 && css.width !== 'auto') {
      fix('min-width', '0');
      fix('width', 'auto');
      fix('max-width', '100%');
      fix('box-sizing', 'border-box');
    }
    if (parseFloat(css.marginTop) < 0 || parseFloat(css.marginBottom) < 0) fix('margin-block', '.36em .92em');
    if (el.scrollHeight > el.clientHeight + 2 && ['hidden', 'clip'].includes(css.overflowY)) {
      fix('max-height', 'none');
      fix('height', 'auto');
      fix('overflow', 'visible');
    }
  }
  if (fixes.length) return { fixes };
  const rect = text.getBoundingClientRect();
  if (!rect.width || !rect.height) {
    if (panel.getClientRects().length && panel.parentElement?.getClientRects().length) return {fixes, issue:'hidden'};
    // An inactive tab, a collapsed accordion or a hidden ancestor stays hidden.
    return { fixes };
  }
  const clip = clipped(panel, rect);
  if (clip) return { fixes, issue:clip };
  if (overlaps(source, panel, rect)) return { fixes, issue:'overlap' };
  return { fixes };
}

export function createBilingualLayout<T extends Pair>(options: LayoutOptions<T>) {
  const entries = new Map<T, Entry<T>>();
  const nodes = new WeakMap<Node, Entry<T>>();
  const parents = new WeakMap<Node, Set<Entry<T>>>();
  const issues = new Map<T, LayoutIssue>();
  const updated = new Set<T>();
  const pending = new Set<Entry<T>>();
  let frame = 0;
  let root: HTMLElement | undefined;
  let changes: MutationObserver | undefined;
  let sizes: ResizeObserver | undefined;
  let scheme: MediaQueryList | undefined;

  function schedule(entry?: Entry<T>) {
    if (!entry || entries.get(entry.block) !== entry) return;
    pending.add(entry);
    if (!frame) frame = requestAnimationFrame(flush);
  }

  function scheduleAll() {
    for (const entry of entries.values()) schedule(entry);
  }

  function report(entry: Entry<T>, issue?: LayoutIssue) {
    const { block, panel } = entry;
    if (issues.get(block) === issue) return;
    if (issue) issues.set(block, issue);
    else issues.delete(block);
    panel.toggleAttribute(OBSCURED, !!issue);
    panel.inert = !!issue;
    updated.add(block);
  }

  function inspect(entry: Entry<T>): (() => void) | undefined {
    const {block, panel, source, text, controls} = entry;
    if (!source.isConnected || !root?.contains(source) || panel !== block.translation || block.element !== source) return;
    const globalHidden = panel.hasAttribute('data-pi-bilingual-global-hidden');
    const hidden = globalHidden || panel.hasAttribute('data-pi-bilingual-hidden');
    const sourceHidden = source.hasAttribute(SOURCE_HIDDEN);
    const inactive = source.hidden || !sourceHidden && (source.getAttribute('aria-hidden') === 'true' ||
      getComputedStyle(source).display === 'none' || getComputedStyle(source).visibility === 'hidden');
    if (inactive !== panel.hasAttribute(INACTIVE) || inactive && panel.style.display !== 'none') {
      return () => {
        panel.toggleAttribute(INACTIVE, inactive);
        if (inactive || globalHidden) panel.style.setProperty('display','none','important');
        else panel.style.removeProperty('display');
        report(entry);
        schedule(entry);
      };
    }
    if (inactive) return;
    const inside = translationInsideSource(source);
    const wrongPlace = misplaced(entry, inside);
    if (hidden && (!wrongPlace || !panel.isConnected)) {
      if (issues.has(block)) return () => report(entry);
      return;
    }
    const missing = text.parentElement !== panel || controls.some(el => el.parentElement !== panel);
    const empty = !text.textContent?.trim();
    const { fixes, issue } = wrongPlace || missing || empty ? {fixes:[],issue:undefined} : layoutOf(entry);
    if (!wrongPlace && !missing && !empty && !fixes.length) {
      if (issues.get(block) !== issue) return () => report(entry, issue);
      return;
    }
    // A framework may immediately delete a foreign node after each insertion.
    // Bound repairs per pair and leave an accessible local copy in the control.
    const now = performance.now();
    if (now - entry.since > 1500) { entry.repairs = 0; entry.since = now; }
    if (!options.canRestore(block) || panel.querySelector('input, textarea, [contenteditable], [role="textbox"]')) return;
    if (entry.repairs >= 3) return () => report(entry, wrongPlace ? 'removed' : 'hidden');
    return () => {
      entry.repairs++;
      if (wrongPlace) {
        const sibling = inside ? source.lastElementChild : source.nextElementSibling;
        if (sibling && !nodes.has(sibling) && sibling.matches(PANEL) && sibling.isEqualNode(panel)) sibling.remove();
        options.insert(block, panel, inside);
        updated.add(block);
      }
      if (missing) {
        // A virtual DOM can clone the visible content while losing listeners.
        // Reuse only our own controls and leave unrelated children untouched.
        for (const node of [text, ...controls]) {
          if (node.parentElement === panel) continue;
          const replacement = [...panel.children].find(el => el.isEqualNode(node));
          if (replacement) replacement.replaceWith(node);
          else if (node === text) panel.prepend(node);
          else panel.append(node);
        }
      }
      if (empty && block.translatedText) options.render(panel, block.translatedText);
      for (const [el, name, value] of fixes) el.style.setProperty(name, value, 'important');
      schedule(entry);
    };
  }

  function flush() {
    frame = 0;
    const jobs: Array<() => void> = [];
    const surfaces: SurfaceCache = new WeakMap();
    let count = 0;
    for (const entry of pending) {
      pending.delete(entry);
      if (entry.source.isConnected && entry.panel.isConnected && entry.block.element === entry.source) {
        const update = typographyChange(entry.panel, entry.source, 18, surfaces);
        if (update) jobs.push(update);
      }
      const write = inspect(entry);
      if (write) jobs.push(write);
      if (++count === MAX_BATCH) break;
    }
    // One layout read pass before any writes. Never re-scan an entire article
    // just because a website removed or restyled a single translation.
    for (const write of jobs) write();
    if (updated.size) {
      options.change([...updated]);
      updated.clear();
    }
    if (pending.size && !frame) frame = requestAnimationFrame(flush);
  }

  function checkPrevious(node: Element) {
    // The next card can move independently, e.g. after an accordion animation.
    // Only its preceding edge can be affected, not every paragraph in the root.
    let current: Element | null = node;
    for (let i = 0; current && current !== root && i < MAX_ANCESTORS; i++, current = current.parentElement) {
      let edge = current.previousElementSibling;
      if (!edge) continue;
      for (let j = 0; edge && j < MAX_ANCESTORS; j++, edge = edge.lastElementChild) {
        const entry = nodes.get(edge);
        if (entry) { schedule(entry); break; }
      }
      break;
    }
  }

  function changed(records: MutationRecord[]) {
    for (const change of records) {
      const target = change.target;
      if (target === document.documentElement || target === document.body && change.type === 'attributes' ||
          target === document.head || document.head?.contains(target)) {
        if (change.type === 'attributes' || target instanceof HTMLStyleElement ||
            [...change.addedNodes, ...change.removedNodes].some(n => n instanceof HTMLStyleElement)) scheduleAll();
        continue;
      }
      const owner = nodes.get(target);
      schedule(owner);
      if (change.type === 'attributes') {
        if (target instanceof Element && (owner?.source === target || parents.has(target))) checkPrevious(target);
        if (root && target.contains(root)) scheduleAll();
        else for (const entry of parents.get(target) ?? []) schedule(entry);
      } else if (change.type === 'childList') {
        schedule(change.previousSibling ? nodes.get(change.previousSibling) : undefined);
        for (const n of change.removedNodes) schedule(nodes.get(n));
        for (const n of change.addedNodes) schedule(nodes.get(n));
      } else if (change.type === 'characterData' && target.parentElement) {
        schedule(nodes.get(target.parentElement));
      }
    }
  }

  function stylesheetLoaded(event: Event) {
    if (event.target instanceof HTMLLinkElement && event.target.relList.contains('stylesheet')) scheduleAll();
  }

  function transitionFinished(event: TransitionEvent) {
    const node = event.target;
    if (!(node instanceof HTMLElement) || !['color','background-color','font-size','transform','translate','height','max-height','margin-top'].includes(event.propertyName)) return;
    if (root && node.contains(root)) scheduleAll();
    else {
      schedule(nodes.get(node));
      checkPrevious(node);
      for (const child of parents.get(node) ?? []) schedule(child);
    }
  }

  function start(container: HTMLElement) {
    if (root === container) return;
    root = container;
    if (!changes) {
      changes = new MutationObserver(changed);
      sizes = new ResizeObserver(records => {
        for (const item of records) schedule(nodes.get(item.target));
      });
      window.addEventListener('resize', scheduleAll);
      document.addEventListener('load', stylesheetLoaded, true);
      document.addEventListener('transitionend', transitionFinished, true);
      scheme = window.matchMedia('(prefers-color-scheme: dark)');
      scheme.addEventListener('change',scheduleAll);
    }
    changes.disconnect();
    const flags = { attributes:true, attributeFilter:['class', 'style', 'hidden', 'aria-hidden', 'open', 'data-theme', 'data-color-mode', 'data-bs-theme'] };
    // Theme switches often live on a wrapper above <main>. Observe those
    // elements' own attributes without subscribing to unrelated page trees.
    for (let ancestor = root.parentElement; ancestor; ancestor = ancestor.parentElement) {
      changes.observe(ancestor, flags);
    }
    if (document.head) changes.observe(document.head, { childList:true, subtree:true, characterData:true });
    changes.observe(root, { ...flags, childList:true, subtree:true, characterData:true });
  }

  function forget(block: T) {
    const entry = entries.get(block);
    if (!entry) return;
    pending.delete(entry);
    entries.delete(block);
    updated.delete(block);
    issues.delete(block);
    for (const owner of entry.ancestors) parents.get(owner)?.delete(entry);
    for (const node of [entry.panel, entry.source, entry.text]) nodes.delete(node);
    sizes?.unobserve(entry.panel);
    if (entry.panel.hasAttribute(OBSCURED)) {
      entry.panel.removeAttribute(OBSCURED);
      entry.panel.inert = false;
    }
  }

  function trackAncestors(entry: Entry<T>) {
    // Keep the same bounded path used by clipped(). The enclosing card can
    // collapse without changing the dimensions of the translated text at all.
    const owners: HTMLElement[] = [];
    let node = entry.source.parentElement;
    while (node && node !== root && owners.length < MAX_ANCESTORS) {
      owners.push(node);
      node = node.parentElement;
    }
    if (owners.length === entry.ancestors.length &&
        owners.every((owner, index) => entry.ancestors[index] === owner)) return;
    for (const owner of entry.ancestors) parents.get(owner)?.delete(entry);
    for (const owner of owners) {
      const group = parents.get(owner) ?? new Set<Entry<T>>();
      group.add(entry);
      parents.set(owner, group);
    }
    entry.ancestors = owners;
    schedule(entry);
  }

  function watch(block: T) {
    const panel = block.translation;
    const prev = entries.get(block);
    if (prev && prev.panel === panel && prev.source === block.element) {
      // Moving a pair into a new wrapper must not briefly drop its open
      // preview or hand control back to a different paragraph.
      trackAncestors(prev);
      if (misplaced(prev, translationInsideSource(prev.source)) || issues.has(block)) schedule(prev);
      return;
    }
    forget(block);
    const text = panel?.querySelector<HTMLElement>(TEXT);
    if (!panel || !text) return;
    const controls = [...panel.querySelectorAll<HTMLElement>(
      ':scope > [data-pi-bilingual-feedback], :scope > [data-pi-bilingual-actions]',
    )];
    const entry: Entry<T> = { block, source:block.element, panel, text, controls, ancestors:[], since:0, repairs:0 };
    entries.set(block, entry);
    trackAncestors(entry);
    for (const node of [entry.panel, entry.source, entry.text]) nodes.set(node, entry);
    sizes?.observe(panel);
    schedule(entry);
  }

  function stop() {
    changes?.disconnect();
    changes = undefined;
    sizes?.disconnect();
    sizes = undefined;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    root = undefined;
    window.removeEventListener('resize', scheduleAll);
    document.removeEventListener('load', stylesheetLoaded, true);
    document.removeEventListener('transitionend', transitionFinished, true);
    scheme?.removeEventListener('change',scheduleAll);
    scheme = undefined;
    for (const block of entries.keys()) forget(block);
  }

  return { start, stop, watch, forget, scheduleAll, issues,
    check(block: T) { schedule(entries.get(block)); },
  };
}
