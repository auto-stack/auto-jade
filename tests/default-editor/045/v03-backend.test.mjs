// PLAN-045 · V-03 / AC-03 (generated Rust backend) — drafts of files outside
// the workspace live in an independent store under the user data directory
// with their own identities and a source record: never next to the file, the
// source file is never touched, two same-named files in different folders stay
// distinguishable, the latest valid record is offered when the last one is
// damaged, a rejected write is reported instead of crashing, and everything
// is still there after a crash. Untitled documents keep the workspace v1
// store.
//
//   node tests/default-editor/045/v03-backend.test.mjs
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { startBackend, makeWorkspace } from './lib/backend.mjs'
import { recorder, t0, HERE } from './lib/recorder.mjs'

const r = recorder('045-v03-backend')
const start = t0()
const RUNTIME = path.join(HERE, '.runtime')
const ws = makeWorkspace(path.join(RUNTIME, 'v03b-ws'))
const data = path.join(RUNTIME, 'v03b-data')
const ext = path.join(RUNTIME, 'v03b-ext')
for (const d of [data, ext]) fs.rmSync(d, { recursive: true, force: true })
fs.mkdirSync(data, { recursive: true })
const X = path.join(ext, 'x', 'a.ad')
const Y = path.join(ext, 'y', 'a.ad')
fs.mkdirSync(path.dirname(X), { recursive: true })
fs.mkdirSync(path.dirname(Y), { recursive: true })
fs.writeFileSync(X, 'ONE\n')
fs.writeFileSync(Y, 'TWO\n')
const env = { AUTO_JADE_DATA_DIR: data }
let port = 19471
let b = await startBackend({ ws, port, env })
const text = async (route) => (await fetch(`${b.url}/${route}`)).json()
const post = (route, body) => b.post(route, body)
const xroot = path.join(data, 'drafts', 'x1')
const v1root = path.join(ws, '.auto-jade', 'drafts', 'v1')
const names = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).sort() : [])
const meta = (p) => Object.fromEntries(fs.readFileSync(p, 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]))
const snapshot = (dir) => {
  const out = {}
  const walk = (d, rel) => {
    for (const n of names(d)) {
      const p = path.join(d, n)
      const k = rel ? `${rel}/${n}` : n
      if (fs.statSync(p).isDirectory()) walk(p, k)
      else out[k] = createHash('sha256').update(fs.readFileSync(p)).digest('hex')
    }
  }
  walk(dir, '')
  return JSON.stringify(out)
}
const listRows = async () => JSON.parse(await text('draft_list'))

// 1. Two same-named files outside the workspace are readable sources.
const rx = (await b.read(X))
r.eq(rx[0], 'ok', 'external: x/a.ad reads as a versioned source')
r.eq(rx[3], 'ONE\n', 'external: x/a.ad content')
r.eq((await b.read(Y))[3], 'TWO\n', 'external: y/a.ad content')
const extBefore = snapshot(ext)
const e1 = await text('draft_alloc_ext')
const e2 = await text('draft_alloc_ext')
r.eq(e1, 'x0001', 'external: independent identity allocated')
r.eq(e2, 'x0002', 'external: second identity is distinct')
r.eq(names(xroot).join(','), 'x0001,x0002', 'external: store lives under the data directory')
r.eq(fs.existsSync(path.join(ws, '.auto-jade')), false, 'external: nothing created in the workspace for external files')
r.eq(await post('draft_checkpoint', { doc_id: e1, epoch: 1, erev: 1, path: X, name: 'a.ad', body: 'draft one\n', orig: 'ONE\n' }), 'ok:1', 'external: checkpoint for x/a.ad')
r.eq(await post('draft_checkpoint', { doc_id: e2, epoch: 1, erev: 1, path: Y, name: 'a.ad', body: 'draft two\n', orig: 'TWO\n' }), 'ok:1', 'external: checkpoint for y/a.ad')
const m1 = meta(path.join(xroot, e1, 'c00001.meta'))
r.eq(m1.src_kind, 'external', 'external: source kind recorded')
r.eq(m1.path, X, 'external: absolute source recorded')
r.eq(meta(path.join(xroot, e2, 'c00001.meta')).path, Y, 'external: the same name keeps its own source')
r.eq(snapshot(ext), extBefore, 'external: no file created next to the sources, sources unchanged')

// 2. Source paths are checked per store: absolute only outside, relative or
// empty only inside.
const d1 = await text('draft_alloc')
r.eq(await post('draft_checkpoint', { doc_id: d1, epoch: 1, erev: 1, path: X, name: 'a.ad', body: 'x\n', orig: '' }), 'err:path', 'guard: workspace store refuses an absolute source')
const e3 = await text('draft_alloc_ext')
r.eq(await post('draft_checkpoint', { doc_id: e3, epoch: 1, erev: 1, path: 'wiki/rel.ad', name: 'rel', body: 'x\n', orig: '' }), 'err:path', 'guard: external store refuses a relative source')
r.eq(await post('draft_checkpoint', { doc_id: e3, epoch: 1, erev: 1, path: '', name: '', body: 'x\n', orig: '' }), 'err:path', 'guard: external store refuses an empty source')
r.eq(names(path.join(xroot, e3)).join(','), '', 'guard: refused checkpoints leave nothing')
r.eq(names(path.join(v1root, d1)).join(','), '', 'guard: refused absolute source leaves nothing in the workspace store')

// 3. Untitled documents stay in the workspace v1 store.
const d2 = await text('draft_alloc')
r.eq(await post('draft_checkpoint', { doc_id: d2, epoch: 1, erev: 1, path: '', name: '未命名', body: 'nameless\n', orig: '' }), 'ok:1', 'untitled: checkpoint in the workspace store')
r.eq(names(path.join(v1root, d2)).join(','), 'c00001.body,c00001.meta,c00001.orig', 'untitled: stored under the workspace')

let list = await listRows()
const rows = Object.fromEntries(list.pending.map((p) => [p.doc, p]))
r.eq(JSON.stringify([rows[e1].path, rows[e1].ext, rows[e1].name]), JSON.stringify([X, 1, 'a.ad']), 'list: x/a.ad row carries its source')
r.eq(JSON.stringify([rows[e2].path, rows[e2].ext, rows[e2].name]), JSON.stringify([Y, 1, 'a.ad']), 'list: y/a.ad row carries its own source')
r.eq(JSON.stringify([rows[d2].path, rows[d2].ext ?? 0, rows[d2].name]), JSON.stringify(['', 0, '未命名']), 'list: untitled row is a workspace record')
r.eq(await post('draft_read', { doc_id: e1, seq: 1 }), 'draft one\n', 'list: the x draft reads back from the data directory')
r.eq(await post('draft_read', { doc_id: e2, seq: 1 }), 'draft two\n', 'list: the y draft reads back from the data directory')
r.eq(JSON.stringify(list.bad), '[]', 'list: nothing damaged')

// 4. A damaged latest record: the previous valid one is offered, the damage
// is visible, the damaged body is never returned.
r.eq(await post('draft_checkpoint', { doc_id: e1, epoch: 1, erev: 2, path: X, name: 'a.ad', body: 'draft two\n', orig: 'ONE\n' }), 'ok:2', 'damage: newer checkpoint stored')
fs.appendFileSync(path.join(xroot, e1, 'c00002.body'), 'corrupt')
list = await listRows()
const row1 = list.pending.find((p) => p.doc === e1)
r.eq(JSON.stringify([row1.seq, row1.erev]), JSON.stringify([1, 1]), 'damage: latest valid record offered')
r.check(JSON.stringify(list.bad).includes(`"file":"${e1}/c00002.meta"`) && JSON.stringify(list.bad).includes('len-mismatch'), 'damage: visible in the listing', JSON.stringify(list.bad))
r.eq(await post('draft_read', { doc_id: e1, seq: 2 }), '', 'damage: damaged body is not returned')
r.eq(await post('draft_read', { doc_id: e1, seq: 1 }), 'draft one\n', 'damage: previous valid body is returned')

// 5. Crash and restart: same rows, same damage.
const beforeKill = await text('draft_list')
b.child.kill('SIGKILL')
await b.exited
port += 1
b = await startBackend({ ws, port, env })
r.eq(await text('draft_list'), beforeKill, 'restart: identical listing after a crash')
r.eq(snapshot(ext), extBefore, 'restart: sources still untouched')

// 6. Settlement works in the external store too.
r.eq(await post('draft_settle', { doc_id: e2, seq: 1, event: 'discarded', link_id: '', erev: 1 }), 'ok', 'settle: external record settled')
r.eq(names(path.join(xroot, e2)).join(','), 's00001.meta', 'settle: checkpoint removed, tombstone kept')
r.eq((await listRows()).pending.some((p) => p.doc === e2), false, 'settle: no longer offered')

// 7. Rejected writes are reported, nothing half-written is offered and the
// service stays up.
const xrootMode = fs.statSync(xroot).mode & 0o777
fs.chmodSync(xroot, 0o500)
r.eq(await text('draft_alloc_ext'), '', 'refused: no identity when the store directory is read-only')
fs.chmodSync(xroot, xrootMode)
const e4 = await text('draft_alloc_ext')
r.check(/^x\d{4,}$/.test(e4), 'refused: identity again once writable', e4)
const dir4 = path.join(xroot, e4)
const mode4 = fs.statSync(dir4).mode & 0o777
fs.chmodSync(dir4, 0o500)
const refused = await post('draft_checkpoint', { doc_id: e4, epoch: 1, erev: 1, path: X, name: 'a.ad', body: 'nope\n', orig: 'ONE\n' })
fs.chmodSync(dir4, mode4)
r.check(refused.startsWith('err:'), 'refused: checkpoint reports an error', refused)
r.eq(names(dir4).join(','), '', 'refused: nothing written into the record directory')
r.eq((await listRows()).pending.some((p) => p.doc === e4), false, 'refused: not offered')
const e5 = await text('draft_alloc_ext')
r.eq(await post('draft_checkpoint', { doc_id: e5, epoch: 1, erev: 1, path: X, name: 'a.ad', body: 'again\n', orig: 'ONE\n' }), 'ok:1', 'refused: next checkpoint succeeds')
fs.chmodSync(dir4, mode4)
const mode5 = fs.statSync(path.join(xroot, e5)).mode & 0o777
fs.chmodSync(path.join(xroot, e5), 0o500)
const refusedSettle = await post('draft_settle', { doc_id: e5, seq: 1, event: 'discarded', link_id: '', erev: 1 })
fs.chmodSync(path.join(xroot, e5), mode5)
r.check(refusedSettle.startsWith('err:'), 'refused: settle reports an error', refusedSettle)
r.eq(names(path.join(xroot, e5)).join(','), 'c00001.body,c00001.meta,c00001.orig', 'refused: a settle that cannot be recorded removes nothing')
r.check((await listRows()).pending.some((p) => p.doc === e5), 'refused: record still offered')
r.check((await fetch(`${b.url}/ws_root`)).ok, 'refused: service still answers')
await b.stop()

// 8. Without a user data directory the external store is unavailable and
// says so; the workspace store still works.
const scrubbed = { AUTO_JADE_DATA_DIR: '', XDG_DATA_HOME: '', HOME: '', LOCALAPPDATA: '', APPDATA: '' }
port += 1
b = await startBackend({ ws, port, env: scrubbed })
r.eq(await text('draft_alloc_ext'), '', 'no data dir: external identity unavailable')
r.eq((await text('draft_alloc')).startsWith('d'), true, 'no data dir: workspace store still allocates')
r.eq(await post('draft_checkpoint', { doc_id: await text('draft_alloc'), epoch: 2, erev: 1, path: '', name: '未命名', body: 'still\n', orig: '' }), 'ok:1', 'no data dir: untitled checkpoint still protected')
r.eq((await listRows()).pending.length, 2, 'no data dir: existing records listed, nothing lost')
await b.stop()

const wallMs = Math.round(t0() - start)
r.finish({ wallMs, backend: b.bin })
