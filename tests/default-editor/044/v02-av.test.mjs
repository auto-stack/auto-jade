// PLAN-044 · V-02 / AC-02 (native AV desktop) — real XTest input in the AV
// window.  External same-length write (mtime kept) triggers the conflict
// dialog with local/disk comparison; cancel keeps both; Save As copy uses the
// exclusive default copy path; reload asks for confirmation and then loads the
// confirmed external bytes (verified through a fresh draft checkpoint).
import fs from 'node:fs'
import path from 'node:path'
import { recorder, t0 } from './lib/recorder.mjs'
import { insertXFixtures, withX, lineCol } from './lib/expect.mjs'
import { ensureAv, avDown } from './lib/av-session.mjs'
import { drive, lastBody, buf, named } from './lib/av-case.mjs'

const r = recorder('044-v02-av')
const start = t0()
const fx = insertXFixtures()
const f = fx.find((x) => x.bytes.length >= 9 && x.bytes.length <= 40 && x.bytes[0] < 0x80)
if (!f) {
  console.error('[044] preparation missing: no suitable ASCII 042 fixture')
  process.exit(3)
}
const original = f.bytes
const local = withX(f)
const external = Buffer.from(original)
external[0] = external[0] === 0x61 ? 0x5a : 0x61
const external2 = Buffer.from(external)
external2[external2.length - 1] = external2[external2.length - 1] === 0x0a ? 0x21 : 0x0a
const session = await ensureAv('v02-av', [{ name: 'a.ad', bytes: original }])
const prepMs = session.prepMs
const copyRel = 'wiki/a.ad.copy'
const menuSave = [
  { op: 'click', x: 20, y: 16, settle: 0.15 },
  { op: 'click', x: 60, y: 133, settle: 0.2 },
]
const lc = lineCol(original, f.start)
const DIALOG = { x: 430, y: 465, w: 280, h: 50 }
const steps = [
  { op: 'open', row: 0, path: 'wiki/a.ad', settle: 0.2 },
  { op: 'goto', line: lc.line, col: lc.col, path: 'wiki/a.ad' },
  { op: 'type', text: 'X', path: 'wiki/a.ad' },
  { op: 'wait', path: 'wiki/a.ad' },
  { op: 'grab', path: 'wiki/a.ad', name: 'local-grab' },
  { op: 'externalwrite', path: 'wiki/a.ad', b64: external.toString('base64'), keepstat: true },
  { op: 'markui', ...DIALOG },
  ...menuSave,
  { op: 'waitui', ...DIALOG, timeout: 2.0 },
  { op: 'shot', name: '044-v02-av-conflict' },
  { op: 'file', path: 'wiki/a.ad', name: 'after-conflict' },
  { op: 'markui', ...DIALOG },
  { op: 'click', x: 469, y: 488, settle: 0.15 },
  { op: 'waitui', ...DIALOG, timeout: 2.0 },
  { op: 'file', path: 'wiki/a.ad', name: 'after-cancel' },
  { op: 'markui', ...DIALOG },
  ...menuSave,
  { op: 'waitui', ...DIALOG, timeout: 2.0 },
  { op: 'shot', name: '044-v02-av-conflict2' },
  { op: 'click', x: 665, y: 488, settle: 0.15 },
  { op: 'waitbytes', path: copyRel, b64: local.toString('base64'), timeout: 3.0, name: 'copy-saved' },
  { op: 'file', path: copyRel, name: 'copy-stat' },
  { op: 'file', path: 'wiki/a.ad', name: 'after-copy' },
  { op: 'click', x: 70, y: 163, settle: 0.3, name: 'reopen-row' },
  { op: 'goto', line: 0, col: 0, path: 'wiki/a.ad' },
  { op: 'type', text: 'X', path: 'wiki/a.ad' },
  { op: 'wait', path: 'wiki/a.ad', name: 'second-edit-wait' },
  { op: 'externalwrite', path: 'wiki/a.ad', b64: external2.toString('base64') },
  { op: 'markui', ...DIALOG },
  ...menuSave,
  { op: 'waitui', ...DIALOG, timeout: 2.0 },
  { op: 'markui', ...DIALOG },
  { op: 'click', x: 552, y: 488, settle: 0.15 },
  { op: 'waitui', ...DIALOG, timeout: 2.0 },
  { op: 'shot', name: '044-v02-av-reload-confirm' },
  { op: 'markui', ...DIALOG },
  { op: 'click', x: 651, y: 405, settle: 0.15 },
  { op: 'waitui', ...DIALOG, timeout: 2.0 },
  { op: 'goto', line: 0, col: 0, path: 'wiki/a.ad' },
  { op: 'type', text: 'X', path: 'wiki/a.ad' },
  { op: 'wait', path: 'wiki/a.ad', name: 'after-reload-wait' },
  { op: 'grab', path: 'wiki/a.ad', name: 'after-reload-grab' },
  { op: 'file', path: 'wiki/a.ad', name: 'after-reload-file' },
]
let report
try {
  report = await drive(session, steps, '044-v02-av')
} finally {
  await avDown()
}
const one = (name) => named(report, name)[0]
const hasShot = (name) => report.steps.some((s) => s.shot && s.shot.endsWith(`${name}.png`))
r.eq(report.steps.length, steps.length, 'driver: every step ran')
r.eq(lastBody(one('local-grab')), local, 'local buffer = source with typed X')
r.eq(buf(one('after-conflict').file), external, 'conflict: external bytes not overwritten')
r.check(hasShot('044-v02-av-conflict'), 'conflict: dialog screenshot recorded')
r.eq(buf(one('after-cancel').file), external, 'cancel: disk stays external')
r.eq(one('copy-saved')?.matched, true, 'copy: exclusive create wrote local bytes')
r.eq(buf(one('copy-stat').file), local, 'copy: new file carries local buffer')
r.eq(buf(one('after-copy').file), external, 'copy: original external file remains')
r.eq(one('second-edit-wait')?.drafts?.[0]?.kind, 'checkpoint', 'reopen original: typed edit checkpointed')
r.check(hasShot('044-v02-av-reload-confirm'), 'reload: confirmation screenshot recorded')
r.eq(lastBody(one('after-reload-grab')), Buffer.concat([Buffer.from('X'), external2]), 'reload: confirmed external source replaced the buffer')
r.eq(buf(one('after-reload-file').file), external2, 'reload: disk external bytes unchanged')
const wallMs = Math.round(t0() - start) - prepMs
r.finish({ prepMs, wallMs, shots: report.steps.filter((s) => s.shot).map((s) => s.shot) })
