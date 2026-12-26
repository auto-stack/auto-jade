# PLAN-068 独立终审（T-04 · Final Review）

- plan_id: PLAN-068 · plan_revision: 1 · feature_name: 混合相关性检索引擎（BM25 + 结构化算子）与跨文件预览式安全批量替换
- review_scope: **final**
- verdict: **`pass`**（Round 2 独立复审通过，受审实现提交 **`f452653`**：`F-01` 已彻底关闭。`scripts/hybrid-search-client.ts` 已在 `searchLoading` / `planLoading` 期间屏蔽过期卡片并渲染加载占位、为 `.jade-hs-results` / `.jade-hs-plan-files` 绑定 `data-query` / `data-find`、增设 `planSeq` 乱序防串台守卫并在 `planLoading` 期间禁用 `.jade-hs-commit-btn` 与拦截 `commitReplace()`，`gen/front/vue/src/hybrid-search.ts` 同步一致；`068-v02` 等待选择器绑定当前查询/查找串。独立连续 3 轮复跑 `--plan 068` **3/3 全绿（0 抖动，50/50 + 27/27，全案 `wallMs <= 10000 ms`）**，9/9 独立前端对抗探针复验通过；叠加 Round 1 未受影响证据（`068-v01`、32/32 后端对抗探针、`--plan 067` 2/2 PASS、`knowledge-provider/1/health` HTTP 200、明暗双主题视觉截图与 SD-01/SD-02/SD-03 冻结一致，上游 5 仓、`vendor/themes`、`specs.json` 零改动，`app.at` = `9447` 行 `< 9700`），0 条遗留阻断发现，可移交 T-05 归档合入。）
- 审阅日期：2026-12-26（Round 1 `needs_fix` @ `a37a7d7` → Round 2 `pass` @ `f452653`）
- reviewed_commit：
  - `auto-jade`：**`f4526532a62245b559aa56dfb06a015171f4bd4a`**（分支 `plan-068-dev`，基点 `1fe5edc79cdca09c1e32e42030147766077f84e1`；Round 1 基线 `a37a7d7d3207f46a6f11c77975c1922df5892ab1`）
  - `auto-ui`：**`054fe4b4638af8a74a3d0902b0bef375d4e460ca`**（干净零改动）
  - `auto-down`：**`ec81459e1beb996235032d3f077124276cb858ab`**（干净零改动）
  - `auto-lang`：**`94d10faf0ed8b7b79f2e3ae740f77a75b8c1689d`**（干净零改动）
  - `auto-web`：**`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`**（干净零改动）
  - `auto-parser`：**`1f0973b43a43837f3229ef71b751ac5a1a14ff1c`**（干净零改动）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与 work 会话分离），严格遵守 review 阶段不修改实现与测试代码、不执行合入纪律；仅在 `auto-jade` 工作树提交本评审报告与计划文档状态/§6 回执（documentation-only 提交，保持 `reviewed_commit = a37a7d7` 不变）。
- 亲测与实勘范围：
  - **全量 diff（`1fe5edc..a37a7d7`，20 文件 +4755/-11）逐文件审计**：完整审读 `src/back/hybrid_search.at`（2113 行）、`src/back/api.at` diff（核实原 `<<<<<<< HEAD` 残留冲突标记已干净移除，全仓 `src/ scripts/ docs/ tests/` 零冲突标记）、`scripts/hybrid-search-client.ts`（1396 行）、`src/front/hybrid_search_panel.at`、`src/front/{editor_store,pkm_util,app}.at` diff（`app.at` = `9447` 行 `< 9700`）、`scripts/regen-vue.mjs` diff、规范增量 `docs/specs/{name-search,editor-host-capabilities,editor-safety}.md` 及 `tests/default-editor/068/`。核实 `.wt/jade-068/` 内上游 5 仓、`vendor/themes` 与 legacy `specs.json` 100% 干净零改动。
  - **定向套件与相邻回归独立复跑**（隔离端口 `AUTO_JADE_068_PORT=9687 AUTO_JADE_068_FRONT_PORT=6881`，`PATH="/usr/lib/chatgpt/resources:$PATH"` Node v24）：
    - `--plan 068` 连续 4 轮实测：`068-v01` 4/4 PASS（50/50，`200–246 ms`）；**`068-v02` 2/4 FAIL**（详见 `F-01`）。
    - `--plan 067`：**2/2 PASS**（`067-v01`: 68/68, `203 ms`；`067-v02`: 28/28, `4717 ms`）。
    - `POST /api/knowledge-provider/1/health` 独立探针返回 `200 {"status":"ok","interface":"quick-lookup.knowledge-provider/1"}`（确认 `knowledge.at` 共同编译运行无冲突）。
  - **独立对抗探针**：运行 32 项后端对抗探针 + 9 项 Playwright 前端对抗探针（详见 §4.2），41/41 全部通过。
  - **视觉截图目视核验**：通过 `read_file` 审阅 `/home/zpm/autostack/plan-artifacts/plan-068/{v01-hybrid-replace-dark.png,v01-hybrid-replace-light.png}`，对照设计图 `docs/plans/attachments/designs/068-hybrid-search-and-safe-replace.jpg`。
- 未运行范围（如实保留）：
  - 原生 AV 桌面窗口（Iced）的高级检索与跨文件批量替换浮层不在本轮无头审阅范围内，已在 SD-02 已知限制中如实声明。
  - `tests/default-editor/058/` 历史 harness 查找 Windows 风格路径 `rust-workspace/*-back/bin/debug/*.exe`，本轮以实编 Rust 后端 `POST /api/knowledge-provider/1/health` 实测替代验证提供方共编可用性。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-068/`；审阅前全部 6 仓 `git status -sb` 干净。

| 仓 | 分支 | 基点 | 受审 HEAD (`reviewed_commit`) | 改动范围核查 |
| --- | --- | --- | --- | --- |
| `auto-jade` | `plan-068-dev` | `1fe5edc` | **`f4526532a62245b559aa56dfb06a015171f4bd4a`** | 20 实现/测试文件 + 审阅文档；`app.at` 9447 行（`< 9700`）；`api.at` 残留冲突标记已清零；`scripts/hybrid-search-client.ts` 与 `gen/front/vue/src/hybrid-search.ts` 逐字节一致；**零改 `vendor/themes`、零写 legacy `specs.json`** |
| `auto-ui` | detached `HEAD` | `054fe4b4` | **`054fe4b4638af8a74a3d0902b0bef375d4e460ca`** | 只读零改动 |
| `auto-down` | detached `HEAD` | `ec81459e` | **`ec81459e1beb996235032d3f077124276cb858ab`** | 只读零改动 |
| `auto-lang` | detached `HEAD` | `94d10faf` | **`94d10faf0ed8b7b79f2e3ae740f77a75b8c1689d`** | 只读零改动 |
| `auto-web` | detached `HEAD` | `f5ea2536` | **`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`** | 只读零改动 |
| `auto-parser` | detached `HEAD` | `1f0973b4` | **`1f0973b43a43837f3229ef71b751ac5a1a14ff1c`** | 只读零改动 |

- 前置依赖：`depends_on: [PLAN-067]` 已在基线内，且 `--plan 067` 独立复跑 2/2 PASS 零回归。
- 语义基线：PLAN-068 r1（`docs/plans/068-hybrid-search-and-safe-replace.md`）§0/§2/§3 核心规格与规范增量（SD-01/SD-02/SD-03）、§4 测试设计、§5 执行步骤。

## 3. 验收 → 证据映射

| 验收项 | 状态 | 实测与核查摘要 |
| --- | --- | --- |
| **AC-01 / V-01（T-01）** 后端 `hybrid_search`、`workspace_replace_plan`、`workspace_replace_commit` 与四重安全校验 | **通过** | `068-v01-hybrid-search-and-replace-backend` **50/50（4/4 次全绿，`200–246 ms`）** + 独立后端对抗探针 **32/32 PASS**：BM25 多字段加权（标题/H1 3.0× > 标签 2.2× > 正文 1.0× + 短语 +2.5）排序确定且空工作区/单文档/0 字节文档零除零错误；CJK 单字/双字 bigram + ASCII 小写词元分词与 9 类算子（`path:`/`tag:`/`status:`/`priority:`/`ext:`/`has:tasks`/`has:links`/`-exclude`/`"phrase"`）及未闭合引号/空算子值全部优雅处理；纯只读扫描零写盘并排除点目录/点文件/软链/非 UTF-8；`workspace_replace_plan` 跳过 BOM+CRLF Frontmatter 及 ```` ``` ````/`~~~` 围栏代码块；`workspace_replace_commit` 严密拦截工作区内/外软链、点目录/点文件、`.txt`、路径穿越、陈旧版本（`conflict`）、mid-UTF-8 3 字节 CJK 与 4 字节 emoji 偏移（零 panic）、重叠区间 `[0,5)+[3,8)` 与重复区间 `[0,5)+[0,5)`（`mismatch` 零写盘）；支持 `replace: ""` 删除与相邻非重叠区间乱序提交、单文件失败隔离，BOM/CRLF 与未命中字节 100% 逐字节恒等；JSON 字符串经 `json.encode` 完整转义 RFC 8259。 |
| **AC-02 / V-02（T-02）** 双模工作台 UI、XSS 防护、脏标签自动禁选、干净标签同步与 `Escape` 归焦 | **通过（Round 2 @ `f452653`）** | `F-01` 已关闭：`scripts/hybrid-search-client.ts` 在 `searchLoading` / `planLoading` 期间渲染加载占位不展示旧卡片、标注 `data-query` / `data-find`、增设 `planSeq` 守卫并在 `planLoading` 期间禁用 `.jade-hs-commit-btn` 与保护 `commitReplace()`，`gen/front/vue/src/hybrid-search.ts` 完全同步；`068-v02` 连续 3 轮 27/27 PASS（`3974–4080 ms`），9/9 独立前端对抗探针（全链路 XSS 转义、脏标签程序篡改 DOM/Set 仍零写盘、`BaseSyncCleanTab` 同步后二次编辑 + `Ctrl+S` 零冲突、UI 空串删除、`Escape` 归焦 `.cm-content`）全部通过。 |
| **T-03 测试覆盖、回归与体量红线** | **通过（Round 2 @ `f452653`）** | `--plan 068` 连续 3 轮 **3/3 PASS**（`068-v01`: 50/50 `199–222 ms`；`068-v02`: 27/27 `3974–4080 ms`，全案 `<= 10000 ms`）、`--plan 067` 2/2 PASS（`203 ms` / `4717 ms`）、`app.at` = `9447` 行（`< 9700`）、明暗双主题截图视觉高保真通过。 |
| **SD-01 / SD-02 / SD-03 规范增量** | **冻结一致** | `docs/specs/name-search.md` §6、`docs/specs/editor-host-capabilities.md` §1.23 与 `docs/specs/editor-safety.md` §16 准确覆盖全部接口、算子、四重校验、脏标签守卫与已知限制；零 legacy `specs.json` 写入。 |

## 4. 实测记录

### 4.1 定向计划与相邻回归（独立复跑 @ `a37a7d7`）

命令前缀：`export PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_EXE=/home/zpm/autostack/auto-man/target/debug/auto CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-068/target`

| 套件 / 用例 | 轮次 | 断言（实测 / 下限） | wallMs | ≤ 10000 ms | 结果 |
| --- | --- | --- | --- | --- | --- |
| `068-v01-hybrid-search-and-replace-backend` | 第 1–4 轮 | 50/50（≥42） | `200–246 ms` | 是 | **PASS (4/4)** |
| `068-v02-hybrid-search-replace-vue` | 第 1 轮 | 26/27（≥26） | `3972 ms` | 是 | **FAIL (`F-01`)** |
| `068-v02-hybrid-search-replace-vue` | 第 2 轮 | 27/27（≥26） | `3827 ms` | 是 | **PASS** |
| `068-v02-hybrid-search-replace-vue` | 第 3 轮 | 26/27（≥26） | `3977 ms` | 是 | **FAIL (`F-01`)** |
| `068-v02-hybrid-search-replace-vue` | 第 4 轮 | 27/27（≥26） | `3834 ms` | 是 | **PASS** |
| `067-v01-unlinked-calendar-health-backend` | 独立复跑 | 68/68（≥35） | `203 ms` | 是 | **PASS** |
| `067-v02-health-calendar-mentions-vue` | 独立复跑 | 28/28（≥28） | `4717 ms` | 是 | **PASS** |
| `POST /api/knowledge-provider/1/health` | 独立探针 | HTTP 200 | `< 50 ms` | 是 | **PASS** |

### 4.1b Round 2 定向复验（独立复跑 @ `f452653`）

| 套件 / 用例 | 轮次 | 断言（实测 / 下限） | wallMs | ≤ 10000 ms | 结果 |
| --- | --- | --- | --- | --- | --- |
| `068-v01-hybrid-search-and-replace-backend` | Run 1/3 | 50/50（≥42） | `211 ms` | 是 | **PASS** |
| `068-v02-hybrid-search-replace-vue` | Run 1/3 | 27/27（≥26） | `4080 ms` | 是 | **PASS** |
| `068-v01-hybrid-search-and-replace-backend` | Run 2/3 | 50/50（≥42） | `222 ms` | 是 | **PASS** |
| `068-v02-hybrid-search-replace-vue` | Run 2/3 | 27/27（≥26） | `3974 ms` | 是 | **PASS** |
| `068-v01-hybrid-search-and-replace-backend` | Run 3/3 | 50/50（≥42） | `199 ms` | 是 | **PASS** |
| `068-v02-hybrid-search-replace-vue` | Run 3/3 | 27/27（≥26） | `3993 ms` | 是 | **PASS** |
| 独立前端对抗探针（FE1–FE5 复验） | Round 2 | 9/9 | `< 5000 ms` | 是 | **PASS** |

### 4.2 独立对抗探针（@ `a37a7d7`）

| 组别 | 探针覆盖场景 | 结果 | 摘要 |
| --- | --- | --- | --- |
| **后端 P1** | 空工作区（0 篇文档）执行 `hybrid_search`（中文/空查询）与 `workspace_replace_plan` | **PASS (4/4)** | 全部 `ok: true`、`total_docs: 0`、无除零错误、零磁盘写入 |
| **后端 P2** | 单文档 0 字节空文件 `empty.md` 工作区执行 `hybrid_search` | **PASS (2/2)** | 命中标题 stem 且 `score > 0`，无除零错误 |
| **后端 P3a** | 未闭合引号 `"测试汉字与🚀`、未闭合排除引号 `-"测试汉字`、全空算子值 `path: tag: tag:# status: priority: ext: has: ""`、单字 CJK `箭`、反斜杠/引号/Tab/HTML 特殊字符 | **PASS (5/5)** | 全部优雅解析返回合法 RFC 8259 JSON，`match_text` 逐字精确，零写盘 |
| **后端 P3b** | `workspace_replace_plan` 空 `find: ""` 与多行 `find: "a\nb"` 拒接 | **PASS (3/3)** | 返回 `ok: false`，零磁盘写入 |
| **后端 P3c–d** | `workspace_replace_commit` 重叠区间 `[0,5)+[3,8)` 与重复区间 `[0,5)+[0,5)` | **PASS (4/4)** | 全部拒绝记 `status: "mismatch"`，零磁盘写入 |
| **后端 P3e** | 4 字节 emoji `🚀` 中段偏移（`byte_start` 中断与 `byte_end` 中断） | **PASS (3/3)** | 均返回 `status: "mismatch"`，后端零 panic、零磁盘写入 |
| **后端 P3f** | 工作区内软链、工作区外软链、点目录 `.secret/hidden.md`、点文件 `.hidden.ad`、非 md/ad `.txt` | **PASS (2/2)** | 5/5 拒绝记 `status: "invalid"`，全部目标零写入 |
| **后端 P3g–h** | 无 Frontmatter 的 BOM+CRLF 文档同行多处 `replace: ""` 删除、大小写开关对比、重叠失败+合法删除混合批处理隔离、乱序相邻非重叠区间 `[AA]+[BB]` | **PASS (9/9)** | 单文件失败严格隔离，合法文件 BOM+CRLF 与未命中字节 100% 恒等 |
| **前端 FE1–FE5** | 标题/标签/正文/查询/查找/替换/回执全链路 XSS 载荷；脏标签程序篡改 checkbox + `checkedPaths.add` 绕过尝试；UI 空串 `replace: ""` 删除；`Escape` 归焦 `.cm-content`；`BaseSyncCleanTab` 同步后二次用户输入 + `Ctrl+S` 保存 | **PASS (9/9)** | 全链路零脚本执行；脏标签即使被程序篡改 DOM/Set 仍零磁盘写入；同步后二次编辑 `Ctrl+S` 保存 `conflict_open=false, dirty=false` 且磁盘同时保留替换结果与新编辑内容 |

## 5. 发现与闭环记录

**当前遗留阻断发现：0 条（0 open blocking findings）。**

### `F-01`（Round 1 Blocking → **Round 2 已验证关闭 @ `f452653`**）· 新一轮检索/替换计划加载期未隔离过期 DOM，导致 `068-v02` 50% 概率读到上一轮搜索结果失败

- **违反契约 / 不变式**：PLAN-068 §4 `068-v02-hybrid-search-replace-vue` 必选验收测试稳定通过，以及前端异步检索/替换预览状态一致性（禁止在新查询/新计划请求在途时展示可点击的上一轮过期卡片或允许提交过期替换计划）。
- **复现输入与现象**：
  - 命令：`AUTO_JADE_068_PORT=9687 AUTO_JADE_068_FRONT_PORT=6881 node scripts/editor-check.mjs --plan 068`（commit `a37a7d7`）。
  - 实际结果：连续 4 次运行失败 2 次（第 1、3 轮），均报：
    `FAIL  Smart Search hit reports exact 1-based line 14 ({"actual":2,"expected":14})`（`26/27 passed`，`3972 ms` / `3977 ms`）。
  - 预期结果：稳定 100% 返回 `'LegacyToken'` 对应的第 14 行命中并 27/27 PASS。
- **根因定位**：
  1. `scripts/hybrid-search-client.ts`（`runSearch()` L842–868、`render()` L1064–1108）：触发第 2 次检索（`'LegacyToken'`）时，`this.searchLoading = true` 并调用 `rerenderIfMounted()`，但 `this.searchResp` 仍保留第 1 次检索（`'tag:架构 混合检索引擎'`）的响应，`render()` 照常输出旧 `.jade-hs-card[data-path="notes/检索引擎规范.ad"] .jade-hs-hit`（其中第 1 条命中为第 2 行 `title: 混合检索引擎规范`），且 `.jade-hs-results` 未标记当前 `data-query`。真实用户在新查询返回前点击卡片也会跳到旧查询位置。
  2. 同类竞态亦存在于跨文件替换模式：`scripts/hybrid-search-client.ts`（`runReplacePlan()` L871–912、`render()` L1157 & L1190–1238）在 `this.planLoading === true` 期间仍渲染旧 `this.planResp.files` 且 `.jade-hs-commit-btn` 禁用条件为 `checkedCleanCount === 0 || this.committing`（漏掉 `|| this.planLoading`），允许在新预览扫描在途时误提交上一份过期替换计划。
  3. `tests/default-editor/068/v02-hybrid-search-replace-vue.test.mjs`（L142–151）：填入 `'LegacyToken'` 并点击 `.jade-hs-run-btn` 后直接 `waitForSelector('.jade-hs-card[data-path="notes/检索引擎规范.ad"] .jade-hs-hit')`，该选择器已由第 1 次检索满足而立即返回，随后读取的 `data-open-line` 命中了旧值 `2` 而非新值 `14`。
- **涉及路径**：
  - `scripts/hybrid-search-client.ts`
  - `tests/default-editor/068/v02-hybrid-search-replace-vue.test.mjs`
  - `gen/front/vue/src/hybrid-search.ts`（经 `node scripts/regen-vue.mjs` 同步）
- **最小修复与复验要求**：
  1. `scripts/hybrid-search-client.ts`：
     - `render()` 在 `this.searchLoading` 为 `true` 时渲染加载占位（不输出上一轮旧 `.jade-hs-card`），并在结果容器 `.jade-hs-results` 标注 `data-query="${escapeHtml(resp.query)}"`。
     - `render()` 在 `this.planLoading` 为 `true` 时禁用 `.jade-hs-commit-btn`（`checkedCleanCount === 0 || this.committing || this.planLoading`）并渲染扫描中占位（不展示旧 `plan.files`）。
  2. `tests/default-editor/068/v02-hybrid-search-replace-vue.test.mjs`：等待绑定当前查询的新结果（如 `.jade-hs-results[data-query="LegacyToken"] .jade-hs-card[data-path="notes/检索引擎规范.ad"] .jade-hs-hit`）。
  3. 执行 `node scripts/regen-vue.mjs` 同步 Vue 侧脚本。
  4. 最小复验：在修复提交上连续执行 **3 次** `AUTO_JADE_068_PORT=9687 AUTO_JADE_068_FRONT_PORT=6881 node scripts/editor-check.mjs --plan 068`，须 **3/3 全绿（50/50 + 27/27，全案 `wallMs <= 10000 ms`）**。
- **Round 2 关闭验证（@ `f452653`）**：已核验 `git diff e8b6c98..f452653`（全部 3 项修复到位并额外补齐 `planSeq` 乱序防串台守卫与 `commitReplace()` 护栏，`diff -u scripts/hybrid-search-client.ts gen/front/vue/src/hybrid-search.ts` 零差异），连续 3 轮独立执行 `--plan 068` **3/3 PASS**（`068-v01`: `211 / 222 / 199 ms`；`068-v02`: `4080 / 3974 / 3993 ms`）且 9/9 前端对抗探针复验全绿，正式关闭 `F-01`。

## 6. 视觉审查（对照 `068-hybrid-search-and-safe-replace.jpg`）

通过 `read_file` 逐张核验 `/home/zpm/autostack/plan-artifacts/plan-068/` 全部 2 张截图：
- **`v01-hybrid-replace-dark.png`（暗色主题）**：清晰还原设计图——居中深色圆角悬浮工作台（半透明背景遮罩保留编辑器上下文）、顶栏「高级检索与跨文件批量替换」品牌标 + 居中双模切换（`智能检索 (BM25)` / 靛蓝高亮 `跨文件替换`）+ 右侧 `Esc 关闭 ×`；查找/替换/可选范围过滤三输入框与「跳过 Frontmatter 与代码块」「区分大小写」勾选框排布工整；状态栏汇总「命中 3 个文件 · 4 处 · 已勾选 2 个干净文件（2 处）· 自动保护 1 个脏标签」及全选/取消全选/靛蓝主按钮「执行安全批量替换 (PLAN-044)」；3 张文件卡分别展示翠绿 `1 处命中 · PLAN-044 锁定` 与脏文档 `notes/核心设计.ad` 的禁选置灰勾选框 + 琥珀色 `⚠ 未保存修改 · 已自动保护跳过` 徽章；红删（`-`）/绿增（`+`）等宽 Diff 行对比度充足，XSS 样本 `<img src=x onerror="window.__xss068=1">` 原样转义可见，无裁切溢出。
- **`v01-hybrid-replace-light.png`（亮色主题）**：纯白卡片与浅灰底板层级明快，红删/绿增 Diff 行、琥珀脏标签守卫徽章、翠绿锁定胶囊与靛蓝按钮均准确适配亮色语义变量，对比度优良，无暗色残留。

## 7. 冻结规范增量与后续关口

- **规范增量状态**（冻结一致，随 T-05 合入发布）：
  - `SD-01`：`docs/specs/name-search.md` §6
  - `SD-02`：`docs/specs/editor-host-capabilities.md` §1.23
  - `SD-03`：`docs/specs/editor-safety.md` §16
- **待关闭关口**：T-05（`merge`）— fast-forward 合入 `plan-068-dev`、更新路线图与计划归档并清理 `/home/zpm/autostack/.wt/jade-068`。
