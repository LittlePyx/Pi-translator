import {describe,expect,it} from 'vitest';
import {createParagraphMemory,pairParagraphs} from '../core/content/bilingual-page-reconciliation';
import {isBilingualPageState, EMPTY_BILINGUAL_PAGE_STATE} from '../core/translation/bilingual-page';

const row = (text: string, rowKey: string, element = {tagName:'P'}) => ({text,rowKey,element});

describe('dynamic paragraphs', () => {
  it('reserves unchanged occurrences before looking at new copies', () => {
    const first = row('same','one');
    const other = row('same','two');
    const copy = row('same','one');
    const next = [copy,{...first},{...other}];
    const {matches,remaining} = pairParagraphs([first,other],next);
    expect(matches.get(copy)).toBeUndefined();
    expect(matches.get(next[1]!)).toBe(first);
    expect(matches.get(next[2]!)).toBe(other);
    expect(remaining.size).toBe(0);
  });

  it('matches keyed copies instead of physical slots and declines ambiguous moves', () => {
    const a = row('same','one');
    const b = row('same','two');
    const x = row('same','one',b.element);
    const y = row('same','two',a.element);
    const {matches} = pairParagraphs([a,b],[y,x]);
    expect(matches.get(x)).toBe(a);
    expect(matches.get(y)).toBe(b);
    const unknown = pairParagraphs([a,b],[row('same','three'),row('same','four')]);
    expect(unknown.matches.size).toBe(0);
    expect(unknown.remaining.size).toBe(2);
  });

  it('never attaches a live request to changed text, tag or formula', () => {
    const a = row('source','one');
    for (const other of [row('changed','one',a.element),row('source','one',{tagName:'LI'}),{...a,hasUnextractableFormula:true}]) {
      const {matches,remaining} = pairParagraphs([a],[other]);
      expect(matches.size).toBe(0);
      expect(remaining.has(a)).toBe(true);
    }
  });

  it('bounds off-screen entries by count and size and discards all when cleared', () => {
    const memory = createParagraphMemory(2,8);
    const entry = (signature:string,translatedText:string) => ({signature,translatedText,hidden:true});
    memory.remember(entry('a','111'));
    memory.remember(entry('b','222'));
    memory.remember(entry('a','1'));
    memory.remember(entry('c','333'));
    expect(memory.find('b')).toBeUndefined();
    expect(memory.find('a')).toEqual(entry('a','1'));
    memory.remember(entry('c','33333333'));
    expect(memory.find('a')).toBeUndefined();
    expect([...memory.entries()]).toEqual([entry('c','33333333')]);
    memory.clear();
    expect([...memory.entries()]).toEqual([]);
  });

  it('rejects inconsistent sidebar totals and accepts prior messages', () => {
    const state = {...EMPTY_BILINGUAL_PAGE_STATE,phase:'complete',total:6,translated:4};
    expect(isBilingualPageState(state)).toBe(true);
    expect(isBilingualPageState({...state,reviewCount:2})).toBe(true);
    for (const reviewCount of [-1,0.5,3,'1']) expect(isBilingualPageState({...state,reviewCount})).toBe(false);
  });
});
