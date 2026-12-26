# PLAN-070 独立终审（T-04 · Final Review）

- plan_id: PLAN-070 · plan_revision: 1 · feature_name: AutoSlides 沉浸式演示模式与交互式文档思维导图视图（Mindmap View）
- review_scope: **final**
- verdict: **`needs_fix`**（首轮独立终审发现 1 项可稳定复现的阻断缺陷 **F-01**：AutoSlides 打开时未与 `HybridSearchModal` 互斥且 `handleSlidesKeydown` 未对 `<input>`/`<textarea>`/外部模态对话框做守卫，导致在 AutoSlides 开启期间按 `Ctrl+Shift+H` 唤起高级检索弹窗后，输入 `o`/`n`/`t`/`Space` 被 AutoSlides 劫持吞没（输入框值为空，背后演示反而切换总览/备注/主题），且 `Escape` 无法关闭上层检索弹窗。其余全部核心能力、XSS 防护、围栏感知、零写盘不变式、计时器清理、无文档空态、明暗双主题 4 张视觉截图、SD-01 规范增量与既有 `--plan 068`/`069`/`070` 回归均表现优秀。请针对 F-01 做最小定向修复并补 1 条 E2E 回归断言后重交 T-04 复审。）
- 审阅日期：2026-12-26
- reviewed_commit：
  - `auto-jade`：**`f6714826afddb6f7a7a2d31196e9b4fb3989e044`**（分支 `plan-070-dev`，基点 `2f80e8d`）
  - `auto-ui`：**`054fe4b4638af8a74a3d0902b0bef375d4e460ca`**（干净零改动）
  - `auto-down`：**`ec81459e1beb996235032d3f077124276cb858ab`**（干净零改动）
  - `auto-lang`：**`d23ececfd30a252344720a752a0661134fb2bf3c`**（干净零改动）
  - `auto-web`：**`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`**（干净零改动）
  - `auto-parser`：**`1f0973b43a43837f3229ef71b751ac5a1a14ff1c`**（干净零改动）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与 work 会话分离），严格遵守 review 阶段不修改任何实现或测试代码、不执行合入纪律；仅提交本审阅报告与计划文档状态/§6 回执（documentation-only 提交，保持 `reviewed_commit = f671482` 不变）。
- 亲测与实勘范围：
  - **全量 diff（`2f80e8d..f671482`，18 文件 `+3871/-14`）逐文件审计**：完整审读 `scripts/slides-mindmap-core.ts`（996 行）、`scripts/slides-mindmap-client.ts`（1813 行）及其生成副本 `gen/front/vue/src/{slides-mindmap-core,slides-mindmap}.ts`（`diff -u` 逐字节一致）、`src/front/slides_mindmap_panel.at`、`src/front/{outline_panel,editor_store,pkm_util,app}.at` diff（`app.at` = `9526` 行 `< 9700`）、`scripts/regen-vue.mjs` diff、SD-01（`docs/specs/editor-host-capabilities.md` §1.25）及 `tests/default-editor/070/`。核实 `.wt/jade-070/` 内 5 个上游仓、`vendor/themes` 与 legacy `specs.json` 100% 干净零改动。
  - **定向套件与相邻回归独立复跑**（`PATH="/usr/lib/chatgpt/resources:$PATH"` Node v24，`AUTO_JADE_070_PORT=9707 AUTO_JADE_070_FRONT_PORT=7081`）：
    - `--plan 070` 连续 2 轮实测：**2/2 全绿（0 抖动）**（`070-v01`: 48/48 `5 ms / 5 ms`；`070-v02`: 41/41 `4128 ms / 4316 ms`，全案 `<= 10000 ms`）。
    - `--plan 069`：**2/2 PASS**（`069-v01`: 64/64 `366 ms`；`069-v02`: 32/32 `3948 ms`）。
    - `--plan 068`：**2/2 PASS**（`068-v01`: 50/50 `204 ms`；`068-v02`: 27/27 `3980 ms`）。
  - **独立对抗探针**：运行 38 项纯单测 + 无头 Chromium E2E 对抗探针（详见 §4.2），36 项语义通过、**2 项复现真实阻断缺陷 F-01**（`B4b` / `B4c`）。
  - **视觉截图目视核验**：通过 `read_file` 逐张核验 `/home/zpm/autostack/plan-artifacts/plan-070/` 全部 4 张明暗截图，对照设计图 `docs/plans/attachments/designs/070-autoslides-and-mindmap-view.jpg`。
- 未运行范围（如实保留）：
  - 原生 AV 桌面窗口（Iced）的幻灯片演示与思维导图浮层不在本轮无头审阅范围内，已在 SD-01 已知未覆盖限制中如实声明。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-070/`；审阅前全部 6 仓 `git status -sb` 干净。

| 仓 | 分支 | 基点 | 受审 HEAD (`reviewed_commit`) | 改动范围核查 |
| --- | --- | --- | --- | --- |
| `auto-jade` | `plan-070-dev` | `2f80e8d` | **`f6714826afddb6f7a7a2d31196e9b4fb3989e044`** | 18 实现/测试/规范文件；`app.at` 9526 行（`< 9700`）；`gen/front/vue/src/slides-mindmap*.ts` 与 `scripts/` 源逐字节一致；**零改 `vendor/themes`、零写 legacy `specs.json`** |
| `auto-ui` | detached `HEAD` | `054fe4b4` | **`054fe4b4638af8a74a3d0902b0bef375d4e460ca`** | 只读零改动 |
| `auto-down` | detached `HEAD` | `ec81459e` | **`ec81459e1beb996235032d3f077124276cb858ab`** | 只读零改动 |
| `auto-lang` | detached `HEAD` | `d23ececf` | **`d23ececfd30a252344720a752a0661134fb2bf3c`** | 只读零改动 |
| `auto-web` | detached `HEAD` | `f5ea2536` | **`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`** | 只读零改动 |
| `auto-parser` | detached `HEAD` | `1f0973b4` | **`1f0973b43a43837f3229ef71b751ac5a1a14ff1c`** | 只读零改动 |

- 前置依赖：`depends_on: [PLAN-069]` 已在基线内，`--plan 069` 与 `--plan 068` 独立复跑均 2/2 PASS 零回归。
- 语义基线：PLAN-070 r1（`docs/plans/070-autoslides-and-mindmap-view.md`）§0/§2/§3 核心规格与 SD-01、§4 测试设计、§5 执行步骤。

## 3. 验收 → 证据映射

| 验收项 | 状态 | 实测与核查摘要 |
| --- | --- | --- |
| **AC-01 / V-01（T-01）** AutoSlides 分页/备注解析、XSS 防护、全屏演示 UI、计时器与快捷键隔离 | **未通过（受 F-01 阻断）** | 解析与渲染核心完全达标：`070-v01` 48/48（`5 ms`）+ 对抗探针通过——BOM+CRLF Frontmatter 剥离保留精确 1-based 行号；无 FM 含 `---` 分页文档（`# Slide 1\n---\n# Slide 2`）零误吞；4 反引号含 3 反引号、3 空格缩进波浪线与 EOF 未闭合围栏均完美隔离 `---`/`## `/`<!-- note: -->`；`javascript:`/`JAVASCRIPT:`/`data:`/`vbscript:` 链接、属性引号突破、代码语言围栏 XSS、标题/备注/表格/双链 HTML 全部安全转义且无脚本执行；`setInterval` 在 `Escape`/`Ctrl+Shift+M`/切导图/关闭钮 4 条路径均清理归零；无文档打开时展示洁净空态零报错；关闭后在 `.cm-content` 键入 `o`/`n`/`t`/`Space` 正常。<br>**阻断缺口（F-01）**：AutoSlides 开启时未与 `HybridSearchModal` 互斥且 `handleSlidesKeydown` 未检查焦点是否位于 `<input>`/`<textarea>`/`contentEditable` 或存在外部模态弹窗，导致开启演示后唤起 `Ctrl+Shift+H` 检索弹窗时输入 `o`/`n`/`t`/`Space` 全部被演示拦截且 `Escape` 无法关闭上层弹窗。 |
| **AC-02 / V-02（T-02）** Mindmap 树状布局与交互式思维导图（缩放/平移/折叠/跳源/零写盘） | **通过（不受 F-01 影响，可复用）** | `070-v01` + `070-v02` 41/41（连续 2 轮 `4128 ms / 4316 ms`）+ 对抗探针全绿：BOM+CRLF 精准 1-based 行号；跳级标题 `H1→H5→H2→H6→H3`、空文档、仅标题文档与 60 标题+120 列表项（181 节点，`0.6 ms`）布局坐标严格有限零 `NaN`；支持 Ribbon `.jade-ribbon-mindmap`、`Ctrl+Shift+P`、视图菜单及大纲 `.jade-outline-mindmap-btn` 四入口；SVG 三次贝塞尔连线与分支配色、折叠 `+K` 徽章、缩放适应、点击节点精确跳转第 28 行（及对抗探针第 10 行）并脉冲高亮；严格零写盘且 `active_body`/`active_rev`/`active_dirty` 100% 不变；`Escape` 归还焦点至 `.cm-content`；无文档打开点击根节点零报错；全节点 DOM 零 XSS。 |
| **T-03 测试覆盖、稳定性、回归与体量红线** | **需随 F-01 复验** | 现有 `--plan 070`（2/2 × 2 轮，`<= 10000 ms`）、`--plan 069`（2/2）、`--plan 068`（2/2）全绿，`app.at` = `9526` 行（`< 9700`）；修复 F-01 后需重跑 `node scripts/regen-vue.mjs` 并补 1 条 E2E 回归断言复验。 |
| **SD-01 规范增量** | **冻结一致** | `docs/specs/editor-host-capabilities.md` §1.25 准确记载全部入口、核心能力、只读零写盘与 XSS 约束及 Iced 已知未覆盖限制；零 legacy `specs.json` 写入。 |

## 4. 实测记录

### 4.1 定向计划与相邻回归（独立复跑 @ `f671482`）

命令前缀：`export PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_EXE=/home/zpm/autostack/auto-man/target/debug/auto CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-070/target`

| 套件 / 用例 | 轮次 | 断言（实测 / 下限） | wallMs | ≤ 10000 ms | 结果 |
| --- | --- | --- | --- | --- | --- |
| `070-v01-slides-mindmap-parser-unit` | Run 1/2 | 48/48（≥40） | `5 ms` | 是 | **PASS** |
| `070-v02-slides-and-mindmap-vue` | Run 1/2 | 41/41（≥36） | `4128 ms` | 是 | **PASS** |
| `070-v01-slides-mindmap-parser-unit` | Run 2/2 | 48/48（≥40） | `5 ms` | 是 | **PASS** |
| `070-v02-slides-and-mindmap-vue` | Run 2/2 | 41/41（≥36） | `4316 ms` | 是 | **PASS** |
| `069-v01-tasks-backend-one-byte-toggle` | 回归 | 64/64（≥44） | `366 ms` | 是 | **PASS** |
| `069-v02-autotasks-hub-vue` | 回归 | 32/32（≥32） | `3948 ms` | 是 | **PASS** |
| `068-v01-hybrid-search-and-replace-backend` | 回归 | 50/50（≥42） | `204 ms` | 是 | **PASS** |
| `068-v02-hybrid-search-replace-vue` | 回归 | 27/27（≥26） | `3980 ms` | 是 | **PASS** |

### 4.2 独立对抗探针（@ `f671482`）

| 组别 | 探针覆盖场景 | 结果 | 摘要 |
| --- | --- | --- | --- |
| **A1（XSS 静态渲染）** | `javascript:` / `JAVASCRIPT:` / `data:` / `vbscript:` 链接、URL 引号属性突破（`&quot;onmouseover=&quot;`）、代码围栏语言标签 XSS（```` ```js"><img ...> ````）、标题/表格/双链 HTML、`http://`/`https://`/`#` 白名单链接 | **PASS (10/10)** | 零危险 `href`、零未转义 `<script>`/`<img>` 或属性突破；白名单链接保留 `rel="noopener noreferrer"` |
| **A2（无 FM 含 `---` 分页）** | `# First Slide\nBody 1\n---\n# Second Slide\n---\n# Third Slide` | **PASS (3/3)** | `frontmatterEndLine === 0`、`splitMode === 'hr'`、完整保留 3 页且第 1 页起于行 1 |
| **A3（极端围栏追踪）** | 4 反引号嵌套 3 反引号、3 空格缩进 `~~~yaml`、EOF 未闭合 ```` ```js ```` 内的 `---`/`## `/`# `/`<!-- note: -->`/`- item` | **PASS (3/3)** | AutoSlides 与 Mindmap 均严格屏蔽围栏内所有伪分隔、伪标题、伪列表与伪备注 |
| **A4（空文档 / 跳级 / 规模压力）** | 空文档、仅标题文档、`H1→H5→H2→H6→H3` 跳级、60 标题 + 120 列表（181 节点）Mindmap 布局 | **PASS (4/4)** | 树挂载准确；181 节点 / 180 边布局耗时 `0.6 ms`，全坐标严格有限零 `NaN` |
| **B1（无文档打开空态）** | 空工作区 `tab_count === 0` 下打开 AutoSlides 与 Mindmap、点击导图根节点、`Escape` | **PASS (4/4)** | 均渲染洁净空态/单根节点，零 `pageerror` |
| **B2（计时器防泄漏）** | 拦截 `setInterval`/`clearInterval`，逐一验证 `Escape`、`Ctrl+Shift+M` 切换、点击「思维导图」切换、点击关闭钮 `×` | **PASS (6/6)** | 开启时活跃计时器 = 1，4 种退出路径关闭后均严格归零（0 泄漏） |
| **B3（实机 DOM XSS）** | 标题/列表/备注/总览/围栏语言/双链全部注入 `onerror` 与 `javascript:`/`data:` 载荷 | **PASS (1/1)** | `.jade-slides-overlay` 内 `img === 0`、危险链接 `=== 0`、全部 `window.__xss* === undefined` |
| **B4（弹窗快捷键隔离）** | AutoSlides 开启时按 `Ctrl+Shift+H` 唤起 `HybridSearchModal`，在检索输入框键入 `"not "` 并按 `Escape` | **FAIL (0/2 · F-01)** | `slides_open` 与 `hybrid_open` 同时为 `true`；`"not "` 全部被 `handleSlidesKeydown` 吞没（`typedVal === ""`，`data-overview-open === "true"`）；`Escape` 未关闭 `HybridSearchModal` |
| **B5（退出后编辑器打字隔离）** | 关闭 AutoSlides 后在 `.cm-content` 输入 `"ont "` | **PASS (1/1)** | 正常写入编辑器，AutoSlides 保持关闭 |
| **B6（大纲入口 + 跳源零写盘）** | 点击 `.jade-outline-mindmap-btn` 打开导图、验证 DOM XSS、点击第 10 行节点跳源 | **PASS (4/4)** | 跳转至精确行 10、`active_dirty`/`active_rev`/`active_body` 零变异、磁盘逐字节零写入、全程零 `pageerror` |

## 5. 发现与注记

### 阻断发现（Blocking）

- **F-01 · AutoSlides 快捷键隔离与 `HybridSearchModal` / 可编辑输入焦点冲突**
  - **违反不变式**：键盘快捷键隔离（`ArrowLeft`/`ArrowRight`/`Space`/`Home`/`End`/`O`/`N`/`T` 仅在 AutoSlides 位于前台且用户未在输入框/检索弹窗内打字时触发）与逐层 `Escape` / 浮层互斥语义。
  - **稳定复现步骤**：
    1. 打开任意文档，按 `Ctrl+Shift+M` 启动 AutoSlides（`store.slides_open === true`）。
    2. 按 `Ctrl+Shift+H` 唤起高级检索弹窗（`store.hybrid_open === true`，但 `store.slides_open` 未置 `false`；且两者同为 `z-50`、`SlidesOverlay` 在 `app.at` 中晚于 `HybridSearchModal` 挂载）。
    3. 聚焦 `.jade-hybrid-modal input` 并键入 `"not "`，随后按 `Escape`。
  - **预期 vs 实际**：
    - **预期**：唤起 `HybridSearchModal` 时关闭 `slides_open`（或至少 `handleSlidesKeydown` 在 `hybrid_open`/`pub_open`/外部 `[role="dialog"]` 打开或 `e.target` 为 `INPUT`/`TEXTAREA`/`SELECT`/`contentEditable` 时直接 `return false`）；输入框正常接收 `"not "`，`Escape` 优先关闭上层检索弹窗。反向（检索弹窗开启时按 `Ctrl+Shift+M` 或打开 Mindmap）也应置 `.hybrid_open = false`，防止弹窗滞留底层。
    - **实际**：`typedVal === ""`（`n`/`o`/`t`/` ` 全部被 `handleSlidesKeydown` 截获），AutoSlides 背后反而打开总览（`data-overview-open="true"`）并切换备注/主题；`Escape` 亦被 AutoSlides 截走，`hybrid_open` 仍为 `true`。
  - **涉及路径**：
    - `src/front/editor_store.at`（`HybridSearchOpen` 补 `.slides_open = false; .mindmap_open = false`；`SlidesOpen` 与 `MindmapOpen` 补 `.hybrid_open = false`）
    - `scripts/slides-mindmap-client.ts`（`handleSlidesKeydown` 入口守卫：若 `st?.hybrid_open`、`st?.pub_open`、存在 `.jade-slides-overlay` 之外的可见 `[role="dialog"], [role="alertdialog"]`，或 `e.target` / `document.activeElement` 为 `INPUT`/`TEXTAREA`/`SELECT`/可编辑元素，直接 `return false`）
    - `scripts/regen-vue.mjs`（第 812 行守卫同步避让 `st.hybrid_open`，修复后重跑 `node scripts/regen-vue.mjs` 刷新 `gen/front/vue/`）
  - **最小验证要求**：
    1. 重跑 `node scripts/regen-vue.mjs`，确认 `gen/front/vue/src/slides-mindmap.ts` 与源文件一致。
    2. 在 `tests/default-editor/070/v02-slides-and-mindmap-vue.test.mjs` 补充回归断言：验证 AutoSlides 开启时按 `Ctrl+Shift+H` 后在检索输入框键入 `"not "` 正常输入且 `Escape` 关闭检索弹窗，以及退出 AutoSlides 后在 `.cm-content` 键入 `"ont "` 正常。
    3. 复跑 `AUTO_JADE_070_PORT=9707 AUTO_JADE_070_FRONT_PORT=7081 node scripts/editor-check.mjs --plan 070`（连续 2 轮，全案 `<= 10000 ms`）与 `--plan 068` 回归。

### 非阻断注记（Non-blocking）

- **N-01（首行 `---` 水平线与 YAML Frontmatter 约定一致）**：当文档首行（第 1 行）即为 `---` 且后续存在另一条 `---`（如 `---\n# Slide 1\nPlain prose\n---\n# Slide 2`）时，`stripBomAndFrontmatter` 会将其按 YAML Frontmatter 剥离。该行为与仓内既有的 `parseFrontmatterExact`（`scripts/regen-vue.mjs` 第 1360 行）完全一致；而标准无 Frontmatter 含 `---` 分页文档（首行非 `---`）可 100% 精准保留首页。非阻断，留作后续增强参考。

## 6. 视觉审查（对照 `070-autoslides-and-mindmap-view.jpg`）

通过 `read_file` 逐张目视核验 `/home/zpm/autostack/plan-artifacts/plan-070/` 全部 4 张截图，明暗双主题均高保真对齐设计图：
- **`v01-autoslides-dark.png`（AutoSlides 暗色）**：全屏深邃暗底 + 居中圆角卡片；顶栏展示「AutoSlides 沉浸式演示」+ `Dark` + `--- 分页` + `架构总览` 及右侧「思维导图」「×」按钮；卡片右上角翠绿呼吸圆点胶囊 `● 实时同步未保存草稿`；大字号层级标题、靛蓝项目圆点（含实时脏改动文本 `实时脏草稿要点-070`）与带 `TS` 徽章的深色代码块；底部悬浮控制条（`‹ 第 1 / 4 页 › | 00:00 | O 总览 | N 演讲备注 ● | 主题切换 | ESC 退出`）、展开的演讲备注抽屉与底边渐变进度条（25% 宽），无重叠截断。
- **`v01-autoslides-light.png`（AutoSlides 亮色）**：柔和浅灰背景衬托纯白卡片与轻量阴影，顶栏/卡片/控制条/备注抽屉均切换为高对比亮色语义，翠绿脏标胶囊与靛蓝激活态清晰醒目，无暗色残留。
- **`v02-mindmap-dark.png`（Mindmap 暗色）**：居中嵌入编辑工作区（保留左右侧栏与状态栏），点阵网格画布清晰；顶栏展示「Mindmap 交互式思维导图」+ `架构总览` + `14 / 17 节点` + 翠绿圆点 `● 实时同步未保存草稿` 及「展开全部 / 折叠分支 / 幻灯片演示 / ×」按钮；左侧靛蓝发光根节点「AutoJade 架构总览」向右辐射 4 条平滑彩色三次贝塞尔分支（翠绿 / 靛蓝 / 琥珀 / 青蓝），悬停节点「多维视图」清晰浮现 `点击跳转第 28 行 ↗` 提示框，折叠分支「智能与自愈」右侧显示 `+3` 计数徽章，叶子节点中 XSS 样本 `<img src=x onerror="win...` 纯文本转义显示；左下操作提示与右下 `- 89% + | 适应居中` 缩放条布局工整；右栏大纲顶部同步可见「思维导图」快捷钮。
- **`v02-mindmap-light.png`（Mindmap 亮色）**：浅色点阵画布配纯白圆角节点卡片与深色悬停气泡 `点击跳转第 28 行 ↗`，4 色贝塞尔连线与分支边框在亮背景下辨识度极佳，翠绿脏标胶囊、折叠 `+3` 徽章与右下缩放条视觉协调。

## 7. 冻结规范增量与后续关口

- **规范增量状态**（内容冻结一致，待 F-01 修复并终审 `pass` 后随 T-05 合入发布）：
  - `SD-01`：`docs/specs/editor-host-capabilities.md` §1.25
- **下一步动作**：退回 `work` 阶段针对 **F-01** 做定向最小修复（重新打开 `T-01`、`T-03`，保留已通过的 `T-02` 证据），完成后再交 T-04 聚焦复审。
