---
plan_id: PLAN-063
status: done
feature_name: AutoBase 本地可编辑多维数据库视图（表格 / 看板 / 画廊）
author: [codex]
created_at: 2026-12-25T22:25:00Z
updated_at: 2026-12-25T23:25:00Z
plan_revision: 1
current_step: 5
total_steps: 5
depends_on: [PLAN-062]
affects: [auto-jade]
supersedes_spec_components:
  - docs/specs/editor-host-capabilities.md
  - docs/specs/editor-safety.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-25-beyond-obsidian-notion-phase3-roadmap.md#plan-063
---

# PLAN-063 · P1 · AutoBase 本地可编辑多维数据库视图（表格 / 看板 / 画廊）

## 0. 变更摘要

**auto-jade 牵头。** 交付 **AutoBase** —— 直接构建在本地纯文本 `.md`/`.ad` 文档之上的可编辑多维数据库视图，同时超越 **Notion 数据库（无云锁死）** 与 **Obsidian Dataview（不再只读、无需写查询代码）**：
1. **三种视图一键切换**：**表格视图（Table）**、**拖拽看板视图（Kanban）** 与 **画廊卡片视图（Gallery）**；
2. **原地编辑 & 拖拽换列 → 无损写回 Frontmatter**：在表格修改 `status` / `priority` / `title` / `tags` 或在看板把卡片从「待办」拖到「进行中」/「已完成」，严格通过 PLAN-044 `write_source_versioned` 仅改写对应文档的 `[0, fmEnd)` YAML Frontmatter，**正文（含 BOM、CRLF、代码块、双链、尾行）100% 逐字节恒等**；
3. **多条件筛选、排序、看板内新建文档与独立视图配置持久化**：按目录、状态、标签与关键字筛选，按字段升降序排序，支持在任意看板列一键「+ 新建卡片」生成带对应 `status` 的 `.ad`/`.md` 文档，视图配置独立存 `<user_data_dir>/base-views.json`（零文档目录污染）。

## 1. 目标

让普通本地 Markdown/AutoDown 文件夹瞬间具备 Notion 级项目管理与知识整理能力，同时每个单元格改动都对应干净可 Git 追踪的纯文本 YAML Frontmatter。

## 2. 架构方案

| 模块 | 交付责任 |
| --- | --- |
| `src/back/base.at` + `src/back/api.at` | 新增 `GET /api/base_query`（扫描工作区 `.md`/`.ad` 集合提取路径、格式、字节数、磁盘版本 `expected_version`、YAML Frontmatter 字段 `title`/`status`/`priority`/`tags`/`aliases`/`updated`/自定义字段及首段摘要，纯只读零写盘）、`POST /api/base_patch_prop`（带 `expected_version` 校验，复用 PLAN-044 原子保存仅改写 `[0, fmEnd)` YAML Frontmatter 块，保留原 CRLF/BOM 与正文逐字节恒等；版本冲突拒绝写盘！）、`GET/POST /api/base_views_{get,set}`（独立 `<user_data_dir>/base-views.json` 视图偏好读写与损坏回退默认）。 |
| `src/front/base_panel.at` + `src/front/app.at` + `src/front/editor_store.at` + `scripts/regen-vue.mjs` | 交付 AutoBase 全功能主区视图（Ribbon「数据库」图标、`Ctrl+Shift+K`、`Ctrl+Shift+P` 打开）：顶部视图切换条（`表格` | `看板` | `画廊`）、筛选条（目录前缀、状态、标签、搜索、排序字段/方向）、表格原地单元格编辑、看板 HTML5 拖拽换列与「+ 新建卡片」、画廊视觉卡片、点击任意记录打开对应文档，若该文档在内存已打开则同步刷新标签缓冲与版本不串脏。 |

## 3. 详细设计

### 界面设计图

![PLAN-063 AutoBase 本地可编辑多维数据库视图（表格、看板拖拽与画廊）设计图](../attachments/designs/063-autobase-editable-views.jpg)

### 核心规格
- **表格视图（`.jade-base-table`）**：列含 `标题`、`状态（彩色胶囊下拉）`、`优先级（P0/P1/P2/无）`、`标签（胶囊增删）`、`目录`、`格式`、`操作（打开）`；点击列头切换升/降序；修改任意单元格即时调用 `/api/base_patch_prop`（带 `expected_version`）并显示轻提示，失败或冲突保留原值并报冲突。
- **看板视图（`.jade-base-kanban`）**：默认按 `status` 分组列（`待办`、`进行中`、`已完成`、`未分类`，自动收纳文档中出现的其他自定义状态）；支持拖拽卡片跨列或点击卡片快捷状态切换，落地即原子更新对应文件 Frontmatter；每列底部提供 `+ 新建文档`，排他创建新文件并预填该列 `status` 与筛选标签。
- **画廊视图（`.jade-base-gallery`）**：响应式卡片网格，展示标题、状态/优先级胶囊、前两行正文摘要、标签与路径，点击打开。
- **逐字节无损与并发安全红线**：若目标文档在 AutoJade 存在未保存脏修改，AutoBase 写回前拒绝覆写脏缓冲并提示先保存（或同步在内存提交后再保存），磁盘侧一律经 PLAN-044 `expected_version` 校验，确保正文与 BOM/CRLF 100% 逐字节恒等。

### 规范增量
- SD-01 · `docs/specs/editor-host-capabilities.md` · 新增 §1.18（AutoBase 本地多维数据库表格/看板/画廊视图与独立视图持久化）。
- SD-02 · `docs/specs/editor-safety.md` · 新增 §12（AutoBase 属性写回的 `[0, fmEnd)` 字节不变式、脏缓冲防覆写与 PLAN-044 并发冲突拒绝）。

## 4. 测试设计（`tests/default-editor/063/`，每案 `wallMs <= 10000 ms`）
- `063-v01-base-backend-lossless-patch`：验证 `/api/base_query` 提取、`/api/base_patch_prop` 对含 **UTF-8 BOM + CRLF + 注释 + 双链 + 代码块 + 末尾多空行** 的 `.md`/`.ad` 改写 `status`/`priority`/`tags`/`title` 后正文 100% 逐字节恒等、无 frontmatter 文档安全前插 YAML、过期 `expected_version` 严格拒绝（零写盘），及 `base_views` 损坏回退。
- `063-v02-table-kanban-gallery-vue`：无头 Chromium 验证表格排序/筛选/原地编辑状态与标签、看板拖拽跨列更新磁盘并重开保持、看板内 `+ 新建文档`、画廊视图切换点击打开、脏标签防覆写提示，以及明暗双主题截图。

## 5. 执行步骤
- [x] T-01（work · V-01/AC-01）实现 `src/back/base.at` 与 `/api/base_{query,patch_prop,views_get,views_set}`（逐字节无损 Frontmatter 补丁 + 044 版本门）。
- [x] T-02（work · V-02/AC-02）实现 `src/front/base_panel.at` 与表格/看板拖拽/画廊前端视图、筛选排序与新建记录，接入 Ribbon 与 `Ctrl+Shift+P`。
- [x] T-03（work）补齐 `tests/default-editor/063/`、明暗截图与 SD-01/SD-02，确认 `--plan 063` 与 `--plan 061`/`062` 零回归。
- [x] T-04（review）独立终审并出具 `docs/reviews/PLAN-063-review.md`。
- [x] T-05（merge）fast-forward 合入、归档并清理 `.wt/jade-063`。

## 6. 复审记录
- 2026-12-25 · `stage: new` · PLAN-063 r1 · `outcome: pass` · `next: work`。
- 2026-12-25 · `stage: work` · PLAN-063 r1 · `outcome: execution_done` · `next: review`
  - **工作树与分支**：`/home/zpm/autostack/.wt/jade-063/auto-jade`，分支 `plan-063-dev`，基线 `7f79d59`（上游 `auto-ui`/`auto-down`/`auto-lang` 零修改，`vendor/themes` 与 `specs.json` 零修改）。
  - **完成任务**：T-01（`src/back/base.at` + `src/back/api.at`）、T-02（`src/front/base_panel.at` + `src/front/editor_store.at` + `src/front/pkm_util.at` + `src/front/app.at` [9630 行 < 9700] + `scripts/autobase-client.ts` + `scripts/regen-vue.mjs`）、T-03（`docs/specs/editor-host-capabilities.md` §1.18、`docs/specs/editor-safety.md` §12、`tests/default-editor/063/` 2 案与 4 张明暗视觉截图）。
  - **构建验证**：
    - `pnpm --filter @autodown/engine build`（`@autodown/engine` dist 新鲜度通过）
    - `cargo build -p auto-ui-tools --bin auto-ui-tool`（通过）
    - `AUTO_UI_TOOL_BIN=.../target/debug/auto-ui-tool node tests/default-editor/043/tools/prepare-backend.mjs`（通过，后端编译并应答 `http://127.0.0.1:9438`）
    - `AUTO_UI_TOOL_BIN=.../target/debug/auto-ui-tool node scripts/regen-vue.mjs`（通过，`vite build` 绿）
  - **测试实测（全部 `wallMs <= 10000 ms`）**：
    - `AUTO_JADE_063_PORT=9637 AUTO_JADE_063_FRONT_PORT=6381 node scripts/editor-check.mjs --plan 063`：2/2 PASS
      - `063-v01-base-backend-lossless-patch`：60/60 断言，`wallMs = 248 ms`
      - `063-v02-table-kanban-gallery-vue`：28/28 断言，`wallMs = 5728 ms`
    - `node scripts/editor-check.mjs --plan 062`：2/2 PASS（`062-v01` 36/36 `4484 ms`、`062-v02` 25/25 `4381 ms`）
    - `node scripts/editor-check.mjs --plan 061`：3/3 PASS（`061-v01` 63/63 `605 ms`、`061-v02` 21/21 `6596 ms`、`061-v03` 35/35 `3096 ms`）
  - **视觉截图验收（逐张检视并通过）**：
    - `/home/zpm/autostack/plan-artifacts/plan-063/v01-base-table-dark.png`
    - `/home/zpm/autostack/plan-artifacts/plan-063/v02-base-kanban-dark.png`
    - `/home/zpm/autostack/plan-artifacts/plan-063/v02-base-kanban-light.png`
    - `/home/zpm/autostack/plan-artifacts/plan-063/v03-base-gallery-dark.png`
  - **待门控**：T-04 独立终审（review）与 T-05 fast-forward 合入归档（merge）。
- 2026-12-25 · `stage: review` · `review_scope: final` · PLAN-063 r1 · `outcome: pass` · `reviewed_commit: 1126016`（基线 `7f79d59`）· `next: merge`
  - 独立复跑 `--plan 063` 2/2 PASS（88/88 断言：`277 ms` / `5853 ms` ≤ `10000 ms`）、`--plan 062` 2/2 PASS（61/61）、`--plan 061` 3/3 PASS（119/119），独立对抗探针 26/26 PASS；目视核验 4 张 Dark/Light 截图达标；上游 5 仓、`vendor/themes` 与 legacy `specs.json` 零修改；冻结 `SD-01`（`docs/specs/editor-host-capabilities.md` §1.18）与 `SD-02`（`docs/specs/editor-safety.md` §12）；0 条阻断发现（3 条非阻断观察）。详见 [PLAN-063-review.md](../../reviews/PLAN-063-review.md)。
- 2026-12-25 · `stage: merge` · PLAN-063 r1 · `outcome: done` · fast-forward 合入 `auto-jade@main`（`1126016` / `0b3c5ce`），归档至 `docs/plans/archived/063-autobase-editable-views.md`，已清理 `.wt/jade-063` 与 `plan-063-dev`。
