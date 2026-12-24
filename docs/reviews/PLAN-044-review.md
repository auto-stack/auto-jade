# PLAN-044 独立终审（T-04 · AC-04）

- plan_id: PLAN-044 · plan_revision: 2 · feature_name: 实现版本检查、原子保存和外改冲突处理
- review_scope: **final**
- verdict: **pass**（聚焦重审，见 §7；原 needs_fix F-01/F-02 已关闭并保留 §5 历史）
- 审阅日期：2026-12-24（初审判定 needs_fix；同日聚焦重审判定 pass）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（ZCode subagent，与实现/work 会话分离），仅对已提交树做只读复核。
- 限制与如实记录：
  - 未修改实现或测试；仅写入本文档与 Plan §9 复审回执（文档提交）。
  - **本会话未重跑 044 产品用例**（无头或桌面）：审阅过程中发现的两项缺陷来自提交树源码/夹具与已提交证据的直接核对，且审阅时机器上 `lang-1450/auto-lang` 的 `cargo-nextest` 正在运行（§4.3），按测试纪律不启动额外构建/统一执行，协调者也要求时间盒。所有用例数字与耗时来自 work 提交的 `plan-artifacts/plan-044/evidence/results/*.json`、最终日志与 `.results`，**标注为复用证据，非本会话重跑**。
  - 未做制备构建；未验证 Windows/macOS/网络盘（work 回执已声明为 `unsupported`/未实测，非本案阻断项）。

## 2. 基线冻结

| 仓 | 分支 | 基点 | 受审提交（reviewed_commit） | 树状态 |
| --- | --- | --- | --- | --- |
| auto-jade | `codex/jade-044-versioned-atomic-save` | `81f9eff`（main，含 043） | **`24582a0`**（work 回执） | 干净 |
| auto-lang | `plan-044-dev` | `830db65d38` | **`0da6e29fa9`** | 干净 |
| auto-ui / auto-web / auto-parser / auto-down | 只读依赖 | `fc82c0ae` / `f5ea253` / `c72274c` / `c4c9e89` | 无改动 | — |

- auto-jade 提交链：`ffc5441`（feat）→ `8db11d1`（test）→ `5484293`（docs/spec）→ `24582a0`（docs/work receipt），与 Plan §9 一致。
- 语义基线：PLAN-044 r2（`docs/plans/044-versioned-atomic-save.md`）§5–§7；SD-01 已落 `docs/specs/editor-safety.md` §5，路线与架构范围见 `docs/ARCHITECTURE.md`。`supersedes_spec_components` 与实际文档一致，无 legacy `specs.json` 写入。
- 制备物身份（审阅时只读核对）：auto-lang `target/generated-consumers/0ab35c89/debug/auto-jade-00561875-back`（mtime 17:21:17，晚于 `api.at`/`wsys.at`/`versioned_save.at` 17:09:30 与 auto-lang 源 17:08）；strings 确认包含 `/api/read_source_versioned`、`/api/write_source_versioned`；`gen/front/vue`（18:05，晚于 `editor_store.at` 18:04:46）包含 `useEditorStore.ts` 的冲突/版本代码；`auto-ui-tool` 17:20:20 仅属只读依赖，未含 auto-jade 前端源。**注意**：`src/front/app.at` mtime 17:20:25 晚于 `auto-ui-tool` 5 秒，但 app.at 由 `auto` 运行时读取、不在该二进制内；未发现制备物过期证据。

## 3. 验收 → 证据映射

| AC | 判据与实现路径 | 证据（work 提交） | 复审结论 |
| --- | --- | --- | --- |
| AC-01（V-01）重开仅有预期差异，无改动保存零写 | 后端 `read_envelope`/`write_replace`（version=dev:ino+size+mtime_ns+SHA-256；`cur.bytes == bytes` → `no-change`，零临时文件/零替换）；前端 Open 保存 `disk_version`、Save 传 `expected_version`、`no-change` 只更新基准/版本/结算 | `044-v01-backend`（44 个 042 夹具逐字节 + 权限 0640 + 无残留 + 重开版本稳定 + no-change mtime/inode/无临时）；`044-v01-store`（no-change 零 disk write、编辑保存重开）；`044-v01-av`（菜单/工具栏/Ctrl+S 真键 + 二次保存 mtime/inode 不变）；`044-v01-vue`（三入口 + no-change + 重启重开） | **部分通过（F-01）**：BOM/混合行尾/权限/零写/重开证据成立；§6 V-01 明列的 `updated_at` 未进入任何夹具或实际断言（`v01-backend.test.mjs:40` 条件恒假），回执声称的 `updated_at` 保持未经测试 |
| AC-02（V-02）外改不静默消失，无条件覆盖不可达 | `write_replace` 先核对完整版本；`RENAME_EXCHANGE` 后核对被换出旧件以捕获最后检查后竞争并回滚；`write_create` 排他（`create_new` 临时 + `hard_link` 不覆盖）；旧 `write_wiki` 在 `api.at` 固定返回 `false`；前端冲突弹窗比较/取消/重载确认/排他副本/重载后新版本 | `044-v02-backend`（同长度还原 mtime 冲突、删除 `missing`、新 inode 替换冲突、竞争窗口 pause 注入回滚保留外部字节、副本 `create` 拒绝已存在）；`044-v01-store`（冲突弹窗/取消/副本/重载/重新核验）；`044-v02-av`（真键冲突、取消、副本、重载确认+截图）；`044-v02-vue`（并排比较、取消、排他副本新文件、重载确认） | **通过（源码+既有证据，本会话未重跑）**：后端口径/交换回滚逻辑与前端正常冲突路径一致；非 Linux/网络盘明确 `unsupported`，只允许排他另存，未签署未验证平台 |
| AC-03（V-03）目标始终完整旧/新，未确认不清脏、不报成功 | `stage_temp` 分阶段故障与清理；`unknown` 保留旧备份路径并返回恢复线索；进程终止在各临界点；前端 `unknown` 标 `lc_review`、保留脏标/草稿、二次 Save 被门禁、仅显式 recheck；`failed` 如实提示不弹冲突 | `044-v03-backend`（只读、写满、同步、提交前、读回/目录同步 unknown、清理、四类 abort、重启核对与残留记录）；`044-v01-store`（unknown 标记/阻断重试/recheck 通过；failed 保脏/草稿；untitled 排他新建） | **部分通过（F-02）**：后端故障/未知与主保存流程成立；副本另存返回 `unknown` 后，`ConflictRecheck` 错误读取原文件路径而不是副本路径，可把副本未确认的结果误当原文件核验，并在原文件恰与本地一致时清脏/清 `lc_review`、丢失副本恢复线索 |
| AC-04（review）独立核验、缺陷有可重放输入/实际差异/关闭依据 | 本文 §4–§6 | 本文 | **needs_fix**（F-01/F-02） |
| AC-05（merge）归档/受审一致、规范与证据链接可追溯 | 未开始，留 T-05 | — | 未开始 |

## 4. 实测/核对记录

### 4.1 证据身份核对（只读）
`/home/zpm/autostack/plan-artifacts/plan-044/evidence/results/` 下 10 个结果文件与 `editor-check-044-headless-final.log`（4/4）、`editor-check-044-desktop-final.log`（4/4）核对：断言数、失败数、wallMs/prepMs 与回执逐项一致（见 §4.2）。`tests/default-editor/044/.results/` 为可再生输出且被 `.gitignore` 忽略，未作为提交内容。截图 `044-v02-av-{conflict,reload-confirm}.png` 存在。

### 4.2 复用 work 证据的耗时对账（本会话未重跑）
| 用例 | 断言 | 结果 | wallMs（用例本体） | prepMs（准备，另计） | ≤10s |
| --- | --- | --- | --- | --- | --- |
| `044-v01-store` | 84/84 | pass | 204 | — | 是 |
| `044-v01-backend` | 761/761 | pass | 614 | — | 是 |
| `044-v02-backend` | 27/27 | pass | 877 | — | 是 |
| `044-v03-backend` | 63/63 | pass | 5568 | — | 是 |
| `044-v01-av` | 25/25 | pass | 7441 | 9787 | 是 |
| `044-v02-av` | 12/12 | pass | 6818 | 9782 | 是 |
| `044-v01-vue` | 30/30 | pass | 4275 | 299 | 是 |
| `044-v02-vue` | 16/16 | pass | 4654 | 292 | 是 |

- 8 个新增案全部 ≤10.000 s（最大 7.441 s）；AV 准备约 9.8 s/案单列为准备，不计用例本体。无新增案超过 10 s。**本表为 work 提交证据，不是本会话重跑结果**。
- 未运行全量 gate、完整 UI 矩阵或历次计划累计回归，符合 §6。

### 4.3 机器占用检查
`ps` 扫描时观察到另一代理的 `lang-1450/auto-lang` `cargo-nextest`（`target/test-groups/prepared/...`，分组 `ace-aac` 等）及若干 `portable_frontend` 测试子进程正在运行，非本审任务；按测试纪律未启动统一执行/制备构建，也未干扰其进程。本审未执行任何产品测试或构建命令。

### 4.4 源码与夹具审读要点
- **auto-lang `versioned_save.rs`**：`read_snapshot` 绑定 dev+ino、size、mtime_ns 与 SHA-256，拒绝 symlink/非普通文件，读取前后重试一次；`write_replace` 在提交前复核版本、`RENAME_EXCHANGE` 后检查被换出旧件，竞争时仅当目标仍为本轮新版本才交换回滚，否则 `conflict-unknown` 保留两份；`write_create` 使用 `create_new` 临时 + `hard_link` 不覆盖，已存在返回 `exists`；读回/目录同步不明返回 `unknown` 并保留 backup 路径；非 Linux `exchange` 返回 `unsupported`。未发现静默截断或绕过版本门的后端路径。
- **auto-jade 后端/前端**：`api.at` 的 `write_wiki` 固定 `false`；`editor_store.at` 的 Save/QuitSaveClose 全部改走 `write_source_versioned`，`mode=create` 用于未命名/副本；`open`/`reload`/`NavCommit`/lifecycle 同步均保存或刷新 `disk_version`；`lc_review` 阻止原路径盲目重试。`ConflictCancel`/`ConflictReload` 保持缓冲与草稿，重载仍走 `RequestReload` 脏确认。
- **V-01 夹具**：`tests/default-editor/042/lib/fixtures.mjs` 的 44 个夹具（directed 27 + page 14 + readme 2）中无任何文件含 `updated_at`（全仓 `.ad`/`.md` 夹具检索亦无）；`v01-backend.test.mjs:40` 的 `if (f.name.includes('updated_at'))` 永不执行。

## 5. 发现

### F-01（medium · AC-01/V-01 覆盖缺口）`updated_at` 保持未测试，回执声称不成立
- **违反判据**：Plan §6 V-01 要求“检查磁盘全字节、读回状态及写次数，含 BOM、混合换行和 `updated_at`”；work 回执 §9 声称“BOM/YAML/混合行尾/尾空行/`updated_at` 原文保持”。SD-01 §5.1/§5.3 也要求保存不重写 YAML（只改编辑的字节）。
- **路径**：`tests/default-editor/044/v01-backend.test.mjs:40`；`tests/default-editor/044/cases.json`（044-v01-backend）；夹具集 `tests/default-editor/042/lib/fixtures.mjs`。
- **重放输入/期望/实际**：
  - 输入：带 frontmatter `updated_at: 2026-08-27T00:40:36` 的原文样本，经 `read_source_versioned` 读取、在正文首标题/首字节插入 `X`、`write_source_versioned replace` 保存并重开。
  - 期望：磁盘与读回全字节 = 原文 + `X`，`updated_at:` 行原样保留、不发生任何 YAML 重写/时间戳更新；计入 `044-v01-backend` 断言。
  - 实际：44 个现有夹具均不含 `updated_at`；`f.name.includes('updated_at')` 对所有夹具为假，断言分支零执行；`044-v01-av`/`v01-vue` 也未使用含 `updated_at` 的样本。实现代码确实把 `body` 直接交给 `versioned_save`（不经旧 `write_body`），但要求的输入/断言缺失，回执的 `updated_at` 结论没有证据。
- **最小后续检查**：在 `044-v01-backend` 加入一个 `updated_at` frontmatter 样本（优先复用 042 夹具扩展或定向页），断言编辑保存重开后 `updated_at:` 行逐字节不变且无 `write_body` 路径；更新回执与 README 措辞；重取 `044-v01-backend` 证据（及其余受影响日志）。

### F-02（medium · AC-03 未知结果流）副本另存 `unknown` 后重新核验检查错误文件
- **违反判据**：AC-03“未确认时不清脏、不报成功”；SD-01 §5.3/§5.5“读回或目录同步不清返回 `unknown` 并保留旧文件备份路径，前端标记 `lc_review`、保留草稿与恢复线索”“结果不明时的重新核验（只读比较，不自动重试保存）”。
- **路径**：`src/front/editor_store.at` `.ConflictSaveCopy` 分支（非 `saved`/`no-change` 结果，约 805–825 行）只更新 `.conflict_kind/.conflict_disk_version/.conflict_disk_body/.conflict_note` 并置 `.conflict_recheck`，**不更新 `.conflict_path`**；`.ConflictRecheck`（约 835–889 行）恒定 `var cp str = .conflict_path` 读取原路径，不读取 `.conflict_copy_path`。`app.at` 对话框重核按钮只调用该 handler。
- **重放输入/期望/实际**：
  - 输入：打开原路径 `P`（磁盘外部内容 `E`、本地缓冲 `L`），`Save` 产生冲突弹窗；输入副本路径 `C`，令 `write_source_versioned(C, "", L, "create")` 返回 `unknown\n\nreadback-failed; recovery: <tmp>\n\n`（例如 `AUTO_JADE_SAVE_FAULT=readback` 仅命中创建或注入 envelope），调用 `store.ConflictSaveCopy()` 后调用 `store.ConflictRecheck()`。
  - 期望：核验目标必须是 `C`（或明确提示副本路径并保留副本恢复线索/错误）；`C` 未确认时不得把 `P` 的读取结果当成副本保存的核验，不得清除副本待核验/草稿线索；若仍显示比较，应保留原 `E` 与 `L`。
  - 实际：`ConflictSaveCopy` 的 `unknown` 分支使 `conflict_recheck=true`，但 `conflict_path` 仍为 `P`、`conflict_copy_path` 停在 `C`、`conflict_local_body` 仍是 `L`；点击重新核验读取 `P`：若 `P` 外部后来回到 `L`，`ConflictRecheck` 会关闭弹窗、置 `lc_review=false`、按 `P` 更新 `original_body/disk_version`，并在 `draft_erev == conflict_saved_erev` 时以 `saved` 结算草稿；副本 `C` 的真实结果/临时恢复线索不再被跟踪，弹窗的磁盘比较列也被替换成 `P` 的内容或空内容。
- **最小后续检查**：为副本另存 unknown 单独保存待核验路径（如 `conflict_recheck_path` = 副本路径，或仅在 `ConflictRecheck` 对 `conflict_kind == unknown && copy` 读取 `conflict_copy_path`），并保留副本 `note`/恢复线索，禁止用原路径清除 `lc_review`/结算草稿；在 `044-v01-store` 增加“原冲突 → 副本 `unknown` → recheck 核验副本”正例以及“原路径未被当作核验”的反例，并重取前端冲突证据（`v01-store`、`v02-av`/`v02-vue` 如改 UI 文案/状态）。

### 非阻断观察
- **O-1**：`044-v01-backend` 的断言分支依赖文件名含 `updated_at`，但夹具命名/来源不保证；F-01 修复时改为显式夹具断言，避免再次静默跳过（同一根因，不另计 finding）。
- **O-2**：`cases.json` 的 `expected_assertions` 略低于实际（`v01-store` 80 vs 84、`v01-backend` 730 vs 761、`v03-backend` 60 vs 63、`v01-av` 24 vs 25、`v01-vue` 28 vs 30）；selector 使用 `>=` 故不失败，但清单与实测数字应有统一口径（非阻断）。
- **O-3**：native AV `V-01` 未做关闭后独立重开（README/回执已如实声明由 backend/Vue 同契约覆盖）；不改变 AC-01 证据成立，但后续若要求原生 UI 重开路径可单列补测。

## 6. 剩余限制与关闭门

- 未实测平台：macOS/Windows 条件替换与目录同步、网络盘、符号链接/非普通文件路径；代码显式返回 `unsupported` 或拒绝原地写，能力表与回执已如实保留，不签署未验证能力（非阻断）。
- 本审提交：`docs/reviews/PLAN-044-review.md`（初审判定绑定 `24582a0`；聚焦重审见 §7）。

## 7. 聚焦重审（2026-12-24，修复后）

- **范围**：仅复核修复提交 `859f020`（`fix(plan-044): close review F-01/F-02 and strengthen targeted cases`）相对原受审 `24582a0` 的差值、Plan/回执文档提交 `b7691fa`，以及修复后重取的 `plan-artifacts/plan-044/` 证据与 `tests/default-editor/044/` 断言。未修改实现/测试，未运行长套件/桌面套件；本会话产品测试 **NOT RUN**，使用 18:31–18:32 最新已提交证据（`editor-check-044-headless-repair.log`、`editor-check-044-desktop-repair.log`、`evidence/results/*.json`）核对。
- **基线**：auto-jade 当前 HEAD `b7691fa`（修复实现 `859f020`；树干净），auto-lang `0da6e29fa9` 未变；前端生成物 `gen/front/vue/src/stores/useEditorStore.ts` mtime 18:28:04 晚于 `editor_store.at` 18:24:44 / `app.at` 18:27:48，且包含 `conflict_recheck_path`（10 处）；后端源未在修复中改动，沿用已绑定预构建二进制。
- **F-01 关闭核验**：
  - 差值确认：`tests/default-editor/044/v01-backend.test.mjs` 删除恒假 `if (f.name.includes('updated_at'))` 分支；新增显式样本（取 042 带 frontmatter 页，在 `---\n` 后插入 `updated_at: 2026-08-27T00:40:36\n`，在标题处插入 X），无条件断言 `read_source_versioned` 整字节往返、保存后磁盘 = 原文 + X、`updated_at:` 行出现恰一次且逐字节不变、重开后时间戳保持、无临时残留；并对每个 042 夹具无条件断言原始源码保存不会凭空引入 `updated_at:` 键。
  - 证据：`044-v01-backend` **813/813**（658 ms），原断言数 761 → 813，符合新增断言量；无跳过/条件分支。
- **F-02 关闭核验**：
  - 差值确认：`editor_store.at` 新增 `conflict_recheck_path`；`ConflictSaveCopy` 的 `unknown` 分支写入副本路径并在 note 保留副本路径/恢复线索，成功/`no-change` 与新的普通保存冲突均清空该字段；`ConflictRecheck` 以该路径为读取目标（为空时回退原路径），仅在副本内容与本地缓冲一致时切换 tab 路径/键/标题/版本、清 `lc_review`（并只按既有修订条件结算草稿）；副本缺失/不同/读失败时保持弹窗、`lc_review`、脏标、草稿与当前 tab 路径。`app.at` 仅移除 `.ConflictSaveCopy` 中重复的输入同步（`oninput` 已维护输入态），不改变排他 create 请求语义。
  - 证据：`044-v01-store` 新增 5b 正反例（原路径被改为与本地一致仍不得被当作核验；副本缺失时弹窗/`lc_review`/脏标/tab/草稿全保持；副本实际存在后才核验通过并切换）**104/104**（215 ms），覆盖上述不变量；代码审读与生成 Vue 文件一致。
- **回归与耗时**：修复后 `--plan 044` 无头 **4/4**（104/104 215 ms、813/813 658 ms、27/27 854 ms、63/63 5575 ms）；`--desktop-only` **4/4**（25/25 6912 ms、12/12 7228 ms、30/30 4231 ms、16/16 4817 ms）。8 案本体最大 **7.228 s ≤10 s**；AV 准备 10.058/10.044 s、Vue 准备 0.289/0.292 s 单列不计本体。`cases.json` 期望断言已对齐（104/813/27/63/25/12/30/16）。未运行全量套件，无证据表明回归。
- **重审结论**：F-01、F-02 均已实际关闭，无新增 finding；O-1/O-2 随修复关闭，O-3 保留为已声明限制。AC-01..AC-04 通过；Plan 可置 `reviewed` / `current_step: 4`、勾选 T-04，仅余 T-05 merge/归档/规范/路线与关闭回执。本聚焦重审 verdict：**pass**。
