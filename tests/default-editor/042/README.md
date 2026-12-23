# tests/default-editor/042

PLAN-042 定向测试清单与用例（仅本计划新增能力）：两种格式的**原文范围**与**保真样本**。
Rust 与 TS 在同一份原文上定位同一段内容；定位不可信时整批拒绝回写。

- `cases.json` — 选择器清单；`node scripts/editor-check.mjs --plan 042 --list` 只列清单，
  `node scripts/editor-check.mjs --plan 042` 跑无头项（5 案，均 ≤10 s）。
- `fixtures/directed/` — 28 份逐字节定向输入（空文、中文与 emoji、BOM+YAML+CRLF 后的两个
  同名链接、混合换行、尾空行、表格与属性行、缩进/围栏代码、图片标题、转义、未知扩展、双链…）。
- `fixtures/readme-db45539/` — 本仓两份 README 在 `db45539` 的只读副本。
- `expectations.json` / `manifest.json` — 独立预期与哈希：由 `tools/make-expectations.py`
  从**字面字节锚点与普通正则**推导，不经引擎；每个编辑写明所在字节区间与被替换的原文。
  含 14 页完整样例（保留 YAML）与 14 篇去头正文（13 篇非空；评估口径，单独报告）。
- `batches.json` — V-03 的拒绝/接受补丁批（auto-down 的引擎语料由此派生）。
- `lib/` — 驱动：定位引擎（`AUTODOWN_ENGINE_DIR` → 同组工作树 → 主检出），构造逐字节
  请求，比对两端应答。`.work/` 为可再生暂存，`.results/` 为各案结果。

## 两端的实际消费路径

| 端 | 路径 | 准备（日常用例不构建） |
| --- | --- | --- |
| TS（Vue） | `@autodown/engine` 的 `./parser` 出口源码，由 vitest 在引擎包内运行 `source-map-042.projection.test.ts` | 引擎工作区 `pnpm install` |
| Rust（原生） | `autodown-core` crate（`autodown_editor` 消费同一 crate），经 `rust/target/debug/source-map-042 serve` | `cargo build --manifest-path <engine>/rust/Cargo.toml --bin source-map-042` |

缺准备物时用例以具名的 preparation failure 失败，不隐式构建。

| 用例 | 验证 |
| --- | --- |
| `042-v01-fixtures` | 夹具哈希、README 副本等于 `db45539` 的 blob、预期区间落在码点边界、区间切片即原文 |
| `042-v01-parity` | 58 份输入（定向 28、样例页 14、README 2、去头正文 14）两端应答逐字节相同；链接与独立预期双向相等；整文件与正文两种口径分别报告 |
| `042-v02-roundtrip` | BOM/YAML/CRLF/中文/emoji 之后的第二个同名链接被选中、第一个不动；代码、围栏、缩进代码、转义、`[[[` 不产生链接；原文→编辑→逆转逐字节回到原文与修订 |
| `042-v03-reject` | 旧修订、越界、切进 emoji、BOM 区、重叠：整批拒绝并列出原因，文件与修订不变；混入的合法编辑不生效；单独合法编辑只改指定区间 |
| `042-engine-corpus` | 引擎自身的 TS 语料（仅 `source-map-042*.test.ts`，零失败零跳过）与 Rust 同语料 |

完整功能测试套件只在 PLAN-057 最终阶段执行；本目录不调用 gate、vm_matrix 或 e2e。
