---
plan_id: PLAN-047
status: archived
feature_name: 保护改名、移动、回收站和链接改写
author: [codex]
created_at: 2026-12-22T08:09:20Z
updated_at: 2026-12-25T05:05:00Z
plan_revision: 2
completion_kind: delivered
current_step: 5
total_steps: 5
depends_on: [PLAN-045, PLAN-046]
affects: [auto-jade, auto-down, auto-ui, auto-lang]
supersedes_spec_components:
  - docs/specs/document-lifecycle.md
  - docs/specs/wiki-link-navigation.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-22-default-editor-roadmap.md#plan-047
---

# PLAN-047 · P0 · 保护改名、移动、回收站和链接改写

## 0. 变更摘要

**auto-jade 牵头。** 预览和实际改动范围一致，操作中断后仍可查到并恢复每份原文。

**第 4 批。** [045](045-tab-save-and-draft-recovery.md)、[046](046-dual-format-workspace.md) 都合入后才启动 T-01。通过两案取得 [044](044-versioned-atomic-save.md) 文件提交能力和 [042](042-source-ranges-and-fixtures.md) 原文范围。047 最后合入，交付后启动 [048](../048-ime-history-and-commands.md)。见[四批路线](../../analysis/2026-12-22-default-editor-roadmap.md#plan-047)和[合并顺序与修改边界](../../analysis/2026-12-22-default-editor-roadmap.md#p0-integration)。

## 1. 目标

批量操作前能看清要改哪些文件和哪些链接。若复制、替换或恢复不完整，用户仍有原件或可验证的恢复副本。

## 2. 架构方案

扩展 `lc_plan_b → LcGate → lc_commit_b → LcResolve`。同一份计划携带路径、原文版本、范围和预期字节。后端写入操作记录，按实际结果回报每个文件的状态。

| 仓库 | 交付责任 |
| --- | --- |
| auto-jade | 改 `src/back/{lifecycle,wsys,api}.at`、`src/front/{app,editor_store}.at`，以预检结果提交、逐件核验并协调标签、最近文件与索引。 |
| auto-down | 供给目标、标题、锚点、代码和转义的精确范围。标准相对路径按新旧目录重算，未知语法拒绝改写。 |
| auto-ui | 复用影响面预览和确认组件，列出冲突、失败项、未完成项和恢复入口。 |
| auto-lang | 复用 044 文件服务，补独占目标、同卷移动、跨卷复制读回及删除失败的真实结果。 |

## 3. 技术栈

Auto 文件生命周期协议、042 语法范围、044 文件服务、临时库故障注入。文中路径以所属仓库为准。端别、版本和仓间路径按[设计约定](../../ARCHITECTURE.md#default-editor-design)核对。

## 4. 需求分析与背景调查

`wsys.at::move_file` 与 `lifecycle.at::lc_move` 校验强度不同，恢复只验存在不够。`rewrite_links` 扫原文，可能把代码块里的示例也改掉。

承接 032 的脏页及待核验门。只覆盖既有生命周期操作和两种格式的引用，不自动移动附件目录。参见[评估实录](../../analysis/2026-12-22-default-editor-readiness.md)、[路线与基线](../../analysis/2026-12-22-default-editor-roadmap.md#plan-047)及[document-lifecycle](../../specs/document-lifecycle.md)、[wiki-link-navigation](../../specs/wiki-link-navigation.md)。本轮授权为制定计划，未变更实现、关联或发行状态。

## 5. 详细设计

### 并行修改边界与交接

- **接收前置成果**　T-01 先确认同一主线已含 044 的版本提交、046 的候选和语法范围、045 的标签与草稿状态。缺任一项则保持相应批量操作关闭。
- **批量变更**　负责 `src/back/lifecycle.at`、`wsys.at` 的 `rewrite_links` 与 `move_file`、`api.at` 的 `lc_*`，以及 `app.at` 的影响预览、提交和失败提示。复用既有版本核验与排他新建，禁止另写单文件保存或重新按名称猜测链接目标。
- **协调**　仅在 `editor_store.at` 的 `LcGate`、`LcResolve` 和相关操作回执中协调受影响的路径。沿用 045 的标签和草稿保护，不改普通打开、保存及退出的所有权。

### 功能行为

同名歧义、大小写冲突、脏页、基线变化和无法定位的受影响链接在提交前阻断。改写仅替换唯一目标的地址，显示名、标题和锚点不动。移动同时考虑指入链接及文件自身相对链接。目标先完整读回比对，确认源仍是原版本再删除。覆盖先保全旧目标，失败按日志恢复或标为部分完成并阻止重复破坏。重启只恢复未完成项，外部新改动不得回滚。目录合并的跳过、覆盖、保留两份沿用明确选择。

**兼容与回退**　无法可靠确认的操作退到仅展示影响面。保留原件、回收站内容及恢复记录供人工核对，旧 API 不能绕开受检提交。

### 规范增量

- SD-01 · `docs/specs/document-lifecycle.md` · 双格式预检与提交共用范围，增加目标内容校验、部分失败及恢复。对应 AC-01、AC-02、AC-03。
- SD-02 · `docs/specs/wiki-link-navigation.md` · 改写复用唯一解析结果和语法排除域。对应 AC-01。

交付时据实更新架构中的已支持范围与路线表本行，保留未验证限制。

## 6. 测试设计

**本系列在审核前和合并前只测试本计划新增或修复的能力。完整功能测试套件仅在 [PLAN-057 最终阶段 T-05](../057-final-regression-and-bugfix.md#final-suite) 执行。** 开发、复审、合并均不得调用全量 gate、完整 UI 矩阵或历次计划的累计回归。

沿用 041 已交付的选择器。work 在 `tests/default-editor/047/` 新增本案清单和用例，执行 `node scripts/editor-check.mjs --plan 047` 仅跑无头项。本案用无头浏览器或离屏控件完成，无需占用用户桌面。原生和 Vue 分别验证实际消费路径，相同后端与配置共享一次结果。所列验证均未执行。

| 用例 | 输入及生产入口 | 断言与证据 |
| --- | --- | --- |
| V-01 → AC-01 | 在含真实链接、表格、代码围栏、行内代码、转义、标题和锚点的库中预览再执行改名、跨目录移动和提及转链。 | 比较预览与实际差异，重新解析指向。只有列出的目标片段改变。 |
| V-02 → AC-02 | 对文件及目录操作注入预览后外改、歧义、脏页、大小写冲突和同名目录合并三种选择。 | 拒绝时零写。各选择的原件、目标、标签及索引结果分别对照预检。 |
| V-03 → AC-03 | 对移动、回收及单条和批量恢复注入同大小错字节、写满、删源失败和中途退出，再启动并重试。 | 校验每一份内容与恢复记录，错副本不能触发删源。中断后再次恢复不覆盖新改动。 |

work 记录命令、候选提交、环境、期望与实测值、原始证据路径和未覆盖项。review 独立核对实际消费路径和正反例，merge 核对提交与证据归属。漏测、跳过或零断言不得记为通过。

## 7. 验收标准

- AC-01（work，V-01）引用保持正确，示例与未选区域逐字节不变。
- AC-02（work，V-02）过期计划无法提交，无关文档不受影响。
- AC-03（work，V-03）无最后一份有效内容丢失，无虚假全成功。
- AC-04（review）独立核验 AC-01、AC-02、AC-03，缺陷有可重放输入、实际差异及关闭依据。
- AC-05（merge）归档版本与受审版本一致，规范、仓间依赖、证据链接及剩余限制可追溯。

## 8. 执行步骤

拟用分支 `codex/jade-047-safe-workspace-mutations`，按实际改动仓使用 `/home/zpm/.codex/worktrees/jade-047/<repo>`。开工登记真实基点、上游版本和工作树，评审复用同树。

- [x] T-01（work · 核对前置 · V-01/AC-01）auto-down、auto-jade 核对 045 和 046 都已合入，按 046 的唯一目标与原文范围驱动 `rewrite_links`，对账预检和实际改动。
- [x] T-02（work · 依赖 T-01 · V-02/AC-02）auto-jade、auto-ui 在 `lc_plan_b/lc_commit_b` 之间复核版本、冲突与选择，加入变更前后的文件对照。
- [x] T-03（work · 依赖 T-02 · V-03/AC-03）auto-lang、auto-jade 统一 `move_file`、`lc_move` 和恢复的内容校验，验证中断、清理和重试。
- [x] T-04（review · 依赖 T-03 · AC-04）按 §6 复核本案验收，记录独立结论。修复返回对应 work 步骤，失效证据重取。
- [x] T-05（merge · 依赖 T-04 · AC-05）确认 045、046 和本案的实际合入版本，归档 047 并交接 048。P0 出口复用各案证据，不增加批次回归。核对受审版本，沉淀 §5 规范、更新路线与归档链接，记录关闭回执。

## 9. 复审记录

- 2026-12-25 · `stage: work` · PLAN-047 r2 · `outcome: start` · `next: work`（T-01）。授权交付开工。工作树 `/home/zpm/.codex/worktrees/jade-047/auto-jade`，分支 `codex/jade-047-safe-workspace-mutations`，基点 `443ebc2`（main，含 045/046 归档）；本 r2 计划文本自主检出未提交 WIP 原样带入本树。只读依赖（同组工作树，detached）：auto-lang `cc0bf62a64`、auto-ui `313ec2cb`、auto-down `9805c15`、auto-web `f5ea253`、auto-parser `c72274c`。暂存范围 `/home/zpm/autostack/plan-artifacts/plan-047/`。

- 2026-12-25 · `stage: work` · PLAN-047 r2 · `outcome: execution_done`（T-01、T-02、T-03 完成）· `next: review`（T-04 独立终审）。只改 auto-jade；auto-down、auto-ui、auto-lang 无需改动（见「仓间职责核对」）。
  - **实现（auto-jade）**：新增 `src/back/ranges.at`（明区切分、双链/标准链接地址扫描、提及转链接、按字节区间应用编辑）与 `src/back/xfer.at`（带操作日志的核验迁移 `xfer` + `recover_run`）；`lifecycle.at` 重写为标量方案记录（`Plan`，列表字段以文本承载）——改名/移动/删除/目录删除/目录改名/目录移动三择/提及转链接/恢复/全部恢复/清空各有方案函数，`lc_execute` 统一执行（回收与移动经 `xfer`，链接改写经版本化写入并读回核对），`lc_commit_impl` 先跑恢复再复核基线；`wsys.at` 增 `doc_aliases`、回收站清单改按文档扩展名；`api.at` 增 `lc_impact_b`、`lc_recover`，旧原始端点改走受检提交（`lc_raw_*`）。前端 `editor_store.at` 增 `LcImpact`/`LcImpactChanged`/`LcImpactConfirm`/`LcImpactCancel` 策略机与确认位，`app.at` 十个入口在门判定后插入影响面预览确认步（确认即入口重入，重算基线须与预览一致）、被拒方案原因进弹层、`partial` 回执后跑恢复、启动时跑恢复。
  - **与计划文本的差异（实勘后定）**：§8 写的 `rewrite_links` / `move_file` 是沿用上游命名的占位——实际落在 auto-jade 自有的 `ranges.at` / `xfer.at`，auto-lang 原语无需改动。方案里原设想的“预览存一份、提交照做”改为“预览只展示、确认后重新分析并要求基线一致”——平台原语 `fs.rename`/`File.write_text`/`fs.delete` 静默失败，全部改为读回核对。原生预览按字符切、`.find` 按字节，地址区间一律按 UTF-8 字节。
  - **仓间职责核对**：auto-down 无需改动（链接改写只动地址字节，不经引擎重排）；auto-ui 无需改动（影响面弹层用在册 alert-dialog 族，store 消息形态不变）；auto-lang 无需改动（`Hash.file_sha256`、`fs.rename`、`fs.dir_names`、`Env.get` 在生成后端均可达）。上游观察（不属本案范围）：生成的 Rust 后端里 `.at` 记录不能赋给带类型的局部（发射为 `serde_json::json!`），记录泛型列表不能由调用结果推断类型——都以 `maker` 函数与 `no_edits()` 绕开；`str.find` 返回字节偏移而 `str_slice` 对半个字符向内钳制，逐字符读取需按字宽取。
  - **测试命令与结果**（Linux aarch64；Node 24.24.0；auto-ui-tool 0.1.0，自建 sha256 前缀 `46ef61b1`；后端 `auto-jade-0fb0a84a-back` sha256 前缀 `e1c554c9`）。`node scripts/editor-check.mjs --plan 047` 4/4：`047-v01-backend` 60/60（175 ms）、`047-v02-backend` 82/82（1055 ms）、`047-v03-backend` 68/68（1742 ms）、`047-v04-vue` 38/38（本体 7560 ms，准备 382 ms）。四个新增用例本体均 ≤10.000 s。证据 `/home/zpm/autostack/plan-artifacts/plan-047/evidence/`（`editor-check-047.log`、`results` 四份 JSON、`gen-last.log`、`build-backend-last.log`、`regen-vue.log`）。准备物（auto-ui-tool、后端二进制、Vue 工程）均早于用例由显式构建阶段产生，用例内不编译。032 的 vm 臂矩阵、probe 与 e2e 未随本案重跑（已知未验）。
  - **规范**：SD-01 落 `docs/specs/document-lifecycle.md` §6，SD-02 落 `docs/specs/wiki-link-navigation.md` §6；legacy `specs.json` 未写。架构已支持范围与路线表本行留 T-05（merge）据实更新。

- 2026-12-25 · `stage: review` · PLAN-047 r2 · `outcome: pass`（T-04 完成）· `next: merge`（T-05 归档沉淀）。独立终审（另会话代理，只读复核），基线 `18827d2`（父 `443ebc2`，树始终干净）；依赖五仓零改动与回执一致。实现与测试逐行审读；亲跑 `node scripts/editor-check.mjs --plan 047` → 4/4：v01 60/60（164 ms）、v02 82/82（1019 ms）、v03 68/68（1717 ms）、v04 38/38（7678 ms，prep 218 ms），与 work 回执互证一致，本体均 ≤10 s。自设探针 5 组 39 断言全过（同行行内代码/转义混排、.md 缩进代码两分支、CJK 改名字节区间、`a/b→x` 跨目录 `../` 双向重算、新增文档致 stale 快照零写、deldir 中途 SIGKILL 重启恢复）——首轮 6 处失败均系探针自身预期错误，修正后全绿。SD-01/SD-02 两节逐句对实现核验成立；§9 三项偏差声明属实；legacy `specs.json` 未写。无阻断发现；非阻断观察 O-1..O-5（recover 三窄分支/缩进代码无已提交用例、wsys.at 注释错位、edit-conflict 纵深分支未直测、v04 近上限——详见评审文档）。已知未验沿回执保留：真实跨卷环境、原生 AV 轨、032 vm 矩阵/probe/e2e。计划置 `status: reviewed`、`current_step: 4`、T-04 勾选。评审文档 `../../reviews/PLAN-047-review.md`。

- 2026-12-24 · `stage: new` · PLAN-047 r2 · `outcome: pass` · `next: work`。开工需同时取得 045 和 046 的交付回执。两项均待交付，当前不可启动批量写入改造。本次只修订调度、分工与交接，测试范围和验收标准不变。
- 初版记录（前置以 r2 为准）　2026-12-22 · `stage: new` · PLAN-047 r1 · `outcome: pass` · `next: work`。仅完成计划编制。待 [046](046-dual-format-workspace.md) 交付后从 T-01 开始。开发、独立复审与合并均待执行。

## 10. 待澄清事项

无待定产品决策。若实际平台能力与上述约定不符，由牵头仓记录最小复现与解锁条件，保留未验状态。

- 2026-12-25 · `stage: merge` · PLAN-047 r2 · checkpoints `prepared` / `landed` / `canonical_verified` / `archived` · `outcome: pass`。
  - 受审与合入：独立终审 [PLAN-047-review](../../reviews/PLAN-047-review.md) 通过；auto-jade `main` `443ebc2` → `f91e937`（`--ff-only`；受审实现 `18827d2` + 仅文档的评审提交，基点未变、无需变基）。主检出中 047 计划的未提交 r2 副本先备份到 `plan-artifacts/plan-047/main-wip-backup/` 再还原（其内容已带进分支提交）。
  - 规范落点 `docs/specs/document-lifecycle.md` §6 与 `docs/specs/wiki-link-navigation.md` §6、`docs/ARCHITECTURE.md` PLAN-047 段、路线表 047 行随归档提交；legacy `specs.json` 未写。
  - 证据：评审方独立实跑 `node scripts/editor-check.mjs --plan 047` 4/4——60/60、82/82、68/68、38/38（本体最大 7678 ms，均 ≤10 s），另以 39 项探针复核 AC-01/AC-02/AC-03。
  - 交接：交给 048——十类文件操作入口在门判定后多一步影响面确认（store `LcImpact*`），新入口照此形态；`lc_commit_b` 对无参操作接受 `k|||basis`；恢复后的首个提交固定 stale。未验：真实跨卷迁移、原生 AV 轨、032 vm 臂矩阵与 probe/e2e 未重跑。

- 2026-12-25 · `stage: merge` · PLAN-047 r2 · checkpoints `prepared` / `landed` / `canonical_verified` / `archived` / `cleaned` · `outcome: pass` · 关闭回执。
  - **归档**：计划 `git mv` 至 `docs/plans/archived/047-safe-workspace-mutations.md`（提交 `1753af0`，同提交更新 `docs/ARCHITECTURE.md` PLAN-047 段、路线表 047 行为 `已归档交付 5/5` 与顶部当前项、`archived/045`、`048` 与评审文档里指向本计划的链接）；`status: archived`、`completion_kind: delivered`、5/5，T-01..T-05 全勾选。
  - **落地核对**：auto-jade `main` = `1753af0`；受审实现 `18827d2` 相对主线在 `src/`、`tests/`、`docs/specs/` 零差异（其后三个提交仅文档）。依赖仓 auto-down、auto-ui、auto-lang 无改动。
  - **清理**：工作树 `/home/zpm/.codex/worktrees/jade-047/auto-jade` 与已合并分支 `codex/jade-047-safe-workspace-mutations` 删除；同组只读工作树 auto-lang `cc0bf62a64`、auto-ui `313ec2cb`、auto-down `9805c15`、auto-web `f5ea253`、auto-parser `c72274c` 均干净，一并移除，组目录已空并删除（约 4.0G）。暂存范围 `/home/zpm/autostack/plan-artifacts/plan-047`（约 6.3G：环境与准备脚本、生成/构建日志、结果证据、主检出 WIP 备份）已删除；命令、身份、结果与哈希已折入本节与评审文档，无保留物、无挂起项，登记于 `plan-artifacts/.retention/policy.json` 的 `PLAN-047`。未推送。

