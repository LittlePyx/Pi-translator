import { describe, expect, it } from 'vitest';
import { matchPdfCitationLinks, pdfCitationMentions, type PdfCitationLink } from '../core/pdf/translation-citations';

const regions = [
  { pageNumber: 1, sourceAnchor: { leftRatio: .1, topRatio: .5, widthRatio: .4, heightRatio: .2 } },
  { pageNumber: 2, sourceAnchor: { leftRatio: .55, topRatio: .1, widthRatio: .3, heightRatio: .1 } },
];
const link = (destination: string, x = .23, y = .55, pageNumber = 1): PdfCitationLink =>
  ({ pageNumber, x, y, destination });

describe('translated PDF citations', () => {
  it('keeps punctuation and line breaks outside the link, including full-width punctuation', () => {
    const text = '原文（Lake et al., 2017; Garnelo等人，2016），另见Mnih 与 Gregor（2014）或［3］。';
    expect(pdfCitationMentions(text).map(c => [text.slice(c.start, c.end), c.key])).toEqual([
      ['Lake et al., 2017', 'lake:2017'], ['Garnelo等人，2016', 'garnelo:2016'],
      ['Mnih 与 Gregor（2014）', 'mnih:2014'], ['［3］', '3'],
    ]);
    expect(pdfCitationMentions('Finn et al.\n(2017) and Müller, 2021.').map(c => c.key))
      .toEqual(['finn:2017', 'muller:2021']);
  });

  it('combines split author and year rectangles but never conflates two destinations', () => {
    const results = matchPdfCitationLinks('Lake et al., 2017; Wang et al., 2016; Reed et al., 2017', regions, [
      link('cite.lake2017building'), link('cite.lake2017building', .38),
      link('cite.reed2017few'), link('cite.reed2017different'),
      link('cite.wang2016learning', .7, .15, 2),
    ]);
    expect([...results]).toEqual([['lake:2017', 'cite.lake2017building'], ['wang:2016', 'cite.wang2016learning']]);
  });

  it('rejects the other column, interleaved regions, incorrect years and unrelated annotations', () => {
    expect(matchPdfCitationLinks('Lake et al., 2017', regions, [
      link('cite.lake2017other', .6), link('cite.lake2017other', .3, .55, 2),
      link('cite.lake2017other', .3, .55, 4), link('cite.lake2015human'), link('cite.wang2017other'),
      link('figure.lake2017'), link('lake2017'), link('https://example.org/cite.lake2017'),
    ]).size).toBe(0);
  });

  it('does not infer a link from a year, year suffix, range, command, or missing source', () => {
    expect(pdfCitationMentions('2017; Smith, 2017a; [1-3]; [4, 5]; \\cite{lake2017building}')).toEqual([]);
    expect(matchPdfCitationLinks('No citations in this paragraph.', regions, [link('cite.lake2017building')]).size).toBe(0);
    expect(matchPdfCitationLinks('Lake et al., 2017', [], [link('cite.lake2017building')]).size).toBe(0);
  });

  it('requires an exact numbered destination and never assigns numbers in reading order', () => {
    const results = matchPdfCitationLinks('See [8], [9] and [2].', regions, [
      link('bib:8'), link('cite.2'), link('figure.9'), link('cite.kingma2014semi'),
    ]);
    expect([...results]).toEqual([['8', 'bib:8'], ['2', 'cite.2']]);
  });
});
