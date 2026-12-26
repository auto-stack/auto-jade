# PLAN-074 独立终审（T-04 · Final Review）

- plan_id: PLAN-074 · plan_revision: 1 · feature_name: AutoSnap 知识库级内容寻址快照与可视化多文件 Diff 时间轴
- review_scope: **final**
- verdict: **`pass`**（首轮独立终审即通过，受审实现提交 **`cc36529`**。全量 diff 逐文件代码审计、后端/前端全链路安全与边界核验均无阻断问题：零 `.git` 污染、缺失快照目录 100% 零写盘、符号链接/路径穿越/篡改/截断/缺失/符号链接数据块全部安全拦截且零写盘、7 种损坏/符号链接 manifest 隔离计数并安全跳过 GC、`copy` 排他 `O_EXCL` 自动递进后缀、`overwrite` 强校验 `expected_version` + 暂存 PLAN-055 历史并逐字节还原 BOM+CRLF+Unicode、已删文件防符号链接父目录/悬空软链安全重建；前端开启即失焦后台 `.cm-content` 并聚焦 `.jade-snap-shell`（点击浮层前连续键入 0 泄漏、0 草稿）、分层 `Escape` 取消删除确认再关闭归还焦点、外部 `<input>` / `[role="dialog"]` 键盘避让完好、前台及后台未保存脏标签均禁用覆盖恢复并警告、干净标签通过 `BaseSyncCleanTab` 无脏实时同步、全量 `escapeHtml` 零 XSS、14 个主区浮层双向互斥 100% 通过。独立复跑 `--plan 074` 连续 2 轮 **2/2 全绿（0 抖动，全案 `wallMs <= 10000 ms`）**，`--plan 073` 与 `--plan 072` 零回归；独立对抗探针 **50/50 PASS**（后端 37/37 + 前端 Playwright 13/13）；明暗双主题截图目视高保真通过；SD-01 与 SD-02 规范增量冻结一致；`vendor/themes` 与 legacy `specs.json` 100% 零改动，`gen/front/vue/src/autosnap.ts` 与 `scripts/autosnap-client.ts` 逐字节一致，`src/front/app.at` = `9219` 行 `< 9500`，**0 条阻断发现**，可移交 T-05 归档合入。）
- 审阅日期：2026-12-26
- reviewed_commit：
  - `auto-jade`：**`cc3652989fc1793d626d7c8100ccae7d6bc09940`**（分支 `plan-074-dev`，基点 `e544a5d`）
  - `auto-ui`：**`3e8727dcc0e20b16b98775a77be03c41cca4b77f`**（PLAN-074 零改动）
  - `auto-down`：**`ec81459e1beb996235032d3f077124276cb858ab`**（PLAN-074 零改动）
  - `auto-lang`：**`7dccb8caa3e83a9369fe4687ed05681e8d044e80`**（PLAN-074 零改动）
  - `auto-web`：**`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`**（PLAN-074 零改动）
  - `auto-parser`：**`1f0973b43a43837f3229ef71b751ac5a1a14ff1c`**（PLAN-074 零改动）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与 work 会话分离），严格遵守 review 阶段不修改任何实现或测试代码、不执行合入纪律；仅提交本审阅报告与计划文档状态/§6 回执（documentation-only 提交，保持 `reviewed_commit = cc36529` 不变）。
- 亲测与实勘范围：
  - **全量 diff（`e544a5d..cc36529`，19 个文件 `+5402 / -409`）逐文件审计**：完整审读 `src/back/snapshots.at`（2102 行）、`src/back/api.at`（新增 5 端点）、`src/back/versioned_save.at`（复核 PLAN-044/055 写盘与历史暂存链路）、`scripts/autosnap-client.ts`（1811 行）与 `gen/front/vue/src/autosnap.ts`（`diff -u` 逐字节一致）、`src/front/snapshots_panel.at`、`src/front/{app,editor_store,pkm_util,history_panel}.at` diff（`app.at` = `9219` 行 `< 9500`，抽取纯辅助函数至 `pkm_util.at`）、`scripts/regen-vue.mjs` diff、SD-01（`docs/specs/editor-host-capabilities.md` §1.29）、SD-02（`docs/specs/editor-safety.md` §20）及 `tests/default-editor/074/`。核实 `vendor/themes` 与 legacy `specs.json` 100% 零改动，PLAN-074 零修改任何上游仓。
  - **定向套件与相邻回归独立复跑**（`PATH="/usr/lib/chatgpt/resources:$PATH"`，`AUTO_EXE=/home/zpm/autostack/auto-man/target/debug/auto`，`CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-074/target`，`AUTO_UI_TOOL_BIN=/home/zpm/autostack/.wt/jade-074/target/debug/auto-ui-tool`）：
    - `--plan 074`（`AUTO_JADE_074_PORT=9747 AUTO_JADE_074_FRONT_PORT=7481`）连续 2 轮实测 **2/2 全绿（0 抖动）**：Run 1 (`074-v01` 62/62 in `246 ms`，`074-v02` 27/27 in `4805 ms`)；Run 2 (`074-v01` 62/62 in `257 ms`，`074-v02` 27/27 in `4780 ms`)，全案 `<= 10000 ms`。
    - 相邻回归 `--plan 073`（`073-v01` 47/47 in `237 ms`，`073-v02` 36/36 in `4454 ms`）与 `--plan 072`（`072-v01` 57/57 in `236 ms`，`072-v02` 31/31 in `4741 ms`）均 **2/2 全绿，零回归**。
  - **独立对抗探针（临时脚本，跑毕即删并确认工作区干净）**：**50/50 PASS**（后端 Group A1/A2/A3 合计 37/37 + 前端 Playwright Group B 13/13，覆盖空库/缺失存储零写盘、符号链接 `.auto-jade/snapshots/v1` 逃逸、库内/跨库目录与文件软链、引号/反斜杠/控制字符/CJK RFC 8259 JSON 往返、7 种损坏/软链 manifest 隔离、截断/缺失/同内容软链/双快照二号 blob 篡改检测、6 种非法 `snap_id` 与 9 种越界路径、副本自动 `-2` 冲突递进、悬空软链与软链父目录重建阻断、`overwrite` 恢复 BOM+CRLF+CJK 并校验 PLAN-055 历史内容精确保存覆写前原文、开启浮层后未点击直接键入 `LEAKTEST`/Backspace/Enter/Space/`1` 零泄漏零草稿、外部 `<input>` 与 `[role="dialog"]` 键盘避让、分层 `Escape` 取消删除确认再关闭归还焦点、非活动后台脏标签覆盖拦截、Toast「打开文档 ↗」跳转、含 `<img onerror>` 文件名/标签/Diff 行零 XSS、损坏 blob/manifest UI 禁用与横幅、以及全部 14 个主区浮层双向互斥）。
  - **视觉截图目视核验**：通过 `read_file` 逐张核验 `/home/zpm/autostack/plan-artifacts/plan-074/v01-autosnap-dark.png` 与 `v01-autosnap-light.png`，对照设计图 `docs/plans/attachments/designs/074-autosnap-vault-snapshots-diff.jpg`。
- 未运行范围（如实保留）：
  - 原生 AV 桌面窗口（Iced）的 AutoSnap 时间轴工作台不在本轮范围内，已在 SD-01 已知未覆盖限制中如实声明。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-074/`；审阅前 `auto-jade` `git status --short` 干净。

| 仓 | 分支 | 基点 | 受审 HEAD (`reviewed_commit`) | 改动范围核查 |
| --- | --- | --- | --- | --- |
| `auto-jade` | `plan-074-dev` | `e544a5d` | **`cc3652989fc1793d626d7c8100ccae7d6bc09940`** | `src/front/app.at` = `9219` 行（`< 9500`）；`gen/front/vue/src/autosnap.ts` 与 `scripts/autosnap-client.ts` 逐字节一致；**零改 `vendor/themes`、零写 legacy `specs.json`** |
| `auto-ui` | detached `HEAD` | `3e8727dc` | **`3e8727dcc0e20b16b98775a77be03c41cca4b77f`** | PLAN-074 零改动（仅含环境既有 `Cargo.lock` 脏状态） |
| `auto-down` | detached `HEAD` | `ec81459e` | **`ec81459e1beb996235032d3f077124276cb858ab`** | 只读零改动 |
| `auto-lang` | `master` | `7dccb8ca` | **`7dccb8caa3e83a9369fe4687ed05681e8d044e80`** | PLAN-074 零改动（仅含与主仓同源的环境既有运行时未提交修改） |
| `auto-web` | detached `HEAD` | `f5ea2536` | **`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`** | PLAN-074 零改动（仅含环境既有 `pnpm-lock.yaml`） |
| `auto-parser` | detached `HEAD` | `1f0973b4` | **`1f0973b43a43837f3229ef71b751ac5a1a14ff1c`** | 只读零改动 |

- 前置依赖：`depends_on: [PLAN-073]` 已在基线内，`--plan 073` 与 `--plan 072` 独立复跑均 2/2 PASS 零回归。
- 语义基线：PLAN-074 r1（`docs/plans/074-autosnap-vault-snapshots-diff.md`）§0/§2/§3 核心规格与 SD-01/SD-02、§4 测试设计、§5 执行步骤。

## 3. 验收 → 证据映射

| 验收项 | 状态 | 实测与核查摘要 |
| --- | --- | --- |
| **AC-01 / V-01（T-01）** 零 `.git` 内容寻址快照库、只读零写盘、路径与存储安全、损坏隔离及安全 GC | **PASS** | `src/back/snapshots.at` 将所有快照隔离在 `<ws_root>/.auto-jade/snapshots/v1/{blobs,manifests}`，每次读写经 `sn_verify_store_readonly`/`sn_ensure_store_dirs` 逐级核验规范非符号链接目录；缺失目录时 `snapshots_list`/`snapshot_diff`/`snapshot_restore_file`/`snapshot_delete` 100% 零建目录零写盘；`snapshot_create` 仅捕获规范非软链 UTF-8 `.md`/`.ad`/`.canvas`（跳过目录软链、库内/跨库文件软链、点目录、非 UTF-8 与其他后缀），写入 blob 后复核 SHA-256 与字节长度，重复快照 100% SHA-256 去重复用，对用户文档零写入；7 种损坏/软链 manifest 均优雅隔离入 `corrupt_count`；`snapshot_delete` 拒删非法 `snap_id` 与软链 manifest，在存在损坏 manifest 时强制 `gc_skipped: true` 零删 blob，干净状态下安全 GC 孤儿 blob 且零触碰工作区文档。全部 JSON 字符串经 `json.encode` 序列化。`074-v01` 两轮 62/62 PASS + 对抗探针组 A1/A2/A3 37/37 PASS。 |
| **AC-01 / V-01（T-01）** 多文件/行级 Diff、Blob SHA-256 校验与双路径安全恢复（PLAN-044/055） | **PASS** | `snapshot_diff` 严格只读，精确归类 `added`/`modified`/`deleted`/`unchanged`，支持实时工作区与 `compare_snap_id` 双快照对比，确定性 LCS 行级 Diff 含双边行号；读 Diff 与执行 `copy`/`overwrite` 恢复前均通过 `sn_read_verified_blob` 校验规范路径（拒绝同内容软链 blob）、SHA-256 与字节长度，篡改/截断/缺失/软链 blob 一律阻断并返回 `blob_corrupt: true` / `status: "blob-corrupt"` 且零写盘；`mode: "copy"` 走 PLAN-044 `create`（`O_EXCL`）绝不覆盖既有文件或悬空软链，无 `target_path` 时自动生成 `<stem>.snap-<6hex>[-N].<ext>`；`mode: "overwrite"` 对既有文件强制匹配 `expected_version`（空/过时返回 `conflict` 零写盘），走 `write_source_versioned_impl(..., "replace")` 自动暂存提交 PLAN-055 历史（探针实测历史原文与覆写前 100% 一致）再原子替换并逐字节还原 BOM+CRLF+CJK；已删文件逐级核验祖先目录非软链后排他重建，拒绝软链父目录与悬空软链。 |
| **AC-02 / V-02（T-02）** AutoSnap 三栏时间轴工作台、焦点隔离、脏标签保护、干净标签同步、XSS 防护与 14 浮层互斥 | **PASS** | Ribbon `.jade-ribbon-snapshots`、`Ctrl+Shift+Y`、视图菜单、命令面板 `Ctrl+Shift+P` 及右栏 `HistoryPanel`「整库快照」按钮 5 入口全部畅通；与全部 14 个主区浮层（Graph/Base/Canvas/Health/Calendar/Hybrid/Pub/Tpl/Tasks/Slides/Mindmap/Pulse/Migrate/Flashcards）双向互斥 100% 验证通过；开启即离焦 `.cm-content` 并聚焦 `tabindex="-1"` 的 `.jade-snap-shell`，对抗探针实测开启后未点击直接连续键入 `LEAKTEST`/Backspace/Enter/Space/`1` 零泄漏至隐藏编辑器、零 `.auto-jade/drafts/` 落盘；外部 `<input>` 与可见 `[role="dialog"]` 键盘避让完好；分层 `Escape` 先取消行内删除确认、再关闭浮层并归还焦点至 `.cm-content`；前台与非活动后台脏标签均禁用「安全恢复到当前文件」并展示显式告警，干净打开标签覆盖恢复后通过 `BaseSyncCleanTab` 无脏实时同步；含 `<img onerror>` 的文件名、快照标签、Diff 行与提示信息全量 `escapeHtml` 零 XSS；损坏 blob 在 UI 正确显示红色校验失败徽章并双禁用恢复按钮。`074-v02` 两轮 27/27 PASS + 对抗探针组 B 13/13 PASS。 |
| **T-03 测试稳定性、零回归、体量红线与视觉验收** | **PASS** | `--plan 074` 连续 2 轮 2/2 PASS（`074-v01` 62/62 `246/257 ms`，`074-v02` 27/27 `4805/4780 ms`，全案 `<= 10000 ms`）；`--plan 073` 2/2 PASS、`--plan 072` 2/2 PASS 零回归；`src/front/app.at` = `9219` 行（`< 9500`）；`gen/front/vue/src/autosnap.ts` 与 `scripts/autosnap-client.ts` 逐字节一致；暗/亮截图目视高保真通过（详见 §5）。 |
| **SD-01 / SD-02 规范增量** | **冻结一致** | `docs/specs/editor-host-capabilities.md` §1.29 与 `docs/specs/editor-safety.md` §20 契约描述准确完整；legacy `specs.json` 零写入。 |

## 4. 实测记录

### 4.1 定向计划与相邻回归（独立复跑 @ `cc36529`）

命令前缀：`export PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_EXE=/home/zpm/autostack/auto-man/target/debug/auto CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-074/target AUTO_UI_TOOL_BIN=/home/zpm/autostack/.wt/jade-074/target/debug/auto-ui-tool`

| 套件 / 用例 | 轮次 / 基线 | 断言（实测 / 下限） | wallMs | ≤ 10000 ms | 结果 |
| --- | --- | --- | --- | --- | --- |
| `074-v01-snapshots-backend` | Run 1/2 (`cc36529`) | 62/62（≥62） | `246 ms` | 是 | **PASS** |
| `074-v02-autosnap-timeline-vue` | Run 1/2 (`cc36529`) | 27/27（≥27） | `4805 ms` | 是 | **PASS** |
| `074-v01-snapshots-backend` | Run 2/2 (`cc36529`) | 62/62（≥62） | `257 ms` | 是 | **PASS** |
| `074-v02-autosnap-timeline-vue` | Run 2/2 (`cc36529`) | 27/27（≥27） | `4780 ms` | 是 | **PASS** |
| `073-v01-flashcards-sm2-backend` | 回归 (`cc36529`) | 47/47（≥47） | `237 ms` | 是 | **PASS** |
| `073-v02-autoflash-review-vue` | 回归 (`cc36529`) | 36/36（≥36） | `4454 ms` | 是 | **PASS** |
| `072-v01-migrate-export-assets-backend` | 回归 (`cc36529`) | 57/57（≥46） | `236 ms` | 是 | **PASS** |
| `072-v02-automigrate-hub-vue` | 回归 (`cc36529`) | 31/31（≥30） | `4741 ms` | 是 | **PASS** |

### 4.2 独立对抗探针（@ `cc36529`，总计 50/50 PASS）

| 组别 | 探针覆盖场景 | 结果 | 摘要 |
| --- | --- | --- | --- |
| **A1（空库与缺失存储守卫）** | 0 文档空库调用 `snapshots_list` / `snapshot_diff` / `snapshot_restore_file` / `snapshot_delete` 零建目录零写盘；空库 `snapshot_create` 自动补默认标签 | **PASS (6/6)** | 全链路严格只读零写盘，空库建快照行为干净 |
| **A2（符号链接快照库逃逸）** | `.auto-jade/snapshots/v1` 软链指向外部目录时调用全部 5 端点 | **PASS (6/6)** | 全部返回 `unsafe-store`，外部目录 0 字节写入 |
| **A3（深度后端安全与边界）** | 目录软链/库内软链/`.git`/`.txt` 过滤；引号/反斜杠/控制字符/CJK 标签与 Diff RFC 8259 往返；7 种损坏/软链 manifest 隔离与 `delete` 拒删软链；6 种非法 `snap_id` 与 9 种越界路径；截断/缺失/同内容软链/双快照二号 blob 篡改检测；副本 `-2` 自动递增；`overwrite` 还原 BOM+CRLF+CJK 并读回核验 PLAN-055 历史精确保留覆写前原文；悬空软链 copy/recreate 与软链父目录/软链目标 overwrite 阻断；`no-change` 与损坏清单存在时 `gc_skipped: true` 零删 blob | **PASS (25/25)** | 所有安全边界、哈希校验、符号链接阻断、乐观锁与历史联动 100% 严密通过 |
| **B（Playwright 前端对抗）** | `.cm-content` 聚焦按 `Ctrl+Shift+Y` 后未点击直接键入 `LEAKTEST`/Backspace/Enter/Space/`1` 零泄漏零草稿；外部 `<input>` 与 `[role="dialog"]` 键盘避让；分层 `Escape` 先取消删除确认再关闭归还焦点；非活动后台脏标签拦截覆盖；Toast「打开文档 ↗」跳转；含 `<img onerror>` 文件名/标签/Diff 行零 XSS；篡改 blob 与损坏 manifest UI 展示与双禁用按钮；全部 14 个主区浮层双向互斥；0 `pageerror` | **PASS (13/13)** | 焦点隔离、脏标签防线、XSS 转义与浮层互斥全部零缺陷 |

## 5. 视觉验收（明暗双主题实机截图）

逐张目视核验 `/home/zpm/autostack/plan-artifacts/plan-074/v01-autosnap-dark.png` 与 `v01-autosnap-light.png`，对照设计图 `docs/plans/attachments/designs/074-autosnap-vault-snapshots-diff.jpg`：
- **布局与层次还原度**：与设计图高度吻合。顶栏呈现翠绿相机徽章与 `AutoSnap 知识库安全快照` 标题、右侧 `ESC` 关闭钮，次行排列里程碑备注输入框、翠绿 `+ 创建快照` 主按钮及 `2 个快照 · 去重占用 550 B` / `相对最新 +1 新增 · ~2 修改 · -1 删除` 双 KPI 胶囊；下方三栏网格依次为左栏带绿色活跃节点与竖向连接线的 `快照时间轴 (2)`（含日期、文档篇数胶囊与删除图标）、中栏 `全部 / 新增 / 修改 / 删除` 筛选胶囊、搜索框与 `M`/`D`/`A` 语义徽章及 `+N -M` 变更文件列表、右栏文档路径、`✓ SHA-256 校验通过` 徽章、`恢复为新副本` / `安全恢复到当前文件` 双按钮及双边行号红删绿增彩色统一 Diff（含转义显示的 XSS 测试行）。
- **暗/亮双主题对比度与可读性**：暗色主题层次深邃、红/绿 Diff 行高可读且不刺眼；亮色主题底色纯净、文字与语义色胶囊对比度清晰、零暗色串色残留、无文字裁切或溢出（注记：1280×800 视口下中栏 4 枚筛选胶囊中 `删除 1` 自然折至次行，布局工整清晰，非阻断）。

## 6. 发现与闭环记录

- **当前未闭环阻断发现：0 条（0 open blocking findings）。**
- 无新增阻断或需返工缺陷。

## 7. 冻结文档增量与后续闭环门

- **已冻结 SD-01**：`docs/specs/editor-host-capabilities.md` §1.29 内容与实测实现完全一致，可随 T-05 一并合入主分支；legacy `specs.json` 零修改。
- **已冻结 SD-02**：`docs/specs/editor-safety.md` §20 内容与实测实现完全一致（合入时可将状态行由「待独立复审」同步为已复审/已交付）。
- **待办闭环门**：仅剩 T-05（merge）——fast-forward 合入 `plan-074-dev`、状态更新与计划归档、清理 `.wt/jade-074` 工作树。
