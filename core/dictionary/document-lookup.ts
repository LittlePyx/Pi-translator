import type { DocumentMemorySnapshot } from '../document/document-memory-repository';
import { termAppliesToLanguage } from '../document/term-provenance';
import { isLexicalLookupCandidate, isLookupMeaning } from '../translation/lexical-lookup';
import type { GlossaryEntry, ScopedGlossaryTerm, TranslateRequest } from '../translation/types';
import type { LookupInput } from './reading-lookup';
import { toTraditionalGloss } from './offline-lexicon';
import { lookupKey } from './lookup-identity';

export function rememberedLookup(request: TranslateRequest, memory: Pick<DocumentMemorySnapshot, 'recentTranslations'>) {
  if (request.segments || request.bypassCache || request.pageUrl === 'chrome-extension://pi-quick-lookup/' ||
      !isLexicalLookupCandidate(request)) return;
  const key = lookupKey(request.text);
  const language = request.sourceLanguage.split('-')[0]?.toLowerCase();
  const matching = memory.recentTranslations.filter(item =>
    item.manualLookup === true && item.targetLanguage === request.targetLanguage &&
    (language === 'auto' || language === item.manualSourceLanguage) &&
    item.sourceKind !== 'image-region' && !item.review && typeof item.originalText === 'string' &&
    lookupKey(item.originalText) === key && isLookupMeaning(item.translatedText));
  if (matching.length === 1) return matching[0]!.translatedText;
}

/** Untagged terms from older versions are still prompt hints. Only use one
 * as the entire answer when the writing system makes the direction clear. */
function legacyDirection(source: string, target: string, language: string): boolean {
  const han = /\p{Script=Han}/u;
  const latin = /\p{Script=Latin}/u;
  const kanaOrHangul = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
  if (language === 'zh-CN' || language === 'zh-TW' || language === 'zh') {
    return han.test(target) && !kanaOrHangul.test(target);
  }
  return language === 'en' && han.test(source) && latin.test(target) &&
    !han.test(target) && !kanaOrHangul.test(target);
}

/** A deliberate selection, never a batch, a revision or an independent search. */
export function confirmedSelectionTerm(
  request: TranslateRequest,
  memory: Pick<DocumentMemorySnapshot, 'documentId' | 'confirmedTerms'>,
): ScopedGlossaryTerm | undefined {
  if (request.segments || request.pageUrl === 'chrome-extension://pi-quick-lookup/' ||
      !isLexicalLookupCandidate(request)) return undefined;
  let match: ScopedGlossaryTerm | undefined;
  const key = lookupKey(request.text);
  for (const term of memory.confirmedTerms) {
    if (lookupKey(term.source) !== key || !term.target.trim()) continue;
    if (term.provenance) {
      if (term.provenance.confirmed.documentId !== memory.documentId ||
          !termAppliesToLanguage(term, request.targetLanguage)) continue;
    } else if (!legacyDirection(term.source, term.target, request.targetLanguage)) continue;
    if (match && match.target !== term.target.trim()) return undefined;
    match = { source: term.source.trim(), target: term.target.trim(), scope: 'document' };
  }
  return match;
}

/** Profile entries have no language tag. Only a unique, whole and directionally
 * unambiguous entry can stand on its own. Never convert a user's spelling. */
export function configuredSelectionTerm(
  request: LookupInput,
  glossary: readonly GlossaryEntry[],
): ScopedGlossaryTerm | undefined {
  if (!glossary.length || request.segments || !isLexicalLookupCandidate(request)) return;
  let match: ScopedGlossaryTerm | undefined;
  const key = lookupKey(request.text);
  for (const term of glossary) {
    if (lookupKey(term.source) !== key) continue;
    const source = term.source.trim();
    const target = term.target.trim();
    if (!target || !legacyDirection(source, target, request.targetLanguage)) return;
    if (request.targetLanguage === 'en') {
      if (request.sourceLanguage !== 'auto' && !/^zh(?:-|$)/u.test(request.sourceLanguage)) return;
    } else {
      if (!['auto','en'].includes(request.sourceLanguage) || !/\p{Script=Latin}/u.test(source)) return;
      if (request.targetLanguage === 'zh-TW' && toTraditionalGloss(target) !== target) return;
    }
    if (match && match.target !== target) return;
    match = { source, target, scope: 'global' };
  }
  return match;
}
