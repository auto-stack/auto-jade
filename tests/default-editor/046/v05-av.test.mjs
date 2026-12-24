// PLAN-046 · V-02 / AC-02 (native AV window, XTest on the virtual display) —
// a missing wiki-link target asks before creating (cancel writes nothing);
// an escaped and an inline-code [[..]] are literal text, not links. Booting
// the window is preparation; the case only clicks.
import fs from 'node:fs'
import path from 'node:path'
import { recorder } from './lib/recorder.mjs'
import { ensureAv, avDown } from './lib/av-session.mjs'
import { row, click, pause, preview, recents, shot, mark, changed, CONFIRM, SETTLE, drive } from './lib/av-links.mjs'

const CASE = '046-v05-av'
const r = recorder(CASE)
const files = [
  { rel: 'C.ad', bytes: Buffer.from('# C\n\n[[Nope]] 与 \\[\\[D\\]\\] 和 `[[D]]`\n') },
  { rel: 'D.ad', bytes: Buffer.from('# D\n') },
]
const session = await ensureAv('v05', files)
try {
  const ws = session.ws
  const names = () => fs.readdirSync(ws).filter((f) => !f.startsWith('.')).sort().join('|')
  const diskBefore = names()
  const out = drive(session, CASE, [
    recents('before'),
    row(0),
    pause(0.6),
    ...preview(),
    shot(CASE, 'preview'),
    mark(CONFIRM),
    click('Nope', 240, 164),
    changed('confirm-open', CONFIRM),
    SETTLE,
    shot(CASE, 'confirm'),
    recents('after-open'),
    mark(CONFIRM),
    click('confirm-cancel', 619, 424),
    changed('confirm-closed', CONFIRM),
    pause(0.6),
    recents('after-cancel'),
    click('escaped', 312, 164),
    pause(0.5),
    recents('after-escaped'),
    click('code', 366, 164),
    pause(0.5),
    recents('after-code'),
  ])
  const lines = (t) => (t === null ? [] : t.split('\n').filter(Boolean))
  for (const f of files) r.eq(fs.readFileSync(path.join(ws, f.rel)).toString(), f.bytes.toString(), `disk: ${f.rel} unchanged`)
  r.eq(names(), diskBefore, 'disk: cancel writes nothing (no page was created)')
  r.eq(out.text('before'), null, 'boot: nothing has been opened')
  r.check(fs.existsSync(out.shot('preview')), 'evidence: screenshot of the preview (escaped and code [[D]] are plain text)')
  r.eq(out.step('confirm-open').changed, true, 'missing: clicking [[Nope]] asks before creating')
  r.check(fs.existsSync(out.shot('confirm')), 'evidence: screenshot of the create confirmation')
  r.eq(lines(out.text('after-open')).join('|'), 'C.ad', 'missing: asking navigates nowhere')
  r.eq(out.step('confirm-closed').changed, true, 'missing: cancel closes the confirmation')
  r.eq(lines(out.text('after-cancel')).join('|'), 'C.ad', 'missing: cancel navigates nowhere')
  r.check(!fs.readdirSync(ws).some((f) => f.startsWith('Nope')), 'missing: no Nope page exists')
  r.eq(lines(out.text('after-escaped')).join('|'), 'C.ad', 'literal: the escaped form does not open D.ad')
  r.eq(lines(out.text('after-code')).join('|'), 'C.ad', 'literal: inline code does not open D.ad')
  r.finish({ wallMs: out.wallMs, prepMs: session.prepMs })
} finally {
  await avDown()
}
