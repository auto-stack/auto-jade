# PLAN-069 独立终审（T-04 · Final Review）

- plan_id: PLAN-069 · plan_revision: 1 · feature_name: AutoTasks 全局待办任务中心（全库 `- [ ]` 实时聚合与 1 字节无损原地勾选写回）
- review_scope: **final**
- verdict: **`pass`**（首轮独立终审通过，受审实现提交 **`6934f48`**。全量 diff 19 文件逐文件审计、连续 2 轮独立复跑 `--plan 069`（2/2 全绿、0 抖动，全案 `wallMs <= 10000 ms`）、相邻回归 `--plan 068`（2/2 PASS）与 `--plan 067`（2/2 PASS）、`--plan 053` 抽检确认 `Ctrl+Shift+L` 调整无回归、52/52 独立前后端对抗探针全绿、明暗双主题视觉截图高保真通过、SD-01/SD-02 规范增量冻结一致；上游 5 仓、`vendor/themes` 与 legacy `specs.json` 100% 干净零改动，`src/front/app.at` = `9481` 行 `< 9700`，0 条遗留阻断发现，可移交 T-05 归档合入。）
- 审阅日期：2026-12-26
- reviewed_commit：
  - `auto-jade`：**`6934f480e6c66ed16443c01171bd5911188cb76b`**（分支 `plan-069-dev`，基点 `ca8e274930d53d444d8731b5491bf388ae46e002`）
  - `auto-ui`：**`054fe4b4638af8a74a3d0902b0bef375d4e460ca`**（干净零改动）
  - `auto-down`：**`ec81459e1beb996235032d3f077124276cb858ab`**（干净零改动）
  - `auto-lang`：**`45de08714cbf96fd117975cf67acfb0494f8e1bc`**（干净零改动）
  - `auto-web`：**`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`**（干净零改动）
  - `auto-parser`：**`1f0973b43a43837f3229ef71b751ac5a1a14ff1c`**（干净零改动）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与 work 会话分离），严格遵守 review 阶段不修改实现与测试代码、不执行合入纪律；仅在 `auto-jade` 工作树提交本评审报告与计划文档状态/§6 回执（documentation-only 提交，保持 `reviewed_commit = 6934f48` 不变）。
- 亲测与实勘范围：
  - **全量 diff（`ca8e274..6934f48`，19 文件 `+4016/-10`）逐文件审计**：完整审读 `src/back/tasks.at`（1388 行）、`src/back/api.at` diff、`scripts/autotasks-client.ts`（1443 行）及其生成副本 `gen/front/vue/src/autotasks.ts`（`diff -u` 零差异）、`src/front/tasks_panel.at`、`src/front/{app,editor_store,pkm_util}.at` diff（`app.at` = `9481` 行 `< 9700`）、`scripts/regen-vue.mjs` diff、规范增量 `docs/specs/{editor-host-capabilities,editor-safety}.md` 与 `tests/default-editor/069/`。核实 `.wt/jade-069/` 内上游 5 仓、`vendor/themes` 与 legacy `specs.json` 100% 干净零改动。
  - **定向套件与相邻回归独立复跑**（`PATH="/usr/lib/chatgpt/resources:$PATH"` Node v24，隔离端口 `AUTO_JADE_069_PORT=9697 AUTO_JADE_069_FRONT_PORT=6981`）：
    - `--plan 069` 连续 2 轮实测：**2/2 全绿（0 抖动）**（`069-v01`: 64/64 `370 ms / 375 ms`；`069-v02`: 32/32 `3820 ms / 3841 ms`）。
    - `--plan 068`：**2/2 PASS**（`068-v01`: 50/50 `212 ms`；`068-v02`: 27/27 `4109 ms`）。
    - `--plan 067`：**2/2 PASS**（`067-v01`: 68/68 `207 ms`；`067-v02`: 28/28 `4638 ms`）。
    - `--plan 053` 抽检：3/4 PASS（`053-v01-native-engine-outline` 45/45、`053-v02-vue-anchors` 29/29、`053-v03-vue-reading-mode` 27/27）；唯一失败的 `053-v01-vue-outline` 经核查系既有非关联缺陷（commit `2be7602` 将大纲折叠钮文本 `▼`/`▷` 替换为 Lucide `chevron-down`/`chevron-right` 图标导致旧选择器超时），全仓测试零处依赖 `Ctrl+Shift+L` 打开大纲，确认快捷键迁至 `view.tasks` 零回归。
  - **独立对抗探针**：设计并运行 52 项前后端对抗探针（详见 §4.2），**52/52 全部通过**。
  - **视觉截图目视核验**：通过 `read_file` 审阅 `/home/zpm/autostack/plan-artifacts/plan-069/{v01-autotasks-dark.png,v01-autotasks-light.png}`，对照设计图 `docs/plans/attachments/designs/069-autotasks-global-checklist-hub.jpg`。
- 未运行范围（如实保留）：
  - 原生 AV 桌面窗口（Iced）的 AutoTasks 工作台不在本轮无头审阅范围内，已在 SD-01 已知未覆盖限制中如实声明。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-069/`；审阅前全部 6 仓 `git status -sb` 干净。

| 仓 | 分支 | 基点 | 受审 HEAD (`reviewed_commit`) | 改动范围核查 |
| --- | --- | --- | --- | --- |
| `auto-jade` | `plan-069-dev` | `ca8e274` | **`6934f480e6c66ed16443c01171bd5911188cb76b`** | 19 实现/测试/规范文件；`app.at` 9481 行（`< 9700`）；`scripts/autotasks-client.ts` 与 `gen/front/vue/src/autotasks.ts` 逐字节一致；**零改 `vendor/themes`、零写 legacy `specs.json`** |
| `auto-ui` | detached `HEAD` | `054fe4b4` | **`054fe4b4638af8a74a3d0902b0bef375d4e460ca`** | 只读零改动 |
| `auto-down` | detached `HEAD` | `ec81459e` | **`ec81459e1beb996235032d3f077124276cb858ab`** | 只读零改动 |
| `auto-lang` | detached `HEAD` | `45de0871` | **`45de08714cbf96fd117975cf67acfb0494f8e1bc`** | 只读零改动 |
| `auto-web` | detached `HEAD` | `f5ea2536` | **`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`** | 只读零改动 |
| `auto-parser` | detached `HEAD` | `1f0973b4` | **`1f0973b43a43837f3229ef71b751ac5a1a14ff1c`** | 只读零改动 |

- 前置依赖：`depends_on: [PLAN-068]` 已在基线内，且 `--plan 068` 与 `--plan 067` 独立复跑均 2/2 PASS 零回归。
- 语义基线：PLAN-069 r1（`docs/plans/069-autotasks-global-checklist-hub.md`）§0/§2/§3 核心规格与规范增量（SD-01/SD-02）、§4 测试设计、§5 执行步骤。

## 3. 验收 → 证据映射

| 验收项 | 状态 | 实测与核查摘要 |
| --- | --- | --- |
| **AC-01 / V-01（T-01）** 后端 `tasks_query`、`task_toggle`（精确 1 字节不变式）与 `task_quick_add` | **通过** | `069-v01-tasks-backend-one-byte-toggle` **64/64（连续 2 轮全绿，`370 ms / 375 ms`）** + 独立后端对抗探针 **48/48 PASS**：`GET /api/tasks_query` 纯只读零写盘，跳过 BOM+CRLF YAML Frontmatter、```` ``` ```` / `~~~`（含 4-tilde 嵌套 3-tilde）围栏代码块、点目录/点文件、软链文件/软链子目录、非 `.md`/`.ad` 文件、非 UTF-8 文件；正确解析缩进/嵌套引用（`> > - [ ]`）/有序（`12. [ ]`）/`*`/`+`/大写 `[X]` 任务行与无 FM 纯 BOM 文档，行内单/双反引号代码段内伪 `#tag`/`due:`/`P0` 严格排除，空工作区与 0 字节文档零除零错误；`POST /api/task_toggle` 对 BOM+CRLF+CJK 及大写 `[X]` 文档仅替换 `marker_byte_offset` 处精确 1 字节（`newBuf.length === oldBuf.length`，`0x20 ↔ 0x78`、`0x58 → 0x20`），往返逐字节复原；伪造指向 Frontmatter / 围栏代码 / 任务正文次个 `[ ]` / 普通散文 `[ ]` / `[?]` / 4 字节 emoji 中段偏移（`+1/+2/+3`，零 panic）/ 越界偏移 / 陈旧或空 `expected_version` / 错误 `expected_checked` / 软链 / `.txt` / 路径穿越全部拒绝且**零写盘**；`POST /api/task_quick_add` 净化 `\r`/`\n`/控制字符防多行注入，拒绝空串、空白+控制符、非闰年 `2026-02-29`、`2026-04-31`、`../evil`、`P9`/`p0`、软链 `daily/`、软链笔记与**悬空软链** `daily/` 及 `daily/YYYY-MM-DD.ad`（全部零写盘、不创建外部目标），合法闰年 `2028-02-29` 与无尾换行 BOM+CRLF 既有笔记无损追加保留 BOM 与 CRLF。 |
| **AC-02 / V-02（T-02）** AutoTasks 工作台 UI、脏标签守卫、干净标签同步、快速收集、跳源与归焦 | **通过** | `069-v02-autotasks-hub-vue` **32/32（连续 2 轮全绿，`3820 ms / 3841 ms`）** + 独立前端对抗探针 **4/4 PASS**：`Ctrl+Shift+L` / Ribbon `.jade-ribbon-tasks` / 视图菜单 / `Ctrl+Shift+P` 全部可唤起 `.jade-tasks-overlay`（不卸载编辑器，与 `Graph`/`Base`/`Canvas`/`Health`/`Calendar` 互斥）；顶栏 4 项 KPI 胶囊、6 分栏筛选与实时关键词搜索精确；任务文本/标题/标签/路径/快速收集输入全链路严格 `escapeHtml` 零 XSS；脏标签复选框禁用并展示 `.jade-task-dirty-badge`，即使绕过 DOM 直接调用 `toggleTask()` 仍触发 `.jade-tasks-dirty-guard` 零写盘；今日笔记打开且脏时快速收集触发 `.jade-tasks-dirty-guard` 零写盘；干净打开标签勾选后经 `store.BaseSyncCleanTab` 原地无脏同步，随后编辑并 `Ctrl+S` 保存零冲突（`conflict_open === false` 且同时保留勾选与新编辑）；`querySeq` + `loading` 锁防重载期陈旧 DOM 误操作；点击 `filename:line ↗` 关闭浮层并定位脉冲精确行；`Escape` 归还焦点至 `.cm-content`。 |
| **T-03 测试覆盖、稳定性、回归与体量红线** | **通过** | `--plan 069` 连续 2 轮 **2/2 PASS**（全案 `<= 10000 ms`）、`--plan 068` 2/2 PASS、`--plan 067` 2/2 PASS、`--plan 053` 抽检确认 `Ctrl+Shift+L` 调整无回归、`app.at` = `9481` 行（`< 9700`）、明暗双主题截图视觉高保真通过。 |
| **SD-01 / SD-02 规范增量** | **冻结一致** | `docs/specs/editor-host-capabilities.md` §1.24 与 `docs/specs/editor-safety.md` §17 准确反映全部接口、四重核验、精确 1 字节不变式、快速收集安全、脏缓冲守卫与已知未覆盖限制；零 legacy `specs.json` 写入。 |

## 4. 实测记录

### 4.1 定向计划与相邻回归（独立复跑 @ `6934f48`）

命令前缀：`export PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_EXE=/home/zpm/autostack/auto-man/target/debug/auto CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-069/target`

| 套件 / 用例 | 轮次 | 断言（实测 / 下限） | wallMs | ≤ 10000 ms | 结果 |
| --- | --- | --- | --- | --- | --- |
| `069-v01-tasks-backend-one-byte-toggle` | Run 1/2 | 64/64（≥44） | `370 ms` | 是 | **PASS** |
| `069-v02-autotasks-hub-vue` | Run 1/2 | 32/32（≥32） | `3820 ms` | 是 | **PASS** |
| `069-v01-tasks-backend-one-byte-toggle` | Run 2/2 | 64/64（≥44） | `375 ms` | 是 | **PASS** |
| `069-v02-autotasks-hub-vue` | Run 2/2 | 32/32（≥32） | `3841 ms` | 是 | **PASS** |
| `068-v01-hybrid-search-and-replace-backend` | 回归 | 50/50（≥42） | `212 ms` | 是 | **PASS** |
| `068-v02-hybrid-search-replace-vue` | 回归 | 27/27（≥26） | `4109 ms` | 是 | **PASS** |
| `067-v01-unlinked-calendar-health-backend` | 回归 | 68/68（≥35） | `207 ms` | 是 | **PASS** |
| `067-v02-health-calendar-mentions-vue` | 回归 | 28/28（≥28） | `4638 ms` | 是 | **PASS** |
| `053-v01-native-engine-outline` | 抽检 | 45/45（≥28） | `56729 ms`（既有 cargo build） | N/A | **PASS** |
| `053-v02-vue-anchors` | 抽检 | 29/29（≥22） | `3107 ms` | 是 | **PASS** |
| `053-v03-vue-reading-mode` | 抽检 | 27/27（≥20） | `1435 ms` | 是 | **PASS** |
| `053-v01-vue-outline` | 抽检 | 超时（既有非关联） | — | — | **PRE-EXISTING**（见 §5 注记） |

### 4.2 独立对抗探针（52/52 PASS @ `6934f48`）

| 组别 | 探针覆盖场景 | 结果 | 摘要 |
| --- | --- | --- | --- |
| **Suite A** | 空工作区（0 篇文档）与 0 字节 `.ad`/`.md` 文档执行 `tasks_query` | **PASS (2/2)** | `ok: true`、`total: 0`、无除零错误、零写盘 |
| **Suite B（解析与 1 字节）** | `.txt` / 软链子目录跳过、YAML FM / ```` ``` ```` / 4-tilde 含内层 3-tilde 跳过、普通散文 `[ ]` / `[?]` 跳过、双反引号行内代码 `` ``#fake2 due:2026-01-01 P0`` `` 排除、嵌套 `> > - [ ]` / 制表缩进 `+ [X]` / 有序 `12. [ ]`、无 FM 纯 BOM 文档（offset=6, line=1）1 字节切换、`[X]` → `[ ]`（`0x58 → 0x20`）精确 1 字节切换 | **PASS (14/14)** | 全部精确匹配且仅 1 字节差异、总字节长度恒等 |
| **Suite B（Toggle 攻击）** | 伪造偏移指向 YAML Frontmatter / 4-tilde 围栏代码 / 任务正文次个 `[ ]` / 散文 `[ ]` / `[?]`；4 字节 emoji `🚀` 中段偏移（`+1/+2/+3`）；越界偏移（`-1, 0, len-1, len+50`）；错误 `expected_checked`、空 `expected_version`、`.txt` 路径、路径穿越 `../` | **PASS (17/17)** | 全部返回 `ok: false`（`mismatch`/`conflict`/`invalid`），后端零 panic，磁盘**零写入** |
| **Suite B/C（Quick-Add 攻击与边界）** | 空文本、纯空白+控制字符、非闰年 `2026-02-29`、`2026-04-31`、`../evil`、`P9`/`p0`、非法 `date_override`、**悬空软链** `daily/2026-12-22.ad`、**悬空软链** `daily/` 目录；有效闰年 `2028-02-29` + 换行/控制符净化 + 无尾换行 BOM+CRLF 既有文件追加 | **PASS (15/15)** | 全部非法请求零写盘且悬空软链目标不被创建；无尾换行 BOM+CRLF 完整保留 BOM 与 `\r\n` |
| **Suite D（前端 E2E 对抗）** | 标题/任务文本/标签/Quick-Add 全链路 XSS 载荷；程序直接调用 `toggleTask(dirtyTask)` 绕过禁用按钮尝试；干净打开标签 `BaseSyncCleanTab` 同步后切回编辑 + `Ctrl+S` 保存 | **PASS (4/4)** | 零脚本执行；程序绕过脏标签仍被拒写（零写盘）；同步后二次编辑 `Ctrl+S` 零冲突保存（`conflict_open === false`） |

## 5. 发现与注记

- **当前阻断发现：0 条（0 open blocking findings）。**
- **非阻断既有注记（不在 PLAN-069 变更范围内）**：`053-v01-vue-outline` 在第 124 行等待 `getByRole('button', { name: '▼' })` 超时，经 `git blame` 确认为既有提交 `2be7602`（PLAN-058，2026-12-25）将大纲折叠钮文本 `▼`/`▷` 改为 Lucide `chevron-down`/`chevron-right` 图标所致，与 PLAN-069 将 `Ctrl+Shift+L` 迁至 `view.tasks` 完全无关（全仓测试无一处通过 `Ctrl+Shift+L` 触发大纲）。

## 6. 视觉审查（对照 `069-autotasks-global-checklist-hub.jpg`）

通过 `read_file` 逐张核验 `/home/zpm/autostack/plan-artifacts/plan-069/` 全部 2 张截图：
- **`v01-autotasks-dark.png`（暗色主题）**：高度还原设计图——左侧 Ribbon 勾选图标激活高亮；主区顶栏「AutoTasks 全局待办任务」+ 靛蓝 `1 字节无损写回 · 零锁定纯文本` 徽章 + 4 枚语义 KPI 胶囊（`待办 4` / `今日到期 1` / `已逾期 1` / `完成率 33%`）+ `×` 关闭钮；快速收集条（`+ 快速收集待办至今日笔记 daily/2026-12-26.ad...`、截止/优先级下拉、靛蓝 `添加` 按钮）；翠绿同步反馈横幅（`✓ 已同步 1 字节 · 核心规范.ad:8`）；6 分栏标签（`全部待办` 靛蓝下划线激活）+ 右侧 `搜索任务...` 输入框；4 张任务卡依次展示玫瑰红逾期与 `P0`、`📅 2026-12-26` 与琥珀 `P1`、琥珀边框脏标签锁定行（置灰带锁复选框 + `🔒 文档有未保存修改 · 请先保存`），以及原样转义显示的 XSS 样本 `<img src=x onerror="window.__xss069=1">`，右侧等宽 `文件名:行号 ↗` 跳源钮对齐工整，无溢出裁切。
- **`v01-autotasks-light.png`（亮色主题）**：纯白卡片与浅灰底板层次清晰，玫瑰红/靛蓝/琥珀/翠绿徽章及边框在亮色语义变量下对比度充足，无暗色残留。

## 7. 冻结规范增量与后续关口

- **规范增量状态**（冻结一致，随 T-05 合入发布）：
  - `SD-01`：`docs/specs/editor-host-capabilities.md` §1.24
  - `SD-02`：`docs/specs/editor-safety.md` §17
- **待关闭关口**：T-05（`merge`）— fast-forward 合入 `plan-069-dev`、更新路线图与计划归档并清理 `/home/zpm/autostack/.wt/jade-069`。
