# tests/default-editor/058

本目录包含两组并行的 058 定向无头套件（经主干合入并存，文件名互不冲突）：

## 一、AutoLookup 知识库来源提供方（`docs/plans/058-authorized-knowledge-query-and-reveal.md`）

| 用例 | 验证 |
|---|---|
| `058-v01-auth` | 凭据决定的 principal/app/library/doc 范围；未授权页与不存在词同形；自报字段不扩权；未授权前缀不占名额；逐操作撤权、重授、空授权、换库替换引用 |
| `058-v02-content` | 三个固定样本（独立原字节 `[77,89)`、`[155,179)`、`[363,369)`）；首命中「保存」；BOM/CRLF/YAML/非 BMP；标题/别名/路径/YAML 不命中；空/坏页；同标题异壳；UTF-8 字节序；11 命中截 10 |
| `058-v03-limits-compat` | 512/513 字节（ASCII 与非 BMP 均按 UTF-8 计）；trim/空/NUL/错版本/错来源；旧 `search_wiki`/`read_source`/`source_state` 形状；工作区零写入；日志无凭据/查询/定位/根路径 |
| `058-v04-invalidation` | 篡改范围/条目/版本/实例、改稿、删除、mtime 改变的同内容重建、缩授权、原策略重授均使旧引用 `stale_reference`；错主体/未知凭据/错版本；无窗口时不伪报成功 |

接口与已知缺口详见 [058-provider-contract.md](../../../docs/plans/attachments/058-provider-contract.md)。

## 二、现代写作壳重塑与界面优雅度抛光（`docs/plans/archived/058-writing-shell-and-ui-polish.md`）

| ID | 覆盖范围 |
| --- | --- |
| `058-v01-ribbon-topbar-sash-vue` | 40px 极简左侧 Ribbon、融合单行顶栏、无 `- 240px +` 机械按钮与调试词、1px 可拖拽左右分割线（实时调整 + 松手落盘 + 重启保留）、亮/暗双主题截图。 |
| `058-v02-context-menus-vue` | 文件树（文件行/目录行）与标签页真实右键上下文菜单（视口边界避让、复制相对路径、接入 PLAN-047 安全门、`Escape` 归还焦点）。 |
| `058-v03-status-bar-typography-vue` | 作家态状态栏实时中英文字数/字符数/阅读时长与 CodeMirror 6 实时 `行 L, 列 C`；720px 居中舒适行宽；排版设置弹层持久化与越界/损坏回退。 |
| `058-v04-native-unit` | `auto-ui-runtime` `workspace_layout::tests::plan058_*` 单元测试。 |

执行入口：

```bash
PATH="/usr/lib/chatgpt/resources:$PATH" \
  AUTO_JADE_058_PORT=9587 AUTO_JADE_058_FRONT_PORT=5881 \
  node scripts/editor-check.mjs --plan 058
```
