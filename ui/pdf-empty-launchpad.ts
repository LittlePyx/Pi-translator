import { msg, t } from '../core/i18n/ui-language';
import {
  pdfInitialPage,
  pdfPermissionPattern,
  resolveAcademicPdfInput,
} from '../core/pdf/source';
import { listRecentPdfReadings } from '../core/translation/recent-reading-library';

export interface PdfEmptyLaunchpadOptions {
  emptyState: HTMLElement;
  openPdfSource: (source: URL, initialPage?: number) => Promise<void>;
  openOriginalCopy: (id: string) => Promise<boolean>;
  showNotice: (message: string, options?: { tone?: 'info' | 'success' | 'warning' | 'error' }) => void;
}

export function initPdfEmptyLaunchpad(options: PdfEmptyLaunchpadOptions): void {
  const pdfUrlOpenForm = document.getElementById('pdf-url-open-form') as HTMLFormElement | null;
  const pdfUrlOpenInput = document.getElementById('pdf-url-open-input') as HTMLInputElement | null;
  const pdfEmptyRecent = document.getElementById('pdf-empty-recent');
  const pdfEmptyRecentList = document.getElementById('pdf-empty-recent-list');
  if (!pdfUrlOpenForm || !pdfUrlOpenInput || !pdfEmptyRecent || !pdfEmptyRecentList) return;

  pdfUrlOpenForm.hidden = false;
  pdfUrlOpenForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const resolved = resolveAcademicPdfInput(pdfUrlOpenInput.value);
    if (!resolved) {
      options.showNotice(t('请输入有效的在线 PDF 链接或 arXiv 编号（如 2312.00752）。'), {
        tone: 'error',
      });
      pdfUrlOpenInput.focus();
      return;
    }
    void (async () => {
      const permission = pdfPermissionPattern(resolved.href);
      if (permission && !(await browser.permissions.contains({ origins: [permission] }))) {
        await browser.permissions.request({ origins: [permission] }).catch(() => false);
      }
      await options.openPdfSource(resolved, pdfInitialPage(resolved.href));
    })();
  });

  void listRecentPdfReadings()
    .then((items) => {
      const visibleItems = items.filter((item) => !item.hidden).slice(0, 4);
      if (!visibleItems.length || options.emptyState.hidden) return;
      pdfEmptyRecentList.replaceChildren();
      for (const item of visibleItems) {
        const card = document.createElement('a');
        card.className = 'pdf-empty-recent-card';
        card.href = browser.runtime.getURL(`/pdf.html?recent=${encodeURIComponent(item.id)}`);
        const copy = document.createElement('span');
        copy.className = 'pdf-empty-recent-copy';
        const title = document.createElement('strong');
        title.className = 'pdf-empty-recent-title';
        title.textContent = item.name;
        const meta = document.createElement('span');
        meta.className = 'pdf-empty-recent-meta';
        meta.textContent = [
          item.state ? msg`上次第 ${item.state.pageNumber} 页` : t('阅读记录'),
          item.noteCount ? msg`${item.noteCount} 条批注` : '',
          item.hasLocalCopy ? t('本机副本直开') : t('需核验原文件'),
        ]
          .filter(Boolean)
          .join(' · ');
        copy.append(title, meta);
        const action = document.createElement('span');
        action.className = 'pdf-empty-recent-action';
        action.textContent = t('继续阅读');
        card.append(copy, action);
        if (item.hasLocalCopy) {
          card.addEventListener('click', (event) => {
            if (
              event.button !== 0 ||
              event.ctrlKey ||
              event.metaKey ||
              event.shiftKey ||
              event.altKey
            ) {
              return;
            }
            event.preventDefault();
            void options.openOriginalCopy(item.id).then((opened) => {
              if (!opened) location.href = card.href;
            });
          });
        }
        pdfEmptyRecentList.append(card);
      }
      pdfEmptyRecent.hidden = false;
    })
    .catch(() => undefined);
}
