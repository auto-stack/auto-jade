# PLAN-072 独立终审（T-04 · Final Review）

- plan_id: PLAN-072 · plan_revision: 1 · feature_name: AutoMigrate 本地知识资产迁移、离线静态 HTML 知识站导出与孤儿附件安全清理
- review_scope: **final**
- verdict: **`pass`**（Round 1 独立终审一次通过，受审实现提交 **`c3dc8b5`**。全量后端/前端代码逐行安全与数据安全审计通过；独立复跑 `--plan 072` 连续 2 轮 **2/2 全绿（0 抖动，全案 `wallMs <= 10000 ms`）**，`--plan 071` **2/2 PASS**、`--plan 070` **2/2 PASS** 零回归；71 项独立对抗探针（含实时 Playwright 加载导出静态站 `file://index.html` 验证零 XSS 执行 + 离线全文检索/导航/反链/明暗切换）**71/71 PASS**；明暗双主题截图目视高保真通过；SD-01 与 SD-02 规范增量冻结一致；上游 5 仓、`vendor/themes` 与 legacy `specs.json` 100% 干净零改动，`src/front/app.at` = `9577` 行 `< 9700`，**0 条阻断发现**，可移交 T-05 归档合入。）
- 审阅日期：2026-12-26
- reviewed_commit：
  - `auto-jade`：**`c3dc8b5986ff0c22ce6bc07ea5e8002502fcc033`**（分支 `plan-072-dev`，基点 `ff4e830`）
  - `auto-ui`：**`3e8727dcc0e20b16b98775a77be03c41cca4b77f`**（干净零改动）
  - `auto-down`：**`ec81459e1beb996235032d3f077124276cb858ab`**（干净零改动）
  - `auto-lang`：**`00e21193482045e5bf6d2cc5a05b8edc4b74fb33`**（干净零改动）
  - `auto-web`：**`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`**（干净零改动）
  - `auto-parser`：**`1f0973b43a43837f3229ef71b751ac5a1a14ff1c`**（干净零改动）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与 work 会话分离），严格遵守 review 阶段不修改任何实现或测试代码、不执行合入纪律；仅提交本审阅报告与计划文档状态/§6 回执（documentation-only 提交，保持 `reviewed_commit = c3dc8b5` 不变）。
- 亲测与实勘范围：
  - **全量 diff（`ff4e830..c3dc8b5`，19 文件 `+5249/-7`）逐文件审计**：完整审读 `src/back/migrate.at`（2653 行）、`src/back/api.at` diff、`scripts/automigrate-client.ts`（1547 行）、`gen/front/vue/src/automigrate.ts`（`cmp -s` 逐字节一致）、`src/front/migrate_panel.at`、`src/front/{editor_store,pkm_util,app}.at` diff（`app.at` = `9577` 行 `< 9700`）、`scripts/regen-vue.mjs` diff、SD-01（`docs/specs/editor-host-capabilities.md` §1.27）、SD-02（`docs/specs/editor-safety.md` §18）及 `tests/default-editor/072/`。核实 `.wt/jade-072/` 内 5 个上游仓、`vendor/themes` 与 legacy `specs.json` 100% 干净零改动。
  - **定向套件与相邻回归独立复跑**（`PATH="/usr/lib/chatgpt/resources:$PATH"` Node v24，`AUTO_JADE_072_PORT=9727 AUTO_JADE_072_FRONT_PORT=7281`）：
    - `--plan 072` 连续 2 轮实测：**2/2 全绿（0 抖动）**（`072-v01` 57/57 `231 ms / 237 ms`；`072-v02` 31/31 `4568 ms / 4468 ms`，全案 `<= 10000 ms`）。
    - `--plan 071` 回归：**2/2 PASS**（`071-v01` 56/56 `538 ms`；`071-v02` 30/30 `4602 ms`）。
    - `--plan 070` 回归：**2/2 PASS**（`070-v01` 48/48 `5 ms`；`070-v02` 45/45 `6034 ms`）。
  - **独立对抗探针**：运行 71 项后端边界、批量冲突、语法保护、静态站实时无头 Chromium（`file://`）防 XSS 与交互功能、孤儿附件二进制完整性对抗探针，**71/71 PASS**。
  - **视觉截图目视核验**：通过 `read_file` 逐张核验 `/home/zpm/autostack/plan-artifacts/plan-072/v01-automigrate-{dark,light}.png`，对照设计图 `docs/plans/attachments/designs/072-automigrate-import-static-site-assets.jpg`。
- 未运行范围（如实保留）：
  - 原生 AV 桌面窗口（Iced）的 AutoMigrate 弹层以及离线静态站嵌套图片附件自动拷贝不在本轮范围内，已在 SD-01 已知未覆盖限制中如实声明。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-072/`；审阅前全部 6 仓 `git status --short` 干净。

| 仓 | 分支 | 基点 | 受审 HEAD (`reviewed_commit`) | 改动范围核查 |
| --- | --- | --- | --- | --- |
| `auto-jade` | `plan-072-dev` | `ff4e830` | **`c3dc8b5986ff0c22ce6bc07ea5e8002502fcc033`** | 19 文件 `+5249/-7`；`src/front/app.at` = `9577` 行（`< 9700`）；`gen/front/vue/src/automigrate.ts` 与 `scripts/automigrate-client.ts` 逐字节一致；**零改 `vendor/themes`、零写 legacy `specs.json`** |
| `auto-ui` | detached `HEAD` | `3e8727dc` | **`3e8727dcc0e20b16b98775a77be03c41cca4b77f`** | 只读零改动 |
| `auto-down` | detached `HEAD` | `ec81459e` | **`ec81459e1beb996235032d3f077124276cb858ab`** | 只读零改动 |
| `auto-lang` | detached `HEAD` | `00e21193` | **`00e21193482045e5bf6d2cc5a05b8edc4b74fb33`** | 只读零改动 |
| `auto-web` | detached `HEAD` | `f5ea2536` | **`f5ea2536d59ec9147fb449eab28cabcbab81c5ae`** | 只读零改动 |
| `auto-parser` | detached `HEAD` | `1f0973b4` | **`1f0973b43a43837f3229ef71b751ac5a1a14ff1c`** | 只读零改动 |

- 前置依赖：`depends_on: [PLAN-071]` 已在基线内，`--plan 071` 与 `--plan 070` 独立复跑均 2/2 PASS 零回归。
- 语义基线：PLAN-072 r1（`docs/plans/072-automigrate-import-static-site-assets.md`）§0/§2/§3 核心规格与 SD-01/SD-02、§4 测试设计、§5 执行步骤。

## 3. 验收 → 证据映射

| 验收项 | 状态 | 实测与核查摘要 |
| --- | --- | --- |
| **AC-01 / V-01（T-01）** `migrate_preview` / `migrate_import` 边界守卫、Notion UUID 剥离、相对链接转 `[[双链]]` 与排他零覆写 | **PASS** | `src/back/migrate.at` 严格校验 `source_dir`（拒绝工作区自身/子目录/祖先目录、软链、相对路径、`..` 与 `/`）与 `target_subdir`（拒绝 `.auto-jade`/`.trash`/`.hidden` 点目录、`..`、首尾 `/` 与工作区内软链子目录）；扫描自动跳过软链文件/软链子目录与非 UTF-8 文件；`mg_strip_notion_id_seg` 精确仅剥离末尾 ` <32 hex>`（不误伤 31 位、33 位、非 Hex 或普通空格名）；批次内重名冲突第 1 份排他新建、第 2 份标 `conflict` 零覆写；相对 `.md`/`.ad` 链接转换经完整 UTF-8 百分号解码并严格跳过 YAML Frontmatter、```` ``` ````/`~~~`/4-backtick 代码围栏、单/双行内反引号与 `http(s)://` 外链；落盘全走 PLAN-044 `write_source_versioned_impl(..., "create")`，既有工作区文件 100% 字节恒等零覆写。`072-v01` 两轮 57/57 PASS + 对抗探针组 A/B 全部 PASS。 |
| **AC-01 / V-01（T-01）** `export_static_site` 输出隔离、源库零写盘与离线静态 HTML 防 XSS | **PASS** | `mg_validate_out_dir` 严格拒绝工作区自身/子目录/祖先目录、`/`、相对路径、`..`、软链输出目录、含软链父目录及悬空软链；源工作区全程严格零磁盘写入；所有站点标题、文件名、YAML 标题、正文与反链均经 `mg_html_esc` 转义，Markdown 链接阻断 `javascript:`/`data:`/`vbscript:` 危险协议，内嵌 `<script>` 的搜索索引经 `mg_script_json_safe` 转义 `<`/`>`/`&` 为 `\u003c`/`\u003e`/`\u0026`。实时 Playwright 直接打开 `file://<out_dir>/index.html` 与 `pages/p-*.html` 验证零 XSS 脚本执行、零 JS 报错，且离线搜索过滤、主题切换、双链跳转与反链回跳均实测可用。 |
| **AC-01 / V-01（T-01）** `orphan_assets` 纯只读巡检与 `orphan_assets_trash` 可逆归档 | **PASS** | 仅扫描 `assets/` 内规范非软链常规文件（自动忽略软链 `assets/` 目录与软链文件）；交叉比对 Markdown `![alt](assets/...)`、相对 `../assets/...`、UTF-8 百分号编码与 `%20`、HTML `<img src="...">` 及 `![[...]]` 嵌入，已引用附件零误报；`orphan_assets_trash` 拒绝非 `assets/` 文档路径、路径穿越、`.auto-jade/` 路径、软链与不存在路径，对真实二进制 PNG 与中文空格附件执行 `O_EXCL` 排他归档 + 大小与 SHA-256 读回核验后移入 `.auto-jade/trash/assets/`，逐字节恒等。 |
| **AC-02 / V-02（T-02）** AutoMigrate 三标签工作台 UI、浮层互斥、XSS 防护与 `Escape` 焦点归还 | **PASS** | `src/front/migrate_panel.at` + `scripts/automigrate-client.ts` + `src/front/{app,editor_store,pkm_util}.at` 支持文件菜单「迁移、导出与清理…」、左侧 Ribbon `.jade-ribbon-migrate` 与 `Ctrl+Shift+P` 唤起；与全部既有浮层（Graph/Base/Canvas/Health/Calendar/Hybrid/Pub/Tpl/Tasks/Slides/Mindmap/Pulse）实现完整双向互斥；全部前端渲染路径/错误/回执均经 `escapeHtml` 转义；单调序号防并发乱序回写；`Escape` 守卫外部可编辑输入并精准归还焦点至 `.cm-content`；导入成功后自动刷新工作区文件树、双链与名称索引并支持点击回执胶囊开档。`072-v02` 两轮 31/31 PASS。 |
| **T-03 测试稳定性、零回归、体量红线与视觉验收** | **PASS** | `--plan 072` 连续 2 轮 2/2 PASS（`wallMs <= 4568 ms`）；`--plan 071` 2/2 PASS，`--plan 070` 2/2 PASS；`src/front/app.at` = `9577` 行（`< 9700`）；`gen/front/vue/src/automigrate.ts` 与 `scripts/automigrate-client.ts` 逐字节一致；暗/亮双主题截图高保真通过（详见 §5）。 |
| **SD-01 / SD-02 规范增量** | **冻结一致** | `docs/specs/editor-host-capabilities.md` §1.27 与 `docs/specs/editor-safety.md` §18 准确记录 5 个端点、前端三标签契约、导入自循环/零覆写、静态站隔离/防 XSS、孤儿附件先验后删可逆归档不变式及已知未覆盖限制；legacy `specs.json` 零写入。 |

## 4. 实测记录

### 4.1 定向计划与相邻回归（独立复跑 @ `c3dc8b5`）

命令前缀：`export PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_EXE=/home/zpm/autostack/auto-man/target/debug/auto CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-072/target`

| 套件 / 用例 | 轮次 | 断言（实测 / 下限） | wallMs | ≤ 10000 ms | 结果 |
| --- | --- | --- | --- | --- | --- |
| `072-v01-migrate-export-assets-backend` | Run 1/2 | 57/57（≥46） | `231 ms` | 是 | **PASS** |
| `072-v02-automigrate-hub-vue` | Run 1/2 | 31/31（≥30） | `4568 ms` | 是 | **PASS** |
| `072-v01-migrate-export-assets-backend` | Run 2/2 | 57/57（≥46） | `237 ms` | 是 | **PASS** |
| `072-v02-automigrate-hub-vue` | Run 2/2 | 31/31（≥30） | `4468 ms` | 是 | **PASS** |
| `071-v01-pulse-backend-analytics` | 回归 | 56/56（≥42） | `538 ms` | 是 | **PASS** |
| `071-v02-autopulse-dashboard-vue` | 回归 | 30/30（≥28） | `4602 ms` | 是 | **PASS** |
| `070-v01-slides-mindmap-parser-unit` | 回归 | 48/48（≥40） | `5 ms` | 是 | **PASS** |
| `070-v02-slides-and-mindmap-vue` | 回归 | 45/45（≥36） | `6034 ms` | 是 | **PASS** |

### 4.2 独立对抗探针（@ `c3dc8b5`，总计 71/71 PASS）

| 组别 | 探针覆盖场景 | 结果 | 摘要 |
| --- | --- | --- | --- |
| **A（导入路径与子目录红线）** | `source_dir` = 工作区根 / 工作区子目录 / 工作区祖先 / 软链目录 / 软链父目录 / 相对路径 / `..` 穿越 / `/`；`target_subdir` = `.auto-jade` / `.trash` / `.hidden` / `a/.hidden/b` / `../escape` / `/abs` / `a/` | **PASS (15/15)** | 全部拒绝返回 `ok=false` 与明确中文错误原因 |
| **B（UUID 精确度、批量冲突、软链/非 UTF-8 过滤与围栏保护）** | 小写/大写 32-hex 剥离、31-hex/33-hex/非-hex/常规空格名保留；双 Notion 文件归一同名批次冲突；已有文件零覆写；工作区内软链子目录 `ws/symtarget` 拒写；源目录内软链文件、软链子目录与非 UTF-8 二进制 `.md` 跳过；YAML FM、`http(s)://`、单/双行内反引号、3-backtick/`~~~`/4-backtick 嵌套围栏保护；UTF-8 百分号中文 + 锚点 + 别名双链转换 | **PASS (24/24)** | 精确识别 10 篇合法文档；批次重名第 1 份导入第 2 份标 `conflict` 零覆写；工作区既有文档 SHA-256 恒等；软链子目录零穿透写入；所有非正文链接原样保留 |
| **C（静态站输出隔离与实时 Playwright `file://` 防 XSS + 功能验证）** | `out_dir` = 工作区根 / 子目录 / 祖先 / `/` / 相对 / `..` / 软链 / 软链父子路径 / 悬空软链；在 `site_title`、文件名、YAML 标题、正文中注入 `</title><script>`、`<img onerror>`、`</script><script>`、`javascript:` 与 `data:` 负载；无头 Chromium 直接加载 `file://<out_dir>/index.html` 与 `pages/p-*.html` | **PASS (21/21)** | 全部非法 `out_dir` 拒绝；工作区严格零写盘；`index.html` 与恶意文档页均零 XSS 执行、零 `javascript:`/`data:` `href`、零 JS 报错；暗/亮主题切换、标题+摘要离线检索过滤、双链点击跳转与反链回跳全部实测通过 |
| **D（孤儿附件多格式引用、二进制归档与软链 `assets/` 守卫）** | 5 类引用（Markdown 常规、`../assets/` 相对、UTF-8+%20 编码、HTML `<img src>`、`![[embed]]`）+ 软链文件 + 真实二进制 PNG + 中文空格 PNG + 0 字节文件；非法 `paths_json`（文档路径、`../` 穿越、`.auto-jade/`、软链、缺失路径）；独立验证软链 `assets/` 目录 | **PASS (11/11)** | 5 个已引用附件 100% 保留零误报；软链 `assets/` 与软链文件全部排除；二进制 PNG 与中文空格 PNG 移入 `.auto-jade/trash/assets/` 且 SHA-256 逐字节一致；非法目标全部拒绝且原文件未受影响；0 字节文件 fail-safe 保留原件不丢失（见 N-01） |

## 5. 视觉验收（明暗双主题实机截图）

逐张目视核验 `/home/zpm/autostack/plan-artifacts/plan-072/v01-automigrate-dark.png` 与 `v01-automigrate-light.png`，对照设计稿 `docs/plans/attachments/designs/072-automigrate-import-static-site-assets.jpg`：
- **布局与层次还原度**：居中圆角模态工作台配合毛玻璃遮罩，顶栏展示靛蓝交换图标、`AutoMigrate` 标题、副标题与右侧 `ESC` 关闭胶囊；三标签分段切换栏（`Notion / Markdown 导入` 靛蓝渐变激活态、`离线静态 HTML 站导出`、`孤儿附件安全清理`）；参数卡片（源目录输入、目标子目录 `imported/notion`、`.ad`/`.md` 切换、UUID 剥离与相对链接转双链勾选、`生成迁移预览` 按钮）；预览清单以翠绿 `安全新建`、琥珀锁 `同名冲突 · 零覆写跳过`、青色 `N 处转 [[双链]]` 徽章清晰区分；底栏护盾安全提示与主按钮 `执行安全导入 (4 篇)` 与设计稿高度一致。
- **暗/亮双主题对比度与可读性**：暗色主题深色层次与高对比语义徽章清晰锐利；亮色主题纯白卡片、浅灰输入与高可读性深色文字零暗色串色残留；含 XSS 载荷文件名（`安全测试 <img src=x onerror=window.__xss072...`）以纯文本安全转义截断展示，无文字溢出、无元素遮挡。

## 6. 发现与注记

- **当前阻断发现：0 条（0 open blocking findings）。**

### 非阻断注记（Non-blocking）

- **N-01（0 字节孤儿附件归档的 fail-safe 边界）**：上游 `a2r-std::fs::write_b64_exclusive` 显式拒绝空载荷（返回 `invalid / empty payload`），因此在 `orphan_assets_trash_impl` 中对 0 字节孤儿文件会返回 `status: "error"` 并完整保留原文件不删除（零数据丢失）。常规非空图片/附件均经 SHA-256 核验正常归档；后续如确需支持归档 0 字节占位文件，可在 `src/back/migrate.at` 中对 `orig_size == 0` 复用 `too-large` 同款排他 `fs.rename` 分支。
- **N-02（已有 `out_dir` 内预置软链子路径加固建议）**：`mg_validate_out_dir` 已严格验证 `out_dir` 及其最深存在祖先为非软链且隔离于工作区外；若用户显式指向一个已存在的外部目录且该目录内部预先放置了指向他处的软链 `pages/` 或 `index.html`，当前未额外逐子项做 `canonical` 复核。属极端外部预置场景，后续可顺手补加 `pages` 目录规范路径核验。

## 7. 冻结文档增量与后续闭环门

- **已冻结 SD-01**：`docs/specs/editor-host-capabilities.md` §1.27 内容与实测实现完全一致，可随 T-05 一并合入主分支；legacy `specs.json` 零修改。
- **已冻结 SD-02**：`docs/specs/editor-safety.md` §18 内容与实测实现完全一致（合入时可将状态行由「待独立复审」同步为已复审/已交付）。
- **待移交 T-05（merge）**：fast-forward 合入 `plan-072-dev` 至主分支、核验落地代码与文档、按既定节奏归档 PLAN-072、更新路线图/状态并清理 `.wt/jade-072` 工作树。
