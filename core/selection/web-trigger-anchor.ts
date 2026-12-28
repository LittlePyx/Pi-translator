import type { ViewportRect } from './types';

export interface WebTriggerAnchor {
  line: ViewportRect;
  atLeft: boolean;
  backward: boolean;
}

// In an independently scrolling conversation a line can still have positive
// viewport coordinates after it has disappeared behind the header.
function visibleTextBounds(parent: Element): ViewportRect | undefined {
  const clip = {left:0, top:0, right:innerWidth, bottom:innerHeight};
  for (let el: Element | null = parent; el && el !== document.body; el = el.parentElement) {
    const style = getComputedStyle(el);
    if (el === parent && (style.visibility !== 'visible' || style.userSelect === 'none')) return;
    if (style.display === 'inline' || style.display === 'contents' ||
        (style.overflowX === 'visible' && style.overflowY === 'visible')) continue;
    const rect = el.getBoundingClientRect();
    if (style.overflowX !== 'visible') {
      clip.left = Math.max(clip.left, rect.left);
      clip.right = Math.min(clip.right, rect.right);
    }
    if (style.overflowY !== 'visible') {
      clip.top = Math.max(clip.top, rect.top);
      clip.bottom = Math.min(clip.bottom, rect.bottom);
    }
  }
  return clip;
}

// A range's union includes whole elements, even empty boxes after the last
// selected word. Walk from the moving end and measure only selected text.
export function webTriggerAnchor(selection: Selection): WebTriggerAnchor | null | undefined {
  if (!selection.rangeCount || selection.isCollapsed) return;
  const range = selection.getRangeAt(0);
  const backward = selection.focusNode === range.startContainer && selection.focusOffset === range.startOffset;
  const edge = backward ? range.startContainer : range.endContainer;
  const offset = backward ? range.startOffset : range.endOffset;
  const walker = document.createTreeWalker(range.commonAncestorContainer, NodeFilter.SHOW_TEXT);
  walker.currentNode = edge;
  if (edge.nodeType !== Node.TEXT_NODE && offset > 0) {
    // Put the walker immediately before the boundary between two children.
    let previous = edge.childNodes[offset - 1]!;
    while (previous.lastChild) previous = previous.lastChild;
    walker.currentNode = previous;
  }
  const step = () => backward ? walker.nextNode() : walker.previousNode();
  let node: Node | null = edge.nodeType === Node.TEXT_NODE ||
    (!backward && walker.currentNode.nodeType === Node.TEXT_NODE) ? walker.currentNode : step();
  const part = document.createRange();
  let measured = false;
  // Keep work bounded even on select-all in a large article.
  for (let i = 0; node && i < 64 && range.intersectsNode(node); i++, node = step()) {
    if (!(node instanceof Text) || !node.parentElement) continue;
    const start = node === range.startContainer ? range.startOffset : 0;
    const end = node === range.endContainer ? range.endOffset : node.length;
    const text = node.substringData(start, end - start);
    const first = text.search(/\S/u);
    if (first === -1) continue;
    part.setStart(node, start + first);
    part.setEnd(node, start + text.trimEnd().length);
    const rects = Array.from(part.getClientRects()).filter(rect => rect.width && rect.height);
    if (!rects.length) continue;
    measured = true;
    const clip = visibleTextBounds(node.parentElement);
    if (!clip) continue;
    if (!backward) rects.reverse();
    for (const rect of rects) {
      const line = {
        left:Math.max(clip.left, rect.left), right:Math.min(clip.right, rect.right),
        top:Math.max(clip.top, rect.top), bottom:Math.min(clip.bottom, rect.bottom),
      };
      if (line.right <= line.left || line.bottom <= line.top) continue;
      // Use the caret to respect inline runs whose direction differs from
      // that of the paragraph. A clipped endpoint can be on another line.
      part.collapse(backward);
      const caret = part.getBoundingClientRect();
      const atLeft = caret.bottom > line.top && caret.top < line.bottom
        ? caret.left < (line.left + line.right) / 2
        : backward !== (getComputedStyle(node.parentElement).direction === 'rtl');
      return {line, atLeft, backward};
    }
  }
  // A scrolled-away selection should not pin a button to the viewport edge.
  // Non-text selections (e.g. rendered symbols) keep their original fallback.
  return measured ? null : undefined;
}
