# DEBTS — 已交付计划遗留的未完事项

> 各计划 merge 收尾时，把「明示延后、条件重入」的遗留项从计划档沉淀到这里，
> 保持可追踪：每项带来源计划、重入条件、owner 与验证口径。已闭环的项随批删除
> 或标记 done（不重写历史回执）。

## PLAN-039 发布收口遗留（2026-10-12 merge 时沉淀）

来源：[docs/plans/archived/039-release-convergence.md]（preparation 面 phase 式
复审 pass @22c34fe 前置记录；用户裁定「记录 DEBTS 后 merge 收尾」关闭本计划）。
状态键现势：manifest `closeout_status = preparation_only`、`auto_jade_ready` 未
判定、`publish_ready = false`——以下各项完成前不得翻真。

| # | 事项 | 重入条件／验证口径 | owner |
| --- | --- | --- | --- |
| D-039-1 | **最终 RC 冻结与最终候选回归**（原 D-01 门＋AC-05/06/07＋T-03/T-04/T-05 终收口面）：auto-lang v0.5 RC 到位后——两形态完整回归、干净新路径按 PowerShell 指南实走真实工作区副本、素材（截图/checksums）以最终候选重采、`manifest.json` 收口回填（各依赖 source_commit/SHA256/freshness；统一仪器漂移：复跑用 debug 3157-g38e4c7c5f vs manifest 调查版 2730-dirty/2747） | 母工程提供可重建 RC → 按 plan039 §6.1 命令序逐项 `$LASTEXITCODE` 检查 → `auto_jade_ready` 判定 | 母工程发布负责人＋本仓执行者 |
| D-039-2 | **用户真实试用回执**（原 D-03 门＋AC-08 发布条件面）：按 `docs/releases/v0.1.0-rc/trial-guide.md` 完成一次可绑定版本的真实试用并落回执 | 回执绑定版本与形态；缺失期间 `publish_ready=false` 不代填 | 用户 |
| D-039-3 | **母工程联合发布门**（原 D-04 门）：对外源码/工件入口、tag、website 部署由联合发布流程处理 | 本仓不猜 URL、不代打 tag；公开前外部门保持 pending | 母工程 |
| D-039-4 | **probe 三件静默环境补跑**（readiness §8／validation §5 行动项）：环境事件失效族，基线对照（git stash 还原 038 同崩）已排除与本仓改动无涉 | 静默环境（无并行负载窗）复跑全案通过 | 本仓执行者 |
| D-039-5 | **上游 auto.exe 挂起/abort 跟踪**：根因域=上游 iced/VM 事件循环（D-45② 族），已转 auto-lang（8ac54d8＋docs/upstream/2026-10-10-draft-settle-race-rootcause.md 交接件） | 上游修复版本落地后于最终候选重验（并入 D-039-1） | auto-lang |

## PLAN-043 源码编辑与只读预览遗留（2026-12-23 merge 时沉淀）

来源：[docs/plans/archived/043-source-editor-and-preview.md](plans/archived/043-source-editor-and-preview.md)（终审 pass @auto-jade `0025527` / auto-ui `e9d9443b`；落地 auto-jade `1d3180b`、auto-ui `41c61091`）。不影响已交付判据。

| # | 项 | 现状 | 重入条件 | owner | 验证口径 |
| --- | --- | --- | --- | --- | --- |
| D-043-1 | 保存与退出存盘关闭 | Save、QuitSaveClose 只计数拒绝（`writes_refused`）；编辑只在缓冲与草稿检查点里 | PLAN-044 接通带版本保存 | auto-jade | 044 的保存用例；`writes_refused` 归零路径 |
| D-043-2 | 预览无错误位置 | `PreviewFail`/`PreviewShown` 没有生产者，票据协议只经宿主用例验证 | auto-down 渲染器回报错误位置时 | auto-down → auto-jade | 注入失败的回执让宿主回到源码并给重试提示 |
| D-043-3 | 文件树不打开 `.md` | 样本以 `.ad` 名验证；`.md` 行点击无动作 | PLAN-046 | auto-jade | 桌面用例改回原名 |
| D-043-4 | 编辑器内双链导航移除 | 富文本编辑器不再挂载，预览只发 `bookselect`，本仓未绑定 | 预览导航接线时 | auto-jade | 预览内点击双链打开目标 |
| D-043-5 | 行尾与撤销的近似 | 混合行尾文件“合并行”的撤销恢复相邻行尾；原生 vi 模式 Enter 仍 LF；Vue 轨快速连击并为一个历史组；DOM 中孤立 CR 显示为换行 | 出现真实文档命中 | auto-ui | `tests/default-editor/043` 的对应样本 |
| D-043-6 | 读不出的文件统称“不是 UTF-8 文本” | 权限错误等也显示同一原因（偏只读一侧） | 出现非编码类读取失败 | auto-jade | `source_state` 区分状态 |
| D-043-7 | 桌面用例的环境前提 | AV 真键用例要求 X 显示上唯一 AutoJade 窗口；工具二进制、后端、Vue 生成是显式准备；load 高时 AV 启动到 17 s | 057 平台矩阵 | auto-jade | `--desktop-only` 复跑 |

## PLAN-042 原文位置层遗留（2026-12-23 merge 时沉淀）

来源：[docs/plans/archived/042-source-ranges-and-fixtures.md]（终审 pass
@auto-jade `da4fa65` / auto-down `767f978` / auto-ui `79fc35b4`；落地 auto-jade
`1723598`、auto-down `339ee56`、auto-ui `61ba000e`）。以下各项不影响已交付判据，
重入时按验证口径取证。

| # | 项 | 现状 | 重入条件 | owner | 验证口径 |
| --- | --- | --- | --- | --- | --- |
| D-042-1 | 列表/引用内代码识别的近似 | 引用内围栏只剥一层标记：引用嵌在列表里（`- x\n  > \`\`\`md`）或两层引用（`> > \`\`\`md`）时围栏不被跟踪，其中的链接两端都会报告。制表符按 4 列、`1.item` 无空行按列表标记处理（偏安全方向）。引擎 README 已写明 | 057 最终回归前出现真实文档命中，或 auto-lang 修 D-042-5 时一并做（循环剥标记 + 先去空白再测标记） | auto-down | 定向输入加 `- x\n  > \`\`\`md\n  > [a](b)\n  > \`\`\`` 与 `> > \`\`\`md…`，期望为 `code` 段；两端逐字节一致 |
| D-042-2 | 预期表的围栏正则只认第 0 列 | 样本预期由不依赖引擎的正则生成，看不见 D-042-1 这一类；两端一致 ≠ 正确 | 修 D-042-1 时把正则扩到容器相对列，或改用逐案手锚 | auto-jade | `tools/make-expectations.py` 重生成后 diff 为空，或逐条列出变化理由 |
| D-042-3 | 旧解析器 `scanLink` 止于第一个 `]` | 嵌套方括号的链接文本（`[a [b]](u)`）定位到内层；两端一致，范围偏窄 | 053 富文本回写接线需要精确范围时 | auto-down | 定向输入 `[a [b]](u)` 的 `target` 与 `end` |
| D-042-4 | 生成工具链依赖旧版 `auto` | `source_map.at` 重新生成需要 `auto-lang-core@a4b98e854` 的 `trans ts`（现 CLI 在非 Windows 拒绝；a2ts/a2r 已在 auto-lang master 删除，PLAN-1315）。已提交的双端产物可用，但不能按 README 用现行 `auto` 重生成 | auto-lang 提供受支持的 TS/Rust 双端生成入口后，把 README 的工具链说明换成现行命令并重生成比对 | auto-lang | 新入口重生成后 `src/parser/source-map.ts`、`rust/src/source_map.rs` 与提交版逐字节相同（或有解释的差异） |
| D-042-5 | Auto 方言两端语义差异（登记给 auto-lang） | `.trim()` 在 JS 剥 U+FEFF、Rust 不剥（本案以 `trimAscii` + 显式去 FEFF 规避）；`for c in s` + `c.to(str)` 在 Rust 输出 Debug 格式（以 `split("")` 遍历规避）；`char_at(i)` 在 Rust 为 O(i) | auto-lang 收敛方言或发布差异清单时 | auto-lang | 最小输入两端输出一致的用例 |
| D-042-6 | `block-model.ts` 有一处无单源的手改 | plan-062 的 hunk 只存在于 TS，不在 `.at` 也不在 Rust；本案未触碰，重生成该模块会冲掉它 | 下次重生成 `block_model` 前，由 plan-062 归属方补单源或确认删除 | auto-down | `auto/parser` 重生成 block_model 后 `git diff` 为空 |
| D-042-7 | 宿主未消费、平台未验 | `src/front`、`src/back` 尚未调用本层，保存链仍以编辑器发出的全文为准；真实窗口内的光标/选区接线、IME、Wayland、Windows 未验（仅 Linux aarch64） | 043 起接线；Wayland/Windows 由 057 按平台分记 | auto-jade | 043 的 V-01 逐份样本输入；057 的平台矩阵 |
