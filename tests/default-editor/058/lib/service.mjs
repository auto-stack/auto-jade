// PLAN-058 direct generated-backend harness.
//
// The Rust backend is a PREPARATION artifact (gen-vue / serve-back). Cases
// start that prepared binary directly and fail with exit code 3 if it is
// missing or older than the provider source. They never compile inside the
// 10-second test budget.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { HERE, REPO } from './recorder.mjs'

export const SAMPLE = path.join(REPO, 'docs/releases/v0.1.0-rc/sample-workspace')
export const RUNTIME = path.join(HERE, '.runtime')
export const OPS = ['knowledge_capabilities', 'knowledge_lookup', 'knowledge_reveal']

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export function backendPath() {
  const ws = path.join(REPO, 'rust-workspace')
  let dirs = []
  try {
    dirs = fs.readdirSync(ws, { withFileTypes: true })
      .filter((d) => d.isDirectory() && d.name.endsWith('-back'))
      .map((d) => {
        const exe = path.join(ws, d.name, 'bin', 'debug', `${d.name}.exe`)
        try {
          return { dir: d.name, exe, mtime: fs.statSync(exe).mtimeMs }
        } catch {
          return null
        }
      })
      .filter(Boolean)
      .sort((a, b) => b.mtime - a.mtime)
  } catch {}
  return dirs[0]?.exe ?? null
}

function assertPrepared() {
  const bin = backendPath()
  if (!bin) {
    console.error('[058] preparation missing: no generated backend binary under rust-workspace/*-back/bin/debug')
    console.error('  run: AUTO_UI_ACE_VUE=1 <auto-ui-tool> gen-vue .')
    process.exit(3)
  }
  const built = fs.statSync(bin).mtimeMs
  for (const rel of ['src/back/api.at', 'src/back/knowledge.at']) {
    if (fs.statSync(path.join(REPO, rel)).mtimeMs > built) {
      console.error(`[058] preparation missing: backend binary older than ${rel}`)
      console.error('  run: AUTO_UI_ACE_VUE=1 <auto-ui-tool> gen-vue .')
      process.exit(3)
    }
  }
  return bin
}

async function freePort() {
  return await new Promise((resolve, reject) => {
    const s = net.createServer()
    s.on('error', reject)
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port
      s.close(() => resolve(p))
    })
  })
}

/**
 * Create isolated A/B workspace copies and launch the prepared backend with
 * a policy path under the case's private .runtime directory.
 */
export async function launchCase(id) {
  const bin = assertPrepared()
  const base = path.join(RUNTIME, id)
  fs.rmSync(base, { recursive: true, force: true })
  const A = path.join(base, 'A')
  const B = path.join(base, 'B')
  fs.mkdirSync(base, { recursive: true })
  fs.cpSync(SAMPLE, A, { recursive: true })
  fs.cpSync(SAMPLE, B, { recursive: true })
  const policyPath = path.join(base, 'policy.json')
  const logPath = path.join(base, 'backend.log')
  const port = await freePort()
  const logFd = fs.openSync(logPath, 'w')
  const child = spawn(bin, [], {
    env: {
      ...process.env,
      AUTO_JADE_WORKSPACE: A,
      AUTO_HTTP_PORT: String(port),
      AUTO_JADE_KNOWLEDGE_POLICY: policyPath,
      AUTO_JADE_KNOWLEDGE_BOOT: `boot-${id}-${Date.now()}`,
    },
    stdio: ['ignore', logFd, logFd],
    windowsHide: true,
  })
  fs.closeSync(logFd)
  const url = `http://127.0.0.1:${port}`
  let up = false
  const until = Date.now() + 8000
  while (Date.now() < until) {
    if (child.exitCode !== null) break
    try {
      if ((await fetch(`${url}/api/ws_root`)).ok) {
        up = true
        break
      }
    } catch {}
    await sleep(25)
  }
  if (!up) {
    try { child.kill() } catch {}
    console.error(`[058] preparation failed: backend did not start (${path.relative(REPO, logPath)})`)
    try { console.error(fs.readFileSync(logPath, 'utf8').slice(-2000)) } catch {}
    process.exit(3)
  }
  const post = async (route, body = {}) => {
    const res = await fetch(url + route, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    const text = await res.text()
    let json = null
    try { json = JSON.parse(text) } catch {}
    return { http: res.status, text, json }
  }
  const writePolicy = (value) => {
    fs.writeFileSync(policyPath, typeof value === 'string' ? value : JSON.stringify(value, null, 2))
  }
  const provider = (op, body) => post(`/api/knowledge-provider/1/${op}`, body)
  const stop = async () => {
    if (child.exitCode === null) {
      try { child.kill() } catch {}
      for (let i = 0; i < 50 && child.exitCode === null; i++) await sleep(10)
    }
  }
  return { bin, base, A, B, policyPath, logPath, url, port, child, post, provider, writePolicy, stop }
}

export function policyFor(A, B, grants) {
  return {
    libraries: [
      { id: 'lib-A', root: A },
      { id: 'lib-B', root: B },
    ],
    grants,
  }
}

export function grant(cred, principal, application, library, documents, operations = OPS) {
  return { cred, principal, application, operations: [...operations], source: 'autojade', library, documents }
}

export function locatorFields(locator) {
  const parts = String(locator).split('|')
  return {
    kind: parts[0],
    query_tag: parts[1],
    item_id: parts[2],
    start: Number(parts[3]),
    end: Number(parts[4]),
    signature: parts[5],
  }
}

export async function cap(h, cred, version = 'quick-lookup.knowledge/1') {
  return h.provider('capabilities', { cred, version })
}

export async function lookup(h, cred, text, requestId = 'r-058', extra = {}) {
  return h.provider('lookup', {
    cred,
    version: 'quick-lookup.knowledge/1',
    request_id: requestId,
    source: 'autojade',
    text,
    ...extra,
  })
}

export async function reveal(h, cred, requestId, epoch, item) {
  return h.provider('reveal', {
    cred,
    version: 'quick-lookup.knowledge/1',
    request_id: requestId,
    grant_epoch: epoch,
    source: 'autojade',
    reference: { item_id: item.item_id, source: item.source },
  })
}

export async function filesSnapshot(root) {
  const out = {}
  const walk = (dir, prefix) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(dir, ent.name)
      const rel = prefix ? `${prefix}/${ent.name}` : ent.name
      if (ent.isDirectory()) {
        walk(full, rel)
      } else if (ent.isFile()) {
        out[rel] = {
          size: fs.statSync(full).size,
          mtimeMs: fs.statSync(full).mtimeMs,
          bytes: fs.readFileSync(full).toString('base64'),
        }
      }
    }
  }
  walk(root, '')
  return out
}
