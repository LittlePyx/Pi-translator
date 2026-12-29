import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import type { Page, Route, TestInfo } from '@playwright/test';
import {
  context, createMultiPageTextPdf, createMultilineTextPdf, createCaptionedTableAndTextPdf, expect, extensionId, installEdgeExtensionHooks, test, textRequests, visionRequests,
} from './support/edge-extension-fixture';
import { pdfDocumentTranslationSessionBlockSignature, pdfDocumentTranslationSessionBehaviorKey, pdfDocumentTranslationSessionDocumentKey } from '../../core/pdf/document-translation-session';
import { readLocalPdfLayout } from '../support/local-pdf-layout';
import { clickPdfReaderAction } from './support/translation-controls';

installEdgeExtensionHooks({offline:true});
const worker = () => context.serviceWorkers()[0]!;
const flowFile = process.env.PI_FLOW_REGRESSION_SOURCE;
const replayFile = process.env.PI_PDF_READING_REPLAY;

async function openPaper(reader: Page, record: any, file: string) {
  await worker().evaluate(async record => {
    const storage = (globalThis as any).chrome.storage;
    await storage.session.remove('pdfDocumentTranslationSessionsV1');
    await storage.local.set({ pdfDocumentTranslationRetainedV1:[record], documentTranslationMemoryV1:{} });
  }, record);
  const { documentKey, targetLanguage, sourceLanguage, style, contentMode } = record;
  const id = JSON.stringify(['pdf', documentKey, targetLanguage, sourceLanguage, style, contentMode]);
  await reader.goto(`chrome-extension://${extensionId}/pdf.html?restore=${encodeURIComponent(id)}`);
  await reader.locator('#file-input').setInputFiles(file);
  await expect(reader.locator('#pdf-document-translation')).toHaveAttribute('data-phase', 'complete', { timeout: 40_000 });
  await reader.locator('#pdf-document-translation-view-reading').click();
  await reader.evaluate(() => document.fonts.ready.then(() => undefined));
}

test('pairs the Flows page 7 passage with page 5 equation 10 and figure 3 without sending the paper', async ({}, info) => {
  test.skip(!flowFile || !replayFile, 'Local paper and recorded translation required.');
  test.setTimeout(120_000);
  const fingerprint = createHash('sha256').update(readFileSync(flowFile!)).digest('hex');
  const record = JSON.parse(readFileSync(replayFile!, 'utf8')).records.find((row: any) => row.sourceFingerprint === fingerprint);
  expect(record).toBeTruthy();
  const reader = await context.newPage();
  const calls = [textRequests.length, visionRequests.length];
  const keys = ['extensionSettings', 'documentTranslationMemoryV1','pdfDocumentTranslationRetainedV1','piThemePreference'];
  const old = await worker().evaluate(keys => (globalThis as any).chrome.storage.local.get(keys), keys);
  try {
    await reader.addInitScript(() => {
      const scope = globalThis as any;
      const runtime = scope.chrome.runtime, send = runtime.sendMessage.bind(runtime);
      scope.passages = [];
      scope.generations = 0;
      runtime.sendMessage = (message: any, ...args: any[]) => {
        if (message?.type === 'PREVIEW_PASSAGE_EXPLANATION') scope.passages.push(structuredClone(message.payload.input));
        if (message?.type === 'GENERATE_PASSAGE_EXPLANATION') {
          scope.generations++;
          throw new Error('Generating from a local original is disabled in the test.');
        }
        return send(message, ...args);
      };
    });
    await worker().evaluate(async () => {
      const s = (globalThis as any).chrome.storage.local;
      const { extensionSettings } = await s.get('extensionSettings');
      extensionSettings.academicGlossary = [
        { source:'normalizing flow', target:'归一化流' }, { source:'Jacobian', target:'雅可比' },
        { source:'asymptotic', target:'渐近' }, { source:'never used here', target:'未出现' },
      ];
      await s.set({extensionSettings});
    });
    await reader.setViewportSize({width:1200,height:900});
    await openPaper(reader, record, flowFile!);
    const row = reader.locator('[data-reading-signature="' + record.documentSignatures[76] + '"]');
    await expect(row).toContainText('图 3');
    await row.evaluate(e => e.scrollIntoView({block:'center'}));
    await row.hover();
    await row.locator('.pdf-paragraph-explain-action').click();
    const dialog = reader.locator('.pi-passage-explanation[open]');
    const generate = dialog.getByRole('button', {name:'生成解释',exact:true});
    await expect(generate).toBeEnabled();
    const pages = reader.locator('#pdf-document-translation-pages');
    const top = () => pages.evaluate(e => e.scrollTop);
    const before = await top();
    const lastPreview = () => reader.evaluate(() => (globalThis as any).passages.at(-1));
    expect((await lastPreview()).sources.map((s:any) => s.originalText.slice(0,10))).toEqual(['Figure 3(b','Figure 3. ','(13) may a']);
    const equation = dialog.locator('.passage-reference').filter({hasText:'式（10）'});
    const figure = dialog.locator('.passage-reference').filter({hasText:'图 3'});
    await expect(figure).toHaveAttribute('data-included','true');
    await expect(equation).toHaveAttribute('data-included','false');
    await dialog.getByRole('button',{name:'符号与推导'}).click();
    await equation.click();
    await expect(dialog.locator('.passage-cited-text mark')).toHaveText('equation (10)');
    const canvas = dialog.locator('.passage-original canvas');
    await expect(canvas).toBeVisible();
    await expect(generate).toBeEnabled();
    expect((await lastPreview()).terms).toContainEqual({source:'asymptotic',target:'渐近'});
    expect((await lastPreview()).terms).not.toContainEqual({source:'Jacobian',target:'雅可比'});
    await reader.screenshot({path:info.outputPath('flows-p7-eq10-p5.png')});
    await dialog.getByRole('button',{name:'替换下段'}).click();
    await expect(generate).toBeEnabled();
    const updated = await lastPreview();
    expect(updated.sources[2].originalText).toContain('We consider a family');
    expect(updated.sources[2].translatedText).toContain('变换族');
    expect(updated.sources[2].translatedText).toContain('\\tag{10}');
    expect(updated.angle).toBe('formula');
    expect(updated.terms).toEqual([{source:'normalizing flow',target:'归一化流'},{source:'Jacobian',target:'雅可比'}]);
    expect(updated.sources).toHaveLength(3);
    expect(pdfDocumentTranslationSessionBlockSignature(5, updated.sources[2].originalText, 0)).toBe(record.documentSignatures[46]);
    expect(JSON.stringify(updated)).not.toMatch(/data:image|sourceFingerprint|\.pdf|sourceAnchor|eq-p5-|asymptotic|未出现/);
    await dialog.locator('summary').click();
    const terms = dialog.getByRole('checkbox', {name:'2 条术语'});
    await expect(terms).toBeChecked();
    await terms.uncheck();
    await expect(generate).toBeEnabled();
    expect((await lastPreview()).terms).toEqual([]);
    await expect(dialog.locator('.passage-terms')).toHaveCount(0);
    await terms.check();
    await expect(generate).toBeEnabled();
    expect(await lastPreview()).toEqual(updated);
    await dialog.locator('summary').click();
    const excerpt = dialog.locator('.passage-cited-text');
    const savedScroll = await excerpt.evaluate(el => { el.scrollTop = 52; return el.scrollTop; });
    expect(savedScroll).toBeGreaterThan(0);
    const jump = dialog.getByRole('button',{name:'查看原页'});
    await jump.click();
    await expect(dialog).toHaveCount(0);
    await expect(reader.locator('#page-number')).toHaveValue('5');
    const back = reader.locator('#pdf-link-return');
    await expect(back).toHaveText('← 返回解释');
    await reader.screenshot({path:info.outputPath('flows-original-p5.png')});
    await back.click();
    await expect(generate).toBeEnabled();
    await expect(jump).toBeFocused();
    await expect(canvas).toBeVisible();
    expect(await excerpt.evaluate(el => el.scrollTop)).toBe(savedScroll);
    await expect(equation).toHaveAttribute('data-included','true');
    await expect(dialog.locator('[data-passage-angle="formula"]')).toHaveAttribute('aria-pressed','true');
    expect(await lastPreview()).toEqual(updated);
    expect(Math.abs(await top() - before)).toBeLessThanOrEqual(2);
    await figure.click();
    await expect(canvas).toBeVisible();
    await expect(dialog.locator('.passage-cited-text mark')).toHaveText('Figure 3');
    await reader.screenshot({path:info.outputPath('flows-p7-figure.png')});
    await worker().evaluate(() => (globalThis as any).chrome.storage.local.set({piThemePreference:'dark'}));
    await expect(reader.locator('html')).toHaveAttribute('data-pi-theme','dark');
    await reader.screenshot({path:info.outputPath('flows-p7-figure-dark.png')});
    await worker().evaluate(() => (globalThis as any).chrome.storage.local.set({piThemePreference:'light'}));
    await expect(reader.locator('html')).toHaveAttribute('data-pi-theme','light');
    await reader.setViewportSize({width:360,height:700});
    await expect(canvas).toBeVisible();
    await dialog.screenshot({path:info.outputPath('flows-p7-360.png')});
    expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await reader.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    expect(await reader.locator('.pi-passage-explanation canvas').count()).toBe(0);
    expect(await reader.evaluate(() => (globalThis as any).generations)).toBe(0);
    const saved = await worker().evaluate(async () => (await (globalThis as any).chrome.storage.local.get('pdfDocumentTranslationRetainedV1')).pdfDocumentTranslationRetainedV1[0]);
    // Connecting the original reorders old saved blocks and fills these three
    // roles. No other change to any saved field is expected.
    const roles: Record<string, string> = {
      'block-1uhh16oy8s2ek': 'title', 'block-uf43pbe1osh7': 'authors', 'block-1s7cbs5w8sr4h': 'publication',
    };
    const bySignature = (rows: any[]) => Object.fromEntries(rows.map(b => [b.signature,b]));
    expect(saved.blocks).toHaveLength(record.blocks.length);
    expect(bySignature(saved.blocks)).toEqual(bySignature(record.blocks.map((b:any) =>
      roles[b.signature] ? {...b, paperRole:roles[b.signature]} : b)));
    expect(saved.documentSignatures).toEqual(record.documentSignatures);
    expect(saved.archivedBlocks ?? []).toEqual(record.archivedBlocks ?? []);
    expect([textRequests.length, visionRequests.length]).toEqual(calls);
    writeFileSync(info.outputPath('flows-verified.json'), JSON.stringify({
      sha256:fingerprint, block:record.documentSignatures[76], equation:record.documentSignatures[46],
      labels:updated.sources.map((s:any) => s.label), unchanged:saved.blocks.length, generations:0,
    }, null, 2));
  } finally {
    await reader.close();
    await worker().evaluate(async ({keys,old}) => {
      const s = (globalThis as any).chrome.storage.local;
      await s.remove(keys.filter(key => !(key in old)));
      await s.set(old);
    }, {keys,old});
  }
});

const simulatedApi = 'https://www.overleaf.com/pi-translator-e2e-api/**';
const samples = [
  'Figure 1. Estimates using the baseline method.',
  'Figure 2. Estimates using the proposed method.',
  'The first cohort shares an earlier condition.',
  'We compare Figure 1 with Figure 2 in the results.',
  'The later study uses the second cohort.',
];
async function fixture(info: TestInfo, table = false) {
  const buffer = table ? createCaptionedTableAndTextPdf('Table 1. Controlled measurements',
    [['Model','PSNR','Time'],['Model A','31.53','0.039 s'],['Model B','32.57','0.047 s']],
    'We compare the methods in Table 1. These are the results.')
    : createMultiPageTextPdf(samples.map(text => ({ text, top: 315 })));
  const file = info.outputPath('private-sample.pdf');
  writeFileSync(file, buffer);
  const {blocks} = await readLocalPdfLayout(file);
  expect(blocks.map(b => b.kind ?? 'prose')).toEqual(table ? ['table','prose'] : ['figure','figure','prose','prose','prose']);
  const documentSignatures = blocks.map(b => pdfDocumentTranslationSessionBlockSignature(b.pageNumber,b.text,0));
  const record = {
    documentKey:pdfDocumentTranslationSessionDocumentKey('passage-source-test'), targetLanguage:'ja', sourceLanguage:'auto',
    style:'academic', contentMode:'auto', behaviorKey:pdfDocumentTranslationSessionBehaviorKey('test'),
    activity:'complete', sourceFingerprint:createHash('sha256').update(buffer).digest('hex'), updatedAt:Date.now(), documentSignatures,
    blocks:blocks.map((b, i) => ({
      signature:documentSignatures[i], pageNumber:b.pageNumber,
      translatedText:table ? (i ? '表1で実験結果を比較します。' : '表1 測定結果') :
        ['図1 基準手法','図2 提案手法','調整済みの旧訳','図1と図2を比較します。','継続研究の結果'][i]!,
      ...(i===2 ? {manualCorrection:true} : {}),
    })),
  };
  return {record,file};
}

async function isolate(reader: Page) {
  const keys = ['pdfDocumentTranslationRetainedV1','documentTranslationMemoryV1','extensionSettings','uiLanguagePreference','piThemePreference','piPdfReadingStatesV1'];
  const old = await worker().evaluate(keys => (globalThis as any).chrome.storage.local.get(keys),keys);
  return async () => {
    await reader.close();
    await worker().evaluate(async ({keys,old}) => {
      const s = (globalThis as any).chrome.storage.local;
      await s.remove(keys.filter(key => !(key in old)));
      await s.set(old);
    },{keys,old});
  };
}

test('maps s2 to the exact chosen figure, restores each answer and never changes a global language or correction', async ({}, info) => {
  const {file,record} = await fixture(info);
  const reader = await context.newPage();
  const restore = await isolate(reader);
  const sent: any[] = [];
  const calls = [textRequests.length,visionRequests.length];
  const handler = async (route:Route) => {
    const data = route.request().postDataJSON();
    if (!data?.messages?.[0]?.content?.startsWith('Explain the first passage')) return route.fallback();
    sent.push(data);
    const text = ['第一组解释','第二组解释'][sent.length - 1]!;
    await route.fulfill({contentType:'application/json',body:JSON.stringify({
      choices:[{finish_reason:'stop',message:{content:JSON.stringify({points:[{kind:'source',text,sources:['s2']}]})}}],
    })});
  };
  await context.route(simulatedApi,handler);
  try {
    const originalLanguage = await worker().evaluate(async () => (await (globalThis as any).chrome.storage.local.get('extensionSettings')).extensionSettings.targetLanguage);
    expect(originalLanguage).not.toEqual('ja');
    await reader.setViewportSize({width:1040,height:800});
    await openPaper(reader,record,file);
    const row = reader.locator('[data-translation-block]').nth(3);
    await row.hover();
    await row.locator('.pdf-paragraph-explain-action').click();
    const dialog = reader.locator('.pi-passage-explanation[open]');
    const generate = dialog.getByRole('button',{name:'生成解释',exact:true});
    await expect(generate).toBeEnabled();
    const first = dialog.locator('.passage-reference').filter({hasText:'图 1'});
    const second = dialog.locator('.passage-reference').filter({hasText:'图 2'});
    await first.click();
    await expect(dialog.locator('canvas')).toBeVisible();
    await dialog.getByRole('button',{name:'替换上段'}).click();
    await expect(generate).toBeEnabled();
    await dialog.locator('summary').click();
    await expect(dialog.locator('.passage-preview')).toHaveCount(3);
    await expect(dialog.locator('.passage-preview').nth(1)).toContainText('baseline');
    expect(sent).toHaveLength(0);
    await generate.click();
    await expect(dialog).toContainText('第一组解释');
    expect(sent).toHaveLength(1);
    expect(sent[0].messages[0].content).toContain('in ja,');
    expect(JSON.parse(sent[0].messages[1].content).passages.map((p:any) => p.originalText)).toEqual([samples[3],samples[0],samples[4]]);
    expect(JSON.stringify(sent[0])).not.toMatch(/調整済み|proposed method|original-pdf|location|private-sample|data:image|\\.pdf|pageNumber|signature|第 1 页/);
    const cited = dialog.locator('.note-summary-sources button');
    await expect(cited).toHaveText('第 1 页 · 图 1');
    // The same citation id s2 must change its owner after a real source swap.
    await first.click();
    await dialog.getByRole('button',{name:'移出解释'}).click();
    await second.click();
    await dialog.getByRole('button',{name:'加入解释'}).click();
    await expect(dialog).not.toContainText('第一组解释');
    await expect(cited).toHaveCount(0);
    await generate.click();
    await expect(cited).toHaveText('第 2 页 · 图 2');
    await expect(dialog).toContainText('第二组解释');
    expect(JSON.parse(sent[1].messages[1].content).passages.map((p:any) => p.originalText)).toEqual([samples[3],samples[1],samples[4]]);
    await cited.click();
    await expect(reader.locator('#page-number')).toHaveValue('2');
    await reader.locator('#pdf-link-return').click();
    await expect(dialog).toContainText('已复用');
    await expect(cited).toBeFocused();
    await expect(dialog).toContainText('第二组解释');
    await second.click();
    await dialog.getByRole('button',{name:'移出解释'}).click();
    await first.click();
    await dialog.getByRole('button',{name:'加入解释'}).click();
    await expect(dialog).toContainText('已复用');
    await expect(cited).toHaveText('第 1 页 · 图 1');
    await expect(dialog).toContainText('第一组解释');
    await expect(dialog).not.toContainText('第二组解释');
    await dialog.getByRole('button',{name:'长难句拆解'}).click();
    await expect(cited).toHaveCount(0);
    await dialog.getByRole('button',{name:'综合含义'}).click();
    await expect(dialog).toContainText('已复用');
    expect(sent).toHaveLength(2);
    await dialog.getByRole('button',{name:'关闭',exact:true}).click();
    const saved = await worker().evaluate(() => (globalThis as any).chrome.storage.local.get(['pdfDocumentTranslationRetainedV1','extensionSettings']));
    expect(saved.extensionSettings.targetLanguage).toBe(originalLanguage);
    expect(saved.pdfDocumentTranslationRetainedV1[0].blocks).toContainEqual(record.blocks[2]);
    expect([textRequests.length, visionRequests.length]).toEqual(calls);
  } finally {
    await context.unroute(simulatedApi, handler);
    await restore();
  }
});

test('previews a local table, switches to current text only and returns to an English dark narrow reader', async ({},info) => {
  const {record,file} = await fixture(info,true);
  const reader = await context.newPage();
  const restore = await isolate(reader);
  const calls = [textRequests.length,visionRequests.length];
  try {
    await worker().evaluate(() => (globalThis as any).chrome.storage.local.set({uiLanguagePreference:'en',piThemePreference:'dark'}));
    await reader.setViewportSize({width:360,height:640});
    await openPaper(reader,record,file);
    const row = reader.locator('[data-translation-block]').nth(1);
    await row.hover();
    await row.locator('.pdf-paragraph-explain-action').click();
    const dialog = reader.locator('.pi-passage-explanation[open]');
    const table = dialog.locator('.passage-reference');
    await expect(table).toHaveText('Table 1 · Page 1');
    await table.focus();
    await table.press('Enter');
    await expect(dialog.locator('canvas')).toBeVisible();
    await expect(dialog.locator('.passage-cited-text mark')).toHaveText('Table 1');
    await dialog.screenshot({path:info.outputPath('table-preview-en-dark-360.png')});
    await dialog.getByRole('button',{name:'Remove from context'}).click();
    await dialog.locator('summary').click();
    await expect(dialog.locator('.passage-preview')).toHaveCount(1);
    await dialog.getByRole('button',{name:'View PDF page'}).click();
    const back = reader.locator('#pdf-link-return');
    await expect(back).toHaveText('← Back to explanation');
    await back.click();
    await expect(dialog.getByRole('button',{name:'View PDF page'})).toBeFocused();
    await expect(table).toHaveAttribute('data-included','false');
    await expect(dialog.locator('.passage-preview')).toHaveCount(1);
    await expect(dialog.locator('canvas')).toBeVisible();
    expect(await dialog.evaluate(e => e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1);
    // Japanese translations can share Han characters with Chinese controls.
    await expect(dialog.locator('.passage-preview')).toContainText('表1で実験結果を比較します。');
    expect((await dialog.locator('button,summary,h2,label,strong,[role="status"]').allTextContents()).join(' ')).not.toMatch(/[\u4e00-\u9fff]/u);
    expect([textRequests.length,visionRequests.length]).toEqual(calls);
  } finally { await restore(); }
});

test('ignores delayed previews, protects an unfinished source note, and keeps the selection on return', async ({},info) => {
  const {record,file} = await fixture(info);
  const reader = await context.newPage();
  const restore = await isolate(reader);
  const calls = [textRequests.length,visionRequests.length];
  try {
    await reader.setViewportSize({width:1080,height:780});
    await openPaper(reader,record,file);
    await reader.evaluate(() => {
      const scope = globalThis as any, runtime = scope.chrome.runtime;
      const send = runtime.sendMessage.bind(runtime);
      scope.previews = [];
      runtime.sendMessage = async (message:any,...args:any[]) => {
        if (message?.type !== 'PREVIEW_PASSAGE_EXPLANATION') return send(message,...args);
        const first = !scope.previews.length;
        scope.previews.push(structuredClone(message.payload.input));
        const reply = await send(message,...args);
        if (first) {
          await new Promise<void>(resolve => {scope.releasePreview=resolve;});
          scope.oldPreviewReleased=true;
          return {...reply,data:{...reply.data,model:'OUTDATED-PREVIEW'}};
        }
        return reply;
      };
    });
    const row = reader.locator('[data-translation-block]').nth(3);
    await row.hover();
    await row.locator('.pdf-paragraph-explain-action').click();
    const dialog = reader.locator('.pi-passage-explanation[open]');
    await expect.poll(() => reader.evaluate(() => !!(globalThis as any).releasePreview)).toBe(true);
    const generate = dialog.getByRole('button',{name:'生成解释',exact:true});
    await expect(generate).toBeDisabled();
    await dialog.locator('.passage-reference').evaluateAll(controls => {
      (controls[1] as HTMLButtonElement).click();
      (controls[0] as HTMLButtonElement).click();
    });
    await expect(dialog.locator('canvas')).toHaveCount(1);
    await expect(dialog.locator('mark')).toHaveText('Figure 1');
    await dialog.getByRole('button',{name:'替换下段'}).click();
    await expect(generate).toBeEnabled();
    await reader.evaluate(() => (globalThis as any).releasePreview());
    await expect.poll(() => reader.evaluate(() => (globalThis as any).oldPreviewReleased)).toBe(true);
    await expect(dialog).not.toContainText('OUTDATED-PREVIEW');
    await expect(dialog.locator('.passage-reference').first()).toHaveAttribute('data-included','true');
    await dialog.getByRole('button',{name:'查看原页'}).click();
    await expect(reader.locator('#page-number')).toHaveValue('1');
    const back = reader.locator('#pdf-link-return');
    await expect(back).toHaveText('← 返回解释');
    await reader.locator('#pdf-annotation-mode').click();
    const layer = reader.locator('.pdf-page[data-page-number="1"] .textLayer');
    await expect(layer).toContainText('baseline');
    await layer.evaluate(node => {
      const range = document.createRange();
      range.selectNodeContents(node);
      getSelection()!.removeAllRanges();
      getSelection()!.addRange(range);
      document.dispatchEvent(new Event('selectionchange'));
    });
    await reader.locator('#tex-selection-translator-root .selection-annotate').click();
    const editor = reader.locator('.pdf-annotation-editor');
    const note = editor.locator('textarea');
    await note.fill('还没有保存的原文批注');
    // A shortcut or another controller must not pop history behind an editor.
    await back.evaluate((button:HTMLButtonElement) => button.click());
    await expect(note).toHaveValue('还没有保存的原文批注');
    await expect(back).toHaveText('← 返回解释');
    await expect(dialog).toHaveCount(0);
    await editor.getByRole('button',{name:'取消',exact:true}).click();
    await back.click();
    await expect(generate).toBeEnabled();
    await expect(dialog.locator('mark')).toHaveText('Figure 1');
    await expect(dialog.locator('.passage-reference').first()).toHaveAttribute('data-included','true');
    await expect(dialog.locator('canvas')).toHaveCount(1);
    const previews = await reader.evaluate(() => (globalThis as any).previews);
    expect(previews.at(-1)).toEqual(previews[1]);
    expect(JSON.stringify(previews)).not.toContain('还没有保存的原文批注');
    expect([textRequests.length,visionRequests.length]).toEqual(calls);
  } finally { await restore(); }
});

test('retains the fitted PDF canvas under reading mode and refits when the original really opens', async ({},info) => {
  const {record,file} = await fixture(info,true);
  const reader = await context.newPage();
  const restore = await isolate(reader);
  const calls = [textRequests.length,visionRequests.length];
  try {
    await reader.clock.install();
    await reader.setViewportSize({width:1472,height:920});
    await openPaper(reader,record,file);
    const panel = reader.locator('#pdf-document-translation');
    const paper = reader.locator('.pdf-page[data-page-number="1"]');
    const reading = reader.locator('#pdf-document-translation-view-reading');
    await reader.locator('#pdf-document-translation-view-compare').click();
    await clickPdfReaderAction(reader,'fit-width');
    await expect(reader.locator('#fit-width')).toHaveAttribute('aria-pressed','true');
    const margin = () => reader.evaluate(() => document.querySelector('#document-stage')!.clientWidth -
      document.querySelector('.pdf-page')!.clientWidth);
    await expect.poll(margin).toBeGreaterThan(50);
    await expect.poll(margin).toBeLessThan(90);
    await expect(paper).toHaveAttribute('data-rendered','ready');
    const original = await paper.elementHandle();
    if (!original) throw new Error('Missing fitted PDF page');
    const row = reader.locator('[data-translation-block]').nth(1);
    for (let i=0; i<2; i++) {
      await reading.click();
      await expect(panel).toHaveAttribute('data-view-mode','reading');
      await expect(reader.locator('#document-stage')).toHaveCSS('margin-right','0px');
      expect(await panel.evaluate(el => el.clientWidth)).toBeGreaterThanOrEqual(1470);
      // Cover both sides of the 120 ms fit debounce. A hidden original has
      // no new display width, so the actual mounted canvas must survive.
      await reader.clock.fastForward(450);
      expect(await original.evaluate(el => el.isConnected)).toBe(true);
      await row.click();
      await expect(panel).toHaveAttribute('data-view-mode','compare');
      await expect.poll(margin).toBeLessThan(90);
      await expect(paper.locator('.region-source-highlight')).toHaveCount(1);
      expect(await original.evaluate(el => el.isConnected)).toBe(true);
    }
    await reading.click();
    await row.hover();
    await row.locator('.pdf-paragraph-explain-action').click();
    const dialog = reader.locator('.pi-passage-explanation[open]');
    await dialog.locator('.passage-reference').click();
    await dialog.getByRole('button',{name:'查看原页'}).click();
    await expect(panel).toBeHidden();
    await expect(paper.locator('.region-source-highlight')).toHaveCount(1);
    await expect.poll(margin).toBeLessThan(90);
    expect(await paper.evaluate(el=>el.clientWidth)).toBeGreaterThan(1300);
    await reader.locator('#pdf-link-return').click();
    await expect(dialog.getByRole('button',{name:'查看原页'})).toBeFocused();
    await expect(reader.locator('#document-stage')).toHaveCSS('margin-right','0px');
    await reader.keyboard.press('Escape');
    await reader.locator('#pdf-document-translation-view-compare').click();
    await expect.poll(margin).toBeGreaterThan(50);
    await expect.poll(margin).toBeLessThan(90);
    expect([textRequests.length,visionRequests.length]).toEqual(calls);
  } finally { await restore(); }
});

test('locates a slow original on readiness, but never steals focus or scroll after takeover or return', async ({},info) => {
  const {record,file} = await fixture(info,true);
  const reader = await context.newPage();
  const restore = await isolate(reader);
  const calls = [textRequests.length,visionRequests.length];
  try {
    await reader.clock.install();
    await reader.setViewportSize({width:1000,height:620});
    await openPaper(reader,record,file);
    const paper = reader.locator('.pdf-page[data-page-number="1"]');
    const row = reader.locator('[data-translation-block]').nth(1);
    await row.hover();
    await row.locator('.pdf-paragraph-explain-action').click();
    const dialog = reader.locator('.pi-passage-explanation[open]');
    await dialog.locator('.passage-reference').click();
    const jump = dialog.getByRole('button',{name:'查看原页'});
    const back = reader.locator('#pdf-link-return');
    const highlight = paper.locator('.region-source-highlight');
    const stage = reader.locator('#document-stage');
    const hold = async () => {
      await expect(paper).toHaveAttribute('data-rendered','ready');
      // Pause just the read-only page readiness signal. No PDF, image or
      // translation requests are made by the clock or by releasing it.
      await paper.evaluate(el => {el.dataset.rendered='loading'});
      await jump.click();
      await expect(back).toHaveText('← 返回解释');
      await expect(highlight).toHaveCount(0);
    };
    const release = () => paper.evaluate(el => {el.dataset.rendered='ready'});
    await hold();
    await reader.clock.fastForward(3600);
    await expect(reader.locator('#notice')).not.toContainText('页面尚未渲染完成');
    await release();
    await expect(highlight).toHaveCount(1);
    await back.click();
    await expect(jump).toBeFocused();

    await hold();
    await stage.dispatchEvent('wheel',{deltaY:300});
    const scroll = await stage.evaluate(el => {el.scrollTop=el.scrollHeight; return el.scrollTop});
    await release();
    await reader.clock.fastForward(200);
    await expect(highlight).toHaveCount(0);
    expect(await stage.evaluate(el=>el.scrollTop)).toBe(scroll);
    await back.click();
    await expect(jump).toBeFocused();

    await hold();
    await back.click();
    await expect(jump).toBeFocused();
    await reader.clock.fastForward(3600);
    await release();
    await expect(reader.locator('#notice')).not.toContainText('页面尚未渲染完成');
    await expect(highlight).toHaveCount(0);
    await expect(jump).toBeFocused();
    await expect(dialog.locator('mark')).toHaveText('Table 1');

    // A stalled renderer must still report the failure. Its eventual
    // completion cannot resume a jump the reader has already abandoned.
    await hold();
    await reader.clock.fastForward(15_100);
    await expect(reader.locator('#notice')).toContainText('页面尚未渲染完成');
    await release();
    await expect(highlight).toHaveCount(0);
    await back.click();
    await expect(jump).toBeFocused();
    expect([textRequests.length,visionRequests.length]).toEqual(calls);
  } finally { await restore(); }
});

test('keeps the paragraph in place when the previous review screenshot arrives during an explanation', async ({},info) => {
  const {record,file} = await fixture(info,true);
  Object.assign(record.blocks[0]!,{formulaReviewMessage:'离线复核表 1 的截图'});
  const reader = await context.newPage();
  const restore = await isolate(reader);
  const calls = [textRequests.length,visionRequests.length];
  try {
    await reader.addInitScript(() => {
      const prototype = HTMLCanvasElement.prototype;
      const encode = prototype.toBlob;
      prototype.toBlob = function (callback, type, quality) {
        if (this.isConnected || !document.querySelector('.pdf-formula-review-details[open]')) {
          return encode.call(this,callback,type,quality);
        }
        prototype.toBlob = encode;
        (window as any).resumeCrop = () => encode.call(this,callback,type,quality);
      };
    });
    await reader.setViewportSize({width:1296,height:910});
    await openPaper(reader,record,file);
    const review = reader.locator('.pdf-formula-review-details');
    await expect(review).toHaveCount(1);
    if (await review.getAttribute('open') === null) await review.locator(':scope > summary').click();
    await expect(review).toHaveAttribute('open','');
    await expect.poll(()=>reader.evaluate(()=>!!(window as any).resumeCrop)).toBe(true);
    const row = reader.locator('[data-translation-block]').nth(1);
    await row.evaluate(el=>el.scrollIntoView({block:'center'}));
    await row.hover();
    const position = () => row.evaluate(el=>({
      offset:el.getBoundingClientRect().top,
      scroll:document.querySelector('#pdf-document-translation-pages')!.scrollTop,
      review:document.querySelector('.pdf-formula-review-details')!.getBoundingClientRect().height,
    }));
    const before = await position();
    await row.locator('.pdf-paragraph-explain-action').click();
    const dialog = reader.locator('.pi-passage-explanation[open]');
    await dialog.locator('.passage-reference').click();
    await expect(dialog.locator('canvas')).toBeVisible();
    await reader.evaluate(()=>(window as any).resumeCrop());
    await expect.poll(()=>review.locator('img').evaluate((el:HTMLImageElement)=>el.naturalWidth)).toBeGreaterThan(0);
    const check = async () => {
      const after = await position();
      expect(Math.abs(after.review-before.review)).toBeLessThanOrEqual(1);
      expect(Math.abs(after.scroll-before.scroll)).toBeLessThanOrEqual(2);
      expect(Math.abs(after.offset-before.offset)).toBeLessThanOrEqual(2);
    };
    await check();
    const jump = dialog.getByRole('button',{name:'查看原页'});
    await jump.click();
    await reader.locator('#pdf-link-return').click();
    await expect(jump).toBeFocused();
    await check();
    expect([textRequests.length,visionRequests.length]).toEqual(calls);
  } finally { await restore(); }
});

test('shows the full text for inspection in a single scroll area on a narrow reader', async ({},info) => {
  const {record,file} = await fixture(info,true);
  const translation = '表1で実験結果を比較します。'.repeat(80) + '末尾を確認。';
  Object.assign(record.blocks[1]!,{translatedText:translation,manualCorrection:true});
  const reader = await context.newPage();
  const restore = await isolate(reader);
  const calls = [textRequests.length,visionRequests.length];
  try {
    await reader.setViewportSize({width:320,height:565});
    await openPaper(reader,record,file);
    const row = reader.locator('[data-translation-block]').nth(1);
    await row.hover();
    await row.locator('.pdf-paragraph-explain-action').click();
    const dialog = reader.locator('.pi-passage-explanation[open]');
    await dialog.locator('summary').click();
    const paragraph = dialog.locator('.passage-preview').first();
    await expect(paragraph).toContainText(translation);
    expect(await paragraph.evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
    const body = dialog.locator('.pi-task-body');
    expect(await body.evaluate(el=>el.scrollHeight-el.clientHeight)).toBeGreaterThan(0);
    await body.evaluate(el=>{el.scrollTop=el.scrollHeight});
    await expect(dialog.locator('.passage-preview').last()).toBeInViewport();
    await expect(dialog.getByRole('button',{name:'生成解释'})).toBeInViewport();
    expect(await dialog.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
    expect([textRequests.length,visionRequests.length]).toEqual(calls);
  } finally { await restore(); }
});

test('uses the printed chapter label and the internal target instead of the serial in a PDF link name', async ({},info) => {
  const buffer = createMultiPageTextPdf([
    {text:'Figure 5.3: Errors in four networks.',top:320},
    {text:'The baseline measurement follows.',top:201},
    {text:'Figure 5.3 shows how the errors change.',top:118},
  ], {fromPage:3,toPage:1,name:'figure.caption.31',targetTop:98});
  const file = info.outputPath('chapters.pdf');
  writeFileSync(file,buffer);
  const {blocks} = await readLocalPdfLayout(file);
  expect(blocks).toHaveLength(3);
  const documentSignatures = blocks.map(b => pdfDocumentTranslationSessionBlockSignature(b.pageNumber,b.text,0));
  const record = {
    documentKey:pdfDocumentTranslationSessionDocumentKey('linked-caption'), targetLanguage:'zh-CN', sourceLanguage:'auto',
    style:'academic',contentMode:'auto',behaviorKey:pdfDocumentTranslationSessionBehaviorKey('test'),
    activity:'complete',sourceFingerprint:createHash('sha256').update(buffer).digest('hex'),updatedAt:Date.now(),
    documentSignatures, blocks:blocks.map((b,i)=>({
      signature:documentSignatures[i],pageNumber:b.pageNumber,translatedText:['图 5.3　四个网络的误差','基线测量','观察误差的变化'][i],
    })),
  };
  const reader = await context.newPage();
  const restore = await isolate(reader);
  const calls = [textRequests.length,visionRequests.length];
  try {
    await openPaper(reader,record,file);
    const row=reader.locator('[data-translation-block]').last();
    await row.hover();
    await row.locator('.pdf-paragraph-explain-action').click();
    const dialog=reader.locator('.pi-passage-explanation[open]');
    const ref=dialog.locator('.passage-reference');
    await expect(ref).toHaveText('图 5.3 · 第 1 页');
    await expect(ref).toHaveAttribute('data-included','false');
    await ref.click();
    await expect(dialog.locator('canvas')).toBeVisible();
    await expect(dialog.locator('mark')).toHaveText('Figure 5.3');
    await dialog.getByRole('button',{name:'加入解释'}).click();
    await dialog.locator('summary').click();
    await expect(dialog.locator('.passage-preview').last()).toContainText('四个网络的误差');
    await expect(dialog).not.toContainText('figure.caption.31');
    await dialog.locator('summary').click();
    const jump=dialog.getByRole('button',{name:'查看原页'});
    await jump.click();
    await expect(reader.locator('#page-number')).toHaveValue('1');
    const band=reader.locator('.pdf-page[data-page-number="1"] .region-source-highlight');
    await expect(band).toBeVisible();
    const ratio=await band.evaluate(el=>el.getBoundingClientRect().height/el.closest('.pdf-page')!.getBoundingClientRect().height);
    expect(ratio).toBeGreaterThan(.25);
    await reader.locator('#pdf-link-return').click();
    await expect(jump).toBeFocused();
    await expect(ref).toHaveAttribute('data-included','true');
    expect([textRequests.length,visionRequests.length]).toEqual(calls);
  } finally { await restore(); }
});

test('explains the original prose of a locked equation without exposing its draft or an edit button', async ({},info) => {
  const buffer = createMultilineTextPdf([
    'We define the residual block by the equation',
    'F(x) = g(x) + x         (6.2)',
    'where g has the structure shown in Figure 6.2.',
  ], { fontSize:12, lineStep:15 });
  const file = info.outputPath('mixed-formula.pdf');
  writeFileSync(file,buffer);
  const {blocks} = await readLocalPdfLayout(file);
  expect(blocks.map(b=>b.kind)).toEqual(['formula']);
  const source = blocks[0]!.text;
  const signature = pdfDocumentTranslationSessionBlockSignature(1,source,0);
  const draft = '待核对的残差表达式';
  const record = {
    documentKey:pdfDocumentTranslationSessionDocumentKey('mixed-formula'), targetLanguage:'zh-CN', sourceLanguage:'auto',
    style:'academic',contentMode:'auto',behaviorKey:pdfDocumentTranslationSessionBehaviorKey('test'),
    activity:'complete',sourceFingerprint:createHash('sha256').update(buffer).digest('hex'),updatedAt:Date.now(),
    documentSignatures:[signature],blocks:[{
      signature,pageNumber:1,translatedText:draft,formulaReviewMessage:'需核对原式',formulaReviewDraft:true,
    }],
  };
  const reader = await context.newPage();
  const restore = await isolate(reader);
  const calls = [textRequests.length,visionRequests.length];
  try {
    await openPaper(reader,record,file);
    const row = reader.locator('[data-translation-block]');
    await expect(row).toHaveAttribute('data-review-draft','');
    await expect(row.locator('.pdf-paragraph-edit-action')).toHaveCount(0);
    await row.hover();
    const action = row.locator('.pdf-paragraph-explain-action');
    await expect(action).toBeInViewport();
    expect(await action.evaluate(el => {
      const a = el.getBoundingClientRect();
      const b = el.closest('[data-translation-block]')!.getBoundingClientRect();
      return a.right <= b.right + 4 && a.top >= b.top - 4 && a.bottom <= b.top + 36;
    })).toBe(true);
    await action.click();
    const dialog = reader.locator('.pi-passage-explanation[open]');
    await expect(dialog.getByRole('button',{name:'生成解释',exact:true})).toBeEnabled();
    await dialog.locator('summary').click();
    await expect(dialog).toContainText(source);
    await expect(dialog).not.toContainText(draft);
    await reader.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(row).toHaveAttribute('data-review-draft','');
    await expect(row).toContainText(draft);
    expect([textRequests.length,visionRequests.length]).toEqual(calls);
  } finally { await restore(); }
});

test('does not open a late explanation after the reader starts editing the same paragraph', async ({},info) => {
  const {record,file}=await fixture(info);
  const reader=await context.newPage();
  const restore=await isolate(reader);
  const calls=[textRequests.length,visionRequests.length];
  try {
    await openPaper(reader,record,file);
    await reader.evaluate(()=>{
      const scope=globalThis as any, runtime=scope.chrome.runtime;
      const send=runtime.sendMessage.bind(runtime);
      runtime.sendMessage=async (message:any,...args:any[])=>{
        const reply=await send(message,...args);
        if (message?.type==='GET_DOCUMENT_MEMORY' && !scope.releaseRead) {
          await new Promise<void>(resolve=>{scope.releaseRead=resolve;});
          scope.readReleased=true;
        }
        return reply;
      };
    });
    const row=reader.locator('[data-translation-block]').nth(3);
    await row.hover();
    await row.locator('.pdf-paragraph-explain-action').click();
    await expect.poll(()=>reader.evaluate(()=>!!(globalThis as any).releaseRead)).toBe(true);
    await row.locator('.pdf-paragraph-edit-action').click();
    const draft=reader.locator('#pdf-paragraph-editor textarea').first();
    await draft.fill('仍在编辑的草稿');
    await reader.evaluate(()=>(globalThis as any).releaseRead());
    await expect.poll(()=>reader.evaluate(()=>(globalThis as any).readReleased)).toBe(true);
    await expect(reader.locator('.pi-passage-explanation[open]')).toHaveCount(0);
    await expect(draft).toBeFocused();
    await expect(draft).toHaveValue('仍在编辑的草稿');
    expect([textRequests.length,visionRequests.length]).toEqual(calls);
  } finally { await restore(); }
});
