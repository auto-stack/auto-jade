# PLAN-047 独立终审（T-04 · AC-04）

- plan_id: PLAN-047 · plan_revision: 2 · feature_name: 保护改名、移动、回收站和链接改写
- review_scope: **final**
- verdict: **pass**（AC-01..AC-03 由本审复跑的已提交用例与自设探针共同实证；规范增量与实际行为一致；无未解决实现缺陷）
- 审阅日期：2026-12-25
- reviewed_commit：**`18827d2`**（`18827d292ab6c3258579d0fca9c7bcf9d8135452`，单一实现提交，父 = 基点 `443ebc2`）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（ZCode subagent，独立上下文，与实现/work 会话分离），仅对已提交树做只读复核；未修改任何实现或测试文件。本审写入仅两件：本评审文档与计划 §9 复审回执（documentation-only 提交）。
- 本会话亲测（非复用）：
  - **实现提交 diff 全量审读**：`src/back/ranges.at`（702 行，逐行）、`src/back/xfer.at`（323 行，逐行）、`src/back/lifecycle.at`（2063 行重写，逐段：方案记录、`lc_link_edits`/`lc_wiki_new`/`lc_md_new`、十类方案函数、`lc_execute`、`lc_commit_impl`、`lc_preview_impl`、`lc_raw_*` 受检适配、bundle 入口）、`api.at`/`wsys.at` diff、`editor_store.at` 与 `app.at` diff（十个受检入口逐块比对）。
  - **无头选择器实跑**：`node scripts/editor-check.mjs --plan 047` → **4/4**，逐案数字见 §4.2。
  - **自设探针实跑**（不在已提交用例内，§5）：同一预编译后端 HTTP 直驱，5 组 39 项断言全过——同行行内代码/转义与真链混排、.md 缩进代码两分支、CJK 改名逐字节区间、跨目录 `../` 双向重算、新增文档致 stale 的工作区快照、deldir 中途 kill 后重启恢复。
- 复用证据（如实标注）：制备物（生成后端二进制、`gen/front/vue`）为 work 预生成，本审仅按 mtime 与 sha256 核对新鲜度（§2），未重建；work 回执数字与 §4.2 互证一致。
- 未运行：原生 AV 轨（047 未设 AV 用例）、全量 gate、完整 UI 矩阵、历次计划累计回归（§6 测试设计与 046 先例均禁止）；032 的 vm 臂矩阵/probe/e2e 未重跑（work 回执已如实列为未验项）。
- 机器占用：实跑时 load 8.1–8.6（`/proc/loadavg` 实测），无他案争用本审端口（9487–9499/4781 开跑前 `ss` 核空）；收尾核无残留后端/Vite 进程。

## 2. 基线冻结

工作树 `/home/zpm/.codex/worktrees/jade-047/auto-jade`，分支 `codex/jade-047-safe-workspace-mutations`，基点 `443ebc2`（= 本地 main 顶，含 045/046 归档）。审阅起止各核一次：`git status --porcelain` 始终为空（`.results/`/`.runtime` 在 `tests/default-editor/047/.gitignore`，不入库）；HEAD 与 `18827d2` 逐字节一致；日志恰为 `443ebc2 → 18827d2` 两点一线。

| 仓 | 角色 | HEAD | 状态 |
| --- | --- | --- | --- |
| auto-jade | 受审仓 | **`18827d2`** | 干净 |
| auto-lang（`cc0bf62a64`） | 只读依赖（供目标目录与生成后端） | `cc0bf62a64` | 干净，零改动（work 回执「无需改动」属实） |
| auto-ui（`313ec2cb`） | 只读依赖 | `313ec2cb` | 干净，零改动 |
| auto-down（`9805c15`） | 只读依赖 | `9805c15` | 干净，零改动 |
| auto-web（`f5ea253`）/ auto-parser（`c72274c`） | 只读依赖 | 同回执 | 干净，零改动 |

- 制备物身份：后端 `auto-lang/target/generated-consumers/78812506/debug/auto-jade-0fb0a84a-back`，mtime 12-25 12:37 晚于最晚 back 源 `lifecycle.at`（12:36:56），sha256 前缀 **`e1c554c9`** 与 work 回执逐字一致——本审与 work 用的是同一二进制；`lib/backend.mjs` 对早于 `src/back/*.at` 的二进制以具名 preparation failure（exit 3）拒绝，用例体内无编译路径。
- 语义基线：PLAN-047 r2（`docs/plans/archived/047-safe-workspace-mutations.md`（评审时位于 `docs/plans/047-safe-workspace-mutations.md`））§5 设计、§6 验证表、§7 验收标准；§9 回执声明的三项偏差逐一核实（§6.3）。

## 3. 验收 → 证据映射

### 3.1 AC-01（work，V-01）引用保持正确，示例与未选区域逐字节不变 — **通过**
- **切分与扫描单点 `src/back/ranges.at`**：`split_regions` 把整份原文切成明/暗交替区（frontmatter、``` /~~~ 围栏、.md 缩进代码、行内代码、`\` 转义为暗区）；`regions_bad` 对未闭合围栏返回不定态，调用方拒改整份文件。偏移全按 UTF-8 字节（`cw`/`blen`/`find` 字节口径，文件头注释与实现一致）。`scan_wiki`/`scan_md` 只在明区取地址区间（`[astart,aend)` 只盖地址，显示文本、标题、锚点不进区间）；`apply_edits` 逐条核对区间内仍是旧字节，不符即 `range-mismatch` 拒绝。
- **改写决策 `lifecycle.at`**：`lc_wiki_new` 只改唯一解析到被迁移文档的地址（别名指向不动、多解且含被改文档即 `ambiguous-link` 问题行、仅移动裸名不动）；`lc_md_new` 按来源/目标**新旧目录**重算相对路径（`lc_relpath` 折叠公共前缀），保留 `./`、`<…>`、锚点，外部与 `/`、`//` 绝对地址不动，带 `%` 的无法定位地址记 `unresolved-link`；被迁移文档自身链接同样重算（`lc_link_edits` 对 moves 前路径的文档也扫描）。`.md` 字面双链不进链接面（`.md` 只跑 `scan_md`，v01 断言 `M.md` 索引为 0）。
- **落盘路径**：`lc_apply_file` = `fs.versioned_read` → `apply_edits`（旧字节复核）→ `fs.versioned_write(ver,"replace")` → 整读回与写入内容比对，四步任一不符即具名失败。
- **证据（本审实跑 60/60）**：预览区间套用旧字节 == 磁盘逐字节（对每个改写文件 `applyEdits(before)===read`）；围栏/行内代码/转义/别名/标题锚点/无关文档逐字节不变；`sub2/Other.ad` 零变；被移动文档自链跟随；`link_index` 重解析全部存在。本审探针补充：同行「行内代码 + 转义 + 真链」只有真链改（P1）；.md 缩进代码块（空行后导）不改、紧贴段落的 4 空格行按正文改（P1）；CJK stem 改名（笔记→摘要）区间逐字节正确、别名不动（P2）；`a/b/Doc.ad → x/` 四文件 `../` 双向重算且索引全可解析（P3）。

### 3.2 AC-02（work，V-02）过期计划无法提交，无关文档不受影响 — **通过**
- **基线闭环 `lifecycle.at`**：`lc_basis` = `F<count>*<rel 清单>*<指纹清单>`，域 = workspace 文档 ∪ `.trash` 条目 ∪ 变更域逐件（`lc_finish` 补迁移两端、回收端、改写文档指纹）。`lc_commit_impl` 先 `recover_run()` 再重算同一份方案，`p.basis != s0` 即返回 `stale`，**比较之前零写**。`lc_raw_*` 旧端点改走 `lc_raw_impl`（分析后同调用内立即执行，无 plan/commit 间隙，同样过守卫与核验迁移）——旧 API 不能绕开受检提交属实。
- **提交前阻断**：同名歧义（`ambiguous-link` 整笔拒）、大小写冲突（`lc_target_check`/`lc_case_conflict`，仅大小写改名、折叠碰撞、目录三择同拒）、脏页（032 LcGate 在预览之前，v04 断言无弹层直阻）、目录合并无选择（`choice-required`）、移入自身（`into-self`）、混合目录（`non-document-in-dir`）、未知策略（`invalid-choice`）——全在 `lc_build` 阶段，零写面。
- **证据（本审实跑 82/82）**：改引用文件后提交 → `stale` 且快照逐字节零变、无日志、源在、目标未建；改目标本身同判；重新 plan 后提交成功且覆盖追加行；歧义裸链拒并点名文件与链接、qualified 链接放行；skip/overwrite/both 三择各与预览逐项一致（目标保留/入桶、源入桶/旁置 `A--1.ad`）；`move_dir` 裸 merge 布尔不再合并；裸链同时指向冲突双方整笔拒；旧端点 rename/move/delete/restore/purge 全走受检路径、拒时返回 `""` 且源不动。本审探针补充：**新增一份无关文档**（改变工作区成员数）同样使旧基线 stale，工作区除外部新增外逐字节零变、无日志（P4）。

### 3.3 AC-03（work，V-03）无最后一份有效内容丢失，无虚假全成功 — **通过**
- **核验迁移 `src/back/xfer.at`**（逐分支审读）：`xfer` = 源存在 → 源 sha 复核 → 目标不存在（含建父目录后复查）→ **先写操作日志** `.auto-jade/lc/<n>.rec`（src/dst/sha）→ 同卷 `fs.rename` 并读回核对 sha（失败落复制路径：读源 → 写目标 → **全文读回比对** → 失败即删坏副本、删日志、源原封）→ 复核源 sha 未变 → 才删源 → 删日志。失败全部具名（source-missing/source-changed/target-exists/verify-failed/delete-failed/journal-failed），删源之前目标必已验证——**源永不先于已验证副本删除**。
- **recover 决策 `recover_one`**（逐分支审读）：目标=核验副本+源无 → `already-done`；目标=核验副本+源在 → 删源 `resumed`；源中断后被改 → `kept-both`（两份都留、日志清）；目标非核验副本 → `needs-manual`（不覆盖，记录留人）；两份皆无 → `missing-both`；只余源 → `aborted`（未写入，重新发起）。**只删「已有核验副本」的源，从不写目标**——`recover_run` 在每次 commit 之前、启动时、partial 回执后触发（`lifecycle.at::lc_commit_impl` / `app.at` boot `LcRecoverRun` / `LcAfterCommit`）。
- **执行器防虚假全成功 `lc_execute`**：迁移/回收失败即 `stop`（后续对跳过）；除 `delete-failed`（目标已是核验副本）外的失败置 `broken` → **全部链接改写跳过**，回执记 `links-deferred:<n>`——不留指向不存在文档的改写链接；任何 errs → `status=partial`，永不报 ok。
- **证据（本审实跑 68/68）**：同尺寸错字节与短写：坏副本当场删除、源逐字节原封、`verify-failed:T.ad*links-deferred:1`、partial、无日志残留；删源失败：两份并存 + 一条日志 + 同方案链接改写照常（目标已在），重启 `lc_recover` → `resumed` 并清日志；中断后源被改 → `kept-both`，源仍是普通文档可再操作；目标被外改 → `needs-manual` 不覆盖、记录留存；进程 SIGKILL（写副本与删源之间）→ 重启后日志在、恢复续完；恢复后第一笔提交按序先跑恢复 → 基线过期 → `stale` 零写，重发成功；restore 同族（中断不报成功、恢复续完）；restore_all 冲突条目如实 `restore-rejected`、其余照常、partial。本审探针补充：**deldir 两文件中途 SIGKILL** → 重启恢复续完在途对、未动兄弟文件原位原内容、两份最终全部入桶且内容完好（P5）。

### 3.4 AC-04（review）独立核验 — **本文**：AC-01..AC-03 全部独立复核（实现逐行审读 + 本会话 4 案复跑 + 5 组自设探针 39 断言）；无未解决实现缺陷。发现见 §6（无阻断项）。

### 3.5 前端十入口与 store 策略机（AC-02 前端面）— **通过**
- `app.at`：十个受检入口（RenameGo/MoveGo/DeleteGo/DelDirGo/RenDirGo/MoveDirExec/LinkifyGo/TrashRestore/TrashRestoreAll/TrashPurgeGo）各含**同一形态三块**（diff 逐一比对，10×`show_imp`、10×reject→弹层、10×`LcAfterCommit`）：verdict=ok 后先 `lc_impact_b` 弹影响面；确认 = 记 `lc_confirmed` 后**入口重入**（重新 plan → 门 → 漂移），重算基线与预览时 `lc_prev_basis` **一致才提交**，不一致则 `LcImpactChanged` 重列新预览、确认位复位——不沿用旧预览、不盲写；被拒方案（verdict=reject）进弹层显示原因且无确认钮；提交后 `LcAfterCommit` 在 partial 时跑恢复；boot 时 `LcRecoverRun`（后端缺席容错不炸启动）。
- `editor_store.at`：`LcImpact/LcImpactChanged/LcImpactConfirm/LcImpactCancel` 策略机（确认位、prev_basis、changed 位、取消清态零提交）；`lc_kind/a/b/c` 提前到 verdict 判定前持有（被拒方案也可重入）；行集渲染 M/D/E/P。
- 证据（v04，38/38）：启动即恢复上次中断迁移（含树刷新）、改名先弹层且列出移动与三条改写、取消零写逐字节、确认后落盘与预览一致、预览后外改 → 重列含新增链接的新预览并前置提示、被拒显示 `target-exists` 无确认钮、删除先预览、脏页在预览前阻断并点名文档。其余六入口与本审 diff 比对同构（同一内联块复制），未逐口跑 UI 用例（§7 如实记录）。

### 3.6 工作边界与回执准确性 — **相符**
- 改动恰为任务书清单 13 文件（diff 核对）；五个依赖仓零改动、零未提交内容。
- §9 回执三项偏差逐一核实：(1) `rewrite_links`/`move_file` 系上游命名占位，实际落在 auto-jade 自有 `ranges.at`/`xfer.at`，auto-lang 无需改动——属实；(2) 预览语义改为「只展示、确认后重入重析、基线一致才提交」——与 app.at 实现及 v04 断言一致；(3) 平台原语静默失败、全部改读回核对——xfer.at/lc_apply_file 确如此实现。
- legacy `specs.json`：提交内与全树均无（find 核实）；`supersedes_spec_components` 与实际改动相符，`new_spec_components` 为空属实。

## 4. 实测记录（本会话亲跑，2026-12-25）

### 4.2 选择器实跑（命令、数字与耗时均为本次实测）

命令：`AUTO_JADE_047_BACK_BIN=<§2 二进制> /usr/lib/chatgpt/resources/node scripts/editor-check.mjs --plan 047`（node v24.24.0）→ **4/4 PASS**，总墙钟 13.1 s。

| 用例 | 结果 | 本体 wallMs（本次 / work 提交值） | ≤10s |
| --- | --- | --- | --- |
| `047-v01-backend` | 60/60 | 164 / 175 | 是 |
| `047-v02-backend` | 82/82 | 1019 / 1055 | 是 |
| `047-v03-backend` | 68/68 | 1717 / 1742 | 是 |
| `047-v04-vue` | 38/38 | 7678 / 7560（prep 另列：本次 218 ms） | 是 |

- 与 work 回执逐案数字互证一致（±~120 ms 噪声）；`cases.json` `expected_assertions` 与实跑逐案相等（60/82/68/38）；零断言不记通过（recorder 强制）。
- v04 本体 7.7 s 接近 10 s 上限：README「已知限制」已如实声明（机器更慢需拆分），启动（后端/Vite/Chromium）均在 prep 另列。判定**可接受**——本审负载下仍余 2.3 s 裕量，且无隐式构建。
- 收尾核对：无残留 `auto-jade-*-back`/`vite` 进程，端口全释放。

## 5. 独立探针（本审自设，不在已提交用例内）

驱动：同一预编译后端（HTTP 直连 `lc_plan_b`/`lc_commit_b`/`lc_impact_b`/`link_index`/`lc_recover`/旧端点），临时工作区在 `/tmp`（不入库），脚本存 `/tmp/plan047-review/probe.mjs`。**39/39 断言通过**。首轮 6 处失败经查全部为本审探针自身预期错误（`T.md` 链接指向不存在的文件、`.md` 字面双链本就不改、锚点/`./` 按设计不进地址区间、`a/b→x` 上移一级只需一个 `../`），修正预期后全绿——修正过程本身即对「不存在的目标不改写」「锚点不动」「相对路径精确重算」三条规则的定向反例验证。

| 组 | 场景（已提交用例未覆盖的部分） | 结果 |
| --- | --- | --- |
| P1 | 同一行「行内代码 `` `[[T]]` `` + 转义 `\[[T]]` + 真链 + 带锚双链」混排：只有真链与锚前地址改、锚文本保留（编辑行恰为 `T>U` 两条）；.md 缩进代码块（空行后导）不改，紧贴段落的 4 空格行按正文改 | 通过 |
| P2 | CJK stem 改名（`笔记.ad`→`摘要`）：多字节前缀下的预览区间逐字节命中原地址（UTF-8 偏移）；wiki/显式/`./`+锚改写、frontmatter 别名不动、自链跟随 | 通过 |
| P3 | 嵌套移动 `a/b/Doc.ad → x/`（目标目录预先存在）：来源侧三目录 + 被移动文档自身共四处地址按各自目录重算（`../x/`、`x/`、`../a/`），`link_index` 重解析全部存在 | 通过 |
| P4 | 计划后**新增**一份无关文档 → 旧基线提交 `stale`，工作区快照（hex 级）除外部新增外逐字节零变、无日志；重发成功 | 通过 |
| P5 | `deldir` 两文件中途 SIGKILL（核验副本已落、删源前）：重启后 `lc_recover` → `resumed` 续完在途对；未动兄弟文件原位原内容；第二笔 deldir 补完；两份入桶内容逐字节完好 | 通过 |

## 6. 发现

**无阻断发现。** 独立探针与复跑用例均未复现数据丢失、虚假全成功、错误改写或过期提交。

### 非阻断观察
- **O-1**（low · 覆盖面）：`recover_one` 的 `already-done`/`aborted`/`missing-both` 三分支无已提交用例覆盖（对应「删源后、删日志前」「写日志后、写副本前」两处极窄窗口与双份皆失场景）。代码逐行审读成立且与 document-lifecycle §6「恢复」行逐项一致；主路径（resumed/kept-both/needs-manual）已由 v03 断言。后续如扩 047 用例可补一条窄窗口注入，不阻断本案。
- **O-2**（low · 覆盖面）：wiki-link-navigation §6「不碰的区域」列有**缩进代码**，已提交用例未含此形（V-01 输入清单亦未列）；本审探针 P1 已双向验证（空行后导 = 暗区不改；紧贴段落 = 正文改），行为与 `ranges.at::split_regions`（仅 `md` 启用缩进规则）一致。建议 merge 后如修订规范保持现状即可，无需动作。
- **O-3**（low · 仅注释）：`src/back/wsys.at` 新增 `doc_aliases` 插在 `trash_list_json` 的文档注释块与其函数体之间，致原属 `trash_list_json` 的末三行注释现贴在 `doc_aliases` 头上。纯注释错位，无行为面；后续触笔可顺手归位。
- **O-4**（low · 纵深防御未直测）：提交期逐条「区间内不再是旧字节」的 `edit-conflict`/`edit-mismatch` 分支无直接用例——基线复核（stale）已在其前拦截外部变化，该分支属第二道防线；其成功路径在每个改写用例中均被执行（`apply_edits` 恒跑）。
- **O-5**（info · 已声明）：`047-v04-vue` 本体 7.7 s 接近 10 s 上限（README 已声明慢机需拆分）；本审实测仍全绿，判定可接受。

## 7. 剩余限制（沿回执与 README 如实保留，非本审新增）

- 跨卷迁移未在真实跨卷环境验证（无此环境）；复制路径由 `AUTO_JADE_LC_FAULT=no-rename` 强制，故障注入覆盖错字节/短写/删源失败/中途 kill。
- 原生 AV 轨未跑 047 用例（与 Vue 轨共用同一组 handler 与 store 消息，本审以 diff 比对十入口同构代替）；032 的 vm 臂矩阵、probe 与 e2e 未随本案重跑。
- `needs-manual` 记录留 `.auto-jade/lc` 由人处理；恢复结果仅在控制台列出，无专门恢复面板。
- 恢复后的第一笔提交固定返回 stale（设计使然，v03 断言；前端重发即可）。
- v04 只直跑 rename/delete/启动恢复/脏页四弧；其余六入口为同构内联块（diff 比对），未逐口 UI 直跑。
- 未运行全量 gate、完整 UI 矩阵或历次计划累计回归（PLAN-057 T-05 才执行）；未重建任何制备物（新鲜度按 mtime+sha256 核对）。

## 8. 冻结文档增量（受审提交内）与待办门

- **`docs/specs/document-lifecycle.md` §6（SD-01）**——逐句对实现核验，全部成立：流程行（plan→门→漂移→影响面→确认→重入→基线一致才 commit；被拒进弹层无确认钮）= app.at 十块 + v04；`lc_impact_b` 行集文法 S/M/D/E/P 与 UTF-8 字节区间 = `lc_preview_impl` + v01 逐字节；取消零写/变更重列/stale 零写 = v02/v04 + 探针 P4；核验迁移六步与六种具名失败 = xfer.at 逐分支 + v03；「无最后一份丢失」行（坏副本当场删、delete-failed 两份并存、`links-deferred`、partial 不报全成功）= v03 逐断言；恢复七种判定与「只删已有核验副本的源、从不写目标」= recover_one + v03；基线域（workspace ∪ .trash ∪ 变更域）= `lc_basis` + 探针 P4；旧原始 API 受检通道与 `merge` 布尔失效 = api.at/lc_raw_* + v02；目录三择与裸链双指拒绝 = v02。已知边界四条与实情相符。
- **`docs/specs/wiki-link-navigation.md` §6（SD-02）**——逐句核验成立：只改地址字节、显示文本/标题/锚点/frontmatter 不变、`.md` 字面双链不改 = v01 + 探针 P1；双链规则（stem 变才改裸名、别名不动、qualified/显式跟随）= v01/v02；标准链接双向重算、`./`/`<…>`/锚点保留、被迁移文档自链按新目录 = v01 + 探针 P2/P3；不碰区域（围栏/缩进/行内/转义/frontmatter）= v01 + 探针 P1（缩进为探针补盖，见 O-2）；拒绝规则（未闭合围栏、`ambiguous-link`）= v01/v02；提交一致性（逐条旧值核对、版本化写、读回、迁移未落位不改写）= `lc_apply_file`/`links-deferred` + v03。
- 规范、架构已支持范围与路线表本行的据实更新留 T-05（merge）——计划 §5 既定，非缺漏。
- **merge（T-05）待办门**：① 归档版本与受审版本一致（本审提交为 documentation-only，实现仍是 `18827d2`）；② 沉淀 §5 规范/架构/路线行；③ 045/046/047 合入顺序核验与关闭回执；④ 交接 048。
- 本审提交：`docs/reviews/PLAN-047-review.md` + 计划 §9 回执（documentation-only 单提交）。

## 9. 结论

`reviewed_commit` **`18827d2`** 满足 AC-01..AC-03：已提交 4 用例 248 断言本审复跑全绿（§4.2），5 组独立探针 39 断言补充盖住同行混排、CJK 字节区间、跨目录 `../`、成员变化 stale、deldir 中途崩溃五个新角（§5）；两项规范增量逐句成立（§8）；§9 三项偏差声明与实现相符；legacy `specs.json` 未写。verdict = **pass**，计划置 `status: reviewed`、`current_step: 4`、T-04 勾选，交 T-05（merge）执行归档与沉淀。
