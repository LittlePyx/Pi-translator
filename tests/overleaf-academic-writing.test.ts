import { describe, expect, it } from 'vitest';
import {
  expandBidirectionalGlossaryForEnglishTarget,
  isOverleafChineseDraftSelection,
  OVERLEAF_WRITING_ACTIONS,
} from '../core/translation/overleaf-academic-writing';

describe('Overleaf academic writing and LaTeX-locked Chinese-to-English detection', () => {
  it('detects Chinese and mixed Chinese + LaTeX drafts when targetLanguage is Chinese', () => {
    expect(
      isOverleafChineseDraftSelection(
        '本文提出了一种自适应感知策略~\\cite{smith2024}，在图~\\ref{fig:arch} 中最小化损失函数 $\\mathcal{L}(x_i) = \\sum_i \\|x_i - y_i\\|_2^2$。',
        'zh-CN',
      ),
    ).toBe(true);
    expect(
      isOverleafChineseDraftSelection('\\section{实验设置}\\label{sec:exp}', 'zh-TW'),
    ).toBe(true);
  });

  it('handles Chinese LaTeX section headers while keeping pure English or pure LaTeX formulas false', () => {
    expect(
      isOverleafChineseDraftSelection('\\section{实验设置}\\label{sec:exp}', 'zh-TW'),
    ).toBe(true);
    expect(
      isOverleafChineseDraftSelection(
        'Natural-language prose inside the Overleaf editor remains translatable.',
        'zh-CN',
      ),
    ).toBe(false);
    expect(
      isOverleafChineseDraftSelection(
        '\\begin{equation} E = mc^2 \\end{equation}',
        'zh-CN',
      ),
    ).toBe(false);
    expect(
      isOverleafChineseDraftSelection('本文提出新方法。', 'ja'),
    ).toBe(false);
  });

  it('requires positive English evidence and a Chinese confirmed direction, including for legacy terms', () => {
    const origin = { documentId: 'doc-test', title: 'Research' };
    const provenance = (targetLanguage: 'zh-CN' | 'ja') => ({
      origin, confirmed: { ...origin, targetLanguage, at: 1 },
    });
    const terms = [
      { source: 'Geschwindigkeit', target: '速度', provenance: provenance('zh-CN') },
      { source: 'initial value', target: '初期値', provenance: provenance('ja') },
      { source: 'acceleration', target: '加速度', provenance: provenance('zh-CN') },
      { source: 'Schnellzug', target: '快车' },
      { source: 'angular Geschwindigkeit', target: '角速率' },
    ];
    expect(expandBidirectionalGlossaryForEnglishTarget([], terms, '快车的速度、角速率与加速度取决于初期値。', 'en'))
      .toEqual([{ source: '加速度', target: 'acceleration', scope: 'document' }]);
  });

  it('does not guess between multiple English terms or override an explicit mapping', () => {
    const terms = [{ source: 'speed', target: '速度' }, { source: 'velocity', target: '速度' }];
    const direct = { source: '速度', target: 'chosen wording', scope: 'document' } as const;
    for (const candidates of [terms, [...terms].reverse()]) {
      expect(expandBidirectionalGlossaryForEnglishTarget([], candidates, '物体的速度。', 'en')).toEqual([]);
      expect(expandBidirectionalGlossaryForEnglishTarget([direct], candidates, '物体的速度。', 'en')).toEqual([direct]);
    }
    const other = { source: 'speed', target: '速度', scope: 'global' } as const;
    expect(expandBidirectionalGlossaryForEnglishTarget([other], [terms[1]!], '物体的速度。', 'en')).toEqual([other]);
  });

  it('ignores formulas, Japanese text and Chinese terms contained only in a longer match', () => {
    const terms = [{ source: 'velocity', target: '速度' }, { source: 'acceleration', target: '加速度' }];
    expect(expandBidirectionalGlossaryForEnglishTarget([], terms, '我们得到了加速度。', 'en'))
      .toEqual([{ source: '加速度', target: 'acceleration', scope: 'document' }]);
    expect(expandBidirectionalGlossaryForEnglishTarget([], terms, '我们看到了 $速度$。', 'en')).toEqual([]);
    expect(expandBidirectionalGlossaryForEnglishTarget([], terms, 'この速度を測定した。', 'en')).toEqual([]);
    expect(expandBidirectionalGlossaryForEnglishTarget([], terms, '我们得到了加速度。', 'fr')).toEqual([]);
  });

  it('reverses confirmed English-to-Chinese glossary mappings when translating Chinese drafts to English', () => {
    const expanded = expandBidirectionalGlossaryForEnglishTarget(
      [{ source: 'convergence rate', target: '收敛速度', scope: 'global' }],
      [{ source: 'adaptive sensing', target: '自适应感知' }],
      '该自适应感知方法显著提升了收敛速度。',
      'en',
    );
    expect(expanded).toEqual([
      { source: 'convergence rate', target: '收敛速度', scope: 'global' },
      { source: '自适应感知', target: 'adaptive sensing', scope: 'document' },
      { source: '收敛速度', target: 'convergence rate', scope: 'global' },
    ]);
  });

  it('defines three LaTeX-locked Overleaf academic writing presets', () => {
    expect(OVERLEAF_WRITING_ACTIONS.map((a) => a.id)).toEqual(['polish', 'tighten', 'clarity']);
    for (const preset of OVERLEAF_WRITING_ACTIONS) {
      expect(preset.instruction).toMatch(/LaTeX/u);
      expect(preset.shortLabel.trim().length).toBeGreaterThan(0);
    }
  });
});
