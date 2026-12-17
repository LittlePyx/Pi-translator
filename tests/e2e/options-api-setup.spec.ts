import { offlineBrowserArgs } from './support/offline-network';
import { chromium, expect, test, type BrowserContext, type Page } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const EDGE_EXECUTABLE =
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

let context: BrowserContext;
let options: Page;
let userDataDirectory: string;
let extensionId: string;

interface TestChromeStorageArea {
  get(key: string): Promise<Record<string, Record<string, unknown>>>;
  set(values: Record<string, unknown>): Promise<void>;
}

interface TestChromeApi {
  storage: {
    local: TestChromeStorageArea;
    session: Pick<TestChromeStorageArea, 'set'>;
  };
}

async function openExtensionPage(page: Page, url: string): Promise<void> {
  try {
    await page.goto(url);
  } catch (error) {
    const interruptedBySamePage = error instanceof Error &&
      error.message.includes('interrupted by another navigation') &&
      page.url() === url;
    if (!interruptedBySamePage) throw error;
    await page.waitForLoadState('load');
  }
}

test.beforeAll(async () => {
  userDataDirectory = await mkdtemp(path.join(tmpdir(), 'pi-translator-options-e2e-'));
  const extensionPath = path.resolve(process.env.PI_E2E_EXTENSION_PATH??'.output/edge-mv3');
  context = await chromium.launchPersistentContext(userDataDirectory, {
    executablePath: EDGE_EXECUTABLE,
    headless: process.env.PI_E2E_HEADLESS === '1',
    args: [
      ...offlineBrowserArgs,
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
      '--no-first-run',
      '--no-default-browser-check',
    ],
  });
  let serviceWorker = context.serviceWorkers()[0];
  if (!serviceWorker) serviceWorker = await context.waitForEvent('serviceworker');
  await serviceWorker.evaluate(async () => {
    await (globalThis as any).chrome.storage.local.set({ uiLanguagePreference: 'zh-CN' });
  });
  extensionId = new URL(serviceWorker.url()).host;
  options = context.pages()[0] ?? await context.newPage();
  await openExtensionPage(options, `chrome-extension://${extensionId}/options.html`);
  const onboardingDialog = options.locator('#onboarding-dialog');
  if (await onboardingDialog.isVisible()) {
    await options.locator('#onboarding-skip').click();
    await expect(onboardingDialog).not.toBeVisible();
    await expect(options.locator('#status')).toContainText('已进入完整设置');
  }
  await options.evaluate(async () => {
    const extensionChrome = (
      globalThis as typeof globalThis & { chrome: TestChromeApi }
    ).chrome;
    const stored = await extensionChrome.storage.local.get('extensionSettings');
    await extensionChrome.storage.local.set({
      extensionSettings: {
        ...(stored.extensionSettings ?? {}),
        apiProfiles: [{
          id: 'text-api',
          name: 'DeepSeek 文字翻译',
          apiBaseUrl: 'https://api.deepseek.com',
          model: 'deepseek-chat',
        }],
        activeApiProfileId: 'text-api',
        visionApiProfileId: '',
        visionModel: '',
        apiBaseUrl: 'https://api.deepseek.com',
        model: 'deepseek-chat',
        onboardingCompleted: true,
      },
    });
    await extensionChrome.storage.session.set({
      apiKeysByProfile: { 'text-api': 'e2e-key' },
    });
  });
  await options.reload();
  await expect(options.locator('#nav-profile-name')).toHaveText('DeepSeek 文字翻译');
  await expect(options.locator('#api-profile')).toHaveValue('text-api');
});

test.afterAll(async () => {
  await context?.close();
  if (userDataDirectory) await rm(userDataDirectory, { recursive: true, force: true });
});

test('makes API setup the only primary popup action without changing saved work',async()=>{
  const worker=context.serviceWorkers()[0]!;
  const before=await worker.evaluate(async()=>({local:await (globalThis as any).chrome.storage.local.get(null),keys:await (globalThis as any).chrome.storage.session.get('apiKeysByProfile')}));
  const popup=await context.newPage();let settings:Page|undefined;
  try{
    await worker.evaluate(()=>(globalThis as any).chrome.storage.session.remove('apiKeysByProfile'));
    await popup.goto(`chrome-extension://${extensionId}/popup.html`);
    await expect(popup.locator('#quick-actions')).toHaveAttribute('data-primary','setup');
    const setup=popup.locator('#popup-setup-primary');
    await expect(setup).toHaveText('配置翻译 API');
    await expect(popup.locator('#popup-service-details')).not.toHaveAttribute('open', '');
    const search = popup.locator('#quick-lookup-input');
    expect((await setup.boundingBox())!.y).toBeLessThan((await search.boundingBox())!.y);
    await search.fill('compiler');
    await expect(popup.locator('#quick-lookup-result')).toContainText('编译器');
    await expect(popup.locator('#quick-lookup-result')).not.toContainText('AI 精译');
    await search.press('Enter');
    await expect(popup.locator('#quick-lookup-result')).not.toHaveAttribute('aria-busy','true');
    await expect(popup.locator('#quick-lookup-result')).not.toContainText('配置 API');
    await expect(popup.locator('#quick-lookup-result')).not.toContainText('未配置');
    await expect(popup.locator('.primary-action')).toHaveCount(1);
    await expect(popup.locator('#quick-actions > button')).toHaveCount(1);
    await expect(popup.locator('#readiness-issues')).not.toContainText('配置翻译 API');
    await popup.locator('#popup-more-actions > summary').click();
    await expect(popup.locator('#open-pdf')).toBeVisible();
    await expect(popup.locator('#open-settings')).toBeVisible();
    const opened=context.waitForEvent('page');await setup.click();settings=await opened;
    await expect(settings.locator('#api-key')).toBeFocused();
    expect(await worker.evaluate(()=>(globalThis as any).chrome.storage.local.get(null))).toEqual(before.local);
  }finally{
    await worker.evaluate(keys=>(globalThis as any).chrome.storage.session.set(keys),before.keys);
    await popup.close().catch(()=>{});await settings?.close();
  }
});

test('offers a focused Qwen setup without replacing the text API', async () => {
  await expect(options.getByRole('heading', { name: '翻译服务' })).toBeVisible();
  await expect(options.locator('#vision-setup-status')).toContainText('不影响普通文字翻译');
  await expect(options.locator('#api-preset option[value="qwen"]')).not.toContainText('图像翻译推荐');

  await expect(options.locator('#setup-qwen')).toBeHidden();
  await options.locator('#vision-setup-details > summary').click();
  await options.locator('#setup-qwen').click();

  await expect(options.locator('#api-preset')).toHaveValue('qwen');
  await expect(options.locator('#api-base-url')).toHaveValue(
    'https://dashscope.aliyuncs.com/compatible-mode/v1',
  );
  await expect(options.locator('#model')).toHaveValue('qwen3.7-plus');
  await expect(options.locator('#api-key')).toBeFocused();
  await expect(options.locator('#status')).toContainText('文字翻译仍使用“DeepSeek 文字翻译”');
  await expect(options.locator('#vision-setup-status')).toContainText('连接成功后会自动用于图像翻译');
  await expect(options.locator('#back-to-text-profile')).toBeVisible();

  await options.locator('#back-to-text-profile').click();
  await expect(options.locator('#api-profile')).toHaveValue('text-api');
  await expect(options.locator('#api-profile option')).toHaveCount(2);
  await expect(options.locator('#status')).toContainText('已返回文字 API“DeepSeek 文字翻译”');

  const activeTextProfile = await options.evaluate(async () => {
    const extensionChrome = (
      globalThis as typeof globalThis & { chrome: TestChromeApi }
    ).chrome;
    const stored = await extensionChrome.storage.local.get('extensionSettings');
    return stored.extensionSettings?.activeApiProfileId;
  });
  expect(activeTextProfile).toBe('text-api');
});

test('keeps API readiness compact and deep-links the exact setting', async () => {
  const popup = await context.newPage();
  let focusedOptions: Page | undefined;
  try {
    await popup.goto(`chrome-extension://${extensionId}/popup.html`);
    const statusRow = popup.locator('.capability-status');
    const textStatus = popup.locator('#text-api-status');
    const visionStatus = popup.locator('#vision-api-status');

    await expect(statusRow).toBeHidden();
    await expect(textStatus).toContainText('文字翻译');
    await expect(visionStatus).toContainText('图像翻译');
    await expect(visionStatus).toContainText('按需配置');
    expect(await statusRow.locator('.capability-item').count()).toBe(2);
    expect(await statusRow.evaluate((element) => element.getBoundingClientRect().height))
      .toBeLessThan(32);
    expect(await textStatus.evaluate((element) => getComputedStyle(element).borderRadius))
      .toBe('0px');

    await expect(popup.locator('#site-control')).toBeHidden();
    await expect(popup.locator('#pause-site'))
      .toHaveAttribute('aria-describedby', 'site-pause-help');

    const readinessPanel = popup.locator('#readiness-panel');
    await expect(readinessPanel).toHaveAttribute('data-state', 'issue');
    await expect(readinessPanel).not.toHaveAttribute('aria-busy', 'true');
    await expect(popup.locator('#readiness-title')).toContainText('还需处理');
    await expect(popup.locator('#readiness-issues'))
      .toContainText('还需允许 Pi Translator 访问当前 API 域名');
    const authorizeApi = popup.locator('#popup-setup-primary');
    await expect(authorizeApi).toHaveText('授权接口');
    await expect(authorizeApi).toBeVisible();
    expect(await authorizeApi.evaluate((element) => getComputedStyle(element).borderRadius))
      .not.toBe('0px');

    const quickActions = popup.locator('#quick-actions');
    await expect(quickActions).toHaveAttribute('data-primary', 'setup');
    await expect(quickActions).not.toHaveAttribute('aria-busy', 'true');
    await expect(quickActions.locator('button').first()).toHaveAttribute('id', 'popup-setup-primary');
    await expect(popup.locator('#open-sidebar')).toBeHidden();
    await expect(popup.locator('#open-pdf')).not.toHaveClass(/primary-action/);
    await expect(authorizeApi).toHaveClass(/primary-action/);
    await expect(popup.locator('#open-settings')).toHaveClass(/settings-icon/);
    await expect(popup.locator('#page-context')).toContainText('普通网页');
    const actionLayout = await quickActions.evaluate((actions) => {
      const primary = actions.querySelector<HTMLElement>('.primary-action');
      const utility = document.querySelector<HTMLElement>('#open-settings');
      if (!primary || !utility) return undefined;
      const primaryRect = primary.getBoundingClientRect();
      const utilityRect = utility.getBoundingClientRect();
      return {
        actionsScrollWidth: actions.scrollWidth,
        actionsWidth: actions.getBoundingClientRect().width,
        primaryWidth: primaryRect.width,
        primaryBottom: primaryRect.bottom,
        utilityTop: utilityRect.top,
        utilityWidth: utilityRect.width,
      };
    });
    expect(actionLayout).toBeDefined();
    expect(actionLayout!.actionsScrollWidth).toBeLessThanOrEqual(actionLayout!.actionsWidth + 1);
    expect(actionLayout!.primaryWidth).toBeGreaterThanOrEqual(actionLayout!.actionsWidth - 1);
    expect(actionLayout!.utilityTop).toBeLessThan(actionLayout!.primaryBottom);
    expect(actionLayout!.utilityWidth).toBeLessThan(actionLayout!.actionsWidth / 2);

    await popup.emulateMedia({ reducedMotion: 'reduce' });
    const loadingLayout = await quickActions.evaluate((actions) => {
      const loadedHeight = actions.getBoundingClientRect().height;
      actions.dataset.primary = 'loading';
      actions.setAttribute('aria-busy', 'true');
      const loadingHeight = actions.getBoundingClientRect().height;
      const firstButton = actions.querySelector<HTMLElement>('button');
      const skeleton = getComputedStyle(actions, '::before');
      return {
        loadedHeight,
        loadingHeight,
        buttonVisibility: firstButton ? getComputedStyle(firstButton).visibility : undefined,
        animationName: skeleton.animationName,
      };
    });
    expect(Math.abs(loadingLayout.loadedHeight - loadingLayout.loadingHeight)).toBeLessThan(1);
    expect(loadingLayout.buttonVisibility).toBe('hidden');
    expect(loadingLayout.animationName).toBe('none');

    await quickActions.evaluate(actions=>{actions.dataset.primary='setup';actions.removeAttribute('aria-busy')});
    const optionsPromise = context.waitForEvent('page');
    await authorizeApi.click();
    focusedOptions = await optionsPromise;
    await focusedOptions.waitForLoadState('domcontentloaded');
    await expect(focusedOptions.locator('#connection-advanced')).toHaveAttribute('open', '');
    await expect(focusedOptions.locator('#test-connection')).toBeFocused();
  } finally {
    if (focusedOptions && !focusedOptions.isClosed()) await focusedOptions.close();
    if (!popup.isClosed()) await popup.close();
  }
});

test('summarizes and clears explicitly retained translations without identifying documents', async () => {
  await options.evaluate(async () => {
    const extensionChrome = (
      globalThis as typeof globalThis & { chrome: TestChromeApi }
    ).chrome;
    await extensionChrome.storage.local.set({
      bilingualPageRetainedV1: [{
        pageKey: 'page-web1',
        targetLanguage: 'zh-CN',
        sourceLanguage: 'auto',
        style: 'general',
        contentMode: 'auto',
        documentSignatures: ['block-web1'],
        excludedSignatures: [],
        displayMode: 'bilingual',
        translationsHidden: false,
        controlCollapsed: false,
        activity: 'stopped',
        blocks: [{ signature: 'block-web1', translatedText: '网页保留译文', hidden: false }],
        updatedAt: 100,
        behaviorKey: 'behavior-web1',
      }],
      pdfDocumentTranslationRetainedV1: [{
        documentKey: 'pdf-file1',
        targetLanguage: 'zh-CN',
        sourceLanguage: 'auto',
        style: 'academic',
        contentMode: 'auto',
        documentSignatures: ['block-pdf1'],
        activity: 'complete',
        blocks: [{ signature: 'block-pdf1', translatedText: 'PDF 保留译文' }],
        updatedAt: 200,
        behaviorKey: 'behavior-pdf1',
      }],
    });
  });
  await options.setViewportSize({ width: 390, height: 760 });
  await openExtensionPage(
    options,
    `chrome-extension://${extensionId}/options.html?focus=storage#storage`,
  );

  await expect(options.locator('#settings-storage')).toBeVisible();
  await expect(options.locator('#retained-library-search')).toBeFocused();
  await expect(options.locator('#retained-storage-documents')).toHaveText('2 份');
  await options.locator('#library-storage-tools > summary').click();
  await expect(options.locator('#retained-web-storage-status')).toContainText('1/6 份最近');
  await expect(options.locator('#retained-pdf-storage-status')).toContainText('1/6 份最近');
  await expect(options.locator('#retained-storage-bytes')).not.toHaveText('0 B');
  await expect(options.locator('#settings-storage')).not.toContainText('page-web1');
  await expect(options.locator('#settings-storage')).not.toContainText('pdf-file1');
  const overflow = await options.locator('#settings-storage').evaluate((section) => ({
    scrollWidth: section.scrollWidth,
    clientWidth: section.clientWidth,
  }));
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);

  await options.locator('#clear-retained-web').click();
  await expect(options.locator('#retained-web-storage-status')).toHaveText('未保留任何译文');
  await expect(options.locator('#retained-storage-documents')).toHaveText('1 份');
  const afterWebClear = await options.evaluate(async () => {
    const extensionChrome = (
      globalThis as typeof globalThis & { chrome: TestChromeApi }
    ).chrome;
    return Promise.all([
      extensionChrome.storage.local.get('bilingualPageRetainedV1'),
      extensionChrome.storage.local.get('pdfDocumentTranslationRetainedV1'),
    ]);
  });
  expect(afterWebClear[0].bilingualPageRetainedV1).toBeUndefined();
  expect(afterWebClear[1].pdfDocumentTranslationRetainedV1).toBeDefined();

  const clearAll = options.locator('#clear-all-retained-storage');
  await clearAll.click();
  await expect(clearAll).toHaveText('再次点击，确认清除全部');
  await expect(options.locator('#retained-storage-action-status')).toContainText(
    '不会删除设置、API Key 或术语表',
  );
  await clearAll.click();
  await expect(options.locator('#retained-storage-documents')).toHaveText('0 份');
  await expect(options.locator('#retained-storage-action-status')).toContainText(
    '所有保留的全文译文已从本机清除',
  );

  await options.setViewportSize({ width: 1280, height: 800 });
  await openExtensionPage(options, `chrome-extension://${extensionId}/options.html#connection`);
});

test('keeps neutral dark surfaces and distinct primary actions on hover and keyboard focus', async () => {
  await options.emulateMedia({ colorScheme: 'dark' });
  await options.reload();

  const backgroundAfter = async (
    selector: string,
    interaction: 'hover' | 'focus',
  ): Promise<string> => {
    const target = options.locator(selector);
    if (interaction === 'hover') await target.hover();
    else await target.focus();
    return target.evaluate((element) => getComputedStyle(element).backgroundColor);
  };

  await expect.poll(() => backgroundAfter('#api-preset', 'hover'))
    .toBe('rgb(34, 34, 34)');
  await expect.poll(() => backgroundAfter('#refresh-models', 'focus'))
    .toBe('rgb(237, 237, 237)');
  await expect.poll(() => backgroundAfter(
    '.settings-nav-item[data-settings-target="translation"]',
    'hover',
  )).toBe('rgb(44, 44, 44)');
  await options.locator('#connection-more > summary').click();
  await expect.poll(() => backgroundAfter('#connection-advanced > summary', 'hover'))
    .toBe('rgb(44, 44, 44)');

  await options.emulateMedia({ colorScheme: 'light' });
});

test('opens the PDF reader from an empty document library without starting translation', async ({}, testInfo) => {
  await options.evaluate(async () => {
    await (globalThis as typeof globalThis & {chrome: TestChromeApi}).chrome.storage.local.set({
      pdfDocumentTranslationRetainedV1: [], bilingualPageRetainedV1: [],
    });
  });
  await options.reload();
  await options.locator('[data-settings-target="storage"]').click();
  await expect(options.locator('#retained-document-library .library-empty')).toContainText('打开 PDF 后可在这里继续阅读');
  await options.screenshot({path: testInfo.outputPath('first-use-library.png')});
  const opening = context.waitForEvent('page');
  await options.getByRole('button', {name: '打开 PDF', exact: true}).click();
  const reader = await opening;
  try {
    await expect(reader).toHaveURL(`chrome-extension://${extensionId}/pdf.html`);
    await expect(reader.locator('#empty-state')).toBeVisible();
    await expect(reader.locator('#pdf-document-translation')).toBeHidden();
  } finally {await reader.close();}
});
