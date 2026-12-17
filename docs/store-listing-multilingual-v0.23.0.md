# Pi Translator v0.23.0 — 多语言合规商店文案与 Chrome 精选徽章自荐材料

> 合规红线：以下全部 5 语种文案均严格遵循 Chrome Web Store 与 Microsoft Edge Add-ons 审核规范，**不罗列任何第三方模型品牌名或厂商关键词**（规避 Yellow Argon / Keyword Spam 风险），仅准确描述产品自有功能、自带 API（BYOK）架构与本地优先隐私边界。

---

## 一、五语种商店标题与短描述（均 ≤ 132 字符，已同步至 `public/_locales/`）

| 语言 | 扩展名称 | 短描述（Summary / Short description） | 字符数 |
| :--- | :--- | :--- | :---: |
| 简体中文 (`zh_CN`) | `Pi Translator` | `网页划词与原位双语、PDF 论文双栏对照及 Overleaf 翻译扩展，支持公式保护、零 Key 本机查词与术语笔记。` | 54 |
| English (`en`) | `Pi Translator` | `Bilingual web, PDF & Overleaf translator with LaTeX formula protection, local lookup, document glossaries and private notes.` | 124 |
| 繁體中文 (`zh_TW`) | `Pi Translator` | `網頁劃詞與原位雙語、PDF 論文雙欄對照及 Overleaf 翻譯擴充功能，支援公式保護、零 Key 本機查詞與術語筆記。` | 57 |
| 日本語 (`ja`) | `Pi Translator` | `Web・PDF・Overleaf対応の対訳拡張機能。LaTeX数式保護、ローカル辞書検索、用語集とメモ管理をブラウザ内で完結。` | 64 |
| 한국어 (`ko`) | `Pi Translator` | `웹·PDF·Overleaf 이중언어 번역 확장 프로그램. LaTeX 수식 보호, 로컬 사전 조회, 용어집과 노트를 지원합니다.` | 66 |

---

## 二、五语种完整商店说明（Detailed Description）

### 1. 简体中文 (`zh_CN`)

```text
Pi Translator（PI 划词翻译器）是一款兼顾「日常轻量网页阅读」与「科研论文深度精读」的浏览器翻译扩展。日常浏览外文网页时，选中词句即可原位查看干净译文，界面克制、无广告、不打扰阅读；进入 Overleaf 写论文或打开双栏学术 PDF 时，公式锁定、原文旁双语对照、交叉引用悬停预览、术语校订与本机笔记等能力自动就位。

支持零 Key 本机先行体验与自带 API（BYOK）直连翻译服务：未配置 API Key 时，内置本机词表与浏览器已就绪的端侧语言包即可完成基础查词与短句翻译（绝不静默下载大体积模型）；配置自有 API Key 后，可通过内置通用预设或任意自定义兼容接口（云端或本机推理服务）获得完整精译与视觉公式识别能力，调用费用直接由你所选的服务商按其规则结算。

日常轻量阅读：
• 网页划词即译：通过选区浮标、右键菜单或快捷键（Alt+Shift+T）按需翻译，支持自由拖动卡片、一键复制、8 种目标语种互译及通用、学术、直译风格切换。
• 连续翻译侧栏：支持页面内侧栏与浏览器原生侧边栏；固定后继续划选其他句子，译文自动跟随更新，并支持全文与逐句对照。
• 网页原位双语：主动开启后在原段落下方渐进展开译文，完整保留代码块、表格与数学排版；支持单段快捷键翻译/收起、动态列表恢复、柔和底色与盲读显形等双语样式。
• 多出处生词本：划词一键收藏生词与例句出处，同一生词可记录多篇文档语境，一键跳回原句或 PDF 原页，支持导出 Anki 卡片与本机备份。

科研写作与 PDF 精读（按需启用，不增加日常负担）：
• Overleaf 中英学术写作与 LaTeX 保护：在源码编辑器中直接划词中英互译与英文学术润色，严格锁定引用命令、数学环境与宏结构不被改写，支持可确认术语的双向复用。
• 双栏 PDF 原文旁双语与交叉引用微预览：支持在浏览器原生 PDF 阅读器右键划词，或在内置 Pi PDF 阅读器中自动重排双栏阅读顺序，按整篇、当前页或页码范围对照精读；悬停或按 Alt+Enter 即可预览论文内部公式、图表与文献交叉引用，无需跳离当前行。
• 学术论文库一键直开：在已授权的常见学术论文页面自动识别正文 PDF，提供「用 Pi 阅读」直达入口。
• 公式与图表局部框选：优先在本机提取可靠文字；确需视觉识别时，仅在你确认选框后发送局部截图（需配置兼容的视觉模型），支持公式排版预览与 LaTeX / MathML 复制。
• 术语一致与本机资料库：支持锁定公式手工校订译文、维护研究领域与单篇论文术语（跨论文复用须人工确认，不改写既有手工修正）；高亮摘录与批注统一保存在本机文档库，支持检索、返回原文出处与按需勾选笔记生成带出处的小结。

隐私与本地优先：
所有翻译请求均从你的浏览器直接发往你配置的 API 接口，不经过任何开发者中转服务器，无账号体系、无遥测统计、无广告。扩展绝不自动上传完整 PDF 文件或选框外画面，仅发送你主动划选的文字、明确启动翻译的段落、确认的局部选框或主动勾选小结的笔记。配置导出与文档库备份默认排除 API Key，你的笔记与生词完全掌握在本机。
```

### 2. English (`en`)

```text
Pi Translator is a browser translation extension built for both lightweight daily web reading and focused academic research. Select a word, sentence, or paragraph on any web page to read a clean translation in place—with no ads, no clutter, and no interruption. When you open an Overleaf manuscript or a two-column research PDF, LaTeX protection, side-by-side bilingual reading, citation hover previews, document glossaries, and local notes are ready on demand.

Start immediately or bring your own API (BYOK): Even before configuring an API key, the built-in local lexicon and any already-ready browser on-device language pack can assist with quick lookups (Pi Translator never silently downloads language models). When you connect your own compatible cloud or local API endpoint, you unlock full-document translation, academic polishing, and optional vision-based equation recognition—billed directly by your chosen provider.

Everyday web reading:
- Selection translation & continuous sidebar: Translate via the selection trigger, context menu, or shortcut (Alt+Shift+T). Pin the in-page or native browser side panel to follow successive selections as you read, with full and sentence-by-sentence views.
- Inline bilingual reading: Display translations beneath original paragraphs while preserving code blocks, tables, and rendered math. Toggle single paragraphs with a modifier click, choose reading styles (including hover-to-reveal), and keep translations resilient across dynamic pages.
- Multi-source vocabulary book: Save words with their original sentence context across multiple web pages and PDFs, jump back to the exact source, and export study decks (including Anki TSV) locally.

Academic writing & PDF research workflow:
- Overleaf translation & LaTeX-safe polishing: Translate and polish academic drafts directly inside the Overleaf source editor while locking math environments, citations, and custom macros against accidental edits.
- Built-in Pi PDF reader & cross-reference peek: Translate selections from the browser's native PDF viewer via context menu, or open PDFs in Pi PDF for two-column-aware side-by-side bilingual reading. Hover (or press Alt+Enter) on internal citations, figures, and equation references for an instant in-place preview without losing your spot.
- Equation & figure region capture: Extracts reliable local text first; when vision recognition is needed, sends only the user-confirmed cropped region to your configured vision-capable model, with one-click LaTeX and Word-compatible MathML copy.
- Verifiable terminology & local library: Manually edit translations with formulas locked, maintain per-document and domain glossaries (cross-paper reuse requires explicit confirmation), keep highlights and annotations locally, search your document library, and generate source-linked summaries from explicitly selected notes.

Privacy and local-first architecture:
No middleman servers, no user accounts, no analytics, and no ads. Requests go directly from your browser to the API endpoint you configure. Only text you explicitly select or start translating, confirmed cropped regions, or notes you explicitly choose to summarize are transmitted; complete PDF files are never uploaded. API keys are excluded from configuration and library exports.
```

### 3. 繁體中文 (`zh_TW`)

```text
Pi Translator（PI 劃詞翻譯器）是一款兼顧「日常輕量網頁閱讀」與「學術論文深度精讀」的瀏覽器翻譯擴充功能。瀏覽外文網頁時，選取字詞或句子即可原地查看清晰譯文，介面克制、無廣告、不干擾閱讀；進入 Overleaf 撰寫論文或開啟雙欄學術 PDF 時，公式鎖定、原文旁雙語對照、交叉引用懸停預覽、術語校訂與本機筆記等功能即刻就位。

支援免 Key 本機先行查詞與自備 API（BYOK）直連翻譯服務：未設定 API Key 時，內建本機詞表與瀏覽器已就緒的端側語言包可協助基礎查詞（絕不靜默下載語言模型）；連接你自己的相容雲端或本機 API 端點後，即可啟用全文對照翻譯、學術潤飾與視覺公式辨識，費用直接依你所選服務商的規則計算。

日常輕量閱讀：
• 網頁劃詞即譯：透過選取浮標、右鍵選單或快捷鍵（Alt+Shift+T）按需翻譯，支援拖曳卡片、一鍵複製、8 種目標語種互譯及通用、學術、直譯風格切換。
• 連續翻譯側欄：支援頁面內側欄與瀏覽器原生側邊欄，固定後繼續選取其他句子即可自動更新譯文，支援全文與逐句對照。
• 網頁原位雙語：主動開啟後於原段落下方展開譯文，完整保留程式碼區塊與數學排版；支援單段快捷翻譯／收合與多種閱讀視覺樣式。
• 多出處生詞本：劃詞一鍵收藏生詞與原句出處，同一詞條可保存多篇文檔例句並快速返回原處，支援匯出 Anki 記憶卡與本機備份。

學術寫作與 PDF 精讀：
• Overleaf 學術寫作與 LaTeX 保護：於原始碼編輯器內直接進行中英翻譯與英文學術潤飾，嚴格鎖定引用指令、數學環境與巨集結構不被改寫。
• 雙欄 PDF 雙語對照與交叉引用微預覽：支援瀏覽器原生 PDF 右鍵劃詞，或以內建 Pi PDF 閱讀器自動重排雙欄順序進行全文／頁碼範圍對照；懸停或按 Alt+Enter 即可原地預覽公式、圖表與文獻引用。
• 公式與圖表局部框選：優先於本機擷取可靠文字；需視覺辨識時，僅於你確認選框後傳送局部截圖（須配置相容視覺模型），支援一鍵複製 LaTeX 與 MathML。
• 術語一致與本機資料庫：支援鎖定公式手工校訂譯文、管理領域與單篇文檔術語，並將高亮摘錄與批註保存於本機，支援檢索與回溯原文出處。

隱私與本機優先：
所有翻譯請求皆從瀏覽器直接送往你設定的 API 端點，不經任何開發者中轉伺服器，無帳號系統、無遙測追蹤、無廣告。絕不自動上傳完整 PDF 檔案，設定與資料庫備份自動排除 API Key。
```

### 4. 日本語 (`ja`)

```text
Pi Translator は、日常の軽快な Web ブラウジングから学術論文・技術文書の精読までを支えるブラウザ翻訳拡張機能です。Web ページ上の語句や段落を選択するだけで、広告や煩雑な装飾なしにその場で自然な訳文を確認できます。Overleaf での論文執筆や2段組み PDF の閲覧時には、LaTeX 数式保護、並列対訳、参照プレビュー、用語集・ローカルメモ機能がオンデマンドで機能します。

API キーなしでのローカル辞書検索と BYOK（ご自身の API 接続）に対応：API キー未設定でも内蔵のローカル辞書およびブラウザに準備済みの言語パックで基本検索を行えます（モデルを無断でダウンロードすることはありません）。ご自身の互換 API エンドポイント（クラウドまたはローカル実行環境）を接続すれば、長文対訳、学術英文推敲、数式領域の画像認識まで利用できます。利用料金はご選択の提供元の規約に従います。

日常の Web 読書：
• 選択翻訳と連続サイドバー：選択ボタン、右クリックメニュー、ショートカット（Alt+Shift+T）で即座に翻訳。ページ内またはブラウザ標準サイドパネルに固定すれば、読み進めながら選択箇所の訳文を連続表示できます。
• インライン対訳モード：コードブロックや数式レイアウトを崩さずに原文段落の直下へ訳文を表示。修飾キー＋クリックによる段落単位の翻訳・折りたたみにも対応します。
• 複数出典対応の単語帳：Web ページや PDF から語句を文脈ごと保存し、元の箇所へワンクリックで復帰可能。Anki 用 TSV 形式での書き出しやローカルバックアップにも対応します。

学術執筆・PDF 精読ワークフロー：
• Overleaf 翻訳と LaTeX 保護：ソースエディタ上で直接翻訳・学術英文推敲を行い、数式環境・引用コマンド・マクロ構造を保護します。
• 内蔵 Pi PDF リーダーと相互参照プレビュー：2段組み論文の読み順をローカルで整え、ページ範囲または全文を原文と並べて対訳表示。数式・図表・文献参照にホバー（または Alt+Enter）するだけで、現在の行を離れずに参照先をプレビューできます。
• 数式・図表の領域キャプチャ：まずローカルのテキスト抽出を優先し、画像認識が必要な場合のみユーザーが確定した範囲だけを送信（対応するビジョンモデル設定時）。LaTeX および Word 互換 MathML のワンクリックコピーに対応します。
• 用語統一とローカルライブラリ：数式をロックしたままの手動修正、文書別・分野別用語集の管理、ハイライトとメモの検索・出典ジャンプをすべてローカル優先で管理します。

プライバシーとローカル優先設計：
中継サーバー、アカウント登録、利用状況の追跡、広告は一切ありません。翻訳リクエストはブラウザから設定した API エンドポイントへ直接送信されます。PDF ファイル全体が自動アップロードされることはなく、API キーはバックアップ出力から自動的に除外されます。
```

### 5. 한국어 (`ko`)

```text
Pi Translator는 가벼운 일상 웹 읽기와 깊이 있는 학술 논문·기술 문서 정독을 모두 지원하는 브라우저 번역 확장 프로그램입니다. 외국어 웹 페이지에서 단어나 문장을 선택하면 광고나 방해 요소 없이 제자리에서 깔끔한 번역을 확인할 수 있으며, Overleaf 논문 작성이나 2단 학술 PDF를 열면 LaTeX 수식 보호, 나란히 보는 이중언어 번역, 교차 참조 미리보기, 용어집과 로컬 노트 기능이 필요에 따라 바로 작동합니다.

API 키 없는 로컬 사전 조회와 BYOK(사용자 API 직접 연결) 지원: API 키를 설정하기 전에도 내장 로컬 사전과 브라우저에 이미 준비된 언어 팩으로 빠른 조회가 가능합니다(언어 모델을 몰래 다운로드하지 않습니다). 사용자가 직접 호환 클라우드 또는 로컬 API 엔드포인트를 연결하면 문서 전체 번역, 학술 문장 다듬기, 수식·도표 영역 인식을 사용할 수 있으며 요금은 선택한 제공업체의 기준에 따릅니다.

일상 웹 읽기:
• 선택 번역 및 연속 사이드바: 선택 트리거, 우클릭 메뉴, 단축키(Alt+Shift+T)로 즉시 번역하며, 페이지 내 또는 브라우저 기본 사이드 패널을 고정해 읽는 흐름에 맞춰 연속 번역할 수 있습니다.
• 원문 아래 인라인 이중언어: 코드 블록과 수식 서식을 유지한 채 원문 문단 아래에 번역을 표시합니다. 보조 키+클릭으로 문단별 번역 및 접기/펼치기를 제어할 수 있습니다.
• 다중 출처 단어장: 웹 페이지와 PDF에서 단어와 원문 문맥을 함께 저장하고 원위치로 바로 이동할 수 있으며, Anki용 TSV 내보내기 및 로컬 백업을 지원합니다.

학술 작성 및 PDF 정독 워크플로:
• Overleaf 번역 및 LaTeX 보호: 소스 편집기에서 바로 번역과 학술 영문 윤문을 수행하며 수식 환경, 인용 명령, 매크로 구조를 안전하게 잠금 보호합니다.
• 내장 Pi PDF 리더 및 교차 참조 미리보기: 2단 논문의 읽기 순서를 로컬에서 정리해 전체 또는 지정 페이지를 원문과 나란히 대조하며 읽습니다. 수식·그림·참고문헌 참조에 마우스를 올리거나 Alt+Enter를 누르면 현재 위치를 벗어나지 않고 즉시 미리볼 수 있습니다.
• 수식·도표 영역 캡처: 신뢰할 수 있는 로컬 텍스트 추출을 우선하며, 이미지 인식이 필요할 때만 사용자가 확정한 영역을 전송합니다(호환 비전 모델 설정 시). LaTeX 및 Word 호환 MathML 원클릭 복사를 지원합니다.
• 용어 일관성 및 로컬 라이브러리: 수식 잠금 수동 교정, 문서·분야별 용어집 관리, 하이라이트와 메모의 검색 및 원문 출처 복귀 기능을 로컬 우선으로 제공합니다.

개인정보 보호 및 로컬 우선 원칙:
중계 서버, 회원가입, 원격 측정, 광고가 전혀 없습니다. 모든 요청은 브라우저에서 사용자가 구성한 API 엔드포인트로 직접 전송됩니다. 전체 PDF 파일은 절대 자동 업로드되지 않으며, 설정 및 라이브러리 백업 시 API 키는 자동으로 제외됩니다.
```

---

## 三、Chrome Web Store 精选徽章（Featured Badge）自荐申请材料

> 官方自荐入口：Chrome Web Store Developer Support Form（选择 *My item → Nominate your extension to receive a Featured badge*）。以下英文材料可直接复制提交：

- **Extension ID**: `kjmmpddgnleabbdnkbocmpknionejgfd`
- **Extension Name**: `Pi Translator`
- **Store URL**: `https://chromewebstore.google.com/detail/pi-translator/kjmmpddgnleabbdnkbocmpknionejgfd`
- **Homepage / Open Source Repository**: `https://github.com/LittlePyx/Pi-translator`

### Nomination Statement（可直接粘贴）

```text
Pi Translator is an open-source, Manifest V3, privacy-first bilingual reading and academic translation extension designed to deliver both effortless daily web translation and rigorous technical/research reading (web articles, Overleaf LaTeX editors, and two-column academic PDFs).

Why Pi Translator exemplifies Chrome Web Store best practices:

1. Strict Manifest V3 & Least-Privilege Architecture:
   - Zero remote code execution: all JavaScript, PDF.js, KaTeX, workers, and stylesheets are bundled in the extension package.
   - Narrow default permissions: host access at install time is scoped strictly to Overleaf; web-wide and PDF reader permissions (`<all_urls>`, `declarativeNetRequestWithHostAccess`, `webNavigation`) are optional and requested only on explicit user opt-in.
   - Transparent privacy policy and BYOK (Bring Your Own Key) architecture: no developer middleman servers, no user accounts, no telemetry, and no ads. Requests go directly from the user's browser to their configured endpoint.

2. Polished User Experience & Thoughtful Design:
   - Calm, uncluttered UI with 8 curated light/dark themes, keyboard accessibility, and native Chrome Side Panel integration.
   - Instant zero-key startup with a bundled local lexicon and optional fallback to already-ready browser on-device language packs (never silently downloading models).
   - Deep technical ergonomics: LaTeX formula locking during translation and manual editing, one-click LaTeX & MathML copy, two-column-aware PDF cross-reference hover previews, multi-source local vocabulary book with Anki TSV export, and verifiable per-document glossaries.

3. Quality, Reliability & Global Reach:
   - Localized store metadata across 5 languages (English, Simplified Chinese, Traditional Chinese, Japanese, and Korean) and bilingual in-app UI (English and Simplified Chinese), supporting 8 translation target languages.
   - Verified by an automated test suite (1,700+ unit tests and end-to-end browser workflow checks) and publicly documented release verification and privacy practices.
   - Already well-received by early users on Microsoft Edge Add-ons (5.0 rating) and actively maintained for Google Chrome.
```
