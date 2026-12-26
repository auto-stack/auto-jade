---
plan_id: PLAN-074
status: executing
feature_name: 受权引用接收与撤销契约（jade.ref-intake/1）
author: [Antigravity]
created_at: 2026-12-25
updated_at: 2026-12-25
plan_revision: 1
base_branch: main
base_commit: e4fd31b
---

# PLAN-074 · AutoJade 公共引用接收、回执与撤销 API（`jade.ref-intake/1`）

## 1. 目标

为 `auto-reader`（READER-018 AC-04）提供可调用、实时鉴权、可撤销、可冷重启验证的公共引用交接契约 `jade.ref-intake/1`：

- 仅接收授权笔记引用与最小出处（`note_id`、`book_id`、`source_hash`、`title`、`author`、`quote`、`chapter`、`para_idx`、`occurrence`、`locator`、可选 `cite_ref_id`/`source_state`）。
- 严格拒绝携带笔记正文（非空 `body` / `note_body`）的请求；笔记正文始终归 Notes 服务持有。
- 每次请求实时重读 `AUTO_JADE_REF_INTAKE_POLICY` 策略文件，不缓存授权；策略变更、删除或字节级恢复均推进单调 `grant_epoch`。
- 在授权库根 `.auto-jade/ref-intake/v1/receipts.json` 下持久化收据并做写后读回校验；撤销后查询回执返回 `revoked` 且清空 `quote` 与 `locator`。
- `wsys.env_lookup` 屏蔽 `AUTO_JADE_REF_INTAKE_*`，防止 `/api/env_str` 泄露策略路径或凭据。

## 2. 端点清单（`POST` JSON）

| 路径 | 凭据 | 说明 |
|---|---|---|
| `/api/ref-intake/1/health` | 无 | 返回 `{"status":"ok","interface":"jade.ref-intake/1"}` |
| `/api/ref-intake/1/authorize` | `cred` | 校验版本、`ref_authorize` 与 `scope_book_id`，返回实时 `grant_epoch` 与授权范围 |
| `/api/ref-intake/1/receive-ref` | `cred` | 校验 `grant_epoch`、封闭字段与 `book_scopes`，按 `(owner_tag, operation_id)` 幂等落盘并返回收据 |
| `/api/ref-intake/1/receipt` | `cred` | 按 `receipt_id` 或 `operation_id` 查询收据；越权零泄露，已撤销清空 `quote`/`locator` |
| `/api/ref-intake/1/revoke` | `cred` | 撤销收据并持久化；幂等支持重复撤销 |

## 3. 验收标准与测试

- `tests/default-editor/059/run.mjs` 独立覆盖：
  1. `059-v01-auth`：health、authorize 正常/错版本/错凭据/越权书、策略变更与同字节恢复推进 `grant_epoch`、`env_str` 屏蔽。
  2. `059-v02-receive-idempotency`：receive-ref 成功、同 `operation_id` 幂等重放、同 `operation_id` 异参 `request_conflict`、携带正文 `invalid_input`、旧 `grant_epoch` `stale_grant`、越权书 `unauthorized`。
  3. `059-v03-receipt-cold-revoke`：按 `receipt_id`/`operation_id` 查回执、冷重启持久、跨主体拒绝、revoke 及撤后清空 `quote`/`locator`、重复撤销幂等、策略撤权后拒收/拒读。
- PLAN-058 无头用例回归零退化。
- 独立只读复审通过后归档本计划并合入 `main`。
