import type { Page } from '@playwright/test';
import { openWebReadingMore } from './support/translation-controls';
import {
  ARTICLE_FIXTURE_URL, context, expect, extensionId, installEdgeExtensionHooks,
  mockControl, page, selectElementText, test, textRequests, visionRequests,
} from './support/edge-extension-fixture';

installEdgeExtensionHooks({offline:true});
let bridge: Page;
const host = '#pi-translator-bilingual-page-control';
const panel = '[data-pi-bilingual-translation]';
const body = '[data-pi-bilingual-text]';
const bar = () => page.locator(host + ' .bar');
const check = () => bar().locator('.paragraph-check');
const fallback = () => bar().locator('[data-action="view-obscured"]');
const result = (id:string) => page.locator('#' + id + ' + ' + panel);
const calls = () => [textRequests.length,visionRequests.length];

test.beforeAll(async () => {
  bridge = await context.newPage();
  await bridge.goto('chrome-extension://' + extensionId + '/popup.html');
});

async function message(action = 'start') {
  return bridge.evaluate(async ({url,action}) => {
    const api = (globalThis as any).chrome;
    const tabId = (await api.tabs.query({url}))[0].id;
    return api.runtime.sendMessage(action === 'start'
      ? {type:'START_BILINGUAL_PAGE',payload:{tabId,targetLanguage:'zh-CN'}}
      : {type:'CONTROL_BILINGUAL_PAGE',payload:{tabId,action}});
  }, {url:ARTICLE_FIXTURE_URL,action});
}

test.beforeEach(async () => {
  await page.setViewportSize({width:1140,height:820});
  await page.goto(ARTICLE_FIXTURE_URL);
  await page.bringToFront();
});

test.afterEach(async () => {
  await message('style-standard');
  await message('clear');
  await expect(page.locator(panel)).toHaveCount(0);
});

async function start(warnings = false) {
  expect((await message()).ok).toBe(true);
  await expect(bar()).toHaveAttribute('data-phase', warnings ? 'warning' : 'complete');
}

async function menu(action: string) {
  if (await bar().getAttribute('data-collapsed') === 'true') {
    await bar().locator('[data-action="compact"]').click();
  }
  await bar().locator('summary').click();
  await bar().locator('[data-action="' + action + '"]').click();
}

async function pick(selector:string) {
  await menu('inspect');
  await expect(check()).toContainText('点选要检查的原文');
  await page.locator(selector).click({position:{x:3,y:5}});
}

async function clip(id:string) {
  await page.locator('#' + id).evaluate(el => {
    const section = document.createElement('section');
    section.id = 'clip-' + el.id;
    section.style.overflow = 'hidden';
    const next = el.nextElementSibling!;
    el.before(section);
    section.append(el,next);
    section.style.height = (el.getBoundingClientRect().bottom - section.getBoundingClientRect().top) + 'px';
  });
}

test('returns removed and misplaced nodes to the exact occurrence, including lists and math', async () => {
  await page.evaluate(() => {
    const li = document.createElement('li');
    li.id = 'example-li';
    li.textContent = 'A separate list entry has an independent translation inside the actual item.';
    document.querySelector('article')!.append(li);
  });
  await start();
  const before = calls();
  const first = result('article-intro');
  const second = result('article-intro-repeat');
  const formula = result('article-inline-code').locator('math').first();
  await expect(formula).toBeAttached();
  const nodes = await page.evaluateHandle(() => {
    const pairs = ['article-intro','article-intro-repeat','article-method','article-inline-code'].map(id =>
      document.getElementById(id)!.nextElementSibling!);
    const item = document.querySelector('#example-li [data-pi-bilingual-translation]')!;
    pairs[0]!.remove();
    document.getElementById('article-later')!.after(pairs[1]!);
    document.getElementById('article-method')!.after(document.createElement('hr'));
    pairs[3]!.querySelector('[data-pi-bilingual-text]')!.replaceChildren();
    item.remove();
    return [...pairs,item];
  });
  await expect(first).toBeVisible();
  await expect(second).toBeVisible();
  await expect(formula).toBeAttached();
  await expect(page.locator('#example-li > ' + panel)).toBeVisible();
  await expect.poll(() => nodes.evaluate(els => {
    const sources = ['article-intro','article-intro-repeat','article-method','article-inline-code'];
    return sources.every((id,i) => document.getElementById(id)!.nextElementSibling === els[i]) &&
      els[4]!.parentElement?.id === 'example-li';
  })).toBe(true);
  await expect(result('article-method').locator('button[data-action="more"]')).toBeAttached();
  await expect(page.locator(panel)).toHaveCount(8);
  await expect(fallback()).toBeHidden();
  expect(calls()).toEqual(before);
});

test('reuses live controls after an entire article redraw and restores cloned source visibility on clear', async () => {
  await page.locator('#article-method').evaluate(el => el.setAttribute('aria-hidden', 'false'));
  await start();
  const before = calls();
  const count = await page.locator(panel).count();
  const hidden = result('article-intro-repeat');
  await hidden.locator('button[data-action="more"]').evaluate((button: HTMLButtonElement) => button.click());
  await hidden.locator('button[data-action="visibility"]').click();
  await message('display-translation');
  await expect(page.locator('#article-intro')).toHaveAttribute('aria-hidden', 'true');
  const original = await page.evaluateHandle(() => {
    const article = document.querySelector('article')!;
    const intro = document.getElementById('article-intro')!.nextElementSibling;
    const clone = article.cloneNode(true) as HTMLElement;
    article.replaceChildren(...clone.childNodes);
    return intro;
  });
  await expect.poll(() => original.evaluate(el => document.getElementById('article-intro')!.nextElementSibling === el)).toBe(true);
  await expect(page.locator(panel)).toHaveCount(count);
  await expect(page.locator('#article-intro-repeat')).toBeVisible();
  await expect(hidden.locator(body)).toBeHidden();
  await message('display-bilingual');
  await expect(page.locator('#article-intro')).not.toHaveAttribute('aria-hidden', /.+/);
  await expect(page.locator('#article-method')).toHaveAttribute('aria-hidden','false');
  await hidden.getByRole('button',{name:'显示译文'}).click();
  await expect(hidden.locator(body)).toBeVisible();
  await message('clear');
  await expect(page.locator('[data-pi-bilingual-source-hidden]')).toHaveCount(0);
  await expect(page.locator(panel)).toHaveCount(0);
  expect(calls()).toEqual(before);
});

test('clearing during an article redraw restores source accessibility before the next scan', async () => {
  await page.locator('#article-method').evaluate(el => el.setAttribute('aria-hidden', 'false'));
  await start();
  await message('display-translation');
  await expect(page.locator('#article-method')).toHaveAttribute('aria-hidden', 'true');
  const before = calls();
  await page.locator('article').evaluate(el => el.replaceChildren(...el.cloneNode(true).childNodes));
  await message('clear');
  await expect(page.locator('[data-pi-bilingual-source-hidden], [data-pi-bilingual-previous-aria-hidden]')).toHaveCount(0);
  await expect(page.locator('#article-method')).toHaveAttribute('aria-hidden', 'false');
  await expect(page.locator('#article-intro')).not.toHaveAttribute('aria-hidden', /.+/);
  await expect(page.locator('#article-intro')).toBeVisible();
  expect(calls()).toEqual(before);
});

test('releases a copied source that becomes an editor without leaving an old translation or hiding the draft', async () => {
  const source = page.locator('#article-method');
  await source.evaluate(el => el.setAttribute('aria-hidden', 'false'));
  await start();
  await message('display-translation');
  const before = calls();
  await page.locator('article').evaluate(el => {
    const copy = el.cloneNode(true) as HTMLElement;
    const field = copy.querySelector<HTMLElement>('#article-method')!;
    field.contentEditable = 'plaintext-only';
    field.textContent = 'Editing the copied draft must work.';
    el.replaceChildren(...copy.childNodes);
  });
  await expect(source).toBeVisible();
  await expect(source).toHaveAttribute('aria-hidden', 'false');
  await expect(source).not.toHaveAttribute('data-pi-bilingual-source-hidden', /.+/);
  await expect(source).toHaveText('Editing the copied draft must work.');
  await expect(result('article-method')).toHaveCount(0);
  await expect(page.locator(panel)).toHaveCount(6);
  await expect(page.locator('#article-intro')).toBeHidden();
  expect(calls()).toEqual(before);
});

async function withShortcut(run: () => Promise<void>) {
  const previous = await bridge.evaluate(async url => {
    const api = (globalThis as any).chrome;
    const { extensionSettings } = await api.storage.local.get('extensionSettings');
    await api.storage.local.set({ extensionSettings: {
      ...extensionSettings, generalPageMode:'allowlist', siteAllowlist:['www.overleaf.com'], paragraphShortcut:'alt',
      sidebarMode:'floating',
    } });
    const [tab] = await api.tabs.query({ url });
    await api.scripting.executeScript({target:{tabId:tab.id}, files:['content-scripts/general.js']});
    return extensionSettings;
  },ARTICLE_FIXTURE_URL);
  try {
    await expect(page.locator('#tex-selection-translator-root')).toHaveCount(1);
    await run();
  } finally {
    await bridge.evaluate(async extensionSettings => {
      await (globalThis as any).chrome.storage.local.set({extensionSettings});
    },previous);
  }
}

const shortcut = { modifiers: ['Alt' as const], position: { x:4, y:10 } };

test('keeps the paragraph shortcut local through clipping and a replaced document root', async () => {
  await withShortcut(async () => {
    const source = page.locator('#article-method');
    await source.click(shortcut);
    const method = result('article-method');
    await expect(method.locator(body)).toBeVisible();
    const before = calls();
    await clip('article-method');
    await expect(fallback()).toBeVisible();
    await source.click(shortcut);
    await expect(check().locator('.check-translation')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.locator('#clip-article-method').evaluate(el => el.removeAttribute('style'));
    await expect(fallback()).toBeHidden();
    await page.locator('main').evaluate(el => el.replaceWith(el.cloneNode(true)));
    // Wait through two navigation checks and the delayed dynamic rescan.
    await page.waitForTimeout(1950);
    expect(calls()).toEqual(before);
    await expect(page.locator(panel)).toHaveCount(1);
    await expect(method.locator(body)).toBeVisible();
    await source.click(shortcut);
    await expect(method.locator(body)).toBeHidden();
  });
});

async function verifyPendingReply(changed: boolean) {
  await withShortcut(async () => {
    mockControl.heldBilingualRequestGate = new Promise<void>(resolve => {
      mockControl.releaseHeldBilingualRequest = resolve;
    });
    mockControl.holdNextBilingualRequest = true;
    const source = page.locator('#article-intro');
    // Each scenario must reach the mock gate even with a warm translation cache.
    await source.evaluate((el, suffix) => el.append(suffix), changed ? ' New draft case.' : ' Unchanged draft case.');
    const original = await source.textContent();
    const draft = changed ? 'A draft should stay local when a previous single result arrives.' : original!;
    try {
      const initial = calls();
      await source.click(shortcut);
      await expect(page.locator('#article-intro + [data-pi-bilingual-pending]')).toBeVisible();
      await expect.poll(() => mockControl.holdNextBilingualRequest).toBe(false);
      const before = calls();
      expect(before).toEqual([initial[0]! + 1, initial[1]]);
      await source.evaluate((el, draft) => {
        el.setAttribute('contenteditable','plaintext-only');
        if (el.textContent !== draft) el.textContent = draft;
        (el as HTMLElement).focus();
      }, draft);
      mockControl.releaseHeldBilingualRequest?.();
      await expect(page.locator('[data-pi-bilingual-pending]')).toHaveCount(0);
      await page.waitForTimeout(900);
      await expect(page.locator(panel)).toHaveCount(0);
      await expect(source).toBeFocused();
      await expect(source).toHaveText(draft);
      expect(calls()).toEqual(before);
      expect(JSON.stringify(textRequests)).not.toContain('A draft should stay local');
    } finally {
      mockControl.releaseHeldBilingualRequest?.();
    }
  });
}

test('a late paragraph reply stays out of an editor with new text', () => verifyPendingReply(true));
test('a late paragraph reply stays out of an editor with the same original', () => verifyPendingReply(false));

test('a paragraph check follows a pending result to completion without asking again', async () => {
  await withShortcut(async () => {
    mockControl.heldBilingualRequestGate = new Promise<void>(resolve => {
      mockControl.releaseHeldBilingualRequest = resolve;
    });
    mockControl.holdNextBilingualRequest = true;
    try {
      const source = page.locator('#article-intro');
      await source.evaluate(el => el.append(' Check this pending passage.'));
      await source.click(shortcut);
      await expect(page.locator('#article-intro + [data-pi-bilingual-pending]')).toBeVisible();
      await expect.poll(() => mockControl.holdNextBilingualRequest).toBe(false);
      const before = calls();
      await pick('#article-intro');
      await expect(check()).toContainText('本段正在等待翻译');
      mockControl.releaseHeldBilingualRequest?.();
      await expect(result('article-intro').locator(body)).toBeVisible();
      await expect(check()).toContainText('本段已有译文');
      await expect(check().locator('.check-action')).toBeHidden();
      await page.keyboard.press('Escape');
      await expect(check()).toBeHidden();
      expect(calls()).toEqual(before);
    } finally {
      mockControl.releaseHeldBilingualRequest?.();
    }
  });
});

test('fixes initial and late page CSS only on Pi output and respects original, hidden and blur modes', async () => {
  const rule = await page.addStyleTag({content:
    '#article-intro + [data-pi-bilingual-translation] { display:none!important }'});
  await start();
  const before = calls();
  const intro = result('article-intro');
  await expect(intro).toBeVisible();
  const method = result('article-method');
  const repeat = result('article-intro-repeat');
  await rule.evaluate(el => { el.textContent +=
    '#article-method + [data-pi-bilingual-translation] {position:absolute!important;transform:translateY(-56px)!important}' +
    '#article-intro-repeat + [data-pi-bilingual-translation] [data-pi-bilingual-text] {display:none!important}'; });
  await expect(repeat.locator(body)).toBeVisible();
  await expect.poll(() => method.evaluate(el => el.getBoundingClientRect().top -
    el.previousElementSibling!.getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(0);
  await expect(method).toHaveCSS('position','relative');
  await message('display-source');
  await expect(intro).toBeHidden();
  await expect(page.locator('[data-pi-bilingual-source-hidden]')).toHaveCount(0);
  await message('display-bilingual');
  await expect(intro).toBeVisible();
  await repeat.locator('button[data-action="more"]').evaluate((b:HTMLButtonElement) => b.click());
  await repeat.locator('button[data-action="visibility"]').click();
  await expect(repeat.locator(body)).toBeHidden();
  await message('display-translation');
  await expect(page.locator('#article-intro-repeat')).toBeVisible();
  await expect(page.locator('#article-method')).toBeHidden();
  await message('display-bilingual');
  await expect(repeat.locator(body)).toBeHidden();
  await repeat.getByRole('button',{name:'显示译文'}).click();
  await expect(repeat.locator(body)).toBeVisible();
  await message('style-blur');
  await page.mouse.move(1,1);
  await expect(intro.locator(body)).toHaveCSS('filter',/blur/);
  await expect(fallback()).toBeHidden();
  await expect(page.locator('#article-method')).not.toHaveAttribute('style',/.+/);
  expect(calls()).toEqual(before);
});

test('uses a local preview when host containers clip text, supports navigation, releases it when fixed', async ({}, info) => {
  await start();
  const before = calls();
  const introText = await result('article-intro').locator(body).textContent();
  await clip('article-intro');
  await clip('article-method');
  await expect(fallback()).toContainText('查看 2 段译文');
  await fallback().click();
  await expect(check()).toContainText('网页限制了段落高度');
  await expect(check().locator('.check-translation')).toHaveText(introText!);
  await expect(check().locator('.check-source')).toContainText('Bilingual reading');
  await check().getByRole('button',{name:'下一处'}).click();
  await expect(check().locator('.check-source')).toContainText('The translator should');
  await check().getByRole('button',{name:'上一处'}).click();
  await page.screenshot({path:info.outputPath('two-passages.png')});
  await page.keyboard.press('Escape');
  await expect(check()).toBeHidden();
  await expect(fallback()).toBeFocused();
  await message('display-source');
  await expect(fallback()).toBeHidden();
  await message('display-bilingual');
  await expect(fallback()).toBeVisible();
  await page.setViewportSize({width:320,height:550});
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-theme','dark');
    document.body.style.backgroundColor = '#161616';
    document.body.style.color = '#e7e7e7';
  });
  await expect(page.locator(host)).toHaveAttribute('data-pi-theme','dark');
  await fallback().click();
  await expect(check()).toBeInViewport({ratio:.95});
  await expect(check().locator('.check-close')).toBeInViewport();
  await page.screenshot({path:info.outputPath('narrow-preview.png')});
  await expect(page.locator('#clip-article-intro')).toHaveCSS('overflow','hidden');
  await page.locator('section[id^="clip-"]').evaluateAll(elements => {
    elements.forEach(el => (el as HTMLElement).style.height = 'auto');
  });
  await expect(fallback()).toBeHidden();
  await expect(check()).toBeHidden();
  await expect(result('article-intro')).toBeVisible();
  expect(calls()).toEqual(before);
});

test('explains exclusions and real validation failures without retrying or reading an editor', async () => {
  mockControl.failBilingualFormulaPreservation = true;
  await page.evaluate(() => {
    document.querySelector('#article-inline-code')!.append(' Unique isolated failure.');
    const p = document.createElement('p');p.id='same-language';
    p.textContent='这个段落已经是目标语言，翻译时应当保留原文，不要再次请求。';
    const edit = document.createElement('div');
    edit.contentEditable='true';edit.innerHTML='<p id="draft">Draft evidence that should remain inside the editor.</p>';
    document.querySelector('article')!.prepend(p,edit);
  });
  await start(true);
  const before = calls();
  await pick('#article-code');
  await expect(check()).toContainText('代码保留原样');
  await expect(check().locator('.check-action')).toBeHidden();
  await expect(check().locator('.check-pages')).toBeHidden();
  await page.keyboard.press('Escape');
  await pick('#same-language');
  await expect(check()).toContainText('本段已是目标语言');
  await page.keyboard.press('Escape');
  await pick('#article-form-help');
  await expect(check()).toContainText('表单和编辑区不参与全文翻译');
  await page.keyboard.press('Escape');
  const reason = page.locator('#article-inline-code + [data-pi-bilingual-error] span');
  const label = await reason.textContent();
  await reason.evaluate(el => { el.textContent = 'Page text replaced the warning.'; });
  await pick('#article-inline-code');
  await expect(check()).toContainText('本段未译');
  await expect(check()).toContainText(label!);
  await expect(check()).not.toContainText('Page text replaced');
  await expect(page.locator('#article-inline-code + [data-pi-bilingual-error] button')).toBeAttached();
  await page.keyboard.press('Escape');
  await pick('#draft');
  await expect(check()).toBeHidden();
  await expect(page.locator('#draft')).toHaveText('Draft evidence that should remain inside the editor.');
  expect(JSON.stringify(textRequests)).not.toContain('Draft evidence');
  expect(calls()).toEqual(before);
});

test('inspects a selected original and only unmasks it on explicit action', async () => {
  await start();
  const before = calls();
  await message('display-source');
  await page.locator('#article-method').evaluate(el => {
    const range = document.createRange();range.selectNodeContents(el);
    const selection = document.getSelection()!;
    selection.removeAllRanges();selection.addRange(range);
  });
  await menu('inspect');
  await expect(check()).toContainText('当前只显示原文');
  await expect(result('article-method')).toBeHidden();
  await check().getByRole('button',{name:'切回双语'}).click();
  await expect(result('article-method')).toBeVisible();
  await expect(check()).toBeHidden();
  expect(calls()).toEqual(before);
});

test('stops repeated insertions on a hostile rerender and keeps a local copy without focus changes', async () => {
  await start();
  const before = calls();
  const original = await result('article-method').locator(body).textContent();
  await page.evaluate(() => {
    const input = document.createElement('textarea');
    input.id='draft';input.value='unsaved note';document.body.prepend(input);input.focus();
    const source = document.getElementById('article-method')!;
    const panel = source.nextElementSibling!;
    const state = {count:0};
    (window as any).cycles=state;
    const observer = new MutationObserver(() => {
      if (panel.isConnected) { state.count++; panel.remove(); }
    });
    observer.observe(source.parentElement!,{childList:true});
    panel.remove();
  });
  await expect(fallback()).toBeVisible();
  await expect(page.locator('#draft')).toBeFocused();
  const attempts = await page.evaluate(() => (window as any).cycles.count);
  expect(attempts).toBeGreaterThan(0);
  expect(attempts).toBeLessThanOrEqual(3);
  await page.waitForTimeout(450);
  expect(await page.evaluate(() => (window as any).cycles.count)).toBe(attempts);
  await fallback().click();
  await expect(check().locator('.check-translation')).toHaveText(original!);
  await expect(page.locator('#draft')).toHaveValue('unsaved note');
  expect(calls()).toEqual(before);
});

test('reflows added sidenotes, follows the site’s latest offsets and restores them on clear', async () => {
  await page.evaluate(() => {
    const col = document.createElement('div');
    col.className='sidenote-column';
    col.style.cssText='position:relative;width:300px;height:860px';
    col.innerHTML='<div id="n1" class="sidenote-margin" style="position:absolute;top:8px;width:240px"><p>The first margin note covers additional assumptions and the limits of this approach.</p></div>' +
      '<div id="n2" class="sidenote-margin" style="position:absolute;top:108px;width:240px"><p>This second margin note refers to a separate part of the article.</p></div>';
    document.querySelector('article')!.prepend(col);
  });
  await start();
  const before = calls();
  await page.locator('#n2').evaluate(el => {
    const later = document.createElement('div');
    later.id='n3';
    later.className='sidenote-margin';
    later.style.cssText='position:absolute;top:141px!important;width:240px';
    later.textContent='A footnote inserted while reading.';
    el.after(later);
  });
  const gaps = () => page.locator('.sidenote-margin').evaluateAll(notes => Math.min(...notes.slice(1).map((n,i) =>
    n.getBoundingClientRect().top - notes[i]!.getBoundingClientRect().bottom)));
  await expect.poll(gaps).toBeGreaterThanOrEqual(9);
  await page.locator('#n2').evaluate(el => { (el as HTMLElement).style.top = '134px'; });
  await expect.poll(gaps).toBeGreaterThanOrEqual(9);
  await message('clear');
  const original = () => page.locator('.sidenote-margin').evaluateAll(notes => notes.map(n => [
    (n as HTMLElement).style.top,(n as HTMLElement).style.getPropertyPriority('top')]));
  await expect.poll(original).toEqual([['8px',''],['134px',''],['141px','important']]);
  expect(calls()).toEqual(before);
});

test('respects manual exclusion, opens the existing scope editor and leaves pending drafts alone', async () => {
  await start();
  const before = calls();
  await menu('scope');
  await page.locator('#article-method').click();
  await expect(page.locator('#article-method')).toHaveAttribute('data-pi-bilingual-scope-preview','excluded');
  await bar().locator('[data-action="apply-scope"]').click();
  await expect(result('article-method')).toHaveCount(0);
  await pick('#article-method');
  await expect(check()).toContainText('本段已从翻译范围排除');
  await check().getByRole('button',{name:'调整范围'}).click();
  await expect(page.locator('#article-method')).toHaveAttribute('data-pi-bilingual-scope-preview','excluded');
  await bar().locator('[data-action="cancel-scope"]').click();
  await expect(result('article-method')).toHaveCount(0);
  expect(calls()).toEqual(before);
});

test('repairs emptied controls using the original listeners and keeps manual hiding until requested', async () => {
  await start();
  const before = calls();
  const method = result('article-method');
  await method.evaluate(el => el.replaceChildren());
  await expect(method.locator(body)).toBeVisible();
  await method.locator('button[data-action="more"]').evaluate((b:HTMLButtonElement) => b.click());
  await method.locator('button[data-action="visibility"]').click();
  await expect(method.locator(body)).toBeHidden();
  await method.evaluate(el => el.remove());
  await page.waitForTimeout(450);
  await expect(method.locator(body)).toBeHidden();
  await pick('#article-method');
  await expect(check()).toContainText('本段译文已隐藏');
  await expect(check().locator('.check-translation')).toBeHidden();
  await check().getByRole('button',{name:'显示译文'}).click();
  await expect(method.locator(body)).toBeVisible();
  await expect(method.locator('[data-pi-bilingual-actions]')).toHaveCount(1);
  expect(calls()).toEqual(before);
});

test('restores the original when even translation-only mode is clipped and never reveals protected content', async () => {
  await start();
  const before = calls();
  const source = page.locator('#article-method');
  await clip('article-method');
  await page.locator('#clip-article-method').evaluate(el => {
    const host=el as HTMLElement;
    host.style.height='22px';
    host.style.overflow='clip';
  });
  await expect(fallback()).toBeVisible();
  await message('display-translation');
  await expect(source).toBeVisible();
  await expect(source).not.toHaveAttribute('aria-hidden','true');
  await message('display-bilingual');
  await message('style-blur');
  await fallback().click();
  await expect(check()).toContainText('已启用悬停显形');
  await expect(check().locator('.check-translation')).toBeHidden();
  await check().getByRole('button',{name:'显示译文'}).click();
  await expect(check().locator('.check-translation')).toBeVisible();
  await message('clear');
  await expect(page.locator(host)).toHaveCount(0);
  await page.waitForTimeout(450);
  await expect(page.locator(panel)).toHaveCount(0);
  await expect(page.locator('[data-pi-bilingual-source-hidden]')).toHaveCount(0);
  await expect(page.locator('#clip-article-method')).toHaveCSS('height','22px');
  expect(calls()).toEqual(before);
});

test('does not put an obsolete result beside changed source or into a plaintext editor', async () => {
  await start();
  const method = result('article-method');
  const before = calls();
  await method.evaluate(el => {
    const original=el.previousElementSibling! as HTMLElement;
    original.contentEditable='plaintext-only';
    original.textContent='A new unsaved version that must remain local.';
    el.remove();
    original.focus();
  });
  await page.waitForTimeout(840);
  await expect(method).toHaveCount(0);
  await expect(page.locator('#article-method')).toBeFocused();
  await expect(page.locator('#article-method')).toHaveText('A new unsaved version that must remain local.');
  expect(calls()).toEqual(before);
  expect(JSON.stringify(textRequests)).not.toContain('A new unsaved version');
});

test('keeps local results readable after the article switches its own theme and font size', async () => {
  await start();
  const before = calls();
  const source = page.locator('#article-method');
  const method = result('article-method');
  await page.evaluate(() => {
    const article=document.querySelector('article')!;
    article.style.cssText='color:rgb(245, 245, 245);background:rgb(23, 24, 25);font-size:16px';
  });
  await expect(source).toHaveCSS('color','rgb(245, 245, 245)');
  await expect(method.locator(body)).toHaveCSS('color','rgb(245, 245, 245)');
  await expect(method.locator(body)).toHaveCSS('font-size','16px');
  await page.locator('article').evaluate(el => el.removeAttribute('style'));
  await expect(method.locator(body)).toHaveCSS('color','rgb(31, 41, 55)');
  await expect(method.locator(body)).toHaveCSS('font-size','18px');
  expect(calls()).toEqual(before);
});

test('keeps track of nested clipping and a theme wrapper outside the article', async () => {
  await page.evaluate(() => {
    const main = document.querySelector('main')!;
    const section = document.createElement('section');
    section.id = 'page-skin';
    main.before(section);
    section.append(main);
    const outer = document.createElement('div');
    outer.id = 'clamp';
    const inner = document.createElement('div');
    const source = document.getElementById('article-method')!;
    source.before(outer);
    inner.append(source);
    outer.append(inner);
  });
  await start();
  const before = calls();
  await page.locator('#clamp').evaluate(el => {
    const block = document.getElementById('article-method')!;
    const height = block.getBoundingClientRect().bottom - el.getBoundingClientRect().top;
    (el as HTMLElement).style.cssText = 'overflow:clip;height:' + height + 'px';
  });
  await expect(fallback()).toBeVisible();
  await fallback().click();
  await expect(check().locator('.check-source')).toContainText('The translator should');
  await page.locator('#clamp').evaluate(el => el.removeAttribute('style'));
  await expect(fallback()).toBeHidden();
  await page.locator('#page-skin').evaluate(el => {
    (el as HTMLElement).style.cssText = 'background:#121212;color:#efefef';
  });
  await expect(result('article-method').locator(body)).toHaveCSS('color', 'rgb(239, 239, 239)');
  await expect(check()).toBeHidden();
  expect(calls()).toEqual(before);
});

test('repairs a local restore with a missing result without changing retained data or reissuing its request', async () => {
  await start();
  await message('enable-retention');
  const before = calls();
  const retained = () => bridge.evaluate(async () => {
    const c=(globalThis as any).chrome;
    return JSON.stringify((await c.storage.local.get('bilingualPageRetainedV1')).bilingualPageRetainedV1 ?? []);
  });
  await expect.poll(async () => (await retained()).length).toBeGreaterThan(200);
  await bridge.evaluate(async () => {
    const c=(globalThis as any).chrome;
    await c.storage.session.remove(['translationCacheByTab','bilingualPageSessionsByTabV1']);
  });
  await page.reload();
  await bridge.evaluate(async url => {
    const c=(globalThis as any).chrome;
    const tabId=(await c.tabs.query({url}))[0].id;
    return c.runtime.sendMessage({type:'GET_BILINGUAL_PAGE_STATE',payload:{tabId}});
  },ARTICLE_FIXTURE_URL);
  await expect(bar().locator('output')).toContainText('已从本机恢复');
  const method=result('article-method');
  const old = await method.locator(body).textContent();
  const clean = async () => JSON.stringify(JSON.parse(await retained()),(key,value) =>
    /^(?:createdAt|updatedAt|lastAccessedAt|savedAt)$/.test(key) ? undefined : value);
  const stored = await clean();
  await method.evaluate(el => el.remove());
  await expect(method.locator(body)).toHaveText(old!);
  await expect(bar().locator('output')).toContainText('已从本机恢复');
  expect(await clean()).toEqual(stored);
  expect(stored).not.toContain(ARTICLE_FIXTURE_URL);
  expect(stored).not.toContain('The translator should process');
  expect(calls()).toEqual(before);
});

async function createTracks() {
  await page.evaluate(() => {
    const article = document.querySelector('article')!;
    for (const [mode,first,second] of [['grid','intro','method'],['flex','inline-code','later']]) {
      const section = document.createElement('section');
      section.id = mode!;
      section.style.cssText = 'display:' + mode + ';grid-template-columns:1fr 1fr;gap:18px';
      article.prepend(section);
      for (const id of [first,second]) {
        const p = document.getElementById('article-' + id)!;
        p.style.flex = '1 1 0';
        section.append(p);
      }
    }
  });
}

test('complex layout keeps each result in its own grid and flex column across breakpoints', async () => {
  await createTracks();
  const original = await page.locator('article').innerHTML();
  await start();
  const before = calls();
  for (const id of ['grid','flex']) {
    const section = page.locator('#' + id);
    await expect(section.locator(':scope > p > ' + panel)).toHaveCount(2);
    expect(await section.evaluate(el => {
      const [a,b] = [...el.querySelectorAll('p')].map(p => p.getBoundingClientRect());
      return Math.abs(a!.top - b!.top) < 2 && a!.right < b!.left &&
        [...el.querySelectorAll('p')].every(p => {
          const box = p.getBoundingClientRect();
          const text = p.querySelector('[data-pi-bilingual-text]')!.getBoundingClientRect();
          return text.width > 100 && text.left >= box.left && text.right <= box.right && text.bottom <= box.bottom;
        });
    })).toBe(true);
  }
  const math = page.locator('#article-inline-code ' + panel + ' math');
  await expect(math.first()).toBeAttached();
  const node = await page.locator('#article-intro > ' + panel).elementHandle();
  await message('display-translation');
  const source = page.locator('#article-intro');
  await expect(source).toHaveAttribute('data-pi-bilingual-source-hidden','inline');
  await expect(source).not.toHaveAttribute('aria-hidden','true');
  await page.locator('#grid').evaluate(el => el.style.display = 'block');
  await expect(result('article-intro')).toBeVisible();
  await expect(source).toHaveAttribute('aria-hidden','true');
  await page.locator('#grid').evaluate(el => el.style.display = 'grid');
  await expect(source).not.toHaveAttribute('aria-hidden','true');
  await expect(page.locator('#article-intro > ' + panel)).toBeVisible();
  expect(await node!.evaluate(el => el.parentElement?.id)).toBe('article-intro');
  await message('display-bilingual');
  await page.locator('article').evaluate(el => el.append(document.createElement('hr')));
  await page.waitForTimeout(540);
  await expect(page.locator(panel)).toHaveCount(7);
  await expect(fallback()).toBeHidden();
  await expect(math.first()).toBeAttached();
  expect(calls()).toEqual(before);
  await message('clear');
  await page.locator('article > hr').evaluate(el => el.remove());
  expect(await page.locator('article').innerHTML()).toBe(original);
});

test('complex layout detects ink crossing into the next card and releases the preview when height returns', async () => {
  await start();
  const before = calls();
  await page.evaluate(() => {
    for (const id of ['article-intro','article-intro-repeat']) {
      const p = document.getElementById(id)!;
      const wrap = document.createElement('section');
      wrap.id = 'card-' + id;
      p.before(wrap);
      wrap.append(p,p.nextElementSibling!);
      p.style.margin = '0';
      if (id === 'article-intro') wrap.style.height = p.offsetHeight + 'px';
    }
  });
  const first = result('article-intro');
  await expect(first).toHaveAttribute('data-pi-bilingual-obscured','');
  expect(await first.evaluate(el => el instanceof HTMLElement && el.inert)).toBe(true);
  await expect(fallback()).toContainText('查看 1 段译文');
  await fallback().click();
  await expect(check()).toContainText('译文与原文重叠');
  await expect(check().locator('.check-translation')).toHaveText((await first.locator(body).textContent())!);
  await page.locator('#card-article-intro').evaluate(el => el.style.height = 'auto');
  await expect(check()).toBeHidden();
  await expect(fallback()).toBeHidden();
  await expect(first).not.toHaveAttribute('data-pi-bilingual-obscured','');
  expect(await first.evaluate(el => el instanceof HTMLElement && !el.inert && el.getBoundingClientRect().bottom <=
    document.getElementById('article-intro-repeat')!.getBoundingClientRect().top + 2)).toBe(true);
  expect(calls()).toEqual(before);
});

test('complex layout wraps oversized text locally and keeps horizontal scrolling available for wide content', async () => {
  await start();
  const before = calls();
  const output = result('article-intro');
  await output.evaluate(el => {
    const box = document.createElement('div');
    box.id = 'crop';
    box.style.cssText = 'width:168px;overflow-x:clip';
    const p = el.previousElementSibling!;
    p.before(box);
    box.append(p,el);
    const style = document.createElement('style');
    style.textContent = '#crop [data-pi-bilingual-text]{width:760px!important;min-width:700px!important;white-space:nowrap!important}';
    document.head.append(style);
  });
  const crop = page.locator('#crop');
  await expect.poll(() => crop.evaluate(el => {
    const t = el.querySelector<HTMLElement>('[data-pi-bilingual-text]')!;
    return t.scrollWidth <= t.clientWidth + 2 && t.getBoundingClientRect().right <= el.getBoundingClientRect().right;
  })).toBe(true);
  await expect(fallback()).toBeHidden();
  await crop.evaluate(el => {
    const wide = document.createElement('section');
    wide.style.width = '500px';
    wide.append(...el.childNodes);
    el.append(wide);
  });
  await expect(fallback()).toHaveText('查看 1 段译文');
  await fallback().click();
  await expect(check()).toContainText('网页限制了段落宽度');
  await crop.evaluate(el => el.style.overflowX = 'auto');
  await expect(check()).toBeHidden();
  await expect(fallback()).toBeHidden();
  expect(await crop.evaluate(el => el.scrollWidth > el.clientWidth && el.style.width === '168px')).toBe(true);
  await expect(output).toBeVisible();
  expect(calls()).toEqual(before);
});

test('complex layout discovers boxless prose and semantic paragraphs without duplicating nested prose or an editor', async () => {
  await page.locator('article').evaluate(el => el.insertAdjacentHTML('afterbegin',
    '<p id="boxless" style="display:contents">This readable paragraph has text but its wrapper does not generate a layout box.</p>' +
    '<div role="paragraph" id="semantic">Readers should also see the prose marked with the semantic paragraph role.</div>' +
    '<div role="paragraph" id="parent"><p id="child">A semantic wrapper containing a real paragraph should only be translated once.</p></div>' +
    '<div role="paragraph" id="editor" contenteditable="plaintext-only">Private draft should never appear in a request.</div>'));
  await start();
  for (const id of ['boxless','semantic','child']) await expect(result(id)).toBeVisible();
  for (const id of ['editor','parent']) await expect(result(id)).toHaveCount(0);
  await expect(page.locator(panel)).toHaveCount(10);
  expect(JSON.stringify(textRequests)).not.toContain('Private draft should never');
});

const fresh = 'Expanding this previously hidden paragraph requires one deliberate request from the reader.';
async function disclosure() {
  await page.evaluate(text => {
    const section = document.createElement('section');
    section.hidden = true;
    section.id = 'fold';
    section.innerHTML = '<p id="same"></p><p id="fresh"></p><form><textarea>Unsent form draft</textarea></form>' +
      '<p contenteditable="plaintext-only">Unsent working draft for field research.</p><p>这段已经是简体中文，无需重复翻译。</p>';
    section.querySelector('#same')!.textContent = document.getElementById('article-method')!.textContent;
    section.querySelector('#fresh')!.textContent = text;
    document.getElementById('article-title')!.after(section);
  },fresh);
}

test('revealed prose reuses a safe match and holds new material even through a later rescan', async () => {
  await disclosure();
  await start();
  const before = calls();
  const fold = page.locator('#fold');
  await expect(fold.locator(panel)).toHaveCount(0);
  await fold.evaluate(el => el.removeAttribute('hidden'));
  await expect(fallback()).toHaveText('检查 1 段');
  await expect(result('same').locator(body)).toHaveText((await result('article-method').locator(body).textContent())!);
  await expect(result('fresh')).toHaveCount(0);
  await fallback().click();
  await expect(check().locator('.check-source')).toHaveText(fresh);
  await page.locator('article').evaluate(el => el.append(document.createElement('hr')));
  await page.waitForTimeout(630);
  await expect(fallback()).toHaveText('检查 1 段');
  await expect(fold.locator(panel)).toHaveCount(1);
  expect(calls()).toEqual(before);
  await check().getByRole('button',{name:'翻译本段'}).click();
  await expect(result('fresh').locator(body)).toBeVisible();
  await expect(fallback()).toBeHidden();
  await expect(bar()).toHaveAttribute('data-phase','complete');
  expect(calls()).toEqual([before[0]! + 1,0]);
  expect(JSON.stringify(textRequests.slice(before[0]))).toContain(fresh);
  expect(JSON.stringify(textRequests)).not.toMatch(/Unsent working draft|Unsent form draft/);
  await expect(fold.locator('textarea')).toHaveValue('Unsent form draft');
  await expect(fold.locator('[contenteditable]')).toHaveText('Unsent working draft for field research.');
});

test('revealed prose does not expose manually hidden content or send stale text after a source becomes editable', async () => {
  await disclosure();
  await start();
  const before = calls();
  await result('article-method').locator('button[data-action="more"]').evaluate((el:HTMLButtonElement) => el.click());
  await result('article-method').locator('button[data-action="visibility"]').click();
  const fold = page.locator('#fold');
  await fold.evaluate(el => el.removeAttribute('hidden'));
  await expect(fallback()).toHaveText('检查 2 段');
  await expect(result('same')).toHaveCount(0);
  await fallback().click();
  await expect(check().locator('.check-source')).toContainText('The translator should process');
  await page.evaluate(() => {
    const p = document.getElementById('same')!;
    p.contentEditable = 'true';
    p.textContent = 'Unsent replacement draft in a newly opened section.';
    document.getElementById('pi-translator-bilingual-page-control')!.shadowRoot!
      .querySelector<HTMLButtonElement>('.check-action')!.click();
  });
  await expect(fallback()).toHaveText('检查 1 段');
  await expect(page.locator('#same')).toHaveText('Unsent replacement draft in a newly opened section.');
  await expect(result('article-method').locator(body)).toBeHidden();
  await message('display-source');
  await expect(fallback()).toBeHidden();
  await message('display-bilingual');
  await expect(fallback()).toHaveText('检查 1 段');
  await fold.evaluate(el => el.setAttribute('hidden',''));
  await expect(fallback()).toBeHidden();
  expect(calls()).toEqual(before);
});

test('revealed prose retains exact controls across accordion toggles and an unrelated rerender', async () => {
  await page.evaluate(() => {
    const details = document.createElement('details');
    details.innerHTML = '<summary>More</summary>';
    document.getElementById('article-title')!.after(details);
    details.append(document.getElementById('article-intro-repeat')!);
    const tab = document.createElement('section');
    tab.setAttribute('role','tabpanel');
    tab.style.display = 'none';
    tab.innerHTML = '<p id="inactive">A reader moving between tab panels should never trigger a new request during layout repair.</p>';
    details.after(tab);
  });
  await start();
  const before = calls();
  await expect(page.locator('details ' + panel)).toHaveCount(0);
  const toggle = page.locator('article summary');
  await toggle.click();
  await expect(result('article-intro-repeat')).toBeVisible();
  const old = await result('article-intro-repeat').elementHandle();
  await toggle.click();
  await page.locator('article').evaluate(el => el.append(document.createElement('hr')));
  await page.waitForTimeout(580);
  await toggle.click();
  await expect(result('article-intro-repeat')).toBeVisible();
  expect(await old!.evaluate(el => el.isConnected && el.previousElementSibling?.id === 'article-intro-repeat')).toBe(true);
  await page.locator('[role="tabpanel"]').evaluate(el => el.style.display = 'block');
  await expect(fallback()).toHaveText('检查 1 段');
  await fallback().click();
  await expect(check().locator('.check-source')).toContainText('moving between tab panels');
  await page.locator('[role="tabpanel"]').evaluate(el => el.style.display = 'none');
  await expect(check()).toBeHidden();
  await expect(fallback()).toBeHidden();
  expect(calls()).toEqual(before);
});

test('paragraph inspection follows a whole grid selection from the floating card into the page sidebar and leaves drafts alone', async ({}, info) => {
  await withShortcut(async () => {
    await createTracks();
    const original = await page.locator('#article-method').innerText();
    await start();
    const count = textRequests.length;
    await selectElementText('#article-method');
    const overlay = page.locator('#tex-selection-translator-root');
    await overlay.locator('.trigger').click({timeout:6000});
    await expect(overlay.locator('.result-footer')).toBeVisible();
    const request = JSON.stringify(textRequests.slice(count));
    expect(request).toContain(original.trim().split(' ').slice(0,5).join(' '));
    expect(request).not.toMatch(/批量生成的学术译文|管理本段|隐藏译文|重译本段/);
    const before = calls();
    const more = overlay.locator('details.more > summary');
    const inspect = overlay.getByRole('button',{name:'检查段落',exact:true});
    await more.click();
    await expect(inspect).toBeVisible();
    await inspect.click();
    await expect(check()).toContainText('本段已有译文');
    await expect(overlay.locator('.result-footer')).toBeVisible();
    await overlay.getByTitle('在页面侧栏中显示').click({timeout:5000});
    await expect(overlay).toHaveAttribute('data-pi-view','sidebar');
    await page.setViewportSize({width:750,height:780});
    await more.click();
    await expect(inspect).toBeVisible();
    await inspect.click();
    await expect(check()).toContainText('本段已有译文');
    await expect.poll(async () => {
      const preview = await check().boundingBox();
      const sidebar = await overlay.locator('.surface.sidebar').boundingBox();
      return !!preview && !!sidebar && (preview.x + preview.width <= sidebar.x || sidebar.x + sidebar.width <= preview.x);
    }).toBe(true);
    await page.screenshot({path:info.outputPath('selection-inspection.png')});
    await check().locator('.check-close').click();
    await more.click();
    await overlay.locator('.correction-action').click();
    const draft = overlay.locator('.correction-text-part').first();
    await draft.fill('未保存的页面侧栏草稿');
    await message('inspect-paragraph');
    await expect(check()).toBeVisible();
    await draft.click();
    await draft.press('End');
    await draft.press('a');
    await expect(draft).toHaveValue('未保存的页面侧栏草稿a');
    await expect(check()).toBeVisible();
    expect(calls()).toEqual(before);
  });
});

test('paragraph inspection opens from the browser sidebar without switching language or starting a request', async ({}, info) => {
  await start();
  await clip('article-method');
  await expect(fallback()).toHaveText('查看 1 段译文');
  const before = calls();
  const side = await context.newPage();
  try {
    await side.setViewportSize({width:354,height:720});
    await side.goto('chrome-extension://' + extensionId + '/sidepanel.html');
    await page.bringToFront();
    await side.reload();
    await expect(side.locator('#bilingual-page-control')).toHaveAttribute('data-phase','complete');
    await openWebReadingMore(side);
    const inspect = side.locator('#bilingual-page-inspect');
    await expect(inspect).toBeVisible();
    await inspect.scrollIntoViewIfNeeded();
    await side.screenshot({path:info.outputPath('browser-inspection.png')});
    await inspect.click();
    await expect(check()).toContainText('点选要检查的原文');
    await page.locator('#article-method').click({position:{x:8,y:8}});
    await expect(check()).toContainText('网页限制了段落高度');
    await expect(check().locator('.check-source')).toContainText('The translator should process');
    await expect(check().locator('.check-translation')).toBeVisible();
    await expect(side.locator('#bilingual-page-control')).toHaveAttribute('data-phase','complete');
    await expect(side.locator('#bilingual-page-copy-menu')).not.toHaveAttribute('open','');
    await page.keyboard.press('Escape');
    await expect(check()).toBeHidden();
    expect(calls()).toEqual(before);
  } finally {
    await side.close();
  }
});

test('complex layout keeps the grid action in its track even when the website has no gutter', async () => {
  await createTracks();
  await page.locator('#grid').evaluate(el => el.style.gap = '0');
  await start();
  const before = calls();
  const output = page.locator('#article-method ' + panel);
  await output.hover();
  const more = output.locator('[data-action="more"]');
  await expect(more).toBeVisible();
  const position = await more.evaluate(el => {
    const box = el.getBoundingClientRect(), p = el.closest('p')!.getBoundingClientRect();
    const t = el.closest('[data-pi-bilingual-translation]')!.querySelector('[data-pi-bilingual-text]')!.getBoundingClientRect();
    return { inside:box.left >= p.left && box.right <= p.right, away:box.left >= t.right || box.right <= t.left };
  });
  expect(position).toEqual({inside:true,away:true});
  await more.click();
  await output.locator('[data-action="visibility"]').click();
  await expect(output.locator(body)).toBeHidden();
  await page.locator('#grid').evaluate(el => el.style.display = 'block');
  await expect(result('article-method').locator('[data-action="visibility"]')).toBeVisible();
  await expect(result('article-method').locator(body)).toBeHidden();
  expect(calls()).toEqual(before);
});

test('complex layout keeps a temporarily hidden source paired and never leaves a stray translation', async () => {
  await start();
  const before = calls();
  const p = page.locator('#article-method');
  const t = result('article-method');
  const original = await t.elementHandle();
  await p.evaluate(el => el.setAttribute('hidden',''));
  await expect(t).toBeHidden({timeout:2000});
  await page.locator('article').evaluate(el => el.append(document.createElement('hr')));
  await page.waitForTimeout(490);
  await p.evaluate(el => el.removeAttribute('hidden'));
  await expect(t).toBeVisible();
  await p.evaluate(el => el.style.display = 'none');
  await expect(t).toBeHidden();
  await p.evaluate(el => el.style.removeProperty('display'));
  await expect(t).toBeVisible();
  expect(await original!.evaluate(el => el.isConnected)).toBe(true);
  await expect(fallback()).toBeHidden();
  expect(calls()).toEqual(before);
});

test('complex layout reevaluates the previous result when only the next paragraph shifts', async () => {
  await start();
  const before = calls();
  const first = result('article-intro');
  const next = page.locator('#article-intro-repeat');
  await next.evaluate(el => {
    const t = el.previousElementSibling!.querySelector('[data-pi-bilingual-text]')!.getBoundingClientRect();
    el.style.transform = 'translateY(' + (t.top - el.getBoundingClientRect().top) + 'px)';
  });
  await expect(first).toHaveAttribute('data-pi-bilingual-obscured','',{timeout:2000});
  await fallback().click();
  await expect(check()).toContainText('译文与原文重叠');
  await next.evaluate(el => el.style.removeProperty('transform'));
  await expect(check()).toBeHidden();
  await expect(fallback()).toBeHidden();
  await expect(first).toBeVisible();
  expect(calls()).toEqual(before);
});

test('revealed prose cancels delayed copies after folding, editing a later row or clearing the task', async () => {
  await page.locator('article').evaluate(a => {
    const section = document.createElement('section');
    section.id = 'large-fold';
    section.hidden = true;
    const template = document.getElementById('article-method')!;
    for (let i = 0; i < 96; i++) {
      const p = document.createElement('p');
      p.id = 'duplicate-' + i;
      p.textContent = template.textContent;
      section.append(p);
    }
    a.prepend(section);
  });
  await start();
  const before = calls();
  const section = page.locator('#large-fold');
  const initial = await section.evaluate(el => new Promise<number>(resolve => {
    const observer = new MutationObserver(() => {
      const count = el.querySelectorAll('[data-pi-bilingual-translation]').length;
      if (!count) return;
      observer.disconnect();
      el.setAttribute('hidden','');
      const editor = document.getElementById('duplicate-95')!;
      editor.contentEditable = 'plaintext-only';
      editor.textContent = 'Unsent draft written while earlier rows were settling.';
      resolve(count);
    });
    observer.observe(el, {childList:true});
    el.removeAttribute('hidden');
  }));
  expect(initial).toBeGreaterThan(0);
  expect(initial).toBeLessThan(96);
  await page.waitForTimeout(580);
  await expect(section.locator(panel)).toHaveCount(initial);
  await section.evaluate(el => el.removeAttribute('hidden'));
  await expect(section.locator(panel)).toHaveCount(95);
  await expect(result('duplicate-95')).toHaveCount(0);
  await expect(fallback()).toBeHidden();
  await section.evaluate(el => {
    const copy = el.querySelector('p')!;
    const hidden = document.createElement('section');
    hidden.hidden = true;
    for (let i = 0; i < 96; i++) hidden.append(copy.cloneNode(true));
    el.append(hidden);
    hidden.hidden = false;
  });
  await message('clear');
  await page.waitForTimeout(520);
  await expect(page.locator(panel)).toHaveCount(0);
  await expect(page.locator('#duplicate-95')).toHaveText('Unsent draft written while earlier rows were settling.');
  expect(calls()).toEqual(before);
});

test('revealed prose handles a CSS-only disclosure without sending a request or counting blocked fields', async () => {
  await page.evaluate(() => {
    const css = document.createElement('style');
    css.textContent = '.folded-copy{display:none}';
    document.head.append(css);
    const article = document.querySelector('article')!;
    article.insertAdjacentHTML('afterbegin','<section class="folded-copy" id="css-fold"><p id="match-css"></p>' +
      '<p id="css-new">Only the visible paragraph needs to appear in the local list after the reader opens this disclosure.</p>' +
      '<div role="paragraph" data-private="true">Private note in a disclosure should not even appear in the paragraph list.</div></section>');
    document.getElementById('match-css')!.textContent = document.getElementById('article-method')!.textContent;
  });
  await start();
  const before = calls();
  const fold = page.locator('#css-fold');
  await fold.evaluate(el => el.classList.remove('folded-copy'));
  await expect(result('match-css')).toBeVisible({timeout:2200});
  await expect(fallback()).toHaveText('检查 1 段');
  await fallback().click();
  await expect(check().locator('.check-source')).toContainText('Only the visible paragraph');
  await fold.evaluate(el => el.classList.add('folded-copy'));
  await expect(check()).toBeHidden();
  await expect(fallback()).toBeHidden();
  await fold.evaluate(el => el.classList.remove('folded-copy'));
  await expect(fallback()).toHaveText('检查 1 段');
  await page.locator('article').evaluate(el => el.append(document.createElement('hr')));
  await page.waitForTimeout(630);
  await expect(fold.locator(panel)).toHaveCount(1);
  expect(calls()).toEqual(before);
});

test('paragraph inspection never offers the concealed English source when selecting a translation-only grid cell', async () => {
  await withShortcut(async () => {
    await createTracks();
    await start();
    const before = calls();
    const overlay = page.locator('#tex-selection-translator-root');
    await message('display-translation');
    await selectElementText('#article-method');
    await page.waitForTimeout(540);
    await expect(overlay.locator('.trigger')).toBeHidden({timeout:1700});
    await page.evaluate(() => window.getSelection()?.removeAllRanges());
    await message('display-bilingual');
    await selectElementText('#article-method');
    await expect(overlay.locator('.trigger')).toBeVisible();
    expect(calls()).toEqual(before);
  });
});

test('paragraph inspection avoids the source near the bottom edge without scrolling or moving the reading bar', async () => {
  await page.locator('main').evaluate(el => el.style.paddingTop = '800px');
  await start();
  const before = calls();
  await clip('article-method');
  await expect(fallback()).toBeVisible();
  const position = await page.locator('#article-method').evaluate(async el => {
    window.scrollBy({top:el.getBoundingClientRect().top - (innerHeight - 192),behavior:'instant'});
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    return {scrollY,top:el.getBoundingClientRect().top};
  });
  const button = await fallback().boundingBox();
  await fallback().click();
  await expect(check().locator('.check-source')).toContainText('The translator should process');
  await expect.poll(async () => {
    const preview = await check().boundingBox();
    return !!preview && preview.y >= 8 && preview.y + preview.height <= position.top - 4;
  }, {timeout:2200}).toBe(true);
  expect(await page.evaluate(() => scrollY)).toBe(position.scrollY);
  expect((await fallback().boundingBox())!.y).toBeCloseTo(button!.y,0);
  await page.keyboard.press('Escape');
  await expect(fallback()).toBeFocused();
  expect(calls()).toEqual(before);
});
