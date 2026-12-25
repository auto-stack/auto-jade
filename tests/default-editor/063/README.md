# PLAN-063 Tests · AutoBase 本地可编辑多维数据库视图（表格 / 看板 / 画廊）

Run via the unified editor check runner:

```bash
export PATH="/usr/lib/chatgpt/resources:$PATH"
node scripts/editor-check.mjs --plan 063
```

## Cases
1. `063-v01-base-backend-lossless-patch`: Verifies `GET /api/base_query` (zero writes), `POST /api/base_patch_prop` byte-for-byte body preservation (UTF-8 BOM + CRLF + YAML comments + wikilinks + code blocks + trailing blank lines), frontmatter prepend on frontmatter-less docs, stale `expected_version` rejection, traversal/symlink rejection, and isolated `<user_data_dir>/base-views.json` persistence & corrupt JSON fallback.
2. `063-v02-table-kanban-gallery-vue`: Headless Chromium E2E verifying Ribbon / `Ctrl+Shift+K` / `Ctrl+Shift+P` entry points, Table sorting/filtering/inline edits, Kanban HTML5 drag-and-drop persistence & `+ 新建文档` exclusive creation, Gallery cards & click-to-open, dirty-tab writeback guard, clean open-tab sync, `Escape` focus return to `.cm-content`, and Dark/Light screenshots in `/home/zpm/autostack/plan-artifacts/plan-063/`.
