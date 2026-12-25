// PLAN-043 · V-02 / AC-02 (backend) — the generated Rust backend returns whole
// source bytes and names the files it cannot decode.
//
//   node tests/default-editor/043/v02-backend.test.mjs
//
// Real path: src/back/api.at compiled by `auto-ui-tool serve-back` (the same
// axum server the AV and Vue apps talk to), on an isolated copy of a
// workspace. The binary is built by tools/prepare-backend.mjs; the case starts
// it directly and refuses a binary older than the backend sources.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { recorder, REPO, t0 } from './lib/recorder.mjs'
import { insertXFixtures, FIXTURE_FILE } from './lib/expect.mjs'

const r = recorder('043-v02-backend')
const start = t0()
function findGeneratedBackend() {
  const wsDir = path.join(REPO, 'rust-workspace')
  if (!fs.existsSync(wsDir)) return ''
  const cands = []
  for (const ent of fs.readdirSync(wsDir, { withFileTypes: true })) {
    if (!ent.isDirectory() || !/^auto-jade-.*-back$/.test(ent.name)) continue
    const p = path.join(wsDir, ent.name, 'bin', 'debug', ent.name)
    if (fs.existsSync(p)) cands.push({ p, mtimeMs: fs.statSync(p).mtimeMs })
  }
  cands.sort((a, b) => b.mtimeMs - a.mtimeMs)
  return cands[0]?.p ?? ''
}
const BIN = findGeneratedBackend()
const missing = (why) => {
  console.error(`[043] preparation missing: ${why}`)
  console.error('  run: AUTO_UI_TOOL_BIN=<auto-ui-tool> node tests/default-editor/043/tools/prepare-backend.mjs')
  process.exit(3)
}
if (!BIN || !fs.existsSync(BIN)) missing('no generated backend under rust-workspace/auto-jade-*-back/bin/debug/')
const binTime = fs.statSync(BIN).mtimeMs
for (const f of ['api.at', 'wsys.at']) {
  const src = path.join(REPO, 'src/back', f)
  if (fs.statSync(src).mtimeMs > binTime) missing(`backend binary is older than src/back/${f}`)
}
const PORT = Number(process.env.AUTO_JADE_043_PORT ?? 9437)
const WS = path.join(REPO, 'tests/default-editor/043/.runtime/backend-ws')
fs.rmSync(WS, { recursive: true, force: true })
fs.cpSync(process.env.AUTO_JADE_FIXTURE ?? path.resolve(REPO, '..', 'auto-down', 'tmp', 'wiki-demo'), WS, { recursive: true })
const child = spawn(BIN, [], { env: { ...process.env, AUTO_JADE_WORKSPACE: WS, AUTO_HTTP_PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'pipe'] })
let boot = ''
child.stdout.on('data', (d) => (boot += d))
child.stderr.on('data', (d) => (boot += d))
const post = async (url, body) => {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  return { status: res.status, text: await res.text() }
}
let up = false
for (const till = Date.now() + 8000; Date.now() < till && !up;) {
  if (child.exitCode !== null) break
  try {
    up = (await fetch(`http://127.0.0.1:${PORT}/api/ws_root`)).ok
  } catch {}
  if (!up) await new Promise((x) => setTimeout(x, 100))
}
try {
  r.check(up, 'backend: the generated server comes up', boot.slice(-400))
  if (up) {
    const url = `http://127.0.0.1:${PORT}/api`
    const root = JSON.parse(await (await fetch(`${url}/ws_root`)).text())
    r.check(path.resolve(root) === path.resolve(WS), 'backend: the server serves the isolated workspace')
    const wiki = path.join(WS, 'wiki')
    const bad = Buffer.from([0xff, 0xfe, 0x23, 0x00, 0x20, 0x00, 0x74, 0x00])
    fs.writeFileSync(path.join(wiki, '043-not-utf8.ad'), bad)
    fs.writeFileSync(path.join(wiki, '043-empty.ad'), Buffer.alloc(0))
    const fx = insertXFixtures()
    const crlf = fx.find((f) => f.name === '03-bom-yaml-crlf-two-links.ad')
    fs.copyFileSync(FIXTURE_FILE(crlf), path.join(wiki, '043-crlf.ad'))

    const state = await post(`${url}/source_state`, { path: 'wiki/043-crlf.ad' })
    r.eq(state.status, 200, 'backend: source_state answers 200')
    r.eq(JSON.parse(state.text), 'ok', 'backend: a UTF-8 file is ok')
    const src = await post(`${url}/read_source`, { path: 'wiki/043-crlf.ad' })
    r.eq(src.status, 200, 'backend: read_source answers 200')
    r.eq(Buffer.from(JSON.parse(src.text), 'utf8'), Buffer.from(crlf.bytes), 'backend: BOM, YAML, CRLF and the last byte come back as-is')
    r.check(JSON.parse(src.text).startsWith('\uFEFF---'), 'backend: the BOM and frontmatter are included')

    const b = await post(`${url}/source_state`, { path: 'wiki/043-not-utf8.ad' })
    r.eq(JSON.parse(b.text), 'undecodable', 'backend: a non-UTF-8 file is undecodable')
    const bsrc = await post(`${url}/read_source`, { path: 'wiki/043-not-utf8.ad' })
    r.eq(JSON.parse(bsrc.text), '', 'backend: an undecodable file yields no text')
    r.check(!JSON.parse(bsrc.text).includes('\ufffd'), 'backend: no replacement character')
    r.eq(fs.readFileSync(path.join(wiki, '043-not-utf8.ad')), bad, 'backend: reading does not touch the file')

    const e = await post(`${url}/source_state`, { path: 'wiki/043-empty.ad' })
    r.eq(JSON.parse(e.text), 'ok', 'backend: an empty file is ok (writable source)')
    const esrc = await post(`${url}/read_source`, { path: 'wiki/043-empty.ad' })
    r.eq(JSON.parse(esrc.text), '', 'backend: an empty file reads as an empty source')

    const n = await post(`${url}/source_state`, { path: 'wiki/043-missing.ad' })
    r.eq(JSON.parse(n.text), 'not-found', 'backend: a missing file is not-found')
    r.eq(JSON.parse((await post(`${url}/read_source`, { path: 'wiki/043-missing.ad' })).text), '', 'backend: a missing file yields an empty source')

    // Every 042 sample: whole file, byte for byte.
    for (const f of fx) {
      const rel = `wiki/${f.name}`
      fs.copyFileSync(FIXTURE_FILE(f), path.join(WS, rel))
      const s = JSON.parse((await post(`${url}/read_source`, { path: rel })).text)
      r.eq(Buffer.from(s, 'utf8'), f.bytes, `backend: ${f.name} whole source`)
      r.eq(JSON.parse((await post(`${url}/source_state`, { path: rel })).text), 'ok', `backend: ${f.name} is ok`)
    }
  }
} finally {
  child.kill('SIGTERM')
}
r.finish({ wallMs: Math.round(t0() - start) })
