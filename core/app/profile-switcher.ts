import { t } from '../i18n/ui-language';
import type { ApiProfile, ExtensionSettings } from '../settings/schema';
import type { CommandPaletteItem } from '../../ui/command-palette';

export interface SwitchableProfileSummary {
  id: string;
  name: string;
  model: string;
  active: boolean;
}

export function summarizeSwitchableProfiles(
  settings: Pick<ExtensionSettings, 'apiProfiles' | 'activeApiProfileId'>,
): SwitchableProfileSummary[] {
  const seen = new Set<string>();
  const list: SwitchableProfileSummary[] = [];
  for (const profile of settings.apiProfiles ?? []) {
    if (!profile?.id || seen.has(profile.id)) continue;
    seen.add(profile.id);
    list.push({
      id: profile.id,
      name: profile.name.trim() || profile.model.trim() || profile.id,
      model: profile.model.trim(),
      active: profile.id === settings.activeApiProfileId,
    });
  }
  return list;
}

export function formatProfileOptionLabel(profile: Pick<ApiProfile, 'name' | 'model'>): string {
  const name = profile.name.trim();
  const model = profile.model.trim();
  if (name && model && !name.toLowerCase().includes(model.toLowerCase())) {
    return `${name} · ${model}`;
  }
  return name || model || 'API';
}

export function createProfileSwitchCommands(
  idPrefix: string,
  profiles: readonly SwitchableProfileSummary[],
  onSelect: (profileId: string) => void | Promise<void>,
): CommandPaletteItem[] {
  if (profiles.length < 2) return [];
  return profiles.map((profile) => ({
    id: `${idPrefix}-profile-${profile.id}`,
    label: `${t('切换模型')}：${profile.name}`,
    group: t('模型配置'),
    icon: 'settings',
    hint: profile.model || undefined,
    badge: profile.active ? t('当前') : undefined,
    keywords: ['model', 'profile', 'api', 'switch', '模型', '配置', '切换', profile.name, profile.model],
    run: () => onSelect(profile.id),
  }));
}
