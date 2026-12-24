// PLAN-045 · V-02 / AC-02 (generated Rust backend) — settlement is bounded
// at both ends on real disk records: a settle for checkpoint seq 1 / revision
// 1 never removes a confirmed revision-2 checkpoint, an unknown revision is
// kept, a late old checkpoint does not revive, and all of that is still true
// after the process is killed and restarted. Existing v1 records stay
// byte-identical (read-only compatibility, no migration).
//
//   node tests/default-editor/045/v02-backend.test.mjs
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { startBackend, makeWorkspace } from './lib/backend.mjs'
import { recorder, t0, HERE } from './lib/recorder.mjs'

const r = recorder('045-v02-backend')
const start = t0()
const RUNTIME = path.join(HERE, '.runtime')
const ws = makeWorkspace(path.join(RUNTIME, 'v02b-ws'))
const data = path.join(RUNTIME, 'v02b-data')
fs.rmSync(data, { recursive: true, force: true })
fs.mkdirSync(data, { recursive: true })
const env = { AUTO_JADE_DATA_DIR: data }
let port = 19461
let b = await startBackend({ ws, port, env })
const text = async (route) => (await fetch(`${b.url}/${route}`)).json()
const post = (route, body) => b.post(route, body)
const v1 = (...p) => path.join(ws, '.auto-jade', 'drafts', 'v1', ...p)
const names = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).sort() : [])
const sha = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex')
const treeHash = (dir) => Object.fromEntries(names(dir).map((n) => [n, sha(path.join(dir, n))]))

r.eq(await text('draft_begin'), '1', 'begin: first session epoch')
const d1 = await text('draft_alloc')
r.eq(d1, 'd0001', 'alloc: workspace identity')
const epoch = 1
r.eq(await post('draft_checkpoint', { doc_id: d1, epoch, erev: 1, path: 'wiki/b.ad', name: 'b', body: 'B1\n', orig: 'B0\n' }), 'ok:1', 'checkpoint: revision 1')
r.eq(await post('draft_checkpoint', { doc_id: d1, epoch, erev: 2, path: 'wiki/b.ad', name: 'b', body: 'B2\n', orig: 'B0\n' }), 'ok:2', 'checkpoint: revision 2 confirmed')
r.eq(names(v1(d1)).join(','), 'c00001.body,c00001.meta,c00001.orig,c00002.body,c00002.meta,c00002.orig', 'checkpoint: two records on disk')

// 1. Settle the saved revision only: sequence 1 and revision 1 are the bounds.
r.eq(await post('draft_settle', { doc_id: d1, seq: 1, event: 'saved', link_id: '', erev: 1 }), 'ok', 'settle: accepted')
r.eq(names(v1(d1)).join(','), 'c00002.body,c00002.meta,c00002.orig,s00001.meta', 'settle: only the saved checkpoint removed, tombstone kept')
const tomb = fs.readFileSync(v1(d1, 's00001.meta'), 'utf8')
r.check(tomb.includes('event=saved\n') && tomb.includes('settle_erev=1\n') && tomb.includes('seq=1\n'), 'settle: tombstone records event, bounds', tomb)
let list = JSON.parse(await text('draft_list'))
r.eq(JSON.stringify(list.pending.map((p) => [p.doc, p.seq, p.erev])), JSON.stringify([[d1, 2, 2]]), 'settle: restart listing offers the newer confirmed revision')
r.eq(JSON.stringify(list.bad), '[]', 'settle: no damaged record')
r.eq(await post('draft_read', { doc_id: d1, seq: 2 }), 'B2\n', 'settle: newer draft reads back')
r.eq(await post('draft_read_orig', { doc_id: d1, seq: 2 }), 'B0\n', 'settle: newer draft baseline reads back')
r.eq(await post('draft_read', { doc_id: d1, seq: 1 }), '', 'settle: settled checkpoint no longer readable')

// 2. A sequence bound that covers both records still honours the revision bound.
r.eq(await post('draft_settle', { doc_id: d1, seq: 2, event: 'saved', link_id: '', erev: 1 }), 'ok', 'settle: wide sequence accepted')
r.eq(names(v1(d1)).join(','), 'c00002.body,c00002.meta,c00002.orig,s00001.meta,s00002.meta', 'settle: revision-2 record kept under a revision-1 bound')
list = JSON.parse(await text('draft_list'))
r.eq(JSON.stringify(list.pending.map((p) => [p.doc, p.seq, p.erev])), JSON.stringify([[d1, 2, 2]]), 'settle: listing unchanged')

// 3. A late checkpoint of an already settled revision does not revive it.
r.eq(await post('draft_checkpoint', { doc_id: d1, epoch, erev: 1, path: 'wiki/b.ad', name: 'b', body: 'B1-late\n', orig: 'B0\n' }), 'ok:3', 'late: late old checkpoint stored')
list = JSON.parse(await text('draft_list'))
r.eq(JSON.stringify(list.pending.map((p) => [p.doc, p.seq, p.erev])), JSON.stringify([[d1, 2, 2]]), 'late: settled revision stays settled')
r.eq(await post('draft_settle', { doc_id: d1, seq: 2, event: 'saved', link_id: '', erev: 2 }), 'ok', 'settle: revision 2 settled')
list = JSON.parse(await text('draft_list'))
r.eq(JSON.stringify(list.pending), '[]', 'settle: nothing pending once revision 2 is saved')

// 4. A record whose revision cannot be determined is kept, reported, never
// offered for recovery.
const d2 = await text('draft_alloc')
r.eq(await post('draft_checkpoint', { doc_id: d2, epoch, erev: 1, path: 'wiki/c.ad', name: 'c', body: 'C1\n', orig: 'C0\n' }), 'ok:1', 'unknown: checkpoint stored')
const meta2 = v1(d2, 'c00001.meta')
fs.writeFileSync(meta2, fs.readFileSync(meta2, 'utf8').split('\n').filter((l) => !l.startsWith('erev=')).join('\n'))
r.eq(await post('draft_settle', { doc_id: d2, seq: 1, event: 'discarded', link_id: '', erev: 1 }), 'ok', 'unknown: settle itself succeeds')
r.eq(names(v1(d2)).join(','), 'c00001.body,c00001.meta,c00001.orig,s00001.meta', 'unknown: undetermined record kept for manual recovery')
list = JSON.parse(await text('draft_list'))
r.eq(JSON.stringify(list.pending), '[]', 'unknown: not offered for recovery')
r.check(JSON.stringify(list.bad).includes(`"file":"${d2}/c00001.meta"`) && JSON.stringify(list.bad).includes('erev-invalid'), 'unknown: damage visible', JSON.stringify(list.bad))

// 5. Legacy v1 records: written by an older session, listed and read without
// being rewritten. A minimal record with len only (no byte size, no digest)
// is still valid.
const d4 = await text('draft_alloc')
r.eq(await post('draft_checkpoint', { doc_id: d4, epoch, erev: 4, path: 'wiki/legacy.ad', name: 'legacy', body: 'keep\n', orig: 'base\n' }), 'ok:1', 'legacy: existing v1 record written')
const d5 = 'd0005'
fs.mkdirSync(v1(d5), { recursive: true })
fs.writeFileSync(v1(d5, 'c00001.body'), 'old\n')
fs.writeFileSync(v1(d5, 'c00001.orig'), 'new\n')
fs.writeFileSync(v1(d5, 'c00001.meta'), 'schema=1\ndoc=d0005\nevent=checkpoint\nepoch=1\nerev=3\nlen=4\nleno=4\npath=wiki/old.ad\nname=old\nat=2026-12-01 10:00\n')
const before = { ...treeHash(v1(d4)), ...Object.fromEntries(Object.entries(treeHash(v1(d5))).map(([k, v]) => [`d5/${k}`, v])) }
list = JSON.parse(await text('draft_list'))
const legacy = Object.fromEntries(list.pending.map((p) => [p.doc, [p.seq, p.erev, p.path, p.name]]))
r.eq(JSON.stringify(legacy[d4]), JSON.stringify([1, 4, 'wiki/legacy.ad', 'legacy']), 'legacy: v1 record listed with its source')
r.eq(JSON.stringify(legacy[d5]), JSON.stringify([1, 3, 'wiki/old.ad', 'old']), 'legacy: minimal v1 record is still valid')
r.eq(await post('draft_read', { doc_id: d5, seq: 1 }), 'old\n', 'legacy: body reads back')
r.eq(await post('draft_read_orig', { doc_id: d5, seq: 1 }), 'new\n', 'legacy: baseline reads back')
const after = { ...treeHash(v1(d4)), ...Object.fromEntries(Object.entries(treeHash(v1(d5))).map(([k, v]) => [`d5/${k}`, v])) }
r.eq(JSON.stringify(after), JSON.stringify(before), 'legacy: listing and reading rewrite nothing')

// 6. Kill the process and start again: the same bounds and the same listing.
const beforeKill = await text('draft_list')
b.child.kill('SIGKILL')
await b.exited
port += 1
b = await startBackend({ ws, port, env })
r.eq(await text('draft_begin'), '2', 'restart: a new session epoch')
r.eq(await text('draft_list'), beforeKill, 'restart: identical listing after a crash')
r.eq(await post('draft_settle', { doc_id: d1, seq: 3, event: 'discarded', link_id: '', erev: 1 }), 'ok', 'restart: settle works on the old instance')
r.eq(names(v1(d1)).join(','), 's00001.meta,s00002.meta,s00003.meta', 'restart: the late old checkpoint cleaned, tombstones kept')

await b.stop()
const wallMs = Math.round(t0() - start)
r.finish({ wallMs, backend: b.bin })
