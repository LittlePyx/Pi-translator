import { describe, expect, it, vi } from 'vitest';
import { translateWithBrowserLocalTranslator } from '../core/translation/browser-local-translator';

describe('browser local on-device Translator fallback', () => {
  it('translates immediately when Chromium Built-in Translator pack is available and preserves LaTeX tokens', async () => {
    const destroy = vi.fn();
    const availability = vi.fn(async ({ sourceLanguage, targetLanguage }) =>
      sourceLanguage === 'en' && targetLanguage === 'zh-Hans' ? 'available' : 'unavailable',
    );
    const create = vi.fn(async () => ({
      translate: vi.fn(async (text: string) =>
        text
          .replace('The loss', '损失函数')
          .replace('converges linearly.', '线性收敛。')
          // Simulate local NMT inserting spaces inside placeholder brackets:
          .replace(/⟦(TEX_\d{4})⟧/gu, '⟦ $1 ⟧'),
      ),
      destroy,
    }));

    const result = await translateWithBrowserLocalTranslator(
      {
        text: 'The loss $\\mathcal{L}(x_i)$ converges linearly.',
        sourceLanguage: 'auto',
        targetLanguage: 'zh-CN',
        protectLatexSyntax: true,
      },
      { Translator: { availability, create } } as never,
    );

    expect(availability).toHaveBeenCalledWith({
      sourceLanguage: 'en',
      targetLanguage: 'zh-Hans',
    });
    expect(result).toEqual({
      translatedText: '损失函数 $\\mathcal{L}(x_i)$ 线性收敛。',
      detectedLanguage: 'en',
      warnings: [],
    });
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it.each([false, true])('rejects a missing non-empty paragraph, including at either end (LaTeX %s)', async (protectLatexSyntax) => {
    for (const missing of ['First', 'Middle', 'Last']) {
      const destroy = vi.fn();
      const translate = vi.fn(async (part: string) => part.trim() === missing ? ' \t' : '译文');
      await expect(translateWithBrowserLocalTranslator(
        { text: 'First\r\n \r\nMiddle\n\nLast', sourceLanguage: 'en', targetLanguage: 'zh-CN', protectLatexSyntax },
        { Translator: { availability: async () => 'available', create: async () => ({ translate, destroy }) } } as never,
      )).rejects.toMatchObject({ code: 'LOCAL_TRANSLATION_INCOMPLETE' });
      expect(destroy).toHaveBeenCalledTimes(1);
      expect(translate).toHaveBeenCalledTimes(['First', 'Middle', 'Last'].indexOf(missing) + 1);
    }
  });

  it('rejects invisible replies for a paragraph separated by the Unicode paragraph separator', async () => {
    const translate = vi.fn(async (part: string) => part === 'Second' ? '\u200b\u200f' : '第一段');
    await expect(translateWithBrowserLocalTranslator(
      { text: 'First\u2029Second', sourceLanguage: 'en', targetLanguage: 'zh-CN', protectLatexSyntax: true },
      { Translator: { availability: async () => 'available', create: async () => ({ translate }) } } as never,
    )).rejects.toMatchObject({ code: 'LOCAL_TRANSLATION_INCOMPLETE' });
    expect(translate).toHaveBeenCalledTimes(2);
  });

  it('keeps blank separators, sends only the prose and restores the formula', async () => {
    const translate = vi.fn(async (part: string) => part.replace('First', '首段').replace('Last', '末段'));
    const output = await translateWithBrowserLocalTranslator(
      { text: 'First $x$.\r\n \r\n\nLast.', sourceLanguage: 'en', targetLanguage: 'zh-CN', protectLatexSyntax: true },
      { Translator: { availability: async () => 'available', create: async () => ({ translate }) } } as never,
    );
    expect(output?.translatedText).toBe('首段 $x$.\r\n \r\n\n末段.');
    expect(translate).toHaveBeenCalledTimes(2);
  });

  it('never triggers unconsented model downloads when availability is downloadable or after-download', async () => {
    const create = vi.fn();
    const result = await translateWithBrowserLocalTranslator(
      {
        text: 'This paragraph would require downloading a large on-device model.',
        sourceLanguage: 'en',
        targetLanguage: 'zh-CN',
        protectLatexSyntax: false,
      },
      {
        Translator: {
          availability: vi.fn(async () => 'downloadable'),
          create,
        },
      } as never,
    );

    expect(result).toBeUndefined();
    expect(create).not.toHaveBeenCalled();
  });

  it('declines cleanly instead of corrupting formulas if local NMT drops a protected LaTeX token', async () => {
    const result = await translateWithBrowserLocalTranslator(
      {
        text: 'See \\cite{vaswani2017attention} for details.',
        sourceLanguage: 'en',
        targetLanguage: 'zh-CN',
        protectLatexSyntax: true,
      },
      {
        Translator: {
          availability: vi.fn(async () => 'available'),
          create: vi.fn(async () => ({
            translate: vi.fn(async () => '详见文献说明。'),
          })),
        },
      } as never,
    );

    expect(result).toBeUndefined();
  });

  it('supports Chinese-to-English local translation and legacy ai.translator readiness', async () => {
    const result = await translateWithBrowserLocalTranslator(
      {
        text: '本文提出了一种轻量级注意力机制。',
        sourceLanguage: 'auto',
        targetLanguage: 'en',
        protectLatexSyntax: true,
      },
      {
        ai: {
          translator: {
            canTranslate: vi.fn(async ({ sourceLanguage, targetLanguage }) =>
              sourceLanguage === 'zh-Hans' && targetLanguage === 'en' ? 'readily' : 'no',
            ),
            create: vi.fn(async () => ({
              translate: vi.fn(
                async () => 'This paper proposes a lightweight attention mechanism.',
              ),
            })),
          },
        },
      } as never,
    );

    expect(result).toEqual({
      translatedText: 'This paper proposes a lightweight attention mechanism.',
      detectedLanguage: 'zh',
      warnings: [],
    });
  });
});
