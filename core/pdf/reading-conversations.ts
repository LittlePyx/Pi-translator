import type { NoteSummaryPoint } from '../content/note-summary';
import type { PassageInput, ReadingScope } from '../content/passage-explanation';
import type { PdfViewRect } from './reader-view';
import { flattenPdfOutlineEntries, type PdfOutlineEntry } from './outline';

export interface ChatReference {
  label: string;
  page: number;
  anchor?: PdfViewRect;
  excerpt?: string;
}
export interface PinnedEvidence {
  input: PassageInput;
  refs: ChatReference[][];
}
export type ChatTarget =
  | { scope:'paper' }
  | { scope:'page' | 'range' | 'chapter'; first:number; last:number; title?:string }
  | { scope:'selection' | 'passage' | 'custom'; id:string; evidence:PinnedEvidence };
export interface SavedAnswer {
  question:string;
  points:NoteSummaryPoint[];
  refs:ChatReference[][];
  scope:ReadingScope;
  key:string;
  label:string;
  seed?:boolean;
}
export interface ReadingConversation {
  document:string;
  id:string;
  title:string;
  updated:number;
  revision:number;
  target:ChatTarget;
  turns:SavedAnswer[];
  passage?: Extract<ChatTarget,{id:string}>;
}
export function targetKey(target:ChatTarget) {
  if ('id' in target) return target.scope+'-'+target.id;
  if ('first' in target) return [target.scope,target.first,target.last,target.title].join('-');
  return target.scope;
}
export function chatChapters(entries:readonly PdfOutlineEntry[], count:number) {
  const flat=flattenPdfOutlineEntries(entries).filter(e=>e.pageNumber && e.pageNumber<=count);
  return flat.map((e,i)=>{
    const first=e.pageNumber!;
    const next=flat.slice(i+1).find(other=>other.depth<=e.depth && other.pageNumber!>=first);
    return {scope:'chapter' as const, first, last:next ? Math.max(first,next.pageNumber!-1) : count,
      title:e.title, depth:e.depth};
  });
}
export function chatPageRange(first:number,last:number,count:number):ChatTarget|undefined {
  if (!Number.isInteger(first)||!Number.isInteger(last)||first<1||last<first||last>count) return;
  return {scope:'range',first,last};
}
export function conversationHistory(turns:readonly SavedAnswer[],key:string,mode:'same'|'all'|'off') {
  if (mode==='off') return [];
  return turns.filter(turn=>mode==='all'||turn.key===key)
    .map(turn=>({question:turn.question,answer:turn.points.map(p=>p.text).join('\n')}));
}

export function formatConversationMarkdown(
  conversation: Pick<ReadingConversation, 'title' | 'turns'>,
  normalizeText: (text: string) => string = (text) => text,
): string {
  const sections: string[] = [];
  const heading = conversation.title.trim();
  if (heading) sections.push(`# ${heading}`);
  for (const turn of conversation.turns) {
    const scopeMeta = turn.label ? ` (${turn.label})` : '';
    const lines: string[] = [`## Q: ${turn.question.trim()}${scopeMeta}`];
    for (const point of turn.points) {
      const body = normalizeText(point.text).trim();
      if (!body) continue;
      const labels = point.sources
        .flatMap((id) => {
          const index = Number(id.slice(1)) - 1;
          return (turn.refs[index] ?? []).map((ref) => ref.label);
        })
        .filter(Boolean);
      const uniqueLabels = [...new Set(labels)];
      lines.push(uniqueLabels.length ? `${body}\n\n> 来源：${uniqueLabels.join(' · ')}` : body);
    }
    sections.push(lines.join('\n\n'));
  }
  return sections.join('\n\n---\n\n');
}

// The extension's own IndexedDB, separate from translation caches and sync.
// A compare-and-write in one transaction guards against stale tabs and deletes.
const STORE='threads';
function open():Promise<IDBDatabase> {
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open('pi-pdf-conversations',1);
    request.onupgradeneeded=()=>{
      const store=request.result.createObjectStore(STORE,{keyPath:['document','id']});
      store.createIndex('document','document');
    };
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>resolve(request.result);
  });
}
export async function listConversations(document:string):Promise<ReadingConversation[]> {
  const db=await open();
  try {
    return await new Promise<ReadingConversation[]>((resolve,reject)=>{
      const req=db.transaction(STORE).objectStore(STORE).index('document').getAll(document);
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>resolve((req.result as ReadingConversation[]).sort((a,b)=>b.updated-a.updated));
    });
  } finally { db.close(); }
}
export class ConversationConflict extends Error {}
export async function writeConversation(row:ReadingConversation,remove=false) {
  const db=await open();
  try {
    await new Promise<void>((resolve,reject)=>{
      const tx=db.transaction(STORE,'readwrite');
      const store=tx.objectStore(STORE);
      const key=[row.document,row.id];
      let conflict=false;
      tx.onabort=()=>reject(conflict?new ConversationConflict():tx.error);
      tx.oncomplete=()=>resolve();
      const check=store.get(key);
      check.onsuccess=()=>{
        if ((check.result?.revision??0)!==row.revision) {
          conflict=true;
          tx.abort();
          return;
        }
        if (remove) store.delete(key);
        else store.put({...row,revision:row.revision+1});
      };
    });
  } finally { db.close(); }
}
