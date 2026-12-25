---
plan_id: PLAN-054
status: archived
completion_kind: delivered
feature_name: 支持相对图片预览、粘贴与附件管理
author: [codex]
created_at: 2026-12-22T08:13:23Z
updated_at: 2026-12-25T15:20:00Z
plan_revision: 2
current_step: 5
total_steps: 5
depends_on: [PLAN-047, PLAN-050]
affects: [auto-jade, auto-down, auto-ui, auto-lang]
supersedes_spec_components:
  - docs/specs/document-lifecycle.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-22-default-editor-roadmap.md#plan-054
---

# PLAN-054 · P2 · 支持相对图片预览、粘贴与附件管理

## 0. 变更摘要

**auto-jade、auto-ui 牵头。** 相对图片可预览，插入附件不覆盖同名资源，失败不留下无效链接。

前置为 [047](047-safe-workspace-mutations.md) 与 [050](050-standalone-open-and-save-as.md) 的交付回执（承接 047 移动预览与 050 另存基准目录变更，Wave 3 可与 053、051 并行开发）。交付后按[路线表](../../analysis/2026-12-22-default-editor-roadmap.md#plan-054)移交。

## 1. 目标

在已有 Markdown 项目和 AutoDown 库里查看、粘贴、拖入图片，保存后能从文件自身所在目录重新找到资源。

## 2. 架构方案

应用按来源文件解析本地地址，文件服务核验访问范围和内容，渲染只持有资源引用。新附件先落盘确认，再对匹配的编辑修订插入一条相对引用。

| 仓库 | 交付责任 |
| --- | --- |
| auto-jade | 在 `src/back/api.at` 和拟增 `src/back/assets.at` 管理源目录、附件目标、冲突与结果，在 `app.at` 集成插入和缺失提示。 |
| auto-down | 提供图片、替代文本、标题、转义和地址范围，在 Markdown 与 AutoDown 渲染中保留原文。 |
| auto-ui | 接入 `ui/image_pipeline.rs`、真实拖放、图片剪贴板、文件选择和资源会话释放，显示加载、失败与替代文本。 |
| auto-lang | 复用 044 和文件会话，核对二进制完整读取、路径解析和排他创建。缺口仅在真实服务路径补齐。 |

## 3. 技术栈

AutoDown 图片节点、AutoUI 媒体服务、文件对话框、二进制文件提交。文中路径以所属仓库为准。端别、版本和仓间路径按[设计约定](../../ARCHITECTURE.md#default-editor-design)核对。

## 4. 需求分析与背景调查

Vue 序列化曾去掉图片标题。`auto-ui` 的 `ui/image_pipeline.rs` 是共享媒体管线入口，实际消费和文档相对路径映射仍需打通。

首批支持本地 PNG、JPEG 和普通文件链接。网络图片只显示地址，未获授权不自动获取或扩张本地访问范围。2026-12-25 实勘：`auto-down/auto/parser/markdown_parser.at:155,1914` (`imageNode`) 仍丢弃图片 `title` 且 `render-node.ts:135` 以 `alt` 代替 `title`；`auto-ui` `ui/image_pipeline.rs` 与 `stdlib/auto/image.at` 已存在，但 `autodown_render.rs` 尚未接回 `View::Image`；`clipboard_media_provider.rs` 仅支持 Windows。参见[评估实录](../../analysis/2026-12-22-default-editor-readiness.md)、[路线与基线](../../analysis/2026-12-22-default-editor-roadmap.md#plan-054)及[document-lifecycle](../../specs/document-lifecycle.md)。已获用户授权按依赖顺序实施与交付。

## 5. 详细设计

### 界面设计图

![PLAN-054 相对图片预览、缺失占位与附件冲突插入弹窗设计图](../attachments/designs/054-relative-images-and-assets.jpg)

已有相对地址以文档目录为基准，保留标题与转义。插入时显示目标目录，未命名文档先选保存位置。文件已存在时另取唯一文件名或明确复用相同内容，禁止覆盖。插入作为单笔编辑可撤销，撤销只移除引用。文件已复制但文档修订变化时提示未引用副本及位置，不能自动删除可能被其他文件使用的资源。移动或另存改变基准目录时预览相对地址变化，经确认后只调整目标片段。

**兼容与回退**　无法读取时保留源码、替代文本和可定位的原因。用户取消零写，旧附件保持原位。

### 规范增量

- SD-01 · `docs/specs/document-lifecycle.md` · 新增附件落盘、相对路径迁移与失败残留说明。对应 AC-01、AC-02、AC-03。

交付时据实更新架构中的已支持范围与路线表本行，保留未验证限制。

## 6. 测试设计

**本系列在审核前和合并前只测试本计划新增或修复的能力。完整功能测试套件仅在 [PLAN-057 最终阶段 T-05](../057-final-regression-and-bugfix.md#final-suite) 执行。** 开发、复审、合并均不得调用全量 gate、完整 UI 矩阵或历次计划的累计回归。

沿用 041 已交付选择器。work 在 `tests/default-editor/054/` 新增本案清单和用例，执行 `node scripts/editor-check.mjs --plan 054` 仅跑无头项。另用 `node scripts/editor-check.mjs --plan 054 --desktop-only` 串行核验 V-01、V-02 的原生图片、剪贴板及拖放。原生和 Vue 分别验证实际消费路径，相同后端与配置共享一次结果。所列验证均未执行。

| 用例 | 输入及生产入口 | 断言与证据 |
| --- | --- | --- |
| V-01 → AC-01 | 不同目录放同名不同像素的图片，打开含中文、空格、括号、标题的相对引用，移动或另存后重开。 | 比较实际呈现的图片标识和原文件内容，核对相对地址、标题与未编辑区间。 |
| V-02 → AC-02 | 从剪贴板和拖放插入图片，再选普通附件，制造同名文件和共享引用，撤销插入。 | 核对目标字节、插入位置、相对路径，原同名文件和其他引用都不丢。 |
| V-03 → AC-03 | 取消选择、无权限、损坏图片、复制失败、复制中切页、关闭窗口及远程地址。 | 核对实际写入和读取范围、失败提示、遗留记录、已释放资源和网络请求数。 |

work 记录命令、候选提交、环境、期望与实测值、原始证据路径和未覆盖项。review 独立核对实际消费路径和正反例，merge 核对提交与证据归属。漏测、跳过或零断言不得记为通过。

## 7. 验收标准

- AC-01（work，V-01）两端显示正确目标，路径变化有预览可取消。
- AC-02（work，V-02）一项插入一笔编辑，新附件不覆盖旧文件。
- AC-03（work，V-03）不会错误插入或跨页写入，拒绝路径可恢复，不自动联网。
- AC-04（review）独立核验 AC-01、AC-02、AC-03，缺陷有可重放输入、实际差异及关闭依据。
- AC-05（merge）归档版本与受审版本一致，规范、仓间依赖、证据链接及剩余限制可追溯。

## 8. 执行步骤

拟用分支 `plan-054-dev`，按实际改动仓使用 `/home/zpm/autostack/.wt/jade-054/<repo>`（Wave 3 与 PLAN-053、PLAN-051 并行开发）。开工登记真实基点、上游版本和工作树，评审复用同树。

- [x] T-01（work · 核对前置 · V-01/AC-01）auto-down、auto-jade、auto-ui 打通相对资源解析与图片显示，在 047 文件操作中接地址预览。
- [x] T-02（work · 依赖 T-01 · V-02/AC-02）auto-jade、auto-ui、auto-lang 在 `assets.at` 与文件服务实现先确认文件再插入，验证同名及撤销。
- [x] T-03（work · 依赖 T-02 · V-03/AC-03）auto-jade、auto-ui 增加占位、残留说明和会话释放，对错误资源与切页做定向验收。
- [x] T-04（review · 依赖 T-03 · AC-04）按 §6 复核本案验收，记录独立结论。修复返回对应 work 步骤，失效证据重取。
- [x] T-05（merge · 依赖 T-04 · AC-05）核对实际合入版本，沉淀 §5 规范、更新路线与归档引用，记录关闭回执。

## 9. 复审记录

- 2026-12-25 · `stage: merge` · PLAN-054 r2 · `outcome: delivered` · `status: archived` · `current_step: 5` · `total_steps: 5`。已按最新主线完成四仓 rebase 与合并前复验（`a2r-std plan054_` 1/1、`auto-ui-runtime plan054_` 4/4、`@autodown/engine` 重建、`node scripts/editor-check.mjs --plan 054` 3/3 全绿，125/125 断言，wallMs 1484/207/2042 ms，同步对齐 PLAN-052 预览按钮文案）并 fast-forward 合入四仓默认分支：`auto-lang master` `a92e319cce`、`auto-down master` `ff836c2`、`auto-ui master` `b0b24d5c`、`auto-jade main` `d8eeee0`；规范增量 SD-01（`docs/specs/document-lifecycle.md` §7）、`docs/ARCHITECTURE.md` 与路线表已同步更新；计划归档至 `docs/plans/archived/054-relative-assets-and-images.md`，`.wt/jade-054` 与临时构建产物已清理。评审报告见 [PLAN-054-review.md](../../reviews/PLAN-054-review.md)。
- 2026-12-25 · `stage: review` · PLAN-054 r2 · `review_scope: final` · `outcome: pass` · `status: reviewed` · `current_step: 4` · `next: merge`（T-05）。独立终审受审提交 `reviewed_commit: a9ee7f1`（跨仓 `auto-lang` `8109129de5`、`auto-down` `cbfd093`、`auto-ui` `320597c4`）：亲跑 `a2r-std` `plan054_` 1/1、`auto-ui-runtime` `plan054_` 4/4、`node scripts/editor-check.mjs --plan 054` 3/3（125/125 断言，wallMs 1593/204/2053 ms 均 ≤10 s）及 6 组独立边界探针 31/31 全绿；核验 `v02-insert-conflict-dialog.png` 与 SD-01（`docs/specs/document-lifecycle.md` §7）一致、零写入 legacy `specs.json`；保留 `--desktop-only` 真机剪贴板/OS 拖放限制。详见正式评审报告 [PLAN-054-review.md](../../reviews/PLAN-054-review.md)。
- 2026-12-25 · `stage: work` · PLAN-054 r2 · `outcome: execution_done` · `current_step: 3` · `next: review`（T-04）。
  - **工作树与分支**：`/home/zpm/autostack/.wt/jade-054/<repo>`，分支 `plan-054-dev`。
  - **跨仓基点与候选提交**：
    - `auto-lang`：`261030ba6a` → `8109129de5`（`crates/a2r-std/src/fs.rs` 新增 `read_file_b64`、`b64_inspect`、`write_b64_exclusive`（OS 级 `create_new(true)` / `O_EXCL` + `sync_all` + 读回 SHA-256 核验 + PNG/JPEG 结构校验与 `plan054_` 单测）、`crates/auto-host-runtime/src/a2r_std.rs` 重导出、`stdlib/auto/fs.at` 声明）
    - `auto-down`：`3e3cfd2` → `cbfd093`（`auto/parser/markdown_parser.at` 修复 `imageNode` 保留 `title` 及 `scanLink` 尖括号/平衡括号/转义、`auto/parser/source_map.at` 增强图片地址区间、同步更新 `src/parser/markdown-parser.ts` / `source-map.ts` 与 `rust/src/markdown_parser.rs` / `source_map.rs`、`src/render/render-node.ts` 修复 `title` 错用 `alt` 并新增 `ImageAssetPolicy` / `ImageNodeView`（相对路径解析、缺失/损坏占位、远程 URL 零联网占位）与 `image-relative-assets.test.ts`，重建 `@autodown/engine` dist 并通过 `assert-parser-pure` / `assert-dist-fresh`）
    - `auto-ui`：`2e7ba2de` → `320597c4`（`crates/auto-ui-runtime/src/ui/autodown_render.rs` 新增 `ImageRenderContext`、`resolve_relative_asset`、`open_document_image_session`、`release_document_image_session`、`render_document_with_assets`，行内 `Mark::Image` 接入 `View::Image` + `image_pipeline` 并在远程/缺失/越界/损坏态渲染保留 `alt`/路径/原因的占位卡片，补齐 4 组 `plan054_` Rust 单测）
    - `auto-jade`：`1c425d9` → `plan-054-dev` HEAD（新增 `src/back/assets.at`，更新 `src/back/api.at`、`src/back/ranges.at`、`src/back/lifecycle.at`、`src/front/editor_store.at`、`src/front/app.at`、`src/front/status_bar.at`、`scripts/regen-vue.mjs`、`docs/specs/document-lifecycle.md`（SD-01）、`tests/default-editor/054/`）
  - **实跑命令与实测结果**（Node v24.24.0，后端端口 `9547`，前端端口 `5481`）：
    - `cargo test -p a2r-std -- plan054_`：**1/1 passed**
    - `cargo test -p auto-ui-runtime --features autodown --lib -- plan054_`：**4/4 passed**
    - `pnpm test` (`@autodown/engine` `image-relative-assets` + `markdown-parity` + `render` + `serializer-roundtrip` + `source-map-042`)：**5/5 files, 262/262 passed**；`pnpm build` 通过（`assert-parser-pure ok`、`assert-no-tiptap ok`、`assert-editor-gen ok`、`dist-stamp` 刷新）
    - `PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_JADE_054_PORT=9547 AUTO_JADE_054_FRONT_PORT=5481 node scripts/editor-check.mjs --plan 054`：**3/3 cases PASS，125/125 assertions passed**（全部 `wallMs <= 10000`）：
      - `054-v01-native-engine`：**14/14**（期望 >=12），`1499 ms`
      - `054-v01-assets-backend`：**73/73**（期望 >=42），`202 ms`
      - `054-v02-v03-vue-assets`：**38/38**（期望 >=35），`1990 ms`（含外部网络请求数 `externalRequests === 0` 实测）
  - **原始证据路径**：
    - `/home/zpm/autostack/plan-artifacts/plan-054/054-v01-native-engine.json`
    - `/home/zpm/autostack/plan-artifacts/plan-054/054-v01-assets-backend.json`
    - `/home/zpm/autostack/plan-artifacts/plan-054/054-v02-v03-vue-assets.json`
    - `/home/zpm/autostack/plan-artifacts/plan-054/v02-insert-conflict-dialog.png`
  - **未覆盖 / 平台限制**：真机桌面会话下的系统剪贴板图片位图（`clipboard_media_provider.rs` 当前仅实现 Windows）与原生 OS 文件管理器拖放图片未在本无头环境中执行 `--desktop-only`，留待真机桌面会话核验。
- 2026-12-25 · `stage: new` · PLAN-054 r2 · `outcome: pass` · `next: work`。扫描更新至 P0 交付后基线，改 `depends_on: [PLAN-047, PLAN-050]`（纳入 Wave 3 与 053/051 并行开发），补充界面设计图 `attachments/designs/054-relative-images-and-assets.jpg`。
- 2026-12-22 · `stage: new` · PLAN-054 r1 · `outcome: pass` · `next: work`。仅完成计划编制。待 [053](../053-outline-anchors-and-reading.md) 交付后从 T-01 开始。开发、独立复审与合并均待执行。

## 10. 待澄清事项

无待定产品决策。若实际平台能力与上述约定不符，由牵头仓记录最小复现与解锁条件，保留未验状态。
