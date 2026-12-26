# editor-safety — 编辑器安全语义（PLAN-030 落位）

范围：手动重载的用户保护流与结果提交门。权威实现：`src/front/editor_store.at`
（RequestReload/ReloadCancel/ReloadDiscard/ReloadReadOf）+ `src/front/app.at`
（用户口薄委托、根确认弹层、bind F5）。本文件是局部新规范（PLAN-030 SD-01..03）；
`docs/ARCHITECTURE.md` §3/§7 的单源与双轨纪律继续适用。

## 1. 手动重载（SD-01）

三个用户入口——F5（bind 层 `"F5" -> .Reload`）、工具栏钮（action
`view.reload`）、视图菜单项——共口 `App .Reload -> store.RequestReload()`，
共享同一保护语义，不得出现第二套判断：

| 条件 | 行为 | 不变式 |
| --- | --- | --- |
| 无文档 | console 注记，无 UI 变化 | 不读盘 |
| 未命名文档（`path == ""`） | StatusBar 提示「请先保存此文档（未命名），再重载」 | 不访问空路径，不改内容 |
| 有路径、干净 | 直接进入受保护读盘 | 不先清 dirty，不改磁盘 |
| 有路径、未保存 | 打开确认弹层，不读盘 | 正文/原文基准/脏标/磁盘全保持 |

确认文案：「重载会放弃此文档未保存的修改」；按钮「取消」（前位=初始焦点
安全默认，vue 实测 Enter=取消）与「放弃修改并重载」。不承诺版本恢复或
下次启动恢复。

取消（按钮/Escape/关闭）：结束请求，正文、original_body、dirty、tab、
磁盘全部不变。明确放弃：仍需通过 §2 的门才落结果。

## 2. 结果提交（SD-02）

请求期快照四标量：`reload_confirm_open` / `reload_target_key` /
`reload_target_path` / `reload_target_body`（终态归零；本体仍由 tabs 管理，
零第二份文档权威）。提交门（`ReloadReadOf`）：

1. **前置门**：目标仍为活动页（key+path 双查，不依赖列表索引）且正文
   等于快照——不满足给「文档已变化，请重新发起重载」，不动正文。
2. **缺档卫**：`exists` 为假 → 「重载失败：文件已不存在 <path>」，正文/
   脏标保持，文档不关闭。
3. **读取卫**：`read_wiki` 异常（try/catch）→ 「重载失败：读取异常
   <path>」，同上保持。
4. **读后门**（vue/split 臂 read await 悬窗内 Edit/TabActivate/CloseTab
   照常派发——迟到结果不得覆盖新输入）：按 key+path 重查 tab，且该 tab
   正文仍等于快照、仍为活动页；任一不满足 → 拒绝覆盖（同 1 文案）。
5. **提交**：body 与 original_body 同置为读回正文、dirty=false、活动投影
   同步；`reload_nonce` 递增并改写 tab key（`<path>#r<n>`）触发编辑器
   重挂载播种。
6. **空文合法**：读回空正文是成功提交，不得以 body=="" 判失败。

nonce 重挂载的因由（T-04 开发期实勘，F-30-R2）：vue 轨引擎 round-trip
非字节保真（如正文首空行被规范化剥除）——commit 写磁盘原文经
replaceDoc → onChange → emitUpdate(规范化文) 回声 `.Edit`，原文≠规范化文
→ dirty 翻真。key 变=重挂载播种（挂载期 lastEmittedMd 预播种零发射，
D-03 在册形态），回声路径整体绕开；双轨同源实现。

## 3. 边界与验证（SD-03）

- **手动口与内部口分野**：`store.Reload`（无守卫直读）保留为通用重读
  通道；PLAN-032 起改名/移动/删除/目录合并/提及转链接/回收站十类应用内
  文件操作已改走受检路径（`docs/specs/document-lifecycle.md`——影响域
  门、真实回执与定向协调），不再以无守卫 Reload/CloseTabsOf 收尾。内部
  Reload 在册调用面随十入口受检化清零；用户手动重载保护流（本规范
  SD-01/02）不受影响，PLAN-031 单文档草稿检查点与离开/退出快照门继续
  适用。
- **非目标如实声明（PLAN-031 修订）**：自动保存、外部编辑自动合并、
  版本历史、保存并重载选项仍非目标。持久化草稿恢复与关闭/退出/保存
  快照门已随 PLAN-031 交付——见 `docs/specs/draft-recovery.md`
  （其 §3 为本规范 §2 结果提交门的离开/退出/保存扩面）；手动重载放弃
  现带结算门（成功读回且目标匹配先结算被放弃草稿，结算失败不提交正
  文替换——取消/读取失败/失效不结算）。「放弃修改」仍是明确确认后的
  放弃；草稿恢复仅覆盖经检查点确认的修订（draft-recovery §1）。
- **vue 轨 Escape**：reka AlertDialog `v-model:open` 双向——Escape 关闭
  仅清开态旗标，快照标量残置惰性（下次 RequestReload 重快照覆盖；
  Discard 门挂快照不挂旗标——F-30-R1：AlertDialogAction 内部先关弹层再
  派发 @click，旗标门恒 no-op）。vm 轨 alert-dialog=Modal 形态：外点/Esc
  不关，仅操作钮经状态翻转关闭，无此残置面。
- **上游边界（如实登记，非本规范欠账）**：引擎空文档零可落点块——新建
  untitled 档真实键入不可达（F-30-R3，上游渲染行为；vm 轨经 INPUT_TEXT
  口可达）；split 臂 boot FAIL=F-24-2 在册缺陷（第十四窗，A/B 对照基线
  src 同形），split 前端行为以 merged 臂 + e2e serve-back 同面分段判绿。
- **验证锚**：vm 轨 = tests/vm_matrix.mjs R 组六弧 + 结构基线 v21；
  vue 轨 = e2e/reload-safety.spec.ts 九段全弧（含 read_wiki 拦截迟到门）；
  存量回归 = vm_matrix merged 17/17 + pnpm test:e2e 2/2（rename 组①脏档
  复原弧已随新语义适配为确认+放弃路径）。

## 4. 源码缓冲与编码保护（PLAN-043 · SD-01）

> 状态：**已交付（源码编辑与只读预览）**；保存接口已由 PLAN-044 §5 接通，
> 旧禁写计数仅保留为历史验证锚。权威实现：`src/front/editor_store.at`
> （`Edit`/`SrcMode`/`SrcToggle`/`TabActivate`）、`src/back/wsys.at`
> （`source_text`/`source_state_of`）。验证：`tests/default-editor/043/`（PLAN-043）
> 与 `tests/default-editor/044/`（PLAN-044）。

1. **缓冲即完整原文**：`read_source` 返回整份文件字节（BOM、YAML、原始换行、
   末尾空行）；tab 的 `body` 与 `original_body` 都是完整原文。脏标按字节比较
   （`body != original_body`），撤销回到已保存字节即干净——不做任何规范化。
2. **解码保护**：`source_state` 为 `undecodable`（非 UTF-8）的文件以只读打开，
   缓冲为空并给出原因（`src_ro`，显示于编辑区上方）；`Edit` 对只读 tab 拒收
   一切文本并计入 `edits_refused`（控件只读是第一道门，store 是第二道门）。
   不产生替换字符，不回写。`not-found` 同样不载入内容。
3. **无损撤销**：输入只经源码控件进入（Vue：CodeMirror 事务；原生：iced
   `CodeEditor` 键入）；宿主不再有整文回写入口（旧富文本 `App .Edit` 只记日志）。
   每次接受的变更 `src_rev`/`draft_erev` 递增；回到已保存字节时宿主结算旧草稿
   （`event=discarded`）。新增行继承相邻行尾，无样本用 LF；粘贴块取相邻行尾。
4. **禁写路径**：预览内没有保存通道；旧写接口 `write_wiki` 已禁用。PLAN-043
   开发期的 Save、QuitSaveClose 禁写计数保留为历史验证锚，PLAN-044 起改走 §5
   的版本化提交。草稿检查点（PLAN-031）不变，仍按修订落盘。
5. **验证锚**：`node scripts/editor-check.mjs --plan 043`（无头 7 案：Vue 控件/宿主、
   原生 core、生成后端）与 `--desktop-only`（22 案：AV 真键、Chromium 真键）。
   证据口径为宿主自己写下的草稿记录与文档文件，不以控件显示文本为准。


## 5. 版本化原子保存与外改冲突（PLAN-044 · SD-01）

> 状态：**已交付**。权威实现：auto-lang 的
> `crates/auto-host-runtime/src/versioned_save.rs`（由生成 Rust 后端的
> `a2r_std::fs::versioned_read` / `versioned_write` 调用）、auto-jade 的
> `src/back/versioned_save.at`、`src/back/api.at`（
> `read_source_versioned` / `write_source_versioned`）、
> `src/front/editor_store.at` 与 `src/front/app.at`。验证：
> `tests/default-editor/044/`。

1. **版本身份**：读取信封固定四段 `status / version / note / content`。
   `version` 绑定平台文件身份（Linux 上为 dev+inode）、字节数、mtime 纳秒与
   整份字节的 SHA-256；不能只看大小和 mtime。打开与重载都保存该版本，保存时
   把它作为 `expected_version` 发送。内容指纹和身份任一变化都返回 `conflict`，
   并在信封内容区返回当前磁盘原文供比较。
2. **无改动零写**：`body == original_body` 且 `expected_version` 与当前磁盘一致
   时，后端返回 `no-change`，不建临时文件、不替换、不改变 mtime/inode；前端
   只更新基准、版本和草稿结算。
3. **写事务**（`replace`）：
   - 目标必须是普通文件（拒绝符号链接/非普通文件）；先检查期望版本与内容。
   - 同目录创建独占临时文件（`create_new`），完整写入、`sync_all`、关闭、读回
     校验字节，保留原权限位；ACL/xattr 等扩展属性未验证保留（见 §5.7 限制）。
   - 提交前再次读取并核对期望版本；Linux 用同目录 `RENAME_EXCHANGE` 原子交换
     临时文件与目标，交换后检查被换出的旧文件是否正是期望版本，因此捕获“最后
     一次校验后插入的外写”。竞争发生且目标仍是本次新版本时交换回滚，外部字节
     保留为冲突结果；无法安全回滚时保留两份并返回 `conflict-unknown`。
   - 成功替换后按平台同步目录、读回目标字节与版本；读回或目录同步不明返回
     `unknown` 并保留旧文件备份路径，前端标记 `lc_review`、保留草稿与恢复线索，
     禁止无条件重试同一路径。
4. **排他新建**（`create`）：新建与冲突对话框的“另存副本”只走 `mode=create`。
   临时文件校验后以不覆盖的原子链接安装；目标已存在返回 `exists`，不覆盖。
   另存副本成功后当前 tab 切换到新文件；原外部文件保持原样。
5. **冲突界面**：`app.at` 对话框并排显示本地缓冲与磁盘版本，提供取消（保留编辑、
   脏标、草稿和磁盘）、重新载入…（走既有脏文档确认后才替换正文）、另存为副本
   （排他新建）、结果不明时的重新核验（只读比较，不自动重试保存）。所有正常保存
   口（菜单、工具栏、Ctrl+S、`QuitSaveClose`）汇到同一版本化请求；旧
   `write_wiki` 返回 `false`，不能绕过版本门落盘。
6. **分阶段失败与未知结果**：只读、磁盘写满、同步失败、提交前失败都返回具名
   `failed` 阶段，目标旧版完整、临时文件清理，前端不谎报成功。替换后读回/目录
   同步不清返回 `unknown`，目标若已是完整新版则保留完整新版和旧备份；进程若在
   临时文件后/交换前终止，目标仍是完整旧版，临时文件残留可作为恢复线索；交换后
   终止，目标已是完整新版，旧备份残留。重启后重新读取可确认目标状态。
7. **平台能力表（实测范围）**：

| 平台/文件系统 | 读取身份 | 独占临时与写后校验 | 条件替换 | 目录同步/权限 | 结论 |
| --- | --- | --- | --- | --- | --- |
| Linux aarch64 本地 ext4/overlay（本案实测） | dev+inode + SHA-256 + size + mtime_ns | `create_new` + 完整写 + `sync_all` + 读回校验 | `renameat2(RENAME_EXCHANGE)` + 交换后旧件核验与回滚 | 文件 `sync_all` + 目录 `sync_all` + 保留 mode | 原地替换放行 |
| 其他 Linux 文件系统若不支持 `RENAME_EXCHANGE` | 同上 | 同上 | 返回 `unsupported`，临时文件清理 | — | 只允许另存新文件 |
| macOS（未实测） | 未验 | 同上实现但未在本机运行 | 返回 `unsupported` | 未验 | 只允许另存新文件 |
| Windows（未实测） | 未验 | 同上实现但未在本机运行 | 返回 `unsupported` | 目录同步未实现 | 只允许另存新文件 |
| 符号链接/网络盘目标（策略未证） | 拒绝符号链接；非普通文件不支持 | 不进入事务 | 不原地写 | ACL/xattr 保留未验（仅权限位） | 只读拒绝或另存新文件 |

   未验证路径不得签署原地写能力；能力不足时只退到排他另存，绝不以截断回退。
   旧 `stdlib/ace/sys/file.at` 的 `write_bytes` 带 flush 但不是生成 Rust 后端
   的实际路径（该后端调用 `a2r_std`），所以本案在 `auto-host-runtime` 提供
   上述可核验原语，并由自动生成的 Rust 服务器提供 HTTP 契约。
8. **验证锚**：`node scripts/editor-check.mjs --plan 044`（4 个无头案：Vue 宿主
   store、生成 Rust 后端 V-01/V-02/V-03 故障注入）与 `--desktop-only`（4 个桌面
   案：原生 AV 与 Vue 的 V-01 保存入口、V-02 冲突弹窗/取消/另存副本/重载确认）。
   证据为磁盘字节、版本信封、草稿检查点、XTest/Playwright 真实输入与截图。

## 6. 稳定标签身份与保存链（PLAN-045 · SD-01）

> 状态：**已实现，随 PLAN-045 交付**。权威实现：auto-jade 的
> `src/front/editor_store.at`（`tab_ident`、`.Open`、`.SaveSeq`、
> `.QuitSaveClose`、`.TabActivate`）、`src/front/app.at`（退出/关闭确认层
> 两行动作）；auto-ui 的 `crates/auto-ui-runtime/src/ui/iced/renderer/
> devtools.rs` 与 `ui/ace_node_desktop.rs`（宿主关窗请求交给应用）。
> 验证：`tests/default-editor/045/`。

1. **规范文件身份**：`.Open` 入口先把路径折叠为身份串（按 `/` 分段去掉空段
   与 `.` 段；`..` 段原样保留；绝对路径保持绝对）。身份只做词法折叠、不读盘、
   不做格式解析——后缀与归属仍由 PLAN-046 决定并把选定路径交给 `.Open`。
   已开标签按身份激活；读盘在途的身份登记在册，并发打开同一身份只读一次盘、
   只建一页。
2. **激活归属**：`open_focus` 是界面焦点序号，`Open` 发起与 `TabActivate`
   各递增一次。读盘返回时序号未变才激活；等待期间用户切到别页，文档照开但留在
   后台，迟到的读回不抢激活。
3. **实例身份**：`tab_uid` 是一次打开的实例号（关闭即逝，重开同一路径是新
   实例）。一次保存固定 `tab_uid + doc_id + erev + path + diskVersion`：
   等待后按 `tab_uid` 重找原实例。实例已关闭时回执只结算它自己的草稿账，
   不改任何现存页；同路径的新实例保持自己的缓冲与版本基准，下次保存走 §5
   的冲突流程，并提示“本页需重新载入”。
4. **保存链**（`.SaveSeq`，普通保存与保存退出共用）：
   - 快照后提交；`saved`/`no-change` 只前移持久化基准（`original_body`、
     `disk_version`），等待期的新输入由脏标重算保留。
   - 活动投影只在该实例仍是活动页时同步；切页后迟到的回执不改写活动页的
     标题、正文或脏标，标签下标与投影保持一致。
   - 同一实例提交在途时再次保存被拒绝（`save_result=busy`），不重复写。
   - 结论写入 `save_result`；冲突、失败、结果不明、另存取消都保留缓冲、脏标
     与草稿，按 §5 呈现。
   - 轨道注记：Vue 轨对 store 自调用不等待，所以链是 `SaveSeq → SaveSeqNext
     → SaveSeq` 的续调，草稿结算内联在保存步里；任何一步都不依赖上一步调用
     返回。
5. **保存退出**：`QuitSaveClose` 取提示时刻的脏文档清单，逐项进入保存链；
   清单走完后重查全部标签——仍有脏文档或草稿账未结清则保持应用并说明原因。
   未命名文档另存取消、任一写入失败同样保持应用。
6. **宿主关窗**：AV 桌面宿主不再随窗口关闭请求直接结束进程，而是把请求作为
   根会话的 `CloseRequest` 交给应用（与菜单“退出”同一处理器）。应用可提示、
   被取消后窗口保留，或在确认写入后自行退出（延迟退出）。未声明该处理器的
   应用照旧随关闭请求退出。浏览器宿主没有窗口关闭拦截（见 draft-recovery
   §4 的非目标）。
7. **验证锚**：`node scripts/editor-check.mjs --plan 045`（无头：`045-v01-store`
   A/B/C 受控调度、`045-v02-store` 修订结算与退出不越过提示、`045-v03-store`
   库外保护与恢复选择）与 `--desktop-only`（`045-v02-av` 真实 `WM_DELETE_WINDOW`
   关窗、取消、保存并退出；`045-v03-av` SIGKILL 后重启恢复；Vue 的
   `045-v02-vue`、`045-v03-vue`）。证据为真实请求路径、磁盘字节、草稿记录、
   XTest/Playwright 输入与截图。

## 7. 另存为身份切换与浏览器导出副本分列（PLAN-050 · SD-02）

> 状态：**已实现，随 PLAN-050 交付（AC-02）**。权威实现：`src/front/editor_store.at`
> （`SaveAs` / `SaveAsTo` / `WebImportLoad` / `ExportCopy`）、`src/front/app.at`
> （`file.save-as` `Ctrl+Shift+S`、`另存为…` / `导入本地文件…` / `导出副本` 菜单项
> 与另存为弹层）、`scripts/regen-vue.mjs`（`vm-natives.ts` 浏览器 File API 导入与
> Blob 下载副本桥）。验证：`tests/default-editor/050/`（`050-v02-save-as-store`、
> `050-v02-vue`）。

1. **排他新建与成功才切身份**：
   - 另存为统一经 `SaveAsTo` 调用 PLAN-044 `write_source_versioned(dst, "", body, "create")`
     排他新建，绝不静默覆盖既有文件。
   - **前置保护**：目标路径经 `tab_ident` 规范化；空路径（取消）零写盘；若目标已在
     另一标签页打开，立即以 `save_result="target-open"` 拒绝，不触碰磁盘或其他标签。
   - **失败保持不变量**：取消、目标已打开、目标并发突现（`exists`）、目录只读/权限
     拒绝（`failed`）或结果不明（`unknown`）均**必须**保持原标签的 `path`/`key`/
     `title`/`body`/`original_body`/`disk_version`/`dirty` 及旧草稿身份与序号不变，
     且原文件与目标已有文件字节零变化。
   - **成功后提交**：仅在后端返回 `saved` 后，按 `tab_uid` 切换标签身份至新路径，
     更新 `original_body`/`disk_version`（按当前缓冲重算 `dirty` 以保留等待期新输入），
     结算旧草稿并复位草稿域（使后续编辑按新路径库内/库外归属重新分配），前插新路径
     至最近列表；原文件在磁盘上的字节保持不变。
2. **变更后缀零隐式改写**：另存为改变后缀（如 `.md` ↔ `.ad`）逐字节写入当前原文缓冲
   （含 CRLF、BOM、frontmatter 与 `[[字面双链]]`），不执行隐式语法重写或格式转换。
3. **Vue 浏览器导入与导出副本诚实分列**：
   - 浏览器宿主无原生路径写回权限时，本地文件通过真实 `<input type="file">`（File API）
     导入为独立内存标签（`path=""`），保留原始文件名作导出建议名。
   - 导出副本（`ExportCopy`）触发真实浏览器 Blob 下载，显式标记 `save_result="exported-copy"`
     与提示「导出副本（原路径未写回）」，**绝不**伪报「已保存」，不修改 `original_body`，
     不清 `dirty`，不触碰原磁盘文件。

## 8. 历史版本只读比较、恢复副本与写回冲突保护（PLAN-055 · SD-02）

> 状态：**已实现（T-02），待复审**。权威实现：`src/front/history_panel.at`、
> `src/front/editor_store.at`（`HistoryToggle` / `HistoryDiffOpen` /
> `HistoryDiffClose` / `HistoryRestoreCopy` / `HistoryWriteBackGo` /
> `HistoryWarnCancel` / `HistoryWarnProceed`）、`src/front/app.at`
> （`HISTORY` 右侧栏、只读双栏差异视图、写回确认层与无历史保护警示层）、
> `src/front/status_bar.at`（`历史对比（只读）` 状态标记）。验证：
> `tests/default-editor/055/`（`055-v02-diff-restore-vue`）。

1. **右侧历史面板与诊断可见**：
   - `HISTORY（本地版本历史）` 面板按时间倒序展示版本时间、路径、大小与配额统计；关闭历史时显式告知且不影响正常保存与草稿恢复；损坏条目以「损坏诊断」徽标和原因保留可见，点击后展示错误诊断，绝不静默隐藏或返回损坏字节。
2. **只读双栏差异与焦点隔离**：
   - 选中有效历史版本时通过 `history_pin` 锁定该条目免遭配额清理，并打开左右双栏只读差异视图（左栏历史副本、右栏当前工作区草稿/已保存文，附章节标题上下文与增删行标记），同时隐藏主 `code_editor`（`src_show = false`）以保证严格焦点隔离；关闭对比或切换标签时自动解除 pin 并恢复编辑区，原脏缓冲零改动。
3. **恢复默认打开独立副本**：
   - 「恢复为新副本 (新标签)」通过 `history_read` 逐字节取回历史版本，在全新未命名脏标签（`path == ""`、`original_body == ""`）中打开；当前脏标签与原磁盘文件均保持零改动；副本可经 PLAN-050「另存为…」排他新建并重新打开。
4. **写回原文件强制确认并重走 044 版本校验**：
   - 「写回原文件 (需版本校验)…」必须先经明确确认弹层，确认后携带当前标签持有的 `disk_version` 调用 PLAN-044 `write_source_versioned(path, expected_version, hist_body, "replace")`。
   - 若磁盘文件期间被外部修改，后端返回 `conflict` 且宿主立即呈现 §5 冲突保护对话框，完整保留外部磁盘字节与当前脏标签缓冲，绝不静默覆盖。
5. **历史写失败诚实警示**：
   - 保存阶段若后端返回 `history-warn`（如历史目录不可写或超出配额），宿主打开「本次无历史保护」确认层，提供「取消保存」（磁盘与脏标不变）与「仍要保存（无历史保护）」（显式走 `replace-no-history` 并在状态栏如实标注无历史保护），绝不伪造已受保护回执。
## 9. 受限保真富文本局部补丁门与安全回退（PLAN-052 · SD-02）

> 状态：**已实现（Vue 完整链路 + 原生内核单元测试），随 PLAN-052 交付（AC-02 / AC-03）**。权威实现：`auto-down` `src/editor/engine/lossless-rich-patch.ts` + `EngineEditor.vue`（`losslessMode`）、`auto-ui` `ui/autodown_editor/lossless.rs` + `core.rs` + `auto-ui-tools/src/vue.rs`（`__autoJadeRichBridge`）、`auto-jade` `src/front/editor_store.at`（`RichPatch` / `RichFallback` / `RichFallbackGoSource` / `RichFallbackApplyOnce` / `RichFallbackDismiss`）与 `src/front/app.at`。验证：`tests/default-editor/052/`。

1. **禁止整文重序列化覆盖缓冲**：
   - 受限保真富文本模式（`editor_mode = "rich"`）下，`AutoDownEditor` 停用 `serialize(doc, true)` 的整文 `update` 回写并隐藏内置 Save 按钮；原生 `AutodownEditorCore` 启用 `lossless_mode` 后停用 `emit_document` 骨架重建，直接返回经局部补丁维护的精确原文。
   - 宿主仅接受来自受核验局部切片的 `RichPatch`；旧整文入口 `App .Edit` 继续保持关闭。
2. **宿主补丁五重门（`store.RichPatch`）**：
   - 必须同时满足：①有活动页、处于 `rich_mode` 且非只读（`active_ro == ""`）；②来源身份 `uid == active_uid`、`key == active_key`、`rev == active_rev`；③`base_ver` 非空且字节与宿主单元区间合法不越界；④原缓冲 `substr(unit_start, unit_end - unit_start) == expected_before` 逐字符匹配；⑤引擎侧已完成 PLAN-042 `applySourcePatches`、语法边界检查与后置结构不变量（块序/受保护段零漂移、`invertPatches` 逐字节还原）验证。
   - 任一不满足立即整批拒绝，计入 `rich_stale_dropped`，零正文变更、零脏标翻动、零草稿与磁盘写入。
3. **受保护语法降级与安全回退横幅（`store.RichFallback`）**：
   - 命中受保护语法（双链、链接、图片、代码、转义、YAML、表 IAL、未知 `$Ext(`、BOM）、非普通块、跨节点/跨块选区或破坏语法边界的输入时，保持原文 100% 不变与零写请求，展示琥珀色安全回退横幅，明确给出原因、原文行号、UTF-8 字节区间及 `待输入内容` 预览。
   - 过期或来自其他标签页的回退事件直接丢弃（计入 `rich_stale_dropped`），绝不覆盖当前页横幅。
   - `取消` 仅关闭横幅，零原文改动、零写请求。
   - `切回源码并定位` 切换到源码模式并定位选区到精确字节区间，**绝不**静默应用待输入内容、也**绝不**静默丢弃；当存在 `待输入内容` 时展示源码确认条，用户显式点击 `确认应用到源码` 后**仅应用一次**并立即清空挂起状态，重复触发被拒绝。
4. **单一历史与单一保存门**：
   - 每次通过校验的 `RichPatch` 以独立隔离事务同步进入活动页 `CodeEditor` 历史栈，实现源码与富文本跨模式单一 `Ctrl+Z` / `Ctrl+Y` 撤销重做；撤回至 `original_body` 时 `dirty` 清除并结算草稿（`discarded`）。
   - `Ctrl+S` 与宿主保存入口统一走 §5 PLAN-044 `write_source_versioned` 版本化原子保存门。
## 10. 修订绑定文内替换与单步撤销（PLAN-049 · SD-02）

> 状态：**已实现，随 PLAN-049 交付（AC-02）**。权威实现：`auto-down`
> `selection-map.ts`（`findLiteralMatchesInSource` / `computeSingleReplacePatch` /
> `computeNonOverlappingReplaceAllPatches`）、`auto-ui` `editorBridge.ts`
> （`codeEditorReplaceRange` / `codeEditorReplaceBatch`）与 `sourceEol.ts`
> （多同线变更表 `applyChanges`）、`auto-jade` `src/front/editor_store.at`
> （`DocReplaceOne` / `DocReplaceAll`）与 `src/front/app.at`。验证：
> `tests/default-editor/049/`（`049-v02-engine-range-map`、`049-v02-vue-replace`）。

1. **修订门与零写守卫**：
   - 每次文内搜索结果绑定文档当前修订号（`doc_find_rev = active_rev`）。
   - 执行单次替换（`DocReplaceOne`）或全部替换（`DocReplaceAll`）前必须全部通过以下门控，
     任一不满足均拒绝写入（零文本变更、递增 `doc_replace_refused` 并给出可见原因）：
     - 有活动可写源码页（无打开页、只读解码失败文档或只读预览态一律禁止替换）；
     - 查询串非空（空查询禁用按钮且直接调用零写入）；
     - 匹配修订与当前文档修订一致（命中后若用户又编辑了正文，旧修订请求零写入，
       并刷新匹配集合供用户再次确认）；
     - 单次替换同时复核当前命中区间的原文切片与查询一致，防止陈旧区间误写；
     - 至少存在 1 处合法匹配（零命中零写入）。
2. **非重叠逆序与选区范围**：
   - 全部替换仅作用于同一修订下从左到右扫描的非重叠命中集合（如 `"aa"` 在 `"aaaa"`
     中命中 2 处；新串包含旧串如 `"foo" -> "foobar"` 对每处原命中仅替换一次，
     绝不二次扫描或死循环）。
   - 开启「选区」范围时，匹配与替换严格限制在捕获的选区区间 `[doc_find_sel_from, doc_find_sel_to]` 内，
     区间外原文逐字节不变。
3. **单步整体撤销与行尾保真**：
   - 全部替换经 `codeEditorReplaceBatch` 在 CodeMirror 中以**单笔原子事务**
     （`userEvent: 'input.replace.all'`）提交全部非重叠补丁；用户按一次 `Ctrl+Z`
     即可整体还原全部替换前原文。
   - `sourceEol.ts::applyChanges` 支持单笔事务内同一行多处替换与跨行替换，
     同时保留未改动行的原始换行符（LF/CRLF/CR）。
4. **视图恢复零写不变量（AC-03）**：
   - 切页、查找定位（`revealRange`）及重载后视图状态恢复均以 `addToHistory: false`
     的纯选区/视口操作执行，绝不改动 `body`/`original_body`/`dirty`/撤销栈。

## 11. 块级无损补丁（增删移转/行内格式）字节不变式与保护边界（PLAN-059 · SD-02）

> 状态：**已实现（T-01..T-03 完成，待独立复审）**。权威实现：`auto-down` `src/editor/engine/lossless-rich-patch.ts`（`toggleTaskItemPatch` / `insertListItemAfterPatch` / `insertBlockAfterPatch` / `deleteBlockPatch` / `duplicateBlockPatch` / `moveBlockPatch` / `convertBlockTypePatch` / `toggleInlineMarkPatch` / `editCodeBlockLangPatch` / `editCodeBlockBodyPatch` / `editCalloutTypePatch` / `editTableCellPatch` / `addTableRowPatch` / `addTableColPatch`）、`auto-ui` `crates/auto-ui-runtime/src/ui/autodown_editor/lossless.rs`、`auto-jade` `src/front/editor_store.at`。验证：`tests/default-editor/059/`（`059-v01` / `059-v02` / `059-v03`）。

1. **单笔最小包围字节区间不变式**：
   - 全部 12+ 类块级操作均生成**单笔精确 UTF-8 字节区间 `SrcPatch`（`[byteStart, byteEnd) -> replacement`）**，严禁调用整文 `serialize()`。
   - **任务勾选**：`toggleTaskItemPatch` 仅改写 `[ ]` ↔ `[x]` 中间的 **1 个字节**（`byteEnd - byteStart == 1`），不动缩进、列表标记、行内文本与 `[[双链]]`。
   - **块移动（拖拽 / 上移下移）**：`moveBlockPatch` 仅构造覆盖被移动块与目标位最小连续范围 `[minStart, maxEnd)` 的单笔原子补丁，直接切片拼接参与块的原始字节与原始空行间隔，范围外全部块逐字节零改动，且单次 `Ctrl+Z` 原子还原。
   - **块转换 / 代码块 / Callout / 表格**：各自仅修补对应块字节范围、语言标识区间、Callout 类型标识（`[!TYPE]` 内 2–16 字节）或单个单元格区间，保留围栏字符/长度、表格分隔行及外部全部块原样。
2. **UTF-8 BOM、YAML Frontmatter 与 LF/CRLF 保真**：
   - 所有块级补丁均强制 `byteStart >= bomBytes`（绝不触碰文件头 3 字节 BOM），且检测整文行尾规范（`detectDocumentEol`：含 `\r\n` 则新插/转换/代码块正文统一使用 CRLF，否则 LF）。
   - YAML Frontmatter（含 BOM 前缀情形）受绝对置顶与只读保护：在文档首部插块（`afterBlockId == ""`）自动落于 YAML Frontmatter 之后；禁止对 YAML Frontmatter 执行删除、复制、转换或跨其拖拽移动。
3. **UTF-8 字符边界、语法边界与版本一致双端校验**：
   - TS 引擎与 Rust 原生内核双端统一强制校验 `expectedVersion == currentVersion`、`isByteBoundary`（拒绝落入多字节 CJK/Emoji 字符内部的偏移，返回 `cut_codepoint`）、`0 <= byteStart <= byteEnd <= byteLength`（越界返回 `out_of_range`）、围栏闭合注入与表格未转义 `|` 注入拦截，以及 `invertPatches` 逐字节往返一致性校验。
4. **未支持复杂块安全回退边界**：
   - 原始 HTML 块（CommonMark 块级标签如 `<div>`/`<details>`/`<!--`）、YAML Frontmatter、未知扩展 `$Ext(...)`、缩进代码块及数学/Mermaid 块继续归类为 `protected`，保留 `🔒 只读保护` 卡片，任何键入、删除、复制、转换或移动均以 `protected_syntax:<kind>` 拒绝（零原文改动、零磁盘写请求），并沿用 §9 安全回退横幅与源码显式确认路径。

## 12. AutoBase 属性写回 `[0, fmEnd)` 字节不变式、脏缓冲防覆写与并发冲突拒绝（PLAN-063 · SD-02）

> 状态：**已实现（T-01..T-03 完成，待独立复审）**。权威实现：`auto-jade` `src/back/base.at`（`base_query_impl` / `base_patch_prop_impl` / `base_views_{get,set}_impl`）、`src/front/editor_store.at`（`BaseSyncCleanTab`）、`scripts/autobase-client.ts`。验证：`tests/default-editor/063/`（`063-v01` 60/60 断言、`063-v02` 28/28 断言）。

1. **`[0, fmEnd)` 逐字节无损正文不变式**：
   - `POST /api/base_patch_prop` 采用无损剖分（`b_split_doc`），仅允许在可选前导 UTF-8 BOM（`EF BB BF`）之后、闭合界符 `---` 之前的 `[0, fmEnd)` YAML Frontmatter 区间内执行单键替换/新增/删除。
   - 文件头 UTF-8 BOM、原始行尾风格（CRLF vs LF）、Frontmatter 内全部 YAML 注释（`# ...`）与无关自定义键逐字保留；闭合界符之后的整个正文切片 `[fmEnd, len)`（含围栏代码块内的 `---`、双链 `[[...]]`、多字节 CJK 与末尾空行）**不经拆分或重组，保证 100% 逐字节恒等**。
   - 对尚无 Frontmatter 的文档，仅在写入非空属性值时于可选 UTF-8 BOM 之后前插继承原行尾风格的 `---<eol>...<eol>---<eol>` 头部，原正文 100% 逐字节恒等；清空属性时表现为无操作（零写盘）。
2. **工作区边界与路径安全红线**：
   - 仅接受工作区相对 `.md`/`.ad` 路径，前置拒绝绝对路径、盘符、`.`/`..` 穿越段及 `.auto-jade`/`.trash`/点目录路径；通过 `fs.canonical` 双端规范路径恒等校验拒绝一切工作区外逃逸及符号链接间接写入；通过 `fs.versioned_read` 拒绝非合法 UTF-8 二进制文件（`status: "undecodable"`，零写盘）。
3. **PLAN-044 版本门与并发冲突拒绝**：
   - 每次属性写回必须携带最近读取得到的 `expected_version`（空版本一律拒绝）。服务端先读盘核验当前版本，再经 `write_source_versioned_impl(..., "replace")` 原子条件替换落盘；若磁盘版本失配或发生并发修改，一律返回 `ok: false, status: "conflict"` 并保证**零磁盘写入**。
4. **编辑器脏标签防覆写与干净标签无脏同步**：
   - 前端在发起 `/api/base_patch_prop` 前先检查 `EditorStore.tabs`：若目标文档已打开且 `dirty === true`，**直接拦截写回请求（零写盘）**，展示琥珀色警告横幅（`.jade-base-dirty-guard`）提示先保存并还原控件显示值。
   - 若目标文档已打开且 `dirty === false`（干净态），属性写回成功后立即经 `store.BaseSyncCleanTab(path, content, new_version)` 同步更新内存正文、`original_body`、`disk_version` 与挂载 key，确保标签保持 `dirty === false` 且后续保存不触发陈旧版本冲突。
5. **视图配置与用户文档目录严格隔离**：
   - AutoBase 视图偏好仅落 `<user_data_dir>/base-views.json`（`GET /api/base_views_get` 缺失时纯读返默认零建档；JSON 损坏或截断时安全回退默认视图并附 `corrupt: true` 诊断），绝不向工作区或文档目录写入任何配置文件。

## 13. AI 副驾驶零自动覆写、回环地址 SSRF 防护、行级 Diff 修订门禁与单步撤销应用契约（PLAN-065 · SD-02）

> 状态：**已实现（T-01..T-03 完成，待独立复审）**。权威实现：`auto-jade` `src/back/ai_copilot.at`、`src/front/bricks/ai-copilot-ape-contrib.json`、`scripts/ai-copilot-client.ts`。验证：`tests/default-editor/065/`（`065-v01` 与 `065-v02`）。

1. **严格回环 SSRF 防护与零密钥托管**：
   - `auto-jade` 绝不持久化或直接透传任何第三方 LLM API Key，仅通过本地 `auto-ai-daemon`（`aaid`）消费 AI 能力。
   - `ai_validate_loopback_url` 对 `AUTO_JADE_AI_URL` 执行白名单强校验：仅允许 `none`/`disabled`（显式关闭，零出网）或精确形态 `http://127.0.0.1:<port>` / `http://localhost:<port>`（纯数字端口 `1..65535`，至多允许一个尾随 `/`，严禁 `@` 凭据段、非回环主机、`https://`、路径/查询/片段）。任何违规地址均在发包前直接以 `rejected_url: true` 拦截并降级至离线本地模式（零出网请求）。
2. **只读零写盘与 1 跳邻域边界校验**：
   - `GET /api/ai_status` 与 `POST /api/ai_assist` 全程严格零磁盘写入（不触发 `.auto-jade/index.cache` 写盘，不修改工作区任何文档或目录）。
   - 1 跳出链/反链上下文扫描强制执行 `fs.canonical` 工作区根规范路径恒等校验，拒绝软链接逃逸、目录穿越与非 UTF-8 二进制文件。
3. **零自动覆写、行级 Diff 修订门禁与单步可撤销应用**：
   - 所有 AI 改写建议绝不自动写入编辑区或磁盘，必须经 `.jade-ai-diff-card` 行级 LCS Diff 审查卡（标明 `-` 删除行、`+` 新增行与 `base_rev`）由用户显式点击「应用到编辑区」确认。
   - 应用前双门校验：(a) 必须处于可编辑源码态（只读、阅读、预览、块级富文本或无活动文档一律拦截）；(b) 活动文档路径、修订号 `active_rev === proposal.base_rev` 且正文快照未发生漂移——任一不匹配均拦截覆写并展示琥珀色 `.jade-ai-rev-guard` 提示（零编辑改动）。
   - 通过门禁后经 CM6 单笔隔离事务（`codeEditorCompleteRange(..., true)` / `isolateHistory.of('full')`）写入，确保**一次 `Ctrl+Z` 逐字节完整还原**；回答文本渲染全程经 HTML 转义杜绝 XSS。
4. **推荐标签无损 Frontmatter 写回与排他新建笔记**：
   - 点击「`+ 追加标签（无损 FM）`」前优先检查活动标签脏态：若 `dirty === true`，直接拦截并展示 `.jade-ai-dirty-guard`（零写盘）；仅干净标签可携带最新 `expected_version` 调用 PLAN-063 `POST /api/base_patch_prop` 修补 `[0, fmEnd)` Frontmatter（保证 UTF-8 BOM、CRLF/LF、YAML 注释与正文 100% 逐字节恒等），随后经 `BaseSyncCleanTab` 保持打开标签干净态。
   - 点击「另存为新笔记」严格调用 PLAN-044 `POST /api/write_source_versioned(..., "create")` 排他新建，绝不覆写既有同名文档。

## 14. AutoCanvas `.canvas` 路径边界隔离、损坏 JSON 零静默覆写与 PLAN-044 版本保存契约（PLAN-066 · SD-02）

> 状态：**已实现（T-01..T-03 完成，待独立复审）**。权威实现：`auto-jade` `src/back/canvas.at`、`scripts/autocanvas-client.ts`。验证：`tests/default-editor/066/`（`066-v01` 与 `066-v02`）。

1. **严格 `.canvas` 工作区路径与符号链接拒绝**：
   - `cv_validate_rel_path` 仅接受工作区相对 `.canvas` 文件（后缀不区分大小写且必须具非空 stem），前置拒绝绝对路径、Windows 盘符/冒号、反斜杠、控制字符、空段、`.`/`..` 穿越段及任何点前缀隐藏段（如 `.auto-jade/`、`.trash/`、`.hidden.canvas`）。
   - `GET /api/canvas_list`、`POST /api/canvas_read` 与 `POST /api/canvas_save`（`create` 与 `replace`）全路径通过 `fs.canonical` 校验文件及已有祖先目录规范路径严格等于 `<ws_canon>/<rel>`，全面拒绝文件级与目录级符号链接读取或写入（零磁盘写入）。
2. **损坏 JSON Canvas 零静默覆写与保存锁定**：
   - `POST /api/canvas_read` 对磁盘原文校验 JSON 合法性（`serde_json` 解析为根对象 `{...}`，且若含 `nodes`/`edges` 键则必须为 JSON 数组）。若文件损坏，服务端按只读返回 `{ ok: true, path, content, expected_version, corrupt: true, error: "Invalid JSON Canvas format" }`，**严格零磁盘写入、零静默覆写**。
   - 前端打开损坏白板时展示琥珀色警告横幅（`.jade-canvas-corrupt-banner`），明确提示未覆写原文件并锁定保存按钮与 `Ctrl+S`（直至用户新建或修复后重新读取）。
3. **PLAN-044 排他新建、版本冲突拒写与未知字段保真**：
   - `POST /api/canvas_save` 强制校验待写 `content` 为合法 JSON Canvas 根对象（非法 JSON 直接以 `status: "invalid-json"` 拒写，零落盘）。
   - `mode == "create"` 经 PLAN-044 `write_source_versioned_impl(..., "create")` 排他创建，目标已存在时返回 `status: "exists"` 且零覆写。
   - `mode == "replace"` 强制要求非空 `expected_version` 与磁盘当前 SHA-256 版本一致；空版本或陈旧版本一律返回 `ok: false, status: "conflict"` 且**零磁盘写入**。
   - 序列化落盘保留所有 JSON Canvas 1.0 未知顶层、节点级与连线级扩展字段不丢弃；「思考卡转独立笔记 `.ad`」同样执行严格分段路径校验（拒绝穿越段、绝对路径、反斜杠、控制字符及 `.auto-jade/` / `.trash/` / `.hidden.ad` 等点前缀段）并经 PLAN-044 `mode="create"` 排他创建，遇重名或非法路径安全拒绝零写盘并保持原卡片不变。
   - 渲染与几何计算严格强制数值有限化（`safeCoord`/`safeDim`）与 `nodes`/`edges` 非对象元素容错，杜绝恶意 `.canvas` 节点坐标属性逃逸注入 XSS 或空元素崩溃；后端 JSON 响应经 RFC 8259 完整控制字符转义（`json.encode`），确保含控制字符的损坏 `.canvas` 亦可靠返回 `corrupt: true`。

## 15. `/api/link_mention` 字节区间内容复核、周期笔记排他新建与脏缓冲防覆写不变式（PLAN-067 · SD-03）

> 状态：**已实现（T-01..T-03 完成，待独立复审）**。权威实现：`auto-jade` `src/back/vault_health.at`、`scripts/health-calendar-client.ts`。验证：`tests/default-editor/067/`（`067-v01` 与 `067-v02`）。

1. **`POST /api/link_mention` 写入前四重核验与单区间逐字节恒等不变式**：
   - ① **工作区与符号链接边界**：前置校验工作区相对 `.md`/`.ad` 路径（拒绝穿越段、绝对路径、反斜杠、控制字符、点目录/点文件），经 `fs.canonical` 严格核验文件规范路径等于 `<ws_canon>/<rel>`，且经 `fs.versioned_read` 确认合法 UTF-8。
   - ② **PLAN-044 并发版本门**：强制要求非空 `expected_version` 与磁盘现行版本严格一致；空版本或陈旧版本一律返回 `{ ok: false, status: "conflict" }` 且**零磁盘写入**。
   - ③ **UTF-8 字符边界与原文切片防漂移**：核验 `0 <= byte_start < byte_end <= total_bytes`、起止偏移均落在合法 UTF-8 字符边界（`ranges.cw > 0`），且 `content.sub(byte_start, byte_end) == expected_match`；任一失配返回 `{ ok: false, status: "mismatch" }` 且**零磁盘写入**。
   - ④ **目标双链名净化**：拒绝含 `[[`、`]]`、`|`、换行或 ASCII 控制字符的 `target_stem`（`status: "invalid-target"`，零写入）。
   - 仅拼接 `content[0..byte_start] + replacement + content[byte_end..total_bytes]` 并经 PLAN-044 `write_source_versioned_impl(..., "replace")` 原子替换落盘，保证目标区间外全部字节（UTF-8 BOM、CRLF/LF、YAML Frontmatter、末尾空行）**100% 逐字节恒等**。
2. **编辑器脏标签防覆写与干净标签无脏同步**：
   - 点击「转为双链」（`.jade-link-mention-btn`）前，前端先检查 `EditorStore.tabs`：若源文档已在编辑区打开且 `dirty === true`，直接拦截请求并展示琥珀色守卫横幅（`.jade-mention-dirty-guard`：「源文档有未保存修改，请先保存后再转为双链」），保证**零后端请求、零磁盘写入**。
   - 若源文档已打开且为干净态（`dirty === false`），落盘成功后立即经 `store.BaseSyncCleanTab(path, content, expected_version)` 同步内存正文与 `disk_version`，标签继续保持 `dirty === false` 不串脏。
3. **周期笔记严格格式校验与排他创建**：
   - `POST /api/periodic_note` 仅接受精确 `YYYY-MM-DD`（含闰年与月天数校验，拒绝 `2026-02-31`、`../evil` 等）或 `YYYY-Www`（`01..53`，拒绝 `2026-W99`）；非法键值一律返回 `{ ok: false, error: "invalid periodic key" }` 且**零磁盘写入**。
   - 检查 `daily` 目录及目标文件非符号链接：若 `daily/<key>.ad` 或 `daily/<key>.md` 已存在，直接返回 `{ ok: true, path, created: false, existed: true }` 绝不覆写；仅在均不存在时经 PLAN-044 `write_source_versioned_impl(..., "create")` 排他新建。
4. **纯只读扫描零写盘与 RFC 8259 控制字符转义**：
   - `POST /api/unlinked_mentions`、`GET /api/calendar_overview` 与 `GET /api/vault_health` 全程严格零磁盘写入，自动跳过点目录、符号链接与非 UTF-8 文件；所有 JSON 字符串经 `json.encode` 完整转义控制字符，前端所有摘要/标题/路径渲染均经 HTML 转义杜绝 XSS。

## 16. 跨文件批量替换四重校验、脏标签自动禁选与逐字节恒等不变式（PLAN-068 · SD-03）

> 状态：**已实现（T-01..T-03 完成，待独立复审）**。权威实现：`auto-jade` `src/back/hybrid_search.at`、`scripts/hybrid-search-client.ts`。验证：`tests/default-editor/068/`（`068-v01` 与 `068-v02`）。

1. **检索与替换计划严格只读零写盘**：
   - `POST /api/hybrid_search` 与 `POST /api/workspace_replace_plan` 均为纯只读扫描，严禁产生任何工作区或缓存文件写入，并自动跳过点目录、符号链接与非 UTF-8 二进制文件。
   - 当 `skip_fm_and_code == true`（默认）时，`workspace_replace_plan` 严格跳过 `[0, fmEnd)` YAML Frontmatter（完整支持 UTF-8 BOM 与 CRLF/LF）以及围栏代码块（```` ``` ```` / `~~~`），绝不误改元数据或代码示例。
2. **`POST /api/workspace_replace_commit` 逐文件四重安全校验**：
   - 每个勾选文件独立核验，单文件失败仅跳过该文件并如实汇报状态，不影响批次内其余合法文件：
     - ① **工作区与符号链接边界**：前置拒绝路径穿越、绝对路径、反斜杠、控制字符与点目录/点文件，经 `fs.canonical` 校验目标规范路径严格等于 `<ws_canon>/<rel>`，且经 `fs.versioned_read` 确认合法 UTF-8；否则跳过记 `status: "invalid"`（零写盘）。
     - ② **PLAN-044 并发版本门**：强制核验非空 `expected_version` 与磁盘当前版本一致；空版本或陈旧版本一律跳过记 `status: "conflict"`（零写盘）。
     - ③ **UTF-8 字符边界、非重叠与原文防漂移**：逐项核验 `0 <= byte_start < byte_end <= total_bytes`、起止偏移均落在合法 UTF-8 字符边界（`ranges.cw > 0`）、所有区间按 `byte_start` 排序严格不重叠且 `content.sub(byte_start, byte_end) == expected_match`；任一失配立即跳过记 `status: "mismatch"`（零写盘）。
     - ④ **逆序区间拼接与 PLAN-044 原子落盘**：仅在四重核验全通过后，按 `byte_start` 降序仅替换 `[byte_start, byte_end)` 字节段，保证 UTF-8 BOM、CRLF/LF 行尾、YAML Frontmatter、围栏代码块及全部未命中字节 **100% 逐字节恒等**，再经 `write_source_versioned_impl(..., "replace")` 原子写盘。
3. **前端脏标签自动禁选保护与干净标签无脏同步**：
   - 渲染预览与提交前均实时扫描 `EditorStore.tabs`：凡已在编辑器打开且 `dirty === true` 的文档，其勾选框强制禁选并取消勾选，展示琥珀色守卫徽章（`.jade-hs-dirty-guard`：「未保存修改 · 已自动保护跳过」），绝不发往 `/api/workspace_replace_commit`（零磁盘写入）。
   - 已打开且处于干净态（`dirty === false`）的文档在替换成功后，立即调用 `store.BaseSyncCleanTab(path, content, expected_version)` 原地同步内容与磁盘版本，保持 `dirty === false` 且杜绝假脏或陈旧版本冲突。
4. **RFC 8259 转义与全链路 XSS 防护**：
   - 后端所有 JSON 字符串经 `json.encode(s)` 完整转义；前端检索命中摘要、文档标题、标签及跨文件红删绿增 Diff 预览行均经严格 HTML 转义（`escapeHtml`），杜绝任意恶意 Markdown/HTML 注入执行脚本。

## 17. `/api/task_toggle` 精确 1 字节原地替换不变式、今日快速收集安全与脏缓冲守卫（PLAN-069 · SD-02）

> 状态：**已实现（T-01..T-03 完成，待独立复审）**。权威实现：`auto-jade` `src/back/tasks.at`、`scripts/autotasks-client.ts`。验证：`tests/default-editor/069/`（`069-v01` 与 `069-v02`）。

1. **全库任务查询严格只读零写盘**：
   - `GET /api/tasks_query` 严禁产生任何工作区或缓存磁盘写入，自动跳过点目录/点文件、符号链接与非 UTF-8 二进制文件。
   - 严格跳过 `[0, fmEnd)` YAML Frontmatter（完整支持 UTF-8 BOM + CRLF/LF）与围栏代码块（```` ``` ```` / `~~~`），并在解析截止日期（`📅 YYYY-MM-DD` / `due:YYYY-MM-DD`）、优先级（`⏫`/`P0`、`🔼`/`P1`、`🔽`/`P2`）与 `#tag` 时严格跳过行内反引号代码段，绝不将元数据或代码示例误判为可勾选待办。
2. **`POST /api/task_toggle` 四重安全核验与精确 1 字节恒等不变式**：
   - 任意磁盘写入前必须依次通过四层核验，任一失败立即拒绝并返回诊断状态，保证**零磁盘写入**：
     - ① **工作区与符号链接边界**：前置拒绝路径穿越、绝对路径、反斜杠、控制字符与点路径，经 `fs.canonical` 严格核验目标规范路径等于 `<ws_canon>/<rel>`，且经 `fs.versioned_read` 确认合法 UTF-8。
     - ② **PLAN-044 并发版本门**：强制要求非空 `expected_version` 与磁盘当前版本严格一致；空版本或陈旧版本一律返回 `{ ok: false, status: "conflict" }`（零写盘）。
     - ③ **精确字节偏移、UTF-8 边界与任务行结构复核**：核验 `1 <= marker_byte_offset < total_bytes - 1`、前后字节均落在合法 ASCII/UTF-8 字符边界（`ranges.cw`）、`bytes[off-1] == "["`、`bytes[off+1] == "]"`、`bytes[off]` 与 `expected_checked` 一致（`false` 必为 `" "`，`true` 必为 `"x"` 或 `"X"`），且 `off` 确实位于 Frontmatter 与围栏代码块之外的合法任务行复选框位置；任一失配返回 `{ ok: false, status: "mismatch" }`（零写盘）。
     - ④ **精确单字节拼接与 PLAN-044 原子落盘**：仅替换 `[marker_byte_offset, marker_byte_offset + 1)` 单个 ASCII 字节（`" "` ↔ `"x"`），保证 `new_bytes.len() === old_bytes.len()` 且除 `marker_byte_offset` 处 1 字节外，文件全部字节（UTF-8 BOM、CRLF/LF、YAML Frontmatter、缩进、双链、末尾空行）**100% 逐字节恒等**，再经 `write_source_versioned_impl(..., "replace")` 原子写盘。
3. **`POST /api/task_quick_add` 单行净化、严格日期校验与无损追加**：
   - 正文剔除 `\r`/`\n` 及控制字符防止多行注入；空正文、非法日历日期（如 `2026-02-31`）或非法优先级一律返回 `status: "invalid"` 且**零磁盘写入**。
   - 严格校验 `daily/` 目录与目标今日笔记均非符号链接且位于工作区内（软链 `daily/` 或软链笔记一律拒绝 `status: "out-of-scope"` 且零写盘）；既有笔记追加时完整保留原 UTF-8 BOM、CRLF/LF 行尾与全部已有字节（经 PLAN-044 `"replace"`），缺失时套用合法日模板经 PLAN-044 `"create"` 排他新建。
4. **前端脏标签自动锁护、干净标签无脏同步与防陈旧状态**：
   - 渲染与点击勾选前均检查 `EditorStore.tabs`：若源文档打开且 `dirty === true`，复选框强制禁用并展示琥珀色守卫徽章（`.jade-task-dirty-badge`：「文档有未保存修改 · 请先保存」），零后端请求、零磁盘写入；快速收集前同样检查今日笔记是否打开且脏，若脏则拒写并展示 `.jade-tasks-dirty-guard`（零磁盘写入）。
   - 干净打开标签在勾选或快速收集写回成功后，立即调用 `store.BaseSyncCleanTab(path, content, expected_version)` 原地同步正文与磁盘版本，保持 `dirty === false`；单调 `querySeq` 与在途勾选锁防止陈旧行误操作；全链路经 `json.encode(s)` 与 `escapeHtml` 杜绝注入与 XSS。

## 18. AutoMigrate 导入自循环/冲突防覆写、静态站输出隔离与孤儿附件可逆归档不变式（PLAN-072 · SD-02）

> 状态：**已实现（T-01..T-03 完成，待独立复审）**。权威实现：`auto-jade` `src/back/migrate.at`、`scripts/automigrate-client.ts`。验证：`tests/default-editor/072/`（`072-v01` 与 `072-v02`）。

1. **导入源边界与排他零覆写不变式（`POST /api/migrate_preview` & `POST /api/migrate_import`）**：
   - **源目录自循环与软链拒绝**：`source_dir` 必须为存在的绝对非根目录路径，且经 `fs.canonical` 核验等于自身规范路径（拒绝符号链接及含符号链接的父路径），并且**严禁等于、位于当前工作区内部或作为当前工作区的祖先目录**（彻底杜绝导入自循环递归）。
   - **目标子目录边界**：`target_subdir` 逐段校验，拒绝首尾 `/`、`.`、`..`、点前缀隐藏目录（`.auto-jade`/`.trash`/`.hidden`）、反斜杠、冒号与控制字符；写盘前复核工作区内既有祖先目录非符号链接。
   - **预览零写盘与排他落盘**：`migrate_preview` 全程严格零写盘；`migrate_import` 跳过所有已存在目标或批次内重名冲突文件（`status: "conflict"`），仅对无冲突文档调用 PLAN-044 `write_source_versioned_impl(dest, "", content, "create")` 排他新建，既有工作区文件 100% 字节恒等绝不覆写。
   - **链接改写语法保护**：相对 `.md`/`.ad` 链接转 `[[双链]]` 严格跳过 UTF-8 BOM、YAML Frontmatter、围栏代码块（```` ``` ```` / `~~~`）、行内反引号与反斜杠转义，仅在正文安全区执行并支持完整 UTF-8 百分号解码与 Notion 32 位 Hex UUID 剥离。
2. **离线静态 HTML 知识站输出隔离与防 XSS 不变式（`POST /api/export_static_site`）**：
   - **输出目录严格隔离**：`out_dir` 必须为绝对非根目录路径，最深已有祖先目录必须为非符号链接真实目录，且 `out_dir` **严禁等于、位于当前工作区内部或作为当前工作区的祖先目录**；导出全程对当前工作区执行**零磁盘写入**。
   - **全链路 HTML/Script 防 XSS**：所有文档标题、路径、正文、反链与站点标题经严格 HTML 转义（`& < > " '`），Markdown 链接阻断 `javascript:`/`vbscript:`/`data:` 危险协议，内嵌至 `<script>` 的搜索索引 JSON 将 `<`、`>`、`&` 转义为 `\u003c`/`\u003e`/`\u0026`，杜绝 `</script>` 逃逸与 `<img onerror>` 执行。
3. **孤儿附件纯只读巡检与校验后可逆归档不变式（`GET /api/orphan_assets` & `POST /api/orphan_assets_trash`）**：
   - **范围与软链守卫**：仅扫描并操作严格位于 `<ws_root>/assets/` 内的规范非符号链接常规文件（`fs.canonical(full) == <ws_canon>/assets/<rel>`）；`orphan_assets` 全程零写盘，引用比对同时覆盖原始路径与 URL 百分号解码路径（含 Markdown 图片/链接、HTML `src`/`href` 与 `![[...]]` 嵌入）。
   - **先验后删可逆归档**：`orphan_assets_trash` 拒绝任意非 `assets/` 路径、路径穿越、点路径或符号链接；先核验 `.auto-jade/trash/assets/` 非符号链接，再以 `O_EXCL` 排他方式将原始字节写入 `.auto-jade/trash/assets/<ts>-<idx>-<safe_name>`，完成磁盘存在性、字节大小与 SHA-256 完整性读回校验后才移除 `assets/` 源文件，严禁不可逆硬删或覆写既有归档。

## 19. AutoFlash 零文档污染隔离状态存储、损坏回退与 SM-2 校验契约（PLAN-073 · SD-02）

> 状态：**已实现（T-01..T-03 完成，待独立复审）**。权威实现：`auto-jade` `src/back/flashcards.at`、`scripts/autoflash-client.ts`。验证：`tests/default-editor/073/`（`073-v01` 与 `073-v02`）。

1. **工作区与原文档 100% 零写盘红线**：
   - `GET /api/flashcards_query`、`POST /api/flashcard_review` 与 `POST /api/flashcard_reset` 全程对用户工作区目录及任意 `.md`/`.ad` 原文档执行**严格零磁盘写入**，绝不向笔记正文写入 `<!--SR:...-->` 注释或修改 Frontmatter。
   - 全部 SM-2 间隔重复状态唯一落盘于隔离路径 `<user_data_dir>/flashcards-sm2.json`（与 `bookmarks.json`、`base-views.json` 同级隔离）；查询接口在状态文件缺失时返回空默认状态（`corrupt: false`）且对 `<user_data_dir>` 同样零写盘。
2. **解析语法保护与输入强校验**：
   - 工作区扫描仅纳入经 `fs.canonical` 核验的非符号链接常规 UTF-8 `.md`/`.ad` 文件，跳过隐藏点目录/点文件、符号链接与非法 UTF-8 字节流；抽取过程严格跳过 YAML Frontmatter（含 BOM + CRLF/LF）、多长度围栏代码块（```` ``` ```` / `~~~`）与单/多反引号行内代码；问答分隔符强制要求两侧空白（` :: `），杜绝 Rust/C++ `std::fs::read` 命名空间误报；挖空语法 `==...==` 仅在显式标注 `#flashcard` 或 `#复习` 的文档中启用并忽略 `====`/`===`。
   - `POST /api/flashcard_review` 强制校验 `card_id`（1..128 位安全字符 `[A-Za-z0-9_-]`）、`rating ∈ {1, 2, 3, 4}` 及可选 `date_override`（合法格里高利历 `YYYY-MM-DD`），非法输入立即返回 `{ ok: false, error }` 且零写盘。
3. **确定性定点 SM-2 不变式与损坏安全回退**：
   - SM-2 易度因子以整数定点 `ease_x100` 存储并强制钳位于 `[130, 350]`（默认 `250`），四档评分（重来重置 `reps=0, iv=1`、困难温和增长、良好 `1 → 6 → round(iv * EF)`、简单奖励增长）全程采用无浮点误差整数算术与 Howard Hinnant 纯整数日历日期加减。
   - 若 `<user_data_dir>/flashcards-sm2.json` 发生截断、语法损坏、非对象根或版本不匹配，`flashcards_query` 绝不崩溃、绝不覆盖工作区，立即安全回退为空进度并返回 `corrupt: true` 与可读中文诊断；前端通过全量 `escapeHtml`、单调 `loadSeq`、在途 `reviewing` 锁与外部输入框/模态守卫确保零 XSS 与零按键劫持。

## 20. AutoSnap 内容寻址快照隔离、SHA-256 完整性校验、损坏降级与恢复安全契约（PLAN-074 · SD-02）

> 状态：**已实现（T-01..T-03 完成，待独立复审）**。权威实现：`auto-jade` `src/back/snapshots.at`、`scripts/autosnap-client.ts`。验证：`tests/default-editor/074/`（`074-v01` 与 `074-v02`）。

1. **零 `.git` 污染与只读零写盘不变式**：
   - 全部快照数据唯一落盘于 `<ws_root>/.auto-jade/snapshots/v1/`（`blobs/<sha256>` 与 `manifests/<snap_id>.json`），零外部 `git` 依赖；每次读写均核验路径前缀 `.auto-jade/snapshots/v1/{blobs,manifests}` 为工作区规范非符号链接目录。
   - `GET /api/snapshots_list` 与 `POST /api/snapshot_diff` 严格只读：当 `.auto-jade/snapshots/v1/` 不存在时绝不建目录、绝不写盘；`POST /api/snapshot_create` 与 `POST /api/snapshot_delete` 绝不对用户工作区任意文档执行任何写入或删除。
2. **路径边界、SHA-256 去重与篡改阻断**：
   - 快照捕获与恢复目标严格限制在工作区规范非符号链接 UTF-8 `.md`/`.ad`/`.canvas` 文档内（经 `fs.canonical` 校验等于 `<ws_canon>/<norm>`），拒绝 `..`、绝对路径、反斜杠、控制字符、点目录/点文件（`.auto-jade/`、`.git/`、`.hidden/`）、符号链接与非 UTF-8 文件；`snap_id` 强制匹配 `[A-Za-z0-9_-]{1,96}`。
   - 写入 blob 时核验落盘文件 SHA-256 与字节长度一致；读取差异或执行任意恢复（`copy` / `overwrite`）前必须重算 blob SHA-256 与 manifest 记录一致，任何截断/缺失/篡改均返回 `blob_verified: false, blob_corrupt: true`（恢复返回 `status: "blob-corrupt"`）并零写盘阻断。
   - 损坏或截断的 manifest 由 `snapshots_list` 隔离计入 `corrupt_count` 而不影响其余有效快照；`snapshot_delete` 在检测到仍有损坏 manifest 存在时主动跳过 blob GC（`gc_skipped: true`），防止误删可能仍被损坏清单引用的内容块。
3. **PLAN-044 乐观锁、PLAN-055 可逆历史与前端脏标签保护**：
   - `mode: "copy"` 严格走 PLAN-044 `write_source_versioned_impl(..., "create")`（`O_EXCL` 排他新建），绝不覆写既有文件；省略 `target_path` 时自动生成不冲突的 `<stem>.snap-<short>.<ext>`。
   - `mode: "overwrite"` 恢复磁盘既有文件时强制要求非空且匹配磁盘现值的 `expected_version`（缺失或过时返回 `{ ok: false, status: "conflict" }` 且零写盘），通过 `write_source_versioned_impl(..., "replace")` 先将覆写前版本两阶段暂存提交至 PLAN-055 本地版本历史后再原子替换，逐字节保真还原 UTF-8 BOM 与 CRLF；对已从工作区删除的文件则核验祖先目录非符号链接后排他新建。
   - 前端在检测到所选文件处于打开且未保存脏标签状态时强制禁用「安全恢复到当前文件」并展示显式告警，绝不静默覆盖内存未保存修改；对干净打开标签通过 `BaseSyncCleanTab` 无脏实时同步；焦点隔离、外部输入/模态守卫与全量 `escapeHtml` 杜绝按键泄漏与 XSS。

## 21. AutoCite 书目解析隔离、`.bib` 无损版本追加、文献笔记排他创建与防 XSS 契约（PLAN-075 · SD-02）

> 状态：**已实现（T-01..T-03 完成，待独立复审）**。权威实现：`auto-jade` `src/back/citations.at`、`scripts/autocite-client.ts`。验证：`tests/default-editor/075/`（`075-v01` 与 `075-v02`）。

1. **纯只读联合索引与损坏隔离不变式**：
   - `GET /api/citations_index` 严格只读（100% 零写盘）；工作区扫描仅纳入经 `fs.canonical` 核验的非符号链接常规 UTF-8 `*.bib`、`*.csl.json` 及 `.md`/`.ad` 文件，跳过隐藏点目录/点文件（`.hidden/`、`.git/`、`.auto-jade/`）、越界符号链接与非 UTF-8 字节流。
   - 损坏或截断的 `.bib` / `.csl.json` 条目由解析器安全隔离并记录至 `parse_warnings[]`（含文件名、行号与诊断），绝不导致服务崩溃或丢弃同文件/其余文件中的合法书目条目。
   - 正文引文扫描严格跳过 BOM+CRLF YAML Frontmatter、多长度围栏代码块（```` ``` ```` / `~~~`）与单/多反引号行内代码，且仅匹配紧随 `[` 或 `;` 后可选空白的 `@key`（`^[A-Za-z0-9][A-Za-z0-9_.:-]{0,95}$`），彻底杜绝邮箱 `user@host.com`、`[a@b]` 及 `[[@wikilink]]` 误判。
2. **`.bib` 无损版本化追加与文献笔记排他创建**：
   - `POST /api/citation_add_bib` 强校验 `citekey` 格式、`entry_type` 白名单、非空 `title` 与规范非软链工作区内 `.bib` 路径（拒绝 `..`、绝对路径、反斜杠、控制字符、点目录与符号链接）；自动净化字段值中的控制字符并平衡/转义未闭合花括号，防止破坏 `.bib` 语法结构；拒绝工作区全范围（含 `.bib`/`.csl.json`/文献笔记）重复 `citekey`（返回 `status: "duplicate"` 且零写盘）。
   - 目标 `.bib` 不存在时通过 PLAN-044 `write_source_versioned_impl(..., "create")`（`O_EXCL`）排他新建；已存在时强制要求非空且匹配磁盘现值的 `expected_version`（缺失或过时返回 `status: "conflict"` 且零写盘），追加时 100% 逐字节保真保留既有文件全部字节（含 UTF-8 BOM、CRLF 与注释）。
   - `POST /api/citation_create_note` 强校验 `citekey` 与规范非软链目录（默认 `literature`），严格走 PLAN-044 `create`（`O_EXCL`）排他创建 `<folder>/<safe_citekey>.ad`，目标已存在时返回 `status: "exists"` 且零覆写。
3. **前端编辑安全、焦点隔离与防 XSS 契约**：
   - 前端「本文参考文献」实时解析直接读取活动编辑器内存缓冲 `active_body`，零写盘；向源码编辑器插入 `[@citekey]` 与 `## 参考文献` 节统一走 CM6 单步隔离事务（`bridge.completeRange(..., true)`，一次 `Ctrl+Z` 完整撤销），在只读/预览态或无活动文档时自动拦截并提示（零写入）。
   - 全部书目卡片、详情检查器、引文预览、反链摘要、解析告警与阅读态悬停浮卡严格经 `escapeHtml` 转义；外链 `url` / `doi` 仅允许安全 `http://` / `https://` 协议，彻底拦截 `javascript:` / `data:` / `vbscript:` 载荷；焦点隔离（开启即离焦 `.cm-editor` 并聚焦 `.jade-cite-shell`）与分层 `Escape` 守卫杜绝按键劫持。

## 22. AutoQuery 纯只读求值隔离、DSL 边界校验、防脚本注入/XSS 与单步可撤销插入契约（PLAN-076 · SD-02）

> 状态：**已实现（T-01..T-03 完成，待独立复审）**。权威实现：`auto-jade` `src/back/autoquery.at`、`scripts/autoquery-client.ts`。验证：`tests/default-editor/076/`（`076-v01` 与 `076-v02`）。

1. **100% 纯只读求值与 DoS / 路径穿越红线**：
   - `POST /api/autoquery_eval` 对用户工作区目录及 `<user_data_dir>` 全程执行**严格零磁盘写入**；工作区扫描仅纳入经 `fs.canonical` 核验等于 `<ws_canon>/<norm>` 的规范非符号链接 UTF-8 `.md`/`.ad` 文件，严格跳过隐藏点目录/点文件（`.hidden/`、`.git/`、`.auto-jade/`）、越界符号链接与非法 UTF-8 字节流。
   - 扫描文档总数硬上限 2000 篇（超限返回 `truncated: true`），返回条数 `limit` 强制钳位于 `[1, 200]`；`from:` 与 `-path=` 目录范围严禁 `..`、绝对路径 `/...`、反斜杠 `\`、冒号 `:`、控制字符及点目录（如 `.auto-jade/`），非法输入与未知/残缺 DSL 语法统一返回 `{ ok: false, errors: [{ line, code, message }] }` 绝不崩溃。
   - 正文字数、行内 `#tag`、双链出入度与 `- [ ]`/`- [x]` 任务抽取严格跳过 BOM+CRLF YAML Frontmatter、多长度围栏代码块（```` ``` ```` / `~~~`）与单/多反引号行内代码；数值聚合采用整数定点运算并在 `metric_count == 0` / `tasks_total == 0` 时保证零除零安全；全部 JSON 字符串经 `json.encode` 序列化（RFC 8259 控制字符安全）且遍历按 UTF-8 标量宽度 `cw` 步进。
2. **内嵌活视图零正文改写与零脚本执行 / 防 XSS 契约**：
   - 前端水合器仅在只读预览、阅读模式、分屏预览与块级富文本视图中挂载独立只读容器 `.jade-aq-embed-host`，绝不修改 `.cm-editor` 源码视图、底层原文档字节或 `active_dirty` 状态，并通过单调 `hydrateSeq` 丢弃过期并发求值结果。
   - 全链路零 `eval` / `new Function` / 原始 HTML 注入，全部文档标题、Frontmatter 自定义属性值、标签、任务文本、路径与语法错误诊断均严格经 `escapeHtml` 转义渲染。
3. **单步可撤销插入与焦点隔离契约**：
   - 无代码查询构建器点击「插入查询块到当前文档」仅在可编辑源码模式（非只读、非预览、非阅读、非块级只读）下经 CM6 单步隔离事务（`bridge.completeRange(..., true)`）插入完整 ```` ```autoquery\n...\n``` ```` 源码块，一次 `Ctrl+Z` 完整撤销；只读/预览态自动阻断并展示琥珀色警告横幅（零改写）。
   - 构建器浮层 `.jade-query-shell` 具备 `tabindex="-1"`，开启即同步离焦背景 `.cm-editor` 并聚焦 `.jade-query-shell`；与全部主区浮层双向互斥，受守卫的 `Escape` 键关闭构建器并精准归还焦点至 `.cm-content`。






