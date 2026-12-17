import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { msg } from '../i18n/ui-language';

export type PdfLinkDestination = string | unknown[];

export interface ResolvedPdfLinkDestination {
  pageNumber: number;
  ratio: number;
  leftRatio?: number;
  /** Local-only prefix of a named citation, used to disambiguate FitH links. */
  citationHint?: string;
  destinationLabel: string;
}

export type SafePdfLinkAction =
  | { kind: 'external'; url: string }
  | { kind: 'destination'; destination: PdfLinkDestination }
  | { kind: 'named'; action: SafePdfNamedAction };

export interface SafePdfLinkAnnotation {
  id: string;
  rect: [number, number, number, number];
  action: SafePdfLinkAction;
}

export type SafePdfNamedAction = 'FirstPage' | 'LastPage' | 'NextPage' | 'PrevPage';

const SAFE_NAMED_ACTIONS = new Set<SafePdfNamedAction>([
  'FirstPage',
  'LastPage',
  'NextPage',
  'PrevPage',
]);

function finiteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function normalizedRect(value: unknown): [number, number, number, number] | undefined {
  if (!Array.isArray(value) || value.length !== 4 || !value.every(finiteNumber)) return undefined;
  const [x1, y1, x2, y2] = value as [number, number, number, number];
  if (x1 === x2 || y1 === y2) return undefined;
  return [x1, y1, x2, y2];
}

export function safePdfExternalUrl(
  value: unknown,
  sourceUrl?: string,
): string | undefined {
  if (typeof value !== 'string' || !value.trim() || value.length > 4_096) return undefined;
  try {
    const base = sourceUrl && /^https?:/iu.test(sourceUrl) ? sourceUrl : undefined;
    const url = new URL(value, base);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
      return undefined;
    }
    return url.href;
  } catch {
    return undefined;
  }
}

function normalizedDestination(value: unknown): PdfLinkDestination | undefined {
  if (typeof value === 'string') return value.trim() ? value : undefined;
  return Array.isArray(value) && value.length ? value : undefined;
}

export function safePdfLinkAnnotation(
  value: unknown,
  linkAnnotationType: number,
  sourceUrl?: string,
): SafePdfLinkAnnotation | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const annotation = value as Record<string, unknown>;
  if (annotation.annotationType !== linkAnnotationType) return undefined;
  const rect = normalizedRect(annotation.rect);
  if (!rect) return undefined;

  const rawExternalUrl = typeof annotation.url === 'string' && annotation.url
    ? annotation.url
    : annotation.unsafeUrl;
  if (rawExternalUrl !== undefined) {
    // PDF.js also exposes Launch/GoToR file targets through `unsafeUrl` after
    // recovering a guessed absolute URL. Only an explicitly authored HTTP(S)
    // target is accepted here, so a local filename cannot turn into a link.
    if (
      typeof annotation.unsafeUrl === 'string' &&
      !/^https?:\/\//iu.test(annotation.unsafeUrl.trim())
    ) return undefined;
    const url = safePdfExternalUrl(rawExternalUrl, sourceUrl);
    if (!url) return undefined;
    return {
      id: typeof annotation.id === 'string' ? annotation.id.slice(0, 160) : crypto.randomUUID(),
      rect,
      action: { kind: 'external', url },
    };
  }

  const destination = normalizedDestination(annotation.dest);
  if (destination) {
    return {
      id: typeof annotation.id === 'string' ? annotation.id.slice(0, 160) : crypto.randomUUID(),
      rect,
      action: { kind: 'destination', destination },
    };
  }

  const namedAction = annotation.action;
  if (typeof namedAction !== 'string' || !SAFE_NAMED_ACTIONS.has(namedAction as SafePdfNamedAction)) {
    return undefined;
  }
  return {
    id: typeof annotation.id === 'string' ? annotation.id.slice(0, 160) : crypto.randomUUID(),
    rect,
    action: { kind: 'named', action: namedAction as SafePdfNamedAction },
  };
}

export function safePdfLinkAnnotations(
  annotations: readonly unknown[],
  linkAnnotationType: number,
  sourceUrl?: string,
  limit = 500,
): SafePdfLinkAnnotation[] {
  const safeLimit = Math.max(1, Math.round(limit));
  const links: SafePdfLinkAnnotation[] = [];
  for (const annotation of annotations) {
    const link = safePdfLinkAnnotation(annotation, linkAnnotationType, sourceUrl);
    if (link) links.push(link);
    if (links.length >= safeLimit) break;
  }
  return links;
}

export function pdfDestinationTopCoordinate(destination: readonly unknown[]): number | undefined {
  const mode = destination[1];
  const name = mode && typeof mode === 'object' && 'name' in mode
    ? (mode as { name?: unknown }).name
    : undefined;
  const candidate = name === 'XYZ'
    ? destination[3]
    : ['FitH', 'FitBH'].includes(String(name))
      ? destination[2]
      : name === 'FitR'
        ? destination[5]
        : undefined;
  return finiteNumber(candidate) ? candidate : undefined;
}

function clampUnit(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

export async function resolvePdfLinkDestination(
  pdf: PDFDocumentProxy,
  destination: string | unknown[],
  viewRotation = 0,
): Promise<ResolvedPdfLinkDestination | undefined> {
  const explicit =
    typeof destination === 'string' ? await pdf.getDestination(destination) : destination;
  if (!Array.isArray(explicit) || !explicit.length) return undefined;
  const reference = explicit[0];
  let pageNumber: number | undefined;
  if (typeof reference === 'number' && Number.isInteger(reference)) {
    pageNumber = reference + 1;
  } else if (reference && typeof reference === 'object' && 'num' in reference) {
    const ref = reference as Parameters<PDFDocumentProxy['getPageIndex']>[0];
    pageNumber = pdf.cachedPageNumber(ref) ?? undefined;
    pageNumber ??= await pdf.getPageIndex(ref).then((pageIndex) => pageIndex + 1);
  }
  if (!pageNumber || pageNumber < 1 || pageNumber > pdf.numPages) return undefined;
  const top = pdfDestinationTopCoordinate(explicit);
  let ratio = 0;
  let leftRatio: number | undefined;
  if (top !== undefined) {
    const page = await pdf.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 1, rotation: (page.rotate + viewRotation) % 360 });
    const mode = (explicit[1] as { name?: string } | undefined)?.name;
    const left = (mode === 'XYZ' || mode === 'FitR') && finiteNumber(explicit[2]) ? explicit[2] : undefined;
    const point = viewport.convertToViewportPoint(left ?? 0, top);
    if (left !== undefined && finiteNumber(point[0]) && viewport.width > 0) {
      leftRatio = clampUnit(point[0] / viewport.width, 0, 1);
    }
    const viewportY = Number(point[1]);
    if (Number.isFinite(viewportY) && viewport.height > 0) {
      ratio = clampUnit(viewportY / viewport.height, 0, 1);
    }
  }
  const citationHint = typeof destination === 'string'
    ? /^(?:cite|bib)[.:]([\p{L}]{3,40})(?=[0-9._:-]|$)/iu.exec(destination)?.[1]?.toLowerCase()
    : undefined;
  return {
    pageNumber, ratio, destinationLabel: msg`第 ${pageNumber} 页`,
    ...(leftRatio !== undefined ? { leftRatio } : {}),
    ...(citationHint ? { citationHint } : {}),
  };
}

export function namedPdfLinkDestination(
  action: SafePdfNamedAction,
  sourcePageNumber: number,
  totalPages: number,
): ResolvedPdfLinkDestination | undefined {
  if (!totalPages) return undefined;
  const pageNumber =
    action === 'FirstPage'
      ? 1
      : action === 'LastPage'
        ? totalPages
        : action === 'NextPage'
          ? Math.min(totalPages, sourcePageNumber + 1)
          : Math.max(1, sourcePageNumber - 1);
  return { pageNumber, ratio: 0, destinationLabel: msg`第 ${pageNumber} 页` };
}

export function positionedPdfLinkRect(
  rect: [number, number, number, number],
  viewport: ReturnType<PDFPageProxy['getViewport']>,
): { left: number; top: number; width: number; height: number } | undefined {
  const converted = viewport.convertToViewportRectangle(rect).map(Number);
  if (converted.length !== 4 || converted.some((value) => !Number.isFinite(value))) {
    return undefined;
  }
  const left = clampUnit(Math.min(converted[0]!, converted[2]!), 0, viewport.width);
  const right = clampUnit(Math.max(converted[0]!, converted[2]!), 0, viewport.width);
  const top = clampUnit(Math.min(converted[1]!, converted[3]!), 0, viewport.height);
  const bottom = clampUnit(Math.max(converted[1]!, converted[3]!), 0, viewport.height);
  if (right - left < 1 || bottom - top < 1) return undefined;
  return { left, top, width: right - left, height: bottom - top };
}

export async function resolvedPdfLinkAction(
  pdf: PDFDocumentProxy,
  action: SafePdfLinkAction,
  sourcePageNumber: number,
  viewRotation = 0,
): Promise<
  | { kind: 'external'; url: string }
  | { kind: 'internal'; target: ResolvedPdfLinkDestination }
  | undefined
> {
  if (action.kind === 'external') return action;
  if (action.kind === 'named') {
    const target = namedPdfLinkDestination(action.action, sourcePageNumber, pdf.numPages);
    return target ? { kind: 'internal', target } : undefined;
  }
  const target = await resolvePdfLinkDestination(pdf, action.destination, viewRotation).catch(
    () => undefined,
  );
  return target ? { kind: 'internal', target } : undefined;
}
