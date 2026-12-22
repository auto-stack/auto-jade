---
plan_id: PLAN-042
status: drafting
feature_name: 定义两种格式的原文范围与保真样本
author: [codex]
created_at: 2026-12-22T08:08:22Z
updated_at: 2026-12-22T08:17:46Z
plan_revision: 1
current_step: 0
total_steps: 5
depends_on: [PLAN-041]
affects: [auto-jade, auto-down, auto-ui, auto-lang]
supersedes_spec_components:
  - docs/specs/editor-host-capabilities.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-22-default-editor-roadmap.md#plan-042
---

# PLAN-042 · P0 · 定义两种格式的原文范围与保真样本

## 0. 变更摘要

**auto-down 牵头。** Rust 与 TS 在同一份原文上定位同一段内容，无法定位时拒绝回写。

前置为 [041](archived/041-editor-runtime-and-scoped-checks.md) 的交付回执。交付后按[路线表](../analysis/2026-12-22-default-editor-roadmap.md#plan-042)移交。

## 1. 目标

让源码编辑、富文本、链接和大纲共享一套不会误伤其他字符的坐标。把“只改指定位置”变成独立于序列化器的可复用断言。

## 2. 架构方案

文件原文进入解析器，附带格式、版本和原始位置映射。返回节点及可核实的半开区间。调用者按原字节切片，规范化的渲染结果永远不能作为预期原文。

| 仓库 | 交付责任 |
| --- | --- |
| auto-jade | 把 14 页样例、本仓 `README.md`、`README.cn.md` 和定向样本制成可重放的只读副本，写明每次预期编辑所在的字节区间。 |
| auto-down | 主改 `auto/parser/{block_model,markdown_parser,ial}.at` 及生成流程，扩展行内标记、目标与原文映射，验证 Rust 和 TS 消费结果。 |
| auto-ui | 验证 `autodown_editor/core.rs` 和源码控件用真实光标选择同一原文片段，明确字符索引转换点。 |
| auto-lang | 若 Auto 转 TS/Rust 的索引或字符串运算确有分歧，提供最小生成用例并修正对应生成路径。正常时只固定工具版本。 |

## 3. 技术栈

Auto 解析源、Rust、TypeScript、Vitest、二进制夹具。文中路径以所属仓库为准。端别、版本和仓间路径按[设计约定](../ARCHITECTURE.md#default-editor-design)核对。

## 4. 需求分析与背景调查

`auto/parser/block_model.at` 已有 `SourceRange`，`src/parser/source-ranges.ts` 的 `locateBlockRows` 处理块行。块行号不足以定位同一行的两个同名链接。已有序列化测试允许样式归一化。

auto-down 088 只归因出版模板耗时。这里限定 `autodown/packages/engine` 解析与源位置。参见[评估实录](../analysis/2026-12-22-default-editor-readiness.md)、[路线与基线](../analysis/2026-12-22-default-editor-roadmap.md#plan-042)及[editor-host-capabilities](../specs/editor-host-capabilities.md)。本轮授权为制定计划，未变更实现、关联或发行状态。

## 5. 详细设计

以完整 UTF-8 文件首字节为 0，BOM 计入偏移但不可落入编辑区，换行按实存宽度计。解析若剥离 YAML、转换 CRLF 或移除表格属性行，保留反向映射。分别标记 Markdown 链接、AutoDown 双链、代码、转义、未知段。跨端输入带版本。越界、切断码点、重叠或失效范围拒绝整批补丁。除 16 份基线外至少固化 15 个定向输入，含空串、中文和 emoji、混合换行、尾空行、表格、缩进与围栏代码、图片标题、转义和未知扩展。夹具固定 auto-jade@db45539 的两份 README 和 14 页完整文件，保留 YAML。另保留评估时 13 份去头正文的对照口径，二者分别报告。Rust 在 `rust/tests/parse_parity.rs` 同层增加本案命名用例，TS 在 `src/parser/__tests__/` 增加对应文件，只跑新增样本。

**兼容与回退**　保持既有解析、导出及排版 API。新位置缺失时可照常读，调用者须切到源码。生成文件随源重新产出，禁止仅修补一端产物。

### 规范增量

- SD-01 · `docs/specs/editor-host-capabilities.md` · 补足原文位置、版本、不可定位状态与宿主消费约束。对应 AC-01、AC-02、AC-03。

交付时据实更新架构中的已支持范围与路线表本行，保留未验证限制。

## 6. 测试设计

**本系列在审核前和合并前只测试本计划新增或修复的能力。完整功能测试套件仅在 [PLAN-057 最终阶段 T-05](057-final-regression-and-bugfix.md#final-suite) 执行。** 开发、复审、合并均不得调用全量 gate、完整 UI 矩阵或历次计划的累计回归。

沿用 041 拟建选择器。work 在 `tests/default-editor/042/` 新增本案清单和用例，执行 `node scripts/editor-check.mjs --plan 042` 仅跑无头项。本案用无头浏览器或离屏控件完成，无需占用用户桌面。原生和 Vue 分别验证实际消费路径，相同后端与配置共享一次结果。所列验证均未执行。

| 用例 | 输入及生产入口 | 断言与证据 |
| --- | --- | --- |
| V-01 → AC-01 | 将 `docs/releases/v0.1.0-rc/sample-workspace/wiki/` 与固定 README、定向文件交给双端解析入口。 | 逐项对照手写期望切片与偏移，比较每端输出。空文合法且允许在起点插入。 |
| V-02 → AC-02 | 在 BOM、YAML、CRLF、中文、emoji 后放两个同名链接，另放行内代码、围栏和转义例。 | 只选中第二个真实目标，替换再逆转恢复全文件。代码和转义不产生可改写链接。 |
| V-03 → AC-03 | 提交旧修订、越界、切进 emoji 的偏移和重叠补丁，混入一个合法编辑。 | 两端均报告原因，文件和修订不变。单独合法编辑只改指定范围。 |

work 记录命令、候选提交、环境、期望与实测值、原始证据路径和未覆盖项。review 独立核对实际消费路径和正反例，merge 核对提交与证据归属。漏测、跳过或零断言不得记为通过。

## 7. 验收标准

- AC-01（work，V-01）样本有版本和独立预期，双端可编辑片段与原文逐字节一致。
- AC-02（work，V-02）原文到视图再返回无偏移，语法排除域有效。
- AC-03（work，V-03）不可信范围不会部分生效，未知语法可原样留存。
- AC-04（review）独立核验 AC-01、AC-02、AC-03，缺陷有可重放输入、实际差异及关闭依据。
- AC-05（merge）归档版本与受审版本一致，规范、仓间依赖、证据链接及剩余限制可追溯。

## 8. 执行步骤

拟用分支 `codex/jade-042-source-ranges-and-fixtures`，按实际改动仓使用 `/home/zpm/.codex/worktrees/jade-042/<repo>`。开工登记真实基点、上游版本和工作树，评审复用同树。

- [ ] T-01（work · 核对前置 · V-01/AC-01）auto-jade、auto-down 在 `tests/default-editor/042/` 固化独立预期和原始输入，登记哈希及期望表。
- [ ] T-02（work · 依赖 T-01 · V-02/AC-02）auto-down 从 `auto/parser` 生成两端结果，auto-ui 对接坐标转换，分歧由 auto-lang 以最小输入定位。
- [ ] T-03（work · 依赖 T-02 · V-03/AC-03）auto-down、auto-jade 在范围应用入口加入拒绝及反向还原断言，记录两端实际切片。
- [ ] T-04（review · 依赖 T-03 · AC-04）按 §6 复核本案验收，记录独立结论。修复返回对应 work 步骤，失效证据重取。
- [ ] T-05（merge · 依赖 T-04 · AC-05）核对实际合入版本，沉淀 §5 规范、更新路线与归档引用，记录关闭回执。

## 9. 复审记录

- 2026-12-22 · `stage: new` · PLAN-042 r1 · `outcome: pass` · `next: work`。仅完成计划编制。待 [041](archived/041-editor-runtime-and-scoped-checks.md) 交付后从 T-01 开始。开发、独立复审与合并均待执行。

## 10. 待澄清事项

无待定产品决策。若实际平台能力与上述约定不符，由牵头仓记录最小复现与解锁条件，保留未验状态。
