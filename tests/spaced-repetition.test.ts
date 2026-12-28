import { describe, expect, it } from 'vitest';
import {
  countDueReviews,
  exportVocabularyObsidianFlashcards,
  formatReviewIntervalDays,
  isReviewDue,
  scheduleSm2Review,
} from '../core/dictionary/spaced-repetition';
import type { VocabularyEntry } from '../core/dictionary/vocabulary-repository';

describe('SM-2 spaced repetition engine', () => {
  const t0 = Date.UTC(2026, 11, 28, 8, 0, 0);
  const DAY = 24 * 60 * 60 * 1000;

  it('progresses intervals with clear initial ladder (10m / 1d / 4d) and scales on consecutive good ratings', () => {
    const sAgain = scheduleSm2Review(undefined, 'again', t0);
    expect(sAgain.intervalDays).toBe(0);
    expect(sAgain.nextReviewAt).toBe(t0 + 10 * 60 * 1000);
    expect(formatReviewIntervalDays(sAgain.intervalDays)).toBe('10 分钟');

    const sHard = scheduleSm2Review(undefined, 'hard', t0);
    expect(sHard.intervalDays).toBe(1);

    const s1 = scheduleSm2Review(undefined, 'good', t0);
    expect(s1.repetitions).toBe(1);
    expect(s1.intervalDays).toBe(4);
    expect(s1.nextReviewAt).toBe(t0 + 4 * DAY);

    const s2 = scheduleSm2Review(s1, 'good', t0 + 4 * DAY);
    expect(s2.repetitions).toBe(2);
    expect(s2.intervalDays).toBeGreaterThanOrEqual(6);

    const s3 = scheduleSm2Review(s2, 'good', t0 + 14 * DAY);
    expect(s3.repetitions).toBe(3);
    expect(s3.intervalDays).toBeGreaterThan(s2.intervalDays);
  });

  it('resets repetitions to 0 on again rating without dropping ease below 1.3', () => {
    let state = scheduleSm2Review(undefined, 'good', t0);
    state = scheduleSm2Review(state, 'good', t0 + 4 * DAY);
    for (let i = 0; i < 6; i += 1) {
      state = scheduleSm2Review(state, 'again', t0 + (i + 5) * DAY);
    }
    expect(state.repetitions).toBe(0);
    expect(state.intervalDays).toBe(0);
    expect(state.easeFactor).toBeGreaterThanOrEqual(1.3);
  });

  it('tracks due status and formats intervals cleanly', () => {
    const s1 = scheduleSm2Review(undefined, 'good', t0);
    expect(isReviewDue(undefined, t0)).toBe(true);
    expect(isReviewDue(s1, t0 + 4 * DAY - 1000)).toBe(false);
    expect(isReviewDue(s1, t0 + 4 * DAY)).toBe(true);
    expect(countDueReviews(['a', 'b'], { a: s1 }, t0 + 1000)).toBe(1);
    expect(formatReviewIntervalDays(0)).toBe('10 分钟');
    expect(formatReviewIntervalDays(1)).toBe('1 天');
    expect(formatReviewIntervalDays(14)).toBe('2 周');
    expect(formatReviewIntervalDays(45)).toBe('2 个月');
  });

  it('exports Obsidian Spaced Repetition flashcards cleanly', () => {
    const sample = [
      {
        key: 'dominant',
        word: 'dominant',
        meaning: '主导的；占优的',
        pronunciation: '/ˈdɒmɪnənt/',
        partOfSpeech: 'adj.',
        contextSentence: 'The dominant sequence transduction models...',
        sourceTitle: 'Attention Is All You Need',
        lookupCount: 1,
        createdAt: t0,
        updatedAt: t0,
      },
    ] as unknown as VocabularyEntry[];

    const md = exportVocabularyObsidianFlashcards(sample);
    expect(md).toContain('#flashcards/pi-translator');
    expect(md).toContain('**dominant** *(/ˈdɒmɪnənt/ · adj.)*');
    expect(md).toContain('\n?\n主导的；占优的');
    expect(md).toContain('> The dominant sequence transduction models...');
  });
});
