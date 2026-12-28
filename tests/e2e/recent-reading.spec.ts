import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {context,expect,extensionId,installEdgeExtensionHooks,test,createTwoPageTextPdf,textRequests,visionRequests} from './support/edge-extension-fixture';
import {pdfDocumentTranslationSessionDocumentKey,pdfDocumentTranslationSessionBlockSignature,pdfDocumentTranslationSessionBehaviorKey} from '../../core/pdf/document-translation-session';
import {parseFormulaDocument} from '../../core/translation/formula-document';
import {retainedDocumentId} from '../../core/translation/fixed-document-storage';
installEdgeExtensionHooks();
const pdf=createTwoPageTextPdf('A fixed source for recent reading.','Standalone notes remain on the second page.');
const fingerprint=createHash('sha256').update(pdf).digest('hex'),id=createHash('sha256').update(`pdf-content:${fingerprint}`).digest('hex').slice(0,32);
const recentKey='piRecentPdfDocumentsV1',stateKey='piPdfReadingStatesV1',noteKey='piPdfReadingAnnotationsV1',retainedKey='pdfDocumentTranslationRetainedV1';
const overrideKey='piRecentPdfOverridesV1';
const keys=[recentKey,stateKey,noteKey,retainedKey,'bilingualPageTranslationRetainedV1',overrideKey];
const worker=()=>context.serviceWorkers()[0]!;
const stored=()=>worker().evaluate(async keys=>(await(globalThis as any).chrome.storage.local.get(keys)),keys);
const note={id:'existing-note',kind:'highlight',anchor:{kind:'text-quote',pageNumber:2,sourceText:'Standalone',prefix:'',suffix:' notes remain on the second page.'},sourceTitle:'Legacy note-only paper',note:'Keep this manually written note',createdAt:1,updatedAt:2};
async function isolate(){
  const before=await worker().evaluate(async()=>{const c=(globalThis as any).chrome;return{local:await c.storage.local.get(null),session:await c.storage.session.get(null)}});
  await worker().evaluate(async keys=>{const c=(globalThis as any).chrome;await c.storage.local.remove(keys);await c.storage.session.remove('apiKeysByProfile')},keys);
  return async()=>worker().evaluate(async before=>{const c=(globalThis as any).chrome;await c.storage.local.clear();await c.storage.session.clear();await c.storage.local.set(before.local);await c.storage.session.set(before.session)},before);
}

test('PDF home keeps local opening, links and recent papers reachable on short and narrow screens', async ({}, info) => {
  const restore = await isolate(), reader = await context.newPage();
  const home = `chrome-extension://${extensionId}/pdf.html`;
  const calls = textRequests.length + visionRequests.length;
  const papers = [
    'arXiv-2018-Deep Learning for Classical Japanese Literature.pdf',
    'Conditional Neural Processes.pdf',
    'Variational Inference with Normalizing Flows.pdf',
    'A'.repeat(110) + '.pdf',
  ];
  try {
    await worker().evaluate(async ({ recentKey, stateKey, papers }) => {
      const documents = {}, states = {};
      for (const [i, title] of papers.entries()) {
        const key = String(i + 1).repeat(32);
        Object.assign(documents, { [key]: { title, pageCount: 18, updatedAt: 10 - i } });
        Object.assign(states, { [key]: { pageNumber: i + 1, pageRatio: 0, zoomLevel: 1,
          fitWidth: false, sidebarExpanded: false, updatedAt: 10 - i } });
      }
      await (globalThis as any).chrome.storage.local.set({
        uiLanguagePreference: 'zh-CN', piThemePreference: 'light', [recentKey]: documents, [stateKey]: states,
      });
    }, { recentKey, stateKey, papers });
    await reader.setViewportSize({ width: 1200, height: 900 });
    await reader.goto(home);
    const recent = reader.locator('.pdf-empty-recent-card');
    await expect(recent).toHaveCount(4);
    await expect(recent.first()).toContainText(papers[0]!);
    await expect(recent.first()).toContainText('需选择原文件');
    await reader.screenshot({ path: info.outputPath('home-recent.png') });
    const library = reader.waitForEvent('popup');
    await reader.locator('.pdf-recent-header a').click();
    const options = await library;
    await expect(options.locator('[data-recent-id]').first()).toBeVisible();
    await options.close();

    await reader.setViewportSize({ width: 320, height: 460 });
    const stage = reader.locator('#document-stage');
    expect(await stage.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await expect(reader.locator('#empty-open')).toBeInViewport();
    const chooser = reader.waitForEvent('filechooser');
    await reader.locator('#empty-open').click();
    expect((await chooser).isMultiple()).toBe(false);
    const input = reader.locator('#pdf-url-open-input');
    await input.fill('not a valid PDF');
    await input.press('Enter');
    await expect(reader.locator('#notice')).toContainText('请输入有效的在线 PDF');
    await expect(input).toBeFocused();
    await recent.last().scrollIntoViewIfNeeded();
    await expect(recent.last()).toBeInViewport({ ratio: .95 });
    await recent.last().click();
    await expect(reader.locator('#pdf-open-context')).toBeVisible();
    await expect(reader.locator('.pdf-excerpt-source-preview')).toContainText(papers[3]!);
    await expect(reader.locator('#pdf-url-open-form')).toBeHidden();
    expect(await stage.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    expect(textRequests.length + visionRequests.length).toBe(calls);
  } finally { await reader.close(); await restore(); }
});

test('renames pure reading locally, cancels safely, keeps the name after reopening, and uses the narrow row menu',async({},info)=>{
  const restore=await isolate(),reader=await context.newPage(),options=await context.newPage(),calls=textRequests.length+visionRequests.length;
  try{
    await reader.goto(`chrome-extension://${extensionId}/pdf.html`);await reader.locator('#file-input').setInputFiles({name:'Original filename.pdf',mimeType:'application/pdf',buffer:pdf});await expect.poll(async()=>(await stored())[recentKey]?.[id]?.title).toBe('Original filename.pdf');await reader.close();
    await options.goto(`chrome-extension://${extensionId}/options.html#storage`);const row=options.locator(`[data-recent-id="${id}"]`),before=await stored();
    await row.locator('.library-menu > summary').click();await row.getByRole('button',{name:'重命名',exact:true}).click();await row.getByRole('textbox',{name:'文档名称'}).fill('Discard draft');await row.getByRole('textbox',{name:'文档名称'}).press('Escape');expect(await stored()).toEqual(before);
    await row.locator('.library-menu > summary').click();await row.getByRole('button',{name:'重命名',exact:true}).click();await row.getByRole('textbox',{name:'文档名称'}).fill('');await row.getByRole('textbox',{name:'文档名称'}).press('Enter');await expect(options.locator('#retained-storage-action-status')).toContainText('1–120');expect(await stored()).toEqual(before);
    const custom='Reading <notes> & sources';await row.getByRole('textbox',{name:'文档名称'}).fill(custom);await row.getByRole('textbox',{name:'文档名称'}).press('Enter');await expect(row.locator('.library-title')).toHaveText(custom);await expect(row.locator('.library-name-editor')).not.toBeVisible();expect(await row.locator('notes').count()).toBe(0);
    const renamed=await stored();for(const key of keys.filter(k=>k!==overrideKey))expect(renamed[key]).toEqual(before[key]);
    const reopened=await context.newPage();await reopened.goto(`chrome-extension://${extensionId}/pdf.html`);await reopened.locator('#file-input').setInputFiles({name:'Different filename.pdf',mimeType:'application/pdf',buffer:pdf});await expect(reopened.locator('#page-count')).toHaveText('2');await reopened.close();
    await options.reload();await expect(row.locator('.library-title')).toHaveText(custom);
    await options.setViewportSize({width:360,height:740});await row.locator('.library-menu > summary').click();await expect(row.getByRole('button',{name:'从最近列表移除',exact:true})).toBeVisible();const bounds=await row.locator('.library-actions').boundingBox();expect(bounds!.x).toBeGreaterThanOrEqual(0);expect(bounds!.x+bounds!.width).toBeLessThanOrEqual(361);await options.screenshot({path:info.outputPath('recent-menu-360.png')});await row.locator('.library-menu > summary').press('Escape');await expect(row.locator('.library-menu')).not.toHaveAttribute('open','');
    await worker().evaluate(async()=>{await(globalThis as any).chrome.storage.local.set({uiLanguagePreference:'en'})});await options.reload();await options.emulateMedia({colorScheme:'dark'});await row.locator('.library-menu > summary').click();await expect(row.getByRole('button',{name:'Remove from recent list',exact:true})).toBeVisible();await options.screenshot({path:info.outputPath('recent-menu-en-dark-360.png')});
    expect(textRequests.length+visionRequests.length).toBe(calls);
  }finally{if(!reader.isClosed())await reader.close();await options.close();await restore()}
});

test('removes note-only reading without touching saved work, stays removed during autosave, and returns only on explicit reopen',async({},info)=>{
  const restore=await isolate(),reader=await context.newPage(),options=await context.newPage(),calls=textRequests.length+visionRequests.length;let reopened:import('@playwright/test').Page|undefined;
  try{
    const sig=pdfDocumentTranslationSessionBlockSignature(1,'Other saved source',0),formula=parseFormulaDocument({recognizedText:'Source {{m1}}',translation:'Manual correction {{m1}}',formulas:[{id:'m1',latex:'E=mc^2',display:false}]});
    const record={documentKey:pdfDocumentTranslationSessionDocumentKey('other-protected-paper'),sourceFingerprint:'b'.repeat(64),targetLanguage:'zh-CN',sourceLanguage:'auto',style:'academic',contentMode:'auto',updatedAt:1,documentSignatures:[sig],scopeSignatures:[sig],blocks:[{signature:sig,pageNumber:1,translatedText:formula.translationTemplate,formulaDocument:formula,manualCorrection:true,revisions:[{id:'revision-old',createdAt:1,reason:'correction',translatedText:'Old translation'}]}],activity:'complete',behaviorKey:pdfDocumentTranslationSessionBehaviorKey('old-model')};
    await worker().evaluate(async({id,note,record,noteKey,stateKey,retainedKey})=>{await(globalThis as any).chrome.storage.local.set({[noteKey]:{[id]:{annotations:[note],updatedAt:2}},[stateKey]:{[id]:{pageNumber:2,pageRatio:0,zoomLevel:1,fitWidth:false,sidebarExpanded:false,updatedAt:10}},[retainedKey]:[record]})},{id,note,record,noteKey,stateKey,retainedKey});
    await reader.goto(`chrome-extension://${extensionId}/pdf.html`);await reader.locator('#file-input').setInputFiles({name:'Notes original.pdf',mimeType:'application/pdf',buffer:pdf});await expect(reader.locator('#page-number')).toHaveValue('2');await expect.poll(async()=>(await stored())[recentKey]?.[id]?.title).toBe('Notes original.pdf');await reader.waitForTimeout(700);
    await options.goto(`chrome-extension://${extensionId}/options.html#storage`);const row=options.locator(`[data-recent-id="${id}"]`);await expect(row).toBeVisible();const before=await stored();await row.locator('.library-menu > summary').click();await row.getByRole('button',{name:'从最近列表移除',exact:true}).click();await expect(row).toHaveCount(0);
    const hidden=await stored();for(const key of keys.filter(k=>k!==overrideKey))expect(hidden[key]).toEqual(before[key]);expect(hidden[overrideKey][id].hidden).toBe(true);
    await reader.locator('#page-number').fill('1');await reader.locator('#page-number').press('Enter');await expect.poll(async()=>(await stored())[stateKey]?.[id]?.pageNumber).toBe(1);await options.reload();await expect(row).toHaveCount(0);
    await expect(options.locator('.library-source-result').filter({hasText:note.note})).toHaveCount(1);
    await options.locator('#retained-library-search').fill(note.note);const source=options.locator('.library-source-result').filter({hasText:note.note});await expect(source).toHaveCount(1);await source.locator('.library-select').click();await expect(options.locator('#library-detail .library-personal-note')).toHaveText(note.note);await options.locator('#retained-library-search').fill('');
    await reader.locator('#page-number').fill('2');await reader.locator('#page-number').press('Enter');await expect.poll(async()=>(await stored())[stateKey]?.[id]?.pageNumber).toBe(2);await reader.close();
    reopened=await context.newPage();await reopened.goto(`chrome-extension://${extensionId}/pdf.html`);await reopened.locator('#file-input').setInputFiles({name:'Renamed original.pdf',mimeType:'application/pdf',buffer:pdf});await expect(reopened.locator('#page-number')).toHaveValue('2');await expect(row).toHaveCount(1);expect((await stored())[overrideKey][id].hidden).toBe(false);
    expect((await stored())[noteKey]).toEqual(before[noteKey]);expect((await stored())[retainedKey]).toEqual([record]);await options.screenshot({path:info.outputPath('recent-after-explicit-reopen.png')});expect(textRequests.length+visionRequests.length).toBe(calls);
  }finally{await reopened?.close();if(!reader.isClosed())await reader.close();await options.close();await restore()}
});

test('backs up recent names and removals as version 7 with zero-write preview and keeps them on version 6 import',async({},info)=>{
  const restore=await isolate(),options=await context.newPage(),calls=textRequests.length+visionRequests.length,other='c'.repeat(32);
  try{
    await worker().evaluate(async({id,other,note,recentKey,noteKey,stateKey,overrideKey})=>{await(globalThis as any).chrome.storage.local.set({[recentKey]:{[id]:{title:'Notes',pageCount:2,updatedAt:10},[other]:{title:'Pure reading',pageCount:2,updatedAt:11}},[stateKey]:{[id]:{pageNumber:2,pageRatio:.25,zoomLevel:1,fitWidth:false,sidebarExpanded:false,updatedAt:10}},[noteKey]:{[id]:{annotations:[note],updatedAt:2}},[overrideKey]:{[id]:{name:'Hidden notebook',hidden:true,updatedAt:20},[other]:{name:'Visible custom name',hidden:false,updatedAt:21}}})},{id,other,note,recentKey,noteKey,stateKey,overrideKey});
    await options.goto(`chrome-extension://${extensionId}/options.html#storage`);await expect(options.locator('[data-recent-id]')).toHaveCount(1);await options.locator('#library-storage-tools > summary').click();const downloading=options.waitForEvent('download');await options.locator('#export-library-backup').click();await(await downloading).saveAs(info.outputPath('recent-management-v7.json'));const text=await readFile(info.outputPath('recent-management-v7.json'),'utf8'),data=JSON.parse(text),before=await stored();expect(data.version).toBe(7);expect(data.recentReadingOverrides).toEqual(before[overrideKey]);
    await worker().evaluate(async keys=>{await(globalThis as any).chrome.storage.local.remove(keys)},[recentKey,stateKey,noteKey,overrideKey]);const empty=await stored(),file={name:'v7.json',mimeType:'application/json',buffer:Buffer.from(text)};await options.locator('#library-backup-input').setInputFiles(file);await expect(options.locator('#library-import-summary')).toContainText('最近列表名称与移除设置 2 份');expect(await stored()).toEqual(empty);await options.locator('#library-import-cancel').click();expect(await stored()).toEqual(empty);
    await options.locator('#library-backup-input').setInputFiles(file);await expect(options.locator('#library-import-dialog')).toBeVisible();await options.locator('#library-import-confirm').click();await expect(options.locator('#library-import-dialog')).not.toBeVisible();for(const key of [recentKey,stateKey,noteKey,overrideKey])expect((await stored())[key]).toEqual(before[key]);await expect(options.locator('[data-recent-id]')).toHaveCount(1);await expect(options.locator(`[data-recent-id="${other}"] .library-title`)).toHaveText('Visible custom name');
    const older={...data,version:6};delete older.recentReadingOverrides;await options.locator('#library-backup-input').setInputFiles({name:'v6.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(older))});await expect(options.locator('#library-import-dialog')).toBeVisible();await options.locator('#library-import-confirm').click();await expect(options.locator('#library-import-dialog')).not.toBeVisible();expect((await stored())[overrideKey]).toEqual(before[overrideKey]);await expect(options.locator(`[data-recent-id="${id}"]`)).toHaveCount(0);expect(textRequests.length+visionRequests.length).toBe(calls);
  }finally{await options.close();await restore()}
});
test('lists pure reading and continues after immediate close, refusing a wrong file before any saved state changes',async({},info)=>{
  const restore=await isolate(),reader=await context.newPage(),options=await context.newPage(),calls=textRequests.length+visionRequests.length;let resumed:import('@playwright/test').Page|undefined;
  try{
    await reader.goto(`chrome-extension://${extensionId}/pdf.html`);const visibilityBefore=await reader.evaluate(()=>document.visibilityState);await reader.bringToFront();await writeFile(info.outputPath('reader-visibility.json'),JSON.stringify({before:visibilityBefore,after:await reader.evaluate(()=>document.visibilityState),reason:'Activate the PDF reader before choosing a file; the subsequently created options tab was otherwise active.'}));await reader.locator('#file-input').setInputFiles({name:'Pure reading.pdf',mimeType:'application/pdf',buffer:pdf});await expect(reader.locator('.pdf-page[data-page-number="1"]')).toHaveAttribute('data-rendered','ready');
    await reader.locator('#page-number').fill('2');await reader.locator('#page-number').press('Enter');await expect(reader.locator('.pdf-page[data-page-number="2"]')).toHaveAttribute('data-rendered','ready');await expect(reader.locator('#page-number')).toHaveValue('2');
    await reader.close({runBeforeUnload:true});await expect.poll(()=>reader.isClosed()).toBe(true);
    await expect.poll(async()=>(await stored())[recentKey]?.[id]?.title).toBe('Pure reading.pdf');await expect.poll(async()=>(await stored())[stateKey]?.[id]?.pageNumber).toBe(2);
    await options.goto(`chrome-extension://${extensionId}/options.html#storage`);const row=options.locator(`[data-recent-id="${id}"]`);await expect(row).toContainText('Pure reading.pdf');await expect(row).toContainText('上次第 2 页');await expect(row).toContainText('需选择原 PDF');
    const opening=options.waitForEvent('popup');await row.locator('.library-open').click();resumed=await opening;await expect(resumed.locator('#empty-state h1')).toHaveText('选择原 PDF 继续阅读');
    const before=await stored();await resumed.locator('#file-input').setInputFiles({name:'wrong.pdf',mimeType:'application/pdf',buffer:createTwoPageTextPdf('Wrong original file','Do not overwrite positions')});await expect(resumed.locator('#notice')).toContainText('阅读记录不符');expect(await stored()).toEqual(before);
    await resumed.locator('#file-input').setInputFiles({name:'renamed-original.pdf',mimeType:'application/pdf',buffer:pdf});await expect(resumed.locator('#page-number')).toHaveValue('2');await expect(resumed.locator('.pdf-page[data-page-number="2"]')).toHaveAttribute('data-rendered','ready');
    expect((await stored())[retainedKey]??[]).toEqual([]);expect(textRequests.length+visionRequests.length).toBe(calls);await resumed.screenshot({path:info.outputPath('pure-reading-restored.png')});await writeFile(info.outputPath('reading.json'),JSON.stringify({immediateClose:true,wrongFileZeroWrites:true,renamedFileRestoredPage:2,providerRequests:0},null,2));
  }finally{await resumed?.close();if(!reader.isClosed())await reader.close();await options.close();await restore()}
});
test('shows a legacy note-only PDF by default and exposes the annotation switch directly on the narrow reader toolbar',async({},info)=>{
  const restore=await isolate(),options=await context.newPage(),calls=textRequests.length+visionRequests.length;let reader:import('@playwright/test').Page|undefined;
  try{
    const saved={[id]:{annotations:[note],updatedAt:2}};await worker().evaluate(async({key,value})=>{await(globalThis as any).chrome.storage.local.set({[key]:value})},{key:noteKey,value:saved});
    await options.goto(`chrome-extension://${extensionId}/options.html#storage`);const row=options.locator(`[data-recent-id="${id}"]`);await expect(row).toContainText('Legacy note-only paper');await expect(row).toContainText('1 条批注');expect((await stored())[noteKey]).toEqual(saved);
    const opening=options.waitForEvent('popup');await row.locator('.library-open').click();reader=await opening;await reader.setViewportSize({width:360,height:740});await reader.locator('#file-input').setInputFiles({name:'notes-renamed.pdf',mimeType:'application/pdf',buffer:pdf});await expect(reader.locator('#page-number')).toHaveValue('2');await expect(reader.locator('.pdf-reading-highlight-layer span').first()).toBeAttached();
    const mode=reader.locator('#pdf-annotation-mode');await mode.click();await expect(mode).toHaveText('批注中');await expect(mode).toHaveAttribute('aria-pressed','true');await expect(reader.locator('#pdf-annotations-dialog')).not.toBeVisible();
    const bounds=await mode.boundingBox();expect(bounds!.x).toBeGreaterThanOrEqual(0);expect(bounds!.x+bounds!.width).toBeLessThanOrEqual(361);expect(await reader.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await reader.screenshot({path:info.outputPath('annotation-direct-360.png')});await mode.click();await expect(mode).toHaveAttribute('aria-pressed','false');expect((await stored())[noteKey]).toEqual(saved);expect(textRequests.length+visionRequests.length).toBe(calls);
    await options.setViewportSize({width:360,height:740});await options.screenshot({path:info.outputPath('note-library-360.png')});
  }finally{await reader?.close();await options.close();await restore()}
});
test('merges recent reading with a retained translation and keeps formulas, corrections and full revisions unchanged',async({},info)=>{
  const restore=await isolate(),options=await context.newPage(),calls=textRequests.length+visionRequests.length;let reader:import('@playwright/test').Page|undefined;
  try{
    const sig=pdfDocumentTranslationSessionBlockSignature(2,'Saved source',0),formula=parseFormulaDocument({recognizedText:'Source {{m1}}',translation:'Manual corrected translation {{m1}}',formulas:[{id:'m1',latex:'E=mc^2',display:false}]});
    const record={documentKey:pdfDocumentTranslationSessionDocumentKey('recent-reading'),sourceFingerprint:fingerprint,targetLanguage:'zh-CN',sourceLanguage:'auto',style:'academic',contentMode:'auto',updatedAt:1,documentSignatures:[sig],scopeSignatures:[sig],blocks:[{signature:sig,pageNumber:2,translatedText:formula.translationTemplate,formulaDocument:formula,manualCorrection:true,revisions:[{id:'revision-old',createdAt:1,reason:'correction',translatedText:'Original old translation'}]}],activity:'complete',behaviorKey:pdfDocumentTranslationSessionBehaviorKey('old-model')};
    await worker().evaluate(async({recentKey,stateKey,noteKey,retainedKey,id,record,note})=>{await(globalThis as any).chrome.storage.local.set({[recentKey]:{[id]:{title:'Original source file.pdf',pageCount:2,updatedAt:10}},[stateKey]:{[id]:{pageNumber:2,pageRatio:.2,zoomLevel:1,fitWidth:false,sidebarExpanded:false,updatedAt:10}},[noteKey]:{[id]:{annotations:[note],updatedAt:2}},[retainedKey]:[record]})},{recentKey,stateKey,noteKey,retainedKey,id,record,note});
    await options.goto(`chrome-extension://${extensionId}/options.html#storage`);await expect(options.locator('#retained-document-library > .library-entry')).toHaveCount(2);await expect(options.locator('[data-recent-id]')).toHaveCount(0);const row=options.locator('#retained-document-library > .library-entry[data-library-id]');await expect(row).toHaveCount(1);await row.locator('.library-select').click();await expect(options.locator('#library-detail')).toContainText('可直接阅读译文');await expect(options.locator('#library-detail')).toContainText('上次第 2 页');await expect(options.locator('#library-detail')).toContainText('1 条批注');
    const opening=options.waitForEvent('popup');await row.locator('.library-open').click();reader=await opening;await expect(reader.locator('#pdf-document-translation')).toHaveAttribute('data-phase','complete');await expect(reader.locator('[data-translation-block]')).toContainText('Manual corrected translation');await expect(reader.locator('math')).toHaveCount(1);expect((await stored())[retainedKey]).toEqual([record]);
    // A cached reader writes its paragraph asynchronously. Searching before the
    // worker has committed the anchor can pass even if that write loses the filename.
    await expect.poll(async () => (await stored())[stateKey]?.[id]?.translation?.signature).toBe(sig);
    const persisted = await stored();
    expect(persisted[recentKey][id]).toMatchObject({title:'Original source file.pdf', pageCount:2});
    expect(persisted[stateKey][id]).toMatchObject({pageNumber:2, pageRatio:.2, zoomLevel:1, translation:{pageNumber:2, signature:sig}});
    expect(persisted[noteKey][id].annotations).toEqual([note]);
    expect(persisted[retainedKey]).toEqual([record]);
    await options.locator('#retained-library-search').fill('Original source file');
    await expect(options.locator('.library-open')).toHaveCount(1);
    // Source and translated pages can differ. This row opens the translated paragraph.
    await worker().evaluate(async ({stateKey, id, state}) => {
      await (globalThis as any).chrome.storage.local.set({[stateKey]:{[id]:{...state, pageNumber:1}}});
    }, {stateKey, id, state:persisted[stateKey][id]});
    await options.reload();
    await expect(options.locator('#retained-document-library > .library-entry[data-library-id]')).toHaveCount(1);
    await expect(options.locator('[data-library-id] .library-access')).toContainText('上次第 2 页');
    await options.locator('#retained-library-search').fill('Original source file');await expect(options.locator('.library-open')).toHaveCount(1);expect(textRequests.length+visionRequests.length).toBe(calls);await reader.screenshot({path:info.outputPath('retained-translation-unchanged.png')});
  }finally{await reader?.close();await options.close();await restore()}
});
test('backs up recent reading as version 6 and restores its names and positions with a zero-write preview',async({},info)=>{
  const restore=await isolate(),reader=await context.newPage(),options=await context.newPage(),calls=textRequests.length+visionRequests.length;
  let resumed:import('@playwright/test').Page|undefined;
  try{
    await reader.goto(`chrome-extension://${extensionId}/pdf.html`);await reader.locator('#file-input').setInputFiles({name:'Portable reading.pdf',mimeType:'application/pdf',buffer:pdf});await expect(reader.locator('#page-count')).toHaveText('2');await reader.locator('#page-number').fill('2');await reader.locator('#page-number').press('Enter');await expect(reader.locator('.pdf-page[data-page-number="2"]')).toHaveAttribute('data-rendered','ready');await expect(reader.locator('#page-number')).toHaveValue('2');await expect.poll(async()=>(await stored())[recentKey]?.[id]?.title).toBe('Portable reading.pdf');await reader.close({runBeforeUnload:true});await expect.poll(()=>reader.isClosed()).toBe(true);await expect.poll(async()=>(await stored())[stateKey]?.[id]?.pageNumber).toBe(2);let before=await stored();
    await options.goto(`chrome-extension://${extensionId}/options.html#storage`);await options.locator('#library-storage-tools > summary').click();const downloading=options.waitForEvent('download');await options.locator('#export-library-backup').click();const download=await downloading;await download.saveAs(info.outputPath('recent-backup.json'));const text=await readFile(info.outputPath('recent-backup.json'),'utf8'),data=JSON.parse(text);
    // The export waits for the storage lock, including the reader's queued close save.
    // Compare its complete payload with the acknowledged store, not an earlier timestamp snapshot.
    before=await stored();expect(before[stateKey][id].pageNumber).toBe(2);expect(data.readingStates).toEqual(before[stateKey]);expect(data.version).toBe(6);expect(data.recentDocuments).toEqual(before[recentKey]);
    await worker().evaluate(async keys=>{await(globalThis as any).chrome.storage.local.remove(keys)},[recentKey,stateKey]);const empty=await stored();await options.locator('#library-backup-input').setInputFiles({name:'recent-backup.json',mimeType:'application/json',buffer:Buffer.from(text)});await expect(options.locator('#library-import-summary')).toContainText('最近阅读 1 份');expect(await stored()).toEqual(empty);await options.locator('#library-import-confirm').click();await expect.poll(async()=>(await stored())[recentKey]).toEqual(before[recentKey]);expect((await stored())[stateKey]).toEqual(before[stateKey]);expect(textRequests.length+visionRequests.length).toBe(calls);
    const row=options.locator(`[data-recent-id="${id}"]`);await expect(row).toContainText('上次第 2 页');const opening=options.waitForEvent('popup');await row.locator('.library-open').click();resumed=await opening;await expect(resumed.locator('#empty-state h1')).toHaveText('选择原 PDF 继续阅读');await resumed.locator('#file-input').setInputFiles({name:'renamed-portable.pdf',mimeType:'application/pdf',buffer:pdf});await expect(resumed.locator('#page-number')).toHaveValue('2');await expect(resumed.locator('.pdf-page[data-page-number="2"]')).toHaveAttribute('data-rendered','ready');await resumed.screenshot({path:info.outputPath('backup-native-resume-page-2.png')});await writeFile(info.outputPath('native-resume.json'),JSON.stringify({syntheticTwoPagePdf:true,sourceContentIdentity:id,exportedPage:before[stateKey][id].pageNumber,previewZeroWrites:true,restoredStatesExact:true,renamedSameFileResumedPage:2,modelRequests:textRequests.length+visionRequests.length-calls},null,2));expect(textRequests.length+visionRequests.length).toBe(calls);
  }finally{await resumed?.close();if(!reader.isClosed())await reader.close();await options.close();await restore()}
});


test('distinguishes unavailable original-copy storage from a missing PDF and retries the list',async({},info)=>{
  const restore=await isolate(),options=await context.newPage(),calls=textRequests.length+visionRequests.length;
  try{
    await worker().evaluate(async({id,note,recentKey,noteKey,stateKey})=>await(globalThis as any).chrome.storage.local.set({[recentKey]:{[id]:{title:'Saved paper.pdf',pageCount:2,updatedAt:10}},[stateKey]:{[id]:{pageNumber:2,pageRatio:.25,zoomLevel:1,fitWidth:false,sidebarExpanded:false,updatedAt:10}},[noteKey]:{[id]:{annotations:[note],updatedAt:2}}}),{id,note,recentKey,noteKey,stateKey});
    await options.goto(`chrome-extension://${extensionId}/options.html#storage`);
    await options.evaluate(async({id,fingerprint,bytes})=>await new Promise<void>((resolve,reject)=>{const request=indexedDB.open('pi-original-pdfs-v1',1);request.onupgradeneeded=()=>{request.result.createObjectStore('metadata',{keyPath:'id'});request.result.createObjectStore('files')};request.onsuccess=()=>{const db=request.result,tx=db.transaction(['metadata','files'],'readwrite');tx.objectStore('metadata').put({id,fingerprint,name:'Saved paper.pdf',size:bytes.length,savedAt:10});tx.objectStore('files').put(new Uint8Array(bytes).buffer,id);tx.oncomplete=()=>{db.close();resolve()};tx.onabort=()=>reject(tx.error)}}),{id,fingerprint,bytes:[...pdf]});
    await options.locator('#library-storage-tools > summary').click();await options.locator('#refresh-retained-storage').click();const row=options.locator(`[data-recent-id="${id}"]`);await expect(row).not.toContainText('需选择原 PDF');await expect(options.locator('#library-storage-tools')).not.toHaveAttribute('open');const before=await stored();
    await options.evaluate(()=>{const open=indexedDB.open.bind(indexedDB);(globalThis as any).restoreIndexedDBOpen=()=>{indexedDB.open=open};indexedDB.open=((name:string,version?:number)=>{if(name==='pi-original-pdfs-v1')throw new DOMException('injected','UnknownError');return open(name,version)}) as typeof indexedDB.open});
    await options.locator('#library-storage-tools > summary').click();await options.locator('#refresh-retained-storage').click();
    await expect(row).toContainText('原 PDF 副本暂时无法读取');await expect(row).not.toContainText('需选择原 PDF');await expect(options.locator('#retained-storage-action-status')).toContainText('原 PDF 副本暂时无法读取');expect(await stored()).toEqual(before);await options.setViewportSize({width:360,height:740});await options.emulateMedia({colorScheme:'dark'});expect(await options.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await options.screenshot({path:info.outputPath('copy-unavailable-zh-360.png')});
    await options.evaluate(()=>(globalThis as any).restoreIndexedDBOpen());await options.locator('#library-storage-tools > summary').click();await options.locator('#refresh-retained-storage').click();await expect(row).not.toContainText('原 PDF 副本暂时无法读取');await expect(row).not.toContainText('需选择原 PDF');await expect(options.locator('#retained-storage-action-status')).not.toContainText('原 PDF 副本暂时无法读取');expect(await stored()).toEqual(before);
    const saved=await options.evaluate(async id=>await new Promise<any>((resolve,reject)=>{const request=indexedDB.open('pi-original-pdfs-v1',1);request.onsuccess=()=>{const db=request.result,tx=db.transaction(['metadata','files'],'readwrite'),metadata=tx.objectStore('metadata').get(id),file=tx.objectStore('files').get(id);tx.oncomplete=()=>{db.close();resolve({metadata:metadata.result,bytes:[...new Uint8Array(file.result)]})};tx.onabort=()=>reject(tx.error)}}),id);expect(saved.metadata.fingerprint).toBe(fingerprint);expect(saved.bytes).toEqual([...pdf]);expect(textRequests.length+visionRequests.length).toBe(calls);
    await options.evaluate(async id=>await new Promise<void>((resolve,reject)=>{const request=indexedDB.open('pi-original-pdfs-v1',1);request.onsuccess=()=>{const db=request.result,tx=db.transaction(['metadata','files'],'readwrite');tx.objectStore('metadata').delete(id);tx.objectStore('files').delete(id);tx.oncomplete=()=>{db.close();resolve()};tx.onabort=()=>reject(tx.error)}}),id);
  }finally{await options.close();await restore()}
});


test('continues with a manually selected PDF when local-copy storage is unavailable',async()=>{
  const restore=await isolate(),reader=await context.newPage(),calls=textRequests.length+visionRequests.length;
  try{
    await worker().evaluate(async({id,note,recentKey,noteKey,stateKey})=>await(globalThis as any).chrome.storage.local.set({[recentKey]:{[id]:{title:'Saved paper.pdf',pageCount:2,updatedAt:10}},[stateKey]:{[id]:{pageNumber:2,pageRatio:.25,zoomLevel:1,fitWidth:false,sidebarExpanded:false,updatedAt:10}},[noteKey]:{[id]:{annotations:[note],updatedAt:2}}}),{id,note,recentKey,noteKey,stateKey});
    const before=await stored();await reader.addInitScript(()=>{const open=indexedDB.open.bind(indexedDB);indexedDB.open=((name:string,version?:number)=>{if(name==='pi-original-pdfs-v1')throw new DOMException('injected','UnknownError');return open(name,version)}) as typeof indexedDB.open});
    await reader.goto(`chrome-extension://${extensionId}/pdf.html?recent=${id}`);
    await expect(reader.locator('#notice')).toContainText('原 PDF 副本暂时无法读取');await expect(reader.locator('#empty-state h1')).toHaveText('选择原 PDF 继续阅读');
    await reader.locator('#file-input').setInputFiles({name:'same-content-renamed.pdf',mimeType:'application/pdf',buffer:pdf});
    await expect(reader.locator('#page-number')).toHaveValue('2');await expect(reader.locator('.pdf-page[data-page-number="2"]')).toHaveAttribute('data-rendered','ready');
    expect((await stored())[noteKey]).toEqual(before[noteKey]);expect((await stored())[retainedKey]).toEqual(before[retainedKey]);expect(textRequests.length+visionRequests.length).toBe(calls);
  }finally{await reader.close();await restore()}
});


test('does not claim an original-only record was removed when copy storage is unreadable',async()=>{
  const restore=await isolate(),reader=await context.newPage(),calls=textRequests.length+visionRequests.length;
  try{
    const before=await stored();await reader.addInitScript(()=>{const open=indexedDB.open.bind(indexedDB);indexedDB.open=((name:string,version?:number)=>{if(name==='pi-original-pdfs-v1')throw new DOMException('injected','UnknownError');return open(name,version)}) as typeof indexedDB.open});
    await reader.goto(`chrome-extension://${extensionId}/pdf.html?recent=${id}`);await expect(reader.locator('#notice')).toContainText('原 PDF 副本暂时无法读取');await expect(reader.locator('#notice')).not.toContainText('记录已移除');expect(await stored()).toEqual(before);expect(textRequests.length+visionRequests.length).toBe(calls);
  }finally{await reader.close();await restore()}
});

test('shows copy storage errors clearly in a narrow English library',async({},info)=>{
  const restore=await isolate(),options=await context.newPage(),calls=textRequests.length+visionRequests.length;
  try{
    await worker().evaluate(async({id,recentKey})=>await(globalThis as any).chrome.storage.local.set({uiLanguagePreference:'en',[recentKey]:{[id]:{title:'Saved paper.pdf',pageCount:2,updatedAt:10}}}),{id,recentKey});
    await options.goto(`chrome-extension://${extensionId}/options.html#storage`);await options.setViewportSize({width:360,height:740});await options.emulateMedia({colorScheme:'dark'});
    await options.evaluate(()=>{const open=indexedDB.open.bind(indexedDB);indexedDB.open=((name:string,version?:number)=>{if(name==='pi-original-pdfs-v1')throw new DOMException('injected','UnknownError');return open(name,version)}) as typeof indexedDB.open});
    await options.locator('#library-storage-tools > summary').click();await options.locator('#refresh-retained-storage').click();const row=options.locator(`[data-recent-id="${id}"]`);
    await expect(row).toContainText('Local PDF copies are temporarily unavailable');await expect(row).toContainText('Reading notes');await expect(options.locator('#retained-storage-action-status')).toContainText('Local PDF copies are temporarily unavailable');await expect(options.locator('#library-storage-tools > summary')).toBeFocused();
    expect(await options.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await options.screenshot({path:info.outputPath('copy-unavailable-en-360.png')});expect(textRequests.length+visionRequests.length).toBe(calls);
  }finally{await options.close();await restore()}
});


test('retains an original-only name draft when copy storage fails during rename',async()=>{
  const restore=await isolate(),options=await context.newPage(),calls=textRequests.length+visionRequests.length;
  try{
    await options.goto(`chrome-extension://${extensionId}/options.html#storage`);
    await options.evaluate(async({id,fingerprint,bytes})=>await new Promise<void>((resolve,reject)=>{const request=indexedDB.open('pi-original-pdfs-v1',1);request.onupgradeneeded=()=>{request.result.createObjectStore('metadata',{keyPath:'id'});request.result.createObjectStore('files')};request.onsuccess=()=>{const db=request.result,tx=db.transaction(['metadata','files'],'readwrite');tx.objectStore('metadata').put({id,fingerprint,name:'Only copy.pdf',size:bytes.length,savedAt:10});tx.objectStore('files').put(new Uint8Array(bytes).buffer,id);tx.oncomplete=()=>{db.close();resolve()};tx.onabort=()=>reject(tx.error)}}),{id,fingerprint,bytes:[...pdf]});
    await options.locator('#library-storage-tools > summary').click();await options.locator('#refresh-retained-storage').click();const row=options.locator(`[data-recent-id="${id}"]`);await expect(row).toContainText('Only copy.pdf');
    await row.locator('.library-menu > summary').click();await row.getByRole('button',{name:'重命名',exact:true}).click();await row.locator('.library-name-editor input').fill('Unsaved name draft');const before=await stored();
    await options.evaluate(()=>{const open=indexedDB.open.bind(indexedDB);(globalThis as any).restoreIndexedDBOpen=()=>{indexedDB.open=open};indexedDB.open=((name:string,version?:number)=>{if(name==='pi-original-pdfs-v1')throw new DOMException('injected','UnknownError');return open(name,version)}) as typeof indexedDB.open});
    await row.getByRole('button',{name:'保存名称',exact:true}).click();await expect(options.locator('#retained-storage-action-status')).toContainText('原 PDF 副本暂时无法读取');await expect(options.locator('#retained-storage-action-status')).not.toContainText('已移除');await expect(row.locator('.library-name-editor input')).toHaveValue('Unsaved name draft');expect(await stored()).toEqual(before);
    await options.evaluate(()=>(globalThis as any).restoreIndexedDBOpen());await row.getByRole('button',{name:'保存名称',exact:true}).click();await expect(row.locator('.library-title')).toHaveText('Unsaved name draft');expect(textRequests.length+visionRequests.length).toBe(calls);
    await options.evaluate(async id=>await new Promise<void>((resolve,reject)=>{const request=indexedDB.open('pi-original-pdfs-v1',1);request.onsuccess=()=>{const db=request.result,tx=db.transaction(['metadata','files'],'readwrite');tx.objectStore('metadata').delete(id);tx.objectStore('files').delete(id);tx.oncomplete=()=>{db.close();resolve()};tx.onabort=()=>reject(tx.error)}}),id);
  }finally{await options.close();await restore()}
});

for(const [language,width,mode] of [['zh-CN',1100,'light'],['en',360,'dark']] as const)test(`keeps PDF opening context hidden by default and usable for recent and restored reading in ${language}`,async({},info)=>{
 const restore=await isolate(),reader=await context.newPage(),calls=textRequests.length+visionRequests.length,errors:string[]=[];reader.on('pageerror',error=>errors.push(error.message));
 try{
  const source=createTwoPageTextPdf('Preview startup reference.','The saved note belongs to this source.'),hash=createHash('sha256').update(source).digest('hex'),sourceId=createHash('sha256').update(`pdf-content:${hash}`).digest('hex').slice(0,32);
  const sig=pdfDocumentTranslationSessionBlockSignature(2,'Saved source',0),formula=parseFormulaDocument({recognizedText:'Source {{m1}}',translation:'Manual corrected translation {{m1}}',formulas:[{id:'m1',latex:'E=mc^2',display:false}]});
  const record={documentKey:pdfDocumentTranslationSessionDocumentKey('source-preview-startup'),sourceFingerprint:hash,targetLanguage:'zh-CN',sourceLanguage:'auto',style:'academic',contentMode:'auto',updatedAt:1,documentSignatures:[sig],scopeSignatures:[sig],blocks:[{signature:sig,pageNumber:2,translatedText:formula.translationTemplate,formulaDocument:formula,manualCorrection:true,revisions:[{id:'retained-old-version',createdAt:1,reason:'correction',translatedText:'Keep old manual version'}]}],activity:'complete',behaviorKey:pdfDocumentTranslationSessionBehaviorKey('old-model')};
  await worker().evaluate(async({language,mode,sourceId,record,recentKey,stateKey,noteKey,retainedKey,note})=>{await(globalThis as any).chrome.storage.local.set({uiLanguagePreference:language,piThemePreference:mode,[recentKey]:{[sourceId]:{title:'Startup source.pdf',pageCount:2,updatedAt:10}},[stateKey]:{[sourceId]:{pageNumber:2,pageRatio:.2,zoomLevel:1,fitWidth:false,sidebarExpanded:false,updatedAt:10}},[noteKey]:{[sourceId]:{annotations:[note],updatedAt:2}},[retainedKey]:[record]})},{language,mode,sourceId,record,recentKey,stateKey,noteKey,retainedKey,note});
  const before=await stored();await reader.setViewportSize({width,height:720});await reader.goto(`chrome-extension://${extensionId}/pdf.html`);await expect(reader.locator('#empty-open')).toBeEnabled();await expect(reader.locator('#pdf-open-context')).toBeHidden();await expect(reader.locator('#pdf-open-context')).toBeEmpty();await reader.screenshot({path:info.outputPath('default-'+language+'.png')});
  await reader.goto(`chrome-extension://${extensionId}/pdf.html?recent=${sourceId}`);await expect(reader.locator('.pdf-excerpt-source-preview')).toContainText('Startup source.pdf');await expect(reader.locator('#pdf-open-context')).toBeVisible();await expect(reader.locator('#empty-open')).toBeEnabled();await reader.screenshot({path:info.outputPath('recent-'+language+'.png')});expect(await stored()).toEqual(before);
  await reader.goto(`chrome-extension://${extensionId}/pdf.html?restore=${encodeURIComponent(retainedDocumentId('pdf',record))}`);await expect(reader.locator('#pdf-open-context')).toBeVisible();await expect(reader.locator('#pdf-open-context')).not.toBeEmpty();await expect(reader.locator('#empty-open')).toBeEnabled();await expect(reader.locator('#notice')).not.toContainText('Cannot set properties');await reader.screenshot({path:info.outputPath('restore-'+language+'.png')});expect(await stored()).toEqual(before);expect(await reader.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);expect(errors).toEqual([]);expect(textRequests.length+visionRequests.length).toBe(calls);
 }finally{await reader.close();await restore()}
});
