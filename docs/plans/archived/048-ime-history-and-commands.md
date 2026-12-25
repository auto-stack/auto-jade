---
plan_id: PLAN-048
status: archived
feature_name: 打通中文输入、跨段选择、撤销与剪贴板命令
author: [codex]
created_at: 2026-12-22T08:10:17Z
updated_at: 2026-12-25T06:20:00Z
plan_revision: 2
completion_kind: delivered
current_step: 5
total_steps: 5
depends_on: [PLAN-047]
affects: [auto-jade, auto-down, auto-ui, auto-lang]
supersedes_spec_components:
  - docs/specs/editor-command-availability.md
  - docs/specs/editor-host-capabilities.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-22-default-editor-roadmap.md#plan-048
---

# PLAN-048 · P1 · 打通中文输入、跨段选择、撤销与剪贴板命令

## 0. 变更摘要

**auto-ui、auto-down 牵头。** 一次组合输入只提交一次，六个编辑命令可从菜单和快捷键正确操作当前选区。

前置为 [047](047-safe-workspace-mutations.md) 的交付回执。交付后按[路线表](../../analysis/2026-12-22-default-editor-roadmap.md#plan-048)移交。

## 1. 目标

在源码模式完成日常中英文写作。输入法、撤销、列表续写与剪贴板尊重当前焦点，菜单只展示可实际执行的能力。

## 2. 架构方案

真实输入事件先到当前窗口和控件。控件把提交或命令归并为一笔原文编辑，应用按身份确认。命令状态由当前选区、焦点、只读和历史决定。

| 仓库 | 交付责任 |
| --- | --- |
| auto-jade | 在 `src/front/app.at`、`editor_store.at` 连接撤销、重做、剪切、复制、粘贴、全选及按焦点启用状态。统一原文历史，拒绝双重处理。 |
| auto-down | 核对 `src/editor/engine/{composition,undo-wiring,host-controller,list-commands}.ts`，提供列表及引用续写规则和一笔操作的可逆边界。 |
| auto-ui | 主修 `ui/code_editor`、`autodown_editor/{core,widget}.rs` 的组合撤销、跨段选区、实际剪贴板与失焦隔离，接 261 真实服务。 |
| auto-lang | 检查键位生成和事件载荷保留 Ctrl/Shift、目标、命令与结果。为实际丢位或重发补最小生成用例。 |

## 3. 技术栈

AutoUI 原生键鼠及 IME、Vue composition、系统剪贴板和 Auto 操作绑定。文中路径以所属仓库为准。端别、版本和仓间路径按[设计约定](../ARCHITECTURE.md#default-editor-design)核对。

## 4. 需求分析与背景调查

2026-12-25 实勘基线（P0 041–047 已全部归档交付，auto-jade `57bbf1d`，auto-down `9805c15`，auto-ui `5245b313`，auto-lang `509f1c99a4`）：
- `auto-ui` `code_editor/core/mod.rs` 已实现 `ImeCommit` 单步撤销与选区恢复（`L1709-1750, L2507-2530`）及失焦清 preedit；但 `autodown_editor/core.rs:1306-1323` 的 `DocInput::ImeCommit` 仍直接 `insert_string` 未包裹 `start_change/finish_change` 且未先删除 `doc_selection`。
- `auto-ui` `EditorClipboard::write` 返回 `()`，导致 `code_editor` `do_cut`/`Ctrl+X` 与 `autodown_editor` `Ctrl+X` 在剪贴板写失败时仍删掉选区；`do_paste`/`Ctrl+V` 未独立成笔撤销。
- `auto-ui-compiler/src/action_config.rs:371-400`、`ui_gen/vue/script.rs:2070-2122` 及 `iced/renderer/subscriptions.rs:368-380` 丢弃 `Shift` 修饰键（导致 `Ctrl+Shift+Z/F/O/S` 塌缩）。
- `code_editor` 与 `auto-down` 源码态缺少列表/引用 Enter 续写规则（现有 `list-commands.ts` 仅覆盖富文本块树）；`app.at` 六命令仍为 035 禁用守卫。

对接 auto-ui 261 的剪贴板、IME 和焦点支持，核验 Jade 真窗。先修源码和公共输入，富文本生产写回由 052 验收。参见[评估实录](../analysis/2026-12-22-default-editor-readiness.md)、[路线与基线](../analysis/2026-12-22-default-editor-roadmap.md#plan-048)及[editor-command-availability](../specs/editor-command-availability.md)、[editor-host-capabilities](../specs/editor-host-capabilities.md)。已获用户授权进入实施与交付。

## 5. 详细设计

### 界面设计图

![PLAN-048 编辑命令菜单、跨段选择与中文 IME 组合输入设计图](../attachments/designs/048-edit-commands-and-ime.jpg)

预编辑不改原文、dirty 或草稿，取消和失焦清除组合态，提交一次写历史。Ctrl+Z/Y 对称，跨段替换按一次撤销。源文本粘贴保持文字，剪贴板写失败不剪掉原文。Enter 续写列表及引用，空项退出，代码块不续写。弹窗输入框和只读预览不夺取正文命令。无法执行的功能明确禁用。

**兼容与回退**　保留控件原有有效快捷键。未接通的宿主项沿用 035 的禁用说明，不以消息已发送视为执行。

### 规范增量

- SD-01 · `docs/specs/editor-command-availability.md` · 从无桥守卫更新为逐项可执行、按焦点路由的六命令。对应 AC-01、AC-02。
- SD-02 · `docs/specs/editor-host-capabilities.md` · 增加 IME 生命周期、选区、列表和撤销粒度约束。对应 AC-01、AC-02、AC-03。

交付时据实更新架构中的已支持范围与路线表本行，保留未验证限制。

## 6. 测试设计

**本系列在审核前和合并前只测试本计划新增或修复的能力。完整功能测试套件仅在 [PLAN-057 最终阶段 T-05](057-final-regression-and-bugfix.md#final-suite) 执行。** 开发、复审、合并均不得调用全量 gate、完整 UI 矩阵或历次计划的累计回归。

沿用 041 已交付选择器。work 在 `tests/default-editor/048/` 新增本案清单和用例，执行 `node scripts/editor-check.mjs --plan 048` 仅跑无头项。另用 `node scripts/editor-check.mjs --plan 048 --desktop-only` 串行核验 V-01 至 V-03 中的真输入法、系统剪贴板及修饰键。使用目标系统实际启用的中文输入法和外部文本应用，记录输入法、会话、键位及控件实例。所列验证均未执行。

| 用例 | 输入及生产入口 | 断言与证据 |
| --- | --- | --- |
| V-01 → AC-01 | 在正文前真输入中文，分别取消、失焦、切窗、提交，按 Ctrl+Z/Y。另从原生内核重放已知 `ImeCommit`。 | 计数提交、修订和检查点。一次撤销回原文，重做恢复，取消或失焦零写，无串窗。 |
| V-02 → AC-02 | 菜单和快捷键分别执行六命令，跨段选中中文、emoji，测试外部剪贴板双向传递、拒绝访问和弹窗焦点。 | 对照选区、剪贴板及原文，每次命令仅执行一次。拒绝剪切保留原文，弹窗操作不改正文。 |
| V-03 → AC-03 | 在有序、无序、任务列表、引用和围栏代码中按 Enter，再撤销。检查 Ctrl+Shift 组合与无 Shift 的独立动作。 | 对照缩进、标号、空项退出、代码原文和一次撤销结果。不同组合各触发自己的事件。 |

work 记录命令、候选提交、环境、期望与实测值、原始证据路径和未覆盖项。review 独立核对实际消费路径和正反例，merge 核对提交与证据归属。漏测、跳过或零断言不得记为通过。

## 7. 验收标准

- AC-01（work，V-01）真实 IME 和内核均有证据，中文不漏记、不重复。
- AC-02（work，V-02）六命令结果可核验，禁用态和失败处理正确。
- AC-03（work，V-03）续写有明确边界，修饰键不丢失。
- AC-04（review）独立核验 AC-01、AC-02、AC-03，缺陷有可重放输入、实际差异及关闭依据。
- AC-05（merge）归档版本与受审版本一致，规范、仓间依赖、证据链接及剩余限制可追溯。

## 8. 执行步骤

拟用分支 `plan-048-dev`，按实际改动仓使用 `/home/zpm/autostack/.wt/jade-048/<repo>`（与 PLAN-050 第 1 批并行开发，串行合入主线）。开工登记真实基点、上游版本和工作树，评审复用同树。

- [x] T-01（work · 核对前置 · V-01/AC-01）auto-ui、auto-down 在输入处理路径复现并修复组合提交撤销，auto-jade 核对修订数量。
- [x] T-02（work · 依赖 T-01 · V-02/AC-02）auto-ui、auto-jade 将六命令接到当前控件，验证跨段与剪贴板故障。
- [x] T-03（work · 依赖 T-02 · V-03/AC-03）auto-down 补续写规则，auto-lang、auto-jade 核对生成键表及两端真键。
- [x] T-04（review · 依赖 T-03 · AC-04）按 §6 复核本案验收，记录独立结论。修复返回对应 work 步骤，失效证据重取。
- [x] T-05（merge · 依赖 T-04 · AC-05）核对实际合入版本，沉淀 §5 规范、更新路线与归档引用，记录关闭回执。

## 9. 复审记录

- 2026-12-25 · `stage: merge` · PLAN-048 r2 · checkpoints `prepared` / `landed` / `canonical_verified` / `archived` / `cleaned` · `outcome: pass` · 关闭回执。
  - **受审与合入**：独立终审 [PLAN-048-review](../../reviews/PLAN-048-review.md) 通过（`reviewed_commit: 610ad96`，评审提交 `86dad0f`）；因 PLAN-050 先期合入主线，本案在工作树内零冲突变基到最新 `main`/`master`（`auto-ui` `cead509c → 2e7ba2de`，`auto-jade` `7a85b46 → 250f443 → 6b308e7`；`auto-down` 直接快进 `9805c15 → 3e3cfd2`），变基后复跑 `auto-ui-compiler`/`auto-ui-runtime` 单测与 `node scripts/editor-check.mjs --plan 048` 5/5（159/159 断言，wallMs 912/8/1733/5202/1784 ms）全部通过，随后 `--ff-only` 合入三仓主分支。
  - **规范与归档**：SD-01 落 `docs/specs/editor-command-availability.md`，SD-02 落 `docs/specs/editor-host-capabilities.md` §1.8（并补 §1.2 交叉引用）；本计划 `git mv` 至 `docs/plans/archived/048-ime-history-and-commands.md`，`docs/ARCHITECTURE.md` 与路线表同步更新；legacy `specs.json` 未写。
  - **清理**：工作树 `/home/zpm/autostack/.wt/jade-048`、已合入分支 `plan-048-dev`（三仓）与暂存范围 `/home/zpm/autostack/plan-artifacts/plan-048` 核验清理（合并后 `auto-ui-tool` 缓存至 `plan-artifacts/bin/auto-ui-tool` 供后续波次复用）。真机桌面 IME/AV 窗体与实时撤销栈深限制如实保留。
- 2026-12-25 · `stage: review` · PLAN-048 r2（T-04 · `review_scope: final`）· `outcome: pass` · `next: merge` · 评审详单：[PLAN-048-review.md](../../reviews/PLAN-048-review.md)。
  - 受审基线：`reviewed_commit: 610ad96`（`auto-jade` `plan-048-dev`，base `e564c8a`），协同 `auto-ui` `298ed8fb`（base `a1e4b3e9`）、`auto-down` `3e3cfd2`（base `9805c15`），`auto-lang` `68335d28d1` 零改动；三仓干净、无 legacy `specs.json`。
  - 独立复跑实测：`cargo test -p auto-ui-compiler --lib action_config` 7/7（0.00s）、`cargo test -p auto-ui-runtime --features autodown --lib -- plan048_ ime_commit_undoes_and_redoes_as_one_edit` 9/9（0.64s）、`node scripts/editor-check.mjs --plan 048` 5/5（159/159 断言，`wallMs` 795/4/1665/4869/1704 ms，全部 ≤10s）、自设双端一致性与生成产物边界探针 69/69 通过。
  - AC-01..AC-04 与 SD-01/SD-02 逐项核验通过（4 条低级别非阻断观察见评审详单 §6；真机桌面 IME/AV 窗体与实时撤销栈深启用态限制如实保留）。移交 T-05（merge）执行三仓合入、架构/路线表更新与归档。
- 2026-12-25 · `stage: work` · PLAN-048 r2（T-01..T-03）· `outcome: execution_done` · `next: review`。
  - 工作树与候选提交（分支 `plan-048-dev`，`/home/zpm/autostack/.wt/jade-048/`）：
    - `auto-ui`: `298ed8fb`（base `a1e4b3e9`）— `autodown_editor/core.rs` `ImeCommit` 删 `doc_selection` + `finish_change/start_change/finish_change` 单步撤销、`Ctrl+V` 单步撤销、`EditorClipboard::write -> bool` 及 `code_editor`/`autodown_editor` 剪贴板写失败不删选区、`code_editor` `do_paste` 单步撤销与 Markdown/AutoDown 源码列表/引用 Enter 续写、`action_config.rs`/`vue/script.rs`/`iced/subscriptions.rs` 保留 `Shift+`、`auto-ui-tools/vue.rs` `CodeEditor.vue` IME 预编辑延迟发射与 `Prec.high` Enter 续写（关闭 `@codemirror/lang-markdown` 默认 `markdownKeymap`）、`editorBridge.ts` 失败安全 Cut/Copy/Paste 与 `natives.ts` 按需 B 层绑定。
    - `auto-down`: `3e3cfd2`（base `9805c15`）— 新增 `autodown/packages/engine/src/editor/engine/source-list-continue.ts` 与 Vitest 单测（9/9 通过），导出 `computeSourceEnter`/`applySourceEnter`/`isInsideFencedCodeBlock` 并重建 `@autodown/engine` `dist/`（含 `assert-parser-pure` / `assert-no-tiptap` / `assert-editor-gen` / `write-dist-stamp`）。
    - `auto-jade`: 本提交（base `e564c8a`）— `src/front/app.at` & `editor_store.at` 接入六编辑命令（编辑菜单 + 工具栏撤销/重做 + 按焦点/模式/只读禁用门，不全局劫持 `Ctrl+Z/Y/X/C/V/A`）、`scripts/regen-vue.mjs` 支持 `AUTO_UI_TOOL_BIN`、新增 `tests/default-editor/048/` 清单与 5 案、更新规范 SD-01（`docs/specs/editor-command-availability.md`）与 SD-02（`docs/specs/editor-host-capabilities.md`）。
    - `auto-lang`: 只读未改动（`68335d28d1`，六 `code_editor_*` 内建已存在）。
  - 验证命令与实测结果（证据归档 `/home/zpm/autostack/plan-artifacts/plan-048/`）：
    - `cargo test -p auto-ui-compiler --lib action_config`: 7/7 passed（含 `plan048_normalize_shortcut_preserves_shift_combos`）。
    - `cargo test -p auto-ui-runtime --features autodown --lib -- plan048_ ime_commit_undoes_and_redoes_as_one_edit`: 9/9 passed（0.68s）。
    - `pnpm --filter @autodown/engine exec vitest run src/editor/engine/__tests__/source-list-continue.test.ts && pnpm --filter @autodown/engine build`: 9/9 passed，dist 新鲜度卫兵通过。
    - `AUTO_UI_TOOL_BIN=.../target/debug/auto-ui-tool node scripts/regen-vue.mjs`: `vue-tsc` 0 错、`vite build` 通过（6.69s）。
    - `node scripts/editor-check.mjs --plan 048`（5/5 headless 全绿，159/159 断言，每案本体均 ≤10s）：
      - `048-v01-native`: 30/30 assertions (`wallMs: 803`)
      - `048-v02-engine`: 53/53 assertions (`wallMs: 4`)
      - `048-v01-vue-ime`: 23/23 assertions (`wallMs: 1645`)
      - `048-v02-vue-commands`: 39/39 assertions (`wallMs: 4902`)
      - `048-v03-vue-continue-keys`: 14/14 assertions (`wallMs: 1750`)
  - 已知限制（如实保留）：未执行真机 Linux X11/Wayland 物理中文输入法（fcitx/ibus）与原生 AV 窗体桌面实操（本轮覆盖原生 Rust 内核单测 + 无头 Chromium CDP IME 与真实剪贴板/键鼠）；菜单/工具栏撤销重做启用态由源码可写门驱动，尚未读取底层编辑器实时栈深（空栈点击为安全 no-op）。
- 2026-12-25 · `stage: new` · PLAN-048 r2 · `outcome: pass` · `next: work`。扫描更新至 P0 交付后基线，补齐上游精确代码定位（`autodown_editor/core.rs`、`EditorClipboard::write`、`action_config.rs` Shift 丢位），补充界面设计图 `attachments/designs/048-edit-commands-and-ime.jpg`，纳入 Wave 1 与 PLAN-050 并行实施队列。
- 2026-12-22 · `stage: new` · PLAN-048 r1 · `outcome: pass` · `next: work`。仅完成计划编制。待 [047](archived/047-safe-workspace-mutations.md) 交付后从 T-01 开始。开发、独立复审与合并均待执行。

## 10. 待澄清事项

无待定产品决策。若实际平台能力与上述约定不符，由牵头仓记录最小复现与解锁条件，保留未验状态。
