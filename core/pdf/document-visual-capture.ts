import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { PdfDocumentTranslationPageInput, PdfDocumentTranslationSourceRegion } from './document-translation';
import { captureCanvasRegion, normalizeRegion, mapRegionToCanvas, scaledImageDimensions } from './region-capture';

const CROP_GAP = 12;
const MAX_CROP_PIXELS = 24_000_000;
const MAX_COMBINED_PIXELS = 32_000_000;
type Anchor = PdfDocumentTranslationSourceRegion['sourceAnchor'];

function validAnchor(a: Anchor) {
  return [a.leftRatio, a.topRatio, a.widthRatio, a.heightRatio].every(Number.isFinite) &&
    a.widthRatio > 0 && a.heightRatio > 0;
}
function visualScale(width: number, height: number) {
  return Math.min(2.4, Math.max(1, 1800 / Math.max(width, height, 1)));
}
function cropRect(a: Anchor, width: number, height: number, pixelsWide: number, pixelsHigh: number) {
  const bounds = { left: 0, top: 0, width, height };
  const region = normalizeRegion({ x: a.leftRatio * width, y: a.topRatio * height },
    { x: (a.leftRatio + a.widthRatio) * width, y: (a.topRatio + a.heightRatio) * height }, bounds);
  return mapRegionToCanvas(region, bounds, pixelsWide, pixelsHigh);
}

/** Reserve space before the review images above a reading position are ready.
 * Use the same scale-1 coordinates, pixel rounding and gaps as the real crop.
 * No page render, canvas or document read is needed to lay out the host. */
export function pdfReviewImageSize(
  regions: readonly PdfDocumentTranslationSourceRegion[],
  pages: readonly Pick<PdfDocumentTranslationPageInput, 'pageNumber' | 'pageWidth' | 'pageHeight'>[],
) {
  if (!regions.length || regions.length > 32) return;
  let width = 0, height = (regions.length - 1) * CROP_GAP, pixels = 0;
  for (const { pageNumber, sourceAnchor } of regions) {
    const page = pages.find(p => p.pageNumber === pageNumber);
    if (!page || !validAnchor(sourceAnchor)) return;
    const { pageWidth: w, pageHeight: h } = page;
    if (![w, h].every(n => Number.isFinite(n) && n > 0)) return;
    const scale = visualScale(w, h);
    const { sw, sh } = cropRect(sourceAnchor, w, h, Math.ceil(w * scale), Math.ceil(h * scale));
    pixels += sw * sh;
    if (!sw || !sh || pixels > MAX_CROP_PIXELS) return;
    width = Math.max(width, sw);
    height += sh;
  }
  if (width * height > MAX_COMBINED_PIXELS || Math.min(width, height) < 11 ||
      Math.max(width / height, height / width) > 200) return;
  return scaledImageDimensions(width, height);
}

/** Stitch only owned regions, in reading order, including page-boundary math.
 * Print intent works in hidden/offscreen documents without animation frames. */
export async function capturePdfVisualRegions(pdf: PDFDocumentProxy,
  regions: readonly PdfDocumentTranslationSourceRegion[], options: { maxEdge?: number; maxBytes?: number } = {}) {
  if (!regions.length || regions.length > 32) throw new Error('这个段落没有可靠的视觉定位。');
  const startedAt = performance.now();
  let pageRenderMs = 0;
  const crops: HTMLCanvasElement[] = [];
  const combined = document.createElement('canvas');
  let totalPixels = 0;
  try {
    for (const { pageNumber, sourceAnchor: a } of regions) {
      if (!validAnchor(a)) throw new Error('原文区域无效。');
      const renderStartedAt = performance.now();
      const page = await pdf.getPage(pageNumber);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: visualScale(base.width, base.height) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
      try {
        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) throw new Error('无法生成原文图像。');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvas, canvasContext: ctx, viewport, intent: 'print' }).promise;
        pageRenderMs += performance.now() - renderStartedAt;
        const rect = cropRect(a, base.width, base.height, canvas.width, canvas.height);
        totalPixels += rect.sw * rect.sh;
        if (!rect.sw || !rect.sh || totalPixels > MAX_CROP_PIXELS) throw new Error('原文区域过大或无效。');
        const crop = document.createElement('canvas'); crops.push(crop);
        crop.width = rect.sw; crop.height = rect.sh;
        const cropContext = crop.getContext('2d');
        if (!cropContext) throw new Error('无法生成原文裁剪。');
        cropContext.drawImage(canvas, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, rect.sw, rect.sh);
      } finally { canvas.width = 0; canvas.height = 0; }
    }
    combined.width = Math.max(...crops.map((crop) => crop.width));
    combined.height = crops.reduce((height, crop) => height + crop.height, 0) + (crops.length - 1) * CROP_GAP;
    if (combined.width * combined.height > MAX_COMBINED_PIXELS) throw new Error('合并原文区域过大。');
    const ctx = combined.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('无法合并原文区域。');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, combined.width, combined.height);
    let y = 0;
    for (const crop of crops) { ctx.drawImage(crop, 0, y); y += crop.height + CROP_GAP; }
    const bounds = { left: 0, top: 0, width: combined.width, height: combined.height };
    const capture = await captureCanvasRegion(combined, bounds,
      normalizeRegion({ x: 0, y: 0 }, { x: combined.width, y: combined.height }, bounds), options);
    const captureMs = Math.max(0, performance.now() - startedAt);
    return { imageDataUrl: capture.dataUrl, imageWidth: capture.width, imageHeight: capture.height,
      captureMs, pageRenderMs, cropEncodeMs: Math.max(0, captureMs - pageRenderMs) };
  } finally {
    combined.width = 0; combined.height = 0;
    for (const crop of crops) { crop.width = 0; crop.height = 0; }
  }
}
