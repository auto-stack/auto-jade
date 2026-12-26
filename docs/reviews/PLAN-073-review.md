# PLAN-073 独立终审（T-04 · Final Review）

- plan_id: PLAN-073 · plan_revision: 1 · feature_name: AutoFlash 卡片盒与本地隔离 SM-2 间隔重复复习引擎（零污染原文）
- review_scope: **final**
- verdict: **`pass`**（Round 2 聚焦终审通过，受审实现提交 **`ea17574`**，保留 Round 1 `needs_fix` @ `716db7f` 历史。Round 1 阻断发现 `F-01`（及非阻断注记 `N-01`）已完全闭环并经独立对抗验证：从 `.cm-content` 按 `Ctrl+Shift+R` 唤起 AutoFlash 后立即对后台 `.cm-editor` 失焦并将焦点接管至 `.jade-flash-shell`，翻面前按 `1`–`4` + `abc`/`Backspace`/`Enter`、翻面后再次按 `Space` + `xyz` 与切卡组后键入均 0 字节泄漏至隐藏编辑器且零 `.auto-jade/drafts/` 写盘，同时 `<select>` / 外部 `<input>` / 外部 `[role="dialog"]` 键盘避让保持完好。独立复跑 `--plan 073` 连续 2 轮 **2/2 全绿（0 抖动，全案 `wallMs <= 10000 ms`）**，Round 2 专项对抗探针 **22/22 PASS**（叠加 Round 1 未受影响后端 26/26 探针共 **48/48 PASS**），`--plan 072` / `--plan 071` 零回归；明暗双主题截图目视高保真通过；SD-01 与 SD-02 规范增量冻结一致；上游 5 仓、`vendor/themes` 与 legacy `specs.json` 100% 干净零改动，`src/front/app.at` = `9596` 行 `< 9700`，**0 条阻断发现**，可移交 T-05 归档合入。）
- 审阅日期：2026-12-26（Round 1 @ `716db7f` → Round 2 @ `ea17574`）
- reviewed_commit：
  - `auto-jade`：**`ea175747050edc6b2f598c664e76de4908069036`**（分支 `plan-073-dev`，基点 `c85d4d6`；Round 1 受审基线 `716db7fcdbcd86b2cd892566ec4d1552bff5f234`）
  - `auto-ui`：**`3e8727dcc0e20b16b98775a77be03c41cca4b77f`**（干净零改动）
  - `auto-down`：**`ec81459e1beb996235032d3f077124276cb858ab`**（干净零改动）
  - `auto-lang`：**`54839e8d9af03ca496ff109d856edf5dbe7ed819`**（干净零改动）
  - `auto-web`：**`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`**（干净零改动）
  - `auto-parser`：**`1f0973b43a43837f3229ef71b751ac5a1a14ff1c`**（干净零改动）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与 work 会话分离），严格遵守 review 阶段不修改任何实现或测试代码、不执行合入纪律；仅提交本审阅报告与计划文档状态/§6 回执（documentation-only 提交，保持 `reviewed_commit = ea17574` 不变）。
- 亲测与实勘范围：
  - **全量 diff（`c85d4d6..716db7f` + Round 2 修复 diff `06b1571..ea17574`）逐文件审计**：完整审读 `src/back/flashcards.at`（2025 行）、`src/back/api.at` diff、`scripts/autoflash-client.ts`（含 `blurBackgroundEditor`/`focusShell`/`tabindex="-1"` 与 `handleKeydown` 兜底拦截）、`gen/front/vue/src/autoflash.ts`（`diff -q` 逐字节一致）、`src/front/flashcards_panel.at`、`src/front/{editor_store,pkm_util,app}.at` diff（`app.at` = `9596` 行 `< 9700`，已补齐 `action(id: "view.flashcards")` 的 `shortcut: "Ctrl+Shift+R"`）、`scripts/regen-vue.mjs` diff、SD-01（`docs/specs/editor-host-capabilities.md` §1.28）、SD-02（`docs/specs/editor-safety.md` §19）及 `tests/default-editor/073/`（`073-v02` 扩充至 36 项断言）。核实 `.wt/jade-073/` 内 5 个上游仓、`vendor/themes` 与 legacy `specs.json` 100% 干净零改动。
  - **定向套件与相邻回归独立复跑**（`PATH="/usr/lib/chatgpt/resources:$PATH"` Node v24，`AUTO_JADE_073_PORT=9737 AUTO_JADE_073_FRONT_PORT=7381`）：
    - Round 2 @ `ea17574`：`--plan 073` 连续 2 轮实测 **2/2 全绿（0 抖动）**（`073-v01` 47/47 `204 ms / 180 ms`；`073-v02` 36/36 `4021 ms / 4121 ms`，全案 `<= 10000 ms`）。
    - Round 1 未受影响相邻回归基线 @ `716db7f`（`ea17574` 仅触及 AutoFlash 前端桥接、1 行动作快捷键元数据与 `073` 测试）：`--plan 072` 连续 2 轮 **2/2 全绿**（`072-v01` 57/57 `211 ms / 226 ms`；`072-v02` 31/31 `4411 ms / 4400 ms`）；`--plan 071` 连续 2 轮 **2/2 全绿**（`071-v01` 56/56 `507 ms / 510 ms`；`071-v02` 30/30 `3846 ms / 3869 ms`）。
  - **独立对抗探针**：
    - Round 2 @ `ea17574`（`F-01` 专项聚焦复验）：22 项无头 Chromium 探针 **22/22 PASS（`3398 ms`）**（`.cm-content` 聚焦下 `Ctrl+Shift+R` 开浮层验证 `activeElement === .jade-flash-shell`；翻面前按 `1`–`4` + `abc` + `Backspace` + `Enter`、翻面后再次按 `Space` + `xyz`、切卡组后键入 `abc` 均零泄漏至 `.cm-content`、`active_dirty === false`、`active_body` 恒等、零 `.auto-jade/drafts/` 落盘；`<select>` / 外部 `<input>` / 外部 `[role="dialog"]` 键盘避让完好；全链路零 XSS；`Escape` 归还焦点至 `.cm-content`；工作区 SHA-256 100% 恒等）。
    - Round 1 未受影响后端探针基线 @ `716db7f`：26 项空工作区/语法陷阱/BOM+CRLF/SM-2 极值/11 项非法输入/5 种损坏 JSON 探针 **26/26 PASS**（两轮合计有效独立对抗探针 **48/48 PASS**）。
  - **视觉截图目视核验**：通过 `read_file` 逐张核验 `/home/zpm/autostack/plan-artifacts/plan-073/v01-autoflash-{dark,light}.png`，对照设计图 `docs/plans/attachments/designs/073-autoflash-spaced-repetition-cards.jpg`。
- 未运行范围（如实保留）：
  - 原生 AV 桌面窗口（Iced）的 AutoFlash 复习舞台与多行块级问答语法不在本轮范围内，已在 SD-01 已知未覆盖限制中如实声明。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-073/`；审阅前全部 6 仓 `git status --short` 干净。

| 仓 | 分支 | 基点 | 受审 HEAD (`reviewed_commit`) | 改动范围核查 |
| --- | --- | --- | --- | --- |
| `auto-jade` | `plan-073-dev` | `c85d4d6` | **`ea175747050edc6b2f598c664e76de4908069036`** | `src/front/app.at` = `9596` 行（`< 9700`）；`gen/front/vue/src/autoflash.ts` 与 `scripts/autoflash-client.ts` 逐字节一致；**零改 `vendor/themes`、零写 legacy `specs.json`** |
| `auto-ui` | detached `HEAD` | `3e8727dc` | **`3e8727dcc0e20b16b98775a77be03c41cca4b77f`** | 只读零改动 |
| `auto-down` | detached `HEAD` | `ec81459e` | **`ec81459e1beb996235032d3f077124276cb858ab`** | 只读零改动 |
| `auto-lang` | detached `HEAD` | `54839e8d` | **`54839e8d9af03ca496ff109d856edf5dbe7ed819`** | 只读零改动 |
| `auto-web` | detached `HEAD` | `f5ea2536` | **`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`** | 只读零改动 |
| `auto-parser` | detached `HEAD` | `1f0973b4` | **`1f0973b43a43837f3229ef71b751ac5a1a14ff1c`** | 只读零改动 |

- 前置依赖：`depends_on: [PLAN-072]` 已在基线内，`--plan 072` 与 `--plan 071` 独立复跑均 2/2 PASS 零回归。
- 语义基线：PLAN-073 r1（`docs/plans/073-autoflash-spaced-repetition-cards.md`）§0/§2/§3 核心规格与 SD-01/SD-02、§4 测试设计、§5 执行步骤。

## 3. 验收 → 证据映射

| 验收项 | 状态 | 实测与核查摘要 |
| --- | --- | --- |
| **AC-01 / V-01（T-01）** 纯只读闪卡抽取（`GET /api/flashcards_query`）与语法/边界保护 | **PASS** | `src/back/flashcards.at` 仅扫描经 `fs.canonical` 校验的非软链 UTF-8 `.md`/`.ad`（跳过点目录、软链与非 UTF-8）；精确处理 UTF-8 BOM + CRLF Frontmatter 与 1-based 行号；跳过 3/4-backtick 与 3/4-tilde 嵌套围栏及单/双行内反引号；规则 A 强制 ` :: ` 两侧空白且正反面非空（跳过 `std::fs::read`/`a::b`/`a ::: b`/` :: `/`Q :: `/` :: A`，多 `::` 按首个分隔符切分）；规则 B 仅在正文围栏外或 YAML `tags` 含 `#flashcard`/`#复习` 时抽取非空 `==target==`（围栏内与行内反引号内 `#flashcard` 实测不激活挖空，忽略 `====`/`===`/`==   ==`）；所有 JSON 字符串走 `json.encode(s)`（RFC 8259）。`073-v01` 两轮 47/47 PASS + 对抗探针组 A/B 26/26 PASS。 |
| **AC-01 / V-01（T-01）** 隔离 SM-2 数学调度、输入校验、损坏回退与零工作区写盘 | **PASS** | `POST /api/flashcard_review` 与 `POST /api/flashcard_reset` 严格校验 `card_id`（拒绝空串、`../evil`、引号、`>128` 字节）、`rating ∈ {1..4}`（拒绝 `0`/`5`/`-1`）、格里高利历 `date_override`（拒绝 `2026-02-29`/`2026-04-31`/`bad`，精确计算闰日 `2024-02-29 + 1d = 2024-03-01`），非法输入全部零写盘；定点 SM-2 数学精确（`rating=3`: `1→6→15`；反复 `rating=1` 钳位 `ease_x100 == 130`；反复 `rating=4` 钳位 `ease_x100 == 350`）；缺失状态文件零写盘；5 种损坏 JSON 形态（截断/数组/错版本/非数组 `records`/乱码）均安全回退 `corrupt: true` 且工作区 SHA-256 快照全程 100% 恒等。 |
| **AC-02 / V-02（T-02）** AutoFlash 沉浸式工作台、浮层互斥、XSS 防护、跳源与键盘/焦点隔离 | **PASS**（Round 2 @ `ea17574` 闭环 `F-01`） | Ribbon `.jade-ribbon-flashcards`、`Ctrl+Shift+R`、视图菜单、`Ctrl+Shift+P` 唤起正常；与全部 13 个主区浮层（Pub/Graph/Base/Tpl/Canvas/Health/Calendar/Hybrid/Tasks/Slides/Mindmap/Pulse/Migrate）双向互斥完整；卡组名/挖空/正反面全量 `escapeHtml` 实测零 XSS；`第 L 行 ↗` 跳源精准且 `active_dirty === false`；Round 2 修复 `F-01` 后，打开浮层立即 `blur()` 后台 `.cm-editor` 并聚焦 `tabindex="-1"` 的 `.jade-flash-shell`，`handleKeydown` 兜底吸收翻面前/在途 `1`–`4` 及翻面后再次 `Space`，实测任意按键零穿透至 `.cm-content`、零 `.auto-jade/drafts/` 写盘，同时外部 `<input>`、`<select>`、`[role="dialog"]` 键盘避让完好，`Escape` 精准归还焦点至 `.cm-content`。 |
| **T-03 测试稳定性、零回归、体量红线与视觉验收** | **PASS**（Round 2 @ `ea17574`） | `--plan 073` 连续 2 轮 2/2 PASS（`073-v01` 47/47 `204/180 ms`，`073-v02` 36/36 `4021/4121 ms`，含 7 项新增 `F-01` 与外部输入回归断言）；`--plan 072` 2/2 x2 PASS、`--plan 071` 2/2 x2 PASS；`src/front/app.at` = `9596` 行（`< 9700`）；`gen/front/vue/src/autoflash.ts` 与 `scripts/autoflash-client.ts` 逐字节一致；暗/亮截图目视高保真通过（详见 §5）。 |
| **SD-01 / SD-02 规范增量** | **冻结一致** | `docs/specs/editor-host-capabilities.md` §1.28 与 `docs/specs/editor-safety.md` §19 契约描述准确完整；legacy `specs.json` 零写入。 |

## 4. 实测记录

### 4.1 定向计划与相邻回归（独立复跑：Round 2 @ `ea17574` + Round 1 基线 @ `716db7f`）

命令前缀：`export PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_EXE=/home/zpm/autostack/auto-man/target/debug/auto CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-073/target`

| 套件 / 用例 | 轮次 / 基线 | 断言（实测 / 下限） | wallMs | ≤ 10000 ms | 结果 |
| --- | --- | --- | --- | --- | --- |
| `073-v01-flashcards-sm2-backend` | Round 2 Run 1/2 (`ea17574`) | 47/47（≥47） | `204 ms` | 是 | **PASS** |
| `073-v02-autoflash-review-vue` | Round 2 Run 1/2 (`ea17574`) | 36/36（≥36） | `4021 ms` | 是 | **PASS** |
| `073-v01-flashcards-sm2-backend` | Round 2 Run 2/2 (`ea17574`) | 47/47（≥47） | `180 ms` | 是 | **PASS** |
| `073-v02-autoflash-review-vue` | Round 2 Run 2/2 (`ea17574`) | 36/36（≥36） | `4121 ms` | 是 | **PASS** |
| `073-v01-flashcards-sm2-backend` | Round 1 Run 1..2 (`716db7f`) | 47/47（≥47） | `243 / 227 ms` | 是 | **PASS** |
| `073-v02-autoflash-review-vue` | Round 1 Run 1..2 (`716db7f`) | 29/29（≥29） | `4570 / 4446 ms` | 是 | **PASS** |
| `072-v01-migrate-export-assets-backend` | 回归 1..2 (`716db7f`) | 57/57（≥46） | `211 / 226 ms` | 是 | **PASS** |
| `072-v02-automigrate-hub-vue` | 回归 1..2 (`716db7f`) | 31/31（≥30） | `4411 / 4400 ms` | 是 | **PASS** |
| `071-v01-pulse-backend-analytics` | 回归 1..2 (`716db7f`) | 56/56（≥42） | `507 / 510 ms` | 是 | **PASS** |
| `071-v02-autopulse-dashboard-vue` | 回归 1..2 (`716db7f`) | 30/30（≥28） | `3846 / 3869 ms` | 是 | **PASS** |

### 4.2 独立对抗探针（Round 2 @ `ea17574` + Round 1 后端基线，有效总计 48/48 PASS）

| 组别 | 探针覆盖场景 | 结果 | 摘要 |
| --- | --- | --- | --- |
| **A（空工作区 · `716db7f`）** | 0 文档空工作区 `GET /api/flashcards_query` | **PASS (6/6)** | `ok=true, total_cards=0, decks=[], corrupt=false`，工作区与 `user_data_dir` 双零写盘 |
| **B（后端语法陷阱、BOM+CRLF、SM-2 极值、11 项非法输入与 5 种损坏 JSON · `716db7f`）** | 围栏/行内反引号内 `#flashcard`/`#复习` 不激活挖空；4-tilde/4-backtick 嵌套围栏；` :: `/`Q :: `/` :: A`/`std::fs::read`/`a ::: b`/双反引号/`====`/`===`/`==   ==` 忽略；多 `::` 首次切分；引号/反斜杠/Tab RFC 8259 往返；UTF-8 BOM+CRLF 行号 5/6；11 项非法 `rating`/`card_id`/`date_override` 零写盘；闰日 `2024-02-29`；10 次 `rating=1` 下限 `130`、12 次 `rating=4` 上限 `350`；5 种损坏 JSON 回退；工作区 SHA-256 恒等 | **PASS (20/20)** | 后端解析、数学调度、输入守卫、损坏回退与零工作区写盘 100% 通过 |
| **C（Round 1 前端初探 · `716db7f`）** | 同下（首次检出 `F-01`） | **FAIL (11/14，历史记录)** | 翻面前按 `1`–`4` 穿透写入后台 `.cm-content` 并触发草稿写盘（已于 `ea17574` 修复） |
| **C-R2（Round 2 前端 `F-01` 专项闭环复验 · `ea17574`）** | `.cm-content` 聚焦下 `Ctrl+Shift+R` 开浮层核查焦点转移至 `.jade-flash-shell`；翻面前按 `1`–`4` + `abc` + `Backspace` + `Enter`；翻面后再次按 `Space` + `xyz`；切卡组后键入 `abc`；`<select>` 聚焦按 `Space`；外部 `<input>` 聚焦按 `Space`/`1`/`abc`/`Escape`；外部 `[role="dialog"]` 拦截 `Space`；卡组名/挖空/正反面 `<img onerror>` XSS；`Escape` 归还焦点至 `.cm-content` 与工作区 SHA-256 校验 | **PASS (22/22, `3398 ms`)** | **全部 22 项通过**：后台 `.cm-editor` 立即失焦，任意翻面前/后按键均 0 泄漏、`active_dirty === false`、零 `.auto-jade/drafts/` 写盘，外部输入/弹窗完全不被劫持，零 XSS，工作区 SHA-256 100% 恒等 |

## 5. 视觉验收（明暗双主题实机截图）

逐张目视核验 `/home/zpm/autostack/plan-artifacts/plan-073/v01-autoflash-dark.png` 与 `v01-autoflash-light.png`，对照设计图 `docs/plans/attachments/designs/073-autoflash-spaced-repetition-cards.jpg`：
- **布局与层次还原度**：与设计图高度一致。顶栏依次呈现 `AutoFlash 间隔重复闪卡复习` 标题、翠绿 `零原文污染 · SM-2 独立存储` 徽章、卡组筛选下拉 `全部卡组 (4)`、语义色统计胶囊（`待复习 0` / `新卡 4` / `已掌握 0`）与 `ESC` 关闭钮；中央卡片具备清晰圆角与柔和阴影，顶栏左列 `问答卡 · 第 1 / 4 张`、右列 `核心规范.ad : 第 3 行 ↗` 溯源按钮；正面问题排版醒目，经居中 `答案` 胶囊分割后展示渐变绿边框背面答案框与 `EF 2.50 · 重复 0 次` 徽章；下方 4 档色阶评分卡（红 `1 重来`、琥珀 `2 困难`、发光绿 `3 良好`、蓝 `4 简单` 及预测间隔）对齐工整；底栏完整显示进度条、`今日进度 0 / 4` 与 `重置进度`。
- **暗/亮双主题对比度与可读性**：暗色主题深邃分层清晰，发光绿按钮与翠绿答案框无过曝；亮色主题背景纯净、卡片与文字对比度高、零暗色串色残留、无文字溢出或元素截断。

## 6. 发现与闭环记录

- **当前未闭环阻断发现：0 条（0 open blocking findings）。**

### 已闭环阻断发现（Round 1 检出 → Round 2 @ `ea17574` 验证关闭）

- **`F-01` [CLOSED @ `ea17574`]（高危 · 后台 `.cm-content` 焦点/键击穿透）**：Round 1 在 `716db7f` 检出从 `.cm-content` 按 `Ctrl+Shift+R` 打开 AutoFlash 后未失焦/未聚焦浮层，导致翻面前按 `1`–`4` 直接穿透写入隐藏的 `.cm-content` 文档并落盘 `.auto-jade/drafts/`。
  - **Round 2 闭环核验（`ea17574`）**：`scripts/autoflash-client.ts` 已新增 `blurBackgroundEditor()` 与 `focusShell()`，为 `.jade-flash-shell` 补齐 `tabindex="-1"`（及 `:focus { outline: none; }`），在打开、切卡组 `deckSel.blur()` 及重渲染后均确保后台 `.cm-editor` 失焦且焦点位于 `.jade-flash-shell`；`handleKeydown` 兜底拦截翻面前/在途 `1`–`4` 及翻面后再次 `Space` 并严格放行外部输入与弹窗；`gen/front/vue/src/autoflash.ts` 已同步逐字节一致；`tests/default-editor/073/v02-autoflash-review-vue.test.mjs` 新增 7 项回归断言（36/36 连续 2 轮 PASS），独立对抗探针组 C-R2 22/22 PASS，确认彻底关闭。

### 已闭环非阻断注记

- **`N-01` [CLOSED @ `ea17574`]（动作声明快捷键元数据补齐）**：`src/front/app.at` L200 的 `action (id: "view.flashcards", ...)` 已补齐 `shortcut: "Ctrl+Shift+R"`，与菜单项和命令面板完全一致。

## 7. 冻结文档增量与后续闭环门

- **已冻结 SD-01**：`docs/specs/editor-host-capabilities.md` §1.28 内容与实测实现完全一致，可随 T-05 一并合入主分支；legacy `specs.json` 零修改。
- **已冻结 SD-02**：`docs/specs/editor-safety.md` §19 内容与实测实现完全一致（合入时可将状态行由「待独立复审」同步为已复审/已交付）。
- **待办闭环门**：仅剩 T-05（merge）——fast-forward 合入 `plan-073-dev`、状态更新与计划归档、清理 `.wt/jade-073` 工作树。
