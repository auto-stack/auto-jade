# AutoJade 体验差距分析与二期演进路线（对标 Obsidian + 飞书文档 / Notion）

2026-12-25 · 基线：[default-editor-final-report.md](default-editor-final-report.md)（PLAN-041～057 全部归档）· 架构锚：[ARCHITECTURE.md](../ARCHITECTURE.md#default-editor-design)

---

## 一、产品北标校正（2026-12-25 用户确认）

早期 SD-405（2026-09-22）曾将编辑体验短期表述为“对标 Typora”。经过 PLAN-041～057 落地与用户复核，现正式明确 AutoJade 的双核定位：

1. **知识库工作台维度 —— 对标 Obsidian**：本地优先（`.md` / `.ad` 双格式零锁死）、双链与块锚点网络、快速打开与命令中心、分屏与结构化属性、高阶检索与可回退本地安全存储。
2. **所见即所得编辑维度 —— 对标 飞书文档 / Notion（块级编辑器），而非 Typora 行内 Live Preview**：
   - `auto-down`（`EngineEditor.vue`）从架构起点即采用**类飞书/Notion 的块级模型（Block Model）**，且已具备 10 类独立块级 Widget（`CalloutBlockWidget`、`CodeBlockWidget`、`TableBlockWidget`、`ListBlockWidget`、`BlockquoteBlockWidget`、`MathBlockWidget`、`MermaidBlockWidget`、`DetailsBlockWidget`、`EmbedBlockWidget`、`QueryBlockWidget`）及 `SlashMenu`、`BubbleMenu`、`CodeBlockMenu`。
   - **关键约束（承接 PLAN-042 / PLAN-052 红线）**：飞书/Notion 块级编辑器的所有写入操作（块内文字编辑、格式标注、`/` 插块、手柄拖拽重排、块类型转换、任务勾选、表格与代码块编辑）**必须严格走 UTF-8 字节区间无损补丁（`SrcPatch`）**，严禁回退到破坏未编辑段落、YAML Frontmatter、换行符与双链原文的整文重序列化（`serialize()`）。

---

## 二、现状基线与核心差距矩阵

### 2.1 已交付优势（地基已稳）
- **文件与数据安全**：PLAN-042～055 建成 UTF-8 原文范围层、Linux `RENAME_EXCHANGE` 版本化原子保存、冲突对比与排他另存、崩溃草稿恢复、独立本地版本历史与双栏差异、相对图片与 `O_EXCL` 附件管理、14,735 项自动化断言/单测验证通过。
- **性能与基础布局**：PLAN-051 达成 200 页语料冷开 P95 450–462 ms、热开 32.6–48.4 ms、100 KiB 键入 22.95 ms；PLAN-056 完成左右栏归属分离、专注模式与 640×480 窄窗抽屉。

### 2.2 四维差距清单

| 维度 | 现状实勘（代码位置） | 对标标杆与关键差距 |
| --- | --- | --- |
| **1. 界面优雅度与写作壳质感** | `src/front/app.at` 顶部堆叠 4 层 Chrome（menubar + 3 文字按钮 + toolbar + tab + 模式条）；侧栏调宽采用 `- 240px +` 机械按钮（`app.at:2514-2531`）；文件树/标签无右键菜单与拖拽移动；`status_bar.at` 常驻暴露 `修订 #N`、`单一撤销历史`、`docs: N` 等工程调试词，缺字数与行:列；无阅读行宽居中、排版设置与柔和过渡动效；Unicode 符号（`☰`/`×`/`-`/`+`）与 Lucide 图标混用。 | **对标 Obsidian + 飞书文档极简外壳**：需要融合顶栏与左侧极简图标栏（Ribbon）、1px 隐形可拖拽分割线（Drag Sash）、文件树/标签右键菜单与拖拽移动、作家态状态栏（字数/字符数/阅读时长/行:列/编码）、居中舒适行宽（`720px`）与字体/字号/行高自定义、统一图标与缓动动效。 |
| **2. 飞书 / Notion 块级无损富文本编辑** | `EngineEditor.vue` 的 `losslessMode: true` 分支（PLAN-052）目前仅开放**普通标题与普通段落纯文本**；其余 10 类已建好的块级组件全部被锁为 `🔒 只读保护` 预览卡片；无块悬停左侧操作手柄（`+` 插块 / `⋮⋮` 拖拽与块菜单）、无 lossless 态 `/` 斜杠菜单、无选区浮动格式条（Bubble Menu）、无无损块转换（Turn Into）、无无损任务勾选/列表/引用/Callout/代码块/表格编辑。 | **对标飞书文档 / Notion 核心交互**：在零整文重序列化（`SrcPatch`）红线下，提供块级悬浮手柄（`+` 插入 / `⋮⋮` 拖拽重排 & 转换/复制/删除菜单）、`/` 斜杠命令面板、选区浮动格式条（加粗/斜体/删除线/行内代码/高亮/链接）、以及按块类型逐批开放无损局部补丁（列表与任务勾选 → 引用与 Callout → 代码块与语言切换 → 表格行列与单元格 → LaTeX/Mermaid 块与折叠块）。 |
| **3. Obsidian 知识库效率工作流** | 仅有 `Ctrl+P` 快速打开文件；编辑态输入 `[[` 或 `#` 无自动补全；无 `Ctrl+Shift+P` 统一命令面板；不支持分屏（Split Panes）与标签拖拽/固定；无双链/反链悬停预览与 `![[嵌入]]` 实时转嵌；Frontmatter 仅有弹窗表单（`Ctrl+I`），无正文顶部结构化 Properties 卡片；全文检索不支持正则、`path:`/`tag:` 算子与跨文件替换；无多 Vault 切换、图谱（Graph View）、白板（Canvas）与模板变量。 | **对标 Obsidian 高频生产力**：优先补齐日常写作最高频链路——`[[`（含 `#标题`/`^块`）与 `#标签` 实时补全、`Ctrl+Shift+P` 命令面板、左右分屏与同步滚动、悬停预览与 `![[嵌入]]`、正文顶部结构化 Properties 卡片与检索算子；图谱/白板/多 Vault 作为后续增强。 |
| **4. 出版导出、原生闭环与工程治理** | 仅支持原文副本导出；出版排版已另建 `auto-pub`（及 `auto-down` 出版原型 `doc-wire v2` + Typst 0.15.1），但尚未按 AutoOS ACS 体系与 `auto-jade` 双向互通；35 项 `--desktop-only` 原生桌面验收与 T-03 真实 5×10 试用待外部闭环；`app.at`（9k+ 行）与 `editor_store.at`（6.1k 行）单文件巨石债务重。 | **双应用并存 + ACS 能力互供**：不合并 App、不在 `auto-jade` 重复造 PDF 排版引擎；改为 `auto-jade` 消费 `auto-pub` 的 `publishing` Capability/APE（未装时优雅降级），同时将 `auto-jade` 编辑器核心抽为可嵌入的 `JadeEditor Brick`（支持双向块定位）反哺 `auto-pub`，并顺势拆解前端巨石文件。 |

---

## 三、二期演进实施路线（PLAN-058 ～ PLAN-061）

遵循「先收整外壳与交互质感 → 打通飞书/Notion 块级无损富文本 → 补齐 Obsidian 知识库效率三件套 → 按 ACS 体系打通 `auto-jade` ↔ `auto-pub` 双向能力并拆分模块化组件」的演进顺序，全系列继续遵守 **单一计划只跑本案定向验收（每案无头 ≤10 s）** 与 **零静默改写原文** 红线。

| 计划 | 优先级 / 前置 | 牵头仓 | 核心目标与交付判据 | 当前状态 |
| --- | --- | --- | --- | --- |
| <a id="plan-058"></a>[PLAN-058 · 现代写作壳重塑与界面优雅度抛光](../plans/archived/058-writing-shell-and-ui-polish.md) | P1 · 基线 057 | auto-jade、auto-ui | 收拢顶栏与极简 Ribbon，以 **1px 可拖拽分割线** 取代 `- 240px +` 按钮，补齐文件树/标签页**右键上下文菜单**与拖拽移动，状态栏去工程词改为**字数/字符数/阅读时长/行:列**，新增**舒适行宽居中（720px）与排版设置**、统一 Lucide 图标与柔和过渡动效。 | 已归档交付 5/5（2026-12-25，[评审](../reviews/PLAN-058-review.md) pass） |
| <a id="plan-059"></a>[PLAN-059 · 飞书 / Notion 风格块级无损富文本编辑器](../plans/archived/059-block-lossless-rich-editor.md) | P1 · 058 | auto-down、auto-jade、auto-ui | 基于 UTF-8 字节区间 `SrcPatch`（零整文重序列化），为无损富文本模式接入**块悬停手柄（`+` 插块 / `⋮⋮` 拖拽重排与块菜单）**、**`/` 斜杠命令面板**、**选区浮动格式条（Bubble Menu & 快捷键）**，并分批开放**任务清单勾选、有序/无序列表、引用与 Callout、代码块（含语言切换）与表格单元格**的无损块级局部编辑与转换，保持跨模式单一撤销历史。 | 已归档交付 5/5（2026-12-25，[评审](../reviews/PLAN-059-review.md) pass） |
| <a id="plan-060"></a>[PLAN-060 · Obsidian 知识库效率工作流（补全、命令面板、分屏与属性卡）](../plans/archived/060-pkm-efficiency-workflow.md) | P2 · 058、059 | auto-jade、auto-down、auto-ui | 交付编辑器 `[[` 双链（含 `#标题`/`^块`）与 `#标签` 实时自动补全、`Ctrl+Shift+P` 统一命令面板、**左右分屏与标签拖拽/固定**、双链悬停预览、正文顶部结构化 **Properties 卡片**与 `path:`/`tag:`/正则检索增强。 | 已归档交付 5/5（2026-12-25，[评审](../reviews/PLAN-060-review.md) pass） |
| <a id="plan-061"></a>[PLAN-061 · 出版能力消费口（`publishing`）、`JadeEditor Brick` 抽取与前端模块化](../plans/archived/061-publishing-capability-and-editor-brick.md) | P2 · 060 | auto-jade | 遵循 AutoOS ACS（[契约](../specs/publishing-and-editor-brick.md)）：在 `auto-jade` 落地 `publishing` Capability 消费口（`src/back/publishing.at` + `PublishExport Brick` + APE 扩展声明，支持无提供方优雅降级、带 `base_dir` 脏快照只读导出与「在 AutoPub 中精排」交接），并从 `app.at` 抽取可被 `auto-pub` 复用的 `JadeEditor Brick`（含双向 `reveal_block_id` 定位高亮）与独立子组件模块。 | 已归档交付 5/5（2026-12-25，[评审](../reviews/PLAN-061-review.md) pass；待 `auto-pub` 侧联合装配） |

### 关键架构约束（二期不可退让红线）
1. **无损字节保真优先**：PLAN-059 的任何块级插入、删除、拖拽换序、块转换或格式包裹，必须通过计算精确 UTF-8 字节半开区间的 `SrcPatch` 回写原文，未操作块逐字节恒等（含 BOM、YAML、CRLF、双链与尾行）。
2. **兼容既有 041–057 验收契约**：PLAN-058 界面重构保留既有核心菜单/快捷键/数据隔离与状态语义，不破坏 PLAN-044 冲突门、PLAN-050 独立单文件、PLAN-055 历史隔离与 PLAN-056 专注/窄窗安全边界；`vendor/themes` 保持零修改。
3. **块编辑器 ≠ 放弃源码模式**：源码模式与块级无损富文本模式共享同一原文缓冲、同一修订号与同一撤销栈，随时一键往返且零重序列化。
