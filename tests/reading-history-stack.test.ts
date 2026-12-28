import { describe, expect, it } from 'vitest';
import { createReadingHistoryStack } from '../core/pdf/reading-history-stack';

describe('reading-history-stack', () => {
  it('supports multi-step back and forward navigation and clears forward branch on new jump', () => {
    const stack = createReadingHistoryStack(10);
    expect(stack.canBack()).toBe(false);
    expect(stack.canForward()).toBe(false);

    // Jump 1 -> 5, then 5 -> 12
    stack.recordJump({ pageNumber: 1, ratio: 0.2 }, { pageNumber: 5, ratio: 0.1 });
    stack.recordJump({ pageNumber: 5, ratio: 0.1 }, { pageNumber: 12, ratio: 0.4 });
    expect(stack.canBack()).toBe(true);

    // Back from 12 -> 5 -> 1
    expect(stack.back({ pageNumber: 12, ratio: 0.4 })).toEqual({ pageNumber: 5, ratio: 0.1 });
    expect(stack.canForward()).toBe(true);
    expect(stack.back({ pageNumber: 5, ratio: 0.1 })).toEqual({ pageNumber: 1, ratio: 0.2 });
    expect(stack.canBack()).toBe(false);

    // Forward from 1 -> 5
    expect(stack.forward({ pageNumber: 1, ratio: 0.2 })).toEqual({ pageNumber: 5, ratio: 0.1 });
    expect(stack.canBack()).toBe(true);

    // New jump from 5 -> 9 clears forward branch (12)
    stack.recordJump({ pageNumber: 5, ratio: 0.1 }, { pageNumber: 9, ratio: 0.0 });
    expect(stack.canForward()).toBe(false);
    expect(stack.back({ pageNumber: 9, ratio: 0.0 })).toEqual({ pageNumber: 5, ratio: 0.1 });
  });

  it('ignores tiny same-page scrolls and enforces maxEntries', () => {
    const stack = createReadingHistoryStack(3);
    stack.recordJump({ pageNumber: 2, ratio: 0.2 }, { pageNumber: 2, ratio: 0.23 });
    expect(stack.canBack()).toBe(false);

    for (let page = 1; page <= 5; page += 1) {
      stack.recordJump({ pageNumber: page, ratio: 0 }, { pageNumber: page + 1, ratio: 0 });
    }
    expect(stack.back({ pageNumber: 6, ratio: 0 })?.pageNumber).toBe(5);
    expect(stack.back({ pageNumber: 5, ratio: 0 })?.pageNumber).toBe(4);
    expect(stack.back({ pageNumber: 4, ratio: 0 })?.pageNumber).toBe(3);
    expect(stack.back({ pageNumber: 3, ratio: 0 })).toBeUndefined();
  });
});
