---
plan_id: PLAN-069
status: done
feature_name: AutoTasks 全局待办任务中心（全库 - [ ] 实时聚合与 1 字节无损原地勾选写回）
author: [codex]
created_at: 2026-12-26T10:45:00Z
updated_at: 2026-12-26T12:05:00Z
plan_revision: 1
current_step: 5
total_steps: 5
depends_on: [PLAN-068]
affects: [auto-jade]
supersedes_spec_components:
  - docs/specs/editor-host-capabilities.md
  - docs/specs/editor-safety.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-25-beyond-obsidian-notion-phase3-roadmap.md#plan-069
---

# PLAN-069 · P1 · AutoTasks 全局待办任务中心（全库 `- [ ]` 实时聚合与 1 字节无损原地勾选写回）

## 0. 变更摘要

**auto-jade 牵头。** 交付原生 **AutoTasks 全局待办任务中心**，彻底终结 Obsidian 依赖第三方 `obsidian-tasks` 插件的碎片体验，同时超越 Notion（无需单独建数据库表，散落在任意 `.md`/`.ad` 日记、会议纪要与设计文档中的普通 `- [ ]` 清单自动聚合管理）：
1. **零锁定全库任务扫描引擎（`GET /api/tasks_query`）**：纯只读扫描工作区所有合法 `.md`/`.ad` 文件中的任务行（`- [ ]` / `* [ ]` / `+ [ ]` / `1. [ ]` 与 `[x]`/`[X]`，严格跳过 Frontmatter、围栏代码块与行内代码），自动解析行内截止日期（`📅 YYYY-MM-DD` 或 `due:YYYY-MM-DD`）、优先级（`⏫`/`P0` 高、`🔼`/`P1` 中、`🔽`/`P2` 低）与 `#标签`，附带精确 UTF-8 字节位置 `marker_byte_offset` 与 PLAN-044 `expected_version`，全程零写盘；
2. **1 字节原子原地勾选写回（`POST /api/task_toggle`）**：在任务中心勾选或取消任务时，经四重安全核验（工作区边界非软链 + `expected_version` + `bytes[marker_byte_offset-1..marker_byte_offset+2]` 精确等于 `[ ]` 或 `[x]`/`[X]` + 整行校验）后，**仅修改 `[ ]` ↔ `[x]` 那精确 1 个 ASCII 字节**，文件其余全部字节（UTF-8 BOM、CRLF、缩进、双链、Frontmatter、末尾空行）**100% 逐字节恒等**；未保存脏标签拒写保护，干净打开标签无脏同步；
3. **AutoTasks 任务工作台 + 今日快速收集（`POST /api/task_quick_add`）**：Ribbon「任务」图标 / `Ctrl+Shift+L` / 命令面板打开，提供 `全部待办` | `今日到期` | `已逾期` | `高优先级` | `按文档分组` | `已完成` 分栏与标签/目录/关键词筛选、一键原地勾选、一键跳转源文档精确行，以及顶部「快速收集待办」输入条（直接安全追加至今日笔记 `daily/YYYY-MM-DD.ad` 末尾，不破坏原有内容与格式）。

## 1. 目标

让分散在数百篇本地笔记中的待办行动项拥有独立任务管理软件的清爽体验，同时每个勾选动作都保持最极致的 1 字节纯文本无损与可 Git 审阅。

## 2. 架构方案

| 模块 | 交付责任 |
| --- | --- |
| `src/back/tasks.at` + `src/back/api.at` | 新增 `GET /api/tasks_query`（纯只读全库任务扫描与属性提取，跳过 FM/围栏代码/软链/非 UTF-8，零写盘）、`POST /api/task_toggle`（四重校验后精确单字节 `[ ]` ↔ `[x]` 替换并经 PLAN-044 原子保存，冲突/漂移零写盘）、`POST /api/task_quick_add`（向今日笔记排他创建或经 PLAN-044 版本化安全追加一条标准 `- [ ] ...` 任务行，保留原 BOM/CRLF）。 |
| `src/front/tasks_panel.at` + `scripts/autotasks-client.ts` + `src/front/{app,editor_store,pkm_util}.at` + `scripts/regen-vue.mjs` | 交付 AutoTasks 主区视图（Ribbon 勾选图标 / `Ctrl+Shift+L` / 视图菜单 / `Ctrl+Shift+P`）：顶部统计摘要（待办数/今日到期/已逾期/完成率）+ 快速收集输入框（支持日期/优先级快捷选）+ 分栏筛选条 + 任务列表（支持按文档分组与按日期排序）+ 原地复选框（含脏标签守卫与干净标签 `BaseSyncCleanTab` 同步）+ 点击跳源精确行 + `Escape` 归还焦点至 `.cm-content`。 |

## 3. 详细设计

### 界面设计图

![PLAN-069 AutoTasks 全局待办任务中心（1 字节无损勾选与今日收集）设计图](../attachments/designs/069-autotasks-global-checklist-hub.jpg)

### 核心规格
- **精确 1 字节勾选不变式**：`marker_byte_offset` 指向 `[ ]` 中间的单字节状态位（`0x20` 空格 vs `0x78` `'x'`/`0x58` `'X'`）。写入前核验 `bytes[off-1] == '['`、`bytes[off] == expected_char`、`bytes[off+1] == ']'` 与 `expected_version` 一致；写回后 `new_bytes.len() === old_bytes.len()` 且除 `off` 处 1 字节外全部字节 100% 恒等！
- **脏标签守卫与安全快速收集**：若源文档在编辑器内存为未保存脏状态，拒绝写盘并展示明确琥珀色提示；快速收集同样检查今日笔记是否已打开且脏，若脏则拒绝覆写并提示先保存，若干净则写回后同步刷新打开标签。

### 规范增量
- SD-01 · `docs/specs/editor-host-capabilities.md` · 新增 §1.24（AutoTasks 全局任务聚合、筛选分组与今日快速收集）。
- SD-02 · `docs/specs/editor-safety.md` · 新增 §17（`/api/task_toggle` 精确 1 字节原地替换不变式与脏缓冲守卫）。

## 4. 测试设计（`tests/default-editor/069/`，每案 `wallMs <= 10000 ms`）
- `069-v01-tasks-backend-one-byte-toggle`：验证 `tasks_query` 跳过 Frontmatter 与围栏代码块、精确提取截止日期/优先级/标签；验证 `task_toggle` 对含 UTF-8 BOM + CRLF + CJK 的 `.md`/`.ad` 仅改变精确 1 字节（总字节长不变、其余字节逐位一致），过期 `expected_version` 与偏移漂移严格拒写；验证 `task_quick_add` 安全追加并保留原有字节。
- `069-v02-autotasks-hub-vue`：无头 Chromium 验证 `Ctrl+Shift+L` / Ribbon / 命令面板打开、分栏筛选（今日到期/已逾期/高优先级/按文档/已完成）、原地勾选持久化并重开保持、脏标签防覆写警报、干净打开标签同步无假脏、快速收集新增待办至今日笔记、点击任务跳源精确行、`Escape` 归还焦点及明暗双主题截图。

## 5. 执行步骤
- [x] T-01（work · V-01/AC-01）实现 `src/back/tasks.at` + `src/back/api.at`（`tasks_query` / `task_toggle` / `task_quick_add`）。
- [x] T-02（work · V-02/AC-02）实现 `src/front/tasks_panel.at` + `scripts/autotasks-client.ts`（AutoTasks 工作台、1 字节无损勾选、快速收集与跳源）。
- [x] T-03（work）补齐 `tests/default-editor/069/`、明暗截图与 SD-01/SD-02，确认 `--plan 069` 与 `--plan 067`/`068` 零回归。
- [x] T-04（review）独立终审并出具 `docs/reviews/PLAN-069-review.md`。
- [x] T-05（merge）fast-forward 合入、归档并清理 `.wt/jade-069`。

## 6. 复审记录
- 2026-12-26 · `stage: new` · PLAN-069 r1 · `outcome: pass` · `next: work`。
- 2026-12-26 · `stage: work` · PLAN-069 r1 · `outcome: execution_done` · `worktree: /home/zpm/autostack/.wt/jade-069/auto-jade` · `branch: plan-069-dev` · `base: ca8e274` · `tasks: T-01..T-03` · `acceptance: V-01/AC-01, V-02/AC-02, SD-01/SD-02` · `app.at: 9481 lines (< 9700)` · 验证：`AUTO_JADE_069_PORT=9697 AUTO_JADE_069_FRONT_PORT=6981 node scripts/editor-check.mjs --plan 069`（2/2 PASS：`069-v01-tasks-backend-one-byte-toggle` 64/64 in 361 ms、`069-v02-autotasks-hub-vue` 32/32 in 4499 ms）；回归 `node scripts/editor-check.mjs --plan 068`（2/2 PASS：50/50 in 228 ms + 27/27 in 4072 ms）与 `--plan 067`（2/2 PASS：68/68 in 193 ms + 28/28 in 4736 ms）；视觉截图已逐一 `read_file` 人工核验（`/home/zpm/autostack/plan-artifacts/plan-069/v01-autotasks-dark.png` 与 `v01-autotasks-light.png`）；`pending_gates: T-04 (review), T-05 (merge)` · `next: review`。
- 2026-12-26 · `stage: review` · PLAN-069 r1 · `review_scope: final` · `outcome: pass` · `reviewed_commit: 6934f48` · `base: ca8e274` · `affected_ids: AC-01/V-01, AC-02/V-02, SD-01, SD-02` · 独立复验：`--plan 069` 连续 2/2 PASS（`069-v01`: 64/64 in 370/375 ms，`069-v02`: 32/32 in 3820/3841 ms，0 抖动），回归 `--plan 068` 2/2 PASS、`--plan 067` 2/2 PASS、`--plan 053` 抽检确认快捷键变更零回归，独立前后端对抗探针 52/52 PASS，明暗截图高保真通过，上游 5 仓/`vendor/themes`/`specs.json` 零改动，`app.at` 9481 行；`findings: 0` · `review_doc: [PLAN-069-review.md](../../reviews/PLAN-069-review.md)` · `pending_gates: T-05 (merge)` · `next: merge`。
- 2026-12-26 · `stage: merge` · PLAN-069 r1 · `outcome: done` · fast-forward 合入 `auto-jade@main`（`6934f48` / `00ebb5e`），归档至 `docs/plans/archived/069-autotasks-global-checklist-hub.md`，已清理 `.wt/jade-069` 与 `plan-069-dev`。
