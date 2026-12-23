// PLAN-043 · V-03 / AC-03 (native desktop) — real keys into the AV window.
//
//   node tests/default-editor/043/v03-av.test.mjs
//
// Real path: the AV AutoJade window, XTest keys only. Edit A, enter its
// read-only preview, try Save from the preview, switch to B, come back to A,
// undo, edit again and toggle the preview both ways. Evidence is the host's
// own draft records and the document files; the delayed render and the
// injected failure are covered by v03-store (they cannot be timed from a
// keyboard).
import fs from 'node:fs'
import path from 'node:path'
import { recorder, t0, HERE } from './lib/recorder.mjs'
import { ensureAv, avDown } from './lib/av-session.mjs'
import { drive, lastBody, lastOrig, checkpoints, buf, named, metaOf } from './lib/av-case.mjs'

const CASE = '043-v03-av'
const r = recorder(CASE)
const start = t0()
const A0 = Buffer.from('\uFEFF---\r\ntitle: A\r\n---\r\n# A 标题\r\n正文\r\n')
const B0 = Buffer.from('# B 标题\n正文\n')
const files = [
  { name: 'a.ad', bytes: A0 },
  { name: 'b.ad', bytes: B0 },
]
const [A, B] = files.map((f) => `wiki/${f.name}`)
const session = await ensureAv(CASE, files)
const prepMs = session.prepMs

const steps = [
  // Edit A.
  { op: 'open', row: 0, path: A, name: 'a-open' },
  { op: 'goto', line: 0, col: 0, path: A },
  { op: 'type', text: 'X', path: A, name: 'a-type' },
  { op: 'wait', path: A, name: 'a-typed' },
  { op: 'grab', path: A, name: 'a-typed-grab' },
  // Preview (read-only snapshot), Save attempted from the preview. Entering
  // writes no host record, so wait for the bar to show the "返回源码" button.
  { op: 'markui', x: 405, y: 70, w: 90, h: 24, path: A, name: 'a-mark-preview' },
  { op: 'key', keys: ['e+ctrl'], path: A, name: 'a-preview' },
  { op: 'waitui', x: 405, y: 70, w: 90, h: 24, path: A, name: 'a-preview-shown' },
  { op: 'shot', name: `${CASE}-a-preview` },
  { op: 'type', text: 'Q', path: A, name: 'a-type-in-preview' },
  { op: 'pause', seconds: 0.4, path: A, name: 'a-preview-pause' },
  { op: 'grab', path: A, name: 'a-in-preview' },
  { op: 'key', keys: ['s+ctrl'], path: A, name: 'a-save' },
  { op: 'pause', seconds: 0.6, path: A, name: 'a-save-pause' },
  { op: 'grab', path: A, name: 'a-after-save' },
  // Switch to B while A is in its preview; B is edited to prove its buffer.
  { op: 'open', row: 1, path: B, name: 'b-open' },
  { op: 'pause', seconds: 0.7, path: B, name: 'b-open-pause' },
  { op: 'shot', name: `${CASE}-b-opened` },
  { op: 'grab', path: B, name: 'b-opened-grab' },
  { op: 'goto', line: 0, col: 0, path: B },
  { op: 'type', text: 'Z', path: B, name: 'b-type' },
  { op: 'wait', path: B, name: 'b-typed' },
  { op: 'grab', path: B, name: 'b-typed-grab' },
  { op: 'key', keys: ['z+ctrl'], path: B, name: 'b-undo' },
  { op: 'wait', path: B, name: 'b-undone' },
  { op: 'grab', path: A, name: 'a-while-b' },
  // Back to A: source, history intact.
  { op: 'open', row: 0, path: A, name: 'a-back' },
  { op: 'shot', name: `${CASE}-a-back` },
  { op: 'click', x: 600, y: 101, settle: 0.2, path: A, name: 'a-focus' },
  { op: 'key', keys: ['z+ctrl'], path: A, name: 'a-undo' },
  { op: 'wait', path: A, name: 'a-undone' },
  { op: 'grab', path: A, name: 'a-undone-grab' },
  // Edit again, toggle the preview both ways, then undo: the toggle kept the history.
  { op: 'type', text: 'Y', path: A, name: 'a-type-2' },
  { op: 'wait', path: A, name: 'a-typed-2' },
  { op: 'markui', x: 405, y: 70, w: 90, h: 24, path: A, name: 'a-mark-preview-2' },
  { op: 'key', keys: ['e+ctrl'], path: A, name: 'a-preview-2' },
  { op: 'waitui', x: 405, y: 70, w: 90, h: 24, path: A, name: 'a-preview-2-shown' },
  { op: 'grab', path: A, name: 'a-preview-2-grab' },
  { op: 'markui', x: 405, y: 70, w: 90, h: 24, path: A, name: 'a-mark-source-2' },
  { op: 'key', keys: ['e+ctrl'], path: A, name: 'a-source-2' },
  { op: 'waitui', x: 405, y: 70, w: 90, h: 24, path: A, name: 'a-source-2-shown' },
  { op: 'shot', name: `${CASE}-a-back-to-source` },
  { op: 'grab', path: A, name: 'a-source-2-grab' },
  // A person clicks back into the editor before using it again.
  { op: 'click', x: 600, y: 101, settle: 0.3, path: A, name: 'a-refocus' },
  { op: 'key', keys: ['z+ctrl'], path: A, name: 'a-undo-2' },
  { op: 'wait', path: A, name: 'a-undone-2' },
  { op: 'grab', path: A, name: 'a-undone-2-grab' },
  { op: 'grab', path: B, name: 'b-final' },
]
let report
try {
  report = drive(session, steps, CASE)
  const one = (name) => named(report, name)[0]
  const records = (name) => one(name).drafts ?? []
  const A1 = Buffer.concat([Buffer.from('X'), A0])

  r.eq(report.steps.length, steps.length, 'driver: every step ran')
  r.check(report.steps.filter((s) => s.op === 'open').every((s) => s.opened), 'driver: every document finished opening', JSON.stringify(report.steps.filter((s) => s.op === 'open').map((s) => s.opened)))
  // A edited.
  r.eq(one('a-preview-shown')?.changed, true, 'A: the preview is on (the bar changed) before anything is typed')
  r.eq(one('a-source-2-shown')?.changed, true, 'A: back in source (the bar changed) before the next key')
  r.eq(lastOrig(one('a-typed-grab')), A0, 'A: saved source as loaded')
  r.eq(lastBody(one('a-typed-grab')), A1, 'A: X typed at the start')
  r.eq(records('a-typed')[0]?.kind, 'checkpoint', 'A: one checkpoint for the edit')
  const ck = records('a-typed')[0]
  r.check(ck !== undefined, 'A: the first key reached the host', JSON.stringify(named(report, 'a-typed')))
  // Preview is read-only: typing into it and Save leave the host's records as they were.
  r.eq(records('a-in-preview').map((d) => d.seq + d.kind).join(), [ck.seq + 'checkpoint'].join(), 'A: typing in the preview does not reach the host')
  r.eq(lastBody(one('a-in-preview')), A1, 'A: the buffer keeps the edit while previewing')
  r.eq(records('a-after-save').map((d) => d.seq + d.kind).join(), [ck.seq + 'checkpoint'].join(), 'A: Save from the preview is not a write (same single checkpoint, nothing settled)')
  r.eq(buf(one('a-after-save').file), A0, 'A: the file is untouched by the Save attempt')
  // Switch to B.
  r.eq(records('b-opened-grab').length, 0, 'B: no draft record when opened')
  r.eq(lastBody(one('b-typed-grab')), Buffer.concat([Buffer.from('Z'), B0]), 'B: the buffer holds B\'s bytes exactly — nothing of A')
  r.eq(lastOrig(one('b-typed-grab')), B0, 'B: saved source is B')
  r.eq(records('b-undone')[0]?.kind, 'discarded', 'B: undo back to the saved source')
  r.eq(records('a-while-b').map((d) => d.seq + d.kind).join(), [ck.seq + 'checkpoint'].join(), 'A: its edit is kept while B is active')
  r.eq(lastBody(one('a-while-b')), A1, 'A: bytes intact while B is active')
  // Back to A.
  r.eq(records('a-undone')[0]?.kind, 'discarded', 'A: history intact — undo discards the draft')
  r.eq(Number(metaOf(records('a-undone')[0] ?? { meta: '' }).seq), ck.seq, 'A: the settled record is A\'s edited draft')
  r.eq(checkpoints(one('a-undone-grab')).length, 0, 'A: no live checkpoint after undo')
  // Toggle keeps history.
  r.eq(lastBody({ drafts: records('a-typed-2') }), Buffer.concat([Buffer.from('Y'), A0]), 'A: second edit (after undo) is Y at the start')
  r.eq(records('a-preview-2-grab').map((d) => d.seq + d.kind).join(), records('a-typed-2').map((d) => d.seq + d.kind).join(), 'A: entering the preview writes no draft record')
  r.eq(records('a-source-2-grab').map((d) => d.seq + d.kind).join(), records('a-typed-2').map((d) => d.seq + d.kind).join(), 'A: returning to source writes no draft record')
  r.eq(lastBody(one('a-source-2-grab')), Buffer.concat([Buffer.from('Y'), A0]), 'A: the buffer is the same after the round trip')
  r.eq(records('a-undone-2')[0]?.kind, 'discarded', 'A: undo still works after the preview round trip')
  r.eq(checkpoints(one('a-undone-2-grab')).length, 0, 'A: clean after that undo')
  // Nothing on disk moved.
  r.eq(buf(one('a-undone-2-grab').file), A0, 'A: file untouched')
  r.eq(buf(one('b-final').file), B0, 'B: file untouched')
  r.eq(checkpoints(one('b-final')).length, 0, 'B: clean')
} finally {
  await avDown()
}
const wallMs = Math.round(t0() - start) - prepMs
r.finish({
  wallMs,
  prepMs,
  report: path.relative(path.join(HERE, '..', '..', '..'), path.join(HERE, '.results', `${CASE}.av.json`)),
  shots: report.steps.filter((s) => s.shot).map((s) => path.relative(HERE, s.shot)),
})
