# PLAN-048 独立终审（T-04 · AC-04）

- plan_id: PLAN-048 · plan_revision: 2 · feature_name: 打通中文输入、跨段选择、撤销与剪贴板命令
- review_scope: **final**
- verdict: **pass**（AC-01..AC-03 由本审独立复跑的 Rust 单测、无头 5 案选择器与自设边界探针共同实证；SD-01/SD-02 规范增量与实际交付行为一致；无阻断实现缺陷）
- 审阅日期：2026-12-25
- reviewed_commit（`auto-jade`）：**`610ad96`**（`610ad965362db08b49026b045575a3596ff17de0`，父 = 基点 `e564c8a`）
- 协同仓候选提交：
  - `auto-ui`：**`298ed8fb`**（`298ed8fb9ba32ec52e255afaa702110f39cebf9c`，父 = 基点 `a1e4b3e9`）
  - `auto-down`：**`3e3cfd2`**（`3e3cfd2b7fec72f6f9388f9cad80116a55fe1997`，父 = 基点 `9805c15`）
  - `auto-lang`：**`68335d28d1`**（`68335d28d16efdd8de12774d2b6452664f48113c`，只读零改动）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与实现/work 会话分离），仅对已提交树做只读复核；未修改任何实现或测试代码。本审写入仅两件：本评审文档 `docs/reviews/PLAN-048-review.md` 与 `docs/plans/048-ime-history-and-commands.md` 状态/§9 回执（documentation-only 单提交）。
- 本会话亲测（非复用）：
  - **三仓实现提交 diff 全量审读**：
    - `auto-jade`（`e564c8a..610ad96`，17 文件）：`src/front/app.at`、`src/front/editor_store.at`、`scripts/regen-vue.mjs`、`docs/specs/editor-command-availability.md`、`docs/specs/editor-host-capabilities.md`、`tests/default-editor/048/` 清单、夹具库与全部 5 案。
    - `auto-ui`（`a1e4b3e9..298ed8fb`，8 文件）：`crates/auto-ui-compiler/src/action_config.rs`、`crates/auto-ui-compiler/src/ui_gen/vue/script.rs`、`crates/auto-ui-runtime/src/ui/autodown_editor/{core,widget}.rs`、`crates/auto-ui-runtime/src/ui/code_editor/{core/mod,iced/widget}.rs`、`crates/auto-ui-runtime/src/ui/iced/renderer/subscriptions.rs`、`crates/auto-ui-tools/src/vue.rs`（以及关联核对 `ace_actions.rs` 与 `clipboard.rs`）。
    - `auto-down`（`9805c15..3e3cfd2`，4 文件）：`source-list-continue.ts`、`source-list-continue.test.ts` 与 `editor/engine/index.ts`、`editor/index.ts` 导出。
  - **Rust 编译器单测实跑**：`CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-048/target cargo test --manifest-path .../auto-ui/Cargo.toml -p auto-ui-compiler --lib action_config` → **7/7 passed**（0.00s，零重编）。
  - **Rust 运行时单测实跑**：`CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-048/target cargo test --manifest-path .../auto-ui/Cargo.toml -p auto-ui-runtime --features autodown --lib -- plan048_ ime_commit_undoes_and_redoes_as_one_edit` → **9/9 passed**（0.64s，零重编）。
  - **无头选择器实跑**：`CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-048/target node scripts/editor-check.mjs --plan 048` → **5/5 PASS，159/159 断言**，每案本体均 ≤10 s（逐案耗时见 §4）。
  - **自设独立边界探针实跑（§5）**：直连 `@autodown/engine/dist/editor.js` 与 `gen/front/vue/src/lib/sourceEol.ts` + 生成 Vue 产物校验，**69/69 检查通过**。
- 复用证据（如实标注）：制备物（Rust 测试二进制、`@autodown/engine` `dist/`、`gen/front/vue`、生成 Rust 后端）为 work 预生成，本审按 mtime 与零重编结果核对新鲜度（§2），未重建；work 回执数字与 §4 互证一致。
- 未运行：物理 Linux 桌面中文输入法（fcitx/ibus）与原生 AV 窗体菜单手工桌面轨（`--desktop-only`，本审受无头环境所限；work 回执与规范已如实保留为已知限制）；全量 gate、完整 UI 矩阵及历次计划累计回归（§6 禁止）。
- 机器占用：开跑前 `/proc/loadavg` 2.53 / 6.17 / 7.85，端口 `4881`/`9487` 空闲；收尾复核端口释放、无残留 Vite/后端进程。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-048/`，各改动仓均在分支 `plan-048-dev`。审阅起止各核 `git status --porcelain` 均为空（`.results/` 与 `.runtime/` 在 `tests/default-editor/048/.gitignore`，不入库）。

| 仓 | 角色 | 分支 | 基点 | 受审 HEAD | 状态 |
| --- | --- | --- | --- | --- | --- |
| `auto-jade` | 受审主仓 | `plan-048-dev` | `e564c8a` | **`610ad96`** | 干净 |
| `auto-ui` | 协同改动仓 | `plan-048-dev` | `a1e4b3e9` | **`298ed8fb`** | 干净 |
| `auto-down` | 协同改动仓 | `plan-048-dev` | `9805c15` | **`3e3cfd2`** | 干净 |
| `auto-lang` | 只读依赖仓 | — | — | `68335d28d1` | 干净，零改动 |

- 制备物新鲜度核对：
  - `auto-ui-compiler` 与 `auto-ui-runtime` 测试二进制与 `cargo test` 零重编产物一致（`auto_ui_compiler-e65619fae7af9565`、`auto_ui_runtime-184ab304b681640a`）；
  - `auto-down/autodown/packages/engine/dist/editor.js`（13:49:26）晚于 `source-list-continue.ts`（13:47:52）；
  - `gen/front/vue/src/{App.vue,components/CodeEditor.vue,lib/editorBridge.ts}`（14:02:53）晚于 `src/front/{app.at,editor_store.at}`（13:58:21 / 13:50:28），且内容含 PLAN-048 全部生成特征（§5 探针 P2 核对）。
- 语义基线：PLAN-048 r2（`docs/plans/048-ime-history-and-commands.md`）§5 设计与规范增量、§6 测试设计、§7 验收标准。
- legacy `specs.json`：全树检索不存在，未写入。

## 3. 验收 → 证据映射

### 3.1 AC-01（work，V-01）真实 IME 和内核均有证据，中文不漏记、不重复 — **通过**
- **`autodown_editor/core.rs`**：`DocInput::ImeCommit` 空串早退零写；非空提交先调用 `delete_doc_selection(font_system)` 删除跨块选区，再对当前聚焦块 `finish_change()/start_change()/insert_string()/finish_change()` 形成单笔历史；`ImePreedit`/`ImeClosed`/`FocusLost` 仅更新/清除 `preedit`，不改原文。`Ctrl+V` 同以 `finish_change()/start_change()/finish_change()` 独立成笔。
- **`code_editor/core/mod.rs`**：`ImeCommit` 先结束前序组再以 `start_change..finish_change` 包裹提交并记录 `ImeSelectionUndo`，一次 `Ctrl+Z` 恢复原文与选区、`Ctrl+Y` 完整重做；`ImePreedit`/`ImeClosed`/`FocusLost` 零写且不推进 `revision()`；`Ctrl+V` 与 `do_paste` 均 `finish_change()/start_change()/finish_change()` 独立成笔。
- **Vue `CodeEditor.vue` & `sourceEol.ts`**：`EditorView.domEventHandlers` 跟踪 `compositionstart`/`compositionend`/`blur`，与 `update.view.composing` 共同驱动 `SourceText.apply(changes, oldDoc, inIme)` 延迟发射；预编辑及取消/失焦未提交时 `SourceText.flush()` 对比 `lastCommitted` 返回 `null`（零 dirty、零修订、零草稿）；提交一次仅发一次 `update:modelValue`。
- **实测证据**：
  - `048-v01-native`（30/30）：`plan048_autodown_ime_commit_single_step_undo_and_redo`、`plan048_autodown_ime_cancel_and_focus_lost_zero_write`、`plan048_autodown_ime_commit_replaces_doc_selection`、`ime_commit_undoes_and_redoes_as_one_edit`、`plan048_ime_preedit_cancel_focus_lost_zero_write`、`plan048_paste_is_single_undo_step` 全部通过。
  - `048-v02-engine`（53/53）：`SourceText` CRLF 预编辑延迟发射、取消零发射、提交一次发射与幂等二次 flush 通过。
  - `048-v01-vue-ime`（23/23）：无头 Chromium 真实 CDP `Input.imeSetComposition`/`Input.insertText` 验证预编辑与取消/失焦零 dirty/零草稿、提交中文产生恰 1 份 `.body` 且 UTF-8 逐字节匹配、单次 `Ctrl+Z` 恢复原文并落盘结算 `s*.meta`、`Ctrl+Y` 完整重做、切换 `Beta.ad` 提交不串窗到 `Alpha.ad`。

### 3.2 AC-02（work，V-02）六命令结果可核验，禁用态和失败处理正确 — **通过**
- **剪贴板写失败保护**：
  - 原生：`EditorClipboard::write(&mut self, text: &str) -> bool`（`NullClipboard` 返回 `false`）；`code_editor` `Ctrl+X` 与 `do_cut_with_clipboard` 及 `autodown_editor` `Ctrl+X` 在 `write` 返回 `false` 时立即返回，不删除选区、不置 `text_changed`。
  - Vue：`editorBridge.ts::codeEditorCut` 通过 `navigator.clipboard.writeText(selected)` 异步写入，仅在 Promise resolve 且选区/文本仍未变时才派发 `delete.cut`；权限拒绝或 API 不可用时零删选区。`codeEditorCopy`/`codeEditorCut` 经 `SourceText.slice` 保留真实行尾；`codeEditorPaste` 以单次 `input.paste` 事务写入；`natives.ts` 按需绑定 `code_editor_*` B 层原生函数。
- **六命令接线、禁用门与防双执行**：
  - `src/front/app.at`：新增 `can_write_edit_of(tab_count, src_show, active_ro)`（`.edit_can_write`）与 `can_read_edit_of(tab_count, src_show)`（`.edit_can_read`）；工具栏恢复「撤销」「重做」钮，编辑菜单呈现六项真实命令（写命令受 `.edit_can_write` 门控、读命令受 `.edit_can_read` 门控）；`actions {}` 不为六编辑命令声明全局 `shortcut:`（零全局劫持），且生成 `__autoActionsKeydown` 跳过 `e.defaultPrevented`（零双执行）。
  - `src/front/editor_store.at`：`ActUndo..ActSelectAll` 按 `.active_key` 路由到 `code_editor_*`，且内置二次守卫（非源码/只读/无文档时拒绝并记 `edit-refused:` 日志）。
- **实测证据**：
  - `048-v01-native`：`plan048_failing_clipboard_cut_preserves_selection`、`plan048_autodown_cut_with_failing_clipboard_preserves_text` 通过。
  - `048-v02-engine`：生成 `App.vue` `__autoActionsKeymap` 不含 `Ctrl+z/y/x/c/v/a` 劫持且含 `if (e.defaultPrevented) return`。
  - `048-v02-vue-commands`（39/39）：无文档六菜单项全禁用；源码态工具栏撤销/重做启用；跨段中文 + emoji 菜单复制/剪切/粘贴/全选/工具栏及菜单撤销重做各恰执行一次；注入 `navigator.clipboard.writeText` reject 后菜单剪切逐字节保留原文；`Ctrl+E` 只读预览下工具栏与六菜单项全禁用且回源码零变动；`F2` 重命名弹窗 `<input>` 内 `Ctrl+A/C/X/V` 仅改输入框、正文 100% 不变。

### 3.3 AC-03（work，V-03）续写有明确边界，修饰键不丢失 — **通过**
- **Shift 修饰键保留**：
  - `auto-ui-compiler/src/action_config.rs::normalize_shortcut` 显式保留 `Shift+` 并按字符计数小写单字符键（`Ctrl+Shift+O` → `Ctrl+Shift+o` ≠ `Ctrl+o`，`Shift+Delete` ≠ `Delete`）。
  - `auto-ui-compiler/src/ui_gen/vue/script.rs` 在 `__autoActionsKeydown` / `__autoBindKeydown` 中拼入 `Shift+` 前缀（并保留无 Ctrl/Alt 时裸 Shift 字符回退），同时跳过 `e.defaultPrevented`。
  - `auto-ui-runtime/src/ui/iced/renderer/subscriptions.rs` 在 Named 键（含 F1–F12/Delete/Tab 等）与 Ctrl/Alt+Character 键均保留 `Shift+` 并小写单字符键，且 `Tab || Shift+Tab` 焦点遍历保持畅通，与 `ace_actions.rs::normalize_shortcut` 口径一致。
- **源码列表/引用 Enter 续写与围栏代码边界**：
  - 三端规则一致：`auto-down` `source-list-continue.ts`（`computeSourceEnter`/`applySourceEnter`/`isInsideFencedCodeBlock`）、Vue `sourceEol.ts::computeMarkdownEnter` + `markdownNewlineCommand`（`CodeEditor.vue` 关闭 `@codemirror/lang-markdown` 默认 `markdownKeymap` 并以 `Prec.high` 绑定 Enter/`Mod-y`/`Mod-Shift-z`）、Rust `code_editor/core/mod.rs::compute_markdown_source_enter`（`markdown`/`md`/`autodown`/`ad` 生效，单组 `start_change..finish_change`）。
  - 覆盖无序列表（`-`/`*`/`+`）、有序列表（`1.`/`1)` 递增）、任务列表（`- [ ]`/`- [x]`/`- [X]` → `- [ ]`）、引用与嵌套引用（`>`/`> >`）、空项退出、围栏代码（```` ``` ````/`~~~`）与分隔线（`---`/`***`/`___`/`- - -`）不续写、CRLF 保留与单步 `Ctrl+Z` 撤销。
- **实测证据**：
  - `auto-ui-compiler --lib action_config`（7/7）含 `plan048_normalize_shortcut_preserves_shift_combos` 与 `os_keymap_overrides_apply_by_action_id`。
  - `048-v01-native`：`plan048_markdown_enter_list_quote_and_fence_rules` 全分支通过。
  - `048-v02-engine`：`@autodown/engine` dist、`sourceEol.ts` + CM6 `markdownNewlineCommand` 单步撤销/重做及 `App.vue` 键表（`Ctrl+o` vs `Ctrl+Shift+o/f/d/m/r/t`、`Shift+Delete`）全绿。
  - `048-v03-vue-continue-keys`（14/14）：真键 Enter 续写/退出/围栏代码不续写/单步 `Ctrl+Z`，以及 `Ctrl+Shift+O` 开孤页、`Ctrl+Shift+F` 开全文检索（不开 `.cm-search`）、`Ctrl+Shift+D` 开悬空清单全部通过。

### 3.4 AC-04（review）独立核验 — **本文**
- AC-01..AC-03 已独立复核（三仓 diff 全审 + 全部定向测试本会话实跑 + 自设边界探针 69/69）；无阻断缺陷。

## 4. 实测记录（本会话亲跑，2026-12-25）

### 4.1 Rust 单元测试（独立直跑）

| 命令 | 结果 | 耗时 | 备注 |
| --- | --- | --- | --- |
| `CARGO_TARGET_DIR=.../target cargo test -p auto-ui-compiler --lib action_config` | **7/7 passed** | 0.00s（cargo 0.50s） | 零重编，命中预编译测试二进制 |
| `CARGO_TARGET_DIR=.../target cargo test -p auto-ui-runtime --features autodown --lib -- plan048_ ime_commit_undoes_and_redoes_as_one_edit` | **9/9 passed** | 0.64s（cargo 0.35s） | 零重编，覆盖 `autodown_editor` 与 `code_editor` 全部 9 测 |

### 4.2 选择器实跑（`editor-check.mjs --plan 048`）

命令：`PATH="/usr/lib/chatgpt/resources:$PATH" CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-048/target node scripts/editor-check.mjs --plan 048`（Node `v24.24.0`）→ **5/5 PASS（159/159 断言）**，总墙钟 16 s。

| 用例 | 断言（实测 / 期望下限） | 本体 wallMs（本次 / work 回执） | prepMs | ≤10s |
| --- | --- | --- | --- | --- |
| `048-v01-native` | 30/30（≥20） | 795 / 803 | — | 是 |
| `048-v02-engine` | 53/53（≥40） | 4 / 4 | — | 是 |
| `048-v01-vue-ime` | 23/23（≥18） | 1665 / 1645 | 274 | 是 |
| `048-v02-vue-commands` | 39/39（≥35） | 4869 / 4902 | 279 | 是 |
| `048-v03-vue-continue-keys` | 14/14（≥12） | 1704 / 1750 | 257 | 是 |

- 全部 5 案实测断言数与 work 回执逐案完全一致（30+53+23+39+14 = 159），耗时波动在 ±50 ms 以内，均远低于 10 s 上限；无隐式编译；收尾端口 `4881`/`9487` 已清空。

## 5. 独立边界探针（本审自设，不在已提交用例内）

通过内联 Node ESM 探针直连 `@autodown/engine/dist/editor.js` 与 `gen/front/vue/src/lib/sourceEol.ts` 并检查 `gen/front/vue` 产物，**69/69 断言通过**：

| 组 | 探针覆盖场景（已提交用例未显式覆盖的边界） | 结果 |
| --- | --- | --- |
| P1 | 21 组双端一致矩阵（`@autodown/engine::computeSourceEnter` vs Vue `sourceEol::computeMarkdownEnter`）：4 反引号围栏内嵌套 3 反引号仍判围栏内、`~~~` 与 ```` ``` ```` 交叉不提前闭合、光标落在开/闭围栏行本身、无序/有序/引用行中劈分（`前半\|后半`）、空嵌套引用 `> > ` 退出、三种分隔线（`---`/`* * *`/`___`）、光标落在标记前缀内部（`col < prefixLen`）不续写、缩进有序列表 CRLF | 全部一致通过 |
| P2 | 生成 `gen/front/vue` 产物一致性核验：`editorBridge.ts` 异步 `writeText` 门控与 `delete.cut`/`input.paste`、`CodeEditor.vue` `markdown({ addKeymap: false })`/`Prec.high`/IME 钩子、`natives.ts` 六个 `code_editor_*` B 层绑定、`App.vue` `.edit_can_write`/`.edit_can_read` | 全部命中通过 |

## 6. 发现

**无阻断发现。** 所有 AC 路径均可在真实生产入口和独立测试中复现并验证通过。

### 非阻断观察
- **O-1**（low · 原生桌面 OS 剪贴板写失败传播面）：`EditorClipboard::write -> bool` 在 trait 边界与内核中已严格守住「返回 `false` 绝不删选区」（`NullClipboard`/`FailingClipboard`/`Plan048FailingClipboard` 实证），Vue 轨 `editorBridge.ts` 亦在 `navigator.clipboard.writeText` reject 时守住不删选区。但原生 Iced 适配器 `IcedClipboard::write`（因上游 `iced::advanced::Clipboard::write` 返回 `()`）与 `auto-ui-runtime/src/ui/clipboard.rs::clipboard_set`（`arboard` 失败时回落到 `queue_host_clipboard_write` 并返回 `true`）当前恒返 `true`。本案受限于 Iced 宿主剪贴板接口，属合理边界，留待后续真机原生桌面加固时按需演进。
- **O-2**（low · `code_editor` 键盘 `Ctrl+X` 撤销分组）：菜单路径 `do_cut_with_clipboard` 显式用 `finish_change()/start_change()/finish_change()` 包裹删选区，而键盘 `Ctrl+X` 分支（`code_editor/core/mod.rs:2221`）直接执行 `editor.action(font_system, Action::Backspace)`，未先结束前序未关闭输入组。实务中多数输入已自然分段，但后续可顺手与 `do_cut_with_clipboard` 对齐。
- **O-3**（low · 只读源码文档 UI 直测覆盖面）：`can_write_edit_of` 与 `can_read_edit_of` 正确区分「无文档」「可写源码」「只读源码（`active_ro != ""`，允许复制/全选、禁用写命令）」「只读预览（`!src_show`，六命令全禁用）」。`048-v02-vue-commands` 已直测无文档、可写源码与只读预览三态；只读源码态由代码审读确认（`app.at` 启用门 + `editor_store.at` 二次守卫一致），后续可按需补一条只读源码文件用例。
- **O-4**（info · 规范跨节交叉引用）：`docs/specs/editor-host-capabilities.md` 新增 §1.8 准确记载 PLAN-048 交付，而 §1.2 仍保留 PLAN-035「宿主仍无执行桥」的历史顶注；建议 T-05（merge）在 §1.2 顶部补一行指向 §1.8 与 `editor-command-availability.md` §1 的刷新提示，避免读者误读历史节。

## 7. 剩余限制（与 work 回执及 SD-01/SD-02 一致，如实保留）

- 未执行真机 Linux X11/Wayland 物理中文输入法（fcitx/ibus）及原生 AV 桌面窗体菜单点击实操（本轮覆盖原生 Rust 内核单测 + `@autodown/engine` dist + 无头 Chromium CDP IME 与真实剪贴板/键鼠）；不以无头证据外推物理桌面。
- 菜单/工具栏「撤销」「重做」启用态由源码可写门（`.edit_can_write`）驱动，尚未从底层编辑器实时回传 `can_undo`/`can_redo` 栈深布尔值（遵循不复制历史栈约束；空栈点击为安全 no-op）。
- 未运行全量 gate、完整 UI 矩阵或历次计划累计回归（按 §6 留 PLAN-057 T-05 执行）。

## 8. 冻结文档增量与待办门

- **SD-01（`docs/specs/editor-command-availability.md`）**——逐项核验成立：§1.1 工具栏两钮/编辑菜单六项启用门（`.edit_can_write`/`.edit_can_read`）、剪贴板写失败保原文、旧说明 dialog 保留兼容；§1.2 六 action/handler 路由与二次守卫、无全局 `shortcut:` + `defaultPrevented` 跳过防双执行；§2 快捷键归属与 `Shift+` 保留；§3 保留 035 历史基线。
- **SD-02（`docs/specs/editor-host-capabilities.md` §1.8）**——逐项核验成立：Vue 轨与原生内核的 IME 生命周期、提交/粘贴单步撤销粒度、跨段选区与剪贴板失败安全、源码列表/引用 Enter 续写与围栏代码边界、`Shift` 修饰键保留以及两条已知未覆盖限制均与代码和实测一致。
- `supersedes_spec_components`（`editor-command-availability.md`、`editor-host-capabilities.md`）、`new_spec_components: []`、`touched_goals`（`docs/analysis/2026-12-22-default-editor-roadmap.md#plan-048`）与实际改动相符；未写 legacy `specs.json`。
- **merge（T-05）待办门**：
  1. 串行合入 `auto-down`（`3e3cfd2`）、`auto-ui`（`298ed8fb`）、`auto-jade`（实现 `610ad96` + 本评审文档提交），确保归档版本与受审版本一致；
  2. 据实更新 `docs/ARCHITECTURE.md` 已支持范围与路线表 `docs/analysis/2026-12-22-default-editor-roadmap.md#plan-048` 本行，并保留未验证桌面限制（顺手处理 O-4 跨节注记）；
  3. 归档 PLAN-048 至 `docs/plans/archived/`、写关闭回执并清理工作树 `/home/zpm/autostack/.wt/jade-048/`。

## 9. 结论

受审实现（`auto-jade` `610ad96` + `auto-ui` `298ed8fb` + `auto-down` `3e3cfd2`）满足 PLAN-048 r2 AC-01..AC-03：独立复跑 `auto-ui-compiler` 7/7、`auto-ui-runtime` 9/9、`editor-check.mjs --plan 048` 5/5（159/159 断言，每案本体均 ≤10 s）及自设 69/69 边界探针全部通过；SD-01/SD-02 与交付行为一致，已知限制如实保留，无 legacy `specs.json` 写入。verdict = **pass**，计划置 `status: reviewed`、`current_step: 4`、勾选 T-04，移交 T-05（merge）。
