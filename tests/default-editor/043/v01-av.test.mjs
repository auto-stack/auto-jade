// PLAN-043 · V-01 / AC-01 (native desktop) — real keys into the AV window.
//
//   node tests/default-editor/043/v01-av.test.mjs <batch 0..N-1>
//
// Real path: the AV AutoJade window (iced CodeEditor → oninput → the generated
// EditorStore), driven only by XTest keys. Every 042 sample is opened from the
// file tree, X is typed before the first heading (an empty document: typed
// directly), then undone. Evidence is what the host itself wrote: its draft
// checkpoints (whole buffer + saved source, byte-exact) and the document file.
// No whole-text edit is dispatched by hand anywhere in this case.
import fs from 'node:fs'
import path from 'node:path'
import { recorder, t0, HERE } from './lib/recorder.mjs'
import { insertXFixtures, withX, lineCol, FIXTURE_FILE, v01AvBatches } from './lib/expect.mjs'
import { ensureAv, avDown } from './lib/av-session.mjs'
import { drive, typeUndoSteps, lastBody, lastOrig, buf, firstDiff, metaOf } from './lib/av-case.mjs'

const batches = v01AvBatches()
const batch = Number(process.argv[2])
if (!Number.isInteger(batch) || batch < 0 || batch >= batches.length) {
  console.error(`usage: v01-av.test.mjs <batch 0..${batches.length - 1}>`)
  process.exit(2)
}
const CASE = `043-v01-av-${batch + 1}`
const r = recorder(CASE)
const start = t0()
const all = insertXFixtures()
const pages = all.filter((f) => batches[batch].includes(f.id))

// One isolated workspace, one flat sorted tree: every sample under an .ad name
// (the tree opens .ad only — .md rows are PLAN-046), bytes copied as they are.
const files = pages.map((f, i) => ({
  name: `${String(all.indexOf(f)).padStart(2, '0')}.ad`, // short: a long tree label wraps to two rows
  bytes: f.bytes,
}))
const session = await ensureAv(CASE, files)
const prepMs = session.prepMs
const runAv = async () => drive(session, steps, CASE)

// Each sample is loaded from the 042 fixture file again, so the comparison is
// against the pinned input, not against the copy in the workspace.
const steps = []
const plan = pages.map((f, i) => {
  const lc = lineCol(f.bytes, f.start)
  return { ...f, ...lc, row: i, path: `wiki/${files[i].name}`, file: FIXTURE_FILE(f) }
})
for (let i = 0; i < plan.length; i++) {
  const p = plan[i]
  steps.push(...typeUndoSteps(p.row, p, p.path))
  if (i === plan.length - 1) {
    // leave the last typed X on screen for one screenshot, then undo it
    steps.splice(steps.length - 3, 0, { op: 'shot', name: `${CASE}-typed`, path: p.path })
  }
}
let report
try {
  report = await runAv()
} finally {
  await avDown()
}

const byOp = (op, p) => report.steps.filter((s) => s.op === op && s.path === p.path)

r.eq(report.steps.length, steps.length, 'driver: every step ran')
const measures = []
for (const p of plan) {
  const label = p.name
  const original = buf(fs.readFileSync(p.file))
  r.eq(original, p.bytes, `${label}: fixture file is the pinned input`)
  const [typed, undone] = byOp('grab', p)
  r.eq(report.steps.find((s) => s.op === 'open' && s.path === p.path)?.opened, true, `${label}: the document finished opening`)
  const waits = byOp('wait', p)
  r.eq(buf(report.steps.find((s) => s.op === 'open' && s.path === p.path).file), original, `${label}: opening does not touch the file`)
  r.eq(waits[0].drafts.length, 1, `${label}: the typed key reached the host (a checkpoint was written)`)
  r.eq(lastOrig(typed), original, `${label}: the host keeps the saved source as loaded`)
  r.eq(lastBody(typed).length, original.length + 1, `${label}: the buffer grew by exactly one byte`)
  r.eq(lastBody(typed), withX(p), `${label}: buffer = source with X before the first heading`)
  r.check(lastBody(typed).length > 0 && firstDiff(lastBody(typed), lastOrig(typed)) >= 0, `${label}: dirty (buffer differs from the saved source)`)
  // Undo: the host compares the buffer with the saved source again and, finding
  // it equal, discards the draft it had checkpointed.
  const settled = waits[1].drafts
  r.eq(waits[0].drafts[0]?.kind, 'checkpoint', `${label}: the typed key produced one checkpoint`)
  r.eq(waits[1].drafts.length, 1, `${label}: undo produced exactly one more draft record`)
  r.eq(settled[0]?.kind, 'discarded', `${label}: after undo the host discarded the draft (clean again)`)
  r.eq(settled[0] ? Number(metaOf(settled[0]).seq) : -1, typed.drafts.at(-1)?.seq, `${label}: the settled record is the typed draft`)
  r.eq(undone.drafts.at(-1)?.kind, 'discarded', `${label}: no live checkpoint remains after undo`)
  r.eq(buf(undone.file), original, `${label}: the document file is untouched`)
  measures.push({
    sample: p.name,
    kind: p.kind,
    typedAt: firstDiff(lastBody(typed), lastOrig(typed)),
    expectedAt: p.start,
    line: p.line,
    col: p.col,
    bytes: original.length,
  })
}
r.eq(measures.filter((m) => m.typedAt !== m.expectedAt).length, 0, 'every X landed at the first heading (diff position)')
const wallMs = Math.round(t0() - start) - prepMs
r.finish({
  batch,
  samples: measures,
  prepMs,
  wallMs,
  report: path.relative(path.join(HERE, '..', '..', '..'), path.join(HERE, '.results', `${CASE}.av.json`)),
  shots: report.steps.filter((s) => s.shot).map((s) => path.relative(HERE, s.shot)),
  limits: 'samples are opened under .ad names on an isolated copy (the file tree opens .ad only)',
})
