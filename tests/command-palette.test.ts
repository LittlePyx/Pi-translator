import { describe, expect, it } from 'vitest';
import {
  filterCommandPaletteItems,
  type CommandPaletteItem,
} from '../ui/command-palette';

const sampleItems: CommandPaletteItem[] = [
  {
    id: 'bilingual',
    label: '翻译网页正文',
    group: '快捷操作',
    hint: '开启或暂停双语对照阅读',
    keywords: ['bilingual', 'page', 'translate', '全文'],
    run: () => undefined,
  },
  {
    id: 'sidebar',
    label: '打开连续翻译侧栏',
    group: '快捷操作',
    keywords: ['sidebar', 'side', 'panel'],
    run: () => undefined,
  },
  {
    id: 'palette-paper',
    label: '暖纸护眼',
    group: '阅读色板',
    keywords: ['paper', 'palette', 'theme', '护眼'],
    run: () => undefined,
  },
  {
    id: 'lang-ja',
    label: '切换译文语言：日本語',
    group: '目标语言',
    keywords: ['ja', 'japanese', '日语'],
    run: () => undefined,
  },
];

describe('command palette filtering', () => {
  it('returns all items in original order when query is empty', () => {
    expect(filterCommandPaletteItems(sampleItems, '').map((i) => i.id)).toEqual([
      'bilingual',
      'sidebar',
      'palette-paper',
      'lang-ja',
    ]);
  });

  it('matches across Chinese labels and English keywords', () => {
    expect(filterCommandPaletteItems(sampleItems, 'paper').map((i) => i.id)).toEqual([
      'palette-paper',
    ]);
    expect(filterCommandPaletteItems(sampleItems, '日语').map((i) => i.id)).toEqual([
      'lang-ja',
    ]);
  });

  it('ranks prefix label matches higher than keyword-only matches', () => {
    const items: CommandPaletteItem[] = [
      { id: 'kw', label: '其他命令', group: '其他', keywords: ['翻译'], run: () => undefined },
      { id: 'prefix', label: '翻译网页正文', group: '快捷操作', run: () => undefined },
    ];
    expect(filterCommandPaletteItems(items, '翻译').map((i) => i.id)).toEqual([
      'prefix',
      'kw',
    ]);
  });

  it('supports multi-token queries', () => {
    expect(filterCommandPaletteItems(sampleItems, '色板 护眼').map((i) => i.id)).toEqual([
      'palette-paper',
    ]);
    expect(filterCommandPaletteItems(sampleItems, 'paper japanese')).toEqual([]);
  });
});
