---
plan_id: PLAN-070
status: done
feature_name: AutoSlides 沉浸式演示模式与交互式文档思维导图视图（Mindmap View）
author: [codex]
created_at: 2026-12-26T10:45:00Z
updated_at: 2026-12-26T12:40:00Z
plan_revision: 1
current_step: 5
total_steps: 5
depends_on: [PLAN-069]
affects: [auto-jade]
supersedes_spec_components:
  - docs/specs/editor-host-capabilities.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-25-beyond-obsidian-notion-phase3-roadmap.md#plan-070
---

# PLAN-070 · P1 · AutoSlides 沉浸式演示模式与交互式文档思维导图视图（Mindmap View）

## 0. 变更摘要

**auto-jade 牵头。** 打通知识沉淀到**结构化可视化思考（Mindmap）与一键分享演讲（AutoSlides）**的最后一公里，全部以纯只读内存投影运行在本地 `.md`/`.ad` 文档之上（零格式转换、零写盘、零插件）：
1. **AutoSlides 沉浸式幻灯片演示模式（`Ctrl+Shift+M` / 顶栏与命令面板「开始演示」）**：直接按 `---` 分页线（若文档无 `---` 分页线，自动按 `## ` 二级标题智能分片；严格跳过 YAML Frontmatter 与围栏代码块内的 `---`）将当前文档实时投影为全屏现代演示文稿——**实时读取内存脏缓冲（边写边演示，零写盘）**，支持键盘 `←`/`→`/`Space`/`Home`/`End` 翻页、`O` 键全页缩略图网格总览、`N` 键展开演讲者备注（解析 `<!-- note: ... -->`）、实时演讲计时器与底部进度条、明暗双主题演示风格切换；
2. **交互式文档思维导图视图（Mindmap View，命令面板 / 顶栏与大纲快捷入口）**：将当前文档标题层级（H1–H6）与关键列表要点实时投影为横向优雅贝塞尔树状 SVG 思维导图（纯客户端零写盘，优先读内存脏缓冲）：支持滚轮缩放/拖拽平移/适应居中、点击分支徽章展开或折叠子树、按层级配色、**点击任意导图节点瞬间跳转回源码并高亮定位到对应行**！

## 1. 目标

一份标准本地 `.md`/`.ad` 纯文本，一键拥有「源码 / 块级富文本 / 只读阅读 / 思维导图 / 幻灯片演示 / 出版级 PDF」六维一体形态。

## 2. 架构方案

| 模块 | 交付责任 |
| --- | --- |
| `src/front/slides_mindmap_panel.at` + `scripts/slides-mindmap-client.ts` + `src/front/{app,editor_store,pkm_util}.at` + `scripts/regen-vue.mjs` | 纯客户端零写盘双视图引擎：<br>1) **AutoSlides 解析与呈现引擎**：剥离 BOM/YAML Frontmatter，按围栏感知扫描 `---`（或无 `---` 时自动按 `## `）切分幻灯片并提取 `<!-- note: ... -->` 演讲备注，安全 HTML 转义渲染标题/列表/代码块/引用/表格/双链胶囊（防 XSS），提供全屏演示覆盖层（`.jade-slides-overlay`）、键盘导航、`O` 缩略图总览网格、`N` 演讲备注抽屉、计时器与暗/亮演示主题；<br>2) **Mindmap 树状布局引擎**：围栏感知解析当前文档标题树（H1–H6）及子列表要点（带精确 1-based 源码行号），执行确定性横向 Reingold-Tilford/紧凑层次树布局与平滑三次贝塞尔连线渲染（`.jade-mindmap-overlay`），支持滚轮缩放/平移/适应居中、子树折叠/展开（显示折叠子项计数徽章）、点击任意节点关闭导图并精确跳转定位源码行（零改写零写盘）；`Escape` 逐层关闭总览/导图/演示并归还焦点至 `.cm-content`。 |

## 3. 详细设计

### 界面设计图

![PLAN-070 AutoSlides 沉浸式演示模式与交互式文档思维导图视图设计图](../attachments/designs/070-autoslides-and-mindmap-view.jpg)

### 核心规格
- **严格纯只读零写盘**：无论在未保存脏稿还是已保存文档上启动 AutoSlides 或 Mindmap，均只消费内存快照，绝不触发任何磁盘写入或修订号递增。
- **围栏感知与 XSS 防护**：代码块内的 `---`、`## ` 与 `<!-- note: -->` 绝不误切分页或误建导图节点；所有幻灯片与导图文本经严格 HTML 转义，杜绝 `<script>`/`<img onerror>` 注入。
- **导图精准跳源与 `Escape` 优先级**：点击任意 Mindmap 节点调用源码精确行定位并柔和提示，保持文档 `dirty` 状态与原有字节完全不变；`Escape` 优先退出缩略图总览，再退出全屏演示/导图，归还焦点至 `.cm-content`。

### 规范增量
- SD-01 · `docs/specs/editor-host-capabilities.md` · 新增 §1.25（AutoSlides 沉浸式幻灯片演示模式与交互式文档思维导图视图）。

## 4. 测试设计（`tests/default-editor/070/`，每案 `wallMs <= 10000 ms`）
- `070-v01-slides-mindmap-parser-unit`：独立单元测试验证 `---` 分页与 `## ` 自动分页、跳过 BOM/Frontmatter 与代码块内伪 `---`/伪 `#` 标题、`<!-- note: ... -->` 演讲备注提取、Mindmap 跳级标题树+子列表行号映射与 XSS 转义。
- `070-v02-slides-and-mindmap-vue`：无头 Chromium 验证 `Ctrl+Shift+M` / 命令面板打开 AutoSlides 演示（实时反映未保存脏改动）、键盘翻页/`O` 缩略图跳页/`N` 演讲备注显示/暗亮切换；验证打开 Mindmap 思维导图、折叠/展开分支、缩放复位、点击节点关闭导图并精准定位到源码目标行（零写盘零改修订）、`Escape` 归还焦点及明暗双主题截图。

## 5. 执行步骤
- [x] T-01（work · V-01/AC-01）实现纯客户端 AutoSlides 分页/演讲备注引擎与全屏演示 UI（含缩略图总览、计时器、键盘导航与暗亮切换；Round 2 已闭环 F-01 互斥与输入框快捷键隔离）。
- [x] T-02（work · V-02/AC-02）实现 Mindmap 树状布局引擎与交互式思维导图视图（缩放平移、折叠展开与点击跳源精确行定位）。
- [x] T-03（work）补齐 `tests/default-editor/070/`、明暗截图与 SD-01，确认 `--plan 070`（含 F-01 回归断言与 F-02 稳定性修复连续 3 轮 0 抖动）与 `--plan 068`/`069` 零回归。
- [x] T-04（review）独立终审并出具 `docs/reviews/PLAN-070-review.md`。
- [x] T-05（merge）fast-forward 合入、归档并清理 `.wt/jade-070`。

## 6. 复审记录
- 2026-12-26 · `stage: new` · PLAN-070 r1 · `outcome: pass` · `next: work`。
- 2026-12-26 · `stage: work` · PLAN-070 r1 · `outcome: execution_done` · worktree `/home/zpm/autostack/.wt/jade-070/auto-jade` (`plan-070-dev`, base `2f80e8d`) · 完成 T-01..T-03：`scripts/slides-mindmap-core.ts`、`scripts/slides-mindmap-client.ts`、`src/front/slides_mindmap_panel.at`、`src/front/{outline_panel,editor_store,pkm_util,app}.at`（`app.at` 9526 行 < 9700）、`scripts/regen-vue.mjs`、SD-01（`docs/specs/editor-host-capabilities.md` §1.25）及 `tests/default-editor/070/`。验证：`AUTO_JADE_070_PORT=9707 AUTO_JADE_070_FRONT_PORT=7081 node scripts/editor-check.mjs --plan 070` 2/2 PASS（`070-v01-slides-mindmap-parser-unit` 48/48 in 4 ms、`070-v02-slides-and-mindmap-vue` 41/41 in 4145 ms）；`--plan 069` 2/2 PASS（64/64 in 360 ms、32/32 in 3904 ms）；`--plan 068` 2/2 PASS（50/50 in 196 ms、27/27 in 4174 ms）；明暗双主题 4 张截图已于 `/home/zpm/autostack/plan-artifacts/plan-070/` 逐张目视核验（修复 Mindmap 顶栏脏标翠绿圆点配色后复验通过）· `next: review`（T-04/T-05 待执行）。
- 2026-12-26 · `stage: review` · PLAN-070 r1 · `review_scope: final` · `outcome: needs_fix` · `reviewed_commit: f671482`（base `2f80e8d`）· 详见 [PLAN-070-review.md](../../reviews/PLAN-070-review.md)。阻断项 **F-01**（影响 `T-01`/`T-03`，`T-02` 及 SD-01/视觉/零写盘/XSS/计时器均通过可复用）：AutoSlides 开启时未与 `HybridSearchModal` 互斥且 `handleSlidesKeydown` 未对可编辑 `<input>`/`<textarea>`/外部弹窗做守卫，导致开启演示后按 `Ctrl+Shift+H` 键入 `"not "` 被吞没且 `Escape` 无法关闭上层检索弹窗 · `next: work`（定向修复 F-01 后交 T-04 复审）。
- 2026-12-26 · `stage: work`（Round 2 · F-01 修复）· PLAN-070 r1 · `outcome: execution_done` · 修复 `src/front/editor_store.at`（`HybridSearchOpen`/`PubOpen`/`TplOpen` 与 `SlidesOpen`/`MindmapOpen` 双向互斥）、`scripts/slides-mindmap-client.ts`（`isExternalModalOrEditableFocused` 守卫 + `handleSlidesKeydown`/`handleMindmapKeydown` 避让外部弹窗与 `<input>`/`<textarea>`/`<select>`/非背景可编辑节点 + 开启同步离焦避免 rAF 焦点竞态）及 `scripts/regen-vue.mjs` 捕获期守卫；在 `tests/default-editor/070/v02-slides-and-mindmap-vue.test.mjs` 新增 F-01 回归断言并重跑 `regen-vue.mjs`。实测：`--plan 070` 连续 2 轮 2/2 PASS（Run 1：`070-v01` 48/48 `4 ms`、`070-v02` 45/45 `4224 ms`；Run 2：`070-v01` 48/48 `4 ms`、`070-v02` 45/45 `4387 ms`），`--plan 068` 2/2 PASS（`068-v01` 50/50 `233 ms`、`068-v02` 27/27 `4033 ms`）· `next: review`（交 T-04 Round 2 复审）。
- 2026-12-26 · `stage: review`（Round 2）· PLAN-070 r1 · `review_scope: final` · `outcome: needs_fix` · `reviewed_commit: 158f542`（base `2f80e8d`）· 详见 [PLAN-070-review.md](../../reviews/PLAN-070-review.md)。**F-01 已闭环（CLOSED）**，`T-01`/`T-02`/SD-01/7 项 Round 2 对抗探针与 `--plan 068` 全部通过；新增阻断项 **F-02（仅测试竞态，重开 `T-03`）**：`070-v02` 独立复跑 Run 1 触发 `HybridSearchEngine` 首次异步 `runSearch()` 重渲染顶掉 `<input>` 焦点（44/45，`actual: ""` vs `expected: "not "`），需等待 `.jade-hybrid-modal .jade-hs-results` 落定后再聚焦键入 · `next: work`（修复测试竞态后交 T-04 Round 3 复审）。
- 2026-12-26 · `stage: work`（Round 3 · F-02 仅测试稳定化修复）· PLAN-070 r1 · `outcome: execution_done` · 零生产代码改动，仅在 `tests/default-editor/070/v02-slides-and-mindmap-vue.test.mjs` 等待 `.jade-hybrid-modal .jade-hs-results, .jade-hybrid-modal .jade-hs-empty:not(.jade-hs-loading)` 落定后再点击 `.jade-hs-query-input` 并键入 `"not "`。连续 3 轮 `--plan 070` 实测 3/3 PASS（0 抖动，全案 `<= 10000 ms`）：Run 1（`v01` 48/48 `5 ms`、`v02` 45/45 `4555 ms`）、Run 2（`v01` 48/48 `4 ms`、`v02` 45/45 `5230 ms`）、Run 3（`v01` 48/48 `5 ms`、`v02` 45/45 `5655 ms`）· `next: review`（交 T-04 Round 3 复审）。
- 2026-12-26 · `stage: review`（Round 3）· PLAN-070 r1 · `review_scope: final` · `outcome: pass` · `reviewed_commit: 2c25855`（base `2f80e8d`）· 详见 [PLAN-070-review.md](../../reviews/PLAN-070-review.md)。**F-01 与 F-02 全部闭环**；独立连续 3 轮 `--plan 070` 3/3 PASS（0 抖动，`v01` 48/48 `6/7/4 ms`、`v02` 45/45 `4198/4327/4439 ms`，全案 `<= 10000 ms`），SD-01 冻结一致，0 条遗留阻断 · `next: merge`（T-05）。
- 2026-12-26 · `stage: merge` · PLAN-070 r1 · `outcome: done` · fast-forward 合入 `auto-jade@main`（`f671482` / `158f542` / `2c25855` / `c1372db`），归档至 `docs/plans/archived/070-autoslides-and-mindmap-view.md`，已清理 `.wt/jade-070` 与 `plan-070-dev`。
