# tests/default-editor/041

PLAN-041 定向测试清单与用例（仅本计划新增能力）。

- `cases.json` — 选择器清单；`node scripts/editor-check.mjs --plan 041 --list` 只列清单。
- `selector-contract.test.mjs` — V-03 无头契约：归属校验、负例传播、桌面分组、零断言拒绝。
- `.results/` — 运行结果 JSON（每案一份，`editor-check.mjs` 核对断言数与用例号）。

T-01（双端启动）与 T-02（真实控件事件路径）的真机/窗口验证证据记录在
PLAN-041 §9，相关复现脚本保留在 `plan-artifacts/plan-041/evidence/`。
桌面组由 `--desktop-only` 单独选择；本目录当前只有无头 V-03 用例。
