# PLAN-065 Tests — Local-First AI Knowledge Copilot

Run via:
```bash
AUTO_JADE_065_PORT=9657 AUTO_JADE_065_FRONT_PORT=6581 node scripts/editor-check.mjs --plan 065
```

Cases:
- `065-v01-ai-copilot-backend-and-aaid-contract`: Backend HTTP verification for `GET /api/ai_status` (connected mock `aaid`, disabled via `AUTO_JADE_AI_URL=none`, unreachable offline fallback, SSRF non-loopback URL rejection with zero outbound attempt) and `POST /api/ai_assist` (authentic canonical `aaid` `ContentBlock::Text` request, 1-hop `context_sources` extraction, offline deterministic fallback for all 5 actions, and strictly zero workspace disk writes).
- `065-v02-ai-copilot-diff-apply-vue`: Headless Chromium E2E verification for opening AI Copilot (`Ctrl+Shift+I` / `Ctrl+Shift+P` / right sidebar tab), connected model status, `+1跳邻域` toggle & clickable `[2]` context source chip opening neighbor doc, `润色` line-level LCS Diff review card (`-` & `+` lines), single-step CM6 apply + ONE `Ctrl+Z` restoring exact original bytes, revision drift guard rejecting stale Diff after edit, `推荐标签` + lossless Frontmatter tag patch preserving BOM+CRLF body bytes 100% identical (and refusing dirty tabs), `另存为新笔记` exclusive create, offline fallback, `Escape` focus return to `.cm-content`, and Dark/Light screenshots.
