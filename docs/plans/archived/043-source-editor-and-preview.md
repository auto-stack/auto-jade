---
plan_id: PLAN-043
status: archived
completion_kind: delivered
feature_name: 交付源码编辑和只读预览
author: [codex]
created_at: 2026-12-22T08:08:22Z
updated_at: 2026-12-23T10:30:00Z
plan_revision: 1
current_step: 5
total_steps: 5
depends_on: [PLAN-042]
affects: [auto-jade, auto-down, auto-ui, auto-lang]
supersedes_spec_components:
  - docs/specs/editor-safety.md
  - docs/specs/editor-host-capabilities.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-22-default-editor-roadmap.md#plan-043
---

# PLAN-043 · P0 · 交付源码编辑和只读预览

## 0. 变更摘要

**auto-jade 牵头。** 输入、撤销和预览切换仅影响用户指定的原文。

前置为 [042](042-source-ranges-and-fixtures.md) 的交付回执。交付后按[路线表](../../analysis/2026-12-22-default-editor-roadmap.md#plan-043)移交。

## 1. 目标

让用户先用源码模式写空文和既有文档。预览可以失败，用户仍能拿到完整原文。

## 2. 架构方案

`read_wiki` 当前返回正文，新增带格式、编码与完整原文的读取路径。EditorStore 持有原文和修订，控件提交带来源的区间替换，预览仅消费快照。保存接口在 044 接通。

| 仓库 | 交付责任 |
| --- | --- |
| auto-jade | 改 `src/back/{api,wsys}.at` 和 `src/front/{editor_store,app}.at`，保留完整文件，按已保存原文判脏，声明只读原因和切换入口。 |
| auto-down | 提供按格式读取原文的预览和错误位置，空文、未知扩展保留原文，禁止预览回调重置编辑缓冲。 |
| auto-ui | 接通 `ui/code_editor/{core/mod,iced/widget}.rs` 与 `ace_node_desktop/package_view.rs` 的可编辑控件、输入、撤销和只读属性。 |
| auto-lang | 核验声明到生成器、事件载荷和 Vue 绑定是否保留文档身份、修订、范围及文本。只有绑定缺口才扩展。 |

## 3. 技术栈

Auto Store、AutoUI CodeEditor、Vue、AutoDown 解析与渲染。文中路径以所属仓库为准。端别、版本和仓间路径按[设计约定](../../ARCHITECTURE.md#default-editor-design)核对。

## 4. 需求分析与背景调查

`src/back/wsys.at::read_body` 与 `src/front/editor_store.at` 的 `Edit(str)` 使用正文。原生 `emit_seg` 会丢行内语法，Vue 编辑会改写首尾空白。`ace_node_desktop/widgets/resources.rs` 有 `on_change: None` 路径。

只交付源码编辑、撤销和预览，富文本回写等 052。044 前用隔离副本，禁止将新缓冲交给旧写接口。参见[评估实录](../../analysis/2026-12-22-default-editor-readiness.md)、[路线与基线](../../analysis/2026-12-22-default-editor-roadmap.md#plan-043)及[editor-safety](../../specs/editor-safety.md)、[editor-host-capabilities](../../specs/editor-host-capabilities.md)。本轮授权为制定计划，未变更实现、关联或发行状态。

## 5. 详细设计

`.md` 与 `.ad` 缺省进入源码。保留 BOM、YAML、换行与末尾空行，输入新增行继承相邻行风格，无样本用 LF。非 UTF-8 或无法解码的文件显式只读。单次编辑可逆，撤销后按字节重新判脏。切换预览不写磁盘、不清历史、保留光标，迟到渲染按文档和修订丢弃。旧富文本写回、预览 Save 和未迁移的危险写入口均关闭。

**兼容与回退**　预览报错显示源码和可重试提示。新读取契约与旧工作区消费者隔离，无法证明读写保真的路径保持只读。

### 规范增量

- SD-01 · `docs/specs/editor-safety.md` · 从正文缓冲扩展为完整原文、无损撤销和编码保护。对应 AC-01、AC-02。
- SD-02 · `docs/specs/editor-host-capabilities.md` · 新增源码输入与只读预览的能力协商及禁写路径。对应 AC-03。

交付时据实更新架构中的已支持范围与路线表本行，保留未验证限制。

## 6. 测试设计

**本系列在审核前和合并前只测试本计划新增或修复的能力。完整功能测试套件仅在 [PLAN-057 最终阶段 T-05](../057-final-regression-and-bugfix.md#final-suite) 执行。** 开发、复审、合并均不得调用全量 gate、完整 UI 矩阵或历次计划的累计回归。

沿用 041 拟建选择器。work 在 `tests/default-editor/043/` 新增本案清单和用例，执行 `node scripts/editor-check.mjs --plan 043` 仅跑无头项。另用 `node scripts/editor-check.mjs --plan 043 --desktop-only` 串行核验 V-01 的单次原生真键与 V-03 的模式切换。原生和 Vue 分别验证实际消费路径，相同后端与配置共享一次结果。所列验证已执行，结果见 §9（work）。

| 用例 | 输入及生产入口 | 断言与证据 |
| --- | --- | --- |
| V-01 → AC-01 | 两端真实控件从 042 样本逐份打开，在首标题前部输入 X，空文直接输入。 | 将完整缓冲与原文拼接的预期字节比较，再撤销。记录差异位置和 dirty，禁止直接派发整文 Edit。 |
| V-02 → AC-02 | 对 CRLF 文件新增一行，对含无效 UTF-8 的文件尝试输入和保存。 | 新行保持 CRLF，既有行不变。异常文件显示原因，实际写请求为零。 |
| V-03 → AC-03 | 连续编辑 A、预览、切换 B，延迟 A 的渲染并注入失败。尝试从预览执行 Save。 | B 无 A 内容，A 源码、选区和历史可恢复。预览和旧富文本入口均无写请求。 |

work 记录命令、候选提交、环境、期望与实测值、原始证据路径和未覆盖项。review 独立核对实际消费路径和正反例，merge 核对提交与证据归属。漏测、跳过或零断言不得记为通过。

## 7. 验收标准

- AC-01（work，V-01）所有局部输入仅变指定片段，撤销后原样且干净。
- AC-02（work，V-02）行尾策略可观察，不发生替换字符回写。
- AC-03（work，V-03）预览只读且可失败，切换无数据串写。
- AC-04（review）独立核验 AC-01、AC-02、AC-03，缺陷有可重放输入、实际差异及关闭依据。
- AC-05（merge）归档版本与受审版本一致，规范、仓间依赖、证据链接及剩余限制可追溯。

## 8. 执行步骤

拟用分支 `codex/jade-043-source-editor-and-preview`，按实际改动仓使用 `/home/zpm/.codex/worktrees/jade-043/<repo>`。开工登记真实基点、上游版本和工作树，评审复用同树。

- [x] T-01（work · 核对前置 · V-01/AC-01）auto-jade 在 `read_body` 旁新增原文读取与 Store 快照，用 042 样本确定输入和判脏边界。
- [x] T-02（work · 依赖 T-01 · V-02/AC-02）auto-ui、auto-lang 接通 CodeEditor 和 Vue 源码事件，auto-jade 补空文、撤销、编码与行尾保护。
- [x] T-03（work · 依赖 T-02 · V-03/AC-03）auto-down、auto-jade 在 `app.at` 连接只读渲染，加入旧结果淘汰和禁写断言。
- [x] T-04（review · 依赖 T-03 · AC-04）按 §6 复核本案验收，记录独立结论。修复返回对应 work 步骤，失效证据重取。
- [x] T-05（merge · 依赖 T-04 · AC-05）核对实际合入版本，沉淀 §5 规范、更新路线与归档引用，记录关闭回执。

## 9. 复审记录

- 2026-12-22 · `stage: new` · PLAN-043 r1 · `outcome: pass` · `next: work`。仅完成计划编制。待 [042](042-source-ranges-and-fixtures.md) 交付后从 T-01 开始。开发、独立复审与合并均待执行。

## 10. 待澄清事项

无待定产品决策。若实际平台能力与上述约定不符，由牵头仓记录最小复现与解锁条件，保留未验状态。

- 2026-12-23 · `stage: work` · PLAN-043 r1 · `outcome: done` · `next: review`（T-04）。

  **工作树与提交**（分支均为 `codex/jade-043-source-editor-and-preview`，根 `/home/zpm/.codex/worktrees/jade-043/`）

  | 仓 | 基点 | 候选提交 | 改动 |
  | --- | --- | --- | --- |
  | auto-jade | `194c241`（main） | `be18907` feat · `4518e21` test · `8826223` docs · `bdc40c1`、`d75c4ce` test（原生启动重试、预览栏等待） | `src/back/{api,wsys}.at`、`src/front/{editor_store,app}.at`、`tests/default-editor/043/`、`docs/specs/{editor-safety,editor-host-capabilities}.md` |
  | auto-ui | `61ba000e`（变基后 `6f58e89a` = master） | 终审时 `818971bb` · `98cc2f78` · `e9d9443b`；变基后 `89393268` · `2b0c460c` · `41c61091`（内容相同） | `code_editor/core/mod.rs`、`ace_node_desktop{.rs,/package_view.rs}`、`auto-ui-tools/src/vue.rs`、`vue/shadcn_attrs.rs`、`schema/aura.at` |
  | auto-down | `339ee56`（变基后对齐主检出 `c4c9e89`） | 无改动 | 核验：`StreamingRenderer.vue` 只发 `bookselect`，无文本回传；本仓不绑定 |
  | auto-lang | `756ff3bc4`（变基后对齐主检出 `b41a10923`） | 无改动 | 核验：文档身份、修订、事件载荷经 VM 帧属性原样保留（`key`/`readonly`/`show`/`content`），无绑定缺口 |
  | auto-web | `f5ea253` | 无改动（同组兄弟检出，仅供 cargo 路径解析） | — |

  **主机设计决定**（§2 的落地口径）：tab 缓冲 `body` = 完整原文，`original_body` = 已保存原文，脏 = 逐字节不等；前端一律读 `read_source`（原 `read_wiki` 读取点全部替换，含重载读盘）；预览 = 只读 `autodown` 视图消费快照 `preview_src`，实例按 `key#rev` 绑定；新增消息 `SrcEdit(str)`、`SrcMode(str)`、`SrcToggle`、`PreviewFail(str,int,str)`、`PreviewShown(str,int)`；`Ctrl+E` 为往返切换（与菜单、编辑区按钮同一入口）。

  **执行期发现与修复**

  - auto-ui：原生窗口的 Ctrl+字母动作快捷键自 PLAN-1118 起全部不派发——键盘订阅给出 `Ctrl+E`，动作表为 `Ctrl+e`。真键用例首跑即暴露（`Ctrl+E` 无效，预览未进入）。修复 `ui/ace_node_desktop.rs::lookup_shortcut`（精确匹配后按规范化形式匹配），附单元测试。
  - auto-jade：`Ctrl+E` 原为单向“进预览”，回到源码没有快捷键——改为 store `SrcToggle` 往返。
  - auto-ui（Vue 壳）：三处由真实 CodeMirror 事务用例暴露——宿主原值回推只在“最后一次宿主值”比较（改为未确认规则）、updateListener 把外部替换再次写回行尾表、`insertNewlineAndIndent` 把 BOM 当缩进（自定义 Enter 命令）。
  - auto-ui（原生 core）：粘贴不在撤销栈上（包成单个变更组）。

  **测试命令与结果**（环境：aarch64 Linux，`auto 0.1.0+v0.6-pre-1277-legacy-retire-74-ge9602e0`，node 24.24.0，cargo/rustc 1.100.1，Python 3.12.3，Playwright 1.63.0 + Chromium 1243，Xvfb `:99`；auto-ui-tool 由 auto-ui 工作树以 `--features linux-x11` 构建，sha256 前缀 `f250f35a4e736e27`）

  - 准备（源绑定，不计入用例时间）：`tools/prepare-native.sh`（`cargo test -p auto-ui-runtime --features ace-bridge --lib plan043_ --no-run`）、`tools/prepare-backend.mjs`、`node scripts/regen-vue.mjs`（vue-tsc + vite build 通过）。
  - `node scripts/editor-check.mjs --plan 043` → 7/7 案通过（v01-shell 1188、v02-shell 2164、v01-store 927、v02-store 76、v03-store 61、v01-native 17、v02-backend 103 条断言，全部通过）
  - `node scripts/editor-check.mjs --plan 043 --desktop-only` → 22/22 案通过（v01-av 12 批共 640、v02-av 29、v03-av 30、v01-vue 6 批 498、v02-vue 21、v03-vue 14 条断言）
  - 用例本体耗时（结果 JSON 的 `wallMs`，不含量身准备）：无头 78–525 ms；桌面 AV 每案 4606–8699 ms；Vue 每案 2900–3755 ms。准备另计：AV 启动每案约 17 s、Vue 启动每案 0.2–0.4 s。全部 29 案本体 ≤10 s。
  - 证据：`/home/zpm/autostack/plan-artifacts/plan-043/evidence/`（`editor-check-043-{headless,desktop}.log`、`results/*.json`、`build-*.log`、`regen-vue-9.log`、`native-ace-bridge-plan043.log`）。截图在 `tests/default-editor/043/.results/shots/`（可再生）。

  **期望与实测**：AC-01 44 份样本 × 两端，键入 X 后缓冲 = 原文拼接预期字节，撤销后宿主结算草稿；AC-02 CRLF 新行保持 CRLF、空文 LF、非 UTF-8 只读且键入/Ctrl+S 零记录；AC-03 预览内键入与 Save 不到宿主、切页无串写、往返后撤销仍有效、迟到/失败回执由宿主用例覆盖。全部实测一致。

  **未覆盖与限制（如实保留，不记为通过）**

  - 预览渲染器不回报错误位置：`PreviewFail`/`PreviewShown` 目前没有生产者，票据协议只经宿主用例验证。
  - 文件树不打开 `.md`（PLAN-046）：桌面用例把样本以 `.ad` 名放进隔离工作区。
  - 混合行尾文件中“合并行”的撤销恢复相邻行尾而非被删的那个；原生 vi 模式 Enter 仍 LF；源码 tab 超过 32 个时原生编辑器历史按 LRU 回收。
  - 从编辑器点击双链导航随富文本编辑器移除（预览只发 `bookselect`）。
  - CodeMirror 把快速连击并为一个历史组（Vue 轨多次键入可能一次撤销）；DOM 中孤立 `CR` 显示为换行、BOM 显示为点——逐字节判据以宿主检查点为准。
  - 保存、退出存盘在 PLAN-044 前关闭（计数拒绝），本计划不验证落盘。
  - 桌面用例的启动与工具链构建是准备步骤，不在 10 s 预算内；AV 真键用例要求独占一个 X 显示上唯一的 AutoJade 窗口。

  **无关的主检出改动（未触碰，告知 owner）**：auto-ui 主检出有 77 个文件的未提交改动；auto-lang 主检出 `Cargo.lock` 未提交。

- 2026-12-23T08:30:00Z · `stage: review` · PLAN-043 r1 · `outcome: pass` · `review_scope: final` · `next: merge`（T-05）。独立终审（与实现分离的评审上下文）在 auto-jade `0025527` / auto-ui `e9d9443b` 上完成，两树干净；正式评审 [PLAN-043-review.md](../../reviews/PLAN-043-review.md)（文档提交 `d929c12`）。评审自行重跑无头 7/7，并做了两组反例（LF 规范化会让逐字节检查点判据失败；`write_wiki` 一次即被零写请求判据捕获）。无阻断缺陷；三项非阻断观察：O-1 回执数字口径（本条已更正：AV 准备约 17 s/案，AV 本体 4.5–8.7 s）；O-2 `SrcToggle` 处理器沿用基线已有的无枚举处理器形态；O-3 任何读不出的非空文件都显示“不是 UTF-8 文本”的原因（偏只读一侧）。

- 2026-12-23T09:40:00Z · `stage: merge` · PLAN-043 r1 · checkpoints `prepared` / `landed` · 进行中。auto-ui `master` 已被另一会话变基（`61ba000e` 不再在 master 上，041/042 的等价补丁已在）：仅把本案三个提交变基到 `6f58e89a`，`git range-diff` 三项全为 `=`。变基使证据失效，已在新依赖面上重取：auto-ui-tool 重建（sha256 前缀 `c702de05eda2096d`）、原生测试二进制、后端、Vue 生成（vue-tsc 通过）；`node scripts/editor-check.mjs --plan 043` 7/7、`--desktop-only` 22/22，日志在 `plan-artifacts/plan-043/evidence/editor-check-043-{headless,desktop}.log`。兄弟检出随主检出对齐：auto-parser `c0136aa`（新增依赖）、auto-lang `b41a10923`、auto-down `c4c9e89`。

- 2026-12-23T10:00:00Z · `stage: merge` · PLAN-043 r1 · checkpoints `landed` / `canonical_verified` / `archived` · `outcome: pass`。落地：auto-jade `main` `194c241..1d3180b`（fast-forward，主检出干净）；auto-ui `master` `6f58e89a..41c61091`（fast-forward 取自工作树；auto-ui 主检出停在 `spark-desktop-parity` 的自有未提交工作上，未触碰）。规范 SD-01（editor-safety §4）与 SD-02（editor-host-capabilities §1.7）已随 `8826223` 落在 main；本提交更新路线表本行、ARCHITECTURE 已支持范围、DEBTS 与登记表。

- 2026-12-23T10:30:00Z · `stage: merge` · PLAN-043 r1 · checkpoint `cleaned` · `outcome: pass`。归档提交 `1ba56b3`（路线表 043 → archived/delivered、“下一项 044”、`docs/README.md`、ARCHITECTURE 已支持范围与未交付项、登记表 v48 SD-4301/4302、DEBTS D-043-1..7、044 的前置链接），链接重定位 `6102b9f`/`236d722`，债务 `0211889`。落地核验：`main` 的 `src`/`tests`/`scripts` 与取证的 `1d3180b` 逐文件相同（之后仅文档提交）。主检出直接复跑 `node scripts/editor-check.mjs --plan 043` 为 1/7：该检出缺准备物（`deps/bps` 包、引擎 dist、生成后端），且 auto-ui 主检出停在 `spark-desktop-parity`，用例按设计具名失败（退出码 1/3），未重建主检出；全量 7/7 + 22/22 的证据取自同一代码的工作树（见上一条）。清理：所有工作树尖端均为默认分支祖先（auto-jade `main`、auto-ui `master`），树干净；`/home/zpm/.codex/worktrees/jade-043`（auto-jade、auto-ui、auto-lang、auto-down、auto-web、auto-parser 六个检出）与已合并分支删除。scratch `plan-artifacts/plan-043` 由约 16 GB 降到 7.6 MB，保留 `evidence/`、`tools/`、`env.sh`、`run-av.sh`、`ws-src`，登记表已更新为 cleaned。未触碰并需 owner 关注：auto-ui 主检出的 77 个文件未提交改动、auto-lang 主检出的 `Cargo.lock`；另一会话 13:32 把 auto-ui `master` 变基到 `22d5f414`，`9d24709b`（launcher-006）此后不在 master 上。
