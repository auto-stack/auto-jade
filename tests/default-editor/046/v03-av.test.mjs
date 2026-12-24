// PLAN-046 · V-02 / AC-02 (native AV window, XTest on the virtual display) —
// the read-only preview of an AutoDown document routes wiki-link clicks to
// the app: a unique target opens, an ambiguous one offers its candidates
// (cancel writes nothing, a pick opens exactly that document). Booting the
// window is preparation; the case only clicks.
import fs from 'node:fs'
import path from 'node:path'
import { recorder, HERE } from './lib/recorder.mjs'
import { ensureAv, avDown } from './lib/av-session.mjs'
import { row, click, pause, preview, recents, shot, mark, changed, DIALOG, SETTLE, drive } from './lib/av-links.mjs'

const CASE = '046-v03-av'
const r = recorder(CASE)
const files = [
  { rel: 'A.ad', bytes: Buffer.from('# A ad\n') },
  { rel: 'A.md', bytes: Buffer.from('# A md\n') },
  { rel: 'C.ad', bytes: Buffer.from('# C\n\n见 [[D]] 与 [[A]] 还有尾\n') },
  { rel: 'D.ad', bytes: Buffer.from('# D\n') },
]
const session = await ensureAv('v03', files)
try {
  const ws = session.ws
  const names = () => fs.readdirSync(ws).filter((f) => !f.startsWith('.')).sort().join('|')
  const diskBefore = names()
  const out = drive(session, CASE, [
    recents('before'),
    row(2),
    pause(0.6),
    ...preview(),
    shot(CASE, 'preview'),
    click('D', 249, 164),
    pause(0.6),
    recents('after-D'),
    row(2),
    pause(0.5),
    ...preview(),
    mark(DIALOG),
    click('A', 282, 164),
    changed('chooser-open', DIALOG),
    SETTLE,
    shot(CASE, 'chooser'),
    recents('after-amb-open'),
    mark(DIALOG),
    click('chooser-cancel', 686, 443),
    changed('chooser-closed', DIALOG),
    pause(0.6),
    recents('after-cancel'),
    mark(DIALOG),
    click('A-again', 282, 164),
    changed('chooser-reopen', DIALOG),
    SETTLE,
    click('pick-A.md', 410, 392),
    pause(0.6),
    recents('after-pick'),
    shot(CASE, 'final'),
  ])
  const lines = (t) => (t === null ? [] : t.split('\n').filter(Boolean))
  for (const f of files) r.eq(fs.readFileSync(path.join(ws, f.rel)).toString(), f.bytes.toString(), `disk: ${f.rel} unchanged`)
  r.eq(names(), diskBefore, 'disk: nothing was created')
  r.eq(out.text('before'), null, 'boot: nothing has been opened')
  r.check(fs.existsSync(out.shot('preview')), 'evidence: screenshot of the preview with link styling')
  r.eq(lines(out.text('after-D')).join('|'), 'D.ad|C.ad', 'unique: clicking [[D]] opens D.ad')
  r.eq(out.step('chooser-open').changed, true, 'ambiguous: clicking [[A]] opens the chooser')
  r.check(fs.existsSync(out.shot('chooser')), 'evidence: screenshot of the chooser listing A.ad and A.md')
  r.eq(lines(out.text('after-amb-open')).join('|'), 'C.ad|D.ad', 'ambiguous: no document was picked on its own')
  r.eq(out.step('chooser-closed').changed, true, 'ambiguous: cancel closes the chooser')
  r.eq(lines(out.text('after-cancel')).join('|'), 'C.ad|D.ad', 'ambiguous: cancel navigates nowhere')
  r.eq(out.step('chooser-reopen').changed, true, 'pick: the chooser opens again')
  r.eq(lines(out.text('after-pick')).join('|'), 'A.md|C.ad|D.ad', 'pick: choosing A.md opens exactly A.md')
  r.finish({ wallMs: out.wallMs, prepMs: session.prepMs })
} finally {
  await avDown()
}
