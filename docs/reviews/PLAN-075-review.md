# PLAN-075 独立终审（T-04 · Final Review）

- plan_id: PLAN-075 · plan_revision: 1 · feature_name: AutoCite 本地学术书目库（BibTeX / CSL-JSON）、[@citekey] 补全与参考文献引擎
- review_scope: **final**
- verdict: **`needs_fix`**（首轮独立终审发现 **2 条可复现后端数据破坏/净化阻断缺陷 `F-01`、`F-02`**，受审实现提交 **`8c74ff2`**。整体实现质量高：前端 Playwright 对抗探针 **22/22 全绿**，包含开启即离焦 `.cm-content` 并聚焦 `.jade-cite-shell`（点击前连续键入 0 泄漏、0 草稿）、外部 `<input>` 与命令面板键盘避让、分层 `Escape` 取消新增抽屉再关闭归还焦点、阅读与预览双模式悬停浮卡与只读双按钮写阻断、XSS 与 `javascript:`/`data:`/`vbscript:`/恶意 DOI 链接零执行、`[[`/`#`/`[@` 补全零串扰、未保存内存脏稿零写盘实时生成参考文献、全部 15 个主区浮层双向互斥 15/15；暗/亮双主题截图目视高保真通过；独立复跑 `--plan 075` 连续 2 轮 **2/2 全绿（全案 `wallMs <= 10000 ms`）**，`--plan 074` 与 `--plan 073` 零回归；`vendor/themes` 与 legacy `specs.json` 零改动，`gen/front/vue/src/autocite.ts` 与 `scripts/autocite-client.ts` 逐字节一致，`src/front/app.at` = `9239` 行 `< 9500`。**但**在 `src/back/citations.at` 的 `ct_sanitize_bib_field` 与 `ct_clean_bib_value` 中存在 2 条实测可复现的 BibTeX 字段净化与 UTF-8 字节步进缺陷：`F-01` 字段值以奇数个反斜杠 `\` 结尾时 `POST /api/citation_add_bib` 写入 `title = {...\}` 转义了闭合花括号，直接损坏 `.bib` 导致新条目回读丢失并触发 `parse_warnings`；`F-02` 在反斜杠后紧跟多字节 UTF-8 字符（如 `\中文`）时硬编码 `p + 2` 字节切片导致中文字符被静默删毁（如 `测试\中文 {未闭合` 落盘变为 `测试\文 \{未闭合`）。请回退至 `work` 完成定向修复并补齐回归用例后发起聚焦复审。）
- 审阅日期：2026-12-26
- reviewed_commit：
  - `auto-jade`：**`8c74ff23ec337c153a80d66606017b31ebfeaa90`**（分支 `plan-075-dev`，基点 `6f61ddf`）
  - `auto-ui`：**`3e8727dcc0e20b16b98775a77be03c41cca4b77f`**（PLAN-075 零改动）
  - `auto-down`：**`ec81459e1beb996235032d3f077124276cb858ab`**（PLAN-075 零改动）
  - `auto-lang`：**`1675ec11f6888258e429f03bea7b424b97291d2d`**（PLAN-075 零改动）
  - `auto-web`：**`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`**（PLAN-075 零改动）
  - `auto-parser`：**`1f0973b43a43837f3229ef71b751ac5a1a14ff1c`**（PLAN-075 零改动）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与 work 会话分离），严格遵守 review 阶段不修改任何生产代码或测试代码、不执行合入纪律；仅提交本审阅报告与计划文档状态/§6 回执（documentation-only 提交，保持 `reviewed_commit = 8c74ff2` 不变）。
- 亲测与实勘范围：
  - **全量 diff（`6f61ddf..8c74ff2`，18 个文件 `+6658 / -5`）逐文件审计**：完整审读 `src/back/citations.at`（2674 行）、`src/back/api.at`（新增 3 端点）、`scripts/autocite-client.ts`（2701 行）与 `gen/front/vue/src/autocite.ts`（`cmp -s` 逐字节一致）、`src/front/citations_panel.at`、`src/front/{app,editor_store,pkm_util}.at` diff（`app.at` = `9239` 行 `< 9500`）、`scripts/regen-vue.mjs` diff、SD-01（`docs/specs/editor-host-capabilities.md` §1.30）、SD-02（`docs/specs/editor-safety.md` §21）及 `tests/default-editor/075/`。核实 `vendor/themes` 与 legacy `specs.json` 100% 零改动，PLAN-075 零修改任何上游仓。
  - **定向套件与相邻回归独立复跑**（`PATH="/usr/lib/chatgpt/resources:$PATH"`，`AUTO_EXE=/home/zpm/autostack/auto-man/target/debug/auto`，`CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-075/target`，`AUTO_UI_TOOL_BIN=/home/zpm/autostack/.wt/jade-075/target/debug/auto-ui-tool`）：
    - `--plan 075`（`AUTO_JADE_075_PORT=9757 AUTO_JADE_075_FRONT_PORT=7581`）连续 2 轮实测 **2/2 全绿（0 抖动）**：Run 1 (`075-v01` 69/69 in `385 ms`，`075-v02` 35/35 in `5965 ms`)；Run 2 (`075-v01` 69/69 in `356 ms`，`075-v02` 35/35 in `5804 ms`)，全案 `<= 10000 ms`。
    - 相邻回归 `--plan 074`（`074-v01` 62/62 in `280 ms`，`074-v02` 27/27 in `4603 ms`）与 `--plan 073`（`073-v01` 47/47 in `193 ms`，`073-v02` 36/36 in `4403 ms`）均 **2/2 全绿，零回归**。
  - **独立对抗探针（临时脚本，跑毕即删并确认工作树干净）**：**85/87 PASS，2 FAIL**（后端 63/65：A1 4/4、A2 16/16、A3 29/31 [2 条阻断失败 → `F-01`、`F-02`]、A4 14/14；前端 Playwright B1–B7 **22/22 PASS**）。
  - **视觉截图目视核验**：通过 `read_file` 逐张核验 `/home/zpm/autostack/plan-artifacts/plan-075/v01-autocite-dark.png` 与 `v01-autocite-light.png`，对照设计图 `docs/plans/attachments/designs/075-autocite-bibtex-citations-library.jpg`。
- 未运行范围（如实保留）：
  - 原生 AV 桌面窗口（Iced）的 AutoCite 工作台与自定义 CSL 样式表导入不在本轮范围内，已在 SD-01 已知未覆盖限制中如实声明。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-075/`；审阅前 `auto-jade` `git status -sb` 干净。

| 仓 | 分支 | 基点 | 受审 HEAD (`reviewed_commit`) | 改动范围核查 |
| --- | --- | --- | --- | --- |
| `auto-jade` | `plan-075-dev` | `6f61ddf` | **`8c74ff23ec337c153a80d66606017b31ebfeaa90`** | `src/front/app.at` = `9239` 行（`< 9500`）；`gen/front/vue/src/autocite.ts` 与 `scripts/autocite-client.ts` 逐字节一致；**零改 `vendor/themes`、零写 legacy `specs.json`** |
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
| **AC-01 / V-01（T-01）** `GET /api/citations_index` 纯只读多源联合解析、损坏隔离与正文引文扫描 | **PASS**（含 `ct_clean_bib_value` 次生 UTF-8 切片隐患并入 `F-02`） | 空库/缺 `.bib`/含损坏 `.bib` & `.csl.json`/软链/点目录/非 UTF-8 场景下 100% 零写盘；准确解析嵌套花括号 `{Auto{Jade}}`、括号条目 `@book(...)`、`#` 拼接、`%` 注释、多行字段、CSL-JSON 及 `citekey:` 文献笔记；同文件损坏条目之后的有效条目仍能恢复加载；正文扫描严格跳过 BOM+CRLF Frontmatter、4 反引号/5 波浪号多长度围栏、单/多反引号行内代码、转义 `\[@]`、邮箱 `user@host.com`、`[a@b]` 及 `[[@wikilink]]`，并精确记录含中文前缀后的 UTF-8 `byte_start`。注：`ct_clean_bib_value` L641 对 `\` 后多字节 UTF-8 存在同源 `+1` 切片隐患，纳入 `F-02` 一并修复。 |
| **AC-01 / V-01（T-01）** `POST /api/citation_add_bib` 安全校验、查重、PLAN-044 乐观锁保真追加与字段净化 | **FAIL (`F-01`, `F-02`)** | 路径穿越/绝对路径/反斜杠/点目录/非 `.bib`/软链文件/软链目录/悬空软链、非法 `citekey`、全库跨源（BibTeX 大小写不敏感 / CSL-JSON / 文献笔记）查重、空或过时 `expected_version` 冲突及 BOM+CRLF 原有字节 100% 逐字节保真追加均通过；**但 `ct_sanitize_bib_field` 存在 2 条阻断缺陷**：① 尾部奇数个反斜杠 `\` 未转义导致写入 `{...\}` 破坏 `.bib` 语法并丢失条目（`F-01`）；② `\` 后紧跟多字节 UTF-8 且触发 Pass 2 时硬编码 `p + 2` 字节切片导致中文字符被静默删毁（`F-02`）。 |
| **AC-01 / V-01（T-01）** `POST /api/citation_create_note` 排他建页与 YAML 安全转义 | **PASS** | 拒绝非法 `citekey` 及 8 类越界/软链/悬空软链目录与目标（零写盘）；冒号 `citekey` 安全映射为 `-` 文件名；含引号与反斜杠的标题安全 YAML 转义；走 PLAN-044 `O_EXCL` 排他新建，重复调用返回 `status: "exists"` 且既有笔记零覆写。A4 14/14 PASS。 |
| **AC-02 / V-02（T-02）** AutoCite 双模工作台、焦点隔离、分层 `Escape`、防 XSS、实时内存参考文献、`[@` 补全、悬停卡与 15 浮层互斥 | **PASS** | Ribbon / `Ctrl+Shift+Q` / 视图菜单 / 命令面板 4 入口畅通；开启即离焦 `.cm-content` 并聚焦 `.jade-cite-shell`（开启后未点击直接键入 `LEAKTEST`/Backspace/Enter/Space/`1` 零泄漏、零草稿）；外部 `<input>` 与命令面板 `Escape` 避让完好；分层 `Escape` 先关新增抽屉再关闭并归还焦点至 `.cm-editor`；全量 `escapeHtml` 与严格 `http(s)://` + DOI 校验彻底阻断 `<img onerror>`/`<svg onload>`/`javascript:`/`data:`/`vbscript:` 及属性逃逸；阅读与预览双模式均正确渲染悬停浮卡（含未解析态与 `<code>` 免疫）且双阻断编辑器插入（零写盘）；源码 `[[`/`#` 补全零受扰，单/复合 `[@` 补全与插入参考文献节均单步 `Ctrl+Z` 可撤销；「本文参考文献」实时解析未保存内存脏稿（跳过 4 反引号围栏）零写盘；全部 15 个主区浮层双向互斥 15/15 PASS，0 `pageerror`。前端 Playwright 对抗探针 22/22 PASS。 |
| **T-03 测试稳定性、零回归、体量红线与视觉验收** | **PASS（待补 `F-01`/`F-02` 回归断言）** | `--plan 075` 连续 2 轮 2/2 PASS（`385/5965 ms`、`356/5804 ms`，均 `<= 10000 ms`）；`--plan 074` 与 `--plan 073` 均 2/2 PASS 零回归；`src/front/app.at` = `9239` 行（`< 9500`）；`gen/front/vue/src/autocite.ts` 与 `scripts/autocite-client.ts` 逐字节一致；明暗双主题截图目视高保真通过（详见 §5）。 |
| **SD-01 / SD-02 规范增量** | **待修复后冻结** | `docs/specs/editor-host-capabilities.md` §1.30 与 `docs/specs/editor-safety.md` §21 契约文本准确完整、legacy `specs.json` 零写入；待 `F-01`/`F-02` 修复并验证与 SD-02 §21.2 一致后冻结。 |

## 4. 实测记录

### 4.1 定向计划与相邻回归（独立复跑 @ `8c74ff2`）

命令前缀：`export PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_EXE=/home/zpm/autostack/auto-man/target/debug/auto CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-075/target AUTO_UI_TOOL_BIN=/home/zpm/autostack/.wt/jade-075/target/debug/auto-ui-tool`

| 套件 / 用例 | 轮次 / 基线 | 断言（实测 / 下限） | wallMs | ≤ 10000 ms | 结果 |
| --- | --- | --- | --- | --- | --- |
| `075-v01-citations-backend` | Run 1/2 (`8c74ff2`) | 69/69（≥69） | `385 ms` | 是 | **PASS** |
| `075-v02-autocite-workbench-vue` | Run 1/2 (`8c74ff2`) | 35/35（≥35） | `5965 ms` | 是 | **PASS** |
| `075-v01-citations-backend` | Run 2/2 (`8c74ff2`) | 69/69（≥69） | `356 ms` | 是 | **PASS** |
| `075-v02-autocite-workbench-vue` | Run 2/2 (`8c74ff2`) | 35/35（≥35） | `5804 ms` | 是 | **PASS** |
| `074-v01-snapshots-backend` | 回归 (`8c74ff2`) | 62/62（≥62） | `280 ms` | 是 | **PASS** |
| `074-v02-autosnap-timeline-vue` | 回归 (`8c74ff2`) | 27/27（≥27） | `4603 ms` | 是 | **PASS** |
| `073-v01-flashcards-sm2-backend` | 回归 (`8c74ff2`) | 47/47（≥47） | `193 ms` | 是 | **PASS** |
| `073-v02-autoflash-review-vue` | 回归 (`8c74ff2`) | 36/36（≥36） | `4403 ms` | 是 | **PASS** |

### 4.2 独立对抗探针（@ `8c74ff2`，总计 85/87 PASS，2 FAIL）

| 组别 | 探针覆盖场景 | 结果 | 摘要 |
| --- | --- | --- | --- |
| **A1（空库与无 `.bib` 零写盘）** | 0 文档空库与仅含未解析引文的无 `.bib` 工作区调用 `GET /api/citations_index` | **PASS (4/4)** | 返回干净、严格零写盘 |
| **A2（解析器与正文扫描极限测试）** | 括号条目 `@book(...)`、`#` 拼接、`%` 含于 `{url}`、同文件损坏条目后恢复合法条目、CJK 作者、CSL-JSON 非数组根/原始数组/引号与反斜杠往返、`literal` 作者与 `issued.raw`、库内软链跳过、BOM+CRLF+4 反引号/5 波浪号围栏/多反引号行内/转义 `\[@]`/邮箱/`[a@b]`/`[[@]]` 与中文前缀精确 `byte_start` | **PASS (16/16)** | 全部边界与零写盘不变式严密通过 |
| **A3（`citation_add_bib` 安全、保真与净化对抗）** | 6 类非法 `citekey`、跨 BibTeX（大小写不敏感）/CSL-JSON/文献笔记查重、10 类越界/点目录/非 `.bib`/软链/悬空软链路径、过时版本冲突、BOM+CRLF 原字节逐字节保真、控制字符与未平衡花括号净化、**尾部反斜杠 `\`** 与 **反斜杠+多字节中文+未闭合花括号** | **FAIL (29/31)** | **检出 2 条阻断缺陷 `F-01`（尾部反斜杠破坏 `.bib`）与 `F-02`（`\`+多字节 UTF-8 静默删毁字符）** |
| **A4（`citation_create_note` 安全与排他）** | 9 类非法 `citekey`/越界/点目录/软链/悬空软链阻断（零写盘）、冒号 `citekey` 映射、引号/反斜杠 YAML 安全转义、排他 `O_EXCL` 二次调用 `exists` 零覆写 | **PASS (14/14)** | 安全与排他性 100% 通过 |
| **B1–B7（Playwright 前端全链对抗）** | B1 开启后未点击直接键入零泄漏零草稿；B2 外部 `<input>` & 命令面板避让 + 分层 `Escape` 焦点归还；B3 `<img onerror>`/`<svg onload>`/`javascript:`/`data:`/`vbscript:`/恶意 DOI 拦截；B4 阅读与预览双模式悬停浮卡（XSS/未解析/`<code>` 免疫）+ 预览态双插入阻断；B5 `[[`/`#`/复合 `[@k1; @le` 补全零串扰；B6 未保存内存脏稿（含 4 反引号围栏跳过）零写盘实时生成参考文献；B7 全部 15 个主区浮层双向互斥（15/15）与 0 `pageerror` | **PASS (22/22)** | 前端安全、焦点隔离、XSS 防护与浮层互斥全部零缺陷 |

## 5. 视觉验收（明暗双主题实机截图）

逐张目视核验 `/home/zpm/autostack/plan-artifacts/plan-075/v01-autocite-dark.png` 与 `v01-autocite-light.png`，对照设计图 `docs/plans/attachments/designs/075-autocite-bibtex-citations-library.jpg`：
- **布局与层次还原度**：与设计图高度一致。顶栏依次呈现翠绿书本徽章与 `AutoCite 学术书目与引用工作台` 标题、`全库书目 (5)` / `本文参考文献 (2)` 双模分段切换、`GB/T 7714` / `APA 7th` / `IEEE` 三样式切换器、翠绿 `+ 新增 BibTeX` 主按钮及 `ESC` 关闭钮；下方双栏工作区左栏包含搜索框、`全部 / 已引用 4 / 未引用 1 / 有文献笔记 1` 筛选胶囊与书目卡片列表（含翠绿 `@citekey`、靛蓝期刊/年份、`被 N 篇引用`/`未引用` 徽章与作者行），右栏检查器展示 `@citekey`、`DOI` 靛蓝胶囊、`references.bib : 第 1 行` 溯源标签、大号标题与作者元信息、`GB/T 7714-2015 引文预览` 卡片及复制图标、`插入 [@vaswani2017attention]` / `打开/创建文献笔记` / `复制引文` 动作栏，以及带绿色高亮引文令牌的反链列表。
- **暗/亮双主题对比度与可读性**：暗色主题层次深邃、选中卡片翠绿描边清晰醒目；亮色主题底色纯净、文字与胶囊对比度良好、零暗色串色残留、无文字裁切或布局溢出，视觉验收通过。

## 6. 发现与闭环记录

**当前未闭环阻断发现：2 条（`F-01`、`F-02`，均位于 `src/back/citations.at`）。**

### F-01（阻断 · 数据破坏）：`ct_sanitize_bib_field` 未中和尾部奇数个反斜杠 `\`，导致 `POST /api/citation_add_bib` 写入损坏的 BibTeX 条目并丢失回读

- **违反契约**：PLAN-075 §0/§3 与 SD-02（`docs/specs/editor-safety.md` §21.2）——「自动净化字段值中的控制字符并平衡/转义未闭合花括号，防止破坏 `.bib` 语法结构」。
- **涉及位置**：`src/back/citations.at:664-726`（`ct_sanitize_bib_field`）、`src/back/citations.at:2430-2454`（`ct_format_bib_block`）、`src/back/citations.at:1031-1035`（`ct_parse_bib_file`）。
- **复现输入**：
  向已有 `references.bib` 调用 `POST /api/citation_add_bib`：
  ```json
  {
    "citekey": "trailbs2026",
    "entry_type": "misc",
    "title": "Title Ends With Backslash\\",
    "author": "Bob",
    "year": "2026",
    "venue": "",
    "doi": "",
    "url": "",
    "bib_path": "references.bib",
    "expected_version": "<current_version>"
  }
  ```
- **预期结果**：字段净化确保写入的 BibTeX 字段语法闭合且不破坏 `.bib`；随后 `GET /api/citations_index` 应成功解析出 `trailbs2026` 且 `references.bib` 零 `parse_warnings`。
- **实际结果**：
  1. `POST /api/citation_add_bib` 返回 `{"ok": true, "status": "appended", ...}`，落盘写入：
     ```bibtex
     @misc{trailbs2026,
       title = {Title Ends With Backslash\},
       author = {Bob},
       year = {2026}
     }
     ```
  2. 末尾的 `\` 转义了紧随其后的闭合花括号 `}`。
  3. 立即调用 `GET /api/citations_index` 时，`trailbs2026` 完全丢失（`found: false`），并产生解析告警：
     `{"file":"references.bib","line":30,"message":"BibTeX 条目 @misc{trailbs2026} 字段间缺少逗号或闭合符"}`。
- **修复建议与最小回归**：
  - 在 `ct_sanitize_bib_field` 返回前统计末尾连续反斜杠数量，若为奇数则在末尾补一个 `\`（或将裸反斜杠规范处理，使 `ct_parse_bib_file` 中 `esc_b` 在遇到闭合 `}` 前一定处于 `false` 状态；若补 `\` 成 `\\`，同步确认 `ct_clean_bib_value` 对 `\\` 的往返语义）。
  - 在 `tests/default-editor/075/v01-citations-backend.test.mjs` 新增尾部反斜杠（如 `Title Ends With Backslash\` 与 `\\\`）追加并回读零告警断言。

### F-02（阻断 · UTF-8 字符删毁）：`ct_sanitize_bib_field` 与 `ct_clean_bib_value` 在反斜杠后硬编码 `+ 2` 字节步进/切片，导致多字节 UTF-8 字符被静默删毁

- **违反契约**：`src/back/citations.at` UTF-8 字节安全与无损净化不变式（使用 `blen`/`cw`/`sub` 字节偏移时必须按 `cw(s, pos + 1)` 步进完整 UTF-8 标量，禁止对多字节字符做 `+ 1`/`+ 2` 截断切片）。
- **涉及位置**：
  - `src/back/citations.at:687-688`（`ct_sanitize_bib_field` Pass 1：`if ch == "\\" && p + 1 < bl { p = p + 2 }`）
  - `src/back/citations.at:714-716`（`ct_sanitize_bib_field` Pass 2：`safe = safe + trimmed.sub(p, p + 2); p = p + 2`）
  - `src/back/citations.at:640-644`（`ct_clean_bib_value`：`var nxt str = raw.sub(i + 1, i + 2)`，同源隐患）
- **复现输入**：
  调用 `POST /api/citation_add_bib`：
  ```json
  {
    "citekey": "cjkbs2026",
    "entry_type": "misc",
    "title": "测试\\中文 {未闭合",
    "author": "李\\明",
    "year": "2026",
    "venue": "",
    "doi": "",
    "url": "",
    "bib_path": "references.bib",
    "expected_version": "<current_version>"
  }
  ```
- **预期结果**：写入与回读的标题完整保留 UTF-8 中文字符 `中`（`title = {测试\中文 \{未闭合}`，回读 `title === "测试\\中文 {未闭合"`），零字符丢失或乱码。
- **实际结果**：
  - 因为 `title` 含未闭合 `{` 触发 Pass 2，`trimmed.sub(p, p + 2)` 在 3 字节汉字 `中` 的第 1 字节处强行截断，随后 `p = p + 2` 落入多字节 UTF-8 续字节中段，导致汉字 `中` 被**静默删除**！
  - 磁盘 `references.bib` 实际写入 `title = {测试\文 \{未闭合}`，回读得到损坏标题 `"测试\\文 {未闭合"`。
- **修复建议与最小回归**：
  - 在 `ct_sanitize_bib_field`（Pass 1 与 Pass 2）和 `ct_clean_bib_value` 中遇到 `\` 且 `p + 1 < bl` 时，参照 `ct_scan_line_citations`（L1893-1895）使用 `var nw int = cw(s, p + 1); if nw <= 0 { nw = 1 }`，完整切片 `s.sub(p, p + 1 + nw)` 并步进 `p = p + 1 + nw`（在 `ct_clean_bib_value` 中仅当 `nw == 1` 时判断 ASCII 转义字符）。
  - 在 `tests/default-editor/075/v01-citations-backend.test.mjs` 新增 `测试\中文 {未闭合` 追加与精确回读断言，复跑 `--plan 075` 连续 2 轮全绿后进入聚焦复审。

## 7. 冻结文档增量与后续闭环门

- **待复审后冻结的文档增量**：
  - SD-01：`docs/specs/editor-host-capabilities.md` §1.30
  - SD-02：`docs/specs/editor-safety.md` §21
  - legacy `specs.json` 零修改。
- **下一步动作**：
  1. 转交 `work` 修复 `F-01`、`F-02`（`src/back/citations.at`）并在 `tests/default-editor/075/v01-citations-backend.test.mjs` 补充对应回归断言，重新编译后端并复跑 `--plan 075`（连续 2 轮全绿、`wallMs <= 10000 ms`）。
  2. 由独立复审者对修复提交执行聚焦复审（复现并验证 `F-01`/`F-02` 闭环及未受影响基线）后，方可授予最终 `pass` 并进入 T-05（merge）。
