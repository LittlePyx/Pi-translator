import type { NoteSummaryPoint } from '../content/note-summary';
import type { ReadingScope } from '../content/passage-explanation';
import type { ReadingConversation } from './reading-conversations';

export interface ChatSlashCommand {
  command: string;
  aliases: readonly string[];
  title: string;
  description: string;
  prompt: string;
}

export const CHAT_SLASH_COMMANDS: readonly ChatSlashCommand[] = [
  {
    command: '/导读',
    aliases: ['导读', 'brief', 'summary', 'tldr'],
    title: '30 秒结构化导读',
    description: '研究问题 · 核心方法 · 关键公式 · 主要结论',
    prompt: '请分 4 点概括核心内容：研究问题、核心方法、关键公式与主要结论，并尽量标注页码。',
  },
  {
    command: '/公式',
    aliases: ['公式', 'formula', 'math', 'eq', 'derive'],
    title: '拆解公式与推导',
    description: '逐符号解释含义、推导步骤与前提假设',
    prompt: '请逐符号拆解其中的核心公式与推导逻辑，区分原文明确给出的条件与隐含假设，并标注对应页码。',
  },
  {
    command: '/对比',
    aliases: ['对比', 'compare', 'diff', 'baseline'],
    title: '与基线及前人工作对比',
    description: '提炼方法差异、优势来源与权衡取舍',
    prompt: '请梳理本文方法与基线或相关工作的核心差异、主要优势及潜在权衡，并标注对应页码。',
  },
  {
    command: '/局限',
    aliases: ['局限', 'limits', 'limitation', 'weakness'],
    title: '提炼局限与适用边界',
    description: '假设条件 · 失效场景 · 尚未解决的问题',
    prompt: '请基于原文提炼该方法的前提假设、实验局限性与适用边界，避免主观臆测，并标注对应页码。',
  },
  {
    command: '/复现',
    aliases: ['复现', 'repro', 'exp', 'experiment', 'setup'],
    title: '提取实验与复现要素',
    description: '数据集 · 关键超参数 · 评价指标与消融结论',
    prompt: '请提取原文明确给出的数据集、模型设置、关键超参数、评价指标与主要消融结论，并标注对应页码。',
  },
  {
    command: '/通俗',
    aliases: ['通俗', 'plain', 'eli5', 'explain'],
    title: '用直白语言重新解释',
    description: '去掉晦涩术语，用直观类比讲清核心直觉',
    prompt: '请用更通俗直观的语言重新解释上述内容的核心直觉，尽量结合具体例子帮助理解。',
  },
];

export function matchChatSlashCommands(rawInput: string): readonly ChatSlashCommand[] {
  const trimmed = rawInput.trimStart();
  if (!trimmed.startsWith('/')) return [];
  const token = trimmed.slice(1);
  if (/\s/.test(token)) return [];
  const needle = token.trim().toLowerCase();
  if (!needle) return CHAT_SLASH_COMMANDS;
  return CHAT_SLASH_COMMANDS.filter((item) =>
    item.command.toLowerCase().includes(needle)
    || item.title.toLowerCase().includes(needle)
    || item.aliases.some((alias) => alias.toLowerCase().includes(needle)),
  );
}

export interface ChatFollowUpSuggestion {
  label: string;
  prompt: string;
}

const FORMULA_PATTERN = /\$[^$\n]+\$|\\\(|\\\[|公式|推导|方程|矩阵|梯度|方差|方程组|\b(?:eq\.?|equation|theorem|lemma|proof|loss|gradient)\b/iu;
const EXPERIMENT_PATTERN = /实验|消融|基准|数据集|指标|准确率|耗时|对比|\b(?:ablation|baseline|benchmark|dataset|accuracy|bleu|f1|table|fig\.?)\b/iu;

export function suggestChatFollowUps(
  question: string,
  points: readonly NoteSummaryPoint[],
  scope: ReadingScope,
): ChatFollowUpSuggestion[] {
  if (!points.length) return [];
  const combined = `${question}\n${points.map((p) => p.text).join('\n')}`;
  const normalizedQ = question.trim().toLowerCase();
  const candidates: ChatFollowUpSuggestion[] = [];

  if (FORMULA_PATTERN.test(combined)) {
    candidates.push(
      { label: '逐符号列出含义', prompt: '请逐一列出上述公式中每个符号的含义与维度，并标注原文出处。' },
      { label: '核对推导前提与假设', prompt: '上述推导依赖哪些明确或隐含的前提假设？如果放宽会怎样？' },
    );
  }
  if (EXPERIMENT_PATTERN.test(combined)) {
    candidates.push(
      { label: '这些结论有哪些局限？', prompt: '基于原文，这些实验结论存在哪些局限性或适用边界？' },
      { label: '与基线差异来自哪里？', prompt: '相比基线方法，核心增益主要来自哪一部分设计？' },
    );
  }
  if (scope === 'passage' || scope === 'selection') {
    candidates.push(
      { label: '用直白例子再讲一遍', prompt: '请用更通俗直白的语言和具体例子重新解释这一段。' },
      { label: '这段在全文起什么作用？', prompt: '这一段在整篇论文的论证逻辑中起到什么作用？' },
    );
  } else {
    candidates.push(
      { label: '举一个具体直观的例子', prompt: '请结合原文举一个具体直观的例子来帮助理解上述结论。' },
      { label: '提炼最关键的局限性', prompt: '基于原文，这部分内容最值得注意的局限性或风险是什么？' },
    );
  }

  const seen = new Set<string>();
  const picked: ChatFollowUpSuggestion[] = [];
  for (const item of candidates) {
    if (seen.has(item.label)) continue;
    if (normalizedQ && (normalizedQ.includes(item.label.toLowerCase()) || item.prompt.toLowerCase() === normalizedQ)) continue;
    seen.add(item.label);
    picked.push(item);
    if (picked.length >= 2) break;
  }
  return picked;
}

export function filterReadingConversations(
  rows: readonly ReadingConversation[],
  rawQuery: string,
): ReadingConversation[] {
  const needle = rawQuery.trim().toLowerCase();
  if (!needle) return [...rows];
  return rows.filter((row) => {
    if (row.title.toLowerCase().includes(needle)) return true;
    return row.turns.some((turn) =>
      turn.question.toLowerCase().includes(needle)
      || turn.points.some((point) => point.text.toLowerCase().includes(needle)),
    );
  });
}

export function isLocalApiEndpoint(apiBaseUrl: string | undefined): boolean {
  if (!apiBaseUrl) return false;
  try {
    const { hostname } = new URL(apiBaseUrl);
    const host = hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]' || host.endsWith('.local');
  } catch {
    return false;
  }
}

export function compactCitationExcerpt(text: string | undefined, maxLength = 220): string {
  if (!text) return '';
  const cleaned = text.replace(/\s+/gu, ' ').trim();
  if (cleaned.length <= maxLength) return cleaned;
  return `${cleaned.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…`;
}
