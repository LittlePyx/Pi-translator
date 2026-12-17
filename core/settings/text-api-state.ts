import { getApiKey, getSettings } from './repository';
import { apiOriginPattern } from './api-access';

export type TextApiState = 'api' | 'api-permission' | 'ready';

/** An availability check never requests permission, probes the provider or returns credentials. */
export async function textApiState(profile?: { id: string; apiBaseUrl: string }): Promise<TextApiState> {
  if (!profile) {
    const settings = await getSettings();
    profile = settings.apiProfiles.find(item => item.id === settings.activeApiProfileId);
  }
  if (!profile || !await getApiKey(profile.id, profile.apiBaseUrl)) return 'api';
  const granted = await browser.permissions.contains({ origins: [apiOriginPattern(profile.apiBaseUrl)] });
  return granted ? 'ready' : 'api-permission';
}
