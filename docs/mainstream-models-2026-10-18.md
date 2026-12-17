# 主流翻译模型选择与请求兼容

2026-10-17开始、10-18跨日完成，本地未发布。按用户新增要求，提供更完整的模型选择，保留已有默认配置、旧译文、公式、人工修正和素材。核对模型方案和核对入口继续暂停。

## 用户如何选择

先选签发Key的服务商，再填对应Key、读取模型并选择。阿里云Key调用DeepSeek仍选择阿里云，不能把同一个Key发往OpenAI或Anthropic。新增OpenAI / GPT、Anthropic / Claude、Google / Gemini官方兼容接口预设；已有Qwen、DeepSeek、OpenRouter、本机Ollama与自定义入口保留。

模型输入框仍可手动输入任意ID；读取列表后可按GPT、Claude、Gemini、Qwen、DeepSeek、Kimi、GLM、MiniMax、Grok、Mistral、Llama或其他系列筛选。系列选项只根据本次接口实际返回的文字候选出现，不提供伪造的可用模型名单。列表不证明每个模型已获调用权限或已完成翻译验证；模型不存在、额度或账号权限问题仍由验证结果说明。

筛选只改变候选列表，不修改输入的当前模型、不保存设置、不显示未保存警告。切换服务商、API地址或配置时清空旧列表，防止拿上一家的模型当作新接口候选；旧保存配置不被自动替换。嵌入、重排、语音、图像生成、OCR、专用研究/编码等不作为自动文字推荐，用户仍能明确手动输入ID。

## 本轮可优先比较的两个阿里云候选

实际一次读取阿里云接口返回176个模型ID，包含 `qwen3.8-max`、`deepseek-v4-pro-0813`。它们也列于[阿里云当前模型总览](https://www.alibabacloud.com/help/zh/model-studio/models)。名称和能力档位只能帮助选候选，不能替代翻译质量比较。

另封存最多2次旧错诊断，每个新模型只一次，源句为已揭示的Titania案例，不是新的独立质量验收：

- `qwen3.8-max`：HTTP200、2499ms、459 tokens，返回“天卫三（Titania）是天王星最大的卫星。”可优先作为下一次质量比较候选，不据一条结果自动设为默认。
- `deepseek-v4-pro-0813`：HTTP200、2138ms、476 tokens，返回“泰坦尼亚是天王星最大的卫星。”保留归属和最大，但未使用规范名称天卫三，命名质量仍待人工确认，不宣布实体专项达标。

两次均原JSON/生产解析正常、usage齐全，无重试/改参数/移除校验；合计935 tokens，不估算账单金额。用户正在使用的配置、旧结果与术语不自动切换或重写。原12新输入×2旧模型的24次对照仍为证据不足，不能用这两次回填其门槛，见[固定单次对照](generation-model-comparison-2026-10-17.md)。本轮合计26次真实文字推理、16549 tokens，另一次模型列表GET；无真实GPT/Claude/Gemini请求或新增图像请求。

## 实际处理的接口差异

OpenAI官方Chat Completions使用 `max_completion_tokens`，新GPT/o系列省略不兼容的采样温度；小型连接/能力样例为其推理输出保留至少2048的上限，不代表实际消耗。普通翻译上限、提示与校验保持原规则。[OpenAI参考](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create)、[GPT-6 Astra接口说明](https://developers.openai.com/api/docs/models/gpt-6-astra)

Claude通过官方OpenAI兼容接口接入，省略低温度参数，避免新Claude拒绝。该兼容接口不提供与原生严格结构输出相同的保证，本轮未启用或恢复核对功能。[Claude官方兼容说明](https://platform.claude.com/docs/en/cli-sdks-libraries/libraries/openai-sdk)

Gemini预设使用官方 `v1beta/openai` 兼容地址与对应Key。[Google官方说明](https://ai.google.dev/gemini-api/docs/openai)。多家模型可经OpenRouter或用户已有兼容网关选择，具体以该接口返回和实际验证为准。[OpenRouter模型接口](https://openrouter.ai/docs/api/api-reference/models/get-models)

没有对应GPT/Claude/Gemini真实Key，本轮仅验证其请求映射的模拟集成测试与设置交互；不把模拟响应写成真实供应商验收。Qwen、DeepSeek已有温度/长度/思考参数不变。所有参数在发送前确定，不靠参数失败后的反复重放；原有公式与响应校验未删除或放宽。

## 工程验证和保护

隔离候选构建指纹 `a3050d55928be41b34429215529939c1ff0e63717fb559baad7c200b4bd07eb8`，201个生产来源文件与根工作区逐字相同。候选位于 `output/mainstream-models-2026-10-17/workspace/.output/edge-mv3`；根 `.output` 旧构建与旧送审ZIP未覆盖，不改版本、不生成商店更新包。

最终139份单元文件：1193通过、6可选跳过。隔离候选工程完整TypeScript检查通过；根全配置中此前旧验收脚本3处隐式any记录仍保留，未修改旧脚本或宣称该根配置已通过。浏览器完整轮、旧断言修正后的定向复验和布局结果分别记录于 `validation.json`，不能将分轮结果冒称单轮全量通过。新增模型系列用例已加入既有全功能测试命令。

初始全单元轮保留1192通过/1失败/6跳过：旧预设名单断言只有4家，更新为包含新增3家后最终1193通过。初始浏览器完整轮的旧向导数量断言仍写5项，实际新增后8项；改为数量8并明确核对3个新增ID，保留所有原焦点、首末项、自定义、尺寸、保存和数据保护断言。仅调整因本次功能变化而过时的名单期望，不改变产品或翻译校验标准。

保护基线3473旧文件/92广告。仅允许本任务相关生产/测试/说明和交接顶部变动，其他旧档案、已保存译文、公式、人工修正、历史证据与未提交修改保留。最终逐文件保护、凭据扫描、候选一致性及桌面/360px截图见 `output/mainstream-models-2026-10-17/`。未提交、推送、发布或操作商店。
