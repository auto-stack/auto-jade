# PLAN-052 独立终审（T-04 · AC-04）

- plan_id: PLAN-052 · plan_revision: 2 · feature_name: 按原文范围开放受限富文本编辑
- review_scope: **final**
- verdict: **pass**（AC-01..AC-03 由本审独立复跑的 Rust 单测、Vitest 单测、无头 4 案选择器与自设 66 项边界探针共同实证；SD-01/SD-02 规范增量与实际交付行为一致；无阻断实现缺陷）
- 审阅日期：2026-12-25
- reviewed_commit（`auto-jade`）：**`38511c8`**（`38511c8d82393414fa0d4589054719659f89e993`，父 = 基点 `d5b96a8`）
- 协同仓候选提交：
  - `auto-down`：**`839031d`**（`839031def91c3a971aa8fdad47e5aa1cd9662a67`，父 = 基点 `3e3cfd2`）
  - `auto-ui`：**`73589365`**（`73589365526e8d58556e2f30e840d2b6956736f3`，父 = 基点 `2e7ba2de`）
  - `auto-lang`：**`1f185ec173`**（`1f185ec173cc477e8345aa80cb6f7f1621f961f9`，只读零改动）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与实现/work 会话分离），仅对已提交树做只读复核；未修改任何实现或测试代码。本审写入仅两件：本评审文档 `docs/reviews/PLAN-052-review.md` 与 `docs/plans/052-lossless-rich-edits.md` 状态/§9 回执（documentation-only 单提交）。
- 本会话亲测（非复用）：
  - **三仓实现提交 diff 与关键实现全量审读**：
    - `auto-jade`（`d5b96a8..38511c8`，17 文件）：`src/front/app.at`、`src/front/editor_store.at`、`src/front/status_bar.at`、`scripts/regen-vue.mjs`、`docs/specs/editor-host-capabilities.md`（§1.9）、`docs/specs/editor-safety.md`（§8）、`tests/default-editor/052/` 清单、夹具库与全部 4 案；同步核验 `gen/front/vue/src/{App.vue,stores/useEditorStore.ts,components/CodeEditor.vue,lib/sourceEol.ts,lib/editorBridge.ts}` 实际生产接线。
    - `auto-down`（`3e3cfd2..839031d`，6 文件）：`src/editor/engine/lossless-rich-patch.ts`（1220 行全审）、`src/editor/components/EngineEditor.vue`、`src/editor/engine/index.ts`、`src/editor/index.ts`、`src/editor/styles/autodown-editor.css`、`__tests__/lossless-rich-patch.test.ts`。
    - `auto-ui`（`2e7ba2de..73589365`，6 文件）：`crates/auto-ui-runtime/src/ui/autodown_editor/{lossless.rs,core.rs,mod.rs}`（1449 行全审）、`crates/auto-ui-compiler/src/{aura/schema.rs,ui_gen/vue/shadcn_attrs.rs}`、`crates/auto-ui-tools/src/vue.rs`。
  - **Rust 运行时单测实跑**：`CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-052/target cargo test --manifest-path /home/zpm/autostack/.wt/jade-052/auto-ui/Cargo.toml -p auto-ui-runtime --features autodown --lib -- plan052_` → **3/3 passed**（0.74 s，cargo 0.29 s 零重编）。
  - **`@autodown/engine` Vitest 单测实跑**：`pnpm test -- --run src/editor/engine/__tests__/lossless-rich-patch.test.ts` → **5/5 passed**（411 ms）。
  - **无头选择器实跑**：`PATH="/usr/lib/chatgpt/resources:$PATH" CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-052/target AUTO_JADE_052_PORT=9527 AUTO_JADE_052_FRONT_PORT=5281 node scripts/editor-check.mjs --plan 052` → **4/4 PASS，223/223 断言**，每案本体均 ≤10 s（逐案耗时见 §4）。
  - **自设独立边界探针实跑（§5）**：直连 `@autodown/engine/dist/editor.js` / `dist/parser.js` 与 `gen/front/vue/src/App.vue` 生成产物校验，**66/66 断言通过**。
- 复用证据（如实标注）：制备物（Rust 测试二进制、`@autodown/engine` `dist/`、`gen/front/vue`、生成 Rust 后端）为 work 预生成，本审按 mtime 与零重编结果核对新鲜度（§2），未重建；work 回执断言数与 §4 实跑互证一致。
- 未运行：原生 AV 桌面窗体（Iced）三模式切换交互壳与物理 XTest 键入（work 回执与 SD-01/SD-02 已如实登记为未覆盖限制）；全量 gate、完整 UI 矩阵及历次计划累计回归（§6 禁止）。
- 机器占用：开跑前 `/proc/loadavg` 4.53 / 6.23 / 6.53，端口 `9527`/`5281` 空闲；收尾复核端口 `9527`/`5281` 已释放、三仓工作树干净。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-052/`，各改动仓均在分支 `plan-052-dev`。审阅起止各核 `git status --short` 均为空（`.results/` 与 `.runtime/` 在 `tests/default-editor/052/.gitignore`，不入库）。

| 仓 | 角色 | 分支 | 基点 | 受审 HEAD | 状态 |
| --- | --- | --- | --- | --- | --- |
| `auto-jade` | 受审主仓 | `plan-052-dev` | `d5b96a8` | **`38511c8`** | 干净 |
| `auto-down` | 协同改动仓 | `plan-052-dev` | `3e3cfd2` | **`839031d`** | 干净 |
| `auto-ui` | 协同改动仓 | `plan-052-dev` | `2e7ba2de` | **`73589365`** | 干净 |
| `auto-lang` | 只读依赖仓 | detached | — | `1f185ec173` | 干净，零改动 |

- 制备物新鲜度核对：
  - `auto-ui-runtime` 测试二进制命中零重编预编译产物（`auto_ui_runtime-1faaabb0954e3177`）；
  - `auto-down/autodown/packages/engine/dist/editor.js`（14:31:11）晚于 `EngineEditor.vue`（14:30:59）与 `lossless-rich-patch.ts`（14:29:27）；
  - `gen/front/vue/src/{App.vue,lib/editorBridge.ts,stores/useEditorStore.ts}`（14:39:01）晚于 `src/front/{app.at,editor_store.at}`（14:35:17），且全部包含 PLAN-052 生成绑定与桥接特征（§5 核对）。
- 语义基线：PLAN-052 r2（`docs/plans/052-lossless-rich-edits.md`）§5 设计与规范增量、§6 测试设计、§7 验收标准。
- legacy `specs.json`：三仓变更清单全检无 `specs.json` 写入。

## 3. 验收 → 证据映射

### 3.1 AC-01（work，V-01）两端 13/13 标题局部编辑保真，最小支持集可用，其他字节零差异 — **通过**
- **TS 引擎（`auto-down`）**：
  - `lossless-rich-patch.ts` 直接基于 PLAN-042 `parseSourceMap` / `applySourcePatches` / `invertPatches` / `unitOffsetOfByte` 切分普通单行 ATX 标题与普通段落纯文本区间（空文档开放 `[0, 0)` 占位槽），跳过 BOM、YAML/属性行/未知扩展、围栏/行内/缩进代码、双链、链接、图片、转义及其他块类型；后置不变量校验 `verifyPostPatchInvariants` 保证块序、受保护段类型与目标零漂移且 `invertPatches` 逐字节还原。
  - `EngineEditor.vue` 在 `props.losslessMode` 下完全绕开整文重序列化（`engine.onChange`、`emitUpdate()`、`watch(modelValue/content)` 均早退），隐藏内置 Save 按钮（`v-if="!props.losslessMode && props.showActions !== false"`），仅发射版本化 `@rich-patch` 与 `@rich-fallback`。
- **原生 Rust 内核（`auto-ui`）**：
  - `autodown_editor/lossless.rs`（`LosslessRichSession`）与 `autodown_editor/core.rs`（`enable_lossless_mode` / `apply_lossless_span_edit` / `lossless_ime_commit` / `lossless_undo` / `lossless_redo`）实现同构原文切片补丁；`AutodownEditorCore::emit_document` 在 `lossless_mode == true` 时停用全量骨架重建，直接返回 `sess.source()` 精确原文。
- **实测证据**：
  - `052-v01-engine-lossless`（147/147，131 ms）与 Vitest `lossless-rich-patch.test.ts`（5/5）：13/13 非空样例首标题插 `X` 逐字节等于独立 `insertXAt` 预期且 `invertPatches` 精确还原、空页插入与撤回、两份 README（`README.md`、`README.cn.md`）保真、`写作示例.ad` `返回 ` 局部插入保留 `[[欢迎]]` 及全部非编辑字节。
  - `052-v01-native-lossless`（8/8，755 ms）与直跑 `cargo test -p auto-ui-runtime --features autodown --lib -- plan052_`（3/3，0.74 s）：原生 `LosslessRichSession` 与 `AutodownEditorCore` 在同一 13/13 非空样例、空页、两份 README、`写作示例.ad` `[[欢迎]]`、CJK IME 预编辑/取消/提交、删除/替换、撤销/重做及 `emit_document()` 上逐字节通过。

### 3.2 AC-02（work，V-02）单一历史与保存入口成立，切换不触发重序列化 — **通过**
- **默认模式与三模式切换**：`editor_store.at` 默认 `editor_mode = "source"`（`src_show = true`, `rich_mode = false`, `preview = false`）；`app.at` 提供三模式分段切换条（`源码` | `富文本 (受限保真)` | `只读预览 (Ctrl+E)`），`SrcMode` 仅切视图态，不改写 `active_body` / `original_body` / `dirty` / `active_rev`，零重序列化；`gen/front/vue/src/App.vue:4646` 确认 `<AutoDownEditor>` 无 `@update`/`v-model`/`@save` 整文绑定且 `CodeEditor` 以 `v-show` 保持挂载以维持 CM6 历史栈。
- **单一撤销历史与单一保存门**：`useEditorStore.ts`（经 `scripts/regen-vue.mjs` 补件 4 接线）在每次通过校验的 `RichPatch` 后调用 `__autoJadeRichBridge.applyPatch`（`auto-ui-tools/src/vue.rs` `codeEditorApplyRichPatch`），以 `isolateHistory.of('full')` 单步事务同步进入 CodeMirror 历史栈（配合 `SourceText.apply` 保留原始行尾，`rawUnitToCmOffset` 处理 CRLF 偏移）；富文本内 `Ctrl+Z`/`Ctrl+Y` 经 `@rich-undo`/`@rich-redo` 路由至 `store.ActUndo`/`ActRedo` → `code_editor_undo`/`redo`，撤回原文时 `body == original_body` 清除 `dirty` 并结算草稿；`Ctrl+S` 走 PLAN-044 `write_source_versioned`。
- **实测证据**：
  - `052-v02-vue-rich-edit`（30/30，2105 ms）：默认 `source` 模式、`写作示例.ad` 切入富文本零重序列化/零 dirty/隐藏引擎 Save 钮、标题插 `X`、段落 CDP IME 预编辑零写+提交 `请` 保留 `[[欢迎]]` 与 YAML、删除/替换、三模式往返（Rich → Source → Preview → Rich）零重序列化、`Ctrl+Z` 撤回原文清除 `dirty`、`Ctrl+Y` 重做、`Ctrl+S` 经 PLAN-044 落盘与重载验证字节一致。

### 3.3 AC-03（work，V-03）未获支持的操作可见降级，旧事件无法污染当前页 — **通过**
- **五重补丁门与受保护降级**：
  - `editor_store.at::RichPatch` 校验活动页/富文本态/非只读、`uid`/`key`/`rev` 一致、`base_ver` 非空与区间合法、`prev_body.substr(unit_start, unit_end - unit_start) == expected_before`，任一不符立即拒绝并计入 `rich_stale_dropped`，零正文变更、零写请求。
  - `editor_store.at::RichFallback` 仅接收匹配当前 `uid`/`key`/`rev` 且处于 `rich_mode` 的回退事件（跨页/过期直接丢弃并计数），展示琥珀色安全回退横幅（原因、原文行号、UTF-8 字节区间、`待输入内容` 预览、`切回源码并定位`、`取消`）。
  - `RichFallbackDismiss` 仅关横幅零写；`RichFallbackGoSource` 切回源码并经 `codeEditorRevealByteRange` 精确定位选区，有 `pending_text` 时进入 `confirm_source` 确认条（绝不静默应用或静默丢弃）；`RichFallbackApplyOnce` 校验状态后清空挂起字段再调 `codeEditorInsertAtByteRange` 仅应用一次，重入调用被拒绝并计数。
- **实测证据**：
  - `052-v03-vue-fallback-guards`（38/38，1411 ms）：对 `[[双链与反链]]`、围栏代码、YAML 键入触发精准原因与行号且原文不变/零写请求；`取消` 零写；`Enter` 破坏语法边界与跨块选区拒绝；5 条过期 `rev`/错 `uid`/错切片/越界/他页回退事件全部被拒且 `rich_stale_dropped` 增 5、不覆盖当前横幅；`切回源码并定位` 不静默应用，`确认应用到源码` 精确替换一次，二次调用被拒，未保存前磁盘文件零改动。
  - `052-v01-engine-lossless` 与 `052-v01-native-lossless`：两端全部覆盖 BOM、YAML、`wiki_link`、`code`、`md_image`、`escape`、`unknown`、跨块、断开多字节 UTF-8、过期版本与语法边界拒绝。

### 3.4 AC-04（review）独立核验 — **本文**
- AC-01..AC-03 已独立复核（三仓 diff 全审 + 全部定向单测与选择器本会话实跑 + 自设 66 项边界探针）；无阻断缺陷。

## 4. 实测记录（本会话亲跑，2026-12-25）

### 4.1 独立单测直跑

| 命令 | 结果 | 耗时 | 备注 |
| --- | --- | --- | --- |
| `CARGO_TARGET_DIR=.../target cargo test --manifest-path .../auto-ui/Cargo.toml -p auto-ui-runtime --features autodown --lib -- plan052_` | **3/3 passed** | 0.74 s（cargo 0.29 s） | 零重编，命中预编译测试二进制 |
| `pnpm test -- --run src/editor/engine/__tests__/lossless-rich-patch.test.ts`（`auto-down`） | **5/5 passed** | 411 ms | 覆盖 13 标题、`写作示例.ad`、双 README、受保护拒绝与 emoji 字节 diff |

### 4.2 选择器实跑（`editor-check.mjs --plan 052`）

命令：`PATH="/usr/lib/chatgpt/resources:$PATH" CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-052/target AUTO_JADE_052_PORT=9527 AUTO_JADE_052_FRONT_PORT=5281 node scripts/editor-check.mjs --plan 052`（Node `v24.24.0`）→ **4/4 PASS（223/223 断言）**。

| 用例 | 断言（实测 / 期望下限） | 本体 wallMs（本次 / work 回执） | prepMs | ≤10s |
| --- | --- | --- | --- | --- |
| `052-v01-native-lossless` | 8/8（≥8） | 755 / 730 | — | 是 |
| `052-v01-engine-lossless` | 147/147（≥140） | 131 / 125 | — | 是 |
| `052-v02-vue-rich-edit` | 30/30（≥28） | 2105 / 2111 | 269 | 是 |
| `052-v03-vue-fallback-guards` | 38/38（≥32） | 1411 / 1450 | 244 | 是 |

- 全部 4 案实测断言数与 work 回执逐案完全一致（8+147+30+38 = 223），每案本体耗时均远低于 10 s 上限；无隐式编译；收尾端口 `9527`/`5281` 空闲。

## 5. 独立边界探针（本审自设，不在已提交用例内）

通过内联 Node ESM 探针直连 `@autodown/engine/dist/{editor,parser}.js` 并检查 `gen/front/vue/src/App.vue` 生成产物，**66/66 断言通过**：

| 组 | 探针覆盖场景（已提交用例未显式覆盖的边界） | 结果 |
| --- | --- | --- |
| P1 | BOM + CRLF + 4 字节星体区 emoji（代理对 `😀`/`🚀`）+ ATX 闭合 `###` + 混合行内保护段（`[[双链]]`/`![图]`/`` `代码` ``/`\*转义\*`）：验证 6 个可编辑区间精准切分、`unitStart`/`unitEnd` UTF-16 代理对映射、`invertPatches` 逐字节还原、切进 4 字节 emoji 内部报 `cut_codepoint` | 全部通过 |
| P2 | 21 类语法边界守卫全矩阵（`# `、`> `、`- `、`1. `、```` ``` ````、`~~~`、4 空格、`\t`、`| `、`$Ext(x)`、`:::note`、`[[a]]`、`[a](b)`、`![a](b)`、`\*`、`\n`、`---`、清空整段触发 `structure_changed`、追加 ` ^anc`、标题首插 `#`、标题尾插 ` ^h2`）逐一验证 `ok=false`、原因精确、原文零变、`pendingText` 完整保留 | 全部通过 |
| P3 | 同段落内跨可编辑文本与保护双链的选区（`前 [[链接]]`）精确报 `cross_node` 且原文零变 | 通过 |
| P4 | 0 字节空文档拒绝 `# Heading`（`syntax_boundary:heading_marker`），接受中文+emoji 插入并 `invertPatches` 还原回 0 字节 | 全部通过 |
| P5 | `diffSpanTextUtf8` 替换 4 字节 emoji（`你好😀世界` → `你好🚀世界`）精确输出 UTF-8 字节偏移 | 通过 |
| P6 | 生成产物 `gen/front/vue/src/App.vue` 核验 `<AutoDownEditor>` 含 `:lossless-mode="true"`、`:show-actions="false"`、`@rich-patch`/`@rich-fallback`，且零 `@update`/`v-model`/`@save` 整文回写绑定 | 全部通过 |

## 6. 发现

**无阻断发现。** 所有 AC 路径均可在真实生产入口和独立测试中复现并验证通过。

### 非阻断观察
- **O-1**（low · 既有尾部块锚 ` ^anchor` 行的保守拒绝）：`lossless-rich-patch.ts`（`headingEditableEnd`/段落 `effectiveEnd`）与 `lossless.rs` 均会剥离行尾既有 ` ^id` 锚点以保护之，但 `checkSyntaxBoundary` / `check_syntax_boundary` 直接用 `/[ \t]+\^[A-Za-z0-9_-]+[ \t]*$/` 检查整条 `nextLine`（含原本已存在的 ` ^id`），导致对已含尾部 ` ^anchor` 的标题或普通段落做任何富文本编辑时都会被安全拒绝（`syntax_boundary:anchor`，原文零变化并给出源码回退定位与 `pendingText`）。样例库与 README 夹具不含此类尾部锚点，且拒绝本身完全安全无损；后续若需放开含既有 ` ^anchor` 段落的富文本编辑，可在边界检查中仅拦截新引入或改动既有锚点的编辑。
- **O-2**（info · 死变量清理）：`auto-jade/scripts/regen-vue.mjs` 新增的补件 4 块内 `patchAnchor` 与 `patchAnchorAlt` 两个局部常量未被后续 `patchRe` 引用，不影响功能，后续顺手清理即可。

## 7. 剩余限制（与 work 回执及 SD-01/SD-02 一致，如实保留）

- 原生 AV 桌面窗体（Iced）的富文本交互壳尚未接入三模式分段切换条与物理 XTest 键入（本轮原生轨道覆盖 `auto-ui-runtime --features autodown` 内核单元测试 `LosslessRichSession` / `AutodownEditorCore` 13/13 语料、IME、撤销与受保护拒绝；Vue 轨道覆盖无头 Chromium 真实键入/CDP IME/模式切换/保存/回退全链）；不以内核单测外推原生桌面窗体交互。
- 列表、引用、表格、多行/Setext 标题及显式排版/结构变换在受限富文本模式下仍以只读保护块呈现并安全回退源码，按 PLAN-052 §5 范围留待后续计划演进。
- 未运行全量 gate、完整 UI 矩阵或历次计划累计回归（按 §6 留 PLAN-057 T-05 执行）。

## 8. 冻结文档增量与待办门

- **SD-01（`docs/specs/editor-host-capabilities.md` §1.9）**——逐项核验成立：默认源码模式与三模式切换条零重序列化、普通标题/段落纯文本与空文档开放范围、单一撤销历史与 PLAN-044 保存门、受保护语法与跨块/边界/过期拒绝语义、列表/引用/表格未开放边界以及原生 AV 桌面窗体未覆盖限制均与代码和实测完全一致。
- **SD-02（`docs/specs/editor-safety.md` §8）**——逐项核验成立：停用 `serialize(doc, true)` 与 `emit_document` 全文重建回写、`store.RichPatch` 五重校验门与 `rich_stale_dropped` 计数、`store.RichFallback` 琥珀色横幅/过期丢弃/取消零写/切回源码单次确认应用与防重入、跨模式单一撤销清 `dirty` 及 PLAN-044 保存门均与代码和实测完全一致。
- `supersedes_spec_components`（`docs/specs/editor-host-capabilities.md`、`docs/specs/editor-safety.md`）、`new_spec_components: []`、`touched_goals`（`docs/analysis/2026-12-22-default-editor-roadmap.md#plan-052`）与实际改动相符；未写 legacy `specs.json`。
- **merge（T-05）待办门**：
  1. 串行合入 `auto-down`（`839031d`）、`auto-ui`（`73589365`）、`auto-jade`（实现 `38511c8` + 本评审文档提交），确保归档版本与受审版本一致；
  2. 据实更新 `docs/ARCHITECTURE.md` 已支持范围与路线表 `docs/analysis/2026-12-22-default-editor-roadmap.md#plan-052` 本行，保留未验证原生桌面限制；
  3. 归档 PLAN-052 至 `docs/plans/archived/`、写关闭回执并清理工作树 `/home/zpm/autostack/.wt/jade-052/`。

## 9. 结论

受审实现（`auto-jade` `38511c8` + `auto-down` `839031d` + `auto-ui` `73589365`）满足 PLAN-052 r2 AC-01..AC-03：独立复跑 `auto-ui-runtime` `plan052_` 3/3、Vitest `lossless-rich-patch.test.ts` 5/5、`editor-check.mjs --plan 052` 4/4（223/223 断言，每案本体均 ≤10 s）及自设 66/66 边界探针全部通过；SD-01/SD-02 与交付行为一致，已知限制如实保留，无 legacy `specs.json` 写入。verdict = **pass**，计划置 `status: reviewed`、`current_step: 4`、勾选 T-04，移交 T-05（merge）。
