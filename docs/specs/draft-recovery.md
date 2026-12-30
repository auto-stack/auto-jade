# draft-recovery — 草稿持久化与重启恢复（PLAN-031 落位）

范围：工作区本地草稿检查点协议、启动发现与恢复副本、关闭/退出/保存的
快照门与结算语义。权威实现：`src/back/drafts.at`（协议本体）+
`src/back/api.at` draft_* 七端点 + `src/front/editor_store.at`
（DraftDrainOf/DraftSettleOf/DraftRecover/QuitKeepClose/QuitSaveClose/
ConfirmKeepClose）+ `src/front/app.at`（恢复面板/状态栏提示/弹层动作）。
本文件是局部新规范（PLAN-031 SD-01/02/05）；`docs/ARCHITECTURE.md`
单源与双轨纪律继续适用。协议决策与 T-01 实证 =
`docs/plans/attachments/031-draft-protocol.md`。

## 1. 检查点协议（SD-01）

**存储**：工作区本地 `.auto-jade/drafts/v1/d%04d/`（点前缀目录 walk 忽略
D-33①——树/检索/反链/页面数零感知，probe+e2e 双面直证）。每稳定文档
身份一目录：`c%05d.body`（正文原始字节）+ `.orig`（原文基准）+
`.meta`（行式 k=v：schema/event/epoch/erev/len 字符+slen 字节/
sha 文件面/path/name/at）+ `s%05d.meta` 结算墓碑（永留）。

**身份与修订**：doc_id 后端盘扫 max+1 分配（d0001 起，永不复用既有
名——与编辑器 key/nonce/tab 索引彻底分离，PLAN-030 reload nonce 改
key 不影响草稿身份）。erev = 前端逻辑修订单调递增；seq = 后端记录序
（c*/s* 墓碑全计 max+1——半写残件与已结算 seq 均占号，号序即史序）。
epoch = 会话代次（只读盘扫 max+1，一 session 一调用持值复用）。

**写 = 新 seq 直写 + 确认四步**：body 写→读回逐字比对 → orig 写→读
回比对 → 三重校验面（len 字符/slen 字节 fs.size/sha256 磁盘字节）→
meta 写→读回解析复核 → 才回执 `ok:<seq>`。任一步失败 `err:<code>`
残件留盘（该 seq 已占号），前序有效记录不受影响。**恢复 = 只读枚
举**：逐目录校验，settle_erev 门排除已结算域（**迟到旧写入 erev ≤
settle_erev 不复活**），erev 最大有效者为 pending；损坏/畸形文件保留
原样入 bad[] 线索不删不重建；枚举零写面。**结算**：墓碑写→读回复核
→清理 ≤seq 检查点三件组（best-effort，残留被门双保险排除）→ 墓碑
永留 = 重启不复活的持久凭据。

**字符与编码**：正文/原文走独立文件原始字节（零转义层）；CJK、
emoji（4 字节）、引号、反斜杠、tab、CRLF、尾随换行、空正文全保真
（probe 双臂 + 磁盘 Buffer 逐字节对照）。`len`=字符数（PLAN-055
语义）、`slen`=字节数（fs.size）、`sha`=文件面 SHA256——三重正交。
预览（展示域）= 净化面：反斜杠加倍 + 控制字符可见符号 + 引号换单引
号（严格合法 JSON）。原文件只由显式保存改写——草稿协议零 wiki 页面
触碰（写前/写后/枚举后 wiki 树 hash 恒等直证）。

## 2. 恢复体验（SD-02）

**启动发现**：Init 调 draft_pending 只读枚举 → 行集（doc/seq/erev/
path/name/at/len/preview）+ 逐行**来源实读三态**（intact=原文件未变/
changed=已变化/missing=不存在/untitled——exists+read_wiki 对照草稿
正文，mtime 不作判据）。有待恢复项 = 状态栏非模态提示（条数）+ 视图
菜单「待恢复草稿」开面板；**不自动弹模态层**（劫持全应用点击面，
T-04 实勘否决）。关闭面板不丢记录。

**恢复副本**：行级「恢复副本」→ draft_read/orig 读回（len 核验拒
损）→ 独立身份新 tab（path 空、题 = 来源名（恢复副本）、original_
body="" 非空恒 dirty 需另存）；**空文副本不被 body==original 普通清
洁判定吞没**（来源结算链路独立追踪）。副本首检确认（或副本 Save As
成功）→ 来源 recovered 结算（link=副本身份）——**恢复始终不回写原文
件**。「放弃草稿」= 明确结算 discarded（失败提示并保留恢复记录）。
中断安全：副本确认检查点前来源保留（矩阵相位②：硬 kill → 重启来源
三行全在不丢不复活）。

## 3. 离开/退出/保存快照门（SD-03， editor-safety §2 扩）

- **关闭脏 tab**（close_target_* 身份+正文修订快照取代 confirm_idx）：
  取消全保；「放弃修改并关闭」= 门挂快照（F-30-R1）+ 结算 discarded
  成功才移除（seq==0 = 从未保护如实移除）；「保留草稿并关闭」= 排水
  至 saved 且无新输入（draft_erev==draft_conf）才移除，记录保留。
- **退出**（quit_keys 身份批量捕获，处理中逐项重查）：放弃修改并退出
  = 逐档结算全成功才 exit（保持应用 on 失败）；保留草稿并退出 = 逐档
  排水至最新确认全 saved 且无新输入才 exit；保存并退出 = 逐档保存+
  读回核验，未命名逐项另存（取消即停保持应用），任一失败保持应用+
  如实标记。vue 轨 Process.exit no-op——处理结果态由 e2e 断言，真实
  退出由 vm 矩阵承载。
- **保存**（Save/QuitSaveClose 同门）：写后**读回核验**（read_wiki ==
  提交快照——存在性判据退役）→ 原文基准=提交快照 + 脏标重算（较新输
  入自动保持 dirty）→ 绑定结算 saved(settle_erev=保存快照修订)。
- **手动重载放弃结算**：RequestReload 快照补 doc/seq/conf/was_dirty
  ——成功读回且目标匹配时**先结算再提交，结算失败不提交正文替换**
  （磁盘未动正文保持）；取消/读取失败/失效不结算。

## 4. 边界与验证（SD-05）

- **非目标如实**：原文档自动保存、文件版本历史、断电 fsync 保证、
  浏览器原生关闭拦截、多会话并发写草稿库、跨设备同步、R-02b 多文件
  事务保护——R-02b 已由 PLAN-032 交付（`docs/specs/document-lifecycle.
  md`：受检门/真实回执/定向协调；路径上下文检查点=迁移后同 doc_id 新
  seq 续排，path 逐记录在案），其余项仍未交付。检查点失败注入弧由
  probe 协议矩阵（七类故障）+ e2e ⑧（draft_settle 拦截→结算失败不提
  交）承载。已关闭草稿及 `.auto-jade/drafts` 不被文件操作删除/清空连带结算
  （document-lifecycle 删除协调：清洁实例关闭、有输入保留副本，草稿
  记录保留）。
- **上游边界（实勘在册）**：vm 合并轨 3+ 检查点后 AURA/MCP 面楔死
  （app 活但连接 RST——单文档序列恒过、多相位序列恒楔，矩阵键入预算
  制 + SKIP-VM-WEDGE 显式降级）；vm split 臂 boot FAIL = F-24-2 在册
  再现（后续分段判绿）；引擎空档键入零落点（F-30-R3）；切档后新编辑
  器实例键入不落地（remount/focus 边界）。
- **验证锚**：协议层 = tests/probe_draft_protocol.mjs（双臂：merged
  三进程真重启 + split HTTP；Node 独立校验器逐字段对读；损坏/迟到/
  守卫/索引面/原文件不变全弧）；真进程矩阵 = tests/draft_recovery_
  matrix.mjs（kill/重启×恢复 UI/退出弧，双连 19/19）；vue 用户路径 =
  e2e/draft-recovery.spec.ts（恢复全弧/放弃/关闭保留/三态/空文）+
  e2e/reload-safety.spec.ts ⑦⑧（重载放弃结算成功/失败不提交）；
  结构基线 v24（离开快照九标量入 dump）。

## 5. 按已保存修订结算与库外草稿（PLAN-045 · SD-02）

> 状态：**已实现，随 PLAN-045 交付**。权威实现：auto-jade 的
> `src/back/drafts.at`、`src/back/api.at`（`draft_alloc_ext`、
> `draft_settle`、`draft_pending`）、`src/front/editor_store.at`
> （`.SaveSeq` 结算、`.DraftRecover`）、`src/front/app.at`（恢复面板与
> 副本标题）。验证：`tests/default-editor/045/`。

1. **结算双端上界**：一次保存固定了快照序号与快照修订。`draft_settle` 写入
   墓碑后，只清理 **序号 ≤ 结算序号且修订 ≤ 结算修订** 的检查点；修订更晚
   （已确认的新稿）与修订无法确定（meta 缺失、不可读、畸形）的记录整组保留
   原样，后者照常出现在 `bad` 线索里。结算后迟到的旧修订检查点不复活（墓碑
   `settle_erev` 门）。文档目录即实例代次：身份一次分配不复用，结算天然绑定
   同文档同代。墓碑写不进时结算不成立（`err:settle-write`），不清理任何记录。
2. **两库分置**：
   - 库内文件与未命名文档沿用工作区本地 `.auto-jade/drafts/v1/`（`d%04d`）。
   - 工作区外文件（绝对路径）落用户数据目录的独立库
     `<data>/auto-jade/drafts/x1/`（`x%04d`，`draft_alloc_ext` 分配），**不在
     被编辑文件旁建库**，也不在工作区内建任何记录。检查点 meta 多一行
     `src_kind=external`，`path` 即绝对来源；恢复清单带 `ext: 1`。
   - 来源路径按库别校验：`d` 库只收工作区相对路径或空，`x` 库只收绝对路径。
     前端分配与后端校验都接受 Unix 根路径和 Windows 盘符绝对文件路径，
     例如 `D:\笔记\正文.ad` 和 `d:/notes.ad`。`D:notes.ad` 依赖驱动器
     当前目录，两库均拒。路径与名称中的回车或换行不得写入行式元数据。
     该判定只用于草稿分库，不授予读写来源文件的权限。
   - 数据目录依次取 `AUTO_JADE_DATA_DIR`（测试隔离）、`XDG_DATA_HOME`、
     `HOME/.local/share`、`LOCALAPPDATA`、`APPDATA`；全缺时库外身份分配返回
     空，前端如实提示“正文未保护”，不回落到文件旁。
3. **恢复**：恢复只生成独立副本（未命名、脏、需另存），不改来源文件；副本标题
   在库外来源后带上来源路径，同名不同目录的来源在标签上可区分；来源草稿在
   副本自己的首个检查点确认后按 `recovered` 结算（墓碑 `link` 指向副本身份）。
4. **v1 只读兼容**：既有 v1 记录不迁移、不重写；列出与读取前后文件逐字节不变。
   只带 `len` 的早期记录仍然有效。
5. **拒写**：检查点或墓碑写入被拒（目录只读、盘满）返回具名 `err:*`，不向上
   抛、不留半写记录被当作可恢复；前端状态记为失败并保持应用。
6. **损坏末条**：最新检查点损坏时恢复清单提供上一条有效记录，损坏项进 `bad`，
   损坏正文不会被读回。
7. **验证锚**：`045-v02-backend`（双端上界、未知修订保留、迟到旧检查点、v1
   只读、SIGKILL 重启）、`045-v03-backend`（两库分置、来源记录、来源守卫、
   损坏末条、拒写、无数据目录）、`045-v02-store`/`045-v03-store`（宿主消费
   面）、`045-v02-av`/`045-v03-av`/`045-v02-vue`/`045-v03-vue`（真实进程崩溃
   后重启恢复）。未实测：macOS/Windows 的数据目录解析、多会话并发写同一库。


## 6. 未保存草稿检查点与本地版本历史的独立保留边界（PLAN-055 · SD-01）

> 状态：**已交付并独立终审通过（已归档）**。权威实现：`src/back/history.at`、
> `src/back/versioned_save.at`（两阶段暂存提交）、`src/back/lifecycle.at`
> （改名/移动来源映射 `h_remap`）、`src/back/api.at`（`history_list` /
> `history_read` / `history_diff` / `history_pin` / `history_prune` /
> `history_status`）。验证：`tests/default-editor/055/`（`055-v01-history-backend`、
> `055-v03-quota-corrupt-isolation`）。

1. **三域严格区分**：
   - 编辑器撤销栈 = 内存中单次会话编辑历史；
   - 未保存草稿检查点（`.auto-jade/drafts/v1/` 与 `<data>/drafts/x1/`）= 防止未保存正文因崩溃/关闭丢失，保存成功后按 §5 结算；
   - 本地版本历史（`.auto-jade/history/v1/` 与 `<data>/history/v1/`，支持 `AUTO_JADE_HISTORY_DIR` 覆盖）= 持久化保存的既有磁盘版本快照，与草稿目录完全隔离。
2. **两阶段暂存与发布**：
   - `write_source_versioned(replace)` 替换磁盘前先验证版本与内容确有变更，再将旧文件原始字节暂存为 `v%05d.body` + `v%05d.meta`（`status=staged`、`owner=auto-jade-history`、字符数 `len`、字节数 `slen` 与 `SHA-256`）。
   - 仅当磁盘原子替换返回 `saved` 后，复核暂存文件并改写为 `status=committed` 且读回验证通过，才正式发布为有效历史版本；无改动（`no-change`）、取消、冲突或磁盘写失败均回滚暂存且不产生虚构历史；崩溃遗留的 `status=staged` 记录绝不列为已提交版本，重启后可由 `history_prune` 回收。
   - 首改保留原版，后续按内容逐字节去重；改名/移动通过 `h_remap` 继承同一历史身份（保留 `origin_path`、更新 `current_path`），另存为（`mode=create`）不混同旧身份。
3. **可配置配额、占用保护与草稿零触碰**：
   - 默认单文档上限 `20` 版（`AUTO_JADE_HISTORY_MAX_PER_DOC`）、全局上限 `512 MiB`（`AUTO_JADE_HISTORY_MAX_BYTES`）；支持关闭历史保留（`AUTO_JADE_HISTORY_ENABLED=0`），关闭不影响正常保存与草稿恢复。
   - 仅在确认新提交记录可读后才按最旧优先淘汰；正在查看或恢复中的记录通过 `history_pin` 落 `p%05d.pin` 标记免于删除；清理只删除带 `owner=auto-jade-history` 标记且非损坏的自建历史条目，绝不删异物文件、绝不触碰 `.auto-jade/drafts/`、库外草稿库或用户源文件。
   - 损坏条目（SHA-256 失配/截断/畸形元数据）保持诊断可见（`corrupt: true, reason: ...`），不致列表或清理崩溃，读取与对比拒绝返回损坏字节。
   - 历史写入/配额/清理失败（支持 `AUTO_JADE_HISTORY_FAULT=write-fail|quota-fail|stage-crash|prune-fail` 注入）必须如实回报「本次无历史保护」或清理失败警告，提供取消或显式继续（`replace-no-history`），严禁伪造受保护回执。

## 7. 快速输入草稿检查点合并与退出强制排空（PLAN-051 · SD-02）

> 状态：**已交付并独立终审通过（已归档）**。权威实现：`src/front/editor_store.at`
> （`Edit` / `DraftDrainOf` / `DraftForceDrain` / `SaveSeq` / `ConfirmKeepClose` /
> `QuitKeepClose`、`draft_coalesced_count` / `draft_checkpoint_writes` / `draft_force_drains`）
> 与 `scripts/regen-vue.mjs`（80 ms 单文档去抖排空调度）。验证：`tests/default-editor/051/v03-coalesce-and-inc-index.test.mjs`。

1. **只丢未提交的中间快照**：
   - 文档首次进入脏态（`draft_seq == 0`）仍立即写入首条检查点，保证单次编辑即时受保护。
   - 已有已确认检查点（`draft_seq > 0`）后若快速连续输入：处于 `sending`（在途写）或 `pending`
     （80 ms 合并窗，且每 24 次修订设保护上限）期间，中间未提交快照仅以最新正文与递增 `draft_erev`
     覆盖合并，记入 `draft_coalesced_count`，避免逐键触发无界串行落盘。
2. **已确认版本永不退步**：
   - 检查点回执仅当 `seqv >= draft_seq`、`erev >= draft_conf` 时前移已确认水位，绝不因并发或
     乱序回执令已确认修订倒退。
3. **保存、关闭与退出强制排空**：
   - `SaveSeq`（保存 / 保存并退出）、`ConfirmKeepClose`（保留草稿并关闭）、`QuitKeepClose`
     （保留草稿并退出）与 `DraftForceDrain` 在继续前同步内联取消待写定时器并强制排空所有
     `draft_erev > draft_conf` 的待写快照，确认最新修订落盘后才结算或允许关闭/退出；
     写入失败保持应用并保留已有恢复记录，崩溃重启后恢复最新已确认修订逐字节一致。
