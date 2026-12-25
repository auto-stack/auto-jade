# PLAN-058 独立终审（T-04 · AC-04）

- plan_id: PLAN-058 · plan_revision: 1 · feature_name: 现代写作壳重塑与界面优雅度抛光
- review_scope: **final**
- verdict: **`needs_fix`**（AC-01 与 4 张视觉截图、亮暗双主题语义对比、`auto-ui` 极简变更范围、原生内核 `plan058_`/`plan056_` 单测与规范增量 SD-01/SD-02 均已独立验证通过；但本审通过代码审读与独立对抗探针复现 **3 项可复现阻断发现**：F-01 非活动文件右键「重命名」弹窗错显活动页现名与错误入链影响预览（违反 AC-02 / PLAN-047 诚实预览契约）、F-02 作家态状态栏字数/字符统计按 UTF-16 码元切片导致 Emoji 代理对被双倍计数（违反 AC-03 精确统计契约）、F-03 移除 `.jade-left-w-inc` 后既有 `tests/default-editor/056/v03-prefs-fallback-reset.test.mjs:158` 仍点击已删选择器将阻断 056 无头门禁（违反 §0 / AC-05 不破坏 056/057 契约）。修复后重跑受影响用例并复审即可转 `pass`。）
- 审阅日期：2026-12-25
- reviewed_commit：
  - `auto-jade`：**`0a09ad39b8ea83dc96f6c155a4cac31325b11793`**（分支 `plan-058-dev`，基点 `a9e0cb8`）
  - `auto-ui`：**`31cb8f9b242f33501f3e807bb67c173d6b58c5ed`**（分支 `plan-058-dev`，基点 `14f3b636`；已核实仅改动 `crates/auto-ui-runtime/src/ui/workspace_layout.rs` 与 `crates/auto-ui-tools/src/vue.rs` 两文件）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与 work 会话分离），严格遵守 review 阶段不改实现代码、不执行合入纪律；仅提交本评审文档与计划状态/§9 复审回执（documentation-only 提交，保持上述 `reviewed_commit` 不变）。
- 本会话亲测（非复用）：
  - **跨仓 diff 全量审读**：`auto-ui`（`14f3b636..31cb8f9b`，2 文件 +230/-10 行）与 `auto-jade`（`a9e0cb8..0a09ad39`，19 文件 +2672/-225 行），核实 `vendor/themes` 与 legacy `specs.json` 零修改。
  - **无头选择器实跑**：`PATH="/usr/lib/chatgpt/resources:$PATH" CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-058/target AUTO_JADE_058_PORT=9587 AUTO_JADE_058_FRONT_PORT=5881 node scripts/editor-check.mjs --plan 058` → **4/4 PASS（105/105 断言）**，全部 `wallMs <= 10000 ms`（§4）。
  - **原生内核单测直跑**：`CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-058/target cargo test -p auto-ui-runtime --features code-editor --lib -- plan058_ plan056_` → **7/7 PASS（0.74 s）**。
  - **视觉截图核验**：逐张直读 `/home/zpm/autostack/plan-artifacts/plan-058/` 4 张截图并对照设计图 `docs/plans/attachments/designs/058-modern-writing-shell-and-polish.jpg`：
    - `v01-dark-1440x900-ribbon-sash.png`：40px 极简左侧 Ribbon（文件树 2px `primary` 指示条、搜索/标签/回收站/快开/今日笔记/排版/主题）、单行融合顶栏无 `☰` 无重边框、无 `- 240px +` 机械条、文件树头无 `EXPLORER`/`ready`、状态栏作家指标清晰（`217 字 · 255 字符 · 约 1 分钟阅读` / `行 1, 列 1  UTF-8  .ad  源码`）、720px 居中写作区与透明行号槽层次克制。
    - `v01-light-1440x900.png`：亮色主题下 Ribbon、左栏、顶栏、标签栏、720px 编辑区、右栏与状态栏表面一致清晰，零暗色孤岛，对比度达标。
    - `v02-context-menu-file-tree.png`：文件树右键菜单层级与阴影柔和，5 项动作齐全（含 `F2` 提示与红色 `移入回收站`），编辑器反向选区完整保留。
    - `v03-typography-popover-1440x900.png`：排版设置弹层布局清晰，与设计图高度一致，所有字号/行高/字体/行宽开关与「恢复默认排版与布局」入口完整可读。
  - **独立对抗探针实跑（§5）**：覆盖 1px 分割线极限拖拽夹取与 `pointermove` 零 HTTP 写入 / `pointerup` 单次持久化、拖拽后保留排版偏好与反向选区、重置布局全量恢复、空文档/YAML frontmatter/中英混合/Emoji 字数边界、真实键盘方向键驱动实时 `行 L, 列 C`、非活动文件右键重命名弹窗真实内容、脏标签保护下的「关闭右侧标签」与「关闭其他标签」、紧凑视口（`800×320`）右键菜单边界避让，以及实时后端 `layout_prefs_get` 6 类损坏/越界/近界输入。
  - **跨计划非回归静态检查**：核查 `tests/default-editor/056/` 与 `057/` 对被移除 UI 选择器的引用，定位到 F-03。
- 未运行：`node scripts/editor-check.mjs --plan 058 --desktop-only` 原生 AV 桌面实机指针拖拽与物理 DPI 渲染（无头环境限制，如实保留）；全量 `scripts/gate.mjs`。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-058/`；审阅前全部仓库 `git status -s` 干净。

| 仓 | 分支 | 基点 | 受审 HEAD (`reviewed_commit`) | 改动范围核查 |
| --- | --- | --- | --- | --- |
| `auto-jade` | `plan-058-dev` | `a9e0cb8` | **`0a09ad39b8ea83dc96f6c155a4cac31325b11793`** | 19 文件；零改 `vendor/themes`、零写 legacy `specs.json` |
| `auto-ui` | `plan-058-dev` | `14f3b636` | **`31cb8f9b242f33501f3e807bb67c173d6b58c5ed`** | **仅 2 文件**：`crates/auto-ui-runtime/src/ui/workspace_layout.rs`、`crates/auto-ui-tools/src/vue.rs` |

- 前置依赖：`depends_on: [PLAN-056, PLAN-057]` 均在基线内。
- 语义基线：PLAN-058 r1（`docs/plans/058-writing-shell-and-ui-polish.md`）§5 详细设计与规范增量、§6 测试设计、§7 验收标准。

## 3. 验收 → 证据映射

| 验收项 | 状态 | 实测与核查摘要 |
| --- | --- | --- |
| **AC-01（V-01）** 极简 Ribbon、融合顶栏、1px 拖拽分割线与亮暗主题抛光 | **通过** | `058-v01`（34/34，`4035 ms`）+ `058-v04` + 4 张截图核验 + 独立探针实证：40px Ribbon 专注/640×480 隐藏；无 `☰`/`- 240px +`/`EXPLORER`/`ready`/`修订 #`/`单一撤销历史`/`AutoJade`/`docs:`；左右 1px Sash 极限拖拽严格夹取 `[180, 420]`、`pointermove` 期间 0 次 `/api/layout_prefs_set`、`pointerup` 精确 1 次持久化、保留反向选区与既有排版偏好、零文档/草稿写入；亮暗双主题干净无暗色孤岛且 `vendor/themes` 零改动。 |
| **AC-02（V-02）** 文件树与标签页右键上下文菜单、047 安全门控与 `Escape` 焦点归还 | **未通过（见 F-01）** | `058-v02`（28/28，`2817 ms`）与独立探针验证：视口边界避让（含 `800×320` 边缘）、复制相对路径、`Escape` 归还焦点至 `.cm-content` 且保留反向选区、脏标签在「关闭其他标签」与「关闭右侧标签」下严格保留并弹出未保存确认门均通过；**但 F-01 显示当活动标签为 `A` 时右键非活动文件 `B` →「重命名」，弹窗标题描述仍显 `现名：A` 且入链影响预览仍按 `A` 计算（而非 `B`）**。 |
| **AC-03（V-03）** 作家态状态栏实时指标、720px 舒适行宽与排版偏好持久化/回退 | **未通过（见 F-02）** | `058-v03`（39/39，`1394 ms`）+ `auto-ui-runtime` `plan058_*`（3/3）+ 独立探针验证：空文档（`0 字 · 0 字符`）、YAML frontmatter 剥离（`3 字 · 7 字符 · 约 1 分钟阅读`）、真实键盘方向键驱动 `行 3, 列 3`、`.cm-editor`/`.cm-content` 计算样式实时切换 `20px`/`1.5`/`mono` 与 `<=720px`↔全宽零 `active_rev` 递增零写盘、6 类损坏/越界/近界 JSON 安全回退及「恢复默认排版与布局」均通过；**但 F-02 复现含 Emoji 文档 `'你好 😀 world 🎉'` 被误计为 `7 字 · 11 字符`（每个 Emoji 代理对被双倍计为 2 字 2 字符）**。 |
| **跨计划兼容（§0 / AC-05 前置）** 不破坏 056/057 既有无头门禁 | **未通过（见 F-03）** | `tests/default-editor/056/v03-prefs-fallback-reset.test.mjs:158` 仍点击已移除的 `.jade-left-w-inc`，导致 PLAN-056 无头回归必败。 |
| **SD-01 / SD-02 规范增量** | **冻结一致** | `docs/specs/editor-host-capabilities.md` §1.13 与 `docs/specs/theme-adoption.md` 与当前实现边界及 `--desktop-only` 限制一致；零 legacy `specs.json` 写入。 |

## 4. 实测记录（本会话亲跑，2026-12-25）

1. `PATH="/usr/lib/chatgpt/resources:$PATH" CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-058/target AUTO_JADE_058_PORT=9587 AUTO_JADE_058_FRONT_PORT=5881 node scripts/editor-check.mjs --plan 058` → **4/4 PASS（105/105 断言）**：

| 用例 | 断言（实测 / 下限） | wallMs | ≤ 10000 ms |
| --- | --- | --- | --- |
| `058-v01-ribbon-topbar-sash-vue` | 34/34（≥28） | `4035 ms` | 是 |
| `058-v02-context-menus-vue` | 28/28（≥28） | `2817 ms` | 是 |
| `058-v03-status-bar-typography-vue` | 39/39（≥32） | `1394 ms` | 是 |
| `058-v04-native-unit` | 4/4（≥4） | `7 ms` | 是 |

2. `CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-058/target cargo test -p auto-ui-runtime --features code-editor --lib -- plan058_ plan056_` → **7/7 PASS（0.74 s）**：
   - `plan058_readable_width_and_ribbon_geometry ... ok`
   - `plan058_typography_prefs_defaults_and_valid_roundtrip ... ok`
   - `plan058_typography_prefs_corrupt_and_out_of_range_fallback ... ok`
   - `plan056_breakpoints_wide_compact_narrow_and_zoom ... ok`
   - `plan056_corrupt_and_oversized_prefs_fallback ... ok`
   - `plan056_narrow_drawer_and_focus_mode_escape_priority ... ok`
   - `plan056_focus_return_and_resize_preserve_selection_and_zero_rev_bump ... ok`

## 5. 独立对抗探针摘要

- **P1（Sash 极限夹取 + 单次持久化 + 选区/排版守恒）**：通过。左 Sash 拖至 `-200px` 精确夹取 `180`，拖至 `+600px` 精确夹取 `420`；`pointermove` 期间 `/api/layout_prefs_set` 请求数为 `0`，`pointerup` 后精确 `1` 次；反向选区 `(20, 8)`、`active_rev = 0`、`dirty = false`、工作区零写盘且保留已有 `font_size: 20 / line_height: 1.5 / font_family: mono`；点击「恢复默认排版与布局」一次性恢复全部布局与排版默认。
- **P2（状态栏字数与实时光标边界）**：部分通过（触发 **F-02**）。空文档 `""` → `0 字 · 0 字符`；YAML frontmatter `---\ntitle: FM Test\ntags: [a, b]\n---\n你好 world` → `3 字 · 7 字符 · 约 1 分钟阅读`；键盘 `ArrowDown×2 + ArrowRight×2` 实时驱动 `行 3, 列 3`；**Emoji 文档 `'你好 😀 world 🎉'` → `7 字 · 11 字符 · 约 1 分钟阅读`（代理对双倍计数，见 F-02）**。
- **P3（非活动文件右键重命名 + 脏标签批量关闭 + 紧凑视口菜单避让）**：部分通过（触发 **F-01**）。脏标签 `dirA/beta.ad`（含未保存 `DIRTY_SENTINEL_`）在「关闭右侧标签」与「关闭其他标签」下均被安全保留且弹出未保存确认弹窗（`confirm_open = true`）；`800×320` 视口右下角 `(790, 310)` 触发右键菜单实际框 `[584, 100, 780, 259]` 严格不越界；**活动页为 `dirA/alpha.ad` 时右键非活动文件 `dirA/beta.ad` →「重命名」弹出 `现名：alpha`（见 F-01）**。
- **P4（后端 `layout_prefs_get` 损坏/越界/近界输入）**：通过。空文件、截断 JSON、错误版本 `99` 均返回 `ok: true, source: "fallback-corrupt", corrupt: true` 并回退默认；类型损坏排版字段与近界值（`left_width: 150 → 180`、`right_width: 450 → 420`、`font_size: 12 → 14 / 24 → 20`、`line_height: 1.2 → 1.5 / 2.5 → 1.9`）均安全夹取且返回 `ok: true, clamped: true`。

## 6. 阻断发现（`needs_fix`）

### F-01（阻断 · AC-02 / PLAN-047 诚实预览）非活动文件右键「重命名」错显活动页现名与错误入链影响预览
- **违反契约**：AC-02（文件树右键上下文菜单严格走 PLAN-047 安全门控与影响预览）。
- **相关路径**：
  - `src/front/app.at:4397`：`dialog-description "现名：${.store.active_title}"` 硬编码读取活动标签标题。
  - `src/front/app.at:2267`：`rename_preview => rename_impact_text(.link_pages, path_stem(.store.active_path))` 硬编码按活动标签路径计算入链影响面。
  - `src/front/app.at:7068-7078`：`.RenameGo` 在 `lc_status == "ok"` 成功后未重置 `.rename_target = ""`。
- **复现输入与结果**：
  - 打开 `dirA/alpha.ad` 为活动标签，在文件树中右键**非活动**文件 `dirA/beta.ad` → 点击「重命名」。
  - **实际**：弹窗输入预填 `beta`（且提交后会重命名 `dirA/beta.ad`），但弹窗描述显示 `现名：alpha`、入链预览按 `alpha` 计算。
  - **预期**：当 `.rename_target != ""` 时，弹窗现名与 `.rename_preview` 均以 `.rename_target` 为目标（为空时回退 `.store.active_path` / `.store.active_title`），并在 `.RenameGo` 成功后清零 `.rename_target = ""`。
- **最小复验要求**：在 `tests/default-editor/058/v02-context-menus-vue.test.mjs` 补充「打开文档 A 时右键非活动文档 B → 重命名」断言，验证弹窗描述为 `现名：B` 且入链预览对应 B。

### F-02（阻断 · AC-03）作家态状态栏按 UTF-16 码元切片导致 Emoji 等非 BMP 字符被双倍计数
- **违反契约**：AC-03 / §5.4（作家态状态栏中英文字数与字符数精确统计）。
- **相关路径**：`src/front/status_bar.at:69-98`（`status_writer_metrics` 使用 `i < text.len()` 与 `text.substr(i, 1)` 逐单元遍历）。
- **复现输入与结果**：
  - 打开正文为 `'你好 😀 world 🎉'` 的文档（实际含 2 个汉字 + 1 个英文词 + 2 个 Emoji，共 9 个非空白 Unicode 字符）。
  - **实际**：状态栏显示 **`7 字 · 11 字符 · 约 1 分钟阅读`**（每个 UTF-16 代理对被拆成 2 个半代理，各多计 1 字与 1 字符）。
  - **预期**：正确按 Unicode 码点计（不拆代理对）：`'你好 😀 world 🎉'` 非空白字符数应为 **`9 字符`**（字数计为 `3 字`（跳过 Emoji/符号）或 `5 字`（每个完整 Emoji 计 1），绝不可双倍计为 `7 字 · 11 字符`）。
- **最小复验要求**：在 `tests/default-editor/058/v03-status-bar-typography-vue.test.mjs` 补充空文档、YAML frontmatter 与含 Emoji 中英混排文档断言，确认代理对不双倍计数。

### F-03（阻断 · §0 / AC-05 非回归契约）移除 `.jade-left-w-inc` 后既有 PLAN-056 无头门禁测试失效
- **违反契约**：§0（100% 保持 041–057 全部数据安全与无头测试契约）及 AC-05（不破坏 056/057 既有无头门禁）。
- **相关路径**：`tests/default-editor/056/v03-prefs-fallback-reset.test.mjs:158`（`await page.locator('.jade-left-w-inc').click()`）。
- **复现输入与结果**：
  - PLAN-058 已按 AC-01 移除机械调宽按钮 `.jade-left-w-inc`（`058-v01` 明确断言 `mechButtons === 0`），而 `056-v03` 第 158 行仍定位点击 `.jade-left-w-inc`，导致 `--plan 056` 执行超时失败。
  - **预期**：更新 `tests/default-editor/056/v03-prefs-fallback-reset.test.mjs:158` 改为通过 1px `.jade-sash-left` 拖拽或 PLAN-058 §2 保留的兼容步进入口 `window.__autoJadeStore.LayoutWidthStep('left', 24)` 触发调宽，确保 `--plan 056` 与 `--plan 058` 同时全绿。
- **最小复验要求**：修复后重跑 `node scripts/editor-check.mjs --plan 058`（4/4 PASS）并定向验证 `node scripts/editor-check.mjs --plan 056`（4/4 PASS）。

### 非阻断观察
- **O-1**（low · `src/front/app.at:8880-8900`）：`CtxTabCloseOthers` / `CtxTabCloseRight` 在遇到脏标签弹出未保存确认框（`confirm_open = true`）后仍会调用 `store.FocusReturn()`，不关闭弹窗也不丢脏数据，但建议在 `!.store.confirm_open` 条件下才归还编辑器焦点，体验更佳。
- **O-2**（low · `src/back/layout_prefs.at:537`）：有效键存在性检查未包含 `line_height_x100`；磁盘输出恒含 `version` 与 `line_height`，实际无影响。

## 7. 规范增量与剩余限制

- **冻结规范增量**（已核对，内容准确）：
  - `SD-01`：`docs/specs/editor-host-capabilities.md` §1.13
  - `SD-02`：`docs/specs/theme-adoption.md`（PLAN-058 节）
  - `supersedes_spec_components`: `["docs/specs/editor-host-capabilities.md", "docs/specs/theme-adoption.md"]`；`new_spec_components`: `[]`；`touched_goals`: `["docs/analysis/2026-12-25-obsidian-feishu-notion-experience-roadmap.md#plan-058"]`。
- **剩余限制（如实保留）**：原生 AV 桌面窗口实机指针拖拽与物理 DPI 渲染（`--desktop-only`）未在无头环境运行，不以无头证据外推。
- **待办门禁**：`work` 修复 F-01..F-03 并重跑 `--plan 058` 与 `--plan 056` → T-04 聚焦复审 → T-05 归档合入。
