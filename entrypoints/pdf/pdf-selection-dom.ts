import {
  resolvePdfTextSelectionSnap,
  type PdfTextSelectionSnap,
} from '../../core/pdf/text-selection-snap';

export interface PdfTextSelectionGesture {
  startX: number;
  startY: number;
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum);
}

export function closestTextLayer(node: Node | null): HTMLElement | undefined {
  const element = node instanceof Element ? node : node?.parentElement;
  return element?.closest<HTMLElement>('.textLayer') ?? undefined;
}

export function boundaryTextNode(
  container: Node,
  offset: number,
  edge: 'start' | 'end',
): { node: Text; offset: number } | undefined {
  if (container instanceof Text) {
    return { node: container, offset: clamp(offset, 0, container.data.length) };
  }
  const children = [...container.childNodes];
  const candidate = edge === 'start'
    ? children[Math.min(offset, children.length - 1)]
    : children[Math.max(0, Math.min(offset - 1, children.length - 1))];
  if (!candidate) return undefined;
  if (candidate instanceof Text) {
    return { node: candidate, offset: edge === 'start' ? 0 : candidate.data.length };
  }
  const walker = document.createTreeWalker(candidate, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  let current = walker.nextNode();
  while (current) {
    textNodes.push(current as Text);
    current = walker.nextNode();
  }
  const node = edge === 'start' ? textNodes[0] : textNodes.at(-1);
  if (!node) return undefined;
  return { node, offset: edge === 'start' ? 0 : node.data.length };
}

export function snapPdfSelectionSmartlyInDom(
  options: {
    gesture?: PdfTextSelectionGesture | undefined;
    gestureEndX?: number | undefined;
    gestureEndY?: number | undefined;
    allowExplicitCrossColumn: boolean;
  },
): PdfTextSelectionSnap | undefined {
  const { gesture, gestureEndX, gestureEndY, allowExplicitCrossColumn } = options;
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount !== 1) return;
  const range = selection.getRangeAt(0);
  const start = boundaryTextNode(range.startContainer, range.startOffset, 'start');
  const end = boundaryTextNode(range.endContainer, range.endOffset, 'end');
  if (!start || !end) return;
  const startLayer = closestTextLayer(start.node);
  if (!startLayer || startLayer !== closestTextLayer(end.node)) return;
  const layerBounds = startLayer.getBoundingClientRect();
  const nodes: Text[] = [];
  const items = [...startLayer.querySelectorAll<HTMLElement>('span')]
    .flatMap((span) => {
      const bounds = span.getBoundingClientRect();
      const textNodes: Text[] = [];
      const walker = document.createTreeWalker(span, NodeFilter.SHOW_TEXT);
      let current = walker.nextNode();
      while (current) {
        const text = current as Text;
        if (text.data) textNodes.push(text);
        current = walker.nextNode();
      }
      return textNodes.map((node) => {
        nodes.push(node);
        return {
          text: node.data,
          left: bounds.left - layerBounds.left,
          top: bounds.top - layerBounds.top,
          right: bounds.right - layerBounds.left,
          bottom: bounds.bottom - layerBounds.top,
        };
      });
    });
  const startIndex = nodes.indexOf(start.node);
  const endIndex = nodes.indexOf(end.node);
  if (startIndex < 0 || endIndex < 0) return;
  const resolved = resolvePdfTextSelectionSnap(items, {
    startIndex,
    startOffset: start.offset,
    endIndex,
    endOffset: end.offset,
    pageWidth: layerBounds.width,
    pageHeight: layerBounds.height,
    ...(gesture ? { gestureStartX: gesture.startX - layerBounds.left } : {}),
    ...(gesture ? { gestureStartY: gesture.startY - layerBounds.top } : {}),
    ...(gestureEndX !== undefined ? { gestureEndX: gestureEndX - layerBounds.left } : {}),
    ...(gestureEndY !== undefined ? { gestureEndY: gestureEndY - layerBounds.top } : {}),
    allowExplicitCrossColumn,
  });
  if (!resolved) return;
  const startNode = nodes[resolved.startIndex];
  const endNode = nodes[resolved.endIndex];
  if (!startNode || !endNode) return;
  const snapped = document.createRange();
  try {
    snapped.setStart(startNode, resolved.startOffset);
    snapped.setEnd(endNode, resolved.endOffset);
  } catch {
    return;
  }
  if (!snapped.toString().trim()) return;
  selection.removeAllRanges();
  selection.addRange(snapped);
  requestAnimationFrame(() => {
    const endOfContent = startLayer.querySelector<HTMLElement>('.endOfContent');
    if (endOfContent) {
      startLayer.append(endOfContent);
      endOfContent.style.removeProperty('width');
      endOfContent.style.removeProperty('height');
    }
    startLayer.classList.remove('selecting');
  });
  return resolved;
}

export function compactSelectionGestureText(value: string): string {
  return value.replaceAll(/\s+/gu, ' ').trim();
}
