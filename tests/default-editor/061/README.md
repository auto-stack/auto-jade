# PLAN-061 Tests (`publishing` Capability, `PublishExport Brick`, `JadeEditor Brick` & `RevealBlockId`)

Run via:

```bash
PATH="/usr/lib/chatgpt/resources:$PATH" AUTO_JADE_061_PORT=9617 AUTO_JADE_061_FRONT_PORT=6181 node scripts/editor-check.mjs --plan 061
```

Cases (all headless, `wallMs <= 10000 ms`):
- `061-v01-publishing-capability-backend`: `/api/pub_status`, `/api/pub_export` (dirty CRLF snapshot + `base_dir` + SHA-256 + strict rejections + zero partial files + byte-for-byte source preservation), `/api/pub_handoff` (`expected_version` guard).
- `061-v02-publish-brick-and-fallback-vue`: `PublishExport Brick` via File menu & `Ctrl+Shift+P` in both connected and unavailable graceful-fallback states (Dark & Light screenshots + Escape focus return).
- `061-v03-editor-brick-and-block-sync-vue`: ACS manifests in `src/front/bricks/*.json`, `app.at` modularization, `window.__autoJadeEditorBrick` contract & `revealBlockId` in Source & Block Rich modes (viewport scroll + `.jade-block-pulse` + zero mutation/rev/writes).
