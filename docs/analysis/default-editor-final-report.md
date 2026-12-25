# AutoJade 默认编辑器收尾回归与默认关联决策报告（PLAN-057）

> 编制日期：2026-12-25  
> 关联计划：[PLAN-057](../plans/057-final-regression-and-bugfix.md) · 规范增量：[release-readiness.md §9](../specs/release-readiness.md#9-完整回归候选冻结缺陷闭环与分格式默认关联门禁plan-057--sd-01)  
> 总结论（AC-05 诚实签署）：**自动化单候选完整无头回归全绿（74/74 实跑通过、0 失败、14,735 项断言/单测通过），但因外部 5 位真实作者 × 10 工作日自愿试用（T-03 / AC-03）及物理桌面/Windows 双击真机验证（`--desktop-only` 35 项）尚未在外部环境执行，全部平台 × 格式（`.md`/`.ad`）× 编辑模式（源码/富文本）统一签署：`暂缓默认切换（保留现有关联；可开放隔离副本自选试用）`。**

---

## 1. 单候选指纹与脱敏候选清单（T-04 / AC-04）

为满足 `release-readiness.md` §2.4（文档不自引用自身 commit hash 以避免循环摘要），本报告同时记录：

- **代码冻结候选提交指纹（`J1` 整套完整回归基线）**：`a64d52a053a2595ebb8bcef4cc26da52044d3be86d9248924c17294cbdb1d60e`
- **构建产物与上游不变量指纹（`artifact_fingerprint`，文档收尾提交后逐字节不变）**：`ff660993c3b94e587f9150a2debbdf439866934940677bb19d28c6eec4ddaaec`
- **本地冻结清单路径（gitignored 运行时工件）**：`e2e/.runtime/default-editor/057/candidate.json`
- **单候选完整回归机器报告路径**：`/home/zpm/autostack/plan-artifacts/plan-057/final-run.json`（代码冻结基线备份：`final-run-code.json`）

### 脱敏候选清单副本（Sanitized `candidate.json`）

```json
{
  "schema_version": 1,
  "plan": "057",
  "generated_at": "2026-12-25T09:00:40.490Z",
  "fingerprint": "a64d52a053a2595ebb8bcef4cc26da52044d3be86d9248924c17294cbdb1d60e",
  "artifact_fingerprint": "ff660993c3b94e587f9150a2debbdf439866934940677bb19d28c6eec4ddaaec",
  "repos": {
    "auto-jade": { "branch": "plan-057-dev", "commit": "ca068120704ac87ee11254cb46705dc8a4479ca9", "dirty": false },
    "auto-ui": { "branch": "plan-057-dev", "commit": "14f3b6367868b0096aa7b0e593e4288f229b7e13", "dirty": false },
    "auto-down": { "branch": "plan-057-dev", "commit": "99b994bc08662b7e25dc9bb5129aebd79c5e2b7f", "dirty": false },
    "auto-lang": { "branch": "plan-057-dev", "commit": "b10a78911f4b399f8165ebe0d8158750134485ad", "dirty": false },
    "auto-os": {
      "branch": "spark-desktop-parity",
      "commit": "49e460b8bfaf6ca8684d07ea8e945e9a58d16901",
      "main_commit": "758502029b9ec663077746a2520533f4e6e6b9bf",
      "note": "read-only external ref; 050-v03 verifies main:apps.manifest"
    },
    "auto-explorer": { "branch": "main", "commit": "2d2d609e4efe59d1abadc00bc538bb8786428f57", "dirty": false }
  },
  "toolchain": {
    "node": "v24.24.0",
    "pnpm": "12.29.0",
    "cargo": "cargo 1.100.1 (3acc79c0c 2026-11-05)",
    "rustc": "rustc 1.100.1 (20ddd0171 2026-11-25)",
    "auto_cli": "auto 0.1.0+v0.6-pre-1277-legacy-retire-71-ge70dca7",
    "platform": "linux-arm64",
    "os_release": "6.11.0-1014-nvidia"
  },
  "artifacts": [
    { "id": "auto-jade-pnpm-lock", "size_bytes": 994, "sha256": "901aa368197c4e20ebc00a766e850f430a34a2a1e69a97ee72189eee58e261b1" },
    { "id": "auto-down-pnpm-lock", "size_bytes": 135537, "sha256": "6d7fb6000546a9f58a65fc61ff70248d67c5b3f54ae2defd005ff188be36c0e2" },
    { "id": "engine-dist-index", "size_bytes": 1127, "sha256": "35d0e82ed1b2df049fe2c9e58a96b811a772871785e913fbbdb37c5364ecae0a" },
    { "id": "engine-dist-parser", "size_bytes": 1350, "sha256": "5436c26b3e457a61fa8396065d3217cff4840ebf41ab37d5bbb44a258cbe65e8" },
    { "id": "engine-dist-editor", "size_bytes": 4844, "sha256": "b40beff8f4cfae5b2293c72f116b75c6ff8d8d2d866514e2fc5a9bbae04373ee" },
    { "id": "engine-dist-stamp", "size_bytes": 65, "sha256": "fe13d59098cfdc1645c6cdb433f25505bdff5ba4eb00d3ab77610214a1777657" },
    { "id": "auto-ui-tool-bin", "size_bytes": 390937192, "sha256": "c1c3d0cae1dcf07caf9d50f20f16b8d001722d409846f06214198d5a6509a588" },
    { "id": "auto-cli-bin", "size_bytes": 134084144, "sha256": "94d0bbc0da8cd28759a4faa857d98d8f1b2e90b367cee6591513e289c766e39c" },
    { "id": "compiled-backend-bin", "size_bytes": 54407728, "sha256": "f5a78fd40bf2e02d0e14fc141d4f9f22871035507b151b191ebe6b2b336d5634" },
    { "id": "vue-dist-index", "size_bytes": 5030, "sha256": "48a29fd24ba954d3d03a041770b919f7a2e0a3e4dd12f0c7e75990f3ce600225" }
  ],
  "rollback": {
    ".md": {
      "mime": "text/markdown",
      "original_handler": "none",
      "candidate_desktop": "auto-jade.desktop",
      "rollback_cmd": "node scripts/file-assoc.mjs --home <isolated-dir> rollback --ext .md",
      "uninstall_cmd": "node scripts/file-assoc.mjs --home <isolated-dir> uninstall",
      "verified_by": "050-v03-assoc-rollback",
      "isolated_verified": true,
      "real_desktop_switched": false
    },
    ".ad": {
      "mime": "text/x-autodown",
      "original_handler": "none",
      "candidate_desktop": "auto-jade.desktop",
      "rollback_cmd": "node scripts/file-assoc.mjs --home <isolated-dir> rollback --ext .ad",
      "uninstall_cmd": "node scripts/file-assoc.mjs --home <isolated-dir> uninstall",
      "verified_by": "050-v03-assoc-rollback",
      "isolated_verified": true,
      "real_desktop_switched": false
    }
  }
}
```

---

## 2. 完整回归总账（同候选应跑 / 实跑 / 通过 / 失败 / 跳过）

执行命令：

```bash
node scripts/editor-check.mjs --final 057 \
  --candidate e2e/.runtime/default-editor/057/candidate.json \
  --report /home/zpm/autostack/plan-artifacts/plan-057/final-run.json
```

### 2.1 总览汇总

| 分类 | 应跑（登记项） | 实跑 | 通过 | 失败 | 跳过 | 通过断言 / 单测数 | 跳过说明 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 旧版能力对账（`inventory.json#legacy`） | 39（可直跑 0） | 0 | 0 | 0 | 0 | — | 11 项已迁移至 041–056 等价用例；28 项属旧 VM/Windows 前提已退役并逐项映射 |
| 计划套件无头项（`041`–`056`） | 66 | 66 | 66 | 0 | 0 | 11,924 断言 | 零跳过，全部高于 `expected_assertions` 下限 |
| 计划套件真机桌面项（`--desktop-only`） | 35 | 0 | 0 | 0 | 35 | 0 | 无头 Linux 环境无物理显示会话；明确记为跳过并阻断默认切换 |
| 上游完整功能套件（`auto-down` / `auto-ui` / `auto-lang`） | 7 | 7 | 7 | 0 | 0 | 2,772 单测 | 见 §2.3（含未过滤套件中无关域前置失败的透明披露） |
| 逐后缀隔离回退专项（`rollback-050-md-ad`） | 1 | 1 | 1 | 0 | 0 | 39 断言 | 覆盖 `.md` 与 `.ad` 独立安装、单撤回、互不串扰与完整卸载 |
| **总计（`--final 057`）** | **109** | **74** | **74** | **0** | **35** | **14,735** | 35 项桌面真机项 + T-03 人类试用保留为外部阻断项 |

### 2.2 分计划明细（`041`–`056`）

| 计划 | 责任主仓 | 无头应跑 / 实跑 / 通过 | 实测断言数 | 桌面跳过项 | 备注 |
| --- | --- | --- | ---: | ---: | --- |
| `041` 质量门与定向选择器 | `auto-jade` | 1 / 1 / 1 | 17 | 0 | 选择器负例与范围守卫全绿 |
| `042` 语法保真、源位置与往返 | `auto-down` / `auto-jade` | 5 / 5 / 5 | 4,425 | 0 | 双端 TS/Rust 对照 + 拒改矩阵全绿 |
| `043` 原生/Vue 源码编辑器基座 | `auto-ui` / `auto-jade` | 7 / 7 / 7 | 4,536 | 22 | 含 `DEF-057-07/09/12` 闭环后复验全绿；22 项桌面/AV/Vue 真机项待物理桌面 |
| `044` 版本化保存与冲突保护 | `auto-jade` | 4 / 4 / 4 | 1,007 | 4 | 含 `DEF-057-03` 真缺陷修复后复验全绿；4 项桌面项待物理桌面 |
| `045` 草稿防丢与强杀恢复 | `auto-jade` | 5 / 5 / 5 | 262 | 4 | 含 `DEF-057-10` 并发双发修复后复验全绿；4 项桌面项待物理桌面 |
| `046` 双链、反链与相对链接导航 | `auto-jade` / `auto-down` | 5 / 5 / 5 | 146 | 5 | 含 `DEF-057-08/11` 闭环；5 项 AV 桌面项待物理桌面 |
| `047` 工作区文件生命周期 | `auto-jade` | 4 / 4 / 4 | 248 | 0 | 含 `DEF-057-05` 零写盘回归修复后全绿 |
| `048` 输入法、剪贴板与编辑命令 | `auto-ui` / `auto-jade` | 5 / 5 / 5 | 159 | 0 | 含 `DEF-057-02/08` 闭环后全绿 |
| `049` 文内查找替换与视图记忆 | `auto-jade` / `auto-down` | 5 / 5 / 5 | 136 | 0 | 含 `DEF-057-11` 隔离修复后全绿 |
| `050` 独立单文件、另存与关联回退 | `auto-jade` / `auto-lang` | 4 / 4 / 4 | 143 | 0 | 含 `DEF-057-04` 另存弹窗劫持修复与 `DEF-057-09` 跨树路径修复后全绿 |
| `051` 启动、输入与增量索引性能 | `auto-jade` / `auto-down` | 3 / 3 / 3 | 117 | 0 | 含 `DEF-057-06` 1 MiB 大纲卡顿修复后 1 MiB 稳定全绿 |
| `052` 受限保真富文本与编辑模式 | `auto-down` / `auto-jade` | 4 / 4 / 4 | 223 | 0 | 100% 通过 |
| `053` 文档大纲、锚点与阅读模式 | `auto-jade` / `auto-down` | 4 / 4 / 4 | 123 | 0 | 含 `DEF-057-09` 二进制探测修复后全绿 |
| `054` 本地附件、图片与静态引用 | `auto-jade` / `auto-ui` | 3 / 3 / 3 | 125 | 0 | 100% 通过 |
| `055` 本地历史快照、差异与恢复 | `auto-jade` | 3 / 3 / 3 | 128 | 0 | 100% 通过 |
| `056` 三栏写作工作区、专注与重置 | `auto-jade` / `auto-ui` | 4 / 4 / 4 | 129 | 0 | 含 `DEF-057-09` 修复后全绿 |

### 2.3 上游完整功能套件明细与透明披露

| 套件 ID | 责任仓 | 实跑命令 | 结果 | 实测数量 | 备注与未过滤域披露 |
| --- | --- | --- | --- | --- | --- |
| `upstream-autodown-vitest` | `auto-down` | `pnpm exec vitest run src` | PASS | 1,026 passed, 0 failed, 1 skipped | 跳过项为环境变量门控的 `source-map-042.projection.test.ts`，已由 `042-v01-parity`/`042-v02-roundtrip`/`042-v03-reject` 实跑覆盖 |
| `upstream-autodown-inline-palette` | `auto-down` | `node --test scripts/inline-palette.test.mjs` | PASS | 2 passed, 0 failed | 独立 `node:test` 脚本（避免裸 `vitest run` 误拾） |
| `upstream-autodown-rust` | `auto-down` | `cargo test --manifest-path rust/Cargo.toml` | PASS | 21 passed, 0 failed | 覆盖 lib + 8 个集成测试文件 |
| `upstream-autoui-compiler` | `auto-ui` | `cargo test -p auto-ui-compiler --lib` | PASS | 1,230 passed, 0 failed, 2 ignored | 含 `DEF-057-01` 修复 |
| `upstream-autoui-runtime-editor` | `auto-ui` | `cargo test -p auto-ui-runtime --lib --features "ace-bridge autodown" -- code_editor::core autodown_editor autodown_render workspace_layout desktop_host app_registry shortcut_lookup_tests` | PASS | 247 passed, 0 failed, 4 ignored | 含 `DEF-057-02` 修复。**透明披露**：全量未过滤 `auto-ui-runtime --lib` 另含约 14 个既有非编辑器/Windows/RQHost 域失败（`osconfig_daemon`、`daemon_instance`、`rq_wire`/`rq_probe`/`rq_cells`、`terminal_pixel_tests`、`ace_node_desktop::widgets::svg`、`virtual_list`、`ape` LSP），与 AutoJade 编辑器消费面无关，不隐藏、不混淆 |
| `upstream-autolang-a2r-std` | `auto-lang` | `cargo test -p a2r-std --lib` | PASS | 104 passed, 0 failed | **透明披露**：未过滤 `a2r-std --tests` 在 `tests/http_client.rs` 含 3 个 `plan724_native_*` SSE 流式集成既有失败，AutoJade 不消费 HTTP SSE 客户端 |
| `upstream-autolang-host-runtime` | `auto-lang` | `cargo test -p auto-host-runtime --lib --tests` | PASS | 142 passed, 0 failed | 全部通过 |

### 2.4 旧版套件对账摘要（39 项）

完整逐项映射存储于 [`tests/default-editor/057/inventory.json`](../../tests/default-editor/057/inventory.json)：

- **已迁移至 `041`–`056`（11 项）**：`tests/draft_recovery_matrix.mjs` → `045`、`tests/bench_release_150.mjs` → `051`、`tests/test_061_theme.py` → `056`、`e2e/*.spec.ts` 中 8 项核心交互/路由/布局回归 → `043`/`046`/`047`/`048`/`049`/`052`/`054`/`056`。
- **已退役（依赖旧 VM / Windows 专属前提，28 项）**：`scripts/gate.mjs`、`tests/vm_matrix.mjs`、`tests/ace_acceptance.py`、23 个 `tests/probe_*.mjs` 历史探针及 2 个旧 VM 专用 `e2e/*.spec.ts`，全部在 `inventory.json` 中记录退役原因与替代规范/计划编号。

---

## 3. T-02 跨计划缺陷台账（12 项闭环，含 6 项真实产品回归）

所有缺陷均在本轮 041–056 集成回归中由真实失败捕获、定位根因、提交修复并在同一候选上复验通过（原始初扫日志留存 `/home/zpm/autostack/plan-artifacts/plan-057/initial-sweep/`）：

| 缺陷号及来源 AC | 类别 / 严重度 | 复现输入与预期/实测 | 责任仓与修复提交 | 永久用例与复验结果 | 残余风险 |
| --- | --- | --- | --- | --- | --- |
| `DEF-057-01` (AC-02 / 046) | 上游金样本漂移 / P2 | `cargo test -p auto-ui-compiler --lib`：`test_a2vue_markdown` 缺 PLAN-046 新增的 `:doc-links="false"` | `auto-ui` (`14f3b636`, `input.expected.vue`) | `upstream-autoui-compiler`：1,230/1,230 PASS | 无 |
| `DEF-057-02` (AC-02 / 048,054) | 上游单测回归 / P1 | `core_external_dirty_roundtrip` 在 PLAN-048 空缓冲安全剪切下 panic 污染全局锁导致 35+ 连带失败；`renders_inline_image` 未适配 PLAN-054 外链拦截占位 | `auto-ui` (`14f3b636`, `core/mod.rs`, `autodown_render.rs`) | `upstream-autoui-runtime-editor`：247/247 PASS | 非编辑器域既有失败已单独披露 |
| `DEF-057-03` (AC-02 / 044-AC-03) | **产品回归** / P1 | `044-v03-backend`：临时文件清理失败时，PLAN-055 历史提交覆盖了 `pf[2]` 中的 `cleanup-failed: <path>`，丢失错误提示 | `auto-jade` (`ca06812`, `src/back/versioned_save.at`) | `044-v03-backend`：63/63 PASS（044 全组 4/4） | 无 |
| `DEF-057-04` (AC-02 / 050-AC-02) | **产品回归** / P0 | `050-v02-vue`：`SaveAsPreview` 仅判 `rows.len() > 0`，而无相对资源时的 `"S\|ok\|0"` 会生成 1 条状态行，导致每次另存均被空资源改写弹窗劫持 | `auto-jade` (`ca06812`, `src/front/editor_store.at`) | `050-v02-vue`：19/19 PASS；`050-v02-save-as-store`：53/53 PASS | 无 |
| `DEF-057-05` (AC-02 / 047-AC-02) | **产品回归** / P1 | `047-v02-backend`：PLAN-051 在 `collect_documents()` 中写 `.auto-jade/index-cache/v1/walk_count.txt`，致使只读 `lc_plan`/被拒 `lc_commit` 违反零写盘契约（6 断言失败） | `auto-jade` (`ca06812`, `src/back/wsys.at`, `src/back/lifecycle.at`) | `047-v02-backend`：82/82 PASS（047 全组 4/4） | 无 |
| `DEF-057-06` (AC-02 / 051-AC-02) | **产品性能回归** / P0 | `051-v02-typing-and-1mib`：PLAN-053 在大纲关闭时仍于每次 `SrcEdit` 与 `watch([active_key, active_rev])` 同步全量提取大纲，打开 1 MiB 文档卡死 >60s | `auto-jade` (`ca06812`, `src/front/app.at`, `scripts/regen-vue.mjs`) | `051-v02-typing-and-1mib`：26/26 PASS（~9s 含 1 MiB 完整链路） | 无 |
| `DEF-057-07` (AC-02 / 043–051) | 测试宿主垫片漂移 / P2 | `043/044/045/050/051` 无头 Node 垫片缺少 PLAN-049/053 新增的 `code_editor_cancel_anchor_reveal` / `view_snapshot` / `focus` 及 `043` `read_source_versioned` 桩 | `auto-jade` (`ca06812`, `tests/default-editor/{043,044,045,050,051}/`) | `043/044/045/050/051` 全部 store 用例 100% PASS | 无 |
| `DEF-057-08` (AC-02 / 043–053) | 测试选择器与后继契约漂移 / P2 | PLAN-056 将 `.w-56`/`.w-72` 改为 `.jade-left-sidebar`/`.jade-right-sidebar`；PLAN-052 以三模式切换取代 `返回源码`；PLAN-053 升级锚点提示且允许只读阅读态复制/全选 | `auto-jade` (`ca06812`, `tests/default-editor/{043..053}/`) | `043`–`053` 全部 Vue 用例 100% PASS | 无 |
| `DEF-057-09` (AC-02 / 043,050,053,056) | 工作树与二进制路径漂移 / P2 | `043-v02-backend` 硬编码旧哈希二进制；`050-v03` 硬编码 `../auto-os`；`053-v01-native` 与 `056-v04-native` 未扫描预编译 `target/debug/build/auto-ui-runtime` | `auto-jade` (`ca06812`, `tests/default-editor/{043,050,053,056}/`) | 4 项用例 100% PASS | 无 |
| `DEF-057-10` (AC-02 / 045-AC-02) | **产品并发回归** / P1 | `045-v02-store`：PLAN-051 `.DraftForceDrain` 与 `SaveSeq` 内联强刷未检查 `draft_state != "sending"`，保存期间重复并发触发 `draft_checkpoint` 遗留孤儿草稿 | `auto-jade` (`ca06812`, `src/front/editor_store.at`) | `045-v02-store`：68/68 PASS（045 全组 5/5） | 无 |
| `DEF-057-11` (AC-02 / 046–053) | 测试用户目录污染 / P2 | `046/047/048/049/051/052/053` 会话未隔离 `AUTO_JADE_DATA_DIR`，导致 `046-v02-vue` 写入宿主机 `~/.local/share/auto-jade/layout-prefs.json` 污染后续测试 | `auto-jade` (`ca06812`, `tests/default-editor/{046..053}/`) | `046`–`053` 全部串行全绿且零宿主机状态污染 | 早期单测残留文件需在用户环境知情 |
| `DEF-057-12` (AC-02 / 043-AC-02) | **产品安全修复** / P1 | `043-v02-store`：`SaveSeq` 只读门仅拦截 `.read_mode \|\| .preview`，漏判不可解码非 UTF-8 文件的 `.active_ro != ""`，未在 Store 门拒绝写入与计数 `writes_refused` | `auto-jade` (`ca06812`, `src/front/editor_store.at`) | `043-v02-store`：76/76 PASS（043 全组 7/7） | 无 |

---

## 4. T-03 真实作者受控日用试用门禁（诚实状态：PENDING 待外部人工执行）

> **强制诚实声明（AC-03 / V-03）**：  
> 本轮自动化收尾**严禁也未曾**伪造、模拟或倒填“5 位真实作者 × 连续 10 个工作日”自愿试用记录。截至 2026-12-25：
> - **状态**：**PENDING（待外部真实作者执行与签署）**
> - **当前阻断原因**：需要至少 5 位真实文档作者在隔离副本（不改系统默认关联）中对冻结候选（`artifact_fingerprint: ff660993c3b94e587f9150a2debbdf439866934940677bb19d28c6eec4ddaaec`）连续日常使用 10 个工作日，覆盖既有 Markdown（`.md`）项目与 AutoDown（`.ad`）知识库，并逐日记录异常、中断与回退演练。
> - **放行约束**：在下方试用台账全部如实填满且零未关闭 P0/P1 阻断缺陷前，任何平台/格式均**不得**签署为“建议默认”。

### 可直接启用的 5×10 真实作者自愿试用登记模板

| 作者编号 | 平台与显示协议 | 使用候选指纹（前 12 位） | 试用起止日期（10 个工作日） | 覆盖项目类型（`.md` / `.ad`） | 编辑模式（源码 / 富文本） | 发现缺陷号 / 严重度 | 是否出现中断或回退 | 签署状态 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Author-01 | 待填 | `a64d52a053a2` | 待外部执行 | `.md` + `.ad` | 源码 + 富文本 | — | 待填 | PENDING |
| Author-02 | 待填 | `a64d52a053a2` | 待外部执行 | `.md` + `.ad` | 源码 + 富文本 | — | 待填 | PENDING |
| Author-03 | 待填 | `a64d52a053a2` | 待外部执行 | `.md` + `.ad` | 源码 + 富文本 | — | 待填 | PENDING |
| Author-04 | 待填 | `a64d52a053a2` | 待外部执行 | `.md` + `.ad` | 源码 + 富文本 | — | 待填 | PENDING |
| Author-05 | 待填 | `a64d52a053a2` | 待外部执行 | `.md` + `.ad` | 源码 + 富文本 | — | 待填 | PENDING |

---

## 5. 分平台 × 分格式（`.md`/`.ad`）× 分模式（源码/富文本）默认关联签署表（AC-05）

| 平台与客户端轨道 | 格式 | 编辑模式 | 同候选实跑 / 应跑 | 自动化无头门 | 阻断项（诚实列明） | 试用记录 | 原处理器与回退验证 | 最终放行建议 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Linux X11 · Vue + Rust 后端 | `.md` | 源码 | 74/109（含 66/66 无头 + 7/7 上游 + 1/1 回退；35 桌面跳过） | PASS | 1) T-03 5×10 真实作者试用 PENDING；2) `--desktop-only` 35 项及物理桌面双击冷暖拉起未测 | 待外部人工执行 | 原处理器 `none`；隔离 XDG 逐后缀回退 `050-v03` 39/39 PASS，真实桌面未切换 | **暂缓默认切换（保留现有关联；可开放隔离副本自选试用）** |
| Linux X11 · Vue + Rust 后端 | `.md` | 富文本 | 同上（`052` 4/4, 223 断言 PASS） | PASS | 1) T-03 5×10 真实作者试用 PENDING；2) `--desktop-only` 未测 | 待外部人工执行 | 同上 | **暂缓默认切换（保留现有关联；可开放隔离副本自选试用）** |
| Linux X11 · Vue + Rust 后端 | `.ad` | 源码 | 同上 | PASS | 1) T-03 5×10 真实作者试用 PENDING；2) `--desktop-only` 未测 | 待外部人工执行 | 原处理器 `none`；隔离 XDG 逐后缀回退 `050-v03` 39/39 PASS，真实桌面未切换 | **暂缓默认切换（保留现有关联；可开放隔离副本自选试用）** |
| Linux X11 · Vue + Rust 后端 | `.ad` | 富文本 | 同上（`052` 4/4 PASS） | PASS | 1) T-03 5×10 真实作者试用 PENDING；2) `--desktop-only` 未测 | 待外部人工执行 | 同上 | **暂缓默认切换（保留现有关联；可开放隔离副本自选试用）** |
| Linux X11 · Native AV | `.md` | 源码 / 富文本 | Native 单元测试（`043/048/049/052/053/054/056` + `auto-ui` 247/247）PASS；AV 桌面窗口 23 项跳过 | 仅单测 PASS | 1) 物理 X11 窗口 `--desktop-only`（23 项 AV）未测；2) T-03 5×10 试用 PENDING | 待外部人工执行 | 隔离 XDG 回退 PASS；物理桌面双击未测 | **暂缓默认切换（保留现有关联；可开放隔离副本自选试用）** |
| Linux X11 · Native AV | `.ad` | 源码 / 富文本 | 同上 | 仅单测 PASS | 1) 物理 X11 窗口 `--desktop-only`（23 项 AV）未测；2) T-03 5×10 试用 PENDING | 待外部人工执行 | 同上 | **暂缓默认切换（保留现有关联；可开放隔离副本自选试用）** |
| Linux Wayland · Vue / Native AV | `.md` / `.ad` | 源码 / 富文本 | 0/35 真机桌面项实跑 | 无 Wayland 会话 | 1) 无物理 Wayland 会话；2) T-03 5×10 试用 PENDING | 待外部人工执行 | 隔离 XDG 逻辑共享，未在 Wayland 真机验证 | **暂缓默认切换（保留现有关联；可开放隔离副本自选试用）** |
| Windows · Vue / Native AV | `.md` / `.ad` | 源码 / 富文本 | 0 项 Windows 真机实跑 | 本机为 Linux ARM64 | 1) Windows 文件关联/双击/IME/原生对话框未实测；2) T-03 5×10 试用 PENDING | 待外部人工执行 | 保留系统原处理器，未动注册表 | **暂缓默认切换（保留现有关联；可开放隔离副本自选试用）** |

---

## 6. `.md` 与 `.ad` 分格式独立回退操作手册（Rollback Runbook）

所有关联与撤回操作均经 `scripts/file-assoc.mjs` 执行，支持隔离目录（`--home <dir>`）预演，并在变更前将原处理器快照写入 `~/.config/auto-jade/file-assoc-backup.json`（或隔离目录下的对应位置）。**严禁直接手改用户真实关联而跳过快照。**

### 6.1 查看当前关联状态与备份快照

```bash
# 查看隔离目录（演练）或当前用户目录的 .md / .ad 关联状态
node scripts/file-assoc.mjs --home <isolated-dir> status
```

### 6.2 仅回退 `.md`（不影响 `.ad` 与用户文件）

```bash
node scripts/file-assoc.mjs --home <isolated-dir> rollback --ext .md
# 核验：text/markdown 恢复为原处理器（或清除至未关联），text/x-autodown 保持不变
node scripts/file-assoc.mjs --home <isolated-dir> status
```

### 6.3 仅回退 `.ad`（不影响 `.md` 与用户文件）

```bash
node scripts/file-assoc.mjs --home <isolated-dir> rollback --ext .ad
# 核验：text/x-autodown 恢复为原处理器（或清除至未关联），text/markdown 保持不变
node scripts/file-assoc.mjs --home <isolated-dir> status
```

### 6.4 完整卸载双后缀关联与桌面入口

```bash
node scripts/file-assoc.mjs --home <isolated-dir> uninstall
# 核验：auto-jade.desktop 与 ~/.local/share/mime/packages/auto-jade-autodown.xml 已移除，
# 原 mimeapps.list 条目已精确还原，且外部 auto-os / auto-explorer 默认分发不受影响。
```

### 6.5 自动化回退探针复核

```bash
node tests/default-editor/050/v03-assoc-rollback.test.mjs
# 预期：39/39 assertions PASS（零触碰真实 $HOME/.config/mimeapps.list）
```

---

## 7. 原始证据与工件索引

- 单候选冻结清单（运行时）：`e2e/.runtime/default-editor/057/candidate.json`
- 总清单与旧能力对账表：`tests/default-editor/057/inventory.json`
- 受限最终回归入口：`scripts/editor-check.mjs`（`--final 057 --candidate <path> [--list] [--report <path>]`）
- PLAN-057 专项门禁测试：`node scripts/editor-check.mjs --plan 057`（3 项无头用例，单项 `wallMs <= 10000 ms`）
- 最终回归完整报告与逐项日志：`/home/zpm/autostack/plan-artifacts/plan-057/final-run.json`、`/home/zpm/autostack/plan-artifacts/plan-057/logs/`
- 修复前初扫原始失败日志（缺陷留痕）：`/home/zpm/autostack/plan-artifacts/plan-057/initial-sweep/`
