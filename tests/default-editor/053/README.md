# tests/default-editor/053

PLAN-053 定向测试清单与用例：修订绑定文档大纲面板（`OUTLINE`）、真实锚点定位（含未保存脏目标优先、同名锚点消歧浮层、缺失锚点诚实提示、Markdown 相对与文档内 `#anchor` 链接、切页取消迟到定位）以及只读阅读模式（实时订阅脏缓冲、允许选择复制、严格阻断键入/粘贴/删除/保存快捷键零写、返回编辑恢复精确选区与视口）。只测本案能力，不调用全量 gate、完整 UI 矩阵或历次计划回归。

- `cases.json` — 选择器清单（4 案无头）。`node scripts/editor-check.mjs --plan 053 --list` 只列清单；`AUTO_JADE_053_PORT=9537 AUTO_JADE_053_FRONT_PORT=5381 node scripts/editor-check.mjs --plan 053` 运行。
- `lib/` — 断言记录器、生成后端定位与 Vue 无头会话（Vite + 生成 Rust 后端 + Chromium，端口 5381 / 9537）。`.results/` 与 `.runtime/` 可再生、不入库。
- 每个用例本体 ≤10 s（结果 JSON 的 `wallMs`）；后端、Vite 与浏览器的启动属于准备（`prepMs`），不计入用例本体。

## 用例

| 用例 | 验证 |
| --- | --- |
| `053-v01-native-engine-outline` | `auto-ui-runtime` `plan053_` 单元测试（只读视图允许选区与 `Ctrl+C` 复制、严格阻断键入/退格/删除/粘贴/剪切/撤销/IME 零改写零修订、跨块拖选与 `Ctrl+A` 复制）+ `@autodown/engine` `dist/editor.js` `extractDocumentOutline` & `resolveAnchorTargets`（跳级标题保留、重复标题分列与父节上下文、围栏/缩进/YAML/数学/Mermaid 伪标题排除、显式 `{#id}`/`^anchor` 优先、同名歧义、缺失锚点、CRLF/BOM/CJK/emoji 偏移精确） |
| `053-v01-vue-outline` | 无头 Chromium：打开右侧 `OUTLINE` 面板，校验跳级保留、伪标题排除、重复标题带行号分列并分别滚动定位与高亮、父节折叠/展开、实时编辑同步更新大纲、以及注入旧修订/错页迟到解析结果被拒绝且不回滚大纲 |
| `053-v02-vue-anchors` | 无头 Chromium：双链 `[[Target#dirty-anchor]]` 与 Markdown 相对链接 `./TargetMd.md#md-dirty` 跳转至已打开未保存脏页（零磁盘覆盖、脏内容完整保留、真实视口滚动定位）、`[[Target#示例]]` 同名锚点消歧浮层选取第二候选精准定位、缺失锚点诚实反馈不伪报、文档内 `#anchor` 保持阅读模式滚动定位、以及切页取消在途迟到定位 |
| `053-v03-vue-reading-mode` | 无头 Chromium：从脏稿滚动且反向选中（`anchor > head`）位置进入阅读模式，确认实时呈现脏稿内容、选择并 `Ctrl+C` 复制文本、尝试键入/`Backspace`/`Delete`/`Ctrl+V`/`Ctrl+X`/`Ctrl+S` 验证零缓冲改动/零修订递增/零落盘写入且拒绝计数递增、点击 `← 返回编辑 (恢复原光标)` 精确恢复原选区方向与视口位置 |
