import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {
  VOCABULARY_BOOK_STORAGE_KEY as key, MAX_VOCABULARY_ENTRIES, listVocabularyEntries,
  saveVocabularyEntry, setVocabularySaved, vocabularyStatus, restoreVocabularyEntry, removeVocabularyEntry,
  exportVocabularyAnkiTsv, exportVocabularyMarkdown, removeVocabularySource, inspectVocabularySource,
} from '../core/dictionary/vocabulary-repository';
import {insertVocabularyNote, vocabularyNote, wordSourceHref} from '../core/dictionary/vocabulary-reading';
import {lookupTarget} from '../core/dictionary/lookup-language';
import {applyPublicUiLanguage} from '../core/i18n/ui-language';
import {saveWebExcerpt} from '../core/content/web-excerpt-repository';
import {exportDocumentLibraryBackup,previewDocumentLibraryBackup,importDocumentLibraryBackup} from '../core/translation/document-library-backup';

let local:Record<string,unknown>;
const get=vi.fn(async(keys:string|string[]|null)=>keys==null?structuredClone(local):
  Object.fromEntries((Array.isArray(keys)?keys:[keys]).filter(k=>k in local).map(k=>[k,structuredClone(local[k])])));
const set=vi.fn(async (values:Record<string,unknown>)=>{Object.assign(local,structuredClone(values))});
const remove=vi.fn(async(k:string)=>{delete local[k]});
const first={word:'convergence',meaning:'收敛'};
const second={word:'inference',meaning:'推断'};
const web={...first,sourceUrl:'https://example.org/notes#part',documentId:'doc-abcdef',targetLanguage:'zh-CN' as const,
  origin:{kind:'web' as const,prefix:'Uniform ',suffix:' holds here.'}};
const pdf={...first,documentId:'doc-pdf1',targetLanguage:'zh-CN' as const,
  origin:{kind:'pdf' as const,readingId:'ab'.repeat(16),anchor:{kind:'text-quote' as const,pageNumber:2,sourceText:first.word,prefix:'Uniform ',suffix:' holds here.'}}};
beforeEach(()=>{
  local={};
  vi.clearAllMocks();
  vi.stubGlobal('browser',{storage:{local:{get,set,remove}},runtime:{getURL:(path:string)=>'chrome-extension://pi'+path}});
});
afterEach(()=>vi.unstubAllGlobals());

describe('safe vocabulary changes',()=>{
  it('serializes concurrent additions and treats a duplicate save as an intent, never a toggle',async()=>{
    await Promise.all(Array.from({length:24},(_,i)=>setVocabularySaved({word:'word '+i,meaning:String(i)},true)));
    const [a,b]=await Promise.all([setVocabularySaved(first,true),setVocabularySaved({...first,word:'CONVERGENCE',meaning:'另一译法'},true)]);
    expect(a).toEqual(b);
    expect((await listVocabularyEntries()).length).toBe(25);
    expect((await listVocabularyEntries()).find(item=>item.key===first.word)).toMatchObject(first);
  });
  it('rejects stale removal, and undo never overwrites a newer word',async()=>{
    const item=await saveVocabularyEntry(first);
    const {version}=await vocabularyStatus(first.word);
    const newer=await saveVocabularyEntry({...first,meaning:'手动校对'});
    await expect(setVocabularySaved(first,false,version)).rejects.toThrow('其他窗口');
    await expect(setVocabularySaved(first,false)).rejects.toThrow('核对');
    await expect(restoreVocabularyEntry(item)).rejects.toThrow('其他窗口');
    expect(await listVocabularyEntries()).toEqual([newer]);
    await removeVocabularyEntry(first.word,(await vocabularyStatus(first.word)).version);
    await restoreVocabularyEntry(newer);
    expect(await listVocabularyEntries()).toEqual([newer]);
  });
  it('does not turn a failed read into an empty book, or acknowledge a failed write or removal',async()=>{
    await saveVocabularyEntry(first);
    const snapshot=structuredClone(local);
    get.mockRejectedValueOnce(new Error('read'));
    await expect(saveVocabularyEntry(second)).rejects.toThrow('读取失败');
    expect(set).toHaveBeenCalledTimes(1);
    set.mockRejectedValueOnce(new Error('quota'));
    await expect(saveVocabularyEntry(second)).rejects.toThrow('保存失败');
    remove.mockRejectedValueOnce(new Error('remove'));
    await expect(removeVocabularyEntry(first.word)).rejects.toThrow('保存失败');
    expect(local).toEqual(snapshot);
    await saveVocabularyEntry(second);
    expect(await listVocabularyEntries()).toHaveLength(2);
  });
  it('indicates a full book only for new words, keeping source actions available',async()=>{
    const item=await saveVocabularyEntry(first);
    local[key]=[item,...Array.from({length:MAX_VOCABULARY_ENTRIES-1},(_,i)=>({...item,key:'term'+i,word:'term'+i}))];
    const before=structuredClone(local);
    expect(await vocabularyStatus(second.word)).toEqual({saved:false,full:true});
    expect(await inspectVocabularySource({...web, ...second})).toEqual({saved:false,full:true});
    const known=await vocabularyStatus(first.word);
    expect(known.saved).toBe(true);
    expect(known.full).toBeUndefined();
    expect(await inspectVocabularySource(web)).toMatchObject({saved:true,canAppend:true});
    expect(local).toEqual(before);
  });
  it('preserves malformed, duplicate, newer-format and full books byte-for-byte',async()=>{
    const item=await saveVocabularyEntry(first);
    for(const value of [null,{},[item,null],[item,item],[{...item,extra:'keep'}],
      Array.from({length:MAX_VOCABULARY_ENTRIES},(_,i)=>({...item,key:'word'+i,word:'word'+i}))]){
      local[key]=value;
      const snapshot=JSON.stringify(local);
      await expect(saveVocabularyEntry(second)).rejects.toThrow('生词本');
      expect(JSON.stringify(local)).toBe(snapshot);
    }
    expect(set).toHaveBeenCalledTimes(1);
  });
  it('keeps clipped version 1 fields readable without rewriting the saved data',async()=>{
    const clipped=(limit:number)=>'a'.repeat(limit-1)+' ';
    const legacy={...await saveVocabularyEntry(first),meaning:clipped(600),sourceTitle:clipped(200),
      contextSentence:clipped(600),partOfSpeech:clipped(60),pronunciation:clipped(120)};
    local[key]=[legacy];
    const copy=structuredClone(local);
    expect(await listVocabularyEntries()).toEqual([legacy]);
    const backup=await exportDocumentLibraryBackup();
    expect(JSON.parse(backup).vocabulary).toEqual([legacy]);
    expect(local).toEqual(copy);
    await saveVocabularyEntry(second);
    expect(await listVocabularyEntries()).toContainEqual(legacy);
    local={};
    await importDocumentLibraryBackup(backup,(await previewDocumentLibraryBackup(backup)).token);
    expect(await listVocabularyEntries()).toEqual([legacy]);
    local[key]=[{...legacy,sourceTitle:'invalid '}];
    await expect(saveVocabularyEntry(second)).rejects.toThrow('生词本');
  });

  it('round-trips new long fields even when the limit falls inside a space or an emoji',async()=>{
    const newEntry=await saveVocabularyEntry({...first,sourceTitle:'a'.repeat(199)+' new',
      contextSentence:'b'.repeat(599)+' new',partOfSpeech:'c'.repeat(59)+' new',
      pronunciation:'d'.repeat(119)+' new',meaning:'e'.repeat(599)+'😀'});
    expect(newEntry).toMatchObject({sourceTitle:'a'.repeat(199),contextSentence:'b'.repeat(599),
      partOfSpeech:'c'.repeat(59),pronunciation:'d'.repeat(119),meaning:'e'.repeat(599)});
    expect(await listVocabularyEntries()).toEqual([newEntry]);
    expect(JSON.parse(await exportDocumentLibraryBackup()).vocabulary).toEqual([newEntry]);
  });
  it('does not export temporary URLs from legacy entries or rewrite locally stored values',async()=>{
    const old={...await saveVocabularyEntry(first),sourceUrl:'https://example.org/old?signature=private',sourceTitle:'Title'};
    local[key]=[old];
    for(const text of [await exportDocumentLibraryBackup(),exportVocabularyAnkiTsv([old]),exportVocabularyMarkdown([old])]){
      expect(text).not.toContain('signature=private');
      expect(text).toContain('Title');
    }
    expect(await listVocabularyEntries()).toEqual([old]);
  });
  it('omits credentials and file paths from new bookmarks',async()=>{
    for(const sourceUrl of ['file:///private/file.pdf','https://user:pass@example.org/','https://example.org/doc?token=private']){
      const item=await saveVocabularyEntry({...first,sourceUrl});
      expect(item.sourceUrl).toBeUndefined();
      expect(wordSourceHref(item)).toBeUndefined();
    }
  });
});

describe('one word with multiple verifiable locations', () => {
  const secondPage = { ...web, sourceUrl: 'https://example.org/reading', documentId: 'doc-ab123',
    meaning:'聚合', contextSentence:'The convergence of services.' };
  const laterInArticle = { ...web, origin:{ ...web.origin, prefix:'Pointwise ' }, contextSentence:'Pointwise convergence holds here.' };
  const nextPdfPage = { ...pdf, origin:{ ...pdf.origin, anchor:{ ...pdf.origin.anchor, pageNumber:3 } } };

  it('appends distinct web and PDF examples atomically and deduplicates repeated clicks', async () => {
    const primary = await saveVocabularyEntry({ ...web, meaning:'首次人工释义' });
    const prev = await vocabularyStatus(primary.word);
    await Promise.all([secondPage, laterInArticle, pdf, nextPdfPage, pdf, { ...web, sourceUrl:'https://example.org/notes?utm_source=ref', meaning:'不应覆盖' }]
      .map(input => setVocabularySaved(input, true)));
    const entries = await listVocabularyEntries();
    expect(entries).toHaveLength(1);
    const entry = entries[0]!;
    expect(entry).toMatchObject({ meaning:primary.meaning, sourceId:primary.sourceId, origin:web.origin });
    expect(entry.additionalSources).toHaveLength(4);
    expect(new Set([primary, ...entry.additionalSources!].map(row => row.sourceId)).size).toBe(5);
    expect(entry.additionalSources![0]).toMatchObject(secondPage);
    expect(await vocabularyStatus(first.word)).not.toEqual(prev);
    const before = structuredClone(local);
    await setVocabularySaved({ ...pdf, meaning:'不能覆盖' }, true);
    expect(local).toEqual(before);
    await expect(removeVocabularyEntry(first.word, prev.version)).rejects.toThrow('其他窗口');
    expect(local).toEqual(before);
  });

  it('attaches an example to a quick lookup without replacing its meaning or re-creating a removed entry', async () => {
    const original = await saveVocabularyEntry({ ...first, meaning:'人工修正' });
    const {version} = await vocabularyStatus(original.word);
    await setVocabularySaved(secondPage,true,version);
    const entry = (await listVocabularyEntries())[0]!;
    expect(entry.meaning).toBe('人工修正');
    expect(entry.origin).toBeUndefined();
    expect(entry.additionalSources?.[0]).toMatchObject(secondPage);
    const current = await vocabularyStatus(entry.word);
    await removeVocabularyEntry(entry.word,current.version);
    await expect(setVocabularySaved(pdf,true,current.version)).rejects.toThrow('其他窗口');
    expect(await listVocabularyEntries()).toEqual([]);
    await restoreVocabularyEntry(entry);
    expect(await listVocabularyEntries()).toEqual([entry]);
  });

  it('rejects malformed nested sources and failed appends without changing the book', async () => {
    const base = await saveVocabularyEntry(web);
    set.mockRejectedValueOnce(new Error('quota'));
    await expect(setVocabularySaved(pdf,true)).rejects.toThrow('保存失败');
    expect(await listVocabularyEntries()).toEqual([base]);
    await setVocabularySaved(pdf,true);
    const entry = (await listVocabularyEntries())[0]!;
    const extra = entry.additionalSources![0]!;
    for (const additionalSources of [
      [{...extra, extraField:'unknown'}], [{...extra, sourceId:base.sourceId}], [extra,extra],
      [{...extra, key:'another'}], [{...extra,additionalSources:[extra]}], [{...base,sourceId:crypto.randomUUID()}],
      [{...extra,origin:null}], [null], [], {}, 'invalid',
    ]) {
      local[key]=[{ ...entry, additionalSources }];
      const prior=structuredClone(local);
      await expect(saveVocabularyEntry(second)).rejects.toThrow('生词本');
      expect(local).toEqual(prior);
    }
  });

  it('removes one source at a time and only undoes against that exact resulting version', async () => {
    await setVocabularySaved(web,true);
    await setVocabularySaved(pdf,true);
    const entry = (await listVocabularyEntries())[0]!;
    const firstVersion = (await vocabularyStatus(first.word)).version!;
    const receipt = await removeVocabularySource(entry.key,entry.sourceId!,firstVersion);
    const [only] = await listVocabularyEntries();
    expect(only?.sourceId).toBe(entry.additionalSources![0]!.sourceId);
    expect(only?.origin).toEqual(pdf.origin);
    expect(only?.additionalSources).toBeUndefined();
    await restoreVocabularyEntry(entry,receipt);
    expect(await listVocabularyEntries()).toEqual([entry]);
    const after = await removeVocabularySource(entry.key,entry.additionalSources![0]!.sourceId!,firstVersion);
    await setVocabularySaved(secondPage,true);
    const current = structuredClone(local);
    await expect(restoreVocabularyEntry(entry,after)).rejects.toThrow('其他窗口');
    expect(local).toEqual(current);
  });

  it('only reveals whether the current quote is new when explicitly checking a source', async () => {
    const entry = await saveVocabularyEntry(web);
    const snapshot = structuredClone(local);
    expect(await inspectVocabularySource(web)).toMatchObject({ saved:true,canAppend:false,sourceId:entry.sourceId });
    const other = await inspectVocabularySource(secondPage);
    expect(other).toEqual({ saved:true,canAppend:true,version:(await vocabularyStatus(first.word)).version });
    expect(await inspectVocabularySource(first)).toMatchObject({ canAppend:false });
    expect(local).toEqual(snapshot);
  });

  it('exports all examples once, previews new locations, and merges without losing local text or unrelated data', async () => {
    await setVocabularySaved(web,true);
    await setVocabularySaved(secondPage,true);
    await setVocabularySaved({...pdf,sourceTitle:'Test PDF',contextSentence:'Uniform convergence, on page two.'},true);
    const original = (await listVocabularyEntries())[0]!;
    for (const text of [exportVocabularyAnkiTsv([original]),exportVocabularyMarkdown([original])]) {
      expect(text).toContain('The convergence of services.');
      expect(text).toContain('Uniform convergence, on page two.');
      expect(text).toContain('Test PDF');
    }
    const backup = await exportDocumentLibraryBackup();
    expect(JSON.parse(backup)).toMatchObject({version:12, vocabulary:[original]});
    local={};
    const kept = await saveVocabularyEntry({...web,meaning:'手动释义'});
    const preview = await previewDocumentLibraryBackup(backup);
    expect(preview).toMatchObject({vocabularyAdded:0,vocabularyKept:1,vocabularySourcesAdded:2});
    await importDocumentLibraryBackup(backup,preview.token);
    const after = await listVocabularyEntries();
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({sourceId:kept.sourceId, meaning:kept.meaning, additionalSources:original.additionalSources});
    expect(await previewDocumentLibraryBackup(backup)).toMatchObject({vocabularySourcesAdded:0});
    await expect(previewDocumentLibraryBackup(JSON.stringify({...JSON.parse(backup),version:11}))).rejects.toThrow('生词本');
    expect(await listVocabularyEntries()).toEqual(after);
  });
});

describe('library backup and notes',()=>{
  it('builds a usable word link when an adjacent emoji straddles the quote boundary',async()=>{
    const prefix=('📖'+'a'.repeat(31)).slice(-32);
    const suffix=('b'.repeat(31)+'📖').slice(0,32);
    const clipped=await saveVocabularyEntry({...web,origin:{kind:'web',prefix,suffix}});
    expect(wordSourceHref(clipped)).toBe('https://example.org/notes#:~:text='+'a'.repeat(31)+'-,convergence,-'+'b'.repeat(31));
    expect((await listVocabularyEntries())[0]?.origin).toEqual(clipped.origin);
    expect(wordSourceHref({...clipped,origin:{kind:'web',prefix:'  ',suffix:'📖'}}))
      .toBe('https://example.org/notes#:~:text=convergence,-'+encodeURIComponent('📖'));
  });

  it('reopens a note on the same double-click selection and checks concurrent saves without merging other contexts',async()=>{
    const entry=await saveVocabularyEntry(web);
    const draft=await vocabularyNote(entry);
    const sourceText=first.word+' ';
    const prior={pageUrl:'https://example.org/notes',markerId:'old-double-click',createdAt:1,updatedAt:1,
      anchor:{sourceText,prefix:web.origin.prefix,suffix:web.origin.suffix},
      content:{originalText:first.word,translatedText:'此前译法',sourceTitle:'Earlier',note:'此前笔记'}};
    await saveWebExcerpt({...prior,markerId:'different',anchor:{...prior.anchor,prefix:'Pointwise '}});
    expect((await vocabularyNote(entry)).fresh).toBe(true);
    await saveWebExcerpt(prior);
    const before=structuredClone(local);
    expect(await vocabularyNote(entry)).toMatchObject({fresh:false,item:{markerId:prior.markerId,content:prior.content}});
    await expect(insertVocabularyNote(draft.item,{sourceTitle:'Mine',note:'待保存笔记'})).rejects.toThrow('草稿已保留');
    expect(local).toEqual(before);
  });
  it('round-trips web and PDF anchors, merges with local precedence and invalidates stale previews',async()=>{
    const existing=await saveVocabularyEntry(web);
    const page=await saveVocabularyEntry({...pdf,word:second.word,meaning:second.meaning,origin:{...pdf.origin,anchor:{...pdf.origin.anchor,sourceText:second.word}}});
    const text=await exportDocumentLibraryBackup();
    expect(JSON.parse(text)).toMatchObject({version:11,vocabulary:expect.arrayContaining([existing,page])});
    local={};
    const kept=await saveVocabularyEntry({...first,meaning:'人工释义'});
    const preview=await previewDocumentLibraryBackup(text);
    expect(preview).toMatchObject({vocabularyAdded:1,vocabularyKept:1,vocabularySourcesAdded:1});
    const later=await saveVocabularyEntry({word:'algorithm',meaning:'算法'});
    await expect(importDocumentLibraryBackup(text,preview.token)).rejects.toThrow('重新预览');
    expect(await listVocabularyEntries()).toHaveLength(2);
    await importDocumentLibraryBackup(text,(await previewDocumentLibraryBackup(text)).token);
    expect(await listVocabularyEntries()).toEqual(expect.arrayContaining([
      expect.objectContaining({ meaning:kept.meaning, key:kept.key, createdAt:kept.createdAt, additionalSources:[existing] }),page,later,
    ]));
    expect(await previewDocumentLibraryBackup(text)).toMatchObject({vocabularyAdded:0,vocabularyKept:2});
  });
  it('accepts old backups without touching the book and rejects incomplete or malformed version 11',async()=>{
    const old=await exportDocumentLibraryBackup();
    const item=await saveVocabularyEntry(first);
    await importDocumentLibraryBackup(old);
    const snapshot=structuredClone(local);
    for(const vocabulary of [undefined,null,[item,item],[{...item,origin:web.origin}],['bad']]){
      const text=JSON.stringify({...JSON.parse(old),version:11,vocabulary});
      await expect(importDocumentLibraryBackup(text)).rejects.toThrow('生词本');
      expect(local).toEqual(snapshot);
    }
    expect(await listVocabularyEntries()).toEqual([item]);
  });
  for(const [kind,input] of [['web',web],['PDF',pdf]] as const) {
    it('creates a '+kind+' note only on save, rejects concurrent inserts and reopens the saved note',async()=>{
      const entry=await saveVocabularyEntry(input);
      const snapshot=structuredClone(local);
      expect(wordSourceHref(entry)).toContain(kind==='web'?'text=':'excerpt=word-');
      const draft=await vocabularyNote(entry);
      expect(draft.fresh).toBe(true);
      expect(local).toEqual(snapshot);
      await insertVocabularyNote(draft.item,{note:'我的笔记',sourceTitle:'示例'});
      await expect(insertVocabularyNote(draft.item,{note:'另一份草稿',sourceTitle:'示例'})).rejects.toThrow();
      const found=await vocabularyNote(entry);
      expect(found.fresh).toBe(false);
      expect(found.item.content.note).toBe('我的笔记');
      await removeVocabularyEntry(entry.word);
      expect((await vocabularyNote(entry)).item.content.note).toBe('我的笔记');
    });
  }
});

it('uses the same short-word direction for the local preview and explicit lookup',()=>{
  expect(lookupTarget('收敛','zh-CN')).toBe('en');
  expect(lookupTarget('字','zh-TW')).toBe('en');
  expect(lookupTarget('convergence','en')).toBe('zh-CN');
  expect(lookupTarget('convergence','es')).toBe('es');
  try {
    applyPublicUiLanguage('en');
    expect(lookupTarget('die','en')).toBe('en');
    expect(lookupTarget('convergence','en')).toBe('en');
  } finally {
    applyPublicUiLanguage('zh-CN');
  }
});
