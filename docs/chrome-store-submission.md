# Pi Translator：Chrome Web Store（Chrome 应用商店）完整提审手册

> 适用版本：当前构建 `v0.23.0`（Chrome 专用包 `.output/tex-selection-translator-0.23.0-chrome.zip`，完整 5 语种合规商店介绍与 Featured 徽章自荐材料同步见 `docs/store-listing-multilingual-v0.23.0.md`）。所有文案均针对 `Google Chrome` 与 `v0.23.0` 全部权限及隐私说明对齐，严禁罗列第三方模型品牌/厂商关键词，可直接逐框复制粘贴。

---

## 一、提交后台与账号前置检查

- **开发者控制台入口**：https://chrome.google.com/webstore/devconsole
- **提交前确认 4 件事**：
  1. 已完成 Google Chrome 开发者一次性 \$5 注册费支付。
  2. 在后台左侧 **Account（账号）** 页面已填写 **Contact email（联系邮箱）** 并完成邮件点击验证（否则右上角 `Submit for review` 按钮不可点击）。
  3. 在 **Account** 页的 **Trader / Non-trader declaration** 中已勾选 **Non-trader（非交易商）** 并保存。
  4. 公开隐私政策地址 `https://github.com/LittlePyx/Pi-translator/blob/main/PRIVACY.md` 在无痕窗口可正常访问（建议同步更新公开 `PRIVACY.md` 中“Microsoft Edge 扩展”表述为“浏览器扩展（支持 Microsoft Edge 与 Google Chrome）”，确保审核员核对一致）。

---

## 二、上传安装包与图片素材清单

### 1. 上传扩展 ZIP 包
- **文件路径**：`.output/tex-selection-translator-0.23.0-chrome.zip`
- *(如上传前有新改动，先在终端运行 `npm run check:release:chrome` 重新生成并通过一致性与 132 字符描述长度校验。)*

### 2. Store listing 图片素材（尺寸均已精确匹配 Chrome 要求）
| 后台字段 | 尺寸要求 | 直接上传的本地文件路径 |
| :--- | :---: | :--- |
| **Store icon（商店图标）** | `128×128` PNG | 推荐 `store-assets/chrome-icon-128.png`（`96×96` 圆角白底卡片 + `16px` 透明边距，深浅色商店主题均清晰）<br>备选：`store-assets/chrome-icon-128-transparent.png`（纯透明底） |
| **Screenshots（屏幕截图，最多 5 张）** | `1280×800` PNG | 从 `store-assets/chrome-v0.22.0-2026-12-12/` 按顺序选以下 5 张：<br>1. `01-web-lightweight-selection.png`（日常网页 · 划词即译、0ms 秒查与生词本）<br>2. `02-web-bilingual-immersion.png`（原位双语 · 代码保护与盲读模式）<br>3. `03-pdf-bilingual-reader.png`（PDF 论文精读 · 双向定位与 Word 公式复制）<br>4. `04-overleaf-latex-protection.png`（Overleaf 写作与审稿 · 自动保护 LaTeX 命令）<br>5. `05-setup-and-terminology.png`（轻界面 · 深能力：一步联配接口，按需开启术语与笔记） |
| **Small promo tile（小型宣传图）** | `440×280` PNG | `store-assets/chrome-v0.22.0-2026-12-12/small-promo-440x280.png` |
| **Marquee promo tile（大型横幅宣传图）** | `1400×560` PNG | `store-assets/chrome-v0.22.0-2026-12-12/large-promo-1400x560.png` |

---

## 三、Tab 1：Store listing（商品详情文案 — 中英双语可直接粘贴）

- **Primary category（主分类）**：`Productivity` → `Tools`（或 `Workflow & Planning`）
- **Language**：默认随包读取 `简体中文 (zh_CN)` 与 `English (en)`；可在后台顶部切换语言分别粘贴下方完整说明（Detailed description）：

### 1. 简体中文完整说明（Detailed description - `zh_CN`）

```text
Pi Translator（PI 划词翻译器）是一款兼顾「日常轻量网页阅读」与「科研论文深度精读」的浏览器翻译扩展。平时浏览外文网页，只需选中词句即可原位查看干净译文，界面克制、不弹广告、不打扰阅读视线；进入 Overleaf 写论文或打开双栏学术 PDF 时，公式锁定、原文旁双语对照、术语核对与本地笔记等深层能力自动就位。

支持自备 API Key（BYOK）直连翻译服务：可选择内置服务商预设，或连接任意自定义兼容接口与本机模型服务。检测到支持视觉的模型时，可一步同步开启公式与局部图像识别，调用费用由你所选的服务商按自身规则结算。

日常轻量阅读：
• 网页划词即译：通过选中浮标、右键菜单或快捷键（Alt+Shift+T）按需翻译，支持自由拖动卡片、一键复制、多语种互译及通用、学术、直译风格切换。
• 连续翻译侧栏：支持页面内侧栏与浏览器原生侧边栏；固定后继续划选其他句子，译文自动跟随更新，并支持全文与逐句对照。
• 网页原位双语：主动开启后在原段落下方渐进展开译文，完整保留代码块与数学排版；支持单段快捷翻译、随时暂停继续或一键清除还原。

科研写作与 PDF 精读（按需开启，不增加日常负担）：
• Overleaf 与 LaTeX 语法保护：在源码编辑器中直接划词翻译，严格锁定引用命令、数学环境与宏结构不被改写。
• 双栏 PDF 原文旁双语：支持在浏览器原生 PDF 阅读器中右键选词翻译，或用内置 Pi PDF 阅读器打开论文——本机自动重排双栏阅读顺序，按整篇、当前页或页码范围对照精读并渲染数学公式（扫描版 PDF 文字层识别需配置兼容的坐标 OCR 接口）。
• 公式与图表局部框选：优先在本机提取可靠文字；确需视觉识别时，仅在你确认选框后发送局部截图（需配置兼容的视觉模型），支持公式排版预览与 LaTeX 复制。
• 术语一致与本地资料库：支持锁定公式手工校订译文、维护研究领域与单篇论文术语（跨论文复用须人工确认，不改写既有手工修正）；高亮摘录与批注统一保存在本机文档库，支持检索、定位回原文出处，以及按需勾选笔记生成带出处的小结。

隐私与本地优先：
所有翻译请求均从你的浏览器直接发往你配置的 API 接口，不经过任何开发者中转服务器，无账号体系、无遥测统计、无广告。扩展绝不自动上传完整 PDF 文件或选框外画面，仅发送你主动划选的文字、明确启动翻译的段落、确认的局部选框或主动勾选小结的笔记。API Key 默认仅保存在当前浏览器会话内存中（可按需开启本机持久保存），导出配置备份时自动排除 API Key。
```

### 2. 英文完整说明（Detailed description - `en`）

```text
Read web articles, Overleaf manuscripts, and research PDFs with translation close at hand. Select a word, sentence, or paragraph and click Pi Translator to view its translation in place, or keep the continuous sidebar open to translate successive selections as you read.

For longer articles, start inline bilingual reading to display translations directly beneath original paragraphs while preserving code blocks and rendered mathematics. You can preview scope, pause or resume at any time, translate single paragraphs with a modifier click, or clear translations to restore the original page.

Bring your own translation API (BYOK). Choose a built-in provider preset or connect your own custom compatible cloud or local model endpoint. Enter your API Key and select an available model—multimodal models can pair text and formula or image region translation in one step. API usage and billing are governed directly by your chosen provider.

Technical and PDF reading workflow:
- Overleaf and LaTeX protection: Translate LaTeX selections directly inside the editor while keeping commands, math environments, and citation macros intact.
- Built-in Pi PDF reader and browser PDF side panel: Translate selections from the browser's built-in PDF viewer via the context menu, or open PDFs in Pi PDF for side-by-side bilingual full-document or page-range translation, equation and figure region capture (requires a compatible vision model), and coordinate OCR on scanned pages (requires a compatible coordinate OCR endpoint).
- Verifiable editing and notes: Edit translations locally with LaTeX formulas locked against accidental corruption, maintain document glossaries, reuse confirmed terms across papers with provenance, save highlights and annotations, search your local document library, review local reading recaps, and generate source-linked summaries from explicitly selected notes.

Privacy and local-first storage:
Pi Translator includes no middleman servers, telemetry, analytics, or ads. Requests are sent directly from your browser to the API endpoint you configure. Only text you explicitly select or start translating, confirmed cropped regions, or notes you explicitly select for summarization are sent; complete PDF files are never uploaded. API Keys default to browser session storage (persistent local storage is opt-in) and are excluded from configuration exports.
```

### 3. 其他网址字段（Additional fields）
- **Official URL / Homepage URL**：`https://github.com/LittlePyx/Pi-translator`
- **Support URL**：`https://github.com/LittlePyx/Pi-translator/issues`

---

## 四、Tab 2：Privacy practices（隐私权实践 — 英文逐框复制粘贴）

### 1. Single purpose description（单一用途说明）

```text
Pi Translator translates user-selected content, confirmed visible regions, and explicitly started webpage or PDF prose in Google Chrome and Overleaf while preserving LaTeX structures. Confirmed regions extract reliable local text first and send only the user-confirmed cropped region to the user's configured multimodal API when image recognition is chosen. Local source navigation, highlights/notes, retained translations, manual corrections, confirmed terminology reuse, and user-initiated source-linked note summaries all directly support reading and reviewing those translated documents. All requests go directly to the user-configured API without middleman servers.
```

### 2. Permission justifications（全部 8 项权限 + Host 权限逐项说明）

> Chrome 后台会根据 `manifest.json` 自动列出以下输入框，请按名称对应粘贴：

- **`storage`**
```text
Stores extension settings, API profiles, UI theme/language preferences, optional per-site language/pause choices, session translation history/cache, local vocabulary book entries, PDF reading positions, and page bookmarks locally. When explicitly saved or retained by the user, translations, formula structures, revision history, optional local PDF file copies (in IndexedDB), PDF/webpage highlights and annotations, project/tag organization, and confirmed terminology provenance are stored locally on the user's device. API Keys are stored locally on the device by default (and can be switched to browser session-only storage at any time); user-triggered backups exclude API Keys.
```

- **`contextMenus`**
```text
Adds the "Use Pi Translator to translate selected text" context-menu item when text is selected on a webpage or in Google Chrome's built-in PDF viewer. Clicking this menu item is an explicit user gesture that translates only the current selection; it is never used to monitor browsing.
```

- **`activeTab`**
```text
Temporarily accesses only the currently active tab after an explicit user gesture (toolbar popup action, keyboard shortcut, context-menu click, or "Open with Pi" PDF handoff). Used to read the active selection, display the packaged translation UI, pass the current PDF URL to the packaged Pi PDF reader, or capture only a user-drawn and explicitly confirmed region of the visible tab. Never used for full-page, continuous, or background capture, nor to track browsing history.
```

- **`scripting`**
```text
Injects only packaged content scripts to render the selection trigger, translation card, continuous sidebar, inline bilingual paragraph view, and one-shot webpage region selector on Overleaf, on the active tab via activeTab, or on websites where the user explicitly granted optional host access. No remote code is ever downloaded or executed.
```

- **`sidePanel`**
```text
Displays translation results in Google Chrome's native side panel when the user explicitly selects browser side-panel mode for webpages or triggers context-menu translation inside Chrome's built-in PDF viewer. Side panels are scoped to the originating tab and never open automatically during ordinary browsing.
```

- **`offscreen`**
```text
Keeps an explicitly started Pi PDF full-document translation queue running if Google Chrome freezes the background reader tab. The packaged offscreen/background document uses bundled PDF.js code solely to process the approved translation queue and render approved paragraph crops locally in memory. It never starts translation or OCR automatically, never captures webpages, never uploads complete PDF files, and disposes task state when stopped or closed.
```

- **`declarativeNetRequestWithHostAccess`（Optional permission）**
```text
Optional permission, disabled by default and requested only if the user explicitly turns on "Open PDFs in Pi Reader by default" in settings. Used solely to install local dynamic redirect rules that route top-level HTTP(S) GET responses with PDF content-type to the packaged Pi PDF reader (skipping attachment downloads, embedded frames, and signed/tokenized links), plus temporary per-tab session bypass rules when the user clicks "Open in browser reader". Turning off the setting removes the rules immediately. No automatic translation or browsing tracking occurs.
```

- **`webNavigation`（Optional permission）**
```text
Optional permission, disabled by default and requested only when the user explicitly enables "Open PDFs in Pi Reader by default". Used exclusively with a `{ schemes: ["file"] }` filter on `onBeforeNavigate` (top-level frame `.pdf` files only, when the user has also enabled "Allow access to file URLs" in chrome://extensions) so local PDF files can open directly in the packaged Pi PDF reader. It never monitors web browsing history or transmits URLs.
```

- **Host permission justification（`https://www.overleaf.com/*` & optional `<all_urls>`）**
```text
Access to https://www.overleaf.com/* is required at install time so users can select and translate LaTeX source text directly inside Overleaf project editors. Optional host permissions (<all_urls>) are NOT granted at install time; narrow per-origin permissions are requested at runtime only when the user connects a custom/chosen OpenAI-compatible API endpoint, opens an online PDF in Pi PDF, looks up an explicit DOI or preprint ID via https://api.crossref.org/* or https://api.datacite.org/* in the citation export dialog, enables persistent floating selection buttons on chosen sites, or initiates webpage region capture from Chrome's side panel (because side-panel clicks do not grant activeTab for captureVisibleTab). Even when granted, only user-selected text, explicitly started document paragraphs, or user-confirmed cropped regions are sent to the user's configured API. Plain HTTP API endpoints are restricted to localhost.
```

### 3. Are you using remote code?（远程代码声明）
- 选择：**No, I am not using remote code.**
- Justification（如有说明框）：
```text
All executable JavaScript, PDF.js, KaTeX, workers, and stylesheets are bundled inside the extension package. No remote scripts, modules, WebAssembly, or eval-based code strings are downloaded or executed. Responses from user-configured translation APIs and optional Crossref DOI metadata lookups are parsed strictly as data/content and never executed as code.
```

### 4. Data usage（数据使用勾选与合规承诺）
- 在 **What user data do you plan to collect from users now or in the future?** 中，**仅勾选以下 2 项**（与隐私政策严格对应，因为用户将 API Key 存入扩展，且主动将待译网页文字/截图发往自己配置的第三方 API）：
  - `[x]` **Authentication information**（用户自行配置的第三方翻译服务 API Key，仅用于向所选 API 鉴权）
  - `[x]` **Website content**（仅限用户主动划选、明确启动全文翻译的正文段落、主动确认的局部选框截图，或主动勾选生成小结的已保存笔记）
- 其余 7 项（Personally identifiable information、Health、Financial、Personal communications、Location、Web history、User activity）**全部不勾选**。
- 底部 **3 个合规承诺复选框（Certifications）** 全部勾选：
  - `[x]` I do not sell or transfer user data to third parties, outside of the approved use cases
  - `[x]` I do not use or transfer user data for purposes that are unrelated to my item's single purpose
  - `[x]` I do not use or transfer user data to determine creditworthiness or for lending purposes
- **Privacy policy URL（隐私政策网址）**：
  `https://github.com/LittlePyx/Pi-translator/blob/main/PRIVACY.md`

---

## 五、Test instructions（给 Google 审核员的测试说明模板）

> [!CAUTION]
> **安全提醒**：请仅在 Chrome Web Store 后台网页的 **Test instructions** 输入框中把下方的 `<YOUR_TEMP_REVIEW_API_KEY>` 替换为你专门准备的**临时、低额度审核专用 Key**（例如沿用阿里云百炼北京兼容接口或 OpenRouter 临时限额 Key）。**绝不要把真实 Key 保存回本地文档或 Git 仓库**，审核通过上架后可随时停用或限额该临时 Key。

将以下精简英文说明（控制在 Chrome 后台 `Additional instructions` **500 字符上限**以内，约 450 字符）填入后台 **Test instructions** 框并把 `<REPLACE_WITH_TEMP_REVIEW_API_KEY>` 替换为临时 Key：

```text
BYOK extension (no backend). Setup wizard opens on install:
1. Step 1: Next. Step 2: Select "阿里云百炼 / Qwen", enter API Key: <REPLACE_WITH_TEMP_REVIEW_API_KEY>, click "Connect and load models".
2. Step 3: Model "qwen3.7-plus" (keep formula/image sync checked), click "Save and start".
3. Test: Select English text on any webpage -> click floating Pi icon (or toolbar Pi -> "Translate webpage body"). For PDF: toolbar Pi -> More -> Open PDF reader.
```

---

## 六、Distribution（发布范围设置建议）

- **Visibility（可见性）**：
  - 如果想上架后直接公开可搜到：选 **Public（公开）**。
  - 如果想过审后先自己从商店装一次测完再公开：可先选 **Unlisted（不公开列出，仅持链接可访问）**，验证无误后随时一键切为 **Public**。
- **Geographic distribution（地区）**：选 **All regions（所有国家/地区）**。
- 全部填妥后，点击右上角 **Save draft（保存草稿）**，核对无红色必填缺漏项后点击 **Submit for review（提交审核）**（首次包含 `<all_urls>` 可选主机权限的 MV3 扩展，Google 审核通常在 **2–5 个工作日** 左右完成）。
