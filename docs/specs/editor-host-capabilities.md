# editor-host-capabilities — 编辑器宿主能力核验与供给契约（PLAN-034 · R-03a）

> 状态：**能力核验与消费约束规范**——记录六类宿主接口（save/command/link/selection/cursor/reveal）在三载体上的实际能力边界、后续接线的消费约束与逐仓供给缺口。
> **本规范不是功能接线交付**：R-03（编辑器宿主接线）整体未完成；本片只交付 R-03a（能力核验与契约）。拟议接口（§3）均尚非现行 API。
> 证据：PLAN-034 附件 [034-editor-host-contract.md](../plans/attachments/034-editor-host-contract.md)（矩阵）+ [034-editor-host-supply.md](../plans/attachments/034-editor-host-supply.md)（逐仓供给）+ 可重跑探针 `tests/probe_editor_host.mjs` + `e2e/editor-host-capabilities.spec.ts`。

## 1. 当前能力与载体（SD-01）

> **PLAN-041 刷新（2026-12-23）**：当前开发基线为 ①原生 AV（`auto run -r av`，
> ACE/AV 本地 Iced 窗 + 进程内生成 Rust 后端）与 ②Vue（`auto run -r vue`，
> Vite dev + a2r 生成 Rust axum 后端）；旧 `-r vm` / `--server vm` 已退役。
> 下表历史行中的 VM 载体记录保留为历史证据；AV/Vue 实测边界见 §1.5。

三载体：①原生 AV（`auto run -r av`，`api: "rust"` 进程内 Rust 后端）②原生 split（`--no-merge`；auto-jade 应用 boot 阻断 F-24-2 在录，接口面与①同转换层判定继承）③Vue＋split 后端（`auto run -r vue` 或 serve-back + gen/front/vue）。判定分四态：已可消费／供给存在待接线／缺供给／受阻。

### 1.1 保存（save）

| 面 | 事实 | 证据 |
| --- | --- | --- |
| 宿主保存入口（toolbar/菜单/Ctrl+S 共 ActSave） | **已可消费**（双轨）：三入口共 `ActSave → store.Save` 门链（untitled 另存旁路、lc_review 待核验门、快照-读回核验、草稿结算、较新输入保 dirty） | e2e save：toolbar 与编辑器聚焦态真键 Ctrl+S 均真落盘（原文/标记/frontmatter 三验 + 单次无双保存面）；editor-safety/draft-recovery 规范门链在册 |
| ①② 编辑器 save 事件 | **缺供给**：`View::AutodownEditor` 仅 key/value/is_final/on_change/on_focus/placeholder/style——无 save 消息通道；候选 `onsave:` 语法入视图模板但零消费（快照显形+零回执） | probe M3/S2（save 回执恒零）+ aura_view_builder convert_autodown_editor_native |
| ③ 引擎动作栏与 @save | **供给存在待接线；假入口已由宿主呈现修复下线（PLAN-039 SD-03）**：EngineEditor 仍无条件渲染 Save 钮（`emit('save', serialize(engine.doc, true))`；`defineExpose handleSave`）——auto-jade 不消费该 emit；宿主经编辑器根类 tailwind 任意变体 `[&_.autodown-editor-actions]:hidden` 将动作栏 display:none（DOM 恒渲染、视觉不可达不可点）——e2e editor-host inventory/save 两测按新现实改锚（toBeHidden + attr 透传结论保持）。**`:show-actions` 非 prop** 维持：EngineEditor defineProps 无 canEdit/showActions，生成 attr 透传为 DOM 属性——上游供给缺口分列不变；@save 消费仍须 A-1 身份供给解锁（md+active_key 判源禁止不变）。VM 轨无该动作栏面（原生壳无此呈现），样式串经 Style::parse 容忍（快照原样保留） | e2e editor-host（隐藏+attr 透传）+ release-readiness 假钮阴性案；EngineEditor.vue defineProps |

### 1.2 命令（undo/redo/cut/copy/paste/select-all——逐项）

> **PLAN-048 刷新（2026-12-25）**：六宿主编辑命令（undo/redo/cut/copy/paste/select-all）、IME 组合提交单步撤销、剪贴板写失败保护、源码列表/引用续写及 `Ctrl+Shift+*` 键位修复已交付，现行契约见本规范 **§1.8** 与 [editor-command-availability.md](editor-command-availability.md)。下表保留 PLAN-034/035/036 历史能力核验记录。
> **PLAN-035 收口刷新（2026-10-02）**：下表 ①②③ 行的**能力结论维持**（宿主仍无执行桥——本节为能力核验记录）；界面入口已按 C-2 独立分支收口（失效 toolbar/menu 入口移除、可见说明、宿主三键归还控件、旧 ID/msg 兼容守卫）——现行入口/快捷键/守卫契约见 [editor-command-availability.md](editor-command-availability.md)，本表不再描述已移除的入口面。console_log 降级 handler 已于 035 退役为可见说明守卫（零编辑）。

| 面 | 事实 | 证据 |
| --- | --- | --- |
| ①② native | **缺供给**（结论维持）：宿主通道可达 handler，但 handler→编辑器无执行桥（回执 6/6 正文零变化）。**native 内部撤销描述更正（PLAN-036 SD-04）**：core.rs 已有 Ctrl+Z/Y → block_undo_redo → undo/redo 路径（源码在册，binary 标识提交对应源亦含）；「内部撤销不存在」系旧推论过强——自动化 key_press 词表无修饰键只证明**仪器受限**，不证明运行时无内部撤销；真键与各类编辑历史覆盖仍待补证（宿主命令桥缺口不因内部实现存在而消失） | probe C1/C2（隔离工程缺桥模拟——历史证据，与生产守卫分域）+ 上游复核记录 §2 |
| ③ Vue 内部快捷键 | **已可消费**（编辑器内部；035 后宿主 keymap 三键移除——引擎内部撤销独占不被空 handler 并行）：引擎内部 Ctrl+Z/Y 真键撤销/重做生效（onContentKeydown runHistory）；cut/copy/paste/select-all=浏览器 contenteditable 原生面 | e2e commands + editor-command-availability §2 |
| ③ Vue 宿主菜单 | **缺供给→已收口**（035）：六菜单执行项移除，唯一入口=「编辑命令说明…」可见 dialog；直派兼容消息=守卫说明零编辑（C-2 独立分支交付，命令桥仍缺） | probe_command_availability 真实 Store 臂 + editor-command-availability §1 |
| 全局热键冲突 | **035 收口半**：Ctrl+Z/Y/A 宿主注册已移除（空 handler 不再截获正文/输入框按键）；**生成器组合键丢 Shift 位维持**：`Ctrl+Shift+O` 实测被 `'Ctrl+o'→ActOpen` 抢占（孤页清单快捷键失效；Ctrl+Shift+F/D 同族塌缩）——上游缺口不在 035 修复 | e2e commands 实录 + App.vue `__autoActionsKeymap`（三键已消） |

### 1.3 链接（link）

> **PLAN-036 刷新（2026-10-02）→ PLAN-037 刷新（2026-10-03）**：③ Vue 正文链接已由「缺供给双层」升级为**已消费**——完整事件名接线+单目标只读解析+导航保护交付，现行契约见 [wiki-link-navigation.md](wiki-link-navigation.md)。**①② native merged 链接事件升级为已消费（PLAN-037）**：上游供给链 auto-lang PLAN-732（wikilink attr 语义消费+合成通道）+PLAN-737（ADE_LINK_DISPATCH 派发根修）+PLAN-739（输入补丁摘臂）后，merged 生产真实点击经同一 `on "open-wiki-link"` 直达消费全门——绑定版本 v0.4.2-2713+（PLAN-739 tip）；native **split** 载体 boot 已恢复（F-24-2 未复现，probe_editor_host B1）而 split 链接消费未联验单列。简称 `onopenwikilink` 上游已支持属性简写绑定（便利形态）。

| 面 | 事实 | 证据 |
| --- | --- | --- |
| 后端解析供给 | **已可消费**：`link_index` 行 `{target, anchor, exists, target_path}` 四级已解析（stems 精确→aliases 精确→stems casefold→aliases casefold；anchor=`#` 首现拆分透传）——merged 直调与 split HTTP 双臂已知答案全过。**PLAN-036 增补单目标口**：`POST /api/resolve_wiki_link`（只读零写、目录现读、无效/missing 严格区分——导航主承面） | probe N3/B2 + probe_wiki_link B3 十案 |
| ③ Vue 链接事件+导航 | **已消费（PLAN-036 交付）**：完整事件名 `on "open-wiki-link"` 双参消费（第二参=目标锚点非来源身份；缺参显式归一）→ 单目标解析 → NavCommit 同步门导航（源票据/选择世代/每等待期门/迟到拒绝/缺页确认/独立提示）——**title 不被当 path、外链零路由**；简称 `@openwikilink` 兼容面仍不匹配（零监听，归 auto-lang） | e2e wiki-link-navigation 八测 + editor-host-capabilities navigation 案（真实导航）+ [wiki-link-navigation.md](wiki-link-navigation.md) |
| ①② native 链接事件（merged） | **已消费（PLAN-037 交付）**：生产完整点击门（左键按下抬起同链接区间，拖选/右中键/陈旧命中零激活）→ 六环派发 → 同一 OpenWikiLink 消费全门；双同正文实例 per-instance origin（无全局单槽）；缺页确认取消/创建 live 可达 | probe_native_wiki_link N/O/P/M 五臂（N2..N5+O 组+M 组全绿）+ [wiki-link-navigation.md](wiki-link-navigation.md) 原生证据行 |
| ①② native 链接事件（split） | **未联验**：split 前端 boot 已恢复（F-24-2 未复现，probe_editor_host B1），split 载体的链接消费未验证——单列，不以 merged 证据替代 | probe_editor_host B1 |
| 宿主开档口 | `OpenLink(path)` 接收**已解析 path**（反链/出链 target_path、拾取、建页导航共用）——是开档口不是 title resolver；title 不入链接身份（name-search 规范边界延续） | app.at OpenLink + name-search §2 |

### 1.4 selection / cursor / reveal

| 能力 | 事实 | 证据 |
| --- | --- | --- |
| 块域（reveal 候选坐标域） | **已可消费**（vue 公开契约）：`data-block-id` DOM 面 + `getBlockMap` 公开导出；块 id = `^anchor` 显式或 `block-<i>` 位置回退，同内容切档往返逐值稳定（e2e 实证） | e2e navigation + block-map.ts |
| 块聚焦（focusblock） | ③ 供给存在待接线：emit `focusblock({id,height}|null)`+生成器 `@focusblock` 名匹配；① 绑定在册（onfocusblock→on_focus FocusCallback）但宿主消费面**受阻**——MCP click 合成路径直写 ghost state 不经 DSL handler，真键鼠标 headless 不可达（未证非可用） | probe M3/N2 + PLAN-044 T6 注 |
| caret 行列 | **缺供给**：双轨无 caret 偏移读出字段（oncursor 仅 code_editor 壳）；块聚焦≠caret、开页≠定位 | vue.rs base_event_to_dom 注 + probe |
| 选区快照 | **缺供给**：双轨无宿主选区读出原语（vue DOM 选区=浏览器面；editor_drag 为 MCP 合成通道非读出面） | probe/转换层 |
| reveal 调用 | **缺供给**：无块/锚定位原语；scroll_sync offset 写入通道在册（PLAN-043，像素滚动非块定位） | probe + aura_view_builder |

### 1.5 AV 与 Vue 实测边界（PLAN-041）

| 面 | 事实 | 证据 |
| --- | --- | --- |
| AV `autodown_editor` 控件挂载 | **已可消费**：受检包面将 `autodown_editor` 投影为 `View::AutodownEditor`，`content` 取求值后的文档正文，`oninput` 以 `EditorText` 送实际文档全文 | `auto-ui` `ace_node_desktop/package_view.rs`、`ace_package_bridge.rs`；PLAN-041 §9 |
| AV 正文内链事件 | **已可消费**：`on "open-wiki-link"` 经 `EditorLink{target,anchor}` 到达 `app.at` `OpenWikiLink`，一次点击恰一次导航 | `evidence/av_t02.py`、`evidence/t02-03-after-link.png` |
| Vue 正文内链事件 | **已可消费**：`AutoDownEditor` `@open-wiki-link` 双参直达 `OpenWikiLink`；点击后 `resolve_wiki_link`→`read_wiki`→`recent_paths_set` 各一次 | `evidence/vue_t02.mjs`、`evidence/vue-t02-link.png` |
| 误触/非链接 | **已实测阴性**：原生普通文字点击与 Vue 普通文字点击均零导航、零 `/api` 事件 | 同上 |
| 非法事件名 | **可诊断拒绝**：`on "open wiki-link"` 报 `source.age.view-key`（要求连字符分隔标识符） | `evidence/t02-counterexample3.log` |
| 未覆盖 | 原生 split 链接消费、Wayland/Windows、IME/选区/caret 等仍按 §1.4/§3 分列；不因本轮 AV/Vue 证据外推 | — |

### 1.6 原文位置、版本与不可定位状态（PLAN-042 · SD-01）

> 供给面：`@autodown/engine` 的 `auto/parser/source_map.at`（单源，同一轮生成 TS `./parser` 出口与 Rust `autodown-core` crate）。它**不取代**块树：`parse_blocks` 仍是规范化视图，规范化结果永远不能作为原文预期。

| 面 | 事实 | 证据 |
| --- | --- | --- |
| 坐标 | **已供给**：所有偏移为整份 UTF‑8 文件的字节偏移（首字节为 0），区间半开 `[start, end)`；BOM 计入偏移但不可落入编辑区；CRLF 按实存宽度计 | `tests/default-editor/042/v01-parity.test.mjs`（55 份输入两端应答逐字节相同） |
| 语法段 | **已供给**：`md_link` / `md_image` / `wiki_link`（带 target 及其字节区间）、`code`（行内、围栏、缩进、mermaid、math）、`escape`、`unknown`（YAML 头、表格属性行、未知 `$ext(` 行）。代码（含列表项内嵌套的围栏与缩进代码）与转义内不产生可改写链接 | `v02-roundtrip.test.mjs`、定向输入 23/24/26/27/28 |
| 版本 | **已供给**：每份文档带内容版本（字节长度＋两个码点多项式哈希），补丁携带其所基于的版本 | `v03-reject.test.mjs` |
| 不可信范围 | **已供给**：旧修订、越界、切进码点、BOM 区、重叠——**整批拒绝**并列出原因，文件与修订不变；合法编辑与非法编辑混批时不部分生效。`invertPatches` 逐字节还原 | `v03-reject.test.mjs`（15 拒绝批 / 6 接受批） |
| 不可定位状态 | **已供给（防御位）**：`parseSourceMap` 返回 `locatable` 与 `errors`；行映射不一致时 `locatable=false`，调用者须切到源码。当前解析器的行映射与输出逐行同步，该分支不可达，只作未来变更的保险 | 代码审读（`source_map.at` `parseSourceMap`）；无语料可触发 |
| 索引转换点 | **唯一转换点**：`unitOffsetOfByte(text, byteOffset)` 返回宿主索引（TS 为 UTF‑16 单元，Rust 为标量）。Rust 目标上它与 `str::is_char_boundary` 在每个偏移一致 | `042-engine-corpus`；auto-ui `autodown_editor/core.rs` 的 `plan042_real_cursors_select_the_same_source_fragment` |
| 两种口径 | 14 页完整样例（保留 YAML）与评估时的去头正文（14 篇，13 篇非空）分别通过；评估记录的「只改一个字」失败（原生 0/13、Vue 1/13）是编辑内核回写路径的问题，由 [043](../plans/043-source-editor-and-preview.md) 起以本坐标层替换 | `v01-parity`（directed 493 / page 726 / readme 496 / body 654 断言） |
| 未覆盖 | 宿主（`src/front`、`src/back`）**尚未消费**本层：保存链仍以编辑器发出的全文为准；真实窗口内的光标/选区接线、IME、Wayland/Windows 未验 | 见 §3 |

### 1.7 源码输入与只读预览（PLAN-043 · SD-02）

> 状态：**已交付**。`.md`/`.ad` 缺省进入源码模式；富文本编辑器不再挂载。
> 实现与证据见 `tests/default-editor/043/README.md`。

| 能力 | Vue 轨 | 原生（AV）轨 | 约束 |
| --- | --- | --- | --- |
| 源码控件 | `CodeEditor.vue`（CodeMirror 6）+ `sourceEol.ts` 行尾表 | iced `CodeEditor`（rope，按行保留真实行尾） | 控件提交**完整缓冲**（带真实行尾）；宿主按字节比较后只记录变更 |
| `content` 单向绑定 | 有 `oninput` 时为 `:modelValue`（非 `v-model`）；宿主原值回推仅在控件未被用户改动时生效 | `code_editor_set_text` 按 `last_external` 去重 | 宿主回推不得重置编辑缓冲、光标与历史 |
| `readonly` | 接受表达式（`:readonly="…"`） | 逐帧跟随属性 | 只读拒收输入；导航、选择、复制保留 |
| `show` | `v-show`（实例保持挂载） | 为假时不构建控件，键控状态（core、历史、光标）留存在注册表 | 隐藏期间不收键入 |
| 只读预览 | `StreamingRenderer :source="preview_src"`，无事件绑定 | `autodown` 视图消费快照 | 渲染器无文本回传通道（仅 `bookselect`，本仓不绑定）；预览不写盘、不动缓冲与历史 |
| 切换入口 | `Ctrl+E` 往返、菜单「只读预览」、编辑区按钮（同一入口 `SrcToggle`） | 同 | 票据 =（文档 key，修订）；迟到或不属本票据的回执丢弃并计数；失败回到源码并给「重试预览」 |

**已关闭的写入口**（PLAN-044 接通保存前）：`Save`、`QuitSaveClose`、预览内的任何
保存、旧富文本整文回写 `App .Edit`（仅记日志）。关闭以计数留痕（`writes_refused`）。

**PLAN-043 修复的上游缺口（auto-ui）**：原生窗口的 Ctrl+字母动作快捷键自 PLAN-1118 起
全部失效——键盘订阅给出的键名为 `Ctrl+E`，动作表为 `Ctrl+e`；
`ui/ace_node_desktop.rs::lookup_shortcut` 先精确匹配、再按动作表规范化形式匹配。

**已知限制（未验证/未交付，如实保留）**：预览渲染器不回报错误位置（`PreviewFail`/
`PreviewShown` 目前没有生产者，票据协议只经宿主用例验证）；从编辑器点击双链导航
随富文本编辑器移除（预览只发 `bookselect`）；文件树不打开 `.md`（PLAN-046）；
混合行尾文件中“合并行”的撤销恢复为相邻行尾而非被删除的那一个；原生 vi 模式下
Enter 仍为 LF；源码 tab 超过 32 个时原生编辑器历史按 LRU 回收。

### 1.8 IME 生命周期、跨段选区、撤销粒度与源码列表续写（PLAN-048 · SD-02）

> 状态：**已交付（源码模式 + 原生内核单元测试 + Vue 无头浏览器验证）**。
> 证据：`tests/default-editor/048/`（`node scripts/editor-check.mjs --plan 048`，5 案 159/159 断言）。

| 能力 | Vue 轨（`CodeEditor.vue` / `sourceEol.ts` / `editorBridge.ts`） | 原生内核（`code_editor/core` & `autodown_editor/core`） | 约束 |
| --- | --- | --- | --- |
| IME 预编辑与取消/失焦 | `compositionstart`/`compositionend` + `view.composing` 延迟发射 `update:modelValue`；取消或失焦未提交时 `SourceText.flush()` 返回 `null`，零 dirty、零修订、零草稿 | `ImePreedit` 仅更新预编辑态不改原文；`ImeClosed`/`FocusLost`/空 `ImeCommit("")` 清组合态，零修订零写 | 预编辑期不得改动原文、脏标或检查点；切页无串扰 |
| IME 提交与撤销粒度 | 提交一次只发射一次全文回写，产生 1 次修订与 1 份检查点；单次 `Ctrl+Z` 恢复原文字节并结算草稿（`discarded`），`Ctrl+Y`/`Ctrl+Shift+Z` 完整重做 | `code_editor` 与 `autodown_editor` 均先删选区（含 `doc_selection`），再以 `finish_change()/start_change()/finish_change()` 包裹 `insert_string`，一次 `Ctrl+Z` 还原、一次 `Ctrl+Y` 重做 | 一次组合提交 = 一笔历史 |
| 粘贴撤销粒度 | `editorBridge` `codeEditorPaste` 与浏览器粘贴均作为单个 `input.paste` 事务入历史栈 | `code_editor` `Ctrl+V` 与 `do_paste`、`autodown_editor` `Ctrl+V` 均包裹 `finish_change()/start_change()/finish_change()` | 一次粘贴 = 一笔历史，不与前序键入合并 |
| 跨段选区与剪贴板失败安全 | `SourceText.slice` 按行保留真实行尾；`codeEditorCut` 仅在 `navigator.clipboard.writeText` resolve 后删除选区，reject 或不可用时保留原文 | `EditorClipboard::write(&mut self, text: &str) -> bool`；`code_editor`（`Ctrl+X`/`do_cut`）与 `autodown_editor`（`Ctrl+X`）在返回 `false` 时保留选区不删除 | 剪贴板写失败绝不删掉原文 |
| 源码列表/引用 Enter 续写 | `sourceEol.ts::computeMarkdownEnter` + `markdownNewlineCommand`（与 `@autodown/engine` `computeSourceEnter` 同规则），禁用 `@codemirror/lang-markdown` 默认 `markdownKeymap` 并以 `Prec.high` 绑定 | `code_editor/core::compute_markdown_source_enter`（`lang` 为 `markdown`/`md`/`autodown`/`ad` 时生效），单个 `start_change..finish_change` 组 | 支持 `-`/`*`/`+`、`1.`/`1)`、`- [ ]`/`- [x]`→`- [ ]`、`>`/`> >`；空项退出；围栏代码（```` ``` ````/`~~~`）与分隔线不续写；单次 `Ctrl+Z` 撤销 |
| 修饰键 `Shift` 保留 | `action_config.rs::normalize_shortcut` + Vue `__autoActionsKeydown`/`__autoBindKeydown` 保留 `Shift+`，且跳过 `e.defaultPrevented` | Iced `subscriptions.rs` 与 `ace_actions.rs` 统一保留 `Shift+` | `Ctrl+Shift+O/F/D/M/R/T/Z` 与无 Shift 键位互不冲突 |

**已知未覆盖限制（如实保留）**：
- 本轮验证覆盖原生 Rust 单元测试（`auto-ui-compiler` + `auto-ui-runtime --features autodown`）、`@autodown/engine` Vitest/dist 与无头 Chromium（CDP `Input.imeSetComposition`/`Input.insertText` + Playwright 剪贴板/真键）；真机 Linux 桌面输入法（fcitx/ibus）物理窗体交互与原生 AV 窗体菜单点击仍留待桌面手工/真机验收，不以无头证据外推。
- 菜单/工具栏的「撤销」「重做」启用态当前由源码可写门（`.edit_can_write`）驱动，尚未从底层编辑器实时回传 `can_undo`/`can_redo` 栈深布尔值（遵循 §2 第 3 条不复制历史栈原则；空栈点击为安全 no-op）。

### 1.9 按原文范围受限保真富文本能力表（PLAN-052 · SD-01）

> 状态：**已实现（Vue 无头浏览器 + `@autodown/engine` dist + 原生 `autodown_editor` Rust 内核单测）**。默认打开模式保持**源码**（`editor_mode = "source"`）；用户可经三模式切换条（`源码` | `富文本 (受限保真)` | `只读预览 (Ctrl+E)`）显式进入受限保真富文本，模式切换绝不触发全量重序列化。
> 证据：`tests/default-editor/052/`（`node scripts/editor-check.mjs --plan 052`，4 案 223/223 断言）。

| 能力 / 操作 | 格式（`.ad` / `.md`） | Vue 轨（`EngineEditor.vue` `losslessMode` + `editorBridge`） | 原生内核（`autodown_editor/lossless.rs` + `core.rs`） | 拒绝与降级语义 |
| --- | --- | --- | --- | --- |
| 普通标题连续纯文本（插入 / 删除 / 替换 / CJK IME） | `.ad` & `.md` | **已开放**：基于 PLAN-042 `parseSourceMap` / `applySourcePatches` 输出版本化局部 `SrcPatch`（`@rich-patch`），停用 `serialize(doc, true)` 全文回写，隐藏内置 Save 钮 | **已开放**：`LosslessRichSession` + `AutodownEditorCore::enable_lossless_mode` 走版本化 `SrcPatch`，停用 `emit_document` 全文重建 | 13/13 非空样例与两份 README 首标题插 `X` 逐字节一致，其余字节零差异 |
| 普通段落连续纯文本（插入 / 删除 / 替换 / CJK IME） | `.ad` & `.md` | **已开放**：混合语法段落仅开放受保护片段外的唯一定位纯文本区间（如 `写作示例.ad` `返回 ` 与 `。`，`[[欢迎]]` 锁定为只读保护胶囊） | **已开放**：同规则切分可编辑纯文本区间，支持 IME 预编辑零写、取消零写、单步提交 | 任一受保护片段与非编辑字节 100% 原样保留 |
| 空文档首字输入 | `.ad` & `.md` | **已开放**：0 字节文档开放 `[0, 0)` 单可编辑段落槽位，撤销回空清 `dirty` | **已开放**：同左 | — |
| 单一撤销历史与保存入口 | `.ad` & `.md` | **已开放**：`RichPatch` 以 `isolateHistory` 单步事务同步进 `CodeEditor` CM6 历史栈；`Ctrl+Z`/`Ctrl+Y` 与工具栏/菜单撤销重做跨源码/富文本统一，撤回原文清 `dirty`；`Ctrl+S` 走 PLAN-044 `write_source_versioned` | **已开放（内核）**：`LosslessRichSession::undo/redo` 通过 `invertPatches` + `applySourcePatches` 逐字节往返，撤回原文清 `is_dirty()` | 模式切换零重序列化、零历史丢失 |
| 受保护语法（`wiki_link`、`md_link`、`md_image`、`code` 围栏/行内/缩进/math/mermaid、`escape`、`unknown` YAML/表 IAL/`$Ext(`、BOM） | `.ad` & `.md` | **明确拒绝 + 安全回退**：原文不变、零写请求，弹出琥珀色安全回退横幅（原因、原文行号、UTF-8 字节区间、`待输入内容` 预览、`切回源码并定位`、`取消`） | **明确拒绝 + 返回精确回退坐标**：`LosslessFallback{reason, message, line, byte_start, byte_end, pending_text}`，原文零改动 | 切回源码后不静默应用、不静默丢弃；用户显式确认后仅应用一次 |
| 跨块 / 跨节点编辑、语法边界破坏输入（`\n`、`[[`、`]]`、`` ` ``、`\`、行首块标记等）、断开多字节 UTF-8、过期修订 / 错页 `tab_uid` | `.ad` & `.md` | **明确拒绝**：`cross_block` / `cross_node` / `syntax_boundary:*` / `cut_codepoint` / `stale_version`；旧页或过期事件计入 `rich_stale_dropped`，零副作用 | **明确拒绝**：同左，附后置结构不变量校验（块序列、受保护段类型与目标不变且 `invertPatches` 逐字节可逆） | 绝不部分生效或污染当前文档 |
| 列表 / 引用 / 表格 / 显式排版与结构变换 | `.ad` & `.md` | **未开放（受保护块只读呈现）**：点击编辑安全回退至源码 | **未开放（受保护块拒绝）**：返回精确源码行号与字节区间 | 保留后续计划演进 |

**已知未覆盖限制（如实保留）**：
- 原生 AV 桌面窗体（Iced）的富文本交互壳尚未接入三模式分段切换与真实 XTest 键入（本轮原生轨道覆盖 `auto-ui-runtime --features autodown` 内核单元测试 `LosslessRichSession` / `AutodownEditorCore` 13/13 语料、IME、撤销与受保护拒绝；Vue 轨道覆盖无头 Chromium 真实键入/CDP IME/模式切换/保存/回退全链）。不以内核单测外推原生桌面窗体交互。
### 1.10 文内查找、带方向选区与可观测视口定位/恢复（PLAN-049 · SD-01）

> 状态：**已交付（原生内核单元测试 + `@autodown/engine` 偏移映射 + Vue 无头 Chromium 验证）**。
> 证据：`tests/default-editor/049/`（`node scripts/editor-check.mjs --plan 049`，5 案 136/136 断言）。

| 能力 | Vue 轨（`CodeEditor.vue` / `editorBridge.ts` / `sourceEol.ts`） | 原生内核（`code_editor/core` & `code_editor_provider.rs`） | 约束 |
| --- | --- | --- | --- |
| 独立文内查找条 | `app.at` 编辑区右上角停靠浮层 `.doc-find-bar`（`Ctrl+F` 查找、`Ctrl+H` 替换、`Escape` 关闭并归还焦点、`Enter`/`Shift+Enter` 前后跳转、`Aa` 大小写、`选区` 范围、`i / N` 计数）；直接扫描 `active_body`，零 `/api/search_wiki` 请求；`Ctrl+Shift+F` 全库搜索与 `Ctrl+P` 快开完全独立 | `code_editor` 维持自身 `find_next` / `set_range_highlight` 通道；`app.at` 与 `editor_store.at` 同源声明 | 文内查找永不调用工作区检索，不与 `find_panel.at` 串态；只读预览态仅允许查找、隐藏并阻断替换 |
| 带方向选区读写 | `codeEditorGetSelection` / `codeEditorSetSelection` 经 `SourceText.rawToDocOffset` / `docToRawOffset` 保留 CRLF/CJK/emoji UTF-16 边界及反向方向（`anchor > head`），截短时安全夹取且不撕裂代理对 | `code_editor_set_selection(key, anchor, focus)` / `code_editor_directional_selection(key)` 保留反向方向（`anchor > focus`），按 UTF-8 字符边界安全夹取；已销毁实例返回 `false`/`None` | 选区恢复不得丢弃反向方向，文本截短不得越界或落在半字符边界 |
| 可观测真实视口回报 | `codeEditorRevealRange` / `codeEditorViewSnapshot` / `codeEditorViewRestore` / `codeEditorScheduleRestore` 返回真实 `firstVisibleLine`、`scrollTop`、`instanceGen` 与状态（`applied`/`unmounted`/`stale`/`cancelled_by_user_scroll`）；`CodeEditor.vue` `.cm-editor` `height: 100%` + `.cm-scroller` `overflow: auto` 保证真实可滚视口 | `code_editor_reveal_range` / `code_editor_viewport_state` / `schedule_reveal` / `apply_pending_reveal` 返回 `ViewportReport { status, first_visible_line, scroll_y, visible_lines, revision, generation }`；`CodeEditorRegistryProvider::scroll_to` 未挂载或已销毁返回 `false`（不再恒返 `true`） | 不得以控制器入队冒称视口已滚动；用户滚轮/拖拽/键入立即取消待执行迟到定位；旧代次/已销毁实例零滚动副作用 |
| 每标签视图状态恢复 | `editor_store.at` 在 `TabActivate`、`ReloadReadOf` 切离前快照 `(anchor, head, scrollTop, firstVisibleLine)`，挂载后按 `(active_key, instanceGen)` 恢复并夹取 | 同源每标签视图字段与代次守卫 | 切页与重载恢复视口/选区绝不修改正文、不置脏标、不入撤销栈 |
| 原文字节↔显示偏移映射 | `@autodown/engine` `selection-map.ts`（`./editor` 导出）：`utf8ByteToUtf16`、`utf16ToUtf8Byte`、`sourceRangeToUtf16`、`utf16RangeToSource`、`clampDirectionalRange`、`findLiteralMatchesInSource`、`computeSingleReplacePatch`、`computeNonOverlappingReplaceAllPatches` | — | 纯函数无 DOM 依赖，CJK/emoji/CRLF 边界一致 |

**已知未覆盖限制（如实保留）**：
- 本轮交付在无头环境验证了原生 `code_editor` 单元测试（5 项 `plan049_*`）、`@autodown/engine` Vitest/dist 及无头 Chromium 全流程（V-01/V-02/V-03）；原生 AV 桌面窗口实机快捷键与物理视口渲染（`--desktop-only`）仍留待桌面实机验收，不以无头证据外推。
- 首版文内查找按字面子串匹配，不引入正则表达式语义或跨文件批量替换。

### 1.11 修订绑定大纲面板与只读阅读模式恢复（PLAN-053 · SD-02）

> 状态：**已交付（原生内核单元测试 + `@autodown/engine` 大纲/锚点模块 + Vue 无头 Chromium 验证）**。
> 证据：`tests/default-editor/053/`（`node scripts/editor-check.mjs --plan 053`，4 案 123/123 断言）。

| 能力 | Vue 轨（`outline_panel.at` / `editorBridge.ts` / `MarkdownRender.vue`） | 原生内核（`autodown_editor/core.rs`） | 约束 |
| --- | --- | --- | --- |
| 修订绑定大纲树 | `@autodown/engine` `extractDocumentOutline` 基于 PLAN-042 `parseSourceMap` 提取 ATX 标题（保留跳级如 H1→H3 不伪造中间级、跳过围栏/缩进代码/YAML/数学/Mermaid 伪标题、保留重复标题并标 `标题 (第 N 行)`、支持分组折叠）；`app.at` `OutlineApply` 按 `(active_key, active_rev)` 拒绝旧修订或错页迟到解析，解析失败关闭大纲面板不中断编辑 | 同源大纲事件与 `outline_panel.at` 模型 | 绝不改写文档原文；迟到旧解析绝不回滚大纲 |
| 大纲双向定位 | 点击大纲项同步高亮当前节，源码态经 PLAN-049 `code_editor_reveal_range` 滚动定位，阅读态经 `code_editor_reveal_read_anchor` 按 `MarkdownRender.vue` 输出的 `data-heading-line`/`data-anchor`/`data-outline-id` 精准定位 | 复用 PLAN-049 定位通道 | 同名标题各自独立滚动至对应行 |
| 只读阅读模式与零写保护 | `editor_mode = "read"`（`Ctrl+Shift+E` / 顶栏按钮，显示「只读阅读模式（可选择复制，禁止改写）」徽标与面包屑）实时订阅当前内存脏缓冲；放行文本选择、`Ctrl+C` 复制、`Ctrl+A` 全选、链接跳转与大纲导航；`editor_store.at` + `vm-natives.ts` 严格拦截键入/`Backspace`/`Delete`/`Ctrl+V`/`Ctrl+X`/`Ctrl+Z`/`Ctrl+Y`/`Ctrl+S`，零缓冲改写、零修订递增、零落盘写入（记录 `writes_refused`/`edits_refused`） | `AutodownEditorCore::handle_readonly_input`（覆盖 `is_view_instance()` 与 `set_read_only(true)`）放行鼠标拖选、Shift 方向扩选、`Ctrl+A`、`Ctrl+C` 复制与链接点击，严格阻断所有编辑键与 IME 组合/提交，零正文修改与零修订变化（3 项 `plan053_*` 单元测试实证） | 阅读模式绝不触发磁盘写入或修改编辑缓冲 |
| 返回编辑恢复原位置 | 进入阅读模式前复用 PLAN-049 `code_editor_view_snapshot` 保存 `(anchor, head, scrollTop, firstVisibleLine)`；点击「← 返回编辑 (恢复原光标)」切回源码并经 `code_editor_view_restore`（含 `v-show` 显示后动画帧重试）精确恢复反向选区方向、光标与滚动视口 | 同源每标签视图快照字段 | 返回编辑零文本/脏标/修订扰动 |

**已知未覆盖限制（如实保留）**：
- 本轮在无头环境完成原生 `autodown_editor` 单元测试（`plan053_*` 3 项）、`@autodown/engine` `outline.test.ts` 与 dist 验证及无头 Chromium 全链（V-01/V-02/V-03）；原生 AV 桌面窗口实机视口滚动与真机键盘交互（`--desktop-only`）留待桌面真机验收，不以无头证据外推。

### 1.12 写作工作区三栏布局、专注模式、窄窗抽屉与独立偏好（PLAN-056 · SD-01）

> 状态：**已交付（原生内核布局/焦点单元测试 + 生成 Rust 后端独立偏好 API + Vue 无头 Chromium 全链验证）**。
> 证据：`tests/default-editor/056/`（`node scripts/editor-check.mjs --plan 056`，4 案 129/129 断言）及归档截图 `/home/zpm/autostack/plan-artifacts/plan-056/`。

| 能力 | Vue 轨（`app.at` / `editor_store.at` / `vm-natives.ts`） | 原生内核（`auto-ui-runtime::ui::workspace_layout` & `code_editor`） | 约束 |
| --- | --- | --- | --- |
| 三栏职责分离与单文件起始态 | 左栏 `工作区导航` 集中 `文件树 / 搜索 / 标签 / 回收站`（`.jade-left-sidebar`）；中间为编辑/阅读区（保持单一 `CodeEditor` 挂载实例不重挂载）；右栏 `当前文档工具` 仅容纳 `大纲 / 反链 / 历史`（`.jade-right-sidebar`）。独立单文件模式（`standalone_mode = true`）启动默认收起左栏且零 `.auto-jade/` 写入 | `WorkspaceLayoutPrefs` / `resolve_workspace_geometry` 同源三栏枚举与单文件抑左逻辑（`plan056_breakpoints_wide_compact_narrow_and_zoom`） | 左右职责互不混叠；单文件启动无工作区导航干扰 |
| 专注模式与危险提示可见性 | `Ctrl+Shift+J` / `F11` / 顶栏与视图菜单「专注模式」隐藏左右栏与非必要工具条，居中呈现编辑区；底部极简专注栏（`.jade-focus-bar`）及编辑区顶部横幅恒保留：**当前文件名、未保存脏标（`• 未保存`）、草稿保护异常横幅（`.jade-draft-error-banner`）、待恢复草稿入口（`.jade-focus-recover`）与 PLAN-044 外部冲突对话框**；`Escape` 或「退出专注」退出并归还焦点 | `resolve_workspace_geometry` 专注态恒置 `danger_banners_visible = true`、`handle_layout_escape` 严格按 模态框 → 文内查找 → 窄窗抽屉 → 专注模式 顺序裁决 | 专注模式绝不隐藏危险提示、不吞键、不错投按键 |
| 响应式断点与 640×480 窄窗临时抽屉 | 移除 `hidden md:flex`；`readLogicalViewport` 结合 CSS zoom 系数按 `wide >= 1200` / `compact 900..1199` / `narrow < 900` 实时切态。窄窗与 150% 缩放有效窄宽度下，左右栏以固定滑出式临时抽屉（`.jade-narrow-drawer` + `.jade-drawer-backdrop` + `×` + `Esc 返回编辑`）呈现，绝不永久遮挡正文；点击遮罩/关闭钮或 `Escape` 立即收起并归还焦点（`mousedown` 阻止折叠 CodeMirror 选区） | `resolve_workspace_geometry` 与 `LayoutBreakpoint::{Wide,Compact,Narrow}` 保证中间编辑区至少 `320px`，窄窗单抽屉互斥 | 容器缩放、切栏、抽屉开合与明暗切换零文档重写、零修订递增、零落盘、不丢反向选区 |
| 焦点归还 | 关闭左右栏、收起窄窗抽屉、进出专注模式及重置布局均经 `code_editor_focus(.active_key)`（含 rAF 兜底）归还键盘焦点至活动编辑器 | `CodeEditorCore` 真实尺寸重绘与失焦/复焦验证保留原文字节、修订号与反向选区（`plan056_focus_return_and_resize_preserve_selection_and_zero_rev_bump`） | 关闭工具面板后后续键入直达活动正文 |
| 独立布局偏好、损坏回退与重置 | `src/back/layout_prefs.at` 提供 `GET /api/layout_prefs_get`、`POST /api/layout_prefs_set`、`POST /api/layout_prefs_reset`，仅落 `<user_data_dir>/layout-prefs.json`（与用户文档目录、`.auto-jade/`、最近文档、草稿库、历史库严格隔离）；缺失纯读零建文件；损坏/截断 JSON 与越界栏宽（如 `99999`/`-500`）安全回退默认并回报诊断字段；视图菜单「重置布局」立即恢复默认且零文档/草稿写入 | `parse_and_sanitize_layout_prefs` 同源校验与夹取规则（`plan056_corrupt_and_oversized_prefs_fallback`） | 临时窄窗抽屉态不落盘；偏好损坏或重置绝不触碰任何用户文档、草稿或恢复记录 |

**已知未覆盖限制（如实保留）**：
- 本轮在无头环境完成原生 `auto-ui-runtime` 内核单元测试（4 项 `plan056_*`）、编译 Rust 后端 HTTP 接口实测及无头 Chromium 全流程（V-01/V-02/V-03）；原生 AV 桌面窗口物理渲染、真机快捷键与窗口拖拽缩放（`--desktop-only`）留待真机桌面验收，不以无头证据外推。

### 1.13 现代写作壳、1px 拖拽分割线、右键上下文菜单、实时光标 `行:列` 与排版偏好（PLAN-058 · SD-01）

> 状态：**已交付（原生内核排版/几何单元测试 + 生成 Rust 后端独立偏好 API + Vue 无头 Chromium 全链验证）**。
> 证据：`tests/default-editor/058/`（`node scripts/editor-check.mjs --plan 058`，4 案 105/105 断言）及归档截图 `/home/zpm/autostack/plan-artifacts/plan-058/`。

| 能力 | Vue 轨（`app.at` / `editor_store.at` / `status_bar.at` / `vm-natives.ts` / `CodeEditor.vue`） | 原生内核（`auto-ui-runtime::ui::workspace_layout`） | 约束 |
| --- | --- | --- | --- |
| 40px 极简左侧 Ribbon 与单行融合顶栏 | `.jade-ribbon` 在宽/中视口显示文件树/搜索/标签/回收站（激活项左侧 2px `border-primary`，再次点击收起左栏并归还焦点）、快速打开（`Ctrl+P`）、今日笔记、排版设置与明暗主题切换；专注模式与 640×480 窄窗自动隐藏。顶栏收拢为单行（保留完整 `menubar` 与 `toolbar`），移除 `☰` Unicode 符号与重边框按钮；文件树顶部移除 `EXPLORER`/`ready` 原始调试字样，保留工作区名与新建/折叠图标按钮 | `RIBBON_WIDTH = 40`、`resolve_ribbon_visible(breakpoint, focus_mode)`（`plan058_readable_width_and_ribbon_geometry`） | 零冗余边框与调试词外露；不破坏 041–057 快捷键与菜单命令可达性 |
| 1px 可拖拽分割线（Drag Sash） | 移除左右栏 `- 240px +` 机械按钮条，改为左右 6px 命中区 / 1px 视觉线（`.jade-sash-left` / `.jade-sash-right`），悬停与拖拽以 `bg-primary/65` 高亮；`pointermove` 走内存预览 `LayoutWidthPreview`（按 `180..420px` 与视口安全预算夹取，零磁盘写），`pointerup` 单次调用 `LayoutWidthSet` 落 `<user_data_dir>/layout-prefs.json`；保留 `ActLeftWidthStep` / `ActRightWidthStep` 内部兼容入口 | `MIN_SIDEBAR_WIDTH = 180` / `MAX_SIDEBAR_WIDTH = 420`、`resolve_workspace_geometry` 保障中间编辑区 ≥ `320px` | 拖拽过程不丢失编辑器选区、不写文档或草稿、重启准确恢复 |
| 文件树与标签页右键上下文菜单 | `.jade-ctx-menu` 经视口边界避让定位，支持：文件行（`打开`、`重命名 (F2)`、`移动到目录…`、`复制相对路径`、`移入回收站`）、目录行（`在此新建文档`、`新建子目录`、`重命名目录…`、`移动目录…`、`删除目录…`）与标签页（`关闭`、`关闭其他标签`、`关闭右侧标签`、`复制相对路径`、`定位到文件树`）。所有变更项严格路由至 PLAN-047 生命周期确认/影响预览门控；批量关闭标签遇脏页转入未保存确认门；`Escape` 或外部点击关闭并归还焦点至 `.cm-content` 且保留选区 | 同源 `app.at` 生命周期门与 `editor_store.at` 脏页保护规则 | 绝不绕过 047 影响预览或静默丢弃脏标签；打开/关闭右键菜单零选区折叠 |
| 实时光标 `行:列` 与作家态状态栏 | `CodeEditor.vue` 与 `editorBridge.ts` 暴露 `codeEditorCursorPos` / `onCursorChange` / `notifyCursorChange`，在 `selectionSet` 与 `docChanged` 时经 rAF 推送 1-based `(line, col)` 至 `EditorStore.CursorUpdate`。`status_bar.at` 移除 `修订 #N`、`单一撤销历史`、`AutoJade`、`docs: N`，常驻显示精确中英文字数/字符数/阅读时长、实时 `行 L, 列 C`、`UTF-8`、`.ad`/`.md` 胶囊、简洁模式标签（源码/块级富文本/阅读/预览），并完整保留未保存脏标、草稿异常/恢复、保存注记与 Console 按钮 | `code_editor` 既有 `code_editor_cursor_line/col` 坐标通道 | 光标上报零文档修改、零修订递增 |
| 720px 舒适阅读行宽与排版偏好持久化 | 默认开启 `readable_width = true`（`.jade-canvas-readable` 居中限宽 `720px`，源码 `wrap: true` 柔换行并支持阅读/富文本同享）；`.jade-typo-popover` 提供舒适行宽开关、字号（`14|15|16|18|20`）、行高（`1.5|1.65|1.75|1.9`）与字体族（`sans|serif|mono`），通过 `--jade-editor-*` CSS 变量实时生效（零重挂载、零 `active_rev` 递增）。`src/back/layout_prefs.at` + `POST /api/typography_prefs_set` 与 `layout-prefs.json` 统一持久化且向后兼容 `layout_prefs_set`；越界/损坏值（如 `font_size: 999`、`line_height: -3`）安全回退默认（`16`/`1.75`/`sans`/`true`）；`重置布局` 同步恢复全部布局与排版默认 | `TypographyFontFamily`、`clamp_font_size`、`clamp_line_height_x100`、`resolve_readable_content_width` 与 `parse_and_sanitize_layout_prefs`（`plan058_typography_prefs_*` 3 项单元测试） | 仅写 `<user_data_dir>/layout-prefs.json`，零文档、零草稿、零历史写入 |

**已知未覆盖限制（如实保留）**：
- 本轮在无头环境完成 `auto-ui-runtime` 单元测试（3 项 `plan058_*`）、编译 Rust 后端偏好接口实测及无头 Chromium 全流程（V-01/V-02/V-03）；原生 AV 桌面窗口实机指针拖拽与物理 DPI 渲染（`--desktop-only`）继续单独记账，不以无头证据外推。

### 1.14 飞书 / Notion 风格块级无损富文本编辑（PLAN-059 · SD-01）

> 状态：**已实现（T-01..T-03 完成，待独立复审）**。权威实现：`auto-down` `src/editor/engine/lossless-rich-patch.ts` + `EngineEditor.vue`（`losslessMode`）+ `autodown-editor.css`、`auto-ui` `crates/auto-ui-runtime/src/ui/autodown_editor/lossless.rs`、`auto-jade` `src/front/app.at` + `scripts/regen-vue.mjs`。
> 证据：`tests/default-editor/059/`（`node scripts/editor-check.mjs --plan 059`，3 案 83/83 断言；含 `@autodown/engine` Vitest 16/16 与 `auto-ui-runtime` `plan059_` 6/6）及视觉截图 `/home/zpm/autostack/plan-artifacts/plan-059/`。

| 能力 | Vue 轨（`EngineEditor.vue` `losslessMode` + `app.at` + `vm-natives.ts`） | 原生内核（`auto-ui-runtime::ui::autodown_editor::lossless`） | 约束 |
| --- | --- | --- | --- |
| 模式切换与舒适画布 | 顶栏模式切换升级为「源码 \| 块级富文本 \| 阅读模式 \| 只读预览」，状态栏同步显示 `块级富文本`；无边框全幅滚动容器 + `.jade-canvas-readable` 居中 `760px`（`720px` 正文 + `40px` 左侧手柄区），共享 PLAN-058 `--jade-editor-font-size`/`--jade-editor-line-height`/`--jade-editor-font-family` 排版变量 | 同源 `LosslessRichSession` 无损字节模型 | 切入块级富文本零重序列化、零脏标、零修订递增 |
| 块左侧悬停手柄与块操作菜单 | 每块包裹于 `.autodown-block-row`；悬停/聚焦柔和显示左侧 `+`（打开 `/` 斜杠菜单在当前块后插块）与 `⋮⋮`（HTML5 拖拽重排 + 点击打开 `.autodown-block-menu`：`转换为` 10 种块类型、`复制块副本`、`上移块`、`下移块`、`删除块`）；拖拽显示蓝色 `.autodown-drop-indicator` 落点线 | `parse_lossless_blocks`、`move_block_patch`、`delete_block_patch`、`convert_block_type_patch`（`plan059_*` 单测） | 受保护块（YAML/raw HTML/`$Ext`）不暴露删除/拖拽手柄；所有块操作走单笔原子 `SrcPatch` |
| `/` 斜杠命令面板与选区 Bubble Menu | 空块或段首/空白后键入 `/` 或点击 `+` 弹出可检索双列 `.autodown-slash-menu`（支持中英文/拼音首字母过滤、`ArrowUp`/`ArrowDown`/`Enter`/`Escape`，覆盖 12 类块）；选中可编辑片段内文字弹出 `.autodown-bubble-menu`（加粗 `Ctrl+B`、斜体 `Ctrl+I`、删除线、行内代码、高亮 `==`、链接 `Ctrl+K`），再次点击智能剥离标记 | `toggle_inline_mark_patch`（严格 UTF-8 字符边界校验与智能包裹/剥离） | 严禁跨块/跨受保护语法节点触发行内格式改写 |
| 交互式多类块无损编辑 | 任务清单/列表（复选框精确 1 字节 `[ ]` ↔ `[x]` 切换、项正文局部编辑、Enter 续项）、Callout 提示块（`NOTE`/`TIP`/`WARNING`/`IMPORTANT`/`CAUTION` 类型切换与正文编辑）、引用块、围栏代码块（顶部语言胶囊下拉 + 一键复制 + 正文编辑，保留围栏与行尾）、GFM 表格（单元格就地编辑、`+ 行`、`+ 列`，保留分隔行）、分割线 `hr` | `toggle_task_item_patch`（精确 1 字节补丁）及受保护块/版本/边界拒写守卫 | 仍未开放的复杂块（YAML、raw HTML、`$Ext(`、缩进代码、数学/Mermaid）诚实保留 `🔒 只读保护` |
| 跨模式单一撤销与 044 保存门 | 所有块操作复用 10 参 `rich-patch` 事件进入 `EditorStore.RichPatch` → CodeMirror 6 单笔隔离事务（`isolateHistory('full')`），块插入/移动/转换/勾选/删改均支持块态与源码态连续单步 `Ctrl+Z`/`Ctrl+Y` 撤销重做，保存统一走 PLAN-044 原子保存门 | `LosslessRichSession` 与 `invertPatches` 逐字节往返校验 | 绝不调用整文 `serialize()`；未编辑字节（BOM/YAML/CRLF/`[[双链]]`/raw HTML）逐字节 100% 恒等 |

**已知未覆盖限制（如实保留）**：
- 本轮在无头环境验证了 `@autodown/engine` Vitest（16/16）、`auto-ui-runtime` `plan059_` 原生内核单测（6/6）及无头 Chromium 端到端链路（3 案 83/83 断言 + 5 张视觉截图）与 PLAN-052 回归（4 案 223/223 断言）；原生 AV 桌面窗口实机交互与实时多人协同（CRDT）不在本计划范围。

### 1.15 Obsidian 知识库效率工作流：命令面板、编辑态 `[[`/`#` 自动补全、左右分屏、固定标签与 Properties 属性卡（PLAN-060 · SD-01）

> 状态：**已实现（T-01..T-03 完成，待独立复审）**。权威实现：`auto-jade` `src/front/{app,editor_store}.at` + `src/back/wsys.at` + `scripts/regen-vue.mjs`、`auto-ui` `crates/auto-ui-tools/src/vue.rs`（`codeEditorCaretContext` / `codeEditorCompleteRange` / `codeEditorScrollElement`）。
> 证据：`tests/default-editor/060/`（`node scripts/editor-check.mjs --plan 060`，3 案 71/71 断言，全案 `wallMs <= 2.4s`）、`auto-ui-tools` `plan060_editor_bridge_emits_caret_context_and_complete_range`（1/1）、PLAN-058 回归（4 案 112/112 断言）及视觉截图 `/home/zpm/autostack/plan-artifacts/plan-060/`。

| 能力 | Vue 轨（`app.at` / `editor_store.at` / `wsys.at` / `vm-natives.ts` / `editorBridge.ts`） | 原生内核 / 后端 | 约束 |
| --- | --- | --- | --- |
| `Ctrl+Shift+P` 统一命令面板 | `.jade-cmd-palette` 由 `Ctrl+Shift+P`、左侧 Ribbon 命令图标（`.jade-ribbon-cmd`）或视图菜单「命令面板」唤起，与 `Ctrl+P` 快速打开严格隔离；聚合 20 项高频工作区与编辑动作（专注模式、左右分屏、源码/块级富文本/阅读/预览切换、新建文档、今日笔记、排版、明暗主题、大纲、反链、历史、属性卡、插图、另存为、重置布局等），支持中英文/快捷键模糊匹配、`↑`/`↓`/`Enter` 执行、`Escape` 关闭并归还 `.cm-content` 焦点 | 同源 `app.at` 命令目录与聚焦归还链路 | 不与 `Ctrl+P` 冲突；取消/执行后焦点准确归还编辑器 |
| 编辑态 `[[` 双链（含 `#标题`/`^块`）与 `#标签` 实时自动补全 | `.jade-autocomplete` 经 `editorBridge.ts::codeEditorCaretContext` 光标锚定弹出；消费已缓存 `page_names`（按精确/前缀/子串/别名排序，零额外阻塞遍历）与 `tags_index`（行首或空白后 `#`）；`[[Target#` / `[[#` 复用 `@autodown/engine` `extractDocumentOutline` 提取标题与 `^block` 块锚点（优先读取已打开内存标签，其次只读 `/api/read_source`）；`Enter`/`Tab` 经 `codeEditorCompleteRange` 以单笔 `isolateHistory.of('full')` 原子事务替换并闭合 `]]`，单次 `Ctrl+Z` 完整撤销；`Escape` 取消且保留已键入文本 | `auto-ui-tools` `editorBridge.ts` 单测（`plan060_editor_bridge_emits_caret_context_and_complete_range`） | 零额外阻塞 I/O、零静默写盘、单步撤销可逆 |
| 左右分屏（Split Pane）与固定标签 | `Ctrl+\` / 顶栏「分屏」/ 视图菜单 / 命令面板开启 `.jade-split-pane`（1px `.jade-split-divider`），支持独立选页、阅读/源码视图切换与双向比例同步滚动（`.jade-split-sync-btn`），严格只读零写盘。标签右键菜单新增「固定标签 / 取消固定」，固定标签显示 Lucide `pin` 标记并免疫 `关闭其他标签` 与 `关闭右侧标签` | `editor_store.at` `TabTogglePin` + `CloseOtherTabs` / `CloseRightTabs` 固定守卫 | 打开/操作分屏与固定标签绝不改写任一用户文档或覆盖主缓冲 |
| 文档顶部结构化 Properties 属性卡 | `.jade-properties-card` 停靠于文档画布顶部（对齐 720px 舒适阅读行宽）；无 YAML frontmatter 的普通 `.md` 默认折叠不侵扰视野，有 frontmatter 自动展开；提供 `title` 编辑、`tags` 胶囊增删、`aliases` 胶囊增删与自定义只读键（如 `updated`/`status`）展示。编辑经 `buildLosslessFrontmatterReplacement` 仅替换 `[0, fmEnd)` frontmatter 区间并经 PLAN-044 `write_source_versioned` 保存，**正文（含 CRLF、末尾空行、双链、代码块）逐字节 100% 恒等** | `wsys.at` `page_fm_list` 扩展支持行内流式数组 `key: [a, b]`；保存统一走 PLAN-044 版本化写盘门 | 严禁改写正文任何字节；阅读模式严格只读 |
| 工作区检索算子（`path:` / `tag:` / 正则） | 搜索栏支持 `path:<前缀>` 目录过滤、`tag:<标签>`（联合 frontmatter 与行内 `#tag`）及 `.*` 正则开关（`.jade-search-regex-btn`）；非法正则（如 `[unclosed`）在 `.jade-search-error` 安全展示错误横幅且零崩溃 | `src/back/wsys.at::search_json` 原生支持 `path:` 与 `tag:` 算子组合过滤 | 兼容旧纯子串检索，零回归；非法正则零未捕获异常 |

**已知未覆盖限制（如实保留）**：
- 本轮在无头环境完成 `auto-ui-tools` 单元测试（1/1）、无头 Chromium 全链（3 案 71/71 断言 + 6 张 Dark/Light 视觉截图）与 PLAN-058 回归（4 案 112/112 断言）；原生 AV 桌面窗口实机交互与图谱/Canvas/多 Vault 切换留待后续批次。

### 1.16 出版能力消费口（`publishing.fpack/1`）、优雅降级与 `JadeEditor Brick` 双向块定位（PLAN-061 · SD-02）

> 状态：**已实现（T-01..T-03 完成，待独立复审）**。权威实现：`auto-jade` `src/back/publishing.at` + `src/back/api.at`、`src/front/{publish_panel,jade_editor_brick,pkm_util,editor_store,app}.at`、`src/front/bricks/*.json`、`scripts/{regen-vue,pub-service-bridge}.mjs`。
> 证据：`tests/default-editor/061/`（`node scripts/editor-check.mjs --plan 061`，3 案 99/99 断言，全案 `wallMs <= 6.4s`）、PLAN-060 回归（3 案 71/71）、PLAN-059 回归（3 案 83/83）及视觉截图 `/home/zpm/autostack/plan-artifacts/plan-061/`。

| 能力 | Vue 轨（`PublishPanel` / `JadeEditorBrickBar` / `vm-natives.ts`） | 生成 Rust 后端（`src/back/publishing.at`） | 约束 |
| --- | --- | --- | --- |
| 出版能力按需发现与优雅降级 | `文件 → 出版级导出…` 与 `Ctrl+Shift+P` 唤起 `.jade-publish-dialog` 时惰性请求 `GET /api/pub_status`（冷启动零请求）；已连接态显示绿色胶囊与 5 类模板卡片及纸张/栏数/字号/格式控件；不可用态显示琥珀色降级卡、真实禁用「开始出版导出」钮并在面板内提供「导出原文副本」（`ExportCopy`）与「打印预览」（`window.print()`）；`Escape` 关闭并归还 `.cm-content` 焦点 | `GET /api/pub_status` 纯读探测 `AUTO_JADE_PUB_PROVIDER` / `AUTO_JADE_PUB_URL`（Tokio 安全 `http.post_json` 探活）与本地伴随路径，绝不伪报可用、零写盘 | 不入冷启动路径；不可用态零崩溃、零写盘 |
| 脏快照只读出版导出与精排交接 | 导出直接传活动内存缓冲 `active_body`（支持未保存脏稿），展示产物路径/字节数/SHA-256 回执或错误诊断；「在 AutoPub 中深入精排」展示 `publishing.fpack/1` 交接载荷与 `PLAN-044 expected_version` 护栏 | `POST /api/pub_export` 先校验提供方/模板/纸张/栏数/字号/格式与输出路径（拒 `..` 穿越、拒覆盖 `.ad`/`.md` 源文件），在隔离临时目录同时暂存输入快照与输出产物，校验非空与 SHA-256 后才建 `out_parent` 并落位，失败零新建空目录且不损坏既有文件；`POST /api/pub_handoff` 纯读计算 `base_dir` 与冲突守卫；`scripts/pub-service-bridge.mjs` 独立校验参数/路径/仅 PDF 诚实拒写与 `base_dir` 相对资源暂存 | 源文档磁盘字节 100% 恒等；失败与越界零写入、零残留 |
| `JadeEditor Brick` 契约与双向 `RevealBlockId` | 交付 `src/front/bricks/{jade-editor.brick.json,publish-export.brick.json,publishing-ape-contrib.json}`（APE 权限最小集 `document.read-snapshot` + `publishing.export`）并拆出 `pkm_util.at`（`app.at` 9885→9658 行）；`window.__autoJadeEditorBrick` 暴露 `getContract`/`getSnapshot`/`revealBlockId`/`setMode`/`focus`，`revealBlockId` 在源码与块级富文本模式下按 `[data-byte-start, data-byte-end]`（兼容多行段落末尾 `^anchor`）与 `data-block-id` 真实滚入视口并触发 1.5s `.jade-block-pulse` 脉冲与 `JadeEditorBrickBar` 提示条 | 零后端写请求 | 双向定位零改写正文、零 `active_rev` 递增、零写盘 |

**已知未覆盖限制（如实保留）**：
- `auto-lang`（`38a98df708`）的 `auto_host_runtime::a2r_std` 暂未导出 `process::spawn` / `shell::exec`，本地 CLI 原型需通过随仓 `scripts/pub-service-bridge.mjs` 暴露为 `publishing.fpack/1` 本地服务；原生 AV 桌面窗口交互与 `auto-pub` 主应用仓库侧宿主挂载留待后续联调。

### 1.17 可操作知识图谱（全局 + 右栏局部星图）、聚类筛选与幽灵节点建页入口（PLAN-062 · SD-01）

> 状态：**已实现（T-01..T-03 完成，待独立复审）**。权威实现：`auto-jade` `src/front/{graph_panel,editor_store,pkm_util,app}.at` + `scripts/{knowledge-graph-client.ts,regen-vue.mjs}`。
> 证据：`tests/default-editor/062/`（`node scripts/editor-check.mjs --plan 062`，2 案 61/61 断言，全案 `wallMs <= 4.2s`，200 节点确定性力导向布局 `9.2 ms`）、PLAN-060 回归（3 案 71/71）、PLAN-061 回归（3 案 119/119）及视觉截图 `/home/zpm/autostack/plan-artifacts/plan-062/`。

| 能力 | Vue 轨（`GraphGlobalOverlay` / `GraphLocalPanel` / `knowledge-graph.ts`） | 数据源与后端契约 | 约束 |
| --- | --- | --- | --- |
| 全局知识图谱浮层（`.jade-graph-global`） | `Ctrl+G`、左侧 Ribbon 图谱图标（`.jade-ribbon-graph`）、视图菜单「知识图谱」与 `Ctrl+Shift+P`「打开知识图谱」唤起，挂载于中心区（不卸载底层 `.cm-content` 编辑器）；顶部紧凑控制条提供图内搜索框（`.jade-graph-search`）、聚类着色（`按目录`/`按标签`/`按格式`：`.ad` indigo vs `.md` emerald）、开关胶囊（`显示孤页`/`显示悬空节点`/`显示标签`）、实时统计摘要（`N 节点 · M 连接 · K 孤页 · G 悬空`）、可点击核心枢纽胶囊（`.jade-graph-top-hub`）、簇色图例、居中复位与关闭钮；`Escape` 退出并归还 `.cm-content` 焦点（模态建页确认优先） | 仅消费既有只读 `GET /api/link_index?path=&depth=8` 与 `GET /api/tags_index?path=&depth=8` | 零外网请求、零新后端写接口、零文档写盘、零 `active_rev` 递增 |
| 交互式确定性力导向 SVG 引擎（`.jade-graph-svg`） | 基于 `Float64Array` 确定性黄金角初值 + Fruchterman-Reingold/Hooke 弹簧-斥力布局（≤90 迭代，200 节点实测 `9.2 ms`）；支持滚轮以指针为中心缩放（`0.35..3.2`）、背景拖拽平移、节点拖拽实时更新相连有向边；节点半径按度数缩放（`5.5..14px`）；悬停任意节点高亮 1 跳邻域与直连边、弱化非邻节点（`opacity: 0.2`）并弹出 `.jade-graph-tooltip` 浮卡（标题、路径或 `悬空未建页 · 点击创建`、入链/出链数与标签胶囊） | 纯前端内存计算 | 确定性坐标保证测试与截图稳定，缩放/平移/拖拽/筛选全程零写盘 |
| 右栏局部星图（`.jade-graph-local`） | 右侧「当前文档工具」新增第四页签「图谱」（与大纲/反链/历史并列；切至图谱不触发偏好落盘）；以当前活动文档为中心节点高亮光环，支持 `1 跳` / `2 跳` 无向 BFS 邻域深度实时切换、切页自动重中心同步、`复位` 与 `展开全局` 跳转，无打开文档或单文件模式展示友好空态 | 复用已缓存全图内存模型，切页/切跳数零重复网络遍历 | 零文档写盘、零 `active_rev` 递增 |
| 悬空幽灵节点安全建页 | 虚线圆 + `+` 徽标呈现未解析悬空目标；点击不直接写盘，统一路由至 `App.ActGraphCreateGhost` → `CreateClick` → 既有 `CreateConfirm` 安全建页弹层（取消零写盘；确认走安全 `create_document` 后刷新图谱索引使幽灵节点转为实心并可打开） | 复用既有 `create_document` 与 `CreateConfirm` 门链 | 绝不绕过确认弹层静默建页 |

**已知未覆盖限制（如实保留）**：
- 本轮在无头 Chromium + 编译 Rust 后端环境完成全链验证（2 案 61/61 断言 + 200 节点布局基准 + 3 张明暗视觉截图）与 PLAN-060/061 回归；原生 AV 桌面窗口（Iced）的 Canvas 图谱渲染留待后续独立计划评估。

### 1.18 AutoBase 本地可编辑多维数据库视图（表格 / 看板 / 画廊）与独立视图持久化（PLAN-063 · SD-01）

> 状态：**已实现（T-01..T-03 完成，待独立复审）**。权威实现：`auto-jade` `src/back/{base,api}.at`、`src/front/{base_panel,editor_store,pkm_util,app}.at`、`scripts/{autobase-client.ts,regen-vue.mjs}`。
> 证据：`tests/default-editor/063/`（`node scripts/editor-check.mjs --plan 063`，2 案 88/88 断言：`063-v01` 60/60 断言 `248 ms`，`063-v02` 28/28 断言 `5728 ms`，全案 `wallMs <= 10s`）、PLAN-062/061 回归及明暗视觉截图 `/home/zpm/autostack/plan-artifacts/plan-063/`。

| 能力 | Vue 轨（`BaseOverlay` / `autobase.ts` / `EditorStore`） | 后端契约（`src/back/base.at` + `api.at`） | 约束 |
| --- | --- | --- | --- |
| 三视图一键切换与全局入口（`.jade-base-overlay`） | 左侧 Ribbon「数据库」图标（`.jade-ribbon-base`）、`Ctrl+Shift+K`、视图菜单「AutoBase 数据库」与 `Ctrl+Shift+P`「打开 AutoBase 数据库」唤起主区浮层（不卸载底层编辑器；顶部含「仅更新 Frontmatter · 正文逐字节无损」徽章与刷新/关闭钮）；`Escape` 优先取消内联编辑表单，否则关闭浮层并归还焦点至 `.cm-content` | `GET /api/base_query` 纯只读扫描工作区 `.md`/`.ad`（复用 `document_catalog` 同源目录遍历，自动排除 `.trash`/`.auto-jade`/点目录），提取 `path`/`folder`/`fmt`/`size`/`mtime`/`expected_version`/`title`（YAML `title`→首 H1→stem）/`status`/`priority`/`tags`/`aliases`/`updated`/`custom_props`/`excerpt` | 查询阶段严格零写盘；零外部联网 |
| 表格视图原地编辑与多维筛选排序（`.jade-base-table`） | 含 `标题`（点击打开 + 铅笔内联改 `title`）、`状态`（彩色胶囊下拉）、`优先级`（`P0`/`P1`/`P2`/`无`）、`标签`（胶囊增删）、`目录`、`格式`、`操作`；支持目录/状态/标签/关键字筛选与点击列头切换升降序；编辑即携带 `expected_version` 调 `/api/base_patch_prop` | `POST /api/base_patch_prop` 校验工作区路径边界与 PLAN-044 `expected_version`，仅改写 `[0, fmEnd)` YAML Frontmatter（正文 100% 逐字节恒等），经 `write_source_versioned_impl` 原子落盘 | 打开且未保存脏标签由前端守卫直接拒绝写回（零写盘）；打开且干净标签自动经 `BaseSyncCleanTab` 同步缓冲与 `disk_version` 不串脏 |
| 看板拖拽换列与列内排他新建（`.jade-base-kanban`） | 按 `status` 分组（`待办`、`进行中`、`已完成` + 自动收纳工作区自定义状态 + `未分类`）；支持 HTML5 拖拽（`draggable`/`dragstart`/`dragover`/`drop`）跨列写回 `status` 与卡片快捷状态下拉；每列底部 `+ 新建文档` 经 PLAN-044 `write_source_versioned(..., "create")` 排他建档并预填列 `status` 与当前筛选标签 | 拖拽写回走 `/api/base_patch_prop`；排他建档复用 `/api/write_source_versioned`（`mode = "create"`，同名已存在拒绝覆盖） | 拖拽跨列正文逐字节恒等；同名不覆盖 |
| 画廊视觉卡片视图（`.jade-base-gallery`） | 响应式卡片网格展示状态色带、状态/优先级胶囊、标题、两行正文摘要、标签胶囊与目录路径，点击卡片关闭浮层并打开对应文档 | 复用 `/api/base_query` 内存数据 | 零写盘 |
| 独立视图配置持久化与损坏回退 | 视图模式（`table`/`kanban`/`gallery`）、目录/状态/标签/搜索筛选及排序字段/方向随操作持久化并在刷新/重开后恢复 | `GET/POST /api/base_views_{get,set}` 独占写入 `<user_data_dir>/base-views.json`（缺失纯读返默认零建档；JSON 损坏/截断安全回退默认并附诊断标记） | 严格与用户文档目录、`.auto-jade/` 隔离，零文档目录污染 |

**已知未覆盖限制（如实保留）**：
- 本轮在编译 Rust 后端与无头 Chromium 环境下完成全链验证与明暗双主题截图验收；原生 AV 桌面窗口（Iced）的看板拖拽视图留待后续批次评估。

### 1.19 智能模板引擎、今日笔记自动套用与独立书签系统（PLAN-064 · SD-02）

> 状态：**已实现（T-01..T-03 完成，待独立复审）**。权威实现：`auto-jade` `src/back/{templates_bookmarks,api,layout_prefs}.at`、`src/front/{template_bookmarks_panel,editor_store,pkm_util,app}.at`、`scripts/{transclusion-templates-client.ts,regen-vue.mjs}`。
> 证据：`tests/default-editor/064/`（`node scripts/editor-check.mjs --plan 064`，2 案全通过且每案 `wallMs <= 10s`）及明暗视觉截图 `/home/zpm/autostack/plan-artifacts/plan-064/`。

| 能力 | Vue 轨（`TemplateModal` / `BookmarksPanel` / `transclusion-templates.ts`） | 后端契约（`src/back/templates_bookmarks.at` + `api.at`） | 约束 |
| --- | --- | --- | --- |
| 智能模板选择弹层（`.jade-template-modal`） | `Ctrl+Shift+P`（「插入模板…」「从模板新建文档…」）、`Ctrl+Shift+T` 与文件菜单唤起；支持即时搜索、键盘上下选择、工作区模板（`工作区` 徽章）与内置模板（`会议纪要`、`架构 RFC`、`每日复盘`）同表呈现、实时展示 `{{date}}`/`{{time}}`/`{{title}}`/`{{folder}}` 变量预览胶囊与渲染预览；`Escape` 关闭并归还 `.cm-content` 焦点 | `GET /api/templates_list` 纯只读扫描工作区 `templates/`（仅 `.ad`/`.md`，拒软链、路径穿越与非 UTF-8）并合并内置模板；`POST /api/template_render` 纯函数展开 `{{date}}`（`YYYY-MM-DD`）、`{{time}}`（`HH:mm`）、`{{title}}`、`{{folder}}` | 列表与渲染阶段严格零写盘 |
| 单步撤销插入与排他新建文档 | 打开弹层前捕获编辑器选区/光标；「插入当前光标」在只读/预览态诚实拒绝并提示，源码态经 `codeEditorCompleteRange`（CM6 `isolateHistory.of('full')`）单笔插入，**一次 `Ctrl+Z` 整体撤销**；「从模板新建文档」调用 PLAN-044 `write_source_versioned(..., "create")` 排他建档，遇同名冲突拒绝覆盖并明示提示 | 复用 PLAN-044 `POST /api/write_source_versioned`（`mode = "create"`）原子排他建档 | 单步可撤销；绝不覆盖已有同名文档 |
| 今日笔记自动套用模板 | 既有「今日笔记」（`Ctrl+Alt+N` / Ribbon / 菜单 / 命令面板）无感接入 | `POST /api/daily_note`（`daily_note_with_template_impl`）排他新建今日文档：若今日文档已存在则直接返回原路径零改写；若不存在且工作区 `templates/daily.ad` 或 `templates/daily.md` 有效存在，自动展开变量作为初始正文，否则沿用默认模板 | 严格排他新建，绝不覆写既有今日笔记 |
| 独立书签系统（Bookmarks） | 左栏新增 `★ 书签` 页签（`.jade-sidebar-tab-bookmarks`）与 Ribbon 星标入口，编辑器顶栏提供 `.jade-bookmark-star` 一键收藏/取消当前文档，右栏大纲每条标题提供 `.jade-outline-bookmark-btn` 收藏 `#Heading` 章节锚点；点击书签即开页并定位到对应锚点，悬停 `×` 移除，刷新后完整恢复 | `GET/POST /api/bookmarks_{get,set}` 独占写入 `<user_data_dir>/bookmarks.json`；缺失纯读返空列表零建档；保存严格校验路径（拒绝 `..` 穿越与绝对路径）；JSON 损坏或截断安全回退空列表并附 `corrupt: true` 与诊断文案 | 与用户文档目录及 `.auto-jade/` 严格隔离，零文档写入与工作区污染 |

**已知未覆盖限制（如实保留）**：
- 本轮在编译 Rust 后端与无头 Chromium 环境下完成全链验证与明暗双主题截图验收；原生 AV 桌面窗口（Iced）的转嵌渲染卡片与模板弹层留待后续批次评估。

### 1.20 本地优先 AI 知识副驾驶、`auto-ai` `aaid` ACS 消费口、1 跳邻域透明上下文与离线回退（PLAN-065 · SD-01）

> 状态：**已实现（T-01..T-03 完成，待独立复审）**。权威实现：`auto-jade` `src/back/{ai_copilot,api,layout_prefs}.at`、`src/front/{ai_panel,editor_store,pkm_util,app}.at`、`src/front/bricks/ai-copilot-ape-contrib.json`、`scripts/{ai-copilot-client.ts,regen-vue.mjs}`。
> 证据：`tests/default-editor/065/`（`node scripts/editor-check.mjs --plan 065`，2 案全通过且每案 `wallMs <= 10s`）、PLAN-063/064 回归及明暗双主题视觉截图 `/home/zpm/autostack/plan-artifacts/plan-065/`。

| 能力 | Vue 轨（`AiCopilotPanel` / `ai-copilot.ts`） | 后端契约（`src/back/ai_copilot.at` + `api.at`） | 约束 |
| --- | --- | --- | --- |
| AutoAI `aaid` ACS 消费口与按需惰性发现 | 右栏新增第五页签 `AI`（`.jade-right-tab-ai`），支持 `Ctrl+Shift+I`、左侧 Ribbon 图标（`.jade-ribbon-ai`）、视图菜单与 `Ctrl+Shift+P`「打开 AI 知识副驾驶」唤起；顶部展示 `AutoAI 已连接 · <model>` / `离线本地模式` 状态胶囊与手动刷新钮；冷启动绝不探测 `/api/ai_status` | `GET /api/ai_status` 纯读校验 `AUTO_JADE_AI_URL`（支持 `none`/`disabled` 显式关闭，默认 `http://127.0.0.1:17654`），严格限定回环地址后探测 `/v1/status` 与 `/v1/models`；`src/front/bricks/ai-copilot-ape-contrib.json` 声明最小权限 `document.read-snapshot` + `ai.complete`（禁止直写源） | 零 API Key 托管、冷启动零探测、非回环 URL 零出网拦截、全程零写盘 |
| 1 跳邻域透明上下文与引用跳源 | 顶部提供「当前文档」/「`+1跳邻域`」显式切换与字符预算统计；`.jade-ai-context-sources` 与回答卡 `.jade-ai-answer-card` 展示可点击 `[1]` / `[2]` 来源徽章，点击直接调用 `OpenLink` 跳转至对应文档 | `POST /api/ai_assist` 纯只读经 `collect_documents_in_tree` + `fs.canonical` 工作区边界校验提取当前文档 `[1]` 与至多 4 篇 1 跳出链/反链邻域 `[2..5]`，按预算截断后返回完整 `context_sources` 清单 | 零 `.auto-jade/index.cache` 写盘，跳过越界/软链/非 UTF-8 文件 |
| Canonical `aaid` 协议与离线本地确定性回退 | 快捷动作胶囊（`摘要`、`润色`、`行动项`、`推荐标签`）+ 问答输入框（`Enter` 发送、`Escape` 归还 `.cm-content` 焦点）；断连或禁用时清晰标注离线本地模式且全部动作继续可用 | `aaid` 可达时向 `POST <base>/v1/chat/completions` 发送标准 `CompletionRequest`（`messages[0].content[0] = {"type":"text","text":"..."}`，`stream: false`），兼容解析块数组与纯串 `content`；不可达/禁用/拦截时走纯本地确定性分析器覆盖 5 类动作 | 全程严格零磁盘写入，离线零外网请求 |
| 行级 LCS Diff 审查、单步撤销应用与无损 FM 标签 | 凡返回 `proposed_text` 均以 LCS 行级 Diff 渲染 `.jade-ai-diff-card`（红删 `.jade-ai-diff-del` / 绿增 `.jade-ai-diff-add` + `基准 rev N`）；提供「应用到编辑区（单步撤销）」（CM6 `completeRange(..., true)` 隔离事务，一次 `Ctrl+Z` 完整还原）、「另存为新笔记」（PLAN-044 排他新建）、「复制」与「`+ 追加标签（无损 FM）`」（复用 PLAN-063 `/api/base_patch_prop` + `BaseSyncCleanTab`） | 复用 PLAN-044 `/api/write_source_versioned(..., "create")` 与 PLAN-063 `/api/base_patch_prop`（带 `expected_version`） | 绝不自动覆写正文或磁盘；修订漂移/只读态/脏标签均显式拒绝并告警 |

**已知未覆盖限制（如实保留）**：
- 本轮在编译 Rust 后端、本地 mock `aaid` 守护进程与无头 Chromium 环境下完成全链验证与明暗双主题截图验收；原生 AV 桌面窗口（Iced）的 AI 副驾驶右栏面板留待后续批次评估；SSE 流式逐字输出与真实多模型链路切换留待后续扩展。

### 1.21 AutoCanvas 无限空间白板（JSON Canvas 1.0）、图谱一键入画布与思考卡转独立笔记（PLAN-066 · SD-01）

> 状态：**已实现（T-01..T-03 完成，待独立复审）**。权威实现：`auto-jade` `src/back/{canvas,api}.at`、`src/front/{canvas_panel,editor_store,pkm_util,app}.at`、`scripts/{autocanvas-client.ts,regen-vue.mjs}`。
> 证据：`tests/default-editor/066/`（`node scripts/editor-check.mjs --plan 066`，2 案全通过且每案 `wallMs <= 10s`）、PLAN-064/065 回归及明暗双主题视觉截图 `/home/zpm/autostack/plan-artifacts/plan-066/`。

| 能力 | Vue 轨（`CanvasOverlay` / `autocanvas.ts`） | 后端契约（`src/back/canvas.at` + `api.at`） | 约束 |
| --- | --- | --- | --- |
| 开放 JSON Canvas 1.0（`*.canvas`）一等支持 | 左侧 Ribbon 白板图标（`.jade-ribbon-canvas`）、`Ctrl+Shift+C`、视图菜单「AutoCanvas 白板」与 `Ctrl+Shift+P`「打开 AutoCanvas 白板」唤起主区浮层（不卸载编辑器）；顶部悬浮工具栏支持 `.canvas` 文件切换（绿点已存 / 琥珀点脏标 / 红点损坏）、`+ 新建白板` 排他创建、手动保存与 `Ctrl+S`；完整保留标准 `{ nodes, edges }` 及顶层/节点/连线级未知扩展字段 | `GET /api/canvas_list`（纯读递归扫描工作区 `*.canvas`，排除隐藏目录、符号链接与非 UTF-8 文件，零写盘）；`POST /api/canvas_read`（返回原文、`expected_version` 与 `corrupt` 校验态）；`POST /api/canvas_save`（`mode="create"` 排他创建 / `mode="replace"` 版本化原子替换） | 零静默覆写损坏 JSON；版本冲突与重名排他新建一律零写盘拒绝 |
| 无限点阵交互画布、分组/文本/文档卡与有向连线 | 点阵无限画布支持拖拽平移、滚轮缩放（`25%..250%`）、右下角实时小地图与 `- 100% + 居中` 控件；支持 `group` 分组框（双击重命名、拖拽与缩放）、`text` 思考卡（6 色阶顶栏、XSS 安全 Markdown 预览、双击原地编辑、选中悬浮迷你条）、`file` 关联文档卡（优先直读内存脏缓冲并展示 `● 实时同步`，未开文档回落 `/api/read_source`，点击 `↗` 跳转源文档）；4 方位端口拖出平滑三次贝塞尔有向箭头连线，支持编辑连线标签与 6 色阶 | 复用 `GET /api/page_names` 与只读 `POST /api/read_source`；所有渲染内容经 HTML 转义杜绝 XSS | 画布内独立 `Ctrl+Z` / `Ctrl+Y` 撤销重做栈；`Escape` 逐层关闭弹窗/退出编辑/取消选中后关闭白板并归还焦点至 `.cm-content` |
| 图谱一键入画布与思考卡转独立 `.ad` 笔记 | 工具栏「从 1 跳图谱导入」读取当前文档及 1 跳出链/反链邻居，径向自动排布 `file` 卡片与有向连线并自动去重；选中 `text` 卡点击「转为独立笔记 `.ad`」经排他创建落盘新文档，并原地无损替换为指向该 `.ad` 的 `file` 卡片（保留节点坐标、尺寸、配色、连线与扩展字段） | 复用只读 `GET /api/link_index` 与 PLAN-044 `POST /api/write_source_versioned(..., "create")` | 卡片转笔记遇同名碰撞安全拒绝零覆盖；1 跳导入绝不重复叠加既有文档卡 |

**已知未覆盖限制（如实保留）**：
- 本轮在编译 Rust 后端与无头 Chromium 环境下完成全链验证与明暗双主题截图验收；原生 AV 桌面窗口（Iced）的 AutoCanvas 空间白板留待后续批次评估。

### 1.22 周期日历 / 周记面板与知识库健康巡检中心（PLAN-067 · SD-02）

> 状态：**已实现（T-01..T-03 完成，待独立复审）**。权威实现：`auto-jade` `src/back/{vault_health,api,templates_bookmarks,wsys}.at`、`src/front/{health_calendar_panel,editor_store,pkm_util,app}.at`、`scripts/{health-calendar-client.ts,regen-vue.mjs}`。
> 证据：`tests/default-editor/067/`（`node scripts/editor-check.mjs --plan 067`，2 案全通过且每案 `wallMs <= 10s`）、PLAN-065/066 回归及明暗双主题视觉截图 `/home/zpm/autostack/plan-artifacts/plan-067/`。

| 能力 | Vue 轨（`HealthOverlay` / `CalendarPopover` / `UnlinkedMentionsHost` / `health-calendar.ts`） | 后端契约（`src/back/vault_health.at` + `api.at`） | 约束 |
| --- | --- | --- | --- |
| 周期日历与周记面板（`.jade-calendar-popover`） | 左侧 Ribbon 日历图标（`.jade-ribbon-calendar`）、`Ctrl+Shift+D`、视图菜单「周期日历」与 `Ctrl+Shift+P`「打开周期日历」唤起交互月历（`YYYY年 M月`、上下月、`今天`、周一至周日网格）；已有日记日期显示翠绿圆点（`.jade-cal-has-note`），今日靛蓝高亮；点击任意日期打开或排他新建 `daily/YYYY-MM-DD.ad`，底部「本周复盘（`YYYY-Www`）」钮（`.jade-cal-weekly-btn`）打开或排他新建周记；点外区域或 `Escape` 关闭并归还焦点至 `.cm-content` | `GET /api/calendar_overview` 纯只读扫描 `daily/` 返回 `daily_dates`、`weekly_notes`、`today` 与 ISO 8601 `current_week`；`POST /api/periodic_note` 严格校验 `YYYY-MM-DD`（含闰年/月天数）与 `YYYY-Www`（`01..53`），已存在直接返回既有路径绝不覆盖，不存在时套用 `templates/{daily,weekly}.{ad,md}`（复用 `tb_expand_vars`）并经 PLAN-044 `mode="create"` 排他落盘 | 非法日期/周次与路径穿越零写盘拒绝；已有周期笔记绝不覆盖 |
| 知识库健康巡检中心（`.jade-health-overlay`） | 左侧 Ribbon 护盾图标（`.jade-ribbon-health`）、视图菜单「知识库健康巡检」与 `Ctrl+Shift+P`「知识库健康巡检」唤起主区仪表盘（不卸载编辑器）；顶部展示环形健康度评分（`N 分`）、4 项指标卡片（`悬空断链` / `孤立文档` / `缺失属性` / `重名歧义`）、筛选胶囊与可操作治理列表：断链「一键安全建页」复用 `CreateConfirm`（取消零写、确认安全建页并实时刷新）、孤页「打开文档」（含可选推荐关联）、缺属性「在 AutoBase 补齐」（直达 PLAN-063）与重名路径胶囊；`Escape` 在关闭嵌套弹窗后关闭仪表盘并归还 `.cm-content` 焦点 | `GET /api/vault_health` 纯只读扫描工作区合法非软链 UTF-8 `.md`/`.ad`，跳过代码块/行内代码统计 `broken_links`、`orphan_docs`、`missing_meta_docs`、`ambiguous_names` 与确定性 `0..100` `health_score` | 巡检全程严格零写盘；排除点目录、符号链接与非 UTF-8 文件 |
| 未链接提及一键转双链（`.jade-unlinked-mentions`） | 挂载于右栏「反链」页签下方，随活动文档切换自动刷新；展示来源路径、行号、HTML 转义高亮上下文与「转为双链」钮（`.jade-link-mention-btn`）；脏标签拦截提示与干净标签无脏同步 | `POST /api/unlinked_mentions` 纯读精确 UTF-8 字节区间；`POST /api/link_mention` 四重安全核验 + 逐字节无损单区间替换 + PLAN-044 原子落盘 | 其余字节（BOM/CRLF/Frontmatter/末尾换行）100% 恒等；脏标签零写盘 |

**已知未覆盖限制（如实保留）**：
- 本轮在编译 Rust 后端与无头 Chromium 环境下完成全链验证与明暗双主题截图验收；原生 AV 桌面窗口（Iced）的日历与健康巡检面板留待后续批次评估。

### 1.23 高级检索（BM25 + 结构化算子）与跨文件预览式安全批量替换工作台（PLAN-068 · SD-02）

> 状态：**已实现（T-01..T-03 完成，待独立复审）**。权威实现：`auto-jade` `src/back/{hybrid_search,api}.at`、`src/front/{hybrid_search_panel,editor_store,pkm_util,app}.at`、`scripts/{hybrid-search-client.ts,regen-vue.mjs}`。
> 证据：`tests/default-editor/068/`（`AUTO_JADE_068_PORT=9687 AUTO_JADE_068_FRONT_PORT=6881 node scripts/editor-check.mjs --plan 068`，2 案全通过且每案 `wallMs <= 10s`）、PLAN-067 与 AutoLookup `058` 回归及明暗双主题视觉截图 `/home/zpm/autostack/plan-artifacts/plan-068/`。

| 能力 | Vue 轨（`HybridSearchModal` / `hybrid-search.ts`） | 后端契约（`src/back/hybrid_search.at` + `api.at`） | 约束 |
| --- | --- | --- | --- |
| 统一悬浮双模工作台（`.jade-hybrid-modal`） | 支持 `Ctrl+Shift+H`、左侧 Ribbon 图标（`.jade-ribbon-hybrid-search`）、视图菜单「高级检索与批量替换」与 `Ctrl+Shift+P`「高级检索与跨文件批量替换」唤起；不卸载编辑器，顶栏支持 `智能检索 (BM25)` / `跨文件替换` 双模切换，`Escape` 或点击遮罩关闭并归还焦点至 `.cm-content` | 独立状态 `hybrid_open` 挂载于主区浮层，与 `src/back/knowledge.at`（`/api/knowledge-provider/1/*`）零冲突并存 | 全程不丢失编辑区光标与撤销栈 |
| 智能检索（BM25 + 快捷算子胶囊 + 点击跳精确行） | 查询框 + 9 类快捷算子胶囊（`status:`、`tag:`、`path:`、`priority:`、`ext:ad`、`has:tasks`、`has:links`、`"短语"`、`-排除`）+ 排序切换（`相关性 BM25` / `标题` / `路径`）；结果卡展示 BM25 评分徽章、状态/优先级/标签胶囊与至多 3 处 HTML 转义高亮命中片段（`.jade-hs-hit`），点击命中直接开页并定位脉冲至精确源码行 | `POST /api/hybrid_search` 纯只读多字段 BM25 相关性排序与精确 UTF-8 字节命中片段 | 纯只读零写盘；所有摘要与标题均经 HTML 转义杜绝 XSS |
| 跨文件预览式安全批量替换 | 提供「查找」「替换为」「可选范围过滤」输入框与「跳过 Frontmatter 与代码块」（默认勾选）、「区分大小写」开关；「生成替换预览」列出命中文件、逐文件勾选框及红删（`-`）/绿增（`+`）HTML 转义 Diff 对照；自动检测 `EditorStore.tabs` 中 `dirty === true` 文档并禁选加琥珀守卫徽章（`.jade-hs-dirty-guard`）；提交后通过 `store.BaseSyncCleanTab` 无脏同步干净打开标签并展示汇总回执 | `POST /api/workspace_replace_plan`（纯只读计划 + PLAN-044 `expected_version`）与 `POST /api/workspace_replace_commit`（四重安全校验 + 逆序精确 UTF-8 字节拼接 + PLAN-044 原子替换） | 预览零写盘；脏标签自动保护零写盘；干净打开标签同步后保持 `dirty === false` |

**已知未覆盖限制（如实保留）**：
- 本轮在编译 Rust 后端与无头 Chromium 环境下完成全链验证与明暗双主题截图验收；原生 AV 桌面窗口（Iced）的高级检索与跨文件批量替换浮层留待后续批次评估；跨行多行正则替换留待后续扩展。

### 1.24 AutoTasks 全局待办任务中心、筛选分组与今日快速收集（PLAN-069 · SD-01）

> 状态：**已交付（Vue 轨 + 生成 Rust 后端，T-01..T-03 完成）**。权威实现：`auto-jade` `src/back/tasks.at` + `src/back/api.at`、`src/front/tasks_panel.at`、`scripts/autotasks-client.ts`、`src/front/{app,editor_store,pkm_util}.at` 与 `scripts/regen-vue.mjs`。验证：`tests/default-editor/069/`（`069-v01-tasks-backend-one-byte-toggle`、`069-v02-autotasks-hub-vue`）。

| 能力 | Vue 轨（`TasksOverlay` / `autotasks.ts`） | 后端契约（`src/back/tasks.at` + `api.at`） | 约束 |
| --- | --- | --- | --- |
| AutoTasks 主区待办工作台（`.jade-tasks-overlay`） | 支持左侧 Ribbon 勾选方块图标（`.jade-ribbon-tasks`）、`Ctrl+Shift+L`、视图菜单「AutoTasks 全局待办」与 `Ctrl+Shift+P`「打开 AutoTasks 全局待办任务」唤起；不卸载编辑器，顶栏展示 `1 字节无损写回 · 零锁定纯文本` 徽章与 4 项实时 KPI 胶囊（`待办 N` / `今日到期 N` / `已逾期 N` / `完成率 P%`）；`Escape` 或关闭钮退回编辑区并归还焦点至 `.cm-content` | `GET /api/tasks_query` 纯只读扫描工作区合法 `.md`/`.ad` 文件中的标准任务行（支持缩进、引用前缀 `> `、`-`/`*`/`+`/`1.` 列表符与 `[ ]`/`[x]`/`[X]`），跳过 Frontmatter 与围栏代码块，解析截止日期、优先级与 `#tag` 并回传 `marker_byte_offset` 与 `expected_version` | 全程纯只读零写盘；与 `BaseOverlay`/`GraphGlobalOverlay`/`CanvasOverlay`/`HealthOverlay` 互斥展开 |
| 多维分栏筛选、按文档分组与跳源精确行 | 提供 6 分栏（`全部待办` / `今日到期` / `已逾期` / `高优先级` / `按文档分组` / `已完成`）与实时关键词搜索（`搜索任务...`）；任务卡展示截止日期胶囊（逾期玫瑰红 / 正常靛蓝）、优先级胶囊（`P0`/`P1`/`P2`）、`#tag` 标签与可点击源位置（`filename:line ↗`），点击直接关闭浮层并定位脉冲至精确源码行 | 后端返回精确 1-based `line` 与 `marker_byte_offset`，前端经 UTF-8→UTF-16 换算定位源码行 | 所有任务正文、文档标题、标签与路径均经严格 HTML 转义杜绝 XSS |
| 1 字节原地勾选写回与今日快速收集 | 点击任务复选框前先校验 `EditorStore.tabs`：脏标签自动禁用复选框并展示琥珀徽章 `.jade-task-dirty-badge`（零写盘）；干净文档调用 `/api/task_toggle` 后展示 `已同步 1 字节` 并经 `store.BaseSyncCleanTab` 无脏同步打开标签；顶部 `.jade-tasks-quick-add` 支持输入待办、选择截止日期（无截止/今天/明天/自定义）与优先级（`P0`/`P1`/`P2`）并回车快速追加至今日笔记（今日笔记脏时展示 `.jade-tasks-dirty-guard` 拒写） | `POST /api/task_toggle`（四重安全核验后仅替换 `[ ]` ↔ `[x]` 单字节并经 PLAN-044 原子落盘）与 `POST /api/task_quick_add`（单行净化与严格日期校验后排他新建或无损追加至 `daily/YYYY-MM-DD.{ad,md}`） | 勾选前后总字节数恒等且仅 1 字节变化；脏缓冲零覆写；干净打开标签同步后保持 `dirty === false` |

**已知未覆盖限制（如实保留）**：
- 本轮在编译 Rust 后端与无头 Chromium 环境下完成全链验证与明暗双主题截图验收；原生 AV 桌面窗口（Iced）的 AutoTasks 全局待办工作台留待后续批次评估；重复周期任务（recurrence）与子任务折叠留待后续扩展。

### 1.25 AutoSlides 沉浸式幻灯片演示模式与交互式文档思维导图视图（PLAN-070 · SD-01）

> 状态：**已交付（Vue 轨纯客户端只读内存投影，T-01..T-03 完成）**。权威实现：`auto-jade` `scripts/{slides-mindmap-core.ts,slides-mindmap-client.ts,regen-vue.mjs}`、`src/front/{slides_mindmap_panel,outline_panel,editor_store,pkm_util,app}.at`。验证：`tests/default-editor/070/`（`070-v01-slides-mindmap-parser-unit`、`070-v02-slides-and-mindmap-vue`）。

| 能力 | Vue 轨（`SlidesOverlay` / `MindmapOverlay` / `slides-mindmap.ts`） | 纯解析与布局引擎（`scripts/slides-mindmap-core.ts`） | 约束 |
| --- | --- | --- | --- |
| AutoSlides 全屏沉浸式演示（`.jade-slides-overlay`） | 支持 `Ctrl+Shift+M`、左侧 Ribbon 播放图标（`.jade-ribbon-slides`）、视图菜单「沉浸式幻灯片演示」与 `Ctrl+Shift+P`「开始幻灯片演示 (AutoSlides)」唤起；不卸载编辑器，直接读取 `EditorStore` 内存缓冲（含未保存脏改动，脏态显示翠绿 `● 实时同步未保存草稿` 徽章）；支持 `←`/`→`/`Space`/`PageUp`/`PageDown`/`Home`/`End` 翻页、`O` 缩略图网格总览（`.jade-slides-overview`）点击跳页、`N` 演讲备注抽屉（`.jade-slides-notes-drawer`）、`T` 独立切换演示明暗主题、实时计时器（`MM:SS`）与底边进度条；`Escape` 逐层关闭（先关总览，再关演示并归还焦点至 `.cm-content`） | `parseSlidesDocument` 严格剥离 BOM 与 YAML Frontmatter 并保留精确 1-based 行号；围栏感知追踪 ```` ``` ```` 与 `~~~~` 代码块（块内 `---`、`## `、`<!-- note: -->` 绝不误切）；存在独立 `---` 时按 `---` 分页，否则按 `## ` 二级标题自动分片（保留首节导语为第 1 页），空白文档生成洁净空态页；提取单行/多行 `<!-- note: ... -->` 为演讲备注；`renderSlideHtml` 先做严格 HTML 转义再渲染标题/列表/任务/引用/表格/代码块/双链胶囊 | 严格纯只读零写盘；绝不递增 `active_rev` 或改变 `active_dirty`；严格防 XSS（`<script>`/`<img onerror>`/`javascript:` 零执行） |
| 交互式文档思维导图视图（`.jade-mindmap-overlay`） | 支持左侧 Ribbon 分支图标（`.jade-ribbon-mindmap`）、视图菜单「文档思维导图」、右栏大纲标题栏「思维导图」快捷钮（`.jade-outline-mindmap-btn`）与 `Ctrl+Shift+P`「打开文档思维导图 (Mindmap)」唤起；点阵网格画布上呈现平滑三次贝塞尔连线与按一级分支着色的节点胶囊，支持滚轮缩放（`0.3x..2.2x`）、拖拽平移、右下角缩放复位条（`- 100% + 适应居中`）、节点折叠/展开按钮（`.jade-mm-collapse-btn`，折叠后显示 `+K` 计数徽章）与悬停提示（`点击跳转第 L 行 ↗`）；点击任意节点关闭导图并精准定位脉冲至源码精确第 L 行；`Escape` 关闭并归还焦点至 `.cm-content` | `parseMindmapTree` 围栏感知解析 H1–H6 标题树（兼容跳级标题）并将一级列表项（`-`/`*`/`+`/`1.`）挂接为所属标题的叶子节点，每节点携带精确 1-based 源码行号；`layoutMindmapTree` 执行确定性横向层次树布局，支持 `collapsedIds` 子树折叠与隐藏节点计数，保证所有坐标与边界严格有限（零 `NaN`） | 严格纯只读零写盘；点击跳源零改写文档内容与 `dirty` 状态；所有节点文本经 HTML 转义杜绝 XSS |

**已知未覆盖限制（如实保留）**：
- 本轮在纯客户端零写盘架构与无头 Chromium 环境下完成全链验证与明暗双主题截图验收；原生 AV 桌面窗口（Iced）的幻灯片演示与思维导图浮层、以及导图节点反向重排 Markdown 源码留待后续批次评估。

### 1.26 AutoPulse 知识库全景统计、365 天写作热力图与知识中心度仪表盘（PLAN-071 · SD-01）

> 状态：**已交付（Vue 轨 + 生成 Rust 后端，T-01..T-03 完成）**。权威实现：`auto-jade` `src/back/{pulse,api}.at`、`src/front/{pulse_panel,editor_store,pkm_util,app}.at`、`scripts/{autopulse-client.ts,hybrid-search-client.ts,regen-vue.mjs}`。验证：`tests/default-editor/071/`（`071-v01-pulse-backend-analytics`、`071-v02-autopulse-dashboard-vue`）。

| 能力 | Vue 轨（`PulseOverlay` / `autopulse.ts`） | 后端契约（`src/back/pulse.at` + `api.at`） | 约束 |
| --- | --- | --- | --- |
| AutoPulse 主区全景仪表盘（`.jade-pulse-overlay`） | 支持左侧 Ribbon 火焰图标（`.jade-ribbon-pulse`）、`Ctrl+Shift+U`、视图菜单「写作热力图与知识仪表盘」与 `Ctrl+Shift+P`「打开写作热力图与知识仪表盘 (AutoPulse)」唤起；不卸载编辑器，顶栏展示 `纯只读零写盘` 徽章与 4 大 KPI 卡片（`总文档数` `.ad`/`.md` 拆分、`累计字数`、`连续写作` Current/Longest Streak、`知识网络` 链接数与待办完成率）；`Escape`（在外部模态/编辑输入外）关闭并归还焦点至 `.cm-content` | `GET /api/vault_pulse` 纯只读扫描工作区合法非软链 UTF-8 `.md`/`.ad`（跳过点目录、符号链接与非 UTF-8 文件），提取格式、顶层目录（或 `(根目录)`）、标题（Frontmatter `title` → 首个 H1 → stem）、正文字数（CJK 字符 + ASCII 词数，不含 Frontmatter）、去重标签、待办完成率与 `[[双链]]` 出入度中心度；全部 JSON 字符串经 `json.encode(s)` 转义 | 严格纯只读零写盘；空工作区优雅展示 0 指标与 365 格 0 级热力图，零除零/零 `NaN`；与其他主区浮层互斥 |
| 365 天交互式写作热力图与日期钻取（`.jade-pulse-heatmap`） | 52–53 周 × 7 天翠绿热力色阶网格（`level 0..4`）与图例（`少`..`多`）、月份/星期坐标轴；悬停实时展示 `YYYY-MM-DD · N 篇 · W 字`；点击任意活跃日期高亮选中并展开 `.jade-pulse-day-detail` 当天文档清单，点击任一文档关闭仪表盘并直接打开 | 纯整数日历算法生成截至 `today` 严格有序的 365 天连续日期数组 `heatmap`（`date`/`docs`/`words`/`level`/`paths`）；活跃日期归因优先级为 `daily/YYYY-MM-DD.{ad,md}` → Frontmatter 合法 `updated`/`date` → 文件 `mtime` 本地日期；`current_streak` 在今日尚未写作时保留截至昨日的连续记录，避免零点误归零 | 单调 `loadSeq` 防乱序覆盖；所有日期/标题/路径严格 HTML 转义杜绝 XSS |
| 目录分布、高频标签云与知识核心枢纽（Top Hubs） | 底部三栏洞察卡：`目录分布` 横向进度条、`高频标签云` 可点击胶囊（`.jade-pulse-tag-pill`，点击关闭仪表盘并联动拉起 PLAN-068 高级检索预填 `tag:<name>` 自动执行检索）、`知识核心枢纽 Top Hubs` 可点击行（`.jade-pulse-hub-row`，展示 `入`/`出`/`度` 徽章，点击直接打开目标文档） | 返回按文档数降序的 `folders`（`folder`/`count`/`words`/`pct`）、Top 20 `top_tags`（`tag`/`count`）与按总度数降序的 Top 10 `top_hubs`（`path`/`title`/`in_degree`/`out_degree`/`degree`/`words`） | 联动检索与开档全程零写盘；标题/目录/标签含 HTML 载荷安全转义零执行 |

**已知未覆盖限制（如实保留）**：
- 本轮在编译 Rust 后端与无头 Chromium 环境下完成全链验证与明暗双主题截图验收；原生 AV 桌面窗口（Iced）的 AutoPulse 仪表盘与多年度跨年切换留待后续批次评估。

### 1.27 AutoMigrate 本地知识资产迁移、离线静态 HTML 知识站导出与孤儿附件安全清理（PLAN-072 · SD-01）

> 状态：**已交付（Vue 轨 + 生成 Rust 后端，T-01..T-03 完成）**。权威实现：`auto-jade` `src/back/{migrate,api}.at`、`src/front/{migrate_panel,editor_store,pkm_util,app}.at`、`scripts/{automigrate-client.ts,regen-vue.mjs}`。验证：`tests/default-editor/072/`（`072-v01-migrate-export-assets-backend`、`072-v02-automigrate-hub-vue`）。

| 能力 | Vue 轨（`MigrateOverlay` / `automigrate.ts`） | 后端契约（`src/back/migrate.at` + `api.at`） | 约束 |
| --- | --- | --- | --- |
| AutoMigrate 三标签中心（`.jade-migrate-overlay`） | 支持文件菜单「迁移、导出与清理…」、左侧 Ribbon 图标（`.jade-ribbon-migrate`）与 `Ctrl+Shift+P`「知识资产迁移、静态站导出与孤儿附件清理 (AutoMigrate)」唤起；不卸载编辑器，与其他全部浮层互斥，`Escape` 关闭并归还焦点至 `.cm-content` | 统一承载 5 个端点：`POST /api/migrate_preview`、`POST /api/migrate_import`、`POST /api/export_static_site`、`GET /api/orphan_assets`、`POST /api/orphan_assets_trash`；全部 JSON 字符串经 `json.encode(s)` 转义 | 前端所有文件名/路径/错误/回执均经 `escapeHtml` 转义杜绝 XSS；单调请求序号防乱序回写 |
| Tab 1：Notion / Markdown 目录无损预览与排他导入 | 配置源目录、目标子目录（默认 `imported/notion`）、`.ad`/`.md` 格式切换与「剥离 Notion 32位 UUID」「相对链接转 `[[双链]]`」勾选；预览表以翠绿 `安全新建` 徽章与 `N 处转 [[双链]]` 胶囊区分琥珀锁定 `同名冲突 · 零覆写跳过`；执行导入后自动刷新工作区文件树、双链与名称索引，并支持点击回执胶囊直接打开新文档 | `migrate_preview`（纯只读零写盘）与 `migrate_import`（经 PLAN-044 `write_source_versioned_impl(..., "create")` 排他新建）：自动剥离目录名与文件名末尾 Notion 32 位 Hex UUID（` <32 hex>`），将相对 `.md`/`.ad` 链接（含 UTF-8 百分号解码）转为 `[[Target]]`/`[[Target|label]]` 且严格跳过 Frontmatter、围栏代码块与行内反引号 | 严禁导入源为工作区自身/子目录/祖先目录（防自循环递归）或符号链接；既有同名文件与批次内重名一律跳过零覆写 |
| Tab 2：零依赖离线静态 HTML 知识站导出 | 配置工作区外输出目录、站点标题与默认 `Dark`/`Light` 主题，导出后展示 `page_count`、`files_written`、`total_bytes` 与 `index_path` 回执 | `export_static_site` 纯只读扫描工作区合法非软链 UTF-8 `.md`/`.ad`，写出 `index.html`、`pages/p-<idx>.html` 与 `search-index.json`；内联离线明暗主题切换、左侧导航树、即时全文搜索过滤、解析后的可点击双链与每页反向链接区 | 严格拒输出目录等于/落入/包含工作区或含符号链接；源工作区零写盘；严格 HTML 转义、阻断 `javascript:`/`data:` 协议并对 `<script>` 内嵌 JSON 执行 `\u003c` 转义 |
| Tab 3：孤儿附件安全巡检与可逆归档 | 展示 `总附件数`/`已引用`/`孤儿附件`/`可释放空间` 4 项 KPI 与可勾选未引用清单，支持一键可逆归档并回显 `.auto-jade/trash/assets/` 归档路径 | `orphan_assets`（纯只读零写盘）扫描 `assets/` 常规非软链文件并与全库 `.md`/`.ad` 的 Markdown 图片/链接、HTML `src`/`href` 及 `![[...]]` 嵌入（含 URL 百分号解码与相对目录解析）交叉比对；`orphan_assets_trash` 经二进制读回 + `O_EXCL` 排他写盘 + 大小/SHA-256 核验后移入 `.auto-jade/trash/assets/<ts>-<idx>-<name>` | 严禁不可逆硬删；拒绝非 `assets/` 路径、路径穿越与符号链接 |

**已知未覆盖限制（如实保留）**：
- 本轮在编译 Rust 后端与无头 Chromium 环境下完成全链验证与明暗双主题截图验收；原生 AV 桌面窗口（Iced）的 AutoMigrate 弹层以及离线静态站的嵌套图片附件自动拷贝留待后续批次评估。

### 1.28 AutoFlash 卡片盒与本地隔离 SM-2 间隔重复复习工作台（PLAN-073 · SD-01）

> 状态：**已交付（Vue 轨 + 生成 Rust 后端，T-01..T-03 完成）**。权威实现：`auto-jade` `src/back/{flashcards,api}.at`、`src/front/{flashcards_panel,editor_store,pkm_util,app}.at`、`scripts/{autoflash-client.ts,regen-vue.mjs}`。验证：`tests/default-editor/073/`（`073-v01-flashcards-sm2-backend`、`073-v02-autoflash-review-vue`）。

| 能力 | Vue 轨（`FlashcardsOverlay` / `autoflash.ts`） | 后端契约（`src/back/flashcards.at` + `api.at`） | 约束 |
| --- | --- | --- | --- |
| AutoFlash 沉浸式复习工作台（`.jade-flash-overlay`） | 支持左侧 Ribbon 闪电图标（`.jade-ribbon-flashcards`）、`Ctrl+Shift+R`、视图菜单「间隔重复闪卡复习」与 `Ctrl+Shift+P`「打开间隔重复闪卡复习 (AutoFlash)」唤起；顶栏展示 `零原文污染 · SM-2 独立存储` 翠绿徽章、卡组筛选下拉、`待复习`/`新卡`/`已掌握` 统计胶囊与关闭钮；与其他主区浮层完全互斥，`Escape` 关闭并归还焦点至 `.cm-content` | `GET /api/flashcards_query` 纯只读扫描工作区合法非软链 UTF-8 `.md`/`.ad`（跳过点目录、符号链接、非 UTF-8、YAML Frontmatter、多长度围栏代码块与单/多反引号行内代码），合并 `<user_data_dir>/flashcards-sm2.json` 进度并返回卡组统计、卡片队列与 4 档预测间隔；全部 JSON 字符串经 `json.encode(s)` 转义 | 缺失状态文件零写盘；损坏 JSON 回退空进度并带 `corrupt: true` 与诊断提示；全链路 `escapeHtml` 杜绝 XSS |
| 双语法零侵入纯文本闪卡抽取 | 问答卡展示「问答卡」徽章与正面/背面答案；挖空卡自动将 `[...]` 遮罩高亮渲染并于翻面后突出显示挖空答案与原句语境；卡片右上角提供 `文件名 : 第 L 行 ↗` 溯源跳源按钮，点击关闭浮层并精准定位源码第 `L` 行（零修改） | 规则 A（单行问答 `qa`）：仅当 `::` 两侧均有空白（` :: `）且位于行内反引号外、去列表前缀后正反面均非空时抽取（彻底杜绝 Rust `std::fs::read`/C++ `a::b` 误报）；规则 B（高亮挖空 `cloze`）：仅在含 `#flashcard`/`#复习`（YAML `tags` 或正文行内标签）的文档中抽取非空 `==关键词==`（忽略 `====`/`===` 与反引号内高亮） | 以 `path\|kind\|front\|back` 计算确定性 124 位十六进制 `card_id`，无需向原文写入任何 `<!--SR:...-->` 注释 |
| 确定性定点 SM-2 键盘快评与进度持久化 | `Space` 翻面显示背面答案、SM-2 元信息（`EF 2.50 · 重复 N 次`）与 4 档色阶评分按钮（`[1] 重来` / `[2] 困难` / `[3] 良好` / `[4] 简单` 及实时预测天数）；支持键盘 `1`–`4` 快评推进队列并更新底部进度条；队列完成后展示庆祝空态与 `重置复习进度`/`刷新队列` 入口 | `POST /api/flashcard_review(card_id, rating, date_override)` 执行确定性整数定点 SM-2 迭代（`ease_x100 ∈ [130, 350]`，默认 `250`）并仅落盘至 `<user_data_dir>/flashcards-sm2.json`；`POST /api/flashcard_reset(card_id)` 支持单卡或全量清空独立状态文件 | 严格单调 `loadSeq` + 在途 `reviewing` 锁防连击竞态；键盘监听严格避让 `<input>`/`<textarea>`/`<select>` 与外部模态弹窗；工作区与原文档 100% 零写盘 |

**已知未覆盖限制（如实保留）**：
- 本轮在编译 Rust 后端与无头 Chromium 环境下完成全链验证与明暗双主题截图验收；原生 AV 桌面窗口（Iced）的 AutoFlash 复习舞台与多行块级问答语法留待后续批次评估。

### 1.29 AutoSnap 知识库级内容寻址快照与可视化多文件 Diff 时间轴（PLAN-074 · SD-01）

> 状态：**已交付（Vue 轨 + 生成 Rust 后端，T-01..T-03 完成）**。权威实现：`auto-jade` `src/back/{snapshots,api}.at`、`src/front/{snapshots_panel,history_panel,editor_store,pkm_util,app}.at`、`scripts/{autosnap-client.ts,regen-vue.mjs}`。验证：`tests/default-editor/074/`（`074-v01-snapshots-backend`、`074-v02-autosnap-timeline-vue`）。

| 能力 | Vue 轨（`SnapshotsOverlay` / `autosnap.ts`） | 后端契约（`src/back/snapshots.at` + `api.at`） | 约束 |
| --- | --- | --- | --- |
| AutoSnap 三栏时间轴工作台（`.jade-snap-overlay`） | 支持左侧 Ribbon 相机图标（`.jade-ribbon-snapshots`）、`Ctrl+Shift+Y`、视图菜单「知识库安全快照 (AutoSnap)」、命令面板 `Ctrl+Shift+P` 及右栏本地版本历史页签「整库快照」按钮唤起；顶栏内置里程碑备注输入、`+ 创建快照` 按钮、快照数/去重占用与相对最新 `+A ~M -D` KPI 胶囊及关闭钮；与其他全部主区浮层双向互斥，开启即离焦 `.cm-content` 并聚焦 `.jade-snap-shell`，`Escape` 关闭并归还焦点至 `.cm-content` | `GET /api/snapshots_list` 纯只读枚举 `.auto-jade/snapshots/v1/manifests/*.json`（最新在前），统计去重 blob 占用与相对实时工作区 Delta；`POST /api/snapshot_create(label)` 扫描规范非软链 UTF-8 `.md`/`.ad`/`.canvas`，按 SHA-256 去重写入 `blobs/<sha256>` 并校验后原子落盘 manifest；`POST /api/snapshot_delete(snap_id)` 删除清单并安全 GC 无引用 blob | 缺失快照目录时 `snapshots_list` 零建目录零写盘；创建与浏览快照对工作区文档 100% 零写入；损坏 manifest 计数隔离不崩溃；全链路 `escapeHtml` 防 XSS |
| 多文件实时对比与行级可视化 Diff | 中栏展示变动文件筛选胶囊（`全部`/`新增`/`修改`/`删除`）、文件名搜索与 `A`/`M`/`D` 徽章及增删行数；右栏展示选中文档 `✓ SHA-256 校验通过`（或损坏阻断告警）徽章与双边行号彩色统一 Diff（红删绿增） | `POST /api/snapshot_diff(snap_id, compare_snap_id, file_path)` 纯只读对比快照与实时工作区（或两份快照），按需核验 blob SHA-256（`blob_verified`/`blob_corrupt`）并输出确定性行级 Diff（`context`/`del`/`add` + `old_line`/`new_line`） | 篡改/缺失 blob 拒绝返回未验证正文；全部 JSON 字符串经 `json.encode` 序列化 |
| 双路径安全选择性恢复与脏标签保护 | 右栏提供「恢复为新副本」与「安全恢复到当前文件」双按钮；若目标文档在编辑器中存在未保存脏标签，自动展示醒目警告横幅并禁用覆盖恢复；干净打开标签覆盖恢复后通过 `BaseSyncCleanTab` 无脏实时同步并刷新文件树与链接索引 | `POST /api/snapshot_restore_file(snap_id, path, mode, target_path, expected_version)` 写盘前重算校验 blob SHA-256 与路径安全：`copy` 走 PLAN-044 `create`（`O_EXCL`）排他新建非冲突副本；`overwrite` 对既有文件强校验 `expected_version` 并先写入 PLAN-055 本地历史再原子替换（保 BOM/CRLF），对已删文件安全重建父目录并排他新建 | 严禁静默覆盖既有文件、并发冲突文件或内存脏标签；`overwrite` 覆盖前自动保留 PLAN-055 历史使恢复本身可逆 |

**已知未覆盖限制（如实保留）**：
- 本轮在编译 Rust 后端与无头 Chromium 环境下完成全链验证与明暗双主题截图验收；原生 AV 桌面窗口（Iced）的 AutoSnap 时间轴工作台留待后续批次评估。

### 1.30 AutoCite 本地学术书目库（BibTeX / CSL-JSON / 文献笔记）、`[@citekey]` 补全与参考文献引擎（PLAN-075 · SD-01）

> 状态：**已实现（Vue 轨 + 生成 Rust 后端，T-01..T-03 完成，待独立复审）**。权威实现：`auto-jade` `src/back/{citations,api}.at`、`src/front/{citations_panel,editor_store,pkm_util,app}.at`、`scripts/{autocite-client.ts,regen-vue.mjs}`。验证：`tests/default-editor/075/`（`075-v01-citations-backend`、`075-v02-autocite-workbench-vue`）。

| 能力 | Vue 轨（`CitationsOverlay` / `autocite.ts`） | 后端契约（`src/back/citations.at` + `api.at`） | 约束 |
| --- | --- | --- | --- |
| AutoCite 双模学术书目与引用工作台（`.jade-cite-overlay`） | 支持左侧 Ribbon 书目图标（`.jade-ribbon-citations`）、`Ctrl+Shift+Q`、视图菜单「学术书目与引用 (AutoCite)」与 `Ctrl+Shift+P`「打开学术书目与引用工作台 (AutoCite)」唤起；不卸载编辑器，顶栏提供模式切换（`全库书目 (N)` / `本文参考文献 (M)`）、三样式切换（`GB/T 7714` / `APA 7th` / `IEEE`）、`+ 新增 BibTeX` 抽屉与 `ESC` 关闭；开启即离焦 `.cm-content` 并聚焦 `.jade-cite-shell`，`Escape` 分层先收起新增抽屉再关闭面板并归还焦点 | `GET /api/citations_index` 纯只读联合扫描工作区规范非软链 UTF-8 `*.bib`、`*.csl.json`、`citekey:` YAML Frontmatter 文献笔记及全部 `.md`/`.ad` 正文引用，输出 `entries`（含 `cited_by` 路径/行号/字节偏移/摘要、`note_path`、`citation_count`）、`unresolved`、`bib_files`（含 PLAN-044 `version`）与 `parse_warnings` | 100% 零写盘；与全部浮层（含 `Snapshots`/`Flashcards`/`Migrate`/`Pulse`/`Slides`/`Mindmap`/`Tasks`/`HybridSearch`/`Health`/`Calendar`/`Canvas`/`Base`/`Graph`/`Publish`/`Templates`）双向互斥 |
| 三大引文样式引擎、安全 BibTeX 追加与文献笔记排他创建 | 原生确定性格式化 **GB/T 7714-2015**、**APA 7th**、**IEEE** 三种标准引文，支持一键复制、`插入 [@citekey]` 单步 `Ctrl+Z` 撤销事务、点击反链直接跳至引用源行、内联 `+ 新增 BibTeX` 校验/查重/版本冲突反馈以及 `打开/创建文献笔记` | `POST /api/citation_add_bib` 校验 `citekey`/条目类型/非空标题/安全 `.bib` 路径，净化控制字符与未平衡花括号，全库查重，缺失走 PLAN-044 `create`（`O_EXCL`），已有强校验 `expected_version` 逐字节保真原子追加；`POST /api/citation_create_note` 排他新建 `<folder>/<safe_citekey>.ad`（默认 `literature/`）并预填 YAML Frontmatter 与阅读骨架 | 已有文献笔记零覆写（`status: "exists"`）；只读/预览模式下自动阻断编辑器插入并给出显式提示（零写盘） |
| 本文参考文献实时内存引擎、源码 `[@` 补全与预览悬停书目卡片 | 「本文参考文献」模式直接解析活动编辑器内存缓冲 `active_body`（含未保存脏稿，零写盘），按首次出现序去重排版、琥珀色警示缺失引文、支持一键复制或单步 `Ctrl+Z` 插入 `## 参考文献` 至文末；源码模式输入 `[@` 复用 PLAN-060 补全桥（不干扰 `[[` 与 `#`），单步 `Ctrl+Z` 撤销；预览/阅读态悬停 `.jade-cite-token` 呈现只读书目浮卡（`#jade-autocite-hover-card`） | 与前端内存解析器保持同构语法边界：跳过 BOM+CRLF YAML Frontmatter、多长度围栏代码块（```` ``` ```` / `~~~`）与单/多反引号行内代码，仅匹配紧随 `[` 或 `;` 后可选空白的 `@key`（首字符 ASCII 字母或数字，字符集 `[A-Za-z0-9_.:-]+`） | 绝不误报邮箱 `user@host.com`、`[a@b]` 或 `[[@wikilink]]`；全量 `escapeHtml` 与 `http(s)://` 链接白名单杜绝 XSS |

**已知未覆盖限制（如实保留）**：
- 本轮在编译 Rust 后端与无头 Chromium 环境下完成全链验证与明暗双主题截图验收；原生 AV 桌面窗口（Iced）的 AutoCite 工作台与自定义 CSL 样式表导入留待后续批次评估。

### 1.31 AutoQuery 文档内嵌实时动态查询块（```` ```autoquery ```` 活视图）与无代码查询构建器（PLAN-076 · SD-01）

> 状态：**已实现（Vue 轨 + 生成 Rust 后端，T-01..T-03 完成，待独立复审）**。权威实现：`auto-jade` `src/back/{autoquery,api}.at`、`src/front/{autoquery_panel,editor_store,pkm_util,app}.at`、`scripts/{autoquery-client.ts,regen-vue.mjs}`。验证：`tests/default-editor/076/`（`076-v01-autoquery-backend`、`076-v02-autoquery-live-vue`）。

| 能力 | Vue 轨（`AutoQueryOverlay` / `autoquery.ts`） | 后端契约（`src/back/autoquery.at` + `api.at`） | 约束 |
| --- | --- | --- | --- |
| 声明式 ```` ```autoquery ```` 围栏块与纯只读多视图求值引擎 | 支持在任意 `.md`/`.ad` 笔记内书写人类可读、Git 友好的 ```` ```autoquery ```` 围栏查询块（`view` / `from` / `where` / `fields` / `sort` / `limit` / `metric_field` / `group_by`），同时支持结构化 JSON 参数输入 | `POST /api/autoquery_eval` 纯只读扫描工作区规范非符号链接 UTF-8 `.md`/`.ad` 文档（上限 2000 篇，跳过点目录/软链/非 UTF-8）；支持 `table` / `list` / `tasks` / `metrics` 四类视图投影、`tag`/`status`/`priority`/`ext`/`has:tasks`/`has:links`/`min_words`/`contains`/`-path` 及任意自定义 Frontmatter 字段（`=`/`!=`/`>=`/`<=`/`>`/`<`）组合筛选、确定性数值/字符串排序（`path` 决胜）、`limit ∈ [1, 200]` 钳位与 `metric_field` 定点数值聚合（`count`/`sum`/`avg`/`min`/`max`，零除零安全） | 100% 零写盘（工作区与 `<user_data_dir>` 均零写入）；严格跳过 BOM+CRLF YAML Frontmatter、多长度围栏代码块与单/多反引号行内代码；非法语法与越界路径返回结构化 `errors[]` 绝不崩溃 |
| 文档内嵌活视图实时水合（Preview / Reading / Split / Block Rich） | 在只读预览、阅读模式、左右分屏与块级富文本中自动识别 ```` ```autoquery ```` 块并经单调 `hydrateSeq` 并发安全水合为 **AutoQuery 活卡片**（含 `⚡ AutoQuery · 实时同步` 徽章、`编辑查询` / `刷新` 按钮、4 格 KPI 汇总条、客户端可排序表格、语义状态/优先级胶囊、任务进度条、可点击文档标题直达与 `tasks` 视图 `filename : 第 L 行 ↗` 跳源）；非法语法渲染琥珀色诊断卡与 `在构建器中修复` 按钮；切页/切模式/保存后自动重水合 | 每次水合仅调用纯只读 `POST /api/autoquery_eval`，不修改后端任何状态 | 绝不触碰 `.cm-editor` 源码视图与底稿字节（源文档零脏标、零改写）；全量 `escapeHtml` 彻底阻断 XSS |
| AutoQuery 无代码可视化查询构建器（`.jade-query-overlay`） | 支持左侧 Ribbon 表格图标（`.jade-ribbon-autoquery`）、`Ctrl+Shift+X`、视图菜单「动态查询构建器 (AutoQuery)」、命令面板 `Ctrl+Shift+P` 及内嵌卡片「编辑查询」唤起；左侧提供视图分段胶囊、目录范围下拉、可增删筛选芯片、显示列勾选、排序/条数/指标/分组配置与暗底等宽实时 DSL 预览；右侧实时调用 `/api/autoquery_eval` 呈现真实工作区预览；支持「复制查询源码」与单步 `Ctrl+Z` 撤销「插入查询块到当前文档」 | 同步返回工作区 `facets`（目录、状态、优先级、标签与自定义属性键）驱动构建器零代码下拉与芯片提示 | 与全部主区浮层双向互斥；开启即离焦 `.cm-editor` 并聚焦 `.jade-query-shell`，`Escape` 关闭并归还焦点至 `.cm-content`；只读/预览模式自动拦截插入并弹出明确提示（零改写） |

**已知未覆盖限制（如实保留）**：
- 本轮在编译 Rust 后端与无头 Chromium 环境下完成全链验证与明暗双主题截图验收；原生 AV 桌面窗口（Iced）的内嵌 AutoQuery 活卡片与构建器浮层留待后续批次评估。

## 2. 消费约束（SD-02——后续接线的必须项，非已实现功能）

1. **保存来源身份**：事件载荷=全文 md 单参（INPUT_TEXT 与 vue `emit('save', md)` 同形），**无 tab_uid/实例世代字段**。同正文双页+active 读回不可辨识来源（probe S1 反例：A/B 同正文、active 恒指 A、事件源于 B——零串扰可分但判源不可）。任何 save 事件消费**必须**绑定可核来源（上游身份字段或等价机制）方可入 store.Save 门链；仅凭 md+active_key 消费被本规范禁止。
2. **保存共门**：save 接线必须进入现行 `store.Save` 全链（untitled 另存旁路、lc_review 待核验门、写盘读回核验、草稿结算 saved、较新输入经比较保 dirty、取消/写失败/核验失败终态）——不得新 onSave 直写 write_wiki；不得以较旧 save(md) 覆盖 Store 最新正文（迟到事件拒绝）。
3. **命令历史归属**：编辑器拥有历史栈/选区/执行；宿主只传命令请求并消费回执。宿主不得复制历史栈、不得借 DOM 私有实例或整文重置模拟撤销/复制/选区。无支持的命令入口不得伪造成功——035 起现行形态=入口收口+可见说明守卫（[editor-command-availability.md](editor-command-availability.md) §1.2）；原 console_log 降级为历史形态不再使用。
4. **链接身份**：链接事件 target 消费现行四级解析（link_index target_path 逐路径），title/alias 不成为路径身份；`OpenLink(path)` 是开档口——不得将未解析 title 拼 `.ad` 直开或重写磁盘；缺页走既有悬空确认面，外链/白名单规则独立裁决。
5. **位置语义**：块聚焦≠caret 行列；开页≠定位成功；data-block-id 块域与 getBlockMap 为公开坐标域，caret/选区偏移单位与挂载世代稳定域在供给落地前不预设。
6. **show_actions 边界（PLAN-039 刷新）**：A-2 真消费 prop 供给前，`:show-actions` 仍非行为开关（attr 透传）；宿主已按「宿主呈现修复」路线经编辑器根类 CSS 隐藏动作栏（editor-host-capabilities §1.1 ③行——不冒称上游组件供给，上游缺口分列维持）。控制动作栏与可靠接入两路线仍须上游供给真实验证后裁决；在 A-1 身份供给前 @save 消费接线维持禁止。
7. **原文位置（PLAN-042）**：任何局部编辑的位置只能取自引擎 source map 的字节区间或其 `target` 区间（`invertPatches` 只接受 `applySourcePatches` 原序返回的 `applied`），不得由规范化块文本的偏移反推原文位置；富文本内核的 `SelAnchor.offset` 是规范化块文本的 UTF‑8 字节，与原文无算术关系，只能按「块内同序＋同 label/target」与 source map 片段对应。
8. **版本与整批拒绝（PLAN-042）**：回写补丁必须携带读入时的内容版本，并整体交给 `applySourcePatches`；`ok=false` 时不得重试单条、不得部分落盘，文件与修订保持不变。`locatable=false` 时调用方须切换到源码编辑。
9. **索引转换（PLAN-042）**：宿主索引与字节偏移之间只经 `unitOffsetOfByte`（TS→UTF‑16 单元，Rust→标量）转换；TS 与 Rust 的宿主索引不互认，跨端传递的只有字节偏移。


## 3. 缺口与交接（SD-03）

按仓最小需求、拟议接口（**尚非现行 API**）与解锁证据见 [034-editor-host-supply.md](../plans/attachments/034-editor-host-supply.md)。摘要：

- **auto-down**（§A）：A-1 保存/链接/聚焦事件载荷增实例身份（本仓消费 @save 的前置解锁）；A-2 showActions/canEdit 真消费 prop；A-3 六命令宿主可调面（runCommand 或等价回执对）。
- **auto-lang**（§B）：B-1 open-wiki-link **简称** `@openwikilink` 生成名兼容（**PLAN-036 后缩窄为兼容面**——完整事件名 `on "open-wiki-link"` 已消费，正文导航不依赖本项；另 B-0 族新增上游缺口见 [wiki-link-navigation](wiki-link-navigation.md) §4：输入期 wikilink 解析缺失/空编辑器零块/块底 boundary 命中区遮挡——如实上告 owner=auto-down）；B-2 原生轨 save 通道（**link 通道已由 PLAN-037 交付解除**——上游 732/737/739 链，merged 已消费；split 消费未联验单列）；B-3 原生轨命令原语（key_press 词表无修饰键为仪器受限锚定——native 内部撤销源码路径在册，真键覆盖待补证）；B-4 位置族原语（caret/选区/reveal——R-08/R-11 方向输入）。
- **auto-jade**（§C，本仓可实施面，后续 Plan 细化）：C-1 @save 消费接线（依赖 A-1）；C-2 六命令菜单真实化/失效收口——**已由 PLAN-035 交付独立分支**（失效收口形态：入口移除+可见说明+兼容守卫+三键归还，见 [editor-command-availability.md](editor-command-availability.md)；真执行仍待 A-3/B-3 解锁后另立消费片）；C-3 open-wiki-link 接线——**已由 PLAN-036 交付 Vue 片 + PLAN-037 交付 native merged 片**（完整事件名消费+单目标解析+导航保护+原生真实点击，见 [wiki-link-navigation.md](wiki-link-navigation.md)）；C-4 双轨保存同门链一致性。
- **已知上游边界维持**：F-32-R2（VM 局部槽串扰）、F-24-2（auto-jade 应用 split boot）、F-31-R1（engine dist 新鲜度义务）、F-31-R2（vue handler 互调未 await）、vue 多文件 e2e 时序族——本片如实分列，不因调查结论翻案。

## 4. 验证与边界

- 可重跑：`node tests/probe_editor_host.mjs --phase inventory|save|commands|navigation|all`（merged 探针工程 + 原生 split boot 尝试 + split HTTP + vue 生成形状）；`pnpm exec playwright test -c e2e/playwright.config.ts e2e/editor-host-capabilities.spec.ts --grep 'inventory|save|commands|navigation'`。
- PLAN-042 定向入口：`node scripts/editor-check.mjs --plan 042`（无头 5 案：夹具、两端一致性、往返、拒绝、引擎语料；清单 `tests/default-editor/042/cases.json`）。
- 结果语义：**预期缺能力案（unsupported/受阻）按行在案即调查通过**——不当作功能成功；每项消费接线仍需实施验收，本规范与探针不替代功能验收。
- 生产源码与既有四局部规范（editor-safety/draft-recovery/document-lifecycle/name-search）承诺零变更；本片新增测试不降低任何现行套件口径。
- 工具链指纹与矩阵逐格证据以 PLAN-034 附件为准（revision 绑定见附件 §0/§4）。
