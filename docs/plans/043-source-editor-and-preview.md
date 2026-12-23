---
plan_id: PLAN-043
status: drafting
feature_name: 交付源码编辑和只读预览
author: [codex]
created_at: 2026-12-22T08:08:22Z
updated_at: 2026-12-22T08:17:46Z
plan_revision: 1
current_step: 0
total_steps: 5
depends_on: [PLAN-042]
affects: [auto-jade, auto-down, auto-ui, auto-lang]
supersedes_spec_components:
  - docs/specs/editor-safety.md
  - docs/specs/editor-host-capabilities.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-22-default-editor-roadmap.md#plan-043
---

# PLAN-043 · P0 · 交付源码编辑和只读预览

## 0. 变更摘要

**auto-jade 牵头。** 输入、撤销和预览切换仅影响用户指定的原文。

前置为 [042](archived/042-source-ranges-and-fixtures.md) 的交付回执。交付后按[路线表](../analysis/2026-12-22-default-editor-roadmap.md#plan-043)移交。

## 1. 目标

让用户先用源码模式写空文和既有文档。预览可以失败，用户仍能拿到完整原文。

## 2. 架构方案

`read_wiki` 当前返回正文，新增带格式、编码与完整原文的读取路径。EditorStore 持有原文和修订，控件提交带来源的区间替换，预览仅消费快照。保存接口在 044 接通。

| 仓库 | 交付责任 |
| --- | --- |
| auto-jade | 改 `src/back/{api,wsys}.at` 和 `src/front/{editor_store,app}.at`，保留完整文件，按已保存原文判脏，声明只读原因和切换入口。 |
| auto-down | 提供按格式读取原文的预览和错误位置，空文、未知扩展保留原文，禁止预览回调重置编辑缓冲。 |
| auto-ui | 接通 `ui/code_editor/{core/mod,iced/widget}.rs` 与 `ace_node_desktop/package_view.rs` 的可编辑控件、输入、撤销和只读属性。 |
| auto-lang | 核验声明到生成器、事件载荷和 Vue 绑定是否保留文档身份、修订、范围及文本。只有绑定缺口才扩展。 |

## 3. 技术栈

Auto Store、AutoUI CodeEditor、Vue、AutoDown 解析与渲染。文中路径以所属仓库为准。端别、版本和仓间路径按[设计约定](../ARCHITECTURE.md#default-editor-design)核对。

## 4. 需求分析与背景调查

`src/back/wsys.at::read_body` 与 `src/front/editor_store.at` 的 `Edit(str)` 使用正文。原生 `emit_seg` 会丢行内语法，Vue 编辑会改写首尾空白。`ace_node_desktop/widgets/resources.rs` 有 `on_change: None` 路径。

只交付源码编辑、撤销和预览，富文本回写等 052。044 前用隔离副本，禁止将新缓冲交给旧写接口。参见[评估实录](../analysis/2026-12-22-default-editor-readiness.md)、[路线与基线](../analysis/2026-12-22-default-editor-roadmap.md#plan-043)及[editor-safety](../specs/editor-safety.md)、[editor-host-capabilities](../specs/editor-host-capabilities.md)。本轮授权为制定计划，未变更实现、关联或发行状态。

## 5. 详细设计

`.md` 与 `.ad` 缺省进入源码。保留 BOM、YAML、换行与末尾空行，输入新增行继承相邻行风格，无样本用 LF。非 UTF-8 或无法解码的文件显式只读。单次编辑可逆，撤销后按字节重新判脏。切换预览不写磁盘、不清历史、保留光标，迟到渲染按文档和修订丢弃。旧富文本写回、预览 Save 和未迁移的危险写入口均关闭。

**兼容与回退**　预览报错显示源码和可重试提示。新读取契约与旧工作区消费者隔离，无法证明读写保真的路径保持只读。

### 规范增量

- SD-01 · `docs/specs/editor-safety.md` · 从正文缓冲扩展为完整原文、无损撤销和编码保护。对应 AC-01、AC-02。
- SD-02 · `docs/specs/editor-host-capabilities.md` · 新增源码输入与只读预览的能力协商及禁写路径。对应 AC-03。

交付时据实更新架构中的已支持范围与路线表本行，保留未验证限制。

## 6. 测试设计

**本系列在审核前和合并前只测试本计划新增或修复的能力。完整功能测试套件仅在 [PLAN-057 最终阶段 T-05](057-final-regression-and-bugfix.md#final-suite) 执行。** 开发、复审、合并均不得调用全量 gate、完整 UI 矩阵或历次计划的累计回归。

沿用 041 拟建选择器。work 在 `tests/default-editor/043/` 新增本案清单和用例，执行 `node scripts/editor-check.mjs --plan 043` 仅跑无头项。另用 `node scripts/editor-check.mjs --plan 043 --desktop-only` 串行核验 V-01 的单次原生真键与 V-03 的模式切换。原生和 Vue 分别验证实际消费路径，相同后端与配置共享一次结果。所列验证均未执行。

| 用例 | 输入及生产入口 | 断言与证据 |
| --- | --- | --- |
| V-01 → AC-01 | 两端真实控件从 042 样本逐份打开，在首标题前部输入 X，空文直接输入。 | 将完整缓冲与原文拼接的预期字节比较，再撤销。记录差异位置和 dirty，禁止直接派发整文 Edit。 |
| V-02 → AC-02 | 对 CRLF 文件新增一行，对含无效 UTF-8 的文件尝试输入和保存。 | 新行保持 CRLF，既有行不变。异常文件显示原因，实际写请求为零。 |
| V-03 → AC-03 | 连续编辑 A、预览、切换 B，延迟 A 的渲染并注入失败。尝试从预览执行 Save。 | B 无 A 内容，A 源码、选区和历史可恢复。预览和旧富文本入口均无写请求。 |

work 记录命令、候选提交、环境、期望与实测值、原始证据路径和未覆盖项。review 独立核对实际消费路径和正反例，merge 核对提交与证据归属。漏测、跳过或零断言不得记为通过。

## 7. 验收标准

- AC-01（work，V-01）所有局部输入仅变指定片段，撤销后原样且干净。
- AC-02（work，V-02）行尾策略可观察，不发生替换字符回写。
- AC-03（work，V-03）预览只读且可失败，切换无数据串写。
- AC-04（review）独立核验 AC-01、AC-02、AC-03，缺陷有可重放输入、实际差异及关闭依据。
- AC-05（merge）归档版本与受审版本一致，规范、仓间依赖、证据链接及剩余限制可追溯。

## 8. 执行步骤

拟用分支 `codex/jade-043-source-editor-and-preview`，按实际改动仓使用 `/home/zpm/.codex/worktrees/jade-043/<repo>`。开工登记真实基点、上游版本和工作树，评审复用同树。

- [ ] T-01（work · 核对前置 · V-01/AC-01）auto-jade 在 `read_body` 旁新增原文读取与 Store 快照，用 042 样本确定输入和判脏边界。
- [ ] T-02（work · 依赖 T-01 · V-02/AC-02）auto-ui、auto-lang 接通 CodeEditor 和 Vue 源码事件，auto-jade 补空文、撤销、编码与行尾保护。
- [ ] T-03（work · 依赖 T-02 · V-03/AC-03）auto-down、auto-jade 在 `app.at` 连接只读渲染，加入旧结果淘汰和禁写断言。
- [ ] T-04（review · 依赖 T-03 · AC-04）按 §6 复核本案验收，记录独立结论。修复返回对应 work 步骤，失效证据重取。
- [ ] T-05（merge · 依赖 T-04 · AC-05）核对实际合入版本，沉淀 §5 规范、更新路线与归档引用，记录关闭回执。

## 9. 复审记录

- 2026-12-22 · `stage: new` · PLAN-043 r1 · `outcome: pass` · `next: work`。仅完成计划编制。待 [042](archived/042-source-ranges-and-fixtures.md) 交付后从 T-01 开始。开发、独立复审与合并均待执行。

## 10. 待澄清事项

无待定产品决策。若实际平台能力与上述约定不符，由牵头仓记录最小复现与解锁条件，保留未验状态。
