// tests/default-editor/043/tools/prepare-backend.mjs — build the generated
// Rust backend ONCE as preparation (cargo check + link do not fit in the 10 s
// case budget). Runs `auto-ui-tool serve-back` on a scratch port, then stops it.
//
//   AUTO_UI_TOOL_BIN=<tool> node tests/default-editor/043/tools/prepare-backend.mjs
import path from 'node:path'
import { serveBackend } from '../../../../scripts/serve-back.mjs'
import { REPO } from '../lib/recorder.mjs'

const port = Number(process.env.AUTO_JADE_043_PORT ?? 9437) + 1
const back = await serveBackend({ port, workspace: path.join(REPO, 'tests/default-editor/043/.runtime/prepare-ws') })
try {
  console.log(`[prepare-backend] built and answered ${back.url}`)
} finally {
  await back.stop()
}
