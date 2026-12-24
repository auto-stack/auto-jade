// PLAN-045 · V-02 / AC-02 (native AV desktop) — the window manager's real
// close on a window with unsaved changes opens the quit prompt instead of
// ending the process; cancel keeps the window and the buffer; save-and-quit
// writes exactly the current revision and only then the window goes away.
//
//   DISPLAY=:99 node tests/default-editor/045/v02-av.test.mjs
import fs from 'node:fs'
import path from 'node:path'
import { recorder, t0, HERE } from './lib/recorder.mjs'
import { ensureAv, avDown } from './lib/av-session.mjs'
import { drive, buf, checkpoints, metaOf } from './lib/av-case.mjs'

const r = recorder('045-v02-av')
const start = t0()
const original = Buffer.from('save-and-quit\n')
const edited = Buffer.from('Xsave-and-quit\n')
const rel = 'wiki/q.ad'
const baseSession = await ensureAv('v02-av', [{ name: 'q.ad', bytes: original }])
const file = path.join(baseSession.ws, rel)
// Regions of the 1100x750 window: the quit prompt's dialog area and the tab title.
const DIALOG = { x: 358, y: 270, w: 384, h: 210 }
const steps = [
  { op: 'open', row: 0, path: rel, name: 'open' },
  { op: 'goto', line: 0, col: 0, path: rel },
  { op: 'type', text: 'X', path: rel, name: 'type-X' },
  { op: 'wait', path: rel, name: 'checkpoint' },
  { op: 'markui', ...DIALOG, name: 'mark-before-close' },
  { op: 'wmclose', name: 'wm-close-1' },
  { op: 'waitui', ...DIALOG, name: 'prompt-shown' },
  { op: 'shot', name: '045-v02-av-wmclose-prompt' },
  { op: 'file', path: rel, name: 'at-prompt' },
  { op: 'click', x: 578, y: 393, settle: 0.4, path: rel, name: 'cancel' },
  { op: 'waitsame', ...DIALOG, name: 'prompt-dismissed' },
  { op: 'shot', name: '045-v02-av-after-cancel' },
  { op: 'file', path: rel, name: 'after-cancel' },
  { op: 'grab', path: rel, name: 'after-cancel-grab' },
  { op: 'wmclose', name: 'wm-close-2' },
  { op: 'waitui', ...DIALOG, name: 'prompt-shown-again' },
  { op: 'click', x: 666, y: 393, settle: 0.3, path: rel, name: 'save-and-quit' },
  { op: 'waitbytes', path: rel, b64: edited.toString('base64'), timeout: 8.0, name: 'saved' },
  { op: 'waitsign', timeout: 8.0, name: 'window-gone' },
]
// The window is booted per attempt (preparation). If the first keystrokes
// land before the document is open the case has not started: boot again.
let report
let session = baseSession
let prepMs = session.prepMs
let cold = true
for (let attempt = 1; attempt <= 2 && cold; attempt++) {
  try {
    report = await drive(session, steps, '045-v02-av')
  } catch (e) {
    report = { steps: [] }
  } finally {
    await avDown()
  }
  const first = report.steps.find((s) => s.name === 'checkpoint')
  cold = !(first?.drafts?.length > 0)
  if (cold && attempt < 2) {
    session = await ensureAv('v02-av', [{ name: 'q.ad', bytes: original }])
    prepMs += session.prepMs
  }
}
const byName = (n) => report.steps.find((s) => s.name === n)
r.eq(report.steps.length, steps.length, 'driver: every step ran')
r.eq(byName('open')?.opened, true, 'open: document opened')
r.eq(buf(byName('checkpoint')?.drafts?.[0]?.body), edited, 'edit: typed X reached the host as a live checkpoint')
r.eq(byName('prompt-shown')?.changed, true, 'wm close: the window answered with the prompt')
r.eq(buf(byName('at-prompt')?.file), original, 'wm close: nothing written while the prompt is up')
r.eq(byName('prompt-dismissed')?.restored, true, 'cancel: prompt dismissed, window kept')
r.eq(buf(byName('after-cancel')?.file), original, 'cancel: file untouched')
const kept = checkpoints(byName('after-cancel-grab') ?? { drafts: [] })
r.check(kept.length >= 1 && buf(kept.at(-1).body).equals(edited), 'cancel: buffer still dirty and protected')
r.eq(metaOf(kept.at(-1) ?? { meta: '' }).event, 'checkpoint', 'cancel: draft not settled')
r.eq(byName('prompt-shown-again')?.changed, true, 'second close: prompt offered again')
r.eq(byName('saved')?.matched, true, 'save-and-quit: the current revision reached the disk')
r.eq(fs.readFileSync(file), edited, 'save-and-quit: exact bytes on disk')
r.eq(byName('window-gone')?.gone, true, 'save-and-quit: the window closed only after the write')
const live = fs.existsSync(path.join(session.ws, '.auto-jade', 'drafts'))
  ? fs.readdirSync(path.join(session.ws, '.auto-jade', 'drafts', 'v1'), { recursive: true }).filter((f) => /^c\d{5}\./.test(String(f)))
  : []
r.eq(live.length, 0, 'settle: every checkpoint record removed after the confirmed save')
const wallMs = Math.round(t0() - start) - (cold ? prepMs : baseSession.prepMs)
r.finish({ prepMs: session.prepMs, wallMs, shots: report.steps.filter((s) => s.shot).map((s) => s.shot) })
