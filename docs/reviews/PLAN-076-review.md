# PLAN-076 独立终审（T-04 · Final Review）

- plan_id: PLAN-076 · plan_revision: 1 · feature_name: AutoQuery 文档内嵌实时动态查询块（```` ```autoquery ```` 活视图 + 无代码查询构建器）
- review_scope: **final**
- verdict: **`pass`**（Round 2 聚焦复审通过，受审实现提交 **`406b191`**；Round 1 检出的 4 条阻断缺陷 **`F-01`、`F-02`、`F-03`、`F-04` 及 `B5` 多块并发水合已全部验证闭环**。全量代码审计与两轮独立实测确认：纯只读 `POST /api/autoquery_eval` 对工作区与 `<user_data_dir>` 全程 100% 零写盘，严格跳过外部/内部/悬空软链、点目录/点文件及非 UTF-8 文件，严格跳过 BOM+CRLF YAML Frontmatter、4 反引号/5 波浪号围栏、多反引号行内代码与转义 `\[[`，Round 2 修正 `aq_extract_line_tags` 严格区分 CommonMark ATX 标题（`1..=6` 个 `#` 后接空白/EOL）后完整保留行首 `#starttag`/`#indentedtag`/CJK/Emoji 标签且绝不误拆 `## Heading` 或 `#######notheading`；负值比较与聚合、全非数值与零匹配 `metric_field` 零除零、`limit` 钳位 `[1, 200]`、CJK 目录/关键词与 13 类畸形 DSL 结构化报错全部通过；前端内嵌水合在 Reading / Preview / Split / Block Rich 4 视图全部可用（Round 2 改为 `Promise.all` + 单调 `hydrateSeq` 并发水合，Block Rich 5 块全量一次就绪）且零触碰 `.cm-editor` 与文档字节、零脏标；全量 `escapeHtml` 彻底阻断 title/status/owner/tag/task/error XSS 与 `javascript:` 链接；点击 `tasks` 视图长文档第 66 行跳源经 `setSelection(..., true)` + `revealRange` + `focus` 精准定位并滚动 `.cm-scroller.scrollTop > 0`；构建器开启即离焦 `.cm-content` 并聚焦 `.jade-query-shell`（点击前键入零泄漏零草稿），`isExternalModalFocused(e)` 与修饰键守卫彻底保护外部 `<input>`/命令面板/`Ctrl+Escape`/`Alt+Escape` 不误关构建器，只读/预览/块级富文本三态均阻断写入，`insertDslBlockIntoEditor` 正确 `JSON.parse` 选区字符串实现文首/文中/选区替换精确插入且单步 `Ctrl+Z` 完整撤销，全部 16 个主区浮层双向互斥 **16/16 PASS**；Round 2 专项对抗探针 **23/23 PASS（0 FAIL）**，独立复跑 `--plan 076` 连续 2 轮 **2/2 全绿（`076-v01` 77/77、`076-v02` 31/31，全案 `wallMs <= 10000 ms`）**，相邻回归 `--plan 075` 与 `--plan 074` 均 2/2 PASS 零回归；3 张明暗双主题实机截图目视高保真通过；SD-01 与 SD-02 规范增量冻结一致；`vendor/themes` 与 `specs.json` 零改动，`gen/front/vue/src/autoquery.ts` 与 `scripts/autoquery-client.ts` 逐字节一致，`src/front/app.at` = `9258` 行 `< 9500`，**0 条未闭环阻断发现**，可移交 T-05 归档合入。）
- 审阅日期：2026-12-26（Round 1 @ `21da313` → `needs_fix` 记录于 `3da9fd1`；Round 2 @ `406b191` → **`pass`**）
- reviewed_commit：
  - `auto-jade`：**`406b191cbff52255b8ed83b6a641ca8107da865e`**（分支 `plan-076-dev`，基点 `c76739a`；首轮受审提交 `21da3136772cf8dd325b577cc025069ee1463a3f`）
  - `auto-ui`：**`22a0b9660f86c31e0555c56eed6b57baa43f91b8`**（PLAN-076 零改动）
  - `auto-down`：**`ec81459e1beb996235032d3f077124276cb858ab`**（PLAN-076 零改动）
  - `auto-lang`：**`44456e39a8d86aa7abe520ed4d4e5846d5cae546`**（PLAN-076 零改动）
  - `auto-web`：**`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`**（PLAN-076 零改动）
  - `auto-parser`：**`1f0973b43a43837f3229ef71b751ac5a1a14ff1c`**（PLAN-076 零改动）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与 work 会话分离），严格遵守 review 阶段不修改任何生产代码或测试代码、不执行合入纪律；仅提交本审阅报告与计划文档状态/§6 回执（documentation-only 提交，保持 `reviewed_commit = 406b191` 不变）。
- 亲测与实勘范围：
  - **Round 1 全量 diff（`c76739a..21da313`，17 个文件 `+6359 / -8`）+ Round 2 修复 diff（`3da9fd1..406b191`，6 个文件 `+194 / -56`）逐文件审计**：完整审读 `src/back/autoquery.at`（含 Round 2 `aq_extract_line_tags` CommonMark ATX 标题守卫）、`src/back/api.at`、`scripts/autoquery-client.ts`（含 Round 2 `isExternalModalFocused(e)`、修饰键守卫、`openDocAtLine` `setSelection(..., true)`/`revealRange`/`focus`、`insertDslBlockIntoEditor` `JSON.parse(rawSel)` 与 `hydrateContainer` `Promise.all` 并发水合）及 `gen/front/vue/src/autoquery.ts`（`cmp -s` 逐字节一致）、`src/front/autoquery_panel.at`、`src/front/{app,editor_store,pkm_util}.at`（`app.at` = `9258` 行 `< 9500`）、`scripts/regen-vue.mjs`、SD-01（`docs/specs/editor-host-capabilities.md` §1.31）、SD-02（`docs/specs/editor-safety.md` §22）及 `tests/default-editor/076/`（`v01` 增至 77 条断言、`v02` 增至 31 条断言）。核实 `vendor/themes` 与 `specs.json` 100% 零改动，零修改任何上游仓。
  - **定向套件与相邻回归独立复跑**（`PATH="/usr/lib/chatgpt/resources:$PATH"`，`AUTO_EXE=/home/zpm/autostack/auto-man/target/debug/auto`，`CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-076/target`，`AUTO_UI_TOOL_BIN=/home/zpm/autostack/.wt/jade-076/target/debug/auto-ui-tool`）：
    - Round 2 `--plan 076`（`@ 406b191`，`AUTO_JADE_076_PORT=9767 AUTO_JADE_076_FRONT_PORT=7681`）连续 2 轮实测 **2/2 全绿（0 抖动）**：Run 1 (`076-v01` 77/77 in `305 ms`，`076-v02` 31/31 in `6623 ms`)；Run 2 (`076-v01` 77/77 in `267 ms`，`076-v02` 31/31 in `6165 ms`)，全案 `<= 10000 ms`。
    - Round 1 相邻回归（`@ 21da313`，Round 2 仅触及 `autoquery.at`、`autoquery-client.ts` 与 `076` 测试，未影响 `075`/`074`）：`--plan 075`（`075-v01` 82/82 in `552 ms`，`075-v02` 35/35 in `5531 ms`）与 `--plan 074`（`074-v01` 62/62 in `277 ms`，`074-v02` 27/27 in `4901 ms`）均 **2/2 全绿，零回归**。
  - **独立 HTTP + Playwright 对抗探针（临时脚本，跑毕即删并确认工作树干净）**：
    - Round 1（`@ 21da313`）：后端 34/35 PASS（检出 `F-04`），前端 13/17 PASS（检出 `F-01`、`F-02`、`F-03` 及 `B5` 异步时序）。
    - Round 2 聚焦对抗探针（`@ 406b191`）：**23/23 PASS（0 FAIL）**，全覆盖 `F-04`（行首 `#starttag #secondtag`、缩进 `#indentedtag`、CJK/Emoji 行首标签、ATX `#`/`##`/`######`/`###` 区分、`## Heading #inheading`、`#######notheading`、`#12345`、零写盘，10/10）、`B5`（Block Rich 5 块并发水合 4 卡+1 诊断卡且 `active_dirty=false`，1/1）、`F-02`（第 66 行跳源精确行号 + `.cm-scroller.scrollTop > 0` & `firstVisibleLine > 0`，1/1）、`F-01`（`Ctrl+Escape`/`Alt+Escape`、侧栏 `.jade-search-input` Escape、命令面板 Escape 与壳内纯 Escape 焦点归还，4/4）、`F-03`（offset 0、文中第 2 行前、选中 `PLACEHOLDER` 替换三场景及各自单步 `Ctrl+Z` 精确恢复，6/6）与 0 `pageerror`（1/1）。
  - **视觉截图目视核验**：通过 `read_file` 逐张核验 `/home/zpm/autostack/plan-artifacts/plan-076/v02-autoquery-embed-dark.png`、`v01-autoquery-dark.png` 与 `v01-autoquery-light.png`，对照设计图 `docs/plans/attachments/designs/076-autoquery-live-embedded-queries.jpg`。
- 未运行范围（如实保留）：
  - 原生 AV 桌面窗口（Iced）的内嵌 AutoQuery 活卡片与构建器浮层不在本轮范围内，已在 SD-01 已知未覆盖限制中如实声明。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-076/`；审阅后清理临时探针脚本并确认工作树仅含本轮文档改动。

| 仓 | 分支 | 基点 | 受审 HEAD (`reviewed_commit`) | 改动范围核查 |
| --- | --- | --- | --- | --- |
| `auto-jade` | `plan-076-dev` | `c76739a` | **`406b191cbff52255b8ed83b6a641ca8107da865e`** | `src/front/app.at` = `9258` 行（`< 9500`）；`gen/front/vue/src/autoquery.ts` 与 `scripts/autoquery-client.ts` 逐字节一致；**零改 `vendor/themes`、零写 `specs.json`** |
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
| **AC-01 / V-01（T-01）** `POST /api/autoquery_eval` 纯只读求值、安全校验与扫描器 | **PASS**（Round 2 闭环 `F-04`） | 零写盘（空库/有效/非法查询对 `ws` 与 `userDataDir` 均 0 写入）；严格跳过外部/内部/悬空软链、点目录/点文件及非 UTF-8 文件；跳过 BOM+CRLF YAML FM、4 反引号/5 波浪号围栏、多反引号行内代码与转义 `\[[`；Round 2 修正 `aq_extract_line_tags` 后完整抽取行首 `#starttag`/`#indentedtag`/CJK/Emoji 标签并准确排除 ATX 标题与 `#######notheading`（10/10 PASS）；负值比较/聚合、全非数值与零匹配 `metric_field` 零除零、`limit` 钳位 `[1, 200]`、CJK 目录/关键词与 13 类畸形 DSL 结构化报错全部通过。 |
| **AC-02 / V-02（T-02）** 文档内嵌活视图水合器（Preview / Reading / Split / Block Rich） | **PASS**（Round 2 闭环 `F-02`、`B5`） | Source 视图 100% 零水合零脏标零改写；Reading / Preview / Split / Block Rich 4 视图均通过 `Promise.all` + 单调 `hydrateSeq` 并发稳定水合（Block Rich 5 块全量就绪且 `active_dirty=false`）；`table`/`list`/`tasks`/`metrics` + 琥珀诊断卡正常呈现；全量 `escapeHtml` 彻底阻断 title/status/owner/tag/task/error XSS 与 `javascript:` 链接；`编辑查询` 按块 DSL 精确预填构建器；Round 2 修正 `openDocAtLine` 后长文档第 66 行任务跳源精确落光标并滚动 `.cm-scroller.scrollTop > 0` 可见。 |
| **AC-02 / V-02（T-02）** 无代码可视化查询构建器、焦点/Escape 守卫、光标位单步撤销插入与 16 浮层互斥 | **PASS**（Round 2 闭环 `F-01`、`F-03`） | 开启即离焦 `.cm-content` 并聚焦 `.jade-query-shell`（点击前键入零泄漏零草稿）；Round 2 对齐 `isExternalModalFocused(e)` 并放行修饰键，外部侧栏 `<input>`、命令面板、`Ctrl+Escape`/`Alt+Escape` 均不误关构建器，纯 `Escape` 关闭并归还焦点至 `.cm-editor`；只读/预览/块级富文本三态均阻断写入；Round 2 解析 `bridge.getSelection(key)` JSON 字符串后文首（offset 0）、文中、选区替换均精确插入且单步 `Ctrl+Z` 完整撤销；全部 16 个主区浮层双向互斥 **16/16 PASS**，0 `pageerror`。 |
| **T-03 测试稳定性、零回归、体量红线与视觉验收** | **PASS** | Round 2 `--plan 076` 连续 2 轮 2/2 PASS（`v01` 77/77 `305/267 ms`，`v02` 31/31 `6623/6165 ms`，均 `<= 10000 ms`）；`--plan 075` 与 `--plan 074` 均 2/2 PASS 零回归；`app.at` = `9258` 行 `< 9500`；`autoquery.ts` 与 `autoquery-client.ts` 逐字节一致；3 张实机截图目视高保真通过（详见 §5）。 |
| **SD-01 / SD-02 规范增量** | **冻结一致** | `docs/specs/editor-host-capabilities.md` §1.31 与 `docs/specs/editor-safety.md` §22 契约描述与修复后的实测行为 100% 一致；`specs.json` 零写入。 |

## 4. 实测记录

### 4.1 定向计划与相邻回归（独立复跑）

命令前缀：`export PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_EXE=/home/zpm/autostack/auto-man/target/debug/auto CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-076/target AUTO_UI_TOOL_BIN=/home/zpm/autostack/.wt/jade-076/target/debug/auto-ui-tool`

| 套件 / 用例 | 轮次 / 基线 | 断言（实测 / 下限） | wallMs | ≤ 10000 ms | 结果 |
| --- | --- | --- | --- | --- | --- |
| `076-v01-autoquery-backend` | Round 2 · Run 1/2 (`406b191`) | 77/77（≥77） | `305 ms` | 是 | **PASS** |
| `076-v02-autoquery-live-vue` | Round 2 · Run 1/2 (`406b191`) | 31/31（≥31） | `6623 ms` | 是 | **PASS** |
| `076-v01-autoquery-backend` | Round 2 · Run 2/2 (`406b191`) | 77/77（≥77） | `267 ms` | 是 | **PASS** |
| `076-v02-autoquery-live-vue` | Round 2 · Run 2/2 (`406b191`) | 31/31（≥31） | `6165 ms` | 是 | **PASS** |
| `075-v01-citations-backend` | Round 1 回归 (`21da313`，未受 R2 影响) | 82/82（≥82） | `552 ms` | 是 | **PASS** |
| `075-v02-autocite-workbench-vue` | Round 1 回归 (`21da313`，未受 R2 影响) | 35/35（≥35） | `5531 ms` | 是 | **PASS** |
| `074-v01-snapshots-backend` | Round 1 回归 (`21da313`，未受 R2 影响) | 62/62（≥62） | `277 ms` | 是 | **PASS** |
| `074-v02-autosnap-timeline-vue` | Round 1 回归 (`21da313`，未受 R2 影响) | 27/27（≥27） | `4901 ms` | 是 | **PASS** |

### 4.2 独立对抗探针（Round 1 + Round 2，最终 0 FAIL）

| 组别 | 基线 | 探针覆盖场景 | 结果 | 摘要 |
| --- | --- | --- | --- | --- |
| **A1（空库与零写盘）** | `21da313` | 0 文档空库执行 `metrics`（含 `metric_field`）、空查询、越界查询 | **PASS (4/4)** | 零除零、结构化错误、严格零写盘 |
| **A2（扫描、解析与边界对抗）** | `21da313` → `406b191` | 外部/内部/悬空软链、点文件/点目录、非 UTF-8、BOM+CRLF+多长度围栏/多反引号/转义 `\[[`、嵌套标签、CJK/Emoji、负数比较与聚合、全非数值 `metric_field`、`limit` 钳位、13 类畸形 DSL；Round 2 复测行首 `#starttag #secondtag` / `#indentedtag` / `#中文起始标签` / `#emoji🚀tag` / ATX `#..######` / `#######notheading` / `#12345` | **PASS (R2 F-04: 10/10)** | `F-04` 彻底闭环，全链路严格零写盘 |
| **B1–B6（4 视图水合、XSS 与编辑回填）** | `21da313` → `406b191` | Source 零水合零脏标；Reading 4 视图 + 诊断卡 + 6 向量 XSS 零执行；Preview/Split/Block Rich 水合；「编辑查询」预填构建器；Round 2 复测 Block Rich 5 块并发水合（4 卡 + 1 诊断卡，`active_dirty=false`） | **PASS (R2 B5: 1/1)** | 零 XSS、零改写、多块并发水合稳定 |
| **B7（长文档任务行跳源）** | `21da313` → `406b191` | 第 66 行任务跳源（`scrollHeight > 3 × clientHeight`），验证光标行号与 `.cm-scroller.scrollTop > 0` / `firstVisibleLine > 0` | **PASS (R2 F-02: 1/1)** | `F-02` 彻底闭环，视口精准滚动至目标行 |
| **B8–B15（焦点隔离、Escape、只读阻断、16 浮层互斥、光标位插入）** | `21da313` → `406b191` | 开启未点击键入零泄漏零草稿；只读/预览/块级富文本三态写入阻断；16/16 浮层双向互斥；Round 2 复测 `Ctrl+Escape`/`Alt+Escape`、侧栏 `.jade-search-input` Escape、命令面板 Escape、纯 Escape 归还焦点、光标 offset 0 / 文中 / 选区替换插入及单步 `Ctrl+Z` 恢复、0 `pageerror` | **PASS (R2 F-01/F-03: 11/11)** | `F-01`、`F-03` 彻底闭环，R2 专项总计 **23/23 PASS** |

## 5. 视觉验收（明暗双主题实机截图）

逐张目视核验 `/home/zpm/autostack/plan-artifacts/plan-076/v02-autoquery-embed-dark.png`、`v01-autoquery-dark.png` 与 `v01-autoquery-light.png`，对照设计图 `docs/plans/attachments/designs/076-autoquery-live-embedded-queries.jpg`：
- **文档内嵌活卡片（`v02-autoquery-embed-dark.png`）**：阅读模式内嵌渲染与设计图左侧高度还原——左侧翠绿装饰竖条、顶栏 `⚡ AutoQuery · 实时同步 · 4 篇文档` 翠绿胶囊与 `↻ 刷新` / `⚙ 编辑查询` 动作按钮、4 格 KPI 汇总条（`文档数 4` / `总字数 169` / `待办完成 70%` / `高优先级 3`）、交互表格呈现天蓝可点击文档标题、语义状态胶囊（`进行中` 翠绿 / `待评审` 琥珀 / `已完成` 灰蓝）、优先级着色、`#pkm`/`#core` 标签芯片与进度条；含 `<img onerror=...>` 的 XSS 测试标题以纯文本完整转义展示、零执行。
- **无代码查询构建器（`v01-autoquery-dark.png` / `v01-autoquery-light.png`）**：与设计图右侧高度一致——顶栏闪电徽章、`AutoQuery 无代码查询构建器` 标题与 `ESC` 关闭钮；左栏依次展示 4 段视图切换胶囊（`表格 Table` 翠绿激活）、数据源范围下拉+输入框、可增删筛选芯片（`status=in-progress ×` / `tag=#pkm ×`）与快速添加行、显示字段复选网格、排序/条数/指标/分组控件、暗底等宽高亮 `Live DSL Preview` 代码框及底部 `复制查询源码` / 翠绿 `插入查询块到当前文档` 双按钮；右栏实时呈现工作区求值活卡片与 KPI 汇总。暗色深邃精致、亮色干净清晰且对比度充足，无文字截断或错位，视觉验收通过。

## 6. 发现与闭环记录

**当前未闭环阻断发现：0 条（0 open blocking findings）。**

- **F-01 — CLOSED（已于 `406b191` 修复并由 Round 2 复审验证闭环）**：
  - 原问题（`@ 21da313`）：`scripts/autoquery-client.ts` `isExternalModalFocused` 漏检外部 `<input>`/`<textarea>`/`<select>`、`cmd_open`/`doc_find_open`、`[role="alertdialog"]` 与修饰键组合，导致侧栏搜索框按 `Escape` 被劫持并误关 AutoQuery 构建器。
  - 修复与验证（`@ 406b191`）：`isExternalModalFocused(e)` 对齐 `autocite-client.ts` 全量守卫且 `keydown` 忽略 `ctrlKey`/`metaKey`/`altKey`；`v02` 新增侧栏 `.jade-search-input` Escape 回归断言，Round 2 对抗探针实测 `Ctrl+Escape`/`Alt+Escape`/侧栏输入框/命令面板/壳内纯 Escape 4/4 PASS。
- **F-02 — CLOSED（已于 `406b191` 修复并由 Round 2 复审验证闭环）**：
  - 原问题（`@ 21da313`）：`openDocAtLine` 调用不存在的 `bridge.revealOffset` 且省略 `setSelection` 的 `reveal=true`，长文档跳至第 66 行时 `.cm-scroller.scrollTop` 停留在 `0`。
  - 修复与验证（`@ 406b191`）：等待 CM6 挂载后调用 `bridge.setSelection(key, rng.from, rng.from, true)`、`bridge.revealRange(key, rng.from, rng.to)` 与 `bridge.focus(key)`；`v02` 与 Round 2 对抗探针均实测跳至第 66 行且 `.cm-scroller.scrollTop > 0`、`firstVisibleLine > 0`。
- **F-03 — CLOSED（已于 `406b191` 修复并由 Round 2 复审验证闭环）**：
  - 原问题（`@ 21da313`）：`insertDslBlockIntoEditor` 未对 `bridge.getSelection(key)` 返回的 JSON 字符串执行 `JSON.parse`，始终忽略光标位置并追加至 EOF。
  - 修复与验证（`@ 406b191`）：解析 `JSON.parse(rawSel)` 并校验 `status !== 'unmounted'` 与范围钳位 `[0, body.length]`；`v02` 与 Round 2 对抗探针实测文首 offset 0、文中第 2 行前、选中 `PLACEHOLDER` 替换三场景均精确落位且单步 `Ctrl+Z` 完整还原（6/6 PASS）。
- **F-04 — CLOSED（已于 `406b191` 修复并由 Round 2 复审验证闭环）**：
  - 原问题（`@ 21da313`）：`src/back/autoquery.at` `aq_extract_line_tags` 无条件剥离任意行首 `#`，静默丢弃行首行内标签（如 `#starttag #secondtag`）。
  - 修复与验证（`@ 406b191`）：严格按 CommonMark ATX 标题规则仅跳过 `1..=6` 个 `#` 后接空白或 EOL；`v01` 新增 5 条回归断言（77/77），Round 2 对抗探针 10/10 PASS 覆盖列 0、缩进、CJK/Emoji、ATX 标题、`#######notheading` 与 `#12345`。
- **B5（并发优化）— VERIFIED（已于 `406b191` 优化并验证）**：
  - `hydrateContainer` 改用 `Promise.all` 并发求值各块（仍受单调 `hydrateSeq` 并发保护），Round 2 探针在 Block Rich 5 块文档上一次完整水合 4 张活卡 + 1 张诊断卡且 `active_dirty=false`。

## 7. 冻结文档增量与后续闭环门

- **已冻结 SD-01**：`docs/specs/editor-host-capabilities.md` §1.31 内容与实测实现完全一致，可随 T-05 一并合入主分支；`specs.json` 零修改。
- **已冻结 SD-02**：`docs/specs/editor-safety.md` §22 内容与实测实现完全一致（合入时可将状态行由「待独立复审」同步为已复审/已交付）。
- **待办闭环门**：仅剩 T-05（merge）——fast-forward 合入 `plan-076-dev`、状态更新与计划归档、清理 `.wt/jade-076` 工作树。
