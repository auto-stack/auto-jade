---
plan_id: PLAN-055
status: archived
feature_name: 提供本地版本历史、差异比较与恢复副本
author: [codex]
created_at: 2026-12-22T08:13:23Z
updated_at: 2026-12-25T06:40:00Z
plan_revision: 2
completion_kind: delivered
current_step: 5
total_steps: 5
depends_on: [PLAN-047, PLAN-050]
affects: [auto-jade, auto-down, auto-ui, auto-lang]
supersedes_spec_components:
  - docs/specs/draft-recovery.md
  - docs/specs/editor-safety.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-22-default-editor-roadmap.md#plan-055
---

# PLAN-055 · P2 · 提供本地版本历史、差异比较与恢复副本

## 0. 变更摘要

**auto-jade 牵头。** 历史版本可以定位、比较和恢复，清理历史不影响任何待恢复草稿。

前置为 [047](047-safe-workspace-mutations.md) 与 [050](050-standalone-open-and-save-as.md) 的交付回执（承接 044 原子保存、045 稳定身份、047 改名继承与 050 另存新身份，与 049/052 正交，Wave 2 可并行开发）。交付后按[路线表](../../analysis/2026-12-22-default-editor-roadmap.md#plan-055)移交。

## 1. 目标

已经成功保存、关闭后才发现误改，也能取回旧版。用户能区分撤销、未保存草稿与持久版本。

## 2. 架构方案

从 044 成功提交和 045 稳定身份派生版本记录，独立于草稿存储。旧内容在替换前暂存，提交确认后发布，恢复默认打开新副本。

| 仓库 | 交付责任 |
| --- | --- |
| auto-jade | 拟增 `src/back/history.at`、历史 API 和历史面板，接保存、改名、另存、比较、恢复副本与清理。 |
| auto-down | 复用原文范围与标题索引显示差异上下文，不把格式化结果写进历史。 |
| auto-ui | 复用 `ui/code_editor/diff` 或并列只读控件，显示版本时间、路径、大小及损坏状态，核验焦点隔离。 |
| auto-lang | 复用用户数据目录、原子提交和容量错误上报。核验只删除本方案创建且可识别的历史项。 |

## 3. 技术栈

Auto 本地存储、原文差异、文件服务、保留与清理策略。文中路径以所属仓库为准。端别、版本和仓间路径按[设计约定](../ARCHITECTURE.md#default-editor-design)核对。

## 4. 需求分析与背景调查

`src/back/drafts.at` 为未保存稿提供检查点，保存后结算。`lifecycle.at` 保护回收站，两者均不提供持续的已保存版本列表。

只覆盖本地文档历史。不承诺同步、回退附件实体或无上限保留。2026-12-25 实勘：`auto-ui` `ui/code_editor/diff` 已提供 `diff_lines`/`diff_snapshots`/`refine_inline` 纯差异算法，`auto-lang` `env::local_data_dir()` 已就绪；可组合双只读对比视图展示版本差异。参见[评估实录](../analysis/2026-12-22-default-editor-readiness.md)、[路线与基线](../analysis/2026-12-22-default-editor-roadmap.md#plan-055)及[draft-recovery](../specs/draft-recovery.md)、[editor-safety](../specs/editor-safety.md)。已获用户授权按依赖顺序实施与交付。

## 5. 详细设计

### 界面设计图

![PLAN-055 本地版本历史侧栏与只读双栏差异对比设计图](../attachments/designs/055-version-history-and-diff.jpg)

首改保留原版，后续按内容去重，无改动、取消、失败不新增成功记录。改名保持来源，另存建立新身份。拟设每文档最多 20 个历史版本、全局 512 MiB，配置可调。先确认新记录可读再按最旧淘汰，正在查看或恢复中的记录不删。历史不足或写失败时明示本次无历史保护并提供取消，不得伪造回执。恢复副本先可比较，明确选择写回才重新走 044 冲突检查。

**兼容与回退**　历史目录与草稿隔离，可关闭历史保留，不影响正常保存、草稿发现和恢复。损坏条目保留诊断信息。

### 规范增量

- SD-01 · `docs/specs/draft-recovery.md` · 区分未保存的检查点与已保存版本，新增独立保留边界。对应 AC-01、AC-03。
- SD-02 · `docs/specs/editor-safety.md` · 历史恢复默认打开副本，覆盖前重新核对当前磁盘版本。对应 AC-02。

交付时据实更新架构中的已支持范围与路线表本行，保留未验证限制。

## 6. 测试设计

**本系列在审核前和合并前只测试本计划新增或修复的能力。完整功能测试套件仅在 [PLAN-057 最终阶段 T-05](057-final-regression-and-bugfix.md#final-suite) 执行。** 开发、复审、合并均不得调用全量 gate、完整 UI 矩阵或历次计划的累计回归。

沿用 041 已交付选择器。work 在 `tests/default-editor/055/` 新增本案清单和用例，执行 `node scripts/editor-check.mjs --plan 055` 仅跑无头项。本案用无头浏览器或离屏控件完成，无需占用用户桌面。原生和 Vue 分别验证实际消费路径，相同后端与配置共享一次结果。所列验证均未执行。

| 用例 | 输入及生产入口 | 断言与证据 |
| --- | --- | --- |
| V-01 → AC-01 | 依次保存 A→B→C，重复保存 C、取消一次、模拟提交失败，再改名、另存并重启。 | 核对旧版 A/B 的原始字节、去重、来源及新旧身份。无虚构版本。 |
| V-02 → AC-02 | 比较 B 与当前脏页，恢复 B 到新标签，随后外部改盘再尝试写回原路径。 | 原页和外部内容保持，冲突可见，副本可另存并重开。 |
| V-03 → AC-03 | 用小配额验证边界内外、历史损坏、暂存被中断、清理失败、同时有未结算草稿和被查看的记录。 | 查看清理清单、提示与重启结果。逐字节校验草稿和使用中记录，失败不能标为已保护。 |

work 记录命令、候选提交、环境、期望与实测值、原始证据路径和未覆盖项。review 独立核对实际消费路径和正反例，merge 核对提交与证据归属。漏测、跳过或零断言不得记为通过。

## 7. 验收标准

- AC-01（work，V-01）历史跨重启可验证，改名继承但另存不混同。
- AC-02（work，V-02）恢复不破坏当前工作，实际写回经过版本检查。
- AC-03（work，V-03）容量策略可预期，历史清理不碰草稿和原件。
- AC-04（review）独立核验 AC-01、AC-02、AC-03，缺陷有可重放输入、实际差异及关闭依据。
- AC-05（merge）归档版本与受审版本一致，规范、仓间依赖、证据链接及剩余限制可追溯。

## 8. 执行步骤

拟用分支 `plan-055-dev`，按实际改动仓使用 `/home/zpm/autostack/.wt/jade-055/<repo>`（Wave 2 与 PLAN-049、PLAN-052 并行开发）。开工登记真实基点、上游版本和工作树，评审复用同树。

- [x] T-01（work · 核对前置 · V-01/AC-01）auto-jade、auto-lang 在 `history.at` 建独立存储、提交状态与来源映射，验证重启选取。
- [x] T-02（work · 依赖 T-01 · V-02/AC-02）auto-jade、auto-ui、auto-down 在历史面板接只读差异及恢复副本，验证冲突保护。
- [x] T-03（work · 依赖 T-02 · V-03/AC-03）auto-jade 在清理任务中加入配额、占用和异常保护，注入损坏及中断后复核。
- [x] T-04（review · 依赖 T-03 · AC-04）按 §6 复核本案验收，记录独立结论。修复返回对应 work 步骤，失效证据重取。
- [x] T-05（merge · 依赖 T-04 · AC-05）核对实际合入版本，沉淀 §5 规范、更新路线与归档引用，记录关闭回执。

## 9. 复审记录

- 2026-12-25 · `stage: merge` · PLAN-055 r2 · checkpoints `prepared` / `landed` / `canonical_verified` / `archived` / `cleaned` · `outcome: pass` · 关闭回执。
  - **受审与合入**：独立终审 [PLAN-055-review](../../reviews/PLAN-055-review.md) 通过（`reviewed_commit: a2a93d1`，docs-only 评审提交 `6cf6e2f`）；因 PLAN-048 先期合入主线，本案零冲突变基到 `d5b96a8`（→ `8ecdf0e` / `a195945` / `5ca61db`），基于最新 `auto-ui master` (`2e7ba2de`) 与 `auto-down master` (`3e3cfd2`) 重建后端与 Vue 后复跑 `node scripts/editor-check.mjs --plan 055` 3/3 全绿（128/128 断言，wallMs 488/2243/405 ms），随后 `--ff-only` 合入 `auto-jade main`。兄弟仓零改动。
  - **规范与归档**：SD-01 落 `docs/specs/draft-recovery.md` §6，SD-02 落 `docs/specs/editor-safety.md` §8；本计划 `git mv` 至 `docs/plans/archived/055-local-version-history.md`，`docs/ARCHITECTURE.md` 与路线表同步更新；legacy `specs.json` 未写。
  - **清理**：工作树 `/home/zpm/autostack/.wt/jade-055`、已合入分支 `plan-055-dev` 与暂存范围 `/home/zpm/autostack/plan-artifacts/plan-055` 核验清理。已知未验边界（原生 AV 桌面窗实操、macOS/Windows 与多会话并发写同一历史库）如实保留。
- 2026-12-25 · `stage: review` · PLAN-055 r2 · `review_scope: final` · `outcome: pass` · `next: merge`（T-04 独立终审通过，`status: reviewed`，`current_step: 4`）。
  - 正式评审文档：[PLAN-055-review.md](../../reviews/PLAN-055-review.md)。
  - 受审基线：`auto-jade` 分支 `plan-055-dev`、`reviewed_commit: a2a93d1`（基点 `7a85b46`，work 文档回执 `ffb43c2`；只读兄弟仓零改动）。
  - 独立复核：覆盖 AC-01..AC-04 与 SD-01/SD-02（零 legacy `specs.json` 写入）；无头选择器 `--plan 055` 亲跑 3/3 全绿（128/128 断言：`055-v01-history-backend` 54/54 · 515 ms、`055-v02-diff-restore-vue` 30/30 · 2395 ms、`055-v03-quota-corrupt-isolation` 44/44 · 487 ms，均 ≤ 10 s）；另完成 4 组 34/34 独立边界探针与视觉截图核验，无阻断发现（3 项低优先级观察与无头/跨平台限制如实记录于评审文档）。交 T-05（merge）执行合入、规范落位、路线更新与归档。
- 2026-12-25 · `stage: work` · PLAN-055 r2 · `outcome: pass` · `next: review`（T-01..T-03 全部完成，`status: execution_done`，`current_step: 3`）。
  - **工作树与候选提交**：分支 `plan-055-dev`（基点 `7a85b46`），工作树 `/home/zpm/autostack/.wt/jade-055/auto-jade`（只读仓 `auto-down`/`auto-ui`/`auto-lang`/`auto-web`/`auto-parser` 零源码改动）；候选提交 `a2a93d1`（实现 `src/back/history.at`、`src/back/{versioned_save,lifecycle,api}.at`、`src/front/history_panel.at`、`src/front/{app,editor_store,status_bar}.at`、`tests/default-editor/055/`、规范增量 `docs/specs/draft-recovery.md` §6 与 `docs/specs/editor-safety.md` §8）。
  - **构建与验证环境**：Linux aarch64；Node `v24.24.0`；`auto-ui-tool` (`/home/zpm/autostack/plan-artifacts/bin/auto-ui-tool`)；生成 Rust 后端 `auto-jade-8c139880-back`（`CARGO_BUILD_JOBS=6 CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-055/target cargo build -p auto-jade-8c139880-back` 绿）；Vue 生成链 `AUTO_EXE=/home/zpm/autostack/plan-artifacts/plan-055/auto-gen-vue.sh node scripts/regen-vue.mjs`（`vue-tsc && vite build` 绿，engine dist 鲜度通过）；隔离端口后端 `9557`、前端 `5581`。
  - **定向验证命令**：`AUTO_JADE_055_PORT=9557 AUTO_JADE_055_FRONT_PORT=5581 node scripts/editor-check.mjs --plan 055`（3/3 用例全绿，合计 **128/128** 断言，单项 `wallMs` 均远低于 10000 ms）：
    - `055-v01-history-backend`（V-01 → AC-01）：**54/54** 断言通过，`wallMs: 509 ms`（A→B→C 两阶段提交、重复 C 零冗余、冲突/写失败零虚构、历史写失败「本次无历史保护」取消与显式继续、禁用开关、改名继承与另存独立身份、跨重启逐字节校验 A/B）。
    - `055-v02-diff-restore-vue`（V-02 → AC-02）：**30/30** 断言通过，`wallMs: 2248 ms`（无头 Chromium + Vue：HISTORY 面板、加 pin 与只读双栏差异含章节标题上下文与焦点隔离、恢复 B 到新副本标签保持原脏页与磁盘不变、副本另存与重开、外部改盘后写回触发 PLAN-044 冲突保护、损坏条目「损坏诊断」徽标与错误横幅）。
    - `055-v03-quota-corrupt-isolation`（V-03 → AC-03）：**44/44** 断言通过，`wallMs: 418 ms`（小单文档与全局字节配额淘汰、占用中记录免删、单条超配额诚实拒写、损坏条目诊断保留且拒读、暂存中断崩溃重启恢复与回收、清理失败诚实回报、异物文件保护、未结算草稿与源文档逐字节零改动）。
  - **原始证据路径**：
    - `/home/zpm/autostack/plan-artifacts/plan-055/055-v01-history-backend.json`
    - `/home/zpm/autostack/plan-artifacts/plan-055/055-v02-diff-restore-vue.json`
    - `/home/zpm/autostack/plan-artifacts/plan-055/055-v03-quota-corrupt-isolation.json`
    - `/home/zpm/autostack/plan-artifacts/plan-055/v02-history-diff.png`
  - **已知限制（如实登记）**：原生 AV 桌面窗未在无头环境自动拉起真机窗口交互（与 PLAN-050 同口径，前后端同源 `.at` 与共享生成 Rust 后端已实证）；macOS/Windows 路径与多会话并发写同一历史库未实测；超大文件（>220 变更行）差异退化为块级删除/新增展示以保证响应时延。
- 2026-12-25 · `stage: new` · PLAN-055 r2 · `outcome: pass` · `next: work`。扫描更新至 P0 交付后基线，改 `depends_on: [PLAN-047, PLAN-050]`（纳入 Wave 2 与 049/052 并行开发），补充界面设计图 `attachments/designs/055-version-history-and-diff.jpg`。
- 2026-12-22 · `stage: new` · PLAN-055 r1 · `outcome: pass` · `next: work`。仅完成计划编制。待 [054](054-relative-assets-and-images.md) 交付后从 T-01 开始。开发、独立复审与合并均待执行。

## 10. 待澄清事项

T-01 由 auto-jade 以可调参数固定本地保留默认值并写入用户说明。数值是本路线建议，容量测试另用小配额。
