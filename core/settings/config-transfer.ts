import {validateGlossaryProfiles,validateGlossaryProfileSettings} from './glossary-profiles';
import {normalizePurposePreferences} from './purpose-preferences';
import { normalizeGlossaryEntries } from '../translation/glossary';
import { normalizeModelPrices } from '../translation/cost-estimate';
import { normalizeApiBaseUrl } from './api-access';
import { normalizeSiteAllowlist } from './site-access';
import { normalizePdfRegionShortcutKey } from '../pdf/region-shortcuts';
import type { ApiProfile, ExtensionSettings } from './schema';
import { normalizeSiteReadingPreferences, type SiteReadingPreferences } from './site-reading-preferences';
import type { UiLanguagePreference } from '../i18n/ui-language';

const CONFIG_FORMAT = 'pi-translator-settings';
const CONFIG_VERSION = 2;

export interface ConfigurationReadingPreferences {
  sites: SiteReadingPreferences;
  uiLanguage: UiLanguagePreference;
}

/** Version 1 has no reading preferences: importing it must leave local choices alone. */
export function importConfigurationReadingPreferences(input: string): ConfigurationReadingPreferences | undefined {
  const envelope = record(JSON.parse(input));
  if (envelope.version === 1 || envelope.readingPreferences === undefined) return undefined;
  const source = record(envelope.readingPreferences);
  const sites = record(source.sites);
  const normalized = normalizeSiteReadingPreferences(sites);
  if (Object.keys(sites).length !== Object.keys(normalized).length ||
    !['auto', 'zh-CN', 'en'].includes(String(source.uiLanguage))) {
    throw new Error('配置中的网站偏好或界面语言无效。');
  }
  return { sites: normalized, uiLanguage: source.uiLanguage as UiLanguagePreference };
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('配置文件格式不正确。');
  }
  return value as Record<string, unknown>;
}

function oneOf<T extends string>(value: unknown, values: readonly T[], fallback: T): T {
  return typeof value === 'string' && values.includes(value as T) ? value as T : fallback;
}

export function exportSettingsConfiguration(settings: ExtensionSettings, readingPreferences?: ConfigurationReadingPreferences): string {
  const activeApiProfileIndex = Math.max(
    0,
    settings.apiProfiles.findIndex((profile) => profile.id === settings.activeApiProfileId),
  );
  const visionApiProfileIndex = settings.apiProfiles.findIndex(
    (profile) => profile.id === settings.visionApiProfileId,
  );
  return JSON.stringify({
    format: CONFIG_FORMAT,
    version: CONFIG_VERSION,
    exportedAt: new Date().toISOString(),
    containsApiKeys: false,
    ...(readingPreferences ? { readingPreferences: {
      sites: normalizeSiteReadingPreferences(readingPreferences.sites),
      uiLanguage: readingPreferences.uiLanguage,
    } } : {}),
    settings: {
      modelPrices: normalizeModelPrices(settings.modelPrices),
      apiProfiles: settings.apiProfiles.map(({ name, apiBaseUrl, model }) => ({
        name,
        apiBaseUrl,
        model,
      })),
      activeApiProfileIndex,
      visionApiProfileIndex,
      visionModel: settings.visionModel,
      sourceLanguage: settings.sourceLanguage,
      targetLanguage: settings.targetLanguage,
      style: settings.style,
      contentMode: settings.contentMode,
      showFloatingButtonOnOverleaf: settings.showFloatingButtonOnOverleaf,
      hideFloatingButtonForTargetLanguage: settings.hideFloatingButtonForTargetLanguage,
      generalPageMode: settings.generalPageMode,
      siteAllowlist: settings.siteAllowlist,
      enableContextMenu: settings.enableContextMenu,
      academicGlossary: settings.academicGlossary,
      ...validateGlossaryProfiles(settings),
      ...(settings.purposePreferences!==undefined?{purposePreferences:normalizePurposePreferences(settings.purposePreferences)!}:{}),
      rememberRecentTranslations: settings.rememberRecentTranslations,
      enableSessionCache: settings.enableSessionCache,
      historyLimit: settings.historyLimit,
      sentenceAlignmentDefault: settings.sentenceAlignmentDefault,
      autoRenderLatex: settings.autoRenderLatex,
      sidebarMode: settings.sidebarMode,
      sidebarSide: settings.sidebarSide,
      sidebarWidth: settings.sidebarWidth,
      contextMode: settings.contextMode,
      ...(settings.paragraphShortcut&&settings.paragraphShortcut!=='off'?{paragraphShortcut:settings.paragraphShortcut}:{}),
      ...(settings.quickTranslateKeyEnabled===false?{quickTranslateKeyEnabled:false}:{}),
      enableStreaming: settings.enableStreaming,
      protectSensitiveFields: settings.protectSensitiveFields,
      pdfKeyboardShortcutsEnabled: settings.pdfKeyboardShortcutsEnabled,
      pdfRegionShortcutKey: settings.pdfRegionShortcutKey,
    },
  }, null, 2);
}

export function importSettingsConfiguration(
  input: string,
  current: ExtensionSettings,
): ExtensionSettings {
  let parsed: unknown;
  try {
    parsed = JSON.parse(input);
  } catch {
    throw new Error('配置文件不是有效的 JSON。');
  }
  const envelope = record(parsed);
  if (envelope.format !== CONFIG_FORMAT || ![1, CONFIG_VERSION].includes(Number(envelope.version)) || typeof envelope.version !== 'number') {
    throw new Error('这不是受支持的 Pi Translator 配置文件。');
  }
  importConfigurationReadingPreferences(input);
  const source = record(envelope.settings);
  if (!Array.isArray(source.apiProfiles) || !source.apiProfiles.length) {
    throw new Error('配置文件中没有翻译 API 配置。');
  }
  const apiProfiles = source.apiProfiles.slice(0, 6).map((value, index): ApiProfile => {
    const profile = record(value);
    const name = typeof profile.name === 'string'
      ? profile.name.trim().slice(0, 30)
      : `导入接口 ${index + 1}`;
    const model = typeof profile.model === 'string' ? profile.model.trim() : '';
    if (!model) throw new Error(`第 ${index + 1} 个 API 配置缺少模型名称。`);
    return {
      id: crypto.randomUUID(),
      name: name || `导入接口 ${index + 1}`,
      apiBaseUrl: normalizeApiBaseUrl(String(profile.apiBaseUrl ?? '')),
      model,
    };
  });
  const requestedIndex = typeof source.activeApiProfileIndex === 'number'
    ? Math.round(source.activeApiProfileIndex)
    : 0;
  const active = apiProfiles[Math.min(apiProfiles.length - 1, Math.max(0, requestedIndex))]!;
  const requestedVisionIndex = typeof source.visionApiProfileIndex === 'number'
    ? Math.round(source.visionApiProfileIndex)
    : -1;
  const visionProfile = requestedVisionIndex >= 0
    ? apiProfiles[Math.min(apiProfiles.length - 1, requestedVisionIndex)]
    : undefined;
  const historyLimit = source.historyLimit === 10 || source.historyLimit === 20 ? source.historyLimit : 5;
  const sidebarWidth = typeof source.sidebarWidth === 'number' && Number.isFinite(source.sidebarWidth)
    ? Math.min(640, Math.max(320, Math.round(source.sidebarWidth)))
    : current.sidebarWidth;
  const glossary = Array.isArray(source.academicGlossary)
    ? normalizeGlossaryEntries(source.academicGlossary.flatMap((entry) => {
        if (!entry || typeof entry !== 'object') return [];
        const item = entry as Record<string, unknown>;
        return typeof item.source === 'string' && typeof item.target === 'string'
          ? [{ source: item.source, target: item.target }]
          : [];
      }))
    : [];
  const importedProfiles=validateGlossaryProfiles(source);
  const result:ExtensionSettings={
    ...current,
    modelPrices: normalizeModelPrices(source.modelPrices),
    schemaVersion: 8,
    provider: 'openai-compatible',
    apiProfiles,
    activeApiProfileId: active.id,
    visionApiProfileId: visionProfile?.id ?? '',
    visionModel:
      typeof source.visionModel === 'string' && source.visionModel.trim()
        ? source.visionModel.trim()
        : current.visionModel,
    apiBaseUrl: active.apiBaseUrl,
    model: active.model,
    apiKeyStorage: 'session',
    sourceLanguage: typeof source.sourceLanguage === 'string' ? source.sourceLanguage : 'auto',
    targetLanguage: typeof source.targetLanguage === 'string' ? source.targetLanguage : current.targetLanguage,
    style: oneOf(source.style, ['academic', 'general', 'literal'] as const, 'academic'),
    contentMode: oneOf(source.contentMode, ['auto', 'plain', 'latex'] as const, 'auto'),
    showFloatingButtonOnOverleaf: source.showFloatingButtonOnOverleaf !== false,
    hideFloatingButtonForTargetLanguage: source.hideFloatingButtonForTargetLanguage !== false,
    generalPageMode: oneOf(source.generalPageMode, ['off', 'on-demand', 'allowlist', 'all-sites'] as const, 'on-demand'),
    siteAllowlist: Array.isArray(source.siteAllowlist)
      ? normalizeSiteAllowlist(source.siteAllowlist.filter((value): value is string => typeof value === 'string'))
      : [],
    enableContextMenu: source.enableContextMenu !== false,
    academicGlossary: glossary,
    // Older files do not replace newer local schemes or document bindings.
    ...importedProfiles,
    ...(source.purposePreferences!==undefined?{purposePreferences:normalizePurposePreferences(source.purposePreferences)!}:{}),
    rememberRecentTranslations: source.rememberRecentTranslations !== false,
    enableSessionCache: source.enableSessionCache !== false,
    historyLimit,
    sentenceAlignmentDefault: source.sentenceAlignmentDefault === true,
    autoRenderLatex: source.autoRenderLatex !== false,
    sidebarMode: source.sidebarMode === 'browser' ? 'browser' : 'floating',
    sidebarSide: source.sidebarSide === 'left' ? 'left' : 'right',
    sidebarWidth,
    contextMode: oneOf(source.contextMode, ['off', 'sentence', 'paragraph'] as const, 'off'),
    enableStreaming: source.enableStreaming !== false,
    protectSensitiveFields: source.protectSensitiveFields !== false,
    ...(source.paragraphShortcut==='alt'||source.paragraphShortcut==='shift'?{paragraphShortcut:source.paragraphShortcut}:{}),
    ...(source.quickTranslateKeyEnabled===false?{quickTranslateKeyEnabled:false}:{}),
    pdfKeyboardShortcutsEnabled: source.pdfKeyboardShortcutsEnabled !== false,
    pdfRegionShortcutKey: normalizePdfRegionShortcutKey(source.pdfRegionShortcutKey),
    onboardingCompleted: true,
  };
  validateGlossaryProfileSettings(result);
  return result;
}
