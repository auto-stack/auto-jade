// tests/default-editor/051/lib/session.mjs — Vue track session (unique ports 9517 / 5181).
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { HERE, REPO } from './recorder.mjs'
import { findBackend, missing } from './backend.mjs'

export const RUNTIME = path.join(HERE, '.runtime')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export const DEFAULT_BACK_PORT = Number(process.env.AUTO_JADE_051_PORT ?? 9517)
export const DEFAULT_FRONT_PORT = Number(process.env.AUTO_JADE_051_FRONT_PORT ?? 5181)
const VUE_DIR = path.join(REPO, 'gen', 'front', 'vue')

export async function ensureVue(
  setId,
  {
    ws = '',
    backEnv = {},
    backCwd = undefined,
    backPort = DEFAULT_BACK_PORT,
    frontPort = DEFAULT_FRONT_PORT,
  } = {},
) {
  const prep = performance.now()
  const bin = findBackend()
  if (!bin) missing('compiled generated backend missing or stale', 'build the generated auto-jade-*-back binary first')
  if (!fs.existsSync(path.join(VUE_DIR, 'node_modules', 'vite', 'bin', 'vite.js'))) {
    missing('generated Vue app not built', 'run: node scripts/regen-vue.mjs')
  }
  if (spawnSync(process.execPath, ['-e', "require.resolve('@playwright/test')"], { cwd: REPO, env: process.env }).status !== 0) {
    missing('@playwright/test is not installed', 'run: pnpm install')
  }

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
    try { return (await fetch(url)).ok } catch { return false }
  }
  let backUp = false
  let frontUp = false
  for (const till = Date.now() + 60000; Date.now() < till && !(backUp && frontUp); ) {
    if (!backUp) backUp = await up(`http://127.0.0.1:${backPort}/api/ws_root`)
    if (!frontUp) frontUp = await up(`http://127.0.0.1:${frontPort}/`)
    if (!(backUp && frontUp)) await sleep(80)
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
  return {
    ws,
    backPort,
    frontPort,
    url: `http://127.0.0.1:${frontPort}`,
    apiUrl: `http://127.0.0.1:${backPort}/api`,
    stop,
    prepMs: Math.round(performance.now() - prep),
  }
}
