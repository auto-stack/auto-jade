# wiki-link-navigation — 正文内链导航（PLAN-036 Vue 片 · R-03b2；PLAN-037 原生 merged 片 · R-03b3）

> 状态：**功能接线规范**——Vue 正文 `[[页面]]` / `[[别名#锚点]]` 点击经现行四级解析打开正确页面的完整应用链：事件消费、单目标只读解析、导航时序与来源/世代门、缺页确认、失败终态与锚点边界。
> 范围：Vue 载体与 **VM 原生 merged 载体**正文导航（PLAN-037 交付——上游供给链 auto-lang PLAN-732/737/739：wikilink attr 语义消费/合成通道派发/输入补丁摘臂；merged 生产真实点击经 `on "open-wiki-link"` 直达本规范全门，native split 状态单列 [editor-host-capabilities](editor-host-capabilities.md) §1.3）。caret/reveal 定位、保存事件、命令桥仍为供给缺口（§3/§4 维持分列）；简称 `onopenwikilink` 简写已由上游绑定支持（便利形态），导航主链消费完整事件名。
> 证据：[036-wiki-link-contract.md](../plans/attachments/036-wiki-link-contract.md)（T-01 冻结件+B-1..B-10 执行期定谳）+ `tests/probe_wiki_link_navigation.mjs`（merged/split/形状/运行时四臂）+ `e2e/wiki-link-navigation.spec.ts`（E/U/D/S/M/F/B 八测）。

## 1. 事件与单目标解析（SD-01）

| 面 | 规则 | 证据 |
| --- | --- | --- |
| 事件绑定 | 编辑器块 `on "open-wiki-link": .OpenWikiLink`（完整 kebab 事件名 = 引擎 `emit('open-wiki-link', title, blockId?)`）；双参 handler：第一参 target（引擎已 trim 页面名），第二参 = **目标锚点**（`#` 首现后段 trim）——不是源块身份，不得接保存/判源 | e2e events 三案（英文 stem/中文 stem/带锚）+ 生成面 `@open-wiki-link="OpenWikiLink"` |
| 缺参归一 | 无锚时引擎 emit `undefined`（`undefined == ""` 为 false）——handler 以串接收敛归一：`var rawa str = "" + anchor; if rawa == "undefined" { anc = "" }`；无锚导航零提示且无 `undefined` 字面 | probe E1 + e2e events（无锚零提示断言） |
| 简称对照 | `onopenwikilink` 生成 `@openwikilink`（不匹配引擎 emit 名→零监听）——阴性对照以生成面为准；运行时不同挂载第二编辑器（引擎 wikilink opener 全局单槽 last-mounted-wins，契约 B-1） | probe 形状臂（@openwikilink 发射+kebab 唯一归属全名） |
| 只读解析口 | `POST /api/resolve_wiki_link`（单参 target，body 传参 D-19 免疫）→ 顶层裸数组**恰一行**：命中 `{"target","exists":true,"target_path"}`；正常未命中 `exists:false` + path 空；无效输入（trim 空/跨行）→ `[]`。前端行缺=invalid、行内 exists=false=missing——两者严格区分（invalid 不开建页） | probe B3 十案 + e2e fail（畸形/离线不开确认） |
| 解析语义 | 复用 `collect_ad_pages / page_aliases / resolve_target` 共享四级 resolver（stem 精确→alias 精确→stem casefold→alias casefold，级内 walk 首现）；**目录现读**（不用保存后的 link_index/缓存——未保存来源同面可解析）；title/dtitle 不参与身份；`resolve_wiki_link` 与 `link_index` 已知答案恒等（旧端点语义零变化） | probe M0 六案对读 + B3 dtitle-only（属性名）不拼路径 + split 零写/旧响应字节恒等 |
| 零写边界 | 解析接口只读零写面：不调用 write_wiki/create_page，target 非 filesystem 路径参数——路径/URL 样式字符串仅作 resolver 文字输入，未命中不得读盘/建目录；普通 Markdown 外链不进本路由（零 resolver 请求） | probe split 零写 walk-sha + e2e boundary 外链案 |

## 2. 导航时序、身份与保护（SD-02）

协调 handler（`.OpenWikiLink`）单 owner 拥有全部异步读取；冻结形态见[契约 §2/§3](../plans/attachments/036-wiki-link-contract.md)：

0. **来源先验（原生轨）**：上游回调为结构性 per-instance 绑定（PLAN-732 K-02 冻结——widget 实例持自己的 callback，无 Vue 轨 opener 全局单槽问题）；双同正文实例各发各来源、换内容零冒领由上游 `plan732_dual_instance_isolated_activation` + auto-jade 原生探针 O 组（双实例真实点击）双面承载；载荷双 Str（target/target_anchor，无锚空串）与 Vue 消费逐值同语义。

1. **源票据**：入口第一 await 前同步捕获单次不可变快照——`active_uid / sel_gen / active_key / active_path / active_body`（untitled 源同样有 tab_uid，不要求来源磁盘存在）+ App 侧递增请求号 `nav_seq`。
2. **每等待期门**：解析（resolve_wiki_link）与读盘（read_wiki）两个等待窗各自之后、最终提交前五查——请求号 + uid + gen + key + body；任一失配即终止（`stale-after-resolve` / `stale-after-read`），**零激活零建 tab 零提示回写**。迟到拒绝不区分原因写面（旧结果不覆盖任何状态）。
3. **活动选择世代**：`sel_gen` 于 TabActivate 递增、切档往返（A→B→A）不回退——仅字段相同的旧票据不复活（世代门是独立判据，不可用字段比较替代）。
4. **同步提交门**：最终提交 = `store.NavCommit(map)` 同步 msg——store 以权威态重查来源身份与世代（身份权威单点）；通过 = 目标已开转**激活现有内存页**（零读盘零覆盖 dirty——内存脏目标优先）/ 未开按票据已读正文构造新 tab（Open 全字段同构：tab_seq、草稿五字段、recover 三字段、tab_uid、lc_review）；拒绝 = 零 tab 变化零激活。
5. **成功副作用**：只有真实提交成功（同步回执 active_path==目标）才写最近文件（push_recent+持久化）、重算反链/出链行、刷新提及——刷新用成功目标 path 显式入参；失败/过期零副作用。
6. **源保护**：导航不 Save/Reload 源页、不清 dirty、不改 original_body、不结算草稿；在途草稿检查点继续正常排水。e2e U 组直证：脏源导航后源内存 body/dirty 保持、磁盘字节不变、草稿已保护账面存续。

## 3. 缺页、错误与锚点（SD-03）

| 面 | 规则 | 证据 |
| --- | --- | --- |
| 正常 missing → 既有确认 | 票据复检有效才开 `store.CreateConfirmOpen`（复用悬空建页确认弹层与路径预览），**零 create_page 调用**；确认票据（uid/gen/key/body+锚点）入 App `navc_*` | e2e missing M1（弹层+预览可见） |
| 取消零建页 | 取消/ESC 只关确认——页面集合与字节不变、零 tab | e2e missing M1/M3（fs 断言 absent） |
| 确认创建 | 有效票据消费后走既有 CreateGo 建页流（create_page 清洗/幂等/根落位全套——已存在页不覆盖）；**确认期来源失效（防御门）→ 拒绝旧确认提交**：关确认+独立提示「页面创建确认已过期——请重新点击链接」+零 create_page。vue 模态确认期 UI 不可切档——该门为防御性不变式，运行直派证据归 vm 矩阵（MCP 词表无 msg dispatch，直派不可达如实分列） | e2e missing M2/M3 + 门代码生成面；防御门直派不可达=B 族仪器边界 |
| 创建后开页单口 | nav 来源创建成功后开页统一走 NavCommit 单口（read_wiki→fresh 票据→提交；读失败回落 OpenLink）——OpenLink 的 store.Open await 窗与 NavCommit 构造并行会双建 tab（§5.2③ 创建流特化，契约 B-9） | e2e missing M2/M4（恰一 tab） |
| 建页口隔离 | 面板来源确认入口（CreateClick）清导航确认旗标——面板确认永不被旧导航票据门染（ESC 关闭不派发取消的泄漏面封死，契约 B-10） | e2e missing M3（ESC 后流程可用） |
| 错误独立可见 | 独立提示字段 `wiki_nav_note`（状态栏天蓝行）——不占 save_note、不覆盖草稿注记；解析失败「链接解析失败，请重试」/读盘失败「页面读取失败，请重试」；再次点击即新请求（旧错误不覆盖新成功——成功清提示）；错误绝不当 missing 开确认 | e2e fail 三案 + boundary save_note 分域并存 |
| 锚点边界 | 锚点非空：真实开页提交成功后显示「已打开页面，暂不支持定位到锚点：<anchor>」（确认创建后同享）；无锚成功清提示；**开页≠reveal**——零定位调用、不宣称块选择/caret 移动 | e2e events E3 + missing M4 + boundary B2 |
| 迟到反例全谱 | 解析/读盘两等待窗：切档、A→B→A（仅世代不同）、关闭重开同 path、源新输入、逆序双点击——旧结果零激活零建 tab 零提示 | e2e stale 六案 + probe 运行时 S1–S4 |

## 4. 不变量与验证

- 不变量：导航前后源页 body/dirty/doc_id/draft_erev 磁盘字节恒定；目标已开 dirty 实例激活后内存正文不被磁盘覆盖；最近文件只在真实成功后变化；save_note/草稿注记与 wiki_nav_note 互不覆盖。
- 原生 merged 交付证据（PLAN-037）：真实左键完整点击（生产 core.handle_input 完整点击门）英文/中文/别名/带锚四链接导航正确目标、拖选/press-only/非链接/围栏零激活、双实例来源隔离、缺页确认取消/创建真建页——`tests/probe_native_wiki_link.mjs`（指纹/N 真实点击/O origin/P 保护/M 缺页五臂；N/O/P/M 各臂全绿在案）。
- 已知边界（如实分列，不因本片宣称消失）：引擎无输入期 wikilink 解析（键入 `[[` 保持字面——链接仅加载期解析，untitled 源带链接点击导航结构性不可达，契约 B-6）；空编辑器渲染零块无 caret 目标（B-7）；块底 boundary 命中区遮挡单行链接段中心点（B-8）；caret/reveal 供给维持缺口；原生 split 载体的链接消费未联验（单列 editor-host-capabilities §1.3）；native merged 的等待窗迟到族无真实异步窗（消费同步，036 vue S 组+上游语料承载）。
- 可重跑：`node tests/probe_wiki_link_navigation.mjs`（四臂全案）；`pnpm exec playwright test -c e2e/playwright.config.ts e2e/wiki-link-navigation.spec.ts`（八测单跑）。
- 历史证据不改写：034 的「链接缺供给」与 035 的入口收口记录维持其时点结论；本片消费面以本规范为准。

## 5. 双格式归属、多解消歧与预览相对链接（PLAN-046 · SD-0201）

PLAN-046 起解析目录是 `.ad` ∪ `.md`（[name-search §5](name-search.md)）。本节
修订 §1「解析语义」的「级内 walk 首现」并扩展 §1 的事件来源；时序、票据门与
零写边界（§2）不变。

| 面 | 规则 |
| --- | --- |
| 显式目标 | 带文档扩展名、或含目录段的目标按工作区相对路径匹配：带扩展名**精确**匹配（后缀大小写不折叠）；只含目录段的裸名在该目录下按 stem 精确匹配 |
| 裸名四级 | stem 精确 → 别名精确 → stem 折叠 → 别名折叠；取**首个非空级的全部命中**——恰一则确定，多解返回候选，**不取遍历首项** |
| 候选响应 | `resolve_wiki_link` 与 `link_index` 的链接对象恒带 `ambiguous` 与 `candidates`：唯一 = `exists:true` + 单项；多解 = `exists:false`、`target_path:""`、`ambiguous:true` + 全量路径；缺失 = 两项皆空/false |
| 消歧 | 前端弹层列出候选完整路径（含后缀），选定后才读盘导航，选取期复核来源票据（切档/新输入即过期拒绝）；取消零写零导航。多解链接**不计反链**、不建页 |
| Markdown 相对链接 | `.md` 文档的只读预览把相对标准链接的原始 href 交给应用，以**来源文件目录**为基准换算成工作区相对目标（`.`/`..` 归一，查询与锚点原样保留），之后与双链同一条解析/读盘/提交链；外部 URL（带协议、`//`、`mailto:`）不进库 |
| 两种文法 | `.md` 默认保留字面双链（不出链、不导航，库扩展须显式选择）；`.ad` 的双链在只读预览中经同一导航链打开 |
| 缺失的相对目标 | 只提示「链接目标不存在：<路径>」，不进建页确认——相对路径带目录段，根落位建页会得到另一个名字 |

证据：`tests/default-editor/046`（Vue 轨 `046-v02-vue`、`046-v03-vue`；原生 AV
轨 `046-v03-av`、`046-v04-av`、`046-v05-av`）与引擎 `doc-link-policy.test.ts`。
原生 AV 轨的只读预览同样把双链与相对标准链接交给应用（auto-ui 运行时给只读
文档的链接段挂点击并转发 `open-wiki-link`/`open-doc-link`），可点性与 Vue 轨
一致；原生预览里双链显示为目标名本身，不带 `[[ ]]` 与别名。

## 6. 改名、移动时的链接地址改写（PLAN-047 · SD-0601）

改名、移动、目录改名/移动与回收在提交时改写**指向被迁移文档的链接地址**，
使引用在操作后继续解析。本节只定义改写面；导航与解析（§1–§5）不变。
权威实现：`src/back/ranges.at` + `src/back/lifecycle.at`。

| 面 | 规则 |
| --- | --- |
| 只改地址 | 只替换链接的目标地址（UTF-8 字节区间）；显示文本、标准链接的标题、锚点、frontmatter 与其余字节逐字节不变。`.md` 的字面双链不是链接，不改 |
| 双链 | 唯一解析到被迁移文档且文档 stem 改变时，`[[Old]]` → `[[New]]`、`[[Old#锚]]` → `[[New#锚]]`；带目录的裸名改为新目录下的名字；显式路径改为新路径。仅移动（stem 不变）时裸名不动。经**别名**指向的不动 |
| 标准链接 | 地址按「来源文档新目录 → 目标文档新目录」重算相对路径；来源或目标任一移动即改，保留 `./` 写法、`<…>` 形式与锚点。指向未迁移文档的链接原样不动；`.ad` 与 `.md` 同规则。被迁移文档自身的相对链接按它的**新目录**重算 |
| 不碰的区域 | frontmatter、围栏代码块、缩进代码、行内代码、`\` 转义——一律不改。提及转链接同样只在明区把纯文本提及换成 `[[stem]]`，已是链接或落在链接地址内的提及不动 |
| 拒绝 | 文档无法可靠切分（未闭合围栏）或裸链接同时解析到多个候选而其中有被改名的文档（`ambiguous-link`）时整笔拒绝、零写。已被改名文档自身的 `--<n>` 保留副本不参与裸名解析 |
| 提交一致性 | 预览列出的每条改写带字节区间与旧值；提交时逐条核对区间内仍是旧值（不符即 `edit-conflict` 拒绝），经版本化写入落盘并读回核对。迁移未成功落位（目标不存在）时不执行任何改写（见 [document-lifecycle §6](document-lifecycle.md)） |

证据：`tests/default-editor/047`（`047-v01-backend` 逐字节对照：预览区间
= 磁盘差异，示例/转义/别名/未涉及文档字节不变；`047-v04-vue` 界面确认）。

## 7. 真实锚点定位、脏目标优先、同名消歧与迟到取消（PLAN-053 · SD-01）

PLAN-053 承接 §3「锚点边界」（`navc_anchor`）与 §5 预览相对链接，把带锚点的双链（`[[Target#anchor]]` / `[[#anchor]]`）与标准 Markdown 链接（`./Target.md#anchor` / `#anchor`）接入真实锚点解析与可视视口定位，取代旧版「暂不支持定位到锚点」占位文案。

| 面 | 规则 |
| --- | --- |
| 解析优先级 | 基于 `@autodown/engine` `extractDocumentOutline` + `resolveAnchorTargets`：① 显式锚点（标题尾 `{#id}` / `^anchor` 及块级 `^anchor`，不改写原文）优先；② 无显式匹配时按唯一可读标题文本（含 slug 归一）匹配；③ 多个同名候选返回 `ambiguous` 附行号与父标题上下文；④ 零命中返回 `missing` |
| 脏目标优先 | 目标文档已在内存标签页打开时，零读盘直接激活内存标签（绝不从磁盘覆盖未保存脏稿），并直接针对目标页实时内存缓冲（`active_body`）解析锚点 |
| 唯一命中定位 | 经 `code_editor_schedule_anchor_reveal` 在源码视口（`code_editor_reveal_range`）或阅读模式视口（`code_editor_reveal_read_anchor` + `MarkdownRender.vue` `data-heading-line`/`data-anchor`/`data-outline-id`）真实滚动目标入可视区，仅在真实生效后回报 `nav_anchor_status = "revealed"` 与行号提示；文档内 `#anchor` / `[[#anchor]]` 在阅读模式下保持阅读态滚动定位 |
| 同名锚点消歧 | 多解时不静默跳首项，弹出同名锚点消歧浮层（`发现 N 个同名锚点「…」，请选择跳转目标`），按 `标题 — 第 N 行 (父标题)` 列出全部候选；用户点击后校验 `(active_uid, sel_gen, active_rev)` 票据未过期再定位，取消零跳转零写入 |
| 缺失锚点反馈 | 跨文件链接正常打开目标页（保留脏态），诚实回报 `nav_anchor_status = "missing"` 与「已打开页面，锚点「…」不存在，未定位」（同页回报「锚点「…」不存在，未定位」），绝不伪报已定位 |
| 切页取消迟到定位 | 切换标签页（`TabActivate`）立即递增 `sel_gen`、关闭消歧浮层并调用 `code_editor_cancel_anchor_reveal()` 取消在途定位重试；旧页迟到定位回执被丢弃，零跨页滚动或提示串扰 |

证据：`tests/default-editor/053`（`053-v01-native-engine-outline` 45/45 断言、`053-v02-vue-anchors` 29/29 断言）及 `auto-down` `outline.test.ts`（4/4）。

## 8. `[[目标#锚点` 编辑态自动补全与只读双链悬停预览（PLAN-060 · SD-02）

PLAN-060 在既有四级解析（§1/§5）与真实锚点提取（§7）之上，补齐编辑态内链/锚点自动补全与阅读/反链悬停只读预览两个零写盘高频交互面：

| 面 | 规则 |
| --- | --- |
| `[[` 页面与别名补全 | 源码编辑器输入 `[[` 时基于已缓存 `page_names`（零额外阻塞遍历）按「精确 → 前缀 → 子串 → 别名 → 路径」排序给出候选；唯一 stem 插入 `[[stem]]`，重名多解插入显式相对路径 `[[relPath]]`；以单笔 `isolateHistory.of('full')` 事务替换并闭合 `]]`，单次 `Ctrl+Z` 完整撤销 |
| `[[目标#锚点` 补全 | 输入 `[[Target#` 或同页 `[[#` 时，优先读取已打开内存标签（保留未保存脏标题/块锚点），未打开时经只读 `POST /api/read_source` 读取，并复用 `@autodown/engine` `extractDocumentOutline` 提取全部 ATX 标题（支持显式 `{#id}`/`^id` 与可读标题）及 `^block` 块锚点；带请求序号防迟到覆盖 |
| 只读双链悬停预览 | 在阅读模式、只读预览、分屏阅读或反链/出链面板中悬停双链（`.autodown-wikilink-label` / `.jade-bl-link` / `.jade-ol-link`），经 **250ms 防抖**与过时悬停序号取消（快速扫过不闪错页）解析目标路径；优先读取内存脏标签正文，其次只读 `/api/read_source`，在视口边界避让位置弹出 `.jade-hover-preview` 展示目标标题、相对路径与前 6 行正文摘要；鼠标移出或按 `Escape` 即关，全程**零磁盘写盘** |

证据：`tests/default-editor/060/`（`060-v01-palette-and-autocomplete-vue` 27/27 断言、`060-v02-split-pin-hover-vue` 23/23 断言）。

## 9. 图谱节点导航与幽灵悬空节点安全建页约定（PLAN-062 · SD-02）

PLAN-062 将全库双链索引（`/api/link_index`）与标签索引（`/api/tags_index`）投射为全局知识图谱（`.jade-graph-global`）与右栏局部星图（`.jade-graph-local`），其节点交互严格遵守既有身份与安全建页边界（§1/§3/§5）：

| 面 | 规则 |
| --- | --- |
| 节点身份与多解边界 | 实心节点以工作区相对 `path` 为唯一身份；仅将 `!exists && !ambiguous && target.trim() != ""` 的未解析目标构造成幽灵节点（`id = "ghost:" + target`，`isGhost = true`，虚线描边 + `+` 标记）；多解（`ambiguous`）链接不伪造为幽灵节点也不静默选首项 |
| 点击实心节点导航 | 在全局图谱点击实心节点或核心枢纽胶囊（`.jade-graph-top-hub`），先关闭全局图谱浮层再经既有 `OpenLink(path)` 打开文档（保留已开内存脏页优先语义，不覆写磁盘）；在右栏局部星图点击实心节点直接调用 `OpenLink(path)` 并在切页后自动以新活动文档重新居中渲染 |
| 点击幽灵节点安全建页 | 点击任一幽灵节点（无论全局图谱还是局部星图）均经 `ActGraphCreateGhost(target)` → `CreateClick(target)` 清理导航确认旗标并唤起既有 `CreateConfirm`（`alert-dialog`）确认弹层展示落盘路径预览；点击「取消」或 `Escape` 零写盘且不误关底层图谱；点击「创建」复用 `CreateGo` / `create_document` 安全创建 `.ad` 页、打开新页并递增 `graph_refresh_seq` 刷新索引，使对应节点由幽灵虚线转为实心节点 |
| 零写红线 | 打开、缩放、平移、拖拽节点、悬停邻域高亮、切换聚类着色/孤页/悬空/标签开关、搜索过滤、切换 1 跳/2 跳深度及 `Escape` 归还焦点全程零文档写入、零 `active_rev` 递增、零外网请求 |

证据：`tests/default-editor/062/`（`062-v01-global-graph-and-filters-vue` 36/36 断言、`062-v02-local-graph-and-ghost-create-vue` 25/25 断言）。

## 10. 实时块级转嵌（`![[...]]`）切片、内存脏同步与环路防护（PLAN-064 · SD-01）

PLAN-064 在既有双链与锚点解析契约（§1/§5/§7）之上，将 `![[Target]]`、`![[Target#Heading]]` 与 `![[Target#^block]]` 扩展为**严格只读、实时联动、带环路防护**的块级转嵌卡片（`.jade-transclusion-card`）：

| 面 | 规则 |
| --- | --- |
| 生效视图与非破坏挂载 | 在阅读模式、只读预览、左右分屏右侧阅读视图及块级富文本（Block Rich）模式下自动识别独立行与行内 `![[...]]`（忽略代码块与行内代码），渲染带靛蓝左边界、来源文件名、实时状态指示与 `↗` 跳源钮的只读转嵌卡片；块级富文本以非可编辑容器（`contenteditable="false"`）挂载，绝不触发 `rich-patch` 或误置脏标 |
| 内存脏缓冲优先（类 Notion 同步块） | 解析目标文档内容时，**始终优先读取已打开标签页的内存正文缓冲**（`EditorStore.tabs[i].body`），其次回退只读 `POST /api/read_source`；当目标页处于未保存脏态时，转嵌卡片亮起靛紫 `实时同步` 指示点（`data-tc-live="true"`），在分屏或切页间随编辑即时刷新，全程零磁盘保存要求 |
| 精确切片规则 | ① `![[Target]]`：剥离 UTF-8 BOM 与 YAML Frontmatter 后呈现正文；② `![[Target#Heading]]`：忽略围栏代码块内 `#`，匹配 ATX 标题（文本或显式 `{#id}`）并切片至下一个同级或更高级标题之前；③ `![[Target#^block]]`：忽略围栏代码块，精确提取带 `^block` 的段落/列表项/块并剥离末尾 `^block` 标记 |
| 环路检测与深度上限 | 沿祖先链维护已访问规范路径集合并限制最大嵌套深度 `depth <= 3`；命中环路（如 `A → B → A` 或自嵌 `A → A`）或深度越界时立即阻断递归，渲染琥珀色警告卡（`.jade-transclusion-cycle`，展示环路链与「已阻断递归渲染」），绝不卡死或爆栈 |
| 目标缺失与一键跳源 `↗` | 目标文档或 `#Heading`/`^block` 锚点不存在时渲染中性占位卡（`.jade-transclusion-missing`）；点击卡片右上角 `↗`（`.jade-transclusion-jump`）经 `OpenLink(targetPath)` 打开源文档并复用 `AnchorJumpActive` / `revealBlockId` 精确定位至对应章节或块锚点 |
| 零回写红线 | 转嵌解析、渲染、脏同步联动与跳源全程 100% 只读，源文档与宿主文档磁盘字节绝不因转嵌被改写 |

证据：`tests/default-editor/064/`（`064-v02-transclusion-templates-bookmarks-vue`）。

## 11. 未链接提及扫描排除规则与精确字节区间转双链契约（PLAN-067 · SD-01）

PLAN-067 在既有双链解析（§1/§5）与受检编辑区间（§6）之上，提供独立只读接口 `POST /api/unlinked_mentions` 与单区间原子转化接口 `POST /api/link_mention`，并将交互面板（`.jade-unlinked-mentions`）原生集成于右栏「反链」页签下方：

| 面 | 规则 |
| --- | --- |
| 候选词集合与最长优先 | 基于目标文档 `stem`、Frontmatter `title` 及 `aliases`/`alias` 构建候选词表（跳过长度 `< 2` 的噪声短词，去重并按 UTF-8 字节长度降序排序），确保长词组优先于子串命中且同位置绝不重叠双计 |
| 严格排除区（零误伤） | 扫描工作区其他合法非软链 UTF-8 `.md`/`.ad` 文档时，严格跳过：① `[0, fmEnd)` YAML Frontmatter（含可选前导 UTF-8 BOM 与 CRLF/LF）；② 围栏代码块（匹配开闭 ```` ``` ```` / `~~~`）；③ 行内反引号代码（单/多反引号）；④ 已有双链 `[[...]]` 与转嵌 `![[...]]`；⑤ Markdown 链接 `[text](url)` / 图片 `![alt](url)`（跳过整段避免嵌套双链）与裸 `http(s)://` URL；⑥ 反斜杠转义序列与纯 ASCII 词边界（如 `Core` 不匹配 `CoreEngine`/`myCore`，CJK 词自然匹配） |
| 精确 UTF-8 字节坐标 | 返回每条命中的精确文件 UTF-8 字节区间 `[byte_start, byte_end)`、1 基行号 `line`、`matched_text`、`target_stem`、`is_alias`、行上下文 `snippet` 与 PLAN-044 `expected_version`，全过程 100% 纯读零写盘 |
| 精确单区间转双链格式 | `POST /api/link_mention` 仅替换 `[byte_start, byte_end)`：当 `expected_match == target_stem` 时替换为 `[[target_stem]]`，否则（别名或标题匹配）替换为 `[[target_stem\|expected_match]]`；`wsys` 链接索引同步支持剥离 `\|显示名` 以使转化后的别名双链即时晋升为正式反链 |
| 界面交互与实时晋升 | 右栏「反链」页签下方可折叠展示「未链接提及 (N)」（HTML 转义上下文 + 琥珀高亮命中词）；点击「转为双链」成功落盘后自动经 `BaseSyncCleanTab` 同步干净标签并刷新 `LinksRefreshOf` 与未链接提及清单，命中条目实时从「未链接提及」晋升至正式「反链」 |

证据：`tests/default-editor/067/`（`067-v01-unlinked-calendar-health-backend`、`067-v02-health-calendar-mentions-vue`）。



