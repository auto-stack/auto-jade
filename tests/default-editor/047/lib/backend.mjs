// tests/default-editor/047/lib/backend.mjs — launch the compiled generated
// Rust backend (prebuilt by the preparation step; tests never compile here).
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { REPO } from './recorder.mjs'

const SIBLING_LANG = process.env.AUTO_JADE_LANG_ROOT ?? path.resolve(REPO, '..', 'auto-lang')
const BACK_SRC = ['api.at', 'wsys.at', 'document_catalog.at', 'versioned_save.at', 'drafts.at', 'lifecycle.at', 'ranges.at', 'xfer.at']
const SOURCE_MTIME = Math.max(...BACK_SRC.map((f) => fs.statSync(path.join(REPO, 'src/back', f)).mtimeMs))

export function findBackend() {
  if (process.env.AUTO_JADE_047_BACK_BIN) return process.env.AUTO_JADE_047_BACK_BIN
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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export const missing = (why, hint) => {
  console.error(`[047] preparation missing: ${why}`)
  if (hint) console.error(`  ${hint}`)
  process.exit(3)
}

export async function startBackend({ ws, port, env = {}, bin = '' }) {
  const use = bin || findBackend()
  if (!use) {
    missing(
      'compiled generated backend not found or stale',
      'prepare it with auto-ui-tool serve-back <api.at> <port> (see tests/default-editor/047/README.md)',
    )
  }
  const child = spawn(use, [], {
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
  if (!up) {
    try { child.kill('SIGTERM') } catch {}
    throw new Error(`[047] backend failed to start on ${port} (exit=${child.exitCode}/${child.signalCode}):\n${log.slice(-1000)}`)
  }
  // Scalar contract: the payload is a JSON string inside the response JSON
  // (a second encoding level for arrays/objects) or a bare bool.
  const unpack = (text) => {
    let v = JSON.parse(text)
    if (typeof v === 'string' && /^[\[{]/.test(v)) v = JSON.parse(v)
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
  const stop = async () => {
    if (child.exitCode !== null || child.signalCode !== null) return
    try { child.kill('SIGTERM') } catch {}
    for (const till = Date.now() + 3000; Date.now() < till && child.exitCode === null && child.signalCode === null; ) await sleep(20)
    if (child.exitCode === null && child.signalCode === null) {
      try { child.kill('SIGKILL') } catch {}
    }
  }
  return { bin: use, child, url, get, post, stop, log: () => log }
}

/** Write `{rel, bytes}` files into a fresh workspace and list it back. */
export function makeWorkspace(root, files) {
  fs.rmSync(root, { recursive: true, force: true })
  fs.mkdirSync(root, { recursive: true })
  for (const f of files) {
    const p = path.join(root, f.rel)
    fs.mkdirSync(path.dirname(p), { recursive: true })
    fs.writeFileSync(p, f.bytes)
  }
  return root
}

export const listWorkspace = (root) => {
  const out = []
  const walk = (d, pre) => {
    for (const name of fs.readdirSync(d).sort()) {
      if (name === '.auto-jade') continue
      const rel = pre ? `${pre}/${name}` : name
      const st = fs.statSync(path.join(d, name))
      if (st.isDirectory()) walk(path.join(d, name), rel)
      else out.push(`${rel}:${st.size}:${fs.readFileSync(path.join(d, name)).toString('hex').slice(0, 16)}`)
    }
  }
  walk(root, '')
  return out
}
