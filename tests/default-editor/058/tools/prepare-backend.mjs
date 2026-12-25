#!/usr/bin/env node
// PLAN-058 preparation (NOT part of the 10-second cases).
//
//   node tests/default-editor/058/tools/prepare-backend.mjs
//
// Regenerates the Rust backend contract and builds/links it through
// auto-ui-tool serve-back using a generated, gitignored artifact. The cold
// Rust build can exceed serve-back.mjs's normal 30s readiness window, so this
// preparation path waits up to 240s, probes /api/ws_root, then stops it.
// Existing generated artifacts are in ignored paths and may be rebuilt.
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import net from 'node:net'
import { fileURLToPath } from 'node:url'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..')
const HERE = path.join(REPO, 'tests', 'default-editor', '058')
const SAMPLE = path.join(REPO, 'docs', 'releases', 'v0.1.0-rc', 'sample-workspace')
const TOOL = process.env.AUTO_UI_TOOL_BIN ??
  path.join(REPO, '..', 'auto-ui', 'target', 'debug', process.platform === 'win32' ? 'auto-ui-tool.exe' : 'auto-ui-tool')

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function freePort() {
  return await new Promise((resolve, reject) => {
    const s = net.createServer()
    s.on('error', reject)
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)) })
  })
}
function killTree(child) {
  if (!child || child.exitCode !== null) return
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
  } else {
    try { child.kill('SIGTERM') } catch {}
  }
}

if (!fs.existsSync(TOOL)) {
  console.error(`[058 prepare] auto-ui-tool missing: ${TOOL}`)
  console.error('  set AUTO_UI_TOOL_BIN to the built tool')
  process.exit(3)
}
const env = { ...process.env, AUTO_UI_ACE_VUE: '1', AUTO_UI_TOOL_BIN: TOOL }
console.log(`[058 prepare] gen-vue: ${TOOL}`)
const gen = spawnSync(TOOL, ['gen-vue', REPO], { cwd: REPO, env, stdio: 'inherit', shell: false })
if (gen.status !== 0) {
  console.error(`[058 prepare] gen-vue failed (${gen.status ?? gen.error?.message})`)
  process.exit(gen.status ?? 1)
}

const rt = path.join(HERE, '.runtime')
const ws = path.join(rt, 'prepare-ws')
fs.rmSync(ws, { recursive: true, force: true })
fs.mkdirSync(rt, { recursive: true })
fs.cpSync(SAMPLE, ws, { recursive: true })
const port = await freePort()
const bin = path.join(REPO, 'src', 'back', 'api.at')
console.log(`[058 prepare] serve-back (build + link): ${bin} :${port}`)
const log = path.join(rt, 'prepare-backend.log')
const fd = fs.openSync(log, 'w')
const child = spawn(TOOL, ['serve-back', bin, String(port)], {
  cwd: REPO,
  env: { ...env, AUTO_JADE_WORKSPACE: ws, AUTO_HTTP_PORT: String(port) },
  stdio: ['ignore', fd, fd],
  windowsHide: true,
})
fs.closeSync(fd)
let up = false
const started = Date.now()
try {
  while (Date.now() - started < 240000) {
    if (child.exitCode !== null) break
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/ws_root`)
      if (res.ok) {
        const root = await res.text()
        if (String(root).includes(path.basename(ws))) { up = true; break }
      }
    } catch {}
    await sleep(250)
  }
  if (!up) {
    console.error(`[058 prepare] backend not ready in ${Math.round((Date.now() - started) / 1000)}s`)
    try { console.error(fs.readFileSync(log, 'utf8').slice(-3000)) } catch {}
    process.exitCode = 3
  } else {
    console.log(`[058 prepare] READY in ${Math.round((Date.now() - started) / 1000)}s; log ${path.relative(REPO, log)}`)
  }
} finally {
  killTree(child)
  await sleep(500)
}
