# PLAN-060 Default-Editor E2E Tests

Targeted headless verification suite for PLAN-060 ("Obsidian 知识库效率工作流：双链补全、命令面板、分屏与属性卡").

Run via:
```bash
AUTO_JADE_060_PORT=9607 AUTO_JADE_060_FRONT_PORT=6081 node scripts/editor-check.mjs --plan 060
```

Cases (each `wallMs <= 10000 ms`):
- `060-v01-palette-and-autocomplete-vue`: `Ctrl+Shift+P` Command Palette fuzzy search/execution/focus return (`Ctrl+P` conflict-free), inline `[[` page, `[[Target#` heading & `^block` anchor, and `#` tag live autocomplete with single-step `Ctrl+Z` undo.
- `060-v02-split-pin-hover-vue`: `Ctrl+\` Split Pane with independent doc + Read/Source switch + proportional Sync Scroll + zero disk writes; Pinned Tabs immune to Close Others/Right; debounced read-only Hover Page Preview (including live dirty tab excerpt) with Escape/mouse-leave dismissal and zero disk writes.
- `060-v03-properties-and-search-ops-vue`: Structured top-of-doc Properties Card (collapsed on plain `.md`, auto-expanded with frontmatter, interactive tag/alias add/remove, byte-for-byte lossless body preservation across CRLF save & reopen); Workspace Search `path:`/`tag:`/Regex + graceful invalid-regex error banner.
