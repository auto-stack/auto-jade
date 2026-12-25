# PLAN-065 独立终审（T-04 · Final Review）

- plan_id: PLAN-065 · plan_revision: 1 · feature_name: 本地优先 AI 知识副驾驶（AutoAI `aaid` ACS 消费口 + 双栏 Diff 无损应用）
- review_scope: **final**
- verdict: **`pass`**（第二轮独立复审通过：受审提交 `01df459` 彻底闭环首轮检出的全部 3 项阻断发现 `F-01`、`F-02`、`F-03` 以及全部 3 项非阻断打磨观察 `O-01`、`O-02`、`O-03`。独立复跑 `--plan 065` **2/2 PASS（89/89 断言：`1075 ms` / `4283 ms`，全案 `wallMs <= 10000 ms`）**，相邻回归 `--plan 064` **2/2 PASS（82/82 断言：`187 ms` / `5760 ms`）**与 `--plan 063` **2/2 PASS（88/88 断言，首轮 `266 ms` / `5458 ms`）**全部零回归；Round 2 独立对抗探针全量重跑 **10/10 PASS（0 FAIL）**，验证严格 `GET`-only 真实 `aaid` 协议探测（`GET /v1/status` + `GET /v1/models`，零 `POST`、零 Tokio panic）、真实 `aaid` 纯字符串 `CompletionResponse.content` 解析、挂起回环服务端有界超时（`2061 ms`）与隔离 `TMPDIR` 零残留临时文件、外链软链逃逸与非 UTF-8 二进制 `.ad` 文件彻底移出 `context_sources`（同时保留合法 1 跳邻域且零泄密）、切页与只读态拦截推荐标签写回零写盘、引用徽章 `title` 不受 `**粗体**` 污染及切页 Diff 应用独立路径不匹配提示；并沿用 Round 1 未受影响探针（14 项 SSRF 绕过向量全拦截、空文档 5 动作离线回退、全字段 XSS 转义、10 重名排他新建碰撞拒写、Read/Preview/BlockRich 三态拦截）。目视复核更新后的 `v01-ai-copilot-diff-{dark,light}.png` 呈现干净的 `全文润色 +2 -2` Diff 审查卡，上游 5 仓、`vendor/themes` 与 legacy `specs.json` 零改动，规范增量 SD-01/SD-02 一致冻结，可移交 T-05 归档合入。）
- 审阅日期：2026-12-26
- reviewed_commit：
  - `auto-jade`：**`01df45900b6393263d4bd7af8c466fe4f00b464c`**（分支 `plan-065-dev`，基点 `c7b365bed4334ae575cfe5a5dae2e5014d0ff092`；首轮受审提交 `37aa66d`）
  - `auto-ui`：**`1940ef376b292372411b740cf748c8a5ebf4ce7a`**（干净零改动）
  - `auto-down`：**`ec81459e1beb996235032d3f077124276cb858ab`**（干净零改动）
  - `auto-lang`：**`8e918cc8fc1e32db2c3cd3ea5f648acbc3e9692d`**（干净零改动）
  - `auto-web`：**`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`**（干净零改动）
  - `auto-parser`：**`1f0973b43a43837f3229ef71b751ac5a1a14ff1c`**（干净零改动）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与 work 会话分离），严格遵守 review 阶段不修改实现与测试代码、不执行合入纪律；仅在 `auto-jade` 工作树提交本评审报告与计划状态/§6 复审回执（documentation-only 提交，保持上述 `reviewed_commit` 不变）。
- 亲测与实勘范围：
  - **全量 diff（Round 1 `c7b365b..37aa66d`）与修复 diff（Round 2 `a5eed8a..01df459`，6 文件 +216/-56）审读**：逐文件审阅 `src/back/{ai_copilot,api,layout_prefs}.at`、`scripts/{ai-copilot-client.ts,regen-vue.mjs}`、`src/front/{ai_panel,editor_store,pkm_util,app}.at`（`app.at` 实测 `9689` 行 `< 9700` 行红线）、`src/front/bricks/ai-copilot-ape-contrib.json`、规范增量 `docs/specs/{editor-host-capabilities,editor-safety}.md`、`tests/default-editor/065/`，并交叉核对 `auto-ai/crates/auto-ai-daemon/src/server.rs`、`auto-lang/crates/a2r-std/src/http/{mod,transfer}.rs`。核实上游 5 仓、`vendor/themes` 与 legacy `specs.json` 零改动。
  - **定向测试与相邻回归独立复跑**（隔离端口 `AUTO_JADE_065_PORT=9657 AUTO_JADE_065_FRONT_PORT=6581`，`PATH="/usr/lib/chatgpt/resources:$PATH"` Node v24）：
    - Round 2 @ `01df459` `--plan 065`：**2/2 PASS（89/89 断言：`1075 ms` / `4283 ms`，均 ≤ `10000 ms`）**。
    - Round 2 @ `01df459` `--plan 064`：**2/2 PASS（82/82 断言：`187 ms` / `5760 ms`）**。
    - Round 1 @ `37aa66d` `--plan 063`：**2/2 PASS（88/88 断言：`266 ms` / `5458 ms`；Round 2 未触及 AutoBase/公共存储代码，结果沿用有效）**。
  - **独立对抗探针（Round 2 @ `01df459`：10/10 PASS，0 FAIL）**：针对全部首轮缺陷与打磨项复跑定向反例与边界控制（含挂起回环服务端超时与 `TMPDIR` 零残留验证），全部转绿；Round 1 通过的未受影响探针（14 项 SSRF 绕过、空文档 5 动作、XSS、10 重名排他碰撞、Read/Preview/BlockRich 三态拒写）均保持有效。
  - **视觉截图目视核验**：通过 `read_file` 重新审看更新后的 `/home/zpm/autostack/plan-artifacts/plan-065/v01-ai-copilot-diff-{dark,light}.png`，对照设计图 `docs/plans/attachments/designs/065-local-ai-knowledge-copilot.jpg`。
- 未运行范围（如实保留）：原生 AV 桌面窗口（Iced）的 AI 副驾驶面板与 SSE 流式输出不在本轮无头审阅范围内，已在 SD-01 已知限制中如实声明。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-065/`；审阅前全部 6 仓 `git status -s` 干净。

| 仓 | 分支 | 基点 | 受审 HEAD (`reviewed_commit`) | 改动范围核查 |
| --- | --- | --- | --- | --- |
| `auto-jade` | `plan-065-dev` | `c7b365b` | **`01df45900b6393263d4bd7af8c466fe4f00b464c`** | Round 1 `37aa66d` + Round 2 修复 `01df459`；`app.at` 9689 行；**零改 `vendor/themes`、零写 legacy `specs.json`** |
| `auto-ui` | detached `HEAD` | `1940ef37` | **`1940ef376b292372411b740cf748c8a5ebf4ce7a`** | 只读零改动 |
| `auto-down` | detached `HEAD` | `ec81459e` | **`ec81459e1beb996235032d3f077124276cb858ab`** | 只读零改动 |
| `auto-lang` | detached `HEAD` | `8e918cc8` | **`8e918cc8fc1e32db2c3cd3ea5f648acbc3e9692d`** | 只读零改动 |
| `auto-web` | detached `HEAD` | `f5ea2536` | **`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`** | 只读零改动 |
| `auto-parser` | detached `HEAD` | `1f0973b4` | **`1f0973b43a43837f3229ef71b751ac5a1a14ff1c`** | 只读零改动 |

- 前置依赖：`depends_on: [PLAN-064]` 已在基线内，且 PLAN-064 / PLAN-063 独立复跑均零回归。
- 语义基线：PLAN-065 r1（`docs/plans/065-local-ai-knowledge-copilot.md`）§0/§2/§3 核心规格与规范增量（SD-01/SD-02）、§4 测试设计、§5 执行步骤。

## 3. 验收 → 证据映射

| 验收项 | 状态 | 实测与核查摘要 |
| --- | --- | --- |
| **AC-01 / V-01（T-01）** 后端 `GET /api/ai_status`、`POST /api/ai_assist`、`aaid` 协议、SSRF 防护、1 跳只读上下文、离线回退与零写盘 | **通过** | `065-v01-ai-copilot-backend-and-aaid-contract` **57/57 (`1075 ms`)** + Round 2 探针 `R2-1a/1b/1c/2/3a/3b` + Round 1 `P1c/P2/P3b` 全部通过：`ai_http_get_text` 经 `a2r-std` 异步 HTTP 内核 `http.transfer_download` 发送真实 `GET /v1/status` 与 `GET /v1/models`（零 `POST`、零 Tokio panic、挂起服务端 `2061 ms` 有界超时、隔离 `TMPDIR` 零残留临时文件）；canonical `CompletionRequest`（`ContentBlock::Text`）与真实 `aaid` 纯字符串 `CompletionResponse.content` 均精确互通；14 项 SSRF 绕过向量全拦截；工作区外软链与非 UTF-8 二进制 `.ad` 彻底移出 `context_sources` 且零泄密；5 动作离线本地分析（含空文档）与工作区零写盘成立。 |
| **AC-02 / V-02（T-02）** 右栏 AI 副驾驶、透明上下文跳源、LCS Diff 审查卡、修订/模式门禁、单步撤销、无损 FM 标签、排他新建与焦点归还 | **通过** | `065-v02-ai-copilot-diff-apply-vue` **32/32 (`4283 ms`)** + Round 2 探针 `R2-4a/4b/4c/4d` + Round 1 `P4a/4b/4c` 全部通过：冷启动零 `/v1/status` 探测、`Ctrl+Shift+I`/`Ctrl+Shift+P`/右栏第五页签/Ribbon 入口、XSS 全字段转义、Read/Preview/BlockRich 三态拒写、切页（独立路径不匹配提示）与 `base_rev` 漂移拦截、单步 `Ctrl+Z` 精确还原、脏标签/切页/只读三门拦截零写盘、干净标签无损 FM（保留 BOM+CRLF+YAML 注释+正文逐字节恒等+`BaseSyncCleanTab`）、10 重名排他新建零覆盖及 `Escape` 焦点归还均实测通过。 |
| **T-03 测试覆盖、回归与体量红线** | **通过** | `--plan 065` **2/2 PASS（89/89：`1075 ms` / `4283 ms`）**、`--plan 064` **2/2 PASS（82/82：`187 ms` / `5760 ms`）**、`--plan 063` **2/2 PASS（88/88）**；`mock-aaid.mjs` 已强制 `GET`-only 校验（非 `GET` 返 `405`）；`app.at` = 9689 行（< 9700）；明暗双主题截图目视复核通过。 |
| **SD-01 / SD-02 规范增量** | **冻结一致** | `docs/specs/editor-host-capabilities.md` §1.20 与 `docs/specs/editor-safety.md` §13 与最终实现、测试证据及已知限制（原生 AV 桌面端与 SSE 流式留待后续）完全一致；零 legacy `specs.json` 写入。 |

## 4. 实测记录

### 4.1 定向计划与相邻回归（独立复跑）

命令前缀：`export PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_EXE=/home/zpm/autostack/auto-man/target/debug/auto CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-065/target`

| 套件 / 用例 | 轮次 / 提交 | 断言（实测 / 下限） | wallMs | ≤ 10000 ms | 结果 |
| --- | --- | --- | --- | --- | --- |
| `065-v01-ai-copilot-backend-and-aaid-contract` | Round 2 @ `01df459` | 57/57（≥32） | `1075 ms` | 是 | **PASS** |
| `065-v02-ai-copilot-diff-apply-vue` | Round 2 @ `01df459` | 32/32（≥28） | `4283 ms` | 是 | **PASS** |
| `064-v01-templates-bookmarks-backend` | Round 2 @ `01df459` | 45/45（≥28） | `187 ms` | 是 | **PASS** |
| `064-v02-transclusion-templates-bookmarks-vue` | Round 2 @ `01df459` | 37/37（≥30） | `5760 ms` | 是 | **PASS** |
| `063-v01-base-backend-lossless-patch` | Round 1 @ `37aa66d`（未受影响） | 60/60（≥26） | `266 ms` | 是 | **PASS** |
| `063-v02-table-kanban-gallery-vue` | Round 1 @ `37aa66d`（未受影响） | 28/28（≥28） | `5458 ms` | 是 | **PASS** |

### 4.2 独立对抗探针（Round 2 @ `01df459`：10/10 PASS，0 FAIL）

在隔离端口（`9671`/`9672`/`9673`+`6584`）与独立 `TMPDIR` 下针对 `01df459` 执行 10 项聚焦反例探针，**10/10 PASS**：
- `R2-1a`（F-01 验证）：严格 `GET`-only 真实 `aaid` mock（对 `POST /v1/status` & `POST /v1/models` 返 `405`）探测成功，`available=true`、`default_model="real-aaid-glm-4.6"`，抓包请求序列严格为 `["GET /v1/status","GET /v1/models"]`。
- `R2-1b`（F-01 验证）：真实 `aaid` 纯字符串 `CompletionResponse.content` 解析通过（`mode="aaid"`、`answer="Real aaid string reply [1]"`）。
- `R2-1c`（F-01 验证）：后端 stderr 日志（`back-r2-strict.log`）零 `panicked at`、零 `Cannot start a runtime`。
- `R2-3a`（F-01 超时边界）：挂起回环服务端（建连后永不回包）在 `2061 ms` 内干净超时返回 `available=false, offline_fallback=true`，无卡死。
- `R2-3b`（F-01 零残留）：成功探测与超时探测结束后，隔离 `TMPDIR` 下剩余文件为 `[]`（零临时文件泄露）。
- `R2-2`（F-02 验证）：工作区外软链 `外链秘密.ad` 与非 UTF-8 二进制 `binary-bad.ad` 彻底移出 `context_sources`（`ctxPaths=["normal.ad","good-neighbor.ad"]`，合法 1 跳邻域正常保留，`leaked=false`）。
- `R2-4a`（O-03 验证）：标题含 `Alpha **Bold** Title` 时引用徽章 `title` 属性保持 `"跳转至 Alpha **Bold** Title"`，零 `<strong>` 污染。
- `R2-4b`（F-03 验证）：对 `docA.ad` 生成推荐标签后切至干净 `docB.ad` 再点「`+ 追加标签 (无损 FM)`」，被 `.jade-ai-dirty-guard` 拦截，`docB.ad` 磁盘零写入。
- `R2-4c`（F-03 验证）：活动标签处于只读保护（`active_ro !== ''`）时点击「`+ 追加标签 (无损 FM)`」，被 `.jade-ai-dirty-guard` 拦截，`docA.ad` 磁盘零写入。
- `R2-4d`（O-02 验证）：生成 Diff 后切至另一 `rev=0` 文档 `docB.ad` 再点应用，展示清晰的路径不匹配告警（`当前活动文档（docB.ad）与建议归属文档（docA.ad）不一致`）并零覆写。

（沿用 Round 1 @ `37aa66d` 未受影响对抗探针通过记录：`P1c` 合法 `http://localhost:<port>/` 放行、`P2` 14/14 SSRF 绕过向量全拦截、`P3b` 空文档 5 动作离线回退、`P4a` 全字段 XSS 零执行、`P4b` 10 重名排他新建碰撞拒写、`P4c` Read/Preview/BlockRich 三态拦截。）

## 5. 首轮阻断发现与打磨项闭环记录（Round 1 → Round 2）

| ID | 首轮问题摘要（@ `37aa66d`） | Round 2 修复核验（@ `01df459`） | 状态 |
| --- | --- | --- | --- |
| **F-01** | `ai_http_get_text` 在 Tokio async 线程调阻塞 `http.get` 必 panic 并退化为 `POST /v1/status` & `POST /v1/models`，无法连接真实 `GET`-only `aaid`；`mock-aaid.mjs` 未校验方法 | 改用 `a2r-std` 共享异步内核 `http.transfer_download`（`timeout_ms: 2000` + `waited < 2400` 轮询 + 隔离 `TMPDIR` 无条件清理）并移除 `POST` 回退；`mock-aaid.mjs` 强制 `GET`-only（非 `GET` 返 `405`）；`065-v01` 增补 `GET` 断言、零 panic 日志断言与纯字符串 `content` 断言；探针 `R2-1a/1b/1c/3a/3b` 全绿 | **已闭环** |
| **F-02** | `ai_assist_impl` 在 `ai_read_verified_doc` 拒绝软链与非 UTF-8 `.ad` 后仍将其推入 `rels`/`context_sources`（`chars: 0`） | `ai_read_verified_doc` 改为返回 `[ok_flag, text]` 并联合 `fs.canonical` + `wsys.source_state_of` + UTF-8 非空读回校验，`doc_ok == false` 直接跳过；`065-v01` 增补软链与非 UTF-8 邻域排除断言；探针 `R2-2` 转绿 | **已闭环** |
| **F-03** | `applySuggestedTags` 未校验 `doc.path === binding.doc_path` 与只读态，切页后点击追加标签会改写错误文档磁盘 Frontmatter | 入口增加 `doc.path !== boundPath` 与 `doc.ro !== ''` 双门拦截（展示 `.jade-ai-dirty-guard` 并零写盘）；`065-v02` 增补切页拒写断言；探针 `R2-4b/4c` 全绿 | **已闭环** |
| **O-01..O-03** | `polish` 去尾换行致 Diff 末行多 `-`、切页 Diff 提示 `rev 0 ≠ rev 0`、`renderAnswerHtml` 粗体替换污染 `title` 属性 | 全部同步打磨闭环：明暗截图 Diff 为干净 `+2 -2`，`R2-4a` 与 `R2-4d` 验证通过 | **已闭环** |

## 6. 视觉审查（对照 `065-local-ai-knowledge-copilot.jpg`）

逐张通过 `read_file` 重新审阅更新后的 `/home/zpm/autostack/plan-artifacts/plan-065/v01-ai-copilot-diff-{dark,light}.png`：
- **暗色与亮色双主题均通过验收**：右栏第五页签 `AI`（`.jade-right-tab-ai`）与左侧 Ribbon 星火图标（`.jade-ribbon-ai`）定位清晰、对比度高；顶部绿色 `AutoAI 已连接 · auto-local-qwe...` 胶囊优雅省略无溢出；`当前文档` / `+1跳邻域`、`2 篇 · 179 字符`、`[1]`/`[2]` 来源芯片、2×2 快捷动作钮、回答卡与行级 Diff 审查卡布局工整；Round 2 修复尾换行对齐后，Diff 审查卡干净呈现 **`全文润色 +2 -2`**（2 行红删 + 2 行绿增，末尾多余红删空行已彻底消除），无裁切溢出，高度贴合设计图 `065-local-ai-knowledge-copilot.jpg`。

**当前阻断发现：0 条（0 blocking findings）。**

## 7. 冻结规范增量与后续关口

- **冻结规范增量**（已核对与最终代码/测试完全一致，由 T-05 随合入发布）：
  - `SD-01`：`docs/specs/editor-host-capabilities.md` §1.20
  - `SD-02`：`docs/specs/editor-safety.md` §13
- **待关闭关口**：T-05（`merge`）— fast-forward 合入 `plan-065-dev`、更新路线图与计划归档并清理 `/home/zpm/autostack/.wt/jade-065`。
