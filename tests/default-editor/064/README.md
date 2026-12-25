# PLAN-064 Tests — Live Block Transclusion, Smart Templates & Bookmarks

Run via:
```bash
AUTO_JADE_064_PORT=9647 AUTO_JADE_064_FRONT_PORT=6481 node scripts/editor-check.mjs --plan 064
```

Cases:
- `064-v01-templates-bookmarks-backend`: Backend HTTP verification for `/api/templates_list`, `/api/template_render`, `/api/bookmarks_{get,set}`, and Daily Note auto-template (`templates/daily.ad` + exclusive create).
- `064-v02-transclusion-templates-bookmarks-vue`: Headless Chromium E2E verification for live `![[...]]` transclusion (heading/block slicing, Split Pane live dirty sync, cycle guard, missing target, jump-to-source `↗`), Smart Template Picker (insert + single `Ctrl+Z` undo, exclusive new doc + collision refusal), Bookmarks persistence & navigation, and Dark/Light screenshots.
