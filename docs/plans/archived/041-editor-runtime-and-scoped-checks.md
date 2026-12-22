---
plan_id: PLAN-041
status: archived
feature_name: 恢复原生与 Vue 启动，分离定向测试入口
author: [codex]
created_at: 2026-12-22T08:08:22Z
updated_at: 2026-12-23T02:40:00Z
plan_revision: 2
current_step: 5
total_steps: 5
depends_on: []
affects: [auto-jade, auto-down, auto-ui, auto-lang]
supersedes_spec_components:
  - docs/specs/release-readiness.md
  - docs/specs/editor-host-capabilities.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-22-default-editor-roadmap.md#plan-041
---

# PLAN-041 · P0 · 恢复原生与 Vue 启动，分离定向测试入口

## 0. 变更摘要

**auto-jade 牵头。** 干净检出可启动两端，按计划号只能选中本案测试。

无前置计划，可从 T-01 开始。交付后按[路线表](../../analysis/2026-12-22-default-editor-roadmap.md#plan-041)移交。

## 1. 目标

先让后续每一个验收动作有可重建的入口。开发者能从空产物目录启动编辑器，维护者能在不占用日常桌面的情况下选跑某项能力。

## 2. 架构方案

从 `pac.at` 到原生 AV/AGE 消费路径和 Vue 生成路径分别验证。先确认实际支持的前后端组合，再迁移应用语法和绑定。两端共用后端能力定义，移除对已退役 VM 入口的运行依赖。

| 仓库 | 交付责任 |
| --- | --- |
| auto-jade | 核对 `pac.at`、`src/{back,front}`、`scripts/{regen-vue,serve-back}.mjs`。删除经证实未消费的错误依赖或固定真实来源，交付一键启动说明与按号测试入口。 |
| auto-down | 固定 `autodown/packages/engine` 的可重建版本和导出，验证生成工程实际加载的引擎与样本解析结果。 |
| auto-ui | 跟踪 `ace_node_desktop/{package_view,widgets/resources}.rs` 的控件创建、事件回传和文件服务。用小窗证明目标声明生效。 |
| auto-lang | 用最小应用核对 AV、后端、Vue 生成和带连字符的事件名。区分应用迁移和工具链缺陷，仅为可独立复现的缺陷改生产路径。 |

## 3. 技术栈

Auto CLI、AGE、Vue 3、Vite、Node.js、Playwright。文中路径以所属仓库为准。端别、版本和仓间路径按[设计约定](../../ARCHITECTURE.md#default-editor-design)核对。

## 4. 需求分析与背景调查

`pac.at` 指向缺失的 stylekit，`scripts/serve-back.mjs` 和旧矩阵沿用 VM。隔离实验在 `wsys.at` 的 `has`、草稿类型及 `on "open-wiki-link"` 先后中断。`scripts/gate.mjs` 直接串起旧矩阵和全部 E2E。

auto-lang 1428–1432 在推进 AACE，其中 1430 是内存事件检查。须另证本应用实际采用的编译与窗口路径。参见[评估实录](../../analysis/2026-12-22-default-editor-readiness.md)、[路线与基线](../../analysis/2026-12-22-default-editor-roadmap.md#plan-041)及[release-readiness](../../specs/release-readiness.md)、[editor-host-capabilities](../../specs/editor-host-capabilities.md)。本轮授权为制定计划，未变更实现、关联或发行状态。

## 5. 详细设计

记录四仓提交、CLI 实际路径/版本、生成器和依赖锁、启动参数、操作系统与显示协议。新增 `scripts/editor-check.mjs` 和 `tests/default-editor/041/`，每个计划目录登记 case、轨道、准确命令、桌面需求与预期断言数。`--plan NNN --list` 只列清单，单号模式校验归属，参数缺失、跨号、空选、子进程失败或零断言返回非零。桌面组单独选择。核对本系列审核与合并入口，移除任何隐含的全量调用，保留历史断言给 057 迁移。

首轮在隔离目录记录 `auto --version`，从 `auto run -r av` 和 `pnpm build` 分别复现原生、Vue 的首个失败点。单独验证后端和最小事件应用。把能在干净检出重复成功的启动方式落入仓库说明，失败的探查命令不得作为验收命令。

拟建清单为 `tests/default-editor/NNN/cases.json`。每个条目至少有编号、所属仓、用例、端别、运行目录、命令及参数、是否需要真实桌面、预期断言与结果文件。子命令必须限制到该案测试文件或精确用例，核对实际执行标识与选择清单一致。无头结果与真机结果分列，不允许只跑无头就宣称真机通过。将非本案的模拟用例混入选择器时须在启动任何子进程前拒绝。

**兼容与回退**　保留历史 RC 说明，旧版结果只读。若某端事件无法到达真实消费者，交最小复现、错误层与解锁版本，该端仍待验。

### 规范增量

- SD-01 · `docs/specs/release-readiness.md` · 从历史 VM 试用口径扩充为有工具链指纹的双端开发基线，分开定向验证和最终回归。对应 AC-01、AC-03。
- SD-02 · `docs/specs/editor-host-capabilities.md` · 从旧载体记载补充当前控件挂载与事件的实测边界。对应 AC-02。

交付时据实更新架构中的已支持范围与路线表本行，保留未验证限制。

## 6. 测试设计

**本系列在审核前和合并前只测试本计划新增或修复的能力。完整功能测试套件仅在 [PLAN-057 最终阶段 T-05](../057-final-regression-and-bugfix.md#final-suite) 执行。** 开发、复审、合并均不得调用全量 gate、完整 UI 矩阵或历次计划的累计回归。

以下选择器由 T-03 新建。work 在 `tests/default-editor/041/` 新增本案清单和用例，执行 `node scripts/editor-check.mjs --plan 041` 仅跑无头项。**r2 修订（2026-12-23，T-04 复审 F-01 关闭依据）**：V-01、V-02 的原生窗口与 Vue 浏览器部分属于构建/集成验证道——原生 AV 启动含生成 Rust 后端与 cargo 构建（实测热启动约 13.7s，超过新增用例 10 秒上限，且日常测试不得隐式构建），故不登记为 `cases.json` 桌面项；由 §9 记录的驱动脚本与原始日志单独取证，结果不计入 `--plan 041` 无头运行。`--desktop-only` 的选择语义仍由 V-03 的哨兵桌面项验证；041 清单当前无桌面项，`--plan 041 --desktop-only` 按空选返回非零（fail-closed），不静默通过。

| 用例 | 输入及生产入口 | 断言与证据 |
| --- | --- | --- |
| V-01 → AC-01 | 空产物目录构建，分别启动原生和 Vue，打开隔离样例并读取后端返回的已知文字。 | 记录两条单命令、进程、版本和实际显示值。删除临时补位路径再跑仍成功。**r2**：构建/集成道证据（§9），不登记桌面项。 |
| V-02 → AC-02 | 通过小窗和 Vue 真实控件各点一次 `[[欢迎]]`，再点普通文字。 | 记录正确来源的一次导航与零次误发。错误事件声明有可定位的诊断或拒绝证据。**r2**：构建/集成道证据（§9），不登记桌面项。 |
| V-03 → AC-03 | 以 041 和隔离的哨兵计划验证选择器，试空号、空集合、混号、零断言和失败子进程。 | 哨兵无执行标记，负例全部非零。正常无头选择不创建桌面窗口且清单和结果逐项相符。 |

work 记录命令、候选提交、环境、期望与实测值、原始证据路径和未覆盖项。review 独立核对实际消费路径和正反例，merge 核对提交与证据归属。漏测、跳过或零断言不得记为通过。

## 7. 验收标准

- AC-01（work，V-01）两端可重建，均不要求本机旧生成物、未声明依赖或 VM。
- AC-02（work，V-02）正例从组件走到应用，未绑定的输入不能冒充成功。
- AC-03（work，V-03）选择器无隐式全量路径，各类失败可被审核发现。
- AC-04（review）独立核验 AC-01、AC-02、AC-03，缺陷有可重放输入、实际差异及关闭依据。
- AC-05（merge）归档版本与受审版本一致，规范、仓间依赖、证据链接及剩余限制可追溯。

## 8. 执行步骤

拟用分支 `codex/jade-041-editor-runtime-and-scoped-checks`，按实际改动仓使用 `/home/zpm/.codex/worktrees/jade-041/<repo>`。开工登记真实基点、上游版本和工作树，评审复用同树。

- [x] T-01（work · 核对前置 · V-01/AC-01）auto-jade、auto-lang 在 `pac.at` 与后端最小工程确认可用组合，补启动脚本与干净构建说明。
- [x] T-02（work · 依赖 T-01 · V-02/AC-02）auto-ui、auto-down、auto-jade 打通实际控件到 `src/front/app.at` 的事件，记录原生与 Vue 指纹及最小反例。
- [x] T-03（work · 依赖 T-02 · V-03/AC-03）auto-jade 新建选择器和独立测试目录，分离旧 `scripts/gate.mjs` 调用，验证失败传播与隔离。
- [x] T-04（review · 依赖 T-03 · AC-04）按 §6 复核本案验收，记录独立结论。修复返回对应 work 步骤，失效证据重取。
- [x] T-05（merge · 依赖 T-04 · AC-05）核对实际合入版本，沉淀 §5 规范、更新路线与归档引用，记录关闭回执。

## 9. 复审记录

- 2026-12-22 · `stage: new` · PLAN-041 r1 · `outcome: pass` · `next: work`。仅完成计划编制。实施起点为 T-01。开发、独立复审与合并均待执行。

- 2026-12-23T01:20:00Z · `stage: work` · PLAN-041 r1 · `outcome: pass` · `execution_done` ·
  worktrees `/home/zpm/.codex/worktrees/jade-041/<repo>` · branch
  `codex/jade-041-editor-runtime-and-scoped-checks` · commits: auto-jade `c3fd8b7`
  (backend AGE migration), `dfbbd89` (named-import API scope/AdPage/scalar guard),
  `56d6c3f` (startup scripts + clean-build docs), `db58849` (scoped selector + 041
  headless case); auto-lang `b845a3769` (a2r emitter string/time/hash semantics);
  auto-web `f5ea253` (api_impl companion source_dir/provider); auto-ui `e6584b8a`
  (`.wait` API import), `752e9067` (`json.to_value(api().wait)` JSON.parse),
  `c0a5dd99` (`auto-ui-tool serve-back` a2r Rust backend), `2effc626` (checked AV
  `autodown_editor` projection + oninput/open-wiki-link events); auto-down unchanged
  `48cd962` (engine dist rebuilt in worktree, guard ok).
  **T-01/V-01/AC-01**: `pac.at` selects `api: "rust"`; backend migrated to the AV/a2r
  common subset (typed lists, AdPage record, Hash.file_sha256, local_timestamp,
  scalar len/slice/substr/char_at, try/catch lowering, fs.tree depth). Tool
  fingerprints: `auto 0.1.0+v0.6-pre-1277-legacy-retire-74-ge9602e0`; `auto-ui-tool`
  built from worktree at `plan-artifacts/plan-041/target-ui/debug/auto-ui-tool`
  (with `--features auto-ui-runtime/linux-x11`). Native AV `auto run -r av` on
  isolated workspace `plan-artifacts/plan-041/ws1` opened the window (X11 :99,
  `evidence/av-window.png`, `evidence/av2-03-welcome.png`); Vue `auto run -r vue`
  served front on :4181 and backend on :8080; `node scripts/regen-vue.mjs` rc=0
  (`regen-vue.log`, `vue-build.log`); `node scripts/serve-back.mjs` rc=0
  (`serve-back.log`). One-command entry `scripts/start-editor.mjs --track av|vue`.
  **T-02/V-02/AC-02**: AV real XTest click on `[[写作示例]]` navigated exactly once
  (`recents: wiki/写作示例.ad|wiki/欢迎.ad`, `evidence/t02-03-after-link.png`);
  plain-text click produced zero navigation (`evidence/av_t02.py`). Vue Playwright
  click: `resolve_wiki_link` + `read_wiki` + `recent_paths_set`, editor switched to
  `写作示例`, recents `写作示例|欢迎`; plain-text click produced zero `/api` events;
  no page errors (`evidence/vue_t02.mjs`, `vue-t02-link.png`). Counterexample:
  invalid event name rejected with `source.age.view-key` diagnostic
  (`evidence/t02-counterexample3.log`). **T-03/V-03/AC-03**: `scripts/editor-check.mjs`
  + `tests/default-editor/041/cases.json`; `--plan 041 --list` lists only;
  `--plan 041` ran 1/1 case (17/17 assertions, 1.020s wall,
  `evidence/t03-selector.log`); negative cases (missing/malformed plan, unknown
  plan, cross-plan entry, manifest plan mismatch, empty desktop selection, zero
  assertions, failing child, case-id mismatch, assertions below expected) all
  non-zero; cross-plan sentinel child never launched; no implicit gate/vm_matrix/e2e
  path. **Limits**: verified on Linux aarch64 X11 (:99 Xvfb) only; Windows not
  verified in this session; AV warm startup ~13.7s (backend generation ~8.3s).
  **Pending**: T-04 independent review, T-05 merge/archive/spec/roadmap updates.

- 2026-12-22T18:07:50Z · `stage: review` · PLAN-041 r1 · `outcome: needs_fix` ·
  independent reviewer (separate context, read-only) verified worktrees clean at
  auto-jade `ae9d834`, auto-lang `b845a3769`, auto-ui `2effc626`, auto-web
  `f5ea253`, auto-down `48cd962`; selector runs `--list` 0.051s, `--plan 041`
  0.912s/1.038s 17/17, negatives rc=2. **AC-01 fail (partial), AC-02 pass with
  evidence-provenance caveats, AC-03 fail (partial)**. Findings:
  F-01 (medium) `cases.json` registers only headless V-03 so `--desktop-only`
  exits 2 instead of selecting V-01/V-02 desktop cases; F-02 (medium)
  `start-editor.mjs` ignored caller `AUTO_JADE_WORKSPACE`; F-03 (medium)
  README.cn/docs README stale sibling/stylekit/`--server` claims, no concrete
  `auto-ui-tool` build command, AV evidence used out-of-repo target-ui binary;
  F-04 (minor) T-02 evidence predated commit `2effc626` and driver stdout not
  persisted; F-05 (minor) release-readiness §6 still lists retired VM matrix as
  re-runnable; F-06 (minor) stale VM/pac comments in `pac.at:5-13`,
  `src/back/api.at:24-26`. Next: work repairs F-01..F-06, then T-04 re-review.

- 2026-12-22T18:07:50Z · `stage: work` · PLAN-041 r2 · `outcome: pass` ·
  repair of T-04 r1 findings (no new scope). **F-01**: r2 plan §6 revised to
  classify V-01/V-02 native-window/Vue-browser runs as build/integration lane
  (AV warm start ~13.7s including backend generation + cargo build, over the
  10s new-case limit; daily tests must not build prerequisites), so they stay
  in §9 evidence and are not registered as desktop cases; `--desktop-only`
  selection semantics remain covered by V-03 sentinels; `--plan 041
  --desktop-only` fail-closed rc=2 documented in `tests/default-editor/041/README.md`
  and release-readiness §1.4. **F-02**: `scripts/start-editor.mjs` now resolves
  `--workspace` > `AUTO_JADE_WORKSPACE` > isolated copy; verified with fake
  `AUTO_EXE` (env preserved, `--workspace` overrides, bad track rc=2).
  **F-03**: README.md/README.cn.md/docs README synced (sibling list incl.
  auto-ui/auto-web/auto-man, `cargo build --manifest-path ../auto-ui/Cargo.toml
  -p auto-ui-tools --bin auto-ui-tool --features linux-x11`, auto-man discovery
  order `AUTO_UI_TOOL_BIN` → `auto-ui/target/{debug,release}` → beside exe;
  stylekit/`--server`/`auto service` claims replaced); release-readiness §1.4
  same build command. **F-04**: T-02 re-captured from committed tree `d73f479`
  with persisted driver stdout: `evidence/av_t02_run.py` →
  `evidence/av_t02.stdout.log` (after open `wiki/欢迎.ad`; after plain click
  unchanged; after link click `wiki/写作示例.ad|wiki/欢迎.ad`; screenshots
  `t02-01..03` refreshed 02:06); `evidence/vue_t02.mjs` →
  `evidence/vue-t02-driver.log` (LINK api events `POST /api/resolve_wiki_link`,
  `POST /api/read_wiki`, `POST /api/recent_paths_set`, editor text `写作示例||正文一段。`;
  PLAIN api events `[]`; page errors `[]`); fingerprints in
  `evidence/t02-fingerprints.txt` (`auto-ui-tool` sha256 687f5ea6…, auto
  `0.1.0+v0.6-pre-1277-legacy-retire-74-ge9602e0`). **F-05**:
  release-readiness §6 relabeled historical full-suite entries and points
  intermediate plans to `editor-check.mjs`. **F-06**: `pac.at` and
  `src/back/api.at` comments updated to AV/Vue + `api: "rust"`.
  auto-jade commit `d73f479`; auto-lang/auto-ui/auto-web unchanged.
  **Pending**: T-04 re-review, T-05 merge/archive/spec/roadmap updates.

- 2026-12-23T02:15:00Z · `stage: review` · PLAN-041 r2 · `outcome: pass` ·
  independent reviewer (separate context, read-only) re-reviewed `d73f479` and
  confirmed all six r1 findings closed: F-01 accepted as documented contract
  revision (§6 build/integration lane + fail-closed `--desktop-only`);
  F-02 replayed with fake `AUTO_EXE` (env preserved, `--workspace` overrides,
  `--track vm` rc=2); F-03 docs synced + rebuilt tool sha256 `687f5ea6…`;
  F-04 refreshed evidence post-dates `d73f479` (AV `av_t02.stdout.log`, Vue
  `vue-t02-driver.log`, screenshots, fingerprints); F-05 §6 historical label;
  F-06 comments updated. **AC-01/AC-02/AC-03 pass**; selector rerun `--list`
  0.037s, `--plan 041` 0.908s 17/17; no files modified; no full gate/vm_matrix/e2e.
  Remaining non-blocking notes: 10s rule is plan-local wording; release-readiness
  header still says Windows milestone (Linux/Windows split recorded in §1.4);
  `docs/README.md:304` historical `--server vm` quote is history. Next: T-05 merge.

## 10. 待澄清事项

T-01 由 auto-lang 和 auto-jade 实测当前可用的原生与服务端组合，记录最小成功工程及生成指纹后再迁移主程序。

- 2026-12-22T18:30:00Z · `stage: merge` · PLAN-041 r2 · `outcome: pass` ·
  `delivery_commit`: auto-jade `d73f479` (reviewed HEAD; archive bookkeeping is
  a docs-only descendant) · upstream: auto-lang `59b4e8259` (rebased from
  reviewed `b845a3769`, range-diff identical), auto-ui `278837b4` (rebased from
  reviewed `2effc626` onto `origin/master` `f68ca88e`, range-diff identical for
  the four 041 commits), auto-web `f5ea253` (ff), auto-down `48cd962` unchanged.
  `canonical_spec_paths`: `docs/specs/release-readiness.md` (§1.2/§1.4/§6,
  SD-01) + `docs/specs/editor-host-capabilities.md` (§1/§1.5, SD-02).
  `ledger_targets`: `docs/parity-ledger.md` v46 (SD-4101/SD-4102 pointer rows).
  `checkpoints`: **prepared** — reviewed r2 `d73f479` clean worktrees, all
  findings closed, evidence bound to `d73f479` and tool sha256 `687f5ea6…`;
  **landed** — upstream repos landed by ff (`auto-web` `41f490c→f5ea253`,
  `auto-lang` `c0e207cde→59b4e8259`, `auto-ui` `d613af87→278837b4`; main
  checkouts preserve their unrelated WIP, `auto-ui` main checkout remains on
  `spark-desktop-parity` with 77 modified files untouched); auto-jade main
  `db45539→d73f479` ff-only with planning WIP stashed/restored around it;
  **canonical_verified** — delivered tree matches reviewed delta (archive batch
  docs-only); **archived** — plan moved to
  `docs/plans/archived/041-editor-runtime-and-scoped-checks.md`,
  `status: archived` + `completion_kind: delivered`, links re-based, roadmap
  row 041 replaced with archived link + next item 042, `docs/README.md` header
  updated, plan 042 references updated; **cleaned** — all five worktrees
  (`/home/zpm/.codex/worktrees/jade-041/{auto-jade,auto-lang,auto-ui,auto-web,auto-down}`)
  and their branches removed after verified landing (auto-jade `d73f479`,
  auto-lang `59b4e8259`, auto-ui `278837b4`, auto-web `f5ea253`, auto-down
  `48cd962`); empty group directory removed; rebuildable scratch under
  `plan-artifacts/plan-041/` trimmed from 41G to ~396M, retaining `evidence/`,
  driver scripts, logs, `toolbin/`, isolated workspaces (`ws1`/`ws2`/`ws-serve`/
  `t02neg`), `main-wip-backup/`, and the `target-ui` tool binary (sha256
  `687f5ea6…`) as evidence.
  `deployment_observation`: `pac.at` `api: "rust"`; AV/Vue both start from the
  generated backend; no VM entrypoint remains in scripts.
  `batch_regression_due`: this series defers full regression to PLAN-057 T-05;
  intermediate plans only run their own new/fixed capabilities (r2 review
  confirmed selector 1/1 17/17 and T-02 drivers).
  `remaining_limits`: Linux aarch64 X11 (`:99` Xvfb) verified only; Wayland and
  Windows not verified in this session; AV warm start ~13.7s (backend generation
  ~8.3s); AV split link consumption unverified; `--plan 041 --desktop-only`
  intentionally fails closed (no desktop cases; build/integration lane evidence).
