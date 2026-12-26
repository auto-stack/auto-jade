---
plan_id: PLAN-076
status: done
feature_name: AutoQuery 文档内嵌实时动态查询块（```autoquery 活视图 + 无代码查询构建器）
author: [codex]
created_at: 2026-12-26T14:48:00Z
updated_at: 2026-12-26T17:20:00Z
plan_revision: 1
current_step: 5
total_steps: 5
depends_on: [PLAN-075]
affects: [auto-jade]
supersedes_spec_components:
  - docs/specs/editor-host-capabilities.md
  - docs/specs/editor-safety.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-25-beyond-obsidian-notion-phase3-roadmap.md#plan-076
---

# PLAN-076 · P1 · AutoQuery 文档内嵌实时动态查询块（```` ```autoquery ```` 活视图 + 无代码查询构建器）

## 0. 变更摘要

**auto-jade 牵头。** 交付原生 **AutoQuery 文档内嵌实时动态查询块与无代码查询构建器**，一举超越 Obsidian Dataview（晦涩 DQL/JS 脚本、无可视化构建器、易错）与 Notion 嵌入式链接数据库（云端闭源锁定）：
1. **声明式纯文本查询语言与后端只读求值引擎（`POST /api/autoquery_eval`）**：用户在任意 `.md`/`.ad` 笔记内书写人类可读、Git 友好的 ```` ```autoquery ```` 围栏块（如 `view: table` / `from: projects/` / `where: status=in-progress, tag=#pkm` / `fields: title, status, priority, words, tasks` / `sort: words desc` / `limit: 20`）；后端纯只读扫描规范非符号链接 UTF-8 文档，支持 4 类视图投影（`table` / `list` / `tasks` / `metrics`）、多条件筛选（`tag`、`status`、`priority`、`ext`、`contains`、`has_tasks`、`min_words`、`exclude_path` 及任意自定义 Frontmatter 字段 `key=value`）、确定性排序、分组与指标聚合汇总（文档数、总字数、待办完成率、数值字段 `sum`/`avg`），语法错误返回结构化诊断行而不崩溃，**全程 100% 零写盘**。
2. **文档内嵌活视图零写盘实时渲染**：在只读预览、阅读模式、左右分屏与块级富文本视图中，自动识别非转义 ```` ```autoquery ```` 查询块并就地水合渲染为精致交互式 **AutoQuery 活卡片**（可点击文档标题直达打开、`tasks` 视图支持点击行号跳源、表格支持客户端列排序、`metrics` 视图呈现 4 格 KPI 指标条），原文档源码 **100% 逐字节零改写**，切换工作区/保存后自动实时刷新；语法错误时优雅呈现琥珀色诊断卡片，全量 XSS 转义。
3. **AutoQuery 无代码可视化查询构建器（Ribbon 筛选表图标 / `Ctrl+Shift+X` / 视图菜单 / 命令面板 / 内嵌卡片「编辑查询」）**：左侧提供零代码下拉与筛选芯片（视图类型、目录范围、标签/状态/优先级/关键词、可见列勾选、排序与条数上限）及实时生成的 ```` ```autoquery ```` 源码预览；右侧实时执行 `/api/autoquery_eval` 渲染真实工作区结果预览与 KPI 汇总条；支持一键 `插入查询块到当前文档`（经 CM6 隔离单步事务插入源码，一次 `Ctrl+Z` 完整撤销）与 `复制查询块源码`。

## 1. 目标

把每一篇普通纯文本笔记升级为“实时自更新的动态看板与仪表盘”，既保有 Notion 嵌入式数据库的直观与颜值，又坚持 Markdown/AutoDown 100% 开源纯文本、零锁定、零正文写盘污染。

## 2. 架构方案

| 模块 | 交付责任 |
| --- | --- |
| `src/back/autoquery.at` + `src/back/api.at` | 新增 `POST /api/autoquery_eval`（纯只读解析 `query_text` 或结构化 JSON 查询描述；扫描工作区规范非软链 UTF-8 `.md`/`.ad` 文档，跳过点目录/软链/非 UTF-8；提取 Frontmatter、标签、正文词数、待办 open/done 计数与精确行号、双链出入度；执行 `from`/`where`/`sort`/`limit` 过滤排序与 `metrics` 数值聚合；非法语法返回 `{ ok: false, errors: [...] }` 或清晰错误行且绝不崩溃；严格限制最大扫描文档数与 `limit ∈ [1, 200]` 防 DoS；全程零磁盘写入）。 |
| `src/front/autoquery_panel.at` + `scripts/autoquery-client.ts` + `src/front/{app,editor_store}.at` + `scripts/regen-vue.mjs` | 实现两端能力：① **内嵌查询块水合器**：在只读预览 / 阅读模式 / 分屏 / 块级富文本中检测 ```` ```autoquery ```` 围栏块（DOM `pre > code.language-autoquery` 或等效节点），通过单调 `hydrateSeq` 并发安全求值并就地挂载交互式 Table / List / Tasks / Metrics 卡片（全量 `escapeHtml`、`javascript:` 协议拦截、零源文改动、点击文档或任务行跳转定位）；② **无代码可视化构建器浮层**（Ribbon `.jade-ribbon-autoquery` / `Ctrl+Shift+X` / 视图菜单 / `Ctrl+Shift+P`）：左表单 + 生成代码、右实时求值结果预览、单步 `Ctrl+Z` 插入源码与复制源码；完整浮层互斥、开启同步离焦 `.cm-content` + 聚焦 `.jade-query-shell`、守卫 `Escape` 焦点归还。 |

## 3. 详细设计

### 界面设计图

![PLAN-076 AutoQuery 文档内嵌实时动态查询块与无代码构建器设计图](../attachments/designs/076-autoquery-live-embedded-queries.jpg)

### 核心规格
- **声明式查询 DSL 契约**：每行 `key: value`（忽略空行与 `#` 注释行）：
  - `view`: `table`（默认）| `list` | `tasks` | `metrics`
  - `from`: 工作区相对目录前缀（如 `projects/`，严禁 `..` / 绝对路径）
  - `where`: 逗号或分号分隔条件（支持 `tag=#foo`、`status=done`、`priority=high`、`ext=ad`、`has:tasks`、`min_words=100`、`contains=关键词`、`-path=archive/` 及任意自定义 Frontmatter 键 `owner=alice`、`score>=80`）
  - `fields`: 逗号分隔列清单（默认 `title, status, priority, updated, words`）
  - `sort`: `<field> [asc|desc]`（默认 `updated desc`）
  - `limit`: 整数，强制钳位 `[1, 200]`（默认 `50`）
  - `metric_field`: 可选数值 Frontmatter 字段名，用于计算 `sum` / `avg` / `min` / `max`
- **零写入与防注入红线**：`autoquery_eval` 对工作区与 `<user_data_dir>` 全程 **100% 零磁盘写入**；内嵌渲染绝不执行任何用户脚本（零 `eval` / `new Function` / 原始 HTML 注入），所有 Frontmatter 值、标题、路径、任务文本与错误信息一律经严格 `escapeHtml` 渲染。
- **单步可撤销插入**：构建器点击「插入查询块到当前文档」仅在源码模式且非只读下经 CM6 隔离事务插入完整 ```` ```autoquery\n...\n``` ```` 块，一次 `Ctrl+Z` 完整撤销；预览/只读态弹出明确提示且零改写。

### 规范增量
- SD-01 · `docs/specs/editor-host-capabilities.md` · 新增 §1.31（AutoQuery 文档内嵌实时动态查询块 DSL、4 类活视图与无代码查询构建器）。
- SD-02 · `docs/specs/editor-safety.md` · 新增 §22（AutoQuery 纯只读求值隔离、DSL 边界限制、防脚本注入/XSS 与单步可撤销插入契约）。

## 4. 测试设计（`tests/default-editor/076/`，每案 `wallMs <= 10000 ms`）
- `076-v01-autoquery-backend`：验证 `autoquery_eval` 纯只读求值 4 类视图（`table`/`list`/`tasks`/`metrics`），验证 `from` 目录过滤、`where` 组合条件（`tag`/`status`/`priority`/`has:tasks`/`min_words`/`contains`/自定义数值字段 `score>=80`）、`sort` 升降序、`limit` 钳位 `[1, 200]`、数值 `sum`/`avg` 聚合、跳过点目录/软链/非 UTF-8、拦截 `from: ../etc` 穿越与非法 DSL 语法返回结构化错误且零崩溃、工作区 100% 零写入。
- `076-v02-autoquery-live-vue`：无头 Chromium 验证：① 打开含 ```` ```autoquery ```` 块的笔记并切至预览/阅读模式，自动水合渲染活表格与 KPI 指标卡且点击文档行直达打开目标笔记、源文档零修改零脏标；② 错误语法块渲染琥珀色诊断卡且含恶意 XSS Frontmatter 零执行；③ 通过 `Ctrl+Shift+X` / Ribbon / 命令面板打开无代码查询构建器（验证互斥与 `.cm-content` 失焦接管），调整筛选条件实时刷新右侧预览，点击「插入查询块到当前文档」插入源码后单步 `Ctrl+Z` 完整撤销，`Escape` 归还焦点及明暗双主题截图。

## 5. 执行步骤
- [x] T-01（work · V-01/AC-01）实现 `src/back/autoquery.at` + `src/back/api.at`（声明式 DSL 解析与纯只读多视图求值/聚合引擎；r2 已闭环 `F-04` 行首 `#tag` 保留与 ATX 标题区分）。
- [x] T-02（work · V-02/AC-02）实现 `src/front/autoquery_panel.at` + `scripts/autoquery-client.ts`（预览/阅读/分屏内嵌活视图水合器 + 无代码可视化查询构建器、焦点隔离与互斥；r2 已闭环 `F-01` 外部输入框 `Escape` 守卫、`F-02` 任务跳源视口滚动、`F-03` 光标处选区解析插入与 `B5` 多块并发水合）。
- [x] T-03（work）补齐 `tests/default-editor/076/`、明暗双主题截图与 SD-01/SD-02，补齐 `F-01`–`F-04` 回归断言，确认 `--plan 076` 连续 2 轮全绿及 `--plan 074`/`075` 零回归。
- [x] T-04（review）独立终审并出具 `docs/reviews/PLAN-076-review.md`。
- [x] T-05（merge）fast-forward 合入、归档并清理 `.wt/jade-076`。

## 6. 复审记录
- 2026-12-26 · `stage: new` · PLAN-076 r1 · `outcome: pass` · `next: work`。
- 2026-12-26 · `stage: work` · PLAN-076 r1 · `outcome: execution_done` · `next: review` · T-01..T-03 全部交付并完成验证：`src/back/autoquery.at` + `src/back/api.at`（`POST /api/autoquery_eval` 纯只读声明式 DSL + 结构化 JSON 多视图求值/聚合引擎，严格零写盘），`src/front/{autoquery_panel,app,editor_store,pkm_util}.at`（`app.at` = 9258 行 `< 9500`）+ `scripts/{autoquery-client.ts,regen-vue.mjs}`（内嵌 ```` ```autoquery ```` 活视图水合器 + 无代码可视化查询构建器、焦点隔离与全浮层双向互斥），SD-01（`docs/specs/editor-host-capabilities.md` §1.31）与 SD-02（`docs/specs/editor-safety.md` §22）；`--plan 076` 连续 2 轮 2/2 PASS（Round 1: `076-v01` 72/72 `216 ms`, `076-v02` 29/29 `5906 ms`；Round 2: `076-v01` 72/72 `202 ms`, `076-v02` 29/29 `4048 ms`，均 `<= 10000 ms`），相邻回归 `--plan 075`（82/82 `524 ms` + 35/35 `5338 ms`）与 `--plan 074`（62/62 `278 ms` + 27/27 `4615 ms`）均 2/2 PASS；3 张实景截图（`v02-autoquery-embed-dark.png`、`v01-autoquery-dark.png`、`v01-autoquery-light.png`）已生成并逐张目检通过。
- 2026-12-26 · `stage: review` · PLAN-076 r1 · `reviewed_commit: 21da313` · `outcome: needs_fix` · 独立终审检出 4 条可复现阻断缺陷（`F-01`：`scripts/autoquery-client.ts` `isExternalModalFocused` 漏检外部 `<input>`/`<textarea>`/`<select>`、`cmd_open`/`doc_find_open` 与 `alertdialog`，导致侧栏 `<input>` 按 `Escape` 被劫持误关构建器；`F-02`：`openDocAtLine` 调用不存在的 `bridge.revealOffset` 且未传 `reveal=true`，长文档跳源第 66 行时视口停在 `scrollTop=0`；`F-03`：`insertDslBlockIntoEditor` 未 `JSON.parse` `bridge.getSelection(key)` 返回字符串，导致忽略光标位置始终追加至文末；`F-04`：`src/back/autoquery.at` `aq_extract_line_tags` 无条件剥离行首 `#`，静默丢弃行首行内 `#tag`）；其余核心指标通过（`--plan 076` 连续 2 轮 2/2 PASS、`--plan 075`/`074` 零回归、16/16 浮层互斥、全量 XSS/零写盘与 3 张实机截图通过）；重开 T-01/T-02/T-03，详见 [PLAN-076-review.md](../../reviews/PLAN-076-review.md) · `next: work`。
- 2026-12-26 · `stage: work` · PLAN-076 r2 · `outcome: execution_done` · `next: review` · 定向闭环 T-04 终审全部 4 项阻断缺陷（`F-01`：`scripts/autoquery-client.ts` `isExternalModalFocused(e)` 对齐 `autocite-client.ts` 检测外部 `INPUT`/`TEXTAREA`/`SELECT`/`isContentEditable`、`cmd_open`/`doc_find_open`、`[role="dialog"]`/`[role="alertdialog"]` 及外部浮层，且 `Escape` 忽略修饰键组合；`F-02`：`openDocAtLine` 改用 `bridge.setSelection(key, rng.from, rng.from, true)` + `bridge.revealRange?.(key, rng.from, rng.to)` + `bridge.focus?.(key)` 并等待 CM6 挂载完成；`F-03`：`insertDslBlockIntoEditor` 对 `bridge.getSelection(key)` 字符串执行 `JSON.parse`、校验 `status !== 'unmounted'` 并钳位 `[0, body.length]` 以按当前光标/选区精确插入；`F-04`：`src/back/autoquery.at` `aq_extract_line_tags` 仅跳过合法 CommonMark ATX 标题前缀 `1..=6` 个 `#` 后接空白/EOL，完整提取行首 `#starttag #secondtag`）及 `B5` 多块并发水合（`Promise.all` + 单调 `hydrateSeq`）；重建后端与 Vue（`cmp -s scripts/autoquery-client.ts gen/front/vue/src/autoquery.ts` 零差异，`src/front/app.at` = 9258 行 `< 9500`）；新增 `F-01`–`F-04` 显式回归断言，`--plan 076` 连续 2 轮 2/2 PASS（Run 1: `076-v01` 77/77 `254 ms`, `076-v02` 31/31 `4596 ms`；Run 2: `076-v01` 77/77 `207 ms`, `076-v02` 31/31 `4564 ms`，均 `<= 10000 ms`）。
- 2026-12-26 · `stage: review` · PLAN-076 r1 (Round 2) · `reviewed_commit: 406b191` · `outcome: pass` · 聚焦复审验证 `F-01`、`F-02`、`F-03`、`F-04` 及 `B5` 全部闭环（Round 2 专项对抗探针 **23/23 PASS**，覆盖行首 `#starttag`/`#indentedtag`/CJK/Emoji 标签与 ATX 标题/`#######notheading` 区分且零写盘、Block Rich 5 块并发水合零脏标、第 66 行任务跳源 `.cm-scroller.scrollTop > 0`、`Ctrl+Escape`/`Alt+Escape`/侧栏 `<input>`/命令面板 Escape 守卫、文首 offset 0/文中/选区替换插入及单步 `Ctrl+Z` 恢复、0 `pageerror`）；`--plan 076` 连续 2 轮 2/2 全绿（`076-v01` 77/77 `305/267 ms`、`076-v02` 31/31 `6623/6165 ms`，全案 `<= 10000 ms`），0 条未闭环阻断发现；SD-01/SD-02 冻结一致，勾选 T-04，详见 [PLAN-076-review.md](../../reviews/PLAN-076-review.md) · `next: merge`。
- 2026-12-26 · `stage: merge` · PLAN-076 r1 · `outcome: done` · fast-forward 合入 `auto-jade@main`（`21da313` / `406b191` / `90fc1a7`），归档至 `docs/plans/archived/076-autoquery-live-embedded-queries.md`，已清理 `.wt/jade-076` 与 `plan-076-dev`。
