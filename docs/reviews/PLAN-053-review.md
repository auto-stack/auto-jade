# PLAN-053 独立终审（T-04 · AC-04）

- plan_id: PLAN-053 · plan_revision: 2 · feature_name: 增加文档大纲、锚点定位与阅读模式
- review_scope: **final**
- verdict: **pass**（AC-01..AC-03 由本审独立复跑的 Rust 单测、Engine Vitest、无头 4 案选择器与自设 151 项边界/实机探针共同实证；SD-01/SD-02 规范增量与实际交付行为一致；无阻断实现缺陷）
- 审阅日期：2026-12-25
- reviewed_commit（`auto-jade`）：**`c8d5b45`**（`c8d5b450ad3e9fcb73fd0ec6b4ef00f257ede48a`，父 = 基点 `9c8417d`）
- 协同仓候选提交：
  - `auto-ui`：**`dd659075`**（`dd6590752418c8f3bc3817328d42fc0278b20a84`，父 = 基点 `e65785be`）
  - `auto-down`：**`f925c82`**（`f925c82f339b3b53c94857dc77a87fffddb067e0`，父 = 基点 `9f69c39`）
  - `auto-lang`：**`32524f0e07`**（`32524f0e07be7b552a285c9b6c1a56a5166171e6`，只读零改动）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与实现/work 会话分离），仅对已提交树做只读复核；未修改任何实现或测试代码。本审写入仅两件：本评审文档 `docs/reviews/PLAN-053-review.md` 与 `docs/plans/053-outline-anchors-and-reading.md` 状态/§9 回执（documentation-only 单提交）。
- 本会话亲测（非复用）：
  - **三仓实现提交 diff 全量审读**：
    - `auto-down`（`9f69c39..f925c82`，5 文件）：`src/editor/engine/outline.ts`、`src/editor/engine/__tests__/outline.test.ts`、`src/editor/engine/index.ts`、`src/editor/index.ts`、`src/render/MarkdownRender.vue`。
    - `auto-ui`（`e65785be..dd659075`，2 文件）：`crates/auto-ui-runtime/src/ui/autodown_editor/core.rs`、`crates/auto-ui-tools/src/vue.rs`。
    - `auto-jade`（`9c8417d..c8d5b45`，18 文件）：`src/front/{outline_panel.at,app.at,editor_store.at,status_bar.at}`、`scripts/regen-vue.mjs`、`.gitignore`、`docs/specs/{wiki-link-navigation.md,editor-host-capabilities.md}`、`tests/default-editor/053/` 清单、夹具库与全部 4 案。
  - **Engine Vitest 实跑**：`pnpm --dir .../auto-down/autodown --filter @autodown/engine exec vitest run src/editor/engine/__tests__/outline.test.ts` → **4/4 passed**（6 ms，总 273 ms）。
  - **Rust 运行时单测实跑**：`CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-053/target cargo test --manifest-path .../auto-ui/Cargo.toml -p auto-ui-runtime --features autodown --lib -- plan053_ view_fence_instance_readonly_and_colored slash_no_trigger_view_instance_or_streaming` → **5/5 passed**（cargo 0.29s，测试 0.62s，零重编）。
  - **无头选择器实跑**：`PATH="/usr/lib/chatgpt/resources:$PATH" CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-053/target AUTO_JADE_053_PORT=9537 AUTO_JADE_053_FRONT_PORT=5381 node scripts/editor-check.mjs --plan 053` → **4/4 PASS，123/123 断言**，每案本体 `wallMs <= 3069 ms`（远低于 10 s 上限；逐案耗时见 §4）。
  - **自设独立边界与实机 E2E 探针实跑（§5）**：直连 `@autodown/engine/dist/editor.js`（P1）、无头 Chromium 驱动 `.wt/jade-053/auto-jade` 真实应用（P2）及 `gen/front/vue` 产物一致性检查（P3），**151/151 项通过**（P1+P3 125/125，P2 26/26）。
- 复用证据（如实标注）：制备物（Rust 测试二进制、`@autodown/engine` `dist/`、`gen/front/vue`、生成 Rust 后端）为 work 预生成，本审按 mtime 与零重编结果核对新鲜度（§2），未重建；work 回执数字与 §4 互证一致。
- 未运行：原生 AV 桌面窗口真机交互（`--desktop-only`，受无头环境所限；work 回执与规范已如实保留为已知限制）；全量 `scripts/gate.mjs`、完整 UI 矩阵及历次计划累计回归（§6 禁止，留 PLAN-057 T-05）。
- 机器占用：开跑前 `/proc/loadavg` `0.79 / 2.07 / 3.68`，端口 `9537`/`5381` 空闲；收尾复核端口释放、无残留 Vite/后端进程。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-053/`，各改动仓均在分支 `plan-053-dev`。审阅起止各核 `git status --porcelain` 均为空（`tests/default-editor/053/.results/` 与 `.runtime/` 已入 `.gitignore`，不入库）。

| 仓 | 角色 | 分支 | 基点 | 受审 HEAD | 状态 |
| --- | --- | --- | --- | --- | --- |
| `auto-jade` | 受审主仓 | `plan-053-dev` | `9c8417d` | **`c8d5b45`** | 干净 |
| `auto-ui` | 协同改动仓 | `plan-053-dev` | `e65785be` | **`dd659075`** | 干净 |
| `auto-down` | 协同改动仓 | `plan-053-dev` | `9f69c39` | **`f925c82`** | 干净 |
| `auto-lang` | 只读依赖仓 | detached | — | `32524f0e07` | 干净，零改动 |

- 制备物新鲜度核对：
  - `auto-ui-runtime` 测试二进制与 `cargo test` 零重编产物一致（`auto_ui_runtime-dbe7800e8ed76406`，Finished in 0.29s）；
  - `auto-down/autodown/packages/engine/dist/editor.js`（15:04:52）晚于 `outline.ts`（15:03:56）与 `MarkdownRender.vue`（15:04:22）；
  - `gen/front/vue/src/{App.vue,stores/useEditorStore.ts,lib/editorBridge.ts,vm-natives.ts}`（15:22:11）均晚于 `src/front/{app.at,editor_store.at,outline_panel.at}`（15:21:40 / 15:09:50 / 15:08:38），且产物内容含 PLAN-053 全部生成特征（§5 探针 P3 核对）。
- 语义基线：PLAN-053 r2（`docs/plans/053-outline-anchors-and-reading.md`）§5 详细设计与规范增量、§6 测试设计、§7 验收标准及设计图 `attachments/designs/053-outline-and-reading-mode.jpg`。
- legacy `specs.json`：全树检索不存在，未写入。

## 3. 验收 → 证据映射

### 3.1 AC-01（work，V-01）大纲与当前缓冲一致，重复标题能分别定位 — **通过**
- **双格式修订绑定解析与结构保真**：
  - `auto-down` `outline.ts` 的 `extractDocumentOutline(source, format, revision)` 覆盖 `.md` 与 `.ad`，复用 PLAN-042 `parseSourceMap` 排除区并叠加围栏代码（`` ``` `` / `~~~` / 4 字符嵌套围栏）、4 空格/Tab 缩进代码、YAML frontmatter 与 `$$` 数学块防线；保留跳级层级（如 `H1→H3`、`H1→H4→H6` 不伪造中间级），保留重复标题并标 `duplicateIndex`/`duplicateTotal`/`line`/`parentTitle`，剥离显式尾锚（`{#id}`/`^anchor`）仅用于展示标签，绝不改写原文。
  - `auto-jade` `outline_panel.at` + `app.at`（`outline_rows_build`/`OutlineRefresh`/`OutlineApply`/`OutlineFoldToggle`/`OutlineJump`）：右栏渲染 `OUTLINE` 面板与折叠分组，重复标题按设计图格式化为 `标题 (第 N 行)`；`OutlineApply` 严格校验 `doc_key == .store.active_key` 且 `rev >= .outline_rev`，错页或旧修订迟到解析递增 `outline_stale_dropped` 并丢弃，解析失败仅关闭大纲面板而不破坏编辑缓冲。
  - 双向可视定位：点击大纲项在源码态调用 `code_editor_reveal_range`，在阅读态调用 `code_editor_reveal_read_anchor` 匹配 `MarkdownRender.vue` 注入的 `data-outline-id`/`data-heading-line`/`data-anchor`/`data-source-start`，同名标题各自精准滚动至对应行并同步高亮当前节。
- **实测证据**：
  - `auto-down` `outline.test.ts`（4/4，6 ms）与 `053-v01-native-engine-outline`（45/45，1229 ms）；
  - `053-v01-vue-outline`（22/22，1209 ms）：验证 7 个真实标题提取、跳级保留、围栏/缩进伪标题排除、2 处 `示例 (第 N 行)` 分别点击滚动至各自不同行并高亮、折叠/展开分组、实时脏编辑同步更新大纲、错页与旧修订迟到解析均被丢弃无回滚；
  - 本审 P1/P2 探针补充验证：`.md` 文档大纲、阅读态点击第 2 个同名 `示例` 精准滚至对应 `data-heading-line`、以及大纲解析错误安全收起面板且编辑缓冲零损伤。

### 3.2 AC-02（work，V-02）开页和定位分列反馈，迟到请求不干扰新页面 — **通过**
- **解析优先级、脏目标优先、消歧与取消**：
  - `resolveAnchorTargets` 严格遵循：① 显式锚点（`{#id}` / `^anchor` 及块级 `^anchor`）优先于同名标题文本；② 唯一可读标题（含精确归一与 slug 归一）；③ 多候选返回 `ambiguous` 附行号与父标题上下文（不静默选首项）；④ 零命中返回 `missing`。
  - `app.at` 的 `OpenWikiLink` / `OpenDocLink` 在跨文件跳转前通过 `tab_is_open(.store.tabs, tp)` 检查目标页是否已在内存打开：已打开则零读盘直切（`NavCommit` 命中已开标签不覆盖 `.tabs[found].body`），直接对实时内存脏缓冲解析锚点；文档内 `[[#anchor]]` 与 `#anchor` 零后端请求、保持阅读态滚动定位。
  - 同名锚点弹出 `.anchor-amb-popover`（对齐设计图 `发现 N 个同名锚点「…」，请选择跳转目标` 及 `标题 — 第 N 行 (父标题)`），点击候选项前校核 `(active_uid, sel_gen, active_rev)`，过期拒绝；取消按钮零跳转零写。
  - 缺失锚点诚实回报 `nav_anchor_status = "missing"` 与「已打开页面，锚点「…」不存在，未定位」/「锚点「…」不存在，未定位」，绝不伪报已定位。
  - 切换标签页（`TabActivate`）立即递增 `sel_gen` 并调用 `code_editor_cancel_anchor_reveal()` 取消在途重试，`AnchorRevealDone` 复核 `(uid == active_uid && gen == sel_gen)` 丢弃迟到回执。
- **实测证据**：
  - `053-v02-vue-anchors`（29/29，3069 ms）：验证 `[[Target#dirty-anchor]]` 与 `./TargetMd.md#md-dirty` 跳入未保存脏页且磁盘字节零改写、`[[Target#示例]]` 消歧选第 2 项精准滚至对应行、`[[Target#不存在的锚点]]` 诚实开页+报缺失、同页 `#内部目标` 保持阅读态滚动、以及切页取消延迟定位零串扰；
  - 本审 P2 探针补充验证：同文档双链 `[[#self-exp]]`、同文档块级锚点 `[[#^blk-ad-1]]`、消歧取消零滚动、点击标签栏即时关浮层，以及 `Ctrl+D` 切页后旧消歧候选被票据拦截为 `stale`（零跨页跳转）。

### 3.3 AC-03（work，V-03）阅读零写，返回继续原位置写作 — **通过**
- **只读阅读模式零写防线与精确编辑位置恢复**：
  - 原生内核 `auto-ui-runtime/src/ui/autodown_editor/core.rs`：`set_read_only`/`is_read_only` 与 `handle_readonly_input` 在 `view_fence_*` 及显式阅读模式放行指针拖选、Shift 方向扩选、`Ctrl+A`、`Ctrl+C` 复制及链接点击，严格阻断输入字符/Enter/Backspace/Delete/`Ctrl+V`/`Ctrl+X`/`Ctrl+Z`/`Ctrl+Y` 与 IME 组合/提交，零正文修改与零修订变化。
  - Vue 轨 `app.at` + `editor_store.at` + `regen-vue.mjs`（`vm-natives.ts`）+ `vue.rs`（`editorBridge.ts`）：`editor_mode = "read"`（`Ctrl+Shift+E` 或顶栏按钮）显示绿徽标「● 只读阅读模式（可选择复制，禁止改写）」、面包屑与「← 返回编辑 (恢复原光标)」按钮，实时订阅 `.editor_source`（含未保存脏编辑）；允许选择、`Ctrl+C` 复制、`Ctrl+A` 全选、链接与大纲导航；捕获阶段与 store 门双层拦截键入/Backspace/Delete/Enter/`Ctrl+V`/`Ctrl+X`/`Ctrl+Z`/`Ctrl+Y`/`Ctrl+S`/`Ctrl+Shift+S`/`paste`/`cut`/`beforeinput` 及查找替换，零缓冲改写、零修订递增、零落盘写入。
  - 进入阅读前经 `code_editor_view_snapshot` 保存 `(anchor, head, scrollTop, firstVisibleLine)`；返回源码态经 `code_editor_view_restore`（含 `v-show` 显示后最多 6 帧 rAF 重试）精确恢复反向选区方向（`anchor > head`）、光标与滚动视口，且零文本/脏标/修订扰动。
- **实测证据**：
  - `auto-ui-runtime` Rust 单测 5/5（`plan053_readonly_view_allows_selection_and_copy`、`plan053_readonly_view_blocks_all_mutations_and_ime`、`plan053_readonly_mode_cross_block_drag_and_ctrl_a_copy` + 原有 2 项 `view_fence`/`slash` 回归）；
  - `053-v03-vue-reading-mode`（27/27，1412 ms）：在带未保存脏编辑+反向跨屏选区+滚动的长文上验证进入阅读态渲染脏内容、选择并 `Ctrl+C` 复制、全套编辑/保存键零写零修订并计 `edits_refused`/`writes_refused`、点击返回按钮精确恢复反向选区与视口；
  - 本审 P2 探针补充验证：`Ctrl+Shift+E` 快捷键往返进出阅读模式、阅读态 `Enter`/`Ctrl+Z`/`Ctrl+Y`/`Ctrl+Shift+S`/`DocReplaceOne`/`DocReplaceAll`/`paste`/`cut`/`beforeinput` 全部零写零改、快捷键退出同样精确恢复反向选区与视口。

### 3.4 AC-04（review）独立核验 — **本文**
- AC-01..AC-03 已完成三仓全量 diff 审读、独立实跑全部定向测试及自设 151 项边界/实机探针，无阻断缺陷。

## 4. 实测记录（本会话亲跑，2026-12-25）

### 4.1 独立直跑单测

| 命令 | 结果 | 耗时 | 备注 |
| --- | --- | --- | --- |
| `pnpm --filter @autodown/engine exec vitest run src/editor/engine/__tests__/outline.test.ts` | **4/4 passed** | 6 ms（总 273 ms） | 跳级、伪标题过滤、重复标题、显式锚点优先、CRLF/BOM/CJK/emoji |
| `CARGO_TARGET_DIR=.../target cargo test -p auto-ui-runtime --features autodown --lib -- plan053_ view_fence_instance_readonly_and_colored slash_no_trigger_view_instance_or_streaming` | **5/5 passed** | 0.62s（cargo 0.29s） | 零重编，命中预编译测试二进制 |

### 4.2 选择器实跑（`editor-check.mjs --plan 053`）

命令：`PATH="/usr/lib/chatgpt/resources:$PATH" CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-053/target AUTO_JADE_053_PORT=9537 AUTO_JADE_053_FRONT_PORT=5381 node scripts/editor-check.mjs --plan 053`（Node `v24.24.0`）→ **4/4 PASS（123/123 断言）**，总墙钟 13.62 s。

| 用例 | 断言（实测 / 期望下限） | 本体 wallMs（本次 / work 回执） | prepMs | ≤10s |
| --- | --- | --- | --- | --- |
| `053-v01-native-engine-outline` | 45/45（≥28） | 1229 / 1211 | — | 是 |
| `053-v01-vue-outline` | 22/22（≥18） | 1209 / 1175 | 259 | 是 |
| `053-v02-vue-anchors` | 29/29（≥22） | 3069 / 3045 | 274 | 是 |
| `053-v03-vue-reading-mode` | 27/27（≥20） | 1412 / 1393 | 260 | 是 |

- 全部 4 案实测断言数与 work 回执逐案一致（45+22+29+27 = 123），每案本体均远低于 10 s 上限；无隐式编译；收尾端口 `9537`/`5381` 已释放。

## 5. 独立边界与实机探针（本审自设，不在已提交用例内）

| 组 | 探针覆盖场景（已提交用例未显式覆盖的边界） | 结果 |
| --- | --- | --- |
| P1 | `@autodown/engine/dist/editor.js`（`.md` 与 `.ad` 双格式对称）：UTF-8 BOM + CRLF + ZWJ 复合 emoji `👨‍👩‍👧‍👦` + 跳级链 `H1→H4→H6→H2→H5` + 嵌套 4 反引号/4 波浪线围栏 + 文件尾未闭合围栏 + 7 井号/无空格非标题 + 闭合井号与转义 `\#` + 中文块级 `^blk-中文_1` + 逐项 UTF-8 字节/UTF-16 切片完全一致；锚点解析覆盖显式 `{#jump-4}`/`^sec-two`/块锚 `#^blk-中文_1`、slug `#architecture-plan`、大小写不敏感重复标题、URL 百分号编码中文重复标题、重复显式锚点、标题与块同名碰撞及空串/`#`/纯空白查询 | **114/114 通过** |
| P2 | 无头 Chromium 驱动 `.wt/jade-053/auto-jade` 真实应用：`.md` 文档大纲（H1→H4 跳级、围栏伪标题过滤、双 `示例` 行号区分）；`Ctrl+Shift+E` 快捷键进入阅读态并在阅读态点击大纲第 2 处 `示例` 滚至精确 `data-heading-line`；阅读态增测 `Enter`/`Ctrl+Z`/`Ctrl+Y`/`Ctrl+Shift+S`/`DocReplaceOne`/`DocReplaceAll`/`paste`/`cut`/`beforeinput` 全部零写零修订；`Ctrl+Shift+E` 快捷键返回源码精确恢复反向选区与视口；同文档双链 `[[#self-exp]]` 与块级 `[[#^blk-ad-1]]` 阅读态定位；消歧浮层「取消」零滚动、标签栏点击自动关闭浮层、`Ctrl+D` 切页后旧消歧候选被票据拒绝为 `stale`（零跨页跳转）；大纲解析错误降级关闭面板且编辑缓冲零损伤 | **26/26 通过** |
| P3 | `gen/front/vue/src` 产物一致性：`lib/natives.ts` 绑定 7 个已用 PLAN-053 B 层原语、`vm-natives.ts` 注入 `@autodown/engine` 大纲引擎与 `read_mode` DOM 守卫、`lib/editorBridge.ts` 含阅读定位/调度/取消函数、`App.vue` 含 `OutlinePanel`/消歧浮层/阅读滚动容器与 `(active_key, active_rev)` watcher、`useEditorStore.ts` 含 `read_mode`/`refused-readonly`/`AnchorRevealDone`、`components/OutlinePanel.vue` 正常生成 | **11/11 通过** |

总计：**151/151 项自设独立探针全部通过**。

## 6. 发现

**无阻断发现。** 所有 AC 路径均可在真实生产入口和独立测试中复现并验证通过。

### 非阻断观察
- **O-1**（low · `Ctrl+D` (`App.ActSwitchTab`) 切页时未主动关闭消歧浮层，但安全票据兜底有效）：通过标签栏（`OpenLink`）、文件树（`OpenFile`）与 `App.TabActivate` 切页均会立即置 `.anc_amb_open = false`，而 `App.ActSwitchTab` 直调 `store.ActSwitchTab()` 未同步清空 `.anc_amb_open`；即便如此，`TabActivate` 已递增 `sel_gen` 并取消在途定位，用户点击残留候选项时 `AnchorAmbPick` 会立即按 `(active_uid, sel_gen, active_rev)` 拒绝为 `stale` 并关闭浮层，零跨页跳转或写入（已由 P2 探针实证）。建议后续在 `App.ActSwitchTab` 顺手清 `.anc_amb_open = false; .anc_amb_rows = []`。
- **O-2**（low · 上游 PLAN-042 `parseSourceMap` 对 YAML `...` 结尾与含反引号 info-string 的词法边界）：`outline.ts` 复用 `parseSourceMap` 排除区间作为纵深防线；若文档顶部 YAML frontmatter 使用 `...`（非 `---`）收尾且后文含 `---` 分隔线，或行首出现 ```` ```not`afence ````，上游 `parseSourceMap` 会将其纳入排除区间而跳过后续标题。标准 `---` frontmatter 及常规/嵌套围栏均 100% 准确；属 PLAN-042 `source_map.at` 既有边界，非 PLAN-053 引入回归。
- **O-3**（low · 原生 AV 桌面主机尚未接入 8 个 PLAN-053 `code_editor_*` B 层原语名称）：原生 `autodown_editor/core.rs` 已完成只读选择/复制/全写阻断并通过 `plan053_*` 3 项单元测试，Vue 轨由 `auto-ui-tools/src/vue.rs` B 层全量绑定；与本轮「原生 AV 桌面实机（`--desktop-only`）未运行」的如实声明一致，待后续真机 AV 桌面接线时补齐宿主原语路由。

## 7. 剩余限制（与 work 回执及 SD-01/SD-02 一致，如实保留）

- 未运行原生 AV 桌面窗口实机视口滚动与真机键盘交互（`--desktop-only`）；本轮在无头环境验证了原生 `autodown_editor` 单元测试（5 项，含 `plan053_*` 3 项）、`@autodown/engine` Vitest/dist 及无头 Chromium 全流程（V-01/V-02/V-03 + 26 项自设实机探针），不以无头证据外推原生桌面窗体渲染。
- 未运行全量 `scripts/gate.mjs`、完整 UI 矩阵或历次计划累计回归（按 §6 留 PLAN-057 T-05 执行）。

## 8. 冻结文档增量与待办门

- **SD-01（`docs/specs/wiki-link-navigation.md` §7）**——逐项核验成立：显式锚点优先→唯一可读标题（含 slug）→同名消歧→缺失反馈、脏目标内存优先不覆盘、源码/阅读态真实滚动与 `nav_anchor_status = "revealed"`、同名消歧浮层及过期票据守卫、缺失锚点诚实非定位文案、切页取消迟到定位，均与代码和实测一致。
- **SD-02（`docs/specs/editor-host-capabilities.md` §1.11）**——逐项核验成立：修订绑定大纲树与旧解析丢弃、大纲双向定位、只读阅读模式零写守卫（含原生 `AutodownEditorCore::handle_readonly_input` 与 Vue 双层拦截）、返回编辑精确恢复反向选区与视口、及原生桌面真机未覆盖限制，均与代码和实测一致。
- `supersedes_spec_components`（`docs/specs/wiki-link-navigation.md`、`docs/specs/editor-host-capabilities.md`）、`new_spec_components: []`、`touched_goals`（`docs/analysis/2026-12-22-default-editor-roadmap.md#plan-053`）与实际改动相符；未写 legacy `specs.json`。
- **merge（T-05）待办门**：
  1. 串行合入 `auto-down`（`f925c82`）、`auto-ui`（`dd659075`）、`auto-jade`（实现 `c8d5b45` + 本评审文档提交），确保归档版本与受审版本一致；
  2. 据实更新 `docs/ARCHITECTURE.md` 已支持范围与路线表 `docs/analysis/2026-12-22-default-editor-roadmap.md#plan-053` 本行，保留未验证桌面限制；
  3. 归档 PLAN-053 至 `docs/plans/archived/`、写关闭回执并清理工作树 `/home/zpm/autostack/.wt/jade-053/`。

## 9. 结论

受审实现（`auto-jade` `c8d5b45` + `auto-ui` `dd659075` + `auto-down` `f925c82`）满足 PLAN-053 r2 AC-01..AC-03：独立复跑 `auto-ui-runtime` `plan053_`+回归 5/5、`@autodown/engine` Vitest 4/4、`editor-check.mjs --plan 053` 4/4（123/123 断言，每案本体均 ≤10 s）及自设 151/151 边界与实机探针全部通过；SD-01/SD-02 与交付行为一致，已知限制如实保留，无 legacy `specs.json` 写入。verdict = **pass**，计划置 `status: reviewed`、`current_step: 4`、勾选 T-04，移交 T-05（merge）。
