# PLAN-060 独立终审（T-04 · AC-04）

- plan_id: PLAN-060 · plan_revision: 1 · feature_name: Obsidian 知识库效率工作流（双链补全、命令面板、分屏与属性卡）
- review_scope: **final**
- verdict: **`pass`**（首轮独立终审通过：复跑 `--plan 060` 3/3 PASS（71/71 断言，全案 `wallMs <= 2383 ms <= 10000 ms`）、`auto-ui-tools` `plan060_` 单测 1/1 PASS、跨计划回归 `--plan 059` 3/3 PASS（83/83 断言）与 `--plan 058` 4/4 PASS（112/112 断言）；独立执行 2 轮实时 Chromium 对抗探针全面覆盖 AC-01..AC-03 边界（含 UTF-8 BOM + CRLF + Emoji + 双链 + 代码块 + 末尾多空行逐字节恒等、重名消歧、脏标签实时锚点/悬停预览、反链悬停、快速扫过防抖取消、`#tag` 负例控制、双向同步滚动与 YAML 流式数组/非法正则容错）；逐张目视核验 6 张 Dark/Light 视觉截图与设计图一致；冻结规范增量 SD-01/SD-02 准确无误，`auto-ui` 仅改动 `crates/auto-ui-tools/src/vue.rs`，`auto-down` 保持只读干净，`vendor/themes` 与 legacy `specs.json` 零改动。无阻断发现，保留 3 项低风险非阻断观察 O-1..O-3，可移交 T-05 归档合入。）
- 审阅日期：2026-12-25
- reviewed_commit：
  - `auto-jade`：**`f60bca2dab29cb0cd94e39be2af908f544c544f2`**（分支 `plan-060-dev`，基点 `612ab16fd2ae0b97f03a53ee8b111182b0c28ad5`）
  - `auto-ui`：**`4295f38a628cefd04418b76ba4197103eea77bbf`**（分支 `plan-060-dev`，基点 `2fe93e534af62e838183c6d2b3ad3c62137596c9`；已核实仅改动 `crates/auto-ui-tools/src/vue.rs` 1 文件 +90 行）
  - `auto-down`：**`ec81459e1beb996235032d3f077124276cb858ab`**（只读游离 `HEAD`，干净无改动）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与 work 会话分离），严格遵守 review 阶段不改实现或测试代码、不执行合入纪律；仅在 `auto-jade` 工作树提交本评审报告与计划状态/§9 复审回执（documentation-only 提交，保持上述三仓 `reviewed_commit` 不变）。
- 本会话亲测与实勘：
  - **三仓基线与 diff 审读**：核查 `auto-jade`（16 文件 +2876/-130，`app.at` / `editor_store.at` / `wsys.at` / `regen-vue.mjs` / SD-01 & SD-02 / `tests/default-editor/060/`，零改 `vendor/themes`、零改 legacy `specs.json`）、`auto-ui`（仅 1 文件 `crates/auto-ui-tools/src/vue.rs` +90，`codeEditorCompleteRange` / `codeEditorCaretContext` / `codeEditorScrollElement` + 1 项单测）、`auto-down`（`ec81459` 干净无改动）。
  - **定向测试与跨计划回归复跑**：
    - `auto-ui` Cargo 单测：`cargo test -p auto-ui-tools plan060_` → **1/1 PASS（0.00s）**。
    - `auto-jade` `editor-check.mjs --plan 060`（端口 `9607`/`6081`）：**3/3 PASS（71/71 断言，全部 `wallMs <= 2383 ms`）**。
    - `auto-jade` `editor-check.mjs --plan 059`（端口 `9597`/`5981`）：**3/3 PASS（83/83 断言，零回归）**。
    - `auto-jade` `editor-check.mjs --plan 058`（端口 `9587`/`5881`）：**4/4 PASS（112/112 断言，零回归）**。
  - **独立对抗探针**：在实时 headless Chromium + 编译 Rust 后端实例上运行 2 轮独立对抗探针脚本（覆盖命令面板环绕/空匹配、双链重名消歧、`[[[` 转义、脏标签实时 `#标题`/`^块` 补全、同页 `[[#`、`#tag` 多类负例、分屏选页与双向同步滚动开关、250ms 防抖快速取消与 A→B 过期取消、鼠标移出关闭、反链面板 `.jade-bl-link` 悬停、UTF-8 BOM + CRLF + Emoji + 代码块 + 末尾多空行 + 特殊 YAML 字符属性卡写盘往返、纯 `.md` 带 BOM 建 frontmatter、以及纯/组合 `path:`/`tag:`/流式数组空引号安全/行内 `#tag`/非法正则恢复）。
  - **视觉截图目视核验**：逐张核验 `/home/zpm/autostack/plan-artifacts/plan-060/` 下全部 6 张截图（`v01-dark-cmd-palette.png`、`v01-dark-autocomplete-props.png`、`v02-dark-split-pane.png`、`v02-light-split-pane.png`、`v02-dark-hover-preview.png`、`v03-dark-properties-search-ops.png`），对照设计图 `docs/plans/attachments/designs/060-pkm-palette-autocomplete-split.jpg`：明暗双主题风格统一、命令面板居中层级清晰、快捷键徽标与 20 条命令计数完整、双链补全浮层锚定准确无遮挡、左右分屏 1px 分隔线与阅读/源码/同步滚动控件对齐整齐、固定标签 pin 图标与只读悬停预览卡片定位干净、属性卡与非法正则错误横幅排版清晰无重叠裁切。
- 未运行范围（如实保留）：原生 AV 桌面窗口实机交互（`--desktop-only`）与全量 `scripts/gate.mjs` 不在无头终审范围内，不以无头证据外推。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-060/`；审阅前全部三仓 `git status -s` 干净。

| 仓 | 分支 | 基点 | 受审 HEAD (`reviewed_commit`) | 改动范围核查 |
| --- | --- | --- | --- | --- |
| `auto-jade` | `plan-060-dev` | `612ab16` | **`f60bca2dab29cb0cd94e39be2af908f544c544f2`** | 16 文件：`app.at`、`editor_store.at`、`wsys.at`、`regen-vue.mjs`、SD-01/SD-02、060 用例集、计划回执；**零改 `vendor/themes`、零写 legacy `specs.json`** |
| `auto-ui` | `plan-060-dev` | `2fe93e53` | **`4295f38a628cefd04418b76ba4197103eea77bbf`** | **仅 1 文件**：`crates/auto-ui-tools/src/vue.rs`（+90 行：`codeEditorCompleteRange`、`codeEditorCaretContext`、`codeEditorScrollElement` 及 `plan060_` 单测） |
| `auto-down` | detached `HEAD` | `ec81459` | **`ec81459e1beb996235032d3f077124276cb858ab`** | 只读零改动，复用 `@autodown/engine` `extractDocumentOutline` |

- 前置依赖：`depends_on: [PLAN-058, PLAN-059]` 均已在基线内且本轮回归全绿。
- 语义基线：PLAN-060 r1（`docs/plans/060-pkm-efficiency-workflow.md`）§5 详细设计与规范增量、§6 测试设计、§7 验收标准。

## 3. 验收 → 证据映射

| 验收项 | 状态 | 实测与核查摘要 |
| --- | --- | --- |
| **AC-01（V-01）** `Ctrl+Shift+P` 统一命令面板与编辑态 `[[`（含 `#标题`/`^块`）/`#标签` 实时自动补全、焦点归还与单步撤销 | **通过** | `060-v01-palette-and-autocomplete-vue`（27/27，`2027 ms`）+ `auto-ui-tools` `plan060_`（1/1）+ 独立对抗探针 P-A1..P-A3 实证：`Ctrl+Shift+P` 唤起 20 项真实命令且不触发 `Ctrl+P`（`Ctrl+P` 仍正常打开快开）；支持中英文/快捷键/子序列模糊筛选、`↑`/`↓` 首尾环绕、空结果按 `Enter` 无崩溃、执行及 `Escape` 后准确归还 `.cm-content` 焦点。`[[` 支持文件名/标题/别名匹配、重名文档显式插入相对路径（`[[dirA/同名.md]]`）、排除 `[[[` 字面转义；`[[Target#` 与同页 `[[#` 优先读取未保存内存脏标签提取最新标题与 `^block` 块锚点；`#tag` 在行首与空白后触发且对 `foo#架`、`https://example.com/page#架`、`https://example.com/#架`、`## 架` 严格不误触发；`Enter`/`Tab` 经 `isolateHistory.of('full')` 单笔提交，单次 `Ctrl+Z` 完整撤销，`Escape` 保留原输入文本。 |
| **AC-02（V-02）** 左右分屏（`Ctrl+\`）、固定标签与只读双链悬停预览，全程零写盘 | **通过** | `060-v02-split-pin-hover-vue`（23/23，`2383 ms`）+ 独立对抗探针 P-B1..P-B3 实证：`Ctrl+\` 开启 1px `.jade-split-divider` 左右分屏，下拉选择器 `.jade-split-picker` 可独立切页，支持阅读/源码切换、双向比例同步滚动（关闭同步开关后解耦）与同页脏态联动，工作区零写盘。标签右键「固定标签 / 取消固定」显示 `pin` 图标并严格免疫「关闭其他标签」与「关闭右侧标签」。只读悬停预览 `.jade-hover-preview` 严守 250ms 防抖（80ms 隐藏、100ms 移出彻底取消、A→B 快速切换取消过时 A 仅显 B），同时覆盖阅读态双链与反链面板 `.jade-bl-link`，优先展示内存脏标签摘要，鼠标移出或按 `Escape` 即关，用户文档全程零写盘。 |
| **AC-03（V-03）** 文档顶部结构化 Properties 属性卡（正文逐字节无损）与工作区 `path:`/`tag:`/正则检索 | **通过** | `060-v03-properties-and-search-ops-vue`（21/21，`1794 ms`）+ 独立对抗探针 P-C1..P-C4 实证：无 frontmatter 的纯 `.md`（含带 UTF-8 BOM 的纯 `.md`）默认折叠不侵扰视野；有 frontmatter 自动展开，阅读模式下严格只读；增删 `title`/`tags`/`aliases` 经 PLAN-044 写盘后保留未知自定义键与 YAML 注释，**UTF-8 BOM（`0xEF 0xBB 0xBF`）与 frontmatter 之后正文（含 CRLF、Emoji `🚀`、`[[双链]]`、代码块与末尾多 CRLF 空行）100% 逐字节恒等**；含冒号/内部引号值（`PLAN-060: "核心"设计`、`v2:beta`、`别名: 主控`）保存与重开正常往返。检索算子支持纯/组合 `path:` 与 `tag:`（覆盖块式数组、流式数组含空引号 `["", '设计', "流式"]` 零崩溃、行内 `#tag` 及 `tag:#名称`），`.*` 正则开关支持联合算子与非法正则（`[unclosed`）安全错误横幅且改回合法正则后自动恢复。 |
| **跨计划兼容（PLAN-058 / PLAN-059）** 不破坏 058/059 既有门禁 | **通过** | `--plan 059` **3/3 PASS（83/83 断言）**；`--plan 058` **4/4 PASS（112/112 断言）**，零回归。 |
| **SD-01 / SD-02 规范增量** | **冻结一致** | `docs/specs/editor-host-capabilities.md` §1.15 与 `docs/specs/wiki-link-navigation.md` §8 与实测行为、不变式及已知无头限制一致；零 legacy `specs.json` 写入。 |

## 4. 实测记录（本会话亲跑，2026-12-25）

1. `CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-060/target cargo test -p auto-ui-tools plan060_` → **1/1 PASS（0.00s）**（`vue::tests::plan060_editor_bridge_emits_caret_context_and_complete_range`）。
2. `PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_JADE_060_PORT=9607 AUTO_JADE_060_FRONT_PORT=6081 node scripts/editor-check.mjs --plan 060` → **3/3 PASS（71/71 断言）**：

| 用例 | 断言（实测 / 下限） | wallMs | ≤ 10000 ms |
| --- | --- | --- | --- |
| `060-v01-palette-and-autocomplete-vue` | 27/27（≥22） | `2027 ms` | 是 |
| `060-v02-split-pin-hover-vue` | 23/23（≥22） | `2383 ms` | 是 |
| `060-v03-properties-and-search-ops-vue` | 21/21（≥20） | `1794 ms` | 是 |

3. `PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_JADE_059_PORT=9597 AUTO_JADE_059_FRONT_PORT=5981 node scripts/editor-check.mjs --plan 059` → **3/3 PASS（83/83 断言）**：
   - `059-v01-block-lossless-ops-vue`: 37/37 (`3224 ms`)
   - `059-v02-gutter-slash-bubble-undo-vue`: 28/28 (`4358 ms`)
   - `059-v03-guards-and-parity`: 18/18 (`518 ms`)
4. `PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_JADE_058_PORT=9587 AUTO_JADE_058_FRONT_PORT=5881 node scripts/editor-check.mjs --plan 058` → **4/4 PASS（112/112 断言）**：
   - `058-v01-ribbon-topbar-sash-vue`: 34/34 (`4063 ms`)
   - `058-v02-context-menus-vue`: 32/32 (`3290 ms`)
   - `058-v03-status-bar-typography-vue`: 42/42 (`1637 ms`)
   - `058-v04-native-unit`: 4/4 (`6 ms`)

## 5. 独立对抗探针摘要

- **A. 命令面板与 `[[`/`#` 自动补全**：验证 `ArrowUp` 索引环绕、子序列模糊匹配 `spl`→`左右分屏`、无匹配按 `Enter` 安全不崩；验证重名 `dirA/同名.md` & `dirB/同名.md` 插入显式相对路径、字面 `[[[` 不误弹、`[[组件规范#实时` / `[[组件规范#^dirty` 实时读取未保存内存脏标签标题与块锚点、同页 `[[#` 列出本页标题；负例 `foo#架`、`https://example.com/page#架`、`https://example.com/#架`、`## 架` 全部不误触，空白后 `前置空格 #设` 正常触发。
- **B. 左右分屏与只读悬停预览**：验证 `.jade-split-picker` 独立切页、同步滚动开关关闭后解耦、开启后右侧滚动反向驱动主编辑区（双向同步）；验证 100ms 快速移出彻底取消不闪现、A→B 快速切换取消过时 A 显示 `guide/组件规范.md`、鼠标移出后自动关闭、反链面板 `.jade-bl-link` 悬停展示源文档 `guide/a.ad` 摘要；全程用户目录零写盘、零 `pageerror`。
- **C. Properties 属性卡逐字节无损与检索算子**：构造含 **UTF-8 BOM + CRLF + YAML 注释 `# keep yaml comment` + Emoji `🚀` + `[[双链]]` + Rust 代码块 + 末尾多 CRLF 空行** 的对抗文档，写入含冒号/引号的 `title`（`PLAN-060: "核心"设计`）、`tag`（`v2:beta`）、`alias`（`别名: 主控`）并保存重开：UTF-8 BOM 完整保留在 byte 0，正文逐字节 100% 恒等，自定义键与注释零损失；对无 frontmatter 的带 BOM 纯 `.md` 展开属性卡新增标签并保存，BOM 与 CRLF 正文同样 100% 逐字节恒等；阅读态下属性卡零编辑控件；检索覆盖纯 `path:notes/`、流式数组 `tags: ["", '设计', "流式"]`（空引号零 panic）、`tag:#行内检索测试`、纯组合 `path:guide/ tag:设计` 及非法正则 `[unclosed`→恢复合法正则清错。

## 6. 发现与非阻断观察

**当前无阻断发现（0 blocking findings）。**

| ID | 级别 | 说明与影响评估 |
| --- | --- | --- |
| **O-1** | low（非阻断） | `buildLosslessFrontmatterReplacement` 写回 `title`/`tags`/`aliases` 时未按 YAML 规范对特殊值加引号（如整串被双引号包裹的 `"Quoted Title"` 在重开后会被 `unquoteYaml` 剥离外层引号，含 `: ` 的值在严格第三方 YAML 解析器下未自动加引号）。AutoJade 自身解析与 `wsys.at` 均正常工作且正文零受损；后续可补齐 `formatYamlScalar` 自动按需引号转义。 |
| **O-2** | low（非阻断） | `#tag` 触发正则 `/(?:^\|[\s(（\[])#([^\s#\[\]]*)$/` 允许 `(` 作为前置分隔符，因而在输入标准 Markdown 锚点链接 `[link](#设` 且工作区存在匹配标签时会弹出 `#tag` 候选（可按 `Escape` 取消，不误触发于 `foo#bar`、URL 或 `## ` 标题）。后续可将 `(` 从 `#tag` 触发前置集中移除或排除 `](` 上下文。 |
| **O-3** | low（非阻断） | 既有 `wsys.at::frontmatter_of` 未先剥离 UTF-8 BOM（`\uFEFF`）即判首行 `---`，导致带 BOM 文件的 YAML `tags` 不会被后端 `/api/tags_index` 收入（前端属性卡 `parseFrontmatterExact` 正确识别并逐字节保留 BOM，属基线既有边界）。后续可在 `wsys.at` 统一剥离首行 BOM 提升 BOM 文档索引一致性。 |

## 7. 规范增量与剩余限制

- **冻结规范增量**（已逐条核对，交由 T-05 随合入发布）：
  - `SD-01`：`docs/specs/editor-host-capabilities.md` §1.15
  - `SD-02`：`docs/specs/wiki-link-navigation.md` §8
  - `supersedes_spec_components`: `["docs/specs/editor-host-capabilities.md", "docs/specs/wiki-link-navigation.md"]`；`new_spec_components`: `[]`；`touched_goals`: `["docs/analysis/2026-12-25-obsidian-feishu-notion-experience-roadmap.md#plan-060"]`。
- **剩余限制（如实保留，未冒签）**：原生 AV 桌面窗口实机交互（`--desktop-only`）与图谱（Graph View）/ Canvas 白板 / 多 Vault 切换不在本计划与无头验收范围。
- **待办门禁**：T-05（merge）复验合入 `auto-jade` 与 `auto-ui`、归档计划、更新二期体验路线状态并清理 `.wt/jade-060`。
