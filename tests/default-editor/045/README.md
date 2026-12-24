# tests/default-editor/045

PLAN-045 定向测试清单与用例：稳定标签身份、按已保存修订结算草稿、库外草稿。
只测本案新增或修复的能力，不调用全量 gate、完整 UI 矩阵或历次计划回归。

- `cases.json` — 选择器清单（9 案：5 个无头项 + 4 个桌面项）。
  `node scripts/editor-check.mjs --plan 045 --list` 只列清单；
  `node scripts/editor-check.mjs --plan 045` 跑无头项；
  `node scripts/editor-check.mjs --plan 045 --desktop-only` 串行跑桌面项。
- `lib/` — 后端启动、可 hold/release 的内存工作区、断言记录、Vue 与原生会话
  驱动；`tools/` — 原生 AV 的 XTest 输入驱动；`.results/` 与 `.runtime/`
  可再生、不入库。
- 每个新增用例本体 ≤10 s（结果 JSON 的 `wallMs`）；窗口、后端与 Vite 的启动
  属于准备（`prepMs`），不计入用例本体。

## 准备（不隐式编译）

| 轨道 | 准备物 | 做法 |
| --- | --- | --- |
| 生成 Vue 工程（无头 + Vue 桌面） | `gen/front/vue` | 根目录 `node scripts/regen-vue.mjs`；需同组 auto-ui-tool、auto-lang、auto-web、auto-down engine dist |
| 生成 Rust 后端（无头 + Vue 桌面） | 同组 `auto-lang/target/generated-consumers/*/debug/auto-jade-*-back` | `auto-ui-tool gen-vue <repo>` 生成 `rust-workspace/auto-jade-<hash>-back` 后 `cargo build -p auto-jade-<hash>-back`（在 `rust-workspace/` 内，用例拒绝早于 `drafts.at` 的二进制） |
| 原生 AV 桌面 | `AUTO`（Auto CLI）、`AUTO_UI_TOOL_BIN`（含 `linux-x11`，须带 PLAN-045 的关窗拦截）、`DISPLAY` | 每个用例独立工作区；`:99` 上不得有其他 AutoJade 窗口 |

本仓工作树的实测准备（Linux aarch64，Node 24.24.0，auto 0.1.0+v0.6-pre-1277-legacy-retire-71-ge70dca7）：

- auto-ui-tool：同组 `auto-ui`（分支 `plan-045-dev`，auto-ui master `c1dac758` + 关窗拦截）
  `cargo build --bin auto-ui-tool --features linux-x11`。
- 生成器首次在空 `gen/` 上只产出部分 natives 声明（上游排序缺口，第二次生成补齐）；
  `scripts/regen-vue.mjs` 本身只跑一次生成，**冷启动需先跑一次裸生成再跑 regen**。
- auto-down engine：同组 `auto-down/autodown` 下 `pnpm install && pnpm --filter @autodown/engine build`。

## 用例

| 用例 | 验证 |
| --- | --- |
| `045-v01-store`（无头） | 保存 B 在途时关 A、切 C：只写 B，活动页不被改写；关 B 再开 B：新实例不接受旧回执并保留自己的版本基准；并发打开同一身份只读一次、只建一页；迟到的读回不抢激活；同文档保存串行 |
| `045-v02-store`（无头） | 修订 1 保存暂停、修订 2 检查点先确认：结算只结修订 1，修订 2 仍可恢复；保存退出不越过等待期的新输入、另存取消、写入失败 |
| `045-v03-store`（无头） | 库外文件走独立身份并带绝对来源；按身份恢复为独立副本，副本确认后结算来源；拒写时保持应用 |
| `045-v02-backend`（无头） | 结算双端上界、未知修订保留并可见、迟到旧检查点不复活、v1 记录只读、SIGKILL 重启后清单一致 |
| `045-v03-backend`（无头） | 库外独立库与来源记录、不在文件旁建库、来源守卫、损坏末条回退、拒写如实返回、无数据目录时库外不可用 |
| `045-v02-av`（桌面） | 原生窗口：真实 `WM_DELETE_WINDOW` 弹出未保存提示；取消保留窗口与草稿；保存并退出写入后才关窗 |
| `045-v03-av`（桌面） | 原生窗口：库外文件的编辑落在数据目录，SIGKILL 后重启列出该草稿及绝对来源，恢复副本另存为新文件，来源不变 |
| `045-v02-vue`（桌面） | Chromium + 生成应用：后端内暂停的修订 1 保存与先确认的修订 2；双进程被杀后重启只提供修订 2 并可恢复 |
| `045-v03-vue`（桌面） | Chromium + 生成应用：库外文件保护、双进程被杀、重启后按绝对来源恢复副本并另存 |

## 测试专用注入

- `AUTO_JADE_SAVE_PAUSE_BEFORE_SWAP_MS`（PLAN-044）：后端提交前暂停，Vue V-02 用来
  制造“修订 1 保存在途”。
- `AUTO_OPEN_PATH` / `AUTO_SAVE_PATH`（既有）：打开与另存的测试旁路，替代原生文件对话框。
- `AUTO_JADE_DATA_DIR`：库外草稿库所在的数据目录（隔离用户真实数据目录）。
- 驱动 `AUTO_JADE_DRAFT_ROOTS`：记录扫描额外包含的草稿库根。

## 已知限制（记录，不记为通过）

- 浏览器宿主没有窗口关闭拦截：Vue 桌面以进程被杀 + 重启验证恢复，不验证关窗提示。
- macOS/Windows 的数据目录解析与原生关窗未实测。
- Vue 轨的“保留草稿并退出”仍沿用既有形态（退出为 no-op，由 vm 矩阵承载真实退出），
  本案只在 Vue 轨验证拒写时保持应用。
