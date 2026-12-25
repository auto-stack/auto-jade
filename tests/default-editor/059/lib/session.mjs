// tests/default-editor/059/lib/session.mjs — Vue track session (unique ports 9597 / 5981).
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { HERE, REPO } from './recorder.mjs'
import { findBackend, missing } from './backend.mjs'

export const RUNTIME = path.join(HERE, '.runtime')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const BACK_PORT = Number(process.env.AUTO_JADE_059_PORT ?? 9597)
const FRONT_PORT = Number(process.env.AUTO_JADE_059_FRONT_PORT ?? 5981)
const VUE_DIR = path.join(REPO, 'gen', 'front', 'vue')

export async function ensureVue(setId, files = [], { backEnv = {}, backPort = BACK_PORT, frontPort = FRONT_PORT } = {}) {
  const prep = Date.now()
  const bin = findBackend()
  if (!bin) missing('compiled generated backend missing or stale', 'run: node tests/default-editor/043/tools/prepare-backend.mjs')
  if (!fs.existsSync(path.join(VUE_DIR, 'node_modules', 'vite', 'bin', 'vite.js'))) missing('generated Vue app not built', 'run: node scripts/regen-vue.mjs')
  if (spawnSync(process.execPath, ['-e', "require.resolve('@playwright/test')"], { cwd: REPO, env: process.env }).status !== 0) {
    missing('@playwright/test is not installed', 'run: pnpm install')
  }

  fs.mkdirSync(RUNTIME, { recursive: true })
  const ws = path.join(RUNTIME, `ws-${setId}`)
  fs.rmSync(ws, { recursive: true, force: true })
  fs.mkdirSync(ws, { recursive: true })
  for (const f of files) {
    const abs = path.join(ws, f.rel)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, f.bytes)
  }

  const dataDir = path.join(RUNTIME, `vue-data-${setId}`)
  fs.rmSync(dataDir, { recursive: true, force: true })
  fs.mkdirSync(dataDir, { recursive: true })

  const backLog = path.join(RUNTIME, `vue-${setId}-back.log`)
  fs.rmSync(backLog, { force: true })
  const childEnv = {
    ...process.env,
    AUTO_HTTP_PORT: String(backPort),
    AUTO_JADE_WORKSPACE: ws,
    AUTO_JADE_DATA_DIR: dataDir,
    ...backEnv,
  }
  delete childEnv.AUTO_PROJECT_DIR

  const back = spawn(bin, [], { env: childEnv, stdio: ['ignore', 'pipe', 'pipe'] })
  back.stdout.on('data', (d) => fs.appendFileSync(backLog, d))
  back.stderr.on('data', (d) => fs.appendFileSync(backLog, d))

  const frontLog = path.join(RUNTIME, `vue-${setId}-front.log`)
  fs.rmSync(frontLog, { force: true })
  const front = spawn(
    process.execPath,
    ['node_modules/vite/bin/vite.js', '--strictPort', '--host', '127.0.0.1', '--port', String(frontPort)],
    {
      cwd: VUE_DIR,
      env: { ...process.env, AUTO_HTTP_PORT: String(backPort), AUTO_FRONT_PORT: String(frontPort), TAURI_ENV: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  )
  front.stdout.on('data', (d) => fs.appendFileSync(frontLog, d))
  front.stderr.on('data', (d) => fs.appendFileSync(frontLog, d))

  const up = async (url) => {
    try {
      return (await fetch(url)).ok
    } catch {
      return false
    }
  }
  let backUp = false
  let frontUp = false
  for (const till = Date.now() + 60000; Date.now() < till && !(backUp && frontUp); ) {
    if (!backUp) backUp = await up(`http://127.0.0.1:${backPort}/api/ws_root`)
    if (!frontUp) frontUp = await up(`http://127.0.0.1:${frontPort}/`)
    if (!(backUp && frontUp)) await sleep(100)
  }
  if (!(backUp && frontUp)) {
    try { back.kill('SIGTERM') } catch {}
    try { front.kill('SIGTERM') } catch {}
    missing(`the Vue track did not come up on ${frontPort}/${backPort} (logs: ${path.relative(REPO, backLog)})`)
  }
  const stop = async () => {
    for (const p of [front, back]) {
      try { p.kill('SIGTERM') } catch {}
    }
    await sleep(250)
  }
  const onCrash = () => {
    for (const p of [front, back]) {
      try { p.kill('SIGKILL') } catch {}
    }
  }
  process.once('uncaughtExceptionMonitor', onCrash)
  process.once('exit', onCrash)
  return { ws, backPort, frontPort, url: `http://127.0.0.1:${frontPort}`, stop, prepMs: Date.now() - prep }
}

export async function readStoreState(page) {
  return page.evaluate(() => {
    const s = globalThis.__autoJadeStore
    if (!s) return null
    const u = (v) => (v && typeof v === 'object' && 'value' in v ? v.value : v)
    return {
      editor_mode: u(s.editor_mode),
      rich_mode: Boolean(u(s.rich_mode)),
      src_show: Boolean(u(s.src_show)),
      read_mode: Boolean(u(s.read_mode)),
      active_uid: Number(u(s.active_uid) ?? 0),
      active_key: String(u(s.active_key) ?? ''),
      active_path: String(u(s.active_path) ?? ''),
      active_rev: Number(u(s.active_rev) ?? 0),
      active_ro: String(u(s.active_ro) ?? ''),
      active_body: String(u(s.active_body) ?? ''),
      active_dirty: Boolean(u(s.active_dirty)),
      save_result: String(u(s.save_result) ?? ''),
      rich_patches_applied: Number(u(s.rich_patches_applied) ?? 0),
      rich_stale_dropped: Number(u(s.rich_stale_dropped) ?? 0),
      rich_fallback_open: Boolean(u(s.rich_fallback_open)),
      rich_fallback_stage: String(u(s.rich_fallback_stage) ?? ''),
      rich_fallback_reason: String(u(s.rich_fallback_reason) ?? ''),
      rich_fallback_line: Number(u(s.rich_fallback_line) ?? 0),
      rich_fallback_pending: String(u(s.rich_fallback_pending) ?? ''),
      typo_readable_width: Boolean(u(s.typo_readable_width)),
      typo_font_size: Number(u(s.typo_font_size) ?? 16),
      typo_line_height_x100: Number(u(s.typo_line_height_x100) ?? 175),
      typo_font_family: String(u(s.typo_font_family) ?? 'sans'),
    }
  })
}

export async function readEditorText(page) {
  return page.evaluate(() => {
    const s = globalThis.__autoJadeStore
    const u = (v) => (v && typeof v === 'object' && 'value' in v ? v.value : v)
    const key = String(u(s?.active_key) ?? '')
    const b = globalThis.__autoEditorBridge
    if (b && typeof b.getText === 'function' && key) {
      const t = b.getText(key)
      if (typeof t === 'string') return t
    }
    return String(u(s?.active_body) ?? '')
  })
}
