import { describe, expect, it } from 'vitest';
import { OVERLEAF_WRITING_ACTIONS } from '../core/translation/overleaf-academic-writing';
import type { TranslateResult } from '../core/translation/types';
import {
  buildOverleafAdjustmentPayload,
  normalizeResultForPresentation,
} from '../ui/translation-overlay-subpanels';

const sampleResult: TranslateResult = {
  requestId: 'req-1',
  originalText: 'We propose $f(x) = \\\\alpha x$.',
  translatedText: '我们提出 $f(x) = \\\\alpha x$。',
  targetLanguage: 'zh-CN',
  sourceHost: 'www.overleaf.com',
  warnings: [],
  completedAt: 1700000000000,
};

describe('translation-overlay-subpanels helpers', () => {
  it('builds LaTeX-locked Overleaf academic writing payloads for all 3 modes', () => {
    expect(OVERLEAF_WRITING_ACTIONS).toHaveLength(3);
    const zhPayload = buildOverleafAdjustmentPayload(OVERLEAF_WRITING_ACTIONS[1]!, 'zh-CN');
    expect(zhPayload).toMatchObject({
      kind: 'academic-polish',
      scope: 'current',
      targetLanguage: 'en',
      style: 'academic',
      contentMode: 'latex',
      omitPreviousTranslation: true,
    });
    const enPayload = buildOverleafAdjustmentPayload(OVERLEAF_WRITING_ACTIONS[0]!, 'en');
    expect(enPayload.omitPreviousTranslation).toBe(false);
  });

  it('normalizes double-escaped LaTeX when formula normalization is enabled and skips otherwise', () => {
    expect(normalizeResultForPresentation(sampleResult, false)).toBe(sampleResult);
    const normalized = normalizeResultForPresentation(sampleResult, true);
    expect(normalized.translatedText).toContain('\\alpha');
    expect(normalized.translatedText).not.toContain('\\\\alpha');
  });
});
