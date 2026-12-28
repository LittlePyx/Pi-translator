import { t } from '../i18n/ui-language';
import {
  SUPPORTED_TARGET_LANGUAGES,
  type SupportedTargetLanguage,
} from '../language/supported-target-languages';
import {
  READING_SCENE_PRESETS,
  type ReadingScenePreset,
  type ReadingScenePresetId,
} from '../settings/reading-presets';
import type { BilingualPageTranslationStyle } from '../translation/bilingual-page';
import type { CommandPaletteItem } from '../../ui/command-palette';
import type { PalettePreference } from '../../ui/palettes';
import type { ThemePreference } from '../../ui/theme';

export const QUICK_PALETTE_OPTIONS: ReadonlyArray<{
  value: PalettePreference;
  label: string;
  swatch: readonly [string, string];
  keywords: string[];
}> = [
  { value: 'neutral', label: '默认中性', swatch: ['#ffffff', '#262626'], keywords: ['palette', 'neutral', '色板', '默认'] },
  { value: 'paper', label: '暖纸护眼', swatch: ['#fcf9f2', '#6b5034'], keywords: ['palette', 'paper', 'warm', '色板', '护眼', '暖纸'] },
  { value: 'sage', label: '鼠尾草绿', swatch: ['#fcfdfb', '#3d6547'], keywords: ['palette', 'sage', 'green', '色板', '绿'] },
  { value: 'blue', label: '清澈靛蓝', swatch: ['#ffffff', '#155bb5'], keywords: ['palette', 'blue', '色板', '蓝'] },
  { value: 'graphite', label: '石墨冷灰', swatch: ['#ffffff', '#344b67'], keywords: ['palette', 'graphite', 'gray', '色板', '灰'] },
  { value: 'violet', label: '淡雅暮紫', swatch: ['#fdfcfe', '#70528e'], keywords: ['palette', 'violet', 'purple', '色板', '紫'] },
];

export const BILINGUAL_STYLE_OPTIONS: ReadonlyArray<{
  value: BilingualPageTranslationStyle;
  label: string;
  hint: string;
  keywords: string[];
}> = [
  { value: 'standard', label: '标准线条', hint: '极简细灰左线', keywords: ['style', 'standard', '样式', '线条'] },
  { value: 'quote', label: '柔和卡片', hint: '微边框与浅底色块', keywords: ['style', 'quote', 'card', '样式', '卡片'] },
  { value: 'accent', label: '强调彩线', hint: '主题主色粗左线', keywords: ['style', 'accent', '样式', '彩线'] },
  { value: 'underline', label: '虚线下划', hint: '底部虚线轻分隔', keywords: ['style', 'underline', '样式', '下划线'] },
  { value: 'blur', label: '悬停显形', hint: '默认模糊，悬停清晰', keywords: ['style', 'blur', 'hover', '样式', '模糊', '悬停'] },
];

export function createPaletteCommands(
  idPrefix: string,
  onSelect: (palette: PalettePreference) => void | Promise<void>,
  activePalette?: PalettePreference,
): CommandPaletteItem[] {
  return QUICK_PALETTE_OPTIONS.map((option) => ({
    id: `${idPrefix}-palette-${option.value}`,
    label: t(option.label),
    group: t('阅读色板'),
    swatch: option.swatch,
    keywords: option.keywords,
    badge: activePalette === option.value ? t('当前') : undefined,
    run: () => onSelect(option.value),
  }));
}

export function createThemeCommands(
  idPrefix: string,
  onSelect: (theme: ThemePreference) => void | Promise<void>,
  activeTheme?: ThemePreference,
): CommandPaletteItem[] {
  const options: Array<{ value: ThemePreference; label: string; keywords: string[] }> = [
    { value: 'auto', label: '跟随系统', keywords: ['theme', 'auto', 'system', '主题', '自动'] },
    { value: 'light', label: '浅色模式', keywords: ['theme', 'light', '主题', '浅色', '亮色'] },
    { value: 'dark', label: '深色模式', keywords: ['theme', 'dark', '主题', '深色', '暗色'] },
  ];
  return options.map((option) => ({
    id: `${idPrefix}-theme-${option.value}`,
    label: t(option.label),
    group: t('显示模式'),
    icon: 'theme',
    keywords: option.keywords,
    badge: activeTheme === option.value ? t('当前') : undefined,
    run: () => onSelect(option.value),
  }));
}

export function createReadingPresetCommands(
  idPrefix: string,
  activePresetId: ReadingScenePresetId | undefined,
  onSelect: (preset: ReadingScenePreset) => void | Promise<void>,
): CommandPaletteItem[] {
  return READING_SCENE_PRESETS.map((preset) => ({
    id: `${idPrefix}-preset-${preset.id}`,
    label: `${t('场景预设')}：${t(preset.label)}`,
    group: t('阅读场景预设'),
    icon: 'style',
    hint: t(preset.hint),
    keywords: [...preset.keywords],
    badge: activePresetId === preset.id ? t('当前') : undefined,
    run: () => onSelect(preset),
  }));
}

export function createBilingualStyleCommands(
  idPrefix: string,
  activeStyle: BilingualPageTranslationStyle,
  onSelect: (style: BilingualPageTranslationStyle) => void | Promise<void>,
): CommandPaletteItem[] {
  return BILINGUAL_STYLE_OPTIONS.map((option) => ({
    id: `${idPrefix}-style-${option.value}`,
    label: t(option.label),
    group: t('双语样式'),
    icon: 'style',
    hint: t(option.hint),
    keywords: option.keywords,
    badge: activeStyle === option.value ? t('当前') : undefined,
    run: () => onSelect(option.value),
  }));
}

export function createTargetLanguageCommands(
  idPrefix: string,
  activeLanguage: string,
  onSelect: (language: SupportedTargetLanguage) => void | Promise<void>,
): CommandPaletteItem[] {
  return SUPPORTED_TARGET_LANGUAGES.map((lang) => ({
    id: `${idPrefix}-lang-${lang.value}`,
    label: lang.label,
    group: t('目标语言'),
    icon: 'language',
    keywords: ['language', 'lang', '语言', lang.value, lang.shortLabel, lang.label],
    badge: activeLanguage === lang.value ? t('当前') : undefined,
    run: () => onSelect(lang.value as SupportedTargetLanguage),
  }));
}
