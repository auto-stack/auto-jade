# PLAN-066 独立终审（T-04 · Final Review）

- plan_id: PLAN-066 · plan_revision: 1 · feature_name: AutoCanvas 无限空间白板（兼容 JSON Canvas 标准与图谱一键入画布）
- review_scope: **final**
- verdict: **`pass`**（第二轮独立复审通过：受审提交 `620a47e` 彻底闭环首轮检出的全部 4 项阻断缺陷 `F-01`、`F-02`、`F-03`、`F-04` 并全部补入正式回归用例。独立复跑 `--plan 066` **2/2 PASS（97/97 断言：`174 ms` / `4484 ms`，全案 `wallMs <= 10000 ms`）**，相邻回归 `--plan 065` **2/2 PASS（89/89 断言：`1077 ms` / `4246 ms`）**与 `--plan 064` **2/2 PASS（82/82 断言，首轮 `174 ms` / `5729 ms`，Round 2 未触及模板/书签与公共编辑区代码）**零回归；独立对抗探针全量重跑 **18/18 PASS（0 FAIL）**，验证几何字段有限数值化与 `null` 节点/连线容错（`window.__xss_geom === undefined`、零 `pageerror`）、Card-to-Note 严格分段校验拒绝 `.auto-jade/` 与 `.hidden.ad`（零写盘）、`cv_json_esc` 经 `json.encode` 完整转义 RFC 8259 控制字符（含 `\x01\x02` 的损坏 `.canvas` 可靠返回 `corrupt: true` 且零覆写）、原地编辑直按 `Ctrl+S` 先提交再落盘以及空工作区未命名草稿首次保存完整保留卡片节点；明暗双主题截图目视高保真通过，上游 5 仓、`vendor/themes` 与 legacy `specs.json` 零改动，`app.at` = `9361` 行（`< 9700`），规范增量 SD-01/SD-02 一致冻结，可移交 T-05 归档合入。）
- 审阅日期：2026-12-26
- reviewed_commit：
  - `auto-jade`：**`620a47e99fb6f394e491a041bdec296e5776c036`**（分支 `plan-066-dev`，基点 `6ecf5585815d815034335ea0fdaa500ae9ab920f`；首轮受审提交 `73c1a4c`）
  - `auto-ui`：**`1940ef376b292372411b740cf748c8a5ebf4ce7a`**（干净零改动）
  - `auto-down`：**`ec81459e1beb996235032d3f077124276cb858ab`**（干净零改动）
  - `auto-lang`：**`94d10faf0ed8b7b79f2e3ae740f77a75b8c1689d`**（干净零改动）
  - `auto-web`：**`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`**（干净零改动）
  - `auto-parser`：**`1f0973b43a43837f3229ef71b751ac5a1a14ff1c`**（干净零改动）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与 work 会话分离），严格遵守 review 阶段不修改实现与测试代码、不执行合入纪律；仅在 `auto-jade` 工作树提交本评审报告与计划状态/§6 复审回执（documentation-only 提交，保持上述 `reviewed_commit` 不变）。
- 亲测与实勘范围：
  - **全量 diff（Round 1 `6ecf558..73c1a4c`）与修复 diff（Round 2 `65683a9..620a47e`，6 文件 +301/-60）逐文件代码审计**：深度审读 `src/back/canvas.at`、`src/back/api.at`、`src/back/versioned_save.at`、`scripts/autocanvas-client.ts`、`scripts/regen-vue.mjs`、`src/front/{canvas_panel,pkm_util,editor_store,app}.at`（`app.at` = `9361` 行 `< 9700`）、规范增量 `docs/specs/{editor-host-capabilities,editor-safety}.md`、`tests/default-editor/066/`，并核对 `auto-lang/crates/a2r-std/src/json.rs` 与 `auto-host-runtime/src/a2r_std.rs`。核实工作树内上游 5 仓、`vendor/themes` 与 legacy `specs.json` 零改动。
  - **定向测试与相邻回归独立复跑**（隔离端口 `AUTO_JADE_066_PORT=9667 AUTO_JADE_066_FRONT_PORT=6681`，`PATH="/usr/lib/chatgpt/resources:$PATH"` Node v24）：
    - Round 2 @ `620a47e` `--plan 066`：**2/2 PASS（97/97 断言：`174 ms` / `4484 ms`，均 ≤ `10000 ms`）**。
    - Round 2 @ `620a47e` `--plan 065`：**2/2 PASS（89/89 断言：`1077 ms` / `4246 ms`）**。
    - Round 1 @ `73c1a4c` `--plan 064`：**2/2 PASS（82/82 断言：`174 ms` / `5729 ms`；Round 2 仅修补 AutoCanvas 后端/前端与测试，未触及模板/书签与共享编辑区，结果沿用有效）**。
  - **独立对抗探针（Round 2 @ `620a47e`：18/18 PASS，0 FAIL）**：全量重跑 18 项高风险反例与边界控制探针，首轮 5 项失败用例（`P-02b`、`P-06b`、`P-08`、`P-12b`、`P-13`）全部转绿，其余 13 项保持全绿。
  - **视觉截图目视核验**：通过 `read_file` 审查 `/home/zpm/autostack/plan-artifacts/plan-066/v01-autocanvas-{dark,light}.png`，对照设计图 `docs/plans/attachments/designs/066-autocanvas-spatial-whiteboard.jpg`。
- 未运行范围（如实保留）：原生 AV 桌面窗口（Iced）的 AutoCanvas 空间白板不在本轮无头审阅范围内，已在 SD-01 已知限制中如实声明。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-066/`；审阅前全部 6 仓 `git status -s` 干净。

| 仓 | 分支 | 基点 | 受审 HEAD (`reviewed_commit`) | 改动范围核查 |
| --- | --- | --- | --- | --- |
| `auto-jade` | `plan-066-dev` | `6ecf558` | **`620a47e99fb6f394e491a041bdec296e5776c036`** | Round 1 `73c1a4c` + Round 2 修复 `620a47e`；`app.at` 9361 行；**零改 `vendor/themes`、零写 legacy `specs.json`** |
| `auto-ui` | detached `HEAD` | `1940ef37` | **`1940ef376b292372411b740cf748c8a5ebf4ce7a`** | 只读零改动 |
| `auto-down` | detached `HEAD` | `ec81459e` | **`ec81459e1beb996235032d3f077124276cb858ab`** | 只读零改动 |
| `auto-lang` | detached `HEAD` | `94d10faf` | **`94d10faf0ed8b7b79f2e3ae740f77a75b8c1689d`** | 只读零改动 |
| `auto-web` | detached `HEAD` | `f5ea2536` | **`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`** | 只读零改动 |
| `auto-parser` | detached `HEAD` | `1f0973b4` | **`1f0973b43a43837f3229ef71b751ac5a1a14ff1c`** | 只读零改动 |

- 前置依赖：`depends_on: [PLAN-065]` 已在基线内，且 PLAN-065 / PLAN-064 独立复跑零回归。
- 语义基线：PLAN-066 r1（`docs/plans/066-autocanvas-spatial-whiteboard.md`）§0/§2/§3 核心规格与规范增量（SD-01/SD-02）、§4 测试设计、§5 执行步骤。

## 3. 验收 → 证据映射

| 验收项 | 状态 | 实测与核查摘要 |
| --- | --- | --- |
| **AC-01 / V-01（T-01）** 后端 `GET /api/canvas_list`、`POST /api/canvas_read`、`POST /api/canvas_save`、路径隔离、损坏 JSON 零覆写与 PLAN-044 并发版本控制 | **通过** | `066-v01-canvas-backend-versioned-storage` **49/49（`174 ms`）** + 探针 `P-01a/01b/02a/02b/02c/02d/03/04/05` 全部通过：`canvas_list` 纯读零写盘且排除隐藏目录/软链/非 `.canvas`/非 UTF-8；嵌套/仓内/悬空软链与全部非法路径读写拒写；9 种损坏/畸形 JSON（含 `\x01\x02\x07` ASCII 控制字符经 `json.encode` 完整 RFC 8259 转义）全部可靠返回 `corrupt: true` 且零静默覆写；10 种非法 JSON 载荷保存拒写；排他 `create` 重名冲突零覆写；`replace` 空/陈旧 `expected_version` 与磁盘外部并发修改一律返 `status: "conflict"` 且零写盘。 |
| **AC-02 / V-02（T-02）** 无限点阵白板、JSON Canvas 1.0 保真、XSS 安全、内存脏缓冲预览、1 跳图谱去重导入、思考卡转 `.ad` 笔记、损坏锁定、撤销栈与分层 `Escape` | **通过** | `066-v02-autocanvas-spatial-board-vue` **48/48（`4484 ms`）** + 探针 `P-06a/06b/07/08/10/11/12a/12b/13` 全部通过：Ribbon / `Ctrl+Shift+C` / `Ctrl+Shift+P` 入口完整；JSON Canvas 1.0 顶层/节点/连线未知扩展字段全保真；文本/分组/连线/路径/文件名与节点几何字段全面杜绝 XSS（`safeCoord`/`safeDim` + 非对象/空元素容错，零 `pageerror`）；文档卡直读内存脏缓冲（`实时同步 · 未保存`）与 `↗` 跳源；1 跳图谱导入（含 0 链孤立文档）自动去重；Card-to-Note 经 `validateAdNoteRelPath` 严格拒绝穿越/绝对/点前缀目录（`.auto-jade/`）/点文件（`.hidden.ad`）与重名碰撞并原地无损转换；损坏 `.canvas` 锁定保存与 `Ctrl+S` 零覆写；原地编辑直按 `Ctrl+S` 自动提交再落盘；空工作区草稿保存保留全部节点；画布 `Ctrl+Z`/`Ctrl+Y` 与编辑器历史隔离；5 级分层 `Escape` 最终归还焦点至 `.cm-content`。 |
| **T-03 测试覆盖、回归与体量红线** | **通过** | `--plan 066` **2/2 PASS（97/97：`174 ms` / `4484 ms`）**、`--plan 065` **2/2 PASS（89/89：`1077 ms` / `4246 ms`）**、`--plan 064` **2/2 PASS（82/82）**；`F-01..F-04` 回归断言全部固化进 `066-v01`/`066-v02`；`app.at` = `9361` 行（`< 9700`）；明暗双主题截图目视高保真通过。 |
| **SD-01 / SD-02 规范增量** | **冻结一致** | `docs/specs/editor-host-capabilities.md` §1.21 与 `docs/specs/editor-safety.md` §14（已同步补入 Card-to-Note 点目录校验、几何有限化与 RFC 8259 控制字符转义契约）与最终实现、测试证据及已知限制（原生 AV 桌面端留待后续）完全一致；零 legacy `specs.json` 写入。 |

## 4. 实测记录

### 4.1 定向计划与相邻回归（独立复跑）

命令前缀：`export PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_EXE=/home/zpm/autostack/auto-man/target/debug/auto CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-066/target`

| 套件 / 用例 | 轮次 / 提交 | 断言（实测 / 下限） | wallMs | ≤ 10000 ms | 结果 |
| --- | --- | --- | --- | --- | --- |
| `066-v01-canvas-backend-versioned-storage` | Round 2 @ `620a47e` | 49/49（≥30） | `174 ms` | 是 | **PASS** |
| `066-v02-autocanvas-spatial-board-vue` | Round 2 @ `620a47e` | 48/48（≥30） | `4484 ms` | 是 | **PASS** |
| `065-v01-ai-copilot-backend-and-aaid-contract` | Round 2 @ `620a47e` | 57/57（≥32） | `1077 ms` | 是 | **PASS** |
| `065-v02-ai-copilot-diff-apply-vue` | Round 2 @ `620a47e` | 32/32（≥28） | `4246 ms` | 是 | **PASS** |
| `064-v01-templates-bookmarks-backend` | Round 1 @ `73c1a4c`（未受影响） | 45/45（≥28） | `174 ms` | 是 | **PASS** |
| `064-v02-transclusion-templates-bookmarks-vue` | Round 1 @ `73c1a4c`（未受影响） | 37/37（≥30） | `5729 ms` | 是 | **PASS** |

### 4.2 独立对抗探针（Round 2 @ `620a47e`：18/18 PASS，0 FAIL）

| 探针 ID | 覆盖场景 | Round 1 (`73c1a4c`) | Round 2 (`620a47e`) | 摘要 |
| --- | --- | --- | --- | --- |
| `P-01a` | 嵌套目录软链、仓内目录/文件软链、悬空目录软链（读/创建/替换） | PASS | **PASS** | 全部拒绝，零越界写入 |
| `P-01b` | 悬空文件软链 `dangling.canvas -> outside/...` 执行 `mode="create"` | PASS | **PASS** | PLAN-044 返 `unsupported`，`outsideExists=false` |
| `P-02a` | 8 种损坏/畸形 JSON 读回 | PASS | **PASS** | 全返 `ok:true, corrupt:true`，工作区零写入 |
| `P-02b` | 含 ASCII 控制字符 `\x01\x02{broken` 的损坏 UTF-8 `.canvas` 读回 | FAIL (`F-03`) | **PASS** | RFC 8259 控制字符完整转义，合法 JSON 返回 `corrupt:true` |
| `P-02c` | 10 种非法 JSON 载荷执行 `canvas_save` | PASS | **PASS** | 全返 `ok:false, status:"invalid-json"` |
| `P-02d` | UTF-8 BOM + 合法 JSON Canvas 读回 | PASS | **PASS** | `ok:true, corrupt:false` |
| `P-03` | 7 种边界非法路径 | PASS | **PASS** | 读写全部拒绝 |
| `P-04` | `canvas_read` 后磁盘外部并发修改再 `canvas_save(replace)` | PASS | **PASS** | `status:"conflict"`，外部修改 100% 保留 |
| `P-05` | `mode="create"` 自动创建多级子目录 `deep/nested/fresh.canvas` | PASS | **PASS** | 正常落盘 |
| `P-06a` | `text`、`group.label`、`edge.label`、`file`、`.canvas` 文件名 XSS 载荷 | PASS | **PASS** | 全部 HTML 转义，零执行 |
| `P-06b` | 节点几何字段属性逃逸注入 `x: '10px"><img src=x onerror=...>'` | FAIL (`F-01`) | **PASS** | `window.__xss_geom === undefined`，安全数值化渲染 |
| `P-07` | UI 内编辑后磁盘被外部修改再保存 | PASS | **PASS** | 冲突 toast 拦截，`dirty=true`，磁盘外部内容 100% 保留 |
| `P-08` | Card-to-Note 传入穿越/绝对/盘符/重名/`.auto-jade/evil.ad`/`.hidden.ad` | FAIL (`F-02`) | **PASS** | 全部拒绝，`dotHidden=false, dotAutoJade=false, existIntact=true` |
| `P-10` | 5 级分层 `Escape`（弹窗 → 原地编辑 → 配色弹层 → 节点选中 → 关闭归焦 `.cm-content`） | PASS | **PASS** | 逐层精确消费并归焦 `.cm-content` |
| `P-11` | 白板 `Ctrl+Z` 与 CodeMirror 历史隔离 | PASS | **PASS** | 编辑器正文保留 `Editor Edit Marker` |
| `P-12a` | 0 外链 0 反链孤立文档执行 `从 1 跳图谱导入` | PASS | **PASS** | 添加中心文档 1 张、连线 0 条 |
| `P-12b` | 空工作区（0 个 `.canvas`）先 `+ 文本卡` 再点 `保存` 排他创建 | FAIL (`F-04`) | **PASS** | `save-new` 完整保留卡片（`nodeCountOnDisk === 1`） |
| `P-13` | 双击文本卡原地编辑后不失焦直接按 `Ctrl+S` | FAIL (`F-04`) | **PASS** | `flushPendingEdits()` 提交并落盘（`savedTypedText === true`） |

## 5. 首轮阻断发现闭环记录（Round 1 → Round 2）

| ID | 首轮阻断问题摘要（@ `73c1a4c`） | Round 2 修复核验（@ `620a47e`） | 状态 |
| --- | --- | --- | --- |
| **F-01** | 节点几何字段 `x`/`y`/`width`/`height` 未数值化即插进 `style="..."` 触发存储型 XSS（`window.__xss_geom=1`），且 `nodes`/`edges` 含 `null` 致渲染崩溃 | 引入 `safeFiniteNum`/`safeCoord`/`safeDim`/`sanitizeCanvasNode`/`sanitizeCanvasEdge` 在解析、布局、小地图与渲染全链路强转有限数值并过滤非对象条目（保留未知扩展字段）；`066-v02` 新增 `安全回归-xss.canvas`（几何注入 + `null` 条目 + 零 `pageerror`）断言；探针 `P-06b` 转绿 | **已闭环** |
| **F-02** | `promoteNodeToAd` 未拒点前缀段，实测可写入 `.auto-jade/evil.ad` 与 `.hidden.ad` | 抽离 `validateAdNoteRelPath` 严格按段拦截控制字符、反斜杠、空段、`.`、`..`、任何点前缀目录/点文件与空主名，并同步校准 SD-02；`066-v02` 新增 `.auto-jade/evil.ad` 与 `.hidden.ad` 拒写及磁盘零落盘断言；探针 `P-08` 转绿 | **已闭环** |
| **F-03** | `src/back/canvas.at::cv_json_esc` 未转义 `0x00..0x1f` 控制字符，损坏文件含控制字符时击穿 `/api/canvas_read` JSON 响应解析 | `cv_json_esc` 改经 `json.encode(s)` 输出完整 RFC 8259 转义串；`066-v01` 新增 `corrupt-ctrl.canvas`（`\x01\x02{broken\x07control`）读回与零写盘断言；探针 `P-02b` 转绿 | **已闭环** |
| **F-04** | 原地编辑直按 `Ctrl+S` 未提交编辑即保存报绿；空工作区先建卡再点保存被 `createCanvas` 硬编码空文档清空 | 新增 `flushPendingEdits()` 在 `save()` 入口先提交活动原地编辑器与连线标签输入；引入 `modal: 'save-new'` 区分未命名草稿首次保存（`preserveCurrentDoc = true`）与显式新建空白画板；`066-v02` 新增 F-04a/F-04b 双回归断言；探针 `P-13`/`P-12b` 全绿 | **已闭环** |

**当前阻断发现：0 条（0 blocking findings）。**

## 6. 视觉审查（对照 `066-autocanvas-spatial-whiteboard.jpg`）

通过 `read_file` 目视核验 `/home/zpm/autostack/plan-artifacts/plan-066/v01-autocanvas-{dark,light}.png`：
- **暗色主题（`v01-autocanvas-dark.png`）**：高度还原设计图——深空点阵背景、顶部毛玻璃悬浮工具栏（绿点状态 + `架构思考.canvas` 下拉、`+ 新建白板`、`+ 文本卡`、`+ 文档卡`、`+ 分组`、紫色渐变 `从 1 跳图谱导入`、`108%` 缩放徽章、撤销/重做、绿色 `保存`、`×`）、左侧文件夹标签式 `三期核心架构` 分组框、`核心规范.ad` 绿色顶栏文档卡（含 `● 实时同步 · 未保存`、`↗` 跳源及蓝色 `[[AutoBase]]`）、选中态 `离线优先原则` 文本卡（4 方位端口、右下角缩放手柄、悬浮迷你条 `转为独立笔记 .ad | 配色 | 删除`）、右侧橙栏 `AutoBase.ad` 与紫栏 `性能预算 < 50ms`、平滑三次贝塞尔有向连线及药丸标签（`引用`/`依赖`/`推导`）、右下角实时小地图与 `- 108% + 居中` 控件均清晰工整无溢出。
- **亮色主题（`v01-autocanvas-light.png`）**：浅灰蓝点阵底色、纯白卡片与柔和阴影、清晰深色正文与高对比度工具栏/小地图/连线标签，无暗色残留或低对比度文字。

## 7. 冻结规范增量与后续关口

- **冻结规范增量**（已核对与最终代码/测试完全一致，由 T-05 随合入发布）：
  - `SD-01`：`docs/specs/editor-host-capabilities.md` §1.21
  - `SD-02`：`docs/specs/editor-safety.md` §14
- **待关闭关口**：T-05（`merge`）— fast-forward 合入 `plan-066-dev`、更新路线图与计划归档并清理 `/home/zpm/autostack/.wt/jade-066`。
