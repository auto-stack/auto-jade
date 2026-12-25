# AutoJade 三期架构与演进路线：超越 Obsidian 与 Notion 的下一代本地知识库工作台

2026-12-25 · 前序完成基线：PLAN-001～061 全部归档交付 · 架构锚：[ARCHITECTURE.md](../ARCHITECTURE.md#default-editor-design)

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

## 二、三期实施路线（PLAN-062 ～ PLAN-065）

| 计划 | 优先级 / 前置 | 牵头仓 | 核心目标与超越点 | 当前状态 |
| --- | --- | --- | --- | --- |
| <a id="plan-062"></a>[PLAN-062 · 可操作知识图谱（全局 + 局部星图）与双链网络分析](../plans/archived/062-interactive-knowledge-graph.md) | P1 · 基线 061 | auto-jade | **超越 Obsidian 毛线球图谱**：原生 Canvas/SVG 力导向交互图谱（`Ctrl+G` 全局图谱 + 右栏实时同步**局部 1/2 跳星图**），支持按目录/标签/格式自动聚类着色、节点度数缩放、悬停 1 跳邻域高亮、孤立节点与核心枢纽筛选，以及**直接点击悬空幽灵节点原地建页**，零写盘零外网。 | ✅ 已完成归档 |
| <a id="plan-063"></a>[PLAN-063 · AutoBase 本地可编辑多维数据库视图（表格 / 看板 / 画廊）](../plans/archived/063-autobase-editable-views.md) | P1 · 062 | auto-jade | **同时超越 Notion 数据库与 Obsidian 只读 Dataview**：直接将本地 `.md`/`.ad` 文件集合投影为可编辑 **表格视图**、**拖拽看板视图（按 `status` 等属性分栏）** 与 **画廊卡片视图**；单元格编辑与看板拖拽换列通过 PLAN-044 原子写回且**仅改 `[0, fmEnd)` Frontmatter，正文 100% 逐字节恒等**；支持多条件筛选、排序、看板内新建记录与视图配置独立持久化。 | ✅ 已完成归档 |
| <a id="plan-064"></a>[PLAN-064 · 实时块级转嵌（`![[...]]`）、智能模板引擎与书签系统](../plans/archived/064-transclusion-templates-bookmarks.md) | P1 · 063 | auto-jade | **融合 Notion 同步块与 Obsidian 转嵌/模板**：支持 `![[文档]]`、`![[文档#标题]]`、`![[文档#^块]]` 实时转嵌卡片（含循环引用防护、优先读内存脏缓冲实现类 Notion 同步块联动与一键跳源）；支持 `templates/` 文件夹与动态变量（`{{date}}`/`{{time}}`/`{{title}}`/`{{folder}}`）+ 今日笔记自动套用模板；新增独立持久化的**书签收藏夹**（支持收藏文档与 `#锚点`）。 | ✅ 已完成归档 |
| <a id="plan-065"></a>**PLAN-065 · 本地优先 AI 知识副驾驶（AutoAI ACS 消费口 + Diff 审查无损应用）** | P2 · 064 | auto-jade、auto-ai | 按 AutoOS ACS 消费 `auto-ai` 能力：基于当前文档与 1 跳链接邻域问答、摘要与标签建议，所有 AI 改写必须经双栏 Diff 确认后以单笔可撤销 UTF-8 字节区间 `SrcPatch` 应用，未配置时零联网优雅降级。 | 候选规划（后续批次） |

### 三期不可退让红线
1. **本地纯文本单一事实源**：AutoBase 数据库、知识图谱、转嵌与模板绝不引入封闭二进制库，全部以标准 `.md`/`.ad` 文件与 YAML Frontmatter 为唯一事实源；视图/书签偏好隔离落于 `<user_data_dir>/`。
2. **逐字节无损与 044 原子保存**：数据库批量改属性、看板拖拽改状态、模板插入均严格保持未编辑正文逐字节恒等（含 BOM/CRLF/双链）并走版本校验防并发覆盖。
3. **定向验收纪律**：每案仅在 `tests/default-editor/NNN/` 新增无头验收套件（每案 `wallMs <= 10000 ms`）并做独立终审与视觉截图核验，不破坏前序门禁。
