# PLAN-073 独立终审（T-04 · Final Review）

- plan_id: PLAN-073 · plan_revision: 1 · feature_name: AutoFlash 卡片盒与本地隔离 SM-2 间隔重复复习引擎（零污染原文）
- review_scope: **final**
- verdict: **`needs_fix`**（Round 1 独立终审，受审实现提交 **`716db7f`**。后端 `src/back/flashcards.at` 与 `src/back/api.at`、浮层双向互斥、SD-01/SD-02 规范增量、体量红线（`app.at` = `9596` 行 `< 9700`）、明暗双主题视觉截图及既有 `--plan 073` / `072` / `071` 套件全部通过；但在独立无头 Chromium 对抗探针中检出 **1 条高优先级阻断发现 `F-01`**：从 `.cm-content` 按 `Ctrl+Shift+R` 唤起 AutoFlash 后，浮层未对后台 `.cm-content` 执行 `blur()` 且 `.jade-flash-shell` 缺少 `tabindex="-1"` 焦点接管，导致翻面前误按 `1`–`4`（或翻面后再次按 `Space` / 任意可打印键）直接穿透写入隐藏在浮层下的 `.cm-content` 文档缓冲区，使 `active_dirty` 变脏并触发 `.auto-jade/drafts/` 写盘，违背 PLAN-073 零文档污染与键盘隔离红线。需退回 `work` 定向修复 `F-01` 并补齐回归断言后复审。）
- 审阅日期：2026-12-26
- reviewed_commit：
  - `auto-jade`：**`716db7fcdbcd86b2cd892566ec4d1552bff5f234`**（分支 `plan-073-dev`，基点 `c85d4d6`）
  - `auto-ui`：**`3e8727dcc0e20b16b98775a77be03c41cca4b77f`**（干净零改动）
  - `auto-down`：**`ec81459e1beb996235032d3f077124276cb858ab`**（干净零改动）
  - `auto-lang`：**`54839e8d9af03ca496ff109d856edf5dbe7ed819`**（干净零改动）
  - `auto-web`：**`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`**（干净零改动）
  - `auto-parser`：**`1f0973b43a43837f3229ef71b751ac5a1a14ff1c`**（干净零改动）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与 work 会话分离），严格遵守 review 阶段不修改任何实现或测试代码、不执行合入纪律；仅提交本审阅报告与计划文档状态/§6 回执（documentation-only 提交，保持 `reviewed_commit = 716db7f` 不变）。
- 亲测与实勘范围：
  - **全量 diff（`c85d4d6..716db7f`，19 文件 `+4400/-7`）逐文件审计**：完整审读 `src/back/flashcards.at`（2025 行）、`src/back/api.at` diff、`scripts/autoflash-client.ts`（1361 行）、`gen/front/vue/src/autoflash.ts`（`diff -q` 逐字节一致）、`src/front/flashcards_panel.at`、`src/front/{editor_store,pkm_util,app}.at` diff（`app.at` = `9596` 行 `< 9700`）、`scripts/regen-vue.mjs` diff、SD-01（`docs/specs/editor-host-capabilities.md` §1.28）、SD-02（`docs/specs/editor-safety.md` §19）及 `tests/default-editor/073/`。核实 `.wt/jade-073/` 内 5 个上游仓、`vendor/themes` 与 legacy `specs.json` 100% 干净零改动。
  - **定向套件与相邻回归独立复跑**（`PATH="/usr/lib/chatgpt/resources:$PATH"` Node v24，`AUTO_JADE_073_PORT=9737 AUTO_JADE_073_FRONT_PORT=7381`）：
    - `--plan 073` 连续 2 轮实测：**2/2 全绿（0 抖动）**（`073-v01` 47/47 `243 ms / 227 ms`；`073-v02` 29/29 `4570 ms / 4446 ms`，全案 `<= 10000 ms`）。
    - `--plan 072` 连续 2 轮回归：**2/2 全绿**（`072-v01` 57/57 `211 ms / 226 ms`；`072-v02` 31/31 `4411 ms / 4400 ms`）。
    - `--plan 071` 连续 2 轮回归：**2/2 全绿**（`071-v01` 56/56 `507 ms / 510 ms`；`071-v02` 30/30 `3846 ms / 3869 ms`）。
  - **独立对抗探针**：运行 40 项后端与无头 Chromium 前端对抗探针（空工作区、代码围栏/行内反引号内 `#flashcard`/`#复习` 不触发挖空、4-tilde/4-backtick 嵌套围栏、空边/等号/双反引号/`:::`/多 `::` 语法陷阱、UTF-8 BOM+CRLF 行号、SM-2 下限 `130` 与上限 `350` 钳位、11 种非法输入零写盘、闰年 `2024-02-29`、5 种损坏 JSON 形态安全回退、翻面前按 `1`–`4`、`<select>`/外部 `<input>`/外部 `[role="dialog"]` 键盘隔离、卡组名/挖空/正反面 XSS 防护与源文档零写盘），结果 **37/40 PASS，3 项 FAIL（均指向阻断发现 `F-01`）**。
  - **视觉截图目视核验**：通过 `read_file` 逐张核验 `/home/zpm/autostack/plan-artifacts/plan-073/v01-autoflash-{dark,light}.png`，对照设计图 `docs/plans/attachments/designs/073-autoflash-spaced-repetition-cards.jpg`。
- 未运行范围（如实保留）：
  - 原生 AV 桌面窗口（Iced）的 AutoFlash 复习舞台与多行块级问答语法不在本轮范围内，已在 SD-01 已知未覆盖限制中如实声明。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-073/`；审阅前全部 6 仓 `git status --short` 干净。

| 仓 | 分支 | 基点 | 受审 HEAD (`reviewed_commit`) | 改动范围核查 |
| --- | --- | --- | --- | --- |
| `auto-jade` | `plan-073-dev` | `c85d4d6` | **`716db7fcdbcd86b2cd892566ec4d1552bff5f234`** | 19 文件 `+4400/-7`；`src/front/app.at` = `9596` 行（`< 9700`）；`gen/front/vue/src/autoflash.ts` 与 `scripts/autoflash-client.ts` 逐字节一致；**零改 `vendor/themes`、零写 legacy `specs.json`** |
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
| **AC-02 / V-02（T-02）** AutoFlash 沉浸式工作台、浮层互斥、XSS 防护、跳源与键盘/焦点隔离 | **FAIL（见 `F-01`）** | Ribbon `.jade-ribbon-flashcards`、`Ctrl+Shift+R`、视图菜单、`Ctrl+Shift+P` 唤起正常；与全部 13 个主区浮层（Pub/Graph/Base/Tpl/Canvas/Health/Calendar/Hybrid/Tasks/Slides/Mindmap/Pulse/Migrate）双向互斥完整；卡组名/挖空/正反面全量 `escapeHtml` 实测零 XSS；`第 L 行 ↗` 跳源精准且 `active_dirty === false`；外部 `<input>`、`<select>`、`[role="dialog"]` 键盘避让通过；**但存在阻断缺陷 `F-01`**：从 `.cm-content` 按 `Ctrl+Shift+R` 打开后，`.cm-content` 未失焦且未聚焦浮层，翻面前按 `1`–`4`（或未拦截键）直接写入隐藏的 `.cm-content` 文档缓冲区，导致文档变脏并落盘草稿。 |
| **T-03 测试稳定性、零回归、体量红线与视觉验收** | **PARTIAL（待 `F-01` 补测）** | 既有 `--plan 073` 2/2（`wallMs <= 4570 ms`）、`--plan 072` 2/2、`--plan 071` 2/2 全部通过；`src/front/app.at` = `9596` 行（`< 9700`）；`gen/front/vue/src/autoflash.ts` 与 `scripts/autoflash-client.ts` 逐字节一致；暗/亮截图目视通过（详见 §5）；但 `073-v02` 尚未覆盖 `F-01`（打开浮层后失焦 `.cm-content` + 翻面前按 `1`–`4` 零改文档/零草稿 + `<select>`/外部输入键盘隔离），需随修复补齐。 |
| **SD-01 / SD-02 规范增量** | **冻结一致** | `docs/specs/editor-host-capabilities.md` §1.28 与 `docs/specs/editor-safety.md` §19 契约描述准确完整；legacy `specs.json` 零写入。 |

## 4. 实测记录

### 4.1 定向计划与相邻回归（独立复跑 @ `716db7f`）

命令前缀：`export PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_EXE=/home/zpm/autostack/auto-man/target/debug/auto CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-073/target`

| 套件 / 用例 | 轮次 | 断言（实测 / 下限） | wallMs | ≤ 10000 ms | 结果 |
| --- | --- | --- | --- | --- | --- |
| `073-v01-flashcards-sm2-backend` | Run 1/2 | 47/47（≥47） | `243 ms` | 是 | **PASS** |
| `073-v02-autoflash-review-vue` | Run 1/2 | 29/29（≥29） | `4570 ms` | 是 | **PASS** |
| `073-v01-flashcards-sm2-backend` | Run 2/2 | 47/47（≥47） | `227 ms` | 是 | **PASS** |
| `073-v02-autoflash-review-vue` | Run 2/2 | 29/29（≥29） | `4446 ms` | 是 | **PASS** |
| `072-v01-migrate-export-assets-backend` | 回归 1/2 | 57/57（≥46） | `211 ms` | 是 | **PASS** |
| `072-v02-automigrate-hub-vue` | 回归 1/2 | 31/31（≥30） | `4411 ms` | 是 | **PASS** |
| `072-v01-migrate-export-assets-backend` | 回归 2/2 | 57/57（≥46） | `226 ms` | 是 | **PASS** |
| `072-v02-automigrate-hub-vue` | 回归 2/2 | 31/31（≥30） | `4400 ms` | 是 | **PASS** |
| `071-v01-pulse-backend-analytics` | 回归 1/2 | 56/56（≥42） | `507 ms` | 是 | **PASS** |
| `071-v02-autopulse-dashboard-vue` | 回归 1/2 | 30/30（≥28） | `3846 ms` | 是 | **PASS** |
| `071-v01-pulse-backend-analytics` | 回归 2/2 | 56/56（≥42） | `510 ms` | 是 | **PASS** |
| `071-v02-autopulse-dashboard-vue` | 回归 2/2 | 30/30（≥28） | `3869 ms` | 是 | **PASS** |

### 4.2 独立对抗探针（@ `716db7f`，37/40 PASS，3 FAIL 均属 `F-01`）

| 组别 | 探针覆盖场景 | 结果 | 摘要 |
| --- | --- | --- | --- |
| **A（空工作区）** | 0 文档空工作区 `GET /api/flashcards_query` | **PASS (6/6)** | `ok=true, total_cards=0, decks=[], corrupt=false`，工作区与 `user_data_dir` 双零写盘 |
| **B（后端语法陷阱、BOM+CRLF、SM-2 极值、11 项非法输入与 5 种损坏 JSON）** | 围栏/行内反引号内 `#flashcard`/`#复习` 不激活挖空；4-tilde/4-backtick 嵌套围栏；` :: `/`Q :: `/` :: A`/`std::fs::read`/`a ::: b`/双反引号/`====`/`===`/`==   ==` 忽略；多 `::` 首次切分；引号/反斜杠/Tab RFC 8259 往返；UTF-8 BOM+CRLF 行号 5/6；11 项非法 `rating`/`card_id`/`date_override` 零写盘；闰日 `2024-02-29`；10 次 `rating=1` 下限 `130`、12 次 `rating=4` 上限 `350`；5 种损坏 JSON 回退；工作区 SHA-256 恒等 | **PASS (20/20)** | 后端解析、数学调度、输入守卫、损坏回退与零工作区写盘 100% 通过 |
| **C（前端键盘隔离、防误评、防后台编辑器穿透与全链路 XSS）** | `.cm-content` 聚焦下 `Ctrl+Shift+R` 开浮层后翻面前按 `1`–`4`；`<select>` 聚焦按 `Space`；外部 `<input>` 聚焦按 `Space`/`1`/`Escape`；外部 `[role="dialog"]` 拦截 `Space`；卡组目录名/挖空/正反面 `<img onerror>` XSS；`第 4 行 ↗` 跳源 | **FAIL (11/14)** | 未提前评分、`<select>`/外部输入/外部弹窗避让、全链路零 XSS、跳源零脏均 PASS；**但翻面前按 `1`–`4` 直接穿透写入后台 `.cm-content`（`main.md` 末尾被插入 `"1234"`、`active_dirty=true` 并触发 `.auto-jade/drafts/v1/d0001/c00001.*` 落盘），检出阻断缺陷 `F-01`** |

## 5. 视觉验收（明暗双主题实机截图）

逐张目视核验 `/home/zpm/autostack/plan-artifacts/plan-073/v01-autoflash-dark.png` 与 `v01-autoflash-light.png`，对照设计图 `docs/plans/attachments/designs/073-autoflash-spaced-repetition-cards.jpg`：
- **布局与层次还原度**：与设计图高度一致。顶栏依次呈现 `AutoFlash 间隔重复闪卡复习` 标题、翠绿 `零原文污染 · SM-2 独立存储` 徽章、卡组筛选下拉 `全部卡组 (4)`、语义色统计胶囊（`待复习 0` / `新卡 4` / `已掌握 0`）与 `ESC` 关闭钮；中央卡片具备清晰圆角与柔和阴影，顶栏左列 `问答卡 · 第 1 / 4 张`、右列 `核心规范.ad : 第 3 行 ↗` 溯源按钮；正面问题排版醒目，经居中 `答案` 胶囊分割后展示渐变绿边框背面答案框与 `EF 2.50 · 重复 0 次` 徽章；下方 4 档色阶评分卡（红 `1 重来`、琥珀 `2 困难`、发光绿 `3 良好`、蓝 `4 简单` 及预测间隔）对齐工整；底栏完整显示进度条、`今日进度 0 / 4` 与 `重置进度`。
- **暗/亮双主题对比度与可读性**：暗色主题深邃分层清晰，发光绿按钮与翠绿答案框无过曝；亮色主题背景纯净、卡片与文字对比度高、零暗色串色残留、无文字溢出或元素截断。

## 6. 发现与注记

### 阻断发现（Blocking）

- **`F-01`（高危 · 违背 PLAN-073 零文档污染与键盘/焦点隔离契约）**：从编辑器按 `Ctrl+Shift+R` 打开 AutoFlash 浮层后，隐藏在浮层下的 `.cm-content` 未失焦且未拦截穿透键击，导致翻面前按 `1`–`4`（或翻面后再次按 `Space`、按 `Backspace`/`Enter`/任意字符）直接修改当前打开的原文档缓冲区。
  - **受违背准则**：PLAN-073 §0/§3 零原文污染红线、AC-02 键盘隔离与焦点管理、SD-02 §19 第 1 条。
  - **可复现步骤与输入**：
    1. 在编辑器打开干净文档 `main.md`（`active_dirty === false`）并点击 `.cm-content` 获取焦点。
    2. 按 `Ctrl+Shift+R` 打开 AutoFlash 浮层（`.jade-flash-overlay` 可见，卡片处于未翻面状态 `data-revealed="false"`）。
    3. 按键盘 `1`、`2`、`3`、`4`。
  - **期望结果**：卡片保持未翻面、未评分；后台编辑器文档保持完全未修改（`store.active_dirty === false`、`store.active_body` 字节恒等、工作区 `.auto-jade/drafts/` 零草稿写入）。
  - **实际结果**：`document.activeElement` 仍停留在隐藏的 `DIV.cm-content cm-lineWrapping`；`1234` 被直接键入 `main.md` 文档末尾（`store.active_body` 变为 `...\n1234`），`store.active_dirty` 变为 `true`，并立即触发自动保存草稿写入 `.auto-jade/drafts/v1/d0001/c00001.{body,meta,orig}`。若用户随后保存，原文将被闪卡操作静默污染。
  - **根因定位**：
    - `scripts/autoflash-client.ts` L902–911（`onOpenOrRefresh`）与 L1278（`.jade-flash-shell`）：与同级浮层 `scripts/slides-mindmap-client.ts`（L1132–1157 立即 `document.activeElement.blur()` + `tabindex="-1"` + `shell.focus({ preventScroll: true })`）及 `scripts/autopulse-client.ts`（L940, L1292）不同，`AutoFlashEngine` 打开时未对后台 `.cm-content` 失焦，也未把焦点移入 `.jade-flash-shell`。
    - `scripts/autoflash-client.ts` L1064–1097（`handleKeydown`）：当 `!this.revealed` 时按 `1`–`4`（或 `this.revealed` 时再按 `Space`，或 `this.reviewing` 在途时按键）均直接 `return false` 放行，使事件落入仍处于聚焦状态的 `.cm-content`。
  - **涉及文件**：
    - `scripts/autoflash-client.ts`（及同步生成的 `gen/front/vue/src/autoflash.ts`）
    - `tests/default-editor/073/v02-autoflash-review-vue.test.mjs`
  - **最小修复与复验要求**：
    1. 在 `scripts/autoflash-client.ts` 中为 `.jade-flash-shell` 增加 `tabindex="-1"`（及 `:focus { outline: none; }`），并在 `onOpenOrRefresh(true)` 打开瞬间立即 `blur()` 后台 `.cm-editor` 焦点并调用 `shell.focus({ preventScroll: true })`（切换卡组 `deckSel.blur()` 后同样把焦点收归 `.jade-flash-shell`）。
    2. 在 `handleKeydown(e)` 中加固兜底：当 AutoFlash 打开且未命中外部弹窗/外部可编辑输入时，翻面前按 `1`–`4`、翻面后按 `Space`、或在途 `reviewing` 时按 `1`–`4` 均 `preventDefault()` + `stopPropagation()` 静默吸收（不评分且绝不透传给后台 `.cm-editor`）。
    3. 重新运行 `node scripts/regen-vue.mjs` 保证 `gen/front/vue/src/autoflash.ts` 与 `scripts/autoflash-client.ts` 逐字节一致。
    4. 在 `tests/default-editor/073/v02-autoflash-review-vue.test.mjs` 中新增针对 `F-01` 的回归断言：点击 `.cm-content` → `Ctrl+Shift+R` 打开 → 验证 `activeElement` 不在 `.cm-editor` 内 → 翻面前按 `1`–`4` 与翻面后再按 `Space` → 断言卡片未误评、`active_dirty === false`、`active_body` 恒等且 `.auto-jade/drafts/` 零写入；同时断言 `<select>` / 外部 `<input>` 聚焦时 `Space`/`1` 不被吞噬。
    5. 复跑 `AUTO_JADE_073_PORT=9737 AUTO_JADE_073_FRONT_PORT=7381 node scripts/editor-check.mjs --plan 073` 连续 2 轮全绿（`wallMs <= 10000 ms`），随后交 T-04 聚焦复审。

### 非阻断注记（Non-blocking）

- **`N-01`（动作声明快捷键元数据补齐）**：`src/front/app.at` L200 的 `action (id: "view.flashcards", ...)` 未写 `shortcut: "Ctrl+Shift+R"`（菜单项 L209 与 `src/front/pkm_util.at` L434 均已声明），与上方 `view.pulse` 的写法略有出入；可在修复 `F-01` 时顺手补齐（非阻断）。

## 7. 文档增量与后续闭环门

- **SD-01 / SD-02**：`docs/specs/editor-host-capabilities.md` §1.28 与 `docs/specs/editor-safety.md` §19 已落盘并与当前契约一致，legacy `specs.json` 零修改。
- **下一步动作**：计划状态回退至 `executing`（重开 `T-02`、`T-03`），由 `work` 修复 `F-01` 并补齐回归测试后发起 T-04 Round 2 聚焦复审；复审 `pass` 后由 T-05 完成 fast-forward 合入、归档与 `.wt/jade-073` 清理。
