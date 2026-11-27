import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installDefaultPdfReader } from '../core/background/default-pdf-reader';
import { DEFAULT_PDF_READER_KEY, defaultPdfRedirectRules, nativePdfBypassRule, redirectedPdfSource } from '../core/pdf/default-reader';

function setup(deferredApi = false) {
  const store: Record<string, unknown> = { extensionSettings: { model: 'keep-model' }, notes: ['keep-note'] };
  let granted = true;
  let supportHeaders = true;
  let failRules = false;
  let failStorage = false;
  const dynamic = new Map<number, any>();
  const session = new Map<number, any>();
  const handlers: Array<(value: unknown, sender: any) => unknown> = [];
  const changed: Array<(value: any, area: string) => void> = [];
  const removed: Array<() => void> = [];
  const tabRemoved: Array<(tabId: number) => void> = [];
  let fileNavigation: ((value: { frameId: number; tabId: number; url: string }) => void) | undefined;
  const api = {
    runtime: { getURL: (value: string) => `chrome-extension://pi${value}`,
      onMessage: { addListener: (cb: typeof handlers[number]) => handlers.push(cb) } },
    storage: {
      local: {
        get: vi.fn(async (key: string) => ({ [key]: store[key] })),
        set: vi.fn(async (values: Record<string, unknown>) => {
          if (failStorage) throw new Error('storage failure');
          for (const [key, value] of Object.entries(values)) {
            const previous = store[key]; store[key] = value;
            if (previous !== value) changed.forEach(cb => cb({ [key]: { newValue: value } }, 'local'));
          }
        }),
      }, onChanged: { addListener: (cb: typeof changed[number]) => changed.push(cb) },
    },
    permissions: { contains: vi.fn(async () => granted),
      onRemoved: { addListener: (cb: () => void) => removed.push(cb) }, onAdded: { addListener: vi.fn() } },
    extension: { isAllowedFileSchemeAccess: vi.fn(async () => false) },
    declarativeNetRequest: {
      getDynamicRules: vi.fn(async () => [...dynamic.values()]),
      getSessionRules: vi.fn(async () => [...session.values()]),
      updateDynamicRules: vi.fn(async ({ removeRuleIds = [], addRules = [] }) => {
        if (failRules && addRules.length) throw new Error('rule failure');
        removeRuleIds.forEach((id: number) => dynamic.delete(id));
        addRules.forEach((rule: any) => dynamic.set(rule.id, rule));
      }),
      updateSessionRules: vi.fn(async ({ removeRuleIds = [], addRules = [] }) => {
        if (supportHeaders && addRules.some((rule: any) => rule.condition.responseHeaders?.length === 0)) throw new Error('empty header conditions');
        removeRuleIds.forEach((id: number) => session.delete(id));
        addRules.forEach((rule: any) => session.set(rule.id, rule));
      }),
    },
    webNavigation: { onBeforeNavigate: { addListener: (cb: NonNullable<typeof fileNavigation>) => { fileNavigation = cb; } } },
    tabs: { create: vi.fn(async () => ({ id: 42 })), update: vi.fn(async () => ({})), remove: vi.fn(async () => {}), get: vi.fn(async () => ({ url: 'file:///C:/paper.PDF#page=2' })),
      onRemoved: { addListener: (cb: typeof tabRemoved[number]) => tabRemoved.push(cb) } },
  };
  const grantedApi = api.declarativeNetRequest;
  if (deferredApi) { granted = false; (api as any).declarativeNetRequest = undefined; }
  vi.stubGlobal('browser', api);
  installDefaultPdfReader();
  const send = (value: unknown, url = 'chrome-extension://pi/options.html') => handlers[0]!(value, { url, tab: { id: 3 } }) as Promise<any>;
  return { store, dynamic, session, api, send,
    deny: () => { granted = false; }, unsupported: () => { supportHeaders = false; },
    grantApi: () => { api.declarativeNetRequest = grantedApi; granted = true; },
    failRules: () => { failRules = true; }, failStorage: () => { failStorage = true; },
    removeHost: () => { granted = false; removed.forEach(cb => cb()); },
    closeTab: (id: number) => tabRemoved.forEach(cb => cb(id)),
    navigateFile: (url = 'file:///C:/paper.PDF#page=2', frameId = 0) => fileNavigation?.({ url, frameId, tabId: 3 }),
  };
}

afterEach(() => vi.unstubAllGlobals());

describe('default PDF routing boundaries', () => {
  it('can enable an optional API first exposed after the permission grant', async () => {
    const test = setup(true);
    expect((await test.send({ type: 'PI_PDF_READER_STATUS' })).data.active).toBe(false);
    test.grantApi();
    expect((await test.send({ type: 'PI_PDF_READER_SET', enabled: true })).data.active).toBe(true);
  });
  it('preserves query strings, percent escapes, plus signs and page fragments', () => {
    const source = 'https://papers.example/download?id=a%26b&name=A+B&path=x%2Fy#page=7&zoom=125';
    expect(redirectedPdfSource(`?source:${source.split('#')[0]}`, '#page=7&zoom=125')?.href).toBe(source);
    expect(redirectedPdfSource('?source:file:///C:/papers/paper%20one.PDF', '#page=2')?.href).toBe('file:///C:/papers/paper%20one.PDF#page=2');
    for (const url of ['javascript:alert(1)', 'data:application/pdf;base64,A', 'https://user:password@example.com/a.pdf'])
      expect(redirectedPdfSource(`?source:${url}`)).toBeUndefined();
    expect(redirectedPdfSource('?url=https://example.com/a.pdf')).toBeUndefined();
  });
  it('only redirects top-level GET PDFs, skips attachments, tokens and editors', () => {
    const rules = defaultPdfRedirectRules('chrome-extension://pi/pdf-open.html');
    for (const rule of rules) expect(rule.condition.resourceTypes).toEqual(['main_frame']);
    const pdf = rules.find(rule => rule.id === 71003)!;
    expect(pdf.condition.requestMethods).toEqual(['get']);
    expect(pdf.condition.responseHeaders?.[0]?.header).toBe('content-type');
    expect(pdf.action.redirect?.regexSubstitution).toBe('chrome-extension://pi/pdf-open.html?source:\\0');
    expect(rules.find(rule => rule.id === 71001)!.condition.responseHeaders?.[0]?.values).toEqual(['attachment*']);
    expect(rules.find(rule => rule.id === 71002)!.condition.requestDomains).toEqual(['overleaf.com']);
    const skip = (url: string) => rules.filter(rule => rule.action.type === 'allow' && rule.condition.urlFilter).some(rule => url.toLowerCase().includes(rule.condition.urlFilter!));
    for (const url of ['https://s.example/a?X-Amz-Signature=x', 'https://s.example/a?download=1', 'https://s.example/a?access_token=x', 'https://s.example/a?sig=azure']) expect(skip(url)).toBe(true);
    expect(skip('https://example.com/paper.pdf?version=2')).toBe(false);
    expect(nativePdfBypassRule(42).condition.tabIds).toEqual([42]);
    expect(() => nativePdfBypassRule(-1)).toThrow();
  });
});

describe('default PDF reader lifecycle', () => {
  let test: ReturnType<typeof setup>;
  beforeEach(() => { test = setup(); });
  const set = (test: ReturnType<typeof setup>, enabled: boolean) => test.send({ type: 'PI_PDF_READER_SET', enabled });
  it('starts disabled without changing settings, documents or rules', async () => {
    const result = await test.send({ type: 'PI_PDF_READER_STATUS' });
    expect(result.data).toEqual({ enabled: false, active: false, fileAccess: false });
    expect(test.dynamic.size).toBe(0);
    expect(test.api.storage.local.set).not.toHaveBeenCalled();
  });
  it('does not save or redirect when permission is denied', async () => {
    test.deny(); expect((await set(test, true)).ok).toBe(false);
    expect(test.store[DEFAULT_PDF_READER_KEY]).toBeUndefined(); expect(test.dynamic.size).toBe(0);
  });
  it('enables and disables only its own rules without touching existing data', async () => {
    test.dynamic.set(999, { id: 999 });
    expect((await set(test, true)).data.active).toBe(true);
    expect((await set(test, false)).data.active).toBe(false);
    expect([...test.dynamic.keys()]).toEqual([999]);
    expect(test.store.extensionSettings).toEqual({ model: 'keep-model' }); expect(test.store.notes).toEqual(['keep-note']);
  });
  it('rejects browsers that silently ignore response header conditions', async () => {
    test.unsupported(); expect((await set(test, true)).ok).toBe(false);
    expect(test.store[DEFAULT_PDF_READER_KEY]).toBe(false);
    expect(test.dynamic.size).toBe(0); expect(test.session.size).toBe(0);
  });
  it('keeps routing disabled if saving fails', async () => {
    test.failStorage(); expect((await set(test, true)).ok).toBe(false); expect(test.dynamic.size).toBe(0);
  });
  it('rolls back the saved preference when rules fail to install', async () => {
    test.failRules(); expect((await set(test, true)).ok).toBe(false);
    expect(test.store[DEFAULT_PDF_READER_KEY]).toBe(false); expect(test.dynamic.size).toBe(0);
  });
  it('serializes competing settings windows', async () => {
    await Promise.all([set(test, true), set(test, false), set(test, true), set(test, false)]);
    expect(test.store[DEFAULT_PDF_READER_KEY]).toBe(false); expect(test.dynamic.size).toBe(0);
  });
  it('deactivates after host permission is removed', async () => {
    await set(test, true); test.removeHost();
    expect((await test.send({ type: 'PI_PDF_READER_STATUS' })).data.active).toBe(false);
    // In Chromium revoked host permission also prevents the existing rules from matching.
  });
  it('rejects page senders, invalid messages and dangerous source URLs', async () => {
    expect((await test.send({ type: 'PI_PDF_READER_SET', enabled: true }, 'https://example.com')).ok).toBe(false);
    expect((await test.send({ type: 'PI_PDF_READER_SET', enabled: 'yes' })).ok).toBe(false);
    expect((await test.send({ type: 'PI_PDF_READER_NATIVE', url: 'javascript:alert(1)' }, 'chrome-extension://pi/pdf.html')).ok).toBe(false);
    expect(test.api.tabs.create).not.toHaveBeenCalled();
  });
  it('opens the original URL in a separate bypass tab and cleans up when closed', async () => {
    await set(test, true);
    const url = 'https://example.com/a.pdf?name=a%26b&x=1#page=8';
    expect((await test.send({ type: 'PI_PDF_READER_NATIVE', url }, 'chrome-extension://pi/pdf.html?url=other')).ok).toBe(true);
    expect(test.api.tabs.update).toHaveBeenCalledWith(42, { url, active: true });
    expect(test.api.tabs.update).not.toHaveBeenCalledWith(3, expect.anything());
    expect([...test.session.values()].some(rule => rule.condition.tabIds?.includes(42))).toBe(true);
    test.closeTab(42); await test.send({ type: 'PI_PDF_READER_STATUS' }); expect(test.session.size).toBe(0);
  });
  it('does not redirect local PDFs without the separate browser file switch', async () => {
    await set(test, true); test.navigateFile(); await test.send({ type: 'PI_PDF_READER_STATUS' });
    expect(test.api.tabs.update).not.toHaveBeenCalled();
  });
  it('redirects an authorized local PDF with its page fragment intact', async () => {
    test.api.extension.isAllowedFileSchemeAccess.mockResolvedValue(true);
    await set(test, true); test.navigateFile(); await test.send({ type: 'PI_PDF_READER_STATUS' });
    expect(test.api.tabs.update).toHaveBeenCalledWith(3, { url: 'chrome-extension://pi/pdf.html?url=file%3A%2F%2F%2FC%3A%2Fpaper.PDF%23page%3D2' });
  });
  it('leaves stale, embedded and explicitly bypassed local navigations alone', async () => {
    test.api.extension.isAllowedFileSchemeAccess.mockResolvedValue(true); await set(test, true);
    test.navigateFile('file:///C:/other.pdf'); test.navigateFile(undefined, 1);
    test.session.set(72003, nativePdfBypassRule(3)); test.navigateFile();
    await test.send({ type: 'PI_PDF_READER_STATUS' }); expect(test.api.tabs.update).not.toHaveBeenCalled();
  });
});
