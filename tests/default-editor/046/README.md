# tests/default-editor/046

PLAN-046 定向测试清单与用例：`.md` 与 `.ad` 在同一工作区并存时的文档识别、
链接归属与分格式新建。只测本案新增能力，不调用全量 gate、完整 UI 矩阵或
历次计划回归。

- `cases.json` — 选择器清单（6 案：5 个无头 + 1 个原生桌面）。`node scripts/editor-check.mjs
  --plan 046 --list` 只列清单；`node scripts/editor-check.mjs --plan 046` 运行。
- `lib/` — 断言记录、后端启动/工作区快照、Vue 会话（Vite + 生成后端 +
  无头 Chromium）。`tools/engine-case.mjs` — 运行同组 auto-down 工作树里的
  引擎用例并记录逐测结果。`.results/` 与 `.runtime/` 可再生、不入库。
- 每个新增用例本体 ≤10 s（结果 JSON 的 `wallMs`）；后端、Vite 与浏览器的
  启动属于准备（`prepMs`），不计入用例本体。

## 准备（不隐式编译）

| 轨道 | 准备物 | 做法 |
| --- | --- | --- |
| 生成 Rust 后端 | 同组 `auto-lang` 目标目录中的 `auto-jade-*-back` | 同组工作树用 `auto-ui-tool serve-back src/back/api.at <port>` 预生成并构建；用例拒绝早于 `src/back/*.at` 的二进制 |
| Vue 应用 | `gen/front/vue`（`vue-tsc && vite build` 通过）与 `@playwright/test` | 引擎 `pnpm install && pnpm --filter @autodown/engine build`；根目录 `pnpm install`；`node scripts/regen-vue.mjs`（`AUTO_EXE` 指向 `auto-ui-tool gen-vue` 包装器） |
| 原生 AV 窗口 | `DISPLAY` 上的 X 服务器、`AUTO`（auto CLI）、`AUTO_UI_TOOL_BIN` | `DISPLAY=:99 AUTO=<auto> WINIT_X11_SCALE_FACTOR=1 node scripts/editor-check.mjs --plan 046 --desktop-only`；启动窗口属准备（约 25 s） |
| 引擎用例 | 同组 auto-down 工作树的 `@autodown/engine` 依赖 | 引擎包 `pnpm install`；`AUTO_JADE_ENGINE_ROOT` 指向该包目录 |

本工作树实测（Linux aarch64、Node 24.21.0）：

- `cargo build --bin auto-ui-tool --features linux-x11`（含 PLAN-046 schema 改动的同组 auto-ui）。
- `AUTO_UI_TOOL_BIN=<tool> AUTO_LANG_ROOT=<同组 auto-lang> AUTO_UI_SOURCE_ROOT=… AUTO_WEB_SOURCE_ROOT=… auto-ui-tool serve-back src/back/api.at <port>`。
- `AUTO_EXE=<gen-vue 包装器> AUTO_JADE_ENGINE_ROOT=<同组 engine> node scripts/regen-vue.mjs`。
- `AUTO_JADE_ENGINE_ROOT=<同组 engine> node scripts/editor-check.mjs --plan 046`。

缺准备物时用例以具名 preparation failure（退出码 3）失败；测试体内不启动
Cargo/rustc/vite build/打包构建。

## 用例

| 用例 | 验证 |
| --- | --- |
| `046-v01-backend`（后端 HTTP） | 名称目录、链接索引、检索与文件树列出同一组文档（`A.ad`/`A.md`/`B.AD`/`甲.MD`，保留原拼写）；目录 `dir.ad` 是目录、`x.ad.bak` 与内部数据目录不是文档；`.md` 页不出双链；`create_document` 按格式排他新建、已存在不覆盖、非法格式拒绝、`create_page` 仍建 `.ad` |
| `046-v01-vue`（无头 Chromium） | 树行显示含后缀的文件名，`dir.ad` 可展开，`.ad.bak`/`.txt` 不打开；`A.md` 与 `A.ad` 同时打开时标签可区分；状态栏显示格式与路径；快开按路径区分同名文档；新建弹层显式选格式、预览落盘名、已存在文档被打开而非覆盖 |
| `046-v02-vue`（无头 Chromium） | 多解 `[[A]]`：索引不解析到首项且带候选、不算反链；点击列候选，取消与选定都零写；唯一别名与显式路径各打开唯一目标，锚点原样传递；缺失目标先确认、取消零建页 |
| `046-v03-vue`（无头 Chromium） | 子目录 `.md` 的相对链接按来源目录解析、锚点原样传递；字面/代码/转义的 `[[..]]` 不导航、不进建页接口；缺失相对目标只提示不创建；外部 URL 不进库；生成应用确实接入格式与两个链接事件 |
| `046-v01-av`（原生 AV 窗口） | 树行按确切路径打开 `A.md`/`A.ad`/`B.AD` 与 `dir.ad/inner.md`（宿主写入 `.auto-jade/recents.txt`），`dir.ad` 展开而非打开，`notes.txt`/`x.ad.bak` 不打开；截图显示标签 `A.md`/`A.ad` 可区分、状态栏 `.ad A.ad` |
| `046-v02-av`（原生 AV 窗口） | 新建弹层：选 Markdown 建 `Twin.md`、选 AutoDown 建 `Old.ad`，各自不产生另一格式的同名文件；选 Markdown 新建已存在的 `A` 时打开 `A.md`，字节不变（`recents.txt` 首项为 `A.md`）；截图显示「将创建：Twin.md」 |
| `046-v03-engine`（vitest） | 引擎文档链接策略：Markdown 保留字面双链、相对标准链接原样交给宿主、外部 URL 保持普通链接、无策略即旧行为；042 源位置核对代码/转义内无链接范围；既有双链 DOM 契约不变 |

## 已知限制（记录，不记为通过）

- **原生 AV 轨只验证了树行身份；预览点击无通道、未验证。**
  - 只读预览的链接点击只在 Vue 轨打通。auto-ui 原生只读渲染把段落作为整段
    `View::Rich` 绘制，链接是纯文本、没有逐 span 的点击目标，`autodown` 元件也
    不发 `open-doc-link`/`open-wiki-link`；补它需要改 View 模型与富文本渲染器的
    命中测试（auto-ui 运行时），不在本案分工内。
  - 原生轨已由 `046-v01-av` 验证树行身份（打开 `.md`/`.ad`、目录 `dir.ad` 展开、非文档不打开），状态栏与标签的后缀显示有截图目视证据；`046-v02-av` 验证分格式新建弹层（显式格式、排他新建、已存在即打开）。原生轨的消歧弹层只在预览点击后出现，没有定向用例。
- 显式路径按后缀**精确**匹配（`[[A.MD]]` 不命中 `A.md`）；大小写不敏感卷上
  `A.md` 与 `A.MD` 不能并存，未实测。
- 相对链接的 href 原样使用，不做百分号解码；`mailto:` 与带协议的地址一律视为外部。
- `.md` 页的标准链接不进入 `link_index`（索引只提取 `.ad` 页的双链）。
- 改名/提及转换/回收站/受检生命周期仍只处理 `.ad`（`collect_ad_pages` 专用面），
  `.md` 的批量操作归 PLAN-047。
