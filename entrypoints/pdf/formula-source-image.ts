import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { PdfDocumentTranslationPageInput, PdfDocumentTranslationSourceRegion } from '../../core/pdf/document-translation';
import { capturePdfVisualRegions, pdfReviewImageSize } from '../../core/pdf/document-visual-capture';
import { printedBodyBounds, type PrintedEquation } from '../../core/pdf/formula-source-preview';

// Long papers may contain hundreds of formulas. Only render visible source
// images, one at a time. Detaching a paragraph drops its pending work.
let rendering = Promise.resolve();
const visible = new IntersectionObserver(entries => {
  for (const event of entries) {
    const host = event.target as FormulaSourceImage;
    host.inView = event.isIntersecting;
    if (!host.inView || host.scheduled) continue;
    host.scheduled = true;
    rendering = rendering.then(async () => {
      host.scheduled = false;
      if (!host.isConnected || !host.inView || !host.load) return;
      visible.unobserve(host);
      const load = host.load;
      host.load = undefined;
      await load();
    }).catch(() => host.remove());
  }
}, {rootMargin:'150px 0px'});

class FormulaSourceImage extends HTMLElement {
  inView = false;
  scheduled = false;
  load: (() => Promise<void>) | undefined;
  connectedCallback() { if (this.load) visible.observe(this); }
  disconnectedCallback() { visible.unobserve(this); this.inView = false; }
}
customElements.define('pi-formula-source', FormulaSourceImage);

export function addFormulaSourceImage(
  host: HTMLElement, pdf: PDFDocumentProxy, regions: readonly PdfDocumentTranslationSourceRegion[],
  pages: readonly PdfDocumentTranslationPageInput[], alt: string, current: () => boolean,
  onReady?: (preview: HTMLElement, image: HTMLImageElement) => void,
) {
  const size = pdfReviewImageSize(regions, pages);
  if (!size) return;
  const preview = new FormulaSourceImage();
  preview.style.aspectRatio = size.width + ' / ' + size.height;
  preview.style.maxWidth = size.width + 'px';
  preview.load = async () => {
    if (!current()) { preview.remove(); return; }
    const capture = await capturePdfVisualRegions(pdf, regions);
    if (!preview.isConnected || !current()) return;
    const image = new Image(capture.imageWidth, capture.imageHeight);
    image.alt = alt;
    image.src = capture.imageDataUrl;
    await image.decode();
    if (!preview.isConnected || !current()) return;
    preview.replaceChildren(image);
    onReady?.(preview, image);
  };
  host.append(preview);
}

/** Keep the PDF pixels for the expression, never typeset an uncertain guess.
 * Only the independently verified printed number can be set as normal text. */
export function alignPrintedEquation(preview: HTMLElement, image: HTMLImageElement, row: PrintedEquation) {
  const width = image.naturalWidth, height = image.naturalHeight;
  if (!row.printedLabel || !width || !height || width*height > 500_000 ||
      row.sourceAnchor.heightRatio > row.printedLabel.heightRatio * 2.4) return;
  const canvas = document.createElement('canvas');
  try {
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.drawImage(image,0,0);
    const bounds = printedBodyBounds(row,width,height,context.getImageData(0,0,width,height).data);
    if (!bounds) return;
    const body = document.createElement('span');
    body.className = 'pdf-printed-body';
    body.style.width = bounds.width / bounds.em + 'em';
    body.style.aspectRatio = bounds.width + ' / ' + height;
    image.style.width = (100*width/bounds.width) + '%';
    image.style.left = (-100*bounds.start/bounds.width) + '%';
    body.append(image);
    const tag = document.createElement('span');
    tag.className = 'pdf-printed-number';
    tag.textContent = '(' + row.number + ')';
    preview.removeAttribute('style');
    preview.className = 'pdf-printed-equation';
    preview.replaceChildren(body,tag);
    return bounds.width / bounds.em;
  } catch {
    // The complete, decoded original remains available when pixel reads fail.
    return;
  } finally {
    canvas.width = canvas.height = 0;
  }
}
