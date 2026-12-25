# PLAN-051 独立终审（T-04 · AC-04）

- plan_id: PLAN-051 · plan_revision: 2 · feature_name: 控制启动、输入、草稿和索引延迟
- review_scope: **final**（Round 2 聚焦复审，承接 Round 1 `needs_fix` 闭环）
- verdict: **`pass`**（AC-01..AC-03 全部由本审亲跑的定向用例、刷新后原始样本数学核验与自设对抗探针实证通过；Round 1 阻断缺陷 F-01、F-02 及非阻断观察 O-1 均在 `0e0bce4` 彻底修复并复验关闭；规范增量 SD-01 / SD-02 与实际行为及诚实时钟边界一致；无阻断实现缺陷）
- 审阅日期：2026-12-25
- reviewed_commit：
  - `auto-jade`：**`0e0bce4`**（父链 `9c8417d` → `e4c955f` → `4a483bf` → `0e0bce4`）
  - `auto-down`：**`5e754d0`**（基点 `9f69c39`，Round 1 已零缺陷通过，本轮维持不变）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与实现/work 会话分离），对已提交树做只读代码审计与实跑验证；未修改任何实现或测试代码。本审仅写入本评审文档与计划文档更新（documentation-only 提交）。
- 本会话亲测（非复用）：
  - **跨仓 diff 全量审读**：Round 1 审读 `auto-down`（`9f69c39..5e754d0`，5 文件）与 `auto-jade`（`9c8417d..e4c955f`，23 文件）；Round 2 审读修复提交 `0e0bce4` 全量 diff（`src/back/wsys.at`、`src/front/editor_store.at`、`src/back/lifecycle.at`、`tests/default-editor/051/{v03-coalesce-and-inc-index.test.mjs,cases.json,bench-baseline.json}`、`docs/specs/release-readiness.md`、`docs/plans/051-editor-performance-budget.md`）。
  - **`auto-down` 定向单测实跑（Round 1，基线未变）**：`pnpm exec vitest run src/editor/engine/__tests__/parse-cache.test.ts` → **5/5 PASS（860 ms）**；对抗探针 P2（32+ 复杂块/混合行尾/Unicode/格式切换/异步取消）**0 偏差**。
  - **无头选择器实跑（Round 2，`0e0bce4`）**：`AUTO_JADE_051_PORT=9517 AUTO_JADE_051_FRONT_PORT=5181 node scripts/editor-check.mjs --plan 051` → **3/3 PASS（117/117 断言）**，单案本体均 ≤10 s（§4.1）。
  - **自设独立对抗与边界探针（Round 2，`0e0bce4`，§5）**：
    - P1：重算刷新后的 `/home/zpm/autostack/plan-artifacts/plan-051/samples/*.json` 全部 5 组原始样本 `ceil(0.95*N)` 与零离群剔除，与 `bench-baseline.json` 100% 精确吻合；30/30 独立冷开 `walkCount === 0` 且 `wsApiCalls === 0`。
    - P3（F-01 + O-1 闭环）：实时后端 200 页语料 `tags_index` 48 个标签 0 个空 `paths`、`"性能基准"` 精确 200 页（删 1 档后 199 页）、`"daily100k"` 与 `"overview"` 精确映射、增量 ≡ 删缓存全量；删除后 `dirty.txt` 仅含干净相对路径且零 `\t` 配对残串。
    - P4（F-02 闭环）：实时生成 `EditorStore` 注入 `SaveSeq(0)` 瞬时 `err:transient` + 保存冲突后 `draft_state === "error"`（不再卡死 `"sending"`），随后连续 30 笔编辑（`erev` 4..33）自动恢复合并落盘并确认 `draft_conf === 33`、磁盘草稿与第 33 笔逐字节一致。
- 复用证据（如实标注）：预构建后端 `/home/zpm/autostack/.wt/jade-051/target/debug/auto-jade-e44d1241-back`、生成 Vue `gen/front/vue`、构建产物 `auto-down/.../dist/{index,parser}.js` 及刷新后的 `bench-baseline.json` 与 `/home/zpm/autostack/plan-artifacts/plan-051/samples/*.json` 为 work 产物；本审已核验 mtime 新鲜度与原始样本 P95 数学一致性，未重建二进制。
- 未运行：物理原生桌面（AV/Iced）显示呈现时钟（`--desktop-only`，本环境无物理桌面显示会话，§7 如实保留）；全量 `scripts/gate.mjs` 与其他计划用例（§6 禁止，归 PLAN-057 T-05）。
- 机器占用与清理：收尾核无残留 `auto-jade-*-back`/`vite.js` 进程，探针临时目录 `/tmp/plan051-*` 已清空。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-051/`，双仓均位于分支 `plan-051-dev`。审阅前及全部实测结束后 `git status --short` 均干净，无临时文件入库。

| 仓 | 角色 | 基点 | 受审 HEAD | 状态 |
| --- | --- | --- | --- | --- |
| `auto-jade` | 牵头受审仓 | `9c8417d` | **`0e0bce4`** | 干净 |
| `auto-down` | 增量解析引擎依赖 | `9f69c39` | **`5e754d0`** | 干净 |

- 制备物新鲜度核对（Round 2）：
  - `target/debug/auto-jade-e44d1241-back`（`15:25:25`）晚于最晚后端源 `src/back/{wsys,lifecycle}.at`（`15:24:55`）；
  - `gen/front/vue/src/stores/useEditorStore.ts`（`15:25:27`）晚于 `src/front/editor_store.at`（`15:24:55`）；
  - `auto-down/.../dist/{index,parser}.js`（`15:04:18`）晚于 `parse-cache.ts`（`15:04:10`）；
  - 双仓零 legacy `specs.json` 存在或写入。
- 语义基线：PLAN-051 r2（`docs/plans/051-editor-performance-budget.md`）§5–§7。

## 3. 验收 → 证据映射

### 3.1 AC-01（work，V-01）按拟议目标逐组冷开 ≤2 s、热开 ≤500 ms，超时不可剔除 — **通过（Vue 代理帧时钟轨）**

- **确定性 200 页深度 8 语料与 P95 口径**：`tests/default-editor/051/lib/corpus.mjs` 确定性生成 200 页（120 `.ad` + 80 `.md`，深度 8，100 KiB 日常上界 `104,617 B`，1 MiB 压力档 `1,052,866 B`），双生成 SHA-256 恒等（`e4684823...`）。探针 P1 对刷新后的 `/home/zpm/autostack/plan-artifacts/plan-051/samples/*.json` 逐一用 `sorted[ceil(0.95*N)-1]` 重算，N=30/30/50/50/500 零剔除、零非有限值，与 `bench-baseline.json` 逐项精确吻合。
- **独立单文件零工作区遍历**：`051-v01-open-and-zero-walk`（31/31，`4155 ms`）确认独立冷开 `walk_count === 0`、零 `/api/(tree|link_index|tags_index|page_names|trash_list)` 请求、文件目录与 cwd 零 `.auto-jade/`，首键立即生效；探针 P1 核实 30/30 次独立冷开原始分段全部 `walkCount === 0` 且 `wsApiCalls === 0`。
- **预算达标与时钟诚实性**：独立冷开 P95 **`462.133 ms`**（max `1361.677 ms` ≤ 2000 ms）、工作区冷开 P95 **`450.231 ms`**（≤ 2000 ms）、独立热开 P95 **`32.600 ms`**（≤ 500 ms）、工作区热开 P95 **`48.400 ms`**（≤ 500 ms）。`bench-baseline.json`、Plan §9 与 `docs/specs/release-readiness.md` §8 均如实标明为无头 Chromium `requestAnimationFrame` 代理帧时钟，未冒充物理原生桌面 VSync 时钟。

### 3.2 AC-02（work，V-02）日常输入 P95 ≤50 ms，大文件无崩溃、丢字或静默改写 — **通过（Vue 代理帧时钟轨）**

- **日常 100 KiB 输入延迟与零键入期全库重建**：刷新后 `bench-baseline.json` 500 次 ASCII+CJK 连续输入 P95 **`22.954 ms`**（≤ 50 ms，max `29.053 ms`）；`051-v02-typing-and-1mib`（26/26，`7724 ms`）期间 `indexCallsDuringTyping.length === 0`，零丢字。
- **`auto-down` `ParseSession` 增量复用与取消（`5e754d0`）**：`parse-cache.test.ts` 5/5 PASS；探针 P2 覆盖 32+ 复杂块突变、CRLF→混合行尾、`.ad`↔`.md` 切换与异步修订取消，**0 例结构或字节偏移偏差**。未触碰 `markdown_parser.at` / `outline.ts`。
- **1 MiB 压力文档单列观察**：`051-v02-typing-and-1mib` 完成 1 MiB 文件打开、中文输入、`SaveSeq(0)` 保存落盘与关闭重开，磁盘与重开缓冲 **100% 逐字节恒等**；`bench-baseline.json` 单列记录打开 `503.714 ms`、输入 P95 `148.932 ms`、保存 `4089.064 ms`、重开 `118.962 ms`、后端峰值 RSS `31.29 MiB`、浏览器 JS Heap `87.45 MiB`，不套小文件预算。

### 3.3 AC-03（work，V-03）省下的写入或计算没有牺牲草稿和索引正确性 — **通过（F-01 / F-02 / O-1 均已修复并闭环）**

- **草稿检查点合并、强制排空与故障恢复**：`051-v03-coalesce-and-inc-index`（60/60，`1770 ms`）与探针 P4 验证 80 ms 去抖自动排空、≥24 未确认修订中段放行、`QuitKeepClose`/`ConfirmKeepClose`/`SaveSeq`/`DraftForceDrain` 强制排空、重启恢复最新修订逐字节一致、`draft_conf` 单调不退步、关闭失败保持标签，以及 `SaveSeq` 预排空瞬时失败 + 保存冲突后重置 `draft_state = "error"` 且后续连续 30 笔编辑自动恢复落盘并确认 `draft_conf === 33`（F-02 闭环）。
- **增量工作区索引精确一致与损坏/陈旧保护**：`tags_json` pass-2 恢复 `i2 = i2 + 1`（F-01 闭环），200 页语料 48 个标签 0 个空 `paths`、`"性能基准"` 200 页（改/删后 198/199 页）、`"daily100k"` / `"inline_inc_051"` / `"inc-tag-alpha"` 精确映射，刷新后的 `tags_index` 缓存命中耗时 **`18.884 ms`**；`link_index`/`tags_index`/`page_names`/`search_wiki` 在编辑、同秒同字节覆写、改名、移动、删除进回收站与 `trash_restore` 后与删缓存独立重建 **100% 逐字节恒等**；删除写入干净路径至 `dirty.txt`（O-1 闭环）；5 类损坏缓存自动回退 `rebuild-after-corrupt` 且恢复逐字节一致；前后端 `seq+gen` / `gen.txt` 守卫防止过期结果回填。

### 3.4 AC-04（review）独立核验 — **本文（通过）**

- 经过 Round 1 独立发现 F-01/F-02/O-1 并退回 T-03，以及 Round 2 在 `0e0bce4` 上完成全量复跑与原失败探针回归，所有缺陷均有可重放输入、实际差异及关闭实证。

## 4. 实测记录（本会话亲跑，2026-12-25）

### 4.1 定向测试实跑（Round 2，`0e0bce4`；`auto-down` `5e754d0` 复用 Round 1）

| 仓 / 入口 | 用例 | 断言（实测 / 清单下限） | 本体 wallMs（本次 / work） | ≤10s | 结果 |
| --- | --- | --- | --- | --- | --- |
| `auto-down` Vitest | `src/editor/engine/__tests__/parse-cache.test.ts` | 5/5 tests（Round 1，基线未变） | 569 ms（total 860 ms） | 是 | PASS |
| `auto-jade` `--plan 051` | `051-v01-open-and-zero-walk` | 31/31（≥28） | 4155 / 4105 | 是 | PASS |
| `auto-jade` `--plan 051` | `051-v02-typing-and-1mib` | 26/26（≥23） | 7724 / 7405 | 是 | PASS |
| `auto-jade` `--plan 051` | `051-v03-coalesce-and-inc-index` | 60/60（≥50） | 1770 / 1806 | 是 | PASS |

命令：
- `PATH="/usr/lib/chatgpt/resources:$PATH" CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-051/target AUTO_JADE_051_PORT=9517 AUTO_JADE_051_FRONT_PORT=5181 node scripts/editor-check.mjs --plan 051`

## 5. 独立对抗与边界探针（Round 2 回归结果）

| 组 | 场景 | Round 1 (`e4c955f`) | Round 2 (`0e0bce4`) |
| --- | --- | --- | --- |
| P1 | 重算 `/home/zpm/autostack/plan-artifacts/plan-051/samples/*.json` 5 组原始样本（N=30/30/50/50/500）`ceil(0.95*N)` 与 `bench-baseline.json` 核对；30/30 独立冷开 `walkCount===0` & `wsApiCalls===0` | 通过 | **通过**（刷新后 100% 精确一致） |
| P2 | `auto-down` `ParseSession` 32+ 复杂块突变（`.ad` & `.md`）、CRLF→混合行尾、格式切换、异步取消 | 通过（0 偏差） | 复用（`5e754d0` 未变） |
| P3a | 实时后端 200 页语料 `GET /api/tags_index?path=&depth=8` 真值核验 + `delete_page` `dirty.txt` 洁净核验 | 失败（**F-01**） | **通过**（0 空 `paths`，`性能基准` 200→199 页，增量≡全量，`dirty.txt` 零 `\t`） |
| P3b | 实时后端同秒同字节覆写、`move_page`、`delete_page`、`trash_restore`、5 类损坏缓存、并发失效后静默一致 | 通过 | 复用 + P3a 联动确认 |
| P4a | `EditorStore` 80 ms 去抖自动排空、26 笔连打中段放行、`ConfirmKeepClose` 强制排空、写失败保标签、`DraftForceDrain` 恢复 | 通过 | 复用（未受影响） |
| P4b | `SaveSeq(0)` 预排空遇 `err:transient` + 保存冲突后继续连续输入 30 笔（`erev` 4..33） | 失败（**F-02**） | **通过**（`state="error"` → 恢复落盘，`conf=33`，磁盘逐字节匹配） |

## 6. 发现与关闭依据

### 已关闭发现（Round 1 → `0e0bce4` 验证关闭）

- **F-01（阻断 → 已关闭）**：`src/back/wsys.at:3039` `tags_json` pass-2 步进误写 `i2 = i + 1` → 已恢复为 `i2 = i2 + 1`，重建后端二进制，刷新 `bench-baseline.json`（真实 `incTagsMs: 18.884 ms`），并在 `v03` 补齐 200 页全量与变更后真值断言；Round 2 探针 P3a 与 `v03` 60/60 实证关闭。
- **F-02（阻断 → 已关闭）**：`src/front/editor_store.at:2064-2079` `SaveSeq` 预排空失败缺少 `else` 分支导致 `draft_state` 卡死 `"sending"` → 已在第 2078 行补齐 `else { .tabs[j].draft_state = "error"; console_log("draft-error: " + fd_doc + " " + fdr) }`，重新生成 `gen/front/vue`，并在 `v03` 补齐故障注入恢复回归；Round 2 探针 P4b 实证关闭。
- **O-1（低优先级 → 已关闭）**：`src/back/lifecycle.at:1707` 已改为 `wsys.index_invalidate_path(lc_pair_old(dtrash[it]))`，`v03` 与探针 P3a 均证实删除后 `dirty.txt` 无 `\t` 配对残串。

### 剩余非阻断观察（不阻断放行）

- **O-2（info · 原生 AV 轨空闲去抖定时器边界）**：80 ms 空闲排空定时器（`__draftCoalesceTimers`）由 `scripts/regen-vue.mjs` 注入，仅覆盖 Vue 轨；原生 AV 轨目前依靠 24 修订上限与 Save/Close/Quit 同步强制排空，空闲停顿未自动落盘。`docs/specs/draft-recovery.md` §7 已据实标注调度实现位于 `regen-vue.mjs`。
- **O-3（info · 延迟索引期 `titles` 显示名水合）**：工作区冷开延迟 `LinksRefreshOf` 后，在首次打开反链/悬空/孤页面板或触发链接刷新前，`.titles` 为空（侧栏/标签以文件名 stem 显示），属冷开延迟优化的合理权衡，如实记入。

## 7. 规范增量与待交付门禁

- **冻结文档增量**：
  - `SD-01` → `docs/specs/release-readiness.md` §8（已与刷新后的 `bench-baseline.json` 数字对齐，诚实分列无头代理帧时钟与原生桌面 VSync 时钟、单列 1 MiB 观察边界）；
  - `SD-02` → `docs/specs/draft-recovery.md` §7（草稿检查点合并、不退步水位与退出强制排空）；
  - `supersedes_spec_components`: `docs/specs/release-readiness.md`, `docs/specs/draft-recovery.md`；`new_spec_components: []`；`touched_goals`: `docs/analysis/2026-12-22-default-editor-roadmap.md#plan-051`；
  - legacy `specs.json`：零写入。
- **保留未覆盖限制（不冒签）**：原生桌面（AV/Iced）物理显示呈现时钟（VSync/SwapBuffers，`--desktop-only`）待带物理图形会话真机单独出表；全量 `scripts/gate.mjs` 与 150 页旧矩阵归 PLAN-057 T-05。
- **下一步**：计划状态置为 **`reviewed`**（`current_step: 4`，勾选 T-04），移交 **T-05（merge）** 核对合入版本、沉淀规范状态（将 §8/§7 状态标为已交付）、更新路线表与归档引用。
