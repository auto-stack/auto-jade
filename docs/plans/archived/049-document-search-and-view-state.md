---
plan_id: PLAN-049
status: archived
feature_name: 增加文内查找替换和标签视图恢复
author: [codex]
created_at: 2026-12-22T08:10:17Z
updated_at: 2026-12-25T06:58:00Z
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
  - docs/analysis/2026-12-22-default-editor-roadmap.md#plan-049
---

# PLAN-049 · P1 · 增加文内查找替换和标签视图恢复

## 0. 变更摘要

**auto-jade、auto-ui 牵头。** 查找定位到可见文字，全部替换可一次撤销，切页恢复光标和视口。

前置为 [048](048-ime-history-and-commands.md) 的交付回执。交付后按[路线表](../../analysis/2026-12-22-default-editor-roadmap.md#plan-049)移交。

## 1. 目标

在长文里找字、换字、切到另一页再回来时，能继续从刚才的位置写作。

## 2. 架构方案

文内查找直接读取当前未保存原文，返回带修订的匹配范围。控件暴露选区和实际滚动位置。宿主按文档和视图实例保存位置，替换复用 042 与 048。

| 仓库 | 交付责任 |
| --- | --- |
| auto-jade | 在 `app.at`、`editor_store.at` 新增独立文内搜索条和每标签视图状态，不复用全库搜索请求。 |
| auto-down | 提供原文范围与显示选区间的映射，核对 `src/editor/engine/{selection-map,selection-adapter,click-caret}.ts` 的偏移。 |
| auto-ui | 为 `ui/code_editor` 补读写选区、滚至并显示目标和实际视口回报。处理未挂载、已销毁、过期回执。 |
| auto-lang | 按需补声明到客户端的选区/定位载荷和组合键，验证多参数顺序及失效实例拒绝。 |

## 3. 技术栈

Auto Store、原生选区与滚动控制器、Vue selection、原文范围。文中路径以所属仓库为准。端别、版本和仓间路径按[设计约定](../ARCHITECTURE.md#default-editor-design)核对。

## 4. 需求分析与背景调查

2026-12-25 实勘基线：`find_panel.at` 面向工作区，`Ctrl+P` 和 `Ctrl+Shift+F` 已有用途。`auto-ui` `code_editor` 已有只读选区 `code_editor_selection`、单点光标 `code_editor_set_cursor`、高亮 `code_editor_set_range_highlight` 及 `scroll/controller.rs`（含 6 指标快照与代次状态机），但缺少带方向的 `code_editor_set_selection` 以及回报实际可见视口/首行且处理失效或用户滚动取消的 `reveal_range`（当前 `code_editor_provider.rs::scroll_to` 恒返 `true`）；`auto-down` `selection-map.ts` 缺少 `SrcDoc` UTF-8 字节区间 ↔ 显示选区偏移的映射。

核对 auto-ui 167 的 Rust 组件滚动契约与本应用实际宿主，不能以控制器接收消息证明视口已移动。参见[评估实录](../analysis/2026-12-22-default-editor-readiness.md)、[路线与基线](../analysis/2026-12-22-default-editor-roadmap.md#plan-049)及[editor-host-capabilities](../specs/editor-host-capabilities.md)、[editor-safety](../specs/editor-safety.md)。已获用户授权按依赖顺序实施与交付。

## 5. 详细设计

### 界面设计图

![PLAN-049 文内查找替换浮层与视口定位设计图](../attachments/designs/049-in-doc-find-replace.jpg)

Ctrl+F 查找、Ctrl+H 替换，首版按字面匹配，支持大小写选项、前后跳转、计数和选区范围。空查询禁止替换。全部替换基于同一修订的非重叠匹配，逆序一次提交。预览只查不改。切页保存光标、选区方向、首个可见原文位置及偏移，重挂载后恢复。文本变短时夹到合法位置，用户主动滚动取消迟到定位。

**兼容与回退**　不引入跨文件替换或正则语义。无法定位时给出原因，旧范围不得继续写入。

### 规范增量

- SD-01 · `docs/specs/editor-host-capabilities.md` · 增加查找、选区与可观测的定位和恢复。对应 AC-01、AC-03。
- SD-02 · `docs/specs/editor-safety.md` · 替换绑定当前修订和选区，批量操作可整体撤销。对应 AC-02。

交付时据实更新架构中的已支持范围与路线表本行，保留未验证限制。

## 6. 测试设计

**本系列在审核前和合并前只测试本计划新增或修复的能力。完整功能测试套件仅在 [PLAN-057 最终阶段 T-05](057-final-regression-and-bugfix.md#final-suite) 执行。** 开发、复审、合并均不得调用全量 gate、完整 UI 矩阵或历次计划的累计回归。

沿用 041 已交付选择器。work 在 `tests/default-editor/049/` 新增本案清单和用例，执行 `node scripts/editor-check.mjs --plan 049` 仅跑无头项。另用 `node scripts/editor-check.mjs --plan 049 --desktop-only` 串行核验 V-01、V-03 的原生快捷键与真实视口。原生和 Vue 分别验证实际消费路径，相同后端与配置共享一次结果。所列验证均未执行。

| 用例 | 输入及生产入口 | 断言与证据 |
| --- | --- | --- |
| V-01 → AC-01 | 打开含未保存的中文、大小写、emoji 和跨屏重复串的文件，按 Ctrl+F 上下跳转，再按 Ctrl+Shift+F。 | 核对命中数、原文和可视区域内的选中字符。文内请求不查工作区，全库入口仍独立。 |
| V-02 → AC-02 | Ctrl+H 单次、选区和全部替换，含新串包含旧串、空查找、零命中、只读及命中后又编辑。 | 与原文切片对照，一次撤销恢复。无效和过期请求零编辑，重叠样本不重复替换。 |
| V-03 → AC-03 | 长文件 A 反向选中跨屏文字，切 B 滚动再回 A，注入旧回调和重载后截短。 | 测实际可见首行、选区方向和光标位置。新输入不被迟到滚动打断，截短后不越界。 |

work 记录命令、候选提交、环境、期望与实测值、原始证据路径和未覆盖项。review 独立核对实际消费路径和正反例，merge 核对提交与证据归属。漏测、跳过或零断言不得记为通过。

## 7. 验收标准

- AC-01（work，V-01）当前页查询与全库检索不串态，命中可见。
- AC-02（work，V-02）批量替换只作用于确认过的当前版本。
- AC-03（work，V-03）标签各自恢复可用视口，定位不改变文件内容。
- AC-04（review）独立核验 AC-01、AC-02、AC-03，缺陷有可重放输入、实际差异及关闭依据。
- AC-05（merge）归档版本与受审版本一致，规范、仓间依赖、证据链接及剩余限制可追溯。

## 8. 执行步骤

拟用分支 `plan-049-dev`，按实际改动仓使用 `/home/zpm/autostack/.wt/jade-049/<repo>`（Wave 2，待 PLAN-048 合入后与 PLAN-052、PLAN-055 并行开发）。开工登记真实基点、上游版本和工作树，评审复用同树。

- [x] T-01（work · 核对前置 · V-01/AC-01）auto-jade 在 `app.at` 和新搜索条区分文内查询与 `find_panel.at`，auto-ui 验证跳转。
- [x] T-02（work · 依赖 T-01 · V-02/AC-02）auto-down、auto-jade 在原文范围上完成单次与批量替换，核对历史和版本门。
- [x] T-03（work · 依赖 T-02 · V-03/AC-03）auto-ui、auto-lang、auto-jade 接选区和视口回报，验证切页、旧实例销毁和边界。
- [x] T-04（review · 依赖 T-03 · AC-04）按 §6 复核本案验收，记录独立结论。修复返回对应 work 步骤，失效证据重取。
- [x] T-05（merge · 依赖 T-04 · AC-05）核对实际合入版本，沉淀 §5 规范、更新路线与归档引用，记录关闭回执。

## 9. 复审记录

- 2026-12-25 · `stage: merge` · PLAN-049 r2 · checkpoints `prepared` / `landed` / `canonical_verified` / `archived` / `cleaned` · `outcome: pass` · 关闭回执。
  - **受审与合入**：独立终审 [PLAN-049-review](../../reviews/PLAN-049-review.md) 通过（`reviewed_commit: 94c85fa`，docs-only 评审提交 `8ff60e0`）；三仓变基到含 PLAN-055/052 的最新 `main`/`master`（`auto-down master` `839031d → 9f69c39`，`auto-ui master` `73589365 → e65785be`，`auto-jade main` `0138a47 → 3d69d7e → 16f107e`），重编 `@autodown/engine`、`auto-ui-tool`、Vue 与后端后复跑 `auto-ui-runtime plan049_` 5/5 与 `node scripts/editor-check.mjs --plan 049` 5/5 全绿（136/136 断言，wallMs 910/1/1962/3397/1300 ms），随后 `--ff-only` 合入三仓主分支。
  - **规范与归档**：SD-01 落 `docs/specs/editor-host-capabilities.md` §1.10，SD-02 落 `docs/specs/editor-safety.md` §10；本计划 `git mv` 至 `docs/plans/archived/049-document-search-and-view-state.md`，`docs/ARCHITECTURE.md` 与路线表同步更新；legacy `specs.json` 未写。
  - **清理**：工作树 `/home/zpm/autostack/.wt/jade-049`、已合入分支 `plan-049-dev`（三仓）与暂存范围 `/home/zpm/autostack/plan-artifacts/plan-049` 核验清理。原生 AV 桌面实机交互与字面查找边界如实保留。
- 2026-12-25 · `stage: review` · `review_scope: final` · PLAN-049 r2 · `outcome: pass` · `next: merge`（T-04 / AC-04 完成，详见 [PLAN-049-review.md](../../reviews/PLAN-049-review.md)）。
  - 冻结基线：`auto-jade` `reviewed_commit: 94c85fa`（base `d5b96a8`）、`auto-ui` `1a6ca777`（base `2e7ba2de`）、`auto-down` `12118aa`（base `3e3cfd2`）、`auto-lang` `1f185ec173`（只读未改）；分支 `plan-049-dev`，工作树 `/home/zpm/autostack/.wt/jade-049/`。
  - 独立复跑：`auto-ui-runtime` `plan049_` 5/5（0.94s，零重编）、`@autodown/engine` `selection-map-source.test.ts` 4/4（8 ms）、`editor-check.mjs --plan 049` 5/5（136/136 断言，逐案 `wallMs` 922 / 1 / 1859 / 3409 / 1301 ms，全部 ≤10 s）及自设 102/102 边界探针全绿。
  - 规范与剩余限制：SD-01（`docs/specs/editor-host-capabilities.md` §1.9）与 SD-02（`docs/specs/editor-safety.md` §8）与交付行为一致，零 legacy `specs.json` 写入；原生 AV 桌面实机（`--desktop-only`）与字面查找边界如实保留。移交 T-05（merge）。
- 2026-12-25 · `stage: work` · PLAN-049 r2 · `outcome: execution_done` · `next: review`（T-01..T-03 完成）。
  - **工作树与候选提交（branch `plan-049-dev`）**：
    - `auto-down`：base `3e3cfd2` → `12118aa`（`selection-map.ts` UTF-8↔UTF-16 映射、反向夹取、字面非重叠搜索与修订绑定逆序批量替换 + Vitest + 重建 `@autodown/engine` `dist/`）。
    - `auto-ui`：base `2e7ba2de` → `1a6ca777`（`code_editor/core/mod.rs` & `code_editor_provider.rs` 带方向选区 `code_editor_set_selection`、文本截短 UTF-8 夹取、真实视口回报 `code_editor_reveal_range`/`ViewportReport`、未挂载/已销毁/过期修订拒绝、用户滚动取消待执行定位与 5 项 `plan049_*` 单元测试；`auto-ui-tools/src/vue.rs` `CodeEditor.vue` 可滚视口高度修复、`editorBridge.ts` 查找高亮/定位/原子批量替换/视图快照恢复/迟到回调取消、`sourceEol.ts` 多同线变更表修复与 CRLF 偏移互转、`natives.ts` B 层路由）。
    - `auto-jade`：base `d5b96a8` → 本提交（`src/front/editor_store.at`、`src/front/app.at`、`scripts/regen-vue.mjs` 独立停靠文内查找替换条与每标签视图恢复；`tests/default-editor/049/` 5 案定向测试套件；SD-01/SD-02 规范更新）。
    - `auto-lang`：只读基线未改（未新增必需语言仓变更，Vue B 层由 `auto-ui-tools/src/vue.rs` 自洽接线）。
  - **执行环境与验证命令**：
    - Linux aarch64，Node `v24.24.0`（`/usr/lib/chatgpt/resources`），独立端口 `AUTO_JADE_049_PORT=9497` / `AUTO_JADE_049_FRONT_PORT=4981`，独立 `CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-049/target`。
    - `pnpm --filter @autodown/engine exec vitest run src/editor/engine/__tests__/selection-map-source.test.ts && pnpm --filter @autodown/engine build`：4/4 Vitest 通过，engine dist 重建并通过全部契约守卫。
    - `CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-049/target CARGO_BUILD_JOBS=5 cargo test -p auto-ui-runtime --lib -- plan049_`：5/5 原生单元测试通过。
    - `AUTO_UI_TOOL_BIN=/home/zpm/autostack/.wt/jade-049/target/debug/auto-ui-tool node scripts/regen-vue.mjs`：`vue-tsc` 0 错，`vite build` 绿。
    - `AUTO_JADE_049_PORT=9497 AUTO_JADE_049_FRONT_PORT=4981 node scripts/editor-check.mjs --plan 049`：**5/5 用例全部通过，136/136 断言，全部 `wallMs <= 3.4s`**：
      - `049-v01-native-selection-reveal`：12/12（926 ms）
      - `049-v02-engine-range-map`：50/50（1 ms）
      - `049-v01-vue-find`：27/27（1838 ms）— 验证未保存中文/大小写/emoji/跨屏命中、真实视口滚动可见、预览仅查找禁替换、`Escape` 关闭归还焦点、零 `/api/search_wiki`、`Ctrl+Shift+F` 全库搜索独立。
      - `049-v02-vue-replace`：23/23（3392 ms）— 验证单次替换、选区范围替换、新串含旧串 `"foo"->"foobar"` 与重叠 `"aaaa"` 逆序批量替换、一次 `Ctrl+Z` 整体撤销、空查询/零命中/编辑后过期修订/预览/只读文件零写守卫。
      - `049-v03-vue-view-restore`：24/24（1337 ms）— 验证长文 A 反向跨屏选区 `anchor > head` → B 滚动 → 回 A 恢复实际可见首行/反向选区/光标且零内容/脏标变更、旧键与旧实例代次回调拒绝、用户滚动取消迟到恢复、磁盘截短重载安全夹取。
  - **原始证据路径**：`tests/default-editor/049/.results/*.json` 及归档副本 `/home/zpm/autostack/plan-artifacts/plan-049/*.json`。
  - **未覆盖项（如实保留）**：原生 AV 桌面实机窗口交互（`--desktop-only`）未在无头环境运行；首版不引入正则匹配与跨文件批量替换。
- 2026-12-25 · `stage: new` · PLAN-049 r2 · `outcome: pass` · `next: work`。扫描更新至 P0 交付后基线，补充界面设计图 `attachments/designs/049-in-doc-find-replace.jpg`，纳入 Wave 2 与 PLAN-052/055 并行实施队列（前置 PLAN-048 不变）。
- 2026-12-22 · `stage: new` · PLAN-049 r1 · `outcome: pass` · `next: work`。仅完成计划编制。待 [048](048-ime-history-and-commands.md) 交付后从 T-01 开始。开发、独立复审与合并均待执行。

## 10. 待澄清事项

无待定产品决策。若实际平台能力与上述约定不符，由牵头仓记录最小复现与解锁条件，保留未验状态。
