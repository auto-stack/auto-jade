---
plan_id: PLAN-053
status: archived
completion_kind: delivered
feature_name: 增加文档大纲、锚点定位与阅读模式
author: [codex]
created_at: 2026-12-22T08:12:23Z
updated_at: 2026-12-25T15:50:00Z
plan_revision: 2
current_step: 5
total_steps: 5
depends_on: [PLAN-049]
affects: [auto-jade, auto-down, auto-ui, auto-lang]
supersedes_spec_components:
  - docs/specs/wiki-link-navigation.md
  - docs/specs/editor-host-capabilities.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-22-default-editor-roadmap.md#plan-053
---

# PLAN-053 · P2 · 增加文档大纲、锚点定位与阅读模式

## 0. 变更摘要

**auto-jade、auto-down 牵头。** 从大纲和链接能滚到正确段落，阅读后返回原编辑位置。

前置为 [049](049-document-search-and-view-state.md) 的交付回执（承接 042 解析、046 链接锚点与 049 定位接口，不依赖 052 富文本回写，Wave 3 可与 054、051 并行开发）。交付后按[路线表](../../analysis/2026-12-22-default-editor-roadmap.md#plan-053)移交。

## 1. 目标

长文用户可以沿标题浏览，在未保存的稿件中定位，阅读时不误改正文。

## 2. 架构方案

从同一修订的 042 解析结果生成标题树、块锚点与目标范围。049 的定位接口负责滚动和回报，阅读视图订阅当前缓冲并保存编辑位置。

| 仓库 | 交付责任 |
| --- | --- |
| auto-jade | 在 `app.at`、`editor_store.at` 和拟新增 `src/front/outline_panel.at` 展示标题层级、当前节、阅读切换和返回位置。 |
| auto-down | 在 `auto/parser/{markdown_parser,block_model}.at` 提供标题层级、文本、显式锚点及范围。核对两端一致，跳过代码示例。 |
| auto-ui | 提供可折叠大纲、真实可见目标回报及只读视图的选择复制。复用 049 定位能力。 |
| auto-lang | 使用现有树、选择和定位事件，按需修复生成后丢失层级或实例身份的问题。 |

## 3. 技术栈

AutoDown 解析与 `src/render/MarkdownRender.vue`、原生阅读控件、Auto Store。文中路径以所属仓库为准。端别、版本和仓间路径按[设计约定](../../ARCHITECTURE.md#default-editor-design)核对。

## 4. 需求分析与背景调查

`wiki-link-navigation` 明确锚点可以传递但尚未完成定位。`app.at` 保存 `navc_anchor`。AutoDown 另有 `BookReadingView.vue`，需要区分书籍投影与单篇阅读。

承接 046 解析和 049 定位。不改变 Markdown 标题原文，不给旧文档自动写入 ID。2026-12-25 实勘：`auto-down/auto/parser/source_map.at` 尚未发射标题树（层级/文本/显式锚点/字节范围），`MarkdownRender.vue` 尚未输出 `data-source-start`/`data-anchor`；`auto-ui` `autodown_editor/core.rs:1200` 在只读视图拦截全部输入（阻断选择复制）且 `autodown_render.rs` 默认 `selectable: false`。参见[评估实录](../../analysis/2026-12-22-default-editor-readiness.md)、[路线与基线](../../analysis/2026-12-22-default-editor-roadmap.md#plan-053)及[wiki-link-navigation](../../specs/wiki-link-navigation.md)、[editor-host-capabilities](../../specs/editor-host-capabilities.md)。已获用户授权按依赖顺序实施与交付。

## 5. 详细设计

### 界面设计图

![PLAN-053 文档大纲面板、同名锚点消歧与只读阅读模式设计图](../attachments/designs/053-outline-and-reading-mode.jpg)

标题树绑定文档修订，重复标题按位置独立列出。显式锚点优先，无显式值时按唯一可读标题匹配，歧义让用户选择。缺失时提示且不伪报已定位。导航应使用目标页内存中的脏版本。阅读允许复制和链接，禁止编辑及借由快捷键触发写入，返回编辑恢复原选区和视口。

**兼容与回退**　大纲解析失败只关闭该面板。定位未支持时允许开页并提示未定位，保持编辑缓冲。

### 规范增量

- SD-01 · `docs/specs/wiki-link-navigation.md` · 从只开页扩展到真实锚点、歧义和缺失反馈。对应 AC-01、AC-02。
- SD-02 · `docs/specs/editor-host-capabilities.md` · 增加跟随修订的大纲和只读阅读视图恢复。对应 AC-03。

交付时据实更新架构中的已支持范围与路线表本行，保留未验证限制。

## 6. 测试设计

**本系列在审核前和合并前只测试本计划新增或修复的能力。完整功能测试套件仅在 [PLAN-057 最终阶段 T-05](../057-final-regression-and-bugfix.md#final-suite) 执行。** 开发、复审、合并均不得调用全量 gate、完整 UI 矩阵或历次计划的累计回归。

沿用 041 已交付选择器。work 在 `tests/default-editor/053/` 新增本案清单和用例，执行 `node scripts/editor-check.mjs --plan 053` 仅跑无头项。另用 `node scripts/editor-check.mjs --plan 053 --desktop-only` 串行核验 V-02、V-03 的实际视口和读写切换。原生和 Vue 分别验证实际消费路径，相同后端与配置共享一次结果。所列验证均未执行。

| 用例 | 输入及生产入口 | 断言与证据 |
| --- | --- | --- |
| V-01 → AC-01 | 在当前文档修改标题，含跳级标题、重复标题、代码块中的伪标题，逐项点击大纲。 | 断言层级、数量和可见目标内容。旧解析迟到不得回滚大纲。 |
| V-02 → AC-02 | 从双链和 Markdown 相对链接打开带锚点的脏目标，另测缺失、同名锚点和切页取消。 | 实际视口出现目标文本，未命中与歧义有明确提示，未从磁盘覆盖脏页。 |
| V-03 → AC-03 | 进入阅读，选择复制，尝试粘贴、删除和保存，再回编辑。 | 剪贴板含选中内容，比较文件、修订、写次数、原选区和视口。 |

work 记录命令、候选提交、环境、期望与实测值、原始证据路径和未覆盖项。review 独立核对实际消费路径和正反例，merge 核对提交与证据归属。漏测、跳过或零断言不得记为通过。

## 7. 验收标准

- AC-01（work，V-01）大纲与当前缓冲一致，重复标题能分别定位。
- AC-02（work，V-02）开页和定位分列反馈，迟到请求不干扰新页面。
- AC-03（work，V-03）阅读零写，返回继续原位置写作。
- AC-04（review）独立核验 AC-01、AC-02、AC-03，缺陷有可重放输入、实际差异及关闭依据。
- AC-05（merge）归档版本与受审版本一致，规范、仓间依赖、证据链接及剩余限制可追溯。

## 8. 执行步骤

拟用分支 `plan-053-dev`，按实际改动仓使用 `/home/zpm/autostack/.wt/jade-053/<repo>`（Wave 3 与 PLAN-054、PLAN-051 并行开发）。开工登记真实基点、上游版本和工作树，评审复用同树。

- [x] T-01（work · 核对前置 · V-01/AC-01）auto-down、auto-jade 从解析结果生成 `outline_panel.at` 模型并核对双端顺序。
- [x] T-02（work · 依赖 T-01 · V-02/AC-02）auto-ui、auto-jade 将 `navc_anchor` 接到定位和可见回报，补歧义、缺失、过期处理。
- [x] T-03（work · 依赖 T-02 · V-03/AC-03）auto-jade、auto-ui 接只读阅读及恢复流程，auto-lang 核验事件身份。
- [x] T-04（review · 依赖 T-03 · AC-04）按 §6 复核本案验收，记录独立结论。修复返回对应 work 步骤，失效证据重取。
- [x] T-05（merge · 依赖 T-04 · AC-05）核对实际合入版本，沉淀 §5 规范、更新路线与归档引用，记录关闭回执。

## 9. 复审记录

- 2026-12-25 · `stage: merge` · PLAN-053 r2 · `outcome: delivered` · `status: archived` · `current_step: 5` · `total_steps: 5`。已按最新主线完成三仓 rebase（`auto-down master` `99b994b`、`auto-ui master` `b607706d`、`auto-jade main` `160576d`，含变基集成修复 `tree_label_of` 在 PLAN-051 延迟标题未就绪时不再重复拼接文件名）与合并前完整重建及复验（`@autodown/engine` `outline.test.ts` 4/4 + build、`auto-ui-runtime` `plan053_` 5/5、`prepare-backend.mjs` + `regen-vue.mjs`、`node scripts/editor-check.mjs --plan 053` 4/4 全绿，123/123 断言，wallMs 1230/1226/3128/1444 ms 均 ≤10 s）；规范增量 SD-01（`docs/specs/wiki-link-navigation.md` §7）与 SD-02（`docs/specs/editor-host-capabilities.md` §1.11）、`docs/ARCHITECTURE.md`、路线表与 `056` 引用已同步更新；计划归档至 `docs/plans/archived/053-outline-anchors-and-reading.md`，`.wt/jade-053` 与临时构建产物已清理。评审报告见 [PLAN-053-review.md](../../reviews/PLAN-053-review.md)。
- 2026-12-25 · `stage: review` · PLAN-053 r2 · `review_scope: final` · `outcome: pass` · `status: reviewed` · `next: merge`（T-05）。独立终审受审基线：`auto-jade` `c8d5b45`、`auto-ui` `dd659075`、`auto-down` `f925c82`、`auto-lang` `32524f0e07`（零改动）。亲跑 `@autodown/engine` `outline.test.ts` 4/4（6 ms）、`auto-ui-runtime` `plan053_`+回归 5/5（0.62s，零重编）、`editor-check.mjs --plan 053` 4/4（123/123 断言，每案 `wallMs <= 3069 ms`）及自设 151/151 边界与实机探针全部通过；SD-01（`wiki-link-navigation.md` §7）/SD-02（`editor-host-capabilities.md` §1.11）核验成立，无阻断缺陷，原生桌面 `--desktop-only` 限制如实保留。详见 [PLAN-053-review.md](../../reviews/PLAN-053-review.md)。
- 2026-12-25 · `stage: work` · PLAN-053 r2 · `steps: T-01..T-03` · `status: execution_done` · `next: review`。
  - **基点与候选提交（分支 `plan-053-dev`，工作树 `/home/zpm/autostack/.wt/jade-053/`）**：
    - `auto-down`: base `9f69c39` → candidate `f925c82`（新增 `src/editor/engine/outline.ts`、`__tests__/outline.test.ts`，导出至 `engine/index.ts` & `editor/index.ts` 并重建 `dist/`；`MarkdownRender.vue` 注入 `data-heading-line`/`data-anchor`/`data-source-start`/`data-outline-id`）。
    - `auto-ui`: base `e65785be` → candidate `dd659075`（`autodown_editor/core.rs` 开放只读视图/阅读模式选择、拖选、`Ctrl+A`、`Ctrl+C` 复制并严格阻断全部编辑键与 IME，补 `plan053_` 3 项单元测试；`auto-ui-tools/src/vue.rs` 增补 `code_editor_extract_outline`/`resolve_anchor`/`reveal_read_anchor`/`schedule_anchor_reveal`/`cancel_anchor_reveal`/`read_mode_copy`/`read_mode_select_all`/`parse_json` 桥原语与 `v-show` 恢复帧重试）。
    - `auto-jade`: base `9c8417d` → candidate（本提交：新增 `src/front/outline_panel.at`，更新 `app.at`/`editor_store.at`/`status_bar.at`/`scripts/regen-vue.mjs`，新增 `tests/default-editor/053/`，同步 `docs/specs/wiki-link-navigation.md` SD-01 与 `docs/specs/editor-host-capabilities.md` SD-02）。
  - **验证环境与命令**：
    - Node v24 (`/usr/lib/chatgpt/resources`)，`AUTO_UI_TOOL_BIN=/home/zpm/autostack/.wt/jade-053/target/debug/auto-ui-tool`，`CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-053/target`，后端端口 `9537`，前端端口 `5381`。
    - `pnpm exec vitest run src/editor/engine/__tests__/outline.test.ts && pnpm build`（`auto-down`）：4/4 通过，`dist/` 全部 4 项卫兵通过。
    - `cargo test -p auto-ui-runtime --features autodown --lib -- plan053_ view_fence_instance_readonly_and_colored slash_no_trigger_view_instance_or_streaming`（`auto-ui`）：5/5 通过。
    - `PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_JADE_053_PORT=9537 AUTO_JADE_053_FRONT_PORT=5381 node scripts/editor-check.mjs --plan 053`（`auto-jade`）：**4/4 案全部通过，123/123 断言，每案 `wallMs <= 3045 ms`**：
      - `053-v01-native-engine-outline`: 45/45 断言（`wallMs: 1211 ms`，期望 ≥28）
      - `053-v01-vue-outline`: 22/22 断言（`wallMs: 1175 ms`，期望 ≥18）
      - `053-v02-vue-anchors`: 29/29 断言（`wallMs: 3045 ms`，期望 ≥22）
      - `053-v03-vue-reading-mode`: 27/27 断言（`wallMs: 1393 ms`，期望 ≥20）
  - **原始证据路径**：`/home/zpm/autostack/plan-artifacts/plan-053/`（`053-v01-native-engine-outline.json`、`053-v01-vue-outline.json`、`053-v02-vue-anchors.json`、`053-v03-vue-reading-mode.json`）。
  - **未覆盖项（如实分列）**：原生 AV 桌面窗口真机 `--desktop-only` 实机视口滚动与真机键盘交互未在无头环境运行，已按规范留待桌面真机复审，不以无头证据外推。
- 2026-12-25 · `stage: new` · PLAN-053 r2 · `outcome: pass` · `next: work`。扫描更新至 P0 交付后基线，改 `depends_on: [PLAN-049]`（纳入 Wave 3 与 054/051 并行开发），补充界面设计图 `attachments/designs/053-outline-and-reading-mode.jpg`。
- 2026-12-22 · `stage: new` · PLAN-053 r1 · `outcome: pass` · `next: work`。仅完成计划编制。待 [052](052-lossless-rich-edits.md) 交付后从 T-01 开始。开发、独立复审与合并均待执行。

## 10. 待澄清事项

无待定产品决策。若实际平台能力与上述约定不符，由牵头仓记录最小复现与解锁条件，保留未验状态。
