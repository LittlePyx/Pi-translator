import { isLikelyTargetLanguage } from '../language/target-language';
import { protectLatex, restoreLatex } from '../latex/protector';
import { TranslationError } from '../messaging/errors';
import type { TranslationWarning } from './types';

type LocalAvailability =
  | 'available'
  | 'readily'
  | 'downloadable'
  | 'after-download'
  | 'downloading'
  | 'unavailable'
  | 'no'
  | string;

interface BrowserTranslatorSession {
  translate(text: string, options?: { signal?: AbortSignal }): Promise<string>;
  destroy?: () => void;
}

interface BrowserLanguagePair {
  sourceLanguage: string;
  targetLanguage: string;
}

interface StandardTranslatorStatic {
  availability?: (options: BrowserLanguagePair) => Promise<LocalAvailability>;
  create: (options: BrowserLanguagePair & { signal?: AbortSignal }) => Promise<BrowserTranslatorSession>;
}

interface LegacyAiTranslatorFactory {
  capabilities?: () => Promise<{
    available?: LocalAvailability;
    languagePairAvailable?: (source: string, target: string) => LocalAvailability;
  }>;
  canTranslate?: (options: BrowserLanguagePair) => Promise<LocalAvailability>;
  create?: (options: BrowserLanguagePair) => Promise<BrowserTranslatorSession>;
  createTranslator?: (options: BrowserLanguagePair) => Promise<BrowserTranslatorSession>;
}

interface BrowserLanguageDetectionCandidate {
  detectedLanguage?: string;
  confidence?: number;
}

interface BrowserLanguageDetectorSession {
  detect(text: string): Promise<readonly BrowserLanguageDetectionCandidate[]>;
  destroy?: () => void;
}

interface StandardLanguageDetectorStatic {
  availability?: () => Promise<LocalAvailability>;
  create: () => Promise<BrowserLanguageDetectorSession>;
}

type BrowserAiGlobal = typeof globalThis & {
  Translator?: StandardTranslatorStatic;
  LanguageDetector?: StandardLanguageDetectorStatic;
  ai?: {
    translator?: LegacyAiTranslatorFactory;
  };
  translation?: LegacyAiTranslatorFactory;
};

export interface BrowserLocalTranslateInput {
  text: string;
  sourceLanguage: 'auto' | string;
  targetLanguage: string;
  protectLatexSyntax: boolean;
  signal?: AbortSignal;
}

export interface BrowserLocalTranslateOutput {
  translatedText: string;
  detectedLanguage: string;
  warnings: TranslationWarning[];
}

function isReadyImmediately(availability: LocalAvailability | undefined): boolean {
  return availability === 'available' || availability === 'readily';
}

function targetBcp47Candidates(targetLanguage: string): string[] {
  switch (targetLanguage) {
    case 'zh-CN':
      return ['zh-Hans', 'zh-CN', 'zh'];
    case 'zh-TW':
      return ['zh-Hant', 'zh-TW'];
    case 'en':
    case 'ja':
    case 'ko':
    case 'de':
    case 'fr':
    case 'es':
      return [targetLanguage];
    default:
      return targetLanguage ? [targetLanguage] : [];
  }
}

function canonicalLanguageBase(tag: string): string {
  const normalized = tag.trim().toLowerCase();
  if (normalized.startsWith('zh-hant') || normalized === 'zh-tw' || normalized === 'zh-hk') {
    return 'zh-hant';
  }
  if (normalized.startsWith('zh')) return 'zh-hans';
  return normalized.split(/[-_]/u)[0] ?? normalized;
}

function normalizeSourceLanguageCandidates(sourceLanguage: string): string[] {
  const trimmed = sourceLanguage.trim();
  if (!trimmed || trimmed === 'auto') return [];
  if (/^zh[-_](?:tw|hk|hant)/iu.test(trimmed)) return ['zh-Hant', 'zh-TW', 'zh'];
  if (/^zh/iu.test(trimmed)) return ['zh-Hans', 'zh-CN', 'zh'];
  const primary = trimmed.split(/[-_]/u)[0]?.toLowerCase() ?? trimmed.toLowerCase();
  return primary === trimmed ? [trimmed] : [trimmed, primary];
}

function heuristicSourceCandidates(text: string, targetLanguage: string): string[] {
  let letters = 0;
  let han = 0;
  let kana = 0;
  let hangul = 0;
  for (const ch of text) {
    if (/\p{L}/u.test(ch)) letters += 1;
    if (/\p{Script=Han}/u.test(ch)) han += 1;
    if (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(ch)) kana += 1;
    if (/\p{Script=Hangul}/u.test(ch)) hangul += 1;
  }
  if (kana >= 2 || (kana >= 1 && letters <= 4)) return ['ja'];
  if (hangul >= 2 || (hangul >= 1 && letters <= 4)) return ['ko'];
  if (han >= 1 && han / Math.max(1, letters) >= 0.3) {
    return ['zh-Hans', 'zh-CN', 'zh', 'zh-Hant'];
  }
  for (const latin of ['de', 'fr', 'es', 'en'] as const) {
    if (isLikelyTargetLanguage(text, latin)) return [latin];
  }
  if (/[äöüß]/iu.test(text)) return ['de', 'en'];
  if (/[àâçéèêëîïôœùûüÿ]/iu.test(text)) return ['fr', 'en'];
  if (/[áíóúñ¿¡]/iu.test(text)) return ['es', 'en'];
  if (letters > 0 && targetLanguage !== 'en') return ['en'];
  return [];
}

async function detectLocalSourceCandidates(
  text: string,
  targetLanguage: string,
  scope: BrowserAiGlobal,
): Promise<string[]> {
  const detectorApi = scope.LanguageDetector;
  if (detectorApi && typeof detectorApi.create === 'function') {
    try {
      const availability = await detectorApi.availability?.();
      if (isReadyImmediately(availability)) {
        const detector = await detectorApi.create();
        try {
          const results = await detector.detect(text.slice(0, 800));
          const top = results.find(
            (item) =>
              typeof item.detectedLanguage === 'string' &&
              item.detectedLanguage !== 'und' &&
              (item.confidence ?? 0) >= 0.45,
          );
          if (top?.detectedLanguage) {
            const detected = normalizeSourceLanguageCandidates(top.detectedLanguage);
            const fallback = heuristicSourceCandidates(text, targetLanguage);
            return [...new Set([...detected, ...fallback])];
          }
        } finally {
          detector.destroy?.();
        }
      }
    } catch {
      // Fall back to zero-cost local script & stopword detection.
    }
  }
  return heuristicSourceCandidates(text, targetLanguage);
}

async function openReadyLocalTranslator(
  sourceCandidates: readonly string[],
  targetCandidates: readonly string[],
  signal: AbortSignal | undefined,
  scope: BrowserAiGlobal,
): Promise<{ session: BrowserTranslatorSession; sourceLanguage: string } | undefined> {
  const standard = scope.Translator;
  const legacy = scope.ai?.translator ?? scope.translation;
  if (!standard && !legacy) return undefined;

  for (const sourceLanguage of sourceCandidates) {
    for (const targetLanguage of targetCandidates) {
      if (canonicalLanguageBase(sourceLanguage) === canonicalLanguageBase(targetLanguage)) {
        continue;
      }
      signal?.throwIfAborted();
      if (standard && typeof standard.create === 'function') {
        try {
          const availability = await standard.availability?.({
            sourceLanguage,
            targetLanguage,
          });
          // Never trigger silent multi-hundred-MB model downloads; only use
          // packs already ready on the user's device.
          if (isReadyImmediately(availability)) {
            const session = await standard.create({
              sourceLanguage,
              targetLanguage,
              ...(signal ? { signal } : {}),
            });
            return { session, sourceLanguage };
          }
        } catch {
          // Try next BCP-47 variant or legacy surface.
        }
      }

      if (legacy) {
        try {
          let availability: LocalAvailability | undefined;
          if (typeof legacy.canTranslate === 'function') {
            availability = await legacy.canTranslate({ sourceLanguage, targetLanguage });
          } else if (typeof legacy.capabilities === 'function') {
            const caps = await legacy.capabilities();
            availability =
              caps.languagePairAvailable?.(sourceLanguage, targetLanguage) ?? caps.available;
          }
          if (isReadyImmediately(availability)) {
            const createFn = legacy.create ?? legacy.createTranslator;
            if (typeof createFn === 'function') {
              const session = await createFn.call(legacy, { sourceLanguage, targetLanguage });
              return { session, sourceLanguage };
            }
          }
        } catch {
          // Ignore unsupported legacy pair.
        }
      }
    }
  }
  return undefined;
}

function normalizePlaceholderWhitespace(
  translated: string,
  expectedTokens: readonly string[],
): string {
  let normalized = translated;
  for (const token of expectedTokens) {
    if (normalized.includes(token)) continue;
    const inner = token.slice(1, -1);
    const pattern = new RegExp(`⟦\\s*${inner.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}\\s*⟧`, 'giu');
    normalized = normalized.replace(pattern, token);
  }
  return normalized;
}

export async function translateWithBrowserLocalTranslator(
  input: BrowserLocalTranslateInput,
  scope: BrowserAiGlobal = globalThis as BrowserAiGlobal,
): Promise<BrowserLocalTranslateOutput | undefined> {
  const trimmed = input.text.trim();
  if (!trimmed) return undefined;
  const targetCandidates = targetBcp47Candidates(input.targetLanguage);
  if (!targetCandidates.length) return undefined;

  const sourceCandidates =
    input.sourceLanguage && input.sourceLanguage !== 'auto'
      ? normalizeSourceLanguageCandidates(input.sourceLanguage)
      : await detectLocalSourceCandidates(trimmed, input.targetLanguage, scope);
  if (!sourceCandidates.length) return undefined;

  const opened = await openReadyLocalTranslator(
    sourceCandidates,
    targetCandidates,
    input.signal,
    scope,
  );
  if (!opened) return undefined;

  const { session, sourceLanguage } = opened;
  try {
    // Keep the original paragraph separators, including blank Windows lines.
    const pieces = trimmed.split(/((?:\r?\n[ \t]*){2,}|\u2029+)/u);
    const warnings: TranslationWarning[] = [];
    for (let i = 0; i < pieces.length; i += 2) {
      const paragraph = pieces[i]!;
      if (!/[^\s\p{Cf}]/u.test(paragraph)) continue;
      input.signal?.throwIfAborted();
      const chunk = input.protectLatexSyntax ? protectLatex(paragraph) : undefined;
      const raw = await session.translate(
        chunk?.protectedText ?? paragraph,
        input.signal ? { signal: input.signal } : undefined,
      );
      input.signal?.throwIfAborted();
      let translated = typeof raw === 'string' && /[^\s\p{Cf}]/u.test(raw) ? raw.trim() : '';
      if (chunk && translated) {
        const normalized = normalizePlaceholderWhitespace(
          translated,
          chunk.fragments.map((fragment) => fragment.token),
        );
        const restored = restoreLatex(normalized, chunk);
        warnings.push(...restored.warnings);
        translated = restored.text.trim();
      }
      if (!translated) {
        throw new TranslationError('LOCAL_TRANSLATION_INCOMPLETE', 'The browser returned an empty paragraph.', true);
      }
      pieces[i] = translated;
    }
    return {
      translatedText: pieces.join(''),
      detectedLanguage: canonicalLanguageBase(sourceLanguage).startsWith('zh')
        ? 'zh'
        : canonicalLanguageBase(sourceLanguage),
      warnings,
    };
  } catch (error) {
    if (error instanceof TranslationError && error.code === 'LOCAL_TRANSLATION_INCOMPLETE') throw error;
    // If local NMT fails or drops a protected LaTeX placeholder, decline cleanly
    // so the caller surfaces the standard API configuration prompt rather than
    // showing broken formula syntax.
    return undefined;
  } finally {
    session.destroy?.();
  }
}
