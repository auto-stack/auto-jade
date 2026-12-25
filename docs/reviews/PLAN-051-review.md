# PLAN-051 独立终审（T-04 · AC-04）

- plan_id: PLAN-051 · plan_revision: 2 · feature_name: 控制启动、输入、草稿和索引延迟
- review_scope: **final**
- verdict: **`needs_fix`**（AC-01 / AC-02 在 Vue 无头代理帧时钟轨实证通过，`auto-down` `ParseSession` 32+ 对抗边界零偏差；**AC-03 存在两项可稳定复现的阻断性正确性缺陷 F-01、F-02**，返回 T-03 修复并重取受影响的 `tags_index` 计时与 V-03 回归证据）
- 审阅日期：2026-12-25
- reviewed_commit：
  - `auto-jade`：**`e4c955f`**（父基点 `9c8417d`）
  - `auto-down`：**`5e754d0`**（父基点 `9f69c39`，本次复核零缺陷，修复无需返工）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与 work 会话分离），对已提交树做只读代码审计与实跑验证；未修改任何实现或测试代码。本审仅写入本评审文档与计划文档更新（documentation-only 提交）。
- 本会话亲测（非复用）：
  - **跨仓 diff 全量审读**：`auto-down`（`9f69c39..5e754d0`，5 文件）与 `auto-jade`（`9c8417d..e4c955f`，23 文件，含 `src/back/{wsys,api,versioned_save,lifecycle}.at`、`src/front/{app,editor_store}.at`、`scripts/regen-vue.mjs`、`tests/default-editor/051/*`、`docs/specs/{release-readiness,draft-recovery}.md`）。
  - **`auto-down` 定向单测实跑**：`pnpm exec vitest run src/editor/engine/__tests__/parse-cache.test.ts` → **5/5 PASS（860 ms）**。
  - **无头选择器实跑**：`AUTO_JADE_051_PORT=9517 AUTO_JADE_051_FRONT_PORT=5181 node scripts/editor-check.mjs --plan 051` → **3/3 PASS（101/101 断言）**，单案本体均 ≤10 s（§4.1）。
  - **自设独立对抗与边界探针（§5）**：
    - P1：原始样本 `ceil(0.95*N)` 精确重算与零离群剔除核验；
    - P2：`ParseSession` 32+ 复杂块/混合行尾/Unicode/格式切换/异步取消对抗矩阵；
    - P3：实时后端 `tags_index` 真值核验（**复现阻断缺陷 F-01**）、同秒同字节覆写、移动/回收站/恢复、`link_index`/`page_names` 语义核验、5 类损坏缓存回退与并发失效；
    - P4：生成 `EditorStore` 80 ms 去抖自动排空、≥24 修订突发放行、`ConfirmKeepClose` / `DraftForceDrain`、写盘失败保护及 `SaveSeq` 预排空失败卡死（**复现阻断缺陷 F-02**）。
- 复用证据（如实标注）：预构建后端 `/home/zpm/autostack/.wt/jade-051/target/debug/auto-jade-e44d1241-back`、生成 Vue `gen/front/vue`、构建产物 `auto-down/.../dist/{index,parser}.js` 及 `bench-baseline.json` 与 `/home/zpm/autostack/plan-artifacts/plan-051/samples/*.json` 为 work 产物；本审已核验 mtime 新鲜度与原始样本 P95 数学一致性，未重建二进制。
- 未运行：物理原生桌面（AV/Iced）显示呈现时钟（`--desktop-only`，本环境无物理桌面显示会话，§7 如实保留）；全量 `scripts/gate.mjs` 与其他计划用例（§6 禁止，归 PLAN-057 T-05）。
- 机器占用：实跑前 `/proc/loadavg` = `3.24 3.83 4.73`，端口 `9517/9518/9519/5181/5182` 开跑前核空，收尾核无残留 `auto-jade-*-back`/`vite.js` 进程。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-051/`，双仓均位于分支 `plan-051-dev`。审阅前及全部实测结束后 `git status --short` 均干净，无临时文件入库。

| 仓 | 角色 | 基点 | 受审 HEAD | 状态 |
| --- | --- | --- | --- | --- |
| `auto-jade` | 牵头受审仓 | `9c8417d` | **`e4c955f`** | 干净 |
| `auto-down` | 增量解析引擎依赖 | `9f69c39` | **`5e754d0`** | 干净 |

- 制备物新鲜度核对：
  - `target/debug/auto-jade-e44d1241-back`（`15:09:27`）晚于最晚后端源 `src/back/wsys.at`（`15:06:24`）；
  - `gen/front/vue/src/{App.vue,stores/useEditorStore.ts}`（`15:10:21`）晚于 `src/front/{app,editor_store}.at`（`15:07:48`）；
  - `auto-down/.../dist/{index,parser}.js`（`15:04:18`）晚于 `parse-cache.ts`（`15:04:10`）；
  - `find` 核实双仓零 legacy `specs.json` 存在或写入。
- 语义基线：PLAN-051 r2（`docs/plans/051-editor-performance-budget.md`）§5–§7。

## 3. 验收 → 证据映射

### 3.1 AC-01（work，V-01）按拟议目标逐组冷开 ≤2 s、热开 ≤500 ms，超时不可剔除 — **通过（Vue 代理帧时钟轨）**

- **确定性 200 页深度 8 语料与 P95 口径**：`tests/default-editor/051/lib/corpus.mjs` 确定性生成 200 页（120 `.ad` + 80 `.md`，深度 8，100 KiB 日常上界 `104,617 B`，1 MiB 压力档 `1,052,866 B`），双生成 SHA-256 恒等（`e4684823...`）。探针 P1 对 `/home/zpm/autostack/plan-artifacts/plan-051/samples/*.json` 原始样本逐一用 `sorted[ceil(0.95*N)-1]` 重算，N=30/30/50/50/500 零剔除、零非有限值，与 `bench-baseline.json` 逐项精确吻合。
- **独立单文件零工作区遍历**：`v01-open-and-zero-walk` 实跑确认独立冷开 `walk_count === 0`、零 `/api/(tree|link_index|tags_index|page_names|trash_list)` 请求、文件目录与 cwd 零 `.auto-jade/`，首键立即生效；探针 P1 核实 30/30 次独立冷开原始分段全部 `walkCount === 0` 且 `wsApiCalls === 0`。
- **预算达标与时钟诚实性**：独立冷开 P95 `478.686 ms`（max `1314.127 ms` ≤ 2000 ms）、工作区冷开 P95 `465.180 ms`（≤ 2000 ms）、独立热开 P95 `32.200 ms`（≤ 500 ms）、工作区热开 P95 `48.200 ms`（≤ 500 ms）。`bench-baseline.json`、Plan §9 与 `docs/specs/release-readiness.md` §8 均如实标明为无头 Chromium `requestAnimationFrame` 代理帧时钟，未冒充物理原生桌面 VSync 时钟。

### 3.2 AC-02（work，V-02）日常输入 P95 ≤50 ms，大文件无崩溃、丢字或静默改写 — **通过（Vue 代理帧时钟轨）**

- **日常 100 KiB 输入延迟与零键入期全库重建**：`bench-baseline.json` 500 次 ASCII+CJK 连续输入 P95 `23.332 ms`（≤ 50 ms，max `28.184 ms`）；`v02-typing-and-1mib` 复跑期间 `indexCallsDuringTyping.length === 0`，零丢字。
- **`auto-down` `ParseSession` 增量复用与取消（`5e754d0`）**：`parse-cache.test.ts` 5/5 PASS；探针 P2 覆盖 32+ 复杂块突变（列表/引用/表格/代码围栏/数学块/IAL/setext/删空行/加空行/未闭合围栏/删 frontmatter/4 字节组合 emoji/空文档）、CRLF→混合行尾、`.ad`↔`.md` 切换与异步修订取消，**0 例结构或字节偏移偏差**。未修改 `markdown_parser.at` / `outline.ts`。
- **1 MiB 压力文档单列观察**：`v02-typing-and-1mib` 实跑完成 1 MiB 文件打开、中文输入、`SaveSeq(0)` 保存落盘与关闭重开，磁盘与重开缓冲 **100% 逐字节恒等**；`bench-baseline.json` 单列记录打开 `532.390 ms`、输入 P95 `162.969 ms`、保存 `2842.262 ms`、重开 `134.853 ms`、后端峰值 RSS `30.32 MiB`、浏览器 JS Heap `87.45 MiB`，不套小文件预算。

### 3.3 AC-03（work，V-03）省下的写入或计算没有牺牲草稿和索引正确性 — **未通过（`needs_fix`，见 F-01、F-02）**

- **已验证通过部分**：
  - 正常快速输入草稿合并与排空：`v03` 44/44 与探针 P4 验证 80 ms 去抖自动排空、≥24 未确认修订中段放行、`QuitKeepClose`/`ConfirmKeepClose`/`SaveSeq`/`DraftForceDrain` 强制排空、重启恢复最新修订逐字节一致、`draft_conf` 单调不退步、关闭失败保持标签。
  - `link_index` / `page_names` 增量缓存：同秒同字节覆写、改名、移动、删除进回收站与 `trash_restore` 恢复均与删缓存独立重建逐字节一致；5 类损坏缓存（空文件/魔数错/缺 `END|`/计数错/列数错）均触发 `rebuild-after-corrupt` 且恢复逐字节一致；并发失效后静默重读与全量一致；生成 `App.vue` 具备 `links_seq/gen` 与 `tags_seq/gen` 防旧回填守卫。
- **阻断性失败部分**：
  - **F-01**：`src/back/wsys.at:3039` `tags_json` 第二遍循环步进误写为 `i2 = i + 1`（原为 `i2 = i2 + 1`），导致所有标签的 `paths` 列表只检查 `pages[0]`，200 页语料 48 个标签中 **40 个 `paths` 为空数组 `[]`**，全库标签 `"性能基准"` 仅返回 1 页而非 200 页；同时令已记录的 `incTagsMs: 12.688 ms` 失真。
  - **F-02**：`src/front/editor_store.at:2064-2079` `SaveSeq` 预排空失败分支缺少 `else { .tabs[j].draft_state = "error" }`，一旦 `draft_checkpoint` 瞬时失败且保存未成功（冲突/取消/失败），标签 `draft_state` 永久卡死在 `"sending"`，后续任意次编辑（实测连续 30 次并等待 250 ms）均被静默吞并、永不触发 80 ms 去抖或 ≥24 修订排水，崩溃将丢失全部后续修改。

## 4. 实测记录（本会话亲跑，2026-12-25）

### 4.1 定向测试实跑

| 仓 / 入口 | 用例 | 断言（实测 / 清单下限） | 本体 wallMs（本次 / work） | ≤10s | 结果 |
| --- | --- | --- | --- | --- | --- |
| `auto-down` Vitest | `src/editor/engine/__tests__/parse-cache.test.ts` | 5/5 tests | 569 ms（total 860 ms） | 是 | PASS |
| `auto-jade` `--plan 051` | `051-v01-open-and-zero-walk` | 31/31（≥28） | 4163 / 4237 | 是 | PASS |
| `auto-jade` `--plan 051` | `051-v02-typing-and-1mib` | 26/26（≥23） | 8919 / 7870 | 是 | PASS |
| `auto-jade` `--plan 051` | `051-v03-coalesce-and-inc-index` | 44/44（≥35） | 1667 / 1685 | 是 | PASS（漏检 F-01/F-02） |

命令：
- `PATH="/usr/lib/chatgpt/resources:$PATH" pnpm exec vitest run src/editor/engine/__tests__/parse-cache.test.ts`
- `PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_JADE_051_PORT=9517 AUTO_JADE_051_FRONT_PORT=5181 node scripts/editor-check.mjs --plan 051 --list && node scripts/editor-check.mjs --plan 051`

## 5. 独立对抗与边界探针（本审自设）

| 组 | 场景 | 结果 |
| --- | --- | --- |
| P1 | 重算 `/home/zpm/autostack/plan-artifacts/plan-051/samples/*.json` 5 组原始样本（N=30/30/50/50/500）`ceil(0.95*N)` 与 `bench-baseline.json` 核对；30/30 独立冷开 `walkCount===0` & `wsApiCalls===0` | **通过**（100% 精确一致） |
| P2 | `auto-down` `ParseSession` 32+ 复杂块突变（`.ad` & `.md`）、CRLF→混合行尾、格式切换、异步取消 | **通过**（0 偏差） |
| P3a | 实时后端 200 页语料 `GET /api/tags_index?path=&depth=8` 对照文档真实标签集 | **失败 → 发现 F-01**（40/48 标签 `paths: []`，`性能基准` 1/200 页，`daily100k` 0/1 页） |
| P3b | 实时后端同秒同字节修改、`move_page`、`delete_page`、`trash_restore`、5 类损坏缓存、并发失效后静默一致 | **通过**（`link_index`/`page_names` 全一致） |
| P4a | `EditorStore` 80 ms 去抖自动排空、26 笔连打中段放行、`ConfirmKeepClose` 强制排空、写失败保标签、`DraftForceDrain` 恢复 | **通过** |
| P4b | `SaveSeq(0)` 预排空遇 `draft_checkpoint` 返回 `err:transient` 且保存冲突后继续连续输入 30 笔并等待 250 ms | **失败 → 发现 F-02**（`draft_state` 永久卡死 `"sending"`，30 笔编辑 0 次写入，`draft_conf` 停留在 1） |

## 6. 发现（Findings）

### 阻断发现（必须修复后复审）

#### F-01 · `tags_json` 第二遍循环步进变量误写为 `i2 = i + 1`，导致标签索引丢失除 `pages[0]` 外全部页面路径

- **违反契约**：AC-03 / V-03（「省下的写入或计算没有牺牲草稿和索引正确性」「核对标签、链接及查询结果」）。
- **相关路径**：
  - `auto-jade/src/back/wsys.at:3020-3040`（提交 `e4c955f` 在第 3039 行将 `i2 = i2 + 1` 误改为 `i2 = i + 1`）；
  - `auto-jade/tests/default-editor/051/v03-coalesce-and-inc-index.test.mjs:183,187`（仅比对两端皆错的 `incTagsFinal === freshTagsFinal` 及子串 `includes('inline_inc_051')`，未校验 `paths` 成员与计数）；
  - `auto-jade/tests/default-editor/051/bench-baseline.json:106`（`incTagsMs: 12.688` 在 pass-2 仅迭代 1 次而非 200 次时测得，已失真）。
- **可重放输入与实测差异**：
  1. 以 `generateCorpus()` 生成的 200 页工作区启动编译后端 `auto-jade-e44d1241-back`。
  2. 请求 `GET /api/tags_index?path=&depth=8`。
  3. **期望**：`"性能基准"`（全库 200 页均有）`paths.length === 200`；`"daily100k"` `paths` 为 `["d1/d2/d3/d4/d5/d6/d7/日常上界-100k.ad"]`；所有标签 `paths.length >= 1`。
  4. **实际**：48 个标签中 **40 个 `paths: []`**，`maxPathsLen === 1`；`"性能基准"` 仅返 `["d1/d2/d3/d4/d5/d6/d7/page-007.ad"]`（1 页）；`"daily100k"` 返 `paths: []`。原因：pass-1 结束后 `i === 200`，pass-2 首轮 `i2 = 0` 后执行 `i2 = i + 1`（即 `201`）立即退出循环。
- **最小修复与复验要求**：
  1. 将 `src/back/wsys.at:3039` 恢复为 `i2 = i2 + 1`，重新编译后端二进制；
  2. 在 `v03-coalesce-and-inc-index.test.mjs` 增加 `tags_index` 语义真值断言（如解析 JSON 校验 `性能基准` 含全部 199 页、`daily100k` 含 `daily100kRel`、`inline_inc_051` 与 `inc-tag-alpha` 的 `paths` 均含 `editTarget`、且不存在 `paths.length === 0` 的标签）；
  3. 重跑 `run-bench.mjs`（或重测 `workspaceIndex200` 并同步更新 `bench-baseline.json` 与 Plan §9）以刷新真实 `incTagsMs`。

#### F-02 · `SaveSeq` 预排空检查点失败缺少 `else` 分支，导致 `draft_state` 永久滞留 `"sending"` 并吞没全部后续草稿写入

- **违反契约**：AC-03 / V-03（草稿合并不得牺牲草稿持久化正确性）及 `docs/specs/draft-recovery.md` §7.3（写入失败保持状态可读并保留恢复保护，不静默丢弃后续修改）。
- **相关路径**：
  - `auto-jade/src/front/editor_store.at:2037-2080`（`SaveSeq` 内联强制排空块在第 2044 行置 `.tabs[j].draft_state = "sending"`，第 2064–2078 行仅处理 `fdr.starts_with("ok:")`，缺少 `else` 分支重置为 `"error"`；同文件 `DraftForceDrain`、`ConfirmKeepClose`、`QuitKeepClose` 均有 `else { .tabs[g].draft_state = "error" }`）。
- **可重放输入与实测差异**：
  1. 使用生成 `EditorStore` 打开 `index.ad`，执行 `SrcEdit` 落首条检查点（`draft_seq=1, draft_conf=1`），再快速执行 `SrcEdit` 两次（`erev=3, draft_state="pending"`）。
  2. 注入 `POST /api/draft_checkpoint` 返回 `"err:transient"` 且 `POST /api/write_source_versioned` 返回 `"conflict\nv2\nexternal change\n"`，调用 `await store.SaveSeq(0)`；随后解除故障注入。
  3. 继续执行 30 次 `SrcEdit`（`erev` 4..33）并等待 `250 ms`（超过 80 ms 去抖窗与 24 修订上限）。
  4. **期望**：`SaveSeq` 预排空失败后将 `draft_state` 置为 `"error"`；后续编辑解除故障后恢复正常去抖/阈值落盘，`draft_conf` 前进至 `33`。
  5. **实际**：`SaveSeq(0)` 结束时 `draft_state` 停留在 `"sending"`；后续 30 次编辑与 250 ms 等待期间 `draft_checkpoint_writes` 保持 `2`（0 次新写），`finalErev === 33` 而 `finalConf === 1`，`draft_state` 永久卡死 `"sending"`。
- **最小修复与复验要求**：
  1. 在 `src/front/editor_store.at:2078` 补齐 `else { .tabs[j].draft_state = "error"; console_log("draft-error: " + fd_doc + " " + fdr) }`；
  2. 运行 `node scripts/regen-vue.mjs` 重新生成 `gen/front/vue/src/stores/useEditorStore.ts`；
  3. 在 `v03-coalesce-and-inc-index.test.mjs` 增加该故障恢复回归断言，重跑 `node scripts/editor-check.mjs --plan 051`。

### 非阻断观察（不阻断放行，建议修复时顺手清理或留作记录）

- **O-1（low · `src/back/lifecycle.at:1707`）**：`wsys.index_invalidate_path(dtrash[it])` 传入了 `dtrash` 原始 `\t` 分隔配对串（`"orig\t.trash/..."`）而非 `lc_pair_old(dtrash[it])`（上方 `dmoves` 正确使用 `lc_pair_old`/`lc_pair_new`）。因 `gen.txt` 仍递增且 `can_prune` 会裁剪已删文件，当前不引起错误，但会在 `dirty.txt` 留下一行畸形条目直至下次全量同步清空；建议顺手改为 `lc_pair_old(dtrash[it])`。
- **O-2（info · 原生 AV 轨空闲去抖定时器边界）**：80 ms 空闲排空定时器（`__draftCoalesceTimers`）由 `scripts/regen-vue.mjs` 注入，仅覆盖 Vue 轨；原生 AV 轨目前依靠 24 修订上限与 Save/Close/Quit 同步强制排空，空闲停顿未自动落盘。`docs/specs/draft-recovery.md` §7 已据实标注调度实现位于 `regen-vue.mjs`，待原生桌面轨补齐定时器能力后同步更新。
- **O-3（info · 延迟索引期 `titles` 显示名水合）**：工作区冷开延迟 `LinksRefreshOf` 后，在首次打开反链/悬空/孤页面板或触发链接刷新前，`.titles` 为空（侧栏/标签以文件名 stem 显示），属冷开延迟优化的合理权衡，如实记入。

## 7. 规范增量与剩余限制

- **SD-01（`docs/specs/release-readiness.md` §8）**：内容与实测边界基本一致，诚实分列了无头 Chromium 代理帧时钟与物理原生桌面 VSync 时钟、单列 1 MiB 观察边界；修复 F-01 重跑基准后若 `incTagsMs` 或其他基线值变化，需核对 §8 实测数字是否仍一致（注：§8 当前仅引用了冷/热/输入/1 MiB 数据，未写 `incTagsMs`，修复后保持对齐即可）。
- **SD-02（`docs/specs/draft-recovery.md` §7）**：语义准确，要求修复 F-02 以完全兑现「写入失败保持状态并保留恢复保护」。
- **legacy `specs.json`**：零写入。
- **未覆盖限制（保留，不冒签）**：原生桌面（AV/Iced）物理显示呈现时钟（VSync/SwapBuffers，`--desktop-only`）待带物理图形会话环境独立出表；全量 `scripts/gate.mjs` 与 150 页旧矩阵留归 PLAN-057 T-05。

## 8. 下一步与放行门

- 计划状态置为 **`needs_fix`**，重开 **T-03**（保留已通过的 T-01、T-02 与 `auto-down` `5e754d0` 进度）。
- work 修复 F-01、F-02，重建后端与 `gen/front/vue`，补齐 `v03` 真值与故障恢复断言，重跑 `node scripts/editor-check.mjs --plan 051` 并刷新受影响的 `tags_index` 基准数据后，提交新 commit 回到 T-04 做聚焦复审。
