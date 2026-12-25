// tests/default-editor/052/lib/session.mjs — Vue track session for PLAN-052
// (ports 9527 / 5281, isolated workspace per case, headless Chromium).
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { HERE, REPO } from './recorder.mjs'
import { findBackend, missing, makeWorkspace } from './backend.mjs'

export const RUNTIME = path.join(HERE, '.runtime')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const BACK_PORT = Number(process.env.AUTO_JADE_052_PORT ?? 9527)
const FRONT_PORT = Number(process.env.AUTO_JADE_052_FRONT_PORT ?? 5281)
const VUE_DIR = path.join(REPO, 'gen', 'front', 'vue')

export async function ensureVue(setId, files) {
  const prep = Date.now()
  const bin = findBackend()
  if (!bin) missing('compiled generated backend missing or stale', 'build it with auto-ui-tool serve-back <api.at> <port>')
  if (!fs.existsSync(path.join(VUE_DIR, 'node_modules', 'vite', 'bin', 'vite.js'))) {
    missing('generated Vue app not built', 'run: AUTO_UI_TOOL_BIN=... node scripts/regen-vue.mjs')
  }
  if (spawnSync(process.execPath, ['-e', "require.resolve('@playwright/test')"], { cwd: REPO, env: process.env }).status !== 0) {
    missing('@playwright/test is not installed', 'run: pnpm install')
  }
  fs.mkdirSync(RUNTIME, { recursive: true })
  const ws = makeWorkspace(path.join(RUNTIME, `vue-ws-${setId}`), files)

  const dataDir = path.join(RUNTIME, `vue-data-${setId}`)
  fs.rmSync(dataDir, { recursive: true, force: true })
  fs.mkdirSync(dataDir, { recursive: true })
  const backLog = path.join(RUNTIME, `vue-${setId}-back.log`)
  fs.rmSync(backLog, { force: true })
  const back = spawn(bin, [], {
    env: { ...process.env, AUTO_JADE_WORKSPACE: ws, AUTO_JADE_DATA_DIR: dataDir, AUTO_HTTP_PORT: String(BACK_PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  back.stdout.on('data', (d) => fs.appendFileSync(backLog, d))
  back.stderr.on('data', (d) => fs.appendFileSync(backLog, d))

  const frontLog = path.join(RUNTIME, `vue-${setId}-front.log`)
  fs.rmSync(frontLog, { force: true })
  const front = spawn(
    process.execPath,
    ['node_modules/vite/bin/vite.js', '--strictPort', '--host', '127.0.0.1', '--port', String(FRONT_PORT)],
    {
      cwd: VUE_DIR,
      env: { ...process.env, AUTO_HTTP_PORT: String(BACK_PORT), AUTO_FRONT_PORT: String(FRONT_PORT), TAURI_ENV: '1' },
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
    if (!backUp) backUp = await up(`http://127.0.0.1:${BACK_PORT}/api/ws_root`)
    if (!frontUp) frontUp = await up(`http://127.0.0.1:${FRONT_PORT}/`)
    if (!(backUp && frontUp)) await sleep(150)
  }
  if (!(backUp && frontUp)) {
    try { back.kill('SIGTERM') } catch {}
    try { front.kill('SIGTERM') } catch {}
    missing(`the Vue track did not come up on ${FRONT_PORT}/${BACK_PORT} (logs: ${path.relative(REPO, backLog)})`)
  }
  const stop = async () => {
    for (const p of [front, back]) {
      try { p.kill('SIGTERM') } catch {}
    }
    await sleep(300)
  }
  const onCrash = () => {
    for (const p of [front, back]) {
      try { p.kill('SIGKILL') } catch {}
    }
  }
  process.once('uncaughtExceptionMonitor', onCrash)
  process.once('exit', onCrash)
  return { ws, url: `http://127.0.0.1:${FRONT_PORT}`, stop, prepMs: Date.now() - prep }
}

export async function readStoreState(page) {
  return page.evaluate(() => {
    const s = window.__autoJadeStore
    if (!s) return null
    const u = (v) => (v && typeof v === 'object' && 'value' in v ? v.value : v)
    return {
      editor_mode: u(s.editor_mode),
      rich_mode: u(s.rich_mode),
      src_show: u(s.src_show),
      preview: u(s.preview),
      active_body: u(s.active_body),
      active_dirty: u(s.active_dirty),
      active_rev: u(s.active_rev),
      active_uid: u(s.active_uid),
      active_key: u(s.active_key),
      rich_patches_applied: u(s.rich_patches_applied),
      rich_stale_dropped: u(s.rich_stale_dropped),
      rich_fallback_open: u(s.rich_fallback_open),
      rich_fallback_stage: u(s.rich_fallback_stage),
      rich_fallback_reason: u(s.rich_fallback_reason),
      rich_fallback_msg: u(s.rich_fallback_msg),
      rich_fallback_line: u(s.rich_fallback_line),
      rich_fallback_start: u(s.rich_fallback_start),
      rich_fallback_end: u(s.rich_fallback_end),
      rich_fallback_pending: u(s.rich_fallback_pending),
      save_result: u(s.save_result),
      save_note: u(s.save_note),
    }
  })
}

export async function readEditorText(page) {
  return page.evaluate(() => {
    const content = document.querySelector('.cm-content')
    if (!content) return null
    const lines = [...content.querySelectorAll(':scope > .cm-line')]
    if (lines.length === 0) return ''
    return lines.map((el) => el.textContent ?? '').join('\n')
  })
}

export function listDraftFiles(ws) {
  const root = path.join(ws, '.auto-jade', 'drafts', 'v1')
  if (!fs.existsSync(root)) return []
  const out = []
  const walk = (d) => {
    for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, ent.name)
      if (ent.isDirectory()) walk(p)
      else out.push(path.relative(root, p).replace(/\\/g, '/'))
    }
  }
  walk(root)
  out.sort()
  return out
}
