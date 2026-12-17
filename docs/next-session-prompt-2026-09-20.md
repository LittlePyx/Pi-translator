# 新会话启动 Prompt（2026-09-20）

复制以下内容到新会话；无需复制全部旧聊天。

```text
继续维护 Pi Translator，项目 F:\research-papers\2026\July\Pi_translate。

先完整阅读 AGENTS.md、docs/session-handoff-2026-09-20.md、docs/pdf-translation-issues.md，再核对 git status、最近提交、package 版本及现有 ZIP。不要立即新增功能、重新打包、重置工作区或发布。

2026-09-20 实查：main，HEAD 023364575fd6bd251680a5d67cf2024ff2b13656，package 0.15.0。大量修复仍未提交，包含 untracked 实现/测试/文档。当前修复候选 .output/tex-selection-translator-0.15.0-edge.zip 为 1,201,346 bytes，SHA-256 7CB4FC67C7BEB94C10188ED53E8EB3F2EB8B5967684DCDDAFBD18134F238D7B0，38 项。当天包与构建目录逐文件一致性检查通过，不代表完整测试当天重跑。

旧 v0.15.0 交接记录描述的是更早 GitHub 正式版（1,150,261 bytes，哈希 2BF94E9E787B462772284B37180142BAC3D8442F115348B8983C73965A3BD372），不是当前修复候选。不得覆盖旧 tag/Release。提交商店前核对线上/草稿/待审版本；若需要改版本号先说明并确认。

当前任务是 Edge 扩展商店发布，不是本机安装。此前我已要求协助 publish，但助手多次因 Computer Use 无法验证 Edge 当前网址而停止，从未代为上传或提交。之后我可能手动操作过，请先向我确认或检查商店当前状态，避免重复提交。不要顺带 Git commit/push 或创建 GitHub Release。最终提交前遵守工具的确认规则。

审核接口全部使用阿里云百炼：文字 deepseek-v4.1-flash，多模态 qwen3.7-plus；北京通用 Base URL 为 https://dashscope.aliyuncs.com/compatible-mode/v1，需按实际地域/业务空间/权限核验。尚无真实 Key 连接测试证据；我自行在 Partner Center 填临时低额度可撤销 Key 和有效期，不将密钥写入代码或文档。完整英文审核模板在新交接文档；旧 edge-certification-notes-v0.15.0.txt 尚未同步这套配置。

最近已处理 (15) 双行共号冲突、第 7 页跨栏串段、(3)/(4) 合组丢号及截图预准备。最终编号修复曾通过 79 单测、2 Edge、TypeScript，并目视检查导出；属于真实本地 PDF + 模拟模型返回，不是模型质量完全正确。行内 N/pN/β 表示差异仍未解决。遇到原文回退/局部待核对，必须查原因、记录证据和剩余问题，不靠清警告或重复重试蒙混通过。

保留原文与所有失败内容；截图/OCR/视觉请求须用户授权，预览/范围调整/取消/显示切换零请求。普通划词走文字，主动网页框选走多模态，不引入 Pi 账号或自有后端。完整产品约束见交接文档。

保护全部既有修改，尤其 store-assets/ads/ 下用户未跟踪素材，不删除、移动、修改或加入提交。工作区或包与记录不符先查原因。优先告诉我已核实的状态和下一步，不为继续开发添加低价值功能。
```
