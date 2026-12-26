# PLAN-075 独立终审（T-04 · Final Review）

- plan_id: PLAN-075 · plan_revision: 1 · feature_name: AutoCite 本地学术书目库（BibTeX / CSL-JSON）、[@citekey] 补全与参考文献引擎
- review_scope: **final**
- verdict: **`pass`**（Round 2 聚焦复审通过，受审实现提交 **`ef880d8`**；Round 1 检出的 2 条阻断缺陷 **`F-01`、`F-02` 已全部验证闭环**。全量代码审计与两轮独立实测确认：纯只读 `GET /api/citations_index` 100% 零写盘，损坏 `.bib`/`.csl.json` 隔离记 `parse_warnings` 且同文件后续合法条目可恢复，严格跳过 BOM+CRLF Frontmatter、4 反引号/5 波浪号多长度围栏、单/多反引号行内代码、转义 `\[@]`、邮箱 `user@host.com`、`[a@b]` 与 `[[@wikilink]]`；`POST /api/citation_add_bib` 强校验 `citekey`/类型/路径/软链/悬空软链、全库跨源查重、PLAN-044 `O_EXCL` 与 `expected_version` 冲突阻断并 100% 逐字节保真追加 BOM+CRLF 原字节，Round 2 新增 `ct_guard_trailing_backslashes` 与 `cw` UTF-8 标量步进后全部 12 类反斜杠/多字节 UTF-8/未闭合花括号极端组合均零告警精确往返；`POST /api/citation_create_note` 排他建页、安全 YAML 转义且零覆写；前端 Playwright 对抗探针 **22/22 PASS**，涵盖开启即离焦 `.cm-content` 并聚焦 `.jade-cite-shell`（点击前键入零泄漏零草稿）、外部 `<input>` 与命令面板避让、分层 `Escape` 焦点归还、全量 `escapeHtml` 与 `javascript:`/`data:`/`vbscript:`/恶意 DOI 拦截、阅读与预览双模式悬停浮卡与只读双插入阻断、`[[`/`#`/`[@` 补全零串扰、单步 `Ctrl+Z` 撤销、未保存内存脏稿实时生成参考文献零写盘、以及全部 15 个主区浮层双向互斥 15/15；Round 2 独立复跑 `--plan 075` 连续 2 轮 **2/2 全绿（`075-v01` 82/82、`075-v02` 35/35，全案 `wallMs <= 10000 ms`）**，Round 1 已验 `--plan 074` 与 `--plan 073` 零回归且 Round 2 修复严格收敛于 `src/back/citations.at` 与 `tests/default-editor/075/`；明暗双主题截图目视高保真通过；SD-01 与 SD-02 规范增量冻结一致；`vendor/themes` 与 legacy `specs.json` 100% 零改动，`gen/front/vue/src/autocite.ts` 与 `scripts/autocite-client.ts` 逐字节一致，`src/front/app.at` = `9239` 行 `< 9500`，**0 条未闭环阻断发现**，可移交 T-05 归档合入。）
- 审阅日期：2026-12-26（Round 1 @ `8c74ff2` → `needs_fix` 记录于 `3af502a`；Round 2 @ `ef880d8` → **`pass`**）
- reviewed_commit：
  - `auto-jade`：**`ef880d870fe47ab4300d7422195477a0fb3150c0`**（分支 `plan-075-dev`，基点 `6f61ddf`；首轮受审提交 `8c74ff23ec337c153a80d66606017b31ebfeaa90`）
  - `auto-ui`：**`3e8727dcc0e20b16b98775a77be03c41cca4b77f`**（PLAN-075 零改动）
  - `auto-down`：**`ec81459e1beb996235032d3f077124276cb858ab`**（PLAN-075 零改动）
  - `auto-lang`：**`1675ec11f6888258e429f03bea7b424b97291d2d`**（PLAN-075 零改动）
  - `auto-web`：**`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`**（PLAN-075 零改动）
  - `auto-parser`：**`1f0973b43a43837f3229ef71b751ac5a1a14ff1c`**（PLAN-075 零改动）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与 work 会话分离），严格遵守 review 阶段不修改任何生产代码或测试代码、不执行合入纪律；仅提交本审阅报告与计划文档状态/§6 回执（documentation-only 提交，保持 `reviewed_commit = ef880d8` 不变）。
- 亲测与实勘范围：
  - **Round 1 全量 diff（`6f61ddf..8c74ff2`，18 个文件 `+6658 / -5`）+ Round 2 修复 diff（`3af502a..ef880d8`）逐文件审计**：完整审读 `src/back/citations.at`（2709 行，含 Round 2 `ct_clean_bib_value` / `ct_guard_trailing_backslashes` / `ct_sanitize_bib_field`）、`src/back/api.at`（新增 3 端点）、`scripts/autocite-client.ts`（2701 行）与 `gen/front/vue/src/autocite.ts`（`cmp -s` 逐字节一致）、`src/front/citations_panel.at`、`src/front/{app,editor_store,pkm_util}.at` diff（`app.at` = `9239` 行 `< 9500`）、`scripts/regen-vue.mjs` diff、SD-01（`docs/specs/editor-host-capabilities.md` §1.30）、SD-02（`docs/specs/editor-safety.md` §21）及 `tests/default-editor/075/`（`v01` 增至 82 条断言、`v02` 35 条断言）。核实 `vendor/themes` 与 legacy `specs.json` 100% 零改动，PLAN-075 零修改任何上游仓。
  - **定向套件与相邻回归独立复跑**（`PATH="/usr/lib/chatgpt/resources:$PATH"`，`AUTO_EXE=/home/zpm/autostack/auto-man/target/debug/auto`，`CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-075/target`，`AUTO_UI_TOOL_BIN=/home/zpm/autostack/.wt/jade-075/target/debug/auto-ui-tool`）：
    - Round 2 `--plan 075`（`@ ef880d8`，`AUTO_JADE_075_PORT=9757 AUTO_JADE_075_FRONT_PORT=7581`）连续 2 轮实测 **2/2 全绿（0 抖动）**：Run 1 (`075-v01` 82/82 in `581 ms`，`075-v02` 35/35 in `6516 ms`)；Run 2 (`075-v01` 82/82 in `579 ms`，`075-v02` 35/35 in `6178 ms`)，全案 `<= 10000 ms`。
    - Round 1 相邻回归（`@ 8c74ff2`，Round 2 仅触及 `citations.at` 与 `075` 测试，未影响 `074`/`073` 代码）：`--plan 074`（`074-v01` 62/62 in `280 ms`，`074-v02` 27/27 in `4603 ms`）与 `--plan 073`（`073-v01` 47/47 in `193 ms`，`073-v02` 36/36 in `4403 ms`）均 **2/2 全绿，零回归**。
  - **独立对抗探针（临时脚本，跑毕即删并确认工作树干净）**：
    - Round 1（`@ 8c74ff2`）：85/87 PASS（后端 A1/A2/A4 全绿 34/34，A3 29/31 检出 `F-01`、`F-02`；前端 Playwright B1–B7 **22/22 PASS**，含 15/15 浮层双向互斥）。
    - Round 2 聚焦对抗探针（`@ ef880d8`）：**31/31 PASS（0 FAIL）**，全覆盖单反斜杠 `\`、尾部 2/3/4 连反斜杠、中间 `\\`、`a\{b}`、`a\\{b`、`测试\中文\`、`测试\中文\ {未闭合\`、`测试\中文{未闭合\`、4 字节 Emoji `Test\🚀 {unclosed\`、以及 `author`/`venue` 字段中文+尾部反斜杠，BOM+CRLF 原字节 100% 逐字节保真、零 `parse_warnings`、全部 13 条目完整回读。
  - **视觉截图目视核验**：通过 `read_file` 逐张核验 `/home/zpm/autostack/plan-artifacts/plan-075/v01-autocite-dark.png` 与 `v01-autocite-light.png`，对照设计图 `docs/plans/attachments/designs/075-autocite-bibtex-citations-library.jpg`。
- 未运行范围（如实保留）：
  - 原生 AV 桌面窗口（Iced）的 AutoCite 工作台与自定义 CSL 样式表导入不在本轮范围内，已在 SD-01 已知未覆盖限制中如实声明。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-075/`；审阅前 `auto-jade` `git status -sb` 干净。

| 仓 | 分支 | 基点 | 受审 HEAD (`reviewed_commit`) | 改动范围核查 |
| --- | --- | --- | --- | --- |
| `auto-jade` | `plan-075-dev` | `6f61ddf` | **`ef880d870fe47ab4300d7422195477a0fb3150c0`** | `src/front/app.at` = `9239` 行（`< 9500`）；`gen/front/vue/src/autocite.ts` 与 `scripts/autocite-client.ts` 逐字节一致；**零改 `vendor/themes`、零写 legacy `specs.json`** |
| `auto-ui` | detached `HEAD` | `3e8727dc` | **`3e8727dcc0e20b16b98775a77be03c41cca4b77f`** | PLAN-075 零改动（仅含环境既有 1 项未提交脏状态） |
| `auto-down` | detached `HEAD` | `ec81459e` | **`ec81459e1beb996235032d3f077124276cb858ab`** | 只读零改动 |
| `auto-lang` | `master` | `1675ec11` | **`1675ec11f6888258e429f03bea7b424b97291d2d`** | PLAN-075 零改动（仅含环境既有 2 项运行时未提交修改） |
| `auto-web` | detached `HEAD` | `f5ea2536` | **`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`** | PLAN-075 零改动（仅含环境既有 1 项脏状态） |
| `auto-parser` | detached `HEAD` | `1f0973b4` | **`1f0973b43a43837f3229ef71b751ac5a1a14ff1c`** | 只读零改动 |

- 前置依赖：`depends_on: [PLAN-074]` 已在基线内，`--plan 074` 与 `--plan 073` 独立复跑均 2/2 PASS 零回归。
- 语义基线：PLAN-075 r1（`docs/plans/075-autocite-bibtex-citations-library.md`）§0/§2/§3 核心规格与 SD-01/SD-02、§4 测试设计、§5 执行步骤。

## 3. 验收 → 证据映射

| 验收项 | 状态 | 实测与核查摘要 |
| --- | --- | --- |
| **AC-01 / V-01（T-01）** `GET /api/citations_index` 纯只读多源联合解析、损坏隔离与正文引文扫描 | **PASS** | 空库/缺 `.bib`/含损坏 `.bib` & `.csl.json`/软链/点目录/非 UTF-8 场景下 100% 零写盘；准确解析嵌套花括号 `{Auto{Jade}}`、括号条目 `@book(...)`、`#` 拼接、`%` 注释、多行字段、CSL-JSON 及 `citekey:` 文献笔记；同文件损坏条目之后的有效条目仍能恢复加载；`ct_clean_bib_value` 已改为 `cw` 标量步进并支持 `\\` 反转义；正文扫描严格跳过 BOM+CRLF Frontmatter、4 反引号/5 波浪号多长度围栏、单/多反引号行内代码、转义 `\[@]`、邮箱 `user@host.com`、`[a@b]` 及 `[[@wikilink]]`，并精确记录含中文前缀后的 UTF-8 `byte_start`。 |
| **AC-01 / V-01（T-01）** `POST /api/citation_add_bib` 安全校验、查重、PLAN-044 乐观锁保真追加与字段净化 | **PASS**（Round 2 闭环 `F-01`/`F-02`） | 路径穿越/绝对路径/反斜杠/点目录/非 `.bib`/软链文件/软链目录/悬空软链、非法 `citekey`、全库跨源（BibTeX 大小写不敏感 / CSL-JSON / 文献笔记）查重、空或过时 `expected_version` 冲突及 BOM+CRLF 原有字节 100% 逐字节保真追加全部通过；Round 2 修复 `ct_guard_trailing_backslashes` 与 `ct_sanitize_bib_field`（Pass 1/2 全程 `cw` 步进）后，12 类尾部反斜杠、未闭合花括号与 3/4 字节 UTF-8 极端用例 **31/31 PASS** 且 `075-v01` 82/82 PASS。 |
| **AC-01 / V-01（T-01）** `POST /api/citation_create_note` 排他建页与 YAML 安全转义 | **PASS** | 拒绝非法 `citekey` 及 8 类越界/软链/悬空软链目录与目标（零写盘）；冒号 `citekey` 安全映射为 `-` 文件名；含引号与反斜杠的标题安全 YAML 转义；走 PLAN-044 `O_EXCL` 排他新建，重复调用返回 `status: "exists"` 且既有笔记零覆写。A4 14/14 PASS。 |
| **AC-02 / V-02（T-02）** AutoCite 双模工作台、焦点隔离、分层 `Escape`、防 XSS、实时内存参考文献、`[@` 补全、悬停卡与 15 浮层互斥 | **PASS** | Ribbon / `Ctrl+Shift+Q` / 视图菜单 / 命令面板 4 入口畅通；开启即离焦 `.cm-content` 并聚焦 `.jade-cite-shell`（开启后未点击直接键入 `LEAKTEST`/Backspace/Enter/Space/`1` 零泄漏、零草稿）；外部 `<input>` 与命令面板 `Escape` 避让完好；分层 `Escape` 先关新增抽屉再关闭并归还焦点至 `.cm-editor`；全量 `escapeHtml` 与严格 `http(s)://` + DOI 校验彻底阻断 `<img onerror>`/`<svg onload>`/`javascript:`/`data:`/`vbscript:` 及属性逃逸；阅读与预览双模式均正确渲染悬停浮卡（含未解析态与 `<code>` 免疫）且双阻断编辑器插入（零写盘）；源码 `[[`/`#` 补全零受扰，单/复合 `[@` 补全与插入参考文献节均单步 `Ctrl+Z` 可撤销；「本文参考文献」实时解析未保存内存脏稿（跳过 4 反引号围栏）零写盘；全部 15 个主区浮层双向互斥 15/15 PASS，0 `pageerror`。前端 Playwright 对抗探针 22/22 PASS。 |
| **T-03 测试稳定性、零回归、体量红线与视觉验收** | **PASS** | Round 2 `--plan 075` 连续 2 轮 2/2 PASS（`075-v01` 82/82 `581/579 ms`，`075-v02` 35/35 `6516/6178 ms`，均 `<= 10000 ms`）；`--plan 074` 与 `--plan 073` 均 2/2 PASS 零回归；`src/front/app.at` = `9239` 行（`< 9500`）；`gen/front/vue/src/autocite.ts` 与 `scripts/autocite-client.ts` 逐字节一致；明暗双主题截图目视高保真通过（详见 §5）。 |
| **SD-01 / SD-02 规范增量** | **冻结一致** | `docs/specs/editor-host-capabilities.md` §1.30 与 `docs/specs/editor-safety.md` §21 契约描述与修复后的实测行为 100% 一致；legacy `specs.json` 零写入。 |

## 4. 实测记录

### 4.1 定向计划与相邻回归（独立复跑）

命令前缀：`export PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_EXE=/home/zpm/autostack/auto-man/target/debug/auto CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-075/target AUTO_UI_TOOL_BIN=/home/zpm/autostack/.wt/jade-075/target/debug/auto-ui-tool`

| 套件 / 用例 | 轮次 / 基线 | 断言（实测 / 下限） | wallMs | ≤ 10000 ms | 结果 |
| --- | --- | --- | --- | --- | --- |
| `075-v01-citations-backend` | Round 2 · Run 1/2 (`ef880d8`) | 82/82（≥82） | `581 ms` | 是 | **PASS** |
| `075-v02-autocite-workbench-vue` | Round 2 · Run 1/2 (`ef880d8`) | 35/35（≥35） | `6516 ms` | 是 | **PASS** |
| `075-v01-citations-backend` | Round 2 · Run 2/2 (`ef880d8`) | 82/82（≥82） | `579 ms` | 是 | **PASS** |
| `075-v02-autocite-workbench-vue` | Round 2 · Run 2/2 (`ef880d8`) | 35/35（≥35） | `6178 ms` | 是 | **PASS** |
| `074-v01-snapshots-backend` | Round 1 回归 (`8c74ff2`，未受 R2 影响) | 62/62（≥62） | `280 ms` | 是 | **PASS** |
| `074-v02-autosnap-timeline-vue` | Round 1 回归 (`8c74ff2`，未受 R2 影响) | 27/27（≥27） | `4603 ms` | 是 | **PASS** |
| `073-v01-flashcards-sm2-backend` | Round 1 回归 (`8c74ff2`，未受 R2 影响) | 47/47（≥47） | `193 ms` | 是 | **PASS** |
| `073-v02-autoflash-review-vue` | Round 1 回归 (`8c74ff2`，未受 R2 影响) | 36/36（≥36） | `4403 ms` | 是 | **PASS** |

### 4.2 独立对抗探针（Round 1 + Round 2，最终 0 FAIL）

| 组别 | 基线 | 探针覆盖场景 | 结果 | 摘要 |
| --- | --- | --- | --- | --- |
| **A1（空库与无 `.bib` 零写盘）** | `8c74ff2` | 0 文档空库与仅含未解析引文的无 `.bib` 工作区调用 `GET /api/citations_index` | **PASS (4/4)** | 返回干净、严格零写盘 |
| **A2（解析器与正文扫描极限测试）** | `8c74ff2` | 括号条目 `@book(...)`、`#` 拼接、`%` 含于 `{url}`、同文件损坏条目后恢复合法条目、CJK 作者、CSL-JSON 非数组根/原始数组/引号与反斜杠往返、`literal` 作者与 `issued.raw`、库内软链跳过、BOM+CRLF+4 反引号/5 波浪号围栏/多反引号行内/转义 `\[@]`/邮箱/`[a@b]`/`[[@]]` 与中文前缀精确 `byte_start` | **PASS (16/16)** | 全部边界与零写盘不变式严密通过 |
| **A3（`citation_add_bib` 安全、保真与净化对抗）** | `8c74ff2` → `ef880d8` | Round 1 检出 2 条阻断（29/31）；Round 2 复测补齐 12 类极端反斜杠/花括号/UTF-8 用例（单 `\`、2/3/4 尾部 `\`、中间 `\\`、`a\{b}`、`a\\{b`、`测试\中文\`、`测试\中文\ {未闭合\`、`测试\中文{未闭合\`、4 字节 Emoji `Test\🚀 {unclosed\`、`author`/`venue` 组合） | **PASS (R2: 31/31)** | `F-01`、`F-02` 彻底闭环；原 BOM+CRLF 逐字节保真、零 `parse_warnings`、全部 13 条目精确往返 |
| **A4（`citation_create_note` 安全与排他）** | `8c74ff2` | 9 类非法 `citekey`/越界/点目录/软链/悬空软链阻断（零写盘）、冒号 `citekey` 映射、引号/反斜杠 YAML 安全转义、排他 `O_EXCL` 二次调用 `exists` 零覆写 | **PASS (14/14)** | 安全与排他性 100% 通过 |
| **B1–B7（Playwright 前端全链对抗）** | `8c74ff2` | B1 开启后未点击直接键入零泄漏零草稿；B2 外部 `<input>` & 命令面板避让 + 分层 `Escape` 焦点归还；B3 `<img onerror>`/`<svg onload>`/`javascript:`/`data:`/`vbscript:`/恶意 DOI 拦截；B4 阅读与预览双模式悬停浮卡（XSS/未解析/`<code>` 免疫）+ 预览态双插入阻断；B5 `[[`/`#`/复合 `[@k1; @le` 补全零串扰；B6 未保存内存脏稿（含 4 反引号围栏跳过）零写盘实时生成参考文献；B7 全部 15 个主区浮层双向互斥（15/15）与 0 `pageerror` | **PASS (22/22)** | 前端安全、焦点隔离、XSS 防护与浮层互斥全部零缺陷 |

## 5. 视觉验收（明暗双主题实机截图）

逐张目视核验 `/home/zpm/autostack/plan-artifacts/plan-075/v01-autocite-dark.png` 与 `v01-autocite-light.png`，对照设计图 `docs/plans/attachments/designs/075-autocite-bibtex-citations-library.jpg`：
- **布局与层次还原度**：与设计图高度一致。顶栏依次呈现翠绿书本徽章与 `AutoCite 学术书目与引用工作台` 标题、`全库书目 (5)` / `本文参考文献 (2)` 双模分段切换、`GB/T 7714` / `APA 7th` / `IEEE` 三样式切换器、翠绿 `+ 新增 BibTeX` 主按钮及 `ESC` 关闭钮；下方双栏工作区左栏包含搜索框、`全部 / 已引用 4 / 未引用 1 / 有文献笔记 1` 筛选胶囊与书目卡片列表（含翠绿 `@citekey`、靛蓝期刊/年份、`被 N 篇引用`/`未引用` 徽章与作者行），右栏检查器展示 `@citekey`、`DOI` 靛蓝胶囊、`references.bib : 第 1 行` 溯源标签、大号标题与作者元信息、`GB/T 7714-2015 引文预览` 卡片及复制图标、`插入 [@vaswani2017attention]` / `打开/创建文献笔记` / `复制引文` 动作栏，以及带绿色高亮引文令牌的反链列表。
- **暗/亮双主题对比度与可读性**：暗色主题层次深邃、选中卡片翠绿描边清晰醒目；亮色主题底色纯净、文字与胶囊对比度良好、零暗色串色残留、无文字裁切或布局溢出，视觉验收通过。

## 6. 发现与闭环记录

**当前未闭环阻断发现：0 条（0 open blocking findings）。**

- **F-01 — CLOSED（已于 `ef880d8` 修复并由 Round 2 复审验证闭环）**：
  - 原问题（`@ 8c74ff2`）：`ct_sanitize_bib_field` 未中和尾部奇数个反斜杠 `\`，导致 `POST /api/citation_add_bib` 写入 `title = {Title Ends With Backslash\},` 转义闭合花括号 `}`、损坏 `.bib` 并丢失新条目。
  - 修复与验证（`@ ef880d8`）：`src/back/citations.at:673-689` 新增 `ct_guard_trailing_backslashes` 对尾部反斜杠成倍转义（1→2、2→4、3→6）并在 `ct_clean_bib_value:646` 纳入 `\\` → `\` 反转义；`v01-citations-backend.test.mjs` 新增 1/2/3 尾部反斜杠回归断言（82/82 PASS），Round 2 对抗探针实测单 `\`、2/3/4 尾部 `\` 与复合场景全部零告警精确往返（31/31 PASS）。
- **F-02 — CLOSED（已于 `ef880d8` 修复并由 Round 2 复审验证闭环）**：
  - 原问题（`@ 8c74ff2`）：`ct_sanitize_bib_field`（L687-688、L714-716）与 `ct_clean_bib_value`（L640-644）在反斜杠 `\` 后硬编码 `+2`/`+1` 字节切片，导致多字节 UTF-8 字符（如 `测试\中文 {未闭合` 中的 `中`）被静默删毁。
  - 修复与验证（`@ ef880d8`）：`ct_clean_bib_value`（L641-659）与 `ct_sanitize_bib_field` Pass 1/2（L717-720、L747-751）全面改用 UTF-8 标量宽度 `cw(s, pos + 1)` 步进与切片；`v01-citations-backend.test.mjs` 新增中文反斜杠平衡/非平衡回归断言，Round 2 对抗探针进一步验证 3 字节中文与 4 字节 Emoji（`Test\🚀 {unclosed\`）组合 100% 完整无损往返（31/31 PASS）。

## 7. 冻结文档增量与后续闭环门

- **已冻结 SD-01**：`docs/specs/editor-host-capabilities.md` §1.30 内容与实测实现完全一致，可随 T-05 一并合入主分支；legacy `specs.json` 零修改。
- **已冻结 SD-02**：`docs/specs/editor-safety.md` §21 内容与实测实现完全一致（合入时可将状态行由「待独立复审」同步为已复审/已交付）。
- **待办闭环门**：仅剩 T-05（merge）——fast-forward 合入 `plan-075-dev`、状态更新与计划归档、清理 `.wt/jade-075` 工作树。
