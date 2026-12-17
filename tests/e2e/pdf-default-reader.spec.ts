import { offlineBrowserArgs } from './support/offline-network';
import { createServer, type Server } from 'node:http';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { BROWSER_EXECUTABLE, TARGET_E2E_BROWSER, context, extensionId, expect, installEdgeExtensionHooks, test, createMultiPageTextPdf, textRequests, visionRequests } from './support/edge-extension-fixture';
import { openSettingsSection } from './support/settings-navigation';

installEdgeExtensionHooks();

test('keeps the PDF preference off on denied authorization and preserves API drafts', async ({}, info) => {
  const options = await context.newPage();
  try {
    await options.addInitScript(() => {
      (globalThis as any).chrome.permissions.request = async () => false;
    });
    await options.goto(`chrome-extension://${extensionId}/options.html`);
    await expect(options.locator('#api-profile option')).not.toHaveCount(0);
    await options.locator('#api-key').fill('unsaved-pdf-draft');
    await options.locator('#model').fill('unsaved-pdf-model');
    const stored = await options.evaluate(() => (globalThis as any).chrome.storage.local.get(null));
    const calls = textRequests.length + visionRequests.length;
    await openSettingsSection(options, 'results');
    const toggle = options.locator('#default-pdf-reader');
    await expect(toggle).toBeEnabled(); await expect(toggle).not.toBeChecked();
    await toggle.click(); await expect(toggle).not.toBeChecked();
    await expect(options.locator('#default-pdf-status')).toContainText('未获授权');
    expect(await options.evaluate(() => (globalThis as any).chrome.storage.local.get(null))).toEqual(stored);
    await options.setViewportSize({ width: 360, height: 760 });
    for (const colorScheme of ['light', 'dark'] as const) {
      await options.emulateMedia({ colorScheme });
      await toggle.scrollIntoViewIfNeeded();
      expect(await options.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
      await options.screenshot({ path: info.outputPath(`settings-${colorScheme}.png`) });
    }
    await openSettingsSection(options, 'connection');
    await expect(options.locator('#api-key')).toHaveValue('unsaved-pdf-draft');
    await expect(options.locator('#model')).toHaveValue('unsaved-pdf-model');
    expect(textRequests.length + visionRequests.length).toBe(calls);
  } finally { await options.close({ runBeforeUnload: false }); }
});

test('routes real PDF responses and local files while preserving native escape, page and saved work', async ({}, info) => {
  test.setTimeout(150_000);
  const source = path.resolve(process.env.PI_E2E_EXTENSION_PATH ?? (TARGET_E2E_BROWSER === 'chrome' ? '.output/chrome-mv3' : '.output/edge-mv3'));
  const isolated = info.outputPath('preauthorized-extension');
  await mkdir(isolated, { recursive: true }); await cp(source, isolated, { recursive: true });
  const manifest = JSON.parse(await readFile(path.join(isolated, 'manifest.json'), 'utf8'));
  // Isolated harness preauthorizes the real DNR API; it does not automate a user's
  // native permission decision. The stock manifest/denial path is checked above.
  manifest.permissions.push('declarativeNetRequestWithHostAccess', 'webNavigation');
  manifest.optional_permissions = manifest.optional_permissions.filter((p: string) => !['declarativeNetRequestWithHostAccess', 'webNavigation'].includes(p));
  manifest.host_permissions.push('<all_urls>');
  await writeFile(path.join(isolated, 'manifest.json'), JSON.stringify(manifest));
  const pdf = createMultiPageTextPdf([{ text: 'Default PDF reader first page.' }, { text: 'Second page with a formula x = 2.' }]);
  const localFile = info.outputPath('local paper.PDF'); await writeFile(localFile, pdf);
  let server: Server | undefined;
  let browser: Awaited<ReturnType<typeof chromium.launchPersistentContext>> | undefined;
  const requests: string[] = [];
  // Keep the profile short: Chromium's Windows DNR rule store fails on long paths.
  const profile = await mkdtemp(path.join(tmpdir(), 'pi-pdf-default-'));
  try {
    server = createServer((req, res) => {
      const url = new URL(req.url!, 'http://localhost');
      if (url.pathname === '/html.pdf') { res.setHeader('Content-Type', 'text/html'); res.end('<h1>This is HTML, not a PDF</h1>'); return; }
      if (url.pathname === '/embedded') { res.setHeader('Content-Type', 'text/html'); res.end('<h1>Embedded document</h1><iframe src="/paper"></iframe>'); return; }
      if (url.pathname === '/post') { res.setHeader('Content-Type', 'text/html'); res.end('<form action="/post-result" method="post"><button>Submit</button></form>'); return; }
      res.setHeader('Content-Type', 'application/pdf');
      if (url.pathname === '/binary.pdf') res.setHeader('Content-Type', 'application/octet-stream');
      if (url.pathname === '/attachment') res.setHeader('Content-Disposition', 'attachment; filename=paper.pdf');
      if (url.pathname === '/cookie' && !req.headers.cookie?.includes('paper-access=yes')) { res.statusCode = 403; res.end(); return; }
      if (url.pathname === '/broken') { res.end('not a valid PDF'); return; }
      res.end(pdf);
    });
    await new Promise<void>(resolve => server!.listen(0, '127.0.0.1', resolve));
    const address = server.address(); if (!address || typeof address === 'string') throw new Error('No test server');
    const origin = `http://127.0.0.1:${address.port}`;
    const launch = () => chromium.launchPersistentContext(profile, {
      ...(BROWSER_EXECUTABLE ? { executablePath: BROWSER_EXECUTABLE } : {}),
      headless: process.env.PI_E2E_HEADLESS === '1', locale: 'zh-CN',
      args: [...offlineBrowserArgs, `--disable-extensions-except=${isolated}`, `--load-extension=${isolated}`, '--no-first-run', '--no-default-browser-check', '--allow-file-access-from-files'],
    });
    browser = await launch();
    let worker = browser.serviceWorkers()[0] ?? await browser.waitForEvent('serviceworker');
    const id = new URL(worker.url()).host;
    const control = await browser.newPage();
    await control.goto(`chrome-extension://${id}/options.html`);
    await expect(control.locator('#api-profile option')).not.toHaveCount(0);
    await expect(control.locator('#onboarding-dialog')).toBeVisible();
    await control.locator('#onboarding-skip').click(); await expect(control.locator('#onboarding-dialog')).toBeHidden();
    await worker.evaluate(() => (globalThis as any).chrome.storage.local.set({
      uiLanguagePreference: 'zh-CN', pdfReaderTestSentinel: { manual: 'kept', draft: 'kept' },
    }));
    const baseline = await worker.evaluate(() => (globalThis as any).chrome.storage.local.get('extensionSettings'));
    const otherSettings = await browser.newPage();
    await otherSettings.goto(`chrome-extension://${id}/options.html`);
    await expect(otherSettings.locator('#api-profile option')).not.toHaveCount(0);
    await otherSettings.locator('#api-key').fill('another-window-unsaved-key');
    await otherSettings.locator('#model').fill('another-window-unsaved-model');
    await openSettingsSection(otherSettings, 'results');
    await openSettingsSection(control, 'results');
    await control.locator('#default-pdf-reader').click();
    await expect(control.locator('#default-pdf-status')).toContainText('已开启');
    await expect(otherSettings.locator('#default-pdf-reader')).toBeChecked();
    await openSettingsSection(otherSettings, 'connection');
    await expect(otherSettings.locator('#api-key')).toHaveValue('another-window-unsaved-key');
    await expect(otherSettings.locator('#model')).toHaveValue('another-window-unsaved-model');
    const enabledResult = await control.evaluate(() => (globalThis as any).chrome.runtime.sendMessage({ type: 'PI_PDF_READER_STATUS' }));
    expect(enabledResult.ok, JSON.stringify(enabledResult)).toBe(true);
    expect(enabledResult).toMatchObject({ ok: true, data: { active: true } });
    browser.on('request', request => { if (/^https?:/.test(request.url())) requests.push(request.url()); });
    const reader = await browser.newPage();
    const sourceUrl = `${origin}/paper?name=A%26B&plus=a+b#page=2`;
    await reader.goto(sourceUrl).catch(error => { if (!String(error).includes('ERR_ABORTED')) throw error; });
    await expect(reader).toHaveURL(new RegExp(`chrome-extension://${id}/pdf.html`));
    expect(new URL(reader.url()).searchParams.get('url')).toBe(sourceUrl);
    await expect(reader.locator('.textLayer')).toHaveCount(2);
    await expect(reader.locator('#page-number')).toHaveValue('2');
    const piUrl = reader.url();
    // An unsaved note remains in the original window when opening the native reader.
    await reader.evaluate(() => { const draft = document.createElement('textarea'); draft.id = 'test-unsaved-draft'; draft.value = 'my unsaved note'; document.body.append(draft); });
    await reader.locator('#pdf-reader-menu > summary').click();
    const nativePagePromise = browser.waitForEvent('page');
    await reader.locator('#pdf-open-native').click();
    const native = await nativePagePromise; await native.waitForURL(`${origin}/paper?name=A%26B&plus=a+b#page=2`);
    await native.reload(); await expect(native).toHaveURL(sourceUrl);
    await expect(reader).toHaveURL(piUrl); await expect(reader.locator('#test-unsaved-draft')).toHaveValue('my unsaved note');
    await native.close();
    await expect.poll(() => worker.evaluate(async () => (await (globalThis as any).chrome.declarativeNetRequest.getSessionRules()).filter((r: any) => r.condition.tabIds).length)).toBe(0);
    await browser.addCookies([{ name: 'paper-access', value: 'yes', url: origin, sameSite: 'None', secure: false }]).catch(async () => {
      await browser!.addCookies([{ name: 'paper-access', value: 'yes', url: origin }]);
    });
    const cookie = await browser.newPage(); await cookie.goto(`${origin}/cookie`).catch(() => undefined);
    // Reading with credentials must either load or offer the native-reader escape.
    await expect(cookie).toHaveURL(new RegExp(`chrome-extension://${id}/pdf.html`));
    await expect(cookie.locator('.textLayer').or(cookie.locator('#notice button'))).not.toHaveCount(0);
    const broken = await browser.newPage(); await broken.goto(`${origin}/broken`).catch(() => undefined);
    await expect(broken.locator('#notice')).toContainText('用浏览器阅读器打开');
    const binary = await browser.newPage(); await binary.goto(`${origin}/binary.pdf`).catch(() => undefined);
    await expect(binary).toHaveURL(new RegExp(`chrome-extension://${id}/pdf.html`)); await expect(binary.locator('.textLayer')).toHaveCount(2);
    for (const route of ['/html.pdf', '/paper?access_token=one-use', '/embedded']) {
      const original = await browser.newPage(); await original.goto(origin + route); await expect(original).toHaveURL(origin + route); await original.close();
    }
    const downloadPage = await browser.newPage(); const download = downloadPage.waitForEvent('download');
    await downloadPage.goto(`${origin}/attachment`).catch(error => { if (!/download|ERR_ABORTED/i.test(String(error))) throw error; });
    expect((await download).suggestedFilename()).toBe('paper.pdf'); await downloadPage.close();
    const post = await browser.newPage(); await post.goto(`${origin}/post`); await post.getByRole('button', { name: 'Submit' }).click();
    await expect(post).toHaveURL(`${origin}/post-result`); await post.close();
    // The file rule must remain harmless without the separate browser file switch.
    const fileAccess = await worker.evaluate(() => (globalThis as any).chrome.extension.isAllowedFileSchemeAccess());
    const local = await browser.newPage();
    const { pathToFileURL } = await import('node:url');
    await local.goto(pathToFileURL(localFile).href + '#page=2').catch(() => undefined);
    if (fileAccess) {
      await expect(local).toHaveURL(new RegExp(`chrome-extension://${id}/pdf.html`)); await expect(local.locator('.textLayer')).toHaveCount(2);
      await local.locator('#pdf-reader-menu > summary').click();
      const nativeLocalPromise = browser.waitForEvent('page'); await local.locator('#pdf-open-native').click();
      const nativeLocal = await nativeLocalPromise; await nativeLocal.waitForURL(pathToFileURL(localFile).href + '#page=2');
      await nativeLocal.reload(); await expect(nativeLocal).toHaveURL(pathToFileURL(localFile).href + '#page=2');
      await expect(local).toHaveURL(new RegExp(`chrome-extension://${id}/pdf.html`)); await nativeLocal.close();
    }
    else { expect(local.url()).not.toContain('/pdf.html'); }
    expect(await worker.evaluate(() => (globalThis as any).chrome.storage.local.get('extensionSettings'))).toEqual(baseline);
    await reader.screenshot({ path: info.outputPath('reader-with-draft.png') });
    // Restart uses the same isolated profile and unmodified source URLs.
    await browser.close(); browser = await launch(); worker = browser.serviceWorkers()[0] ?? await browser.waitForEvent('serviceworker');
    const restarted = await browser.newPage(); await restarted.goto(`${origin}/paper`).catch(() => undefined);
    await expect(restarted).toHaveURL(new RegExp(`chrome-extension://${id}/pdf.html`)); await expect(restarted.locator('.textLayer')).toHaveCount(2);
    const settings = await browser.newPage(); await settings.goto(`chrome-extension://${id}/options.html#results`);
    await expect(settings.locator('#default-pdf-reader')).toBeChecked();
    await settings.locator('#default-pdf-reader').uncheck(); await expect(settings.locator('#default-pdf-status')).toContainText('已关闭');
    const original = await browser.newPage(); await original.goto(`${origin}/paper`); await expect(original).toHaveURL(`${origin}/paper`);
    expect((await settings.evaluate(() => (globalThis as any).chrome.storage.local.get('pdfReaderTestSentinel'))).pdfReaderTestSentinel).toEqual({ manual: 'kept', draft: 'kept' });
    expect(requests.filter(url => !url.startsWith(origin))).toEqual([]);
    await writeFile(info.outputPath('routing-evidence.json'), JSON.stringify({ sourceUrl, nativeUrlUnchanged: true, draftRetained: true, restart: true, disabled: true, fileAccess, nativeLocalBypass: fileAccess, preauthorizedHarness: true, modelCalls: 0 }, null, 2));
  } finally {
    await browser?.close(); if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
    if (path.dirname(path.resolve(profile)) !== path.resolve(tmpdir()) || !path.basename(profile).startsWith('pi-pdf-default-')) throw new Error('Unexpected test profile path');
    await rm(profile, { recursive: true, force: true });
  }
});
