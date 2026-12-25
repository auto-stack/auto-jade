# PLAN-066 独立终审（T-04 · Final Review · Round 1）

- plan_id: PLAN-066 · plan_revision: 1 · feature_name: AutoCanvas 无限空间白板（兼容 JSON Canvas 标准与图谱一键入画布）
- review_scope: **final**
- verdict: **`needs_fix`**（第一轮独立终审不予放行：受审提交 `73c1a4c` 的定向测试 `--plan 066` **2/2 PASS（82/82 断言：`185 ms` / `4186 ms`，全案 `wallMs <= 10000 ms`）**、相邻回归 `--plan 065` **2/2 PASS（89/89 断言：`1056 ms` / `4303 ms`）** 与 `--plan 064` **2/2 PASS（82/82 断言：`174 ms` / `5729 ms`）**全绿，明暗双主题截图目视高保真贴合设计图，上游 5 仓、`vendor/themes` 与 legacy `specs.json` 零改动，`app.at` = 9361 行（< 9700）；但独立对抗探针（18 项：13 PASS / 5 FAIL）检出 **4 项可稳定复现的阻断缺陷（`F-01` 存储型 XSS、`F-02` 卡片转笔记可写入 `.auto-jade/` 内部目录与点文件、`F-03` 含控制字符的损坏 `.canvas` 击穿 `canvas_read` JSON 响应编码导致损坏横幅无法展示、`F-04` 原地编辑直按 `Ctrl+S` 静默丢改与空工作区先建卡再保存清空画布）**。已重开 `T-01..T-03`，待 `work` 闭环修复并补齐回归测试后进入 Round 2 复审。）
- 审阅日期：2026-12-26
- reviewed_commit：
  - `auto-jade`：**`73c1a4cdd20e8b7f14493989065bae851105565d`**（分支 `plan-066-dev`，基点 `6ecf5585815d815034335ea0fdaa500ae9ab920f`）
  - `auto-ui`：**`1940ef376b292372411b740cf748c8a5ebf4ce7a`**（干净零改动）
  - `auto-down`：**`ec81459e1beb996235032d3f077124276cb858ab`**（干净零改动）
  - `auto-lang`：**`94d10faf0ed8b7b79f2e3ae740f77a75b8c1689d`**（干净零改动）
  - `auto-web`：**`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`**（干净零改动）
  - `auto-parser`：**`1f0973b43a43837f3229ef71b751ac5a1a14ff1c`**（干净零改动）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与 work 会话分离），严格遵守 review 阶段不修改实现与测试代码、不执行合入纪律；仅在 `auto-jade` 工作树提交本评审报告与计划状态/§6 复审回执（documentation-only 提交，保持上述 `reviewed_commit` 不变）。
- 亲测与实勘范围：
  - **全量 diff（`6ecf558..73c1a4c`，19 文件 +4756/-380）逐文件代码审计**：深度审读 `src/back/canvas.at`、`src/back/api.at`、`src/back/versioned_save.at`、`scripts/autocanvas-client.ts`、`scripts/regen-vue.mjs`、`src/front/{canvas_panel,pkm_util,editor_store,app}.at`（`app.at` = `9361` 行 `< 9700`）、规范增量 `docs/specs/{editor-host-capabilities,editor-safety}.md`、`tests/default-editor/066/`，并核对 `auto-lang/crates/a2r-std/src/json.rs` 与 `auto-host-runtime/src/a2r_std.rs`。核实工作树内上游 5 仓、`vendor/themes` 与 legacy `specs.json` 零改动。
  - **定向测试与相邻回归独立复跑**（隔离端口 `AUTO_JADE_066_PORT=9667 AUTO_JADE_066_FRONT_PORT=6681`，`PATH="/usr/lib/chatgpt/resources:$PATH"` Node v24）：
    - `--plan 066`：**2/2 PASS（82/82 断言：`185 ms` / `4186 ms`，均 ≤ `10000 ms`）**。
    - `--plan 065`：**2/2 PASS（89/89 断言：`1056 ms` / `4303 ms`）**。
    - `--plan 064`：**2/2 PASS（82/82 断言：`174 ms` / `5729 ms`）**。
  - **独立对抗探针（18 项：13 PASS / 5 FAIL）**：针对嵌套/仓内/悬空软链、10 种畸形 JSON 载荷与控制字符、并发外部修改冲突、XSS（文本/分组/连线/路径/文件名 + 节点几何字段属性注入）、UI 并发冲突保存、Card-to-Note 穿越/内部点目录/重名碰撞、分层 `Escape` 优先级、画布 `Ctrl+Z` 历史隔离、原地编辑直按 `Ctrl+S`、0 链文档 1 跳导入与空工作区新建白板逐项实测。
  - **视觉截图目视核验**：通过 `read_file` 审查 `/home/zpm/autostack/plan-artifacts/plan-066/v01-autocanvas-{dark,light}.png`，对照设计图 `docs/plans/attachments/designs/066-autocanvas-spatial-whiteboard.jpg`。
- 未运行范围（如实保留）：原生 AV 桌面窗口（Iced）的 AutoCanvas 空间白板不在本轮无头审阅范围内，已在 SD-01 已知限制中如实声明。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-066/`；审阅前全部 6 仓 `git status -s` 干净。

| 仓 | 分支 | 基点 | 受审 HEAD (`reviewed_commit`) | 改动范围核查 |
| --- | --- | --- | --- | --- |
| `auto-jade` | `plan-066-dev` | `6ecf558` | **`73c1a4cdd20e8b7f14493989065bae851105565d`** | 19 文件 +4756/-380；`app.at` 9361 行；**零改 `vendor/themes`、零写 legacy `specs.json`** |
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
| **AC-01 / V-01（T-01）** 后端 `GET /api/canvas_list`、`POST /api/canvas_read`、`POST /api/canvas_save`、路径隔离、损坏 JSON 零覆写与 PLAN-044 并发版本控制 | **未通过（F-03）** | `066-v01-canvas-backend-versioned-storage` 44/44（`185 ms`）+ 探针 `P-01a/01b/02a/02c/02d/03/04/05` 全部通过（嵌套/仓内/悬空软链、10 种非法 JSON 载荷、UTF-8 BOM、并发外部编辑版本冲突、嵌套目录创建均符合契约）；**但 `P-02b` 检出 `F-03`**：`cv_json_esc` 未转义 `0x00..0x1f` 控制字符，导致含控制字符的损坏 `.canvas` 使 `POST /api/canvas_read` 返回非法 JSON 响应，前端无法解析并展示损坏保护横幅。 |
| **AC-02 / V-02（T-02）** 无限点阵白板、JSON Canvas 1.0 保真、XSS 安全、内存脏缓冲预览、1 跳图谱去重导入、思考卡转 `.ad` 笔记、损坏锁定、撤销栈与分层 `Escape` | **未通过（F-01, F-02, F-04）** | `066-v02-autocanvas-spatial-board-vue` 38/38（`4186 ms`）+ 探针 `P-06a/07/10/11/12a` 全部通过（文本/分组/连线/路径/文件名 XSS 逃逸、UI 外部并发修改冲突零覆写、5 级分层 `Escape` 归还焦点至 `.cm-content`、画布 `Ctrl+Z` 与 CodeMirror 历史隔离、0 链文档 1 跳导入、未知扩展字段完整保真）；**但检出 `F-01`（节点几何字段 `x`/`y`/`width`/`height` 未校验直接插入 `style="..."` 引发存储型 XSS）、`F-02`（Card-to-Note 允许写入 `.auto-jade/` 内部目录及 `.hidden.ad` 点文件）、`F-04`（原地编辑直按 `Ctrl+S` 未提交编辑即保存并报绿，且空工作区先建卡再保存会清空刚建的节点）。** |
| **T-03 测试覆盖、回归与体量红线** | **待补齐回归** | `--plan 066` 2/2、`--plan 065` 2/2、`--plan 064` 2/2 全绿且每案 `wallMs <= 10s`；`app.at` = 9361 行（< 9700）；明暗截图目视通过。需在修复 `F-01..F-04` 后将对应反例纳入 `066-v01` / `066-v02` 回归断言。 |
| **SD-01 / SD-02 规范增量** | **内容一致（待终审通过后冻结）** | `docs/specs/editor-host-capabilities.md` §1.21 与 `docs/specs/editor-safety.md` §14 与计划声明一致、零写 `specs.json`；待 `F-01..F-04` 闭环后确认最终冻结（若 `F-02` 对 Card-to-Note 点目录拒绝需在 SD-02 简述，可一并校准）。 |

## 4. 实测记录

### 4.1 定向计划与相邻回归（独立复跑 @ `73c1a4c`）

命令前缀：`export PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_EXE=/home/zpm/autostack/auto-man/target/debug/auto CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-066/target`

| 套件 / 用例 | 提交 | 断言（实测 / 下限） | wallMs | ≤ 10000 ms | 结果 |
| --- | --- | --- | --- | --- | --- |
| `066-v01-canvas-backend-versioned-storage` | `73c1a4c` | 44/44（≥30） | `185 ms` | 是 | **PASS** |
| `066-v02-autocanvas-spatial-board-vue` | `73c1a4c` | 38/38（≥30） | `4186 ms` | 是 | **PASS** |
| `065-v01-ai-copilot-backend-and-aaid-contract` | `73c1a4c` | 57/57（≥32） | `1056 ms` | 是 | **PASS** |
| `065-v02-ai-copilot-diff-apply-vue` | `73c1a4c` | 32/32（≥28） | `4303 ms` | 是 | **PASS** |
| `064-v01-templates-bookmarks-backend` | `73c1a4c` | 45/45（≥28） | `174 ms` | 是 | **PASS** |
| `064-v02-transclusion-templates-bookmarks-vue` | `73c1a4c` | 37/37（≥30） | `5729 ms` | 是 | **PASS** |

### 4.2 独立对抗探针（@ `73c1a4c`：13/18 PASS，5 FAIL → 归并 4 项阻断发现）

| 探针 ID | 覆盖场景 | 结果 | 摘要 |
| --- | --- | --- | --- |
| `P-01a` | 嵌套目录软链 `sub/out_link/...`、仓内目录/文件软链、悬空目录软链（读/创建/替换） | **PASS** | 全部拒绝，零越界写入 |
| `P-01b` | 悬空文件软链 `dangling.canvas -> outside/dangling_created.canvas` 执行 `mode="create"` | **PASS** | PLAN-044 返回 `status: "unsupported"`，`outsideExists=false` |
| `P-02a` | 8 种损坏/畸形 JSON 读回（截断、数组 `[1,2]`、字符串 `"str"`、`nodes:"bad"`、`edges:{}`、`nodes:""`、`nodes:"[fake]"`、`nodes:null`） | **PASS** | 全部返回 `ok:true, corrupt:true`，工作区字节快照零写入 |
| `P-02b` | 含 ASCII 控制字符 `\x01\x02{broken` 的损坏 UTF-8 `.canvas` 读回 | **FAIL (F-03)** | 服务端未转义 `\x01\x02`，客户端 `JSON.parse` 报 `SyntaxError: Bad control character in string literal` |
| `P-02c` | 10 种非法 JSON 载荷执行 `canvas_save` | **PASS** | 全部返回 `ok:false, status:"invalid-json"` |
| `P-02d` | UTF-8 BOM + 合法 JSON Canvas 读回 | **PASS** | `ok:true, corrupt:false` |
| `P-03` | 边界非法路径（`.canvas`、`sub/.canvas`、`sub/../conc.canvas`、`a/./b.canvas`、`C:/foo.canvas`、`foo:bar.canvas`、`a//b.canvas`） | **PASS** | 读写全部拒绝 |
| `P-04` | `canvas_read` 后磁盘并发外部修改再 `canvas_save(replace)` | **PASS** | `status:"conflict"`，外部修改 100% 保留 |
| `P-05` | `mode="create"` 创建不存在的多级子目录 `deep/nested/fresh.canvas` | **PASS** | 自动建目录并成功保存 |
| `P-06a` | `text` 正文、`group.label`、`edge.label`、`file` 路径、`.canvas` 文件名含 `<img onerror>` / `<script>` XSS 载荷 | **PASS** | 全部正确 HTML 转义，零脚本执行 |
| `P-06b` | `.canvas` 节点几何字段含属性逃逸载荷 `x: '10px"><img src=x onerror="window.__xss_geom=1"><div style="'` | **FAIL (F-01)** | **`window.__xss_geom === 1` 被执行（存储型 XSS）** |
| `P-07` | UI 内编辑后磁盘被外部修改，点击保存 | **PASS** | 弹出冲突错误 toast，`dirty=true`，外部磁盘内容 100% 保留 |
| `P-08` | Card-to-Note 传入 `../escape.ad`、`/tmp/escape.ad`、`C:evil.ad`、`exist.ad`、`.auto-jade/evil.ad`、`.hidden.ad` | **FAIL (F-02)** | 穿越/绝对/盘符/重名已拦截，但 **`.auto-jade/evil.ad` 与 `.hidden.ad` 均写入成功（`ok:true`）** |
| `P-10` | 5 级分层 `Escape`（弹窗 → 原地编辑 → 配色弹层 → 节点选中 → 关闭白板归还焦点至 `.cm-content`） | **PASS** | 5 级全部按预期逐层消费，最终焦点精确落回 `.cm-content` |
| `P-11` | CodeMirror 编辑后在白板内新增并 `Ctrl+Z`，关闭白板检查编辑器正文 | **PASS** | 编辑器正文保留 `Editor Edit Marker`，历史完全隔离 |
| `P-12a` | 0 外链 0 反链孤立文档执行 `从 1 跳图谱导入` | **PASS** | 添加中心文档 1 张、连线 0 条，无异常 |
| `P-12b` | 空工作区（0 个 `.canvas`）先 `+ 文本卡` 再点 `保存` → 弹窗新建 `first-board.canvas` | **FAIL (F-04)** | 落盘文件 `nodes: []`（0 张卡片），刚创建的节点被静默丢弃 |
| `P-13` | 双击文本卡进入原地编辑并输入新内容，未失焦直接按 `Ctrl+S` | **FAIL (F-04)** | 磁盘仍为旧内容（`savedTypedText=false`），但界面显示 `已保存` 且清脏标 |

## 5. 阻断发现（Findings）

### F-01（高危 · 安全 / 存储型 XSS）：节点几何字段 `x`/`y`/`width`/`height` 未数值化即拼入 `style="..."` 与 SVG 路径，打开恶意 `.canvas` 直接执行任意 JS

- **违反契约**：XSS 防护红线（`scripts/autocanvas-client.ts` 头注 `strict XSS defense`；`docs/specs/editor-host-capabilities.md` §1.21「所有渲染内容经 HTML 转义杜绝 XSS」）。
- **复现输入与实际结果**：
  - 在工作区放置合法 JSON Canvas：`{"nodes":[{"id":"n_geom","type":"text","x":"10px\"><img src=x onerror=\"window.__xss_geom=1\"><div style=\"","y":20,"width":220,"height":120,"text":"geom test"}],"edges":[]}`。
  - 在 AutoCanvas 下拉切换打开该文件。
  - **预期**：几何值回退为安全有限数字，零脚本执行（`window.__xss_geom === undefined`）。
  - **实际**：`scripts/autocanvas-client.ts:2189, 2216, 2249` 将 `${node.x}` 等直接内插进 `style="left:${node.x}px;..."`，属性闭合注入 `<img>` 标签，实测 `window.__xss_geom === 1` 触发执行。另查 `loadCanvas`（`:1315-1324`）未对 `nodes`/`edges` 中的 `null` 或非对象元素做容错，遇到 `{"nodes":[null]}` 会在 `render()` `:2088` 直接抛出 `TypeError`。
- **相关路径**：`scripts/autocanvas-client.ts`（`loadCanvas`, `getSidePoint`, `computeBezier`, `renderMinimapSvg`, `render`）。
- **建议修复与最小复测**：
  - 渲染、布局、连线与小地图计算统一经有限数值辅助函数（如 `safeNum(v, fallback)`，对非有限数安全兜底）且对 `nodes`/`edges` 过滤非对象条目（或拒绝非对象条目并保持未知扩展字段不丢失）；所有 HTML/SVG 属性插值杜绝原始未清洗值。
  - 复测：在 `066-v02` 增加恶意 `node.x` 属性注入与 `{"nodes":[null]}` 容错回归断言，确认 `window.__xss_geom === undefined` 且无未捕获异常。

### F-02（中危 · 安全 / 路径边界）：Card-to-Note（`promoteNodeToAd`）未拒绝点前缀段，允许向 `.auto-jade/` 内部目录及 `.hidden.ad` 写盘

- **违反契约**：工作区安全隔离边界（禁止用户笔记写操作污染 `.auto-jade/` 等内部隐藏目录，且与 `.canvas` 路径校验规则保持一致）。
- **复现输入与实际结果**：
  - 在白板选中文本卡后调用 `promoteNodeToAd(nodeId, '.auto-jade/evil.ad')` 或 `promoteNodeToAd(nodeId, '.hidden.ad')`。
  - **预期**：拒绝点前缀目录段（`.auto-jade/`、`.trash/`）与点文件（`.hidden.ad`、`.ad`），零写盘。
  - **实际**：`scripts/autocanvas-client.ts:1717-1725` 仅拦截前导 `/`、`..` 与 `:`，未逐段校验隐藏点前缀、空段、`.` 段与控制字符，导致实测成功创建 `<ws>/.auto-jade/evil.ad` 与 `<ws>/.hidden.ad`（返回 `{ ok: true }`）。
- **相关路径**：`scripts/autocanvas-client.ts:1711-1756`（`promoteNodeToAd`）。
- **建议修复与最小复测**：
  - `promoteNodeToAd` 按 `/` 分段校验：拒绝控制字符、前导/尾随 `/`、空段、`.`、`..`、任何 `.` 开头段（拦截 `.auto-jade/`、`.trash/`、`.hidden.ad`、`.ad`）及非法字符，确保 `.ad` 前具有非空 stem。
  - 复测：在 `066-v02` 增加 `../escape.ad`、`.auto-jade/evil.ad`、`.hidden.ad` 拒写断言并核验磁盘零写入。

### F-03（中危 · 正确性）：`src/back/canvas.at` `cv_json_esc` 未转义 `0x00..0x1f` 控制字符，损坏 `.canvas` 含控制字符时击穿 `/api/canvas_read` 响应

- **违反契约**：PLAN-066 §3 与 SD-02（任意损坏 UTF-8 `.canvas` 读回均须返回合法 `{ ok: true, corrupt: true, error: "Invalid JSON Canvas format" }` 包络并由前端展示损坏横幅，零静默覆写）。
- **复现输入与实际结果**：
  - 工作区存在 UTF-8 损坏文件 `c_ctrl.canvas`，内容为 `\x01\x02{broken`；请求 `POST /api/canvas_read`。
  - **预期**：返回合法 JSON 响应 `{ ok: true, corrupt: true, ... }`，前端展示 `.jade-canvas-corrupt-banner` 并锁定保存。
  - **实际**：`src/back/canvas.at:31-38` `cv_json_esc` 仅替换 `\`、`"`、`\n`、`\r`、`\t`，将 `\x01\x02` 原样写入 JSON 字符串字面量，违反 RFC 8259 §7；客户端 `JSON.parse` 抛出 `SyntaxError: Bad control character in string literal`，`loadCanvas` 无法识别 `corrupt: true` 而误报通用读取失败。
- **相关路径**：`src/back/canvas.at:31-38`（`cv_json_esc`）。
- **建议修复与最小复测**：
  - 在 `cv_json_esc` 中改用 `json.encode(s)`（去首尾引号或直接拼接序列化后的 JSON 字符串）或完整转义所有 `0x00..0x1f` 控制字符为 `\u00XX`。
  - 复测：在 `066-v01` 增加含 `\x01\x02` 的损坏 `.canvas` 读回断言，验证响应可严格 `JSON.parse` 且返回 `corrupt: true` 与零写盘。

### F-04（中危 · 数据丢失 UX 缺陷）：两条静默丢弃用户编辑的路径（原地编辑直按 `Ctrl+S`；空工作区先建卡再保存）

- **违反契约**：白板编辑与保存一致性契约（所见即所存，不得报绿保存却丢弃编辑或清空已建卡片）。
- **复现输入与实际结果**：
  - **F-04a（`P-13`）**：双击文本卡进入 `.jade-canvas-inline-editor`，键入 `TYPED_BEFORE_CTRL_S` 后不失焦直接按 `Ctrl+S`。`handleKeyDown`（`scripts/autocanvas-client.ts:1814-1819`）直接调用 `this.save()` 而未先调用 `this.commitInlineEdit()`，导致落盘文件仍为旧文本（`savedTypedText=false`），同时 `dirty` 被置为 `false` 并显示绿色 `已保存` 提示。
  - **F-04b（`P-12b`）**：在无任何 `.canvas` 文件的空工作区打开白板，先点 `+ 文本卡`（或 `从 1 跳图谱导入`），再点 `保存` 触发 `新建白板` 弹窗并确认创建 `first-board.canvas`。`createCanvas`（`scripts/autocanvas-client.ts:1339-1353`）硬编码写入空 `{ nodes: [], edges: [] }` 并覆盖 `this.doc`，导致用户刚刚创建的卡片全部丢失（磁盘 `nodes.length === 0`）。
- **相关路径**：`scripts/autocanvas-client.ts`（`save` `:1372-1399`、`createCanvas` `:1335-1370`、`openModal` `:1758-1781`）。
- **建议修复与最小复测**：
  - `save()` 入口先提交未落定的原地编辑（`if (this.editingNodeId) this.commitInlineEdit()`，以及处于焦点中的 `.jade-canvas-edge-input` 标签变更）。
  - 区分「空工作区首次保存未命名画布」与「显式点击 `+ 新建白板`」：当 `save()` 因 `!this.currentPath` 唤起新建弹窗时，以当前 `this.doc` 作为初始内容排他落盘；显式 `+ 新建白板` 仍创建空白画板。
  - 复测：在 `066-v02` 增加原地编辑直按 `Ctrl+S` 持久化断言，并补测空工作区先添卡后保存保留节点。

## 6. 视觉审查（对照 `066-autocanvas-spatial-whiteboard.jpg`）

通过 `read_file` 目视核验 `/home/zpm/autostack/plan-artifacts/plan-066/v01-autocanvas-{dark,light}.png`：
- **暗色主题（`v01-autocanvas-dark.png`）**：高度还原设计图——深空点阵背景、顶部毛玻璃悬浮工具栏（绿点状态 + `架构思考.canvas` 下拉、`+ 新建白板`、`+ 文本卡`、`+ 文档卡`、`+ 分组`、紫色渐变 `从 1 跳图谱导入`、`108%` 缩放徽章、撤销/重做、绿色 `保存`、`×`）、左侧文件夹标签式 `三期核心架构` 分组框、`核心规范.ad` 绿色顶栏文档卡（含 `● 实时同步 · 未保存` 与 `↗` 跳源及蓝色 `[[AutoBase]]`）、选中态 `离线优先原则` 文本卡（4 方位端口、右下角缩放手柄、顶部悬浮迷你条 `转为独立笔记 .ad | 配色 | 删除`）、右侧橙栏 `AutoBase.ad` 与紫栏 `性能预算 < 50ms`、平滑三次贝塞尔有向连线及药丸标签（`引用`/`依赖`/`推导`）、右下角实时小地图与 `- 108% + 居中` 控件均清晰工整无溢出。
- **亮色主题（`v01-autocanvas-light.png`）**：浅灰蓝点阵底色、纯白卡片与柔和阴影、清晰深色正文与高对比度工具栏/小地图/连线标签，无暗色残留或低对比度文字。
- **非阻断视觉观察**：选中态悬浮迷你条在卡片垂直间距较紧时轻微压到上方 `核心规范.ad` 底边框（与设计图紧凑排布一致，不影响点击与阅读）。

## 7. 规范增量核查与后续动作

- **规范增量**：`SD-01`（`docs/specs/editor-host-capabilities.md` §1.21）与 `SD-02`（`docs/specs/editor-safety.md` §14）已随提交就位，零写 `specs.json`；待 Round 2 复审通过后正式冻结并由 T-05 随合入发布。
- **下一步动作（`next: work`）**：
  1. 修复 `F-01`（几何数值化与 `nodes`/`edges` 非对象容错）、`F-02`（`promoteNodeToAd` 严格分段路径与点前缀目录/点文件拒绝）、`F-03`（`cv_json_esc` 完整转义 ASCII 控制字符）、`F-04`（`save()` 前提交原地编辑 + 空工作区未命名画布首次保存保留当前 `this.doc`）。
  2. 在 `tests/default-editor/066/` 补齐 `F-01..F-04` 回归断言，重跑 `--plan 066`、`--plan 065`、`--plan 064` 并确保每案 `wallMs <= 10000 ms`。
  3. 交回 T-04 执行 Round 2 聚焦复审。
