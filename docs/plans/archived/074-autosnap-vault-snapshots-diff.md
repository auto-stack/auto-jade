---
plan_id: PLAN-074
status: done
feature_name: AutoSnap 知识库级内容寻址快照与可视化多文件 Diff 时间轴
author: [codex]
created_at: 2026-12-26T14:48:00Z
updated_at: 2026-12-26T15:35:00Z
plan_revision: 1
current_step: 5
total_steps: 5
depends_on: [PLAN-073]
affects: [auto-jade]
supersedes_spec_components:
  - docs/specs/editor-host-capabilities.md
  - docs/specs/editor-safety.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-25-beyond-obsidian-notion-phase3-roadmap.md#plan-074
---

# PLAN-074 · P1 · AutoSnap 知识库级内容寻址快照与可视化多文件 Diff 时间轴

## 0. 变更摘要

**auto-jade 牵头。** 交付原生 **AutoSnap 知识库级内容寻址快照与多文件 Diff 时间轴**，彻底超越 Notion 云端付费单页历史与 Obsidian 脆弱的第三方 Git 插件：
1. **零 `.git` 污染、内容寻址去重快照库（`POST /api/snapshot_create`、`GET /api/snapshots_list`、`POST /api/snapshot_delete`）**：纯 Auto 后端实现（零外部 `git` 二进制依赖），将工作区内规范非符号链接 UTF-8 `.md`/`.ad`/`.canvas` 文档按 SHA-256 去重归档至 `.auto-jade/snapshots/v1/blobs/<sha256>` 与 `.auto-jade/snapshots/v1/manifests/<snap_id>.json`；创建与浏览快照对用户工作区任意文档 **100% 零写入**，缺失快照目录时纯只读返回空列表（零建目录、零写盘），损坏 manifest 优雅降级返回 `corrupt_count` 诊断而不崩溃。
2. **多文件实时对比与行级可视化 Diff（`POST /api/snapshot_diff`）**：纯只读对比任意快照与当前实时工作区（或两份快照间），精确归类 `added` / `modified` / `deleted` / `unchanged`，按需对选中文档进行 blob SHA-256 完整性校验并输出确定性行级 Diff（`context` / `add` / `del` + 双边行号），防损坏 blob 静音读出。
3. **双路径安全恢复（`POST /api/snapshot_restore_file`）**：
   - **恢复为新副本（`mode: "copy"`）**：严格校验快照 blob SHA-256 与目标路径，走 PLAN-044 `create` 排他新建（绝不覆写既有文件），零改动原文件；
   - **安全覆盖恢复（`mode: "overwrite"`）**：恢复前核验 blob SHA-256；若文件仍存在则强制要求匹配的 `expected_version`（PLAN-044 乐观锁，并发改动返回 `conflict` 零写入）且先向 PLAN-055 `history.at` 暂存覆写前版本；若文件已从工作区删除则排他重建；前端对内存中未保存脏标签明确拦截并警告，干净打开标签通过 `BaseSyncCleanTab` 无脏同步刷新。
4. **AutoSnap 三栏时间轴工作台（Ribbon 快照图标 / `Ctrl+Shift+Y` / 视图菜单 / 命令面板 / 右栏历史页签入口）**：顶部快速命名创建快照与去重占用/变动 KPI，左栏里程碑时间轴，中栏变动文件筛选（`全部` / `新增` / `修改` / `删除` + 搜索），右栏彩色行级 Diff 与安全恢复操作；同步从 `src/front/app.at` 抽取约 250 行纯辅助函数至 `src/front/pkm_util.at`，确保 `app.at` 保持 `< 9500` 行。

## 1. 目标

赋予本地知识库“整库级时光机”能力：在大规模目录重排、批量替换或阶段里程碑前一键创建秒级去重快照，随时可视化审阅跨文档 Diff 并逐文件安全回溯，零外部依赖、零静默覆写。

## 2. 架构方案

| 模块 | 交付责任 |
| --- | --- |
| `src/back/snapshots.at` + `src/back/api.at` | 新增 `GET /api/snapshots_list`（纯只读枚举 `.auto-jade/snapshots/v1/manifests/*.json`，计算相对当前工作区的 `added`/`modified`/`deleted` 汇总与去重存储字节统计，缺失零建目录零写盘，损坏 manifest 计数隔离）、`POST /api/snapshot_create`（扫描规范非软链 UTF-8 `.md`/`.ad`/`.canvas`，跳过点目录/软链/非 UTF-8，写去重 blob + 校验 SHA-256 后原子落 manifest，严格零写工作区文档）、`POST /api/snapshot_diff`（纯只读对比快照 vs 实时工作区或双快照，返回文件差异列表与选中文件行级 Diff + `blob_verified` 标志）、`POST /api/snapshot_restore_file`（校验 `snap_id`、`path` 非软链非穿越与 blob SHA-256；`copy` 排他新建；`overwrite` 强校验 `expected_version` + 先暂存 PLAN-055 历史再原子替换，已删文件排他新建）、`POST /api/snapshot_delete`（仅删除目标 manifest 并安全 GC 无引用 blob，绝不触碰工作区文档）。所有 JSON 字符串一律使用 `json.encode`。 |
| `src/front/snapshots_panel.at` + `scripts/autosnap-client.ts` + `src/front/{app,editor_store,pkm_util}.at` + `scripts/regen-vue.mjs` | 交付 AutoSnap 三栏时间轴浮层（Ribbon `.jade-ribbon-snapshots` / `Ctrl+Shift+Y` / 视图菜单 / `Ctrl+Shift+P`），实现与 `Graph`/`Base`/`Canvas`/`Calendar`/`Health`/`HybridSearch`/`Tasks`/`Slides`/`Mindmap`/`Pulse`/`Migrate`/`Flashcards`/`Publish`/`Templates` 的双向互斥；开启时同步离焦 `.cm-content` 并聚焦 `.jade-snap-shell`（`tabindex="-1"`），全量 `escapeHtml` 防 XSS，脏标签禁止覆盖恢复并提示，干净标签同步刷新，分层 `Escape` 归还焦点至 `.cm-content`。同步从 `app.at` 迁出纯函数至 `pkm_util.at` 保持代码精炼。 |

## 3. 详细设计

### 界面设计图

![PLAN-074 AutoSnap 知识库级安全快照与可视化多文件 Diff 时间轴设计图](../attachments/designs/074-autosnap-vault-snapshots-diff.jpg)

### 核心规格
- **存储隔离与去重不变式**：快照数据唯一落盘于 `<ws_root>/.auto-jade/snapshots/v1/`（`blobs/<sha256>` 与 `manifests/<snap_id>.json`）；重复内容仅存一份 blob；`snapshots_list` 与 `snapshot_diff` 在目录不存在或存在损坏条目时严格零写盘。
- **路径与安全边界**：严禁符号链接逃逸、路径穿越（`..`）、点文件/点目录（`.auto-jade/`、`.git/`）及非 `.md`/`.ad`/`.canvas` 后缀进入快照或被恢复目标写入；恢复前必须重算 blob SHA-256 与 manifest 记录一致，防止静默恢复被篡改/截断的快照内容。
- **PLAN-044 写回与 PLAN-055 历史联动**：`mode: "overwrite"` 恢复已有文件时必须校验实时磁盘 `expected_version`，冲突直接返回 `{ ok: false, status: "conflict" }` 零写盘；成功覆盖前自动写入一份 PLAN-055 单文件历史快照，确保任何恢复操作本身也可逆。

### 规范增量
- SD-01 · `docs/specs/editor-host-capabilities.md` · 新增 §1.29（AutoSnap 知识库级快照时间轴、多文件 Diff 与安全选择性恢复）。
- SD-02 · `docs/specs/editor-safety.md` · 新增 §20（AutoSnap 内容寻址快照隔离、SHA-256 完整性校验、损坏降级与 PLAN-044/055 恢复安全契约）。

## 4. 测试设计（`tests/default-editor/074/`，每案 `wallMs <= 10000 ms`）
- `074-v01-snapshots-backend`：验证缺失快照目录时 `snapshots_list` 纯只读零建目录；验证 `snapshot_create` 捕获 `.md`/`.ad`/`.canvas`（跳过点目录/软链/非 UTF-8）、SHA-256 去重复用、工作区原文件逐字节零改动；修改/新增/删除文档后验证 `snapshot_diff` 精确返回 `added`/`modified`/`deleted` 与行级 Diff；验证损坏 manifest 与篡改 blob 均被安全识别且不崩溃；验证 `snapshot_restore_file` 的 `copy` 排他新建与 `overwrite`（过时 `expected_version` 拒写、匹配版本恢复并生成 PLAN-055 历史、已删文件重建、BOM+CRLF 逐字节还原）；验证 `snapshot_delete` 删除 manifest 并 GC 孤儿 blob 且零触碰工作区文档。
- `074-v02-autosnap-timeline-vue`：无头 Chromium 验证 `Ctrl+Shift+Y` / Ribbon / 命令面板打开与互斥、开启即离焦 `.cm-content` 防按键泄漏、创建命名快照、修改/删除文件后时间轴实时显示 `A`/`M`/`D` 变动与彩色行级 Diff、点击「恢复为新副本」排他创建副本、内存脏标签拦截「安全恢复到当前文件」、干净打开标签执行安全恢复后无脏实时同步、XSS 快照备注与文档内容严格转义、`Escape` 归还焦点及明暗双主题截图。

## 5. 执行步骤
- [x] T-01（work · V-01/AC-01）实现 `src/back/snapshots.at` + `src/back/api.at`（内容寻址去重快照、多文件/行级 Diff、双路径安全恢复与 GC）。
- [x] T-02（work · V-02/AC-02）实现 `src/front/snapshots_panel.at` + `scripts/autosnap-client.ts`（三栏时间轴与彩色 Diff 工作台、焦点隔离与互斥），并从 `app.at` 抽取纯函数至 `pkm_util.at` 保持 `app.at < 9500` 行。
- [x] T-03（work）补齐 `tests/default-editor/074/`、明暗双主题截图与 SD-01/SD-02，确认 `--plan 074` 连续 2 轮全绿及 `--plan 072`/`073` 零回归。
- [x] T-04（review）独立终审并出具 `docs/reviews/PLAN-074-autosnap-review.md`（@ `cc36529` 终审 `pass`）。
- [x] T-05（merge）fast-forward 合入、归档并清理 `.wt/jade-074`。

## 6. 复审记录
- 2026-12-26 · `stage: new` · PLAN-074 r1 · `outcome: pass` · `next: work`。
- 2026-12-26 · `stage: work` · PLAN-074 r1 · `outcome: pass` · `next: review` · 交付 `src/back/snapshots.at` + `src/back/api.at`（5 端点）、`src/front/{snapshots_panel,history_panel,editor_store,pkm_util,app}.at` + `scripts/{autosnap-client.ts,regen-vue.mjs}`（`app.at` 瘦身至 9219 行）、`tests/default-editor/074/` 与规范 §1.29/§20；验证 `--plan 074` 连续 2 轮全绿（Run 1: `074-v01` 62/62 in 256 ms, `074-v02` 27/27 in 4708 ms；Run 2: `074-v01` 62/62 in 358 ms, `074-v02` 27/27 in 4986 ms）、`--plan 073`（47/47 + 36/36）与 `--plan 072`（57/57 + 31/31）零回归，明暗双主题截图验收通过。
- 2026-12-26 · `stage: review` · PLAN-074 r1 · `review_scope: final` · `outcome: pass` · `reviewed_commit: cc36529`（`plan-074-dev`, base `e544a5d`）· 详见 [PLAN-074-autosnap-review.md](../../reviews/PLAN-074-autosnap-review.md) · 独立复跑 `--plan 074` 连续 2 轮 2/2 PASS（`074-v01` 62/62 `246/257 ms`，`074-v02` 27/27 `4805/4780 ms`）、`--plan 073`（47/47 `237 ms` + 36/36 `4454 ms`）与 `--plan 072`（57/57 `236 ms` + 31/31 `4741 ms`）零回归，独立对抗探针 50/50 PASS（后端 37/37 + Playwright 13/13），明暗双主题截图高保真通过，SD-01/SD-02 冻结一致，0 条阻断发现 · `next: merge`（T-05）。
- 2026-12-26 · `stage: merge` · PLAN-074 r1 · `outcome: done` · fast-forward 合入 `auto-jade@main`（`cc36529` / `5aacd99`），归档至 `docs/plans/archived/074-autosnap-vault-snapshots-diff.md`，已清理 `.wt/jade-074` 与 `plan-074-dev`。
