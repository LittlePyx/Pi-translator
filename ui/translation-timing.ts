import { t, msg } from '../core/i18n/ui-language';
export interface TranslationCompletionTiming {
  cached?: boolean;
  offlineFallback?: boolean;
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

export function translationCompletionStatus(timing: TranslationCompletionTiming): string {
  if (timing.offlineFallback) return t('本地词表');
  if (timing.cached) return t('会话缓存');
  return formatTranslationDuration(timing.latencyMs) ?? t('已完成');
}
