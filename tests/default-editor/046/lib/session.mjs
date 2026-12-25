// tests/default-editor/046/lib/session.mjs — Vue track session: generated
// Vue app + Vite dev server + compiled Rust backend, one isolated workspace
// per case, headless Chromium. Startup is preparation outside the 10s budget.
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { HERE, REPO } from './recorder.mjs'
import { findBackend, missing, makeWorkspace } from './backend.mjs'

export const RUNTIME = path.join(HERE, '.runtime')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const BACK_PORT = Number(process.env.AUTO_JADE_046_PORT ?? 9468) + 10
const FRONT_PORT = Number(process.env.AUTO_JADE_046_FRONT_PORT ?? 4681)
const VUE_DIR = path.join(REPO, 'gen', 'front', 'vue')

export async function ensureVue(setId, files) {
  const prep = Date.now()
  const bin = findBackend()
  if (!bin) missing('compiled generated backend missing or stale', 'build it with auto-ui-tool serve-back <api.at> <port>')
  if (!fs.existsSync(path.join(VUE_DIR, 'node_modules', 'vite', 'bin', 'vite.js'))) missing('generated Vue app not built', 'run: node scripts/regen-vue.mjs')
  if (spawnSync(process.execPath, ['-e', "require.resolve('@playwright/test')"], { cwd: REPO, env: process.env }).status !== 0) missing('@playwright/test is not installed', 'run: pnpm install')
  const ws = makeWorkspace(path.join(RUNTIME, `vue-ws-${setId}`), files)

  const dataDir = path.join(RUNTIME, `vue-data-${setId}`)
  fs.rmSync(dataDir, { recursive: true, force: true })
  fs.mkdirSync(dataDir, { recursive: true })
  const backLog = path.join(RUNTIME, `vue-${setId}-back.log`)
  const back = spawn(bin, [], { env: { ...process.env, AUTO_JADE_WORKSPACE: ws, AUTO_JADE_DATA_DIR: dataDir, AUTO_HTTP_PORT: String(BACK_PORT) }, stdio: ['ignore', 'pipe', 'pipe'] })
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
  // A crashed case must not leave the ports held by this session's children
  // (the next case would silently talk to the previous workspace).
  const onCrash = () => {
    for (const p of [front, back]) {
      try { p.kill('SIGKILL') } catch {}
    }
  }
  process.once('uncaughtExceptionMonitor', onCrash)
  process.once('exit', onCrash)
  return { ws, url: `http://127.0.0.1:${FRONT_PORT}`, stop, prepMs: Date.now() - prep }
}

/** Wait until a leaf element outside the tree and the editor shows `label`. */
export async function waitLabel(page, label, ms = 8000) {
  for (const till = Date.now() + ms; Date.now() < till; ) {
    const up = await page.evaluate((s) => [...document.querySelectorAll('*')].some((e) => e.children.length === 0 && e.textContent === s && !e.closest('.jade-left-sidebar') && !e.closest('.cm-editor')), label)
    if (up) return true
    await page.waitForTimeout(20)
  }
  return false
}

/** Leaf texts outside the tree and the editor (tab titles, status bar). */
export const uiTexts = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('*')]
      .filter((e) => e.children.length === 0 && !e.closest('.jade-left-sidebar') && !e.closest('.cm-editor'))
      .map((e) => e.textContent)
      .filter((t) => t && t.trim()),
  )
