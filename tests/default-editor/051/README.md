# PLAN-051 Verification & Benchmark Suite

- **Targeted check (headless, each case ≤ 10 s)**:
  ```bash
  PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_JADE_051_PORT=9517 AUTO_JADE_051_FRONT_PORT=5181 \
    node scripts/editor-check.mjs --plan 051
  ```
- **Full P95 benchmark (30 cold ×2, 50 warm ×2, 500 daily 100 KiB inputs, 1 MiB stress + RSS, incremental parse & 200-page incremental index)**:
  ```bash
  PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_JADE_051_PORT=9517 AUTO_JADE_051_FRONT_PORT=5181 \
    node tests/default-editor/051/run-bench.mjs
  ```
- **Artifacts**:
  - Summary baseline: `tests/default-editor/051/bench-baseline.json`
  - Raw samples (untrimmed, no outliers discarded): `/home/zpm/autostack/plan-artifacts/plan-051/samples/`
- **Frame clock honesty**: Vue headless Chromium timings use `performance.now()` + `requestAnimationFrame` proxy frame timing and are NOT mixed with physical native desktop presentation clocks.
