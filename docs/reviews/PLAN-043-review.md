# PLAN-043 独立终审（T-04 · AC-04）

- plan_id: PLAN-043 · plan_revision: 1 · feature_name: 交付源码编辑和只读预览
- review_scope: **final**
- verdict: **pass**（无阻断发现；3 条非阻断观察见 §6，均不触发 needs_fix）
- 审阅日期：2026-12-23

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（ZCode subagent）。**未参与**本计划的实现、测试编写或工作回执；
  与 work 会话上下文分离，仅按 auto-plan-review 技能从已提交树独立复核。
- 边界与限制：
  - 实现文件零改动；唯一写入为本文档（文档提交）。
  - 无头选择（7 案）由审阅者**本机重跑**；桌面 AV（Xvfb 真键，14 案）与桌面 Vue
    （Chromium 真键，8 案）未重跑——其证据经文件身份核对（§4.1）、驱动报告与断言
    明细抽查（§4.5）后采信，并在 §5 明确标注为「work 证据，复审采信」而非本会话重跑。
  - 反例与正例对照由审阅者自选并实际执行（§4.3、§4.4）。
  - 依 T-04 指令未修改 Plan 文件；Plan §9 的 `stage: review` 回执由合并步骤（T-05）补记，
    本文 §9 已含其内容。

## 2. 基线冻结

| 仓 | 分支 | 基点 | 受审提交（reviewed_commit） | 树状态 |
| --- | --- | --- | --- | --- |
| auto-jade | `codex/jade-043-source-editor-and-preview` | `194c241` | **`0025527`**（work 回执） | 干净 |
| auto-ui | 同上 | `61ba000e` | **`e9d9443b`** | 干净 |
| auto-down / auto-lang / auto-web | — | `339ee56` / `756ff3bc4` / `f5ea253` | 无改动（HEAD 与登记一致，树干净） | — |

- 语义基线：PLAN-043 r1（`docs/plans/043-source-editor-and-preview.md`，§5–§7 为验收契约）。
- auto-jade 工作提交链：`be18907`（feat）→ `4518e21`（test）→ `8826223`（docs：SD-01/SD-02）→
  `bdc40c1`、`d75c4ce`（test 修复：原生启动重试、预览栏等待）→ `0025527`（work 回执）。
  与 §9 work 回执登记逐条一致（`git log`/`git show --stat` 核对）。
- auto-ui 提交链：`818971bb`（原生 core+包路径）→ `98cc2f78`（Vue 壳+生成器+schema）→
  `e9d9443b`（Ctrl+字母快捷键查表修复，含单元测试）。
- 依赖与制备物身份（审阅时实测）：`auto-ui-tool` sha256 前缀 `f250f35a4e736e27`（与回执一致）；
  生成后端二进制 `rust-workspace/auto-jade-fff4753f-back/bin/debug/`（15:06，晚于
  `src/back/{api,wsys}.at` 12:26，用例内新鲜度守卫通过）；`gen/front/vue` 由
  `regen-vue-9.log`（vue-tsc + vite build 通过）制备。

## 3. 验收 → 证据映射

| AC | 判据 | 证据与路径 | 复审方式 |
| --- | --- | --- | --- |
| AC-01 所有局部输入仅变指定片段，撤销后原样且干净（V-01） | 宿主**自己写盘的草稿检查点** `c*.{meta,body,orig}` 与钉住的 042 夹具逐字节比较；撤销干净 = 宿主 `event=discarded` 结算记录（非控件显示文本、非注入消息） | `043-v01-shell`（44 夹具 × 真实 CodeMirror 事务 + 生成 `sourceEol.ts`，1188 断言）、`043-v01-store`（927）、`043-v01-native`（6 个 Rust 单测：7 种形态逐字节、Enter/复制/粘贴行尾、回推保光标与历史、只读拒收；含 `lookup_shortcut` 测试）、`043-v01-av-1..12`（真键，72/44/16 断言）、`043-v01-vue-1..6`（真浏览器键，90±1 断言） | 源码审读 + 无头 4 案本机重跑 + 桌面证据采信（§4.1、§4.5） |
| AC-02 行尾策略可观察，无替换字符回写（V-02） | CRLF 文件 Enter 后缓冲恰增 2 字节 CR LF（`firstDiff` 定位）；空文新行 LF；非 UTF-8 只读：键入与 Ctrl+S 零草稿记录、文件字节不变 | `043-v02-shell`（2164：8 定向 Enter + 120×12 种子化随帧不变量）、`043-v02-store`（76：CRLF、undecodable 拒收计数、Save 关闭、无 U+FFFD）、`043-v02-backend`（103：44 夹具整文件逐字节 + undecodable/empty/not-found）、`043-v02-av`（29）、`043-v02-vue`（21） | 同上 + §4.4-B 写回执 |
| AC-03 预览只读且可失败，切换无串写（V-03） | 票据 =（key, rev）；迟到/异票据回执丢弃计数；失败回源码+重试提示；Ctrl+E 往返不动历史与光标；预览内键入/Save 零宿主记录 | `043-v03-store`（61：票据、丢弃 4 例、失败注入、往返、Save 拒绝）、`043-v03-av`（30：真键 Ctrl+E 往返 + 预览内 Q/Ctrl+S 零记录）、`043-v03-vue`（14：真浏览器同弧） | 同上；「迟到/失败回执」桌面不可键盘定时，由 store 案覆盖（README 如实声明） |
| AC-04 独立核验（本文） | 本文 §4 实测 | — | — |
| AC-05（merge） | 未开始，留 T-05 | — | — |

**判据真实性核验**（对照 §6 禁令逐条）：
- 桌面案（AV/Vue）不注入任何消息、不直接派发整文 `Edit`：`v01-av/v02-av/v03-av/v01-vue/v02-vue/v03-vue`
  及 `lib/{av_drive.py,vue-session.mjs,vue-case.mjs}` 通读确认——输入仅 XTest/Playwright 真键，
  判据仅宿主草稿记录 + 文档文件 + 截图/区域像素。
- 生产路径上旧整文回写口已关：`src/front/app.at` 的 `.Edit` 仅 `console_log("edit-ignored: …")`，
  `autodown_editor` 不再挂载；store 的 `.Edit` 仅可经 `.SrcEdit` 到达（全仓唯一调用点
  `editor_store.at:561`）。无头 store/shell 案喂入的整文文本均为「v01-shell 已证明控件会发出的
  文本」，层级声明如实（README §实际消费路径）。
- 零断言不计通过：`lib/recorder.mjs` `finish()` 对 `assertions === 0` 或有失败置非零退出；
  各案断言数 > 0 且与日志/JSON 一致。

## 4. 实测记录（审阅者本机）

### 4.1 证据身份核对
`evidence/results/*.json` 与工作树 `tests/default-editor/043/.results/*.json` 抽样 6 份
（v01-shell、v02-backend、v03-store、v01-av-1、v02-av、v03-vue）sha256 逐份一致；
`editor-check-043-headless.log`（7/7）与 `…-desktop.log`（22/22）与回执数字一致
（1188/2164/927/76/61/17/103；桌面 640+6… 等逐案核对）。

### 4.2 机器占用检查（测试纪律门）
`ps` 全机扫描：无 cargo/rustc/nextest/vite/测试运行中任务；仅闲置 `auto-ui-tool` 宿主
（0% CPU，数日前遗留）与本审无关的服务进程。20 核，load ≈8。记录于审阅会话，未影响测量。

### 4.3 无头选择重跑（AC-01/02/03 无头面）
```
source /home/zpm/autostack/plan-artifacts/plan-043/env.sh
export AUTO_JADE_FIXTURE=$PLAN043/ws-src AUTO_JADE_NATIVE_TARGET=$PLAN043/target-ui
cd /home/zpm/.codex/worktrees/jade-043/auto-jade
node scripts/editor-check.mjs --plan 043
```
结果：**7/7 通过**（1188、2164、927、76、61、17、103 条断言，与冻结证据同数），总墙钟 2.4 s。
`--list` 确认清单 29 案 = 无头 7 + 桌面 22，与 README/回执一致。

### 4.4 自选反例（判据杀伤力验证，脚本在 /tmp/plan043-review，不入库）
- **A · 缓冲被规范化即失败**：用生成的 `sourceEol.ts` + 真实 CodeMirror 状态，打开 CRLF 样本
  `03-bom-yaml-crlf-two-links.ad`，模拟历史缺陷（宿主回推 `doc.toString()` 的 LF 归一化值）：
  壳接受该回推并重写文档（证实壳的契约依赖宿主字节精确），随后在首标题前键入 X，
  发出文本与字节精确期望 `withX` **不等** → 宿主检查点逐字节判据必失败；
  对照组（未规范化缓冲）同一编辑通过。结论：44 夹具 × 两端的逐字节判据对「任何一层
  归一化缓冲」有杀伤力，不是恒真断言。
- **B · 零写断言可证伪**：store 无头轨（真实生成 `useEditorStore` + 内存工作区）中
  编辑后 `store.Save()` → 写请求数 0、磁盘文件字节不变（AC-02/03 的关闭口实测）；
  同一 oracle 下直接 POST `/api/write_wiki` → 写请求数变 1 且 shim 抛「unexpected API call」。
  结论：「实际写请求为零」类断言有牙齿。

### 4.5 桌面证据抽查（未重跑，采信依据）
`043-v03-av.av.json`：48 步驱动序列（open/goto/type/wait/grab/markui/key/waitui/shot/pause）
与用例步骤表一致，`a.ad opened=true`，4 张截图存在；对应结果 30/30、wallMs 7993、prepMs 16856。
`043-v02-av` 结果 29/29：非 UTF-8 键入与 Ctrl+S 后 `drafts.length === 0` 断言在列。
AV 驱动 `av_drive.py` 只走 XTest（`w.type`/`w.key`），报告「judges nothing; the case does」。

### 4.6 用例耗时对账（10 s 预算，含用例内等待/收尾）
29 案结果 JSON 全量审计：**用例本体 wallMs 最大 8696 ms**（`043-v01-av-1`），全部 ≤10 s；
无头案 ≤506 ms。AV 每案窗口启动 prepMs 16.6–16.9 s、Vue 轨 prepMs 0.2–0.4 s，
均由 `ensureAv/ensureVue` 显式制备并单列记录，不在用例预算内（README/纪律口径一致；
制备缺失以退出码 3 具名失败，无隐式构建路径——`v01-native`/`v02-backend` 均有
「二进制旧于源码即拒绝」守卫）。work 回执披露的「负载时个别 AV 案 12 s」为制备期间的环境
过载观察，冻结证据内无 >10 s 用例；该披露与空载复测（8.6 s）一并保留，符合「不隐匿慢结果」。

## 5. 实现抽查（关键调用面）

- **store**（`src/front/editor_store.at`）：`Edit` 按字节判脏、只读拒收计数 `edits_refused`、
  接受变更推进 `src_rev`/`draft_erev` 并作废预览票据；`SrcEdit`→`store.Edit` 唯一写入口；
  `SrcMode/SrcToggle` 票据（key+rev）与快照；`PreviewFail/PreviewShown` 仅同票据生效，
  迟到/异票据丢弃计数；`TabActivate` 换页即退出预览；`Save`/`QuitSaveClose` 以
  `lc_gate_ok=false`/`fail=true` 短路 + `writes_refused` 计数（044 前写路径不可达，
  读回核验改用 `read_source`）。
- **back**（`src/back/{api,wsys}.at`）：`read_source` 整文件直通、`source_state` 以
  File.size 区分 not-found/ok/undecodable（0 字节=ok；非空读不出=undecodable）；
  `read_wiki` 正文剖切面保留给索引/链接/盘到盘改写，前端全部读取点已换 `read_source`。
- **app**（`src/front/app.at`）：`code_editor`（`oninput: .SrcEdit`，`readonly` 跟随
  `active_ro`，`show` 隐藏而非卸载）；预览 `autodown` 只消费 `preview_src` 快照、
  按实例键 `key#rev` 挂载、无事件绑定；失败横幅带「重试预览」；菜单/动作/按钮三入口
  同走 `ActSrcMode→store.SrcToggle`。
- **auto-ui**：`code_editor/core/mod.rs` 按行保留真实行尾（`buffer_text`/`adjacent_ending`/
  `insert_newline`/`normalize_pasted`/`selection_text_exact`），粘贴成单变更组入撤销栈；
  `package_view.rs` `readonly` 逐帧跟随、`show=false` 不构建控件（键控状态留存注册表）、
  `PackageSourceText` 出队时按 `text_key` 从注册表读全缓冲（不经归一化拷贝）；
  `ace_node_desktop.rs::lookup_shortcut` 先精确后规范化匹配（命名键保持大小写敏感，
  `normalize_shortcut` 仅对单字符键小写化——本审复读实现确认）；`vue.rs` 壳自有
  EditorView + `sourceEol.ts` 行尾表（外部回推仅在无未确认编辑时生效、外部替换不入撤销栈、
  自定义 Enter 不把 BOM 当缩进）；`shadcn_attrs.rs` 绑定 handler 时 `:modelValue` 单向、
  `readonly`/`show` 表达式化（`v-show`）。`schema/aura.at` 补 `readonly` 声明。

## 6. 发现

**阻断发现：无。**

非阻断观察（不要求本计划修复，供后续计划/合并参考）：
- **O-1（回执数字）**：work 回执称「准备 AV 启动 ≈10 s/案」，冻结结果 prepMs 实测
  16.6–16.9 s/案；「桌面 AV 每案 86–8696 ms」的下界 86 ms 实为无头 shell 案数值，AV 案区间为
  4547–8696 ms。prepMs/wallMs 在结果 JSON 中均如实单列，预算判定不受影响；建议 T-05 归档时
  以结果 JSON 数值为准。
- **O-2（枚举一致性）**：store 的 `.SrcToggle()` handler 未在 `msg{}` 枚举声明（同
  既有 `LcCoordinate`/`LcMarkReview` 模式，基点已存在）；经 `store.SrcToggle()` 调用且被
  v03-store 与两端桌面 Ctrl+E 案端到端覆盖。属语言既有惯例的表面不一致，非本计划引入的缺陷。
- **O-3（只读原因措辞）**：`source_state_of` 对「非空但 read_text 回空」统一报
  undecodable，权限不可读文件也会落到「文件不是 UTF-8 文本，无法解码」的措辞；api.at 注释
  已如实写明「不是 UTF-8，或不可读」。误报后果仅是过度只读（安全侧），留 PLAN-044/047。

## 7. 剩余限制（核实为如实声明，不记为通过）

与 work 回执及 SD 文档「已知限制」一致，逐条核实属实：`PreviewFail/PreviewShown` 当前
无生产者（票据协议仅经宿主用例驱动）；文件树不开 `.md`（PLAN-046，桌面案以 `.ad` 名
放隔离副本）；混合行尾「合并行」撤销恢复相邻行尾；原生 vi 模式 Enter 仍 LF；源码 tab >32
原生历史 LRU 回收；双链点击导航随富文本编辑器移除；CodeMirror 连击并组；DOM 渲染仅辅助、
逐字节判据以宿主检查点为准；保存/退出存盘关闭（PLAN-044）。

## 8. 冻结文档增量（SD 核验）

- **SD-01**（`docs/specs/editor-safety.md` §4，+25 行）：五条逐项对照实现与测试核实——
  缓冲即完整原文/逐字节判脏（store+backend+shell 三轨证据）、解码保护（undecodable 只读+
  计数+无 U+FFFD）、无损撤销（唯一源码入口、App `.Edit` 只记日志、discarded 结算）、
  禁写路径（Save/QuitSaveClose 计数关闭）、验证锚（命令与证据口径与实际一致）。**无过度声明**。
- **SD-02**（`docs/specs/editor-host-capabilities.md` §1.7，+27 行）：能力表逐格核实
  （单向绑定/回推规则、readonly、show、预览无回传通道、票据语义、关闭的写入口、
  lookup_shortcut 修复）与两端实现一致；「已关闭的写入口」「已知限制」如实。
  `supersedes_spec_components: [editor-safety, editor-host-capabilities]` 与实际增量相符。
- 路线表本行与 ARCHITECTURE 未提前改写（§9 回执明确留 T-05），无越权声明。
- 本文为唯一新增文档（`docs/reviews/PLAN-043-review.md`），随文档提交入库；
  实现的 `reviewed_commit` 冻结为 auto-jade `0025527` / auto-ui `e9d9443b`。

## 9. 审阅回执（供 T-05 誊入 Plan §9）

`2026-12-23 · stage: review · PLAN-043 r1 · outcome: pass · next: merge（T-05）`。
受审基线：auto-jade `0025527`、auto-ui `e9d9443b`；受影响 ID：AC-01/02/03 关闭，AC-04 关闭；
无失效证据；遗留限制见 §7；观察 O-1..O-3 不阻断。待合并门：AC-05（归档版本一致、
ARCHITECTURE/路线表本行更新、规范链接与剩余限制可追溯）。

## 10. 结论

PLAN-043 的三项 work 验收（AC-01/02/03）在受审提交上成立：判据为宿主自身草稿记录的
逐字节比较，反例验证了判据对历史缺陷形态（缓冲归一化、保存泄漏）的杀伤力；
无头选择由审阅者独立重跑通过；桌面证据经身份核对与抽查采信。测试纪律（≤10 s/案、
显式制备、零断言不计通过）满足。**verdict: pass**；后续门仅为 T-05 合并（AC-05）。
