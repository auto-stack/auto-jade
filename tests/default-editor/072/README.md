# PLAN-072 Verification Suite — AutoMigrate

Automated headless verification for PLAN-072 (AutoMigrate local knowledge asset importer, offline static HTML knowledge site exporter, and reversible orphan asset archiver):

- `072-v01-migrate-export-assets-backend`: Generated Rust HTTP backend tests for `POST /api/migrate_preview`, `POST /api/migrate_import`, `POST /api/export_static_site`, `GET /api/orphan_assets`, and `POST /api/orphan_assets_trash`.
- `072-v02-automigrate-hub-vue`: Headless Chromium E2E test covering the 3-tab AutoMigrate modal, Notion import preview & execution, offline static site export, orphan asset scan & reversible archive, XSS escaping, Escape focus return, and Dark + Light screenshots.

Run via:
```bash
AUTO_JADE_072_PORT=9727 AUTO_JADE_072_FRONT_PORT=7281 node scripts/editor-check.mjs --plan 072
```
