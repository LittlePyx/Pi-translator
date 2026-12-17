import { msg, t } from '../core/i18n/ui-language';
import {
  MODEL_FAMILIES,
  modelFamily,
  translationModelChoices,
} from '../core/settings/api-model-selection';

export interface ModelPickerOptions {
  root: HTMLElement;
  input: HTMLInputElement;
  toggle: HTMLButtonElement;
  panel: HTMLElement;
  familySelect: HTMLSelectElement;
  onFamilyChange: (family: string) => void;
}

export interface ModelPickerController {
  render(rawModels: string[]): void;
  open(): void;
  close(): void;
  isOpen(): boolean;
  syncSelection(): void;
}

function familyDisplayName(familyId: string): string {
  const found = MODEL_FAMILIES.find((item) => item.id === familyId);
  return found ? t(found.name) : familyId;
}

export function bindModelPicker(options: ModelPickerOptions): ModelPickerController {
  const { root, input, toggle, panel, familySelect, onFamilyChange } = options;
  let rawCatalog: string[] = [];
  let searchQuery = '';
  let highlightedIndex = -1;
  let openState = false;
  let selectingFromPicker = false;

  const familiesBar = document.createElement('div');
  familiesBar.className = 'model-picker-families';
  familiesBar.setAttribute('role', 'toolbar');
  familiesBar.setAttribute('aria-label', t('按模型系列筛选'));

  const searchWrap = document.createElement('div');
  searchWrap.className = 'model-picker-search-row';
  const searchInput = document.createElement('input');
  searchInput.type = 'search';
  searchInput.className = 'model-picker-search';
  searchInput.autocomplete = 'off';
  searchInput.spellcheck = false;
  searchInput.placeholder = t('搜索模型（如 deepseek、r1、kimi、max）…');
  searchInput.setAttribute('aria-label', t('搜索可选模型'));
  searchWrap.append(searchInput);

  const listEl = document.createElement('div');
  listEl.className = 'model-picker-list';
  listEl.setAttribute('role', 'listbox');
  listEl.setAttribute('aria-label', t('可选模型列表'));

  const emptyEl = document.createElement('p');
  emptyEl.className = 'model-picker-empty';
  emptyEl.hidden = true;

  const footerHint = document.createElement('small');
  footerHint.className = 'model-picker-hint';
  footerHint.textContent = t('也可手动输入模型 ID。');

  panel.replaceChildren(familiesBar, searchWrap, listEl, emptyEl, footerHint);

  function allChoices(): string[] {
    return translationModelChoices(rawCatalog);
  }

  function familyFilteredChoices(): string[] {
    return translationModelChoices(rawCatalog, familySelect.value || 'all');
  }

  function visibleChoices(): string[] {
    const base = familyFilteredChoices();
    const needle = searchQuery.trim().toLowerCase();
    if (!needle) return base;
    return base.filter((id) => {
      const fam = familyDisplayName(modelFamily(id)).toLowerCase();
      return id.toLowerCase().includes(needle) || fam.includes(needle);
    });
  }

  function updateToggleButton(): void {
    const all = allChoices();
    if (!all.length) {
      toggle.hidden = true;
      input.classList.remove('has-model-picker');
      toggle.setAttribute('aria-expanded', 'false');
      return;
    }
    const shown = familyFilteredChoices();
    const count = shown.length;
    toggle.hidden = false;
    input.classList.add('has-model-picker');
    toggle.dataset.open = String(openState);
    toggle.setAttribute('aria-expanded', String(openState));
    toggle.setAttribute(
      'aria-label',
      openState ? t('收起可选模型列表') : t('展开可选模型列表'),
    );
    toggle.textContent = msg`${count} 个可选`;
  }

  function renderFamilyChips(): void {
    const all = allChoices();
    const counts = new Map<string, number>();
    for (const model of all) {
      const fam = modelFamily(model);
      counts.set(fam, (counts.get(fam) ?? 0) + 1);
    }
    if (counts.size < 2) {
      familiesBar.hidden = true;
      familiesBar.replaceChildren();
      return;
    }
    familiesBar.hidden = false;
    const activeFamily = familySelect.value || 'all';
    const chips: HTMLButtonElement[] = [];
    for (const family of MODEL_FAMILIES) {
      const count = family.id === 'all' ? all.length : (counts.get(family.id) ?? 0);
      if (family.id !== 'all' && count === 0) continue;
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'model-picker-family-chip';
      const active = family.id === activeFamily;
      chip.classList.toggle('active', active);
      chip.setAttribute('aria-pressed', String(active));
      chip.dataset.familyId = family.id;
      chip.textContent = `${t(family.name)} (${count})`;
      chip.addEventListener('click', () => {
        if (familySelect.value !== family.id) {
          familySelect.value = family.id;
          onFamilyChange(family.id);
        } else {
          renderPanelContents();
        }
        searchInput.focus({ preventScroll: true });
      });
      chips.push(chip);
    }
    familiesBar.replaceChildren(...chips);
  }

  function selectModel(modelId: string): void {
    const changed = input.value !== modelId;
    input.value = modelId;
    close();
    if (changed) {
      selectingFromPicker = true;
      try {
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      } finally {
        selectingFromPicker = false;
      }
    }
    input.focus({ preventScroll: true });
  }

  function renderOptionsList(): void {
    const all = allChoices();
    const multiFamily = new Set(all.map(modelFamily)).size >= 2;
    const items = visibleChoices();
    const currentValue = input.value.trim();

    if (highlightedIndex >= items.length) {
      highlightedIndex = items.length - 1;
    }

    listEl.replaceChildren(
      ...items.map((modelId, idx) => {
        const option = document.createElement('button');
        option.type = 'button';
        option.className = 'model-picker-option';
        option.setAttribute('role', 'option');
        const isSelected = modelId === currentValue;
        const isHighlighted = idx === highlightedIndex;
        option.classList.toggle('selected', isSelected);
        option.classList.toggle('highlighted', isHighlighted);
        option.setAttribute('aria-selected', String(isSelected));
        option.dataset.modelId = modelId;

        const nameSpan = document.createElement('span');
        nameSpan.className = 'model-picker-id';
        nameSpan.textContent = modelId;
        option.append(nameSpan);

        const metaWrap = document.createElement('span');
        metaWrap.className = 'model-picker-meta';
        if (multiFamily && (familySelect.value === 'all' || !familySelect.value)) {
          const famBadge = document.createElement('span');
          famBadge.className = 'model-picker-badge';
          famBadge.textContent = familyDisplayName(modelFamily(modelId));
          metaWrap.append(famBadge);
        }
        if (isSelected) {
          const check = document.createElement('span');
          check.className = 'model-picker-current';
          check.setAttribute('aria-hidden', 'true');
          check.textContent = '✓';
          metaWrap.append(check);
        }
        if (metaWrap.childElementCount > 0) {
          option.append(metaWrap);
        }

        option.addEventListener('click', () => selectModel(modelId));
        return option;
      }),
    );

    emptyEl.hidden = items.length > 0;
    if (items.length === 0) {
      emptyEl.textContent = searchQuery.trim()
        ? t('没有匹配的已返回模型；你仍可直接在上方输入框填写任意模型 ID。')
        : t('当前系列暂无返回模型。');
    }
  }

  function renderPanelContents(): void {
    const all = allChoices();
    searchWrap.hidden = all.length < 5;
    renderFamilyChips();
    renderOptionsList();
    updateToggleButton();
  }

  function scrollSelectedOrHighlightedIntoView(): void {
    const target =
      listEl.querySelector<HTMLElement>('.model-picker-option.highlighted') ??
      listEl.querySelector<HTMLElement>('.model-picker-option.selected');
    target?.scrollIntoView({ block: 'nearest' });
  }

  function open(): void {
    if (!allChoices().length) return;
    openState = true;
    searchQuery = '';
    searchInput.value = '';
    const items = familyFilteredChoices();
    const currentIdx = items.indexOf(input.value.trim());
    highlightedIndex = currentIdx >= 0 ? currentIdx : 0;
    panel.hidden = false;
    renderPanelContents();
    queueMicrotask(scrollSelectedOrHighlightedIntoView);
  }

  function close(): void {
    if (!openState && panel.hidden) return;
    openState = false;
    highlightedIndex = -1;
    panel.hidden = true;
    updateToggleButton();
  }

  function moveHighlight(delta: number): void {
    const items = visibleChoices();
    if (!items.length) return;
    if (highlightedIndex < 0) {
      highlightedIndex = delta > 0 ? 0 : items.length - 1;
    } else {
      highlightedIndex = (highlightedIndex + delta + items.length) % items.length;
    }
    renderOptionsList();
    scrollSelectedOrHighlightedIntoView();
  }

  toggle.addEventListener('click', () => {
    if (openState) {
      close();
      input.focus({ preventScroll: true });
    } else {
      open();
      if (!searchWrap.hidden) {
        searchInput.focus({ preventScroll: true });
      } else {
        input.focus({ preventScroll: true });
      }
    }
  });

  // Clicking the input with a pointer when multiple models exist opens the unfiltered list
  // while keeping focus in the input so users can either pick a model or edit text freely.
  input.addEventListener('click', () => {
    if (allChoices().length > 1 && !openState) {
      open();
    }
  });

  input.addEventListener('input', () => {
    if (selectingFromPicker) return;
    const all = allChoices();
    if (!all.length) return;
    const typed = input.value.trim().toLowerCase();
    if (!openState && typed) {
      const hasMatch = familyFilteredChoices().some((id) => id.toLowerCase().includes(typed));
      if (hasMatch && all.length > 1) {
        openState = true;
        searchQuery = '';
        searchInput.value = '';
        panel.hidden = false;
        renderPanelContents();
      }
    }
    if (!openState) return;
    if (typed) {
      const idx = visibleChoices().findIndex((id) => id.toLowerCase().includes(typed));
      if (idx >= 0) highlightedIndex = idx;
    }
    renderOptionsList();
    scrollSelectedOrHighlightedIntoView();
  });

  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      if (!allChoices().length) return;
      event.preventDefault();
      if (!openState) {
        open();
      } else {
        moveHighlight(1);
      }
      return;
    }
    if (event.key === 'ArrowUp' && openState) {
      event.preventDefault();
      moveHighlight(-1);
      return;
    }
    if (event.key === 'Enter' && openState) {
      const items = visibleChoices();
      const chosen = items[highlightedIndex];
      if (chosen) {
        event.preventDefault();
        selectModel(chosen);
      }
      return;
    }
    if (event.key === 'Escape' && openState) {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  });

  searchInput.addEventListener('input', () => {
    searchQuery = searchInput.value;
    highlightedIndex = 0;
    renderOptionsList();
  });

  searchInput.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      moveHighlight(1);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      moveHighlight(-1);
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      const items = visibleChoices();
      const chosen = items[highlightedIndex] ?? items[0];
      if (chosen) {
        selectModel(chosen);
      }
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
      input.focus({ preventScroll: true });
    }
  });

  // This list participates in layout. Collapsing on mouse-down (or the
  // associated focus change) moves the pressed button away before mouse-up.
  const closeOutside = (event: Event) => {
    if (!openState) return;
    const target = event.target;
    if (target instanceof Node && (root.contains(target) || familySelect.contains(target))) return;
    close();
  };
  let pointerFocus = false;
  document.addEventListener('mousedown', () => { pointerFocus = true; }, true);
  document.addEventListener('mouseup', () => { pointerFocus = false; }, true);
  window.addEventListener('blur', () => { pointerFocus = false; });
  document.addEventListener('click', closeOutside, true);
  document.addEventListener('focusin', (event) => {
    if (!pointerFocus) closeOutside(event);
  });

  return {
    render(models: string[]): void {
      rawCatalog = [...models];
      if (!allChoices().length) {
        close();
        updateToggleButton();
        return;
      }
      if (openState) {
        renderPanelContents();
      } else {
        updateToggleButton();
      }
    },
    open,
    close,
    isOpen: () => openState,
    syncSelection(): void {
      if (openState) renderOptionsList();
    },
  };
}
