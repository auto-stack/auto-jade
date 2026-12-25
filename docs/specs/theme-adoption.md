# 主题接入（theme-adoption）— jade-edit（auto-jade）

> 来源：auto-os/PLAN-061（主合同）。宿主策略定义见 OS
> `docs/specs/shell/host-theme-policy-and-delivery.md`；批次登记见 OS
> `docs/specs/apps/product-theme-batch-061.md`。本页只记本产品的实际表面
> 与合法固定值，不重复宿主机制。

## 接入形态（2026-11-05，PLAN-061 T-03）

- `vendor/themes`：UI 管理渠道固定版本快照（themes 0.2.0，内容 digest
  `9fa07742dc68aa5377ae06cb2d966386002063f184c515b6c5dddf8a6bef838e`）。
- pac.at：无 theme 键（缺省 = follow 宿主）；既有 `dep stylekit`/`dep bps`
  不变，新增 `dep themes { path: "vendor/themes" }`。
- `src/front/app.at`：`use themes.themes: Auto` + `dark_mode` 契约位 +
  `design { theme: "Auto", mode: if .dark_mode … }`。双 render 轨
  （render: ["vm","vue"]）同一消费面：VM=iced 主题注册表；vue=生成
  index.html 树主题注入。

## 公共 role 面

chrome（树 sidebar `bg-card`、顶栏 `bg-muted/30`、面板 `border-border`、
输入 `bg-background`）为语义 token 消费（PLAN-001 基座 chrome 形态）。
主题接入 = 官方族供值解析链变化，类名消费面零改动。采样 oracle =
文件树 sidebar bg-card 均匀块（根 col 透明——窗面 dominant 为原生背景，
非主题 token）。

## 合法固定值（内容/业务面，不随主题）

- 编辑器正文/未存稿脏标/草稿保护（draft_recovery）/撤销栈/恢复面板：
  业务面不随肤重染（D 腿：type_text 草稿跨活体翻转守恒 + 保存磁盘
  字节直证）。
- autodown_editor 组件内容渲染面：引擎内容域。
- warn/amber 语义提示色（warn_label）：语义固定值。

## 主题腿实录（tests/test_061_theme.py，5/5）

A `#0f0f12` / B `#ffffff` / C Solarized/dark 宿主候选 `#073642`（sidebar
bg-card 精确）/ D 真实开档（树行 press）+ 整文 type_text + 活体翻转草稿
守恒 + 保存磁盘字节含标记 / E 冷恢复 `#eee8d5` + 标记磁盘存续。
原门 vm_matrix：arm MCP 口 9381 落 WinNAT 排除段——pick_port.mjs 复活；
基线 v35 重锁（delta 全录头注）；merged 臂 15 PASS，trash 增强子步败=
base probe 对拍同域预存上游漂移（候选≥base 逐检查）。

## 写作工作区新面板与缩放可用性边界（PLAN-056 · SD-02）

- **零改 `vendor/themes`**：PLAN-056 全部新增/重组表面均复用现有官方主题语义令牌（`bg-background`、`bg-card`、`bg-muted`、`text-foreground`、`text-muted-foreground`、`border-border`、`bg-primary`、`text-primary-foreground`、`text-destructive`），`vendor/themes` 保持零修改。
- **新面板与主题对比**：
  - 左栏工作区导航（`文件树 / 搜索 / 标签 / 回收站`）、右栏当前文档工具（`大纲 / 反链 / 历史`）、窄窗滑出抽屉（`.jade-narrow-drawer`）与专注模式极简底栏（`.jade-focus-bar`）均消费语义令牌；原活动标签页硬编码深色底 `bg-[#1C1D24]` 已替换为 `bg-background border-t-2 border-primary`，消除浅色主题下暗色孤岛。
  - 亮/暗双主题可通过视图菜单「切换浅色/深色主题」与 `dark_mode` 位实时切换，无头 Chromium 实证 `bg-card` 与前景对比度在 Light/Dark 下均保持清晰可读（归档 `v01-three-column-1440x900.png`、`v02-light-theme-1440x900.png`）。
- **语义警告色边界**：未保存脏标（amber）、待恢复草稿胶囊（amber）、草稿保护异常横幅（destructive）与外部修改冲突提示在亮暗主题下提供深/浅适配高对比文本（如 `text-amber-700 dark:text-amber-300`），且在专注模式下永不隐藏。
- **150% 缩放与 640×480 窄窗可用性**：
  - 视口断点按逻辑宽度（物理宽度除以缩放系数）判定：`1100×750` 在 `150%` 缩放下自动切入窄窗临时抽屉模式（有效逻辑宽约 `733px`），编辑正文占满主区无挤压，顶栏与模式切换条保持完整可点击；`640×480` 下临时抽屉宽度夹取为 `min(280px, calc(100vw - 48px))`，确保遮罩、关闭钮与 `Esc 返回编辑` 始终可达（归档 `v02-narrow-640x480-drawer.png`、`v02-zoom-150pct.png`）。
  - 剩余限制：原生 AV 桌面窗口在物理 DPI 150% 缩放下的实机渲染（`--desktop-only`）留待真机桌面验收。
