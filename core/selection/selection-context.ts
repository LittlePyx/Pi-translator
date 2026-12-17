import type { ContextMode } from '../settings/schema';
import { LEXICAL_LOOKUP_MAX_CHARACTERS } from '../translation/lexical-lookup';
import { adjacentText } from './context-neighbors';

const MAX_CONTEXT_LENGTH = 2_000;

function compact(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function contextStart(index: number, length: number): number {
  if (index + length <= MAX_CONTEXT_LENGTH) return 0;
  return index - Math.max(0, Math.floor((MAX_CONTEXT_LENGTH - length) / 2));
}

export function sentenceContext(text: string, selection: string, offset?: number): string | undefined {
  const normalizedText = compact(text);
  const normalizedSelection = compact(selection);
  const index = offset ?? normalizedText.indexOf(normalizedSelection);
  if (!normalizedSelection || !Number.isSafeInteger(index) || index < 0 ||
      !normalizedText.startsWith(normalizedSelection, index)) return undefined;
  const boundaries = /(?:[。！？!?]|\.(?=\s|$))\s*/g;
  let start = 0;
  let end = normalizedText.length;
  let match: RegExpExecArray | null;
  while ((match = boundaries.exec(normalizedText))) {
    const boundaryEnd = match.index + match[0].length;
    if (boundaryEnd <= index) start = boundaryEnd;
    else {
      end = boundaryEnd;
      break;
    }
  }
  const from = start + contextStart(index - start, normalizedSelection.length);
  return normalizedText.slice(from, Math.min(end, from + MAX_CONTEXT_LENGTH)).trim() || undefined;
}

interface SelectionContext {
  contextText: string;
  contextOffset?: number;
}

export function captureSelectionContext(
  anchor: Element | null | undefined,
  selection: string,
  mode: ContextMode,
  range?: Range,
): SelectionContext | undefined {
  if (mode === 'off' || !anchor) return undefined;
  const needle = compact(selection);
  if (!needle) return;
  let paragraph: string;
  let index: number;
  if (range && needle.length <= LEXICAL_LOOKUP_MAX_CHARACTERS) {
    if (anchor.closest('[data-private="true"],[data-sensitive="true"],[hidden],[aria-hidden="true"]')) return;
    const block = anchor.closest('p,li,blockquote,figcaption,td,th,[role="paragraph"],div,section,article,body') ?? anchor;
    if (!block.contains(range.startContainer) || !block.contains(range.endContainer)) return;
    // Use the selected occurrence, even if the word was seen earlier in the
    // paragraph or the user selected backwards across inline markup.
    const raw = range.toString();
    if (compact(raw) !== needle) return;
    const before = adjacentText(range.startContainer, range.startOffset, block, true, MAX_CONTEXT_LENGTH);
    const after = adjacentText(range.endContainer, range.endOffset, block, false, MAX_CONTEXT_LENGTH);
    paragraph = compact(before + raw + after);
    index = compact(before + raw).length - needle.length;
  } else {
    const block = anchor.closest('p,li,blockquote,figcaption,td,th,[role="paragraph"]') ?? anchor;
    paragraph = compact(block.textContent ?? '');
    index = paragraph.indexOf(needle);
  }
  if (!paragraph || paragraph === needle) return;
  if (mode === 'sentence') {
    const contextText = sentenceContext(paragraph, needle, index);
    return contextText ? {contextText} : undefined;
  }
  // Keep the paragraph intact for translation. Only the on-device lookup
  // needs the offset to pick the sentence that contains this occurrence.
  let start = index < 0 ? 0 : contextStart(index, needle.length);
  if (paragraph[start] === ' ') start++;
  const repeated = index >= 0 && paragraph.indexOf(needle) !== paragraph.lastIndexOf(needle);
  return {
    contextText: paragraph.slice(start, start + MAX_CONTEXT_LENGTH),
    ...(repeated ? {contextOffset: index - start} : {}),
  };
}

export function selectionContext(
  anchor: Element | null | undefined,
  selection: string,
  mode: ContextMode,
): string | undefined {
  return captureSelectionContext(anchor, selection, mode)?.contextText;
}

export function isSensitiveTextControl(element: HTMLInputElement | HTMLTextAreaElement): boolean {
  const autocomplete = element.autocomplete.toLocaleLowerCase();
  const name = `${element.name} ${element.id}`.toLocaleLowerCase();
  return (
    element instanceof HTMLInputElement && element.type === 'password'
  ) || /(?:current-password|new-password|one-time-code|cc-number|cc-csc|cc-exp)/.test(autocomplete) ||
    /(?:password|passwd|credit.?card|card.?number|security.?code|cvv|cvc|otp|验证码)/.test(name) ||
    Boolean(element.closest('[data-private="true"],[data-sensitive="true"]'));
}
