/** Conservative hints for polysemous words. Use only the explicitly enabled
 * field and the selected sentence, never past requests, page titles or host names. */
type Domain = 'ml' | 'statistics' | 'systems' | 'git' | 'physics' | 'biology' | 'math' | 'language';

const fields: Record<Domain, RegExp> = {
  ml: /\b(?:machine learning|deep learning|artificial intelligence|neural networks?|computer vision|natural language processing|ai|ml|nlp)\b|机器学习|機器學習|深度学习|深度學習|人工智[能慧]|神经网络|神經網[路絡]|计算机视觉|電腦視覺|自然语言处理|自然語言處理/iu,
  statistics: /\b(?:statistics|statistical inference|econometrics|biostatistics|probability)\b|统计|統計|计量经济|計量經濟|概率论|機率論/iu,
  systems: /\b(?:operating systems?|systems programming|computer systems?|linux|computer architecture)\b|操作系统|作業系統|系统编程|系統程式|计算机体系结构/iu,
  git: /\b(?:git|version control)\b|版本控制/iu,
  physics: /\b(?:physics|mechanics|electromagnetism|electronics|electrical engineering)\b|物理|力学|力學|电磁|電磁|电气工程|電機工程/iu,
  biology: /\b(?:biology|biochemistry|genetics|neuroscience|cell biology|genomics)\b|生物|遗传|遺傳|神经科学|神經科學/iu,
  math: /\b(?:mathematics|algebra|number theory|topology)\b|数学|數學|代数|代數|数论|數論|拓扑|拓撲/iu,
  language: /\b(?:linguistics|translation studies|lexicography)\b|语言学|語言學|词典学|辭典學|翻译学|翻譯學/iu,
};

type Choice = readonly [string, RegExp, ...Domain[]];
const choices: Record<string, readonly Choice[]> = {
  kernel: [
    ['内核', /\b(?:linux|operating system|system calls?|device drivers?|user space|boot|scheduler)\b/iu, 'systems'],
    ['卷积核', /\b(?:convolution(?:al)?|cnn|filter size|stride)\b/iu],
    ['核函数', /\b(?:support vector|svm|radial basis|gaussian kernel|kernel trick|reproducing kernel)\b/iu, 'ml'],
    ['核（零空间）', /\b(?:homomorphism|linear (?:map|transformation)|null space)\b/iu, 'math'],
  ],
  attention: [
    ['注意力机制', /\b(?:transformer|attention (?:heads?|layers?|weights?|mechanisms?)|self-attention|multi-head|query and key)\b/iu, 'ml'],
    ['注意', /\b(?:pay(?:ing|s)?|paid|draw(?:s|ing)?|drew|bring|close|special|particular) (?:\w+ )?attention\b/iu],
  ],
  inference: [
    ['推断', /\b(?:variational|bayesian|posterior|causal|statistical|hypothesis testing|confidence interval)\b/iu, 'statistics'],
    ['推理', /\b(?:inference (?:speed|time|latency|engine|server)|model deployment|gpu|decoding)\b/iu, 'ml'],
  ],
  training: [
    ['训练', /\b(?:model|epochs?|dataset|gradient|neural|training (?:set|data|loss))\b/iu, 'ml'],
    ['培训', /\b(?:employees?|staff|orientation|vocational|workplace|workshop)\b/iu],
  ],
  train: [
    ['火车', /\b(?:railway|station|ticket|platform|departure|arriv\w*|commuter|passengers?)\b/iu],
    ['训练', /\b(?:model|network|epochs?|dataset|classifier|encoder)\b/iu, 'ml'],
  ],
  bias: [
    ['偏置', /\b(?:weight[s]? and bias|bias term|neural network|linear layer)\b/iu, 'ml'],
    ['偏差', /\b(?:estimat\w*|sampling|systematic|variance|selection bias)\b/iu, 'statistics'],
    ['偏见', /\b(?:racial|gender|implicit bias|prejudice)\b/iu],
  ],
  loss: [
    ['损失函数', /\b(?:cross.entropy|objective|loss function|auxiliary loss|differentiable)\b/iu],
    ['损失', /\b(?:epoch|optimizer|gradient|backpropagation)\b/iu, 'ml'],
    ['损耗', /\b(?:transmission|energy|power|attenuation)\b/iu, 'physics'],
  ],
  precision: [
    ['精确率', /\b(?:recall|true positives?|classification|precision-recall)\b/iu],
    ['精度', /\b(?:floating.point|numerical|single|double|mixed|half)\b/iu],
  ],
  recall: [
    ['召回率', /\b(?:precision|true positives?|classification|retrieval)\b/iu, 'ml'],
    ['回想', /\b(?:can|cannot|please|we|you|to) recall\b/iu],
  ],
  transformer: [
    ['Transformer 模型', /\b(?:attention|token[s]?|decoder|encoder|language model|neural network)\b/iu, 'ml'],
    ['变压器', /\b(?:voltage|coil|winding|electric(?:al)?|substation|power grid)\b/iu, 'physics'],
  ],
  token: [
    ['词元', /\b(?:tokenizer|vocabulary|language model|decoder|token count|context window)\b/iu, 'ml', 'language'],
    ['令牌', /\b(?:access|authentication|bearer|login|credential|refresh token|authorization)\b/iu, 'systems'],
  ],
  memory: [
    ['显存', /\b(?:gpu|cuda|vram)\b/iu],
    ['内存', /\b(?:ram|address|allocation|heap|virtual memory|memory leak)\b/iu, 'systems'],
    ['记忆', /\b(?:brain|human|long-term|cognitive|recall)\b/iu],
  ],
  cell: [
    ['细胞', /\b(?:dna|rna|gene[s]?|protein[s]?|membrane|tissue[s]?|nucleus)\b/iu, 'biology'],
    ['单元格', /\b(?:spreadsheet|excel|row|column|table|notebook)\b/iu],
    ['电池单元', /\b(?:battery|voltage|lithium)\b/iu],
  ],
  field: [
    ['场', /\b(?:electric|magnetic|gravitational|quantum|vector field)\b/iu, 'physics'],
    ['字段', /\b(?:database|form|record|input|field name|schema)\b/iu],
    ['域', /\b(?:finite field|algebraic|galois|extension field)\b/iu, 'math'],
    ['领域', /\b(?:field of (?:study|research|science)|research field|emerging field)\b/iu],
  ],
  power: [
    ['功率', /\b(?:watts?|voltage|consumption|power supply)\b/iu, 'physics'],
    ['统计功效', /\b(?:statistical|hypothesis|sample size)\b/iu, 'statistics'],
    ['幂', /\b(?:exponent|raised to|power of (?:two|ten|2|10))\b/iu, 'math'],
  ],
  process: [
    ['进程', /\b(?:operating system|thread[s]?|subprocess|pid|child process|parent process)\b/iu, 'systems'],
    ['过程', /\b(?:stochastic|gaussian|markov|diffusion|neural process)\b/iu, 'statistics'],
  ],
  prior: [
    ['先验分布', /\b(?:bayesian|posterior|prior distribution|likelihood|conjugate)\b/iu, 'statistics'],
    ['先前的', /\bprior (?:work|studies|research|results|to)\b/iu],
  ],
  model: [
    ['模型', /\b(?:neural|language model|statistical|parameter[s]?|model training)\b/iu, 'ml', 'statistics'],
    ['型号', /\b(?:serial number|device model|model number|car model)\b/iu],
  ],
  current: [
    ['电流', /\b(?:voltage|electric current|amperes?|resistor|circuit)\b/iu],
    ['当前的', /\bcurrent (?:state|version|study|page|research|model|directory)\b/iu],
  ],
  stress: [
    ['应力', /\b(?:strain|elasticity|tensile|material|shear)\b/iu, 'physics'],
    ['重音', /\b(?:pronunciation|vowel[s]?|syllable[s]?)\b/iu, 'language'],
  ],
  expression: [
    ['表达', /\b(?:gene|protein|rna)\b/iu, 'biology'],
    ['表达式', /\b(?:algebraic|mathematical|regular expression|simplify)\b/iu, 'math'],
  ],
  parent: [
    ['父提交', /\b(?:git|commit[s]?|revision[s]?|merge)\b/iu, 'git'],
    ['父节点', /\b(?:tree|node[s]?|directed graph)\b/iu],
  ],
  blob: [['文件内容对象', /\b(?:git|tree|commit[s]?|snapshot|repository)\b/iu, 'git']],
  commit: [['提交记录', /\b(?:a commit|commit (?:hash|object|graph|message|history)|parent commit)\b/iu, 'git']],
  branch: [['分支', /\b(?:git|commit[s]?|repo|merge|checkout)\b/iu, 'git']],
  tree: [['目录树', /\b(?:git|director(?:y|ies)|file[s]?|blob[s]?|snapshot)\b/iu, 'git']],
  reference: [
    ['引用', /\b(?:object|pointer|memory|variable|pass by reference)\b/iu, 'systems'],
    ['参考文献', /\b(?:cited|bibliography|journal|reference list)\b/iu],
  ],
  // These common words change sense even inside one paper. Match the
  // immediate construction, never infer a verb from a research field.
  paper: [
    ['论文', /\b(?:(?:this|our|previous|cited|research|conference|journal) paper|paper (?:presents|proposes|introduces|describes))\b/iu],
    ['纸张', /\b(?:(?:sheet|piece|stack|roll) of paper|(?:plain|recycled|printer|blank|filter) paper|paper (?:tray|size|towel|sheet))\b/iu],
  ],
  figure: [
    ['图', /\b(?:figure (?:\d+|[a-z]\d+|above|below|shows|illustrates|depicts)|(?:panel|part) of (?:the )?figure)\b/iu],
    ['数值', /\b(?:(?:round|double|halve) (?:this|the) figure|(?:annual|sales|revenue|unemployment) figure|figure (?:rose|fell|increased|decreased) (?:by|to))\b/iu],
    ['弄清', /\bfigure out\b/iu],
  ],
  draft: [
    ['草稿', /\b(?:(?:first|latest|earlier|initial|rough|revised) draft|(?:save|open|edit) (?:this|the|a) draft)\b/iu],
    ['起草', /\b(?:please|we|to|will|can|should|must) draft (?:a|an|the|our|your|this)\b/iu],
  ],
  scale: [
    ['尺度', /\b(?:length|time|spatial|temporal|logarithmic) scale\b/iu],
    ['比例尺', /\b(?:map scale|scale of (?:one to |1\s*[:/]))/iu],
    ['缩放', /\bscale (?:up |down )?(?:(?:this|the|an|each) )?(?:image|figure|plot|diagram|coordinates|video|canvas)\b/iu],
  ],
  bound: [
    ['界', /\b(?:upper|lower|tight|uniform|error|probability) bound\b/iu],
    ['绑定的', /\b(?:bound (?:variable|identifier)|bound by (?:a |the |an )?(?:\w+ )?quantifier|(?:variable|identifier) (?:is|was) bound)\b/iu],
  ],
  state: [
    ['状态', /\b(?:(?:initial|hidden|internal|steady|current|final|quantum) state|state (?:vector|space|transition|machine))\b/iu],
    ['陈述', /\b(?:we|please|to|must|will|can|should) (?:now |first |formally |explicitly )?state (?:a|an|the|our|your|that|this|whether)\b/iu],
  ],
  sample: [
    ['样本', /\b(?:sample (?:size|mean|variance|standard deviation|was|is)|(?:each|test|random|training) sample)\b/iu],
    ['采样', /\b(?:(?:we|they|can|will|must|then) (?:randomly |independently |uniformly )?sample|sample (?:uniformly|randomly|independently) from|to sample from)\b/iu],
  ],
};

export interface ReadingHints {
  contextText?: string | undefined;
  researchField?: string | undefined;
}

export function selectReadingSense(lemma: string, hints: ReadingHints) {
  if (!Object.hasOwn(choices, lemma)) return;
  const senses = choices[lemma]!;
  const context = hints.contextText?.slice(0, 2000).replace(/\s+/gu, ' ').trim();
  if (context) {
    const matched = senses.filter(([, cues]) => cues.test(context));
    if (matched.length > 1) return;
    if (matched[0]) return { meaning: matched[0][0], basis: 'sentence' as const };
  }
  const field = hints.researchField?.slice(0, 80).trim();
  if (!field) return;
  const matched = senses.filter(([, , ...domains]) => domains.some(domain => fields[domain].test(field)));
  if (matched.length === 1) return { meaning: matched[0]![0], basis: 'field' as const };
}
