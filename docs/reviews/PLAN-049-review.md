# PLAN-049 独立终审（T-04 · AC-04）

- plan_id: PLAN-049 · plan_revision: 2 · feature_name: 增加文内查找替换和标签视图恢复
- review_scope: **final**
- verdict: **pass**（AC-01..AC-03 由本审独立复跑的 Rust 单测、Engine Vitest、无头 5 案选择器与自设边界探针共同实证；SD-01/SD-02 规范增量与实际交付行为一致；无阻断实现缺陷）
- 审阅日期：2026-12-25
- reviewed_commit（`auto-jade`）：**`94c85fa`**（`94c85facc2f56b21b1b4cabe18fcee559ed12eeb`，父 = 基点 `d5b96a8`）
- 协同仓候选提交：
  - `auto-ui`：**`1a6ca777`**（`1a6ca77724411043ae21f2409e0cf8eb71cad75c`，父 = 基点 `2e7ba2de`）
  - `auto-down`：**`12118aa`**（`12118aa95b756ba08cec8ba1d2bf25159f64683d`，父 = 基点 `3e3cfd2`）
  - `auto-lang`：**`1f185ec173`**（只读零改动）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与实现/work 会话分离），仅对已提交树做只读复核；未修改任何实现或测试代码。本审写入仅两件：本评审文档 `docs/reviews/PLAN-049-review.md` 与 `docs/plans/049-document-search-and-view-state.md` 状态/§9 回执（documentation-only 单提交）。
- 本会话亲测（非复用）：
  - **三仓实现提交 diff 全量审读**：
    - `auto-jade`（`d5b96a8..94c85fa`，17 文件）：`src/front/app.at`、`src/front/editor_store.at`、`scripts/regen-vue.mjs`、`docs/specs/editor-host-capabilities.md`、`docs/specs/editor-safety.md`、`tests/default-editor/049/` 清单、夹具库与全部 5 案。
    - `auto-ui`（`2e7ba2de..1a6ca777`，4 文件）：`crates/auto-ui-runtime/src/ui/code_editor/{core/mod.rs,mod.rs}`、`crates/auto-ui-runtime/src/ui/code_editor_provider.rs`、`crates/auto-ui-tools/src/vue.rs`。
    - `auto-down`（`3e3cfd2..12118aa`，4 文件）：`selection-map.ts`、`selection-map-source.test.ts` 与 `editor/engine/index.ts`、`editor/index.ts` 导出。
  - **Rust 运行时单测实跑**：`CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-049/target cargo test --manifest-path /home/zpm/autostack/.wt/jade-049/auto-ui/Cargo.toml -p auto-ui-runtime --lib -- plan049_` → **5/5 passed**（0.94s，cargo 0.31s，零重编）。
  - **Engine Vitest 实跑**：`pnpm --filter @autodown/engine exec vitest run src/editor/engine/__tests__/selection-map-source.test.ts` → **4/4 passed**（8 ms，总耗时 221 ms）。
  - **无头选择器实跑**：`PATH="/usr/lib/chatgpt/resources:$PATH" CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-049/target AUTO_JADE_049_PORT=9497 AUTO_JADE_049_FRONT_PORT=4981 node scripts/editor-check.mjs --plan 049` → **5/5 PASS，136/136 断言**，每案本体 `wallMs <= 3409 ms`（远低于 10 s 上限；逐案耗时见 §4）。
  - **自设独立边界探针实跑（§5）**：直连 `@autodown/engine/dist/editor.js`、`gen/front/vue/src/lib/sourceEol.ts` + `@codemirror/state` 及生成 `gen/front/vue` 产物校验，**102/102 项通过**。
- 复用证据（如实标注）：制备物（Rust 测试二进制、`@autodown/engine` `dist/`、`gen/front/vue`、生成 Rust 后端）为 work 预生成，本审按 mtime 与零重编结果核对新鲜度（§2），未重建；work 回执数字与 §4 互证一致。
- 未运行：原生 AV 桌面窗口实机交互（`--desktop-only`，受无头环境所限；work 回执与规范已如实保留为已知限制）；全量 gate、完整 UI 矩阵及历次计划累计回归（§6 禁止，留 PLAN-057 T-05）。
- 机器占用：开跑前 `/proc/loadavg` 4.42 / 6.07 / 6.47，端口 `9497`/`4981` 空闲；收尾复核端口释放、无残留 Vite/后端进程。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-049/`，各改动仓均在分支 `plan-049-dev`。审阅起止各核 `git status --porcelain` 均为空（`.results/` 与 `.runtime/` 在 `tests/default-editor/049/.gitignore`，不入库）。

| 仓 | 角色 | 分支 | 基点 | 受审 HEAD | 状态 |
| --- | --- | --- | --- | --- | --- |
| `auto-jade` | 受审主仓 | `plan-049-dev` | `d5b96a8` | **`94c85fa`** | 干净 |
| `auto-ui` | 协同改动仓 | `plan-049-dev` | `2e7ba2de` | **`1a6ca777`** | 干净 |
| `auto-down` | 协同改动仓 | `plan-049-dev` | `3e3cfd2` | **`12118aa`** | 干净 |
| `auto-lang` | 只读依赖仓 | detached | — | `1f185ec173` | 干净，零改动 |

- 制备物新鲜度核对：
  - `auto-ui-runtime` 测试二进制与 `cargo test` 零重编产物一致（`auto_ui_runtime-09b171816207c499`，Finished in 0.31s）；
  - `auto-down/autodown/packages/engine/dist/editor.js`（14:24:32）晚于 `selection-map.ts`（14:24:06）；
  - `gen/front/vue/src/{App.vue,components/CodeEditor.vue,lib/editorBridge.ts,stores/useEditorStore.ts}`（14:42:20）与 `lib/sourceEol.ts`（14:40:56）均晚于 `src/front/{app.at,editor_store.at}`（14:41:37 / 14:33:31；`sourceEol.ts` 仅依赖 `auto-ui-tools/src/vue.rs`），且产物内容含 PLAN-049 全部生成特征（§5 探针 P3 核对）。
- 语义基线：PLAN-049 r2（`docs/plans/049-document-search-and-view-state.md`）§5 详细设计与规范增量、§6 测试设计、§7 验收标准。
- legacy `specs.json`：全树检索不存在，未写入。

## 3. 验收 → 证据映射

### 3.1 AC-01（work，V-01）当前页查询与全库检索不串态，命中可见 — **通过**
- **独立文内查找条与键位隔离**：
  - `src/front/app.at` 在编辑区右上角新增独立停靠浮层 `.doc-find-bar`，声明 `edit.find`（`Ctrl+F`）与 `edit.replace`（`Ctrl+H`）动作及编辑菜单项；`scripts/regen-vue.mjs` 在 `vm-natives.ts` 捕获阶段拦截非 Shift 的 `Ctrl+F`/`Ctrl+H`（防止 CodeMirror 默认 `.cm-search` 劫持，同时放行 `Ctrl+Shift+F` 给工作区搜索），并绑定 `Escape` 关闭与浮层内 `Shift+Enter` 上一处。
  - `src/front/editor_store.at` 的 `DocFindOpen`/`DocFindQuery`/`DocFindRefresh`/`DocFindNext`/`DocFindPrev` 直接扫描当前内存未保存原文 `.active_body`，零 `/api/search_wiki` 调用，与工作区 `find_panel.at` 完全独立；`DocFindClose` 清除高亮（`code_editor_set_find_highlights(key, "[]", -1)`）并经 `code_editor_focus` 归还编辑器焦点。
- **真实视口滚至可见与高亮**：
  - `auto-ui-tools/src/vue.rs` 修复 `CodeEditor.vue` 高度与滚动容器（`.cm-editor { height: 100% }`、`.cm-scroller { overflow: auto; height: 100% }`、`min-h-0`），并接入 `findHighlightExtensions()`（`.cm-jade-find-match` / `.cm-jade-find-match-active`）与 `codeEditorRevealRange` 同步视口滚动和实际 `firstVisibleLine`/`scrollTop` 回报。
  - `auto-ui-runtime/src/ui/code_editor/core/mod.rs` 提供 `code_editor_reveal_range` / `code_editor_viewport_state`，仅在已挂载且未销毁/未过期时更新真实滚动并回报 `ViewportReport`；`code_editor_provider.rs::scroll_to` 不再恒返 `true`。
- **实测证据**：
  - `049-v01-native-selection-reveal`（12/12，922 ms）：验证 `plan049_reveal_range_reports_actual_viewport_and_rejects_unmounted`、`plan049_reveal_range_rejects_disposed_and_stale_revision`、`plan049_provider_scroll_to_rejects_unmounted_or_disposed`。
  - `049-v01-vue-find`（27/27，1859 ms）：在含未保存中文 + 大小写 + emoji + 跨屏（96 行）的文档上验证 `Ctrl+F` 开独立浮层（`.cm-search` 计数为 0、`find_open == false`）、搜索 `原文🚀` 命中 `1 / 4`、`↓`/`Enter`/`Shift+Enter` 跳转时真实 `.cm-scroller` 滚动并使 `.cm-jade-find-match-active` 落于可视框内、`Aa` 大小写切换（`1 / 4` → `1 / 2`）、`Ctrl+E` 只读预览保留查找且阻断替换、`Escape` 关闭清高亮并归还焦点、`Ctrl+Shift+F` 独立打开全库检索，全程零 `/api/search_wiki` 请求。

### 3.2 AC-02（work，V-02）批量替换只作用于确认过的当前版本 — **通过**
- **修订门、非重叠逆序与原子单步撤销**：
  - `auto-down` `selection-map.ts` 提供纯函数 `findLiteralMatchesInSource`、`computeSingleReplacePatch`、`computeNonOverlappingReplaceAllPatches`（绑定 `expectedRevision === currentRevision`，空查询/过期修订/零命中/越界/切片失配均零写；逆序非重叠补丁不二次扫描新串）。
  - `auto-jade` `editor_store.at`：`DocFindRefresh` 绑定 `.doc_find_rev = .active_rev`；`DocReplaceOne` 与 `DocReplaceAll` 依次校验活动页存在、源码可写且非预览/非只读、查询非空、`.doc_find_rev == .active_rev`（编辑后文档修订前移时拒绝写入、递增 `doc_replace_refused` 并刷新匹配供二次确认）、单次替换附加原文切片复核；批量替换由 `doc_reverse_patches_json` 生成逆序非重叠补丁并经 `code_editor_replace_batch` 作为单笔 CodeMirror 事务（`userEvent: 'input.replace.all'`）原子提交，单次 `Ctrl+Z` 整体还原。
  - `auto-ui-tools/src/vue.rs` `sourceEol.ts::applyChanges` 修复了单笔事务中同一行多处变更的行表拼装，保障批量替换同时保留各行原始行尾（CRLF/LF/CR）。
  - `src/front/app.at` 通过 `doc_replace_can_run_of` 在空查询、零命中、只读或预览态禁用「替换」「全部替换」按钮。
- **实测证据**：
  - `auto-down` Vitest `selection-map-source.test.ts`（4/4，8 ms）与 `049-v02-engine-range-map`（50/50，1 ms）：核验 UTF-8↔UTF-16 映射、逆序批量替换（含 `"foo" -> "foobar"`、非重叠 `"aa"` in `"aaaa"`）、空查询/旧修订/零命中/单次过期拒绝与 `sourceEol.ts` CRLF 偏移互转。
  - `049-v02-vue-replace`（23/23，3409 ms）：核验空查询与零命中禁按钮且直调零写、单次替换仅改当前命中、选区范围替换仅改第 2 行、`"foo" -> "foobar"` 与 `"aa" -> "ba"`（`"aaaa"` → `"baba"`）无重复替换且一次 `Ctrl+Z` 整体撤销、命中后人工键入导致修订过期拒绝写入并计 `doc_replace_refused`、预览态与非 UTF-8 只读文档零写入。

### 3.3 AC-03（work，V-03）标签各自恢复可用视口，定位不改变文件内容 — **通过**
- **带方向选区、代次守卫与用户滚动取消**：
  - 原生 `code_editor/core/mod.rs`：`set_selection_directional` / `directional_selection` 保留反向选区（`anchor > focus`）并在文本截短时按 UTF-8 字符边界安全夹取；`instance_gen` + `disposed` + `user_scroll_epoch` + `pending_reveal` 保障过期/销毁拒绝及滚轮/滚动条拖拽（`notify_user_scroll`）立即取消待执行定位。
  - Vue `editorBridge.ts`：`codeEditorViewSnapshot` / `codeEditorViewRestore` / `codeEditorScheduleRestore` 通过 `SourceText.rawToDocOffset`/`docToRawOffset` 保留反向选区（`anchor > head`）并由 `clampCmBoundary` 防止撕裂代理对；采用 `Transaction.addToHistory.of(false)` 纯选区/视口操作（绝不改动文本、脏标或历史）；监听 `wheel`/`pointerdown`/`touchstart`/`scroll`/`beforeinput`/`keydown`，用户滚动或键入立即取消待执行 rAF/延时恢复；旧 `instanceGen` 返回 `stale`。
  - 宿主 `editor_store.at` + `CodeEditor.vue` + `vm-natives.ts`：在 `TabActivate` 切离前与 `ReloadReadOf` 改写 key 重挂载前保存 `(view_anchor, view_head, view_scroll_top, view_first_line)`；挂载回调 `__autoJadeOnEditorMounted(key, gen)` 路由至 `RestoreTabViewState`，不匹配当前 `active_key` 或旧 `gen` 时记 `view_restore_stale` 并零副作用拒绝。
- **实测证据**：
  - `049-v01-native-selection-reveal`（12/12）：`plan049_directional_selection_preserves_backward_and_clamps_on_shrink`、`plan049_user_scroll_cancels_pending_reveal` 全绿。
  - `049-v03-vue-view-restore`（24/24，1301 ms）：长文 A 反向跨屏选区（`anchor > head`）+ 滚至第 20+ 行 → 切 B 滚至他处 → 回 A 精准恢复实际可见首行、反向选区与光标，且 `dirty == false`、正文逐字节零变更；注入错键（`FileB.ad`）与旧 `instanceGen` 回调均被拒绝且不覆盖 A 选区；用户手动滚轮事件取消 90 ms 延迟恢复并保持用户滚动位；磁盘截短后 `F5` 重载安全夹取选区至合法范围且 `firstVisibleLine == 0`、`dirty == false`。

### 3.4 AC-04（review）独立核验 — **本文**
- AC-01..AC-03 已完成三仓全量 diff 审读、独立实跑全部定向测试及自设 102 项边界探针，无阻断缺陷。

## 4. 实测记录（本会话亲跑，2026-12-25）

### 4.1 独立直跑单测

| 命令 | 结果 | 耗时 | 备注 |
| --- | --- | --- | --- |
| `CARGO_TARGET_DIR=.../target cargo test -p auto-ui-runtime --lib -- plan049_` | **5/5 passed** | 0.94s（cargo 0.31s） | 零重编，命中预编译测试二进制 |
| `pnpm --filter @autodown/engine exec vitest run src/editor/engine/__tests__/selection-map-source.test.ts` | **4/4 passed** | 8 ms（总 221 ms） | 覆盖 UTF-8/UTF-16 映射、反向夹取、查找与替换规划 |

### 4.2 选择器实跑（`editor-check.mjs --plan 049`）

命令：`PATH="/usr/lib/chatgpt/resources:$PATH" CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-049/target AUTO_JADE_049_PORT=9497 AUTO_JADE_049_FRONT_PORT=4981 node scripts/editor-check.mjs --plan 049`（Node `v24.24.0`）→ **5/5 PASS（136/136 断言）**，总墙钟 15 s。

| 用例 | 断言（实测 / 期望下限） | 本体 wallMs（本次 / work 回执） | prepMs | ≤10s |
| --- | --- | --- | --- | --- |
| `049-v01-native-selection-reveal` | 12/12（≥12） | 922 / 926 | — | 是 |
| `049-v02-engine-range-map` | 50/50（≥35） | 1 / 1 | — | 是 |
| `049-v01-vue-find` | 27/27（≥20） | 1859 / 1838 | 256 | 是 |
| `049-v02-vue-replace` | 23/23（≥22） | 3409 / 3392 | 249 | 是 |
| `049-v03-vue-view-restore` | 24/24（≥18） | 1301 / 1337 | 251 | 是 |

- 全部 5 案实测断言数与 work 回执逐案一致（12+50+27+23+24 = 136），每案本体均远低于 10 s 上限；无隐式编译；收尾端口 `9497`/`4981` 已释放。

## 5. 独立边界探针（本审自设，不在已提交用例内）

通过内联 Node ESM 探针直连 `@autodown/engine/dist/editor.js`、`gen/front/vue/src/lib/sourceEol.ts` + `@codemirror/state` 并核查 `gen/front/vue` 产物，**102/102 项实质检查通过**：

| 组 | 探针覆盖场景（已提交用例未显式覆盖的边界） | 结果 |
| --- | --- | --- |
| P1 | `@autodown/engine` `selection-map`：BOM `\uFEFF` + 2/3/4 字节 UTF-8 + ZWJ 复合 emoji `👨‍👩‍👧‍👦` + CRLF 逐码点往返与所有中字节/低代理夹取、负值/NaN 偏移、正则元字符（`a.*b`）与 `$&`/`$1` 替换字面语义、非重叠 `"aba"` in `"ababa"`（1 处）与 `"aa"` in `"aaaaa"`（2 处）、长度变化的 Unicode 大小写折叠（`İ` U+0130 后准确映射回原文偏移）、空串替换（批量删除）、零宽选区与越界/空匹配单次拒绝 | 全部通过 |
| P2 | `sourceEol.ts`：混合 CRLF + LF + emoji 文档逐偏移 `docToRaw -> rawToDoc` 全量往返；单笔 `ChangeSet` 内同一行 3 处替换（`"foo" -> "foobar"`）与跨行多处换行插入（`"A\nB"`/`"C\nD"`）均严格保留 CRLF/LF 行尾 | 全部通过 |
| P3 | `gen/front/vue` 产物一致性：`natives.ts` 按需绑定 `editor_store.at` 调用的全部 8 个 PLAN-049 B 层原生函数（`code_editor_set_selection` 在 `vue.rs` B 层注册表就绪，按未使用不冗余生成）、`vm-natives.ts` 捕获 `Ctrl+F`/`Ctrl+H` 且跳过 `Shift` 保护 `Ctrl+Shift+F`、`CodeEditor.vue` 可滚视口 CSS 与挂载回调、`useEditorStore.ts` `DocFind*`/`RestoreTabViewState` 区间零 `search_wiki` 引用 | 全部通过 |

## 6. 发现

**无阻断发现。** 所有 AC 路径均可在真实生产入口和独立测试中复现并验证通过。

### 非阻断观察
- **O-1**（low · 原生 AV VM/AOT 原生内建注册表尚未接入 8 个 PLAN-049 `code_editor_*` 名称）：`auto-ui-runtime` 已实现并单测覆盖原生 `code_editor_set_selection` / `code_editor_directional_selection` / `code_editor_reveal_range` / `code_editor_viewport_state` / `code_editor_notify_user_scroll` 与 `CodeEditorRegistryProvider::scroll_to`，Vue 轨亦由 `auto-ui-tools/src/vue.rs` B 层完成全量绑定；但 `auto-lang` 未在本轮改动，`crates/auto-host-runtime/src/host_runtime/native_intrinsics.rs` 尚未注册 `code_editor_reveal_range` / `code_editor_replace_batch` / `code_editor_view_snapshot` 等 8 项裸名。与本轮「原生 AV 桌面实机（`--desktop-only`）未运行」的如实声明一致，待后续真机 AV 桌面接线时在 `auto-lang` + `auto-ui-runtime` 补齐宿主路由。
- **O-2**（low · 宿主 `editor_store.at::doc_find_matches_in` 长度变化大小写折叠边界）：`@autodown/engine` `selection-map.ts` 已通过 `buildCaseFoldMap` 处理长度变化的 Unicode 大小写折叠（如土耳其语 `İ` U+0130），而 `editor_store.at` 内联的纯 `.at` 查找 `doc_find_matches_in` 直接使用 `source.to_lower()` 与 `query.to_lower()` 同比切片，对 ASCII/中文/emoji 完全正确，仅在含特殊变长折叠字符的文本中可能出现列偏移偏差；后续可按需收敛至同一引擎映射函数。
- **O-3**（info · 规范跨节交叉引用）：`docs/specs/editor-host-capabilities.md` 新增 §1.9 准确记载了 PLAN-049 交付，而 §1.4 历史表格仍标示 selection/cursor/reveal 为「缺供给」；建议 T-05（merge）在 §1.4 顶部补一行指向 §1.9 的刷新注记，避免读者误读历史节。

## 7. 剩余限制（与 work 回执及 SD-01/SD-02 一致，如实保留）

- 未运行原生 AV 桌面窗口实机交互与快捷键（`--desktop-only`）；本轮在无头环境验证了原生 `code_editor` 单元测试（5 项 `plan049_*`）、`@autodown/engine` Vitest/dist 及无头 Chromium 全流程（V-01/V-02/V-03），不以无头证据外推原生桌面窗体渲染。
- 首版文内查找按字面子串匹配，不引入正则表达式语义或跨文件批量替换。
- 未运行全量 gate、完整 UI 矩阵或历次计划累计回归（按 §6 留 PLAN-057 T-05 执行）。

## 8. 冻结文档增量与待办门

- **SD-01（`docs/specs/editor-host-capabilities.md` §1.9）**——逐项核验成立：独立文内查找条与键位隔离、带方向选区读写与截短夹取、可观测真实视口回报（含 `CodeEditorRegistryProvider::scroll_to` 不再恒返 `true` 与用户滚动取消）、每标签视图恢复零写不变量、`@autodown/engine` `selection-map.ts` 偏移映射及两条未覆盖限制均与代码和实测一致。
- **SD-02（`docs/specs/editor-safety.md` §8）**——逐项核验成立：修订门与五项零写守卫、非重叠逆序与选区范围、单笔原子事务单步整体撤销与 `sourceEol.ts` 多同线变更行尾保真、视图恢复 `addToHistory: false` 零写不变量均与代码和实测一致。
- `supersedes_spec_components`（`docs/specs/editor-host-capabilities.md`、`docs/specs/editor-safety.md`）、`new_spec_components: []`、`touched_goals`（`docs/analysis/2026-12-22-default-editor-roadmap.md#plan-049`）与实际改动相符；未写 legacy `specs.json`。
- **merge（T-05）待办门**：
  1. 串行合入 `auto-down`（`12118aa`）、`auto-ui`（`1a6ca777`）、`auto-jade`（实现 `94c85fa` + 本评审文档提交），确保归档版本与受审版本一致；
  2. 据实更新 `docs/ARCHITECTURE.md` 已支持范围与路线表 `docs/analysis/2026-12-22-default-editor-roadmap.md#plan-049` 本行，保留未验证桌面限制（顺手处理 O-3 的 §1.4→§1.9 刷新注记）；
  3. 归档 PLAN-049 至 `docs/plans/archived/`、写关闭回执并清理工作树 `/home/zpm/autostack/.wt/jade-049/`。

## 9. 结论

受审实现（`auto-jade` `94c85fa` + `auto-ui` `1a6ca777` + `auto-down` `12118aa`）满足 PLAN-049 r2 AC-01..AC-03：独立复跑 `auto-ui-runtime` `plan049_` 5/5、`@autodown/engine` Vitest 4/4、`editor-check.mjs --plan 049` 5/5（136/136 断言，每案本体均 ≤10 s）及自设 102/102 边界探针全部通过；SD-01/SD-02 与交付行为一致，已知限制如实保留，无 legacy `specs.json` 写入。verdict = **pass**，计划置 `status: reviewed`、`current_step: 4`、勾选 T-04，移交 T-05（merge）。
