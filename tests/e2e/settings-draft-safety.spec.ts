import {context,extensionId,installEdgeExtensionHooks,test,expect,textRequests,visionRequests} from './support/edge-extension-fixture';
import {delayStorageWrite,releaseStorageWrite} from './support/storage-delay';
import {openSettingsSection} from './support/settings-navigation';
installEdgeExtensionHooks();

for(const [language,mode] of [['zh-CN','light'],['en','dark']] as const)test(`keeps support tasks independent and returns profile menu focus without losing drafts in ${language}`,async({},info)=>{
 const worker=context.serviceWorkers()[0]!,before=await worker.evaluate(()=>(globalThis as any).chrome.storage.local.get(null)),options=await context.newPage(),calls=textRequests.length+visionRequests.length;
 try{
  await worker.evaluate(async({language,mode})=>await(globalThis as any).chrome.storage.local.set({uiLanguagePreference:language,piThemePreference:mode}),{language,mode});
  await options.setViewportSize({width:360,height:640});await options.goto(`chrome-extension://${extensionId}/options.html`);await expect(options.locator('#api-profile')).toHaveValue('default');const baseline=(await worker.evaluate(()=>(globalThis as any).chrome.storage.local.get(null))).extensionSettings;
  await options.locator('#api-key').fill('unsaved-support-key');await options.locator('#model').fill('unsaved-support-model');
  const menu=options.locator('#profile-menu'),summary=menu.locator(':scope > summary');await summary.click();await options.locator('#add-profile').click();await expect(summary).toBeFocused();await expect(menu).not.toHaveAttribute('open','');await expect(options.locator('#api-profile')).not.toHaveValue('default');
  await summary.click();await options.locator('#delete-profile').click();await expect(summary).toBeFocused();await expect(options.locator('#api-profile')).toHaveValue('default');await expect(options.locator('#api-key')).toHaveValue('unsaved-support-key');await expect(options.locator('#model')).toHaveValue('unsaved-support-model');
  await openSettingsSection(options,'support');const task=(id:string)=>options.locator('.support-disclosure').filter({has:options.locator(id)});
  for(const id of ['#export-settings','#copy-diagnostic-report','#restart-onboarding']){await expect(task(id).locator(':scope > summary')).toBeVisible();await expect(options.locator(id)).toBeHidden()}
  await expect(options.locator('#support-status')).toBeHidden();await options.screenshot({path:info.outputPath('support-collapsed-'+language+'.png')});await task('#export-settings').locator(':scope > summary').click();await expect(options.locator('#export-settings')).toBeVisible();await expect(options.locator('#copy-diagnostic-report')).toBeHidden();await expect(options.locator('#restart-onboarding')).toBeHidden();
  await options.locator('#import-settings').click();await expect(options.locator('#support-status')).toHaveClass(/error/);await expect(options.locator('#support-status')).toBeInViewport();await options.screenshot({path:info.outputPath('support-draft-guard-'+language+'.png')});
  await openSettingsSection(options,'connection');await expect(options.locator('#api-key')).toHaveValue('unsaved-support-key');await expect(options.locator('#model')).toHaveValue('unsaved-support-model');expect((await worker.evaluate(()=>(globalThis as any).chrome.storage.local.get(null))).extensionSettings).toEqual(baseline);expect(textRequests.length+visionRequests.length).toBe(calls);expect(await options.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
 }finally{await options.close({runBeforeUnload:false});await worker.evaluate(async before=>{const s=(globalThis as any).chrome.storage.local;await s.clear();await s.set(before)},before)}
});

test('does not adopt a vision test after the model draft changes',async()=>{
 const options=await context.newPage();
 try{
  await options.addInitScript(()=>{const g=globalThis as any,c=g.chrome,send=c.runtime.sendMessage.bind(c.runtime);c.runtime.sendMessage=(message:any,...args:any[])=>message.type==='TEST_VISION_CAPABILITY'?new Promise(resolve=>{g.visionStarted=true;g.releaseVision=()=>resolve({ok:true,data:{latencyMs:12}})}):send(message,...args)});
  await options.goto(`chrome-extension://${extensionId}/options.html#connection`);
  await options.locator('#vision-setup-details > summary').click();
  await expect(options.locator('#vision-api-profile')).toHaveValue('vision-e2e');
  await options.locator('#test-vision-capability').click();
  await expect.poll(()=>options.evaluate(()=>(globalThis as any).visionStarted)).toBe(true);
  await options.locator('#vision-model').fill('newer-draft-model');
  await options.evaluate(()=>(globalThis as any).releaseVision());
  await expect(options.locator('#vision-test-status')).toContainText('测试结果未采用');
  await expect(options.locator('#vision-model')).toHaveValue('newer-draft-model');
 }finally{await options.close({runBeforeUnload:false})}
});

test('keeps preset connection simple while exposing a custom address without losing the key',async()=>{
 const options=await context.newPage();
 try{
  await options.goto(`chrome-extension://${extensionId}/options.html#connection`);
  await options.locator('#api-preset').selectOption('deepseek');
  await expect(options.locator('#api-address-details')).not.toHaveAttribute('open');
  await expect(options.locator('#api-key')).toBeVisible();
  await expect(options.locator('#model')).toBeVisible();
  await options.locator('#api-key').fill('dummy-draft');
  await options.locator('#api-address-details > summary').click();
  await expect(options.locator('#api-base-url')).toBeVisible();
  await options.locator('#api-base-url').fill('https://custom.example/v1');
  await expect(options.locator('#api-key')).toHaveValue('dummy-draft');
  await expect(options.locator('#confirm-key-origin')).toBeVisible();
  await options.setViewportSize({width:320,height:700});
  expect(await options.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  expect(textRequests.length+visionRequests.length).toBe(0);
 }finally{await options.close({runBeforeUnload:false})}
});

test('keeps API inputs separately for each provider without sending them',async()=>{
 const worker=context.serviceWorkers()[0]!,saved=await worker.evaluate(async()=>(await (globalThis as any).chrome.storage.local.get('extensionSettings')).extensionSettings),options=await context.newPage();
 try{
  await options.goto(`chrome-extension://${extensionId}/options.html#connection`);const preset=options.locator('#api-preset'),key=options.locator('#api-key'),base=options.locator('#api-base-url'),model=options.locator('#model');
  await preset.selectOption('custom');await base.fill('https://provider-a.example/v1');await model.fill('draft-model-a');await key.fill('dummy-key-a');
  await preset.selectOption('deepseek');await expect(key).toHaveValue('');await key.fill('dummy-key-b');await preset.selectOption('custom');
  await expect(key).toHaveValue('dummy-key-a');await expect(base).toHaveValue('https://provider-a.example/v1');await expect(model).toHaveValue('draft-model-a');await preset.selectOption('deepseek');await expect(key).toHaveValue('dummy-key-b');
  await preset.selectOption('qwen');await expect(key).toHaveValue('');await expect(options.locator('#save-button')).toBeEnabled();
  const shouldWarn=await options.evaluate(()=>{const e=new Event('beforeunload',{cancelable:true});window.dispatchEvent(e);return e.defaultPrevented});expect(shouldWarn).toBe(true);expect(textRequests.length+visionRequests.length).toBe(0);
  const after=await worker.evaluate(async()=>(await (globalThis as any).chrome.storage.local.get('extensionSettings')).extensionSettings);expect(after).toEqual(saved);
 }finally{await options.close({runBeforeUnload:false});await worker.evaluate(async value=>await (globalThis as any).chrome.storage.local.set({extensionSettings:value}),saved)}
});

test('stages purpose and field directly without applying suggestions or sending a model request',async()=>{
 const worker=context.serviceWorkers()[0]!,saved=await worker.evaluate(async()=>(await (globalThis as any).chrome.storage.local.get('extensionSettings')).extensionSettings),options=await context.newPage();
 try{
  await options.goto(`chrome-extension://${extensionId}/options.html#translation`);await options.locator('#purpose-preferences > summary').click();await options.locator('#purpose-preferences input[value="research"]').check();await options.locator('#purpose-research-field').fill('计算科学');await options.locator('#purpose-field-translation').check();await expect(options.locator('#purpose-record-only')).toHaveCount(0);await expect(options.locator('#save-button')).toBeEnabled();
  const before=textRequests.length+visionRequests.length;await options.locator('#save-button').click();await expect(options.locator('#save-button')).toBeDisabled();
  const after=await worker.evaluate(async()=>(await (globalThis as any).chrome.storage.local.get('extensionSettings')).extensionSettings);expect(after.purposePreferences).toEqual({purposes:['research'],researchField:'计算科学',useFieldInTranslation:true});expect(after.style).toBe(saved.style);expect(after.activeGlossaryProfileId).toBe(saved.activeGlossaryProfileId);expect(textRequests.length+visionRequests.length).toBe(before);
 }finally{await options.close({runBeforeUnload:false});await worker.evaluate(async value=>await (globalThis as any).chrome.storage.local.set({extensionSettings:value}),saved)}
});

test('ignores a delayed model list after returning to a different provider',async({},info)=>{
 const worker=context.serviceWorkers()[0]!,saved=await worker.evaluate(async()=>{const c=(globalThis as any).chrome,s=(await c.storage.local.get('extensionSettings')).extensionSettings;await c.storage.local.set({extensionSettings:{...s,onboardingCompleted:false}});return s}),options=await context.newPage();
 try{
  await options.addInitScript(()=>{const g=globalThis as any,c=g.chrome,send=c.runtime.sendMessage.bind(c.runtime);c.permissions.request=()=>Promise.resolve(true);c.runtime.sendMessage=(message:any,...args:any[])=>{if(message.type==='LIST_API_MODELS'){g.wizardListStarted=true;return new Promise(resolve=>{g.releaseWizardList=()=>resolve({ok:true,data:{models:['late-model']}})})}return send(message,...args)}});
  await options.setViewportSize({width:360,height:640});await options.goto(`chrome-extension://${extensionId}/options.html`);await expect(options.locator('#onboarding-api-key')).toBeVisible();await options.locator('#onboarding-preset').selectOption('custom');await options.locator('#onboarding-api-key').fill('dummy-wizard-key');await options.locator('#onboarding-base-url').fill('https://first.example/v1');await options.locator('#onboarding-next').click();await expect.poll(()=>options.evaluate(()=>(globalThis as any).wizardListStarted)).toBe(true);
  await options.locator('#onboarding-preset').selectOption('deepseek');await options.evaluate(()=>(globalThis as any).releaseWizardList());await expect(options.locator('[data-onboarding-step="1"]')).toBeVisible();await expect(options.locator('#onboarding-status')).toContainText('变化');
  await options.locator('#onboarding-preset').selectOption('custom');await expect(options.locator('#onboarding-api-key')).toHaveValue('dummy-wizard-key');await expect(options.locator('#onboarding-base-url')).toHaveValue('https://first.example/v1');
  const shouldWarn=await options.evaluate(()=>{const e=new Event('beforeunload',{cancelable:true});window.dispatchEvent(e);return e.defaultPrevented});expect(shouldWarn).toBe(true);
  await options.locator('#onboarding-skip').click();await expect(options.locator('#onboarding-dialog')).toBeVisible();await expect(options.locator('#onboarding-status')).toContainText('尚未保存');await options.screenshot({path:info.outputPath('wizard-unsaved-360.png')});expect(await options.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);const next=await options.locator('#onboarding-next').boundingBox();expect(next).not.toBeNull();expect(next!.y+next!.height).toBeLessThanOrEqual(640);
  expect(textRequests.length+visionRequests.length).toBe(0);const after=await worker.evaluate(async()=>(await (globalThis as any).chrome.storage.local.get('extensionSettings')).extensionSettings);expect(after.onboardingCompleted).toBe(false);
 }finally{await options.close({runBeforeUnload:false});await worker.evaluate(async value=>await (globalThis as any).chrome.storage.local.set({extensionSettings:value}),saved)}
});

test('does not save a delayed setup sample after its key changes',async()=>{
 const worker=context.serviceWorkers()[0]!,saved=await worker.evaluate(async()=>{const c=(globalThis as any).chrome,s=(await c.storage.local.get('extensionSettings')).extensionSettings;await c.storage.local.set({extensionSettings:{...s,onboardingCompleted:false}});return s}),options=await context.newPage();
 try{
  await options.addInitScript(()=>{const g=globalThis as any,c=g.chrome,send=c.runtime.sendMessage.bind(c.runtime);c.permissions.request=()=>Promise.resolve(true);c.runtime.sendMessage=(message:any,...args:any[])=>{if(message.type==='LIST_API_MODELS')return Promise.resolve({ok:true,data:{models:['text-model']}});if(message.type==='TEST_API_CONNECTION'){g.wizardSampleStarted=true;return new Promise(resolve=>{g.releaseWizardSample=()=>resolve({ok:true,data:{sampleSource:'source',sampleTranslation:'译文'}})})}return send(message,...args)}});
  await options.goto(`chrome-extension://${extensionId}/options.html`);await expect(options.locator('#onboarding-api-key')).toBeVisible();await options.locator('#onboarding-preset').selectOption('custom');await options.locator('#onboarding-api-key').fill('dummy-original');await options.locator('#onboarding-base-url').fill('https://first.example/v1');await options.locator('#onboarding-next').click();await expect(options.locator('[data-onboarding-step="2"]')).toBeVisible();await options.locator('#onboarding-test').click();await expect.poll(()=>options.evaluate(()=>(globalThis as any).wizardSampleStarted)).toBe(true);await options.locator('#onboarding-back').click();await options.locator('#onboarding-api-key').fill('dummy-new');await options.evaluate(()=>(globalThis as any).releaseWizardSample());await expect(options.locator('[data-onboarding-step="1"]')).toBeVisible();await expect(options.locator('#onboarding-api-key')).toHaveValue('dummy-new');await expect(options.locator('#onboarding-status')).toContainText('变化');
  const after=await worker.evaluate(async()=>(await (globalThis as any).chrome.storage.local.get('extensionSettings')).extensionSettings);expect(after.onboardingCompleted).toBe(false);expect(after.apiProfiles).toEqual(saved.apiProfiles);expect(textRequests.length+visionRequests.length).toBe(0);
 }finally{await options.close({runBeforeUnload:false});await worker.evaluate(async value=>await (globalThis as any).chrome.storage.local.set({extensionSettings:value}),saved)}
});

test('preserves other provider inputs after completing the first-use wizard',async()=>{
 const worker=context.serviceWorkers()[0]!,saved=await worker.evaluate(async()=>{const c=(globalThis as any).chrome,s=(await c.storage.local.get('extensionSettings')).extensionSettings;await c.storage.local.set({extensionSettings:{...s,onboardingCompleted:false}});return s}),options=await context.newPage();
 try{
  await options.addInitScript(()=>{const g=globalThis as any,c=g.chrome,send=c.runtime.sendMessage.bind(c.runtime);c.permissions.request=()=>Promise.resolve(true);c.runtime.sendMessage=(message:any,...args:any[])=>message.type==='LIST_API_MODELS'?Promise.resolve({ok:true,data:{models:['text-model']}}):message.type==='TEST_API_CONNECTION'?Promise.resolve({ok:true,data:{sampleSource:'source',sampleTranslation:'译文'}}):send(message,...args)});
  await options.goto(`chrome-extension://${extensionId}/options.html`);await expect(options.locator('#onboarding-api-key')).toBeVisible();await options.locator('#onboarding-preset').selectOption('custom');await options.locator('#onboarding-api-key').fill('dummy-provider-a');await options.locator('#onboarding-base-url').fill('https://first.example/v1');await options.locator('#onboarding-preset').selectOption('deepseek');await options.locator('#onboarding-api-key').fill('dummy-provider-b');await options.locator('#onboarding-next').click();await options.locator('#onboarding-next').click();await expect(options.locator('#onboarding-success')).toBeVisible();await expect(options.locator('#onboarding-status')).toContainText('其他服务商');await options.locator('#onboarding-next').click();await expect(options.locator('#save-button')).toBeEnabled();await options.locator('#api-preset').selectOption('custom');await expect(options.locator('#api-key')).toHaveValue('dummy-provider-a');await expect(options.locator('#api-base-url')).toHaveValue('https://first.example/v1');
  expect(textRequests.length+visionRequests.length).toBe(0);
 }finally{await options.close({runBeforeUnload:false});await worker.evaluate(async value=>await (globalThis as any).chrome.storage.local.set({extensionSettings:value}),saved)}
});

test('does not attach a stale Key to a different provider while saving',async()=>{
 const worker=context.serviceWorkers()[0]!,saved=await worker.evaluate(async()=>(await (globalThis as any).chrome.storage.local.get('extensionSettings')).extensionSettings),options=await context.newPage();
 try{
  await options.addInitScript(()=>{const g=globalThis as any,c=g.chrome;c.permissions.request=()=>new Promise(resolve=>{g.savePermissionStarted=true;g.releaseSavePermission=()=>resolve(true)})});
  await options.goto(`chrome-extension://${extensionId}/options.html#connection`);await options.locator('#api-preset').selectOption('custom');await options.locator('#api-base-url').fill('https://first.example/v1');await options.locator('#model').fill('model-a');await options.locator('#api-key').fill('dummy-key-a');await options.locator('#save-button').click();await expect.poll(()=>options.evaluate(()=>(globalThis as any).savePermissionStarted)).toBe(true);await options.locator('#api-preset').selectOption('deepseek');await options.evaluate(()=>(globalThis as any).releaseSavePermission());await expect(options.locator('#status')).toContainText('接口输入已变化');await options.locator('#api-preset').selectOption('custom');await expect(options.locator('#api-key')).toHaveValue('dummy-key-a');const after=await worker.evaluate(async()=>(await (globalThis as any).chrome.storage.local.get('extensionSettings')).extensionSettings);expect(after).toEqual(saved);expect(textRequests.length+visionRequests.length).toBe(0);
 }finally{await options.close({runBeforeUnload:false});await worker.evaluate(async value=>await (globalThis as any).chrome.storage.local.set({extensionSettings:value}),saved)}
});

test('keeps an edited address and model draft after saving a different provider',async()=>{
 const worker=context.serviceWorkers()[0]!,saved=await worker.evaluate(async()=>(await (globalThis as any).chrome.storage.local.get('extensionSettings')).extensionSettings),options=await context.newPage();
 try{
  await options.addInitScript(()=>{(globalThis as any).chrome.permissions.request=()=>Promise.resolve(true)});
  await options.goto(`chrome-extension://${extensionId}/options.html#connection`);await options.locator('#api-preset').selectOption('custom');await options.locator('#api-base-url').fill('https://other.example/v1');await options.locator('#model').fill('manual-model');await options.locator('#api-preset').selectOption('deepseek');await options.locator('#save-button').click();await expect(options.locator('#status')).toContainText('其他接口输入');await expect(options.locator('#save-button')).toBeEnabled();await options.locator('#api-preset').selectOption('custom');await expect(options.locator('#api-base-url')).toHaveValue('https://other.example/v1');await expect(options.locator('#model')).toHaveValue('manual-model');expect(textRequests.length+visionRequests.length).toBe(0);
 }finally{await options.close({runBeforeUnload:false});await worker.evaluate(async value=>await (globalThis as any).chrome.storage.local.set({extensionSettings:value}),saved)}
});

test('does not start a stale model lookup after permission returns after a key edit',async()=>{
 const worker=context.serviceWorkers()[0]!,saved=await worker.evaluate(async()=>{const c=(globalThis as any).chrome,s=(await c.storage.local.get('extensionSettings')).extensionSettings;await c.storage.local.set({extensionSettings:{...s,onboardingCompleted:false}});return s}),options=await context.newPage();
 try{
  await options.addInitScript(()=>{const g=globalThis as any,c=g.chrome,send=c.runtime.sendMessage.bind(c.runtime);g.modelListCalls=0;c.permissions.request=()=>new Promise(resolve=>{g.permissionStarted=true;g.releasePermission=()=>resolve(true)});c.runtime.sendMessage=(message:any,...args:any[])=>{if(message.type==='LIST_API_MODELS')g.modelListCalls++;return send(message,...args)}});
  await options.goto(`chrome-extension://${extensionId}/options.html`);await expect(options.locator('#onboarding-api-key')).toBeVisible();await options.locator('#onboarding-preset').selectOption('custom');await options.locator('#onboarding-api-key').fill('dummy-key');await options.locator('#onboarding-base-url').fill('https://first.example/v1');await options.locator('#onboarding-next').click();await expect.poll(()=>options.evaluate(()=>(globalThis as any).permissionStarted)).toBe(true);await options.locator('#onboarding-api-key').fill('new-draft');await options.evaluate(()=>(globalThis as any).releasePermission());await expect(options.locator('[data-onboarding-step="1"]')).toBeVisible();await expect(options.locator('#onboarding-status')).toContainText('变化');expect(await options.evaluate(()=>(globalThis as any).modelListCalls)).toBe(0);await expect(options.locator('#onboarding-api-key')).toHaveValue('new-draft');expect(textRequests.length+visionRequests.length).toBe(0);
 }finally{await options.close({runBeforeUnload:false});await worker.evaluate(async value=>await (globalThis as any).chrome.storage.local.set({extensionSettings:value}),saved)}
});

test('requires explicit confirmation before using a typed Key at a changed origin',async({},info)=>{
 const worker=context.serviceWorkers()[0]!,saved=await worker.evaluate(async()=>(await (globalThis as any).chrome.storage.local.get('extensionSettings')).extensionSettings),options=await context.newPage();
 try{
  await options.addInitScript(()=>{const g=globalThis as any;g.originPermissions=0;g.chrome.permissions.request=()=>{g.originPermissions++;return Promise.resolve(true)}});
  await options.setViewportSize({width:360,height:700});await options.goto(`chrome-extension://${extensionId}/options.html#connection`);await options.locator('#api-preset').selectOption('custom');await options.locator('#api-base-url').fill('https://first.example/v1');await options.locator('#model').fill('model-a');await options.locator('#api-key').fill('dummy-key-a');await options.locator('#api-base-url').fill('https://second.example/v1');
  await expect(options.locator('#confirm-key-origin')).toBeVisible();await options.locator('#confirm-key-origin').scrollIntoViewIfNeeded();await options.screenshot({path:info.outputPath('key-origin-360.png')});expect(await options.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);await options.locator('#save-button').click();await expect(options.locator('#status')).toContainText('请先确认');await expect(options.locator('#api-key')).toHaveValue('dummy-key-a');expect(await options.evaluate(()=>(globalThis as any).originPermissions)).toBe(0);
  await options.locator('#confirm-key-origin').click();await expect(options.locator('#confirm-key-origin')).toBeHidden();await expect(options.locator('#api-key')).toHaveValue('dummy-key-a');expect(textRequests.length+visionRequests.length).toBe(0);expect((await worker.evaluate(async()=>(await (globalThis as any).chrome.storage.local.get('extensionSettings')).extensionSettings))).toEqual(saved);
 }finally{await options.close({runBeforeUnload:false});await worker.evaluate(async value=>await (globalThis as any).chrome.storage.local.set({extensionSettings:value}),saved)}
});

test('first-use address changes cannot send the prior Key without confirmation',async()=>{
 const worker=context.serviceWorkers()[0]!,saved=await worker.evaluate(async()=>{const c=(globalThis as any).chrome,s=(await c.storage.local.get('extensionSettings')).extensionSettings;await c.storage.local.set({extensionSettings:{...s,onboardingCompleted:false}});return s}),options=await context.newPage();
 try{
  await options.addInitScript(()=>{const g=globalThis as any;g.originPermissions=0;g.chrome.permissions.request=()=>{g.originPermissions++;return Promise.resolve(true)}});
  await options.goto(`chrome-extension://${extensionId}/options.html`);await expect(options.locator('#onboarding-api-key')).toBeVisible();await options.locator('#onboarding-preset').selectOption('custom');await options.locator('#onboarding-base-url').fill('https://first.example/v1');await options.locator('#onboarding-api-key').fill('dummy-key');await options.locator('#onboarding-base-url').fill('https://second.example/v1');await expect(options.locator('#onboarding-confirm-key-origin')).toBeVisible();await options.locator('#onboarding-next').click();await expect(options.locator('#onboarding-status')).toContainText('请先确认');expect(await options.evaluate(()=>(globalThis as any).originPermissions)).toBe(0);
  await options.locator('#onboarding-confirm-key-origin').click();await expect(options.locator('#onboarding-confirm-key-origin')).toBeHidden();await expect(options.locator('#onboarding-api-key')).toHaveValue('dummy-key');expect(textRequests.length+visionRequests.length).toBe(0);
 }finally{await options.close({runBeforeUnload:false});await worker.evaluate(async value=>await (globalThis as any).chrome.storage.local.set({extensionSettings:value}),saved)}
});

test('keeps a newer Key typed after the previous settings write committed',async()=>{
 const worker=context.serviceWorkers()[0]!,saved=await worker.evaluate(async()=>{const c=(globalThis as any).chrome;return {settings:(await c.storage.local.get('extensionSettings')).extensionSettings,session:await c.storage.session.get(null)}}),options=await context.newPage();
 try{
  await options.addInitScript(()=>{(globalThis as any).chrome.permissions.request=()=>Promise.resolve(true)});
  await options.goto(`chrome-extension://${extensionId}/options.html#connection`);await options.locator('#api-key').fill('dummy-submitted');await delayStorageWrite(options,'extensionSettings');await options.locator('#save-button').click();await expect.poll(()=>options.evaluate(()=>(globalThis as any).storageWriteReady)).toBe(true);
  await options.locator('#api-key').fill('dummy-newer');await releaseStorageWrite(options);await expect(options.locator('#status')).toContainText('后续接口输入仍在草稿中');await expect(options.locator('#api-key')).toHaveValue('dummy-newer');await expect(options.locator('#save-button')).toBeEnabled();expect(textRequests.length+visionRequests.length).toBe(0);
 }finally{await releaseStorageWrite(options).catch(()=>undefined);await options.close({runBeforeUnload:false});await worker.evaluate(async value=>{const c=(globalThis as any).chrome;await c.storage.local.set({extensionSettings:value.settings});await c.storage.session.clear();await c.storage.session.set(value.session)},saved)}
});

test('keeps newer first-use inputs after the prior configuration write committed',async()=>{
 const worker=context.serviceWorkers()[0]!,saved=await worker.evaluate(async()=>{const c=(globalThis as any).chrome,s=(await c.storage.local.get('extensionSettings')).extensionSettings;await c.storage.local.set({extensionSettings:{...s,onboardingCompleted:false}});return {settings:s,session:await c.storage.session.get(null)}}),options=await context.newPage();
 try{
  await options.addInitScript(()=>{const g=globalThis as any,c=g.chrome,send=c.runtime.sendMessage.bind(c.runtime);c.permissions.request=()=>Promise.resolve(true);c.runtime.sendMessage=(message:any,...args:any[])=>message.type==='LIST_API_MODELS'?Promise.resolve({ok:true,data:{models:['text-model']}}):message.type==='TEST_API_CONNECTION'?Promise.resolve({ok:true,data:{sampleSource:'source',sampleTranslation:'译文'}}):send(message,...args)});
  await options.goto(`chrome-extension://${extensionId}/options.html`);await expect(options.locator('#onboarding-api-key')).toBeVisible();await options.locator('#onboarding-preset').selectOption('custom');await options.locator('#onboarding-base-url').fill('https://first.example/v1');await options.locator('#onboarding-api-key').fill('dummy-submitted');await options.locator('#onboarding-next').click();await expect(options.locator('[data-onboarding-step="2"]')).toBeVisible();await delayStorageWrite(options,'extensionSettings');await options.locator('#onboarding-next').click();await expect.poll(()=>options.evaluate(()=>(globalThis as any).storageWriteReady)).toBe(true);
  await options.locator('#onboarding-back').click();await options.locator('#onboarding-api-key').fill('dummy-newer');await releaseStorageWrite(options);await expect(options.locator('[data-onboarding-step="1"]')).toBeVisible();await expect(options.locator('#onboarding-api-key')).toHaveValue('dummy-newer');await expect(options.locator('#onboarding-status')).toContainText('后续输入仍保留');expect(textRequests.length+visionRequests.length).toBe(0);
 }finally{await releaseStorageWrite(options).catch(()=>undefined);await options.close({runBeforeUnload:false});await worker.evaluate(async value=>{const c=(globalThis as any).chrome;await c.storage.local.set({extensionSettings:value.settings});await c.storage.session.clear();await c.storage.session.set(value.session)},saved)}
});

test('keeps inputs changed while the first-use skip is being saved',async()=>{
 const worker=context.serviceWorkers()[0]!,saved=await worker.evaluate(async()=>{const c=(globalThis as any).chrome,s=(await c.storage.local.get('extensionSettings')).extensionSettings;await c.storage.local.set({extensionSettings:{...s,onboardingCompleted:false}});return s}),options=await context.newPage();
 try{
  await options.goto(`chrome-extension://${extensionId}/options.html`);await expect(options.locator('#onboarding-api-key')).toBeVisible();await options.locator('#onboarding-preset').selectOption('custom');await options.locator('#onboarding-api-key').fill('dummy-before-skip');await options.locator('#onboarding-skip').click();await delayStorageWrite(options,'extensionSettings');await options.locator('#onboarding-skip').click();await expect.poll(()=>options.evaluate(()=>(globalThis as any).storageWriteReady)).toBe(true);await options.locator('#onboarding-api-key').fill('dummy-after-skip');await releaseStorageWrite(options);
  await expect(options.locator('#onboarding-dialog')).toBeVisible();await expect(options.locator('#onboarding-api-key')).toHaveValue('dummy-after-skip');await expect(options.locator('#onboarding-status')).toContainText('后续输入仍保留');expect(textRequests.length+visionRequests.length).toBe(0);
 }finally{await releaseStorageWrite(options).catch(()=>undefined);await options.close({runBeforeUnload:false});await worker.evaluate(async value=>await (globalThis as any).chrome.storage.local.set({extensionSettings:value}),saved)}
});

test('can skip after only choosing a provider without a false unsaved-input warning',async()=>{
 const worker=context.serviceWorkers()[0]!,saved=await worker.evaluate(async()=>{const c=(globalThis as any).chrome,s=(await c.storage.local.get('extensionSettings')).extensionSettings;await c.storage.local.set({extensionSettings:{...s,onboardingCompleted:false}});return s}),options=await context.newPage();
 try{
  await options.goto(`chrome-extension://${extensionId}/options.html`);await expect(options.locator('#onboarding-api-key')).toBeVisible();await options.locator('#onboarding-preset').selectOption('ollama');await options.locator('#onboarding-skip').click();await expect(options.locator('#onboarding-dialog')).toBeHidden();const after=await worker.evaluate(async()=>(await (globalThis as any).chrome.storage.local.get('extensionSettings')).extensionSettings);expect(after.onboardingCompleted).toBe(true);expect(textRequests.length+visionRequests.length).toBe(0);
 }finally{await options.close({runBeforeUnload:false});await worker.evaluate(async value=>await (globalThis as any).chrome.storage.local.set({extensionSettings:value}),saved)}
});

test('keeps the preset Key when its address is edited into a custom provider',async()=>{
 const worker=context.serviceWorkers()[0]!,saved=await worker.evaluate(async()=>(await (globalThis as any).chrome.storage.local.get('extensionSettings')).extensionSettings),options=await context.newPage();
 try{
  await options.goto(`chrome-extension://${extensionId}/options.html#connection`);await options.locator('#api-preset').selectOption('deepseek');await options.locator('#api-key').fill('dummy-preset-key');await options.locator('#api-address-details > summary').click();const base=options.locator('#api-base-url');await base.focus();await base.press('Control+A');await base.press('Backspace');await base.pressSequentially('https://other.example/v1');await expect(options.locator('#confirm-key-origin')).toBeVisible();
  await options.locator('#api-preset').selectOption('deepseek');await expect(options.locator('#api-key')).toHaveValue('dummy-preset-key');await expect(base).toHaveValue('https://api.deepseek.com');await options.locator('#api-preset').selectOption('custom');await expect(options.locator('#api-key')).toHaveValue('dummy-preset-key');await expect(base).toHaveValue('https://other.example/v1');await expect(options.locator('#confirm-key-origin')).toBeVisible();expect(textRequests.length+visionRequests.length).toBe(0);
 }finally{await options.close({runBeforeUnload:false});await worker.evaluate(async value=>await (globalThis as any).chrome.storage.local.set({extensionSettings:value}),saved)}
});

test('asks again before discarding inputs after reopening first-use setup',async()=>{
 const worker=context.serviceWorkers()[0]!,saved=await worker.evaluate(async()=>{const c=(globalThis as any).chrome,s=(await c.storage.local.get('extensionSettings')).extensionSettings;await c.storage.local.set({extensionSettings:{...s,onboardingCompleted:false}});return s}),options=await context.newPage();
 try{
  await options.goto(`chrome-extension://${extensionId}/options.html`);await expect(options.locator('#onboarding-api-key')).toBeVisible();await options.locator('#onboarding-api-key').fill('dummy-first');await options.locator('#onboarding-skip').click();await options.locator('#onboarding-skip').click();await expect(options.locator('#onboarding-dialog')).toBeHidden();
  await options.locator('[data-settings-target="support"]').click();await options.locator('.support-disclosure').filter({has:options.locator('#restart-onboarding')}).locator('summary').click();await options.locator('#restart-onboarding').click();await expect(options.locator('#onboarding-skip')).toHaveText('进入完整设置');await expect(options.locator('#onboarding-api-key')).toBeVisible();await options.locator('#onboarding-api-key').fill('dummy-second');await options.locator('#onboarding-skip').click();await expect(options.locator('#onboarding-dialog')).toBeVisible();await expect(options.locator('#onboarding-api-key')).toHaveValue('dummy-second');await expect(options.locator('#onboarding-status')).toContainText('尚未保存');expect(textRequests.length+visionRequests.length).toBe(0);
 }finally{await options.close({runBeforeUnload:false});await worker.evaluate(async value=>await (globalThis as any).chrome.storage.local.set({extensionSettings:value}),saved)}
});

for(const [language,width,mode] of [['zh-CN',360,'light'],['en',320,'dark']] as const)test(`keeps first-use navigation visible and returns from pause confirmation without discarding drafts in ${language}`,async({},info)=>{
 const worker=context.serviceWorkers()[0]!,before=await worker.evaluate(()=>(globalThis as any).chrome.storage.local.get(null)),options=await context.newPage(),calls=textRequests.length+visionRequests.length;
 try{
  await worker.evaluate(async({language,mode})=>{const s=(globalThis as any).chrome.storage.local,v=(await s.get('extensionSettings')).extensionSettings;await s.set({uiLanguagePreference:language,piThemePreference:mode,extensionSettings:{...v,onboardingCompleted:false}})},{language,mode});
  await options.setViewportSize({width,height:440});await options.goto(`chrome-extension://${extensionId}/options.html`);await expect(options.locator('#onboarding-dialog')).toBeVisible();await options.locator('#onboarding-purpose > summary').click();await options.locator('[name="onboarding-purpose-choice"][value="research"]').check();await options.locator('#onboarding-research-field').fill('计算成像');await expect(options.locator('#onboarding-api-key')).toBeVisible();await options.locator('#onboarding-preset').selectOption('custom');await options.locator('#onboarding-base-url').fill('https://draft.example/v1');await options.locator('#onboarding-api-key').fill('unsaved-first-setup-key');const baseline=(await worker.evaluate(()=>(globalThis as any).chrome.storage.local.get(null))).extensionSettings;
  for(const selector of ['.onboarding-header','.onboarding-progress','.onboarding-actions','#onboarding-next'])await expect(options.locator(selector)).toBeInViewport();expect(await options.locator('#onboarding-dialog').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  await options.keyboard.press('Escape');await expect(options.locator('#onboarding-dialog')).toBeVisible();await expect(options.locator('#onboarding-status')).toBeInViewport();await options.locator('#onboarding-later').click();await expect(options.locator('#onboarding-later-cancel')).toBeFocused();await expect(options.locator('#onboarding-later-cancel')).toBeInViewport();await expect(options.locator('#onboarding-later-confirm')).toBeInViewport();await options.locator('#onboarding-later-cancel').click();await expect(options.locator('#onboarding-later')).toBeFocused();await expect(options.locator('#onboarding-next')).toBeInViewport();await expect(options.locator('#onboarding-api-key')).toHaveValue('unsaved-first-setup-key');
  await options.locator('#onboarding-purpose > summary').click();await options.locator('#onboarding-purpose > summary').click();await expect(options.locator('#onboarding-research-field')).toHaveValue('计算成像');await options.locator('#onboarding-purpose > summary').click();await expect(options.locator('#onboarding-api-key')).toHaveValue('unsaved-first-setup-key');await expect(options.locator('#onboarding-base-url')).toHaveValue('https://draft.example/v1');await expect(options.locator('#onboarding-next')).toBeInViewport();await options.keyboard.press('Tab');await options.locator('#onboarding-preset').focus();const focus=await options.locator('#onboarding-preset').evaluate(el=>{const field=el.getBoundingClientRect(),body=el.closest('.onboarding-body')!.getBoundingClientRect(),style=getComputedStyle(el),ring=parseFloat(style.outlineWidth)+parseFloat(style.outlineOffset);return {left:field.left-ring,right:field.right+ring,bodyLeft:body.left,bodyRight:body.right,width:parseFloat(style.outlineWidth)}});expect(focus.width).toBeGreaterThan(0);expect(focus.left).toBeGreaterThanOrEqual(focus.bodyLeft);expect(focus.right).toBeLessThanOrEqual(focus.bodyRight);await options.screenshot({path:info.outputPath('first-setup-short-'+language+'.png')});expect((await worker.evaluate(()=>(globalThis as any).chrome.storage.local.get(null))).extensionSettings).toEqual(baseline);expect(textRequests.length+visionRequests.length).toBe(calls);
 }finally{await options.close({runBeforeUnload:false});await worker.evaluate(async before=>{const s=(globalThis as any).chrome.storage.local;await s.clear();await s.set(before)},before)}
});
