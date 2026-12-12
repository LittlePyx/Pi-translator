import { DEFAULT_PDF_READER_KEY, PDF_READER_ORIGINS, PDF_READER_PERMISSIONS, type DefaultPdfReaderStatus } from '../core/pdf/default-reader';
import { t } from '../core/i18n/ui-language';
import { browserBrandCopy, browserExtensionDetailsUrl } from '../core/platform/browser-brand';

export function bindDefaultPdfReader(): void {
  const toggle = document.querySelector<HTMLInputElement>('#default-pdf-reader')!;
  const local = document.querySelector<HTMLElement>('#default-pdf-local')!;
  const localButton = document.querySelector<HTMLButtonElement>('#default-pdf-local-action')!;
  const status = document.querySelector<HTMLElement>('#default-pdf-status')!;
  let busy = false;
  let revision = 0;
  const render = (data: DefaultPdfReaderStatus) => {
    toggle.checked = data.enabled;
    local.hidden = !data.enabled;
    localButton.hidden = data.fileAccess;
    document.querySelector('#default-pdf-local-label')!.textContent = data.fileAccess
      ? t('本机 PDF 也会用 Pi 打开') : t('本机 PDF 需要允许文件访问');
    if (data.enabled && !data.active) {
      status.textContent = t('自动打开尚未生效，请关闭后重新开启并授权。'); status.hidden = false;
    }
  };
  const refresh = async () => {
    const current = ++revision;
    try {
      const result = await browser.runtime.sendMessage({ type: 'PI_PDF_READER_STATUS' });
      if (current !== revision || busy) return;
      if (!result?.ok) throw new Error();
      render(result.data);
      toggle.disabled = false;
    } catch {
      if (current !== revision || busy) return;
      toggle.disabled = false;
      status.textContent = t('暂时无法读取 PDF 设置，请重试。'); status.hidden = false;
    }
  };
  toggle.addEventListener('change', () => {
    if (busy) return;
    busy = true; ++revision; toggle.disabled = true;
    const next = toggle.checked;
    status.hidden = true;
    // Start the permission request in the original click gesture, before awaiting anything.
    let grant: Promise<boolean>;
    try { grant = next ? browser.permissions.request({ permissions: PDF_READER_PERMISSIONS, origins: PDF_READER_ORIGINS }) : Promise.resolve(true); }
    catch (error) { grant = Promise.reject(error); }
    void (async () => {
      try {
        if (!await grant) throw new Error(t('未获授权，仍使用浏览器阅读器。'));
        const result = await browser.runtime.sendMessage({ type: 'PI_PDF_READER_SET', enabled: next });
        if (!result?.ok) throw new Error(t(result?.error ?? 'PDF 阅读器设置未完成，请重试。'));
        render(result.data);
        status.textContent = next ? t('已开启，之后打开 PDF 链接会优先进入 Pi。') : t('已关闭，之后使用浏览器阅读器。');
        status.hidden = false;
      } catch (error) {
        toggle.checked = !next;
        status.textContent = error instanceof Error ? error.message : t('PDF 阅读器设置未完成，请重试。'); status.hidden = false;
      } finally { busy = false; toggle.disabled = false; await refresh(); }
    })();
  });
  localButton.addEventListener('click', () => {
    void browser.tabs.create({ url: browserExtensionDetailsUrl(browser.runtime.id) }).catch(() => {
      status.textContent = t(browserBrandCopy().enableFileUrlShort); status.hidden = false;
    });
  });
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[DEFAULT_PDF_READER_KEY]) void refresh();
  });
  browser.permissions.onRemoved.addListener(() => void refresh());
  window.addEventListener('focus', () => void refresh());
  void refresh();
}
