// tests/default-editor/045/lib/backend.mjs — launch the compiled generated
// Rust backend (prebuilt by the preparation step; tests never compile here).
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { REPO } from './recorder.mjs'

const SIBLING_LANG = path.resolve(REPO, '..', 'auto-lang')
const SOURCE_MTIME = Math.max(
  ...['api.at', 'wsys.at', 'versioned_save.at', 'drafts.at'].map((f) => fs.statSync(path.join(REPO, 'src/back', f)).mtimeMs),
)

export function findBackend() {
  if (process.env.AUTO_JADE_045_BACK_BIN) return process.env.AUTO_JADE_045_BACK_BIN
  const root = path.join(SIBLING_LANG, 'target', 'generated-consumers')
  if (!fs.existsSync(root)) return ''
  const out = []
  for (const hash of fs.readdirSync(root)) {
    const dir = path.join(root, hash, 'debug')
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

export const parseEnvelope = (s) => {
  let out = []
  let rest = s
  for (let i = 0; i < 3; i++) {
    const k = rest.indexOf('\n')
    if (k < 0) {
      out.push(rest)
      rest = ''
    } else {
      out.push(rest.slice(0, k))
      rest = rest.slice(k + 1)
    }
  }
  out.push(rest)
  return out
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export async function startBackend({ ws, port, env = {} }) {
  const bin = findBackend()
  if (!bin) {
    console.error('[045] preparation missing: compiled generated backend not found or stale')
    console.error('  prepare it with auto-ui-tool serve-back <api.at> <port> (see tests/default-editor/045/README.md)')
    process.exit(3)
  }
  const child = spawn(bin, [], {
    env: { ...process.env, AUTO_JADE_WORKSPACE: ws, AUTO_HTTP_PORT: String(port), ...env },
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
    if (!up) await sleep(50)
  }
  if (child.exitCode !== null || child.signalCode !== null) {
    // Another server may already own the port: never mistake it for this one.
    throw new Error(`[045] backend exited during startup (exit=${child.exitCode}/${child.signalCode}); is port ${port} already in use?\n${log.slice(-600)}`)
  }
  if (!up) {
    try { child.kill('SIGTERM') } catch {}
    throw new Error(`[045] backend failed to start on ${port} (exit=${child.exitCode}/${child.signalCode}):\n${log.slice(-1000)}`)
  }
  const post = async (route, body) => {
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
  const exited = new Promise((resolve) => {
    child.on('exit', (code, signal) => resolve({ code, signal }))
  })
  return {
    bin, child, url, post, stop, exited, log: () => log,
    read: async (p) => parseEnvelope(await post('read_source_versioned', { path: p })),
    write: async (p, expected, body, mode = 'replace') =>
      parseEnvelope(await post('write_source_versioned', { path: p, expected_version: expected, body, mode })),
  }
}

export function makeWorkspace(root) {
  fs.rmSync(root, { recursive: true, force: true })
  fs.mkdirSync(path.join(root, 'wiki'), { recursive: true })
  return root
}

export const tempFiles = (dir) => fs.readdirSync(dir).filter((f) => f.includes('.jade-save-') && f.endsWith('.tmp'))
export async function waitFor(fn, ms = 2000) {
  for (const till = Date.now() + ms; Date.now() < till; ) {
    const v = fn()
    if (v) return v
    await sleep(10)
  }
  return null
}
