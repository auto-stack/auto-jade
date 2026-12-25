---
plan_id: PLAN-061
status: archived
completion_kind: delivered
feature_name: 出版能力消费口（publishing）、JadeEditor Brick 抽取与前端模块化
author: [codex]
created_at: 2026-12-25T20:55:00Z
updated_at: 2026-12-25T22:10:00Z
plan_revision: 1
current_step: 5
total_steps: 5
depends_on: [PLAN-060]
affects: [auto-jade]
supersedes_spec_components:
  - docs/specs/publishing-and-editor-brick.md
  - docs/specs/editor-host-capabilities.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-25-obsidian-feishu-notion-experience-roadmap.md#plan-061
---

# PLAN-061 · P2 · 出版能力消费口（`publishing`）、`JadeEditor Brick` 抽取与前端模块化

## 0. 变更摘要

**auto-jade 牵头（本计划先行落地 `auto-jade` 侧能力与契约，为后续 `auto-pub` 双向装配做好完整准备）。** 遵循 SD-6101 与 AutoOS ACS 体系（[契约](../../specs/publishing-and-editor-brick.md)）：
1. 在 `auto-jade` 落地 `publishing` Capability 消费口（`src/back/publishing.at` + `/api/pub_{status,export,handoff}` + 可嵌入 `PublishExport Brick` 界面 + APE 扩展贡献清单），支持自动发现已安装 `auto-pub` / 伴随出版提供方、带 `base_dir` 的内存脏快照只读出版导出（零改写源文档）、无提供方时优雅降级（保留原文副本导出与打印），以及「在 AutoPub 中深入精排」版本化交接；
2. 抽取可被 `auto-pub` 复用的 **`JadeEditor Brick`**（独立模块与正式 Brick 描述符）及 **双向块 ID 定位接口（`RevealBlockId`）**，同步拆解 `app.at` 巨石文件中的新增/高频展示块（出版导出面板、独立纯函数助手与属性/命令渲染单元），保持 058/059/060 零回归。

前置为 [060](060-pkm-efficiency-workflow.md)。交付后按[二期体验路线](../../analysis/2026-12-25-obsidian-feishu-notion-experience-roadmap.md#plan-061)移交 `auto-pub` 侧联合装配。

## 1. 目标

让 `auto-jade` 在不重复造出版排版引擎的前提下，即刻拥有优雅的「出版级导出 / 精排交接」能力边界；同时把 `auto-jade` 已经打磨成熟的块级/源码无损编辑面封装为清晰可复用的 `JadeEditor Brick` 契约，为 `auto-pub` 嵌入高质量编辑器铺平道路。

## 2. 架构方案

| 仓库 / 模块 | 交付责任 |
| --- | --- |
| `src/back/publishing.at` + `src/back/api.at` | 提供 `GET /api/pub_status`（纯读发现 `AUTO_JADE_PUB_PROVIDER` / 伴随 `auto-down/autodown/prototypes/publishing/host/publish.mjs` / `auto-pub`）、`POST /api/pub_export`（隔离临时目录只读快照导出，带 `base_dir` 支持相对图片，输出文件存在+非空+SHA-256 核验，失败/缺席零残留、源文档逐字节不动）与 `POST /api/pub_handoff`（生成携带 `doc_path`/`base_dir`/`doc_rev`/`expected_version`/`template` 的只读精排交接回执）。 |
| `src/front/publish_panel.at` + `src/front/app.at` + `src/front/editor_store.at` | 交付可复用的 `PublishExport Brick` 弹层（`文件 → 出版级导出…`、`Ctrl+Shift+P` 命令面板入口）：展示服务状态胶囊（已连接 vs 未安装优雅降级）、5 类出版模板卡片（`academic`/`office_book`/`press_book`/`news`/`lecture`）、纸张/栏数/字号/输出格式选择、导出结果（路径/SHA-256/诊断）与「在 AutoPub 中精排」交接回执。 |
| `src/front/bricks/` + `src/front/jade_editor_brick.at` + `scripts/regen-vue.mjs` | 落地 ACS 规范描述符（`jade-editor.brick.json`、`publish-export.brick.json`、`publishing-ape-contrib.json`），抽取独立 `JadeEditor Brick` 契约与双向块定位桥（`RevealBlockId` 支持按 `data-block-id` / `data-outline-id` / 源行号精确滚动并柔和脉冲高亮目标块，零改写原文），并拆出独立纯函数/面板模块减轻 `app.at` 体积。 |

## 3. 技术栈

AutoOS ACS（Capability / Service / Brick / APE）、`doc-wire v2` / `publishing.fpack/1`、AutoUI 语义主题令牌（零改 `vendor/themes`）、PLAN-044 `expected_version` 原子防冲突与 PLAN-054 `base_dir` 相对资源约定。

## 4. 需求分析与背景调查

2026-12-25 架构讨论确认：`auto-down/autodown/prototypes/publishing/` 已交付 5 类 Auto 模板与 Typst 0.15.1 分页导出原型（PLAN-082～086），独立出版应用 `auto-pub` 负责专业排版发行；`auto-jade` 已交付现代写作壳（058）、飞书/Notion 块级无损编辑（059）与 Obsidian 效率工作流（060）。双方通过 ACS 双向能力互供（而非合并巨石 App）既能守住单写权威与启动性能，又能实现“写作 → 一键出版导出 / 精排交接”与“出版预览 ↔ 无损块编辑双向定位”的闭环。

## 5. 详细设计

### 界面设计图

![PLAN-061 AutoJade 出版能力消费口（PublishExport Brick）与优雅降级设计图](../attachments/designs/061-publishing-capability-and-brick.jpg)

### 核心规格

1. **`publishing` 能力发现与优雅降级**
   - 仅在用户打开「出版级导出…」或显式查询时调用 `GET /api/pub_status`，**绝不进入冷启动关键路径**。
   - **已连接态**：显示绿色提供方胶囊（如 `AutoPub 出版能力已连接 · publishing.fpack/1`），展示 5 张可选模板卡片、纸张（`A4`/`A5`/`B5`/`US Letter`）、栏数（`1`–`3`）、字号（`10pt`–`14pt`）、输出格式（`PDF`/`HTML`/`SVG`）与输出路径输入框，点击「开始出版导出」执行隔离快照导出并回显产物路径、字节数与 SHA-256；支持一键「在 AutoPub 中精排」生成带 `expected_version` 的交接回执。
   - **未安装 / 不可用态（优雅降级）**：显示清晰琥珀色说明卡片（「未检测到 AutoPub 出版服务」+ 原因），禁用需要外部服务的导出按钮，同时在同面板内提供零依赖回退操作：**「导出原文副本」**与**「系统打印预览」**，绝不崩溃或写入残留文件。
2. **严格只读快照导出与零源文档污染**
   - `POST /api/pub_export` 接受前端传入的当前活动缓冲 `source_text`（允许未保存脏稿直接试排导出！）、`doc_path` 与 `base_dir`；后端将快照写入隔离临时目录供提供方脚本/CLI 消费，完成后立即清理临时快照，**原始文档路径与工作区目录（除用户显式指定的 `out_path` 外）零写入、零改写**。
   - 严格校验 `template` / `paper` / `columns` / `font_size` / `format` 与目标输出路径（拒绝路径穿越 `..`、拒绝覆盖源 `.ad`/`.md` 文件本身！）。
3. **`JadeEditor Brick` 抽取与双向块定位（`RevealBlockId`）**
   - 抽取可复用组件与纯函数模块（`src/front/publish_panel.at`、`src/front/jade_editor_brick.at`、`src/front/pkm_util.at`），并交付正式 ACS 声明文件：
     - `src/front/bricks/jade-editor.brick.json`
     - `src/front/bricks/publish-export.brick.json`
     - `src/front/bricks/publishing-ape-contrib.json`
   - 在前端与 `editorBridge` 提供 `RevealBlockId(blockId)`（兼容 `auto-pub` PLAN-085 预览点击回跳）：在块级富文本、阅读或源码模式下定位到指定 `blockId` / 标题 / 字节区间，平滑滚入视口并触发 1.5s 柔和边框脉冲高亮（`.jade-block-pulse`），**零改写正文、零修订递增、零写盘**，同时在 `window.__autoJadeEditorBrick` 暴露标准宿主契约供 `auto-pub` 与自动化集成验证。

### 规范增量

- SD-01 · `docs/specs/publishing-and-editor-brick.md` · 冻结已交付的 `publishing.fpack/1` 消费端点、`JadeEditor Brick` 宿主契约与 APE 扩展贡献清单。对应 AC-01、AC-02、AC-03。
- SD-02 · `docs/specs/editor-host-capabilities.md` · 新增 §1.16（`auto-jade` 侧出版能力消费、优雅降级与 `JadeEditor Brick` 双向块定位）。对应 AC-01、AC-02。

## 6. 测试设计

在 `tests/default-editor/061/` 新增清单与无头用例，通过 `node scripts/editor-check.mjs --plan 061` 执行（每案 `wallMs <= 10000 ms`）：

| 用例 | 输入及生产入口 | 断言与证据 |
| --- | --- | --- |
| V-01 → AC-01 | 后端实测 `/api/pub_status`（无提供方降级态 + 隔离模拟提供方可用态）、`/api/pub_export`（未保存脏快照 + `base_dir` 传参 + SHA-256 读回校验 + 非法模板/路径穿越/覆写源文件拒绝 + 失败零残留）、`/api/pub_handoff`（携带 `expected_version`）。 | 断言源文档逐字节恒等、失败与越界零写盘、输出文件与 SHA-256 精确一致、冷启动零主动拉起服务。 |
| V-02 → AC-02 | 无头 Chromium 分别在「提供方已连接」与「提供方未安装」两种状态下通过菜单与 `Ctrl+Shift+P` 打开 `PublishExport Brick` 弹窗，切换模板/纸张/栏数执行导出与精排交接，并验证未安装态降级按钮（导出原文副本）与 `Escape` 焦点归还。 | 两态 UI 清晰可读无崩溃、明暗主题截图核验、零源文档改写与零修订递增。 |
| V-03 → AC-03 | 校验 `src/front/bricks/*.json` ACS 契约完整性；验证 `JadeEditor Brick` 的 `RevealBlockId` 在块级富文本与源码模式下精准定位并高亮目标块且零改写；复核 058/059/060 零回归。 | 契约字段完整、`RevealBlockId` 真实滚入视口并触发 `.jade-block-pulse`、零写盘与零修订变化。 |

## 7. 验收标准

- AC-01（work，V-01）`publishing` 后端发现、只读脏快照导出、越界拒绝与 `expected_version` 精排交接全部成立，未安装态优雅降级。
- AC-02（work，V-02）`PublishExport Brick` 界面在已连接态与降级态均完整可用，明暗主题无瑕疵，`Escape` 归还焦点。
- AC-03（work，V-03）`JadeEditor Brick` 抽取、ACS 声明清单、模块拆分与双向 `RevealBlockId` 定位成立，058/059/060 零回归。
- AC-04（review）独立终审复核 AC-01..AC-03、视觉截图与边界探针。
- AC-05（merge）归档版本与受审版本一致，清理 `.wt/jade-061`。

## 8. 执行步骤

拟用分支 `plan-061-dev`，隔离工作树 `/home/zpm/autostack/.wt/jade-061/<repo>`，测试端口 `9617`/`6181`。

- [x] T-01（work · 核对前置 · V-01/AC-01 · 复审修复 F-01/F-03 已闭环）实现 `src/back/publishing.at` 与 `/api/pub_{status,export,handoff}` 能力消费与隔离只读快照导出/交接（附 `scripts/pub-service-bridge.mjs` 本地桥接器）。
- [x] T-02（work · 依赖 T-01 · V-02/AC-02）实现 `src/front/publish_panel.at`（`PublishExport Brick`）并接入菜单与 `Ctrl+Shift+P` 命令面板，覆盖已连接态与未安装优雅降级态。
- [x] T-03（work · 依赖 T-02 · V-03/AC-03 · 复审修复 F-02 已闭环）抽取 `JadeEditor Brick`（`jade_editor_brick.at` + `pkm_util.at` + `src/front/bricks/*.json` + `RevealBlockId` 双向定位），补齐 `tests/default-editor/061/`、4 张明暗视觉截图与 SD-01/SD-02。
- [x] T-04（review · 依赖 T-03 · AC-04）独立终审并出具 `docs/reviews/PLAN-061-review.md`。
- [x] T-05（merge · 依赖 T-04 · AC-05）复验无回归后 fast-forward 合入、归档并清理 `.wt/jade-061`。

## 9. 复审记录

- 2026-12-25 · `stage: new` · PLAN-061 r1 · `outcome: pass` · `next: work`。依据 SD-6101（AutoJade ↔ AutoPub ACS 双向能力裁定）编制，先行推进 `auto-jade` 侧实施。
- 2026-12-25 · `stage: work` · PLAN-061 r1 · `outcome: execution_done` · `worktree: /home/zpm/autostack/.wt/jade-061/auto-jade` (`branch: plan-061-dev`, `base: c88d30e`) · `deps: auto-ui@4295f38a, auto-down@ec81459, auto-lang@38a98df708`（均只读零改动） · `tasks: T-01..T-03 / AC-01..AC-03`。
  - 交付实现：`src/back/publishing.at` + `src/back/api.at`（`GET /api/pub_status`、`POST /api/pub_export`、`POST /api/pub_handoff`，因只读上游 `auto-lang@38a98df708` `a2r_std` 暂未导出 `process::spawn`/`shell::exec`，采用 ACS §2 Tokio 安全 `http.post_json` 消费 `publishing.fpack/1` 服务并附 `scripts/pub-service-bridge.mjs` 桥接 `publish.mjs`）、`src/front/publish_panel.at`、`src/front/jade_editor_brick.at`、`src/front/pkm_util.at`（`app.at` 9885→9658 行）、`src/front/bricks/{jade-editor.brick.json,publish-export.brick.json,publishing-ape-contrib.json}`、`scripts/regen-vue.mjs`（`window.__autoJadeEditorBrick` 与 Source/Block Rich 双向 `revealBlockId` + 1.5s `.jade-block-pulse`）、SD-01/SD-02 规范冻结。
  - 验证实测（均 `wallMs <= 10000 ms`）：
    - `PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_JADE_061_PORT=9617 AUTO_JADE_061_FRONT_PORT=6181 node scripts/editor-check.mjs --plan 061` → **3/3 PASS（99/99 断言）**：`061-v01-publishing-capability-backend` 45/45 (`395 ms`)、`061-v02-publish-brick-and-fallback-vue` 21/21 (`6327 ms`)、`061-v03-editor-brick-and-block-sync-vue` 33/33 (`2827 ms`)。
    - 回归验证：`node scripts/editor-check.mjs --plan 060` → **3/3 PASS（71/71 断言）**（`2065 ms`/`2703 ms`/`1827 ms`）；`node scripts/editor-check.mjs --plan 059` → **3/3 PASS（83/83 断言）**（`3292 ms`/`4358 ms`/`513 ms`）。
    - 视觉截图（已逐张 `read_file` 人工审视通过）：`/home/zpm/autostack/plan-artifacts/plan-061/{v02-publish-brick-connected-dark.png,v02-publish-brick-connected-light.png,v02-publish-brick-fallback-dark.png,v03-editor-brick-block-pulse-dark.png}`。
  - 待后续阶段关口：T-04 (`review` / AC-04)、T-05 (`merge` / AC-05)。
- 2026-12-25 · `stage: review` · PLAN-061 r1 · `review_scope: final` · `outcome: needs_fix` · `reviewed_commit: auto-jade@49b2765`（只读依赖 `auto-ui@4295f38a`, `auto-down@ec81459`, `auto-lang@38a98df708` 干净零改动） · `affected: T-01/AC-01 (F-01, F-03), T-03/AC-03 (F-02)` · `unaffected: T-02/AC-02` · `next: work` · 详单见 [PLAN-061-review.md](../../reviews/PLAN-061-review.md)。复跑 `--plan 061` 3/3 PASS（`477 ms`/`8723 ms`/`3624 ms`）、`--plan 060` 3/3 PASS、`--plan 059` 3/3 PASS、4 张截图目视通过，但独立对抗探针复现 3 项阻断发现（F-01 `pub-service-bridge.mjs` 未校验路径/参数/格式且忽略 `base_dir`；F-02 块级富文本多行段落末尾 `^anchor` 定位返回 `block-not-found`；F-03 `pub_export_impl` 预建 `out_parent` 导致失败残留新建空目录且可能污染既有输出）。
- 2026-12-25 · `stage: work`（修复轮次 1 / Repair Cycle 1）· PLAN-061 r1 · `outcome: execution_done` · `worktree: /home/zpm/autostack/.wt/jade-061/auto-jade` (`branch: plan-061-dev`, `deps: auto-ui@4295f38a, auto-down@ec81459, auto-lang@38a98df708` 均只读零改动) · `closed: F-01, F-02, F-03`（`T-01/AC-01`, `T-03/AC-03`）：
  - **F-01（`scripts/pub-service-bridge.mjs`）**：新增 16 MiB 请求体上限（`413 payload-too-large`）、独立白名单校验 `template`/`paper`/`columns (1..3)`/`font_size (10pt..14pt)` 与拒绝 `-` 标志位、独立拦截 `source_file` / `out_path` 空值、`..` 穿越、`.ad`/`.md` 源文档后缀及同路径覆写；诚实校验 `format`，非 `pdf` 返回 `{ ok: false, error: "unsupported-format", reason: "pub-service-bridge 仅支持 PDF 输出" }` 不再误将 PDF 字节复制到 `.html`/`.svg`；支持只读暂存 `body.base_dir` 相对资源（软链/只读拷贝非点文件资源至隔离 `stageDir/src/`，零写入 `base_dir` 且 `finally` 清理）。已在 `061-v01` 新增直连桥接安全与格式/资源回归断言。
  - **F-02（`scripts/regen-vue.mjs`）**：`computeSourceBlocks` 补充 `endLine` 范围，`resolveBlockTarget` 计算 UTF-8 `byteStart`/`byteEnd` 并按行区间命中块；Block Rich Mode 中 `revealBlockId` 优先按 `.autodown-block-row` 的权威 `[data-byte-start, data-byte-end]` 区间匹配，使多行段落末尾 `^anchor`（如 `Line one\nLine two ^multi-para`）在块级富文本与源码模式下均精准定位与脉冲高亮；已在 `061-v03` 新增多行段落末尾 `^multi-para` 断言并重新运行 `scripts/regen-vue.mjs`。
  - **F-03（`src/back/publishing.at::pub_export_impl`）**：移除调用提供方前预建 `out_parent` 与直写 `out_abs`；改为先要求提供方输出至隔离临时目录 `tmp_dir/output.<fmt>`，完成响应 `ok: true`、存在性、非空字节数与 SHA-256 核验后，方才创建 `out_parent` 并将已验证产物拷贝至 `out_abs`（含读回字节数与 SHA-256 一致性校验），且所有路径无条件清理 `tmp_dir`。已重编后端并在 `061-v01` 新增双回归用例（向全新嵌套目录失败导出零新建目录；向既有有效 PDF 路径失败导出逐字节保留原文件）。同步更新 SD-01/SD-02 规范。
  - 验证实测（均 `wallMs <= 10000 ms`）：
    - `PATH="/usr/lib/chatgpt/resources:$PATH" CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-061/target AUTO_JADE_061_PORT=9617 AUTO_JADE_061_FRONT_PORT=6181 node scripts/editor-check.mjs --plan 061` → **3/3 PASS（119/119 断言）**：`061-v01-publishing-capability-backend` 63/63 (`624 ms`)、`061-v02-publish-brick-and-fallback-vue` 21/21 (`6124 ms`)、`061-v03-editor-brick-and-block-sync-vue` 35/35 (`2716 ms`)。
  - 待复审关口：T-04 复核 F-01/F-02/F-03 后进入 T-05 合并归档。
- 2026-12-25 · `stage: review`（Round 2 独立复审）· PLAN-061 r1 · `review_scope: final` · `outcome: pass` · `reviewed_commit: auto-jade@cec49d4`（只读依赖 `auto-ui@4295f38a`, `auto-down@ec81459`, `auto-lang@38a98df708` 干净零改动） · `closed: F-01, F-02, F-03` · `verified: AC-01..AC-04` · `next: merge (T-05)` · 详单见 [PLAN-061-review.md](../../reviews/PLAN-061-review.md)。复跑 `--plan 061` 3/3 PASS（119/119 断言：`614 ms`/`6189 ms`/`2839 ms`）与 14/14 项 Round 2 对抗探针全绿，SD-01/SD-02 规范冻结一致，无阻断发现。
- 2026-12-25 · `stage: merge` · PLAN-061 r1 · `outcome: delivered` · `status: archived` · `current_step: 5` · `total_steps: 5`。已无冲突变基并 fast-forward 合入 `auto-jade main` `4b96fc1`（只读依赖仓零改动，`--plan 061` 3/3 119/119 断言、`--plan 060` 3/3 71/71、`--plan 059` 3/3 83/83 与 14/14 Round 2 探针全绿）；规范增量 SD-01（`docs/specs/publishing-and-editor-brick.md`）、SD-02（`docs/specs/editor-host-capabilities.md` §1.16）、`docs/ARCHITECTURE.md` 与二期体验路线已同步更新；计划归档至 `docs/plans/archived/061-publishing-capability-and-editor-brick.md`，`.wt/jade-061` 与临时产物已清理。评审报告见 [PLAN-061-review.md](../../reviews/PLAN-061-review.md)。

## 10. 待澄清事项

`auto-pub` 主应用仓库侧的正式 `publishing-service` 进程注册与 `JadeEditor Brick` 宿主挂载，待本计划 `auto-jade` 侧契约与 Brick 交付后在 `auto-pub` / `auto-os` 侧跟进联合验收。
