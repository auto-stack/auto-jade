// PLAN-044 · V-01 / AC-01 (native AV desktop) — real XTest keys and clicks.
// Three 042 fixtures are edited at the first heading and saved once through
// each entry: File menu, toolbar Save button, Ctrl+S.  Evidence is the file
// bytes on disk plus mtime/inode before/after a second unchanged save.
import fs from 'node:fs'
import { recorder, t0, HERE } from './lib/recorder.mjs'
import { insertXFixtures, withX, lineCol } from './lib/expect.mjs'
import { ensureAv, avDown } from './lib/av-session.mjs'
import { drive } from './lib/av-case.mjs'

const r = recorder('044-v01-av')
const start = t0()
const fx = insertXFixtures().filter((f) => f.bytes.length > 0 && !f.name.startsWith('README')).slice(0, 3)
if (fx.length !== 3) {
  console.error('[044] preparation missing: need 3 non-empty 042 fixtures')
  process.exit(3)
}
const entries = ['menu', 'toolbar', 'shortcut']
const files = fx.map((f, i) => ({ name: `0${i}.ad`, bytes: f.bytes }))
const session = await ensureAv('v01-av', files)
const prepMs = session.prepMs
const steps = []
const info = []
for (let i = 0; i < 3; i++) {
  const f = fx[i]
  const entry = entries[i]
  const rel = `wiki/0${i}.ad`
  const expected = withX(f)
  const lc = lineCol(f.bytes, f.start)
  steps.push(
    { op: 'open', row: i, path: rel, settle: 0.15, name: `${entry}-open` },
    { op: 'goto', line: lc.line, col: lc.col, path: rel },
    { op: 'type', text: 'X', path: rel, name: `${entry}-type` },
    { op: 'wait', path: rel, name: `${entry}-wait` },
  )
  const saveSteps = (tag) => {
    if (entry === 'menu') {
      return [
        { op: 'click', x: 20, y: 16, settle: 0.1, name: `${tag}-menu-open` },
        { op: 'click', x: 60, y: 133, settle: 0.15, path: rel, name: `${tag}-save` },
      ]
    }
    if (entry === 'toolbar') {
      return [{ op: 'click', x: 968, y: 16, settle: 0.2, path: rel, name: `${tag}-save` }]
    }
    return [{ op: 'key', keys: ['s+ctrl'], path: rel, name: `${tag}-save` }]
  }
  steps.push(...saveSteps(`${entry}-save1`))
  steps.push(
    { op: 'waitbytes', path: rel, b64: expected.toString('base64'), timeout: 6.0, name: `${entry}-saved` },
    { op: 'file', path: rel, name: `${entry}-stat1` },
  )
  steps.push(...saveSteps(`${entry}-save2`))
  steps.push(
    { op: 'pause', seconds: 0.15, path: rel, name: `${entry}-noop-pause` },
    { op: 'file', path: rel, name: `${entry}-stat2` },
  )
  info.push({ entry, rel, expected })
}
let report
try {
  report = await drive(session, steps, '044-v01-av')
} finally {
  await avDown()
}
const byName = (n) => report.steps.find((s) => s.name === n)
r.eq(report.steps.length, steps.length, 'driver: every step ran')
for (const { entry, rel, expected } of info) {
  const opened = byName(`${entry}-open`)
  r.eq(opened?.opened, true, `${entry}: document opened from tree`)
  const typed = byName(`${entry}-wait`)
  r.eq(typed?.drafts?.[0]?.kind, 'checkpoint', `${entry}: typed X reached the host`)
  const saved = byName(`${entry}-saved`)
  r.eq(saved?.matched, true, `${entry}: disk carries the expected one-byte edit`)
  r.eq(fs.readFileSync(`${session.ws}/${rel}`), expected, `${entry}: exact expected bytes on disk`)
  const s1 = byName(`${entry}-stat1`)
  const s2 = byName(`${entry}-stat2`)
  r.eq(Buffer.from(s1?.file ?? '', 'base64'), expected, `${entry}: first save verified bytes`)
  r.eq(Buffer.from(s2?.file ?? '', 'base64'), expected, `${entry}: second save kept bytes`)
  r.eq(s2?.mtime_ns, s1?.mtime_ns, `${entry}: unchanged save kept mtime (zero-write)`)
  r.eq(s2?.ino, s1?.ino, `${entry}: unchanged save kept identity (zero-write)`)
}
const wallMs = Math.round(t0() - start) - prepMs
r.finish({ prepMs, wallMs, shots: report.steps.filter((s) => s.shot).map((s) => s.shot) })
