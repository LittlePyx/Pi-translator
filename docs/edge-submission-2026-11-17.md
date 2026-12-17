# 2026-11-17 Edge 0.19.0 提交记录

- 用户明确要求更新 Edge，并改善商店描述、广告与真实截图。本轮已提交，Partner Center 显示 **0.19.0 正在审阅**；原 **0.18.0 Live** 继续公开。审核通过时间未知；后台提示预计 7 个工作日反馈，不把该估计当作承诺。
- 产品：Pi Translator（PI划词翻译器）；产品 ID `91156d3f-90c7-491e-b5ff-4678edf3ae3c`，CRX ID `edfkcddhenkhdkedhnmcebmmfacabcjf`。两种语言保持原有公开市场与隐私配置，没有增加权限。
- 基于 GitHub main `64c88403a486d3c2f4cb23fdb0ca12a903d05ed1` 的隔离工作树 `output/edge-release-20261117/source` 打包。0.18.0 已在线，因此发布号递增为 0.19.0；更新版本、更新记录与本地化品牌信息，未改翻译生产逻辑。
- 最终包：`output/edge-release-20261117/source/.output/tex-selection-translator-0.19.0-edge.zip`，2,044,997 字节；SHA256 `CCC78D9ACC78F10A59C1F06B7CA6CA77C348BABC459F0B7D52FD462660D218E6`。商店验证通过；Manifest V3，42 项包文件。
- 最终准确 ZIP 安装/升级/恢复验收 **4 通过、2 条件跳过**。使用已下载的准确 CI 0.18.0 包做同 ID 升级，核对译文、人工修正、术语、用途与绑定、重启和配置恢复；两项跳过因为没有提供另一开发基线/近期基线。见 `output/edge-release-20261117/final-package-acceptance.log`，0 provider attempts。类型检查、构建与准确包一致性通过。
- 功能来源提交的完整 CI [43872636051](https://github.com/LittlePyx/Pi-translator/actions/runs/43872636051) 已成功：单元 1444/6 可选跳过，浏览器 657/12 可选跳过，布局 12/12。该结果属于 0.18 功能来源，不声称对 0.19 重新执行全量 CI。

## 商店内容

中英文描述均已更新并保存，按首次使用、网页、Overleaf、PDF、术语笔记、外观与本机保存组织，写清自备 API、视觉模型和独立 Qwen OCR 要求。未采用商店 AI 生成说明。

截图从 2 倍像素密度浏览器捕获，并导出商店所需 1280×800 PNG。两种语言均已核对包含以下六张图和中英文简短图注：

1. `01-web-selection.png`：真实 MIT Missing Semester Git 讲义划词。
2. `02-web-bilingual.png`：同一讲义原位双语与目录树代码。
3. `04-overleaf.png`：公开只读论文项目，LaTeX 源码、公式、译文和编译预览。
4. `03-pdf-bilingual.png`：真实论文 Normalizing Flows 正文中英对照与公式。
5. `08-formula-selection.png`：同篇论文公式及上下文框选，停留在发送确认前。
6. `05-document-terms.png`：同篇论文本文术语管理与输入草稿。

新素材位于 `store-assets/edge-v0.19.0-2026-11-17`，包括 440×280 小宣传图和 1400×560 横幅。横幅嵌入真实 PDF 阅读截图；旧广告与所有其他素材保留。

### 截图来源与实际模型结果的区别

- MIT：[真实 Git 讲义](https://missing.csail.mit.edu/2026/version-control/)。Overleaf：[真实公开只读项目](https://www.overleaf.com/read/khpgmxpdccwv)，选取 `tex/2-Theoretical_Interests.tex` 与编译 PDF 第 15 页。生产界面加本机准备的展示译文，没有新增真实模型调用，不能作为语义质量验收。
- PDF：[Rezende & Mohamed 2015 原论文](https://proceedings.mlr.press/v37/rezende15.pdf)，原文件 SHA256 `f23313ce8e35165be79324c4490e537dba349e19ff942cf368e6e8333df0c1b6`。复用 2026-10-16 归档的实际模型译文，非本轮重新翻译。术语是隔离配置中明确加入的本机演示词条。
- 截图使用临时隔离档案；网页捕获副本仅预授予 MIT 示例站点，不修改正式发布包权限。公式框选未点击发送。两份捕获证据均记录 provider attempts 为 0，见 `output/edge-release-20261117/{web,pdf}-capture-evidence.json`。

## 审核与保护

- 每次提交需要重新填认证说明。本轮沿用用户此前明确提供并授权用于 Partner Center 审核的 Key、阿里云北京兼容地址、文字/视觉模型，不填写有效期；说明 1830/2000 字，无占位符。Key 只填入审核后台，未写入仓库、ZIP、证据文件或截图。当前 Key 可用性未重新试跑；未把历史测试当作本轮测试。
- 后台长页的保存按钮曾因操作中心浮层未生效，最终使用按钮键盘操作保存；中英文均核对保存按钮禁用，英文六张新图与图注已实际显示。不能只以点过复制作为成功依据。
- 提交凭证：`output/edge-release-20261117/submitted-0.19.0.jpg`。该图只含扩展概述状态，不含审核凭据。
- 根工作区及既有未提交修改、`store-assets/ads/`、用户资料、人工修正、阅读位置和草稿保留。未替换日常安装或固定开发者目录。本轮未创建 Git 提交、推送、tag 或 GitHub Release；发布源及本轮素材留在隔离目录/新素材目录。
