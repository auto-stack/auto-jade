---
plan_id: PLAN-054
status: drafting
feature_name: 支持相对图片预览、粘贴与附件管理
author: [codex]
created_at: 2026-12-22T08:13:23Z
updated_at: 2026-12-25T05:35:00Z
plan_revision: 2
current_step: 0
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

前置为 [047](archived/047-safe-workspace-mutations.md) 与 [050](archived/050-standalone-open-and-save-as.md) 的交付回执（承接 047 移动预览与 050 另存基准目录变更，Wave 3 可与 053、051 并行开发）。交付后按[路线表](../analysis/2026-12-22-default-editor-roadmap.md#plan-054)移交。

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

AutoDown 图片节点、AutoUI 媒体服务、文件对话框、二进制文件提交。文中路径以所属仓库为准。端别、版本和仓间路径按[设计约定](../ARCHITECTURE.md#default-editor-design)核对。

## 4. 需求分析与背景调查

Vue 序列化曾去掉图片标题。`auto-ui` 的 `ui/image_pipeline.rs` 是共享媒体管线入口，实际消费和文档相对路径映射仍需打通。

首批支持本地 PNG、JPEG 和普通文件链接。网络图片只显示地址，未获授权不自动获取或扩张本地访问范围。2026-12-25 实勘：`auto-down/auto/parser/markdown_parser.at:155,1914` (`imageNode`) 仍丢弃图片 `title` 且 `render-node.ts:135` 以 `alt` 代替 `title`；`auto-ui` `ui/image_pipeline.rs` 与 `stdlib/auto/image.at` 已存在，但 `autodown_render.rs` 尚未接回 `View::Image`；`clipboard_media_provider.rs` 仅支持 Windows。参见[评估实录](../analysis/2026-12-22-default-editor-readiness.md)、[路线与基线](../analysis/2026-12-22-default-editor-roadmap.md#plan-054)及[document-lifecycle](../specs/document-lifecycle.md)。已获用户授权按依赖顺序实施与交付。

## 5. 详细设计

### 界面设计图

![PLAN-054 相对图片预览、缺失占位与附件冲突插入弹窗设计图](attachments/designs/054-relative-images-and-assets.jpg)

已有相对地址以文档目录为基准，保留标题与转义。插入时显示目标目录，未命名文档先选保存位置。文件已存在时另取唯一文件名或明确复用相同内容，禁止覆盖。插入作为单笔编辑可撤销，撤销只移除引用。文件已复制但文档修订变化时提示未引用副本及位置，不能自动删除可能被其他文件使用的资源。移动或另存改变基准目录时预览相对地址变化，经确认后只调整目标片段。

**兼容与回退**　无法读取时保留源码、替代文本和可定位的原因。用户取消零写，旧附件保持原位。

### 规范增量

- SD-01 · `docs/specs/document-lifecycle.md` · 新增附件落盘、相对路径迁移与失败残留说明。对应 AC-01、AC-02、AC-03。

交付时据实更新架构中的已支持范围与路线表本行，保留未验证限制。

## 6. 测试设计

**本系列在审核前和合并前只测试本计划新增或修复的能力。完整功能测试套件仅在 [PLAN-057 最终阶段 T-05](057-final-regression-and-bugfix.md#final-suite) 执行。** 开发、复审、合并均不得调用全量 gate、完整 UI 矩阵或历次计划的累计回归。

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

- [ ] T-01（work · 核对前置 · V-01/AC-01）auto-down、auto-jade、auto-ui 打通相对资源解析与图片显示，在 047 文件操作中接地址预览。
- [ ] T-02（work · 依赖 T-01 · V-02/AC-02）auto-jade、auto-ui、auto-lang 在 `assets.at` 与文件服务实现先确认文件再插入，验证同名及撤销。
- [ ] T-03（work · 依赖 T-02 · V-03/AC-03）auto-jade、auto-ui 增加占位、残留说明和会话释放，对错误资源与切页做定向验收。
- [ ] T-04（review · 依赖 T-03 · AC-04）按 §6 复核本案验收，记录独立结论。修复返回对应 work 步骤，失效证据重取。
- [ ] T-05（merge · 依赖 T-04 · AC-05）核对实际合入版本，沉淀 §5 规范、更新路线与归档引用，记录关闭回执。

## 9. 复审记录

- 2026-12-25 · `stage: new` · PLAN-054 r2 · `outcome: pass` · `next: work`。扫描更新至 P0 交付后基线，改 `depends_on: [PLAN-047, PLAN-050]`（纳入 Wave 3 与 053/051 并行开发），补充界面设计图 `attachments/designs/054-relative-images-and-assets.jpg`。
- 2026-12-22 · `stage: new` · PLAN-054 r1 · `outcome: pass` · `next: work`。仅完成计划编制。待 [053](053-outline-anchors-and-reading.md) 交付后从 T-01 开始。开发、独立复审与合并均待执行。

## 10. 待澄清事项

无待定产品决策。若实际平台能力与上述约定不符，由牵头仓记录最小复现与解锁条件，保留未验状态。
