# PLAN-057 独立终审（T-06 · AC-06）

- plan_id: PLAN-057 · plan_revision: 2 · feature_name: 集中收尾、缺陷修复、完整回归与默认关联决策
- review_scope: **final**
- verdict: **pass**（AC-01、AC-02、AC-04、AC-05 与 AC-03 诚实门禁口径均经本审独立核验通过；单候选完整无头回归全绿且未拼凑跨版本绿色片段；6 项真实产品回归修复与 6 项上游/测试漂移对齐经全量 diff 审读及全覆盖定向复跑实证无副作用、无弱化断言；T-03 5 位真实作者 × 10 工作日自愿试用与 35 项 `--desktop-only` 物理桌面/Wayland/Windows 项如实保留为开放外部放行门禁，故 AC-05 全表诚实签署 `暂缓默认切换 / 保留现有关联` 并附 `.md`/`.ad` 独立回退手册；`docs/specs/release-readiness.md` §9 SD-01 与实现一致，`e2e/.runtime/` gitignored 未入库，legacy `specs.json` 零改动）
- 审阅日期：2026-12-25
- reviewed_commit：
  - `auto-jade`：**`36c856f`**（`36c856fbc61c8e201c85dbd44941026ebd23dabc`，分支 `plan-057-dev`，基点 `9d57a8d`；含代码冻结提交 `ca06812` 与收尾报告/规范/计划提交 `36c856f`）
  - `auto-ui`：**`14f3b636`**（`14f3b6367868b0096aa7b0e593e4288f229b7e13`，分支 `plan-057-dev`，基点 `9f801b1e`）
  - `auto-down`：**`99b994b`**（`99b994bc08662b7e25dc9bb5129aebd79c5e2b7f`，分支 `plan-057-dev`，基点 `99b994b`，0 提交干净）
  - `auto-lang`：**`b10a78911f`**（`b10a78911f4b399f8165ebe0d8158750134485ad`，分支 `plan-057-dev`，基点 `b10a78911f`，0 提交干净）

## 1. 审阅者与边界

- 审阅者：T-06 独立终审代理（独立会话上下文，与 work 会话分离），仅对已提交树做只读审计与定向验证；未修改任何产品实现或测试代码，未执行合入，未改动 `e2e/.runtime/default-editor/057/candidate.json` 与 `/home/zpm/autostack/plan-artifacts/plan-057/final-run.json`。本审写入仅两件：本评审报告与计划状态/§9 复审回执（documentation-only 提交，实现 `reviewed_commit` 保持锁定于 `36c856f` / `14f3b636`）。
- 遵循 PLAN-057 §6 规则：**不重跑 T-05 完整套件**，复用并逐项审计 T-05 单候选全量证据，同时亲跑 PLAN-057 自身定向门、零窗口 `--list`、12 项独立对抗篡改探针及全部 6 项产品回归修复的定向复验。
- 本会话亲测（非复用）：
  - **跨仓全量 diff 审读**：`auto-ui`（`9f801b1e..14f3b636`，3 文件）与 `auto-jade`（`9d57a8d..ca06812` 55 文件 + `ca06812..36c856f` 4 文件，总计 58 文件），核实 `auto-down` 与 `auto-lang` 0 提交干净。
  - **PLAN-057 定向门复跑**：`node scripts/editor-check.mjs --plan 057` → **3/3 PASS（50/50 断言）**，单项 `wallMs` 为 `324 ms` / `792 ms` / `5 ms`，全部远低于 10 s 上限。
  - **受限最终清单零窗口核验**：`node scripts/editor-check.mjs --final 057 --candidate e2e/.runtime/default-editor/057/candidate.json --list` → **exit 0（519 ms）**，零子进程、零窗口，列出 74 项可运行无头/上游/回退项与 35 项明确延后桌面项。
  - **12 项独立对抗篡改探针**：对 `scripts/editor-check.mjs` 的互斥参数、`--final 057` 候选哈希/指纹篡改、磁盘工件字节篡改、缺 `.md`/`.ad` 回退记录、缺旧能力锚点、重复用例 ID 及遗漏现存计划用例逐一施压 → **12/12 PASS**。
  - **全部 6 项真实产品回归修复定向复跑**：`--plan 044`（4/4，1,007 断言）、`--plan 050`（4/4，143 断言）、`--plan 051`（3/3，117 断言）及 `043-v02-store`（76/76）、`045-v02-store`（68/68）、`047-v02-backend`（82/82）全部 **PASS**。
- 复用并独立审计的 T-05 单候选证据：
  - `e2e/.runtime/default-editor/057/candidate.json`（gitignored）
  - `/home/zpm/autostack/plan-artifacts/plan-057/final-run.json`（`J2` `36c856f` 单窗口 170.4 s 完整重跑）与 `final-run-code.json`（`J1` `ca06812` 代码冻结完整基线）及 74 份实跑日志。
- 未运行与外部边界（如实保留）：
  - T-03 真实 5 位作者 × 连续 10 个工作日隔离副本自愿试用（外部人工门禁 PENDING，零伪造）。
  - `--desktop-only` 35 项物理桌面用例（Linux X11 23 项 Native AV + 12 项桌面 Vue）、物理 Wayland 会话与 Windows 真机双击/原生对话框（无头 Linux ARM64 环境无法实测，明确记为跳过并阻断默认切换）。

## 2. 基线冻结与单候选完整性审计

工作树 `/home/zpm/autostack/.wt/jade-057/`；审阅前与定向复跑后均核查 `git status -sb`，四仓均干净无未提交改动。

| 仓 | 分支 | 基点 | 受审 HEAD | 改动提交 | 状态 |
| --- | --- | --- | --- | --- | --- |
| `auto-jade` | `plan-057-dev` | `9d57a8d` | **`36c856f`** | `ca06812`（代码冻结）→ `36c856f`（报告/规范/计划与 1 处测试字段名修正） | 干净 |
| `auto-ui` | `plan-057-dev` | `9f801b1e` | **`14f3b636`** | `14f3b636`（`DEF-057-01/02`） | 干净 |
| `auto-down` | `plan-057-dev` | `99b994b` | `99b994b` | 0 提交 | 干净 |
| `auto-lang` | `plan-057-dev` | `b10a78911f` | `b10a78911f` | 0 提交 | 干净 |

- 前置依赖：`depends_on: [PLAN-051, PLAN-052, PLAN-054, PLAN-056]` 均已合入四仓基点。
- **单候选不拼凑核对（`J1` vs `J2`）**：
  - `J1` 代码冻结提交（`ca06812`）：`fingerprint = a64d52a053a2595ebb8bcef4cc26da52044d3be86d9248924c17294cbdb1d60e`，对应 `final-run-code.json`（`09:00:52Z → 09:03:42Z`，74/109 实跑、74 通过、0 失败、35 桌面跳过、14,735 断言/单测）。
  - `J2` 收尾提交（`36c856f`）：重新冻结 `e2e/.runtime/default-editor/057/candidate.json`，`fingerprint = ffb777a59f30692346076805f38e7a79cce2a6b555a36a409f6dd411f6f6247d`，且不变量 `artifact_fingerprint = ff660993c3b94e587f9150a2debbdf439866934940677bb19d28c6eec4ddaaec` 与 `J1` 及 `docs/analysis/default-editor-final-report.md` **逐字符一致**（证实 10 项锁文件与构建二进制字节零漂移）。
  - `final-run.json` 确系在 `J2`（`36c856f`）上于单一连续窗口（`09:06:49Z → 09:09:39Z`，总耗时 170.4 s）整套重跑生成，其 `candidate_fingerprint` 与实时 `candidate.json` 完全一致，74 项实跑项全部对应实存日志文件（`missingLogs = 0`）、全部满足 `assertions/passed >= expected`（`belowExpected = 0`）、`failed = 0`，无任何跨版本绿色片段拼接。
- 洁净度核对：
  - `git check-ignore -v e2e/.runtime/default-editor/057/candidate.json` 命中 `.gitignore:27:e2e/.runtime/`，`git ls-files e2e/.runtime` 为空（零入库）。
  - `git diff --name-only 9d57a8d..36c856f | grep -i specs.json` 为空（legacy `specs.json` 零写入）。

## 3. 验收标准 → 证据映射（AC-01..AC-06）

| AC | 核验结论 | 实证路径、关键机制与基线 |
| --- | --- | --- |
| **AC-01**（work，V-01）全部旧、新功能有归属和命令，遗漏可识别 | **通过** | `scripts/editor-check.mjs` 实现互斥 `--final 057 --candidate <path> [--list]` 门禁，严禁普通 `--plan` 自动切入或混传 `--final`/`--candidate`/`--report`；`tests/default-editor/057/inventory.json` 完整登记 39 项旧能力（6 锚点 + 23 `probe_*.mjs` + 10 `e2e/*.spec.ts`，其中 11 迁移、28 退役 VM、0 遗漏）、16 个计划 `041`–`056` 共 101 项用例（66 无头 + 35 桌面）、7 项上游套件（`auto-down`/`auto-ui`/`auto-lang`）与 1 项双后缀回退探针；`057-v01-inventory-and-final-gate`（16/16，324 ms）+ 本审 12 项独立对抗探针全部验证负例 exit 2 且零窗口启动。 |
| **AC-02**（work，V-02）每项有确证、修复及永久断言或明确未关闭状态 | **通过** | `DEF-057-01`..`DEF-057-12` 全数入账于 `docs/analysis/default-editor-final-report.md` §3 与计划 §5，初扫失败原日志留存于 `/home/zpm/autostack/plan-artifacts/plan-057/initial-sweep/`。经逐行 diff 审读（§4）与定向复跑（§5），6 项真实产品回归修复均精准、最小、无副作用且未弱化断言；6 项上游/测试漂移仅同步后继计划已正式变更的契约/选择器并隔离 `AUTO_JADE_DATA_DIR`；上游非编辑器域既有失败（`auto-ui-runtime` 约 14 项、`a2r-std` HTTP SSE 3 项）透明披露未掩盖。 |
| **AC-03**（work，V-03）真实作者试用证据门禁（诚实性约束） | **诚实保留为 PENDING 外部人工门禁** | 严格遵守计划 §4/§7 与用户口径：零伪造、零模拟 5 位真实作者 × 10 工作日试用记录；`docs/analysis/default-editor-final-report.md` §4 提供可直接启用的 5×10 登记模板并将 5 行全部标为 `PENDING`，`057-v02-v03-v05-audit-integrity`（20/20，5 ms）显式断言报告不得出现伪造完成声明；对应 T-03 在计划 §8 保持未勾选 `[ ]`，且直接作为 AC-05 暂缓默认切换的硬阻断项。 |
| **AC-04**（work，V-04）候选身份可复核，回退资料逐平台和格式齐备 | **通过** | `tests/default-editor/057/freeze-candidate.mjs` 冻结四仓 + 外部参照仓（`auto-os`/`auto-explorer`）提交、工具链版本、10 项构建工件实时 SHA-256 与 `.md`/`text/markdown`、`.ad`/`text/x-autodown` 各自原处理器（`none`）及独立回退命令至 `e2e/.runtime/default-editor/057/candidate.json`；`docs/analysis/default-editor-final-report.md` §1/§6 留存脱敏清单与分步回退手册；`057-v04-candidate-and-rollback-freeze`（14/14，792 ms）+ 本审篡改探针验证改哈希/改指纹/删 `.md`/删 `.ad`/改磁盘字节均 exit 2 拒绝。 |
| **AC-05**（work，V-05）同指纹全部必需项实测通过才可建议默认，否则保留原关联并标明阻断项 | **通过（诚实暂缓）** | `final-run.json` 精确绑定 `36c856f` 候选（74/109 实跑、74 PASS、0 FAIL、35 `--desktop-only` 跳过、14,735 断言/单测）。`default-editor-final-report.md` §5 与计划 §5 按 `平台 × 轨道 × 格式（.md/.ad）× 模式（源码/富文本）` 逐行签署 **`暂缓默认切换（保留现有关联；可开放隔离副本自选试用）`**，逐行明示阻断项（T-03 5×10 真实作者试用 PENDING、35 项 `--desktop-only` 物理桌面项、Wayland/Windows 未测），零行冒签“建议默认”，未触碰真实用户关联。 |
| **AC-06**（review）独立核验 AC-01..AC-05 | **通过（本文）** | 全量 diff 审读、单候选完整性校验、`--plan 057` 与 `--list` 复跑、12 项独立对抗探针与 6/6 产品回归修复定向复跑全部通过；无阻断缺陷。 |

## 4. 缺陷修复与测试对齐代码审读（`DEF-057-01`..`DEF-057-12`）

### 4.1 6 项真实产品回归修复逐项核验（确认非弱化测试）

1. **`DEF-057-03`（P1 · `src/back/versioned_save.at`）**：PLAN-055 历史提交分支原先直接用 `"history:..."` 或 `"history-warn:..."` 覆写 `pf[2]`，丢弃临时文件清理失败时 `pf[2]` 携带的 `cleanup-failed: <path>`。修复构造 `hnote` 后在 `pf[2] != ""` 时拼接 `pf[2] + " | " + hnote`，正常保存（`pf[2] == ""`）保持原格式不变。最小、精准、无副作用；本审复跑 `--plan 044`（含 `044-v03-backend` 63/63）全绿。
2. **`DEF-057-04`（P0 · `src/front/editor_store.at:5709`）**：经核 `src/back/assets.at:909-922` `asset_save_as_preview_impl` 恒以 `"S|ok|<count>"` 开头，仅当存在实际相对资源改写时逐行追加 `"\nE|..."`。原代码仅判 `rows.len() > 0` 会把仅含状态行 `"S|ok|0"` 的结果误判为有改写并弹出空改写确认框劫持每次另存。修复改为 `pv.contains("\nE|") && rows.len() > 0`，精准区分有改写与零改写；本审复跑 `--plan 050`（`050-v02-save-as-store` 53/53 + `050-v02-vue` 19/19）全绿。
3. **`DEF-057-05`（P1 · `src/back/wsys.at` + `src/back/lifecycle.at`）**：拆分纯只读枚举 `collect_documents_readonly()`（不写 `.auto-jade/index-cache/v1/walk_count.txt`），原 `collect_documents()` 保留 `idx_record_walk()` 后委托前者；`lifecycle.at` 全部 5 处文档扫描调用统一改用 `collect_documents_readonly()`（grep 核实零残留）。既恢复 PLAN-047 只读预检/被拒提交零写盘契约，又不影响 PLAN-051 索引遍历计数；本审复跑 `047-v02-backend`（82/82）与 `--plan 051`（3/3）双绿。
4. **`DEF-057-06`（P0 · `src/front/app.at` + `scripts/regen-vue.mjs`）**：将 `app.at` 4 处（含 `SrcEdit`、切页）及 `regen-vue.mjs` `watch([active_key, active_rev])` 中的 `.OutlineRefresh()` 守卫为 `if (.store.outline_open || .store.read_mode)`。经核 `app.at` 中 `ActOutline`（L4699）、`ActModeRead`（L4685）与 `ActReadModeToggle`（L4692）在打开大纲或进入阅读模式时均显式调用 `.OutlineRefresh()`，故大纲面板关闭时避免 1 MiB 同步全量解析卡死且打开大纲/阅读模式时即时刷新无退化；本审复跑 `--plan 051`（`051-v02-typing-and-1mib` 26/26，9,217 ms）全绿。
5. **`DEF-057-10`（P1 · `src/front/editor_store.at:2060,2356`）**：`.DraftForceDrain` 与 `.SaveSeq` 内联排空补充 `.tabs[...].draft_state != "sending"` 守卫，防止已有草稿检查点在途时并发双发 `draft_checkpoint` 造成乱序回执与孤儿草稿，严格恢复 PLAN-045 单在途排水不变量；本审复跑 `045-v02-store`（68/68）全绿。
6. **`DEF-057-12`（P1 · `src/front/editor_store.at:2259`）**：`.SaveSeq` 的 `quit_mode == 0` 只读门由 `.read_mode || .preview` 补全为 `.read_mode || .preview || .active_ro != ""`，使不可解码非 UTF-8 文件在 Store 门即拒绝写入、自增 `.writes_refused` 并输出 `save-refused: read-only`；本审复跑 `043-v02-store`（76/76）全绿。

### 4.2 6 项上游/测试漂移对齐核验（确认保留原始断言意图）

- **`DEF-057-01/02`（`auto-ui` `14f3b636`）**：`002_markdown/input.expected.vue` 同步 PLAN-046 新增 `:doc-links="false"`；`core/mod.rs` 对齐 PLAN-048 空缓冲安全剪切契约（空缓冲不标记脏标、有选区时按剪贴板结果断言），消除 panic 污染全局锁；`autodown_render.rs::renders_inline_image` 对齐 PLAN-054 外链零联网拦截占位卡片并断言 `alt`、URL 与拦截说明三项核心信息，断言反而更强。
- **`DEF-057-07/08/09/11`（`auto-jade` `ca06812`）**：仅补充 PLAN-049/053 新增宿主机无头垫片函数与 `read_source_versioned` 桩；将旧侧栏类名 `.w-56`/`.w-72` 同步为 PLAN-056 `.jade-left-sidebar`/`.jade-right-sidebar`；对齐 PLAN-052 三模式预览探测与 PLAN-053 只读复制/全选可用及锚点提示；将 `043/050/053/056` 硬编码二进制与跨工作树路径改为动态定位；为 `046`–`053` 注入隔离 `AUTO_JADE_DATA_DIR` 消除宿主机污染；`043/v02-store.test.mjs` 第 3 段保留「严禁调用旧 `write_wiki`、保存失败时脏标保留且磁盘零修改」核心安全断言并适配 PLAN-044 后路由至 `write_source_versioned` 的现行契约。未发现删减或弱化原断言意图的改动。
- **`ca06812..36c856f` 附带 2 行测试修正**：`v02-v03-v05-audit-integrity.test.mjs` L126 将 `finalRun.totals.{failed,executed}` 对齐为 `editor-check.mjs` 实际输出的 `finalRun.summary.{total_failed,total_executed}`，并在 `36c856f` 上重新冻结且整套重跑了 `final-run.json`。

## 5. 本会话实测记录（2026-12-25）

环境：Linux ARM64（`6.11.0-1014-nvidia`），Node `v24.24.0`（`/usr/lib/chatgpt/resources/node`），`CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-057/target`。

### 5.1 PLAN-057 自身定向门与 `--list`

| 命令 / 用例 | 实测结果 | 断言（实测 / 下限） | 耗时 | ≤10s |
| --- | --- | --- | ---: | --- |
| `--plan 057` · `057-v01-inventory-and-final-gate` | **PASS** | 16/16（≥16） | 324 ms | 是 |
| `--plan 057` · `057-v04-candidate-and-rollback-freeze` | **PASS** | 14/14（≥14） | 792 ms | 是 |
| `--plan 057` · `057-v02-v03-v05-audit-integrity` | **PASS** | 20/20（≥18） | 5 ms | 是 |
| `--final 057 --candidate e2e/.runtime/default-editor/057/candidate.json --list` | **PASS（exit 0）** | 10 工件 SHA-256 + 四仓 HEAD + 109 项清单 | 519 ms | 是（零窗口/零子进程） |

### 5.2 全部 6 项产品回归修复定向复跑（非全套，按 §6 抽查）

| 覆盖缺陷 | 命令 | 结果 | 断言 | 耗时 |
| --- | --- | --- | ---: | ---: |
| `DEF-057-03` | `node scripts/editor-check.mjs --plan 044`（4/4） | **PASS** | 1,007/1,007（`044-v03-backend` 63/63） | 224 / 1087 / 870 / 5661 ms |
| `DEF-057-04` + 回退 | `node scripts/editor-check.mjs --plan 050`（4/4） | **PASS** | 143/143（`050-v02-vue` 19/19、`050-v03` 39/39） | 125 / 89 / 2083 / 844 ms |
| `DEF-057-06` + 051 | `node scripts/editor-check.mjs --plan 051`（3/3） | **PASS** | 117/117（`051-v02-typing-and-1mib` 26/26） | 4735 / 9217 / 1794 ms |
| `DEF-057-12` | `node tests/default-editor/043/v02-store.test.mjs` | **PASS** | 76/76 | 257 ms |
| `DEF-057-10` | `node tests/default-editor/045/v02-store.test.mjs` | **PASS** | 68/68 | 327 ms |
| `DEF-057-05` | `node tests/default-editor/047/v02-backend.test.mjs` | **PASS** | 82/82 | 1,062 ms |

### 5.3 独立对抗篡改探针（12/12 PASS，临时目录运行完即删）

在独立 `/tmp/rev057-adv-*` 沙箱中直接对实时 `inventory.json` 与 `candidate.json` 副本施加 12 项篡改与参数越界探针，全部按预期退出：
1. `--plan 057 --final 057 --candidate ...` → exit 2（互斥拒绝）
2. `--plan 057 --candidate ...` → exit 2（普通模式禁传 `--candidate`）
3. `--plan 057 --report ...` → exit 2（普通模式禁传 `--report`）
4. `--plan 057 --list` → exit 0（仅列 3 项本计划用例，绝不进入 `--final`）
5. 替换 `auto-jade-pnpm-lock` SHA-256 并重算候选指纹 → exit 2（实时磁盘 `SHA-256 mismatch` 捕获）
6. 仅篡改 `candidate.fingerprint` → exit 2（`fingerprint mismatch`）
7. 删除 `rollback['.md']` 并重算指纹 → exit 2（`rollback['.md'] is missing`）
8. 删除 `rollback['.ad']` 并重算指纹 → exit 2（`rollback['.ad'] is missing`）
9. 从 `inventory.json` 删除 `scripts/gate.mjs` → exit 2（`missing required legacy entry`）
10. 在 `inventory.json` 复制 `041-v03-selector` → exit 2（`duplicate inventory id`）
11. 冻结后直接改写磁盘工件字节（不改清单） → exit 2（`SHA-256 mismatch`）
12. 在模拟 `tests/default-editor/041/cases.json` 注入未登记用例 `041-phantom-unlisted` → exit 2（`omits live registered case`）

## 6. 冻结文档增量核查（SD-01）

- `supersedes_spec_components`: `["docs/specs/release-readiness.md"]`（新增 §9 `完整回归、候选冻结、缺陷闭环与分格式默认关联门禁（PLAN-057 · SD-01）`），四条契约（受限最终模式隔离、单候选冻结与双后缀回退前置门、缺陷闭环单候选重跑、真实作者试用诚实门与分格式签署）与 `scripts/editor-check.mjs`、`freeze-candidate.mjs`、`default-editor-final-report.md` 实际行为完全一致。
- `new_spec_components`: `[]`；`touched_goals`: `["docs/analysis/2026-12-22-default-editor-roadmap.md#plan-057"]`（待 T-07 合并时随架构支持范围与路线表同步落地）。
- legacy `specs.json` 零写入。

## 7. 发现与非阻断观察

**无阻断发现。**

### 非阻断观察（供 T-07 merge 知悉）
- **O-1（low · 残留后台进程）**：本审 `ps`/`ss` 巡检发现一个遗留自 work `16:53` `verify-sweep` 的后端进程（`pid=4007067`，`/home/zpm/autostack/.wt/jade-057/auto-lang/target/generated-consumers/d89cfed5/debug/auto-jade-c2113bfc-back`，监听 `127.0.0.1:9519`）。不影响本次回归结果与端口（044/050/051/057 均绿），建议 T-07 清理工作树前顺带终止。
- **O-2（low · 纯文档评审提交后实时 `candidate.json` 的严格 HEAD 校验）**：`e2e/.runtime/default-editor/057/candidate.json` 严格绑定于受审实现提交 `36c856f`（与其 `final-run.json` 指纹 `ffb777a5...` 一一对应）。本审提交纯文档 review commit 后，`auto-jade` HEAD 将前移 1 个文档提交；这是受限门禁按设计识别任意 HEAD 漂移的预期行为（`artifact_fingerprint = ff660993...` 仍证明代码与 10 项构建产物零变化）。T-07 合并后在无 `e2e/.runtime/default-editor/057/candidate.json` 的干净主分支检出上运行 `--plan 057` 会走 `v04` 静态回退分支通过；若需在后续外部桌面/试用放行窗口再次执行 `--final 057`，须先重新运行 `freeze-candidate.mjs` 冻结新候选。
- **O-3（low · 外部只读参照仓 `auto-os` 工作区状态）**：`candidate.json` 诚实记录了外部只读参照仓 `/home/zpm/autostack/auto-os` 处于 `spark-desktop-parity`（`dirty: true`）并附带 `main_commit: 758502029b9ec663077746a2520533f4e6e6b9bf`（`050-v03` 读取 `main:apps.manifest`）；四主仓（`auto-jade`/`auto-ui`/`auto-down`/`auto-lang`）全部 `dirty: false`。

## 8. 挂起关闭门禁与剩余限制

- **T-07（merge · AC-07）**：由 merge 阶段核对实际合入提交（`auto-jade`、`auto-ui`；`auto-down`/`auto-lang` 0 提交无需合并），清理工作树及 O-1 残留进程，更新 `docs/ARCHITECTURE.md` 已支持范围与 `docs/analysis/2026-12-22-default-editor-roadmap.md#plan-057`，归档 PLAN-057。
- **开放外部放行门禁（决定未来何时可由“暂缓默认切换”升级为“建议默认”，非本轮代码/测试缺陷）**：
  1. **T-03 / AC-03**：至少 5 位真实作者在隔离副本上对同指纹冻结候选连续 10 个工作日自愿试用（覆盖 `.md` 与 `.ad`，源码与富文本）并回填实名/编号试用台账；
  2. **真机桌面 `--desktop-only`（35 项）与跨平台实测**：物理 Linux X11（23 AV + 12 Vue）、物理 Wayland 与 Windows 真机的双击冷暖拉起、原生 `rfd` 对话框、IME 与逐后缀实机回退验证。
