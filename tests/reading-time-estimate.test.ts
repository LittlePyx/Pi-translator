import { describe, expect, it } from 'vitest';
import {
  estimatePdfReadingTime,
  estimateTextReadingMinutes,
  formatReadingTimeHint,
} from '../core/pdf/reading-time-estimate';

describe('reading-time-estimate', () => {
  it('estimates CJK and English reading time sensibly', () => {
    const cjk = '注意力机制在序列建模任务中具有极高的并行计算效率。'.repeat(20); // ~480 chars -> ~1.26 min
    expect(estimateTextReadingMinutes(cjk)).toBeGreaterThan(1);
    expect(estimateTextReadingMinutes(cjk)).toBeLessThan(2);

    const english = 'attention mechanism enables parallel sequence transduction '.repeat(40); // 240 words -> ~1.14 min
    expect(estimateTextReadingMinutes(english)).toBeGreaterThan(1);
    expect(estimateTextReadingMinutes(english)).toBeLessThan(1.5);
  });

  it('tracks total vs remaining reading time across pages', () => {
    const longCjk = '深度学习与自然语言处理中的多头自注意力机制显著提升了长距离依赖建模能力。'.repeat(25);
    const estimate = estimatePdfReadingTime({
      currentPage: 3,
      blocks: [
        { pageNumber: 1, text: 'p1', translatedText: longCjk },
        { pageNumber: 2, text: 'p2', translatedText: longCjk },
        { pageNumber: 3, text: 'p3', translatedText: longCjk },
        { pageNumber: 4, included: false, text: 'skip', translatedText: longCjk },
      ],
    });
    expect(estimate.totalUnits).toBe(3);
    expect(estimate.totalMinutes).toBeGreaterThan(estimate.remainingMinutes);
    expect(formatReadingTimeHint(estimate, 1)).toBe(`约 ${estimate.totalMinutes} 分钟`);
    expect(formatReadingTimeHint(estimate, 3)).toBe(`剩余约 ${estimate.remainingMinutes} 分钟`);
  });

  it('returns empty hint for empty documents', () => {
    const empty = estimatePdfReadingTime({ blocks: [], currentPage: 1 });
    expect(formatReadingTimeHint(empty, 1)).toBe('');
  });
});
