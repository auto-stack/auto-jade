# auto-jade — 知识库方向的 AutoDown 编辑器（独立仓，auto-edit 家族）

**知识库快查（提供方后端已合入）**　[PLAN-058 按文档授权查询与原文精确定位](plans/058-authorized-knowledge-query-and-reveal.md) 为 [AutoLookup PLAN-002](https://github.com/auto-stack/auto-lookup/blob/main/docs/plans/002-autojade-knowledge-lookup.md) 提供只读查询与回访能力。首轮用 14 页示例库副本验证授权范围、撤权和命中位置。见[架构边界](ARCHITECTURE.md#knowledge-lookup-provider)。

> 2026-12-22 · [默认编辑器可用性评估](analysis/2026-12-22-default-editor-readiness.md) · [P0–P2 与收尾计划](analysis/2026-12-22-default-editor-roadmap.md) · [041](plans/archived/041-editor-runtime-and-scoped-checks.md)、[042](plans/archived/042-source-ranges-and-fixtures.md)、[043](plans/archived/043-source-editor-and-preview.md)、[044](plans/archived/044-versioned-atomic-save.md) 已归档（后续 045–076 亦已全部归档，路线总览见 [三期至七期演进路线](analysis/2026-12-25-beyond-obsidian-notion-phase3-roadmap.md)）。
> 本系列仅做各案新增或修复能力的定向验证，完整功能套件集中到 057 的最终阶段。下文保留历史运行与测试记录。

> 产品介绍、实拍截图与示例知识库入口：[中文 README](../README.cn.md) ·
> [English README](../README.md)。本页保留工程概览、运行矩阵与历史验证记录。

> auto-jade：`.ad`（AutoDown/markdown-wiki）文件的桌面编辑器，**AutoUI
> 单工程双轨**首例——同一份 `src/front/*.at` 单源，vm 轨解释渲染（iced
> 原生窗）、vue 轨生成 Vue3+Vite 工程。从初始版起双轨一致性（同日落地，
> gate 双臂同断言域），不再积累组装级差异（旧 jade-garden 的教训）。

## 是什么 / 不是什么

- **产品定位（SD-303，2026-09-22 Q1 裁定）**：auto-jade = **知识库方向**的
  AutoDown 编辑器，与 auto-edit（轻量级编辑器）**长期并存、两套产品**
  ——不做产品合并；组件尽量共用，未来组件插件化时升级为插件级共用；
  家族栈（stylekit/bps/@autodown/engine）维持。裁定全文见
  [ARCHITECTURE.md](ARCHITECTURE.md) §1。
- **北标（SD-405，2026-09-22 用户口述）**：短期对标 **Typora**（编辑
  体验），长期对标 **Obsidian、Notion、飞书**（本地知识库 → 块级协作）。
  Typora 核心差距大头在上游（供料包承载：D-16/D-17/rope delta/D-12），
  本仓落地件 = 快开/大纲等编辑器周边；Notion/飞书远期只记账不动手。
  裁定全文见 [ARCHITECTURE.md](ARCHITECTURE.md) §1。
- **全新应用**（非 examples 拷贝、非旧 jade-garden 迁移）——溯源见
  [PROVENANCE.md](PROVENANCE.md)。
- 旧 `auto-down/jade-garden` = **冻结功能池**——其链接族（反链/图谱/
  检索等）即知识库方向的移植主线，逐步以 AutoUI 组件/BP 形态移植过来
  （首切片 = wikilink 索引 + 反链/出链面板；**第二切片 = 查找面板**
  （SD-401，2026-09-22）：快速打开 Ctrl+P + 全文检索 Ctrl+Shift+F
  双模式；检索 = 冻结池 search.rs Page 面线性化移植，块级/倒排不迁；
  **第三切片 = 悬空建页闭环**（SD-501，2026-09-22）：悬空出链行点击 →
  确认弹层 → 根落位建页 → 开档 + 索引/树刷新——wikilink 读/找/写
  最小环收口；**第四切片 = 重命名 + 反链改写**（SD-601，2026-09-23）：
  F2/菜单 → dialog 弹层（预填 + 影响面预览）→ 磁盘改名 + 全部入链
  `[[wikilink]]` 源文自动改写（知识完整性件——旧园 rename 只补内存
  索引不改源文，auto-jade 纯派生链接面下源文改写为本仓首创设计；casefold
  裁决随批落定：stem 匹配维持精确比较、case-only 拒；casefold 匹配本
  体属另立计划）；**第五切片 = 树文件管理**（SD-701，2026-09-23）：
  EXPLORER 头部「＋」新建（复用 create_page——幂等/清洗/模板/根落位
  全套直承）+ Delete 键/菜单删除（影响面预览弹层「N 处入链将变为悬空
  + M 个标签页将关闭」→ delete_page POST → 该档全部 tab 关闭 → **入
  链悬空化不改写源文**——与重命名改写成语义对照并表：改名保完整性，
  删除如实悬空，悬空行可再建页接回）；**第六切片 = 标签面板 + 悬空
  链接清单**（SD-801，2026-09-23）：Ctrl+T 标签面板（back 新契约
  `tags_index` GET——frontmatter `tags:` block-list **只读解析首开**
  [D-14 写面不动：back 侧 frontmatter 消费面 +1、写面维持零]，缩进
  两形态归一聚合 `[{tag, paths}]` first-seen 序；tag 行计数 → 展开
  页行 → 导航）+ Ctrl+Shift+D wanted 模式（**零 back 增量**——
  link_pages 派生 exists=false 悬空目标聚合行，行点击直连建页弹层
  预填 target，创建后清单自消缺 + 出链 exists 翻转——SD-701 删除悬
  空化的「发现→建页→消缺」卫生闭环；inline `#tag`/aliases/tag 写面
  属功能池后续批）；**第七切片 = 未链接提及 + 行内 #tag**（SD-901，
  2026-09-23）：反链面板第三段（search_wiki 派生，零新契约）+ tags
  聚合源扩 body 行内 #tag（忽略四则）；每日笔记 blocker 记账（Time
  epoch-only，供料候选 ledger v12）；**第九切片 = 页面属性写面**（SD-1101，
  2026-09-23）：**D-14 受控裁决落地**——frontmatter 受控写首开（008/010 读面的写面
  兑现闭环）：仅 tags/aliases 两键改写/其余键逐字节直通/空值删键/无 frontmatter
  增建/CRLF 保真/幂等（写引擎五步+fm_set_block 界符族第四件）；page_meta GET+
  set_page_meta POST 双契约；属性弹层 dialog 第六实例（Ctrl+I 双 input 预填回显→
  保存→自派生刷新族）；**第十切片 = 目录面 + 检索 alias**（SD-1201，
  2026-09-24）：EXPLORER「⊕」新建目录 + Ctrl+Shift+M/菜单「移动到目录…」
  （弹层预填/placeholder 全走 ft_nodes 本地派生——零 fetch 预填，D-28②
  竞态窗规避在册形态；create_dir/move_page POST 双契约——清洗复用/幂等/
  is_dir 双复核/五步迁移 read+write+delete 组合）；**移动语义三联对照
  并表**：改名=stem 变⇒改写入链 / **移动=stem 不变⇒零改写零断链**（链
  接面纯 stem 解析对目录结构无感——组织自由度保证）/ 删除=档消⇒悬空；
  检索 title 面扩 = stem ∪ aliases（alias-title-only → snippet=""——
  alias 数据流最后消费缺口收口）；**第十一切片 = 显示名**（SD-1301，
  2026-09-24）：frontmatter `title` 消费首开 + 属性弹层 title 编辑——
  中文工作流件套收口（aliases 解决「怎么链接它」、title 解决「怎么显示
  它」）；**两域边界定文**：解析域 title 不进任何匹配面（`[[首页]]`
  解析/检索 title 面 stem∪aliases 恒定——title 编辑零链接扰动）、显示
  域 title = 显示名（有 title 显 title、无 title 显 stem——back links_json
  增量字段 dtitle 缺省=stem 装配定值）；显示面四面（tab/树/快开/检索
  ——titles 表随链接索引刷新顺产，显示期纯函数覆盖，store 零状态面）；
  page_meta/set_page_meta 三键扩（**契约签名扩参首例** path,title,tags,
  aliases——probe 旧案全量回归承载不破旧）；属性弹层第三 input「标题」
  位首（预填三值→保存→四面即时刷新）；改名/移动不改 title（改名显示
  恒等/移动 titles 重键）；**第十二切片 = 目录面二期 + 面板行显示名化**
  （SD-1401，2026-09-24）：**目录生命周期收口**——Shift+Delete/菜单
  「删除目录…」（弹层目标 input 口径——ft_sel 不扩树行零结构改动；
  **强确认双防线**「将删除目录 X 及 N 个文件（M 个 .ad 页）」+「N 处
  入链将变为悬空」本地派生预览）→ delete_dir POST（remove_dir_all
  递归 + 双复核——probe C 定谳）→ 目录下 tab 全关（CloseTabsOf 循环
  零新 store 面）+ **入链悬空化**（SD-701 目录级）；Ctrl+Shift+R/
  菜单「重命名目录…」（双 input 弹层——目标+新名，预览「将移动 N 个
  .ad 页（链接零改写）」）→ rename_dir POST（纯 .ad 目录卫 + 逐文件
  迁移单事务 + 嵌套镜像/逆序清理 + casefold 同判拒——**stem 不变链接
  零改写，三联对照目录级**：改名目录=零改写/删除目录=悬空化/移动=
  零改写并表）；**面板行显示名化**（013 §10.1 留口兑现）——反链行/
  提及行 = dtitle_of 显示名（无 title 显 stem——back 缺省装配定值，
  回落 path 仅 stale 面），出链/wanted 恒链接文本（显示即语义定文）；
  **第十三切片 = 上游解锁兑现批**（SD-1501，2026-09-25）：三原语同窗
  解锁的集中收割——**HTTP 回执**（PLAN-699 Axum/Hyper 传输下 D-19
  复核 = **负结果如实判**：percent-decode 在册但 url_decode byte-as-char
  不组 UTF-8，CJK GET 仍败——缺口精化「解码不组 UTF-8」，矩阵 CJK
  导航子步维持「仅 merged 臂」注记；D-21 新传输负载窗丢参/进程死亡
  零复现——留观续）+ **每日笔记**（Time 解锁兑现——Ctrl+Alt+N/菜单
  「今日笔记」/工具栏 calendar 钮 → daily_note POST[yyyy_MM_dd stem
  幂等建档/模板 created_at+updated_at 双时间戳首写/`# yyyy-MM-dd` body
  /旧日档不动——Date 原语 back 侧独占消费，front 零 Date 面]）+
  **updated_at 自动维护**（D-14 受控面续：write_body 保存流对已有
  updated_at 键的档自动更新值[语料同形 yyyy-MM-ddTHH:mm:ss，Z 形归一；
  仅补已有键/无键零引入/新建档零涉/CRLF \r 继承/顶层级卫——系统维护
  键不可经属性弹层编辑]）+ **行:列定谳**（探针 E 负结果：oncursor 在
  code_editor 非本仓消费的 autodown_editor、vue EngineEditor 亦无
  cursor emit——D-12「行:列降级」处置维持，供料候选扩面
  [autodown_editor oncursor/anchor-reveal 双件]）；**第十四切片 = 回收站**
  （SD-1601，2026-09-25）：`.trash/` 工作区回收站——delete_page/
  delete_dir **改道移入**（保结构镜像 + 冲突 `--{n}` 后缀；**删除语义
  四面表并表**：悬空化/改写/零改写不变 + 删除=移出工作区+副本保留——
  点前缀目录 walk 自动忽略[一手源实勘]，工作区行为与硬删逐字节等价）
  + trash_list/trash_restore/trash_purge 三契约（恢复 = 悬空自愈反向
  闭环——删除→悬空→恢复→翻转回）+ find·trash 第四模式（Ctrl+Shift+T
  ——清单/行恢复/清空强确认/空态）+ **probe 端口自动避让**（pick_port
  ——WinNAT 漂移三笔环境账收口，固定常量清零）；
  **第十五切片 = casefold+词边界**（SD-1701，2026-09-25）：链接解析
  三期收口——**精确[003]→别名[010]→casefold[本批]**：①**解析四级
  序**（stem 精确→alias 精确→stem casefold→alias casefold；级间严格
  有序=精确优先于 walk 序；CJK 恒等零影响——中文知识库逐字节不变；
  消费面单点全量生效——`[[hello world]]` → Hello World.ad 语料现成
  答案）+ ②**case-only 改名解锁**（006 G3 裁决翻转——四级序下改
  casing 即改精确档命中；两步临时名迁移 `{stem}--cftmp-{n}` 绕行
  Windows 同档 casing 翻转 + 改写器四级匹配面——`[[old]]` 变体随
  改名改写）+ ③**linkify 词边界**（纯 ASCII stem 双侧 62 集
  A-Za-z0-9 判定——`CAP` 不再误中 `CAPTURE`；`_`/`-` 豁免不阻断；
  CJK 恒子串定文）+ ④**Windows 同档边界定谳并账**（005/006/012 三处
  挂账——create 幂等 exists 卫天然正确/检索已 casefold 零变化）；
  零新契约/零新 UI 形态/**零重锁第二例**（基线 v15 不动——纯 back
  语义扩容）；
  **第十六切片 = 目录移动 + 上量微批**（SD-1801，2026-09-26）：
  **工作区三部曲收官**——档（建/移/删/改名）与目录（建/删/改名/
  移动[本批]）全操作面补齐：①**`move_dir` POST 契约**（五卫定文：
  循环卫[移入自身/后代拒]/合并拒[目标同名拒——目录合并不做 v1]/
  纯 .ad/同父幂等/.trash 域卫[执行期加护]；单事务逐文件 + **stem
  不变 ⇒ 链接零改写**——三联对照移动级）+ front 弹层双 input（
  源/目标父——无快捷键 M 族避让）；②**StringBuilder 装配**（探针 F
  定谳 natives 160-167 族可调 → 三索引+双 JSON 装配段 O(P²)→O(n)，
  逐字节零漂移——PLAN-003/004 上量挂账兑现；**500 档实勘 VM 字符串
  池值损坏→上游域 ledger D-35，稳定域 P ≤ 200**）；③**depth 8 统一**
  （五面调用点 4→8——深目录覆盖收窄收口，语料 flat 零漂移）；基线
  **v16 重锁**（movedir 弹层/开态/双字段入 dump）；
  **第十七切片 = 目录合并 + trash 增强**（SD-1901，2026-09-27）：
  **工作区收尾批**——018/016 两处 r2 留口同批清账：①**目录合并**（
  `move_dir` 扩参 merge[013 签名扩参先例二]——目标同名目录并入，冲突
  档 `--{n}` 后缀保双份[零数据丢失默认]；循环卫先于合并/文件占位仍拒
  /`.trash` 域卫双面直证[F-R18-1 闭账]；front 弹层预览行+「合并移动」
  条件钮[探针 G 定谳双钮变体——checkbox 生成器双写缺陷降级]；无冲突
  merge=true=纯移动语义）+ ②**trash 增强**（「恢复全部」front 循环
  restore+末次三刷 + 行点击预览开档[.trash 路径 read_wiki 直读不入
  索引——可编辑口径：保存落回 .trash 原位]）；**F-R17-1 gate 第三批
  维持留观**+**D-35② 复测负结果维持**[新 exe split N=500 仍坏——
  整数 500 形态变体]；基线 **v17 重锁**（合并弹层扩面/trash 行按钮
  化入 dump+id 序列）；
  **第十八切片 = 孤页清单 + 最近打开**（SD-2001，2026-09-27）：
  **知识健康与快速访问收割批**——池内可立项件已尽后的首片池外双件，
  **纯 front 派生零 back 增量**（007/008 收割批同判）：①**孤页清单**
  （find 第五模式 orphans——Ctrl+Shift+O/菜单「孤页清单」：完全孤岛
  页 = 严格双零[零入链 resolved 面+零出链——悬空链接计入出链度]，
  link_pages 纯派生随 LinksRefreshOf 顺产，行点击开档+空态；**图谱
  孤点的清单替代形态**——写了没人链、也没链别人的失落页发现面）+
  ②**最近打开**（快开空 q 双态——Obsidian 快速切换器同款：空 q 有
  记录显「最近」段[会话域 App 态，头插去重容量 10，开档触点追踪，重
  命名/移动旧键置换]；无记录/有输入现状不变；**持久化不做** v1 留
  口）；005「空 q 全量」断言计划内修订（recents 替换面+首跑无记录
  全量面双载）；**§10.5 建议：本片后进入试用驱动阶段**（池外推测 >
  试用反馈——PLAN-021+ 以真实工作区反馈驱动）；基线 **v18 重锁**（
  orphan_rows/recent_paths 入 dump+第五模式 chrome 入 id 序列——str
  清单 dump 直出字符串新观测面）；
  **第十九切片 = 试用赋能批**（SD-2101，2026-09-27）：**recents 持
  久化（back 持久层首开）+ P≤200 试用防线 + 150 页实测**三件——020
  §10.3 留口兑现 + §10.5 试用驱动承接：①**`.auto-jade/` 持久层**（工作区
  根点前缀目录——walk 忽略一手源免索引/auto-jade 内部态非用户内容/工作区
  本地；**专用不泛化**——通用 KV 随第二持久需求再议）：`recent_paths_
  get/set` 双契约（换行分隔原样存取——缺档容错只读不建/空串清空写空
  文件），Init 载入 + 八触点变更即存——**会话域 → 工作区域升级**（
  跨会话/跨重启「最近」恢复——重启后快开空 q 显上次清单）+ ②**P≤200
  防线**（树刷新计数 >200 → StatusBar 警示行「工作区超 200 页（上游
  VM 上限）——索引可能不稳定」——**知情不禁用**纯显示面，D-35② 稳定
  域口径即阈值）+ ③**150 页实测工件**（四点计时+findings 分账——
  tags 3.6s/孤页 8.2s 转索引单趟候选；state 通道大态降级仪器面供料
  候选）；**赋能批后进入纯反馈驱动**（PLAN-022+ 无反馈则转上游回执/
  微件池）；基线 **v19 重锁**（store ws_warn 入 dump——非零重锁第六
  例）；probe_recent 双臂十案直证（缺档/往返/CJK/清空/复核+免索引）。
  **第二十切片 = 索引单趟合并性能批**（SD-2201，2026-09-28）：试用
  驱动阶段首个立项批（候选①试用反馈件反馈缺席按定文不立项，②顺延
  立项）——**纯内部性能优化，契约零变化/输出逐字节零漂移/基线零重
  锁**（零重锁第三例）：①back `tags_json` 单趟平行集聚合（O(T×P)
  双遍 `page_tag_set` 磁盘重读 → P×1 趟——150 页 tags_index
  2.8-3.6s → **246ms**）+ ②front `orphan_rows_of` 守卫前置+平面化
  （无条件 O(P²×L̄) 入度全扫 → 平面表 C×L；入口弧同 exe A/B
  −0.93s，bench 口径 8.2s → 3.4s——残余 2.5s = 非目标面[双取形/
  派生族/仪表] watch 批供料记账）+ ③boot tags walk 大头随之消除
  （boot-ready 5.3-6.2s → 2.64s）。前后采逐字节门 + probe_tags 双臂
  + merged 矩阵 16/16（v19 零漂移）全量承载。
  **第二十一切片 = watch 批读面/取面收口**（SD-2301，2026-09-28，
  部分交付）：PLAN-022 复审 F-1 裁定 unblock 路由批——**纯内部性能
  优化，契约零变化/输出逐字节零漂移/基线零重锁**（零重锁第四例）：
  ①back 单读两剖（`body_of` 共享口 + `links_json`/`search_json`/
  `page_tag_set` 三处每页磁盘读 2→1——平行 bodies 表 022 同款形态；
  前后采三面双语料逐字节门全等）+ ②front `wanted_rows_of` 平面计
  数（O(D×P×L̄) → O(D×L)——022 orphan 平面化同构；行集/行序/label
  零变化）+ ③dbg 口径孤页门重推 **PASS**（弧合计 891/841ms ≤2.0s
  ——F-1 兑现；bench ⑨ 降记录面）+ ④boot-ready 2455ms（在册
  2640 带内改善）；⑤双取形消除**挂账**（实现 vm 轨全绿后 vue 轨
  e2e 确定性触发 dev-stack 树响应滞留竞态——D-39 立案回退，待裁
  处）+ fs 监听半维持上游供料（native catalog 一手源无 watch/notify）。
  **第二十二切片 = mtime 键控缓存专项探针批**（SD-2401，2026-09-29，
  no-go 关账）：PLAN-023 §10.2 挂账 unlock 兑现（专项立项即解锁动
  作）——有界调查批，**契约零变化，repo src 零 diff**：四面探针定
  谳（probe_mtime.mjs 入库双臂 + .runtime 原型件——fs.mtime 可调
  epoch 秒/同秒写读边缘 same-sec-yes[秒粒度陈旧窗直证]/模块级态
  本仓首例[平行三表跨调用+跨请求持久+驱逐重赋值]/150 页驻留健康
  零损坏签名）三风险全过，但**收益面实测否定**（分量分账：read
  占比 4%[11ms/全弧]、主导面=跨页解析装配 90% 非逐页可缓存、原型
  热态 361-389ms ≥ 未缓存 271-278ms、热态 ≤170ms 门结构性不可达）
  → **缓存不落地，fs 监听半本仓通道经济性关账终账**（watch 批剩
  余面终账：残余 = 双取形 D-39 + 监听半上游供料两件；判定表/分账
  内嵌 plans/024 §8.1）。
  **第二十三切片 = 目录合并三择与 tab 重映射批**（SD-2501，
  2026-09-29，功能切片）：019 §10.2 r3 口兑现 + §9 F-R19-1 low 闭
  账（微件池顺延批）——back `move_dir` 四参契约（`strategy` both/
  skip/overwrite 白名单 fail-closed 前置）+ **冲突三择零数据丢失三
  通道**（both = 后缀保双份 v1 原样 / skip = 靶保 + 源冲突档改道
  .trash 可回滚 / overwrite = 靶旧档改道 .trash + 源落位）+ **moves
  映射返回形**（JSON `{dir, moves}`——每迁移档恰一对完整性不变式，
  overwrite 双对；拒 "" 哨兵零变化）+ front 三择弹层（三钮分立——
  D-36① 规避形态）+ **映射驱动 tab/recents 重映射**（弃旧树
  paths_under 派生+rest 拼接——F-R19-1 误映射源结构性消除；冲突档
  tab 恒显真实新位内容[后缀档/.trash 位]，.trash 落位可看可编辑保
  存落回原位）+ vue 轨手工解包通道（D-20⑤ identifier 恒等实勘 +
  变更型调用双取不可行——split/rejoin 双轨同构）；基线 v20 计划内
  重锁第七例（dirmerge_strategy 入 dump + 三钮闭态渲染）。
  **第二十四切片 = 上游回执复测批**（SD-2601，2026-09-29，纯回执
  验证——src 零 diff）：PLAN-705/706 交付簇（vm http 生命周期重做
  +706 UI 层大宗）晚于本地双 exe（09-28 15:02/15:17）——载体重建
  批（`-p auto` 双载体：release 09-29 21:19/debug 21:26）+ 四回执
  复测。**冒烟败形 blocked 出口**（plans/026 §5.2 条款非静默）：
  新载体 merged 臂**脏标/确认弹层交互面确定性断裂 ×4**（debug=
  标脏弧进程死亡 ×2 同点/release=脏关弹层栈积 ×2 同点[双叠「有未
  保存的修改」确认弹层滞留]——A/B 锚=旧 exe 同矩阵 09-29 19:42
  全绿在库；基线 v20 双载体 PASS=断裂居交互语义面非 dump 结构面
  ——706 aura_view_builder/vm_bridge UI 输入层最邻域候选）——
  r1 交裁（待家族修复窗重入 or 断裂实录供料另立）。**已交付回执
  面**：D-35② 复测负结果维持（新载体 N=500 整数 322 形态变体——
  019 整数 500 同族，P≤200 口径不变）+ D-19 负结果双确认（byte-
  as-char 源码定谳 + 四案复跑）+ D-21 负出口形态实录（进程死亡 ×2
  矩阵面 + e2e 窗 HTTP 签名零复现 + popover v11③ 族 1 例重跑即绿
  ——留观维持）+ 盘点三件维持候选（checkbox/menubar memo/
  autoui_state——705/706 delta 零触）+ build ✓built 20.23s（新
  gen 面全链绿——706 生成器变更对 auto-jade 语料零破坏直证）。
  **重入收口（2026-09-30，家族 706 rev2 修复落 master 后）**：
  家族 bisect 定谳=**plan047 T-06 computed 信号网裸 Value 无 RC 堆
  身份 UAF**（三面同根因——debug panic/release 弹层滞留/probe_
  mtime 挂起；双守卫修复落 tip 9fbf4ebd5）→ 双载体重建重入**全
  绿**：**merged 16/16 ALL GREEN 修复直证**（[7 tab]/[10b] 全过+
  基线 v20 零漂移）+ e2e ×3 全绿 + gate merged 段过→split 短路
  既定形 + probe 双电池（debug 14 绿/release 13 绿+receipt_d19 三
  确认）+ **D-21 正出口**（HTTP 面签名全窗零复现——处置升级
  receipt 在册）+ F-R17-1 **第十例续记**（split boot FAIL v23..
  v27 同形 ×2——706r2 未触 split boot 域=独立缺陷域证实）+ D-35②
  双窗 CORRUPT 同形（P≤200 维持加强）+ **D-41 新行**（probe_mtime
  release 独立缺陷——家族证 old-carrier 同挂）。
  **第二十五切片 = 双取形消除重推批**（SD-2701，2026-09-30，纯内
  部性能优化重推——**回退出口形**）：023 §10.6 ①「后批重推」兑现
  批（重推条件③证据链：705 backend 重做+D-21 receipt+split 域分
  离）——023 §5.3 留存设计原样执行（LinksRefreshOf :2363 单取
  json.parse(lj)——fetch 2→1+D-20⑤ workaround 退役注记）。**执行
  窗 D-39 签名族 2/2 复现**（:820 `.first()` 落编辑器 wikilink 被
  block-boundary 拦截→240s 超时——023 败形逐字同形）+ trace 复采
  同毫秒窗再现（tree 与 tags_index 同毫秒完成 46.456s+弧内
  link_index 恰 1 调+~234s 零再取）→ **app.at 单点还原**（src 零
  diff——还原零漂移直证）+ A/B 对拍**单取形 2/2 败 vs 双取形 2/2
  绿**——023 四象限定谳在 705+706r2 载体再证：**「705 后竞态续
  在」**。D-39 三选落回**①维持**（双取形在册；D-20⑤ 退役挂起；③
  上游供料证据链加强）；②e2e 基建授权面零触碰（spec :821/proxy 全
  程零 diff）。判绿面：merged 矩阵 22 PASS（基线 v20 零漂移）+
  probe 双电池 + build ✓built 18.54s + e2e 还原后 2/2 绿；split 臂
  本窗 F-24-2 族内漂移形（F-R17-1 第十一窗观察——独立缺陷域维
  持）。
  **第二十六切片 = CJK HTTP 面 POST 化适配批**（SD-2801，2026-09-30
  ，里程碑收口件）：用户里程碑测距问询立项（现存最大产品级缺口 =
  CJK 开档 vue 轨——「HTTP 通道打开 CJK 档全败」对中文个人 wiki
  目标用户是核心弧）——**repo 侧 POST 化适配**（不待上游 url_decode
  修复，SD-401 先例原样复刻）：三契约 `read_wiki`/`exists`/
  `page_meta` GET→POST（传输面注解单点，back 逻辑零变化/wsys.at 零
  diff）+ **GET 端点下线**（receipt g⑤ 404 直证）+ regen 客户端自
  动翻转（gen 源检 POST body ×3+query 残留零）。**D-19 repo 侧收
  口**：receipt 翻绿直证（g① exists CJK→1/g② read_wiki CJK 语料
  锚——015/026 三窗负结果转正）+ probe 全族 15 件 fresh + trash b
  族双臂/dir_ops p⑩ 翻绿 + **矩阵 CJK 导航子步双臂化**（八面——
  tab 序两臂同构）+ **e2e 15 cjk 新弧**（树行点击开档/属性预填/
  保存往返——vue 轨首个 CJK 开档全弧）。判绿：merged 16/16（基线
  v20 零漂移）+ e2e 1.2m 全绿含新弧 + build ✓built 10.97s；split
  臂 boot FAIL ×2 主导形在册（分段判绿——判别链三件在录）。上游
  url_decode 供料候选**转纵深备援**（GET 缺口降为 tree/link_index/
  tags_index 子树 CJK 形态纵深面——front 恒空根零消费）。里程碑提
  案（v0.1.0「试用就绪」判据三收口件+可带病注记面）**交裁——
  release 批另立**（plans/028 §4.3）。
  **第二十七切片 = v0.1.0 release 就绪批**（SD-2901，2026-09-30，
  纯 docs+验证——src 零 diff）：里程碑轨道首批——**RELEASE.md 落位**
  （[RELEASE.md](RELEASE.md) 五节：v0.1.0 判据三收口件定文化[028
  §4.3 提案——①CJK 开档✅/②真实试用 ≥1 轮**待用户**/③release 批
  receipt]+交付形态双形[merged 单命令/vue 集成单命令 `auto run -r vue
  --server vm`——dist 独立 serve 缺口注记：vite 5.4.21 preview 不代理
  /api 实测 404]+试用指南[AUTO_JADE_WORKSPACE 指向真实 wiki+核心弧
  walkthrough——指南命令 T-03 逐条实走直证「指南即验证」]+已知限制
  五件注记面+001..028 切片摘要）+ **全量回归门六面 fresh receipt**
  （merged 22 PASS 基线 v20 零漂移[新载体 debug 16:01 v0.4.2-2311
  实跑]/split 臂 boot FAIL 主导形分段判绿[第十三窗观察]/e2e 1.2m
  首跑绿含 15 cjk/build ✓built 15.81s/probe 15 件[14 fresh 绿+
  probe_dir_ops 非阻断红 triage——9362 临时源端口碰撞环境项，D-31④
  族]/bench150 四点带内）+ **tag 预案**（annotated tag 命令+message
  草案+前置三件清单——**tag 不打**，状态 tag-ready 待用户试用确认，
  git tag 保持 0）+ 仪表盘首个 milestone 状态行（下方）。
  **第二十八切片 = 安全手动重载批**（SD-3001，2026-09-30，
  路线图 R-01 首批——功能片）：**F5/菜单/工具栏三入口统一确认流**
  （脏档先确认「重载会放弃此文档未保存的修改」，取消不变、明确放弃
  才读盘；干净直入；未命名提示不读空路径；缺档/读取异常/迟到结果
  不清用户正文——editor-safety 语义首件 [specs/editor-safety.md](specs/editor-safety.md)
  SD-01..03）+ F5 移 bind 层（编辑器焦点内可达+preventDefault）+ 
  nonce 重挂载提交形（D-43 回声污染防御）。验证：e2e 
  reload-safety 九段全弧 + vm_matrix R 组六弧 + 基线 v21 计划内重锁
  第八例 + merged 17/17 + e2e 2/2（[plans/030](plans/030-safe-manual-reload.md)）。
  **第八切片 = 别名解析 + 提及转链接**（SD-1001，
  2026-09-23）：链接域二期——frontmatter `aliases:` block-list 只读解析（`page_fm_list`，解析序 stem 精确首现优先 → alias 精确首现，消费面 exists/target_path/反链/出链/wanted 全面对齐，检索/提及/改名不入面）+ `linkify_page` POST 契约（明区改写、frontmatter 逐字节保留、计数返回）+ 提及行「转为链接」钮（串联自派生刷新消除 vue 轨并发 fetch 竞态）+ F-R9-4 删除流提及刷新收口；图谱 tab 顺位后移——vm 轨组
  件面依赖上游），本仓零依赖其代码。
- 编辑器内核 = `@autodown/engine`（auto-down，AutoUI 外部官方组件）：
  vue 轨 npm link 消费；vm 轨经 auto-lang `autodown_editor` 官方件位。

## 栈

| 面 | 形态 |
| --- | --- |
| 单源 | AutoUI widget/store DSL（`.at`；038/449 store 形态、013 组件纪律） |
| av 轨（原生） | `auto run -r av`（ACE/AV 桌面，merged Rust 后端） |
| vue 轨 | `auto run -r vue`（Vite dev + 生成 Rust axum 后端） |
| vue 轨 | `auto build -r vue`（生成 Vue3+Vite 工程） |
| deps | bps = auto-lang blueprints（filetree）；themes = vendor/themes 固定快照；auto-down 引擎包（Vue 轨） |
| 后端 | 自有 `src/back`（Auto 写：api.at 契约 + wsys.at 实现；`api: "rust"`：AV 轨 merged=进程内直调，Vue 轨/后端独立 serve=生成 Rust axum HTTP——PLAN-001 换基，PLAN-041 起旧 VM 入口退役） |

## 运行矩阵

前置：`auto.exe` 在 PATH 或 `AUTO_EXE` env（须含上游 669 `#[api]` 实参
装配修复 + 671 vue 生成器缺口批——补件链退役面；**≥ v0.4.2-2125 构建**
[PLAN-699 Axum/Hyper HTTP 传输 + PLAN-413 code_editor 事件族在册——
本仓 PLAN-015 复验版 g63e14b045]）；**2026-09-25 家族重建窗注记**：
auto-lang 双 exe 中间态（debug 全量 vue gen 自旋 / 新 release deps
select prop schema drift + vm 矩阵不稳）——分段路由判绿口径见
parity-ledger D-21 v20（build 段 `SCHEMA_DRIFT_GENERATE_AT=1` 生成
通道）；`pnpm install`（仓根，playwright）。
工作区根：`AUTO_JADE_WORKSPACE` env（缺席 = AUTO_PROJECT_DIR = 工程目录）。

```sh
# —— 原生 AV 轨（ACE/AV 桌面，进程内生成 Rust 后端）——
AUTO_JADE_WORKSPACE=<工作区> auto run -r av

# —— Vue 轨（Vite dev + 生成 Rust axum 后端）——
AUTO_JADE_WORKSPACE=<工作区> auto run -r vue

# —— 后端独立 serve（不开窗——vue dev / 联调用）——
node scripts/serve-back.mjs [--port 8211]     # auto-ui-tool serve-back（a2r Rust 后端）+ 隔离 fixture + ws_root belt

# —— Vue 生成/构建一键（裸 strict 生成 + 补件 + install + build）——
pnpm build                          # = node scripts/regen-vue.mjs（补件链已随 671/646 退役）

# —— 一键启动（复制样例工作区到隔离目录）——
node scripts/start-editor.mjs --track av
node scripts/start-editor.mjs --track vue

# —— 门（历史全量入口；PLAN-041 起按计划定向测试见 scripts/editor-check.mjs）——
node scripts/gate.mjs

# —— 测量套件（L0 代理：启动分解/首开冷热/换档/大文档/内存；SD-205）——
node tools/bench/bench.mjs check               # 依赖自检 + 环境指纹（工具链 ≥1652）
node tools/bench/bench.mjs proxy [--runs N]    # 测量 → results/<ts>.jsonl
node tools/bench/bench.mjs assert              # 存量 measurements × budgets 重评

# —— 单门 ——
node tests/vm_matrix.mjs            # 双臂（merged+split）检查单 + 基线 v19 零漂移
pnpm test:e2e                       # vue 检查单（同一检查单；serve-back 后端）
```

## Tests（判绿口径，SD-204；SD-304/403 扩定；SD-503 再扩定；SD-603 再扩定；SD-703 再扩定；SD-803 再扩定；SD-903 再扩定；SD-1003 再扩定；SD-1103 再扩定；SD-1203 再扩定；SD-1303 再扩定；SD-1403 再扩定；SD-1503 再扩定；SD-1603 再扩定；SD-1703 再扩定；SD-1803 再扩定；SD-1903 再扩定；SD-2003 再扩定；SD-2103 再扩定；SD-2202 再扩定——PLAN-022 零扩单零子步：纯内部性能片既有断言域全量承载 + 前后采逐字节门 + bench150 重放对拍门；SD-2302 再扩定——PLAN-023 续零扩单零子步：读面/取面收口纯内部性能片第三例 + 前后采逐字节门扩三面×双语料 + dbg 口径孤页门重推门[≤2.0s 过]；SD-2402 再扩定——PLAN-024 有界调查批（探针定谳 no-go 关账）：probe_mtime.mjs 新增入库（契约语义双臂五案，probe 族 14→15 件）+ repo src 零 diff——矩阵/e2e 断言域零扩，基线 v19 零漂移续[零重锁第五例]；SD-2503 再扩定——PLAN-025 功能切片（合并三择批）：probe_dir_ops 三择案组扩（s①..s⑩ 双臂——skip/overwrite 零数据丢失/卫正交/fail-closed/CJK/trash_restore 回滚弧/moves 完整性，既有 m①..mb⑨ 全案四参化零漂移 + 双臂 raw 字节等值升级；probe 族件数 15 维持——扩案居既有件）+ vm_matrix 13 file 组 dir4 三择钮面/dir5 tab 重映射弧扩 + e2e dir4/dir5 同单 + **基线 v20 计划内重锁第七例**（dirmerge_strategy 入 dump——store 新字段面 + 三钮闭态渲染 id 序列）+ merged 16/16 ALL GREEN + e2e 全绿含新弧 + build ✓built；SD-2602 再扩定——PLAN-026 回执复测批（**blocked 出口**）：零扩单零新件（既有验证链复跑 + .runtime 一次性件——024 no-go 支路同判）；载体健康冒烟门注记（probe_sb 双载体绿/probe 15 件 fresh 双臂[debug 14 绿+receipt_d19 负结果在册一致；release 13 绿+probe_mtime 挂起 ×2=第三断裂面]/merged 矩阵[本窗 blocked——新载体脏标/弹层交互面断裂 ×4，A/B 锚旧 exe 全绿在库]/build ✓built 20.23s[release 路由+SCHEMA_DRIFT_GENERATE_AT=1 随窗路由]——**基线 v20 双载体 PASS 零漂移续**[采点先于断裂弧]；重入收口 2026-09-30：冒烟门四腿全绿[merged 16/16 ALL GREEN 修复直证+probe_sb 双载体+probe 双电池 debug 14 绿/release 13 绿+receipt_d19 三确认+build ✓built 18.63s——基线 v20 新载体零重锁]）；SD-2702 再扩定——PLAN-027 重推批（**回退出口**）：零扩单零新件（单取形重推→D-39 签名 2/2 复现→app.at 还原——**e2e ×6 轮 A/B 执行实录**[单取形 2/2 败@:820/:821 域+双取形 2/2 绿+D-21 族瞬态 3 例重跑即绿] + gen 源检两形在录[单取 :649 JSON.parse(lj)→还原后双取 :647+:649] + 基线 v20 零重锁续例[merged 22 PASS——src 零 diff 强形] + probe 双电池[debug 15 路由/release 14 路由 mtime skip——D-41 纪律] + build ✓built 18.54s[SCHEMA_DRIFT_GENERATE_AT=1]）；SD-2802 再扩定——PLAN-028 CJK POST 化适配批（里程碑收口件）：probe_receipt_d19 翻新形五案（**POST CJK 翻绿直证 g①/g②——015/026 三窗负结果转正** + ASCII 回归 g③/g④ + **GET 下线负证 g⑤ 404**——probe 族 15 件 fresh 全绿）+ probe_trash b 族 split 三案 skip 解除（exists POST 形全案双臂）+ probe_dir_ops p⑩ 随校翻绿（CJK exists POST→1）+ vm_matrix CJK 导航子步双臂化（link 面板行/10c 播种/tags 展开/meta 属性目标/find 拾取/file 新页导航/删除预览/激活落点/tab 重开——tab 序两臂同构[HW,index,CAP,首页,…]）+ e2e **15 cjk 新弧**（树行点击开档 read_wiki POST 语料锚+属性预填 page_meta POST 已知答案+保存往返 write_wiki POST frontmatter 存续——vue 轨此前 D-19 回避口径结构性不可测弧首测，e2e 全绿 1.2m）+ **基线 v20 零重锁续例**（零 store 字段面——契约注解翻转不触 store/dump 域）+ build ✓built 10.97s[SCHEMA_DRIFT_GENERATE_AT=1；regen 窗 16.88s]）；SD-2902 再扩定——PLAN-029 release 就绪批（第二十七切片——**零扩单零新件**，026/027 docs+验证形同判）：回归门六面复跑 receipt（merged 22 PASS 基线 v20 零漂移[新载体 debug 16:01 v0.4.2-2311 实跑]/split 臂 F-24-2 主导形分段判绿[第十三窗]/e2e 全量 1.2m 首跑绿含 15 cjk/build ✓built 15.81s[SCHEMA_DRIFT_GENERATE_AT=1]/probe 15 件 fresh[14 绿+probe_dir_ops 9362 临时源端口碰撞环境项 triage——D-31④ 族]/bench150 四点带内[tags 233ms ≤1.5s 门续]）+ dist ✓built@tip 现势（assert-dist-fresh 通道随 build 链）+ 双形冒烟指南命令实走（merged r4 全绿/vue 集成单命令形 r2 全绿——「指南即验证」）+ **基线 v20 零重锁续例**（src 零 diff 强形））；SD-3002 再扩定——PLAN-030 安全手动重载批（第二十八切片——**功能批扩单**）：vm_matrix **R 组六弧**（确认开未读盘/取消全保/放弃落盘/干净直入/缺档保文+按 tab 正文复原/untitled 提示——弹层钮区域锚消歧）+ **e2e/reload-safety.spec.ts 新件**（九段全弧：立即输入后 F5/取消/工具栏+菜单/放弃对账/干净直入/untitled/合法空文/缺档/迟到拦截——read_wiki 拦截臂承载迟到门；专属 ReloadSafe.ad 隔离 matrix 删除弧线）+ rename 组①脏档复原弧随新语义适配（确认+放弃——vm_matrix/matrix.spec 两处）+ **基线 v20→v21 计划内重锁第八例**（reload_* 五字段入 dump + 重载确认弹层 vnode 扩——store 新字段面）+ merged 17/17 ALL GREEN + pnpm test:e2e 2/2 + build ✓built 8.24s + split 臂 F-24-2 第十四窗分段判绿（stash A/B 对照基线 src 同形）+ 复审全链重放（review-ac06 探针切页/关档条款 live 补证）

检查单（PLAN-002 T-01 扩定 + PLAN-003 T-04 link 扩单 + PLAN-004 T-04
find 扩单 + PLAN-005 T-04 create 扩单 + PLAN-006 T-04 rename 扩单 +
PLAN-007 T-04 file 扩单 + PLAN-008 T-04 meta 扩单 + PLAN-009 T-04 mentions 扩单 +
PLAN-010 T-04 alias/linkify 扩单 + PLAN-011 T-04 meta 属性扩单 + PLAN-012
T-04 目录面/alias 检索扩单 + PLAN-013 T-04 显示名扩单 + PLAN-014 T-04
面板行名化/目录二期扩单 + PLAN-015 T-05 daily/updated_at 扩单 + PLAN-016 T-04 trash 模式/改道恢复扩单 + PLAN-017 T-04 四级解析/词边界/case-only 弧线扩单 + PLAN-018 T-04 目录移动/depth 8 扩单 + PLAN-019 T-04 目录合并/trash 增强扩单 + PLAN-020 T-04 orphans/recents 扩单 + PLAN-021 T-03 持久化/防线扩单）：
`boot / tree / open / edit / save / reload` 六检查 + **tab / editops /
quit** 扩单三组 + **link / link-empty**（链接索引已知答案 + 反链面板双轨
可用 + 空态——CJK 路径导航子步仅 vm merged 臂，D-19）+ **create**（建页
弧线子步 10c：悬空行点击 → 确认弹层 → 取消零落盘 → 创建 → 落盘/链接
翻转/树新行/行翻转——CJK 开档播种子步仅 vm merged 臂[D-19 同款口径]；
e2e 弧线 = ASCII 悬空源档测试内造零语料改动）+ **find**（查找面板双模
式：快开[files]——input 锚/空 q 全量 5 行/过滤 Pro→Projects 独行/CJK
文件名定理→CAP 独行/拾取即关；全文检索[text]——未运行提示/CJK 查询
「任务列表」**POST 双臂**[D-19 面无]/行导航面板保持开/运行后空态；CJK
文件名拾取导航子步仅 vm merged 臂——D-19 同款口径；**alias 检索子步
[PLAN-012]：内造 alias 档 → 搜「检别名」→ AliasTgt.ad 命中行 → 拾取开
档双臂——title=stem 口径 = `tests/probe_dir_move.mjs` 直证面**；**PLAN-020 ⑧⑨**：空 q 断言修订[005「全量 5 行」→ recents 替换面——累积位态「最近」段；首跑无记录全量面 = T-02 冒烟一次性件承载]+⑧ orphans 第五模式[无 input 负向面+fs 造纯孤页档入列→行点击开档→造链清孤→悬空出链计入出链度——resolved 面直证]+⑨ recents 弧线[清 q→「最近」段→3 开逆序→拾取即关→去重置顶→容量截断 RecCap×12→10 行]**；**PLAN-021 ⑩**：快开子步断言修订[020「空 q 零记录全量」→「最近」段跨会话载入——重载后 recents 自 .auto-jade/recents.txt 恢复，会话域复位语义随持久化退役]+⑩ 持久化逐行验[⑨ 终态 RecCap12..RecCap3 ↔ 磁盘逐行]+⑤ reload 跨会话真弧[「最近」段逐行恢复+拾取开档位态复原]+防线案 201 页[StatusBar 警示行显隐——知情纯显示面+清料零警示回归]**；vm 臂尾 ⑩b/⑩c = 进程重启载入真弧+201 页 store 态断言[组件子树快照不可见对位]**）+ **rename**（重命
名七子步：入口禁用态[untitled+脏档——handler 守卫，D-24③]/弹层锚[预填
stem + 影响面预览 N 页 M 处]/取消零落盘/改名弧线[active 投影 + tab 更新
+ 磁盘改名 + 双页源文改写]/跨页改写可见[出链行新 stem + 点击导航新档 +
树新行]/case-only 弧线[PLAN-017 裁决翻转：Project X → project x **成功**——casing 翻转 readdir 实名 + 回翻双向 + 无 --cftmp- 残留——006「case-only 拒」子步随 SD-1701 改弧线]/状态复原——素材
Projects.ad ASCII 双臂[D-19 面无]；CJK 改名/自链/锚透传/清洗/冲突/
缺失案 = `tests/probe_rename.mjs` 八案双臂直证覆盖）+ **file**（树
文件管理八子步[PLAN-007]：新建 index[根落位——ASCII 双臂，模板逐字
节]/同名幂等[tab 不变 + 磁盘不变]/取消零落盘/CJK 新页[merged 导航 +
split 磁盘断言——D-19 口径]/删除预览 + 取消[「3 处入链将变为悬空」
已知答案——index/Tasks/Hello World 出链计数；tab 警示行两臂分叉
merged「1 个将关闭」/split「无打开标签页」]/删除弧线[磁盘消失 +
ft_sel 清空 + 激活邻档两臂异位——merged=同位保持→首页/split=active
不变[D-19 开档面]，RemoveAt 修正两形态互补]/悬空翻转[开 index 出链
行 CAP 定理（悬空）——PLAN-003 已知答案反向]/未选中 no-op——删除
素材 CAP 定理；e2e file 段 = 9 quit 后段内最后[vue 垫片 no-op 无进
程约束 + 删除素材 Hello World.ad 保 quit 三验面]，删除弧线走
Hello World.ad[ASCII 入链/出链面安全]；CJK 案 + no-op 案 vm 专属口
径；删除 back 面 CJK/幂等/三拒案 = `tests/probe_delete.mjs` 九案双
臂直证覆盖；**目录面四子步[PLAN-012]：⊕ 新建目录[树新行+磁盘在]/
移动弧线[弹层预填=源档现目录本地派生 + tab 题全量 + 字节整迁 +
**面板快照/links_json 定向 diff 零扰动**——移动 stem 不变零改写三联
语义固化]/取消零落盘/冲突拒弹层留置——目录面八案 + 检索 alias 三案
= `tests/probe_dir_move.mjs` 双臂直证覆盖；vm 素材 ASCII 双臂 + e2e
CJK 目录名（收件箱——POST 双臂面）+ placeholder 动态绑定首证**）+
**显示名四面跨组子步[PLAN-013]**：树行/tab/快开/检索行显示名覆盖[有
title 显 title、无 title 显 stem——back dtitle 缺省=stem 装配定值]；
meta 组 **title 弧线四断言**[预填 title 位首/改写磁盘 title 行受控
diff 仅 title 行+树行显示即时刷新/清空删键回 stem 显示/双臂目标页异
位 merged=CAP 定理/split=Tasks]；12 rename 组 **改名显示不变语义面**
[Project X stale title 'Projects'——SD-1301 联动定文固化]；dtitle 增
量面 + 两域边界并证[dtitle=首页 在册而 [[首页]] 仍悬空] =
`tests/probe_alias_linkify.mjs` ⑪ 案组直证；probe_page_meta title 面
五案[011 十案全量回归承载契约扩不破旧]）+ **面板行名化/目录二期
[PLAN-014]**：link 组 **反链三源显示名断言**[首页/CAP 定理/Tasks——
面板区锚族；无 title 源档 stem 形态——10m/alias/F-R9-4 行；出链/
wanted 恒链接文本非退化并证——12⑤ 'Project X' 非 'Projects'+14⑤
wanted label]；file 组 **目录二期三子步**[重命名目录弧线[双 input 弹
层/预览「将移动 1 个 .ad 页（链接零改写）」/tab 全量路径变标题恒/
磁盘整迁/面板零变化/links_json 归一 diff——三联对照目录级]/取消零
落盘两形/删除目录弧线[强确认预览计数+悬空警示 → tab 全关计数-1+树
行消[explorer 区锚]+悬空翻转 Project X（悬空）——SD-701 目录级]；
键程 = menubar 共口先例；dir ops 双契约十三案 + 嵌套案 + 链接零扰动
归一 diff = `tests/probe_dir_ops.mjs` 双臂直证覆盖（probe C 定谳件
——remove_dir 族可调）] + **daily/updated_at [PLAN-015]**：check 5
**updated_at 维护断言**[已有键保存即更新值——当日形 yyyy-MM-ddTHH:mm:ss
正证 + title/status/summary 逐字节；受影响档盘点 = fixture 五档全带
updated_at 键，其余磁盘断言均 presence 形不受扰]；file 组 **⑰ 今日笔记
弧线**[工具栏/菜单共口 → 开档[active_title=yyyy_MM_dd + body # 当日]→
树新行[explorer 区锚]→ 磁盘 created_at/updated_at 双时间戳[当日动态
格式断言]→ 重入幂等[tab 数不变]；Date 原语 back 直证 + daily_note 四案
+ updated_at 四形态[Z 形归一/零引入/CRLF \r 继承/顶层级卫] =
`tests/probe_daily.mjs` 双臂十四案直证；**D-19 回执 = 负结果**[新传输
percent-decode 在册但 byte-as-char 不组 UTF-8——CJK 导航子步维持
「仅 merged 臂」注记，`tests/probe_receipt_d19.mjs` 四案实录]] + **meta**（标签面板 + wanted 模式八子步[PLAN-008]：
tags 面板开 7 tag 行[语料实勘全集——执行期校正：Hello World.ad 实
有 demo]/展开导航 ASCII 双臂 + CJK 仅 merged 臂[D-19]/Save 刷新外
造新行；wanted 模式入口无 input 行/无检索钮/取消零落盘/创建开档+
消缺+exists 翻转/空态闭环「（无悬空链接）」——vm 位态 = 10c 后[悬
空余量 页面名（1）+ 外造 Wanted Target（1）]、e2e 位态 = 13 后[两行
已知答案 Hello World（3）+ 页面名（1）——两轨素材异位既有口径]；
wanted back 面零增量纯派生，tags_index 契约六案 = `tests/probe_tags
.mjs` 双臂直证覆盖[含 CRLF 形态 + depth 传递]）+ **trash 模式/改道
恢复弧线子步 [PLAN-016]**：find 组 ⑥[＋新建 TrashMe→菜单删除[删除
弹层文案「将移入回收站」断言——AC-03 + 改道磁盘面 .trash/TrashMe
.ad]→文件→回收站[第四模式——Ctrl+Shift+T/menubar 共口]→清单行→
清空回收站→强确认弹层[M=1 派生+取消留置零落盘]→清空→空态闭环+
磁盘 .trash 消——双臂同跑]；file 组 ⑱[⑥ 删除弧线的 CAP 定理在
.trash→回收站模式→清单见条目→行恢复→空态+磁盘回+exists 翻转回
双向态[悬空自愈——SD-1601]→树行回→merged tab 重开[CJK 树行开档
D-19 口径 split 以 ft_sel/磁盘/links_json 承载]]；⑮ 入链已知答案
1→2[⑱ 恢复 CAP 连带——其 12 步改写 [[Project X]] 回归链接面——
014 双防线语义不变]）+ **trash 增强/目录合并子步 [PLAN-019]**：
find 组 ⑦[双条目清单→行点击预览[.trash 路径 tab 开 active_title=
.trash/TrashR1+树不可见——EXPLORER 区子树扫描]→保存落回 .trash
原位[磁盘标记直证——可编辑口径 SD-1901]→恢复全部[循环 restore→
清单空态+磁盘双档回根字节保真——建一删一双弧线]]；file 组 ㉓[
MgA→MgB 同名对 弹层双 input→预览行现文+「合并移动」钮显[探针 G
定谳双钮变体]→磁盘并入 靶原档逐字节不变+源档字节整迁+源目录消+
tab 全量+links_json 归一 diff/不合并拒径回归[「移动」钮→弹层留置
+磁盘零变化]——e2e 素材 API 前置 daily 前[⑰ 树新鲜度承载]交互
后置]；merge back 九案[含 F-R18-1 .trash 域卫双面直证闭账/冲突
后缀保双份/无冲突链接零扰动] = `tests/probe_dir_ops.mjs` 双臂
直证覆盖（mb①..mb⑨）+ **四级解析/词边界子步 [PLAN-017]**：link 组
10m ⑦[外造 CF Navigate.ad 含 `[[hello world]]` 小写变体链——③级
stem casefold 命中 → 反链段新行 → 行点击开档 → 出链行 hello world
非悬空[SD-1401 恒 target 文本]→ 点击导航落 Hello World.ad +
links_json target_path 直证——ASCII 双臂]；⑧[外造 Mention D 三态体
Hello WorldX/xHello World/Hello World 并置 → 转为链接 → **磁盘逐字节
仅独立位包裹**[双侧邻接透传——词边界直证]+ D 行消[页级已链源排重]
——ASCII 双臂]；解析四级序七案/级间序两证/pristine 基线零漂移 =
`tests/probe_casefold.mjs` 双臂直证；case-only 两步迁移 + 变体改写
+ 全等拒 = `tests/probe_rename.mjs` ⑧/⑧b；词边界五案 = `tests/
probe_alias_linkify.mjs` ⑪..⑮——vm 矩阵与 vue
e2e 同单（断言域 = 结构/文本/磁盘字节，非像素）。

- **完成态 = RESULT 行出现且两臂全数通过**：vm 矩阵 `merged 16/16 +
  split 15/15`（merged 多一项基线检查；link/meta 组子步扩——mentions
  子步入 link 组、inline 子步入 meta 组，组数不变，子步不占检查位）
  + ALL GREEN 行；vue e2e 十五段
  日志齐 + passed。无 RESULT 行 = 工具链竞态早崩 → **重跑一次而非排查**
  （auto-edit F-RV6 同款口径）。
- N 定谳（2026-09-22 link 扩单首锁 ≥5 连跑分布）：vm 双臂 **6/7 连跑
  全绿**（12+11 检查逐跑全过；1 次无 RESULT 行早崩，重跑即绿——F-R1
  同类口径）；vue e2e **5/5 连跑全绿**（注：紧邻 `pnpm build` 的同负载
  窗内竞态敏感——regen 后即跑属已知敏感窗，README 口径覆盖）。
  N = 全数，无失败集漂移。
- N 定谳（2026-09-22 find 扩单首锁，SD-403）：vm 双臂 **4/4 连跑全绿**
  （13+12 检查逐跑全过，零早崩零重试）；vue e2e **6/6 连跑全绿**
  （gate 内 1 + 复跑 1 + 留存连跑 4，14 PASS 行/跑；search_wiki POST
  200 实录）；D-21 负载窗零复现。N = 全数，无失败集漂移。
- N 定谳（2026-09-22 create 扩单首锁，SD-503）：vm 双臂 **4 连跑全绿**
  （v5 锁后 full run ×3 + gate 内 ×1，merged 13/13 + split 12/12 +
  基线 v5 零漂移逐跑）；vue e2e **6/6 连跑全绿**（gate 内 1 + 留存
  连跑 5，10c 建页弧线全过）；D-21 负载窗 **7 失败实录**（家族会话
  同机并行窗——write_wiki 保存点 400 丢参，重跑即绿，ledger v8 扩记）。
  N = 全数，无失败集漂移。
- N 定谳（2026-09-23 rename 扩单首锁，SD-603）：vm 双臂 **5 连跑全绿**
  （final×2 + gate 内 ×3，merged **14/14** + split **13/13** + 基线 v6
  零漂移逐跑；无-RESULT 早崩 2 次如实记——split 臂 check-2 树行超时
  [state=ready 而 ft_nodes 空，独占重跑即绿，D-21 v9 新形态]）；vue
  e2e 断言修正后 **24 跑 13 绿**（11 失败全数 D-21 签名[400 丢参 ×9 +
  ECONNRESET ×2，check-5/quit 保存点]，重跑即绿，最长连绿 4；隔离
  serve-back 连发 write_wiki **50/50** 实证 = 400 仅 vite 代理 e2e
  语境突发簇——D-21 v9 扩记）；gate **第 3 跑 ALL GREEN**（前 2 跑
  e2e 段 D-21 失败如实记）。rename 组零失败漂移。
- N 定谳（2026-09-23 file 扩单首锁，SD-703）：vm 双臂 **4 连跑全绿**
  （merged 15/15 + split 14/14 + 基线 v7 零漂移逐跑——v7 锁后连跑
  ×3 + gate 内 ×1）；vue e2e 绿（gate 内 + 复跑；T-03 窗 check-10
  面板行断言 1 败 + T-04 窗 save 磁盘标记失败点漂移 1 轮 + HTTP 400
  瞬时 pageerror 1 例全数 D-21 签名重跑即绿，ledger v10 扩记）；
  **gate ALL GREEN 一次通过**。file 组零失败漂移。
- N 定谳（2026-09-23 meta 扩单首锁，SD-803）：vm 双臂矩阵 **3 轮连跑
  全绿**（merged **16/16** + split **15/15** + 基线 v8 零漂移逐跑
  ——v8 锁后独立跑 ≥4 + gate 内矩阵段 7 连绿；执行窗 1 次进程死亡
  [meta 组轮询 ECONNREFUSED] + 1 次 check-10 面板行渲染窗瞬态
  [bl_rows 在态快照滞后] + split 臂 menubar popover 内容窗瞬态 2 次
  [T-01 回归窗]，全数重跑即绿，ledger v11 扩记）；vue e2e **窗口
  23 跑 8 绿**（PLAN-006 同款如实记：失败全数 **check-5 保存点 D-21
  签名**[400 missing param `path` api-err-body 两次实锤——POST 先于
  刷新 GETs 非新增 fetch 所致]，重跑即绿，最长连绿 3；meta 段自身
  每轮达即 PASS）；**gate 第 8 跑 ALL GREEN**（前 7 跑败点如实记：
  e2e 段 D-21 ×6 + 矩阵段瞬态 ×1）。meta 组零失败漂移。
- N 定谳（2026-09-23 PLAN-009 T-04，SD-903）：vm 双臂 **ALL GREEN ×2
  连续**（判绿跑 merged **16/16** + split **15/15** + 基线 v9 零漂移
  逐跑——前置窗 3 形态[popover 内容窗/check-10 行渲染窗/tags 7 行
  渲染窗]全数 D-21 签名重跑即绿，ledger v12 扩记）+ e2e **5 连绿**
  （25-42s/跑；前序两轮 5/5 败为子步实勘期真 bug 迭代——vue 排重
  竞态[D-26②]与 e2e 收口态复原两案，修复后 5/5 绿，非 D-21 签名）
  + **gate 首跑 ALL GREEN**；mentions 子步入 link 组、inline 子步入
  meta 组——组数不变 16/15，子步不占检查位。
- N 定谳（2026-09-23 PLAN-010 T-04，SD-1003）：vm 双臂 **ALL GREEN**
  （判绿跑 merged **16/16** + split **15/15** + 基线 v9 零漂移逐跑——snapshot
  146 -> 149 节点因上游 auto-lang PLAN-089 `7183ca386` MouseArea 展开所致，
  store 状态段 100% 逐字节零模型漂移重锁）+ e2e **15 段全绿**（linkify 提及
  转链 + alias 别名解析双子步全通；D-21 write_wiki 400 丢参重跑即绿）+
  **gate ALL GREEN**；linkify 子步与 alias 子步均入 link 组——组数保持 16/15，
  子步不占检查位。
- N 定谳（2026-09-24 PLAN-012 T-04，SD-1203）：vm 双臂 **ALL GREEN ×多轮**
  （判绿跑 merged **16/16** + split **15/15** + 基线 **v11** 零漂移逐跑
  ——v11 锁后独立连跑 ×2 零漂移确认 + gate 内 ×2；file 组目录面四子步 +
  find 组 alias 子步全通——移动零扰动三联语义断言[面板快照逐字节 +
  links_json 定向 diff 归一]固化在案）+ e2e **11 跑 3 绿**（败点全数
  D-21 签名——quit/check-5 保存点 400 missing param `path` + serve-back
  ECONNRESET/HTTP 500 死亡形态；**连跑簇内 7 连中实录**[冷却 90s 后仍中
  1 例]——与本窗口家族负载正相关，清卫前置[僵尸 auto.exe 清杀]后孤立
  跑即绿 ×3；目录面/alias 子步自身零失败漂移）+ **gate 3 跑 ALL GREEN**
  （第 1 跑 e2e 保存点 D-21、第 2 跑 vue-build 负载窗 0xC0000409 家族、
  第 3 跑全过——败点如实记）；file/find 组子步扩——组数不变 16/15/十五段，
  子步不占检查位。
- N 定谳（2026-09-24 PLAN-013 T-04，SD-1303）：vm 双臂 **ALL GREEN ×多轮**
  （判绿跑 merged **16/16** + split **15/15** + 基线 **v12** 零漂移逐跑
  ——v12 锁后独立连跑多轮零漂移；显示名四面跨组子步 + meta title 弧线 +
  改名显示不变语义面全通——执行期校正两件在案[stem 显示口径=G1 落定/
  D-30 gen 参数名阴影]）+ e2e **窗口 6 跑**：前 3 败为本批真 bug 三件
  迭代[dtitle_of 参数名阴影→树空[D-30]/严格模式碰撞→面板区锚/弹层重开
  缺失]，修复后 3 败全数 **D-21 保存点 400 签名**[api-err-body 实锤；
  家族会话双进程 release+debug auto.exe 并行负载窗实勘]——e2e 判绿 +
  gate ALL GREEN **挂外部条件**[D-21 负载窗 + 工具链 schema drift：家族
  11:27 重建 auto-lang debug exe 新严格校验 deps/bps reference 档
  [D-27① 实锤，依赖面阻塞非本片代码]——重跑口径如实记，T-05 收口窗
  终验]；vm 矩阵判绿域内零失败漂移。
- N 定谳（2026-09-24 PLAN-014 T-04，SD-1403）：vm 双臂 **ALL GREEN
  一次通过**（判绿跑 merged **16/16** + split **15/15** + 基线 **v13**
  零漂移 2 跑——v13 锁后独立跑 + gate 内矩阵段；merged 首锁窗 15/15
  ×2 + 基线锁后 16/16 ×2；vm 首摇期测试锚校正三件如实记[同名钮标题
  锚/树展开态自适应/闭态 input value 投影 explorer 区锚——均测试面
  非产品 bug]）+ e2e **5 绿**（窗口 6 跑：首轮 ⑮ getByText 弹层标题
  断言 **strict 竞态** 1 败[标题/描述/预览三元素命中——heading 角色
  锚修复，**非产品 bug**——最小回放 + ⑭→⑮ 全弧线回放双 probe 证
  cancel 语义健康] + **vue 轨真 bug 一件实勘修复**[split_once 无
  ts_adapter 映射裸发射 TypeError——pageerror 实勘，rel_under 改整
  前缀 split 等价通道，ledger D-31]后连绿）+ **gate ALL GREEN 首锁
  一次通过** + probe 全族九件 fresh 绿（back 改后首跑——013 教训
  兑现）。file/link 组零失败漂移，组数不变 16/15/十五段。
- N 定谳（2026-09-25 PLAN-015 T-05，SD-1503）：vm 双臂 **ALL GREEN ×多轮**
  （判绿跑 merged **16/16** + split **15/15** + 基线 **v14** 零漂移逐跑
  ——v14 锁后独立跑 + gate 内矩阵段连过；check 5 updated_at 维护 +
  file 组 ⑰ 今日笔记弧线双臂全通）+ e2e **十五段全绿**（daily 弧线
  D-23② 渲染文断言口径执行期校正 1 轮——`# ` 标记符不落 DOM 非产品
  bug；**新传输[D-21 观测窗]负载实录：HTTP 丢参/进程死亡零复现**——
  e2e 全绿 2 轮 + gate 矩阵段连过 + probe 全族双臂；败点 = split menubar
  popover 内容窗 1 例[v11③ UI 渲染节拍家族签名，重跑即绿] + vue-build
  负载窗 gen-only exit 1 一例[0xC0000409 家族，独占重跑绿]）+ **gate
  3 跑 1 绿**（第 1 跑 vm 段败[输出过滤失当败点未留痕，非判绿跑]、
  第 2 跑 build 段 0xC0000409 家族、第 3 跑 ALL GREEN——如实记）+
  probe 全族十一件 fresh 绿（back 改后首跑——013 教训兑现）。file 组
  零失败漂移，组数不变 16/15/十五段。
- N 定谳（2026-09-25 PLAN-016 T-04，SD-1603）：vm 双臂 **ALL GREEN ×多轮**
  （判绿跑 merged **16/16** + split **15/15** + 基线 **v15** 零漂移逐跑
  ——v15 锁后独立跑 + gate 内矩阵段连过；find 组 ⑥ trash 模式子步 +
  file 组 ⑱ 改道/恢复弧线双臂全通；⑮ 入链已知答案 1→2 连带如实记）
  + e2e 十五段全绿（41.4s；trash 全弧+恢复弧自育素材 TrashSrc/TrashMe
  [14 已知答案域不复用 13 删除素材——执行期口径]；败点 = 子步实勘期
  真窗迭代[树行 stem 定位/多行恢复钮行域/同名收起 strict/tab 位态三
  还原——测试面非产品 bug]）+ **gate ALL GREEN**（vm 双臂 + build +
  e2e）+ probe 全族 11 件 fresh 绿 + D-19 回执负结果复现一致[g①=0/
  g② len=0——SD-1501 定谳面] + probe_rename 先在缺陷归一修复实录
  （b64794a 复现同败非本批引入——updated_at 维护键语义面）。file/find
  组零失败漂移，组数不变 16/15/十五段。
- N 定谳（2026-09-25 PLAN-017 T-04，SD-1703）：vm 双臂 **ALL GREEN ×多轮**
  （判绿跑 merged **16/16** + split **15/15** + 基线 **v15** 零漂移逐跑——
  **零重锁第二例实录**[纯 back 语义扩容：store/App 零新字段，dump 零新
  字段断言随零漂移现跑兑现]；link 组 ⑦ 四级解析导航 + ⑧ 提及转链词
  边界 + rename 组 case-only 弧线双臂全通；⑧ 三态体首跑实录 T-03 首版
  左界败形[D-34①——str .length=字符数 vs char_at=字节索引实测定谳，
  last_char_cp 修复]）+ e2e 十五段全绿 **5 连绿**（43.8-44.2s；前 2 跑
  = 断言口径迭代[DOM 渲染文/read_wiki JSON 壳——D-23③ 家族]非产品
  败形）+ vue build 绿[**工具链家族重建窗环境路由**：AUTO_EXE=release
  [17:58 家族重建]+SCHEMA_DRIFT_GENERATE_AT=1——debug exe 对全量输入
  gen 满核自旋、release 对 deps select prop 打 schema drift 且 vm 矩阵
  split 臂不稳——唯一全过的旧 release g63e14b045 已被覆盖；**单命令
  gate 待家族工具链稳定窗复核**（PLAN-013 v16 先例原样——分段判绿
  在案：矩阵[debug]多轮 + build[release+drift] + e2e[debug] 5 连绿，
  ledger D-21 v20 扩记）] + probe 全族 13 件复跑：12 件 RESULT 全绿
  （含 probe_casefold 新增）+ probe_receipt_d19 负结果复现一致（D-19
  维持原样）。link/rename 组零失败漂移，组数不变 16/15/十五段。
- N 定谳（2026-09-26 PLAN-018 T-04，SD-1803）：vm 双臂 **ALL GREEN**
  （判绿跑 merged **16/16** + split **15/15** + 基线 **v16** 零漂移——
  计划内重锁后即跑全绿；file 组目录移动四子步双臂全通[移动弧线/
  取消/循环卫拒/5 层深档快开命中——depth 8 收口]；deep 案首跑实录
  断言口径迭代[行标签 dtitle 优先于 path fallback——测试面 1 轮非产品
  败形]）+ e2e 十五段全绿 **5 连绿**（46.9-48.9s；13 dir3 同弧线三子步
  含）+ vue build 绿 ×2[release 路由——家族重建窗延续口径同 017] +
  **F-R17-1 gate 单命令复核实录 = 维持留观**（裸 `node scripts/gate.mjs`
  build 段 debug exe gen 满核自旋[717 CPU 秒/12min 墙钟实锚]——exe
  时间戳 09-25 未变即家族稳定窗未至，D-21 v21 扩记；分段路由判绿在案）
  + probe 全族 13 件复跑：12 件 RESULT 全绿 + probe_receipt_d19 负结果
  一致（D-19 维持）+ **probe_dir_ops 扩案全绿**（move_dir 六案+merged
  域两形+depth 8+url_decode 重勘 p⑩[GET bool 裸 1/0 定谳——断言口径
  随校]）；**StringBuilder 装配逐字节零漂移主证** = 标准语料前后采
  9/9 相等 + probe 全族；500 档 VM 池值损坏实勘 → ledger **D-35** 新立
  （上游域，稳定域 P ≤ 200）。file 组零失败漂移，组数不变 16/15/十五段。
- N 定谳（2026-09-27 PLAN-019 T-04，SD-1903）：vm **merged 臂 ALL
  GREEN ×4**（16/16 含基线 **v17** 零漂移——计划内重锁[App
  dirmerge_on+弹层预览行/合并移动条件钮/trash 行按钮化入 dump/id
  序列——非零重锁第四例]锁前 ×3[15/15 基线未锁窗] + gate 内锁后
  零漂移 PASS 实录；file 组 ㉓合并弧线 + find 组 ⑦ trash 增强
  双臂面全通）+ **split 臂 = 外部家族窗延续[分段判绿，018 v22
  先例]**：三跑 + **本批前代码[8894a16 git-archive+deps 物料]同
  exe 同签名复现**[boot FAIL+wiki 树行不现——判别链外部性定谳，
  D-21 v23 扩记]；merged/probe 双臂/e2e 全绿承载本批载体）+
  e2e 十五段全绿 **5 连绿**（50.1-53.5s；13 dir4 合并弧线+trash
  增强含；首跑败于 ft_nodes 陈旧预览落空——素材前置 daily 校正，
  测试面非产品败形）+ vue build 绿[release 路由——家族重建窗延续
  口径同 017/018] + **F-R17-1 gate 单命令第三批复核 = 维持留观**
  （裸 `node scripts/gate.mjs` 两跑实录：merged 段过[含基线 v17
  PASS]→split 段 boot FAIL 短路——build 段未达，exe 家族稳定窗
  未至，D-21 v23 扩记；分段路由判绿在案）+ probe 全族 13 件
  fresh：12 件 RESULT 全绿[含 probe_dir_ops 扩 merge 九案双臂——
  mb⑥⑦ F-R18-1 域卫闭账]+probe_receipt_d19 负结果一致（D-19
  维持）+ **D-35② 复测负结果维持**[新 exe 下 split N=500 仍损坏
  ——HTTP 200 body=整数 500 字面量 len=3，018「空串/整数 0」同
  域形态变体，P≤200 稳定域口径不变]。file/find 组零失败漂移，
  组数不变 16/15/十五段。
- N 定谳（2026-09-27 PLAN-020 T-03，SD-2003）：vm **merged 臂 ALL
  GREEN ×3**（16/16 含基线 **v18** 零漂移——锁前 15/15 ×2[首版逆序
  断言「收起」壳钮偏移+⑨ 终态 files 面板行集污染 12 负向断言两件执
  行期校正] + 锁后独立 16/16 + gate 内 16/16 含基线 PASS；menubar
  popover 内容窗瞬态 1 例重跑即绿[v11③ 家族]）+ **split 臂 = 外部家
  族窗延续[分段判绿，018 v22/019 v23 先例]**：独立三跑 + gate 内一跑
  全数同签名[boot FAIL+wiki 树行不现——D-21 v23 同形，exe 时间戳未变
  09-26 10:43——外部性定谳链：merged 16/16+probe 双臂 13 件+e2e 5 连
  绿+build 绿承载本批载体]）+ e2e 十五段全绿 **5 连绿**（1.2-1.3m/
  跑[240s 预算扩容——90s 窗 ⑬ 位 popover 窗即触顶实录]；执行期位态
  校正五件全数测试面非产品败形[12①b 激活回落 ⑨ 弧后邻位漂移/Orphan
  Pg 第 4 入链防漂移/今日笔记菜单 strict 冲突[⑥ 先例同判]/RecCap 循
  环逐拾取三试重试[负载窗家族瞬态]/追加断言面 D-17 门控]）+ vue
  build 绿[release 路由+SCHEMA_DRIFT_GENERATE_AT=1——D-21 v20+ 家族
  窗延续口径] + **F-R17-1 gate 单命令第四批复核 = 维持留观**（裸
  `node scripts/gate.mjs` 两跑实录：merged 段过[含基线 v18 PASS]→
  split 段 boot FAIL 短路——build 段未达，exe 家族稳定窗未至，D-21
  v24 扩记；分段路由判绿在案）+ probe 全族 13 件 fresh：12 件 RESULT
  全绿双臂 + probe_receipt_d19 负结果一致[g①=0/g② len=0——D-19 维
  持] + **D-35② 复测条件未至**[exe 时间戳未变——bulkalias 观测窗挂
  起维持]。file/find 组零失败漂移，组数不变 16/15/十五段。
- N 定谳（2026-09-27 PLAN-021 T-03，SD-2103）：vm **merged 臂 ALL
  GREEN ×2**（16/16 含基线 **v19** 零漂移——锁跑+独立复跑；⑩ 持久化
  逐行验/臂尾 ⑩b 进程重启载入真弧/⑩c 防线案全过——执行期校正三件
  全数测试面[逐行验显示域归一剥 .ad/⑩b 硬编码 RecCap 面不成立改
  「重启读盘=退出时落盘」不变式/press2 endsWith 形态]）+ **split 臂 =
  外部家族窗延续[分段判绿，018 v22/019 v23/020 v24 先例]**：独立跑
  boot FAIL+wiki 树行不现 v23/v24 逐字同形 + gate 两跑[①split check
  11 UI 弧败②split boot FAIL 短路——败形族内漂移]——**判别链外部性
  定谳**：git-archive 物料 pre-change 树（283c702）同 exe A/B 两轮复
  现同款[本批零接触证；物料即用即删——testDir '.' 递归扫入 D-37⑦
  同款教训二例入纪律]）+ e2e 十五段全绿 **1.2m**（⑩三面——快开子步
  断言计划内修订+磁盘逐行验+reload 跨会话恢复+防线案渲染面；执行期
  校正四件全数测试面[⑨ 尾 tabBtn 复原职责并入⑤[OpenLink 头插防漂
  移]/拾取即关免收起/find_q 残留清 q/面板开启三试重试]）+ vue build
  绿[release 路由+SCHEMA_DRIFT_GENERATE_AT=1] + **F-R17-1 gate 单命
  令第五批复核 = 维持留观**（exe 家族稳定窗未至，D-21 v25 扩记；分段
  路由判绿在案）+ probe 全族 **14 件** fresh（probe_recent 新件双臂
  十案+十三代回归，见 T-05 负向证）+ **D-35② 复测条件未至**[exe 时
  间戳未变——bulkalias 观测窗挂起维持]。file/find 组零失败漂移，组
  数不变 16/15/十五段。
- N 定谳（2026-09-28 PLAN-023，SD-2302）：落点树（T-01+T-02）vm
  **merged 臂 ALL GREEN**（16/16 含基线 **v19 零漂移**——零重锁第
  四例：back 单读化 + wanted 平面计数，store/App 零新字段/dump 零
  变化/id 序列零变化；⑧ orphans 三语义面 + wanted 已知答案
  「页面名（1）」label 全过 = 重写语义面直证）+ **前后采逐字节门
  扩三面**（links_json/tags_json/search_json × 标准 wiki-demo +
  p21-ws150 双语料——sha256 改动前后全等 9 件 + tags 两面与 022
  在册值同源）+ probe 全族 **14 件** fresh（13 RESULT 全绿双臂 +
  probe_receipt_d19 负结果 D-19 在册一致）+ e2e 十五段全绿 1.3m +
  vue build 绿[release 路由+SCHEMA_DRIFT_GENERATE_AT=1 ✓ built] +
  bench150 重放对拍门[AC-03]：tags_index **235ms ≤1.5s 过**（在册
  237-246 带内）+ link 282ms/search 48-54ms 带内微改善 + boot-ready
  2455ms 实录（在册 2640——单读化 Init 链顺产，记录面）+ findings
  **零新增** + **dbg 口径孤页门重推 PASS（F-1 兑现）**：弧合计
  （press→mode+mode→rows）891/841ms ≤ 2.0s（dbg-p22 同 exe 同语料
  交替轮——pre 树 866/867ms 同带；022 冻结门数值面沿用、口径面换
  dbg 细粒度——严格性不减；bench ⑨ 3699ms 降记录面照录）+ **T-03
  双取形消除挂账（D-39）**：json.parse 单取实现 vm 轨全绿后 vue 轨
  e2e 确定性败形（trash 恢复弧 dev-stack 树响应滞留竞态——
  git-archive 950b4ea pre-change 树 A/B 二分四象限定谳唯 T-03 引入
  [pre 3/3 绿·全三 3/3 败·仅 T-03 败·仅 T-01+T-02 绿]；trace 实证
  同毫秒响应完成竞态；实现已回退待裁处——plan §10.6 三选）+ **split
  臂 = 外部家族窗第七例[分段判绿先例承载]**：boot FAIL+wiki 树行不
  现 v23..v26 逐字同形——判别链续：git-archive pre-change 树（950b4ea）
  同 exe 复现同款零接触定谳[物料即用即删 D-37⑦ 续]+ probe 族 split
  臂同窗全绿旁证 + **exe 时间戳实录**[debug 09-28 15:02/release
  09-28 15:17 本批全程未变——022 复审窗载体跨批稳定第四证；D-35②
  复测条件维持观察]。
- N 定谳（2026-09-29 PLAN-024，SD-2402）：有界调查批（探针定谳
  no-go 关账——src 零 diff）vm **merged 臂 ALL GREEN**（16/16 含
  基线 **v19 零漂移**——**零重锁第五例**[src 零 diff 直证：受审
  树 ≡ 983cc0c known-good smoke 树]）+ probe 全族 **15 件** fresh
  （14 RESULT 全绿双臂 + probe_mtime 新件双臂五案绿[fs.mtime 可调
  epoch 秒/缺失 -1/CJK POST/跨秒翻转/同秒边缘 same-sec-yes] +
  probe_receipt_d19 负结果 D-19 在册一致）+ e2e 十五段全绿 **1.1m**
  + vue build 绿[release 路由+SCHEMA_DRIFT_GENERATE_AT=1 ✓ built
  8.17s] + **split 臂 = 外部家族窗第八例[分段判绿先例承载]**：
  boot FAIL+wiki 树行不现 v23..v27 逐字同形——判别链最强形 =
  src 零 diff@983cc0c（零改动树即 known-good 树）+ merged 16/16
  同树直证 + probe 族 split 臂同窗全绿旁证（D-21 v28 扩记）+
  **exe 时间戳实录**[debug 09-28 15:02/release 09-28 15:17 本批
  全程未变——跨批稳定第五证；D-35② 复测条件维持观察] + 判定表
  no-go 关账：分量分账 read×150≈11ms（4%）/原型热态 361-389ms ≥
  未缓存 271-278ms/≤170ms 门结构性不可达——缓存不落地，watch 批
  剩余面终账维持（plans/024 §8.1 判定表+分账全值在档）。
- N 定谳（2026-09-30 PLAN-027，SD-2702）：重推批**回退出口**——
  src 零 diff（git diff 04ce23b 0 行——**还原零漂移直证**，AC-01
  改判兑现）+ vm **merged 臂 ALL GREEN**（**22 PASS** 含基线 **v20
  零漂移**——零重锁续例[零 diff 强形：受审树 ≡ 04ce23b 026 复审
  树]）+ probe 双电池（debug 15 路由全绿[14 RESULT+receipt_d19 在
  册守望形 g① body=0/g② len=0]/release 14 路由[13 绿+casefold r2
  重跑即绿 D-21 瞬态+守望件同形；mtime skip——D-41 debug 路由纪
  律]）+ e2e **A/B ×6 轮**（单取形 r2/r3 D-39 签名 2/2 败@:820 +
  trace 同毫秒窗复采；还原后 r4/r6 2/2 绿 1.5-1.6m；r1/r5=D-21 族
  瞬态[进程死亡/popover]重跑即绿）+ build ✓built 18.54s[release 路
  由+SCHEMA_DRIFT_GENERATE_AT=1] + bench/dbg **N/A 注记**（回退出
  口——AC-04 非静默移除）+ **split 臂 = F-R17-1 第十一窗观察[分段
  判绿先例承载]**：boot/tree PASS+[3 open] 编辑器面未现=F-24-2 族
  内漂移形（024 复审窗先例同形）——判别链 = src 零 diff@04ce23b+
  merged 22 PASS 同窗直证+probe 族 split 臂 HTTP 全绿+e2e 还原后
  绿同窗。
- N 定谳（2026-09-28 PLAN-022 T-03，SD-2202）：vm **merged 臂 ALL
  GREEN**（16/16 含基线 **v19 零漂移**——零重锁第三例：纯内部性能
  片 tags_json 单趟化 + orphan_rows_of 平面化，store/App 零新字段/
  dump 零变化/id 序列零变化；⑧ orphans 三语义面[纯孤页入列/造链清
  孤/悬空出链度]全过 = orphan 重写语义面直证）+ **前后采逐字节门**
  （tags_json 标准语料 397B/7tag + p21-ws150 3379B/46tag——sha256
  改动前后全等 + 首中尾锚逐项相等，9 采点形）+ probe_tags 双臂六案
  全绿 + probe 全族 **14 件** fresh（12 RESULT 全绿双臂 + probe_tags
  + probe_receipt_d19 负结果 D-19 在册一致）+ e2e 十五段全绿 1.1m +
  vue build 绿[release 路由+SCHEMA_DRIFT_GENERATE_AT=1 ✓ built] +
  bench150 重放对拍门[AC-03]：tags_index **246ms ≤1.5s 过**（在册
  2.8-3.6s）+ boot-ready 2.64s 实录（在册 5.3-6.2s——记录面不设门）
  + **孤页清单入口 3.4s 越门（门 ≤2.0s）如实记**：同窗重跑落家族负
  载劣化窗（零接触面 link_index 冷 294→902ms 三面同证）不作判据；
  细粒度 A/B 归因（dbg 一次性件同 exe 同语料交替三轮）：click→mode
  2480→1560ms[定向面贡献 ≈ −0.93s]——残余 2.5s = 非目标面
  [LinksRefreshOf 双取 0.6s + to_value + 派生族 + mentions 串联 +
  仪表固定 sleep 0.7s]，VM 循环量主导而非磁盘读——零成本反事实仍越
  门[门在本批授权范围不可达]，§10.1 口径 watch 批供料记账不硬调门，
  needs_fix 归因交复审裁处 + **split 臂 = 外部家族窗第六例[分段判
  绿先例承载，018 v22..021 v25 同判]**：独立跑 ×2 boot FAIL+wiki
  树行不现 v23/v24/v25 逐字同形——判别链外部性定谳：git-archive
  物料 pre-change 树（7ebe95c）同 exe 复现同款[本批零接触证；物料
  形状教训实录：archive 不含 ignored deps/ 首跑 flatten_tree 符号
  未定——补拷后复现同款；物料即用即删 D-37⑦ 纪律续]+ serve-back
  通道健康旁证[e2e 1.1m + probe 族 split 臂全绿同窗]+ **exe 时间戳
  变更实录**[debug 09-27 22:38——021 在册 09-26 10:43 后家族重建，
  本批全程新 exe 载体；release 09-25 17:58 未变；D-35② 复测执行窗
  条件或至——留观面板交接非本批范围]。
- 结构基线 = `tests/baseline/structure-v19.txt`：state 段逐字节 +
  snapshot vnode id 出现序列（v2 仪器延续；**v19 = PLAN-021 计划内重锁**[store ws_warn[P≤200 防线态——现行语料恒 "" 入 dump]——非零重锁第六例 store 新字段面；App 模型零新字段/recent_paths 值域六检查后 1 项同 v18——pristine 语料零 .auto-jade 载入半=臂尾 ⑩b 承载；id 序列零变化——StatusBar 组件子树快照不可见]；**v18 = PLAN-020 计划内重
  锁**[App orphan_rows[pristine 恒空 []]+recent_paths[六检查后 1 项
  ——**str 清单 dump 直出字符串非 vmref** 新观测面]入 dump + action
  view.find-orphans[Ctrl+Shift+O]+menubar 视图项「孤页清单」入 id 序
  列——非零重锁第五例；快开空 q「最近」段/孤页行集均在 find_open 门
  控后不入终态 snapshot]；**v17 = PLAN-019 计划内重锁**
  [App dirmerge_on 旗标入 dump + 移动目录弹层预览行 text 节点 +「合并
  移动」条件钮[探针 G 定谳双钮变体——bool computed 条件] + trash 行
  路径 ghost button 化入 id 序列——非零重锁第四例；恢复全部钮零新
  state——trash_rows 复用]；**v16 = PLAN-018 计划内重锁**
  [store movedir_open + App movedir_src/movedir_dst 入 dump + action
  file.movedir 无快捷键 + menubar 文件项「移动目录…」+ 移动目录弹层
  第十二实例双 input 闭态恒渲染入 id 序列——G5 实勘落定非零重锁第三例
  ；v15 锁文件头注字面 v14 系重锁窗漏改——016 教训同款，v16 随锁校正]
  ；**PLAN-017 = 零重锁第二例**[v15 维持——纯 back 语义扩容片]；**PLAN-022 = 零重锁第三例**[v19 维持——纯内部性能片：tags_json 单趟平行集 + orphan_rows_of 守卫前置/平面化，store/App 模型零新字段、autoui_state dump 面零变化[links_json/tags_rows/orphan_rows 值域不变]、snapshot id 序列零变化——017 先例同判]；**v15
  = PLAN-016 计划内重锁**
  [App trash_rows/trash_purge_open 入 dump + action file.trash[Ctrl+Shift+T
  键位] + menubar 文件项「回收站」+ 清空强确认弹层实例入 id 序列；
  **v14 = PLAN-015 计划内重锁**
  [每日笔记 UI 面——action file.daily[Ctrl+Alt+N 键位] + menubar 文件项
  「今日笔记」+ 工具栏 calendar 钮入 id 序列；store/App 模型零状态面
  ——行:列消费未落地，探针 E 定谳 autodown_editor 无 oncursor 转换臂
  （PLAN-413 在 code_editor——组件错位），D-12 处置维持]；v13 = PLAN-014
  [store deldir_open/rendir_open + App deldir_q/rendir_target/rendir_q
  入 dump + 删除目录/重命名目录弹层第十/十一实例闭态恒渲染节点 +
  menubar「删除目录…」/「重命名目录…」项 + Shift+Delete/Ctrl+Shift+R
  键位]；v12 = PLAN-013 [store 零状态面——tabs.title 恒路径面显示域
  零扰动注记 + App titles/meta_q_title 入 dump + back links_json 态串
  dtitle 字段逐字节扩 + 属性弹层第三 input 节点]；v11 = PLAN-012
  [store dir_open/move_open + App dir_q/move_q 入 dump + 弹层第七/八
  实例闭态恒渲染节点 + EXPLORER ⊕ 钮 + menubar「移动到目录…」项 +
  Ctrl+Shift+M 键位]；v10 = PLAN-011 [store meta_open + App meta_q 双
  字段 + 属性弹层第六实例 + Ctrl+I 键位]、v9 = PLAN-010 上游 MouseArea
  149 节点重锁、v8/v7/v6/v5/v4/v3/v2/v1/v0 留档）。

## 文档

- [RELEASE.md](RELEASE.md) — **v0.1.0 release 文档（试用就绪——判据/
  交付形态/试用指南/已知限制/切片摘要；tag 预案与前置清单）**
- [ARCHITECTURE.md](ARCHITECTURE.md) — 架构定版（SD-01：双轨机制 /
  013 形态消费面 + C-1..C-6 双轨硬约束 / 后端复用 / 测试体系 / 纪律）
- [plans/attachments/081-t00-rulings.md](plans/attachments/081-t00-rulings.md) —
  T-00 三勘定决策档（auto-down PLAN-081 附件；双轨机制 / actions-vue
  现状 / 后端选型）
- [parity-ledger.md](parity-ledger.md) — 双轨差异登记表 v35（SD-3004 指针；
  三十九项三分类；**PLAN-023 增补 D-39**[vue 轨 LinksRefreshOf 单取形
  触发 dev-stack 树响应滞留竞态——T-03 执行窗实勘立案：恢复弧
  search_wiki/tree 响应同毫秒完成→浏览器侧 fetch 200+ 秒未落[后端已
  200]→树行不渲染→e2e .first() 落编辑器 wikilink 被遮罩拦截；二分四
  象限定谳唯 T-03 引入[pre 树 A/B 同 exe 复现判别链]；unlock 三选
  挂账/基建授权修/上游修复后重推] + D-22 处置更新[watch 批剩余面四件
  之二兑现——双读单读化+wanted 平面计数+dbg 口径孤页门重推 PASS；双
  取形挂账] + D-21 v27 扩记[家族窗第七例——split 臂落点树同签名
  git-archive pre-change 判别链零接触定谳续] + D-35 处置更新[exe 时间
  戳实录 09-28 载体跨批稳定]；v25/v26 字面滞留随批校正[F-R16-1 先例]；
  D-19/D-21/D-35/D-37 处置随行；v28..v31 随批[024/025/026 记账——指
  针未随批滞留至 v27]；**PLAN-027 v32**[D-39 第十一例——「705 后竞态
  续在」三选落回①维持+D-21 v32 负载窗三例+D-20⑤ 退役挂起]；v27 字
  面滞留随批校正[F-27-R1——F-R16-1 先例续]；v33/v34 随批[028/029 记账——指针未随批滞留至 v32]；**PLAN-030 v35**[D-42 弹层动作钮先关后派发/D-43 引擎 round-trip 回声污染 nonce 形/D-44 空文档零落点块三发现入册 + D-21 v35 扩记——安全手动重载批账面]）
- [upstream/2026-09-jade-supply.md](upstream/2026-09-jade-supply.md) —
  上游供料包（D-16 预热 / D-15 残余 / D-17 键入发射 / D-18 投影双态，
  期望形态+复验条件+回执方式）

## 计划（阶段仪表盘）

**当前阶段：试用驱动阶段**（2026-09-27 起——020 §10.5 建议、021 试用
赋能批承接）：功能面 **20 片已完备**（PLAN-001..021 delivered 归档 +
PLAN-022 性能批交付 + **PLAN-023 watch 批读面/取面收口部分交付**
[单读化+平面计数+dbg 门重推兑现；双取形挂账 D-39 待裁处——见
plans/023 §10.6]，见 [plans/](plans/) 与 [plans/archived/](plans/
archived/)；第十九切片 = 试用赋能批——recents 持久层 + P≤200 防线
+ 150 页实测），瓶颈已从「缺功能」移向「可用性验证」——**以真实
工作区试用反馈驱动下一批立项**。

**milestone v0.1.0（tag-ready——首个 tag 轨道，PLAN-029）**：判据
三收口件 **①CJK 开档 ✅**（PLAN-028 收口）/**②真实试用 ≥1 轮
——待用户**（[RELEASE.md](RELEASE.md) §1 回执注记位——一句确认即可，
反馈件另按池立项）/**③release 批 ✅**（全量回归六面 fresh receipt
在档 [plans/029 §8](plans/029-release-readiness-slice.md)）。前置
三件齐备后 `git tag -a v0.1.0` 一命令即达（命令+message 草案+前置
清单见 RELEASE.md §1 判据节）；当前 `git tag` = **0**（tag=对外
承诺动作——用户试用确认后自打，或明示后代打）。

**路线图 R-01 已交付**（PLAN-030 安全手动重载批，2026-09-30——工作门
M-A「误重载受保护」首项兑现；编辑器安全语义首件
[specs/editor-safety.md](specs/editor-safety.md) 落位）。候选池下一项
= R-02 草稿与生命周期保护（立项前按惯例重核对代码与依赖）。

**下一步（候选池，首位在前；②已出池交付[残余面挂账在册]）**：

1. **试用反馈件**——用户真实试用反馈 + 021 150 页实测工件衍生
   （无反馈则本类不立项；022 交付后维持首位）；
2. ~~索引单趟合并~~——**已交付**（PLAN-022 第二十切片：tags 246ms/
   孤页弧 A/B −0.93s/boot-ready 2.64s）；**watch 批供料面部分兑现**
   （PLAN-023：双读单读化+wanted 同构落地，dbg 口径孤页门重推
   PASS——F-1 闭环）；**剩余面**：双取形消除（D-39 挂账——vue 轨
   dev-stack 竞态，三选裁处见 plans/023 §10.6；**PLAN-027 重推第十
   一例负结果在册**：单取形重推→签名 2/2 复现→还原——三选落回
   ①维持，回退出口交付见 plans/027 §8——②残余面维持）；
   **fs 监听半已终账出池**（PLAN-024 第二十二切片四面探针实测——收
   益面结构性否
   定关账：读面占比 4%、原型热态 ≥ 未缓存、≤170ms 门不可达，判定
   表/分账见 plans/024 §8.1；监听半维持上游供料）；
3. 上游回执件（视家族窗）：url_decode UTF-8 组装（原 D-19 供料候选
   ——**PLAN-028 repo 侧 POST 化适配收口后转纵深备援**：产品面
   CJK 全弧已双臂化[三契约 POST 免疫域+GET 端点下线]，GET query
   缺口降为 tree/link_index/tags_index 子树 CJK 形态纵深面[front
   恒空根零消费]——上游修复后价值=纵深完备性非产品解锁；026 三窗
   负结果在册）、checkbox v-model
   互斥发射、menubar memo 生成器化（8cb0a87 在册形态）、autoui_state
   大态序列化（D-38② 仪器面）——026 盘点三件 705/706 delta 零触
   维持候选；dev-stack 响应滞留竞态（D-39——**027 重推第十一例负
   结果在册，三选落回①维持**[双取形在册]；上游供料证据链加强
   [trace 同毫秒簇+双树 A/B 一手物料]；026 split 面第十例续记注
   记）；**026 回执批收口**（blocked→重入全
   绿：D-21 正出口 receipt 在册——③收窄解除冻结；D-35② 双窗负
   结果维持[整数 322 双窗同形]；D-41 新行 probe_mtime release 独
   立缺陷供料候选）；
4. 微件池（反馈缺位时的顺延项）：大纲（anchor-reveal 解锁——十二片
   门控维持，上游 grep 定谳窗复核）、recents 全局化（r2 口——跨工作
   区共享清单）、Time front probe、NFKC、批量 restore（量级门控维持
   ——「单次恢复全部 >50 条首现」未触发，v0 前端循环在册）、
   checkbox/url_decode 供料回执；~~合并三择 r3~~、~~F-R19-1 r3~~——
   **已交付出池**（PLAN-025 第二十三切片：四参三择契约 + moves 映射
   返回形 + 三择弹层 + 映射驱动 tab/recents 重映射——F-R19-1 闭账，
   skip/overwrite 零数据丢失 .trash 改道可回滚）。

**留观项（跨批交接）**：~~新载体 merged 臂脏标/确认弹层断裂~~
——**已闭账**（PLAN-026 重入 2026-09-30：家族 706 rev2 UAF 双守
卫修复兑现——plan047 T-06 computed 信号网定谳，merged 16/16 ALL
GREEN 直证）；split 臂 + gate 单命令 F-R17-1 第五批留观（D-21
v25——家族 exe 稳定后双臂复跑闭账；022 执行窗第六例、023 第七
例、024 第八例、025 第九例、**026 重入第十例续记**[新载体
706r2+708+709 上 split boot FAIL+wiki 树行不现 v23..v27 逐字同
形 ×2+gate 短路——判别链强形：src 零 diff+merged 同窗 ×2+probe
split 臂 HTTP 全绿；**定性更新：706r2 交互面修复未触 split boot
域=独立缺陷域证实**，unblock 更新=家族 split 臂专项修复；**027
第十一窗观察**：boot/tree PASS+[3 open] 编辑器面未现=F-24-2 族内
漂移形再现（024 复审窗先例同形——族内两形并存，独立缺陷域维持，
unblock 同前]；**028 第十二窗观察**：boot FAIL+wiki 树行不现主导
形回现 ×2（027 窗漂移形未现——两形并存谱系续在；判别链同前：
src 零 diff+merged 同窗 16/16+probe split 臂 HTTP 全绿 15 件+e2e
vue 同一 serve-back 面 1.2m 全绿））；
D-35② bulkalias 复测（**026 双窗实录：整数 322 形态变体同形 ×2
窗**[019 整数 500 同族——值损坏族跨载体原样]——P≤200 稳定域口
径维持加强；024 实录：exe 时间戳未变 09-28 载体跨批稳定第五证；
**P≤200 稳定域驻留压力面已实测补勘**[PLAN-024 p4：150 页全文
本驻留 + ≥10 轮零损坏签名]；027 窗：exe 09-30 载体全程未变——跨
批稳定续证（026 重建后首证；本批无复测任务——条件维持观察]）；D-41 probe_mtime release 载体挂
起（026 新立——独立缺陷：debug 全绿/release 三跑同挂+家族证
old-carrier release 同挂；供料候选记账；027 窗 debug 路由纪律续
——release skip，本批 src 零 diff 无新供料面）。

---

PLAN-081（bootstrap）+ PLAN-001（换基自有 back）已交付归档——后者见
[plans/archived/001-jade-edit-rebase-autoedit.md](plans/archived/001-jade-edit-rebase-autoedit.md)；
PLAN-081 本体在 auto-down 主检出 `docs/plans/archived/081-jade-edit-bootstrap.md`。

---

**PLAN-074**（`jade.ref-intake/1` 授权引用接收与撤销 API，原本地 `PLAN-059` 改号集成至 `origin/main@327b79b`）已交付归档：[计划](plans/archived/074-authorized-ref-intake.md) · [规格](specs/ref-intake-provider.md) · [复审](reviews/PLAN-074-review.md) · 验证 `tests/default-editor/074/run.mjs`。

---

### 三期至七期演进交付归档（PLAN-058 ～ PLAN-076，超越 Obsidian & Notion）

总览路线：[2026-12-25-beyond-obsidian-notion-phase3-roadmap.md](analysis/2026-12-25-beyond-obsidian-notion-phase3-roadmap.md) · 核心规格：[editor-host-capabilities.md](specs/editor-host-capabilities.md)（§1.13–§1.31）· [editor-safety.md](specs/editor-safety.md)（§11–§22）· [publishing-and-editor-brick.md](specs/publishing-and-editor-brick.md)

- **二期基础与块级编辑（058–061）**：[058 现代写作壳与排版](plans/archived/058-modern-writing-shell-and-polish.md) · [059 飞书/Notion 块级无损富文本](plans/archived/059-block-level-lossless-rich-editor.md) · [060 命令面板/分屏/补全/属性卡](plans/archived/060-obsidian-pkm-power-workflows.md) · [061 AutoPub 出版桥接与 JadeEditor Brick](plans/archived/061-publishing-capability-and-editor-brick.md)
- **三期支柱（062–064）**：[062 可操作知识图谱](plans/archived/062-interactive-knowledge-graph.md) · [063 AutoBase 表格/看板/画廊数据库](plans/archived/063-autobase-editable-views.md) · [064 实时块级转嵌/模板/书签](plans/archived/064-transclusion-templates-bookmarks.md)
- **四期智能与空间自愈（065–067）**：[065 本地 AI 副驾驶](plans/archived/065-local-ai-knowledge-copilot.md) · [066 AutoCanvas JSON Canvas 1.0 白板](plans/archived/066-autocanvas-spatial-whiteboard.md) · [067 未链接提及/周期日历/健康巡检](plans/archived/067-unlinked-mentions-calendar-vault-health.md)
- **五期检索、待办与表达（068–070）**：[068 BM25 混合检索与跨文件安全替换](plans/archived/068-hybrid-search-and-safe-replace.md) · [069 AutoTasks 1 字节无损待办中心](plans/archived/069-autotasks-global-checklist-hub.md) · [070 AutoSlides 演示与交互思维导图](plans/archived/070-autoslides-and-mindmap-view.md)
- **六期洞察、主权与记忆（071–073）**：[071 AutoPulse 365 天热力图仪表盘](plans/archived/071-autopulse-heatmap-vault-analytics.md)（[复审](reviews/PLAN-071-review.md)）· [072 AutoMigrate 导入/静态站导出/孤儿附件](plans/archived/072-automigrate-import-static-site-assets.md)（[复审](reviews/PLAN-072-review.md)）· [073 AutoFlash 隔离 SM-2 闪卡](plans/archived/073-autoflash-spaced-repetition-cards.md)（[复审](reviews/PLAN-073-review.md)）
- **七期时间主权、学术引文与动态活文档（074–076）**：[074 AutoSnap 内容寻址快照与多文件 Diff](plans/archived/074-autosnap-vault-snapshots-diff.md)（[复审](reviews/PLAN-074-autosnap-review.md)）· [075 AutoCite 本地 BibTeX/CSL-JSON 书目与参考文献](plans/archived/075-autocite-bibtex-citations-library.md)（[复审](reviews/PLAN-075-review.md)）· [076 AutoQuery 内嵌动态查询块与无代码构建器](plans/archived/076-autoquery-live-embedded-queries.md)（[复审](reviews/PLAN-076-review.md)）
