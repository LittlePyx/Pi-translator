import { enhanceAcademicPaperLinks } from '../core/content/academic-paper-links';
import { createBilingualPageTranslator } from '../core/content/bilingual-page-translator';
import { captureRenderedFormula } from '../core/content/rendered-formula-capture';
import { startSelectionTranslator } from '../core/content/selection-translator';

export default defineContentScript({
  registration: 'runtime',
  runAt: 'document_idle',
  main: (ctx) => {
    const academicLinks = enhanceAcademicPaperLinks({
      onInvalidated: (cleanup) => ctx.onInvalidated(cleanup),
    });
    return startSelectionTranslator(ctx, 'general', {
      createBilingualPageTranslator,
      captureVisualSelection: captureRenderedFormula,
      onPublicSettingsChange: () => academicLinks.refreshLabels(),
    });
  },
});
