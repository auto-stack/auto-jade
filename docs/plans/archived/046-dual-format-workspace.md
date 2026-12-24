---
plan_id: PLAN-046
status: archived
feature_name: 统一 Markdown 和 AutoDown 文件识别与链接归属
author: [codex]
created_at: 2026-12-22T08:09:20Z
updated_at: 2026-12-25T03:30:00Z
completion_kind: delivered
plan_revision: 2
current_step: 5
total_steps: 5
depends_on: [PLAN-041, PLAN-042]
affects: [auto-jade, auto-down, auto-ui, auto-lang]
supersedes_spec_components:
  - docs/specs/name-search.md
  - docs/specs/wiki-link-navigation.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-22-default-editor-roadmap.md#plan-046
---

# PLAN-046 · P0 · 统一 Markdown 和 AutoDown 文件识别与链接归属

## 0. 变更摘要

**auto-jade 牵头。** 同名文件可以区分，树、快开、搜索和导航选择同一目标。

**第 2 批。** [041](041-editor-runtime-and-scoped-checks.md)、[042](042-source-ranges-and-fixtures.md) 已交付，可与 [044](044-versioned-atomic-save.md) 同时开始 T-01，无需等待 [045](../archived/045-tab-save-and-draft-recovery.md)。只读导航接 [043](043-source-editor-and-preview.md) 预览，排他新建接 044。046 在 044 后、045 前合入。见[四批路线](../../analysis/2026-12-22-default-editor-roadmap.md#plan-046)和[合并顺序与修改边界](../../analysis/2026-12-22-default-editor-roadmap.md#p0-integration)。

## 1. 目标

在显式打开的工作区内安全共存 `.md` 与 `.ad`。用户能看清打开的是哪一个文件，旧库的唯一链接继续生效。

## 2. 架构方案

把文件类型、后缀显示和规范相对路径由一处提供。文件树先读节点种类再判断扩展名，索引与链接解析共享候选目录和格式策略。

| 仓库 | 交付责任 |
| --- | --- |
| auto-jade | 改 `src/back/wsys.at`、`api.at`、`src/front/{app,status_bar,editor_store}.at`。共用类型判定、候选目录、相对路径与歧义提示。 |
| auto-down | 用 042 输出区分标准链接、双链、锚点、转义和代码。Markdown 默认保留字面双链，启用库扩展须显式选择。 |
| auto-ui | 让文件树、快开和状态区展示后缀及路径，在消歧选择时保留目标身份。优先复用控件。 |
| auto-lang | 只在规范路径、后缀或文件类型 API 缺口有最小复现时改动，核对大小写敏感和不敏感卷。 |

## 3. 技术栈

Auto 后端与 Store、AutoDown 源位置、文件树、快速打开和反链面板。文中路径以所属仓库为准。端别、版本和仓间路径按[设计约定](../../ARCHITECTURE.md#default-editor-design)核对。

## 4. 需求分析与背景调查

`collect_ad_pages` 只收小写 `.ad`，树点击以字符串包含 `.ad` 分流，`status_bar.at` 写死后缀。`resolve_target` 同一优先级取遍历首项。

本案只读解析及安全新建。047 完成前关闭受影响的批量改写，单文件模式不启动库扫描。参见[评估实录](../../analysis/2026-12-22-default-editor-readiness.md)、[路线与基线](../../analysis/2026-12-22-default-editor-roadmap.md#plan-046)及[name-search](../../specs/name-search.md)、[wiki-link-navigation](../../specs/wiki-link-navigation.md)。本轮授权为制定计划，未变更实现、关联或发行状态。

## 5. 详细设计

### 并行修改边界与交接

- **目录与解析**　格式判定和候选消歧优先放在拟增 `src/back/document_catalog.at`。`wsys.at` 只改 `collect_ad_pages`、`resolve_target` 及目录消费者，`api.at` 只接名称、链接和新建参数。消费 042 的原文范围，保留 047 对 `rewrite_links`、`move_file` 和 `lifecycle.at` 的修改权。
- **展示与打开**　负责 `app.at` 的 `.OpenFile`、快开和 `.OpenWikiLink`，接 043 预览的实际点击路径。修正 `status_bar.at` 和 `editor_store.at` 的 `strip_ad` 等展示逻辑。只向现有 `store.Open(path)` 交付选定路径，禁止改 `.Open` 的等待和去重逻辑、`.Save` 或草稿状态。
- **接线**　T-01、T-02 可独立完成目录和导航，T-03 在包含 044 的工作树接入排他创建。此前保留新写入口关闭，禁止另写覆盖逻辑。046 交给 045 的结果是已消歧的目标路径，交给 047 的结果还包括原文范围、歧义及不可改写原因。

### 功能行为

扩展名末尾 ASCII 不区分大小写，展示和落盘保留原拼写。目录、`.ad.bak`、内部数据目录不作为文档。新建显式选格式。Markdown 相对路径以来源文件目录为基准，保留查询和锚点。库内双链显式路径及后缀精确匹配，裸名沿用 stem 精确、别名精确、stem 折叠、别名折叠四级，首个非空级多解返回候选，禁止选首项、误建页或建立确定反链。唯一旧链接不变。

**兼容与回退**　歧义时保留原文并列出完整路径，取消零写。旧库的 `.ad` 模式可单独使用。

### 规范增量

- SD-01 · `docs/specs/name-search.md` · 文件名目录从 .ad 扩到双格式，统一节点与显示。对应 AC-01。
- SD-02 · `docs/specs/wiki-link-navigation.md` · 同优先级多解从首项改为消歧，标准相对链接按来源定位。对应 AC-02、AC-03。

交付时据实更新架构中的已支持范围与路线表本行，保留未验证限制。

## 6. 测试设计

**本系列在审核前和合并前只测试本计划新增或修复的能力。完整功能测试套件仅在 [PLAN-057 最终阶段 T-05](../057-final-regression-and-bugfix.md#final-suite) 执行。** 开发、复审、合并均不得调用全量 gate、完整 UI 矩阵或历次计划的累计回归。

沿用 041 已交付的选择器。work 在 `tests/default-editor/046/` 新增本案清单和用例，执行 `node scripts/editor-check.mjs --plan 046` 仅跑无头项。本案用无头浏览器或离屏控件完成，无需占用用户桌面。原生和 Vue 分别验证实际消费路径，相同后端与配置共享一次结果。所列验证均未执行。

| 用例 | 输入及生产入口 | 断言与证据 |
| --- | --- | --- |
| V-01 → AC-01 | 在同一库建 `A.md`、`A.ad`、`甲.MD`、`B.AD`、目录 `dir.ad` 和 `x.ad.bak`，经树、快开、搜索、状态栏操作。 | 只列四份文档，目录能展开，显示与目标后缀一致。分格式新建再打开。 |
| V-02 → AC-02 | 在不同目录加入同 stem 与别名，从 `.ad` 点击 `[[A]]`、唯一旧别名和显式路径，选择或取消。 | 歧义给候选，取消磁盘不变。唯一目标打开正确文件，反链不计歧义。 |
| V-03 → AC-03 | 从子目录 `.md` 点击相对链接并带锚点，另放双链、代码、转义和外部 URL。 | 只解析正确相对文件，锚点原样传递，默认 Markdown 不把其他字面量送到库建页接口。 |

work 记录命令、候选提交、环境、期望与实测值、原始证据路径和未覆盖项。review 独立核对实际消费路径和正反例，merge 核对提交与证据归属。漏测、跳过或零断言不得记为通过。

## 7. 验收标准

- AC-01（work，V-01）各入口目标一致，无误判、双后缀或隐式转换。
- AC-02（work，V-02）导航、索引与预检使用相同目标身份。
- AC-03（work，V-03）两种文法边界明确，缺失目标和歧义分别可见。
- AC-04（review）独立核验 AC-01、AC-02、AC-03，缺陷有可重放输入、实际差异及关闭依据。
- AC-05（merge）归档版本与受审版本一致，规范、仓间依赖、证据链接及剩余限制可追溯。

## 8. 执行步骤

拟用分支 `codex/jade-046-dual-format-workspace`，按实际改动仓使用 `/home/zpm/.codex/worktrees/jade-046/<repo>`。开工登记真实基点、上游版本和工作树，评审复用同树。

- [x] T-01（work · 核对前置 · V-01/AC-01）auto-jade、auto-ui 先完成 `collect_ad_pages`、类型判定及展示，验 V-01 的只读部分。新建落盘留给 T-03。
- [x] T-02（work · 依赖 T-01 · V-02/AC-02）auto-jade、auto-down 接入 `resolve_target` 的显式路径和多解结果，对照反链及点击。
- [x] T-03（work · 依赖 T-02 · V-03/AC-03）auto-down、auto-jade 在 043 预览中验证相对链接、锚点与字面文本保护，纳入 044 后复用排他创建，完成 V-01 的分格式新建与 V-03。
- [x] T-04（review · 依赖 T-03 · AC-04）按 §6 复核本案验收，记录独立结论。修复返回对应 work 步骤，失效证据重取。
- [x] T-05（merge · 依赖 T-04 · AC-05）在 044 后合入，记录路径与候选结果，交给 045 整合打开流程、047 消费改写范围。核对受审版本，沉淀 §5 规范、更新路线与归档链接，记录关闭回执。

## 9. 复审记录

- 2026-12-25 · `stage: merge` · PLAN-046 r2 · checkpoints `prepared` / `landed` / `canonical_verified` / `archived` · `outcome: pass`。

  - 受审与候选：独立终审 [PLAN-046-review](../../reviews/PLAN-046-review.md) 通过；合入候选 auto-jade `4a2c415`（受审 `e78c729` + 4 个 documentation-only 提交，实现未变）、auto-down `9805c15`、auto-ui `918d2648`（变基等价，见上条）。
  - `landed`：auto-jade `main` `63b5abe` → `4a2c415`（`--ff-only`）；auto-down `master` → `9805c15`（`--ff-only`）；auto-ui `master` `12ea1bc7` → `918d2648`（变基后 `--ff-only`，主检出停在 `spark-desktop-parity`、其未提交改动未动）。主线 `main` 上 045/047 的 r2 规划档保持未提交；其 046 副本与分支提交 `69a377b` 逐字节相同，为让快进通过已存入 `git stash`（`PLAN-046 merge: main WIP copy of …`），无独有内容。
  - `canonical_verified`：规范落点 `docs/specs/name-search.md` §5 与 `docs/specs/wiki-link-navigation.md` §5、`docs/ARCHITECTURE.md` PLAN-046 段、路线表 046 行均已随实现提交并在复审 F-1 中更正为实际交付范围；legacy `specs.json` 未写。
  - 变基后证据：无头 5/5、原生 5/5（本体最大 8.53 s），auto-ui 定向单测 10/10（复审方独立实跑）。
  - 交接：交给 045——已消歧的目标路径（`resolve_wiki_link` 恒带 `ambiguous`/`candidates`，`store.Open(path)` 的等待与去重未动）；交给 047——原文范围与歧义原因，`rewrite_links`/`move_file`/`lifecycle.at` 未动；注意 O-4：`collect_ad_pages` 现把大写 `.AD` 也收进 `.ad` 专用面。

  **archived / cleaned**

  - 计划已 `git mv` 至 `docs/plans/archived/046-dual-format-workspace.md`（提交 `204f3c8`，相对链接随后在 `d47b6cd`、`af83bd4` 回正），`status: archived`、`completion_kind: delivered`、5/5；T-01..T-05 全勾选；路线表 046 行改为 `archived 5/5`，顶部当前项指向 046 已交付；`archived/044` 与复审文档里的链接随路径更正。`docs/plans/047` 的已提交文本未动（主线另有其未提交的 r2 副本，链接已在副本里就地回正）。
  - 清理：`/home/zpm/.codex/worktrees/jade-046`（auto-jade、auto-down、auto-ui、auto-lang、auto-web、auto-parser 六个工作树）已移除；分支 `codex/jade-046-dual-format-workspace`（`7568cff`）、auto-down `plan-046-dev`（`9805c15`）、auto-ui `plan-046-ui`（`918d2648`）、auto-lang `plan-046-dev`（`86254dedd7`）在确认已含于各自主线后删除。本案自己的冒烟后端（端口 9462）已停。
  - 保留的暂存物：`/home/zpm/autostack/plan-artifacts/plan-046`（3.3 MB）只留小件证据——选择器日志、`evidence/`、各构建日志、`env.sh` 与辅助脚本、`snap/`；可再生的 `target-ui/`（12 GB 原生工具构建目标）与 `smoke-ws/` 已删除。登记见 `plan-artifacts/.retention/policy.json` 的 PLAN-046 条目。
  - 具名保留：auto-jade 主检出 `git stash@{0}`（`PLAN-046 merge: main WIP copy of docs/plans/046 …`）——主线 046 规划档的未提交副本，内容等于分支历史提交 `69a377b`，无独有内容；045/047 的未提交规划档仍在主检出的工作区，未提交。责任人：主线持有者；关闭条件：确认后 `git stash drop` 即可。

- 2026-12-25 · `stage: review` · PLAN-046 r2 · `outcome: pass` · `next: merge`。独立终审（T-04）通过，见 [PLAN-046-review](../../reviews/PLAN-046-review.md)（复审文档提交 `5477db1`、`34d276f`，documentation-only）。受审提交：auto-jade `e78c729`、auto-down `9805c15`、auto-ui `defea55f` + `623c6138`（仅删去无断言的调试模块，复审 O-1）。复审方独立实跑无头 5/5、原生 5/5（本体最大 8.53 s）与 auto-ui 定向单测 10/10，无实现缺陷。遗留（低，不阻塞）：O-2 新建预览对含 `.ad` 的标题显示不准（后端为准）；O-3 纯 `#锚点` 相对链接丢锚点；O-4 `collect_ad_pages` 现收大写 `.AD`（047 交接注意）。合并前须更正三处过时的「原生未验证」措辞（F-1）。

  合并准备：auto-ui `master` 比基点 `808a8d9b` 多 15 个提交，`plan-046-ui` 已变基到 `master`（`1481582e`→`15fbb0bb`、`defea55f`→`349ea56e`、`623c6138`→`918d2648`，`git range-diff` 等价、无冲突）。变基后重取证据：auto-ui 定向单测 10/10；重建 `auto-ui-tool`（`--features linux-x11`）后 `node scripts/editor-check.mjs --plan 046` 无头 5/5、`--desktop-only` 原生 5/5（`editor-check-046-post-rebase.log`）。
按用户裁定（扩大范围）补齐原生 AV 轨的预览点击，§6「原生和 Vue 分别验证实际消费路径」两条轨道都有定向证据。取代下一条记录里「原生预览点击无通道、未验证」的限制；其余限制不变。

  **本轮改动**（工作树 `/home/zpm/.codex/worktrees/jade-046/`）

  | 仓 | 分支 | 候选提交 | 改动 |
  | --- | --- | --- | --- |
  | auto-ui | `plan-046-ui`（自 `808a8d9b`） | `1481582e` schema · `defea55f` 原生链接供给 | `crates/auto-ui-runtime/src/ui/{view,autodown_render,ace_package_bridge/frame,ace_package_bridge,ace_node_desktop,ace_node_desktop/package_view,iced/renderer/{projection,mod},desktop_protocol/headless/rq_probe}.rs` |
  | auto-jade | `codex/jade-046-dual-format-workspace`（自 `63b5abe`） | 此前各提交 · `840fa17` 原生新建弹层用例 · `2d62b16` 裁定记录 · 本轮提交见 git log | `tests/default-editor/046/{v03,v04,v05}-av.test.mjs`、`lib/av-links.mjs`、`cases.json`、`README.md`、`tools/{av_drive.py,xinput.py}` |

  **原生链接供给**（auto-ui `defea55f`）：`RichSpanView` 可带链接、`View::Rich` 带 `on_link` 回调（消息映射不丢）；只读渲染把 `.ad` 的 `[[..]]`（解析器出带 `wikilink` 属性的 span；转义形式是字面文本、行内代码带 Code 标记，都不升格）与相对标准链接升格为链接段，外部地址不升格；iced 投影给链接段挂标识并映射点击；受检帧把 `autodown` 的 `on "open-wiki-link"`（目标, 锚）与 `on "open-doc-link"`（原始 href）绑到处理器。没接处理器的种类保持纯文本——`render_document_with_links` 在两种链接都关闭时整棵树与 `render_document` 的 Debug 输出相等（单元测试）。实现比原先估计的「约 5 个 Rust 文件」多：共 9 个文件，其中 3 个只是补新字段的构造点。

  **验证**

  - auto-ui 单元测试：`cargo test -p auto-ui-runtime --features autodown,ace-bridge --lib -- plan046 test_rich_on_link plan087_rich renders_wikilink` → 10/10（新增 8 个）。全库 1597 个里 1570 通过、27 失败；27 个都在改动之外的子系统（编辑器搜索、多进程协议、终端像素等），其中靠近改动区的 3 个（`every_provided_text_is_consumed_once…`、`checked_svg_draws_updated…`、`plan118_paint_linked…`）在暂存改动后的基线上同样失败。其余 24 个未逐个做基线对比。
  - auto-jade `node scripts/editor-check.mjs --plan 046` → 无头 **5/5**（34/34、40/40、30/30、27/27、15/15，本体 ≤2.8 s）；`--desktop-only` → 原生 **5/5**：

    | 用例 | 结果 | 本体 |
    | --- | --- | --- |
    | `046-v01-av`（树行身份） | 15/15 | 6817 ms |
    | `046-v02-av`（分格式新建弹层） | 11/11 | 8040 ms |
    | `046-v03-av`（双链：唯一、歧义、取消、选定） | 15/15 | 8493 ms |
    | `046-v04-av`（Markdown：相对链接、锚点、缺失、外部、字面） | 15/15 | 6142 ms |
    | `046-v05-av`（缺失目标先确认；转义与代码字面） | 13/13 | 5550 ms |

    日志 `editor-check-046-headless-final.log`、`editor-check-046-desktop.log` 与 auto-ui 的 `auto-ui-lib-tests.log` 见 `/home/zpm/autostack/plan-artifacts/plan-046/`。
  - 原生应用由 `auto-ui-tool` 静态链接运行时：auto-ui 改动后须 `cargo build -p auto-ui-tools --bin auto-ui-tool --features linux-x11` 重建（漏 `linux-x11` 时窗口启动即 panic）。

  **仍未覆盖**（原生轨，如实保留）

  - 双链在原生预览里显示为目标名本身（不带 `[[ ]]` 与 `|别名`），与 Vue 轨的链接标签样式不同；只有可点性一致。
  - 原生弹层刚出现时立即点击会被丢弃（用例等到弹层出现、再等 0.8 s 才点）；成因未查。
  - 外部 URL 在原生轨只验证「不交给工作区」（无导航），不验证是否交给系统浏览器（虚拟屏上无浏览器）。
  - 未运行全量 gate、完整 UI 矩阵或历次计划累计回归。

- 2026-12-24 · `stage: work` · PLAN-046 r2 · `outcome: partial` · `next: decision`（原生 AV 轨的预览点击归属，见下「待决策」）。T-01..T-03 的后端、Vue 轨与引擎已实现并有定向证据；§6「原生和 Vue 分别验证实际消费路径」的原生半边未满足，故不置 `execution_done`。

  **工作树与提交**（根 `/home/zpm/.codex/worktrees/jade-046/`）

  | 仓 | 基点 | 候选提交 | 改动 |
  | --- | --- | --- | --- |
  | auto-jade | `63b5abe`（main，含 044） | `69a377b` feat · `d6eb544` feat · `80ba7a6` test · `b04f47c` feat+test · 文档提交见后续记录 | `src/back/{document_catalog(新),api,wsys}.at`、`src/front/{app,editor_store,status_bar,doc_format(新)}.at`、`tests/default-editor/046/`、`docs/specs/{name-search,wiki-link-navigation}.md`、`docs/ARCHITECTURE.md`、路线表 |
  | auto-down | `c4c9e89`（master） | `1f95f33` · `9805c15` | `autodown/packages/engine/src/render/{doc-link-policy(新),render-node}.ts`、`StreamingRenderer.vue`、`__tests__/doc-link-policy.test.ts` |
  | auto-ui | `808a8d9b`（master） | `1481582e` | `auto-ui-compiler` 的 `schema/aura.at`、`aura/schema.rs`、`vue/shadcn_attrs.rs`（autodown `format`/`doc_links` 属性）、`Cargo.lock`（同组 a2r-std 的 chrono/sha2） |
  | auto-lang / auto-web / auto-parser | `86254dedd7` / `f5ea253` / `c72274c` | 无改动 | 同组只读依赖与后端准备构建 |

  **交付内容**

  - 后端：`document_catalog.at` 为类型判定与候选目录单点（扩展名末尾 ASCII 不区分大小写、保留原拼写；目录/`.ad.bak`/点前缀目录不进目录）。`collect_documents` 供链接索引、名称目录、检索、解析与标签共用；`collect_ad_pages` 保留为 `.ad` 专用面（lifecycle 改写行为逐字节不变）。`resolve_candidates`：显式目标按路径精确匹配，裸名四级取首个非空级的全部命中。`resolve_wiki_link` 与 `link_index` 恒带 `ambiguous`/`candidates`。新增 `POST /api/create_document {title, format}`（044 排他新建；`create_page` 等价于 `format="ad"`）。
  - 前端：树行按节点种类判定并露出含后缀文件名；同 stem 双 tab 以文件名区分；状态栏显示格式与路径；快开按 path 身份。新建弹层显式选格式。多解开「选择链接目标」弹层，选定才读盘导航，取消零写。`.OpenDocLink` 把预览相对链接按来源目录换算后走同一条导航链；缺失相对目标只提示。
  - 引擎与生成器：只读渲染新增文档链接策略——`.md` 保留字面双链，相对标准链接把原始 href 交给宿主，`.ad` 双链点击交给宿主；无策略即旧行为。autodown 元素的 `format`/`doc_links` 属性与 `open-doc-link`/`open-wiki-link` 事件接到 `StreamingRenderer`。
  - 规范：name-search §5（SD-01）、wiki-link-navigation §5（SD-0201）、ARCHITECTURE 已支持范围、路线表本行。

  **测试命令与结果**（Linux aarch64；Node 24.21.0；auto-ui-tool 由同组工作树以 `--features linux-x11` 构建；后端由同组 `serve-back` 预生成；无头 Chromium）

  - 准备（不计用例时间）：`cargo build --bin auto-ui-tool --features linux-x11` 1 m 45 s；`serve-back` 生成并编译后端约 1 m 10 s；引擎 `pnpm build`；根目录 `pnpm install`；`node scripts/regen-vue.mjs`（`vue-tsc && vite build` 通过）。
  - `AUTO_JADE_ENGINE_ROOT=<同组 engine> node scripts/editor-check.mjs --plan 046` → 无头 **5/5**、`--desktop-only` **2/2** 通过：

    | 用例 | 结果 | 本体 |
    | --- | --- | --- |
    | `046-v01-backend` | 34/34 | 56 ms |
    | `046-v01-vue` | 40/40 | 2807 ms |
    | `046-v02-vue` | 30/30 | 2401 ms |
    | `046-v03-vue` | 27/27 | 1980 ms |
    | `046-v03-engine` | 15/15 | 1509 ms |
    | `046-v01-av`（`--desktop-only`，原生 AV 窗口） | 15/15 | 6831 ms |
    | `046-v02-av`（`--desktop-only`，原生 AV 窗口） | 11/11 | 8090 ms |

    全部 ≤10 s；日志 `editor-check-046-headless-final.log` 与结果 `evidence/results/` 见 `/home/zpm/autostack/plan-artifacts/plan-046/`。未运行全量 gate、完整 UI 矩阵或历次计划累计回归。
  - 执行中发现并修复：`ext`/`href` 等名字在后端源码画像里不可作字段/局部名；树行曾把目录 `dir.ad` 当文档显示；非歧义/缺失响应缺 `candidates` 时前端抛错；相对链接缺失目标会进入根落位建页得到错误名字。

  **未覆盖与限制（如实保留）**

  - **原生 AV 轨的预览点击无通道，未验证**：auto-ui 的原生只读渲染把段落作为整段 `View::Rich` 绘制，链接是纯文本、没有逐 span 的点击目标，`autodown` 元件不发 `open-doc-link`/`open-wiki-link`；补它要改 View 模型与富文本渲染器的命中测试（auto-ui 运行时），不在本案给 auto-ui 的分工内。本案只在 Vue 轨打通并实测了预览点击导航（V-02 的点击、V-03 全部）。原生轨已由 `046-v01-av` 验证树行身份（15/15，6831 ms：按确切路径打开 `.md`/`.ad`、`dir.ad` 展开、非文档不打开）；原生轨的分格式新建弹层由 `046-v02-av` 验证（11/11，8090 ms：显式格式、排他新建、已存在即打开）；消歧弹层只在预览点击后出现，原生轨没有定向用例。§6 要求原生与 Vue 分别验证，对依赖预览点击的部分这一半未满足。
  - 显式路径后缀精确匹配；大小写不敏感卷未实测。相对链接 href 不做百分号解码。`.md` 页的标准链接不进 `link_index`。改名/提及转换/回收站/受检生命周期仍只处理 `.ad`（归 047）。

  **已裁定并完成**（2026-12-25 · 用户选第 2 项：扩大范围；结果见上一条记录）

  先在 auto-ui 运行时实现原生只读预览的链接点击（View 模型与富文本渲染器的链接命中、`autodown` 元件发出 `open-doc-link`/`open-wiki-link`），并补原生 AV 定向用例（唯一目标打开、歧义列候选、取消零写、Markdown 相对链接与字面 `[[..]]` 不导航）；完成后再进入 T-04 复审与 T-05 合并。§6 的原生要求不变。本条取代原先对 auto-ui「只做展示」的分工限制，仅限这一项供给。

  **原待决策**（留档）


  1. **推荐**：本案按「Vue 轨 + 后端 + 引擎」交付，原生 AV 轨的预览点击与定向验证另立 auto-ui 供给项（只读渲染的链接命中与事件通道）；本案 §6 的原生要求随之修订。选此项则继续 T-04 复审与 T-05 合并。
  2. 扩大本案范围：现在在 auto-ui 运行时实现原生只读预览的链接点击（约 5 个 Rust 文件）并补 AV 定向用例，再进入复审。

- 2026-12-24 · `stage: new` · PLAN-046 r2 · `outcome: pass` · `next: work`。取消原先对 045 的开工依赖。现在可按 041、042 从 T-01 开始，044 只约束排他新建接线和合入顺序。本次只修订调度、分工与交接，测试范围和验收标准不变。
- 初版记录（前置以 r2 为准）　2026-12-22 · `stage: new` · PLAN-046 r1 · `outcome: pass` · `next: work`。仅完成计划编制。待 [045](../archived/045-tab-save-and-draft-recovery.md) 交付后从 T-01 开始。开发、独立复审与合并均待执行。

## 10. 待澄清事项

无待定产品决策。若实际平台能力与上述约定不符，由牵头仓记录最小复现与解锁条件，保留未验状态。
