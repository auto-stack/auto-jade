---
plan_id: PLAN-059
status: archived
completion_kind: delivered
feature_name: 飞书 / Notion 风格块级无损富文本编辑器
author: [codex]
created_at: 2026-12-25T17:58:00Z
updated_at: 2026-12-25T19:08:00Z
plan_revision: 1
current_step: 5
total_steps: 5
depends_on: [PLAN-052, PLAN-058]
affects: [auto-down, auto-jade, auto-ui]
supersedes_spec_components:
  - docs/specs/editor-host-capabilities.md
  - docs/specs/editor-safety.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-25-obsidian-feishu-notion-experience-roadmap.md#plan-059
---

# PLAN-059 · P1 · 飞书 / Notion 风格块级无损富文本编辑器

## 0. 变更摘要

**auto-down、auto-jade 牵头，auto-ui 协同。** 沿袭 AutoJade 最早确立的**飞书文档 / Notion 类 Block 编辑范式**（而非 Typora 行内 Live Preview），在严格遵守 PLAN-042/052 **UTF-8 字节区间无损补丁（`SrcPatch`，绝不整文 `serialize()`）**的前提下，把块级富文本从「仅支持普通标题与段落」全面升级为真正的现代块级编辑器：块左侧悬停手柄（`+` 插入 / `⋮⋮` 拖拽重排与块操作菜单）、`/` 斜杠命令面板、选区浮动格式条（Bubble Menu & 快捷键），以及**任务清单勾选、列表、引用与 Callout、代码块（含语言切换）、表格单元格**的无损块级局部编辑与转换。

前置为 [052](052-lossless-rich-edits.md) 与 [058](058-writing-shell-and-ui-polish.md)。交付后按[二期体验路线](../../analysis/2026-12-25-obsidian-feishu-notion-experience-roadmap.md#plan-059)移交至 PLAN-060。

## 1. 目标

让作者在「块级富文本」模式下即可像使用飞书文档 / Notion 一样流畅组织结构化内容（插块、拖块、转块、勾选任务、编辑表格与代码块、悬浮加粗高亮），同时任何未触碰的段落、YAML Frontmatter、BOM、CRLF、双链与复杂语法保持**逐字节 100% 恒等**，且与源码模式共享单一撤销历史与 044 原子保存门。

## 2. 架构方案

核心原则：**所有块级操作 = 精确 UTF-8 字节区间 `SrcPatch`（或原子多区间补丁）**，严禁调用整文 `serialize()`。

| 仓库 | 交付责任 |
| --- | --- |
| auto-down | 扩充 `src/editor/engine/lossless-rich-patch.ts`（新增块级字节范围建模：`list_item` / `task_item` / `blockquote` / `callout` / `code_block` / `table` / `hr`，以及纯函数无损补丁生成器：`toggleTaskItemPatch`、`insertBlockAfterPatch`、`deleteBlockPatch`、`duplicateBlockPatch`、`moveBlockPatch`、`convertBlockTypePatch`、`toggleInlineMarkPatch`、`editCodeBlockPatch`、`editTableCellPatch`、`addTableRowColPatch`）与 `EngineEditor.vue` 无损块渲染面（块悬停 `+`/`⋮⋮` 手柄、块菜单、拖拽落点指示线、`/` 斜杠菜单、选区 Bubble Menu、交互式任务/列表/Callout/代码块/表格块卡片）；补齐 Vitest 逐字节保真回归矩阵并重建 `dist/`。 |
| auto-jade | 在 `src/front/{app,editor_store}.at` 与 `scripts/regen-vue.mjs` 升级模式切换条文案为「源码 | 块级富文本 | 阅读」，扩展 `RichPatch` 宿主消费以支持原子多区间块移动补丁（如 `moveBlock` 交换两块字节区间）并保持跨模式单一撤销历史（一次 `Ctrl+Z` 整体撤销任何块插入/移动/转换/勾选）、零越界校验与 044 唯一保存门。 |
| auto-ui | 在 `crates/auto-ui-runtime/src/ui/autodown_editor/lossless.rs` 同步原生块级无损补丁数据结构与任务勾选/块移动/块转换校验并补齐 `plan059_` 单元测试。 |

## 3. 技术栈

`@autodown/engine` UTF-8 字节范围与 `LosslessRichModel`、CodeMirror 6 原子事务撤销栈、AutoUI 语义令牌与块级交互组件。

## 4. 需求分析与背景调查

2026-12-25 实勘：`auto-down` 已在 `EngineEditor.vue` 建成 10 类完整块级组件与 `SlashMenu`/`BubbleMenu`，但仅挂在会触发整文 `serialize()` 的旧路径上；PLAN-052 为保真启用 `losslessMode: true` 后，把非标题/非段落块全部降级为 `🔒 只读保护` 卡片，导致作者在富文本模式下无法使用列表、待办、Callout、代码块、表格、`/` 插块或块拖拽。本计划以无损字节补丁为桥梁，在不牺牲一丝保真度的前提下释放飞书/Notion 块级编辑体验。

## 5. 详细设计

### 界面设计图

![PLAN-059 飞书/Notion 风格块级无损富文本编辑器设计图](../attachments/designs/059-block-lossless-rich-editor.jpg)

### 核心块级无损操作规格

1. **块悬停手柄（`+` 与 `⋮⋮`）与块级菜单**
   - 鼠标悬停或键盘聚焦任意块时，左侧留白区柔和显现 `+`（在当前块下方插入新块 / 打开 `/` 菜单）与 `⋮⋮`（拖拽重排手柄 & 点击打开块操作菜单）。
   - **块操作菜单**：`转换为（正文 / H1 / H2 / H3 / 待办 / 无序列表 / 引用 / Callout / 代码块）`、`复制块副本`、`上移块`、`下移块`、`删除块`。
   - **块拖拽重排**：拖拽 `⋮⋮` 时实时显示蓝色落点指示线，释放后通过单笔原子 `SrcPatch`（最小包围区间替换）交换块字节切片，保持原换行符（LF/CRLF）与相邻空行，**未参与移动的其他块逐字节不变**，且一次 `Ctrl+Z` 完整撤销。
2. **`/` 斜杠命令面板（无损插块）**
   - 在空块或块内键入 `/`（或点击左侧 `+` 手柄）弹出分类命令面板，支持关键词/拼音首字母过滤与方向键/Enter 选择：标题 1–3、待办清单（`- [ ] `）、无序列表、有序列表、高亮提示块 Callout（`> [!NOTE]`）、代码块（带语言标签）、表格（2×2 起步）、引用块、分割线。
   - 选中后仅在当前字节区间插入最小规范块文本（尊重当前文档 LF/CRLF），不重排其余段落。
3. **选区浮动格式条（Bubble Menu）与格式快捷键**
   - 在可编辑块内选中文字后，选区上方弹出紧凑格式条：**加粗（`Ctrl+B`）**、**斜体（`Ctrl+I`）**、**删除线**、**行内代码（`` ` ``）**、**高亮（`==`）**、**链接（`Ctrl+K`）**；已有包裹时再次点击智能剥离标记，严格基于选中范围 UTF-8 字节区间生成单笔可撤销补丁。
4. **多类块级无损交互编辑（逐步替代 `🔒` 卡片）**
   - **任务清单与列表块**：复选框一键勾选（仅精确改写 `[ ]` ↔ `[x]` 单个字节，不动行内其他内容与双链）、列表项文字局部编辑、Enter 新增同级列表项。
   - **引用块与 Callout 提示块**：以飞书/Notion 风格的左色条卡片渲染（支持 `NOTE`/`TIP`/`WARNING`/`IMPORTANT` 图标色），块内文本可直接编辑，支持一键切换 Callout 类型。
   - **代码块**：显示顶部语言胶囊下拉（`rust` / `ts` / `js` / `python` / `bash` / `json` / `auto` 等）与一键复制按钮；改语言仅修改围栏首行语言标识字节区间，编辑代码正文仅修改围栏内部字节区间，不动围栏边界以外字节。
   - **表格块**：结构化网格渲染，点击单元格就地编辑（仅替换该单元格对应字节区间）、底部 `+ 行` / 右侧 `+ 列` 按钮按原表格字节范围追加行/列。
   - **未开放的极复杂/未知块**（如 raw HTML、复杂嵌套扩展）：继续诚实保留 `🔒` 安全只读保护与一键定位源码回退，绝不静默改写。

### 规范增量

- SD-01 · `docs/specs/editor-host-capabilities.md` · 新增 §1.14（飞书/Notion 块级无损富文本能力范围：手柄、`/` 斜杠、Bubble Menu、任务/列表/Callout/代码/表格块与跨模式单步撤销）。对应 AC-01、AC-02、AC-03。
- SD-02 · `docs/specs/editor-safety.md` · 新增 §11（多区间块移动/插入/转换补丁的字节不变式、LF/CRLF 保真与未支持块安全回退边界）。对应 AC-01、AC-02、AC-03。

## 6. 测试设计

**本计划仅测试本案新增块级无损能力，不跑全量 gate。** 在 `auto-down` 补齐 `lossless-block-ops.test.ts`，在 `auto-ui` 补齐 `plan059_` 单测，在 `auto-jade` `tests/default-editor/059/` 新增无头用例并通过 `node scripts/editor-check.mjs --plan 059` 运行（每案 `wallMs <= 10000 ms`）：

| 用例 | 输入及生产入口 | 断言与证据 |
| --- | --- | --- |
| V-01 → AC-01 | 在 `.md` 与 `.ad`（含 BOM、YAML frontmatter、CRLF、双链 `[[欢迎]]`、未编辑代码块）中执行任务勾选、列表编辑、Callout 改类型/文本、代码块换语言/编辑、表格改单元格与增行列。 | 断言每个操作仅改动对应 UTF-8 字节区间，YAML/BOM/CRLF/双链与未触碰块**逐字节恒等**，切换源码与保存重开 100% 一致。 |
| V-02 → AC-02 | 使用 `+` 手柄与 `/` 斜杠菜单插入 Callout/待办/代码块/表格，使用 `⋮⋮` 块菜单执行「转换为」/「复制块」/「上移下移」/拖拽重排/「删除块」，使用选区 Bubble Menu 加粗/斜体/行内代码/剥离。 | 断言块级 UI 实时生效、顺序与内容精确、一次 `Ctrl+Z` 整体撤销恢复至操作前逐字节一致、跨模式切回源码后撤销栈连续。 |
| V-03 → AC-03 | 在只读文档、过期修订、触碰剩余受保护块（raw HTML）或越界补丁时触发块操作；对 059 完整画布截图核验。 | 拒绝全部越界/过期/只读写入（零改写、零磁盘写）、保持安全回退提示；原生 `auto-ui-runtime` `plan059_` 单测与 `@autodown/engine` Vitest 全绿。 |

## 7. 验收标准

- AC-01（work，V-01）任务勾选、列表、引用/Callout、代码块、表格块均可无损局部编辑，未编辑字节（含 YAML/BOM/CRLF/双链）逐字节恒等。
- AC-02（work，V-02）块悬停 `+`/`⋮⋮` 手柄、块菜单/拖拽重排、`/` 斜杠菜单与选区 Bubble Menu 真实可用，每项块操作支持跨模式单步撤销。
- AC-03（work，V-03）越界/过期/只读/未支持块严格零改写并保持安全回退，双端（TS 引擎 + Rust 原生校验）一致。
- AC-04（review）独立复核 AC-01..AC-03、逐字节保真探针与视觉截图。
- AC-05（merge）归档版本与受审版本一致，不破坏 052/058 既有门禁。

## 8. 执行步骤

拟用分支 `plan-059-dev`，隔离工作树 `/home/zpm/autostack/.wt/jade-059/<repo>`，测试端口 `9597`/`5981`。

- [x] T-01（work · 核对前置 · V-01/AC-01）auto-down 扩充 `lossless-rich-patch.ts` 块级字节建模与无损补丁函数（任务/列表/引用/Callout/代码块/表格/块增删移转/行内格式），补齐双格式与 CRLF/BOM Vitest 测试并重建 `dist/`。
- [x] T-02（work · 依赖 T-01 · V-02/AC-02）auto-down `EngineEditor.vue` 与 auto-jade 接入块悬停 `+`/`⋮⋮` 手柄、块菜单与拖拽重排、`/` 斜杠命令面板、选区 Bubble Menu 与多类交互块渲染，打通跨模式单步撤销与 044 保存门。
- [x] T-03（work · 依赖 T-02 · V-03/AC-03）auto-ui `lossless.rs` 同步原生块级补丁校验与 `plan059_` 单测；auto-jade 补齐 `tests/default-editor/059/`、截图证据与 SD-01/SD-02。
- [x] T-04（review · 依赖 T-03 · AC-04）独立终审，复跑 `--plan 059`、引擎测试与逐字节对抗探针，出具 `docs/reviews/PLAN-059-review.md`。
- [x] T-05（merge · 依赖 T-04 · AC-05）复验无回归后 fast-forward 合入、归档并清理 `.wt/jade-059`。

## 9. 复审记录

- 2026-12-25 · `stage: new` · PLAN-059 r1 · `outcome: pass` · `next: work`。依据飞书/Notion 块级无损富文本路线编制，待 PLAN-058 合入后启动 T-01。
- 2026-12-25 · `stage: work` · PLAN-059 r1 · `outcome: execution_done` · `next: review`。完成 T-01..T-03：`auto-down` 块级无损引擎与 Feishu/Notion UI 卡片/手柄/斜杠/Bubble Menu（Vitest 16/16 + `pnpm build` 四项门禁全绿）、`auto-ui` `lossless.rs` 原生校验（`plan059_` 6/6 + `lossless` 16/16）、`auto-jade` 宿主接入「块级富文本」舒适画布与单步撤销（`--plan 059` 3/3 案 83/83 断言，`wallMs <= 4293ms`；`--plan 052` 回归 4/4 案 223/223 断言），留存 5 张明暗主题与浮层视觉截图于 `/home/zpm/autostack/plan-artifacts/plan-059/`，补齐 SD-01（`editor-host-capabilities.md` §1.14）与 SD-02（`editor-safety.md` §11）。
- 2026-12-25 · `stage: review` · PLAN-059 r1 · `review_scope: final` · `outcome: pass` · `next: merge`。独立终审绑定基线 `auto-down@ec81459`、`auto-ui@2fe93e53`（仅 `lossless.rs`）、`auto-jade@3ca9830`：复跑 `--plan 059` 3/3（83/83，`wallMs <= 4240 ms`）、`--plan 052` 4/4（223/223）、Vitest 16/16、`auto-ui-runtime` `plan059_`/`lossless` 16/16，独立通过 11 项引擎逐字节对抗探针与 6 项 Chromium 实机边界探针，核验 5 张视觉截图及 SD-01/SD-02 规范增量（零阻断发现，保留 3 项低风险观察 O-1..O-3）。详见 [PLAN-059 独立终审](../../reviews/PLAN-059-review.md)。
- 2026-12-25 · `stage: merge` · PLAN-059 r1 · `outcome: delivered` · `status: archived` · `current_step: 5` · `total_steps: 5`。已 fast-forward 合入三仓默认分支：`auto-down master` `ec81459`、`auto-ui master` `2fe93e53`、`auto-jade main` `3ff998b`（`--plan 059` 3/3 83/83 断言、`--plan 052` 4/4 223/223 断言、Vitest 16/16、`auto-ui-runtime` 16/16 全绿）；规范增量 SD-01（`docs/specs/editor-host-capabilities.md` §1.14）、SD-02（`docs/specs/editor-safety.md` §11）、`docs/ARCHITECTURE.md`、二期体验路线与 `060` 引用已同步更新；计划归档至 `docs/plans/archived/059-block-lossless-rich-editor.md`，`.wt/jade-059` 与临时产物已清理。评审报告见 [PLAN-059-review.md](../../reviews/PLAN-059-review.md)。

## 10. 待澄清事项

无待定产品决策；实时多人协同（CRDT）与云端块 ID 仍属远期范围，不纳入本计划。
