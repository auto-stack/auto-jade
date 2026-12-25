---
plan_id: PLAN-058
status: archived
completion_kind: delivered
feature_name: 现代写作壳重塑与界面优雅度抛光
author: [codex]
created_at: 2026-12-25T17:58:00Z
updated_at: 2026-12-25T18:40:00Z
plan_revision: 1
current_step: 5
total_steps: 5
depends_on: [PLAN-056, PLAN-057]
affects: [auto-jade, auto-ui]
supersedes_spec_components:
  - docs/specs/editor-host-capabilities.md
  - docs/specs/theme-adoption.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-25-obsidian-feishu-notion-experience-roadmap.md#plan-058
---

# PLAN-058 · P1 · 现代写作壳重塑与界面优雅度抛光

## 0. 变更摘要

**auto-jade、auto-ui 牵头。** 消除原型工具感，以极简左侧图标栏（Ribbon）+ 融合顶栏、**1px 可拖拽分割线（Drag Sash）**、文件树/标签页**右键上下文菜单**与拖拽移动、**作家态状态栏（字数/字符数/阅读时长/行:列）**及**舒适阅读行宽（720px 居中）+ 排版偏好设置**重塑写作界面优雅度，同时 100% 保持 041–057 全部数据安全与无头测试契约。

前置为 [056](056-writing-workspace-layout.md) 与 [057](057-final-regression-and-bugfix.md) 的交付回执。交付后按[二期体验路线](../../analysis/2026-12-25-obsidian-feishu-notion-experience-roadmap.md#plan-058)移交至 PLAN-059。

## 1. 目标

让 AutoJade 在打开的第一眼即呈现 Obsidian + 飞书文档级别的现代克制美学：更少的视觉噪音、更流畅的拖拽与右键微交互、对作者真正有用的字数/行:列与舒适阅读行宽，以及完全统一的图标与缓动过渡。

## 2. 架构方案

在不改动 `vendor/themes`、不破坏 041–057 既有快捷键/数据安全门/测试锚点的前提下，对写作外壳做四项高感知抛光：

| 仓库 | 交付责任 |
| --- | --- |
| auto-jade | 在 `src/front/{app,editor_store,status_bar}.at`、`src/back/layout_prefs.at` 与 `scripts/regen-vue.mjs` 实现：极简左侧图标 Ribbon 与融合顶栏减噪、1px 可拖拽分割线（移除 `- 240px +` 机械按钮，保留程序化步进 API 兼容 056）、文件树与标签页右键上下文菜单、文件树拖拽移动触发 047 安全迁移、作家态状态栏（实时中英文字数/字符数/阅读时长/行:列，隐去默认态工程调试词）、舒适行宽居中（`720px` 可开关）与排版设置弹层（字号 `14–20px`、行高 `1.5–2.0`、字体族并持久化至独立 `layout-prefs.json`），以及统一 Lucide 图标与 CSS 缓动过渡。 |
| auto-ui | 在 `crates/auto-ui-tools/src/vue.rs` 补齐光标 `行:列` 实时回调桥（`codeEditorCursorPos` / `onCursorChange`）与编辑区排版 CSS 变量桥，按需同步原生 `workspace_layout.rs` 排版偏好校验与夹取规则及 `plan058_` 单元测试。 |

## 3. 技术栈

AutoUI 语义主题令牌（零改 `vendor/themes`）、Lucide 统一图标、CodeMirror 6 光标位置监听、Pointer Events 拖拽分割线、独立 `layout-prefs.json` 偏好持久化。

## 4. 需求分析与背景调查

2026-12-25 实勘发现现行界面四类核心视觉与交互短板：
1. **顶部 Chrome 堆叠过重**：`app.at:2374-2470` 同时堆叠 `menubar` + 3 个带边框文字按钮（`☰ 工作区`、`文档工具`、`专注模式`）+ `toolbar`，下方再叠标签栏 + 模式条，垂直占用大且缺乏呼吸感。
2. **机械调宽与缺失右键**：`app.at:2514-2532` 使用 `- 240px +` 按钮调宽；文件树与标签页无右键菜单，新建/重命名/移动/删除/固定/关闭其他标签等高频动作均藏于顶部菜单。
3. **工程调试词外露**：`status_bar.at:28-90` 常驻显示 `修订 #N`、`单一撤销历史`、`docs: N`、`AutoJade`，却缺失作者最关心的**字数、预计阅读时长与行:列**；文件树顶部保留 `EXPLORER` / `ready` 原始状态行。
4. **排版与微交互不足**：编辑区与阅读区占满全宽无 `720px` 居中阅读行宽开关，无字号/行高/字体调节，侧栏/抽屉/弹层切换无平滑过渡，Unicode 符号（`☰`/`×`/`-`/`+`）与 Lucide 图标混用。

## 5. 详细设计

### 界面设计图

![PLAN-058 现代写作壳、极简 Ribbon、1px 拖拽分割线、右键菜单与排版设置设计图](../attachments/designs/058-modern-writing-shell-and-polish.jpg)

### 核心交互规格

1. **极简左侧图标 Ribbon（40px）与融合顶栏减噪**
   - 宽/中视口在最左侧提供 40px 极简图标条（Ribbon）：文件树、全文搜索、标签、回收站、快速打开（`Ctrl+P`）、今日笔记、排版设置、浅/暗主题切换；当前激活工作区面板以左侧 2px `primary` 指示条标示，再次点击折叠左栏。
   - 顶栏收拢为紧凑单行（36px）：左侧保留精简菜单入口（文件/编辑/视图/帮助，确保 041–057 全部菜单命令 100% 可达），右侧改为简洁无冗余边框的 Lucide 图标+轻文字操作（工作区、文档工具、排版、专注模式），移除冗余 Unicode `☰` 符号。
   - 文件树顶部去除 `EXPLORER` 与 `ready` 原始调试字样，仅显示清晰的工作区名称 + 紧凑图标按钮（新建文档、新建目录、折叠全部）。
2. **1px 可拖拽分割线（Drag Sash）**
   - 移除左右侧栏内联区域的 `- 240px +` 机械调节条，改为左右侧栏与中间画布之间的 **4px 命中区 / 1px 视觉线**（`.jade-sash-left` / `.jade-sash-right`），悬停与拖拽时以 `bg-primary/60` 高亮，实时更新 `left_width` / `right_width`（按 `180–420px` 与视口安全下限夹取），松手后一次性持久化至 `layout-prefs.json`（零文档/草稿写盘）。
   - 保留 `ActLeftWidthStep` / `ActRightWidthStep` 内部动作供键盘/辅助与兼容调用。
3. **文件树与标签页右键上下文菜单**
   - **文件树节点右键**（`.jade-ctx-menu`）：在指针位置弹出带柔和阴影与边界避让的上下文菜单——文档项提供「打开」「重命名 (F2)」「移动到目录…」「复制相对路径」「移入回收站」；目录项提供「在此新建文档」「新建子目录」「重命名目录…」「移动目录…」「删除目录…」。
   - **标签页右键**：提供「关闭」「关闭其他标签」「关闭右侧标签」「复制相对路径」「定位到文件树」。
   - 全部危险/变更项严格复用 PLAN-047 安全生命周期预检（绝不绕过影响预览与冲突检查），点击外部或按 `Escape` 关闭并归还编辑器焦点。
4. **作家态状态栏（去工程化）**
   - 移除常驻的 `修订 #N`、`单一撤销历史`、`AutoJade` 等开发调试词（保留开发者 Console 切换按钮与安全状态提示：未保存脏标、冲突、草稿异常/恢复、只读原因）。
   - 常驻显示作者关心的实时指标：**字数（中文字 + 英文词精确统计）· 字符数 · 约 N 分钟阅读**、**实时 `行 L, 列 C`**（由 CodeMirror 6 光标位置回调实时驱动）、**文档格式（`.ad` / `.md`）与 `UTF-8`**、当前模式标签（源码 / 块级富文本 / 阅读 / 预览）。
5. **舒适阅读行宽（720px 居中）与排版设置弹层**
   - 新增「排版设置」弹层（Ribbon / 视图菜单 / 顶栏入口）：
     - **舒适阅读行宽（Readable Line Length）**：默认开启（居中 `max-width: 720px`，自动留白呼吸感），可一键切换为「铺满宽度」。
     - **字号**：`14px` / `15px` / `16px`（默认）/ `18px` / `20px`。
     - **行高**：`1.5` / `1.65` / `1.75`（默认）/ `1.9`。
     - **字体**：系统无衬线 / 衬线阅读 / 等宽源码。
   - 所有排版项持久化于独立 `<user_data_dir>/layout-prefs.json`（缺失/损坏/越界安全夹取回退默认值，与 `重置布局` 协同，零文档与草稿写入），同步作用于源码/块级富文本/阅读模式画布且不触发文档修订递增。
6. **图标统一与柔和动效**
   - 全界面按钮与面板关闭/展开/切换统一使用 Lucide 图标与语义主题令牌（零改 `vendor/themes`）；为侧栏、抽屉、右键菜单、排版弹层与按钮悬停增加克制的 `150ms ease` 过渡动效与柔和阴影，不阻塞无头测试与低帧设备。

### 规范增量

- SD-01 · `docs/specs/editor-host-capabilities.md` · 新增 §1.13（极简 Ribbon、1px 拖拽分割线、文件树/标签右键菜单、实时光标行:列与字数统计、舒适行宽与排版偏好契约）。对应 AC-01、AC-02、AC-03。
- SD-02 · `docs/specs/theme-adoption.md` · 补充 Ribbon、右键菜单、排版弹层、拖拽分割线与作家态状态栏在亮暗双主题下的语义令牌约束（零改 `vendor/themes`）。对应 AC-01、AC-02。

## 6. 测试设计

**本计划仅测试本案新增与抛光的能力，不跑全量 gate。** 在 `tests/default-editor/058/` 新增清单与无头用例，通过 `node scripts/editor-check.mjs --plan 058` 执行（每案 `wallMs <= 10000 ms`）：

| 用例 | 输入及生产入口 | 断言与证据 |
| --- | --- | --- |
| V-01 → AC-01 | 启动工作区与单文件，核验左侧 Ribbon、融合顶栏、无 `- 240px +` 机械条与无 `修订 #`/`单一撤销历史`/`ready` 调试词；拖动 `.jade-sash-left`/`.jade-sash-right` 改宽并重启验证持久化与夹取；检查亮暗双主题截图。 | Ribbon 切换/折叠正确、拖拽分割线精确更新并持久化栏宽、零文档/草稿写入、亮暗主题清晰可读（留存截图证据）。 |
| V-02 → AC-02 | 在文件树文档/目录行与标签页触发真实右键上下文菜单，执行复制相对路径、重命名（接入 047 预检）、关闭其他标签及 `Escape` 关闭回归编辑器焦点。 | 上下文菜单位置不越出视口、所有操作直达既有安全链路、关闭后直接键入落入编辑器、无选区丢失。 |
| V-03 → AC-03 | 输入中英文混合文本并移动光标，核验状态栏实时字数/阅读时长与 `行 L, 列 C`；切换舒适阅读行宽（720px 居中 ↔ 铺满）、字号/行高/字体，重载验证偏好持久化与损坏配置回退默认，确认文档修订与字节零变化。 | 字数与行:列随输入/光标准确更新；720px 居中容器实测宽度受限且排版偏好重启保留、损坏配置安全回退、零文档/草稿写入；`auto-ui-runtime` `plan058_` 单元测试全绿。 |

## 7. 验收标准

- AC-01（work，V-01）极简 Ribbon、融合顶栏、1px 拖拽分割线与亮暗主题抛光落地，无机械调宽按钮与调试词外露。
- AC-02（work，V-02）文件树与标签页右键上下文菜单可达且严格走安全生命周期门控，`Escape` 归还编辑器焦点。
- AC-03（work，V-03）作家态状态栏实时显示字数/阅读时长/行:列，舒适阅读行宽与排版偏好独立持久化且损坏安全回退，零文档写入与零修订变化。
- AC-04（review）独立复核 AC-01..AC-03 与视觉截图、边界探针及规范增量。
- AC-05（merge）归档版本与受审版本一致，不破坏 056/057 既有无头门禁。

## 8. 执行步骤

拟用分支 `plan-058-dev`，隔离工作树 `/home/zpm/autostack/.wt/jade-058/<repo>`，测试端口 `9587`/`5881`。

- [x] T-01（work · 核对前置 · V-01/AC-01）auto-jade 重塑极简左侧 Ribbon、融合顶栏与 1px 拖拽分割线（移除 `- 240px +` 与树头调试词），统一 Lucide 图标与柔和过渡动效。
- [x] T-02（work · 依赖 T-01 · V-02/AC-02）auto-jade 实现文件树与标签页右键上下文菜单（接入 047 安全门与焦点归还；已修复 F-01 非活动文件右键重命名现名/入链预览与 O-1 脏页焦点守卫）。
- [x] T-03（work · 依赖 T-02 · V-03/AC-03）auto-ui + auto-jade 实现实时 `行:列` 光标桥、作家态状态栏（字数/字符数/阅读时长）、720px 舒适阅读行宽与排版设置弹层及独立持久化/回退，补齐 `tests/default-editor/058/` 与 SD-01/SD-02（已修复 F-02 UTF-16 代理对统计与 F-03 `056-v03` Sash 调宽兼容）。
- [x] T-04（review · 依赖 T-03 · AC-04）独立终审，复跑 `--plan 058`、截图核验与边界探针，出具 `docs/reviews/PLAN-058-review.md`。
- [x] T-05（merge · 依赖 T-04 · AC-05）复验无回归后 fast-forward 合入、归档并清理 `.wt/jade-058`。

## 9. 复审记录

- 2026-12-25 · `stage: new` · PLAN-058 r1 · `outcome: pass` · `next: work`。依据二期体验路线编制，待嵌入设计图后启动 T-01。
- 2026-12-25 · `stage: work` · PLAN-058 r1 · `outcome: execution_done` · `next: review`。
  - 工作树与提交：`/home/zpm/autostack/.wt/jade-058/`；`auto-ui` 分支 `plan-058-dev`（基线 `14f3b636`，提交 `31cb8f9b`，仅改动 `crates/auto-ui-runtime/src/ui/workspace_layout.rs` 与 `crates/auto-ui-tools/src/vue.rs`）；`auto-jade` 分支 `plan-058-dev`（基线 `a9e0cb8`，提交见本提交，零改 `vendor/themes`）；只读依赖 `auto-down@99b994b`（`@autodown/engine` dist 印记 `9e9692a8f9552245`）。
  - 交付覆盖：T-01..T-03 / AC-01..AC-03、SD-01（`docs/specs/editor-host-capabilities.md` §1.13）、SD-02（`docs/specs/theme-adoption.md`）。
  - 预构建与验证命令：`PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_JADE_058_PORT=9587 AUTO_JADE_058_FRONT_PORT=5881 node scripts/editor-check.mjs --plan 058` → **4/4 case(s) passed，105/105 断言全绿**（全部 `wallMs <= 10000 ms`）：
    - `058-v01-ribbon-topbar-sash-vue`：34/34 断言，`4007 ms`（40px Ribbon、单行融合顶栏、无 `- 240px +` 与 `EXPLORER`/`ready`/`修订 #`/`单一撤销历史`、1px 左右拖拽分割线实时调宽 + 松手持久化 + 重启保留 + 零文档/草稿写盘、亮暗双主题无暗色孤岛）。
    - `058-v02-context-menus-vue`：28/28 断言，`2769 ms`（文件树文件/目录行与标签页右键上下文菜单、视口边界避让、复制相对路径、接入 PLAN-047 重命名/删除/新建安全门、定位到文件树、关闭右侧/其他标签、`Escape` 归还编辑器焦点并保留选区）。
    - `058-v03-status-bar-typography-vue`：39/39 断言，`1323 ms`（实时中英文字数/字符数/阅读时长与 CodeMirror 6 `行 L, 列 C`、720px 舒适行宽居中与铺满切换、排版弹层 14–20px / 1.5–1.9 / sans·serif·mono 实时生效且零文档/修订/草稿写入、重启保留、越界/损坏值安全回退默认及重置布局）。
    - `058-v04-native-unit`：4/4 断言，`8 ms`（`auto-ui-runtime` `plan058_*` 3 项单元测试全绿，另 `plan056_*` 全部保持通过）。
  - 视觉截图实证（已人工逐张核验）：`/home/zpm/autostack/plan-artifacts/plan-058/{v01-dark-1440x900-ribbon-sash.png,v01-light-1440x900.png,v02-context-menu-file-tree.png,v03-typography-popover-1440x900.png}`。
  - 待办门禁：T-04 独立终审、T-05 归档合入，以及原生 AV 桌面实机拖拽与物理 DPI 渲染（`--desktop-only`）。
- 2026-12-25 · `stage: review` · PLAN-058 r1 · `review_scope: final` · `outcome: needs_fix` · `next: work`。
  - 受审基线：`auto-jade@0a09ad39`（分支 `plan-058-dev`，基线 `a9e0cb8`）、`auto-ui@31cb8f9b`（分支 `plan-058-dev`，基线 `14f3b636`，仅改动 `workspace_layout.rs` 与 `vue.rs`）。
  - 复跑结果：`--plan 058` 4/4 PASS（105/105 断言，均 ≤ 10s）、`auto-ui-runtime` `plan058_`/`plan056_` 7/7 PASS（0.74s）、4 张截图视觉核验通过、AC-01 与 SD-01/SD-02 达标。
  - 阻断发现（重开 T-02/T-03，详见 [PLAN-058-review.md](../reviews/PLAN-058-review.md)）：`F-01`（AC-02：非活动文件右键「重命名」弹窗错显活动页现名与入链影响预览，且 `RenameGo` 成功未清 `rename_target`）、`F-02`（AC-03：`status_bar.at` 按 UTF-16 切片导致 Emoji 代理对双倍计数）、`F-03`（§0/AC-05：`tests/default-editor/056/v03-prefs-fallback-reset.test.mjs:158` 仍点击已删 `.jade-left-w-inc`）。
- 2026-12-25 · `stage: work`（repair cycle 1）· PLAN-058 r1 · `outcome: execution_done` · `next: review`。
  - 工作树与基线：`/home/zpm/autostack/.wt/jade-058/auto-jade`（分支 `plan-058-dev`，基于审回 `4a15f53`，`auto-ui@31cb8f9b` 零变更、`vendor/themes` 零变更）。
  - 修复清单：
    - `F-01`（`src/front/app.at`）：新增 `rename_effective_path` / `rename_current_title` 与 `rename_display_title`；重命名弹窗现名与 `.rename_preview` 优先消费 `.rename_target`，`.RenameGo` 成功后清零 `.rename_target = ""`；`v02` 新增非活动文件右键重命名回归断言。
    - `F-02`（`src/front/status_bar.at`）：`status_writer_metrics` 识别 UTF-16 高低代理对（`0xD800..0xDBFF` + `0xDC00..0xDFFF`），Emoji/象形符按单个非空白字符计且不膨胀字数（CJK 扩展区 `0xD840..0xD87F` 仍计 1 字 1 字符），跳过 `U+FE0F`/`U+200D`；`v03` 新增空文档、YAML frontmatter 与 `'你好 😀 world 🎉' → '3 字 · 9 字符 · 约 1 分钟阅读'` 回归断言。
    - `F-03`（`tests/default-editor/056/v03-prefs-fallback-reset.test.mjs`）：将已移除的 `.jade-left-w-inc` 点击迁移为真实 `.jade-sash-left` `+24px` 拖拽调宽（`240 → 264px`）。
    - `O-1`（`src/front/app.at`）：`CtxTabCloseOthers` 与 `CtxTabCloseRight` 仅在 `!.store.confirm_open` 时调用 `store.FocusReturn()`。
  - 修复后验证（全部 `wallMs <= 10000 ms`）：
    - `AUTO_JADE_058_PORT=9587 AUTO_JADE_058_FRONT_PORT=5881 node scripts/editor-check.mjs --plan 058` → **4/4 PASS（112/112 断言）**：`v01` 34/34（`4133 ms`）、`v02` 32/32（`3249 ms`）、`v03` 42/42（`1544 ms`）、`v04` 4/4（`8 ms`）。
    - `AUTO_JADE_056_PORT=9588 AUTO_JADE_056_FRONT_PORT=5882 node scripts/editor-check.mjs --plan 056` → **4/4 PASS（129/129 断言）**：`v01` 37/37（`4264 ms`）、`v02` 33/33（`1286 ms`）、`v03` 54/54（`2548 ms`）、`v04` 5/5（`672 ms`）。
  - 待办门禁：T-04 聚焦复审、T-05 归档合入、原生 AV `--desktop-only`。
- 2026-12-25 · `stage: review`（Round 2）· PLAN-058 r1 · `review_scope: final` · `outcome: pass` · `next: merge`。
  - 受审基线：`auto-jade@048dfcb3`（分支 `plan-058-dev`，基线 `a9e0cb8`）、`auto-ui@31cb8f9b`（分支 `plan-058-dev`，基线 `14f3b636`，仅改动 `workspace_layout.rs` 与 `vue.rs`）；零改 `vendor/themes` 与 legacy `specs.json`。
  - 闭环复验：`F-01`、`F-02`、`F-03` 与 `O-1` 全部核实闭环；`--plan 058` 4/4 PASS（112/112 断言，`4483/3467/1694/8 ms`）、`--plan 056` 4/4 PASS（129/129 断言，`5314/1533/3951/701 ms`）、独立反例探针 0 失败、SD-01/SD-02 冻结一致。详见 [PLAN-058-review.md](../reviews/PLAN-058-review.md)。
  - 待办门禁：T-05（merge）归档合入并清理 `.wt/jade-058`；原生 AV `--desktop-only` 如实留待真机桌面验收。
- 2026-12-25 · `stage: merge` · PLAN-058 r1 · `outcome: delivered` · `status: archived` · `current_step: 5` · `total_steps: 5`。已无冲突变基并 fast-forward 合入 `auto-ui master` `31cb8f9b` 与 `auto-jade main` `72216b5`（`--plan 058` 4/4 112/112 断言、`--plan 056` 4/4 129/129 断言双绿）；规范增量 SD-01（`docs/specs/editor-host-capabilities.md` §1.13）、SD-02（`docs/specs/theme-adoption.md`）、`docs/ARCHITECTURE.md` 与二期体验路线已同步更新；计划归档至 `docs/plans/archived/058-writing-shell-and-ui-polish.md`，`.wt/jade-058` 与临时构建产物已清理。评审报告见 [PLAN-058-review.md](../../reviews/PLAN-058-review.md)。

## 10. 待澄清事项

无待定产品决策；原生 AV 桌面实机拖拽与物理 DPI 渲染（`--desktop-only`）继续如实单独记账。
