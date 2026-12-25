# PLAN-050 独立终审（T-04 · AC-04）

- plan_id: PLAN-050 · plan_revision: 2 · feature_name: 接通独立文件、桌面打开与另存为
- review_scope: **final**
- verdict: **pass**（AC-01..AC-03 由本审复跑的已提交用例、跨仓单测与自设探针共同实证；规范增量 SD-01/SD-02 与实际行为一致；已知无头平台限制如实保留；无阻断实现缺陷）
- 审阅日期：2026-12-25
- reviewed_commit：**`b69a137`**（`b69a137319`，单一实现提交，父 = 基点 `e564c8a`）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与实现/work 会话分离），仅对已提交树做只读复核；未修改任何实现或测试代码。本审写入仅两件：本评审文档与计划 §9 复审回执（documentation-only 提交）。
- 本会话亲测（非复用）：
  - **跨仓实现 diff 全量审读**：`auto-jade`（`e564c8a..b69a137`，25 文件，含 `pac.at`、`src/back/{api,wsys,drafts}.at`、`src/front/{app,editor_store,status_bar}.at`、`scripts/{file-assoc,regen-vue,start-editor}.mjs`、`docs/{RELEASE,specs/release-readiness,specs/editor-safety}.md`、`tests/default-editor/050/*`）、`auto-lang`（`68335d28d1..a67ac0c233`）、`auto-ui`（`a1e4b3e9..cead509c`）、`auto-os`（`c748e1d..7585020`）、`auto-explorer`（`24dbefd..2d2d609`）。
  - **无头选择器实跑**：`AUTO_JADE_050_PORT=9507 AUTO_JADE_050_FRONT_PORT=5081 node scripts/editor-check.mjs --plan 050` → **4/4 PASS（143/143 断言）**，逐案耗时见 §4.1。
  - **跨仓定向单测实跑**：`a2r-std` `process`（2/2）、`auto-ui-compiler` `normalize_opens_accepts_csv_and_bracket_list_for_auto_jade`（1/1）、`auto-ui-runtime` `map_window_dnd_event_forwards_hover_drop_and_cancel`（1/1，`--features linux-x11`）、`auto-os` `test_m35_linux_inventory.py`（9/9 OK），数字见 §4.2。
  - **自设独立探针实跑**（不在已提交用例内，§5）：4 组 28 项断言全过——另存至自身路径拒绝（`exists`）、`.ad` → `.md` 反向改后缀保留 UTF-8 BOM + CRLF + `[[双链]]` 逐字节不变、`file-assoc.mjs` 保留 `mimeapps.list` 无关 MIME（`text/plain`）与 `[Added Associations]` 节、`startup_open` 跨 `\u0001`/`AUTO_OPEN_PATH`/预入队三源去重保序、带 `AUTO_JADE_WORKSPACE` 时保持非独立工作区模式。
- 复用证据（如实标注）：制备物（生成后端二进制 `.wt/jade-050/target/debug/auto-jade-b5f9c33e-back` 与 `gen/front/vue`）为 work 预生成，本审按 mtime 与 sha256 核对新鲜度（§2），未重建；work 原始证据路径 `/home/zpm/autostack/plan-artifacts/plan-050/evidence/` 已核实存在且与本审复跑数字互证一致。
- 未运行：原生 AV 窗口真机文件管理器双击冷/暖拉起、系统 `rfd` 原生模态对话框交互与 Windows 关联（本环境为无头 Linux aarch64，§7 如实保留）；全量 gate、完整 UI 矩阵及历次计划累计回归（§6 明确禁止，归 PLAN-057 T-05）。
- 机器占用：实跑前 `/proc/loadavg` = `6.70 7.57 8.67`，端口 `9507/9508/9509/5081` 开跑前 `ss` 核空，收尾核无残留 `auto-jade-*-back`/`vite` 进程。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-050/`，五仓均位于分支 `plan-050-dev`。审阅前与审阅测试完成后各核一次 `git status --short`，五仓均干净（`.results/` 与 `.runtime` 在 `tests/default-editor/050/.gitignore`，不入库）。

| 仓 | 角色 | 基点 | 受审 HEAD | 状态 |
| --- | --- | --- | --- | --- |
| `auto-jade` | 牵头受审仓 | `e564c8a` | **`b69a137`**（`b69a137319`） | 干净 |
| `auto-lang` | 跨仓依赖（`a2r-std::process::args`） | `68335d28d1` | **`a67ac0c233`** | 干净 |
| `auto-ui` | 跨仓依赖（`normalize_opens` / Iced DnD） | `a1e4b3e9` | **`cead509c`**（`cead509c0b`） | 干净 |
| `auto-os` | 外部登记（`apps.manifest`） | `c748e1d` | **`7585020`**（`758502029b`） | 干净 |
| `auto-explorer` | 外部桌面分派（`app_for_ext_with`） | `24dbefd` | **`2d2d609`**（`2d2d609e4e`） | 干净 |

- 制备物身份：
  - 生成后端 `/home/zpm/autostack/.wt/jade-050/target/debug/auto-jade-b5f9c33e-back`，mtime `2026-12-25 13:59` 晚于最晚后端源 `src/back/api.at`（`13:46:00`），sha256 前缀 `33394ded`（全值 `33394ded6a02eb930f16e7e44f83b77de7cb7c201254aa782f326b949229cea2`）；`tests/default-editor/050/lib/backend.mjs` 对早于 `src/back/*.at` 的二进制以具名 preparation failure（exit 3）拒绝，用例体内无隐式编译。
  - 生成 Vue `gen/front/vue/src/{App.vue,stores/useEditorStore.ts,vm-natives.ts}` mtime `13:58:51`–`14:00:07`，均晚于 `src/front/{app,editor_store}.at`（`13:47:58`–`13:49:49`）。
- 语义基线：PLAN-050 r2（`docs/plans/050-standalone-open-and-save-as.md`）§5 详细设计与规范增量、§6 验证表、§7 验收标准。
- legacy `specs.json`：`find` 全树核实为零，无任何写入。

## 3. 验收 → 证据映射

### 3.1 AC-01（work，V-01）冷暖和拖放逐后缀通过，独立文件不依赖知识库 — **通过**
- **后端独立判定与零目录污染（`src/back/{api,wsys,drafts}.at`）**：
  - `is_standalone_env()` 在 `AUTO_JADE_STANDALONE=1` 或（`AUTO_JADE_WORKSPACE==""` 且存在 `AUTO_OPEN_PATHS` / `AUTO_OPEN_PATH` / `AUTO_JADE_OPEN_QUEUE`）时返 `true`；指定工作区时返 `false`（探针 P4 验证）。
  - `user_data_dir()`（与 `drafts.at::d_data_dir()` 同序）将独立模式下的 `recents.txt`、`open-queue.txt`、`drafts/v1/`、`drafts/x1/` 全部导向用户数据目录，绝不在被打开文件父目录或进程 cwd 下建 `.auto-jade/`。
  - `startup_open_paths_impl()` 与 `open_queue_push_impl()` / `open_queue_drain_impl()` 汇总并按序去重 `AUTO_OPEN_PATHS`（`\n`/`\u0001`）、`AUTO_OPEN_PATH` 与运行中队列，消费后清空队列。
- **前端消费、去重、拖放与跨仓入口（`pac.at`、`src/front/{app,editor_store,status_bar}.at`、`scripts/{start-editor,regen-vue}.mjs`、`auto-lang`/`auto-ui`）**：
  - `App.Init` 优先消费 `is_standalone()` 与 `startup_open()`；独立模式跳过 `TreeRefresh`/`LinksRefreshOf`/`TagsRefresh`/`MentionsRefreshOf`/`LcRecoverRun`，隐藏左侧 `EXPLORER` 栏并在状态栏与活动标签展示「独立文件」。
  - 重复打开（含非规范路径 `//`、`/./`）经 PLAN-045 `tab_ident` 去重，仅激活已有标签，不重置脏缓冲与草稿。
  - 拖放支持多文件去重打开与 `FilesHoveredLeft`/`dragleave` 取消零副作用；`auto-ui` `desktop_host.rs`/`desktop_rq.rs` 已接通 Iced `FileHovered`/`FileDropped`/`FilesHoveredLeft` 至 `InputMsg`（`ace_node_desktop.rs` 已有对应 `dispatch_named`）；`pac.at` 声明 `opens: ".md,.ad"`，`auto-ui-compiler::normalize_opens` 同时兼容逗号串与方括号列表；`auto-lang` `a2r-std::process::args()` 补齐启动参数读取。
- **证据**：`050-v01-backend`（32/32，含 `中文 甲.md`/`中文 乙.ad`/`队列 丙.md`、零 `.auto-jade`、队列推拉与重启恢复库外草稿）、`050-v02-save-as-store`（重复开脏页保护）、`050-v02-vue`（无头 Chromium 独立启动隐藏 EXPLORER、取消拖放、多文件去重拖入）、探针 P3/P4，以及 `a2r-std`/`auto-ui-compiler`/`auto-ui-runtime` 三项 Rust 单测。原生 AV 真实桌面管理器双击留待真机桌面会话（§7）。

### 3.2 AC-02（work，V-02）成功才切换，失败不污染原件和其他标签，下载不会伪报写回 — **通过**
- **另存为安全状态机（`src/front/editor_store.at::SaveAsTo`、`src/front/app.at` `file.save-as` / `Ctrl+Shift+S`）**：
  - 经 `tab_ident` 规范目标路径；空路径（取消）返回 `cancelled`、零写盘；目标已在另一标签打开（`tab_uid != uid && path == dst`）前置于写盘拒绝（`target-open`），不污染另一标签或文件。
  - 经 PLAN-044 `write_source_versioned(dst, "", save_body, "create")` 排他新建：目标已存在（含并发突现与自身路径）返 `exists`，只读目录返 `failed`，均保持原标签 `path`/`key`/`dirty`、原文件字节及旧草稿 `doc_id`/`draft_seq` 完整不变。
  - 仅在后端返回 `saved` 后：结算旧草稿并清空 `doc_id`（使后续编辑按新路径重新分配草稿身份）、切换标签 `path`/`key`/`title`/`original_body`/`disk_version`、按 `body != original_body` 重算 `dirty`、前插新路径至 `recents.txt`，原文件磁盘字节零变动。
  - 变更后缀（`.md` ↔ `.ad`）逐字节写当前缓冲，不执行隐式格式转换或改写（`050-v02-save-as-store` 验 `.md` → `.ad` CRLF+`[[字面双链]]`；探针 P1 补验 `.ad` → `.md` UTF-8 BOM + CRLF + `[[双链]]` 逐字节相等及自身路径 `exists` 拒绝）。
- **Vue 浏览器导入与导出副本分列（`WebImportLoad` / `ExportCopy` + `scripts/regen-vue.mjs`）**：
  - 真实 `<input type="file">` 导入为独立内存标签（`path=""`，保留 `import_name`）。
  - `ExportCopy` 触发真实浏览器 Blob 下载，显式置 `save_result="exported-copy"` 与 `save_note="导出副本（原路径未写回）：..."`，绝不包含「已保存」，不修改 `original_body`、不清 `dirty`、不触碰原磁盘文件。
- **证据**：`050-v02-save-as-store`（53/53）、`050-v02-vue`（19/19，含 Playwright 真实 `download` 事件校验实际下载字节与建议文件名）、探针 P1（12/12）。

### 3.3 AC-03（work，V-03）两种格式可以分别采用和撤销，无真实用户配置变化 — **通过**
- **隔离 XDG 管理脚本（`scripts/file-assoc.mjs`）**：
  - 缺 `--home` 时默认拒跑（exit 2），阻断误触真实 `~/.config/mimeapps.list`。
  - `install` 仅写隔离目录下 `auto-jade.desktop` 与 `auto-jade-autodown.xml`，不修改 `[Default Applications]`。
  - `opt-in --ext .md` / `.ad` 首次改写前分后缀记录原处理器或 `'none'` 未关联态；切 `.md`（含切至第三方程序 `custom-other.desktop`）不动 `.ad`，单后缀 `rollback` 仅还原对应后缀，`uninstall` 还原全部受改后缀（含原有未关联态并清理空 `mimeapps.list`）并移除候选文件。
- **跨仓外部登记与默认保持**：
  - `auto-os/apps.manifest` `jade-edit`（`../auto-jade`）补 `opens: [".md", ".ad"]`，不改条目数或其他默认处理器（`test_m35_linux_inventory.py` 9/9 OK）。
  - `auto-explorer` `fs_util.at::app_for_ext_with` 仅在显式设 `AUTO_EXPLORER_EXT_APPS` 时按后缀覆盖，缺省保持 `app_for_ext`（`.md` → `041-auto-edit`，`.ad` → 空）不变。
- **证据**：`050-v03-assoc-rollback`（39/39，含双隔离账户、预关联与未关联基线、真实用户 `mimeapps.list` 字节前后一致断言与跨仓对齐检查）+ 探针 P2（12/12，验证 `mimeapps.list` 内无关 `text/plain` 与 `[Added Associations]` 全程保留）。

### 3.4 AC-04（review）独立核验 — **本文**
- AC-01..AC-03 全部独立复核（五仓 diff 审读 + 4 项无头选择器复跑 + 4 项跨仓定向单测复跑 + 4 组 28 项自设探针）；无阻断缺陷，非阻断观察见 §6。

## 4. 实测记录（本会话亲跑，2026-12-25）

### 4.1 无头选择器实跑

命令：`AUTO_JADE_050_PORT=9507 AUTO_JADE_050_FRONT_PORT=5081 node scripts/editor-check.mjs --plan 050`（Node `/usr/lib/chatgpt/resources/node`）→ **4/4 PASS（143/143 断言）**。

| 用例 | 断言（实测 / 清单下限） | 本体 wallMs（本次 / work 回执） | ≤10s |
| --- | --- | --- | --- |
| `050-v01-backend` | 32/32（≥24） | 131 / 123 | 是 |
| `050-v02-save-as-store` | 53/53（≥42） | 89 / 90 | 是 |
| `050-v02-vue` | 19/19（≥18） | 1987 / 2015 | 是 |
| `050-v03-assoc-rollback` | 39/39（≥30） | 911 / 1308 | 是 |

- 与 work 回执逐案断言数完全一致（32/53/19/39），每案本体均远低于 10 s 上限；`--list` 核对列出恰好 4 案；收尾核 `9507/9508/9509/5081` 端口与进程全清。

### 4.2 跨仓定向单测实跑

| 仓 | 命令 | 结果 |
| --- | --- | --- |
| `auto-lang` | `cargo test -p a2r-std process` | **2/2 passed**（含 `args_matches_current_process_argv`） |
| `auto-ui` | `cargo test -p auto-ui-compiler normalize_opens_accepts_csv_and_bracket_list_for_auto_jade` | **1/1 passed** |
| `auto-ui` | `CARGO_TARGET_DIR=.../target cargo test -p auto-ui-runtime --features linux-x11 --lib map_window_dnd_event_forwards_hover_drop_and_cancel` | **1/1 passed**（0.86 s） |
| `auto-os` | `python3 -m unittest discover -s auto-os/scripts/tests -p "test_m35_linux_inventory.py"` | **9/9 OK**（2.685 s） |

## 5. 独立探针（本审自设，不在已提交用例内）

驱动：复用同套预编译后端、生成 `EditorStore` 与 `scripts/file-assoc.mjs`，临时目录在 `/tmp/plan050-review-probe`（跑完即清，不入库）。**28/28 断言通过**。

| 组 | 场景（已提交用例未覆盖的边界） | 结果 |
| --- | --- | --- |
| P1 | 另存至当前活动文档自身路径 → `exists` 拒绝、原件/脏标/草稿不损；反向改后缀 `.ad` → `.md` 含 UTF-8 BOM + CRLF + `[[双链]]` 逐字节一致、零 `.auto-jade` | 12/12 通过 |
| P2 | 预含 `text/plain=gedit.desktop` 与 `[Added Associations]` 的 `mimeapps.list` 经 `install` → `opt-in`（`.md`/`.ad`）→ `rollback --ext .ad` → `uninstall` 全程保留无关 MIME 与无关节 | 12/12 通过 |
| P3 | `startup_open` 同时消费 `\u0001` 分隔 `AUTO_OPEN_PATHS`、`AUTO_OPEN_PATH` 与预写 CRLF `open-queue.txt`，按序去重并清空队列 | 3/3 通过 |
| P4 | 同时设置 `AUTO_JADE_WORKSPACE` 与 `AUTO_OPEN_PATH`（无 `AUTO_JADE_STANDALONE=1`）时 `is_standalone` 保持 `false`，不误切独立模式 | 1/1 通过 |

## 6. 发现

**无阻断发现。** 独立探针、跨仓单测与选择器复跑均未复现原文件污染、目录建库、脏页覆盖、虚假保存或真实用户配置改写。

### 非阻断观察
- **O-1**（low · 代码整洁）：`src/front/app.at` 的 `widget App` `on { ... }` 块中，PLAN-050 新增的 10 个 handler（`.ActSaveAs` 至 `.DrainOpenQueue`）在 `3666–3765` 行（`.ActSave` 后）与 `5140–5239` 行（`.ConflictSaveCopy` 后）各出现了一套完全相同的副本（系替换两处相同 5 行刷新块所致）。由于 `auto-ui-compiler` 用 map 收录 handler，后份覆盖同名同内容的前份，生成的 `gen/front/vue/src/App.vue` 仅含唯一一份函数定义（已核实），无功能影响；建议后续维护时删除 `5140–5239` 行重复段。
- **O-2**（low · 原生对话框取消体验）：`app.at::ActSaveAs` 在 `dialog_save(sug)` 返回 `""` 时会转开内置另存弹层（供 Vue 无原生对话框路径使用）。未来在真机桌面会话接通原生 `rfd` 对话框后，用户在系统框点取消同样返回 `""`，将再弹出内置框（零写且可再取消，不损安全不变量）；后续做真机 `--desktop-only` 复验时可按宿主区分原生取消与 Vue 兜底弹层。
- **O-3**（low · 工作区模式内存态同步）：`EditorStore.SaveAsTo` 成功后已直写后端 `recents.txt`，但 `App` 侧内存态 `.recent_paths` 与工作区树未在 `ActSaveAs`/`SaveAsGo` 内即刻刷新（独立模式无树，后端持久化一致；下一次打开或刷新同步）。
- **O-4**（info · `file-assoc.mjs` 多候选项行）：`getDefaultHandler` 仅提取 `[Default Applications]` 值中分号分隔的首个 `.desktop` ID；若原配置行带多个回退项（`a.desktop;b.desktop;`），回退还原主处理器 `a.desktop`。

## 7. 剩余限制（如实保留，未冒签）

- 本轮与本审均在无头 Linux aarch64 环境下完成：真实 Linux/Windows 桌面文件管理器双击冷/暖拉起原生 AV 窗口、系统 `rfd` 原生文件对话框交互及 Windows 关联均未实机执行（对应 `--desktop-only` 留待真机隔离桌面会话复验并回填）。
- `auto-explorer` 的 `app_for_ext_with` 与 `auto-os/apps.manifest` 已完成静态与单测对齐，真实 AutoOS 桌面会话下的双击端到端拉起归真机桌面复验与 PLAN-057 T-05 最终验收。
- 未运行全量 gate、完整 UI 矩阵或历次计划累计回归（PLAN-057 T-05 才执行）；未重建任何制备物（新鲜度按 mtime 与 sha256 核对）。

## 8. 冻结文档增量（受审提交内）与待办门

- **`docs/specs/release-readiness.md` §7（SD-01）**：逐句核对成立——独立单文件优先入口、零 `.auto-jade/` 污染与用户数据目录分流、重复打开/拖放取消保护、候选安装不劫持默认与 `.md`/`.ad` 独立自选回退、`auto-explorer` 缺省保留 `041-auto-edit`，以及 §7.5 如实列明已实测与未实测真机边界。
- **`docs/specs/editor-safety.md` §7（SD-02）**：逐句核对成立——排他新建与前置保护（取消/`target-open`）、失败保持不变量（`exists`/`failed`/`unknown`）、成功后才切身份/结算旧草稿/更新 recents、变更后缀零隐式改写，以及 Vue 导入与导出副本诚实分列（`exported-copy`、绝不伪报「已保存」、保持 `dirty=true`）。
- **`docs/RELEASE.md` §6**：跨仓提交基线（`a67ac0c233` / `cead509c` / `7585020` / `2d2d609`）与 `scripts/file-assoc.mjs` 隔离操作命令核对无误。
- **merge（T-05）待办门**：① 归档版本与受审版本一致（本审提交为 documentation-only，实现仍为 `b69a137`，跨仓仍为 §2 表所列精确提交）；② 按串行顺序合入五仓并更新路线表 `docs/analysis/2026-12-22-default-editor-roadmap.md#plan-050` 与架构已支持范围（保留未实机限制）；③ 归档 PLAN-050 并记录关闭回执。

## 9. 结论

`reviewed_commit` **`b69a137`**（及跨仓基线 `auto-lang` `a67ac0c233`、`auto-ui` `cead509c`、`auto-os` `7585020`、`auto-explorer` `2d2d609`）满足 AC-01..AC-03：4 项无头选择器用例 143/143 断言本审复跑全绿且均 ≤ 10 s（§4.1），4 项跨仓定向单测全绿（§4.2），4 组独立探针 28/28 断言补验边界全绿（§5）；SD-01/SD-02 规范增量逐句成立且未写 legacy `specs.json`（§8）；无头平台限制如实保留（§7）。verdict = **pass**，计划置 `status: reviewed`、`current_step: 4`、勾选 T-04，交 T-05（merge）执行合入与归档。
