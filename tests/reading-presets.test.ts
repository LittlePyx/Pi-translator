import { describe, expect, it } from 'vitest';
import {
  detectActiveReadingPreset,
  getReadingScenePreset,
  READING_SCENE_PRESETS,
} from '../core/settings/reading-presets';

describe('reading scene presets', () => {
  it('provides four distinct curated presets with valid translation and bilingual styles', () => {
    expect(READING_SCENE_PRESETS).toHaveLength(4);
    expect(new Set(READING_SCENE_PRESETS.map((p) => p.id)).size).toBe(4);
    expect(getReadingScenePreset('academic')).toMatchObject({
      style: 'academic',
      bilingualPageStyle: 'standard',
      autoRenderLatex: true,
    });
    expect(getReadingScenePreset('immersive')).toMatchObject({
      style: 'general',
      bilingualPageStyle: 'blur',
    });
  });

  it('detects the currently active preset cleanly', () => {
    expect(
      detectActiveReadingPreset({ style: 'academic', bilingualPageStyle: 'standard' }),
    ).toBe('academic');
    expect(
      detectActiveReadingPreset({ style: 'general', bilingualPageStyle: 'accent' }),
    ).toBe('docs');
    expect(
      detectActiveReadingPreset({ style: 'literal', bilingualPageStyle: 'quote' }),
    ).toBeUndefined();
  });
});
