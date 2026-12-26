# PLAN-071 AutoPulse Verification Suite

Verifies `GET /api/vault_pulse` (pure read-only analytics, 365-day writing heatmap, streaks, folder/tag/hub centrality, empty workspace & safety boundaries) and the Vue AutoPulse Dashboard (`.jade-pulse-overlay`, heatmap day-detail drilldown, HybridSearch `tag:<name>` handoff, Top Hubs navigation, XSS escaping, `Escape` focus return to `.cm-content`, ZERO disk writes, and Dark/Light theme screenshots).

Run:
```bash
AUTO_JADE_071_PORT=9717 AUTO_JADE_071_FRONT_PORT=7181 node scripts/editor-check.mjs --plan 071
```
