---
plan_id: PLAN-067
status: done
feature_name: 知识网络自愈中心（未链接提及一键转双链 + 周期日历 + 知识库健康巡检）
author: [codex]
created_at: 2026-12-26T00:55:00Z
updated_at: 2026-12-26T02:55:00Z
plan_revision: 1
current_step: 5
total_steps: 5
depends_on: [PLAN-066]
affects: [auto-jade]
supersedes_spec_components:
  - docs/specs/editor-host-capabilities.md
  - docs/specs/wiki-link-navigation.md
  - docs/specs/editor-safety.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-25-beyond-obsidian-notion-phase3-roadmap.md#plan-067
---

# PLAN-067 · P1 · 知识网络自愈中心（未链接提及一键转双链 + 周期日历 + 知识库健康巡检）

## 0. 变更摘要

**auto-jade 牵头。** 原生内置 Obsidian 装机量最高的三大知识维护能力，并以 **UTF-8 逐字节无损局部替换 + PLAN-044 并发版本校验** 做到开箱即用、零插件碎片、零正文破坏：
1. **未链接提及（Unlinked Mentions 一键转双链）**：在右栏「反链」页签下新增可折叠「未链接提及」区块，扫描工作区中自然提及当前文档标题或 YAML `aliases` 但尚未加 `[[...]]` 的精确位置（严格跳过 YAML Frontmatter、围栏代码块、行内代码、已有 `[[...]]` 与 Markdown 链接目标）；支持点击「转为双链」以精确 UTF-8 字节区间替换为 `[[目标]]` 或 `[[目标|原词]]`（其余字节 100% 恒等，含 BOM/CRLF；若目标源文档在内存为未保存脏标签则拒覆写提示先保存，干净打开标签同步刷新无假脏）；
2. **周期日历面板（Calendar · 日记 & 周记）**：左栏/顶栏快捷交互月历（`Ctrl+Shift+D` / Ribbon 日历图标 / 命令面板），高亮已有日记日期（圆点计数），点击任意日期直接打开或按 PLAN-064 `templates/daily.{ad,md}` 排他新建 `daily/YYYY-MM-DD.ad`；支持一键开启/创建「本周复盘（`daily/YYYY-Www.ad`）」；
3. **知识库健康巡检中心（Vault Health）**：`Ctrl+Shift+P`「知识库健康巡检」或状态栏健康徽章打开，一键汇总并可原地治理四类健康项：**悬空断链（一键安全建页）**、**孤立文档（推荐带共同词/未链接提及的相关页）**、**无 Frontmatter/标签文档（一键打开或进入 AutoBase）** 与 **重名歧义文档（一键定位）**，全程默认纯只读零写盘。

## 1. 目标

让知识库不再随时间退化为“断链孤岛”，形成从每日记录（日历/周记）→ 自动发现隐性联系（未链接提及）→ 定期网络自愈（健康巡检）的长期复利闭环。

## 2. 架构方案

| 模块 | 交付责任 |
| --- | --- |
| `src/back/vault_health.at` + `src/back/api.at` | 新增 `POST /api/unlinked_mentions`（纯只读扫描工作区 `.md`/`.ad` 找出提及目标文档标题/别名的精确 UTF-8 字节区间 `[byte_start, byte_end)`、行号、上下文片段与 `expected_version`，严格跳过 Frontmatter/代码块/行内代码/已有 `[[...]]`/Markdown URL）、`POST /api/link_mention`（按 `path` + `expected_version` + `[byte_start, byte_end)` + `expected_match` 复核字节内容未漂移后仅替换该区间为 `[[target]]` 或 `[[target\|match]]`，经 PLAN-044 原子保存，零改动其余任何字节）、`GET /api/calendar_overview`（纯读返回 `daily/` 下已有日记/周记日期集合）、`POST /api/periodic_note`（排他打开或按日期/周次套用模板创建 `daily/YYYY-MM-DD.ad` 或 `daily/YYYY-Www.ad`，绝不覆盖已有文件）、`GET /api/vault_health`（纯读聚合断链、孤页、缺失属性文档与重名歧义清单，零写盘）。 |
| `src/front/health_calendar_panel.at` + `scripts/health-calendar-client.ts` + `src/front/app.at` + `src/front/editor_store.at` + `scripts/regen-vue.mjs` | 在右栏「反链」页签挂载「未链接提及」折叠列表与一键「转为双链」按钮（含脏标签守卫与干净标签同步）；新增交互月历与周记入口（`Ctrl+Shift+D` / Ribbon / 命令面板）；新增「知识库健康巡检」面板（评分概览 + 四类可筛选治理卡片 + 一键建页/定位/打开 AutoBase），`Escape` 归还焦点至 `.cm-content`。 |

## 3. 详细设计

### 界面设计图

![PLAN-067 知识网络自愈中心（未链接提及一键转双链、周期日历与健康巡检）设计图](../attachments/designs/067-unlinked-mentions-calendar-vault-health.jpg)

### 核心规格
- **未链接提及扫描与字节无损转化红线**：
  - 严格跳过 `[0, fmEnd)` YAML Frontmatter、围栏代码块（```` ``` ```` / `~~~`）、行内反引号（`` `...` ``）、已有双链 `[[...]]` / 转嵌 `![[...]]` 与 Markdown `[text](url)`；
  - `/api/link_mention` 写入前四重核验：工作区边界 + 非符号链接、PLAN-044 `expected_version` 一致、`bytes[byte_start..byte_end] == expected_match`、`byte_start`/`byte_end` 落在 UTF-8 字符边界；替换后仅该区间变化，文件 BOM/CRLF/其他所有字节 100% 恒等；若前端源文档处于未保存脏状态，拒绝落盘并提示先保存。
- **周期日历与周记**：
  - 仅识别合规 `YYYY-MM-DD` 与 `YYYY-Www` 格式，拒绝任何非法日期/路径穿越；新建走排他创建，已存在则直接返回既有路径绝不覆盖。
- **知识库健康巡检**：
  - 默认纯只读零写盘；断链点击「建页」复用 `CreateConfirm` 安全新建确认（取消零写）。

### 规范增量
- SD-01 · `docs/specs/wiki-link-navigation.md` · 新增 §11（未链接提及扫描排除规则与精确字节区间转双链契约）。
- SD-02 · `docs/specs/editor-host-capabilities.md` · 新增 §1.22（周期日历/周记面板与知识库健康巡检中心）。
- SD-03 · `docs/specs/editor-safety.md` · 新增 §15（`/api/link_mention` 字节区间内容复核与脏缓冲防覆写不变式）。

## 4. 测试设计（`tests/default-editor/067/`，每案 `wallMs <= 10000 ms`）
- `067-v01-unlinked-calendar-health-backend`：验证 `unlinked_mentions` 严格跳过 Frontmatter/围栏代码/行内代码/已有 `[[...]]`/Markdown URL；验证 `link_mention` 对含 UTF-8 BOM + CRLF 文档仅替换精确字节区间、过期 `expected_version` 与漂移 `expected_match` 严格拒写（零写盘）；验证 `calendar_overview`、`periodic_note`（排他新建日记/周记且不覆盖已有、非法日期拒绝）及 `vault_health` 纯读统计准确。
- `067-v02-health-calendar-mentions-vue`：无头 Chromium 验证右栏「反链」展示未链接提及、点击「转为双链」后实时晋升为正式反链且文档其余字节无损（及脏标签防覆写）；验证月历面板高亮已有日记、点击新日期排他创建日记与点击「本周复盘」创建周记；验证健康巡检面板展示断链/孤页/缺失属性并可一键建页/跳源，以及明暗双主题截图。

## 5. 执行步骤
- [x] T-01（work · V-01/AC-01）实现 `src/back/vault_health.at` + `src/back/api.at`（`unlinked_mentions` / `link_mention` / `calendar_overview` / `periodic_note` / `vault_health`）。
- [x] T-02（work · V-02/AC-02）实现 `src/front/health_calendar_panel.at` + `scripts/health-calendar-client.ts`（未链接提及转化、周期日历/周记、健康巡检仪表盘）。
- [x] T-03（work）补齐 `tests/default-editor/067/`、明暗截图与 SD-01/SD-02/SD-03，确认 `--plan 067` 与 `--plan 065`/`066` 零回归。
- [x] T-04（review）独立终审并出具 `docs/reviews/PLAN-067-review.md`。
- [x] T-05（merge）fast-forward 合入、归档并清理 `.wt/jade-067`。

## 6. 复审记录
- 2026-12-26 · `stage: new` · PLAN-067 r1 · `outcome: pass` · `next: work`。
- 2026-12-26 · `stage: work` · PLAN-067 r1 · `outcome: pass` · worktree `/home/zpm/autostack/.wt/jade-067/auto-jade` (`plan-067-dev`, base `c766083`) · completed T-01/T-02/T-03 (AC-01/AC-02, SD-01/SD-02/SD-03) · `src/front/app.at` = 9416 lines (< 9700) · tests: `--plan 067` 2/2 PASS (`067-v01` 68/68 in 197 ms, `067-v02` 28/28 in 4750 ms; all `wallMs <= 10000 ms`), `--plan 066` 2/2 PASS (49/49 in 190 ms, 48/48 in 4585 ms), `--plan 065` 2/2 PASS (57/57 in 1106 ms, 32/32 in 4280 ms) · visually inspected screenshots `/home/zpm/autostack/plan-artifacts/plan-067/{v01-vault-health-and-mentions-dark.png,v01-vault-health-and-mentions-light.png,v02-calendar-popover-dark.png}` · `next: review` (T-04/T-05 pending).
- 2026-12-26 · `stage: review` · PLAN-067 r1 · `review_scope: final` · `outcome: pass` · `reviewed_commit: a90d1e9539ee8de625f3583a7554429f72e3a8d0` (`plan-067-dev`, base `c766083`) · AC-01/AC-02 & SD-01/SD-02/SD-03 verified (0 blocking findings; `--plan 067` 2/2 PASS `205 ms`/`4695 ms`, `--plan 066` 2/2 PASS, `--plan 065` 2/2 PASS, `--plan 062` 2/2 PASS, adversarial probes A1..A7 & F1..F4 pass, 3 screenshots visually approved) · formal review: [PLAN-067-review.md](../../reviews/PLAN-067-review.md) · `next: merge` (T-05).
- 2026-12-26 · `stage: merge` · PLAN-067 r1 · `outcome: done` · fast-forward 合入 `auto-jade@main`（`a90d1e9` / `6f3de00`），归档至 `docs/plans/archived/067-unlinked-mentions-calendar-vault-health.md`，已清理 `.wt/jade-067` 与 `plan-067-dev`。
