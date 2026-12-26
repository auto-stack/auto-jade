---
plan_id: PLAN-073
status: done
feature_name: AutoFlash 卡片盒与本地隔离 SM-2 间隔重复复习引擎（零污染原文）
author: [codex]
created_at: 2026-12-26T12:35:00Z
updated_at: 2026-12-26T14:35:00Z
plan_revision: 1
current_step: 5
total_steps: 5
depends_on: [PLAN-072]
affects: [auto-jade]
supersedes_spec_components:
  - docs/specs/editor-host-capabilities.md
  - docs/specs/editor-safety.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-25-beyond-obsidian-notion-phase3-roadmap.md#plan-073
---

# PLAN-073 · P1 · AutoFlash 卡片盒与本地隔离 SM-2 间隔重复复习引擎（零污染原文）

## 0. 变更摘要

**auto-jade 牵头。** 交付原生 **AutoFlash 间隔重复闪卡复习引擎**，彻底超越 Obsidian `Spaced Repetition` 插件（不再向用户纯文本笔记里写入丑陋的 `<!--SR:!2026-...-->` 注释！）并补齐 Notion 缺失的科学记忆闭环：
1. **零侵入纯文本闪卡抽取（`GET /api/flashcards_query`）**：纯只读扫描工作区 `.md`/`.ad`（跳过 Frontmatter、多长度围栏代码块、行内代码、点目录与软链），原生抽取两种极简自然语法：
   - **单行问答卡**：`正面问题 :: 背面答案`（如 `PLAN-044 原子保存的核心校验字段是什么？ :: expected_version`）；
   - **高亮挖空卡**：带 `#flashcard` 或 `#复习` 标签的文档中出现的 `==关键词==` 挖空句（自动生成带 `[...]` 遮罩的正面与高亮还原的背面）；
2. **100% 隔离的 SM-2 调度存储（`POST /api/flashcard_review`）**：每张卡片以稳定内容指纹 `card_id` 关联独立的 `<user_data_dir>/flashcards-sm2.json`（缺失零写盘、损坏自动安全回退默认），实现标准 SuperMemo-2 算法（`1 重来` / `2 困难` / `3 良好` / `4 简单`，计算 `ease_factor`、`interval_days`、`repetitions`、`due_date`），**整个复习流程对用户 `.md`/`.ad` 原文档与工作区目录 100% 零写盘零污染**！
3. **沉浸式闪卡复习工作台（Ribbon 闪电图标 / `Ctrl+Shift+R` / 命令面板「间隔重复闪卡复习」）**：展示今日待复习/新卡/已掌握统计、按卡组（目录/文档）筛选、流畅 3D/淡入翻卡体验（`Space` 翻转、`1`/`2`/`3`/`4` 键盘快速评分）、实时预览 4 档下次复习间隔（如 `1 天` / `6 天` / `15 天`）、一键 `↗ 跳转源文档精确行` 溯源复习，以及 `Escape` 归还焦点至 `.cm-content`。

## 1. 目标

让每一篇精心沉淀的笔记都能自然转化为长期记忆资产，且用户纯文本仓库永远保持干净无污染。

## 2. 架构方案

| 模块 | 交付责任 |
| --- | --- |
| `src/back/flashcards.at` + `src/back/api.at` | 新增 `GET /api/flashcards_query`（纯只读全库抽取 `::` 问答卡与 `#flashcard`/`#复习` 文档的 `==挖空==` 卡，合并 `<user_data_dir>/flashcards-sm2.json` 中的 SM-2 进度并返回今日到期队列、预测四档间隔与统计，缺失状态文件零写盘，损坏 JSON 回退默认带 `corrupt: true` 诊断）、`POST /api/flashcard_review`（按 `card_id` + `rating: 1..4` 执行标准 SM-2 迭代并仅写入 `<user_data_dir>/flashcards-sm2.json`，严格零文档与零工作区写盘）、`POST /api/flashcard_reset`（可选重置单卡或全部复习进度，仅改独立状态文件）。 |
| `src/front/flashcards_panel.at` + `scripts/autoflash-client.ts` + `src/front/{app,editor_store,pkm_util}.at` + `scripts/regen-vue.mjs` | 交付 AutoFlash 沉浸式复习工作台（Ribbon 闪电图标 `.jade-ribbon-flashcards` / `Ctrl+Shift+R` / 视图菜单 / `Ctrl+Shift+P`）：顶部统计胶囊（`今日待复习`、`新卡片`、`已掌握`、`连续完成`）+ 卡组筛选下拉；居中精致闪卡舞台（正面 / `Space` 显示答案 / 背面答案 + 来源路径与 `第 L 行 ↗` 跳源）；4 档键盘快捷键评分按钮（`1 重来`、`2 困难`、`3 良好`、`4 简单` 并标注预计间隔）；全部复习完成庆祝空态；全量 XSS 转义；键盘监听严格避让可编辑输入框与外部弹窗，`Escape` 归还焦点至 `.cm-content`。 |

## 3. 详细设计

### 界面设计图

![PLAN-073 AutoFlash 卡片盒与本地隔离 SM-2 间隔重复复习工作台设计图](../attachments/designs/073-autoflash-spaced-repetition-cards.jpg)

### 核心规格
- **零文档污染硬红线**：无论用户复习多少张卡片、重置多少次进度，工作区内所有 `.md`/`.ad` 文件及目录保持 **100% 零磁盘写入**，SM-2 状态严格隔离于 `<user_data_dir>/flashcards-sm2.json`。
- **SM-2 调度数学不变式**：初始 `ease_factor = 2.50`（下限 `1.30`）；`rating = 1`（重来）重置 `repetitions = 0, interval_days = 1`；`rating = 2`（困难）温和增长并微降 EF；`rating = 3`（良好）标准 `1 → 6 → round(prev * EF)`；`rating = 4`（简单）加权奖励间隔并微升 EF；全部使用确定性整数/定点计算避免浮点漂移。
- **围栏与代码保护**：围栏代码块（```` ``` ```` / `~~~`）与行内反引号内的 `::`（如 Rust `std::fs`）与 `==`（如 `a == b`）绝不误识别为闪卡！仅当 `::` 两侧均有空白（` :: `）且左右文本均非空时解析为问答卡，杜绝 Rust/C++ `foo::bar` 误报！

### 规范增量
- SD-01 · `docs/specs/editor-host-capabilities.md` · 新增 §1.28（AutoFlash 闪卡语法抽取与间隔重复复习工作台）。
- SD-02 · `docs/specs/editor-safety.md` · 新增 §19（AutoFlash 零文档污染隔离状态存储、损坏回退与 SM-2 校验契约）。

## 4. 测试设计（`tests/default-editor/073/`，每案 `wallMs <= 10000 ms`）
- `073-v01-flashcards-sm2-backend`：验证 `flashcards_query` 正确抽取 `Q :: A` 与 `#flashcard` 文档 `==挖空==` 卡、严格跳过 Frontmatter/围栏代码/行内代码及 Rust `std::fs::read` 无空格 `::`；验证 `flashcard_review` 4 档 SM-2 调度数学精确（重来重置、良好 `1→6→round(6*EF)`、EF 下限 `>= 1.30`）、状态持久化于 `<user_data_dir>/flashcards-sm2.json`、损坏 JSON 安全回退且**工作区 100% 零磁盘写入**。
- `073-v02-autoflash-review-vue`：无头 Chromium 验证 `Ctrl+Shift+R` / Ribbon / 命令面板打开、队列统计与卡组筛选、`Space` 翻面、`1/2/3/4` 评分推进队列并持久化至重启后、点击 `第 L 行 ↗` 跳源精准定位、XSS 卡片内容安全转义、键盘监听不劫持外部弹窗/输入框、`Escape` 归还焦点及明暗双主题截图。

## 5. 执行步骤
- [x] T-01（work · V-01/AC-01）实现 `src/back/flashcards.at` + `src/back/api.at`（闪卡抽取、隔离 SM-2 调度与损坏回退）。
- [x] T-02（work · V-02/AC-02）实现 `src/front/flashcards_panel.at` + `scripts/autoflash-client.ts`（沉浸式复习舞台、键盘翻卡评分与跳源定位；Round 2 已修复 `F-01` 后台 `.cm-content` 失焦接管与翻面前 `1`–`4` / 翻面后 `Space` 兜底拦截，并补齐 `N-01` 动作快捷键元数据）。
- [x] T-03（work）补齐 `tests/default-editor/073/`、明暗截图与 SD-01/SD-02，确认 `--plan 073` 与 `--plan 071`/`072` 零回归（Round 2 已补齐 `F-01` 焦点接管、翻面前 `1`–`4` 零改文档/零草稿、翻面后再次 `Space` 零泄漏及外部 `<input>` 避让回归断言并连续 2 轮全绿）。
- [x] T-04（review）独立终审并出具 `docs/reviews/PLAN-073-review.md`（Round 2 @ `ea17574` 终审 `pass`）。
- [x] T-05（merge）fast-forward 合入、归档并清理 `.wt/jade-073`。

## 6. 复审记录
- 2026-12-26 · `stage: new` · PLAN-073 r1 · `outcome: pass` · `next: work`。
- 2026-12-26 · `stage: work` · PLAN-073 r1 · `outcome: execution_done` · worktree `/home/zpm/autostack/.wt/jade-073/auto-jade` (`plan-073-dev`, base `c85d4d6`) · tasks `T-01, T-02, T-03` 完成 · `src/front/app.at` = 9596 行（< 9700，增量 +19 行）· 验证：
  - `AUTO_JADE_073_PORT=9737 AUTO_JADE_073_FRONT_PORT=7381 node scripts/editor-check.mjs --plan 073` 连续 2 轮全绿：Run 1 (`073-v01` 47/47 in 209 ms, `073-v02` 29/29 in 3853 ms), Run 2 (`073-v01` 47/47 in 198 ms, `073-v02` 29/29 in 3727 ms)，全部 `wallMs <= 10000 ms`；
  - 回归：`--plan 072` 2/2 PASS (`072-v01` 57/57 in 209 ms, `072-v02` 31/31 in 4241 ms)；`--plan 071` 2/2 PASS (`071-v01` 56/56 in 502 ms, `071-v02` 30/30 in 3977 ms)；
  - 明暗截图目视核验通过：`/home/zpm/autostack/plan-artifacts/plan-073/v01-autoflash-dark.png` 与 `v01-autoflash-light.png`；
  - 规范增量落盘：SD-01 (`docs/specs/editor-host-capabilities.md` §1.28)、SD-02 (`docs/specs/editor-safety.md` §19)；
  - 待办门禁：T-04 独立复审、T-05 合入归档。`next: review`。
- 2026-12-26 · `stage: review` · PLAN-073 r1 · `review_scope: final` · `outcome: needs_fix` · `reviewed_commit: 716db7f`（`plan-073-dev`, base `c85d4d6`）· 详见 [PLAN-073-review.md](../../reviews/PLAN-073-review.md) · 影响任务 `T-02, T-03`（`F-01`：`.cm-content` 聚焦下按 `Ctrl+Shift+R` 开浮层后未失焦/未接管焦点，导致翻面前按 `1`–`4` 穿透写入后台编辑器缓冲区并触发 `.auto-jade/drafts/` 落盘）· `next: work`（修复 `F-01` 并补测后交 T-04 Round 2 聚焦复审）。
- 2026-12-26 · `stage: work`（Round 2 修复 `F-01` + `N-01`）· PLAN-073 r1 · `outcome: execution_done` · worktree `/home/zpm/autostack/.wt/jade-073/auto-jade` (`plan-073-dev`) · tasks `T-02, T-03` 闭环 · `src/front/app.at` = 9596 行（< 9700）· 修复内容：
  - `scripts/autoflash-client.ts`（`regen-vue.mjs` 同步至 `gen/front/vue/src/autoflash.ts`，`diff -q` 逐字节一致）：`.jade-flash-shell` 增加 `tabindex="-1"` 与 `:focus { outline: none; }`；`onOpenOrRefresh(true)` 与重渲染/切卡组后立即 `blur()` 后台 `.cm-editor` 并聚焦 `.jade-flash-shell`；`handleKeydown` 兜底拦截翻面前/在途 `1`–`4` 及翻面后再次 `Space`（同时严格放行 `<select>` / 外部 `<input>` / 外部模态弹窗）；
  - `src/front/app.at`：`action (id: "view.flashcards", ...)` 补齐 `shortcut: "Ctrl+Shift+R"`（`N-01`）；
  - `tests/default-editor/073/v02-autoflash-review-vue.test.mjs` 新增 7 项 `F-01` 与外部 `<input>` 回归断言（总计 36 项）；
  - 验证：`AUTO_JADE_073_PORT=9737 AUTO_JADE_073_FRONT_PORT=7381 node scripts/editor-check.mjs --plan 073` 连续 2 轮 2/2 PASS：Run 1 (`073-v01` 47/47 in `205 ms`, `073-v02` 36/36 in `3985 ms`), Run 2 (`073-v01` 47/47 in `186 ms`, `073-v02` 36/36 in `4074 ms`)，全部 `wallMs <= 10000 ms`；`next: review`（T-04 Round 2 聚焦复审）。
- 2026-12-26 · `stage: review`（Round 2 聚焦终审）· PLAN-073 r1 · `review_scope: final` · `outcome: pass` · `reviewed_commit: ea17574`（`plan-073-dev`, base `c85d4d6`）· 详见 [PLAN-073-review.md](../../reviews/PLAN-073-review.md) · `F-01` 与 `N-01` 全部闭环，独立复跑 `--plan 073` 2/2 x2 PASS（`073-v01` 47/47 `204/180 ms`，`073-v02` 36/36 `4021/4121 ms`）+ `F-01` 专项对抗探针 22/22 PASS（合计 48/48 探针全过），SD-01/SD-02 冻结一致 · `next: merge`（T-05）。
- 2026-12-26 · `stage: merge` · PLAN-073 r1 · `outcome: done` · fast-forward 合入 `auto-jade@main`（`716db7f` / `ea17574` / `4acfcaf`），归档至 `docs/plans/archived/073-autoflash-spaced-repetition-cards.md`，已清理 `.wt/jade-073` 与 `plan-073-dev`。
