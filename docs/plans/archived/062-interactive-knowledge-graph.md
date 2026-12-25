---
plan_id: PLAN-062
status: done
feature_name: 可操作知识图谱（全局 + 局部星图）与双链网络分析
author: [codex]
created_at: 2026-12-25T22:25:00Z
updated_at: 2026-12-25T23:05:00Z
plan_revision: 1
current_step: 5
total_steps: 5
depends_on: [PLAN-061]
affects: [auto-jade]
supersedes_spec_components:
  - docs/specs/editor-host-capabilities.md
  - docs/specs/wiki-link-navigation.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-25-beyond-obsidian-notion-phase3-roadmap.md#plan-062
---

# PLAN-062 · P1 · 可操作知识图谱（全局 + 局部星图）与双链网络分析

## 0. 变更摘要

**auto-jade 牵头。** 交付真正**可操作**的本地知识图谱，超越 Obsidian“只看不易用”的毛线球图谱并弥补 Notion 缺失的关系网络视图：
1. **全局知识图谱（`Ctrl+G` / Ribbon 图标 / `Ctrl+Shift+P`）**：基于实时 `link_index` + `tags_index` 构建原生交互式 SVG/Canvas 力导向图谱（平滑缩放、平移、拖拽节点、点击打开文档、悬停高亮 1 跳邻域并弱化其余节点）；
2. **右栏局部星图（Local Graph）**：新增右栏「图谱」页签，自动跟随当前活动文档展示 1 跳 / 2 跳关系邻域，切页即刷新；
3. **知识网络洞察与动作化**：支持按**目录 / 标签 / 格式（`.ad`/`.md`）**着色聚类、过滤孤立节点/悬空幽灵节点/最小度数阈值、图内实时搜索定位、统计概览（总节点/边数/孤页/核心枢纽 Top 3），以及**直接点击悬空幽灵节点通过安全新建流程一键建页**；全程只读零外网零意外写盘。

## 1. 目标

把“双链关系”从静态文本列表升维为可探索、可筛选、可一键补全知识缺口的可视化星图，同时保持轻快响应与 100% 零文档污染。

## 2. 架构方案

| 模块 | 交付责任 |
| --- | --- |
| `src/front/graph_panel.at` + `src/front/app.at` + `src/front/editor_store.at` | 新增独立图谱视图组件 `GraphPanel`（支持全屏主区 `global` 模式与右栏紧凑 `local` 模式），接入 Ribbon 图谱图标、`Ctrl+G`、视图菜单与 `Ctrl+Shift+P` 命令面板；右栏文档工具新增「图谱」页签（与大纲/反链/历史并列）。 |
| `scripts/regen-vue.mjs`（轻量纯客户端力导向图谱引擎） | 消费 `/api/link_index` 与 `/api/tags_index` 纯只读数据，在前端执行确定性 Fruchterman-Reingold / 弹簧-斥力布局（≤120 迭代，200 节点 <30ms），输出交互式 SVG 节点/有向边，支持滚轮缩放、画布拖拽、节点拖拽、悬停 1 跳邻域高亮、聚类着色（目录/标签/格式）、孤页/幽灵节点开关、图内搜索、`1-hop`/`2-hop` 深度切换、点击已有节点打开文档、点击幽灵节点触发安全建页弹层。 |

## 3. 详细设计

### 界面设计图

![PLAN-062 可操作知识图谱（全局图谱、右栏局部星图、聚类筛选与幽灵节点建页）设计图](../attachments/designs/062-interactive-knowledge-graph.jpg)

### 核心规格
- **全局图谱（`.jade-graph-global`）**：按 `Ctrl+G` 或点击左侧 Ribbon「图谱」图标打开；顶部紧凑控制条提供：图内搜索框、聚类着色切换（`按目录` / `按标签` / `按格式`）、开关胶囊（`显示孤页`、`显示悬空节点`、`显示标签`）、统计摘要（`N 节点 · M 连接 · K 孤页 · G 悬空`）与 `居中复位` 按钮；悬停任意节点显示浮卡（标题、路径、入链/出链数、所属标签）并高亮直连边与邻域；点击已存在节点打开文档并退出/切回编辑区；点击虚线幽灵节点直接打开现有 `CreateConfirm` 安全建页确认（取消零写盘）。
- **右栏局部星图（`.jade-graph-local`）**：位于右侧「当前文档工具」第四页签「图谱」；自动以当前活动文档为中心节点高亮，提供 `1 跳` / `2 跳` 切换与「展开全局图谱」按钮，切页即时同步，未打开文档时显示友好空态。
- **性能与零写红线**：纯消费内存/只读索引 API，不向磁盘写任何缓存或修改任何文档；200 节点图谱布局与首帧渲染 < 150ms；`Escape` 关闭全局图谱并归还焦点至 `.cm-content`。

### 规范增量
- SD-01 · `docs/specs/editor-host-capabilities.md` · 新增 §1.17（全局/局部交互式知识图谱、聚类筛选与幽灵节点建页入口）。
- SD-02 · `docs/specs/wiki-link-navigation.md` · 新增 §9（图谱节点导航与幽灵悬空节点安全建页约定）。

## 4. 测试设计（`tests/default-editor/062/`，每案 `wallMs <= 10000 ms`）
- `062-v01-global-graph-and-filters-vue`：验证 `Ctrl+G` 与 Ribbon 打开全局图谱、节点/边/孤页/幽灵节点数量精确、按目录/标签/格式着色切换、隐藏孤页/幽灵节点、图内搜索过滤、悬停 1 跳邻域高亮、点击节点打开文档及 `Escape` 归还焦点（零磁盘写）。
- `062-v02-local-graph-and-ghost-create-vue`：验证右栏「图谱」局部星图 1 跳 vs 2 跳深度切换随切页实时更新、点击幽灵节点弹出安全建页确认（先取消验零写，再确认建页后图谱节点转为实心并可打开）、200 节点性能与明暗双主题截图。

## 5. 执行步骤
- [x] T-01（work · V-01/AC-01）实现纯客户端力导向图谱引擎与全局知识图谱视图（`Ctrl+G`、Ribbon、聚类着色、筛选、悬停邻域与搜索）。
- [x] T-02（work · V-02/AC-02）实现右栏局部星图（1/2 跳深度同步）与点击悬空幽灵节点安全建页链路。
- [x] T-03（work · V-01..V-02）补齐 `tests/default-editor/062/`、明暗视觉截图与 SD-01/SD-02，确认 `--plan 062` 与 `--plan 060`/`061` 零回归。
- [x] T-04（review）独立终审并出具 `docs/reviews/PLAN-062-review.md`。
- [x] T-05（merge）fast-forward 合入、归档并清理 `.wt/jade-062`。

## 6. 复审记录
- 2026-12-25 · `stage: new` · PLAN-062 r1 · `outcome: pass` · `next: work`。
- 2026-12-25 · `stage: work` · PLAN-062 r1 · `outcome: execution_done` · worktree `/home/zpm/autostack/.wt/jade-062/auto-jade` (`plan-062-dev`, base `3ca4664`) · deps `auto-ui@1940ef37`, `auto-down@ec81459`, `auto-lang@da56e1b784` · tasks `T-01..T-03` · acceptance `V-01..V-02`：
  - Build: `@autodown/engine` dist + `auto-ui-tool` + compiled Rust backend (`prepare-backend.mjs`) + `regen-vue.mjs` (`vue-tsc` 0 errors, `vite build` green); modularized 6 pure outline helpers from `app.at` into `pkm_util.at` (`app.at` = 9588 lines < 9700).
  - Tests:
    - `AUTO_JADE_062_PORT=9627 AUTO_JADE_062_FRONT_PORT=6281 node scripts/editor-check.mjs --plan 062` → **2/2 PASS** (`062-v01-global-graph-and-filters-vue`: 36/36 in 4126 ms; `062-v02-local-graph-and-ghost-create-vue`: 25/25 in 3880 ms; 200-node deterministic layout benchmark: **9.2 ms** for 200 nodes / 236 edges / 50 iterations).
    - `node scripts/editor-check.mjs --plan 060` → **3/3 PASS** (71/71 assertions: 1922 ms / 2445 ms / 1810 ms).
    - `node scripts/editor-check.mjs --plan 061` → **3/3 PASS** (119/119 assertions: 595 ms / 5801 ms / 2806 ms).
  - Visual screenshots verified via `read_file`: `/home/zpm/autostack/plan-artifacts/plan-062/{v01-global-graph-dark.png,v01-global-graph-light.png,v02-local-graph-sidebar-dark.png}`.
  - Specs updated: SD-01 (`docs/specs/editor-host-capabilities.md` §1.17) and SD-02 (`docs/specs/wiki-link-navigation.md` §9); zero edits to `vendor/themes` or `specs.json`.
  - Pending gates: `T-04` (`review`), `T-05` (`merge`). `next: review`。
- 2026-12-25 · `stage: review` · PLAN-062 r1 · `review_scope: final` · `verdict: pass` · `outcome: reviewed` · `reviewed_commit`: `auto-jade@9822892`（base `3ca4664`；上游 `auto-ui@1940ef37` / `auto-down@ec81459` / `auto-lang@da56e1b784` / `auto-web@f5ea253` / `auto-parser@9413f74` 全部干净零改动） · 独立复跑 `--plan 062` **2/2 PASS**（61/61，`4060 ms` / `4064 ms`，200 节点布局 `16.8 ms`）、`--plan 060` **3/3 PASS**（71/71）、`--plan 061` **3/3 PASS**（119/119）、独立对抗探针 **17/17 PASS**，3 张明暗视觉截图与 SD-01/SD-02 核验一致（0 阻断发现）；详见 `docs/reviews/PLAN-062-review.md` · `next: merge`（T-05）。
- 2026-12-25 · `stage: merge` · PLAN-062 r1 · `outcome: done` · fast-forward 合入 `auto-jade@main`（`efd16c5` / `26c69e8`），归档至 `docs/plans/archived/062-interactive-knowledge-graph.md`，已清理 `.wt/jade-062` 与 `plan-062-dev`。
