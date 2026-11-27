import '../../ui/product-theme.css';
import { bindTheme } from '../../ui/theme';
import { initializeUiLanguage, t } from '../../core/i18n/ui-language';
import { redirectedPdfSource } from '../../core/pdf/default-reader';
import { pdfInitialPage } from '../../core/pdf/source';
import './style.css';

async function open(): Promise<void> {
  if (window.top !== window) return;
  await initializeUiLanguage(); bindTheme(document);
  const source = redirectedPdfSource(location.search, location.hash);
  const status = document.querySelector<HTMLElement>('#status')!;
  const native = document.querySelector<HTMLButtonElement>('#native')!;
  const settings = document.querySelector<HTMLButtonElement>('#settings')!;
  native.textContent = t('用浏览器阅读器打开'); settings.textContent = t('打开设置');
  status.textContent = t('正在打开 PDF…');
  if (!source) { status.textContent = t('这个 PDF 地址无法在浏览器中打开。'); return; }
  const fallback = async () => {
    const result = await browser.runtime.sendMessage({ type: 'PI_PDF_READER_NATIVE', url: source.href });
    if (!result?.ok) throw new Error(t(result?.error ?? '未能打开浏览器阅读器。'));
  };
  native.addEventListener('click', () => { void fallback().catch(error => { status.textContent = error.message; }); });
  settings.addEventListener('click', () => { void browser.tabs.create({ url: browser.runtime.getURL('/options.html#results') }); });
  try {
    const result = await browser.runtime.sendMessage({ type: 'PI_PDF_READER_STATUS' });
    if (!result?.ok) throw new Error(t('PDF 阅读器设置未完成，请重试。'));
    if (!result.data.active || source.protocol === 'file:' && !result.data.fileAccess) { await fallback(); return; }
    const viewer = new URL(browser.runtime.getURL('/pdf.html'));
    viewer.searchParams.set('url', source.href);
    const page = pdfInitialPage(source.href);
    if (page) viewer.searchParams.set('page', String(page));
    location.replace(viewer.href);
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : t('PDF 阅读器设置未完成，请重试。');
    native.hidden = settings.hidden = false;
  }
}
void open();
