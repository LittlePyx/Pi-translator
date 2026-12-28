import type { BilingualPageTranslationStyle } from '../translation/bilingual-page';
import type { TranslationStyle } from '../translation/types';

export type ReadingScenePresetId = 'academic' | 'docs' | 'immersive' | 'literal';

export interface ReadingScenePreset {
  readonly id: ReadingScenePresetId;
  readonly label: string;
  readonly hint: string;
  readonly style: TranslationStyle;
  readonly bilingualPageStyle: BilingualPageTranslationStyle;
  readonly autoRenderLatex: boolean;
  readonly keywords: readonly string[];
}

export const READING_SCENE_PRESETS: readonly ReadingScenePreset[] = [
  {
    id: 'academic',
    label: '学术精读',
    hint: '学术风格 · 细灰左线 · 自动渲染公式',
    style: 'academic',
    bilingualPageStyle: 'standard',
    autoRenderLatex: true,
    keywords: ['preset', 'academic', 'paper', 'latex', '学术', '论文', '精读', '预设'],
  },
  {
    id: 'docs',
    label: '技术文档',
    hint: '通用流畅 · 主色左线 · 保留公式代码',
    style: 'general',
    bilingualPageStyle: 'accent',
    autoRenderLatex: true,
    keywords: ['preset', 'docs', 'tech', 'code', '技术', '文档', '开发', '预设'],
  },
  {
    id: 'immersive',
    label: '轻读训练',
    hint: '通用流畅 · 悬停显形 · 锻炼直读能力',
    style: 'general',
    bilingualPageStyle: 'blur',
    autoRenderLatex: false,
    keywords: ['preset', 'immersive', 'blur', 'learn', '轻读', '学习', '模糊', '预设'],
  },
  {
    id: 'literal',
    label: '逐字精校',
    hint: '直译对照 · 虚线下划 · 适合核对细节',
    style: 'literal',
    bilingualPageStyle: 'underline',
    autoRenderLatex: true,
    keywords: ['preset', 'literal', 'strict', '精校', '直译', '核对', '预设'],
  },
] as const;

export function getReadingScenePreset(id: ReadingScenePresetId): ReadingScenePreset {
  return READING_SCENE_PRESETS.find((preset) => preset.id === id) ?? READING_SCENE_PRESETS[0]!;
}

export function detectActiveReadingPreset(current: {
  style?: TranslationStyle | undefined;
  bilingualPageStyle?: BilingualPageTranslationStyle | undefined;
}): ReadingScenePresetId | undefined {
  return READING_SCENE_PRESETS.find(
    (preset) =>
      preset.style === current.style &&
      preset.bilingualPageStyle === current.bilingualPageStyle,
  )?.id;
}
