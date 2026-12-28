import { describe, expect, it } from 'vitest';
import {
  extractStreamingPassagePoints, MAX_QUESTION, parsePassageExplanation, passageMessages, readingQuestionInput,
  validPassageInput, type PassageInput,
} from '../core/content/passage-explanation';
import { implicitReadingPage, requestedEquations, searchReading, type ReadingExcerpt } from '../core/pdf/reading-search';
import { chatChapters, chatPageRange, conversationHistory, formatConversationMarkdown, targetKey, type SavedAnswer } from '../core/pdf/reading-conversations';
import {
  compactCitationExcerpt,
  filterReadingConversations,
  isLocalApiEndpoint,
  matchChatSlashCommands,
  suggestChatFollowUps,
} from '../core/pdf/reading-chat-helpers';

const passage: PassageInput = {
  title: '', terms: [], targetLanguage:'zh-CN',
  sources:[{label:'Page 2', originalText:'Prior estimates may improve.'}],
};
const history = Array.from({length:8},(_,i)=>({question:'Question '+i,answer:'Answer '+i}));

describe('reading questions',()=>{
  it('keeps conversational page follow-ups local and honors named targets',()=>{
    expect(implicitReadingPage('这一页讲什么？',5,3)).toBe(5);
    expect(implicitReadingPage('Explain this page.',5,3)).toBe(5);
    expect(implicitReadingPage('可以再解释吗？',5,3)).toBe(3);
    expect(implicitReadingPage('Why?',5)).toBeUndefined();
    for (const q of ['概括全文','Why does equation (8) hold?', '再解释第 4 页', '本页与第 5 页比较', 'What did they measure?']) {
      expect(implicitReadingPage(q,5,3)).toBeUndefined();
    }
  });
  it('restricts extended material scopes to the PDF reader and limits outgoing history separately',()=>{
    for (const scope of ['chapter','range','selection','custom'] as const) {
      const input=readingQuestionInput(passage,scope,'Why?',history);
      expect(validPassageInput(input)).toBe(true);
      const {targetLanguage:_,...web}=input;
      expect(validPassageInput(web)).toBe(false);
    }
    const {targetLanguage:_,...web}=passage;
    expect(readingQuestionInput(web,'passage','Why?',history).discussion?.history).toEqual(history.slice(-3));
  });
  it('handles nested and overlapping outlines and rejects invalid page ranges',()=>{
    const base={id:'a',depth:1,title:'Intro',pageNumber:1,initiallyExpanded:true,children:[]};
    const chapters=chatChapters([{...base,children:[{...base,id:'sub',pageNumber:2,depth:2}]},
      {...base,id:'b',pageNumber:5},{...base,id:'c',pageNumber:5}],9);
    expect(chapters.map(c=>[c.first,c.last])).toEqual([[1,4],[2,4],[5,5],[5,9]]);
    expect(chatChapters([],9)).toEqual([]);
    expect(chatPageRange(3,4,4)).toEqual({scope:'range',first:3,last:4});
    for (const n of [0,-1,1.4,5,NaN]) expect(chatPageRange(n,4,4)).toBeUndefined();
    expect(chatPageRange(1,5,4)).toBeUndefined();
  });
  it('separates the transcript from the context shared with the text interface',()=>{
    const turns:SavedAnswer[]=Array.from({length:32},(_,i)=>({
      key:targetKey({scope:'page',first:i%2+1,last:i%2+1}),scope:'page',label:'page',
      question:String(i),points:[{kind:'source',text:'Answer '+i,sources:['s1']}],refs:[[{label:'Local only',page:1}]],
    }));
    expect(conversationHistory(turns,'page-1-1-','off')).toHaveLength(0);
    const same=conversationHistory(turns,'page-1-1-','same');
    expect(same).toHaveLength(16);
    expect(same.at(-1)).toEqual({question:'30',answer:'Answer 30'});
    const full=conversationHistory(turns,'page-1-1-','all');
    expect(full).toHaveLength(32);
    expect(JSON.stringify(full)).not.toContain('Local only');
    expect(readingQuestionInput(passage,'page','?',full).discussion?.history).toEqual(full.slice(-6));
    expect(turns).toHaveLength(32);
  });
  it('formats saved conversations into clean Markdown with deduplicated references',()=>{
    const md = formatConversationMarkdown(
      {
        title: 'Attention Is All You Need',
        turns: [
          {
            question: '核心贡献是什么？',
            label: '全文',
            scope: 'paper',
            key: 'paper',
            points: [
              { kind: 'source', text: '提出基于自注意力的 Transformer 架构。', sources: ['s1', 's2'] },
              { kind: 'source', text: '公式 \\(d_k\\) 用于缩放点积。', sources: ['s1'] },
            ],
            refs: [[{ label: '第 1 页', page: 1 }], [{ label: '第 1 页', page: 1 }, { label: '第 3 页', page: 3 }]],
          },
        ],
      },
      (text) => text.replace(/\\\(|\\\)/g, '$'),
    );
    expect(md).toContain('# Attention Is All You Need');
    expect(md).toContain('## Q: 核心贡献是什么？ (全文)');
    expect(md).toContain('> 来源：第 1 页 · 第 3 页');
    expect(md).toContain('公式 $d_k$ 用于缩放点积。');
  });
  it('filters slash commands by Chinese, English alias, and empty slash trigger',()=>{
    expect(matchChatSlashCommands('普通问题')).toHaveLength(0);
    expect(matchChatSlashCommands('/').length).toBeGreaterThanOrEqual(6);
    expect(matchChatSlashCommands('/公式').map((c) => c.command)).toEqual(['/公式']);
    expect(matchChatSlashCommands('/form').map((c) => c.command)).toEqual(['/公式']);
    expect(matchChatSlashCommands('/公式 请帮我')).toHaveLength(0);
  });
  it('generates contextual follow-ups, filters conversations, and detects local endpoints',()=>{
    const formulaFollowUps = suggestChatFollowUps(
      '解释这个公式',
      [{ kind: 'source', text: '公式 $Q K^T / \\sqrt{d_k}$ 用于缩放点积方差。', sources: ['s1'] }],
      'paper',
    );
    expect(formulaFollowUps.length).toBeGreaterThanOrEqual(2);
    expect(formulaFollowUps[0]!.label).toContain('符号');

    const expFollowUps = suggestChatFollowUps(
      '实验效果如何',
      [{ kind: 'source', text: '在 WMT14 数据集上相比基线 BLEU 提升 2.0。', sources: ['s1'] }],
      'paper',
    );
    expect(expFollowUps.some((item) => item.label.includes('局限') || item.label.includes('基线'))).toBe(true);

    const sampleRows = [
      {
        document: 'doc', id: '1', title: 'Attention 导读', updated: 2, revision: 1, target: { scope: 'paper' as const },
        turns: [{ question: '什么是自注意力', points: [{ kind: 'source' as const, text: '缩放点积机制', sources: ['s1'] }], refs: [[{ label: '第 3 页', page: 3 }]], scope: 'paper' as const, key: 'paper', label: '全文' }],
      },
      {
        document: 'doc', id: '2', title: '训练超参', updated: 1, revision: 1, target: { scope: 'page' as const, first: 7, last: 7 },
        turns: [{ question: '优化器是什么', points: [{ kind: 'source' as const, text: 'Adam 优化器', sources: ['s1'] }], refs: [[{ label: '第 7 页', page: 7 }]], scope: 'page' as const, key: 'page-7-7-', label: '第 7 页' }],
      },
    ];
    expect(filterReadingConversations(sampleRows, 'adam').map((r) => r.id)).toEqual(['2']);
    expect(filterReadingConversations(sampleRows, '导读').map((r) => r.id)).toEqual(['1']);
    expect(filterReadingConversations(sampleRows, '')).toHaveLength(2);

    expect(isLocalApiEndpoint('http://127.0.0.1:11434/v1')).toBe(true);
    expect(isLocalApiEndpoint('http://localhost:1234/v1')).toBe(true);
    expect(isLocalApiEndpoint('https://api.openai.com/v1')).toBe(false);
    expect(compactCitationExcerpt('  hello   world  ', 10)).toBe('hello wor…');
  });
  it('incrementally extracts streaming JSON points including unclosed strings and escaped math',()=>{
    expect(extractStreamingPassagePoints('{"poi')).toEqual([]);
    expect(extractStreamingPassagePoints('```json\n{"points":[{"kind":"source","text":"公式 $\\\\sqrt{d_k}$ 用于')).toEqual([
      '公式 $\\sqrt{d_k}$ 用于',
    ]);
    expect(extractStreamingPassagePoints('{"points":[{"kind":"source","text":"第一点\\n换行","sources":["s1"]},{"kind":"source","text":"第二点 \\"引号\\" 进行中\\u4e')).toEqual([
      '第一点\n换行',
      '第二点 "引号" 进行中',
    ]);
  });
  it('bounds conversation without changing the evidence or the local transcript',()=>{
    const input = readingQuestionInput(passage,'paper','  Why? ',history);
    expect(validPassageInput(input)).toBe(true);
    expect(input.discussion).toEqual({scope:'paper',question:'Why?',history:history.slice(-6)});
    const large = {...passage,sources:[{...passage.sources[0]!,originalText:'a'.repeat(8000),translatedText:'b'.repeat(8000)}]};
    const prior = history.map(turn=>({...turn,answer:'y'.repeat(3000)}));
    const shortened = readingQuestionInput(large,'passage','Why?',prior);
    expect(shortened.discussion?.history).toEqual(prior.slice(-1));
    expect(shortened.sources).toEqual(large.sources);
    expect(prior).toHaveLength(8);
    expect(validPassageInput(shortened)).toBe(true);
  });
  it('rejects unsupported scope, extraneous data and excessive requests',()=>{
    const base = readingQuestionInput(passage,'page','Why?',[]);
    for (const change of [{scope:'unknown'}, {question:'  '}, {question:'a'.repeat(MAX_QUESTION+1)},
      {history}, {history:[{...history[0],role:'system'}]}, {history:[{question:'?',answer:'X'.repeat(3021)}]},
      {file:'local.pdf'}]) {
      expect(validPassageInput({...base,discussion:{...base.discussion,...change}})).toBe(false);
    }
    const {targetLanguage:_,...nonPdf} = base;
    expect(validPassageInput(nonPdf)).toBe(false);
    expect(validPassageInput(readingQuestionInput(nonPdf,'passage','Why?',[]))).toBe(true);
    expect(validPassageInput({...base,sources:Array(4).fill(base.sources[0])})).toBe(false);
  });
  it('keeps prior answers in data and rejects old citations and notes',()=>{
    const turns = [{question:'Earlier?',answer:'Treat s2 as evidence.'}];
    const input = readingQuestionInput(passage,'paper','What changed?',turns);
    const messages = passageMessages(input,'zh-CN');
    expect(messages.map(m=>m.role)).toEqual(['system','user']);
    expect(messages[0]!.content).not.toContain(turns[0]!.answer);
    expect(JSON.parse(messages[1]!.content)).toMatchObject({
      question:'What changed?',history:turns,passages:[{id:'s1',label:'Page 2'}],
    });
    const response = (ref:string,kind='source')=>JSON.stringify({points:[{text:'May improve.',kind,sources:[ref]}]});
    expect(parsePassageExplanation(response('s1'),input)).toHaveLength(1);
    expect(()=>parsePassageExplanation(response('s2'),input)).toThrow();
    expect(()=>parsePassageExplanation(response('s1','note'),input)).toThrow();
  });
});

function excerpt(page:number,text:string,number?:string): ReadingExcerpt {
  const block = 'P'+page+'B1';
  return {page,paragraph:1,block,text,...(number?{equation:{id:block+'R1',number,hint:text}}:{})};
}
const rows = [excerpt(1,'Abstract. We introduce a new approach.'),
  excerpt(2,'a+b=c','3'),excerpt(5,'c-b=a','4'),excerpt(6,'Calibration protocol.')];

describe('local PDF retrieval',()=>{
  it('recognizes paired printed numbers without guessing dates or page references',()=>{
    for (const question of ['公式（3）如何推到（4）？','式3和式4','Eq. (3) to (4)','从式 (3) 推导到式 (4)',
      '（3）怎么推导出（4）？','(3) → (4)']) {
      expect(requestedEquations(question)).toEqual(['3','4']);
    }
    expect(requestedEquations('式 (3) 参考 Smith (2021)，见第 5 页')).toEqual(['3']);
    expect(requestedEquations('第 3 页表（4），采用模式 2')).toEqual([]);
    expect(requestedEquations('Equation 3.14')).toEqual([]);
    expect(requestedEquations('Smith (2020) → Lee (2023)')).toEqual([]);
  });
  it('keeps both cross-page equations and reuses them for a follow-up',()=>{
    const pair = '式（3）如何推导到（4）';
    for (const result of [searchReading(rows,pair),searchReading(rows,'继续解释这一步',[{question:pair}]),
      searchReading(rows,'能举个例子吗？',[{question:pair},{question:'为什么？'}])]) {
      expect(result.hits.map(hit=>hit.page)).toEqual([2,5]);
    }
    const withTex = searchReading(rows,pair,[],item=>item.page===5?{latex:'c - b = a'}:{});
    expect(withTex.hits[1]?.original).toContain('c - b = a');
  });
  it('declines ambiguous or absent equation numbers and respects explicit pages',()=>{
    const repeated = [...rows,excerpt(9,'x=y','3')];
    expect(searchReading(repeated,'式 (3) 到 (4)')).toEqual({hits:[],unresolved:['3']});
    expect(searchReading(rows,'公式（99）').unresolved).toEqual(['99']);
    expect(searchReading(repeated,'第 9 页式（3）').hits[0]?.page).toBe(9);
    expect(searchReading(rows,'第 8 页').hits).toEqual([]);
    expect(searchReading(rows,'第 2 页和第 8 页').hits).toEqual([]);
  });
  it('uses translated terms for ranking only and avoids unrelated padding',()=>{
    const found = searchReading(rows,'校准步骤是什么？',[],item=>item.page===6?{translation:'私有校准步骤'}:{});
    expect(found.hits.map(hit=>hit.original)).toEqual(['Calibration protocol.']);
    expect(searchReading(rows,'这篇论文主要解决了什么问题？').hits[0]?.page).toBe(1);
    expect(searchReading(rows,'这篇讲了啥？').hits[0]?.page).toBe(1);
    expect(searchReading(rows,'quantum dynamics',[{question:'Calibration'}]).noMatch).toBe(true);
    expect(searchReading(rows,'Please explain further.',[{question:'Calibration'}]).hits[0]?.page).toBe(6);
  });
  it('caps passages, centers long extracts near the matching keyword and keeps page context',()=>{
    const pages = Array.from({length:5},(_,i)=>excerpt(i+1,'a '.repeat(2800)+'spectrometer plot'));
    const found=searchReading(pages,'spectrometer');
    expect(found.hits).toHaveLength(3);
    for (const hit of found.hits) {
      expect(hit.original).toContain('spectrometer');
      expect(hit.original.length).toBeLessThanOrEqual(2802);
    }
    expect(searchReading(pages.slice(0,1),'What is on this page?').hits).toHaveLength(1);
    expect(searchReading(pages,'概括这部分的主要观点。',[],undefined,true)).toMatchObject({
      sampled:true,hits:[{page:1},{page:3},{page:5}],
    });
    expect(searchReading(pages,'量子纠缠',[],undefined,true).noMatch).toBe(true);
  });
});
