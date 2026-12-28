import {context,createTwoPageTextPdf,expect,extensionId,installEdgeExtensionHooks,test,textRequests,visionRequests,page,OVERLEAF_FIXTURE_URL,selectSourceText,setStoredSidebarMode,clearBrowserSelection,closeVisibleTranslationSurfaceForCleanup} from './support/edge-extension-fixture';
import {createHash} from 'node:crypto';
import {pdfDocumentTranslationSessionBehaviorKey,pdfDocumentTranslationSessionBlockSignature,pdfDocumentTranslationSessionDocumentKey} from '../../core/pdf/document-translation-session';
import type {Page,Route} from '@playwright/test';
import {openPdfTranslationOptions} from './support/pdf-controls';
installEdgeExtensionHooks();
const sources=['The policy may improve the result.','The policy has limitations.'];
const buffer=createTwoPageTextPdf(sources[0]!,sources[1]!);
const descriptor={documentKey:pdfDocumentTranslationSessionDocumentKey('passage-assist'),targetLanguage:'zh-CN',sourceLanguage:'auto',style:'academic',contentMode:'auto'};
const signatures=sources.map((s,i)=>pdfDocumentTranslationSessionBlockSignature(i+1,s,0));
const record={...descriptor,behaviorKey:pdfDocumentTranslationSessionBehaviorKey('old'),sourceFingerprint:createHash('sha256').update(buffer).digest('hex'),activity:'complete',updatedAt:Date.now(),documentSignatures:signatures,blocks:signatures.map((signature,i)=>({signature,pageNumber:i+1,translatedText:i?'旧译法存在局限。':'旧译法改善结果。'}))};
const worker=()=>context.serviceWorkers()[0]!;
async function seed(){await worker().evaluate(async record=>{await(globalThis as any).chrome.storage.local.set({pdfDocumentTranslationRetainedV1:[record],documentTranslationMemoryV1:{}});await(globalThis as any).chrome.storage.session.remove('pdfDocumentTranslationSessionsV1')},record)}
async function open(page:Page){const id=JSON.stringify(['pdf',descriptor.documentKey,'zh-CN','auto','academic','auto']);await page.goto(`chrome-extension://${extensionId}/pdf.html?restore=${encodeURIComponent(id)}`);await page.locator('#file-input').setInputFiles({name:'passage.pdf',mimeType:'application/pdf',buffer});await expect(page.locator('#pdf-document-translation')).toHaveAttribute('data-phase','complete')}
async function addPolicy(reader:Page){await reader.locator('#pdf-document-translation-copy-menu > summary').click();await reader.locator('#pdf-document-terms').click();if(await reader.locator('#pdf-terms-manage').getAttribute('open')===null)await reader.locator('#pdf-terms-manage > summary').click();await reader.locator('#pdf-term-source').fill('policy');await reader.locator('#pdf-term-target').fill('旧译法');await reader.locator('#pdf-terms-add button').click();await expect(reader.locator('#pdf-terms-status')).toContainText('已保存')}
async function correctPolicy(reader:Page){const first=reader.locator('.pdf-document-translation-block').first();await first.hover();await first.locator('.pdf-paragraph-edit-action').click();await reader.locator('#pdf-paragraph-editor textarea').first().fill('策略改善结果。');await reader.locator('#pdf-paragraph-editor-save').click();await expect(reader.locator('#pdf-paragraph-editor')).not.toBeVisible()}
test('continues a PDF explanation in a scoped chat and ignores a cancelled follow-up', async ({},info)=>{
  const reader=await context.newPage(),requests:any[]=[];
  const handler=async(route:Route)=>{
    const data=JSON.parse(route.request().postDataJSON().messages[1].content);
    requests.push(data);
    if(requests.length===3)await new Promise(resolve=>setTimeout(resolve,1000));
    const point={kind:'source',text:data.question?'这是可能性表述。':'这里表示可能改善。',sources:['s1']};
    await route.fulfill({contentType:'application/json',body:JSON.stringify({choices:[{message:{content:JSON.stringify({points:[point]})}}]})}).catch(()=>undefined);
  };
  const endpoint='https://www.overleaf.com/pi-translator-e2e-api/**';
  await context.route(endpoint,handler);
  try {
    await seed(); await open(reader);
    await reader.locator('#pdf-ask-reading').click();
    await reader.locator('#pdf-chat textarea:visible').fill('待发送的全文问题');
    const first=reader.locator('.pdf-document-translation-block').first();
    await first.hover();
    await first.getByRole('button',{name:'解释本段',exact:true}).click();
    const dialog=reader.getByRole('dialog',{name:'解释本段',exact:true});
    await dialog.getByRole('button',{name:'生成解释'}).click();
    await dialog.getByRole('button',{name:'追问本段'}).click();
    const panel=reader.locator('#pdf-chat'),field=panel.locator('textarea:visible');
    await expect(panel.locator('[data-scope=passage]')).toHaveAttribute('aria-pressed','true');
    await expect(panel).toContainText('这里表示可能改善');
    await field.fill('为什么用 may？');
    await panel.locator('summary:visible').click();
    await expect(panel.locator('.pi-chat-payload:visible')).toContainText('这里表示可能改善');
    expect(requests).toHaveLength(1);
    await field.press('Enter');
    await expect(panel).toContainText('这是可能性表述');
    expect(requests[1].history).toEqual([{question:'解释本段',answer:'这里表示可能改善。'}]);
    expect(requests[1].passages[0].originalText).toBe(sources[0]);
    await reader.screenshot({path:info.outputPath('follow-up.png')});
    await panel.locator('#pdf-chat-more').click();
    await panel.locator('[data-scope=paper]').click();
    await expect(field).toHaveValue('');
    await expect(panel.locator('.pi-chat-answer')).toHaveCount(2);
    await panel.locator('#pdf-chat-history').click();
    await panel.locator('.pdf-chat-history-line').filter({hasText:'0 轮'}).locator('button').first().click();
    await expect(field).toHaveValue('待发送的全文问题');
    await panel.locator('#pdf-chat-history').click();
    await panel.locator('.pdf-chat-history-line').filter({hasText:'为什么用 may'}).locator('button').first().click();
    await panel.locator('#pdf-chat-more').click();
    await panel.locator('[data-scope=passage]').click();
    await expect(field).toHaveValue('');
    await field.fill('可以再解释一下吗？');
    await panel.getByRole('button',{name:'发送',exact:true}).click();
    await expect.poll(()=>requests.length).toBe(3);
    await panel.getByRole('button',{name:'停止',exact:true}).click();
    await expect(field).toHaveValue('可以再解释一下吗？');
    await reader.waitForTimeout(1100);
    await expect(panel.locator('.pi-chat-answer')).toHaveCount(2);
    reader.once('dialog',dialog=>void dialog.accept());
    await panel.locator('#pdf-chat-history').click();
    await panel.getByRole('button',{name:'清空对话'}).click();
    await expect(panel.locator('.pi-chat-answer')).toHaveCount(0);
    await expect(first).toContainText('旧译法改善结果');
  } finally {await context.unroute(endpoint,handler);await reader.close();}
});

test('continues an explanation inside the webpage without sending page or PDF context',async({},info)=>{
  const endpoint='https://www.overleaf.com/pi-translator-e2e-api/**';
  const requests:any[]=[];
  const handler=async(route:Route)=>{
    const data=JSON.parse(route.request().postDataJSON().messages[1].content);
    requests.push(data);
    const point={kind:'source',text:data.question?'后续回答。':'网页段落解释。',sources:['s1']};
    await route.fulfill({contentType:'application/json',body:JSON.stringify({choices:[{message:{content:JSON.stringify({points:[point]})}}]})});
  };
  try {
    await setStoredSidebarMode('floating');
    await page.goto(OVERLEAF_FIXTURE_URL);
    await selectSourceText();
    const overlay=page.locator('#tex-selection-translator-root');
    await overlay.locator('.trigger').click();
    await expect(overlay.locator('.body')).toBeVisible();
    await context.route(endpoint,handler);
    await overlay.locator('details.more > summary').click();
    await overlay.getByRole('button',{name:'解释本段',exact:true}).click();
    const dialog=overlay.getByRole('dialog',{name:'解释本段'});
    await dialog.getByRole('button',{name:'生成解释'}).click();
    await dialog.getByRole('button',{name:'追问本段'}).click();
    const chat=dialog.locator('.pi-reading-chat');
    await expect(chat).toContainText('网页段落解释');
    await expect(dialog.locator('.passage-angle-bar')).toBeHidden();
    await expect(dialog.locator('.pi-task-footer')).toBeHidden();
    await expect(chat.locator('.pi-chat-submit')).toBeDisabled();
    await chat.locator('textarea').fill('为什么？');
    await chat.getByRole('button',{name:'发送',exact:true}).click();
    await expect(chat).toContainText('后续回答');
    expect(requests).toHaveLength(2);
    expect(requests[1].scope).toBe('passage');
    expect(requests[1].history[0].answer).toEqual('网页段落解释。');
    expect(requests[1].passages).toHaveLength(1);
    expect(JSON.stringify(requests)).not.toContain(OVERLEAF_FIXTURE_URL);
    await dialog.screenshot({path:info.outputPath('web-follow-up.png')});
    await chat.locator('.pi-chat-refs button').first().click();
    await expect(dialog.locator('.passage-preview').first()).toBeVisible();
    await dialog.getByRole('button',{name:'← 返回解释'}).click();
    await expect(dialog.locator('.passage-angle-bar')).toBeVisible();
    await dialog.getByRole('button',{name:'追问本段'}).click();
    await expect(chat).toContainText('后续回答');
    expect(requests).toHaveLength(2);
    await dialog.getByRole('button',{name:'关闭',exact:true}).click();
  } finally {
    await context.unroute(endpoint,handler);
    await closeVisibleTranslationSurfaceForCleanup();
    await clearBrowserSelection();
  }
});

test('previews bounded context, generates once, locates evidence and reuses the explanation without rewriting work',async({},info)=>{
 const reader=await context.newPage();let attempts=0,mode='valid';const handler=async(route:Route)=>{const body=route.request().postDataJSON();if(!body?.messages?.[0]?.content?.startsWith('Explain the first passage'))return route.fallback();attempts++;expect(JSON.stringify(body)).not.toContain('passage.pdf');await route.fulfill({contentType:'application/json',body:JSON.stringify({choices:[{message:{content:JSON.stringify({points:[{kind:'source',text:'这里表示可能改善，不能理解为必然改善。',sources:[mode==='valid'?'s1':'s99']}]})},finish_reason:'stop'}]})})};
 await context.route('https://www.overleaf.com/pi-translator-e2e-api/**',handler);
 try{await seed();await open(reader);await reader.setViewportSize({width:360,height:640});const first=reader.locator('.pdf-document-translation-block').first();await first.hover();await first.getByRole('button',{name:'解释本段',exact:true}).click();const dialog=reader.getByRole('dialog',{name:'解释本段',exact:true});await expect(dialog.getByRole('button',{name:'生成解释',exact:true})).toBeEnabled();expect(attempts).toBe(0);await dialog.locator('summary').click();await expect(dialog).toContainText(sources[1]!);await dialog.getByRole('button',{name:'生成解释',exact:true}).click();await expect(dialog).toContainText('不能理解为必然改善');expect(attempts).toBe(1);await dialog.screenshot({path:info.outputPath('passage-explanation-360.png')});expect(await dialog.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1);
 await dialog.locator('.note-summary-sources button').first().click();await expect(dialog).toBeHidden();
 const back = reader.locator('#pdf-link-return');
 await expect(back).toHaveText('← 返回解释');
 await expect(reader.locator('#pdf-document-translation')).toBeHidden();
 await back.click();
 await expect(dialog).toContainText('已复用');
 await expect(dialog.locator('.note-summary-sources button').first()).toBeFocused();
 await dialog.getByRole('button',{name:'关闭',exact:true}).click();
 await first.hover();await first.getByRole('button',{name:'解释本段',exact:true}).click();await expect(dialog).toContainText('已复用');expect(attempts).toBe(1);await dialog.getByRole('button',{name:'关闭',exact:true}).click();
 const saved=await worker().evaluate(async()=>((await(globalThis as any).chrome.storage.local.get('pdfDocumentTranslationRetainedV1')).pdfDocumentTranslationRetainedV1));expect(saved[0].blocks.find((b:any)=>b.signature===signatures[0]).translatedText).toBe('旧译法改善结果。');
 // A changed passage has a fresh preview; invalid citations never become an explanation.
 const second=reader.locator('.pdf-document-translation-block').nth(1);mode='bad';await second.hover();await second.getByRole('button',{name:'解释本段',exact:true}).click();const next=reader.getByRole('dialog',{name:'解释本段',exact:true});await expect(next.getByRole('button',{name:'生成解释',exact:true})).toBeEnabled();await next.getByRole('button',{name:'生成解释',exact:true}).click();await expect(next.locator('[role="status"]')).toContainText('引用无效');expect(attempts).toBe(2);
 }finally{await reader.close();await context.unroute('https://www.overleaf.com/pi-translator-e2e-api/**',handler)}
});
for(const protectedSecond of [false,true])test(`offers related usages after correction and preserves manually edited passages: ${protectedSecond}`,async({},info)=>{
 const reader=await context.newPage();try{await seed();if(protectedSecond)await worker().evaluate(async()=>{const s=(globalThis as any).chrome.storage.local,data=await s.get('pdfDocumentTranslationRetainedV1');data.pdfDocumentTranslationRetainedV1[0].blocks[1].manualCorrection=true;await s.set(data)});await open(reader);const calls=textRequests.length+visionRequests.length;
 await reader.locator('#pdf-document-translation-copy-menu > summary').click();await reader.locator('#pdf-document-terms').click();if(await reader.locator('#pdf-terms-manage').getAttribute('open')===null)await reader.locator('#pdf-terms-manage > summary').click();await reader.locator('#pdf-term-source').fill('policy');await reader.locator('#pdf-term-target').fill('旧译法');await reader.locator('#pdf-terms-add button').click();await expect(reader.locator('#pdf-terms-status')).toContainText('已保存');await reader.locator('#pdf-terms-close').click();
 const first=reader.locator('.pdf-document-translation-block').first();await first.hover();await first.locator('.pdf-paragraph-edit-action').click();await reader.locator('#pdf-paragraph-editor textarea').first().fill('策略改善结果。');await reader.locator('#pdf-paragraph-editor-save').click();await expect(reader.locator('#pdf-paragraph-editor')).not.toBeVisible();await expect(reader.locator('#pdf-correction-followup')).toContainText('另有 1 处');await reader.getByRole('button',{name:'检查相关用法',exact:true}).click();const dialog=reader.getByRole('dialog',{name:'检查相关用法'});await dialog.locator('summary').first().click();if(protectedSecond){await expect(dialog.getByRole('button',{name:'预览修改',exact:true})).toBeDisabled();await expect(dialog).toContainText('已校订');expect(textRequests.length+visionRequests.length).toBe(calls);return}await dialog.getByRole('button',{name:'预览修改',exact:true}).click();await expect(dialog).toContainText('策略存在局限');const before=await worker().evaluate(async()=>((await(globalThis as any).chrome.storage.local.get('pdfDocumentTranslationRetainedV1')).pdfDocumentTranslationRetainedV1));expect(before[0].blocks.find((b:any)=>b.signature===signatures[1]).translatedText).toBe('旧译法存在局限。');await reader.setViewportSize({width:360,height:640});await dialog.screenshot({path:info.outputPath('related-usage-preview.png')});await dialog.getByRole('button',{name:'保存本段',exact:true}).click();await expect(dialog.locator('[role="status"]')).toContainText('校订历史');
 const after=await worker().evaluate(async()=>((await(globalThis as any).chrome.storage.local.get('pdfDocumentTranslationRetainedV1')).pdfDocumentTranslationRetainedV1)),saved=after[0].blocks.find((b:any)=>b.signature===signatures[1]);expect(saved.translatedText).toBe('策略存在局限。');expect(saved.manualCorrection).toBe(true);expect(saved.revisions.some((r:any)=>r.translatedText==='旧译法存在局限。')).toBe(true);expect(textRequests.length+visionRequests.length).toBe(calls);
 await dialog.getByRole('button',{name:'关闭',exact:true}).click();if(await reader.locator('#pdf-document-translation-copy-menu').getAttribute('open')===null)await reader.locator('#pdf-document-translation-copy-menu > summary').click();await reader.locator('#pdf-document-undo-correction').click();await expect(reader.locator('.pdf-document-translation-block').nth(1)).toContainText('旧译法存在局限');await reader.locator('#pdf-document-translation-copy-menu > summary').click();await reader.locator('#pdf-document-history').click();await reader.locator('#pdf-history-paragraph').selectOption(signatures[1]!);await expect(reader.locator('#pdf-history-previous')).toContainText('策略存在局限');await reader.locator('#pdf-history-restore').click();await expect(reader.locator('#pdf-history-dialog')).not.toBeVisible();await expect(reader.locator('.pdf-document-translation-block').nth(1)).toContainText('策略存在局限');expect(textRequests.length+visionRequests.length).toBe(calls);
 }finally{await reader.close()}
});
test('cancels an explanation and ignores the delayed response without changing the translation',async()=>{
 const reader=await context.newPage();let attempts=0,release!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve});
 const handler=async(route:Route)=>{const body=route.request().postDataJSON();if(!body?.messages?.[0]?.content?.startsWith('Explain the first passage'))return route.fallback();attempts++;await gate;try{await route.fulfill({contentType:'application/json',body:JSON.stringify({choices:[{message:{content:'{"points":[{"kind":"source","text":"迟到的解释","sources":["s1"]}]}'},finish_reason:'stop'}]})})}catch{/* The cancelled transport may already be closed. */}};await context.route('https://www.overleaf.com/pi-translator-e2e-api/**',handler);
 try{await seed();await open(reader);const first=reader.locator('.pdf-document-translation-block').first();await first.hover();await first.getByRole('button',{name:'解释本段',exact:true}).click();const dialog=reader.getByRole('dialog',{name:'解释本段'});await expect(dialog.getByRole('button',{name:'生成解释',exact:true})).toBeEnabled();await dialog.getByRole('button',{name:'生成解释',exact:true}).click();await expect.poll(()=>attempts).toBe(1);const closed=reader.evaluate(()=>new Promise<void>(resolve=>document.querySelector('dialog.pi-passage-explanation')!.addEventListener('close',()=>resolve(),{once:true})));await dialog.getByRole('button',{name:'取消生成',exact:true}).click();await closed;release();await expect(dialog).toBeHidden();await first.hover();await first.getByRole('button',{name:'解释本段',exact:true}).click();await expect(dialog.getByRole('button',{name:'生成解释',exact:true})).toBeEnabled();await expect(dialog).not.toContainText('迟到的解释');await expect(first).toContainText('旧译法改善结果');expect(attempts).toBe(1);
 }finally{release();await reader.close();await context.unroute('https://www.overleaf.com/pi-translator-e2e-api/**',handler)}
});
test('shares the same explicit explanation preview between webpage and browser sidebars',async({},info)=>{
 const panel=await context.newPage();try{await setStoredSidebarMode('floating');await page.goto(OVERLEAF_FIXTURE_URL);await selectSourceText();const overlay=page.locator('#tex-selection-translator-root');await overlay.locator('.trigger').click();await expect(overlay.locator('.body')).toBeVisible();const calls=textRequests.length+visionRequests.length;await overlay.locator('details.more > summary').click();await overlay.getByRole('button',{name:'解释本段',exact:true}).click();let dialog=overlay.getByRole('dialog',{name:'解释本段'});await expect(dialog.getByRole('button',{name:'生成解释',exact:true})).toBeEnabled();await dialog.getByRole('button',{name:'关闭',exact:true}).click();
 if(await overlay.locator('details.more').getAttribute('open')===null)await overlay.locator('details.more > summary').click();await overlay.getByRole('button',{name:'在浏览器侧栏中显示',exact:true}).click();await panel.goto(`chrome-extension://${extensionId}/sidepanel.html`);await page.bringToFront();await expect(panel.locator('#translation-text')).not.toBeEmpty();await panel.setViewportSize({width:360,height:640});await panel.locator('#panel-more > summary').click();await panel.getByRole('button',{name:'解释本段',exact:true}).click();dialog=panel.getByRole('dialog',{name:'解释本段'});await expect(dialog.getByRole('button',{name:'生成解释',exact:true})).toBeEnabled();await dialog.screenshot({path:info.outputPath('sidebar-passage-preview.png')});expect(textRequests.length+visionRequests.length).toBe(calls);
 }finally{await panel.close();await setStoredSidebarMode('floating');await page.bringToFront();await closeVisibleTranslationSurfaceForCleanup();await clearBrowserSelection()}
});
test('enables paragraph explanation when a newly translated document completes',async()=>{
 const reader=await context.newPage();try{await reader.goto(`chrome-extension://${extensionId}/pdf.html`);await reader.locator('#file-input').setInputFiles({name:'fresh-assistance.pdf',mimeType:'application/pdf',buffer:createTwoPageTextPdf('A new paragraph explains the controlled experiment.','The second paragraph reports a new observation.')});await reader.locator('#translate-document').click();await openPdfTranslationOptions(reader);await reader.locator('#pdf-document-translation-primary').click();await expect(reader.locator('#pdf-document-translation')).toHaveAttribute('data-phase','complete');const block=reader.locator('.pdf-document-translation-block').first();await block.hover();await expect(block.getByRole('button',{name:'解释本段',exact:true})).toBeEnabled();
 }finally{await reader.close()}
});
test('renders the explanation entry, preview and page references in English',async()=>{
 const reader=await context.newPage(),previous=await worker().evaluate(async()=>await(globalThis as any).chrome.storage.local.get('uiLanguagePreference'));
 try{await seed();await worker().evaluate(async()=>await(globalThis as any).chrome.storage.local.set({uiLanguagePreference:'en'}));await open(reader);const block=reader.locator('.pdf-document-translation-block').first();await block.hover();await block.getByRole('button',{name:'Explain this passage',exact:true}).click();const dialog=reader.getByRole('dialog',{name:'Explain this passage'});await expect(dialog.getByRole('button',{name:'Generate explanation',exact:true})).toBeEnabled();await dialog.locator('summary').click();await expect(dialog).toContainText('Page 1 · Current passage');
 }finally{await reader.close();await worker().evaluate(async previous=>{const s=(globalThis as any).chrome.storage.local;await s.remove('uiLanguagePreference');await s.set(previous)},previous)}
});
test('keeps the previous explanation through term refresh and a cancelled update',async({},info)=>{
 const reader=await context.newPage();let attempts=0,hold=false,release!:()=>void;const bodies:any[]=[];const gate=new Promise<void>(resolve=>{release=resolve});
 const handler=async(route:Route)=>{const body=route.request().postDataJSON();if(!body?.messages?.[0]?.content?.startsWith('Explain the first passage'))return route.fallback();attempts++;bodies.push(body);const text=attempts===1?'先前解释：可能改善。':'更新解释：结合新术语。';if(hold)await gate;try{await route.fulfill({contentType:'application/json',body:JSON.stringify({choices:[{message:{content:JSON.stringify({points:[{kind:'source',text,sources:['s1']}]})},finish_reason:'stop'}]})})}catch{/* A cancelled fixture request can already be closed. */}};await context.route('https://www.overleaf.com/pi-translator-e2e-api/**',handler);
 try{await seed();await open(reader);await reader.locator('#pdf-document-translation-copy-menu > summary').click();await reader.locator('#pdf-document-terms').click();if(await reader.locator('#pdf-terms-manage').getAttribute('open')===null)await reader.locator('#pdf-terms-manage > summary').click();await reader.locator('#pdf-term-source').fill('policy');await reader.locator('#pdf-term-target').fill('旧译法');await reader.locator('#pdf-terms-add button').click();await expect(reader.locator('#pdf-terms-status')).toContainText('已保存');await reader.locator('#pdf-terms-close').click();
 const first=reader.locator('.pdf-document-translation-block').first();await first.hover();await first.getByRole('button',{name:'解释本段',exact:true}).click();const dialog=reader.getByRole('dialog',{name:'解释本段'});await expect(dialog.getByRole('button',{name:'生成解释',exact:true})).toBeEnabled();
 await worker().evaluate(async()=>{const s=(globalThis as any).chrome.storage.local,key='documentTranslationMemoryV1',data=await s.get(key);for(const memory of Object.values(data[key]) as any[])for(const term of memory.confirmedTerms)if(term.source==='policy')term.target='初次方案';await s.set(data)});await expect(dialog).toContainText('请重新预览');await dialog.getByRole('button',{name:'重新预览',exact:true}).click();await expect(dialog.getByRole('button',{name:'生成解释',exact:true})).toBeEnabled();await dialog.getByRole('button',{name:'生成解释',exact:true}).click();await expect(dialog).toContainText('先前解释：可能改善');expect(JSON.parse(bodies[0].messages[1].content).terminology).toContainEqual({source:'policy',target:'初次方案'});
 await worker().evaluate(async()=>{const s=(globalThis as any).chrome.storage.local,key='documentTranslationMemoryV1',data=await s.get(key);for(const memory of Object.values(data[key]) as any[])for(const term of memory.confirmedTerms)if(term.source==='policy'){term.target='策略';term.updatedAt=Date.now()}await s.set(data)});
 await expect(dialog).toContainText('先前解释：可能改善');await expect(dialog).toContainText('请重新预览后更新');
 await reader.setViewportSize({width:360,height:640});expect(await dialog.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1);await dialog.screenshot({path:info.outputPath('stale-passage.png')});
 await reader.evaluate(()=>{const c=(globalThis as any).chrome,send=c.runtime.sendMessage.bind(c.runtime);let fail=true;c.runtime.sendMessage=(message:any,...rest:any[])=>{if(fail&&message?.type==='GET_DOCUMENT_MEMORY'){fail=false;return Promise.resolve({ok:false,error:{message:'Offline local read failure'}})}return send(message,...rest)}});await dialog.getByRole('button',{name:'重新预览',exact:true}).click();await expect(dialog).toContainText('暂时无法读取本文术语');await expect(dialog).toContainText('先前解释：可能改善');expect(attempts).toBe(1);
 await dialog.getByRole('button',{name:'重新预览',exact:true}).click();await expect(dialog.getByRole('button',{name:'更新解释',exact:true})).toBeEnabled();expect(attempts).toBe(1);hold=true;await dialog.getByRole('button',{name:'更新解释',exact:true}).click();await expect.poll(()=>attempts).toBe(2);expect(JSON.parse(bodies[1].messages[1].content).terminology).toContainEqual({source:'policy',target:'策略'});await dialog.getByRole('button',{name:'取消生成',exact:true}).click();release();await expect(dialog).toBeHidden();await first.hover();await first.getByRole('button',{name:'解释本段',exact:true}).click();await expect(dialog).toContainText('先前解释：可能改善');await expect(dialog.getByRole('button',{name:'更新解释',exact:true})).toBeEnabled();hold=false;await dialog.getByRole('button',{name:'更新解释',exact:true}).click();await expect(dialog).toContainText('更新解释：结合新术语');await expect(dialog).not.toContainText('先前解释：可能改善');await reader.setViewportSize({width:360,height:640});await dialog.screenshot({path:info.outputPath('updated-passage.png')});expect(attempts).toBe(3);
 }finally{release();await reader.close();await context.unroute('https://www.overleaf.com/pi-translator-e2e-api/**',handler)}
});
test('prepares a corrected document term without overwriting drafts, protects conflicts and feeds future translation',async({},info)=>{
 const reader=await context.newPage();try{await seed();await open(reader);await addPolicy(reader);await reader.locator('#pdf-term-source').fill('limitations');await reader.locator('#pdf-term-target').fill('局限性');await reader.locator('#pdf-terms-add button').click();await expect(reader.locator('#pdf-term-source')).toHaveValue('');await reader.locator('#pdf-terms-from').fill('旧译法');await reader.locator('#pdf-terms-to').fill('暂存替换');await reader.locator('#pdf-term-source').fill('untouched');await reader.locator('#pdf-term-target').fill('原有草稿');await reader.locator('#pdf-terms-close').click();await correctPolicy(reader);await reader.locator('#pdf-correction-followup').getByRole('button',{name:'检查相关用法',exact:true}).click();const related=reader.getByRole('dialog',{name:'检查相关用法'});await related.locator('summary').first().click();await related.getByRole('button',{name:'预览修改',exact:true}).click();await expect(related.getByRole('button',{name:'保存本段',exact:true})).toBeVisible();
 await reader.evaluate(()=>{const c=(globalThis as any).chrome,send=c.runtime.sendMessage.bind(c.runtime);let fail=true;c.runtime.sendMessage=(m:any,...args:any[])=>{if(fail&&m?.type==='GET_DOCUMENT_MEMORY'){fail=false;return Promise.resolve({ok:false,error:{message:'Offline term read failure'}})}return send(m,...args)}});await related.getByRole('button',{name:'存为本文术语',exact:true}).click();await expect(related.locator('[role="status"]')).toContainText('暂时无法读取本文术语');await expect(reader.locator('#pdf-terms-dialog')).not.toBeVisible();
 await related.getByRole('button',{name:'存为本文术语',exact:true}).click();const terms=reader.locator('#pdf-terms-dialog');await expect(terms).toBeVisible();await expect(terms.locator('#pdf-term-source')).toHaveValue('untouched');await expect(terms.locator('#pdf-term-target')).toHaveValue('原有草稿');await expect(terms.locator('#pdf-terms-from')).toHaveValue('旧译法');await expect(terms.locator('#pdf-terms-to')).toHaveValue('暂存替换');await expect(terms).toContainText('已有词条草稿已保留');await terms.locator('#pdf-term-source').fill('');await terms.locator('#pdf-term-target').fill('');await terms.locator('#pdf-terms-close').click();await related.getByRole('button',{name:'存为本文术语',exact:true}).click();await expect(terms.locator('#pdf-term-source')).toHaveValue('policy');await expect(terms.locator('#pdf-term-target')).toHaveValue('策略');const before=await worker().evaluate(async()=>((await(globalThis as any).chrome.storage.local.get('pdfDocumentTranslationRetainedV1')).pdfDocumentTranslationRetainedV1));const calls=textRequests.length+visionRequests.length;
 await terms.locator('#pdf-terms-add button').click();let confirm=reader.getByRole('dialog',{name:'更新本文词条'});await expect(confirm).toContainText('旧译法');await expect(confirm).toContainText('策略');await reader.setViewportSize({width:360,height:640});await confirm.screenshot({path:info.outputPath('confirm-corrected-term.png')});await worker().evaluate(async()=>{const s=(globalThis as any).chrome.storage.local,data=await s.get('documentTranslationMemoryV1');for(const memory of Object.values(data.documentTranslationMemoryV1) as any[])for(const term of memory.confirmedTerms)if(term.source==='policy'){term.target='另一窗口约定';term.updatedAt++}await s.set(data)});await confirm.getByRole('button',{name:'确认更新',exact:true}).click();await expect(terms.locator('#pdf-terms-status')).toContainText('其他窗口变化');await expect(terms.locator('#pdf-term-target')).toHaveValue('策略');
 await terms.locator('#pdf-terms-add button').click();confirm=reader.getByRole('dialog',{name:'更新本文词条'});await expect(confirm).toContainText('另一窗口约定');await confirm.getByRole('button',{name:'取消',exact:true}).click();await expect(terms.locator('#pdf-term-target')).toHaveValue('策略');await terms.locator('#pdf-terms-add button').click();await reader.getByRole('dialog',{name:'更新本文词条'}).getByRole('button',{name:'确认更新',exact:true}).click();await expect(terms.locator('#pdf-terms-status')).toContainText('本文术语已保存');await expect(terms.locator('#pdf-term-source')).toHaveValue('');
 const saved=await worker().evaluate(async()=>await(globalThis as any).chrome.storage.local.get(['documentTranslationMemoryV1','pdfDocumentTranslationRetainedV1']));expect(saved.pdfDocumentTranslationRetainedV1).toEqual(before);const memory=Object.values(saved.documentTranslationMemoryV1).find((m:any)=>m.confirmedTerms.some((t:any)=>t.source==='policy')) as any;expect(memory.confirmedTerms.find((t:any)=>t.source==='policy').target).toBe('策略');expect(textRequests.length+visionRequests.length).toBe(calls);await expect(terms.locator('#pdf-terms-to')).toHaveValue('暂存替换');
 await terms.locator('#pdf-term-source').fill('policy');await terms.locator('#pdf-term-target').fill('策略');await terms.locator('#pdf-terms-add button').click();await expect(terms.locator('#pdf-terms-status')).toContainText('已有相同词条');expect(await worker().evaluate(async()=>((await(globalThis as any).chrome.storage.local.get('documentTranslationMemoryV1')).documentTranslationMemoryV1))).toEqual(saved.documentTranslationMemoryV1);await terms.locator('#pdf-terms-close').click();
 await expect(related.getByRole('button',{name:'已保存本文术语',exact:true})).toBeDisabled();await expect(reader.locator('#pdf-correction-followup')).toBeHidden();const detail=related.locator('details').first();await detail.evaluate(e=>e.setAttribute('data-kept','yes'));await reader.setViewportSize({width:360,height:420});const scroll=await related.locator('.pi-task-body').evaluate(e=>{e.scrollTop=60;return e.scrollTop});await reader.evaluate(()=>{const c=(globalThis as any).chrome,send=c.runtime.sendMessage.bind(c.runtime);let fail=true;c.runtime.sendMessage=(m:any,...args:any[])=>{if(fail&&m?.type==='GET_DOCUMENT_MEMORY'){fail=false;return Promise.resolve({ok:false,error:{message:'Offline recheck failure'}})}return send(m,...args)}});await related.getByRole('button',{name:'重新检查',exact:true}).click();await expect(related.locator('[role="status"]')).toContainText('暂时无法读取本文术语');await expect(related.getByRole('button',{name:'预览修改',exact:true})).toBeDisabled();await expect(detail).toHaveAttribute('open','');await related.getByRole('button',{name:'重新检查',exact:true}).click();await expect(related.locator('[role="status"]')).toContainText('已按最新');await expect(detail).toHaveAttribute('open','');await expect(detail).toHaveAttribute('data-kept','yes');const position=await related.locator('.pi-task-body').evaluate(e=>({top:e.scrollTop,max:e.scrollHeight-e.clientHeight}));expect(Math.abs(position.top - Math.min(scroll, position.max))).toBeLessThanOrEqual(1);await expect(related.getByRole('button',{name:'预览修改',exact:true})).toBeEnabled();await related.screenshot({path:info.outputPath('term-completion-recheck-360.png')});expect(await related.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1);await related.getByRole('button',{name:'关闭',exact:true}).click();
 const response=await reader.evaluate(async id=>(globalThis as any).chrome.runtime.sendMessage({type:'TRANSLATE_SELECTION',payload:{requestId:'corrected-term-follow-up',documentId:id,text:'The policy describes a new sample.',pageUrl:'https://www.overleaf.com/corrected-term',targetLanguage:'zh-CN',sourceLanguage:'auto',style:'academic',contentMode:'plain',bypassCache:true}}),memory.documentId);expect(response.ok).toBe(true);expect(JSON.stringify(textRequests.at(-1))).toContain('策略');expect(textRequests.length+visionRequests.length).toBe(calls+1);
 }finally{await reader.close()}
});
test('offers term preparation even when no other passage needs the corrected wording',async()=>{
 const reader=await context.newPage();try{await seed();await worker().evaluate(async()=>{const s=(globalThis as any).chrome.storage.local,data=await s.get('pdfDocumentTranslationRetainedV1');data.pdfDocumentTranslationRetainedV1[0].blocks[1].translatedText='策略存在局限。';await s.set(data)});await open(reader);await addPolicy(reader);await reader.locator('#pdf-terms-close').click();await correctPolicy(reader);await reader.locator('#pdf-correction-followup').getByRole('button',{name:'存为本文术语',exact:true}).click();await expect(reader.locator('#pdf-term-source')).toHaveValue('policy');await expect(reader.locator('#pdf-term-target')).toHaveValue('策略');
 }finally{await reader.close()}
});
test('rechecks a different saved target in the same related-usages window without replacing work automatically',async()=>{
 const reader=await context.newPage();try{await seed();await open(reader);await addPolicy(reader);await reader.locator('#pdf-terms-close').click();await correctPolicy(reader);await reader.locator('#pdf-correction-followup').getByRole('button',{name:'检查相关用法',exact:true}).click();const related=reader.getByRole('dialog',{name:'检查相关用法'});await related.getByRole('button',{name:'存为本文术语',exact:true}).click();const terms=reader.locator('#pdf-terms-dialog');await terms.locator('#pdf-term-target').fill('方案');await terms.locator('#pdf-terms-add button').click();await reader.getByRole('dialog',{name:'更新本文词条'}).getByRole('button',{name:'确认更新',exact:true}).click();await expect(terms.locator('#pdf-terms-status')).toContainText('已保存');await terms.locator('#pdf-terms-close').click();await related.locator('summary').first().click();await expect(related.getByRole('button',{name:'预览修改',exact:true})).toBeDisabled();await related.getByRole('button',{name:'重新检查',exact:true}).click();await expect(related.locator('summary').first()).toContainText('policy → 方案');await related.getByRole('button',{name:'预览修改',exact:true}).click();await expect(related).toContainText('方案存在局限');const data=await worker().evaluate(async()=>await(globalThis as any).chrome.storage.local.get(['documentTranslationMemoryV1','pdfDocumentTranslationRetainedV1']));expect(data.pdfDocumentTranslationRetainedV1[0].blocks.find((b:any)=>b.signature===signatures[1]).translatedText).toBe('旧译法存在局限。');expect(Object.values(data.documentTranslationMemoryV1).some((m:any)=>m.confirmedTerms.some((t:any)=>t.source==='policy'&&t.target==='方案'))).toBe(true);await related.getByRole('button',{name:'保存本段',exact:true}).click();await expect(related.locator('[role="status"]')).toContainText('校订历史');await related.getByRole('button',{name:'关闭',exact:true}).click();await expect(reader.locator('.pdf-document-translation-block').first()).toContainText('策略改善结果');await expect(reader.locator('.pdf-document-translation-block').nth(1)).toContainText('方案存在局限');
 }finally{await reader.close()}
});

test('ignores an out-of-date related-usage recheck and safely refreshes in the same window',async()=>{
 const reader=await context.newPage();
 try{
  await seed();await open(reader);await addPolicy(reader);await reader.locator('#pdf-terms-close').click();await correctPolicy(reader);await reader.locator('#pdf-correction-followup').getByRole('button',{name:'检查相关用法',exact:true}).click();const related=reader.getByRole('dialog',{name:'检查相关用法'});
  const change=async(target:string)=>worker().evaluate(async target=>{const s=(globalThis as any).chrome.storage.local,data=await s.get('documentTranslationMemoryV1');for(const memory of Object.values(data.documentTranslationMemoryV1) as any[])for(const term of memory.confirmedTerms)if(term.source==='policy'){term.target=target;term.updatedAt++}await s.set(data)},target);
  await change('旧返回译法');await expect(related.getByRole('button',{name:'重新检查',exact:true})).toBeVisible();
  await reader.evaluate(()=>{const g=globalThis as any,c=g.chrome,send=c.runtime.sendMessage.bind(c.runtime);let hold=true;c.runtime.sendMessage=async(m:any,...args:any[])=>{if(hold&&m?.type==='GET_DOCUMENT_MEMORY'){hold=false;const response=await send(m,...args);g.recheckLoaded=true;return new Promise(resolve=>{g.releaseRecheck=()=>resolve(response)})}return send(m,...args)}});
  await related.getByRole('button',{name:'重新检查',exact:true}).click();await expect.poll(()=>reader.evaluate(()=>(globalThis as any).recheckLoaded)).toBe(true);await change('最新约定');await reader.evaluate(()=>(globalThis as any).releaseRecheck());await expect(related.locator('[role="status"]')).toContainText('再次变化');await expect(related.getByRole('button',{name:'重新检查',exact:true})).toBeEnabled();
  await related.getByRole('button',{name:'重新检查',exact:true}).click();await expect(related.locator('summary').first()).toContainText('policy → 最新约定');await related.locator('summary').first().click();await expect(related.getByRole('button',{name:'预览修改',exact:true})).toBeEnabled();const data=await worker().evaluate(async()=>(await(globalThis as any).chrome.storage.local.get('pdfDocumentTranslationRetainedV1')).pdfDocumentTranslationRetainedV1);expect(data[0].blocks.find((b:any)=>b.signature===signatures[1]).translatedText).toBe('旧译法存在局限。');
 }finally{await reader.close()}
});
