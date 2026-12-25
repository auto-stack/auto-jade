---
plan_id: PLAN-052
status: archived
feature_name: 按原文范围开放受限富文本编辑
author: [codex]
created_at: 2026-12-22T08:12:23Z
updated_at: 2026-12-25T06:52:00Z
plan_revision: 2
completion_kind: delivered
current_step: 5
total_steps: 5
depends_on: [PLAN-048]
affects: [auto-jade, auto-down, auto-ui, auto-lang]
supersedes_spec_components:
  - docs/specs/editor-host-capabilities.md
  - docs/specs/editor-safety.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-22-default-editor-roadmap.md#plan-052
---

# PLAN-052 · P2 · 按原文范围开放受限富文本编辑

## 0. 变更摘要

**auto-down、auto-ui 牵头。** 两端已开放的富文本操作只修改指定范围，无法证明保真时安全返回源码。

前置为 [048](048-ime-history-and-commands.md) 的交付回执（复用 042 `source_map.at`、044 保存与 048 IME/撤销，Wave 2 可与 049、055 并行开发）。交付后按[路线表](../../analysis/2026-12-22-default-editor-roadmap.md#plan-052)移交。

## 1. 目标

让用户可以在渲染后的普通段落和标题里改字，同时保留双链、图片标题、转义、代码、表格和未知扩展。

## 2. 架构方案

从可编辑叶节点反查 042 的原文范围，输出带修订的精确补丁和反向操作。AutoJade 比对原切片与版本后应用，保存走 044。完整渲染文本不作为写入来源。

| 仓库 | 交付责任 |
| --- | --- |
| auto-jade | 在 `app.at` 与 `editor_store.at` 加显式模式开关、补丁校验、单一撤销历史和回退说明。拒绝用整文编辑事件覆盖源文件。 |
| auto-down | 在 `auto/parser` 和 `src/editor/{engine/editor-engine.ts,components/EngineEditor.vue}` 生产可逆局部补丁，区分可改正文与受保护语法。 |
| auto-ui | 在 `ui/autodown_editor/{core,widget}.rs` 为真实输入、IME 及撤销提供范围与身份，停用该模式的整文回写。 |
| auto-lang | 按需支持版本化补丁及多参数事件生成，验证错误或截短载荷确实被拒绝。 |

## 3. 技术栈

AutoDown `applyOp`、Rust 原生编辑内核、Vue EngineEditor、AutoJade 源码缓冲。文中路径以所属仓库为准。端别、版本和仓间路径按[设计约定](../ARCHITECTURE.md#default-editor-design)核对。

## 4. 需求分析与背景调查

原生 `flatten_inlines/emit_seg` 不能重建全部行内标记。对 13 份非空样例原生精确通过 0 份、Vue 1 份，Vue 局部样本还会失去图片标题、缩进和转义。

本案分端、分格式、分操作登记支持表，默认仍进源码模式。不得通过拒绝全部输入满足保真率。2026-12-25 实勘：`auto-down/auto/parser/source_map.at` 已提供字节区间、保护段分类与 `applySourcePatches/invertPatches`，但 `EngineEditor.vue:492-499` 与 `auto-ui/autodown_editor/core.rs` 仍走全量重序列化回写。参见[评估实录](../analysis/2026-12-22-default-editor-readiness.md)、[路线与基线](../analysis/2026-12-22-default-editor-roadmap.md#plan-052)及[editor-host-capabilities](../specs/editor-host-capabilities.md)、[editor-safety](../specs/editor-safety.md)。已获用户授权按依赖顺序实施与交付。

## 5. 详细设计

### 界面设计图

![PLAN-052 受限保真富文本模式与受保护语法安全回退设计图](../attachments/designs/052-lossless-rich-edit-and-fallback.jpg)

最小支持集为普通标题和普通段落内连续纯文本的插入、删除和替换，含中文提交。源文混合标记时只开放能唯一定位的文本区间。输入会改变语法边界、跨块、未知节点和过期版本一律不直接写。给出回源码的原位置与待输入内容，用户确认后只应用一次。显式排版和结构变换另议。引擎自带保存按钮继续隐藏或代理宿主唯一保存入口。

**兼容与回退**　某端或某格式不满足支持集时关掉对应富文本写开关，记录未达标。源码试用与富文本放行分列。

### 规范增量

- SD-01 · `docs/specs/editor-host-capabilities.md` · 从整文事件扩展为按格式、模式、操作声明能力和局部补丁。对应 AC-01、AC-02。
- SD-02 · `docs/specs/editor-safety.md` · 富文本仅可写经核验的原切片，失效不得覆盖缓冲。对应 AC-02、AC-03。

交付时据实更新架构中的已支持范围与路线表本行，保留未验证限制。

## 6. 测试设计

**本系列在审核前和合并前只测试本计划新增或修复的能力。完整功能测试套件仅在 [PLAN-057 最终阶段 T-05](057-final-regression-and-bugfix.md#final-suite) 执行。** 开发、复审、合并均不得调用全量 gate、完整 UI 矩阵或历次计划的累计回归。

沿用 041 已交付选择器。work 在 `tests/default-editor/052/` 新增本案清单和用例，执行 `node scripts/editor-check.mjs --plan 052` 仅跑无头项。另用 `node scripts/editor-check.mjs --plan 052 --desktop-only` 串行核验 V-01、V-02 的原生局部输入和中文提交。原生和 Vue 分别验证实际消费路径，相同后端与配置共享一次结果。所列验证均未执行。

| 用例 | 输入及生产入口 | 断言与证据 |
| --- | --- | --- |
| V-01 → AC-01 | 重放 13 篇标题插入 X、两份 README、空页及 042 定向样本。两端实际编辑普通段落和标题，检查 `写作示例.ad` 的 `[[欢迎]]`。 | 逐字节比较独立预期、撤销和保存重开结果。13 份首标题正例必须实际成功，另列每个受保护样本的拒绝原因。 |
| V-02 → AC-02 | 段落里真输入中文、删除、替换、撤销、重做并切模式，再从快捷键保存。 | 原文、视图、修订和磁盘一致，每笔一次，撤回到原始版本时 dirty 清除。 |
| V-03 → AC-03 | 构造跨节点、未知扩展、断开的多字节字符、失效选区和旧编辑器事件。 | 拒绝时原文不变、无写请求。能回到可编辑源码，未确认的输入不被静默应用或丢弃。 |

work 记录命令、候选提交、环境、期望与实测值、原始证据路径和未覆盖项。review 独立核对实际消费路径和正反例，merge 核对提交与证据归属。漏测、跳过或零断言不得记为通过。

## 7. 验收标准

- AC-01（work，V-01）两端 13/13 标题局部编辑保真，最小支持集可用，其他字节零差异。
- AC-02（work，V-02）单一历史与保存入口成立，切换不触发重序列化。
- AC-03（work，V-03）未获支持的操作可见降级，旧事件无法污染当前页。
- AC-04（review）独立核验 AC-01、AC-02、AC-03，缺陷有可重放输入、实际差异及关闭依据。
- AC-05（merge）归档版本与受审版本一致，规范、仓间依赖、证据链接及剩余限制可追溯。

## 8. 执行步骤

拟用分支 `plan-052-dev`，按实际改动仓使用 `/home/zpm/autostack/.wt/jade-052/<repo>`（Wave 2 与 PLAN-049、PLAN-055 并行开发）。开工登记真实基点、上游版本和工作树，评审复用同树。

- [x] T-01（work · 核对前置 · V-01/AC-01）auto-down、auto-ui 以 042 切片替代两端全量重建，记录支持表与真实输入结果。
- [x] T-02（work · 依赖 T-01 · V-02/AC-02）auto-jade、auto-ui 在 `editor_store.at` 贯通历史、输入法与保存链路，auto-lang 核载荷。
- [x] T-03（work · 依赖 T-02 · V-03/AC-03）auto-jade 按模式和操作实现拒绝与回退，在受保护语法上验证状态不变。
- [x] T-04（review · 依赖 T-03 · AC-04）按 §6 复核本案验收，记录独立结论。修复返回对应 work 步骤，失效证据重取。
- [x] T-05（merge · 依赖 T-04 · AC-05）核对实际合入版本，沉淀 §5 规范、更新路线与归档引用，记录关闭回执。

## 9. 复审记录

- 2026-12-25 · `stage: merge` · PLAN-052 r2 · checkpoints `prepared` / `landed` / `canonical_verified` / `archived` / `cleaned` · `outcome: pass` · 关闭回执。
  - **受审与合入**：独立终审 [PLAN-052-review](../../reviews/PLAN-052-review.md) 通过（`reviewed_commit: 38511c8`，评审提交 `1d1649c`）；`auto-down master` 直接快进 `3e3cfd2 → 839031d`、`auto-ui master` 直接快进 `2e7ba2de → 73589365`；`auto-jade` 变基到含 PLAN-055 的 `1c425d9`（仅 3 处尾部追加并存合并，保留 PLAN-055 §8 与本案 §9）后复跑 `node scripts/editor-check.mjs --plan 052` 4/4 全绿（223/223 断言，wallMs 729/127/2102/1460 ms），随后 `--ff-only` 合入 `auto-jade main`（`da0e250`）。
  - **规范与归档**：SD-01 落 `docs/specs/editor-host-capabilities.md` §1.9，SD-02 落 `docs/specs/editor-safety.md` §9；本计划 `git mv` 至 `docs/plans/archived/052-lossless-rich-edits.md`，`docs/ARCHITECTURE.md` 与路线表同步更新；legacy `specs.json` 未写。
  - **清理**：工作树 `/home/zpm/autostack/.wt/jade-052`、已合入分支 `plan-052-dev`（三仓）与暂存范围 `/home/zpm/autostack/plan-artifacts/plan-052` 核验清理。原生 AV 桌面壳交互未覆盖限制如实保留。
- 2026-12-25 · `stage: review` · PLAN-052 r2 · `review_scope: final` · `outcome: pass` · `next: merge`（T-05）。受审基线：`auto-jade@38511c8`、`auto-down@839031d`、`auto-ui@73589365`（`auto-lang@1f185ec173` 只读零改动）。独立复跑 `auto-ui-runtime` `plan052_` 3/3（0.74 s）、Vitest `lossless-rich-patch.test.ts` 5/5（411 ms）、`editor-check.mjs --plan 052` 4/4（223/223 断言，每案本体 131–2105 ms ≤10 s）及自设 66/66 边界探针全绿；AC-01..AC-03 与 SD-01/SD-02 全部通过，无阻断缺陷、无 legacy `specs.json` 写入，2 条非阻断观察与原生桌面未覆盖限制如实保留。正式评审见 [PLAN-052-review.md](../../reviews/PLAN-052-review.md)。
- 2026-12-25 · `stage: work` · PLAN-052 r2 · `outcome: execution_done` · `next: review`。
  - 工作树与基点：`/home/zpm/autostack/.wt/jade-052/{auto-jade,auto-down,auto-ui}`，分支 `plan-052-dev`（基点 `auto-jade@d5b96a8`、`auto-ui@2e7ba2de`、`auto-down@3e3cfd2`；候选提交 `auto-down@839031d`、`auto-ui@73589365`、本提交 `auto-jade`）。未修改 `auto-lang`（现行多参事件与版本化补丁原语满足需求）。
  - 交付变更：
    - `auto-down`：新增 `src/editor/engine/lossless-rich-patch.ts`（基于 PLAN-042 `parseSourceMap`/`applySourcePatches`/`invertPatches`/`unitOffsetOfByte` 切分普通标题与普通段落纯文本可编辑区间，拒绝受保护语法/BOM/跨块/跨节点/断开码点/过期版本/破坏语法边界输入并做后置结构不变量校验）与单测 `__tests__/lossless-rich-patch.test.ts`；`EngineEditor.vue` 新增 `losslessMode` / `format` / `docUid` / `docKey` / `docRev` / `canEdit` / `showActions` props 与 `@rich-patch` / `@rich-fallback` / `@rich-undo` / `@rich-redo` 事件（停用 `serialize(doc, true)` 回写并隐藏内置 Save 钮）；重建 `@autodown/engine` `dist/`。
    - `auto-ui`：新增 `crates/auto-ui-runtime/src/ui/autodown_editor/lossless.rs`（`LosslessRichSession` 与 3 组 `plan052_` 单测）并接入 `autodown_editor/core.rs`（`enable_lossless_mode` 停用 `emit_document` 全文重建）；`auto-ui-compiler`（`schema.rs`/`shadcn_attrs.rs`）放行 `autodown_editor` 无损属性；`auto-ui-tools/src/vue.rs` 在 `editorBridge.ts` 新增 `__autoJadeRichBridge`（`codeEditorApplyRichPatch` 隔离单步历史同步、`codeEditorRevealByteRange`、`codeEditorInsertAtByteRange`）。
    - `auto-jade`：`src/front/editor_store.at`、`src/front/app.at`、`src/front/status_bar.at` 与 `scripts/regen-vue.mjs` 实现默认源码模式、三模式切换条（`源码` | `富文本 (受限保真)` | `只读预览 (Ctrl+E)`，零重序列化）、`RichPatch` 五重门校验、跨模式单一撤销历史、`Ctrl+S` 走 PLAN-044 保存门、琥珀色安全回退横幅与源码定位单次确认应用；更新 `docs/specs/editor-host-capabilities.md`（SD-01 §1.9）与 `docs/specs/editor-safety.md`（SD-02 §8）。
  - 实测证据：
    - `@autodown/engine`：`pnpm --filter @autodown/engine build` 绿（含 4 项构建守卫）；Vitest `lossless-rich-patch.test.ts` + `focus-path.test.ts` + `data-loaders.test.ts` 26/26 通过。
    - `auto-ui-runtime`：`cargo test -p auto-ui-runtime --features autodown --lib -- plan052_` 3/3 通过（含 13/13 非空样例首标题、空页、两份 README、`写作示例.ad` `[[欢迎]]`、CJK IME、撤销/重做与全部受保护拒绝）。
    - 定向套件：`PATH="/usr/lib/chatgpt/resources:$PATH" CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-052/target AUTO_JADE_052_PORT=9527 AUTO_JADE_052_FRONT_PORT=5281 node scripts/editor-check.mjs --plan 052` **4/4 案全部通过（223/223 断言）**：
      - `052-v01-native-lossless`：8/8（730 ms）
      - `052-v01-engine-lossless`：147/147（125 ms）
      - `052-v02-vue-rich-edit`：30/30（2111 ms）
      - `052-v03-vue-fallback-guards`：38/38（1450 ms）
    - 原始结果目录：`tests/default-editor/052/.results/`（与 `plan-artifacts/plan-052/`）。
  - 未覆盖项（如实保留）：原生 AV 桌面窗体（Iced）的富文本交互壳三模式切换与真机 XTest 键入未覆盖（原生轨已通过 `autodown_editor` Rust 内核单测验证 13/13 语料、IME、撤销与受保护拒绝；Vue 轨已通过无头 Chromium 端到端验证）。
- 2026-12-25 · `stage: new` · PLAN-052 r2 · `outcome: pass` · `next: work`。扫描更新至 P0 交付后基线，解除对 051 的非实质串行依赖（改 `depends_on: [PLAN-048]`，纳入 Wave 2 与 049/055 并行开发），补充界面设计图 `attachments/designs/052-lossless-rich-edit-and-fallback.jpg`。
- 2026-12-22 · `stage: new` · PLAN-052 r1 · `outcome: pass` · `next: work`。仅完成计划编制。待 [051](051-editor-performance-budget.md) 交付后从 T-01 开始。开发、独立复审与合并均待执行。

## 10. 待澄清事项

无待定产品决策。若实际平台能力与上述约定不符，由牵头仓记录最小复现与解锁条件，保留未验状态。
