# PLAN-064 独立终审（T-04 · Final Review）

- plan_id: PLAN-064 · plan_revision: 1 · feature_name: 实时块级转嵌（`![[...]]`）、智能模板引擎与书签系统
- review_scope: **final**
- verdict: **`pass`**（第二轮独立复审通过：受审提交 `adb6e6f` 彻底闭环首轮检出的全部 3 项阻断发现 `F-01`、`F-02`、`F-03` 及 `v01` 截图环路卡滚距打磨。独立复跑 `--plan 064` **2/2 PASS（82/82 断言：`189 ms` / `5628 ms`，全案 `wallMs <= 10000 ms`）**，相邻回归 `--plan 063` **2/2 PASS（88/88 断言：`266 ms` / `5558 ms`）**与 `--plan 062` **2/2 PASS（61/61 断言，首轮 `4212 ms` / `3993 ms`）**全部零回归；独立对抗探针全量重跑 **24/24 PASS（0 FAIL）**，验证单遍变量展开零二次替换、`![[Target|Alias]]` 与 `![[Target#Heading|Alias]]` 精确解析切片、嵌套文档单/多反引号行内代码 `` `![[...]]` `` 严格零展开、软链/隐藏目录/越界拦截、`templates/daily.md` 回退与排他新建、书签去重/非法路径拒写/损坏 JSON 安全回退、自嵌与 5 层深度阻断、XSS 转义防护、阅读/预览/块级富文本三态拒绝插入及 `Escape` 焦点归还。目视复核更新后的 `v01-transclusion-and-bookmarks-dark.png` 环路卡双行文案完整入镜，上游 5 仓、`vendor/themes` 与 legacy `specs.json` 零改动，规范增量 SD-01/SD-02 一致无误，可移交 T-05 归档合入。）
- 审阅日期：2026-12-25
- reviewed_commit：
  - `auto-jade`：**`adb6e6f70286458900f5cdd4e0fbbe621e4fcf9d`**（分支 `plan-064-dev`，基点 `4b0e72b7a81ae7e0369afdd455be6f818fd4b9c2`；首轮受审提交 `5721abc`）
  - `auto-ui`：**`1940ef376b292372411b740cf748c8a5ebf4ce7a`**（干净零改动）
  - `auto-down`：**`ec81459e1beb996235032d3f077124276cb858ab`**（干净零改动）
  - `auto-lang`：**`20cc15202bf305f7b7b98b8ab14e7ad3c9a100ad`**（干净零改动）
  - `auto-web`：**`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`**（干净零改动）
  - `auto-parser`：**`9413f7411e2f8ffb95b49a1fb9a18924aa696bb9`**（干净零改动）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与 work 会话分离），严格遵守 review 阶段不修改实现与测试代码、不执行合入纪律；仅在 `auto-jade` 工作树提交本评审报告与计划状态/§6 复审回执（documentation-only 提交，保持上述 `reviewed_commit` 不变）。
- 亲测与实勘范围：
  - **全量 diff（Round 1 `4b0e72b..5721abc`）与修复 diff（Round 2 `b9c325a..adb6e6f`）审读**：逐文件审阅 `src/back/{templates_bookmarks,api,layout_prefs}.at`、`scripts/{transclusion-templates-client.ts,regen-vue.mjs}`、`src/front/{template_bookmarks_panel,editor_store,pkm_util,app}.at`（`app.at` 实测 9672 行 < 9700 行红线）、规范增量 `docs/specs/{wiki-link-navigation,editor-host-capabilities}.md` 与 `tests/default-editor/064/`。Round 2 修复仅改动 5 个预期文件（+239/-38）；核实上游 5 仓、`vendor/themes` 与 legacy `specs.json` 零改动。
  - **定向测试与相邻回归独立复跑**（隔离端口 `9647`/`6481`、`9648`/`6482`，`PATH="/usr/lib/chatgpt/resources:$PATH"` Node v24）：
    - Round 2 @ `adb6e6f` `--plan 064`：**2/2 PASS（82/82 断言：`189 ms` / `5628 ms`，均 ≤ `10000 ms`）**。
    - Round 2 @ `adb6e6f` `--plan 063`：**2/2 PASS（88/88 断言：`266 ms` / `5558 ms`）**。
    - Round 1 @ `5721abc` `--plan 062`：**2/2 PASS（61/61 断言：`4212 ms` / `3993 ms`；Round 2 未触及图谱与公共布局代码，结果沿用有效）**。
  - **独立对抗探针（Round 2 @ `adb6e6f`：24/24 PASS，0 FAIL）**：在隔离端口（`9651` / `9652`+`6486`）全量重跑 24 项后端与无头 Chromium 边界探针，首轮全部 6 项失败（`P01b`/`P01c`/`P01d`/`P05a`/`P05b`/`P08b`）均已转绿且 18 项原通过项无回退。
  - **视觉截图目视核验**：逐张通过 `read_file` 审看 `/home/zpm/autostack/plan-artifacts/plan-064/` 下全部 3 张截图（含 Round 2 更新后的 `v01-transclusion-and-bookmarks-dark.png` 及 `v02-template-modal-{dark,light}.png`），对照设计图 `docs/plans/attachments/designs/064-transclusion-templates-bookmarks.jpg`。
- 未运行范围（如实保留）：原生 AV 桌面窗口（Iced）的转嵌渲染卡片与模板弹层不在本轮无头审阅范围内，已在 SD-02 已知限制中如实保留。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-064/`；审阅前全部 6 仓 `git status -s` 干净。

| 仓 | 分支 | 基点 | 受审 HEAD (`reviewed_commit`) | 改动范围核查 |
| --- | --- | --- | --- | --- |
| `auto-jade` | `plan-064-dev` | `4b0e72b` | **`adb6e6f70286458900f5cdd4e0fbbe621e4fcf9d`** | Round 1 `5721abc` + Round 2 修复 `adb6e6f`；**零改 `vendor/themes`、零写 legacy `specs.json`** |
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
| **AC-01 / V-01（T-01）** 后端 `templates_list`、`template_render`、`daily_note_with_template_impl`、`bookmarks_{get,set}` | **通过** | `064-v01-templates-bookmarks-backend` **45/45 (`189 ms`)** + 独立探针 P01a–P04c 全部通过：`templates_list` 严格只读零写盘，跳过工作区内外软链、隐藏点目录与非 UTF-8 文件并合并 3 套内置模板；`tb_expand_vars` 单遍从左到右扫描彻底杜绝跨变量与自展开（`Literal {{folder}}`、`Hi {{ title }}`、`date_override="{{title}}"` 均原样保真）；`daily_note_with_template_impl` 严格排他新建（绝不覆写既有今日笔记，按 `daily.ad` → `daily.md` → 默认回退）；`bookmarks_{get,set}` 独占 `<user_data_dir>/bookmarks.json`，缺失零建档、重复/前导 `#` 去重、6 类穿越/绝对/换行路径零写盘拒写、5 类截断/错版本/非对象损坏 JSON 安全回退 `corrupt: true`。 |
| **AC-02 / V-02（T-02）** 实时块级转嵌、智能模板选择弹层与独立书签前端 | **通过** | `064-v02-transclusion-templates-bookmarks-vue` **37/37 (`5628 ms`)** + 独立探针 P05a–P14 全部通过：阅读/只读预览/分屏右侧阅读/块级富文本均无损渲染 `.jade-transclusion-card`（`contenteditable="false"` 不置脏、源与宿主磁盘字节 100% 恒等）；支持 `![[Target]]`、`![[Target#Heading]]`、`![[Target#^block]]`、`![[Target|Alias]]`、`![[Target#Heading|Alias]]` 及行内段落嵌入；顶层与嵌套文档中的围栏代码块及单/多反引号行内代码均严格不展开；分屏编辑未保存目标页立即亮起 `实时同步` 内存脏联动；`A → B → A`、自嵌 `self → self` 与 5 层超深（`depth > 3`）均由琥珀色阻断卡安全拦截；目标/锚点缺失展示中性占位卡；点击 `↗` 跳源并定位锚点；XSS 载荷（`<img onerror>`、`<script>`）严格转义零执行；模板弹层（`Ctrl+Shift+P`/`Ctrl+Shift+T`/文件菜单）支持搜索、上下键选择、变量预览、单步 `Ctrl+Z` 整体撤销、只读/预览/富文本三态诚实拒绝插入、PLAN-044 排他新建防覆盖与 `Escape` 焦点归还 `.cm-content`；左栏 `★ 书签`、顶栏收藏星标与大纲章节星标支持收藏/跳转/移除及整页刷新持久化，全过程零 `pageerror`。 |
| **T-03 测试覆盖、回归与体量红线** | **通过** | `--plan 064` **2/2 PASS（82/82：`189 ms` / `5628 ms`）**、`--plan 063` **2/2 PASS（88/88）**、`--plan 062` **2/2 PASS（61/61）**；`app.at` = 9672 行（< 9700）；明暗 3 张截图全部目视核验通过。 |
| **SD-01 / SD-02 规范增量** | **冻结一致** | `docs/specs/wiki-link-navigation.md` §10 与 `docs/specs/editor-host-capabilities.md` §1.19 与最终实现、测试证据及已知限制（原生 AV 桌面端留待后续）完全一致；零 legacy `specs.json` 写入。 |

## 4. 实测记录

### 4.1 定向计划与相邻回归（独立复跑）

命令前缀：`export PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_EXE=/home/zpm/autostack/auto-man/target/debug/auto CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-064/target`

| 套件 / 用例 | 轮次 / 提交 | 断言（实测 / 下限） | wallMs | ≤ 10000 ms | 结果 |
| --- | --- | --- | --- | --- | --- |
| `064-v01-templates-bookmarks-backend` | Round 2 @ `adb6e6f` | 45/45（≥28） | `189 ms` | 是 | **PASS** |
| `064-v02-transclusion-templates-bookmarks-vue` | Round 2 @ `adb6e6f` | 37/37（≥30） | `5628 ms` | 是 | **PASS** |
| `063-v01-base-backend-lossless-patch` | Round 2 @ `adb6e6f` | 60/60（≥26） | `266 ms` | 是 | **PASS** |
| `063-v02-table-kanban-gallery-vue` | Round 2 @ `adb6e6f` | 28/28（≥28） | `5558 ms` | 是 | **PASS** |
| `062-v01-global-graph-and-filters-vue` | Round 1 @ `5721abc`（未受影响） | 36/36（≥28） | `4212 ms` | 是 | **PASS** |
| `062-v02-local-graph-and-ghost-create-vue` | Round 1 @ `5721abc`（未受影响） | 25/25（≥22） | `3993 ms` | 是 | **PASS** |

### 4.2 独立对抗探针（Round 2 @ `adb6e6f`：24/24 PASS，0 FAIL）

在隔离端口（`9651` / `9652`+`6486`）针对 `adb6e6f` 全量复跑 24 项对抗探针，**24/24 PASS**：
- `P01a/b/c/d`（F-01 验证）：`title="Literal {{date}} and {{title}}"`、`title="Literal {{folder}}"`、`title="Hi {{ title }}"`、`date_override="{{title}}"` 均单遍无二次展开，100% 命中期望字面输出。
- `P02a/b`：工作区内软链 `templates/intra-link.ad`、隐藏目录 `templates/.hidden/secret.ad`、非模板目录 `ws:notes.ad` 及穿越 `ws:templates/../notes.ad` 均跳过/拒绝。
- `P03`：仅存在 `templates/daily.md` 时 `POST /api/daily_note` 正确展开并排他创建今日笔记。
- `P04a/b/c`：书签重复与 `#Sec`/`Sec` 去重、6 类非法路径（`../x.ad`、`/etc/passwd`、`C:/x.ad`、`.hidden/x.ad`、`a\nb.ad`、`foo/../bar.ad`）零写盘拒写、5 类损坏 JSON 安全回退。
- `P05a/b`（F-02 验证）：`![[target|Custom Alias]]` 与 `![[target#Security|Sec Alias]]` 均精确解析为 `target.ad` / `target.ad#Security` 的 `.jade-transclusion-card`，零误报缺失卡。
- `P06/P07`：自嵌 `self → self` 与 5 层链 `d1 → d2 → d3 → d4 → d5`（`depth > 3`）均触发琥珀色阻断卡。
- `P08a/b`（F-03 验证）：宿主文档顶层围栏/行内代码及嵌套被转嵌文档内的行内代码 `` `![[target]]` `` 均严格保留字面 `<code>`，零嵌套转嵌卡片生成。
- `P09–P14`：XSS 载荷严格转义（`__xssFired=false`、注入标签 0）、行内段落转嵌保留原文可见、阅读/预览/块级富文本三态拒绝模板插入零改动、搜索框 `Escape` 焦点归还 `.cm-content`、`#Security` 书签跳转目标文档、全程零 `pageerror`。

## 5. 首轮阻断发现闭环记录（Round 1 → Round 2）

| ID | 首轮问题摘要（@ `5721abc`） | Round 2 修复核验（@ `adb6e6f`） | 状态 |
| --- | --- | --- | --- |
| **F-01** | `src/back/templates_bookmarks.at::tb_expand_vars` 顺序 `.replace()` 导致跨变量与带空格变量二次展开 | 改为单遍从左到右 `{{...}}` 扫描器，绝不回扫已替换值；`064-v01` 增补 3 组断言，探针 `P01b/c/d` 全绿 | **已闭环** |
| **F-02** | `scripts/transclusion-templates-client.ts::parseTransclusionRaw` 未剥离 `|Alias`，导致 `![[Target|Alias]]` / `![[Target#Heading|Alias]]` 退化为缺失卡 | `parseTransclusionRaw` 拆分 `alias`、来源标展示别名且 `.autodown-wikilink-label` 优先取 `data-wikilink-title`；`064-v02` 增补 2 组断言，探针 `P05a/b` 全绿 | **已闭环** |
| **F-03** | `renderMarkdownWithNestedTransclusions` 未屏蔽行内代码反引号导致嵌套文档内 `` `![[...]]` `` 被错误展开（违背 SD-01） | 新增 `maskInlineCodeSpans`（兼容单/多反引号）先掩码再匹配行内转嵌，并同步收紧 `fenceChar`；`064-v02` 增补断言，探针 `P08b` 转绿 | **已闭环** |

## 6. 视觉审查（对照 `064-transclusion-templates-bookmarks.jpg`）与非阻断观察

逐张通过 `read_file` 审阅 `/home/zpm/autostack/plan-artifacts/plan-064/` 下全部 3 张截图：
- `v01-transclusion-and-bookmarks-dark.png`（Round 2 已更新并复核）：左栏 5 页签紧凑单行无折行无裁切，书签双项星标清晰；主阅读区顶栏绿底只读徽章、琥珀色 `★ 已收藏` 按钮、转嵌卡片靛蓝左边界/来源标/`![[...]]` 胶囊/`↗` 跳源钮及右栏大纲星标均工整清晰；调整滚距（`scrollTop = 365`）后底部琥珀色环路卡（`⚠ 检测到循环转嵌: 循环A → 循环B → 循环A` 与副文案 `已阻断递归渲染`）双行内容与圆角边框已完整入镜。
- `v02-template-modal-dark.png` & `v02-template-modal-light.png`：明暗双主题居中模板弹层的表面层级、选中行高亮（`架构 RFC`）、`工作区`/`内置` 胶囊、4 个动态变量预览芯片、自定义标题输入框、等宽渲染预览窗及底栏双钮均具高对比度，无裁切无溢出，贴合设计图。

**当前阻断发现：0 条（0 blocking findings）。** 保留 1 条极低优先级非阻断观察（不影响验收与合入）：
1. `store.tpl_mode`（`"insert"` vs `"new"`）当前写入 store 但未在 `renderTemplateModal()` 区分弹窗标题或默认焦点输入框（底栏「插入当前光标」与「从模板新建文档」两按钮始终可用）。

## 7. 冻结规范增量与后续关口

- **冻结规范增量**（已核对一致，由 T-05 随合入发布）：
  - `SD-01`：`docs/specs/wiki-link-navigation.md` §10
  - `SD-02`：`docs/specs/editor-host-capabilities.md` §1.19
- **待关闭关口**：T-05（`merge`）— fast-forward 合入 `plan-064-dev`、更新路线图与计划归档并清理 `/home/zpm/autostack/.wt/jade-064`。
