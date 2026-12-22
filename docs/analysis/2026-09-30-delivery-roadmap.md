# jade-edit 产品改造执行路线图

> 2026-12-22 · 039 和 040 已归档。[默认编辑器开发路线](2026-12-22-default-editor-roadmap.md)承接运行基线、文件安全、编辑体验及 R-05b 布局。后续进度统一在新路线维护，以下“下一项”均为历史记录。

日期：2026-09-30。来源：[产品分析](2026-09-30-product-review.md)。本文件是交付组织建议，不替代单项 Plan，也不修改当前产品规范。界面草案中选择的“文档工作台”作为默认设计方向；日志视图作为同库可选入口。

**当前下一项（2026-10-09）**：[PLAN-039 v0.1.0 源码试用里程碑发布收口](../plans/archived/039-release-convergence.md) r1 / drafting，5 任务、10 验收、5 规范增量。用户已确认发布收敛方向；[038](../plans/archived/038-quick-open-dialog.md) 已 archived/delivered@80eeea6，作为本轮功能截止点。039 先裁定空文输入／引擎 Save 的基础使用阻碍，只做必要的本仓小修复，再冻结可重建依赖、完成双轨回归与试用、更新指南／真实图／校验值并交接母工程 auto-lang v0.5。R-05b 栏位重排及后续较大改进延后；基本使用失败不靠旧 nonblocking 标记放行。最终 RC 来源、用户真实试用与外部发布门分列；当前 dirty 工具链仅用于准备。依据见 [v0.5 发布收敛建议](2026-10-09-v05-release-convergence.md)；039 尚未实施，下方 038 drafting/execution_done 段为历史记录。

**下一项规划（2026-10-03）**：[PLAN-038 双轨快速打开独立弹层](../plans/038-quick-open-dialog.md) r1 / drafting（R-05a），5 任务、10 验收、4 规范增量。Ctrl+P／菜单／工具栏进入独立弹层，名称与路径消歧、Enter首选／Tab按钮／Escape取消，查询不覆盖全文侧栏；共享现有名称目录和安全开页门。先交付高频快开，R-05b 的全库左栏／当前页右栏重排另行细化。本片目标包含 VM merged 与 Vue，不依赖原生内链事件；T-01可隔离验证，生产写面须在037收口或明确休止后复基，不能同检出并行改共享app/store。

**037进度核对（2026-10-03，037执行会话更新）**：[PLAN-037](../plans/037-native-wiki-link-navigation.md) **T-01..T-05 全闭环（execution_done）**——上游供给链 auto-lang PLAN-732（供给本体）+PLAN-737（合成通道派发根修）+PLAN-739（输入补丁摘臂修视面冻结）先后 delivered；merged 生产真实点击全链 live 实证（probe_native_wiki_link N/O/P/M 四臂全绿：四链接导航/四类阴性/双实例 origin/脏源脏目标保护/缺页确认取消创建）；SD-01..04 规范落位+ARCHITECTURE SD-3701 指针；execution_done 待独立复审。F-037-R1（视面冻结）已由 PLAN-739 闭合（P2b/P5 探针面转绿）。以下037新建段为历史时点记录，当前状态以其进度／回执为准。

历史下一项（2026-10-02·六）：[PLAN-037 VM 原生正文内链导航](../plans/037-native-wiki-link-navigation.md) 新建时 r1 / drafting（R-03b3），5任务、10验收、4规范增量；当时缺上游供给，new handoff blocked。[上游需求包](../upstream/2026-10-native-wiki-link-supply.md) 给出六项供给与真实事件门；现已进入上游交付后的消费核验，不沿用“尚未立项”的旧判断。

036 交付更新（2026-10-02·五）：[PLAN-036 Vue 正文内链导航](../plans/archived/036-wiki-link-navigation.md) r1 / 已交付归档（R-03b2 delivered），5 任务闭环、10 验收复审 pass（独立复跑门全绿）。Vue 正文 `[[页面]]`/`[[别名#锚点]]` 点击已可导航：完整事件名消费、`resolve_wiki_link` 单目标只读解析、源票据/选择世代/每等待期门的迟到拒绝、内存脏目标优先、缺页确认来源失效门、独立导航提示、锚点如实说明（开页≠定位）。执行期定谳：引擎无输入期 wikilink 解析（键入 `[[` 保持字面——untitled 带链接点击导航结构性不可达）、空编辑器零块、块底 boundary 命中区遮挡、简称 `@openwikilink` 兼容仍归 auto-lang；原生内部撤销源码路径在册（真键覆盖待补证）、保存来源／动作栏、宿主命令桥、原生正文事件、定位和 Shift 缺口维持。依据见 [上游依赖复核](2026-10-02-upstream-dependency-audit.md) 与计划契约附件；旧进度段是历史记录。B-7 空白页不能输入影响基础写作，应由 auto-down 优先修复，与原生通道供给并列，037 不把它记为已解决。

进度更新（2026-10-02）：[PLAN-030](../plans/archived/030-safe-manual-reload.md) archived/delivered（R-01）；[PLAN-031](../plans/archived/031-draft-recovery.md) archived/delivered（R-02a）；[PLAN-032](../plans/archived/032-document-lifecycle-safety.md) archived/delivered（R-02b），十类应用内文件操作的受检门、真实回执和定向协调已沉淀至 [document-lifecycle](../specs/document-lifecycle.md)。R-02 的这两个交付片已完成，原生 VM 帧槽串扰 F-32-R2、Vue 排水时序 F-32-R1 等限制按现行 Specs 保留，不能宣称全平台问题已消失。[PLAN-033 名称查找一致](../plans/archived/033-name-search-consistency.md)（R-04）已 archived/delivered：只读名称目录 page_names、快开/全文统一名称匹配域（显示标题/别名/stem/带 .ad 文件名/相对路径）、同名行逐路径消歧、刷新失效与请求门、可见加载/错误/过期三形已落地，现行规范增 [name-search](../specs/name-search.md)，probe 双臂全绿（含刷新弧）+ vm merged 19/19（N 组新增）+ e2e name-search 6/6；F-32-R2/F-24-2 按在录口径分列。Jade/Musk 产品结合方向尚未纳入实施范围。

进度更新（2026-10-02·二）：[PLAN-034 编辑器宿主能力核验与供给契约](../plans/archived/034-editor-host-capabilities.md)（R-03a）已 archived/delivered：六类宿主接口×三载体能力矩阵与入口盘点已实证——宿主保存三入口（toolbar/菜单/Ctrl+S）双轨真实落盘、vue 引擎 Save 钮/@save 供给存在未接线（show-actions 为 attr 透传非 prop）、六命令宿主面 console 降级（引擎内部 Ctrl+Z/Y 仅 vue 轨）、链接点击零导航（生成器 emit 名 @openwikilink 与 kebab 不匹配为双层缺口之一）、后端四级解析供给已可消费、caret/reveal 无原语；现行规范增 [editor-host-capabilities](../specs/editor-host-capabilities.md)，ARCHITECTURE §4 加指针（SD-3401）。可重跑探针 tests/probe_editor_host.mjs 四相位 + e2e editor-host-capabilities 四小案；逐仓供给需求与解锁门见 attachments/034-editor-host-supply.md。R-03 整体未完成——调查交付不等于宿主接线完成。

历史规划（2026-10-02）：[PLAN-035 编辑命令入口真实化](../plans/archived/035-editor-command-availability.md) r1（新建时 drafting，现已交付，R-03b1），落实 034 供给表 C-2 的本仓独立收口分支：移除失效工具栏／菜单执行入口，提供编辑命令说明，取消宿主 Ctrl+Z/Y/A 空操作注册，旧 ID／消息保留可见守卫。4 个任务、9 条验收、4 项规范增量；当时仅规划，保存／链接／完整命令桥按上游解锁门推进；当前依赖判断见顶部复核。

进度更新（2026-10-02·三）：PLAN-035（R-03b1）T-01..T-04 已实施完毕（executing→execution_done，待复审）：失效撤销／重做工具栏钮与六菜单执行项移除，编辑菜单仅「编辑命令说明…」入口（根说明弹层，无文档亦可开，关闭仅清旗标）；宿主 Ctrl+Z/Y/A 注册移除（生成 keymap/原生 action 表/bind 三面核验），编辑器内部撤销/重做与 input 原生全选不回退；旧六 action ID/msg 保留可见说明守卫（零编辑/零磁盘/save_note 保持——probe 真实 Store 臂逐值直证）。规范增 [editor-command-availability](../specs/editor-command-availability.md)，editor-host-capabilities §1.2/§2.3/§3 C-2 随实现刷新（能力结论维持），ARCHITECTURE §4 加指针（SD-3501）；vm 结构基线 v26→v27（E cmd-avail 组新增）。可重跑：tests/probe_command_availability.mjs 全臂 + vm merged 20/20 + e2e command-availability 3/3 + editor-host-capabilities 4/4。R-03 整体仍未完成——失效入口收口不等于命令桥/保存/链接接线交付。

交付收口（2026-10-02·四）：[PLAN-035 编辑命令入口真实化](../plans/archived/035-editor-command-availability.md)（R-03b1）已 **archived/delivered**——复审 pass（独立复跑门全绿：build/probe 双件/vm merged 20/20 v27 零漂移/受影响 e2e 3+4+name-search 抽样 6/git diff --check；F-35-R1 依赖源漂移 binary 恒等/F-35-R2 split 挂点漂移 A/B 定谳在录族/F-35-R3 套件单跑复绿三 findings nonblocking 分列）→ 账本 v40（SD-3501..3504 指针四行+D-52 实勘集）沉淀。交付链 0cc67f2→1bffd15→c08e547→d286f95→77a8f74→56b1c58→fc616a1→a0b6624 直接 main 线性；单一主检出零 WIP。R-03b 后续（保存来源 A-1/A-2、命令桥 A-3/B-3、链接 B-1/B-2）按 034 供给表解锁后另立消费片；R-03 整体仍未完成。

## 1. 如何把建议转成执行

采用三层组织：

1. **路线图**确定用户结果、优先级、依赖、完成门和暂不承诺的内容。
2. **单项 Plan**锁定一项可独立验证的行为，写清当前证据、改动范围、任务、验收、规范增量和回退方式。
3. **实施与复审**在独立工作树执行，以真实文件、两条渲染轨和测试证据验收，通过后合入并沉淀规范。

每次详细化下一项；后续需求保留稳定的候选编号 R-xx，正式立项时再分配 PLAN 编号。避免提前占号、空计划和对未解锁技术作虚假承诺。

初始规划只创建路线图和一个详细 Plan：[PLAN-030 安全重载](../plans/archived/030-safe-manual-reload.md)；该次规划没有实施代码。后续交付状态见本文件顶部进度更新。

## 2. 交付批次和顺序

### A. 可信试用与高频操作

| 候选 | 结果与边界 | 依赖 | 交付验证 |
| --- | --- | --- | --- |
| R-01 安全手动重载 | F5/菜单/工具栏保护未保存正文；取消不变，明确放弃后才读盘 | 当前输入必须已同步或能可靠冲刷 | PLAN-030 已交付归档；两轨三入口与失败／失效保护在册 |
| R-02 草稿与生命周期保护 | R-02a＝PLAN-031、R-02b＝PLAN-032 均已交付归档；应用内十类入口受检门／真实回执／定向协调在册 | R-01/R-02a 已交付；032 消费稳定草稿身份与协议 | 草稿恢复、受影响脏页阻断、晚输入保留与部分结果协调已按局部规范交付；保留 F-32-R1/R2、031 上游边界，不扩大为断电／多进程事务保证 |
| R-03 编辑器宿主接线 | 034/035/036/037 已交付（037 native merged 正文内链 execution_done 待复审）；上游供给链 732/737/739 交付 | 036输入期解析／空白输入另列（auto-down 优先）；native split 链接消费未联验单列 | R-03 剩余=save来源／动作栏、六命令桥、caret/reveal 按供给分别立项；038 不替它验收 |
| R-04 名称查找一致 | PLAN-033 已 archived/delivered：名称目录 + 快开/全文统一匹配域 + 同名逐路径消歧 + 刷新/请求门 + 可见加载/错误/过期；不改变链接身份域 | 已有 title/aliases 数据；双轨名称载体与刷新/请求门已实证（契约附件 033-name-contract） | 首页≠index 断言双臂全绿；属性标题/别名/stem/.ad 文件名/相对路径均可找回；同名逐路径正确打开；逐键零额外请求；失效/失败/过期可见可区分；链接目标不变（[[首页]] 仍悬空） |
| R-05 导航分工 | R-05a＝038 执行落地（T-01..T-04 全门绿，drafting→executing 交付面待复审）：双轨独立快开弹层三入口共口（Ctrl+P/菜单/工具栏）、独立查询+共享名称目录、真实 path 拾取+NavCommit 同步门+迟到票据拒绝；R-05b全库左栏／当前页右栏重排、侧栏窄窗入口后续细化 | 033名称目录／现有dialog和同步开页门（NavCommit 复用）；037 已收口单写者成立 | 038验键鼠／四视口（vm 1024/640 载体+vue 1280/360）、名称五域同名双path、全文状态独立（C 组）、取消保护（P 组零副作用）、成功才关闭（sel_gen 回执）和迟到拒绝（S 组 route-delay）——probe 18/0/0+e2e 5/5 实证 |
| R-06 工作区与设置 | 创建/打开/最近知识库、基础设置、安装与启动；先调研运行时根切换能力 | T-工作区调查；基础打包接口 | 普通用户能启动并定位自己的文件，退出重开回到原库；无开发工具依赖承诺前验证 |

推进顺序：030..037已交付（037 archived/delivered@0d92d99）→ 038 R-05a快开弹层（**已执行落地**：T-01 载体冻结→T-04 全门绿——直接 main 线性，基线 v29 重锁；execution_done 待独立复审）→ R-05b栏位重排。其余保存／命令／位置按供给分别立项。auto-down空白输入／输入期解析继续优先供给跟踪，R-06待运行时／打包调查；R-03 整体不因 037 记完成（save/命令桥/reveal 仍在册）。

### B. 日常记录、查找与复用

| 候选 | 结果 | 依赖与拆分 |
| --- | --- | --- |
| R-07 自动保存与文件历史 | 保存排队、修订冲突、原子写、历史差异与恢复 | R-02 + T-保存协议；自动保存与版本历史分别成 Plan |
| R-08 搜索上下文与返回 | 摘要、高亮、分页/首批结果、过滤、具体位置与浏览返回 | R-04 + 定位事件；结果展示与正文定位分别交付 |
| R-09 日志模板与收件箱 | 今日/历史日期、模板、快速记录、提取成页 | R-02/R-03；保留文档模型，不以块数据库为前置 |
| R-10 附件与导入导出 | 图片粘贴、文件复制/预览、Markdown 迁移与往返报告 | T-附件/格式调查；附件、导入、导出分成 Plan |
| R-11 引用上下文 | 分组反链、位置定位、悬停预览、单处提及转换 | R-03/R-08 + 统一解析；路径/同名消歧需要兼容策略 |
| R-12 收藏与布局恢复 | 常用页面、标签页/侧栏/滚动恢复 | 身份与持久化；不能恢复不存在或错误的页面位置 |

批次 B 完成门：在一个真实工作区完成“记录→整理→查找→引用→恢复→导出”；未验证的迁移格式列入导入报告。

### C. 组织、结构化视图与探索

| 候选 | 结果 | 进入条件 |
| --- | --- | --- |
| R-13 类型属性与保存视图 | 少量字段类型、筛选/排序、列表/表格 | 真实资料量与需求证明；未知 frontmatter 保真 |
| R-14 简单任务聚合 | 复选框与跨页未完成清单 | 用户确有项目整理场景；日期/提醒再立项 |
| R-15 局部图与块引用 | 围绕当前页的图；稳定标识与只读嵌入 | T-规模正确性、统一解析、canvas/reveal 接口；两项分开 |

批次 C 完成门：能用真实学习/研究/项目资料证明减少查找和复用步骤；不以图节点数或属性数量验收。

### D. 跨设备与生态

R-16 手机记录与读取、R-17 同步与分享、R-18 协作、R-19 AI、R-20 插件接口各自调研和立项。需要用户场景、数据范围、离线/冲突/权限模型与迁移约定。既有路线图不构成云端传输、发布或协作服务建设的授权。

## 3. 必须单列的基础调查与供给

| 调查 | 具体产物 | 允许的出口 |
| --- | --- | --- |
| T-规模正确性 | 200/500 页原文、页面、链接与搜索结果对照；复现 VM 值损坏；可用载体和根因证据 | 已修复并验证 / 可行替代承载方案 / 上游 blocker；后两者不能宣称规模达标 |
| T-接口能力 | vm/vue 对 command/save/link/cursor/selection/reveal 的已支持、已接线、缺供给清单 | 本仓消费 Plan 或明确上游供给要求；不把已有 Vue emit 当 VM 可用 |
| T-保存协议 | 草稿格式、原子替换、修订检测、迟到回执、同秒写入与恢复规则 | 小语料原型与决策稿通过后实施；mtime 单独使用不足 |
| T-工作区 | 根路径设置的运行期行为、状态隔离、切库时脏页、打包路径 | 运行期切库方案或重新启动到指定库方案，说明限制 |
| T-附件/格式 | 复制与相对路径、解析支持、Markdown/Obsidian 往返损失清单 | 声明可支持范围，再写对应实施 Plan |

每次调查绑定一个问题和明确决策，不以“继续研究”作为结束。单项默认一次原型加一次复测；若仍无法判断，写出缺失证据、负责模块与重入条件，由下一次授权确定是否继续。这里是建议调查边界，不是用户指定的时间或 token 预算。

上游/兄弟仓只读调查可用于规划；修改需在各自明确的实施范围内进行。本次没有授权跨仓写入。

## 4. 单项计划必须包含的内容

延续 auto-plan 的 0..10 节与 metadata：

- 当前行为与已同意规范：使用实际路径、符号、版本或 hash。
- 用户能观察的目标、非目标、依赖与边界。
- 实施设计与失败/取消/并发/兼容语义。
- T-xx 任务，每项关联 AC-xx；调查任务给结论出口。
- 测试与验收，正文/磁盘/投影/导航分别留证据。
- SD-xx 规范增量；PLAN-030 已新增 docs/specs/editor-safety.md，后续优先读取相关局部规范，其他约束继续引用 ARCHITECTURE，不做整套文档迁移。新阶段只提议规范增量，实施时再落位。
- revision 与复审记录；改目标、验收、兼容承诺或跨仓范围需要先修订契约并处理相关授权。

## 5. 每项的执行循环

1. `auto-plan-new`：详细化并检查任务、验收和依赖覆盖。
2. `auto-plan-work`：取得该项执行授权后，在专属工作树实施；主检出保存 Plan 进度。
3. 先跑有意义的目标验证，再跑受影响回归；测试结果绑定代码 revision 和工具链载体。
4. `auto-plan-review`：独立复审实现、AC 与 SD；给 pass / needs_fix / needs_replan / blocked。
5. needs_fix 回工作阶段；needs_replan 修订计划；blocked 保留证据和重入条件。
6. `auto-plan-merge`：复审证据与代码 revision 一致后合入、沉淀规范、刷新索引、归档并清理工作树。批回归到期时按既有规则处理。

计划完成不能仅以页面截图或测试数量判定。未保存正文保护必须看到正文与磁盘不丢失；查找必须用名称不同的已知样本；迁移必须做往返；上游限制要如实保留。

## 6. 里程碑与排期

| 工作门 | 面向用户的完成标准 |
| --- | --- |
| M-A 可信试用 | 核心操作一致，误重载受保护，草稿可恢复，显示名称可找回；首启与交付范围如实说明 |
| M-B 日常知识库 | 能可靠记录、整理、检索、引用、恢复和导出；小规模真实用户持续试用 |
| M-C 组织与规模 | 类型视图/引用有使用价值，宣称规模通过正确性与性能验证 |
| M-D 跨设备或生态 | 按具体产品方向分别验收，不能把各项都绑成一次发布 |

这些是工作门，不自动改写现有 v0.1.0 判据，也不预先分配 v0.2.0/v0.3.0。版本、发布日期、开发容量与每轮自动继续范围在相关发布或执行指令中确定。

排期先估相对体量和依赖，做完首项后用实测工时校准。报告中的性能数字保留为待建立基线的目标，不直接写成所有后续 Plan 的硬门。

## 7. 初始交接记录

- 已详细化：PLAN-030 r1，安全手动重载。
- 未详细化：R-02..R-20，正式立项前重新核对代码与依赖。
- 下一步：执行 PLAN-030 的 T-01，同步输入与确认弹层能力核查；如果能力缺失，给精确 blocker，不降低“输入后立即重载仍受保护”的验收条件。
- 用户请求本次是如何组织执行计划，已完成规划交付；应用实现尚未开始。

## 8. 后续交接：PLAN-031

以下保留 031 新建时的交接历史；当前完成状态与下一项以顶部进度更新为准。

- 前序：PLAN-030 已完成实施、复审、沉淀及交付归档；当前 main 规划基线为 1e6ddf7。
- 下一项：PLAN-031 r1（drafting），R-02a 草稿持久化与重启恢复，7 个任务、12 条验收、5 项规范增量。
- 第一任务：T-01 验证稳定身份、完整正文格式、检查点确认、故障保留、乱序与结算协议；可行后再实施，不能只凭文件存在判成功。
- 核心保护：恢复默认独立副本；关闭／退出可保留草稿；保存失败、另存取消或迟到回执不能假成功；保持 PLAN-030 全部手动重载门。
- 后续仍欠：R-02b 对改名、移动、删除、目录合并、提及转换、回收站操作的多文档前置保护。正式编号在该项 new 时分配。
- 本次用户仅要求规划；未实施应用或 canonical Specs，未运行本计划的应用验证，未授权自动继续 work/review/merge。

## 9. 后续交接：PLAN-032

以下保留 032 新建时的交接历史；当前已交付归档，状态与下一项以顶部进度更新为准。

- 前序：PLAN-031 已复审、沉淀、交付归档；main 规划基线 c8700af。
- 下一项：PLAN-032 r1（drafting），R-02b 多文档文件操作保护；7 个任务、13 条验收、5 项规范增量。
- 范围：页面／目录改名、移动、删除，目录合并三策略，提及转链接，回收站单条／全部恢复和清空；活动／后台脏页、被批量改写源页和回收站预览均检查。
- 首版规则：列出受影响未保存文档并阻断，用户处理后重新预检；不自动保存／放弃，不阻断无关脏页。实际变更回执决定路径／正文协调，等待期新输入与未知结果不能被内部 Reload/CloseTabsOf 吞掉。
- 第一任务：T-01 有界验证准确影响域、快照门、部分完成回执与晚输入保留；关键原生路径若被上游限制挡住，应记录 blocker，可另规划独立 R-04，不宣称 R-02 已完成。
- 不扩大承诺：全事务回滚、断电原子性、多进程写入与 Musk 集成仍未纳入本片。
- 本次只完成规划与分析记录更新；未改应用代码或 canonical Specs，未运行应用测试，未自动继续执行。

## 10. 后续交接：PLAN-033

以下保留 033 新建时的交接历史；当前已交付归档，下一项以 §11 为准。

以下保留 033 规划交接历史；当前已实施 execution_done，状态以顶部进度更新为准。

- 前序：PLAN-032 已交付归档，十类文件操作保护与已知上游边界见 document-lifecycle；当前 main 规划基线 86a2808。
- 下一项：PLAN-033 r1（drafting），R-04 名称查找一致；5 个任务、10 条验收、4 项规范增量。
- 选择依据：当前快开按路径过滤，全文仅查 stem／aliases／正文，而查找行能显示 frontmatter.title。用户看到“首页”却查不到 index.ad；这项落差可独立修复，不依赖先做布局或编辑器宿主改造。
- 范围：只读名称目录；快开／全文的标题、alias、stem、文件名及相对路径匹配；同名结果逐路径显示与打开；刷新失效、旧请求门和可见错误／重试。保留旧全文响应、最近文件和四级链接身份。
- 第一任务：T-01 有界验证 aliases 载体、JSON 编码、异步请求门及逐入口刷新表，形成名称契约附件；可行后实施后端与前端。不可达则记录精确 blocker，不减少名称／迟到验收。
- 后续候选：R-03 编辑器宿主接线，先调查 command/save/link/cursor/selection/reveal 的两轨能力；届时才分配正式计划编号。R-08 搜索摘要／高亮／定位、R-05 布局和 Musk 集成未纳入 033。
- 本次仅创建 Plan 和更新分析路线图；未改实现／canonical Specs、未运行应用测试、未自动继续 work/review/merge。

## 11. 后续交接：PLAN-034

本节保留 034 的规划与交付记录；当前下一项以 §12 为准。

- 前序：PLAN-033 已交付归档，名称查找与刷新规则见 name-search；当前 main 规划基线 4f7de84。
- 下一项：[PLAN-034 编辑器宿主能力核验与供给契约](../plans/archived/034-editor-host-capabilities.md) r1（R-03a）——已交付归档（archived/delivered）；4 个任务、8 条验收、3 项规范增量。规范 editor-host-capabilities 与账本 v39（SD-3401..3403+D-51）已沉淀。
- 拆分依据：编辑器只有 content/oninput 接线，Vue 引擎 Save 按钮未接宿主，六个编辑菜单 handler 仅日志。原生转换层未见 save/link/command 供给；生成器发射 show_actions 也不等于当前引擎真控制动作栏。不能先假设所有接口已有，再承诺直接完成接线。
- 本片交付：save/command/link/selection/cursor/reveal 的三载体矩阵、六命令和用户入口实证、可重跑隔离探针、可靠来源／输入／保存保护设计、按 auto-down/auto-lang/jade-edit 划分的最小供给需求与解锁门。
- 第一任务：T-01 固定工具链／dist／二进制指纹，盘点真实入口，建立最小探针；每类一次原型加一次失败复测，未知项记录具体受阻证据、owner 和重入条件。
- 后续决定：可直接消费的部分规划本仓接线；缺供给的部分先在负责仓规划，验证解锁后再实施。R-03 整体未完成，不提前分配 035，不把定位／布局／Musk 集成绑入本片。
- 本次仅规划与更新分析；生产源码、canonical Specs 与上游未改，未运行应用测试，未自动继续 work/review/merge。

## 12. 后续交接：PLAN-035

本节保留新建与实施历史；035 当前 archived/delivered，下一项与最新依赖判断见 §13。

- 前序：PLAN-034 archived/delivered，六能力核验和逐仓解锁条件见 editor-host-capabilities 与 034-editor-host-supply；main 规划基线 0cc67f2。
- 当时下一项：[PLAN-035 编辑命令入口真实化](../plans/archived/035-editor-command-availability.md) r1（R-03b1）；4 个任务、9 条验收、4 项规范增量。
- 选择依据：C-2 的菜单失效收口不依赖命令桥先交付。当前两工具栏钮、六菜单命令仍只写日志，宿主 Ctrl+Z/Y/A 还会截获正文／输入框按键；先消除这些真实交互问题。
- 范围：移除假的执行按钮／菜单项，保留编辑命令说明入口；取消三宿主键注册；旧六 action ID/msg 保留拒绝／可见说明守卫。说明不改文档、草稿、save_note 或磁盘，内部快捷键沿已有控件能力。
- **实施状态（2026-10-02）**：T-01..T-04 已完成（execution_done 待复审）。契约冻结件 attachments/035-command-availability-contract.md（enabled_if 实测修订在案）；探针 tests/probe_command_availability.mjs（原型+阴性对照+真实 Store 三臂）；e2e/command-availability.spec.ts 新套件 3/3；旧 editor-host-capabilities commands 案适配 4/4；probe_editor_host 盘点对齐 --phase all 全绿；vm_matrix E cmd-avail 组+结构基线 v27 重锁（merged 20/20 零漂移复跑）；规范 editor-command-availability 新落位+editor-host-capabilities §1.2/§2.3/§3 C-2 刷新+ARCHITECTURE SD-3501 指针。交付链 1bffd15→c08e547→d286f95→77a8f74→本批（直接 main 线性）。
- 仍欠：A-1/A-2 保存来源与动作栏、A-3/B-3 六命令桥、B-1/B-2 正文链接／原生消息，按负责仓解锁后另立消费片。Shift 全局组合键丢失另列上游问题；R-03 整体仍未完成，不提前分配 036。
- 规划批记录：规划会话只创建 Plan 与更新路线图；实施批按上条交付链落 main。

## 13. 后续交接：PLAN-036

本节保留 036 规划与交付历史；当前下一项见 §14。

- 前序：035 已交付归档，九条验收复审通过；main 规划基线 512b36f。在录源码漂移、split boot 和套件时序 findings 不是未交付验收。
- **实施状态（2026-10-02）**：T-01..T-05 已完成（execution_done）+ 复审 pass（94e66b7 独立复跑门全绿，F-36-R1..R4 nonblocking 分列）+ merge delivered（账本 v41@本批）。契约冻结件 attachments/036-wiki-link-contract.md（T-01 协调形态+B-1..B-10 执行期定谳）；探针 tests/probe_wiki_link_navigation.mjs 四臂 47 断言；e2e/wiki-link-navigation.spec.ts 八测（E/U/D/S/M/F/B）；resolve_wiki_link 单参只读口（api.at/wsys.at 共享 resolver）；生产接线（app.at OpenWikiLink 协调 handler+editor_store.at NavCommit 同步门/sel_gen/wiki_nav_note+status_bar 独立提示行）；editor-host navigation 案改真实导航；vm 结构基线 v27→v28（state 纯增 10 字段、id 序列零变化）。规范 SD-01..05 落位：wiki-link-navigation 新增+host-capabilities §1.2/§1.3/§3 更正+command-availability §2/§4 缩窄+ARCHITECTURE §4 SD-3601 指针。交付链 9baa301→78e3bc3→6a2689b→efb6da2→4b8690b→本批（直接 main 线性）。
- 仍欠：untitled 源带链接点击导航（引擎输入期解析 B-6）、原生正文点击（B-2）、简称兼容（B-1 归 auto-lang）、caret/reveal、保存来源与动作栏、六命令桥——按负责仓解锁后另立消费片。来源失效确认门的 vm 直派证据缺（MCP 词表无 msg dispatch——门为防御性不变式，e2e+生成面证据在案）。
- 当时下一项：[036 Vue 正文内链导航](../plans/archived/036-wiki-link-navigation.md) r1（新建时 drafting，现 archived/delivered，R-03b2）；5 任务、10 验收、5 规范增量。
- 选择依据：现有公开 `on "open-wiki-link"` 可生成正确监听，隔离真实引擎点击已通过。此前“必须等 B-1 修复”的依赖描述需要缩窄；完整事件名可先消费，简称兼容仍由 auto-lang 修复。第二参是目标锚点而非源身份。
- 范围：只读单目标四级解析、Vue 正文点击、真实完成后记最近文件、未保存源与内存脏目标保护、全部等待期迟到门、正常缺页确认、错误独立可见、锚点不伪报定位。
- 第一任务：T-01 固化缺参归一、源票据、活动选择世代、单 handler 异步流程／Store 同步提交，以及延迟反例；有界原型不能满足时记 blocker，不减少保护验收。
- 规范提议：新增 wiki-link-navigation；修正 host-capabilities 和 command-availability 中的 Vue 链接前置与 native 内部撤销误推论。仅源码证明 native 历史实现存在，真键与各类编辑覆盖仍未补证，宿主命令桥仍缺。
- 其余依赖：保存来源与动作栏、六命令桥、原生正文事件、定位和 Shift；owner／重入门见上游复核。原生事件与锚定位不纳入本片交付承诺。
- 本次只完成规划、依赖审计与隔离点击验证；未改生产源码／canonical Specs／上游，未自动 work/review/merge。

## 14. 后续交接：PLAN-037

本节保留037新建交接；当前 executing／消费核验，下一项规划见§15。

- 前序：036 已 archived/delivered，交付／复审／账本／归档链 bac7905→94e66b7→36e83a9→3ee11a3。当前规划基线 3ee11a3，单一主检出、起始 clean。
- 下一项：[037 VM 原生正文内链导航](../plans/037-native-wiki-link-navigation.md) r1 / drafting，5 任务、10 验收、4 规范增量；对应 R-03b3。选择基于此前对 VM 版支持的关注，不再默认只扩 Vue。
- 依赖复核：native core 仅存链接样式，DocOutput／widget／View／renderer／AURA 尚无目标消息。收尾上游 binary 外部更新为 v0.4.2-2607 / 0688B145…45F33，五环源码指纹仍恒等，未有合格原生供给证据；旧 binary 的 split／时序限制须重新核判。完整事件名只解锁 Vue，不解锁 native 链路。
- 分工：上游 auto-lang 独立 Plan 交付六项供给与真实事件证据；Jade 037 的 T-01 冻结交接、T-02 验收解锁、T-03 共享消费、T-04 原生终态／保护、T-05 定向回归与规范交接。[上游需求包](../upstream/2026-10-native-wiki-link-supply.md) 包含准确路径、指纹与责任门，不替上游占号或批准代码执行。
- 当前 handoff＝blocked，next＝上游正式立项交付，再解锁 T-02；不是立即可做的 Jade 接入功能，也不以有蓝字／计数器／后端响应冒称点击成功。
- 保留缺口：036 的输入期解析／Vue 空白页（空白输入应优先修）、首块点击与 boundary，native split boot、保存来源／动作栏、六命令桥、Shift／reveal。037 只承诺 native merged 加载期链接与 Vue 零回退，不抹除原始未覆盖场景。
- 本次只完成规划和只读检查；未改生产源码、canonical Specs、上游或运行应用／cargo 测试，未自动 work/review/merge。

## 15. 后续交接：PLAN-038

- 用户请求：037快要完成，先规划下一项；规划基线18c278a，已有037 native probe修改保留。没有把037的executing改成完成，未改其文件／未接走其验收。
- 038 双轨快速打开独立弹层（R-05a）已执行落地（T-01..T-04 全门绿 2026-10-09；契约=attachments/038-quick-open-contract.md；F-038-R1 VM Escape/Tab 键程单列上游）。下一项：038 独立复审（auto-plan-review）。
- 选择依据：现有Ctrl+P通过FindOpen(files)在右栏展开，与全文共find_q；隐藏右栏的小窗口会丢入口。独立弹层是高频导航改进，可复用033目录，不等原生链接通道或完整编辑器命令桥。
- 产品行为：三入口同弹层，立即输入、Enter开清楚高亮首选、Tab按钮/Enter及鼠标指定路径、Escape/取消；快开查询与全文/标签/反链开态隔离，取消不改正文与草稿，只有真实开页成功才关闭/记最近文件；失败与迟到拒绝可验证。
- 双轨方案：已有dialog/input/button，Command家族Spec的VM iced:none不能当供给已支持。焦点/关态/无文档同步提交先做有界T-01；Vue1280/360、VM1024/640核验，不承诺全应用侧栏响应式或箭头遍历。
- 实施顺序：T-01可隔离原型，T-02起须037共享生产写面收口并复基；未来若037仍休止，明确其准确状态并保持已交付基础行为，不将未完成点击验收算绿。
- 后续候选：R-05b全库左栏与当前页右栏重排；全局快捷键Shift、保存、命令、位置及输入期/空白页继续按原负责仓推进，不预占正式号。
- 本次仅规划／只读检查与路线图更新，未改应用、canonical、上游或037 WIP；未自动执行或跑应用测试。
