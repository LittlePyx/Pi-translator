import {ARTICLE_FIXTURE_URL, context, expect, extensionId, installEdgeExtensionHooks, mockControl, OVERLEAF_FIXTURE_URL, page, selectElementText, test, textRequests} from './support/edge-extension-fixture';

installEdgeExtensionHooks();

test('quietly hides confident target-language selections without requesting translation', async ({}, info) => {
  const worker = context.serviceWorkers()[0]!;
  const original = await worker.evaluate(async () => (await (globalThis as any).chrome.storage.local.get('extensionSettings')).extensionSettings);
  const caller = await context.newPage();
  try {
    await worker.evaluate(async () => {
      const store = (globalThis as any).chrome.storage.local;
      const settings = (await store.get('extensionSettings')).extensionSettings;
      await store.set({extensionSettings: {...settings, targetLanguage: 'zh-CN', hideFloatingButtonForTargetLanguage: true, generalPageMode: 'allowlist', siteAllowlist: ['www.overleaf.com']}});
    });
    const fixtureUrl = ARTICLE_FIXTURE_URL;
    await page.goto(fixtureUrl);
    await caller.goto(`chrome-extension://${extensionId}/options.html`);
    const tabId = await caller.evaluate(async url => (await (globalThis as any).chrome.tabs.query({}))
      .find((tab: {url?: string}) => tab.url === url).id, fixtureUrl);
    await caller.evaluate(async tabId => (globalThis as any).chrome.scripting.executeScript({target: {tabId}, files: ['content-scripts/general.js']}), tabId);
    await page.evaluate(() => { const node = document.createElement('p'); node.id = 'passive-language-probe'; document.body.prepend(node); });
    const overlay = page.locator('#tex-selection-translator-root');
    const before = textRequests.length;
    for (const text of ['设置', '查看 PDF 文件', '这是 API 的使用说明']) {
      await page.locator('#passive-language-probe').evaluate(node => { node.textContent = 'A short English sentence'; });
      await selectElementText('#passive-language-probe');
      await expect(overlay.locator('.trigger')).toBeVisible();
      await page.locator('#passive-language-probe').evaluate((node, text) => { node.textContent = text; }, text);
      await selectElementText('#passive-language-probe');
      await expect(overlay.locator('.trigger')).toHaveCount(0);
    }
    await page.locator('#passive-language-probe').evaluate(node => { node.textContent = 'A short English sentence'; });
    await selectElementText('#passive-language-probe');
    await expect(overlay.locator('.trigger')).toBeVisible();
    const size = await overlay.locator('.trigger').boundingBox();
    expect(size?.width).toBeGreaterThanOrEqual(38);
    await overlay.locator('.trigger').screenshot({path: info.outputPath('selection-trigger.png')});
    expect(textRequests.length).toBe(before);
    await worker.evaluate(async () => {
      const store = (globalThis as any).chrome.storage.local;
      const settings = (await store.get('extensionSettings')).extensionSettings;
      await store.set({extensionSettings: {...settings, hideFloatingButtonForTargetLanguage: false}});
    });
    await page.reload();
    await page.evaluate(() => { const node = document.createElement('p'); node.id = 'passive-language-probe'; node.textContent = '设置'; document.body.prepend(node); });
    await caller.evaluate(async tabId => (globalThis as any).chrome.scripting.executeScript({target: {tabId}, files: ['content-scripts/general.js']}), tabId);
    await selectElementText('#passive-language-probe');
    await expect(overlay.locator('.trigger')).toBeVisible();
    expect(textRequests.length).toBe(before);
  } finally {
    await worker.evaluate(async settings => (globalThis as any).chrome.storage.local.set({extensionSettings: settings}), original);
    await caller.close();
    await page.goto(OVERLEAF_FIXTURE_URL);
  }
});

test('keeps a webpage translation alive across same-URL history updates and frame loading', async ({}, info) => {
  const caller = await context.newPage();
  try {
    await page.goto(ARTICLE_FIXTURE_URL);
    await caller.goto(`chrome-extension://${extensionId}/options.html`);
    const tabId = await caller.evaluate(async url => (await (globalThis as any).chrome.tabs.query({}))
      .find((tab: {url?: string}) => tab.url === url).id, ARTICLE_FIXTURE_URL);
    await caller.evaluate(async tabId => {
      const api = (globalThis as any).chrome;
      await api.scripting.executeScript({target: {tabId}, files: ['content-scripts/general.js']});
      await api.tabs.sendMessage(tabId, {type: 'OPEN_SIDEBAR'});
    }, tabId);
    await page.bringToFront();
    await page.route('https://frame.pi-test.invalid/embedded-frame-probe', route => route.fulfill({
      contentType: 'text/html', body: '<p>Embedded interactive example</p>',
    }));
    await page.evaluate(async () => {
      const frame = document.createElement('iframe');
      frame.id = 'live-widget-frame';
      const loaded = new Promise<void>(resolve => { frame.onload = () => resolve(); });
      frame.src = 'about:blank'; document.body.append(frame); await loaded;
    });
    const started = new Promise<void>(resolve => { mockControl.interactiveRequestStarted = resolve; });
    mockControl.heldInteractiveRequestGate = new Promise<void>(resolve => { mockControl.releaseHeldInteractiveRequest = resolve; });
    mockControl.holdNextInteractiveRequest = true;
    await selectElementText('#article-intro');
    await started;
    const before = textRequests.length;
    await page.evaluate(async () => {
      const frame = document.querySelector<HTMLIFrameElement>('#live-widget-frame')!;
      const loaded = new Promise<void>(resolve => { frame.onload = () => resolve(); });
      frame.src = 'https://frame.pi-test.invalid/embedded-frame-probe';
      await loaded;
      history.replaceState(history.state, '', location.href);
    });
    await page.waitForTimeout(300);
    await page.screenshot({path: info.outputPath('frame-loaded-during-translation.png')});
    const overlay = page.locator('#tex-selection-translator-root');
    await expect(overlay.locator('.error')).toHaveCount(0);
    mockControl.releaseHeldInteractiveRequest?.();
    await expect(overlay.locator('.body')).toHaveText('一致的学术翻译能够提升研究论文的可读性。');
    expect(textRequests.length).toBe(before);
  } finally {
    mockControl.releaseHeldInteractiveRequest?.();
    await page.unroute('https://frame.pi-test.invalid/embedded-frame-probe');
    await caller.close();
    await page.goto(OVERLEAF_FIXTURE_URL);
  }
});

test('still cancels a previous webpage request after a same-URL top-level reload', async () => {
  const caller = await context.newPage();
  try {
    await page.goto(ARTICLE_FIXTURE_URL);
    await caller.goto(`chrome-extension://${extensionId}/options.html`);
    const tabId = await caller.evaluate(async url => (await (globalThis as any).chrome.tabs.query({}))
      .find((tab: {url?: string}) => tab.url === url).id, ARTICLE_FIXTURE_URL);
    const readHistory = () => caller.evaluate(async tabId => {
      const api = (globalThis as any).chrome;
      return (await api.storage.session.get('translationHistoryByTab')).translationHistoryByTab?.[String(tabId)] ?? [];
    }, tabId);
    const historyBefore = await readHistory();
    await caller.evaluate(async tabId => {
      const api = (globalThis as any).chrome;
      await api.scripting.executeScript({target: {tabId}, files: ['content-scripts/general.js']});
      await api.tabs.sendMessage(tabId, {type: 'OPEN_SIDEBAR'});
    }, tabId);
    await page.bringToFront();
    await page.locator('#article-intro').evaluate(element => {
      element.textContent = 'Bilingual reading should preserve the original article after a full reload.';
    });
    const started = new Promise<void>(resolve => { mockControl.interactiveRequestStarted = resolve; });
    mockControl.heldInteractiveRequestGate = new Promise<void>(resolve => { mockControl.releaseHeldInteractiveRequest = resolve; });
    mockControl.holdNextInteractiveRequest = true;
    await selectElementText('#article-intro');
    await started;
    await page.reload();
    mockControl.releaseHeldInteractiveRequest?.();
    await expect.poll(readHistory).toEqual(historyBefore);
    await page.waitForTimeout(400);
    expect(await readHistory()).toEqual(historyBefore);
  } finally {
    mockControl.releaseHeldInteractiveRequest?.();
    await caller.close();
    await page.goto(OVERLEAF_FIXTURE_URL);
  }
});

test('formula copy stays inside the result and follows the current expression in all three reading surfaces', async ({}, info) => {
  // Use a local response and intercept both clipboard implementations. A
  // visible toolbar can still be behind the surface or ignore pointer events.
  const apiUrl = 'https://www.overleaf.com/pi-translator-e2e-api/**';
  const translation = '设 $v$ 为当前节点的值，$L,R$ 为其子节点返回的最大向下路径和。你返回的值为：\n\n$$D(v) = \\max(v,v+L,v+R)$$';
  let requests = 0;
  const respond = async (route: import('@playwright/test').Route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    requests++;
    const content = JSON.stringify({translation, detectedLanguage:'en', warnings:[]});
    await route.fulfill({json:{choices:[{message:{content}}]}});
  };
  const panel = await context.newPage();
  const overlay = page.locator('#tex-selection-translator-root');
  const bar = overlay.locator('.pi-formula-copy-bar');
  const latex = bar.locator('[data-formula-copy="latex"]');
  const mathml = bar.locator('[data-formula-copy="mathml"]');
  const first = overlay.locator('.pi-math-inline').first();
  const block = overlay.locator('.pi-math-display').first();
  const originalSize = page.viewportSize();
  const worker = context.serviceWorkers()[0]!;
  const previous = await worker.evaluate(async () => (await (globalThis as any).chrome.storage.local.get('extensionSettings')).extensionSettings);
  try {
    await worker.evaluate(async settings => {
      await (globalThis as any).chrome.storage.local.set({extensionSettings:{
        ...settings, generalPageMode:'allowlist', siteAllowlist:['www.overleaf.com'],
      }});
    },previous);
    await context.route(apiUrl,respond);
    await page.setViewportSize({width:1050,height:730});
    await page.goto(ARTICLE_FIXTURE_URL);
    await panel.goto('chrome-extension://' + extensionId + '/options.html');
    await panel.evaluate(async url => {
      const api = (globalThis as any).chrome;
      const tabId = (await api.tabs.query({url}))[0].id;
      await api.scripting.executeScript({target:{tabId},files:['content-scripts/general.js']});
      await api.scripting.executeScript({target:{tabId},func:() => {
        Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
          writeText:async (text:string) => {document.documentElement.dataset.copiedFormula = text;},
        }});
      }});
    },ARTICLE_FIXTURE_URL);
    await page.bringToFront();
    await page.locator('#article-intro').evaluate(el => {
      el.textContent = 'Let v be the node value. L and R are the maximum downward path sums of its children. Return the greater of v, v + L, and v + R.';
    });
    await selectElementText('#article-intro');
    await overlay.locator('.trigger').click();
    await expect(first.locator('math')).toBeVisible();
    await expect(block.locator('math')).toBeVisible();
    expect(requests).toBe(1);
    const before = requests;
    const verify = async (formula: import('@playwright/test').Locator) => {
      await formula.hover();
      await expect(formula).toHaveAttribute('data-pi-formula-hover','true');
      await expect(bar).toBeVisible();
      await expect.poll(async () => overlay.evaluate(host => {
        const root = host.shadowRoot!;
        const panel = root.querySelector('.surface')!.getBoundingClientRect();
        const target = root.querySelector('[data-pi-formula-hover]')!.getBoundingClientRect();
        const box = root.querySelector('.pi-formula-copy-bar')!.getBoundingClientRect();
        return box.left >= panel.left && box.right <= panel.right &&
          box.top >= panel.top && box.bottom <= panel.bottom &&
          (box.bottom <= target.top || box.top >= target.bottom) &&
          [...root.querySelectorAll('.pi-formula-copy-btn')].every(button => {
            const b = button.getBoundingClientRect();
            return button.contains(root.elementFromPoint(b.left + b.width / 2,b.top + b.height / 2));
          });
      })).toBe(true);
    };
    await verify(first);
    await overlay.locator('.surface.card').screenshot({path:info.outputPath('hover-formula.png')});
    const target = (await first.boundingBox())!;
    const toolbar = (await bar.boundingBox())!;
    const over = toolbar.y < target.y;
    await page.mouse.move(target.x + target.width / 2, over ? target.y - 3 : target.y + target.height + 3);
    await page.waitForTimeout(250);
    await expect(bar).toBeVisible();
    await latex.click();
    await expect(page.locator('html')).toHaveAttribute('data-copied-formula','v');
    await expect(latex).toHaveText('已复制');
    await mathml.click();
    await expect(page.locator('html')).toHaveAttribute('data-copied-formula',/<math.*>v</);
    await expect(latex).toHaveText('复制 LaTeX');
    await verify(block);
    await expect(mathml).toHaveText('复制 MathML');
    await latex.click();
    await expect(page.locator('html')).toHaveAttribute('data-copied-formula',/D\(v\).*max/);
    await page.mouse.move(1,1);
    await expect(bar).toHaveCount(0);
    await overlay.locator('.pin-action').click();
    await expect(overlay.locator('.surface.sidebar')).toBeVisible();
    await verify(first);
    await latex.click();
    await expect(page.locator('html')).toHaveAttribute('data-copied-formula','v');
    await page.mouse.move(1,1);
    await expect(bar).toHaveCount(0);
    await overlay.locator('.sidebar-switch-action').click();
    await panel.setViewportSize({width:312,height:685});
    await panel.goto('chrome-extension://' + extensionId + '/sidepanel.html');
    await page.bringToFront();
    await panel.evaluate(() => {
      Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
        writeText:async (text:string) => {document.documentElement.dataset.copiedFormula = text;},
      }});
    });
    const nativeMath = panel.locator('#translation-text .pi-math-inline').first();
    await expect(nativeMath.locator('math')).toBeVisible();
    await nativeMath.hover();
    const nativeBar = panel.locator('.pi-formula-copy-bar');
    await expect(nativeBar).toBeVisible();
    const bounds = (await nativeBar.boundingBox())!;
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(312);
    await nativeBar.locator('[data-formula-copy="latex"]').click();
    await expect(panel.locator('html')).toHaveAttribute('data-copied-formula','v');
    expect(requests).toBe(before);
  } finally {
    await worker.evaluate(async settings => (globalThis as any).chrome.storage.local.set({extensionSettings:settings}),previous);
    await context.unroute(apiUrl,respond);
    await panel.close();
    if (originalSize) await page.setViewportSize(originalSize);
    await page.goto(OVERLEAF_FIXTURE_URL);
  }
});
