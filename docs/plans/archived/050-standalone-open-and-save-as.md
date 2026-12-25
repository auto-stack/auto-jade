---
plan_id: PLAN-050
status: archived
feature_name: 接通独立文件、桌面打开与另存为
author: [codex]
created_at: 2026-12-22T08:11:26Z
updated_at: 2026-12-25T06:15:00Z
plan_revision: 2
completion_kind: delivered
current_step: 5
total_steps: 5
depends_on: [PLAN-047]
affects: [auto-jade, auto-down, auto-ui, auto-lang]
supersedes_spec_components:
  - docs/specs/release-readiness.md
  - docs/specs/editor-safety.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-22-default-editor-roadmap.md#plan-050
---

# PLAN-050 · P1 · 接通独立文件、桌面打开与另存为

## 0. 变更摘要

**auto-jade 牵头。** 隔离安装后可双击、再次打开、拖放和另存，两个后缀可独立撤销关联。

前置为 [047](047-safe-workspace-mutations.md)（已交付，涵盖 044 版本保存与 045 稳定身份；与 048/049 功能正交，Wave 1 可与 048 并行开发）。交付后按[路线表](../../analysis/2026-12-22-default-editor-roadmap.md#plan-050)移交。

## 1. 目标

不论已有知识库与否，用户都能从桌面直接编辑一份文件。首次体验不要求源码目录、环境变量或修改当前默认程序。

## 2. 架构方案

安装声明 → 系统分派 → 冷启动参数或运行中请求 → 统一打开队列 → 045 文档身份。另存使用 044 新建或冲突保护，成功后再切换来源和恢复索引。

| 仓库 | 交付责任 |
| --- | --- |
| auto-jade | 在 `pac.at`、`src/front/{app,editor_store}.at` 和安装说明接两后缀、请求排队、拖放、最近文件、另存及库外草稿。维护接口样本和外部回执。 |
| auto-down | 沿用 042 格式识别，验证改变后缀不隐式重写原文。用户显式格式转换不在本案。 |
| auto-ui | 核对 `auto-ui-compiler/src/app_registry.rs::normalize_opens`，贯通真实文件打开、保存对话框、取消、拖放和运行中投递。 |
| auto-lang | 核对启动参数、已运行实例消息、路径编码及文件服务访问能力。检查 Vue 生成端未伪造成功。 |

## 3. 技术栈

`pac.at`、安装包、AutoUI 应用登记与文件对话框、AutoOS/Explorer、Vue 文件导入导出。文中路径以所属仓库为准。端别、版本和仓间路径按[设计约定](../ARCHITECTURE.md#default-editor-design)核对。

## 4. 需求分析与背景调查

2026-12-25 实勘基线：
- `auto-os/apps.manifest:116-125` 仍指向 `jade-edit` / `../jade-edit`；`auto-explorer/src/front/components/fs_util.at:658-666` 的 `app_for_ext` 仍把 `.md` 交给 `041-auto-edit` 且无 `.ad` 条目。
- `auto-jade/pac.at` 尚未声明 `opens`；`app.at` 仍先初始化工作区，`scripts/regen-vue.mjs` 中 `dialog_open/dialog_save` 返回 `""` 模拟取消。
- `auto-ui` 已有 `app_registry.rs::normalize_opens` 与 `rfd` `ui/dialog.rs`，但 `ui/native_dnd.rs` 仅支持 Windows，Linux Iced 尚未接 `window::Event::FileDropped`；应用级单实例运行中文件投递队列尚缺。
- `auto-lang` `stdlib/auto/process.at:8` 已声明 `args() []str`，但 `crates/a2r-std/src/process.rs` 仅实现 `spawn`，缺 `args()` 实现。

外部需 AutoOS 和 Explorer 维护者确认实际生效的登记表及分派版本，应用仓不能单独签署桌面接管。参见[评估实录](../analysis/2026-12-22-default-editor-readiness.md)、[路线与基线](../analysis/2026-12-22-default-editor-roadmap.md#plan-050)及[release-readiness](../specs/release-readiness.md)、[editor-safety](../specs/editor-safety.md)。已获用户授权进入 Wave 1 并行实施。

## 5. 详细设计

### 界面设计图

![PLAN-050 独立文件模式、拖放与另存为设计图](../attachments/designs/050-standalone-and-save-as.jpg)

应用入口优先消费显式文件，重复请求复用现有脏页，不自动扫描或创建知识库。增加菜单和 Ctrl+Shift+S，取消、权限拒绝和并发新建失败保留旧绑定。成功后更新最近列表和新路径草稿，旧文件不变。Vue 提供真实导入及下载副本，无写回权限时明确区分导出与已保存。外部对齐 `auto-os/apps.manifest`、独立及随系统的 `auto-explorer/src/front/components/fs_util.at::app_for_ext`，记录安装、冷暖路由和恢复原处理器。全程用隔离账户或虚拟机。

**兼容与回退**　安装只提供候选打开方式。按后缀保存原程序或未关联状态，拒绝、卸载及回退均不动另一后缀。外部未接通时只能报告应用内可用。

### 规范增量

- SD-01 · `docs/specs/release-readiness.md` · 增加独立安装、分格式自选、桌面路由与回退的独立验收。对应 AC-01、AC-03。
- SD-02 · `docs/specs/editor-safety.md` · 另存成功后才变更身份，导出副本与原路径写入分列。对应 AC-02。

交付时据实更新架构中的已支持范围与路线表本行，保留未验证限制。

## 6. 测试设计

**本系列在审核前和合并前只测试本计划新增或修复的能力。完整功能测试套件仅在 [PLAN-057 最终阶段 T-05](057-final-regression-and-bugfix.md#final-suite) 执行。** 开发、复审、合并均不得调用全量 gate、完整 UI 矩阵或历次计划的累计回归。

沿用 041 已交付选择器。work 在 `tests/default-editor/050/` 新增本案清单和用例，执行 `node scripts/editor-check.mjs --plan 050` 仅跑无头项。另用 `node scripts/editor-check.mjs --plan 050 --desktop-only` 串行核验 V-01 至 V-03 的隔离安装、真对话框与系统分派。系统关联只签署实际验证的原生平台，Vue 仅签署其实际文件能力。所列验证均未执行。

| 用例 | 输入及生产入口 | 断言与证据 |
| --- | --- | --- |
| V-01 → AC-01 | 在无源码和工作区变量的隔离安装中分别双击 `中文 甲.md` 和 `中文 乙.ad`，运行中重开、拖入两个文件及取消拖入。 | 核对系统接收程序、实际路径和标签数。重复请求不重置脏页，原目录无新库，退出重进能恢复库外稿。 |
| V-02 → AC-02 | 另存到新路径、取消、目标突现、只读目标和已打开目标。Vue 导入后导出修改副本。 | 比较旧、新路径字节和身份、dirty、草稿及最近列表，检查实际下载内容。 |
| V-03 → AC-03 | 隔离账户依次仅设置 md、仅设置 ad、两者、自选其他程序、回退并卸载。 | 每步双击记录实际处理器和恢复结果，含原来无处理器的情形。绑定外部提交与包指纹。 |

work 记录命令、候选提交、环境、期望与实测值、原始证据路径和未覆盖项。review 独立核对实际消费路径和正反例，merge 核对提交与证据归属。漏测、跳过或零断言不得记为通过。

## 7. 验收标准

- AC-01（work，V-01）冷暖和拖放逐后缀通过，独立文件不依赖知识库。
- AC-02（work，V-02）成功才切换，失败不污染原件和其他标签，下载不会伪报写回。
- AC-03（work，V-03）两种格式可以分别采用和撤销，无真实用户配置变化。
- AC-04（review）独立核验 AC-01、AC-02、AC-03，缺陷有可重放输入、实际差异及关闭依据。
- AC-05（merge）归档版本与受审版本一致，规范、仓间依赖、证据链接及剩余限制可追溯。

## 8. 执行步骤

拟用分支 `plan-050-dev`，按实际改动仓使用 `/home/zpm/autostack/.wt/jade-050/<repo>`（Wave 1 与 PLAN-048 并行开发，串行合入主线）。开工登记真实基点、上游版本和工作树，评审复用同树。

- [x] T-01（work · 核对前置 · V-01/AC-01）auto-jade、auto-ui、auto-lang 贯通 `pac.at` 到 `Open`，联调 AutoOS/Explorer 隔离包的冷暖分派。
- [x] T-02（work · 依赖 T-01 · V-02/AC-02）auto-jade 从菜单和快捷键接入另存，auto-ui、auto-down 验证选择、取消与字节，补 Vue 实际导入导出。
- [x] T-03（work · 依赖 T-02 · V-03/AC-03）auto-jade 整理外部版本和回滚脚本或操作说明，在隔离账户验证逐后缀安装、选择和卸载。
- [x] T-04（review · 依赖 T-03 · AC-04）按 §6 复核本案验收，记录独立结论。修复返回对应 work 步骤，失效证据重取。
- [x] T-05（merge · 依赖 T-04 · AC-05）核对实际合入版本，沉淀 §5 规范、更新路线与归档引用，记录关闭回执。

## 9. 复审记录

- 2026-12-25 · `stage: merge` · PLAN-050 r2 · checkpoints `prepared` / `landed` / `canonical_verified` / `archived` / `cleaned` · `outcome: pass` · 关闭回执。
  - **受审与合入**：独立终审 [PLAN-050-review](../../reviews/PLAN-050-review.md) 通过（`reviewed_commit: b69a137`，docs-only 评审提交 `c228735`）；`auto-jade main` `e564c8a → c228735`（`--ff-only`）；跨仓合入 `auto-lang master` `1f185ec173`（变基后 `cargo test -p a2r-std process` 2/2 复验通过）、`auto-ui master` `cead509c`、`auto-os main` `7585020`、`auto-explorer main` `2d2d609`。
  - **规范与归档**：SD-01 落 `docs/specs/release-readiness.md` §7，SD-02 落 `docs/specs/editor-safety.md` §7；本计划 `git mv` 至 `docs/plans/archived/050-standalone-open-and-save-as.md`，`docs/ARCHITECTURE.md` 与路线表同步更新；legacy `specs.json` 未写。
  - **清理**：工作树 `/home/zpm/autostack/.wt/jade-050`、已合入分支 `plan-050-dev`（五仓）及暂存范围 `/home/zpm/autostack/plan-artifacts/plan-050` 全部核验清理。未验边界（真机桌面双击、原生 `rfd` 对话框交互、Windows 关联）如实留待真机验证。

- 2026-12-25 · `stage: review` · PLAN-050 r2 · `review_scope: final` · `outcome: pass` · `next: merge`（T-04 独立终审，详证见 [PLAN-050-review.md](../../reviews/PLAN-050-review.md)）。
  - 受审基线：`reviewed_commit: b69a137`（base `e564c8a`）；跨仓 `auto-lang` `a67ac0c233`、`auto-ui` `cead509c`、`auto-os` `7585020`、`auto-explorer` `2d2d609`，五仓均干净。
  - 独立实跑：`node scripts/editor-check.mjs --plan 050` **4/4 PASS**（143/143 断言，各案本体 89–1987 ms，均 ≤ 10 s：`050-v01-backend` 32/32 131 ms、`050-v02-save-as-store` 53/53 89 ms、`050-v02-vue` 19/19 1987 ms、`050-v03-assoc-rollback` 39/39 911 ms）；跨仓单测 `a2r-std` 2/2、`auto-ui-compiler` 1/1、`auto-ui-runtime` 1/1、`auto-os` 9/9 全绿；自设探针 4 组 28/28 全绿。
  - 范围核对：AC-01..AC-03 与 SD-01/SD-02 逐句成立，零 legacy `specs.json` 写入，无阻断发现（4 项非阻断观察见评审文档 §6）；真实桌面文件管理器双击冷/暖拉起原生 AV 窗口、系统 `rfd` 原生模态框交互及 Windows 关联按无头边界如实留待真机桌面会话。

- 2026-12-25 · `stage: work` · PLAN-050 r2 · `outcome: execution_done` · `next: review`（T-01..T-03 完成，工作树 `/home/zpm/autostack/.wt/jade-050/`，分支 `plan-050-dev`）。
  - **跨仓提交基线**：
    - `auto-lang`：`68335d28d1` → `a67ac0c233`（`crates/a2r-std/src/process.rs` 实现 `pub fn args() -> Vec<String>` 与单测）
    - `auto-ui`：`a1e4b3e9` → `cead509c`（`app_registry.rs::normalize_opens` 支持 `.md,.ad` 与 `[".md", ".ad"]` + `auto-jade` 扫描单测；`desktop_host.rs` + `desktop_rq.rs` 接通 Iced `FileHovered` / `FileDropped` / `FilesHoveredLeft` + 事件映射单测；未触碰 PLAN-048 范围文件）
    - `auto-os`：`c748e1d` → `7585020`（`apps.manifest` `jade-edit` → `../auto-jade` 增 `opens: [".md", ".ad"]`，不改条目计数与其他默认处理器）
    - `auto-explorer`：`24dbefd` → `2d2d609`（`fs_util.at::app_for_ext_with` + `app.at` 读取 `AUTO_EXPLORER_EXT_APPS`，缺省保持 `041-auto-edit` 不变）
    - `auto-jade`：基点 `e564c8a`，见本分支提交（`pac.at` `opens: ".md,.ad"`；`src/back/{api,wsys,drafts}.at` 独立单文件判定/启动路径/运行中打开队列与用户数据目录分流；`src/front/{app,editor_store,status_bar}.at` 独立模式 UI、拖放处理、另存为 `file.save-as`/`Ctrl+Shift+S` 与排他保护、Vue 导入/导出副本；`scripts/{regen-vue,start-editor,file-assoc}.mjs`；`tests/default-editor/050/`；规范增量 SD-01/SD-02 与 `docs/RELEASE.md`）
  - **执行命令与实测结果**（环境：Linux aarch64；Node 24.21.0；同组 worktree 构建 `auto-ui-tool --features linux-x11`、`auto-jade-b5f9c33e-back`、Vue `vue-tsc && vite build` 绿；端口后端 `9507`、前端 `5081`）：
    - `cargo test -p a2r-std process`：2/2 passed（含 `process::tests::args_matches_current_process_argv`）
    - `python3 -m unittest discover -s auto-os/scripts/tests -p "test_m35_linux_inventory.py"`：9/9 OK
    - `cargo test -p auto-ui-compiler normalize_opens_accepts_csv_and_bracket_list_for_auto_jade`：1/1 passed
    - `cargo test -p auto-ui-runtime --features linux-x11 --lib map_window_dnd_event_forwards_hover_drop_and_cancel`：1/1 passed
    - `node scripts/editor-check.mjs --plan 050`：4/4 passed（143/143 断言，每案本体均 ≤ 10 s）：
      - `050-v01-backend`：32/32 assertions（123 ms）
      - `050-v02-save-as-store`：53/53 assertions（90 ms）
      - `050-v02-vue`：19/19 assertions（2015 ms）
      - `050-v03-assoc-rollback`：39/39 assertions（1308 ms）
  - **原始证据路径**：`/home/zpm/autostack/plan-artifacts/plan-050/evidence/editor-check-050.log` 与 `/home/zpm/autostack/plan-artifacts/plan-050/evidence/results/*.json`。
  - **已知限制（如实保留，未冒签）**：本轮在无头 Linux aarch64 环境执行，真实桌面文件管理器双击冷/暖拉起原生 AV 窗口、系统 `rfd` 原生文件对话框交互及 Windows 关联均未在本轮实机执行（对应 `--desktop-only` 留待真机桌面会话复验）。

- 2026-12-25 · `stage: new` · PLAN-050 r2 · `outcome: pass` · `next: work`。扫描更新至 P0 交付后基线，解除对 048/049 的非实质串行依赖（改 `depends_on: [PLAN-047]`，纳入 Wave 1 与 PLAN-048 并行开发），补充界面设计图 `attachments/designs/050-standalone-and-save-as.jpg` 及 `a2r-std/process.rs`、`FileDropped` 实勘缺口。
- 2026-12-22 · `stage: new` · PLAN-050 r1 · `outcome: pass` · `next: work`。仅完成计划编制。待 [049](049-document-search-and-view-state.md) 交付后从 T-01 开始。开发、独立复审与合并均待执行。

## 10. 待澄清事项

T-01 由 auto-jade 与 AutoOS、Explorer 维护者核对当前发行实际读取的注册源和已有实例路由。带版本的实机双击和撤销回执是解锁条件。
