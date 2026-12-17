> 2026-10-21 补充：已固定复现并修复搜索/框选抢先消费 Esc、菜单未关闭的问题，见[Pi PDF 菜单验收](pdf-menu-focus-2026-10-21.md)。下述历史“关闭后自行展开”原因仍开放，本次未将其消项。

# 全文翻译菜单偶发复开诊断

## 2026-10-18：全文翻译菜单复开专项诊断（仍开放，未改生产逻辑）

- 还原上一轮唯一失败的原始trace，以Playwright本机SnapshotRenderer解析跨快照节点引用。137716.489ms的after@call@3555（浅色截图后）无open；137724.157ms的before@call@3557已有open，间隔7.668ms；随后点击更多确实将其关闭。确认是真实状态变化，不能以CSS显隐修复替代原因调查。before快照先于emulateMedia实现执行，因此不能把深色主题本身认定为触发原因；此前“主题切换期间”仅是观察阶段。
- 补充open setter调用栈、open属性旧值、原生toggle/beforetoggle、click/keydown/keyup、focusin/out、窗口焦点和主题变化记录。没有往生产代码加入日志或上传资料。旧记录缺少这些事件，无法追溯到底是脚本赋值、原生展开还是外部激活；本轮没有证据支持认定其中一种。
- 固定小型Edge对照每项一次：主题、截图后主题、窗口切换、关闭后尝试聚焦子按钮、按住空格后Escape释放均未复现；额外Enter激活正对照会按预期打开，不能算异常或根因。三种跨标签/窗口/独立进程输入隔离对照未串入事件，不把多worker输入串入当作已查明原因。
- 使用原候选792ebd5f、临时独立Edge档案：原真实PDF工作流双宽度2通过；五项不同假设（鼠标/主题、Space/Escape、同任务待派发toggle、关闭后任务完成、窗口焦点恢复）5通过；根据原失败的时间重叠另固定1300工作流与阅读位置恢复并行对照，2worker下2通过。每个已声明场景单次、重试0，保留全部日志；并行对照保留相同用例，不声称复刻了原毫秒级交错。合计9测试通过，不作为故障已修复/关闭证据。固定合成PDF与模拟译文只用于菜单状态，真实模型/OCR调用0，不是翻译质量验收。
- 隔离workspace TypeScript通过，源码构建指纹仍792ebd5fe2b4f9c66abca883cd2008ecd497b76d0d0a85077cc223b17208eddb，版本0.17.0不变。未改ui/anchored-menu.ts、PDF界面/数据路径、默认模型或构建包。新增独立诊断spec按下述命令手动运行，暂不改变默认完整回归列表；旧单元/全量结果仅沿用历史证据，不伪称本轮重跑。
- 处理决定：仍未固定复现，不猜测性增加“强制闭合”或延时，不放宽闭合/焦点/可见性校验，暂不修改生产菜单逻辑。保留开放问题，下一步有价值的证据是首次再次异常时完整事件链，用setter栈与原生属性变化区分触发来源；不继续盲目重复整套测试挑通过结果。
- 旧交接/台账正文逐字节保留，92广告、根旧构建、已封存0.17.0 ZIP、旧译文/公式/人工修正和旧失败trace保留。无提交、推送、发布或商店操作，未访问日常Edge资料。证据：docs/pdf-menu-reopen-diagnosis-2026-10-18.md；output/menu-reopen-2026-10-18/全文翻译菜单复开诊断.html、original-dom.json、event-summary.json、各次menu-events.json、三个浏览器日志及preservation.json。此问题仍阻止宣称菜单故障已解决。


单独运行固定诊断：

```powershell
$env:PI_E2E_EXTENSION_PATH=(Resolve-Path output/pdf-navigation-2026-10-18/workspace/.output/edge-mv3).Path
npx playwright test tests/e2e/pdf-menu-lifecycle.spec.ts --retries=0 --workers=1 --output=output/<新的诊断目录>
```

应使用Node24，并给每次诊断独立输出目录。已有日志与截图不覆盖。原失败trace位于 `output/pdf-navigation-2026-10-18/browser-full/pdf-product-workflow-tries-64a51--when-continuing-width-1300/trace.zip`。
本轮不是新修复候选，也未打包；界面保持原样，9个测试均为既有扩展运行代码的本地浏览器诊断。
