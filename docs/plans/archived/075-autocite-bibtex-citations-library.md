---
plan_id: PLAN-075
status: done
feature_name: AutoCite 本地学术书目库（BibTeX / CSL-JSON）、[@citekey] 补全与参考文献引擎
author: [codex]
created_at: 2026-12-26T14:48:00Z
updated_at: 2026-12-26T16:15:00Z
plan_revision: 1
current_step: 5
total_steps: 5
depends_on: [PLAN-074]
affects: [auto-jade]
supersedes_spec_components:
  - docs/specs/editor-host-capabilities.md
  - docs/specs/editor-safety.md
new_spec_components: []
touched_goals:
  - docs/analysis/2026-12-25-beyond-obsidian-notion-phase3-roadmap.md#plan-075
---

# PLAN-075 · P1 · AutoCite 本地学术书目库（BibTeX / CSL-JSON）、`[@citekey]` 补全与参考文献引擎

## 0. 变更摘要

**auto-jade 牵头。** 交付原生 **AutoCite 本地学术书目与参考文献工作台**，全面补齐 Notion 缺失的学术引文能力并终结 Obsidian 多插件拼装体验，与 AutoPub 出版工作流形成端到端学术写作闭环：
1. **多源纯文本书目联合索引（`GET /api/citations_index`）**：纯只读扫描工作区规范非符号链接 UTF-8 `*.bib`（BibTeX）、`*.csl.json`（CSL-JSON）及含 `citekey:` YAML Frontmatter 的文献笔记，统一抽取结构化元数据（`citekey`、`entry_type`、`title`、`authors`、`year`、`venue`、`doi`、`url`、`source_file`、`line`、`note_path`），同时扫描全库 `.md`/`.ad` 文档（严格跳过 Frontmatter、多长度围栏代码块、行内反引号）解析 Pandoc/AutoDown 标准引用 `[@citekey]` 与复合引用 `[@k1; @k2, p. 12]`，精确归档反向引用位置 `cited_by`（路径、行号、UTF-8 字节偏移）与未解析引用 `unresolved_keys`，全程 **100% 零写盘**。
2. **安全 BibTeX 追加与文献笔记排他创建（`POST /api/citation_add_bib`、`POST /api/citation_create_note`）**：
   - `citation_add_bib`：强校验 `citekey`（`[A-Za-z0-9_.:-]+`）、拒绝重复 `citekey` 与符号链接/路径穿越，对值中的控制字符与未平衡花括号做净化，缺失目标 `.bib` 时排他新建 `references.bib`，已有时按 PLAN-044 `expected_version` 原子追加且原有字节 100% 逐字节保真；
   - `citation_create_note`：排他创建 `literature/<citekey>.ad`（绝不覆写既有文献笔记），自动填入规范 YAML 元数据与阅读笔记骨架。
3. **三大引文样式引擎 + AutoCite 双模工作台 + 编辑器深度联动（Ribbon 书目图标 / `Ctrl+Shift+Q` / 视图菜单 / 命令面板）**：
   - 原生确定性格式化 **GB/T 7714-2015（中国国标）**、**APA 7th**、**IEEE** 三种标准参考文献格式；
   - 双模视图：**全库书目**（关键词/作者/年份筛选、`已引用/未引用/有文献笔记` 分栏、新增 BibTeX、`插入 [@citekey]` 单步 `Ctrl+Z` 撤销事务、打开/创建文献笔记、点击反链精确跳行）与 **本文参考文献**（直接解析活动编辑器内存缓冲含未保存修改，零写盘实时生成去重排序参考文献表、标出缺失引用，一键复制或单步可撤销插入文档末尾）；
   - **编辑/阅读原生集成**：源码模式下输入 `[@` 触发快速 `citekey` 自动补全（复用 PLAN-060 补全桥，单步 `Ctrl+Z` 撤销）；预览/阅读模式下悬停 `[@citekey]` 显示精致书目浮卡。

## 1. 目标

让学者、工程师与技术作者直接在本地 `.bib` + `.md`/`.ad` 纯文本仓库内完成文献管理、写作引用、反链溯源与标准参考文献排版，零云端锁定、零插件碎片。

## 2. 架构方案

| 模块 | 交付责任 |
| --- | --- |
| `src/back/citations.at` + `src/back/api.at` | 新增 `GET /api/citations_index`（纯只读解析工作区 `.bib`、`.csl.json` 与 `citekey:` 文献笔记，扫描全库 `.md`/`.ad` 引文位置并跳过 FM/多长度围栏/行内反引号，汇总 `entries`、`cited_by`、`unresolved`，损坏 `.bib`/`.csl.json` 隔离记 `parse_warnings` 绝不崩溃）、`POST /api/citation_add_bib`（安全校验 + 查重 + PLAN-044 排他新建或 `expected_version` 保真追加 `.bib`）、`POST /api/citation_create_note`（校验 `citekey` 并排他新建 `literature/<citekey>.ad`，绝不覆写）。 |
| `src/front/citations_panel.at` + `scripts/autocite-client.ts` + `src/front/{app,editor_store}.at` + `scripts/regen-vue.mjs` | 交付 AutoCite 双模学术书目工作台（Ribbon `.jade-ribbon-citations` / `Ctrl+Shift+Q` / 视图菜单 / `Ctrl+Shift+P`）、GB/T 7714 / APA 7th / IEEE 确定性格式化引擎、新增 BibTeX 表单、源码编辑器单步 `Ctrl+Z` 插入 `[@citekey]` 与参考文献节、源码 `[@` 自动补全联动以及阅读/预览态 `[@citekey]` 只读悬停书目卡片；完整浮层互斥、开启同步离焦 `.cm-content` + 聚焦 `.jade-cite-shell`、全量 `escapeHtml` 防 XSS、守卫 `Escape` 焦点归还。 |

## 3. 详细设计

### 界面设计图

![PLAN-075 AutoCite 本地学术书目库与参考文献工作台设计图](../attachments/designs/075-autocite-bibtex-citations-library.jpg)

### 核心规格
- **BibTeX / CSL-JSON 健壮解析**：支持 `@article`/`@book`/`@inproceedings`/`@incollection`/`@misc`/`@techreport`/`@phdthesis` 等条目类型（大小写无关），支持嵌套花括号 `{Auto{Jade}}`、引号值、多行字段与 `%` 行注释，损坏或截断的 `.bib`/`.csl.json` 记录至 `parse_warnings` 而不阻断其余合法条目加载。
- **引文语法边界与代码免疫**：正文 `[@citekey]` 扫描严格跳过 BOM+CRLF YAML Frontmatter、多长度围栏代码块（```` ``` ```` / `~~~`）与单/多反引号行内代码；杜绝邮箱 `user@host.com` 或代码数组 `[a@b]` 误判（仅匹配紧随 `[` 或 `;` 后空白的 `@key`，且 `key` 首字符为字母或数字）。
- **单步可撤销插入与 PLAN-044 写盘守卫**：前端向当前源码编辑器插入 `[@citekey]` 或参考文献节走 CM6 隔离单步事务（一次 `Ctrl+Z` 完整还原），只读/预览态自动提示并阻断写入；后端追加 `.bib` 与新建文献笔记严格走工作区规范非软链校验与 PLAN-044 排他/版本锁。

### 规范增量
- SD-01 · `docs/specs/editor-host-capabilities.md` · 新增 §1.30（AutoCite 本地 BibTeX/CSL-JSON 书目库、GB/T 7714 / APA / IEEE 渲染与 `[@citekey]` 补全悬停）。
- SD-02 · `docs/specs/editor-safety.md` · 新增 §21（AutoCite 书目解析隔离、`.bib` 无损版本追加、文献笔记排他创建与防 XSS 契约）。

## 4. 测试设计（`tests/default-editor/075/`，每案 `wallMs <= 10000 ms`）
- `075-v01-citations-backend`：验证 `citations_index` 纯只读解析多行嵌套花括号 `.bib`、`.csl.json` 与 `citekey:` 文献笔记，准确抽取正文 `[@k1]` 与 `[@k1; @k2, p. 5]` 反链行号，严格跳过 Frontmatter/围栏代码/行内反引号及邮箱字符串，损坏 `.bib` 安全记录 `parse_warnings` 不崩溃且全程零写盘；验证 `citation_add_bib` 排他建库、逐字节保留既有 `.bib` 字节追加、拦截重复 `citekey` / 非法 `citekey` / 过时 `expected_version` / 软链穿越；验证 `citation_create_note` 排他建页且已有笔记零覆写。
- `075-v02-autocite-workbench-vue`：无头 Chromium 验证 `Ctrl+Shift+Q` / Ribbon / 命令面板打开与互斥、开启即离焦 `.cm-content`、全库书目搜索与 `已引用/未引用` 筛选、GB/T 7714 / APA / IEEE 实时切换渲染、点击 `插入 [@citekey]` 后单步 `Ctrl+Z` 完整撤销、新增 BibTeX 条目并即时刷新、创建文献笔记、切换「本文参考文献」模式实时读取未保存内存脏稿（零写盘）并检测缺失引用、反链精确跳行、XSS 恶意标题/作者严格转义、`Escape` 归还焦点及明暗双主题截图。

## 5. 执行步骤
- [x] T-01（work · V-01/AC-01）实现 `src/back/citations.at` + `src/back/api.at`（BibTeX/CSL-JSON/文献笔记联合解析、正文引文反链扫描、`.bib` 版本化无损追加与文献笔记排他新建）。（已于 Round 2 完成 `F-01`/`F-02` 定向修复）
- [x] T-02（work · V-02/AC-02）实现 `src/front/citations_panel.at` + `scripts/autocite-client.ts`（双模学术工作台、GB/T 7714 / APA / IEEE 引擎、`[@` 补全与预览悬停卡、焦点隔离与互斥）。
- [x] T-03（work）补齐 `tests/default-editor/075/`、明暗双主题截图与 SD-01/SD-02，确认 `--plan 075` 连续 2 轮全绿及 `--plan 073`/`074` 零回归。（已补齐 `F-01`/`F-02` 回归断言并连续 2 轮全绿）
- [x] T-04（review）独立终审并出具 `docs/reviews/PLAN-075-review.md`。
- [x] T-05（merge）fast-forward 合入、归档并清理 `.wt/jade-075`。

## 6. 复审记录
- 2026-12-26 · `stage: new` · PLAN-075 r1 · `outcome: pass` · `next: work`。
- 2026-12-26 · `stage: work` · PLAN-075 r1 · T-01..T-03 全部交付：`src/back/citations.at` + `src/back/api.at`、`src/front/citations_panel.at` + `scripts/autocite-client.ts` + `src/front/{editor_store,pkm_util,app}.at` + `scripts/regen-vue.mjs`、`tests/default-editor/075/`、`docs/specs/editor-host-capabilities.md` §1.30、`docs/specs/editor-safety.md` §21 及明暗双主题视觉截图验收（`plan-artifacts/plan-075/v01-autocite-{dark,light}.png`）；`--plan 075` 连续 2 轮全绿（`075-v01` 69/69、`075-v02` 35/35，均 `wallMs <= 10000 ms`），`--plan 074` 与 `--plan 073` 零回归 · `next: review`。
- 2026-12-26 · `stage: review` · PLAN-075 r1 · `reviewed_commit: 8c74ff2` · `outcome: needs_fix` · 独立终审发现 2 条可复现后端阻断缺陷（`F-01`：`ct_sanitize_bib_field` 未中和尾部奇数个 `\` 导致 `citation_add_bib` 写入 `{...\}` 破坏 `.bib` 并丢失条目；`F-02`：`ct_sanitize_bib_field` 与 `ct_clean_bib_value` 在 `\` 后硬编码 `+2` 字节切片导致多字节 UTF-8 中文字符被静默删毁）；前端对抗探针 22/22 PASS、15 浮层双向互斥 15/15、视觉双主题通过、`--plan 075` 2 轮全绿及 `074`/`073` 零回归；重开 T-01/T-03，详见 [PLAN-075-review.md](../../reviews/PLAN-075-review.md) · `next: work`。
- 2026-12-26 · `stage: work` · PLAN-075 r1 (Round 2 fix) · 定向闭环 `F-01` 与 `F-02`：① `src/back/citations.at` 新增 `ct_guard_trailing_backslashes` 并将 `\\` 纳入 `ct_clean_bib_value` 反转义，确保字段末尾 1/2/3+ 个连续反斜杠均不转义闭合 `}` 且零告警精确往返；② `ct_sanitize_bib_field`（Pass 1/2）与 `ct_clean_bib_value` 在 `\` 后全面改用 UTF-8 标量宽度 `cw(s, pos + 1)` 步进与切片（全文件反斜杠循环审计零残留）；③ `tests/default-editor/075/v01-citations-backend.test.mjs` 新增 `F-01`（尾部 1/2/3 个反斜杠）与 `F-02`（`测试\中文 {未闭合` / `\中文` / `李\明` / `王\芳`）回归断言（82/82）；重编后端并复跑 `--plan 075` 连续 2 轮全绿（Run 1: `578 ms` / `6025 ms`，Run 2: `598 ms` / `5959 ms`，均 `<= 10000 ms`）· `next: review`。
- 2026-12-26 · `stage: review` · PLAN-075 r1 (Round 2) · `reviewed_commit: ef880d8` · `outcome: pass` · 聚焦复审验证 `F-01`、`F-02` 全部闭环（Round 2 专项对抗探针 31/31 PASS，覆盖单 `\` / 2-4 尾部 `\` / 中间 `\\` / `a\{b}` / `a\\{b` / 3 字节中文与 4 字节 Emoji 组合，BOM+CRLF 原字节 100% 逐字节保真且零告警）；`--plan 075` 连续 2 轮 2/2 全绿（`075-v01` 82/82 `581/579 ms`、`075-v02` 35/35 `6516/6178 ms`，全案 `<= 10000 ms`），0 条未闭环阻断发现；SD-01/SD-02 冻结一致，勾选 T-04，详见 [PLAN-075-review.md](../../reviews/PLAN-075-review.md) · `next: merge`。
- 2026-12-26 · `stage: merge` · PLAN-075 r1 · `outcome: done` · fast-forward 合入 `auto-jade@main`（`8c74ff2` / `ef880d8` / `e34722e`），归档至 `docs/plans/archived/075-autocite-bibtex-citations-library.md`，已清理 `.wt/jade-075` 与 `plan-075-dev`。
