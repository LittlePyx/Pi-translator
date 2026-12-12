import { enhanceAcademicPaperLinks } from '../core/content/academic-paper-links';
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
      captureVisualSelection: captureRenderedFormula,
      onPublicSettingsChange: () => academicLinks.refreshLabels(),
    });
  },
});
