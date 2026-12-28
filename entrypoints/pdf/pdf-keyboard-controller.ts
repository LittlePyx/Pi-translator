/**
 * Decoupled keyboard navigation controller for Pi PDF.
 * Handles Sioyek/IDE-inspired shortcuts (`Alt+ArrowLeft/Right`, `/`, `V`, `F`)
 * while safely yielding to editable fields and modal dialogs.
 */

export type PdfReadingKeyAction =
  | 'history-back'
  | 'history-forward'
  | 'open-search'
  | 'toggle-view-mode'
  | 'toggle-focus-reading';

export interface PdfKeyEventLike {
  key: string;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  isComposing?: boolean | undefined;
}

export interface PdfKeyContext {
  hasDocument: boolean;
  isEditableTarget: boolean;
  hasOpenDialog: boolean;
  canSearch: boolean;
  isTranslationPanelVisible: boolean;
}

export function resolvePdfReadingKeyAction(
  event: PdfKeyEventLike,
  context: PdfKeyContext,
): PdfReadingKeyAction | undefined {
  if (
    event.isComposing ||
    !context.hasDocument ||
    context.isEditableTarget ||
    context.hasOpenDialog
  ) {
    return undefined;
  }

  if (event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
    if (event.key === 'ArrowLeft') return 'history-back';
    if (event.key === 'ArrowRight') return 'history-forward';
    return undefined;
  }

  if (event.ctrlKey || event.metaKey || event.altKey) return undefined;

  if (event.key === '[' && !event.shiftKey) return 'history-back';
  if (event.key === ']' && !event.shiftKey) return 'history-forward';
  if (event.key === '/' && !event.shiftKey && context.canSearch) {
    return 'open-search';
  }
  if ((event.key === 'v' || event.key === 'V') && context.isTranslationPanelVisible) {
    return 'toggle-view-mode';
  }
  if ((event.key === 'f' || event.key === 'F') && context.isTranslationPanelVisible) {
    return 'toggle-focus-reading';
  }
  return undefined;
}

export function bindPdfKeyboardController(options: {
  hasDocument: () => boolean;
  canSearch: () => boolean;
  isTranslationPanelVisible: () => boolean;
  onHistoryBack: () => boolean;
  onHistoryForward: () => boolean;
  onOpenSearch: () => void;
  onToggleViewMode: () => void;
  onToggleFocusReading: () => void;
}): () => void {
  const onKeyDown = (event: KeyboardEvent) => {
    const target = event.target instanceof Element ? event.target : null;
    const isEditableTarget = Boolean(
      target?.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]'),
    );
    const action = resolvePdfReadingKeyAction(event, {
      hasDocument: options.hasDocument(),
      isEditableTarget,
      hasOpenDialog: Boolean(document.querySelector('dialog[open]')),
      canSearch: options.canSearch(),
      isTranslationPanelVisible: options.isTranslationPanelVisible(),
    });
    if (!action) return;

    if (action === 'history-back') {
      // Always consume Alt+ArrowLeft / '[' when a PDF is open so pressing back
      // past the start of the reading history never triggers browser Back.
      event.preventDefault();
      options.onHistoryBack();
      return;
    }
    if (action === 'history-forward') {
      event.preventDefault();
      options.onHistoryForward();
      return;
    }
    event.preventDefault();
    if (action === 'open-search') options.onOpenSearch();
    else if (action === 'toggle-view-mode') options.onToggleViewMode();
    else if (action === 'toggle-focus-reading') options.onToggleFocusReading();
  };

  window.addEventListener('keydown', onKeyDown);
  return () => window.removeEventListener('keydown', onKeyDown);
}
