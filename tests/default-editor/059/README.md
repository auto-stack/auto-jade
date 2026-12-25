# PLAN-059 Block-Level Lossless Rich Editor Acceptance Suite

Run via:

```bash
PATH="/usr/lib/chatgpt/resources:$PATH" \
AUTO_JADE_059_PORT=9597 AUTO_JADE_059_FRONT_PORT=5981 \
node scripts/editor-check.mjs --plan 059
```

Cases:
- `059-v01-block-lossless-ops-vue` (V-01 / AC-01): Interactive task toggle (1-byte), list edit, Callout type/body edit, Code block lang/body edit, Table cell/+row/+col, readable width/typography vars, 044 atomic save & reopen byte parity on `.ad` and `.md` with BOM + YAML + CRLF + `[[wikilink]]` + raw HTML.
- `059-v02-gutter-slash-bubble-undo-vue` (V-02 / AC-02): Left gutter `+` / `⋮⋮`, `/` Slash command panel, Block action menu (convert/duplicate/move/delete), drag-and-drop reorder, Selection Bubble Menu (bold wrap/unwrap, italic, inline code), and unified single-step `Ctrl+Z` undo across Block Rich & Source modes.
- `059-v03-guards-and-parity` (V-03 / AC-03): Protected raw HTML / YAML / stale revision / out-of-range / read-only zero-write guards in Chromium + `@autodown/engine` Vitest (`lossless-rich-patch` + `lossless-block-ops`) + native `auto-ui-runtime` `plan059_` Rust unit tests.
