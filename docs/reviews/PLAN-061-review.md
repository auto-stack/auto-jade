# PLAN-061 独立终审（T-04 · AC-04）

- plan_id: PLAN-061 · plan_revision: 1 · feature_name: 出版能力消费口（`publishing`）、`JadeEditor Brick` 抽取与前端模块化
- review_scope: **final**
- verdict: **`pass`**（第 2 轮独立复审通过：受审提交 `cec49d4` 完整闭环首轮阻断发现 F-01..F-03。复跑 `--plan 061` **3/3 PASS（119/119 断言，全案 `wallMs <= 6189 ms <= 10000 ms`）**，复跑 14/14 项 Round 2 独立对抗探针全绿：F-01 `scripts/pub-service-bridge.mjs` 独立拦截 `.ad` 覆写、`..` 穿越、`-` 标志位与非 PDF 格式（`unsupported-format`）且安全只读暂存 `base_dir` 相对资源；F-02 `RevealBlockId` 在块级富文本模式下通过权威 `[data-byte-start, data-byte-end]` 精准命中多行段落末尾 `^p2` 与多行列表项末尾 `^b2` 且零改写/零修订递增/零写盘；F-03 `src/back/publishing.at::pub_export_impl` 先暂存至 `tmp_dir/output.<fmt>` 并校验非空与 SHA-256 后再落位，向新嵌套目录失败导出零空目录残留，向既有有效 PDF 失败导出逐字节保留原文件。保留首轮已验证未受影响证据：AC-02 `PublishExport Brick`、`--plan 060` 3/3 PASS、`--plan 059` 3/3 PASS、4 张 Dark/Light 视觉截图与上游三仓/主题/legacy `specs.json` 零污染。冻结规范增量 SD-01/SD-02 一致无误，可移交 T-05 归档合入。）
- 审阅日期：2026-12-25（Round 1 `needs_fix` @ `49b2765` → Round 2 `pass` @ `cec49d4`）
- reviewed_commit：
  - `auto-jade`：**`cec49d417731d4504d17b85ca0b8f556e64a94a0`**（分支 `plan-061-dev`，基点 `c88d30e83949c4299bbf96d3b39a56b5e4ba21dc`；首轮受审 `49b276514722aff9931668c38d7c742a17fb1930`，首轮评审 doc-only `0a05589`）
  - `auto-ui`：**`4295f38a628cefd04418b76ba4197103eea77bbf`**（只读游离 `HEAD`，干净零改动）
  - `auto-down`：**`ec81459e1beb996235032d3f077124276cb858ab`**（只读游离 `HEAD`，干净零改动）
  - `auto-lang`：**`38a98df70885351d677fc05582c0330ae7a975a6`**（只读游离 `HEAD`，干净零改动）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与 work 会话分离），严格遵守 review 阶段不修改实现与测试代码、不执行合入纪律；仅在 `auto-jade` 工作树提交本评审报告与计划状态/§9 复审回执（documentation-only 提交，保持上述四仓 `reviewed_commit` 不变）。
- Round 1（`49b2765`）与 Round 2（`cec49d4`）亲测与实勘：
  - **四仓基线与 diff 审读**：通读 `c88d30e..49b2765`（25 文件）与修复提交 `cec49d4`（8 文件 +356/-63：`scripts/pub-service-bridge.mjs`、`src/back/publishing.at`、`scripts/regen-vue.mjs`、`tests/default-editor/061/{v01,v03}`、`docs/specs/` SD-01/SD-02、计划文档）；核实 `auto-ui`、`auto-down`、`auto-lang` 100% 干净零改动，`vendor/themes` 与 legacy `specs.json` 零改动；核实 `gen/front/vue/src/vm-natives.ts` 与编译后端二进制均已刷新至 `cec49d4`。
  - **定向测试与跨计划回归复跑**：
    - Round 2（`cec49d4`）`auto-jade` `--plan 061`（端口 `9617`/`6181`）：**3/3 PASS（119/119 断言，全案 `wallMs <= 6189 ms <= 10000 ms`）**。
    - Round 1（`49b2765`，受修复 `cec49d4` 未触及 060/059 路径）：`auto-jade` `--plan 060` **3/3 PASS（71/71 断言，全案 `wallMs <= 2475 ms`）**；`--plan 059` **3/3 PASS（83/83 断言，全案 `wallMs <= 4602 ms`）**。
  - **独立对抗探针**：
    - Round 1（46 项断言）：覆盖 `GET /api/pub_status`（5 态）、`POST /api/pub_export`（显式 `base_dir`、CRLF/引号/反斜杠/制表符脏快照、10 类参数与路径越界拒绝、0 字节与缺失输出清理）、`POST /api/pub_handoff`、Chromium `PublishPanel`（全 5 模板、`Ctrl+Shift+P` 精排交接、输入框非法路径错误与聚焦输入框按 `Escape` 焦点归还 `.cm-content`）与 `window.__autoJadeEditorBrick`；捕获并报告 F-01、F-02、F-03。
    - Round 2（14/14 PASS，针对 `cec49d4`）：实测 `scripts/pub-service-bridge.mjs`（`/status` 报 `formats: ["pdf"]`、直连覆写 `.ad` 被 `source-overwrite-forbidden` 拒且原文件不动、`format=html` 被 `unsupported-format` 拒且零写盘、`..` 穿越与 `-evil` 前导横杠被拒、含 `base_dir/assets/fig.png` 的合法 PDF 导出读到 `figOk=true` 且原资源不动）；实测编译 Rust 后端（向全新嵌套目录 `export/brand-new-r2-nested/fail.pdf` 失败导出后目录不存在、向既有有效 PDF `export/existing-good.pdf` 失败导出后原 PDF 字节 100% 完好、`tmpDir` 彻底清零）；实测 Chromium Block Rich Mode `revealBlockId("^p2")`（多行段落末尾锚点）与 `revealBlockId("^b2")`（多行列表项末尾锚点）均经 `byte-range:block-anchor` 精准命中并脉冲高亮，零修订递增、零脏标、零写盘、零 `pageerror`。
  - **视觉截图目视核验（Round 1，AC-02 未改动）**：逐张 `read_file` 核验 `/home/zpm/autostack/plan-artifacts/plan-061/` 全部 4 张截图（`v02-publish-brick-connected-dark.png`、`v02-publish-brick-connected-light.png`、`v02-publish-brick-fallback-dark.png`、`v03-editor-brick-block-pulse-dark.png`），对照设计图 `docs/plans/attachments/designs/061-publishing-capability-and-brick.jpg` 全部达标。
- 未运行范围（如实保留）：原生 AV 桌面窗口实机交互（`--desktop-only`）与 `auto-pub` 主应用仓库侧联合宿主挂载不在 PLAN-061 无头终审范围内。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-061/`；Round 2 审阅前四仓 `git status -s` 全部干净。

| 仓 | 分支 | 基点 | 受审 HEAD (`reviewed_commit`) | 改动范围核查 |
| --- | --- | --- | --- | --- |
| `auto-jade` | `plan-061-dev` | `c88d30e` | **`cec49d417731d4504d17b85ca0b8f556e64a94a0`** | 实现提交 `49b2765` + 评审记录 `0a05589` + 修复提交 `cec49d4`；**零改 `vendor/themes`、零写 legacy `specs.json`** |
| `auto-ui` | detached `HEAD` | `4295f38a` | **`4295f38a628cefd04418b76ba4197103eea77bbf`** | 只读零改动 |
| `auto-down` | detached `HEAD` | `ec81459` | **`ec81459e1beb996235032d3f077124276cb858ab`** | 只读零改动 |
| `auto-lang` | detached `HEAD` | `38a98df708` | **`38a98df70885351d677fc05582c0330ae7a975a6`** | 只读零改动 |

- 前置依赖：`depends_on: [PLAN-060]` 已在基线内且 060/059 回归全绿。
- 语义基线：PLAN-061 r1（`docs/plans/061-publishing-capability-and-editor-brick.md`）§5 详细设计与规范增量、§6 测试设计、§7 验收标准。

## 3. 验收 → 证据映射

| 验收项 | 状态 | 实测与核查摘要 |
| --- | --- | --- |
| **AC-01（V-01 / T-01）** `publishing` 后端发现、只读脏快照导出、越界拒绝与 `expected_version` 精排交接，附 `scripts/pub-service-bridge.mjs` | **通过** | Round 2 `061-v01` **63/63 (`614 ms`)** + Round 1/2 对抗探针实证：`/api/pub_status`（5 态只读、零冷启动调用）、`/api/pub_handoff`（携带 `expected_version`/`base_dir`/`conflict_guard`）、`/api/pub_export`（脏 CRLF 快照隔离临时目录 + 输出先暂存 `tmp_dir/output.<fmt>` 核验非空与 SHA-256 后落位，失败零空目录残留且既有 PDF 字节 100% 保留，源文档逐字节恒等，全部非法参数/穿越/大小写 `.AD`/`.Md` 拒绝）；`scripts/pub-service-bridge.mjs` 独立拦截 16 MiB 上限/参数白名单/路径穿越/`.ad` 覆写/前导 `-` 与非 PDF 格式（`unsupported-format`）并只读暂存 `base_dir` 相对资源（F-01、F-03 已闭环）。 |
| **AC-02（V-02 / T-02）** `PublishExport Brick` 界面在已连接态与降级态均完整可用，明暗主题无瑕疵，`Escape` 归还焦点 | **通过** | Round 2 `061-v02` **21/21 (`6189 ms`)** + Round 1 Chromium 对抗探针 + 3 张 Dark/Light 截图实证：冷启动零 `/api/pub_status` 请求；菜单与 `Ctrl+Shift+P`（`file.publish-export` / `view.publish-handoff`）均正常唤起；5 类模板卡片与参数控件全可用；非法路径错误卡片正常渲染；聚焦 `.jade-pub-out-input` 按 `Escape` 正常关闭并归还 `.cm-content` 焦点；降级态琥珀横幅清晰、导出钮真实禁用、「导出原文副本」与「打印预览」可用，全程零 `active_rev` 递增、零写盘、零 `pageerror`。 |
| **AC-03（V-03 / T-03）** `JadeEditor Brick` 抽取、ACS 声明清单、模块拆分与双向 `RevealBlockId` 定位，058/059/060 零回归 | **通过** | Round 2 `061-v03` **35/35 (`2839 ms`)** + Round 2 对抗探针 + `--plan 060` 3/3 + `--plan 059` 3/3 实证：`src/front/bricks/*.json` 完整且 APE 权限严格最小集（`document.read-snapshot`, `publishing.export`）；`pkm_util.at`/`publish_panel.at`/`jade_editor_brick.at` 拆分使 `app.at` 缩至 9658 行；`window.__autoJadeEditorBrick.revealBlockId` 在源码模式、阅读模式与块级富文本模式下均精确滚动并施加 1.5s `.jade-block-pulse`（含多行段落末尾 `^p2` 与多行列表项末尾 `^b2` 经 `[data-byte-start, data-byte-end]` 权威命中，F-02 已闭环），全程零改写正文、零 `active_rev` 递增、零写盘。 |
| **SD-01 / SD-02 规范增量** | **冻结一致** | `docs/specs/publishing-and-editor-brick.md` 与 `docs/specs/editor-host-capabilities.md` §1.16 已随 `cec49d4` 同步冻结，与实际行为及已知上游边界完全一致；零 legacy `specs.json` 写入。 |

## 4. 实测记录

### Round 2（本会话亲跑 @ `cec49d4`，2026-12-25）

1. `PATH="/usr/lib/chatgpt/resources:$PATH" CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-061/target AUTO_JADE_061_PORT=9617 AUTO_JADE_061_FRONT_PORT=6181 node scripts/editor-check.mjs --plan 061` → **3/3 PASS（119/119 断言）**：

| 用例 | 断言（实测 / 下限） | wallMs | ≤ 10000 ms |
| --- | --- | --- | --- |
| `061-v01-publishing-capability-backend` | 63/63（≥28） | `614 ms` | 是 |
| `061-v02-publish-brick-and-fallback-vue` | 21/21（≥21） | `6189 ms` | 是 |
| `061-v03-editor-brick-and-block-sync-vue` | 35/35（≥24） | `2839 ms` | 是 |

2. Round 2 独立对抗探针（F-01 / F-02 / F-03 专项回放）：**14/14 PASS（0 failures）**。

### Round 1 保留未受影响回归基线（亲跑 @ `49b2765`，2026-12-25）

- `--plan 060` → **3/3 PASS（71/71 断言）**：`2393 ms` / `2475 ms` / `1844 ms`。
- `--plan 059` → **3/3 PASS（83/83 断言）**：`3138 ms` / `4602 ms` / `516 ms`。

## 5. 首轮阻断发现与闭环核验（F-01..F-03）

| ID | 级别 | 首轮发现（`49b2765`） | 修复与 Round 2 闭环验证（`cec49d4`） | 状态 |
| --- | --- | --- | --- | --- |
| **F-01** | 高（AC-01 / T-01） | `scripts/pub-service-bridge.mjs` 未校验 `out_path`/CLI 参数/格式且忽略 `base_dir`（直连覆写 `.ad`、向 `.html` 静默写入 PDF 字节）。 | 新增 16 MiB 上限、严格参数白名单、拒绝 `..`/`.ad`/`.md`/前导 `-`/同路径覆写；非 `pdf` 如实返回 `unsupported-format`；`stageRelativeAssets` 只读暂存 `base_dir` 相对资源并在 `finally` 清理。Round 2 实测 7/7 探针 + `061-v01` 回归全绿。 | **已闭环** |
| **F-02** | 中（AC-03 / T-03） | `scripts/regen-vue.mjs` `revealBlockId` 在块级富文本仅按块首行 `x.line === ln` 查找，导致多行段落末尾 `^anchor` 返回 `block-not-found`。 | `computeSourceBlocks` 记录 `endLine`，`resolveBlockTarget` 计算 UTF-8 `byteStart`/`byteEnd`；块级富文本优先按 `.autodown-block-row` 权威 `[data-byte-start, data-byte-end]` 匹配，并重跑 `regen-vue.mjs`。Round 2 实测多行段落 `^p2` 与多行列表 `^b2` 均经 `byte-range:block-anchor` 精准命中且零写盘/零修订变化。 | **已闭环** |
| **F-03** | 低-中（AC-01 / T-01） | `src/back/publishing.at::pub_export_impl` 预建 `out_parent` 且直传 `out_abs` 给提供方，导致新子目录失败残留空目录、既有产物失败被污染。 | 先暂存提供方输出至 `tmp_dir/output.<fmt>`，校验存在/非空/SHA-256 后才建 `out_parent` 并拷贝校验至 `out_abs`，所有路径无条件清理 `tmp_dir`。Round 2 实测新嵌套目录失败零目录残留、既有有效 PDF 失败后逐字节完好、`tmpDir` 清零。 | **已闭环** |

**当前无阻断发现（0 blocking findings）。**

## 6. 冻结规范增量与后续关口

- **冻结规范增量**（已逐条核对一致，由 T-05 随合入发布）：
  - `SD-01`：`docs/specs/publishing-and-editor-brick.md`
  - `SD-02`：`docs/specs/editor-host-capabilities.md` §1.16
- **已记录已知边界**：上游 `auto-lang@38a98df708` `a2r_std` 暂未向伴生后端导出 `process::spawn`/`shell::exec`，本地原型 CLI 通过随仓 `scripts/pub-service-bridge.mjs` 暴露为 `publishing.fpack/1` 服务；`auto-pub` 主应用仓库侧宿主挂载按路线图移交 `auto-pub` 后续计划联合验收。
- **待关闭关口**：T-05（`merge` / `AC-05`）— fast-forward 合入 `plan-061-dev`、更新路线图与计划归档并清理 `/home/zpm/autostack/.wt/jade-061`。
