import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import type {Page} from '@playwright/test';
import {context, createMultilineTextPdf, createRasterPdf, createTwoPageTextPdf, expect, extensionId, installEdgeExtensionHooks, test, textRequests, visionRequests} from './support/edge-extension-fixture';
import {pdfDocumentTranslationSessionBlockSignature, pdfDocumentTranslationSessionDocumentKey, pdfDocumentTranslationSessionBehaviorKey} from '../../core/pdf/document-translation-session';

installEdgeExtensionHooks();
test.use({trace: 'off'});

async function restore(reader: Page, record: any, file: string | {name: string; mimeType: string; buffer: Buffer}) {
  const worker = context.serviceWorkers()[0]!;
  await worker.evaluate(async record => {
    const storage = (globalThis as any).chrome.storage;
    await storage.session.clear();
    await storage.local.set({pdfDocumentTranslationRetainedV1: [record]});
  }, record);
  const id = JSON.stringify(['pdf', record.documentKey, record.targetLanguage, record.sourceLanguage, record.style, record.contentMode]);
  await reader.goto(`chrome-extension://${extensionId}/pdf.html?restore=${encodeURIComponent(id)}`);
  await reader.locator('#file-input').setInputFiles(file);
  await expect(reader.locator('#pdf-document-translation')).toHaveAttribute('data-phase', 'complete');
}

async function exportLayout(reader: Page): Promise<Page> {
  const menu = reader.locator('#pdf-document-translation-copy-menu');
  if (await menu.getAttribute('open') === null) await menu.locator(':scope > summary').click();
  const popup = context.waitForEvent('page');
  await reader.locator('#pdf-document-translation-print-layout').click();
  const preview = await popup;
  await expect(preview.locator('body')).toHaveAttribute('data-pi-layout-ready', 'true', {timeout: 90_000});
  return preview;
}

async function expectNoClipping(preview: Page) {
  const overflow = await preview.locator('[data-layout-translation-page]').evaluateAll(elements => elements
    .filter(el => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1)
    .map(el => el.getAttribute('data-layout-translation-page')));
  expect(overflow).toEqual([]);
}

async function citationFixture(reader: Page, names: string[]) {
  const source = ['This result (Lake et al., 2017) holds.', 'The work is listed in this paragraph.'];
  const buffer = createTwoPageTextPdf(source[0]!, source[1]!, names);
  const signatures = source.map((text, index) => pdfDocumentTranslationSessionBlockSignature(index + 1, text, 0));
  const prose = '本段保留了修正过的文字，点击可以查看对应原文。';
  const translated = [prose.repeat(12) + '相关研究（Lake et al., 2017）。' + prose.repeat(8), '相应文献收录在这一段中。'];
  const record = {
    documentKey: pdfDocumentTranslationSessionDocumentKey('translated-citation-fixture'),
    targetLanguage: 'zh-CN', sourceLanguage: 'auto', style: 'academic', contentMode: 'auto',
    behaviorKey: pdfDocumentTranslationSessionBehaviorKey('mock'),
    sourceFingerprint: createHash('sha256').update(buffer).digest('hex'), documentSignatures: signatures,
    activity: 'complete', updatedAt: Date.now(),
    blocks: signatures.map((signature, index) => ({ signature, translatedText: translated[index], manualCorrection: true })),
  };
  await reader.setViewportSize({width: 1080, height: 680});
  await restore(reader, record, {name: 'citations.pdf', mimeType: 'application/pdf', buffer});
  await reader.locator('#pdf-document-translation-view-reading').click();
  const row = reader.locator('[data-translation-block]').first();
  await expect(row).toHaveText(translated[0]!);
  return { row, translated, pages: reader.locator('#pdf-document-translation-pages'),
    panel: reader.locator('#pdf-document-translation'), back: reader.locator('#pdf-link-return'),
    citation: row.locator('.pdf-translation-citation'), card: reader.locator('.pdf-link-peek-card') };
}

test('keeps correction and explanation outside translated text and returns to the cited line', async () => {
  const reader = await context.newPage();
  const requests = [textRequests.length, visionRequests.length];
  try {
    const { row, translated, pages, panel, back, citation, card } = await citationFixture(reader, ['cite.lake2017building']);
    await expect(citation).toHaveText('Lake et al., 2017');
    const position = () => pages.evaluate(el => el.scrollTop);
    const center = () => citation.evaluate(el => el.scrollIntoView({block: 'center'}));
    for (const width of [1080, 365]) {
      await reader.setViewportSize({width, height: 680});
      await center();
      const before = await position();
      await citation.hover();
      await expect(card.locator('canvas')).toBeVisible();
      await expect(card).toHaveAttribute('data-target-page', '2');
      await expect(reader.locator('#page-number')).toHaveValue('1');
      await reader.keyboard.press('Escape');
      await expect(card).toHaveCount(0);
      expect(await position()).toBe(before);
      const top = await row.evaluate(el => el.getBoundingClientRect().top);
      await row.hover({position: {x: 16, y: 18}});
      expect(await row.evaluate(el => {
        const tools = Array.from(el.querySelectorAll('.pdf-paragraph-actions button'), b => b.getBoundingClientRect());
        const bounds = el.getBoundingClientRect();
        return tools.length === 2 && tools.every(rect => rect.left >= 0 && rect.right <= bounds.left + 2 &&
          rect.width >= 24 && rect.height >= 24) && tools[0]!.bottom <= tools[1]!.top;
      })).toBe(true);
      const edit = row.locator('.pdf-paragraph-edit-action');
      await edit.focus();
      await expect(row.getByRole('button', {name: '解释本段'})).toBeVisible();
      expect(await edit.evaluate(button => button.getBoundingClientRect().top -
        button.closest('article')!.getBoundingClientRect().top)).toBeGreaterThanOrEqual(0);
      await center();
      expect(await row.evaluate(el => el.getBoundingClientRect().top)).toBeCloseTo(top, 0);
      await citation.focus();
      await citation.press('Alt+Enter');
      await expect(card.locator('canvas')).toBeVisible();
      await reader.keyboard.press('Tab');
      await reader.keyboard.press('Tab');
      await expect(card.locator('.pdf-link-peek-jump')).toBeFocused();
      await reader.keyboard.press('Enter');
      await expect(reader.locator('#page-number')).toHaveValue('2');
      await expect(panel).toBeHidden();
      await expect(back).toBeFocused();
      await expect(back).toHaveText('← 返回译文');
      expect(await back.evaluate(el => el.getBoundingClientRect().bottom <=
        document.getElementById('document-stage')!.getBoundingClientRect().top + 1)).toBe(true);
      await back.press('Enter');
      await expect(panel).toHaveAttribute('data-view-mode', 'reading');
      await expect(citation).toBeFocused();
      await expect.poll(position).toBe(before);
      await expect(row).toHaveText(translated[0]!);
    }
    // Position and open in one turn. A queued scroll notification from
    // before Enter must not close the preview. A later scroll must close it.
    const previousTop = await position();
    await citation.evaluate(el => {
      const pane = el.closest<HTMLElement>('#pdf-document-translation-pages')!;
      pane.scrollTop -= 12;
      el.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true, cancelable: true}));
    });
    expect(await position()).toBe(previousTop - 12);
    await expect(card.locator('canvas')).toBeVisible();
    await expect(citation).toHaveAttribute('aria-expanded', 'true');
    await pages.evaluate((el, top) => { el.scrollTop = top; }, previousTop);
    await expect(card).toHaveCount(0);
    await expect(citation).toHaveAttribute('aria-expanded', 'false');

    await citation.evaluate(el => {
      const range = document.createRange();
      range.selectNodeContents(el);
      getSelection()?.removeAllRanges();
      getSelection()?.addRange(range);
      (el as HTMLElement).click();
    });
    await expect(card).toHaveCount(0);
    expect(await reader.evaluate(() => getSelection()?.toString())).toBe('Lake et al., 2017');
    await reader.evaluate(() => getSelection()?.removeAllRanges());
    await row.locator('.pdf-paragraph-edit-action').click();
    const draft = reader.locator('#pdf-paragraph-editor textarea').first();
    await draft.fill('未保存的修正');
    await citation.dispatchEvent('click');
    await expect(card).toHaveCount(0);
    await expect(draft).toHaveValue('未保存的修正');
    expect([textRequests.length, visionRequests.length]).toEqual(requests);
  } finally { await reader.close(); }
});

test('returns from a translation search to the cited PDF page, then to the original citation', async () => {
  const reader = await context.newPage();
  const requests = [textRequests.length, visionRequests.length];
  try {
    const { panel, pages, back, citation, card } = await citationFixture(reader, ['cite.lake2017building']);
    await reader.setViewportSize({width: 380, height: 710});
    await citation.evaluate(el => el.scrollIntoView({block: 'center'}));
    const top = await pages.evaluate(el => el.scrollTop);
    await citation.press('Enter');
    await card.locator('.pdf-link-peek-jump').click();
    await expect(reader.locator('#page-number')).toHaveValue('2');
    await expect(panel).toBeHidden();
    await reader.keyboard.press('Control+f');
    await reader.locator('#pdf-search-scope').selectOption('translation');
    await reader.locator('#pdf-search-query').fill('相关研究');
    await expect(reader.locator('.pdf-search-translation-current')).toHaveCount(1);
    await expect(back).toHaveText('← 返回第 2 页');
    await expect(reader.locator('#pdf-search #pdf-link-return')).toBeVisible();
    await reader.setViewportSize({width: 1080, height: 710});
    await expect(reader.locator('.pdf-document-translation-title #pdf-link-return')).toBeVisible();
    await reader.setViewportSize({width: 380, height: 710});
    await back.click();
    await expect(reader.locator('#pdf-search')).toBeHidden();
    await expect(reader.locator('#pdf-search-query')).toHaveValue('相关研究');
    await expect(panel).toBeHidden();
    await expect(reader.locator('#page-number')).toHaveValue('2');
    await expect(back).toHaveText('← 返回译文');
    await back.press('Enter');
    await expect(citation).toBeFocused();
    await expect.poll(() => pages.evaluate(el => el.scrollTop)).toBe(top);
    await expect(back).toBeHidden();
    await expect(reader.locator('#page-number')).toHaveValue('1');

    // Reopening the reading view, unlike a history jump, keeps the PDF
    // positioned on the inspected page for the next comparison.
    await citation.press('Enter');
    await card.locator('.pdf-link-peek-jump').click();
    await expect(reader.locator('#page-number')).toHaveValue('2');
    await reader.locator('#translate-document').click();
    await expect(citation).toBeFocused();
    await expect(back).toBeHidden();
    await expect.poll(() => pages.evaluate(el => el.scrollTop)).toBe(top);
    await expect(reader.locator('#page-number')).toHaveValue('2');
    expect([textRequests.length, visionRequests.length]).toEqual(requests);
  } finally { await reader.close(); }
});

test('ambiguous translated citations keep paragraph navigation, including full-width panels', async () => {
  const reader = await context.newPage();
  const requests = [textRequests.length, visionRequests.length];
  try {
    const { row, panel, back, pages, card, citation } = await citationFixture(reader, ['cite.lake2017one', 'cite.lake2017two']);
    await expect(reader.locator('.pdf-page[data-page-number="1"]')).toHaveAttribute('data-link-count', '2');
    for (const width of [1080, 365]) {
      await reader.setViewportSize({width, height: 680});
      await row.hover({position: {x: 24, y: 35}});
      await expect(citation).toHaveCount(0);
      const top = await pages.evaluate(el => el.scrollTop);
      await row.press('Enter');
      await expect(reader.locator('.region-source-highlight').first()).toBeVisible();
      if (width > 620) await expect(panel).toHaveAttribute('data-view-mode', 'compare');
      else await expect(panel).toBeHidden();
      await expect(card).toHaveCount(0);
      await expect(back).toBeFocused();
      await back.click();
      await expect(panel).toBeVisible();
      await expect(panel).toHaveAttribute('data-view-mode', 'reading');
      await expect(row).toBeFocused();
      await expect.poll(() => pages.evaluate(el => el.scrollTop)).toBe(top);
    }
    expect([textRequests.length, visionRequests.length]).toEqual(requests);
  } finally { await reader.close(); }
});

test('keeps saved OCR paragraphs and page-only return when the scan has no reusable text layer', async () => {
  const reader = await context.newPage();
  const requests = [textRequests.length, visionRequests.length];
  const buffer = createRasterPdf('saved-ocr');
  const signatures = ['First scan paragraph', 'Original page unknown', 'Last scan paragraph']
    .map(text => pdfDocumentTranslationSessionBlockSignature(1, text, 0));
  const record = {
    documentKey: pdfDocumentTranslationSessionDocumentKey('scan-with-saved-reading'),
    targetLanguage: 'zh-CN', sourceLanguage: 'auto', style: 'academic', contentMode: 'auto',
    behaviorKey: pdfDocumentTranslationSessionBehaviorKey('mock'),
    sourceFingerprint: createHash('sha256').update(buffer).digest('hex'),
    documentSignatures: signatures, activity: 'complete', updatedAt: Date.now(),
    blocks: [
      { signature: signatures[2], translatedText: '最后一段人工修订，保留原式。', pageNumber: 1, manualCorrection: true },
      { signature: signatures[0], translatedText: '第一段已保存的扫描译文。'.repeat(28), pageNumber: 1 },
      { signature: signatures[1], translatedText: '此段没有页码，引用（Lake et al., 2017）不能猜测出处。' },
    ],
  };
  const worker = context.serviceWorkers()[0]!;
  const stored = () => worker.evaluate(async () =>
    (await (globalThis as any).chrome.storage.local.get('pdfDocumentTranslationRetainedV1')).pdfDocumentTranslationRetainedV1);
  try {
    await reader.setViewportSize({ width: 365, height: 680 });
    await restore(reader, record, { name: 'scan.pdf', mimeType: 'application/pdf', buffer });
    const rows = reader.locator('[data-translation-block]');
    const panel = reader.locator('#pdf-document-translation');
    const back = reader.locator('#pdf-link-return');
    const pages = reader.locator('#pdf-document-translation-pages');
    await expect(rows).toHaveCount(3);
    await expect(rows.first()).toHaveText(record.blocks[1]!.translatedText);
    await expect(rows.nth(1)).not.toHaveAttribute('role', 'link');
    await expect(rows.last()).toHaveText(record.blocks[0]!.translatedText);
    await expect(rows.last()).toHaveAttribute('data-manual-correction', '');
    await expect(pages.locator('.pdf-translation-citation, .pdf-paragraph-explain-action')).toHaveCount(0);
    await expect(reader.locator('#pdf-document-translation-status')).toContainText('点击段落查看原页');
    await rows.last().scrollIntoViewIfNeeded();
    const top = await pages.evaluate(el => el.scrollTop);
    expect(top).toBeGreaterThan(0);
    await rows.last().press('Enter');
    await expect(panel).toBeHidden();
    await expect(back).toBeFocused();
    await expect(reader.locator('.region-source-highlight')).toHaveCount(0);
    await expect(reader.locator('#notice[data-source-only="true"]')).toBeHidden();
    await back.click();
    await expect(rows.last()).toBeFocused();
    await expect.poll(() => pages.evaluate(el => el.scrollTop)).toBe(top);
    expect(await stored()).toEqual([record]);
    expect([textRequests.length, visionRequests.length]).toEqual(requests);
  } finally { await reader.close(); }
});

test('continues an oversized numbered list between complete items instead of clipping it', async ({}, info) => {
  test.setTimeout(90_000);
  const lines = Array.from({length: 12}, (_, i) => `${i + 1}. A numbered claim is complete.`);
  const buffer = createMultilineTextPdf(lines, {fontSize: 10, lineStep: 16});
  const signatures = lines.map(text => pdfDocumentTranslationSessionBlockSignature(1, text, 0));
  const paragraph = '这是一段用于分页验收的演示文本，说明编号列表在内容较长时应按完整条目跨页排列，并保持正常字号、阅读顺序与段落边界。';
  const record = {documentKey: pdfDocumentTranslationSessionDocumentKey('long-list-layout-fixture'),
    targetLanguage: 'zh-CN', sourceLanguage: 'auto', style: 'academic', contentMode: 'auto',
    behaviorKey: pdfDocumentTranslationSessionBehaviorKey('mock'),
    sourceFingerprint: createHash('sha256').update(buffer).digest('hex'),
    documentSignatures: signatures, activity: 'complete', updatedAt: Date.now(),
    blocks: signatures.map((signature, i) => ({signature, translatedText: `${i + 1}. ${paragraph.repeat(5)}式 $O(n+m)$。`}))};
  const reader = await context.newPage(); let preview: Page | undefined;
  try {
    await restore(reader, record, {name: '演示文本-长列表.pdf', mimeType: 'application/pdf', buffer});
    await expect(reader.locator('.pdf-document-translation-block')).toHaveCount(12);
    preview = await exportLayout(reader);
    await expect(preview.locator('[data-layout-block-id]')).toHaveCount(12);
    expect(await preview.locator('[data-layout-translation-page]').count()).toBeGreaterThan(1);
    await expectNoClipping(preview);
    await expect(preview.locator('.pi-math-inline')).toHaveCount(12);
    expect(await preview.locator('.pi-math-inline').evaluateAll(elements => elements.every(el => getComputedStyle(el).textIndent === '0px'))).toBe(true);
    expect(await preview.locator('[data-layout-block-id]').evaluateAll(elements => elements.map(el => el.textContent!.trim().match(/^\d+/u)![0]))).toEqual(lines.map((_, i) => String(i + 1)));
    await preview.screenshot({path: info.outputPath('long-list-pagination.png')});
    expect(textRequests.length + visionRequests.length).toBe(0);
  } finally {await preview?.close(); await reader.close();}
});

test('keeps a section hierarchy with its following paragraph through correction and every export', async ({}, info) => {
  test.setTimeout(90_000);
  const lines = ['The opening paragraph describes the experiment.', '3. Related research', '3.1. Gaussian Processes',
    'The next paragraph explains related methods.', '1. A CNP is permutation invariant.'];
  const buffer = createMultilineTextPdf(lines, {fontSize: 10, lineStep: 24});
  const signatures = lines.map(text => pdfDocumentTranslationSessionBlockSignature(1, text, 0));
  const sentence = '实验正文描述了数据、模型与评价过程。';
  const targets = [sentence.repeat(60), '3. 相关研究', '3.1. 高斯过程', sentence.repeat(30), '1. CNP 具有置换不变性。'];
  const record = {documentKey: pdfDocumentTranslationSessionDocumentKey('section-layout-fixture'),
    targetLanguage: 'zh-CN', sourceLanguage: 'auto', style: 'academic', contentMode: 'auto',
    behaviorKey: pdfDocumentTranslationSessionBehaviorKey('mock'),
    sourceFingerprint: createHash('sha256').update(buffer).digest('hex'), documentSignatures: signatures,
    activity: 'complete', updatedAt: Date.now(), blocks: signatures.map((signature, i) => ({signature, translatedText: targets[i]}))};
  const reader = await context.newPage(); let preview: Page | undefined;
  try {
    await reader.setViewportSize({width: 1200, height: 900});
    await restore(reader, record, {name: '演示文本-标题层级.pdf', mimeType: 'application/pdf', buffer});
    await reader.locator('#pdf-document-translation-view-reading').click();
    const chapter = reader.locator('[data-heading-level="1"]');
    await expect(chapter.locator('h2')).toHaveText('3. 相关研究');
    await expect(reader.locator('[data-heading-level="2"] h3')).toHaveText('3.1. 高斯过程');
    await expect(reader.locator('[data-list-item][data-heading-level]')).toHaveCount(0);
    await chapter.scrollIntoViewIfNeeded(); await chapter.hover(); await chapter.locator('.pdf-paragraph-edit-action').click();
    await reader.locator('#pdf-paragraph-editor textarea').first().fill('3. 相关研究（修订）');
    await reader.locator('#pdf-paragraph-editor-save').click();
    await expect(chapter.locator('h2')).toHaveText('3. 相关研究（修订）');
    await reader.setViewportSize({width: 300, height: 600});
    await chapter.scrollIntoViewIfNeeded();
    expect(await reader.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    await reader.screenshot({path: info.outputPath('heading-reading-narrow.png')});
    await reader.setViewportSize({width: 1200, height: 900});
    for (const [action, name] of [['pdf-document-translation-download-translation', 'translation.md'], ['pdf-document-translation-download-html', 'bilingual.html']]) {
      const menu = reader.locator('#pdf-document-translation-copy-menu');
      if (await menu.getAttribute('open') === null) await menu.locator(':scope > summary').click();
      const pending = reader.waitForEvent('download'); await reader.locator(`#${action}`).click();
      await (await pending).saveAs(info.outputPath(name!));
      const text = await readFile(info.outputPath(name!), 'utf8');
      expect(text).toContain(name!.endsWith('.md') ? '### 3. 相关研究（修订）' : '<h2 class="document-section-title">3. 相关研究（修订）</h2>');
      if (name!.endsWith('.html')) expect(text).toContain('<h3 class="document-section-title">3.1. Gaussian Processes</h3>');
    }
    preview = await exportLayout(reader);
    await expectNoClipping(preview);
    const lead = preview.locator('[data-layout-block-id="P1B2"]');
    const sectionPage = await lead.evaluate(el => el.closest('[data-layout-translation-page]')!.getAttribute('data-layout-translation-sequence'));
    for (const id of ['P1B3', 'P1B4']) expect(await preview.locator(`[data-layout-block-id="${id}"]`).evaluate(el => el.closest('[data-layout-translation-page]')!.getAttribute('data-layout-translation-sequence'))).toBe(sectionPage);
    expect(sectionPage).not.toBeNull(); // The complete section lead moved off the nearly full first page.
    await expect(preview.locator('[data-layout-list] [data-heading-level]')).toHaveCount(0);
    await preview.locator('[data-layout-translation-page]').last().screenshot({path: info.outputPath('heading-print.png')});
    expect(textRequests.length + visionRequests.length).toBe(0);
  } finally {await preview?.close(); await reader.close();}
});

test('reads and exports the complete CNP list without fragment labels or lost formulas', async ({}, info) => {
  test.skip(process.env.PI_CNP_PARAGRAPH_REPLAY !== '1', 'Local public-paper layout replay; no new model requests.');
  test.setTimeout(180_000);
  const checkpoint = JSON.parse(await readFile(path.resolve('output/pdf/paragraph-flow-2026-10-15/layout-replay-checkpoint.json'), 'utf8'));
  const root = path.resolve(process.env.PI_PDF_PRESENTATION_OUTPUT ?? 'output/pdf/paragraph-flow-2026-10-15');
  await mkdir(root, {recursive: true});
  const record = checkpoint.retained[0];
  const reader = await context.newPage(); let preview: Page | undefined;
  try {
    await reader.setViewportSize({width: 1350, height: 960});
    await reader.emulateMedia({reducedMotion: 'reduce'});
    await restore(reader, record, path.resolve('output/pdf/live-workflow-2026-10-15/source/conditional-neural-processes.pdf'));
    await expect(reader.locator('.pdf-document-translation-block')).toHaveCount(129);
    const first = reader.locator('[data-translation-block="P3B18"]');
    await expect(first).toContainText('CNP 是函数上的条件分布');
    await expect(first).toContainText('经验条件分布');
    await expect(first).toHaveAttribute('data-list-item', '');
    await expect(reader.locator('[data-translation-block="P3B19"]')).toHaveCount(0);
    await reader.locator('#pdf-document-translation-view-reading').click();
    await expect(reader.locator('[data-translation-block="P3B23"] > h2')).toHaveText('3. 相关研究');
    await expect(reader.locator('[data-translation-block="P3B24"] > h3')).toHaveText('3.1. 高斯过程');
    await expect(reader.locator('[data-translation-block="P5B9"] > h4')).toBeVisible();
    await expect(first.locator('h2,h3,h4')).toHaveCount(0);
    await reader.locator('[data-translation-block="P3B23"]').scrollIntoViewIfNeeded();
    await reader.screenshot({path: info.outputPath('cnp-heading-reading.png')});
    await first.scrollIntoViewIfNeeded();
    await reader.screenshot({path: info.outputPath('cnp-reading.png')});
    await reader.setViewportSize({width: 360, height: 800});
    await first.scrollIntoViewIfNeeded();
    expect(await reader.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    await reader.screenshot({path: info.outputPath('cnp-reading-narrow.png')});
    await reader.setViewportSize({width: 320, height: 745});
    const formulaRow = reader.locator('[data-translation-block="P3B2"]');
    await formulaRow.scrollIntoViewIfNeeded();
    expect(await formulaRow.evaluate(async row => {
      await document.fonts.ready;
      const expression = [...row.querySelectorAll<HTMLElement>('.pi-math-inline')].find(el => el.scrollWidth > el.clientWidth + 1);
      if (!expression) return false;
      const pages = row.closest<HTMLElement>('#pdf-document-translation-pages')!;
      expression.scrollLeft = expression.scrollWidth;
      return expression.scrollLeft > 0 && pages.scrollLeft === 0 && pages.scrollWidth <= pages.clientWidth + 1;
    })).toBe(true);
    await reader.setViewportSize({width: 1350, height: 960});
    preview = await exportLayout(reader);
    await expect(preview.locator('[data-layout-block-id]')).toHaveCount(129);
    await expect(preview.locator('[data-layout-source-page]')).toHaveCount(10);
    const group = preview.locator('[data-layout-list]').filter({has: preview.locator('[data-layout-block-id="P3B18"]')});
    await expect(group.locator('[data-layout-block-id]')).toHaveCount(3);
    await expect(group.locator('strong,small')).toHaveCount(0);
    await expect(group).toContainText('经验条件分布');
    const style = await group.locator('article').first().evaluate(el => ({
      border: getComputedStyle(el).borderLeftWidth, font: parseFloat(getComputedStyle(el).fontSize), margin: parseFloat(getComputedStyle(el).marginBottom),
    }));
    expect(style.border).toBe('0px'); expect(style.font).toBeGreaterThanOrEqual(14); expect(style.margin).toBeLessThan(8);
    expect(await group.locator('.pi-math-inline').evaluateAll(elements => elements.map(el => getComputedStyle(el).textIndent))).toEqual(
      Array(await group.locator('.pi-math-inline').count()).fill('0px'));
    await group.screenshot({path: info.outputPath('cnp-list-after.png')});
    const chapter = preview.locator('[data-layout-block-id="P3B23"]');
    await expect(chapter.locator('h2')).toHaveText('3. 相关研究');
    await expect(preview.locator('[data-layout-block-id="P3B24"] h3')).toHaveText('3.1. 高斯过程');
    const headingClip = await preview.locator('[data-layout-block-id="P3B23"], [data-layout-block-id="P3B24"], [data-layout-block-id="P3B25"]').evaluateAll(elements => {
      const boxes = elements.map(el => el.getBoundingClientRect());
      const x = Math.min(...boxes.map(r => r.left)), y = Math.min(...boxes.map(r => r.top));
      return {x: x + scrollX, y: y + scrollY, width: Math.max(...boxes.map(r => r.right)) - x, height: Math.max(...boxes.map(r => r.bottom)) - y};
    });
    await preview.screenshot({path: path.join(root, '标题层级-修正后.png'), fullPage: true, clip: headingClip});
    await preview.emulateMedia({media: 'print'});
    await expectNoClipping(preview);
    for (const number of ['1', '2', '3', '4']) await expect(preview.locator('.pi-equation-tag').filter({hasText: new RegExp(`^\\(${number}\\)$`, 'u')})).toHaveCount(1);
    const annotations = await preview.locator('math annotation').allTextContents();
    expect(annotations.some(text => text.includes('mathbb{R}'))).toBe(true);
    expect(annotations.some(text => text.includes('mathcal{L}'))).toBe(true);
    await writeFile(path.join(root, '原页对照-段落修正.html'), await preview.content());
    const client = await context.newCDPSession(preview);
    const pdf = await client.send('Page.printToPDF', {printBackground: true, preferCSSPageSize: true, displayHeaderFooter: false});
    await writeFile(path.join(root, '原页对照-段落修正.pdf'), Buffer.from(pdf.data, 'base64'));
    await writeFile(path.join(root, '段落列表-修正后.png'), await group.screenshot());
    expect(textRequests.length + visionRequests.length).toBe(0);
    await writeFile(info.outputPath('layout-review.json'), JSON.stringify({evidence: checkpoint.evidence, blocks: 129,
      sourcePages: 10, translationPages: await preview.locator('[data-layout-translation-page]').count(),
      listItems: 3, noClipping: true, equationNumbers: ['1', '2', '3', '4'], fontsRetained: true, modelRequests: 0}, null, 2));
  } finally {await preview?.close(); await reader.close();}
});
