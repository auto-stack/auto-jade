// tests/default-editor/076/lib/session.mjs — Backend & Vue session helper for PLAN-076 (ports 9767 / 7681).
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { HERE, REPO } from './recorder.mjs'
import { findBackend, missing } from './backend.mjs'

export const RUNTIME = path.join(HERE, '.runtime')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export const BACK_PORT = Number(process.env.AUTO_JADE_076_PORT ?? process.env.AUTO_JADE_PORT ?? 9767)
export const FRONT_PORT = Number(process.env.AUTO_JADE_076_FRONT_PORT ?? process.env.AUTO_JADE_VUE_PORT ?? 7681)
const VUE_DIR = path.join(REPO, 'gen', 'front', 'vue')

export async function startBackendOnly(setId, { ws = '', backEnv = {}, backCwd = undefined, backPort = BACK_PORT } = {}) {
  const prep = Date.now()
  const bin = findBackend()
  if (!bin) missing('compiled generated backend missing or stale', 'run: node tests/default-editor/043/tools/prepare-backend.mjs')

  fs.mkdirSync(RUNTIME, { recursive: true })
  const backLog = path.join(RUNTIME, `back-${setId}.log`)
  fs.rmSync(backLog, { force: true })
  const childEnv = { ...process.env, AUTO_HTTP_PORT: String(backPort), ...backEnv }
  if (ws) childEnv.AUTO_JADE_WORKSPACE = ws
  else delete childEnv.AUTO_JADE_WORKSPACE
  delete childEnv.AUTO_PROJECT_DIR

  const back = spawn(bin, [], { cwd: backCwd, env: childEnv, stdio: ['ignore', 'pipe', 'pipe'] })
  back.stdout.on('data', (d) => fs.appendFileSync(backLog, d))
  back.stderr.on('data', (d) => fs.appendFileSync(backLog, d))

  const baseUrl = `http://127.0.0.1:${backPort}`
  let backUp = false
  for (const till = Date.now() + 15000; Date.now() < till && !backUp; ) {
    try { backUp = (await fetch(`${baseUrl}/api/ws_root`)).ok } catch { backUp = false }
    if (!backUp) await sleep(40)
  }
  if (!backUp) {
    try { back.kill('SIGTERM') } catch {}
    missing(`backend did not come up on ${backPort} (log: ${path.relative(REPO, backLog)})`)
  }
  const stop = async () => {
    try { back.kill('SIGTERM') } catch {}
    await sleep(120)
  }
  const onCrash = () => {
    try { back.kill('SIGKILL') } catch {}
  }
  process.once('uncaughtExceptionMonitor', onCrash)
  process.once('exit', onCrash)
  return { ws, backPort, baseUrl, stop, prepMs: Date.now() - prep }
}

export async function ensureVue(setId, { ws = '', backEnv = {}, backCwd = undefined, backPort = BACK_PORT, frontPort = FRONT_PORT } = {}) {
  const prep = Date.now()
  const bin = findBackend()
  if (!bin) missing('compiled generated backend missing or stale', 'run: node tests/default-editor/043/tools/prepare-backend.mjs')
  if (!fs.existsSync(path.join(VUE_DIR, 'node_modules', 'vite', 'bin', 'vite.js'))) missing('generated Vue app not built', 'run: node scripts/regen-vue.mjs')
  if (spawnSync(process.execPath, ['-e', "require.resolve('@playwright/test')"], { cwd: REPO, env: process.env }).status !== 0) missing('@playwright/test is not installed', 'run: pnpm install')

  fs.mkdirSync(RUNTIME, { recursive: true })
  const backLog = path.join(RUNTIME, `vue-${setId}-back.log`)
  fs.rmSync(backLog, { force: true })
  const childEnv = { ...process.env, AUTO_HTTP_PORT: String(backPort), ...backEnv }
  if (ws) childEnv.AUTO_JADE_WORKSPACE = ws
  else delete childEnv.AUTO_JADE_WORKSPACE
  delete childEnv.AUTO_PROJECT_DIR

  const back = spawn(bin, [], { cwd: backCwd, env: childEnv, stdio: ['ignore', 'pipe', 'pipe'] })
  back.stdout.on('data', (d) => fs.appendFileSync(backLog, d))
  back.stderr.on('data', (d) => fs.appendFileSync(backLog, d))

  const frontLog = path.join(RUNTIME, `vue-${setId}-front.log`)
  fs.rmSync(frontLog, { force: true })
  const front = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--strictPort', '--host', '127.0.0.1', '--port', String(frontPort)], {
    cwd: VUE_DIR,
    env: { ...process.env, AUTO_HTTP_PORT: String(backPort), AUTO_FRONT_PORT: String(frontPort), TAURI_ENV: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  front.stdout.on('data', (d) => fs.appendFileSync(frontLog, d))
  front.stderr.on('data', (d) => fs.appendFileSync(frontLog, d))

  const up = async (url) => {
    try { return (await fetch(url)).ok } catch { return false }
  }
  let backUp = false
  let frontUp = false
  for (const till = Date.now() + 20000; Date.now() < till && !(backUp && frontUp); ) {
    if (!backUp) backUp = await up(`http://127.0.0.1:${backPort}/api/ws_root`)
    if (!frontUp) frontUp = await up(`http://127.0.0.1:${frontPort}/`)
    if (!(backUp && frontUp)) await sleep(50)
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
    await sleep(160)
  }
  const onCrash = () => {
    for (const p of [front, back]) {
      try { p.kill('SIGKILL') } catch {}
    }
  }
  process.once('uncaughtExceptionMonitor', onCrash)
  process.once('exit', onCrash)
  return { ws, backPort, frontPort, baseUrl: `http://127.0.0.1:${backPort}`, vueUrl: `http://127.0.0.1:${frontPort}`, stop, prepMs: Date.now() - prep }
}
