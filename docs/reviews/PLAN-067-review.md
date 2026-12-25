# PLAN-067 独立终审（T-04 · Final Review）

- plan_id: PLAN-067 · plan_revision: 1 · feature_name: 知识网络自愈中心（未链接提及一键转双链 + 周期日历 + 知识库健康巡检）
- review_scope: **final**
- verdict: **`pass`**（独立终审通过：受审实现提交 `a90d1e9` 完整交付未链接提及逐字节无损转双链、周期日历/周记排他创建与纯只读知识库健康巡检三大模块及对应规范增量 SD-01/SD-02/SD-03。独立复跑 `--plan 067` **2/2 PASS（96/96 断言：`205 ms` / `4695 ms`，全案 `wallMs <= 10000 ms`）**，相邻与影响面回归 `--plan 066` **2/2 PASS（97/97：`183 ms` / `4422 ms`）**、`--plan 065` **2/2 PASS（89/89：`1076 ms` / `4317 ms`）**、`--plan 062` **2/2 PASS（61/61：`4037 ms` / `4005 ms`）**全绿零回归；独立对抗探针全面验证 mid-UTF-8 CJK/4 字节 emoji 偏移无崩溃拒写、`target_stem` 注入字符拦截、`wsys.at` `|显示名` 与 `#锚点` 联合反链解析、闰年与非法日期/周次零写盘拦截、软链/悬空软链零越界写与零模板泄露、XSS HTML 转义、干净标签同步后二次编辑保存零冲突以及 `Escape` 分层归焦 `.cm-content`；明暗双主题与周期日历 3 张截图目视高保真通过，上游 5 仓、`vendor/themes` 与 legacy `specs.json` 零改动，`app.at` = `9416` 行（`< 9700`），0 条阻断发现，可移交 T-05 归档合入。）
- 审阅日期：2026-12-26
- reviewed_commit：
  - `auto-jade`：**`a90d1e9539ee8de625f3583a7554429f72e3a8d0`**（分支 `plan-067-dev`，基点 `c766083172269e7bd4cfe8b54547404f01ae1aaa`）
  - `auto-ui`：**`1940ef376b292372411b740cf748c8a5ebf4ce7a`**（干净零改动）
  - `auto-down`：**`ec81459e1beb996235032d3f077124276cb858ab`**（干净零改动）
  - `auto-lang`：**`94d10faf0ed8b7b79f2e3ae740f77a75b8c1689d`**（干净零改动）
  - `auto-web`：**`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`**（干净零改动）
  - `auto-parser`：**`1f0973b43a43837f3229ef71b751ac5a1a14ff1c`**（干净零改动）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与 work 会话分离），严格遵守 review 阶段不修改实现与测试代码、不执行合入纪律；仅在 `auto-jade` 工作树提交本评审报告与计划状态/§6 复审回执（documentation-only 提交，保持上述 `reviewed_commit` 不变）。
- 亲测与实勘范围：
  - **全量 diff（`c766083..a90d1e9`，22 文件 +4882/-28）逐文件安全与逻辑审计**：深度审读 `src/back/vault_health.at`、`src/back/api.at`、`src/back/wsys.at`、`src/back/templates_bookmarks.at`、`src/back/versioned_save.at`、`src/back/ranges.at`、`scripts/health-calendar-client.ts`、`scripts/regen-vue.mjs`、`src/front/{health_calendar_panel,editor_store,pkm_util,app}.at`（`app.at` = `9416` 行 `< 9700`）、规范增量 `docs/specs/{wiki-link-navigation,editor-host-capabilities,editor-safety}.md` 及 `tests/default-editor/067/`。核实工作树 `/home/zpm/autostack/.wt/jade-067/` 内上游 5 仓、`vendor/themes` 与 legacy `specs.json` 零改动。
  - **定向测试与相邻回归独立复跑**（隔离端口 `AUTO_JADE_067_PORT=9677 AUTO_JADE_067_FRONT_PORT=6781`，`PATH="/usr/lib/chatgpt/resources:$PATH"` Node v24）：
    - `--plan 067`：**2/2 PASS（96/96 断言：`205 ms` / `4695 ms`，均 ≤ `10000 ms`）**。
    - `--plan 066`：**2/2 PASS（97/97 断言：`183 ms` / `4422 ms`）**。
    - `--plan 065`：**2/2 PASS（89/89 断言：`1076 ms` / `4317 ms`）**。
    - `--plan 062`（覆盖 `wsys.at` 双链/反链索引改动）：**2/2 PASS（61/61 断言：`4037 ms` / `4005 ms`）**。
  - **独立对抗探针**：覆盖 10 大高风险后端与 Playwright E2E 对抗场景（mid-UTF-8 CJK/4 字节 emoji 边界切片、`target_stem` 注入、CJK 紧邻 ASCII 与排除区、闰年/非法日期/周次、软链与悬空软链、`wsys.at` `|显示名` + `#锚点` 反链、XSS 注入、干净标签同步后编辑+`Ctrl+S` 保存零冲突、`Escape` 分层归焦与点外关闭），安全与核心不变式全绿通过。
  - **视觉截图目视核验**：通过 `read_file` 逐一审查 `/home/zpm/autostack/plan-artifacts/plan-067/{v01-vault-health-and-mentions-dark.png,v01-vault-health-and-mentions-light.png,v02-calendar-popover-dark.png}`，对照设计图 `docs/plans/attachments/designs/067-unlinked-mentions-calendar-vault-health.jpg`。
- 未运行范围（如实保留）：原生 AV 桌面窗口（Iced）的日历与健康巡检面板不在本轮无头审阅范围内，已在 SD-02 已知限制中如实声明。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-067/`；审阅前全部 6 仓 `git status -sb` 干净。

| 仓 | 分支 | 基点 | 受审 HEAD (`reviewed_commit`) | 改动范围核查 |
| --- | --- | --- | --- | --- |
| `auto-jade` | `plan-067-dev` | `c766083` | **`a90d1e9539ee8de625f3583a7554429f72e3a8d0`** | 22 文件（+4882/-28）；`app.at` 9416 行（`< 9700`）；**零改 `vendor/themes`、零写 legacy `specs.json`** |
| `auto-ui` | detached `HEAD` | `1940ef37` | **`1940ef376b292372411b740cf748c8a5ebf4ce7a`** | 只读零改动 |
| `auto-down` | detached `HEAD` | `ec81459e` | **`ec81459e1beb996235032d3f077124276cb858ab`** | 只读零改动 |
| `auto-lang` | detached `HEAD` | `94d10faf` | **`94d10faf0ed8b7b79f2e3ae740f77a75b8c1689d`** | 只读零改动 |
| `auto-web` | detached `HEAD` | `f5ea2536` | **`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`** | 只读零改动 |
| `auto-parser` | detached `HEAD` | `1f0973b4` | **`1f0973b43a43837f3229ef71b751ac5a1a14ff1c`** | 只读零改动 |

- 前置依赖：`depends_on: [PLAN-066]` 已在基线内，且 PLAN-066 / PLAN-065 / PLAN-062 独立复跑零回归。
- 语义基线：PLAN-067 r1（`docs/plans/067-unlinked-mentions-calendar-vault-health.md`）§0/§2/§3 核心规格与规范增量（SD-01/SD-02/SD-03）、§4 测试设计、§5 执行步骤。

## 3. 验收 → 证据映射

| 验收项 | 状态 | 实测与核查摘要 |
| --- | --- | --- |
| **AC-01 / V-01（T-01）** 后端 `unlinked_mentions`、`link_mention`、`calendar_overview`、`periodic_note`、`vault_health` 与 `wsys.at` `\|display` 反链支持 | **通过** | `067-v01-unlinked-calendar-health-backend` **68/68（`205 ms`）** + 独立对抗探针 `A1..A7` 全部通过：`unlinked_mentions` 纯读零写盘，严格跳过 YAML Frontmatter（含 BOM + CRLF）、围栏代码块（```` ``` ````/`~~~`）、单/多反引号行内代码、已有 `[[...]]`/`![[...]]`、Markdown `[text](url)`/`![alt](url)`、裸 `http(s)://` URL、反斜杠转义、点目录/软链/非 UTF-8 与 ASCII 部分词边界（同时自然匹配 CJK 与 `中文Core`）；`link_mention` 四重校验严密拦截陈旧/空版本、漂移文本、9 组 mid-UTF-8 CJK/4 字节 emoji 偏移（零 panic）、8 组 `target_stem` 注入字符及软链源文档，BOM+CRLF 文档单区间外逐字节 100% 恒等；`wsys.at` 正确剥离 `\|显示名` 并保留 `#锚点`；`periodic_note` 校验闰年（接受 `2024-02-29`/`2000-02-29`/`2026-W53`，拒绝 `1900-02-29`/`2026-02-29`/`2026-04-31`/`2026-00-10`/`2026-W00`/`2026-W54`/`../evil` 等且零写盘），拒绝软链 `daily/`、软链既有日记、悬空软链日记（`create failed: unsupported`，工作区外零建文件）与软链模板（零泄露），已有 `.ad`/`.md` 绝不覆盖，新建经 `tb_expand_vars` 单遍展开并排他落盘；`vault_health` 纯读零写盘并跳过代码块内断链与软链。 |
| **AC-02 / V-02（T-02）** 右栏未链接提及转双链（脏守卫+干净同步）、周期日历/周记面板与知识库健康巡检中心 | **通过** | `067-v02-health-calendar-mentions-vue` **28/28（`4695 ms`）** + 独立对抗探针 `F1..F5` 全部通过：右栏「反链」下方挂载可折叠未链接提及卡片；源文档为脏标签时显示 `.jade-mention-dirty-guard` 琥珀警告且零请求零写盘；源文档为干净标签时转双链后立即晋升为正式反链（`.jade-bl-link`）、BOM+CRLF 其余字节 100% 恒等、`BaseSyncCleanTab` 同步内存且保持 `dirty=false`，且后续切回编辑 + `Ctrl+S` 保存零冲突；`Ctrl+Shift+D` / Ribbon / 菜单 / 命令面板唤起周期日历，高亮已有日记圆点、点击已有日记零覆写打开、点击新日期与「本周复盘」排他套模新建，支持点外与 `Escape` 关闭归焦；健康巡检面板展示环形健康度评分、4 项指标卡、筛选胶囊、断链「一键安全建页」复用 `CreateConfirm`（取消零写、确认建页并刷新）与「在 AutoBase 补齐」跳转；恶意断链与提及片段 XSS 100% HTML 转义（`window.__xss === undefined`、零 `<img>` 注入、零 `pageerror`）；`Escape` 分层优先关闭 `CreateConfirm` 保留健康巡检，再按 `Escape` 关闭并归焦 `.cm-content`。 |
| **T-03 测试覆盖、回归与体量红线** | **通过** | `--plan 067` **2/2 PASS（96/96：`205 ms` / `4695 ms`）**、`--plan 066` **2/2 PASS（97/97）**、`--plan 065` **2/2 PASS（89/89）**、`--plan 062` **2/2 PASS（61/61）**；`app.at` = `9416` 行（`< 9700`）；3 张视觉截图目视高保真通过。 |
| **SD-01 / SD-02 / SD-03 规范增量** | **冻结一致** | `docs/specs/wiki-link-navigation.md` §11、`docs/specs/editor-host-capabilities.md` §1.22 与 `docs/specs/editor-safety.md` §15 与最终实现、测试证据及已知限制（原生 AV 桌面端留待后续）完全一致；零 legacy `specs.json` 写入。 |

## 4. 实测记录

### 4.1 定向计划与相邻回归（独立复跑 @ `a90d1e9`）

命令前缀：`export PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_EXE=/home/zpm/autostack/auto-man/target/debug/auto CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-067/target`

| 套件 / 用例 | 断言（实测 / 下限） | wallMs | ≤ 10000 ms | 结果 |
| --- | --- | --- | --- | --- |
| `067-v01-unlinked-calendar-health-backend` | 68/68（≥35） | `205 ms` | 是 | **PASS** |
| `067-v02-health-calendar-mentions-vue` | 28/28（≥28） | `4695 ms` | 是 | **PASS** |
| `066-v01-canvas-backend-versioned-storage` | 49/49（≥30） | `183 ms` | 是 | **PASS** |
| `066-v02-autocanvas-spatial-board-vue` | 48/48（≥30） | `4422 ms` | 是 | **PASS** |
| `065-v01-ai-copilot-backend-and-aaid-contract` | 57/57（≥32） | `1076 ms` | 是 | **PASS** |
| `065-v02-ai-copilot-diff-apply-vue` | 32/32（≥28） | `4317 ms` | 是 | **PASS** |
| `062-v01-global-graph-and-filters-vue` | 36/36（≥28） | `4037 ms` | 是 | **PASS** |
| `062-v02-local-graph-and-ghost-create-vue` | 25/25（≥22） | `4005 ms` | 是 | **PASS** |

### 4.2 独立对抗探针（@ `a90d1e9`）

| 探针 | 覆盖场景 | 结果 | 摘要 |
| --- | --- | --- | --- |
| `A1` | `link_mention` 传入 9 组 mid-UTF-8 CJK（`+1`/`+2`/`-1`/双端同移）与 4 字节 emoji `🚀`（`+1`/`+2`/`-1`）字节偏移 | **PASS** | 全部返回 `{ok:false, status:"mismatch"}`，后端零 panic、磁盘零写入 |
| `A2` | `link_mention` `target_stem` 注入 `]]`、`[[`、`\|`、`\n`、`\r`、`\x00`、`\x1f`、`\x7f` | **PASS** | 8/8 返回 `{ok:false, status:"invalid-target"}`，零写入 |
| `A3` | `unlinked_mentions` 4 字节 emoji + CJK、CJK 紧邻 ASCII（`中文Core`）、裸 URL、图片、反斜杠转义、带 `\|` 已有双链 | **PASS** | 精准命中 `[核心规范, Core]`，全部排除区零误伤 |
| `A4` | `periodic_note` 闰年与非法键边界：`2024-02-29`/`2000-02-29`/`2026-W53`（合法） vs `1900-02-29`/`2026-02-29`/`2026-04-31`/`2026-00-10`/`2026-13-01`/`2026-01-00`/`2026-01-32`/`2026-W00`/`2026-W54`/`../evil`/`2026-12-26/..`（非法） | **PASS** | 合法键排他新建成功；全部非法日期/周次/穿越零写盘拒绝（注：非阻断观察见 §5） |
| `A5` | 软链攻击：软链源文档 `link_mention`、软链 `daily/` 目录、软链既有日记、**悬空软链日记 `daily/2026-12-20.ad -> outside/pwned`**、软链模板 `templates/daily.ad -> outside/evil` | **PASS** | 全部拒绝或忽略，工作区外零建文件、零覆写、零模板泄露 |
| `A7` | `wsys.at` `/api/link_index?path=&depth=8` 对 `[[核心规范#章节\|显示名]]` 与 `[[核心规范\|CoreSpec]]` 解析 | **PASS** | 均正确解析为 `target:"核心规范", exists:true, target_path:"核心规范.ad"` 且保留 `anchor:"章节"` |
| `F1` | XSS 载荷：提及片段 `<img src=x onerror="window.__xss=1">` 与断链 `[[<img src=x onerror="window.__xss=2">]]` | **PASS** | 全部 HTML 转义，`window.__xss === undefined`，容器内 `imgs === 0`，零 `pageerror` |
| `F2` | 干净打开标签 `安全测试.ad` 经 `link_mention` 转化后切回、验证 `dirty=false` 且正文已同步、再编辑并 `Ctrl+S` 保存 | **PASS** | `conflictOpen=false, dirty=false`，磁盘同时保留 `[[核心规范]]` 与新编辑内容 |
| `F3` | `Escape` 分层优先级：健康巡检开启 → 点「一键安全建页」开 `CreateConfirm` → 第 1 次 `Escape` → 第 2 次 `Escape` | **PASS** | 第 1 次仅关闭 `CreateConfirm`（健康巡检仍开）；第 2 次关闭健康巡检并归焦 `.cm-content` |
| `F4` | 周期日历 `Escape` 关闭归焦 `.cm-content` 与点击编辑器外区域关闭 | **PASS** | 两者均干净关闭，无焦点丢失 |

## 5. 发现与非阻断观察

**当前阻断发现：0 条（0 blocking findings）。**

非阻断观察（留作后续微调参考，不阻塞本轮通过）：
1. **非 53 周 ISO 年份的 `W53` 校验**：`src/back/vault_health.at::vh_is_valid_week_key` 按 SD-02/SD-03 约定接受 `01..53`（`2026-W00`/`2026-W54` 已拒绝，2026 年本身含 53 个 ISO 周），但对仅有 52 周的年份（如 `2025-W53`）亦允许创建。模块内已具备 `vh_iso_weeks_in_year(y)`，后续批次可按需将上界收紧至 `vh_iso_weeks_in_year(y)`。
2. **`Ctrl+Shift+D` 快捷键迁移**：按 PLAN-067 §0/SD-02 将 `Ctrl+Shift+D` 绑定至周期日历（原 `view.find-wanted` 保留菜单/命令面板入口且健康巡检已提供统一断链治理）；抽检 `048-v02-engine`（53/53）与 `048-v03-vue-continue-keys`（14/14）均保持通过。

## 6. 视觉审查（对照 `067-unlinked-mentions-calendar-vault-health.jpg`）

通过 `read_file` 目视核验 `/home/zpm/autostack/plan-artifacts/plan-067/` 全部 3 张截图：
- **`v01-vault-health-and-mentions-dark.png`（暗色主题）**：高度还原设计图——主区顶部「知识库健康巡检」卡片（翠绿只读胶囊 `纯只读巡检 · 共 12 篇文档`、`重新扫描`/`Esc 返回编辑`、右侧 `75 分 / 健康度` 环形 SVG 进度条）、4 张高对比度指标卡（`悬空断链 · 1`、`孤立文档 · 7`、`缺失属性 · 3`、`重名歧义 · 1`）、靛蓝激活态筛选胶囊及清晰对齐的治理列表（「一键安全建页」主按钮 + 「打开文档」次按钮）；右侧「反链」栏同步呈现已晋升反链（`性能报告`、`系统架构`）、绿色转换成功提示条（`✓ 已转为双链 [[核心规范]]`）与未链接提及卡片（`周会纪要.ad L7`、琥珀色高亮 `核心规范`、`转为双链 [[核心规范]]` 按钮），布局均衡无裁切溢出。
- **`v01-vault-health-and-mentions-light.png`（亮色主题）**：浅灰白底与纯白卡片层级清晰、文字与边框对比度充足，SVG 进度环、琥珀高亮词、翠绿成功提示条与靛蓝按钮全部正确适配亮色语义令牌，无暗色残留。
- **`v02-calendar-popover-dark.png`（周期日历浮层）**：左上方圆角暗色卡片展示 `2026年 12月`、`‹ 今天 › ×`、周一至周日网格，3 日与 7 日下方清晰显示翠绿日记圆点，26 日（今日）以靛蓝发光圆角块高亮，底部居中「本周复盘 (2026-W52)」按钮与 `已有日记 2 篇 / 周记 0 篇` 元信息条，整体精致且不遮挡右侧编辑与反链区。

## 7. 冻结规范增量与后续关口

- **冻结规范增量**（已核对与最终代码/测试完全一致，由 T-05 随合入发布）：
  - `SD-01`：`docs/specs/wiki-link-navigation.md` §11
  - `SD-02`：`docs/specs/editor-host-capabilities.md` §1.22
  - `SD-03`：`docs/specs/editor-safety.md` §15
- **待关闭关口**：T-05（`merge`）— fast-forward 合入 `plan-067-dev`、更新路线图与计划归档并清理 `/home/zpm/autostack/.wt/jade-067`。
