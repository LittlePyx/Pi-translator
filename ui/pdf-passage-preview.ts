import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { PassageRegion } from '../core/pdf/passage-context';
import { rotatePdfViewRect, type PdfViewRotation } from '../core/pdf/reader-view';
import { t } from '../core/i18n/ui-language';

/** Paint only the selected original region. No encoding or image URL, and no
 * connection to the vision/translation pipeline. The caller owns its lifetime. */
export async function renderPdfPassagePreview(
  pdf: PDFDocumentProxy, region: PassageRegion,
  rotation: PdfViewRotation, signal: AbortSignal,
): Promise<HTMLDivElement> {
  const page = await pdf.getPage(region.pageNumber);
  signal.throwIfAborted();
  const box = rotatePdfViewRect(region.sourceAnchor, rotation);
  const base = page.getViewport({ scale: 1, rotation: (page.rotate + rotation) % 360 });
  const width = base.width * box.widthRatio, height = base.height * box.heightRatio;
  if (![width, height, box.leftRatio, box.topRatio].every(Number.isFinite) || width <= 0 || height <= 0) {
    throw new Error('原文区域无效。');
  }
  const scale = Math.min(4, 1250 / width, 1500 / height, 5500 / Math.max(base.width, base.height));
  const viewport = page.getViewport({ scale, rotation: base.rotation });
  const pad = region.emphasis ? 0 : Math.round(scale);
  const left = Math.max(0, Math.floor(box.leftRatio * viewport.width) - pad);
  const top = Math.max(0, Math.floor(box.topRatio * viewport.height) - pad);
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * scale) + 2 * pad;
  canvas.height = Math.ceil(height * scale) + 2 * pad;
  canvas.ariaLabel = t('原 PDF 页面预览');
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('无法创建来源预览。');
  const task = page.render({ canvas, canvasContext: context, viewport, transform: [1, 0, 0, 1, -left, -top] });
  const cancel = () => task.cancel();
  signal.addEventListener('abort', cancel, { once: true });
  try {
    await task.promise;
    signal.throwIfAborted();
    const image = document.createElement('div');
    image.className = 'passage-original-region';
    image.append(canvas);
    if (region.emphasis) {
      const row = rotatePdfViewRect(region.emphasis, rotation);
      const band = document.createElement('span');
      band.className = 'passage-equation-row';
      band.ariaHidden = 'true';
      band.style.left = (row.leftRatio * viewport.width - left) / canvas.width * 100 + '%';
      band.style.top = (row.topRatio * viewport.height - top) / canvas.height * 100 + '%';
      band.style.width = row.widthRatio * viewport.width / canvas.width * 100 + '%';
      band.style.height = row.heightRatio * viewport.height / canvas.height * 100 + '%';
      image.append(band);
    }
    return image;
  } catch (error) {
    canvas.width = canvas.height = 0;
    throw error;
  } finally {
    signal.removeEventListener('abort', cancel);
  }
}
