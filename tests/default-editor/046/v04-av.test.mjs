// PLAN-046 · V-03 / AC-03 (native AV window, XTest on the virtual display) —
// from a Markdown document, relative standard links in the read-only preview
// open the right file and report the anchor; a missing relative target is
// reported, not created; an external URL and a literal [[..]] do nothing.
// Booting the window is preparation; the case only clicks.
import fs from 'node:fs'
import path from 'node:path'
import { recorder } from './lib/recorder.mjs'
import { ensureAv, avDown } from './lib/av-session.mjs'
import { row, click, pause, preview, recents, shot, mark, changed, STATUS, drive } from './lib/av-links.mjs'

const CASE = '046-v04-av'
const r = recorder(CASE)
const NOTES = Buffer.from('# 笔记\n\n[相对](./b.md#sec) [缺](missing.md) [外](https://example.com/x) 字面 [[A]] 尾\n')
const files = [
  { rel: 'A.ad', bytes: Buffer.from('# A ad\n') },
  { rel: 'b.md', bytes: Buffer.from('# b\n') },
  { rel: 'notes.md', bytes: NOTES },
]
const session = await ensureAv('v04', files)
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
    mark(STATUS),
    click('relative', 239, 164),
    changed('anchor-note', STATUS),
    pause(0.4),
    recents('after-relative'),
    shot(CASE, 'anchor-note'),
    row(2),
    pause(0.5),
    ...preview(),
    mark(STATUS),
    click('missing', 262, 164),
    changed('missing-note', STATUS),
    recents('after-missing'),
    shot(CASE, 'missing-note'),
    click('external', 283, 164),
    pause(0.5),
    recents('after-external'),
    click('literal', 318, 164),
    pause(0.5),
    recents('after-literal'),
  ])
  const lines = (t) => (t === null ? [] : t.split('\n').filter(Boolean))
  for (const f of files) r.eq(fs.readFileSync(path.join(ws, f.rel)).toString(), f.bytes.toString(), `disk: ${f.rel} unchanged`)
  r.eq(names(), diskBefore, 'disk: nothing was created')
  r.eq(out.text('before'), null, 'boot: nothing has been opened')
  r.check(fs.existsSync(out.shot('preview')), 'evidence: screenshot of the Markdown preview (literal [[A]] is plain text)')
  r.eq(lines(out.text('after-relative')).join('|'), 'b.md|notes.md', 'relative: ./b.md opens b.md')
  r.eq(out.step('anchor-note').changed, true, 'relative: the status bar reports the anchor')
  r.check(fs.existsSync(out.shot('anchor-note')), 'evidence: screenshot of the anchor notice')
  r.eq(out.step('missing-note').changed, true, 'missing: the status bar reports the missing target')
  r.check(fs.existsSync(out.shot('missing-note')), 'evidence: screenshot of the missing-target notice')
  r.eq(lines(out.text('after-missing')).join('|'), 'notes.md|b.md', 'missing: no navigation and no create prompt')
  r.check(!fs.existsSync(path.join(ws, 'missing.md')), 'missing: missing.md was not created')
  r.eq(lines(out.text('after-external')).join('|'), 'notes.md|b.md', 'external: the URL is not routed to the workspace')
  r.eq(lines(out.text('after-literal')).join('|'), 'notes.md|b.md', 'literal: [[A]] in a Markdown document is not a link')
  r.finish({ wallMs: out.wallMs, prepMs: session.prepMs })
} finally {
  await avDown()
}
