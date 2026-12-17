import { openWebReadingMore } from './support/translation-controls';
import type { Page, Route } from '@playwright/test';
import {
  ARTICLE_FIXTURE_URL, context, expect, extensionId, installEdgeExtensionHooks,
  page, test, visionRequests, selectElementText,
} from './support/edge-extension-fixture';

installEdgeExtensionHooks({offline:true});
const api = 'https://www.overleaf.com/pi-translator-e2e-api/**';
const panel = '[data-pi-bilingual-translation]';
const host = '#pi-translator-bilingual-page-control';
const bar = () => page.locator(host + ' .bar');
const check = () => bar().locator('.paragraph-check');
const review = () => bar().locator('[data-action="view-obscured"]');
let bridge: Page;
let release: (() => void) | undefined;
let held: Promise<void> | undefined;
const submitted: number[][] = [];
const bodies: string[] = [];

function holdNext() {
  held = new Promise<void>(resolve => { release = resolve; });
}

function entry(text: string) {
  return Number(text.match(/entry (\d+)/i)?.[1] ?? 0);
}

async function reply(route: Route) {
  const request = route.request();
  if (request.method() !== 'POST') return route.fallback();
  const requestBody = request.postDataJSON();
  bodies.push(JSON.stringify(requestBody));
  const content = requestBody.messages.find((m: {role:string}) => m.role === 'user').content;
  if (typeof content !== 'string') return route.fallback();
  const payload = JSON.parse(content);
  const items: Array<{id:string;text:string}> = payload.segments ?? [];
  const ids = items.length ? items.map(item => entry(item.text)) : [entry(payload.text ?? '')];
  submitted.push(ids);
  if (held) {
    const wait = held;
    held = undefined;
    await wait;
  }
  const translate = (text:string) => '条目 ' + entry(text) + ' 记录了不同版本的阅读笔记。';
  const response = {
    translation: translate(payload.text ?? ''),
    segments: items.map(item => ({id:item.id, translation:translate(item.text)})),
    detectedLanguage:'en', warnings:[],
  };
  await route.fulfill({contentType:'application/json', body:JSON.stringify({
    choices:[{message:{content:JSON.stringify(response)}}],
  })});
}

async function message(action = 'start') {
  return bridge.evaluate(async ({url,action}) => {
    const api = (globalThis as any).chrome;
    const tabId = (await api.tabs.query({url}))[0].id;
    return api.runtime.sendMessage(action === 'start'
      ? {type:'START_BILINGUAL_PAGE',payload:{tabId,targetLanguage:'zh-CN'}}
      : {type:'CONTROL_BILINGUAL_PAGE',payload:{tabId,action}});
  }, {url:ARTICLE_FIXTURE_URL,action});
}

test.beforeAll(async () => {
  bridge = await context.newPage();
  await bridge.goto('chrome-extension://' + extensionId + '/popup.html');
  await context.route(api, reply);
});
test.beforeEach(async () => {
  submitted.length = 0;
  bodies.length = 0;
  await page.setViewportSize({width:1120,height:860});
  await page.goto(ARTICLE_FIXTURE_URL);
  await page.bringToFront();
});
test.afterEach(async () => {
  release?.();
  held = undefined;
  release = undefined;
  await message('clear');
  await expect(page.locator(panel)).toHaveCount(0);
  expect(visionRequests).toHaveLength(0);
});

async function rows(ids: number[], variant: 'list' | 'article' = 'list') {
  await page.evaluate(({ids,variant}) => {
    const article = document.querySelector('article')!;
    const root = document.createElement('section');
    if (variant === 'list') root.setAttribute('role','list');
    for (const [index,id] of ids.entries()) {
      const box = document.createElement('div');
      box.id = 'box-' + index;
      if (variant === 'list') {
        box.setAttribute('role','listitem');
        box.setAttribute('aria-posinset', String(id));
        box.setAttribute('aria-setsize', '10000');
      }
      const p = document.createElement('p');
      p.id = 'row-' + index;
      p.textContent = 'Reading entry ' + id + ' records the notes for a separate revision of the same manuscript.';
      box.append(p);
      root.append(box);
    }
    article.replaceChildren(root);
  }, {ids,variant});
}

async function rotate(ids: number[], clone = false) {
  await page.evaluate(({ids,clone}) => {
    for (const [index,id] of ids.entries()) {
      if (!id) continue;
      const node = document.getElementById('box-' + index)!;
      const box = (clone ? node.cloneNode(true) : node) as HTMLElement;
      if (box.hasAttribute('aria-posinset')) box.setAttribute('aria-posinset', String(id));
      const p = box.querySelector('p')!;
      p.firstChild!.nodeValue = 'Reading entry ' + id + ' records the notes for a separate revision of the same manuscript.';
      if (clone) node.replaceWith(box);
    }
  }, {ids,clone});
}

async function start() {
  expect((await message()).ok).toBe(true);
  await expect(bar()).toHaveAttribute('data-phase','complete');
}

async function pairs() {
  return page.locator('article [id^="box-"]').evaluateAll(boxes => boxes.map(box => {
    const p = box.querySelector('p')!;
    const source = Number(p.firstChild?.textContent?.match(/entry (\d+)/i)?.[1]);
    const targets = [...box.querySelectorAll('[data-pi-bilingual-text]')].map(el =>
      Number(el.textContent?.match(/条目 (\d+)/)?.[1] ?? 0));
    return [source,...targets];
  }));
}

const translated = (ids: number[]) => ids.map(id => [id,id]);
const requests = () => submitted.flat().sort((a,b) => a - b);
const result = (index: number) => page.locator('#box-' + index + ' ' + panel);

test('keeps each live result and its controls attached to its own text when six slots rotate', async () => {
  const ids = [101,102,103,104,105,106];
  await rows(ids);
  await start();
  const handles = await page.evaluateHandle(() =>
    [...document.querySelectorAll('[data-pi-bilingual-translation]')]);
  for (const order of [[102,103,104,105,106,101], [106,105,104,103,102,101], ids]) {
    await rotate(order);
    await expect.poll(pairs).toEqual(translated(order));
    expect(await handles.evaluate(nodes => nodes.every(node => node.isConnected))).toBe(true);
    expect(requests()).toEqual(ids);
  }
  await message('display-translation');
  await rotate([121,122,123,124,125,126]);
  await expect(review()).toHaveText('检查 6 段');
  await expect(page.locator('[data-pi-bilingual-source-hidden]')).toHaveCount(0);
  await expect(page.locator(panel)).toHaveCount(0);
  await expect(bar().locator('output')).toContainText('6 段待检查');
  await rotate(ids);
  await expect.poll(pairs).toEqual(translated(ids));
  await expect(page.locator('[data-pi-bilingual-source-hidden]')).toHaveCount(6);
  await expect(review()).toBeHidden();
  expect(requests()).toEqual(ids);
});

test('removes a stale target before paint while unrelated DOM updates keep arriving', async () => {
  const ids = [141,142,143,144,145,146];
  await rows(ids);
  await start();
  await page.evaluate(() => {
    const p = document.querySelector('#row-0')!;
    p.firstChild!.nodeValue = 'Reading entry 147 replaces this record without replacing the node.';
    const clock = document.createElement('span');
    document.querySelector('article')!.append(clock);
    (window as any).ticker = setInterval(() => { clock.textContent = String(performance.now()); },45);
  });
  try {
    const firstPaint = await page.evaluate(() => new Promise<boolean>(resolve =>
      requestAnimationFrame(() => resolve(!document.querySelector('#box-0 [data-pi-bilingual-translation]')))));
    expect(firstPaint).toBe(true);
    await expect(review()).toHaveText('检查 1 段');
    await review().click();
    await expect(check().locator('.check-source')).toContainText('entry 147');
    expect(requests()).toEqual(ids);
    await check().getByRole('button',{ name:'翻译本段', exact:true }).click();
    await expect(result(0)).toContainText('条目 147');
    expect(requests()).toEqual([...ids,147]);
  } finally {
    await page.evaluate(() => clearInterval((window as any).ticker));
  }
});

test('a cloned row cannot steal the original or leave two outputs after a partial redraw', async () => {
  const ids = [151,152,153,154,155,156];
  await rows(ids);
  await start();
  const live = await result(0).elementHandle();
  await page.evaluate(() => {
    const first = document.getElementById('box-0')!;
    const copy = first.cloneNode(true) as HTMLElement;
    copy.id = 'box-6';
    copy.querySelector('p')!.id = 'row-6';
    first.before(copy);
  });
  await expect.poll(pairs).toEqual(translated([151,...ids]));
  expect(await live!.evaluate(el => el.parentElement?.id)).toBe('box-0');
  await rotate([171,172],true);
  await expect(review()).toHaveText('检查 2 段');
  await expect.poll(pairs).toEqual([[151,151],[171],[172],...translated(ids.slice(2))]);
  await rotate([151,152],true);
  await expect.poll(pairs).toEqual(translated([151,...ids]));
  expect(requests()).toEqual(ids);
});

test('an in-flight batch follows its original entries across a swap and drops replaced content', async () => {
  const ids = [181,182,183,184,185,186];
  await rows(ids);
  holdNext();
  await message();
  await expect.poll(() => submitted.length).toBe(1);
  expect(submitted[0]).toEqual([181,182]);
  await rotate([182,181,184,183,186,185]);
  release!();
  await expect.poll(pairs).toEqual(translated([182,181,184,183,186,185]));
  expect(requests()).toEqual(ids);
  await rotate([191]);
  await expect(review()).toHaveText('检查 1 段');
  await review().click();
  holdNext();
  await check().locator('.check-action').click();
  await expect.poll(requests).toEqual([...ids,191]);
  await rotate([192]);
  await expect(review()).toHaveText('检查 1 段');
  release!();
  await expect(bar()).toHaveAttribute('data-phase','complete');
  await review().click();
  await expect(check().locator('.check-source')).toContainText('entry 192');
  await expect(result(0)).toHaveCount(0);
  expect(requests()).toEqual([...ids,191]);
});

test('one stale batch item cannot poison the result of its neighbour or the remaining queue', async () => {
  const ids = [201,202,203,204,205,206];
  await rows(ids);
  holdNext();
  await message();
  await expect.poll(() => submitted.length).toBe(1);
  await rotate([211]);
  release!();
  await expect.poll(pairs).toEqual([[211],...translated(ids.slice(1))]);
  await expect(review()).toHaveText('检查 1 段');
  await expect(bar()).toHaveAttribute('data-phase','complete');
  expect(requests()).toEqual(ids);
});

test('dropping every row for a loading skeleton keeps the prior task but grants no new requests', async () => {
  const ids = [231,232,233,234,235,236];
  await rows(ids);
  await start();
  await page.evaluate(() => {
    const list = document.querySelector('[role=list]')!;
    (window as any).slots = Array.from(list.children);
    list.replaceChildren();
  });
  await expect(page.locator(panel)).toHaveCount(0);
  // Span both empty-document scans and a navigation check.
  await page.waitForTimeout(1040);
  await page.evaluate(() => document.querySelector('[role=list]')!.append(...(window as any).slots));
  await expect.poll(pairs).toEqual(translated(ids));
  expect(requests()).toEqual(ids);
});

test('changing article identity still stops the task even if the same six list slots survive', async () => {
  const ids = [251,252,253,254,255,256];
  await rows(ids);
  await start();
  await page.evaluate(() => {
    const title = document.createElement('h1');
    title.textContent = 'A separate article about a completely different experiment';
    document.querySelector('article')!.prepend(title);
    document.querySelectorAll('article p').forEach((el,i) => {
      el.textContent = 'Reading entry ' + (i + 261) + ' introduces a different example for a new document.';
    });
  });
  await expect(bar()).toHaveAttribute('data-phase','error');
  await expect(page.locator(panel)).toHaveCount(0);
  expect(requests()).toEqual(ids);
});

async function hide(index: number) {
  await result(index).locator('[data-action="more"]').evaluate((button: HTMLButtonElement) => button.click());
  await result(index).locator('[data-action="visibility"]').click();
  await expect(result(index)).toHaveAttribute('data-pi-bilingual-hidden','');
}

async function retained() {
  return bridge.evaluate(async () => {
    const data = await (globalThis as any).chrome.storage.local.get('bilingualPageRetainedV1');
    const record = data.bilingualPageRetainedV1?.[0];
    return {
      stored: record?.blocks?.length ?? 0,
      hidden: record?.blocks?.filter((block: {hidden:boolean}) => block.hidden).length ?? 0,
      original: JSON.stringify(record ?? {}).includes('Reading entry'),
    };
  });
}

test('keeps hidden and retained rows after scrolling away and does not replay reviews on reload', async () => {
  const ids = [311,312,313,314,315,316];
  await rows(ids);
  await start();
  await hide(0);
  expect((await message('enable-retention')).ok).toBe(true);
  await expect.poll(retained).toEqual({stored:6,hidden:1,original:false});
  await rotate([321,322]);
  await expect(review()).toHaveText('检查 2 段');
  // Flush a block save immediately instead of relying on a debounced state write.
  await hide(3);
  await expect.poll(retained,{timeout:3500}).toEqual({stored:6,hidden:2,original:false});
  const source = await page.evaluate(() => {
    const list = document.querySelector('[role=list]')!.cloneNode(true) as Element;
    list.querySelectorAll('[data-pi-bilingual-translation]').forEach(panel => panel.remove());
    return list.outerHTML;
  });
  const serve = (route:Route) => route.fulfill({contentType:'text/html; charset=utf-8',
    body:'<!DOCTYPE html><title>Pi Translator Bilingual Article</title><main><article>' + source + '</article></main>'});
  await page.route(ARTICLE_FIXTURE_URL,serve);
  try {
    await bridge.evaluate(() => (globalThis as any).chrome.storage.session.remove([
      'translationCacheByTab','bilingualPageSessionsByTabV1',
    ]));
    await page.reload();
    await bridge.evaluate(async url => {
      const api = (globalThis as any).chrome;
      const tabId = (await api.tabs.query({url}))[0].id;
      return api.runtime.sendMessage({type:'GET_BILINGUAL_PAGE_STATE',payload:{tabId}});
    },ARTICLE_FIXTURE_URL);
    await expect(review()).toHaveText('检查 2 段');
    await expect(result(3)).toHaveAttribute('data-pi-bilingual-hidden','');
    await rotate(ids);
    await expect.poll(pairs).toEqual(translated(ids));
    await expect(result(0)).toHaveAttribute('data-pi-bilingual-hidden','');
    await expect(result(3)).toHaveAttribute('data-pi-bilingual-hidden','');
    expect(requests()).toEqual(ids);
  } finally {
    await page.unroute(ARTICLE_FIXTURE_URL,serve);
  }
});

test('a manual hide moves with a row and cannot make another copy visible', async () => {
  const ids = [331,332,333,334,335,336];
  await rows(ids);
  await start();
  await hide(0);
  await rotate([332,331]);
  await expect.poll(pairs).toEqual(translated([332,331,333,334,335,336]));
  await expect(result(1)).toHaveAttribute('data-pi-bilingual-hidden','');
  await rotate([0,342]);
  await expect(review()).toHaveText('检查 1 段');
  await rotate([0,331]);
  await expect(result(1)).toHaveAttribute('data-pi-bilingual-hidden','');
  await page.evaluate(() => {
    const first = document.getElementById('box-1')!;
    const copy = first.cloneNode(true) as HTMLElement;
    copy.id = 'box-6';
    copy.querySelector('p')!.id = 'row-6';
    first.after(copy);
  });
  await expect(review()).toHaveText('检查 1 段');
  await expect(result(6)).toHaveCount(0);
  await expect(result(1)).toHaveAttribute('data-pi-bilingual-hidden','');
  expect(requests()).toEqual(ids);
});

test('browser sidebar opens the changed row and its action follows the original through another swap', async ({},info) => {
  const ids = [351,352,353,354,355,356];
  await rows(ids);
  await start();
  const side = await context.newPage();
  try {
    await side.setViewportSize({width:348,height:740});
    await side.goto('chrome-extension://' + extensionId + '/sidepanel.html');
    await page.bringToFront();
    await side.reload();
    const status = side.locator('#bilingual-page-status');
    await expect(status).toContainText('已完成 6/6');
    await rotate([361,362]);
    await expect(status).toHaveText('已译 4 段 · 2 段待检查');
    const shortcut = status.getByRole('button',{name:'2 段待检查'});
    await shortcut.focus();
    await shortcut.press('Enter');
    await expect(check().locator('.check-source')).toContainText('entry 361');
    await check().locator('.check-close').click();
    await openWebReadingMore(side);
    await side.locator('#bilingual-page-inspect').click();
    await expect(check().locator('.check-source')).toContainText('entry 361');
    await rotate([362,361]);
    await expect(check().locator('.check-source')).toContainText('entry 361');
    await expect.poll(pairs).toEqual([[362],[361],...translated(ids.slice(2))]);
    await side.screenshot({path:info.outputPath('sidebar-changed.png')});
    await expect(check().locator('.check-source')).toContainText('entry 361');
    expect(requests()).toEqual(ids);
    await check().locator('.check-action').click();
    await expect(result(1)).toContainText('条目 361');
    await expect(status).toHaveText('已译 5 段 · 1 段待检查');
    await expect(result(0)).toHaveCount(0);
    expect(requests()).toEqual([...ids,361]);
    expect(bodies.at(-1)).not.toContain('entry 362');
  } finally {
    await side.close();
  }
});

test('selection, page sidebar and a pending correction stay separate when all rows change', async ({},info) => {
  const ids = [371,372,373,374,375,376];
  await rows(ids);
  const previous = await bridge.evaluate(async url => {
    const api = (globalThis as any).chrome;
    const {extensionSettings} = await api.storage.local.get('extensionSettings');
    await api.storage.local.set({extensionSettings:{
      ...extensionSettings, generalPageMode:'allowlist', siteAllowlist:['www.overleaf.com'],
      paragraphShortcut:'alt', sidebarMode:'floating',
    }});
    const [tab] = await api.tabs.query({url});
    await api.scripting.executeScript({target:{tabId:tab.id},files:['content-scripts/general.js']});
    return extensionSettings;
  },ARTICLE_FIXTURE_URL);
  try {
    await start();
    await rotate([381,382,383,384,385,386]);
    await expect(review()).toHaveText('检查 6 段');
    await selectElementText('#row-0');
    const overlay = page.locator('#tex-selection-translator-root');
    await overlay.locator('.trigger').click();
    await expect(overlay.locator('.result-footer')).toBeVisible();
    const count = submitted.length;
    const more = overlay.locator('details.more > summary');
    const inspect = overlay.getByRole('button',{name:'检查段落',exact:true});
    await more.click();
    await inspect.click();
    await expect(check().locator('.check-source')).toContainText('entry 381');
    await check().locator('.check-close').click();
    await overlay.getByTitle('在页面侧栏中显示').click();
    await expect(overlay).toHaveAttribute('data-pi-view','sidebar');
    await more.click();
    await inspect.click();
    await expect(check().locator('.check-source')).toContainText('entry 381');
    await check().locator('.check-close').click();
    await more.click();
    await overlay.locator('.correction-action').click();
    const draft = overlay.locator('.correction-text-part').first();
    await draft.fill('尚未保存的修改');
    await rotate([391,392,393,394,395,396]);
    await review().click();
    await expect(check().locator('.check-source')).toContainText('entry 391');
    await draft.press('End');
    await draft.press('a');
    await expect(draft).toHaveValue('尚未保存的修改a');
    expect(submitted.length).toBe(count);
    await page.screenshot({path:info.outputPath('sidebar-draft.png')});
  } finally {
    await bridge.evaluate(async extensionSettings => {
      await (globalThis as any).chrome.storage.local.set({extensionSettings});
    },previous);
  }
});

test('queued data becomes private or editable before dispatch and cannot be included in neighbouring requests', async () => {
  const ids = [401,402,403,404,405,406];
  await rows(ids);
  holdNext();
  await message();
  await expect.poll(() => submitted.length).toBe(1);
  await page.evaluate(() => {
    document.getElementById('box-2')!.dataset.private = 'true';
    document.getElementById('row-3')!.setAttribute('role','textbox');
    const editor = document.getElementById('row-4')!;
    editor.contentEditable = 'true';
    editor.textContent = 'Reading entry 407 contains an unsaved correction to an unpublished paper.';
  });
  release!();
  await expect(bar()).toHaveAttribute('data-phase','complete');
  await expect.poll(pairs).toEqual([[401,401],[402,402],[403],[404],[407],[406,406]]);
  expect(requests()).toEqual([401,402,406]);
  expect(bodies.join(' ')).not.toMatch(/entry 40[3457]|unsaved correction/);
  await expect(page.locator('#row-4')).toContainText('unsaved correction');
  await expect(review()).toBeHidden();
});

test('an extra row cloned while a batch is pending inherits one verified answer without another request', async () => {
  const ids = [421,422,423,424,425,426];
  await rows(ids);
  holdNext();
  await message();
  await expect.poll(() => submitted.length).toBe(1);
  await page.evaluate(() => {
    const first = document.getElementById('box-0')!;
    const copy = first.cloneNode(true) as HTMLElement;
    copy.id = 'box-6';
    copy.querySelector('p')!.id = 'row-6';
    first.after(copy);
  });
  // Wait beyond the discovery debounce, not until the reply has filled the row.
  await expect(bar().locator('output')).toContainText('共发现 7');
  release!();
  await expect.poll(pairs,{timeout:3500}).toEqual(translated([421,...ids]));
  await expect(review()).toBeHidden();
  expect(requests()).toEqual(ids);
});

test('a still pending list entry returns to its old slot before the original batch finishes', async () => {
  const ids = [431,432,433,434,435,436];
  await rows(ids);
  holdNext();
  await message();
  await expect.poll(() => submitted.length).toBe(1);
  await rotate([441]);
  await expect(review()).toHaveText('检查 1 段');
  await rotate([431]);
  await expect(review()).toBeHidden({timeout:3500});
  release!();
  await expect.poll(pairs).toEqual(translated(ids));
  expect(requests()).toEqual(ids);
});

test('a visible action on a recycled slot cannot send an unsaved draft or follow a stale shortcut', async () => {
  const ids = [451,452,453,454,455,456];
  await rows(ids);
  await start();
  await rotate([461]);
  await expect(review()).toHaveText('检查 1 段');
  await review().click();
  await expect(check().locator('.check-source')).toContainText('entry 461');
  await page.evaluate(() => {
    const p = document.getElementById('row-0')!;
    p.setAttribute('contenteditable','true');
    p.textContent = 'Reading entry 462 includes an unsaved note which must stay in the editor.';
    const box = document.getElementById('pi-translator-bilingual-page-control')!.shadowRoot!;
    box.querySelector<HTMLButtonElement>('.check-action')!.click();
  });
  await expect(review()).toBeHidden();
  await expect(page.locator('#row-0')).toHaveText(/unsaved note/);
  expect(requests()).toEqual(ids);
});

test('a re-rendered article with no list metadata reuses moved prose and checks only the changed row', async () => {
  const ids = [471,472,473,474,475,476];
  await rows(ids,'article');
  await start();
  await page.evaluate(() => {
    const input = document.createElement('textarea');
    input.id = 'unsaved';
    input.value = 'Unsubmitted annotation';
    document.querySelector('article')!.append(input);
    input.focus(); input.setSelectionRange(2,7,'backward');
  });
  await rotate([473,482,471],true);
  await expect(review()).toHaveText('检查 1 段');
  await expect.poll(pairs).toEqual([[473,473],[482],[471,471],...translated(ids.slice(3))]);
  expect(await page.evaluate(() => {
    const input = document.querySelector<HTMLTextAreaElement>('#unsaved')!;
    return [input === document.activeElement, input.value,input.selectionStart,input.selectionEnd,input.selectionDirection];
  })).toEqual([true,'Unsubmitted annotation',2,7,'backward']);
  await rotate(ids,true);
  await expect.poll(pairs).toEqual(translated(ids));
  expect(requests()).toEqual(ids);
});

test('scrolls an actual 10,000-entry list in eight slots without losing the reader position or selection', async () => {
  const ids = [501,502,503,504,505,506,507,508];
  await rows(ids);
  await page.evaluate(() => {
    const list = document.querySelector<HTMLElement>('[role=list]')!;
    list.id = 'feed';
    list.style.cssText = 'overflow-y:auto;overflow-anchor:none;position:relative;height:492px';
    const track = document.createElement('div');
    track.style.height = '1640000px';
    const boxes = Array.from(list.children) as HTMLElement[];
    list.append(track);
    for (const [i,box] of boxes.entries()) {
      box.style.cssText = 'position:absolute;inset-inline:0;height:164px;top:' + (164*i) + 'px';
    }
    list.addEventListener('scroll', () => {
      const base = Math.min(9992,Math.floor(list.scrollTop / 164));
      boxes.forEach((box,i) => {
        const id = 501 + base + i;
        box.setAttribute('aria-posinset',String(id));
        box.style.top = ((base + i)*164) + 'px';
        box.querySelector('p')!.firstChild!.nodeValue =
          'Reading entry ' + id + ' records the notes for a separate revision of the same manuscript.';
      });
    });
  });
  await start();
  const feed = page.locator('#feed');
  // Scroll over the translated text itself. The geometric centre of a large
  // nested scroller is not a stable wheel target in a reused headless tab.
  const target = result(1).locator('[data-pi-bilingual-text]');
  await target.hover({position:{x:32,y:9}});
  await expect.poll(() => target.evaluate(node => node.matches(':hover'))).toBe(true);
  await page.mouse.wheel(0,328);
  await expect.poll(() => feed.evaluate(el => el.scrollTop)).toBe(328);
  await expect.poll(pairs).toEqual([...translated(ids.slice(2)),[509],[510]]);
  await expect(review()).toHaveText('检查 2 段');
  await feed.evaluate(el => {el.scrollTop = 164*5100;});
  await expect(review()).toHaveText('检查 8 段');
  await expect(page.locator(panel)).toHaveCount(0);
  await review().click();
  await expect(check().locator('.check-source')).toContainText('entry 5601');
  await check().locator('.check-action').click();
  await expect(result(0)).toContainText('条目 5601');
  await expect.poll(() => feed.evaluate(el => el.scrollTop)).toBe(164*5100);
  await feed.evaluate(el => {el.scrollTop = 0;});
  await expect.poll(pairs).toEqual(translated(ids));
  await feed.evaluate(el => {el.scrollTop = 164*5100;});
  await expect(result(0)).toContainText('条目 5601');
  await expect(review()).toHaveText('检查 7 段');
  expect(requests()).toEqual([...ids,5601]);
  await page.evaluate(() => {
    const p = document.getElementById('row-0')!;
    getSelection()!.setBaseAndExtent(p.firstChild!,13,p.firstChild!,2);
  });
  await rotate([0,5603,5602]);
  await expect.poll(pairs).toEqual([[5601,5601],[5603],[5602],[5604],[5605],[5606],[5607],[5608]]);
  expect(await page.evaluate(() => [getSelection()!.anchorOffset,getSelection()!.focusOffset])).toEqual([13,2]);
  expect(await feed.evaluate(el => el.scrollTop)).toBe(164*5100);
  expect(requests()).toEqual([...ids,5601]);
});

test('does not extend the recycled list rule to an independent infinite article continuation', async () => {
  const ids = [611,612,613,614,615,616];
  await rows(ids);
  await start();
  await rotate([621]);
  await expect(review()).toHaveText('检查 1 段');
  await page.evaluate(() => {
    const more = document.createElement('p');
    more.id = 'more';
    more.textContent = 'Reading entry 623 adds a separate paragraph to the ongoing whole-page translation.';
    document.querySelector('article')!.append(more);
  });
  await expect(page.locator('#more + ' + panel)).toContainText('条目 623');
  await expect(review()).toHaveText('检查 1 段');
  expect(requests()).toEqual([...ids,623]);
});

test('a new copy inserted before a hidden row cannot take its retained occurrence on reload', async () => {
  const ids = [641,642,643,644,645,646];
  await rows(ids);
  await start();
  await hide(0);
  await message('enable-retention');
  await page.evaluate(() => {
    const owner = document.querySelector('#box-0')!;
    const copy = owner.cloneNode(true) as HTMLElement;
    copy.id = 'box-6';
    copy.querySelector('p')!.id = 'row-6';
    owner.before(copy);
  });
  await expect(review()).toHaveText('检查 1 段');
  await expect(result(0)).toHaveAttribute('data-pi-bilingual-hidden','');
  await expect(result(6)).toHaveCount(0);
  const saved = () => bridge.evaluate(async () => {
    const {bilingualPageRetainedV1} = await (globalThis as any).chrome.storage.local.get('bilingualPageRetainedV1');
    const session = bilingualPageRetainedV1?.[0];
    const [first,second] = session?.documentSignatures ?? [];
    const hidden = session?.blocks.find((block:{hidden:boolean}) => block.hidden);
    return [session?.reviewSignatures?.includes(first),hidden?.signature === second,session?.blocks.length];
  });
  await expect.poll(saved,{timeout:2400}).toEqual([true,true,6]);
  expect(requests()).toEqual(ids);
});

function windowHtml(ids:number[], offset = 0) {
  return ids.map((id,i) => '<div id="box-' + (i+offset) + '" role="listitem" aria-posinset="' + id +
    '" aria-setsize="10000"><p id="row-' + (i+offset) + '">Reading entry ' + id +
    ' records the notes for a separate revision of the same manuscript.</p></div>').join('');
}

async function identifiedWindow(ids:number[]) {
  await rows(ids);
  await page.evaluate(() => {
    document.querySelector('article')!.id = 'paper-list';
    const list = document.querySelector('[role=list]')!;
    list.id = 'results';
    list.setAttribute('aria-label','Reading notes');
  });
}

async function replaceWindow(ids:number[]) {
  await page.evaluate(html => {
    const root = document.querySelector('article')!;
    root.innerHTML = '<section id="results" role="list" aria-label="Reading notes">' + html + '</section>';
    root.removeAttribute('aria-busy');
  },windowHtml(ids));
}

test('a named list remounts with little overlap and recovers translated rows after a long skeleton',async () => {
  const ids = [701,702,703,704,705,706];
  await identifiedWindow(ids);
  await start();
  await hide(2);
  await replaceWindow([706,711,712,713,714,715]);
  await expect(review()).toHaveText('检查 5 段');
  await expect.poll(pairs).toEqual([[706,706],[711],[712],[713],[714],[715]]);
  await page.locator('article').evaluate(art => {
    art.setAttribute('aria-busy','true');
    art.replaceChildren(document.createElement('span'));
  });
  await expect(bar().locator('output')).toHaveText('等待正文加载');
  await page.waitForTimeout(1050);
  await expect(bar().locator('output')).toHaveText('等待正文加载');
  await replaceWindow(ids);
  await expect.poll(pairs).toEqual(translated(ids));
  await expect(result(2)).toHaveAttribute('data-pi-bilingual-hidden','');
  await expect(review()).toBeHidden();
  expect(requests()).toEqual(ids);
});

test('a remounted article cannot paint an old result at a newly occupied position',async () => {
  const ids = [721,722,723,724,725,726];
  await identifiedWindow(ids);
  await start();
  const firstFrame = await page.evaluate(() => new Promise<unknown>(resolve => requestAnimationFrame(() => {
    const art = document.querySelector('article')!;
    const copy = art.cloneNode(true) as HTMLElement;
    copy.querySelector('p')!.firstChild!.nodeValue =
      'Reading entry 729 describes a different manuscript in this new revision.';
    art.replaceWith(copy);
    requestAnimationFrame(() => resolve({
      stale:!!copy.querySelector('#box-0 [data-pi-bilingual-translation]'),
      kept:copy.querySelectorAll('[data-pi-bilingual-translation]').length,
    }));
  })));
  expect(firstFrame).toEqual({stale:false,kept:5});
  await expect(review()).toHaveText('检查 1 段');
  await expect.poll(pairs).toEqual([[729],...translated(ids.slice(1))]);
  expect(requests()).toEqual(ids);
});

test('reusing a list id after a loading screen cannot override an article change',async () => {
  const ids = [741,742,743,744,745,746];
  await identifiedWindow(ids);
  await start();
  await page.locator('article').evaluate(art => art.replaceChildren());
  await expect(bar().locator('output')).toHaveText('等待正文加载');
  await page.locator('article').evaluate((art,html) => {
    art.innerHTML = '<h1>An unrelated paper about cell types and their functions</h1>' +
      '<section id="results" role="list" aria-label="Reading notes">' + html + '</section>';
  },windowHtml(ids));
  await expect(bar()).toHaveAttribute('data-phase','error');
  await expect(page.locator(panel)).toHaveCount(0);
  expect(requests()).toEqual(ids);
});

test('a disclosure first mounted after translation shares its pending status with the browser sidebar',async () => {
  const ids = [761,762,763,764,765,766];
  await rows(ids);
  await start();
  const side = await context.newPage();
  try {
    await side.setViewportSize({width:342,height:680});
    await side.goto('chrome-extension://' + extensionId + '/sidepanel.html');
    await page.bringToFront();
    await side.reload();
    const status = side.locator('#bilingual-page-status');
    await expect(status).toContainText('已完成 6/6');
    await page.evaluate(html => {
      const style = document.createElement('style');
      style.textContent = '.pending-slot{display:none}';
      document.head.append(style);
      document.querySelector('article')!.insertAdjacentHTML('beforeend',
        '<section id="lazy" class="pending-slot">' + html +
        '<textarea>Unsubmitted reader notes.</textarea><p data-private="true">Reading entry 799 is a private note.</p></section>');
    },windowHtml([762,771],6));
    await page.waitForTimeout(440);
    const lazy = page.locator('#lazy');
    await lazy.evaluate(el => el.classList.remove('pending-slot'));
    await expect(result(6)).toContainText('条目 762');
    await expect(status).toHaveText('已译 7 段 · 1 段待检查');
    await expect(review()).toHaveText('检查 1 段');
    await status.getByRole('button',{name:'1 段待检查'}).press('Enter');
    await expect(check().locator('.check-source')).toContainText('entry 771');
    await lazy.evaluate(el => el.classList.add('pending-slot'));
    await expect(review()).toBeHidden();
    await expect(status).toContainText('已完成 7/7');
    await lazy.evaluate(el => el.classList.remove('pending-slot'));
    await expect(review()).toHaveText('检查 1 段');
    await expect(status.getByRole('button',{name:'1 段待检查'})).toBeVisible();
    await expect(lazy.locator('textarea')).toHaveValue('Unsubmitted reader notes.');
    await page.locator('#box-7').evaluate(el => el.remove());
    await expect(review()).toBeHidden();
    await expect(status).toContainText('已完成 7/7');
    await expect(lazy.locator('textarea')).toHaveValue('Unsubmitted reader notes.');
    expect(requests()).toEqual(ids);
  } finally {
    await side.close();
  }
});

test('a busy fragment cannot be sent until it is complete and the reader chooses it',async () => {
  const ids = [801,802,803,804,805,806];
  await rows(ids);
  await start();
  await page.locator('article').evaluate(art => art.insertAdjacentHTML('beforeend',
    '<section id="box-6" aria-busy="true"><p></p></section>'));
  const paragraph = page.locator('#box-6 p');
  for (const part of ['Reading entry 810 summarises the earliest findings',' in a manuscript.']) {
    await paragraph.evaluate((p,text) => p.append(text),part);
    await page.waitForTimeout(400);
    expect(requests()).toEqual(ids);
    await expect(result(6)).toHaveCount(0);
    await expect(review()).toBeHidden();
  }
  await page.locator('#box-6').evaluate(el => el.setAttribute('aria-busy','false'));
  await expect(review()).toHaveText('检查 1 段');
  await review().click();
  await expect(check().locator('.check-source')).toHaveText('Reading entry 810 summarises the earliest findings in a manuscript.');
  expect(requests()).toEqual(ids);
  await check().locator('.check-action').click();
  await expect(result(6)).toContainText('条目 810');
  expect(requests()).toEqual([...ids,810]);
  expect(bodies.at(-1)).toContain('earliest findings in a manuscript.');
});

test('a new group of identical records shares one explicit request, even during a delayed reply',async () => {
  const ids = [821,822,823,824,825,826];
  await rows(ids);
  await start();
  const copies = Array(6).fill(831);
  await page.locator('[role=list]').evaluate((list,html) => list.insertAdjacentHTML('beforeend',html),windowHtml(copies,6));
  await expect(review()).toHaveText('检查 6 段');
  expect(requests()).toEqual(ids);
  await review().click();
  holdNext();
  await check().getByRole('button',{name:'翻译本段'}).click();
  await expect.poll(requests).toEqual([...ids,831]);
  await review().click();
  await expect(check().locator('.check-action')).toBeHidden();
  release!();
  await expect.poll(pairs).toEqual(translated([...ids,...copies]));
  await expect(review()).toBeHidden();
  expect(requests()).toEqual([...ids,831]);
});

test('moving the original nodes between slots keeps each result present by the next frame',async () => {
  const ids = [841,842,843,844,845,846];
  await rows(ids);
  await start();
  const readings = await page.evaluate(async () => {
    const boxes = [...document.querySelectorAll('article [id^="box-"]')];
    const panes = boxes.map(el => el.querySelector('[data-pi-bilingual-translation]'));
    const problems: number[] = [];
    for (let iteration=0;iteration<12;iteration++) {
      await new Promise<void>(resolve => requestAnimationFrame(() => {
        const ps = boxes.map(el => el.querySelector('p')!);
        boxes.forEach((box,i) => box.prepend(ps[(i+1)%boxes.length]!));
        requestAnimationFrame(() => {
          boxes.forEach((box,i) => {
            const outputs = box.querySelectorAll('[data-pi-bilingual-translation]');
            if (outputs.length !== 1 || outputs[0] !== panes[(iteration+1+i)%boxes.length]) problems.push(iteration);
          });
          resolve();
        });
      }));
    }
    return problems;
  });
  expect(readings).toEqual([]);
  await expect.poll(pairs).toEqual(translated(ids));
  expect(requests()).toEqual(ids);
});

test('restores an exact offscreen passage with a link and leaves the site markup untouched',async () => {
  const ids = [861,862,863,864,865,866];
  await rows(ids);
  const linked = 'Reading entry 862 records the <a href="#n">notes for a separate revision</a> of the same manuscript.';
  const row = page.locator('#row-1');
  await row.evaluate((el,html) => { el.innerHTML=html; },linked);
  await start();
  await row.evaluate(el => { el.textContent='Reading entry 871 describes a new experiment on another page.'; });
  await expect(review()).toHaveText('检查 1 段');
  await row.evaluate((el,html) => { el.innerHTML=html; },linked);
  await expect.poll(pairs).toEqual(translated(ids));
  await expect(row.locator('a')).toHaveAttribute('href','#n');
  expect(requests()).toEqual(ids);
});

test('an explicit start during loading waits for a complete page without translating its skeleton',async () => {
  const ids = [901,902,903,904,905,906];
  await identifiedWindow(ids);
  const article = page.locator('article');
  await article.evaluate(el => el.setAttribute('aria-busy','true'));
  await start();
  await expect(bar().locator('output')).toHaveText('等待正文加载');
  await rotate([907,908]);
  await article.evaluate(el => el.removeAttribute('aria-busy'));
  await expect(review()).toHaveText('检查 6 段');
  await review().click();
  await expect(check().locator('.check-source')).toContainText('entry 907');
  expect(requests()).toEqual([]);
  await check().locator('.check-action').click();
  await expect(result(0)).toContainText('条目 907');
  await expect(review()).toHaveText('检查 5 段');
  expect(requests()).toEqual([907]);
  expect(bodies.join(' ')).not.toMatch(/entry 90[128]/);
});

test('clearing a waiting page prevents late data from reviving translation or the review control',async () => {
  const ids = [911,912,913,914,915,916];
  await identifiedWindow(ids);
  await page.locator('article').evaluate(el => el.setAttribute('aria-busy','true'));
  await start();
  await expect(bar().locator('output')).toHaveText('等待正文加载');
  await message('clear');
  await replaceWindow(ids);
  await page.waitForTimeout(830);
  await expect(page.locator(panel)).toHaveCount(0);
  await expect(review()).toBeHidden();
  expect(requests()).toEqual([]);
});

test('a loading shell cannot clear the tab session or overwrite saved results before the text arrives',async () => {
  const ids = [921,922,923,924,925,926];
  await identifiedWindow(ids);
  await start();
  await hide(1);
  await message('enable-retention');
  await expect.poll(retained).toEqual({stored:6,hidden:1,original:false});
  const sessionSize = () => bridge.evaluate(async url => {
    const c = (globalThis as any).chrome;
    const tabId = (await c.tabs.query({url}))[0].id;
    const data = await c.storage.session.get('bilingualPageSessionsByTabV1');
    return data.bilingualPageSessionsByTabV1?.[String(tabId)]?.[0]?.blocks?.length ?? 0;
  },ARTICLE_FIXTURE_URL);
  await expect.poll(sessionSize).toBe(6);
  const serve = (route:Route) => route.fulfill({contentType:'text/html; charset=utf-8',
    body:'<!DOCTYPE html><title>Pi Translator Bilingual Article</title><main><article id="paper-list" aria-busy="true"></article></main>'});
  await page.route(ARTICLE_FIXTURE_URL,serve);
  try {
    await page.reload();
    await bridge.evaluate(async url => {
      const api = (globalThis as any).chrome;
      const tabId = (await api.tabs.query({url}))[0].id;
      return api.runtime.sendMessage({type:'GET_BILINGUAL_PAGE_STATE',payload:{tabId}});
    },ARTICLE_FIXTURE_URL);
    await expect(bar().locator('output')).toHaveText('等待正文加载');
    expect(await sessionSize()).toBe(6);
    expect(await retained()).toEqual({stored:6,hidden:1,original:false});
    // The DOM is present but the site has not made the article readable yet.
    await page.locator('article').evaluate((el,html) => {
      el.innerHTML = '<section id="results" style="display:none" role="list" aria-label="Reading notes">' + html + '</section>';
      el.removeAttribute('aria-busy');
    },windowHtml([921,922,923,924,925,928]));
    await page.waitForTimeout(640);
    await expect(bar().locator('output')).toHaveText('等待正文加载');
    expect(await sessionSize()).toBe(6);
    await page.locator('#results').evaluate(el => el.style.removeProperty('display'));
    await expect.poll(pairs).toEqual([...translated(ids.slice(0,5)),[928]]);
    await expect(result(1)).toHaveAttribute('data-pi-bilingual-hidden','');
    await expect(review()).toHaveText('检查 1 段');
    await replaceWindow(ids);
    await expect.poll(pairs).toEqual(translated(ids));
    await expect.poll(retained).toEqual({stored:6,hidden:1,original:false});
    expect(requests()).toEqual(ids);
  } finally {
    await page.unroute(ARTICLE_FIXTURE_URL,serve);
  }
});

test('remounting a pending disclosure does not grant permission to translate the replacement',async () => {
  const ids = [931,932,933,934,935,936];
  await rows(ids);
  await start();
  await page.locator('article').evaluate((art,html) => art.insertAdjacentHTML('beforeend',
    '<section hidden id="late">' + html + '</section>'),windowHtml([939],6));
  const section = page.locator('#late');
  await section.evaluate(el => el.removeAttribute('hidden'));
  await expect(review()).toHaveText('检查 1 段');
  await section.evaluate(el => el.replaceWith(el.cloneNode(true)));
  await page.waitForTimeout(550);
  await expect(review()).toHaveText('检查 1 段');
  await review().click();
  await expect(check().locator('.check-source')).toContainText('entry 939');
  await expect(result(6)).toHaveCount(0);
  expect(requests()).toEqual(ids);
});

test('only the two exact outstanding results follow a returning named window',async () => {
  const ids = [941,942,943,944,945,946];
  await identifiedWindow(ids);
  holdNext();
  await message();
  await expect.poll(requests).toEqual([941,942]);
  await page.locator('#results').evaluate(list => list.remove());
  await expect(bar().locator('output')).toHaveText('等待正文加载');
  await replaceWindow(ids);
  await expect(page.locator('#row-0')).toHaveText(/entry 941/);
  await expect(review()).toHaveText('检查 4 段');
  release!();
  await expect.poll(pairs).toEqual([[941,941],[942,942],[943],[944],[945],[946]]);
  await expect(review()).toHaveText('检查 4 段');
  expect(requests()).toEqual([941,942]);
});

test('leaving edit mode never submits a drafted paragraph as new infinite-scroll content',async () => {
  const ids = [951,952,953,954,955,956];
  await rows(ids);
  await start();
  const draft = 'Reading entry 959 contains an unpublished draft to review before sending.';
  await page.locator('article').evaluate((article,text) => {
    const el = document.createElement('p');
    el.id = 'draft';
    el.contentEditable = 'true';
    el.textContent = text;
    article.append(el);
  },draft);
  await page.waitForTimeout(415);
  await page.locator('#draft').evaluate(el => el.removeAttribute('contenteditable'));
  await expect(review()).toHaveText('检查 1 段');
  expect(requests()).toEqual(ids);
  expect(bodies.join('')).not.toContain('unpublished draft');
  await expect(page.locator('#draft')).toHaveText(draft);
});

test('newly opened identical paragraphs cannot start another request while waiting',async () => {
  const ids = [971,972,973,974,975,976];
  await rows(ids);
  await start();
  await page.locator('article').evaluate((article,html) => article.insertAdjacentHTML('beforeend',
    '<section hidden id="extra">' + html + '</section>'),windowHtml([979,979],6));
  await page.waitForTimeout(415);
  await page.locator('#extra').evaluate(el => el.removeAttribute('hidden'));
  await expect(review()).toHaveText('检查 2 段');
  expect(requests()).toEqual(ids);
  await review().click();
  holdNext();
  await check().getByRole('button',{name:'翻译本段'}).click();
  await expect.poll(requests).toEqual([...ids,979]);
  await review().click();
  await expect(check().locator('.check-action')).toBeHidden();
  release!();
  await expect.poll(pairs).toEqual(translated([...ids,979,979]));
  await expect(review()).toBeHidden();
  expect(requests()).toEqual([...ids,979]);
});

test('clearing busy before any rows arrive keeps listening for the real article',async () => {
  const ids = [981,982,983,984,985,986];
  await identifiedWindow(ids);
  const article = page.locator('article');
  await article.evaluate(el => {
    el.replaceChildren();
    el.setAttribute('aria-busy','true');
  });
  await start();
  await article.evaluate(el => el.removeAttribute('aria-busy'));
  await page.waitForTimeout(630);
  await expect(bar().locator('output')).toHaveText('等待正文加载');
  await article.evaluate(el => {
    el.innerHTML = '<section id="results" role="list">' + '<p></p>'.repeat(6) + '</section>';
  });
  await page.waitForTimeout(630);
  await expect(bar().locator('output')).toHaveText('等待正文加载');
  await article.locator('p').evaluateAll((nodes,ids) => nodes.forEach((node,i) => {
    node.textContent = 'Reading entry ' + ids[i] + ' records the notes for a separate revision of the same manuscript.';
  }),ids);
  await expect(review()).toHaveText('检查 6 段');
  expect(requests()).toEqual([]);
});
