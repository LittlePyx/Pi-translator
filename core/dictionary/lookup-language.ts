import { currentUiLanguage } from '../i18n/ui-language';
import type { SupportedTargetLanguage } from '../language/supported-target-languages';
import { isLikelyTargetLanguage } from '../language/target-language';
import { lookupReadingText } from './reading-lookup';

/** Explicit lookup has different intent from deciding when to hide a page trigger. */
export function lookupTarget(text: string, target: SupportedTargetLanguage): SupportedTargetLanguage {
  if ((target === 'zh-CN' || target === 'zh-TW') && /^\p{Script=Han}{1,2}$/u.test(text.trim())) return 'en';
  if (target === 'en' && currentUiLanguage() === 'zh-CN' &&
      lookupReadingText({ text, targetLanguage: 'zh-CN', sourceLanguage: 'auto', contentMode: 'auto' })) return 'zh-CN';
  if (!isLikelyTargetLanguage(text, target)) return target;
  return target === 'en' ? 'zh-CN' : 'en';
}
