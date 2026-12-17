import { isLexicalLookupCandidate } from '../translation/lexical-lookup';
import type { TranslateRequest } from '../translation/types';
import { lookupOfflineWord, toTraditionalGloss, type OfflineWordHit } from './offline-lexicon';
import { selectReadingSense, type ReadingHints } from './reading-context';
import { READING_PHRASES } from './reading-phrases';

export type ReadingLookup = OfflineWordHit & { basis?: 'phrase' | 'field' | 'sentence' };

let phrases: Map<string, string> | undefined;
function phraseEntry(text: string): string | undefined {
  if (!phrases) {
    phrases = new Map();
    for (const line of READING_PHRASES.trim().split('\n')) {
      const [source, meaning] = line.split('|');
      if (!source || !meaning) continue;
      const plural = source.match(/\((e?s)\)$/u);
      const base = plural ? source.slice(0, plural.index) : source;
      phrases.set(base, meaning);
      if (plural) phrases.set(base + plural[1], meaning);
    }
  }
  return phrases.get(text);
}

// Case matters here. In particular 'us', 'it' and 'who' are ordinary words.
const initials: Record<string, string> = {
  US: '美国', UK: '英国', IT: '信息技术', WHO: '世界卫生组织',
  AI: '人工智能', ML: '机器学习', NLP: '自然语言处理', CV: '计算机视觉；简历',
  LLM: '大语言模型', LLMs: '大语言模型', CNN: '卷积神经网络', RNN: '循环神经网络',
  GNN: '图神经网络', GAN: '生成对抗网络', VAE: '变分自编码器', SVM: '支持向量机',
  PCA: '主成分分析', SGD: '随机梯度下降', MLP: '多层感知机', RL: '强化学习',
  GPU: '图形处理器', CPU: '中央处理器', RAM: '随机存取存储器', VRAM: '显存',
  OS: '操作系统', API: '应用程序编程接口', TCP: '传输控制协议', DAG: '有向无环图',
  GUI: '图形用户界面', CLI: '命令行界面', IDE: '集成开发环境', VCS: '版本控制系统',
  PDF: '便携式文档格式', OCR: '光学字符识别', HTML: '超文本标记语言', URL: '统一资源定位符',
  PDE: '偏微分方程', PDEs: '偏微分方程', ODE: '常微分方程', ODEs: '常微分方程',
  DOI: '数字对象唯一标识符', MSE: '均方误差', RMSE: '均方根误差',
};

export type LookupInput = Pick<TranslateRequest, 'text' | 'sourceLanguage' | 'targetLanguage' | 'contentMode' | 'revision' | 'segments'>;

/** Never approximate a phrase by concatenating the words that happened to hit. */
export function lookupReadingText(input: LookupInput, hints: ReadingHints = {}): ReadingLookup | undefined {
  if (input.segments || !isLexicalLookupCandidate(input) ||
      !['auto', 'en'].includes(input.sourceLanguage) ||
      !['zh', 'zh-CN', 'zh-TW'].includes(input.targetLanguage)) return;
  const word = input.text.trim().replace(/^[“‘"']|[”’"']$/gu, '')
    .replace(/[\u2010\u2011]/gu, '-').replace(/\s+/gu, ' ').trim();
  const normalized = word.toLowerCase();
  const phrase = word.includes(' ') ? phraseEntry(normalized) : undefined;
  const exact = phrase ?? (Object.hasOwn(initials, word) ? initials[word] : undefined);
  const localize = (meaning: string) => input.targetLanguage === 'zh-TW' ? toTraditionalGloss(meaning) : meaning;
  if (exact) {
    const meaning = localize(exact);
    return { word, lemma: normalized, primaryMeaning: meaning, lexicalLookup: { senses: [{ meaning }] },
      ...(phrase ? { basis: 'phrase' } : {}) };
  }
  const hit = lookupOfflineWord(word, input.targetLanguage, input.sourceLanguage);
  if (!hit) return;
  // A different spelling can be a different part of speech. Restrict domain
  // ranking to headwords and transparent plurals, not -ing or -ed guesses.
  if (hit.lemma !== normalized && normalized !== hit.lemma + 's' && normalized !== hit.lemma + 'es') return hit;
  const preferred = selectReadingSense(hit.lemma, hints);
  if (!preferred) return hit;
  const primaryMeaning = localize(preferred.meaning);
  const senses = hit.lexicalLookup.senses.flatMap(sense => {
    const alternatives = sense.meaning.split('；').filter(item => item !== primaryMeaning);
    return alternatives.length ? [{...sense, meaning: alternatives.join('；')}] : [];
  });
  return { ...hit, primaryMeaning, basis: preferred.basis,
    lexicalLookup: { ...hit.lexicalLookup, senses: [{ meaning: primaryMeaning }, ...senses].slice(0, 3) } };
}
