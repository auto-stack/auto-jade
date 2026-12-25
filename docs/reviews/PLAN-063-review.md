# PLAN-063 独立终审（T-04 · Final Review）

- plan_id: PLAN-063 · plan_revision: 1 · feature_name: AutoBase 本地可编辑多维数据库视图（表格 / 看板 / 画廊）
- review_scope: **final**
- verdict: **`pass`**（首轮独立终审通过：受审提交 `1126016` 完整交付 AutoBase 后端无损 Frontmatter 写回与独立视图持久化契约，以及表格 / 看板拖拽 / 画廊三视图交互前端与脏标签安全守卫。独立复跑 `--plan 063` **2/2 PASS（88/88 断言：`277 ms` / `5853 ms`，全案 `wallMs <= 10000 ms`）**，相邻跨计划回归 `--plan 062` **2/2 PASS（61/61 断言）**、`--plan 061` **3/3 PASS（119/119 断言）**，独立对抗探针 **26/26 PASS**（覆盖无头部含双 `---` 水平线文档、无头部空值清空零写盘、EOF 闭合 `---`、YAML 冒号/井号/引号/反斜杠往返与换行注入拦截、无关嵌套与多行块标量 YAML 逐字节保留、9 类路径穿越/绝对路径/点目录/非文档扩展名/内外符号链接/非法属性键/空版本安全边界零写盘、视图配置错误版本与非对象 JSON 回退、干净打开标签写回后二次编辑并 `Save` 零冲突、后台非活动脏标签拦截零写盘、外部磁盘并发修改版本冲突拒写、看板 `+ 新建文档` 文件名净化/标签预填/重名拒覆盖、`Escape` 三层优先级链与空工作区三视图渲染）。目视核验 4 张 Dark/Light 截图对照设计图达标，上游 5 仓、`vendor/themes` 与 legacy `specs.json` 零修改，规范增量 SD-01/SD-02 一致无误。记录 3 条非阻断打磨观察，可移交 T-05 归档合入。）
- 审阅日期：2026-12-25
- reviewed_commit：
  - `auto-jade`：**`1126016612367a43c6ea3f3b0001df9c48f2f807`**（分支 `plan-063-dev`，基点 `7f79d59ab23c213747d3cdefa5f4440902ee3637`）
  - `auto-ui`：**`1940ef376b292372411b740cf748c8a5ebf4ce7a`**（干净零改动）
  - `auto-down`：**`ec81459e1beb996235032d3f077124276cb858ab`**（干净零改动）
  - `auto-lang`：**`16fe0633b03f97de7523be5af8977905b291ce31`**（干净零改动）
  - `auto-web`：**`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`**（干净零改动）
  - `auto-parser`：**`9413f7411e2f8ffb95b49a1fb9a18924aa696bb9`**（干净零改动）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与 work 会话分离），严格遵守 review 阶段不修改实现与测试代码、不执行合入纪律；仅在 `auto-jade` 工作树提交本评审报告与计划状态/§6 复审回执（documentation-only 提交，保持上述 `reviewed_commit` 不变）。
- 亲测与实勘范围：
  - **全量 diff 与代码审读**：逐文件审阅 `7f79d59..1126016`（19 文件，+4663/-7）：`src/back/base.at`（1246 行）、`src/back/api.at`、`scripts/autobase-client.ts`（2189 行）、`src/front/base_panel.at`（51 行）、`src/front/editor_store.at`、`src/front/pkm_util.at`、`src/front/app.at`（实测 9630 行 < 9700 行红线）、`scripts/regen-vue.mjs`、规范增量 `docs/specs/{editor-host-capabilities,editor-safety}.md` 以及 `tests/default-editor/063/` 全套用例。核实上游 5 仓、`vendor/themes` 与 legacy `specs.json` 零改动。
  - **定向测试与相邻回归独立复跑**（隔离端口 `9637`/`6381`，`PATH="/usr/lib/chatgpt/resources:$PATH"` Node v24）：
    - `--plan 063`：**2/2 PASS（88/88 断言，`277 ms` / `5853 ms`，均 ≤ `10000 ms`）**。
    - `--plan 062`：**2/2 PASS（61/61 断言，`4330 ms` / `4172 ms`）**。
    - `--plan 061`：**3/3 PASS（119/119 断言，`586 ms` / `6219 ms` / `2929 ms`）**。
  - **独立对抗探针（26/26 PASS）**：针对 `1126016` 在隔离端口（`9647` / `9648`/`6392` / `9649`/`6393`）运行后端与无头 Chromium 专项探针，实证水平线 `---` 防误判、YAML 特殊字符与换行注入防护、无关嵌套/多行 YAML 保留、9 类路径/符号链接/键名/版本边界拒写、视图配置多形态损坏回退、干净标签写回后二次保存零冲突、后台脏标签拦截、外部磁盘冲突拒覆写、看板排他建档净化/标签预填/重名拒绝、`Escape` 三层优先级链与空工作区三视图渲染。
  - **视觉截图目视核验**：逐张通过 `read_file` 审看 `/home/zpm/autostack/plan-artifacts/plan-063/` 下全部 4 张截图（`v01-base-table-dark.png`、`v02-base-kanban-dark.png`、`v02-base-kanban-light.png`、`v03-base-gallery-dark.png`），对照设计图 `docs/plans/attachments/designs/063-autobase-editable-views.jpg`。
- 未运行范围（如实保留）：原生 AV 桌面窗口（Iced）看板拖拽视图不在本计划无头终审范围内，已在 SD-01 已知限制中明确记录。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-063/`；审阅前全部 6 仓 `git status -s` 干净。

| 仓 | 分支 | 基点 | 受审 HEAD (`reviewed_commit`) | 改动范围核查 |
| --- | --- | --- | --- | --- |
| `auto-jade` | `plan-063-dev` | `7f79d59` | **`1126016612367a43c6ea3f3b0001df9c48f2f807`** | 19 文件（+4663/-7）；**零改 `vendor/themes`、零写 legacy `specs.json`** |
| `auto-ui` | detached `HEAD` | `1940ef37` | **`1940ef376b292372411b740cf748c8a5ebf4ce7a`** | 只读零改动 |
| `auto-down` | detached `HEAD` | `ec81459e` | **`ec81459e1beb996235032d3f077124276cb858ab`** | 只读零改动 |
| `auto-lang` | detached `HEAD` | `16fe0633` | **`16fe0633b03f97de7523be5af8977905b291ce31`** | 只读零改动 |
| `auto-web` | detached `HEAD` | `f5ea2536` | **`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`** | 只读零改动 |
| `auto-parser` | detached `HEAD` | `9413f741` | **`9413f7411e2f8ffb95b49a1fb9a18924aa696bb9`** | 只读零改动 |

- 前置依赖：`depends_on: [PLAN-062]` 已在基线内，且 PLAN-062/061 独立复跑全部零回归。
- 语义基线：PLAN-063 r1（`docs/plans/063-autobase-editable-views.md`）§2 架构方案、§3 详细设计与规范增量、§4 测试设计、§5 执行步骤。

## 3. 验收 → 证据映射

| 验收项 | 状态 | 实测与核查摘要 |
| --- | --- | --- |
| **AC-01 / V-01（T-01）** 后端 `/api/base_query`、`/api/base_patch_prop`（`[0, fmEnd)` 逐字节无损 + PLAN-044 版本门 + 路径边界）、`/api/base_views_{get,set}`（独立持久化与损坏回退） | **通过** | `063-v01-base-backend-lossless-patch` **60/60 (`277 ms`)** + 独立探针 P01–P07 实证：`base_query` 纯只读零写盘，精确提取 `.md`/`.ad` 路径、目录、格式、字节数、磁盘版本、YAML 字段（含块列表/内联数组 `tags` 与 `custom_props`）及正文摘要；`b_split_doc` 无损剖分保留 UTF-8 BOM（`EF BB BF`）、CRLF/LF、YAML 注释、无关嵌套/多行块标量及 100% 逐字节恒等正文（含正文 `---` 水平线、代码围栏 `---`、双链与尾空行，且 EOF 闭合 `---` 与无头部文档前插/空值无操作均精确）；YAML 冒号/井号/引号/反斜杠自动转义往返，换行注入被单行转义拦截；路径穿越、绝对路径、`.auto-jade`/`.trash` 点目录、非文档扩展名、内外符号链接（`fs.canonical` 精确恒等校验）、非法属性键、非 UTF-8 文件、空/过期 `expected_version` 均拒绝写盘且零磁盘副作用；`base_views_get` 缺失零建档，截断/错误版本/非对象 JSON 均安全回退默认视图并设 `corrupt: true`，写入严格隔离于 `<user_data_dir>/base-views.json`。 |
| **AC-02 / V-02（T-02）** AutoBase 三视图前端（表格原地编辑与筛选排序、看板拖拽换列与排他新建、画廊卡片点击打开、脏标签防覆写、干净标签无脏同步、入口与 `Escape` 焦点归还） | **通过** | `063-v02-table-kanban-gallery-vue` **28/28 (`5853 ms`)** + 独立探针 P08–P13 实证：Ribbon「数据库」图标、`Ctrl+Shift+K`、`Ctrl+Shift+P` 命令面板与视图菜单四入口完整接入；表格列头排序、目录/状态/标签/搜索筛选及 `title`/`status`/`priority`/`tags` 原地写回准确；看板 HTML5 拖拽跨列原子更新磁盘且正文逐字节恒等、刷新页面后视图模式与卡片状态持久保持；看板 `+ 新建文档` 净化文件名、预填列 `status` 与当前筛选标签，并通过 PLAN-044 `mode="create"` 拒绝覆盖同名文件；画廊网格点击卡片关闭浮层并打开文档；活动与后台脏标签均被 `.jade-base-dirty-guard` 拦截零写盘并还原控件；干净打开标签经 `BaseSyncCleanTab` 同步缓冲与 `disk_version` 保持 `dirty=false`，且后续编辑器内修改并 `Save()` 零冲突落盘；外部并发改写触发版本冲突提示且零覆写；`Escape` 严格遵循「内联表单 / 命令面板 → 关闭 AutoBase 并归还 `.cm-content` 焦点」优先级链；空工作区三视图渲染干净，全程零 `pageerror`、零外网请求。 |
| **T-03 回归、体量红线与视觉质量** 明暗双主题截图、PLAN-062/061 零回归、`app.at` 体量红线 | **通过** | `--plan 062` **2/2 PASS（61/61）**、`--plan 061` **3/3 PASS（119/119）**；`app.at` = 9630 行（< 9700）；4 张 Dark/Light 截图目视核验达标（见 §5）。 |
| **SD-01 / SD-02 规范增量** | **冻结一致** | `docs/specs/editor-host-capabilities.md` §1.18 与 `docs/specs/editor-safety.md` §12 与实现、测试证据及已知限制（原生 AV 桌面端留待后续）完全一致；零 legacy `specs.json` 写入。 |

## 4. 实测记录

### 4.1 定向计划与相邻回归（本会话独立复跑 @ `1126016`，2026-12-25）

命令前缀：`export PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_EXE=/home/zpm/autostack/auto-man/target/debug/auto CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-063/target AUTO_JADE_063_PORT=9637 AUTO_JADE_063_FRONT_PORT=6381`

| 套件 / 用例 | 断言（实测 / 下限） | wallMs | ≤ 10000 ms | 结果 |
| --- | --- | --- | --- | --- |
| `063-v01-base-backend-lossless-patch` | 60/60（≥26） | `277 ms` | 是 | **PASS** |
| `063-v02-table-kanban-gallery-vue` | 28/28（≥28） | `5853 ms` | 是 | **PASS** |
| `062-v01-global-graph-and-filters-vue` | 36/36（≥28） | `4330 ms` | 是 | **PASS** |
| `062-v02-local-graph-and-ghost-create-vue` | 25/25（≥22） | `4172 ms` | 是 | **PASS** |
| `061-v01-publishing-capability-backend` | 63/63（≥28） | `586 ms` | 是 | **PASS** |
| `061-v02-publish-brick-and-fallback-vue` | 21/21（≥21） | `6219 ms` | 是 | **PASS** |
| `061-v03-editor-brick-and-block-sync-vue` | 35/35（≥24） | `2929 ms` | 是 | **PASS** |

### 4.2 独立对抗探针（26/26 PASS，0 failures）

在隔离端口（`9647` / `9648`+`6392` / `9649`+`6393`）实跑覆盖以下关键边界：
- `P01a/b/c-hr-no-fm`：无 Frontmatter 但正文含两处 `---` 水平线的 `.md` 正确判为 `has_frontmatter=false`，写入 `status` 前插头部后原正文（含两处 `---`）100% 逐字节恒等。
- `P02a/b-noop-clear`：无 Frontmatter 文档清空 `status` 返回 `status=no-change`，零写盘。
- `P03a/b-hr-with-fm & eof-fm`：带 Frontmatter 且正文含 `---` 水平线正文逐字节恒等；EOF 无尾换行闭合 `---`（`---\ntitle: EOF Only\n---`）更新后精确产出 `---\ntitle: EOF Only\nstatus: 已完成\n---`。
- `P04a/b/c-yaml-special-and-injection`：含冒号与井号（`foo: bar # not a comment`）、双引号与反斜杠（`Plan: "Alpha" \ Test`）自动加引号转义并精确往返；换行注入载荷（`hacked\n---\n# INJECTED\npriority: P0`）被单行折叠并加引号，既不破坏 Frontmatter 界符也不篡改 `priority`。
- `P05-nested-multiline-yaml-and-body-preserved`：清空 `tags` 块列表时，无关嵌套映射 `meta:`（含子列表）与多行块标量 `summary: |` 及正文 100% 逐字节保留。
- `P06a/b-security-probes`：绝对路径 `/etc/passwd`、`.auto-jade/`、`.trash/`、非文档扩展名 `notes.txt`、工作区内符号链接 `internal-sym.md`、工作区外符号链接 `ext-sym.md`、含换行键名、数字开头键名与空 `expected_version` 全部被拒且工作区/外部目标零写盘。
- `P07a/b-views-corrupt-variants`：`version: 99` 与非对象 JSON `[1, 2, 3]` 均返回 `source=fallback-corrupt, corrupt=true` 并回退默认表格视图。
- `P08a/b-clean-tab-followup-save`：干净打开标签经 AutoBase 修改 `status` 与内联铅笔编辑 `title` 后保持 `dirty=false` 且缓冲同步；关闭 AutoBase 后用户继续编辑并 `Save()` 零冲突落盘（`dirty=false, conflict=false`），磁盘同时保留 AutoBase 改写与后续正文编辑。
- `P09-background-dirty-tab-blocked`：后台非活动打开脏标签写回同样被 `.jade-base-dirty-guard` 拦截，零写盘且下拉值复位。
- `P10a/b-kanban-create-sanitize-prefill-collision`：激活 `#核心` 筛选时在看板「进行中」列创建 `任务: 测试/A?B` 自动净化为 `任务-测试-A-B.ad` 并预填 `status: 进行中` 与 `- 核心`；再次同名创建被 `mode="create"` 拒绝并提示「已存在，未覆盖」，原文件逐字节未变。
- `P11a/b/c/d-escape-precedence`：`Escape` 依次优先关闭看板内联创建表单（浮层保持）→ 关闭 `Ctrl+Shift+P` 命令面板（浮层保持）→ 关闭 AutoBase 浮层并归还焦点至 `.cm-content`，全程零 `pageerror`。
- `P12-external-stale-conflict`：外部进程改写磁盘后，AutoBase 写回收到 `conflict` 拒绝并展示警告横幅，外部磁盘修改零覆写。
- `P13-empty-workspace`：空工作区下表格空态、看板 4 默认空列（`待办`/`进行中`/`已完成`/`未分类`）、画廊空态均无报错渲染。

## 5. 视觉审查（对照 `063-autobase-editable-views.jpg`）

逐张通过 `read_file` 审阅 `/home/zpm/autostack/plan-artifacts/plan-063/` 下全部 4 张截图：
- `v01-base-table-dark.png`：顶栏（标题 + 翡翠绿「仅更新 Frontmatter · 正文逐字节无损」徽章 + 刷新/关闭）与单行紧凑工具栏（`表格/看板/画廊` 分段切换 + 目录/状态/标签筛选 + 搜索框 + 排序字段/方向 + `显示 6 / 6 条记录` + `+ 新建记录`）排布整齐无折行无挤压；表格 7 列对齐工整，状态胶囊下拉、优先级（`P0`/`P1`/`P2`）色阶区分鲜明，`#标签 ×` 与 `+ 标签` 虚线按钮、`.ad`/`.md` 等宽徽章及 `打开` 钮层次清晰，无裁切无溢出。
- `v02-base-kanban-dark.png`：顶部绿底写回轻提示（`✓ 已更新「YAML 增量无损写入器」的 tags（正文逐字节无损）`）清晰克制；看板按状态分列（`待办`/`进行中`/`已完成`/`归档`/`未分类` 横向可滚动），每张卡片展示标题、两行摘要截断、优先级与标签胶囊、格式徽章及底栏目录/快捷状态下拉，列底 `+ 新建文档` 虚线按钮视觉统一。
- `v02-base-kanban-light.png`：浅色主题下表面层级（白底卡片 / 浅灰容器）、描边对比度、各类彩色胶囊（`P0` 红、`P1` 琥珀、`P2` 绿、`#标签` 靛蓝、状态色阶）与顶部绿徽章文字均具良好可读性，无暗字撞底或高亮过曝。
- `v03-base-gallery-dark.png`：响应式卡片网格展示全部 7 条记录（含左侧文件树与第 7 张新创建的 `看板新建任务.ad`），每张卡片顶部 4px 状态色条、状态/优先级/格式徽章、标题、两行摘要（无摘要优雅回退「（暂无正文摘要）」）、标签与底栏目录/等宽路径排布均衡，对比度优秀。

## 6. 发现与非阻断观察

**当前阻断发现：0 条（0 blocking findings）。**

记录以下 3 条非阻断打磨观察（供后续迭代择机优化，不影响 PLAN-063 验收与合入）：
1. **修改 `title` 时轻提示显示旧标题（极低 / UI 细节）**：`scripts/autobase-client.ts::patchProp` 第 1143 行在 `res.status === 'saved'` 后展示 `已更新「${item.title}」的 ${key}`；虽然第 1129 行已用 `res.item` 更新 `this.items[idx]`，但局部变量 `item` 仍指旧记录（表格与磁盘均为新标题）。后续可改为 `res.item?.title || item.title`。
2. **`base-views.json` 结构校验粒度（低 / 防御加固）**：`src/back/base.at::bv_validate_json_object` 通过顶层括号/引号配对与 `version == 1` 识别损坏配置，已可靠拦截截断文件、非对象 JSON 及不支持版本号，且所有枚举字段均经白名单规范化；若构造出括号恰好配平且含 `"version": 1` 的非法 JSON，字段会回退默认而不置 `corrupt: true`。后续若引入标准 JSON 解析器可进一步收紧。
3. **带行内注释的块列表键更新边界（极低 / 罕见 YAML 写法）**：`src/back/base.at::b_fm_set_list` 仅在 `old_val == ""` 时跳过旧缩进 `- ` 项；若文档手工写作 `tags: # comment` 后跟块列表项，更新 `tags` 时可能残留旧列表行（标准 `tags:` 块列表与内联 `[a, b]` 数组均无问题）。

## 7. 冻结规范增量与后续关口

- **冻结规范增量**（已核对一致，由 T-05 随合入发布）：
  - `SD-01`：`docs/specs/editor-host-capabilities.md` §1.18
  - `SD-02`：`docs/specs/editor-safety.md` §12
- **待关闭关口**：T-05（`merge`）— fast-forward 合入 `plan-063-dev`、更新路线图与计划归档并清理 `/home/zpm/autostack/.wt/jade-063`。
