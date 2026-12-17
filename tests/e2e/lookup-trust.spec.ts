import type { Page } from '@playwright/test';
import { openTranslationMore } from './support/translation-controls';
import {
  context, expect, extensionId, installEdgeExtensionHooks, OVERLEAF_FIXTURE_URL, page, replaceStoredApiKeys,
  selectElementText, setStoredSidebarMode, test, textRequests, visionRequests,
} from './support/edge-extension-fixture';

installEdgeExtensionHooks({ offline: true });
const requests = () => textRequests.length + visionRequests.length;
const fixtureKeys = { default: 'e2e-key', 'vision-e2e': 'e2e-vision-key' };
const overlay = () => page.locator('#tex-selection-translator-root');
const worker = () => context.serviceWorkers()[0]!;

// Closing the test tab alone leaves Edge's native panel observing subsequent
// tests in this same isolated window, which can steal the next floating trigger.
async function closeNativePanel() {
  await worker().evaluate(async () => {
    const api = (globalThis as any).chrome;
    if (api.sidePanel?.close) {
      const window = await api.windows.getCurrent();
      await api.sidePanel.close({windowId:window.id}).catch(() => undefined);
    }
  });
}

async function signalPanel(notification: Record<string,string>) {
  await worker().evaluate(async ({url, notification}) => {
    const api = (globalThis as any).chrome;
    const [source] = await api.tabs.query({url});
    await api.tabs.sendMessage(source.id,notification);
  },{url:OVERLEAF_FIXTURE_URL,notification});
}

async function extensionPage() {
  const panel = await context.newPage();
  await panel.goto(`chrome-extension://${extensionId}/options.html`);
  return panel;
}
async function selectWord(word: string, prefix = 'This ', suffix = ' supports the language.') {
  await page.bringToFront();
  await page.locator('#lookup-source').evaluate((p, {word,prefix,suffix}) => {
    const span = document.createElement('span');
    span.id = 'selected-word';
    span.textContent = word;
    p.replaceChildren(prefix, span, suffix);
  }, {word,prefix,suffix});
  await expect(overlay()).toHaveCount(1);
  await selectElementText('#selected-word');
  await expect(overlay()).toHaveAttribute('data-pi-view', 'trigger');
  await overlay().locator('.trigger').click();
  await expect(overlay().locator('.lexical-meaning')).toBeVisible();
}
async function confirmTerm(panel: Page, source: string, target: string, pageUrl = OVERLEAF_FIXTURE_URL) {
  const saved = await panel.evaluate(({ pageUrl, source, target }) =>
    (globalThis as any).chrome.runtime.sendMessage({
      type: 'UPSERT_DOCUMENT_TERM', payload: { pageUrl, term: { source, target } },
    }), { pageUrl, source, target });
  expect(saved.ok).toBe(true);
}
async function translate(panel: Page, text: string, pageUrl = OVERLEAF_FIXTURE_URL, targetLanguage = 'zh-CN') {
  return panel.evaluate(async ({ pageUrl, text, targetLanguage }) => {
    const response = await (globalThis as any).chrome.runtime.sendMessage({
      type: 'TRANSLATE_SELECTION', payload: {
        requestId: crypto.randomUUID(), text, pageUrl, targetLanguage, sourceLanguage: 'auto',
        style: 'academic', contentMode: 'plain',
      },
    });
    return response.ok ? response.data.result : response.error;
  }, { pageUrl, text, targetLanguage });
}

test('exact document terms win in the floating view and both sidebars, including on an unconfigured device', async ({}, info) => {
  const before = requests();
  await replaceStoredApiKeys({});
  await setStoredSidebarMode('floating');
  const panel = await extensionPage();
  try {
    await page.goto(OVERLEAF_FIXTURE_URL);
    await selectWord('compiler');
    await expect(overlay().locator('.lexical-meaning')).toContainText('编译器');
    await expect(overlay().locator('.lexical-label')).toHaveText('本地词表');
    await page.keyboard.press('Escape');
    await confirmTerm(panel, 'compiler', '编译程序');
    await selectWord('compiler');
    await expect(overlay().locator('.lexical-label')).toHaveText('本文术语');
    await expect(overlay().locator('.lexical-meaning')).toHaveText('编译程序');
    await expect(overlay().locator('.offline-setup-hint')).toHaveCount(0);
    await expect(overlay()).not.toContainText('术语待核对');
    await expect(overlay().locator('.applied-terms')).toHaveCount(0);
    await overlay().locator('.lookup-view-switch').getByTitle('查看译文').click();
    await expect(overlay().locator('.applied-terms > summary')).toContainText('本文 1');
    await overlay().locator('.lookup-view-switch').getByTitle('查看释义').click();
    await expect(overlay().locator('.lexical-label')).toHaveText('本文术语');
    await overlay().locator('.lexical-lookup').screenshot({path:info.outputPath('confirmed-word.png')});
    await overlay().getByTitle('在页面侧栏中显示').click();
    await expect(overlay()).toHaveAttribute('data-pi-view', 'sidebar');
    await expect(overlay().locator('.lexical-label')).toHaveText('本文术语');
    await expect(overlay().locator('.lexical-meaning')).toHaveText('编译程序');
    await overlay().locator('details.more > summary').click();
    await overlay().getByRole('button', {name:'在浏览器侧栏中显示',exact:true}).click();
    await panel.goto(`chrome-extension://${extensionId}/sidepanel.html`);
    await page.bringToFront();
    await expect(panel.locator('#translation-heading')).toHaveText('本文术语');
    await expect(panel.locator('#translation-text')).toHaveText('编译程序');
    await expect(panel.locator('#save-vocabulary-word')).toBeVisible();
    await panel.setViewportSize({width:364,height:480});
    await expect(panel.locator('#source-text')).toHaveText('compiler');
    await expect(panel.locator('#source-section h2')).toBeHidden();
    expect(await panel.locator('#source-text').evaluate(node=>{
      const word=node.getBoundingClientRect();
      const star=document.querySelector('#save-vocabulary-word')!.getBoundingClientRect();
      return word.right<=star.left && word.bottom>star.top && star.bottom>word.top;
    })).toBe(true);
    await panel.setViewportSize({width:290,height:460});
    await expect(panel.locator('#save-vocabulary-word')).toBeInViewport();
    expect(await panel.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    expect(requests()).toBe(before);
  } finally {
    await panel.close();
    await closeNativePanel();
    await replaceStoredApiKeys(fixtureKeys);
    await setStoredSidebarMode('floating');
  }
});

test('opening settings does not change support for installed language packs or start a translator automatically', async () => {
  const before = requests();
  const panel = await extensionPage();
  await page.goto(OVERLEAF_FIXTURE_URL);
  const saved = await worker().evaluate(async () => {
    const g = globalThis as any;
    const c = g.chrome;
    const { extensionSettings } = await c.storage.local.get('extensionSettings');
    g.savedLookupGlobals = { Translator: g.Translator, LanguageDetector: g.LanguageDetector };
    g.installed = false;
    g.localTranslations = 0;
    g.createdTranslators = 0;
    g.LanguageDetector = { availability: async () => 'unavailable' };
    g.Translator = {
      availability: async () => g.installed ? 'available' : 'downloadable',
      create: async () => {
        g.createdTranslators++;
        return { translate: async () => { g.localTranslations++; return '已达到平衡。'; }, destroy(){} };
      },
    };
    return extensionSettings;
  });
  const configure = async (onboardingCompleted: boolean) => worker().evaluate(async ({ saved, onboardingCompleted }) => {
    const c = (globalThis as any).chrome;
    const apiBaseUrl = 'https://api.deepseek.com';
    await c.storage.local.set({ extensionSettings: {
      ...saved, onboardingCompleted, apiBaseUrl,
      apiProfiles: saved.apiProfiles.map((p: any) => p.id === 'default' ? { ...p, apiBaseUrl } : p),
    } });
  }, { saved, onboardingCompleted });
  const counts = () => worker().evaluate(() => [(globalThis as any).createdTranslators, (globalThis as any).localTranslations]);
  const sentence = 'The system is now in equilibrium.';
  try {
    await replaceStoredApiKeys({});
    await configure(false);
    await panel.reload();
    await expect(panel.locator('#onboarding-dialog')).toBeVisible();
    await expect(panel.locator('#onboarding-preset')).toBeVisible();
    await expect(panel.locator('#onboarding-api-key')).toBeVisible();
    expect(await counts()).toEqual([0,0]);
    expect((await translate(panel, sentence)).code).toBe('NO_API_KEY');
    expect(await counts()).toEqual([0,0]);
    await worker().evaluate(() => { (globalThis as any).installed = true; });
    expect((await translate(panel, sentence)).offlineEngine).toBe('browser-ai');
    await panel.locator('#onboarding-later').click();
    await panel.locator('#onboarding-later-confirm').click();
    await expect(panel.locator('#onboarding-dialog')).toBeHidden();
    expect(await counts()).toEqual([1,1]);
    expect((await translate(panel, sentence)).offlineEngine).toBe('browser-ai');
    await panel.locator('#resume-paused-setup').click();
    await panel.locator('#onboarding-skip').click();
    await expect(panel.locator('#status')).toContainText('已进入完整设置');
    expect(await counts()).toEqual([2,2]);
    expect((await translate(panel, sentence)).offlineEngine).toBe('browser-ai');
    await page.goto('about:blank');
    const sidebar = await openEmptySidebar();
    try {
      await expect(sidebar.locator('#empty-setup')).toBeVisible();
      await sidebar.locator('#quick-lookup-input').fill('compiler');
      await expect(sidebar.locator('#quick-lookup-result')).toContainText('编译器');
      await expect(sidebar.locator('#quick-lookup-result')).not.toContainText('AI 精译');
      expect(await counts()).toEqual([3,3]);
      await replaceStoredApiKeys(fixtureKeys);
      await expect(sidebar.locator('#empty-setup')).toHaveText('授权接口');
      // The overleaf.com fixture endpoint already has scoped access, unlike the
      // default provider in this clean profile. Neither check requests permission.
      await worker().evaluate(async settings => {
        await (globalThis as any).chrome.storage.local.set({extensionSettings:settings});
      },saved);
      await expect(sidebar.locator('#empty-setup')).toBeHidden();
      await expect(sidebar.locator('#quick-lookup-input')).toHaveValue('compiler');
    } finally { await sidebar.close(); }
    expect(requests()).toBe(before);
  } finally {
    await panel.close();
    await worker().evaluate(async settings => {
      const g = globalThis as any;
      await g.chrome.storage.local.set({ extensionSettings: settings });
      Object.assign(g, g.savedLookupGlobals);
      delete g.savedLookupGlobals;
      delete g.installed;
      delete g.createdTranslators;
      delete g.localTranslations;
    }, saved);
    await replaceStoredApiKeys(fixtureKeys);
  }
});

// Only the isolated test worker and local fixtures are used here. Preserve
// existing settings and records even if an interaction fails mid-test.
async function personalFixture() {
  const saved=await worker().evaluate(async()=>{
    const local=(globalThis as any).chrome.storage.local;
    const before=await local.get(['extensionSettings','documentTranslationMemoryV1','piVocabularyBookV1']);
    await local.set({documentTranslationMemoryV1:{},piVocabularyBookV1:[],extensionSettings:{
      ...before.extensionSettings,sourceLanguage:'auto',targetLanguage:'zh-CN',contentMode:'auto',
      sidebarMode:'floating',contextMode:'sentence',enableSessionCache:true,academicGlossary:[],
      glossaryProfiles:[],activeGlossaryProfileId:'general',documentGlossaryProfiles:{},
      purposePreferences:{purposes:['research'],researchField:'机器学习',useFieldInTranslation:true},
    }});
    return before;
  });
  await replaceStoredApiKeys({});
  return async()=>{
    await closeNativePanel();
    await worker().evaluate(async before=>{
      const local=(globalThis as any).chrome.storage.local;
      await local.remove(['documentTranslationMemoryV1','piVocabularyBookV1']);
      await local.set(before);
    },saved);
    await replaceStoredApiKeys(fixtureKeys);
  };
}
async function personalSetting(patch: Record<string,unknown>) {
  await worker().evaluate(async patch=>{
    const local=(globalThis as any).chrome.storage.local;
    const {extensionSettings}=await local.get('extensionSettings');
    await local.set({extensionSettings:{...extensionSettings,...patch}});
  },patch);
}
const personalProfile = {
  activeGlossaryProfileId:'work',glossaryProfiles:[
    {id:'work',name:'实验室',entries:[{source:'kernel',target:'实验室约定的核'}]},
  ],
};

test('a remounted browser sidebar cannot take a new selection away from floating mode',async()=>{
  const restore=await personalFixture();
  const panel=await context.newPage();
  const count=requests();
  try{
    await page.goto(OVERLEAF_FIXTURE_URL);
    await selectWord('kernel');
    await page.keyboard.press('Escape');
    const tab=await worker().evaluate(async url=>{
      const [sender]=await (globalThis as any).chrome.tabs.query({url});
      return {id:sender.id,windowId:sender.windowId,url:sender.url};
    },OVERLEAF_FIXTURE_URL);
    // An extension tab stands in for a browser-owned panel. While that tab
    // starts, its active web tab is still the page that owns the selection.
    await panel.addInitScript(source=>{
      const g=globalThis as any,tabs=g.chrome.tabs;
      const query=tabs.query.bind(tabs),send=tabs.sendMessage.bind(tabs);
      tabs.query=(opts:any,...rest:any[])=>opts?.active&&opts?.currentWindow
        ? Promise.resolve([source]) : query(opts,...rest);
      tabs.sendMessage=async(id:number,message:any,...rest:any[])=>{
        const result=await send(id,message,...rest);
        if(id===source.id&&message.type==='BROWSER_SIDEBAR_ACTIVE'){
          g.mounted=message.passive??'forced';
        }
        return result;
      };
    },tab);
    await page.locator('#lookup-source').evaluate(p=>{p.textContent='variational inference'});
    await selectElementText('#lookup-source');
    await expect(overlay()).toHaveAttribute('data-pi-view','trigger');
    await panel.goto(`chrome-extension://${extensionId}/sidepanel.html`);
    await expect.poll(()=>panel.evaluate(()=>(window as any).mounted)).toMatch(/^(resume|tab)$/u);
    await page.bringToFront();
    await expect(overlay()).toHaveAttribute('data-pi-view','trigger');
    await overlay().locator('.trigger').click();
    await expect(overlay().locator('.lexical-meaning')).toHaveText('变分推断');
    expect(requests()).toBe(count);
  }finally{await panel.close();await restore();}
});

test('personal reading follows the sentence and profile in a floating lookup and both sidebars',async({},info)=>{
  const restore=await personalFixture(),panel=await extensionPage();
  const calls=requests();
  try{
    await page.goto(OVERLEAF_FIXTURE_URL);
    await selectWord('variational inference');
    await expect(overlay().locator('.lexical-label')).toHaveText('本地短语');
    await expect(overlay().locator('.lexical-meaning')).toHaveText('变分推断');
    await page.keyboard.press('Escape');
    await selectWord('kernel','The Linux ',' manages device drivers.');
    await expect(overlay().locator('.lexical-label')).toHaveText('本句参考');
    await expect(overlay().locator('.lexical-meaning')).toHaveText('内核');
    await overlay().locator('.surface').first().screenshot({path:info.outputPath('sentence.png')});
    await page.keyboard.press('Escape');
    expect(await translate(panel,'kernel')).toMatchObject({translatedText:'核函数',lookupBasis:'field'});
    await personalSetting({contextMode:'off',purposePreferences:{purposes:['research'],researchField:'机器学习'}});
    expect((await translate(panel,'kernel')).lookupBasis).toBeUndefined();
    await personalSetting(personalProfile);
    // With a configured provider, a saved exact match still needs no request.
    await replaceStoredApiKeys(fixtureKeys);
    await selectWord('kernel','The Linux ',' manages device drivers.');
    await expect(overlay().locator('.lexical-label')).toHaveText('我的术语');
    await expect(overlay().locator('.lexical-meaning')).toHaveText('实验室约定的核');
    await expect(overlay().locator('.applied-terms,.offline-setup-hint')).toHaveCount(0);
    await overlay().getByTitle('在页面侧栏中显示').click();
    await expect(overlay()).toHaveAttribute('data-pi-view','sidebar');
    await expect(overlay().locator('.lexical-label')).toHaveText('我的术语');
    await overlay().locator('.lexical-lookup').screenshot({path:info.outputPath('page-sidebar.png')});
    await openTranslationMore(overlay());
    await overlay().getByRole('button',{name:'在浏览器侧栏中显示',exact:true}).click();
    await panel.setViewportSize({width:360,height:610});
    await panel.goto(`chrome-extension://${extensionId}/sidepanel.html`);
    await page.bringToFront();
    await expect(panel.locator('#translation-heading')).toHaveText('我的术语');
    await expect(panel.locator('#translation-text')).toHaveText('实验室约定的核');
    expect(await panel.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await panel.screenshot({path:info.outputPath('browser-sidebar.png')});
    expect(requests()).toBe(calls);
  }finally{await panel.close();await restore();}
});

test('personal reading remembers an explicit correction only for this paper and yields to a confirmed term',async()=>{
  const restore=await personalFixture(),panel=await extensionPage();
  const calls=requests();
  try{
    await page.goto(OVERLEAF_FIXTURE_URL);
    await selectWord('kernel');
    await openTranslationMore(overlay());
    await overlay().getByRole('button',{name:'修正译文'}).click();
    const scope=overlay().getByRole('combobox',{name:'修正译文的保存范围'});
    await expect(scope).toHaveValue('current');
    await scope.selectOption('document');
    await overlay().getByRole('textbox',{name:'可编辑译文第 1 段'}).fill('核算子');
    await overlay().getByRole('button',{name:'保存',exact:true}).click();
    await expect(overlay().getByRole('button',{name:'撤销上次译文修正'})).toBeVisible();
    await page.keyboard.press('Escape');
    await personalSetting(personalProfile);
    await selectWord('kernel');
    await expect(overlay().locator('.lexical-label')).toHaveText('本文修正');
    await expect(overlay().locator('.lexical-meaning')).toHaveText('核算子');
    // A lookup opened from a saved edit has a new request ID. Undo must restore
    // both the visible text and the earlier document preference after closing.
    await openTranslationMore(overlay());
    await overlay().getByRole('button',{name:'修正译文'}).click();
    await scope.selectOption('document');
    await overlay().getByRole('textbox',{name:'可编辑译文第 1 段'}).fill('核算子第二稿');
    await overlay().getByRole('button',{name:'保存',exact:true}).click();
    const undo=overlay().getByRole('button',{name:'撤销上次译文修正'});
    await undo.click();
    await expect(undo).toBeHidden();
    await page.keyboard.press('Escape');
    await selectWord('kernel');
    await expect(overlay().locator('.lexical-label')).toHaveText('本文修正');
    await expect(overlay().locator('.lexical-meaning')).toHaveText('核算子');
    await page.keyboard.press('Escape');
    expect(await translate(panel,'kernel','https://www.overleaf.com/project/other')).toMatchObject({
      offlineEngine:'glossary',translatedText:'实验室约定的核',
    });
    await confirmTerm(panel,'kernel','核映射');
    expect(await translate(panel,'kernel')).toMatchObject({offlineEngine:'document-term',translatedText:'核映射'});
    expect(requests()).toBe(calls);
  }finally{await panel.close();await restore();}
});

test('personal reading refreshes an open quick lookup without replacing input or sending a request',async({},info)=>{
  const restore=await personalFixture(),popup=await context.newPage();
  const calls=requests();
  try{
    await popup.goto(`chrome-extension://${extensionId}/popup.html`);
    const input=popup.locator('#quick-lookup-input'),panel=popup.locator('#quick-lookup-result');
    const badge=panel.locator('.pi-quick-lookup-badge'),body=panel.locator('.pi-quick-lookup-body');
    const values=[{word:'kernel',meaning:'收藏的核'},{word:'xylomancy',meaning:'木占术'}].map(({word,meaning})=>({
      word,meaning,key:word,targetLanguage:'zh-CN',lookupCount:1,createdAt:1,updatedAt:1,
    }));
    await worker().evaluate(async values=>(globalThis as any).chrome.storage.local.set({piVocabularyBookV1:values}),values);
    await input.fill('kernel');
    await expect(badge).toHaveText('领域参考');
    await expect(body).toHaveText('核函数');
    await expect(panel.locator('.pi-quick-lookup-saved')).toHaveText('生词本 · 收藏的核');
    await personalSetting(personalProfile);
    await expect(input).toHaveValue('kernel');
    await expect(badge).toHaveText('我的术语');
    await expect(body).toHaveText('实验室约定的核');
    await expect(panel.locator('.pi-quick-lookup-saved')).toHaveText('生词本 · 收藏的核');
    await expect(panel.locator('.pi-quick-lookup-senses')).toBeHidden();
    await panel.screenshot({path:info.outputPath('quick-reference.png')});
    await panel.locator('.pi-quick-lookup-extra > summary').click();
    await expect(panel.locator('.pi-quick-lookup-senses')).toBeVisible();
    await expect(panel.locator('.pi-quick-lookup-senses')).toContainText('内核');
    await input.fill('xylomancy');
    await expect(badge).toHaveText('收藏参考');
    await expect(body).toHaveText('木占术');
    await expect(panel.locator('.pi-quick-lookup-vocab')).toHaveAttribute('aria-pressed','true');
    await input.fill('kernel');await input.fill('variational inference');
    await expect(body).toHaveText('变分推断');
    await expect(badge).toHaveText('本地短语');
    await input.clear();
    await expect(panel).toBeHidden();
    expect(await worker().evaluate(async()=>(
      await (globalThis as any).chrome.storage.local.get('piVocabularyBookV1')).piVocabularyBookV1)).toEqual(values);
    expect(requests()).toBe(calls);
  }finally{await popup.close();await restore();}
});

async function openEmptySidebar() {
  const sidebar = await context.newPage();
  await sidebar.goto(`chrome-extension://${extensionId}/sidepanel.html`);
  return sidebar;
}

test('confirmed selections take priority over the API and cached translations only for the given document and language', async () => {
  const panel = await extensionPage();
  const source = 'https://www.overleaf.com/project/cache-isolated';
  try {
    const before = requests();
    // Start in a clean document with the same empty glossary as the other
    // project. Earlier tests having populated the fixture must not mask reuse.
    const original = await translate(panel, 'reader', source);
    expect(requests()).toBe(before + 1);
    expect(original.translatedText).not.toEqual('阅览器');
    expect(await translate(panel,'reader',source+'#methods')).toMatchObject({cached:true,documentId:original.documentId});
    expect(requests()).toBe(before+1);
    await replaceStoredApiKeys({});
    const other=await translate(panel,'reader','https://www.overleaf.com/project/different-isolated');
    expect(other).toMatchObject({cached:false,offlineEngine:'lexicon'});
    expect(other.documentId).not.toBe(original.documentId);
    await replaceStoredApiKeys(fixtureKeys);
    await confirmTerm(panel, 'reader', '阅览器', source);
    expect(await translate(panel, 'Reader', source)).toMatchObject({
      translatedText: '阅览器', offlineEngine: 'document-term',
      appliedGlossaryTerms: [{source: 'reader', target: '阅览器', scope: 'document'}],
    });
    await confirmTerm(panel, 'reader', '阅读客户端',source);
    expect((await translate(panel, 'reader',source)).translatedText).toBe('阅读客户端');
    await confirmTerm(panel, 'code generation', '代码生成',source);
    expect((await translate(panel, 'code  generation',source)).translatedText).toBe('代码生成');
    expect(requests()).toBe(before + 1);
    await replaceStoredApiKeys({});
    for (const url of ['https://www.overleaf.com/project/unrelated', 'chrome-extension://pi-quick-lookup/']) {
      expect((await translate(panel, 'reader', url)).offlineEngine).toBe('lexicon');
    }
    expect((await translate(panel, 'reader',source,'es')).code).toBe('NO_API_KEY');
    const plural = await translate(panel, 'readers',source);
    expect(plural).toMatchObject({ offlineEngine: 'lexicon', lookupLemma: 'reader' });
    expect(plural.lexicalLookup.pronunciation).toBeUndefined();
    expect((await translate(panel, 'A reader processes the source.')).code).toBe('NO_API_KEY');
    expect(requests()).toBe(before + 1);
  } finally {
    await panel.close();
    await replaceStoredApiKeys(fixtureKeys);
  }
});

const savedWords = () => worker().evaluate(async () => {
  const { piVocabularyBookV1 } = await (globalThis as any).chrome.storage.local.get('piVocabularyBookV1');
  return piVocabularyBookV1 ?? [];
});

for (const mode of ['sentence', 'paragraph'] as const) {
  test(`personal reading follows the selected occurrence of a repeated word in ${mode} mode`, async () => {
    const restore = await personalFixture();
    const panel = await context.newPage();
    const calls = requests();
    try {
      await personalSetting({contextMode: mode});
      await page.goto(OVERLEAF_FIXTURE_URL);
      await page.bringToFront();
      await page.locator('#lookup-source').evaluate(p => {
        p.innerHTML = 'On Linux, the <span id="linux">kernel</span> manages system calls.  ' +
          'We use a <em>convolution</em> \n <strong id="filter">kernel</strong> for smoothing. ' +
          'For the SVM, a Gaussian <span id="svm">kernel</span> works best.';
      });
      await selectElementText('#filter');
      await overlay().locator('.trigger').click();
      const meaning = overlay().locator('.lexical-meaning');
      await expect(meaning).toHaveText('卷积核');
      await expect(overlay().locator('.lexical-label')).toHaveText('本句参考');
      const star = overlay().locator('.lexical-vocab');
      await star.click();
      await expect(star).toHaveAttribute('aria-pressed','true');
      const saved = (await savedWords()).find((word:any) => word.key === 'kernel');
      expect(saved?.contextSentence).toBe('We use a convolution kernel for smoothing.');
      await overlay().getByTitle('在页面侧栏中显示').click();
      await expect(overlay()).toHaveAttribute('data-pi-view','sidebar');
      await selectElementText('#linux');
      await expect(meaning).toHaveText('内核');
      await selectElementText('#svm');
      await expect(meaning).toHaveText('核函数');
      await openTranslationMore(overlay());
      await overlay().getByRole('button',{name:'在浏览器侧栏中显示',exact:true}).click();
      await panel.goto(`chrome-extension://${extensionId}/sidepanel.html`);
      await page.bringToFront();
      const text = panel.locator('#translation-text');
      await expect(text).toHaveText('核函数');
      await selectElementText('#filter');
      await expect(text).toHaveText('卷积核');
      await selectElementText('#linux');
      await expect(text).toHaveText('内核');
      // Two occurrences inside one text node, backwards and forwards.
      await page.locator('#lookup-source').evaluate(p => {
        p.textContent = 'The kernel handles device drivers. We select the convolution kernel.';
        const node = p.firstChild as Text;
        const end = node.data.lastIndexOf('kernel');
        window.getSelection()!.setBaseAndExtent(node, end + 6, node, end);
      });
      await expect(text).toHaveText('卷积核');
      await page.locator('#lookup-source').evaluate(p => {
        const node = p.firstChild as Text;
        const start = node.data.indexOf('kernel');
        window.getSelection()!.setBaseAndExtent(node, start, node, start + 6);
      });
      await expect(text).toHaveText('内核');
      expect(requests()).toBe(calls);
    } finally {
      await panel.close();
      await restore();
    }
  });
}

test('CSS-hidden alternatives stay out of the lookup and saved example', async () => {
  const restore = await personalFixture();
  const calls = requests();
  try {
    await page.goto(OVERLEAF_FIXTURE_URL);
    await page.locator('#lookup-source').evaluate(p => {
      const article = document.createElement('article');
      article.innerHTML = '<style>.other-language { display: none }</style>' +
        '<p><span class="other-language">Linux </span>Apply a ' +
        '<span style="display:contents">convolution</span> <strong id="selected-kernel">kernel</strong>' +
        ' for smoothing<span style="visibility:hidden"> Gaussian.</span></p>' +
        '<p><span style="opacity:0">The sample size </span>We <em id="selected-sample">sample</em>' +
        ' independently<span style="content-visibility:hidden"> from each training sample</span></p>';
      p.before(article);
    });
    for (const [word, meaning, sentence] of [
      ['kernel', '卷积核', 'Apply a convolution kernel for smoothing'],
      ['sample', '采样', 'We sample independently'],
    ] as const) {
      await selectElementText('#selected-' + word);
      await overlay().locator('.trigger').click();
      await expect(overlay().locator('.lexical-meaning')).toHaveText(meaning);
      await expect(overlay().locator('.lexical-label')).toHaveText('本句参考');
      const star = overlay().locator('.lexical-vocab');
      await star.click();
      await expect(star).toHaveAttribute('aria-pressed', 'true');
      const saved = (await savedWords()).find((entry: any) => entry.key === word);
      expect(saved?.contextSentence).toBe(sentence);
      await page.keyboard.press('Escape');
    }
    expect(requests()).toBe(calls);
  } finally {
    await restore();
  }
});

test('personal reading does not take context from a control, hidden text, or a disabled setting',async()=>{
  const restore = await personalFixture();
  const calls = requests();
  try {
    await page.goto(OVERLEAF_FIXTURE_URL);
    await page.locator('#lookup-source').evaluate(p => {
      const div = document.createElement('div');
      div.innerHTML = '<button>Linux</button>Apply a convolution <em><span id="actual">kernel</span></em>' +
        '<span hidden> Gaussian kernel</span><span data-private="true"> on Linux.</span>';
      p.before(div);
    });
    await selectElementText('#actual');
    await overlay().locator('.trigger').click();
    await expect(overlay().locator('.lexical-label')).toHaveText('本句参考');
    await expect(overlay().locator('.lexical-meaning')).toHaveText('卷积核');
    await page.keyboard.press('Escape');
    await personalSetting({contextMode:'off'});
    await page.goto(OVERLEAF_FIXTURE_URL);
    await selectWord('kernel','The Linux kernel is active. Apply the convolution ',', then filter the image.');
    await expect(overlay().locator('.lexical-label')).toHaveText('领域参考');
    await expect(overlay().locator('.lexical-meaning')).toHaveText('核函数');
    expect(requests()).toBe(calls);
  } finally {
    await restore();
  }
});

test('a saved word follows two distinct quotes across the floating view and both sidebars without toggling off', async ({}, info) => {
  const count = requests();
  const url = 'https://www.overleaf.com/project/another-vocabulary-article';
  const extra = new Set<Page>();
  await replaceStoredApiKeys({});
  await setStoredSidebarMode('floating');
  const openBook = async (where: Page) => {
    const opened = context.waitForEvent('page');
    await where.getByRole('button', {name:'查看生词本',exact:true}).click();
    const library = await opened;
    extra.add(library);
    await expect(library.locator('#vocabulary-book-search')).toHaveValue('controller');
    expect(library.url()).not.toMatch(/controller|overleaf/iu);
    return library;
  };
  try {
    await page.goto(OVERLEAF_FIXTURE_URL);
    await selectWord('controller');
    const star = overlay().locator('.lexical-vocab');
    const choices = overlay().locator('.pi-vocabulary-choices');
    await expect(star).toHaveAttribute('aria-pressed','false');
    await star.click();
    await expect(star).toHaveAttribute('aria-pressed','true');
    const original = (await savedWords()).find((item: any) => item.key === 'controller');
    expect(original).toMatchObject({origin:{kind:'web'},sourceUrl:OVERLEAF_FIXTURE_URL});
    await star.click();
    await expect(choices).toContainText('此处已收藏');
    await expect(choices).not.toContainText('移除');
    await page.keyboard.press('Escape');
    await expect(choices).toHaveCount(0);
    await expect(star).toBeFocused();
    await expect(star).toHaveAttribute('aria-pressed','true');
    await overlay().getByTitle('在页面侧栏中显示').click();
    await expect(overlay()).toHaveAttribute('data-pi-view', 'sidebar');
    await star.click();
    await expect(choices).toContainText('此处已收藏');
    const first = await openBook(page);
    const firstRow = first.locator('[data-vocabulary-key="controller"]');
    await firstRow.getByRole('button', {name:'写笔记'}).click();
    const draft = first.locator('.saved-web-excerpt-editor textarea[name=note]');
    await draft.fill('第一篇未保存的笔记');
    await page.route(url, route => route.fulfill({contentType:'text/html; charset=utf-8',
      body:'<title>Network architecture</title><p id="lookup-source">Other system</p>'}),{times:1});
    await setStoredSidebarMode('floating');
    await page.goto(url);
    await expect(overlay()).toHaveCount(1);
    // Simulate a native panel's delayed activation from the previous article.
    await worker().evaluate(async url => {
      const api=(globalThis as any).chrome;
      const [source]=await api.tabs.query({url});
      await api.tabs.sendMessage(source.id,{type:'BROWSER_SIDEBAR_ACTIVE',passive:'tab'});
    },url);
    await selectWord('controller','A network ', ' connects the devices.');
    await expect(star).toHaveAttribute('aria-pressed','true');
    await star.click();
    await expect(choices).toContainText('收藏此处');
    await overlay().locator('.lexical-lookup').screenshot({path:info.outputPath('save-another-source.png')});
    await star.click();
    await expect(choices).toHaveCount(0);
    await overlay().locator('details.more > summary').click();
    await overlay().getByRole('button',{name:'在浏览器侧栏中显示',exact:true}).click();
    const sidebar = await openEmptySidebar();
    extra.add(sidebar);
    await page.bringToFront();
    const secondary = sidebar.locator('#save-vocabulary-word');
    await expect(secondary).toHaveAttribute('aria-pressed','true');
    await secondary.click();
    const add = sidebar.getByRole('button',{name:'收藏此处',exact:true});
    await expect(add).toBeVisible();
    expect((await savedWords()).find((item:any)=>item.key==='controller')).toEqual(original);
    await add.click();
    await expect(add).toHaveCount(0);
    await expect(secondary).toHaveAttribute('aria-pressed','true');
    const entries = (await savedWords()).filter((item:any)=>item.key==='controller');
    expect(entries).toHaveLength(1);
    const [group] = entries;
    expect(group.sourceId).toBe(original.sourceId);
    expect(group.meaning).toBe(original.meaning);
    expect(group.additionalSources).toHaveLength(1);
    const [second] = group.additionalSources;
    expect(second.sourceId).not.toBe(group.sourceId);
    expect(second.documentId).not.toBe(group.documentId);
    expect(second).toMatchObject({sourceUrl:url,contextSentence:'A network controller connects the devices.'});
    await secondary.click();
    await expect(sidebar.locator('.pi-vocabulary-choices')).toContainText('此处已收藏');
    await expect(add).toHaveCount(0);
    const other = await openBook(sidebar);
    const row = other.locator('[data-vocabulary-key="controller"]');
    const select = row.locator('.vocabulary-source-choice');
    await expect(select).toHaveValue(second.sourceId);
    await expect(row.locator('.vocabulary-book-source')).toContainText('Network architecture');
    await expect(row.locator('.vocabulary-book-context')).toHaveText(second.contextSentence);
    await expect(firstRow.locator('.vocabulary-source-choice')).toHaveValue(original.sourceId);
    await expect(draft).toHaveValue('第一篇未保存的笔记');
    await other.setViewportSize({width:360,height:760});
    await row.screenshot({path:info.outputPath('word-with-sources.png')});
    await row.locator('.library-menu > summary').click();
    await row.getByRole('button',{name:'设为本文术语'}).click();
    const dialog = other.locator('#vocabulary-term-dialog');
    await expect(dialog).toContainText('Network architecture');
    await dialog.locator('input[name=target]').fill('网络控制器');
    await dialog.locator('[type=submit]').click();
    await expect(dialog).toHaveCount(0);
    expect((await translate(other,'controller',url)).translatedText).toBe('网络控制器');
    expect((await translate(other,'controller')).offlineEngine).toBe('lexicon');
    await select.selectOption(original.sourceId);
    await expect(row.locator('.vocabulary-book-context')).toHaveText(original.contextSentence);
    await other.locator('#vocabulary-book-search').fill('connects the devices');
    await expect(select).toHaveValue(second.sourceId);
    await row.getByRole('button',{name:'写笔记'}).click();
    const note = other.locator('.saved-web-excerpt-editor');
    await expect(note.locator('textarea[name=note]')).toHaveValue('');
    await note.locator('textarea[name=note]').fill('第二篇已保存');
    await note.getByRole('button',{name:'保存',exact:true}).click();
    await expect(note).toHaveCount(0);
    await expect(draft).toHaveValue('第一篇未保存的笔记');
    expect((await savedWords()).find((item:any)=>item.key==='controller')).toEqual(group);
    expect(requests()).toBe(count);
  } finally {
    for (const tab of extra) await tab.close();
    await closeNativePanel();
    await replaceStoredApiKeys(fixtureKeys);
    await setStoredSidebarMode('floating');
    await page.goto(OVERLEAF_FIXTURE_URL);
  }
});

test('returning to a local result after API setup preserves the selection and waits for an explicit request',async()=>{
  const count=requests();
  await replaceStoredApiKeys({});
  await setStoredSidebarMode('floating');
  const extras=new Set<Page>();
  try{
    await page.goto(OVERLEAF_FIXTURE_URL);
    await selectWord('writer');
    const action=overlay().locator('.offline-setup-action');
    await expect(action).toHaveText('配置 API');
    const open=context.waitForEvent('page');
    await action.click();
    const options=await open;
    extras.add(options);
    await expect(options).toHaveURL(/options\.html/u);
    await replaceStoredApiKeys(fixtureKeys);
    const access = await options.evaluate(() => (globalThis as any).chrome.runtime.sendMessage({type:'GET_TEXT_API_STATE'}));
    expect(access).toEqual({ok:true,data:'ready'});
    await page.bringToFront();
    await expect(action).toHaveText('用 API 翻译');
    await expect(overlay().locator('.lexical-source')).toHaveText('writer');
    await expect(overlay().locator('.lexical-meaning')).toContainText('作者');
    await overlay().getByTitle('在页面侧栏中显示').click();
    await expect(action).toHaveText('用 API 翻译');
    expect(requests()).toBe(count);
    await action.click();
    await expect.poll(requests).toBe(count+1);
    await expect(action).toHaveCount(0);
    expect(JSON.stringify(textRequests.at(-1))).toContain('writer');
    await replaceStoredApiKeys({});
    await setStoredSidebarMode('floating');
    await page.goto(OVERLEAF_FIXTURE_URL);
    await selectWord('debugger');
    await overlay().locator('details.more > summary').click();
    await overlay().getByRole('button',{name:'在浏览器侧栏中显示',exact:true}).click();
    const sidebar=await openEmptySidebar();
    extras.add(sidebar);
    await page.bringToFront();
    const inBrowser=sidebar.locator('#lookup-setup');
    await expect(inBrowser).toBeVisible();
    await expect(inBrowser).toHaveText('配置 API');
    await options.bringToFront();
    await replaceStoredApiKeys(fixtureKeys);
    await page.bringToFront();
    await expect(inBrowser).toHaveText('用 API 翻译');
    await expect(inBrowser).toBeVisible();
    expect(requests()).toBe(count+1);
    await inBrowser.click();
    await expect.poll(requests).toBe(count+2);
    await expect(inBrowser).toBeHidden();
    expect(JSON.stringify(textRequests.at(-1))).toContain('debugger');
    // An earlier panel can still report the previous result after a same-URL
    // reload. The temporary handoff belongs to the old document only.
    await replaceStoredApiKeys({});
    await page.reload();
    await expect(overlay()).toHaveCount(1);
    await signalPanel({type:'BROWSER_SIDEBAR_ACTIVE',passive:'resume'});
    await selectWord('writer');
    await expect(overlay().locator('.cache-badge')).toHaveText('会话缓存');
    await page.keyboard.press('Escape');
    await selectWord('researcher');
    await expect(overlay().locator('.lexical-label')).toHaveText('本地词表');
    await expect(overlay().locator('.lexical-meaning')).toContainText('研究人员');
    expect(requests()).toBe(count+2);
  }finally{
    for (const tab of extras) await tab.close();
    await closeNativePanel();
    await replaceStoredApiKeys(fixtureKeys);
    await setStoredSidebarMode('floating');
  }
});

test('keeps a manually confirmed abbreviation in this article and this language only', async ({},info)=>{
  const before = requests();
  await replaceStoredApiKeys({});
  await setStoredSidebarMode('floating');
  const panel = await extensionPage();
  try {
    await page.goto(OVERLEAF_FIXTURE_URL);
    await selectWord('compiler');
    await overlay().getByTitle('在页面侧栏中显示').click();
    await overlay().getByTitle('查看本文术语和最近翻译').click();
    await overlay().getByTitle('添加本文术语').click();
    await overlay().getByRole('textbox',{name:'原文术语'}).fill('CPU');
    await overlay().getByRole('textbox',{name:'固定译法'}).fill('CPU');
    await overlay().getByTitle('保存本文术语').click();
    await expect(overlay().locator('.document-row').filter({hasText:'CPU'}).first()).toBeVisible();
    const current=await translate(panel,'CPU');
    expect(current).toMatchObject({offlineEngine:'document-term',translatedText:'CPU'});
    expect((await translate(panel,'CPU',OVERLEAF_FIXTURE_URL,'de')).offlineEngine).not.toBe('document-term');
    expect((await translate(panel,'CPU','https://www.overleaf.com/project/other')).offlineEngine).not.toBe('document-term');
    const savedRow=overlay().locator('.document-row').filter({hasText:'CPU'}).first();
    await savedRow.getByTitle('编辑本文术语').click();
    const draft=overlay().getByRole('textbox',{name:'固定译法'});
    await draft.fill('我的未保存译法');
    await signalPanel({type:'BROWSER_SIDEBAR_ACTIVE',passive:'resume'});
    await expect(draft).toHaveValue('我的未保存译法');
    await confirmTerm(panel,'CPU','另一窗口的人工译法');
    await overlay().getByTitle('保存本文术语').click();
    const conflict=overlay().locator('[data-term-save-error]');
    await expect(conflict).toContainText('另一窗口的人工译法');
    await expect(draft).toHaveValue('我的未保存译法');
    await expect(draft).toBeEditable();
    const replace=overlay().getByRole('button',{name:'确认替换',exact:true});
    await expect(replace).toBeVisible();
    const editor=overlay().locator('.document-edit');
    expect(await editor.evaluate(node=>{
      const bounds=node.getBoundingClientRect();
      const row=node.querySelector('.document-edit-actions')!.getBoundingClientRect();
      const inputs=[...node.querySelectorAll('input')];
      return inputs.every(field=>field.clientWidth>=Math.min(145,bounds.width-4)) &&
        node.scrollWidth<=node.clientWidth+1 && row.height<=38 &&
        row.top>=node.querySelector('[data-term-save-error]')!.getBoundingClientRect().bottom;
    })).toBe(true);
    await editor.screenshot({path:info.outputPath('term-conflict.png')});
    await draft.press('Enter');
    expect(await translate(panel,'CPU')).toMatchObject({offlineEngine:'document-term',translatedText:'另一窗口的人工译法'});
    await confirmTerm(panel,'CPU','最新约定');
    await replace.click();
    await expect(conflict).toContainText('最新约定');
    await expect(draft).toHaveValue('我的未保存译法');
    await replace.click();
    await expect(draft).toHaveCount(0);
    await expect(savedRow).toContainText('我的未保存译法');
    expect(await translate(panel,'CPU')).toMatchObject({offlineEngine:'document-term',translatedText:'我的未保存译法'});
    expect(requests()).toBe(before);
  } finally {
    await panel.close();
    await replaceStoredApiKeys(fixtureKeys);
    await setStoredSidebarMode('floating');
  }
});

test('keeps the selected sentence apart from headings, controls and neighbouring blocks when saving a word',async()=>{
  const before=requests();
  await replaceStoredApiKeys({});
  await setStoredSidebarMode('floating');
  try {
    await page.goto(OVERLEAF_FIXTURE_URL);
    await expect(overlay()).toHaveCount(1);
    await page.evaluate(()=>{
      const article=document.createElement('main');
      article.innerHTML='<h1>Bytecode generation</h1>The <em><span id="compiler">compiler</span></em> turns the source code into a sequence of <b>bytecode</b> instructions.<button>Edit</button>'+
        '<section><h2>Proof</h2>Every <span id="reader">reader</span> can follow <em>the proof</em><br>Other material</section>'+
        '<div><button>Share</button>The <span id="writer">writer</span> uses examples<button>Copy</button></div>'+
        '<p>'+'repeated '.repeat(18)+'a <span id="debugger">debugger</span> inspects '+'several '.repeat(24)+'values.</p>';
      document.body.prepend(article);
    });
    for(const word of ['compiler','reader','writer','debugger']){
      await selectElementText('#'+word);
      await expect(overlay()).toHaveAttribute('data-pi-view','trigger');
      await overlay().locator('.trigger').click();
      const star=overlay().locator('.lexical-vocab');
      await expect(star).toHaveAttribute('aria-pressed','false');
      await star.click();
      await expect(star).toHaveAttribute('aria-pressed','true');
      await page.keyboard.press('Escape');
    }
    const entries=await savedWords();
    const example=(word:string)=>entries.find((entry:any)=>entry.key===word)?.contextSentence;
    expect(example('compiler')).toBe('The compiler turns the source code into a sequence of bytecode instructions.');
    expect(example('reader')).toBe('Every reader can follow the proof');
    expect(example('writer')).toBe('The writer uses examples');
    expect(example('debugger')).toMatch(/^…(?:repeated )+a debugger inspects(?: several)+…$/u);
    expect(requests()).toBe(before);
  }finally{
    await replaceStoredApiKeys(fixtureKeys);
    await page.goto(OVERLEAF_FIXTURE_URL);
  }
});

test('shows a real wordbook read failure and clears it after a read-only retry',async()=>{
  const calls=requests();
  await replaceStoredApiKeys({});
  await setStoredSidebarMode('floating');
  const original=await savedWords();
  try {
    await page.goto(OVERLEAF_FIXTURE_URL);
    await worker().evaluate(()=>{
      const g=globalThis as any;
      const local=g.chrome.storage.local;
      g.lookupOriginalGet=local.get.bind(local);
      g.failedWordbookReads=0;
      local.get=(key:unknown,...args:unknown[])=>{
        if(key==='piVocabularyBookV1'){
          g.failedWordbookReads++;
          return Promise.reject(new Error('offline wordbook read failure'));
        }
        return g.lookupOriginalGet(key,...args);
      };
    });
    await selectWord('network');
    const star=overlay().locator('.lexical-vocab');
    const issue=overlay().locator('.lexical-lookup .error');
    await expect(issue).toBeVisible();
    await expect(issue).toContainText('生词本读取失败');
    await expect(star).toHaveText('重试读取');
    await expect(overlay().locator('.lexical-meaning')).toBeVisible();
    const failures=await worker().evaluate(()=>{
      const g=globalThis as any;
      g.chrome.storage.local.get=g.lookupOriginalGet;
      return g.failedWordbookReads;
    });
    expect(failures).toBeGreaterThan(0);
    await star.click();
    await expect(star).toHaveAttribute('aria-pressed','false');
    await expect(issue).toHaveCount(0);
    expect(await savedWords()).toEqual(original);
    expect(requests()).toBe(calls);
  }finally{
    await worker().evaluate(()=>{
      const g=globalThis as any;
      if(g.lookupOriginalGet)g.chrome.storage.local.get=g.lookupOriginalGet;
      delete g.lookupOriginalGet;
      delete g.failedWordbookReads;
    });
    await replaceStoredApiKeys(fixtureKeys);
    await page.goto(OVERLEAF_FIXTURE_URL);
  }
});

test('keeps the selected word and language readable in a narrow English floating view and both sidebars', async () => {
  const calls = requests();
  const previousSize = page.viewportSize();
  const panel = await extensionPage();
  const language = await worker().evaluate(async () => {
    const local = (globalThis as any).chrome.storage.local;
    const previous = await local.get('uiLanguagePreference');
    await local.set({uiLanguagePreference: 'en'});
    return previous.uiLanguagePreference as string | undefined;
  });
  const narrow = {width: 300, height: 660};
  const expectReadableWord = async () => {
    const word = overlay().locator('.lexical-source');
    await expect(word).toHaveText('researcher');
    await expect(word).toBeVisible();
    expect(await word.evaluate(el =>
      el.getBoundingClientRect().height / Number.parseFloat(getComputedStyle(el).lineHeight),
    )).toBeLessThanOrEqual(1.1);
  };
  try {
    await replaceStoredApiKeys({});
    await setStoredSidebarMode('floating');
    await page.setViewportSize(narrow);
    await page.goto(OVERLEAF_FIXTURE_URL);
    await selectWord('researcher');
    await expectReadableWord();
    await overlay().getByTitle('Display in page sidebar').click();
    await expect(overlay()).toHaveAttribute('data-pi-view', 'sidebar');
    await expect(overlay().locator('.live-badge')).toBeVisible();
    await expectReadableWord();
    // A redundant section title can be visually hidden but must never show as a single stray letter.
    expect(await overlay().locator('.title-wrap .title').evaluate(el =>
      getComputedStyle(el).clipPath !== 'none' || el.scrollWidth <= el.clientWidth + 1,
    )).toBe(true);
    await overlay().locator('details.more > summary').click();
    await overlay().getByRole('button', {name:'Display in browser sidebar', exact:true}).click();
    await panel.setViewportSize(narrow);
    await panel.goto(`chrome-extension://${extensionId}/sidepanel.html`);
    await page.bringToFront();
    await expect(panel.locator('#source-text')).toHaveText('researcher');
    await expect(panel.locator('#speak-source')).toHaveText('Read aloud');
    await expect(panel.locator('#speak-source')).toHaveAccessibleName('Read source text aloud');
    const target = panel.locator('#target-language');
    await expect(target).toBeVisible();
    const remainingWidth = await target.evaluate((raw) => {
      const select = raw as HTMLSelectElement;
      const style = getComputedStyle(select);
      const canvas = document.createElement('canvas').getContext('2d')!;
      canvas.font = style.fontSize + ' ' + style.fontFamily;
      const text = canvas.measureText(select.selectedOptions[0]!.textContent!).width;
      return select.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - text;
    });
    expect(remainingWidth).toBeGreaterThanOrEqual(14); // Native disclosure arrow
    expect(await panel.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    expect(requests()).toBe(calls);
  } finally {
    await panel.close();
    await closeNativePanel();
    await worker().evaluate(async previous => {
      const local = (globalThis as any).chrome.storage.local;
      if (previous === undefined) await local.remove('uiLanguagePreference');
      else await local.set({uiLanguagePreference: previous});
    }, language);
    if (previousSize) await page.setViewportSize(previousSize);
    await setStoredSidebarMode('floating');
    await replaceStoredApiKeys(fixtureKeys);
    await page.goto(OVERLEAF_FIXTURE_URL);
  }
});
