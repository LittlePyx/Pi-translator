import { normalizeReusedTermKey } from '../document/term-provenance';

// These abbreviations collide with words, pronouns or units. Title case at
// the start of a sentence is still a word ("It" and "it" are equivalent).
const AMBIGUOUS = /^(?:us|it|who|as|is|am|or|do|can|may|be|in|if|we|no|at|he|so|go|an|on|up|me|my|to|for|and|of|by|uk|eu|ie|ml|ai|cv|ram|os|un|id|pm|tv|pi|ar|map|sat|cat|act|atp|ace|aid)$/u;

export function ambiguousCase(text: string): boolean {
  return AMBIGUOUS.test(text.toLowerCase());
}

export function lookupKey(text: string): string {
  const key = normalizeReusedTermKey(text);
  return AMBIGUOUS.test(key) && /^[A-Z]+$/u.test(text.normalize('NFKC').trim()) ? key.toUpperCase() : key;
}

export function sameLookupText(left: string, right: string): boolean {
  return lookupKey(left) === lookupKey(right);
}

const SHORT_WORD = /(?<![\p{L}\p{N}_])[A-Za-z]{2,3}(?![\p{L}\p{N}_])/gu;

/** Return the offset in the normalized text used for the review excerpt. */
export function caseSensitiveWordIndex(normalizedText: string, term: string): number {
  const key = lookupKey(term);
  const lower = key.toLowerCase();
  for (const word of normalizedText.matchAll(SHORT_WORD)) {
    if (word[0].toLowerCase() === lower && lookupKey(word[0]) === key) return word.index;
  }
  return -1;
}

/** The ambiguous forms above are all short ASCII tokens. Do not merge a
 * capitalized pronoun at the beginning of a sentence with an initialism. */
export function caseSensitiveWordKeys(text: string): Set<string> {
  const words = text.normalize('NFKC').match(SHORT_WORD);
  const keys = new Set<string>();
  for (const word of new Set(words)) {
    if (ambiguousCase(word)) keys.add(lookupKey(word));
  }
  return keys;
}
