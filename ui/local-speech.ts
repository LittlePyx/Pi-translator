export interface LocalSpeechVoice {
  lang: string;
  localService: boolean;
}

export function normalizedSpeechLanguage(
  detectedLanguage: string | undefined,
): string | undefined {
  const language = detectedLanguage?.trim().toLocaleLowerCase();
  if (!language) return undefined;
  if (language === 'zh-tw' || language === 'zh-hk' || language.includes('traditional')) return 'zh-TW';
  if (language.startsWith('zh') || language.includes('chinese')) return 'zh-CN';
  if (language.startsWith('en') || language.includes('english')) return 'en-US';
  if (language.startsWith('ja') || language.includes('japanese')) return 'ja-JP';
  if (language.startsWith('ko') || language.includes('korean')) return 'ko-KR';
  if (language.startsWith('de') || language.includes('german')) return 'de-DE';
  if (language.startsWith('fr') || language.includes('french')) return 'fr-FR';
  if (language.startsWith('es') || language.includes('spanish')) return 'es-ES';
  return undefined;
}

export function selectLocalSpeechVoice<T extends LocalSpeechVoice>(
  voices: readonly T[],
  requestedLanguage: string | undefined,
): T | undefined {
  const local = voices.filter((voice) => voice.localService === true);
  if (!local.length) return undefined;
  if (!requestedLanguage) return local[0];
  const requested = requestedLanguage.toLocaleLowerCase();
  const base = requested.split('-')[0];
  return local.find((voice) => voice.lang.toLocaleLowerCase() === requested) ??
    local.find((voice) => voice.lang.toLocaleLowerCase().split('-')[0] === base);
}

export function lookupSpeechLanguage(word: string, detectedLanguage?: string): string | undefined {
  const known = normalizedSpeechLanguage(detectedLanguage);
  if (known) return known;
  if (detectedLanguage && /^[a-z]{2,3}(?:-[a-z0-9]+)*$/iu.test(detectedLanguage)) return detectedLanguage;
  if (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(word)) return 'ja-JP';
  if (/\p{Script=Hangul}/u.test(word)) return 'ko-KR';
  if (/\p{Script=Han}/u.test(word)) return 'zh-CN';
  if (/^[A-Za-z][A-Za-z0-9'’ \u2010\u2011-]*$/u.test(word)) return 'en-US';
  return undefined;
}

/** Called on a deliberate click only. getVoices() can be empty on first
 * access. Calling speak() with no voice could use a network-backed default. */
export function speakLocalLookup(word: string, language?: string): boolean {
  try {
    const synth = globalThis.speechSynthesis;
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return false;
    const requested = lookupSpeechLanguage(word, language);
    if (!requested) return false;
    const voice = selectLocalSpeechVoice(synth.getVoices(), requested);
    if (!voice) return false;
    const utterance = new SpeechSynthesisUtterance(word);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    if (!utterance.voice?.localService) return false;
    synth.cancel();
    synth.speak(utterance);
    return true;
  } catch {
    return false;
  }
}
