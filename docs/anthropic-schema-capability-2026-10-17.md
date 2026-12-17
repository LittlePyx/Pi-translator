# 同一核对模型的官方Messages协议严格结构能力核验

2026-10-17，本地未发布。**同一`deepseek-v4.1-flash`模型在本次官方Messages路径也未通过：最小合法Schema单次HTTP400，错误仍为`This response_format type is unavailable now`。** 按调用前规则早停，剩余3项未发送，实体专项未启动，入口暂缓。默认配置没有改变。

## 官方依据与独立实验

[阿里云Anthropic兼容Messages说明](https://www.alibabacloud.com/help/zh/model-studio/anthropic-api-messages)列出该模型、北京接入路径与`output_config.format`结构约束参数，说明DeepSeek系列适用严格结构化输出；同时说明旧域名仍可正常使用。新业务空间域名中的WorkspaceId需要真实值，本轮没有猜测或从Key反推。

据此单独封存协议实验，地址为`https://dashscope.aliyuncs.com/apps/anthropic/v1/messages`，沿用同一模型、温度0、2048、流式与关闭thinking。按协议使用`system`、`thinking.type=disabled`、`output_config.format.type=json_schema`与Schema；**没有发送OpenAI的`response_format`字段**，也没有修改扩展中的默认地址、模型或存储。请求鉴权使用该官方文档允许的Bearer头，真实Key仅内存使用。

这轮与上轮OpenAI能力探测独立：复用同样4份Schema和提取文本以对比协议，不称全新语料，不回填上轮结果，也不是重发同一配置挑结果。

## 调用前封存与实际结果

| 编号 | 固定能力样本 | 本轮状态 |
| --- | --- | --- |
| M01 | 最小合法Schema，必填/整数/仅Schema包含的枚举标记/禁止多余字段 | 单次HTTP400，749ms |
| M02 | 当前三维编号结构，嵌套字段/数组/枚举及检查项数量 | 未发送，M01失败早停 |
| M03 | 冲突指令要求多加字段、字符串数值、遗漏必填 | 未发送，M01失败早停 |
| M04 | 故意非法Schema负控制，应由服务拒绝 | 未发送，不能算负控制通过 |

前三Schema用`jsonschema.Draft7Validator.check_schema`离线验证合法，第四按设计非法。唯一请求的基础Schema及预定正常样例再次通过离线检查；不把这些本地结果冒称服务支持。样本各最多一次，任一正例拒绝、超时、格式/本地校验不通过就停止；只有整组能力通过才另封存实体专项。

唯一实际请求响应头748ms，读取完成749ms，HTTP400。错误体采用SSE `event:error / data:...`形式，code为`InvalidParameter`，消息为`<400> InternalError.Algo.InvalidParameter: This response_format type is unavailable now`。离线按协议读取data行提取错误，没有修复模型JSON。原始正文、请求ID和台账保留，未发送消息给服务商。

服务虽沿用response_format字样报错，本轮实际发送的是官方Messages的output_config格式；不能据此臆断内部实现。没有模型正文、内容事件或usage，不能填0 tokens或声称零费用。M02–M04没有响应文件，未被重发。

## 判断与边界

当前**模型+官方Messages旧北京域名+流式/关闭thinking配置**明确拒绝严格结构请求，能力门槛未过。官方支持说明与这个实际路径的响应存在差异，记录为需要服务能力核实的问题，不能用文档直接判通过，也不能推断所有业务空间专属域名、地域、模型或未来状态都不支持。

本轮未换专属域名、非流式、输出模式或模型补过；不构造未知WorkspaceId地址。实体专项不启动，入口不接入，旧语义漏报/引句/格式问题仍保留。后续若核验专属域名或服务商能力，须使用真实地址并独立封存，不能撤销或覆盖这两种协议的原始拒绝。

## 完整性与保护

计划SHA-256 `c0d52da9280a7b33b9eaf7c57eb16d4c53716f054d6c2c18cfab09c1113edcd5`；计划先于请求、唯一正文逐字一致、模型未换、台账按早停关闭，见`integrity.json`。证据根`output/anthropic-schema-capability-2026-10-17/`含`plan.json`、`plan-journal.json`、`plan-responses/M01.json`、`schema-preflight.json`、`result.json`和HTML。

保护基线3384旧文件/92广告。只新增实验/说明和交接顶部，全部旧译文、公式、人工修正、素材、档案与既有未提交修改保留；生产代码/UI/默认设置/存储/缓存不改，根旧构建和送审ZIP不替换。最终文件保护及凭据扫描另见`preservation.json`、`secret-audit.json`。未构建、提交、推送、发布或操作商店；没有新增实体/翻译/OCR/真实网页或完整产品回归验收。
