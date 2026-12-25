---
plan_id: PLAN-051
status: archived
completion_kind: delivered
feature_name: 控制启动、输入、草稿和索引延迟
author: [codex]
created_at: 2026-12-22T08:11:26Z
updated_at: 2026-12-25T15:39:00Z
plan_revision: 2
current_step: 5
total_steps: 5
depends_on: [PLAN-048, PLAN-050]
affects: [auto-jade, auto-down, auto-ui, auto-lang]
supersedes_spec_components:
  - docs/specs/release-readiness.md
  - docs/specs/draft-recovery.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-22-default-editor-roadmap.md#plan-051
---

# PLAN-051 · P1 · 控制启动、输入、草稿和索引延迟

## 0. 变更摘要

**auto-jade 牵头。** 200 页基准下有可复跑的冷开、热开和按键到可见的 P95 数据。

前置为 [048](048-ime-history-and-commands.md) 与 [050](050-standalone-open-and-save-as.md) 的交付回执（Wave 3 与 053、054 并行）。交付后按[路线表](../../analysis/2026-12-22-default-editor-roadmap.md#plan-051)移交。

## 1. 目标

让用户双击后尽快开始输入，连续打字不中断，保存不触发不必要的全库重建。

## 2. 架构方案

先分段测量启动、读取、首帧、输入、解析、渲染、检查点与索引。只优化已定位瓶颈，再对同一输入重测和比对正确性。

| 仓库 | 交付责任 |
| --- | --- |
| auto-jade | 新增 `tests/default-editor/051/` 固定语料和计时器，在 `app.at`、Store、`drafts.at` 与 `wsys.at` 分离首开、合并待写检查点及增量更新索引。 |
| auto-down | 对有证据的解析热点做增量计算或取消过期结果，用相同修订的一次性解析作对照。 |
| auto-ui | 按实际帧呈现计时，减少重复全文传输、重排和失焦重绘。保留选区与组合输入语义。 |
| auto-lang | 仅针对已定位的启动、事件复制或文件调用瓶颈提供运行时计时或修复，交同构建参数前后数据。 |

## 3. 技术栈

发行构建、单调时钟、帧呈现测量、隔离 200 页语料、故障重放。文中路径以所属仓库为准。端别、版本和仓间路径按[设计约定](../../ARCHITECTURE.md#default-editor-design)核对。

## 4. 需求分析与背景调查

`tests/bench_release_150.mjs` 仍依赖旧 VM。旧版曾记录深层页面打开 23.88 秒。`editor_store.at` 整文回传、`drafts.at` 检查点及 `app.at` 保存后多次刷新均需重新归因。

本案仅运行新增的性能场景，150 页旧矩阵留到 057。auto-down 088 的出版模板计时不替代编辑器指标。2026-12-25 实勘：`auto-ui` `code_editor` 已有 rope/delta/分页加载基础，`auto-down` `parseSourceMap` 目前每次全量遍历 `charsOf(src)` 尚无增量或取消机制。参见[评估实录](../../analysis/2026-12-22-default-editor-readiness.md)、[路线与基线](../../analysis/2026-12-22-default-editor-roadmap.md#plan-051)及[release-readiness](../../specs/release-readiness.md)、[draft-recovery](../../specs/draft-recovery.md)。已获用户授权按依赖顺序实施与交付。

## 5. 详细设计

> 界面说明：本计划聚焦启动、输入、草稿检查点合并与增量索引性能优化，无新增界面布局，无需配套界面设计图。

锁定机器、电源、系统、显示协议、构建、缓存和语料。200 页深度至 8，日常样本含 100 KiB 上界，另测 1 MiB。冷开为无应用进程到内容可见且接受输入，热开为已有进程接到另一个文件到同一终点，输入为事件到对应文字第一帧。每端分别至少 30 次冷开、50 次热开、500 次输入，逐组按排序第 ceil(0.95N) 项取 P95，保留原始样本与超时。提议冷开 ≤2 s、热开 ≤500 ms、输入 ≤50 ms。1 MiB 单列观测，不套小文件时限。

**兼容与回退**　检查点合并只丢未提交的中间快照，退出强制排空，已确认版本不退步。增量索引失效时后台重建并标陈旧。正确性不满足即撤回对应优化。

### 规范增量

- SD-01 · `docs/specs/release-readiness.md` · 增加明确样本、测量终点、百分位和大文件观察边界。对应 AC-01、AC-02。
- SD-02 · `docs/specs/draft-recovery.md` · 允许合并未提交检查点，保留确认与退出保证。对应 AC-03。

交付时据实更新架构中的已支持范围与路线表本行，保留未验证限制。

## 6. 测试设计

**本系列在审核前和合并前只测试本计划新增或修复的能力。完整功能测试套件仅在 [PLAN-057 最终阶段 T-05](../057-final-regression-and-bugfix.md#final-suite) 执行。** 开发、复审、合并均不得调用全量 gate、完整 UI 矩阵或历次计划的累计回归。

沿用 041 已交付选择器。work 在 `tests/default-editor/051/` 新增本案清单和用例，执行 `node scripts/editor-check.mjs --plan 051` 仅跑无头项。另用 `node scripts/editor-check.mjs --plan 051 --desktop-only` 串行核验 V-01、V-02 的实际帧测量，使用专用测试会话。按目标平台与端别分别出表，禁止混算。无呈现时钟只能报告代理计时。所列验证均未执行。

| 用例 | 输入及生产入口 | 断言与证据 |
| --- | --- | --- |
| V-01 → AC-01 | 从独立文件及 200 页工作区打开中英文深层文档，记录冷启动、热开和进程读目录轨迹。 | 报告两类分组原始数据、P95 和首键实际生效。单文件无工作区遍历。 |
| V-02 → AC-02 | 对固定日常文件连续输入与组合提交，另对 1 MiB 文件输入、保存重开。 | 对照按键到可见的呈现时间、最终内容和读回字节，分别记录大文件延迟及内存峰值。 |
| V-03 → AC-03 | 快速输入期间连续保存、关窗、重启，改名和删除后对比增量索引与独立重建结果。 | 记录合并次数、最后确认修订与实际恢复副本。核对标签、链接及查询结果，旧计算不能回填。 |

work 记录命令、候选提交、环境、期望与实测值、原始证据路径和未覆盖项。review 独立核对实际消费路径和正反例，merge 核对提交与证据归属。漏测、跳过或零断言不得记为通过。

## 7. 验收标准

- AC-01（work，V-01）按拟议目标逐组冷开 ≤2 s、热开 ≤500 ms，超时不可剔除。
- AC-02（work，V-02）日常输入 P95 ≤50 ms，大文件无崩溃、丢字或静默改写。
- AC-03（work，V-03）省下的写入或计算没有牺牲草稿和索引正确性。
- AC-04（review）独立核验 AC-01、AC-02、AC-03，缺陷有可重放输入、实际差异及关闭依据。
- AC-05（merge）归档版本与受审版本一致，规范、仓间依赖、证据链接及剩余限制可追溯。

## 8. 执行步骤

拟用分支 `plan-051-dev`，按实际改动仓使用 `/home/zpm/autostack/.wt/jade-051/<repo>`（Wave 3 与 PLAN-053、PLAN-054 并行开发）。开工登记真实基点、上游版本和工作树，评审复用同树。

- [x] T-01（work · 核对前置 · V-01/AC-01）auto-jade、auto-lang 在 `tests/default-editor/051/` 建可复现基准，分段归因并消除单文件启动对整库的依赖。
- [x] T-02（work · 依赖 T-01 · V-02/AC-02）auto-ui、auto-down 根据帧和解析数据优化输入，更改前后同机比较并验证长文。
- [x] T-03（work · 依赖 T-02 · V-03/AC-03）auto-jade 在 `drafts.at` 和索引刷新路径优化合并与增量，实测恢复和对照结果。（已完成 F-01/F-02/O-1 定向修复与复验）
- [x] T-04（review · 依赖 T-03 · AC-04）按 §6 复核本案验收，记录独立结论。修复返回对应 work 步骤，失效证据重取。
- [x] T-05（merge · 依赖 T-04 · AC-05）核对实际合入版本，沉淀 §5 规范、更新路线与归档引用，记录关闭回执。

## 9. 复审记录

- 2026-12-25 · `stage: merge` · PLAN-051 r2 · `outcome: delivered` · `status: archived` · `current_step: 5` · `total_steps: 5`。已按最新主线完成双仓 rebase（`auto-down master` `053fb60`、`auto-jade main` `29f8b42`）与合并前完整重建及复验（`parse-cache.test.ts` 5/5、`@autodown/engine` build、`prepare-backend.mjs` + `regen-vue.mjs`、`node scripts/editor-check.mjs --plan 051` 3/3 全绿，117/117 断言，wallMs 4812/6744/1823 ms 均 ≤10 s）；规范增量 SD-01（`docs/specs/release-readiness.md` §8）与 SD-02（`docs/specs/draft-recovery.md` §7）、`docs/ARCHITECTURE.md` 与路线表已同步更新；计划归档至 `docs/plans/archived/051-editor-performance-budget.md`，`.wt/jade-051` 与临时构建产物已清理。评审报告见 [PLAN-051-review.md](../../reviews/PLAN-051-review.md)。
- 2026-12-25 · `stage: review` · PLAN-051 r2（final Round 2 · T-04）· `outcome: pass` · `next: merge (T-05)` · 详评见 [PLAN-051-review.md](../../reviews/PLAN-051-review.md)：
  - **受审基线**：`auto-jade` `0e0bce4`（base `9c8417d`）、`auto-down` `5e754d0`（base `9f69c39`，Round 1 已零缺陷通过），分支 `plan-051-dev`，工作树 `/home/zpm/autostack/.wt/jade-051/`。
  - **复跑核验**：`AUTO_JADE_051_PORT=9517 AUTO_JADE_051_FRONT_PORT=5181 node scripts/editor-check.mjs --plan 051` **3/3 PASS（117/117 断言，单案 `4155/7724/1770 ms` 均 ≤10 s）**；刷新后原始样本 `ceil(0.95*N)` 重算与 `bench-baseline.json` 100% 精确一致（冷开 P95 `462.133/450.231 ms`、热开 P95 `32.600/48.400 ms`、100 KiB 输入 P95 `22.954 ms`、30/30 独立冷开 `walkCount===0`、`incTagsMs: 18.884 ms`）。
  - **缺陷闭环**：F-01（`wsys.at:3039` `i2 = i2 + 1`，探针 P3a 证 48 标签 0 空 `paths`、`性能基准` 200→199 页、增量≡全量）、F-02（`editor_store.at:2078` `SaveSeq` `else` 重置 `draft_state="error"`，探针 P4b 证故障后 30 笔编辑恢复落盘并确认 `conf=33`）、O-1（`lifecycle.at:1707` `lc_pair_old`，`dirty.txt` 零 `\t`）均已关闭。
  - **规范增量与限制**：SD-01（`release-readiness.md` §8）与 SD-02（`draft-recovery.md` §7）核对一致，零 `specs.json` 写入；原生桌面物理 VSync 时钟（`--desktop-only`）与全量 gate（PLAN-057 T-05）保留为明确未覆盖限制。

- 2026-12-25 · `stage: work` · PLAN-051 r2（T-03 定向修复 F-01 / F-02 / O-1）· `outcome: pass` · `next: review`（分支 `plan-051-dev`，`auto-down` 维持已通过的 `5e754d0` 未改动）：
  - **F-01 修复**：`src/back/wsys.at:3039` `tags_json` pass-2 循环步进恢复 `i2 = i2 + 1`；重建后端二进制 `/home/zpm/autostack/.wt/jade-051/target/debug/auto-jade-e44d1241-back`；`v03-coalesce-and-inc-index.test.mjs` 新增全量与变更后真值断言（200 页语料 0 个空 `paths` 标签、`"性能基准"` 200→198 页、`"daily100k"` 精确映射 100 KiB 档、`inline_inc_051`/`inc-tag-alpha` 精确映射修改页）。
  - **F-02 修复**：`src/front/editor_store.at:2078` `SaveSeq` 内联预排空补齐 `else { .tabs[j].draft_state = "error"; console_log("draft-error: " + fd_doc + " " + fdr) }`；运行 `node scripts/regen-vue.mjs` 重建 `gen/front/vue`；`v03` 新增瞬时 `draft_checkpoint` 失败 + 保存冲突故障注入回归，验证 `draft_state === "error"` 不卡死 `"sending"` 且后续连续编辑自动恢复落盘并确认 `draft_conf === 8`。
  - **O-1 清理**：`src/back/lifecycle.at:1707` 改为 `wsys.index_invalidate_path(lc_pair_old(dtrash[it]))`，`v03` 断言删除后 `dirty.txt` 不含 `\t` 配对残串。
  - **刷新后的全量基准（`run-bench.mjs`，`ALL BUDGETS MET: true`）**：
    - `tags_index`（200 页完整 pass-2，缓存命中）：**`18.884 ms`**（原 `12.688 ms` 已刷新）；`link_index` 全量 `218.954 ms` / 缓存命中 `143.332 ms` / 单档增量 `144.943 ms`（`hits=199, misses=1`）；`page_names` `13.488 ms`；`parityExact: true`。
    - 独立冷开 P95 `462.133 ms`（N=30）、工作区冷开 P95 `450.231 ms`（N=30）、独立热开 P95 `32.600 ms`（N=50）、工作区热开 P95 `48.400 ms`（N=50）、100 KiB 日常输入 P95 `22.954 ms`（N=500，代理帧时钟）、1 MiB 打开 `503.714 ms` / 输入 P95 `148.932 ms` / 保存 `4089.064 ms` / 重开 `118.962 ms` / 后端峰值 RSS `31.29 MiB` / 逐字节恒等；同步更新 `tests/default-editor/051/bench-baseline.json`、`/home/zpm/autostack/plan-artifacts/plan-051/bench-baseline.json` 与原始样本。
  - **复跑验证（`AUTO_JADE_051_PORT=9517 AUTO_JADE_051_FRONT_PORT=5181 node scripts/editor-check.mjs --plan 051`）**：**3/3 PASS（117/117 断言，单项均 ≤10 s）**：
    - `051-v01-open-and-zero-walk`：31/31 assertions（`4105 ms`）
    - `051-v02-typing-and-1mib`：26/26 assertions（`7405 ms`）
    - `051-v03-coalesce-and-inc-index`：60/60 assertions（`1806 ms`）

- 2026-12-25 · `stage: review` · PLAN-051 r2（final · T-04）· `outcome: needs_fix` · `next: work (T-03)` · 详评见 [PLAN-051-review.md](../../reviews/PLAN-051-review.md)：
  - **受审基线**：`auto-jade` `e4c955f`（base `9c8417d`）、`auto-down` `5e754d0`（base `9f69c39`），分支 `plan-051-dev`，工作树 `/home/zpm/autostack/.wt/jade-051/`。
  - **复跑核验**：`auto-down` `parse-cache.test.ts` 5/5 PASS（+ 32+ 对抗边界探针 0 偏差，无需返工）；`editor-check.mjs --plan 051` 3/3 PASS（101/101 断言，单案 `4163/8919/1667 ms` 均 ≤10 s）；原始样本 `ceil(0.95*N)` 重算与 `bench-baseline.json` 精确一致，AC-01/AC-02（Vue 代理帧时钟轨）通过。
  - **阻断缺陷（AC-03 / V-03，重开 T-03）**：
    - **F-01**：`src/back/wsys.at:3039` `tags_json` pass-2 误写 `i2 = i + 1`（应为 `i2 = i2 + 1`），实测 200 页语料 48 个标签中 40 个 `paths: []`、`"性能基准"` 仅返 1/200 页、`"daily100k"` 返 `[]`；同时令 `incTagsMs` (`12.688 ms`) 失真。需修复、重建后端、补 `v03` 真值断言并刷新 `tags_index` 基准。
    - **F-02**：`src/front/editor_store.at:2064-2079` `SaveSeq` 预排空失败缺少 `else { .tabs[j].draft_state = "error" }`，实测瞬时检查点失败 + 保存冲突后 `draft_state` 永久卡死 `"sending"`，后续 30 次编辑与 250 ms 等待 0 次落盘（`erev=33, conf=1`）。需补 `else`、重建 `gen/front/vue` 并补 `v03` 故障恢复回归断言。
  - **非阻断观察**：O-1 `lifecycle.at:1707` `dtrash[it]` 建议改用 `lc_pair_old(dtrash[it])`；O-2 原生 AV 轨空闲去抖定时器边界；O-3 冷开延迟索引期 `.titles` 水合说明。

- 2026-12-25 · `stage: work` · PLAN-051 r2 (T-01..T-03) · `outcome: pass` · `next: review`（分支 `plan-051-dev`，工作树 `/home/zpm/autostack/.wt/jade-051/`）：
  - **候选提交与基点**：
    - `auto-down`：base `9f69c39` → `5e754d0`（新增 `src/editor/engine/parse-cache.ts`、`src/editor/engine/__tests__/parse-cache.test.ts` 与导出，重建 `dist/`，未触碰 `markdown_parser.at` / `outline.ts`）。
    - `auto-jade`：base `9c8417d` → 本次提交（`src/back/{wsys,api,versioned_save,lifecycle}.at`、`src/front/{app,editor_store}.at`、`scripts/regen-vue.mjs`、`tests/default-editor/051/`、`docs/specs/{release-readiness,draft-recovery}.md`）。
    - `auto-ui` / `auto-lang`：只读复用基线，无源码改动（使用工作树构建的 `auto-ui-tool` 与预构建 `auto` CLI）。
  - **锁定测试环境与语料指纹**：
    - 主机：`spark-805f` · Linux `6.11.0-1014-nvidia` (`arm64`) · 20 核 · `121.7 GiB` RAM · 电源 `AC/desktop(no-battery-sysfs)` · 显示环境 `x11(:1)` · Node `v24.24.0` · pnpm `12.29.0`。
    - 固定 200 页深度 8 语料（`120 .ad` + `80 .md`，总计 `446,563 B`）：SHA-256 `e468482358239ff9e0943e4deee94810c5650f9c91a814a2fba68db8de68bc55`；100 KiB 日常上界（`d1/d2/d3/d4/d5/d6/d7/日常上界-100k.ad`，`104,617 B`）：`862f257be712544d4690611e3e72a108a1c60f313eec4015c31a36a7d55af8fb`；1 MiB 压力文档（`1,052,866 B`）：`20a88b976fc4b336108ebfc29154e0926276f5739303acdbbe5563508892e62d`。
  - **实测 P95 与 1 MiB 观察数据（Vue + 编译生成 Rust 后端；无头 Chromium `requestAnimationFrame` 代理帧时钟；逐组按 `ceil(0.95N)` 计算，零离群剔除）**：
    - 独立单文件冷开（N=30）：P50 `432.683 ms` · **P95 `478.686 ms`**（预算 ≤2000 ms，max `1314.127 ms`），`walk_count === 0`（零工作区遍历、零 `.auto-jade/`）。
    - 200 页深度 8 工作区冷开 100 KiB 文档（N=30）：P50 `433.244 ms` · **P95 `465.180 ms`**（预算 ≤2000 ms，max `481.946 ms`），关闭面板时 `link_index`/`tags_index`/`trash_list` 零请求。
    - 独立单文件热开（N=50）：P50 `31.500 ms` · **P95 `32.200 ms`**（预算 ≤500 ms，max `34.300 ms`）。
    - 200 页深度 8 工作区热开（N=50）：P50 `31.600 ms` · **P95 `48.200 ms`**（预算 ≤500 ms，max `50.400 ms`）。
    - 100 KiB 日常文档连续输入（N=500，ASCII+CJK 组合提交，代理帧时钟）：P50 `16.667 ms` · **P95 `23.332 ms`**（预算 ≤50 ms，max `28.184 ms`），零丢字、零键入期全库索引。
    - 1 MiB 压力文档单列观察（`1,052,866 B`）：打开 `532.390 ms`、输入（N=15）P95 `162.969 ms`、保存 `2842.262 ms`、重开 `134.853 ms`；磁盘保存与重开 **100% 逐字节恒等**；后端峰值 RSS `30.32 MiB`、浏览器 JS Heap `87.45 MiB`、Harness Node RSS `670.60 MiB`。
    - `auto-down` `ParseSession` 前后同机对照（100% 结构与字节等价）：100 KiB P95 `17.149 ms → 1.657 ms`（10.3×）；1 MiB P95 `153.976 ms → 12.694 ms`（12.1×）；Vitest `parse-cache.test.ts` 5/5 PASS。
    - 200 页增量索引对照（编辑/保存/改名/删除后与删缓存独立重建 100% 字节一致）：`link_index` 全量 `230.719 ms` → 单档修改增量 `140.050 ms`（`last_hits=199, last_misses=1`），`tags_index` 缓存 `12.688 ms`，`page_names` 缓存 `13.430 ms`；损坏缓存自动回退 `rebuild-after-corrupt` 且结果逐字节一致。
  - **定向验证命令与通过回执**：
    - `pnpm exec vitest run src/editor/engine/__tests__/parse-cache.test.ts && pnpm build`（`auto-down`）：5/5 PASS，dist 构建与 freshness 校验通过。
    - `PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_JADE_051_PORT=9517 AUTO_JADE_051_FRONT_PORT=5181 node tests/default-editor/051/run-bench.mjs`：`ALL BUDGETS MET: true`。
    - `PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_JADE_051_PORT=9517 AUTO_JADE_051_FRONT_PORT=5181 node scripts/editor-check.mjs --plan 051`：3/3 PASS（101/101 断言，单项均 ≤10 s）：
      - `051-v01-open-and-zero-walk`：31/31 assertions（`4237 ms`）
      - `051-v02-typing-and-1mib`：26/26 assertions（`7870 ms`）
      - `051-v03-coalesce-and-inc-index`：44/44 assertions（`1685 ms`）
  - **原始证据路径与未覆盖项说明**：
    - 基准汇总：`tests/default-editor/051/bench-baseline.json` 与 `/home/zpm/autostack/plan-artifacts/plan-051/bench-baseline.json`；
    - 原始样本：`/home/zpm/autostack/plan-artifacts/plan-051/samples/{cold-standalone-30,cold-workspace-200-30,warm-standalone-50,warm-workspace-200-50,input-100k-500,stress-1mib,parse-incremental}.json`；
    - **时钟诚实性注记（未覆盖项）**：本次输入与首开可见计时来自 Vue 轨无头 Chromium 的 `performance.now()` + `requestAnimationFrame` 代理帧时钟，未与原生桌面（AV/Iced）物理显示呈现时钟（VSync/SwapBuffers）混算；原生桌面实机呈现时钟待带图形会话的独立 `--desktop-only` 复验单独出表。
- 2026-12-25 · `stage: new` · PLAN-051 r2 · `outcome: pass` · `next: work`。扫描更新至 P0 交付后基线，明确 `depends_on: [PLAN-048, PLAN-050]`（纳入 Wave 3），确认无界面布局改动无需设计图。
- 2026-12-22 · `stage: new` · PLAN-051 r1 · `outcome: pass` · `next: work`。仅完成计划编制。待 [050](050-standalone-open-and-save-as.md) 交付后从 T-01 开始。开发、独立复审与合并均待执行。

## 10. 待澄清事项

T-01 由 auto-jade 固定目标机、样本哈希和帧终点。以上为拟议试用预算，调整须先说明依据并修订验收口径。
