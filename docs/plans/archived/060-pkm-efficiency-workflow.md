---
plan_id: PLAN-060
status: archived
completion_kind: delivered
feature_name: Obsidian 知识库效率工作流（双链补全、命令面板、分屏与属性卡）
author: [codex]
created_at: 2026-12-25T18:22:00Z
updated_at: 2026-12-25T19:48:00Z
plan_revision: 1
current_step: 5
total_steps: 5
depends_on: [PLAN-058, PLAN-059]
affects: [auto-jade, auto-down, auto-ui]
supersedes_spec_components:
  - docs/specs/editor-host-capabilities.md
  - docs/specs/wiki-link-navigation.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-25-obsidian-feishu-notion-experience-roadmap.md#plan-060
---

# PLAN-060 · P2 · Obsidian 知识库效率工作流（双链补全、命令面板、分屏与属性卡）

## 0. 变更摘要

**auto-jade、auto-down 牵头，auto-ui 协同。** 补齐 Obsidian 日用最高频的知识库效率四件套：编辑态 `[[` 双链（含 `#标题`/`^块`）与 `#标签` 实时自动补全、`Ctrl+Shift+P` 统一命令面板、左右分屏（含标签固定与同步阅读）与双链悬停预览，以及文档顶部结构化 **Properties 属性卡片**与检索算子（`path:`/`tag:`/正则）。

前置为 [058](058-writing-shell-and-ui-polish.md) 与 [059](059-block-lossless-rich-editor.md)。交付后按[二期体验路线](../../analysis/2026-12-25-obsidian-feishu-notion-experience-roadmap.md#plan-060)收口。

## 1. 目标

让作者在本地 `.md`/`.ad` 知识库中获得接近 Obsidian 的高频连接与操作流畅度：打 `[[` 即得目标与锚点补全、按 `Ctrl+Shift+P` 一键触达任意动作、左右分屏对照写作、悬停预览免跳转、文档属性所见即改且严格不破坏正文与原文字节保真。

## 2. 架构方案

| 仓库 | 交付责任 |
| --- | --- |
| auto-jade | 在 `src/front/{app,editor_store}.at`、`src/back/wsys.at` 与 `scripts/regen-vue.mjs` 实现：`Ctrl+Shift+P` 统一命令面板（覆盖高频动作、快捷键提示与模糊筛选）、编辑态 `[[` 双链（文件名/别名/标题 `#`）与 `#标签` 实时自动补全弹层、左右分屏视图（`Ctrl+\` 开关、固定标签、右侧对照文档浏览与同步滚动开关）、双链/反链悬停迷你预览卡片（只读防抖、不触发写盘）、文档顶部可折叠结构化 Properties 卡片（与 `page_meta`/`set_page_meta` 协同，保持正文零改写），以及工作区检索 `path:`/`tag:` 与正则开关。 |
| auto-down | 复用 `outline.ts` 标题/块锚点提取支撑 `[[目标#锚点` 补全候选，不改写解析红线。 |
| auto-ui | 按需在 `vue.rs` 补齐光标前缀触发回调与选区替换插入补全桥（与单一撤销栈兼容）。 |

## 3. 技术栈

AutoUI 语义令牌、CodeMirror 6 光标前缀监听与单笔插入事务、既有 `page_names`/`tags_index`/`search_wiki`/`page_meta` 与 `read_source` 只读接口。

## 4. 需求分析与背景调查

2026-12-25 实勘：当前仅有 `Ctrl+P` 快速打开文件，编辑态输入 `[[` 或 `#` 无任何补全；所有命令分散在顶部菜单与快捷键；仅支持单栏编辑区，对照两篇文档需频繁切页；Frontmatter 仅有 `Ctrl+I` 弹窗，缺少正文顶部一目了然的 Properties 卡片；工作区检索仅支持纯子串。

## 5. 详细设计

### 界面设计图

![PLAN-060 Obsidian 知识库效率工作流（双链补全、命令面板、分屏、悬停预览与属性卡）设计图](../attachments/designs/060-pkm-palette-autocomplete-split.jpg)

### 核心规格

1. **`Ctrl+Shift+P` 统一命令面板（`.jade-cmd-palette`）**
   - 聚合全部常用动作（切换专注模式、左右分屏、切换源码/块级富文本/阅读、新建今日笔记、排版设置、切换亮/暗主题、打开大纲/反链/历史、插入图片/附件、重置布局、另存为等），支持中英文/快捷键关键字模糊过滤、键盘 `↑`/`↓`/`Enter` 执行、`Escape` 关闭并归还编辑器焦点。
2. **编辑态 `[[` 双链与 `#` 标签实时自动补全（`.jade-autocomplete`）**
   - 在源码编辑器中输入 `[[` 触发工作区页面补全（消费已缓存 `page_names` 零额外阻塞 I/O），支持按文件名/标题/别名过滤；输入 `[[目标#` 自动提取目标标题与块锚点供补全；输入 `#`（行首或空白后）触发已有标签补全。
   - 方向键选择、`Enter`/`Tab` 单笔插入并补全闭合 `]]`（一次 `Ctrl+Z` 可撤销），`Escape` 取消且保留已键入文本。
3. **左右分屏（Split Pane）、标签固定与双链悬停预览**
   - 支持 `Ctrl+\` 或顶栏/命令面板开启左右分屏：左侧为主活动编辑器，右侧对照展示选定对比文档（支持阅读/源码切换、独立选页与同步滚动开关），绝不因打开分屏而覆盖或写回任一文档。
   - 支持标签右键「固定标签 / 取消固定」（固定标签显示 `📌` 标记并免疫“关闭其他标签”）。
   - 在阅读/预览模式或反链列表中悬停双链（防抖 250ms）显示只读迷你预览卡片（`.jade-hover-preview`，展示目标标题与前 6 行摘要，鼠标移出或按 `Escape` 自动关闭，零写盘）。
4. **文档顶部结构化 Properties 卡片（`.jade-properties-card`）**
   - 位于文档标题/编辑区顶部、可一键折叠/展开；展示并允许编辑常见属性（`title`、`tags` 胶囊增删、`aliases` 胶囊、`updated` 等），复用后端安全元数据写盘路径（或仅改 frontmatter 区块，绝不触碰正文任何字节），无 frontmatter 的普通 `.md` 默认折叠不侵扰视野。
5. **检索增强（`path:` / `tag:` / 正则）**
   - 工作区全文搜索支持 `path:目录` 前缀过滤、`tag:标签` 过滤与可选正则开关（非法正则安全提示不崩溃）。

### 规范增量

- SD-01 · `docs/specs/editor-host-capabilities.md` · 新增 §1.15（命令面板、编辑态 `[[`/`#` 自动补全、左右分屏、固定标签与结构化 Properties 卡片）。对应 AC-01、AC-02、AC-03。
- SD-02 · `docs/specs/wiki-link-navigation.md` · 新增 §8（`[[目标#锚点` 补全与只读双链悬停预览）。对应 AC-01、AC-02。

## 6. 测试设计

在 `tests/default-editor/060/` 新增清单与无头用例，通过 `node scripts/editor-check.mjs --plan 060` 执行（每案 `wallMs <= 10000 ms`）：

| 用例 | 输入及生产入口 | 断言与证据 |
| --- | --- | --- |
| V-01 → AC-01 | 按 `Ctrl+Shift+P` 模糊搜索并执行命令；在编辑器键入 `[[` 与 `[[目标#` 及 `#` 触发补全并按 `Enter` 插入后 `Ctrl+Z` 撤销。 | 命令面板精准过滤执行并归还焦点；双链/锚点/标签补全正确插入且单步可撤销。 |
| V-02 → AC-02 | 开启左右分屏（`Ctrl+\`）对照两篇文档、固定左侧标签后执行“关闭其他标签”、悬停阅读态双链触发只读预览卡片。 | 分屏两篇内容独立且零写入；固定标签在关闭其他时保留；悬停预览显示真实摘要且零磁盘写。 |
| V-03 → AC-03 | 展开顶部 Properties 卡片增删标签与别名并保存，核对正文逐字节不变；在搜索栏测试 `path:`、`tag:` 与正则（含非法正则容错）。 | Properties 持久化且正文零改写；检索算子与非法正则容错准确。 |

## 7. 验收标准

- AC-01（work，V-01）命令面板与 `[[`/`#` 实时补全真实可用、焦点与单步撤销正确。
- AC-02（work，V-02）左右分屏、固定标签与双链悬停预览零写盘且交互流畅。
- AC-03（work，V-03）顶部结构化 Properties 卡片与 `path:`/`tag:`/正则检索准确无静默改写。
- AC-04（review）独立终审复核 AC-01..AC-03、视觉截图与边界探针。
- AC-05（merge）归档版本与受审版本一致，不破坏 058/059 既有门禁。

## 8. 执行步骤

拟用分支 `plan-060-dev`，隔离工作树 `/home/zpm/autostack/.wt/jade-060/<repo>`，测试端口 `9607`/`6081`。

- [x] T-01（work · 核对前置 · V-01/AC-01）实现 `Ctrl+Shift+P` 统一命令面板与编辑态 `[[`（含 `#锚点`）/`#标签` 实时自动补全。
- [x] T-02（work · 依赖 T-01 · V-02/AC-02）实现左右分屏对照、固定标签与只读双链悬停预览卡片。
- [x] T-03（work · 依赖 T-02 · V-03/AC-03）实现文档顶部结构化 Properties 卡片与工作区 `path:`/`tag:`/正则检索增强，补齐 `tests/default-editor/060/` 与 SD-01/SD-02。
- [x] T-04（review · 依赖 T-03 · AC-04）独立终审并出具 `docs/reviews/PLAN-060-review.md`。
- [x] T-05（merge · 依赖 T-04 · AC-05）复验无回归后 fast-forward 合入、归档并清理 `.wt/jade-060`。

## 9. 复审记录

- 2026-12-25 · `stage: new` · PLAN-060 r1 · `outcome: pass` · `next: work`。依据二期体验路线编制并附界面设计图，待 PLAN-059 合入后启动 T-01。
- 2026-12-25 · `stage: work` · PLAN-060 r1 · `outcome: execution_done` · `next: review`。
  - 工作树与分支：`/home/zpm/autostack/.wt/jade-060/auto-jade`（`plan-060-dev`，基线 `612ab16`）；`/home/zpm/autostack/.wt/jade-060/auto-ui`（`plan-060-dev`，基线 `2fe93e53`，提交 `4295f38a`）；`/home/zpm/autostack/.wt/jade-060/auto-down`（只读 `ec81459`，已构建 `@autodown/engine` dist 印章 `b13d824641dbae67`）。
  - 完成任务与验收映射：T-01 / AC-01（`Ctrl+Shift+P` 命令面板 20 项高频动作、`[[` 页面/别名、`[[Target#` 标题/`^block` 锚点、`#` 标签自动补全与单步 `Ctrl+Z` 撤销）、T-02 / AC-02（`Ctrl+\` 左右分屏含阅读/源码切换与双向同步滚动、右键固定标签免疫批量关闭、250ms 防抖只读悬停预览含脏标签实时摘要且零写盘）、T-03 / AC-03（顶部结构化 Properties 卡片无 frontmatter 默认折叠、增删标签/别名并经 PLAN-044 保存后 CRLF 正文逐字节 100% 恒等、`path:`/`tag:`/正则检索与非法正则安全横幅；SD-01 `editor-host-capabilities.md` §1.15、SD-02 `wiki-link-navigation.md` §8）。
  - 实测证据：
    - `cargo test -p auto-ui-tools plan060_editor_bridge_emits_caret_context_and_complete_range`：1/1 PASS。
    - `AUTO_JADE_060_PORT=9607 AUTO_JADE_060_FRONT_PORT=6081 node scripts/editor-check.mjs --plan 060`：3/3 PASS（71/71 断言，全案 `wallMs <= 10000 ms`）——`060-v01-palette-and-autocomplete-vue` 27/27（1912 ms）、`060-v02-split-pin-hover-vue` 23/23（2304 ms）、`060-v03-properties-and-search-ops-vue` 21/21（1826 ms）。
    - 回归验证 `node scripts/editor-check.mjs --plan 058`：4/4 PASS（112/112 断言，零回归）。
    - 视觉截图（均经人工/模型目视复核零重叠零裁切）：`/home/zpm/autostack/plan-artifacts/plan-060/` 下 `v01-dark-cmd-palette.png`、`v01-dark-autocomplete-props.png`、`v02-dark-split-pane.png`、`v02-light-split-pane.png`、`v02-dark-hover-preview.png`、`v03-dark-properties-search-ops.png`。
  - 待后续门禁：T-04 独立终审（AC-04）与 T-05 合并归档（AC-05）。
- 2026-12-25 · `stage: review` · PLAN-060 r1 · `review_scope: final` · `outcome: pass` · `next: merge`。
  - 受审基线：`auto-jade` `f60bca2`（基线 `612ab16`）、`auto-ui` `4295f38a`（基线 `2fe93e53`，仅改 `crates/auto-ui-tools/src/vue.rs`）、`auto-down` `ec81459`（只读干净）。
  - 独立复核：复跑 `--plan 060` 3/3 PASS（71/71 断言，全案 `wallMs <= 2383 ms`）、`auto-ui-tools` `plan060_` 1/1 PASS、回归 `--plan 059` 3/3 PASS（83/83 断言）与 `--plan 058` 4/4 PASS（112/112 断言）；完成 2 轮独立 Chromium 对抗探针（AC-01..AC-03、BOM+CRLF 逐字节无损、反链与快速悬停取消、双链重名/脏锚点与检索算子）及 6 张明暗主题截图目视复核；冻结规范增量 SD-01/SD-02 一致，零阻断发现（记录 O-1..O-3 低风险观察）。
  - 正式评审报告：[PLAN-060-review.md](../../reviews/PLAN-060-review.md)；待办门禁：T-05（merge / AC-05）。
- 2026-12-25 · `stage: merge` · PLAN-060 r1 · `outcome: delivered` · `status: archived` · `current_step: 5` · `total_steps: 5`。已 fast-forward 合入两仓默认分支：`auto-ui master` `4295f38a`、`auto-jade main` `410c8e6`（`--plan 060` 3/3 71/71 断言、`--plan 059` 3/3 83/83 断言、`--plan 058` 4/4 112/112 断言与 `auto-ui-tools plan060_` 1/1 全绿）；规范增量 SD-01（`docs/specs/editor-host-capabilities.md` §1.15）、SD-02（`docs/specs/wiki-link-navigation.md` §8）、`docs/ARCHITECTURE.md` 与二期体验路线已同步更新；计划归档至 `docs/plans/archived/060-pkm-efficiency-workflow.md`，`.wt/jade-060` 与临时产物已清理。评审报告见 [PLAN-060-review.md](../../reviews/PLAN-060-review.md)。

## 10. 待澄清事项

无待定产品决策；图谱（Graph View）、Canvas 白板与多 Vault 切换留待后续批次。
