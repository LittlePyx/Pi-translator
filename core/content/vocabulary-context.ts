import type { TranslationMarkerAnchor } from './session-translation-markers';
import { adjacentText } from '../selection/context-neighbors';

type WordAnchor = Exclude<TranslationMarkerAnchor, {kind:'pdf-region'}>;

const SIDE_LIMIT = 120;
function clip(text: string, before: boolean): string {
  if (text.length <= SIDE_LIMIT) return text;
  // Keep complete words at a cut. Do not discard unspaced Chinese text.
  const cut = before ? text.length - SIDE_LIMIT : SIDE_LIMIT;
  const splitsWord = /[\p{Script=Latin}\p{N}_'’-]{2}/u.test(text.slice(cut - 1, cut + 1));
  if (before) {
    const tail = text.slice(cut).replace(/^[\uDC00-\uDFFF]/u, '');
    return '…' + (splitsWord ? tail.replace(/^[\p{Script=Latin}\p{N}_'’-]+/u, '') : tail).trimStart();
  }
  const head = text.slice(0, cut).replace(/[\uD800-\uDBFF]$/u, '');
  return (splitsWord ? head.replace(/[\p{Script=Latin}\p{N}_'’-]+$/u, '') : head).trimEnd() + '…';
}

export function vocabularyContext(anchor: WordAnchor): string {
  let {prefix, suffix} = anchor;
  if (anchor.kind === 'dom-range') {
    const {range, scope} = anchor;
    prefix = adjacentText(range.startContainer, range.startOffset, scope, true, SIDE_LIMIT + 2);
    suffix = adjacentText(range.endContainer, range.endOffset, scope, false, SIDE_LIMIT + 2);
    // Normal HTML folds a source newline into a space. Preserve line breaks
    // for code and use the actual block boundaries for prose.
    const start = range.startContainer;
    const parent = start instanceof Element ? start : start.parentElement;
    if (!parent?.closest('pre,code,[role="code"],.cm-content,.CodeMirror')) {
      prefix = prefix.replace(/\s+/gu, ' ');
      suffix = suffix.replace(/\s+/gu, ' ');
    }
  }
  const before = prefix.split(/(?:[。！？]|[.!?]\s+|\n)/u).at(-1) ?? '';
  const after = suffix.match(/^.*?(?:[。！？]|[.!?](?=\s|$)|\n)/u)?.[0] ?? suffix;
  return (clip(before, true) + anchor.sourceText + clip(after, false)).trim().replace(/\s+/gu, ' ');
}
