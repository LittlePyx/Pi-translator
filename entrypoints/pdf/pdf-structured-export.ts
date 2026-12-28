/**
 * Agent-Ready structured knowledge pack exporter for Pi PDF translations.
 * Emits a clean canonical JSON document containing paper metadata, confirmed glossary terms,
 * and page-indexed bilingual blocks with extracted LaTeX formulas — ready for Obsidian,
 * RAG pipelines, or AI research assistants without scraping rendered HTML.
 */

export interface StructuredFormulaEntryLike {
  id: string;
  latex: string;
  display?: boolean | undefined;
}

export interface PdfStructuredExportBlockInput {
  id: string;
  pageNumber: number;
  included?: boolean | undefined;
  status?: string | undefined;
  retranslation?: boolean | undefined;
  kind?: string | undefined;
  paperRole?: string | undefined;
  text: string;
  translatedText?: string | undefined;
  manualCorrection?: boolean | undefined;
  referencePreserved?: boolean | undefined;
  formulaDocument?: {
    formulas?: readonly StructuredFormulaEntryLike[] | undefined;
  } | undefined;
}

export interface PdfStructuredExportTermInput {
  source: string;
  target: string;
}

export interface PdfStructuredKnowledgeBlock {
  id: string;
  pageNumber: number;
  role: string;
  originalText: string;
  translatedText: string;
  formulas: string[];
  manualCorrection?: true;
  referencePreserved?: true;
}

export interface PdfStructuredKnowledgePack {
  schema: 'pi-translator/pdf-knowledge-pack/v1';
  version: 1;
  exportedAt: string;
  document: {
    title: string;
    pageCount: number;
    targetLanguage: string;
    exportedBlockCount: number;
    totalBlockCount: number;
  };
  terms: Array<{ source: string; target: string }>;
  blocks: PdfStructuredKnowledgeBlock[];
}

const LATEX_INLINE_OR_DISPLAY_RE =
  /\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|(?<!\$)\$(?!\$)([^$\n]+?)(?<!\$)\$(?!\$)/gu;

export function extractStructuredFormulas(block: PdfStructuredExportBlockInput): string[] {
  const seen = new Set<string>();
  const formulas: string[] = [];
  const push = (candidate: string | undefined) => {
    const trimmed = candidate?.trim();
    if (!trimmed || seen.has(trimmed)) return;
    seen.add(trimmed);
    formulas.push(trimmed);
  };

  if (block.formulaDocument?.formulas?.length) {
    for (const entry of block.formulaDocument.formulas) {
      const latex = entry.latex?.trim();
      if (!latex) continue;
      const wrapped =
        latex.startsWith('$') || latex.startsWith('\\(') || latex.startsWith('\\[')
          ? latex
          : entry.display
            ? `$$${latex}$$`
            : `$${latex}$`;
      push(wrapped);
    }
  }

  for (const source of [block.translatedText, block.text]) {
    if (!source) continue;
    for (const match of source.matchAll(LATEX_INLINE_OR_DISPLAY_RE)) {
      push(match[0]);
    }
  }

  return formulas;
}

export function buildPdfStructuredKnowledgePack(input: {
  title: string;
  pageCount: number;
  targetLanguage: string;
  blocks: readonly PdfStructuredExportBlockInput[];
  terms?: readonly PdfStructuredExportTermInput[] | undefined;
  exportedAt?: string | undefined;
}): PdfStructuredKnowledgePack {
  const cleanTitle = input.title.replace(/[\r\n]+/gu, ' ').trim() || 'Untitled PDF';
  const eligible = input.blocks.filter((block) => {
    if (block.included === false) return false;
    const ready = block.status === undefined || block.status === 'done' || Boolean(block.retranslation);
    return ready && Boolean(block.translatedText?.trim());
  });

  const blocks: PdfStructuredKnowledgeBlock[] = eligible.map((block) => {
    const entry: PdfStructuredKnowledgeBlock = {
      id: block.id,
      pageNumber: block.pageNumber,
      role: block.paperRole ?? block.kind ?? 'paragraph',
      originalText: block.text.trim(),
      translatedText: block.translatedText!.trim(),
      formulas: extractStructuredFormulas(block),
    };
    if (block.manualCorrection) entry.manualCorrection = true;
    if (block.referencePreserved) entry.referencePreserved = true;
    return entry;
  });

  const termMap = new Map<string, { source: string; target: string }>();
  for (const term of input.terms ?? []) {
    const source = term.source.trim();
    const target = term.target.trim();
    if (!source || !target) continue;
    const key = source.toLowerCase();
    if (!termMap.has(key)) termMap.set(key, { source, target });
  }

  return {
    schema: 'pi-translator/pdf-knowledge-pack/v1',
    version: 1,
    exportedAt: input.exportedAt ?? new Date().toISOString(),
    document: {
      title: cleanTitle,
      pageCount: Math.max(0, input.pageCount),
      targetLanguage: input.targetLanguage,
      exportedBlockCount: blocks.length,
      totalBlockCount: input.blocks.filter((b) => b.included !== false).length,
    },
    terms: [...termMap.values()],
    blocks,
  };
}

export function formatPdfStructuredKnowledgePackFileName(title: string): string {
  const stem = title
    .replace(/\.pdf$/iu, '')
    .replace(/[<>:"/\\|?*\u0000-\u001f]+/gu, '_')
    .trim()
    .slice(0, 72) || 'pi-paper';
  return `${stem}-knowledge-pack.json`;
}

function normalizeFingerprintText(text: string): string {
  return text.replace(/\s+/gu, ' ').trim().toLocaleLowerCase();
}

/**
 * Validates and parses an imported Agent-Ready Pi PDF knowledge pack JSON string.
 */
export function parsePdfStructuredKnowledgePack(
  rawJson: string,
): PdfStructuredKnowledgePack | undefined {
  if (!rawJson.trim()) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return undefined;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined;
  const candidate = parsed as Record<string, unknown>;
  if (candidate.schema !== 'pi-translator/pdf-knowledge-pack/v1' || candidate.version !== 1) {
    return undefined;
  }
  if (!Array.isArray(candidate.blocks)) return undefined;

  const blocks: PdfStructuredKnowledgeBlock[] = [];
  for (const item of candidate.blocks) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const row = item as Record<string, unknown>;
    if (
      typeof row.id !== 'string' ||
      typeof row.pageNumber !== 'number' ||
      !Number.isFinite(row.pageNumber) ||
      typeof row.originalText !== 'string' ||
      typeof row.translatedText !== 'string' ||
      !row.translatedText.trim()
    ) {
      continue;
    }
    const entry: PdfStructuredKnowledgeBlock = {
      id: row.id,
      pageNumber: row.pageNumber,
      role: typeof row.role === 'string' ? row.role : 'paragraph',
      originalText: row.originalText,
      translatedText: row.translatedText,
      formulas: Array.isArray(row.formulas)
        ? row.formulas.filter((f): f is string => typeof f === 'string')
        : [],
    };
    if (row.manualCorrection === true) entry.manualCorrection = true;
    if (row.referencePreserved === true) entry.referencePreserved = true;
    blocks.push(entry);
  }

  const doc = (candidate.document && typeof candidate.document === 'object'
    ? candidate.document
    : {}) as Record<string, unknown>;
  const terms: Array<{ source: string; target: string }> = [];
  if (Array.isArray(candidate.terms)) {
    for (const item of candidate.terms) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const tRow = item as Record<string, unknown>;
      if (typeof tRow.source === 'string' && typeof tRow.target === 'string') {
        const s = tRow.source.trim();
        const tg = tRow.target.trim();
        if (s && tg) terms.push({ source: s, target: tg });
      }
    }
  }

  return {
    schema: 'pi-translator/pdf-knowledge-pack/v1',
    version: 1,
    exportedAt: typeof candidate.exportedAt === 'string' ? candidate.exportedAt : new Date().toISOString(),
    document: {
      title: typeof doc.title === 'string' ? doc.title : 'Untitled PDF',
      pageCount: typeof doc.pageCount === 'number' ? doc.pageCount : 0,
      targetLanguage: typeof doc.targetLanguage === 'string' ? doc.targetLanguage : 'zh-CN',
      exportedBlockCount: blocks.length,
      totalBlockCount: typeof doc.totalBlockCount === 'number' ? doc.totalBlockCount : blocks.length,
    },
    terms,
    blocks,
  };
}

export interface ImportedBlockMatch {
  blockIndex: number;
  translatedText: string;
  manualCorrection?: true;
}

/**
 * Matches imported knowledge-pack blocks onto current PDF blocks using
 * `(pageNumber, normalized originalText)` fingerprints first, falling back to `id`.
 */
export function matchImportedKnowledgeBlocks(
  currentBlocks: ReadonlyArray<{ id: string; pageNumber: number; text: string; included?: boolean | undefined }>,
  pack: PdfStructuredKnowledgePack,
): { matched: ImportedBlockMatch[]; unmatchedCount: number } {
  const byFingerprint = new Map<string, PdfStructuredKnowledgeBlock>();
  const byId = new Map<string, PdfStructuredKnowledgeBlock>();
  for (const item of pack.blocks) {
    const fp = `${item.pageNumber}::${normalizeFingerprintText(item.originalText)}`;
    if (!byFingerprint.has(fp)) byFingerprint.set(fp, item);
    if (!byId.has(item.id)) byId.set(item.id, item);
  }

  const matched: ImportedBlockMatch[] = [];
  const usedIds = new Set<string>();
  currentBlocks.forEach((block, blockIndex) => {
    if (block.included === false) return;
    const fp = `${block.pageNumber}::${normalizeFingerprintText(block.text)}`;
    const hit = byFingerprint.get(fp) ?? byId.get(block.id);
    if (!hit || usedIds.has(hit.id)) return;
    usedIds.add(hit.id);
    matched.push({
      blockIndex,
      translatedText: hit.translatedText,
      ...(hit.manualCorrection ? { manualCorrection: true } : {}),
    });
  });

  return {
    matched,
    unmatchedCount: Math.max(0, pack.blocks.length - matched.length),
  };
}
