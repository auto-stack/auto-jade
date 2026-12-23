// PLAN-043 · V-02 / AC-02 (native desktop) — real keys into the AV window.
//
//   node tests/default-editor/043/v02-av.test.mjs
//
// Real path: the AV AutoJade window, XTest keys only; evidence is the host's
// own draft checkpoints and the document files. A new line in a CRLF file
// keeps CRLF, an empty document uses LF, and a file that is not UTF-8 is
// read-only: keys and Ctrl+S leave no trace.
import fs from 'node:fs'
import path from 'node:path'
import { recorder, t0, HERE } from './lib/recorder.mjs'
import { insertXFixtures, withNewLineAfter, FIXTURE_FILE } from './lib/expect.mjs'
import { ensureAv, avDown } from './lib/av-session.mjs'
import { drive, lastBody, lastOrig, checkpoints, buf, named, firstDiff } from './lib/av-case.mjs'

const CASE = '043-v02-av'
const r = recorder(CASE)
const start = t0()
const crlf = insertXFixtures().find((f) => f.name === '03-bom-yaml-crlf-two-links.ad')
const crlfBytes = fs.readFileSync(FIXTURE_FILE(crlf))
const bad = Buffer.from([0xff, 0xfe, 0x23, 0x00, 0x20, 0x00, 0x74, 0x00]) // UTF-16LE "# t"
const files = [
  { name: '00.ad', bytes: crlfBytes }, // CRLF: a sample for the new line
  { name: '01.ad', bytes: Buffer.alloc(0) }, // empty: no sample → LF
  { name: '02.ad', bytes: bad }, // not UTF-8
]
const P = files.map((f) => `wiki/${f.name}`)
const session = await ensureAv(CASE, files)
const prepMs = session.prepMs
const driveAsync = async () => drive(session, steps, CASE)

const text = crlfBytes.toString('utf8')
const LINE = 2 // ends with CRLF
const col = text.split('\r\n')[LINE].length
const afterEnter = withNewLineAfter(crlfBytes, LINE, '\r\n')

const steps = [
  // 1. CRLF file: Enter at the end of line 2.
  { op: 'open', row: 0, path: P[0], name: 'crlf-open' },
  { op: 'goto', line: LINE, col, path: P[0] },
  { op: 'key', keys: ['Return'], path: P[0], name: 'crlf-enter' },
  { op: 'wait', path: P[0], name: 'crlf-typed' },
  { op: 'grab', path: P[0], name: 'crlf-typed-grab' },
  { op: 'key', keys: ['z+ctrl'], path: P[0], name: 'crlf-undo' },
  { op: 'wait', path: P[0], name: 'crlf-undone' },
  { op: 'grab', path: P[0], name: 'crlf-undone-grab' },
  // 2. Empty document: "a", Enter, "b" — the new line has no sample → LF.
  { op: 'open', row: 1, path: P[1], name: 'empty-open' },
  { op: 'goto', line: 0, col: 0, path: P[1] },
  { op: 'type', text: 'a', path: P[1], name: 'empty-a' },
  { op: 'wait', path: P[1], name: 'empty-a-wait' },
  { op: 'key', keys: ['Return'], path: P[1], name: 'empty-enter' },
  { op: 'wait', path: P[1], name: 'empty-enter-wait' },
  { op: 'type', text: 'b', path: P[1], name: 'empty-b' },
  { op: 'wait', path: P[1], name: 'empty-b-wait' },
  { op: 'grab', path: P[1], name: 'empty-grab' },
  { op: 'key', keys: ['z+ctrl'], path: P[1], name: 'empty-undo-1' },
  { op: 'wait', path: P[1], name: 'empty-undo-1-wait' },
  { op: 'grab', path: P[1], name: 'empty-undo-1-grab' },
  { op: 'key', keys: ['z+ctrl'], path: P[1], name: 'empty-undo-2' },
  { op: 'wait', path: P[1], name: 'empty-undo-2-wait' },
  { op: 'grab', path: P[1], name: 'empty-undo-2-grab' },
  { op: 'key', keys: ['z+ctrl'], path: P[1], name: 'empty-undo-3' },
  { op: 'wait', path: P[1], name: 'empty-undo-3-wait' },
  { op: 'grab', path: P[1], name: 'empty-undo-3-grab' },
  // 3. Not UTF-8: type and Ctrl+S.
  { op: 'open', row: 2, path: P[2], name: 'bad-open' },
  { op: 'shot', name: `${CASE}-not-utf8-opened` },
  { op: 'goto', line: 0, col: 0, path: P[2] },
  { op: 'type', text: 'XYZ', path: P[2], name: 'bad-type' },
  { op: 'pause', seconds: 0.4, path: P[2], name: 'bad-pause' },
  { op: 'grab', path: P[2], name: 'bad-after-type' },
  { op: 'key', keys: ['s+ctrl'], path: P[2], name: 'bad-save' },
  { op: 'pause', seconds: 0.6, path: P[2], name: 'bad-save-pause' },
  { op: 'shot', name: `${CASE}-not-utf8-after-keys` },
  { op: 'grab', path: P[2], name: 'bad-after-save' },
]
let report
try {
  report = await driveAsync()
} finally {
  await avDown()
}

const one = (name) => named(report, name)[0]

r.eq(report.steps.length, steps.length, 'driver: every step ran')
r.check(report.steps.filter((s) => s.op === 'open').every((s) => s.opened), 'driver: every document finished opening', JSON.stringify(report.steps.filter((s) => s.op === 'open').map((s) => s.opened)))
// 1. CRLF file.
r.eq(lastOrig(one('crlf-typed-grab')), crlfBytes, 'CRLF: the host keeps the saved source as loaded')
r.eq(one('crlf-typed').drafts.length, 1, 'CRLF: Enter is one change')
r.eq(one('crlf-typed').drafts[0]?.kind, 'checkpoint', 'CRLF: the change is checkpointed')
const typed = lastBody(one('crlf-typed-grab'))
r.eq(typed, afterEnter, 'CRLF: the new line break is CRLF')
r.eq(typed.length, crlfBytes.length + 2, 'CRLF: the buffer grew by exactly two bytes')
r.check(typed.includes('\r\n\r\n'), 'CRLF: the new CRLF is observable in the buffer')
// Where the buffer and the saved source first differ: exactly one inserted CRLF.
const i0 = firstDiff(typed, crlfBytes)
r.check(i0 >= 0, 'CRLF: the buffer differs from the saved source (dirty)')
r.eq(typed.subarray(i0, i0 + 2).toString('latin1'), '\r\n', 'CRLF: the inserted bytes are CR LF')
r.eq(Buffer.concat([typed.subarray(0, i0), typed.subarray(i0 + 2)]), crlfBytes, 'CRLF: existing lines are unchanged (only the new break was added)')
r.check(typed.subarray(0, i0).toString('utf8').endsWith('\r\n'), 'CRLF: the new line follows a CRLF line')
r.eq(one('crlf-undone').drafts.length, 1, 'CRLF: undo is one record')
r.eq(one('crlf-undone').drafts[0]?.kind, 'discarded', 'CRLF: undone — the host discarded the draft')
r.eq(checkpoints(one('crlf-undone-grab')).length, 0, 'CRLF: no live checkpoint remains')
r.eq(buf(one('crlf-undone-grab').file), crlfBytes, 'CRLF: the file is untouched')
// 2. Empty document.
r.eq(lastBody(one('empty-grab')), Buffer.from('a\nb'), 'empty: "a", Enter, "b" is in the buffer')
r.eq(one('empty-enter-wait').drafts[0]?.kind, 'checkpoint', 'empty: Enter is checkpointed')
r.eq(lastBody({ drafts: [...one('empty-a-wait').drafts, ...one('empty-enter-wait').drafts] }), Buffer.from('a\n'), 'empty: the new line has no sample → LF')
r.check(!lastBody(one('empty-grab')).includes('\r'), 'empty: no CR in the buffer')
r.eq(one('empty-undo-1-wait').drafts[0]?.kind, 'checkpoint', 'empty: undo 1 keeps the document dirty (checkpointed)')
r.eq(lastBody(one('empty-undo-1-grab')), Buffer.from('a\n'), 'empty: undo 1 removes "b"')
r.eq(lastBody(one('empty-undo-2-grab')), Buffer.from('a'), 'empty: undo 2 removes the line break')
r.eq(one('empty-undo-3-wait').drafts[0]?.kind, 'discarded', 'empty: undo 3 is back to the saved source — draft discarded')
r.eq(checkpoints(one('empty-undo-3-grab')).length, 0, 'empty: no live checkpoint remains')
r.eq(buf(one('empty-undo-3-grab').file), Buffer.alloc(0), 'empty: the file is untouched')
// 3. Not UTF-8.
r.eq((one('bad-after-type').drafts ?? []).length, 0, 'not UTF-8: typed text never reaches the host (no draft record at all)')
r.eq((one('bad-after-save').drafts ?? []).length, 0, 'not UTF-8: Ctrl+S writes no draft record either')
r.eq(buf(one('bad-after-save').file), bad, 'not UTF-8: the file is untouched')
const wallMs = Math.round(t0() - start) - prepMs
r.finish({
  wallMs,
  prepMs,
  afterEnter: afterEnter.toString('base64'),
  report: path.relative(path.join(HERE, '..', '..', '..'), path.join(HERE, '.results', `${CASE}.av.json`)),
  shots: report.steps.filter((s) => s.shot).map((s) => path.relative(HERE, s.shot)),
})
