import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import { getApiKey } from '../core/settings/repository';
import {createPassageExplanationHandlers} from '../core/background/passage-explanation-handlers';
import {readingQuestionInput} from '../core/content/passage-explanation';
vi.mock('../core/settings/repository',()=>({getSettings:vi.fn(async()=>({apiProfiles:[{id:'local',model:'offline-model',apiBaseUrl:'https://api.example.org'}],activeApiProfileId:'local',targetLanguage:'zh-CN'})),getApiKey:vi.fn(async()=>'offline-key')}));
const input={title:'',sources:[{originalText:'It may help.',label:'Current'}],terms:[]};
const sender={url:'chrome-extension://pi/pdf.html',documentId:'owner-a',tab:{id:1}} as any;
let permissions=true,changed:((changes:Record<string,unknown>,area:string)=>void)|undefined;
beforeEach(()=>{permissions=true;changed=undefined;vi.stubGlobal('browser',{runtime:{getURL:()=> 'chrome-extension://pi/'},storage:{local:{get:vi.fn(async()=>({}))},onChanged:{addListener:(listener:any)=>{changed=listener}}},permissions:{contains:vi.fn(async()=>permissions)},tabs:{onRemoved:{addListener:vi.fn()},onUpdated:{addListener:vi.fn()}}})});
afterEach(()=>vi.unstubAllGlobals());
it('binds the question and prior turns to the same PDF preview before contacting the provider', async () => {
  const explainPassage = vi.fn(async () => []);
  const handlers = createPassageExplanationHandlers({explainPassage});
  const base = {...input,targetLanguage:'zh-CN' as const};
  const turns = [{question:'What?',answer:'May help.'}];
  const question = readingQuestionInput(base,'paper','Why?',turns);
  const preview = {type:'PREVIEW_PASSAGE_EXPLANATION' as const,payload:{input:question}};
  expect(await handlers.PREVIEW_PASSAGE_EXPLANATION(preview,{...sender,url:'https://example.org/'})).toMatchObject({ok:false});
  const result = await handlers.PREVIEW_PASSAGE_EXPLANATION(preview,sender) as any;
  const send = (value:typeof question) => handlers.GENERATE_PASSAGE_EXPLANATION({
    type:'GENERATE_PASSAGE_EXPLANATION',payload:{input:value,requestId:'qa',configuration:result.data.configuration},
  },sender);
  expect(await send(readingQuestionInput(base,'paper','What else?',turns))).toMatchObject({ok:false});
  expect(await send(readingQuestionInput(base,'paper','Why?',[]))).toMatchObject({ok:false});
  expect(explainPassage).not.toHaveBeenCalled();
  expect(await send(question)).toMatchObject({ok:true});
  expect(explainPassage).toHaveBeenCalledTimes(1);
});
it('only accepts a per-document target from the PDF reader and binds it to generation', async () => {
  const explainPassage = vi.fn(async () => []);
  const handlers = createPassageExplanationHandlers({explainPassage});
  const paper = {...input, targetLanguage:'ja' as const};
  const request = {type:'PREVIEW_PASSAGE_EXPLANATION' as const, payload:{input:paper}};
  for (const url of ['https://example.org/pdf.html', 'chrome-extension://pi/sidepanel.html']) {
    expect(await handlers.PREVIEW_PASSAGE_EXPLANATION(request, {...sender,url})).toMatchObject({ok:false});
  }
  const preview = await handlers.PREVIEW_PASSAGE_EXPLANATION(request, sender) as any;
  expect(preview.data.language).toBe('ja');
  const generate = {type:'GENERATE_PASSAGE_EXPLANATION' as const, payload:{input:paper,requestId:'lang',configuration:preview.data.configuration}};
  expect(await handlers.GENERATE_PASSAGE_EXPLANATION({...generate,payload:{...generate.payload,input}},sender)).toMatchObject({ok:false});
  expect(explainPassage).not.toHaveBeenCalled();
  expect(await handlers.GENERATE_PASSAGE_EXPLANATION(generate,sender)).toMatchObject({ok:true});
  expect(explainPassage).toHaveBeenCalledWith(paper,'ja','offline-model',expect.anything(),expect.anything());
  expect(await handlers.PREVIEW_PASSAGE_EXPLANATION({...request,payload:{input}},sender)).toMatchObject({data:{language:'zh-CN'}});
});
it('offers setup before generation when a key or permission is missing without exposing credentials', async () => {
  const explainPassage = vi.fn();
  const handlers = createPassageExplanationHandlers({ explainPassage });
  const preview = () => handlers.PREVIEW_PASSAGE_EXPLANATION({ type:'PREVIEW_PASSAGE_EXPLANATION', payload:{input} }, sender);
  vi.mocked(getApiKey).mockResolvedValueOnce(undefined);
  expect(await preview()).toMatchObject({ok:true, data:{setupFocus:'api'}});
  permissions = false;
  expect(await preview()).toMatchObject({ok:true, data:{setupFocus:'api-permission'}});
  permissions = true;
  const ready = await preview();
  expect(ready).not.toHaveProperty('data.setupFocus');
  expect(JSON.stringify(ready)).not.toContain('offline-key');
  expect(explainPassage).not.toHaveBeenCalled();
});

it('checks configured permissions before any model call',async()=>{const explainPassage=vi.fn(),handlers=createPassageExplanationHandlers({explainPassage});const preview=await handlers.PREVIEW_PASSAGE_EXPLANATION({type:'PREVIEW_PASSAGE_EXPLANATION',payload:{input}},sender) as any;permissions=false;const response=await handlers.GENERATE_PASSAGE_EXPLANATION({type:'GENERATE_PASSAGE_EXPLANATION',payload:{input,requestId:'r',configuration:preview.data.configuration}},sender) as any;expect(response.ok).toBe(false);expect(explainPassage).not.toHaveBeenCalled()});
it('rejects preview mutation and never retries a failed provider call',async()=>{const explainPassage=vi.fn(async()=>{throw new Error('offline failure')}),handlers=createPassageExplanationHandlers({explainPassage});const preview=await handlers.PREVIEW_PASSAGE_EXPLANATION({type:'PREVIEW_PASSAGE_EXPLANATION',payload:{input}},sender) as any;
 const message={type:'GENERATE_PASSAGE_EXPLANATION' as const,payload:{input,requestId:'r',configuration:preview.data.configuration}};expect((await handlers.GENERATE_PASSAGE_EXPLANATION({...message,payload:{...message.payload,input:{...input,title:'changed'}}},sender) as any).ok).toBe(false);expect(explainPassage).not.toHaveBeenCalled();expect((await handlers.GENERATE_PASSAGE_EXPLANATION(message,sender) as any).ok).toBe(false);expect(explainPassage).toHaveBeenCalledTimes(1);
});
it('allows only the owning window to cancel and discards late results after settings change',async()=>{
 let release!:()=>void,signal:AbortSignal|undefined;const gate=new Promise<void>(resolve=>{release=resolve});const explainPassage=vi.fn(async(...args:any[])=>{signal=args[4];await gate;return [{kind:'source' as const,text:'May help.',sources:['s1']}]});const handlers=createPassageExplanationHandlers({explainPassage});const preview=await handlers.PREVIEW_PASSAGE_EXPLANATION({type:'PREVIEW_PASSAGE_EXPLANATION',payload:{input}},sender) as any;
 const pending=handlers.GENERATE_PASSAGE_EXPLANATION({type:'GENERATE_PASSAGE_EXPLANATION',payload:{input,requestId:'r',configuration:preview.data.configuration}},sender);await vi.waitFor(()=>expect(explainPassage).toHaveBeenCalled());await handlers.CANCEL_PASSAGE_EXPLANATION({type:'CANCEL_PASSAGE_EXPLANATION',payload:{requestId:'r'}},{...sender,documentId:'other-owner'});expect(signal?.aborted).toBe(false);changed?.({extensionSettings:{}},'local');expect(signal?.aborted).toBe(true);release();expect((await pending as any).ok).toBe(false);
});
it('rejects unrelated extension pages',async()=>{const handlers=createPassageExplanationHandlers({explainPassage:vi.fn()});expect((await handlers.PREVIEW_PASSAGE_EXPLANATION({type:'PREVIEW_PASSAGE_EXPLANATION',payload:{input}},{...sender,url:'chrome-extension://other/pdf.html'}) as any).ok).toBe(false)});

it('streams incremental discussion progress updates to extension pages while keeping final validation', async () => {
  const sendMessage = vi.fn(async () => undefined);
  vi.stubGlobal('browser', {
    runtime: { getURL: () => 'chrome-extension://pi/', sendMessage },
    storage: { local: { get: vi.fn(async () => ({})) }, onChanged: { addListener: vi.fn() } },
    permissions: { contains: vi.fn(async () => true) },
    tabs: { onRemoved: { addListener: vi.fn() }, onUpdated: { addListener: vi.fn() } },
  });
  const explainPassage = vi.fn(async (...args: any[]) => {
    const onPartialPoints = args[5] as ((points: string[]) => void) | undefined;
    onPartialPoints?.(['正在流式输出第一段']);
    return [{ kind: 'source' as const, text: '最终校验通过的第一段。', sources: ['s1'] }];
  });
  const handlers = createPassageExplanationHandlers({ explainPassage });
  const base = { ...input, targetLanguage: 'zh-CN' as const };
  const question = readingQuestionInput(base, 'paper', 'Why?', []);
  const preview = await handlers.PREVIEW_PASSAGE_EXPLANATION({ type: 'PREVIEW_PASSAGE_EXPLANATION', payload: { input: question } }, sender) as any;
  const response = await handlers.GENERATE_PASSAGE_EXPLANATION({
    type: 'GENERATE_PASSAGE_EXPLANATION',
    payload: { input: question, requestId: 'stream-1', configuration: preview.data.configuration },
  }, sender) as any;
  expect(response.ok).toBe(true);
  expect(sendMessage).toHaveBeenCalledWith({
    type: 'PASSAGE_EXPLANATION_PROGRESS',
    payload: { requestId: 'stream-1', points: ['正在流式输出第一段'] },
  });

  // Also verify non-discussion Passage Explanation streams when runtime.sendMessage is available
  sendMessage.mockClear();
  const explainPreview = await handlers.PREVIEW_PASSAGE_EXPLANATION({ type: 'PREVIEW_PASSAGE_EXPLANATION', payload: { input } }, sender) as any;
  const explainRes = await handlers.GENERATE_PASSAGE_EXPLANATION({
    type: 'GENERATE_PASSAGE_EXPLANATION',
    payload: { input, requestId: 'stream-2', configuration: explainPreview.data.configuration },
  }, sender) as any;
  expect(explainRes.ok).toBe(true);
  expect(sendMessage).toHaveBeenCalledWith({
    type: 'PASSAGE_EXPLANATION_PROGRESS',
    payload: { requestId: 'stream-2', points: ['正在流式输出第一段'] },
  });
});
