import { describe, expect, it } from 'vitest';
import { buildCitationExport } from '../core/content/citation-export';
import {
  dataciteCitationMetadata,
  resolveCitationLookupTarget,
} from '../core/content/citation-metadata';
import { citationDoi, parseArxivCitationId } from '../core/content/excerpt-citation';
import { passageMessages, validPassageInput } from '../core/content/passage-explanation';
import { extractFormulaMathMl } from '../ui/translation-content';

describe('citation export formats, arXiv metadata resolution, formula MathML and passage angles', () => {
  it('formats BibTeX, RIS, APA, and GB/T 7714 citations and normalizes arXiv IDs to DataCite DOIs', () => {
    expect(parseArxivCitationId('arXiv:2312.00752v2')).toBe('2312.00752');
    expect(parseArxivCitationId('https://arxiv.org/pdf/2401.12345v1.pdf')).toBe('2401.12345');
    expect(citationDoi('2312.00752')).toBe('10.48550/arXiv.2312.00752');

    const fields = {
      title: 'Attention Is All You Need',
      authors: 'Vaswani, Ashish\nShazeer, Noam',
      year: '2017',
      doi: '1706.03762',
      url: 'https://arxiv.org/abs/1706.03762',
    };

    const apa = buildCitationExport(fields, 'apa');
    expect(apa).toBe(
      'Vaswani, Ashish, & Shazeer, Noam. (2017). Attention Is All You Need. https://doi.org/10.48550/arXiv.1706.03762\n',
    );

    const gbt = buildCitationExport(fields, 'gbt7714');
    expect(gbt).toBe(
      'Vaswani, Ashish, Shazeer, Noam. Attention Is All You Need[EB/OL]. 2017. DOI: 10.48550/arXiv.1706.03762. https://arxiv.org/abs/1706.03762\n',
    );

    const bib = buildCitationExport(fields, 'bibtex');
    expect(bib).toContain('doi = {10.48550/arXiv.1706.03762}');
  });

  it('routes arXiv / DataCite vs Crossref lookup targets and verifies DataCite responses', () => {
    expect(resolveCitationLookupTarget('2312.00752')).toEqual({
      provider: 'datacite',
      label: 'arXiv / DataCite',
      doi: '10.48550/arXiv.2312.00752',
      originPattern: 'https://api.datacite.org/*',
    });
    expect(resolveCitationLookupTarget('', 'https://arxiv.org/abs/2402.00001')).toEqual({
      provider: 'datacite',
      label: 'arXiv / DataCite',
      doi: '10.48550/arXiv.2402.00001',
      originPattern: 'https://api.datacite.org/*',
    });
    expect(resolveCitationLookupTarget('10.1038/nature14539')?.provider).toBe('crossref');

    const parsed = dataciteCitationMetadata(
      {
        data: {
          attributes: {
            doi: '10.48550/arxiv.2312.00752',
            titles: [{ title: 'Structured Formula Translation' }],
            creators: [
              { familyName: 'Chen', givenName: 'Lin' },
              { name: 'Pi Research Group' },
            ],
            publicationYear: 2026,
          },
        },
      },
      '10.48550/arXiv.2312.00752',
    );
    expect(parsed).toEqual({
      title: 'Structured Formula Translation',
      authors: 'Chen, Lin\nPi Research Group',
      year: '2026',
      doi: '10.48550/arXiv.2312.00752',
      url: 'https://arxiv.org/abs/2312.00752',
    });

    expect(() =>
      dataciteCitationMetadata(
        { data: { attributes: { doi: '10.48550/arXiv.9999.99999' } } },
        '10.48550/arXiv.2312.00752',
      ),
    ).toThrow('不符');
  });

  it('extracts Word-compatible MathML with xmlns and supports preset passage explanation angles', () => {
    const fakeContainer = {
      querySelector: (selector: string) =>
        selector === 'math' ? { outerHTML: '<math><mi>x</mi></math>' } : null,
    } as unknown as ParentNode;
    expect(extractFormulaMathMl(fakeContainer)).toBe(
      '<math xmlns="http://www.w3.org/1998/Math/MathML"><mi>x</mi></math>',
    );

    const base = {
      title: 'Theorem 1',
      sources: [{ originalText: 'Let $x > 0$ be bounded.', translatedText: '设 $x > 0$ 有界。', label: '第 1 页' }],
      terms: [{ source: 'bounded', target: '有界' }],
    };
    expect(validPassageInput(base)).toBe(true);
    expect(validPassageInput({ ...base, angle: 'formula' })).toBe(true);
    expect(validPassageInput({ ...base, angle: 'unknown' })).toBe(false);

    const msgs = passageMessages({ ...base, angle: 'formula' }, 'zh-CN');
    expect(msgs[0]!.content.startsWith('Explain the first passage')).toBe(true);
    expect(msgs[0]!.content).toContain('mathematical symbols');
    expect(JSON.parse(msgs[1]!.content).focus).toBe('formula');
  });
});
