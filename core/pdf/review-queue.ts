import type { FormulaDocument } from '../translation/formula-document';
import { t } from '../i18n/ui-language';

export type PdfReviewKind = 'untranslated' | 'failed' | 'formula' | 'original';

export interface PdfReviewBlock {
  id: string;
  pageNumber: number;
  included: boolean;
  status: 'idle' | 'translating' | 'done' | 'error';
  translatedText?: string;
  errorMessage?: string;
  formulaReviewMessage?: string;
  formulaReviewDraft?: boolean;
  visualFallbackMessage?: string;
  referencePreserved?: boolean;
  reviewConfirmation?: string;
  formulaDocument?: FormulaDocument;
}

/** Retained results share one warning field. A registry can exist even for plain text. */
export function pdfReviewNotice(
  block: Pick<PdfReviewBlock, 'formulaReviewMessage' | 'formulaDocument'> & { kind?: string; formulaReviewDraft?: boolean },
  context: 'reader' | 'export' = 'reader',
): string {
  const reason = block.formulaReviewMessage ?? '';
  const exporting = context === 'export';
  if (block.formulaReviewDraft) return exporting ? t('待核对译文（非最终结果）') : t('待核对译文 · 请对照原文');
  const count = block.formulaDocument?.formulas.length ?? 0;
  if (/公式|数学内容|原文字体未保留|LaTeX|\bm\d+[:：]/u.test(reason)) {
    if (exporting || block.formulaDocument && !count) return t('公式待核对');
    return count > 1 ? t('部分公式待核对 · 其余公式与正文已保留') : t('正文译文已保留 · 公式待核对');
  }
  if (reason.includes('脚注或引文标记未对应')) return t('脚注或引文待核对');
  if (block.kind === 'figure') return t('图注已翻译 · 局部标签待核对');
  if (block.kind === 'table') return t('表格已保留 · 局部数据待核对');
  if (/正文|漏译|目标语言/u.test(reason)) {
    return !exporting && count ? t('译文完整性待核对 · 已保留译文与公式') : t('译文待核对');
  }
  return reason.includes('模型报告局部内容不确定') ? t('局部内容待核对') : t('译文待核对');
}

export function pdfReviewKind(block: PdfReviewBlock): PdfReviewKind | undefined {
  if (!block.included || block.referencePreserved) return undefined;
  if (block.status === 'error') return 'failed';
  if (block.status !== 'done') return 'untranslated';
  if (block.formulaReviewMessage) return 'formula';
  if (block.visualFallbackMessage) return 'original';
  return undefined;
}

/** Confirmation is tied to this result; a retry changing it requires review again. */
export function pdfReviewConfirmation(block: PdfReviewBlock): string {
  const value = JSON.stringify([block.formulaDocument?.translationTemplate ?? block.translatedText?.trim(), block.formulaReviewMessage, block.visualFallbackMessage,
    block.formulaDocument?.formulas.map((formula) => [formula.id, formula.latex, formula.display, formula.review,
      formula.sourceEquationId, formula.equationNumber, formula.equationGroupId]).sort((a, b) => String(a[0]).localeCompare(String(b[0])))]);
  let hash = 0x811c9dc5;
  for (const char of value) hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193);
  return `review-${(hash >>> 0).toString(16)}`;
}

export function pdfReviewConfirmed(block: PdfReviewBlock): boolean {
  return block.status === 'done' && block.reviewConfirmation === pdfReviewConfirmation(block);
}

export function pdfReviewQueue<T extends PdfReviewBlock>(blocks: readonly T[], filter: 'all' | PdfReviewKind = 'all') {
  return blocks.flatMap((block) => {
    const kind = pdfReviewKind(block);
    return kind && (filter === 'all' || filter === kind) ? [{ block, kind, confirmed: pdfReviewConfirmed(block) }] : [];
  });
}

export type PdfReviewFilter = 'all' | PdfReviewKind | 'confirmed';
export const PDF_REVIEW_PAGE_SIZE = 20;
interface ReviewItem<T extends PdfReviewBlock> {block:T; kind:PdfReviewKind; confirmed:boolean}

function reviewPriority({kind,block}:ReviewItem<PdfReviewBlock>) {
  if (kind==='failed') return 0;
  if (kind==='original' && block.visualFallbackMessage!=='纯文本模式下公式保持原样') return 1;
  if (block.formulaReviewDraft || /漏译|遗漏正文|正文译文较短|完整性/u.test(block.formulaReviewMessage??'')) return 2;
  if (kind==='formula') return 3;
  if (kind==='original') return 4;
  return 5;
}

/** Keep the complete queue for counts, storage and export. Only the open
 * checklist is sorted/paged. Resolving an item can remove the last page. */
export function pdfReviewPage<T extends PdfReviewBlock>(
  all:readonly ReviewItem<T>[], filter:PdfReviewFilter, requestedPage:number,
) {
  const items=all.filter(item=>filter==='confirmed' ? item.confirmed :
    !item.confirmed && (filter==='all'||filter===item.kind));
  if (filter==='all') items.sort((a,b)=>reviewPriority(a)-reviewPriority(b));
  const pages=Math.max(1,Math.ceil(items.length/PDF_REVIEW_PAGE_SIZE));
  const page=Math.max(0,Math.min(requestedPage,pages-1));
  const offset=page*PDF_REVIEW_PAGE_SIZE;
  return {page,pages,items,rows:items.slice(offset,offset+PDF_REVIEW_PAGE_SIZE)};
}
