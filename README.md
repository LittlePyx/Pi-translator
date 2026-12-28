# Pi Translator（PI划词翻译器）

<p>
  <a href="https://chromewebstore.google.com/detail/pi-translator/kjmmpddgnleabbdnkbocmpknionejgfd"><img src="https://img.shields.io/chrome-web-store/v/kjmmpddgnleabbdnkbocmpknionejgfd?label=Chrome%20Web%20Store&logo=googlechrome&logoColor=white&color=1a73e8" alt="Chrome Web Store"></a>
  <a href="https://microsoftedge.microsoft.com/addons/detail/edfkcddhenkhdkedhnmcebmmfacabcjf"><img src="https://img.shields.io/badge/Edge%20Add--ons-Live-0078D7?logo=microsoftedge&logoColor=white" alt="Microsoft Edge Add-ons"></a>
  <a href="https://github.com/LittlePyx/Pi-translator/releases"><img src="https://img.shields.io/badge/version-0.23.1-2ea043" alt="Version 0.23.1"></a>
  <a href="PRIVACY.md"><img src="https://img.shields.io/badge/Privacy-Local--First%20BYOK-6e5494" alt="Local-First BYOK"></a>
</p>

用自己的翻译 API，在 Google Chrome 与 Microsoft Edge 里读双语网页、Overleaf 文稿和 PDF。未配 API Key 时也可先用本机词表与浏览器已就绪语言包快速查词。

<a id="快速上手"></a>

## 首次设置

1. **安装扩展。** 从 [Chrome 应用商店](https://chromewebstore.google.com/detail/pi-translator/kjmmpddgnleabbdnkbocmpknionejgfd) 或 [Edge 扩展商店](https://microsoftedge.microsoft.com/addons/detail/edfkcddhenkhdkedhnmcebmmfacabcjf) 安装 Pi Translator。安装后会打开首次设置。
2. **配置翻译 API。** 选择服务商，填入该平台的 API Key，点 **连接并读取模型**。选择模型或输入模型 ID，点 **保存并开始**。
3. **翻译第一句。** 在设置完成页点 **启用网页划词按钮**，按浏览器提示授权。打开 Git 讲义，选中一句英文，点选区旁的 Pi 按钮查看译文。[试读 Git 讲义](https://missing.csail.mit.edu/2026/version-control/#modeling-history-relating-snapshots)

<p>
  <img src="docs/images/first-api-connect.png" width="49%" align="top" alt="第一步，选择服务商并填写 API Key。获取 Key 链接在输入框上方">
  <img src="docs/images/first-api-choices.png" width="49%" align="top" alt="第二步，从模型列表选择或手动输入模型 ID，点击保存并开始">
</p>

[网页阅读](#网页阅读) · [Overleaf](#overleaf) · [PDF 阅读](#科研阅读图解) · [文档库与笔记](#文档库与笔记)

## 网页阅读

### 划词翻译

连续查词时，可以从译文卡片切到侧栏。也可用右键菜单或 `Alt+Shift+T` 翻译选区。

暂时没配 API 时，常用英文单词和短语可以在本机查中文释义。要沿用自己的译法，修正后选 **记住本文**。需要长期固定的译法，存为 **本文术语**。

![Git 讲义中选中的英文句子和旁边的中文译文卡片](docs/images/article-selection.png)

### 原位双语

在扩展面板点 **翻译网页正文**，译文会出现在原段落下方。只想翻译其中一段，可以在设置中开启 **单段快捷翻译**，选用 `Alt + 单击` 或 `Shift + 单击`。

![Git 讲义中两段英文各有对应中文，中间保留原页的目录树](docs/images/article-bilingual.png)

## Overleaf

在 LaTeX 源码中选中要翻译的句子，点翻译按钮；中文草稿可直接译为学术英文，并支持一键「学术润色（锁定 LaTeX）」与可确认术语的双向复用。译文在编辑器内打开，右侧仍可对照编译后的公式。[打开示例论文项目](https://www.overleaf.com/read/khpgmxpdccwv)

![Overleaf 左侧源码中的选区和中文译文，右侧为同一段的 PDF 编译预览](docs/images/overleaf-manuscript.png)

## 科研阅读图解

### PDF 全文翻译

从扩展面板点 **打开 PDF 阅读器**，或在已授权的 arXiv / OpenReview / Hugging Face Papers / ACL Anthology / CVF / PMLR / PMC 论文页点 **用 Pi 阅读**。选好文件后点 **译全文**，按整篇、当前页或指定页码对照阅读；点击右侧译段可定位左侧原文，悬停或按 `Alt + Enter` 可微预览内部公式、图表与文献交叉引用。[下载示例论文 FastVPINNs](https://joss.theoj.org/papers/10.21105/joss.06764.pdf)

含公式的文档默认使用 **统一视觉**。想少发图片时，在首次试译或开始前，点 **翻译设置 → 智能处理公式与图表** 右侧的下拉框，选择 **智能混合**。普通正文按批次发给文字接口，检测到公式的整段、图表和表格交给视觉接口。两个接口可以配置为不同服务，译文风格可能有差异。调整页码后可在本机预览剩余文字段数和预计发图次数。扫描识别、修复和重试另计，实际费用取决于接口和用量。

遇到待核对的公式，先看译文旁的原式。能定位到唯一编号的独立公式会显示原页局部图。点 **待核对** 查看原因，再点 **查看原文** 可在同一位置切换到整段截图。点 **返回译文** 或按 `Esc` 切回。位置不明确时，点 **查看原因与原文截图** 对照整段。原图在本机生成。

展开 **核对清单**，点 **下一处** 逐项定位。每页 20 项，可筛选失败、保留原文或已人工核对的段落。若出现 **仅修正文**，可在当前任务额度内继续补译，不重发图像。能确认对应关系的已译句会保留。**标记已核对** 可以撤销，原有警告仍会保留。

![FastVPINNs 第 3 页，左侧高亮英文段落，右侧显示对应中文](docs/images/paper-body.png)

<details>
<summary>翻译范围与「先试译一段」入口</summary>

![全文翻译面板的页码范围和单段试译入口](docs/images/paper-range.png)

</details>

### 公式框选

点工具栏的**虚线方框**，框住公式和相关条件，点 **发送并翻译**。框选翻译需要支持图像输入的模型，扫描页另有 OCR 设置。

![选框覆盖泊松方程、边界条件和区域符号](docs/images/paper-formula.png)

<details>
<summary>公式识别结果</summary>

<img src="docs/images/paper-equation-result.png" alt="公式识别卡片中的泊松方程和边界条件" width="440">

点 **查看识别原文** 可核对符号和上下标。

</details>

### 本文术语

打开 **译全文 → ··· → 检查术语 → 本文术语**，填入原词和约定译法，点 **保存词条**。后续翻译优先使用本文术语，已有译段可在「检查术语」中核对。

<img src="docs/images/paper-term.png" alt="已保存的本文术语 partial differential equations 及其约定译法“偏微分方程”" width="561">

<details>
<summary>研究领域和术语方案</summary>

在 **翻译偏好** 填写研究领域，确认后可应用推荐的术语方案。启用「后续翻译参考此领域」后，本机查词也会参考领域，使用 API 翻译时会把领域名称发给服务商。例如，机器学习领域查 `kernel` 优先显示“核函数”。开启上下文后，如果这句话在讲 Linux，就优先显示“内核”。

同一项目的论文共用译法时，在 **检查术语 → 从其他论文复用** 查看本文用到的词条。核对出处、勾选词条和适用语言，再点 **确认复用**。已有译文保留。

![翻译偏好中的用途、研究领域和术语设置](docs/images/preferences.png)

</details>

<a id="功能介绍"></a>

## 文档库与笔记

在 PDF 中选中原句，点 **高亮 / 笔记** 写下批注。在文档库搜索笔记里的词，点 **定位原 PDF** 即可回到原句。

![搜索“路面温度”后找到的笔记、英文摘录和定位原 PDF 按钮](docs/images/find-note.png)

<details>
<summary>添加笔记与返回原句</summary>

<img src="docs/images/write-note.png" alt="在英文摘录旁写下中文笔记" width="496">

![返回 PDF 后，笔记对应的原句在第 1 页高亮](docs/images/source-mark.png)

</details>

在网页或 Pi PDF 划词，点 **☆ 生词本** 收藏。再遇到同一个词，点 **★ 已收藏 → 收藏此处**，就能多存一个例句。

在 **设置 → 文档库 → 生词本** 切换出处，返回原句、写笔记，或点 **更多 → 设为本文术语**。以后在同篇文章查这个词，优先显示你确认的译法。

文档库支持按项目和标签筛选。重开文档时，阅读回顾会列出上次停留处附近的标记和最近修改的笔记。勾选笔记可生成带出处的小结。

<details>
<summary>文档库界面</summary>

![文档库中的筛选和继续阅读入口](docs/images/library.png)

</details>

## 追问本段和论文问答

点工具栏的“译全文”开始翻译。阅读时有疑问，点气泡图标“提问”，输入问题后按回车发送，Shift + 回车换行。也可以先选中一段原文或译文再点气泡，选中文字会显示在输入框上方，点 × 移除。问答也可以直接用于还没翻译的 PDF。

新对话默认在全文中查找相关段落。问“这页讲了什么？”会自动查当前页。也可以直接问“式（3）如何推到（4）？”。展开“查看发送内容”可以核对原文和历史。回答下方的出处可跳回原页，公式和推导请对照原文核实。

- **追问本段**可以接着“解释本段”的结果继续问，保留原解释和选定材料。
- **提问范围**在输入框左下角。点开可以指定页码、选择目录章节，或跨页选取最多三段原文或公式。章节按页划分，起止页可能包含相邻章节。扫描页需先识别文字。
- **对话历史**在右上角的时钟图标里，可切换、重命名、清空或删除对话。点加号另开话题。历史按文件内容保存在当前浏览器，同一份 PDF 改名后仍能恢复。未发送的草稿只在本次阅读中保留。

默认只附带相同范围的历史。可在“提问范围”里改成“跨范围历史”或“不带历史”。每次最多附带最近六轮问答，内容过长时优先舍弃较早的轮次，本地历史不受这个上限影响。

网页划词的追问只在本次页面会话中保留。PDF 对话不包含在资料备份中，卸载扩展或清除本机数据可能丢失历史。

## 隐私与备份

生词、笔记、术语和阅读位置保存在本机。导入备份时，同名生词保留本机释义，补齐缺少的出处。含多个出处的备份需要支持格式 12 的版本。备份原 PDF 前，先在阅读器保留本机副本，再在导出时勾选原件。

文字翻译发送待译文本，框选翻译发送确认后的图像区域，笔记小结发送勾选的笔记。请求由你配置的服务商处理并按其规则计费。[隐私政策与权限说明](PRIVACY.md)

## 从源码运行

需要 Node.js 24 和 npm。

```bash
git clone https://github.com/LittlePyx/Pi-translator.git
cd Pi-translator
npm ci
npm run build:edge
```

在 `edge://extensions` 开启开发人员模式，点 **加载解压缩的扩展**，选择 `.output/edge-mv3`。重新构建后，重新加载扩展并刷新网页。

```bash
npm run typecheck
npm run test:lookup    # 本机查词、术语、修正与公式保护
npm test
npm run test:e2e       # 需要本机 Microsoft Edge
npm run check:secrets
```

反馈问题时请附复现步骤，隐去密钥和私人资料。[提交问题](https://github.com/LittlePyx/Pi-translator/issues) · [验证报告](docs/verification-report.md) · [PDF 翻译问题台账](docs/pdf-translation-issues.md) · [更新记录](CHANGELOG.md)

<details>
<summary>截图与素材来源</summary>

- 网页截图取自 MIT Missing Semester 的 *Version Control and Git*，中文节选沿用原讲义许可。[提交历史](https://missing.csail.mit.edu/2026/version-control/#modeling-history-relating-snapshots) · [快照](https://missing.csail.mit.edu/2026/version-control/#snapshots) · [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)
- Overleaf 论文为 Abraham 等人的 *Tau Neutrinos in the Next Decade: from GeV to EeV*。PDF 示例为 Anandh、Ghose 和 Ganesan 的 *FastVPINNs*，公式图截取自第 1 页。[中微子论文](https://doi.org/10.1088/1361-6471/ac89d2) · [FastVPINNs](https://doi.org/10.21105/joss.06764) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- 截图中的中文译文和公式识别结果由离线演示接口提供。街道测温笔记为示例资料。

</details>

由 P&I Lab 开发。
