---
plan_id: PLAN-065
status: done
feature_name: 本地优先 AI 知识副驾驶（AutoAI aaid ACS 消费口 + 双栏 Diff 无损应用）
author: [codex]
created_at: 2026-12-26T00:55:00Z
updated_at: 2026-12-26T01:55:00Z
plan_revision: 1
current_step: 5
total_steps: 5
depends_on: [PLAN-064]
affects: [auto-jade]
supersedes_spec_components:
  - docs/specs/editor-host-capabilities.md
  - docs/specs/editor-safety.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-25-beyond-obsidian-notion-phase3-roadmap.md#plan-065
---

# PLAN-065 · P1 · 本地优先 AI 知识副驾驶（AutoAI `aaid` ACS 消费口 + 双栏 Diff 无损应用）

## 0. 变更摘要

**auto-jade 牵头。** 遵循 AutoOS ACS 体系（[11-autoos-capability-system.md](../../../auto-os/docs/design/11-autoos-capability-system.md)）消费兄弟仓 `auto-ai` 的 `auto-ai-daemon`（`aaid`）本地 HTTP 网关，同时超越 **Notion AI（云端锁定、直接改正文、隐私不可控）** 与 **Obsidian 第三方插件（缺乏统一密钥托管、无单步撤销与 Frontmatter 无损保证）**：
1. **零密钥托管与本地优先优雅降级**：`auto-jade` 绝不直连外部 LLM、绝不保存 API Key，只通过本地 `http://127.0.0.1:17654`（可由 `AUTO_JADE_AI_URL` 覆盖，`none`/`disabled` 显式禁用）按 `aaid` 规范协议（`GET /v1/status`、`GET /v1/models`、`POST /v1/chat/completions`）按需调用；当 `aaid` 未启动或被禁用时，**零联网、零写盘**优雅降级，并仍提供纯本地确定性「文档结构摘要 / 关键词标签建议 / 行动项提取」离线辅助能力；
2. **显式可控的知识邻域上下文**：支持「仅当前文档」与「当前文档 + 1 跳双链邻域（反链/出链）」两种上下文范围，发送前明确展示已纳入的文档清单与字符预算，支持点击引用徽章 `[1] 文档名` 一键跳源；
3. **双栏/行级 Diff 审查 + 单步可撤销无损应用**：所有 AI 改写建议**绝不直接覆写编辑区或磁盘**，必须在副驾驶面板内展示清晰的行级 Diff 审查视图（红删绿增），绑定 `base_rev` 修订校验；用户确认后经 CM6 隔离事务写入（**一次 `Ctrl+Z` 整体撤销**），或一键「追加建议标签到 Frontmatter」（复用 PLAN-063 `[0, fmEnd)` 逐字节无损补丁）或「另存为新笔记」（PLAN-044 排他新建）。

## 1. 目标

让知识库内的 AI 问答、润色、结构化提炼与标签建议做到**“上下文透明、隐私可控、改动可审、撤销一步、离线可用”**。

## 2. 架构方案

| 模块 | 交付责任 |
| --- | --- |
| `src/back/ai_copilot.at` + `src/back/api.at` | 新增 `GET /api/ai_status`（纯读探测 `AUTO_JADE_AI_URL` 或默认 `http://127.0.0.1:17654` 的 `GET /v1/status` + `/v1/models`，零写盘、不入冷启动；不可达或禁用时如实返回 `available: false` 与 `offline_fallback: true`）、`POST /api/ai_assist`（接收 `action`: `ask`\|`summarize`\|`polish`\|`outline`\|`suggest_tags`、`doc_path`、`doc_rev`、`source_text`、`selection_text`、`question`、`include_neighbors`、`model`、`max_context_chars`；仅当 `include_neighbors: true` 时在后端纯读提取 1 跳关联文档标题与摘要，返回透明 `context_sources` 清单；`aaid` 可用时发送标准 canonical `CompletionRequest` 至 `POST /v1/chat/completions` 解析 `ContentBlock::Text`，不可用时走纯本地确定性离线分析器返回结构化结果；全程**零磁盘写入**）。 |
| `src/front/ai_panel.at` + `scripts/ai-copilot-client.ts` + `src/front/app.at` + `src/front/editor_store.at` + `scripts/regen-vue.mjs` | 右栏新增第五页签「AI 副驾驶」（`Ctrl+Shift+I` / Ribbon 图标 / `Ctrl+Shift+P` 打开）：顶部提供服务状态胶囊（`AutoAI 已连接 · <model>` / `离线本地模式`）、上下文范围开关（`当前文档` / `+1跳邻域`）与透明上下文来源条；4 个快捷动作按钮（`摘要`、`润色`、`提炼行动项`、`推荐标签`）+ 问答输入框；结果区支持带引用跳转的回答卡、行级 Diff 审查卡（红删绿增，绑定 `base_rev`）与四项安全落地按钮（`应用到编辑区 [单步撤销]`、`追加标签 [无损FM]`、`另存为新笔记`、`复制`）；修订漂移或只读态时拒绝直接覆盖并提示重新生成。 |
| `src/front/bricks/ai-copilot-ape-contrib.json` | 声明 `ai-copilot` 能力消费契约（对齐 ACS §5，最小权限 `document.read-snapshot` + `ai.complete`，不含直接写源权限）。 |

## 3. 详细设计

### 界面设计图

![PLAN-065 本地优先 AI 知识副驾驶（AutoAI ACS 消费口与双栏 Diff 无损应用）设计图](../attachments/designs/065-local-ai-knowledge-copilot.jpg)

### 核心规格
- **ACS 协议对齐（`auto-ai-daemon` `aaid`）**：
  - 探测优先级：`AUTO_JADE_AI_URL`（支持 `none`/`disabled` 显式关闭，仅允许回环地址 `http://127.0.0.1:<port>` / `http://localhost:<port>`，拒绝任意公网 SSRF URL！）→ 默认 `http://127.0.0.1:17654`。
  - Canonical 请求体严格符合 `ai-config/src/wire.at`：`{ model, system_prompt, messages: [{ role: "user", content: [{ type: "text", text: "..." }] }], max_tokens, stream: false, tools: [], model_chain: [] }`；解析返回 `content` 中的 `{ type: "text", text }` 块。
- **离线本地辅助回退（Offline Fallback）**：当 `aaid` 不可达或禁用时，绝不报错瘫痪，而是明确标示「离线本地辅助模式」，本地纯计算支持：文档摘要（提取标题层级与首段要点）、行动项提取（扫描 `- [ ]` / `TODO` 与关键句）、推荐标签（基于词频与工作区已有标签匹配，绝不凭空编造）及基于当前文档+1跳邻域的关键句检索问答。
- **Diff 审查与修订门禁**：
  - 凡返回 `proposed_text`（如润色、追加摘要节）时，前端以 LCS 行级 Diff 渲染 `.jade-ai-diff-card`（显示 `-` 删除行与 `+` 新增行，并标注基准 `doc_rev`）。
  - 点击「应用到编辑区」前校验：(1) 编辑器非只读且处于源码编辑态；(2) 当前文档路径与 `doc_rev` 与生成时一致（若已被用户修改，拒绝覆写并提示「文档已变更，请重新生成或复制」）；(3) 应用通过 CM6 隔离单步事务执行，**一次 `Ctrl+Z` 完整回退**。
  - 点击「追加建议标签」先检查当前标签是否干净，再经 PLAN-063 `/api/base_patch_prop`（带 `expected_version`）仅修补 `[0, fmEnd)` Frontmatter（若当前标签有未保存修改则拒绝写盘并提示先保存）。
  - 全程 `ai_status` 与 `ai_assist` **零磁盘写入**，`Escape` 归还焦点至 `.cm-content`。

### 规范增量
- SD-01 · `docs/specs/editor-host-capabilities.md` · 新增 §1.20（本地优先 AI 知识副驾驶、`auto-ai` `aaid` ACS 消费口、1 跳邻域透明上下文与离线回退）。
- SD-02 · `docs/specs/editor-safety.md` · 新增 §13（AI 建议零自动覆写、回环地址 SSRF 防护、行级 Diff 修订门禁与单步撤销应用契约）。

## 4. 测试设计（`tests/default-editor/065/`，每案 `wallMs <= 10000 ms`）
- `065-v01-ai-copilot-backend-and-aaid-contract`：启动本地 mock `aaid` HTTP 服务与禁用模式双路径测试，验证 `GET /api/ai_status` 纯读零写与 SSRF 非回环 URL 拒绝；验证 `POST /api/ai_assist` 发送标准 `aaid` canonical `ContentBlock` 请求、1 跳邻域 `context_sources` 提取、`aaid` 不可达时纯离线本地摘要/标签/问答回退，以及全流程工作区零磁盘写入。
- `065-v02-ai-copilot-diff-apply-vue`：无头 Chromium 验证 `Ctrl+Shift+I` / `Ctrl+Shift+P` / 右栏「AI 副驾驶」打开、连接 mock `aaid` 展示模型与 1 跳上下文引用点击跳源、润色生成行级 Diff 审查卡（红删绿增）、点击「应用到编辑区」后一次 `Ctrl+Z` 完整撤销、文档变更后修订门禁拒绝过期 Diff 应用、离线降级模式展示、一键另存为新笔记与明暗双主题截图。

## 5. 执行步骤
- [x] T-01（work · V-01/AC-01）实现 `src/back/ai_copilot.at` + `src/back/api.at`（`ai_status`、`ai_assist`、`aaid` canonical 协议、回环校验、1 跳邻域上下文与本地离线回退）。
- [x] T-02（work · V-02/AC-02）实现 `src/front/ai_panel.at` + `scripts/ai-copilot-client.ts` + `src/front/bricks/ai-copilot-ape-contrib.json`（右栏 AI 副驾驶、透明上下文条、行级 Diff 审查卡、修订门禁与单步撤销应用）。
- [x] T-03（work）补齐 `tests/default-editor/065/`、明暗截图与 SD-01/SD-02，确认 `--plan 065` 与 `--plan 063`/`064` 零回归。
- [x] T-04（review）独立终审并出具 `docs/reviews/PLAN-065-review.md`。
- [x] T-05（merge）fast-forward 合入、归档并清理 `.wt/jade-065`。

## 6. 复审记录
- 2026-12-26 · `stage: new` · PLAN-065 r1 · `outcome: pass` · `next: work`。
- 2026-12-26 · `stage: work` · PLAN-065 r1 · `outcome: execution_done` · `worktree: /home/zpm/autostack/.wt/jade-065/auto-jade` (`plan-065-dev`, base `c7b365b`) · `tasks: T-01..T-03 done` · `pending: T-04 review, T-05 merge`：
  - 后端实现：`src/back/ai_copilot.at`、`src/back/api.at`、`src/back/layout_prefs.at`（`GET /api/ai_status`、`POST /api/ai_assist`、严格回环 SSRF 防护、canonical `aaid` `ContentBlock::Text` 协议、纯读 1 跳出链+反链透明上下文提取、5 动作确定性离线本地回退、严格零写盘）。
  - 前端实现：`src/front/ai_panel.at`、`scripts/ai-copilot-client.ts`、`src/front/bricks/ai-copilot-ape-contrib.json`、`src/front/{app,editor_store,pkm_util}.at`（`app.at` 9689 行 `< 9700`）、`scripts/regen-vue.mjs`（右栏第五页签 `AI` + `Ctrl+Shift+I` / Ribbon / View 菜单 / `Ctrl+Shift+P`、状态胶囊、透明上下文跳源、LCS 行级 Diff 审查卡、`base_rev` 修订漂移门禁、CM6 单步隔离事务撤销、推荐标签无损 Frontmatter 写回与脏标签拒绝、排他新建笔记、`Escape` 归还 `.cm-content` 焦点）。
  - 规范更新：SD-01 `docs/specs/editor-host-capabilities.md` §1.20、SD-02 `docs/specs/editor-safety.md` §13（未触碰 `specs.json`、`vendor/themes` 与上游兄弟仓）。
  - 验证证据：
    - `AUTO_JADE_065_PORT=9657 AUTO_JADE_065_FRONT_PORT=6581 node scripts/editor-check.mjs --plan 065` → **2/2 PASS**（`065-v01` 49/49 in `948 ms`；`065-v02` 30/30 in `4037 ms`）。
    - `node scripts/editor-check.mjs --plan 064` → **2/2 PASS**（`064-v01` 45/45 in `187 ms`；`064-v02` 37/37 in `5658 ms`）。
    - `node scripts/editor-check.mjs --plan 063` → **2/2 PASS**（`063-v01` 60/60 in `258 ms`；`063-v02` 28/28 in `5555 ms`）。
  - 视觉验收：人工核检 `/home/zpm/autostack/plan-artifacts/plan-065/v01-ai-copilot-diff-dark.png` 与 `v01-ai-copilot-diff-light.png`，明暗对比度清晰、状态胶囊优雅省略、Diff 审查卡红删绿增层次分明、无裁切溢出。
- 2026-12-26 · `stage: review` · PLAN-065 r1 · `review_scope: final` · `outcome: needs_fix` · `reviewed_commit: 37aa66d` · `affected: T-01, T-02, T-03 (F-01..F-03)` · `next: work` → [PLAN-065-review.md](../../reviews/PLAN-065-review.md)：
  - 独立复跑 `--plan 065`（2/2 PASS，`933 ms` / `3904 ms`）、`--plan 064`（2/2 PASS）与 `--plan 063`（2/2 PASS）全绿，明暗截图目视合格；但独立对抗探针检出 3 项阻断缺陷：`F-01`（`ai_http_get_text` 在 Tokio async 线程调用阻塞 `http.get` 必 panic 并回退 `POST /v1/status` / `POST /v1/models`，无法连接真实 `GET`-only `auto-ai-daemon`，`mock-aaid.mjs` 未验 HTTP 方法掩盖该缺陷）、`F-02`（被拒软链与非 UTF-8 `.ad` 仍以 `chars: 0` 写入 `context_sources`）、`F-03`（`applySuggestedTags` 未校验 `doc.path === binding.doc_path` 与只读态，切页后点击追加标签会改写错误文档磁盘 Frontmatter）。已重开 `T-01..T-03` 待 `work` 修复后二次复审。
- 2026-12-26 · `stage: work`（Round 2 fix）· PLAN-065 r1 · `outcome: execution_done` · `tasks: T-01..T-03 done (F-01..F-03 closed)` · `pending: T-04 re-review, T-05 merge`：
  - **`F-01` 修复**：`src/back/ai_copilot.at::ai_http_get_text` 改用 `a2r-std` 共享异步 HTTP 内核的 `http.transfer_download` + `tr.is_terminal()` 非阻塞轮询（零子进程、零 shell、跨平台、零 Tokio 嵌套 runtime panic，仅落 `/tmp` 独立 UUID 临时文件并无条件清理、工作区零写盘），并彻底移除向 `/v1/status` 与 `/v1/models` 发送 `POST` 的错误回退；`tests/default-editor/065/lib/mock-aaid.mjs` 强制校验 `GET /v1/status` 与 `GET /v1/models`（非 `GET` 返回 `405`），`065-v01` 新增 `GET` 方法断言、后端日志零 panic 断言与真实 `aaid` 纯字符串 `CompletionResponse.content` 解析断言。
  - **`F-02` 修复**：`ai_read_verified_doc` 改为返回 `[ok_flag, text]` 并联合 `fs.canonical` 规范边界校验与 `wsys.source_state_of` / 非空读回 UTF-8 校验，`ai_assist_impl` 扫描循环遇到 `ok_flag != "1"` 直接跳过，不再将越界软链或非 UTF-8 文件推入 `rels`/`context_sources`；`065-v01` 增补工作区外软链与非 UTF-8 二进制 `.ad` 邻域完全排除与零泄露回归断言。
  - **`F-03` 修复**：`scripts/ai-copilot-client.ts::applySuggestedTags` 入口强制校验 `doc.path === binding.doc_path` 与 `doc.ro === ''`（不匹配或只读均展示 `.jade-ai-dirty-guard` 并零写盘）；`065-v02` 增补「对主文档生成推荐标签 → 切至另一干净文档 → 点击追加标签被拦截且对方磁盘零写入」回归断言。
  - **同步打磨**：`polish` 对齐保留原文档尾换行消除 Diff 末尾多余空行（`+2 -2`，明暗双图已复验）；`renderAnswerHtml` 将 `**粗体**` 替换提前至引用徽章之前；`applyProposalToEditor` 区分文档切换与修订号漂移文案。
  - **复跑验证**：
    - `AUTO_JADE_065_PORT=9657 AUTO_JADE_065_FRONT_PORT=6581 node scripts/editor-check.mjs --plan 065` → **2/2 PASS**（`065-v01` 57/57 in `1075 ms`；`065-v02` 32/32 in `4184 ms`）。
    - `node scripts/editor-check.mjs --plan 064` → **2/2 PASS**（`064-v01` 45/45 in `189 ms`；`064-v02` 37/37 in `5611 ms`）。
- 2026-12-26 · `stage: review`（Round 2）· PLAN-065 r1 · `review_scope: final` · `outcome: pass` · `reviewed_commit: 01df459` · `closed: F-01..F-03, O-01..O-03` · `next: merge` → [PLAN-065-review.md](../../reviews/PLAN-065-review.md)：
  - 独立复跑 `--plan 065`（**2/2 PASS**，89/89 断言：`1075 ms` / `4283 ms`）与 `--plan 064`（**2/2 PASS**，82/82 断言：`187 ms` / `5760 ms`）全绿（沿用 Round 1 `--plan 063` 2/2 PASS）；Round 2 独立对抗探针 **10/10 PASS**（严格 `GET`-only `aaid` 探测零 `POST`/零 Tokio panic、纯字符串 `content` 解析、挂起服务端 `2061 ms` 超时与 `TMPDIR` 零残留、软链/非 UTF-8 邻域彻底排除、切页与只读态拦截标签写回、引用 `title` 无粗体污染、切页 Diff 独立路径不匹配提示）；明暗截图复核 `+2 -2` Diff 干净无溢出；上游 5 仓、`vendor/themes` 与 `specs.json` 零改动，SD-01/SD-02 冻结一致，可移交 T-05 归档合入。
- 2026-12-26 · `stage: merge` · PLAN-065 r1 · `outcome: done` · fast-forward 合入 `auto-jade@main`（`9e4e104` / `9b66150` / `d4022ce`），归档至 `docs/plans/archived/065-local-ai-knowledge-copilot.md`，已清理 `.wt/jade-065` 与 `plan-065-dev`。
