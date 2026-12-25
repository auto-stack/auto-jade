# AutoJade ↔ AutoPub 双向能力契约（`publishing` Capability 与 `JadeEditor Brick`）

> 2026-12-25 · **状态：已实现（PLAN-061 SD-01 冻结，待独立终审）** · 遵循 [AutoOS ACS 设计 11](../../../auto-os/docs/design/11-autoos-capability-system.md) 与 [AutoDown 出版设计 10](../../../auto-down/docs/designs/10-autodown-publishing.md) / [出版规范](../../../auto-down/docs/specs/publishing.md)。
> 本规范定义 `auto-jade` 与 `auto-pub` 保持两个独立主应用前提下的**双向能力互供边界、数据权威、优雅降级与 Brick / APE 交付形态**。

---

## 1. 架构裁定（SD-6101）

1. **双应用并存，不合并为巨石 App**：`auto-jade` 专注本地双链知识库与日常块级/源码写作（守原始 `.md`/`.ad` 字节权威）；`auto-pub` 专注出版级排版、Auto 模板开发、分页调试与多形态发行（守 `publication-ir-v2` 与导出任务权威）。
2. **按延迟与状态特征分层互供（对齐 ACS §2 / §5）**：
   - **`auto-pub` → `auto-jade`（`publishing` OS Service + 可选 APE 扩展 + `PublishExport Brick`）**：出版导出属按需、低频、重计算（Typst 编译）且非写作必需能力，走受管服务 / 短命工作进程与可选 APE 贡献；未安装 `auto-pub` 时 `auto-jade` 优雅降级至原文副本导出与基础打印，零阻塞启动。
   - **`auto-jade` → `auto-pub`（构建期共享 `JadeEditor Brick`）**：块级无损编辑、IME、光标焦点与 23ms 键入延迟极度敏感，以构建期一等 UI Brick 形式共享给 `auto-pub`（每个宿主独立持有焦点、草稿与保存会话，共享 PLAN-059 块级无损补丁与双向块 ID 定位）。

---

## 2. `publishing` Capability 消费契约（`publishing.fpack/1`）

### 2.1 服务发现与只读状态（`GET /api/pub_status`）

纯读探测本机或环境配置的出版提供方（优先 `AUTO_JADE_PUB_PROVIDER` 显式配置，次选已安装 `auto-pub` / 伴随 `auto-down/autodown/prototypes/publishing/host/publish.mjs`），**启动期不拉起后台进程、零写盘**。

返回 JSON 结构：
```json
{
  "ok": true,
  "capability": "publishing",
  "protocol": "publishing.fpack/1",
  "available": true,
  "provider_id": "auto-pub",
  "provider_version": "0.1.0",
  "provider_path": "...",
  "formats": ["pdf", "html", "svg"],
  "templates": [
    { "id": "academic", "name": "学术论文", "view": "article", "desc": "双栏/单栏摘要、参考文献与公式编号" },
    { "id": "office_book", "name": "办公书籍", "view": "book", "desc": "清晰目录、章节分页与页眉页脚" },
    { "id": "press_book", "name": "出版书籍", "view": "book", "desc": "传统书版留白、章节起页与精致衬线排版" },
    { "id": "news", "name": "报纸专栏", "view": "newspaper", "desc": "多栏版面、跨栏大标题与紧凑信息流" },
    { "id": "lecture", "name": "演示文稿", "view": "slides", "desc": "宽屏分页讲义与演示幻灯片" }
  ],
  "reason": ""
}
```
当提供方缺席时，`available: false` 且 `reason` 明确说明缺失原因与回退选项（绝不伪装可用）。

### 2.2 版本化只读出版导出（`POST /api/pub_export`）

- **输入参数**：`doc_path`, `doc_rev`, `source_text`（允许直接传入内存未保存脏正文）, `base_dir`（文档所在目录，供 PLAN-054 相对图片打包）, `template`, `paper` (`a4`|`a5`|`iso-b5`|`us-letter`), `columns` (`1`..`3`), `font_size` (`10pt`..`14pt`), `format` (`pdf`|`html`|`svg`), `out_path`。
- **数据安全红线**：
  1. **绝不修改或覆写原始文档文件**，输入快照仅写入隔离临时目录，导出完成后清理临时输入；
  2. 提供方缺席、参数非法（非法模板/纸张/列数/越界输出路径）或编译失败时，返回结构化 `{ ok: false, error, diagnostics }` 且**零残留半成品文件**；
  3. 成功时读回校验输出文件存在、非空并计算 `sha256`、`bytes` 与 `duration_ms`。

### 2.3 精排交接描述符（`POST /api/pub_handoff`）

用户在 `auto-jade` 中点击「在 AutoPub 中深入精排」时，生成一份只读交接载荷：
```json
{
  "ok": true,
  "protocol": "publishing.fpack/1",
  "action": "open-in-autopub",
  "doc_path": "guide/design.ad",
  "base_dir": "/abs/path/to/guide",
  "doc_rev": 7,
  "dirty": true,
  "expected_version": "sha256:...",
  "template": "office_book",
  "paper": "a4",
  "available": true,
  "conflict_guard": "PLAN-044 expected_version required for writeback"
}
```
若两边同时打开同一文件，任何写回均须遵守 **PLAN-044 `expected_version` 原子保存与外部冲突检测**，禁止静默覆盖。

### 2.4 APE 扩展贡献点（`src/front/bricks/publishing-ape-contrib.json`）

遵循 ACS §5，出版入口声明为可选 APE 扩展贡献：
- `commands`: `file.publish-export`（出版级导出…）、`view.publish-handoff`（在 AutoPub 中精排）
- `panels`: `publish-export-brick`
- 权限最小集：`document.read-snapshot` + `publishing.export`（绝不授予插件直接写源文档或绕过 044 保存门的权限）。

---

## 3. `JadeEditor Brick` 宿主共享契约（`src/front/bricks/jade-editor.brick.json`）

供 `auto-pub`（及其他 AutoOS 宿主如 `AutoReader`、`AutoNotes`）在构建期静态复用的无损编辑 UI Brick，剥离知识库侧栏、双链全局索引、回收站与今日笔记。

| 契约面 | 成员 | 说明 |
| --- | --- | --- |
| **输入 Props** | `doc_key`, `source_text`, `doc_rev`, `format`, `mode` (`source`\|`rich`\|`read`\|`preview`), `can_edit`, `readable_width`, `dark_mode`, `highlight_block_id` | 宿主作为唯一状态源注入，Brick 不私有化磁盘存储 |
| **输出 Events** | `on_source_edit`, `on_rich_patch`, `on_rich_fallback`, `on_cursor_change(line, col)`, `on_block_focus(block_id, byte_start, byte_end)`, `on_save_request` | 块级编辑严格输出 UTF-8 字节区间 `SrcPatch`（PLAN-052/059），零整文重序列化 |
| **命令接口** | `reveal_range(start, end)`, `reveal_block_id(block_id)`, `undo()`, `redo()`, `focus()` | `reveal_block_id` 对接 `auto-pub` PLAN-085 分页预览点击回跳，精确滚动并柔和脉冲高亮目标块，零改写原文 |
| **宿主隔离** | 焦点、未提交草稿、保存链、快捷键作用域按宿主实例隔离 | 遵循 ACS §3 原则：关闭或卸载 Brick 仅解绑视图，不影响宿主数据 |

---

## 4. PLAN-061 落地实现与已知边界（SD-01 冻结）

- **后端消费口（`src/back/publishing.at` + `src/back/api.at`）**：
  - `GET /api/pub_status`（纯读、零写盘、不入冷启动）：按序探测 `AUTO_JADE_PUB_PROVIDER` / `AUTO_JADE_PUB_URL`（支持 `none`/`disabled` 显式禁用、本地 `http://127.0.0.1:<port>` `publishing.fpack/1` 服务探测及伴随原型 `publish.mjs` 识别）。
  - `POST /api/pub_export`（严格前置校验 + 隔离临时目录只读快照 + 临时目录暂存输出）：未保存脏稿（含 CRLF）仅写入 `<tmp>/jade-pub-<ts>-<rev>/input.<ext>`，透传 `base_dir`、提供方输出先暂存于 `<tmp>/jade-pub-.../output.<fmt>`；仅在提供方返回成功且校验暂存产物非空与 SHA-256 通过后才创建 `out_parent` 并复制到最终 `out_path`，结束后无条件清理临时目录；参数非法、路径穿越 `..`、覆盖 `.ad`/`.md` 源文件或提供方失败时**零工作区写入、零空目录残留、既有旧产物逐字节完好**。
  - `POST /api/pub_handoff`（纯读）：返回 `action: "open-in-autopub"`、`doc_path`、`base_dir`、`doc_rev`、`dirty`、`expected_version` 与 `conflict_guard: "PLAN-044 expected_version required for writeback"`。
  - 伴随 CLI 桥接器：`scripts/pub-service-bridge.mjs` 将 `auto-down/autodown/prototypes/publishing/host/publish.mjs` 暴露为标准本地 `publishing.fpack/1` HTTP 服务，独立实施请求体大小上限、模板/纸张/栏数/字号白名单、`..`/`.ad`/`.md` 防护、非 PDF 格式如实返回 `unsupported-format`（不伪造非 PDF 产物）及基于 `base_dir` 的只读相对资源暂存。
- **前端 Brick 与模块化**：
  - `src/front/publish_panel.at`（`PublishExport Brick`）、`src/front/jade_editor_brick.at`（`JadeEditor Brick` 定位指示条与契约辅助）、`src/front/pkm_util.at`（自 `app.at` 拆出的 24 个纯函数模块，`app.at` 行数由 9885 降至 9658）、`src/front/bricks/{jade-editor.brick.json,publish-export.brick.json,publishing-ape-contrib.json}`。
  - Vue 运行期桥接在 `window.__autoJadeEditorBrick` 暴露 `getContract()`、`getSnapshot()`、`revealBlockId(blockId)`、`setMode(mode)` 与 `focus()`；`revealBlockId` 在源码模式（CodeMirror 6 `revealRange` + rAF 行脉冲）与块级富文本模式（优先按 `.autodown-block-row` 的 `[data-byte-start, data-byte-end]` 与 `data-block-id` / 多行范围匹配，涵盖多行段落末尾 `^anchor`，并施加 1.5s `.jade-block-pulse` 脉冲）下均做到**零改写正文、零修订递增、零写盘**。
- **已知上游边界（如实记录）**：
  - 上游 `auto-lang`（`38a98df708`）的 `auto_host_runtime::a2r_std` 尚未向 `api: "rust"` 伴生模块导出 `process::spawn` / `shell::exec`，因此 `src/back/publishing.at` 严格通过 Tokio 安全的 `http.post_json` 对接 `publishing.fpack/1` 本地服务（完全对齐 AutoOS ACS §2 OS Service 形态）；检测到本地 CLI 脚本但未运行桥接服务时，`GET /api/pub_status` 如实报告 `available: false` 与 `scripts/pub-service-bridge.mjs` 启用提示，绝不伪报可用。
  - `auto-pub` 主应用仓库侧的正式 `publishing-service` 注册与 `JadeEditor Brick` 宿主挂载按路线图移交 `auto-pub` 后续计划联合验收。
