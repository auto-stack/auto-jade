# tests/default-editor/043

PLAN-043 定向测试清单与用例（仅本计划新增能力）：**源码编辑**与**只读预览**。
输入、撤销、预览切换只影响用户指定的原文；保存接口在 PLAN-044 接通。

- `cases.json` — 选择器清单（由 `tools/write-cases.mjs` 生成，批次表与用例同源）。
  `node scripts/editor-check.mjs --plan 043 --list` 只列清单；
  `node scripts/editor-check.mjs --plan 043` 跑无头项（7 案）；
  `node scripts/editor-check.mjs --plan 043 --desktop-only` 串行跑真机桌面项（22 案）。
- `lib/` — 驱动与判据。`.results/`（结果 JSON、原生报告、截图）与 `.runtime/`
  （隔离工作区、应用日志）可再生，不入库。

每案 ≤10 s（含夹具、子进程与收尾）。应用/二进制的**启动与构建属于准备**，不计入：
原生窗口每案启动一次（约 10 s），Vue 轨每案启动后端与 Vite（约 0.4 s），用例只发真键。
各案结果 JSON 的 `wallMs`（用例本体）与 `prepMs`（准备）分开记录。

## 实际消费路径

| 轨 | 路径 | 准备（用例内不构建） |
| --- | --- | --- |
| Vue 控件（无头） | 生成的 `CodeEditor.vue` 外壳 + `sourceEol.ts`，真实 CodeMirror 事务 | `node scripts/regen-vue.mjs` |
| Vue 宿主（无头） | 生成的 `useEditorStore` 组合式函数 + API 客户端（内存工作区） | 同上 |
| 原生核心（无头） | `auto-ui-runtime` 单元测试（编辑器 core + 窗口快捷键查表），预建测试二进制 | `AUTO_JADE_NATIVE_TARGET=<dir> AUTO_UI_SOURCE_ROOT=<auto-ui> bash tools/prepare-native.sh` |
| 后端（无头） | `src/back/api.at` 生成的 Rust 后端二进制 | `AUTO_JADE_FIXTURE=<ws> AUTO_UI_TOOL_BIN=<auto-ui-tool> node tools/prepare-backend.mjs` |
| 原生桌面 | AV AutoJade 窗口（iced `CodeEditor` → `oninput` → 生成的 Store），XTest 真键 | `DISPLAY` 上的 X 服务器；`AUTO`、`AUTO_UI_TOOL_BIN` |
| Vue 桌面 | 生成的 Vue 应用（headless Chromium，Playwright 键盘）+ Rust 后端 | `pnpm install`（@playwright/test 及其 Chromium） |

缺准备物时用例以具名的 preparation failure（退出码 3）失败，不隐式构建。

## 证据口径

桌面用例不向应用注入任何消息，也不直接派发整文 `Edit`。判据是**宿主自己写到磁盘的草稿记录**
（`.auto-jade/drafts/v1/<doc>/`）与文档文件：

- `cNNNNN.{meta,body,orig}` — `event=checkpoint`：脏缓冲的检查点，`body` = 完整缓冲、
  `orig` = 已保存原文，逐字节比较。
- `sNNNNN.meta` — `event=discarded`：缓冲按字节回到已保存原文后宿主结算旧草稿
  （检查点被移除）。撤销“干净”的判据即此记录。

## 用例

| 用例 | 验证 |
| --- | --- |
| `043-v01-shell` | 042 全部 44 份样本在首标题前部键入 X、空文直接键入：完整缓冲 = 原文拼接的预期字节；撤销逐字节回到原文；BOM/CRLF 保留；宿主原值回推不动光标与历史 |
| `043-v02-shell` | 新增行继承相邻行尾（无样本用 LF）、粘贴块取相邻行尾、只读拒收输入、无替换字符 |
| `043-v01-store` | 宿主：缓冲 = 完整原文、按字节判脏、单次编辑、撤销后干净、修订号 |
| `043-v02-store` | CRLF 文件新增一行；无法解码的文件只读且有原因；Save 关闭（PLAN-044）；写请求为零 |
| `043-v03-store` | 预览票据（文档 + 修订）；迟到/异票据回执丢弃；注入失败回到源码并给重试提示；Ctrl+E 往返；写请求为零 |
| `043-v01-native` | 原生编辑器 core：只改键入字节、Enter 继承相邻行尾、复制/粘贴携带真实行尾、同值回推保留光标与历史、只读不动字节；Ctrl+字母快捷键查表 |
| `043-v02-backend` | `read_source` / `source_state`：全部样本整文件逐字节；undecodable / empty / not-found |
| `043-v01-av-*`（12） | 原生窗口真键：每份样本从文件树打开、首标题前键入 X、宿主检查点逐字节、撤销后草稿被结算 |
| `043-v02-av` | CRLF 文件 Enter 仍 CRLF、空文用 LF、非 UTF-8 文件键入与 Ctrl+S 零痕迹 |
| `043-v03-av` | 编辑 A → Ctrl+E 预览 → 预览内键入与 Save 不到宿主 → 切 B 再回 A → 往返后撤销仍在 |
| `043-v01-vue-*`（6） | Vue 应用（真浏览器）同 `043-v01-av-*` |
| `043-v02-vue` / `043-v03-vue` | Vue 应用同 `043-v02-av` / `043-v03-av` |

## 已知限制（记录，不记为通过）

- 文件树只打开 `.ad`（`.md` 为 PLAN-046）：桌面用例把样本以 `.ad` 名复制进隔离工作区。
- 桌面样本用 `Ctrl+Home` + 方向键定位：若首标题之前有折行的长行，方向键会偏（44 份样本无此形态）。
- BOM 在 DOM 编辑器里占一个字符宽、在原生控件里零宽：两轨定位步数不同（用例已分别处理）。
- CodeMirror 把快速连击的键入并为一个历史组：Vue 轨“a 回车 b”一次撤销即可回到原文；原生轨逐改撤销。
- DOM 里孤立的 `CR` 显示为换行、空行有块间距、长文只渲染视口附近的行：DOM 比对只作辅助，
  逐字节判据以宿主检查点为准。
- 延迟渲染与注入失败无法用键盘定时：由 `043-v03-store` 覆盖；桌面只验模式切换。
- 原生轨的 `Ctrl+E` 等所有 Ctrl+字母动作快捷键在本计划前失效（键名 `Ctrl+E` 与动作表 `Ctrl+e`
  大小写不一致，`ui/ace_node_desktop.rs::lookup_shortcut` 修复）。

完整功能测试套件只在 PLAN-057 最终阶段执行；本目录不调用 gate、vm_matrix 或 e2e。
