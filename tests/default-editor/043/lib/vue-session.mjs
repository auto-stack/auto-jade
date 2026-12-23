// tests/default-editor/043/lib/vue-session.mjs — the Vue track of AutoJade
// (generated Vue app + its Rust backend) for one desktop case.
//
// Starting the backend and the Vite dev server is PREPARATION, done once per
// case outside the 10 s budget; the case then drives a real Chromium page.
// Needs: the generated backend binary (tools/prepare-backend.mjs), the
// generated Vue app (gen/front/vue, `node scripts/regen-vue.mjs`) and
// @playwright/test with its Chromium.
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { HERE, REPO } from './recorder.mjs'

export const RUNTIME = path.join(HERE, '.runtime')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const BACK_PORT = Number(process.env.AUTO_JADE_043_PORT ?? 9437) + 10
const FRONT_PORT = Number(process.env.AUTO_JADE_043_FRONT_PORT ?? 4449)
const VUE_DIR = path.join(REPO, 'gen', 'front', 'vue')
const BIN = path.join(REPO, 'rust-workspace/auto-jade-fff4753f-back/bin/debug/auto-jade-fff4753f-back')

const missing = (why, hint) => {
  console.error(`[043] preparation missing: ${why}`)
  if (hint) console.error(`  ${hint}`)
  process.exit(3)
}

export async function ensureVue(setId, files) {
  const prep = Date.now()
  if (!fs.existsSync(BIN)) missing(`no generated backend at ${path.relative(REPO, BIN)}`, 'run: AUTO_UI_TOOL_BIN=<auto-ui-tool> node tests/default-editor/043/tools/prepare-backend.mjs')
  if (!fs.existsSync(path.join(VUE_DIR, 'node_modules', 'vite', 'bin', 'vite.js'))) missing('the generated Vue app is not built', 'run: node scripts/regen-vue.mjs')
  if (spawnSync('node', ['-e', "require.resolve('@playwright/test')"], { cwd: REPO }).status !== 0) missing('@playwright/test is not installed', 'run: pnpm install')
  const ws = path.join(RUNTIME, `vue-ws-${setId}`)
  fs.rmSync(ws, { recursive: true, force: true })
  fs.mkdirSync(path.join(ws, 'wiki'), { recursive: true })
  for (const f of files) fs.writeFileSync(path.join(ws, 'wiki', f.name), f.bytes)

  const backLog = path.join(RUNTIME, `vue-${setId}-back.log`)
  const back = spawn(BIN, [], { env: { ...process.env, AUTO_JADE_WORKSPACE: ws, AUTO_HTTP_PORT: String(BACK_PORT) }, stdio: ['ignore', 'pipe', 'pipe'] })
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
    back.kill('SIGTERM')
    front.kill('SIGTERM')
    missing(`the Vue track did not come up on ${FRONT_PORT}/${BACK_PORT} (logs: ${path.relative(REPO, backLog)})`)
  }
  const stop = async () => {
    for (const p of [front, back]) {
      try {
        p.kill('SIGTERM')
      } catch {}
    }
    await sleep(300)
  }
  return { ws, url: `http://127.0.0.1:${FRONT_PORT}`, stop, prepMs: Date.now() - prep }
}

/** Draft records of the host for a document — same format as the native track. */
const DOCS = new Map() // doc id → path: settle records carry no path

export function draftRecords(ws, rel) {
  const out = []
  const root = path.join(ws, '.auto-jade', 'drafts')
  if (!fs.existsSync(root)) return out
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]))
  for (const meta of walk(root).filter((f) => f.endsWith('.meta'))) {
    let text
    try {
      text = fs.readFileSync(meta, 'utf8')
    } catch {
      continue // a record being settled or replaced right now
    }
    const m = Object.fromEntries(text.split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]))
    if (m.path) DOCS.set(m.doc, m.path)
    if (DOCS.get(m.doc) !== rel) continue
    let mtime
    try {
      mtime = fs.statSync(meta).mtimeMs
    } catch {
      continue
    }
    const rec = { seq: Number(path.basename(meta).slice(1, 6)), kind: m.event, meta: text, mtime }
    if (path.basename(meta).startsWith('c')) {
      try {
        rec.body = fs.readFileSync(meta.slice(0, -5) + '.body')
        rec.orig = fs.readFileSync(meta.slice(0, -5) + '.orig')
      } catch {
        continue // being settled right now: the body is already gone
      }
    }
    out.push(rec)
  }
  return out.sort((a, b) => a.mtime - b.mtime)
}
