#!/usr/bin/env bash
# tests/default-editor/043/tools/prepare-native.sh — build the native (auto-ui)
# unit-test binary ONCE as preparation (it is not rebuilt inside the 10 s case budget).
#
#   AUTO_UI_SOURCE_ROOT=<auto-ui worktree> bash tests/default-editor/043/tools/prepare-native.sh
#
# The binary is left where cargo puts it; v01-native.test.mjs finds it by
# CARGO_TARGET_DIR (default: <auto-ui>/target) and refuses a stale one.
set -euo pipefail
ROOT="${AUTO_UI_SOURCE_ROOT:?set AUTO_UI_SOURCE_ROOT to the auto-ui checkout}"
# Kept apart from the backend's rust-workspace: pointing CARGO_TARGET_DIR at it
# makes the backend rebuild cold (30 s+).
TARGET="${CARGO_TARGET_DIR:-$ROOT/target}"
echo "AUTO_JADE_NATIVE_TARGET=$TARGET"
cd "$ROOT"
# `ace-bridge` compiles ui/ace_node_desktop.rs (the window shortcut lookup);
# without it only the editor-core tests are in the binary.
CARGO_TARGET_DIR="$TARGET" cargo test -p auto-ui-runtime --features ace-bridge --lib plan043_ --no-run
find "$TARGET/debug/build" -maxdepth 3 -type f -name 'auto_ui_runtime-*' ! -name '*.d' -printf '%TY-%Tm-%Td %TH:%TM  %p\n'
