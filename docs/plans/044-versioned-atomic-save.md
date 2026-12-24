---
plan_id: PLAN-044
status: executing
feature_name: 实现版本检查、原子保存和外改冲突处理
author: [codex]
created_at: 2026-12-22T08:08:22Z
updated_at: 2026-12-24T02:31:34Z
plan_revision: 2
current_step: 0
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

**第 2 批。** [041](archived/041-editor-runtime-and-scoped-checks.md) 已交付，可与 [046](046-dual-format-workspace.md) 同时开始 T-01。T-02 使用 [042](archived/042-source-ranges-and-fixtures.md) 样本和 [043](archived/043-source-editor-and-preview.md) 原文缓冲，两项均已交付。044 在 043 后合入，先于 046 和 [045](045-tab-save-and-draft-recovery.md)。见[四批路线](../analysis/2026-12-22-default-editor-roadmap.md#plan-044)和[合并顺序与修改边界](../analysis/2026-12-22-default-editor-roadmap.md#p0-integration)。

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

Auto 文件 API、各平台本地文件系统、故障注入、原生及 Vue Store。文中路径以所属仓库为准。端别、版本和仓间路径按[设计约定](../ARCHITECTURE.md#default-editor-design)核对。

## 4. 需求分析与背景调查

`write_wiki(path, body)` 返回布尔值。`wsys.at::write_body` 重读并合成正文，可能更新 `updated_at`。`auto-lang/stdlib/ace/sys/file.at` 已有调用 `pf_flush` 的 `write_bytes` 及 `replace_atomic`，实际服务端可达性待证。

按 041 锁定的执行路径逐平台确认语义。限制为可验证的本地普通文件，网络盘和链接目标策略未证实则禁原地写。参见[评估实录](../analysis/2026-12-22-default-editor-readiness.md)、[路线与基线](../analysis/2026-12-22-default-editor-roadmap.md#plan-044)及[editor-safety](../specs/editor-safety.md)。本轮授权为制定计划，未变更实现、关联或发行状态。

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

**本系列在审核前和合并前只测试本计划新增或修复的能力。完整功能测试套件仅在 [PLAN-057 最终阶段 T-05](057-final-regression-and-bugfix.md#final-suite) 执行。** 开发、复审、合并均不得调用全量 gate、完整 UI 矩阵或历次计划的累计回归。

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

- [ ] T-01（work · 核对前置 · V-01/AC-01）auto-lang、auto-jade 核对 041 的 AV 与 Vue 实际 Rust 后端，交付平台能力表、版本读写及排他新建约定。V-01 的应用验证随 T-02 完成。
- [ ] T-02（work · 依赖 T-01 · V-02/AC-02）auto-jade 接入 043 原文与版本读写，auto-ui 接冲突界面。用 042 固定样本完成 V-01、V-02，保留禁写退路。
- [ ] T-03（work · 依赖 T-02 · V-03/AC-03）auto-jade、auto-lang 对真实后端执行定点并发与中断，复开核对字节、权限及残留。
- [ ] T-04（review · 依赖 T-03 · AC-04）按 §6 复核本案验收，记录独立结论。修复返回对应 work 步骤，失效证据重取。
- [ ] T-05（merge · 依赖 T-04 · AC-05）在含 043 的主线合入版本读写，记录接口、实际提交和证据，通知 046 接安全新建、045 从 T-01 开工。核对受审版本，沉淀 §5 规范、更新路线与归档链接，记录关闭回执。

## 9. 复审记录

- 2026-12-24 · `stage: new` · PLAN-044 r2 · `outcome: pass` · `next: work`。开工依赖从 043 调整为 041，043 约束原文接线。现在可执行 T-01，先与 046 对齐排他新建接口。本次只修订调度、分工与交接，测试范围和验收标准不变。
- 初版记录（前置以 r2 为准）　2026-12-22 · `stage: new` · PLAN-044 r1 · `outcome: pass` · `next: work`。仅完成计划编制。待 [043](archived/043-source-editor-and-preview.md) 交付后从 T-01 开始。开发、独立复审与合并均待执行。

## 10. 待澄清事项

T-01 由 auto-lang 给出各后端的提交保证及竞态实测。缺少保护的组合只能另存，不能签署该平台的原地写能力。
