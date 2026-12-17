import {
  ARTICLE_FIXTURE_URL, context, createLinkedPdf, expect, extensionId, installEdgeExtensionHooks, mockControl, page,
  replaceStoredApiKeys, selectElementText, test, textRequests, visionRequests,
} from './support/edge-extension-fixture';

installEdgeExtensionHooks({ offline: true });

const worker = () => context.serviceWorkers()[0]!;
const overlay = () => page.locator('#tex-selection-translator-root');

async function localPage(path: string, html: string, shortcut?: 'alt' | 'shift') {
  const url = 'https://www.overleaf.com/' + path;
  await page.route(url, route => route.fulfill({
    contentType: 'text/html; charset=utf-8',
    body: '<!doctype html><body style="padding:60px;font:16px/1.7 sans-serif">' + html + '</body>',
  }), { times: 1 });
  await page.goto(url);
  await page.bringToFront();
  if (shortcut) {
    await worker().evaluate(async ({ url, shortcut }) => {
      const api = (globalThis as any).chrome;
      const { extensionSettings } = await api.storage.local.get('extensionSettings');
      await api.storage.local.set({ extensionSettings: {
        ...extensionSettings, generalPageMode: 'allowlist', siteAllowlist: ['www.overleaf.com'],
        paragraphShortcut: shortcut,
      } });
      const [tab] = await api.tabs.query({ url });
      await api.scripting.executeScript({ target: { tabId: tab.id }, files: ['content-scripts/general.js'] });
    }, { url, shortcut });
  }
  await expect(overlay()).toHaveCount(1);
}

async function triggerSelection(selector: string) {
  const before = textRequests.length;
  await selectElementText(selector);
  await expect(overlay()).toHaveAttribute('data-pi-view', 'trigger');
  expect(textRequests).toHaveLength(before);
  await overlay().locator('.trigger').click();
}

async function openResultMenu() {
  await expect(overlay().locator('.body')).toBeVisible();
  const more = overlay().locator('details.more');
  await more.locator('summary').click();
  await expect(more).toHaveAttribute('open', '');
  return more;
}

async function expectDirection(before: number, language: string) {
  await expect.poll(() => textRequests.length).toBeGreaterThan(before);
  expect(JSON.stringify(textRequests[before])).toContain('to ' + language + '.');
  await expect(overlay().locator('.body')).toBeVisible();
}

test('Overleaf draft keeps its English direction through retry and respects a deliberate language switch', async () => {
  const prefs = await worker().evaluate(async () => {
    const store = (globalThis as any).chrome.storage.local;
    const { extensionSettings } = await store.get('extensionSettings');
    await store.set({ extensionSettings: { ...extensionSettings, contentMode: 'plain', style: 'general' } });
    return extensionSettings;
  });
  try {
    await localPage('project/pi-draft-english', '<div class="cm-editor"><div class="cm-content">' +
      '<p id="cn">本文提出了一种自适应图像采集方法，用于最小化 $x_i$ 对应的误差。</p></div></div>');
    const original = textRequests.length;
    await triggerSelection('#cn');
    await expectDirection(original, 'en');
    const menu = await openResultMenu();
    const language = menu.locator('select').last();
    expect.soft(await language.inputValue()).toBe('en');
    const first = textRequests.length;
    await menu.getByRole('button', { name: '重新翻译', exact: true }).click();
    await expectDirection(first, 'en');
    const request = JSON.stringify(textRequests[first]);
    expect(request).toContain('academic');
    expect(request).toMatch(/⟦[A-Z0-9]+_0001⟧/u);
    await openResultMenu();
    const change = textRequests.length;
    await language.selectOption('ja');
    await expectDirection(change, 'ja');
    await openResultMenu();
    await expect(language).toHaveValue('ja');
    const again = textRequests.length;
    await menu.getByRole('button', { name: '重新翻译', exact: true }).click();
    await expectDirection(again, 'ja');
    const current = await worker().evaluate(async () =>
      (await (globalThis as any).chrome.storage.local.get('extensionSettings')).extensionSettings);
    expect(current.targetLanguage).toBe(prefs.targetLanguage);
    expect(current.style).toBe('general');
    expect(current.contentMode).toBe('plain');
  } finally {
    await worker().evaluate(async extensionSettings =>
      (globalThis as any).chrome.storage.local.set({ extensionSettings }), prefs);
  }
});

test('English polishing then a style adjustment stays English and leaves the next selection independent', async () => {
  await localPage('project/pi-english-polish', '<div class="cm-editor"><div class="cm-content">' +
    '<p id="en">Our method improves the quality of the reconstructed images.</p>' +
    '<p id="next">The second experiment uses a different source of training data.</p></div></div>');
  const original = textRequests.length;
  await triggerSelection('#en');
  await expectDirection(original, 'zh-CN');
  const menu = await openResultMenu();
  const first = textRequests.length;
  await menu.getByRole('button', { name: /润色/ }).click();
  await expectDirection(first, 'en');
  await openResultMenu();
  expect.soft(await menu.locator('select').last().inputValue()).toBe('en');
  await menu.getByRole('button', { name: /让模型调整/ }).click();
  const second = textRequests.length;
  await overlay().getByRole('button', { name: '更自然简洁' }).click();
  await expectDirection(second, 'en');
  const next = textRequests.length;
  await triggerSelection('#next');
  await expectDirection(next, 'zh-CN');
});

test('only a matching Overleaf writing request can reverse a known English term', async () => {
  const panel = await context.newPage();
  try {
    await panel.goto('chrome-extension://' + extensionId + '/options.html#storage');
    for (const pageUrl of ['https://example.org/reading/glossary', 'https://www.overleaf.com/project/pi-mixed-terms']) {
      const before = textRequests.length;
      const imagesBefore = visionRequests.length;
      const results = await panel.evaluate(async pageUrl => {
        const send = (type: string, payload: unknown) => (globalThis as any).chrome.runtime.sendMessage({ type, payload });
        const { data } = await send('GET_DOCUMENT_MEMORY', { pageUrl });
        const { documentId } = data.memory;
        const origin = { documentId, title: 'Kinematics' };
        const saved = [];
        for (const [source, target, targetLanguage] of [
          ['Geschwindigkeit', '速度', 'zh-CN'], ['acceleration', '加速度', 'zh-CN'],
          ['initial value', '初期値', 'ja'], ['测量', 'measurement', 'en'],
        ]) {
          const term = { source, target, provenance: { origin, confirmed: { ...origin, targetLanguage, at: Date.now() } } };
          saved.push((await send('UPSERT_DOCUMENT_TERM', { documentId, pageUrl, term })).ok);
        }
        const text = '模型根据测量的速度和加速度计算初期値，最终得到系统状态。';
        const options = { pageUrl, targetLanguage: 'en', sourceLanguage: 'zh-CN', style: 'academic', bypassCache: true };
        const tx = await send('TRANSLATE_SELECTION', {
          ...options, text, requestId: crypto.randomUUID(), contentMode: 'latex',
        });
        const canvas = document.createElement('canvas');
        canvas.width = 64;
        canvas.height = 32;
        canvas.getContext('2d')!.fillText('v(t)', 4, 16);
        const picture = await send('TRANSLATE_IMAGE_REGION', {
          ...options, requestId: crypto.randomUUID(), recognizedTextHint: text, contextText: text,
          imageDataUrl: canvas.toDataURL(), imageWidth: canvas.width, imageHeight: canvas.height,
        });
        return { saved, ok: tx.ok, picture: picture.ok };
      }, pageUrl);
      expect(results).toEqual({ saved: [true, true, true, true], ok: true, picture: true });
      expect(visionRequests).toHaveLength(imagesBefore + 1);
      const reply = JSON.stringify(textRequests.slice(before));
      const image = JSON.stringify(visionRequests[imagesBefore]);
      for (const request of [reply, image]) {
        expect(request).toContain('measurement');
        expect(request).not.toContain('Geschwindigkeit');
        expect(request).not.toContain('initial value');
      }
      expect(reply.includes('acceleration')).toBe(pageUrl.includes('overleaf.com'));
      expect(image).not.toContain('acceleration');
    }
  } finally {
    await panel.close();
  }
});

for (const shortcut of ['Alt', 'Shift'] as const) {
  test(shortcut + ' toggles the same list translation when its source contains links and emphasis', async () => {
    const initial = await worker().evaluate(async () =>
      (await (globalThis as any).chrome.storage.local.get('extensionSettings')).extensionSettings);
    try {
      await localPage('pi-toggle-' + shortcut.toLowerCase(), '<main><article><ol>' +
        '<li id="em">This paper includes <em>a baseline experiment</em> and derives a bound under standard assumptions.</li>' +
        '<li id="strong">Another result gives <strong>a general theorem</strong> and describes the main limitation.</li>' +
        '<li id="link">The final example takes the data from <a href="#source">an external source</a> in the text.</li>' +
        '</ol></article></main>', shortcut === 'Alt' ? 'alt' : 'shift');
      const modifiers = [shortcut];
      for (const id of ['em', 'strong', 'link']) {
        const item = page.locator('#' + id);
        const translation = item.locator(':scope > [data-pi-bilingual-translation]');
        const original = { modifiers, position: { x: 4, y: 10 } };
        await item.click(original);
        const text = translation.locator('[data-pi-bilingual-text]');
        await expect(text).toBeVisible();
        const count = textRequests.length;
        await text.click({ modifiers });
        await expect(translation).toHaveAttribute('data-pi-bilingual-hidden', '');
        await item.click(original);
        await expect(translation).not.toHaveAttribute('data-pi-bilingual-hidden', '');
        await expect(text).toBeVisible();
        expect(textRequests).toHaveLength(count);
        await expect(translation).toHaveCount(1);
      }
      if (shortcut === 'Shift') {
        const count = textRequests.length;
        const behavior = await page.evaluate(() => {
          const emulate = (selector: string, shiftKey: boolean) => document.querySelector(selector)!
            .dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, shiftKey }));
          const link = emulate('#link a', true);
          const ordinary = emulate('#em', false);
          const range = document.createRange();
          range.selectNodeContents(document.querySelector('#em em')!);
          window.getSelection()!.removeAllRanges();
          window.getSelection()!.addRange(range);
          const selected = emulate('#strong', true);
          return { link, ordinary, selected, selection: getSelection()?.toString() };
        });
        expect(behavior).toEqual({ link: true, ordinary: true, selected: true, selection: 'a baseline experiment' });
        expect(textRequests).toHaveLength(count);
      }
    } finally {
      await worker().evaluate(async extensionSettings =>
        (globalThis as any).chrome.storage.local.set({ extensionSettings }), initial);
    }
  });
}

function submittedParagraphs(start: number): string[] {
  return textRequests.slice(start).flatMap(request => {
    const messages = request.messages as Array<{ role: string; content: string }>;
    const { text, segments } = JSON.parse(messages.find(message => message.role === 'user')!.content);
    return segments?.length ? segments.map((segment: { text: string }) => segment.text) : [text];
  });
}

async function translateCurrentArticle() {
  const popup = await context.newPage();
  try {
    await popup.goto('chrome-extension://' + extensionId + '/popup.html');
    const before = textRequests.length;
    const response = await popup.evaluate(async url => {
      const c = (globalThis as any).chrome;
      const [tab] = await c.tabs.query({ url });
      return c.runtime.sendMessage({ type: 'START_BILINGUAL_PAGE', payload: { tabId: tab.id, targetLanguage: 'zh-CN' } });
    }, ARTICLE_FIXTURE_URL);
    expect(response.ok).toBe(true);
    await expect(page.locator('#pi-translator-bilingual-page-control .bar')).toHaveAttribute('data-phase', 'complete');
    return submittedParagraphs(before);
  } finally {
    await popup.close();
  }
}

test('bilingual definitions translate each paragraph once and retain plain definitions', async () => {
  await page.goto(ARTICLE_FIXTURE_URL);
  const definitions = await page.evaluate(() => {
    const dl = document.createElement('dl');
    dl.innerHTML = '<dt>Step size</dt><dd id="container">' +
      '<p id="fixed">A fixed step size limits the distance travelled during each iteration.</p>' +
      '<p id="adaptive">An adaptive step size can improve the speed of the training process.</p></dd>' +
      '<dt>Penalty</dt><dd id="plain">A penalty can enforce the boundary conditions of the problem.</dd>' +
      '<dt>Details</dt><dd id="partial"><button>Help</button>' +
      '<p hidden>Hidden material is excluded from the article.</p>' +
      '<p id="visible">The training set contains a thousand observations collected in daylight.</p></dd>';
    document.querySelector('article')!.prepend(dl);
    return ['fixed', 'adaptive', 'plain', 'visible'].map(id => ({ id, text: document.getElementById(id)!.textContent! }));
  });
  const sources = await translateCurrentArticle();
  for (const { id, text } of definitions) {
    await expect(page.locator('#' + id + ' + [data-pi-bilingual-translation]')).toBeVisible();
    expect(sources.filter(source => source.includes(text))).toEqual([text]);
  }
  await expect(page.locator('#container + [data-pi-bilingual-translation]')).toHaveCount(0);
  await expect(page.locator('#partial + [data-pi-bilingual-translation]')).toHaveCount(0);
  expect(sources.join(' ')).not.toContain('Hidden material');
});

test('mixed definitions and list items send the lead, inner paragraph and conclusion once', async () => {
  await page.goto(ARTICLE_FIXTURE_URL);
  const text = {
    start: 'The estimator begins with a conservative step size to protect the first iteration.',
    middle: 'The second pass adjusts the step size from the data.',
    end: 'All estimates are then checked against the reference solution.',
    list: 'An adaptive controller recalibrates the loss function after each step.',
    detail: 'The final result is evaluated with the held-out test data.',
  };
  await page.evaluate(t => {
    const section = document.createElement('section');
    section.id = 'mixed';
    section.innerHTML = '<dl><dt>Estimator</dt><dd id="mixed-definition">' + t.start +
      '<p>' + t.middle + '</p><em>' + t.end + '</em></dd></dl>' +
      '<ul><li id="mixed-list"><strong>' + t.list + '</strong><p>' + t.detail + '</p></li></ul>';
    document.querySelector('article')!.prepend(section);
  }, text);
  const sources = await translateCurrentArticle();
  const mixed = sources.filter(source => Object.values(text).some(phrase => source.includes(phrase)));
  expect(mixed.sort()).toEqual([[text.start, text.middle, text.end].join(' '), text.list + ' ' + text.detail].sort());
  const translated = page.locator('#mixed [data-pi-bilingual-translation]');
  await expect(translated).toHaveCount(2);
  const display = page.locator('#pi-translator-bilingual-page-control select[data-action="display"]');
  await display.selectOption('translation');
  await expect(translated.first()).toBeVisible();
  await expect(translated.last()).toBeVisible();
  await display.selectOption('bilingual');
  await expect(page.locator('#mixed-definition p')).toBeVisible();
  await expect(page.locator('#mixed-list p')).toBeVisible();
});

test('a shortcut on the paragraph of a mixed item toggles the same translation', async () => {
  const initial = await worker().evaluate(async () =>
    (await (globalThis as any).chrome.storage.local.get('extensionSettings')).extensionSettings);
  try {
    const lead = 'The primary estimate relies on two independent samples.';
    const body = 'Their relative weights are adjusted after the first iteration.';
    await localPage('pi-mixed-shortcut', '<main><article><ul><li id="group"><em>' +
      lead + '</em><p>' + body + '</p></li></ul></article></main>', 'alt');
    const original = page.locator('#group');
    const card = original.locator(':scope > [data-pi-bilingual-translation]');
    const before = textRequests.length;
    const click = { modifiers: ['Alt' as const] };
    await original.locator('p').click(click);
    await expect(card).toBeVisible();
    await original.locator('em').click(click);
    await expect(card).toHaveAttribute('data-pi-bilingual-hidden', '');
    await original.locator('p').click(click);
    await expect(card).toBeVisible();
    await expect(original.locator('[data-pi-bilingual-translation]')).toHaveCount(1);
    expect(submittedParagraphs(before)).toEqual([lead + ' ' + body]);
  } finally {
    await worker().evaluate(async extensionSettings =>
      (globalThis as any).chrome.storage.local.set({ extensionSettings }), initial);
  }
});

test('a missing local paragraph never becomes a successful selection or a cloud request', async () => {
  const before = [textRequests.length, visionRequests.length];
  await replaceStoredApiKeys({});
  const original = await worker().evaluate(async () => {
    const g = globalThis as any;
    const local = g.chrome.storage.local;
    const { extensionSettings } = await local.get('extensionSettings');
    const apiBaseUrl = 'https://api.deepseek.com';
    await local.set({ extensionSettings: {
      ...extensionSettings, apiBaseUrl, onboardingCompleted: false,
      apiProfiles: extensionSettings.apiProfiles.map((it: any) => ({ ...it, apiBaseUrl })),
    } });
    g.localParagraphs = [];
    g.LanguageDetector = { availability: async () => 'unavailable' };
    g.Translator = {
      availability: async () => 'available',
      create: async () => ({
        translate: async (s: string) => {
          g.localParagraphs.push(s);
          if (s.includes('first')) return '第一段。';
          return g.localParagraphs.length > 2 ? '第二段。' : '  ';
        },
      }),
    };
    return extensionSettings;
  });
  try {
    await localPage('pi-review-local', '<article id="both"><p>The first paragraph shows the analysis.</p>' +
      '<p>The second paragraph presents all the conclusions.</p></article>', 'alt');
    await triggerSelection('#both');
    await expect(overlay()).toContainText('浏览器未译完所有段落');
    await expect(overlay()).not.toContainText('第一段。');
    await expect(page.locator('#both')).toContainText('all the conclusions');
    const calls = () => worker().evaluate(() => (globalThis as any).localParagraphs);
    expect(await calls()).toHaveLength(2);
    await overlay().getByRole('button', { name: '重试', exact: true }).click();
    await expect(overlay().locator('.body')).toContainText('第一段。');
    await expect(overlay().locator('.body')).toContainText('第二段。');
    expect(await calls()).toHaveLength(4);
    expect([textRequests.length, visionRequests.length]).toEqual(before);
  } finally {
    await worker().evaluate(async extensionSettings => {
      const g = globalThis as any;
      delete g.Translator;
      delete g.LanguageDetector;
      delete g.localParagraphs;
      await g.chrome.storage.local.set({ extensionSettings });
    }, original);
    await replaceStoredApiKeys({ default: 'e2e-key', 'vision-e2e': 'e2e-vision-key' });
  }
});

test('PDF link preview respects night mode, expansion, keyboard focus and the reading position', async () => {
  const reader = await context.newPage();
  const before = [textRequests.length, visionRequests.length];
  try {
    await reader.setViewportSize({ width: 1040, height: 765 });
    await reader.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
    await reader.goto('chrome-extension://' + extensionId + '/pdf.html');
    await reader.locator('#file-input').setInputFiles({
      name: 'keyboard-preview.pdf', mimeType: 'application/pdf', buffer: createLinkedPdf(),
    });
    const first = reader.locator('.pdf-page[data-page-number="1"]');
    await expect(first).toHaveAttribute('data-link-count', '3');
    const anchor = first.locator('a[aria-label="跳转到第 4 页"]');
    const card = reader.locator('.pdf-link-peek-card');
    const expand = card.locator('.pdf-link-peek-expand');
    const jump = card.locator('.pdf-link-peek-jump');
    const menu = reader.locator('#pdf-reader-menu');
    await menu.locator('summary').first().click();
    if (await reader.locator('#pdf-night-page-filter').getAttribute('aria-pressed') !== 'true') {
      await reader.locator('#pdf-night-page-filter').click();
    }
    if (await menu.evaluate(e => e.hasAttribute('open'))) await menu.locator('summary').first().click();
    await expect(reader.locator('html')).toHaveAttribute('data-pdf-night-filter', 'true');
    await anchor.hover();
    await expect(card.locator('canvas')).toBeVisible();
    const night = await first.locator(':scope > canvas').evaluate(c => getComputedStyle(c).filter);
    expect(night).toContain('invert');
    await expect(card.locator('canvas')).toHaveCSS('filter', night);
    await reader.keyboard.press('Escape');
    await expect(card).toHaveCount(0);
    await reader.mouse.move(0, 0);
    // Enter leaves the page number selected in Chromium, even after focus moves
    // to the reference. Only a selection in the reading area should block it.
    const pageNumber = reader.locator('#page-number');
    await pageNumber.fill('1');
    await pageNumber.press('Enter');
    await anchor.focus();
    await reader.keyboard.press('Alt+Enter');
    await expect(card.locator('canvas')).toBeVisible();
    const initial = await card.evaluate(c => c.clientWidth);
    await reader.keyboard.press('Tab');
    await expect(expand).toBeFocused();
    await reader.keyboard.press('Enter');
    await expect(expand).toHaveAttribute('aria-pressed', 'true');
    expect(await card.evaluate(c => c.clientWidth)).toBeGreaterThan(initial);
    await expect(reader.locator('#page-number')).toHaveValue('1');
    await reader.keyboard.press('Tab');
    await expect(jump).toBeFocused();
    await reader.keyboard.press('Escape');
    await expect(card).toHaveCount(0);
    await expect(anchor).toBeFocused();
    const source = first.locator('.textLayer span').filter({ hasText: /\w/ }).first();
    const selection = await source.evaluate(el => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const selected = window.getSelection()!;
      selected.removeAllRanges();
      selected.addRange(range);
      return selected.toString();
    });
    expect(selection.trim()).not.toBe('');
    await anchor.focus();
    await reader.keyboard.press('Alt+Enter');
    await expect(card).toHaveCount(0);
    expect(await reader.evaluate(() => getSelection()?.toString())).toBe(selection);
    await reader.evaluate(() => getSelection()?.removeAllRanges());
    await anchor.focus();
    await reader.keyboard.press('Alt+Enter');
    await expect(card.locator('canvas')).toBeVisible();
    await reader.keyboard.press('Tab');
    await reader.keyboard.press('Tab');
    await reader.keyboard.press('Enter');
    await expect(reader.locator('#page-number')).toHaveValue('4');
    await expect(reader.locator('#pdf-link-return')).toBeFocused();
    await reader.keyboard.press('Enter');
    await expect(reader.locator('#page-number')).toHaveValue('1');
    await reader.setViewportSize({ width: 338, height: 524 });
    await anchor.scrollIntoViewIfNeeded();
    await anchor.focus();
    await reader.keyboard.press('Alt+Enter');
    await expect(card.locator('canvas')).toBeVisible();
    await expand.click();
    expect(await card.evaluate(c => {
      const { left, top, right, bottom } = c.getBoundingClientRect();
      return left >= 0 && right <= innerWidth && top >= 0 && bottom <= innerHeight && c.scrollWidth <= c.clientWidth;
    })).toBe(true);
    await reader.locator('#page-number').focus();
    await expect(card).toHaveCount(0);
    expect([textRequests.length, visionRequests.length]).toEqual(before);
  } finally {
    await worker().evaluate(() => (globalThis as any).chrome.storage.local.remove('piPdfNightPageFilter'));
    await reader.close();
  }
});

for (const [label, file, column] of [
  ['CNP', process.env.PI_CNP_REGRESSION_SOURCE, 'right'],
  ['Flows', process.env.PI_FLOW_REGRESSION_SOURCE, 'left'],
] as const) {
  test(label + ' references focus the cited column without starting translation', async () => {
    test.skip(!file, 'Requires a fixed local regression paper.');
    const reader = await context.newPage();
    const before = [textRequests.length, visionRequests.length];
    try {
      await reader.goto('chrome-extension://' + extensionId + '/pdf.html');
      await reader.locator('#file-input').setInputFiles(file!);
      const links = reader.locator('.pdf-page[data-page-number="1"] a[data-pdf-link-kind="internal"]');
      const anchor = links.first();
      const card = reader.locator('.pdf-link-peek-card');
      if (label === 'CNP') {
        await anchor.hover();
        await expect(card.locator('canvas')).toBeVisible();
        const next = await links.nth(1).boundingBox();
        expect(next).not.toBeNull();
        await reader.mouse.move(next!.x + next!.width / 2, next!.y + next!.height / 2);
        await reader.mouse.move(2, 2);
        await expect(card).toHaveCount(0);
      }
      await anchor.focus();
      await reader.keyboard.press('Alt+Enter');
      await expect(card.locator('canvas')).toBeVisible();
      await expect(card).toHaveAttribute('data-target-page', '9');
      await expect(card).toHaveAttribute('data-column', column);
      await expect(card.locator('.pdf-link-peek-marker')).toBeVisible();
      await expect(reader.locator('#page-number')).toHaveValue('1');
      await card.locator('.pdf-link-peek-jump').click();
      await expect(reader.locator('#page-number')).toHaveValue('9');
      await reader.locator('#pdf-link-return').click();
      await expect(reader.locator('#page-number')).toHaveValue('1');
      expect([textRequests.length, visionRequests.length]).toEqual(before);
    } finally {
      await reader.close();
    }
  });
}

test('failed Overleaf rewrite keeps the formula and language across a retry and both sidebars', async () => {
  const panel = await context.newPage();
  try {
    await localPage('project/pi-retry-english', '<div class="cm-editor"><div class="cm-content">' +
      '<p id="cn">本文提出了一种自适应图像采集方法，用于最小化 $x_i$ 对应的误差。</p></div></div>');
    const start = textRequests.length;
    await triggerSelection('#cn');
    await expectDirection(start, 'en');
    const menu = await openResultMenu();
    mockControl.failNextRevisionRequest = true;
    await menu.getByRole('button', { name: '重新翻译', exact: true }).click();
    await expect(overlay().locator('.error')).toContainText('API 拒绝了本次请求');
    await overlay().getByRole('button', { name: '重试', exact: true }).click();
    await expectDirection(start + 2, 'en');

    await openResultMenu();
    await menu.getByRole('button', { name: '在浏览器侧栏中显示', exact: true }).click();
    await panel.goto('chrome-extension://' + extensionId + '/sidepanel.html');
    await page.bringToFront();
    await expect(panel.locator('#translation-text')).toBeVisible();
    await expect(panel.locator('#target-language')).toHaveValue('en');
    await panel.locator('#web-sidebar-switch').click();
    await expect(overlay()).toHaveAttribute('data-pi-view', 'sidebar');
    await openResultMenu();
    await expect(menu.locator('select').last()).toHaveValue('en');
    expect(textRequests).toHaveLength(start + 3);
    await menu.getByRole('button', { name: '重新翻译', exact: true }).click();
    await expectDirection(start + 3, 'en');
    for (const request of textRequests.slice(start)) {
      const payload = JSON.stringify(request);
      expect(payload).toContain('to en.');
      expect(payload).toContain('academic');
      expect(payload).toMatch(/⟦[A-Z0-9]+_0001⟧/u);
    }
    expect(await worker().evaluate(async () =>
      (await (globalThis as any).chrome.storage.local.get('extensionSettings')).extensionSettings.targetLanguage))
      .toBe('zh-CN');
  } finally {
    await panel.close();
    await page.bringToFront();
  }
});
