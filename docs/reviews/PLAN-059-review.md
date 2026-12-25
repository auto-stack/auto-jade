# PLAN-059 独立终审（T-04 · AC-04）

- plan_id: PLAN-059 · plan_revision: 1 · feature_name: 飞书 / Notion 风格块级无损富文本编辑器
- review_scope: **final**
- verdict: **`pass`**（首轮独立终审通过：复跑 `--plan 059` 3/3 PASS（83/83 断言，全部 `wallMs <= 4240 ms <= 10000 ms`）、`--plan 052` 回归 4/4 PASS（223/223 断言）、`@autodown/engine` Vitest 16/16 PASS、`auto-ui-runtime` `plan059_`/`lossless` 单测 16/16 PASS（含 `plan059_` 6/6）；独立执行 11 项 `@autodown/engine/dist/editor.js` 逐字节对抗探针与 6 项 Chromium 实机对抗探针全部通过；逐张核验 5 张明暗主题与浮层截图与设计图一致；冻结规范增量 SD-01/SD-02 准确无误，`auto-ui` 仅改动 `lossless.rs`，`vendor/themes` 与 legacy `specs.json` 零改动。无阻断发现，保留 3 项低风险非阻断观察 O-1..O-3，可移交 T-05 归档合入。）
- 审阅日期：2026-12-25
- reviewed_commit：
  - `auto-down`：**`ec81459e1beb996235032d3f077124276cb858ab`**（分支 `plan-059-dev`，基点 `99b994bc08662b7e25dc9bb5129aebd79c5e2b7f`）
  - `auto-ui`：**`2fe93e534af62e838183c6d2b3ad3c62137596c9`**（分支 `plan-059-dev`，基点 `31cb8f9b242f33501f3e807bb67c173d6b58c5ed`；已核实仅改动 `crates/auto-ui-runtime/src/ui/autodown_editor/lossless.rs` 1 文件）
  - `auto-jade`：**`3ca9830b654b6e6481eb7f6af07a36e789cdc83b`**（分支 `plan-059-dev`，基点 `094a5eeae7ed24b1fa25a82cf5c8bd0bdc73b03d`）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与 work 会话分离），严格遵守 review 阶段不改实现或测试代码、不执行合入纪律；仅在 `auto-jade` 工作树提交本评审报告与计划状态/§9 复审回执（documentation-only 提交，保持上述三仓 `reviewed_commit` 不变）。
- 本会话亲测与实勘：
  - **三仓基线与 diff 审读**：核查 `auto-down`（6 文件 +4148/-348，`dist/editor.js` 产物新鲜且导出完整，`EngineEditor.vue` `losslessMode` 路径零 `serialize()` 调用）、`auto-ui`（仅 1 文件 `crates/auto-ui-runtime/src/ui/autodown_editor/lossless.rs` +1563）、`auto-jade`（16 文件 +1062/-17，零改 `vendor/themes`、零改 legacy `specs.json`）。
  - **定向测试与回归复跑**：
    - `auto-down` Vitest（`lossless-rich-patch.test.ts` + `lossless-block-ops.test.ts`）：**16/16 PASS（464 ms）**。
    - `auto-ui` Cargo 单测（`cargo test -p auto-ui-runtime --features autodown --lib -- plan059_ lossless`）：**16/16 PASS（1.13 s，含 `plan059_` 6/6 + `plan052_` 3/3）**。
    - `auto-jade` `editor-check.mjs --plan 059`（端口 `9597`/`5981`）：**3/3 PASS（83/83 断言，全部 `wallMs <= 4240 ms`）**。
    - `auto-jade` `editor-check.mjs --plan 052`（端口 `9598`/`5982`）：**4/4 PASS（223/223 断言，零回归）**。
  - **独立对抗探针**：针对编译产物 `@autodown/engine/dist/editor.js` 独立运行 **11 项逐字节与边界对抗探针（11/11 PASS）**，并在实时 Chromium `auto-jade` 实例运行 **6 项端到端边界交互对抗探针（6/6 PASS）**。
  - **视觉截图核验**：逐张核验 `/home/zpm/autostack/plan-artifacts/plan-059/` 下全部 5 张截图（`plan059-block-canvas-dark.png`、`plan059-block-canvas-light.png`、`plan059-slash-menu-dark.png`、`plan059-block-menu-dark.png`、`plan059-bubble-menu-dark.png`），对照设计图 `docs/plans/attachments/designs/059-block-lossless-rich-editor.jpg`：明暗主题层次清晰、760px 居中画布与左侧 `+`/`⋮⋮` 悬停手柄对齐自然、任务勾选/Callout 左色条卡片/代码块语言下拉与复制按钮/表格网格及 `+ 列` 按钮渲染完整、YAML 与 `[[欢迎]]`/行内代码诚实呈现只读保护标签、`/` 双列斜杠面板、`⋮⋮` 块操作菜单与选区浮动 Bubble Menu 定位准确无遮挡越界。
- 未运行范围（如实保留）：原生 AV 桌面窗口实机交互（`--desktop-only`）与全量 `scripts/gate.mjs` 不在无头终审范围内，不以无头证据外推。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-059/`；审阅前全部三仓 `git status -s` 干净。

| 仓 | 分支 | 基点 | 受审 HEAD (`reviewed_commit`) | 改动范围核查 |
| --- | --- | --- | --- | --- |
| `auto-down` | `plan-059-dev` | `99b994b` | **`ec81459e1beb996235032d3f077124276cb858ab`** | 6 文件：`lossless-rich-patch.ts`、`EngineEditor.vue`、`autodown-editor.css`、`editor/index.ts`、`editor/engine/index.ts`、`lossless-block-ops.test.ts`；`dist/editor.js` 已新鲜重建且 `losslessMode` 零 `serialize()` |
| `auto-ui` | `plan-059-dev` | `31cb8f9b` | **`2fe93e534af62e838183c6d2b3ad3c62137596c9`** | **仅 1 文件**：`crates/auto-ui-runtime/src/ui/autodown_editor/lossless.rs`（同步原生块级解析与 5 类块补丁校验及 6 项 `plan059_` 单测） |
| `auto-jade` | `plan-059-dev` | `094a5ee` | **`3ca9830b654b6e6481eb7f6af07a36e789cdc83b`** | 16 文件：`app.at`、`regen-vue.mjs`、SD-01/SD-02、059 用例集、052 用例文案兼容；**零改 `vendor/themes`、零写 legacy `specs.json`** |

- 前置依赖：`depends_on: [PLAN-052, PLAN-058]` 均已在基线内。
- 语义基线：PLAN-059 r1（`docs/plans/059-block-lossless-rich-editor.md`）§5 详细设计与规范增量、§6 测试设计、§7 验收标准。

## 3. 验收 → 证据映射

| 验收项 | 状态 | 实测与核查摘要 |
| --- | --- | --- |
| **AC-01（V-01）** 任务勾选、列表、引用/Callout、代码块、表格块无损局部编辑，未编辑字节（含 YAML/BOM/CRLF/双链/raw HTML）逐字节恒等 | **通过** | `059-v01-block-lossless-ops-vue`（37/37，`3041 ms`）+ Vitest（16/16）+ 独立探针 P1–P4、P9–P11 实证：`.ad` 与 `.md` 双格式下，任务复选框精确改写 1 字节（`byteEnd - byteStart == 1`）、列表项编辑与 Enter 续项保留缩进/编号/CRLF/`[[双链]]`、Callout 类型与正文编辑仅改 `[!TYPE]` 或 `> ` 后字节、代码块改语言/正文保留 ```` ``` ```` 与 `~~~` 围栏并遵循 CRLF/LF、表格单元格编辑与 `+ 行`/`+ 列` 保留对齐分隔行及含 `` `a \| b` `` / `\|` 的同行单元格；每笔补丁范围外所有字节（含 UTF-8 BOM、YAML、4 字节 Emoji、raw HTML）逐字节 100% 恒等且 `invertPatches` 精确还原，PLAN-044 `Ctrl+S` 写盘与重开一致。 |
| **AC-02（V-02）** 块悬停 `+`/`⋮⋮` 手柄、块菜单/拖拽重排、`/` 斜杠菜单与选区 Bubble Menu 真实可用，跨模式单步撤销 | **通过** | `059-v02-gutter-slash-bubble-undo-vue`（28/28，`4240 ms`）+ 独立探针 P5–P8 + Chromium 实机探针 L1–L6 实证：`+` 与键入 `/`（含空文档与 YAML 后首部）打开双列斜杠面板支持过滤与键盘确认；`⋮⋮` 块菜单（10 类「转换为」、复制副本、上移/下移、删除块）与 HTML5 拖拽重排走单笔最小包围区间 `SrcPatch`；选区 Bubble Menu（加粗/斜体/删除线/行内代码/高亮 `==`/链接）与 `Ctrl+B`/`Ctrl+I`/`Ctrl+K` 正确包裹与智能剥离（含 4 字节 Emoji 与 CJK 边界）；每项块操作经 `EditorStore.RichPatch` 进入 CodeMirror 6 隔离事务，支持块态与源码态连续单步 `Ctrl+Z` / `Ctrl+Y` 撤销重做。 |
| **AC-03（V-03）** 越界/过期/只读/未支持块严格零改写并保持安全回退，双端（TS 引擎 + Rust 原生校验）一致 | **通过** | `059-v03-guards-and-parity`（18/18，`502 ms`）+ `auto-ui-runtime` `plan059_`（6/6）+ 独立探针 P3–P5、P7–P8 实证：raw HTML / YAML / `$CustomExt` 保持 `🔒 只读保护`（无拖拽/删除手柄，键入触发安全回退横幅且零改写、零写盘请求）；过期修订、错 `tab_uid`、越界偏移、只读文档 `RichPatch` 全部拦截计入 `rich_stale_dropped`；UTF-8 多字节字符中段（含 4 字节 Emoji `s0+1..3`）返回 `cut_codepoint`；代码块围栏闭合注入（`~~~`/```` ``` ````）与表格未转义 `|` 注入均以 `syntax_boundary:*` 拒绝；Rust `lossless.rs` 5 类块级补丁接口与 TS 引擎校验边界一致。 |
| **跨计划兼容（PLAN-052）** 不破坏 052 既有无损富文本门禁 | **通过** | `node scripts/editor-check.mjs --plan 052` **4/4 PASS（223/223 断言）**；仅将 052 用例按钮选择器兼容升级文案「块级富文本」，并将受保护块样例由围栏代码块（059 起已开放无损编辑）替换为缩进代码块，原有保护语义与断言完整保留。 |
| **SD-01 / SD-02 规范增量** | **冻结一致** | `docs/specs/editor-host-capabilities.md` §1.14 与 `docs/specs/editor-safety.md` §11 与实测能力、字节不变式及未覆盖限制一致；零 legacy `specs.json` 写入。 |

## 4. 实测记录（本会话亲跑，2026-12-25）

1. `PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_JADE_059_PORT=9597 AUTO_JADE_059_FRONT_PORT=5981 node scripts/editor-check.mjs --plan 059` → **3/3 PASS（83/83 断言）**：

| 用例 | 断言（实测 / 下限） | wallMs | ≤ 10000 ms |
| --- | --- | --- | --- |
| `059-v01-block-lossless-ops-vue` | 37/37（≥30） | `3041 ms` | 是 |
| `059-v02-gutter-slash-bubble-undo-vue` | 28/28（≥28） | `4240 ms` | 是 |
| `059-v03-guards-and-parity` | 18/18（≥18） | `502 ms` | 是 |

2. `PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_JADE_052_PORT=9598 AUTO_JADE_052_FRONT_PORT=5982 node scripts/editor-check.mjs --plan 052` → **4/4 PASS（223/223 断言）**：

| 用例 | 断言（实测 / 下限） | wallMs | ≤ 10000 ms |
| --- | --- | --- | --- |
| `052-v01-native-lossless` | 8/8（≥8） | `712 ms` | 是 |
| `052-v01-engine-lossless` | 147/147（≥140） | `148 ms` | 是 |
| `052-v02-vue-rich-edit` | 30/30（≥28） | `2061 ms` | 是 |
| `052-v03-vue-fallback-guards` | 38/38（≥32） | `1571 ms` | 是 |

3. `@autodown/engine` Vitest：`pnpm exec vitest run src/editor/engine/__tests__/lossless-rich-patch.test.ts src/editor/engine/__tests__/lossless-block-ops.test.ts` → **2/2 文件、16/16 用例 PASS（464 ms）**。
4. `auto-ui-runtime` 原生内核单测：`CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-059/target cargo test -p auto-ui-runtime --features autodown --lib -- plan059_ lossless` → **16/16 PASS（1.13 s，含 `plan059_` 6/6）**。

## 5. 独立对抗探针摘要

### A. `@autodown/engine/dist/editor.js` 逐字节探针（11/11 PASS）

全部写操作均以字节级切片比对验证 `nextBuf == origBuf[0..start] + patch.text + origBuf[end..]` 与 `invertPatches` 精确还原原字节：

- **P1（复合对抗文档建模）**：含 UTF-8 BOM + YAML frontmatter + CRLF + CJK + 4 字节 Emoji (`🚀`) + `[[欢迎]]` + `~~~python` 围栏 + 含 `` `a | b` `` 与 `\|` 转义的 3 列对齐表格 + `<div class="raw">` 原始 HTML，`.ad`/`.md` 均精确解析为预期 9 块，受保护边界零误判。
- **P2（任务 1 字节切换）**：`.ad`/`.md` 下 `[ ]` ↔ `[x]` 均精确改动 1 字节，BOM/YAML/CRLF/Emoji/raw HTML 逐字节恒等。
- **P3（`~~~` 围栏代码块与闭合注入拦截）**：保留 `~~~` 围栏切换语言、正文允许内嵌 ```` ``` ```` 并归一化 CRLF，内嵌 `~~~` 闭合行以 `syntax_boundary:fence` 拒绝且零改写。
- **P4（复杂 GFM 表格）**：同行存在 `` `a | b` `` 与 `转义 \| 保留` 时，编辑其他单元格、写入含 `\|` 文本、填充空单元格、追加行/列均保留对齐分隔行与同行特殊单元格；未转义 `|` 以 `syntax_boundary:table_cell` 拒绝。
- **P5（块移动边界与受保护跨跃）**：紧邻 YAML 交换首二块仅修补 `[h1.start, p1.end)` 不动 YAML；尝试移至 YAML 之前/移动 YAML/移动 raw HTML 均以 `protected_syntax:*` 拒绝；跨 raw HTML 移动末尾段落至表格前保持 raw HTML 逐字节不变；自移与相邻无操作返回 `noop_move`。
- **P6（插块边界）**：空文档 `""`、仅含 YAML 文档、BOM+YAML 文档首部插入（自动落于 YAML 之后）、无 EOF 换行文档末尾插入全部逐字节准确且可逆。
- **P7（删块边界）**：删除全文唯一块（含无尾换行）、BOM+唯一块（保留 3 字节 BOM）、BOM+YAML+唯一块（保留完整 BOM+YAML）均成功且 `invertPatches` 精确还原；YAML 与 raw HTML 严格拒绝删除。
- **P8（4 字节 Emoji 与 CJK 行内格式）**：`**`/`*`/`~~`/`==`/`` ` ``/`[text](href)` 在 `🚀表情` 边界包裹与智能剥离均精确；落入 `🚀` 内部 `+1/+2/+3` 字节均拒绝为 `cut_codepoint`；过期版本返回 `stale_version`。
- **P9（BOM 紧邻块操作）**：对紧随 `\uFEFF` 的首块执行转换、移位、复制均严守 `byteStart >= 3`，BOM 零损坏。
- **P10（带自定义标题的 Callout）**：`> [!TIP] 自定义标题` 切换类型与仅标题无正文 Callout 转换段落均准确保留原文本。
- **P11（列表 Enter 续项）**：有序列表编号自增（`1.` → `2.`）与任务项续项均保留缩进、标记与 CRLF。

### B. Chromium 实时 `auto-jade` 对抗探针（6/6 PASS）

- **L1**：空文档 `Empty.ad` 切入「块级富文本」键入 `/` 插入 H1 得 `# 标题 1`，单次 `Ctrl+Z` 逐字节归零为 `""`。
- **L2 / L3**：紧邻 YAML 的首可编辑块点「上移块」、末尾块点「下移块」均为安全空操作，原文与 YAML 零变更。
- **L4**：任务项末尾按 `Enter` 生成同级 `- [ ] 新项` 并保真 CRLF，单次 `Ctrl+Z` 完整撤销。
- **L5**：选中含 4 字节 Emoji 的 `段落含🚀`，实测 `Ctrl+B` 快捷键与 Bubble Menu 的高亮 `==`、删除线 `~~`、链接表单全部精确生效且保留 `[[双链]]` 与 CRLF。
- **L6**：`Escape` 仅关闭 `/` 斜杠菜单，不误触发宿主其他快捷键或丢失编辑态。

## 6. 发现与非阻断观察

**当前无阻断发现（0 blocking findings）。**

| ID | 级别 | 说明与影响评估 |
| --- | --- | --- |
| **O-1** | low（非阻断） | 空文档（`""`）下若点击左侧 `+` 手柄（而非键入 `/`）插块，`openSlashMenuForBlock` 默认 `convertEmpty=false`，`buildInsertAfterRange` 会前置 `\n\n`；仍为合法无损补丁且可单步 `Ctrl+Z` 还原为空文档，后续迭代可将空占位块点击 `+` 同步传入 `convertEmpty=true`。 |
| **O-2** | low（非阻断） | 当 Callout 首行带自定义标题（如 `> [!NOTE] 自定义标题`）时，引擎层完整解析并 100% 无损保留该标题字节，但 `EngineEditor.vue` 卡片头部目前仅渲染类型下拉与 `bodyLines`，未展示可编辑标题行（零字节损失）。 |
| **O-3** | low（非阻断） | 对已同时加粗斜体（`***text***`）的内层文字再次触发 `italic`（`*`）时，因 `doubleStarGuard` 防误拆 `**bold**` 会继续外包 `*` 而非剥离外层单 `*`；可通过 `Ctrl+Z` 还原，影响极小。 |

## 7. 规范增量与剩余限制

- **冻结规范增量**（已逐条核对，交由 T-05 随合入发布）：
  - `SD-01`：`docs/specs/editor-host-capabilities.md` §1.14
  - `SD-02`：`docs/specs/editor-safety.md` §11
  - `supersedes_spec_components`: `["docs/specs/editor-host-capabilities.md", "docs/specs/editor-safety.md"]`；`new_spec_components`: `[]`；`touched_goals`: `["docs/analysis/2026-12-25-obsidian-feishu-notion-experience-roadmap.md#plan-059"]`。
- **剩余限制（如实保留，未冒签）**：原生 AV 桌面窗口实机交互（`--desktop-only`）与实时多人协同（CRDT）未纳入本计划与无头验收范围。
- **待办门禁**：T-05（merge）复验合入三仓、归档计划并清理 `.wt/jade-059`。
