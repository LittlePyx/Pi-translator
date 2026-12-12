import { describe, expect, it, vi } from 'vitest';
import {
  detectAcademicPaperPlatform,
  enhanceAcademicPaperLinks,
  resolveAcademicPaperPdfTarget,
} from '../core/content/academic-paper-links';
import { isLikelyPdfDocumentUrl, isLikelyPdfUrl } from '../core/pdf/source';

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
  if (selector === 'a.download-pdf[href]') {
    return node.tagName === 'a' && node.classes.has('download-pdf') && node.attributes.has('href');
  }
  if (selector === 'a.citation_pdf_url[href]') {
    return node.tagName === 'a' && node.classes.has('citation_pdf_url') && node.attributes.has('href');
  }
  if (selector === 'button[data-pi-academic-pdf-entry]') {
    return node.tagName === 'button' && node.attributes.has('data-pi-academic-pdf-entry');
  }
  if (selector === 'button[data-pi-academic-pdf-entry="arxiv"]') {
    return node.tagName === 'button' && node.getAttribute('data-pi-academic-pdf-entry') === 'arxiv';
  }
  if (selector === 'button[data-pi-academic-pdf-entry="openreview"]') {
    return node.tagName === 'button' && node.getAttribute('data-pi-academic-pdf-entry') === 'openreview';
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
});
