import { preparePdfDocumentTranslationPages, type PdfDocumentTranslationPageInput } from './document-translation';
import { pdfPassageRegion, type PassageRegion } from './passage-context';

export interface ReadingExcerpt {
  page: number;
  block: string;
  paragraph: number;
  text: string;
  region?: PassageRegion;
  equation?: { number: string; id: string; hint: string };
}

// Build each page independently: a page-scoped question must never include the
// continuation of a paragraph from a different page. Do not cache images or PDF.js objects.
export function readingPage(input: PdfDocumentTranslationPageInput): ReadingExcerpt[] {
  const {blocks} = preparePdfDocumentTranslationPages([input]);
  return blocks.flatMap(block => {
    const basic = {page:input.pageNumber,block:block.id,paragraph:block.blockIndex+1,text:block.text};
    const source = pdfPassageRegion(block);
    const region = source ? {region:source} : {};
    if (!block.sourceEquations?.length) return [{...basic,...region}];
    return block.sourceEquations.map(row => {
      const located = pdfPassageRegion(block,{blockId:block.id,pageNumber:input.pageNumber,
        equationId:row.id,label:row.number},[input]);
      return {...basic,...region,...(located ? {region:located} : {}),
        equation:{number:row.number,id:row.id,hint:row.rowHint}};
    });
  });
}

const STOP = new Set('the a an this that how is are it what which and of for do does in on to can you paper with from by we as these please explain'.split(' '));
const TOPICS: [RegExp,string][] = [
  [/摘要|概括|概述|总结|主要|核心|贡献|解决|创新|目的|[讲说写]了?(?:什么|啥)|summary|summarize|contribution|main idea|problem|paper about/iu,'abstract propose present introduce contribution introduction conclusion'],
  [/训练|学习率|优化/u,'training learning rate optimization'],
  [/方法|模型|原理/u,'method model approach'],
  [/实验|数据集|验证|性能|有效|结果|对比|evaluate/iu,'experiment experiments evaluation dataset result results accuracy comparison'],
  [/损失|目标函数/u,'loss objective'],
  [/缺点|不足|局限|限制|未来/u,'limitations limitation future discussion'],
  [/变量|推导|证明|公式/u,'equation proof where'],
];
function tokens(text: string): string[] {
  const words = text.normalize('NFKC').toLowerCase().match(/[a-z][a-z0-9_-]+|\p{Script=Han}+|[\p{L}\p{N}]+/gu) ?? [];
  return words.flatMap(word => {
    if (STOP.has(word)) return [];
    if (!/^\p{Script=Han}/u.test(word) || word.length <= 2) return [word];
    return Array.from({length:word.length-1},(_,i)=>word.slice(i,i+2));
  });
}

/** Accept paired references such as “式（3）如何推到（4）” without
 * mistaking ordinary year and page numbers for equations. */
export function requestedEquations(question:string): string[] {
  const result = new Set<string>();
  // A derivation operator between two bracketed numbers is unambiguous
  // even if the reader omits "Eq.". A bare pair of years isn't.
  const pair = /[（(]\s*(\d{1,3}[a-z]?)\s*[)）]\s*(?:(?:是|又|要)?(?:怎么|如何|怎样)?(?:推导?|变形?|得)(?:到|至|出|为|成)|leads? to|implies|→|->|⇒)\s*[（(]\s*(\d{1,3}[a-z]?)\s*[)）]/giu;
  for (const match of question.matchAll(pair)) {
    result.add(match[1]!.toLowerCase());
    result.add(match[2]!.toLowerCase());
  }
  const refs = /(?:\b(?:eq(?:uation)?s?\.?|formulas?)|公式|(?<!模|格|方)式子?|方程)\s*[（(]?\s*(\d{1,4}[a-z]?)(?![\da-z]|\.\d)\s*[)）]?/giu;
  for (const match of question.matchAll(refs)) {
    result.add(match[1]!.toLowerCase());
    const tail = question.slice(match.index + match[0].length);
    const second = /^\s*(?:(?:是|又|要)?(?:怎么|如何|怎样)?(?:推导?|变形?|得)(?:到|至|出|为|成)|到|至|与|和|及|、|[,，](?=\s*[（(])|and\b|to\b|leads? to\b|implies\b|[-–→])\s*[（(]?\s*(\d{1,4}[a-z]?)(?![\da-z]|\.\d)/iu.exec(tail);
    if (second) result.add(second[1]!.toLowerCase());
  }
  return [...result];
}

export interface ReadingHit extends ReadingExcerpt { original: string }
export interface SearchResult { hits:ReadingHit[]; unresolved:string[]; noMatch?:boolean; sampled?:boolean }
export interface ReadingSupplement { translation?: string; latex?: string }

const FOLLOW_UP = /上面|刚才|继续|这两|这[个条]式|上一|为什么|这一步|再解释|举(?:个|一个)?例|再详细|什么意思|\b(that|those|again|further|why|example|elaborate)\b/iu;
function requestedPages(question:string) {
  const pages = new Set<number>();
  for (const match of question.matchAll(/(?:第\s*(\d{1,5})\s*页|\bp(?:age)?\.?\s*(\d{1,5})\b)/giu)) pages.add(Number(match[1]??match[2]));
  return pages;
}

/** Resolve implicit page questions without overriding named pages or equations. */
export function implicitReadingPage(question:string, current:number, previous?:number) {
  if (requestedPages(question).size || /全文|整篇|\b(?:whole|entire) (?:paper|document)\b/iu.test(question)) return;
  if (/本页|这(?:一)?页|当前页|\b(?:this|current) page\b/iu.test(question)) return current;
  if (previous && FOLLOW_UP.test(question) && !requestedEquations(question).length) return previous;
}
function searchTerms(question:string) {
  const terms = new Set(tokens(question));
  for (const [pattern,words] of TOPICS) if (pattern.test(question)) for (const word of words.split(' ')) terms.add(word);
  return terms;
}

export function searchReading(
  excerpts: readonly ReadingExcerpt[], question:string, history: readonly {question:string}[] = [],
  supplement: (item: ReadingExcerpt) => ReadingSupplement = () => ({}),
  bounded=false,
): SearchResult {
  const explicit = requestedEquations(question);
  let targets = requestedPages(question);
  // Only a follow-up can inherit search terms. Never index generated answers.
  let previous = '';
  if (!explicit.length && !targets.size && FOLLOW_UP.test(question)) {
    for (const turn of history.slice(-3).reverse()) {
      previous = turn.question;
      if (!FOLLOW_UP.test(previous) || requestedEquations(previous).length || requestedPages(previous).size) break;
    }
    targets = requestedPages(previous);
  }
  const equations = explicit.length ? explicit : requestedEquations(previous);
  const available = targets.size ? excerpts.filter(x=>targets.has(x.page)) : excerpts;
  if (targets.size && new Set(available.map(item=>item.page)).size!==targets.size) return {hits:[],unresolved:[]};
  const missing:string[] = [];
  const chosen:ReadingExcerpt[] = [];
  for (const n of equations) {
    const matches = available.filter(a=>a.equation?.number.toLowerCase()===n);
    if (matches.length===1 && chosen.length<3) chosen.push(matches[0]!);
    else missing.push(n);
  }
  if (missing.length || !available.length) return {hits:[],unresolved:missing};
  const terms = searchTerms(question), back = searchTerms(previous);
  const query = new Set([...terms,...back]);
  const frequency = new Map<string,number>();
  const rows = available.map(item=>{
    const data = supplement(item);
    const matched = new Set(tokens(item.text+' '+(data.translation??'')).filter(token=>query.has(token) &&
      (!equations.length || !/^\d+$/u.test(token))));
    for (const word of matched) frequency.set(word,(frequency.get(word)??0)+1);
    return {item,data,matched};
  });
  const ranked = rows.map(({item,data,matched})=>{
    let score = 0;
    for (const word of matched) score += (terms.has(word)?1:.32)*Math.log(1+rows.length/frequency.get(word)!);
    if (!equations.length && item.equation && /公式|变量|方程|equation|formula/iu.test(question)) score+=2;
    if (score && chosen.some(x=>x.page===item.page)) score+=1;
    if (item.text.length<40 && !item.equation) score*=.45;
    if (/^(?:abstract|摘要|conclusions?|limitations?)\b/iu.test(item.text) && matched.size) score+=3;
    return {item,data,score};
  }).sort((a,b)=>b.score-a.score);
  // Never pad a specific match with arbitrary passages. A bounded page request
  // may still be useful without matching keywords ("what does this page say?").
  const byPage = targets.size > 0 || available.every(item=>item.page===available[0]!.page);
  const sampled=!chosen.length && !ranked[0]?.score && !byPage;
  if (sampled) {
    if (!bounded || !/总结|主要观点|概括|概述|大意|摘要|summary|summarize|main ideas?|overview/iu.test(question)) {
      return {hits:[],unresolved:[],noMatch:true};
    }
    // A general summary of a deliberately selected range can use representative
    // passages even if its wording and the PDF text are in different languages.
    const pages=new Map<number,ReadingExcerpt>();
    for (const item of available) {
      if ((pages.get(item.page)?.text.length??0)<item.text.length) pages.set(item.page,item);
    }
    const ordered=[...pages.values()];
    for (const i of new Set([0,Math.floor(ordered.length/2),ordered.length-1])) chosen.push(ordered[i]!);
  }
  for (const {item,score} of ranked) {
    if (sampled) break;
    if (chosen.length===3 || (!score && (equations.length || ranked[0]?.score))) break;
    if (chosen.some(x=>x.block===item.block && x.page===item.page)) continue;
    chosen.push(item);
  }
  const hits = chosen.map(item=>{
    const {latex} = rows.find(row=>row.item===item)!.data;
    const lower = item.text.toLowerCase();
    const needle = [...query].find(w=>w.length>=2 && lower.includes(w));
    const center = item.equation ? item.text.indexOf(item.equation.hint) : needle ? lower.indexOf(needle) : 0;
    const start = Math.max(0, Math.min(center-900,item.text.length-2800));
    const fragment = (start?'…':'') + item.text.slice(start,start+2800) + (start+2800<item.text.length?'…':'');
    return {...item,original:fragment+(latex && item.equation ? '\n('+item.equation.number+') '+latex : '')};
  });
  return {hits,unresolved:missing,...(sampled?{sampled:true}:{})};
}
