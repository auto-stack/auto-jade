---
plan_id: PLAN-045
status: executing
feature_name: 消除标签竞态，按已保存修订结算草稿
author: [codex]
created_at: 2026-12-22T08:08:22Z
updated_at: 2026-12-24T06:10:00Z
plan_revision: 2
current_step: 0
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

**第 3 批。** [043](archived/043-source-editor-and-preview.md) 已交付，待 [044](archived/044-versioned-atomic-save.md) 合入即可开始 T-01，与尚未完成的 [046](046-dual-format-workspace.md) 并行。T-04 前纳入 046 的正式提交，045 在 046 后、[047](047-safe-workspace-mutations.md) 前合入。见[四批路线](../analysis/2026-12-22-default-editor-roadmap.md#plan-045)和[合并顺序与修改边界](../analysis/2026-12-22-default-editor-roadmap.md#p0-integration)。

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

Auto Store、草稿协议、真实文件后端、延迟响应夹具和子进程。文中路径以所属仓库为准。端别、版本和仓间路径按[设计约定](../ARCHITECTURE.md#default-editor-design)核对。

## 4. 需求分析与背景调查

旧版 `editor_store.at` 的 `.Save` 曾跨等待持有下标，`QuitSaveClose` 有独立流程。历史复现包括写 B 后读 C、清理请求带 `seq=2, erev=1`。043 已关闭旧写入口，须在 044 的新提交路径上验证同样的时序。`drafts.at::d_valid_src` 不接收绝对路径，`d_settle` 会按序号清理。

沿用 031 独立恢复副本和 032 待核验保护。物理文件身份须与 044、050 共享。参见[评估实录](../analysis/2026-12-22-default-editor-readiness.md)、[路线与基线](../analysis/2026-12-22-default-editor-roadmap.md#plan-045)及[editor-safety](../specs/editor-safety.md)、[draft-recovery](../specs/draft-recovery.md)。本轮授权为制定计划，未变更实现、关联或发行状态。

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

**本系列在审核前和合并前只测试本计划新增或修复的能力。完整功能测试套件仅在 [PLAN-057 最终阶段 T-05](057-final-regression-and-bugfix.md#final-suite) 执行。** 开发、复审、合并均不得调用全量 gate、完整 UI 矩阵或历次计划的累计回归。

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

- [ ] T-01（work · 核对前置 · V-01/AC-01）auto-jade 核对 043 原文修订和 044 版本结果，在 `.Open`、`.Save` 和回调引入稳定身份及去重，加入 A/B/C 可控调度。
- [ ] T-02（work · 依赖 T-01 · V-02/AC-02）auto-jade、auto-ui 统一 `QuitSaveClose` 与正常保存，在 `d_settle` 实施双端上界并验证真实关窗。
- [ ] T-03（work · 依赖 T-02 · V-03/AC-03）auto-jade、auto-lang 落地库外草稿与 v1 兼容，重启验收跨代、损坏和拒写路径。046 合入后由实施者更新基线，核对调用点再提交复审。
- [ ] T-04（review · 依赖 T-03 · AC-04）在含 046 的主线上核对选定路径交给 `.Open` 后的身份一致性。按 §6 独立复核本案，冲突修复返回 work，失效的本案证据重取。
- [ ] T-05（merge · 依赖 T-04 · AC-05）在 046 后合入，向 047 交付标签身份、检查点状态和待核验保护的实际版本与回执。核对受审版本，沉淀 §5 规范、更新路线与归档链接，记录关闭回执。

## 9. 复审记录

- 2026-12-24 · `stage: new` · PLAN-045 r2 · `outcome: pass` · `next: work`。开工依赖明确为 043 和 044。当前等 044 的版本读写回执，046 仅约束最终整合与合并。本次只修订调度、分工与交接，测试范围和验收标准不变。
- 初版记录（前置以 r2 为准）　2026-12-22 · `stage: new` · PLAN-045 r1 · `outcome: pass` · `next: work`。仅完成计划编制。待 [044](archived/044-versioned-atomic-save.md) 交付后从 T-01 开始。开发、独立复审与合并均待执行。

- 2026-12-24 · `stage: work` · PLAN-045 r2 · `outcome: start` · `next: work`（T-01）。授权交付开工。工作树 `/home/zpm/.codex/worktrees/jade-045/auto-jade`，分支 `codex/jade-045-tab-save-and-draft-recovery`，基点 `63b5abe`（main，含 043/044 归档）；本 r2 计划文本自主检出未提交 WIP 原样带入本树（单一 Plan 写者 = 本会话）。只读依赖：auto-down `c4c9e89`、auto-lang `86254dedd7`、auto-ui 主检出 `5245b313`（该检出在 `spark-desktop-parity` 带他人 WIP，不触碰）。暂存范围 `/home/zpm/autostack/plan-artifacts/plan-045/`。046 尚为 drafting，T-04 前须纳入其正式提交后复核。

## 10. 待澄清事项

无待定产品决策。若实际平台能力与上述约定不符，由牵头仓记录最小复现与解锁条件，保留未验状态。
