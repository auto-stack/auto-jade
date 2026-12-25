# release-readiness — v0.1.0 源码试用发布收口门禁（PLAN-039）

> 状态：**发布收口门禁规范**——固定 v0.1.0「Windows 源码试用里程碑」（配合
> 母工程 auto-lang v0.5）的收敛边界：双支持形态、基础使用/数据安全门、候选
> 与工件指纹规则、收口状态分列与外部状态单列。
> 本规范不是发布动作授权：tag、对外发布、网站部署不在本仓门禁内（母工程
> 联合发布流程承载）；「准备完成」≠「Auto Jade 验收通过」≠「已经发布」。
> 证据：`docs/releases/v0.1.0-rc/`（readiness/validation/trial-guide/
> manifest/checksums/screenshots/sample-workspace）+ `tests/bench_release_150.mjs`
> + `e2e/release-readiness.spec.ts`。

## 1. 收口边界与双形态门（SD-01）

### 1.1 功能截止点

- v0.1.0 试用范围 = 001..038 已交付功能池冻结（各批 archived 计划在册）；
  侧栏重排、完整命令桥、实时链接解析、caret/reveal、大纲/图谱、自动保存/
  版本历史、运行中切库、安装包、跨平台、Musk 工作台、在线应用体验均**非
  本里程碑范围**（重新扩张须新计划，不在收口批次内暗改）。
- 工作区规模边界维持 P≤200 / 名称匹配 depth 8（>200 知情警示纯显示面）；
  版本号不随母工程改为 0.5。

### 1.2 支持形态与完成门

| 形态 | 角色 | 完成门 |
| --- | --- | --- |
| `auto run -r av`（原生 ACE/AV） | 主交付形态（PLAN-041 起） | 干净检出可启动本地 Iced 窗；进程内 Rust 后端（`api: "rust"`）读回隔离样例；真实控件事件到达 `src/front/app.at` |
| `auto run -r vue`（集成形） | 第二交付形态（PLAN-041 起） | 生成 Vue 3 + Vite 并启动 Vite dev + a2r Rust axum 后端；浏览器真实点击走通后端与导航；`pnpm build` 绿 |
| serve-back + vite（e2e harness） | 验证载体 | `auto-ui-tool serve-back` 起 a2r Rust 后端；与真实工作区集成路径分开留证；fixture 测试不代替发行启动 |
| 单独 Vue dist 静态 serve | 非独立发行形态 | 仅构建与新鲜度验证；未验证 API 路由前不提供独立运行承诺 |
| 旧 VM 入口（`-r vm` / `--server vm`） | 已退役 | 不作为验收或启动路径；历史记录只读保留 |

发布资料必须说明需要工具链与兄弟仓依赖（auto-ui / auto-web / auto-man /
auto-down 引擎包），不承诺独立安装包或单独静态 dist 可运行。

### 1.3 收口状态分列

| 状态 | 语义 |
| --- | --- |
| `preparation_only` | dirty 工具链或未冻结依赖——只支持准备证据，不称最终 RC |
| `auto_jade_ready` | 本计划基础行为、修复、冻结依赖与回归均通过（不要求母工程全部门禁） |
| `blocked` | 本仓基础行为或候选来源未达标——列出 owner、复现、所需供给与重入条件；不得作为 execution_done 的成功替代 |
| `publish_ready` | 另需真实用户试用确认、独立复审/交付与母工程联合发布门完成 |

若双轨基础门需要大改：保留已完成成果并报告 needs_replan／供给 blocker；
「只发布已验证形态／另一形态受限预览」类缩减须用户明示修订，不自动减 AC。

### 1.4 双端开发基线与定向测试（PLAN-041）

- **工具链指纹**：`auto 0.1.0+v0.6-pre-1277-legacy-retire-74-ge9602e0`；
  `auto-ui-tool` 由 auto-ui 工作树构建：
  `cargo build -p auto-ui-tools --bin auto-ui-tool --features linux-x11`
  （Linux X11 需显式启用 `linux-x11`；默认特性已含 `ace-vue`）。auto-man
  按 `AUTO_UI_TOOL_BIN` → 同组 `auto-ui/target/{debug,release}` → 可执行文件
  邻接目录顺序发现。auto-jade `pac.at` 声明 `api: "rust"`，两端共用同一份
  a2r 生成 Rust 后端。
- **启动**：`node scripts/start-editor.mjs --track av|vue`（`--workspace` >
  `AUTO_JADE_WORKSPACE` > 复制第一方样例工作区到隔离目录）；
  `node scripts/regen-vue.mjs` 重建 Vue；`node scripts/serve-back.mjs` 起后端。
- **定向测试入口**：`node scripts/editor-check.mjs --plan NNN [--list |
  --desktop-only]`。清单 `tests/default-editor/NNN/cases.json` 记录 case、
  所属仓、轨道、命令、桌面需求、预期断言数与结果文件；跨号/空选/零断言/
  子进程失败均非零；`--list` 不启动子进程。与 `scripts/gate.mjs` 全量入口
  分离，不调用 vm_matrix/完整 e2e。
- **分工**：本系列审核与合并前只跑本计划新增或修复的能力；完整功能套件
  仅在 PLAN-057 T-05 执行。原生窗口启动含后端生成与 cargo 构建（实测热启动
  约 13.7s，超过新增用例 10 秒上限），属构建/集成验证道，不登记为日常
  桌面用例；结果与原始日志单独在计划 §9 留证，不计入 `--plan` 无头运行。
- **已实测边界（2026-12-23，Linux aarch64 X11）**：原生 AV 与 Vue 均能从
  隔离工作区启动并完成 `[[欢迎]]`→`[[写作示例]]` 导航；原生 AV 窗口使用
  X11；Wayland/Windows 未在本轮验证；AV 热启动约 13.7s（后端生成约 8.3s）。

## 2. 候选与工件指纹（SD-02）

1. **manifest**（`docs/releases/v0.1.0-rc/manifest.json`）至少含：plan_id/
   revision、Auto Jade source_commit 与发布资料 commit、各依赖 source_commit、
   工具链实际版本/SHA256/获取或重建记录、engine dist SHA256 与 freshness
   结果、Node/pnpm、平台、支持形态、构建命令、工件及 checksum、验证回执
   指针、真实图来源、用户试用与外部门状态。字段未知写 `null`/`pending`
   ——**不得以当前 HEAD 猜测 binary 来源**；dirty 调查版不得作为最终发布
   候选（调查载体指纹分列在案）。
2. **freshness**：engine dist 经 `scripts/assert-dist-fresh.mjs` 通道核验
   （regen-vue 门链随 build 执行）；工具链/engine/产品源码任一变化使相关
   证据 stale——重建并重验两支持形态；纯发布文案变更只核对应链接/事实/
   工件映射。
3. **干净路径实走**：获取/构建/启动指南须在另一绝对路径按 trial-guide
   逐条实走（真实 ws_root 副本；`$LASTEXITCODE` 逐项检查）；不得依赖开发
   机绝对路径、未跟踪 fixture（wiki-demo/.runtime）或私有文件。样例语料
   以 `docs/releases/v0.1.0-rc/sample-workspace/` 第一方交付——**手册型
   示例知识库**（约 12 页：产品手册即功能演示语料，PLAN-040 §5.3 页表与
   链接密度/标签族/别名覆盖为交付口径；语料面向最终用户行文，工程台账
   文体不入册；trial-guide 走查锚页与悬空建页演示链接随扩库保持）。
4. **checksums**：`checksums.sha256` 校验随资料交付的截图与工件；源码以
   commit 与来源绑定；manifest/收据不自引用自身 checksum。
5. **性能门**：150 页语料 `tests/bench_release_150.mjs`——tags_index
   ≤1500ms 硬门（029 延续）+ 完整性锚（页数/改名改写翻转/悬空计数）；
   其余计时作同环境观察值不发明硬门（当前实录：深档开档 23.9s@150 页为
   上游观察项——重验时对照）。

## 3. 空文输入起点（SD-04）

### 3.1 契约

- 空 `.ad`（0 字节）与「清空全文后」的文档：编辑器必须提供**真实输入起
  点**。现行实现 = `app.at` `editor_content` computed 显示层种子——
  `trim(active_body)==""` 时编辑器 content 绑定 `"# " + 页名`
  （`path_stem(active_path)`，与 `create_page_impl` 新建页模板同款标题行
  形态）。
- **约束（不可让渡）**：store 正文保持空串直到真实输入经 `oninput` 落
  `.Edit`——单一正文权威、无第二份正文缓存；未编辑空文读回/保存保持原
  字节（0 字节进 0 字节出，e2e 阴性案在册）；种子不得自动落盘（无自动保
  存旁路）；检查点/保存/导航门链零规避；挂载与输入来源单一可核（一个
  computed 表达式 + 既有 `.Edit` 路径）。
- 种子经用户真实输入进入文档后即为用户内容的一部分（与模板页标题行同
  语义）；关闭不保存则磁盘零变化（既有关闭确认/草稿门链承载）。
- 引擎 `lastEmittedMd` 以初始文档播种（挂载期 select 零发射）——种子不
  产生脏标；该前提若上游变更（挂载期发射），须按 §2.2 freshness 规则重
  验并修订本条。

### 3.2 单列边界

- 原生轨空档真实键程：自动化仪器不可证（合成键程不达 DSL handler——
  M3/N2 ghost 家族），归用户试用走查（trial-guide E1）；不可输入则登记
  auto-lang 供给（B-3 族延伸），不静默降级。
- 编辑器 select-all = 逐块 contenteditable 宿主的浏览器原生面（Vue 轨）
  ——Ctrl+A 不达全文档；全清用户路径 = 逐块退格（trial-guide A8 口径）。
  这是引擎块宿主语义的如实呈现，不计为缺陷回退。

## 4. 保存入口诚实性（衔接 editor-host-capabilities SD-03）

每个可见保存入口必须真落盘或清楚呈现不可用及实际替代；无虚假成功。现行
形态：宿主三真实入口（工具栏/菜单/Ctrl+S）共 `ActSave → store.Save` 门链；
引擎动作栏假 Save 钮由宿主呈现修复下线（`editor-host-capabilities` §1.1
现行行）——不接 `emit(md)+active_key`（身份供给前禁止），不绕过 store.Save。

## 5. 用户确认与外部状态单列（SD-05）

1. **用户真实试用确认独立单列**：`publish_ready` 前必须收到可绑定版本
   （工具链版本+SHA256）的用户回执（trial-guide §6）；代理/工程验收不代
   填。确认缺失时 publish_ready=false——资料准备可交付，发布条件不豁免。
2. **受限形态不得无修订降级**：双轨承诺的缩减（如「只发布 merged 形态」）
   须先修订计划契约并经用户确认；不静默撤销 AC。
3. **独立复审与联合发布先于公开承诺**：本仓门全绿 ≠ 公开就绪；tag/对外
   发布/网站部署由母工程联合发布流程实际执行，本仓资料不预测 URL、不虚
   构下载入口。
4. **UI 挂起域如实注记**（2026-10-09 用户信号）：auto.exe 低频挂起
   （14 天窗内 09-29 孤例＋10-09 四次——后者与回归批量负载窗重合，probe
   基线对照与本仓改动无涉）属上游 iced/VM 事件循环域，owner=auto-lang；
   最终候选 T-03 须在静默环境复核稳定性并记入 validation。

## 6. 验证与边界

- **定向入口（PLAN-041 起）**：`node scripts/editor-check.mjs --plan NNN`
  （无头项）；`--desktop-only` 只选该案真机项。中间计划只跑本案新增或修复
  的能力；完整功能套件仅在 PLAN-057 T-05 执行。
- **历史全量入口（保留只读，不作中间计划放行门）**：
  `node tests/vm_matrix.mjs --arm merged`（旧 VM 主形态矩阵——VM 入口已
  退役，历史记录保留）；`pnpm exec playwright test -c
  e2e/playwright.config.ts`（旧 Vue 全量套件）；`node
  tests/bench_release_150.mjs`（规模门）；`node
  tests/draft_recovery_matrix.mjs`；probe 家族按各件 --phase 语义。以上
  由 PLAN-057 T-05 统一调度或按需迁移，不在中间计划调用。
- 结果语义：预期缺能力案（unsupported/BLOCKED）按行在册即调查通过，不计
  为功能成功；计数按实录不预设；新红须归因（隔离复跑/基线对照）后处置，
  不无限重试。
- 八项既有局部规范（editor-safety/draft-recovery/document-lifecycle/
  editor-host-capabilities/editor-command-availability/wiki-link-navigation/
  name-search/quick-open）的门链不因发布收口下调；本规范与之冲突时以修
  订计划契约先行，不静默改判。

## 7. 独立文件模式、分格式自选与桌面路由回退（PLAN-050 · SD-01）

> 状态：**已实现，随 PLAN-050 交付（AC-01 / AC-03）**。权威实现：`pac.at`
> （`opens: ".md,.ad"`）、`src/back/{api,wsys,drafts}.at`（`is_standalone` /
> `startup_open` / `open_queue_push` / `open_queue_drain` 与用户数据目录分流）、
> `src/front/{app,editor_store,status_bar}.at`、`scripts/start-editor.mjs`、
> `scripts/file-assoc.mjs`；兄弟仓对齐：`auto-lang` `a2r-std/src/process.rs::args`、
> `auto-ui` `app_registry.rs::normalize_opens` 与 `desktop_host.rs` `FileDropped`、
> `auto-os/apps.manifest`（`jade-edit` → `../auto-jade`, `opens: [".md", ".ad"]`）、
> `auto-explorer/src/front/components/fs_util.at::app_for_ext_with`。
> 验证：`tests/default-editor/050/`。

1. **独立单文件优先入口**：传入显式文件路径（CLI / `--open` / `AUTO_OPEN_PATHS` /
   `AUTO_OPEN_PATH` / 运行中打开队列 / 拖放）且未指定 `AUTO_JADE_WORKSPACE` 时，
   应用直接进入独立文件模式（`standalone_mode=true`，状态栏与活动标签标示「独立
   文件」，不强制展开左侧 `EXPLORER` 工作区栏），不自动扫描或创建知识库目录。
2. **零目录污染**：独立文件模式下，最近文件列表（`recents.txt`）、运行中打开队列
   （`open-queue.txt`）与草稿检查点（`drafts/x1/`、`drafts/v1/`）全部写入用户数据
   目录（`AUTO_JADE_DATA_DIR` → `XDG_DATA_HOME/auto-jade` → `HOME/.local/share/auto-jade`
   → `LOCALAPPDATA`/`APPDATA`），绝不在被打开文件所在目录或进程 cwd 下建 `.auto-jade/`。
3. **重复请求与拖放保护**：冷/暖重复打开或拖入同一文件经 PLAN-045 `tab_ident` 去重，
   仅激活已有标签，绝不重置已编辑的脏缓冲；取消拖放（`FilesHoveredLeft` / `dragleave`）
   零副作用；多文件拖放逐项去重打开。
4. **候选安装与分格式自选（不劫持默认）**：
   - 隔离安装（`node scripts/file-assoc.mjs --home <iso> install`）仅注册候选打开方式
     （`auto-jade.desktop` 与 `text/x-autodown` MIME 定义），绝不改写 `[Default Applications]`。
   - `.md`（`text/markdown`）与 `.ad`（`text/x-autodown`）各自独立自选（`opt-in --ext`）、
     切换至其他程序、单后缀回退（`rollback --ext`）或整体卸载（`uninstall`）；任一后缀
     的变更与回退不得触碰另一后缀；原有未关联态（`none`）卸载后恢复为未关联态。
   - `auto-explorer` 默认保持 `041-auto-edit` 对 `.md` 的既有映射，仅在显式配置
     `AUTO_EXPLORER_EXT_APPS` 逐后缀覆盖时改派。
5. **实测边界与未覆盖项**：
   - 无头环境已实测：`node scripts/editor-check.mjs --plan 050`（4/4 通过，覆盖后端
     独立启动/队列/库外草稿重启恢复、生成 `EditorStore` 另存安全矩阵、无头 Chromium
     独立模式/拖放/另存/真实导入与下载副本、隔离 XDG 逐后缀关联与卸载回滚）及对应
     Rust 单测（`a2r-std::process::args`、`app_registry::normalize_opens`、`desktop_host`
     `FileHovered`/`FileDropped`/`FilesHoveredLeft`）。
   - 未实测（保留限制，不冒签）：真实 Linux/Windows 桌面文件管理器双击冷暖拉起与
     系统 `rfd` 原生模态框交互须在带桌面会话的真机隔离账户上另行复验并回填。

## 8. 启动、输入与索引性能预算及大文件观察边界（PLAN-051 · SD-01）

> 状态：**已实现（T-01..T-03），待复审**。权威实现：`src/front/app.at`（独立首开
> 与工作区延迟索引、去除 `link_index` 双取、`links_seq/gen` 与 `tags_seq/gen` 防旧回填）、
> `src/back/{wsys,api,versioned_save,lifecycle}.at`（`.auto-jade/index-cache/v1/` 按
> `mtime+size+fmt` 键入的增量工作区索引缓存、`dirty.txt`/`gen.txt` 变更失效、损坏回退
> 全量重建与 `/api/index_status` 遍历计数）、`auto-down` `src/editor/engine/parse-cache.ts`
> （`ParseSession` 修订级可取消增量解析缓存）。验证：`tests/default-editor/051/`
> （`run-bench.mjs` + `editor-check.mjs --plan 051`）。

1. **固定确定性语料与样本门槛**：
   - 语料生成器：`tests/default-editor/051/lib/corpus.mjs`，固定生成 **200 页**
     （`120` `.ad` + `80` `.md`，中英文混合、含 frontmatter/tags/aliases/双链/代码块）、
     目录深度至 **8 层**，内置 **100 KiB 日常上界文档**（`d1/d2/d3/d4/d5/d6/d7/日常上界-100k.ad`，
     `104,617 B`），另单列 **1 MiB 压力文档**（`压力测试-1MiB.md`，`1,052,866 B`）及库外独立单文件样本。
   - 语料 SHA-256 指纹：`e468482358239ff9e0943e4deee94810c5650f9c91a814a2fba68db8de68bc55`
     （100 KiB：`862f257be712544d4690611e3e72a108a1c60f313eec4015c31a36a7d55af8fb`；
     1 MiB：`20a88b976fc4b336108ebfc29154e0926276f5739303acdbbe5563508892e62d`）。
   - 统计口径：冷开 ≥30 次、热开 ≥50 次、日常输入 ≥500 次；逐组按升序第 `ceil(0.95 * N)`
     项取 P95，**严禁剔除超时或离群样本**，原始样本保留于 `/home/zpm/autostack/plan-artifacts/plan-051/samples/`。
2. **测量终点与预算门**：
   - **独立单文件零遍历**：独立文件冷开严禁调用 `/api/tree`、`/api/link_index`、`/api/tags_index`、
     `/api/page_names`、`/api/trash_list`，后端 `walk_count === 0` 且文件目录/cwd 零 `.auto-jade/`。
   - **工作区延迟索引**：200 页工作区冷开先打开目标文档并加载树，未打开反链/标签面板时延迟
     `link_index`/`tags_index`，保存单档走增量缓存（仅重解析变更文件，与独立全量重建逐字节一致，
     缓存损坏自动全量回退，陈旧响应按 `seq+gen` 拒绝回填）。
   - **日常预算（单调时钟）**：冷开（无后端进程到内容可见且首键生效）P95 ≤ **2000 ms**；
     热开（已有进程切开另一文件到内容可见）P95 ≤ **500 ms**；日常 100 KiB 连续输入
     （含 ASCII + CJK 组合提交到可见代理帧）P95 ≤ **50 ms**。
3. **1 MiB 大文件单列观察边界（不套小文件时限）**：
   - 1 MiB 文件（`1,052,866 B`）单独记录打开、输入、保存、重开延迟与进程内存峰值
     （后端 RSS / 浏览器 JS Heap），硬性要求：**零崩溃、零丢字、零静默改写，保存与重开逐字节恒等**。
4. **时钟与轨道边界（如实分列，禁止混算）**：
   - 本轮已实测轨道：**Vue + 编译生成 Rust 后端（无头 Chromium `requestAnimationFrame` 代理帧时钟）**，
     实测冷开 P95 独立 `462.1 ms` / 工作区 `450.2 ms`、热开 P95 独立 `32.6 ms` / 工作区 `48.4 ms`、
     100 KiB 500 次输入 P95 `23.0 ms`、1 MiB 打开 `503.7 ms` / 输入 P95 `148.9 ms` / 后端峰值 RSS `31.29 MiB`。
   - **未覆盖项（保留限制，不混算）**：物理原生桌面（AV/Iced）显示呈现时钟（VSync/SwapBuffers 真实帧呈现）
     需在带物理显示会话的真机上经 `--desktop-only` 单独测报，不与无头浏览器代理帧时钟混算。

## 9. 完整回归、候选冻结、缺陷闭环与分格式默认关联门禁（PLAN-057 · SD-01）

> 状态：**已实现（T-01..T-05 自动化收尾就绪；T-03 外部真实作者 5×10 试用与真机 `--desktop-only` 待外部签署）**。
> 权威实现：`scripts/editor-check.mjs`（受限 `--final 057 --candidate <path>` 模式）、
> `tests/default-editor/057/{inventory.json,freeze-candidate.mjs,cases.json,*.test.mjs}`、
> 最终决策报告 `docs/analysis/default-editor-final-report.md`。

1. **受限最终模式与普通计划模式严格隔离（AC-01 / V-01）**：
   - 普通计划定向模式 `node scripts/editor-check.mjs --plan NNN` **严禁**自动进入最终全套模式，且拒绝携带 `--final`、`--candidate` 或 `--report`。
   - 最终全套回归仅允许通过显式受限入口触发：
     `node scripts/editor-check.mjs --final 057 --candidate <candidate.json> [--list] [--desktop-only] [--report <out.json>]`。
   - 启动任何子进程或窗口之前，必须静态强校验：
     1) `inventory.json` 完整覆盖全部 6 个历史锚点（`scripts/gate.mjs`、`tests/vm_matrix.mjs`、`tests/ace_acceptance.py`、`tests/bench_release_150.mjs`、`tests/draft_recovery_matrix.mjs`、`tests/test_061_theme.py`）、全部实存 `tests/probe_*.mjs` 与 `e2e/*.spec.ts`，逐项注明 `runnable` / `migrated` / `retired-vm` 及替代计划；
     2) 覆盖全部 16 个计划 `041`–`056` 的每个 `cases.json` 用例且无重复 ID、无遗漏、选择集非空；
     3) 覆盖三上游（`auto-down` TS+Rust、`auto-ui` compiler+runtime 编辑域、`auto-lang` `a2r-std`+`auto-host-runtime`）及 `.md`/`.ad` 独立回退探针。
   - `--final 057 --candidate <path> --list` 必须零子进程、零窗口完成全部静态校验并打印计划执行清单。
2. **单候选冻结与逐后缀回退前置门（AC-04 / V-04）**：
   - 冻结脚本 `tests/default-editor/057/freeze-candidate.mjs` 将四仓（`auto-jade`、`auto-ui`、`auto-down`、`auto-lang`）与外部参照仓（`auto-os`、`auto-explorer`）提交、工具链版本、10 项构建工件 SHA-256 及 `.md`/`.ad` 各自原处理器与回退命令写入 `e2e/.runtime/default-editor/057/candidate.json`（不入库）。
   - `--final 057` 启动前必须校验：① 候选规范指纹自洽；② 实存四仓 git HEAD 与清单一致；③ 全部构建工件实时 SHA-256 无篡改；④ `.md` 与 `.ad` 双后缀均具备明确的 `original_handler`（含显式 `"none"`）及独立回退命令。任一缺失或篡改立即 exit 2 拒绝。
   - 遵照 §2.4 不自引用循环摘要原则，入库收尾报告同时记录代码冻结指纹（`fingerprint`）与对纯文档提交不变的产物指纹（`artifact_fingerprint`），而运行时 `final-run.json` 必须精确绑定当前 `candidate.json` 的 `fingerprint`。
3. **跨计划缺陷闭环契约（AC-02 / V-02）**：
   - 最终窗口发现的任何缺陷（含真实产品回归与测试/环境漂移）均须按 `DEF-057-NN` 编号入账，登记来源 AC、最小复现输入、修前实测与预期、责任仓、修复提交、永久回归用例及同候选复验结果。
   - 代码或构建产物发生变化后，必须重新冻结候选并整套重跑，严禁拼凑不同候选的绿色片段。
4. **真实作者试用诚实门与分格式默认关联签署（AC-03 / AC-05）**：
   - 至少 5 位真实作者连续 10 个工作日自愿试用（覆盖 `.md` 项目与 `.ad` 库，使用隔离副本不改真实默认关联）为硬性外部人工门禁，**严禁**用自动脚本、回放循环或模拟日志替代。
   - 放行结论按 `平台 × 轨道（Vue / Native AV） × 格式（.md / .ad） × 模式（源码 / 富文本）` 逐行独立签署。任一必需项（单候选无头全套、对应平台 `--desktop-only` 真机项、T-03 5×10 真实作者试用、零未关闭共享/阻断缺陷、双后缀实机回退）未满足时，必须诚实签署 `暂缓默认切换（保留现有关联；可开放隔离副本自选试用）` 并列明阻断项，禁止以暂缓冒充建议默认。
   - 无论任何结论，均不自动修改用户真实系统文件关联、不自动打标签或发布。
