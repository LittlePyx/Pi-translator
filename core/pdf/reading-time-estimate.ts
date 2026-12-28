import { msg } from '../i18n/ui-language';

/**
 * Pure reading-time estimator for bilingual / academic PDF reading.
 * Counts CJK characters (~380 chars/min) and Latin/word tokens (~210 words/min)
 * to give a calm, realistic reading duration estimate.
 */

export interface ReadingTimeEstimate {
  totalMinutes: number;
  remainingMinutes: number;
  totalUnits: number;
}

const CJK_CHAR_RE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu;
const LATIN_WORD_RE = /[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/gu;

export function estimateTextReadingMinutes(text: string): number {
  if (!text.trim()) return 0;
  const cjkCount = text.match(CJK_CHAR_RE)?.length ?? 0;
  const latinWords = text.replace(CJK_CHAR_RE, ' ').match(LATIN_WORD_RE)?.length ?? 0;
  return cjkCount / 380 + latinWords / 210;
}

export function estimatePdfReadingTime(input: {
  blocks: ReadonlyArray<{
    pageNumber: number;
    included?: boolean | undefined;
    text: string;
    translatedText?: string | undefined;
  }>;
  currentPage: number;
}): ReadingTimeEstimate {
  let totalRaw = 0;
  let remainingRaw = 0;
  let totalUnits = 0;

  for (const block of input.blocks) {
    if (block.included === false) continue;
    const sample = block.translatedText?.trim() || block.text.trim();
    if (!sample) continue;
    const mins = estimateTextReadingMinutes(sample);
    totalRaw += mins;
    if (block.pageNumber >= input.currentPage) {
      remainingRaw += mins;
    }
    totalUnits += 1;
  }

  return {
    totalMinutes: totalUnits > 0 ? Math.max(1, Math.round(totalRaw)) : 0,
    remainingMinutes: totalUnits > 0 ? Math.max(1, Math.round(remainingRaw)) : 0,
    totalUnits,
  };
}

export function formatReadingTimeHint(estimate: ReadingTimeEstimate, currentPage: number): string {
  if (estimate.totalUnits === 0 || estimate.totalMinutes === 0) return '';
  if (currentPage <= 1 || estimate.remainingMinutes >= estimate.totalMinutes) {
    return msg`约 ${estimate.totalMinutes} 分钟`;
  }
  return msg`剩余约 ${estimate.remainingMinutes} 分钟`;
}
