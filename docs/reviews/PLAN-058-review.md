# PLAN-058 独立终审（T-04 · AC-04）

- plan_id: PLAN-058 · plan_revision: 1 · feature_name: 现代写作壳重塑与界面优雅度抛光
- review_scope: **final**
- verdict: **`pass`**（Round 2 聚焦复审通过：Round 1 定位的 3 项阻断发现 `F-01`/`F-02`/`F-03` 及非阻断观察 `O-1` 均已在 `auto-jade@048dfcb3` 干净修复并重建新鲜 `gen/front/vue`；本审独立核验修复 diff、复跑 `--plan 058` 4/4 PASS（112/112 断言，均 ≤ 10 s）与 `--plan 056` 4/4 PASS（129/129 断言，均 ≤ 10 s）、重演全部反例探针归零、复用 Round 1 已证未受影响的 AC-01 证据 / 4 张视觉截图 / 原生 `auto-ui-runtime` 单测（7/7 PASS，零代码改动）及冻结规范增量 SD-01/SD-02；`vendor/themes` 与 legacy `specs.json` 零修改；`--desktop-only` 限制如实保留。可移交 T-05 归档合入。）
- 审阅日期：2026-12-25（Round 1 `needs_fix` → Round 2 `pass`）
- reviewed_commit：
  - `auto-jade`：**`048dfcb392a658f2e0b8cbc3ab4d1969ab256050`**（分支 `plan-058-dev`，基点 `a9e0cb8`；Round 1 基线为 `0a09ad39`）
  - `auto-ui`：**`31cb8f9b242f33501f3e807bb67c173d6b58c5ed`**（分支 `plan-058-dev`，基点 `14f3b636`；已核实仅改动 `crates/auto-ui-runtime/src/ui/workspace_layout.rs` 与 `crates/auto-ui-tools/src/vue.rs` 两文件，Round 2 零变更）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与 work 会话分离），严格遵守 review 阶段不改实现或测试代码、不执行合入纪律；仅提交评审文档与计划状态/§9 复审回执（documentation-only 提交，保持上述 `reviewed_commit` 不变）。
- Round 2 本会话亲测（聚焦复审，基于 `048dfcb3`）：
  - **修复 diff 全量审读（`git show 048dfcb3`）**：核实 `F-01`（`rename_effective_path`/`rename_current_title`/`rename_display_title`、重命名弹窗现名与 `.rename_preview` 优先取 `.rename_target`、`.RenameGo` 成功后清零 `.rename_target = ""`）、`F-02`（`status_writer_metrics` 正确合并 UTF-16 高低代理对 `0xD800..0xDBFF` + `0xDC00..0xDFFF`，Emoji 计 1 非空白字符不膨胀字数，CJK 扩展区 B–G `0xD840..0xD87F` 计 1 字 1 字符，跳过孤立低代理与 `U+FE0F`/`U+200D`）、`F-03`（`tests/default-editor/056/v03-prefs-fallback-reset.test.mjs` 迁移至 `.jade-sash-left` 真实拖拽 `+24px`）与 `O-1`（`CtxTabCloseOthers`/`CtxTabCloseRight` 在 `!.store.confirm_open` 守卫下调用 `store.FocusReturn()`）。
  - **构建产物新鲜度核查**：`gen/front/vue/src/{App.vue,components/StatusBar.vue}` mtime（`18:34:07`）严格晚于 `src/front/{app.at,status_bar.at}`（`18:33:27`）；`auto-ui@31cb8f9b`、`vendor/themes` 与 legacy `specs.json` 均保持零变更。
  - **无头选择器实跑（PLAN-058 + PLAN-056 双全绿）**：
    - `PATH="/usr/lib/chatgpt/resources:$PATH" CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-058/target AUTO_JADE_058_PORT=9587 AUTO_JADE_058_FRONT_PORT=5881 node scripts/editor-check.mjs --plan 058` → **4/4 PASS（112/112 断言，全部 ≤ 10 s）**。
    - `PATH="/usr/lib/chatgpt/resources:$PATH" CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-058/target AUTO_JADE_056_PORT=9588 AUTO_JADE_056_FRONT_PORT=5882 node scripts/editor-check.mjs --plan 056` → **4/4 PASS（129/129 断言，全部 ≤ 10 s）**。
  - **Round 1 反例独立重演**：重跑独立对抗探针，`[EMOJI CHECK]` 变为 `3 字 · 9 字符 · 约 1 分钟阅读`、`[NON-ACTIVE RENAME DIALOG]` 变为 `现名：beta`（活动页为 `dirA/alpha.ad`）、`Total probe failures: 0`。
- 复用 Round 1 已证未受影响证据（基线未变）：
  - `auto-ui@31cb8f9b` 原生内核单测 `cargo test -p auto-ui-runtime --features code-editor --lib -- plan058_ plan056_` → **7/7 PASS（0.74 s）**（`auto-ui` 零新增提交）。
  - 4 张归档截图逐张视觉核验（对照 `docs/plans/attachments/designs/058-modern-writing-shell-and-polish.jpg`）：`/home/zpm/autostack/plan-artifacts/plan-058/{v01-dark-1440x900-ribbon-sash.png,v01-light-1440x900.png,v02-context-menu-file-tree.png,v03-typography-popover-1440x900.png}`。
  - Round 1 独立探针 P1（Sash 极限夹取 + 单次持久化 + 选区/排版守恒）与 P4（后端 `layout_prefs_get` 6 类损坏/越界/近界输入）。
- 未运行：`node scripts/editor-check.mjs --plan 058 --desktop-only` 原生 AV 桌面实机指针拖拽与物理 DPI 渲染（无头环境限制，§7 如实保留）；全量 `scripts/gate.mjs`。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-058/`；审阅前全部仓库 `git status -s` 干净。

| 仓 | 分支 | 基点 | 受审 HEAD (`reviewed_commit`) | 改动范围核查 |
| --- | --- | --- | --- | --- |
| `auto-jade` | `plan-058-dev` | `a9e0cb8` | **`048dfcb392a658f2e0b8cbc3ab4d1969ab256050`** | 含初始实现 `0a09ad39`、审回文档 `4a15f53` 与修复提交 `048dfcb3`；零改 `vendor/themes`、零写 legacy `specs.json` |
| `auto-ui` | `plan-058-dev` | `14f3b636` | **`31cb8f9b242f33501f3e807bb67c173d6b58c5ed`** | **仅 2 文件**：`crates/auto-ui-runtime/src/ui/workspace_layout.rs`、`crates/auto-ui-tools/src/vue.rs` |

- 前置依赖：`depends_on: [PLAN-056, PLAN-057]` 均在基线内。
- 语义基线：PLAN-058 r1（`docs/plans/058-writing-shell-and-ui-polish.md`）§5 详细设计与规范增量、§6 测试设计、§7 验收标准。

## 3. 验收 → 证据映射

| 验收项 | 状态 | 实测与核查摘要 |
| --- | --- | --- |
| **AC-01（V-01）** 极简 Ribbon、融合顶栏、1px 拖拽分割线与亮暗主题抛光 | **通过** | `058-v01`（34/34，`4483 ms`）+ `058-v04` + 4 张截图核验 + 独立探针 P1 实证：40px Ribbon 专注/640×480 隐藏；无 `☰`/`- 240px +`/`EXPLORER`/`ready`/`修订 #`/`单一撤销历史`/`AutoJade`/`docs:`；左右 1px Sash 极限拖拽严格夹取 `[180, 420]`、`pointermove` 期间 0 次 `/api/layout_prefs_set`、`pointerup` 精确 1 次持久化、保留反向选区与既有排版偏好、零文档/草稿写入；亮暗双主题干净无暗色孤岛且 `vendor/themes` 零改动。 |
| **AC-02（V-02）** 文件树与标签页右键上下文菜单、047 安全门控与 `Escape` 焦点归还 | **通过** | `058-v02`（32/32，`3467 ms`）+ 独立探针 P3 实证：文件树文件/目录行与标签页右键菜单视口边界避让（含 `800×320` 边缘）、复制相对路径、`Escape` 归还焦点至 `.cm-content` 且保留反向选区、脏标签在「关闭其他标签」与「关闭右侧标签」下严格保留并弹出未保存确认门（`O-1` 已加 `!.store.confirm_open` 守卫）；`F-01` 已修复——活动标签为 `alpha`/`第一章` 时右键非活动文件 `beta`/`第二章` →「重命名」，弹窗准确显示目标现名与目标入链影响预览，且 `.RenameGo` 成功后清零 `.rename_target`。 |
| **AC-03（V-03）** 作家态状态栏实时指标、720px 舒适行宽与排版偏好持久化/回退 | **通过** | `058-v03`（42/42，`1694 ms`）+ `auto-ui-runtime` `plan058_*`（3/3）+ 独立探针 P2/P4 实证：空文档（`0 字 · 0 字符`）、YAML frontmatter 剥离（`3 字 · 7 字符 · 约 1 分钟阅读`）、`F-02` Emoji 代理对精确统计（`'你好 😀 world 🎉' → '3 字 · 9 字符 · 约 1 分钟阅读'`）、真实键盘方向键驱动实时 `行 3, 列 3`、`.cm-editor`/`.cm-content` 计算样式实时生效（`14–20px` / `1.5–1.9` / `sans·serif·mono` / `<=720px`↔全宽）且零 `active_rev` 递增零写盘、6 类损坏/越界/近界 JSON 安全回退及「恢复默认排版与布局」全量恢复。 |
| **跨计划兼容（§0 / AC-05 前置）** 不破坏 056/057 既有无头门禁 | **通过** | `F-03` 已修复：`tests/default-editor/056/v03-prefs-fallback-reset.test.mjs` 迁移为 `.jade-sash-left` 拖拽 `+24px` 调宽，实跑 `--plan 056` **4/4 PASS（129/129 断言）**。 |
| **SD-01 / SD-02 规范增量** | **冻结一致** | `docs/specs/editor-host-capabilities.md` §1.13 与 `docs/specs/theme-adoption.md` 与实际行为及 `--desktop-only` 限制完全一致；零 legacy `specs.json` 写入。 |

## 4. 实测记录（Round 2 本会话亲跑，2026-12-25）

1. `PATH="/usr/lib/chatgpt/resources:$PATH" CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-058/target AUTO_JADE_058_PORT=9587 AUTO_JADE_058_FRONT_PORT=5881 node scripts/editor-check.mjs --plan 058` → **4/4 PASS（112/112 断言）**：

| 用例 | 断言（实测 / 下限） | wallMs（Round 2 / Round 1） | ≤ 10000 ms |
| --- | --- | --- | --- |
| `058-v01-ribbon-topbar-sash-vue` | 34/34（≥28） | `4483 ms` / `4035 ms` | 是 |
| `058-v02-context-menus-vue` | 32/32（≥28） | `3467 ms` / `2817 ms` | 是 |
| `058-v03-status-bar-typography-vue` | 42/42（≥32） | `1694 ms` / `1394 ms` | 是 |
| `058-v04-native-unit` | 4/4（≥4） | `8 ms` / `7 ms` | 是 |

2. `PATH="/usr/lib/chatgpt/resources:$PATH" CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-058/target AUTO_JADE_056_PORT=9588 AUTO_JADE_056_FRONT_PORT=5882 node scripts/editor-check.mjs --plan 056` → **4/4 PASS（129/129 断言）**：

| 用例 | 断言（实测 / 下限） | wallMs | ≤ 10000 ms |
| --- | --- | --- | --- |
| `056-v01-workspace-focus-vue` | 37/37（≥32） | `5314 ms` | 是 |
| `056-v02-narrow-theme-zoom-vue` | 33/33（≥30） | `1533 ms` | 是 |
| `056-v03-prefs-fallback-reset` | 54/54（≥30） | `3951 ms` | 是 |
| `056-v04-native-layout-unit` | 5/5（≥5） | `701 ms` | 是 |

3. 原生内核单测（Round 1 直跑，`auto-ui@31cb8f9b` 未改动）：`cargo test -p auto-ui-runtime --features code-editor --lib -- plan058_ plan056_` → **7/7 PASS（0.74 s）**。

## 5. 独立对抗探针摘要（Round 1 + Round 2 重演）

- **P1（Sash 极限夹取 + 单次持久化 + 选区/排版守恒）**：通过。左 Sash 拖至 `-200px` 精确夹取 `180`，拖至 `+600px` 精确夹取 `420`；`pointermove` 期间 `/api/layout_prefs_set` 请求数为 `0`，`pointerup` 后精确 `1` 次；反向选区 `(20, 8)`、`active_rev = 0`、`dirty = false`、工作区零写盘且保留已有 `font_size: 20 / line_height: 1.5 / font_family: mono`；点击「恢复默认排版与布局」一次性恢复全部布局与排版默认。
- **P2（状态栏字数与实时光标边界）**：**通过**（Round 2 修复验证）。空文档 `""` → `0 字 · 0 字符`；YAML frontmatter → `3 字 · 7 字符 · 约 1 分钟阅读`；Emoji 文档 `'你好 😀 world 🎉'` → **`3 字 · 9 字符 · 约 1 分钟阅读`**（代理对不再双倍计数）；键盘 `ArrowDown×2 + ArrowRight×2` 实时驱动 `行 3, 列 3`。
- **P3（非活动文件右键重命名 + 脏标签批量关闭 + 紧凑视口菜单避让）**：**通过**（Round 2 修复验证）。活动页为 `dirA/alpha.ad` 时右键非活动文件 `dirA/beta.ad` →「重命名」弹出 **`现名：beta`** 与正确目标入链预览；脏标签 `dirA/beta.ad`（含未保存 `DIRTY_SENTINEL_`）在「关闭右侧标签」与「关闭其他标签」下均被安全保留且弹出未保存确认弹窗（`confirm_open = true`）；`800×320` 视口右下角 `(790, 310)` 触发右键菜单实际框 `[584, 100, 780, 259]` 严格不越界。
- **P4（后端 `layout_prefs_get` 损坏/越界/近界输入）**：通过。空文件、截断 JSON、错误版本 `99` 均返回 `ok: true, source: "fallback-corrupt", corrupt: true` 并回退默认；类型损坏排版字段与近界值均安全夹取且返回 `ok: true, clamped: true`。

## 6. 发现闭环记录

**当前无未关闭阻断发现。**

| ID | Round 1 问题 | Round 2 闭环验证（`auto-jade@048dfcb3`） |
| --- | --- | --- |
| **F-01**（阻断 · AC-02） | 非活动文件右键「重命名」弹窗错显活动页现名与入链预览，`RenameGo` 成功未清 `rename_target` | **已关闭**（`src/front/app.at` 新增 `rename_effective_path`/`rename_current_title`/`rename_display_title` 并在 `RenameGo` 成功清零；`058-v02` 与独立探针 P3 均验证通过） |
| **F-02**（阻断 · AC-03） | `status_bar.at` 按 UTF-16 码元切片导致 Emoji 代理对双倍计数（`7 字 · 11 字符`） | **已关闭**（`src/front/status_bar.at` 识别 UTF-16 代理对与 `U+FE0F`/`U+200D`；`058-v03` 与独立探针 P2 均验证 `'你好 😀 world 🎉' → '3 字 · 9 字符 · 约 1 分钟阅读'`） |
| **F-03**（阻断 · §0/AC-05） | `tests/default-editor/056/v03-prefs-fallback-reset.test.mjs:158` 仍点击已删 `.jade-left-w-inc` | **已关闭**（迁移为 `.jade-sash-left` 拖拽 `+24px` 调宽；`--plan 056` 4/4 PASS / 129/129 断言） |
| **O-1**（非阻断 · low） | `CtxTabCloseOthers`/`CtxTabCloseRight` 弹未保存确认框时仍调用 `store.FocusReturn()` | **已关闭**（已加 `if !.store.confirm_open` 守卫） |
| **O-2**（非阻断 · low） | `src/back/layout_prefs.at:537` 有效键存在性检查未含 `line_height_x100` | 保留为低风险非阻断观察（磁盘输出恒含 `version` 与 `line_height`，实际无影响） |

## 7. 规范增量与剩余限制

- **冻结规范增量**（已核对，交由 T-05 随合入发布）：
  - `SD-01`：`docs/specs/editor-host-capabilities.md` §1.13
  - `SD-02`：`docs/specs/theme-adoption.md`（PLAN-058 节）
  - `supersedes_spec_components`: `["docs/specs/editor-host-capabilities.md", "docs/specs/theme-adoption.md"]`；`new_spec_components`: `[]`；`touched_goals`: `["docs/analysis/2026-12-25-obsidian-feishu-notion-experience-roadmap.md#plan-058"]`。
- **剩余限制（如实保留，未冒签）**：原生 AV 桌面窗口实机指针拖拽与物理 DPI 渲染（`--desktop-only`）未在无头环境运行，不以无头证据外推。
- **待办门禁**：T-05（merge）归档合入并清理 `.wt/jade-058`。
