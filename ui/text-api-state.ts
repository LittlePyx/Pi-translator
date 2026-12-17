import type { RuntimeMessage, RuntimeResponse } from '../core/messaging/messages';
import type { TextApiState } from '../core/settings/text-api-state';

/** Content scripts only receive which action to offer. */
export async function readTextApiState(): Promise<TextApiState | undefined> {
  try {
    const status = await browser.runtime.sendMessage({
      type: 'GET_TEXT_API_STATE',
    } satisfies RuntimeMessage) as RuntimeResponse<TextApiState> | undefined;
    if (status?.ok) return status.data;
  } catch { /* Leave the local result available after an extension reload. */ }
}
