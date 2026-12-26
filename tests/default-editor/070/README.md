# PLAN-070 Verification Suite — AutoSlides & Interactive Mindmap View

## Test Cases (`cases.json`)
- `070-v01-slides-mindmap-parser-unit`: Pure Node.js unit test importing `scripts/slides-mindmap-core.ts` directly. Verifies `---` splitting, `## ` auto-splitting, BOM+CRLF Frontmatter stripping with exact 1-based line numbers, ```` ``` ```` & `~~~~` fence protection, single/multi-line `<!-- note: ... -->` speaker notes extraction, XSS-safe `renderSlideHtml`, skipped-level Mindmap trees with list leaves, collapse/expand hidden counts, and finite horizontal tree layout coordinates.
- `070-v02-slides-and-mindmap-vue`: Headless Chromium E2E test verifying `Ctrl+Shift+M` / Ribbon / `Ctrl+Shift+P` opening for AutoSlides & Mindmap, live unsaved dirty buffer projection with emerald `实时同步未保存草稿` pill, ZERO disk writes & ZERO doc/rev/dirty mutation, keyboard navigation (`ArrowRight`/`ArrowLeft`/`Home`/`End`/`O`/`N`/`T`/layered `Escape`), Mindmap collapse (`+K`), zoom/fit, click-node jump to exact source line 28 (`Ln 28`), XSS escaping, and Dark/Light theme screenshots.

## Run
```bash
export PATH="/usr/lib/chatgpt/resources:$PATH"
AUTO_JADE_070_PORT=9707 AUTO_JADE_070_FRONT_PORT=7081 node scripts/editor-check.mjs --plan 070
```
