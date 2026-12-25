---
plan_id: PLAN-064
status: done
feature_name: 实时块级转嵌（![[...]]）、智能模板引擎与书签系统
author: [codex]
created_at: 2026-12-25T22:25:00Z
updated_at: 2026-12-25T23:55:00Z
plan_revision: 1
current_step: 5
total_steps: 5
depends_on: [PLAN-063]
affects: [auto-jade]
supersedes_spec_components:
  - docs/specs/editor-host-capabilities.md
  - docs/specs/wiki-link-navigation.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-25-beyond-obsidian-notion-phase3-roadmap.md#plan-064
---

# PLAN-064 · P1 · 实时块级转嵌（`![[...]]`）、智能模板引擎与书签系统

## 0. 变更摘要

**auto-jade 牵头。** 融合 **Notion 同步块（Synced Blocks）** 与 **Obsidian 转嵌/模板/书签** 体验，全部运行在本地纯文本 `.md`/`.ad` 之上：
1. **实时块级转嵌（`![[Target]]` / `![[Target#Heading]]` / `![[Target#^block]]`）**：在阅读/预览与块级富文本模式下将嵌入引用实时渲染为精致带来源标与一键跳源 `↗` 的只读转嵌卡片；当目标文档已打开且处于未保存编辑态时，优先读取内存脏缓冲实现**类 Notion 同步块实时联动**；内置环路检测（`A → B → A`）防止无限递归，源文档绝不因转嵌被改写；
2. **智能模板引擎（`templates/` + 动态变量 + 今日笔记自动套用）**：支持工作区 `templates/` 目录与内置常用模板（会议纪要、架构 RFC、每日复盘），展开 `{{date}}`、`{{time}}`、`{{title}}`、`{{folder}}` 动态变量；接入 `Ctrl+Shift+P`「插入模板…」「从模板新建文档…」及今日笔记自动套用 `templates/daily.{ad,md}`，插入正文作为单笔可撤销事务；
3. **独立书签系统（Bookmarks）**：左栏新增「书签」入口，支持一键收藏/取消收藏当前文档或具体章节锚点（`doc#heading`），点击即开页并精准定位，数据独立存 `<user_data_dir>/bookmarks.json`（损坏回退默认，零文档与工作区污染）。

## 1. 目标

实现“一次编写、处处实时引用”、“重复结构一键套模板”和“高频文档/章节零延迟直达”，完成 AutoJade 面向重度知识工作者的全链路闭环。

## 2. 架构方案

| 模块 | 交付责任 |
| --- | --- |
| `src/back/templates_bookmarks.at` + `src/back/api.at` | 新增 `GET /api/templates_list`（纯读扫描 `templates/` + 返回内置模板清单）、`POST /api/template_render`（服务端/纯函数展开 `{{date}}`/`{{time}}`/`{{title}}`/`{{folder}}`，零写盘）、`GET/POST /api/bookmarks_{get,set}`（独立 `<user_data_dir>/bookmarks.json` 读写与损坏回退）。 |
| `src/front/app.at` + `src/front/editor_store.at` + `scripts/regen-vue.mjs` | 落地阅读/块级富文本态 `![[...]]` 实时转嵌解析与渲染卡片（`.jade-transclusion-card`，含深度上限与环路检测、优先读内存脏标签与点击 `↗` 跳源）、模板选择弹层（`.jade-template-modal`，支持插入当前光标单步撤销或排他新建文档）、今日笔记自动消费 `templates/daily.{ad,md}`，以及左栏书签面板与工具栏收藏星标按钮。 |

## 3. 详细设计

### 界面设计图

![PLAN-064 实时块级转嵌、智能模板引擎与书签收藏夹设计图](../attachments/designs/064-transclusion-templates-bookmarks.jpg)

### 核心规格
- **转嵌解析与环路防护**：识别独立行与行内 `![[Target]]`、`![[Target#Heading]]`、`![[Target#^block]]`；按目标文档标题节（至下一个同级或更高级标题）或块锚点精确切片；若检测到循环嵌入链（如 `A → B → A`）或超过最大深度（`depth <= 3`），渲染清晰琥珀色「检测到循环转嵌」提示卡，绝不卡死；目标缺失时显示「目标文档/锚点不存在」占位卡。
- **模板变量与单步撤销**：支持 `{{date}}`（`YYYY-MM-DD`）、`{{time}}`（`HH:mm`）、`{{title}}`、`{{folder}}`；在编辑区插入模板经 CM6 隔离事务执行，**一次 `Ctrl+Z` 整体撤销**；从模板新建文档经 PLAN-044/046 排他创建，不覆盖已有同名文件。
- **书签隔离存储**：收藏/取消收藏仅写 `<user_data_dir>/bookmarks.json`，损坏或截断 JSON 安全回退空数组并给出轻诊断，绝不改写任何文档或草稿。

### 规范增量
- SD-01 · `docs/specs/wiki-link-navigation.md` · 新增 §10（`![[...]]` 实时转嵌切片、内存脏同步与环路防护契约）。
- SD-02 · `docs/specs/editor-host-capabilities.md` · 新增 §1.19（智能模板引擎、今日笔记模板与独立书签系统）。

## 4. 测试设计（`tests/default-editor/064/`，每案 `wallMs <= 10000 ms`）
- `064-v01-templates-bookmarks-backend`：验证 `templates_list`、`template_render` 变量替换、`bookmarks_{get,set}` 持久化与损坏 JSON 安全回退、零文档写入。
- `064-v02-transclusion-templates-bookmarks-vue`：无头 Chromium 验证 `![[Target#Heading]]` 与 `![[Target#^block]]` 实时转嵌、分屏编辑目标页内存脏同步联动、循环转嵌 `A→B→A` 安全阻断、点击 `↗` 跳源；验证 `Ctrl+Shift+P` 插入模板单步 `Ctrl+Z` 撤销、从模板排他新建文档；验证收藏/跳转/取消书签重启持久化及明暗截图。

## 5. 执行步骤
- [x] T-01（work · V-01/AC-01）实现 `src/back/templates_bookmarks.at` 与 `/api/templates_list`、`/api/template_render`、`/api/bookmarks_{get,set}`，接入今日笔记模板。（Round 2 已修复 F-01：单遍无二次展开 `tb_expand_vars`）
- [x] T-02（work · V-02/AC-02）实现实时 `![[...]]` 转嵌渲染卡片（含脏同步与环路检测）、模板选择弹层与左栏书签收藏夹。（Round 2 已修复 F-02/F-03：`![[Target|Alias]]` / `![[Target#Heading|Alias]]` 别名转嵌与嵌套行内代码屏蔽）
- [x] T-03（work）补齐 `tests/default-editor/064/`、明暗截图与 SD-01/SD-02，确认 `--plan 064` 与前序零回归。（Round 2 已增补 F-01/F-02/F-03 回归断言与环路卡完整入镜截图）
- [x] T-04（review）独立终审并出具 `docs/reviews/PLAN-064-review.md`。
- [x] T-05（merge）fast-forward 合入、归档并清理 `.wt/jade-064`。

## 6. 复审记录
- 2026-12-25 · `stage: new` · PLAN-064 r1 · `outcome: pass` · `next: work`。
- 2026-12-25 · `stage: work` · PLAN-064 r1 · `outcome: execution_done` · worktree `/home/zpm/autostack/.wt/jade-064/auto-jade` (`plan-064-dev`, base `4b0e72b`, `app.at` 9672 行) · T-01..T-03 / SD-01..SD-02 完成：
  - 构建：`@autodown/engine` `pnpm build`、`auto-ui-tool` debug build、`prepare-backend.mjs`（生成 Rust 后端）与 `scripts/regen-vue.mjs`（`vue-tsc` 0 错 + `vite build` 绿）均通过；上游兄弟仓、`vendor/themes` 与 `specs.json` 零修改。
  - 验证：`AUTO_JADE_064_PORT=9647 AUTO_JADE_064_FRONT_PORT=6481 node scripts/editor-check.mjs --plan 064` 2/2 PASS（`064-v01-templates-bookmarks-backend` 42/42 断言 `175 ms`；`064-v02-transclusion-templates-bookmarks-vue` 33/33 断言 `5694 ms`，全案 `wallMs <= 10000 ms`）；前序回归 `node scripts/editor-check.mjs --plan 063` 2/2 PASS（88/88 断言：`250 ms` / `5624 ms`）、`node scripts/editor-check.mjs --plan 062` 2/2 PASS（61/61 断言：`4246 ms` / `4055 ms`）。
  - 视觉截图验收（已人工逐张核验明暗对比度、布局与环路卡）：`/home/zpm/autostack/plan-artifacts/plan-064/{v01-transclusion-and-bookmarks-dark.png,v02-template-modal-dark.png,v02-template-modal-light.png}`。
  - 待后续门控：T-04（review）与 T-05（merge）。
- 2026-12-25 · `stage: review` · `review_scope: final` · PLAN-064 r1 · `outcome: needs_fix` · `reviewed_commit: 5721abc` · 复跑 `--plan 064` 2/2 PASS（75/75：`183 ms` / `5425 ms`）、`--plan 063` 2/2 PASS、`--plan 062` 2/2 PASS；独立对抗探针 18/24 PASS 检出 3 项阻断发现（F-01 `tb_expand_vars` 二次展开、F-02 `![[Target|Alias]]` 别名转嵌缺失、F-03 嵌套转嵌未屏蔽行内代码）→ 重开 T-01/T-02/T-03，详见 [PLAN-064-review.md](../../reviews/PLAN-064-review.md) · `next: work`。
- 2026-12-25 · `stage: work`（Round 2 fix）· PLAN-064 r1 · `outcome: execution_done` · worktree `/home/zpm/autostack/.wt/jade-064/auto-jade` (`plan-064-dev`) · 全部闭环 3 项阻断发现与 1 项视觉打磨：
  - F-01：`src/back/templates_bookmarks.at::tb_expand_vars` 改为从左到右单遍 `{{...}}` 扫描替换（绝不回扫已替换值），并在 `064-v01` 增补 `Literal {{folder}}`、`Hi {{ title }}` 与 `date_override="{{title}}"` 回归断言；
  - F-02：`scripts/transclusion-templates-client.ts::parseTransclusionRaw` 拆分 `|Alias` 并在 `.autodown-wikilink-label` 提取中优先使用 `data-wikilink-title`，在 `064-v02` 增补 `![[核心规范|规范别名]]` 与 `![[核心规范#数据安全基线|安全别名]]` 回归断言；
  - F-03：`renderMarkdownWithNestedTransclusions` 与 `renderInlineMarkdown` 新增 `maskInlineCodeSpans`（兼容单/多反引号），彻底屏蔽嵌套文档行内代码 `` `![[...]]` ``，并在 `064-v02` 增补嵌套行内代码零展开断言；微调 `v01-transclusion-and-bookmarks-dark.png` 滚距使环路卡双行文案完整入镜并已目视复核；
  - 重建与验证：`prepare-backend.mjs` + `scripts/regen-vue.mjs` 均绿；`AUTO_JADE_064_PORT=9647 AUTO_JADE_064_FRONT_PORT=6481 node scripts/editor-check.mjs --plan 064` **2/2 PASS（82/82 断言：`064-v01` 45/45 `184 ms`、`064-v02` 37/37 `5687 ms`，全案 `wallMs <= 10000 ms`）**；`node scripts/editor-check.mjs --plan 063` **2/2 PASS（88/88 断言：`258 ms` / `5554 ms`）**；`next: review`。
- 2026-12-25 · `stage: review`（Round 2）· `review_scope: final` · PLAN-064 r1 · `outcome: pass` · `reviewed_commit: adb6e6f` · F-01/F-02/F-03 全部闭环；独立复跑 `--plan 064` **2/2 PASS（82/82：`189 ms` / `5628 ms`）**、`--plan 063` **2/2 PASS（88/88：`266 ms` / `5558 ms`）**、`--plan 062` **2/2 PASS（61/61，首轮）**；独立对抗探针 **24/24 PASS（0 FAIL）**；目视复核 `v01-transclusion-and-bookmarks-dark.png` 环路卡双行完整入镜，上游 5 仓/`vendor/themes`/`specs.json` 零改动，SD-01/SD-02 冻结一致，详见 [PLAN-064-review.md](../../reviews/PLAN-064-review.md) · `next: merge`。
- 2026-12-25 · `stage: merge` · PLAN-064 r1 · `outcome: done` · fast-forward 合入 `auto-jade@main`（`5721abc` / `adb6e6f` / `253f2b9`），归档至 `docs/plans/archived/064-transclusion-templates-bookmarks.md`，已清理 `.wt/jade-064` 与 `plan-064-dev`。
