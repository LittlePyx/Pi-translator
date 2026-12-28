import { describe, expect, it } from 'vitest';
import {
  createBilingualStyleCommands,
  createPaletteCommands,
  createTargetLanguageCommands,
  createThemeCommands,
} from '../core/app/command-registry';

describe('unified command registry', () => {
  it('builds 6 palette commands with swatch colors and active badge', () => {
    const items = createPaletteCommands('pdf', () => undefined, 'paper');
    expect(items).toHaveLength(6);
    expect(items.find((i) => i.id === 'pdf-palette-paper')?.badge).toBe('当前');
    expect(items.every((i) => Array.isArray(i.swatch) && i.swatch.length === 2)).toBe(true);
  });

  it('builds all 5 bilingual style commands and marks the active style', () => {
    const items = createBilingualStyleCommands('web', 'accent', () => undefined);
    expect(items.map((i) => i.id)).toEqual([
      'web-style-standard',
      'web-style-quote',
      'web-style-accent',
      'web-style-underline',
      'web-style-blur',
    ]);
    expect(items.find((i) => i.id === 'web-style-accent')?.badge).toBe('当前');
  });

  it('builds theme and all 8 target language commands', () => {
    expect(createThemeCommands('web', () => undefined)).toHaveLength(3);
    const langs = createTargetLanguageCommands('web', 'ja', () => undefined);
    expect(langs).toHaveLength(8);
    expect(langs.find((i) => i.id === 'web-lang-ja')?.badge).toBe('当前');
  });
});
