import { describe, expect, it, vi } from 'vitest';
import {
  detectAcademicPaperPlatform,
  enhanceAcademicPaperLinks,
  resolveAcademicPaperPdfTarget,
} from '../core/content/academic-paper-links';
import {
  isLikelyPdfDocumentUrl,
  isLikelyPdfUrl,
  resolveAcademicPdfInput,
} from '../core/pdf/source';

interface FakeNode {
  tagName: string;
  id: string;
  type: string;
  textContent: string;
  title: string;
  dataset: Record<string, string>;
  attributes: Map<string, string>;
  classes: Set<string>;
  children: FakeNode[];
  parentElement: FakeNode | null;
  listeners: Map<string, Array<(event: { preventDefault(): void; stopPropagation(): void }) => void>>;
  setAttribute(name: string, value: string): void;
  getAttribute(name: string): string | null;
  closest(selector: string): FakeNode | null;
  append(...nodes: FakeNode[]): void;
  after(node: FakeNode): void;
  remove(): void;
  addEventListener(type: string, listener: (event: { preventDefault(): void; stopPropagation(): void }) => void): void;
  click(): void;
}

function createFakeElement(tagName: string): FakeNode {
  const attributes = new Map<string, string>();
  const classes = new Set<string>();
  const dataset: Record<string, string> = new Proxy<Record<string, string>>({}, {
    set(target, prop, value) {
      if (typeof prop === 'string') {
        const str = String(value);
        target[prop] = str;
        const kebab = `data-${prop.replace(/[A-Z]/gu, (m) => `-${m.toLowerCase()}`)}`;
        attributes.set(kebab, str);
      }
      return true;
    },
    get(target, prop) {
      return typeof prop === 'string' ? target[prop] : undefined;
    },
  });
  const node: FakeNode = {
    tagName: tagName.toLowerCase(),
    id: '',
    type: '',
    textContent: '',
    title: '',
    dataset,
    attributes,
    classes,
    children: [],
    parentElement: null,
    listeners: new Map(),
    setAttribute(name: string, value: string) {
      attributes.set(name, value);
      if (name === 'id') node.id = value;
      if (name === 'class') {
        classes.clear();
        for (const token of value.split(/\s+/u).filter(Boolean)) classes.add(token);
      }
      if (name.startsWith('data-')) {
        const camel = name.slice(5).replace(/-([a-z])/gu, (_, c: string) => c.toUpperCase());
        (dataset as Record<string, string>)[camel] = value;
      }
    },
    getAttribute(name: string) {
      return attributes.get(name) ?? null;
    },
    closest(selector: string) {
      let current: FakeNode | null = node;
      while (current) {
        if (current.tagName === selector.toLowerCase()) return current;
        current = current.parentElement;
      }
      return null;
    },
    append(...nodes: FakeNode[]) {
      for (const child of nodes) {
        child.parentElement = node;
        node.children.push(child);
      }
    },
    after(sibling: FakeNode) {
      if (!node.parentElement) return;
      const idx = node.parentElement.children.indexOf(node);
      sibling.parentElement = node.parentElement;
      node.parentElement.children.splice(idx + 1, 0, sibling);
    },
    remove() {
      if (!node.parentElement) return;
      const idx = node.parentElement.children.indexOf(node);
      if (idx >= 0) node.parentElement.children.splice(idx, 1);
      node.parentElement = null;
    },
    addEventListener(type, listener) {
      const list = node.listeners.get(type) ?? [];
      list.push(listener);
      node.listeners.set(type, list);
    },
    click() {
      for (const listener of node.listeners.get('click') ?? []) {
        listener({ preventDefault() {}, stopPropagation() {} });
      }
    },
  };
  return node;
}

function matchesSingleSelector(node: FakeNode, selector: string): boolean {
  if (selector === 'meta[name="citation_pdf_url"]') {
    return node.tagName === 'meta' && node.getAttribute('name') === 'citation_pdf_url';
  }
  if (selector === 'a[href*="/pdf?"]') {
    return node.tagName === 'a' && Boolean(node.getAttribute('href')?.includes('/pdf?'));
  }
  if (selector === 'a[href]') {
    return node.tagName === 'a' && node.attributes.has('href');
  }
  if (selector === 'a.download-pdf[href]') {
    return node.tagName === 'a' && node.classes.has('download-pdf') && node.attributes.has('href');
  }
  if (selector === 'a.citation_pdf_url[href]') {
    return node.tagName === 'a' && node.classes.has('citation_pdf_url') && node.attributes.has('href');
  }
  if (selector === 'button[data-pi-academic-pdf-entry]') {
    return node.tagName === 'button' && node.attributes.has('data-pi-academic-pdf-entry');
  }
  const platformButtonMatch = /^button\[data-pi-academic-pdf-entry="([a-z]+)"\]$/u.exec(selector);
  if (platformButtonMatch) {
    return (
      node.tagName === 'button' &&
      node.getAttribute('data-pi-academic-pdf-entry') === platformButtonMatch[1]
    );
  }
  if (selector === '[data-pi-academic-pdf-item]') {
    return node.attributes.has('data-pi-academic-pdf-item');
  }
  if (selector === '[data-pi-academic-pdf-entry]') {
    return node.attributes.has('data-pi-academic-pdf-entry');
  }
  return false;
}

function createFakeDocument(setup: (root: FakeNode, create: typeof createFakeElement) => void): Document {
  const documentElement = createFakeElement('html');
  const head = createFakeElement('head');
  const body = createFakeElement('body');
  documentElement.append(head, body);
  setup(body, createFakeElement);

  const walk = (root: FakeNode): FakeNode[] => [
    root,
    ...root.children.flatMap((child) => walk(child)),
  ];

  return {
    head,
    body: null,
    documentElement,
    createElement: (tag: string) => createFakeElement(tag),
    getElementById: (id: string) => walk(documentElement).find((n) => n.id === id) ?? null,
    querySelector: (selector: string) =>
      walk(documentElement).find((n) => matchesSingleSelector(n, selector)) ?? null,
    querySelectorAll: (selector: string) =>
      walk(documentElement).filter((n) => matchesSingleSelector(n, selector)),
  } as unknown as Document;
}

describe('academic paper direct Pi PDF entry (arXiv and OpenReview)', () => {
  it('detects only arXiv abstract and OpenReview forum pages', () => {
    expect(detectAcademicPaperPlatform('https://arxiv.org/abs/2312.00752')).toBe('arxiv');
    expect(detectAcademicPaperPlatform('https://export.arxiv.org/abs/2401.01234v2')).toBe('arxiv');
    expect(detectAcademicPaperPlatform('https://openreview.net/forum?id=abc123XYZ')).toBe('openreview');
    expect(detectAcademicPaperPlatform('https://arxiv.org/list/cs.AI/recent')).toBeUndefined();
    expect(detectAcademicPaperPlatform('https://example.com/abs/2312.00752')).toBeUndefined();
  });

  it('recognizes extensionless arXiv and OpenReview PDF endpoints in PDF URL helpers', () => {
    expect(isLikelyPdfUrl('https://arxiv.org/pdf/2312.00752')).toBe(true);
    expect(isLikelyPdfDocumentUrl('https://arxiv.org/pdf/2312.00752v2')).toBe(true);
    expect(isLikelyPdfUrl('https://openreview.net/pdf?id=abc123XYZ')).toBe(true);
    expect(isLikelyPdfDocumentUrl('https://openreview.net/pdf?id=abc123XYZ')).toBe(true);
    expect(isLikelyPdfUrl('https://arxiv.org/abs/2312.00752')).toBe(false);
    expect(isLikelyPdfUrl('https://openreview.net/forum?id=abc123XYZ')).toBe(false);
  });

  it('injects an idempotent Read-in-Pi button on arXiv abstract pages and cleans up cleanly', () => {
    const doc = createFakeDocument((body, create) => {
      const ul = create('ul');
      const li = create('li');
      const a = create('a');
      a.setAttribute('class', 'abs-button download-pdf');
      a.setAttribute('href', '/pdf/2312.00752');
      li.append(a);
      ul.append(li);
      body.append(ul);
    });

    const target = resolveAcademicPaperPdfTarget('https://arxiv.org/abs/2312.00752', doc);
    expect(target?.pdfUrl).toBe('https://arxiv.org/pdf/2312.00752');

    const opened: string[] = [];
    const controller = enhanceAcademicPaperLinks({
      doc,
      pageUrl: 'https://arxiv.org/abs/2312.00752',
      onOpenPdf: (url) => opened.push(url),
    });
    enhanceAcademicPaperLinks({
      doc,
      pageUrl: 'https://arxiv.org/abs/2312.00752',
      onOpenPdf: (url) => opened.push(url),
    });

    const buttons = doc.querySelectorAll<HTMLButtonElement>('button[data-pi-academic-pdf-entry="arxiv"]');
    expect(buttons).toHaveLength(1);
    buttons[0]!.click();
    expect(opened).toEqual(['https://arxiv.org/pdf/2312.00752']);

    controller.cleanup();
    expect(doc.querySelector('button[data-pi-academic-pdf-entry]')).toBeNull();
  });

  it('injects Read-in-Pi beside OpenReview forum PDF links and ignores unrelated domains', () => {
    const doc = createFakeDocument((body, create) => {
      const h2 = create('h2');
      const a = create('a');
      a.setAttribute('class', 'citation_pdf_url');
      a.setAttribute('href', '/pdf?id=xyz987');
      h2.append(a);
      body.append(h2);
    });

    const onOpenPdf = vi.fn();
    enhanceAcademicPaperLinks({
      doc,
      pageUrl: 'https://example.org/forum?id=xyz987',
      onOpenPdf,
    });
    expect(doc.querySelector('[data-pi-academic-pdf-entry]')).toBeNull();

    const controller = enhanceAcademicPaperLinks({
      doc,
      pageUrl: 'https://openreview.net/forum?id=xyz987',
      onOpenPdf,
    });
    const button = doc.querySelector<HTMLButtonElement>('button[data-pi-academic-pdf-entry="openreview"]');
    expect(button).not.toBeNull();
    button!.click();
    expect(onOpenPdf).toHaveBeenCalledWith('https://openreview.net/pdf?id=xyz987');
    controller.cleanup();
  });

  const documentWithLinks = (links: string[], metadata?: string) =>
    createFakeDocument((body, create) => {
      if (metadata) {
        const meta = create('meta');
        meta.setAttribute('name', 'citation_pdf_url');
        meta.setAttribute('content', metadata);
        body.append(meta);
      }
      for (const href of links) {
        const a = create('a');
        a.setAttribute('href', href);
        body.append(a);
      }
    });

  it.each([
    ['https://huggingface.co/papers/2312.00752', 'https://arxiv.org/pdf/2201.00001', 'https://arxiv.org/pdf/2312.00752'],
    ['https://aclanthology.org/2023.acl-long.1/', '/2023.acl-long.2.pdf', '/2023.acl-long.1.pdf'],
    ['https://openaccess.thecvf.com/content/CVPR2024/html/Demo.html', '../papers/Other.pdf', '../papers/Demo.pdf'],
    ['https://proceedings.mlr.press/v202/demo.html', 'demo/demo-supplement.pdf', 'demo/demo.pdf'],
    ['https://pmc.ncbi.nlm.nih.gov/articles/PMC1234567/', '/articles/PMC7654321/pdf/other.pdf', 'pdf/paper.pdf'],
  ])('requires the current article even when other PDFs precede it on %s', (page, extra, main) => {
    const doc = documentWithLinks([extra, 'https://example.org/unrelated.pdf', main]);
    expect(resolveAcademicPaperPdfTarget(page, doc)?.pdfUrl).toBe(new URL(main, page).href);
    expect(resolveAcademicPaperPdfTarget(page, documentWithLinks([extra]))).toBeUndefined();
    expect(resolveAcademicPaperPdfTarget(page, documentWithLinks(['https://example.org/other.pdf']))).toBeUndefined();
  });

  it('checks arXiv download IDs including explicit versions and legacy categories', () => {
    const resolve = (id: string, href: string) => {
      const doc = createFakeDocument((body, create) => {
        const a = create('a');
        a.setAttribute('class', 'download-pdf');
        a.setAttribute('href', href);
        body.append(a);
      });
      return resolveAcademicPaperPdfTarget('https://arxiv.org/abs/' + id, doc)?.pdfUrl;
    };
    expect(resolve('2312.00752', '/pdf/2312.00752v2.pdf')).toBe('https://arxiv.org/pdf/2312.00752v2.pdf');
    expect(resolve('cs.CL/0601001', '/pdf/cs.CL/0601001')).toBe('https://arxiv.org/pdf/cs.CL/0601001');
    expect(resolve('2312.00752', 'https://arxiv.org.example.org/pdf/2312.00752')).toBeUndefined();
    expect(resolve('2312.00752', '/pdf/1001.00001')).toBeUndefined();
    expect(resolve('2312.00752v2', '/pdf/2312.00752v1')).toBeUndefined();
  });

  it('keeps unrelated OpenReview links in the discussion out of the primary action', () => {
    const page = 'https://openreview.net/forum?id=paper';
    expect(resolveAcademicPaperPdfTarget(page, documentWithLinks(['/pdf?id=other']))).toBeUndefined();
    expect(resolveAcademicPaperPdfTarget(page, documentWithLinks(['/pdf?id=other', '/pdf?id=paper']))?.pdfUrl)
      .toBe('https://openreview.net/pdf?id=paper');
  });

  it('does not promote a foreign or empty OpenReview citation link to the primary PDF', () => {
    for (const href of ['https://example.org/pdf?id=first', '/forum?id=first', '/pdf?id=']) {
      const doc = createFakeDocument((body, create) => {
        const a = create('a');
        a.setAttribute('class', 'citation_pdf_url');
        a.setAttribute('href', href);
        body.append(a);
      });
      expect(resolveAcademicPaperPdfTarget('https://openreview.net/forum?id=first', doc)).toBeUndefined();
    }
  });

  it('accepts the PMC download route but not similarly named files or papers from other meetings', () => {
    const pmc = 'https://pmc.ncbi.nlm.nih.gov/articles/PMC1234567/';
    for (const href of ['pdf/', 'pdf', 'pdf/?download=1']) {
      expect(resolveAcademicPaperPdfTarget(pmc, documentWithLinks([href]))?.pdfUrl).toBe(pmc + href);
    }
    expect(resolveAcademicPaperPdfTarget(pmc, documentWithLinks(['pdfextra.pdf']))).toBeUndefined();
    const cvf = 'https://openaccess.thecvf.com/content/CVPR2024/html/Paper.html';
    expect(resolveAcademicPaperPdfTarget(cvf, documentWithLinks(['/content/ICCV2023/papers/Paper.pdf']))).toBeUndefined();
  });

  it('uses the current article metadata only to disambiguate known candidates', () => {
    const page = 'https://pmc.ncbi.nlm.nih.gov/articles/PMC1234567/';
    const links = ['pdf/paper-one.pdf', 'pdf/paper-two.pdf'];
    expect(resolveAcademicPaperPdfTarget(page, documentWithLinks(links))).toBeUndefined();
    expect(resolveAcademicPaperPdfTarget(page, documentWithLinks(links, links[1]))?.pdfUrl)
      .toBe(new URL(links[1]!, page).href);
    expect(resolveAcademicPaperPdfTarget(page, documentWithLinks(links, 'https://example.org/paper.pdf'))).toBeUndefined();
    expect(resolveAcademicPaperPdfTarget(page, documentWithLinks(['pdf/paper-suppl.pdf']))).toBeUndefined();
    expect(resolveAcademicPaperPdfTarget(page, documentWithLinks(['pdf/paper.pdf', 'pdf/paper.pdf']))?.pdfUrl)
      .toBe(page + 'pdf/paper.pdf');
  });

  it('keeps arXiv versions and ignores nonmatching versions or credentialed destinations', () => {
    const page = 'https://huggingface.co/papers/2312.00752v2';
    const expected = 'https://arxiv.org/pdf/2312.00752v2.pdf';
    const doc = documentWithLinks(['https://arxiv.org/pdf/2312.00752v3', expected]);
    expect(resolveAcademicPaperPdfTarget(page, doc)?.pdfUrl).toBe(expected);
    expect(resolveAcademicPaperPdfTarget(page, documentWithLinks(['https://user@arxiv.org/pdf/2312.00752v2'])))
      .toBeUndefined();
    expect(resolveAcademicPaperPdfTarget(page, documentWithLinks(['https://arxiv.org/abs/2312.00752v2']))?.pdfUrl)
      .toBe('https://arxiv.org/pdf/2312.00752v2');
    const current = 'https://huggingface.co/papers/2312.00752';
    const versions = ['https://arxiv.org/pdf/2312.00752v1', 'https://arxiv.org/abs/2312.00752'];
    expect(resolveAcademicPaperPdfTarget(current, documentWithLinks(versions))?.pdfUrl)
      .toBe('https://arxiv.org/pdf/2312.00752');
  });

  it('supports Hugging Face Papers, ACL Anthology, CVF OpenAccess, PMLR, and PubMed Central paper pages', () => {
    expect(detectAcademicPaperPlatform('https://huggingface.co/papers/2312.00752')).toBe('huggingface');
    expect(detectAcademicPaperPlatform('https://aclanthology.org/2023.acl-long.1/')).toBe('acl');
    expect(detectAcademicPaperPlatform('https://aclanthology.org/venues/acl/')).toBeUndefined();
    expect(
      detectAcademicPaperPlatform(
        'https://openaccess.thecvf.com/content/CVPR2024/html/Smith_Paper_CVPR_2024_paper.html',
      ),
    ).toBe('cvf');
    expect(detectAcademicPaperPlatform('https://proceedings.mlr.press/v202/smith23a.html')).toBe('pmlr');
    expect(detectAcademicPaperPlatform('https://pmc.ncbi.nlm.nih.gov/articles/PMC10987654/')).toBe('pmc');
    expect(resolveAcademicPdfInput('https://huggingface.co/papers/2312.00752')?.href).toBe(
      'https://arxiv.org/pdf/2312.00752',
    );
    expect(isLikelyPdfUrl('https://pmc.ncbi.nlm.nih.gov/articles/PMC10987654/pdf/')).toBe(true);

    const cases: Array<{
      platform: string;
      pageUrl: string;
      links: string[];
      expectedPdf: string;
    }> = [
      {
        platform: 'huggingface',
        pageUrl: 'https://huggingface.co/papers/2312.00752',
        links: ['https://arxiv.org/pdf/2312.00752'],
        expectedPdf: 'https://arxiv.org/pdf/2312.00752',
      },
      {
        platform: 'acl',
        pageUrl: 'https://aclanthology.org/2023.acl-long.1/',
        links: ['https://aclanthology.org/2023.acl-long.1.pdf'],
        expectedPdf: 'https://aclanthology.org/2023.acl-long.1.pdf',
      },
      {
        platform: 'cvf',
        pageUrl: 'https://openaccess.thecvf.com/content/CVPR2024/html/Smith_CVPR_2024_paper.html',
        links: [
          '../../supplemental/Smith_CVPR_2024_supplemental.pdf',
          '../../papers/Smith_CVPR_2024_paper.pdf',
        ],
        expectedPdf: 'https://openaccess.thecvf.com/content/papers/Smith_CVPR_2024_paper.pdf',
      },
      {
        platform: 'pmlr',
        pageUrl: 'https://proceedings.mlr.press/v202/smith23a.html',
        links: ['smith23a-supp.pdf', 'smith23a.pdf'],
        expectedPdf: 'https://proceedings.mlr.press/v202/smith23a.pdf',
      },
      {
        platform: 'pmc',
        pageUrl: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10987654/',
        links: ['/articles/PMC10987654/pdf/main.pdf'],
        expectedPdf: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10987654/pdf/main.pdf',
      },
    ];

    for (const item of cases) {
      const doc = createFakeDocument((body, create) => {
        const div = create('div');
        for (const href of item.links) {
          const a = create('a');
          a.setAttribute('href', href);
          div.append(a);
        }
        body.append(div);
      });
      const opened: string[] = [];
      const controller = enhanceAcademicPaperLinks({
        doc,
        pageUrl: item.pageUrl,
        onOpenPdf: (url) => opened.push(url),
      });
      const btn = doc.querySelector<HTMLButtonElement>(
        `button[data-pi-academic-pdf-entry="${item.platform}"]`,
      );
      expect(btn).not.toBeNull();
      btn!.click();
      expect(opened).toEqual([item.expectedPdf]);
      controller.cleanup();
    }
  });
});
