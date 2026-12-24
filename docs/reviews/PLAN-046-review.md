# PLAN-046 独立终审（T-04 · AC-04）

- plan_id: PLAN-046 · plan_revision: 2 · feature_name: 统一 Markdown 和 AutoDown 文件识别与链接归属
- review_scope: **final**
- verdict: **pass**（F-1 文档收尾门已由 auto-jade `f06826b` 关闭；O-1 已由 auto-ui `918d2648`（原 `623c6138` 变基）关闭；无未解决的实现缺陷。合并准备复核见 §8）
- 审阅日期：2026-12-25

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（ZCode subagent，独立上下文，与实现/work 会话分离），仅对已提交树做只读复核；未修改任何实现、测试或计划文件。
- 本会话亲测（非复用）：
  - **全部三仓改动 diff 逐文件审读**（auto-jade 11 提交、auto-down 2 提交、auto-ui 2 提交），含每个公共入口（`/api/create_document`、`resolve_wiki_link`、`page_names`、`link_index`、`search_wiki`；前端 `OpenWikiLink`/`OpenDocLink`/`CreateGo`/`NewGo`/`NewFmt`/`AmbPick`/`AmbCancel`；引擎策略 seam；原生 `render_document_with_links`、iced 投影、受检帧绑定）。
  - **无头选择器实跑**：`node scripts/editor-check.mjs --plan 046` → **5/5**（§4.2）。
  - **原生选择器实跑**：`--desktop-only`（DISPLAY=:99，XTest；未触碰 :1/:0）→ **5/5**（§4.2）。
  - auto-ui 定向单测实跑：`cargo test -p auto-ui-runtime --features autodown,ace-bridge --lib -- plan046 test_rich_on_link plan087_rich renders_wikilink` → **10/10**（§4.3）。
  - 制备物身份按 mtime 核对（§2）；工作边界核对（§3.6）；边界反例审读（§5 观察）。
- 复用证据（如实标注）：制备构建本体（`serve-back` 二进制、`gen/front/vue`、`auto-ui-tool --features linux-x11`）为 work 预生成，本审仅按 mtime/内容指针核对新鲜度，未重建；work 回执声称的全库 `--lib` 27 个失败属改动外子系统，本审未复跑全库（§6 规则禁止，且定向区域全绿无因果迹象），不作为发现。
- 未运行全量 gate、完整 UI 矩阵或历次计划累计回归（§6 禁止）。
- 机器占用（§4.1）：开跑时 load 10.5–12.6/20 核（他代理 lang-1454/1457 的 rustc/nextest 在跑），按测试纪律等不到 60 s 后复测 load 7.8 再启原生轨；无头轨不隐式构建，先行执行。
- **合并准备复核（同日后续会话，§8）**：亲核 auto-ui 变基（`git range-diff` 三提交 + 逐字节补丁对比）、auto-down master 快进、auto-jade `f06826b` 的 F-1 更正；复跑 auto-ui 定向单测 10/10、无头选择器 5/5、原生选择器 5/5（DISPLAY=:99，load 3.3–4.9）。

## 2. 基线冻结

工作树根 `/home/zpm/.codex/worktrees/jade-046/`；审阅起止各核一次，树始终干净（`git status --porcelain` 空；`.results/.runtime` 均在 `.gitignore`）。

| 仓 | 分支 | 基点 | 受审提交（reviewed_commit） | 树状态 |
| --- | --- | --- | --- | --- |
| auto-jade | `codex/jade-046-dual-format-workspace` | `63b5abe`（main，含 044） | **`e78c729`**（11 提交：`69a377b`→`e78c729`） | 干净 |
| auto-down | `plan-046-dev` | `c4c9e89`（master） | **`9805c15`**（`1f95f33` + `9805c15`）；主检出已快进到 master 同顶（见 §8） | 干净 |
| auto-ui | `plan-046-ui` | `808a8d9b`（master） | 受审内容 **`defea55f`**（`1481582e` + `defea55f`）+ 跟进 `623c6138`；已变基到 master `12ea1bc7`：`15fbb0bb`/`349ea56e`/`918d2648`，**合并候选 `918d2648`**（§8） | 干净 |
| auto-lang / auto-web / auto-parser | 只读依赖 | `86254de` / `f5ea253` / `c72274c` | 无改动（diff 为空） | — |

- 提交链与 §9 回执一致：auto-jade `69a377b`（catalog+歧义+新建）→ `d6eb544`（预览格式与链接路由）→ `80ba7a6`/`b04f47c`（V-01/V-02 用例与 candidates 恒发）→ `6e3c740`/`c848e0c`/`7d7d1fa`（规范与回执）→ `30aa819`/`840fa17`（AV 用例）→ `2d62b16`（裁定记录）→ `e78c729`（原生预览点击 AV 用例）。
- 语义基线：PLAN-046 r2（`docs/plans/archived/046-dual-format-workspace.md`）§5–§7，含 2026-12-25 用户裁定（原生预览链接点击归本案供给）。
- 制备物身份（mtime 核对，2026-12-24/25 时间线）：生成后端 `auto-jade-56082d47-back`（12-24 23:34:20）晚于最晚 back 源 `wsys.at`（23:34:11）；`gen/front/vue/src/App.vue`（23:44:53）晚于 `app.at`（23:44:21）；`auto-ui-tool`（12-25 01:08:21，plan-artifacts/target-ui）晚于 auto-ui 末提交 `defea55f`（01:06:30）；末提交 `e78c729`（01:23:12）仅补 AV 用例与文档。`lib/backend.mjs:30` 对早于 `src/back/*.at` 的二进制以具名 preparation failure 拒绝——测试体内无编译路径（§3.5）。
- **auto-ui 跟进提交 `623c6138`**（O-1 关闭，复审同日核验）：父提交 `defea55f`，diff 恰为 `crates/auto-ui-runtime/src/ui/autodown_render.rs` 删除 13 行（`mod zz_probe046` 调试探针模块，仅 eprintln、零断言），无其他改动，树干净；属 test-only 删除、无行为面。本审复跑定向单测 `cargo test -p auto-ui-runtime --features autodown,ace-bridge --lib -- plan046 test_rich_on_link` → 8/8 通过，过滤池由 1597 降为 1596（恰少探针一个）。**auto-ui 的合并候选 = `623c6138`**（内容与受审 `defea55f` 一致，仅去探针）。

## 3. 验收 → 证据映射

### 3.1 AC-01（work，V-01）各入口目标一致，无误判、双后缀或隐式转换 — **通过**
- 判定单点 `src/back/document_catalog.at`：`doc_ext_of` 只看文件名末三字节、ASCII 折叠（`n<4` 拒 `.md` 点文件；多字节尾被 `is_pure_ascii` 拒；`a.b.ad`→stem `a.b`；`A.MD`→`md`，落盘保留原拼写）；`collect_documents_in_tree` 按 `fs.tree` JSON 的 `kind:"file"` 段收集——目录 `dir.ad` 无该标记不进目录；点前缀目录由 fs.tree 忽略面排除。
- 单点供四入口：`wsys.at` 的 `links_json`/`search_json`/`page_names_json`/`resolve_wiki_link_json` 全改 `collect_documents`（diff 核对），`page_names`/`link_index` 每行带 `ext`。
- 展示面：`src/front/doc_format.at`（front 镜像）+ `app.at` 树行 `tree_label_of`（先 `node_kind_of` 后扩展名；目录行原样）、tab `tab_text_of`（同 stem 另路径 tab 改显文件名）、快开 `collect_ad_paths` 改 `doc_ext_of`、`status_bar.at` 显 `.ad/.md` + 完整路径；`editor_store.at` 的 `strip_ad`（split 首次出现处截断，`x.ad/Page.ad` 误剥）换 `strip_doc_ext`（只剥末段文档扩展名）——属修复非回归。
- 新建：`POST /api/create_document`（`api.at`）→ `wsys.create_document_impl`：`title_to_path_stem` 九字符清洗（`/\:*?"<>|`→`-`，路径分隔符不成段）→ `fs.versioned_write(..., "create")` 排他——`saved`/`exists` 均返回现路径、零覆盖；`format∉{ad,md}` 拒绝；`create_page` = `format:"ad"`（旧库不变）。
- 证据（本审实跑）：`046-v01-backend` 34/34（74 ms，目录集合逐项、`ext` 序、`.ad.bak`/`.txt`/内部目录排除、排他新建不覆盖字节、非法格式拒、`a/b`→`a-b.md`、空名零写）；`046-v01-vue` 40/40（2923 ms，树/标签/状态栏/快开/新建弹层落盘名预览）；`046-v01-av` 15/15（6798 ms，按确切路径打开 `.md`/`.ad`、`dir.ad` 展开不打开、非文档行不打开，`recents.txt` 逐项）。

### 3.2 AC-02（work，V-02）导航、索引与预检使用相同目标身份 — **通过**
- 后端：`resolve_candidates` 显式目标（带扩展名=rel 精确、后缀不折叠；含目录段=目录内 stem 精确）＋裸名四级（stem 精确→别名精确→stem 折叠→别名折叠）取**首个非空级全部命中**；`resolve_target` 仅恰一项才命中——歧义在 exists/反链/出链/提及面同置 `exists:false,target_path:""`（`extract_links_json` 与 `resolve_wiki_link_json` 恒发 `ambiguous`+`candidates`，diff 核对）。反链不计歧义、缺 `candidates` 的旧响应回退缺失流程（前端注释明示）。
- 前端：`OpenWikiLink` 歧义支复核五元票据（seq/uid/gen/key/body）后开 `AmbPick/AmbCancel` 弹层（`app.at` dialog）；`AmbPick` 复核票据→`read_source_versioned`→`NavCommit`；取消零写零导航；只向 `store.Open(path)` 交付选定路径。
- 证据（本审实跑）：`046-v02-vue` 30/30（2522 ms，索引不取首项+候选全路径+`target_path:""`、反链「（无反链）」断言、取消/选定 `listWorkspace` 字节零变、无 `A.ad.ad`、唯一别名/显式路径恰开、锚点传递）；`046-v03-av` 15/15（8533 ms，`[[D]]` 开 `D.ad`、`[[A]]` 弹层列 `A.ad`/`A.md`、取消回 `C.ad`、选 `A.md` 恰开、磁盘逐字节不变）。

### 3.3 AC-03（work，V-03）两种文法边界明确，缺失目标和歧义分别可见 — **通过**
- 引擎（auto-down `doc-link-policy.ts`/`render-node.ts`/`StreamingRenderer.vue`）：每挂载文档一份策略（身份持有，卸载只清自己）；`format:'md'` 时 wikilink 节点出 `autodown-wikilink-literal` 字面 `[[raw]]`、无 click、不 emit——解析器只在 `inner` 无 `|` 时产 wikilink 节点，字面恒源文精确；相对标准链接 raw href（路径/查询/锚原样）交宿主，`isExternalHref` 覆盖 `//`、`scheme:`（正则同引擎口径）、`#`/`/` 为内部；无策略=旧行为。
- 前端：`rel_link_target` 以来源文件目录为基准（`.`/`..` 归一，`?q`+`#frag` 拼回锚）；`OpenDocLink` 缺失相对目标只 `NavNote("链接目标不存在：…")` 不进建页确认（防根落位误建页）；外部 `://`/`mailto:` 忽略；`CreateGo` 悬空双链固定 `create_document(target,"ad")`（字面双链不达建页口）；预览元素声明 `format` + `doc_links:true` 并绑两事件（`app.at`）。
- 原生（auto-ui `defea55f`）：`wiki_link_of` 只认解析器 `wikilink` 属性 span（转义/行内代码无属性或带 Code 标记，不升格——单测断言）；`link_of` 过滤外部与空 href；`render_document_with_links` 线程局部开关＋`attach_links` 仅对含链接段段落挂回调；无 handler 种类回 `BridgeTick` no-op；`package_view.rs` 仅在帧真绑了对应事件时启对应 kind（`format` 非 `ad` 关 wiki、`doc_links!="true"` 关 doc），两关时走 `render_document` 原路径。
- 证据（本审实跑）：`046-v03-vue` 27/27（2039 ms，子目录相对链接、锚点、字面/代码/转义不导航不进建页口、外部不进库、生成应用接线断言）；`046-v04-av` 15/15（6188 ms，`./b.md#sec` 开 `b.md`+锚点提示、`missing.md` 只提示不建页、外部/字面无反应）；`046-v05-av` 13/13（5525 ms，`[[Nope]]` 先确认、取消零写、转义与行内代码字面）；`046-v03-engine` 15/15（1705 ms，两文件 vitest：策略 9 案 + 既有 wikilink DOM 契约 6 案，含 042 source-map「code/转义/围栏无链接段」oracle）。

### 3.4 AC-04（review）独立核验 — **本文**：AC-01..AC-03 全部独立复核（源码 diff + 本会话 10 案实跑 + 10/10 定向单测）；无未解决实现缺陷。

### 3.5 测试纪律（≤10 s / 无隐式构建）— **通过**
- 10 个新增案本体全部 ≤10 s（本审实跑最大 8533 ms；逐案见 §4.2）；AV 窗口启动（~25 s/案）与 Vite/后端启动均在 `prepMs` 另列，用例体只驱动与断言。
- 用例体内无 Cargo/rustc/vite build/打包：`lib/backend.mjs`/`lib/session.mjs` 缺制备物即具名 preparation failure（exit 3）；`tools/engine-case.mjs` 只 `pnpm exec vitest run`（跑测试非构建）；`av_drive.py` 为 XTest 驱动。`cases.json` `expected_assertions` 与实跑数字逐案相等（34/40/30/27/15；15/11/15/15/13）。

### 3.6 工作边界 — **未越界**
- auto-jade back 仅 `document_catalog.at`（新）、`wsys.at`、`api.at`；`rewrite_links`/`move_file`/`lifecycle.at` 零改动（diff 核对）。`editor_store.at` 仅 `strip_ad`→`strip_doc_ext` 换名；`.Open` 等待/去重、`.Save`、草稿状态零改动。`collect_ad_pages` 保留为 `collect_documents` 的 `fmt=="ad"` 过滤面。
- auto-down 仅 render 三文件＋测试；auto-ui 9 文件与回执清单逐项一致（3 个为补字段构造点）。

## 4. 实测记录（本会话亲跑，2026-12-25 01:28–01:42）

### 4.1 机器占用
初测 load 10.46→12.63/20 核（`lang-1454` nextest archive、`lang-1457` rustc cranelift 等他代理作业在跑）；有界等待 ≤50 s 后 load 7.84、编译进程 3 个，判定可跑原生轨（无制备构建，仅窗口启动）。无头轨先行（无隐式构建）。

### 4.2 选择器实跑（命令、数字与耗时均为本次实测）

| 用例 | 结果 | 本体 wallMs（本次 / work 提交值） | ≤10s |
| --- | --- | --- | --- |
| `046-v01-backend` | 34/34 | 74 / 57 | 是 |
| `046-v01-vue` | 40/40 | 2923 / 2934 | 是 |
| `046-v02-vue` | 30/30 | 2522 / 2487 | 是 |
| `046-v03-vue` | 27/27 | 2039 / 1957 | 是 |
| `046-v03-engine` | 15/15 | 1705 / 1394 | 是 |
| `046-v01-av` | 15/15 | 6798 / 6817 | 是 |
| `046-v02-av` | 11/11 | 8087 / 8040 | 是 |
| `046-v03-av` | 15/15 | 8533 / 8493 | 是 |
| `046-v04-av` | 15/15 | 6188 / 6142 | 是 |
| `046-v05-av` | 13/13 | 5525 / 5550 | 是 |

`node scripts/editor-check.mjs --plan 046` → 5/5；`--desktop-only`（`DISPLAY=:99`）→ 5/5。与 work 回执数字互证一致（±~350 ms 噪声，负载体不同）。本次运行结果 JSON 落 `tests/default-editor/046/.results/`（gitignore，不入库）。

### 4.3 auto-ui 定向单测（本审实跑）
`cargo test -p auto-ui-runtime --features autodown,ace-bridge --lib -- plan046 test_rich_on_link plan087_rich renders_wikilink` → **10 passed; 0 failed**（增量编译 58.8 s 属负载下准备，测试本体 0.4 s）：7 个 `plan046_*`（双链升格、转义/代码字面、两关时整树与 `render_document` Debug 输出逐字节相等、相对/外部分流、外部判定规则、doc 关时标准链接纯文本、链接段回调覆盖列表/引用且无链接段不挂回调）+ `test_rich_on_link_callback_and_map`（map 不丢）+ `plan087_rich_drag_emits_utf16_selection`、`renders_wikilink_block`（既有契约不回归）。回执「10/10（新增 8 个）」成立。全库 27 失败未复跑（见 §1）。

## 5. 发现

### F-1（medium · 冻结文档与实交付不一致 · merge T-05 持有，归档前必改）——**已关闭（2026-12-25，auto-jade `f06826b`，见 §8）**：原发现为三处「原生预览点击未验证/无通道」表述已被 12-25 交付推翻但未随更新
- **违反判据**：Plan §5「交付时据实更新架构中的已支持范围与路线表本行，保留未验证限制」；review 契约「SD-* 须与实际行为及规范正源一致」。auto-ui `defea55f` 已交付通道，本审原生 5/5 实证可点、消歧、零写；三处文档仍声称未验证/无通道——属对已交付能力的失实陈述，将误导 047/045 消费方。
- **路径与原文**：
  1. `docs/specs/wiki-link-navigation.md` §5 末行：「**未验证**：原生 AV 轨的预览点击（auto-ui 原生只读渲染无链接点击通道）。」
  2. `docs/ARCHITECTURE.md` PLAN-046 段：「**未验证/未交付**：原生 AV 轨的预览链接点击（auto-ui 只读渲染无点击通道）…」
  3. `docs/analysis/2026-12-22-default-editor-roadmap.md` plan-046 行：「执行 3/5（T-01..T-03 完成待复审；原生 AV 预览点击未验证）」。
- **期望 vs 实际**：期望三处与 Plan §9 12-25 记录及实际行为一致（原生链接供给已交付并验证）；实际仍是 12-24 旧状态文本（该状态已被回执明示取代，但规范/架构/路线为正源文档）。路线行「执行 3/5」本身在 T-04 未完时点属实，归档时应随 T-05 一并更新。
- **最小后续**：T-05 沉淀规范/路线时同步改三处措辞（如「原生预览点击已由本案在 auto-ui 运行时供给并验证（v03/v04/v05-av）；原生侧差异=双链显示为目标名、弹层出现即点被丢弃」），保留仍然成立的限制（大小写不敏感卷、百分号解码、047 批量操作）。纯文档提交，无需重取任何用例证据；不改则 AC-05 可追溯性不成立，不得归档。
- **关闭核验（2026-12-25）**：`f06826b`（父 `34d276f`，documentation-only）逐字改齐三处并另录 §9 `stage: review` 回执与变基注记；`e78c729..f06826b` 仅涉 docs（`src/ tests/ gen/ scripts/` 差分为空），实现与受审 `e78c729` 逐字节一致。三处新措辞与实交付相符（spec §5 证据行列出原生 v03/v04/v05-av 并如实记录「原生双链显示为目标名本身」；ARCHITECTURE 未交付列改馀 047 批量操作、百分号解码，并如实补入 O-3 的「纯 `#锚点` 相对链接丢锚点」；路线行改「已交付（独立终审通过；两轨均有定向证据）」）。详见 §8。

### 非阻断观察
- **O-1**（low · auto-ui 卫生）——**已关闭（2026-12-25 复审核验；变基后候选 `918d2648`，见 §8）**：原发现为 `crates/auto-ui-runtime/src/ui/autodown_render.rs` 末尾提交的调试探针 `mod zz_probe046 { #[test] fn probe() … }`（仅 eprintln、零断言恒过，feature=autodown 门控），建议后续提交删除。auto-ui `623c6138`（父 `defea55f`）已删除该模块（恰 13 行、无其他改动，test-only）；本审复跑定向单测 8/8 通过、过滤池 1597→1596，行为面零变化。变基后该提交映射为 `918d2648`（range-diff 等价）。
- **O-2**（low · 仅显示）：`src/front/app.at` `new_path_preview` 以 `title_to_path(title).split(".ad")[0]` 取 stem——标题含 `.ad`（如 `X.ad Y`）时弹层预览名（`X.md`）与权威落盘名（`X.ad Y.md`）漂移。后端排他创建为准，无写风险；后端注释已声明「漂移=观感非正确性」。
- **O-3**（low · 边角）：`.md` 预览纯 `#anchor` 链接经 `rel_link_target` 归 kind `self` 且锚丢弃（回到本文顶部），`b.md#sec` 形锚点已保留并有断言。V-01..V-03 未涉此形；留为已声明边界即可。
- **O-4**（low · 交接备注）：`collect_ad_pages` 经统一目录后也收纳大写 `.AD`（基点仅 `ends_with(".ad")` 小写）——与 AC-01 全入口一致识别一致、属计划本意；但「lifecycle 改写行为逐字节不变」仅在纯小写 `.ad` 库成立，且无新用例断言 `B.AD` 在批量改写面的参与。PLAN-047 动 `rewrite_links`/`lifecycle` 时应把此扩大面纳入预检。

## 6. 剩余限制（沿回执如实保留，非本审新增）
- 大小写不敏感卷（`A.md` 与 `A.MD` 不能并存）未实测；显式路径后缀不折叠（`[[A.MD]]` 不命中 `A.md`，已断言为预期）。
- 相对链接 href 不做百分号解码；`mailto:`/带协议一律外部（原生外部 URL 只验证「不交给工作区」，虚拟屏无浏览器）。
- 原生侧：双链显示为目标名本身（无 `[[ ]]`/`|别名`，可点性一致）；弹层刚出现即点击被丢弃（用例等 0.8 s，成因未查，不在本案范围）。
- `.md` 页的标准链接不进 `link_index`；改名/提及/回收站/受检生命周期批量操作仍 `.ad` 专用（`.md` 归 PLAN-047）。
- 未运行全量 gate、完整 UI 矩阵或历次计划累计回归（PLAN-057 T-05 才执行）。

## 7. 冻结文档增量与待办门
- **冻结增量**（受审提交内）：`docs/specs/name-search.md` §5（SD-01，判定单点/共享目录/`ext` 字段/显示/排他新建——与实现一致）、`docs/specs/wiki-link-navigation.md` §5（SD-0201，显式/四级/候选响应/消歧/相对链接/两文法/缺失——规则与实现一致，仅末行「未验证」句失效=F-1）、`docs/ARCHITECTURE.md` PLAN-046 段（同上 F-1）、路线表 plan-046 行（F-1）、`tests/default-editor/046/`（README+cases.json+10 案）。`supersedes_spec_components` 与实际相符，无 legacy `specs.json` 写入，`new_spec_components` 为空属实。
- **merge（T-05）待办门**：~~① F-1 三处文档更正~~（已由 `f06826b` 关闭，见 §8）；② 在 044 后合入并记录合并路径——**冻结合并候选：auto-jade `f06826b`（受审 `e78c729` 的 documentation-only 后代：`5477db1`→`34d276f`→`f06826b`）、auto-down `9805c15`（已在 master 顶）、auto-ui `918d2648`（受审内容变基等价）**；③ 归档、路线行置已归档 5/5、关闭回执；④ 045 接打开流程、047 消费改写范围与 O-4 备注的交接。
- 本审提交：`docs/reviews/PLAN-046-review.md`（documentation-only 提交）。

## 8. 合并准备复核（2026-12-25，变基与文档关闭；本审后续会话亲验）

### 8.1 auto-ui 变基等价性（亲核）
- master（`12ea1bc7`，PLAN-290/291 合并后）比基点 `808a8d9b` 恰多 **15** 提交（`git rev-list --count` 实测）；`plan-046-ui` 已变基其上，merge-base = `12ea1bc7`，线性、树干净。
- `git range-diff 808a8d9b..623c6138 master..918d2648`：`2: defea55f = 349ea56e`、`3: 623c6138 = 918d2648` **逐字等价**；`1: 1481582e ! 15fbb0bb` 唯一差异是 Cargo.lock 两段 hunks（a2r-std `chrono`/`sha2 0.10.9` 依赖行）在变基后脱落——master 已含同组 a2r-std 的这两行，属冗余消除，非内容变更。
- 实证内容等价：`diff <(git show master:Cargo.lock) <(git show 918d2648:Cargo.lock)` → **逐字节相同**；`diff <(git diff 808a8d9b..623c6138 -- ':!Cargo.lock') <(git diff master..918d2648 -- ':!Cargo.lock')` → **非 lock 补丁逐字节相同**（12 文件，562 insertions/14 deletions）。**auto-ui 合并候选 = `918d2648`**。

### 8.2 变基后证据重取
- 本审复跑 `cargo test -p auto-ui-runtime --features autodown,ace-bridge --lib -- plan046 test_rich_on_link plan087_rich renders_wikilink` → **10/10**（增量 0.39 s，测试 0.35 s；过滤池 1594，较前少一个=探针删除＋master 吸收其他计划用例后的现值）。
- work 重取（`editor-check-046-post-rebase.log` 为汇总行：无头 5/5、桌面 5/5，无逐案耗时）；本审**复跑取得逐案数字**（load 3.3–4.9，`DISPLAY=:99`）：

| 用例 | 结果 | 本体 wallMs（变基后本审实测） | ≤10s |
| --- | --- | --- | --- |
| `046-v01-backend`…`v03-engine` 无头 5 案 | 5/5 案 | v01-backend 54 / v01-vue 2862 / v02-vue 2371 / v03-vue 1974 / v03-engine 1449（`.results/*.json` 实录） | 是 |
| `046-v01-av` | 15/15 | 6808 | 是 |
| `046-v02-av` | 11/11 | 8070 | 是 |
| `046-v03-av` | 15/15 | 8529 | 是 |
| `046-v04-av` | 15/15 | 6201 | 是 |
| `046-v05-av` | 13/13 | 5549 | 是 |

- 无头与原生选择器均 **5/5**；原生轨由重建的 `auto-ui-tool`（`--features linux-x11`，mtime 01:40:41，晚于变基）承载。变基前后非 lock 源逐字节相同，故与 §4.2 结果互证一致。

### 8.3 auto-down 与 auto-jade 状态（亲核）
- auto-down：主检出（`/home/zpm/autostack/auto-down`，只读核对）在 master 顶 = `9805c15`，干净；`merge-base --is-ancestor 9805c15 master` 成立——两提交为**快进**，无变基、无内容变化。合并候选仍 `9805c15`。
- auto-jade：`f06826b`（父 `34d276f`）为 documentation-only——`git show --stat` 仅 4 个文档文件（ARCHITECTURE、路线表、Plan §9、wiki-link-navigation §5 证据行）；`git diff --stat e78c729..f06826b -- src/ tests/ gen/ scripts/` 为空，**实现与受审 `e78c729` 一致**。F-1 三处措辞逐一核验相符（含把 O-3 的纯锚点限制如实补入 ARCHITECTURE 未交付列）；§9 回执录 `stage: review / outcome: pass / next: merge`、受审提交与本审文档提交号、变基注记。
- Plan 元数据随回执更新：`status: reviewed`、`current_step: 5`、T-04 勾选——与 review skill 的状态规则一致（final pass → reviewed，merge 归 T-05）。

### 8.4 冻结合并候选（据此归档，AC-05 口径）
| 仓 | 候选 | 与受审内容的关系 |
| --- | --- | --- |
| auto-jade | **`f06826b`** | 受审 `e78c729` + 三个 documentation-only 提交（`5477db1` 本审、`34d276f` O-1 记录、`f06826b` F-1 更正+回执）；实现零变化 |
| auto-down | **`9805c15`** | 即受审提交（master 快进） |
| auto-ui | **`918d2648`** | 受审内容（`defea55f` + 探针删除 `623c6138`）变基到 master；range-diff 等价、非 lock 补丁逐字节相同 |
