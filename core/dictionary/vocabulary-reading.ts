import type { VocabularyEntry } from './vocabulary-repository';
import { safeWordSourceUrl } from './vocabulary-repository';
import { normalizeExcerptCitation, type ExcerptCitation } from '../content/excerpt-citation';
import { listResearchExcerpts, type ResearchExcerpt } from '../content/research-excerpt-repository';
import { insertWebExcerpt, sameWebExcerptQuote, webExcerptPageUrl } from '../content/web-excerpt-repository';
import { mutatePdfReadingAnnotation } from '../pdf/reading-annotation-repository';
import { mutatePdfAreaNote } from '../pdf/area-note-repository';
import { textSourceUrl } from '../translation/library-search';

export function wordSourceHref(entry: VocabularyEntry): string | undefined {
  const origin=entry.origin;
  if (origin?.kind==='pdf' && entry.sourceId) return browser.runtime.getURL(`/pdf.html?excerpt=word-${entry.sourceId}`);
  const url=safeWordSourceUrl(entry.sourceUrl);
  if (origin?.kind==='web') return textSourceUrl(url,entry.word,origin.prefix,origin.suffix);
  return url;
}

/** A projection for source navigation and note drafting. Opening it does not create a note. */
export function vocabularyExcerpt(entry: VocabularyEntry): ResearchExcerpt | undefined {
  const {origin,sourceId,word,meaning,createdAt,updatedAt}=entry;
  if (!origin || !sourceId) return;
  const markerId='word-'+sourceId;
  const sourceUrl=safeWordSourceUrl(entry.sourceUrl);
  const citation={sourceTitle:entry.sourceTitle || (sourceUrl?new URL(sourceUrl).hostname:word),...(sourceUrl?{sourceUrl}:{})};
  const content={...citation,originalText:word,translatedText:meaning};
  if(origin.kind==='web'){
    if(!sourceUrl)return;
    const pageUrl=webExcerptPageUrl(sourceUrl);
    const item={markerId,pageUrl,anchor:{sourceText:word,prefix:origin.prefix,suffix:origin.suffix},content,createdAt,updatedAt};
    return {kind:'web',id:JSON.stringify(['web',pageUrl,markerId]),markerId,content,updatedAt,item};
  }
  const {readingId:documentId,anchor}=origin;
  const base={kind:'pdf' as const,markerId,documentId,content:{...content,pageNumber:anchor.pageNumber},updatedAt};
  const info={...citation,id:markerId,createdAt,updatedAt};
  if(anchor.kind==='text-quote'){
    return {...base,id:JSON.stringify(['pdf-note',documentId,markerId]),annotation:{...info,kind:'highlight',anchor}};
  }
  return {...base,id:JSON.stringify(['pdf-area',documentId,markerId]),area:{...info,anchor}};
}

export async function vocabularyNote(entry: VocabularyEntry): Promise<{item:ResearchExcerpt;fresh:boolean}> {
  const draft=vocabularyExcerpt(entry);
  if(!draft)throw new Error('这条生词没有可核对的原文位置。');
  const found=(await listResearchExcerpts()).find(item=>{
    if(item.kind==='web')return draft.kind==='web' && item.item.pageUrl===draft.item.pageUrl &&
      sameWebExcerptQuote(item.item,draft.item);
    if(draft.kind!=='pdf' || item.documentId!==draft.documentId) return false;
    const anchor='annotation' in item?item.annotation.anchor:'area' in item?item.area.anchor:item.marker.anchor;
    const target='annotation' in draft?draft.annotation.anchor:'area' in draft?draft.area.anchor:draft.marker.anchor;
    return JSON.stringify(anchor)===JSON.stringify(target);
  });
  return {item:found??draft,fresh:!found};
}

/** Use insert-only paths. A note saved elsewhere during editing must survive. */
export async function insertVocabularyNote(item:ResearchExcerpt,value:ExcerptCitation): Promise<void>{
  const citation=normalizeExcerptCitation(value);
  const now=Date.now();
  if(item.kind==='web'){
    const {originalText,translatedText}=item.item.content;
    return insertWebExcerpt({...item.item,content:{originalText,translatedText,...citation},createdAt:now,updatedAt:now});
  }
  if('annotation' in item){
    const {id,kind,anchor}=item.annotation;
    return mutatePdfReadingAnnotation(item.documentId,{id,kind,anchor,...citation,createdAt:now,updatedAt:now},undefined,{requireNewAnchor:true});
  }
  if('area' in item){
    const {id,anchor}=item.area;
    return mutatePdfAreaNote(item.documentId,{id,anchor,...citation,createdAt:now,updatedAt:now},undefined,{requireNewAnchor:true});
  }
  throw new Error('这条生词没有可核对的原文位置。');
}
