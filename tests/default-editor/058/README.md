# PLAN-058 定向无头验证套件（现代写作壳重塑与界面优雅度抛光）

执行入口：

```bash
PATH="/usr/lib/chatgpt/resources:$PATH" \
  AUTO_JADE_058_PORT=9587 AUTO_JADE_058_FRONT_PORT=5881 \
  node scripts/editor-check.mjs --plan 058
```

## 用例清单

| ID | 覆盖范围 |
| --- | --- |
| `058-v01-ribbon-topbar-sash-vue` | 40px 极简左侧 Ribbon、融合单行顶栏、无 `- 240px +` 机械按钮与无 `EXPLORER`/`ready`/`修订 #`/`单一撤销历史` 调试词、1px 可拖拽左右分割线（实时调整 + 松手落盘 + 重启保留）、亮/暗双主题截图。 |
| `058-v02-context-menus-vue` | 文件树（文件行/目录行）与标签页真实右键上下文菜单（视口边界避让、复制相对路径、接入 PLAN-047 重命名/删除/移动安全门、定位到文件树、关闭其他标签、`Escape` 关闭并归还焦点不丢选区）。 |
| `058-v03-status-bar-typography-vue` | 作家态状态栏实时中英文字数/字符数/阅读时长与 CodeMirror 6 实时 `行 L, 列 C`；默认 720px 居中舒适行宽与铺满切换；排版设置弹层（字号 14–20、行高 1.5–1.9、字体族）独立持久化至 `layout-prefs.json`、越界/损坏回退与重置、零文档/修订/草稿写入。 |
| `058-v04-native-unit` | `auto-ui-runtime` `workspace_layout::tests::plan058_*` 排版偏好校验/夹取/损坏回退及 Ribbon/舒适行宽几何单元测试。 |

截图归档目录：`/home/zpm/autostack/plan-artifacts/plan-058/`。
