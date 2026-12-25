# tests/default-editor/050

PLAN-050 定向测试清单与用例：独立单文件模式、运行中打开队列、拖放、另存为（`Ctrl+Shift+S`）身份切换保护、Vue 浏览器真实文件导入与导出副本，以及隔离 XDG 逐后缀（`.md` / `.ad`）关联与回滚。

- `node scripts/editor-check.mjs --plan 050 --list`：列出 4 个无头用例（不启动子进程）。
- `node scripts/editor-check.mjs --plan 050`：运行全部无头用例。
- 每个用例本体 ≤ 10 s，结果写入 `tests/default-editor/050/.results/*.json`。
- 端口隔离：默认后端 `9507`（子案 `+1`/`+2`），Vue 前端 `5081`。

## 用例

| 用例 | 覆盖 |
| --- | --- |
| `050-v01-backend` | 独立单文件模式（无 `AUTO_JADE_WORKSPACE`）、含中文和空格的 `.md`/`.ad`、原目录与 cwd 零 `.auto-jade/`、运行中打开队列推送/去重消费、重启恢复库外草稿 |
| `050-v02-save-as-store` | 生成 `EditorStore` + 真实生成 Rust 后端：重复打开不重置脏页、另存取消/目标已打开/并发突现/只读目录均保留原身份与草稿、另存成功（`.md` → `.ad` 不隐式改写字节）后切身份并结算旧草稿、Vue 导入/导出副本区分 |
| `050-v02-vue` | 无头 Chromium：独立单文件启动（不强制展开工作区侧栏）、拖放取消与多文件去重拖入、菜单另存为弹层取消与提交、真实 `<input type="file">` 导入与真实 Blob 下载副本（明确标注「导出副本（原路径未写回）」，从不伪报已保存） |
| `050-v03-assoc-rollback` | 隔离 `--home` XDG 账户：安装仅注册候选不改默认、仅 `.md`、仅 `.ad`、两者、改选其他程序、单后缀回退、卸载还原原处理器与未关联态、真实用户 `mimeapps.list` 零改动，以及 `pac.at` / `auto-os/apps.manifest` / `auto-explorer` 对齐检查 |

## 已知平台边界

- 原生 AV 窗口真机系统文件管理器双击与系统 `rfd` 模态框交互依赖桌面会话（本无头环境未自动运行真实桌面管理器双击），相关 XDG 桌面注册/分派逻辑由隔离 `scripts/file-assoc.mjs` 验证，原生 `Iced` `FileHovered`/`FileDropped`/`FilesHoveredLeft` 与 `app_registry::normalize_opens`、`a2r_std::process::args` 由对应 Rust 单测验证。
