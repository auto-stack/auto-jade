# PLAN-065 独立终审（T-04 · Final Review）

- plan_id: PLAN-065 · plan_revision: 1 · feature_name: 本地优先 AI 知识副驾驶（AutoAI `aaid` ACS 消费口 + 双栏 Diff 无损应用）
- review_scope: **final**
- verdict: **`needs_fix`**（第一轮独立复审未通过，检出 **3 项可稳定复现的阻断缺陷 `F-01`、`F-02`、`F-03`**。现有测试 `--plan 065` **2/2 PASS（79/79 断言：`933 ms` / `3904 ms`，均 ≤ `10000 ms`）** 及相邻回归 `--plan 064` **2/2 PASS（82/82：`180 ms` / `5593 ms`）**、`--plan 063` **2/2 PASS（88/88：`266 ms` / `5458 ms`）** 均通过；14 项 SSRF 绕过向量全数拦截、XSS 转义完备、Diff 单步撤销与只读/预览/富文本/切页/修订漂移门禁及排他新建碰撞拒绝均有效、明暗双主题截图视觉合格；但独立对抗探针检出：(1) **`F-01`（P0 阻断）** `src/back/ai_copilot.at::ai_http_get_text` 在 Axum 异步 Tokio 线程上调用阻塞 `http.get(url)` 必定触发 `Cannot start a runtime from within a runtime` panic 并回退发送 **`POST /v1/status` / `POST /v1/models`**，在真实 `auto-ai-daemon`（仅接受 `GET /v1/status` 与 `GET /v1/models`，对 `POST` 返回 `405`）下 **100% 无法连接**，`tests/default-editor/065/lib/mock-aaid.mjs` 未校验 `req.method === 'GET'` 掩盖了该缺陷；(2) **`F-02`（P1 阻断）** `src/back/ai_copilot.at::ai_assist_impl` 在 `ai_read_verified_doc` 拒绝软链逃逸与非 UTF-8 二进制文件后仍将其写入 `rels`/`context_sources`（`chars: 0`），虽未泄露外部文件内容，但违背 SD-01/SD-02「跳过越界/软链/非 UTF-8 文件」并占用邻域配额；(3) **`F-03`（P1 阻断）** `scripts/ai-copilot-client.ts::applySuggestedTags` 未校验当前活动文档与 `this.binding.doc_path` 一致性（也未校验 `doc.ro`），用户在生成推荐标签后切换至另一干净标签页（或点击 `[2]` 引用跳源）再点「`+ 追加标签 (无损 FM)`」会直接改写**错误文档**的磁盘 Frontmatter。退回 `work` 定向修复并补齐严格回归测试后重审。）
- 审阅日期：2026-12-26
- reviewed_commit：
  - `auto-jade`：**`37aa66d2aedb1166e1afd6c9f900d1227be036ac`**（分支 `plan-065-dev`，基点 `c7b365bed4334ae575cfe5a5dae2e5014d0ff092`）
  - `auto-ui`：**`1940ef376b292372411b740cf748c8a5ebf4ce7a`**（干净零改动）
  - `auto-down`：**`ec81459e1beb996235032d3f077124276cb858ab`**（干净零改动）
  - `auto-lang`：**`8e918cc8fc1e32db2c3cd3ea5f648acbc3e9692d`**（干净零改动）
  - `auto-web`：**`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`**（干净零改动）
  - `auto-parser`：**`1f0973b43a43837f3229ef71b751ac5a1a14ff1c`**（干净零改动）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与 work 会话分离），严格遵守 review 阶段不修改实现与测试代码、不执行合入纪律；仅在 `auto-jade` 工作树提交本评审报告与计划状态/§6 复审回执（documentation-only 提交，保持上述 `reviewed_commit` 不变）。
- 亲测与实勘范围：
  - **全量 diff（`c7b365b..37aa66d`，22 文件 +4239/-10）与关联上游协议源码审读**：逐文件审阅 `src/back/{ai_copilot,api,layout_prefs}.at`、`scripts/{ai-copilot-client.ts,regen-vue.mjs}`、`src/front/{ai_panel,editor_store,pkm_util,app}.at`（`app.at` 实测 `9689` 行 `< 9700` 行红线）、`src/front/bricks/ai-copilot-ape-contrib.json`、规范增量 `docs/specs/{editor-host-capabilities,editor-safety}.md`、`tests/default-editor/065/`，并交叉核对真实 `auto-ai` 仓 `crates/auto-ai-daemon/src/server.rs`、`crates/ai-config/src/wire.at` 与 `auto-lang` 仓 `crates/a2r-std/src/http.rs`、`crates/auto-host-runtime/src/a2r_std.rs` 及生成的 `rust-workspace/auto-jade-19b4909d-back/src/{api,ai_copilot}.rs`。核实上游 5 仓、`vendor/themes` 与 legacy `specs.json` 零改动。
  - **定向测试与相邻回归独立复跑**（隔离端口 `AUTO_JADE_065_PORT=9657 AUTO_JADE_065_FRONT_PORT=6581`，`PATH="/usr/lib/chatgpt/resources:$PATH"` Node v24）：
    - `--plan 065`：**2/2 PASS（79/79 断言：`933 ms` / `3904 ms`，均 ≤ `10000 ms`）**。
    - `--plan 064`：**2/2 PASS（82/82 断言：`180 ms` / `5593 ms`）**。
    - `--plan 063`：**2/2 PASS（88/88 断言：`266 ms` / `5458 ms`）**。
  - **独立对抗探针（Round 1 @ `37aa66d`）**：覆盖严格 `GET`-only 真实 `aaid` 协议探针、真实 `aaid` 纯字符串 `CompletionResponse.content` 解析、14 项 SSRF 绕过 URL + 合法 `http://localhost:<port>/` 对照、工作区外软链逃逸 + 非 UTF-8 二进制 `.ad` 文件、空文档全 5 动作离线回退，以及无头 Chromium 前端 XSS / 10 重名排他碰撞 / Read+Preview+BlockRich 三态应用拦截 / 切页后 Diff 应用拦截 / 切页后追加标签跨文档写盘探针。
  - **视觉截图目视核验**：通过 `read_file` 审看 `/home/zpm/autostack/plan-artifacts/plan-065/v01-ai-copilot-diff-{dark,light}.png`，对照设计图 `docs/plans/attachments/designs/065-local-ai-knowledge-copilot.jpg`。
- 未运行范围（如实保留）：原生 AV 桌面窗口（Iced）的 AI 副驾驶面板与 SSE 流式输出不在本轮无头审阅范围内，已在 SD-01 已知限制中如实声明。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-065/`；审阅前全部 6 仓 `git status -s` 干净。

| 仓 | 分支 | 基点 | 受审 HEAD (`reviewed_commit`) | 改动范围核查 |
| --- | --- | --- | --- | --- |
| `auto-jade` | `plan-065-dev` | `c7b365b` | **`37aa66d2aedb1166e1afd6c9f900d1227be036ac`** | 22 文件 +4239/-10；`app.at` 9689 行；**零改 `vendor/themes`、零写 legacy `specs.json`** |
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
| **AC-01 / V-01（T-01）** 后端 `GET /api/ai_status`、`POST /api/ai_assist`、`aaid` 协议、SSRF 防护、1 跳只读上下文、离线回退与零写盘 | **不通过（F-01, F-02）** | 既有 `065-v01` 49/49（`933 ms`）通过；14 项 SSRF 绕过向量全拒绝、合法 `http://localhost:<port>/` 放行、canonical `CompletionRequest`（`ContentBlock::Text`）与纯字符串 `CompletionResponse.content` 均正确、离线 5 动作（含空文档）与工作区零写盘成立；**但阻断缺陷**：`F-01` `http.get` 在 Axum Tokio 线程内必 panic 并回退 `POST /v1/status` / `POST /v1/models`，无法连接真实 `auto-ai-daemon`（`GET`-only → `405`）；`F-02` 被拒绝的软链逃逸与非 UTF-8 文件虽未泄密，仍以 `chars: 0` 进入 `context_sources`。 |
| **AC-02 / V-02（T-02）** 右栏 AI 副驾驶、透明上下文跳源、LCS Diff 审查卡、修订/模式门禁、单步撤销、无损 FM 标签、排他新建与焦点归还 | **不通过（F-03）** | 既有 `065-v02` 30/30（`3904 ms`）通过；冷启动零 `/v1/status` 探测、`Ctrl+Shift+I`/`Ctrl+Shift+P`/右栏第五页签/Ribbon 入口、XSS 全字段转义、Read/Preview/BlockRich 三态拒写、切页与 `base_rev` 漂移拦截、单步 `Ctrl+Z` 精确还原、脏标签拒写与干净标签无损 FM（保留 BOM+CRLF+YAML 注释+正文逐字节恒等+`BaseSyncCleanTab`）、10 重名排他新建零覆盖及 `Escape` 焦点归还均实测通过；**但阻断缺陷**：`F-03` `applySuggestedTags()` 未校验 `doc.path === binding.doc_path` 与只读态，切页后点击「`+ 追加标签 (无损 FM)`」会直接改写错误文档的磁盘 Frontmatter。 |
| **T-03 测试覆盖、回归与体量红线** | **需补强（F-01..F-03）** | `--plan 065`（`933 ms`/`3904 ms`）、`--plan 064`、`--plan 063` 均全绿且 ≤ 10s；`app.at` = 9689 行 `< 9700`；明暗双主题截图视觉合格；需在 `mock-aaid.mjs` 强制 `GET`-only `/v1/status` & `/v1/models`（非 `GET` 返 `405`），并在 `065-v01`/`065-v02` 增补 F-01/F-02/F-03 回归用例。 |
| **SD-01 / SD-02 规范增量** | **文案合格（待代码修复对齐）** | `docs/specs/editor-host-capabilities.md` §1.20 与 `docs/specs/editor-safety.md` §13 契约准确、未写 legacy `specs.json`；代码修复 F-01/F-02/F-03 后即可与规范正文完全一致。 |

## 4. 实测记录

### 4.1 定向计划与相邻回归（独立复跑 @ `37aa66d`）

命令前缀：`export PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_EXE=/home/zpm/autostack/auto-man/target/debug/auto CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-065/target`

| 套件 / 用例 | 轮次 / 提交 | 断言（实测 / 下限） | wallMs | ≤ 10000 ms | 结果 |
| --- | --- | --- | --- | --- | --- |
| `065-v01-ai-copilot-backend-and-aaid-contract` | Round 1 @ `37aa66d` | 49/49（≥32） | `933 ms` | 是 | **PASS** |
| `065-v02-ai-copilot-diff-apply-vue` | Round 1 @ `37aa66d` | 30/30（≥28） | `3904 ms` | 是 | **PASS** |
| `064-v01-templates-bookmarks-backend` | Round 1 @ `37aa66d` | 45/45（≥28） | `180 ms` | 是 | **PASS** |
| `064-v02-transclusion-templates-bookmarks-vue` | Round 1 @ `37aa66d` | 37/37（≥30） | `5593 ms` | 是 | **PASS** |
| `063-v01-base-backend-lossless-patch` | Round 1 @ `37aa66d` | 60/60（≥26） | `266 ms` | 是 | **PASS** |
| `063-v02-table-kanban-gallery-vue` | Round 1 @ `37aa66d` | 28/28（≥28） | `5458 ms` | 是 | **PASS** |

### 4.2 独立对抗探针（Round 1 @ `37aa66d`）

| 探针 | 目标 | 实测结果 | 证据摘要 |
| --- | --- | --- | --- |
| `P1a` | 严格 `GET`-only 真实 `aaid` 服务探测（`POST /v1/status` 返 `405`） | **FAIL (`F-01`)** | `available=false`，`calls=["POST /v1/status"]`；后端日志明确打印 Tokio panic `Cannot start a runtime from within a runtime` @ `a2r-std/src/http/client.rs:301:26` |
| `P1b` | 真实 `aaid` 纯字符串 `CompletionResponse.content` 解析（隔离探测后单测） | **PASS** | `mode="aaid"`，`answer="Real aaid string content reply [1]"` |
| `P1c` | 合法对照 `http://localhost:<port>/`（单尾斜杠） | **PASS** | `rejected_url=false`，规范化为 `http://localhost:<port>` |
| `P2` | 14 项 SSRF 绕过向量（`127.0.0.1.evil.com`、`localhost.evil`、`:0`、`:00080`、`:70000`、`/extra`、`//`、`?a=1`、`#x`、`@evil.com`、`https://`、空端口、内嵌空格、`[::1]`） | **PASS** | 14/14 返回 `rejected_url: true, available: false, offline_fallback: true` |
| `P3a-1` | 工作区外软链 `外链秘密.ad` 内容防泄露 | **PASS** | 外部秘密口令 `TOP_SECRET_LEAK_TOKEN_9999` 未泄露（`leaked=false`） |
| `P3a-2` | 被拒绝软链与非 UTF-8 二进制 `.ad` 文件必须从 `context_sources` 排除 | **FAIL (`F-02`)** | `context_sources` 仍包含 `外链秘密.ad (chars:0)` 与 `binary-bad.ad (chars:0)` |
| `P3b` | 空文档（`source_text=""`, `doc_path=""`）全 5 动作离线回退 | **PASS** | 5/5 返回 `ok: true, mode: "offline"` |
| `P4a` | XSS 载荷注入（`model`、YAML `title`、`answer`、`proposed_text` Diff、`suggested_tags`） | **PASS** | `window.__xssHit === null`，`.jade-ai-root` 内 `img=0, script=0` |
| `P4b` | 排他新建 10 个同名文件（`docA-ai.ad`..`docA-ai-10.ad`）全部碰撞拒写 | **PASS** | 10 份既有哨兵文件 100% 字节不变，UI 展示 `.jade-ai-rev-guard` 冲突告警 |
| `P4c` | Read / Preview / Block Rich 三态点击「应用到编辑区」拦截 | **PASS** | `Read:true, Preview:true, Rich:true`，全拦截零覆写 |
| `P4d` | 生成 Diff 后切至另一同修订（`rev=0`）文档 `docB.ad` 再点击应用 | **PASS** | `docB.ad` 零改动，`.jade-ai-rev-guard` 拦截生效 |
| `P4e` | 对 `docA.ad` 生成推荐标签后切至干净 `docB.ad` 再点击「`+ 追加标签 (无损 FM)`」 | **FAIL (`F-03`)** | **`docB.ad` 磁盘文件被直接改写**（注入 `tags: [clean-tag]`） |

## 5. 阻断发现（Findings — `needs_fix`）

### F-01（P0 · 阻断）：`ai_probe_daemon` 在 Tokio 异步线程调用阻塞 `http.get` 必触发 panic 并退化为 `POST /v1/status` & `POST /v1/models`，与真实 `auto-ai-daemon`（`aaid`）完全不兼容

- **违背契约**：PLAN-065 §0/§2/§3（按 `aaid` 规范协议 `GET /v1/status`、`GET /v1/models`、`POST /v1/chat/completions` 调用）、SD-01 §1.20、AC-01。
- **根因定位**：
  - `src/back/ai_copilot.at:233-241` 中 `ai_http_get_text` 调用 `http.get(url).body()`，转译为 `auto_host_runtime::a2r_std::http::get(url)` → `::a2r_std::http::get(url)` → `client::execute_blocking(...)` → `self.rt.handle().block_on(...)`。
  - 生成的 Axum 路由处理器 `api::ai_status` / `api::ai_assist` 运行在 Tokio async worker 线程上，`http.get` 每次调用都在 `a2r-std/src/http/client.rs:301:26` 直接 panic（`Cannot start a runtime from within a runtime`），**从未发出过任何 `GET` 请求**。
  - `try/catch`（`catch_unwind`）吞掉 panic 返回空串后，`src/back/ai_copilot.at:370-372` 与 `402-404` 回退调用 `ai_http_post_json(base_url + "/v1/status", "{}")` 与 `ai_http_post_json(base_url + "/v1/models", "{}")`（走 Tokio 安全的 `execute_sync_facade`，但发送的是 **`HTTP POST`**）。
  - 兄弟仓真实 `auto-ai-daemon`（`auto-ai/crates/auto-ai-daemon/src/server.rs:75-76`）严格仅注册 `.route("/v1/status", get(status))` 与 `.route("/v1/models", get(models))`，对 `POST` 一律返回 `405 Method Not Allowed`。
  - `tests/default-editor/065/lib/mock-aaid.mjs:31,42` 未校验 `req.method === 'GET'`，导致测试套件完全掩盖了此缺陷。
- **复现输入与实际/期望**：
  - 启动仅接受 `GET /v1/status` 与 `GET /v1/models`（对 `POST` 返回 `405`）的本地 mock `aaid`，设 `AUTO_JADE_AI_URL=http://127.0.0.1:<port>`，请求 `GET /api/ai_status`。
  - 期望：发出真实 `GET /v1/status` 与 `GET /v1/models`，返回 `available: true` 及模型列表，后端日志零 panic。
  - 实际：仅收到 `POST /v1/status`（返回 `405`），后端日志输出两次 Tokio panic，`/api/ai_status` 返回 `available: false` 并永久锁定在离线模式。
- **相关路径与最小修复验证**：
  - 路径：`src/back/ai_copilot.at`（`ai_http_get_text`、`ai_probe_daemon`）、`tests/default-editor/065/lib/mock-aaid.mjs`、`tests/default-editor/065/v01-ai-copilot-backend-and-aaid-contract.test.mjs`。
  - 修复方向（保持上游 `auto-lang` 零改动）：在 `auto-jade` 后端使用不触发 Tokio 嵌套 runtime panic 的真正 `HTTP GET` 通道（例如鉴于 `ai_validate_loopback_url` 已严格白名单锁定纯回环 `http://127.0.0.1:<port>` / `http://localhost:<port>` 零 shell 元字符，可安全经 `shell.exec` 调用本地轻量 `curl -sS --max-time 2 --noproxy '*' <url>` 或等效无嵌套 runtime 的 GET 实现，并移除向 `/v1/status` & `/v1/models` 发 `POST` 的错误回退）；同时在 `mock-aaid.mjs` 强制 `req.method === 'GET'`（非 `GET` 返 `405`），在 `065-v01` 断言 `/v1/status` 与 `/v1/models` 的请求方法均为 `GET` 且补测真实 `aaid` 纯字符串 `CompletionResponse.content` 响应形态；复跑确认后端日志零 panic。

### F-02（P1 · 阻断）：被拒绝的软链逃逸与非 UTF-8 二进制 `.ad` 文件仍被纳入 1 跳邻域 `context_sources`

- **违背契约**：SD-01 §1.20（"跳过越界/软链/非 UTF-8 文件"）、SD-02 §13 第 2 条（"1 跳出链/反链上下文扫描强制执行 `fs.canonical` 工作区根规范路径恒等校验，拒绝软链接逃逸、目录穿越与非 UTF-8 二进制文件"）。
- **根因定位**：
  - `src/back/ai_copilot.at:1148` 调用 `ai_read_verified_doc(drel, ws_canon)` 虽正确拒绝了越界软链并返回空串 `""`（未泄露外部文件内容），但紧随其后的 `1161-1166` 行未跳过被拒绝文件，仍无条件将 `drel`/`dstem` 推入 `rels`/`stems`/`titles_all`，导致活动文档中指向该软链或非 UTF-8 二进制 `.ad` 的 `[[...]]` 仍被 `resolve_candidates` 命中并输出到 `context_sources`（`chars: 0`），浪费至多 4 篇邻域配额并暴露被拒条目。
- **复现输入与实际/期望**：
  - 在工作区内建立指向外部文件的软链 `ws/外链秘密.ad` 与含非法 UTF-8 字节 `[0xff, 0xfe, 0x00, 0x80]` 的 `ws/binary-bad.ad`，活动文档 `ws/normal.ad` 引用 `[[外链秘密]]` 与 `[[binary-bad]]`，调用 `POST /api/ai_assist`（`include_neighbors: true`）。
  - 期望：`context_sources` 仅包含 `normal.ad`，完全跳过软链与非 UTF-8 文件。
  - 实际：`context_sources` 返回 `[{"path":"normal.ad",...},{"path":"外链秘密.ad","chars":0},{"path":"binary-bad.ad","chars":0}]`。
- **相关路径与最小修复验证**：
  - 路径：`src/back/ai_copilot.at`（`ai_read_verified_doc` 与 `1140-1168` 扫描循环）、`tests/default-editor/065/v01-ai-copilot-backend-and-aaid-contract.test.mjs`。
  - 修复方向：让 `ai_read_verified_doc` 返回 `[ok_flag, text]`（区分合法空文件与被拒/非法 UTF-8 文件；同时校验规范路径恒等并在扫描循环中遇到 `ok_flag != "1"` 时直接跳过，不入 `rels`/`stems`/`titles_all`），并在 `065-v01` 增补工作区外软链 + 非 UTF-8 `.ad` 邻域跳过断言。

### F-03（P1 · 阻断）：`applySuggestedTags()` 缺失文档路径绑定与只读校验，切页后点击「追加标签」会改写错误文档

- **违背契约**：SD-02 §13 第 3、4 条（AI 建议必须绑定生成目标文档且不得在上下文切换或只读态下误写无关文档）。
- **根因定位**：
  - `scripts/ai-copilot-client.ts:1306-1324` 中 `applySuggestedTags()` 取 `targetPath = doc.path || this.binding?.doc_path || ''`，未像 `applyProposalToEditor()`（`1181-1196` 行）那样校验 `doc.path === this.binding.doc_path` 及 `doc.ro === ''`。
  - 当用户针对 `docA.ad` 点击「推荐标签」，随后切换到另一干净标签页 `docB.ad`（例如点击副驾驶自带的 `[2]` 来源徽章跳源查看邻域文档），再点击「`+ 追加标签 (无损 FM)`」时，会直接对 **`docB.ad`** 执行 `/api/base_patch_prop` 写盘。
- **复现输入与实际/期望**：
  - 打开 `docA.ad` → 点击 `.jade-ai-action-suggest_tags` → 切至干净标签页 `docB.ad` → 点击 `.jade-ai-apply-tags-btn`。
  - 期望：因活动文档 `docB.ad` ≠ 建议归属文档 `docA.ad`（或目标只读），展示 `.jade-ai-dirty-guard` 明确拦截，对 `docB.ad` 零磁盘写入。
  - 实际：`docB.ad` 磁盘文件被写入 `---\ntags:\n  - clean-tag\n---`。
- **相关路径与最小修复验证**：
  - 路径：`scripts/ai-copilot-client.ts`（`applySuggestedTags`）、`tests/default-editor/065/v02-ai-copilot-diff-apply-vue.test.mjs`。
  - 修复方向：在 `applySuggestedTags()` 入口优先校验 `if (!this.binding?.doc_path || doc.path !== this.binding.doc_path)` 与 `if (doc.ro !== '')`，不匹配或只读时设置 `this.tagsGuardMsg`（提示标签建议归属原文档，请切回原文档或重新生成）并返回 `false`（零写盘）；在 `065-v02` 增补「生成推荐标签 → 切至另一干净文档 → 点击追加标签被拦截且对方磁盘零写入」断言。

## 6. 视觉审查（对照 `065-local-ai-knowledge-copilot.jpg`）与非阻断观察

逐张通过 `read_file` 审阅 `/home/zpm/autostack/plan-artifacts/plan-065/v01-ai-copilot-diff-{dark,light}.png`：
- **整体视觉合格**：明暗双主题右栏第五页签 `AI`（`.jade-right-tab-ai`）与左侧 Ribbon 星火图标（`.jade-ribbon-ai`）定位清晰、对比度高；顶部绿色 `AutoAI 已连接 · auto-local-qwe...` 胶囊优雅省略无溢出，与右侧 `刷新` 按钮间距舒适；`当前文档` / `+1跳邻域` 切换条、`2 篇 · 179 字符` 预算标注、`[1]`/`[2]` 来源芯片、2×2 快捷动作钮、回答卡、行级 Diff 审查卡（红删绿增 + `基准 rev 0` + `+2 -3`）、三项落地按钮及底部提问输入区布局紧凑工整、无裁切溢出，高度贴合 `065-local-ai-knowledge-copilot.jpg` 设计语言。

**非阻断观察（可选顺带打磨，不单独阻断合入）**：
1. `src/back/ai_copilot.at:1325` 对 `polish` 响应执行 `.trim()` 剥离了文末换行，导致 Diff 卡底部多出一条红删空行 `-`（暗/亮截图均可见）；若原文本以 `\n`/`\r\n` 结尾则对齐保留尾换行可消除多余 diff 噪音。
2. `scripts/ai-copilot-client.ts:1192` 在 `doc.path !== prop.doc_path` 且两页同为 `rev 0` 时虽然正确拦截了覆写，但提示文案显示 `当前 rev 0 ≠ 基准 rev 0`；区分「当前文档已切换」与「修订号已漂移」两类提示会更准确。
3. `scripts/ai-copilot-client.ts:264-274` 中 `renderAnswerHtml` 在插入 `<button title="跳转至 ...">` 之后执行 `**...**` 粗体替换；若文档标题含 `**foo**` 会被替换进 `title` 属性（因已先 `escapeHtml`，无 XSS 风险）；将粗体替换提前至引用徽章替换之前即可避免。

## 7. 规范增量与后续动作

- **规范增量**：`SD-01`（`docs/specs/editor-host-capabilities.md` §1.20）与 `SD-02`（`docs/specs/editor-safety.md` §13）内容完整，无 legacy `specs.json` 改动；待 `work` 闭环 `F-01`..`F-03` 后进入第二轮复审并冻结。
- **下一步动作**：计划状态回退为 `executing`，重新打开受影响任务 `T-01`、`T-02`、`T-03`，交 `work` 在 `/home/zpm/autostack/.wt/jade-065/auto-jade`（`plan-065-dev`）定向修复 `F-01`、`F-02`、`F-03` 并补齐回归测试后提交二次终审。
