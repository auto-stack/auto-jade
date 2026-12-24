---
plan_id: PLAN-045
status: archived
feature_name: 消除标签竞态，按已保存修订结算草稿
author: [codex]
created_at: 2026-12-22T08:08:22Z
updated_at: 2026-12-25T03:20:00Z
plan_revision: 2
current_step: 5
total_steps: 5
depends_on: [PLAN-043, PLAN-044]
affects: [auto-jade, auto-down, auto-ui, auto-lang]
supersedes_spec_components:
  - docs/specs/editor-safety.md
  - docs/specs/draft-recovery.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-22-default-editor-roadmap.md#plan-045
---

# PLAN-045 · P0 · 消除标签竞态，按已保存修订结算草稿

## 0. 变更摘要

**auto-jade 牵头。** 并发打开不重复，迟到回执不串页，重启可恢复最新已确认草稿。

**第 3 批。** [043](043-source-editor-and-preview.md) 已交付，待 [044](044-versioned-atomic-save.md) 合入即可开始 T-01，与尚未完成的 [046](046-dual-format-workspace.md) 并行。T-04 前纳入 046 的正式提交，045 在 046 后、[047](../047-safe-workspace-mutations.md) 前合入。见[四批路线](../../analysis/2026-12-22-default-editor-roadmap.md#plan-045)和[合并顺序与修改边界](../../analysis/2026-12-22-default-editor-roadmap.md#p0-integration)。

## 1. 目标

保存 B 时用户可以切页或继续输入。工作区外的文件和未命名文档也能在异常退出后找回。

## 2. 架构方案

以规范文件身份合并在途打开，以 `tab_uid + doc_id + epoch + erev + path + diskVersion` 固定一次保存。磁盘回执、检查点及退出分别复核身份和修订。

| 仓库 | 交付责任 |
| --- | --- |
| auto-jade | 改 `src/front/editor_store.at` 的打开、保存、退出、结算及 `src/back/{drafts,api}.at` 的检查点筛选、迁移与恢复。 |
| auto-down | 提供完整原文与修订对照，保证恢复不经过编辑引擎重排。无解析器改动。 |
| auto-ui | 确保拦截真实窗口关闭、取消和延迟退出，旧控件销毁后不再向新实例投事件。 |
| auto-lang | 核对用户数据目录、规范路径和文件身份、可靠落盘及退出信号在目标运行时可达，必要时补适配。 |

## 3. 技术栈

Auto Store、草稿协议、真实文件后端、延迟响应夹具和子进程。文中路径以所属仓库为准。端别、版本和仓间路径按[设计约定](../../ARCHITECTURE.md#default-editor-design)核对。

## 4. 需求分析与背景调查

旧版 `editor_store.at` 的 `.Save` 曾跨等待持有下标，`QuitSaveClose` 有独立流程。历史复现包括写 B 后读 C、清理请求带 `seq=2, erev=1`。043 已关闭旧写入口，须在 044 的新提交路径上验证同样的时序。`drafts.at::d_valid_src` 不接收绝对路径，`d_settle` 会按序号清理。

沿用 031 独立恢复副本和 032 待核验保护。物理文件身份须与 044、050 共享。参见[评估实录](../../analysis/2026-12-22-default-editor-readiness.md)、[路线与基线](../../analysis/2026-12-22-default-editor-roadmap.md#plan-045)及[editor-safety](../../specs/editor-safety.md)、[draft-recovery](../../specs/draft-recovery.md)。本轮授权为制定计划，未变更实现、关联或发行状态。

## 5. 详细设计

### 并行修改边界与交接

- **标签和保存**　从已含 043、044 的主线开始。由 `src/front/editor_store.at` 的 `.Open` 负责规范身份和在途去重，在 `.Save` 和 `.QuitSaveClose` 复用 044 的提交结果，统一处理等待后的实例查找、脏标、结算和退出。不修改磁盘替换原语。
- **草稿和窗口**　负责 `src/back/drafts.at`、`api.at` 的 `draft_*` 接口以及 `app.at` 的关窗与恢复流程。046 决定目标路径、后缀显示及歧义选择，045 接收选定路径。不得在 `.Open` 再实现一套格式解析。
- **整合**　T-01 至 T-03 的开发可在 044 上推进。046 合入后，保留其 `.OpenFile`、`.OpenWikiLink` 及标题辅助函数，在 T-04 前对齐调用点。仅复核本案受影响的打开、保存和恢复用例。

### 功能行为

每次等待后重找原实例，关闭再开使用新代次，拒绝迟到操作。文档内保存串行，内存已更新时旧回执只前移持久化基准。普通、关闭和退出共用保存逻辑。结算绑定同文档同代且已确认的修订与序号，后端删除前逐条校验，未知和较新记录保留。退出重查所有标签并排空待写草稿，失败时留窗。库内沿用 v1 可读，外部文件用用户数据目录下独立 ID 和来源记录，恢复到新副本，不在文件旁建库。

**兼容与回退**　旧记录只读兼容，无法确定来源或结算状态时保留记录供人工恢复。未确认的最新按键不冒充已持久化。

### 规范增量

- SD-01 · `docs/specs/editor-safety.md` · 用稳定身份和提交快照替代等待后读取当前页，统一退出保存。对应 AC-01、AC-02。
- SD-02 · `docs/specs/draft-recovery.md` · 由序号清理改为按文档、代次和已保存修订限定，补单文件持久化。对应 AC-02、AC-03。

交付时据实更新架构中的已支持范围与路线表本行，保留未验证限制。

## 6. 测试设计

**本系列在审核前和合并前只测试本计划新增或修复的能力。完整功能测试套件仅在 [PLAN-057 最终阶段 T-05](../057-final-regression-and-bugfix.md#final-suite) 执行。** 开发、复审、合并均不得调用全量 gate、完整 UI 矩阵或历次计划的累计回归。

沿用 041 已交付的选择器。work 在 `tests/default-editor/045/` 新增本案清单和用例，执行 `node scripts/editor-check.mjs --plan 045` 仅跑无头项。另用 `node scripts/editor-check.mjs --plan 045 --desktop-only` 串行核验 V-02、V-03 的窗口关闭拦截和重启恢复。原生和 Vue 分别验证实际消费路径，相同后端与配置共享一次结果。所列验证均未执行。

| 用例 | 输入及生产入口 | 断言与证据 |
| --- | --- | --- |
| V-01 → AC-01 | 打开 A/B/C，延迟保存 B，分别关 A、切 C、关闭再打开 B，另并发打开同一文件两次。 | 记录真实请求路径、身份、读回及每页 dirty。B 只读写 B，新实例不接受旧回执，同一身份仅一页。 |
| V-02 → AC-02 | 修订 1 保存暂停，修订 2 的检查点先确认，再放行 1。分别走正常保存、保存退出，结算后强杀重启。 | 磁盘仍为 1 时必须可恢复 2，退出不得越过未保存提示。若继续保存 2，核对实际第二次提交再清理。 |
| V-03 → AC-03 | 库外两份同名绝对路径、未命名文档和旧 v1 草稿各留检查点，模拟损坏末条、拒写和退出取消。 | 恢复选中正确来源的最新有效副本，旧文件不变，损坏项可见，原目录无额外文件。拒写留窗。 |

work 记录命令、候选提交、环境、期望与实测值、原始证据路径和未覆盖项。review 独立核对实际消费路径和正反例，merge 核对提交与证据归属。漏测、跳过或零断言不得记为通过。

## 7. 验收标准

- AC-01（work，V-01）不存在下标漂移、串页清脏和重复标签。
- AC-02（work，V-02）旧回执不删除新稿，结算和复开能用真实磁盘证据对应。
- AC-03（work，V-03）库外恢复隔离、可重试，无静默丢弃。
- AC-04（review）独立核验 AC-01、AC-02、AC-03，缺陷有可重放输入、实际差异及关闭依据。
- AC-05（merge）归档版本与受审版本一致，规范、仓间依赖、证据链接及剩余限制可追溯。

## 8. 执行步骤

拟用分支 `codex/jade-045-tab-save-and-draft-recovery`，按实际改动仓使用 `/home/zpm/.codex/worktrees/jade-045/<repo>`。开工登记真实基点、上游版本和工作树，评审复用同树。

- [x] T-01（work · 核对前置 · V-01/AC-01）auto-jade 核对 043 原文修订和 044 版本结果，在 `.Open`、`.Save` 和回调引入稳定身份及去重，加入 A/B/C 可控调度。
- [x] T-02（work · 依赖 T-01 · V-02/AC-02）auto-jade、auto-ui 统一 `QuitSaveClose` 与正常保存，在 `d_settle` 实施双端上界并验证真实关窗。
- [x] T-03（work · 依赖 T-02 · V-03/AC-03）auto-jade、auto-lang 落地库外草稿与 v1 兼容，重启验收跨代、损坏和拒写路径。046 合入后由实施者更新基线，核对调用点再提交复审。
- [x] T-04（review · 依赖 T-03 · AC-04）在含 046 的主线上核对选定路径交给 `.Open` 后的身份一致性。按 §6 独立复核本案，冲突修复返回 work，失效的本案证据重取。
- [x] T-05（merge · 依赖 T-04 · AC-05）在 046 后合入，向 047 交付标签身份、检查点状态和待核验保护的实际版本与回执。核对受审版本，沉淀 §5 规范、更新路线与归档链接，记录关闭回执。

## 9. 复审记录

- 2026-12-24 · `stage: new` · PLAN-045 r2 · `outcome: pass` · `next: work`。开工依赖明确为 043 和 044。当前等 044 的版本读写回执，046 仅约束最终整合与合并。本次只修订调度、分工与交接，测试范围和验收标准不变。
- 初版记录（前置以 r2 为准）　2026-12-22 · `stage: new` · PLAN-045 r1 · `outcome: pass` · `next: work`。仅完成计划编制。待 [044](044-versioned-atomic-save.md) 交付后从 T-01 开始。开发、独立复审与合并均待执行。

- 2026-12-24 · `stage: work` · PLAN-045 r2 · `outcome: start` · `next: work`（T-01）。授权交付开工。工作树 `/home/zpm/.codex/worktrees/jade-045/auto-jade`，分支 `codex/jade-045-tab-save-and-draft-recovery`，基点 `63b5abe`（main，含 043/044 归档）；本 r2 计划文本自主检出未提交 WIP 原样带入本树（单一 Plan 写者 = 本会话）。只读依赖：auto-down `c4c9e89`、auto-lang `86254dedd7`、auto-ui 主检出 `5245b313`（该检出在 `spark-desktop-parity` 带他人 WIP，不触碰）。暂存范围 `/home/zpm/autostack/plan-artifacts/plan-045/`。046 尚为 drafting，T-04 前须纳入其正式提交后复核。

- 2026-12-24 · `stage: work` · PLAN-045 r2 · `outcome: execution_done`（T-01、T-02、T-03 完成；T-04 待 046 合入后复审）· `next: review`（前置未满足：046 仍在 `jade-046` 工作树开发中）。auto-jade 候选提交 `87ed28c`（分支 `codex/jade-045-tab-save-and-draft-recovery`，基点 `63b5abe`，树干净）；auto-ui 依赖提交 `204dc236`（分支 `plan-045-dev`，基点 auto-ui master `c1dac758`）。只读依赖：auto-lang `a67b9d0c9e`、auto-web `f5ea253`、auto-parser `c72274c`、auto-down `c4c9e89`（同组只读工作树）。
  - **实现**：`editor_store.at` 以 `tab_ident` 规范身份、读盘在途登记与焦点序号（`open_focus`）收口 `.Open`；`.Save`/`.QuitSaveClose` 共用保存链 `.SaveSeq`（按 `tab_uid` 快照与重查、只前移持久化基准、仅活动实例同步投影、同实例串行、迟到回执不改新实例、退出前重查全部标签）；`drafts.at` 结算双端上界、两库分置（`x%04d` 用户数据目录独立库 + `src_kind` 来源记录）、拒写具名返回、v1 只读兼容；`api.at` 增 `draft_alloc_ext`；`app.at` 退出/关闭确认层改两行动作并给库外恢复副本标题带来源路径。auto-ui：AV 宿主 `exit_on_close_request=false`，关窗请求作为根会话 `CloseRequest` 交给应用（未声明者照旧关闭）。
  - **轨道实勘（影响实现形态）**：Vue 轨对 store 自调用不等待（生成为裸调用），凡“调用后读结果/先分配再排水”的逻辑在 Vue 轨落空——故保存核心采用 `SaveSeq → SaveSeqNext → SaveSeq` 续调链并把草稿结算内联；草稿身份分配保持各入口内联。原生关窗在改动前实测**直接结束进程**（无提示），由 auto-ui 依赖提交修复；退出确认层四按钮在默认窗宽 1100×750 下横向溢出、“保存并退出”被滚动条遮住，已改两行布局。
  - **仓间职责核对**：auto-down 无需改动——恢复副本直接取检查点字节，不经编辑引擎重排（`045-v03-*` 副本另存字节 = 检查点字节）。auto-lang 无需改动——`Env.get` 数据目录解析、可靠落盘（044 原语）与 `Process.exit(0)` 退出信号在生成 Rust 后端与 AV 宿主均可达（`045-v03-backend`、`045-v02-av`）。auto-ui 一处改动（见上），其 auto-ui 本地未加单元测试，验证在消费端 `045-v02-av`。
  - **测试命令与结果**（Linux aarch64；Node 24.24.0；auto 0.1.0+v0.6-pre-1277-legacy-retire-71-ge70dca7；auto-ui-tool 自建 sha256 前缀 `6c770938`；后端 `auto-jade-d3c4876f-back` sha256 前缀 `58abd2f2`；`DISPLAY=:99`）。`node scripts/editor-check.mjs --plan 045` 5/5：`045-v01-store` 62/62（131 ms）、`045-v02-store` 58/58（141 ms）、`045-v03-store` 44/44（123 ms）、`045-v02-backend` 35/35（129 ms）、`045-v03-backend` 50/50（216 ms）。`--desktop-only` 串行 4/4：`045-v02-av` 14/14（本体 4462 ms，准备 9979 ms）、`045-v03-av` 18/18（本体 6849 ms，两次启动准备 9988 + 10786 ms）、`045-v02-vue` 16/16（本体 7262 ms，准备 268 ms）、`045-v03-vue` 17/17（本体 4351 ms，准备 278 ms）。9 个新增用例本体均 ≤10.000 s。证据 `/home/zpm/autostack/plan-artifacts/plan-045/evidence/`（`editor-check-045-headless.log`、`editor-check-045-desktop.log`、`results/*.json`、`shots/*.png`）。准备物均早于用例由显式构建阶段产生（engine、Vue 工程、后端二进制、auto-ui-tool），用例内不编译。
  - **上游观察（不属本案范围）**：auto-ui-tool `gen-vue` 在空 `gen/` 上首次只产出部分 natives 声明，第二次生成才补齐（`natives.d.ts` 13 行 → 19 行）；`scripts/regen-vue.mjs` 冷启动需先裸生成一次。auto-ui master 的 `Cargo.lock` 相对 auto-lang master `a67b9d0c9e` 已过期（构建会自动补 `chrono`/`sha2`），依赖提交未带入该锁文件变更。
  - **规范**：SD-01 落 `docs/specs/editor-safety.md` §6，SD-02 落 `docs/specs/draft-recovery.md` §5。架构已支持范围与路线表本行留 T-05（merge）据实更新。
  - **未验/限制**：浏览器宿主无窗口关闭拦截（Vue 桌面以进程被杀 + 重启验证恢复）；macOS/Windows 数据目录解析与原生关窗未实测；Vue 轨“保留草稿并退出”沿用既有 no-op 形态。

- 2026-12-24 · `stage: review` · PLAN-045 r2 · `review_scope: internal`（046 合入前的独立预审，非终审）· `outcome: pass_with_fixes`（预审时 `405cc68`：AC-01、AC-02、AC-03 通过；F-01 needs_fix，F-02、F-03 加固建议）。独立评审上下文只读复核 auto-jade `405cc68` 与 auto-ui `204dc236`，自跑无头 5 案并用草稿探针复现 F-01；桌面 4 案复用已提交证据未重跑。修复提交 `c7200b7`。
  - **F-01**（保存回执清草稿账只看修订不看序号：检查点在途时保存会留下一条无人认领的活记录，重启后提供与已存文件相同的“可恢复草稿”）——账面清理改为双端上界（`.SaveSeq` 与 `.DraftSettleOf`），回归断言加入 `045-v02-store`。**F-02**（失败的打开请求占用激活权）——失败时让回焦点序号，回归断言加入 `045-v01-store`。**F-03**（保留草稿关闭/退出未加 `sending` 门，可能与排水循环重入）——加门，未复现缺陷、按加固处理。另删除不可达的 `gone` 分支。
  - 修复后候选提交：`git log -1`（本回执所在提交的前一提交）。重取：无头 5/5（`045-v01-store` 65/65、`045-v02-store` 68/68、`045-v03-store` 44/44、`045-v02-backend` 35/35、`045-v03-backend` 50/50），桌面 4/4（`045-v02-av` 14/14 本体 5715 ms、`045-v03-av` 18/18 7448 ms、`045-v02-vue` 16/16 7327 ms、`045-v03-vue` 17/17 4431 ms）。首次重跑 `045-v02-av` 因首批按键早于文档打开而落空（窗口按干净文档退出），已让该用例在未产生检查点时重新启动一次再计时。

- 2026-12-25 · `stage: work` · PLAN-045 r2 · `outcome: execution_done`（纳入 046 后的基线）· `next: review`（T-04 终审）。046 已合入 main `7568cff`（归档 `docs/plans/archived/046-dual-format-workspace.md`）；main 并入本分支，调用点对齐：`.Open` 仍是树/链接/今日笔记/打开各口的唯一入口（`app.at` 四处 `store.Open`），树行、正文链接（`on "open-wiki-link": .OpenWikiLink`）与快速打开选定的路径都直接交给 `store.Open`，身份折叠在其后生效，`.Open` 内未再实现格式解析；标签标题改用 046 的 `strip_doc_ext`；`api.at` 在 046 的 `create_document_impl` 之上带 `draft_alloc_ext`。冲突仅 `.gitignore`、`api.at` 导入行、`editor_store.at` 被保存链取代的旧 `.Save`/`.QuitSaveClose`（取本案）。auto-ui 依赖提交变基到 auto-ui master `918d2648`（含 046 的 `623c6138`）后为 `313ec2cb`，工具按此重建。合并提交 `74512de`。
  - **对齐后重取**（机器另有构建，负载 4~9）：无头 5/5（65/65、68/68、44/44、35/35、50/50）；桌面 4/4——`045-v02-av` 14/14（本体 4425 ms）、`045-v03-av` 18/18（7410 ms）、`045-v02-vue` 16/16（7448 ms）、`045-v03-vue` 17/17（4619 ms）。首轮重跑失败的原因是上一次超时运行遗留的 Vite/后端进程占着测试端口（后续用例连到旧服务）以及 046 树行改为带扩展名显示、恢复行少一行高度导致的选择器/坐标失效；已修（会话库端口被占时具名失败，不再复用旧服务）。负载 9 时曾测得 9630/9683 ms，仍 ≤10 s。

- 2026-12-25 · `stage: review` · PLAN-045 r2 · `outcome: pass` · `review_scope: final` · `next: merge`（T-05）。独立终审上下文（与实现、预审分离）在 auto-jade `0785af0`（实现止于合并提交 `74512de`，其后两提交仅文档）与 auto-ui `313ec2cb` 上完成，正式评审 [PLAN-045-review.md](../../reviews/PLAN-045-review.md)（评审提交 `e3b3493`，仅文档），两树干净。评审自跑：无头 5/5、桌面 4/4（本体最大 7417 ms，均 ≤10 s），另以两项探针（16/16、24/24）复核 AC-01 与 AC-02/AC-03；制备物按时间晚于源码核对。AC-01、AC-02、AC-03 通过；预审 F-01~F-03 确认关闭。四项观察（O-1 auto-ui 改动无本地单测，“未声明处理器的窗口照旧关闭”分支只有代码审读；O-2 上一条预审回执对 `c7200b7` 的归属不够精确——该提交相对 `405cc68` 在 `editor_store.at` 的实现增量是 F-03 两处 `sending` 门与删除不可达分支，F-01/F-02 的双端上界与激活让回自 `dd1bae4` 起已在，`c7200b7` 为二者补的是回归断言；O-3 结算列目录与账面清理之间落地的检查点仍可能留下一条安全方向的活记录；O-4 Vue 轨保存在途时“保留草稿并关闭”要等保存落地，为既有形态）均不阻断。仅余 T-05 merge：归档、规范链接、路线与架构范围、auto-ui 依赖折叠、关闭回执。

- 2026-12-25 · `stage: merge` · PLAN-045 r2 · `outcome: pass` · 关闭回执。
  - **合入**：auto-jade main 快进到 `2aed65b`（受审实现 `74512de` + 仅文档后代 `9720c3b`/`0785af0`/评审 `e3b3493`/回执 `ff7fe50`，再并入 main 的 046 关闭回执 `69a6b5a`，实现、测试、规范相对受审提交零差异）。主检出中 045 计划的未提交副本（内容即已带进分支的 r2 文本）先备份到 `plan-artifacts/plan-045/main-wip-backup/` 再还原。auto-ui master 快进到 `313ec2cb`（auto-ui master `918d2648` 之上单提交）。
  - **归档与文档**：`ac2c5a8`——计划移入 `docs/plans/archived/`，`status: archived`；路线表本行与总览改为已交付（041–046 已归档，047 可开工）；`docs/ARCHITECTURE.md` 增补 PLAN-045 已支持范围与未验证项；044/046 归档件与评审文档指向本归档的链接同步。047 计划的提交文本未动，其工作副本里指向 045 的链接已改到归档路径。
  - **向 047 交付**：标签身份 = `tab_ident` 折叠后的路径串（实例身份 `tab_uid`）；检查点状态 = 草稿账 `draft_seq/draft_conf/draft_state` 与后端 `draft_settle` 双端上界；待核验保护 = `lc_review` 沿用 032/044，未改动。改名/移动后需按 032 既有做法用 `TabsRenamed` 同步 `path/key/title`（标题助手为 046 的 `strip_doc_ext`）；库外文件草稿的来源路径记录在检查点 meta 的 `path`，改名不涉及。
  - **清理**：`/home/zpm/.codex/worktrees/jade-045`（auto-jade、auto-ui、auto-lang、auto-web、auto-parser、auto-down 六个工作树）已移除；`auto-jade` 分支 `codex/jade-045-tab-save-and-draft-recovery` 与 `auto-ui` 分支 `plan-045-dev` 已删除（tip 均为默认分支祖先）；`plan-artifacts/plan-045/target-ui`（6.3 GB）与 auto-lang 组内 target 随工作树移除，scope 2.4 MB 保留证据、日志、准备脚本、评审探针与主检出副本备份；`.retention/policy.json` 登记 PLAN-045 为 `cleaned`。主检出保留 047 计划的未提交 WIP（仅改了其指向 045 的链接），未触碰其他仓工作树。
  - **遗留（不阻断，已如实记录）**：O-1 auto-ui 关窗适配的“未声明处理器照旧关闭”分支无自动化用例；O-3 结算列目录与账面清理之间落地的检查点可能留下一条安全方向的活记录；浏览器宿主无窗口关闭拦截；macOS/Windows 未实测；Vue 轨“保留草稿并退出”仍为 no-op；完整功能套件留 PLAN-057 T-05。上游观察：`gen-vue` 冷启动需两次生成才补齐 natives 声明；auto-ui master 的 `Cargo.lock` 相对 auto-lang master 过期。

## 10. 待澄清事项

无待定产品决策。若实际平台能力与上述约定不符，由牵头仓记录最小复现与解锁条件，保留未验状态。
