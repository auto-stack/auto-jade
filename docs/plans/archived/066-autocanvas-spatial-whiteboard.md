---
plan_id: PLAN-066
status: done
feature_name: AutoCanvas 无限空间白板（兼容 JSON Canvas 标准与图谱一键入画布）
author: [codex]
created_at: 2026-12-26T00:55:00Z
updated_at: 2026-12-26T02:32:00Z
plan_revision: 1
current_step: 5
total_steps: 5
depends_on: [PLAN-065]
affects: [auto-jade]
supersedes_spec_components:
  - docs/specs/editor-host-capabilities.md
  - docs/specs/editor-safety.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-25-beyond-obsidian-notion-phase3-roadmap.md#plan-066
---

# PLAN-066 · P1 · AutoCanvas 无限空间白板（兼容 JSON Canvas 标准与图谱一键入画布）

## 0. 变更摘要

**auto-jade 牵头。** 交付 **AutoCanvas** 无限空间白板，完全基于开放 **JSON Canvas 1.0（`*.canvas`）** 纯文本标准文件，补齐 Notion 缺失的本地空间思考能力，并通过**「局部知识图谱一键入画布」+「内存脏文档实时预览」+「思考卡一键升格为独立笔记」**超越 Obsidian Canvas：
1. **开放 `*.canvas` 纯文本文件一等支持**：工作区文件扫描列出 `.canvas` 文件，经 PLAN-044 `expected_version` 版本化读写标准 JSON Canvas（`nodes`: `text`/`file`/`group`、`edges`: `fromNode`/`fromSide`/`toNode`/`toSide`/`label`/`color`），损坏 JSON 安全提示且零静默覆盖；
2. **无限点阵交互画布**：支持滚轮缩放、画布拖拽平移、适应视图/100% 复位、节点拖拽定位与右下角缩放、4 方位端口拖出有向连线（支持双击/工具栏编辑连线标签与 6 色阶）、分组框（Group）、双击文本卡原地编辑 Markdown、关联文档卡实时预览（优先读内存脏缓冲 + 一键 `↗` 跳源）；
3. **图谱 ↔ 白板 ↔ 笔记三向打通**：支持「从当前文档 1 跳图谱导入白板」自动排布核心文档与关联邻居连线，支持「将选中文本卡转为独立 `.ad` 文档」（PLAN-044 排他新建并自动切换为关联文档卡），以及白板内 `Ctrl+Z` / `Ctrl+Y` 撤销重做栈。

## 1. 目标

把线性文档写作、关系知识图谱与二维空间发散思考无缝统一在同一份本地纯文本仓库里。

## 2. 架构方案

| 模块 | 交付责任 |
| --- | --- |
| `src/back/canvas.at` + `src/back/api.at` | 新增 `GET /api/canvas_list`（纯读列举工作区 `*.canvas`，零写盘）、`POST /api/canvas_read`（读指定工作区 `.canvas` 返回原文、规范化解析状态与 PLAN-044 `expected_version`，拒绝穿越/符号链接/非 UTF-8）、`POST /api/canvas_save`（带 `expected_version` 校验 + JSON Canvas 结构校验，经 PLAN-044 原子替换或排他创建保存；冲突拒绝零写盘）。 |
| `src/front/canvas_panel.at` + `scripts/autocanvas-client.ts` + `src/front/app.at` + `src/front/editor_store.at` + `scripts/regen-vue.mjs` | 交付 AutoCanvas 主区交互画布（Ribbon「白板」图标 / `Ctrl+Shift+C` / `Ctrl+Shift+P` / 顶部白板列表切换）：点阵背景 SVG+HTML 混合无限画布、工具栏（白板切换/排他新建白板、添加文本卡、添加文档卡、添加分组框、导入当前文档 1 跳图谱、缩放复位、撤销/重做、保存状态与手动保存）、节点拖拽与缩放、端口连线、文本卡升格独立 `.ad` 笔记、文档卡实时读脏缓冲预览与 `↗` 跳源、`Escape` 优先关闭弹层/取消选中后归还焦点至 `.cm-content`。 |

## 3. 详细设计

### 界面设计图

![PLAN-066 AutoCanvas 无限空间白板（开放 JSON Canvas 标准与图谱一键入画布）设计图](../attachments/designs/066-autocanvas-spatial-whiteboard.jpg)

### 核心规格
- **标准 JSON Canvas 1.0 兼容**：严格按 `https://jsoncanvas.org/spec/1.0/` 存储 `{ "nodes": [...], "edges": [...] }`，保留未知扩展字段不丢弃；`text` 节点含 `id, type, x, y, width, height, text, color?`；`file` 节点含 `file` 相对路径；`group` 节点含 `label`；`edges` 含 `id, fromNode, fromSide, toNode, toSide, label?, color?`。
- **安全与零污染红线**：
  - 所有 `.canvas` 路径校验复用工作区边界 + `fs.canonical` 防穿越与符号链接拒绝；
  - 读取或损坏 JSON 绝不静默覆写原文件，显示清晰错误与恢复提示；
  - 保存一律走 PLAN-044 `expected_version` 原子替换，版本冲突明确报错且零覆盖；
  - 文本卡升格为独立 `.ad` 笔记走 PLAN-044 `create` 排他创建，重名安全拒绝不覆盖。

### 规范增量
- SD-01 · `docs/specs/editor-host-capabilities.md` · 新增 §1.21（AutoCanvas 无限空间白板、JSON Canvas 1.0 读写、图谱一键入画布与卡片转笔记）。
- SD-02 · `docs/specs/editor-safety.md` · 新增 §14（`.canvas` 文件路径隔离、损坏 JSON 零静默覆写与 PLAN-044 并发保存契约）。

## 4. 测试设计（`tests/default-editor/066/`，每案 `wallMs <= 10000 ms`）
- `066-v01-canvas-backend-versioned-storage`：验证 `canvas_list`、`canvas_read`、`canvas_save`（排他创建 + 版本更新 + 过期 `expected_version` 冲突拒写 + 路径穿越/符号链接/非 `.canvas` 拒写 + 损坏 JSON 安全读报零覆写）。
- `066-v02-autocanvas-spatial-board-vue`：无头 Chromium 验证打开 AutoCanvas、新建白板、添加文本卡/文档卡/分组框、拖拽移动节点、创建带标签连线、撤销/重做、保存并重载持久化、文档卡实时反映内存脏缓冲与 `↗` 跳源、「从当前文档 1 跳图谱导入白板」、文本卡排他转为独立 `.ad` 笔记及明暗双主题截图。

## 5. 执行步骤
- [x] T-01（work · V-01/AC-01）实现 `src/back/canvas.at` + `src/back/api.at`（`canvas_list` / `canvas_read` / `canvas_save` 版本化原子存储）。
- [x] T-02（work · V-02/AC-02）实现 `src/front/canvas_panel.at` + `scripts/autocanvas-client.ts`（无限画布、节点/连线/分组、图谱一键导入、卡片转笔记与撤销栈）。
- [x] T-03（work）补齐 `tests/default-editor/066/`、明暗截图与 SD-01/SD-02，确认 `--plan 066` 与 `--plan 064`/`065` 零回归。
- [x] T-04（review）独立终审并出具 `docs/reviews/PLAN-066-review.md`。
- [x] T-05（merge）fast-forward 合入、归档并清理 `.wt/jade-066`。

## 6. 复审记录
- 2026-12-26 · `stage: new` · PLAN-066 r1 · `outcome: pass` · `next: work`。
- 2026-12-26 · `stage: work` · PLAN-066 r1 · `outcome: execution_done` · worktree `/home/zpm/autostack/.wt/jade-066/auto-jade` (`plan-066-dev`, base `6ecf558`) · 完成 T-01..T-03：`src/back/canvas.at` + `src/back/api.at`（`GET /api/canvas_list`、`POST /api/canvas_read`、`POST /api/canvas_save`，严格工作区边界与符号链接拒绝、损坏 JSON `corrupt:true` 零静默覆写、PLAN-044 排他 `create` 与 `expected_version` 版本门 `replace`）；`src/front/{canvas_panel,pkm_util,editor_store,app}.at`（`app.at` 9361 行 `< 9700`）+ `scripts/{autocanvas-client.ts,regen-vue.mjs}`（JSON Canvas 1.0 全保真含未知扩展字段、无限点阵画布、分组/文本/文档卡、内存脏缓冲实时预览与 `↗` 跳源、4 方位端口贝塞尔有向连线、1 跳图谱去重导入、思考卡排他转独立 `.ad` 笔记、画布撤销重做栈、分层 `Escape` 焦点归还）；SD-01（`docs/specs/editor-host-capabilities.md` §1.21）与 SD-02（`docs/specs/editor-safety.md` §14）；测试验证：`AUTO_JADE_066_PORT=9667 AUTO_JADE_066_FRONT_PORT=6681 node scripts/editor-check.mjs --plan 066` 2/2 PASS（`066-v01`: 44/44, 182 ms；`066-v02`: 38/38, 4158 ms）、`--plan 065` 2/2 PASS（57/57 1038 ms + 32/32 4216 ms）、`--plan 064` 2/2 PASS（45/45 175 ms + 37/37 5642 ms）；已人工目视审查明暗双主题截图 `/home/zpm/autostack/plan-artifacts/plan-066/v01-autocanvas-{dark,light}.png`；待 T-04 独立终审与 T-05 合入。
- 2026-12-26 · `stage: review` · PLAN-066 r1 · `review_scope: final` · `outcome: needs_fix` · `reviewed_commit: 73c1a4c` · `affected: T-01, T-02, T-03 (F-01..F-04)` · `next: work` → [PLAN-066-review.md](../../reviews/PLAN-066-review.md)：
  - 独立复跑 `--plan 066`（2/2 PASS，`185 ms` / `4186 ms`）、`--plan 065`（2/2 PASS，`1056 ms` / `4303 ms`）与 `--plan 064`（2/2 PASS，`174 ms` / `5729 ms`）全绿，明暗双主题截图高保真通过目视审查；但 18 项独立对抗探针（13 PASS / 5 FAIL）检出 4 项阻断缺陷：`F-01`（高危 XSS：节点几何字段 `x`/`y`/`width`/`height` 未数值化直接插入 `style="..."`，恶意 `.canvas` 实测执行 `window.__xss_geom=1`，且 `nodes`/`edges` 含 `null` 会导致渲染抛异常）、`F-02`（中危路径隔离：`promoteNodeToAd` 未拒绝点前缀段，实测可向 `.auto-jade/evil.ad` 与 `.hidden.ad` 写盘）、`F-03`（中危后端 JSON 编码：`cv_json_esc` 未转义 `0x00..0x1f` 控制字符，损坏文件含控制字符时击穿 `/api/canvas_read` 响应解析）、`F-04`（中危数据丢失：原地编辑直按 `Ctrl+S` 未提交编辑即保存并报绿，且空工作区先建卡再保存新建白板会清空刚建卡片）。已重开 `T-01..T-03` 待 `work` 修复后二次复审。
- 2026-12-26 · `stage: work` · PLAN-066 r1 (Round 2 repair) · `outcome: execution_done` · worktree `/home/zpm/autostack/.wt/jade-066/auto-jade` (`plan-066-dev`) · 闭环修复全部 4 项终审发现并补齐回归断言：`F-01`（`scripts/autocanvas-client.ts` 引入 `safeCoord`/`safeDim`/`sanitizeCanvasNode`/`sanitizeCanvasEdge` 在解析与渲染双端强制有限数值化与非对象/空条目容错，杜绝几何属性 XSS 与 `null` 崩溃）、`F-02`（`validateAdNoteRelPath` 按段拒绝空段、`.`、`..`、反斜杠、控制字符及 `.auto-jade`/`.trash`/`.hidden.ad` 等点前缀段，同步校准 SD-02）、`F-03`（`src/back/canvas.at::cv_json_esc` 改经 `json.encode` 执行完整 RFC 8259 控制字符转义）、`F-04`（`save()` 先提交活动原地编辑器与连线标签输入；未命名草稿白板保存走 `save-new` 模式完整保留当前 `this.doc` 节点与连线）。验证：`prepare-backend.mjs` + `regen-vue.mjs` 绿；`AUTO_JADE_066_PORT=9667 AUTO_JADE_066_FRONT_PORT=6681 node scripts/editor-check.mjs --plan 066` **2/2 PASS**（`066-v01`: 49/49, `181 ms`；`066-v02`: 48/48, `4548 ms`）；`--plan 065` **2/2 PASS**（57/57 `1056 ms` + 32/32 `4222 ms`）；待 T-04 Round 2 复审。
- 2026-12-26 · `stage: review` · PLAN-066 r1 · `review_scope: final` · `outcome: pass` · `reviewed_commit: 620a47e` · `affected: T-01, T-02, T-03, T-04 (F-01..F-04 closed)` · `next: merge` → [PLAN-066-review.md](../../reviews/PLAN-066-review.md)：
  - Round 2 独立复审通过：受审提交 `620a47e` 彻底闭环 `F-01..F-04`；独立复跑 `--plan 066`（2/2 PASS，97/97：`174 ms` / `4484 ms`）与 `--plan 065`（2/2 PASS，89/89：`1077 ms` / `4246 ms`）全绿（沿用首轮 `--plan 064` 2/2 PASS）；全量独立对抗探针 **18/18 PASS（0 FAIL）**；上游 5 仓、`vendor/themes` 与 `specs.json` 零改动；SD-01/SD-02 一致冻结；移交 T-05 归档合入。
- 2026-12-26 · `stage: merge` · PLAN-066 r1 · `outcome: done` · fast-forward 合入 `auto-jade@main`（`73c1a4c` / `620a47e` / `dd4a73c`），归档至 `docs/plans/archived/066-autocanvas-spatial-whiteboard.md`，已清理 `.wt/jade-066` 与 `plan-066-dev`。
