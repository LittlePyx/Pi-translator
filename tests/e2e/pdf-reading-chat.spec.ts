import type { Page, Route } from '@playwright/test';
import { context, createMultiPageTextPdf, createOutlinedPdf, expect, extensionId, installEdgeExtensionHooks, test } from './support/edge-extension-fixture';

installEdgeExtensionHooks({offline:true});
const endpoint = 'https://www.overleaf.com/pi-translator-e2e-api/**';
const file = (texts:string[]) => ({name:'do-not-send-this-filename.pdf',mimeType:'application/pdf',
  buffer:createMultiPageTextPdf(texts.map(text=>({text})))});
async function open(reader:Page, source: string | ReturnType<typeof file>) {
  await reader.goto(`chrome-extension://${extensionId}/pdf.html`);
  await reader.locator('#file-input').setInputFiles(source);
  await expect(reader.locator('#pdf-ask')).toBeVisible();
  await reader.locator('#pdf-ask').click();
  return reader.locator('#pdf-chat');
}
async function reply(route:Route, text:string, sources=['s1']) {
  await route.fulfill({contentType:'application/json',body:JSON.stringify({choices:[{message:{
    content:JSON.stringify({points:[{text,sources,kind:'source'}]})},finish_reason:'stop'}]})});
}
test('simplifies asking about a selection and cancels pending sends on edit or stop',async({},info)=>{
  const reader=await context.newPage(), requests:any[]=[];
  const handler=async(route:Route)=>{
    requests.push(JSON.parse(route.request().postDataJSON().messages[1].content));
    await reply(route,'示例回答。');
  };
  await context.route(endpoint,handler);
  try {
    await reader.goto(`chrome-extension://${extensionId}/pdf.html`);
    await reader.locator('#file-input').setInputFiles(file(['Selection example for asking.', 'Do not include this page.']));
    const ask=reader.locator('#pdf-ask'), panel=reader.locator('#pdf-chat'), field=panel.locator('textarea');
    await expect(panel).toBeHidden();
    await reader.locator('.textLayer span').filter({hasText:'Selection example'}).first().evaluate(el=>{
      const range=document.createRange();
      range.setStart(el.firstChild!,0);
      range.setEnd(el.firstChild!,9);
      getSelection()!.removeAllRanges();
      getSelection()!.addRange(range);
    });
    await ask.click();
    await expect(field).toBeFocused();
    await expect(panel.locator('#pdf-chat-quote')).toHaveText('Selection');
    await reader.screenshot({path:info.outputPath('selection.png')});
    await field.fill('中文输入');
    await field.dispatchEvent('keydown',{key:'Enter',isComposing:true});
    await field.press('Shift+Enter');
    await expect(field).toHaveValue('中文输入\n');
    await expect(panel.locator('summary')).toBeVisible();
    expect(requests).toHaveLength(0);
    // Do this in a single task, before the debounced local preview can finish.
    const enterBeforePreview=(action:string)=>field.evaluate((el:HTMLTextAreaElement,action)=>{
      const input=(value:string)=>{
        el.value=value;
        el.dispatchEvent(new Event('input',{bubbles:true}));
      };
      input('What does selection mean?');
      el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
      const stop=document.querySelector<HTMLButtonElement>('.pi-chat-submit[data-action=stop]')!;
      if (!stop) throw new Error('Enter did not queue a send');
      if (action==='stop') stop.click();
      if (action==='edit') input('New draft');
    },action);
    await enterBeforePreview('stop');
    await expect(panel.locator('.pi-chat-status')).toContainText('已停止');
    await enterBeforePreview('edit');
    await expect(panel.locator('summary')).toBeVisible();
    await expect(field).toHaveValue('New draft');
    expect(requests).toHaveLength(0);
    await enterBeforePreview('send');
    await expect(panel.locator('.pi-chat-answer')).toHaveCount(1);
    expect(requests).toHaveLength(1);
    expect(requests[0].scope).toBe('selection');
    expect(requests[0].passages.map((p:any)=>p.originalText)).toEqual(['Selection']);
    await panel.locator('#pdf-chat-quote').click();
    await expect(panel.locator('[data-scope="paper"]')).toHaveAttribute('aria-pressed', 'true');
    await field.fill('这页讲什么？');
    await field.press('Enter');
    await expect(panel.locator('.pi-chat-answer')).toHaveCount(2);
    await field.fill('请再详细解释一下。');
    await field.press('Enter');
    await expect(panel.locator('.pi-chat-answer')).toHaveCount(3);
    expect(requests[2].scope).toBe('page');
    expect(requests[2].history.map((turn:any)=>turn.question)).toEqual(['这页讲什么？']);
    await field.fill('保留草稿');
    await reader.locator('#translate-document').click();
    await expect(panel).toBeHidden();
    await expect(field).toHaveValue('保留草稿');
    await expect(reader.locator('#pdf-document-translation')).toBeVisible();
    expect(requests).toHaveLength(3);
  } finally {await context.unroute(endpoint,handler);await reader.close();}
});

test('manages independent saved threads and reloads the exact PDF without a new request',async({},info)=>{
  const original=file(['First and only introduction.','Second page for retrieval.','Selected material on last page.']);
  const requests:any[]=[];
  const handler=async(route:Route)=>{
    const data=JSON.parse(route.request().postDataJSON().messages[1].content);
    requests.push(data);
    await reply(route,'回答 '+requests.length);
  };
  await context.route(endpoint,handler);
  const reader=await context.newPage();
  try {
    let panel=await open(reader,original);
    const ask=async(question:string,count:number)=>{
      await panel.locator('textarea').fill(question);
      await panel.locator('.pi-chat-submit').click();
      await expect(panel.locator('.pi-chat-answer')).toHaveCount(count);
    };
    await panel.locator('#pdf-chat-more').click();
    await panel.locator('[data-scope=page]').click();
    await ask('Introduction?',1);
    await panel.locator('#pdf-chat-more').click();
    await panel.locator('.pi-chat-memory').selectOption('all');
    await panel.locator('[data-scope=paper]').click();
    await ask('Selected material?',2);
    expect(requests[1].history.map((x:any)=>x.question)).toEqual(['Introduction?']);
    await panel.locator('#pdf-chat-more').click();
    await panel.locator('.pi-chat-memory').selectOption('off');
    await panel.locator('#pdf-chat-back').click();
    await ask('Second page for retrieval?',3);
    expect(requests[2].history).toEqual([]);
    await panel.locator('#pdf-chat-history').click();
    await panel.getByRole('button',{name:'重命名'}).click();
    await panel.getByLabel('对话名称').fill('实验设计');
    await panel.getByRole('button',{name:'保存',exact:true}).click();
    await panel.locator('#pdf-chat-back').click();
    await panel.locator('#pdf-chat-new').click();
    await expect(panel.locator('.pi-chat-answer')).toHaveCount(0);
    await ask('What is on this page?',1);
    expect(requests[3].history).toEqual([]);
    await panel.locator('#pdf-chat-history').click();
    const item=panel.locator('.pdf-chat-history-line');
    await expect(item).toHaveCount(2);
    await reader.screenshot({path:info.outputPath('history.png')});
    await item.filter({hasText:'实验设计'}).locator('button').first().click();
    await expect(panel.locator('.pi-chat-answer')).toHaveCount(3);
    await panel.locator('.pi-chat-refs button').nth(1).click();
    await expect(reader.locator('#page-number')).toHaveValue('3');
    await reader.goto('about:blank');
    panel=await open(reader,{...original,name:'different-name.pdf'});
    await panel.locator('#pdf-chat-history').click();
    await expect(item).toHaveCount(2);
    await item.filter({hasText:'实验设计'}).locator('button').first().click();
    await expect(panel.locator('.pi-chat-answer')).toHaveCount(3);
    await panel.locator('.pi-chat-refs button').nth(1).click();
    await expect(reader.locator('#page-number')).toHaveValue('3');
    expect(requests).toHaveLength(4);
    await panel.locator('#pdf-chat-history').click();
    const remove=item.filter({hasText:'实验设计'}).getByRole('button',{name:'删除'});
    reader.once('dialog',dialog=>void dialog.dismiss());
    await remove.click();
    await expect(item).toHaveCount(2);
    reader.once('dialog',dialog=>void dialog.accept());
    await remove.click();
    await expect(panel.locator('.pi-chat-answer:visible')).toHaveCount(1);
    await reader.goto('about:blank');
    panel=await open(reader,original);
    await panel.locator('#pdf-chat-history').click();
    await expect(item).toHaveCount(1);
    await expect(item).not.toContainText('实验设计');
    expect(requests).toHaveLength(4);
  } finally {await context.unroute(endpoint,handler);await reader.close();}
});

test('restricts page ranges, chapters, selection and custom passages before sending',async({},info)=>{
  const reader=await context.newPage(),requests:any[]=[];
  const handler=async(route:Route)=>{
    requests.push(JSON.parse(route.request().postDataJSON().messages[1].content));
    await reply(route,'引用的材料已核对。',requests.length===3?['s1','s2']:['s1']);
  };
  await context.route(endpoint,handler);
  try {
    const pdf={name:'outline.pdf',mimeType:'application/pdf',buffer:createOutlinedPdf()};
    await reader.setViewportSize({width:1300,height:845});
    const panel=await open(reader,pdf);
    const more=panel.locator('#pdf-chat-more'), field=panel.locator('textarea');
    const click=(name:string)=>panel.getByRole('button',{name,exact:true}).click();
    const ask=async(count:number)=>{
      await field.fill('Explain the outlined document.');
      await expect(panel.locator('.pi-chat-submit')).toBeEnabled();
      expect(requests).toHaveLength(count-1);
      await panel.locator('.pi-chat-submit').click();
      await expect(panel.locator('.pi-chat-answer')).toHaveCount(count);
      expect(requests[count-1].history).toEqual([]);
    };
    await more.click();
    await panel.getByLabel('起始页').fill('4');
    await panel.getByLabel('结束页').fill('2');
    await click('使用页码');
    await expect(panel).toContainText('有效页码范围');
    await panel.getByLabel('起始页').fill('2');
    await panel.getByLabel('结束页').fill('3');
    await click('使用页码');
    await ask(1);
    expect(requests[0].scope).toBe('range');
    expect(requests[0].passages.map((x:any)=>x.originalText)).toEqual(['Outlined document page 2.','Outlined document page 3.']);
    await more.click();
    await panel.getByLabel('选择章节').selectOption('1');
    await click('使用章节');
    await ask(2);
    expect(requests[1].scope).toBe('chapter');
    expect(requests[1].passages.map((x:any)=>x.originalText)).toEqual(['Outlined document page 3.','Outlined document page 4.','Outlined document page 5.']);
    await more.click();
    await expect(panel.locator('.pdf-chat-candidate')).toHaveCount(0);
    await panel.locator('.pdf-chat-custom > summary').click();
    await panel.locator('.pdf-chat-candidate').first().click();
    await panel.getByLabel('选材页码').fill('6');
    await click('读取本页材料');
    await panel.locator('.pdf-chat-candidate').filter({hasText:'第 6 页'}).click();
    await reader.screenshot({path:info.outputPath('sources.png')});
    await click('使用所选材料');
    await ask(3);
    expect(requests[2].scope).toBe('custom');
    expect(requests[2].passages.map((x:any)=>x.originalText)).toEqual(['Outlined document page 1.','Outlined document page 6.']);
    await reader.locator('.textLayer').first().evaluate(layer=>{
      const text=[...layer.querySelectorAll('span')].find(el=>el.textContent?.includes('Outlined'))!.firstChild!;
      const range=document.createRange();
      range.setStart(text,0);range.setEnd(text,8);
      getSelection()!.removeAllRanges();getSelection()!.addRange(range);
      document.dispatchEvent(new Event('selectionchange'));
    });
    await expect(panel.locator('#pdf-chat-quote')).toHaveText('Outlined');
    await ask(4);
    expect(requests[3].scope).toBe('selection');
    expect(requests[3].passages.map((x:any)=>x.originalText)).toEqual(['Outlined']);
    await panel.locator('.pi-chat-refs').nth(2).locator('button').last().click();
    await expect(reader.locator('#page-number')).toHaveValue('6');
    await reader.setViewportSize({width:360,height:700});
    await more.click();
    await expect(panel.locator('#pdf-chat-drawer')).toBeVisible();
    expect(await panel.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
    await reader.screenshot({path:info.outputPath('narrow-sources.png')});
  } finally {await context.unroute(endpoint,handler);await reader.close();}
});

test('pages through long local transcripts and protects newer changes in another window',async()=>{
  test.setTimeout(150000);
  const pdf=file(['Archive example on one page.']);
  const a=await context.newPage(),b=await context.newPage(),calls:any[]=[];
  const handler=async(route:Route)=>{
    calls.push(JSON.parse(route.request().postDataJSON().messages[1].content));
    await reply(route,'回答 '+calls.length);
  };
  await context.route(endpoint,handler);
  try {
    const first=await open(a,pdf);
    // Exercise keyboard input in the foreground, as a reader would. A blank
    // companion tab otherwise throttles the debounced preview in Chromium.
    await a.bringToFront();
    for (let i=1;i<=25;i++) {
      await first.locator('textarea').fill('Archive '+i);
      await first.locator('.pi-chat-submit').click();
      await expect(first.locator('.pi-chat-answer')).toHaveCount(i);
    }
    expect(calls.at(-1).history.map((x:any)=>x.question)).toEqual([19,20,21,22,23,24].map(n=>'Archive '+n));
    const second=await open(b,pdf);
    await b.bringToFront();
    await expect(second.locator('.pi-chat-answer')).toHaveCount(12);
    await second.locator('.pi-chat-earlier').click();
    await second.locator('.pi-chat-earlier').click();
    await expect(second.locator('.pi-chat-answer')).toHaveCount(25);
    await expect(second.locator('.pi-chat-answer').first()).toHaveText('回答 1');
    await a.bringToFront();
    await first.locator('#pdf-chat-history').click();
    await first.getByRole('button',{name:'重命名'}).click();
    await first.getByLabel('对话名称').fill('更新后的名称');
    await first.getByRole('button',{name:'保存',exact:true}).click();
    await b.bringToFront();
    await second.locator('#pdf-chat-history').click();
    b.once('dialog',dialog=>void dialog.accept());
    await second.getByRole('button',{name:'删除',exact:true}).click();
    await expect(second.locator('#pdf-chat-notice')).toContainText('其他窗口已更改');
    await b.goto('about:blank');
    const restored=await open(b,pdf);
    await expect(restored.locator('#pdf-chat-title')).toHaveAttribute('title','更新后的名称');
    expect(calls).toHaveLength(25);
  } finally {await context.unroute(endpoint,handler);await a.close();await b.close();}
});

test('shows session-only storage when unavailable and keeps an English narrow reader usable',async({},info)=>{
  const reader=await context.newPage();
  const worker=context.serviceWorkers()[0]!;
  const before=await worker.evaluate(()=> (globalThis as any).chrome.storage.local.get('uiLanguagePreference'));
  const pdf=file(['Private session example.']);
  let count=0;
  const handler=async(route:Route)=>{count++;await reply(route,'Session answer');};
  await context.route(endpoint,handler);
  try {
    await worker.evaluate(()=> (globalThis as any).chrome.storage.local.set({uiLanguagePreference:'en'}));
    await reader.addInitScript(()=>{
      const original=IDBFactory.prototype.open;
      IDBFactory.prototype.open=function(name:string,version?:number) {
        if (name==='pi-pdf-conversations') throw new DOMException('Storage unavailable','SecurityError');
        return original.call(this,name,version);
      };
    });
    await reader.setViewportSize({width:360,height:680});
    let panel=await open(reader,pdf);
    await expect(panel.locator('#pdf-chat-notice')).toContainText('Local history unavailable');
    await panel.locator('#pdf-chat-more').click();
    await expect(panel).toContainText('Custom sources');
    await expect(panel).toContainText('No usable PDF outline');
    await reader.screenshot({path:info.outputPath('english-materials.png')});
    expect(await panel.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
    await panel.locator('#pdf-chat-back').click();
    await panel.locator('textarea').fill('Explain the session.');
    await panel.locator('.pi-chat-submit').click();
    await expect(panel.locator('.pi-chat-answer')).toHaveText('Session answer');
    await reader.goto('about:blank');
    panel=await open(reader,pdf);
    await expect(panel.locator('#pdf-chat-notice')).toContainText('Local history unavailable');
    await expect(panel.locator('.pi-chat-answer')).toHaveCount(0);
    expect(count).toBe(1);
  } finally {
    await context.unroute(endpoint,handler);
    await reader.close();
    await worker.evaluate(async value=>{
      const storage=(globalThis as any).chrome.storage.local;
      await storage.remove('uiLanguagePreference');await storage.set(value);
    },before);
  }
});

test('reader chat isolates page, paper and replacement PDFs, previews locally and rejects imaginary citations',async({},info)=>{
  const reader=await context.newPage(), requests:any[]=[];
  const handler=async(route:Route)=>{
    const body=route.request().postDataJSON();
    requests.push(JSON.parse(body.messages[1].content));
    await reply(route,'模拟回答，返回文中证据。',requests.length===3?['s99']:['s1']);
  };
  await context.route(endpoint,handler);
  try {
    await reader.setViewportSize({width:1300,height:830});
    const panel=await open(reader,file(['First page has a local introduction.', 'Participants were recruited for the experiment.',
      'The prism calibration protocol uses two steps.', 'Confidential appendix is omitted.']));
    const field=panel.locator('textarea:visible'),send=panel.locator('.pi-chat-submit:visible');
    await field.fill('What does this page discuss?');
    await expect(send).toBeEnabled();
    await panel.locator('summary').click();
    await expect(panel.locator('#pdf-chat-more')).toHaveText('第 1 页');
    await expect(panel.locator('.pi-chat-payload')).toContainText('local introduction');
    await expect(panel.locator('.pi-chat-payload')).not.toContainText('calibration');
    expect(requests).toHaveLength(0);
    await send.click();
    await expect(panel.locator('.pi-chat-answer')).toHaveCount(1);
    expect(requests[0].scope).toBe('page');
    expect(requests[0].passages).toHaveLength(1);
    await field.fill('What is the prism calibration protocol?');
    await expect(send).toBeEnabled();
    await send.click();
    await expect(panel.locator('.pi-chat-answer:visible')).toHaveCount(2);
    await expect(panel.locator('.pi-chat-user').first()).toHaveAttribute('title','第 1 页');
    await expect(panel.locator('.pi-chat-user').last()).toHaveAttribute('title','全文');
    expect(requests[1].history).toEqual([]);
    expect(requests[1].passages).toHaveLength(1);
    expect(requests[1].passages[0].label).toBe('第 3 页 · 第 1 段');
    expect(requests[1].passages[0].originalText).toContain('calibration');
    expect(JSON.stringify(requests)).not.toContain('do-not-send');
    expect(JSON.stringify(requests)).not.toContain('Confidential');
    await panel.locator('.pi-chat-refs:visible button').last().click();
    await expect(reader.locator('#page-number')).toHaveValue('3');
    await reader.screenshot({path:info.outputPath('paper.png')});
    await field.fill('quantum teleportation');
    await expect(panel.locator('.pi-chat-status:visible')).toContainText('没有匹配的段落');
    await expect(send).toBeDisabled();
    expect(requests).toHaveLength(2);
    await field.fill('Please explain further.');
    await send.click();
    await expect(panel.locator('.pi-chat-status:visible')).toContainText('引用无效');
    await expect(field).toHaveValue('Please explain further.');
    expect(requests[2].history[0].question).toContain('prism');
    await expect(panel.locator('.pi-chat-answer:visible')).toHaveCount(2);
    await reader.locator('#file-input').setInputFiles(file(['Different document.']));
    await expect(panel).toBeHidden();
    await reader.locator('#pdf-ask').click();
    await expect(panel.locator('.pi-chat-answer')).toHaveCount(0);
    await expect(panel.locator('textarea')).toHaveValue('');
  } finally {await context.unroute(endpoint,handler);await reader.close();}
});

test('locates two local equations on separate pages with no translation request',async({},info)=>{
  test.skip(!process.env.PI_FLOW_REGRESSION_SOURCE,'Local layout sample required');
  const reader=await context.newPage(),requests:any[]=[];
  const handler=async(route:Route)=>{
    const data=JSON.parse(route.request().postDataJSON().messages[1].content);
    requests.push(data);
    await reply(route,'这两条公式的原文可分别查看。',['s1','s2']);
  };
  await context.route(endpoint,handler);
  try {
    await reader.setViewportSize({width:1340,height:850});
    const panel=await open(reader,process.env.PI_FLOW_REGRESSION_SOURCE!);
    await expect(panel.locator('textarea')).toBeFocused();
    await expect(panel.locator('#pdf-chat-scopes')).toBeVisible();
    await expect(panel.locator('.pi-chat-memory')).toHaveCount(0);
    await expect(panel.locator('[data-scope="paper"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(reader.locator('.textLayer span').first()).toBeVisible();
    await panel.locator('#pdf-chat-close').click();
    await expect(panel).toBeHidden();
    await expect(reader.locator('#translate-document')).toBeVisible();
    await reader.screenshot({path:info.outputPath('translation-first.png')});
    await reader.locator('#pdf-ask').click();
    await expect(panel.locator('textarea')).toBeFocused();
    await reader.screenshot({path:info.outputPath('clean-home.png')});
    await panel.locator('textarea:visible').fill('请解释公式（999）');
    await expect(panel.locator('.pi-chat-status:visible')).toContainText('无法唯一定位公式 999',{timeout:20000});
    await expect(panel.locator('.pi-chat-submit:visible')).toBeDisabled();
    await panel.locator('textarea:visible').fill('请对照公式（1）与（10），解释两者的关系。');
    const send=panel.locator('.pi-chat-submit:visible');
    await expect(send).toBeEnabled({timeout:20000});
    await panel.locator('summary:visible').click();
    expect(requests).toHaveLength(0);
    await reader.screenshot({path:info.outputPath('formula-preview.png')});
    await send.click();
    const refs=panel.locator('.pi-chat-refs:visible button');
    await expect(refs).toHaveCount(2);
    expect(requests).toHaveLength(1);
    for (const [i,n] of [1,10].entries()) {
      await expect(refs.nth(i)).toContainText('式（'+n+'）');
      await refs.nth(i).click();
      await expect(reader.locator('#page-number')).toHaveValue(requests[0].passages[i].label.match(/第 (\d+) 页/)[1]);
      await expect(reader.locator('.region-source-highlight').first()).toBeVisible();
    }
    await expect(reader.locator('#page-number')).toHaveValue('5');
    await reader.screenshot({path:info.outputPath('paper-citations.png')});
    await reader.setViewportSize({width:360,height:680});
    await reader.screenshot({path:info.outputPath('narrow.png')});
    await refs.first().click();
    await expect(panel).toBeHidden();
  } finally {await context.unroute(endpoint,handler);await reader.close();}
});
