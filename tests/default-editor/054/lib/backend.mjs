// tests/default-editor/054/lib/backend.mjs — launch compiled generated Rust backend (no implicit compile).
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { REPO } from './recorder.mjs'

const WORKTREE_ROOT = path.resolve(REPO, '..')
const SIBLING_LANG = process.env.AUTO_JADE_LANG_ROOT ?? path.join(WORKTREE_ROOT, 'auto-lang')
const BACK_SRC = ['api.at', 'wsys.at', 'document_catalog.at', 'versioned_save.at', 'drafts.at', 'lifecycle.at', 'ranges.at', 'xfer.at', 'history.at', 'assets.at']
const SOURCE_MTIME = Math.max(...BACK_SRC.map((f) => fs.statSync(path.join(REPO, 'src/back', f)).mtimeMs))

export function findBackend() {
  if (process.env.AUTO_JADE_054_BACK_BIN && fs.existsSync(process.env.AUTO_JADE_054_BACK_BIN)) {
    return process.env.AUTO_JADE_054_BACK_BIN
  }
  const searchDirs = [
    path.join(WORKTREE_ROOT, 'target', 'debug'),
    path.join(SIBLING_LANG, 'target', 'debug'),
  ]
  const genConsumers = [
    path.join(WORKTREE_ROOT, 'target', 'generated-consumers'),
    path.join(SIBLING_LANG, 'target', 'generated-consumers'),
  ]
  for (const root of genConsumers) {
    if (!fs.existsSync(root)) continue
    for (const hash of fs.readdirSync(root)) {
      searchDirs.push(path.join(root, hash, 'debug'))
    }
  }
  const out = []
  for (const dir of searchDirs) {
    if (!fs.existsSync(dir)) continue
    for (const f of fs.readdirSync(dir)) {
      if (/^auto-jade-.*-back$/.test(f)) {
        const p = path.join(dir, f)
        const st = fs.statSync(p)
        if (st.isFile() && (st.mode & 0o111) !== 0) out.push({ p, mtimeMs: st.mtimeMs })
      }
    }
  }
  out.sort((a, b) => b.mtimeMs - a.mtimeMs)
  const newest = out[0]
  if (!newest || newest.mtimeMs < SOURCE_MTIME) return ''
  return newest.p
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export const missing = (why, hint) => {
  console.error(`[054] preparation missing: ${why}`)
  if (hint) console.error(`  ${hint}`)
  process.exit(3)
}

export async function startBackend({ ws = '', port = 9547, env = {}, bin = '', cwd = undefined }) {
  const use = bin || findBackend()
  if (!use) {
    missing(
      'compiled generated backend not found or stale',
      'build the generated auto-jade-*-back binary before running tests',
    )
  }
  const childEnv = { ...process.env, AUTO_HTTP_PORT: String(port), ...env }
  if (ws) childEnv.AUTO_JADE_WORKSPACE = ws
  else delete childEnv.AUTO_JADE_WORKSPACE
  delete childEnv.AUTO_PROJECT_DIR

  const child = spawn(use, [], {
    cwd,
    env: childEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let log = ''
  child.stdout.on('data', (d) => (log += d))
  child.stderr.on('data', (d) => (log += d))
  const url = `http://127.0.0.1:${port}/api`
  let up = false
  for (const till = Date.now() + 6000; Date.now() < till && !up; ) {
    if (child.exitCode !== null || child.signalCode !== null) break
    try {
      up = (await fetch(`${url}/ws_root`)).ok
    } catch {}
    if (!up) await sleep(40)
  }
  if (!up) {
    try { child.kill('SIGTERM') } catch {}
    throw new Error(`[054] backend failed to start on ${port} (exit=${child.exitCode}/${child.signalCode}):\n${log.slice(-1000)}`)
  }
  const unpack = (text) => {
    let v = JSON.parse(text)
    if (typeof v === 'string' && /^[\[{]/.test(v)) {
      try { v = JSON.parse(v) } catch {}
    }
    return v
  }
  const get = async (route) => {
    const res = await fetch(`${url}/${route}`)
    return unpack(await res.text())
  }
  const post = async (route, body) => {
    const res = await fetch(`${url}/${route}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    return unpack(await res.text())
  }
  const postRaw = async (route, body) => {
    const res = await fetch(`${url}/${route}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    return JSON.parse(await res.text())
  }
  const stop = async () => {
    if (child.exitCode !== null || child.signalCode !== null) return
    try { child.kill('SIGTERM') } catch {}
    for (const till = Date.now() + 3000; Date.now() < till && child.exitCode === null && child.signalCode === null; ) await sleep(20)
    if (child.exitCode === null && child.signalCode === null) {
      try { child.kill('SIGKILL') } catch {}
    }
  }
  return { bin: use, child, url, get, post, postRaw, stop, log: () => log }
}
