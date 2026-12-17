## 2026-10-28：Edge 0.17.0 已正式提交审核（In review）

- 用户明确指定本次审核Key，已仅填入Partner Center的Notes for certification，沿用已核对的阿里云北京兼容接口和文字/图像模型，按用户要求不填有效期；说明计数1790/2000，没有占位符。没有把完整Key写入项目、ZIP、截图、交接或证据文件，没有新模型/OCR请求；当前Key可用性未重新试跑，不把10月17日旧凭据测试当作本次验证。
- 已点击最终Publish。页面先返回Properties，随后产品总览明确显示UPDATE - Pi Translator Version 0.17.0、In review及Cancel submission；当前0.16.0仍为Live。不能称0.17.0已上架，勿再次创建重复提交或取消本次审核。平台显示预计7个工作日反馈，仅为平台估计。
- 准确d851候选ZIP保持原SHA256 4923cb0285f930f0de77a413dac60dca6447e6716db82a8d84a6f89ba4d45b5f；公开隐私政策已同步，中文/英文条目已完整。脱敏凭证output/edge-submission-2026-10-28/partner-center-0.17.0-in-review.jpg，当前提交状态submission-final-state.json。此前“待Key/未提交”是历史，以本节为准。
- 只新增状态记录与文档说明；根HEAD仍df004207，未提交/推送其他源码，未替换日常安装，保留资料、人工修正、未保存草稿及原有改动。原草稿18项与API复用阶段5项封存逐项验证保持，核对方案继续暂停。下一步等待微软审核反馈，并在审核期间保持所提供API可用。

## 2026-10-28：沿用上次审核API，取消有效期字段（仅待补回原Key）

- 用户明确要求复用上次提交的API，不填写有效期。已核对10月17日真实送审记录：阿里云北京兼容地址 https://dashscope.aliyuncs.com/compatible-mode/v1，文字 deepseek-v4.1-flash（备选 qwen3.6-flash），图像 qwen3.6-flash。后台已填上述配置，并注明自定义OpenAI兼容接口，不能误选DeepSeek官方；有效期字段已删除，不编造日期。
- 本次说明页面计数1732/2000，仍保留API Key占位符。旧Key当时只在内存与Partner Center使用，没有本机留存；本次表单未自动带入，产品总览也无旧审核备注入口。已请用户仅在审核后台补回同一个Key，不发送聊天。尚未最终Publish，不声称已送审。
- 没有新增真实模型/OCR请求、修改安装或生产代码；准确d851候选、原草稿封存及其他工作区资料保持。新增脱敏证据见output/edge-submission-2026-10-28/api-reuse-ready.jpg与api-reuse-status.json。用户复用旧API及省略有效期的明确指令更新此前模板要求；后续不要再次索取接口、模型或有效期。

# Edge更新提交准备 · 2026-10-28

已完成登录、准确更新包上传验证、公开隐私政策同步和中英文商店条目。当前为草稿，**尚未最终提交审核**。最后提交页要求每次提供审核说明，实际审核专用API信息待用户在后台补齐；1717字符非敏感模板已填入，不能把占位符作为真实凭据提交。

## 已完成

- 公开基线0.16.0，更新候选0.17.0/d851c1cc；准确ZIP SHA256 4923cb0285f930f0de77a413dac60dca6447e6716db82a8d84a6f89ba4d45b5f，后台显示验证通过、Complete。
- 只发布用户单独授权的PRIVACY.md：[公开提交](https://github.com/LittlePyx/Pi-translator/commit/33d209d4f1cc530f3417fd7d058be5452cc1ec4f)。认证及匿名读取均与已核对本地稿完全一致。没有将其他工作区改动提交或推送。
- 单一用途、storage和host说明补齐阅读回顾/笔记小结、可选原PDF与Crossref DOI查询；数据类别、扩展权限、可见性、市场和分类沿用原设置。
- 英文条目补齐说明与原品牌Logo；中文说明更新至0.17.0，原素材、六张截图及搜索词保留，两种语言均显示Complete。
- 本机生产来源264项、根.output/public/92份广告素材、上一候选与上轮final-state保持。未替换日常扩展安装，未新增真实模型/OCR请求。

## 待用户补齐的最后条件

在当前Partner Center的Submit your extension页，将说明模板的接口地址、文字/图像模型ID、审核专用临时API Key及有效期填好，确认审核期内可用。真实Key仅留在审核后台，不保存到项目、ZIP、截图或公开文档。后台要求每轮提供说明，旧提交的凭据没有自动带入；不能选“不需要额外信息”来绕过核心翻译的API需求。

模板在output/edge-submission-2026-10-28/certification-template.txt；草稿与披露内容、包身份及保留核验见同目录status.json、privacy-fields.json、privacy-publication.json、store-listing-en.txt与store-listing-zh-CN.txt。上传成功截图为packages-0.17.0.jpg。

## 验证范围

本轮只做发布准备与披露同步，不重复模型或浏览器功能试跑。此前准确d851候选验收仍按[前端记录](frontend-release-2026-10-27.md)如实保留：默认整轮482过/12可选跳过/1夹具时序失败；修正准备后32阅读辅助通过，20设计/201PNG、6安装升级恢复、1379单元/6可选跳过通过。没有改写为默认整轮重新全绿。

内置浏览器不可用，实际使用已有Edge会话。页面检查曾断连，后用新标签恢复；隐私保存首次误开通知面板，关闭后按实际控件完成；英文Logo上传已保存而说明首次未保存，重新填写保存并核对Completed后继续。所有中间问题都以实际界面状态恢复，不通过猜测重试宣称成功。
