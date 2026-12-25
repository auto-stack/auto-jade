# document-lifecycle — 多文档文件操作保护（PLAN-032 落位）

范围：页面/目录改名、移动、删除，目录合并三择，提及转链接，回收站单条/
全部恢复和清空——十类应用内文件操作的统一受检门、真实回执与定向协调。
权威实现：`src/back/lifecycle.at`（协议本体）+ `src/back/ranges.at`（明区
切分、链接地址扫描、编辑应用）+ `src/back/xfer.at`（核验迁移与操作日志）
+ `src/back/api.at` lc_plan_b/lc_commit_b/lc_impact_b/lc_recover 端点 +
`src/front/editor_store.at`（LcGate/LcDrift/LcResolve/LcImpact/LcMarkReview/
LcBlockCancel 策略机 + Save/QuitSaveClose 待核验门）+ `src/front/app.at`
（十入口受检内联流程 + 阻断弹层 + 影响面预览确认弹层）。
本文件是局部新规范（PLAN-032 SD-01..05）；`docs/ARCHITECTURE.md` 单源与
双轨纪律继续适用。契约决策与 T-01 实证 =
`docs/plans/attachments/032-lifecycle-protocol.md`。

## 1. 受检门与影响域（SD-01）

十类入口（RenameGo/MoveGo/DeleteGo/DelDirGo/RenDirGo/MoveDirExec/LinkifyGo/
TrashRestore/TrashRestoreAll/TrashPurgeGo）全部改走受检路径：**App 内联流
程** = lc_plan_b（纯读分析，零写面）→ store.LcGate（门判定）→ 漂移探测 →
lc_commit_b（基线复核 + 受检执行）→ store.LcResolve（定向协调）。旧原始
API（rename_page/move_page/...）签名保留承载协议测试与 split HTTP 探针，
应用内前端面清零。

- **影响域** = changes（指纹域）∪ moves 两端点 ∪ rewrites ∪ deletes 旧端；
  与实际执行结果一致（rename 覆盖后台引用源/自链/anchor/casefold 变体；
  同前缀异 stem 不误匹配；overwrite 覆盖靶旧档；skip 不误判未变靶档；
  回收站预览页纳入）。分析纯读零写面（工作区逐字节对照实证）。
- **脏页先阻断**：变更域内 dirty、草稿检查点在途/待续/异常、待核验实例
  → 阻断弹层（操作名 + 文档清单 + 原因），零提交；取消后用户经既有保
  存/保留草稿关闭/明确放弃/手动重载处理后**重新发起——重试必须重新分
  析**。无关脏页不被阻断（AC-02 面由 e2e ① + probe 门判定承载）。
- **清洁页基准漂移**：清洁匹配实例逐个 read_wiki 对比 original_body，
  基准落后于磁盘 → 阻断「先手动重载」；读取失败按漂移阻断（安全侧）。

## 2. 基线、真实回执与部分完成（SD-02）

- **基线（basis）** = "F"+count+全 .ad 清单（workspace ∪ .trash）+变更域
  逐件 size:sha 指纹（fs.size 字节 + Hash.file_sha256 磁盘字节面；mtime
  不参与——同秒改写必被 sha 捕获）。提交先重算比对，任一失配（改正文/
  新增引用页/目录成员变化/目标占位）→ `stale` 零变更（六文件 hash 对照
  实证）。指纹面在 deny-delete ACL 下抛错 → plan/commit 同态双空，基线
  比较仍闭环（T-01 §5①）。
- **回执** = RC1 位置记录（status ∈ ok|partial|stale|reject + dir/moves/
  rewrites/deletes/errors）——**不用旧 "" 推断无副作用**。迁移/删除核验
  = 复制→尺寸核验→删源→存在性翻转；复制未核验前不删源（短写/空副本
  残件清除+源保留——deny ACL 下 read_text 返空串的实勘强化）。失败即
  停，已完成项如实入回执（status=partial + errors slug:rel）——目录合并
  一项成功一项失败仍报告已完成映射并保留源（AC-05）。
- **未知结果**（响应丢失/畸形/协调读失败）→ 全部受影响实例标 lc_review
  待核验：原路径保存被 Save/QuitSaveClose 门阻止，另存副本与重新核验出
  口保留（AC-10）。

## 3. 定向协调与晚输入保留（SD-03）

回执后逐快照实例（tab_uid 定址——会话内稳定 ID，关闭即逝，重开同路径 =
新实例）协调：

| 实际结果/实例状态 | 协调 |
| --- | --- |
| 路径在 moves 旧端 | path/key/title 跟随回执实际 new；tab_uid/doc_id/脏标保持；不全局 Reload |
| 改写域命中且 body==快照 | read_wiki 读回同步 body+original_body（后台页同样）；key 播种重挂载 |
| 改写域命中但 body≠快照（等待期新输入） | 保留新正文与脏标，标待核验；不重读、不重设 original_body |
| 删除域命中且仍清洁 | 关闭该实例（RemoveAt 在册口，不毁草稿） |
| 删除域命中但有输入/判定失据 | 保留为需另存副本（path 空、title 标记、doc_id 保持）；原路径普通保存被阻止 |

迁移后脏页以新路径续排检查点（同 doc_id 新 seq——031 协议 path 逐记录
在案；忙态不重入，在途排水自续）。vue 臂编辑器事件发射滞后于回执时序
（实勘在案）：晚输入分支与同步分支的**终态不变量**一致——用户输入不丢、
磁盘事实可见、保存不静默丢输入；分支级语义由 vm 臂 LC 组与 T-01 原型承
载。已知边界（F-32-R1，031 既有面非本片引入）：vue 臂 store 互调不
await——ConfirmKeepClose 排水检查先于回执，"保留草稿并关闭"可能提示
「检查点未确认」不移除（安全终态=档留+草稿已保护；重试弧由 vm 臂 031
证据承载）。

## 4. 双轨形态与已知边界（SD-05）

- **受检流程内联于各入口 handler**（App 发起全部 fetch、store 只做同步
  策略机）：vue 生成器对 handler 互调 fire-and-forget——状态读回须同异
  步作用域（T-04 执行期实勘）。verdict/basis/moves 为 msg 派发后同步可
  读的模型面。bundle 单参形态（"kind|a|b|c[|basis]"，| 为 NTFS 非法字
  符）规避 VM 跨模块多参槽位覆写。
- **上游 blocker（F-32-R2，在案）**：auto-lang VM 帧槽跨调用别名蔓延至
  前端 handler 命名局部（跨操作残留——LC3 实证 kind='deldir'）。安全侧
  设计包含之：verdict=reject 零磁盘变更、弹层留置、save_note 如实提示。
  vm 臂 LC3-delete 弧与 13-组部分断言由此 blocker 承载为已知失败；不影响
  vue 臂（TS 局部无此面）与 probe 双臂（独立进程/HTTP 按名绑定）。
- 回执/记录分隔符全部取 NTFS 文件名非法字符（| * > : 与 \u0001 仅作
  store 内部分隔）——路径结构性不含，手工 split 可解析（D-20④ 规避）。

## 5. 验证矩阵（SD-05）

- probe_lifecycle.mjs 双臂（merged 探针工程十相位 + split HTTP 直驱）：
  十类分析/提交/守卫/stale/partial 全绿（连跑两轮 97 PASS）。
- e2e/lifecycle-safety.spec.ts 九测：①rename 阻断→保存→重试全弧+无关
  脏页零扰动 ②move 跟随 ③④delete 清洁协调关闭+脏档阻断安全终态 ⑤
  stale route 注入零变更 ⑥晚输入 checkpoint 落定证+保存门 ⑦rendir/deldir
  ⑧movedir ⑨linkify ⑩trash 全弧——全绿。
- vm_matrix merged：全组 PASS（含 13-file/dir 组受检语义适配）+ LC 组
  LC1/LC2 弧绿；LC3-delete 弧 = F-32-R2 上游 blocker（安全终态验证在
  案）。split 臂与 vm_matrix 结构基线 v25 随本批落位。

## 6. 影响面预览、核验迁移与恢复（PLAN-047 · SD-0601）

PLAN-047 起十类入口在门判定通过之后、提交之前多一步**影响面确认**；迁移、
回收与恢复统一走带操作日志的核验迁移；旧原始 API 不再能绕开受检提交。
链接地址的改写规则见 [wiki-link-navigation §6](wiki-link-navigation.md)。
本节修订 §1 的流程与 §2 的回执/基线；定向协调（§3）不变。

| 面 | 规则 |
| --- | --- |
| 流程 | lc_plan_b → LcGate → 漂移探测 → **lc_impact_b 影响面弹层** → 确认 → 入口重入（重新 lc_plan_b → 门 → 漂移）→ 重算基线与预览时**一致**才 lc_commit_b → LcResolve。被拒方案同样进弹层：显示拒绝原因，无确认钮（不再静默留置对话框） |
| 影响面记录 | `POST /api/lc_impact_b`（bundle = kind\|a\|b\|c）返回与方案同源逐行文本：`S\|status\|reason`、`M\|old\|new`（移动）、`D\|old\|trash`（回收）、`E\|file\|start\|end\|old\|new`（链接地址，UTF-8 字节区间）、`P\|problem`。同一份方案在提交时逐项执行——预览即待办清单 |
| 取消 / 过期 | 取消 = 零提交。确认后若文件在预览之后有变化（基线不同），不沿用旧预览也不盲写：弹层以「文件在预览之后有变化」重新列出当前影响面，再确认才提交。提交本身仍按 §2 复核基线（stale 零写） |
| 核验迁移 | 每次移动、入回收站、恢复经 `xfer`：先写操作日志（`.auto-jade/lc/<n>.rec`：src/dst/sha）→ 同卷 rename 并读回核对 sha；rename 未生效（跨卷或被拒）则复制→**全文读回比对**→确认源仍是原版本→才删源→删日志。失败以名字入回执（source-missing / source-changed / target-exists / verify-failed / delete-failed / journal-failed） |
| 无最后一份丢失 | 坏副本（同尺寸错字节、短写）当场删除、源保留；源删不掉时两份都在且日志留存。任何迁移失败（除 delete-failed——目标已是核验副本）即**不执行链接改写**，回执记 `links-deferred:<n>`，不留指向不存在文档的链接。status=partial，不报全成功 |
| 恢复 | 启动时、回执为 partial 时、以及每次提交之前调用 `GET /api/lc_recover`：逐条日志判定——目标 = 核验副本且源已无 → already-done；目标 = 核验副本且源仍在 → 删源（resumed）；源在中断后被改 → kept-both（两份都留）；目标不是核验副本 → needs-manual（不覆盖，记录留给人）；两份都无 → missing-both；只余源 → aborted（未写入，重新发起）。恢复只删除「已有核验副本」的源，从不写目标。恢复改变工作区，故其后第一次提交因基线过期返回 stale，重新发起即可 |
| 基线 | 覆盖 `.ad` ∪ `.md` 全部文档与 `.trash` 条目（名称目录自 PLAN-046 起同域）；回收、目录成员变化、目标占位都使旧方案过期 |
| 旧原始 API | rename_page / move_page / delete_page / linkify_page / delete_dir / rename_dir / move_dir / trash_restore / trash_purge 签名与返回形不变，执行面 = 分析后立即走同一套受检提交（同样的守卫、核验迁移与链接改写）；被拒或 partial 返回 `""`。`move_dir` 的 `merge` 布尔不再决定行为：目标子目录已存在时必须给 `strategy`（skip/overwrite/both），否则拒绝 |
| 目录语义 | 移动目录 = 成为目标目录的子目录；与既有同名子目录合并时三择——skip：源中冲突文件入回收站；overwrite：目标旧文件入回收站、源文件迁入；both：源文件以 `<stem>--<n>` 保留在旁。任一裸链接同时指向冲突双方则整笔拒绝（同名歧义在提交前阻断） |

证据：`tests/default-editor/047`（后端 `047-v01-backend`、`047-v02-backend`、
`047-v03-backend`；Vue 轨 `047-v04-vue`），`node scripts/editor-check.mjs --plan 047`。

已知边界（如实分列）：

- 跨卷迁移未在真实跨卷环境验证；用例以 `AUTO_JADE_LC_FAULT=no-rename` 强制
  走复制路径注入错字节、短写、删源失败与中途退出（进程被杀）。
- `needs-manual` 记录保留在 `.auto-jade/lc`，由人处理；界面只在控制台列出
  恢复结果行，没有专门的恢复面板。
- 影响面弹层只在前端 Vue 轨用例里验证；原生 AV 轨共用同一组 handler 与
  store 消息，未单独跑 AV 用例。032 的 vm 臂矩阵与 probe 未随本案重跑。
- 恢复后的第一次提交固定返回 stale（设计使然，前端重新发起）。

## 7. 相对图片预览、附件安全落盘与路径迁移（PLAN-054 · SD-01）

PLAN-054 起，本地相对图片与附件的预览、插入及跨目录迁移遵循以下统一约束
（权威实现：`src/back/assets.at`、`src/back/ranges.at::scan_md_in_text`、
`src/back/api.at` `asset_read`/`asset_inspect_target`/`asset_insert`/
`asset_save_as_preview`/`asset_save_as_apply`、`src/front/editor_store.at`
与 `app.at`，以及 `auto-down` `markdown_parser.at`/`source_map.at`/
`render-node.ts`、`auto-ui` `autodown_render.rs`、`auto-lang` `a2r-std::fs`）：

| 面 | 规则 |
| --- | --- |
| 相对解析与范围守卫 | 本地图片地址一律以**当前活动文档所在目录**为基准解析（不同目录同名图片严格区分像素与规范路径），并校验规范路径不越出工作区根（独立单文件限自身目录树）且拒绝符号链接。远程 `http(s)://` / `//` 地址在未授权时绝不自动联网，仅展示原地址与提示占位。 |
| 格式校验与失败占位 | 首批支持本地 PNG 与 JPEG 预览（含中文、空格、括号、尖括号 `<...>` 与 `"title"` 标题，渲染严格区分 `title` 与 `alt`）。缺失、无权限、越界或损坏图片不抛错崩溃、不破坏源码，就地渲染占位卡片并保留 `alt`、原路径、标题与可定位失败原因。原生 `autodown_render` 接入 `image_pipeline` 并在切页/关闭时释放会话（`release_document_image_session`）。 |
| 附件排他落盘 | 插入图片或普通附件前先经 `asset_inspect_target` 纯读检查目标目录（默认 `<doc_dir>/assets/`；未命名文档须先选择保存位置）。写入统一走 OS 级排他新建（`OpenOptions::create_new(true)` / `O_EXCL` + `sync_all` + 读回 SHA-256 校验）：同名不同内容禁止覆盖，默认自动生成唯一文件名（`stem-2.ext`）或取消（零写入）；同名且 SHA-256 相同可显式复用（不重复写入）。 |
| 单笔可撤销与共享保护 | 仅在磁盘读回校验通过后，才向匹配的文档实例与修订插入一条相对 Markdown 引用；一次撤销仅移除该条引用，绝不删除可能被其他文档共享的磁盘附件。 |
| 切页 / 修订漂移残留 | 若附件已落盘但目标文档在等待期切页、关闭或修订前进，禁止误插到错误标签或过期修订，亦禁止静默删除文件；应用必须明确弹出「检测到未引用附件副本」并展示精确落盘路径，由用户决定保留或清理。 |
| 移动与另存路径改写 | 047 移动（`lc_impact_b`/`lc_commit_b`）与 050 另存为跨目录（`asset_save_as_preview`/`asset_save_as_apply`）均在写入前预览所有相对图片/附件/链接改写（UTF-8 字节区间），支持取消（零写入）或确认后仅改写目标地址片段，逐字节保留 `alt`、`"title"`、转义、代码块、frontmatter 与未编辑区间。 |

证据：`tests/default-editor/054`（`054-v01-native-engine`、`054-v01-assets-backend`、
`054-v02-v03-vue-assets`），`node scripts/editor-check.mjs --plan 054`。

已知边界（如实分列）：
- 原生桌面真机系统剪贴板图片位图（`clipboard_media_provider.rs` 仅支持 Windows）与真实 OS 文件管理器拖入图片需在真机桌面会话经 `--desktop-only` 另行核验；无头环境已验证 Vue 浏览器粘贴/拖放/选择桥、后端排他落盘与原生 `autodown_render` + `image_pipeline` 路径。
- 损坏图片/权限不足/复制失败等异常由真实损坏 PNG、真实符号链接/越界路径及后端 `AUTO_JADE_ASSET_FAULT=perm-denied|copy-fail` 故障注入双轨验证。


