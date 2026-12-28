import { msg, t } from '../core/i18n/ui-language';

const paths = {
  source: 'M4 6h16M4 11h10M4 16h10M17 11l3 3-3 3',
  copy: 'M9 9h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2ZM5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1',
  check: 'M5 13l4 4L19 7',
  edit: 'M14.5 5.5l4 4M4 20l4.5-1L20 7.5a2 2 0 0 0 0-3l-.5-.5a2 2 0 0 0-3 0L5 15.5 4 20Z',
  explain: 'M9 17c0-3-3.5-4-3.5-8a6.5 6.5 0 0 1 13 0c0 4-3.5 5-3.5 8H9Zm1 3.5h4M12 17v-6m-2-2 2 2 2-2',
};

export function pdfParagraphActions(options: {
  pageNumber: number;
  disabled: boolean;
  sourceExpanded?: boolean | undefined;
  toggleSource?: (() => boolean) | undefined;
  copy?: (() => Promise<boolean> | boolean | void) | undefined;
  edit?: (() => void) | undefined;
  explain?: (() => void) | undefined;
}): HTMLElement {
  const actions = document.createElement('span');
  actions.className = 'pdf-paragraph-actions';
  function add(
    kind: 'source' | 'copy' | 'edit' | 'explain',
    title: string,
    label: string,
    run: () => Promise<boolean> | boolean | void,
    buttonDisabled: boolean,
  ): void {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `pdf-paragraph-${kind}-action`;
    button.disabled = buttonDisabled;
    button.title = title;
    button.ariaLabel = label;
    if (kind === 'source') {
      button.setAttribute('aria-pressed', String(Boolean(options.sourceExpanded)));
    }
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('aria-hidden', 'true');
    icon.setAttribute('viewBox', '0 0 24 24');
    const path = document.createElementNS(icon.namespaceURI, 'path');
    path.setAttribute('d', paths[kind]);
    icon.append(path);
    button.append(icon);
    let resetTimer = 0;
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      if (kind === 'source') {
        const expanded = Boolean(run());
        button.setAttribute('aria-pressed', String(expanded));
        button.title = expanded ? t('收起本段原文') : t('展开本段原文对照');
        return;
      }
      if (kind !== 'copy') {
        void run();
        return;
      }
      void Promise.resolve(run()).then((ok) => {
        if (ok === false) return;
        window.clearTimeout(resetTimer);
        button.dataset.copied = 'true';
        button.title = t('已复制本段译文');
        path.setAttribute('d', paths.check);
        resetTimer = window.setTimeout(() => {
          delete button.dataset.copied;
          button.title = title;
          path.setAttribute('d', paths.copy);
        }, 1400);
      });
    });
    actions.append(button);
  }
  if (options.toggleSource) {
    add(
      'source',
      options.sourceExpanded ? t('收起本段原文') : t('展开本段原文对照'),
      msg`展开或收起第 ${options.pageNumber} 页本段原文`,
      options.toggleSource,
      false,
    );
  }
  if (options.copy) add('copy', t('复制本段译文'), msg`复制第 ${options.pageNumber} 页本段译文`, options.copy, false);
  if (options.edit) add('edit', t('修正本段文字'), msg`修正第 ${options.pageNumber} 页本段译文`, options.edit, options.disabled);
  if (options.explain) add('explain', t('解释本段'), t('解释本段'), options.explain, options.disabled);
  return actions;
}
