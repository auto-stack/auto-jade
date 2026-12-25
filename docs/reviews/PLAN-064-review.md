# PLAN-064 独立终审（T-04 · Final Review）

- plan_id: PLAN-064 · plan_revision: 1 · feature_name: 实时块级转嵌（`![[...]]`）、智能模板引擎与书签系统
- review_scope: **final**
- verdict: **`needs_fix`**（首轮独立终审不通过：受审提交 `5721abc` 的基础路径完整，独立复跑 `--plan 064` **2/2 PASS（75/75 断言：`183 ms` / `5425 ms`，全案 `wallMs <= 10000 ms`）**、相邻回归 `--plan 063` **2/2 PASS（88/88 断言）**与 `--plan 062` **2/2 PASS（61/61 断言）**全部通过，明暗 3 张截图目视核验整体达标，上游 5 仓、`vendor/themes` 与 legacy `specs.json` 零改动；但独立对抗探针（**18/24 PASS，6 FAIL**）复现出 **3 项确定性阻断缺陷**：① `tb_expand_vars` 顺序 `.replace()` 导致跨变量与带空格变量二次展开（F-01）；② 转嵌解析未剥离 `|Alias` 导致 `![[Target|Alias]]` 与 `![[Target#Heading|Alias]]` 均退化为缺失占位卡（F-02）；③ 嵌套转嵌渲染未屏蔽行内代码反引号导致 `` `![[Target]]` `` 在被转嵌文档内被错误展开，直接违背 SD-01（F-03）。需退回 `work` 定向修复 3 项缺陷并补齐回归断言后再行复审。）
- 审阅日期：2026-12-25
- reviewed_commit：
  - `auto-jade`：**`5721abce0e2c314bc88256649ed1a8b538f86cc9`**（分支 `plan-064-dev`，基点 `4b0e72b7a81ae7e0369afdd455be6f818fd4b9c2`）
  - `auto-ui`：**`1940ef376b292372411b740cf748c8a5ebf4ce7a`**（干净零改动）
  - `auto-down`：**`ec81459e1beb996235032d3f077124276cb858ab`**（干净零改动）
  - `auto-lang`：**`20cc15202bf305f7b7b98b8ab14e7ad3c9a100ad`**（干净零改动）
  - `auto-web`：**`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`**（干净零改动）
  - `auto-parser`：**`9413f7411e2f8ffb95b49a1fb9a18924aa696bb9`**（干净零改动）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与 work 会话分离），严格遵守 review 阶段不修改实现与测试代码、不执行合入纪律；仅在 `auto-jade` 工作树提交本评审报告与计划状态/§6 复审回执（documentation-only 提交，保持上述 `reviewed_commit` 不变）。
- 亲测与实勘范围：
  - **全量 diff 与代码审读**：逐文件审阅 `4b0e72b..5721abc`（20 文件，+4277/-10）：`src/back/templates_bookmarks.at`（777 行）、`src/back/api.at`、`src/back/layout_prefs.at`、`scripts/transclusion-templates-client.ts`（2424 行）、`src/front/template_bookmarks_panel.at`（34 行）、`src/front/editor_store.at`、`src/front/pkm_util.at`、`src/front/app.at`（实测 9672 行 < 9700 行红线）、`scripts/regen-vue.mjs`、规范增量 `docs/specs/{wiki-link-navigation,editor-host-capabilities}.md` 以及 `tests/default-editor/064/` 全套用例。核实上游 5 仓、`vendor/themes` 与 legacy `specs.json` 零改动。
  - **定向测试与相邻回归独立复跑**（隔离端口 `9647`/`6481`，`PATH="/usr/lib/chatgpt/resources:$PATH"` Node v24）：
    - `--plan 064`：**2/2 PASS（75/75 断言：`183 ms` / `5425 ms`，均 ≤ `10000 ms`）**。
    - `--plan 063`：**2/2 PASS（88/88 断言：`285 ms` / `5692 ms`）**。
    - `--plan 062`：**2/2 PASS（61/61 断言：`4212 ms` / `3993 ms`）**。
  - **独立对抗探针（18/24 PASS，6 FAIL）**：在隔离端口（`9651` / `9652`+`6486`）执行 24 项后端与无头 Chromium 边界探针，覆盖跨变量/自展开、工作区内软链/隐藏目录/非模板路径拦截、`templates/daily.md` 回退与排他新建、书签去重/6 类非法路径拒写/5 类损坏 JSON 回退、`![[Target|Alias]]` 与 `![[Target#Heading|Alias]]` 别名转嵌、自嵌环路 `A → A`、4 级深度溢出 `depth > 3`、顶层及嵌套围栏/行内代码忽略、XSS `<img onerror>` / `<script>` 转义防护、行内段落转嵌保留原文、阅读/预览/块级富文本三态拒绝模板插入、搜索框内 `Escape` 焦点归还 `.cm-content` 与 `#Heading` 书签跳转。
  - **视觉截图目视核验**：逐张通过 `read_file` 审看 `/home/zpm/autostack/plan-artifacts/plan-064/` 下全部 3 张截图（`v01-transclusion-and-bookmarks-dark.png`、`v02-template-modal-dark.png`、`v02-template-modal-light.png`），对照设计图 `docs/plans/attachments/designs/064-transclusion-templates-bookmarks.jpg`。
- 未运行范围（如实保留）：原生 AV 桌面窗口（Iced）的转嵌渲染卡片与模板弹层不在本轮无头审阅范围内，已在 SD-02 已知限制中如实保留。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-064/`；审阅前全部 6 仓 `git status -s` 干净。

| 仓 | 分支 | 基点 | 受审 HEAD (`reviewed_commit`) | 改动范围核查 |
| --- | --- | --- | --- | --- |
| `auto-jade` | `plan-064-dev` | `4b0e72b` | **`5721abce0e2c314bc88256649ed1a8b538f86cc9`** | 20 文件（+4277/-10）；**零改 `vendor/themes`、零写 legacy `specs.json`** |
| `auto-ui` | detached `HEAD` | `1940ef37` | **`1940ef376b292372411b740cf748c8a5ebf4ce7a`** | 只读零改动 |
| `auto-down` | detached `HEAD` | `ec81459e` | **`ec81459e1beb996235032d3f077124276cb858ab`** | 只读零改动 |
| `auto-lang` | detached `HEAD` | `20cc1520` | **`20cc15202bf305f7b7b98b8ab14e7ad3c9a100ad`** | 只读零改动 |
| `auto-web` | detached `HEAD` | `f5ea2536` | **`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`** | 只读零改动 |
| `auto-parser` | detached `HEAD` | `9413f741` | **`9413f7411e2f8ffb95b49a1fb9a18924aa696bb9`** | 只读零改动 |

- 前置依赖：`depends_on: [PLAN-063]` 已在基线内，且 PLAN-063 / PLAN-062 独立复跑均零回归。
- 语义基线：PLAN-064 r1（`docs/plans/064-transclusion-templates-bookmarks.md`）§2 架构方案、§3 详细设计与规范增量（SD-01/SD-02）、§4 测试设计、§5 执行步骤。

## 3. 验收 → 证据映射

| 验收项 | 状态 | 实测与核查摘要 |
| --- | --- | --- |
| **AC-01 / V-01（T-01）** 后端 `templates_list`、`template_render`、`daily_note_with_template_impl`、`bookmarks_{get,set}` | **未通过（阻断 F-01）** | `064-v01-templates-bookmarks-backend` **42/42 (`183 ms`)** 通过；探针 P02/P03/P04 全部通过（工作区内外软链、隐藏点目录、非 `templates/` 路径、非 UTF-8 均拦截；`templates/daily.md` 回退生效且排他不覆写；书签去重、6 类非法路径零写盘拦截、5 类损坏 JSON 安全回退均成立）。**但探针 P01b/P01c/P01d 命中阻断缺陷 F-01**：`tb_expand_vars` 顺序多次 `.replace()` 会二次展开变量值中含有的 `{{folder}}`、`{{ title }}`、`{{title}}` 等占位符。 |
| **AC-02 / V-02（T-02）** 实时块级转嵌、智能模板选择弹层与独立书签前端 | **未通过（阻断 F-02、F-03）** | `064-v02-transclusion-templates-bookmarks-vue` **33/33 (`5425 ms`)** 通过；探针 P06/P07/P08a/P09/P10/P11/P12/P13/P14 通过（自嵌 `self → self`、4 级深度溢出 `depth > 3`、顶层代码围栏与行内代码忽略、XSS `<img onerror>`/`<script>` 严格转义、行内段落转嵌保留原文、阅读/预览/块级富文本三态拒绝插入、搜索框 `Escape` 归还 `.cm-content` 焦点、`#Heading` 书签跳转与全链零 `pageerror`）。**但探针 P05a/P05b 命中阻断缺陷 F-02**（`![[Target|Alias]]` 与 `![[Target#Heading|Alias]]` 无法解析，退化为缺失占位卡），**探针 P08b 命中阻断缺陷 F-03**（嵌套转嵌文档内行内代码 `` `![[target]]` `` 被错误展开为转嵌卡片，违背 SD-01）。 |
| **T-03 测试覆盖、回归与体量红线** | **需随修复补测** | `--plan 064` 2/2、`--plan 063` 2/2、`--plan 062` 2/2 均绿；`app.at` = 9672 行（< 9700）；需在 `tests/default-editor/064/` 中补充 F-01/F-02/F-03 回归用例。 |
| **SD-01 / SD-02 规范增量** | **待 F-02/F-03 修复对齐** | `docs/specs/wiki-link-navigation.md` §10 声明“忽略代码块与行内代码”并构建于既有双链语法之上，当前实现存在 F-02/F-03 偏离；修复实现后即可与规范完全一致；零 legacy `specs.json` 写入。 |

## 4. 实测记录

### 4.1 定向计划与相邻回归（本会话独立复跑 @ `5721abc`，2026-12-25）

命令前缀：`export PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_EXE=/home/zpm/autostack/auto-man/target/debug/auto CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-064/target`

| 套件 / 用例 | 断言（实测 / 下限） | wallMs | ≤ 10000 ms | 结果 |
| --- | --- | --- | --- | --- |
| `064-v01-templates-bookmarks-backend` | 42/42（≥28） | `183 ms` | 是 | **PASS** |
| `064-v02-transclusion-templates-bookmarks-vue` | 33/33（≥30） | `5425 ms` | 是 | **PASS** |
| `063-v01-base-backend-lossless-patch` | 60/60（≥26） | `285 ms` | 是 | **PASS** |
| `063-v02-table-kanban-gallery-vue` | 28/28（≥28） | `5692 ms` | 是 | **PASS** |
| `062-v01-global-graph-and-filters-vue` | 36/36（≥28） | `4212 ms` | 是 | **PASS** |
| `062-v02-local-graph-and-ghost-create-vue` | 25/25（≥22） | `3993 ms` | 是 | **PASS** |

### 4.2 独立对抗探针（18/24 PASS，6 FAIL）

在隔离端口（`9651` / `9652`+`6486`）针对 `5721abc` 执行 24 项对抗探针：
- **通过（18 项）**：
  - `P01a-title-contains-date-title`：`title="Literal {{date}} and {{title}}"` 因顺序偶然未二次展开（见 F-01 对照）。
  - `P02a/b-symlink-dotdir-outside`：工作区内软链 `templates/intra-link.ad -> ../notes.ad`、隐藏目录 `templates/.hidden/secret.ad`、非模板目录 `ws:notes.ad` 及穿越 `ws:templates/../notes.ad` 均在 `templates_list` 跳过且在 `template_render` 拒绝。
  - `P03-daily-md-template`：仅存在 `templates/daily.md` 时 `POST /api/daily_note` 正确展开并排他创建今日笔记。
  - `P04a/b/c-bookmarks`：重复项与 `#Sec`/`Sec` 去重正确；`../x.ad`、`/etc/passwd`、`C:/x.ad`、`.hidden/x.ad`、`a\nb.ad`、`foo/../bar.ad` 6 类路径全部返回 `invalid-path` 且零写盘；`[1,2,3]`、`{"version":99,"items":[]}`、`{"version":1,"items":[123]}`、`{"version":1}`、`not-json` 5 类损坏文件均返回 `ok:true, corrupt:true, items:[]`。
  - `P06-self-cycle`：`self.ad` 内 `![[self]]` 立即渲染琥珀色环路卡 `检测到循环转嵌: self → self`。
  - `P07-depth-overflow-guard`：5 层链 `d1 → d2 → d3 → d4 → d5` 在深度超限时渲染 `超出最大转嵌深度 (3): d1 → d2 → d3 → d4 → d5`。
  - `P08a-top-level-code-ignored`：宿主文档顶层的围栏代码块与行内代码 `` `![[target]]` `` 均未展开。
  - `P09-xss-safe`：被转嵌文档与目标名中的 `<img src=x onerror="window.__xssFired=true">` 与 `<script>` 均被安全 HTML 转义，`window.__xssFired === false` 且卡片内注入标签数为 0。
  - `P10-inline-embed`：行内嵌入 `Prefix text ![[target#^blk9]] suffix text.` 保留宿主段落可见并在下方挂载转嵌卡片。
  - `P11a/b/c-refuse-insert-modes`：只读阅读模式、只读预览模式与块级富文本模式下点击「插入当前光标」均展示 `.jade-tpl-notice` 提示且正文零改动。
  - `P12-escape-from-search-returns-cm-focus`：模板搜索框输入后按 `Escape` 关闭弹层并将焦点精确归还 `.cm-content`。
  - `P13-bookmark-heading-jump` 与 `P14-zero-pageerrors`：`#Security` 书签点击成功打开 `target.ad`，全过程零 `pageerror`。
- **失败（6 项，归因于下述 3 个阻断发现 F-01 / F-02 / F-03）**：`P01b`、`P01c`、`P01d`、`P05a`、`P05b`、`P08b`。

## 5. 阻断发现（Blocking Findings）

### F-01 · 后端模板变量展开存在跨变量与带空格变量二次展开（`needs_fix`）
- **违背不变量**：`template_render` 单次无递归变量展开（用户传入的 `title`、`folder`、`date_override`、`time_override` 必须作为字面值输出，不得再次被当作模板占位符展开）。
- **相关路径**：`src/back/templates_bookmarks.at` 第 246–256 行（`tb_expand_vars`）。
- **复现输入与实际/期望结果**：
  1. `POST /api/template_render`：`content="T={{title}} F={{folder}}"`, `title="Literal {{folder}}"`, `folder="docs/arch"`
     - 期望：`"T=Literal {{folder}} F=docs/arch"`
     - 实际：`"T=Literal docs/arch F=docs/arch"`（`title` 中的 `{{folder}}` 被后续 `.replace()` 二次展开）
  2. `POST /api/template_render`：`content="T={{title}}"`, `title="Hi {{ title }}"`
     - 期望：`"T=Hi {{ title }}"`
     - 实际：`"T=Hi Hi {{ title }}"`（`{{title}}` 替换为含 `{{ title }}` 的值后被下一行 `{{ title }}` 二次自展开）
  3. `POST /api/template_render`：`content="D={{date}} T={{title}}"`, `date_override="{{title}}"`, `title="RealTitle"`
     - 期望：`"D={{title}} T=RealTitle"`
     - 实际：`"D=RealTitle T=RealTitle"`
- **根因**：`tb_expand_vars` 对整串顺序执行 8 次 `out.replace(...)`，后置替换扫描到前置替换已写入的值。
- **修复建议与最小复验**：将 `tb_expand_vars` 改为从左到右单遍扫描 `raw`（遇 `{{` 查找配对 `}}`，对内部 `trim()` 后匹配 `date`/`time`/`title`/`folder` 写入对应值，否则原样拷贝），并在 `tests/default-editor/064/v01-templates-bookmarks-backend.test.mjs` 增补上述 3 组反例断言。

### F-02 · 实时块级转嵌不支持别名语法 `![[Target|Alias]]` 与 `![[Target#Heading|Alias]]`（`needs_fix`）
- **违背不变量**：Obsidian/AutoJade 标准转嵌与双链别名语法（`![[Target|Alias]]`、`![[Target#Heading|Alias]]`）。
- **相关路径**：`scripts/transclusion-templates-client.ts` 第 900–910 行（`parseTransclusionRaw`）、第 1510–1516 行（`extractEmbedRefsFromElement`）。
- **复现输入与实际/期望结果**：
  1. 宿主文档含 `![[target|Custom Alias]]`（工作区存在 `target.ad`）
     - 期望：正确解析目标 `target.ad` 并渲染 `.jade-transclusion-card`（可选在来源标或胶囊体现别名）。
     - 实际：渲染 `.jade-transclusion-missing`（`目标文档/锚点不存在: ![[target|Custom Alias]]`）。
  2. 宿主文档含 `![[target#Security|Sec Alias]]`（`target.ad` 含 `## Security`）
     - 期望：正确切片 `target.ad` 的 `## Security` 章节并渲染 `.jade-transclusion-card`。
     - 实际：渲染 `.jade-transclusion-missing`（`目标文档/锚点不存在: ![[target#Security|Sec Alias]]`）。
- **根因**：`parseTransclusionRaw` 仅按 `#` 切分，未先按首个 `|` 剥离别名后缀；且 `extractEmbedRefsFromElement` 在 `.autodown-wikilink-label` 路径上以 `rawText || attrTitle` 优先取展示文本而非规范目标属性。
- **修复建议与最小复验**：在 `parseTransclusionRaw` 中按首个 `|` 拆分出 `alias`（保留 `raw` 展示，对左侧部分解析 `target` 与 `#anchor`）；在 `extractEmbedRefsFromElement` 处理 `.autodown-wikilink-label` 时优先取 `data-wikilink-title`（含锚点时保留）；在 `v02-transclusion-templates-bookmarks-vue.test.mjs` 增补 `![[核心规范|规范别名]]` 与 `![[核心规范#数据安全基线|安全别名]]` 断言。

### F-03 · 嵌套转嵌文档内的行内代码 `` `![[...]]` `` 被错误展开（`needs_fix`）
- **违背契约**：SD-01（`docs/specs/wiki-link-navigation.md` §10 明确规定“自动识别独立行与行内 `![[...]]`（忽略代码块与行内代码）”）。
- **相关路径**：`scripts/transclusion-templates-client.ts` 第 1380–1388 行（`renderMarkdownWithNestedTransclusions`）。
- **复现输入与实际/期望结果**：
  - `host.ad` 嵌入 `![[xss-src]]`，`xss-src.ad` 正文含行内代码 ``Inline code in nested: `![[target]]` ``。
  - 期望：卡片内渲染为 `<p>Inline code in nested: <code>![[target]]</code></p>`，不产生嵌套 `.jade-transclusion-card`。
  - 实际：`` `![[target]]` `` 被 `trimmed.matchAll(/!\[\[([^\[\]\r\n]+)\]\]/g)` 匹配并从段落剔除，在 `xss-src.ad` 卡片内错误渲染出一张 `target.ad` 的嵌套 `.jade-transclusion-card`。
- **根因**：`renderMarkdownWithNestedTransclusions` 处理普通段落时先对原始 `trimmed` 执行 `matchAll(/!\[\[...\]\]/g)`，未先隔离/掩码行内代码反引号片段 `` `...` ``。
- **修复建议与最小复验**：在检测与移除段落内行内 `![[...]]` 前，先用占位令牌掩码 `` `[^`\n]+` `` 片段，仅对非代码区域匹配 `![[...]]`，再还原占位令牌送入 `renderInlineMarkdown`；在 `v02` 中补测嵌套文档行内代码不展开。

## 6. 视觉审查（对照 `064-transclusion-templates-bookmarks.jpg`）与非阻断观察

逐张通过 `read_file` 审阅 `/home/zpm/autostack/plan-artifacts/plan-064/` 下全部 3 张截图：
- `v01-transclusion-and-bookmarks-dark.png`：左栏 5 个页签（`文件树 搜索 标签 ★ 书签 回收站 ×`）紧凑单行排布无折行无裁切，书签列表双项（文档与 `#heading` 锚点）星标清晰；主阅读区顶栏绿底只读徽章与琥珀色 `★ 已收藏` 按钮层次分明；两张转嵌卡片（`![[核心规范#数据安全基线]]` 与 `![[核心规范#^enc-rule]]`）靛蓝左边界、来源标、`![[...]]` 胶囊、`↗` 跳源钮及正文排版均高度贴合设计图；右栏大纲标题旁星标对齐工整。
  - *非阻断视觉打磨*：测试脚本 `scrollTop = 310` 使底部琥珀色环路卡（`循环A → 循环B → 循环A`）的第二行副文案「已阻断递归渲染」略微落在视口底缘以下，下轮修复可微调 `scrollTop` 使整张环路卡完整入镜。
- `v02-template-modal-dark.png`：居中模板弹层暗色表面层级、选中行高亮（`架构 RFC` 靛蓝底白字）、`工作区`/`内置` 胶囊徽章、4 个动态变量预览芯片、自定义标题框、等宽预览窗与底栏双钮对比度与间距极佳，无溢出无裁切。
- `v02-template-modal-light.png`：浅色主题下白底卡片、浅灰描边、靛蓝徽章与按钮、变量芯片和预览框均清晰易读，无暗字撞底或过曝。
- *非阻断交互打磨*：`store.tpl_mode`（`"insert"` vs `"new"`）当前写入 store 但未在 `renderTemplateModal()` 区分弹窗标题或默认焦点输入框（两按钮均可用，不影响功能）。

## 7. 下一步动作

- 将 PLAN-064 状态置回 `executing`，重新打开 `T-01`、`T-02`、`T-03`。
- 由 `work` 针对 **F-01、F-02、F-03** 执行有界修复，补齐 `tests/default-editor/064/` 回归断言，重跑 `--plan 064` 及相邻回归后重新提请 T-04 复审。
