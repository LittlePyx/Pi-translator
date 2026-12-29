import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { buildSync } from 'esbuild';
import {
  ARTICLE_FIXTURE_URL,
  clearBrowserSelection,
  closeVisibleTranslationSurfaceForCleanup,
  context,
  createLinkedPdf,
  createTwoPageTextPdf,
  expect,
  extensionId,
  installEdgeExtensionHooks,
  OVERLEAF_FIXTURE_URL,
  page,
  replaceStoredApiKeys,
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
    await expect(vocabBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(vocabBtn).toHaveClass(/active/);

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

test('Overleaf translates a Chinese draft with citations and preserves protected LaTeX before polishing', async () => {
  const overleafPage = await context.newPage();
  const popupPage = await context.newPage();
  const overleafUrl = 'https://www.overleaf.com/project/pi-academic-writing-e2e';
  try {
    await overleafPage.route(overleafUrl, (route) =>
      route.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: `<!doctype html><html><body style="padding:60px;font:16px sans-serif">
          <div class="cm-editor"><div class="cm-content">
            <p id="cn-draft">本文提出了一种自适应感知策略~\\cite{smith2024}，用于最小化 $\\mathcal{L}(x_i)$。</p>
            <p id="en-draft">We propose a method that makes the training objective smaller.</p>
          </div></div>
        </body></html>`,
      }),
    );
    await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
    await popupPage.evaluate(async (url) => {
      const api = (globalThis as any).chrome;
      await api.runtime.sendMessage({
        type: 'UPSERT_DOCUMENT_TERM',
        payload: {
          pageUrl: url,
          term: { source: 'adaptive sensing', target: '自适应感知' },
        },
      });
    }, overleafUrl);
    await overleafPage.goto(overleafUrl);
    await overleafPage.bringToFront();

    const beforeCnCount = textRequests.length;
    await overleafPage.evaluate(() => {
      const el = document.getElementById('cn-draft')!;
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = window.getSelection()!;
      sel.removeAllRanges();
      sel.addRange(range);
      document.dispatchEvent(new Event('selectionchange'));
    });
    const overleafOverlay = overleafPage.locator('#tex-selection-translator-root');
    await expect(overleafOverlay).toHaveAttribute('data-pi-view', 'trigger');
    await overleafOverlay.locator('.trigger').click();
    await expect(overleafOverlay).toHaveAttribute('data-pi-view', 'card');
    await expect.poll(() => textRequests.length).toBeGreaterThan(beforeCnCount);
    await expect(overleafOverlay.locator('.body')).toContainText('adaptive method');
    const cnRequestStr = JSON.stringify(textRequests.slice(beforeCnCount));
    expect(cnRequestStr).toContain('to en.');
    expect(cnRequestStr).toContain('自适应感知');
    expect(cnRequestStr).toContain('adaptive sensing');
    expect(cnRequestStr).toMatch(/⟦[A-Z0-9]+_0001⟧/);
    expect(cnRequestStr).toMatch(/⟦[A-Z0-9]+_0002⟧/);

    const beforePolishCount = textRequests.length;
    await overleafPage.evaluate(() => {
      const el = document.getElementById('en-draft')!;
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = window.getSelection()!;
      sel.removeAllRanges();
      sel.addRange(range);
      document.dispatchEvent(new Event('selectionchange'));
    });
    await expect(overleafOverlay).toHaveAttribute('data-pi-view', 'trigger');
    await overleafOverlay.locator('.trigger').click();
    await expect(overleafOverlay.locator('.body')).toBeVisible();
    await overleafOverlay.locator('details.more > summary').click();
    const polishButton = overleafOverlay.getByRole('button', { name: '英文润色（保留 LaTeX）' });
    await expect(polishButton).toBeVisible();
    const beforePolishClick = textRequests.length;
    await polishButton.click();
    await expect.poll(() => textRequests.length).toBeGreaterThan(beforePolishClick);
    const polishRequestStr = JSON.stringify(textRequests.at(-1));
    expect(polishRequestStr).toContain('to en.');
    expect(polishRequestStr).toContain('publication-grade academic English');
    await expect(overleafOverlay.locator('.body')).toBeVisible();
  } finally {
    await overleafPage.close();
    await popupPage.close();
  }
});

test('Hugging Face and ACL paper buttons open the matched document in the reader', async () => {
  const paperPage = await context.newPage();
  const hfPaperUrl = 'https://huggingface.co/papers/2312.00752';
  const aclPaperUrl = 'https://aclanthology.org/2023.acl-long.1/';
  try {
    await paperPage.route(hfPaperUrl, (route) =>
      route.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: `<!doctype html><html><body><a href="https://arxiv.org/pdf/2001.00001">Related</a><div><a id="paper" href="https://arxiv.org/pdf/2312.00752">View PDF</a></div></body></html>`,
      }),
    );
    await paperPage.route(aclPaperUrl, (route) =>
      route.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: `<!doctype html><html><body><div class="acl-paper-link-block"><a class="btn-primary" href="https://aclanthology.org/2023.acl-long.1.pdf">PDF</a></div></body></html>`,
      }),
    );
    const academicBundle = buildSync({
      stdin: {
        contents:
          "import { enhanceAcademicPaperLinks } from './core/content/academic-paper-links'; (window as any).__piEnhancePaper = enhanceAcademicPaperLinks;",
        resolveDir: process.cwd(),
        loader: 'ts',
      },
      bundle: true,
      write: false,
      format: 'iife',
      logLevel: 'silent',
    }).outputFiles[0]!.text;

    for (const [url, platform, expectedPdf] of [
      [hfPaperUrl, 'huggingface', 'https://arxiv.org/pdf/2312.00752'],
      [aclPaperUrl, 'acl', 'https://aclanthology.org/2023.acl-long.1.pdf'],
    ] as const) {
      await paperPage.goto(url);
      await paperPage.addScriptTag({ content: academicBundle });
      await paperPage.evaluate(() => {
        (window as any).__piOpenedPdf = '';
        (window as any).__piEnhancePaper({
          doc: document,
          onOpenPdf: (pdfUrl: string) => {
            (window as any).__piOpenedPdf = pdfUrl;
          },
        });
      });
      const entryBtn = paperPage.locator(`button[data-pi-academic-pdf-entry="${platform}"]`);
      await expect(entryBtn).toBeVisible();
      await expect(entryBtn).toContainText('用 Pi 阅读');
      await expect(entryBtn).toHaveAttribute('data-pi-pdf-url', expectedPdf);
      await entryBtn.click();
      expect(await paperPage.evaluate(() => (window as any).__piOpenedPdf)).toBe(expectedPdf);

      if (platform === 'huggingface') {
        // The route changes before the site replaces its old download link.
        const opening = await entryBtn.evaluate((button: HTMLButtonElement) => {
          (window as any).__piOpenedPdf = '';
          history.pushState({}, '', '/papers/2201.00001');
          button.click();
          return (window as any).__piOpenedPdf;
        });
        expect(opening).toBe('');
        await expect(entryBtn).toHaveCount(0);
        const next = 'https://arxiv.org/pdf/2201.00001';
        await paperPage.locator('#paper').evaluate((link, href) => link.setAttribute('href', href), next);
        await expect(entryBtn).toHaveCount(1);
        await expect(entryBtn).toHaveAttribute('data-pi-pdf-url', next);
        await entryBtn.click();
        expect(await paperPage.evaluate(() => (window as any).__piOpenedPdf)).toBe(next);
      }
    }
  } finally {
    await paperPage.close();
  }
});

test('a second and third click on the paragraph reuse the existing bilingual result', async () => {
  const worker = context.serviceWorkers()[0]!;
  const articlePage = await context.newPage();
  const previous = await worker.evaluate(async () =>
    (await (globalThis as any).chrome.storage.local.get('extensionSettings')).extensionSettings);
  try {
    await worker.evaluate(async () => {
      const api = (globalThis as any).chrome;
      const settings = (await api.storage.local.get('extensionSettings')).extensionSettings;
      await api.storage.local.set({
        extensionSettings: {
          ...settings,
          generalPageMode: 'allowlist',
          siteAllowlist: ['www.overleaf.com'],
          paragraphShortcut: 'alt',
        },
      });
    });
    await articlePage.route(ARTICLE_FIXTURE_URL, (route) =>
      route.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: `<!doctype html><html><body style="padding:40px"><main><article>
          <p id="article-intro">Consistent terminology makes complex academic papers easier to follow across sections.</p>
          <p id="article-second">A second paragraph stays untranslated during spot paragraph reading.</p>
        </article></main></body></html>`,
      }),
    );
    await articlePage.goto(ARTICLE_FIXTURE_URL);
    await worker.evaluate(async (url) => {
      const api = (globalThis as any).chrome;
      const tabs = await api.tabs.query({});
      const tab = tabs.filter((candidate: any) => candidate.url === url).at(-1);
      await api.scripting.executeScript({ target: { tabId: tab.id }, files: ['content-scripts/general.js'] });
    }, ARTICLE_FIXTURE_URL);
    await expect(articlePage.locator('#tex-selection-translator-root')).toHaveCount(1);
    const intro = articlePage.locator('#article-intro');
    const inlineTrans = articlePage.locator('#article-intro + [data-pi-bilingual-translation]');
    await intro.click({ modifiers: ['Alt'] });
    await expect(inlineTrans).toBeVisible();
    await expect(inlineTrans).not.toHaveAttribute('data-pi-bilingual-hidden', /.*/);
    const afterSpotTranslateCount = textRequests.length;

    await intro.click({ modifiers: ['Alt'] });
    await expect(inlineTrans).toHaveAttribute('data-pi-bilingual-hidden', '');
    expect(textRequests.length).toBe(afterSpotTranslateCount);

    await intro.click({ modifiers: ['Alt'] });
    await expect(inlineTrans).not.toHaveAttribute('data-pi-bilingual-hidden', /.*/);
    expect(textRequests.length).toBe(afterSpotTranslateCount);
  } finally {
    await worker.evaluate(async extensionSettings => {
      await (globalThis as any).chrome.storage.local.set({ extensionSettings });
    }, previous);
    await articlePage.close();
  }
});

test('keyboard preview, jump and return use the original PDF page', async () => {
  const readerPage = await context.newPage();
  try {
    await readerPage.setViewportSize({ width: 1100, height: 780 });
    await readerPage.goto(`chrome-extension://${extensionId}/pdf.html`);
    await readerPage.locator('#file-input').setInputFiles({
      name: 'peek-linked-paper.pdf',
      mimeType: 'application/pdf',
      buffer: createLinkedPdf(),
    });
    const firstPdfPage = readerPage.locator('.pdf-page[data-page-number="1"]');
    await expect(firstPdfPage).toHaveAttribute('data-rendered', 'ready');
    await expect(firstPdfPage).toHaveAttribute('data-link-count', '3');
    const internalLink = firstPdfPage.locator('.pdf-link-layer a[aria-label="跳转到第 4 页"]');
    await internalLink.focus();
    await readerPage.keyboard.press('Alt+Enter');
    const peekCard = readerPage.locator('.pdf-link-peek-card');
    await expect(peekCard).toBeVisible();
    await expect(peekCard).toContainText('引用预览 · 第 4 页');
    await expect(peekCard.locator('canvas')).toBeVisible();
    await expect(readerPage.locator('#page-number')).toHaveValue('1');
    await peekCard.locator('.pdf-link-peek-jump').click();
    await expect(peekCard).toHaveCount(0);
    await expect(readerPage.locator('#page-number')).toHaveValue('4');
    await expect(readerPage.locator('#pdf-link-return')).toHaveText('← 返回第 1 页');
  } finally {
    await readerPage.close();
  }
});

test('quick lookup uses a ready browser language pack without sending the formula to a provider', async () => {
  const worker = context.serviceWorkers()[0]!;
  const popupPage = await context.newPage();
  const originalState = await worker.evaluate(async () => {
    const api = (globalThis as any).chrome;
    const [local, session] = await Promise.all([
      api.storage.local.get(['extensionSettings', 'apiKeysByProfile', 'apiKey', 'deepseekApiKey']),
      api.storage.session.get(['apiKeysByProfile', 'apiKey', 'deepseekApiKey']),
    ]);
    return { local, session };
  });
  try {
    await replaceStoredApiKeys({});
    await worker.evaluate(() => {
      (globalThis as any).Translator = {
        availability: async ({ sourceLanguage, targetLanguage }: { sourceLanguage: string; targetLanguage: string }) =>
          sourceLanguage === 'en' && targetLanguage === 'zh-Hans' ? 'available' : 'unavailable',
        create: async () => ({
          translate: async (input: string) =>
            input.replace('The loss', '损失').replace('converges linearly.', '线性收敛。'),
          destroy: () => {},
        }),
      };
    });
    const beforeLocalAiCount = textRequests.length;
    await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
    const lookupInput = popupPage.locator('#quick-lookup-input');
    await expect(lookupInput).toBeVisible();
    await lookupInput.fill('The loss $x_i$ converges linearly.');
    await lookupInput.press('Enter');
    const lookupResult = popupPage.locator('#quick-lookup-result');
    await expect(lookupResult.locator('.pi-quick-lookup-badge')).toHaveText('端侧离线');
    await expect(lookupResult).toContainText('损失');
    await expect(lookupResult).toContainText('线性收敛');
    expect(textRequests.length).toBe(beforeLocalAiCount);
  } finally {
    await worker.evaluate(async (snapshot) => {
      delete (globalThis as any).Translator;
      const api = (globalThis as any).chrome;
      await api.storage.local.set(snapshot.local);
      await api.storage.session.set(snapshot.session);
    }, originalState);
    await replaceStoredApiKeys({ default: 'e2e-key', 'vision-e2e': 'e2e-vision-key' });
    await popupPage.close();
  }
});
