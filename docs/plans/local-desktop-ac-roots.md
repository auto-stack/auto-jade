---
plan_id: LOCAL-JADE-DESKTOP-ROOTS
status: execution_done
feature_name: Windows 盘符路径的自动草稿与独立副本恢复
author: [Codex]
created_at: 2026-12-30
updated_at: 2026-12-30
plan_revision: 1
current_step: 3
total_steps: 3
supersedes_spec_components:
  - docs/specs/draft-recovery.md
new_spec_components: []
affects:
  - src/front/editor_store.at
  - src/back/drafts.at
  - tools/bench
  - tests
---

# AutoJade 的外部文件草稿

在独立工作树 `local/desktop-ac-roots` 基线 `9530a1b` 验证本地改动。
配套项目为 LOCAL-LANG-DESKTOP-ROOTS 和 LOCAL-UI-DESKTOP-ROOTS。
项目号待分配。本轮不合入主线，不上传。

## 现场与判定

旧 AC、A2R 同时复现。用带盘符的绝对路径打开文档并编辑，检查点返回
`err:path`，改用同一物理文件的斜杠根路径则成功。显式保存成功不足以
证明自动草稿受保护，两个操作需分开测试。

前端只识别 `/` 开头的路径，错误地向工作区库申请 `d` 身份。后端
拒绝在工作区库记录带盘符路径，外部库的旧校验却接受所有第二字符为
冒号的输入。修复要同时覆盖前端选择和后端拒绝条件。

## 实施与验收

1. 按 `docs/specs/draft-recovery.md` 对齐分库规则。保留 Unix、工作区
   和未命名语义，不改正文保存、分配器、记录格式、校验、清理或结算。
   两端独立构建，不在前端导入后端私有实现。
2. 运行 `python tests/verify_draft_paths.py <native.rs>`，参数为同源 A2R
   生成的桌面代码。脚本用 rustc 单独编译实际前端分类和后端两个校验函数。
   覆盖工作区及未命名 4 例、外部 7 例、应拒绝 24 例。旧版错误 22 例，
   当前版本 35 例全过。日志在本机 `pulse/draft/red.txt` 和 `green.txt`。
3. 在 AC 与 A2R 的同源 release 桌面模块内分别运行
   `tools/bench/native_draft_recovery.rs`。把原入口改名，探针作为
   `fn main()` 链接。每端使用单独空工作目录，把用户、临时和应用数据目录
   指向该目录，并清除已有 `AUTO_*` 设置。运行不需参数。探针先启动编辑进程，
   通过原生编辑器事件写入未保存文本，核对 `x1` 的检查点、原文和正文，
   不触发关闭或析构直接退出。另起进程核对启动提示与恢复清单，执行
   `RecoverCopy`，应只新增独立的未命名脏副本，两次退出后原文件均逐字节不变。

证据目录相对 `D:/autostack/plan-artifacts/desktop-ac-roots`。
两端的实际重启验证由配套构建任务执行，结果以各自的 smoke 日志为准。
本轮应用源码冻结在 `e49aefe`。

## 边界

不新增 UNC 或设备路径的支持。库外 Windows 来源的恢复副本标题仍只显示文件名，
同名异目录文件需要对照恢复清单中的路径区分。后续可通过 `x` 库身份给标题附加
来源路径。异常退出验证覆盖已确认检查点，不模拟断电或尚未确认的在途写入。

## 9. 实施记录

2026-12-30 · stage: work · plan_revision: 1 · outcome: execution_done

独立工作树 D:/autostack/.wt/desktop-ac-roots/auto-jade，分支 local/desktop-ac-roots。基线 9530a1b，修复 e49aefe，测试与文档 ea1e431。配套 auto-lang 5a9e37a87e，auto-ui 16ecdaf11，输入重放一致。实施与验收 1 至 3 通过。原来 35 项中 22 项失败，修复后 35 项通过。两端均按盘符、斜杠路径打开并确认 seq=1。原生检查点写入成功后以 86 退出，重开提示一项，找回 46 字节的独立未保存副本，原文未改写。单次两进程恢复测试 AC 0.2011 秒，A2R 0.1821 秒。

[路径对照](D:/autostack/plan-artifacts/desktop-ac-roots/pulse/latest/jade-paths/results.json) · [恢复时长与哈希](D:/autostack/plan-artifacts/desktop-ac-roots/pulse/latest/case-summary.json) · [AC 恢复](D:/autostack/plan-artifacts/desktop-ac-roots/pulse/latest/cases/AC-recovery/output.log) · [A2R 恢复](D:/autostack/plan-artifacts/desktop-ac-roots/pulse/latest/cases/A2R-recovery/output.log) · [实编报告](D:/autostack/plan-artifacts/desktop-ac-roots/pulse/验证报告.md)。本轮只做本地工作验收。尚未独立评审、合入、执行合并门禁或上传。
