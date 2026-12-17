import { describe, expect, it } from 'vitest';
import {
  pdfDestinationTopCoordinate,
  resolvePdfLinkDestination,
  safePdfExternalUrl,
  safePdfLinkAnnotation,
  safePdfLinkAnnotations,
} from '../core/pdf/link-annotations';

const LINK_TYPE = 2;

function link(data: Record<string, unknown>) {
  return {
    annotationType: LINK_TYPE,
    id: 'link-1',
    rect: [10, 20, 110, 40],
    ...data,
  };
}

describe('Pi PDF safe link annotations', () => {
  it('allows credential-free HTTP links and resolves relative links only for online PDFs', () => {
    expect(safePdfExternalUrl('/paper/2', 'https://example.com/files/source.pdf'))
      .toBe('https://example.com/paper/2');
    expect(safePdfExternalUrl('/paper/2', 'file:///private/source.pdf')).toBeUndefined();
    expect(safePdfExternalUrl('https://user:secret@example.com/paper')).toBeUndefined();
  });

  it('rejects script, data, file, attachment, and unsupported named actions', () => {
    expect(safePdfLinkAnnotation(link({ unsafeUrl: 'javascript:alert(1)' }), LINK_TYPE))
      .toBeUndefined();
    expect(safePdfLinkAnnotation(link({ url: 'data:text/html,unsafe' }), LINK_TYPE))
      .toBeUndefined();
    expect(safePdfLinkAnnotation(link({ url: 'file:///private/paper.pdf' }), LINK_TYPE))
      .toBeUndefined();
    expect(safePdfLinkAnnotation(link({ attachment: { filename: 'payload.exe' } }), LINK_TYPE))
      .toBeUndefined();
    expect(safePdfLinkAnnotation(link({
      url: 'http://payload.exe/',
      unsafeUrl: 'payload.exe',
    }), LINK_TYPE)).toBeUndefined();
    expect(safePdfLinkAnnotation(link({ action: 'GoBack' }), LINK_TYPE)).toBeUndefined();
  });

  it('keeps internal destinations and safe page actions while rejecting malformed rectangles', () => {
    expect(safePdfLinkAnnotation(link({ dest: 'methods' }), LINK_TYPE)?.action)
      .toEqual({ kind: 'destination', destination: 'methods' });
    expect(safePdfLinkAnnotation(link({ action: 'NextPage' }), LINK_TYPE)?.action)
      .toEqual({ kind: 'named', action: 'NextPage' });
    expect(safePdfLinkAnnotation({ ...link({ dest: 'methods' }), rect: [0, 0, 0, 20] }, LINK_TYPE))
      .toBeUndefined();
  });

  it('keeps the actual destination column and rotates the point with the PDF', async () => {
    const pdf = {
      numPages: 2,
      getDestination: async () => [1, { name: 'FitH' }, 620],
      getPage: async () => ({
        rotate: 0,
        getViewport: ({ rotation }: { rotation: number }) => rotation === 90
          ? { width: 800, height: 600, convertToViewportPoint: (x: number, y: number) => [y, x] }
          : { width: 600, height: 800, convertToViewportPoint: (x: number, y: number) => [x, 800 - y] },
      }),
    } as unknown as Parameters<typeof resolvePdfLinkDestination>[0];
    for (const destination of [[1, { name: 'XYZ' }, 330, 620, null], [1, { name: 'FitR' }, 330, 390, 500, 620]]) {
      await expect(resolvePdfLinkDestination(pdf, destination)).resolves.toMatchObject({
        pageNumber: 2, ratio: 180 / 800, leftRatio: 330 / 600,
      });
      await expect(resolvePdfLinkDestination(pdf, destination, 90)).resolves.toMatchObject({
        pageNumber: 2, ratio: 330 / 600, leftRatio: 620 / 800,
      });
    }
    const byName = await resolvePdfLinkDestination(pdf, 'cite.lake2017building');
    expect(byName).toMatchObject({ pageNumber: 2, ratio: 180 / 800, citationHint: 'lake' });
    expect(byName).not.toHaveProperty('leftRatio');
    expect(await resolvePdfLinkDestination(pdf, [1, { name: 'XYZ' }, null, 620, null]))
      .not.toHaveProperty('leftRatio');
  });

  it('bounds pathological pages and extracts supported destination top coordinates', () => {
    const annotations = Array.from({ length: 520 }, (_, index) => link({
      id: `link-${index}`,
      dest: [index, { name: 'Fit' }],
    }));
    expect(safePdfLinkAnnotations(annotations, LINK_TYPE)).toHaveLength(500);
    expect(pdfDestinationTopCoordinate([0, { name: 'XYZ' }, 10, 640, null])).toBe(640);
    expect(pdfDestinationTopCoordinate([0, { name: 'FitH' }, 700])).toBe(700);
    expect(pdfDestinationTopCoordinate([0, { name: 'FitR' }, 10, 20, 30, 740])).toBe(740);
    expect(pdfDestinationTopCoordinate([0, { name: 'Fit' }])).toBeUndefined();
  });
});
