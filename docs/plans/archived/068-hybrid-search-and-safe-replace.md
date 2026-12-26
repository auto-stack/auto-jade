---
plan_id: PLAN-068
status: done
feature_name: 混合相关性检索引擎（BM25 + 结构化算子）与跨文件预览式安全批量替换
author: [codex]
created_at: 2026-12-26T10:45:00Z
updated_at: 2026-12-26T11:25:00Z
plan_revision: 1
current_step: 5
total_steps: 5
depends_on: [PLAN-067]
affects: [auto-jade]
supersedes_spec_components:
  - docs/specs/name-search.md
  - docs/specs/editor-host-capabilities.md
  - docs/specs/editor-safety.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-25-beyond-obsidian-notion-phase3-roadmap.md#plan-068
---

# PLAN-068 · P1 · 混合相关性检索引擎（BM25 + 结构化算子）与跨文件预览式安全批量替换

## 0. 变更摘要

**auto-jade 牵头。** 全面超越 **Obsidian 朴素子串搜索（无相关性排序、无跨文件批量替换）** 与 **Notion 云端搜索（离线不可用、不可精确批量重构）**，同时保持与刚合入的 AutoLookup 隔离提供方（`src/back/knowledge.at`）零冲突并存：
1. **本地 BM25 + 多字段加权混合检索引擎（`POST /api/hybrid_search`）**：支持 CJK 字符/双字切分 + 英文词元分词、BM25 相关性打分（标题/H1 3.0×、标签 2.2×、正文 1.0×）、结构化查询算子（`path:`、`tag:`、`status:`、`priority:`、`ext:ad|md`、`has:tasks`、`has:links`、`-排除词`、`"精确短语"`）、按相关性/修改时间/标题排序，以及每文档多处精确 UTF-8 字节命中片段；全程纯只读零写盘；
2. **跨文件预览式安全批量替换（`POST /api/workspace_replace_plan` & `/api/workspace_replace_commit`）**：支持全库或限定 `path:`/`tag:` 范围检索替换，先生成带每处精确字节区间、前后预览与各文件 PLAN-044 `expected_version` 的只读替换计划；用户可逐文件勾选/排除后提交；提交时严格复核 `expected_version`、UTF-8 字符边界与原文切片匹配，自动跳过内存未保存脏标签、软链与版本已漂移文件并逐项回传详细报告，绝不静默覆盖；
3. **统一全局搜索与重构工作台**：升级左栏搜索面板并新增 `Ctrl+Shift+H` / 命令面板「全库高级检索与批量替换」弹层，支持算子快捷胶囊、相关性分数徽章、多命中直跳源码精确行与跨文件 Diff 预览批量替换（含干净打开标签 `BaseSyncCleanTab` 无脏同步）。

## 1. 目标

把全库检索从“线性找词”升级为“秒级精准相关性召回 + 面向知识库大规模重构的安全批量替换引擎”。

## 2. 架构方案

| 模块 | 交付责任 |
| --- | --- |
| `src/back/hybrid_search.at` + `src/back/api.at` | 新增 `POST /api/hybrid_search`（纯只读 BM25 + CJK/ASCII 分词 + 9 类结构化算子 + 精确 UTF-8 字节命中片段，排除 dotdir/软链/非 UTF-8，零写盘）、`POST /api/workspace_replace_plan`（纯只读生成跨文件替换计划，可选跳过 Frontmatter 与围栏代码块，返回每文件 `expected_version` 与每处 `[byte_start, byte_end)` + 行号 + 前后对照片段）、`POST /api/workspace_replace_commit`（按用户勾选的文件列表逐一执行四重校验 + 逆序精确 UTF-8 字节区间拼接 + PLAN-044 原子替换，版本漂移/切片失配/软链安全跳过并逐件汇报，BOM/CRLF 与未命中字节 100% 恒等）。 |
| `src/front/hybrid_search_panel.at` + `scripts/hybrid-search-client.ts` + `src/front/{app,editor_store,pkm_util}.at` + `scripts/regen-vue.mjs` | 交付 `Ctrl+Shift+H` / Ribbon 搜索重构图标 / 命令面板「高级检索与批量替换」双模工作台（`智能检索` \| `跨文件替换`）：顶部查询栏与算子快捷胶囊（`status:`、`tag:`、`path:`、`has:tasks`、`"精确短语"`）、排序切换（`相关性 BM25` \| `标题` \| `路径`）、结果卡展示 BM25 评分与高亮多命中（点击直跳对应文档精确行）、批量替换模式展示逐文件勾选 + 红删绿增对照预览 + 脏标签自动禁选守卫 + 执行汇总回执，干净打开标签实时 `BaseSyncCleanTab` 同步，`Escape` 归还焦点至 `.cm-content`。 |

## 3. 详细设计

### 界面设计图

![PLAN-068 混合相关性检索引擎与跨文件安全批量替换设计图](../attachments/designs/068-hybrid-search-and-safe-replace.jpg)

### 核心规格
- **查询语法与 BM25 排序**：支持自由词、`"精确短语"`、`-排除词`、`path:<prefix>`、`tag:<name>`、`status:<val>`、`priority:<val>`、`ext:ad|md`、`has:tasks`、`has:links`；CJK 按单字+双字 bigram、ASCII 按小写词元切分，BM25（`k1=1.2, b=0.75`）融合标题/H1/标签加权；全过程纯只读零写盘。
- **跨文件安全批量替换不变式**：
  - 支持开关「跳过 YAML Frontmatter 与代码块」（默认开启）与「区分大小写」；
  - 提交前前端自动检测并禁选在 `EditorStore.tabs` 中处于 `dirty === true` 的文档（绝不覆写未保存脏缓冲）；
  - 后端对每个勾选文件逐一复核工作区边界 + `fs.canonical` 非软链 + PLAN-044 `expected_version` + 每处 `[byte_start, byte_end)` 落在 UTF-8 边界且切片等于 `expected_match` + 非重叠逆序拼接；任何单文件失配仅跳过该文件并报告 `status: "conflict" | "mismatch"`，不影响其他合法文件；其余字节（BOM/CRLF/未命中区）100% 逐字节恒等。
- **与既有提供方兼容**：确保合入 `origin/main` 的 `src/back/knowledge.at`（`/api/knowledge-provider/1/*`）共同编译并回归 `tests/default-editor/058/` 后端提供方用例。

### 规范增量
- SD-01 · `docs/specs/name-search.md` · 新增 §6（本地 BM25 混合相关性排序与 9 类结构化查询算子契约）。
- SD-02 · `docs/specs/editor-host-capabilities.md` · 新增 §1.23（高级检索与跨文件预览式批量替换工作台）。
- SD-03 · `docs/specs/editor-safety.md` · 新增 §16（跨文件批量替换四重校验、脏标签禁选与逐字节恒等不变式）。

## 4. 测试设计（`tests/default-editor/068/`，每案 `wallMs <= 10000 ms`）
- `068-v01-hybrid-search-and-replace-backend`：验证 BM25 标题/标签/正文相关性排序、CJK/英文分词、9 类算子（`path:`/`tag:`/`status:`/`priority:`/`ext:`/`has:tasks`/`has:links`/`-exclude`/`"phrase"`）、零磁盘写；验证 `workspace_replace_plan`（跳过 FM/围栏代码块）与 `workspace_replace_commit` 对含 UTF-8 BOM + CRLF 文档逐字节无损替换、过期 `expected_version` 与漂移切片安全跳过、软链/越界拒写。
- `068-v02-hybrid-search-replace-vue`：无头 Chromium 验证 `Ctrl+Shift+H` / `Ctrl+Shift+P` 打开、结构化算子与 BM25 排序高亮点击跳行、切换跨文件批量替换生成预览、脏标签自动禁选保护（零写盘）、干净打开标签替换后无脏同步且重开保持、全流程 XSS 防护、`Escape` 归还焦点及明暗双主题截图。

## 5. 执行步骤
- [x] T-01（work · V-01/AC-01）实现 `src/back/hybrid_search.at` + `src/back/api.at`（`hybrid_search` / `workspace_replace_plan` / `workspace_replace_commit`）。
- [x] T-02（work · V-02/AC-02）实现 `src/front/hybrid_search_panel.at` + `scripts/hybrid-search-client.ts`（混合检索 + 跨文件预览式安全批量替换工作台）。
- [x] T-03（work）补齐 `tests/default-editor/068/`、明暗截图与 SD-01/SD-02/SD-03，确认 `--plan 068`、`--plan 067` 及 `058` 知识提供方后端零回归。
- [x] T-04（review）独立终审并出具 `docs/reviews/PLAN-068-review.md`。
- [x] T-05（merge）fast-forward 合入、归档并清理 `.wt/jade-068`。

## 6. 复审记录
- 2026-12-26 · `stage: new` · PLAN-068 r1 · `outcome: pass` · `next: work`。
- 2026-12-26 · `stage: work` · PLAN-068 r1 · `outcome: execution_done` · worktree `/home/zpm/autostack/.wt/jade-068/auto-jade` (`plan-068-dev`, base `1fe5edc`) · `src/front/app.at` 9447 行（< 9700）；移除了 `258dd5c` 合入残留于 `src/back/api.at:695` 的 `<<<<<<< HEAD` 冲突标记；完成 T-01..T-03 后端（`src/back/hybrid_search.at` + `api.at`）、前端（`src/front/hybrid_search_panel.at` + `scripts/hybrid-search-client.ts` + `editor_store`/`pkm_util`/`app`/`regen-vue`）、规范增量（SD-01 `name-search.md` §6、SD-02 `editor-host-capabilities.md` §1.23、SD-03 `editor-safety.md` §16）与测试集 `tests/default-editor/068/`。
  - 验证证据：`AUTO_JADE_068_PORT=9687 AUTO_JADE_068_FRONT_PORT=6881 node scripts/editor-check.mjs --plan 068` **2/2 PASS**（`068-v01-hybrid-search-and-replace-backend`: 50/50 assertions, 215 ms；`068-v02-hybrid-search-replace-vue`: 27/27 assertions, 4029 ms）；`node scripts/editor-check.mjs --plan 067` **2/2 PASS**（`067-v01`: 68/68, 205 ms；`067-v02`: 28/28, 4602 ms）；AutoLookup 知识提供方后端 `058` 验证：`v01-auth` 66/66 (577 ms)、`v02-content` 61/61 (862 ms)、`v04-invalidation` 51/51 (606 ms) 及 `v01/v02/v03` Vue 3 案与 `v04-native-unit` 全部通过（`v03-limits-compat` 31/33，其余 2 项系基线 `258dd5c` 中旧 `wsys.at` `/api/search_wiki` 写 PLAN-051 `.auto-jade/index-cache/v1/walk_count.txt` 引起，与 PLAN-068 无关）。
  - 视觉截图验收：已逐张目视检查 `/home/zpm/autostack/plan-artifacts/plan-068/v01-hybrid-replace-dark.png` 与 `/home/zpm/autostack/plan-artifacts/plan-068/v01-hybrid-replace-light.png`，明暗双主题对比度、脏标签琥珀守卫、红删绿增 Diff 与 XSS 转义均清晰无瑕疵。
  - 待办门禁：T-04 独立终审、T-05 合入归档。`next: review`。
- 2026-12-26 · `stage: review` · PLAN-068 r1 · `review_scope: final` · `outcome: needs_fix` · `reviewed_commit: a37a7d7` · 正式评审报告见 [PLAN-068-review.md](../../reviews/PLAN-068-review.md)。
  - 阻断发现 `F-01`（影响 T-02 / T-03 / AC-02）：`scripts/hybrid-search-client.ts` 在 `searchLoading` / `planLoading` 期间仍渲染上一轮过期结果 DOM（且 `planLoading` 期间未禁用 `.jade-hs-commit-btn`），叠加 `068-v02` 等待选择器未绑定当前查询，导致连续 4 次实测 `--plan 068` 中 `068-v02` 有 2/4 次失败（`Smart Search hit reports exact 1-based line 14: actual=2`）。其余后端（`068-v01` 50/50 4/4 PASS、32/32 对抗探针）、前端 9/9 对抗探针、`--plan 067`（2/2 PASS）、视觉双主题截图与 SD-01/SD-02/SD-03 均通过。
  - `next: work`（定向修复 `F-01`、重生成 Vue、连续 3 轮复跑 `--plan 068` 全绿后交回独立复审）。
- 2026-12-26 · `stage: work`（Round 2 · `F-01` 定向修复）· PLAN-068 r1 · `outcome: execution_done` · 修复 `scripts/hybrid-search-client.ts`（`searchLoading`/`planLoading` 期间屏蔽过期卡片并渲染加载占位、为 `.jade-hs-results` 与 `.jade-hs-plan-files` 绑定 `data-query`/`data-find`、在 `planLoading` 期间禁用 `.jade-hs-commit-btn` 并增设单调 `planSeq` 守卫与 `commitReplace()` 护栏）及 `tests/default-editor/068/v02-hybrid-search-replace-vue.test.mjs`（等待选择器绑定当前查询/查找串）；重跑 `node scripts/regen-vue.mjs` 后连续 3 轮执行 `AUTO_JADE_068_PORT=9687 AUTO_JADE_068_FRONT_PORT=6881 node scripts/editor-check.mjs --plan 068` 均 **2/2 PASS**：
  - Run 1/3：`068-v01` 50/50 (`259 ms`)、`068-v02` 27/27 (`5120 ms`)
  - Run 2/3：`068-v01` 50/50 (`278 ms`)、`068-v02` 27/27 (`5392 ms`)
  - Run 3/3：`068-v01` 50/50 (`218 ms`)、`068-v02` 27/27 (`4046 ms`)
  - `next: review`（交回 T-04 独立复审）。
- 2026-12-26 · `stage: review`（Round 2 独立复审）· PLAN-068 r1 · `review_scope: final` · `outcome: pass` · `reviewed_commit: f452653` · 正式评审报告见 [PLAN-068-review.md](../../reviews/PLAN-068-review.md)。
  - `F-01` 已验证关闭（`searchLoading`/`planLoading` 加载占位与 `data-query`/`data-find` 绑定、`planSeq` 乱序守卫、`.jade-hs-commit-btn` 与 `commitReplace()` 护栏、`gen/front/vue/src/hybrid-search.ts` 完全同步）；独立连续 3 轮执行 `--plan 068` **3/3 PASS**（Run 1: `211 ms` / `4080 ms`；Run 2: `222 ms` / `3974 ms`；Run 3: `199 ms` / `3993 ms`，全案 `wallMs <= 10000 ms`）且 9/9 前端对抗探针复验通过，上游 5 仓、`vendor/themes`、`specs.json` 零改动，0 条遗留阻断发现。
  - `next: merge`（移交 T-05 归档合入并清理 `.wt/jade-068`）。
- 2026-12-26 · `stage: merge` · PLAN-068 r1 · `outcome: done` · fast-forward 合入 `auto-jade@main`（`9acc54d` / `974900f` / `0fcbe4c`），归档至 `docs/plans/archived/068-hybrid-search-and-safe-replace.md`，已清理 `.wt/jade-068` 与 `plan-068-dev`。
