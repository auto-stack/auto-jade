# PLAN-067 Verification Suite (`tests/default-editor/067/`)

Verifies the Knowledge Network Self-Healing Center:
1. `067-v01-unlinked-calendar-health-backend`: backend contract & byte-lossless invariants for `/api/unlinked_mentions`, `/api/link_mention`, `/api/calendar_overview`, `/api/periodic_note`, and `/api/vault_health`.
2. `067-v02-health-calendar-mentions-vue`: headless Chromium E2E for Unlinked Mentions (dirty-tab guard + promotion to Backlinks), Periodic Calendar (daily/weekly creation), Vault Health Dashboard (CreateConfirm + AutoBase jump + Escape focus return), and Dark/Light screenshots.

Run:
```bash
AUTO_JADE_067_PORT=9677 AUTO_JADE_067_FRONT_PORT=6781 node scripts/editor-check.mjs --plan 067
```
