import { describe, expect, it } from 'vitest';
import { ENGLISH_UI } from '../core/i18n/english-ui';
import {
  browserBrandCopy,
  browserExtensionDetailsUrl,
  browserExtensionsUrl,
  browserPdfPlaceholderUrl,
  browserShortcutsUrl,
  resolveBrowserBrand,
} from '../core/platform/browser-brand';

describe('browser brand platform helpers', () => {
  it('detects explicit build targets before user-agent heuristics', () => {
    expect(resolveBrowserBrand({ buildTarget: 'chrome', userAgent: 'Mozilla/5.0 Edg/131.0' })).toBe('chrome');
    expect(resolveBrowserBrand({ buildTarget: 'edge', userAgent: 'Mozilla/5.0 Chrome/131.0' })).toBe('edge');
  });

  it('distinguishes Edge and Chrome user agents while keeping Edge as default baseline', () => {
    expect(resolveBrowserBrand({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
    })).toBe('edge');
    expect(resolveBrowserBrand({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
    })).toBe('chrome');
    expect(resolveBrowserBrand({})).toBe('edge');
  });

  it('constructs browser-native management, shortcut and PDF placeholder URLs', () => {
    expect(browserExtensionsUrl('chrome')).toBe('chrome://extensions');
    expect(browserExtensionDetailsUrl('abc123', 'chrome')).toBe('chrome://extensions/?id=abc123');
    expect(browserShortcutsUrl('chrome')).toBe('chrome://extensions/shortcuts');
    expect(browserPdfPlaceholderUrl('chrome')).toBe('chrome://pdf-viewer');

    expect(browserExtensionsUrl('edge')).toBe('edge://extensions');
    expect(browserExtensionDetailsUrl('abc123', 'edge')).toBe('edge://extensions/?id=abc123');
    expect(browserShortcutsUrl('edge')).toBe('edge://extensions/shortcuts');
    expect(browserPdfPlaceholderUrl('edge')).toBe('edge://pdf');
  });

  it('provides English UI translations and zero cross-brand leakage for all browser-specific strings', () => {
    for (const [key, value] of Object.entries(browserBrandCopy('chrome'))) {
      expect(value, `chrome.${key}`).not.toMatch(/\bEdge\b|edge:\/\//i);
    }
    for (const [key, value] of Object.entries(browserBrandCopy('edge'))) {
      expect(value, `edge.${key}`).not.toMatch(/\bChrome\b|chrome:\/\//i);
    }
    for (const brand of ['edge', 'chrome'] as const) {
      const copy = browserBrandCopy(brand);
      for (const [key, value] of Object.entries(copy)) {
        if (key === 'nativeReaderNoSelectionImagePrefix') {
          expect(ENGLISH_UI[`${value}{{0}}。`], `${brand}.${key}`).toBeTruthy();
        } else {
          expect(ENGLISH_UI[value], `${brand}.${key}: ${value}`).toBeTruthy();
        }
      }
    }
  });
});
