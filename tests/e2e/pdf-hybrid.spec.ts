import type { Route } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { context, createMultiPageTextPdf, expect, extensionId, installEdgeExtensionHooks, test, textRequests, visionRequests } from './support/edge-extension-fixture';
import { hatnetHint } from './support/hatnet-replay';
import { openPdfTranslationOptions, openPdfTranslationSettings } from './support/pdf-controls';

installEdgeExtensionHooks();

const pages = [
  'The experiment measures reconstruction quality.',
  'The first paragraph describes the training data.',
  'F(x) = x + 1',
  'The second paragraph reports the main findings.',
  'F(x) = x + 2',
  'The authors discuss the limits of this method.',
];
const file = { name: 'mixed-content.pdf', mimeType: 'application/pdf',
  buffer: createMultiPageTextPdf(pages.map(text => ({text, top: 250}))) };
const visionUrl = 'https://www.overleaf.com/pi-translator-e2e-vision/**';
const textUrl = 'https://www.overleaf.com/pi-translator-e2e-api/chat/completions';
const respond = (route: Route, result: object) => route.fulfill({ json: {
  usage: {prompt_tokens: 20, completion_tokens: 10},
  choices: [{message: {content: JSON.stringify(result)}}],
} });

test('smart hybrid previews the selected pages, batches prose, and restores only actual image blocks', async ({}, info) => {
  const worker = context.serviceWorkers()[0]!;
  const saved = await worker.evaluate(async () => {
    const storage = (globalThis as any).chrome.storage;
    return {local: await storage.local.get('pdfDocumentTranslationRetainedV1'), session: await storage.session.get('pdfDocumentTranslationSessionsV1')};
  });
  const reset = () => worker.evaluate(async snapshot => {
    const storage = (globalThis as any).chrome.storage;
    await storage.session.remove('pdfDocumentTranslationSessionsV1');
    await storage.local.remove('pdfDocumentTranslationRetainedV1');
    await storage.session.set(snapshot.session);
    await storage.local.set(snapshot.local);
  }, saved);
  const images: string[] = [];
  const batches: string[][] = [];
  const imageHandler = async (route: Route) => {
    const body = route.request().postDataJSON();
    const prompt = body.messages[0].content.find((part: {type:string}) => part.type === 'text').text;
    const hint = hatnetHint(prompt);
    images.push(hint);
    const equation = hint.match(/F\(x\)\s*=\s*x\s*\+\s*(\d)/u);
    await respond(route, equation ? {
      formulaFormat: 'refs-v1', formulas: [{id: 'm1', latex: 'F(x)=x+' + equation[1], display: true}],
      recognizedText: '{{m1}}', translation: '{{m1}}', uncertainSpans: [],
    } : {recognizedText: hint, translation: '这是用于检验段落路由的中文译文。', formulaLatex: [], uncertainSpans: []});
  };
  const textHandler = async (route: Route) => {
    const body = route.request().postDataJSON();
    const user = JSON.parse(body.messages.find((msg: {role:string}) => msg.role === 'user').content);
    batches.push(user.segments.map((item: {text:string}) => item.text));
    await respond(route, {translation: '这是用于检验段落路由的中文译文。', detectedLanguage: 'en', warnings: [],
      segments: user.segments.map((item: {id:string}) => ({id:item.id, translation:'这是用于检验段落路由的中文译文。'}))});
  };
  await context.route(visionUrl, imageHandler);
  await context.route(textUrl, textHandler);
  const comparison = [];
  try {
    for (const mode of ['unified', 'hybrid', 'limited']) {
      const reader = await context.newPage();
      await reader.addInitScript(() => Object.defineProperty(File.prototype, 'lastModified', {get: () => 1700000009000}));
      await reader.setViewportSize({width: 1300, height: 850});
      const panel = reader.locator('#pdf-document-translation');
      const status = reader.locator('#pdf-document-translation-multimodal-status');
      const strategy = reader.locator('#pdf-document-translation-strategy');
      const start = reader.locator('#pdf-document-translation-primary');
      const open = async () => {
        await reader.goto(`chrome-extension://${extensionId}/pdf.html`);
        await reader.locator('#file-input').setInputFiles(file);
        await reader.locator('#translate-document').click();
      };
      try {
        await open();
        await expect(panel).toHaveAttribute('data-phase', 'ready');
        await expect(strategy).toHaveValue('unified');
        await expect(status).toContainText('预计 6 次请求');
        if (mode === 'limited') {
          await strategy.selectOption('hybrid');
          await openPdfTranslationOptions(reader);
          await reader.locator('#pdf-document-budget-details > summary').click();
          const limit = reader.locator('#pdf-document-request-limit');
          const usage = reader.locator('#pdf-document-request-usage');
          await limit.fill('2');
          await reader.locator('#pdf-document-trial > summary').click();
          const trial = reader.locator('#pdf-document-trial-block');
          await trial.selectOption({index:2});
          await expect(reader.locator('#pdf-document-trial-note')).toContainText('1 次视觉请求');
          await trial.selectOption({index:0});
          await expect(reader.locator('#pdf-document-trial-note')).toContainText('只发送本段文字');
          await reader.locator('#pdf-document-trial-start').click();
          await expect(panel).toHaveAttribute('data-phase','paused');
          await expect(status).toContainText('文字 3 段 · 预计发图 2 次');
          expect(batches).toEqual([[pages[0]]]);
          await start.click();
          await expect(reader.locator('#pdf-document-translation-status')).toContainText('任务请求上限');
          await expect(usage).toContainText('文字 2 次 · 视觉 0 次');
          expect(images).toHaveLength(0);
          await openPdfTranslationSettings(reader);
          await expect(strategy).toBeDisabled();
          await expect(status).toContainText('文字 0 段 · 预计发图 2 次');
          await limit.fill('4');
          await start.click();
          await expect(panel).toHaveAttribute('data-phase','complete', {timeout:30000});
          await expect(usage).toContainText('文字 2 次 · 视觉 2 次');
          expect(images).toHaveLength(2);
          expect(batches.flat()).toEqual(pages.filter(text => !text.startsWith('F(')));
          continue;
        }
        if (mode === 'hybrid') {
          await strategy.selectOption('hybrid');
          const range = reader.locator('#pdf-document-translation-range');
          await range.selectOption('current');
          await expect(status).toContainText('文字 1 段 · 预计发图 0 次');
          await range.selectOption('all');
          await expect(status).toContainText('文字 4 段 · 预计发图 2 次');
          await expect(status).toHaveAttribute('title', /少发 4 次/u);
          await expect(start).toHaveText('开始混合翻译');
          await panel.screenshot({path:info.outputPath('hybrid.png')});
          await reader.setViewportSize({width:360, height:740});
          await expect(strategy).toBeVisible();
          expect(await panel.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
          await panel.screenshot({path:info.outputPath('hybrid-narrow.png')});
          await reader.setViewportSize({width:1300, height:850});
        }
        expect([images.length, batches.length]).toEqual([0, 0]);
        const then = Date.now();
        await start.click();
        await expect(panel).toHaveAttribute('data-phase', 'complete', {timeout: 40000});
        comparison.push({mode, elapsedMs:Date.now()-then, images:images.length, batches:batches.map(b => b.length)});
        const expectedImages = mode === 'hybrid' ? 2 : 6;
        expect(images).toHaveLength(expectedImages);
        expect(batches).toEqual(mode === 'hybrid' ? [pages.filter(text => !text.startsWith('F('))] : []);
        const visual = panel.locator('[data-translation-mode="vision"]');
        await expect(visual).toHaveCount(expectedImages);
        if (mode === 'hybrid') {
          expect(images.every(hint => hint.includes('F(x)'))).toBe(true);
          await open();
          await expect(panel).toHaveAttribute('data-phase','complete');
          await expect(strategy).toHaveValue('hybrid');
          await expect(visual).toHaveCount(2);
          expect([images.length, batches.length]).toEqual([2, 1]);
        }
      } finally {
        await reader.close();
        await reset();
        images.length = batches.length = 0;
      }
    }
  } finally {
    await writeFile(info.outputPath('comparison.json'), JSON.stringify(comparison, null, 2));
    await context.unroute(visionUrl, imageHandler);
    await context.unroute(textUrl, textHandler);
  }
});

test('smart hybrid retains a draft with a missing citation and retries only its text', async () => {
  const reader = await context.newPage();
  const before = visionRequests.length;
  const sentence = 'Earlier methods [11] use a separate training set.';
  const draft = '先前的方法使用单独的训练集。';
  const corrected = '先前的方法 [11] 使用单独的训练集。';
  const sent: string[][] = [];
  const handle = async (route: Route) => {
    const body = route.request().postDataJSON();
    const request = JSON.parse(body.messages.find((msg:{role:string}) => msg.role === 'user').content);
    sent.push(request.segments.map((item:{text:string}) => item.text));
    const translation = sent.length === 1 ? draft : corrected;
    await respond(route, {translation, detectedLanguage:'en', warnings:[],
      segments:request.segments.map((item:{id:string}) => ({id:item.id, translation}))});
  };
  await context.route(textUrl, handle);
  try {
    await reader.goto(`chrome-extension://${extensionId}/pdf.html`);
    await reader.locator('#file-input').setInputFiles({name:'citation-trial.pdf', mimeType:file.mimeType,
      buffer:createMultiPageTextPdf([sentence, 'F(x) = x + 5'].map(text => ({text, top:250})))});
    await reader.locator('#translate-document').click();
    await reader.locator('#pdf-document-translation-strategy').selectOption('hybrid');
    await reader.locator('#pdf-document-trial > summary').click();
    await reader.locator('#pdf-document-trial-start').click();
    const row = reader.locator('[data-translation-block="P1B1"]');
    await expect(row).toHaveAttribute('data-translation-mode','review');
    await expect(row).toContainText(draft);
    await expect(row).toContainText('脚注或引文标记未对应：[11]');
    expect(sent).toEqual([[sentence]]);
    const retry = row.locator('.pdf-formula-review-retry');
    await expect(retry).toHaveAttribute('title','重新发送本段文字');
    await retry.click();
    await expect(row).toContainText(corrected);
    await expect(row).not.toHaveAttribute('data-translation-mode','review');
    expect(sent).toEqual([[sentence],[sentence]]);
    expect(visionRequests).toHaveLength(before);
  } finally {
    await context.unroute(textUrl, handle);
    await reader.close();
  }
});

test('previews real HATNet layout with smart hybrid without uploading content', async ({}, info) => {
  const paper = process.env.PI_PDF_REGRESSION_SOURCE;
  test.skip(!paper, 'Local HATNet paper required. No model calls.');
  const reader = await context.newPage();
  try {
    await reader.goto(`chrome-extension://${extensionId}/pdf.html`);
    await reader.locator('#file-input').setInputFiles(paper!);
    await reader.locator('#translate-document').click();
    const status = reader.locator('#pdf-document-translation-multimodal-status');
    await expect(status).toContainText('预计 71 次请求', {timeout:30000});
    await reader.locator('#pdf-document-translation-strategy').selectOption('hybrid');
    await expect(status).toContainText('文字 42 段 · 预计发图 29 次');
    await reader.locator('#pdf-document-translation').screenshot({path:info.outputPath('hatnet.png')});
    expect([textRequests.length, visionRequests.length]).toEqual([0,0]);
  } finally {
    await reader.close();
  }
});
