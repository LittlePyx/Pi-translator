const NON_CHAT_MODEL = /(?:^|[-/:._])(?:embed(?:ding)?|rerank|moderation|whisper|tts|speech|audio|image|ocr|asr|realtime|livetranslate|video|transcribe|dall-e|sora|codex|computer-use|deep-research)(?:$|[-/:._])/iu;

export const MODEL_FAMILIES = [
  { id: 'all', name: '全部系列' },
  { id: 'gpt', name: 'GPT / OpenAI' },
  { id: 'claude', name: 'Claude' },
  { id: 'gemini', name: 'Gemini' },
  { id: 'qwen', name: 'Qwen / 千问' },
  { id: 'deepseek', name: 'DeepSeek' },
  { id: 'kimi', name: 'Kimi' },
  { id: 'glm', name: 'GLM' },
  { id: 'minimax', name: 'MiniMax' },
  { id: 'grok', name: 'Grok' },
  { id: 'mistral', name: 'Mistral' },
  { id: 'llama', name: 'Llama' },
  { id: 'other', name: '其他模型' },
] as const;

export function modelFamily(model: string): string {
  if (/(?:gpt|openai|(?:^|\/)o[1-9](?:[-.]|$))/iu.test(model)) return 'gpt';
  const lower = model.toLowerCase();
  let bestFamily = '';
  let bestIndex = Number.POSITIVE_INFINITY;
  for (const family of MODEL_FAMILIES.slice(2, -1)) {
    const idx = lower.indexOf(family.id);
    if (idx >= 0 && idx < bestIndex) {
      bestIndex = idx;
      bestFamily = family.id;
    }
  }
  const qwqIdx = lower.search(/(?:^|[-/:._])q[wv]q(?:$|[-/:._])/u);
  if (qwqIdx >= 0 && qwqIdx < bestIndex) {
    bestIndex = qwqIdx;
    bestFamily = 'qwen';
  }
  const moonshotIdx = lower.indexOf('moonshot');
  if (moonshotIdx >= 0 && moonshotIdx < bestIndex) {
    bestIndex = moonshotIdx;
    bestFamily = 'kimi';
  }
  const ababIdx = lower.search(/(?:^|[-/:._])abab\d/u);
  if (ababIdx >= 0 && ababIdx < bestIndex) {
    bestIndex = ababIdx;
    bestFamily = 'minimax';
  }
  return bestFamily || 'other';
}

/** Provider IDs only: no invented catalog, authorization or quality claims. */
export function translationModelChoices(models: string[], family = 'all'): string[] {
  return normalizeModels(models).filter((model) => !NON_CHAT_MODEL.test(model) &&
    (family === 'all' || modelFamily(model) === family));
}

const TEXT_MODEL_HINT = /(?:^|[-/:._])(?:chat|instruct|reasoner|assistant|plus|pro|flash|turbo|latest)(?:$|[-/:._])/iu;

const VISION_MODEL_HINT = /(?:^|[-/:._])(?:vision|vl|omni|multimodal|4o|4\.1|5|gemini|claude|glm-4v|kimi-vl)(?:$|[-/:._])/iu;

function normalizeModels(models: string[]): string[] {
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const value of models) {
    const model = value.trim();
    if (!model || seen.has(model)) continue;
    seen.add(model);
    normalized.push(model);
  }
  return normalized;
}

function textModelScore(model: string): number {
  if (NON_CHAT_MODEL.test(model)) return -100;
  let score = 0;
  if (TEXT_MODEL_HINT.test(model)) score += 20;
  if (VISION_MODEL_HINT.test(model)) score -= 3;
  if (/preview|experimental|deprecated/iu.test(model)) score -= 8;
  return score;
}

export function recommendedTextModel(
  models: string[],
  preferred = '',
): string | undefined {
  const available = normalizeModels(models);
  const exact = available.find((model) => model === preferred.trim());
  if (exact && !NON_CHAT_MODEL.test(exact)) return exact;

  return available
    .map((model, index) => ({ model, index, score: textModelScore(model) }))
    .filter(({ score }) => score > -100)
    .sort((left, right) => right.score - left.score || left.index - right.index)[0]?.model;
}

function likelyVisionModel(model: string): boolean {
  if (NON_CHAT_MODEL.test(model)) return false;
  return VISION_MODEL_HINT.test(model) ||
    /(?:^|[-/:._])qvq(?:$|[-/:._])/iu.test(model) ||
    /qwen(?:2(?:\.5)?|3(?:\.\d+)?)?(?:[-/:._].*)?(?:plus|max|pro)/iu.test(model);
}

export function isLikelyVisionCapableModel(model: string): boolean {
  return likelyVisionModel(model.trim());
}

export function onboardingVisionPairingSuggestion(
  availableModels: string[],
  selectedTextModel: string,
): { model: string; sameAsText: boolean } | undefined {
  const textModel = selectedTextModel.trim();
  if (!textModel) return undefined;
  if (likelyVisionModel(textModel)) {
    return { model: textModel, sameAsText: true };
  }
  const available = normalizeModels(availableModels);
  const candidate = available.find(likelyVisionModel);
  return candidate ? { model: candidate, sameAsText: false } : undefined;
}

export function recommendedVisionModelCandidates(
  models: string[],
  textModel: string,
  preferred = '',
  limit = 4,
): string[] {
  const available = normalizeModels(models);
  const candidates: string[] = [];
  const append = (model: string): void => {
    const trimmed = model.trim();
    if (!trimmed || NON_CHAT_MODEL.test(trimmed) || candidates.includes(trimmed)) return;
    if (available.length && !available.includes(trimmed)) return;
    candidates.push(trimmed);
  };

  append(preferred);
  append(textModel);
  for (const model of available.filter(likelyVisionModel)) append(model);
  return candidates.slice(0, Math.max(1, limit));
}

