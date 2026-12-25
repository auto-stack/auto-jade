# tests/default-editor/047

PLAN-047 定向测试清单与用例：改名、移动、回收与恢复时的链接地址改写、
影响面预览确认、过期方案零写，以及带操作日志的核验迁移与中断恢复。只测
本案能力，不调用全量 gate、完整 UI 矩阵或历次计划回归。

- `cases.json` — 选择器清单（4 案，全部无头）。`node scripts/editor-check.mjs
  --plan 047 --list` 只列清单；`node scripts/editor-check.mjs --plan 047` 运行。
- `lib/` — 断言记录、后端启动、Vue 会话（Vite + 生成后端 + 无头 Chromium；
  `lib/session.mjs` 沿用 046 形态，端口按 047 取）。`.results/` 与 `.runtime/`
  可再生、不入库。
- 每个用例本体 ≤10 s（结果 JSON 的 `wallMs`）；后端、Vite 与浏览器的启动属于
  准备，不计入用例本体。

## 准备（不隐式编译）

| 轨道 | 准备物 | 做法 |
| --- | --- | --- |
| 生成 Rust 后端 | 同组 `auto-lang` 目标目录中的 `auto-jade-*-back`（晚于 `src/back/*.at`） | 同组工作树 `auto-ui-tool gen-vue <repo>` 后在 `rust-workspace` 里 `cargo build -p auto-jade-<hash>-back`；可用 `AUTO_JADE_047_BACK_BIN` 指定二进制。用例拒绝早于源码的二进制 |
| Vue 应用 | `gen/front/vue`（`vue-tsc && vite build` 通过）与 `@playwright/test` | 引擎 `pnpm install && pnpm --filter @autodown/engine build`；根目录 `pnpm install`；`node scripts/regen-vue.mjs` |

缺准备物时用例以具名 preparation failure（退出码 3）失败；测试体内不启动
Cargo/rustc/vite build/打包构建。

## 用例

| 用例 | 验证 |
| --- | --- |
| `047-v01-backend`（后端 HTTP） | 改名/移动的影响面逐条列出地址字节区间；落盘结果 = 预览区间套用旧字节；围栏、行内代码、转义、别名、标题、锚点与无关文档逐字节不变；相对链接双向重算；被移动文档自身链接按新目录重算；提及转链接只动明区；未闭合围栏拒绝 |
| `047-v02-backend`（后端 HTTP） | 预览后外改 → 提交 `stale` 且工作区零变化、无日志；改名文档自身变化同判；同名歧义、大小写改名/碰撞、混合目录、移入自身拒绝；`movedir` 无选择拒绝，skip / overwrite / both 各与预览一致；旧原始端点走同一受检路径 |
| `047-v03-backend`（后端 HTTP，故障注入） | 同尺寸错字节、短写：坏副本清除、源保留、partial；删源失败：两份并存 + 日志，重启后 `lc_recover` 续完；中断后源被改 → kept-both；目标被外改 → needs-manual 不覆盖；进程被杀 → 重启恢复；恢复后首个提交 stale、重新发起成功；restore / restore_all 同族保证 |
| `047-v04-vue`（无头 Chromium） | 启动即恢复上次中断的迁移；改名先出影响面弹层，取消零写，确认后落盘与预览一致；预览后外改 → 重新预览；被拒方案显示原因且无确认钮；删除同样先预览；脏页在预览前阻断 |

## 故障注入（仅后端用例使用，环境变量）

`AUTO_JADE_LC_FAULT` 逗号分隔：`no-rename`（强制走复制路径）、`copy-flip`、
`write-full`、`delete-fail`、`crash`（在核验副本写入后、删源前停
`AUTO_JADE_LC_PAUSE_MS` 整秒，用例在此期间杀进程）。

## 已知限制（记录，不记为通过）

- 跨卷迁移没有真实跨卷环境；复制路径由 `no-rename` 强制。
- `needs-manual` 的日志记录留给人处理，界面只在控制台列出恢复结果。
- 影响面弹层只在 Vue 轨验证；原生 AV 轨共用同一 handler 与 store 消息，未跑
  AV 用例。032 的 vm 臂矩阵与 probe 未随本案重跑。
- `047-v04-vue` 本体约 6–8 s，接近 10 s 上限；机器更慢时需拆分。
