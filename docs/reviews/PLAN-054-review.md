# PLAN-054 独立终审（T-04 · AC-04）

- plan_id: PLAN-054 · plan_revision: 2 · feature_name: 支持相对图片预览、粘贴与附件管理
- review_scope: **final**
- verdict: **pass**（AC-01..AC-03 由本审独立复跑的 Rust 单测、`editor-check --plan 054` 全量无头选择器、4 仓 diff 全量审读、界面截图核验与 6 组独立探针共同实证；规范增量 SD-01 与实际交付一致；无头与真机桌面限制如实保留；无阻断实现缺陷）
- 审阅日期：2026-12-25
- reviewed_commit：**`a9ee7f1`**（`auto-jade` 实现提交，基点 `1c425d9`）；跨仓受审提交：`auto-lang` `8109129de5`（基点 `261030ba6a`）、`auto-down` `cbfd093`（基点 `3e3cfd2`）、`auto-ui` `320597c4`（基点 `2e7ba2de`）

## 1. 审阅者与边界

- 审阅者：T-04 独立终审代理（独立上下文，与实现/work 会话分离），严格在 `/home/zpm/autostack/.wt/jade-054/` 对已提交树做只读复核；未修改任何实现或测试代码，未执行合入。本审仅写入两份文档（本评审报告与计划 §9 复审回执），以 documentation-only 提交落于 `plan-054-dev`。
- 本会话亲测（非复用）：
  - **4 仓实现 diff 全量审读**：
    - `auto-lang`（`261030ba6a..8109129de5`，3 文件：`crates/a2r-std/src/fs.rs`、`crates/auto-host-runtime/src/a2r_std.rs`、`stdlib/auto/fs.at`）
    - `auto-down`（`3e3cfd2..cbfd093`，11 文件：`auto/parser/{markdown_parser,source_map}.at`、同步生成 TS/Rust parser 与 source-map、`src/render/render-node.ts`、`src/render/__tests__/image-relative-assets.test.ts`）
    - `auto-ui`（`2e7ba2de..320597c4`，1 文件：`crates/auto-ui-runtime/src/ui/autodown_render.rs`）
    - `auto-jade`（`1c425d9..a9ee7f1`，18 文件：`src/back/{assets,api,lifecycle,ranges}.at`、`src/front/{editor_store,app,status_bar}.at`、`scripts/regen-vue.mjs`、`docs/specs/document-lifecycle.md`、`tests/default-editor/054/*`）
  - **Rust 单测独立复跑**：
    - `CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-054/target cargo test --manifest-path /home/zpm/autostack/.wt/jade-054/auto-lang/Cargo.toml -p a2r-std -- plan054_` → **1/1 passed**（`0.00s`）
    - `CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-054/target cargo test --manifest-path /home/zpm/autostack/.wt/jade-054/auto-ui/Cargo.toml -p auto-ui-runtime --features autodown --lib -- plan054_` → **4/4 passed**（`0.00s`）
  - **无头选择器独立复跑**：`PATH="/usr/lib/chatgpt/resources:$PATH" CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-054/target AUTO_JADE_054_PORT=9547 AUTO_JADE_054_FRONT_PORT=5481 node scripts/editor-check.mjs --plan 054` → **3/3 PASS（125/125 断言）**，全部 `wallMs <= 10000`，逐案耗时见 §4。
  - **界面截图实核**：直读 `/home/zpm/autostack/plan-artifacts/plan-054/v02-insert-conflict-dialog.png`，确认同屏呈现本地相对图片与图题（`图 1：系统架构示意`、`既有引用`）、缺失占位卡片（`alt: 流程图`、`./assets/missing.png`、`文件不存在，原文与替代文本已保留`）及附件冲突插入弹窗（目标目录 `wiki/assets/`、同名不同内容提示、唯一文件名 `diagram-2.png`、取消零写选项）。
  - **自设独立探针实跑**（不在已提交用例内，§5）：6 组 **31/31** 断言全过——库外单文件作用域隔离（允许读自身目录、拒绝 `../other` 与逃逸至工作区）、真实 OS `chmod 000` 权限拒绝（非注入）、多协议远程/外链阻止（`//`、`http://`、`ftp://`、`data:`）、三连同名冲突落 `dup-3.png` 与 `target_dir` `..` 越界拒绝、损坏 JPEG 读/写双拒绝（零写入），以及未闭合围栏另存预览/应用拒绝与同目录零改写。
- 复用证据（如实标注）：制备物（预编译后端 `/home/zpm/autostack/.wt/jade-054/target/debug/auto-jade-777ea722-back` 与 `gen/front/vue`）为 work 预生成，本审按 mtime 与 sha256 核对新鲜度（§2），未重建；work 原始证据 `/home/zpm/autostack/plan-artifacts/plan-054/{054-v01-native-engine,054-v01-assets-backend,054-v02-v03-vue-assets}.json` 与 `v02-insert-conflict-dialog.png` 均存在且断言数与本审复跑完全一致。
- 未运行：真机桌面会话下的 `--desktop-only`（系统剪贴板图片位图，且 `clipboard_media_provider.rs` 当前仅实现 Windows，与真实 OS 文件管理器拖放图片；§7 如实保留）；全量 gate、完整 UI 矩阵或历次计划累计回归（§6 明确禁止，归 PLAN-057 T-05）。
- 机器占用：开跑前 `/proc/loadavg` = `5.60 5.34 5.32`；端口 `9546/9547/9548/9549/5481` 开跑前与收尾均经 `ss` 核空，无残留子进程。

## 2. 基线冻结

工作树 `/home/zpm/autostack/.wt/jade-054/`，4 个改动仓均位于分支 `plan-054-dev`；审阅前与全部测试/探针执行完毕后各核一次 `git status -s`，4 仓均完全干净。

| 仓 | 角色 | 基点 | 受审 HEAD | 状态 |
| --- | --- | --- | --- | --- |
| `auto-jade` | 牵头受审仓 | `1c425d9` | **`a9ee7f1`** (`a9ee7f1a28`) | 干净 |
| `auto-lang` | 跨仓改动 | `261030ba6a` | **`8109129de5`** | 干净 |
| `auto-down` | 跨仓改动 | `3e3cfd2` | **`cbfd093`** (`cbfd0937d6`) | 干净 |
| `auto-ui` | 跨仓改动 | `2e7ba2de` | **`320597c4`** (`320597c4f3`) | 干净 |

- 制备物身份：
  - 生成后端 `/home/zpm/autostack/.wt/jade-054/target/debug/auto-jade-777ea722-back`，mtime `2026-12-25 15:02:05 +0800` 晚于最晚后端源 `src/back/assets.at`（`14:58:43 +0800`），sha256 `03896bd83b73bbade4562605ebc1a5e70cccbf28ac1d62c99c932dd5f78b2a68`；`tests/default-editor/054/lib/backend.mjs` 在未显式指定二进制时自动拒用早于源文件的产物（exit 3），用例体内零隐式编译。
  - 生成 Vue `gen/front/vue/src/{App.vue,stores/useEditorStore.ts}` mtime `2026-12-25 15:00:33 +0800`，晚于前端 `.at` 源码。
  - `@autodown/engine` `dist` 通过 `assert-dist-fresh.mjs` 与 `assert-parser-pure.mjs` 守卫核验。
- 语义基线：PLAN-054 r2（`docs/plans/054-relative-assets-and-images.md`）§5 详细设计与规范增量、§6 测试设计、§7 验收标准。
- legacy `specs.json`：`find` 扫描 4 仓核实为零，无任何写入。

## 3. 验收 → 证据映射

### 3.1 AC-01（work，V-01）两端显示正确目标，路径变化有预览可取消 — **通过**
- **图片标题保留与路径语法解析（`auto-down`）**：
  - `autodown/packages/engine/auto/parser/markdown_parser.at` 修复 `imageNode(src, alt, title)` 保留 `title`，增强 `scanLink` 支持转义 `\]`、尖括号 `<...>`（含空格/括号）与平衡括号 `(...)`；`source_map.at` 精确输出 `md_image` 的 UTF-8 字节区间；同步刷新 TS/Rust 实现与 `dist`。
  - `autodown/packages/engine/src/render/render-node.ts` 修正旧缺陷（不再将 `alt` 误填为 `title`），无策略路径输出 `title: title || undefined`，策略路径通过 `ImageNodeView` 渲染 `<img>`（`alt` 与 `title` 独立保留）与可选图题，并标注 `data-resolved-path` / `data-asset-sha256`。
- **按文档目录解析与跨目录同名区分（`auto-jade` 后端 + Vue 轨 + `auto-ui` 原生轨）**：
  - `src/back/assets.at::asset_read_impl` 严格以当前活动文档所在目录解析相对路径，规范路径核验工作区根或库外单文件自身目录树边界，拒绝符号链接并验证 PNG/JPEG 结构；`dir_a/note.md` 与 `dir_b/note.md` 对同相对路径 `./assets/diagram.png` 分别返回对应目录的 `resolved_path`、独立 SHA-256 与逐字节 `data_b64`。
  - Vue 轨（`scripts/regen-vue.mjs::__autodownImageAssetPolicy`）消费 `/api/asset_read`，在 Chromium 中实测 `dir_a/说明.md`（红图）与 `dir_b/说明.md`（蓝图）呈现不同像素与精确 `title`。
  - 原生轨（`auto-ui/crates/auto-ui-runtime/src/ui/autodown_render.rs`）新增 `ImageRenderContext`、`resolve_relative_asset`、`open_document_image_session`、`release_document_image_session`、`render_document_with_assets`；行内 `Mark::Image` 经 `image_pipeline::inspect_image_metadata` + `queue_media_path` 升级为 `View::Image`，保留独立图题并支持中文/空格/括号/尖括号路径，切页/关闭通过 `release_document_image_session` 释放会话（4 项 `plan054_` Rust 单测全绿）。
- **047 移动与 050 另存为相对路径改写预览及取消/确认（`auto-jade`）**：
  - `src/back/lifecycle.at::lc_link_edits` 接入 `ranges.at::scan_md_in_text`，移动文档前在 `lc_impact_b` 预览相对图片改写，提交后仅改写地址片段且移动后可按新目录重新读取原图字节。
  - `src/back/assets.at::asset_save_as_preview_impl` / `asset_save_as_apply_impl` 与 `src/front/editor_store.at::SaveAsPreview` / `SaveAsRewriteCancel` / `SaveAsRewriteKeepRaw` / `SaveAsRewriteConfirm` 提供另存跨目录预览弹层，支持取消（零写入）或确认后按 UTF-8 字节区间精准改写，逐字节保留转义 `alt`、`title`、围栏代码块、行内代码与原文件。
- **证据**：`054-v01-native-engine`（14/14）、`054-v01-assets-backend`（73/73）、`054-v02-v03-vue-assets`（38/38）、`auto-ui-runtime` `plan054_`（4/4）+ 探针 P1/P6。

### 3.2 AC-02（work，V-02）一项插入一笔编辑，新附件不覆盖旧文件 — **通过**
- **OS 级排他新建与读回校验（`auto-lang`）**：
  - `crates/a2r-std/src/fs.rs` 新增 `read_file_b64`、`b64_inspect`、`write_b64_exclusive`（经 `OpenOptions::new().write(true).create_new(true)` / `O_EXCL` + `write_all` + `sync_all` + 磁盘读回长度与 SHA-256 校验；失败自动清理残件；同名文件已存在时必返 `exists` 且不覆写），并在 `auto-host-runtime` 与 `stdlib/auto/fs.at` 暴露。
- **纯读目标检查、冲突唯一命名、同哈希复用与未命名守卫（`auto-jade`）**：
  - `src/back/assets.at::asset_inspect_target_impl` 纯读返回目标目录（默认 `<doc_dir>/assets/`）、冲突状态、同哈希判定与唯一名建议；未命名文档返回 `untitled-doc`，前端弹窗引导先选择保存位置（`AssetSaveUntitledFirst`）。
  - `asset_insert_impl` 对 `unique` 走竞态安全的 `O_EXCL` 递增重试（`stem-2.ext`、`stem-3.ext`…，探针 P4 实测三连冲突）；对 `reuse` 强制比对磁盘 SHA-256（不同内容返回 `conflict-different-content` 拒写，同内容 `reused=true, written=false`）；对 `fail-if-exists` 返回 `target-exists`；普通附件生成 `[filename](rel)` 标准链接。
- **先落盘确认后插入、单笔撤销与共享保护（`auto-jade`）**：
  - `src/front/editor_store.at::AssetConfirm` 仅在 `asset_insert` 成功回执后才向活动文档插入一条相对 Markdown 引用并记录单笔撤销快照（`asset_undo_uid`/`asset_undo_rev`/`asset_undo_prev`）；`ActUndo` 一步仅撤回该条引用，保留先前及共享引用且绝不删除磁盘附件。
- **证据**：`a2r-std` `plan054_`（1/1）、`054-v01-assets-backend`（73/73）、`054-v02-v03-vue-assets`（38/38）、视觉核验 `v02-insert-conflict-dialog.png` + 探针 P4。

### 3.3 AC-03（work，V-03）不会错误插入或跨页写入，拒绝路径可恢复，不自动联网 — **通过**
- **缺失 / 损坏 / 越界 / 符号链接 / 无权限占位与源码保护**：
  - Vue 轨（`render-node.ts::ImageNodeView`）与原生轨（`autodown_render.rs::image_placeholder_view`）均不崩溃、不篡改源码，就地渲染占位卡片并保留 `alt`、原路径、标题与可定位中文原因。
  - 后端与原生均拒绝符号链接与越出作用域路径（含库外单文件逃逸至工作区，探针 P1）、损坏 PNG/JPEG（探针 P5）与无权限读取（真实 `chmod 000`，探针 P2）。
- **取消零写与写入失败诚实回报**：
  - 插入弹窗「取消」与另存预览「取消（零写入）」均实证零磁盘写入、原同名文件逐字节不动；`perm-denied` / `copy-fail` 故障注入与损坏图片插入均零落盘、零引用插入且诚实报错。
- **切页 / 修订漂移保护（防跨页误插，不静默删文件）**：
  - `AssetConfirm` 在磁盘回执返回后严格校验 `tab_uid == doc_uid && src_rev == doc_rev && path == doc_path && src_ro == ""`；切页后绝不向新标签写入引用，也不自动删除可能被共享的文件，而是弹出「检测到未引用附件副本」并精确显示已落盘路径（`wiki/assets/late-copy.png`）。
- **远程地址零自动联网**：
  - `render-node.ts` 在 `allowRemote: false` 时拦截 `http(s)://` / `ftp://` / `//` 并零次调用 `resolveAsset`、零 `<img>` 标签；Playwright 全程监听出站请求实测 `externalRequests.length === 0`；后端 `asset_read_impl`（探针 P3）与原生 `resolve_relative_asset` 同样严格拦截。
- **证据**：`054-v01-native-engine`（14/14）、`054-v01-assets-backend`（73/73）、`054-v02-v03-vue-assets`（38/38）、`auto-ui-runtime` `plan054_`（4/4）+ 探针 P1/P2/P3/P5。

### 3.4 AC-04（review）独立核验 — **本文**
- AC-01..AC-03 全部独立复核（4 仓全量 diff 审读 + Rust 单测复跑 + 3 项无头选择器复跑 + 截图核验 + 6 组 31 项独立探针）；无阻断缺陷，非阻断观察见 §6。

## 4. 实测记录（本会话亲跑，2026-12-25）

1. Rust 单测：
   - `a2r-std` (`plan054_`)：**1/1 passed**（`0.00s`）
   - `auto-ui-runtime --features autodown --lib` (`plan054_`)：**4/4 passed**（`0.00s`）
2. 无头选择器（Node `v24.24.0`，端口 `9547` / `5481`）：
   - 命令：`PATH="/usr/lib/chatgpt/resources:$PATH" CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-054/target AUTO_JADE_054_PORT=9547 AUTO_JADE_054_FRONT_PORT=5481 node scripts/editor-check.mjs --plan 054` → **3/3 PASS（125/125 断言）**。

| 用例 | 断言（实测 / 清单下限） | 本体 wallMs（本次 / work 回执） | ≤10s |
| --- | --- | --- | --- |
| `054-v01-native-engine` | 14/14（≥12） | 1593 / 1499 | 是 |
| `054-v01-assets-backend` | 73/73（≥42） | 204 / 202 | 是 |
| `054-v02-v03-vue-assets` | 38/38（≥35） | 2053 / 1990 | 是 |

- 与 work 回执逐案断言数完全一致（14/73/38），单项耗时均远低于 10 s 上限；`--list` 核对恰好 3 案；收尾核 `9546/9547/9548/9549/5481` 端口全清，4 仓 `git status` 全净。

## 5. 独立探针（本审自设，不在已提交用例内）

驱动：复用预编译后端 `/home/zpm/autostack/.wt/jade-054/target/debug/auto-jade-777ea722-back`，隔离端口 `9546`，临时目录 `/tmp/plan054-review-probe`（跑完即恢复权限并彻底删除，不入库）。**31/31 断言通过**。

| 组 | 场景（已提交用例未直接覆盖的边界与反例） | 结果 |
| --- | --- | --- |
| P1 | 库外独立单文件（`standalone/doc.md`）作用域边界：允许读自身 `./assets/local.png`；拒绝 `../other/secret.png`（`out-of-scope`）；拒绝通过 `../ws/assets/ws.png` 越入工作区（`out-of-scope`） | 6/6 通过 |
| P2 | 真实 OS `chmod 000` 权限拒绝（无故障注入）：`asset_read` 返回 `ok:false, error:"perm-denied"` | 2/2 通过 |
| P3 | 全外部/远程协议拦截：`//cdn.invalid/a.png`、`http://`、`ftp://`、`data:` 均返回 `remote-blocked` | 8/8 通过 |
| P4 | 三连同名冲突（已有 `dup.png` + `dup-2.png` → 自动排他新建 `dup-3.png` 且前两份逐字节不动）+ `target_dir: "../outside"` 越界拒绝（`out-of-scope`） | 7/7 通过 |
| P5 | 损坏 JPEG（截断 `FF D8 FF E0...`）在 `asset_read` 与 `asset_insert` 均返回 `corrupt-image`，且插入零写入 | 5/5 通过 |
| P6 | 未闭合代码围栏下 `asset_save_as_preview` 返回 `S|reject|unclosed-fence`、`asset_save_as_apply` 返回 `err\nunclosed-fence`；同目录另存返回 `S|ok|0` 零改写 | 3/3 通过 |

## 6. 发现

**无阻断发现。** 4 仓 diff 审读、Rust 单测、3 项无头选择器、视觉截图核验与 6 组独立探针均未复现图片标题丢失、同名覆盖、越界/符号链接逃逸、远程自动联网、跨页误插或撤销删盘。

### 非阻断观察
- **O-1**（low · 库外单文件词法预检顺序）：`src/back/assets.at::asset_read_impl`（L441–483）为兼容工作区祖先符号链接，对词法检查附加了 `ws_raw` 兜底；当库外单文件请求路径恰好落入 `ws_raw` 时，会先调用 `fs.read_file_b64` 再由 L481 的规范路径边界 `as_within_scope(canon, scope)` 拒绝（探针 P1 已确认返回 `out-of-scope` 且零字节泄漏）。后续可仅对工作区内文档启用 `ws_raw` 兜底以避免无谓读盘。
- **O-2**（low · 浅色主题下冲突弹窗与占位卡片叠加对比度）：在 `v02-insert-conflict-dialog.png` 中，底层缺失占位卡片的红色半透明徽标在弹窗遮罩下略有透出，冲突警告文字在浅灰遮罩下对比度偏柔和；功能信息、默认选项与按钮均完整清晰，不影响操作正确性。
- **O-3**（low · `jget_str` 轻量 JSON 提取未处理转义引号）：`src/front/editor_store.at::jget_str` 按裸 `"` 切分；当前路径字段经 `as_clean_filename`（替换 `"` 为 `-`）与 `as_slash_norm`（替换 `\` 为 `/`）清洗故无风险，若未来后端 `reason` 文案含转义双引号则会在引号处截断。

## 7. 剩余限制（如实保留，未冒签）

- 真机桌面会话下的系统剪贴板图片位图（`auto-ui` `clipboard_media_provider.rs` 当前仅实现 Windows）与真实 OS 文件管理器拖放图片未在本无头 Linux 环境下执行 `--desktop-only`（前端 Vue 浏览器粘贴/拖放/选择桥、后端排他落盘与原生 `autodown_render` + `image_pipeline` 路径已实证；真机桌面交互留待桌面会话 / PLAN-057 T-05）。
- macOS / Windows 路径分隔符及并发多进程同瞬争抢同一附件路径未在对应 OS 实机验证（单机 `O_EXCL` 排他语义由 `a2r-std` 与后端重试回路保证）。
- 未运行全量 gate、完整 UI 矩阵或历次计划累计回归（§6 明确禁止，归 PLAN-057 T-05）。

## 8. 冻结文档增量（受审提交内）与待办门

- **`docs/specs/document-lifecycle.md` §7（SD-01）**：逐条核对成立——相对解析与工作区/单文件作用域及拒绝符号链接/远程零联网、PNG/JPEG 校验与失败占位（含原生 `image_pipeline` 与 `release_document_image_session`）、`asset_inspect_target` 纯读与 `O_EXCL` + `sync_all` + 读回 SHA-256 排他落盘（唯一命名/显式同哈希复用/禁止覆盖）、先落盘校验后单笔插入与单步撤销不删盘、切页/修订漂移「检测到未引用附件副本」不误插不静默删除，以及 047 移动与 050 另存跨目录 UTF-8 字节区间预览/改写与两项已知边界。
- **legacy `specs.json`**：4 仓全树核实为零，无任何写入。
- **merge（T-05）待办门**：
  1. 按跨仓依赖顺序合入受审版本：`auto-lang` (`8109129de5`) → `auto-down` (`cbfd093`) → `auto-ui` (`320597c4`) → `auto-jade` (`a9ee7f1` + 本审 documentation-only 提交)，核对合入后版本与受审提交一致；
  2. 同步更新 `docs/ARCHITECTURE.md` 已支持范围与路线表 `docs/analysis/2026-12-22-default-editor-roadmap.md#plan-054`（如实保留 §7 限制）；
  3. 归档 PLAN-054、记录 T-05 关闭回执并清理工作树 `/home/zpm/autostack/.wt/jade-054`。

## 9. 结论

`reviewed_commit` **`a9ee7f1`**（及跨仓 `auto-lang` `8109129de5`、`auto-down` `cbfd093`、`auto-ui` `320597c4`）满足 AC-01..AC-03：Rust 单测 **5/5**（`a2r-std` 1/1 + `auto-ui-runtime` 4/4）与 3 项无头选择器 **125/125** 断言本审独立复跑全绿且均 ≤ 10 s（§4），6 组独立探针 **31/31** 断言补验边界全绿（§5），界面截图与 SD-01 规范增量逐项成立且零写入 legacy `specs.json`（§8），已知平台限制如实保留（§7）。verdict = **pass**，计划置 `status: reviewed`、`current_step: 4`、勾选 T-04，交 T-05（merge）执行合入与归档。
