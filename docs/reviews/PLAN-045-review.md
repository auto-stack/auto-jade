# PLAN-045 独立终审（T-04 · AC-04）

- plan_id: PLAN-045 · plan_revision: 2 · feature_name: 消除标签竞态，按已保存修订结算草稿
- review_scope: **final**
- verdict: **pass**（AC-01、AC-02、AC-03 全部独立复核通过；无未解决的实现缺陷；4 项非阻断观察见 §5。合并待办门见 §7）
- 审阅日期：2026-12-25

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（ZCode subagent，独立上下文，与实现/work 会话及内预审会话分离），仅对已提交树做只读复核；未修改任何实现、测试或计划文件。本审只新增本文档一个文件。
- 本会话亲测（非复用）：
  - **全部改动 diff 逐文件审读**（`git diff 7568cff..HEAD -- src docs/specs`：`editor_store.at`、`drafts.at`、`api.at`、`app.at`、两份规范增量；`git show 313ec2cb` 全文）——含每个公共入口：`tab_ident`/`tab_is_external`、`.Open`（在途册＋焦点序号）、`.SaveSeq`/`.SaveSeqNext`/`.Save`、`.QuitSaveClose`（链＋链尾重查）、`.CloseTab`/`.ConfirmKeepClose` 排水门、`d_alloc_ext`/`d_ckpt`/`d_settle`（双端上界＋拒写具名）/`d_scan`（settle_erev 门）、`draft_alloc_ext` API、退出/关闭确认层两行布局、库外恢复副本标题。
  - **无头选择器实跑**：`node scripts/editor-check.mjs --plan 045` → **5/5**（§4.2）。
  - **桌面选择器实跑**：`--desktop-only`（DISPLAY=:99，XTest/Playwright；未触碰其他显示号）→ **4/4**（§4.2）。
  - **自写反向探针两份**（落 `/home/zpm/autostack/plan-artifacts/plan-045/review-scratch-final/`，不入库）：`probe-ac01.mjs`（16 断言，经 `lib/host.mjs` 加载真实生成 EditorStore，受控 hold/release）与 `probe-ac23.mjs`（24 断言，经 `lib/backend.mjs` 打真实编译后端，真实磁盘记录）——全部通过（§3 各 AC 小节引用）。
  - 制备物身份按 mtime 核对（§2）；`c7200b7` 修复内容按 `git diff 405cc68..c7200b7` 逐 hunk 核对（§5 O-2）。
- 复用证据（如实标注）：work 的制备构建本体（生成 Vue 工程、生成 Rust 后端、auto-ui-tool）为 work 预生成，本审仅按 mtime/新鲜度核对未重建；work 已提交证据 `/home/zpm/autostack/plan-artifacts/plan-045/evidence/`（两份 log、15 个 results JSON、5 张截图）的逐案数字单独列于 §4.2 对照列，未并入本审实测。内预审（`review_scope: internal`）的桌面 4 案复用其提交证据，本审不重复其结论，仅核对其修复提交 `c7200b7` 的实际内容。
- 未运行全量 gate、完整 UI 矩阵或历次计划累计回归（Plan §6 禁止；完整套件归 PLAN-057 T-05）。
- 机器占用（§4.1）：开跑时 load 2.62/20 核（另一代理的 `cargo build --offline -p ace-aac-syntax-conformance` 在跑），无 heavy nextest/rustc 群；`:99` 上无 AutoJade 窗口（`xwininfo -root -tree | grep 玉简编辑` = 0）；端口 9458/9468/4579 空闲。无头先行、桌面随后，全程未等待、未触发任何构建。

## 2. 基线冻结

工作树根 `/home/zpm/.codex/worktrees/jade-045/auto-jade`；审阅起止各核一次，树始终干净（`git status --porcelain` 空；`tests/default-editor/045/.results/`、`.runtime/` 均在 `.gitignore`）。

| 仓 | 分支 | 基点 | 受审提交（reviewed_commit） | 树状态 |
| --- | --- | --- | --- | --- |
| auto-jade | `codex/jade-045-tab-save-and-draft-recovery` | **`7568cff`**（main，含 PLAN-046 归档） | **`0785af0`**（实现止于合并提交 `74512de`；`9720c3b`/`0785af0` 为 docs-only——`git diff 74512de..HEAD -- src tests gen scripts` 为空，实测） | 干净 |
| auto-ui | `plan-045-dev` | `918d2648`（auto-ui master，含 046 的 `623c6138`→`918d2648` 变基等价） | **`313ec2cb`**（父 = `918d2648`，实测；提交者时间 2026-12-25 01:53:25） | 干净 |
| auto-lang / auto-web / auto-parser / auto-down | 只读依赖 | `a67b9d0c9e` / `f5ea253` / `c72274c` / `c4c9e89` | 无改动（`git log -1` 实测与 §9 回执一致） | — |

- 提交链与 §9 回执一致：`2d65f40`（r2 计划入树）→ `dd1bae4`（规范标签身份、在途打开去重、共用保存链）→ `41e5049`（有界草稿结算、库外草稿库）→ `5200a67`（退出提示两行布局、桌面用例）→ `87ed28c`（SD-01/SD-02、清单与 README）→ `405cc68`（work 回执）→ `c7200b7`（内预审 F-01..F-03 修复）→ `bab668a`（内预审回执）→ `74512de`（并入 main/PLAN-046，调用点对齐）→ `9720c3b`/`0785af0`（基线回执与入口措辞，docs-only）。
- 制备物身份（mtime 核对，2026-12-25 时间线）：生成后端 `auto-lang/target/generated-consumers/d676c66b/debug/auto-jade-d3c4876f-back`（01:53:08）晚于最晚 back 源 `api.at`（01:51:59）与 front 源 `editor_store.at`（01:51:29）/`app.at`（01:50:55）；`gen/front/vue/src/App.vue`（01:52:32）晚于上述 front 源；`auto-ui-tool`（`plan-artifacts/plan-045/target-ui/debug`，01:54:22）晚于 auto-ui 末提交 `313ec2cb`（01:53:25）。`lib/backend.mjs:31` 对早于 `src/back/*.at` 的二进制以具名 preparation failure 拒绝（exit 3）——测试体内无编译路径（§3.5）。
- 语义基线：PLAN-045 r2（`docs/plans/archived/045-tab-save-and-draft-recovery.md`）§5–§7；受审内容 = 046 合入后的对齐版（`.Open` 仍为树/链接/快开/导航各口唯一入口——`app.at` 四处 `store.Open`（3301/3379/3640/4575）实测；标签标题改用 `strip_doc_ext`）。

## 3. 验收 → 证据映射

### 3.1 AC-01（work，V-01）不存在下标漂移、串页清脏和重复标签 — **通过**
- **规范身份单点**　`tab_ident`（`editor_store.at`）：按 `/` 分段折叠空段与 `.` 段、`..` 原样、绝对路径保前导斜杠（=库外判据 `tab_is_external` 的同一形态）；只做词法折叠、不读盘、不做格式解析（046 的后缀/归属在 `.Open` 之外）。`.Open` 入口即取身份：已开页按身份激活；在途身份登记 `open_inflight`（`\u0001` 分隔），并发打开同一身份只走一次读盘、只建一页。
- **激活归属**　`open_focus`：`Open` 发起与 `TabActivate` 各递增一次；读盘收尾出在途册后仅当 `open_focus == mine` 才激活——等待期切页则页照开、留在后台，迟到读回不抢激活。失败请求不激活（不占有激活权）。
- **保存链实例身份**　`.SaveSeq` 按 `tab_uid` 快照（uid/doc_id/draft_seq/draft_erev/body/path/disk_version），`write_source_versioned` 等待后按 uid 重找实例：实例已关闭 → 回执只结算其草稿账、不改任何现存页，同路径新实例保持自身缓冲与版本基准（提示"本页需重新载入"）；实例仍在 → 只前移持久化基准（`original_body`/`disk_version`），脏标由 `body != original_body` 重算保留等待期新输入；投影仅当 `.active_uid == uid` 才同步。同实例提交在途再保存拒绝（`save_result=busy`）。Vue 轨自调用不等待 → 链式 `SaveSeq → SaveSeqNext → SaveSeq`、草稿结算内联（生成 `useEditorStore.ts` 含该链，实测 grep 通过）。
- **046 对齐**　四处 `store.Open` 直口 + `on "open-wiki-link"` 交 `.OpenWikiLink`；标题一律 `strip_doc_ext`；`.Open` 内无格式解析。
- **证据**　`045-v01-store` 65 断言（关 A/切 C/关闭重开 B 受控调度、并发双开一页、迟到读回不抢激活、同文档保存串行、关闭实例回执不落新实例）；桌面 `045-v02-vue`（Playwright 真窗）。
- **本审反例（probe-ac01，16/16 通过）**　①身份折叠先于在途去重：hold 首个 `read_source_versioned` 后以 `./b.ad` 并发打开 `b.ad`——恰一次读盘、恰一页；②空段折叠：`wiki//d.ad` 落 `wiki/d.ad` 同页、无第二次读盘、标题 `strip_doc_ext` 正确；③B 保存在途切到 C 并编辑：回执落地后 C 的 `active_body/active_dirty/active_title` 三者原样，B 页基准前移且干净（投影守卫 `active_uid == uid` 的区分性验证）；④关闭实例回执：`draft_settle` 只携带关闭实例的旧 doc_id，无 b.ad 页复活。

### 3.2 AC-02（work，V-02）旧回执不删除新稿，结算和复开能用真实磁盘证据对应 — **通过**
- **后端双端上界**　`d_settle`（`drafts.at`）：墓碑 `s<seq>.meta`（event+seq+settle_erev+link）写失败 = `err:settle-write`、零清理；写后读回复核（event/settle_erev 双字段不符即 `err:settle-verify`）；清理集逐条判定——仅 `seq ≤ 结算序号 **且** erev ≤ 结算修订 **且** erev 可解析` 的检查点整组（body/orig/meta）删除；修订更晚或 erev 无法确定的记录保留。`d_scan` 的 `settle_erev` 墓碑门把已结算修订域排除出 pending——迟到的旧修订检查点不复活（存为占号新 seq 但不进恢复清单）。
- **前端账面**　`.SaveSeq` 结算上界 = 快照序号与快照修订（`draft_settle(save_doc, save_seq, "saved", "", save_erev)`）；内存账仅当 `.tabs[k].draft_conf <= save_erev` 才清零——在途检查点落地后由排水回执把账重新认领（`045-v02-store` §2b 断言"账仍点名幸存记录、下一次保存消费它"）。`.QuitSaveClose` 汇入保存链；链尾重查全部标签——脏页或 `draft_state != ""` 一律保持应用并说明原因（等待期新输入、未结算草稿、另存取消、写入失败四路均有断言，`Process.exit` 以测试桩观察）。
- **证据**　`045-v02-store` 68 断言、`045-v02-backend` 35 断言（宽序号窄修订保留、未知修订保留且进 bad、迟到旧检查点不复活、v1 只读逐字节、SIGKILL 重启清单一致）、`045-v02-av` 14 断言（真实 `WM_DELETE_WINDOW` → 提示；取消留窗留稿；保存并退出先落盘后关窗、活动检查点全清）、`045-v02-vue` 16 断言（后端内暂停修订 1、先确认修订 2；双进程 SIGKILL 重启后清单恰提供修订 2 并恢复为副本）。
- **本审反例（probe-ac23，24/24 通过，真实编译后端）**　①旧回执（erev 界 2）配宽序号界 9：确认的修订 5 记录在盘与清单均幸存、`draft_read` 读回 B5；②墓碑完整性：目录只读拒墓碑 → 具名 `err:*`、记录原样、仍可恢复；③拒写：检查点目录只读 → 具名 err、无半写残件、既不进 pending 也不误报 bad。

### 3.3 AC-03（work，V-03）库外恢复隔离、可重试，无静默丢弃 — **通过**
- **两库分置**　`d_alloc_ext` → `x%04d`，落用户数据目录 `<data>/auto-jade/drafts/x1/`（`AUTO_JADE_DATA_DIR` → `XDG_DATA_HOME` → `HOME/.local/share` → `LOCALAPPDATA` → `APPDATA`，全缺 = ""、不回落）；绝不改被编辑文件所在目录、不在工作区留痕。检查点 meta 增 `src_kind=external`、path 即绝对来源；清单带 `ext:1`。来源守卫按库别：x 库只收绝对路径（根斜杠/盘符），d 库只收工作区相对或空——两库来源不混。
- **恢复与结算**　恢复副本直接取检查点字节（不经编辑引擎重排——auto-down 零改动属实）；副本未命名、脏、需另存；标题带来源路径（`app.at` `nm = r.name + " · " + r.path`）；来源在副本首个检查点确认后按 `recovered` 结算（墓碑 link=副本身份）。损坏末条：`d_validate` 不过进 `bad` 线索、回退上一条有效记录；拒写：body/orig/meta/墓碑四处写入均有 try/except 具名 err、无半写记录被当作可恢复。
- **v1 只读兼容**　既有 `d%04d` 记录不迁移不重写；最小 `len`-only 记录仍有效；列出与读取前后逐字节一致（`045-v02-backend` §5 树哈希断言）。
- **证据**　`045-v03-store` 44 断言、`045-v03-backend` 50 断言、`045-v03-av` 18 断言（库外编辑→数据目录检查点、SIGKILL、重启清单带绝对来源、恢复副本另存新路径、来源与同名邻居逐字节不变、副本受保护后来源检查点全消费）、`045-v03-vue` 17 断言（同弧真实 Chromium + 双进程击杀）。
- **本审反例（probe-ac23 后半，同 24 断言内）**　①`x0001` 检查点绝对路径文件：记录仅在数据目录、来源目录 `find` 前后恰一个文件、meta 含 `src_kind=external`+绝对 path、清单 `ext:1`；`draft_read` 字节 = 检查点字节；`recovered` 结算后清单消费；②互卫：x 库拒相对路径、d 库拒绝对路径（均具名 `err:path`）；③无数据目录（五环境变量全空的真实后端进程）：`draft_alloc_ext` 如实返回 ""、工作区库不受影响。

### 3.4 AC-04（review）独立核验 — **本文**：AC-01..AC-03 全部独立复核（逐文件 diff 审读 + 本会话 9 案实跑 + 40 断言自写反例探针）；无未解决实现缺陷。缺陷关闭依据：内预审 F-01..F-03 的修复核验见 §5 O-2。

### 3.5 测试纪律（≤10 s / 无隐式构建 / 准备显式）— **通过**
- 9 个新增案本体全部 ≤10 s：本审实测最大 **7417 ms**（`045-v03-av`；逐案见 §4.2）；窗口/Vite/后端启动在 `prepMs`/`prepMs2` 另列（AV 两案 10.2–10.4 s/次、Vue 两案 0.28 s），用例体只驱动与断言——排除 legitimate。
- 用例体内无 Cargo/rustc/vite build/pnpm：`lib/backend.mjs`/`lib/session.mjs` 缺制备物即具名 preparation failure（exit 3）；`session.mjs` 对残留占用端口具名拒绝复用旧服务（`ss` 检测，`74512de` 带入）；`av_drive.py` 为 XTest 驱动。`cases.json` 的 `expected_assertions` 与实跑逐案相等（65/68/44/35/50；14/18/16/17）。
- 断言非空转：全部绑定真实消费面——无头 store 案打生成 `useEditorStore.ts`（含 `SaveSeq` 链，grep 实证）、backend 案打真实编译后端的 HTTP 面、AV 案打 XTest 真窗（`wmclose`/`waitui`/`waitsign`）、Vue 案打 Playwright 真页＋真实磁盘文件字节。

### 3.6 工作边界 — **未越界**
- auto-jade：back 仅 `drafts.at`、`api.at`（新 GET 端点 + 注释）；front 仅 `editor_store.at`（保存链/身份/结算）、`app.at`（确认层两行、副本标题）；046 的 `document_catalog.at`/`wsys.at` 零改动；PLAN-044 提交原语零改动。`.gitignore` 仅补 045 两行。
- auto-ui：恰 2 文件 67 行（`ace_node_desktop.rs` +34、`iced/renderer/devtools.rs` +33），均为 CloseRequest 通道，无其他面。
- 文档：`docs/ARCHITECTURE.md` 与路线表本行**未被本分支触碰**（`git diff 7568cff..HEAD -- docs/ARCHITECTURE.md docs/analysis/` 为空，实测）——正确留给 T-05。

## 4. 实测记录（本会话亲跑，2026-12-25 02:10–02:13）

### 4.1 机器占用
开跑 load 2.62（1min）/3.50（5min）；在跑编译仅另一代理的 `cargo build -p ace-aac-syntax-conformance`（pid 2087173）一个；`:99` 无 AutoJade 窗口、测试端口空闲。无头先行（无隐式构建），桌面随后串行；全程无等待重试。跑后复核：窗口 0、`auto-jade-d3c4876f-back`/`vite.js` 进程 0、端口净——无遗留服务。

### 4.2 选择器实跑（命令、数字与耗时均为本次实测）

| 用例 | 结果 | 本体 wallMs（本次 / work 提交证据） | ≤10s |
| --- | --- | --- | --- |
| `045-v01-store` | 65/65 | 167 / 155 | 是 |
| `045-v02-store` | 68/68 | 166 / 190 | 是 |
| `045-v03-store` | 44/44 | 125 / 130 | 是 |
| `045-v02-backend` | 35/35 | 123 / 146 | 是 |
| `045-v03-backend` | 50/50 | 212 / 220 | 是 |
| `045-v02-av` | 14/14 | 4499（prep 10238）/ 4425（prep 10273） | 是 |
| `045-v03-av` | 18/18 | 7417（prep 10245+10372）/ 7410（prep 10248+10394） | 是 |
| `045-v02-vue` | 16/16 | 7365（prep 277）/ 7448（prep 287） | 是 |
| `045-v03-vue` | 17/17 | 4430（prep 290）/ 4619（prep 295） | 是 |

`node scripts/editor-check.mjs --plan 045` → 5/5；`--desktop-only` → 4/4。与 work 回执/已提交证据数字互证一致（±~90 ms 噪声，负载不同）。本次运行结果 JSON 落 `tests/default-editor/045/.results/`（gitignore，不入库）。本次运行无任何因端口残留或冷启动导致的重跑（`045-v02-av` 的冷启动重试逻辑未触发——首attempt即产生检查点）。

### 4.3 自写反例探针（本审实跑，随树制备物）
- `probe-ac01.mjs`（生成 store + hold/release 工作区）：16/16——身份折叠先于去重、空段折叠、迟到保存回执不改活动页投影、关闭实例回执只结旧 doc、046 标题辅助正确。途中记录一个非本案缺陷的轨道形态（见 §5 O-4）。
- `probe-ac23.mjs`（真实编译后端 + 真实磁盘 + 真实只读目录故障注入 + 五变量全空进程）：24/24——双端上界的宽序号窄修订反例、墓碑写拒零清理、x/d 两库来源互卫、库外零旁置文件、拒写无半写残件、无数据目录如实失败。
- 探针自身的两处初版误判（`a//a.ad` 折叠期望错、墓碑名未随结算序号）修正后全绿——实现行为两处均正确。

## 5. 发现

无阻断发现（无 F 级）。四项观察：

- **O-1**（low · auto-ui 验证面）：`313ec2cb` 无 auto-ui 本地单元测试；消费端证据 `045-v02-av` 充分覆盖**已接管**路径（真实 `WM_DELETE_WINDOW` → 提示出现、取消留窗留稿、保存并退出先写后关、二次关闭再提示——全部真实输入+截图+磁盘字节），但**未声明 `CloseRequest` 的应用照旧关窗**这一回退支路（`deliver_close_request` 返回 false → `iced::exit()`）无已提交自动化证据。该支路仅 3 行、恢复改动前默认行为，本审按代码审读认定成立；判定：消费证据对本案 AC-02 的窗口关闭主张**足够**，回退支路建议后续（如 047 或 auto-ui 维护批）以任一无 handler 的既有 AV 应用补一例关窗证据。
- **O-2**（low · 回执归属精度，不影响行为）：内预审回执称 F-01/F-02 由 `c7200b7` 修复（"账面清理改为双端上界""失败时让回焦点序号"），实测 `git diff 405cc68..c7200b7`：`editor_store.at` 仅含 F-03 的两处排水 `sending` 门＋不可达 `gone` 分支删除；双端上界与 `found >= 0` 激活守卫**早在 `dd1bae4`/`405cc68` 已在位**（本审逐 commit 提取核对）。`c7200b7` 对 F-01/F-02 的实际增量是回归断言（`045-v02-store` §2b 十断言、`045-v01-store` §4b 三断言）与 `045-v02-av` 冷启动重试。行为现状正确（本审探针证实）且已被回归测试钉住——实质关闭成立，仅 §9 回执对"哪一提交改了哪一行"的表述不精确；回执为既有记录不再改写，以此处为准。
- **O-3**（info · 已声明安全方向的残余窗口）：F-01 场景的极端交错——在途检查点恰落在 `d_settle` 目录列举与前端账面清理续跑之间——仍可能留一条无人认领的活记录（重启后作为与已存文件相同的"可恢复草稿"出现）。方向安全：记录保留供人工恢复、磁盘已有已保存文件，无数据丢失；概率受 run-to-completion 事件序约束，且 §5 兼容条款明示"无法确定结算状态时保留记录"。留为已声明边界，不计缺陷。
- **O-4**（info · 既有形态，非本案引入）：Vue 轨 store 自调用不等待 → 带未保存修改的标签在**保存在途时**点"保留草稿并关闭"首次点击只触发排水（随后报"草稿检查点未确认——未关闭"），须等保存落盘后再次点击才关窗；原生轨（自调用等待）首次即关。该形态在基点 `7568cff` 同形（本审对照基点 diff 确认），045 未改变；桌面 V-02/V-03 未涉此交互。PLAN-057 全量矩阵若覆盖保留关闭弧，按轨分别断言。

## 6. 剩余限制（沿回执与 README 如实保留，非本审新增）
- 浏览器宿主无窗口关闭拦截：Vue 桌面以双进程 SIGKILL + 重启验证恢复，不验证关窗提示（README「已知限制」、SD-01 §6 明示）。
- macOS/Windows 的数据目录解析与原生关窗未实测；多会话并发写同一草稿库未测（SD-02 §5 明示）。
- Vue 轨"保留草稿并退出"沿用既有 no-op 形态（退出为 no-op，由 vm 矩阵承载真实退出）；本案只在 Vue 轨验证拒写时保持应用。
- 未运行全量 gate、完整 UI 矩阵或历次计划累计回归（PLAN-057 T-05 才执行）。
- AV 桌面案的选择器坐标与 1100×750 默认窗宽布局耦合（046 树行带扩展名显示曾迫使坐标更新一次）——维护性备注，非缺陷。

## 7. 冻结文档增量与待办门
- **冻结增量**（受审提交内，与实现/行为逐条核对相符）：`docs/specs/editor-safety.md` §6（SD-01：身份折叠、激活归属、实例身份五元快照、保存链与轨道注记、保存退出链尾重查、宿主关窗、验证锚——其中"未声明处理器的应用照旧关窗"一句代码成立但无自动化证据，见 O-1）、`docs/specs/draft-recovery.md` §5（SD-02：双端上界、两库分置、来源记录、守卫、数据目录链、恢复副本、v1 只读、拒写、损坏末条、验证锚、未实测面——逐条与 `drafts.at`/`api.at`/`editor_store.at`/`app.at` 实现一致，未发现失实主张）、`tests/default-editor/045/`（README + cases.json + 9 案 + lib/tools）。`supersedes_spec_components` 与实际相符，`new_spec_components` 为空属实。
- **merge（T-05）待办门**（本审不执行）：① 在 046 后合入（合并顺序已满足方向），冻结合并候选 auto-jade `0785af0`（受审实现 = `74512de`，其上仅两个 docs 提交）、auto-ui `313ec2cb`；② 据实更新 `docs/ARCHITECTURE.md` 已支持范围与路线表 plan-045 行（含如实保留 §6 所列未验证限制）；③ 归档、关闭回执、证据链接可追溯性核对（AC-05）；④ 向 047 交付标签身份、检查点状态和待核验保护的实际版本与回执。
- 本审提交：`docs/reviews/PLAN-045-review.md`（documentation-only 提交）。
