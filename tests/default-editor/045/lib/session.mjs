// tests/default-editor/045/lib/session.mjs — Vue track session for desktop
// cases: generated Vue app + Vite dev server + compiled Rust backend, one
// isolated workspace per case. Startup is preparation outside the 10s budget.
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { HERE, REPO } from './recorder.mjs'
import { findBackend } from './backend.mjs'

export const RUNTIME = path.join(HERE, '.runtime')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const BACK_PORT = Number(process.env.AUTO_JADE_045_PORT ?? 9458) + 10
const FRONT_PORT = Number(process.env.AUTO_JADE_045_FRONT_PORT ?? 4579)
const VUE_DIR = path.join(REPO, 'gen', 'front', 'vue')

const missing = (why, hint) => {
  console.error(`[045] preparation missing: ${why}`)
  if (hint) console.error(`  ${hint}`)
  process.exit(3)
}

/// `opts.ws`: start again on an existing workspace (restart after a crash).
export async function ensureVue(setId, files, opts = {}) {
  const prep = Date.now()
  const bin = findBackend()
  if (!bin) missing('compiled generated backend missing or stale', 'build it with auto-ui-tool serve-back <api.at> <port>')
  if (!fs.existsSync(path.join(VUE_DIR, 'node_modules', 'vite', 'bin', 'vite.js'))) missing('generated Vue app not built', 'run: node scripts/regen-vue.mjs')
  if (spawnSync(process.execPath, ['-e', "require.resolve('@playwright/test')"], { cwd: REPO, env: process.env }).status !== 0) missing('@playwright/test is not installed', 'run: pnpm install')
  const ws = opts.ws ?? path.join(RUNTIME, `vue-ws-${setId}`)
  if (!opts.ws) fs.rmSync(ws, { recursive: true, force: true })
  fs.mkdirSync(path.join(ws, 'wiki'), { recursive: true })
  for (const f of files) fs.writeFileSync(path.join(ws, 'wiki', f.name), f.bytes)

  // A server left behind by an earlier run must never be mistaken for this
  // session's (it would answer with another workspace and environment).
  const taken = (port) => (spawnSync('ss', ['-ltnH', `sport = :${port}`], { encoding: 'utf8' }).stdout ?? '').trim().length > 0
  if (taken(BACK_PORT) || taken(FRONT_PORT)) {
    missing(`port ${BACK_PORT}/${FRONT_PORT} is already in use by a leftover server`, 'stop it and run again')
  }
  const backLog = path.join(RUNTIME, `vue-${setId}-back.log`)
  const back = spawn(bin, [], { env: { ...process.env, AUTO_JADE_WORKSPACE: ws, AUTO_HTTP_PORT: String(BACK_PORT) }, stdio: ['ignore', 'pipe', 'pipe'] })
  back.stdout.on('data', (d) => fs.appendFileSync(backLog, d))
  back.stderr.on('data', (d) => fs.appendFileSync(backLog, d))
  const frontLog = path.join(RUNTIME, `vue-${setId}-front.log`)
  const front = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--strictPort', '--host', '127.0.0.1', '--port', String(FRONT_PORT)], {
    cwd: VUE_DIR,
    env: { ...process.env, AUTO_HTTP_PORT: String(BACK_PORT), AUTO_FRONT_PORT: String(FRONT_PORT), TAURI_ENV: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  front.stdout.on('data', (d) => fs.appendFileSync(frontLog, d))
  front.stderr.on('data', (d) => fs.appendFileSync(frontLog, d))
  const up = async (url) => {
    try { return (await fetch(url)).ok } catch { return false }
  }
  let backUp = false
  let frontUp = false
  for (const till = Date.now() + 60000; Date.now() < till && !(backUp && frontUp); ) {
    if (!backUp) backUp = await up(`http://127.0.0.1:${BACK_PORT}/api/ws_root`)
    if (!frontUp) frontUp = await up(`http://127.0.0.1:${FRONT_PORT}/`)
    if (!(backUp && frontUp)) await sleep(150)
  }
  if (!(backUp && frontUp)) {
    back.kill('SIGTERM')
    front.kill('SIGTERM')
    missing(`the Vue track did not come up on ${FRONT_PORT}/${BACK_PORT} (logs: ${path.relative(REPO, backLog)})`)
  }
  const stop = async () => {
    for (const p of [front, back]) {
      try { p.kill('SIGTERM') } catch {}
    }
    await sleep(300)
  }
  const crash = async () => {
    // Both servers die without any cleanup (a crash): nothing is settled.
    for (const p of [back, front]) {
      try { p.kill('SIGKILL') } catch {}
    }
    await Promise.all([new Promise((res) => { if (back.exitCode !== null || back.signalCode !== null) res(); else back.once('exit', res) }), new Promise((res) => { if (front.exitCode !== null || front.signalCode !== null) res(); else front.once('exit', res) })])
    await sleep(150)
  }
  return { ws, url: `http://127.0.0.1:${FRONT_PORT}`, stop, crash, prepMs: Date.now() - prep }
}

export async function waitFile(file, pred, ms = 5000) {
  for (const till = Date.now() + ms; Date.now() < till; ) {
    try {
      if (fs.existsSync(file) && pred(fs.readFileSync(file))) return true
    } catch {}
    await sleep(20)
  }
  return false
}
