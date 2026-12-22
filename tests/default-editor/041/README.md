# tests/default-editor/041

PLAN-041 定向测试清单与用例（仅本计划新增能力）。

- `cases.json` — 选择器清单；`node scripts/editor-check.mjs --plan 041 --list` 只列清单。
- `selector-contract.test.mjs` — V-03 无头契约：归属校验、负例传播、桌面分组、零断言拒绝。
- `.results/` — 运行结果 JSON（每案一份，`editor-check.mjs` 核对断言数与用例号）。

T-01（双端启动）与 T-02（真实控件事件路径）的原生窗口/Vue 浏览器验证属于
构建/集成验证道（原生热启动约 13.7s，含后端生成与 cargo 构建，超过新增
用例 10 秒上限），证据与驱动脚本保存在 `plan-artifacts/plan-041/evidence/`，
并在 PLAN-041 §9 记录；不登记为 `cases.json` 桌面项，不计入 `--plan 041`
无头运行。桌面选择语义由 V-03 的哨兵桌面项验证；本清单当前只有无头
V-03 用例，`--plan 041 --desktop-only` 按空选返回非零（fail-closed）。
