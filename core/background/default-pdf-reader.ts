import { browserBrandCopy } from '../platform/browser-brand';
import {
  DEFAULT_PDF_READER_KEY, PDF_BYPASS_RULE_BASE, PDF_HEADER_PROBE_ID,
  PDF_REDIRECT_RULE_IDS, PDF_READER_ORIGINS, PDF_READER_PERMISSION, PDF_READER_PERMISSIONS,
  defaultPdfRedirectRules, nativePdfBypassRule, safePdfSource,
  type DefaultPdfReaderStatus,
} from '../pdf/default-reader';

export function installDefaultPdfReader(): void {
  // Optional APIs may become available only after the user grants permission.
  const dnr = () => browser.declarativeNetRequest;
  let tail: Promise<unknown> = Promise.resolve();
  const serial = <T>(task: () => Promise<T>): Promise<T> => {
    const next = tail.catch(() => undefined).then(task);
    tail = next;
    return next;
  };
  const permitted = () => browser.permissions.contains({ permissions: PDF_READER_PERMISSIONS, origins: PDF_READER_ORIGINS });
  const enabled = async () => (await browser.storage.local.get(DEFAULT_PDF_READER_KEY))[DEFAULT_PDF_READER_KEY] === true;
  const clearRules = async () => {
    if (await browser.permissions.contains({ permissions: [PDF_READER_PERMISSION] }))
      await dnr().updateDynamicRules({ removeRuleIds: PDF_REDIRECT_RULE_IDS });
  };
  let fileListenerBound = false;
  const bindFileNavigation = () => {
    if (fileListenerBound || !browser.webNavigation) return;
    try { browser.webNavigation.onBeforeNavigate.addListener(details => {
      if (details.frameId !== 0) return;
      const source = safePdfSource(details.url);
      if (source?.protocol !== 'file:' || !/\.pdf$/iu.test(source.pathname)) return;
      void serial(async () => {
        if (!await enabled() || !await permitted() || !await browser.extension.isAllowedFileSchemeAccess()) return;
        if ((await dnr().getSessionRules()).some(rule => rule.id === PDF_BYPASS_RULE_BASE + details.tabId)) return;
        const tab = await browser.tabs.get(details.tabId);
        if ((tab.pendingUrl ?? tab.url) !== details.url) return;
        const viewer = new URL(browser.runtime.getURL('/pdf.html'));
        viewer.searchParams.set('url', source.href);
        await browser.tabs.update(details.tabId, { url: viewer.href });
      }).catch(() => undefined);
    }, { url: [{ schemes: ['file'] }] });
      fileListenerBound = true;
    } catch { /* Optional navigation permission has not been granted yet. */ }
  };
  // Register synchronously when already authorized so a sleeping worker can wake
  // for the first local PDF. A fresh optional grant binds it via reconcile below.
  bindFileNavigation();

  // Older Chromium versions can silently ignore responseHeaders. Verify validation
  // rather than ever installing a broad redirect on a browser without this feature.
  const checkHeaderSupport = async () => {
    const probe = { id: PDF_HEADER_PROBE_ID, action: { type: 'block' as const },
      condition: { urlFilter: '|https://pi-reader-capability.invalid/', responseHeaders: [{ header: 'x-pi-probe' }] } };
    try {
      await dnr().updateSessionRules({ removeRuleIds: [PDF_HEADER_PROBE_ID], addRules: [probe] });
      let rejectedEmpty = false;
      try {
        await dnr().updateSessionRules({ removeRuleIds: [PDF_HEADER_PROBE_ID],
          addRules: [{ ...probe, condition: { ...probe.condition, responseHeaders: [] } }] });
      } catch { rejectedEmpty = true; }
      if (!rejectedEmpty) throw new Error(browserBrandCopy().updateBrowserForDefaultPdfError);
    } finally {
      await dnr().updateSessionRules({ removeRuleIds: [PDF_HEADER_PROBE_ID] });
    }
  };

  const reconcile = async () => {
    if (!await enabled() || !await permitted()) { await clearRules(); return; }
    try {
      await checkHeaderSupport();
      await dnr().updateDynamicRules({ removeRuleIds: PDF_REDIRECT_RULE_IDS,
        addRules: defaultPdfRedirectRules(browser.runtime.getURL('/pdf-open.html')) });
      bindFileNavigation();
    } catch (error) {
      await clearRules();
      throw error;
    }
  };
  const status = async (): Promise<DefaultPdfReaderStatus> => {
    const configured = await enabled();
    const granted = await permitted();
    const rules = granted ? await dnr().getDynamicRules() : [];
    return { enabled: configured, active: configured && granted && rules.some(rule => rule.id === 71003),
      fileAccess: await browser.extension.isAllowedFileSchemeAccess() };
  };

  browser.runtime.onMessage.addListener((message: unknown, sender) => {
    if (!message || typeof message !== 'object' || !('type' in message)) return undefined;
    const value = message as { type: unknown; enabled?: unknown; url?: unknown };
    if (!['PI_PDF_READER_STATUS', 'PI_PDF_READER_SET', 'PI_PDF_READER_NATIVE'].includes(String(value.type))) return undefined;
    const senderPath = sender.url?.split(/[?#]/u)[0];
    const options = senderPath === browser.runtime.getURL('/options.html');
    const reader = senderPath === browser.runtime.getURL('/pdf.html');
    const gateway = senderPath === browser.runtime.getURL('/pdf-open.html');
    if (!options && !reader && !gateway) return Promise.resolve({ ok: false, error: '请从 Pi 设置或 PDF 阅读器操作。' });
    return serial(async () => {
      if (value.type === 'PI_PDF_READER_STATUS') return { ok: true, data: await status() };
      if (value.type === 'PI_PDF_READER_SET') {
        if (!options || typeof value.enabled !== 'boolean') throw new Error('默认 PDF 阅读器设置无效。');
        if (value.enabled && !await permitted()) throw new Error('未获授权，仍使用浏览器阅读器。');
        const previous = await enabled();
        await browser.storage.local.set({ [DEFAULT_PDF_READER_KEY]: value.enabled });
        try { await reconcile(); }
        catch (error) {
          await browser.storage.local.set({ [DEFAULT_PDF_READER_KEY]: previous });
          await reconcile().catch(() => undefined);
          throw error;
        }
        return { ok: true, data: await status() };
      }
      if (!reader && !gateway) throw new Error('请从 PDF 阅读器打开原文件。');
      const source = safePdfSource(value.url);
      if (!source) throw new Error('这个 PDF 地址无法在浏览器中打开。');
      // Pi stays open, including unsaved corrections/notes and its exact reading position.
      const reuse = gateway && sender.tab?.id !== undefined;
      const tab = reuse ? sender.tab! : await browser.tabs.create({ url: 'about:blank', active: false,
        ...(sender.tab?.id !== undefined ? { openerTabId: sender.tab.id } : {}) });
      if (tab.id === undefined) throw new Error('未能打开浏览器阅读器。');
      try {
        if (await browser.permissions.contains({ permissions: [PDF_READER_PERMISSION] }))
          await dnr().updateSessionRules({ addRules: [nativePdfBypassRule(tab.id)], removeRuleIds: [PDF_BYPASS_RULE_BASE + tab.id] });
        await browser.tabs.update(tab.id, { url: source.href, active: true });
      } catch (error) {
        if (!reuse) await browser.tabs.remove(tab.id).catch(() => undefined);
        throw error;
      }
      return { ok: true };
    }).catch(error => ({ ok: false, error: error instanceof Error ? error.message : 'PDF 阅读器设置未完成，请重试。' }));
  });
  const refresh = () => { void serial(reconcile).catch(() => undefined); };
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[DEFAULT_PDF_READER_KEY]) refresh();
  });
  browser.permissions.onRemoved.addListener(refresh);
  browser.permissions.onAdded.addListener(refresh);
  browser.tabs.onRemoved.addListener(tabId => {
    void serial(async () => {
      if (await browser.permissions.contains({ permissions: [PDF_READER_PERMISSION] }))
        await dnr().updateSessionRules({ removeRuleIds: [PDF_BYPASS_RULE_BASE + tabId] });
    }).catch(() => undefined);
  });
  refresh();
}
