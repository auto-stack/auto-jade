---
plan_id: PLAN-072
status: done
feature_name: AutoMigrate 本地知识资产迁移、离线静态 HTML 知识站导出与孤儿附件安全清理
author: [codex]
created_at: 2026-12-26T12:35:00Z
updated_at: 2026-12-26T14:00:00Z
plan_revision: 1
current_step: 5
total_steps: 5
depends_on: [PLAN-071]
affects: [auto-jade]
supersedes_spec_components:
  - docs/specs/editor-host-capabilities.md
  - docs/specs/editor-safety.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-25-beyond-obsidian-notion-phase3-roadmap.md#plan-072
---

# PLAN-072 · P1 · AutoMigrate 本地知识资产迁移、离线静态 HTML 知识站导出与孤儿附件安全清理

## 0. 变更摘要

**auto-jade 牵头。** 彻底消除用户从 Notion / Obsidian 迁移入库以及对外发布离线知识站的阻力，交付 **AutoMigrate 本地资产迁移与发布中心**：
1. **Notion / Markdown 目录智能无损导入（`POST /api/migrate_preview` & `/api/migrate_import`）**：自动识别并清理 Notion 导出文件名末尾的 32 位 Hex UUID（如 `架构设计 9a4f3b...md` → `架构设计.ad` / `.md`），将相对 `.md` 链接转为干净 `[[双链]]`（严格跳过代码块与行内代码），先生成逐文件冲突与链接改写预览，提交时经 PLAN-044 排他新建（绝不覆写工作区既有同名文件，并严防导入源为工作区子目录或符号链接）；
2. **零依赖离线静态 HTML 知识站一键导出（`POST /api/export_static_site`）**：免费平替 Obsidian Publish —— 纯只读将工作区导出为离线可双击浏览的完整静态 HTML 站点（含左侧导航树、站内即时全文搜索、已渲染页面、双链互相跳转与每页反链区、亮/暗主题切换、严格防 XSS）；严格校验输出目录绝不落入工作区内部或覆盖源文件；
3. **孤儿附件安全巡检与可逆回收（`GET /api/orphan_assets` & `POST /api/orphan_assets_trash`）**：纯只读扫描 `assets/` 下未被任何 `.md`/`.ad` 引用的图片/附件，列出文件名与占用字节，支持勾选后安全移入 `.auto-jade/trash/` 可逆归档（绝不不可逆硬删，严防路径穿越与软链）。

## 1. 目标

实现“进得来（Notion/Obsidian 一键净迁）、出得去（免费离线静态站）、理得清（孤儿附件可逆归档）”的完整知识资产主权闭环。

## 2. 架构方案

| 模块 | 交付责任 |
| --- | --- |
| `src/back/migrate.at` + `src/back/api.at` | 新增 `POST /api/migrate_preview`（纯读扫描外部目录，清理 Notion 32-hex ID、预览双链改写与工作区同名冲突，零写盘）、`POST /api/migrate_import`（按预览排他创建至工作区目标子目录，跳冲突不覆盖、拒软链/自循环目录）、`POST /api/export_static_site`（纯读工作区生成独立离线静态 HTML 站点至工作区外指定目录，严格拒工作区内部路径/穿越/软链）、`GET /api/orphan_assets`（纯读列出未引用 `assets/` 孤儿附件）与 `POST /api/orphan_assets_trash`（安全移入 `.auto-jade/trash/assets/` 可逆归档）。 |
| `src/front/migrate_panel.at` + `scripts/automigrate-client.ts` + `src/front/{app,editor_store,pkm_util}.at` + `scripts/regen-vue.mjs` | 交付 AutoMigrate 三标签工作台（文件菜单「迁移、导出与清理…」/ `Ctrl+Shift+P`「知识资产迁移与静态站导出」）：Tab 1「Notion / Markdown 导入」（源目录输入、目标子目录、UUID 清理开关、输出格式 `.ad`/`.md`、预览与排他导入）、Tab 2「离线静态站导出」（输出目录、站点标题、主题风格与导出回执）、Tab 3「孤儿附件清理」（扫描列表、总节省空间、勾选安全移入回收站），`Escape` 归还焦点至 `.cm-content`。 |

## 3. 详细设计

### 界面设计图

![PLAN-072 AutoMigrate 资产迁移、离线静态 HTML 知识站导出与孤儿附件清理设计图](../attachments/designs/072-automigrate-import-static-site-assets.jpg)

### 核心规格
- **导入安全红线**：拒绝将工作区自身或其子目录/祖先目录作为导入源防无限递归；跳过软链与非 UTF-8；Notion 32 位 Hex 后缀清理仅匹配末尾 ` <32个十六进制字符>`；落盘一律走 PLAN-044 `mode="create"` 排他创建，工作区已有同名文件一律标冲突并跳过零覆写。
- **静态站导出安全红线**：校验 `out_dir` 必须为绝对路径且**绝不可等于或在当前工作区目录内**（防污染/覆盖源库）；所有渲染页面与搜索索引 JSON 均经严格 HTML/script 逃逸（防 `</script>` 与 `<img onerror>` XSS），且源工作区全程零写盘。
- **孤儿附件可逆回收**：仅扫描工作区 `assets/` 内真实常规文件（拒软链/穿越）；严格比对所有 `.md`/`.ad` 中的相对图片与链接引用（含 URL 百分号解码匹配）；移入 `.auto-jade/trash/assets/<ts>-<name>` 时保证排他不覆盖。

### 规范增量
- SD-01 · `docs/specs/editor-host-capabilities.md` · 新增 §1.27（Notion/Markdown 导入器、离线静态 HTML 站点导出与孤儿附件清理）。
- SD-02 · `docs/specs/editor-safety.md` · 新增 §18（导入自循环/冲突防覆写、静态站输出目录隔离与孤儿附件可逆归档不变式）。

## 4. 测试设计（`tests/default-editor/072/`，每案 `wallMs <= 10000 ms`）
- `072-v01-migrate-export-assets-backend`：验证 Notion 32-hex 文件名清理 + 相对链接转 `[[双链]]`（跳过代码块）+ 已有同名文件冲突拒覆写 + 工作区自递归拒绝；验证离线静态站导出生成可访问 `index.html` + 独立页面 HTML + 反链 + 站内搜索索引 + 拒导出至工作区内部 + XSS 转义 + 工作区零写盘；验证孤儿附件精确识别（保留已引用图片、识别未引用孤儿）并可逆移入 `.auto-jade/trash/assets/`。
- `072-v02-automigrate-hub-vue`：无头 Chromium 验证命令面板/文件菜单打开 AutoMigrate 三标签工作台、执行 Notion 目录预览与排他导入（新文档立刻出现在工作区树并可打开）、执行静态站导出展示输出文件数与路径、执行孤儿附件扫描并勾选安全归档、`Escape` 归还焦点及明暗双主题截图。

## 5. 执行步骤
- [x] T-01（work · V-01/AC-01）实现 `src/back/migrate.at` + `src/back/api.at`（导入预览/排他导入、静态 HTML 站点导出、孤儿附件扫描与回收）。
- [x] T-02（work · V-02/AC-02）实现 `src/front/migrate_panel.at` + `scripts/automigrate-client.ts`（三标签迁移导出清理工作台）。
- [x] T-03（work）补齐 `tests/default-editor/072/`、明暗截图与 SD-01/SD-02，确认 `--plan 072` 与 `--plan 070`/`071` 零回归。
- [x] T-04（review）独立终审并出具 `docs/reviews/PLAN-072-review.md`。
- [x] T-05（merge）fast-forward 合入、归档并清理 `.wt/jade-072`。

## 6. 复审记录
- 2026-12-26 · `stage: new` · PLAN-072 r1 · `outcome: pass` · `next: work`。
- 2026-12-26 · `stage: work` · PLAN-072 r1 · `outcome: execution_done` · `worktree: /home/zpm/autostack/.wt/jade-072/auto-jade` · `branch: plan-072-dev` · `base: ff4e830` · `tasks: T-01..T-03 done` · `app.at: 9577 lines (< 9700)` · 实测：`--plan 072` 连续两次 2/2 PASS（`072-v01` 57/57 in 232 ms / 238 ms，`072-v02` 31/31 in 4384 ms，均 `<= 10000 ms`）、`--plan 071` 2/2 PASS（56/56 + 31/31）、`--plan 070` 2/2 PASS（48/48 + 45/45）；明暗双主题截图已目视核验（`/home/zpm/autostack/plan-artifacts/plan-072/v01-automigrate-dark.png`、`/home/zpm/autostack/plan-artifacts/plan-072/v01-automigrate-light.png`）· `pending: T-04 review, T-05 merge` · `next: review`。
- 2026-12-26 · `stage: review` · PLAN-072 r1 · `review_scope: final` · `outcome: pass` · `reviewed_commit: c3dc8b5` · `findings: 0 blocking (2 non-blocking notes)` · 独立复跑 `--plan 072` 连续 2/2 PASS（`072-v01` 57/57 `231/237 ms`，`072-v02` 31/31 `4568/4468 ms`）、`--plan 071` 2/2 PASS、`--plan 070` 2/2 PASS、独立对抗探针 71/71 PASS（含实时 Playwright `file://index.html` 零 XSS + 离线搜索/导航/反链/明暗切换），明暗截图高保真通过，SD-01/SD-02 冻结一致 · `review: [PLAN-072-review.md](../../reviews/PLAN-072-review.md)` · `pending: T-05 merge` · `next: merge`。
- 2026-12-26 · `stage: merge` · PLAN-072 r1 · `outcome: done` · fast-forward 合入 `auto-jade@main`（`c3dc8b5` / `c217821`），归档至 `docs/plans/archived/072-automigrate-import-static-site-assets.md`，已清理 `.wt/jade-072` 与 `plan-072-dev`。
