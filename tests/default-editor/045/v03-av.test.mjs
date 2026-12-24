// PLAN-045 · V-03 / AC-03 (native AV desktop) — a file outside the workspace
// is edited, its draft is protected under the user data directory (never next
// to the file), the process is killed without any cleanup, and the restarted
// application offers that draft with its source; recovering it creates a
// separate copy that is saved to a new path while the source stays unchanged.
//
//   DISPLAY=:99 node tests/default-editor/045/v03-av.test.mjs
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { recorder, t0, HERE } from './lib/recorder.mjs'
import { ensureAv, avDown, windows } from './lib/av-session.mjs'
import { drive, buf, metaOf } from './lib/av-case.mjs'

const r = recorder('045-v03-av')
const start = t0()
const RUNTIME = path.join(HERE, '.runtime')
const ext = path.join(RUNTIME, 'v03-ext')
const data = path.join(RUNTIME, 'v03-data')
const ws = path.join(RUNTIME, 'v03-ws')
for (const d of [ext, data, ws]) fs.rmSync(d, { recursive: true, force: true })
fs.mkdirSync(path.join(ext, 'x'), { recursive: true })
fs.mkdirSync(path.join(ext, 'y'), { recursive: true })
const X = path.join(ext, 'x', 'a.ad')
const Y = path.join(ext, 'y', 'a.ad')
const ORIGINAL = Buffer.from('ONE\n')
const EDITED = Buffer.from('XONE\n')
fs.writeFileSync(X, ORIGINAL)
fs.writeFileSync(Y, Buffer.from('TWO\n'))
const recovered = path.join(ext, 'recovered.ad')
const tree = (dir) => spawnSync('find', [dir, '-type', 'f'], { encoding: 'utf8' }).stdout.trim().split('\n').sort()
const outsideBefore = tree(ext)
process.env.AUTO_OPEN_PATH = X
process.env.AUTO_JADE_DATA_DIR = data
process.env.AUTO_JADE_DRAFT_ROOTS = data
process.env.AUTO_SAVE_PATH = recovered

// Session 1: edit the outside file, then the process is killed.
const s1 = await ensureAv('v03-av', [], { ws })
const prepMs = s1.prepMs
const first = await drive(s1, [
  { op: 'key', keys: ['o+ctrl'], name: 'open-external' },
  { op: 'pause', seconds: 0.9 },
  { op: 'click', x: 600, y: 101 },
  { op: 'key', keys: ['Home'] },
  { op: 'type', text: 'X', path: X, name: 'type-X' },
  { op: 'wait', path: X, name: 'checkpoint' },
  { op: 'grab', path: X, name: 'before-crash' },
  { op: 'file', path: X, name: 'source-before-crash' },
  { op: 'kill9', name: 'crash' },
], '045-v03-av-crash')
const byName = (n) => first.steps.find((s) => s.name === n)
// SIGKILL needs a moment before the X server unmaps the window.
for (let i = 0; i < 10 && windows().length; i++) await new Promise((res) => setTimeout(res, 120))
r.eq(windows().length, 0, 'crash: the window is gone')
r.eq(byName('crash')?.killed, true, 'crash: the process was killed, not asked to quit')
r.eq(buf(byName('checkpoint')?.drafts?.[0]?.body), EDITED, 'protect: the edit reached a checkpoint')
r.eq(buf(byName('source-before-crash')?.file), ORIGINAL, 'protect: the source file was not written')
const xroot = path.join(data, 'drafts', 'x1')
const docs = fs.existsSync(xroot) ? fs.readdirSync(xroot).sort() : []
r.eq(docs.length, 1, 'protect: one independent identity under the data directory')
const meta = metaOf({ meta: fs.existsSync(path.join(xroot, docs[0] ?? 'x0000', 'c00001.meta')) ? fs.readFileSync(path.join(xroot, docs[0], 'c00001.meta'), 'utf8') : '' })
r.eq(meta.src_kind, 'external', 'protect: source kind recorded')
r.eq(meta.path, X, 'protect: absolute source recorded')
r.eq(fs.readFileSync(path.join(xroot, docs[0] ?? 'x0000', 'c00001.body'), 'utf8'), EDITED.toString('utf8'), 'protect: checkpoint body is the edited buffer')
r.eq(tree(ext).join('|'), outsideBefore.join('|'), 'protect: nothing created next to the file')
r.eq(fs.readFileSync(X), ORIGINAL, 'protect: source bytes unchanged')
r.eq(fs.existsSync(path.join(ws, '.auto-jade', 'drafts')), false, 'protect: nothing stored in the workspace for an outside file')
fs.rmSync(path.join(HERE, '.results', 'av-session-045.json'), { force: true })

// Session 2: restart on the same workspace and data directory.
let prep2 = 0
const s2p = Date.now()
const s2 = await ensureAv('v03-av-restart', [], { ws })
prep2 = Date.now() - s2p
const second = await drive(s2, [
  { op: 'shot', name: '045-v03-av-restart' },
  { op: 'click', x: 121, y: 16, settle: 0.6, name: 'view-menu' },
  { op: 'click', x: 168, y: 328, settle: 0.8, name: 'recover-menu' },
  { op: 'shot', name: '045-v03-av-panel' },
  { op: 'click', x: 426, y: 433, settle: 0.9, name: 'recover-copy' },
  { op: 'click', x: 600, y: 300, settle: 0.3 },
  { op: 'key', keys: ['s+ctrl'], name: 'save-copy' },
  { op: 'waitbytes', path: recovered, b64: EDITED.toString('base64'), timeout: 8.0, name: 'copy-saved' },
  { op: 'file', path: X, name: 'source-after' },
], '045-v03-av-recover')
await avDown()
const b2 = (n) => second.steps.find((s) => s.name === n)
r.eq(second.steps.length, 9, 'restart: every step ran')
r.eq(b2('copy-saved')?.matched, true, 'recover: the copy was saved with the recovered bytes')
r.eq(fs.readFileSync(recovered), EDITED, 'recover: recovered file carries the draft, not the source')
r.eq(buf(b2('source-after')?.file), ORIGINAL, 'recover: the source file is unchanged')
r.eq(fs.readFileSync(Y), Buffer.from('TWO\n'), 'recover: the same-named neighbour is untouched')
r.eq(tree(ext).join('|'), [...outsideBefore, recovered].sort().join('|'), 'recover: only the recovered copy was added')
const live = fs.existsSync(xroot) ? fs.readdirSync(path.join(xroot, docs[0] ?? 'x0000')).sort() : []
r.check(live.every((f) => !/^c\d{5}\./.test(f)), 'recover: the source draft is consumed once the copy is protected', live.join(','))
const wallMs = Math.round(t0() - start) - prepMs - prep2
r.finish({ wallMs, prepMs, prepMs2: prep2, shots: second.steps.filter((s) => s.shot).map((s) => s.shot) })
