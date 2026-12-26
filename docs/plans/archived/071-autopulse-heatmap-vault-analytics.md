---
plan_id: PLAN-071
status: done
feature_name: AutoPulse 知识库全景统计、365 天写作热力图与知识中心度仪表盘
author: [codex]
created_at: 2026-12-26T12:35:00Z
updated_at: 2026-12-26T13:15:00Z
plan_revision: 1
current_step: 5
total_steps: 5
depends_on: [PLAN-070]
affects: [auto-jade]
supersedes_spec_components:
  - docs/specs/editor-host-capabilities.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-25-beyond-obsidian-notion-phase3-roadmap.md#plan-071
---

# PLAN-071 · P1 · AutoPulse 知识库全景统计、365 天写作热力图与知识中心度仪表盘

## 0. 变更摘要

**auto-jade 牵头。** 交付原生 **AutoPulse 知识库全景统计与 365 天写作热力图仪表盘**，一站式取代 Obsidian 碎片化统计/热力图插件并补齐 Notion 缺失的本地写作复盘洞察，全程**纯只读零写盘零外网**：
1. **365 天 GitHub 风格写作热力图与连续打卡（Streak）**：综合扫描工作区 `.md`/`.ad` 文件修改日期、Frontmatter `updated`/`date` 与 `daily/YYYY-MM-DD` 日记日期，计算过去 52 周（365 天）每日活跃文档数与字数（5 级热力色阶）、当前连续写作天数（Current Streak）与最长连续记录（Longest Streak）；点击任意有记录的日期方格，直接展开当天文档清单并一键打开；
2. **全库核心指标与目录/格式分布**：精确统计总文档数（`.ad` vs `.md`）、CJK+英文总字数、总双链连接数、总待办完成率、按目录分布横向进度条；
3. **可交互高频标签云与知识核心枢纽（Top Hubs）**：展示 Top 标签频次胶囊（点击直接拉起 PLAN-068 高级检索 `tag:<name>`）与按入链+出链总度数排序的 Top 知识枢纽文档（点击直接打开文档或切换局部星图）。

## 1. 目标

让知识工作者直观看到个人知识库的长期复利曲线、主题重心与高价值枢纽，同时保持 100% 纯只读零磁盘污染。

## 2. 架构方案

| 模块 | 交付责任 |
| --- | --- |
| `src/back/pulse.at` + `src/back/api.at` | 新增 `GET /api/vault_pulse`（纯只读全库扫描，跳过 dotdir/软链/非 UTF-8，零写盘）：计算 365 天每日活跃度数组 `heatmap`（`date`, `docs`, `words`, `level: 0..4`, `paths`）、`current_streak`、`longest_streak`、`total_docs`、`ad_docs`、`md_docs`、`total_words`、`total_links`、`tasks_open`、`tasks_done`、`folders` 分布、`top_tags`（含频次）与 `top_hubs`（`path`, `title`, `in_degree`, `out_degree`, `degree`, `words`）。全部字符串使用 `json.encode(s)` 严格转义。 |
| `src/front/pulse_panel.at` + `scripts/autopulse-client.ts` + `src/front/{app,editor_store,pkm_util}.at` + `scripts/regen-vue.mjs` | 交付 AutoPulse 主区仪表盘（Ribbon 火焰/柱图图标 `.jade-ribbon-pulse` / `Ctrl+Shift+U` / 视图菜单 / `Ctrl+Shift+P`「写作热力图与知识仪表盘」）：4 大 KPI 卡片、52 周 SVG/CSS 交互热力方格（悬停提示 + 点击筛选当天活跃文档列表）、目录分布横向柱图、可点击 Top 标签云（联动 `HybridSearchOpen` 预填 `tag:<name>`）、Top 知识枢纽列表（点击打开文档）、全量 XSS 防护与 `Escape` 焦点归还 `.cm-content`。 |

## 3. 详细设计

### 界面设计图

![PLAN-071 AutoPulse 知识库全景统计与 365 天写作热力图仪表盘设计图](../attachments/designs/071-autopulse-heatmap-vault-analytics.jpg)

### 核心规格
- **日期归因与连续写作算法**：单篇文档的活跃日期优先级为 `daily/YYYY-MM-DD.{ad,md}` 文件名日期 → Frontmatter 合法 `updated` / `date`（`YYYY-MM-DD`）→ 文件 `mtime` 对应 UTC/本地日期；确保热力图 365 格严格有序、零 `NaN`、零除零（空工作区优雅展示 0 文档空态）。
- **严格零写盘与安全边界**：跳过 `.auto-jade` 等点目录、符号链接与非 UTF-8 文件；所有标题/目录/标签输出前端严格 HTML 转义（防 XSS）；点击热力格/标签/枢纽不写入任何缓存文件。

### 规范增量
- SD-01 · `docs/specs/editor-host-capabilities.md` · 新增 §1.26（AutoPulse 全库统计、365 天写作热力图、连续写作统计与标签/枢纽联动）。

## 4. 测试设计（`tests/default-editor/071/`，每案 `wallMs <= 10000 ms`）
- `071-v01-pulse-backend-analytics`: 验证 `/api/vault_pulse` 对多目录 `.ad`/`.md`、日记、Frontmatter `date`/`updated`、双链、待办、CJK+英文词数、连续天数计算、软链/点目录排除、空工作区零除零及严格零写盘。
- `071-v02-autopulse-dashboard-vue`: 无头 Chromium 验证 `Ctrl+Shift+U` / Ribbon / 命令面板打开、4 大 KPI 与 365 格热力图渲染、点击有活跃记录的日期展开当天文档并点击打开、点击 Top 标签胶囊联动打开 PLAN-068 高级检索（预填 `tag:<name>`）、点击 Top 枢纽打开文档、XSS 标题/标签安全转义、`Escape` 归还焦点及明暗双主题截图。

## 5. 执行步骤
- [x] T-01（work · V-01/AC-01）实现 `src/back/pulse.at` + `src/back/api.at`（`GET /api/vault_pulse` 纯只读统计与 365 天热力图引擎）。
- [x] T-02（work · V-02/AC-02）实现 `src/front/pulse_panel.at` + `scripts/autopulse-client.ts`（仪表盘 UI、热力图点击钻取与标签/枢纽联动）。
- [x] T-03（work）补齐 `tests/default-editor/071/`、明暗截图与 SD-01，确认 `--plan 071` 与 `--plan 069`/`070` 零回归。
- [x] T-04（review）独立终审并出具 `docs/reviews/PLAN-071-review.md`。
- [x] T-05（merge）fast-forward 合入、归档并清理 `.wt/jade-071`。

## 6. 复审记录
- 2026-12-26 · `stage: new` · PLAN-071 r1 · `outcome: pass` · `next: work`。
- 2026-12-26 · `stage: work` · PLAN-071 r1 · `outcome: execution_done` · worktree `/home/zpm/autostack/.wt/jade-071/auto-jade` (`plan-071-dev`, base `f850ee2`) · T-01..T-03 全部完成，`src/front/app.at` 9557 行（`< 9700`），SD-01 已补齐 `docs/specs/editor-host-capabilities.md` §1.26。验证：`AUTO_JADE_071_PORT=9717 AUTO_JADE_071_FRONT_PORT=7181 node scripts/editor-check.mjs --plan 071` 连续两轮 2/2 PASS（Run 1：`071-v01` 56/56 `545 ms`、`071-v02` 30/30 `4027 ms`；Run 2：`071-v01` 56/56 `512 ms`、`071-v02` 30/30 `4045 ms`）；回归 `node scripts/editor-check.mjs --plan 070` 2/2 PASS（`070-v01` 48/48 `5 ms`、`070-v02` 45/45 `4830 ms`）与 `node scripts/editor-check.mjs --plan 069` 2/2 PASS（`069-v01` 64/64 `373 ms`、`069-v02` 32/32 `4385 ms`）。明暗双主题截图已目视验收（`/home/zpm/autostack/plan-artifacts/plan-071/v01-autopulse-{dark,light}.png`），待 `stage: review`（T-04）。
- 2026-12-26 · `stage: review` · PLAN-071 r1 · `review_scope: final` · `outcome: pass` · `reviewed_commit: 61e351d`（`plan-071-dev`, base `f850ee2`）· AC-01/AC-02/V-01/V-02/SD-01 全部通过（0 阻断发现）；独立复跑 `--plan 071` 2/2 连续全绿、`--plan 070` 2/2、`--plan 069` 2/2 零回归，32/32 独立对抗探针全绿，明暗双主题截图验收通过，详见 [PLAN-071-review.md](../../reviews/PLAN-071-review.md) · `next: merge`（T-05）。
- 2026-12-26 · `stage: merge` · PLAN-071 r1 · `outcome: done` · fast-forward 合入 `auto-jade@main`（`2c9d254` / `592007d`），归档至 `docs/plans/archived/071-autopulse-heatmap-vault-analytics.md`，已清理 `.wt/jade-071` 与 `plan-071-dev`。
