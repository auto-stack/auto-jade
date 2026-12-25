# PLAN-055 独立终审（T-04 · AC-04）

- plan_id: PLAN-055 · plan_revision: 2 · feature_name: 提供本地版本历史、差异比较与恢复副本
- review_scope: **final**
- verdict: **pass**（AC-01..AC-03 由本审复跑的已提交选择器用例、全量 diff 审读、视觉截图核验与 4 组独立探针共同实证；规范增量 SD-01/SD-02 与实际行为一致；无头与平台限制如实保留；无阻断实现缺陷）
- 审阅日期：2026-12-25
- reviewed_commit：**`a2a93d1`**（实现提交，父 = 基点 `7a85b46`；另含文档回执提交 `ffb43c2`，不改动任何实现代码）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与实现/work 会话分离），仅对已提交树做只读复核；未修改任何实现或测试代码，未执行合入。本审写入仅两件：本评审文档与计划 §9 复审回执（documentation-only 提交）。
- 本会话亲测（非复用）：
  - **实现 diff 全量审读**：`auto-jade`（`7a85b46..a2a93d1`，19 文件，含 `src/back/{history,versioned_save,lifecycle,api}.at`、`src/front/{history_panel,editor_store,app,status_bar}.at`、`docs/specs/{draft-recovery,editor-safety}.md`、`tests/default-editor/055/*`），并核对全部只读兄弟仓零改动。
  - **无头选择器实跑**：`PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_JADE_055_PORT=9557 AUTO_JADE_055_FRONT_PORT=5581 AUTO_JADE_055_BACK_BIN=/home/zpm/autostack/.wt/jade-055/target/debug/auto-jade-8c139880-back node scripts/editor-check.mjs --plan 055` → **3/3 PASS（128/128 断言）**，逐案耗时见 §4。
  - **视觉界面实核**：直读 `plan-artifacts/plan-055/v02-history-diff.png` 核验右侧 `HISTORY` 栏、双栏只读差异对齐、章节标题上下文、焦点隔离状态栏提示及草稿隔离脚标。
  - **自设独立探针实跑**（不在已提交用例内，§5）：4 组 **34/34** 断言全过——跨 `replace-no-history` 还原后的内容级去重（`dedup`）、`move_page` 目录迁移身份与 `origin_path` 继承及迁移后追加保存、库外绝对路径隔离落 `<data>/history/v1/`（`scope=x`、文件旁零 `.auto-jade/`）、`replace-no-history` 仍强制执行 PLAN-044 冲突门、`body-missing` 损坏诊断与清理保留，以及 >220 行超大差异块级退化路径。
- 复用证据（如实标注）：制备物（生成后端二进制 `.wt/jade-055/target/debug/auto-jade-8c139880-back` 与 `gen/front/vue`）为 work 预生成，本审按 mtime 与 sha256 核对新鲜度（§2），未重建；work 原始证据 `/home/zpm/autostack/plan-artifacts/plan-055/{055-v01-history-backend,055-v02-diff-restore-vue,055-v03-quota-corrupt-isolation}.json` 与 `v02-history-diff.png` 已核实存在并与本审复跑断言数完全一致。
- 未运行：原生 AV 桌面窗口真机交互（无头环境限制，§7 如实保留）；macOS/Windows 路径与多会话并发写同一历史库；全量 gate、完整 UI 矩阵及历次计划累计回归（§6 明确禁止，归 PLAN-057 T-05）。
- 机器占用：实跑前 `/proc/loadavg` = `1.80 4.91 6.39`，端口 `9557/9558/9559/5581` 开跑前与收尾均 `ss` 核空，收尾无残留 `auto-jade-8c139880-back`/`vite` 进程。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-055/`，牵头仓 `auto-jade` 位于分支 `plan-055-dev`；审阅前与全部测试执行完毕后各核一次 `git status --short`，所有仓库均干净（`.results/` 与 `.runtime/` 已列于 `tests/default-editor/055/.gitignore`，不入库）。

| 仓 | 角色 | 基点 | 受审 HEAD | 状态 |
| --- | --- | --- | --- | --- |
| `auto-jade` | 牵头受审仓 | `7a85b46` | **`a2a93d1`**（实现） / `ffb43c2`（work 文档回执） | 干净 |
| `auto-down` | 只读兄弟仓（零改动） | `9805c15` | `9805c15` | 干净 |
| `auto-lang` | 只读兄弟仓（零改动） | `1f185ec173` | `1f185ec173` | 干净 |
| `auto-ui` | 只读兄弟仓（零改动） | `cead509c` | `cead509c` | 干净 |
| `auto-web` | 只读兄弟仓（零改动） | `f5ea253` | `f5ea253` | 干净 |
| `auto-parser` | 只读兄弟仓（零改动） | `29008d4` | `29008d4` | 干净 |

- 制备物身份：
  - 生成后端 `/home/zpm/autostack/.wt/jade-055/target/debug/auto-jade-8c139880-back`，mtime `2026-12-25 14:19:47 +0800` 晚于最晚后端源 `src/back/history.at`（`14:19:13 +0800`），sha256 `f5316a4489d6e0dfb27ed44d79a82453c3e0bb73550269ba395a9f87c4ba415c`；`tests/default-editor/055/lib/backend.mjs` 在未显式指定二进制时自动拒用早于源文件的产物（exit 3），用例体内零隐式编译。
  - 生成 Vue `gen/front/vue/src/{App.vue,stores/useEditorStore.ts}` mtime `2026-12-25 14:29:08 +0800`，晚于 `src/front/*.at`。
- 语义基线：PLAN-055 r2（`docs/plans/055-local-version-history.md`）§5 详细设计与规范增量、§6 验证表、§7 验收标准。
- legacy `specs.json`：`find` 全树核实为零，无任何写入。

## 3. 验收 → 证据映射

### 3.1 AC-01（work，V-01）历史跨重启可验证，改名继承但另存不混同 — **通过**
- **两阶段暂存与提交验证（`src/back/versioned_save.at`、`src/back/history.at`）**：
  - `write_source_versioned_impl(replace)` 在替换前读盘校验 `expected_version` 与 `pre[3] != body`；无改动与版本冲突直通 `fs.versioned_write`，零暂存与零虚构记录。
  - `h_stage_before_save` 写入 `v%05d.body` 并读回逐字节比对、记录 `len`/`slen`/文件面 `SHA-256`，再写 `v%05d.meta`（`status=staged`、`owner=auto-jade-history`）并读回确认；与最新有效已提交记录逐字节相同时返回 `dedup` 去重（探针 P1 实证）。
  - 仅在 `fs.versioned_write` 返回 `saved` 后调用 `h_commit_stage`，改写为 `status=committed` 并执行 `h_verify_entry` 全量读回复核（`owner`/`schema`/`doc`/`status`/`len`/`slen`/`SHA-256`）通过后才正式发布；磁盘保存未成功时 `h_abort_stage` 回滚清除暂存。
  - 历史暂存/配额失败返回 `history-warn` 与「本次无历史保护」说明（不静默覆盘），取消保留原盘，显式继续走 `replace-no-history` 并如实标注 `history-warn:本次无历史保护`（探针 P4 实证 `replace-no-history` 仍受 PLAN-044 版本冲突保护）。
  - 关闭开关（`AUTO_JADE_HISTORY_ENABLED=0`）不影响正常保存与草稿检查点/结算。
- **改名继承与另存独立身份（`src/back/lifecycle.at`、`src/back/history.at::h_remap`、`src/back/versioned_save.at`）**：
  - `lifecycle.at::lc_execute` 在每条 `xfer` 搬运成功后调用 `h_remap(old, new_rel)`（覆盖 `rename_page`/`move_page`/`rename_dir`/`move_dir`），保持同一 `doc` ID 与 `origin_path`、更新 `current_path`；后续编辑继续追加至同身份（探针 P2 实证）。
  - 另存为走 `mode=create` 不调用 `h_remap`，首次改写新档分配全新 `h%04d` 身份与独立 `origin_path`。
- **证据**：`055-v01-history-backend`（54/54，含 A→B→C 逐字节恢复、重复 C 零冗余、冲突/写失败零虚构、历史写失败取消与显式继续、关闭开关、改名继承与另存独立、跨重启逐字节校验）+ 探针 P1/P2/P3/P4。

### 3.2 AC-02（work，V-02）恢复不破坏当前工作，实际写回经过版本检查 — **通过**
- **历史面板、只读双栏差异与焦点隔离（`src/front/{history_panel,app,editor_store,status_bar}.at`、`src/back/history.at::h_diff`）**：
  - `HistoryPanel` 与 `App` 右侧栏展示版本号、时间、路径、大小、配额统计与「损坏诊断」徽标；选中有效版本时调用 `history_diff`（含章节标题上下文）与 `history_pin(entry_id, true)`，打开双栏只读差异视图并置 `src_show = false` 严格隐藏主 `code_editor`（状态栏同步显示「历史对比（只读）」）；关闭对比、切换标签或恢复副本时自动解除 pin 并恢复编辑区，原脏缓冲零改动。
- **恢复为新副本与写回原文件冲突保护（`src/front/editor_store.at`）**：
  - `HistoryRestoreCopy` 经 `history_read` 逐字节取回历史正文，新建独立未命名脏标签（`path=""`、`original_body=""`、标题带 `（历史副本 #N）`），原脏标签与磁盘原文件均逐字节不动；副本可经 PLAN-050「另存为…」排他新建并重开。
  - `HistoryWriteBackOpen` → 确认弹层 → `HistoryWriteBackGo` 携带活动标签持有的 `disk_version` 调用 PLAN-044 `write_source_versioned(path, expected_version, hist_body, "replace")`；磁盘被外部修改时返回 `conflict` 并拉起 PLAN-044 冲突保护对话框，外部磁盘字节与当前脏页缓冲完整保留。
- **证据**：`055-v02-diff-restore-vue`（30/30，无头 Chromium 端到端覆盖面板、pin 落盘与释放、焦点隔离、标题上下文、恢复副本与另存重开、外部改盘写回触发 044 冲突对话框、损坏条目诊断徽标与拒读横幅）+ 视觉核验 `v02-history-diff.png`。

### 3.3 AC-03（work，V-03）容量策略可预期，历史清理不碰草稿和原件 — **通过**
- **可预期配额淘汰与保护顺序（`src/back/history.at::h_commit_stage`、`h_prune_root`）**：
  - 仅在 `h_verify_entry == "ok"` 确认新提交可读后才执行 `h_prune_root`，并保护当次 `(keep_doc, keep_seq)` 与全部 `p%05d.pin` 占用条目免删；单条字节即超 `max_bytes` 时暂存阶段即返回 `err:history-quota-fail`（触发 `history-warn`，绝不伪造已保护）。
  - 单文档上限（默认 20，可由 `AUTO_JADE_HISTORY_MAX_PER_DOC` 覆盖）与全局字节上限（默认 512 MiB，可由 `AUTO_JADE_HISTORY_MAX_BYTES` 覆盖）均按最旧优先淘汰。
- **损坏诊断、中断暂存与严格隔离（`src/back/history.at`）**：
  - `h_delete_owned_entry` 仅删 `owner=auto-jade-history` 且非占用、非损坏的自建条目，绝不删异物文件、绝不触碰 `.auto-jade/drafts/`、库外草稿库或用户源文件。
  - 损坏条目（`sha-mismatch`/`slen-mismatch`/`body-missing` 等）保留在 `history_list`（`corrupt: true, reason: ...`），`history_read`/`history_diff` 拒返损坏字节，`history_prune` 不崩溃且不静默销毁诊断信息。
  - `stage-crash` 遗留的 `status=staged` 残件在重启后不列为有效提交（`staged_count: 1, valid_count: 0`），并可由 `history_prune` 干净回收；`prune-fail` 如实回报 `ok: false` 与警告且保存信封携带 `history-warn:`。
- **证据**：`055-v03-quota-corrupt-isolation`（44/44，含草稿目录前后全文件逐字节比对、异物文件与源文件校验、配额/pin/超限/损坏/暂存崩溃/清理失败全弧）+ 探针 P3/P4。

### 3.4 AC-04（review）独立核验 — **本文**
- AC-01..AC-03 全部独立复核（全量 diff 审读 + 3 项无头选择器复跑 + 截图核验 + 4 组 34 项独立探针）；无阻断缺陷，非阻断观察见 §6。

## 4. 实测记录（本会话亲跑，2026-12-25）

命令：`PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_JADE_055_PORT=9557 AUTO_JADE_055_FRONT_PORT=5581 AUTO_JADE_055_BACK_BIN=/home/zpm/autostack/.wt/jade-055/target/debug/auto-jade-8c139880-back node scripts/editor-check.mjs --plan 055`（Node `v24.24.0`）→ **3/3 PASS（128/128 断言）**。

| 用例 | 断言（实测 / 清单下限） | 本体 wallMs（本次 / work 回执） | ≤10s |
| --- | --- | --- | --- |
| `055-v01-history-backend` | 54/54（≥40） | 515 / 509 | 是 |
| `055-v02-diff-restore-vue` | 30/30（≥30） | 2395 / 2248 | 是 |
| `055-v03-quota-corrupt-isolation` | 44/44（≥35） | 487 / 418 | 是 |

- 与 work 回执逐案断言数完全一致（54/30/44），单项耗时均远低于 10 s 上限；`--list` 核对列出恰好 3 案；收尾核 `9557/9558/9559/5581` 端口与进程全清。

## 5. 独立探针（本审自设，不在已提交用例内）

驱动：复用同套预编译后端 `/home/zpm/autostack/.wt/jade-055/target/debug/auto-jade-8c139880-back`，隔离端口 `9566`，临时目录 `/tmp/plan055-review-probe`（跑完即清，不入库）。**34/34 断言通过**。

| 组 | 场景（已提交用例未覆盖的边界） | 结果 |
| --- | --- | --- |
| P1 | 内容级去重：`A→B` 记 `A`，经 `replace-no-history` 退回 `A`，再 `A→C` 触发 `h_stage_before_save` `dedup` 保持 1 条且字节为 `A` | 4/4 通过 |
| P2 | `move_page` 跨目录移动后 `doc` ID 与 `origin_path` 保持不变、`current_path` 更新，随后再保存追加至同一 `doc` 且新条目保留 `origin_path` | 10/10 通过 |
| P3 | 库外绝对路径保存隔离落 `<AUTO_JADE_DATA_DIR>/history/v1/`（`scope=x`），文件旁零 `.auto-jade/`，`history_list`/`history_read`/`history_diff`（含章节标题上下文）全通 | 10/10 通过 |
| P4 | `replace-no-history` 携带陈旧版本仍触发 044 `conflict` 且不改盘；删除库外 `.body` 精确报 `body-missing` 且 `history_prune` 不崩不删；240 行超大差异走块级退化路径 < 2s 正常返回 | 10/10 通过 |

## 6. 发现

**无阻断发现。** 全量 diff 审读、选择器复跑、截图核验与 4 组独立探针均未复现虚构版本、焦点泄漏、脏页/原盘破坏、写回绕过冲突门或草稿/异物误删。

### 非阻断观察
- **O-1**（low · 双库清理汇总计数）：`src/back/history.at::h_prune()` 在工作区历史根（`wr`）与库外历史根（`xr`）同时存在且均清理成功时，两库均实际执行清理且任一失败都会回报 `ok:false`，但成功时返回的 JSON 计数直接取 `r1`（未把 `r2` 的 `deleted`/`cleaned_staged`/`total_bytes` 累加进同一返回值；`h_status()` 已正确汇总双库）。
- **O-2**（low · 写回成功后的旧草稿结算）：`src/front/editor_store.at::HistoryWriteBackGo` 在写回原文件成功（`status == "saved"`）后已同步正文/基准/版本并释放 pin，但未结算该标签此前可能存在的未保存草稿检查点（安全保守——重启不会丢失此前未保存草稿，会在待恢复面板以 `changed` 来源可见；后续可按需决定是否同步结算）。
- **O-3**（low · 打开对比后与点击恢复间的瞬时损坏窗口）：`src/front/editor_store.at::HistoryRestoreCopy` 依赖 `HistoryPick` 时设定的 `.history_diff_error == ""`，对 `history_read` 返回空串未额外区分「空文件历史」与「选定后瞬时损坏」；常规路径在 `HistoryPick` 阶段已被 `history_diff` 拦截，无安全破坏。

## 7. 剩余限制（如实保留，未冒签）

- 原生 AV 桌面窗口未在无头 Linux aarch64 环境下自动拉起真机窗口交互（与 PLAN-050 同口径，前后端同源 `.at`、共享生成 Rust 后端与无头 Chromium Vue 轨已实证；真机桌面交互归后续桌面会话 / PLAN-057 T-05）。
- macOS / Windows 路径与多会话并发写同一历史库未实测。
- 超大文件（变更窗口 > 220 行）差异比较按设计退化为块级删除/新增展示以保证响应时延（探针 P4 已实证其稳定与响应速度）。
- 未运行全量 gate、完整 UI 矩阵或历次计划累计回归（§6 明确禁止，归 PLAN-057 T-05）。

## 8. 冻结文档增量（受审提交内）与待办门

- **`docs/specs/draft-recovery.md` §6（SD-01）**：逐句核对成立——三域严格区分（内存撤销 / 草稿 `.auto-jade/drafts/v1/`+`<data>/drafts/x1/` / 历史 `.auto-jade/history/v1/`+`<data>/history/v1/` 及 `AUTO_JADE_HISTORY_DIR`）、两阶段暂存提交与 `h_remap` 改名继承/另存独立、默认配额（20 / 512 MiB）与 `AUTO_JADE_HISTORY_ENABLED=0` 开关、确认新记录可读后最旧优先淘汰、`history_pin` 与 `owner=auto-jade-history` 安全边界、损坏诊断可见及 `AUTO_JADE_HISTORY_FAULT` 四类故障注入与诚实回报。
- **`docs/specs/editor-safety.md` §8（SD-02）**：逐句核对成立——`HISTORY` 右侧栏与损坏诊断可见、只读双栏差异与 `src_show = false` 焦点隔离及自动 pin/解 pin、恢复默认打开独立未命名脏副本不改原脏页与磁盘、写回原文件强制确认并重走 PLAN-044 `write_source_versioned(replace)` 冲突保护，以及 `history-warn` 诚实警示与 `replace-no-history` 显式继续通道。
- **legacy `specs.json`**：零写入。
- **merge（T-05）待办门**：① 归档版本与受审实现 `a2a93d1` 一致（本审提交为 documentation-only）；② 将 `docs/specs/draft-recovery.md` §6 与 `docs/specs/editor-safety.md` §8 状态由「待复审」转为已交付，同步更新路线表 `docs/analysis/2026-12-22-default-editor-roadmap.md#plan-055` 与 `docs/ARCHITECTURE.md` 已支持范围（如实保留 §7 限制）；③ 归档 PLAN-055、记录关闭回执并清理工作树。

## 9. 结论

`reviewed_commit` **`a2a93d1`** 满足 AC-01..AC-03：3 项无头选择器用例 **128/128** 断言本审独立复跑全绿且均 ≤ 10 s（§4），4 组独立探针 **34/34** 断言补验边界全绿（§5），视觉界面核验清晰完整，SD-01/SD-02 规范增量逐句成立且零写入 legacy `specs.json`（§8），已知限制如实保留（§7）。verdict = **pass**，计划置 `status: reviewed`、`current_step: 4`、勾选 T-04，交 T-05（merge）执行合入与归档。
