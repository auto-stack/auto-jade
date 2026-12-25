---
plan_id: PLAN-057
status: archived
completion_kind: delivered
feature_name: 集中收尾、缺陷修复、完整回归与默认关联决策
author: [codex]
created_at: 2026-12-22T08:14:58Z
updated_at: 2026-12-25T17:18:00Z
plan_revision: 2
current_step: 7
total_steps: 7
depends_on: [PLAN-051, PLAN-052, PLAN-054, PLAN-056]
affects: [auto-jade, auto-down, auto-ui, auto-lang]
supersedes_spec_components:
  - docs/specs/release-readiness.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-22-default-editor-roadmap.md#plan-057
---

# PLAN-057 · 收尾 · 缺陷修复、完整回归与默认关联决策

## 0. 变更摘要

**auto-jade 牵头。** 一份冻结候选、一套可追溯的完整结果，以及按平台和格式分别签署的采用或暂缓建议。

前置为 048–056 全部交付回执（`depends_on: [PLAN-051, PLAN-052, PLAN-054, PLAN-056]`，Wave 5 收尾）。收尾结束后分别给出两种扩展名的建议，保留原关联。

## 1. 目标

集中使用一次最终验收窗口，找出各计划组合后才出现的问题。每个缺陷都能复现、归属、修复和复核。候选变动后必须有与最终工件匹配的完整结论。

## 2. 架构方案

先只读盘点 041–056 回执与既有能力清单，再完成定向补测、受控日用、缺陷修复及回退准备。所有完整套件在 T-05 统一调度，按同一候选指纹归档。

| 仓库 | 交付责任 |
| --- | --- |
| auto-jade | 维护总清单、候选指纹、缺陷账、用户试用、安装回退与最终决策。负责存储、草稿、工作区、集成及用户提示缺陷。 |
| auto-down | 负责语法、源位置、差异、预览、编辑器与序列化缺陷，交付双端反例、修复提交及完整引擎结果。 |
| auto-ui | 负责原生输入、窗口、IME、焦点、滚动、对话框、文件服务和性能缺陷，集中执行桌面套件，记录真机证据及占用时间。 |
| auto-lang | 负责工具链、生成、运行时及文件原语缺陷，核对候选实际加载的产物和对应组，用应用级消费结果关闭问题。 |

## 3. 技术栈

041 选择器的最终模式、原生窗口、Vue/Playwright、文件与故障夹具、系统集成和性能基准。文中路径以所属仓库为准。端别、版本和仓间路径按[设计约定](../../ARCHITECTURE.md#default-editor-design)核对。

## 4. 需求分析与背景调查

历史 `scripts/gate.mjs` 和 `tests/vm_matrix.mjs` 依赖旧 VM，`tests/ace_acceptance.py` 含 Windows 前提且直接发 Edit，历史全绿不能说明当前真键或磁盘行为。

覆盖本产品原有完整功能套件和本路线新增能力，包括参与的上游编辑器与桌面服务。外部处理器和实际平台分别签署，不把无关项目或独立发布流程并入本案。2026-12-25 实勘：`auto` CLI 位于 `/home/zpm/autostack/auto-man/target/debug/auto`，`auto-ui-tool` 位于 `/home/zpm/autostack/auto-ui/target/debug/auto-ui-tool`；T-03 要求至少 5 位真实作者连续 10 个工作日自愿试用，严禁伪造模拟试用记录（若外部人类试用尚未完成，最终报告须如实保留人工试用门禁为待外部签署）。参见[评估实录](../../analysis/2026-12-22-default-editor-readiness.md)、[路线与基线](../../analysis/2026-12-22-default-editor-roadmap.md#plan-057)及[release-readiness](../../specs/release-readiness.md)。已获用户授权按依赖顺序实施与交付。

## 5. 详细设计

> 界面说明：本计划聚焦总清单盘点、缺陷修复、候选冻结、完整回归与默认关联决策，无新增界面布局，无需配套界面设计图。

### T-01 至 T-04 · 准备与定向修复

1. 从实际检出和各计划登记表枚举旧用例、新用例、平台、预期数和责任仓。逐项注明原入口、现入口、等价断言与差异。退役 VM 用例迁到可运行的原生入口，保留原断言意图。只验证迁移新增的探针和选择器负例，禁止提前整套试跑。
2. 对已知缺陷及遗漏逐个复现。每条登记 ID、严重度、来源计划及 AC、候选、最小文件和事件顺序、预期与实测、责任仓、修复提交、永久用例、复验和残余风险。用失败前证据验证用例有效，修复后在相同路径和相关正常对照上复验。环境或探针问题单列。
3. 由至少 5 位真实作者连续使用 10 个工作日，覆盖既有 Markdown 项目和 AutoDown 库，记录版本、场景、异常及中断。使用受控副本、自愿试用，不改系统默认。收集问题后只针对问题复验。试用跨版本时列明影响，破坏原有试用结论的变更须补足对应试用证据。
4. 冻结四仓提交、外部分派版本、CLI、锁文件、安装包和哈希、测试定义、运行参数及系统环境。逐后缀核对 050 的回执、原处理器记录、恢复说明及候选对应关系。这里只做静态核对，实机演练留给 T-05。冻结前禁止发起完整回归。

<a id="final-suite"></a>

### T-05 · 唯一完整回归阶段

| 必跑范围 | 完整性依据和观察点 |
| --- | --- |
| 旧版全部产品能力 | 按 `scripts/gate.mjs`、`tests/vm_matrix.mjs` 的全部有效断言和基线、`tests/ace_acceptance.py`、`tests/probe_*.mjs`、恢复矩阵、主题、发布基准及 `e2e/*.spec.ts` 逐项对账。历史行为已正式变更的，链接取代它的规范和新断言 |
| 041–056 与本案修复 | 跑所有登记的无头及桌面项，含真实局部输入、保存重开与强杀恢复、工作区、历史、附件、布局、性能、双后缀安装和回退。隔离账户内逐一撤回和同时撤回，实机双击确认原处理器或未关联状态，另一格式与用户文件保持不变 |
| 上游完整能力 | AutoDown 引擎及 Rust/TS 对照，AutoUI 编辑控件、输入、宿主和文件服务完整功能套件，AutoLang 实际被消费的生成、运行及文件能力固定组。列明各仓真实命令和数量 |
| 同候选核对 | 逐项列出应跑、实跑、通过、失败、未跑、跳过及原因。核对加载路径、工件、平台与断言，零测试、遗漏、超时、必需项跳过均不可签为通过 |

T-01 从当前实际入口生成清单，以下命令仅供 T-05 核对。AutoJade 在重建后运行完整的 `pnpm test:e2e` 和迁移后的原生矩阵。AutoDown 在 `autodown/packages/engine` 运行 `pnpm exec vitest run` 和 `cargo test --manifest-path rust/Cargo.toml`，核对数量，拒绝以空集合通过。AutoUI 盘点 `auto-ui-runtime` 的完整功能套件与各目标系统桌面入口，按支持组合区分独立窗口、RQHost 和显示协议。AutoLang 以 `scripts/test-groups.toml` 和实际依赖核对相关固定组。旧命令已失效时必须链接迁移后的等价断言。

先无头，后专用图形会话串行。缺陷按 T-02 规则回责任仓，修复和最小复验仍属本阶段。未改候选的环境中断只续跑缺项。代码、依赖、测试定义或发布工件实质变化后生成新指纹，待修复批次稳定再对新候选完整重跑，旧结果只作历史。不得把各版的绿色片段相加。

**兼容与回退**　静默改写、覆盖、串页、丢稿、无法恢复或回退立即停止受影响试用。共享缺陷阻断两格式。其余未关闭的必要能力、证据缺口或性能未达标阻断对应范围。按平台 × 格式 × 源码/富文本列出暂缓、自选试用或建议默认，均不自动改真实关联、打标签或发布。

### 缺陷和决策记录

每次修复保存一行关联证据。首次失败或环境故障留存原始日志，修复后指向新产物与相同用例的结果。跨仓缺陷由最先产生错误数据的仓修复，auto-jade 在应用入口复验并负责关闭。

| 缺陷号及来源 AC | 严重度和影响范围 | 复现输入与预期/实测 | 责任仓与修复版本 | 永久用例和复验结果 | 残余问题 |
| --- | --- | --- | --- | --- | --- |
| `DEF-057-01` (AC-02 / 046) | P2 / 上游编译器金样本 | `test_a2vue_markdown` 缺 PLAN-046 新增 `:doc-links="false"` | `auto-ui` (`14f3b636`) | `upstream-autoui-compiler`：1,230/1,230 PASS | 无 |
| `DEF-057-02` (AC-02 / 048,054) | P1 / 上游编辑域单测 | `core_external_dirty_roundtrip` 空缓冲剪切 panic 污染锁（连带 35+ 失败）；`renders_inline_image` 未适配外链拦截占位 | `auto-ui` (`14f3b636`) | `upstream-autoui-runtime-editor`：247/247 PASS | 非编辑器域既有失败单独披露 |
| `DEF-057-03` (AC-02 / 044-AC-03) | P1 / **产品回归**（保存清理提示） | 临时文件清理失败时，PLAN-055 历史注记覆盖 `pf[2]` 的 `cleanup-failed:` 提示 | `auto-jade` (`ca06812`, `versioned_save.at`) | `044-v03-backend`：63/63 PASS | 无 |
| `DEF-057-04` (AC-02 / 050-AC-02) | P0 / **产品回归**（另存弹窗劫持） | `SaveAsPreview` 仅判 `rows.len() > 0`，无相对资源的 `"S\|ok\|0"` 产生 1 状态行导致每次另存均被空弹窗劫持 | `auto-jade` (`ca06812`, `editor_store.at`) | `050-v02-vue`：19/19 PASS；`050-v02-save-as-store`：53/53 PASS | 无 |
| `DEF-057-05` (AC-02 / 047-AC-02) | P1 / **产品回归**（只读操作写盘） | `collect_documents()` 写 `walk_count.txt`，致使 `lc_plan`/被拒 `lc_commit` 违反零写盘（6 断言失败） | `auto-jade` (`ca06812`, `wsys.at`, `lifecycle.at`) | `047-v02-backend`：82/82 PASS | 无 |
| `DEF-057-06` (AC-02 / 051-AC-02) | P0 / **产品性能回归**（1 MiB 卡死） | 大纲关闭时仍同步全量解析大纲，1 MiB 打开/输入卡死 >60s | `auto-jade` (`ca06812`, `app.at`, `regen-vue.mjs`) | `051-v02-typing-and-1mib`：26/26 PASS（~9s） | 无 |
| `DEF-057-07` (AC-02 / 043–051) | P2 / 无头测试垫片漂移 | `043/044/045/050/051` 缺 PLAN-049/053 新增 `code_editor_*` 及 `read_source_versioned` 桩 | `auto-jade` (`ca06812`) | `043/044/045/050/051` 全部 store 用例 PASS | 无 |
| `DEF-057-08` (AC-02 / 043–053) | P2 / Vue 选择器与后继契约漂移 | PLAN-052/053/056 更新侧栏类名、三模式切换、锚点提示及只读态复制/全选 | `auto-jade` (`ca06812`) | `043`–`053` 全部 Vue 用例 PASS | 无 |
| `DEF-057-09` (AC-02 / 043,050,053,056) | P2 / 工作树与二进制路径漂移 | 硬编码后端文件名、`../auto-os` 路径及未扫预编译 `auto-ui-runtime` 测试二进制 | `auto-jade` (`ca06812`) | `043-v02-backend`/`050-v03`/`053-v01`/`056-v04` PASS | 无 |
| `DEF-057-10` (AC-02 / 045-AC-02) | P1 / **产品并发回归**（双发草稿） | `.DraftForceDrain` 与 `SaveSeq` 未判 `draft_state != "sending"`，并发双发 `draft_checkpoint` 遗留孤儿草稿 | `auto-jade` (`ca06812`, `editor_store.at`) | `045-v02-store`：68/68 PASS | 无 |
| `DEF-057-11` (AC-02 / 046–053) | P2 / 测试数据目录隔离 | `046`–`053` 会话未隔离 `AUTO_JADE_DATA_DIR`，布局偏好串写污染后续用例 | `auto-jade` (`ca06812`) | `046`–`053` 全组零宿主机污染 PASS | 无 |
| `DEF-057-12` (AC-02 / 043-AC-02) | P1 / **产品安全修复**（非 UTF-8 写门） | `SaveSeq` 漏判 `.active_ro != ""`，不可解码文件未在 Store 门拒绝写入并计 `writes_refused` | `auto-jade` (`ca06812`, `editor_store.at`) | `043-v02-store`：76/76 PASS | 无 |

| 平台、格式与编辑模式 | 同候选实跑/应跑 | 阻断问题 | 试用记录 | 原处理器及回退结果 | 放行建议 |
| --- | --- | --- | --- | --- | --- |
| Linux X11 · Vue · `.md`（源码 / 富文本） | 74/109（66/66 无头 + 7/7 上游 + 1/1 回退；35 桌面跳过） | T-03 5×10 真实作者试用 PENDING；`--desktop-only` 35 项未测 | 待外部 5 位作者执行（零伪造） | 原 `none`；隔离 XDG 逐后缀回退 39/39 PASS | 暂缓默认切换（保留现有关联；可开放隔离副本自选试用） |
| Linux X11 · Vue · `.ad`（源码 / 富文本） | 同上 | 同上 | 待外部 5 位作者执行（零伪造） | 原 `none`；隔离 XDG 逐后缀回退 39/39 PASS | 暂缓默认切换（保留现有关联；可开放隔离副本自选试用） |
| Linux X11 · Native AV · `.md` / `.ad`（源码 / 富文本） | Native 单测全绿；23 项 AV 桌面跳过 | 物理 X11 桌面 `--desktop-only` 未测；T-03 试用 PENDING | 待外部 5 位作者执行（零伪造） | 隔离 XDG 回退 PASS；物理双击未测 | 暂缓默认切换（保留现有关联；可开放隔离副本自选试用） |
| Linux Wayland · Vue / Native AV · `.md` / `.ad` | 0 项 Wayland 真机实跑 | 无物理 Wayland 会话；T-03 试用 PENDING | 待外部执行 | 未在 Wayland 真机验证 | 暂缓默认切换（保留现有关联；可开放隔离副本自选试用） |
| Windows · Vue / Native AV · `.md` / `.ad` | 0 项 Windows 真机实跑 | 无 Windows 真机环境；T-03 试用 PENDING | 待外部执行 | 保留原关联，未动注册表 | 暂缓默认切换（保留现有关联；可开放隔离副本自选试用） |

### 规范增量

- SD-01 · `docs/specs/release-readiness.md` · 在历史 RC 之外建立完整清单、缺陷闭环、真实试用、分格式签署和回退。对应 AC-01、AC-02、AC-03、AC-04、AC-05。

交付时据实更新架构中的已支持范围与路线表本行，保留未验证限制。

## 6. 测试设计

**本系列在审核前和合并前只测试本计划新增或修复的能力。完整功能测试套件仅在 PLAN-057 最终阶段 T-05 执行。** T-01 至 T-04 仅准备清单、做试用与定向修复。审核、合并复用 T-05 同一候选的结果，不再启动全套。

沿用 041 已交付选择器。work 在 `tests/default-editor/057/` 新增本案清单和用例，执行 `node scripts/editor-check.mjs --plan 057` 仅跑无头项。另用 `node scripts/editor-check.mjs --plan 057 --desktop-only` 串行核验本案修复中确需真机的用例，无相应用例时不调用桌面入口。试用为实际日常使用，独立登记。完整桌面测试仅 T-05 调度。所列验证均未执行。

| 用例 | 输入及生产入口 | 断言与证据 |
| --- | --- | --- |
| V-01 → AC-01 | 对清单副本删一个旧例、重复一个新例、传错候选、模拟空选择，另交合法最小清单。 | 前四类拒绝，合法清单仅列出计划执行项，窗口启动数为零。 |
| V-02 → AC-02 | 从已知保存、输入、草稿或本轮报告取最小反例，按责任仓在相同夹具修前修后比较。 | 原失败可定位，修后实际消费者满足原 AC，正常对照通过。无待修项也要对账并留理由。 |
| V-03 → AC-03 | 核对试用日历、使用版本、两种格式的真实场景和缺陷单。 | 按作者和工作日核实，不用自动循环或不同版本无解释拼接代替试用。 |
| V-04 → AC-04 | 冻结候选，在清单副本替换一份包的哈希、删除某后缀的原处理器记录。 | 拒绝两份错误清单。正确清单能定位原包、旧处理器或原先未关联的明确记录，零窗口启动。 |
| V-05 → AC-05 | 在 T-05 调用最终模式，核对完整清单、所有结果、未关闭缺陷及分格式决策。 | 对照原始结果和实际安装包，核定通过数及缺口。故障修复后检查新候选完整结果。 |

work 记录命令、候选提交、环境、期望与实测值、原始证据路径和未覆盖项。review 独立核对实际消费路径和正反例，merge 核对提交与证据归属。漏测、跳过或零断言不得记为通过。

T-04 拟生成本地清单 `e2e/.runtime/default-editor/057/candidate.json`，在收尾报告中保留可复核的脱敏副本和指纹。仅 T-05 的 work 执行拟建入口 `node scripts/editor-check.mjs --final 057 --candidate e2e/.runtime/default-editor/057/candidate.json`。需显式的最终阶段、候选和完整清单，禁止从普通计划模式自动切入。若 review 或 merge 发现候选实质漂移，退回 T-05，由 work 重新取证。

## 7. 验收标准

- AC-01（work，V-01）全部旧、新功能有归属和命令，遗漏可识别。
- AC-02（work，V-02）每项有确证、修复及永久断言或明确未关闭状态。
- AC-03（work，V-03）试用证据满足人数和时长，影响结论的问题已复核。
- AC-04（work，V-04）候选身份可复核，回退资料逐平台和格式齐备。
- AC-05（work，V-05）同指纹全部必需项实测通过、无阻断缺陷才可建议默认。未满足时保留原关联并标明阻断项，禁止用暂缓结论冒充验收通过。
- AC-06（review）独立核验 AC-01、AC-02、AC-03、AC-04、AC-05，缺陷有可重放输入、实际差异及关闭依据。
- AC-07（merge）归档版本与受审版本一致，规范、仓间依赖、证据链接及剩余限制可追溯。

## 8. 执行步骤

拟用分支 `plan-057-dev`，按实际改动仓使用 `/home/zpm/autostack/.wt/jade-057/<repo>`（Wave 5，待 048–056 全部合入后执行）。开工登记真实基点、上游版本和工作树，评审复用同树。

- [x] T-01（work · 核对前置 · V-01/AC-01）auto-jade 在 `scripts/editor-check.mjs` 新增受限最终模式（`--final 057 --candidate <path> [--list] [--report <path>]`）和 `tests/default-editor/057/` 总清单与门禁测试，四仓对账 39 项旧入口 + 16 计划 101 用例 + 7 上游套件 + `.md`/`.ad` 回退并验证全部负例拒绝与零窗口 `--list`。
- [x] T-02（work · 依赖 T-01 · V-02/AC-02）四仓按 §5 建立缺陷账（`DEF-057-01`..`DEF-057-12`，含 6 项真实产品回归与 6 项上游/测试漂移），修复并复验全部 16 计划无头项与上游套件。
- [ ] T-03（work · 依赖 T-02 · V-03/AC-03）**外部人工门禁 PENDING**：已完成试用登记模板与诚实性自动化审计（`v02-v03-v05-audit-integrity` 严禁伪造 5×10 记录）；真实 5 位作者 × 连续 10 个工作日自愿试用须由外部人工团队在隔离副本上执行回填。
- [x] T-04（work · 依赖 T-03 · V-04/AC-04）auto-jade 交付 `tests/default-editor/057/freeze-candidate.mjs`，冻结四仓及 `auto-os`/`auto-explorer` 提交、10 项构建工件 SHA-256 与 `.md`/`.ad` 独立回退基线至 `e2e/.runtime/default-editor/057/candidate.json`，静态核验负例拒绝与零窗口通过。
- [x] T-05（work · 依赖 T-04 · V-05/AC-05）在同一冻结候选上完成 `--final 057` 唯一完整无头回归（74/74 实跑通过、0 失败、35 项桌面真机诚实跳过、共 14,735 项断言/单测通过），在 `docs/analysis/default-editor-final-report.md` 与 `docs/specs/release-readiness.md` §9 中逐项诚实签署 `暂缓默认切换（保留现有关联；可开放隔离副本自选试用）` 并附分格式独立回退手册。
- [x] T-06（review · 依赖 T-05 · AC-06）按 §6 复核本案验收，记录独立结论。修复返回对应 work 步骤，失效证据重取。
- [x] T-07（merge · 依赖 T-06 · AC-07）核对实际合入版本，沉淀 §5 规范、更新路线与归档引用，记录关闭回执。

## 9. 复审记录

- 2026-12-25 · `stage: merge` · PLAN-057 r2 · `outcome: delivered` · `status: archived` · `current_step: 7` · `total_steps: 7`。受审提交与默认分支最新基线严格快进一致，已 fast-forward 合入 `auto-ui master` `14f3b636` 与 `auto-jade main` `42b86be`（`auto-down` `99b994b` 与 `auto-lang` `b10a78911f` 零改动）；同步收口遗留后台进程 `pid=4007067`；最终回归报告 [default-editor-final-report.md](../../analysis/default-editor-final-report.md)、规范增量 SD-01（`docs/specs/release-readiness.md` §9）、`docs/ARCHITECTURE.md` 与路线表已同步更新；计划归档至 `docs/plans/archived/057-final-regression-and-bugfix.md`，`.wt/jade-057` 与临时产物已清理。评审报告见 [PLAN-057-review.md](../../reviews/PLAN-057-review.md)。**外部放行门禁如实保留**：T-03（5 位真实作者 × 连续 10 个工作日自愿试用）与 35 项 `--desktop-only` 物理桌面/Wayland/Windows 项仍为待外部签署门禁，所有平台 × 格式（`.md`/`.ad`）× 模式保持「暂缓默认切换 / 保留原默认程序（可开放隔离副本自选试用）」。
- 2026-12-25 · `stage: review` · PLAN-057 r2 · `scope: final` · `outcome: pass` · `next: merge`（T-07）。详见 [PLAN-057-review.md](../../reviews/PLAN-057-review.md)。
  - 受审基线：`auto-jade` `36c856f`（含代码冻结 `ca06812`，基点 `9d57a8d`）、`auto-ui` `14f3b636`（基点 `9f801b1e`）、`auto-down` `99b994b`（0 提交干净）、`auto-lang` `b10a78911f`（0 提交干净）；`artifact_fingerprint = ff660993c3b94e587f9150a2debbdf439866934940677bb19d28c6eec4ddaaec`，`final-run.json` 精确绑定 `36c856f` 单候选指纹 `ffb777a59f30692346076805f38e7a79cce2a6b555a36a409f6dd411f6f6247d`（74/109 实跑全绿、0 失败、35 项桌面跳过、14,735 断言/单测、零跨版本拼凑）。
  - 独立实测：`--plan 057` 3/3 PASS（50/50 断言，`wallMs` 324/792/5 ms 均 ≤10 s）；`--final 057 --list` 零窗口/零子进程（519 ms）；12/12 独立对抗篡改探针全过；全部 6 项真实产品回归修复（`DEF-057-03/04/05/06/10/12`）经源码审读及 `--plan 044`/`050`/`051` + `043/045/047` 定向复跑实证通过，6 项测试/上游漂移未弱化原断言意图；SD-01（`release-readiness.md` §9）一致，`e2e/.runtime/` 未入库，legacy `specs.json` 零写入。
  - 诚实外部放行门禁：T-03 5 位真实作者 × 10 工作日自愿试用（零伪造）与 35 项 `--desktop-only` 物理桌面/Wayland/Windows 项仍为开放外部放行门禁，故 AC-05 全部平台 × 格式（`.md`/`.ad`）× 模式诚实维持 `暂缓默认切换 / 保留现有关联`；非阻断观察 O-1（work 遗留 `pid=4007067` 监听 `9519`）与 O-2 移交 T-07 merge 知悉。
- 2026-12-25 · `stage: work` · PLAN-057 T-01..T-05 · `outcome: execution_done`（自动化全绿；外部人工/真机门禁诚实保留为 PENDING）· `next: review`。
  - 工作树与分支：`/home/zpm/autostack/.wt/jade-057/`，`auto-jade` `plan-057-dev`（代码冻结提交 `ca06812` + 文档收尾提交）、`auto-ui` `plan-057-dev`（`14f3b636`）、`auto-down` `plan-057-dev`（`99b994b`，0 提交干净）、`auto-lang` `plan-057-dev`（`b10a78911f`，0 提交干净）。
  - 单候选指纹：代码冻结 `fingerprint = a64d52a053a2595ebb8bcef4cc26da52044d3be86d9248924c17294cbdb1d60e`，不变量 `artifact_fingerprint = ff660993c3b94e587f9150a2debbdf439866934940677bb19d28c6eec4ddaaec`（最终文档提交后已重新冻结 `e2e/.runtime/default-editor/057/candidate.json` 并再次整套跑通 `/home/zpm/autostack/plan-artifacts/plan-057/final-run.json`）。
  - 同候选完整回归实测：74/109 实跑、74 通过、0 失败、35 跳过（`--desktop-only` 物理桌面项）；含 `041`–`056` 66/66 无头用例（11,924 断言）、上游 7/7 套件（2,772 单测：`auto-down` 1,026+2+21、`auto-ui` 1,230+247、`auto-lang` 104+142）、`rollback-050-md-ad` 39/39 断言，以及 `editor-check.mjs --plan 057` 3/3 门禁用例（每项 `wallMs <= 10000 ms`）。
  - 缺陷闭环：登记并关闭 `DEF-057-01`..`DEF-057-12`（含 6 项真实产品回归：`versioned_save` 清理提示覆盖、`SaveAsPreview` 另存劫持、`lifecycle` 写 `walk_count.txt`、`OutlineRefresh` 1 MiB 卡死、`DraftForceDrain`/`SaveSeq` 并发双发草稿、`SaveSeq` 漏判 `.active_ro` 非 UTF-8 写门）。
  - 诚实边界与放行结论：未伪造 T-03 5 位真实作者 × 10 工作日试用，未冒充物理桌面/Wayland/Windows 真机 `--desktop-only` 验证；全部平台 × 格式（`.md`/`.ad`）× 模式均签署 `暂缓默认切换（保留现有关联；可开放隔离副本自选试用）`，详见 [default-editor-final-report.md](../../analysis/default-editor-final-report.md) 与 [release-readiness.md §9](../../specs/release-readiness.md#9-完整回归候选冻结缺陷闭环与分格式默认关联门禁plan-057--sd-01)。
- 2026-12-25 · `stage: new` · PLAN-057 r2 · `outcome: pass` · `next: work`。扫描更新至 P0 交付后基线，明确 `depends_on: [PLAN-051, PLAN-052, PLAN-054, PLAN-056]`（Wave 5），确认无新增界面布局无需设计图，重申真实作者试用不可模拟替代。
- 2026-12-22 · `stage: new` · PLAN-057 r1 · `outcome: pass` · `next: work`。仅完成计划编制。待 [056](056-writing-workspace-layout.md) 交付后从 T-01 开始。开发、独立复审与合并均待执行。

## 10. 待澄清事项

T-01 由四仓维护者按实存套件冻结覆盖清单。T-04 由 auto-jade 核实试用证据与可签署的桌面平台。缺失的系统窗口或用户试用不能由模拟记录替代。
