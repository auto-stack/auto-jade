# AutoJade v0.6.0 Release Notes

- **Version**: `v0.6.0`
- **Release Date**: `2026-12-27`
- **Previous Baseline Tag**: `v0.5.0` (`5fb1e9e`, 2026-10-12)
- **Scope**: 240 commits · 37 delivered & independently T-04 reviewed plans (`PLAN-040` – `PLAN-076`, plus `jade.ref-intake/1`)
- **Changelog**: [CHANGELOG.md](../../../CHANGELOG.md)

---

## 1. 版本号确定说明（为什么是 `v0.6.0`）

1. **严格语义化单调递增**：本仓远端既有发行基线标签为 **`v0.5.0`**（2026-10-12，PLAN-039 收口基线），任何 `0.1.x` / `0.2.x` 都会低于既有标签；`v0.6.0` 严格遵循 SemVer 递进。
2. **与 `autostack` 生态里程碑对齐**：兄弟仓（`auto-lang`、`auto-ui`、`auto-down`、`auto-os`、`auto-explorer`）当前均处于 **`v0.6`** 系列周期，统一使用 `v0.6.0` 保持家族版本一致。
3. **诚实反映工程阶段**：相较 `v0.5.0`，AutoJade 已完成从基础 `.ad` 编辑器到「本地纯文本无损 + 飞书/Notion 块级编辑 + 超越 Obsidian/Notion 知识库工作台」的代际跃升（`PLAN-041`–`076` 全量交付并通过独立 T-04 终审与对抗探针），同时保留 `v1.0.0` 给后续独立桌面安装包与物理桌面实机用户试用签署（`T-03`）。

---

## 2. 核心里程碑能力一览

### 一、默认编辑器可靠地基（`PLAN-041` – `PLAN-057`）
- **统一 Rust `a2r` 后端与 UTF-8 逐字节无损底座**：`.md` / `.ad` 双格式统一编目，严格保留 BOM、YAML Frontmatter、CRLF/LF 与末尾空行；Linux `RENAME_EXCHANGE` 原子版本保存（`expected_version` 乐观锁与冲突比较对话框）；隔离草稿检查点与单文档本地版本历史（PLAN-055）。
- **完整编辑与阅读体验**：中文 IME 单步撤销、独立文内查找替换（`Ctrl+F`/`Ctrl+H`）、相对图片排他附件落盘、修订绑定大纲与只读阅读模式（`Ctrl+Shift+E`）、三栏自适应布局/专注模式（`Ctrl+Shift+J`）/窄窗抽屉、独立单文件模式与 `Ctrl+Shift+S` 另存为、200 页增量索引性能预算（冷开 P95 450 ms / 键入 P95 23 ms）。

### 二、现代写作壳、块级富文本与跨应用能力（`PLAN-058` – `PLAN-061`）
- **现代极简壳与排版**（`PLAN-058`）：40px 图标 Ribbon、隐形可拖拽分割线、文件树/标签右键菜单、CJK+英文实时字数与 `行, 列` 状态栏、720px 舒适阅读行宽与排版设置。
- **飞书 / Notion 风格块级无损富文本**（`PLAN-059`）：悬停 `+`/`⋮⋮` 块手柄、拖拽重排、`/` 12 类斜杠命令菜单、选区浮动格式条 Bubble Menu 及交互式待办/Callout/代码/表格，所有变更仅以 UTF-8 字节区间 `SrcPatch` 回写，零整文重序列化。
- **效率工作流与出版桥接**（`PLAN-060`–`061`）：`Ctrl+Shift+P` 统一命令面板、`[[`/`#` 自动补全、`Ctrl+\` 左右分屏同步滚动、固定标签、双链悬停预览、顶部 Properties 属性卡，以及 `AutoPub` ACS 出版导出桥接与可嵌入 `JadeEditor Brick`。

### 三、超越 Obsidian 与 Notion 的知识工作台（`PLAN-062` – `PLAN-076`）
| 能力模块 | 快捷键 / 入口 | 核心亮点 |
| --- | --- | --- |
| **知识图谱**（`PLAN-062`） | `Ctrl+G` / 右栏 | 全局力导向交互图谱 + 右栏 1/2 跳局部星图、聚类着色、幽灵节点原地安全建页 |
| **AutoBase 多维数据库**（`PLAN-063`） | `Ctrl+Shift+K` | 本地 `.md`/`.ad` 投影为可编辑表格 / 拖拽看板 / 画廊，仅改 Frontmatter、正文逐字节恒等 |
| **块级转嵌、模板与书签**（`PLAN-064`） | `Ctrl+Shift+T` / 左栏 | `![[...]]` 实时转嵌（优先内存脏缓冲、防环路）、动态变量模板与独立书签夹 |
| **本地 AI 知识副驾驶**（`PLAN-065`） | `Ctrl+Shift+I` / 右栏 | 本地 `aaid` ACS 消费口（零密钥、SSRF 拦截、离线回退）、行级 Diff 审查与单步 `Ctrl+Z` 撤销 |
| **AutoCanvas 空间白板**（`PLAN-066`） | `Ctrl+Shift+C` | 开放 JSON Canvas 1.0（`*.canvas`）无限画布、一键导入 1 跳图谱、思考卡升格为独立 `.ad` 笔记 |
| **知识网络自愈中心**（`PLAN-067`） | `Ctrl+Shift+D` / 反链 | 未链接提及 UTF-8 字节级转 `[[双链]]`、周期月历与周记（`YYYY-Www`）、知识库健康巡检 |
| **混合检索与安全批量替换**（`PLAN-068`） | `Ctrl+Shift+H` | 本地 CJK/英文 BM25 + 9 类结构化算子 + 四重校验跨文件原子批量替换 |
| **AutoTasks 全局待办**（`PLAN-069`） | `Ctrl+Shift+L` | 全库 `- [ ]` 聚合、今日快速收集，勾选原地仅改精确 1 字节（`[ ]` ↔ `[x]`） |
| **AutoSlides & 思维导图**（`PLAN-070`） | `Ctrl+Shift+M` / 大纲 | 零写盘全屏幻灯片演示（实时同步脏稿、备注/总览）与交互式 SVG 思维导图跳行定位 |
| **AutoPulse 写作热力图**（`PLAN-071`） | `Ctrl+Shift+U` | 纯只读 365 天活跃热力图、连续打卡 Streak、字数/待办率、联动检索标签云与 Top Hubs |
| **AutoMigrate 迁移与静态站**（`PLAN-072`） | 文件菜单 / Ribbon | Notion/Markdown 智能导入、零依赖离线静态 HTML 知识站导出、SHA-256 校验可逆清理孤儿附件 |
| **AutoFlash 隔离闪卡**（`PLAN-073`） | `Ctrl+Shift+R` | 零正文污染抽取 `Q :: A` 与 `==挖空==`，定点 SM-2 进度完全隔离于 `<user_data_dir>/flashcards-sm2.json` |
| **AutoSnap 整库快照**（`PLAN-074`） | `Ctrl+Shift+Y` | 零 `.git` 依赖 SHA-256 去重内容寻址快照、多文件可视化 Diff 与 PLAN-044/055 安全恢复 |
| **受权引用接入 API**（`PLAN-074`） | `/api/ref-intake/1/*` | 面向 `AutoReader` 等外部受权应用的授权、幂等引用接收、回执查询与撤销契约 |
| **AutoCite 学术书目库**（`PLAN-075`） | `Ctrl+Shift+Q` | `.bib` / `.csl.json` / 文献笔记联合索引，原生 GB/T 7714-2015 / APA 7th / IEEE 渲染、`[@` 补全与悬停卡 |
| **AutoQuery 活查询块**（`PLAN-076`） | `Ctrl+Shift+X` | 纯文本 ```` ```autoquery ```` 块零写盘并发水合为表格/清单/任务/KPI 活卡片 + 无代码可视化构建器 |

---

## 3. 质量与验证摘要

- **全量独立终审（T-04）**：`PLAN-041` – `PLAN-076` 全部经独立只读子代理终审通过并归档至 `docs/plans/archived/`，对应独立评审报告均留存于 `docs/reviews/`。
- **对抗安全与稳定性探针**：覆盖工作区规范非软链校验、路径穿越拦截、BOM+CRLF 逐字节保真、脏标签防覆写、XSS/危险协议拦截、焦点与快捷键隔离、损坏 JSON/manifest/blob 安全降级及全套 16 浮层双向互斥。
- **合并联调验证**：在合并 `origin/main` 的 `jade.ref-intake/1` 后，重新完整编译 Rust 后端并联合跑通 `jade.ref-intake/1`（3/3，43 断言）、`074` AutoSnap（62/62）、`075` AutoCite（82/82）与 `076` AutoQuery（77/77）。
- **代码健康度**：`src/front/app.at` 维持 `9258` 行（低于 `9700` 行上限），`vendor/themes` 零篡改。

---

## 4. 已知边界与运行说明

- **交付形态**：`v0.6.0` 为源码里程碑版本（需配合 `autostack` 同代工具链与兄弟仓构建运行，详见 [README.cn.md](../../../README.cn.md#从源码运行)）。独立平台二进制安装包与物理桌面实机 5 人×10 工作日试用签署（`T-03`）归属后续 `v1.0.0` GA 门禁。
- **待上游门禁计划**：[docs/plans/058-authorized-knowledge-query-and-reveal.md](../../plans/058-authorized-knowledge-query-and-reveal.md)（AutoLookup 跨应用联调）仍等待外部 Windows-x64 / AutoLookup 上游门禁完成后推进。
