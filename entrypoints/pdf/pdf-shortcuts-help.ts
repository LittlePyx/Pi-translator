import { t } from '../../core/i18n/ui-language';

export interface PdfShortcutsHelpController {
  open(): void;
  close(): void;
  isOpen(): boolean;
}

interface ShortcutRow {
  keys: string[];
  label: string;
}

interface ShortcutGroup {
  title: string;
  items: ShortcutRow[];
}

function isEditableEventTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) {
    return true;
  }
  return false;
}

function buildShortcutGroups(): ShortcutGroup[] {
  return [
    {
      title: t('阅读与导航'),
      items: [
        { keys: ['Alt', 'K'], label: t('打开全局命令面板') },
        { keys: ['/', 'Ctrl+F'], label: t('快速搜索原文 / 译文') },
        { keys: ['[', ']'], label: t('阅读历史后退 / 前进') },
        { keys: ['←', '→'], label: t('上一页 / 下一页') },
        { keys: ['+', '−'], label: t('放大 / 缩小页面') },
        { keys: ['Esc'], label: t('关闭当前浮层或退出框选') },
      ],
    },
    {
      title: t('对照与精读'),
      items: [
        { keys: ['V'], label: t('切换对照 / 纯译文视图') },
        { keys: ['F'], label: t('开关聚光灯专注阅读') },
        { keys: ['Alt', t('点击')], label: t('原页定位右侧译文') },
        { keys: [t('悬停段落')], label: t('复制 / 修正 / 解释本段') },
        { keys: ['?'], label: t('打开 / 关闭本速查表') },
      ],
    },
  ];
}

/**
 * Decoupled keyboard shortcuts cheat-sheet modal for Pi PDF.
 * Triggered via `?` (outside text inputs) or the Alt+K command palette.
 */
export function bindPdfShortcutsHelp(): PdfShortcutsHelpController {
  let dialog = document.getElementById('pdf-shortcuts-dialog') as HTMLDialogElement | null;

  const ensureDialog = (): HTMLDialogElement => {
    if (dialog) return dialog;
    dialog = document.createElement('dialog');
    dialog.id = 'pdf-shortcuts-dialog';
    dialog.className = 'pdf-paragraph-editor pdf-shortcuts-dialog';
    dialog.setAttribute('aria-labelledby', 'pdf-shortcuts-dialog-title');

    const header = document.createElement('header');
    const titleWrap = document.createElement('div');
    const title = document.createElement('h2');
    title.id = 'pdf-shortcuts-dialog-title';
    title.textContent = t('Pi PDF 快捷键速查');
    const subtitle = document.createElement('p');
    subtitle.className = 'pdf-paragraph-editor-context';
    subtitle.textContent = t('随时按 ? 键打开或关闭本面板，按 Alt+K 模糊搜索全部操作。');
    titleWrap.append(title, subtitle);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '×';
    closeBtn.setAttribute('aria-label', t('关闭快捷键速查'));
    closeBtn.addEventListener('click', () => dialog?.close());
    header.append(titleWrap, closeBtn);

    const body = document.createElement('div');
    body.className = 'pdf-shortcuts-grid';
    for (const group of buildShortcutGroups()) {
      const section = document.createElement('section');
      section.className = 'pdf-shortcuts-group';
      const heading = document.createElement('h3');
      heading.textContent = group.title;
      const list = document.createElement('dl');
      list.className = 'pdf-shortcuts-list';
      for (const item of group.items) {
        const row = document.createElement('div');
        row.className = 'pdf-shortcut-row';
        const dd = document.createElement('dd');
        dd.textContent = item.label;
        const dt = document.createElement('dt');
        item.keys.forEach((key, index) => {
          if (index > 0) {
            const sep = document.createElement('span');
            sep.className = 'pdf-shortcut-sep';
            sep.textContent =
              key === '→' || key === '−' || key === ']'
                ? '/'
                : key === 'Ctrl+F'
                  ? t('或')
                  : '+';
            dt.append(sep);
          }
          const kbd = document.createElement('kbd');
          kbd.textContent = key;
          dt.append(kbd);
        });
        row.append(dd, dt);
        list.append(row);
      }
      section.append(heading, list);
      body.append(section);
    }

    dialog.append(header, body);
    const createdDialog = dialog;
    createdDialog.addEventListener('click', (event) => {
      if (event.target === createdDialog) createdDialog.close();
    });
    document.body.append(createdDialog);
    return createdDialog;
  };

  const open = () => {
    const el = ensureDialog();
    if (!el.open) el.showModal();
  };

  const close = () => {
    if (dialog?.open) dialog.close();
  };

  window.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key !== '?' && !(event.key === '/' && event.shiftKey)) return;
    if (isEditableEventTarget(event.target)) return;
    const otherOpenDialog = document.querySelector('dialog[open]');
    if (otherOpenDialog && otherOpenDialog !== dialog) return;
    event.preventDefault();
    if (dialog?.open) {
      close();
    } else {
      open();
    }
  });

  return {
    open,
    close,
    isOpen: () => Boolean(dialog?.open),
  };
}
