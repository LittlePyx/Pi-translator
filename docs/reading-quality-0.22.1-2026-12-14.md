# Pi Translator 0.22.1 阅读与写作验收

2026-12-14 · 从本地构建 `4b8094a1586e` 更新到 `bc75d827d57f`。接续[生词本与查词稳定性验收](stability-0.22.1-2026-12-14.md)。下文日志相对于 `output/0221-reading-20261214/`。

## 阅读与翻译

| 操作 | 已核对的行为 |
| --- | --- |
| 浏览器本机翻译 | 语言包就绪后才可使用。对有内容的段落逐段检查，任一段只有空白或不可见格式符，提示分段重试，保留原文，不自动转发到云端。保留空行、Windows 换行、Unicode 段落分隔和受保护的 LaTeX。 |
| Overleaf 写作 | 默认中文时，选中中文草稿并点击翻译进入英文写作。结果菜单、失败重试、润色后再调整、两种侧栏沿用本次语言和公式保护。手动选择其他语言后按新方向翻译，不改全局偏好。 |
| 本文术语 | 正向词条优先。仅在 Overleaf 项目将中文稿译成英文时尝试反向匹配。中文词须实际出现，英文须有本地词典依据。发现歧义就跳过。普通网页、框选和公式符号不套用该推断。未修改原词条。 |
| 网页双语 | `Alt` 或 `Shift` 配合单击可从原文和译文两侧收放，沿用已完成结果。含链接、斜体的列表项不再拆出多余请求。只有段落的列表项按段翻译。段落前后还有文字时，按一条完整列表项翻译。 |
| 论文入口 | 按当前论文标识、主链接和明确元数据核对。页面切换论文后，在点击时重新确认地址，防止打开旧论文。正式清单和权限不变。 |
| PDF 引用 | 优先根据坐标和作者线索显示对应栏，保留无法确定的上下文。可悬停或在已聚焦的链接上按 `Alt + Enter`，按 `Tab` 选择放大或跳转，`Esc` 关闭。在预览内关闭后焦点返回原链接。 |

混排漏译用例在 `mixed-before.log` 中复现，旧流程遗漏内段前后的文字。修正后的测试单独解出待译内容，核对每句话只出现一次，不把相邻上下文算成翻译请求。还检查了仅显示译文、切回双语、点段内和段外文字收放、隐藏段落以及同一容器中的可见正文。

最初的失败样本见 `local-before.log`、`unicode-before.log`、`terms-before.log`、`reading-before.log` 与 `papers-before.log`。回归用例见单元测试及 `tests/e2e/reading-quality.spec.ts`。单独核查的网页和 Overleaf 框选记录见 `picture-verified-summary.json`，两次本地拦截的图像请求只带正向译法，未改存储中的术语或全局目标语言。

## PDF 实测

两篇本机原件共 282 个内部链接，指向 112 个不同目标（`pdf-all-links-2.json`）。69 个引用目标中，CNP 32 个、Normalizing Flows 36 个可定位到一栏。剩下的 `cite.bernardo2003non` 与印刷作者不匹配，保留两栏。该统计仅说明这两份文件的定位结果。缺少文字层、旋转后无法核实位置或证据不足时保留整宽。

两个阅读器问题在第一轮回归中复现。快速越过相邻引用时，旧卡片的关闭计时可能被取消。改为进入新引用时先清理旧预览和待处理渲染。修改页码后选中的数字可能被当成阅读区划词，现在只检查与 PDF 内容区域相交的选区。证据见 `pointer-first.json`、`pointer-fixed-test.json`、`events-last-page-ref-check-1.json` 和 `real-columns-columns-verified.json`。

HATNet 重开时曾在 11/11 页的准备阶段检查编号。暂停并放行本机读取后，四个编号完整恢复且没有额外请求。检查先等会话恢复，再按原时限核对编号、渲染、打印和导出。旧 CNP 保存样本则需区分当前段落、旧分段归档与新增的出版信息角色。两项诊断详见 [PDF 问题台账](pdf-translation-issues.md)。

## 离线验收

构建号 `bc75d827d57f1347173b679d4cc6fd17b8c9b2ca272af619c6a63aaf1cb488e0` 对应 298 个构建输入。两个浏览器的 ZIP 解开后各 50 个文件，文件哈希与相应构建目录完全相同。两份清单与更新前分别一致。严格类型、测试清单、敏感信息扫描、双包一致性和按 Windows 换行检查的 Git 行尾空白均通过。

| 检查 | 通过 | 记录 |
| --- | ---: | --- |
| 单元 | 1,532 项，172 个文件 | `unit-verified.log` |
| Edge 完整离线清单 | 716 项，70 个文件 | `edge-verified.log`、`offline-listed.log` |
| Chrome 包，完整 Chromium | 49 项 | `chromium-reading.log`、`chromium-integration.log` |
| Edge 精确 ZIP 安装、升级、重启和恢复 | 7 + 2 项 | `package-verified.log`、`legacy-verified.log` |
| 布局与深层交互 | 12 项 | `layout-verified.log` |
| 6 份历史网页回复的两条回放流程 | 2 项 | `web-verified.log` |
| 网页与 PDF 定位和返回 | 4 项 | `return-verified.log` |
| 两代 CNP 保存、断网、限流故障 | 5 + 5 项 | `verified-fault-130.log`、`verified-fault-129.log`、`verified-fault-assertions.json` |

各专项与主清单存在重叠，不合计为独立场景数。初轮 `full-edge.log` 属于中间构建，710 项通过、3 项失败，留作诊断。中间版本 `1f80012f6f35` 的 714 项也通过。额外对照发现段落前后的文字漏译后，补充两项混排检查并重新验证整个清单。单条结果、构建与附件指纹见 `offline-matrix.json`。首次同步后核验误读了中间版的 `edge-final.log`，核对最终 `edge-verified.log` 的 SHA-256 后通过，文件无需重拷。

升级来源为 0.16.0、0.17.0、0.20.0、0.21.0 和 0.22.0。本机基础样本缺少批注，最初 `release-exact.log` 的 v7 检查在准备阶段中止。现已添加样本检查，用含批注、书签和阅读位置的完整样本重跑整组，涵盖旧译文、公式、修正、修订和生词备份 v11。测试仅使用临时档案和假凭据。

论文入口在隔离副本中为 arXiv、OpenReview、Hugging Face Papers、ACL Anthology、CVF、PMLR 和 PMC 预置七个域名授权，其余文件与正式候选一致。每个离线样页仅取用一次相符的 PDF 并打开阅读器。动态样例还核对了两处切换论文后的过期点击和每页新增 800 个无关链接，按钮没有重复更新。记录见 `packaged-sites-sites-verified.json`、`dynamic-spa-verified.json`。

实际论文来自本机。译文与错误来自历史记录或离线模拟。未请求真实模型、下载语言包或访问线上论文站点。本轮不判断新模型的语义质量、真实语言包覆盖率或网站实时适配情况。

## 固定开发目录

- 用仓库的 `tools/sync-dev-extension.ps1` 同步到 `output/reference-ui-2026-11-10/candidate/.output/edge-mv3`。旧构建 `4b8094a1586e` 的 50 个文件已备份至 `output/dev-extension-backups/20261214-182948-256-040ea03c`。新版本的 50 个文件与 ZIP 一致，另保留 24 个旧资源供已打开的页面使用。固定目录含历史文件，分发时应使用从源码生成的纯净 ZIP。
- 同步前用临时副本演练，接着从打开的旧页面读取旧英文资源，输入中的接口、模型和未填完的 PDF 页码仍在。同步后从固定目录加载临时 Edge 档案，复查 49 项和两篇本机论文的预览、跳转与返回。记录见 `rehearsal-2-summary.json`、`synchronized.json`、`fixed-reading.log`、`post-sync.json`。
- 本机截图对照页保存在 `output/pdf/0221-reading-20261214/引用预览对照.html`。在工作区运行 `node output/0221-reading-20261214/verify-offline.cjs` 可复核本次构建、原始备份、日志和截图的哈希及清单。检查依赖当前源码和本地验收文件。
- 日常安装保持原样。未主动重载扩展，未提交、推送或发布。未保存的内容仍留在打开的页面。需要切换到新构建时，先保存草稿，再到 `edge://extensions` 点一次重新加载，刷新需要使用新版脚本的旧网页。
