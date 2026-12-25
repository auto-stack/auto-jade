# PLAN-052 定向验证套件（按原文范围开放受限富文本编辑）

入口（仅跑本案无头项）：

```bash
PATH="/usr/lib/chatgpt/resources:$PATH" \
  CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-052/target \
  AUTO_JADE_052_PORT=9527 AUTO_JADE_052_FRONT_PORT=5281 \
  node scripts/editor-check.mjs --plan 052
```

## 前置产物

| 产物 | 位置 | 制备命令 |
| --- | --- | --- |
| `@autodown/engine` dist | `../auto-down/autodown/packages/engine/dist/` | `pnpm --filter @autodown/engine build` |
| `auto-ui-runtime` 测试二进制 | `../target/debug/build/auto-ui-runtime/*/out/auto_ui_runtime-*` | `CARGO_TARGET_DIR=../target cargo test -p auto-ui-runtime --features autodown --lib --no-run` |
| `auto-ui-tool` | `../target/debug/auto-ui-tool` | `CARGO_TARGET_DIR=../target cargo build -p auto-ui-tools --bin auto-ui-tool` |
| 生成 Vue 应用 | `gen/front/vue/` | `AUTO_UI_TOOL_BIN=../target/debug/auto-ui-tool node scripts/regen-vue.mjs` |
| 生成 Rust 后端 | `rust-workspace/auto-jade-*-back/bin/debug/` | `auto-ui-tool serve-back src/back/api.at <port>` |

## 用例清单

| ID | 轨道 | 验证范围 |
| --- | --- | --- |
| `052-v01-native-lossless` | 原生内核单测 | `LosslessRichSession` & `AutodownEditorCore` 无损局部补丁：13/13 样例首标题插 `X` 逐字节保真与撤销、空页、两份 README、`写作示例.ad` `[[欢迎]]` 保真、中文 IME 预编辑/取消/提交、删除/替换、撤销/重做、受保护语法与非法范围拒绝 |
| `052-v01-engine-lossless` | TS 引擎 dist | `@autodown/engine` `buildLosslessRichModel` / `applyLosslessRichEdit` / `applyLosslessRichRangeEdit` / `applyVersionedSrcPatch`：13/13 非空样例首标题、空页、两份 README、`写作示例.ad` `[[欢迎]]` 保真，及全部受保护语法/BOM/跨块/断开码点/过期版本/语法边界破坏拒绝原因 |
| `052-v02-vue-rich-edit` | Vue 无头 Chromium + Rust 后端 | 默认源码模式、三模式切换条（零重序列化）、富文本受限保真态隐藏内置 Save 钮、标题与段落中文 IME/输入/删除/替换（保留 `[[欢迎]]` 与 YAML）、跨模式单一撤销历史（撤回原文清 `dirty`）、`Ctrl+S` 走 PLAN-044 落盘与重开一致 |
| `052-v03-vue-fallback-guards` | Vue 无头 Chromium + Rust 后端 | `[[双链]]` / 围栏代码 / YAML / 语法边界 (`Enter`) / 跨节点选区 / 过期修订与错页 `tab_uid` / 越界切片 → 原文零变化、零写请求、琥珀色安全回退横幅（行号/字节区间/待输入预览）、`取消`零写入、`切回源码并定位` 不静默应用 + `确认应用到源码` 仅应用一次 |
