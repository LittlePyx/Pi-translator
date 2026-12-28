export interface PdfExportDialogBindings {
  openButton: HTMLButtonElement | null;
  dialog: HTMLDialogElement | null;
  closeButton: HTMLButtonElement | null;
  actionsContainer: HTMLElement;
}

export interface PdfExportDialogController {
  setAvailability(available: boolean, disabled: boolean): void;
  open(): void;
  close(): void;
}

/** Decoupled controller for the Pi PDF dedicated export modal. */
export function bindPdfExportDialog(
  bindings: PdfExportDialogBindings,
): PdfExportDialogController {
  const { openButton, dialog, closeButton, actionsContainer } = bindings;
  const open = () => {
    if (dialog && !dialog.open) dialog.showModal();
  };
  const close = () => {
    if (dialog?.open) dialog.close();
  };

  openButton?.addEventListener('click', open);
  closeButton?.addEventListener('click', close);
  dialog?.addEventListener('click', (event) => {
    if (event.target === dialog) close();
  });
  actionsContainer.addEventListener('click', (event) => {
    const button = (event.target as Element | null)?.closest('button');
    if (button && dialog?.open) close();
  });

  return {
    setAvailability(available, disabled) {
      actionsContainer.hidden = !available;
      if (openButton) {
        openButton.hidden = !available;
        openButton.disabled = disabled;
      }
    },
    open,
    close,
  };
}

export interface PdfCompareSyncScrollOptions {
  toggleButton: HTMLButtonElement | null;
  translationPages: HTMLElement;
  isCompareActive: () => boolean;
  getDisplayedPage: () => number;
  getVisibleAnchor: () => { pageNumber: number; ratio: number };
  storageKey?: string;
}

export interface PdfCompareSyncScrollController {
  isEnabled(): boolean;
  toggle(): void;
  syncFromStage(): void;
  onRightPaneScroll(): void;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
}

/**
 * Decoupled controller for Compare-mode synchronized scrolling.
 * Maps the left PDF reading ratio to matching translated paragraph anchors on the right,
 * yielding cleanly whenever the reader scrolls the right pane manually.
 */
export function createPdfCompareSyncScrollController(
  options: PdfCompareSyncScrollOptions,
): PdfCompareSyncScrollController {
  const storageKey = options.storageKey ?? 'piPdfCompareSyncScroll';
  let enabled = (() => {
    try {
      return localStorage.getItem(storageKey) !== '0';
    } catch {
      return true;
    }
  })();
  let lastManualRightScrollAt = 0;
  let lastProgrammaticRightScrollAt = 0;

  const syncButtonUi = () => {
    options.toggleButton?.setAttribute('aria-pressed', String(enabled));
  };
  syncButtonUi();

  const toggle = () => {
    enabled = !enabled;
    syncButtonUi();
    try {
      localStorage.setItem(storageKey, enabled ? '1' : '0');
    } catch {
      // Ignore storage quota / private-mode restrictions.
    }
  };

  options.toggleButton?.addEventListener('click', toggle);

  const syncFromStage = () => {
    if (!enabled || !options.isCompareActive()) return;
    if (Date.now() - lastManualRightScrollAt <= 360) return;
    const container = options.translationPages;
    const maxRight = container.scrollHeight - container.clientHeight;
    if (maxRight <= 8) return;

    const anchor = options.getVisibleAnchor();
    if (anchor.pageNumber !== options.getDisplayedPage()) return;

    const ratio = clamp01(anchor.ratio);
    const currentSection = container.querySelector<HTMLElement>(
      `.pdf-document-translation-page[data-page-number="${anchor.pageNumber}"]`,
    );
    const blocks = currentSection
      ? [...currentSection.querySelectorAll<HTMLElement>('[data-translation-block]')]
      : [];

    let targetTop = Math.round(ratio * maxRight);
    if (blocks.length >= 2) {
      const scaled = ratio * (blocks.length - 1);
      const lowerIndex = Math.floor(scaled);
      const upperIndex = Math.min(blocks.length - 1, lowerIndex + 1);
      const fraction = scaled - lowerIndex;
      const containerTop = container.getBoundingClientRect().top;
      const lowerTop = blocks[lowerIndex]!.getBoundingClientRect().top - containerTop + container.scrollTop;
      const upperTop = blocks[upperIndex]!.getBoundingClientRect().top - containerTop + container.scrollTop;
      const interpolated = lowerTop + (upperTop - lowerTop) * fraction - 12;
      targetTop = Math.max(0, Math.min(maxRight, Math.round(interpolated)));
    }

    if (Math.abs(container.scrollTop - targetTop) < 3) return;
    lastProgrammaticRightScrollAt = Date.now();
    container.scrollTop = targetTop;
  };

  const onRightPaneScroll = () => {
    if (Date.now() - lastProgrammaticRightScrollAt > 120) {
      lastManualRightScrollAt = Date.now();
    }
  };

  return {
    isEnabled: () => enabled,
    toggle,
    syncFromStage,
    onRightPaneScroll,
  };
}
