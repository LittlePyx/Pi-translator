import type { PDFDocumentProxy } from 'pdfjs-dist';
import { t, msg } from '../core/i18n/ui-language';
import type { SupportedTargetLanguage } from '../core/language/supported-target-languages';
import type { PdfDocumentTranslationBlock, PdfDocumentTranslationPageInput, PdfDocumentTranslationSourceRegion } from '../core/pdf/document-translation';
import { pdfPassageChoices, pdfPassageRegion, pdfPassageTerms } from '../core/pdf/passage-context';
import { linkedPassageCaptions, passageCaptionCandidates, type LinkedCaption } from '../core/pdf/passage-linked-captions';
import type { PdfViewRotation } from '../core/pdf/reader-view';
import type { ResearchReferenceBlock, ResearchReferenceTarget } from '../core/pdf/research-references';
import type { GlossaryEntry } from '../core/translation/types';
import type { PassageChoice, PassagePlan, PassageResolver, PassageReturn } from './passage-sources';
import { renderPdfPassagePreview } from './pdf-passage-preview';

type Block = PdfDocumentTranslationBlock & ResearchReferenceBlock & {
  translatedText?: string;
  referencePreserved?: boolean;
  formulaReviewDraft?: boolean;
  formulaReviewMessage?: string;
  visualFallbackMessage?: string;
};

function passageTranslation(block: Block): string {
  // Keep provisional output in the reader. It cannot substantiate an explanation.
  if (block.formulaReviewDraft || block.visualFallbackMessage ||
      (block.formulaReviewMessage && !block.formulaDocument)) return '';
  return block.translatedText ?? '';
}

function label(target: ResearchReferenceTarget) {
  const number = target.label.slice(2);
  if (target.equationId) return msg`式（${number}）`;
  return target.label.startsWith('图') ? msg`图 ${number}` : msg`表 ${number}`;
}

/** Make an immutable mapping from this explanation's choices to local source
 * identities. Nothing in the model response gets interpreted as a page or ID. */
export function pdfPassagePlan<T extends Block>(blocks: readonly T[], focus: T, options: {
  key: string;
  language: SupportedTargetLanguage;
  pdf: PDFDocumentProxy | undefined;
  linkType?: number | undefined;
  pages?: readonly PdfDocumentTranslationPageInput[];
  rotation: () => PdfViewRotation;
  readTerms: () => Promise<GlossaryEntry[]>;
  locate: (block: T, region: PdfDocumentTranslationSourceRegion | undefined, back: PassageReturn) => void;
}) {
  const choices = pdfPassageChoices(blocks, focus);
  const { pdf, pages, linkType } = options;
  const captions = pdf && pages && linkType !== undefined ? passageCaptionCandidates(blocks, focus) : [];
  const title = (blocks.find(b => b.paperRole === 'title' && b.included !== false)?.text ?? '').slice(0, 200);
  const involved = [...new Set([focus, ...choices.map(choice => choice.block), ...captions.map(c => c.block)])];
  const stamp = (block: T) => JSON.stringify([block.id, block.pageNumber, block.included, block.referencePreserved,
    block.formulaReviewDraft, block.formulaReviewMessage, block.visualFallbackMessage,
    block.text, block.translatedText, block.formulaDocument, block.sourceEquations, block.sourceAnchor, block.sourceRegions]);
  const versions = involved.map(stamp);
  const current = () => involved.every((block, i) => stamp(block) === versions[i]);
  async function readCaptions(): Promise<LinkedCaption<T>[]> {
    if (!pdf || !pages || linkType === undefined || !captions.length) return [];
    // A damaged PDF's optional destination tree must not block the normal
    // text explanation. Late lookups have no side effects.
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        linkedPassageCaptions(pdf, linkType, pages, focus.pageNumber, captions),
        new Promise<[]>(resolve => { timer = setTimeout(() => resolve([]), 1500); }),
      ]);
    } catch { return []; }
    finally { if (timer) clearTimeout(timer); }
  }
  function buildPlan(verified: LinkedCaption<T>[], orderedTerms: GlossaryEntry[]): PassagePlan {
    const combined = [...choices];
    const linked = new Map<T, LinkedCaption<T>>();
    for (const caption of verified) {
      const index = combined.findIndex(item => item.block === caption.block);
      if (combined[index]?.matches.length) continue;
      const choice = { ...combined[index], block:caption.block, matches:[caption.match] };
      if (index === -1) combined.push(choice);
      else combined[index] = choice;
      linked.set(caption.block, caption);
    }
    const items = combined.map(({ block, adjacent, matches }) => {
      const caption = linked.get(block);
      const unique = matches.filter((match, i) => matches.findIndex(item => item.target === match.target) === i);
      const regions = unique.map(({target}) => caption?.region ?? pdfPassageRegion(block, target, options.pages));
      const references = unique.map(({target, start, end}, index) => {
        const region = regions[index];
        const page = region?.pageNumber ?? target.pageNumber;
        return {
          label: msg`${label(target)} · 第 ${page} 页`, start, end,
          ...(pdf && region ? {
            render: (signal: AbortSignal) => renderPdfPassagePreview(pdf, region, options.rotation(), signal),
          } : {}),
        };
      });
      const name = unique.length ? unique.map(m => label(m.target)).join(' / ') : t(adjacent === 'before' ? '上段' : '下段');
      const choice: PassageChoice = {
        id:block.id, name, text:caption?.previewOnly ? name : block.text,
        adjacent:!!adjacent && !caption?.previewOnly, references, previewOnly:!!caption?.previewOnly,
      };
      const page = regions[0]?.pageNumber ?? block.pageNumber;
      return { block, choice, regions, label: msg`第 ${page} 页 · ${name}` };
    });
    const resolver = (ordered: GlossaryEntry[]): PassageResolver => selected => {
      const sources = [
        { originalText:focus.text, translatedText:passageTranslation(focus), label: msg`第 ${focus.pageNumber} 页 · ${t('当前段落')}` },
        ...items.filter(item => !item.choice.previewOnly && selected.includes(item.choice.id)).map(({block, label}) => ({
          originalText:block.text, translatedText:passageTranslation(block), label,
        })),
      ];
      return { title, targetLanguage:options.language, sources, terms:pdfPassageTerms(sources, ordered) };
    };
    return {
      key: options.key, choices: items.map(item => item.choice), resolve: resolver(orderedTerms),
      refresh: async () => resolver(await options.readTerms()),
      references(selected,input) {
        return input.sources.map((source,index)=>{
          const item=items.find(row=>row.choice.id===selected[index-1]);
          const block=item?.block??focus;
          const labels=item && item.choice.references.length>1
            ? item.choice.references.map(r=>r.label) : [source.label];
          return labels.map((label,i)=>{
            const region=item?.regions[i]??pdfPassageRegion(block);
            return {label,page:region?.pageNumber??block.pageNumber,
              ...(region?{anchor:region.emphasis??region.sourceAnchor}:{})};
          });
        });
      },
      locate(id, reference, back) {
        const item = items.find(item => item.choice.id === id);
        const block = item?.block ?? focus;
        const region = item?.regions[reference] ?? pdfPassageRegion(block);
        options.locate(block, region?.emphasis ? {pageNumber:region.pageNumber, sourceAnchor:region.emphasis} : region, back);
      },
    };
  }
  return { current, prepare: async () => buildPlan(await readCaptions(), await options.readTerms()) };
}
