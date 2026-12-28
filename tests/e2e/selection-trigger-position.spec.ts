import { ARTICLE_FIXTURE_URL, context, expect, extensionId, installEdgeExtensionHooks, page, selectElementText, test, textRequests } from './support/edge-extension-fixture';

installEdgeExtensionHooks({offline:true});
test.beforeAll(async () => {
  await context.serviceWorkers()[0]!.evaluate(async () => {
    const local = (globalThis as any).chrome.storage.local;
    const {extensionSettings} = await local.get('extensionSettings');
    await local.set({extensionSettings:{...extensionSettings, generalPageMode:'allowlist', siteAllowlist:['www.overleaf.com']}});
  });
});
const trigger = () => page.locator('#tex-selection-translator-root .trigger');

async function openArticle() {
  await page.setViewportSize({width:940, height:425});
  await page.goto(ARTICLE_FIXTURE_URL);
  const caller = await context.newPage();
  try {
    await caller.goto(`chrome-extension://${extensionId}/options.html`);
    await caller.evaluate(async url => {
      const api = (globalThis as any).chrome;
      const tabId = (await api.tabs.query({})).find((tab: {url:string}) => tab.url === url).id;
      await api.scripting.executeScript({target:{tabId}, files:['content-scripts/general.js']});
    }, ARTICLE_FIXTURE_URL);
  } finally {
    await caller.close();
  }
  await page.bringToFront();
  await page.evaluate(() => {
    document.body.style.cssText = 'margin:0;padding:72px 48px;background:white;color:#181818;font:18px/1.55 "Segoe UI",sans-serif;min-height:1300px';
    document.body.innerHTML = `
      <style>
        ::selection {background:#c0dafc}
        button {position:absolute;left:48px;top:30px;padding:5px 10px;border:1px solid #ddd;border-radius:10px;background:white;box-shadow:0 3px 8px #0001;font:15px "Segoe UI",sans-serif}
        #code {background:#f4f4f4;padding:17px 22px;border:1px solid #e8e8e8;border-radius:22px;margin:32px 0;font-size:15px}
        code {display:block;font-size:15px;margin-top:18px}
        #spacer {display:block;width:100%;height:98px;position:absolute;top:106px;left:0;pointer-events:none}
      </style>
      <button>询问 ChatGPT</button>
      <div id="selection" style="position:relative"><span id="line">Without a visited set, DFS might repeatedly follow the cycle:</span><span id="spacer"></span></div>
      <div id="code">‹ ›　纯文本<code>0 → 1 → 2 → 0 → 1 → 2 → ...</code></div>
      <div>Therefore, we mark each vertex when it is discovered.</div>`;
  });
}

test('anchors the web trigger next to the highlighted text even if the range includes an empty block', async ({}, info) => {
  await openArticle();
  const before = textRequests.length;
  await selectElementText('#selection');
  await expect(trigger()).toBeVisible();
  const line = (await page.locator('#line').boundingBox())!;
  const source = await page.evaluate(() => window.getSelection()!.getRangeAt(0).getBoundingClientRect().bottom);
  expect(source).toBeGreaterThan(line.y + line.height + 100);
  await page.screenshot({path:info.outputPath('article.png')});
  const box = (await trigger().boundingBox())!;
  expect(box.x - line.x - line.width).toBeGreaterThanOrEqual(4);
  expect(box.x - line.x - line.width).toBeLessThanOrEqual(12);
  expect(Math.abs(box.y + box.height/2 - line.y - line.height/2)).toBeLessThan(3);
  await page.evaluate(() => window.scrollTo(0, 360));
  await expect(trigger()).toBeHidden();
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(trigger()).toBeVisible();
  expect(textRequests).toHaveLength(before);
  await trigger().click();
  await expect.poll(() => textRequests.length).toBe(before + 1);
});

test('tracks the moving end on wrapped and backward selections', async ({}, info) => {
  await openArticle();
  await page.setViewportSize({width:360,height:530});
  await page.locator('#selection').evaluate(el => { el.innerHTML = '<span id="line">First line of selected text<br>short ending</span>'; });
  await selectElementText('#line');
  const {first, last} = await page.locator('#line').evaluate(el => {
    const rects = Array.from(el.getClientRects());
    return {first:rects[0]!.toJSON(), last:rects.at(-1)!.toJSON()};
  });
  await expect(trigger()).toBeVisible();
  const forward = (await trigger().boundingBox())!;
  await page.screenshot({path:info.outputPath('wrapped.png')});
  expect(Math.abs(forward.x - last.right - 7)).toBeLessThan(2);
  expect(forward.x + forward.width).toBeLessThan(360);
  await page.locator('#line').evaluate(el => {
    const end = el.lastChild! as Text;
    window.getSelection()!.setBaseAndExtent(end, end.length, el.firstChild!, 0);
  });
  await expect.poll(async () => (await trigger().boundingBox())?.x).toBeLessThan(first.left);
  const backward = (await trigger().boundingBox())!;
  expect(Math.abs(backward.x + backward.width + 7 - first.left)).toBeLessThan(2);
  expect(Math.abs(backward.y + backward.height/2 - (first.top + first.bottom)/2)).toBeLessThan(2);
  await page.screenshot({path:info.outputPath('backward.png')});
});

test('avoids the following words and the page selection action', async ({}, info) => {
  await openArticle();
  await page.locator('#line').evaluate(el => {
    const text = el.firstChild!;
    window.getSelection()!.setBaseAndExtent(text, 0, text, 7);
  });
  await expect(trigger()).toBeVisible();
  const box = (await trigger().boundingBox())!;
  const line = (await page.locator('#line').boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(line.y + line.height + 3);
  expect(box.y).toBeLessThan(line.y + line.height + 12);
  await page.screenshot({path:info.outputPath('partial.png')});
  await page.locator('#line').evaluate(el => {
    const rect = el.getBoundingClientRect();
    const menu = document.querySelector('button')!;
    menu.style.top = (rect.bottom + 4) + 'px';
    window.dispatchEvent(new Event('resize'));
  });
  await expect.poll(async () => (await trigger().boundingBox())?.y).toBeLessThan(line.y - 36);
});

test('stays aligned with the glyphs when the root has CSS zoom', async ({},info) => {
  await openArticle();
  await page.evaluate(() => { document.documentElement.style.zoom = '1.25'; });
  await selectElementText('#selection');
  await expect(trigger()).toBeVisible();
  const line = (await page.locator('#line').boundingBox())!;
  const box = (await trigger().boundingBox())!;
  await page.screenshot({path:info.outputPath('zoom.png')});
  expect(box.x - line.x - line.width).toBeGreaterThanOrEqual(4);
  expect(box.x - line.x - line.width).toBeLessThanOrEqual(12);
  expect(Math.abs(box.y + box.height/2 - line.y - line.height/2)).toBeLessThan(3);
});

test('hides and restores the trigger when the selected line scrolls behind the chat header', async () => {
  await openArticle();
  await page.locator('#selection').evaluate(el => {
    el.style.cssText = 'overflow:auto;height:130px;position:relative';
    el.innerHTML = '<div style="height:540px;padding-top:44px"><span id="line">In a scrollable chat</span></div>';
  });
  await selectElementText('#line');
  await expect(trigger()).toBeVisible();
  const pane = page.locator('#selection');
  await pane.evaluate(el => el.scrollTop = 95);
  // The text still has a positive viewport y, but the scrollport clips it.
  expect((await page.locator('#line').boundingBox())!.y).toBeGreaterThan(0);
  await expect(trigger()).toBeHidden({timeout:2000});
  await pane.evaluate(el => el.scrollTop = 20);
  await expect(trigger()).toBeVisible();
  const line = (await page.locator('#line').boundingBox())!;
  const box = (await trigger().boundingBox())!;
  expect(Math.abs(box.y + box.height/2 - line.y - line.height/2)).toBeLessThan(3);
});
