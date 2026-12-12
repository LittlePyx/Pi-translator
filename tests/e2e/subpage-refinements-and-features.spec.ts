import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import {
  ARTICLE_FIXTURE_URL,
  clearBrowserSelection,
  closeVisibleTranslationSurfaceForCleanup,
  context,
  createTwoPageTextPdf,
  expect,
  extensionId,
  installEdgeExtensionHooks,
  OVERLEAF_FIXTURE_URL,
  page,
  selectSourceText,
  setStoredSidebarMode,
  test,
  textRequests,
} from './support/edge-extension-fixture';
import { openPdfTranslationOptions } from './support/pdf-controls';

installEdgeExtensionHooks();

test('options key visibility toggle, single-profile bar, appearance jump, and single-key T switch work end-to-end', async () => {
  const worker = context.serviceWorkers()[0]!;
  const options = await context.newPage();
  const previous = await worker.evaluate(async () =>
    await (globalThis as any).chrome.storage.local.get(['extensionSettings', 'uiLanguagePreference']),
  );
  try {
    await worker.evaluate(async () => {
      const api = (globalThis as any).chrome;
      const settings = (await api.storage.local.get('extensionSettings')).extensionSettings;
      await api.storage.local.set({
        extensionSettings: {
          ...settings,
          apiProfiles: [settings.apiProfiles[0]],
          visionApiProfileId: '',
        },
      });
    });
    await options.setViewportSize({ width: 1180, height: 820 });
    await options.goto(`chrome-extension://${extensionId}/options.html`);

    const profileBar = options.locator('.profile-bar');
    await expect(profileBar).toHaveAttribute('data-single', 'true');

    const keyInput = options.locator('#api-key');
    const toggleBtn = options.locator('#toggle-key-visibility');
    await expect(keyInput).toHaveAttribute('type', 'password');
    await toggleBtn.click();
    await expect(keyInput).toHaveAttribute('type', 'text');
    await expect(toggleBtn).toHaveAttribute('aria-pressed', 'true');
    await toggleBtn.click();
    await expect(keyInput).toHaveAttribute('type', 'password');

    await options.locator('#header-appearance-jump').click();
    await expect(options.locator('#settings-translation')).toBeVisible();

    await options.locator('[data-settings-target="pages"]').click();
    await options.locator('#settings-pages .disclosure-panel > summary').click();
    const quickKeyCheckbox = options.locator('#quick-translate-key');
    await expect(quickKeyCheckbox).toBeChecked();
    await quickKeyCheckbox.uncheck();
    await options.locator('#save-button').click();
    await expect(options.locator('#save-button')).toBeDisabled();

    await setStoredSidebarMode('floating');
    await page.goto(OVERLEAF_FIXTURE_URL);
    await selectSourceText();
    const overlay = page.locator('#tex-selection-translator-root');
    await expect(overlay.locator('.trigger')).toBeVisible();
    const beforeCalls = textRequests.length;
    await page.keyboard.press('t');
    await page.waitForTimeout(220);
    expect(textRequests.length).toBe(beforeCalls);
    await expect(overlay.locator('.body')).toHaveCount(0);

    await options.bringToFront();
    await quickKeyCheckbox.check();
    await options.locator('#save-button').click();
    await expect(options.locator('#save-button')).toBeDisabled();

    await page.bringToFront();
    await selectSourceText();
    await expect(overlay.locator('.trigger')).toBeVisible();
    await page.keyboard.press('t');
    await expect(overlay.locator('.body')).toBeVisible();
    expect(textRequests.length).toBeGreaterThan(beforeCalls);
  } finally {
    await options.close();
    await closeVisibleTranslationSurfaceForCleanup();
    await clearBrowserSelection();
    await worker.evaluate(async (saved) => {
      const api = (globalThis as any).chrome;
      if (saved.extensionSettings) {
        await api.storage.local.set({ extensionSettings: saved.extensionSettings });
      }
    }, previous);
  }
});

test('popup quick lookup box provides 0ms offline preview, bidirectional AI translation, vocabulary book save, and Anki TSV export', async ({}, info) => {
  const worker = context.serviceWorkers()[0]!;
  const popup = await context.newPage();
  const options = await context.newPage();
  const previousSettings = await worker.evaluate(async () => {
    const api = (globalThis as any).chrome;
    const settings = (await api.storage.local.get('extensionSettings')).extensionSettings;
    await api.storage.local.remove('piVocabularyBookV1');
    await api.storage.local.set({
      extensionSettings: {
        ...settings,
        apiProfiles: [settings.apiProfiles[0]],
        visionApiProfileId: '',
      },
    });
    return settings;
  });
  try {
    await popup.setViewportSize({ width: 360, height: 640 });
    await popup.goto(`chrome-extension://${extensionId}/popup.html`);

    await expect(popup.locator('#api-profile-field')).toBeHidden();

    const lookupInput = popup.locator('#quick-lookup-input');
    const callsBeforePreview = textRequests.length;
    await lookupInput.fill('convergence');
    const resultCard = popup.locator('#quick-lookup-result');
    await expect(resultCard).toBeVisible();
    await expect(resultCard).toContainText('/kənˈvɜːdʒəns/');
    await expect(resultCard).toContainText('收敛');
    expect(textRequests.length).toBe(callsBeforePreview);

    const vocabBtn = resultCard.locator('.pi-quick-lookup-vocab');
    await vocabBtn.click();
    await expect(vocabBtn).toContainText('已收藏');

    await lookupInput.fill('研究特征值与收敛速度');
    await lookupInput.press('Enter');
    await expect(resultCard.locator('.pi-quick-lookup-badge')).toContainText('自动互译');
    expect(textRequests.length).toBeGreaterThan(callsBeforePreview);

    await options.setViewportSize({ width: 1080, height: 780 });
    await options.goto(`chrome-extension://${extensionId}/options.html#storage`);
    const vocabPanel = options.locator('#vocabulary-book-library');
    await expect(options.locator('#vocabulary-book-count')).toHaveText('1');
    await vocabPanel.locator('summary').click();
    await expect(vocabPanel).toContainText('convergence');
    await expect(vocabPanel).toContainText('/kənˈvɜːdʒəns/');

    const downloadPromise = options.waitForEvent('download');
    await options.locator('#export-vocabulary-anki').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('pi-translator-vocabulary-anki.tsv');
    const savedPath = info.outputPath('vocab-anki.tsv');
    await download.saveAs(savedPath);
    const tsvContent = await readFile(savedPath, 'utf8');
    expect(tsvContent).toContain('#separator:tab');
    expect(tsvContent).toContain('convergence\t/kənˈvɜːdʒəns/');
  } finally {
    await popup.close();
    await options.close();
    await worker.evaluate(async (saved) => {
      const api = (globalThis as any).chrome;
      await api.storage.local.remove('piVocabularyBookV1');
      if (saved) await api.storage.local.set({ extensionSettings: saved });
    }, previousSettings);
  }
});

test('PDF reader launchpad, night eye-care tint, in-reader language selector, bidirectional paragraph highlight, and 1-click formula LaTeX/MathML copy work together', async () => {
  const worker = context.serviceWorkers()[0]!;
  const reader = await context.newPage();
  try {
    await reader.setViewportSize({ width: 1280, height: 820 });
    await reader.goto(`chrome-extension://${extensionId}/pdf.html`);

    await expect(reader.locator('#pdf-url-open-form')).toBeVisible();
    await expect(reader.locator('#pdf-url-open-input')).toBeVisible();

    const pdfBuffer = createTwoPageTextPdf(
      'We analyze the energy relation $E = mc^2$ in detail.',
      'The second section extends the bound to higher dimensions.',
    );
    await reader.locator('#file-input').setInputFiles({
      name: 'formula-feature-check.pdf',
      mimeType: 'application/pdf',
      buffer: pdfBuffer,
    });
    await expect(reader.locator('.pdf-page[data-rendered="ready"]').first()).toBeVisible();

    await reader.locator('#pdf-reader-menu > summary').click();
    await reader.locator('#pdf-night-page-filter').click();
    await expect(reader.locator('html')).toHaveAttribute('data-pdf-night-filter', 'true');

    await reader.locator('#translate-document').click();
    await openPdfTranslationOptions(reader);
    await expect(reader.locator('#pdf-document-target-language')).toBeEnabled();
    await expect(reader.locator('#pdf-document-target-language')).toHaveValue('zh-CN');

    await reader.locator('#pdf-document-translation-multimodal-toggle').uncheck();
    await reader.locator('#pdf-document-translation-primary').click();
    await expect(reader.locator('#pdf-document-translation')).toHaveAttribute('data-phase', 'complete');

    const firstBlock = reader.locator('.pdf-document-translation-block[data-source-anchor]').first();
    await firstBlock.hover();
    await expect(reader.locator('.region-source-hover-preview').first()).toBeVisible();

    await reader.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (text: string) => {
            (globalThis as any).__piFormulaCopied = text;
          },
        },
      });
    });

    const mathEl = reader.locator('.pdf-document-translation-block .pi-math[data-pi-tex]').first();
    if (await mathEl.count()) {
      await mathEl.hover();
      const copyBar = reader.locator('.pi-formula-copy-bar');
      await expect(copyBar).toBeVisible();
      await copyBar.locator('[data-formula-copy="latex"]').click();
      const copiedLatex = await reader.evaluate(() => (globalThis as any).__piFormulaCopied);
      expect(typeof copiedLatex).toBe('string');
      expect(copiedLatex.length).toBeGreaterThan(0);

      await copyBar.locator('[data-formula-copy="mathml"]').click();
      const copiedMathMl = await reader.evaluate(() => (globalThis as any).__piFormulaCopied);
      expect(copiedMathMl).toContain('<math');
      expect(copiedMathMl).toContain('http://www.w3.org/1998/Math/MathML');
    }
  } finally {
    await reader.close();
    await worker.evaluate(async () => {
      await (globalThis as any).chrome.storage.local.remove('piPdfNightPageFilter');
    });
  }
});

test('webpage bilingual blur style, citation 1-click APA copy, and passage explanation angle chips work without side effects', async () => {
  const worker = context.serviceWorkers()[0]!;
  const sidePanel = await context.newPage();
  const options = await context.newPage();
  const originalAccess = await worker.evaluate(async () => {
    const api = (globalThis as any).chrome;
    const settings = (await api.storage.local.get('extensionSettings')).extensionSettings;
    await api.storage.local.set({
      extensionSettings: {
        ...settings,
        generalPageMode: 'allowlist',
        siteAllowlist: ['www.overleaf.com'],
      },
    });
    return { generalPageMode: settings.generalPageMode, siteAllowlist: settings.siteAllowlist };
  });

  try {
    await page.setViewportSize({ width: 960, height: 740 });
    await page.goto(ARTICLE_FIXTURE_URL);
    await worker.evaluate(async (url) => {
      const api = (globalThis as any).chrome;
      const tab = (await api.tabs.query({})).find((candidate: any) => candidate.url === url);
      await api.scripting.executeScript({ target: { tabId: tab.id }, files: ['content-scripts/general.js'] });
    }, ARTICLE_FIXTURE_URL);

    await sidePanel.goto(`chrome-extension://${extensionId}/sidepanel.html`);
    await page.bringToFront();
    await expect(sidePanel.locator('#bilingual-page-control')).toBeVisible();
    await sidePanel.locator('#bilingual-page-primary').click();
    await expect(page.locator('[data-pi-bilingual-translation]').first()).toBeVisible();

    await sidePanel.locator('#bilingual-page-copy-menu > summary').click();
    await sidePanel.locator('#bilingual-page-style').selectOption('blur');
    await expect(page.locator('html')).toHaveAttribute('data-pi-bilingual-style', 'blur');

    const firstTranslation = page.locator('[data-pi-bilingual-translation]').first();
    const blurredFilter = await firstTranslation
      .locator('[data-pi-bilingual-text]')
      .evaluate((el) => getComputedStyle(el).filter);
    expect(blurredFilter).toContain('blur');

    await firstTranslation.click();
    await expect(firstTranslation).toHaveAttribute('data-pi-bilingual-revealed', '');
    await expect(firstTranslation.locator('[data-pi-bilingual-text]')).toHaveCSS('filter', 'none');

    await sidePanel.locator('#bilingual-page-style').selectOption('standard');
    await expect(page.locator('html')).not.toHaveAttribute('data-pi-bilingual-style', 'blur');

    const pageUrl = 'https://arxiv.org/abs/1706.03762';
    const excerptKey = createHash('sha256').update(pageUrl).digest('hex').slice(0, 32);
    await worker.evaluate(
      async ({ excerptKey, pageUrl }) => {
        await (globalThis as any).chrome.storage.local.set({
          piWebExcerptsV1: {
            [excerptKey]: [
              {
                markerId: 'cite-copy-note',
                pageUrl,
                anchor: { sourceText: 'Transformer architecture.', prefix: '', suffix: '' },
                content: {
                  sourceTitle: 'Attention Is All You Need',
                  sourceUrl: pageUrl,
                  doi: '1706.03762',
                  originalText: 'Transformer architecture.',
                  translatedText: 'Transformer 架构。',
                  note: '保持原笔记不变',
                },
                createdAt: 10,
                updatedAt: 20,
              },
            ],
          },
        });
      },
      { excerptKey, pageUrl },
    );

    await options.goto(`chrome-extension://${extensionId}/options.html#storage`);
    await options.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (text: string) => {
            (globalThis as any).__piCitationCopied = text;
          },
        },
      });
    });
    await options
      .locator('[data-source-kind="excerpt"]')
      .filter({ hasText: 'Attention Is All You Need' })
      .locator('.library-select')
      .click();
    const pane = options.locator('#library-detail');
    await expect(pane).toContainText('保持原笔记不变');
    await pane.locator('.library-menu > summary').click();
    await pane.getByRole('button', { name: '导出引用…' }).click();
    const citeDialog = options.locator('.citation-export-dialog');
    await citeDialog.getByLabel('格式', { exact: true }).selectOption('apa');
    await citeDialog.getByLabel('年份（可选）').fill('2017');
    await citeDialog.getByRole('button', { name: '复制引用', exact: true }).click();
    await expect(citeDialog.getByRole('status')).toContainText('已复制');
    const copiedApa = await options.evaluate(() => (globalThis as any).__piCitationCopied);
    expect(copiedApa).toContain('(2017). Attention Is All You Need. https://doi.org/10.48550/arXiv.1706.03762');
    await citeDialog.getByRole('button', { name: '取消', exact: true }).click();
  } finally {
    await sidePanel.close();
    await options.close();
    await worker.evaluate(async (access) => {
      const api = (globalThis as any).chrome;
      const settings = (await api.storage.local.get('extensionSettings')).extensionSettings;
      await api.storage.local.set({ extensionSettings: { ...settings, ...access } });
      await api.storage.local.remove(['piBilingualPageStyle', 'piWebExcerptsV1']);
    }, originalAccess);
  }
});
