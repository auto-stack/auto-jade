# PLAN-062 独立终审（T-04 · Final Review）

- plan_id: PLAN-062 · plan_revision: 1 · feature_name: 可操作知识图谱（全局 + 局部星图）与双链网络分析
- review_scope: **final**
- verdict: **`pass`**（首轮独立终审通过：受审提交 `9822892` 完整交付纯客户端确定性力导向知识图谱引擎、全局知识图谱浮层、右栏局部星图与悬空幽灵节点安全建页链路。独立复跑 `--plan 062` **2/2 PASS（61/61 断言，全案 `wallMs <= 4064 ms <= 10000 ms`，200 节点确定性布局实测 `16.8 ms < 150 ms`）**，跨计划回归 `--plan 060` **3/3 PASS（71/71）**、`--plan 061` **3/3 PASS（119/119）**，独立对抗探针 **17/17 PASS**（覆盖无活动文档局部星图空态、1 跳/2 跳深度切换与复位、循环/自环/多解排除幽灵节点/零 NaN、标签开关、节点拖拽实时更新边且不误跳、画布平移与复位、`Escape` 优先级链——`CreateConfirm` 模态与 `Ctrl+Shift+P` 命令面板均优先于全局图谱且聚焦搜索框按 `Escape` 归还 `.cm-content` 焦点、核心枢纽点击打开、从全局图谱点击幽灵节点安全建页转实心、布局后零无界 `requestAnimationFrame` 空转、空工作区渲染与全程零写盘）。目视核验 3 张 Dark/Light 截图对照设计图达标，上游 5 仓、`vendor/themes` 与 legacy `specs.json` 零污染，规范增量 SD-01/SD-02 一致无误。记录 3 条非阻断打磨观察，可移交 T-05 归档合入。）
- 审阅日期：2026-12-25
- reviewed_commit：
  - `auto-jade`：**`9822892b32fb3c6abdaa5e4e66bb21225c166408`**（分支 `plan-062-dev`，基点 `3ca4664d185141b4af64819ca2bdda7b9709ddf4`）
  - `auto-ui`：**`1940ef376b292372411b740cf748c8a5ebf4ce7a`**（干净零改动）
  - `auto-down`：**`ec81459e1beb996235032d3f077124276cb858ab`**（干净零改动）
  - `auto-lang`：**`da56e1b78408a468919708abf5d5dfaf84affaa2`**（干净零改动）
  - `auto-web`：**`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`**（干净零改动）
  - `auto-parser`：**`9413f7411e2f8ffb95b49a1fb9a18924aa696bb9`**（干净零改动）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与 work 会话分离），严格遵守 review 阶段不修改实现与测试代码、不执行合入纪律；仅在 `auto-jade` 工作树提交本评审报告与计划状态/§6 复审回执（documentation-only 提交，保持上述 `reviewed_commit` 不变）。
- 亲测与实勘范围：
  - **全量 diff 与代码审读**：逐文件审阅 `3ca4664..9822892`（17 文件，+2935/-148）：`scripts/knowledge-graph-client.ts`（1459 行）、`src/front/graph_panel.at`（247 行）、`src/front/app.at`、`src/front/editor_store.at`、`src/front/pkm_util.at`、`scripts/regen-vue.mjs`、生成产物 `gen/front/vue/src/components/{GraphGlobalOverlay,GraphLocalPanel}.vue` 与 `useEditorStore.ts`、规范增量 `docs/specs/{editor-host-capabilities,wiki-link-navigation}.md` 以及 `tests/default-editor/062/` 全套用例。核实 `app.at` 为 9588 行（< 9700 行红线，6 个纯大纲辅助函数已抽取至 `pkm_util.at`），核实上游 5 仓、`vendor/themes` 与 legacy `specs.json` 零改动。
  - **定向测试与相邻回归独立复跑**（隔离端口 `9627`/`6281`，`PATH="/usr/lib/chatgpt/resources:$PATH"` Node v24）：
    - `--plan 062`：**2/2 PASS（61/61 断言，`4060 ms` / `4064 ms`，均 ≤ `10000 ms`）**。
    - `--plan 060`：**3/3 PASS（71/71 断言，`2216 ms` / `2414 ms` / `1820 ms`）**。
    - `--plan 061`：**3/3 PASS（119/119 断言，`601 ms` / `5905 ms` / `2756 ms`）**。
  - **独立对抗探针（17/17 PASS）**：针对 `9822892` 在独立端口（`9637`/`6291`）运行 Chromium + 编译 Rust 后端专项探针，实证循环图/自环/多解链路、空工作区、无打开文档局部星图空态、节点拖拽与画布平移、标签隐藏、`Escape` 三层优先级、全局图谱内幽灵节点建页、核心枢纽跳转、无界 `requestAnimationFrame` 空转检测与零写盘红线。
  - **视觉截图目视核验**：逐张通过 `read_file` 审看 `/home/zpm/autostack/plan-artifacts/plan-062/` 下 `v01-global-graph-dark.png`、`v01-global-graph-light.png`、`v02-local-graph-sidebar-dark.png`，对照设计图 `docs/plans/attachments/designs/062-interactive-knowledge-graph.jpg`。
- 未运行范围（如实保留）：原生 AV 桌面窗口（Iced）Canvas 渲染不在本计划无头终审范围内，已在 SD-01 已知限制中明确记录。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-062/`；审阅前全部 6 仓 `git status -s` 干净。

| 仓 | 分支 | 基点 | 受审 HEAD (`reviewed_commit`) | 改动范围核查 |
| --- | --- | --- | --- | --- |
| `auto-jade` | `plan-062-dev` | `3ca4664` | **`9822892b32fb3c6abdaa5e4e66bb21225c166408`** | 17 文件（+2935/-148）；**零改 `vendor/themes`、零写 legacy `specs.json`** |
| `auto-ui` | `master` | `1940ef37` | **`1940ef376b292372411b740cf748c8a5ebf4ce7a`** | 只读零改动 |
| `auto-down` | `master` | `ec81459e` | **`ec81459e1beb996235032d3f077124276cb858ab`** | 只读零改动 |
| `auto-lang` | detached `HEAD` | `da56e1b7` | **`da56e1b78408a468919708abf5d5dfaf84affaa2`** | 只读零改动 |
| `auto-web` | `master` | `f5ea2536` | **`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`** | 只读零改动 |
| `auto-parser` | `main` | `9413f741` | **`9413f7411e2f8ffb95b49a1fb9a18924aa696bb9`** | 只读零改动 |

- 前置依赖：`depends_on: [PLAN-061]` 已在基线内，且 PLAN-060/061 独立复跑全部零回归。
- 语义基线：PLAN-062 r1（`docs/plans/062-interactive-knowledge-graph.md`）§2 架构方案、§3 详细设计与规范增量、§4 测试设计、§5 执行步骤。

## 3. 验收 → 证据映射

| 验收项 | 状态 | 实测与核查摘要 |
| --- | --- | --- |
| **AC-01 / V-01（T-01）** 纯客户端力导向图谱引擎与全局知识图谱视图（`Ctrl+G`、Ribbon、视图菜单、`Ctrl+Shift+P`、聚类着色、孤页/悬空/标签开关、搜索、悬停 1 跳邻域高亮与浮卡、缩放/平移/拖拽/复位、点击开页、`Escape` 归还焦点、零写盘） | **通过** | `062-v01-global-graph-and-filters-vue` **36/36 (`4060 ms`)** + 独立探针 P04..P16 实证：仅消费只读 `GET /api/link_index?path=&depth=8` 与 `GET /api/tags_index?path=&depth=8`；节点/边/孤页/悬空计数与 `按目录`/`按标签`/`按格式`（`.ad` `#6366f1` vs `.md` `#10b981`）精确；自环过滤、多解链接不伪造幽灵节点、循环图无 `NaN`；节点拖拽实时更新相连边且不误跳文档；滚轮缩放/画布平移/居中复位工作准确；`CreateConfirm` 模态与命令面板在 `Escape` 优先级链中均高于全局图谱，聚焦 `.jade-graph-search` 按 `Escape` 关闭图谱并归还焦点至 `.cm-content`；浮卡与图例全部通过 `textContent` 安全渲染；布局采用确定性有界 `Float64Array` 循环（≤90 迭代），布局完成后 `250 ms` 内 `requestAnimationFrame` 调用数为 `0`；卸载/关闭调用 `destroy()` 清理全部 5 个事件监听器；全程零写盘、零 `active_rev` 递增、零外网请求、零 `pageerror`。 |
| **AC-02 / V-02（T-02）** 右栏局部星图（1/2 跳无向 BFS 深度同步、切页重中心、空态）与悬空幽灵节点安全建页链路、200 节点性能预算 | **通过** | `062-v02-local-graph-and-ghost-create-vue` **25/25 (`4064 ms`)** + 独立探针 P01..P03、P08、P13 实证：右栏第四页签「图谱」切入不触发偏好落盘，无打开文档时展示友好空态 `.jade-graph-local-empty`；链式拓扑 `A->B->C->D` 下 1 跳精确含 `{A,B,ghost}`、2 跳精确扩至 `{A,B,C,ghost}` 且排除 3 跳 `D`，切页即时重中心同步且复用缓存模型零重复拉取；点击幽灵节点（局部星图与全局图谱双路径均已验证）统一经 `ActGraphCreateGhost` → `CreateClick` → `CreateConfirm` 弹层：取消零写盘、确认建页后索引刷新并由虚线幽灵转为实心可打开节点；200 节点 / 236 边确定性布局实测 **`16.8 ms`**（远低于 150 ms 预算）。 |
| **T-03 回归与视觉质量** 明暗双主题截图、PLAN-060/061 零回归、`app.at` 体量红线 | **通过** | `--plan 060` **3/3 PASS（71/71）**、`--plan 061` **3/3 PASS（119/119）**；`app.at` = 9588 行（< 9700）；3 张 Dark/Light 截图目视核验达标（见 §5）。 |
| **SD-01 / SD-02 规范增量** | **冻结一致** | `docs/specs/editor-host-capabilities.md` §1.17 与 `docs/specs/wiki-link-navigation.md` §9 与代码实现、测试证据及已知限制（原生 AV 桌面端留待后续）完全一致；零 legacy `specs.json` 写入。 |

## 4. 实测记录

### 4.1 定向计划与相邻回归（本会话独立复跑 @ `9822892`，2026-12-25）

命令前缀：`export PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_EXE=/home/zpm/autostack/auto-man/target/debug/auto CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-062/target AUTO_JADE_PORT=9627 AUTO_JADE_VUE_PORT=6281`

| 套件 / 用例 | 断言（实测 / 下限） | wallMs | ≤ 10000 ms | 结果 |
| --- | --- | --- | --- | --- |
| `062-v01-global-graph-and-filters-vue` | 36/36（≥28） | `4060 ms` | 是 | **PASS** |
| `062-v02-local-graph-and-ghost-create-vue` | 25/25（≥22） | `4064 ms` | 是 | **PASS**（200 节点布局 `16.8 ms`） |
| `060-v01-palette-and-autocomplete-vue` | 27/27（≥22） | `2216 ms` | 是 | **PASS** |
| `060-v02-split-pin-hover-vue` | 23/23（≥22） | `2414 ms` | 是 | **PASS** |
| `060-v03-properties-and-search-ops-vue` | 21/21（≥20） | `1820 ms` | 是 | **PASS** |
| `061-v01-publishing-capability-backend` | 63/63（≥28） | `601 ms` | 是 | **PASS** |
| `061-v02-publish-brick-and-fallback-vue` | 21/21（≥21） | `5905 ms` | 是 | **PASS** |
| `061-v03-editor-brick-and-block-sync-vue` | 35/35（≥24） | `2756 ms` | 是 | **PASS** |

### 4.2 独立对抗探针（17/17 PASS，0 failures）

在隔离端口 `9637`/`6291` 实跑覆盖以下未在常规用例充分覆盖的边界：
- `P01-local-empty-state`：未打开文档时切至右栏「图谱」展示空态 `打开工作区文档以查看局部星图` 与 `打开全局图谱` 按钮。
- `P02/P02b-hop2-active-class`：点击 `2 跳` 后 `.jade-graph-hop-2` 正确持有 `jade-graph-hop-active` 且离开悬停后背景色与 `1 跳` 明确区分（`rgba(156, 130, 235, 0.992)` vs `rgba(0, 0, 0, 0)`）。
- `P03-local-zoom-reset`：局部星图滚轮缩放至 `1.12` 后点击 `复位` 精确归 `1`。
- `P04-cycle-selfloop-ambiguous`：3 节点环 `a<->b->c->a` + 自环 `[[a]]` + 同名双文件多解 `[[Dup]]` + 幽灵 `[[GhostPage]]` + 孤页 `solo.ad` → 精确渲染 7 节点 / 5 边，自环过滤、无 `ghost:Dup`、有 `ghost:GhostPage`、零 `NaN` 坐标。
- `P05-toggle-labels-off`：关闭 `显示标签` 后非活动节点标签 `opacity="0"`，当前活动节点标签保持可见（`0.92`）。
- `P06-node-drag-no-nav`：拖拽节点 `b.ad` 位移 `(+45, +30)` 后节点 `transform` 与关联边 `x1` 实时更新，不触发文档打开且全局图谱保持打开。
- `P07-canvas-pan-and-reset`：拖拽空白背景平移画布（`translate(70.0, 50.0)`）后点 `居中复位` 归零至 `translate(0.0, 0.0) scale(1.000)`。
- `P08-escape-modal-before-graph`：全局图谱内点击幽灵节点弹出 `CreateConfirm` 后按 `Escape`，仅关闭 `CreateConfirm`、全局图谱保持打开且零磁盘写。
- `P09-escape-cmdpalette-before-graph`：全局图谱上唤起 `Ctrl+Shift+P` 后按 `Escape`，仅关闭命令面板、全局图谱保持打开。
- `P10-escape-from-search-returns-focus`：聚焦 `.jade-graph-search` 输入后按 `Escape`，关闭全局图谱并将焦点归还至 `.cm-content`。
- `P11-top-hub-click-opens-doc`：点击 `.jade-graph-top-hub` 关闭全局图谱并打开核心枢纽文档 `a.ad`。
- `P12-zero-disk-writes-readonly`：上述全部只读交互前后工作区快照逐字节恒等。
- `P13-ghost-create-from-global-graph`：从全局图谱点击幽灵节点并确认创建后，`GhostPage.ad` 落盘且全局图谱实时刷新为实心节点（`data-ghost-count=0`）。
- `P14-no-unbounded-raf-spin`：渲染稳定后 `250 ms` 窗口内 `requestAnimationFrame` 调用次数为 `0`。
- `P15-zero-pageerrors-ws1`：全程零未捕获 `pageerror`。
- `P16-empty-workspace-renders-cleanly`：空工作区打开全局图谱渲染 0 节点与空态提示 `当前筛选条件下暂无节点`，零报错。

## 5. 视觉审查（对照 `062-interactive-knowledge-graph.jpg`）

逐张通过 `read_file` 审阅 `/home/zpm/autostack/plan-artifacts/plan-062/` 下 3 张截图：
- `v01-global-graph-dark.png`：顶部控制条单行紧凑排布清晰（标题、搜索框、3 聚类胶囊、3 过滤开关、`居中复位` 与关闭钮无挤压无重叠）；次行统计徽章（`8 节点 · 10 连接 · 1 孤页 · 2 悬空`）、可点击核心枢纽胶囊（`核心枢纽：知识总览 (6)`）与右侧簇色图例层次分明；深色点阵画布对比度优秀，活动节点双圈光环、虚线 `+` 幽灵节点与斜体标签、孤页位置及双向有向边箭头均清晰可读，无裁切。
- `v01-global-graph-light.png`：浅色主题下工具条背景、胶囊描边、点阵画布、节点色相与文字对比度均良好，无暗字撞底或控件溢出。
- `v02-local-graph-sidebar-dark.png`：右栏 4 页签（`大纲 / 反链 / 历史 / 图谱`）排布整齐无溢出，局部星图头栏（`1 跳 / 2 跳 / 复位 / 展开全局`）与次行（`chain-a` / `4 节点 · 3 连接`）清爽，中心活动光环节点、相邻节点与幽灵节点在 260px 窄栏内无裁切。

## 6. 发现与非阻断观察

**当前阻断发现：0 条（0 blocking findings）。**

记录以下 3 条非阻断打磨建议（供后续迭代择机优化，不影响 PLAN-062 验收与合入）：
1. **激活胶囊悬停色覆盖（低 / 视觉细节）**：`src/front/graph_panel.at` 中 `graph_pill_cls` 与 `graph_hop_cls` 复用 `Button variant="ghost"`，其内置 `hover:bg-accent hover:text-accent-foreground` 会在鼠标悬停于已激活胶囊时临时盖过 `bg-primary`（导致 `v02-local-graph-sidebar-dark.png` 在点击 `2 跳` 80ms 后截图时正处于悬停与 `duration-150` 过渡中；探针 P02 已证实移开鼠标后激活态渲染完全正确）。后续可为激活态补加 `hover:bg-primary/90 hover:text-primary-foreground`。
2. **异步取消序号早退（低 / 代码健壮性）**：`scripts/knowledge-graph-client.ts::syncKnowledgeGraphs` 在 `!globalOpen && !localVisible` 早退分支前未递增 `renderSeq`（当前因 Vue `v-if` 已卸载宿主 DOM 无实际副作用，后续在早退前 `++renderSeq` 可进一步收紧竞态窗口）。
3. **统计栏核心枢纽展示数量（极低 / 文案对齐）**：§0 摘要提及「核心枢纽 Top 3」，实际实现与 §3 规格及截图采用单行紧凑的 Top 1 可点击核心枢纽胶囊（`.jade-graph-top-hub`），视觉简洁无拥挤；无功能缺口。

## 7. 冻结规范增量与后续关口

- **冻结规范增量**（已核对一致，由 T-05 随合入发布）：
  - `SD-01`：`docs/specs/editor-host-capabilities.md` §1.17
  - `SD-02`：`docs/specs/wiki-link-navigation.md` §9
- **待关闭关口**：T-05（`merge`）— fast-forward 合入 `plan-062-dev`、更新路线图与计划归档并清理 `/home/zpm/autostack/.wt/jade-062`。
