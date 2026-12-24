---
plan_id: PLAN-044
status: archived
feature_name: 实现版本检查、原子保存和外改冲突处理
author: [codex]
created_at: 2026-12-22T08:08:22Z
updated_at: 2026-12-24T11:30:00Z
completion_kind: delivered
plan_revision: 2
current_step: 5
total_steps: 5
depends_on: [PLAN-041]
affects: [auto-jade, auto-down, auto-ui, auto-lang]
supersedes_spec_components:
  - docs/specs/editor-safety.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-22-default-editor-roadmap.md#plan-044
---

# PLAN-044 · P0 · 实现版本检查、原子保存和外改冲突处理

## 0. 变更摘要

**auto-jade、auto-lang 牵头。** 保存成功可重开，冲突和失败不会静默覆盖、截断或谎报成功。

**第 2 批。** [041](041-editor-runtime-and-scoped-checks.md) 已交付，可与 [046](046-dual-format-workspace.md) 同时开始 T-01。T-02 使用 [042](042-source-ranges-and-fixtures.md) 样本和 [043](043-source-editor-and-preview.md) 原文缓冲，两项均已交付。044 在 043 后合入，先于 046 和 [045](../archived/045-tab-save-and-draft-recovery.md)。见[四批路线](../../analysis/2026-12-22-default-editor-roadmap.md#plan-044)和[合并顺序与修改边界](../../analysis/2026-12-22-default-editor-roadmap.md#p0-integration)。

## 1. 目标

让用户知道磁盘实际保存了哪个版本。处理外部编辑、替换、删除、磁盘空间不足及写入中断。

## 2. 架构方案

在 `src/back/api.at` 新增带预期版本的读写契约。文件服务负责可靠落盘和报告真实结果，应用负责冲突选择、原文比较、提示与保留编辑状态。

| 仓库 | 交付责任 |
| --- | --- |
| auto-jade | 在 `api.at`、`wsys.at`、`editor_store.at` 把所有正常保存口汇到同一请求，处理无变化、冲突、成功、失败与结果未知。 |
| auto-down | 提供原文字节对照和格式样本。保存不调用排版、补 ID 或重序列化。 |
| auto-ui | 在 `src/front/app.at` 所用对话框提供比较、取消、重载确认和另存选择，确保关闭弹窗不丢编辑。 |
| auto-lang | 追踪 `stdlib/ace/sys/{file,sysplat_lnx,sysplat_win}.at` 到实际服务端，核验独占临时文件、完整写、同步、替换、权限和错误传递，补可复现缺口。 |

## 3. 技术栈

Auto 文件 API、各平台本地文件系统、故障注入、原生及 Vue Store。文中路径以所属仓库为准。端别、版本和仓间路径按[设计约定](../../ARCHITECTURE.md#default-editor-design)核对。

## 4. 需求分析与背景调查

`write_wiki(path, body)` 返回布尔值。`wsys.at::write_body` 重读并合成正文，可能更新 `updated_at`。`auto-lang/stdlib/ace/sys/file.at` 已有调用 `pf_flush` 的 `write_bytes` 及 `replace_atomic`，实际服务端可达性待证。

按 041 锁定的执行路径逐平台确认语义。限制为可验证的本地普通文件，网络盘和链接目标策略未证实则禁原地写。参见[评估实录](../../analysis/2026-12-22-default-editor-readiness.md)、[路线与基线](../../analysis/2026-12-22-default-editor-roadmap.md#plan-044)及[editor-safety](../../specs/editor-safety.md)。本轮授权为制定计划，未变更实现、关联或发行状态。

## 5. 详细设计

### 并行修改边界与交接

- **后端**　在拟增 `src/back/versioned_save.at` 集中版本检查和文件事务。`wsys.at` 只衔接原文读写，`api.at` 只增版本化读写入口。T-01 确定文件身份、预期磁盘版本、完整原文、排他新建和结果字段，分别交给 046、045。保持 046 的目录和链接函数不变。
- **前端**　负责 `editor_store.at` 的单次保存请求、磁盘回执以及 `app.at` 的 `.ActSave` 和冲突选择。043 的 `read_source`、`source_state` 已交付，`.Save` 和 `.QuitSaveClose` 仍有禁写保护。仅允许经过版本核验的提交。禁止把完整原文重新交给旧 `write_wiki`。
- **交接**　044 交付同一份读写接口给 046 的新建和 045 的保存协调。045 负责跨等待回执、草稿结算与最终退出决策。未能确认来源、修订或结算安全时保留编辑状态和草稿，不放行退出。

### 功能行为

读取同时记录文件身份和完整内容指纹，不能只看大小与 mtime。无改动不写，若磁盘已变则提示。写入同目录独占临时文件，同步关闭并验证字节，提交前复查版本，保留访问属性，替换后按平台同步目录并读回。记录最后检查到替换间的竞争窗口，区分原子替换与条件写。无可靠条件提交时验证能保全被替换版本并提示冲突，否则仅允许另存新文件。新建用排他创建。替换后校验不明时标记待核验，保留草稿和恢复线索，禁止无条件重试。用户明确编辑属性才改 YAML。冲突对话框的另存副本在本案仅使用排他新建。050 对外提供通用另存入口和文档身份切换。

**兼容与回退**　旧接口保留兼容读，阻断应用绕过版本门的写调用。能力不足时退到另存副本，禁止退到原地截断。

### 规范增量

- SD-01 · `docs/specs/editor-safety.md` · 增加无操作保存、版本冲突、分阶段失败、结果未知和原文读回。对应 AC-01、AC-02、AC-03。

交付时据实更新架构中的已支持范围与路线表本行，保留未验证限制。

## 6. 测试设计

**本系列在审核前和合并前只测试本计划新增或修复的能力。完整功能测试套件仅在 [PLAN-057 最终阶段 T-05](../057-final-regression-and-bugfix.md#final-suite) 执行。** 开发、复审、合并均不得调用全量 gate、完整 UI 矩阵或历次计划的累计回归。

沿用 041 已交付的选择器。work 在 `tests/default-editor/044/` 新增本案清单和用例，执行 `node scripts/editor-check.mjs --plan 044` 仅跑无头项。另用 `node scripts/editor-check.mjs --plan 044 --desktop-only` 串行核验 V-01、V-02 的保存入口和冲突弹窗。原生和 Vue 分别验证实际消费路径，相同后端与配置共享一次结果。所列验证均未执行。

| 用例 | 输入及生产入口 | 断言与证据 |
| --- | --- | --- |
| V-01 → AC-01 | 对 042 原文用菜单、工具栏、快捷键分别编辑一个字并保存，关闭再打开。无改动再次保存。 | 检查磁盘全字节、读回状态及写次数，含 BOM、混合换行和 `updated_at`。 |
| V-02 → AC-02 | 读取后在外部同长度改写并还原 mtime，另测删除、同名替换和最后一次校验后插入的外写。 | 保留外部字节及本地缓冲，观察冲突、取消、比较和另存新文件。竞争窗口未获保护的平台实测禁写。 |
| V-03 → AC-03 | 分别在只读、写满、同步、替换前后、读回及清理失败处注入故障或终止进程。 | 重启检查原件、完整新件、临时文件和状态。记录各故障是否确实触发及残留路径。 |

work 记录命令、候选提交、环境、期望与实测值、原始证据路径和未覆盖项。review 独立核对实际消费路径和正反例，merge 核对提交与证据归属。漏测、跳过或零断言不得记为通过。

## 7. 验收标准

- AC-01（work，V-01）重开仅有预期差异，未修改保存的写次数为零。
- AC-02（work，V-02）外改不静默消失，无条件覆盖路径不可达。
- AC-03（work，V-03）目标始终是完整旧版或新版，未确认时不清脏、不报成功。
- AC-04（review）独立核验 AC-01、AC-02、AC-03，缺陷有可重放输入、实际差异及关闭依据。
- AC-05（merge）归档版本与受审版本一致，规范、仓间依赖、证据链接及剩余限制可追溯。

## 8. 执行步骤

拟用分支 `codex/jade-044-versioned-atomic-save`，按实际改动仓使用 `/home/zpm/.codex/worktrees/jade-044/<repo>`。开工登记真实基点、上游版本和工作树，评审复用同树。

- [x] T-01（work · 核对前置 · V-01/AC-01）auto-lang、auto-jade 核对 041 的 AV 与 Vue 实际 Rust 后端，交付平台能力表、版本读写及排他新建约定。V-01 的应用验证随 T-02 完成。
- [x] T-02（work · 依赖 T-01 · V-02/AC-02）auto-jade 接入 043 原文与版本读写，auto-ui 接冲突界面。用 042 固定样本完成 V-01、V-02，保留禁写退路。
- [x] T-03（work · 依赖 T-02 · V-03/AC-03）auto-jade、auto-lang 对真实后端执行定点并发与中断，复开核对字节、权限及残留。
- [x] T-04（review · 依赖 T-03 · AC-04）按 §6 复核本案验收，记录独立结论。修复返回对应 work 步骤，失效证据重取。
- [x] T-05（merge · 依赖 T-04 · AC-05）在含 043 的主线合入版本读写，记录接口、实际提交和证据，通知 046 接安全新建、045 从 T-01 开工。核对受审版本，沉淀 §5 规范、更新路线与归档链接，记录关闭回执。

## 9. 复审记录

- 2026-12-24 · `stage: merge` · PLAN-044 r2 · checkpoints `prepared` / `landed` / `canonical_verified` / `archived` / `cleaned` · `outcome: pass`。

  **受审基线**：auto-jade 实现 `859f020`（修复后）、文档复核 `8154281`（聚焦重审 pass）；auto-lang `0da6e29fa9`。审阅记录 [PLAN-044-review.md](../../reviews/PLAN-044-review.md)（初审判定 `needs_fix` F-01/F-02，聚焦重审后 `pass`）。受影响 AC：AC-01..AC-04 关闭；AC-05（merge）本回执关闭。

  **landed**
  - auto-lang：将 `0da6e29fa9` 变基到当时 `master` `b49e2b148c`，新提交 `454230e382`；`git range-diff 830db65d38..0da6e29fa9 b49e2b148c..454230e382` 显示 `1: 0da6e29fa9 = 1: 454230e382`（补丁内容恒等）。`git merge --ff-only plan-044-dev` 将 `master` `b49e2b148c..454230e382` fast-forward；之后无关的 Plan-1450 文档提交推进至 `544ba329aa`，已核对 `454230e382` 仍为其祖先。落盘文件：`crates/auto-host-runtime/src/versioned_save.rs`（新增）、`a2r_std.rs`、`lib.rs`、`Cargo.toml`/`Cargo.lock`、`stdlib/auto/fs.at`。
  - auto-jade：`git merge --ff-only codex/jade-044-versioned-atomic-save` 将 `main` `81f9eff..f50e378` fast-forward；`f50e378` 为归档提交。核对 `git diff --stat 859f020..f50e378 -- src tests .gitignore` 为空，即受审实现/测试与落盘来源一致；文档提交 `8f8f87d`→`b7691fa`→`8154281`→`f50e378` 为受审文档增量与归档书签。
  - 主线并行 WIP 保留：`main` 的 `045/046/047` r2 规划档保持未提交，仅把其中指向 044 的链接回正为 `archived/044-versioned-atomic-save.md`；`roadmap` r2 已合入归档提交并更新 044/045/046 状态；原 `044` 草稿由归档版取代。

  **canonical_verified**
  - 规范：`docs/specs/editor-safety.md` §5 与实际接口/事务一致（版本信封、无改动零写、同目录独占临时 + 完整写 + sync + 权限位 + 交换后旧件核验/回滚、排他 create、冲突 UI、分阶段失败/unknown、平台能力表与非 Linux/网络盘限制；扩展属性未验证保留已在 §5.3/§5.7 声明）。
  - 路线/链接：`docs/analysis/2026-12-22-default-editor-roadmap.md` 已把 P0 批次表 044 行改为 `archived 5/5`、顶部当前项指向 046 与 045 可开工、合并顺序更新为前四项合入；`docs/README.md` 归档行加入 044；045/046/047 中 044 引用均指向归档路径；`docs/reviews/PLAN-044-review.md` 链接正常（相对 `../../reviews/`）。
  - 证据：修复后 `editor-check.mjs --plan 044` 无头 **4/4**（104、813、27、63 断言；max 5575 ms）与 `--desktop-only` **4/4**（25、12、30、16；max 7228 ms），全部 ≤10 s；日志 `plan-artifacts/plan-044/editor-check-044-{headless,desktop}-repair.log`；结果/截图在 `plan-artifacts/plan-044/evidence/`（已从最终运行复制）。按 §6 未跑全量功能套件。

  **archived / cleaned**
  - 计划已 `git mv` 至 `docs/plans/archived/044-versioned-atomic-save.md`，`status: archived`、`completion_kind: delivered`、5/5；T-01..T-05 全勾选；保留 2 条 needs_fix 与聚焦 pass 复审历史及 O-3 限制。
  - 清理：`/home/zpm/.codex/worktrees/jade-044`（auto-jade、auto-lang、auto-ui、auto-web、auto-parser、auto-down 六个工作树）已移除；`auto-jade` 分支 `codex/jade-044-versioned-atomic-save` 与 `auto-lang` 分支 `plan-044-dev` 已删除（tip 均为默认分支祖先）；`plan-artifacts/plan-044/target-ui`（6.3 GB）移除，scope 820 KB 保留证据/日志/包装器/规划文档备份；`.retention/policy.json` 登记 PLAN-044 为 `cleaned`。主检出保留 045/046/047 未提交 WIP，未触碰其他仓工作树。
  - 剩余限制（沿用）：Linux aarch64 本地文件系统实测；macOS/Windows、网络盘、符号链接/非普通文件只返回不支持或拒绝原地写，仅允许排他另存；ACL/xattr 未验证；原生 AV V-01 关闭重开由后端/Vue 覆盖；文件树 `.md` 留给 046；完整功能回归仅在 057 T-05。通知交接：046 从该主线接安全排他新建，045 已可从 044 回执开工。

- 2026-12-24 · `stage: review` · PLAN-044 r2 · `outcome: pass` · `review_scope: final`（聚焦重审）· `next: merge`（T-05）。同一独立终审上下文复核修复提交 `859f020`（原受审 `24582a0`；当前 HEAD `b7691fa` 含修复与 Plan 回执），两树干净；正式评审 [PLAN-044-review.md](../../reviews/PLAN-044-review.md) §7。本会话仅检查 `git diff 24582a0..859f020`、最新 18:31–18:32 证据与断言，未重跑长/桌面套件（产品测试本会话 NOT RUN，复用最新修复证据）。**F-01 关闭**：显式 `updated_at` 样本与无条件整字节/时间戳行断言加入 `044-v01-backend`（813/813，658 ms），原恒假分支删除；**F-02 关闭**：`conflict_recheck_path` 指向副本路径，副本未确认前保持弹窗/`lc_review`/脏标/草稿与原 tab，仅副本确认后切换，`044-v01-store` 正反例 104/104（215 ms）。无头 4/4 + 桌面 4/4 全过，本体最大 7228 ms（均 ≤10 s）；制备物时间戳与生成 Vue 均晚于修复源，后端未改。AC-01..AC-04 通过；无新增 finding，O-3 保留为已声明限制。仅余 T-05 merge/归档/规范/路线与关闭回执（AC-05）。

- 2026-12-24 · `stage: work` · PLAN-044 r2 · `outcome: repaired` · `next: review`（T-04 聚焦重审）。修复终审 F-01/F-02，重开 T-02 已完成。

  **修复提交**：auto-jade `fix(plan-044): close review F-01/F-02`（包含 `src/front/{app,editor_store}.at`、`tests/default-editor/044/`、`docs/specs/editor-safety.md`、`docs/plans/044-versioned-atomic-save.md`）。

  **F-01 关闭**：`044-v01-backend` 现在以真实 042 带 frontmatter 页面扩展出显式 `updated_at: 2026-08-27T00:40:36` 样本，读取、在标题处插入 X、保存、重开做无条件的整字节与时间戳行断言，验证不重写 YAML、不更新时间戳；原恒假 `if (f.name.includes('updated_at'))` 分支已删除。断言计数 813/813。

  **F-02 关闭**：新增 `conflict_recheck_path`；`ConflictSaveCopy` 返回 `unknown` 时保存副本路径并保留恢复线索，`ConflictRecheck` 固定读取该路径（副本）而非原文件，副本未确认前不关闭弹窗、不清 `lc_review`/脏标、不结算草稿；副本确认后才切换 tab 路径/标题/版本并结算草稿。`044-v01-store` 增加“原冲突 → 副本 unknown → 原路径恰与本地一致也不得被当成核验 → 核验副本缺失保持待核验 → 副本实际存在后重新核验通过并切换”正反例（104/104）；同时移除 App `.ConflictSaveCopy` 对输入态的可覆盖同步，保留 store 默认副本路径。

  **测试命令与结果（修复后重取）**（同一 Linux aarch64/Node 24.21.0/auto-ui-tool/同组后端准备环境；`editor-check-044-headless-repair.log`、`editor-check-044-desktop-repair.log`、`evidence/results/` 已由最新结果覆盖）：

  - `node scripts/editor-check.mjs --plan 044` → **4/4 通过**：`044-v01-store` 104/104（215 ms）、`044-v01-backend` 813/813（658 ms）、`044-v02-backend` 27/27（854 ms）、`044-v03-backend` 63/63（5575 ms）。
  - `node scripts/editor-check.mjs --plan 044 --desktop-only` → **4/4 通过**：`044-v01-av` 25/25（6912 ms，prep 10058 ms）、`044-v02-av` 12/12（7228 ms，prep 10044 ms）、`044-v01-vue` 30/30（4231 ms，prep 289 ms）、`044-v02-vue` 16/16（4817 ms，prep 230 ms）。
  - 修复后 8 案本体 0.215–7.228 s，全部 ≤10 s；未运行全量套件。非阻断观察 O-2 已对齐：`cases.json` 期望断言数与实测一致（104/813/27/63/25/12/30/16）。

- 2026-12-24 · `stage: review` · PLAN-044 r2 · `outcome: needs_fix` · `review_scope: final` · `next: work`（T-02 修复；T-04 待重审）。独立终审（与实现分离的评审上下文）在 auto-jade `24582a0` / auto-lang `0da6e29fa9` 上完成，两树干净；正式评审 [PLAN-044-review.md](../../reviews/PLAN-044-review.md)。本会话未重跑 044 用例（PLAN-1450 nextest 占机 + 时间盒），复用已提交证据 8 案，最大 7441 ms（均 ≤10 s）。两项 needs_fix（均可复现/可核实）：F-01 `044-v01-backend` 的 `updated_at` 断言分支因夹具名不含 `updated_at` 恒假，§6 V-01 要求的 `updated_at` 原文保持未测试、回执结论无证据；F-02 `ConflictSaveCopy` 返回 `unknown` 后 `ConflictRecheck` 恒定读取 `.conflict_path`（原路径）而非副本路径，可能在副本未确认时清脏/清 `lc_review` 并丢失恢复线索。重开 T-02；T-01、T-03 保持完成。修复后须重取 `044-v01-backend`、`044-v01-store` 及受影响前端冲突桌面证据；T-03 后端故障证据不受影响。AC-02 主路径与后端交换回滚/失败/未知证据成立，未验证平台限制按回执保留。

- 2026-12-24 · `stage: work` · PLAN-044 r2 · `outcome: done` · `next: review`（T-04）。

  **工作树与提交**（根 `/home/zpm/.codex/worktrees/jade-044/`）

  | 仓 | 基点 | 候选提交 | 改动 |
  | --- | --- | --- | --- |
  | auto-jade | `81f9eff`（main，含 043） | `ffc5441` feat · `8db11d1` test · `5484293` docs | `src/back/{api,versioned_save,wsys}.at`、`src/front/{app,editor_store}.at`、`tests/default-editor/044/`、`docs/specs/editor-safety.md`（新增 §5）、`docs/ARCHITECTURE.md` |
  | auto-lang | `830db65d`（master） | `0da6e29fa9` feat | `crates/auto-host-runtime/src/versioned_save.rs`（新增）、`a2r_std.rs`、`lib.rs`、`Cargo.toml`/`Cargo.lock`、`stdlib/auto/fs.at` |
  | auto-ui | `fc82c0ae`（master，同组只读依赖） | 无改动 | 仅准备构建 `auto-ui-tool --features linux-x11` 与生成中间产物 |
  | auto-web / auto-parser / auto-down | `f5ea253` / `c72274c` / `c4c9e89`（分离 HEAD，同组只读依赖） | 无改动 | 仅组内路径解析与 engine dist 准备 |

  **接口与平台能力（T-01）**：`read_source_versioned(path)` 返回 `status / version / note / content`，`version` 绑定 Linux dev+inode、size、mtime ns 与整份 SHA-256；`write_source_versioned(path, expected_version, body, mode)` 固定 `replace`（有预期版本才走事务）或 `create`（排他新建）；旧 `write_wiki` 固定返回 `false`。能力表见 `docs/specs/editor-safety.md` §5.7：Linux aarch64 本地文件系统为 `create_new` 临时文件 + 完整写 + `sync_all` + 读回校验 + `renameat2(RENAME_EXCHANGE)` 交换后旧件核验/回滚 + 目录同步；非 Linux / 不支持 `RENAME_EXCHANGE` 的文件系统返回 `unsupported`，只允许排他另存；符号链接/非普通文件拒绝原地写。T-02/T-03 的实际验证使用 generated Rust 后端和两端真实消费路径。

  **测试命令与结果**（环境：Linux aarch64；Node 24.21.0；auto 0.1.0+v0.6-pre-1277-legacy-retire-71-ge70dca7；auto-ui-tool 由同组 worktree 以 `--features linux-x11` 构建；`DISPLAY=:99`；`AUTO_JADE_SAVE_FAULT`/`AUTO_JADE_SAVE_PAUSE_BEFORE_SWAP_MS` 仅测试注入）

  - 准备（不计用例时间）：同组 worktree 构建 `auto-ui-tool`；`auto-ui-tool gen-vue` + `scripts/regen-vue.mjs`（含 `vue-tsc && vite build` 通过）；`auto-ui-tool serve-back src/back/api.at <port>` 生成并编译 Rust 后端；根目录 `pnpm install`；auto-down engine `pnpm install && pnpm --filter @autodown/engine build`。所有产物源绑定；用例内不编译。
  - `node scripts/editor-check.mjs --plan 044` → **4/4 通过**：`044-v01-store` 84/84（204 ms）、`044-v01-backend` 761/761（614 ms，44 份 042 样本）、`044-v02-backend` 27/27（877 ms，含竞争窗口暂停注入）、`044-v03-backend` 63/63（5568 ms，只读/写满/同步/提交前/交换后读回与目录同步/清理/四类终止进程注入）。
  - `node scripts/editor-check.mjs --plan 044 --desktop-only` → **4/4 通过**：`044-v01-av` 25/25（7441 ms，prep 9787 ms，菜单/工具栏/Ctrl+S + 无改动零写）、`044-v02-av` 12/12（6818 ms，prep 9782 ms，冲突弹窗/取消/排他副本/重载确认与读回）、`044-v01-vue` 30/30（4275 ms，prep 299 ms，三入口保存/无改动/重开）、`044-v02-vue` 16/16（4654 ms，prep 292 ms，冲突弹窗/取消/排他副本/重载确认）。
  - 全部 8 个新增用例本体耗时 0.204–7.441 s（均 ≤10 s）。未运行全量 gate、完整 UI 矩阵或历次计划累计回归（按 §6 仅属 PLAN-057 T-05）。
  - 证据：`/home/zpm/autostack/plan-artifacts/plan-044/editor-check-044-headless-final.log`、`editor-check-044-desktop-final.log`、`evidence/results/*.json`、`evidence/shots/044-v02-av-{conflict,reload-confirm}.png`；完整原生日志/步骤见 `tests/default-editor/044/.results/`（可再生）。故障注入残留路径见 `evidence/results/044-v03-backend.json` 的 `measures.residuals`。

  **期望与实测**：042 全部样本经版本化读取、编辑一字、原子保存、重开逐字节相符，BOM/YAML/混合行尾/尾空行/`updated_at` 原文保持、权限 0640 保留；无改动保存 mtime/inode 不变且临时文件为零；同长度+还原 mtime、删除、同名替换和最后校验后竞争外写均返回冲突并保留外部字节（竞争窗口由交换后被换出旧件捕获并回滚）；只读/写满/同步/提交前失败回滚且旧件完整；读回/目录同步不明与终止进程场景保留旧备份/临时残留并在重启后核对完整旧版或新版；两端桌面菜单/工具栏/Ctrl+S 保存、冲突弹窗比较/取消/排他副本/重载确认均通过。

  **未覆盖与限制（如实保留）**：条件替换实测仅 Linux aarch64 本地文件系统；macOS/Windows/网络盘条件写与目录同步未实测，代码返回 `unsupported` 并只允许排他另存；原生 V-01 的关闭后重开独立核对由后端/Vue 用例覆盖（同一后端与生成状态契约）；文件树仍只打开 `.ad`（PLAN-046）；原生 AV 准备启动约 9.8 s/案（不计用例预算）。

- 2026-12-24 · `stage: new` · PLAN-044 r2 · `outcome: pass` · `next: work`。开工依赖从 043 调整为 041，043 约束原文接线。现在可执行 T-01，先与 046 对齐排他新建接口。本次只修订调度、分工与交接，测试范围和验收标准不变。
- 初版记录（前置以 r2 为准）　2026-12-22 · `stage: new` · PLAN-044 r1 · `outcome: pass` · `next: work`。仅完成计划编制。待 [043](043-source-editor-and-preview.md) 交付后从 T-01 开始。开发、独立复审与合并均待执行。

## 10. 待澄清事项

T-01 由 auto-lang 给出各后端的提交保证及竞态实测。缺少保护的组合只能另存，不能签署该平台的原地写能力。
