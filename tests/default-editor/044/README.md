# tests/default-editor/044

PLAN-044 定向测试清单与用例：版本检查、原子保存与外改冲突处理。
只测本案新增能力，不调用全量 gate、完整 UI 矩阵或历次计划回归。

- `cases.json` — 选择器清单（8 案：4 个无头项 + 4 个桌面项）。
  `node scripts/editor-check.mjs --plan 044 --list` 只列清单；
  `node scripts/editor-check.mjs --plan 044` 跑无头项；
  `node scripts/editor-check.mjs --plan 044 --desktop-only` 串行跑桌面项。
- `lib/` — 后端启动、内存工作区、断言记录与会话驱动；`tools/` — 原生 AV
  的 XTest 输入驱动；`.results/` 与 `.runtime/` 可再生、不入库。
- 每个新增用例本体 ≤10 s（结果 JSON 的 `wallMs`）；AV/Vue 窗口、后端与
  Vite 的启动属于准备（`prepMs`），不计入用例本体。

## 准备（不隐式编译）

| 轨道 | 准备物 | 做法 |
| --- | --- | --- |
| 生成 Rust 后端（无头 + Vue 桌面） | 同组 `auto-lang` 目标目录中的 `auto-jade-*-back` | 在同组工作树用 `auto-ui-tool serve-back <auto-jade>/src/back/api.at <port>` 预生成并构建；用例拒绝过旧二进制 |
| Vue 桌面 / 无头宿主 | `gen/front/vue`（含 `vue-tsc && vite build` 通过）与 `@playwright/test` | 根目录 `pnpm install`；生成工程安装依赖；`node scripts/regen-vue.mjs`（需同组 auto-down engine dist） |
| 原生 AV 桌面 | `AUTO`（Auto CLI）、`AUTO_UI_TOOL_BIN`（带 `linux-x11`）、`DISPLAY` | 关掉同显示上的其他 AutoJade 窗口；每个用例独立隔离工作区 |

本仓工作树的实测准备命令与环境（Linux aarch64）：

- `CARGO_TARGET_DIR=<plan-artifacts>/target-ui cargo build --bin auto-ui-tool --features linux-x11`：在含 Plan-044
  auto-lang 改动、同组 `auto-web`/`auto-parser`/`auto-down` 兄弟树的
  `auto-ui` 主线上构建。
- `AUTO_UI_TOOL_BIN=<tool> AUTO_LANG_ROOT=<same-group auto-lang> AUTO_WEB_SOURCE_ROOT=<same-group auto-web> auto-ui-tool serve-back src/back/api.at <port>`。
- `AUTO_EXE=<auto> AUTO_LANG_ROOT=... AUTO_UI_SOURCE_ROOT=<same-group auto-ui> AUTO_WEB_SOURCE_ROOT=... node scripts/regen-vue.mjs`。
- 桌面用例：`DISPLAY=:99 AUTO=<auto> AUTO_UI_TOOL_BIN=<tool> AUTO_LANG_ROOT=... AUTO_UI_SOURCE_ROOT=... AUTO_WEB_SOURCE_ROOT=... node scripts/editor-check.mjs --plan 044 --desktop-only`。

缺准备物时用例以具名 preparation failure（退出码 3）失败；测试体内不启动
Cargo/rustc/vite-dev/打包构建。Vue 桌面会启动已构建工程对应的 Vite dev
服务读取生成源（不构建），后端二进制已由准备步预构建。

## 用例

| 用例 | 验证 |
| --- | --- |
| `044-v01-store`（无头） | 生成 Vue `EditorStore` + API 客户端：打开记录版本；无改动零写；一字编辑保存、草稿结算；冲突比较/取消/重试/另存副本排他新建（含目标已存在拒绝）；冲突重载确认；`unknown` 标记待核验且禁止盲目重试、可重新核验；副本 `unknown` 后核验固定读取副本路径而非原路径；`failed` 保留脏标与草稿；untitled 排他新建 |
| `044-v01-backend`（无头） | 042 全部固定样本逐份版本化读取、编辑一字、原子保存、重开逐字节核对；BOM/frontmatter/混合行尾/尾空行保持；显式 `updated_at` YAML 样本逐字节保持时间戳不重写；权限位保留；无改动保存 mtime/inode 零变化；排他新建拒绝覆盖；旧 `write_wiki` 被阻断 |
| `044-v02-backend`（无头） | 同长度改写并还原 mtime、删除、同名替换（新 inode）均为冲突且外部字节保留；最后一次提交前校验后插入外写时交换后被换出旧件核验并回滚；另存副本仅排他新建且不覆盖已存在目标 |
| `044-v03-backend`（无头） | 故障注入：只读、写满、同步、提交前、交换后读回/目录同步、清理失败，以及临时文件后/交换前/交换后/新建安装后终止；重启核对完整旧版或新版、备份/临时残留路径与如实状态 |
| `044-v01-av`（桌面） | 原生窗口真键：三份 042 样本分别经文件菜单、工具栏保存按钮、Ctrl+S 编辑一字保存；磁盘逐字节符合；再次保存 mtime/inode 不变（零写） |
| `044-v02-av`（桌面） | 原生窗口：外改触发冲突弹窗（截图）、取消保留两方、另存副本仅创建默认副本新路径、重新载入先弹确认再读回外部版本（新草稿逐字节核对） |
| `044-v01-vue`（桌面） | Chromium + 生成 Vue 应用：三份样本分别经菜单/工具栏/Ctrl+S 保存，零改动保存报告 no-change 且 mtime/inode 不变；重启页面重新打开取得已保存字节 |
| `044-v02-vue`（桌面） | Chromium + 生成 Vue 应用：冲突弹窗并排展示本地与磁盘版本；取消保编辑；另存副本仅创建新文件；重新载入确认后缓冲变为外部版本 |

## 测试专用故障注入

后端只在测试环境读取以下变量（正常用户环境留空）：

- `AUTO_JADE_SAVE_FAULT`：`disk-full`、`sync`、`temp-verify`、`before-swap`、
  `before-install`、`readback`、`dir-sync`、`cleanup`、`abort-after-temp`、
  `abort-before-swap`、`abort-after-swap`、`abort-after-install`。
- `AUTO_JADE_SAVE_PAUSE_BEFORE_SWAP_MS=<n>`：在最后一次校验与交换之间暂停，
  供 V-02 竞争窗口用例插入外部写入。

## 已知限制（记录，不记为通过）

- 原地条件替换的实测平台为 Linux aarch64 本地文件系统；macOS/Windows 未实测，
  按不支持的平台处理为返回 `unsupported`、只允许排他另存；网络盘与符号链接
  目标不进入原地事务。
- 原生 AV 的 V-01 覆盖菜单/工具栏/Ctrl+S 保存与无改动零写；关闭后重开的独立
  核对由 `044-v01-backend` 与 `044-v01-vue` 覆盖（同一后端与生成状态契约）。
- 文件树仍只打开 `.ad`（`.md` 为 PLAN-046），样本以 `.ad` 名复制进隔离工作区。
- 原生与 Vue 的完整功能套件不在本案运行；完整回归仅在 PLAN-057 T-05 执行。
