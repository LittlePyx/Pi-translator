import productTheme from './product-theme.css?inline';
import { bindTheme } from './theme';
import { t } from '../core/i18n/ui-language';

export type CommandPaletteIcon =
  | 'translate'
  | 'region'
  | 'chat'
  | 'search'
  | 'outline'
  | 'export'
  | 'view'
  | 'sync'
  | 'terms'
  | 'file'
  | 'palette'
  | 'theme'
  | 'language'
  | 'style'
  | 'sidebar'
  | 'settings'
  | 'sparkle';

export interface CommandPaletteItem {
  id: string;
  label: string;
  group: string;
  icon?: CommandPaletteIcon | undefined;
  /** Optional two-tone swatch colors [surface, primary] for palette commands. */
  swatch?: readonly [string, string] | undefined;
  hint?: string | undefined;
  keywords?: string[] | undefined;
  badge?: string | undefined;
  run: () => void | Promise<void>;
}

export interface CommandPaletteOptions {
  followPageTheme?: boolean;
  contextLabel?: string;
  placeholder?: string;
  getItems: () => CommandPaletteItem[];
  onQuickTranslate?: (query: string) => void | Promise<void>;
}

export interface CommandPaletteController {
  open(): void;
  close(): void;
  toggle(): void;
  isOpen(): boolean;
  dispose(): void;
}

const ICON_PATHS: Record<CommandPaletteIcon, string> = {
  translate: '<path d="M5 8h8M9 5v3m-1.5 0c0 3-1.5 6-4 8m3-4.5c1.5 1.8 3.2 3.1 5 4M13 19l3.5-9L20 19m-5.6-3h4.2"/>',
  region: '<path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4"/><rect x="8.5" y="8.5" width="7" height="7" rx="1"/>',
  chat: '<path d="M6 4h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-8l-5 3v-3a3 3 0 0 1-2-3V7a3 3 0 0 1 3-3ZM8 9h8M8 13h5"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  outline: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M12.5 9h5M12.5 13h5"/>',
  export: '<path d="M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
  view: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/>',
  sync: '<path d="M7 7h10l-2.5-2.5M17 17H7l2.5 2.5"/>',
  terms: '<path d="M4 6h16M4 12h10M4 18h7m6-4 2 2 4-4"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Zm0 0v5h5"/>',
  palette: '<circle cx="12" cy="12" r="8"/><circle cx="9.5" cy="10" r="1" fill="currentColor"/><circle cx="14.5" cy="10" r="1" fill="currentColor"/><circle cx="12" cy="14.5" r="1" fill="currentColor"/>',
  theme: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M3 12h2M19 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  language: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5a13 13 0 0 1 0 17M12 3.5a13 13 0 0 0 0 17"/>',
  style: '<path d="M4 6h16M4 12h12M4 18h16"/>',
  sidebar: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.2a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.2a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.2a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.2a1.6 1.6 0 0 0-1.4 1Z"/>',
  sparkle: '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8Z"/>',
};

export function filterCommandPaletteItems(
  items: ReadonlyArray<CommandPaletteItem>,
  query: string,
): CommandPaletteItem[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [...items];
  const tokens = normalized.split(/\s+/u).filter(Boolean);
  const scored: Array<{ item: CommandPaletteItem; score: number; index: number }> = [];
  items.forEach((item, index) => {
    const labelLower = item.label.toLowerCase();
    const groupLower = item.group.toLowerCase();
    const hintLower = (item.hint ?? '').toLowerCase();
    const keywordLower = (item.keywords ?? []).join(' ').toLowerCase();
    const haystack = `${labelLower} ${groupLower} ${hintLower} ${keywordLower}`;
    if (!tokens.every((token) => haystack.includes(token))) return;
    let score = 0;
    if (labelLower.startsWith(normalized)) score += 100;
    else if (labelLower.includes(normalized)) score += 60;
    else if (keywordLower.includes(normalized)) score += 40;
    else score += 20;
    scored.push({ item, score, index });
  });
  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  return scored.map((entry) => entry.item);
}

const COMMAND_PALETTE_CSS = `
:host {
  all: initial;
  position: fixed;
  inset: 0;
  z-index: 2147483647;
  font-family: var(--pi-font);
  color: var(--pi-text);
  pointer-events: auto;
}
* { box-sizing: border-box; }
.backdrop {
  position: fixed;
  inset: 0;
  display: grid;
  place-items: start center;
  padding: min(12vh, 96px) 16px 24px;
  background: color-mix(in srgb, #000000 32%, transparent);
  backdrop-filter: blur(5px);
}
.panel {
  width: min(544px, calc(100vw - 32px));
  max-height: min(472px, calc(100vh - 96px));
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--pi-line);
  border-radius: 14px;
  background: var(--pi-surface);
  color: var(--pi-text);
  box-shadow: var(--pi-shadow);
}
.search-row {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 14px 16px;
  border-bottom: 1px solid var(--pi-line);
}
.search-icon {
  flex: 0 0 auto;
  width: 16px;
  height: 16px;
  color: var(--pi-muted);
}
.search-input {
  flex: 1;
  min-width: 0;
  border: 0;
  background: transparent;
  color: var(--pi-text);
  font: inherit;
  font-size: 14.5px;
  line-height: 1.4;
  outline: none;
}
.search-input::placeholder {
  color: var(--pi-muted);
}
.esc-chip {
  flex: 0 0 auto;
  padding: 2px 6px;
  border: 1px solid var(--pi-line);
  border-radius: 5px;
  background: var(--pi-subtle);
  color: var(--pi-muted);
  font-size: 10.5px;
  font-weight: 500;
  line-height: 1.3;
}
.list {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 6px 8px 8px;
  overscroll-behavior: contain;
}
.list::-webkit-scrollbar {
  width: 5px;
}
.list::-webkit-scrollbar-track {
  background: transparent;
}
.list::-webkit-scrollbar-thumb {
  border-radius: 999px;
  background: color-mix(in srgb, var(--pi-muted) 26%, transparent);
}
.list::-webkit-scrollbar-thumb:hover {
  background: color-mix(in srgb, var(--pi-muted) 45%, transparent);
}
.list::-webkit-scrollbar-button {
  display: none;
  width: 0;
  height: 0;
}
.group-label {
  padding: 10px 10px 4px;
  color: var(--pi-muted);
  font-size: 11px;
  font-weight: 550;
  letter-spacing: .02em;
}
.group-label:first-child {
  padding-top: 4px;
}
.item {
  position: relative;
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 38px;
  padding: 8px 11px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--pi-text);
  font: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
  outline: none;
  transition: background-color 90ms ease, color 90ms ease;
}
.item:hover,
.item[aria-selected="true"] {
  background: var(--pi-subtle);
}
.item[aria-selected="true"]::before {
  content: "";
  position: absolute;
  left: 3px;
  top: 8px;
  bottom: 8px;
  width: 2.5px;
  border-radius: 999px;
  background: var(--pi-primary);
}
.item-icon {
  flex: 0 0 auto;
  width: 15px;
  height: 15px;
  color: var(--pi-muted);
  transition: color 90ms ease;
}
.item[aria-selected="true"] .item-icon {
  color: var(--pi-primary);
}
.item-swatch {
  flex: 0 0 14px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 1.25px solid var(--pi-line);
}
.item-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}
.item-label {
  color: var(--pi-text);
  font-weight: 460;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.item[aria-selected="true"] .item-label {
  font-weight: 520;
}
.item-hint {
  color: var(--pi-muted);
  font-size: 11.5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.item-badge {
  flex: 0 0 auto;
  padding: 2px 7px;
  border: 1px solid var(--pi-line);
  border-radius: 999px;
  background: var(--pi-surface);
  color: var(--pi-muted);
  font-size: 11px;
  line-height: 1.3;
  white-space: nowrap;
}
.empty {
  padding: 26px 12px;
  text-align: center;
  color: var(--pi-muted);
  font-size: 12.5px;
}
.footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 14px;
  border-top: 1px solid var(--pi-line);
  background: color-mix(in srgb, var(--pi-subtle) 65%, var(--pi-surface));
  color: var(--pi-muted);
  font-size: 11.5px;
}
.footer-keys {
  display: inline-flex;
  align-items: center;
  gap: 12px;
}
.footer-key-group {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.footer kbd {
  display: inline-grid;
  place-items: center;
  min-width: 18px;
  padding: 1px 5px;
  border: 1px solid var(--pi-line);
  border-radius: 4px;
  background: var(--pi-surface);
  color: var(--pi-text);
  font-family: inherit;
  font-size: 10.5px;
  line-height: 1.35;
}
@media (prefers-reduced-motion: no-preference) {
  @keyframes pi-cmd-backdrop { from { opacity: 0; } to { opacity: 1; } }
  @keyframes pi-cmd-panel {
    from { opacity: 0; transform: translateY(-8px) scale(.984); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }
  .backdrop { animation: pi-cmd-backdrop 120ms ease; }
  .panel { animation: pi-cmd-panel 150ms cubic-bezier(.22, 1, .36, 1); }
}
`;

const HOST_ID = 'pi-command-palette-root';

function buildIconElement(icon: CommandPaletteIcon): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.75');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('item-icon');
  svg.innerHTML = ICON_PATHS[icon];
  return svg;
}

export function createCommandPalette(
  options: CommandPaletteOptions,
): CommandPaletteController {
  let host: HTMLElement | undefined;
  let disposeTheme: (() => void) | undefined;
  let activeIndex = 0;
  let renderedItems: CommandPaletteItem[] = [];
  let previousFocus: HTMLElement | undefined;
  let disposed = false;

  const isOpen = (): boolean => Boolean(host?.isConnected);

  const close = (): void => {
    disposeTheme?.();
    disposeTheme = undefined;
    host?.remove();
    host = undefined;
    renderedItems = [];
    activeIndex = 0;
    if (previousFocus?.isConnected) {
      previousFocus.focus({ preventScroll: true });
    }
    previousFocus = undefined;
  };

  const executeItem = (item: CommandPaletteItem | undefined): void => {
    if (!item) return;
    close();
    void Promise.resolve(item.run()).catch(() => undefined);
  };

  const renderList = (
    listEl: HTMLElement,
    footerMetaEl: HTMLElement,
    query: string,
    allItems: CommandPaletteItem[],
  ): void => {
    const filtered = filterCommandPaletteItems(allItems, query);
    const trimmedQuery = query.trim();
    const combined: CommandPaletteItem[] = [...filtered];
    if (trimmedQuery && options.onQuickTranslate) {
      combined.push({
        id: '__quick_translate__',
        label: `${t('快速翻译')}「${trimmedQuery.slice(0, 48)}${trimmedQuery.length > 48 ? '…' : ''}」`,
        group: t('即时翻译'),
        icon: 'sparkle',
        hint: t('直接翻译输入的内容'),
        badge: 'Enter',
        run: () => options.onQuickTranslate?.(trimmedQuery),
      });
    }
    renderedItems = combined;
    if (activeIndex >= renderedItems.length) activeIndex = 0;
    if (activeIndex < 0) activeIndex = Math.max(0, renderedItems.length - 1);

    const prefix = options.contextLabel ?? 'Pi Translator';
    footerMetaEl.textContent = `${prefix} · ${renderedItems.length} ${t('项')}`;

    listEl.replaceChildren();
    if (!renderedItems.length) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = t('未找到匹配命令');
      listEl.append(empty);
      return;
    }

    let lastGroup = '';
    renderedItems.forEach((item, index) => {
      if (item.group !== lastGroup) {
        lastGroup = item.group;
        const header = document.createElement('div');
        header.className = 'group-label';
        header.textContent = item.group;
        listEl.append(header);
      }
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'item';
      button.setAttribute('role', 'option');
      button.setAttribute('aria-selected', String(index === activeIndex));
      button.dataset.index = String(index);

      if (item.swatch) {
        const dot = document.createElement('span');
        dot.className = 'item-swatch';
        dot.style.background = `linear-gradient(135deg, ${item.swatch[0]} 52%, ${item.swatch[1]} 52%)`;
        dot.setAttribute('aria-hidden', 'true');
        button.append(dot);
      } else if (item.icon) {
        button.append(buildIconElement(item.icon));
      }

      const main = document.createElement('span');
      main.className = 'item-main';
      const label = document.createElement('span');
      label.className = 'item-label';
      label.textContent = item.label;
      main.append(label);
      if (item.hint) {
        const hint = document.createElement('span');
        hint.className = 'item-hint';
        hint.textContent = item.hint;
        main.append(hint);
      }
      button.append(main);
      if (item.badge) {
        const badge = document.createElement('span');
        badge.className = 'item-badge';
        badge.textContent = item.badge;
        button.append(badge);
      }
      button.addEventListener('pointerenter', () => {
        if (activeIndex === index) return;
        activeIndex = index;
        updateSelection(listEl);
      });
      button.addEventListener('click', () => executeItem(item));
      listEl.append(button);
    });
  };

  const updateSelection = (listEl: HTMLElement): void => {
    const buttons = listEl.querySelectorAll<HTMLButtonElement>('.item');
    buttons.forEach((button, index) => {
      const selected = index === activeIndex;
      button.setAttribute('aria-selected', String(selected));
      if (selected) button.scrollIntoView({ block: 'nearest' });
    });
  };

  const open = (): void => {
    if (disposed || isOpen()) return;
    // Never open invisibly behind a native modal <dialog> sitting in the browser Top Layer.
    if (document.querySelector('dialog[open]')) return;
    previousFocus = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : undefined;
    document.getElementById(HOST_ID)?.remove();

    host = document.createElement('div');
    host.id = HOST_ID;
    const shadow = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = `${productTheme}\n${COMMAND_PALETTE_CSS}`;

    const backdrop = document.createElement('div');
    backdrop.className = 'backdrop';
    backdrop.addEventListener('pointerdown', (event) => {
      if (event.target === backdrop) close();
    });

    const panel = document.createElement('div');
    panel.className = 'panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-label', t('Pi 快捷命令面板'));

    const searchRow = document.createElement('div');
    searchRow.className = 'search-row';
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('fill', 'none');
    icon.setAttribute('stroke', 'currentColor');
    icon.setAttribute('stroke-width', '2');
    icon.setAttribute('aria-hidden', 'true');
    icon.classList.add('search-icon');
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('cx', '11');
    circle.setAttribute('cy', '11');
    circle.setAttribute('r', '7');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'm20 20-3.5-3.5');
    icon.append(circle, path);

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'search-input';
    input.placeholder = options.placeholder ?? t('输入命令、切换语言/色板，或直接输入文本翻译…');
    input.setAttribute('aria-label', t('搜索 Pi 命令'));
    input.autocomplete = 'off';
    input.spellcheck = false;

    const escChip = document.createElement('span');
    escChip.className = 'esc-chip';
    escChip.textContent = 'ESC';

    searchRow.append(icon, input, escChip);

    const listEl = document.createElement('div');
    listEl.className = 'list';
    listEl.setAttribute('role', 'listbox');

    const footer = document.createElement('div');
    footer.className = 'footer';
    const footerMeta = document.createElement('span');
    const footerKeys = document.createElement('span');
    footerKeys.className = 'footer-keys';
    const navHint = document.createElement('span');
    navHint.className = 'footer-key-group';
    navHint.innerHTML = `<kbd>↑</kbd><kbd>↓</kbd><span>${t('选择')}</span>`;
    const runHint = document.createElement('span');
    runHint.className = 'footer-key-group';
    runHint.innerHTML = `<kbd>Enter</kbd><span>${t('执行')}</span>`;
    footerKeys.append(navHint, runHint);
    footer.append(footerMeta, footerKeys);

    panel.append(searchRow, listEl, footer);
    backdrop.append(panel);
    shadow.append(style, backdrop);
    document.documentElement.append(host);
    disposeTheme = bindTheme(shadow, options.followPageTheme !== false);

    const allItems = options.getItems();
    activeIndex = 0;
    renderList(listEl, footerMeta, '', allItems);

    input.addEventListener('input', () => {
      activeIndex = 0;
      renderList(listEl, footerMeta, input.value, allItems);
    });
    input.addEventListener('keydown', (event) => {
      if (event.isComposing) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        close();
        return;
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        if (!renderedItems.length) return;
        activeIndex = (activeIndex + 1) % renderedItems.length;
        updateSelection(listEl);
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        if (!renderedItems.length) return;
        activeIndex = (activeIndex - 1 + renderedItems.length) % renderedItems.length;
        updateSelection(listEl);
        return;
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        executeItem(renderedItems[activeIndex]);
      }
    });

    queueMicrotask(() => input.focus({ preventScroll: true }));
  };

  const toggle = (): void => {
    if (isOpen()) close();
    else open();
  };

  const onWindowKeyDown = (event: KeyboardEvent): void => {
    if (disposed || event.isComposing || event.repeat) return;
    if (event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && event.code === 'KeyK') {
      if (!isOpen() && document.querySelector('dialog[open]')) return;
      event.preventDefault();
      event.stopPropagation();
      toggle();
      return;
    }
    if (event.key === 'Escape' && isOpen()) {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  };

  window.addEventListener('keydown', onWindowKeyDown, true);

  return {
    open,
    close,
    toggle,
    isOpen,
    dispose: () => {
      disposed = true;
      window.removeEventListener('keydown', onWindowKeyDown, true);
      close();
    },
  };
}
