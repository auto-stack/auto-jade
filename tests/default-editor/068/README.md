# PLAN-068 Verification Suite — Hybrid Relevance Search (BM25 + Structured Operators) & Cross-File Safe Batch Replace

## Cases

1. `068-v01-hybrid-search-and-replace-backend`:
   - `POST /api/hybrid_search`: BM25 multi-field relevance ranking (title/H1 3.0× > tags 2.2× > body 1.0×), CJK single/bigram + ASCII tokenization, all 9 structured operators (`path:`, `tag:`, `status:`, `priority:`, `ext:`, `has:tasks`, `has:links`, `-exclude`, `"phrase"`), sort modes, UTF-8 byte-exact match snippets, symlink/dotdir/non-UTF-8 exclusion, ZERO disk writes.
   - `POST /api/workspace_replace_plan`: pure read-only zero writes, optional scope filter, `skip_fm_and_code` (skipping BOM+CRLF YAML frontmatter and ```` ``` ````/`~~~` fenced code blocks), case sensitivity, exact UTF-8 byte spans & PLAN-044 `expected_version`.
   - `POST /api/workspace_replace_commit`: 4-layer safety verification — preserves UTF-8 BOM, CRLF, frontmatter, code blocks, and untouched bytes 100% identically; skips stale `expected_version` (`conflict`), drifted `expected_match` / mid-UTF-8 / overlapping spans (`mismatch`), and symlinks/traversal (`invalid`) with ZERO disk writes.
2. `068-v02-hybrid-search-replace-vue`:
   - Headless Chromium E2E on isolated ports (`9687` / `6881`): `Ctrl+Shift+H` & `Ctrl+Shift+P` opening, BM25 structured query + click-hit jump to exact line, Cross-File Replace preview, dirty-tab auto-disabled guard (zero disk write to dirty file), committing checked clean files (survives reload + open clean tab synced with zero false dirty), XSS escaping, `Escape` focus return to `.cm-content`, Dark & Light theme screenshots.

## Run

```bash
export PATH="/usr/lib/chatgpt/resources:$PATH"
AUTO_JADE_068_PORT=9687 AUTO_JADE_068_FRONT_PORT=6881 node scripts/editor-check.mjs --plan 068
```
