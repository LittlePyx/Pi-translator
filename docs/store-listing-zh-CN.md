# Pi Translator 商店文案（v0.22.0 · Chrome Web Store & Microsoft Edge Add-ons）

> 合规提示（Chrome Web Store `Yellow Argon` 规则）：中英文商店标题、简短说明与完整详情中**均不罗列任何第三方大模型或云厂商名称**，统一表述为“自备兼容接口的云端或本机翻译 API Key（BYOK）”，确保一次过审。

---

## 一、简体中文（`zh_CN`）

### 名称
Pi Translator

### 简短说明（`<= 132` 字符）
网页划词即译、快捷查词互译与原位双语阅读；兼顾 Overleaf 公式保护、PDF 双栏对照与生词本导出。支持自备 API Key。

### 完整说明

Pi Translator 是由 P&I Lab 开发的网页与科研阅读翻译扩展，同时适配 Google Chrome 与 Microsoft Edge。日常浏览外文网页时保持一屏轻量即译；进入学术论文、PDF 或 Overleaf 写作场景时，自动提供公式保护、双栏重排、术语一致性与文献笔记工具。

采用自备 API Key（BYOK）直连模式：连接你自己的云端或本机兼容翻译接口，文字与多模态视觉模型可一键联配或分别指定，扩展本身零订阅费、零中转服务器。

核心功能：
- 快捷查词与自动互译：工具栏面板与侧栏内置查词框，输入英文单词 0ms 本地预览音标、词性与多义项并支持系统本地语音朗读；按回车请求精译，输入当前目标语言时自动反向互译。
- 网页划词与连续侧栏：通过浮动按钮、单键 T 快译、右键菜单或快捷键按需翻译；支持 8 种目标语言（简中、繁中、英、日、韩、德、法、西），固定侧栏后连续划词自动更新并支持全文与逐句对照。
- 网页原位双语与盲读模式：主动开启后在正文段落下方渐进插入译文，完整保留代码块与数学公式；提供标准对照、弱化引用线与“盲读模糊（点击揭示）”三种阅读样式，可随时暂停或一键恢复原网页。
- 外语学习生词本：在划词释义卡、侧栏或查词框一键收藏单词，在本地文档库检索、复习，并一键导出标准 Anki（.tsv）记忆卡片或 Markdown 词汇表。
- Overleaf 与 LaTeX 保护：在源码编辑器内直接划词翻译，自动锁定数学环境、引用与宏命令不被破坏，并支持悬浮一键复制已渲染公式的 LaTeX 源码或可直接粘贴至 Word 的原生 MathML。

PDF 精读与学术辅助：
- 内置 PDF 阅读器启动台支持打开本地 PDF、粘贴在线 PDF 链接或输入学术预印本编号一键直开，并展示最近阅读进度与页面夜间护眼色滤镜。
- PDF 全文双语对照：本机智能识别双栏阅读顺序并过滤重复页眉页脚，预览段数后按需翻译；对照视图支持悬停译文高亮原页区域、Alt + 点击原文反向定位译段，以及框选识别复杂跨栏公式与图表。
- 学术笔记、段落解析与引用导出：支持页级书签、高亮批注、多视角段落解析（综合含义 / 符号与推导 / 长难句拆解 / 论点与作用），以及一键复制或导出 BibTeX、RIS、APA、GB/T 7714 四种参考文献格式（支持按 DOI 或预印本编号按需补全文献元数据）。

隐私与数据安全：
- 无广告、无分析、无遥测；翻译请求从浏览器直接发送至你配置的接口地址，不经过开发者服务器。
- 仅发送用户主动选中的文本、明确启动翻译的段落或二次确认的局部选框画面；完整本地 PDF 文件永不上传。
- API Key、文档库译文、生词本、术语与批注均保存在本机（API Key 可在设置中随时切换“本机持久保存”或“仅当前会话保存”，导出备份始终不含 Key）。

v0.22.0 更新亮点：
1. 新增面板与侧栏主动查词/双向自动互译框，内置本地离线英汉词表毫秒级音标预览。
2. 新增本地生词本（支持一键导出 Anki .tsv 卡片）与网页双语“盲读模糊”样式。
3. PDF 启动台支持在线链接与预印本编号直开及最近阅读列表；阅读器内支持直接切换目标语种、夜间护眼色与双栏原文↔译文双向定位。
4. 已渲染数学公式支持悬停一键复制标准 LaTeX 或 Word 兼容 MathML；引用导出新增一键复制、APA / GB/T 7714 格式，段落解释新增多视角追问胶囊且网页内容脚本体积缩减超 41%。

---

## 二、English (`en`)

### Name
Pi Translator

### Short Description (`<= 132` chars)
Lightweight web selection & inline bilingual translator with quick lookup, LaTeX/formula protection, PDF reader, and Anki export.

### Detailed Description

Pi Translator is a lightweight everyday webpage and academic paper translation extension built by P&I Lab for Google Chrome and Microsoft Edge. It stays clean and unobtrusive for daily reading while providing formula preservation, two-column PDF reflow, terminology consistency, and citation tools whenever you read papers or write in Overleaf.

Bring Your Own API Key (BYOK): connect directly to your preferred OpenAI-compatible cloud or local translation endpoint. Text and multimodal vision models can be paired in one step or configured separately, with zero subscription fees and no relay servers.

Key Features:
- Quick Lookup & Auto-Reverse Translation: Type words or sentences directly in the popup or side panel. Single English words show a 0ms local offline phonetic/POS preview with local TTS pronunciation; press Enter for full translation with automatic reverse translation when typing in your target language.
- Web Selection & Continuous Side Panel: Translate via floating button, optional single-key "T" trigger, context menu, or keyboard shortcut across 8 target languages (Simplified/Traditional Chinese, English, Japanese, Korean, German, French, Spanish) with full-text and sentence-by-sentence views.
- Inline Bilingual Webpage & Blind-Reading Styles: Progressively display translations beneath source paragraphs while preserving code blocks and math formulas. Switch between Standard, Subtle Quote, and Blur-to-Reveal (blind reading for language learners) styles, or restore the original page in one click.
- Local Vocabulary Book & Anki Export: Save words from lookup cards, the side panel, or the quick lookup bar, search them locally, and export ready-to-import Anki (.tsv) flashcards or Markdown lists.
- Overleaf & Formula Protection: Translate prose inside LaTeX manuscripts without breaking commands, citations, or math environments. Hover any rendered formula to copy clean LaTeX or Word-compatible native MathML in one click.

PDF Reader & Research Workflow:
- Built-in PDF launchpad opens local files, direct PDF URLs, or preprint IDs/links with recent-reading cards and an optional eye-care night page tint.
- Two-Column PDF Bilingual Compare: Reflows multi-column papers locally before translation, highlights the corresponding source box on hover, supports Alt + Click from the PDF page to jump to its translation block, and offers user-confirmed region capture for complex equations and tables.
- Citations, Notes & Multi-Angle Passage Explanation: Save highlights and notes locally, inspect passages across 4 focused angles (Overview, Symbols & Derivation, Clause Breakdown, Argument Role) with rendered math, and copy or export citations in BibTeX, RIS, APA, or GB/T 7714 formats with optional user-authorized DOI/preprint metadata lookup.

Privacy First:
- No ads, analytics, or telemetry. Requests go directly from your browser to your configured API endpoint.
- Only explicitly selected text, user-started paragraphs, or user-confirmed region crops are sent; complete local PDF files are never uploaded.
- API keys, vocabulary entries, notes, and glossaries stay on your device (switchable anytime between persistent local storage and current-session-only storage; exported backups never include API keys).
