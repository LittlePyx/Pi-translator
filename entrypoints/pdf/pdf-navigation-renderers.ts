import { msg, t } from '../../core/i18n/ui-language';
import type { PdfOutlineEntry } from '../../core/pdf/outline';
import type { PdfReadingBookmark } from '../../core/pdf/reading-bookmark-repository';

export function buildPdfBookmarksFragment(options: {
  bookmarks: readonly PdfReadingBookmark[];
  editingBookmarkId: string | undefined;
  onJump: (bookmark: PdfReadingBookmark) => void;
  onEdit: (bookmark: PdfReadingBookmark) => void;
  onDelete: (bookmark: PdfReadingBookmark) => void;
  onRenderEditor: (container: HTMLElement, bookmark: PdfReadingBookmark) => void;
}): DocumentFragment {
  const fragment = document.createDocumentFragment();
  for (const bookmark of options.bookmarks) {
    const item = document.createElement('article');
    item.className = 'pdf-bookmark-item';
    item.dataset.bookmarkId = bookmark.id;
    item.dataset.bookmarkPage = String(bookmark.pageNumber);
    item.setAttribute('role', 'listitem');

    const jump = document.createElement('button');
    jump.type = 'button';
    jump.className = 'pdf-bookmark-jump';
    jump.title = msg`跳转到第 ${bookmark.pageNumber} 页`;
    const copy = document.createElement('span');
    copy.className = 'pdf-bookmark-copy';
    const label = document.createElement('strong');
    label.textContent = bookmark.label;
    copy.append(label);
    if (bookmark.note) {
      const note = document.createElement('small');
      note.textContent = bookmark.note.replace(/\s*\n\s*/gu, ' ');
      copy.append(note);
    }
    const page = document.createElement('span');
    page.className = 'pdf-bookmark-page';
    page.textContent = msg`第 ${bookmark.pageNumber} 页`;
    jump.append(copy, page);
    jump.addEventListener('click', () => options.onJump(bookmark));

    const actions = document.createElement('span');
    actions.className = 'pdf-bookmark-actions';

    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'pdf-bookmark-edit';
    edit.textContent = '✎';
    edit.title = msg`编辑“${bookmark.label}”`;
    edit.setAttribute('aria-label', msg`编辑书签 ${bookmark.label}`);
    edit.addEventListener('click', () => options.onEdit(bookmark));

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'pdf-bookmark-delete';
    remove.textContent = '×';
    remove.title = msg`删除“${bookmark.label}”`;
    remove.setAttribute('aria-label', msg`删除书签 ${bookmark.label}`);
    remove.addEventListener('click', () => options.onDelete(bookmark));

    actions.append(edit, remove);
    item.append(jump, actions);
    if (options.editingBookmarkId === bookmark.id) {
      options.onRenderEditor(item, bookmark);
    }
    fragment.append(item);
  }
  return fragment;
}

export function buildPdfOutlineFragment(
  entries: readonly PdfOutlineEntry[],
  expandedIds: ReadonlySet<string>,
): DocumentFragment {
  const fragment = document.createDocumentFragment();
  const appendEntries = (
    container: DocumentFragment | HTMLElement,
    list: readonly PdfOutlineEntry[],
  ): void => {
    for (const entry of list) {
      const node = document.createElement('div');
      node.className = 'pdf-outline-node';
      node.dataset.outlineNodeId = entry.id;
      const row = document.createElement('div');
      row.className = 'pdf-outline-row';
      row.style.setProperty('--outline-depth', String(entry.depth));

      if (entry.children.length) {
        const toggle = document.createElement('button');
        const expanded = expandedIds.has(entry.id);
        toggle.type = 'button';
        toggle.className = 'pdf-outline-toggle';
        toggle.dataset.outlineToggleId = entry.id;
        toggle.tabIndex = -1;
        toggle.textContent = '›';
        toggle.setAttribute('aria-label', `${expanded ? t('收起') : t('展开')} ${entry.title}`);
        toggle.setAttribute('aria-expanded', String(expanded));
        row.append(toggle);
      } else {
        const spacer = document.createElement('span');
        spacer.className = 'pdf-outline-toggle-spacer';
        spacer.ariaHidden = 'true';
        row.append(spacer);
      }

      const action = document.createElement('button');
      action.type = 'button';
      action.className = 'pdf-outline-action';
      action.dataset.outlineId = entry.id;
      action.setAttribute('role', 'treeitem');
      action.setAttribute('aria-level', String(entry.depth));
      if (entry.children.length) {
        action.setAttribute('aria-expanded', String(expandedIds.has(entry.id)));
      }
      if (entry.pageNumber === undefined) action.classList.add('is-group');
      const title = document.createElement('span');
      title.className = 'pdf-outline-title';
      title.textContent = entry.title;
      action.append(title);
      if (entry.pageNumber !== undefined) {
        const page = document.createElement('span');
        page.className = 'pdf-outline-page';
        page.textContent = String(entry.pageNumber);
        action.append(page);
        action.title = msg`${entry.title} · 第 ${entry.pageNumber} 页`;
      } else {
        action.title = msg`${entry.title} · 章节组`;
      }

      row.append(action);
      node.append(row);
      if (entry.children.length && expandedIds.has(entry.id)) {
        const children = document.createElement('div');
        children.className = 'pdf-outline-group';
        children.setAttribute('role', 'group');
        appendEntries(children, entry.children);
        node.append(children);
      }
      container.append(node);
    }
  };
  appendEntries(fragment, entries);
  return fragment;
}
