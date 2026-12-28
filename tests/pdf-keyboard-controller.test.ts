import { describe, expect, it } from 'vitest';
import { resolvePdfReadingKeyAction } from '../entrypoints/pdf/pdf-keyboard-controller';

describe('pdf-keyboard-controller', () => {
  const baseContext = {
    hasDocument: true,
    isEditableTarget: false,
    hasOpenDialog: false,
    canSearch: true,
    isTranslationPanelVisible: true,
  };
  const plain = { altKey: false, ctrlKey: false, metaKey: false, shiftKey: false };

  it('maps Alt+Arrows, [, ], /, V, and F cleanly when reading a PDF', () => {
    expect(resolvePdfReadingKeyAction({ ...plain, altKey: true, key: 'ArrowLeft' }, baseContext)).toBe('history-back');
    expect(resolvePdfReadingKeyAction({ ...plain, altKey: true, key: 'ArrowRight' }, baseContext)).toBe('history-forward');
    expect(resolvePdfReadingKeyAction({ ...plain, key: '[' }, baseContext)).toBe('history-back');
    expect(resolvePdfReadingKeyAction({ ...plain, key: ']' }, baseContext)).toBe('history-forward');
    expect(resolvePdfReadingKeyAction({ ...plain, key: '/' }, baseContext)).toBe('open-search');
    expect(resolvePdfReadingKeyAction({ ...plain, key: 'v' }, baseContext)).toBe('toggle-view-mode');
    expect(resolvePdfReadingKeyAction({ ...plain, key: 'F' }, baseContext)).toBe('toggle-focus-reading');
  });

  it('yields safely during IME composition, inside editable inputs, open dialogs, or when translation panel is hidden', () => {
    expect(resolvePdfReadingKeyAction({ ...plain, key: 'v', isComposing: true }, baseContext)).toBeUndefined();
    expect(resolvePdfReadingKeyAction({ ...plain, key: 'f' }, { ...baseContext, isEditableTarget: true })).toBeUndefined();
    expect(resolvePdfReadingKeyAction({ ...plain, key: '/' }, { ...baseContext, hasOpenDialog: true })).toBeUndefined();
    expect(resolvePdfReadingKeyAction({ ...plain, key: 'v' }, { ...baseContext, isTranslationPanelVisible: false })).toBeUndefined();
    expect(resolvePdfReadingKeyAction({ ...plain, key: '/' }, { ...baseContext, hasDocument: false })).toBeUndefined();
  });
});
