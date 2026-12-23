---
plan_id: PLAN-042
status: archived
completion_kind: delivered
feature_name: 定义两种格式的原文范围与保真样本
author: [codex]
created_at: 2026-12-22T08:08:22Z
updated_at: 2026-12-23T12:00:00Z
plan_revision: 4
current_step: 5
total_steps: 5
depends_on: [PLAN-041]
affects: [auto-jade, auto-down, auto-ui, auto-lang]
supersedes_spec_components:
  - docs/specs/editor-host-capabilities.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-22-default-editor-roadmap.md#plan-042
---

# PLAN-042 · P0 · 定义两种格式的原文范围与保真样本

## 0. 变更摘要

**auto-down 牵头。** Rust 与 TS 在同一份原文上定位同一段内容，无法定位时拒绝回写。

前置为 [041](041-editor-runtime-and-scoped-checks.md) 的交付回执。交付后按[路线表](../../analysis/2026-12-22-default-editor-roadmap.md#plan-042)移交。

## 1. 目标

让源码编辑、富文本、链接和大纲共享一套不会误伤其他字符的坐标。把“只改指定位置”变成独立于序列化器的可复用断言。

## 2. 架构方案

文件原文进入解析器，附带格式、版本和原始位置映射。返回节点及可核实的半开区间。调用者按原字节切片，规范化的渲染结果永远不能作为预期原文。

| 仓库 | 交付责任 |
| --- | --- |
| auto-jade | 把 14 页样例、本仓 `README.md`、`README.cn.md` 和定向样本制成可重放的只读副本，写明每次预期编辑所在的字节区间。 |
| auto-down | 主改 `auto/parser` 及生成流程，扩展行内标记、目标与原文映射，验证 Rust 和 TS 消费结果。**r2**：落在新增的单源模块 `auto/parser/source_map.at`（见 §5 实施修订）；`block_model/markdown_parser.at` 未改，`ial.rs` 按源重新产出。 |
| auto-ui | 验证 `autodown_editor/core.rs` 和源码控件用真实光标选择同一原文片段，明确字符索引转换点。**r2**：以 `autodown_editor/core.rs` 内的单测落地（§9）。 |
| auto-lang | 若 Auto 转 TS/Rust 的索引或字符串运算确有分歧，提供最小生成用例并修正对应生成路径。正常时只固定工具版本。 |

## 3. 技术栈

Auto 解析源、Rust、TypeScript、Vitest、二进制夹具。文中路径以所属仓库为准。端别、版本和仓间路径按[设计约定](../../ARCHITECTURE.md#default-editor-design)核对。

## 4. 需求分析与背景调查

`auto/parser/block_model.at` 已有 `SourceRange`，`src/parser/source-ranges.ts` 的 `locateBlockRows` 处理块行。块行号不足以定位同一行的两个同名链接。已有序列化测试允许样式归一化。

auto-down 088 只归因出版模板耗时。这里限定 `autodown/packages/engine` 解析与源位置。参见[评估实录](../../analysis/2026-12-22-default-editor-readiness.md)、[路线与基线](../../analysis/2026-12-22-default-editor-roadmap.md#plan-042)及[editor-host-capabilities](../../specs/editor-host-capabilities.md)。本轮授权为制定计划，未变更实现、关联或发行状态。

## 5. 详细设计

以完整 UTF-8 文件首字节为 0，BOM 计入偏移但不可落入编辑区，换行按实存宽度计。解析若剥离 YAML、转换 CRLF 或移除表格属性行，保留反向映射。分别标记 Markdown 链接、AutoDown 双链、代码、转义、未知段。跨端输入带版本。越界、切断码点、重叠或失效范围拒绝整批补丁。除 16 份基线外至少固化 15 个定向输入，含空串、中文和 emoji、混合换行、尾空行、表格、缩进与围栏代码、图片标题、转义和未知扩展。夹具固定 auto-jade@db45539 的两份 README 和 14 页完整文件，保留 YAML。另保留评估时 13 份去头正文的对照口径，二者分别报告。Rust 在 `rust/tests/parse_parity.rs` 同层增加本案命名用例，TS 在 `src/parser/__tests__/` 增加对应文件，只跑新增样本。

**兼容与回退**　保持既有解析、导出及排版 API。新位置缺失时可照常读，调用者须切到源码。生成文件随源重新产出，禁止仅修补一端产物。

### 规范增量

- SD-01 · `docs/specs/editor-host-capabilities.md` · 补足原文位置、版本、不可定位状态与宿主消费约束。对应 AC-01、AC-02、AC-03。

交付时据实更新架构中的已支持范围与路线表本行，保留未验证限制。

**r2 实施修订（2026-12-23，work，范围内等价修正；r3 为复审修复，见 §9）**

1. **坐标层落在新增单源模块** `auto/parser/source_map.at`（`parseSourceMap` / `applySourcePatches` / `invertPatches` / `sourceVersion` / `unitOffsetOfByte`），同一轮 `gen.mjs --source-map-only` 产出 `src/parser/source-map.ts` 与 `rust/src/source_map.rs`。块树仍是规范化视图，行内标记与目标以「原文语法段」（`md_link` / `md_image` / `wiki_link` / `code` / `escape` / `unknown`）报告，区块行取自真实解析器并经 `sourceRows` 反向映射。
2. **不改 `block_model.at` / `markdown_parser.at`**：它们依赖的旧 `a2ts`/`a2r` 发射器已从 auto-lang master 删除（PLAN‑1315），现行 `auto` CLI 在 Linux 上拒绝 `trans … ts`，这两个模块在本机无法重新产出；仅在能同时产出两端的前提下改动它们。`rust/src/ial.rs` 缺 `ial.at` 于 2026‑12‑02 新增的 `sourceRows`（当时只重生成了 TS），本计划按源重新产出。
3. **跨端分歧**（最小生成用例见 §9，交 auto-lang）：`.trim()` 对 U+FEFF 的处理两端不同；`for c in s` 的循环变量经 `.to(str)` 在 a2r 上发射为 Debug 形式。坐标层以可移植写法绕开，并在引擎 README 登记。
4. **测试布局**：auto-jade `tests/default-editor/042/`（夹具、独立预期、5 个无头用例）；auto-down `tests/default-editor/042/`（由同一预期派生的引擎语料，TS `src/parser/__tests__/source-map-042*.test.ts`、Rust `rust/tests/source_map_042.rs` 同跑）。

## 6. 测试设计

**本系列在审核前和合并前只测试本计划新增或修复的能力。完整功能测试套件仅在 [PLAN-057 最终阶段 T-05](../057-final-regression-and-bugfix.md#final-suite) 执行。** 开发、复审、合并均不得调用全量 gate、完整 UI 矩阵或历次计划的累计回归。

沿用 041 拟建选择器。work 在 `tests/default-editor/042/` 新增本案清单和用例，执行 `node scripts/editor-check.mjs --plan 042` 仅跑无头项。本案用无头浏览器或离屏控件完成，无需占用用户桌面。原生和 Vue 分别验证实际消费路径，相同后端与配置共享一次结果。所列验证均未执行。

| 用例 | 输入及生产入口 | 断言与证据 |
| --- | --- | --- |
| V-01 → AC-01 | 将 `docs/releases/v0.1.0-rc/sample-workspace/wiki/` 与固定 README、定向文件交给双端解析入口。 | 逐项对照手写期望切片与偏移，比较每端输出。空文合法且允许在起点插入。 |
| V-02 → AC-02 | 在 BOM、YAML、CRLF、中文、emoji 后放两个同名链接，另放行内代码、围栏和转义例。 | 只选中第二个真实目标，替换再逆转恢复全文件。代码和转义不产生可改写链接。 |
| V-03 → AC-03 | 提交旧修订、越界、切进 emoji 的偏移和重叠补丁，混入一个合法编辑。 | 两端均报告原因，文件和修订不变。单独合法编辑只改指定范围。 |

work 记录命令、候选提交、环境、期望与实测值、原始证据路径和未覆盖项。review 独立核对实际消费路径和正反例，merge 核对提交与证据归属。漏测、跳过或零断言不得记为通过。

## 7. 验收标准

- AC-01（work，V-01）样本有版本和独立预期，双端可编辑片段与原文逐字节一致。
- AC-02（work，V-02）原文到视图再返回无偏移，语法排除域有效。
- AC-03（work，V-03）不可信范围不会部分生效，未知语法可原样留存。
- AC-04（review）独立核验 AC-01、AC-02、AC-03，缺陷有可重放输入、实际差异及关闭依据。
- AC-05（merge）归档版本与受审版本一致，规范、仓间依赖、证据链接及剩余限制可追溯。

## 8. 执行步骤

拟用分支 `codex/jade-042-source-ranges-and-fixtures`，按实际改动仓使用 `/home/zpm/.codex/worktrees/jade-042/<repo>`。开工登记真实基点、上游版本和工作树，评审复用同树。

- [x] T-01（work · 核对前置 · V-01/AC-01）auto-jade、auto-down 在 `tests/default-editor/042/` 固化独立预期和原始输入，登记哈希及期望表。
- [x] T-02（work · 依赖 T-01 · V-02/AC-02）auto-down 从 `auto/parser` 生成两端结果，auto-ui 对接坐标转换，分歧由 auto-lang 以最小输入定位。
- [x] T-03（work · 依赖 T-02 · V-03/AC-03）auto-down、auto-jade 在范围应用入口加入拒绝及反向还原断言，记录两端实际切片。
- [x] T-04（review · 依赖 T-03 · AC-04）按 §6 复核本案验收，记录独立结论。修复返回对应 work 步骤，失效证据重取。
- [x] T-05（merge · 依赖 T-04 · AC-05）核对实际合入版本，沉淀 §5 规范、更新路线与归档引用，记录关闭回执。

## 9. 复审记录

- 2026-12-22 · `stage: new` · PLAN-042 r1 · `outcome: pass` · `next: work`。仅完成计划编制。待 [041](041-editor-runtime-and-scoped-checks.md) 交付后从 T-01 开始。开发、独立复审与合并均待执行。

## 10. 待澄清事项

无待定产品决策。若实际平台能力与上述约定不符，由牵头仓记录最小复现与解锁条件，保留未验状态。

- 2026-12-23T05:50:00Z · `stage: work` · PLAN-042 r2 · `outcome: pass` · `execution_done` ·
  worktrees `/home/zpm/.codex/worktrees/jade-042/<repo>` · branch
  `codex/jade-042-source-ranges-and-fixtures` · commits: auto-jade `62b15a7` (T-01
  fixtures + independent expectations), `b69ecf1` (5 scoped cases), `5f4db8e` (SD-01
  spec); auto-down `4e0b046` (source_map.at → TS + Rust, tests, bridge), `1ab305b`
  (single-pass byte walks, BOM-neutral block rows, ial.rs regenerated), `3432d57`
  (docs); auto-ui `79fc35b4` (real-cursor test). auto-lang unchanged `59b4e8259`
  (dependency sibling only). Bases: auto-jade main `38bed0b`, auto-down master
  `48cd962`, auto-ui master `278837b4`.
  **Toolchain**: the current `auto` CLI cannot regenerate the engine (legacy
  a2ts/a2r deleted in auto-lang, PLAN-1315; `trans … ts` is Windows-only). The
  emissions were produced with `auto-lang-core@a4b98e854` (2026-12-02) behind a
  scratch wrapper — recipe and sources in `plan-artifacts/plan-042/tools/legacy-trans/`.
  Reproduction check on untouched modules: ial / block_model / serializer TS raw
  byte-identical; markdown_parser differs in 25 lines of emitter formatting only.
  **T-01 / V-01 / AC-01**: `tests/default-editor/042/` — 20 directed inputs,
  READMEs pinned at `db45539` (hash == git blob), the 14 pages and the 13-page
  `body_of` baseline; `expectations.json` derived from literal byte anchors /
  plain regex (never the engine). `042-v01-fixtures` 1610/1610 (0.074 s).
  `042-v01-parity` 2227/2227 (1.130 s): 50 inputs, TS (engine `./parser` exit under
  vitest) and Rust (`autodown-core` bridge) answers byte-identical; links equal the
  expectations both ways; measures reported separately — directed 344, page 726,
  readme 496, body 654 assertions.
  **T-02 / V-02 / AC-02**: `042-v02-roundtrip` 113/113 (0.920 s) — the second
  same-name link after BOM/YAML/CRLF/CJK/emoji is selected, the first untouched;
  fence, indented code, inline code, escapes and `[[[` yield no link; every page
  and body round-trips byte for byte and revision. auto-ui
  `plan042_real_cursors_select_the_same_source_fragment` (1 passed, 0.67 s;
  `cargo test -p auto-ui-runtime --features autodown --lib plan042`, Linux aarch64;
  evidence `plan-artifacts/plan-042/evidence/auto-ui-plan042-test.log`): the
  rich-text core's live selection and the source control's real Shift+Right keys
  select the fragment the engine names; conversion points recorded in the test and
  in `editor-host-capabilities` §1.6. Engine legs: TS `source-map-042.test.ts`
  104/104 (0.907 s), Rust `source-map-042 check` 20 cases / 458 + 17 assertions.
  **T-03 / V-03 / AC-03**: `042-v03-reject` 233/233 (2.140 s) — 15 reject batches
  (stale revision, out of range, cut into emoji, BOM region, overlap, a legal edit
  mixed with an invalid one) refused as a whole with reasons, file and revision
  unchanged; 6 accept batches change only their ranges and invert back;
  `042-engine-corpus` 19/19 (0.792 s). Selector: `node scripts/editor-check.mjs
  --plan 042` 5/5, 5.09 s wall, every new case ≤ 2.4 s. Regression of the
  regenerated `ial.rs`: `autodown-core` crate `cargo test` 10/10 binaries ok
  (0.46 s, includes the parse parity golden).
  **Findings for other owners**: (1) pre-existing drift — `rust/src/ial.rs` lacked
  `sourceRows` (fixed here by regeneration); (2) a2r/a2ts divergences with minimal
  cases in `plan-artifacts/plan-042/evidence/divergences/` — `.trim()` vs U+FEFF,
  `for c in s` + `.to(str)` → `format!("{:?}", c)`; (3) the legacy parser's
  `scanLink` closes a label at the first `]`, so `[![alt](img)](url)` parses as a
  truncated link (the source map reports the outer link per CommonMark; unchanged
  here); (4) auto-lang has no living legacy emitter to fix — routed to the ACE
  A2R lane owner.
  **Limits**: host (`src/front`, `src/back`) does not consume the source map yet
  (043 onward); real-window cursor wiring, IME, Wayland/Windows unverified;
  regeneration of the engine now needs the recorded legacy toolchain; block kinds
  for a BOM file are the parser's reading without the BOM.
  **Pending**: T-04 independent review, T-05 merge / archive / roadmap.

- 2026-12-23T10:30:00Z · `stage: review` · PLAN-042 r2 · `outcome: needs_fix` ·
  `review_scope: final` · independent reviewer (separate context, read-only)
  at auto-jade `85c9d1d`, auto-down `3432d57`, auto-ui `79fc35b4`, all clean.
  Reproduced: selector 5/5 (max case 2.26 s), TS 104/104, Rust crate 10/10,
  auto-ui 1 passed 0.68 s; expectations re-derived byte-identical; a /tmp
  regeneration with the recorded legacy toolchain reproduced every 042
  artifact byte for byte. AC-01/02/03 pass. Findings:
  **F-02 (high)** — a fence or a 4+-column indented row inside a list item
  was inline-scanned: `- item\n  \`\`\`md\n  [not](a)\n  \`\`\`\n` reported
  `md_link 17..25` (both ends); falsified the unconditional "代码内不产生链接".
  **F-01 (medium)** — `.trim()` on U+FEFF away from offset 0 split the ends
  (`a\n\uFEFF\n[b](c)`: block rows differ; `[[\uFEFF首页]]`: target range
  differs). **F-03 (low)** `locatable=false` unreachable; spec cited corpus
  evidence that cannot exist. **F-04 (low)** counts ("13 bodies" is 14
  entries, 13 non-empty) and a not-yet-existing archive path in a README.
  **F-05 (medium, pre-existing, outside this plan's files)** — committed
  `src/parser/block-model.ts` carries a hand-written plan-062 hunk absent from
  `block_model.at` and the Rust twin; a full `gen.mjs` run would silently
  revert it. Next: work repair, then re-review.

- 2026-12-23T10:55:00Z · `stage: work` · PLAN-042 r3 · `outcome: pass` ·
  repair of the T-04 r2 findings (no new scope). auto-down `9a574fe`,
  auto-jade `386f6bd`; auto-ui unchanged `79fc35b4` (its test re-run against
  the repaired crate: 1 passed, 0.68 s).
  **F-02**: `parseSourceMap` tracks a fence row by row inside every block and
  treats a row indented 4+ columns past its container's content column
  (`containerIndent`) as indented code — neither is scanned for links.
  **F-01**: no `.trim()` in the module (`trimAscii` / `isBlankCode`: space,
  tab, CR, LF), and the block-row parser is fed the text with every U+FEFF
  removed, so its own `.trim()` can no longer split the ends. Both fixes are
  in the one Auto source and regenerated on both targets in one run.
  **F-03/F-04**: spec §1.6 row reworded (defensive flag, no corpus can
  trigger it); README notes the nesting rules and the `invertPatches`
  precondition; counts fixed. **F-05**: not touched (pre-existing, not in
  this plan's files); recorded here for the merge ledger and the auto-down
  owner — folding plan-062 into `block_model.at` is the follow-up.
  Evidence: directed inputs 21–25 added with byte-anchored expectations
  (FEFF row, FEFF wikilink, list fence, list indented code, BOM + `$ext(`).
  `node scripts/editor-check.mjs --plan 042` 5/5 — `042-v01-fixtures`
  1660/1660 (0.040 s), `042-v01-parity` 2319/2319 (1.091 s; directed 436,
  page 726, readme 496, body 654; 110 answers byte-identical across ends),
  `042-v02-roundtrip` 113/113 (0.941 s), `042-v03-reject` 233/233 (2.253 s),
  `042-engine-corpus` 19/19 (0.771 s). Engine: TS 124/124, Rust
  `source-map-042 check` 25 cases / 559 + 17 assertions, crate `cargo test`
  10/10 binaries. **Pending**: T-04 re-review, T-05 merge.

- 2026-12-23T11:00:00Z · `stage: review` · PLAN-042 r3 · `outcome: needs_fix` ·
  `review_scope: final` · same independent reviewer at auto-jade `1faca4d`,
  auto-down `9a574fe`, auto-ui `79fc35b4`, all clean. F-01, F-03, F-04, F-05
  closed / correctly handed off; 59/59 fuzz answers byte-identical; selector
  5/5 (max 2.15 s). **F-02R (medium, residual of F-02)** — the fence tests
  used the ABSOLUTE indent and never removed a blockquote marker, so four
  CommonMark-valid shapes still reported a link inside code on both ends:
  a fence 2–3 columns past a list item's content column (`- item\n    \`\`\`md…`),
  the same in a nested list, in an ordered list (`10. item`), and any fence in
  a blockquote (`> \`\`\`md`). The corpus could not see this class: the
  independent fence regex also only strips column-0 fences (noted for 057).

- 2026-12-23T11:10:00Z · `stage: work` · PLAN-042 r4 · `outcome: pass` ·
  repair 2 (no new scope). auto-down `767f978`, auto-jade `ef460f6`; auto-ui
  unchanged `79fc35b4` (its test re-run: 1 passed, 0.68 s). **F-02R**: a row
  is read after one blockquote marker (`unquote`) and relative to the
  container's content column — a fence opens and closes at most 3 columns
  past it; README states the two safe-direction approximations (tab = 4
  columns; `1.item` without a blank). Directed inputs 26–28 added with
  byte-anchored expectations (list fence at +2, blockquote fence, nested list
  fence); `cases.json` wording (F-04 residue). `node scripts/editor-check.mjs
  --plan 042` 5/5 — `042-v01-fixtures` 1684/1684 (0.053 s), `042-v01-parity`
  2376/2376 (1.104 s; directed 493, page 726, readme 496, body 654; 116
  answers byte-identical), `042-v02-roundtrip` 113/113 (0.908 s),
  `042-v03-reject` 233/233 (2.294 s), `042-engine-corpus` 19/19 (0.783 s).
  Engine: TS 136/136, Rust `source-map-042 check` 28 cases / 628 + 17
  assertions, crate `cargo test` 10/10 binaries. **Pending**: T-04 re-review,
  T-05 merge.

- 2026-12-23T11:40:00Z · `stage: review` · PLAN-042 r4 · `outcome: pass` ·
  `review_scope: final` · the same independent reviewer at auto-jade `da4fa65`,
  auto-down `767f978`, auto-ui `79fc35b4`, all clean. F-02R closed: the four
  round-2 shapes (list fence at +2, nested list, ordered list, blockquote) now
  hide the link; 16 fresh adversarial probes and 22 answers byte-identical.
  Regenerated twins byte-identical in a fresh /tmp copy with the legacy
  toolchain; inputs 26–28 byte-identical across repos and their
  expectations re-derived identically. Reviewer's own runs: selector 5/5
  (5.247 s wall, max case 2.34 s), TS 136/136, Rust crate 19 tests / 10
  binaries 0 failed, auto-ui 1 passed (0.68 s). Residuals accepted as limits
  (cross-end consistent, outside the §1.6 claim): R1 a fence in a blockquote
  nested in a list, R2 a two-level quote (`> >`) — the link inside is still
  reported; recorded in DEBTS.md for 057. No reports directory exists in this
  repository; closeout evidence stays in this section (as for 041).

- 2026-12-23T11:50:00Z · `stage: merge` · PLAN-042 r4 · checkpoints
  `prepared` / `landed` / `canonical_verified`. Reviewed heads auto-jade
  `1723598` (docs-only descendant of the reviewed `da4fa65`: the review
  receipt), auto-down `767f978` + docs-only `339ee56` (README sentence made
  precise for R1/R2; no code), auto-ui `79fc35b4`. auto-ui master had moved
  (`9d24709b`, launcher-006): rebased in the worktree → `61ba000e`,
  `git range-diff` `=`, its test re-run after the rebase 1 passed (0.68 s).
  Landed fast-forward: auto-jade `main` `38bed0b..1723598`, auto-down
  `master` `48cd962..339ee56`, auto-ui `master` `9d24709b..61ba000e` (ref
  updated by fetch into master; the auto-ui main checkout stays on
  `spark-desktop-parity` with its own uncommitted work, untouched). Landed
  verification on the auto-jade main checkout: `node scripts/editor-check.mjs
  --plan 042` 5/5 (1684 / 2376 / 113 / 233 / 19). Preparation note: the
  auto-down main checkout has no `node_modules` and no bridge binary, so the
  first run failed closed (`vitest missing … run pnpm install`) 1/5; the
  recorded run points `AUTODOWN_ENGINE_DIR` at the prepared engine worktree,
  whose tree is identical to auto-down `master`. Log:
  `plan-artifacts/plan-042/evidence/landed-main-selector.log`. Batch
  regression: deferred to PLAN-057 per the series rule.

- 2026-12-23T12:10:00Z · `stage: merge` · PLAN-042 r4 · checkpoints
  `archived` / `cleaned` · `outcome: pass`. Archive commit auto-jade `6102051`:
  plan moved here (`status: archived`, `completion_kind: delivered`, 5/5
  steps), links re-based and checked, roadmap row 042 → archived/delivered
  with "下一项 043", `docs/README.md` header, 043's links, ARCHITECTURE
  note, parity-ledger v47 (SD-4201), DEBTS.md D-042-1..7, spec §1.6 evidence
  column (inputs 26–28). Cleanup: every worktree tip verified an ancestor of
  its default branch (auto-jade `main`, auto-down `master`, auto-ui `master`),
  all trees clean; groups `/home/zpm/.codex/worktrees/jade-042` and
  `jade-042-tool` removed with the merged branches (the auto-ui branch needed
  `-D`: its default checkout is on `spark-desktop-parity`, which does not
  contain master). Scratch `plan-artifacts/plan-042`: 68315 files /
  40,262,808,264 bytes of disposable build output removed (0.63 s); kept 58
  files / 1,757,410 bytes (logs, `evidence/`, `repro/`, generator scripts,
  `tools/legacy-trans` source + `RECREATE.md`; binary sha256 `2e492685…`).
  Retention registry updated (`status: cleaned`). Untouched: the auto-ui,
  auto-lang and auto-web main checkouts with their own uncommitted work.
