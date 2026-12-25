# PLAN-061 独立终审（T-04 · AC-04）

- plan_id: PLAN-061 · plan_revision: 1 · feature_name: 出版能力消费口（`publishing`）、`JadeEditor Brick` 抽取与前端模块化
- review_scope: **final**
- verdict: **`needs_fix`**（首轮独立终审发现 **3 项可复现阻断发现 F-01..F-03**：① `scripts/pub-service-bridge.mjs` 未校验 `out_path`/格式与 CLI 参数，直连 `POST /export` 可覆盖 `.ad`/`.md` 源文档、`format=html/svg` 时静默把 PDF 原始字节写入 `.html`/`.svg` 且忽略 `base_dir`（AC-01 / T-01）；② `scripts/regen-vue.mjs` 中 `RevealBlockId` 在块级富文本模式下仅按块首行 `x.line === ln` 查 `blockIdx`，未利用 `.autodown-block-row` 自身的 `data-byte-start`/`data-byte-end` 与多行范围，导致任意多行段落末尾的 `^block-anchor` 返回 `block-not-found`（AC-03 / T-03）；③ `src/back/publishing.at::pub_export_impl` 在调用提供方前即 `fs.mkdir_all(out_parent)` 并直接把最终 `out_abs` 交给提供方，导致新子目录导出失败后残留空目录且覆盖既有目标路径时失败会污染原产物（AC-01 / T-01）。其余能力表现扎实：AC-02 `PublishExport Brick` 明暗双态与降级交互全绿、`--plan 061` 3/3 PASS、`--plan 060` 3/3 PASS、`--plan 059` 3/3 PASS、4 张视觉截图目视通过、上游三仓及 `vendor/themes` / legacy `specs.json` 零污染。退回 `work` 做有界修复，修复后针对 F-01..F-03 复审。）
- 审阅日期：2026-12-25
- reviewed_commit：
  - `auto-jade`：**`49b276514722aff9931668c38d7c742a17fb1930`**（分支 `plan-061-dev`，基点 `c88d30e83949c4299bbf96d3b39a56b5e4ba21dc`）
  - `auto-ui`：**`4295f38a628cefd04418b76ba4197103eea77bbf`**（只读游离 `HEAD`，干净零改动）
  - `auto-down`：**`ec81459e1beb996235032d3f077124276cb858ab`**（只读游离 `HEAD`，干净零改动）
  - `auto-lang`：**`38a98df70885351d677fc05582c0330ae7a975a6`**（只读游离 `HEAD`，干净零改动）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与 work 会话分离），严格遵守 review 阶段不修改实现与测试代码、不执行合入纪律；仅在 `auto-jade` 工作树提交本评审报告与计划状态/§9 复审回执（documentation-only 提交，保持上述 `reviewed_commit` 不变）。
- 本会话亲测与实勘：
  - **四仓基线与 diff 审读**：核查 `auto-jade` `c88d30e..49b2765`（25 文件 +3085/-268），核实 `auto-ui`、`auto-down`、`auto-lang` 100% 干净零改动，`vendor/themes` 与 legacy `specs.json` 零改动；通读 `src/back/publishing.at`、`src/back/api.at`、`scripts/pub-service-bridge.mjs`、`src/front/publish_panel.at`、`src/front/jade_editor_brick.at`、`src/front/pkm_util.at`、`src/front/editor_store.at`、`src/front/app.at`、`src/front/bricks/*.json`、`scripts/regen-vue.mjs` 及 `docs/specs/` SD-01/SD-02。
  - **定向测试与跨计划回归复跑**：
    - `auto-jade` `--plan 061`（端口 `9617`/`6181`）：**3/3 PASS（99/99 断言，全案 `wallMs <= 8723 ms <= 10000 ms`）**。
    - `auto-jade` `--plan 060`：**3/3 PASS（71/71 断言，全案 `wallMs <= 2475 ms`）**。
    - `auto-jade` `--plan 059`：**3/3 PASS（83/83 断言，全案 `wallMs <= 4602 ms`）**。
  - **独立对抗探针（46 项断言 + 桥接安全探针 + 块级 DOM 诊断）**：实测 `GET /api/pub_status`（`disabled`/缺失路径/不可达 HTTP/伴随原型 CLI/已连接态）、`POST /api/pub_export`（显式 `base_dir`、含引号/反斜杠/制表符/CRLF 脏稿快照、10 类非法参数与路径穿越/大小写 `.AD`/`.Md` 覆盖拒绝、0 字节与缺失产物拦截、新子目录失败残留）、`POST /api/pub_handoff`（降级态模板/纸张兜底）、`scripts/pub-service-bridge.mjs`（直连 `.ad` 覆盖与 `format=html` 写入测试）、Chromium `PublishPanel`（全 5 模板切换、`Ctrl+Shift+P` 精排交接、输入框内非法路径报错与聚焦输入框按 `Escape` 焦点归还 `.cm-content`）以及 `window.__autoJadeEditorBrick.revealBlockId`（`line-50`、`block-5`、`^does-not-exist-999`、多行段落末尾 `^my-anchor`/`^p2`、阅读模式标题定位、1.5s `.jade-block-pulse` 自动消退）。
  - **视觉截图目视核验**：逐张 `read_file` 核验 `/home/zpm/autostack/plan-artifacts/plan-061/` 全部 4 张截图（`v02-publish-brick-connected-dark.png`、`v02-publish-brick-connected-light.png`、`v02-publish-brick-fallback-dark.png`、`v03-editor-brick-block-pulse-dark.png`），对照设计图 `docs/plans/attachments/designs/061-publishing-capability-and-brick.jpg`：明暗主题对比度清晰、绿色已连接胶囊与 5 类模板卡片/参数条/导出与交接回执布局工整、降级态琥珀卡片清晰且「开始出版导出」真实禁用、块级富文本脉冲边框清晰醒目。
- 未运行范围（如实保留）：原生 AV 桌面窗口实机交互（`--desktop-only`）与 `auto-pub` 主应用仓库侧联合宿主挂载不在 PLAN-061 无头终审范围内。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-061/`；审阅前四仓 `git status -s` 全部干净。

| 仓 | 分支 | 基点 | 受审 HEAD (`reviewed_commit`) | 改动范围核查 |
| --- | --- | --- | --- | --- |
| `auto-jade` | `plan-061-dev` | `c88d30e` | **`49b276514722aff9931668c38d7c742a17fb1930`** | 25 文件（+3085/-268）；**零改 `vendor/themes`、零写 legacy `specs.json`** |
| `auto-ui` | detached `HEAD` | `4295f38a` | **`4295f38a628cefd04418b76ba4197103eea77bbf`** | 只读零改动 |
| `auto-down` | detached `HEAD` | `ec81459` | **`ec81459e1beb996235032d3f077124276cb858ab`** | 只读零改动 |
| `auto-lang` | detached `HEAD` | `38a98df708` | **`38a98df70885351d677fc05582c0330ae7a975a6`** | 只读零改动 |

- 前置依赖：`depends_on: [PLAN-060]` 已在基线内且本轮 060/059 回归全绿。
- 语义基线：PLAN-061 r1（`docs/plans/061-publishing-capability-and-editor-brick.md`）§5 详细设计与规范增量、§6 测试设计、§7 验收标准。

## 3. 验收 → 证据映射

| 验收项 | 状态 | 实测与核查摘要 |
| --- | --- | --- |
| **AC-01（V-01 / T-01）** `publishing` 后端发现、只读脏快照导出、越界拒绝与 `expected_version` 精排交接，附 `scripts/pub-service-bridge.mjs` | **`needs_fix`** | `061-v01` 45/45 (`477 ms`) 通过；`/api/pub_status`（5 种配置态）、`/api/pub_handoff`、非法参数/穿越/大小写 `.AD`/`.Md` 拒绝、0 字节/缺失输出清理、源文档逐字节恒等与临时目录清零均实测成立。但独立对抗探针复现 **F-01**（`scripts/pub-service-bridge.mjs` 缺少路径/参数/格式守卫导致直连可覆写 `.ad` 源文件且 `format=html/svg` 静默输出 PDF 字节、忽略 `base_dir`）与 **F-03**（`src/back/publishing.at` 在调用提供方前建 `out_parent` 导致失败导出残留新建空目录且可能污染既有输出文件）。 |
| **AC-02（V-02 / T-02）** `PublishExport Brick` 界面在已连接态与降级态均完整可用，明暗主题无瑕疵，`Escape` 归还焦点 | **通过（保留，无需返工）** | `061-v02` 21/21 (`8723 ms`) + 独立 Chromium 探针 + 3 张 Dark/Light 截图实证：冷启动零 `/api/pub_status` 请求；菜单与 `Ctrl+Shift+P`（含 `file.publish-export` 与 `view.publish-handoff`）均正常唤起；5 张模板卡片全部可切换激活；非法路径错误卡片正常渲染；聚焦 `.jade-pub-out-input` 输入框内按 `Escape` 正常关闭并归还 `.cm-content` 焦点；降级态琥珀横幅清晰、导出钮真实禁用、「导出原文副本」正常触发，全程零 `active_rev` 递增、零写盘、零 `pageerror`。 |
| **AC-03（V-03 / T-03）** `JadeEditor Brick` 抽取、ACS 声明清单、模块拆分与双向 `RevealBlockId` 定位，058/059/060 零回归 | **`needs_fix`** | `061-v03` 33/33 (`3624 ms`) + `--plan 060` 3/3 + `--plan 059` 3/3 通过；`src/front/bricks/*.json` 字段完整且 APE 权限严格最小集（无任何写源文档权限）；`pkm_util.at`/`publish_panel.at`/`jade_editor_brick.at` 模块拆分使 `app.at` 缩至 9658 行；源码模式与阅读模式定位及 1.5s `.jade-block-pulse` 消退正常。但独立对抗探针复现 **F-02**（块级富文本模式下，多行段落末尾 `^block-anchor` 定位返回 `block-not-found`）。 |
| **SD-01 / SD-02 规范增量** | **内容准确（待修复后冻结）** | `docs/specs/publishing-and-editor-brick.md` 与 `docs/specs/editor-host-capabilities.md` §1.16 如实记录上游 `a2r_std` 边界与契约细节；待 F-01 修复明确桥接器支持的格式（或明确非 PDF 拒绝语义）后同步核对即可冻结。 |

## 4. 实测记录（本会话亲跑，2026-12-25）

1. `PATH="/usr/lib/chatgpt/resources:$PATH" CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-061/target AUTO_JADE_061_PORT=9617 AUTO_JADE_061_FRONT_PORT=6181 node scripts/editor-check.mjs --plan 061` → **3/3 PASS（99/99 断言）**：

| 用例 | 断言（实测 / 下限） | wallMs | ≤ 10000 ms |
| --- | --- | --- | --- |
| `061-v01-publishing-capability-backend` | 45/45（≥28） | `477 ms` | 是 |
| `061-v02-publish-brick-and-fallback-vue` | 21/21（≥21） | `8723 ms` | 是 |
| `061-v03-editor-brick-and-block-sync-vue` | 33/33（≥24） | `3624 ms` | 是 |

2. `PATH="/usr/lib/chatgpt/resources:$PATH" CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-061/target node scripts/editor-check.mjs --plan 060` → **3/3 PASS（71/71 断言）**：
   - `060-v01-palette-and-autocomplete-vue`: 27/27 (`2393 ms`)
   - `060-v02-split-pin-hover-vue`: 23/23 (`2475 ms`)
   - `060-v03-properties-and-search-ops-vue`: 21/21 (`1844 ms`)
3. `PATH="/usr/lib/chatgpt/resources:$PATH" CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-061/target node scripts/editor-check.mjs --plan 059` → **3/3 PASS（83/83 断言）**：
   - `059-v01-block-lossless-ops-vue`: 37/37 (`3138 ms`)
   - `059-v02-gutter-slash-bubble-undo-vue`: 28/28 (`4602 ms`)
   - `059-v03-guards-and-parity`: 18/18 (`516 ms`)

## 5. 阻断发现（需 `work` 有界修复）

### F-01（高 · AC-01 / T-01）`scripts/pub-service-bridge.mjs` 缺失路径/参数/格式校验，存在源文档覆写与静默格式损坏，且忽略 `base_dir`

- **违反契约 / 不变式**：PLAN-061 §5.2（「严格校验 `template` / `paper` / `columns` / `font_size` / `format` 与目标输出路径（拒绝路径穿越 `..`、拒绝覆盖源 `.ad`/`.md` 文件本身！）」；「绝不修改或覆写原始文档文件」；透传 `base_dir` 支持相对图片）及 T-01。
- **相关路径**：`scripts/pub-service-bridge.mjs`（L49–L83）。
- **复现输入与实测结果**：
  1. **直连覆写 `.ad` 源文档**：启动 `node scripts/pub-service-bridge.mjs --port 9697 --cli <cli>` 后发送：
     `POST http://127.0.0.1:9697/export` body `{"source_file":".../design.ad","format":"pdf","out_path":".../victim.ad"}`
     - **期望**：拒绝覆盖 `.ad`/`.md` 与含 `..` 路径或缺失 `out_path`，返回 `{ ok: false, error: ... }` 且不改写 `victim.ad`。
     - **实际**：返回 `{"ok":true,"diagnostics":[]}`，且 `victim.ad` 已被覆写为 `%PDF-1.7...`！同理 `out_path` 含 `..` 或缺省（`String(undefined)` 写入当前目录 `./undefined`）也无拦截；`template`/`paper`/`columns`/`font_size`/`source_file` 均未白名单校验即拼接传入 `spawnSync`。
  2. **静默格式损坏（`html`/`svg`）**：发送 `POST /export` body `{"source_file":".../design.ad","format":"html","out_path":".../wrong.html"}`
     - **期望**：鉴于底层原型 `publish.mjs` 仅生成 `publication.pdf`，当请求 `format` 非 `pdf` 时桥接器应如实返回 `{ ok: false, error: "unsupported-format", reason: ... }`（绝不伪造成功）。
     - **实际**：桥接器忽略 `body.format`，无条件把 `stageDir/publication.pdf` 复制到 `wrong.html` 并返回 `{"ok":true}`，导致 `.html` 文件里实际写入 `%PDF-1.7...` 二进制内容！
  3. **`base_dir` 相对资源丢失**：`publish.mjs`（L193）按 `path.dirname(opts.source)` 解析正文中的相对图片，而 `publishing.at` 传入的 `source_file` 位于隔离临时目录 `/tmp/jade-pub-.../input.ad`；桥接器未消费 `body.base_dir`，导致通过桥接器导出带相对图片的文档时无法从 `base_dir` 找到图片。
- **最小修复与复验要求**：
  - 在 `scripts/pub-service-bridge.mjs` 的 `POST /export` 中加入严格前置校验：请求体大小上限；`source_file` 必须为存在的非空绝对路径且不以 `-` 开头；`out_path` 非空、拒绝 `..` 分段穿越、拒绝 `.ad`/`.md` 扩展名且不得等于 `source_file`；`template`/`paper`/`columns`/`font_size` 白名单校验；`format` 非 `pdf` 时如实返回 `{ ok: false, error: 'unsupported-format', reason: 'AutoPub 原型桥接器当前仅支持 PDF 输出' }`；若传入有效 `base_dir`，在安全边界内将 `source_file` 与 `base_dir` 配合暂存（或只读链接相对资源目录，不写 `base_dir`）供 `publish.mjs` 解析，结束后清理 `stageDir`。
  - 在 `tests/default-editor/061/v01-publishing-capability-backend.test.mjs`（或同目录单测）补充桥接器安全与格式拒绝用例（含 `.ad` 覆写拒绝、`..` 穿越拒绝、`format=html` 如实拒绝）。

### F-02（中 · AC-03 / T-03）`RevealBlockId` 在块级富文本模式下对多行段落（及列表/引用块）末尾的 `^block-anchor` 定位失败

- **违反契约 / 不变式**：PLAN-061 §5.3 & AC-03（「在块级富文本、阅读或源码模式下定位到指定 `blockId` / 标题 / 字节区间，平滑滚入视口并触发 1.5s 柔和边框脉冲高亮（`.jade-block-pulse`）」）。
- **相关路径**：`scripts/regen-vue.mjs`（`computeSourceBlocks`、`resolveBlockTarget` 与 `window.__autoJadeEditorBrick.revealBlockId`，生成至 `gen/front/vue/src/vm-natives.ts`）。
- **复现输入与实测结果**：
  - 在工作区文档中写入标准两行段落与行尾块锚点：
    ```markdown
    Line one of para.
    Line two of para. ^p2
    ```
  - 切换至块级富文本模式（`window.__autoJadeEditorBrick.setMode('rich')`），调用 `window.__autoJadeEditorBrick.revealBlockId('^p2')`。
  - **期望**：命中对应段落行（DOM 上已带 `data-block-id="blk-4" data-line="9" data-byte-start="52" data-byte-end="91"`），返回 `{ ok: true, mode: "rich", ... }` 并滚动与施加 `.jade-block-pulse`。
  - **实际**：返回 `{"ok":false,"mode":"rich","blockId":"^p2","error":"block-not-found","rev":0}`。
  - **根因**：`resolveBlockTarget` 中使用 `blocks.findIndex((x) => x.line === ln)` 仅精确比对块首行号，未记录 `endLine`（导致第 2 行起 `blockIdx === -1`），且块级富文本分支未利用 `.autodown-block-row` DOM 上已有的权威属性 `data-byte-start` / `data-byte-end`（及 `data-line`）做字节区间匹配。
- **最小修复与复验要求**：
  - 在 `computeSourceBlocks` 记录 `endLine`，匹配区间 `ln >= x.line && ln <= x.endLine`；同时在块级富文本 `revealBlockId` 分支优先计算目标 UTF-8 `byteStart`，按 `.autodown-block-row` 的 `[data-byte-start, data-byte-end]` 区间匹配权威块节点（同时保留 `data-block-id`/`data-outline-id`/`data-anchor` 与 `block-<idx>` 匹配），再重跑 `node scripts/regen-vue.mjs`。
  - 在 `tests/default-editor/061/v03-editor-brick-and-block-sync-vue.test.mjs` 新增多行段落末尾 `^anchor` 在块级富文本模式下的 `revealBlockId` 断言（含命中目标段落文本校验与 `.jade-block-pulse`）。

### F-03（低-中 · AC-01 / T-01）`src/back/publishing.at::pub_export_impl` 失败导出时在工作区残留新建空目录，且可能污染既有输出文件

- **违反契约 / 不变式**：PLAN-061 §5.2 & §6 V-01（「提供方缺席、参数非法或编译失败时，返回结构化 `{ ok: false, error, diagnostics }` 且零残留半成品文件」；「失败与越界零写盘」）。
- **相关路径**：`src/back/publishing.at`（L470–L536）。
- **复现输入与实测结果**：
  - 调用 `POST /api/pub_export`，传入尚不存在的新子目录 `out_path: "export/brand-new-fail-dir/fail.pdf"` 并注入提供方编译失败（写出半成品后返回 `ok: false`）。
  - **期望**：导出失败后，工作区内既无 `fail.pdf` 也无新建空目录 `export/brand-new-fail-dir/`；若 `out_abs` 导出前已存在旧产物，失败不应将其内容覆盖破坏。
  - **实际**：`L473` 在调用提供方前即执行 `fs.mkdir_all(out_parent)`，失败清理仅删除了 `fail.pdf`，**工作区内残留新建空目录 `ws/export/brand-new-fail-dir/`**；此外若 `out_abs` 导出前已存在且提供方中途覆写半成品后报错，因 `existed_before == true` 跳过清理，旧文件会被半成品污染。
- **最小修复与复验要求**：
  - 在 `pub_export_impl` 中将提供方输出先暂存到隔离临时目录（如 `tmp_dir + "/output." + fmt`），仅在提供方返回 `ok: true` 且校验临时产物存在、非空与 SHA-256 成功后，才 `fs.mkdir_all(out_parent)` 并原子写入/复制到 `out_abs`，最后无条件 `fs.remove_dir_all(tmp_dir)`。这样任何提供方失败/空输出都不会对工作区做任何写操作（零空目录残留、零半成品、零覆写既有产物）。
  - 重新编译后端并在 `061-v01` 增补「新子目录失败零空目录残留」与「既有产物在失败导出后保持逐字节完好」断言。

## 6. 冻结规范增量与后续关口

- **拟交付规范增量**（结构清晰，待 F-01 修复后复核一致性，由 T-05 随合入发布）：
  - `SD-01`：`docs/specs/publishing-and-editor-brick.md`
  - `SD-02`：`docs/specs/editor-host-capabilities.md` §1.16
- **下一步**：计划回到 `status: executing`（重开 `T-01` 与 `T-03`，保留已通过的 `T-02`），由 `work` 仅针对 **F-01、F-02、F-03** 做有界修复、补充回归断言并提交后，交由 T-04 复审。
- **待关闭关口**：T-01/T-03 返工修复 → T-04 复审（`AC-04`） → T-05 归档合入与 `.wt/jade-061` 清理（`AC-05`）。
