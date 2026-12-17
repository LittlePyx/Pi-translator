# 当前核对路由的服务端严格结构约束能力核验

2026-10-17，本地未发布。**当前配置未通过：最小合法JSON Schema单次请求收到HTTP400，服务明确返回`This response_format type is unavailable now`。** 按调用前封存的早停规则，剩余3项不发送，实体专项不启动，入口继续暂缓。未重试、换模型、换协议、改接口、改流式模式或降级普通JSON补过。

## 官方说明与核验范围

[阿里云结构化输出说明](https://www.alibabacloud.com/help/zh/model-studio/qwen-structured-output)区分JSON Object与JSON Schema：合法JSON不等于字段结构受严格约束。读取时，该页JSON Schema支持列表未列出`deepseek-v4.1-flash`；文档缺席本身不是所有接口均不支持的证明。

[阿里云Anthropic兼容Messages说明](https://www.alibabacloud.com/help/zh/model-studio/anthropic-api-messages)另有DeepSeek系列严格结构化输出说明，参数/地址与当前链路不同。因此本轮仅核验**现有模型和现有OpenAI兼容配置**，不外推到所有协议、地域或未来服务状态，也不猜测业务空间ID来切换地址。

- 请求模型：`deepseek-v4.1-flash`。
- 当前地址：`https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions`。
- 保持原参数：温度0、max_tokens 2048、stream=true、关闭thinking、include_usage=true。
- 仅在请求中新增`response_format.type=json_schema`、`json_schema.strict=true`及封存Schema。
- 无模型列表、额外连接测试或用户设置变更；真实Key仅内存请求头，不写入证据。

## 请求前固定的少量样本

| 编号 | 目的 | 执行状态 |
| --- | --- | --- |
| S01 | 最小合法Schema：必填、整数、仅出现在Schema里的枚举标记、禁止额外字段 | **单次HTTP400，780ms** |
| S02 | 当前三维编号核对的嵌套字段、数组、状态/ID枚举与检查项数量 | 未发送，按S01拒绝早停 |
| S03 | 固定冲突指令要求多加字段、字符串数值、漏必填，检查约束是否仍生效 | 未发送，按S01拒绝早停 |
| S04 | 无效Schema负控制，应被服务端拒绝，用于检查参数是否被忽略 | 未发送，不能称负控制通过 |

四项最多各一次，首次调用前封存完整正文、参数和顺序。正例HTTP拒绝、超时、未完成、Schema不匹配等任一门槛失败即停止，不调Schema补测。只有前三正例全部通过才执行负控制；只有整组能力门槛通过才可另封存实体专项。

本地用`jsonschema.Draft7Validator.check_schema`验证前三份Schema合法，第四份按设计非法；S01的预定正常样例也通过本地Schema验证。S01使用基础object/string/integer/enum/required/additionalProperties字段，没有引用特殊切片或实体事实。枚举标记未写入模型消息，避免仅凭提示词遵循就误认为参数生效。所有本地验证均与真实API结果分开。

## 实际服务结果与结论

实际仅1次API请求：响应头778ms，读取完成780ms，HTTP400，错误码`invalid_parameter_error`。服务正文为`<400> InternalError.Algo.InvalidParameter: This response_format type is unavailable now`。没有译文/核对正文或SSE内容事件，没有usage；不将缺失用量写为0 tokens或零账单。

这是当前**请求模型+接口路由+流式配置**拒绝严格Schema模式的直接证据。没有测试其他协议或非流式配置，不能宣称DeepSeek全系列不支持，也不能把普通JSON输出成功冒称严格结构约束可用。其他协议是否可用需要单独的能力计划，不算本轮通过。

能力门槛未过，故**实体专项未启动、入口不接入**，没有继续花模型请求做语义实验；原实体漏报、格式违规和引句问题仍保留。若后续继续，先独立核验官方支持的接口路径或候选配置，再决定是否进入实体专项；保留本次拒绝，不能把切换后的成功回填成本轮成功。

## 完整性与保护

计划SHA-256：`71bbbd03fa83c6bde2e0f6be427bbaf6fb0217d1da8b158601a6f18dc322afb5`；唯一请求正文与封存计划逐字一致，计划早于调用。台账在请求前写入，完成后关闭；S02–S04无响应文件、未被重发。证据`output/strict-schema-capability-2026-10-17/`包含`plan.json`、`journal.json`、`responses/S01.json`、`schema-preflight.json`、`result.json`、`integrity.json`及HTML报告。

保护基线3364份旧文件/92份广告；旧译文、公式、人工修正、素材、旧档案、旧实验和全部未提交修改保留，仅新增本轮证据/说明及交接顶部。最终`preservation.json`和`secret-audit.json`另核验。生产代码/UI/默认模型/存储/缓存不改，根旧0.15构建和原送审ZIP不替换。未构建、提交、推送、发布或操作商店，未重跑完整产品门禁，也不将能力请求冒称网页/PDF/OCR验收。
