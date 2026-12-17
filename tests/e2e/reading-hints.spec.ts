import {createHash} from 'node:crypto';
import type {Page,Route} from '@playwright/test';
import {context,expect,extensionId,installEdgeExtensionHooks,test,createTwoPageTextPdf,createMultiPageTextPdf,textRequests,visionRequests} from './support/edge-extension-fixture';
import {clickPdfReaderAction,openPdfReadingSidebar} from './support/translation-controls';
installEdgeExtensionHooks();
const worker=()=>context.serviceWorkers()[0]!;
const local=()=>worker().evaluate(async()=>await(globalThis as any).chrome.storage.local.get(null));
const words=['alpha','beta','gamma'],pdf=createTwoPageTextPdf(words.join(' '),'second page reading position'),fingerprint=createHash('sha256').update(pdf).digest('hex'),documentId=createHash('sha256').update(`pdf-content:${fingerprint}`).digest('hex').slice(0,32);
const annotations=words.map((sourceText,index)=>({id:`reading-hint-${index}`,kind:'highlight',anchor:{kind:'text-quote',pageNumber:1,sourceText,prefix:index?words.slice(0,index).join(' ')+' ':'',suffix:index<2?' '+words.slice(index+1).join(' '):''},sourceTitle:'Reading source',note:`已保存想法 ${index}`,createdAt:index+1,updatedAt:index+1}));
async function preserve(run:()=>Promise<void>){const old=await worker().evaluate(async()=>{const s=(globalThis as any).chrome.storage;return {local:await s.local.get(null),session:await s.session.get(null)}});try{await worker().evaluate(async()=>{await(globalThis as any).chrome.storage.local.set({piReadingHintPreferencesV1:{},piPdfReadingAnnotationsV1:{},piPdfTranslationMarkersV1:{},piPdfAreaNotesV1:{},piWebExcerptsV1:{},piPdfReadingStatesV1:{},uiLanguagePreference:'zh-CN'})});await run()}finally{await worker().evaluate(async old=>{const s=(globalThis as any).chrome.storage;await s.local.clear();await s.session.clear();await s.local.set(old.local);await s.session.set(old.session)},old)}}
async function seedNotes(){await worker().evaluate(async({documentId,annotations})=>{await(globalThis as any).chrome.storage.local.set({piPdfReadingAnnotationsV1:{[documentId]:{annotations,updatedAt:3}},piPdfReadingStatesV1:{[documentId]:{pageNumber:2,pageRatio:0,zoomLevel:1,fitWidth:false,sidebarExpanded:false,updatedAt:1}}})},{documentId,annotations})}
async function open(page:Page,input=pdf){await page.goto(`chrome-extension://${extensionId}/pdf.html`);await page.locator('#file-input').setInputFiles({name:'reading-hint.pdf',mimeType:'application/pdf',buffer:input});await expect(page.locator('.pdf-page').first()).toHaveAttribute('data-rendered','ready')}
async function select(page:Page,word:string){await page.locator('.pdf-page .textLayer').first().evaluate((node,word)=>{const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);let text;while(text=walker.nextNode()){const i=text.textContent!.indexOf(word);if(i<0)continue;const range=document.createRange();range.setStart(text,i);range.setEnd(text,i+word.length);getSelection()!.removeAllRanges();getSelection()!.addRange(range);document.dispatchEvent(new Event('selectionchange'));return}throw Error('Missing fixed word')},word);await expect(page.locator('#tex-selection-translator-root .selection-annotate')).toBeVisible()}
test('offers one organizer after three real saved highlights and previews only the new marks without API calls',async()=>preserve(async()=>{
 const page=await context.newPage(),calls=textRequests.length+visionRequests.length;try{await open(page);await page.locator('#pdf-annotation-mode').click();for(const word of words){await select(page,word);await page.locator('#tex-selection-translator-root .selection-annotate').click();await page.locator('.pdf-annotation-editor textarea').fill(`人工笔记 ${word}`);await page.locator('.pdf-annotation-editor button[type=submit]').click();await expect(page.locator('#pdf-annotations-dialog')).not.toBeVisible()}await page.evaluate(()=>getSelection()?.removeAllRanges());await page.locator('#document-name').click();const hint=page.locator('.pi-reading-hint');await expect(hint.getByRole('button',{name:'整理重点',exact:true})).toBeVisible();const saved=(await local()).piPdfReadingAnnotationsV1;await hint.getByRole('button',{name:'整理重点',exact:true}).click();const summary=page.locator('.pi-note-summary');await expect(summary.locator('.note-summary-count')).toContainText('3 条');expect(await summary.locator('input:checked').count()).toBe(3);expect((await local()).piPdfReadingAnnotationsV1).toEqual(saved);expect(textRequests.length+visionRequests.length).toBe(calls)}finally{await page.close()}
}));
test('shows a local reading recap after reopening and returns from a cited source to the prior reading position',async()=>preserve(async()=>{
 const page=await context.newPage(),calls=textRequests.length+visionRequests.length;try{await seedNotes();const saved=(await local()).piPdfReadingAnnotationsV1;await open(page);await expect(page.locator('#page-number')).toHaveValue('2');await page.locator('.pi-reading-hint').getByRole('button',{name:'阅读回顾',exact:true}).click();const recap=page.locator('.pi-reading-recap');await expect(recap).toContainText('已保存阅读位置：第 2 页');await expect(recap).toContainText('已保存想法 2');await recap.getByRole('link').first().click();await expect(recap).not.toBeVisible();await expect(page.locator('.region-source-highlight')).toBeAttached();await expect(page.locator('#pdf-link-return')).toBeVisible();await page.locator('#pdf-link-return').click();await expect(page.locator('#page-number')).toHaveValue('2');expect((await local()).piPdfReadingAnnotationsV1).toEqual(saved);expect(textRequests.length+visionRequests.length).toBe(calls)}finally{await page.close()}
}));
test('persists an ignored document across reload and does not record content or change notes',async()=>preserve(async()=>{
 const page=await context.newPage();try{await seedNotes();await open(page);await page.locator('.pi-reading-hint .pi-reading-ignore').click();const prefs=(await local()).piReadingHintPreferencesV1;expect(Object.keys(prefs)).toHaveLength(1);expect(Object.values(prefs)).toEqual([expect.objectContaining({dismissed:true})]);expect(JSON.stringify(prefs)).not.toContain('alpha');await open(page);await page.waitForTimeout(2600);await expect(page.locator('.pi-reading-hint')).toHaveCount(0);expect((await local()).piReadingHintPreferencesV1).toEqual(prefs)}finally{await page.close()}
}));
test('does not interrupt an unsaved PDF note and retains its editor through hint checks',async()=>preserve(async()=>{
 const page=await context.newPage();try{await seedNotes();await open(page);await clickPdfReaderAction(page,'pdf-open-annotations');await page.locator('.pdf-annotation-edit').first().click();const draft=page.locator('#pdf-annotations-dialog textarea');await draft.fill('未保存草稿保留');const before=(await local()).piPdfReadingAnnotationsV1;await page.waitForTimeout(2300);await expect(page.locator('.pi-reading-hint:visible')).toHaveCount(0);await expect(draft).toHaveValue('未保存草稿保留');expect((await local()).piPdfReadingAnnotationsV1).toEqual(before);await page.locator('.pdf-annotation-editor').getByRole('button',{name:'取消',exact:true}).click();await expect(page.locator('.pi-reading-hint')).toBeVisible()}finally{await page.close()}
}));
test('claims a document atomically across windows and keeps ignored and unrelated documents separate',async()=>preserve(async()=>{
 const first=await context.newPage(),second=await context.newPage();try{await first.goto(`chrome-extension://${extensionId}/pdf.html`);await second.goto(`chrome-extension://${extensionId}/pdf.html`);const target={kind:'pdf',documentId};const claim=(page:Page,action='claim',id=documentId)=>page.evaluate(async({target,action})=>await(globalThis as any).chrome.runtime.sendMessage({type:'READING_HINT',payload:{target,action}}),{target:{...target,documentId:id},action});const results=await Promise.all([claim(first),claim(second)]);expect(results.map(r=>r.data.show).sort()).toEqual([false,true]);await claim(first,'dismiss');expect((await claim(second)).data.show).toBe(false);expect((await claim(second,'claim','b'.repeat(32))).data.show).toBe(true)}finally{await first.close();await second.close()}
}));
test('reuses saved webpage source navigation and the existing return control without model calls',async()=>preserve(async()=>{
 const page=await context.newPage(),url='https://www.overleaf.com/project/pi-reading-hint-web',quote='A saved highlighted passage.';try{const note={markerId:'recap-web',pageUrl:url,anchor:{sourceText:quote,prefix:'',suffix:''},content:{originalText:quote,translatedText:'旧人工译文',sourceTitle:'Saved source',note:'待进一步验证'},createdAt:1,updatedAt:1};const webId=createHash('sha256').update(url).digest('hex').slice(0,32);await worker().evaluate(async({note,webId})=>{await(globalThis as any).chrome.storage.local.set({piWebExcerptsV1:{[webId]:[note]}})},{note,webId});await context.route(url,route=>route.fulfill({contentType:'text/html',body:`<style>p{margin-top:1800px}</style><h1>Reading</h1><p>${quote}</p><div style="height:1500px"></div>`}));const calls=textRequests.length+visionRequests.length;await page.goto(url);const root=page.locator('#tex-selection-translator-root');await root.locator('.pi-reading-hint').getByRole('button',{name:'阅读回顾',exact:true}).click();const recap=root.locator('.pi-reading-recap');await expect(recap).toContainText('待进一步验证');await expect(recap).not.toContainText('已保存阅读位置');const before=await page.evaluate(()=>scrollY);await recap.getByRole('link',{name:'查看出处'}).click();await expect(recap).not.toBeVisible();await expect.poll(()=>page.locator('body > p').evaluate(node=>Math.abs(node.getBoundingClientRect().top+node.clientHeight/2-innerHeight/2))).toBeLessThan(2);await root.locator('.source-reading-back').click();await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(before);expect(textRequests.length+visionRequests.length).toBe(calls);await context.unroute(url)}finally{await page.close()}
}));
test('offers organization after three explicit webpage saves through the existing marker controls',async()=>preserve(async()=>{
 const page=await context.newPage(),url='https://www.overleaf.com/project/pi-reading-hint-save';try{await context.route(url,route=>route.fulfill({contentType:'text/html',body:words.map((word,index)=>`<p id="quote-${index}">A useful ${word} observation supports careful reading.</p>`).join('')}));await page.goto(url);const root=page.locator('#tex-selection-translator-root');await expect(root).toBeAttached();for(let index=0;index<3;index++){await page.locator(`#quote-${index}`).evaluate(node=>{const range=document.createRange();range.selectNodeContents(node);getSelection()!.removeAllRanges();getSelection()!.addRange(range);document.dispatchEvent(new Event('selectionchange'))});await root.locator('.trigger').click();await root.getByRole('button',{name:'标记原文，悬停查看译文',exact:true}).click();await root.locator('details.more > summary').click();await root.getByRole('button',{name:/查看本文标记/}).click();const row=root.locator('.marker-note').filter({hasText:`A useful ${words[index]} observation supports careful reading.`});await row.locator('.marker-note-more > summary').click();await row.getByRole('button',{name:'保存或取消保存这条网页摘录'}).click();await expect.poll(async()=>Object.values((await local()).piWebExcerptsV1).flat().length).toBe(index+1);await row.locator('.marker-note-more > summary').click();await expect(row.getByRole('button',{name:'保存或取消保存这条网页摘录'})).toHaveText('取消本机保存');await root.locator('.surface-close').click()}await page.evaluate(()=>getSelection()?.removeAllRanges());const saved=(await local()).piWebExcerptsV1,calls=textRequests.length+visionRequests.length;await root.locator('.pi-reading-hint').getByRole('button',{name:'整理重点',exact:true}).click();await expect(root.locator('.pi-note-summary input:checked')).toHaveCount(3);expect(textRequests.length+visionRequests.length).toBe(calls);expect((await local()).piWebExcerptsV1).toEqual(saved);await context.unroute(url)}finally{await page.close()}
}));
test('rejects arbitrary page access to another document recap without API calls',async()=>preserve(async()=>{
 const page=await context.newPage(),url='https://www.overleaf.com/pi-reading-hint-scope';try{await seedNotes();await context.route(url,r=>r.fulfill({contentType:'text/html',body:'<p>scope fixture</p>'}));await page.goto(url);const result=await worker().evaluate(async({url,documentId})=>{const c=(globalThis as any).chrome,tab=(await c.tabs.query({})).find((item:any)=>item.url===url);return (await c.scripting.executeScript({target:{tabId:tab.id},func:async(documentId:string)=>await(globalThis as any).chrome.runtime.sendMessage({type:'READING_HINT',payload:{target:{kind:'pdf',documentId},action:'snapshot'}}),args:[documentId]}))[0].result},{url,documentId});expect(result.ok).toBe(false);await context.unroute(url)}finally{await page.close()}
}));
test('preselects only new highlights while retaining older notes outside the suggested range',async()=>preserve(async()=>{
 const page=await context.newPage();try{await seedNotes();await open(page);await clickPdfReaderAction(page,'pdf-open-annotations');await page.locator('.pdf-annotation-edit').first().click();const added=annotations.map((item,index)=>({...item,id:`new-highlight-${index}`,createdAt:10+index,updatedAt:10+index}));await worker().evaluate(async({documentId,annotations})=>{await(globalThis as any).chrome.storage.local.set({piPdfReadingAnnotationsV1:{[documentId]:{annotations,updatedAt:20}}})},{documentId,annotations:[...annotations,...added]});await page.locator('.pdf-annotation-editor').getByRole('button',{name:'取消',exact:true}).click();await page.locator('.pi-reading-hint').getByRole('button',{name:'整理重点',exact:true}).click();const summary=page.locator('.pi-note-summary');await expect(summary.locator('input[type=checkbox]')).toHaveCount(6);await expect(summary.locator('input:checked')).toHaveCount(3);await expect(summary.locator('.note-summary-count')).toContainText('3 条');expect((await local()).piPdfReadingAnnotationsV1[documentId].annotations).toHaveLength(6)}finally{await page.close()}
}));
test('recaps a saved region note without requiring OCR or pretending it is a text highlight',async()=>preserve(async()=>{
 const page=await context.newPage(),calls=textRequests.length+visionRequests.length;try{await worker().evaluate(async documentId=>{await(globalThis as any).chrome.storage.local.set({piPdfAreaNotesV1:{[documentId]:{notes:[{id:'region-recap',anchor:{kind:'region',pageNumber:1,leftRatio:.1,topRatio:.1,widthRatio:.2,heightRatio:.2},sourceTitle:'Region source',note:'图中仍待核实的现象',createdAt:1,updatedAt:1}],updatedAt:1}}})},documentId);await open(page);await page.locator('.pi-reading-hint').getByRole('button',{name:'阅读回顾',exact:true}).click();await expect(page.locator('.pi-reading-recap')).toContainText('图中仍待核实的现象');await expect(page.locator('.pi-reading-recap')).toContainText('第 1 页 · 查看出处');expect(textRequests.length+visionRequests.length).toBe(calls)}finally{await page.close()}
}));
test('gives the existing return button priority over the hint in a narrow reader',async()=>preserve(async()=>{
 const page=await context.newPage();try{await seedNotes();await page.setViewportSize({width:300,height:480});await open(page);await page.keyboard.press('Control+f');await page.locator('#pdf-search-scope').selectOption('source');await page.locator('#pdf-search-query').fill('alpha');await expect(page.locator('#page-number')).toHaveValue('1');await page.keyboard.press('Escape');await expect(page.locator('#pdf-link-return')).toBeVisible();await page.waitForTimeout(2100);await expect(page.locator('.pi-reading-hint:visible')).toHaveCount(0);await page.locator('#pdf-link-return').click();await expect(page.locator('#page-number')).toHaveValue('2');await expect(page.locator('.pi-reading-hint')).toBeVisible()}finally{await page.close()}
}));
test('drops a previous document recap when another PDF is opened without changing its notes',async()=>preserve(async()=>{
 const page=await context.newPage();try{await seedNotes();const saved=(await local()).piPdfReadingAnnotationsV1;await open(page);await page.locator('.pi-reading-hint').getByRole('button',{name:'阅读回顾',exact:true}).click();await expect(page.locator('.pi-reading-recap')).toBeVisible();await page.locator('#file-input').setInputFiles({name:'different.pdf',mimeType:'application/pdf',buffer:createTwoPageTextPdf('A different document.','New page.')});await expect(page.locator('.pi-reading-recap')).toHaveCount(0);await expect(page.locator('.pdf-page .textLayer').first()).toContainText('A different document.');await page.waitForTimeout(2100);await expect(page.locator('.pi-reading-hint')).toHaveCount(0);expect((await local()).piPdfReadingAnnotationsV1).toEqual(saved)}finally{await page.close()}
}));
for(const language of ['zh-CN','en'])test(`keeps the ${language} dark 300px recap compact and focus inside its dialog`,async({},info)=>preserve(async()=>{
 const page=await context.newPage();try{await seedNotes();await worker().evaluate(async language=>await(globalThis as any).chrome.storage.local.set({uiLanguagePreference:language}),language);await page.setViewportSize({width:300,height:480});await page.emulateMedia({colorScheme:'dark'});await open(page);const hint=page.locator('.pi-reading-hint');await expect(hint).toBeVisible();await hint.locator('button').first().click();const recap=page.locator('.pi-reading-recap');await expect(recap).toBeVisible();await expect(recap.locator('blockquote').first()).toHaveText('gamma');await expect(recap.locator('blockquote').first()).toBeVisible();if(language==='en'){await expect(recap).toContainText('This document has 3 saved marks.');await expect(recap).toContainText('Saved reading position: page 2');await expect(recap.getByRole('link').first()).toHaveText('Page 1 · View source')}expect(await recap.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1);const box=await recap.boundingBox();expect(box!.x).toBeGreaterThanOrEqual(0);expect(box!.x+box!.width).toBeLessThanOrEqual(300);expect(box!.y+box!.height).toBeLessThanOrEqual(480);await page.screenshot({path:info.outputPath(`recap-${language}-300.png`)});await page.keyboard.press('Escape');await expect(recap).toHaveCount(0);expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1)}finally{await page.close()}
}));


const recapPages=['A distant recent highlight.','A nearby saved passage.','The previous reading location.','Another nearby passage.','A recently revised personal note.'];
const recapPdf=createMultiPageTextPdf(recapPages.map(text=>({text}))),recapFingerprint=createHash('sha256').update(recapPdf).digest('hex'),recapId=createHash('sha256').update(`pdf-content:${recapFingerprint}`).digest('hex').slice(0,32);
const recapNotes=recapPages.map((sourceText,index)=>({id:`context-${index+1}`,kind:'highlight',anchor:{kind:'text-quote',pageNumber:index+1,sourceText,prefix:'',suffix:''},sourceTitle:'Context reading paper',...(index===4?{note:'最近保存的人工笔记'}:{}),createdAt:0,updatedAt:[1000,2,1,0,900][index]!}));
async function seedContext(translation=false,spanning=false){
 const notes=spanning?[...recapNotes,{id:'context-span',kind:'highlight',anchor:{kind:'text-quote',pageNumber:2,sourceText:recapPages[1]!,prefix:'',suffix:''},continuations:[{kind:'text-quote',pageNumber:3,sourceText:recapPages[2]!,prefix:'',suffix:''},{kind:'text-quote',pageNumber:4,sourceText:recapPages[3]!,prefix:'',suffix:''}],sourceTitle:'Cross-page personal note',note:'跨页原笔记完整保留',createdAt:0,updatedAt:5}]:recapNotes;
 await worker().evaluate(async({id,notes,translation})=>{await(globalThis as any).chrome.storage.local.set({piPdfReadingAnnotationsV1:{[id]:{annotations:notes,updatedAt:1000}},piPdfReadingStatesV1:{[id]:{pageNumber:translation?1:3,pageRatio:0,zoomLevel:1,fitWidth:false,sidebarExpanded:false,updatedAt:10,...(translation?{translation:{mode:'reading',pageNumber:3,offsetRatio:0}}:{})}}})},{id:recapId,notes,translation});
}
async function openContext(page:Page){await page.goto(`chrome-extension://${extensionId}/pdf.html`);await page.locator('#file-input').setInputFiles({name:'context-recap.pdf',mimeType:'application/pdf',buffer:recapPdf});await expect(page.locator('.pdf-page').first()).toHaveAttribute('data-rendered','ready')}
async function contextRecap(page:Page){await page.locator('.pi-reading-hint').getByRole('button',{name:'阅读回顾',exact:true}).click();const dialog=page.locator('.pi-reading-recap');await expect(dialog).toBeVisible();return dialog}
function assertContextRecords(before:any,after:any){for(const key of ['piPdfReadingAnnotationsV1','piPdfTranslationMarkersV1','piPdfAreaNotesV1','piWebExcerptsV1','pdfDocumentTranslationRetainedV1','documentTranslationMemoryV1'])expect(after[key]).toEqual(before[key])}

test('recaps two marks near the saved page plus a recent note instead of the newest distant highlight',async()=>preserve(async()=>{
 const page=await context.newPage();try{
  await seedContext();const before=await local(),calls=textRequests.length+visionRequests.length;await openContext(page);await expect(page.locator('#page-number')).toHaveValue('3');
  const recap=await contextRecap(page);await expect(recap.locator('article')).toHaveCount(3);
  await expect(recap.locator('blockquote')).toHaveText([recapPages[2]!,recapPages[1]!,recapPages[4]!]);
  await expect(recap.locator('[data-recap-reason=nearby]')).toHaveCount(2);await expect(recap.locator('[data-recap-reason=recent-note]')).toContainText('最近保存的人工笔记');
  await expect(recap).not.toContainText(recapPages[0]!);await recap.getByRole('link').last().click();await expect(recap).not.toBeVisible();
  await expect(page.locator('#page-number')).toHaveValue('5');await page.locator('#pdf-link-return').click();await expect(page.locator('#page-number')).toHaveValue('3');
  assertContextRecords(before,await local());expect(textRequests.length+visionRequests.length).toBe(calls);
 }finally{await page.close()}
}));

test('keeps the original resume page while another saved position and note change arrive behind an unsaved draft',async()=>preserve(async()=>{
 const page=await context.newPage();try{
  await seedContext();await openContext(page);await expect(page.locator('#page-number')).toHaveValue('3');
  await expect(page.locator('#pdf-original-copy')).toHaveJSProperty('hidden',false);
  await clickPdfReaderAction(page,'pdf-open-annotations');await page.locator('.pdf-annotation-edit').first().click();
  const draft=page.locator('.pdf-annotation-editor textarea');await draft.fill('不应进入回顾的未保存草稿');
  await expect.poll(async()=>(await local()).piPdfReadingStatesV1[recapId]?.pageNumber).toBe(3);
  // Hold the old window's scroll checkpoint until the other window has saved.
  const now = Date.now();
  await page.clock.install({time:now});
  await page.clock.pauseAt(now + 1000);
  const scrollTime = await page.evaluate(() => {
    const scope = globalThis as any;
    const runtime = scope.chrome.runtime;
    const send = runtime.sendMessage.bind(runtime);
    scope.pendingScrollSave = new Promise<void>((resolve, reject) => {
      runtime.sendMessage = (message:any, ...args:any[]) => {
        const response = send(message, ...args);
        if (message.type === 'SAVE_PDF_READING_STATE') {
          runtime.sendMessage = send;
          response.then(resolve, reject);
        }
        return response;
      };
    });
    document.querySelector('#document-stage')!.dispatchEvent(new Event('scroll'));
    return Date.now();
  });
  await worker().evaluate(async ({id,updatedAt}) => {
    const storage = (globalThis as any).chrome.storage.local;
    const stored = await storage.get(['piPdfReadingStatesV1','piPdfReadingAnnotationsV1']);
    Object.assign(stored.piPdfReadingStatesV1[id], {pageNumber:1,updatedAt});
    const note = stored.piPdfReadingAnnotationsV1[id].annotations.find((item:any) => item.id === 'context-5');
    note.note = '另一窗口刚保存的新笔记';
    note.updatedAt = 2000;
    await storage.set(stored);
  }, {id:recapId,updatedAt:scrollTime + 1});
  await page.clock.runFor(500);
  await page.evaluate(() => (globalThis as any).pendingScrollSave);
  await page.clock.resume();
  const changed=await local();await expect(draft).toHaveValue('不应进入回顾的未保存草稿');await expect(page.locator('.pi-reading-hint:visible')).toHaveCount(0);
  const raw=await page.evaluate(async id=>await(globalThis as any).chrome.runtime.sendMessage({type:'READING_HINT',payload:{target:{kind:'pdf',documentId:id},action:'snapshot'}}),recapId);expect(raw.data.pageNumber).toBe(1);
  await page.locator('.pdf-annotation-editor').getByRole('button',{name:'取消',exact:true}).click();
  if(await page.locator('#pdf-annotations-dialog').isVisible())await page.locator('#pdf-annotations-close').click();
  const recap=await contextRecap(page);await expect(recap).toContainText('已保存阅读位置：第 3 页');
  await expect(recap.locator('blockquote').first()).toHaveText(recapPages[2]!);await expect(recap).toContainText('另一窗口刚保存的新笔记');await expect(recap).not.toContainText('不应进入回顾的未保存草稿');
  assertContextRecords(changed,await local());
 }finally{await page.close()}
}));

test('uses the prior translated reading page even when the hidden source viewport was saved on another page',async()=>preserve(async()=>{
 const page=await context.newPage();try{
  await seedContext(true);await page.goto(`chrome-extension://${extensionId}/pdf.html`);
  const raw=await page.evaluate(async id=>await(globalThis as any).chrome.runtime.sendMessage({type:'READING_HINT',payload:{target:{kind:'pdf',documentId:id},action:'snapshot'}}),recapId);expect(raw.data.pageNumber).toBe(3);
  await page.locator('#file-input').setInputFiles({name:'context-recap.pdf',mimeType:'application/pdf',buffer:recapPdf});await expect(page.locator('.pdf-page').first()).toHaveAttribute('data-rendered','ready');
  const recap=await contextRecap(page);await expect(recap).toContainText('已保存阅读位置：第 3 页');await expect(recap.locator('blockquote').first()).toHaveText(recapPages[2]!);
 }finally{await page.close()}
}));

test('recognizes a cross-page note spanning the resume page without changing the original excerpt or summary payload',async()=>preserve(async()=>{
 const page=await context.newPage();try{
  await seedContext(false,true);await openContext(page);const before=await local(),calls=textRequests.length+visionRequests.length;
  const raw=await page.evaluate(async id=>{const c=(globalThis as any).chrome;return {recap:await c.runtime.sendMessage({type:'READING_HINT',payload:{target:{kind:'pdf',documentId:id},action:'snapshot'}}),summary:await c.runtime.sendMessage({type:'PREVIEW_NOTE_SUMMARY',payload:{target:{kind:'pdf',documentId:id}}})}},recapId);
  const span=raw.recap.data.sources.find((source:any)=>source.id.includes('context-span'));expect(span.pageNumber).toBe(2);expect(span.endPageNumber).toBe(4);expect(span.updatedAt).toBe(5);
  expect(raw.summary.data.sources.every((source:any)=>!('updatedAt' in source)&&!('endPageNumber' in source))).toBe(true);
  const recap=await contextRecap(page);await expect(recap.locator('[data-recap-reason=nearby]').first()).toContainText('跨页原笔记完整保留');
  await recap.getByRole('link',{name:'第 2–4 页 · 查看出处',exact:true}).click();await expect(page.locator('#page-number')).toHaveValue('2');await page.locator('#pdf-link-return').click();await expect(page.locator('#page-number')).toHaveValue('3');
  assertContextRecords(before,await local());expect(textRequests.length+visionRequests.length).toBe(calls);
 }finally{await page.close()}
}));

test('prioritizes recent webpage notes when no reliable saved location exists and keeps source return intact',async()=>preserve(async()=>{
 const page=await context.newPage(),url='https://www.overleaf.com/project/pi-recap-recent-notes';try{
  const entries=[{id:'highlight',time:1000},{id:'older-note',time:10,note:'较早的个人笔记'},{id:'latest-note',time:30,note:'最近修改的个人笔记'},{id:'middle-note',time:20,note:'另一条人工笔记'}].map(({id,time,note})=>({markerId:id,pageUrl:url,anchor:{sourceText:`Saved ${id} passage.`,prefix:'',suffix:''},content:{sourceTitle:'Web note source',originalText:`Saved ${id} passage.`,translatedText:`保留的 ${id} 人工译文`,...(note?{note}:{})},createdAt:0,updatedAt:time}));
  const webId=createHash('sha256').update(url).digest('hex').slice(0,32);await worker().evaluate(async({webId,entries})=>await(globalThis as any).chrome.storage.local.set({piWebExcerptsV1:{[webId]:entries}}),{webId,entries});
  await context.route(url,r=>r.fulfill({contentType:'text/html',body:'<h1>Reading source</h1>'+entries.map(item=>`<p id="${item.markerId}" style="margin-top:900px">${item.content.originalText}</p>`).join('')+'<div style="height:900px"></div>'}));
  const before=await local(),calls=textRequests.length+visionRequests.length;await page.goto(url);const root=page.locator('#tex-selection-translator-root');await root.locator('.pi-reading-hint').getByRole('button',{name:'阅读回顾',exact:true}).click();
  const recap=root.locator('.pi-reading-recap');await expect(recap.locator('blockquote')).toHaveText(['Saved latest-note passage.','Saved middle-note passage.','Saved older-note passage.']);
  await expect(recap.locator('[data-recap-reason=recent-note]')).toHaveCount(3);await expect(recap).not.toContainText('已保存阅读位置');
  const position=await page.evaluate(()=>scrollY);await recap.getByRole('link').first().click();await expect.poll(()=>page.locator('#latest-note').evaluate(node=>Math.abs(node.getBoundingClientRect().top+node.clientHeight/2-innerHeight/2))).toBeLessThan(2);
  await root.locator('.source-reading-back').click();await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(position);assertContextRecords(before,await local());expect(textRequests.length+visionRequests.length).toBe(calls);
  await context.unroute(url);
 }finally{await page.close()}
}));

for(const language of ['zh-CN','en'])test(`keeps nearby and recent-note reasons compact in the ${language} dark 300px recap`,async({},info)=>preserve(async()=>{
 const page=await context.newPage();try{
  await seedContext();await worker().evaluate(async language=>await(globalThis as any).chrome.storage.local.set({uiLanguagePreference:language}),language);
  await page.setViewportSize({width:300,height:480});await page.emulateMedia({colorScheme:'dark'});await openContext(page);
  await page.locator('.pi-reading-hint button').first().click();const recap=page.locator('.pi-reading-recap');await expect(recap).toBeVisible();
  await expect(recap.locator('.pi-recap-context')).toHaveText(language==='en'?['Near your last position','Near your last position','Recent notes']:['停留处附近','停留处附近','最近笔记']);
  await expect(recap.locator('article')).toHaveCount(3);expect(await recap.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1);
  const box=await recap.boundingBox();expect(box!.x).toBeGreaterThanOrEqual(0);expect(box!.x+box!.width).toBeLessThanOrEqual(300);expect(box!.y+box!.height).toBeLessThanOrEqual(480);
  await expect(recap.locator('.note-summary-actions button').first()).toBeVisible();await page.screenshot({path:info.outputPath(`recap-context-${language}-300.png`)});
  await recap.locator('.note-summary-actions button').last().click();const summary=page.locator('.pi-note-summary:not(.pi-reading-recap)');await expect(summary.locator('input[type=checkbox]')).toHaveCount(5);await expect(summary.locator('input:checked')).toHaveCount(5);
  await expect(summary.locator('.note-summary-count')).toContainText(language==='en'?'5 items':'5 条');
 }finally{await page.close()}
}));

test('lets the reader menu temporarily take priority over a visible recap on a narrow screen',async()=>preserve(async()=>{
  const page=await context.newPage(),calls=textRequests.length+visionRequests.length;
  try{
    await seedNotes();
    await page.setViewportSize({width:300,height:480});
    await open(page);
    const hint=page.locator('.pi-reading-hint'),menu=page.locator('#pdf-reader-menu');
    await expect(hint).toBeVisible();
    await menu.locator(':scope > summary').click();
    await expect(hint).toBeHidden();
    await page.locator('#fit-page').click();
    await expect(page.locator('#fit-page')).toHaveAttribute('aria-pressed','true');
    await expect(menu).toHaveJSProperty('open',false);
    await expect(hint).toBeVisible();
    await hint.locator('button').first().click();
    await expect(page.locator('.pi-reading-recap')).toBeVisible();
    expect(textRequests.length+visionRequests.length).toBe(calls);
  }finally{await page.close()}
}));
test('closes the active PDF menu on Escape before the restored reading sidebar can consume it',async()=>preserve(async()=>{
 const page=await context.newPage(),calls=textRequests.length+visionRequests.length;try{
  await seedNotes();const saved=(await local()).piPdfReadingAnnotationsV1;await page.setViewportSize({width:360,height:700});await open(page);
  await expect(page.locator('#tex-selection-translator-root')).toBeAttached();
  await openPdfReadingSidebar(page);
  const overlay=page.locator('#tex-selection-translator-root'),menu=page.locator('#pdf-reader-menu'),toggle=menu.locator(':scope > summary');await expect(overlay).toHaveAttribute('data-pi-view','sidebar');
  await toggle.click();await page.locator('#fit-width').focus();await page.keyboard.press('Escape');
  await expect(menu).toHaveJSProperty('open',false);await expect(toggle).toBeFocused();await expect(overlay).toHaveAttribute('data-pi-view','sidebar');
  await clickPdfReaderAction(page,'fit-width');await expect(menu).toHaveJSProperty('open',false);await expect(overlay).toHaveAttribute('data-pi-view','sidebar');
  await page.locator('.pi-reading-hint').getByRole('button',{name:'阅读回顾',exact:true}).click();const recap=page.locator('.pi-reading-recap');await expect(recap).toBeVisible();await page.keyboard.press('Escape');await expect(recap).toHaveCount(0);await expect(overlay).toHaveAttribute('data-pi-view','sidebar');
  expect((await local()).piPdfReadingAnnotationsV1).toEqual(saved);expect(textRequests.length+visionRequests.length).toBe(calls);
 }finally{await page.close()}
}));

async function recapSummaryMock(hold=false){
 const attempts:any[]=[],gate:{release?:()=>void}={};const waiting=new Promise<void>(resolve=>gate.release=resolve);
 const handler=async(route:Route)=>{const request=route.request().postDataJSON();if(!request?.messages?.[0]?.content?.startsWith('Summarize only the supplied'))return route.fallback();attempts.push(request);if(hold)await waiting;const excerpts=JSON.parse(request.messages[1].content).excerpts;try{await route.fulfill({contentType:'application/json',body:JSON.stringify({choices:[{message:{content:JSON.stringify({points:excerpts.map((item:any)=>({kind:'source',text:'Fixed local recap summary. '.repeat(6),sources:[item.id]}))})},finish_reason:'stop'}]})})}catch{/* A cancelled fixed response may already be closed. */}};
 await context.route('https://www.overleaf.com/pi-translator-e2e-api/**',handler);return {attempts,release:()=>gate.release?.(),dispose:async()=>{gate.release?.();await context.unroute('https://www.overleaf.com/pi-translator-e2e-api/**',handler)}};
}
const childSummary=(page:Page)=>page.locator('.pi-note-summary:not(.pi-reading-recap)');

test('returns from repeated PDF source visits to the same recap list, scroll and focused citation',async()=>preserve(async()=>{
 const page=await context.newPage();try{
  await seedContext();const before=await local(),calls=textRequests.length+visionRequests.length;await page.setViewportSize({width:360,height:480});await openContext(page);const recap=await contextRecap(page),original=await recap.elementHandle();
  for(let visit=0;visit<2;visit++){
   const link=recap.getByRole('link').last();await link.scrollIntoViewIfNeeded();await link.focus();const scroll=await recap.locator('.pi-task-body').evaluate(node=>node.scrollTop);await link.click();await expect(recap).not.toBeVisible();await expect(page.locator('#page-number')).toHaveValue('5');await expect(page.locator('#pdf-link-return')).toHaveText('← 返回回顾');
   await page.locator('#pdf-link-return').click();await expect(recap).toBeVisible();expect(await recap.evaluate((node,original)=>node===original,original)).toBe(true);await expect(link).toBeFocused();await expect.poll(()=>recap.locator('.pi-task-body').evaluate(node=>node.scrollTop)).toBe(scroll);await expect(page.locator('#page-number')).toHaveValue('3');await expect(page.locator('#pdf-link-return')).not.toBeVisible();
  }
  await recap.getByRole('button',{name:'继续阅读',exact:true}).click();await expect(recap).toHaveCount(0);assertContextRecords(before,await local());expect(textRequests.length+visionRequests.length).toBe(calls);
 }finally{await page.close()}
}));

test('keeps a generated summary, selected notes and purpose across recap and source round trips',async()=>preserve(async()=>{
 const page=await context.newPage(),mock=await recapSummaryMock();try{
  await seedContext();await page.setViewportSize({width:360,height:480});await openContext(page);const before=await local(),recap=await contextRecap(page),body=recap.locator('.pi-task-body');await body.evaluate(node=>node.scrollTop=node.scrollHeight);const recapScroll=await body.evaluate(node=>node.scrollTop);
  await recap.getByRole('button',{name:'整理本篇笔记',exact:true}).click();const summary=childSummary(page);await expect(summary.getByRole('button',{name:'生成小结',exact:true})).toBeEnabled();await summary.locator('.note-summary-range > summary').click();await summary.locator('input[type=checkbox]').first().uncheck();await summary.locator('.note-summary-purpose select').selectOption('research');await summary.getByRole('button',{name:'生成小结',exact:true}).click();await expect(summary.locator('.note-summary-result')).toBeVisible();const result=await summary.locator('.note-summary-result').elementHandle(),text=await summary.locator('.note-summary-result').innerText();
  await summary.locator('.note-summary-sources a').first().click();await expect(summary).not.toBeVisible();await expect(page.locator('#pdf-link-return')).toHaveText('← 返回小结');await page.locator('#pdf-link-return').click();await expect(summary).toBeVisible();await expect(recap).not.toBeVisible();
  for(let visit=0;visit<2;visit++){
   await summary.getByRole('button',{name:'返回回顾',exact:true}).click();await expect(recap).toBeVisible();await expect(summary).not.toBeVisible();await expect(recap.locator('article').first()).toHaveCSS('padding-top','10px');await expect.poll(()=>body.evaluate(node=>node.scrollTop)).toBe(recapScroll);await expect(recap.getByRole('button',{name:'整理本篇笔记',exact:true})).toBeFocused();
   await recap.getByRole('button',{name:'整理本篇笔记',exact:true}).click();await expect(summary).toBeVisible();expect(await summary.locator('.note-summary-result').evaluate((node,result)=>node===result,result)).toBe(true);await expect(summary.locator('.note-summary-result')).toHaveText(text,{useInnerText:true});await expect(summary.locator('input:checked')).toHaveCount(4);await expect(summary.locator('.note-summary-purpose select')).toHaveValue('research');expect(mock.attempts).toHaveLength(1);
  }
  await page.keyboard.press('Escape');await expect(recap).toBeVisible();await recap.getByRole('button',{name:'继续阅读',exact:true}).click();await expect(recap).toHaveCount(0);await expect(summary).toHaveCount(0);assertContextRecords(before,await local());
 }finally{await page.close();await mock.dispose()}
}));

test('refreshes changed recap records locally after a source visit without moving the original resume page',async()=>preserve(async()=>{
 const page=await context.newPage();try{
  await seedContext();await openContext(page);const recap=await contextRecap(page);await recap.getByRole('link').last().click();await expect(page.locator('#page-number')).toHaveValue('5');
  await worker().evaluate(async id=>{const s=(globalThis as any).chrome.storage.local,data=await s.get('piPdfReadingAnnotationsV1'),state=data.piPdfReadingAnnotationsV1[id];state.annotations.find((item:any)=>item.id==='context-5').note='来源查阅期间保存的人工笔记';state.annotations.find((item:any)=>item.id==='context-5').updatedAt=2000;state.updatedAt=2000;await s.set(data)},recapId);const changed=await local(),calls=textRequests.length+visionRequests.length;
  await page.locator('#pdf-link-return').click();await expect(recap).toBeVisible();await expect(recap).toContainText('来源查阅期间保存的人工笔记');await expect(recap).toContainText('已保存阅读位置：第 3 页');await expect(recap.getByRole('link').last()).toBeFocused();await expect(page.locator('#page-number')).toHaveValue('3');assertContextRecords(changed,await local());expect(textRequests.length+visionRequests.length).toBe(calls);
 }finally{await page.close()}
}));

test('retains the old summary and selection while changed notes require explicit preview after returning through recap',async()=>preserve(async()=>{
 const page=await context.newPage(),mock=await recapSummaryMock();try{
  await seedContext();await openContext(page);const recap=await contextRecap(page);await recap.getByRole('button',{name:'整理本篇笔记',exact:true}).click();const summary=childSummary(page);await expect(summary.getByRole('button',{name:'生成小结',exact:true})).toBeEnabled();await summary.locator('.note-summary-range > summary').click();await summary.locator('input[type=checkbox]').first().uncheck();await summary.getByRole('button',{name:'生成小结',exact:true}).click();await expect(summary.locator('.note-summary-result')).toBeVisible();const text=await summary.locator('.note-summary-result').innerText();await summary.getByRole('button',{name:'返回回顾',exact:true}).click();
  await worker().evaluate(async id=>{const s=(globalThis as any).chrome.storage.local,data=await s.get('piPdfReadingAnnotationsV1'),state=data.piPdfReadingAnnotationsV1[id];state.annotations[0].note='另一个窗口的新修正';state.annotations[0].updatedAt=3000;state.updatedAt=3000;await s.set(data)},recapId);const changed=await local();
  await recap.getByRole('button',{name:'整理本篇笔记',exact:true}).click();await expect(summary).toContainText('笔记或接口已变化');await expect(summary.locator('.note-summary-result')).toHaveText(text,{useInnerText:true});await expect(summary.locator('input:checked')).toHaveCount(4);await expect(summary.getByRole('button',{name:'重新生成',exact:true})).toBeDisabled();expect(mock.attempts).toHaveLength(1);assertContextRecords(changed,await local());
 }finally{await page.close();await mock.dispose()}
}));

test('does not consume recap return or change a draft while source reading has an unsaved edit',async()=>preserve(async()=>{
 const page=await context.newPage();try{
  await seedContext();await openContext(page);const recap=await contextRecap(page);await recap.getByRole('link').last().click();await expect(recap).not.toBeVisible();await page.evaluate(()=>{const input=document.createElement('textarea');input.ariaLabel='Unsubmitted reading draft';input.style.cssText='position:fixed;left:0;top:100px;width:200px;height:70px;z-index:2147483647';document.body.append(input)});const draft=page.getByRole('textbox',{name:'Unsubmitted reading draft'});await draft.fill('保留未保存草稿，不写回笔记');const before=await local(),calls=textRequests.length+visionRequests.length;
  await page.locator('#pdf-link-return').click();await expect(draft).toHaveValue('保留未保存草稿，不写回笔记');await expect(page.locator('#page-number')).toHaveValue('5');await expect(page.locator('#pdf-link-return')).toHaveText('← 返回回顾');await expect(recap).not.toBeVisible();
  await draft.fill('');await page.locator('#pdf-link-return').click();await expect(recap).toBeVisible();await expect(page.locator('#page-number')).toHaveValue('3');assertContextRecords(before,await local());expect(textRequests.length+visionRequests.length).toBe(calls);
 }finally{await page.close()}
}));

test('cancels summary generation before returning and disposes both retained dialogs on leaving the recap',async()=>preserve(async()=>{
 const page=await context.newPage(),mock=await recapSummaryMock(true);try{
  await seedContext();await openContext(page);const before=await local(),recap=await contextRecap(page);await recap.getByRole('button',{name:'整理本篇笔记',exact:true}).click();const summary=childSummary(page);await expect(summary.getByRole('button',{name:'生成小结',exact:true})).toBeEnabled();await summary.getByRole('button',{name:'生成小结',exact:true}).click();await expect.poll(()=>mock.attempts.length).toBe(1);await page.keyboard.press('Escape');await expect(summary).toBeVisible();await expect(summary.getByRole('button',{name:'返回回顾',exact:true})).toBeVisible();await summary.getByRole('button',{name:'返回回顾',exact:true}).click();await expect(recap).toBeVisible();await recap.getByRole('button',{name:'继续阅读',exact:true}).click();mock.release();await expect(page.locator('.pi-note-summary')).toHaveCount(0);
  await page.locator('#file-input').setInputFiles({name:'next-document.pdf',mimeType:'application/pdf',buffer:createTwoPageTextPdf('Another saved document.','Second page')});await expect(page.locator('.pdf-page .textLayer').first()).toContainText('Another saved document.');await expect(page.locator('#pdf-link-return')).not.toBeVisible();expect(mock.attempts).toHaveLength(1);assertContextRecords(before,await local());
 }finally{mock.release();await page.close();await mock.dispose()}
}));

test('keeps the webpage recap and summary through cited source navigation and nested reading scroll returns',async()=>preserve(async()=>{
 const page=await context.newPage(),mock=await recapSummaryMock(),url='https://www.overleaf.com/project/pi-recap-return-web';try{
  const entries=words.map((word,index)=>({markerId:`return-${word}`,pageUrl:url,anchor:{sourceText:`Saved ${word} web passage.`,prefix:'',suffix:''},content:{sourceTitle:'Web recap source',sourceUrl:url,originalText:`Saved ${word} web passage.`,translatedText:`原有 ${word} 人工译文`,note:`保留的 ${word} 笔记`},createdAt:0,updatedAt:index+1})),webId=createHash('sha256').update(url).digest('hex').slice(0,32);await worker().evaluate(async({webId,entries})=>await(globalThis as any).chrome.storage.local.set({piWebExcerptsV1:{[webId]:entries}}),{webId,entries});
  await context.route(url,r=>r.fulfill({contentType:'text/html',body:'<div id="reading-scroll" style="height:400px;overflow:auto">'+entries.map(item=>`<p id="${item.markerId}" style="margin-top:700px">${item.content.originalText}</p>`).join('')+'<div style="height:700px"></div></div>'}));await page.goto(url);const root=page.locator('#tex-selection-translator-root');await root.locator('.pi-reading-hint').getByRole('button',{name:'阅读回顾',exact:true}).click();const recap=root.locator('.pi-reading-recap'),before=await local(),scroll=await page.locator('#reading-scroll').evaluate(node=>node.scrollTop);
  await recap.getByRole('link').first().click();await expect(recap).not.toBeVisible();await expect(root.locator('.source-reading-back')).toHaveText('← 返回回顾');await root.locator('.source-reading-back').click();await expect(recap).toBeVisible();await expect.poll(()=>page.locator('#reading-scroll').evaluate(node=>node.scrollTop)).toBe(scroll);
  await recap.getByRole('button',{name:'整理本篇笔记',exact:true}).click();const summary=root.locator('.pi-note-summary:not(.pi-reading-recap)');await expect(summary.getByRole('button',{name:'生成小结',exact:true})).toBeEnabled();await summary.getByRole('button',{name:'生成小结',exact:true}).click();await expect(summary.locator('.note-summary-result')).toBeVisible();await summary.locator('.note-summary-sources a').first().click();await expect(summary).not.toBeVisible();await expect(root.locator('.source-reading-back')).toHaveText('← 返回小结');await root.locator('.source-reading-back').click();await expect(summary).toBeVisible();await summary.getByRole('button',{name:'返回回顾',exact:true}).click();await expect(recap).toBeVisible();await recap.getByRole('button',{name:'整理本篇笔记',exact:true}).click();await expect(summary.locator('.note-summary-result')).toBeVisible();expect(mock.attempts).toHaveLength(1);assertContextRecords(before,await local());await context.unroute(url);
 }finally{await page.close();await mock.dispose()}
}));

test('clears a retained recap and active summary on document replacement and ignores the cancelled late result',async()=>preserve(async()=>{
 const page=await context.newPage(),mock=await recapSummaryMock(true);try{
  await seedContext();await openContext(page);const before=await local(),recap=await contextRecap(page);await recap.getByRole('button',{name:'整理本篇笔记',exact:true}).click();const summary=childSummary(page);await expect(summary.getByRole('button',{name:'生成小结',exact:true})).toBeEnabled();await summary.getByRole('button',{name:'生成小结',exact:true}).click();await expect.poll(()=>mock.attempts.length).toBe(1);
  await page.locator('#file-input').setInputFiles({name:'replacement.pdf',mimeType:'application/pdf',buffer:createTwoPageTextPdf('A separately opened research file.','Another page')});await expect(page.locator('.pdf-page .textLayer').first()).toContainText('A separately opened research file.');await expect(page.locator('.pi-note-summary')).toHaveCount(0);mock.release();await expect(page.locator('#pdf-link-return')).not.toBeVisible();await expect(page.locator('.note-summary-result')).toHaveCount(0);expect(mock.attempts).toHaveLength(1);assertContextRecords(before,await local());
 }finally{mock.release();await page.close();await mock.dispose()}
}));

for(const language of ['zh-CN','en'])test(`keeps ${language} dark 300px recap-summary returns readable and retains focus`,async({},info)=>preserve(async()=>{
 const page=await context.newPage(),mock=await recapSummaryMock();try{
  await seedContext();await worker().evaluate(async language=>await(globalThis as any).chrome.storage.local.set({uiLanguagePreference:language}),language);await page.setViewportSize({width:300,height:480});await page.emulateMedia({colorScheme:'dark'});await openContext(page);await page.locator('.pi-reading-hint button').first().click();const recap=page.locator('.pi-reading-recap');await recap.getByRole('link').last().click();await expect(page.locator('#pdf-link-return')).toHaveText(language==='en'?'← Back to recap':'← 返回回顾');await page.screenshot({path:info.outputPath(`recap-source-return-${language}-300.png`)});await page.locator('#pdf-link-return').click();await expect(recap).toBeVisible();await recap.locator('.note-summary-actions button').last().click();const summary=childSummary(page);await expect(summary.getByRole('button',{name:language==='en'?'Generate summary':'生成小结',exact:true})).toBeEnabled();await summary.getByRole('button',{name:language==='en'?'Generate summary':'生成小结',exact:true}).click();await expect(summary.locator('.note-summary-result')).toBeVisible();const back=summary.getByRole('button',{name:language==='en'?'Back to recap':'返回回顾',exact:true});await expect(back).toBeVisible();expect(await summary.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1);await page.screenshot({path:info.outputPath(`summary-recap-return-${language}-300.png`)});await back.click();await expect(recap).toBeVisible();await expect(recap.locator('.note-summary-actions button').last()).toBeFocused();expect(await recap.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1);await page.screenshot({path:info.outputPath(`recap-restored-${language}-300.png`)});expect(mock.attempts).toHaveLength(1);
 }finally{await page.close();await mock.dispose()}
}));

