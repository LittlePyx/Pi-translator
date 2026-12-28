import { msg, t } from '../i18n/ui-language';
import type { VocabularyEntry } from './vocabulary-repository';

export const VOCABULARY_REVIEW_STORAGE_KEY = 'piVocabularyReviewV1';

export type ReviewRating = 'again' | 'hard' | 'good';

export interface Sm2ReviewState {
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  nextReviewAt: number;
  lastReviewedAt: number;
  lastRating: ReviewRating;
}

export type VocabularyReviewMap = Record<string, Sm2ReviewState>;

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const RELEARN_MINUTES = 10;
const MIN_EASE_FACTOR = 1.3;
const DEFAULT_EASE_FACTOR = 2.5;

const RATING_QUALITY: Record<ReviewRating, number> = {
  again: 1,
  hard: 3,
  good: 4,
};

/**
 * Computes the next SM-2 spaced-repetition state for a vocabulary card.
 * New cards get a clear Anki-style learning ladder:
 *   again -> 10 min (retest in session), hard -> 1 day, good -> 4 days.
 */
export function scheduleSm2Review(
  previous: Sm2ReviewState | undefined,
  rating: ReviewRating,
  nowMs = Date.now(),
): Sm2ReviewState {
  const quality = RATING_QUALITY[rating];
  const prevEase = previous?.easeFactor ?? DEFAULT_EASE_FACTOR;
  const prevInterval = previous?.intervalDays ?? 0;
  const prevReps = previous?.repetitions ?? 0;

  let repetitions: number;
  let intervalDays: number;
  let nextReviewAt: number;

  if (rating === 'again') {
    repetitions = 0;
    intervalDays = 0;
    nextReviewAt = nowMs + RELEARN_MINUTES * MINUTE_MS;
  } else if (rating === 'hard') {
    repetitions = Math.max(1, prevReps + 1);
    if (prevReps === 0) {
      intervalDays = 1;
    } else if (prevReps === 1) {
      intervalDays = Math.max(2, Math.min(3, Math.round(Math.max(1, prevInterval) * 1.2) || 2));
    } else {
      intervalDays = Math.max(prevInterval + 1, Math.round(prevInterval * 1.2));
    }
    nextReviewAt = nowMs + intervalDays * DAY_MS;
  } else {
    repetitions = prevReps + 1;
    if (repetitions === 1) {
      intervalDays = 4;
    } else if (repetitions === 2) {
      intervalDays = Math.max(6, Math.round(Math.max(4, prevInterval) * 2.2));
    } else {
      intervalDays = Math.max(prevInterval + 1, Math.round(prevInterval * prevEase));
    }
    nextReviewAt = nowMs + intervalDays * DAY_MS;
  }

  const nextEase = Math.max(
    MIN_EASE_FACTOR,
    Number(
      (
        prevEase +
        (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))
      ).toFixed(2),
    ),
  );

  return {
    easeFactor: nextEase,
    intervalDays,
    repetitions,
    nextReviewAt,
    lastReviewedAt: nowMs,
    lastRating: rating,
  };
}

export function isReviewDue(
  state: Sm2ReviewState | undefined,
  nowMs = Date.now(),
): boolean {
  if (!state) return true;
  return state.nextReviewAt <= nowMs;
}

export function countDueReviews(
  keys: readonly string[],
  map: Readonly<VocabularyReviewMap>,
  nowMs = Date.now(),
): number {
  let count = 0;
  for (const key of keys) {
    if (isReviewDue(map[key], nowMs)) count += 1;
  }
  return count;
}

export function formatReviewIntervalDays(days: number): string {
  if (days <= 0) return t('10 分钟');
  if (days < 14) return msg`${days} 天`;
  if (days < 30) return msg`${Math.round(days / 7)} 周`;
  return msg`${Math.max(1, Math.round(days / 30))} 个月`;
}

/**
 * Exports vocabulary cards in Obsidian Spaced Repetition (`#flashcards`) Markdown format.
 */
export function exportVocabularyObsidianFlashcards(
  entries: readonly VocabularyEntry[],
): string {
  const lines = [
    '# Pi Translator 生词闪卡',
    '',
    '#flashcards/pi-translator',
    '',
  ];
  for (const entry of entries) {
    const meta = [entry.pronunciation, entry.partOfSpeech]
      .filter(Boolean)
      .join(' · ');
    const front = meta ? `**${entry.word}** *(${meta})*` : `**${entry.word}**`;
    lines.push(front);
    lines.push('?');
    lines.push(entry.meaning.trim());
    if (entry.contextSentence?.trim()) {
      lines.push(`> ${entry.contextSentence.trim().replace(/\r?\n/gu, ' ')}`);
    }
    if (entry.sourceTitle?.trim()) {
      lines.push(`*来源：${entry.sourceTitle.trim()}*`);
    }
    lines.push('');
  }
  return `${lines.join('\n').trimEnd()}\n`;
}

export async function loadVocabularyReviewMap(): Promise<VocabularyReviewMap> {
  try {
    const raw = await browser.storage.local.get(VOCABULARY_REVIEW_STORAGE_KEY);
    const data = raw[VOCABULARY_REVIEW_STORAGE_KEY];
    if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
    return data as VocabularyReviewMap;
  } catch {
    return {};
  }
}

export async function saveVocabularyReviewRecord(
  key: string,
  state: Sm2ReviewState,
): Promise<VocabularyReviewMap> {
  const current = await loadVocabularyReviewMap();
  const next: VocabularyReviewMap = { ...current, [key]: state };
  await browser.storage.local.set({ [VOCABULARY_REVIEW_STORAGE_KEY]: next });
  return next;
}

export async function removeVocabularyReviewRecord(
  key: string,
): Promise<VocabularyReviewMap> {
  const current = await loadVocabularyReviewMap();
  if (!(key in current)) return current;
  const { [key]: _removed, ...rest } = current;
  await browser.storage.local.set({ [VOCABULARY_REVIEW_STORAGE_KEY]: rest });
  return rest;
}
