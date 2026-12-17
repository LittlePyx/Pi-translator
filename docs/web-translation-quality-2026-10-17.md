# 网页划词增译与次要释义核对（2026-10-17，本地未发布）

本轮针对上一轮实际发现的 NASA“海洋”增译、jet stream 无根据比喻义、transduction 生物学释义混淆。**释义任务已有针对性改善；NASA 增译仍未解决。** 不因某次正确结果宣布修复，也不通过删词、重试挑选或放宽校验掩盖失败。

## 原因与证据

- 在独立干净 Edge 档案重新复现，NASA 请求没有 referenceContext、术语表或文档记忆。提供方原始 JSON 已包含“海洋”，界面译文与原始响应相同。证据 `output/web-quality-2026-10-17/cause-evidence.json`。这证明提供方生成足以独立造成增译，不能推断模型内部原因，也不能还原上一轮未保存的原始请求。
- 旧查词提示要求最多三条有用词义，把语境消歧与通用词典混在一起。Qwen 原始 transduction 附加释义把 DNA → RNA → 蛋白质过程当成生物转导；jet stream 还出现无根据比喻义。现有 sanitizer 检查长度、去重、数量与结构，不判断科学事实。
- 人工核对依据：[NASA 原文](https://science.nasa.gov/missions/webb/nasas-webb-discovers-new-feature-in-jupiters-atmosphere/)、[Attention 论文语境](https://arxiv.org/html/1706.03762v7)、[NHGRI 转录定义](https://www.genome.gov/genetics-glossary/Transcription)、[NLM MeSH 转导定义](https://meshb.nlm.nih.gov/record/ui?ui=D014161)、[Python 浮点数文档](https://docs.python.org/3/tutorial/floatingpoint.html)。NASA 选区没有海洋限定；转录与生物转导是不同过程。完整公开选区、段落哈希、请求提示、原始响应及截图见各阶段 JSON，不保存请求头或 Key。

## 修改与取舍

生产修改仅在 `core/translation/prompt-builder.ts`：正文强调不补背景事实、限定条件、地点或例子；保持原文歧义。查词有实际上下文时请求当前含义的 0–1 条简短定义，无上下文时请求 0–2 条有把握的常见义；释义可为空，明确使用目标语言，避免混淆相似词或相关过程。英文目标单独允许英文定义，避免中文约束误伤英文翻译。

这是生成提示约束，没有改为语义校验器。未修改 sanitizer、存储结构、既有三条释义兼容上限、温度 0.2、模型或重试策略；没有添加黑名单、自动删词或新界面控件。公式占位符、人工修订草稿规则均保留。默认 contextMode 仍为 off，不擅自扩大网页上下文发送范围。旧缓存、已保存译文、释义和人工修正不会自动重译；显式“重新翻译”才使用新提示。

## 真实复验与未解决项

初始固定 8 个 Qwen 样本、4 个 DeepSeek 对照，每个阶段 / 样本 / 模型仅调用一次。新增阶段均针对观察到的缺陷；不覆盖旧结果。固定计划和后续预留样本计划见 `plan.json`、`final-phase-plan.json`、`verified-phase-plan.json`、`default-phase-plan.json`。

| 阶段 | 保存的实际结果 | 结论 |
| --- | ---: | --- |
| before | 12 | 旧构建复现海洋增译、其他领域混列与生物义混淆 |
| after | 12 | 第一候选 NASA 当次无增译，但查词仍混列其他领域；不能宣布成功 |
| final | 3 | 分开语境任务后，NASA 在相同正文提示下再次增译；transduction 定义还出现英文。运行器随后超时，未补跑剩余项 |
| verified | 6 | 明确语境定义目标语言，5 个语境项各为单条相关中文定义；另一个预留无上下文 transduction 仍返回英文，保留失败 |
| default | 1 | 无上下文分支明确目标语言，使用另一个事先预留的 NIH Transcription，一次得到两条中文常见义；未再次尝试 transduction 挑结果 |

最新 5 个语境结果包括 Qwen 的 jet stream、transduction、Transcription，以及 DeepSeek 的后两词；transduction 定义回到输入序列到输出序列转换，Transcription 为 DNA 模板合成 RNA。与最终源码的中文提示逐字一致，见 `prompt-equivalence.json`。最后无上下文分支仅一个 Qwen 实际样本；英文目标兼容仅有单元测试，没有宣称新增实际英文模型验收。

共保存 34 次真实推理，均 HTTP 200；已报 19232 tokens，10 次未报 usage。运行器中断期间的未完成导航不记为通过，记录数也不是完整账单核对。每次记录首段可见与完成时间，不同阶段样本与网络不同，不宣称速度提升或总体准确率。完整人工核对范围见 `semantic-review.json`，中间英文定义与 NASA 复发截图均保留。

**NASA 未通过真实复验。** 忠实度提示仍不足以可靠阻止增译，第一候选正确而第二候选再次增写，正文提示未变。不能继续重复同例挑一条正确答案，也不能把简单删掉“海洋”当通用修复。后续可靠性改进应另立固定未见对照，验证来源约束或独立校验的实际收益后再决定实现。

## 回归、保护与复查入口

新增模拟浏览器用例覆盖空补充释义：无空列表、无错误提示、可复制 / 查看译文、300px 不溢出、只请求一次；没有把模拟结果当作真实模型质量。恢复测试源文本，避免污染后续用例。最终精确候选 TypeScript 通过、1091 单元通过 / 6 可选跳过、202 完整功能通过 / 8 可选跳过、布局 11/11；没有失败。日志及精确计数见 `output/web-quality-2026-10-17/result.json`。

最终本地候选为 `output/web-quality-2026-10-17/workspace-final-default/.output/edge-mv3`，构建指纹 `2e1f864298e6d49e072e9fde8beddfaca39fff5597e72929ac20aecdfcaa775e`；200 个生产来源文件与当前工作区一致。根 `.output/edge-mv3` 仍为旧构建，不应重载它并声称本轮生效。版本、权限边界与送审 ZIP 不变；ZIP SHA-256 `E7C734E40AE5CAC997A2329F804CFEE39AE9226530299FC03B235EB089443BE6`。

2791 个原文件 / 92 个广告素材按本轮基线保护；只允许本轮提示、两份测试和交接顶部变更。保留上一轮未提交修改、旧译文、公式、人工修正、广告和全部历史验收，最终核对见 `preservation.json`。没有提交、推送、版本更新或商店操作。

自动审批拒绝删除一个超时遗留临时测试档案，仅返回 `blocked by policy`，未说明更具体原因。该目录已保留，没有尝试其他删除方法；后续隔离浏览器已关闭，档案也保留。一次预留样本导航误报实为 REPL 闭包引用旧已关闭会话，新档案当时请求数为 0；运行器改为显式传会话后才发起第一次模型调用。相关原始诊断保留，不混入产品缺陷或真实模型失败。

报告：`output/web-quality-2026-10-17/增译与释义核对验收.html`。真实模型证据没有 HAR / trace；源码与新证据扫描不应含真实凭据，最终扫描见 `secret-audit.json`。
