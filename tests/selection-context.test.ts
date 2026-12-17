import { describe, expect, it } from 'vitest';
import { captureSelectionContext, selectionContext, sentenceContext } from '../core/selection/selection-context';

describe('selection context', () => {
  it('uses the supplied occurrence, including a word appearing inside another word', () => {
    const paragraph = 'A transformer station. We train here. I missed the train.';
    const repeated = paragraph.lastIndexOf('train');
    expect(sentenceContext(paragraph, 'train', repeated)).toBe('I missed the train.');
    expect(sentenceContext('We retrain daily. The train departs.', 'train', 22)).toBe('The train departs.');
    for (const index of [-1, 3, 0.2, Infinity, 9_000]) {
      expect(sentenceContext(paragraph, 'train', index)).toBeUndefined();
    }
    expect(sentenceContext(paragraph, '')).toBeUndefined();
  });

  it('keeps long selections in view of the context limit and never reads the page when disabled', () => {
    const source = 'prefix '.repeat(330) + 'the Linux kernel starts.';
    const block = {closest: () => null, textContent:source} as unknown as Element;
    expect(selectionContext(block,'kernel','paragraph')).toContain('the Linux kernel starts.');
    const sentence = sentenceContext(source,'kernel')!;
    expect(sentence).toContain('the Linux kernel starts.');
    expect(sentence.length).toBeLessThanOrEqual(2000);
    const unreadable = {closest: () => {throw new Error('unexpected context read');}} as unknown as Element;
    expect(captureSelectionContext(unreadable,'kernel','off')).toBeUndefined();
  });
  it('returns only the sentence containing the selected phrase', () => {
    expect(
      sentenceContext(
        'The estimator converges. It is stable under perturbations. This concludes the proof.',
        'stable under perturbations',
      ),
    ).toBe('It is stable under perturbations.');
  });

  it('returns undefined when the selection is not present', () => {
    expect(sentenceContext('A paragraph.', 'missing')).toBeUndefined();
  });
});
