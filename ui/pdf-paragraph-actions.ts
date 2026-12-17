import { msg, t } from '../core/i18n/ui-language';

const paths = {
  edit: 'M14.5 5.5l4 4M4 20l4.5-1L20 7.5a2 2 0 0 0 0-3l-.5-.5a2 2 0 0 0-3 0L5 15.5 4 20Z',
  explain: 'M9 17c0-3-3.5-4-3.5-8a6.5 6.5 0 0 1 13 0c0 4-3.5 5-3.5 8H9Zm1 3.5h4M12 17v-6m-2-2 2 2 2-2',
};

export function pdfParagraphActions(options: {
  pageNumber: number;
  disabled: boolean;
  edit?: (() => void) | undefined;
  explain?: (() => void) | undefined;
}): HTMLElement {
  const actions = document.createElement('span');
  actions.className = 'pdf-paragraph-actions';
  function add(kind: keyof typeof paths, title: string, label: string, run: () => void): void {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `pdf-paragraph-${kind}-action`;
    button.disabled = options.disabled;
    button.title = title;
    button.ariaLabel = label;
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('aria-hidden', 'true');
    icon.setAttribute('viewBox', '0 0 24 24');
    const path = document.createElementNS(icon.namespaceURI, 'path');
    path.setAttribute('d', paths[kind]);
    icon.append(path);
    button.append(icon);
    button.addEventListener('click', event => {
      event.stopPropagation();
      run();
    });
    actions.append(button);
  }
  if (options.edit) add('edit', t('修正本段文字'), msg`修正第 ${options.pageNumber} 页本段译文`, options.edit);
  if (options.explain) add('explain', t('解释本段'), t('解释本段'), options.explain);
  return actions;
}
