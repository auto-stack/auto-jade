# PLAN-069 Tests — AutoTasks Global Checklist Hub

Verification suites for PLAN-069 (AutoTasks 全局待办任务中心：全库 `- [ ]` 实时聚合 + 精确 1 字节无损原地勾选写回 + 今日快速收集):

- `069-v01-tasks-backend-one-byte-toggle` — Tests `GET /api/tasks_query`, `POST /api/task_toggle`, and `POST /api/task_quick_add` directly against the compiled Rust backend:
  - Pure read-only scanning (skips YAML Frontmatter, fenced code blocks, dotdirs, symlinks, non-UTF-8; zero disk writes)
  - Extracts due dates, priorities (`P0`/`P1`/`P2`), deduplicated `#tag` outside inline backticks, and summary counters
  - Exact 1-byte in-place `[ ]` ↔ `[x]` toggle on UTF-8 BOM + CRLF + CJK documents (`newBuf.length === oldBuf.length` and diff count === 1 byte)
  - Rejects stale/empty `expected_version`, bad/mid-UTF-8/FM/code offsets, mismatched state, symlinks, and invalid quick-add dates with ZERO disk writes
  - Safe single-line Quick-Add preserving BOM/CRLF on existing daily notes and expanding templates on new daily notes
- `069-v02-autotasks-hub-vue` — Headless Chromium E2E test verifying:
  - `Ctrl+Shift+L`, Left Ribbon (`.jade-ribbon-tasks`), and `Ctrl+Shift+P` Command Palette entry points
  - KPI counters, all 6 filter tabs, search filter, and XSS escaping
  - Exact 1-byte in-place toggle persisting across reload & syncing clean open tabs via `BaseSyncCleanTab` (`dirty === false`)
  - Dirty-tab lock guard on both task checkboxes (`.jade-task-dirty-badge`) and today's daily note Quick-Add (`.jade-tasks-dirty-guard`) with zero disk writes
  - Clicking `filename:line ↗` jumping straight to the exact source line
  - `Escape` closing overlay and returning focus to `.cm-content`
  - Dark & Light theme visual screenshots in `/home/zpm/autostack/plan-artifacts/plan-069/`

Run via:
```bash
AUTO_JADE_069_PORT=9697 AUTO_JADE_069_FRONT_PORT=6981 node scripts/editor-check.mjs --plan 069
```
