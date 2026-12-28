import { resolveEnglishLemma } from '../dictionary/offline-lexicon';
import type { TermProvenance } from '../document/term-provenance';
import { normalizeGlossaryTermKey } from './glossary';
import type { AppliedGlossaryTerm, GlossaryEntry } from './types';

export const ACADEMIC_ENGLISH_LATEX_POLISH_INSTRUCTION =
  'Rewrite and polish the source prose into concise, formal, publication-grade academic English suitable for a peer-reviewed LaTeX paper. Strictly preserve every protected LaTeX placeholder, citation, cross-reference, label, environment, mathematical expression, variable name, and technical claim without adding or omitting facts.';

export const ACADEMIC_ENGLISH_LATEX_TIGHTEN_INSTRUCTION =
  'Tighten and condense the source academic English prose by roughly 20–30% to fit strict conference page limits (e.g., NeurIPS/CVPR/ICLR) without losing any technical rigor, quantitative detail, or claim. Strictly preserve every protected LaTeX placeholder, citation, cross-reference, label, environment, mathematical expression, and variable name.';

export const ACADEMIC_ENGLISH_LATEX_CLARITY_INSTRUCTION =
  'Refine the source academic English prose for peer-review clarity: replace vague wording or direct-translation phrasing with crisp, unambiguous scholarly transitions and active voice where appropriate. Strictly preserve every protected LaTeX placeholder, citation, cross-reference, label, environment, mathematical expression, variable name, and technical claim without inventing facts.';

export interface OverleafWritingAction {
  readonly id: 'polish' | 'tighten' | 'clarity';
  readonly shortLabel: string;
  readonly menuLabel: string;
  readonly revisionLabel: string;
  readonly instruction: string;
}

export const OVERLEAF_WRITING_ACTIONS: readonly OverleafWritingAction[] = [
  {
    id: 'polish',
    shortLabel: '学术润色',
    menuLabel: '英文润色（保留 LaTeX）',
    revisionLabel: '学术润色',
    instruction: ACADEMIC_ENGLISH_LATEX_POLISH_INSTRUCTION,
  },
  {
    id: 'tighten',
    shortLabel: '精简篇幅',
    menuLabel: '精简篇幅（适配页数限制）',
    revisionLabel: '精简篇幅',
    instruction: ACADEMIC_ENGLISH_LATEX_TIGHTEN_INSTRUCTION,
  },
  {
    id: 'clarity',
    shortLabel: '增强逻辑',
    menuLabel: '增强逻辑与审稿清晰度',
    revisionLabel: '增强逻辑',
    instruction: ACADEMIC_ENGLISH_LATEX_CLARITY_INSTRUCTION,
  },
] as const;

function stripLatexMarkupForLanguageDetection(text: string): string {
  return text
    .replace(/\$\$[\s\S]*?\$\$/gu, ' ')
    .replace(/\\\[[\s\S]*?\\\]/gu, ' ')
    .replace(/\\\([\s\S]*?\\\)/gu, ' ')
    .replace(/\$[^$\n]+\$/gu, ' ')
    .replace(
      /\\(?:begin|end|cite[a-zA-Z]*|ref|eqref|pageref|autoref|cref|Cref|label|url|includegraphics|input|include|bibliography|bibliographystyle)\s*(?:\[[^\]]*\]\s*)*\{[^}]*\}/gu,
      ' ',
    )
    .replace(/\\[A-Za-z@]+(?:\s*\[[^\]]*\])?/gu, ' ');
}

/**
 * Detects when an Overleaf author selects a Chinese (or Chinese + LaTeX) draft
 * while their reading target language is set to Chinese, so Pi can translate
 * directly into publication-grade academic English with locked LaTeX tokens.
 */
export function isOverleafChineseDraftSelection(
  text: string,
  targetLanguage: string,
): boolean {
  if (targetLanguage !== 'zh-CN' && targetLanguage !== 'zh-TW') return false;
  return isChineseDraftProse(stripLatexMarkupForLanguageDetection(text));
}

function isChineseDraftProse(stripped: string): boolean {
  let letters = 0;
  let han = 0;
  let kanaOrHangul = 0;
  for (const ch of stripped) {
    if (/\p{L}/u.test(ch)) letters += 1;
    if (/\p{Script=Han}/u.test(ch)) han += 1;
    if (/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(ch)) {
      kanaOrHangul += 1;
    }
  }
  return han >= 2 && kanaOrHangul === 0 && han / Math.max(1, letters) >= 0.35;
}

type ConfirmedWritingTerm = GlossaryEntry & { provenance?: TermProvenance };

// Old term records do not carry a source language. Latin script alone is not
// evidence of English. Prefer an omitted suggestion to an invented direction.
function knownEnglishTerm(value: string): boolean {
  if (!/^[a-z]+(?:[- ]+[a-z]+)*$/iu.test(value)) return false;
  const words = value.toLowerCase().split(/[- ]+/u).filter(word => !/^(?:of|the|and|for|with|in|to)$/u.test(word));
  return words.length > 0 && words.every(word => resolveEnglishLemma(word));
}

export function expandBidirectionalGlossaryForEnglishTarget(
  scopedGlossary: readonly AppliedGlossaryTerm[],
  documentConfirmedTerms: readonly ConfirmedWritingTerm[],
  sourceText: string,
  targetLanguage: string,
): AppliedGlossaryTerm[] {
  const expanded = [...scopedGlossary];
  if (targetLanguage !== 'en' || !/\p{Script=Han}/u.test(sourceText)) return expanded;
  const prose = stripLatexMarkupForLanguageDetection(sourceText);
  if (!isChineseDraftProse(prose)) return expanded;

  const explicit = new Set(scopedGlossary.map(term => normalizeGlossaryTermKey(term.source)));
  const candidates = new Map<string, AppliedGlossaryTerm | null>();
  function consider(term: ConfirmedWritingTerm, scope: AppliedGlossaryTerm['scope']) {
    const confirmed = term.provenance?.confirmed.targetLanguage;
    if (confirmed && confirmed !== 'zh-CN' && confirmed !== 'zh-TW') return;
    const source = term.target.trim();
    const target = term.source.trim();
    if (!/^\p{Script=Han}+$/u.test(source) || !prose.includes(source)) return;
    const existing = candidates.get(source);
    if (explicit.has(source) || !knownEnglishTerm(target) ||
        (existing !== undefined && existing?.target !== target)) {
      candidates.set(source, null);
    } else if (!existing) {
      candidates.set(source, { source, target, scope });
    }
  }
  for (const term of documentConfirmedTerms) consider(term, 'document');
  for (const term of scopedGlossary) {
    if (term.scope === 'global') consider(term, 'global');
  }

  // A shorter term such as 速度 needs its own occurrence outside 加速度.
  const phrases = Array.from(new Set([...candidates.keys(), ...explicit]))
    .filter(phrase => /^\p{Script=Han}+$/u.test(phrase) && prose.includes(phrase))
    .sort((a, b) => b.length - a.length);
  let remaining = prose;
  const matches = new Set<string>();
  for (const phrase of phrases) {
    if (!remaining.includes(phrase)) continue;
    remaining = remaining.replaceAll(phrase, ' ');
    matches.add(phrase);
  }
  for (const [phrase, term] of candidates) {
    if (term && matches.has(phrase)) expanded.push(term);
  }
  return expanded;
}
