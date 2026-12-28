import type { ViewportRect } from '../core/selection/types';
import type { WebTriggerAnchor } from '../core/selection/web-trigger-anchor';

export interface OverlayPosition {
  left: number;
  top: number;
}

export interface OverlayViewportBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export function createMarkerIcon(): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 20 20');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute(
    'd',
    'M6.1 13.2 12.9 6.4l2.7 2.7-6.8 6.8H6.1v-2.7Zm5.8-7.8 1.3-1.3a1.2 1.2 0 0 1 1.7 0L17.9 7a1.2 1.2 0 0 1 0 1.7L16.6 10l-4.7-4.6ZM3 17h14',
  );
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '1.6');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  svg.append(path);
  return svg;
}

export function createSpeakerIcon(): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 20 20');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute(
    'd',
    'M4 8h3l4-3v10l-4-3H4V8Zm10-1.5c1.1.9 1.7 2 1.7 3.5s-.6 2.6-1.7 3.5M12.8 8c.6.5.9 1.2.9 2s-.3 1.5-.9 2',
  );
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '1.5');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  svg.append(path);
  return svg;
}

export function constrainOverlayPosition(
  left: number,
  top: number,
  width: number,
  height: number,
  bounds: OverlayViewportBounds,
): OverlayPosition {
  return {
    left: Math.min(Math.max(bounds.left, left), Math.max(bounds.left, bounds.right - width)),
    top: Math.min(Math.max(bounds.top, top), Math.max(bounds.top, bounds.bottom - height)),
  };
}

export function computeOverlayPlacement(
  rect: ViewportRect,
  width: number,
  height: number,
  bounds: OverlayViewportBounds,
  gap = 8,
): OverlayPosition {
  const above = Math.max(0, rect.top - gap - bounds.top);
  const below = Math.max(0, bounds.bottom - rect.bottom - gap);
  const top = below >= height || below >= above ? rect.bottom + gap : rect.top - height - gap;
  return constrainOverlayPosition(rect.right - width, top, width, height, bounds);
}

// A caret hit in blank space may snap to a distant character. Only count
// glyphs that really intersect the button, not the paragraph's full width.
function triggerObstruction(box: ViewportRect): number {
  const probe = document.createRange();
  let text = false;
  for (const x of [box.left + 4, (box.left + box.right) / 2, box.right - 4]) {
    for (const y of [(box.top + box.bottom) / 2, box.top + 4, box.bottom - 4]) {
      const hit = document.elementFromPoint(x, y);
      if (hit?.closest('button, a[href], input, textarea, select, [role="button"], [role="toolbar"], [role="menu"], img, video, canvas, svg, pre')) return 2;
      if (text) continue;
      const caret = document.caretRangeFromPoint?.(x, y);
      const node = caret?.startContainer;
      if (!caret || !(node instanceof Text)) continue;
      probe.setStart(node, Math.max(0, caret.startOffset - 1));
      probe.setEnd(node, Math.min(node.length, caret.startOffset + 1));
      text = Array.from(probe.getClientRects()).some(rect => rect.left < box.right && rect.right > box.left &&
        rect.top < box.bottom && rect.bottom > box.top);
    }
  }
  return text ? 1 : 0;
}

export function webTriggerPlacement(
  {line, atLeft, backward}: WebTriggerAnchor, width: number, height: number,
  bounds: OverlayViewportBounds, obstruction = triggerObstruction,
): OverlayPosition {
  const gap = 7;
  const x = atLeft ? line.left : line.right;
  const constrain = (left: number, top: number) => constrainOverlayPosition(left, top, width, height, bounds);
  const side = constrain(atLeft ? x - gap - width : x + gap, (line.top + line.bottom - height) / 2);
  const above = constrain(x - width / 2, line.top - height - gap);
  const below = constrain(x - width / 2, line.bottom + gap);
  // Wrapped selections can leave just the corner of the button on the
  // adjacent line. Try shifting it away from the rest of the selection.
  const aligned = constrain(side.left, backward ? line.bottom - height : line.top);
  const vertical = backward ? [above, below] : [below, above];
  let best = vertical[0]!;
  let score = Infinity;
  for (const pos of [side, aligned, ...vertical]) {
    const box = {...pos, right:pos.left + width, bottom:pos.top + height};
    if (box.left < line.right + 3 && box.right > line.left - 3 &&
        box.top < line.bottom + 3 && box.bottom > line.top - 3) continue;
    const cost = obstruction(box);
    if (!cost) return pos;
    // If every nearby spot is occupied, leave the current line readable.
    const rank = cost * 2 + Number(pos === side || pos === aligned);
    if (rank < score) { score = rank; best = pos; }
  }
  return best;
}
