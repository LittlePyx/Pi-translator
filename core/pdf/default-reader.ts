import { parsePdfSourceUrl } from './source';

export const DEFAULT_PDF_READER_KEY = 'piDefaultPdfReaderV1';
export const PDF_READER_PERMISSION = 'declarativeNetRequestWithHostAccess' as const;
export const PDF_READER_PERMISSIONS: [typeof PDF_READER_PERMISSION, 'webNavigation'] = [PDF_READER_PERMISSION, 'webNavigation'];
export const PDF_READER_ORIGINS = ['<all_urls>'];
export const PDF_REDIRECT_RULE_IDS = Array.from({ length: 16 }, (_, index) => 71001 + index);
export const PDF_HEADER_PROBE_ID = 71009;
export const PDF_BYPASS_RULE_BASE = 72000;

type Rule = NonNullable<Parameters<typeof browser.declarativeNetRequest.updateDynamicRules>[0]['addRules']>[number];

/** DNR cannot URL-encode its match. Keep the whole original URL after a fixed marker. */
export function redirectedPdfSource(search: string, hash = ''): URL | undefined {
  if (!search.startsWith('?source:')) return undefined;
  return safePdfSource(search.slice(8) + hash);
}

export function safePdfSource(value: unknown): URL | undefined {
  if (typeof value !== 'string' || value.length > 16_384) return undefined;
  const url = parsePdfSourceUrl(value);
  return url && !url.username && !url.password ? url : undefined;
}

export function defaultPdfRedirectRules(gateway: string): Rule[] {
  const mainFrame = ['main_frame'] as const;
  const redirect = { type: 'redirect' as const, redirect: { regexSubstitution: `${gateway}?source:\\0` } };
  return [
    {
      id: 71001, priority: 30, action: { type: 'allow' },
      condition: { regexFilter: '^https?://', resourceTypes: [...mainFrame],
        responseHeaders: [{ header: 'content-disposition', values: ['attachment*'] }] },
    },
    {
      // These links can depend on a one-use token, a request body or an embedded editor.
      id: 71002, priority: 30, action: { type: 'allow' },
      condition: { requestDomains: ['overleaf.com'],
        resourceTypes: [...mainFrame] },
    },
    {
      id: 71003, priority: 10, action: redirect,
      condition: { regexFilter: '^https?://.*$', requestMethods: ['get'], resourceTypes: [...mainFrame],
        responseHeaders: [{ header: 'content-type', values: ['application/pdf', 'application/pdf;*', 'application/x-pdf'] }] },
    },
    // Separate simple filters stay within Chromium's 2KB compiled-regex limit.
    ...['token=', 'signature=', 'credential=', 'x-amz-', 'x-goog-', 'download=',
      'response-content-disposition=', 'sig=', 'auth=', 'policy='].map((urlFilter, index): Rule => ({
      id: 71005 + index, priority: 30, action: { type: 'allow' },
      condition: { urlFilter, resourceTypes: [...mainFrame] },
    })),
    {
      id: 71015, priority: 10, action: redirect,
      condition: { regexFilter: '^https?://[^?#]*\\.pdf([?].*)?$', requestMethods: ['get'], resourceTypes: [...mainFrame],
        responseHeaders: [{ header: 'content-type', values: ['application/octet-stream', 'application/octet-stream;*'] }] },
    },
  ];
}

export function nativePdfBypassRule(tabId: number): Rule {
  if (!Number.isSafeInteger(tabId) || tabId < 0) throw new Error('Invalid PDF tab');
  // A tab-scoped session rule leaves the source URL (including signed query values) intact.
  // The tab is dedicated to the native reader until it is closed.
  return { id: PDF_BYPASS_RULE_BASE + tabId, priority: 100, action: { type: 'allow' },
    condition: { tabIds: [tabId], resourceTypes: ['main_frame'] } };
}

export interface DefaultPdfReaderStatus {
  enabled: boolean;
  active: boolean;
  fileAccess: boolean;
}
