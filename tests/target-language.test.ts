import { describe, expect, it } from 'vitest';
import { isLikelyTargetLanguage } from '../core/language/target-language';

describe('target language detection', () => {
  it('detects Chinese prose but keeps short and mixed selections visible', () => {
    expect(isLikelyTargetLanguage('这是一段用于测试的中文内容。', 'zh-CN')).toBe(true);
    expect(isLikelyTargetLanguage('這是一段用於測試的繁體中文內容。', 'zh-TW')).toBe(true);
    expect(isLikelyTargetLanguage('中文', 'zh-CN')).toBe(false);
    expect(isLikelyTargetLanguage('中文 translation example', 'zh-CN')).toBe(false);
  });

  it('requires Japanese kana or Korean Hangul instead of treating Han text as either', () => {
    expect(
      isLikelyTargetLanguage('これは翻訳済みの日本語テキストです。', 'ja'),
    ).toBe(true);
    expect(isLikelyTargetLanguage('这是中文内容', 'ja')).toBe(false);
    expect(
      isLikelyTargetLanguage('이것은 이미 한국어로 번역된 텍스트입니다.', 'ko'),
    ).toBe(true);
    expect(isLikelyTargetLanguage('这是中文内容', 'ko')).toBe(false);
  });

  it('distinguishes common English, German, French, and Spanish prose', () => {
    expect(
      isLikelyTargetLanguage(
        'This is a short example of the text that is already in English.',
        'en',
      ),
    ).toBe(true);
    expect(
      isLikelyTargetLanguage(
        'Das ist ein Beispiel für einen Text, der bereits auf Deutsch ist.',
        'de',
      ),
    ).toBe(true);
    expect(
      isLikelyTargetLanguage(
        'Ceci est un exemple de texte qui est déjà écrit en français.',
        'fr',
      ),
    ).toBe(true);
    expect(
      isLikelyTargetLanguage(
        'Este es un ejemplo de texto que ya está en español.',
        'es',
      ),
    ).toBe(true);
  });

  it('does not guess unsupported languages or ambiguous short Latin text', () => {
    expect(isLikelyTargetLanguage('Safe code browsing', 'en')).toBe(false);
    expect(isLikelyTargetLanguage('Texto de ejemplo', 'es')).toBe(false);
    expect(isLikelyTargetLanguage('Questo è un esempio di testo italiano.', 'it')).toBe(false);
  });
});
