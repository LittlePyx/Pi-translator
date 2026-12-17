import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {buildSync} from 'esbuild';
import type {Page,Locator} from '@playwright/test';
import {
  context, createTwoPageTextPdf, expect, extensionId, installEdgeExtensionHooks,
  page, mockControl, OVERLEAF_FIXTURE_URL, replaceStoredApiKeys, setStoredSidebarMode, selectElementText, test, textRequests, visionRequests,
} from './support/edge-extension-fixture';
import {openPdfTranslationOptions} from './support/pdf-controls';

installEdgeExtensionHooks();
const worker=()=>context.serviceWorkers()[0]!;
const stored=(key:string)=>worker().evaluate(async key=>(await (globalThis as any).chrome.storage.local.get(key))[key],key);
const words=async()=>await stored('piVocabularyBookV1')??[];
const requests=()=>textRequests.length+visionRequests.length;
async function open(path:string){
  const tab=await context.newPage();
  await tab.goto(`chrome-extension://${extensionId}/${path}`);
  return tab;
}
async function book(word:string){
  const options=await open('options.html#storage');
  await options.locator('#vocabulary-book-library > summary').click();
  const row=options.locator('.vocabulary-book-item').filter({hasText:word});
  await expect(row).toBeVisible();
  return {options,row};
}
async function collect(tab:Page){
  const overlay=tab.locator('#tex-selection-translator-root');
  await expect(overlay).toHaveAttribute('data-pi-view','trigger');
  await tab.keyboard.press('t');
  const button=overlay.locator('.lexical-vocab');
  await expect(button).toHaveAttribute('aria-pressed','false');
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed','true');
  await tab.keyboard.press('Escape');
}
async function menuAction(row:Locator,label:string){
  await row.locator('.library-menu > summary').click();
  await row.getByRole('button',{name:label,exact:true}).click();
}
async function checkNote(options:Page,row:Locator,note:string){
  const editor=options.locator('#web-excerpts-library .saved-web-excerpt-editor');
  const input=editor.locator('textarea[name="note"]');
  const write=row.getByRole('button',{name:'写笔记'});
  await write.click();
  await expect(input).toHaveValue('');
  await input.fill('未保存');
  await editor.getByRole('button',{name:'取消'}).click();
  await expect(editor).toHaveCount(0);
  await write.click();
  await expect(input).toHaveValue('');
  await input.fill(note);
  await editor.getByRole('button',{name:'保存'}).click();
  await expect(editor).toHaveCount(0);
  await expect(write).toBeFocused();
  await write.click();
  await expect(input).toHaveValue(note);
  await input.fill('未保存的第二次修改');
  await write.click();
  await expect(input).toHaveValue('未保存的第二次修改');
  await editor.getByRole('button',{name:'取消'}).click();
  await expect(write).toBeFocused();
}
test.beforeEach(async()=>{
  await worker().evaluate(async()=>{await (globalThis as any).chrome.storage.local.remove('piVocabularyBookV1')});
});
test('OpenReview follows late, replaced and removed PDF links without observer feedback',async()=>{
  const bundle=buildSync({stdin:{contents:"import {enhanceAcademicPaperLinks} from './core/content/academic-paper-links'; window.enhance = enhanceAcademicPaperLinks;",resolveDir:process.cwd(),loader:'ts'},bundle:true,write:false,format:'iife',logLevel:'silent'}).outputFiles[0]!.text;
  const forum=await context.newPage();
  try{
    await forum.setContent('<body></body>');
    await forum.addScriptTag({content:bundle});
    const result=await forum.evaluate(async()=>{
      const link=document.createElement('a');
      link.setAttribute('href','/pdf?id=first');
      link.className='citation_pdf_url';
      let writes=0,opened='';
      const controller=(window as any).enhance({pageUrl:'https://openreview.net/forum?id=first',doc:document,onOpenPdf:(url:string)=>{opened=url}});
      const selector='[data-pi-academic-pdf-entry]';
      const guard=new MutationObserver(records=>{
        for(const rec of records)if(rec.target instanceof Element&&rec.target.matches(selector))writes++;
        if(writes>=50){guard.disconnect();controller.cleanup()}
      });
      guard.observe(document.body,{childList:true,subtree:true});
      const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
      document.body.append(link);
      await tick();
      const button=document.querySelector<HTMLButtonElement>(selector);
      for(let i=0;i<24;i++)document.body.append(document.createElement('p'));
      controller.refreshLabels();
      await tick();
      const next=link.cloneNode(true) as HTMLAnchorElement;
      link.replaceWith(next);
      await tick();
      next.setAttribute('href','/pdf?id=second');
      await tick();
      button?.click();
      const moved=next.nextElementSibling===button&&document.querySelectorAll(selector).length===1;
      next.remove();
      await tick();
      const removed=!document.querySelector(selector);
      guard.disconnect();controller.cleanup();
      return {writes,opened,moved,removed};
    });
    expect(result).toEqual({writes:0,opened:'https://openreview.net/pdf?id=second',moved:true,removed:true});
  }finally{await forum.close()}
});

test('two quick lookups save concurrently, and edits, clear or language changes discard stale responses',async()=>{
  const count=requests();
  const popup=await context.newPage();
  const second=await open('popup.html');
  try{
    await popup.addInitScript(()=>{
      const api=(globalThis as any).chrome.runtime;
      const send=api.sendMessage.bind(api);
      api.sendMessage=(request:any,...rest:any[])=>request?.type==='QUICK_TRANSLATE_TEXT'
        ?new Promise(resolve=>{(window as any).releaseLookup=()=>{
          delete (window as any).releaseLookup;
          resolve({ok:true,data:{result:{translatedText:'delayed previous answer'},effectiveTargetLanguage:'zh-CN',autoReversed:false}});
        }}):send(request,...rest);
    });
    await popup.goto(`chrome-extension://${extensionId}/popup.html`);
    const input=popup.locator('#quick-lookup-input');
    const result=popup.locator('#quick-lookup-result');
    const submit=popup.locator('#quick-lookup-submit');
    await input.fill('convergence');
    await second.locator('#quick-lookup-input').fill('momentum');
    await Promise.all([popup,second].map(async tab=>{
      const button=tab.locator('.pi-quick-lookup-vocab');
      await button.click();
      await expect(button).toHaveAttribute('aria-pressed','true');
    }));
    expect((await words()).map((item:any)=>item.key).sort()).toEqual(['convergence','momentum']);
    for(const change of ['edit','clear','language']){
      await input.fill('unknownxyzexample');
      await expect(result).toBeHidden();
      await submit.click();
      await popup.waitForFunction(()=>typeof (window as any).releaseLookup==='function');
      if(change==='language')await popup.locator('#target-language').selectOption('es');
      else await input.fill(change==='edit'?'velocity':'');
      await popup.evaluate(()=>(window as any).releaseLookup());
      await expect(submit).toBeEnabled();
      if(change==='edit')await expect(result).toContainText('速度');
      else await expect(result).toBeHidden();
      await expect(result).not.toContainText('delayed previous answer');
    }
    await popup.locator('#target-language').selectOption('zh-CN');
    await expect.poll(async()=>(await stored('extensionSettings')).targetLanguage).toBe('zh-CN');
    expect(requests()).toBe(count);
  }finally{await popup.close();await second.close()}
});

test('web selection returns to its own quote, edits notes in place and rechecks changed document terms',async({},info)=>{
  const count=requests();
  await replaceStoredApiKeys({'vision-e2e':'e2e-vision-key'});
  await page.bringToFront();
  await page.evaluate(()=>{
    const p=document.createElement('p');
    p.style.cssText='margin-block:1400px 1800px';
    p.innerHTML='Uniform <span id="study-word">convergence</span> holds on compact sets.';
    document.body.append(p);p.scrollIntoView({block:'center'});
  });
  await selectElementText('#study-word');
  await collect(page);
  const [entry]=await words();
  expect(entry).toMatchObject({word:'convergence',origin:{kind:'web'},targetLanguage:'zh-CN'});
  expect(entry.documentId).toBeTruthy();
  expect(entry.contextSentence).toBe('Uniform convergence holds on compact sets.');
  await page.evaluate(()=>{getSelection()?.removeAllRanges();scrollTo({top:132,behavior:'instant'})});
  const {options,row}=await book('convergence');
  try{
    const tabs=context.pages().length;
    await row.locator('a.vocabulary-book-source').click();
    const back=page.locator('.source-reading-back');
    await expect(back).toBeVisible();
    await expect(page.locator('#study-word')).toBeInViewport();
    expect(context.pages().length).toBe(tabs);
    await back.click();
    await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(132);
    await options.bringToFront();
    await checkNote(options,row,'参考紧集上的一致收敛');
    await row.screenshot({path:info.outputPath('web-vocabulary.png')});
    await menuAction(row,'设为本文术语');
    const dialog=options.locator('#vocabulary-term-dialog');
    const target=dialog.locator('input[name="target"]');
    const submit=dialog.locator('button[type="submit"]');
    await expect(submit).toBeEnabled();
    await target.fill('一致收敛');
    await dialog.getByRole('button',{name:'关闭'}).click();
    await menuAction(row,'设为本文术语');
    await expect(target).toHaveValue('一致收敛');
    await expect(submit).toBeEnabled();
    const peer=await open('options.html#storage');
    const saved=await peer.evaluate(async entry=>await (globalThis as any).chrome.runtime.sendMessage({
      type:'UPSERT_DOCUMENT_TERM',payload:{pageUrl:entry.sourceUrl,documentId:entry.documentId,term:{source:entry.word,target:'收敛性'}}
    }),entry);
    await peer.close();
    expect(saved.ok).toBe(true);
    await submit.click();
    await expect(submit).toHaveText('重新核对');
    await expect(target).toHaveValue('一致收敛');
    await submit.click();
    await expect(submit).toHaveText('确认替换');
    await expect(dialog).toContainText('收敛性');
    await dialog.screenshot({path:info.outputPath('confirm-word-term.png')});
    await submit.click();
    await expect(dialog).toHaveCount(0);
    await menuAction(row,'设为本文术语');
    await expect(target).toHaveValue('一致收敛');
    await expect(dialog).toContainText('本文已有相同译法');
    await expect(submit).toBeDisabled();
    await dialog.getByRole('button',{name:'关闭'}).click();
    await menuAction(row,'移除');
    await expect(row).toHaveCount(0);
    await options.getByRole('button',{name:'撤销',exact:true}).click();
    await expect(row).toHaveCount(1);
    await row.getByRole('button',{name:'写笔记'}).click();
    await expect(options.locator('.saved-web-excerpt-editor textarea[name="note"]')).toHaveValue('参考紧集上的一致收敛');
    expect(requests()).toBe(count);
    // Only the explicit follow-up may use this term. The note and source stay local.
    await replaceStoredApiKeys({default:'e2e-key','vision-e2e':'e2e-vision-key'});
    const follow = async (pageUrl:string, targetLanguage:string) => {
      const before = textRequests.length;
      const response = await options.evaluate(async ({pageUrl,targetLanguage}) =>
        (globalThis as any).chrome.runtime.sendMessage({type:'TRANSLATE_SELECTION',payload:{
          requestId:crypto.randomUUID(),text:'This proof assumes uniform convergence over the whole interval.',
          pageUrl,targetLanguage,sourceLanguage:'auto',style:'academic',contentMode:'plain',bypassCache:true,
        }}),{pageUrl,targetLanguage});
      expect(response.ok).toBe(true);
      expect(textRequests.length).toBe(before+1);
      const prompt = JSON.stringify(textRequests.at(-1));
      expect(prompt).not.toContain('参考紧集上的一致收敛');
      expect(prompt).not.toContain(entry.sourceId);
      expect(prompt).not.toContain(entry.sourceUrl);
      expect(prompt).not.toContain('provenance');
      return prompt;
    };
    expect(await follow(entry.sourceUrl,'zh-CN')).toContain('一致收敛');
    expect(await follow(entry.sourceUrl,'es')).not.toContain('一致收敛');
    expect(await follow('https://www.overleaf.com/project/other-article','zh-CN')).not.toContain('一致收敛');
  }finally{await options.close();await replaceStoredApiKeys({default:'e2e-key','vision-e2e':'e2e-vision-key'})}
});

async function loadPdf(reader:Page, name:string){
  await reader.locator('#file-input').setInputFiles({name,mimeType:'application/pdf',
    buffer:createTwoPageTextPdf('Uniform velocity holds for this case.','Second page of a paper about motion. '+name)});
  await expect(reader.locator('#document-name')).toHaveText(name);
  await expect(reader.locator('.pdf-page[data-rendered="ready"]').first()).toBeVisible();
}
test('PDF word returns to the same reader and page, and the note and term use that document',async({},info)=>{
  const count=requests();
  await replaceStoredApiKeys({'vision-e2e':'e2e-vision-key'});
  const reader=await open('pdf.html');
  try{
    await loadPdf(reader,'kinematics.pdf');
    const selectVelocity=async()=>{
      await reader.locator('#document-stage').focus();
      await reader.locator('.textLayer').first().evaluate(root=>{
        const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
        let node;
        while(node=walker.nextNode()){
          const at=node.textContent!.indexOf('velocity');
          if(at<0)continue;
          const range=document.createRange();
          range.setStart(node,at);range.setEnd(node,at+8);
          getSelection()!.removeAllRanges();getSelection()!.addRange(range);return;
        }
        throw Error('Missing word');
      });
    };
    await selectVelocity();
    await collect(reader);
    const [entry]=await words();
    expect(entry).toMatchObject({word:'velocity',origin:{kind:'pdf',anchor:{pageNumber:1}},targetLanguage:'zh-CN'});
    expect(entry.documentId).toBeTruthy();
    await reader.locator('#page-number').fill('2');
    await reader.locator('#page-number').press('Enter');
    await expect(reader.locator('#page-number')).toHaveValue('2');
    const {options,row}=await book('velocity');
    try{
      const tabs=context.pages().length;
      await row.locator('a.vocabulary-book-source').click();
      await expect(reader.locator('#page-number')).toHaveValue('1');
      await expect(reader.locator('.pdf-page[data-page-number="1"] .region-source-highlight')).toBeInViewport();
      expect(context.pages().length).toBe(tabs);
      await reader.locator('#pdf-link-return').click();
      await expect(reader.locator('#page-number')).toHaveValue('2');
      await options.bringToFront();
      await checkNote(options,row,'注意速度的方向');
      await options.setViewportSize({width:360,height:730});
      await row.screenshot({path:info.outputPath('mobile-vocabulary.png')});
      await menuAction(row,'设为本文术语');
      const dialog=options.locator('#vocabulary-term-dialog');
      await dialog.locator('input[name="target"]').fill('速度矢量');
      await dialog.locator('button[type="submit"]').click();
      await expect(dialog).toHaveCount(0);
      expect(requests()).toBe(count);
      // Re-select the word in the PDF itself. Its original page, notes and
      // language must resolve to the term without a provider call.
      await reader.bringToFront();
      await reader.locator('#page-number').fill('1');
      await reader.locator('#page-number').press('Enter');
      await expect(reader.locator('.textLayer').first()).toBeInViewport();
      await selectVelocity();
      const overlay=reader.locator('#tex-selection-translator-root');
      await expect(overlay).toHaveAttribute('data-pi-view','trigger');
      await reader.keyboard.press('t');
      await expect(overlay.locator('.lexical-label')).toHaveText('本文术语');
      await expect(overlay.locator('.lexical-meaning')).toHaveText('速度矢量');
      await expect(overlay.locator('.lexical-vocab')).toHaveAttribute('aria-pressed','true');
      await overlay.locator('.lexical-vocab').click();
      await expect(overlay.locator('.pi-vocabulary-choices > span')).toHaveText(`此处已收藏 · ${entry.meaning}`);
      await expect(overlay.locator('.lexical-meaning')).toHaveText('速度矢量');
      await reader.keyboard.press('Escape');
      await reader.keyboard.press('Escape');
      expect(await words()).toEqual([entry]);
      expect(requests()).toBe(count);
      // Start in the reader so it resolves this file's confirmed term itself.
      await replaceStoredApiKeys({default:'e2e-key','vision-e2e':'e2e-vision-key'});
      await reader.bringToFront();
      const start = textRequests.length;
      await reader.locator('#translate-document').click();
      await openPdfTranslationOptions(reader);
      await reader.locator('#pdf-document-translation-multimodal-toggle').uncheck();
      await reader.locator('#pdf-document-translation-primary').click();
      await expect(reader.locator('#pdf-document-translation')).toHaveAttribute('data-phase','complete');
      const prompt = JSON.stringify(textRequests.slice(start));
      expect(prompt).toContain('Uniform velocity');
      expect(prompt).toContain('速度矢量');
      expect(prompt).not.toContain('注意速度的方向');
      expect(prompt).not.toContain(entry.sourceId);
      expect(prompt).not.toContain('provenance');
    }finally{await options.close()}
  }finally{await reader.close();await replaceStoredApiKeys({default:'e2e-key','vision-e2e':'e2e-vision-key'})}
});

test('a nested PDF word rejects a same-name mismatch, locates renamed bytes and reuses a retained copy after closing',async()=>{
  const count=requests();
  const buffer=createTwoPageTextPdf('A study on linear systems.', 'The eigenvalue is positive.');
  const fingerprint=createHash('sha256').update(buffer).digest('hex');
  const readingId=createHash('sha256').update('pdf-content:'+fingerprint).digest('hex').slice(0,32);
  const sourceId='562419c2-a89d-46c6-b47a-c7e3b81df333';
  const pdfSource={
    word:'eigenvalue',key:'eigenvalue',meaning:'特征值',sourceTitle:'matrix.pdf',
    sourceId,createdAt:1,updatedAt:1,lookupCount:1,
    origin:{kind:'pdf',readingId,anchor:{kind:'text-quote',pageNumber:2,sourceText:'eigenvalue',prefix:'The ',suffix:' is positive.'}},
  };
  const entry={word:'eigenvalue',key:'eigenvalue',meaning:'本机释义',createdAt:1,updatedAt:2,lookupCount:2,
    additionalSources:[pdfSource]};
  await worker().evaluate(async entry=>(globalThis as any).chrome.storage.local.set({piVocabularyBookV1:[entry]}),entry);
  const {options,row}=await book(entry.word);
  let source:Page|undefined;
  const openSource=async()=>{
    const popup=options.waitForEvent('popup');
    await row.locator('a.vocabulary-book-source').click();
    return popup;
  };
  const checkLocation=async(tab:Page)=>{
    await expect(tab.locator('[data-library-source="word-'+sourceId+'"]').first()).toBeInViewport();
    await expect(tab.locator('#page-number')).toHaveValue('2');
    await expect(tab.locator('#notice')).toContainText('已定位原文');
  };
  try{
    const current=row.locator('.vocabulary-source-choice');
    await expect(current).toHaveValue(sourceId);
    await current.selectOption('first');
    await expect(row.locator('a.vocabulary-book-source')).toHaveCount(0);
    await expect(row.locator('.vocabulary-book-meaning')).toHaveText('本机释义');
    await current.selectOption(sourceId);
    const notes=await stored('piPdfReadingAnnotationsV1');
    source=await openSource();
    await expect(source.locator('.pdf-excerpt-source-preview')).toContainText(entry.word);
    const input=source.locator('#file-input');
    await input.setInputFiles({name:pdfSource.sourceTitle,mimeType:'application/pdf',
      buffer:createTwoPageTextPdf('Different document with identical quote.', 'The eigenvalue is positive.')});
    await expect(source.locator('#notice')).toContainText('文件身份不符');
    await expect(source.locator('[data-library-source]')).toHaveCount(0);
    expect(await words()).toEqual([entry]);
    await input.setInputFiles({name:'renamed.pdf',mimeType:'application/pdf',buffer});
    await checkLocation(source);
    await source.locator('#pdf-reader-menu > summary').click();
    await source.locator('#pdf-original-copy').click();
    await expect(source.locator('#pdf-original-copy')).toHaveText('移除本机原文件副本');
    await source.close();
    source=await openSource();
    await checkLocation(source);
    await expect(source.locator('.pdf-excerpt-source-preview')).toHaveCount(0);
    expect(await words()).toEqual([entry]);
    expect(await stored('piPdfReadingAnnotationsV1')).toEqual(notes);
    expect(requests()).toBe(count);
  }finally{await source?.close();await options.close()}
});

test('PDF translation language stays local, resets on a new file and never starts translation',async()=>{
  const count=requests(),initial=await stored('extensionSettings');
  const reader=await open('pdf.html');
  try{
    await loadPdf(reader,'language-a.pdf');
    await reader.locator('#translate-document').click();
    await openPdfTranslationOptions(reader);
    const language=reader.locator('#pdf-document-target-language');
    await expect(language).toHaveValue('zh-CN');
    await language.selectOption('es');
    await expect(language).toBeEnabled();
    await expect(language).toHaveValue('es');
    const popup=await open('popup.html');
    try{await expect(popup.locator('#target-language')).toHaveValue('zh-CN')}finally{await popup.close()}
    expect(await stored('extensionSettings')).toEqual(initial);
    await loadPdf(reader,'language-b.pdf');
    await reader.locator('#translate-document').click();
    await openPdfTranslationOptions(reader);
    await expect(language).toHaveValue('zh-CN');
    expect(await stored('extensionSettings')).toEqual(initial);
    expect(requests()).toBe(count);
  }finally{await reader.close()}
});

test('language changes preserve custom page drafts and a finite request budget',async()=>{
  const reader=await open('pdf.html');
  const count=requests();
  try{
    await loadPdf(reader,'range.pdf');
    await reader.locator('#translate-document').click();
    await openPdfTranslationOptions(reader);
    const lang=reader.locator('#pdf-document-target-language');
    const range=reader.locator('#pdf-document-translation-range');
    const custom=reader.locator('#pdf-document-translation-custom-pages');
    const multi=reader.locator('#pdf-document-translation-multimodal-toggle');
    const limit=reader.locator('#pdf-document-request-limit');
    await multi.uncheck();
    await reader.locator('#pdf-document-budget-details > summary').click();
    await limit.fill('7');
    await range.selectOption('custom');
    await custom.fill('2');
    await custom.press('Enter');
    await custom.fill('1,');
    await lang.selectOption('es');
    await expect(lang).toBeEnabled();
    await expect(lang).toHaveValue('es');
    await expect(limit).toHaveValue('7');
    await expect(range).toHaveValue('custom');
    await expect(custom).toHaveValue('1,');
    await expect(multi).not.toBeChecked();
    await lang.selectOption('zh-CN');
    await expect(lang).toBeEnabled();
    await expect(limit).toHaveValue('7');
    await expect(custom).toHaveValue('1,');
    await expect(multi).not.toBeChecked();
    expect(requests()).toBe(count);
  }finally{await reader.close()}
});

test('switching away and back keeps saved PDF corrections, session data and the in-progress editor',async()=>{
  const reader=await open('pdf.html');
  try{
    await loadPdf(reader,'revision.pdf');
    await reader.locator('#translate-document').click();
    await openPdfTranslationOptions(reader);
    const lang=reader.locator('#pdf-document-target-language');
    const block=reader.locator('[data-translation-block]').first();
    await reader.locator('#pdf-document-translation-multimodal-toggle').uncheck();
    await reader.locator('#pdf-document-translation-primary').click();
    await expect(reader.locator('#pdf-document-translation')).toHaveAttribute('data-phase','complete');
    const count=requests();
    await openPdfTranslationOptions(reader);
    await reader.locator('#pdf-document-translation-retention-toggle').check();
    await expect(lang).toBeEnabled();
    await block.hover();
    await block.locator('.pdf-paragraph-edit-action').click();
    const input=reader.locator('#pdf-paragraph-editor textarea').first();
    const corrected='保留人工修正。'+await input.inputValue();
    await input.fill(corrected);
    await lang.evaluate((e:HTMLSelectElement)=>{e.value='es';e.dispatchEvent(new Event('change'))});
    await expect(input).toHaveValue(corrected);
    await expect(lang).toHaveValue('zh-CN');
    await reader.locator('#pdf-paragraph-editor-save').click();
    await expect(reader.locator('#pdf-paragraph-editor')).toBeHidden();
    await expect(block).toContainText('保留人工修正');
    await openPdfTranslationOptions(reader);
    await expect(lang).toBeEnabled();
    const retained=await stored('pdfDocumentTranslationRetainedV1');
    expect(JSON.stringify(retained)).toContain('保留人工修正');
    const records=()=>worker().evaluate(async()=>(await (globalThis as any).chrome.storage.session.get('pdfDocumentTranslationSessionsV1')).pdfDocumentTranslationSessionsV1);
    const session=await records();
    await lang.selectOption('es');
    await expect(lang).toBeEnabled();
    await expect(lang).toHaveValue('es');
    await expect(reader.locator('#pdf-document-translation-pages')).not.toContainText('保留人工修正');
    await lang.selectOption('zh-CN');
    await expect(reader.locator('#pdf-document-translation')).toHaveAttribute('data-phase','complete');
    await expect(block).toContainText('保留人工修正');
    await expect(lang).toBeEnabled();
    expect(await stored('pdfDocumentTranslationRetainedV1')).toEqual(retained);
    expect(await records()).toEqual(session);
    expect(requests()).toBe(count);
  }finally{await reader.close()}
});

test('browser sidebar saves the original web quote after handoff without another lookup',async()=>{
  await replaceStoredApiKeys({'vision-e2e':'e2e-vision-key'});
  await setStoredSidebarMode('floating');
  const panel=await context.newPage();
  try{
    await page.goto(OVERLEAF_FIXTURE_URL);
    await page.bringToFront();
    await page.locator('#lookup-source').evaluate(p=>p.innerHTML='We prove <span id="transfer">continuity</span> here.');
    await selectElementText('#transfer');
    const overlay=page.locator('#tex-selection-translator-root');
    await overlay.locator('.trigger').click();
    await expect(overlay.locator('.lexical-meaning')).toContainText('连续');
    const count=requests();
    await overlay.locator('details.more > summary').click();
    await overlay.getByRole('button',{name:'在浏览器侧栏中显示',exact:true}).click();
    await panel.goto(`chrome-extension://${extensionId}/sidepanel.html`);
    await page.bringToFront();
    const save=panel.locator('#save-vocabulary-word');
    await expect(save).toHaveAttribute('aria-pressed','false');
    await save.click();
    await expect(save).toHaveAttribute('aria-pressed','true');
    const [entry]=await words();
    expect(entry).toMatchObject({word:'continuity',contextSentence:'We prove continuity here.',origin:{kind:'web'},targetLanguage:'zh-CN'});
    expect(entry.documentId).toBeTruthy();
    expect(requests()).toBe(count);
  }finally{
    await panel.close();
    await replaceStoredApiKeys({default:'e2e-key','vision-e2e':'e2e-vision-key'});
    await setStoredSidebarMode('floating');
  }
});

test('concurrent explicit lookups in two extension windows do not cancel each other',async()=>{
  const [first,second]=await Promise.all([open('popup.html'),open('popup.html')]);
  try{
    mockControl.holdNextInteractiveRequest=true;
    mockControl.heldInteractiveRequestGate=new Promise(resolve=>{mockControl.releaseHeldInteractiveRequest=resolve});
    const send=async(tab:Page,text:string)=>{
      const input=tab.locator('#quick-lookup-input');
      await input.fill(text);
      await input.press('Enter');
    };
    await send(first,'Bilingual reading should preserve the original article.');
    await expect.poll(()=>mockControl.holdNextInteractiveRequest).toBe(false);
    await send(second,'A consistent academic translation improves the readability of research papers.');
    const result=(tab:Page)=>tab.locator('#quick-lookup-result');
    await expect(result(second).locator('.pi-quick-lookup-body')).toBeVisible();
    mockControl.releaseHeldInteractiveRequest?.();
    await expect(result(first).locator('.pi-quick-lookup-body')).toBeVisible();
    await expect(result(first).locator('.pi-quick-lookup-error')).toHaveCount(0);
  }finally{mockControl.releaseHeldInteractiveRequest?.();await first.close();await second.close()}
});

test('failed PDF language read keeps the current translation and a retry stays local',async()=>{
  const reader=await open('pdf.html');
  try{
    await loadPdf(reader,'retry.pdf');
    await reader.locator('#translate-document').click();
    await openPdfTranslationOptions(reader);
    const lang=reader.locator('#pdf-document-target-language');
    await reader.locator('#pdf-document-translation-multimodal-toggle').uncheck();
    await reader.locator('#pdf-document-translation-primary').click();
    const panel=reader.locator('#pdf-document-translation');
    await expect(panel).toHaveAttribute('data-phase','complete');
    await openPdfTranslationOptions(reader);
    await expect(lang).toBeEnabled();
    const count=requests(),before=await reader.locator('[data-translation-block]').first().innerText();
    await reader.evaluate(()=>{
      const local=(globalThis as any).chrome.storage.local;
      const get=local.get.bind(local);
      local.get=(key:string,...args:unknown[])=>{
        if(key==='pdfDocumentTranslationRetainedV1'){
          local.get=get;
          (window as any).rejected=true;
          return Promise.reject(Error('injected one-shot read failure'));
        }
        return get(key,...args);
      };
    });
    await lang.selectOption('es');
    await expect.poll(()=>reader.evaluate(()=>(window as any).rejected)).toBe(true);
    await expect(lang).toBeEnabled();
    await expect(lang).toHaveValue('zh-CN');
    await expect(panel).toHaveAttribute('data-phase','complete');
    expect(await reader.locator('[data-translation-block]').first().innerText()).toBe(before);
    await lang.selectOption('es');
    await expect(lang).toBeEnabled();
    await expect(lang).toHaveValue('es');
    expect(requests()).toBe(count);
  }finally{await reader.close()}
});

test('backup preview rechecks local words, preserves a note draft and merges only new words',async({},info)=>{
  const count=requests();
  const entry={word:'entropy',key:'entropy',meaning:'熵',createdAt:1,updatedAt:1,lookupCount:1,
    sourceTitle:'Thermodynamics',sourceUrl:'https://example.org/physics',targetLanguage:'zh-CN',
    sourceId:'20bca69f-32fa-4a11-9bcc-3f7c87641b57',origin:{kind:'web',prefix:'Increasing ',suffix:' is expected.'}};
  const old={word:'sample',key:'sample',meaning:'样本',createdAt:2,updatedAt:2,lookupCount:1,sourceUrl:'https://example.org/old?token=private'};
  const seed=(values:unknown[])=>worker().evaluate(async values=>{
    await (globalThis as any).chrome.storage.local.set({piVocabularyBookV1:values});
  },values);
  await seed([entry,old]);
  const {options,row}=await book('entropy');
  try{
    await row.getByRole('button',{name:'写笔记'}).click();
    const input=options.locator('.saved-web-excerpt-editor textarea[name="note"]');
    await input.fill('原文笔记，未提交');
    await options.locator('#library-storage-tools > summary').click();
    const download=options.waitForEvent('download');
    await options.locator('#export-library-backup').click();
    const path=info.outputPath('word-backup.json');
    await (await download).saveAs(path);
    const backup=await readFile(path,'utf8');
    expect(backup).not.toContain('原文笔记，未提交');
    expect(backup).not.toContain('token=private');
    expect(backup).not.toContain('e2e-key');
    expect(JSON.parse(backup)).toMatchObject({version:11,vocabulary:expect.arrayContaining([entry])});
    expect(await words()).toEqual([entry,old]);
    const local={...entry,meaning:'本机手动释义'};
    await seed([local]);
    await options.locator('#library-backup-input').setInputFiles(path);
    const summary=options.locator('#library-import-summary');
    await expect(summary).toContainText('生词本新增 1 条，保留本机同名词 1 条');
    const later={word:'particle',key:'particle',meaning:'粒子',createdAt:3,updatedAt:3,lookupCount:1};
    await seed([local,later]);
    const confirm=options.locator('#library-import-confirm');
    await confirm.click();
    await expect(confirm).toHaveText('重新预览');
    expect(await words()).toEqual([local,later]);
    await confirm.click();
    await expect(confirm).toHaveText('确认导入');
    await confirm.click();
    await expect(options.locator('#library-import-dialog')).toBeHidden();
    await expect(options.locator('#vocabulary-book-count')).toHaveText('3');
    expect(await words()).toEqual(expect.arrayContaining([local,later,expect.objectContaining({word:'sample',meaning:'样本'})]));
    await expect(input).toHaveValue('原文笔记，未提交');
    expect(requests()).toBe(count);
  }finally{await options.close()}
});

test('returning from a vocabulary note restores the visible excerpt results, filter and search text',async()=>{
  const count=requests();
  const entry={word:'isotope',key:'isotope',meaning:'同位素',createdAt:1,updatedAt:1,lookupCount:1,
    sourceTitle:'Isotope effects',sourceUrl:'https://example.org/isotope',targetLanguage:'zh-CN',
    sourceId:'f7ab764b-a092-4cfd-84c5-3c1822d38618',origin:{kind:'web',prefix:'An ',suffix:' is stable.'}};
  await worker().evaluate(async entry=>{await (globalThis as any).chrome.storage.local.set({piVocabularyBookV1:[entry]})},entry);
  const {options,row}=await book('isotope');
  try{
    const write=row.getByRole('button',{name:'写笔记'});
    const notes=options.locator('#web-excerpts-library');
    const editor=notes.locator('.saved-web-excerpt-editor');
    const search=notes.locator('#web-excerpts-search');
    const kind=notes.locator('#research-excerpts-kind');
    await write.click();
    await editor.locator('textarea').fill('原始笔记');
    await editor.getByRole('button',{name:'保存'}).click();
    await expect(write).toBeFocused();
    await notes.locator(':scope > summary').click();
    await search.fill('only-show-unmatched-excerpts');
    await kind.selectOption('pdf');
    await expect(notes.locator('.saved-web-excerpt')).toHaveCount(0);
    for (const action of ['取消','保存']) {
      await write.click();
      await expect(editor.locator('textarea')).toHaveValue('原始笔记');
      await editor.locator('textarea').fill('同位素效应');
      await editor.getByRole('button',{name:action}).click();
      await expect(write).toBeFocused();
      await expect(search).toHaveValue('only-show-unmatched-excerpts');
      await expect(kind).toHaveValue('pdf');
      await expect(notes.locator('.saved-web-excerpt')).toHaveCount(0);
      await expect(notes.locator('.web-excerpts-empty')).toBeVisible();
    }
    await search.clear();
    await kind.selectOption('web');
    const previous=notes.locator('.saved-web-excerpt').filter({hasText:'Isotope effects'});
    await expect(previous).toHaveCount(1);
    await expect(previous).toContainText('同位素效应');
    expect(requests()).toBe(count);
  }finally{await options.close()}
});

test('long source names leave room for the page and actions in narrow English and Chinese layouts',async({},info)=>{
  const stamp=Date.now();
  const word='superconductivity'.repeat(6);
  const entry={word,key:word,meaning:'d'.repeat(240),pronunciation:'/ˌsuːpəˌkɒndʌkˈtɪvɪti/',partOfSpeech:'n.',
    createdAt:stamp,updatedAt:stamp,lookupCount:1,sourceId:'78ae8323-f5e4-4336-8b43-aa9df2b46123',
    sourceTitle:'Long-document-name'.repeat(8)+'.pdf',documentId:'doc-test',targetLanguage:'zh-CN',
    origin:{kind:'pdf',readingId:'b'.repeat(32),anchor:{kind:'text-quote',pageNumber:12,sourceText:word,prefix:'',suffix:''}}};
  const count=requests();
  try{
    for(const [locale,width,theme] of [['en',300,'light'],['zh-CN',360,'dark']] as const){
      await worker().evaluate(async data=>await (globalThis as any).chrome.storage.local.set(data),
        {uiLanguagePreference:locale,piVocabularyBookV1:[entry]});
      const options=await open('options.html#storage');
      try{
        await options.setViewportSize({width,height:720});
        await options.emulateMedia({colorScheme:theme,reducedMotion:'reduce'});
        await options.locator('#vocabulary-book-library > summary').click();
        const row=options.locator('.vocabulary-book-item');
        await expect(row).toHaveCount(1);
        await expect(row.locator('a small')).toHaveText(locale==='en'?'Page 12 · View source':'第 12 页 · 返回原文');
        const head=await row.locator('.vocabulary-book-head').boundingBox();
        const actions=await row.locator('.vocabulary-book-actions').boundingBox();
        expect(head!.x+head!.width).toBeLessThanOrEqual(actions!.x);
        expect(await options.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        await menuAction(row,locale==='en'?'Set document term':'设为本文术语');
        const dialog=options.locator('#vocabulary-term-dialog');
        await expect(dialog).toBeVisible();
        expect(await dialog.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
        await options.screenshot({path:info.outputPath('long-source-'+locale+'.png')});
        await options.keyboard.press('Escape');
      }finally{await options.close()}
    }
    expect(requests()).toBe(count);
  }finally{await worker().evaluate(async()=>await (globalThis as any).chrome.storage.local.set({uiLanguagePreference:'zh-CN'}))}
});

for(const view of ['popup','book'] as const){
  test('read aloud in '+view+' waits for a matching local voice and never uses the system default',async()=>{
    const count=requests();
    const tab=await context.newPage();
    try{
      await tab.addInitScript(()=>{
        const w=globalThis as any;
        w.sayCalls=[];
        w.availableVoices=[{name:'network',lang:'en-US',localService:false}];
        Object.defineProperty(w,'speechSynthesis',{value:{
          cancel(){}, getVoices:()=>w.availableVoices,
          speak:(value:any)=>w.sayCalls.push({text:value.text,voice:value.voice?.name??'system',lang:value.lang}),
        }});
        Object.defineProperty(w,'SpeechSynthesisUtterance',{value:class{
          text:string;
          constructor(text:string){this.text=text}
        }});
      });
      if(view==='book'){
        await worker().evaluate(async()=>await (globalThis as any).chrome.storage.local.set({
          piVocabularyBookV1:[{key:'kernel',word:'kernel',meaning:'核',lookupCount:1,createdAt:1,updatedAt:1,targetLanguage:'zh-CN'}],
        }));
      }
      await tab.goto(`chrome-extension://${extensionId}/${view==='book'?'options.html#storage':'popup.html'}`);
      if(view==='book')await tab.locator('#vocabulary-book-library > summary').click();
      else await tab.locator('#quick-lookup-input').fill('kernel');
      const host=tab.locator(view==='book'?'#vocabulary-book-library':'#quick-lookup-result');
      const speak=host.getByRole('button',{name:'朗读',exact:true});
      const feedback=host.getByText('未找到可用的本机语音',{exact:true});
      await speak.click();
      expect(await tab.evaluate(()=>(globalThis as any).sayCalls)).toEqual([]);
      await expect(feedback).toBeVisible();
      await tab.evaluate(()=>(globalThis as any).availableVoices.push({name:'wrong',lang:'zh-CN',localService:true}));
      await speak.click();
      expect(await tab.evaluate(()=>(globalThis as any).sayCalls)).toEqual([]);
      await tab.evaluate(()=>(globalThis as any).availableVoices.push({name:'English',lang:'en-GB',localService:true}));
      await speak.click();
      await expect(feedback).toBeHidden();
      expect(await tab.evaluate(()=>(globalThis as any).sayCalls)).toEqual([{text:'kernel',voice:'English',lang:'en-GB'}]);
      expect(requests()).toBe(count);
    }finally{await tab.close()}
  });
}

test('saved quick words open their own row and never send a delete from the star',async()=>{
  const count=requests();
  const popup=await open('popup.html');
  let options:Page|undefined;
  try{
    await popup.locator('#quick-lookup-input').fill('convergence');
    const star=popup.locator('.pi-quick-lookup-vocab');
    await expect(star).toHaveAttribute('aria-pressed','false');
    await star.click();
    await expect(star).toHaveAttribute('aria-pressed','true');
    const saved=await words();
    expect(saved).toHaveLength(1);
    const opened=context.waitForEvent('page');
    await star.click();
    options=await opened;
    await expect(options.locator('#vocabulary-book-search')).toHaveValue('convergence');
    expect(options.url()).not.toContain('convergence');
    await expect(options.locator('[data-vocabulary-key="convergence"]')).toBeInViewport();
    const legacy=await options.evaluate(async entry=>{
      const api=(globalThis as any).chrome.runtime;
      const state=await api.sendMessage({type:'GET_VOCABULARY_STATUS',payload:{word:entry.word}});
      return api.sendMessage({type:'SET_VOCABULARY_SAVED',payload:{entry,saved:false,version:state.data.version}});
    },{word:saved[0].word,meaning:saved[0].meaning});
    expect(legacy).toMatchObject({ok:false,error:{message:'请在生词本中移除词条。'}});
    expect(await words()).toEqual(saved);
    expect(requests()).toBe(count);
  }finally{await options?.close();await popup.close()}
});

test('a grouped backup adds only missing sources, deleting one or all is reversible and respects concurrent edits',async({},info)=>{
  const count=requests();
  const entry={word:'entropy',key:'entropy',meaning:'熵',createdAt:1,updatedAt:3,lookupCount:2,
    sourceTitle:'Thermodynamics',sourceUrl:'https://example.org/physics',targetLanguage:'zh-CN',
    sourceId:'20bca69f-32fa-4a11-9bcc-3f7c87641b57',origin:{kind:'web',prefix:'Increasing ',suffix:' is expected.'}};
  const other={...entry,sourceId:'098d0c2c-646e-4293-a7d8-9313f8fd2774',sourceUrl:'https://example.org/information',
    sourceTitle:'Information theory',contextSentence:'The entropy measures uncertainty.',
    origin:{kind:'web',prefix:'The ',suffix:' measures uncertainty.'},meaning:'信息熵',lookupCount:1};
  const group={...entry,additionalSources:[other]};
  const seed=(value:unknown)=>worker().evaluate(async value=>{
    await (globalThis as any).chrome.storage.local.set({piVocabularyBookV1:[value]});
  },value);
  await seed(group);
  const {options,row}=await book('entropy');
  try{
    const select=row.locator('.vocabulary-source-choice');
    await expect(select).toHaveValue(entry.sourceId);
    await row.getByRole('button',{name:'写笔记'}).click();
    const input=options.locator('.saved-web-excerpt-editor textarea[name="note"]');
    await input.fill('另一条笔记的草稿');
    await options.locator('#library-storage-tools > summary').click();
    const download=options.waitForEvent('download');
    await options.locator('#export-library-backup').click();
    const path=info.outputPath('multi-source-backup.json');
    await (await download).saveAs(path);
    const backup=await readFile(path,'utf8');
    expect(backup).not.toContain('另一条笔记的草稿');
    expect(backup).not.toContain('e2e-key');
    expect(JSON.parse(backup)).toMatchObject({version:12,vocabulary:[group]});
    const local={...entry,meaning:'本机修正的释义',lookupCount:1};
    await seed(local);
    await expect(select).toHaveCount(0);
    await options.locator('#library-backup-input').setInputFiles(path);
    const summary=options.locator('#library-import-summary');
    await expect(summary).toContainText('生词本新增 0 条，保留本机同名词 1 条，补充 1 个出处');
    await options.locator('#library-import-confirm').click();
    await expect(options.locator('#library-import-dialog')).toBeHidden();
    const merged={...group,meaning:local.meaning};
    expect(await words()).toEqual([merged]);
    await expect(input).toHaveValue('另一条笔记的草稿');
    await select.selectOption(other.sourceId);
    await expect(row.locator('.vocabulary-book-meaning')).toHaveText('信息熵');
    const undo=options.getByRole('button',{name:'撤销',exact:true});
    await menuAction(row,'移除此处');
    await expect(select).toHaveCount(0);
    await expect(row.locator('.vocabulary-book-meaning')).toHaveText(local.meaning);
    await undo.click();
    await expect(select).toHaveValue(other.sourceId);
    expect(await words()).toEqual([merged]);
    const modal=options.locator('#vocabulary-remove-dialog');
    const confirm=modal.getByRole('button',{name:'移除整个词条',exact:true});
    await menuAction(row,'移除整个词条');
    await expect(modal).toContainText('2 个出处');
    await expect(modal.getByRole('button',{name:'取消'})).toBeFocused();
    await modal.screenshot({path:info.outputPath('remove-group.png')});
    await modal.getByRole('button',{name:'取消'}).click();
    await expect(modal).toHaveCount(0);
    expect(await words()).toEqual([merged]);
    await menuAction(row,'移除整个词条');
    await confirm.click();
    await expect(row).toHaveCount(0);
    await expect(input).toHaveValue('另一条笔记的草稿');
    await undo.click();
    await expect(select).toHaveValue(other.sourceId);
    expect(await words()).toEqual([merged]);
    await menuAction(row,'移除整个词条');
    await expect(modal).toBeVisible();
    const changed={...merged,meaning:'其他窗口手动更正'};
    await seed(changed);
    await confirm.click();
    await expect(modal).toHaveCount(0);
    await expect(options.locator('#vocabulary-book-status')).toContainText('其他窗口更新');
    expect(await words()).toEqual([changed]);
    await expect(input).toHaveValue('另一条笔记的草稿');
    expect(requests()).toBe(count);
  }finally{await options.close()}
});

test('a legacy stem stays stored but is never proposed as the noun, even after reopening a correction draft',async()=>{
  const count=requests();
  const fresh=await open('options.html#storage');
  try{
    const url='https://example.org/compiler';
    const documentId=await fresh.evaluate(async pageUrl=>{
      const response=await (globalThis as any).chrome.runtime.sendMessage({type:'GET_DOCUMENT_MEMORY',payload:{pageUrl}});
      return response.data.memory.documentId;
    },url);
    const old={key:'compiler',word:'compiler',meaning:'编译；汇编',partOfSpeech:'v.',pronunciation:'/kəmˈpaɪl/',
      targetLanguage:'zh-CN',createdAt:1,updatedAt:1,lookupCount:1,sourceTitle:'Language tools',sourceUrl:url,documentId};
    await worker().evaluate(async old=>(globalThis as any).chrome.storage.local.set({piVocabularyBookV1:[old]}),old);
    await fresh.locator('#vocabulary-book-library > summary').click();
    const row=fresh.locator('[data-vocabulary-key=compiler]');
    await expect(row.locator('.vocabulary-book-meaning')).toHaveText(old.meaning);
    await expect(row).toContainText('词形参考 · compile');
    await expect(row).not.toContainText(old.pronunciation);
    await menuAction(row,'设为本文术语');
    const dialog=fresh.locator('#vocabulary-term-dialog');
    const target=dialog.locator('input[name="target"]');
    await expect(target).toHaveValue('编译器');
    await target.fill('未保存的人工修改');
    await dialog.getByRole('button',{name:'关闭'}).click();
    await menuAction(row,'设为本文术语');
    await expect(target).toHaveValue('未保存的人工修改');
    await dialog.getByRole('button',{name:'关闭'}).click();
    expect(await words()).toEqual([old]);
    expect(requests()).toBe(count);
  }finally{await fresh.close()}
});
