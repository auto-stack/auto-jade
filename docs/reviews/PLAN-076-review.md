# PLAN-076 独立终审（T-04 · Final Review）

- plan_id: PLAN-076 · plan_revision: 1 · feature_name: AutoQuery 文档内嵌实时动态查询块（```` ```autoquery ```` 活视图 + 无代码查询构建器）
- review_scope: **final**（Round 1）
- verdict: **`needs_fix`**（受审实现提交 **`21da313`**；独立终审检出 **4 条可复现阻断缺陷 `F-01`–`F-04`**，需定向修复后重跑终审。全量代码审计、2 轮定向套件复跑、相邻回归及独立 HTTP/Playwright 对抗探针确认：整体架构与核心安全防线扎实——`POST /api/autoquery_eval` 对工作区与 `<user_data_dir>` 全程 100% 零写盘，严格跳过外部/内部/悬空软链、点目录/点文件及非 UTF-8 文件，严格跳过 BOM+CRLF YAML Frontmatter、4 反引号/5 波浪号围栏、多反引号行内代码与转义 `\[[`，负值比较与全非数值/零匹配 `metric_field` 零除零、`limit` 钳位 `[1, 200]`、CJK 目录/关键词与越界/畸形 DSL 结构化报错全部通过；前端内嵌水合在阅读/预览/分屏/块级富文本 4 视图可用且零改写 `.cm-editor` 与文档字节、零脏标，全量 `escapeHtml` 彻底阻断 title/status/owner/tag/task/error XSS 载荷，构建器开启即离焦 `.cm-content` 并聚焦 `.jade-query-shell`（点击前键入零泄漏零草稿），只读/预览/块级富文本三态均拦截写入，全部 16 个主区浮层双向互斥 **16/16 PASS**，3 张实机截图高保真通过，`src/front/app.at` = `9258` 行 `< 9500`，`gen/front/vue/src/autoquery.ts` 与 `scripts/autoquery-client.ts` 逐字节一致，`vendor/themes` 与 `specs.json` 零改动；`--plan 076` 连续 2 轮 2/2 PASS、`--plan 075` 与 `--plan 074` 均 2/2 PASS 零回归。但实机对抗探针检出 4 处真实缺陷：① **`F-01`** 外部 `<input>` 聚焦时按 `Escape` 被 AutoQuery 捕获阶段监听器劫持并误关浮层；② **`F-02`** 任务行跳源调用不存在的 `bridge.revealOffset` 且未向 `bridge.setSelection` 传 `reveal=true`，长文档跳至第 66 行时视口停留在 `scrollTop=0` 无法看见目标行；③ **`F-03`** `insertDslBlockIntoEditor` 未对 `bridge.getSelection(key)` 返回的 JSON 字符串执行 `JSON.parse`，导致始终忽略当前光标位置、盲目追加到文档末尾；④ **`F-04`** `aq_extract_line_tags` 无条件剥离任意行首 `#`，导致行首行内标签（如 `#starttag #secondtag`）的首个标签被静默丢弃。重开 T-01/T-02/T-03 定向修复并补齐回归断言。）
- 审阅日期：2026-12-26（Round 1 @ `21da313` → **`needs_fix`**）
- reviewed_commit：
  - `auto-jade`：**`21da3136772cf8dd325b577cc025069ee1463a3f`**（分支 `plan-076-dev`，基点 `c76739a`）
  - `auto-ui`：**`22a0b9660f86c31e0555c56eed6b57baa43f91b8`**（PLAN-076 零改动）
  - `auto-down`：**`ec81459e1beb996235032d3f077124276cb858ab`**（PLAN-076 零改动）
  - `auto-lang`：**`44456e39a8d86aa7abe520ed4d4e5846d5cae546`**（PLAN-076 零改动）
  - `auto-web`：**`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`**（PLAN-076 零改动）
  - `auto-parser`：**`1f0973b43a43837f3229ef71b751ac5a1a14ff1c`**（PLAN-076 零改动）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与 work 会话分离），严格遵守 review 阶段不修改任何生产代码或测试代码、不执行合入纪律；仅提交本审阅报告与计划文档回执（documentation-only 提交，保持 `reviewed_commit = 21da313` 不变）。
- 亲测与实勘范围：
  - **全量 diff 逐文件审计（`c76739a..21da313`，17 个文件 `+6359 / -8`）**：通读 `src/back/autoquery.at`（2626 行）、`scripts/autoquery-client.ts`（2526 行）、`src/front/autoquery_panel.at`（25 行），核查 `src/back/api.at`、`src/front/{app,editor_store,pkm_util}.at`、`scripts/regen-vue.mjs`、`docs/specs/editor-host-capabilities.md` §1.31、`docs/specs/editor-safety.md` §22 与 `tests/default-editor/076/`（`v01` 72 条断言、`v02` 29 条断言）。核实 `src/front/app.at` = `9258` 行（`< 9500`）、`gen/front/vue/src/autoquery.ts` 与 `scripts/autoquery-client.ts` `cmp -s` 逐字节一致、`vendor/themes` 与 `specs.json` 零改动。
  - **定向套件与相邻回归独立复跑**（`PATH="/usr/lib/chatgpt/resources:$PATH"`，`AUTO_EXE=/home/zpm/autostack/auto-man/target/debug/auto`，`CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-076/target`，`AUTO_UI_TOOL_BIN=/home/zpm/autostack/.wt/jade-076/target/debug/auto-ui-tool`）：
    - `--plan 076`（`AUTO_JADE_076_PORT=9767 AUTO_JADE_076_FRONT_PORT=7681`）连续 2 轮实测 **2/2 PASS（0 抖动）**：Run 1 (`076-v01` 72/72 in `241 ms`，`076-v02` 29/29 in `4392 ms`)；Run 2 (`076-v01` 72/72 in `210 ms`，`076-v02` 29/29 in `4290 ms`)，全案 `<= 10000 ms`。
    - 相邻回归 `--plan 075`（`075-v01` 82/82 in `552 ms`，`075-v02` 35/35 in `5531 ms`）与 `--plan 074`（`074-v01` 62/62 in `277 ms`，`074-v02` 27/27 in `4901 ms`）均 **2/2 PASS，零回归**。
  - **独立 HTTP + Playwright 对抗探针（临时脚本，跑毕即删并确认工作树干净）**：
    - 后端 HTTP 探针（A1 空库 + A2 极限扫描/解析/安全）：**34/35 PASS**，检出 **`F-04`**（行首 `#starttag` 丢失）。
    - 前端 Playwright 探针（B1–B15，覆盖 Source 免疫、4 视图水合、XSS 压力、`编辑查询` 回填、长文档第 66 行任务跳源、开启未点击直接键入零泄漏、命令面板与外部 `<input>` Escape 守卫、只读/预览/块级富文本三态插入拦截、全部 16 个主区浮层双向互斥、光标位插入）：**13/17 PASS**，其中 3 条为真实阻断缺陷 **`F-01`、`F-02`、`F-03`**（另 B5 在 Run 1 通过，Run 2 因探针仅等待首个异步块即计总数呈 `hosts: 2`，属多块串行异步水合时序，非阻断）。
  - **视觉截图目视核验**：通过 `read_file` 逐张核验 `/home/zpm/autostack/plan-artifacts/plan-076/v02-autoquery-embed-dark.png`、`v01-autoquery-dark.png` 与 `v01-autoquery-light.png`，对照设计图 `docs/plans/attachments/designs/076-autoquery-live-embedded-queries.jpg`。
- 未运行范围（如实保留）：
  - 原生 AV 桌面窗口（Iced）的内嵌 AutoQuery 活卡片与构建器浮层不在本轮范围内，已在 SD-01 已知未覆盖限制中如实声明。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-076/`；审阅后清理临时探针脚本，仅提交文档更改。

| 仓 | 分支 | 基点 | 受审 HEAD (`reviewed_commit`) | 改动范围核查 |
| --- | --- | --- | --- | --- |
| `auto-jade` | `plan-076-dev` | `c76739a` | **`21da3136772cf8dd325b577cc025069ee1463a3f`** | `src/front/app.at` = `9258` 行（`< 9500`）；`gen/front/vue/src/autoquery.ts` 与 `scripts/autoquery-client.ts` 逐字节一致；**零改 `vendor/themes`、零写 `specs.json`** |
| `auto-ui` | detached `HEAD` | `22a0b966` | **`22a0b9660f86c31e0555c56eed6b57baa43f91b8`** | 只读零改动 |
| `auto-down` | detached `HEAD` | `ec81459e` | **`ec81459e1beb996235032d3f077124276cb858ab`** | 只读零改动 |
| `auto-lang` | `master` | `44456e39` | **`44456e39a8d86aa7abe520ed4d4e5846d5cae546`** | PLAN-076 零改动（仅含环境既有 2 项运行时未提交修改） |
| `auto-web` | detached `HEAD` | `f5ea2536` | **`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`** | PLAN-076 零改动（仅含环境既有 `pnpm-lock.yaml` 未跟踪项） |
| `auto-parser` | detached `HEAD` | `1f0973b4` | **`1f0973b43a43837f3229ef71b751ac5a1a14ff1c`** | 只读零改动 |

- 前置依赖：`depends_on: [PLAN-075]` 已在基线内，`--plan 075` 与 `--plan 074` 独立复跑均 2/2 PASS 零回归。
- 语义基线：PLAN-076 r1（`docs/plans/076-autoquery-live-embedded-queries.md`）§0/§2/§3 核心规格与 SD-01/SD-02、§4 测试设计、§5 执行步骤。

## 3. 验收 → 证据映射

| 验收项 | 状态 | 实测与核查摘要 |
| --- | --- | --- |
| **AC-01 / V-01（T-01）** `POST /api/autoquery_eval` 纯只读求值、安全校验与扫描器 | **FAIL（检出 `F-04`）** | 零写盘（空库/有效/非法查询对 `ws` 与 `userDataDir` 均 0 写入）、跳过外部/内部/悬空软链与点目录/点文件/非 UTF-8、BOM+CRLF FM、4 反引号/5 波浪号围栏、多反引号行内代码、转义 `\[[`、`view`/`from`/`-path` 穿越与反斜杠拦截、负值比较与聚合、全非数值与零匹配 `metric_field` 零除零、`limit` 钳位 `[1, 200]`、CJK 目录/关键词与 13 类畸形 DSL 结构化报错全部通过；**但 `aq_extract_line_tags` 无条件剥离行首 `#`，导致行首行内标签 `#starttag` 被静默丢弃（`F-04`）**。 |
| **AC-02 / V-02（T-02）** 文档内嵌活视图水合器（Preview / Reading / Split / Block Rich） | **FAIL（检出 `F-02`）** | Source 视图 100% 零水合零脏标零改写；Reading / Preview / Split / Block Rich 4 视图均可正确水合；`table`/`list`/`tasks`/`metrics` + 琥珀诊断卡正常呈现；全量 `escapeHtml` 彻底阻断 title/status/owner/tag/task/error XSS 与 `javascript:` 链接；`编辑查询` 正确按当前块 DSL 预填构建器；**但点击 `tasks` 视图任务行跳源调用不存在的 `bridge.revealOffset` 且未传 `reveal=true`，长文档跳至第 66 行时视口停在 `scrollTop=0` 无法看见目标任务（`F-02`）**。 |
| **AC-02 / V-02（T-02）** 无代码可视化查询构建器、焦点/Escape 守卫、光标位单步撤销插入与 16 浮层互斥 | **FAIL（检出 `F-01`、`F-03`）** | 开启即离焦 `.cm-content` 并聚焦 `.jade-query-shell`（点击前键入 `LEAKTEST`/Backspace/Enter/Space 零泄漏零草稿）；只读/预览/块级富文本三态均阻断写入并提示警告横幅；单步 `Ctrl+Z` 撤销正常；全部 16 个主区浮层双向互斥 **16/16 PASS**；命令面板内按 `Escape` 正常避让；**但外部 `<input>` 聚焦时按 `Escape` 被捕获阶段监听器劫持并误关构建器（`F-01`），且 `insertDslBlockIntoEditor` 未解析 `bridge.getSelection` JSON 字符串导致始终忽略光标位置、盲目追加至文档末尾（`F-03`）**。 |
| **T-03 测试稳定性、零回归、体量红线与视觉验收** | **PASS（待补回归）** | `--plan 076` 连续 2 轮 2/2 PASS（`v01` 72/72 `241/210 ms`，`v02` 29/29 `4392/4290 ms`，均 `<= 10000 ms`）；`--plan 075` 与 `--plan 074` 均 2/2 PASS 零回归；`app.at` = `9258` 行 `< 9500`；`autoquery.ts` 与 `autoquery-client.ts` 逐字节一致；3 张视觉截图目视通过（详见 §5）。待随 `F-01`–`F-04` 修复补充对应回归断言。 |
| **SD-01 / SD-02 规范增量** | **待复审冻结** | `docs/specs/editor-host-capabilities.md` §1.31 与 `docs/specs/editor-safety.md` §22 契约文本完备且与设计目标一致；待 `F-01`–`F-04` 修复并通过 Round 2 复审后正式冻结；`specs.json` 零修改。 |

## 4. 实测记录

### 4.1 定向计划与相邻回归（独立复跑）

命令前缀：`export PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_EXE=/home/zpm/autostack/auto-man/target/debug/auto CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-076/target AUTO_UI_TOOL_BIN=/home/zpm/autostack/.wt/jade-076/target/debug/auto-ui-tool`

| 套件 / 用例 | 轮次 / 基线 | 断言（实测 / 下限） | wallMs | ≤ 10000 ms | 结果 |
| --- | --- | --- | --- | --- | --- |
| `076-v01-autoquery-backend` | Round 1 · Run 1/2 (`21da313`) | 72/72（≥72） | `241 ms` | 是 | **PASS** |
| `076-v02-autoquery-live-vue` | Round 1 · Run 1/2 (`21da313`) | 29/29（≥29） | `4392 ms` | 是 | **PASS** |
| `076-v01-autoquery-backend` | Round 1 · Run 2/2 (`21da313`) | 72/72（≥72） | `210 ms` | 是 | **PASS** |
| `076-v02-autoquery-live-vue` | Round 1 · Run 2/2 (`21da313`) | 29/29（≥29） | `4290 ms` | 是 | **PASS** |
| `075-v01-citations-backend` | 相邻回归 (`21da313`) | 82/82（≥82） | `552 ms` | 是 | **PASS** |
| `075-v02-autocite-workbench-vue` | 相邻回归 (`21da313`) | 35/35（≥35） | `5531 ms` | 是 | **PASS** |
| `074-v01-snapshots-backend` | 相邻回归 (`21da313`) | 62/62（≥62） | `277 ms` | 是 | **PASS** |
| `074-v02-autosnap-timeline-vue` | 相邻回归 (`21da313`) | 27/27（≥27） | `4901 ms` | 是 | **PASS** |

### 4.2 独立对抗探针（Round 1 @ `21da313`）

| 组别 | 探针覆盖场景 | 结果 | 摘要 |
| --- | --- | --- | --- |
| **A1（空库与零写盘）** | 0 文档空库执行 `metrics`（含 `metric_field`）、空查询、越界查询并校验目录快照 | **PASS (4/4)** | 零除零、结构化错误、严格零写盘 |
| **A2（扫描、解析与边界对抗）** | 外部文件/外部目录/内部目录/悬空软链、点文件/点目录、非法 UTF-8；BOM+CRLF+4 反引号/5 波浪号/多反引号/转义 `\[[`；行首 `#starttag`；嵌套标签 `#dev/rust` 与 `tag!=`；CJK 目录/关键词、Emoji、带引号逗号 `contains`；负数比较与聚合；全非数值 `metric_field`；`limit` `-5`/`9999` 钳位；13 类畸形 DSL；零写盘 | **30/31（1 FAIL：`F-04`）** | 除行首 `#starttag` 被剥离丢失外，其余 30 项全部通过且严格零写盘 |
| **B1–B6（4 视图水合、XSS 与编辑回填）** | Source 零水合零脏标；Reading 4 视图（table/list/tasks/metrics）+ 诊断卡 + 6 向量 XSS 零执行；Preview/Split/Block Rich 水合；点击内嵌卡片「编辑查询」按该块 DSL 预填构建器 | **PASS（B1–B4, B6 全绿；B5 R1 PASS / R2 异步多块时序 `hosts=2`）** | 零 XSS、零改写、编辑回填准确 |
| **B7（长文档任务行跳源）** | 点击第 66 行任务跳转按钮（文档 `scrollHeight=2028`, `clientHeight=437`），验证光标行号与视口滚动 | **1/2（1 FAIL：`F-02`）** | 光标到第 66 行，但 `.cm-scroller.scrollTop === 0`（未滚动视口） |
| **B8–B15（焦点隔离、Escape、只读阻断、16 浮层互斥、光标位插入）** | 开启未点击键入零泄漏零草稿；命令面板与外部侧栏 `<input>` Escape 守卫；Preview/Block Rich 写入阻断；全部 16 个浮层双向互斥（16/16）；光标置文档首行（offset 0）点击插入；磁盘 SHA-256 与 0 `pageerror` | **8/10（2 FAIL：`F-01`、`F-03`）** | 16/16 互斥、零泄漏与零 `pageerror` 通过；检出外部 `<input>` Escape 劫持（`F-01`）与忽略光标位置始终追加 EOF（`F-03`） |

## 5. 视觉验收（明暗双主题实机截图）

逐张目视核验 `/home/zpm/autostack/plan-artifacts/plan-076/v02-autoquery-embed-dark.png`、`v01-autoquery-dark.png` 与 `v01-autoquery-light.png`，对照设计图 `docs/plans/attachments/designs/076-autoquery-live-embedded-queries.jpg`：
- **文档内嵌活卡片（`v02-autoquery-embed-dark.png`）**：阅读模式内嵌渲染与设计图左侧高度还原——左侧翠绿装饰竖条、顶栏 `⚡ AutoQuery · 实时同步 · 4 篇文档` 翠绿胶囊与 `↻ 刷新` / `⚙ 编辑查询` 动作按钮、4 格 KPI 汇总条（`文档数 4` / `总字数 169` / `待办完成 70%` / `高优先级 3`）、交互表格呈现天蓝可点击文档标题、语义状态胶囊（`进行中` 翠绿 / `待评审` 琥珀 / `已完成` 灰蓝）、优先级着色、`#pkm`/`#core` 标签芯片与进度条；含 `<img onerror=...>` 的 XSS 测试标题以纯文本完整转义展示、零执行。
- **无代码查询构建器（`v01-autoquery-dark.png` / `v01-autoquery-light.png`）**：与设计图右侧高度一致——顶栏闪电徽章、`AutoQuery 无代码查询构建器` 标题与 `ESC` 关闭钮；左栏依次展示 4 段视图切换胶囊（`表格 Table` 翠绿激活）、数据源范围下拉+输入框、可增删筛选芯片（`status=in-progress ×` / `tag=#pkm ×`）与快速添加行、显示字段复选网格、排序/条数/指标/分组控件、暗底等宽高亮 `Live DSL Preview` 代码框及底部 `复制查询源码` / 翠绿 `插入查询块到当前文档` 双按钮；右栏实时呈现工作区求值活卡片与 KPI 汇总。暗色深邃精致、亮色干净清晰且对比度充足，无文字截断或错位，视觉验收通过。

## 6. 阻断发现（Open Blocking Findings）

**当前未闭环阻断发现：4 条（`F-01`–`F-04`）。**

### F-01（阻断 · High）— 外部 `<input>` 与弹窗未纳入 `Escape` 守卫，导致捕获阶段劫持按键并误关构建器
- **位置**：`scripts/autoquery-client.ts:1645-1653`（`isExternalModalFocused`）、`scripts/autoquery-client.ts:1737-1750`（`window.addEventListener('keydown', ..., true)`）
- **根因**：`isExternalModalFocused()` 仅判断 `ae.closest('.jade-cmd-palette, .jade-tpl-modal, .jade-hybrid-shell, .jade-snap-shell, .jade-cite-shell, [role="dialog"]')`，未参照 `scripts/autocite-client.ts:1533-1558` 检查：
  1. 位于 `.jade-query-overlay`（及 `.cm-editor`）之外的外部输入控件（`INPUT` / `TEXTAREA` / `SELECT` / `isContentEditable`）；
  2. `app?.cmd_open`、`st?.doc_find_open` 与 `[role="alertdialog"]`；
  3. 修饰键（`e.ctrlKey || e.metaKey || e.altKey`）。
- **实测复现（探针 `B10`）**：打开 AutoQuery 构建器后，将焦点移至左侧边栏搜索 `<input>` 并按 `Escape`，捕获阶段监听器直接执行 `e.preventDefault(); e.stopPropagation(); ActAutoQueryClose()`，误关 AutoQuery（`autoquery_open` 变为 `false`）。
- **修复建议**：将 `isExternalModalFocused(e?: KeyboardEvent)` 对齐 `scripts/autocite-client.ts:1533-1558`，检查 `app?.cmd_open`、`st?.doc_find_open`、可见 `[role="dialog"], [role="alertdialog"]`，以及不在 `.jade-query-overlay` 且不在 `.cm-editor` 内的 `INPUT`/`TEXTAREA`/`SELECT`/`isContentEditable` 目标，并在 `keydown` 处理器中放行修饰键组合。

### F-02（阻断 · Medium/High）— 任务行跳源调用不存在的 `bridge.revealOffset`，长文档跳转后视口未滚动
- **位置**：`scripts/autoquery-client.ts:1787-1795`（`openDocAtLine`）
- **根因**：代码调用 `bridge.setSelection(key, rng.from, rng.from)`（省略第 4 参数 `reveal`，默认为 `false`），随后检查 `typeof bridge.revealOffset === 'function'`。但 `gen/front/vue/src/lib/editorBridge.ts:2215-2239` 暴露的方法是 `setSelection(key, anchor, head, reveal)` 与 `revealRange(key, from, to)`，**并不存在 `revealOffset`**。
- **实测复现（探针 `B7`）**：在 `tasks` 视图点击位于第 66 行的任务跳源按钮（`scrollHeight = 2028`，`clientHeight = 437`），光标虽定位到 `{ line: 66, col: 1 }`，但 `.cm-scroller.scrollTop` 始终为 `0`（`firstVisibleLine = 0`），目标行完全处于视口之外。
- **修复建议**：改为 `bridge.setSelection(key, rng.from, rng.from, true)` 并调用 `bridge.revealRange?.(key, rng.from, rng.to)` 与 `bridge.focus?.(key)`，确保切回源码后既定位精确行又将目标行滚动至视口中央。

### F-03（阻断 · Medium/High）— `insertDslBlockIntoEditor` 未解析 `bridge.getSelection` 返回的 JSON 字符串，始终忽略光标位置追加到文末
- **位置**：`scripts/autoquery-client.ts:1866-1875`（`insertDslBlockIntoEditor`）
- **根因**：`codeEditorGetSelection(key)`（`gen/front/vue/src/lib/editorBridge.ts:1341-1366`）返回 JSON 字符串（如 `'{"status":"ok","from":0,"to":0,...}'`），而非对象。`insertDslBlockIntoEditor` 直接判断 `if (sel && typeof sel.from === 'number' && typeof sel.to === 'number')`，条件恒为 `false`，导致永远回退到 `from = body.length; to = body.length`。
- **实测复现（探针 `B15`）**：将源码光标置于文档开头（offset `0`），打开构建器并点击「插入查询块到当前文档」，查询块未插入光标处，而是被错误追加至文档末尾。
- **修复建议**：对 `sel` 执行 `const parsed = typeof sel === 'string' ? JSON.parse(sel) : sel`，校验 `parsed && parsed.status !== 'unmounted' && typeof parsed.from === 'number' && typeof parsed.to === 'number'` 并钳位到 `[0, body.length]`。

### F-04（阻断 · Medium）— `aq_extract_line_tags` 无条件剥离行首 `#`，静默丢弃行首行内标签
- **位置**：`src/back/autoquery.at:1159-1166`（`aq_extract_line_tags`）
- **根因**：`if trimmed.starts_with("#")` 无条件跳过前导空白和全部连续 `#`，未核验其是否符合 CommonMark ATX 标题语法（1–6 个 `#` 后紧跟空格/制表符或行尾）。因此正文行以标签开头（如 `#starttag #secondtag` 或单独一行的 `#pkm`）时，首个 `#` 被剥离，导致首个标签从 `doc.tags` 与 `where: tag=...` 查询中静默丢失。
- **实测复现（探针 `A2`）**：文档正文行 `#starttag #secondtag` 仅抽取出 `secondtag`，`starttag` 丢失（返回 `tags: ["dev/rust", "secondtag", "tasktag"]`）。
- **修复建议**：先扫描前导空白后的连续 `#` 计数 `hashes` 至位置 `after_hashes`，仅当 `hashes >= 1 && hashes <= 6 && (after_hashes == n || line.sub(after_hashes, after_hashes + 1) == " " || line.sub(after_hashes, after_hashes + 1) == "\t")` 时才将 `start = after_hashes`（跳过 ATX 标题前缀），否则保留 `start = 0` 使行首 `#tag` 正常被抽取。

## 7. 返工交接要求（Next: `work` → Round 2 Focused Re-Review）

1. 在 `src/back/autoquery.at` 修复 `F-04`，在 `scripts/autoquery-client.ts` 修复 `F-01`、`F-02`、`F-03`，重新运行 `node scripts/regen-vue.mjs` 并重编后端（确保 `gen/front/vue/src/autoquery.ts` 与 `scripts/autoquery-client.ts` 逐字节一致）。
2. 在 `tests/default-editor/076/v01-autoquery-backend.test.mjs` 与 `v02-autoquery-live-vue.test.mjs` 中补齐 `F-01`–`F-04` 回归断言（行首 `#tag` vs ATX `# Heading`、长文档任务跳源验证 `scrollTop > 0`、外部 `<input>` Escape 不误关构建器、光标 offset 0 插入位校验）。
3. 重跑 `--plan 076` 连续 2 轮全绿（`wallMs <= 10000 ms`），提交修复后交由 T-04 执行 Round 2 聚焦复审。
