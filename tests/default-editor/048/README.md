# tests/default-editor/048

PLAN-048 定向测试清单与用例：中文 IME 组合输入与单步撤销、跨段选择（含中文与 emoji）、六编辑命令（菜单/工具栏/快捷键）与剪贴板写失败保护、弹窗/只读预览焦点隔离、源码态列表/引用 Enter 续写与围栏代码边界、以及 `Ctrl+Shift` 修饰键保留。只测本案能力，不调用全量 gate、完整 UI 矩阵或历次计划回归。

- `cases.json` — 选择器清单（5 案无头）。`node scripts/editor-check.mjs --plan 048 --list` 只列清单；`node scripts/editor-check.mjs --plan 048` 运行。
- `lib/` — 断言记录器、生成后端定位与 Vue 无头会话（Vite + 生成 Rust 后端 + Chromium，端口 4881 / 9487）。`.results/` 与 `.runtime/` 可再生、不入库。
- 每个用例本体 ≤10 s（结果 JSON 的 `wallMs`）；后端、Vite 与浏览器的启动属于准备（`prepMs`），不计入用例本体。

## 准备（不隐式编译）

| 轨道 | 准备物 | 做法 |
| --- | --- | --- |
| 原生核心（Rust） | `auto-ui-compiler` 与 `auto-ui-runtime` 测试二进制（`CARGO_TARGET_DIR`） | `CARGO_TARGET_DIR=<target> cargo test -p auto-ui-compiler --lib --no-run && cargo test -p auto-ui-runtime --lib --no-run` |
| 引擎 dist | `auto-down/autodown/packages/engine/dist/` | `pnpm --filter @autodown/engine build` |
| Vue 应用 | `gen/front/vue`（`vue-tsc && vite build` 通过） | `AUTO_UI_TOOL_BIN=<auto-ui-tool> node scripts/regen-vue.mjs` |
| 生成 Rust 后端 | `auto-jade-*-back`（晚于 `src/back/*.at`） | `AUTO_UI_TOOL_BIN=<auto-ui-tool> node tests/default-editor/043/tools/prepare-backend.mjs` |

## 用例

| 用例 | 验证 |
| --- | --- |
| `048-v01-native` | `action_config::normalize_shortcut` Shift 保留；`autodown_editor` 与 `code_editor` IME 单步撤销/重做、取消/失焦零写、跨块选区替换、失败剪贴板 Cut 保原文、粘贴单步撤销、Markdown 列表/引用续写与围栏代码边界 |
| `048-v02-engine` | `@autodown/engine` dist `computeSourceEnter`/`applySourceEnter`；生成 `sourceEol.ts` IME 延迟发射/取消零写/CRLF 切片/CM6 单步撤销；生成 `App.vue` 键表保留 `Ctrl+Shift+*` 且不全局劫持 `Ctrl+z/y/x/c/v/a` |
| `048-v01-vue-ime` | 无头 Chromium 真 CDP IME 组合：预编辑零脏/零草稿、取消与失焦零写、提交中文 1 次修订与 1 份检查点、单次 `Ctrl+Z` 恢复原文并结算草稿、`Ctrl+Y` 重做、切页无串扰 |
| `048-v02-vue-commands` | 无头 Chromium 六编辑命令（菜单 + 工具栏 + 快捷键）：无文档禁用态、跨段选中中文与 emoji 复制/剪切/粘贴/全选/撤销/重做各恰一次、拒绝剪贴板写时剪切保留原文、只读预览禁用态、弹窗 `<input>` 剪贴板焦点隔离 |
| `048-v03-vue-continue-keys` | 无头 Chromium 真 Enter 键续写无序/有序/任务列表与引用、空项退出、围栏代码不续写、单次 `Ctrl+Z` 撤销，以及 `Ctrl+Shift+O/F/D` 与无 Shift 快捷键独立分派 |
