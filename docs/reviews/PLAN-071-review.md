# PLAN-071 独立终审（T-04 · Final Review）

- plan_id: PLAN-071 · plan_revision: 1 · feature_name: AutoPulse 知识库全景统计、365 天写作热力图与知识中心度仪表盘
- review_scope: **final**
- verdict: **`pass`**（Round 1 独立终审一次通过，受审提交 **`61e351d`**。全量后端/前端代码逐行安全与算法审计通过，独立复跑 `--plan 071` 连续 2 轮 **2/2 全绿（0 抖动，全案 `wallMs <= 10000 ms`）**，`--plan 070` 连续 2 轮 **2/2 PASS**、`--plan 069` 连续 2 轮 **2/2 PASS** 零回归，32 项独立对抗探针 **32/32 PASS**，明暗双主题截图目视高保真通过，SD-01 规范增量冻结一致，上游 5 仓、`vendor/themes` 与 legacy `specs.json` 100% 干净零改动，`src/front/app.at` = `9557` 行 `< 9700`，**0 条阻断发现**，可移交 T-05 归档合入。）
- 审阅日期：2026-12-26
- reviewed_commit：
  - `auto-jade`：**`61e351d85dbdb961ca11a23ffaecb12954f21eb9`**（分支 `plan-071-dev`，基点 `f850ee2`）
  - `auto-ui`：**`054fe4b4638af8a74a3d0902b0bef375d4e460ca`**（干净零改动）
  - `auto-down`：**`ec81459e1beb996235032d3f077124276cb858ab`**（干净零改动）
  - `auto-lang`：**`a1b4432ae1ab77393d219be36b4995deea558f14`**（干净零改动）
  - `auto-web`：**`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`**（干净零改动）
  - `auto-parser`：**`1f0973b43a43837f3229ef71b751ac5a1a14ff1c`**（干净零改动）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与 work 会话分离），严格遵守 review 阶段不修改任何实现或测试代码、不执行合入纪律；仅提交本审阅报告与计划文档状态/§6 回执（documentation-only 提交，保持 `reviewed_commit = 61e351d` 不变）。
- 亲测与实勘范围：
  - **全量 diff（`f850ee2..61e351d`，19 文件 `+4211/-7`）逐文件审计**：完整审读 `src/back/pulse.at`（1735 行）、`src/back/api.at` diff、`scripts/autopulse-client.ts`（1371 行）、`scripts/hybrid-search-client.ts` diff、`gen/front/vue/src/{autopulse,hybrid-search}.ts`（`cmp -s` 逐字节一致）、`src/front/pulse_panel.at`、`src/front/{editor_store,pkm_util,app}.at` diff（`app.at` = `9557` 行 `< 9700`）、`scripts/regen-vue.mjs` diff、SD-01（`docs/specs/editor-host-capabilities.md` §1.26）及 `tests/default-editor/071/`。核实 `.wt/jade-071/` 内 5 个上游仓、`vendor/themes` 与 legacy `specs.json` 100% 干净零改动。
  - **定向套件与相邻回归独立复跑**（`PATH="/usr/lib/chatgpt/resources:$PATH"` Node v24，`AUTO_JADE_071_PORT=9717 AUTO_JADE_071_FRONT_PORT=7181`）：
    - `--plan 071` 连续 2 轮实测：**2/2 全绿（0 抖动）**（`071-v01` 56/56 `578 ms / 524 ms`；`071-v02` 30/30 `3702 ms / 3867 ms`，全案 `<= 10000 ms`）。
    - `--plan 070` 连续 2 轮回归：**2/2 PASS**（`070-v01` 48/48 `5 ms / 7 ms`；`070-v02` 45/45 `4509 ms / 4590 ms`）。
    - `--plan 069` 连续 2 轮回归：**2/2 PASS**（`069-v01` 64/64 `371 ms / 374 ms`；`069-v02` 32/32 `4091 ms / 4038 ms`）。
  - **独立对抗探针**：运行 32 项后端与无头 Chromium E2E 对抗探针（详见 §4.2），**32/32 PASS**（`3815 ms`）。
  - **视觉截图目视核验**：通过 `read_file` 逐张核验 `/home/zpm/autostack/plan-artifacts/plan-071/v01-autopulse-{dark,light}.png`，对照设计图 `docs/plans/attachments/designs/071-autopulse-heatmap-vault-analytics.jpg`。
- 未运行范围（如实保留）：
  - 原生 AV 桌面窗口（Iced）的 AutoPulse 仪表盘与多年度跨年切换不在本轮无头审阅范围内，已在 SD-01 已知未覆盖限制中如实声明。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-071/`；审阅前全部 6 仓 `git status --short` 干净。

| 仓 | 分支 | 基点 | 受审 HEAD (`reviewed_commit`) | 改动范围核查 |
| --- | --- | --- | --- | --- |
| `auto-jade` | `plan-071-dev` | `f850ee2` | **`61e351d85dbdb961ca11a23ffaecb12954f21eb9`** | 19 文件 `+4211/-7`；`src/front/app.at` = `9557` 行（`< 9700`）；`gen/front/vue/src/{autopulse,hybrid-search}.ts` 与 `scripts/` 源逐字节一致；**零改 `vendor/themes`、零写 legacy `specs.json`** |
| `auto-ui` | detached `HEAD` | `054fe4b4` | **`054fe4b4638af8a74a3d0902b0bef375d4e460ca`** | 只读零改动 |
| `auto-down` | detached `HEAD` | `ec81459e` | **`ec81459e1beb996235032d3f077124276cb858ab`** | 只读零改动 |
| `auto-lang` | detached `HEAD` | `a1b4432a` | **`a1b4432ae1ab77393d219be36b4995deea558f14`** | 只读零改动 |
| `auto-web` | detached `HEAD` | `f5ea2536` | **`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`** | 只读零改动 |
| `auto-parser` | detached `HEAD` | `1f0973b4` | **`1f0973b43a43837f3229ef71b751ac5a1a14ff1c`** | 只读零改动 |

- 前置依赖：`depends_on: [PLAN-070]` 已在基线内，`--plan 070` 与 `--plan 069` 独立复跑均连续 2 轮 2/2 PASS 零回归。
- 语义基线：PLAN-071 r1（`docs/plans/071-autopulse-heatmap-vault-analytics.md`）§0/§2/§3 核心规格与 SD-01、§4 测试设计、§5 执行步骤。

## 3. 验收 → 证据映射

| 验收项 | 状态 | 实测与核查摘要 |
| --- | --- | --- |
| **AC-01 / V-01（T-01）** `GET /api/vault_pulse` 纯只读统计、365 天热力图、Streak 与中心度后端引擎 | **PASS** | `src/back/pulse.at` 无任何写盘调用；`pl_validate_doc_path` + `pl_verify_existing_doc` 严格排除点目录（`.hidden`/`.auto-jade`）、软链文件、软链子目录、工作区内软链、非 UTF-8 二进制 `.ad` 与 `.txt`；日期归因严格按 `daily/YYYY-MM-DD.{ad,md}` > Frontmatter 合法 `updated`/`date`/`updated_at` > `mtime` 本地日期，含完整格里高利闰年校验（非法 `2026-02-29` 安全回退，未来/过旧日期安全越界过滤不崩溃）；`current_streak` 正确保留截至昨日的连续记录并在连续两天无文档时归零；字数/待办/双链/标签跳过 Frontmatter、多长度 ```` ``` ````/`~~~` 代码围栏与行内反引号；空工作区与 0 字节文档零除零；全字段 `json.encode(s)` 严格 RFC 8259 转义。`071-v01` 连续两轮 56/56 PASS + 对抗探针 B1–B5 全部 PASS。 |
| **AC-02 / V-02（T-02）** AutoPulse 主区仪表盘 UI、热力图交互钻取、标签/枢纽联动、XSS 防护与焦点归还 | **PASS** | `src/front/pulse_panel.at` + `scripts/autopulse-client.ts` 支持 Ribbon `.jade-ribbon-pulse` / `Ctrl+Shift+U` / 视图菜单 / `Ctrl+Shift+P` 唤起；`src/front/editor_store.at` 对 `PulseOpen` 与 `HybridSearchOpen`/`SlidesOpen`/`MindmapOpen`/`TasksOpen`/`GraphOpen`/`BaseOpen`/`CanvasOpen`/`HealthOpen`/`CalendarOpen`/`PubOpen`/`TplOpen` 实现完整双向互斥；4 大 KPI 卡片、365 格热力图、悬停提示、点击展开 `.jade-pulse-day-detail` 并一键开档、目录分布、点击高频标签关闭 Pulse 并联动 PLAN-068 高级检索预填 `tag:<name>`、点击 Top Hubs 开档均实测通过；标题/目录/标签/路径全量 `escapeHtml` 防 XSS；`Escape` 守卫外部可编辑输入与外部模态并精准归还焦点至 `.cm-content`。`071-v02` 连续两轮 30/30 PASS + 对抗探针 F1–F4 全部 PASS。 |
| **T-03 测试稳定性、零回归、体量红线与视觉验收** | **PASS** | `--plan 071` 2/2 连续全绿（`wallMs <= 3867 ms`），`--plan 070` 2/2 连续全绿，`--plan 069` 2/2 连续全绿；`src/front/app.at` = `9557` 行（`< 9700`）；`gen/front/vue/src/{autopulse,hybrid-search}.ts` 与 `scripts/` 源逐字节一致；暗/亮双主题截图高保真通过（详见 §5）。 |
| **SD-01 规范增量** | **冻结一致** | `docs/specs/editor-host-capabilities.md` §1.26 准确记载入口、前后端契约、纯只读零写盘、日期归因/Streak/XSS/互斥约束及 Iced 已知未覆盖限制；零 legacy `specs.json` 写入。 |

## 4. 实测记录

### 4.1 定向计划与相邻回归（独立复跑 @ `61e351d`）

命令前缀：`export PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_EXE=/home/zpm/autostack/auto-man/target/debug/auto CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-071/target`

| 套件 / 用例 | 轮次 | 断言（实测 / 下限） | wallMs | ≤ 10000 ms | 结果 |
| --- | --- | --- | --- | --- | --- |
| `071-v01-pulse-backend-analytics` | Run 1/2 | 56/56（≥42） | `578 ms` | 是 | **PASS** |
| `071-v02-autopulse-dashboard-vue` | Run 1/2 | 30/30（≥28） | `3702 ms` | 是 | **PASS** |
| `071-v01-pulse-backend-analytics` | Run 2/2 | 56/56（≥42） | `524 ms` | 是 | **PASS** |
| `071-v02-autopulse-dashboard-vue` | Run 2/2 | 30/30（≥28） | `3867 ms` | 是 | **PASS** |
| `070-v01-slides-mindmap-parser-unit` | 回归 1/2 | 48/48（≥40） | `5 ms` | 是 | **PASS** |
| `070-v02-slides-and-mindmap-vue` | 回归 1/2 | 45/45（≥36） | `4509 ms` | 是 | **PASS** |
| `070-v01-slides-mindmap-parser-unit` | 回归 2/2 | 48/48（≥40） | `7 ms` | 是 | **PASS** |
| `070-v02-slides-and-mindmap-vue` | 回归 2/2 | 45/45（≥36） | `4590 ms` | 是 | **PASS** |
| `069-v01-tasks-backend-one-byte-toggle` | 回归 1/2 | 64/64（≥44） | `371 ms` | 是 | **PASS** |
| `069-v02-autotasks-hub-vue` | 回归 1/2 | 32/32（≥32） | `4091 ms` | 是 | **PASS** |
| `069-v01-tasks-backend-one-byte-toggle` | 回归 2/2 | 64/64（≥44） | `374 ms` | 是 | **PASS** |
| `069-v02-autotasks-hub-vue` | 回归 2/2 | 32/32（≥32） | `4038 ms` | 是 | **PASS** |

### 4.2 独立对抗探针（@ `61e351d`，总计 32/32 PASS，耗时 `3815 ms`）

| 组别 | 探针覆盖场景 | 结果 | 摘要 |
| --- | --- | --- | --- |
| **B1（0 字节文档）** | 仅含 0 字节 `empty-file.ad` 的工作区 | **PASS (6/6)** | `total_docs=1`、`total_words=0`、`task_completion_pct=0`（零除零）、当日格 `docs=1, level>=1`、标题回退 stem、磁盘零写入 |
| **B2（日历边界与日期优先级）** | `daily/2026-02-29.ad`（非闰年日记）+ 合法 FM；非法 FM `2026-02-29` + 闰年 `2024-02-29`（>365 天）；全非法 FM 回退 `mtime`；未来 `2099-05-01`、古代 `1999-01-01`；ISO 时间戳 `YYYY-MM-DDTHH:MM:SSZ`；带尾部脏后缀 `YYYY-MM-DDgarbage` | **PASS (7/7)** | 非法 `2026-02-29` 均安全穿透回退；ISO 时间戳精确提取；脏后缀回退 `mtime`；超窗日期零越界零崩溃且不污染 365 格数组 |
| **B3（断签 Streak 对照）** | 仅 `d-2`、`d-3` 有文档（今日与昨日均为 0） | **PASS (2/2)** | `current_streak === 0` 且 `longest_streak === 2`；磁盘零写入 |
| **B4（4-tilde 嵌套围栏与行内双反引号）** | `~~~~` 围栏内嵌 ```` ``` ````、`- [ ] fake`、`[[future]]`、`#fake_tilde_tag`，以及 ```` ``#fake_double_tick [[ancient]]`` ```` 与转义 `\#escaped_tag` | **PASS (3/3)** | 所有伪任务/伪双链/伪标签严格屏蔽，仅统计围栏外真实项 |
| **B5（软链子目录、内链软链与控制字符）** | 软链子目录 `linked_dir -> outside_sub`、工作区内文件软链 `internal_symlink.ad -> future.ad`、YAML 标题含 `\u0007`/`\t`/`"`/`\` | **PASS (3/3)** | 软链子目录与工作区内软链全部排除（零双计零越界）；控制字符经 `json.encode(s)` 完整无损往返 RFC 8259 JSON；磁盘零写入 |
| **F1（目录/标题/标签全链路 XSS 与特殊字符标签点击）** | 目录名 `<img src=x onerror=window.__xssFolder=1>`、标题 `<b>Title</b><img ...>`、标签 `<svg/onload=window.__xssTag=1>` 与 `tag with "quotes" & space`；点击两枚标签胶囊联动 HybridSearch | **PASS (4/4)** | 所有 `window.__xss* === undefined`；点击 XSS 标签与含引号/空格标签均安全关闭 Pulse 并打开 HybridSearch，无脚本执行、无崩溃 |
| **F2（浮层双向互斥快捷键）** | Pulse 开启时依次按 `Ctrl+Shift+H`（HybridSearch）、`Ctrl+Shift+L`（AutoTasks）、`Ctrl+Shift+M`（AutoSlides） | **PASS (3/3)** | `pulse_open` 均自动关闭并平滑切换至目标浮层，零叠加冲突 |
| **F3（`Escape` 外部输入守卫与焦点归还）** | Pulse 开启时聚焦外部 `<input>` 按 `Escape`；再聚焦 `.jade-pulse-shell` 按 `Escape` | **PASS (2/2)** | 外部 `<input>` 聚焦时 Pulse 保持开启；正常按下 `Escape` 关闭 Pulse 并将焦点精确归还 `.cm-content` |
| **F4（前端对抗全程零错误与零写盘）** | 全程监听 `pageerror` 与用户文档目录快照比对 | **PASS (2/2)** | `pageErrors.length === 0`，用户文档零字节写入 |

## 5. 视觉验收（明暗双主题实机截图）

逐张目视核验 `/home/zpm/autostack/plan-artifacts/plan-071/v01-autopulse-dark.png` 与 `v01-autopulse-light.png`，对照设计稿 `docs/plans/attachments/designs/071-autopulse-heatmap-vault-analytics.jpg`：
- **布局与层次还原度**：顶栏标题 + `纯只读零写盘` 翠绿徽章 + 活跃天数摘要 + `刷新统计` / `Esc 关闭` / `×` 按钮；4 大 KPI 卡片（总文档数 `26`、累计字数 `2,432`、连续写作 `5 天 / 最长 6 天`、知识网络 `20 链接 / 待办完成率 93%`）；居中 365 天 5 级翠绿热力图（含月份/星期坐标、`少..多` 图例、悬停读数徽章、点击 `2026-12-26` 后带紫色高亮边框并平滑展开当天 2 篇文档条带）；底部三栏洞察卡（目录分布横向进度条、高频标签云、Top Hubs 入/出/总度数徽章）均与设计稿高度契合。
- **暗/亮双主题对比度与可读性**：暗色主题深蓝底色与翠绿 5 级色阶层级清晰，亮色主题白卡片配浅灰底层次分明；XSS 载荷标题与标签以纯文本安全截断显示，所有标签胶囊严格约束在卡片边界内，无水平溢出、无文字裁切遮挡。

## 6. 发现与注记

- **当前阻断发现：0 条（0 open blocking findings）。**

### 非阻断注记（Non-blocking）

- **N-01（含空格 YAML 标签联动高级检索边界）**：点击含空格的 YAML 标签胶囊时，AutoPulse 安全转义并预填 `tag:<name>`（零 XSS、零崩溃）；但既有 PLAN-068 `src/back/hybrid_search.at` 词法器当前按空白拆分 `tag:` 算子，尚不支持含空格的引号标签匹配（行内 `#tag` 本身不含空格）。非阻断，属 PLAN-068 检索词法既有边界。
- **N-02（`openWithQuery` 触发冗余检索请求）**：点击标签胶囊时，Vue `hybrid_open` 监听（`onOpenOrRefresh`）与 `openWithQuery` 内 `setTimeout(..., 25)` 会连续发起两次只读 `runSearch()`；因 `searchSeq` 单调递增严格丢弃旧响应，最终渲染稳定无竞态，留待后续微优化去重即可。
- **N-03（热力图跨年首月防碰撞跳过）**：月份轴采用 `colIdx - lastColPlaced >= 3` 防重叠策略，年末起步窗口会在 `12月` 后跳过紧邻列 `1月` 直接标注 `2月..12月`（与 GitHub 贡献图一致），视觉整洁无重叠。

## 7. 冻结文档增量与后续闭环门

- **已冻结 SD-01**：`docs/specs/editor-host-capabilities.md` §1.26 内容与实测实现完全一致，可随 T-05 一并合入主分支；legacy `specs.json` 零修改。
- **待移交 T-05（merge）**：fast-forward 合入 `plan-071-dev` 至主分支、核验落地代码与文档、按既定节奏归档 PLAN-071、更新路线图/状态并清理 `.wt/jade-071` 工作树。
