# AutoJade 三期架构与演进路线：超越 Obsidian 与 Notion 的下一代本地知识库工作台

2026-12-26 · 已完成交付归档基线：PLAN-001～076 全部归档交付（`src/front/app.at` = 9258 行）· 架构锚：[ARCHITECTURE.md](../ARCHITECTURE.md#default-editor-design)

---

## 一、为什么 AutoJade 有机会同时超越 Obsidian 与 Notion

经过 PLAN-041～061 建设，AutoJade 已集齐两大阵营的核心地基：
- **比 Notion 更安全、更快、零锁定**：本地纯文本 `.md`/`.ad`、UTF-8 原文字节区间无损编辑、原子版本保存与冲突检测、草稿恢复与本地版本历史、200 页冷开 450ms / 键入 23ms。
- **比 Obsidian 更现代的块级编辑与出版扩展**：飞书/Notion 风格块级无损富文本（`+`/`⋮⋮` 手柄、拖拽重排、`/` 斜杠菜单、Bubble Menu、交互式待办/Callout/代码/表格）、极简写作壳与 AutoOS ACS 出版能力双向互供。

而当前 Obsidian 与 Notion 各自存在**结构性天花板**：
1. **Obsidian 的天花板**：图谱沦为“毛线球”缺乏可操作的知识洞察；没有原生可编辑结构化数据库（Dataview 是只读且需手写代码）；块级编辑与模板联动割裂。
2. **Notion 的天花板**：云端私有 JSON 锁定、离线与大文档卡顿、缺乏双向链接与局部知识网络探索、无法与本地 Git / Markdown 生态无损共生。

AutoJade 三期的破局点就是**在“本地纯文本逐字节无损”的单一事实源之上，把 Obsidian 的图谱/双链/转嵌 与 Notion 的可编辑多维数据库/同步块/智能模板融合为原生一体体验**。

---

## 二、三期至七期演进路线（PLAN-062 ～ PLAN-076，全部已交付归档）

| 计划 | 优先级 / 前置 | 牵头仓 | 核心目标与超越点 | 当前状态 |
| --- | --- | --- | --- | --- |
| <a id="plan-062"></a>[PLAN-062 · 可操作知识图谱（全局 + 局部星图）与双链网络分析](../plans/archived/062-interactive-knowledge-graph.md) | P1 · 基线 061 | auto-jade | **超越 Obsidian 毛线球图谱**：原生 Canvas/SVG 力导向交互图谱（`Ctrl+G` 全局图谱 + 右栏实时同步**局部 1/2 跳星图**），支持按目录/标签/格式自动聚类着色、节点度数缩放、悬停 1 跳邻域高亮、孤立节点与核心枢纽筛选，以及**直接点击悬空幽灵节点原地建页**，零写盘零外网。 | ✅ 已完成归档 |
| <a id="plan-063"></a>[PLAN-063 · AutoBase 本地可编辑多维数据库视图（表格 / 看板 / 画廊）](../plans/archived/063-autobase-editable-views.md) | P1 · 062 | auto-jade | **同时超越 Notion 数据库与 Obsidian 只读 Dataview**：直接将本地 `.md`/`.ad` 文件集合投影为可编辑 **表格视图**、**拖拽看板视图（按 `status` 等属性分栏）** 与 **画廊卡片视图**；单元格编辑与看板拖拽换列通过 PLAN-044 原子写回且**仅改 `[0, fmEnd)` Frontmatter，正文 100% 逐字节恒等**；支持多条件筛选、排序、看板内新建记录与视图配置独立持久化。 | ✅ 已完成归档 |
| <a id="plan-064"></a>[PLAN-064 · 实时块级转嵌（`![[...]]`）、智能模板引擎与书签系统](../plans/archived/064-transclusion-templates-bookmarks.md) | P1 · 063 | auto-jade | **融合 Notion 同步块与 Obsidian 转嵌/模板**：支持 `![[文档]]`、`![[文档#标题]]`、`![[文档#^块]]` 实时转嵌卡片（含循环引用防护、优先读内存脏缓冲实现类 Notion 同步块联动与一键跳源）；支持 `templates/` 文件夹与动态变量（`{{date}}`/`{{time}}`/`{{title}}`/`{{folder}}`）+ 今日笔记自动套用模板；新增独立持久化的**书签收藏夹**（支持收藏文档与 `#锚点`）。 | ✅ 已完成归档 |
| <a id="plan-065"></a>[PLAN-065 · 本地优先 AI 知识副驾驶（AutoAI `aaid` ACS 消费口 + 双栏 Diff 无损应用）](../plans/archived/065-local-ai-knowledge-copilot.md) | P1 · 064 | auto-jade | **超越云端 Notion AI 与碎片插件**：按 AutoOS ACS 消费本地 `auto-ai-daemon`（`aaid`）canonical 网关（零密钥托管、非回环 SSRF 拦截、未启动时纯本地离线摘要/行动项/标签回退）；支持透明展示当前文档 + 1 跳邻域引用上下文，所有 AI 改写必须经行级 Diff 审查与 `doc_rev` 门禁确认后以单步 `Ctrl+Z` 可撤销事务应用。 | ✅ 已完成归档 |
| <a id="plan-066"></a>[PLAN-066 · AutoCanvas 无限空间白板（开放 JSON Canvas 1.0 + 图谱一键入画布）](../plans/archived/066-autocanvas-spatial-whiteboard.md) | P1 · 065 | auto-jade | **补齐 Notion 缺失的白板并超越 Obsidian Canvas**：原生支持标准纯文本 `*.canvas`（PLAN-044 原子保存），提供无限点阵缩放平移画布、文本卡/实时脏预览文档卡/分组框/带标签有向连线、一键「从 1 跳知识图谱导入白板」与「文本卡排他升格为独立 `.ad` 笔记」。 | ✅ 已完成归档 |
| <a id="plan-067"></a>[PLAN-067 · 知识网络自愈中心（未链接提及一键转双链 + 周期日历 + 健康巡检）](../plans/archived/067-unlinked-mentions-calendar-vault-health.md) | P1 · 066 | auto-jade | **将 Obsidian 装机量前三刚需原生无损化**：右栏反链内置「未链接提及」扫描（严格跳过 FM/代码块/已有链接）并支持 UTF-8 字节级无损一键转为 `[[双链]]`；内置交互周期月历与周记（`YYYY-Www`）排他套模板创建；新增知识库健康巡检仪表盘治理断链、孤页、缺失属性与重名歧义。 | ✅ 已完成归档 |
| <a id="plan-068"></a>[PLAN-068 · 混合相关性检索引擎（BM25 + 结构化算子）与跨文件安全批量替换](../plans/archived/068-hybrid-search-and-safe-replace.md) | P1 · 067 | auto-jade | **超越 Obsidian 朴素子串搜与 Notion 云搜**：本地 CJK/英文 BM25 多字段加权检索 + 9 类结构化算子（`path:`/`tag:`/`status:`/`priority:`/`has:tasks`/`-exclude`/`"phrase"`）+ 跨文件预览式四重校验安全批量替换（脏标签禁选、跳过 FM/代码块、PLAN-044 原子写回）。 | ✅ 已完成归档 |
| <a id="plan-069"></a>[PLAN-069 · AutoTasks 全局待办任务中心（1 字节无损原地勾选写回）](../plans/archived/069-autotasks-global-checklist-hub.md) | P1 · 068 | auto-jade | **终结 Obsidian 插件碎片并超越 Notion 数据库任务**：自动聚合全库 `- [ ]` 清单（解析截止日期/优先级/标签），支持分栏筛选与今日快速收集，勾选写回经四重校验**仅改 `[ ]` ↔ `[x]` 精确 1 字节**，其余正文与 BOM/CRLF 100% 逐字节恒等。 | ✅ 已完成归档 |
| <a id="plan-070"></a>[PLAN-070 · AutoSlides 沉浸式演示模式与交互式文档思维导图视图](../plans/archived/070-autoslides-and-mindmap-view.md) | P1 · 069 | auto-jade | **打通「思考 → 沉淀 → 表达」六维一体闭环**：任意 `.md`/`.ad` 零写盘实时投影为全屏暗/亮幻灯片演示（支持脏缓冲实时同步、`O` 缩略图总览、`N` 演讲备注）与交互式 SVG 思维导图（折叠展开 + 点击节点瞬间精准定位源码行）。 | ✅ 已完成归档 |
| <a id="plan-071"></a>[PLAN-071 · AutoPulse 知识库全景统计与 365 天写作热力图仪表盘](../plans/archived/071-autopulse-heatmap-vault-analytics.md) | P1 · 070 | auto-jade | **一站式写作复盘与知识洞察**：纯只读零写盘聚合 365 天 GitHub 风格活跃写作热力图、连续打卡天数（Streak）、全库字数/链接/待办完成率、目录分布、可点击联动检索的高频标签云与 Top 知识枢纽。 | ✅ 已完成归档 |
| <a id="plan-072"></a>[PLAN-072 · AutoMigrate 资产迁移、离线静态 HTML 知识站导出与孤儿附件清理](../plans/archived/072-automigrate-import-static-site-assets.md) | P1 · 071 | auto-jade | **进得来、出得去、理得清的知识资产主权**：Notion/Markdown 智能导入（自动剥离 32 位 Hex UUID + 转 `[[双链]]` + 排他零覆写）、免费离线静态 HTML 知识站一键导出（含导航/搜索/反链/明暗主题）及 `assets/` 孤儿附件可逆移入回收站。 | ✅ 已完成归档 |
| <a id="plan-073"></a>[PLAN-073 · AutoFlash 卡片盒与本地隔离 SM-2 间隔重复复习引擎](../plans/archived/073-autoflash-spaced-repetition-cards.md) | P1 · 072 | auto-jade | **超越 Obsidian 污染原文档的闪卡插件**：零侵入抽取 `Q :: A`（避开 Rust `std::fs`）与 `==挖空==` 卡片，SM-2 复习进度 100% 隔离存 `<user_data_dir>/flashcards-sm2.json`（工作区与文档零写入），提供 `Space` 翻卡、`1-4` 快捷键评分与跳源定位。 | ✅ 已完成归档 |
| <a id="plan-074"></a>[PLAN-074 · AutoSnap 知识库级内容寻址快照与可视化多文件 Diff 时间轴](../plans/archived/074-autosnap-vault-snapshots-diff.md) | P1 · 073 | auto-jade | **超越 Notion 付费单页历史与 Obsidian 脆弱 Git 插件**：零外部依赖纯本地 SHA-256 内容寻址去重快照（`.auto-jade/snapshots/v1/`）、跨文档多文件实时 Diff 时间轴，以及经 PLAN-044/055 原子保护的「恢复为新副本」与「安全覆盖恢复」。 | ✅ 已完成归档 |
| <a id="plan-075"></a>[PLAN-075 · AutoCite 本地学术书目库（BibTeX / CSL-JSON）、`[@citekey]` 补全与参考文献引擎](../plans/archived/075-autocite-bibtex-citations-library.md) | P1 · 074 | auto-jade | **补齐 Notion 零学术引文短板并终结 Obsidian 三插件拼装**：纯文本 `.bib`/`.csl.json` 与 `citekey:` 文献笔记联合索引，支持 GB/T 7714-2015 / APA 7th / IEEE 实时渲染、`[@citekey]` 补全悬停与反链溯源，并与 AutoPub 出版生态无缝衔接。 | ✅ 已完成归档 |
| <a id="plan-076"></a>[PLAN-076 · AutoQuery 文档内嵌实时动态查询块（```` ```autoquery ```` 活视图 + 无代码查询构建器）](../plans/archived/076-autoquery-live-embedded-queries.md) | P1 · 075 | auto-jade | **超越 Obsidian Dataview 手写脚本与 Notion 云端锁定嵌入库**：声明式纯文本 ```` ```autoquery ```` 块在预览/阅读/分屏中零写盘实时水合为交互式表格/清单/任务/KPI 指标卡，并内置无代码可视化构建器与单步可撤销插入。 | ✅ 已完成归档 |

### 三期不可退让红线
1. **本地纯文本单一事实源**：AutoBase 数据库、知识图谱、转嵌与模板绝不引入封闭二进制库，全部以标准 `.md`/`.ad` 文件与 YAML Frontmatter 为唯一事实源；视图/书签偏好隔离落于 `<user_data_dir>/`。
2. **逐字节无损与 044 原子保存**：数据库批量改属性、看板拖拽改状态、模板插入均严格保持未编辑正文逐字节恒等（含 BOM/CRLF/双链）并走版本校验防并发覆盖。
3. **定向验收纪律**：每案仅在 `tests/default-editor/NNN/` 新增无头验收套件（每案 `wallMs <= 10000 ms`）并做独立终审与视觉截图核验，不破坏前序门禁。
