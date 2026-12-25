# PLAN-056 独立终审（T-04 · AC-04）

- plan_id: PLAN-056 · plan_revision: 2 · feature_name: 整理写作工作区、窄窗和专注模式
- review_scope: **final**
- verdict: **pass**（AC-01..AC-03 由本审复跑的已提交选择器用例、全量跨仓 diff 审读、5 张视觉截图对比设计图核验、原生 `auto-ui-runtime` 单测直跑与 4 组 138 项独立对抗探针共同实证；规范增量 SD-01/SD-02 与实际行为一致；`vendor/themes` 与 legacy `specs.json` 零改动；无头与真机桌面限制如实保留；无阻断实现缺陷）
- 审阅日期：2026-12-25
- reviewed_commit：
  - `auto-jade`：**`527e87d`**（分支 `plan-056-dev`，基点 `b29344c`）
  - `auto-ui`：**`9f801b1e`**（分支 `plan-056-dev`，基点 `b607706d`）
  - `auto-down`：**`99b994b`**（分支 `plan-056-dev`，基点 `99b994b`，零源码改动）
  - `auto-lang`：**`b10a78911f`**（只读兄弟仓，零改动）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与 work 会话分离），仅对已提交树做只读核验；未修改任何实现或测试代码，未执行合入。本审写入仅两件：本评审文档与计划状态/§9 复审回执（documentation-only 提交，不改变实现 `reviewed_commit`）。
- 本会话亲测（非复用）：
  - **跨仓 diff 全量审读**：`auto-ui`（`b607706d..9f801b1e`，4 文件 +544 行，含 `crates/auto-ui-runtime/src/ui/workspace_layout.rs`、`code_editor/core/mod.rs`、`crates/auto-ui-tools/src/vue.rs`）与 `auto-jade`（`b29344c..527e87d`，19 文件 +2983/-345 行，含 `src/back/{layout_prefs,api}.at`、`src/front/{app,editor_store,status_bar}.at`、`scripts/regen-vue.mjs`、`docs/specs/{editor-host-capabilities,theme-adoption}.md`、`tests/default-editor/056/*`），并核对 `auto-down`/`auto-lang`/`auto-web`/`auto-parser` 及 `vendor/themes` 零改动。
  - **无头选择器实跑**：`PATH="/usr/lib/chatgpt/resources:$PATH" CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-056/target AUTO_JADE_056_PORT=9567 AUTO_JADE_056_FRONT_PORT=5681 node scripts/editor-check.mjs --plan 056` → **4/4 PASS（129/129 断言）**，逐案耗时全部 < 5 s（§4）。
  - **原生内核单测直跑**：`CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-056/target cargo test --lib -p auto-ui-runtime --features code-editor plan056_ -- --nocapture` → **4/4 PASS（0.65 s）**。
  - **视觉界面实核**：逐张直读 `/home/zpm/autostack/plan-artifacts/plan-056/` 5 张截图（`v01-three-column-1440x900.png`、`v01-focus-mode-danger-visible.png`、`v02-narrow-640x480-drawer.png`、`v02-light-theme-1440x900.png`、`v02-zoom-150pct.png`），对照设计图 `docs/plans/attachments/designs/056-workspace-focus-and-narrow-layout.jpg` 核验三栏分离、专注模式居中与危险提示可见性、640×480 临时抽屉遮罩/关闭钮/`Esc 返回编辑`、浅/暗双主题语义对比及 150% 缩放可读性。
  - **自设独立对抗探针实跑**（不在已提交用例内，§5）：4 组 **138/138** 断言全过——`Ctrl+B`/`Ctrl+Shift+B`/`Ctrl+Shift+J`/`F11` 单次切换无双触发与焦点直达键入；640×480 窄窗抽屉经 `Escape`、`×` 与遮罩关闭后不点击编辑器直接键入全部落入 `.cm-content`；专注模式与窄窗抽屉内叠加 `Ctrl+F`（文内查找）与 `Ctrl+P`（快开）时的两级 `Escape` 裁决优先级；PLAN-052 富文本 / PLAN-053 阅读模式 / PLAN-043 只读预览可达性与零落盘；窄窗临时抽屉零污染磁盘 `layout-prefs.json`；以及实时编译后端 `/api/layout_prefs_{get,set,reset}` 11 类损坏输入、精确宽度边界（`180/420/179/421/119/601/14位溢出`）、部分字段、嵌套同名键与转义引号解析、写入前夹取全覆盖。
- 复用证据（如实标注）：制备物（生成后端 `/home/zpm/autostack/.wt/jade-056/target/debug/auto-jade-bea6d06f-back` 与 `gen/front/vue`）为 work 预生成，本审已核对 mtime 与 sha256 新鲜度（§2），未重建；work 归档 JSON 与 5 张截图位于 `/home/zpm/autostack/plan-artifacts/plan-056/`，已核实存在且断言数与本审复跑完全一致。
- 未运行：`node scripts/editor-check.mjs --plan 056 --desktop-only` 对应的原生 AV（Iced）真实物理桌面窗口渲染、真机快捷键、物理 DPI 150% 缩放与窗口拖拽遮挡（无头环境限制，§7 如实保留）；全量 `scripts/gate.mjs`、完整 UI 矩阵及历次计划累计回归（§6 明确禁止，归 PLAN-057 T-05）。
- 机器占用：实跑前 `/proc/loadavg` = `0.89 1.12 1.17`，收尾 `1.04 1.05 1.12`；端口 `9567/9568/9577/9578/5681/5688` 开跑前与收尾均 `ss` 核空，收尾无残留 `auto-jade-bea6d06f-back` 或 `vite` 进程。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-056/`；审阅前与全部测试执行完毕后各核一次 `git status --short`，全部仓库干净（`.results/` 与 `.runtime/` 已列于 `tests/default-editor/056/.gitignore`，无临时产物入库）。

| 仓 | 角色 | 基点 | 受审 HEAD | 状态 |
| --- | --- | --- | --- | --- |
| `auto-jade` | 牵头受审仓（分支 `plan-056-dev`） | `b29344c` | **`527e87d`** | 干净 |
| `auto-ui` | 协同受审仓（分支 `plan-056-dev`） | `b607706d` | **`9f801b1e`** | 干净 |
| `auto-down` | 核对仓（分支 `plan-056-dev`，零源码改动） | `99b994b` | `99b994b` | 干净 |
| `auto-lang` | 只读兄弟仓（零改动） | `b10a78911f` | `b10a78911f` | 干净 |
| `auto-web` | 只读兄弟仓（零改动） | `f5ea253` | `f5ea253` | 干净 |
| `auto-parser` | 只读兄弟仓（零改动） | `29008d4` | `29008d4` | 干净 |

- 前置依赖：`depends_on: [PLAN-050, PLAN-053, PLAN-055]` 均已合入基线。
- 制备物身份：
  - 生成后端 `/home/zpm/autostack/.wt/jade-056/target/debug/auto-jade-bea6d06f-back`，mtime `2026-12-25 16:05:53 +0800` 晚于最晚后端源 `src/back/layout_prefs.at`（`16:02:34 +0800`），sha256 `b24b3954a626c9f149eae08888c7bde3cd145152a645530a1cad328f4b8761c2`；`tests/default-editor/056/lib/backend.mjs` 自动拒绝早于源文件的陈旧产物（exit 3）。
  - 生成 Vue `gen/front/vue/src/App.vue` mtime `2026-12-25 16:14:06 +0800`，晚于 `src/front/app.at`（`16:01:19 +0800`）。
- 语义基线：PLAN-056 r2（`docs/plans/056-writing-workspace-layout.md`）§5 详细设计与规范增量、§6 验证表、§7 验收标准。
- 禁改核查：`vendor/themes` diff 为空（零修改）；legacy `specs.json` 全仓核实为零写入。

## 3. 验收 → 证据映射

### 3.1 AC-01（work，V-01）入口可达，危险提示未被隐藏，不会错投按键 — **通过**
- **三栏职责分离与单文件起始态（`src/front/{app,editor_store}.at`、`auto-ui-runtime::ui::workspace_layout`）**：
  - 左栏 `.jade-left-sidebar` 统一承载工作区导航（`文件树 / 搜索 / 标签 / 回收站`），右栏 `.jade-right-sidebar` 仅承载当前文档工具（`大纲 / 反链 / 历史`），互不混叠；中间编辑区保持单一 `CodeEditor` 挂载实例。
  - 独立单文件启动（`standalone_mode = true`）默认收起左侧工作区导航（`.jade-left-sidebar` 数量为 0），文件目录零 `.auto-jade/` 创建，且右侧文档工具仍可按需开合。
- **专注模式与危险提示恒可见（`src/front/{app,editor_store,status_bar}.at`、`workspace_layout.rs`）**：
  - `Ctrl+Shift+J`、`F11`、顶栏按钮及视图菜单进入/退出专注模式，隐藏左右侧栏与顶部菜单/工具条并居中呈现编辑区；底部 `.jade-focus-bar` 与顶部横幅恒保留当前文件名（`.jade-focus-filename`）、未保存脏标（`.jade-focus-dirty`）、待恢复草稿入口（`.jade-focus-recover`）、草稿保护异常横幅（`.jade-draft-error-banner`）及 PLAN-044 外部修改冲突对话框（`dialog[open: conflict_open]`）。
- **焦点归还与已有命令保留（`auto-ui-tools/src/vue.rs::codeEditorFocus`、`scripts/regen-vue.mjs`、`editor_store.at::FocusReturn`）**：
  - 关闭左右栏、收起窄窗抽屉、进出专注模式及重置布局均经 `code_editor_focus`（含 `requestAnimationFrame` 兜底）归还真实键盘焦点至活动编辑器，后续键入直达 `.cm-content` 不丢失、不错投。
  - PLAN-038 快开（`Ctrl+P`）、PLAN-049 文内查找（`Ctrl+F`）、PLAN-052 富文本与 PLAN-053 阅读模式均保持可达；`Escape` 优先级严格遵循 模态框/快开/冲突 → 文内查找 → 窄窗抽屉 → 专注模式。
- **证据**：`056-v01-workspace-focus-vue`（37/37）+ `056-v04-native-layout-unit`（5/5）+ 视觉核验 `v01-three-column-1440x900.png`、`v01-focus-mode-danger-visible.png` + 独立探针 P1/P2/P3。

### 3.2 AC-02（work，V-02）正文及必要操作不被永久遮挡，无无法关闭的面板 — **通过**
- **响应式断点与 640×480 临时抽屉（`scripts/regen-vue.mjs`、`src/front/app.at`、`workspace_layout.rs`）**：
  - 移除硬编码 `hidden md:flex`，按逻辑视口宽（物理宽除以 zoom 系数）划分为 `wide >= 1200`（`1440×900`）、`compact 900..1199`（`1100×750`）与 `narrow < 900`（`640×480` 及 `1100×750 @ 150%` 有效逻辑宽 `~733px`），内联态经 CSS 变量与预算夹取保证中间编辑区至少 `320px`。
  - 窄窗下左右栏切换为固定滑出式临时抽屉（`.jade-narrow-drawer`，宽 `min(280px, calc(100vw - 48px))`），配半透明遮罩（`.jade-drawer-backdrop`）、`×` 关闭钮（`.jade-drawer-close`）与 `Esc 返回编辑`；三种关闭方式均立即收起并归还焦点（`mousedown` 捕获期 `preventDefault` 防止折叠 CodeMirror 选区）。
- **亮暗双主题与 150% 缩放（`docs/specs/theme-adoption.md`、`src/front/app.at`）**：
  - 零修改 `vendor/themes`，新增/重组面板统一消费官方语义令牌；视图菜单与 `ActToggleTheme` 实时切换浅/暗模式，视觉实核双主题及 150% 缩放清晰可读、顶栏布局按钮始终可点。
- **零重写、零修订递增、零落盘、选区方向守恒（`056-v02` + `plan056_focus_return_and_resize_preserve_selection_and_zero_rev_bump`）**：
  - 跨越 `1440×900 → 1100×750 → 640×480 → 抽屉开合 → 浅/暗切换 → 150% 缩放`，CRLF 原文逐字节不变、`active_rev` 零递增、磁盘零写入、反向选区（`anchor > head`）完整保持；原生 `CodeEditorCore` 真实多尺寸 `render` + 失焦/复焦单测同证。
- **证据**：`056-v02-narrow-theme-zoom-vue`（33/33）+ `056-v04-native-layout-unit`（5/5）+ 视觉核验 `v02-narrow-640x480-drawer.png`、`v02-light-theme-1440x900.png`、`v02-zoom-150pct.png` + 独立探针 P1/P2/P3。

### 3.3 AC-03（work，V-03）偏好可恢复和重置，文稿与草稿无额外写入 — **通过**
- **独立持久化与纯读隔离（`src/back/layout_prefs.at`、`src/back/api.at`、`src/front/editor_store.at`）**：
  - 通过 `GET /api/layout_prefs_get`、`POST /api/layout_prefs_set`、`POST /api/layout_prefs_reset` 仅读写 `<user_data_dir>/layout-prefs.json`（缺失纯读不建文件；临时窄窗抽屉不落盘）；调整栏宽与页签后重启后端与 Vue 完整恢复。
- **越界/损坏回退与重置（`layout_prefs.at`、`workspace_layout.rs`）**：
  - 极端/负栏宽（`99999`/`-500`、14 位整数溢出）与非法页签安全回退或夹取（`180..420` / 默认 `240/260`）并返回诊断；损坏/截断/空/非对象/错误版本/字段类型错误 JSON 均不崩溃，回退可用默认并附诊断说明。
  - 视图菜单「重置布局」立即恢复默认并重写干净 JSON，期间对用户文档目录、`.auto-jade/drafts/` 与 `recents.txt` 零写入。
- **证据**：`056-v03-prefs-fallback-reset`（54/54）+ `056-v04-native-layout-unit`（5/5）+ 独立探针 P3/P4（后端模糊边界与窄窗不落盘实证）。

### 3.4 AC-04（review）独立核验 — **本文**
- AC-01..AC-03 全部独立复核（跨仓全量 diff 审读 + 4 项无头选择器复跑 + 原生 `cargo test` 直跑 + 5 张截图视觉核验 + 4 组 138 项独立对抗探针）；无阻断缺陷，非阻断观察见 §6。

## 4. 实测记录（本会话亲跑，2026-12-25）

命令：`PATH="/usr/lib/chatgpt/resources:$PATH" CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-056/target AUTO_JADE_056_PORT=9567 AUTO_JADE_056_FRONT_PORT=5681 node scripts/editor-check.mjs --plan 056`（Node `v24.24.0`）→ **4/4 PASS（129/129 断言）**。

| 用例 | 断言（实测 / 清单下限） | 本体 wallMs（本次 / work 回执） | ≤10s |
| --- | --- | --- | --- |
| `056-v01-workspace-focus-vue` | 37/37（≥32） | 4150 / 4135 | 是 |
| `056-v02-narrow-theme-zoom-vue` | 33/33（≥30） | 1323 / 1292 | 是 |
| `056-v03-prefs-fallback-reset` | 54/54（≥30） | 2434 / 2467 | 是 |
| `056-v04-native-layout-unit` | 5/5（≥5） | 984 / 990 | 是 |

- 另独立直跑 `CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-056/target cargo test --lib -p auto-ui-runtime --features code-editor plan056_ -- --nocapture`：**4/4 PASS**（增量检查 0.26 s + 测试执行 0.65 s）：
  - `plan056_breakpoints_wide_compact_narrow_and_zoom ... ok`
  - `plan056_corrupt_and_oversized_prefs_fallback ... ok`
  - `plan056_narrow_drawer_and_focus_mode_escape_priority ... ok`
  - `plan056_focus_return_and_resize_preserve_selection_and_zero_rev_bump ... ok`
- `--list` 核对列出恰好 4 案；与 work 回执逐案断言数完全一致（37/33/54/5），全部单案耗时远低于 10 s 上限；收尾端口与进程全清。

## 5. 独立对抗探针（本审自设，不在已提交用例内）

驱动：复用同套预编译后端 `/home/zpm/autostack/.wt/jade-056/target/debug/auto-jade-bea6d06f-back` 与 `gen/front/vue`，隔离端口 `9577/9578/5688`，临时运行目录 `/tmp/plan056-review-probe`（跑完即清，不入库）。**138/138 断言通过**。

| 组 | 场景（已提交用例未覆盖的对抗边界） | 结果 |
| --- | --- | --- |
| P1 | 键盘快捷键与真实键入落点：`Ctrl+B`/`Ctrl+Shift+B` 折返、焦点直达编辑器；`Ctrl+Shift+J` 进入专注 + `F11` 退出/重入（核实 `bind` 与 `vm-natives.ts` 捕获期 `preventDefault` 无双触发抵消）；640×480 窄窗下分别经 `Escape`、`×` 与遮罩关闭左右抽屉后不点击编辑器直接键入 `NARROW_ESC_OK` / `NARROW_X_OK` / `NARROW_BG_OK` 全部命中 `.cm-content` | 通过 |
| P2 | 叠加弹层 `Escape` 优先级：专注模式下打开 `Ctrl+F`（文内查找）或 `Ctrl+P`（快开），首按 `Escape` 仅关弹层且保持专注，次按 `Escape` 才退出专注；640×480 窄窗抽屉展开时叠加 `Ctrl+F` 或 `Ctrl+P`，首按 `Escape` 仅关查找/快开且保留抽屉，次按 `Escape` 才收起抽屉 | 通过 |
| P3 | 既有模式可达性与窄窗不落盘：在三栏工作区顺序切换 `富文本 (受限保真)`（PLAN-052）→ `阅读模式`（PLAN-053）→ `← 返回编辑` → `只读预览`（PLAN-043）→ `源码`，零磁盘改写；640×480 窄窗多次开合左右临时抽屉前后比对 `<data>/layout-prefs.json` 内容与 `mtimeMs`，证实零写入、零污染持久化偏好 | 通过 |
| P4 | 后端 `layout_prefs_{get,set,reset}` 边界模糊测试：11 类损坏输入（空串、空白、数组、数字、字符串、截断 JSON、尾部垃圾、不支持版本 `2`、空对象 `{}`、错误布尔/整型类型）全部安全回退默认且带诊断；精确边界 `180/420` 不夹取、`179/421` 夹取为 `180/420`、`119/601` 与 14 位溢出 `±99999999999999` 回退默认 `240/260`；部分字段 `{"version":1,"left_width":300}` 保留有效字段并补齐默认；嵌套同名对象键与含转义引号的字符串值不干扰顶层字段提取；`layout_prefs_set` 对非法 tab 与 `99999/-500` 在落盘前即夹取 | 通过 |

## 6. 发现

**无阻断发现。** 全量跨仓 diff 审读、4 项选择器复跑、原生单测直跑、5 张视觉截图核验与 4 组 138 项对抗探针均未复现侧栏职责混叠、专注模式隐藏危险提示、按键双触发或错投、窄窗抽屉卡死、主题损坏、文档重写/修订漂移或偏好损坏污染文稿/草稿问题。

### 非阻断观察
- **O-1**（low · `src/back/layout_prefs.at` 第 380 行极简仅含 tab 的手工 JSON）：有效键存在性检查列举了 `version/left_open/left_width/right_open/right_width/focus_mode` 而未含 `left_tab/right_tab`，若手工写入仅含 `{"left_tab":"search"}` 且省略 `version` 与其余键的文件，会保守回退为 `fallback-corrupt` 默认布局（不会崩溃，安全保守；后端自写文件恒含完整 8 键，实际路径不受影响）。
- **O-2**（low · `tests/default-editor/056/v04-native-layout-unit.test.mjs` 预编测试产物定位路径）：脚本仅扫描 `<target>/debug/deps/auto_ui_runtime-*`，而本工作区 Cargo `build-dir` 布局将测试产物落在 `<target>/debug/build/auto-ui-runtime/<hash>/out/auto_ui_runtime-<hash>`，导致走 `cargo test` 回退路径；在热增量缓存下总耗时仅 984 ms（远低于 10 s），但在完全冷缓存下会触发增量编译。后续可在 `v04` 中补充扫描 `debug/build/auto-ui-runtime/*/out/` 以完全消除回退。
- **O-3**（low · 独立单文件模式窄窗左栏入口语义微差）：原生 `auto-ui-runtime::workspace_layout::resolve_workspace_geometry`（第 288 行）在 `standalone_mode = true` 下直接抑制 `NarrowDrawerSide::Left`，而 Vue 轨点击顶栏 `☰ 工作区` 会以可关闭抽屉展示空态说明「独立单文件模式（未挂载知识库目录）」与「打开本地文件…」按钮（零 `.auto-jade/` 写入）。两者均安全可用且满足 AC-01/AC-02。

## 7. 剩余限制（如实保留，未冒签）

- `node scripts/editor-check.mjs --plan 056 --desktop-only` 涉及的原生 AV（Iced）真实物理桌面窗口渲染、真机快捷键、物理 DPI 150% 缩放与窗口拖拽遮挡未在无头 Linux 环境下运行（本轮已完成原生 `auto-ui-runtime` 内核 4 项 `plan056_` 单测、编译后端 HTTP 接口实测与无头 Chromium 全流程，不以无头证据外推物理桌面窗口行为；留待真机桌面验收 / PLAN-057 T-05）。
- macOS / Windows 系统原生缩放因子与多显示器 DPI 迁移未实测。
- 未运行全量 `scripts/gate.mjs`、完整 UI 矩阵或历次计划累计回归（§6 明确禁止，归 PLAN-057 T-05）。

## 8. 冻结文档增量（受审提交内）与待办门

- **`docs/specs/editor-host-capabilities.md` §1.12（SD-01）**：逐句核对与受审实现一致——三栏职责分离与单文件默认收起左栏、专注模式隐藏非必要工具条同时恒保留文件名/脏标/草稿异常横幅/待恢复草稿/044 冲突对话框、逻辑宽度断点（`wide >= 1200` / `compact 900..1199` / `narrow < 900`）与 640×480 滑出抽屉、`code_editor_focus` 焦点归还、独立 `<user_data_dir>/layout-prefs.json` 纯读/损坏回退/重置隔离，以及已知未覆盖限制均属实。
- **`docs/specs/theme-adoption.md`（SD-02）**：逐句核对与受审实现一致——`vendor/themes` 零改动、全量语义令牌消费（含替换原活动标签页硬编码底色）、亮/暗主题实时切换对比、语义警告色在专注模式下可见，以及 150% 缩放与 640×480 抽屉可用性边界与剩余限制均属实。
- **legacy `specs.json`**：零写入。
- **merge（T-05）待办门**：① 确认合入版本与受审实现一致（`auto-ui` = `9f801b1e`，`auto-jade` 实现 = `527e87d` + 本审 documentation-only 提交；`auto-down` = `99b994b` 无需合入）；② 按 §5 约定同步更新路线表 `docs/analysis/2026-12-22-default-editor-roadmap.md#plan-056` 与 `docs/ARCHITECTURE.md` 已支持范围（如实保留 §7 未验证桌面真机限制）；③ 归档 PLAN-056、记录关闭回执并清理 `.wt/jade-056/` 工作树。
