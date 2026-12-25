# PLAN-062 Test Suite — Interactive Knowledge Graph (Global + Local Star Graph)

Run with:
```bash
PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_JADE_062_PORT=9627 AUTO_JADE_062_FRONT_PORT=6281 \
  node scripts/editor-check.mjs --plan 062
```

Cases (each `wallMs <= 10000 ms`):
- `062-v01-global-graph-and-filters-vue`: Global Knowledge Graph (`Ctrl+G`, Ribbon), exact node/edge/orphan/ghost counts, cluster coloring (`folder`/`tag`/`format`), orphan/ghost/label toggles, search filter, 1-hop hover highlight + tooltip, zoom & reset, click-to-open, `Escape` focus return to `.cm-content`, zero disk writes, Dark/Light screenshots.
- `062-v02-local-graph-and-ghost-create-vue`: Right Sidebar `图谱` Local Star Graph 1-hop vs 2-hop depth switching, active tab sync, clicking Ghost Unresolved Node -> safe `CreateConfirm` (Cancel = zero writes, Confirm = creates page & turns ghost solid), `Ctrl+Shift+P` opening Global Graph, 200-node deterministic layout benchmark (<150ms), and Local Graph Dark screenshot.
