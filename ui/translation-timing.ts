import { t, msg } from '../core/i18n/ui-language';
import type { TranslateResult } from '../core/translation/types';

export interface TranslationCompletionTiming {
  cached?: boolean;
  offlineFallback?: boolean;
  offlineEngine?: TranslateResult['offlineEngine'];
  lookupBasis?: TranslateResult['lookupBasis'];
  lookupLemma?: string;
  latencyMs?: number;
}

export function formatTranslationDuration(latencyMs: number | undefined): string | undefined {
  if (latencyMs === undefined || !Number.isFinite(latencyMs) || latencyMs <= 0) return undefined;
  const roundedMs = Math.round(latencyMs);
  return roundedMs < 1_000
    ? msg`${roundedMs} 毫秒`
    : msg`${(roundedMs / 1_000).toFixed(1)} 秒`;
}

export function formatTranslationClockTime(timestamp: number): string {
  return new Intl.DateTimeFormat('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(timestamp);
}

/** Keeping a name or acronym unchanged is a legitimate explicit choice. */
export function isPersonalLookup({offlineEngine}: TranslationCompletionTiming): boolean {
  return offlineEngine === 'document-term' || offlineEngine === 'glossary' || offlineEngine === 'document-edit';
}

export function lookupSourceLabel(result: TranslationCompletionTiming): string {
  if (result.offlineEngine === 'document-term') return t('本文术语');
  if (result.offlineEngine === 'document-edit') return t('本文修正');
  if (result.offlineEngine === 'glossary') return t('我的术语');
  if (result.offlineEngine === 'browser-ai') return t('端侧离线');
  if (result.lookupBasis === 'phrase') return t('本地短语');
  if (result.lookupBasis === 'sentence') return t('本句参考');
  if (result.lookupBasis === 'field') return t('领域参考');
  if (result.lookupLemma) return msg`词形参考 · ${result.lookupLemma}`;
  if (result.offlineEngine === 'lexicon' || result.offlineFallback) return t('本地词表');
  return t('当前语境');
}

export function translationCompletionStatus(timing: TranslationCompletionTiming): string {
  if (timing.offlineEngine || timing.offlineFallback) return lookupSourceLabel(timing);
  if (timing.cached) return t('会话缓存');
  return formatTranslationDuration(timing.latencyMs) ?? t('已完成');
}
