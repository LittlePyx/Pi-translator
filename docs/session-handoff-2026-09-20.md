# Pi Translator 会话交接（2026-09-20）

## 先读与当前任务

先读根目录 `AGENTS.md`、本文和 `docs/pdf-translation-issues.md`。本文是本次本地核对与会话交接，不覆盖旧发布历史。

当前优先事项已从 PDF 缺陷修复转为 **协助将最新扩展提交 Edge 商店审核**。用户已明确要求 publish，不是更新本机扩展。不要自动新增功能、重构、提交 Git 或发布 GitHub Release。交接这一轮仅新增文档，未操作商店、未重新构建或运行完整测试。

## 本轮实查基线

- 实际项目：`F:\research-papers\2026\July\Pi_translate`（不要用早期对话的 `Pi\_translate`）。
- 分支：`main`。
- HEAD：`023364575fd6bd251680a5d67cf2024ff2b13656`，`feat: add PDF translation reading views`。
- 最近前序：`0a52d8f` 网页翻译操作；`7ea077a` 双语 Markdown 图表；`30117fa` PDF 版式导出；`87bae7f` HTML 公式渲染。
- package/产物版本：`0.15.0`。
- 当前修复候选：`.output/tex-selection-translator-0.15.0-edge.zip`。
- 大小：**1,201,346 bytes**；38 项，Manifest V3。
- SHA-256：**7CB4FC67C7BEB94C10188ED53E8EB3F2EB8B5967684DCDDAFBD18134F238D7B0**。
- 文件修改时间：2026-09-07 11:44:46（本机显示）。
- 2026-09-20 再运行 `npm run check:release-artifact` 通过，ZIP 与当前 `.output/edge-mv3` 逐文件一致。这不等于重新证明所有源码均已构建或真实模型质量达标。

工作区有大量既有 tracked 修改与 untracked 实现/测试/文档。最新 PDF 修复尚未提交，不能只看 HEAD 或仅 checkout HEAD 来复现候选。`output/` 是本地证据，不是发布源码。`store-assets/ads/` 是用户素材，严禁删除、移动、修改或顺手加入提交。禁止 reset/clean/覆盖既有内容；若状态不同，先查原因。

## 必须区分：同版本号，不同产物

旧 `docs/development-handoff-v0.15.0.md` 与 `docs/next-session-prompt-v0.15.0.md` 记录过 GitHub v0.15.0 正式发布：tag 指向 `40a51bf`，CI ZIP 1,150,261 bytes，SHA-256 `2BF94E9E787B462772284B37180142BAC3D8442F115348B8983C73965A3BD372`。这是**旧记录**，本轮未联网重验远端。

当前 1,201,346-byte 候选包含后续大量修复，却仍用 0.15.0。不能宣称它等于旧 GitHub Release 资产，不能覆盖/移动旧 tag 或 Release。商店提交前必须检查商店线上版、草稿包与待审版本：若 0.15.0 已占用或同号不同内容不宜发布，先向用户说明并确定新版本号，再按发布流程验证，不能擅自改号或覆盖既有提交。

## 最新修复及证据

细节、失败样例和限制以 `docs/pdf-translation-issues.md` 为准。以下测试是各轮历史结果，不是今天对最终源码全套重跑。

| 问题 | 当前处理 | 已记录验证 |
| --- | --- | --- |
| 短中文说明整段回退原文 | 保留目标语言说明，标记完整性待核对；细分回退原因 | 89 单测、9 Edge；模拟响应 |
| 后台全文翻译速度 | 请求等待期间只预准备下一已授权区域截图，非模型请求并发 | 57 Edge；本地模拟基准约 34% 提速，不能宣传真实模型固定提速 |
| (15) 两行共号发生绑定冲突 | 本地 rowCount + 相邻、顺序、唯一性校验后合组，只显示一个 (15) | 105 单测、2 Edge；模拟分行返回 |
| 第 7 页跨栏串段 | 避免句内 Fig. 4 引用误判图注；小节边界；图注尾行归属 | 72 单测；原 9 Edge + 新用例修正测试操作后 1 项通过 |
| 第 2 页 (3)/(4) 合组丢 (4) | 简单外层组安全拆分；按本地唯一左侧变量身份绑定独立编号，恢复共享大括号 | 79 单测、2 Edge，TypeScript；宽窄屏、Markdown/HTML、打印及恢复 |

主要代码：`core/pdf/equation-binding.ts`、`core/pdf/source-equations.ts`、`core/pdf/document-translation.ts`、`core/pdf/background-document-translation.ts`、`core/pdf/capture-prefetch.ts`、`core/translation/formula-document.ts`、`core/translation/formula-output-validation.ts`、`ui/formula-document-view.ts`。

最新编号拆分限制：只处理简单 cases/aligned/gathered；左侧变量匹配仅说明编号身份，不证明数学符号正确。缺行、重复、已有声明、重复引用、不确定等仍提示核对；复杂嵌套不猜。真正共号 (15) 不应按独立编号拆分。

证据目录：

- `output/pdf/independent-equations-2026-09-07/`：最后候选对应 (3)/(4) 修复，含实际打印 PDF 和渲染图。
- `output/pdf/shared-equation15-2026-09-07-final/`。
- `output/pdf/page7-reading-flow-2026-09-07-verified/`：包含实际请求拼接截图，仅左下光照段与右栏续文。
- `output/pdf/capture-prefetch-2026-09-07/`、`output/pdf/capture-speed-2026-09-07/`。

没有真实模型响应的用例必须明确写“真实本地论文 + 模拟模型返回”，不能宣称论文完全正确。最后候选的生产构建、密钥扫描和包一致性在修复轮通过；今天仅重验包一致性。

## 已知未解决与使用提示

- 行内 N / pN / β：源文普通文本、译文数学定界符的表示差异可能触发未登记公式警告/数字占位。台账明确未解决；不准删除校验或盲按次数配对。
- 缺少部分用户失败请求的原始响应；实际模型漏译、符号错误仍需逐案验证。发现“只显示原文”必须记录原因、证据类型、处理和剩余问题。
- 旧会话结果不会自动更新：编号修复需重载扩展、重新打开论文、明确重试；分段变化需重新准备相应页面全文任务，不能只重试旧错误区域。
- 不自动清空用户缓存、会话或设置，不擅自发送论文/图像到外部服务。

## Edge 商店操作状态

用户于后续对话明确授权协助发布，并打开 Partner Center。Windows Computer Use 能列出窗口，但读取页面时多次报：

> Computer Use has been stopped for this turn because it could not determine the current browser URL on Windows with enough confidence to enforce policy.

这些回合均按工具要求停止，没有自动上传、保存审核说明或点击提交。用户随后发送了 “Notes for certification (less than 2,000 characters)” 空白字段截图，并要求完整英文说明。**用户是否已自行上传/填入/提交未知**，新会话先询问或检查现有状态，不重复创建提交。不可由窗口标题推断已发布。

新会话若继续 UI：先读当时可用 Computer Use 技能（插件版本已变化，不复用旧路径/句柄/索引）。认证由用户完成；如工具再要求停止，立即遵守，不绕过网址策略。最终提交依当时工具确认规则向用户确认。

## 审核配置与说明

用户选定全部使用阿里云百炼：文字 `deepseek-v4.1-flash`，多模态 `qwen3.7-plus`。此前查阅官方文档确认模型名称；**未使用真实 Key 测试本扩展连接**。地域、业务空间专属地址、模型权限必须由当前控制台/实际连接核验。

- 曾提供的北京通用 OpenAI 兼容 Base URL：`https://dashscope.aliyuncs.com/compatible-mode/v1`；如控制台要求 workspace 专属地址，以实际配置为准。
- 可用同一审核专用 Key，前提是有两个模型权限。用户自行在 Partner Center 填写有效、低额度、可撤销 Key 和有效期，不把真实 Key 存入仓库、日志或交接。
- 参考官方文档：<https://help.aliyun.com/en/model-studio/deepseek-api>、<https://help.aliyun.com/zh/model-studio/vision>。
- 仓库 `docs/edge-certification-notes-v0.15.0.txt` 仍为旧配置（DeepSeek 官方文字接口等），未按本次对话更新，不能原样提交。

以下为对话最后提供的英文模板，提交前替换占位符、核验功能和最终版本，检查字段计数（少于 2,000 字符）。本模板不是已提交内容：

```text
Pi Translator v0.15.0 translates selected text, webpages and PDFs. No Pi account is required. It uses third-party APIs directly, with no publisher-operated translation backend.

REVIEW CONFIGURATION
Provider: Alibaba Cloud Model Studio (Bailian)
Text API base URL: https://dashscope.aliyuncs.com/compatible-mode/v1
Text model: deepseek-v4.1-flash
Vision API base URL: https://dashscope.aliyuncs.com/compatible-mode/v1
Vision model: qwen3.7-plus
API key for both: [TEMPORARY KEY]
Valid until: [EXPIRY DATE]

TEST STEPS
1. Open the extension Settings. Enter and save the text and vision configurations above. Grant access to the configured API host when prompted.
2. Open a public HTTPS article. Select an English sentence, right-click and choose the Pi Translator translation command. Verify translation, streaming output and copying.
3. In the extension popup, choose webpage region selection. Draw over text or a rendered formula, confirm sending the selected image, and verify the result.
4. Choose full-page translation. Review the detected content and range, then start. Verify bilingual/original display and pause/resume. Previewing and adjusting the range do not send translation requests.
5. Open the built-in PDF reader and load a local PDF. Choose full-document translation, preview the page range and confirm starting. Configure vision settings for formula-rich PDFs. Verify translations, source navigation and export.
6. For scanned PDFs, explicitly start OCR when prompted. Page images are not sent merely by opening the PDF or previewing its range.

This update improves PDF reading layouts, paragraph continuity, figure/table handling, equation numbering and bilingual exports.

API keys are not bundled in the extension or exposed to webpages. Translation content is sent directly to the configured provider. No remote executable code is loaded.
```

## 产品约束

普通网页自动划词过滤高置信度目标语言和纯代码；固定侧栏代表明确意图，混合自然语言与代码仍翻译。普通划词走文字接口，用户主动网页框选始终走多模态。截图、OCR、视觉发送必须经过用户授权；预览、范围调整、取消、切换显示零请求。原文、公式、代码、表单和失败段落不能在仅译文视图消失。不自动替换原文，不引入 Pi 账号、自有后端或遥测。全文视觉授权是用户启动时的明确动作，不是静默授权所有扫描页。

## 复核与测试入口

本地 Node 运行时：`C:/Users/Lenovo/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin`，package 要求 Node >=24。用当时环境确认工具可用性，不擅自换依赖。

本地论文：`F:/research-papers/research-paper-pyx/CVPR-2024-Dual-Scale Transformer for Large-Scale Single-Pixel Imaging.pdf`。运行论文用例前设置 `PI_PDF_REGRESSION_SOURCE` 指向该文件，避免把可选跳过算通过。早期 ISTA-Net 测试文件为 `F:/research-papers/research-paper-pyx/CVPR-2018-ISTA-Net- Interpretable...Deep Network for Image Compressive Sensing.pdf`，使用前确认实际路径。

- `npm run check:release-artifact`：只读核对已有 ZIP 与构建目录。
- `npm run typecheck`。
- `node node_modules/vitest/vitest.mjs run tests/pdf-equation-binding.test.ts tests/formula-document.test.ts tests/pdf-formula-review.test.ts`。
- `npm run build:edge` 后，`node node_modules/@playwright/test/cli.js test tests/e2e/pdf-equation-numbering.spec.ts --output=output/pdf/<本轮证据目录>`。
- 注意默认 `test:e2e:built` **未列入** `pdf-equation-numbering.spec.ts`，需显式运行。
- 重打包会覆盖同名 ZIP；未经需要不要执行 `zip:edge`。发布前按 `docs/release-checklist.md` 核查最终精确包，测试失败不能跳过后声称可发布。

## 新会话首步

1. 完整阅读规定文档，核对 Git/包状态，说明与本文的差异。
2. 确认用户是否已手动提交商店、当前商店版本和草稿；不要把旧 GitHub 0.15.0 当当前修复包。
3. 核验最终包与实际百炼文字/图像连接及授权路径；如需发送真实图像，遵守用户授权范围。
4. 按用户当前指示推进审核；如只是查看状态，不改变草稿或发布。若转回缺陷修复，先查台账，保持可复现证据和有针对性的验证。
