# PLAN-056 Verification Suite (`tests/default-editor/056/`)

Targeted headless test suite for **PLAN-056 ("整理写作工作区、窄窗和专注模式")**, covering V-01/AC-01, V-02/AC-02, V-03/AC-03, and the native `auto-ui-runtime` layout/focus core unit tests.

## Prerequisites (Explicit Build Order)

```bash
export PATH="/usr/lib/chatgpt/resources:$PATH"
export CARGO_TARGET_DIR=/home/zpm/autostack/.wt/jade-056/target
export CARGO_BUILD_JOBS=6
export AUTO_EXE=/home/zpm/autostack/auto-man/target/debug/auto
export AUTO_UI_TOOL=/home/zpm/autostack/.wt/jade-056/target/debug/auto-ui-tool
export AUTO_UI_TOOL_BIN=/home/zpm/autostack/.wt/jade-056/target/debug/auto-ui-tool

# 1. Build @autodown/engine dist
cd ../auto-down/autodown/packages/engine && pnpm build && node scripts/assert-dist-fresh.mjs
# 2. Build auto-ui-tool & prebuild auto-ui-runtime plan056 unit test binary
cd ../../../auto-ui && cargo test --lib -p auto-ui-runtime --features code-editor --no-run && cargo build -p auto-ui-tools --bin auto-ui-tool
# 3. Build generated Rust backend FIRST
cd ../auto-jade && node tests/default-editor/043/tools/prepare-backend.mjs
# 4. Build Vue frontend
node scripts/regen-vue.mjs
```

## Running

```bash
PATH="/usr/lib/chatgpt/resources:$PATH" \
  AUTO_JADE_056_PORT=9567 \
  AUTO_JADE_056_FRONT_PORT=5681 \
  node scripts/editor-check.mjs --plan 056
```

## Cases

- `056-v01-workspace-focus-vue`: Standalone startup collapses workspace nav; 3-column separation (left workspace vs right document tools); Focus Mode hides sidebars/chrome while preserving filename, unsaved dirty badge, draft error banner, draft recovery pill, and conflict dialog; Escape & panel close return keyboard focus cleanly to active editor.
- `056-v02-narrow-theme-zoom-vue`: Responsive breakpoints at `1440×900`, `1100×750`, and `640×480`; narrow temporary slide-over drawer dismissal (backdrop, close button, Escape focus return); Light & Dark theme token contrast; 150% zoom readability; zero document rewrite, zero revision bump, zero disk write, and preserved directional selection.
- `056-v03-prefs-fallback-reset`: Independent `<user_data_dir>/layout-prefs.json` persistence across restart; oversized/negative widths (`99999` / `-500`) and corrupted/truncated JSON fallback with diagnostics; Reset Layout restores defaults with zero writes to documents, drafts, or recents.
- `056-v04-native-layout-unit`: Native `auto-ui-runtime` unit tests for breakpoint/zoom geometry clamping, corrupt prefs sanitization, Escape priority, and `CodeEditorCore` resize/focus-return selection & zero-rev-bump invariants.
