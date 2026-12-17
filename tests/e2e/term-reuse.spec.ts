import {manageGlossaryScheme} from './support/settings-navigation';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import type {Page} from '@playwright/test';
import {context,extensionId,installEdgeExtensionHooks,createTwoPageTextPdf,test,expect,textRequests,visionRequests} from './support/edge-extension-fixture';
import {parseFormulaDocument} from '../../core/translation/formula-document';
import {pdfDocumentTranslationSessionDocumentKey,pdfDocumentTranslationSessionBlockSignature,pdfDocumentTranslationSessionBehaviorKey} from '../../core/pdf/document-translation-session';
installEdgeExtensionHooks();
const memoryKey='documentTranslationMemoryV1';
async function preserve(){const w=context.serviceWorkers()[0]!,saved=await w.evaluate(async()=>{const s=(globalThis as any).chrome.storage;return{local:await s.local.get(null),session:await s.session.get(null)}});return()=>w.evaluate(async saved=>{const s=(globalThis as any).chrome.storage;await s.local.clear();await s.session.clear();await s.local.set(saved.local);await s.session.set(saved.session)},saved)}
function paper(name:string,manual=false,texts:[string,string]=['The kernel describes the sample.','The calibration describes observations.']){
 const buffer=createTwoPageTextPdf(...texts);
 const signatures=texts.map((text,i)=>pdfDocumentTranslationSessionBlockSignature(i+1,text,0));
 const formula=parseFormulaDocument({recognizedText:'{{m1}}',translation:'演示文本：内核描述样本 {{m1}}。',formulas:[{id:'m1',latex:'x=y',display:false}]});
 const record={documentKey:pdfDocumentTranslationSessionDocumentKey(name),targetLanguage:'zh-CN',sourceLanguage:'auto',style:'academic',contentMode:'auto',activity:'complete',updatedAt:Date.now(),behaviorKey:pdfDocumentTranslationSessionBehaviorKey('old'),sourceFingerprint:createHash('sha256').update(buffer).digest('hex'),documentSignatures:signatures,scopeSignatures:signatures,preservedSignatures:[],blocks:[{signature:signatures[0],pageNumber:1,translatedText:formula.translationTemplate,formulaDocument:formula,revisions:[{id:'revision-demo',createdAt:1,reason:'correction',translatedText:'旧历史译文'}]},{signature:signatures[1],pageNumber:2,translatedText:'人工修正的校准说明。',...(manual?{manualCorrection:true}:{})}]};
 return {record,buffer,name,file:undefined as string|undefined};
}
async function open(reader:Page,p:ReturnType<typeof paper>){const id=JSON.stringify(['pdf',p.record.documentKey,'zh-CN','auto','academic','auto']);await reader.goto(`chrome-extension://${extensionId}/pdf.html?restore=${encodeURIComponent(id)}`);await reader.locator('#file-input').setInputFiles(p.file??{name:p.name,mimeType:'application/pdf',buffer:p.buffer});await expect(reader.locator('.pdf-page[data-page-number="1"]')).toHaveAttribute('data-rendered','ready',{timeout:30000});await expect(reader.locator('#pdf-document-translation')).toHaveAttribute('data-phase','complete');await reader.locator('#pdf-document-translation-copy-menu > summary').click();await reader.locator('#pdf-document-terms').click()}
async function add(reader:Page,source:string,target:string){const manage=reader.locator('#pdf-terms-manage');if(!await manage.evaluate((e:HTMLDetailsElement)=>e.open))await manage.locator('summary').first().click();await reader.locator('#pdf-term-source').fill(source);await reader.locator('#pdf-term-target').fill(target);await reader.locator('#pdf-terms-add button').click();await expect(reader.locator('#pdf-term-source')).toHaveValue('')}

test('shared project suggests only relevant PDF terms and rechecks the project without losing a draft',async({},info)=>{
  test.setTimeout(90000);
  const restore=await preserve(),worker=context.serviceWorkers()[0]!,reader=await context.newPage();
  const src=paper('Kernel Methods.pdf');
  const dest=paper('Conditional Models.pdf',true,[
    'The kernel describes the sample in a new architecture.','The calibration describes observations here.',
  ]);
  const id=(doc:typeof src)=>JSON.stringify(['pdf',doc.record.documentKey,'zh-CN','auto','academic','auto']);
  const changeMembership=async(shared:boolean,at:number)=>worker.evaluate(async ({first,second,shared,at})=>{
    await (globalThis as any).chrome.storage.local.set({piLibraryProjectsV1:{
      projects:{study:{name:'核方法',updatedAt:1}},
      members:{[first]:{projects:shared?['study']:[],updatedAt:at},[second]:{projects:['study'],updatedAt:1}},
    }});
  },{first:id(src),second:id(dest),shared,at});
  const readSaved=()=>worker.evaluate(async()=>{
    const local=(globalThis as any).chrome.storage.local;
    return local.get(['pdfDocumentTranslationRetainedV1','documentTranslationMemoryV1']);
  });
  try{
    const calls=textRequests.length+visionRequests.length;
    for(const doc of [src,dest]){doc.file=info.outputPath(doc.name);await writeFile(doc.file,doc.buffer);}
    await worker.evaluate(async records=>{await (globalThis as any).chrome.storage.local.set({
      pdfDocumentTranslationRetainedV1:records,documentTranslationMemoryV1:{},
    })},[src.record,dest.record]);
    await changeMembership(true,1);
    await open(reader,src);
    await add(reader,'kernel','核函数');
    await add(reader,'calibration','标定');
    await add(reader,'neural network','神经网络');
    await reader.locator('#pdf-terms-close').click();
    await open(reader,dest);
    await add(reader,'calibration','本文校准');
    const draft=reader.locator('#pdf-term-target');
    await reader.locator('#pdf-term-source').fill('architecture');
    await draft.fill('未保存的译法');
    const before=await readSaved();
    const source=reader.locator('#pdf-term-reuse-source'), rows=reader.locator('.pdf-term-reuse-row');
    const confirm=reader.locator('#pdf-term-reuse-confirm'), apply=reader.locator('#pdf-term-reuse-apply');
    const status=reader.locator('#pdf-term-reuse-status');
    await reader.locator('#pdf-term-reuse > summary').click();
    await expect(source).toHaveValue('project');
    await expect(source.locator('option:checked')).toHaveText('同项目 · 本文用到 1 条');
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText('kernel → 核函数');
    await expect(rows).toContainText(src.name);
    await expect(rows).toContainText('第 1 页');
    await expect(rows.locator('input')).not.toBeChecked();
    await expect(confirm).toBeHidden();
    await expect(apply).toBeHidden();
    expect(await readSaved()).toEqual(before);
    await rows.locator('input').check();
    await expect(confirm).toBeVisible();
    await expect(apply).toBeVisible();
    await expect(apply).toBeDisabled();
    await confirm.check();
    for(const [width,colorScheme] of [[980,'light'],[360,'dark']] as const){
      await reader.setViewportSize({width,height:860});
      await reader.emulateMedia({colorScheme});
      await rows.scrollIntoViewIfNeeded();
      const dialog=reader.locator('#pdf-terms-dialog');
      expect(await dialog.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
      await dialog.screenshot({path:info.outputPath('project-'+colorScheme+'.png')});
    }
    await changeMembership(false,2);
    await apply.click();
    await expect(status).toContainText('项目归属已变化');
    await expect(apply).toBeDisabled();
    await expect(confirm).not.toBeChecked();
    await expect(draft).toHaveValue('未保存的译法');
    expect(await readSaved()).toEqual(before);
    const refresh=reader.locator('#pdf-term-reuse-refresh');
    await refresh.click();
    await expect(rows).toHaveCount(3);
    await expect(source.locator('option[value="project"]')).toHaveCount(0);
    await changeMembership(true,3);
    await refresh.click();
    await expect(source).toHaveValue('project');
    await expect(rows).toHaveCount(1);
    await rows.locator('input').check();await confirm.check();
    await apply.click();
    await expect(status).toContainText('旧译文未改变');
    await expect(source.locator('option:checked')).toHaveText('同项目 · 暂无新词条');
    await expect(apply).toBeHidden();
    await expect(confirm).toBeHidden();
    await expect(rows).toHaveCount(0);
    await expect(draft).toHaveValue('未保存的译法');
    const after=await readSaved();
    expect(after.pdfDocumentTranslationRetainedV1).toEqual(before.pdfDocumentTranslationRetainedV1);
    const records=Object.values(after.documentTranslationMemoryV1) as any[];
    const target=records.find(item=>item.confirmedTerms.some((term:any)=>term.target==='本文校准'));
    expect(target.confirmedTerms).toHaveLength(2);
    expect(target.confirmedTerms.find((term:any)=>term.source==='kernel').provenance).toMatchObject({
      origin:{title:src.name},confirmed:{title:dest.name,targetLanguage:'zh-CN'},
    });
    expect(textRequests.length+visionRequests.length).toBe(calls);
  }finally{await reader.close();await restore();}
});

test('explicitly reuses confirmed paper terms with provenance, preserves all old paragraphs and restores evidence from backup',async({},info)=>{
 test.setTimeout(120000);const restore=await preserve(),worker=context.serviceWorkers()[0]!,reader=await context.newPage(),options=await context.newPage();
 const a=paper('演示文本-来源A.pdf'),b=paper('演示文本-目标B.pdf',true);
 // Give B distinct source content while keeping its first two natural-language anchors.
 b.buffer=createTwoPageTextPdf('The kernel describes the sample in paper B.','The calibration describes observations in paper B.');b.record.sourceFingerprint=createHash('sha256').update(b.buffer).digest('hex');b.record.documentSignatures=['The kernel describes the sample in paper B.','The calibration describes observations in paper B.'].map((t,i)=>pdfDocumentTranslationSessionBlockSignature(i+1,t,0));b.record.scopeSignatures=[...b.record.documentSignatures];b.record.blocks.forEach((block,i)=>block.signature=b.record.documentSignatures[i]!);
 const readMemory=()=>worker.evaluate(async key=>(await(globalThis as any).chrome.storage.local.get(key))[key]??{},memoryKey);
 try{
  a.file=info.outputPath(a.name);b.file=info.outputPath(b.name);await writeFile(a.file,a.buffer);await writeFile(b.file,b.buffer);
  await worker.evaluate(async({records,key})=>{await(globalThis as any).chrome.storage.local.set({pdfDocumentTranslationRetainedV1:records,[key]:{}})},{records:[a.record,b.record],key:memoryKey});
  await open(reader,a);await add(reader,'kernel','核函数');await add(reader,'calibration','标定');
  const sourceMemory=Object.values(await readMemory()).find((m:any)=>m.confirmedTerms.some((t:any)=>t.source==='kernel')) as any;
  expect(sourceMemory.confirmedTerms.find((t:any)=>t.source==='kernel').provenance.origin).toMatchObject({title:a.name,pageNumber:1});
  await reader.locator('#pdf-terms-close').click();await open(reader,b);await add(reader,'calibration','本文人工约定');
  const before=await worker.evaluate(async()=>(await(globalThis as any).chrome.storage.local.get('pdfDocumentTranslationRetainedV1')).pdfDocumentTranslationRetainedV1);
  const requestCount=textRequests.length+visionRequests.length;
  await expect(reader.locator('#pdf-term-reuse')).not.toHaveAttribute('open');await reader.locator('#pdf-term-reuse > summary').click();await reader.locator('#pdf-term-reuse-source').selectOption(sourceMemory.documentId);
  const kernel=reader.locator('.pdf-term-reuse-row').filter({hasText:'kernel → 核函数'}),conflict=reader.locator('.pdf-term-reuse-row').filter({hasText:'calibration → 标定'});
  await expect(kernel).toContainText(a.name);await expect(kernel).toContainText('第 1 页');await expect(conflict.locator('input')).toBeDisabled();await expect(conflict).toContainText('冲突');
  await kernel.locator('input').check();await expect(reader.locator('#pdf-term-reuse-apply')).toBeDisabled();await reader.locator('#pdf-term-reuse-confirm').check();
  for(const [width,scheme] of [[1100,'light'],[360,'dark'],[300,'light']] as const){await reader.setViewportSize({width,height:800});await reader.emulateMedia({colorScheme:scheme});expect(await reader.locator('#pdf-terms-dialog').evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1);await reader.screenshot({path:info.outputPath(`reuse-${width}-${scheme}.png`)})}
  await reader.locator('#pdf-term-reuse-apply').click();await expect(reader.locator('#pdf-term-reuse-status')).toContainText('旧译文未改变');
  const memories=await readMemory(),destination=Object.values(memories).find((m:any)=>m.documentId!==sourceMemory.documentId&&m.confirmedTerms.some((t:any)=>t.source==='kernel')) as any;
  const reused=destination.confirmedTerms.find((t:any)=>t.source==='kernel');expect(reused.provenance).toMatchObject({origin:{title:a.name,pageNumber:1},confirmed:{title:b.name,targetLanguage:'zh-CN'},via:{documentId:sourceMemory.documentId}});
  expect(memories[sourceMemory.documentId]).toEqual(sourceMemory);expect(await worker.evaluate(async()=>(await(globalThis as any).chrome.storage.local.get('pdfDocumentTranslationRetainedV1')).pdfDocumentTranslationRetainedV1)).toEqual(before);expect(textRequests.length+visionRequests.length).toBe(requestCount);
  await options.goto(`chrome-extension://${extensionId}/options.html#storage`);await options.locator('#library-storage-tools > summary').click();const download=options.waitForEvent('download');await options.locator('#export-library-backup').click();await(await download).saveAs(info.outputPath('term-source-backup.json'));
  const backup=JSON.parse(await readFile(info.outputPath('term-source-backup.json'),'utf8'));expect(backup.documentTerms[destination.documentId].confirmedTerms.find((t:any)=>t.source==='kernel').provenance).toEqual(reused.provenance);
  await reader.locator('#pdf-terms-close').click();await reader.goto('about:blank');
  await worker.evaluate(async({key,id})=>{const s=(globalThis as any).chrome.storage.local,m=(await s.get(key))[key];delete m[id];await s.set({[key]:m})},{key:memoryKey,id:destination.documentId});
  await options.locator('#library-backup-input').setInputFiles(info.outputPath('term-source-backup.json'));await expect(options.locator('#library-import-dialog')).toBeVisible();await options.locator('#library-import-confirm').click();await expect(options.locator('#retained-storage-action-status')).toContainText('未调用翻译接口');
  await open(reader,b);await reader.locator('#pdf-terms-manage > summary').click();const saved=reader.locator('#pdf-confirmed-terms-list details').filter({hasText:'kernel → 核函数'});await saved.locator('summary').click();await expect(saved).toContainText(a.name);await expect(saved).toContainText('本文确认');expect(textRequests.length+visionRequests.length).toBe(requestCount);
  // A deliberate local mocked request proves the existing prompt path uses wording only.
  const response=await reader.evaluate(async docId=>(globalThis as any).chrome.runtime.sendMessage({type:'TRANSLATE_SELECTION',payload:{requestId:'reuse-follow-up',documentId:docId,text:'The kernel describes a new sample.',pageUrl:'https://www.overleaf.com/term-reuse-new',targetLanguage:'zh-CN',sourceLanguage:'auto',style:'academic',contentMode:'plain',bypassCache:true}}),destination.documentId);
  expect(response.ok).toBe(true);expect(textRequests.length+visionRequests.length).toBe(requestCount+1);const request=JSON.stringify(textRequests.at(-1));expect(request).toContain('核函数');expect(request).not.toContain(a.name);expect(request).not.toContain('provenance');
 }finally{await reader.close();await options.close();await restore()}
});

test('rejects stale source choices without overwriting paper wording, and requires renewed confirmation after refresh',async()=>{
 const restore=await preserve(),worker=context.serviceWorkers()[0]!,reader=await context.newPage(),p=paper('演示文本-冲突检查.pdf',true);
 const term={id:'term-old',source:'kernel',target:'核函数',createdAt:1,updatedAt:1};
 try{
  await worker.evaluate(async({record,key,term})=>{await(globalThis as any).chrome.storage.local.set({pdfDocumentTranslationRetainedV1:[record],[key]:{'doc-old':{schemaVersion:1,documentId:'doc-old',label:'历史论文',updatedAt:1,confirmedTerms:[term],candidateTerms:[{id:'candidate',source:'not confirmed',target:'不可复用',createdAt:1}],recentTranslations:[],dismissedTermKeys:[]}}})},{record:p.record,key:memoryKey,term});
  await open(reader,p);const before=await worker.evaluate(async()=>(await(globalThis as any).chrome.storage.local.get('pdfDocumentTranslationRetainedV1')).pdfDocumentTranslationRetainedV1[0]);const requests=textRequests.length+visionRequests.length;await reader.locator('#pdf-term-reuse > summary').click();const row=reader.locator('.pdf-term-reuse-row');await expect(row).toHaveCount(1);await expect(row).toContainText('未记录语言');await row.locator('input').check();await reader.locator('#pdf-term-reuse-confirm').check();
  // Complete the adjacent glossary refresh before pressing Apply. The active
  // paper did not change. The selected source still needs the commit-time check.
  await reader.evaluate(()=>{
    const scope=globalThis as any,runtime=scope.chrome.runtime,send=runtime.sendMessage;
    const expected=new Set(['GET_DOCUMENT_MEMORY','GET_DOCUMENT_GLOSSARY']);
    scope.reuseRefreshDone=false;
    runtime.sendMessage=async(...args:any[])=>{
      const reply=await send.apply(runtime,args);
      if(expected.delete(args[0]?.type)&&!expected.size){
        runtime.sendMessage=send;
        requestAnimationFrame(()=>requestAnimationFrame(()=>{scope.reuseRefreshDone=true}));
      }
      return reply;
    };
  });
  await worker.evaluate(async key=>{const s=(globalThis as any).chrome.storage.local,m=(await s.get(key))[key];m['doc-old'].confirmedTerms[0].target='来源后来修改';m['doc-old'].confirmedTerms[0].updatedAt=2;await s.set({[key]:m})},memoryKey);
  await expect.poll(()=>reader.evaluate(()=>(globalThis as any).reuseRefreshDone)).toBe(true);
  await expect(reader.locator('#pdf-term-reuse-confirm')).toBeChecked();
  await expect(reader.locator('#pdf-term-reuse-apply')).toBeEnabled();
  await reader.locator('#pdf-term-reuse-apply').click();await expect(reader.locator('#pdf-term-reuse-status')).toContainText('已变化');await expect(reader.locator('#pdf-term-reuse-confirm')).not.toBeChecked();
  await reader.locator('#pdf-term-reuse-refresh').click();await expect(row).toContainText('来源后来修改');await expect(reader.locator('#pdf-term-reuse-apply')).toBeDisabled();expect(textRequests.length+visionRequests.length).toBe(requests);
  const kept=await worker.evaluate(async()=>(await(globalThis as any).chrome.storage.local.get('pdfDocumentTranslationRetainedV1')).pdfDocumentTranslationRetainedV1[0]);expect(kept.blocks).toEqual(before.blocks);const memories=await worker.evaluate(async key=>(await(globalThis as any).chrome.storage.local.get(key))[key],memoryKey);expect(Object.keys(memories)).toEqual(['doc-old']);
 }finally{await reader.close();await restore()}
});

for(const width of [1100,360])test(`remembers a PDF glossary scheme through renamed source reopening and protects existing work at ${width}px`,async({},info)=>{
  const restore=await preserve(),w=context.serviceWorkers()[0]!,reader=await context.newPage(),options=await context.newPage(),p=paper('scheme-source.pdf',true);
  const snapshot=()=>w.evaluate(async()=>await(globalThis as any).chrome.storage.local.get(null));
  const seed={glossaryProfiles:[{id:'statistics',name:'统计学',entries:[{source:'kernel',target:'统计核'}]},{id:'energy',name:'能源',entries:[{source:'kernel',target:'能源核'}]}],activeGlossaryProfileId:'statistics',academicGlossary:[{source:'sample',target:'样本'}]};
  try{
    p.file=info.outputPath('scheme-source.pdf');await writeFile(p.file,p.buffer);await w.evaluate(async({record,seed})=>{const c=(globalThis as any).chrome,s=(await c.storage.local.get('extensionSettings')).extensionSettings;await c.storage.local.set({extensionSettings:{...s,...seed},pdfDocumentTranslationRetainedV1:[record]})},{record:p.record,seed});await reader.setViewportSize({width,height:850});await open(reader,p);const choice=reader.getByLabel('本文术语方案',{exact:true});await expect(choice).toBeEnabled();await expect(choice).toHaveValue('');await expect(choice.locator('option:checked')).toHaveText('跟随默认：统计学');const before=await snapshot(),calls=textRequests.length+visionRequests.length;
    await choice.selectOption('energy');await expect(reader.locator('.document-glossary [role="status"]')).toContainText('已保存');await add(reader,'kernel','本文人工核函数');const saved=await snapshot();expect(saved.pdfDocumentTranslationRetainedV1).toEqual(before.pdfDocumentTranslationRetainedV1);await choice.scrollIntoViewIfNeeded();await reader.screenshot({path:info.outputPath(`document-scheme-${width}.png`)});
    await reader.locator('#pdf-terms-close').click();await reader.reload();await open(reader,p);await expect(choice).toHaveValue('energy');await expect(reader.locator('#pdf-confirmed-terms-list')).toContainText('本文人工核函数');const reopened=await snapshot();expect(reopened.extensionSettings).toEqual(saved.extensionSettings);expect(reopened[memoryKey]).toEqual(saved[memoryKey]);expect((reopened.pdfDocumentTranslationRetainedV1 as any[]).map(({updatedAt,...record})=>record)).toEqual((before.pdfDocumentTranslationRetainedV1 as any[]).map(({updatedAt,...record})=>record));expect((reopened.pdfDocumentTranslationRetainedV1 as any[])[0].updatedAt).toBeGreaterThanOrEqual((before.pdfDocumentTranslationRetainedV1 as any[])[0].updatedAt);
    await reader.locator('#pdf-terms-close').click();p.file=info.outputPath('renamed-scheme-source.pdf');await writeFile(p.file,p.buffer);await open(reader,p);await expect(choice).toHaveValue('energy');
    // Deletion leaves a visible missing selection and never switches to the other domain.
    await options.goto(`chrome-extension://${extensionId}/options.html#translation`);await options.locator('#academic-glossary').locator('xpath=ancestor::details').locator(':scope > summary').click();await options.locator('#glossary-profile').selectOption('energy');await manageGlossaryScheme(options,'delete');await options.locator('#save-button').click();await expect(options.locator('#save-button')).toBeDisabled();await reader.locator('#pdf-terms-close').click();await reader.locator('#pdf-document-translation-copy-menu > summary').click();await reader.locator('#pdf-document-terms').click();await expect(choice).toHaveValue('energy');await expect(choice.locator('option:checked')).toHaveText('已删除的方案（使用通用词表）');await expect(reader.locator('.document-glossary [role="status"]')).toContainText('通用词表');expect((await snapshot())[memoryKey]).toEqual(saved[memoryKey]);expect(((await snapshot()).pdfDocumentTranslationRetainedV1 as any[]).map(({updatedAt,...record})=>record)).toEqual((before.pdfDocumentTranslationRetainedV1 as any[]).map(({updatedAt,...record})=>record));expect(textRequests.length+visionRequests.length).toBe(calls);
  }finally{await reader.close();await options.close();await restore()}
});

const liveSchemeSeed={glossaryProfiles:[{id:'statistics',name:'统计学',entries:[{source:'kernel',target:'统计核'}]},{id:'energy',name:'能源',entries:[{source:'kernel',target:'能源核'}]}],activeGlossaryProfileId:'statistics',academicGlossary:[{source:'sample',target:'样本'}]};
async function seedLiveReader(record:ReturnType<typeof paper>['record']){await context.serviceWorkers()[0]!.evaluate(async({record,seed})=>{const c=(globalThis as any).chrome,s=(await c.storage.local.get('extensionSettings')).extensionSettings;await c.storage.local.set({extensionSettings:{...s,...seed,onboardingCompleted:true,purposePreferences:{purposes:['research'],researchField:'统计学'}},pdfDocumentTranslationRetainedV1:[record]})},{record,seed:liveSchemeSeed})}
for(const width of [1100,360])test(`refreshes an open PDF scheme after a purpose save without replacing the term draft at ${width}px`,async({},info)=>{
 const restore=await preserve(),w=context.serviceWorkers()[0]!,reader=await context.newPage(),options=await context.newPage(),p=paper('live-purpose.pdf',true);
 try{
  await seedLiveReader(p.record);await reader.setViewportSize({width,height:850});await open(reader,p);const choice=reader.getByLabel('本文术语方案',{exact:true});await expect(choice.locator('option:checked')).toHaveText('跟随默认：统计学');if(!await reader.locator('#pdf-terms-manage').evaluate((node:HTMLDetailsElement)=>node.open))await reader.locator('#pdf-terms-manage > summary').click();await reader.locator('#pdf-term-source').fill('unsaved kernel');await reader.locator('#pdf-term-target').fill('未保存的人工术语');const before=await w.evaluate(async()=>await(globalThis as any).chrome.storage.local.get(null)),calls=textRequests.length+visionRequests.length;
  await options.goto(`chrome-extension://${extensionId}/options.html#translation`);await options.locator('#purpose-preferences > summary').click();await options.locator('#purpose-research-field').fill('能源');await options.locator('#purpose-glossary-suggestion').getByRole('button',{name:'选择此方案'}).click();await options.locator('.purpose-preview-dialog button.primary').click();await options.locator('#save-button').click();await expect(options.locator('#save-button')).toBeDisabled();await reader.bringToFront();await expect(choice.locator('option:checked')).toHaveText('跟随默认：能源');await expect(choice).toHaveValue('');await expect(reader.locator('#pdf-term-source')).toHaveValue('unsaved kernel');await expect(reader.locator('#pdf-term-target')).toHaveValue('未保存的人工术语');
  const after=await w.evaluate(async()=>await(globalThis as any).chrome.storage.local.get(null));expect(after.pdfDocumentTranslationRetainedV1).toEqual(before.pdfDocumentTranslationRetainedV1);expect(after[memoryKey]).toEqual(before[memoryKey]);expect((after.extensionSettings as any).documentGlossaryProfiles).toEqual((before.extensionSettings as any).documentGlossaryProfiles);expect(textRequests.length+visionRequests.length).toBe(calls);await choice.scrollIntoViewIfNeeded();await reader.screenshot({path:info.outputPath(`live-purpose-${width}.png`)});
 }finally{await reader.close();await options.close();await restore()}
});
for(const operation of ['rename','delete'] as const)test(`refreshes a pinned PDF scheme on ${operation} while preserving the open editor`,async({},info)=>{
 const restore=await preserve(),w=context.serviceWorkers()[0]!,reader=await context.newPage(),options=await context.newPage(),p=paper('live-pinned.pdf',true);
 try{
  await seedLiveReader(p.record);await open(reader,p);const choice=reader.getByLabel('本文术语方案',{exact:true});await expect(choice).toBeEnabled();await choice.selectOption('statistics');await expect(reader.locator('.document-glossary [role="status"]')).toContainText('已保存');if(!await reader.locator('#pdf-terms-manage').evaluate((node:HTMLDetailsElement)=>node.open))await reader.locator('#pdf-terms-manage > summary').click();await reader.locator('#pdf-term-source').fill('original draft');await reader.locator('#pdf-term-target').fill('原人工草稿');const before=await w.evaluate(async()=>await(globalThis as any).chrome.storage.local.get(null)),calls=textRequests.length+visionRequests.length;
  await options.goto(`chrome-extension://${extensionId}/options.html#translation`);await options.locator('#academic-glossary').locator('xpath=ancestor::details').locator(':scope > summary').click();await options.locator('#glossary-profile').selectOption('statistics');await manageGlossaryScheme(options,operation,operation==='rename'?'统计与机器学习':undefined);await options.locator('#save-button').click();await expect(options.locator('#save-button')).toBeDisabled();await reader.bringToFront();await expect(choice).toHaveValue('statistics');await expect(choice.locator('option:checked')).toHaveText(operation==='rename'?'统计与机器学习':'已删除的方案（使用通用词表）');if(operation==='delete')await expect(reader.locator('.document-glossary [role="status"]')).toContainText('原术语方案已删除');await expect(reader.locator('#pdf-term-source')).toHaveValue('original draft');await expect(reader.locator('#pdf-term-target')).toHaveValue('原人工草稿');const after=await w.evaluate(async()=>await(globalThis as any).chrome.storage.local.get(null));expect(after.pdfDocumentTranslationRetainedV1).toEqual(before.pdfDocumentTranslationRetainedV1);expect(after[memoryKey]).toEqual(before[memoryKey]);expect((after.extensionSettings as any).documentGlossaryProfiles).toEqual((before.extensionSettings as any).documentGlossaryProfiles);expect(textRequests.length+visionRequests.length).toBe(calls);await choice.scrollIntoViewIfNeeded();await reader.screenshot({path:info.outputPath(`live-pinned-${operation}.png`)});
 }finally{await reader.close();await options.close();await restore()}
});

test('keeps a pending document choice through a concurrent rename and stops refreshing after the terms dialog closes',async()=>{
 const restore=await preserve(),w=context.serviceWorkers()[0]!,reader=await context.newPage(),p=paper('live-pending.pdf',true);
 try{
  await seedLiveReader(p.record);await open(reader,p);const choice=reader.getByLabel('本文术语方案',{exact:true});await expect(choice).toBeEnabled();await reader.evaluate(()=>{const g=globalThis as any,c=g.chrome,send=c.runtime.sendMessage.bind(c.runtime);g.schemeReads=0;g.schemeWriteReady=false;c.runtime.sendMessage=async(message:any,...args:any[])=>{if(message?.type==='GET_DOCUMENT_GLOSSARY')g.schemeReads++;const response=await send(message,...args);if(message?.type==='SET_DOCUMENT_GLOSSARY'){g.schemeWriteReady=true;await new Promise<void>(resolve=>{g.releaseSchemeWrite=resolve})}return response}});
  await choice.selectOption('energy');await expect.poll(()=>reader.evaluate(()=>(globalThis as any).schemeWriteReady)).toBe(true);await expect(choice).toBeDisabled();await w.evaluate(async()=>{const c=(globalThis as any).chrome,s=(await c.storage.local.get('extensionSettings')).extensionSettings;s.glossaryProfiles.find((p:any)=>p.id==='energy').name='能源研究';await c.storage.local.set({extensionSettings:s})});await expect(choice).toHaveValue('energy');await reader.evaluate(()=>(globalThis as any).releaseSchemeWrite());await expect(choice).toBeEnabled();await expect(choice.locator('option:checked')).toHaveText('能源研究');
  const closed=reader.evaluate(()=>new Promise<void>(resolve=>document.querySelector('#pdf-terms-dialog')!.addEventListener('close',()=>resolve(),{once:true})));await reader.locator('#pdf-terms-close').click();await closed;const reads=await reader.evaluate(()=>(globalThis as any).schemeReads);await w.evaluate(async()=>{const c=(globalThis as any).chrome,s=(await c.storage.local.get('extensionSettings')).extensionSettings;await c.storage.local.set({extensionSettings:{...s,activeGlossaryProfileId:'energy'}})});await reader.waitForTimeout(200);expect(await reader.evaluate(()=>(globalThis as any).schemeReads)).toBe(reads);
 }finally{await reader.evaluate(()=>(globalThis as any).releaseSchemeWrite?.());await reader.close();await restore()}
});

async function delayedTermReply(reader:Page){await reader.evaluate(()=>{const g=globalThis as any,c=g.chrome,send=c.runtime.sendMessage.bind(c.runtime);g.termReplyReady=false;g.holdTermReply=true;c.runtime.sendMessage=async(message:any,...args:any[])=>{const response=await send(message,...args);if(message?.type==='UPSERT_DOCUMENT_TERM'&&g.holdTermReply){g.holdTermReply=false;g.termReplyReady=true;await new Promise<void>(resolve=>g.releaseTermReply=resolve)}return response}})}
async function delayedCorrectionWrite(reader:Page){await reader.evaluate(()=>{const g=globalThis as any,c=g.chrome,set=c.storage.local.set.bind(c.storage.local);g.correctionWriteReady=false;g.holdCorrectionWrite=true;c.storage.local.set=async(values:any,...args:any[])=>{const result=await set(values,...args);if(g.holdCorrectionWrite&&'pdfDocumentTranslationRetainedV1' in values){g.holdCorrectionWrite=false;g.correctionWriteReady=true;await new Promise<void>(resolve=>g.releaseCorrectionWrite=resolve)}return result}})}
async function editSavedParagraph(reader:Page,index=0){const block=reader.locator('[data-translation-block]').nth(index);await block.hover();await block.locator('.pdf-paragraph-edit-action').click();return reader.locator('#pdf-paragraph-editor textarea').first()}
for(const [language,width] of [['zh-CN',1100],['en',360]] as const)test(`keeps a later PDF term draft when the earlier confirmation finishes in ${language} at ${width}px`,async({},info)=>{
 const restore=await preserve(),w=context.serviceWorkers()[0]!,reader=await context.newPage(),p=paper('term-continued.pdf',true);
 try{
  await seedLiveReader(p.record);await w.evaluate(async language=>await(globalThis as any).chrome.storage.local.set({uiLanguagePreference:language}),language);await reader.setViewportSize({width,height:850});await open(reader,p);const manage=reader.locator('#pdf-terms-manage');if(!await manage.evaluate((node:HTMLDetailsElement)=>node.open))await manage.locator('summary').click();const source=reader.locator('#pdf-term-source'),target=reader.locator('#pdf-term-target');await source.fill('kernel');await target.fill('本文人工核函数');const before=await w.evaluate(async()=>await(globalThis as any).chrome.storage.local.get(null)),calls=textRequests.length+visionRequests.length;await delayedTermReply(reader);await reader.locator('#pdf-terms-add button').click();await expect.poll(()=>reader.evaluate(()=>(globalThis as any).termReplyReady)).toBe(true);await source.fill('calibration');await target.fill('后续人工标定草稿');await reader.evaluate(()=>(globalThis as any).releaseTermReply());await expect(reader.locator('#pdf-terms-add button')).toBeEnabled();await expect(source).toHaveValue('calibration');await expect(target).toHaveValue('后续人工标定草稿');await expect(manage).toHaveJSProperty('open',true);await expect(target).toBeFocused();await expect(reader.locator('#pdf-terms-status')).toContainText(language==='en'?'draft':'草稿');
  const saved=await w.evaluate(async()=>await(globalThis as any).chrome.storage.local.get(null));expect(saved.pdfDocumentTranslationRetainedV1).toEqual(before.pdfDocumentTranslationRetainedV1);expect(saved.extensionSettings).toEqual(before.extensionSettings);const memory=Object.values(saved[memoryKey] as any).find((entry:any)=>entry.confirmedTerms.some((term:any)=>term.source==='kernel')) as any;expect(memory.confirmedTerms).toContainEqual(expect.objectContaining({source:'kernel',target:'本文人工核函数'}));expect(memory.confirmedTerms.some((term:any)=>term.source==='calibration')).toBe(false);await reader.screenshot({path:info.outputPath(`continued-term-${language}.png`)});
  await reader.locator('#pdf-terms-add button').click();await expect(source).toHaveValue('');await expect(manage).toHaveJSProperty('open',true);await expect(reader.locator('#pdf-terms-status')).toContainText(language==='en'?'saved':'已保存');expect(textRequests.length+visionRequests.length).toBe(calls);
 }finally{await reader.evaluate(()=>(globalThis as any).releaseTermReply?.());await reader.close();await restore()}
});
for(const [language,width] of [['zh-CN',1100],['en',360]] as const)test(`keeps later manual PDF edits after a pending correction saves and allows a second save in ${language} at ${width}px`,async({},info)=>{
 const restore=await preserve(),w=context.serviceWorkers()[0]!,reader=await context.newPage(),p=paper('correction-continued.pdf',true);
 try{
  await seedLiveReader(p.record);await w.evaluate(async language=>await(globalThis as any).chrome.storage.local.set({uiLanguagePreference:language}),language);await reader.setViewportSize({width,height:850});await open(reader,p);await add(reader,'kernel','本文人工核函数');await reader.locator('#pdf-terms-close').click();await reader.locator('#pdf-document-translation-view-reading').click();const before=await w.evaluate(async()=>await(globalThis as any).chrome.storage.local.get(null)),calls=textRequests.length+visionRequests.length,input=await editSavedParagraph(reader),first='第一份人工修正：内核描述样本 ',later='继续编辑的人工草稿：内核描述样本 ';await input.fill(first);await delayedCorrectionWrite(reader);await reader.locator('#pdf-paragraph-editor-save').click();await expect.poll(()=>reader.evaluate(()=>(globalThis as any).correctionWriteReady)).toBe(true);await input.fill(later);await reader.evaluate(()=>(globalThis as any).releaseCorrectionWrite());await expect(reader.locator('#pdf-paragraph-editor-save')).toBeEnabled();await expect(reader.locator('#pdf-paragraph-editor')).toBeVisible();await expect(input).toHaveValue(later);await expect(input).toBeFocused();await expect(reader.locator('#pdf-paragraph-editor-status')).toContainText(language==='en'?'draft':'草稿');
  const firstSaved=await w.evaluate(async()=>await(globalThis as any).chrome.storage.local.get(null)),record=(firstSaved.pdfDocumentTranslationRetainedV1 as any[])[0],firstBlock=record.blocks.find((block:any)=>block.signature===p.record.documentSignatures[0]),beforeBlocks=(before.pdfDocumentTranslationRetainedV1 as any[])[0].blocks;expect(firstBlock).toBeDefined();expect(firstBlock.formulaDocument.translationTemplate).toContain(first);expect(firstBlock.formulaDocument.translationTemplate).not.toContain(later);expect(firstBlock.formulaDocument.formulas).toEqual(beforeBlocks.find((block:any)=>block.signature===p.record.documentSignatures[0]).formulaDocument.formulas);expect(record.blocks.find((block:any)=>block.signature===p.record.documentSignatures[1])).toEqual(beforeBlocks.find((block:any)=>block.signature===p.record.documentSignatures[1]));expect(firstSaved[memoryKey]).toEqual(before[memoryKey]);expect(firstSaved.extensionSettings).toEqual(before.extensionSettings);await reader.screenshot({path:info.outputPath(`continued-correction-${language}.png`)});
  await reader.locator('#pdf-paragraph-editor-save').click();await expect(reader.locator('#pdf-paragraph-editor')).not.toBeVisible();const after=await w.evaluate(async()=>await(globalThis as any).chrome.storage.local.get(null)),updated=(after.pdfDocumentTranslationRetainedV1 as any[])[0].blocks.find((block:any)=>block.signature===p.record.documentSignatures[0]);expect(updated.formulaDocument.translationTemplate).toContain(later);expect(updated.revisions.some((revision:any)=>revision.formulaDocument?.translationTemplate.includes(first))).toBe(true);expect(updated.manualCorrection).toBe(true);expect(updated.formulaDocument.formulas).toEqual(firstBlock.formulaDocument.formulas);expect(textRequests.length+visionRequests.length).toBe(calls);
 }finally{await reader.evaluate(()=>(globalThis as any).releaseCorrectionWrite?.());await reader.close();await restore()}
});

test('does not close a newer paragraph editor when an earlier correction finishes saving',async()=>{
 const restore=await preserve(),reader=await context.newPage(),p=paper('correction-reopened.pdf',true);
 try{
  await seedLiveReader(p.record);await open(reader,p);await reader.locator('#pdf-terms-close').click();await reader.locator('#pdf-document-translation-view-reading').click();const input=await editSavedParagraph(reader);await input.fill('第一段已提交的修正 ');await delayedCorrectionWrite(reader);await reader.locator('#pdf-paragraph-editor-save').click();await expect.poll(()=>reader.evaluate(()=>(globalThis as any).correctionWriteReady)).toBe(true);await reader.locator('#pdf-paragraph-editor-cancel').click();const next=await editSavedParagraph(reader,1);await next.fill('第二段尚未保存的人工草稿');await reader.evaluate(()=>(globalThis as any).releaseCorrectionWrite());await expect(reader.locator('#pdf-paragraph-editor-save')).toBeEnabled();await expect(reader.locator('#pdf-paragraph-editor')).toBeVisible();await expect(next).toHaveValue('第二段尚未保存的人工草稿');
 }finally{await reader.evaluate(()=>(globalThis as any).releaseCorrectionWrite?.());await reader.close();await restore()}
});

function historyPaper(name:string){
 const p=paper(name,true),formula=p.record.blocks[0]!.formulaDocument!;
 const revisions=['甲','乙'].map((label,index)=>({id:`revision-history-${index}`,createdAt:index+1,reason:'correction',translatedText:`历史版本${label} {{m1}}。`,formulaDocument:{...formula,translationTemplate:`历史版本${label} {{m1}}。`}}));p.record.blocks[0]!.revisions=revisions;return p;
}
async function openHistory(reader:Page){if(await reader.locator('#pdf-terms-dialog').evaluate((node:HTMLDialogElement)=>node.open))await reader.locator('#pdf-terms-close').click();const menu=reader.locator('#pdf-document-translation-copy-menu');if(!await menu.evaluate((node:HTMLDetailsElement)=>node.open))await menu.locator(':scope > summary').click();await reader.locator('#pdf-document-history').click();await expect(reader.locator('#pdf-history-dialog')).toBeVisible()}
for(const [language,width] of [['zh-CN',1100],['en',360]] as const)test(`locks the submitted history choice while restoring and preserves formulas and terms in ${language} at ${width}px`,async({},info)=>{
 const restore=await preserve(),w=context.serviceWorkers()[0]!,reader=await context.newPage(),p=historyPaper('history-pending.pdf');
 try{
  await seedLiveReader(p.record);await w.evaluate(async language=>await(globalThis as any).chrome.storage.local.set({uiLanguagePreference:language}),language);await reader.setViewportSize({width,height:850});await open(reader,p);await add(reader,'kernel','本文确认的核函数');await openHistory(reader);await reader.locator('#pdf-history-version').selectOption('revision-history-0');const before=await w.evaluate(async()=>await(globalThis as any).chrome.storage.local.get(null)),calls=textRequests.length+visionRequests.length;await delayedCorrectionWrite(reader);await reader.locator('#pdf-history-restore').click();await expect.poll(()=>reader.evaluate(()=>(globalThis as any).correctionWriteReady)).toBe(true);await expect(reader.locator('#pdf-history-restore')).toBeDisabled();await expect(reader.locator('#pdf-history-paragraph')).toBeDisabled();await expect(reader.locator('#pdf-history-version')).toBeDisabled();await expect(reader.locator('#pdf-history-status')).toContainText(language==='en'?'Restoring':'正在恢复');await reader.screenshot({path:info.outputPath(`history-pending-${language}.png`)});await reader.evaluate(()=>(globalThis as any).releaseCorrectionWrite());await expect(reader.locator('#pdf-history-dialog')).not.toBeVisible();
  const after=await w.evaluate(async()=>await(globalThis as any).chrome.storage.local.get(null)),blocks=(after.pdfDocumentTranslationRetainedV1 as any[])[0].blocks,changed=blocks.find((b:any)=>b.signature===p.record.documentSignatures[0]),old=(before.pdfDocumentTranslationRetainedV1 as any[])[0].blocks;expect(changed.formulaDocument.translationTemplate).toBe('历史版本甲 {{m1}}。');expect(changed.formulaDocument.formulas).toEqual(old.find((b:any)=>b.signature===p.record.documentSignatures[0]).formulaDocument.formulas);expect(changed.revisions.some((r:any)=>r.formulaDocument?.translationTemplate===p.record.blocks[0]!.formulaDocument!.translationTemplate)).toBe(true);expect(blocks.find((b:any)=>b.signature===p.record.documentSignatures[1])).toEqual(old.find((b:any)=>b.signature===p.record.documentSignatures[1]));expect(after[memoryKey]).toEqual(before[memoryKey]);expect(after.extensionSettings).toEqual(before.extensionSettings);expect(textRequests.length+visionRequests.length).toBe(calls);
 }finally{await reader.evaluate(()=>(globalThis as any).releaseCorrectionWrite?.());await reader.close();await restore()}
});

test('keeps a reopened history window when an earlier restore finishes and refreshes its comparison',async()=>{
 const restore=await preserve(),reader=await context.newPage(),p=historyPaper('history-reopened.pdf');
 try{
  await seedLiveReader(p.record);await open(reader,p);await openHistory(reader);await reader.locator('#pdf-history-version').selectOption('revision-history-0');await delayedCorrectionWrite(reader);await reader.locator('#pdf-history-restore').click();await expect.poll(()=>reader.evaluate(()=>(globalThis as any).correctionWriteReady)).toBe(true);await reader.locator('#pdf-history-close').click();await openHistory(reader);const selected=await reader.locator('#pdf-history-version').inputValue();await reader.evaluate(()=>(globalThis as any).releaseCorrectionWrite());await expect(reader.locator('#pdf-history-restore')).toBeEnabled();await expect(reader.locator('#pdf-history-dialog')).toBeVisible();await expect(reader.locator('#pdf-history-version')).toHaveValue(selected);await expect(reader.locator('#pdf-history-current')).toContainText('历史版本甲');
 }finally{await reader.evaluate(()=>(globalThis as any).releaseCorrectionWrite?.());await reader.close();await restore()}
});

test('returns an undone manual correction through history without changing the document terms or scheme',async()=>{
 const restore=await preserve(),w=context.serviceWorkers()[0]!,reader=await context.newPage(),p=historyPaper('undo-history-roundtrip.pdf');
 try{
  await seedLiveReader(p.record);await open(reader,p);await add(reader,'kernel','本文人工核函数');await reader.locator('#pdf-terms-close').click();await reader.locator('#pdf-document-translation-view-reading').click();const before=await w.evaluate(async()=>await(globalThis as any).chrome.storage.local.get(null)),calls=textRequests.length+visionRequests.length,input=await editSavedParagraph(reader),corrected='准备撤销的人工修正 ';await input.fill(corrected);await reader.locator('#pdf-paragraph-editor-save').click();await expect(reader.locator('#pdf-paragraph-editor')).not.toBeVisible();await reader.locator('#pdf-document-translation-copy-menu > summary').click();await reader.locator('#pdf-document-undo-correction').click();await expect(reader.locator('[data-translation-block]').first()).not.toContainText(corrected);await openHistory(reader);const saved=await w.evaluate(async()=>await(globalThis as any).chrome.storage.local.get('pdfDocumentTranslationRetainedV1')),block=(saved.pdfDocumentTranslationRetainedV1 as any[])[0].blocks.find((b:any)=>b.signature===p.record.documentSignatures[0]),version=block.revisions.find((r:any)=>r.formulaDocument?.translationTemplate.includes(corrected));expect(version).toBeDefined();const choices=await reader.locator('#pdf-history-version option').evaluateAll(nodes=>nodes.map(node=>(node as HTMLOptionElement).value));let found=false;for(const choice of choices){await reader.locator('#pdf-history-version').selectOption(choice);if((await reader.locator('#pdf-history-previous').textContent())?.includes(corrected.trim())){found=true;break}}expect(found).toBe(true);await expect(reader.locator('#pdf-history-previous')).toContainText(corrected.trim());await reader.locator('#pdf-history-restore').click();await expect(reader.locator('#pdf-history-dialog')).not.toBeVisible();const after=await w.evaluate(async()=>await(globalThis as any).chrome.storage.local.get(null)),restored=(after.pdfDocumentTranslationRetainedV1 as any[])[0].blocks.find((b:any)=>b.signature===p.record.documentSignatures[0]);expect(restored.formulaDocument.translationTemplate).toContain(corrected);expect(restored.formulaDocument.formulas).toEqual(p.record.blocks[0]!.formulaDocument!.formulas);expect(after[memoryKey]).toEqual(before[memoryKey]);expect(after.extensionSettings).toEqual(before.extensionSettings);expect(textRequests.length+visionRequests.length).toBe(calls);
 }finally{await reader.close();await restore()}
});

test('preserves restored history when reopening the PDF source during a pending save',async()=>{
 const restore=await preserve(),reader=await context.newPage(),p=historyPaper('history-new-document.pdf');
 try{
  await seedLiveReader(p.record);await open(reader,p);await openHistory(reader);await reader.locator('#pdf-history-version').selectOption('revision-history-0');await delayedCorrectionWrite(reader);await reader.locator('#pdf-history-restore').click();await expect.poll(()=>reader.evaluate(()=>(globalThis as any).correctionWriteReady)).toBe(true);await reader.locator('#pdf-history-close').click();await reader.locator('#file-input').setInputFiles({name:p.name,mimeType:'application/pdf',buffer:p.buffer});await expect(reader.locator('.pdf-page[data-page-number="1"]')).toHaveAttribute('data-rendered','ready');await expect(reader.locator('#pdf-document-translation')).toHaveAttribute('data-phase','idle');await expect(reader.locator('#pdf-document-translation')).not.toBeVisible();await reader.evaluate(()=>(globalThis as any).releaseCorrectionWrite());await reader.waitForTimeout(200);await expect(reader.locator('#pdf-document-translation')).toHaveAttribute('data-phase','idle');await expect(reader.locator('#pdf-document-translation')).not.toBeVisible();await open(reader,p);await openHistory(reader);await reader.locator('#pdf-history-version').selectOption('revision-history-1');await expect(reader.locator('#pdf-history-dialog')).toBeVisible();await expect(reader.locator('#pdf-history-current')).toContainText('历史版本甲');await expect(reader.locator('#pdf-history-previous')).toContainText('历史版本乙');
 }finally{await reader.evaluate(()=>(globalThis as any).releaseCorrectionWrite?.());await reader.close();await restore()}
});

test('keeps the current translation and permits another history choice after both storage scopes fail',async()=>{
 const restore=await preserve(),reader=await context.newPage(),p=historyPaper('history-save-failure.pdf');
 try{
  await seedLiveReader(p.record);await open(reader,p);await openHistory(reader);const current=await reader.locator('#pdf-history-current').textContent();await reader.evaluate(()=>{const c=(globalThis as any).chrome;for(const [scope,key] of [['session','pdfDocumentTranslationSessionsV1'],['local','pdfDocumentTranslationRetainedV1']] as const){const area=c.storage[scope],set=area.set.bind(area);area.set=async(values:any,...args:any[])=>{if(key in values)throw new Error('Offline fixture: storage unavailable');return set(values,...args)}}});await reader.locator('#pdf-history-restore').click();await expect(reader.locator('#pdf-history-status')).toContainText('恢复未能保存');await expect(reader.locator('#pdf-history-dialog')).toBeVisible();await expect(reader.locator('#pdf-history-restore')).toBeEnabled();await expect(reader.locator('#pdf-history-current')).toHaveText(current!);await reader.locator('#pdf-history-version').selectOption('revision-history-1');await expect(reader.locator('#pdf-history-previous')).toContainText('历史版本乙');
 }finally{await reader.close();await restore()}
});

test('keeps a PDF pinned scheme and unsaved term draft after accepting a field recommendation',async()=>{
 const restore=await preserve(),w=context.serviceWorkers()[0]!,reader=await context.newPage(),options=await context.newPage(),p=paper('pinned-field-recommendation.pdf',true);
 try{
  await seedLiveReader(p.record);await open(reader,p);const choice=reader.getByLabel('本文术语方案',{exact:true});await choice.selectOption('statistics');await expect(choice).toHaveValue('statistics');await expect(choice).toBeEnabled();
  if(!await reader.locator('#pdf-terms-manage').evaluate((node:HTMLDetailsElement)=>node.open))await reader.locator('#pdf-terms-manage > summary').click();
  await reader.locator('#pdf-term-source').fill('unsaved source');await reader.locator('#pdf-term-target').fill('保留的人工草稿');
  const before=await w.evaluate(async()=>await(globalThis as any).chrome.storage.local.get(null)),calls=textRequests.length+visionRequests.length;
  await options.goto(`chrome-extension://${extensionId}/options.html#translation`);await options.locator('#purpose-preferences > summary').click();await options.locator('#purpose-research-field').fill('能源');await options.locator('#purpose-glossary-suggestion').getByRole('button',{name:'选择此方案'}).click();await options.locator('.purpose-preview-dialog button.primary').click();await options.locator('#save-button').click();await expect(options.locator('#save-button')).toBeDisabled();
  await reader.bringToFront();await expect(choice).toHaveValue('statistics');await expect(reader.locator('#pdf-term-source')).toHaveValue('unsaved source');await expect(reader.locator('#pdf-term-target')).toHaveValue('保留的人工草稿');
  const after=await w.evaluate(async()=>await(globalThis as any).chrome.storage.local.get(null));expect((after.extensionSettings as any).activeGlossaryProfileId).toBe('energy');expect((after.extensionSettings as any).documentGlossaryProfiles).toEqual((before.extensionSettings as any).documentGlossaryProfiles);expect(after[memoryKey]).toEqual(before[memoryKey]);expect(after.pdfDocumentTranslationRetainedV1).toEqual(before.pdfDocumentTranslationRetainedV1);expect(textRequests.length+visionRequests.length).toBe(calls);
 }finally{await reader.close();await options.close();await restore()}
});

test('checks only uninterrupted phrase occurrences around PDF formulas and keeps a protected manual paragraph',async()=>{
  const restore = await preserve();
  const worker = context.serviceWorkers()[0]!;
  const reader = await context.newPage();
  const doc = paper('Term boundaries.pdf',true,[
    'The neural $x$ network is a separate example.',
    'A neural network describes the sample.',
  ]);
  const calls = textRequests.length + visionRequests.length;
  const read = () => worker.evaluate(async () => {
    const local = (globalThis as any).chrome.storage.local;
    return (await local.get('pdfDocumentTranslationRetainedV1')).pdfDocumentTranslationRetainedV1;
  });
  try {
    await worker.evaluate(async record=>{
      await (globalThis as any).chrome.storage.local.set({
        pdfDocumentTranslationRetainedV1:[record],documentTranslationMemoryV1:{},
      });
    },doc.record);
    await open(reader,doc);
    const before = await read();
    await add(reader,'neural network','神经网络');
    const candidates = reader.locator('#pdf-terms-candidate option');
    await expect(candidates).toHaveCount(1);
    await expect(candidates).toHaveText('第 2 页 · neural network · 已校订');
    await expect(reader.locator('#pdf-terms-context')).toContainText('A neural network describes the sample.');
    await expect(reader.locator('#pdf-terms-explanation')).toContainText('本段已人工校订');
    await expect(reader.locator('#pdf-terms-apply')).toBeDisabled();
    await expect(reader.locator('#pdf-terms-current')).toContainText('人工修正的校准说明。');
    expect(await read()).toEqual(before);
    expect(textRequests.length + visionRequests.length).toBe(calls);
  } finally {
    await reader.close();
    await restore();
  }
});
