import { describe, expect, it } from 'vitest';
import { pdfLinkPreviewFocus } from '../core/pdf/link-preview';
import type { PdfSelectionTextItem } from '../core/pdf/text-selection-snap';

const line = (left: number, top: number, text: string, width = 225): PdfSelectionTextItem =>
  ({ text, left, right: left + width, top, bottom: top + 10 });
const rows = [
  line(54, 132, 'Adams, J. Previous reference.'), line(64, 144, 'More text.'),
  line(54, 180, 'Smith, T. A different reference.'), line(64, 192, 'Another line.'),
  line(54, 224, 'Wilson, A. Next paper.'),
  line(310, 132, 'Baker, R. Earlier work.'), line(320, 144, 'More text.'),
  line(310, 182, 'Lake, B. M. et al.'), line(320, 194, 'Title and journal.'),
  line(320, 206, 'Volume, pages and year.'), line(310, 225, 'Lopez, B. Next paper.'),
];
const target = { pageNumber: 2, ratio: 180 / 800, destinationLabel: 'page 2' };
const focus = (items: PdfSelectionTextItem[], extra = {}) =>
  pdfLinkPreviewFocus(items, 600, 800, { ...target, ...extra });

describe('internal PDF reference framing', () => {
  it('uses the horizontal coordinate, without stretching or exposing the opposite column', () => {
    const right = focus(rows, { leftRatio: 310 / 600 });
    expect(right.column).toBe('right');
    expect(right.leftRatio).toBeGreaterThan(0.47);
    expect(right.leftRatio).toBeLessThan(310 / 600);
    expect(right.leftRatio + right.widthRatio).toBeGreaterThan(545 / 600);
    const left = focus(rows, { leftRatio: 54 / 600 });
    expect(left.column).toBe('left');
    expect(left.leftRatio + left.widthRatio).toBeLessThan(310 / 600);
  });

  it('resolves a FitH citation by the nearby author, even when a line in the other column is closer', () => {
    const citation = focus(rows, { citationHint: 'lake' });
    expect(citation.column).toBe('right');
    expect(citation.topRatio).toBeCloseTo(182 / 800);
    expect(citation.bottomRatio).toBeGreaterThanOrEqual(216 / 800);
    expect(citation.bottomRatio).toBeLessThan(225 / 800);
    expect(focus(rows, { citationHint: 'smith' }).column).toBe('left');
  });

  it('drops an empty half on a final reference page only with a matching author and consistent text geometry', () => {
    const last = [
      line(215, 40, 'Running header', 165), ...rows.slice(0, 5),
      line(64, 236, 'End of the reference.'), line(64, 248, 'Journal.'),
    ];
    expect(focus(last, { citationHint: 'smith' }).column).toBe('left');
    expect(focus(last, { citationHint: 'other' }).widthRatio).toBe(1);
    expect(focus(last, { leftRatio: 0.09 }).widthRatio).toBe(1);
    expect(focus([...last, line(354, 350, 'Another column')], { citationHint: 'smith' }).widthRatio).toBe(1);
    const end = focus(last, { citationHint: 'wilson', ratio: 222 / 800 });
    expect(end.bottomRatio).toBeGreaterThanOrEqual(258 / 800);
    expect(end.bottomRatio).toBeLessThan(264 / 800);
  });

  it('reads a leading initial or a split accent without guessing a partial surname', () => {
    const initial = rows.map(item => item.text.startsWith('Lake') ? { ...item, text: 'J. Rezende, D.' } : item);
    expect(focus(initial, { citationHint: 'rezende' }).column).toBe('right');
    const split = rows.flatMap(item => item.text.startsWith('Lake')
      ? [line(310, 182, 'Stuhlm¨', 34), line(340, 182, 'uller, A.', 143)] : [item]);
    expect(focus(split, { citationHint: 'stuhlmuller' }).column).toBe('right');
    expect(focus(split, { citationHint: 'stuhlm' }).widthRatio).toBe(1);
    const nextLine = split.map(item => item.text === 'uller, A.' ? line(340, 194, 'uller, A.', 143) : item);
    expect(focus(nextLine, { citationHint: 'stuhlmuller' }).widthRatio).toBe(1);
  });

  it('falls back to full width for ambiguous columns, missing coordinates, spanning text and scans', () => {
    const ambiguous = [...rows, line(54, 181, 'Lake, A. A different author.')];
    for (const result of [
      focus(rows),
      focus(ambiguous, { citationHint: 'lake' }),
      focus(rows, { citationHint: 'unknown' }),
      focus(rows, { ratio: 0, leftRatio: 0.09 }),
      focus([...rows, line(55, 182, 'A heading spanning both columns', 490)], { leftRatio: 0.1 }),
      focus(rows.slice(0, 5), { leftRatio: 0.09 }),
      focus([], { citationHint: 'lake' }),
    ]) {
      expect(result.widthRatio).toBe(1);
      expect(result.column).toBeUndefined();
    }
  });
});
