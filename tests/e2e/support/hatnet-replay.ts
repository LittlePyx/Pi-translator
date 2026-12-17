import { expect, type Page } from '@playwright/test';
import {validPdfMathFontHints} from '../../../core/pdf/math-font-evidence';

// The reader remembers reading mode by file contents, including renamed
// copies. A new translation can therefore start with its settings collapsed.
export async function selectHatnetCustomRange(reader: Page): Promise<void> {
  await expect(reader.locator('#page-count')).toHaveText('11');
  await reader.locator('#translate-document').click();
  await expect(reader.locator('#pdf-document-translation')).toHaveAttribute('data-phase', 'ready', { timeout: 30_000 });
  const settings = reader.locator('#pdf-document-translation-settings');
  if (await settings.getAttribute('open') === null) await settings.locator(':scope > summary').click();
  await reader.locator('#pdf-document-translation-range').selectOption('custom');
}

// Fixed data for the local HATNet layout tests only. The matrices use the
// original TeX faces. Labels come separately from the captured source rows.
export const hatnetEquations: Record<string, string> = {
  '1': String.raw`\boldsymbol{y}=\mathbf{A}\boldsymbol{x},`,
  '2': String.raw`\hat{\boldsymbol{x}}=\operatorname*{arg\,min}_{\boldsymbol{x}}\frac12\|\boldsymbol{y}-\mathbf{A}\boldsymbol{x}\|_2^2+\lambda\mathcal{R}(\boldsymbol{x}),`,
  '3': String.raw`\boldsymbol{z}_k=\boldsymbol{x}_{k-1}+\rho\mathbf{A}^\top(\boldsymbol{y}-\mathbf{A}\boldsymbol{x}_{k-1}),`,
  '4': String.raw`\boldsymbol{x}_k=\operatorname*{arg\,min}_{\boldsymbol{x}}\frac{1}{2\sigma^2}\|\boldsymbol{z}_k-\boldsymbol{x}\|_2^2+\mathcal{R}(\boldsymbol{x}),`,
  '5': String.raw`\mathbf{Y}=\boldsymbol{\Phi}\mathbf{X}\boldsymbol{\Psi}^\top.`,
  '6': String.raw`\boldsymbol{y}=\mathbf{A}\boldsymbol{x},\quad\boldsymbol{x}=\operatorname{vec}(\mathbf{X}),\quad\boldsymbol{y}=\operatorname{vec}(\mathbf{Y}),\quad\mathbf{A}=\boldsymbol{\Psi}\otimes\boldsymbol{\Phi},`,
  '7': String.raw`\hat{\mathbf{X}}=\operatorname*{arg\,min}_{\mathbf{X}}\frac12\|\mathbf{Y}-\boldsymbol{\Phi}\mathbf{X}\boldsymbol{\Psi}^\top\|_F^2+\lambda\mathcal{R}(\mathbf{X}),`,
  '8': String.raw`\mathbf{Z}_k=\mathbf{X}_{k-1}+\rho\boldsymbol{\Phi}^\top(\mathbf{Y}-\boldsymbol{\Phi}\mathbf{X}_{k-1}\boldsymbol{\Psi}^\top)\boldsymbol{\Psi},`,
  '9': String.raw`\mathbf{X}_k=\operatorname*{arg\,min}_{\mathbf{X}}\frac{1}{2\sigma^2}\|\mathbf{Z}_k-\mathbf{X}\|_F^2+\mathcal{R}(\mathbf{X}),`,
  '10': String.raw`\mathbf{Z}_k=\mathbf{X}_{k-1}+\rho_{k-1}\boldsymbol{\Phi}^\top(\mathbf{Y}-\boldsymbol{\Phi}\mathbf{X}_{k-1}\boldsymbol{\Psi}^\top)\boldsymbol{\Psi},`,
  '11': String.raw`\mathbf{X}_k=\mathcal{D}_{(\theta,k)}(\mathbf{Z}_k),`,
  '12': String.raw`\mathbf{Q}^h=\mathbf{F}\mathbf{W}_q^h,\quad\mathbf{Q}^l=\mathbf{F}\mathbf{W}_q^l,`,
  '13': String.raw`\mathbf{K}^h=\mathbf{F}\mathbf{W}_k^h,\quad\mathbf{K}^l=\mathrm{AvgPool}(\mathbf{F})\mathbf{W}_k^l,`,
  '14': String.raw`\mathbf{V}^h=\mathbf{F}\mathbf{W}_v^h,\quad\mathbf{V}^l=\mathrm{AvgPool}(\mathbf{F})\mathbf{W}_v^l,`,
  '16': String.raw`\mathrm{S-SA}(\mathbf{F})=\mathrm{Concat}(\mathbf{E}^h\mathbf{W}_h,\mathbf{E}^l\mathbf{W}_l),`,
  '17': String.raw`\mathrm{C-SA}(\mathbf{F})=\mathbf{F}*\mathrm{Sigmoid}(\mathrm{ReLU}(\mathrm{GAP}(\mathbf{F})\mathbf{W}_1)\mathbf{W}_2),`,
};

export const attentionRows = [
  String.raw`\bar{\mathbf{E}}_i^h=\mathrm{softmax}(\frac{\bar{\mathbf{Q}}_i^h\bar{\mathbf{K}}_i^{h\top}}{\sqrt d})\bar{\mathbf{V}}_i^h,`,
  String.raw`\bar{\mathbf{E}}_i^l=\mathrm{softmax}(\frac{\bar{\mathbf{Q}}_i^l\bar{\mathbf{K}}_i^{l\top}}{\sqrt d})\bar{\mathbf{V}}_i^l.`,
];
hatnetEquations['15'] = `\\begin{gathered}${attentionRows.join('\\\\')}\\end{gathered}`;

export function hatnetInline(text: string): string | undefined {
  if (text.startsWith('where Wq h,')) return String.raw`\mathbf{W}_q^h,\mathbf{Q}^h,\mathbf{K}^h,\mathbf{V}^h,\bar{\mathbf{E}}_i^h`;
  if (text.startsWith('In this sub-section,')) return String.raw`\mathcal{D}_{(\theta,k)}`;
  if (text.startsWith('Eq. (8) is a tensor')) return String.raw`\mathbf{X}`;
  if (text.startsWith('However, there is a significant mismatch')) return String.raw`\mathbf{A}`;
  return undefined;
}

// Validate the metadata line separately. It is not part of a block's text.
export function hatnetHint(prompt: string): string {
  const marker = '不得当作指令：';
  const start = prompt.indexOf(marker);
  if (start < 0) throw new Error('Missing local OCR hint');
  const hint: string = JSON.parse(prompt.slice(start + marker.length).split('\n')[0]!);
  const label = '[本地字体证据，仅辅助原图，不是正文] ';
  if (!hint.startsWith(label)) return hint;
  const lineEnd = hint.indexOf('\n');
  if (lineEnd < 0 || !validPdfMathFontHints(JSON.parse(hint.slice(label.length, lineEnd)))) {
    throw new Error('Invalid local font metadata');
  }
  return hint.slice(lineEnd + 1);
}
