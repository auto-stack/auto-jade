---
plan_id: PLAN-056
status: archived
completion_kind: delivered
feature_name: 整理写作工作区、窄窗和专注模式
author: [codex]
created_at: 2026-12-22T08:14:58Z
updated_at: 2026-12-25T16:25:00Z
plan_revision: 2
current_step: 5
total_steps: 5
depends_on: [PLAN-050, PLAN-053, PLAN-055]
affects: [auto-jade, auto-down, auto-ui, auto-lang]
supersedes_spec_components:
  - docs/specs/editor-host-capabilities.md
  - docs/specs/theme-adoption.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-22-default-editor-roadmap.md#plan-056
---

# PLAN-056 · P2 · 整理写作工作区、窄窗和专注模式

## 0. 变更摘要

**auto-jade、auto-ui 牵头。** 单文件可以专注写作，工作区导航与当前文档工具互不挤占，窄窗仍能操作。

前置为 [050](050-standalone-open-and-save-as.md)、[053](053-outline-anchors-and-reading.md) 与 [055](055-local-version-history.md) 的交付回执（Wave 4 汇合全部左右面板、单文件起始页与专注/窄窗布局）。交付后按[路线表](../../analysis/2026-12-22-default-editor-roadmap.md#plan-056)移交。

## 1. 目标

将高频写作工具保持在手边。缩小窗口、切换侧栏和进入专注模式时不丢选区、文稿或重要提示。

## 2. 架构方案

`app.at` 管理窗口布局和焦点归还。左侧集中工作区导航，中间编辑或阅读，右侧只放当前文档工具。配置与用户文档和草稿隔离。

| 仓库 | 交付责任 |
| --- | --- |
| auto-jade | 在 `src/front/{app,find_panel,backlinks_panel,tags_panel,status_bar}.at` 与 053/055 面板组织左右栏、单文件起始页、专注和偏好重置。 |
| auto-down | 复用阅读视图和位置映射，核对容器尺寸改变不会重新生成或回写文档。 |
| auto-ui | 支持可收放面板、窄窗替代入口、键盘操作、焦点归还和缩放重排，保留控件身份。 |
| auto-lang | 核对响应式属性、条件显示及键绑定在双端生成后的实际效果。无缺陷则无需改生成器。 |

## 3. 技术栈

AutoUI 布局、主题令牌、键盘焦点、原生与 Vue 视口及偏好设置。文中路径以所属仓库为准。端别、版本和仓间路径按[设计约定](../../ARCHITECTURE.md#default-editor-design)核对。

## 4. 需求分析与背景调查

`app.at` 的文件树和右侧叠放面板依赖 `hidden md:flex`。旧路线 R-05b 延后。增加大纲和历史后，工作区查找和当前文档工具需要单独入口。

只改变布局与可操作性，保留 038 快开、049 文内搜索和已有命令。主题复用现有令牌，不编辑 `vendor/themes`。2026-12-25 实勘：`app.at` 现有左右栏仍依赖 `hidden md:flex`，新增大纲（053）与历史（055）后按本案收拢为左栏工作区导航 + 右栏当前文档工具 + 专注模式 + 640×480 临时抽屉。参见[评估实录](../../analysis/2026-12-22-default-editor-readiness.md)、[路线与基线](../../analysis/2026-12-22-default-editor-roadmap.md#plan-056)及[editor-host-capabilities](../../specs/editor-host-capabilities.md)、[theme-adoption](../../specs/theme-adoption.md)。已获用户授权按依赖顺序实施与交付。

## 5. 详细设计

### 界面设计图

![PLAN-056 三栏写作工作区、专注模式与 640×480 窄窗抽屉设计图](../attachments/designs/056-workspace-focus-and-narrow-layout.jpg)

单文件默认收起库导航。工作区左侧容纳树、工作区搜索、标签与回收站，右侧切换大纲、反链、历史。窄窗使用可关闭的临时面板，Escape 回编辑。专注模式隐藏工具仍显示文件名、未保存、冲突和恢复入口。记住栏宽与显隐，损坏或超出屏幕范围的配置回退到可用默认。布局变化不触发文档重建或写入。

**兼容与回退**　提供重置布局操作。配置迁移失败只丢失布局偏好，原文件、最近文档及草稿不变。

### 规范增量

- SD-01 · `docs/specs/editor-host-capabilities.md` · 增加独立文件和工作区布局、焦点及状态可见性约束。对应 AC-01、AC-02、AC-03。
- SD-02 · `docs/specs/theme-adoption.md` · 补充新面板在亮暗主题与缩放下的可用性边界。对应 AC-02。

交付时据实更新架构中的已支持范围与路线表本行，保留未验证限制。

## 6. 测试设计

**本系列在审核前和合并前只测试本计划新增或修复的能力。完整功能测试套件仅在 [PLAN-057 最终阶段 T-05](../057-final-regression-and-bugfix.md#final-suite) 执行。** 开发、复审、合并均不得调用全量 gate、完整 UI 矩阵或历次计划的累计回归。

沿用 041 已交付选择器。work 在 `tests/default-editor/056/` 新增本案清单和用例，执行 `node scripts/editor-check.mjs --plan 056` 仅跑无头项。另用 `node scripts/editor-check.mjs --plan 056 --desktop-only` 串行核验 V-01、V-02 的原生焦点、窗口缩放与遮挡。原生和 Vue 分别验证实际消费路径，相同后端与配置共享一次结果。所列验证均未执行。

| 用例 | 输入及生产入口 | 断言与证据 |
| --- | --- | --- |
| V-01 → AC-01 | 以单文件和工作区分别启动，从菜单与键盘打开左右工具，折叠、切页、进入专注再退出。 | 查面板归属、返回焦点、光标及实际输入目标。专注时触发冲突和草稿错误。 |
| V-02 → AC-02 | 在 640×480、1100×750、1440×900 逻辑窗口与亮暗主题下验证栏位，另测 150% 缩放。 | 记录可见区域、可点击操作和键盘焦点，窄窗能打开并关闭面板。原文与选区不变。 |
| V-03 → AC-03 | 调整栏宽后重启，再装入过大和损坏配置，执行重置。 | 检查恢复值、默认值和文档目录写入清单。核对旧文稿和恢复记录。 |

work 记录命令、候选提交、环境、期望与实测值、原始证据路径和未覆盖项。review 独立核对实际消费路径和正反例，merge 核对提交与证据归属。漏测、跳过或零断言不得记为通过。

## 7. 验收标准

- AC-01（work，V-01）入口可达，危险提示未被隐藏，不会错投按键。
- AC-02（work，V-02）正文及必要操作不被永久遮挡，无无法关闭的面板。
- AC-03（work，V-03）偏好可恢复和重置，文稿与草稿无额外写入。
- AC-04（review）独立核验 AC-01、AC-02、AC-03，缺陷有可重放输入、实际差异及关闭依据。
- AC-05（merge）归档版本与受审版本一致，规范、仓间依赖、证据链接及剩余限制可追溯。

## 8. 执行步骤

拟用分支 `plan-056-dev`，按实际改动仓使用 `/home/zpm/autostack/.wt/jade-056/<repo>`（Wave 4，待 050/053/055 均合入后实施）。开工登记真实基点、上游版本和工作树，评审复用同树。

- [x] T-01（work · 核对前置 · V-01/AC-01）auto-jade 组织 `app.at` 左右面板和专注模式，auto-ui 补焦点归还和状态可见性。
- [x] T-02（work · 依赖 T-01 · V-02/AC-02）auto-ui、auto-down、auto-lang 核对缩放和窄窗条件布局，加入可操作性断言。
- [x] T-03（work · 依赖 T-02 · V-03/AC-03）auto-jade 加入独立布局偏好与恢复默认，验证重启和损坏输入。
- [x] T-04（review · 依赖 T-03 · AC-04）按 §6 复核本案验收，记录独立结论。修复返回对应 work 步骤，失效证据重取。
- [x] T-05（merge · 依赖 T-04 · AC-05）核对实际合入版本，沉淀 §5 规范、更新路线与归档引用，记录关闭回执。

## 9. 复审记录

- 2026-12-25 · `stage: merge` · PLAN-056 r2 · `outcome: delivered` · `status: archived` · `current_step: 5` · `total_steps: 5`。受审提交与默认分支最新基线严格快进一致，已 fast-forward 合入 `auto-ui master` `9f801b1e` 与 `auto-jade main` `8798be8`（`auto-down` 零源码改动）；规范增量 SD-01（`docs/specs/editor-host-capabilities.md` §1.12）、SD-02（`docs/specs/theme-adoption.md`）、`docs/ARCHITECTURE.md` 与路线表已同步更新；计划归档至 `docs/plans/archived/056-writing-workspace-layout.md`，`.wt/jade-056` 与临时构建产物已清理。评审报告见 [PLAN-056-review.md](../../reviews/PLAN-056-review.md)。
- 2026-12-25 · `stage: review` · `review_scope: final` · PLAN-056 r2 · `outcome: pass` · `next: merge`（AC-01..AC-04 独立终审通过，置 `status: reviewed`、`current_step: 4`；详报见 [PLAN-056-review.md](../../reviews/PLAN-056-review.md)）。
  - **受审基线**：`auto-jade` `plan-056-dev` 实现提交 `527e87d`（基点 `b29344c`）；`auto-ui` `plan-056-dev` 实现提交 `9f801b1e`（基点 `b607706d`）；`auto-down` `99b994b`、`auto-lang` `b10a78911f` 零改动；`vendor/themes` 与 legacy `specs.json` 零修改。
  - **本审亲测**：`editor-check.mjs --plan 056` 4/4 PASS（129/129 断言，`v01` 4150 ms / `v02` 1323 ms / `v03` 2434 ms / `v04` 984 ms，均 < 5 s）；直跑 `auto-ui-runtime` `plan056_` 单测 4/4 PASS（0.65 s）；5 张视觉截图对照设计图核验通过；4 组独立对抗探针 138/138 PASS（快捷键单触发与焦点直达、窄窗抽屉三种关闭后直接键入、专注/窄窗叠加 `Ctrl+F`/`Ctrl+P` 的 `Escape` 优先级、052/053/043 模式可达、窄窗不污染偏好磁盘及 11 类损坏/边界 JSON 后端实测）；SD-01/SD-02 规范增量核对成立；无阻断缺陷（3 项低优先级观察与无头 `--desktop-only` 限制已如实记录于评审报告）。
- 2026-12-25 · `stage: work` · PLAN-056 r2 · `outcome: pass` · `next: review`（T-01..T-03 / AC-01..AC-03 完成，置 `execution_done`、`current_step: 3`）。
  - **工作树与分支**：`/home/zpm/autostack/.wt/jade-056/`；`auto-jade` 分支 `plan-056-dev`（基点 `b29344c`，含本回执提交）；`auto-ui` 分支 `plan-056-dev`（基点 `b607706d` → 候选提交 `9f801b1e`）；`auto-down` 分支 `plan-056-dev`（基点 `99b994b`，零源码改动，已构建并核验 `@autodown/engine` dist 新鲜度 `assert-dist-fresh` ok）；`auto-lang` 只读核对无缺陷零改动。
  - **核心交付**：
    - T-01（V-01/AC-01）：`app.at`/`editor_store.at`/`status_bar.at` 按设计图分离左栏「工作区导航」（`文件树 / 搜索 / 标签 / 回收站`）与右栏「当前文档工具」（`大纲 / 反链 / 历史`）；独立单文件启动默认收起左侧导航且零 `.auto-jade/` 污染；新增专注模式（`Ctrl+Shift+J` / `F11` / 顶栏与视图菜单，居中编辑、隐藏非必要工具条，恒保留当前文件名、未保存脏标、草稿保护异常横幅、待恢复草稿入口与 PLAN-044 外部冲突对话框）；关闭侧栏/抽屉与退出专注经 `code_editor_focus`（含 rAF 兜底）归还键盘焦点至活动编辑器；保留 038 快开（`Ctrl+P`）、049 文内查找（`Ctrl+F`/`Ctrl+H`）及既有命令。
    - T-02（V-02/AC-02）：移除 `hidden md:flex`，在 `auto-ui-runtime::ui::workspace_layout` 与 Vue `vm-natives.ts` 实现 `1440×900`（wide）/ `1100×750`（compact）/ `640×480`（narrow）及 150% 缩放逻辑宽度断点与栏宽夹取；窄窗以带遮罩、`×` 关闭钮和 `Esc 返回编辑` 的临时滑出抽屉呈现，阻止 `mousedown` 折叠 CodeMirror 选区；新增视图菜单浅/暗主题切换且零改动 `vendor/themes`；实测缩放/切栏/抽屉/主题切换零文档重写、零修订递增、零磁盘写入且完整保留反向选区方向。
    - T-03（V-03/AC-03）：新增独立后端偏好模块 `src/back/layout_prefs.at` 与 `/api/layout_prefs_{get,set,reset}`，仅持久化至 `<user_data_dir>/layout-prefs.json`（缺失纯读零建文件，临时窄窗抽屉不落盘）；越界/负数栏宽（`99999`/`-500`）与损坏/截断 JSON 安全回退默认并输出诊断；视图菜单「重置布局」立即恢复默认且零文档/草稿/最近清单写入。
    - 规范增量：已更新 `docs/specs/editor-host-capabilities.md`（§1.12，SD-01）与 `docs/specs/theme-adoption.md`（SD-02）。
  - **验证命令与实测结果**（`PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_JADE_056_PORT=9567 AUTO_JADE_056_FRONT_PORT=5681 node scripts/editor-check.mjs --plan 056`）：**4/4 用例全部通过，129/129 断言，全部单案耗时 < 5s**：
    - `056-v01-workspace-focus-vue`：37/37 PASS（4135 ms）
    - `056-v02-narrow-theme-zoom-vue`：33/33 PASS（1292 ms）
    - `056-v03-prefs-fallback-reset`：54/54 PASS（2467 ms）
    - `056-v04-native-layout-unit`（`auto-ui-runtime` 4 项 `plan056_*` 原生单测）：5/5 PASS（990 ms）
  - **原始证据与截图归档**（`/home/zpm/autostack/plan-artifacts/plan-056/`）：
    - 原始 JSON 结果：`056-v01-workspace-focus-vue.json`、`056-v02-narrow-theme-zoom-vue.json`、`056-v03-prefs-fallback-reset.json`、`056-v04-native-layout-unit.json`
    - 视觉截图：`v01-three-column-1440x900.png`、`v01-focus-mode-danger-visible.png`、`v02-narrow-640x480-drawer.png`、`v02-light-theme-1440x900.png`、`v02-zoom-150pct.png`
  - **未覆盖项与待办门禁（如实声明）**：本轮在无头环境完成原生内核布局/焦点单测、编译后端 HTTP 与无头 Chromium 全流程验证；`node scripts/editor-check.mjs --plan 056 --desktop-only` 涉及的原生 AV（Iced）真实物理桌面窗口渲染、真机快捷键、物理 DPI 150% 缩放与窗口拖拽遮挡未在无头环境执行，不以无头证据外推，留待真机桌面验收与 T-04 review / T-05 merge 门禁。
- 2026-12-25 · `stage: new` · PLAN-056 r2 · `outcome: pass` · `next: work`。扫描更新至 P0 交付后基线，明确 `depends_on: [PLAN-050, PLAN-053, PLAN-055]`（Wave 4），补充界面设计图 `attachments/designs/056-workspace-focus-and-narrow-layout.jpg`。
- 2026-12-22 · `stage: new` · PLAN-056 r1 · `outcome: pass` · `next: work`。仅完成计划编制。待 [055](055-local-version-history.md) 交付后从 T-01 开始。开发、独立复审与合并均待执行。

## 10. 待澄清事项

无待定产品决策。若实际平台能力与上述约定不符，由牵头仓记录最小复现与解锁条件，保留未验状态。
