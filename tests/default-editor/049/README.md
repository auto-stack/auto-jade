# tests/default-editor/049

PLAN-049 定向测试清单与用例：独立文内查找替换条（`Ctrl+F` / `Ctrl+H` / `Escape`）、工作区全库检索隔离（零 `/api/search_wiki`、`Ctrl+Shift+F` 独立）、修订绑定单次与非重叠批量替换（含新串包含旧串、选区范围、一次 `Ctrl+Z` 撤销及空查询/零命中/只读/预览/过期零写守卫）、以及原生与 Vue 双轨带方向选区（含反向 `anchor > head`）、真实视口回报、切页状态恢复、过期回调拒绝、用户滚动取消迟到定位与截短重载安全夹取。只测本案能力，不调用全量 gate、完整 UI 矩阵或历次计划回归。

- `cases.json` — 选择器清单（5 案无头）。`node scripts/editor-check.mjs --plan 049 --list` 只列清单；`node scripts/editor-check.mjs --plan 049` 运行。
- `lib/` — 断言记录器、生成后端定位与 Vue 无头会话（Vite + 生成 Rust 后端 + Chromium，端口 4981 / 9497）。`.results/` 与 `.runtime/` 可再生、不入库。
- 每个用例本体 ≤10 s（结果 JSON 的 `wallMs`）；后端、Vite 与浏览器的启动属于准备（`prepMs`），不计入用例本体。

## 用例

| 用例 | 验证 |
| --- | --- |
| `049-v01-native-selection-reveal` | `auto-ui-runtime` `code_editor` 单元测试：反向选区保持（`anchor > focus`）、文本截短 UTF-8 安全夹取、未挂载/已销毁/过期修订拒绝、真实视口回报、用户滚轮取消迟到定位、`CodeEditorRegistryProvider::scroll_to` 不恒返 `true` |
| `049-v02-engine-range-map` | `@autodown/engine` `dist/editor.js` `selection-map` UTF-8/CJK/emoji 字节↔UTF-16 映射、反向夹取、字面非重叠查找/单次替换/逆序批量替换（含 `"foo"->"foobar"`、过期修订、空查询、零命中、选区范围）、生成 `sourceEol.ts` CRLF 偏移互转与 `App.vue` `Ctrl+F`/`Ctrl+H`/`Ctrl+Shift+F` 键位独立性 |
| `049-v01-vue-find` | 无头 Chromium：未保存含中文/大小写/emoji/跨屏重复串文件内按 `Ctrl+F`，验证命中计数、`Aa` 大小写切换、`Enter`/`Shift+Enter` 与上下按钮真实滚动进可视视口、预览态仅查找禁替换、`Escape` 关闭并恢复焦点、零 `/api/search_wiki` 请求、以及 `Ctrl+Shift+F` 全库搜索独立 |
| `049-v02-vue-replace` | 无头 Chromium：`Ctrl+H` 单次替换、选区范围替换、全部替换（含新串包含旧串 `"foo" -> "foobar"` 与重叠串 `"aaaa"`）并一次 `Ctrl+Z` 整体撤销，以及空查询、零命中、命中后手动编辑过期修订、只读预览与只读文件零写守卫 |
| `049-v03-vue-view-restore` | 无头 Chromium：长文件 A 跨屏反向选中（`anchor > head`）→ 切到 B 滚动 → 切回 A 验证实际可见首行、反向选区与光标恢复且零内容/脏标变更、注入过期回调拒绝、用户滚动取消迟到恢复、以及磁盘截短后重载安全夹取 |
