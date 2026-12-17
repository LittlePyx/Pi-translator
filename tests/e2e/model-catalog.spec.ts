import { context, expect, extensionId, installEdgeExtensionHooks, test } from './support/edge-extension-fixture';

installEdgeExtensionHooks();

test('filters provider-returned model families without changing the saved model or old data', async ({}, testInfo) => {
  const models = ['e2e-model', 'openai/gpt-6-astra', 'anthropic/claude-opus-5-5', 'google/gemini-3.8-flash',
    'qwen3.8-max', 'deepseek-v4-pro-0813', 'kimi-k3', 'glm-5.3', 'MiniMax-M3', 'mistral-large',
    'llama-4', 'grok-4', 'text-embedding-v3', 'gpt-image-1'];
  const url = 'https://www.overleaf.com/pi-translator-e2e-api/models';
  await context.route(url, route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: models.map(id => ({ id })) }) }));
  const options = await context.newPage();
  try {
    await options.goto(`chrome-extension://${extensionId}/options.html`);
    await expect(options.locator('#model')).toHaveValue('e2e-model');
    await options.locator('#refresh-models').click();
    await expect(options.locator('#model-list option')).toHaveCount(12);
    await expect(options.locator('#model-catalog-status')).toBeHidden();
    await expect(options.locator('#status')).toContainText('保存');
    const before = await options.evaluate(async () => (globalThis as any).chrome.storage.local.get(null));
    await expect(options.locator('#save-button')).toBeDisabled();
    await options.screenshot({ path: testInfo.outputPath('model-catalog-desktop.png'), fullPage: true });
    await options.setViewportSize({ width: 360, height: 760 });
    expect(await options.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await options.screenshot({ path: testInfo.outputPath('model-catalog-mobile.png'), fullPage: true });
    await options.locator('#model-family').selectOption('gpt');
    expect(await options.locator('#model-list option').evaluateAll(els => els.map(e => (e as HTMLOptionElement).value)))
      .toEqual(['openai/gpt-6-astra']);
    await expect(options.locator('#model')).toHaveValue('e2e-model');
    await options.locator('#model-family').selectOption('claude');
    expect(await options.locator('#model-list option').evaluateAll(els => els.map(e => (e as HTMLOptionElement).value)))
      .toEqual(['anthropic/claude-opus-5-5']);
    expect(await options.evaluate(async () => (globalThis as any).chrome.storage.local.get(null))).toEqual(before);
    await expect(options.locator('#save-button')).toBeDisabled();
    await options.locator('#model').fill('private-future-model');
    await expect(options.locator('#model')).toHaveValue('private-future-model');
    await options.locator('#api-preset').selectOption('openai');
    await expect(options.locator('#model-list option')).toHaveCount(0);
    await expect(options.locator('#model-family')).toBeHidden();
    await expect(options.locator('#model')).toHaveValue('');
    await expect(options.locator('#api-key')).toHaveValue('');
    expect(await options.evaluate(async () => (globalThis as any).chrome.storage.local.get(null))).toEqual(before);
    await options.setViewportSize({ width: 360, height: 760 });
    expect(await options.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally { await context.unroute(url); await options.close(); }
});

test('offers GPT, Claude and Gemini in first setup and clears the previous provider catalog', async ({}, testInfo) => {
  const options = await context.newPage();
  try {
    await options.goto(`chrome-extension://${extensionId}/options.html`);
    await expect(options.locator('#api-profile option')).not.toHaveCount(0);
    await options.locator('[data-settings-target="support"]').click();
    await options.locator('details.support-disclosure').filter({ has: options.locator('#restart-onboarding') }).locator('summary').click();
    await options.locator('#restart-onboarding').click();
    await expect(options.locator('#onboarding-api-key')).toBeVisible();
    for (const preset of ['openai', 'anthropic', 'gemini']) {
      await options.locator('#onboarding-preset').selectOption(preset);
      await expect(options.locator('#onboarding-api-key')).toHaveValue('');
      await expect(options.locator('#onboarding-model')).toHaveValue('');
      await expect(options.locator('#onboarding-model-list option')).toHaveCount(0);
    }
    await options.locator('#onboarding-preset').selectOption('custom');
    await options.locator('#onboarding-api-key').fill('e2e-only-key');
    await options.locator('#onboarding-base-url').fill('https://www.overleaf.com/pi-translator-e2e-api');
    const url = 'https://www.overleaf.com/pi-translator-e2e-api/models';
    await context.route(url, route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: [{ id: 'e2e-model' }, { id: 'openai/gpt-6-astra' }, { id: 'qwen3.8-max' }] }) }));
    try {
      await options.locator('#onboarding-next').click();
      await expect(options.locator('#onboarding-model-family')).toBeVisible();
      await options.locator('#onboarding-model-family').selectOption('gpt');
      expect(await options.locator('#onboarding-model-list option').evaluateAll(els => els.map(e => (e as HTMLOptionElement).value)))
        .toEqual(['openai/gpt-6-astra']);
      await options.setViewportSize({ width: 360, height: 760 });
      expect(await options.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await options.screenshot({ path: testInfo.outputPath('onboarding-catalog-mobile.png'), fullPage: true });
    } finally { await context.unroute(url); }
  } finally { await options.close(); }
});

test('shows unfiltered multi-vendor models when a default model is prefilled in onboarding and settings', async ({}, testInfo) => {
  const bailianModels = [
    'qwen3.7-plus',
    'qwen3.8-max',
    'qwq-plus',
    'deepseek-v3',
    'deepseek-r1-distill-qwen-32b',
    'Moonshot-Kimi-K2-Instruct',
    'glm-4-plus',
    'MiniMax-M3',
  ];
  const worker = context.serviceWorkers()[0]!;
  const original = await worker.evaluate(
    async () => (await (globalThis as any).chrome.storage.local.get('extensionSettings')).extensionSettings,
  );
  const url = 'https://www.overleaf.com/pi-translator-e2e-api/models';
  await context.route(url, (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ data: bailianModels.map((id) => ({ id })) }),
    }),
  );
  const options = await context.newPage();
  try {
    await worker.evaluate(
      async (settings) =>
        (globalThis as any).chrome.storage.local.set({
          extensionSettings: { ...settings, visionApiProfileId: '', visionModel: '' },
        }),
      original,
    );
    await options.goto(`chrome-extension://${extensionId}/options.html`);
    await expect(options.locator('#model')).toHaveValue('e2e-model');

    // 1. Settings zero-cost "读取列表" loads and opens all multi-AI models without overwriting or saving
    await options.locator('#load-models-only').click();
    await expect(options.locator('#model-picker-toggle')).toContainText('8 个可选');
    await expect(options.locator('#model-picker-panel')).toBeVisible();
    await expect(options.locator('#model')).toHaveValue('e2e-model');
    await expect(options.locator('#save-button')).toBeDisabled();

    // Unfiltered: all 8 models across Qwen, DeepSeek, Kimi, GLM, MiniMax are visible despite prefilled #model
    await expect(options.locator('#model-picker-panel .model-picker-option')).toHaveCount(8);
    await expect(options.locator('#model-picker-panel .model-picker-family-chip')).toHaveCount(6);
    await options.screenshot({ path: testInfo.outputPath('settings-bailian-unfiltered.png') });

    // Search inside panel does not dirty the form until a model is chosen
    await options.locator('#model-picker-panel .model-picker-search').fill('kimi');
    await expect(options.locator('#model-picker-panel .model-picker-option')).toHaveCount(1);
    await expect(options.locator('#save-button')).toBeDisabled();
    await options.locator('#model-picker-panel .model-picker-search').fill('');

    // Filter by DeepSeek chip -> includes both deepseek-v3 and deepseek-r1-distill-qwen-32b
    await options.locator('#model-picker-panel .model-picker-family-chip[data-family-id="deepseek"]').click();
    expect(
      await options
        .locator('#model-picker-panel .model-picker-option')
        .evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset.modelId)),
    ).toEqual(['deepseek-r1-distill-qwen-32b', 'deepseek-v3']);

    await options.locator('#model-picker-panel .model-picker-option[data-model-id="deepseek-v3"]').click();
    await expect(options.locator('#model')).toHaveValue('deepseek-v3');
    await expect(options.locator('#model-picker-panel')).toBeHidden();
    await expect(options.locator('#save-button')).toBeEnabled();

    // Discard draft before testing onboarding
    options.once('dialog', (dialog) => dialog.accept());
    await options.reload();

    // 2. Onboarding Step 3 with pre-filled model shows unfiltered multi-vendor dropdown & pairs vision automatically
    await options.locator('[data-settings-target="support"]').click();
    await options
      .locator('details.support-disclosure')
      .filter({ has: options.locator('#restart-onboarding') })
      .locator('summary')
      .click();
    await options.locator('#restart-onboarding').click();
    await expect(options.locator('#onboarding-api-key')).toBeVisible();
    await options.locator('#onboarding-preset').selectOption('custom');
    await options.locator('#onboarding-api-key').fill('e2e-bailian-key');
    await options.locator('#onboarding-base-url').fill('https://www.overleaf.com/pi-translator-e2e-api');
    await options.locator('#onboarding-next').click();

    await expect(options.locator('#onboarding-model')).toHaveValue('Moonshot-Kimi-K2-Instruct');
    await expect(options.locator('#onboarding-model-toggle')).toContainText('8 个可选');
    await options.locator('#onboarding-model-toggle').click();
    await expect(options.locator('#onboarding-model-panel')).toBeVisible();
    await expect(options.locator('#onboarding-model-panel .model-picker-option')).toHaveCount(8);
    await options.screenshot({ path: testInfo.outputPath('onboarding-bailian-unfiltered.png') });

    // Switch to DeepSeek on Bailian -> text uses deepseek-v3 while multimodal vision pairs qwen3.7-plus
    await options.locator('#onboarding-model-panel .model-picker-family-chip[data-family-id="deepseek"]').click();
    await options.locator('#onboarding-model-panel .model-picker-option[data-model-id="deepseek-v3"]').click();
    await expect(options.locator('#onboarding-model')).toHaveValue('deepseek-v3');
    await expect(options.locator('#onboarding-vision-sync-row')).toBeVisible();
    await expect(options.locator('#onboarding-sync-vision-label')).toContainText('qwen3.7-plus');
  } finally {
    await context.unroute(url);
    await options.close({ runBeforeUnload: false });
    await worker.evaluate(
      async (settings) => (globalThis as any).chrome.storage.local.set({ extensionSettings: settings }),
      original,
    );
  }
});
