import type { ExtensionSettings, GeneralPageMode } from './schema';

export const ALL_GENERAL_PAGE_ORIGINS = ['http://*/*', 'https://*/*'] as const;
export const VISIBLE_TAB_CAPTURE_PERMISSION = '<all_urls>' as const;

export function isOverleafProjectUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'www.overleaf.com' &&
      parsed.pathname.startsWith('/project/')
    );
  } catch {
    return false;
  }
}

export function isBrowserProtectedStoreUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (host === 'chromewebstore.google.com') return true;
    if (host === 'chrome.google.com' && (parsed.pathname === '/webstore' || parsed.pathname.startsWith('/webstore/'))) {
      return true;
    }
    if (
      host === 'microsoftedge.microsoft.com' &&
      (parsed.pathname === '/addons' || parsed.pathname.startsWith('/addons/'))
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function isBrowserNewTabUrl(url: string): boolean {
  const trimmed = url.trim().toLowerCase();
  if (trimmed === 'about:blank' || trimmed === 'about:newtab') return true;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'chrome:' && parsed.protocol !== 'edge:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'newtab' || host === 'new-tab-page' || host === 'startpageshared';
  } catch {
    return false;
  }
}

export function isInjectableWebUrl(url: string): boolean {
  try {
    const protocol = new URL(url).protocol;
    if (protocol !== 'http:' && protocol !== 'https:') return false;
    return !isBrowserProtectedStoreUrl(url);
  } catch {
    return false;
  }
}

export function normalizeSiteEntry(value: string): string | undefined {
  const trimmed = value.trim().toLowerCase();
  if (!trimmed) return undefined;

  const withoutWildcard = trimmed.replace(/^\*\./, '');
  try {
    const parsed = new URL(
      withoutWildcard.includes('://') ? withoutWildcard : `https://${withoutWildcard}`,
    );
    const hostname = parsed.hostname.replace(/^\*\./, '');
    if (!hostname || hostname.includes('*') || hostname.includes(' ')) return undefined;
    return hostname;
  } catch {
    return undefined;
  }
}

export function normalizeSiteAllowlist(values: Iterable<string>): string[] {
  return [
    ...new Set(
      [...values]
        .map(normalizeSiteEntry)
        .filter((value): value is string => Boolean(value)),
    ),
  ].sort();
}

export function siteAllowlistToMatchPatterns(siteAllowlist: Iterable<string>): string[] {
  return normalizeSiteAllowlist(siteAllowlist).flatMap((hostname) => {
    const hostPattern =
      hostname === 'localhost' || /^[\d.]+$/.test(hostname)
        ? hostname
        : `*.${hostname}`;
    return [`http://${hostPattern}/*`, `https://${hostPattern}/*`];
  });
}

export function getAutoInjectionPatterns(
  mode: GeneralPageMode,
  siteAllowlist: Iterable<string>,
): string[] {
  if (mode === 'all-sites') return [...ALL_GENERAL_PAGE_ORIGINS];
  if (mode === 'allowlist') return siteAllowlistToMatchPatterns(siteAllowlist);
  return [];
}

export function isGeneralPageAllowed(
  url: string,
  settings: Pick<ExtensionSettings, 'generalPageMode' | 'siteAllowlist'>,
): boolean {
  if (!isInjectableWebUrl(url) || isOverleafProjectUrl(url)) return false;
  if (settings.generalPageMode === 'off') return false;
  if (
    settings.generalPageMode === 'on-demand' ||
    settings.generalPageMode === 'all-sites'
  ) {
    return true;
  }

  const hostname = new URL(url).hostname.toLowerCase();
  return normalizeSiteAllowlist(settings.siteAllowlist).some(
    (allowed) => hostname === allowed || hostname.endsWith(`.${allowed}`),
  );
}
