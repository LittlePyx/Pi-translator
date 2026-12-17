# 2026-10-17 网页划词扩展验收（本地未发布）

用户授权扩大真实网页验收、记录速度与质量、修复实际问题；保留旧译文、公式、人工修正、素材和既有工作区修改，不提交、推送或发布。上一轮 API / 首次翻译工作继续保留，未调整版本或送审 ZIP。

## 样本与真实请求

- 固定 24 个样本：React、NASA 新闻、arXiv 论文 HTML、MDN、Python 官方教程、Wikipedia，各 4 项；Qwen 18 项、阿里云托管 DeepSeek 6 项。覆盖行内链接 / code / 数学、否定、条件、数值、单位与语境词义。来源 URL、原选区、原段哈希、模型与人工核对重点见 `tests/fixtures/web-selection-corpus.json`。
- 24 项均完成请求与界面流程，不等于译文全部通过。质量问题原样保存在 `output/web-expanded-2026-10-17/live-web-results-before-fix.json` 和 `semantic-review.json`。后续固定侧栏、SPA 路由、修复前后复验单独统计，不把重复样本凑成新的质量样本数。
- 使用隔离临时 Edge 档案、公开真实页面与真实模型响应；无 HAR / trace。模型 Key 仅在内存 / 隔离浏览器会话，不写文件或命令参数，结束后关闭并删除临时档案。测试副本只预授权指定站点和 API，显式注入随包脚本；不代表已实际验收首次网站授权弹窗。自动化门禁使用模拟接口，与真实模型分开。
- 本轮最终共 45 次请求尝试：1 模型列表、44 推理，含被取消的旧选区、旧候选失败和最终复验。并非 45 次完成的译文。完整 HTTP / 取消 / usage 计数以 `result.json` 为准，未报告 usage 的请求不编造 token 数或账单。没有视觉 / OCR / 全文 PDF 的新模型请求。
- 固定样本的初始选区以真实页面 DOM Range 设置，再点击实际扩展入口；额外在真实 MDN 用原生鼠标拖选，1280 / 360px 跨 code、strong、链接都出现入口，额外模型请求为 0。敏感字段检查在真实页面插入明确标记的模拟 OTP 输入：显示跳过提示，零请求；不把注入字段写成网站原生登录流程。

## 速度观测与边界

固定 24 项首段可见内容中位数约 1644ms，完成中位数约 3619ms，完成范围 2490–5282ms。起点为点击前观测点，包含入口等待 / 消息 / 提供方 / 解析渲染，不是纯模型测速。记录提供方响应头、首个 SSE 内容、响应读取完成和界面首次可见内容；首个 SSE 内容可能只是 JSON 开头，不等于首个有效译文。词典主释义回显时，首个可见中文也可能来自次要释义。

`result.json` 的本地前置 / 接收后显示间隔由绝对时间对齐估算，包含调度与解析，不等同于精确 CPU 时间。不能据这组短样本宣称所有网站 / 模型速度或已获得百分比提速；本轮没有为优化速度修改超时、重试、数学和回退校验。

## 实际缺陷：同 URL 历史更新误取消翻译

真实 React 连续划词中，第二个选区也被取消。内容无关的事件证据 `race-audit.json` 表明同 URL 的 `loading` 事件触发后台取消。单独调用 `history.replaceState(history.state, '', location.href)` 可在 Edge 观察到同样的 loading / complete；不能笼统把这些事件全归因于 iframe。

原后台把所有“loading 且没有 URL 变化”当作整页重载，立即失效当前生命周期并中止请求。新的顶层普通网页连接存活期间，同 URL loading 不再被当作重载；真正文档卸载使连接断开，仍失效旧任务和清理当前 head / checkpoint，不删除历史译文。不同 URL 导航、PDF、Overleaf 原路径保留，没有新增权限。

接口依据：[Chromium 消息通道生命周期](https://developer.chrome.com/docs/extensions/develop/concepts/messaging#port-lifetime)列明页面 / 发起连接的 frame 卸载会断开通道；只接收本扩展普通网页顶层 frame。没有心跳或轮询保活；[Service Worker 生命周期](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle#chrome-114)说明打开 port 本身不再重置空闲计时，失联后在下一次选区刷新重连。实际 Edge 重载与同文档事件仍由上述回归验证。

- `before-history-replace.log`：旧包负例明确显示 `.error`，重载对照通过。
- `focused-corrected.log`：历史更新 / 内嵌框架、真实同 URL 整页重载和词典原文核对提示 3/3。重载断言严格比较旧历史整份不变，不要求清空历史。
- 实际最终候选在显式扩展 Reload 后，旧选区取消、新选区完整显示；同 URL replaceState 不再误中止。证据为 `live-web-results.json` 中 `final-fast-selection-with-history-replace` 和 `final-rapid-selection.png`。真实 React 客户端路由到下一篇后也可划词翻译，未额外注入页面。

## 质量问题与处理

1. NASA 的 Category 5 被 Qwen 原译文写成“一级”。强化通用提示中否定、不确定性、比较方向、类别等级与单位保留，不植入样本答案。最终单次复验保留“五级”，但额外加入来源没有的“海洋”，因此语义准确性仍列为未完全解决，不靠反复请求筛选最佳译文。旧错误不覆盖。
2. jet stream / transduction 主释义原样英文，次要释义为中文。提示明确主 translation 必须是目标语言语境义，适当专名 / 标识符仍可保留。最终各单次复验为“急流” / “转换”。界面在主释义确实保留原文时只显示一句核对提示，原响应和释义仍完整保留，不自动拿其他词义替换、不新增重试。
3. 次要词典释义仍可能错误。一次旧后台复验将生物学 transduction 描述为 DNA 到 RNA 转录，属于需核对的模型内容；最终候选没有同一错误，也不能据此声称词典释义经过权威核实。用户确认的术语、旧译文和人工修正不会因此被自动改写。
4. arXiv 行内数学的 innerText 逐行显示 h / t 不等于公式丢失。截图中 h_t、h_{t-1} 和 t 正确渲染，本轮不改公式提取、恢复或保存逻辑，不提升为任意论文 / 全文 PDF 数学质量结论。

## 验收脚本和失败记录

- `before-lifecycle.log` 首次失败是预期中文断言填错；`before-lifecycle-corrected.log` 的重载等待另因上一例缓存命中而没有进入持有请求。修正为唯一来源后才形成 `before-history-replace.log` 的有效产品负例。
- `focused-v1.log` 中旧历史非空 / 查看译文按钮匹配两项均属测试错误：现改为比较已有历史、精确匹配目标按钮，没有放松任何保护断言。最终定向 3/3。
- 同安装路径复制后退出 / 重启浏览器曾继续执行旧缓存后台，`after-*` 不作为新提示 / 生命周期修复的证据。强制扩展 Reload 后再注入 Key；此前同 URL 多标签让注入命中旧页的问题也已排除。最终只认 `final-*` 与相应新 token / 请求记录。旧失败与缓存结果保留。
- 首次原生鼠标拖选没有形成选区；使用可见首行的稳定坐标后桌面 / 窄窗通过。早期 CodeMirror SSR 隐藏 pre 被水合替换，不能作为代码区零请求证据。实际可见代码在固定侧栏中会翻译，这是已有连续翻译设计，原回归明确要求，不擅自改变。
- 所有新的真实模型请求已结束；最终门禁、精确源码 / 构建指纹、文件保护与密钥扫描结果见 `result.json`、`preservation.json`、`source-build-match.json` 和 HTML 报告。根旧构建、送审包与素材原样保留。

- 首轮完整门禁为 200 通过 / 8 可选跳过 / 1 失败：新增生命周期用例把同一演示文章的译句存入记忆，使旧正文流程的 referenceContext 包含自己。现将新用例放到独立 `web-selection-lifecycle.spec.ts`，每个文件由既有夹具创建独立档案；不改产品上下文规则，不清除旧用户记忆。原日志 / trace 保留，最终以 functional-final-v2.log 为准。
- 隔离用例加入 package.json 的门禁列表后，重新构建的指纹会变化。实际模型测试使用的 03f8af583229c0f8f2bce92ac66345e6299401b4b9fd421371c73390ef570157 与最终构建之间仅有测试入口 / 构建信息变化，生产脚本逐字节另核对，不把旧指纹冒称最终构建。

## 最终收尾

- 最终不可变候选 5d706541f68b858de4bfbdf90f9a6403b7bb5265a314c14e43ff39560e2275db：完整功能 201 通过 / 8 可选跳过（209 项），布局 11/11；1090 单元通过 / 6 可选跳过，最终 TypeScript 通过。初轮 200 / 8 / 1 与测试原因保留，不以新日志覆盖。
- 39 份最终运行文件（除 Manifest 测试预授权与 build-info）与已 Reload 的真实模型测试副本逐字节相同；测试副本另有未引用的旧 PDF chunk，不放入交付候选。生产权限 / 版本不变。
- 2253 原文件 / 92 广告保护最终零缺失、零意外变化；根旧构建、原送审 ZIP、旧译文 / 公式 / 人工修正不变。源码 / 最终构建一致，密钥扫描通过。未提交、推送、发布或改变商店提交。
- live-web-results 中旧 react-spa-route 的 interaction-failed 是侧栏收起状态下脚本仍等待浮动入口；最终用关闭侧栏后的真实点击路由复验 final-react-spa-route 通过。该早期脚本记录不算固定 24 项质量样本的产品失败，也未删去。
