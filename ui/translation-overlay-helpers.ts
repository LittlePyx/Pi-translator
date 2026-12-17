import type { ViewportRect } from '../core/selection/types';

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
