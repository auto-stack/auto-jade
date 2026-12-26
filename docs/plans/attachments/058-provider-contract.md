# PLAN-058 T-01：AutoJade 知识库来源提供方接口、授权与实测

2026-12-25。对端为 [AutoLookup PLAN-002](../../../../auto-lookup/docs/plans/002-autojade-knowledge-lookup.md)
与其 [T-01 契约](../../../../auto-lookup/docs/plans/evidence/002/contract.md)。本文件记录
AutoJade 选定的传输、可撤回的测试授权、正反例和尚未具备的宿主能力；对端文件仍是字段和错误名的
上游约定。

## 1. 基线、范围和结论

| 项 | 实际值 |
|---|---|
| 仓库 | `D:/autostack/auto-jade`, `main`, 起始 `f4bfc50`；未改兄弟仓 |
| 用户未归属改动 | `docs/releases/v0.1.0-rc/promo-dark/` 保留未触碰 |
| 样本 | `docs/releases/v0.1.0-rc/sample-workspace/wiki/`，Git 树 `ab1efa32300269d9191733037fd073dd867bd1c2`，14 个 `.ad` |
| 后端 | `src/back/api.at` 新类型与四个端点 + `src/back/knowledge.at` 实现；由当前 `auto-ui-tool gen-vue` 生成 Rust `auto-jade-a1a50636-back` |
| 工具 | Node 25.2.1，pnpm 11.6.0；`auto` 0.1.0+v0.6-pre-1277-legacy-retire-87-gab21959-dirty（`auto-man/target/debug/deps/auto.exe`），auto-ui-tool 为本机 2026-12-24 构件 |

**T-01 结论：接口、授权读取、正文匹配和错误分类可以在真实 Rust 后端闭环；可见定位尚缺两轨都可调用的
控件供给，文档实例身份也缺可区分同内容同元数据重建的原语。** 因此 AC-01/AC-02 的提供方半边有实测，
AC-03 仅在可观察元数据改变时成立，AC-04 未实现、不得报成功，AC-05 只完成 HTTP 契约半边。详见 §6–7。

## 2. 通道和启动配置

选定的本地传输是 **loopback HTTP JSON**，前缀 `/api/knowledge-provider/1/`。已验证的实际入口为
`auto-ui-tool serve-back src/back/api.at <port>` 所启动的生成 Rust 后端（Vue 轨后端与 `serve-back` 同源）；
AV 是否具有同一入站口未实测，见 G3。提供方不开放普通编辑器接口，不读取请求中的路径、用户或应用。

可信配置全部来自服务进程环境，不进入响应：

| 变量 | 用途 |
|---|---|
| `AUTO_JADE_KNOWLEDGE_POLICY` | **必填**（未设即无授权）。策略 JSON 的绝对路径；每次调用重读，不缓存授权 |
| `AUTO_JADE_KNOWLEDGE_BOOT` | 可选启动随机串；缺省取 `util.local_stamp()` + `AUTO_HTTP_PORT`。只用于不可重放的代次/实例命名，不含凭据 |
| `AUTO_JADE_WORKSPACE` | 原有编辑器工作区根；提供方不把库绑定回退到它 |

测试授权由策略文件显式持有，撤回只需写回新策略文件，无需重启；生产未配置或不可读时拒绝。策略格式
（`operations` 逐操作检查，`source` 必须为 `autojade`）：

```json
{
  "libraries": [
    {"id": "lib-A", "root": "<绝对路径>/A"},
    {"id": "lib-B", "root": "<绝对路径>/B"}
  ],
  "grants": [
    {
      "cred": "<调用方持有、仅来源和 AutoLookup 服务可见的随机串>",
      "principal": "alice",
      "application": "app-a",
      "operations": ["knowledge_capabilities", "knowledge_lookup", "knowledge_reveal"],
      "source": "autojade",
      "library": "lib-A",
      "documents": ["wiki/子目录/嵌套页.ad"]
    }
  ]
}
```

- `cred` 只命中一个策略项，决定唯一 `principal`、`application`、库和文档集合。请求里的同名/额外字段被忽略。
- `documents` 是库根下的正向相对路径。非法形状（绝对路径、`..`、反斜杠、冒号、点前缀段、非 `.ad`）被丢弃；
  回收站、隐藏目录、草稿不属于授权交集。库根只来自可信策略。
- 空 `documents`、空操作集、无效库、未知凭据或畸变来源均为空授权并默认拒绝；能力探测不枚举其他库或文件。
- 策略里除 `cred` 之外的字段不写入日志。探针确认后端日志没有测试凭据、查询文本、定位值、隔离根或策略路径。

## 3. 接口

四个端点均为 `POST`、JSON 对象输入/输出，响应字段 snake_case。返回类型在 `api.at` 中显式声明；请求参数
用 `any` 接收，避免生成器把嵌套 `reference` 截成字符串。`health` 不带凭据。

### 3.1 健康

`POST /api/knowledge-provider/1/health`，请求 `{}`：

```json
{"status":"ok","interface":"quick-lookup.knowledge-provider/1"}
```

实测 HTTP 200 且只有这两个字段。适配器先验证它，再发送来源端凭据。

### 3.2 能力探测

请求：

```json
{"cred":"<cred>","version":"quick-lookup.knowledge/1"}
```

成功：

```json
{
  "version": "quick-lookup.knowledge/1",
  "status": "ok",
  "grant_epoch": "<opaque grant epoch>",
  "source_ids": ["autojade"]
}
```

错误返回同形，`status` 为 `version_mismatch` 或 `unauthorized`，`grant_epoch` 为空串，`source_ids` 为 `[]`。
成功响应无库、文档、数量、路径或诊断字段。没有 `ok` 字段（AutoLookup 的提供方解析器不要求它）。

### 3.3 查询

请求（AutoLookup 适配层先去过外部空白；提供方再次 trim 是幂等的）：

```json
{"cred":"<cred>","version":"quick-lookup.knowledge/1","request_id":"r-101","source":"autojade","text":"深度导航"}
```

固定的《嵌套页》命中实际响应形状（不透明值每次启动/策略代次变化，不能钉死）：

```json
{
  "version": "quick-lookup.knowledge/1",
  "request_id": "r-101",
  "status": "ok",
  "source": "autojade",
  "grant_epoch": "<opaque>",
  "truncated": false,
  "items": [{
    "item_id": "jade.item1:0:<query tag>:77:89",
    "title": "嵌套页",
    "snippet": "目录/` 下，用于验证目录结构与深度导航。\n\n返回 [[欢迎]]。\n",
    "source": {
      "source_id": "autojade",
      "resource_id": "<opaque document instance>",
      "resource_version": "<sha256>:<byte length>",
      "locator": "jade.loc1|<query tag>|<item id>|77|89|<integrity tag>"
    }
  }]
}
```

- 门序：版本 → 凭据/来源/操作/库/文档（实时策略）→ `request_id` 非空且无 NUL → `source` 仅 `autojade` →
  `text` 无 NUL、去外层空白后非空、UTF-8 字节数 ≤512。后置任一项不符都为空 `items`、`truncated:false`。
- 实际错误名：`version_mismatch`、`unauthorized`、`invalid_input`、`not_found`；实现在返回正文前和结果生成后
  两次读策略并核算代次，变化则拒绝。`timeout` 属于传输超时，由 AutoLookup 适配器产生，提供方当前没有长耗时路径。
- **只**遍历该凭据授权的已排序文档；不调用 `search_wiki`/`search_json`。对每页最多一次首命中，绝对字节位置
  以完整文件为坐标系。

### 3.4 回访

请求与 AutoLookup `autojade.at` 相符（`reference` 为嵌套对象）：

```json
{
  "cred": "<cred>",
  "version": "quick-lookup.knowledge/1",
  "request_id": "r-102",
  "grant_epoch": "<opaque from the item response>",
  "source": "autojade",
  "reference": {
    "item_id": "<same item_id>",
    "source": {
      "source_id": "autojade",
      "resource_id": "<same resource_id>",
      "resource_version": "<same revision>",
      "locator": "<same locator>"
    }
  }
}
```

服务先做凭据/操作/库/原主体与应用/当前代次检查，再从**当前获准文档集合**逐一比对重算的
`resource_id/resource_version`，并核验定位中的范围、查询标签、条目号、完整性标签及该范围的真实切片。
当前已实测的失败分类：

| 输入 | 状态 |
|---|---|
| 未知凭据或当前缺少 `knowledge_reveal` | `unauthorized`（不打开文档） |
| 空条目、缺字段、错误引用 `source_id`、错顶层来源 | `invalid_input` |
| 错版本 | `version_mismatch` |
| 改范围/改条目/改实例或修订/删文件/改稿/重建后旧引用/代次不等/重授后旧引用/别的主体或应用使用该引用 | `stale_reference`，`receipt.visible:false` |
| 其他已获准且当前仍有效的引用，但本窗口尚无可信可见回执 | `source_unavailable`（故意失败关闭） |

**目前任何真实调用都不会返回 `status:"ok"` 或 `visible:true`**：T-04 的窗口显示桥尚未接通（G1），
所以代码末尾在全部校验通过后仍返回 `source_unavailable`。这避免把“后端核验过定位”冒充“原文已显示”。

## 4. 正文、范围与片段（与 058 §6 / 002 §5 一致）

- 正文抽取识别前置 BOM，随后只有在 `---\n`/`---\r\n` 闭合区间之后的正文才参与匹配；未闭合的头部按无正文处理。
  绝对范围仍从完整文件字节 0 起算，所以 BOM、YAML、CRLF 的宽度自然包含在内。
- 区分大小写，不做 Unicode 折叠、词干、标题、别名、路径或 YAML 命中。只取每页首个正文命中。
- 顺序是获准文档相对路径的 Rust `String` 序（UTF-8 字节 lexical；非 BMP 与私用区次序已单测，不能用 JS
  UTF-16 默认排序代替）。最多 10 项；只有当前授权集合内还有第 11 个命中时 `truncated:true`。未授权文档
  不参与顺序、计数、截断或命中。
- `snippet` 是命中前最多 16 个 Unicode 标量 + 完整查询 + 命中后最多 16 个 Unicode 标量，不加省略号；
  换行保留。超过 512 字节的输入先被拒绝。最坏 512+128=640 UTF-8 字节；短查询片段远小于上限。
- `[start,end)` 是完整文件 UTF-8 字节半开区间，边界来自标量索引构造的字节位置。范围的两端独立用
  `Buffer.indexOf` 和 `Buffer.subarray` 核对，且切片字节等于查询原文。

固定样本在本轮真实后端上的实测（独立以 `docs/releases/.../sample-workspace` 原字节切片）：

| 查询 | 标题 | `[start,end)` | 片段依据 |
|---|---|---|---|
| `深度导航` | `嵌套页` | `[77,89)` | 见代码块 S1 |
| `产品手册即示例库` | `欢迎` | `[155,179)` | 见代码块 S2 |
| `保存` | `欢迎` | `[363,369)` | 见代码块 S3 |

S1（原样切片，含实际换行）：

```text
目录/` 下，用于验证目录结构与深度导航。

返回 [[欢迎]]。
```

S2（原样切片，含实际换行）：

```text
码试用样例工作区的首页——一套「产品手册即示例库」：
手册的每一页同时就是一个功
```

S3（原样切片，含实际换行；␠ 只标出末尾的 U+0020，不属于片段）：

```text
始]] 出发，三分钟跑通「输入—保存—重开」。
- 想认识界面：读␠
```

实现以读取文本、文件 SHA-256、大小和元数据的一致性双读生成引用；测试覆盖 BOM+CRLF+非 BMP、仅 BOM、
空页、不可解码、元数据/标题/路径独有词、同名异壳、11 个获准命中、UTF-8 字节序和重复查询稳定性。

## 5. 授权代次与不透明引用

- 每次来源调用都重读策略文件；`grant_epoch = kpe1:<boot tag>:<monotonic seq>:<sha256 文件摘要前 16 hex>`。
  策略内容每次变化（含只删一个操作、缩文档集、改主体、换库、删后恢复原文件）使 `seq` 单调增加；同一进程里
  恢复字节相同的旧策略**不会**回到旧代次。进程重启带新 boot tag，旧引用也不匹配。
- `resource_id` 由原主体/应用/库的标签、已排序文档索引、内容 SHA-256、字节大小、`fs.mtime` 以及
  服务内单调分配的不透明实例号组成（实例号按相同持有者/库/索引/相对路径/字节/时间键复用）。不是仅用
  路径、标题、时间或摘要之一。
- `resource_version` = `jade.rev1:<sha256>:<byte length>`；`item_id` 绑定文档索引、查询标签与范围；
  `locator` 绑定范围、条目号、查询标签、上述实例/修订和一个带代次与主体/应用标签的完整性校验值。
  客户端只可原样回传；改范围、改条目、改版本、换主体或代次都拒绝。

## 6. 测试清单和实际结果

定向入口：`node scripts/editor-check.mjs --plan 058 --list`，无头 `node scripts/editor-check.mjs --plan 058`。
本案用例在根目录下运行，直接启动已准备好的生成 Rust 后端，不编译、不调用全量 gate、不使用外部网络。
每案隔离复制完整 A/B 样本、独立随机端口、独立策略和 `.runtime` 工作区。

2026-12-25 实际运行（提交前）：

| 用例 | 范围/断言 | 实际耗时（含准备、清理） | 结果 |
|---|---|---:|---|
| `058-v01-auth` | V-01 授权/身份/操作/库与文档交集、同形拒绝、未授权前缀不占名额、epoch 变化 | 874 ms | 66/66 |
| `058-v02-content` | V-02 固定三查、首命中、坐标/片段、BOM/CRLF/非 BMP、元数据排除、排序与截断 | 1099 ms | 61/61 |
| `058-v03-limits-compat` | V-03 512/513 ASCII 与非 BMP、trim/NUL/版本/来源、旧搜索与读取形状、零写入、日志脱敏 | 898 ms | 33/33 |
| `058-v04-invalidation` | V-04 的提供方半边：篡改、改稿、删除、变 mtime 重建、缩授权、重授、旧代次/主体 | 899 ms | 51/51 |

以上四案 4/4 通过；全部 `wallMs` 小于 10 s。准备阶段的 `gen-vue`、Rust 调试生成与后端构建是单独的
准备步骤（不计入案内时间；本轮冷构建超过旧 `serve-back` 30 s 等待上限，使用具名长等待后成功）。
**未执行/未通过的验收项**：

- V-01 的“真实文件读取集合”由实现代码审查（只遍历策略授权的 `g.docs`、无全库查询调用）和响应
  同形性佐证，没有 OS 层读审计仪器；未声称做了内核级读取监视。
- V-03 的传输超时只在 AutoLookup 适配器契约里有，未在本仓制造慢请求；`--desktop-only` 当前无桌面案。
- V-04 的静置撤权时限、窗口内废弃迟到动作、复核中断、两轨控件失败均未执行。
- V-05/V-06/V-07 的真实窗口定位、无副作用和独立双轨交接未执行；不能由上述后端案替代。

## 7. 缺口、责任方与解除条件

### G1 — 两轨可用的精确可见定位能力（阻断 AC-04/T-04）

**责任方：AutoUI（窗口/编辑器控件），消费方 AutoJade T-04 与 AutoLookup 002 T-03。**

当前 AutoJade 源码可调用的 `code_editor_*` 原语只有文本、行列读回、整体 `select_all`、光标设置、查找
跳转等；`code_editor_set_cursor` 明确会清空选择、不滚动，`set_range_highlight` 是原生 core 内部方法而非
两轨可用 façade。本轮用当前 Windows 自动选择 ACE Vue 车道重新生成后还观察到：`gen-vue` 的 ACE bundle
渲染 `code_editor` 需要 `__a2xEditorHost`，而生成的 `main.ts` 默认不导入 `editorBridge.ts`；把该模块接入
前 `code_editor` 挂载抛错，接入后 Vue `pnpm build` 才能通过。上述只是构建核对，不是真实定位回执。

**解除条件**：提供一条仅定位的、不可写的宿主动作，输入 `(editor key, UTF-16 字符范围或等价已核验的
文档内范围, expected revision/instance)`，在原生与 Vue 控件都滚动到实际视口、选中或高亮范围，并能在宿主
提交后读回 `visible`、实际范围与所属标签实例；打开页、命令已提交、旧控件回调不算。还应在编辑、切窗、
关闭、权限代次变化时立即使旧动作失效。获得该原语和实测证据前，AutoJade 保留“验证后返回
source_unavailable”的失败关闭，不签收 AC-04。

### G2 — 可区分同内容/同元数据重建的文档实例身份（阻断严格 AC-03/T-04）

**责任方：AutoLang/AutoUI 文件原语供给 + AutoJade T-03/T-04。**

当前生成后端可用的文件元数据只有内容读取、大小、秒粒度 `fs.mtime` 和 SHA-256。本轮尝试的文件标识
辅助未能由本目标的真实后端编译（`use.rust` 的 `std` 在此生成路径不可解析），因此没有引入上游改动。
已单独复现缺口：

```
node tests/default-editor/058/probe-identity-gap.mjs
original resource_id jade.res1:0:<same numeric tag>:119960-0
rebuilt resource_id   jade.res1:0:<same numeric tag>:119960-0
both resource_id and locator equal → true
```

复现做法：取到引用后删除同路径文件，立即以相同字节重建，并用 `fs.utimesSync` 保持原 `mtime`；刷新查询
得到完全相同的 `resource_id` 和 `locator`。所以同一秒/同元数据的重建可能被误认为旧实例，严格 AC-03
未满足。**解除条件**：文件供给暴露稳定的文件实例身份（Windows 卷序列+文件索引/创建时间或等价物，
删除重建必变且改名/替换可辨），或来源端提供能够原子签发、随文档生命周期维护的实例票据；
AutoJade T-03 将该身份纳入引用并在回访再核验。当前实现只能识别内容、大小或 mtime 改变的重建，
不把 `mtime`、路径、内容摘要单独当身份。

### G3 — 两轨的来源通道

**责任方：AutoJade T-01/T-04（AV 入口另需 AutoUI/启动层）。**

Vue/独立后端可经 `auto-ui-tool serve-back` 访问上述 HTTP 面。AV 的 `auto run -r av` 进程内调用与是否
具备公开 HTTP 口尚未实测；按 058 §3 不假定存在，也不把 in-process mock 当跨进程证据。解除条件是在
AV 实际入口复用同一 Rust 路由或给出等价本地 IPC 适配（保持字段和错误分类），并由最小客户端完成
能力、查询、回访。另：对这些提供方端点直接发缺失 JSON 字段会先被生成的 `Json` 提取器变为 HTTP 400；
AutoLookup 适配层发出的 `cred/version/request_id/source/text/reference` 均已齐全，非法输入在 AutoLookup
公开入口先行变 `invalid_input`。若要把该 400 也改成提供方 `invalid_input`，需要生成器支持可选字段。

### G4 — 真实窗口/撤权验收

**责任方：AutoJade T-04/T-05（依赖 G1/G2/G3）与 AutoLookup T-03。**

尚无真实可见源码视图回执，故无法验证静置撤权 ≤1500 ms、请求在途/回执前复核、迟到动作丢弃、脏稿不覆盖、
当前选择不被打扰、无自动保存/最近记录/提及写入，亦不能宣称 AutoLookup 主窗的无界面和双轨结果一致。
对端 T-03 的 live 模式及面板 T-04/T-05 应继续以 `source_unavailable`/未交付处理。

## 8. 重放与交接

- 准备已生成的 Rust 后端（不计入 10 s 案内）：先 `AUTO_UI_ACE_VUE=1 auto-ui-tool gen-vue .`；首次/源变更后
  用 `tests/default-editor/058/tools/prepare-backend.mjs` 启动一次 `serve-back` 并把冷构建等待上限放在准备期。
- 清单：`node scripts/editor-check.mjs --plan 058 --list`。
- 无头：`node scripts/editor-check.mjs --plan 058`（当前 4 案；`--desktop-only` 在 T-04 完成前无可用案）。
- 独立契约重放字段见 AutoLookup `docs/plans/evidence/002/contract.md` §2；本仓探针使用相同字段：
  `POST /api/knowledge-provider/1/health`、`/capabilities`、`/lookup`、`/reveal`，并由
  `tests/default-editor/058/lib/service.mjs` 统一构造合法 JSON。
- 固定版本交接：`api.at` 中的 9 个 `Kp*` 类型和 4 个 `#[api]` 入口是此版本的契约；非公开实现名
  （`kp_grant`、`kp_doc`、`kp_locator`、`kp_hash`、`kp_epoch_now`）不属于 AutoLookup 的调用面。
  当前只能签收“接口/查询/失效分类提供方半边”，不能签收“可见原文已回到”或端到端 live；等待 G1/G2/G3。
