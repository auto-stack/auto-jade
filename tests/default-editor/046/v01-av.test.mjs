// PLAN-046 · V-01 / AC-01 (native AV window, XTest on the virtual display) —
// the real file tree of the native track opens `.md` and `.ad` rows by their
// exact path (the host records each opened document in .auto-jade/recents.txt),
// a directory named `dir.ad` expands instead of opening, and non-document rows
// open nothing. Booting the window is preparation; the case only clicks.
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { recorder, t0, HERE } from './lib/recorder.mjs'
import { ensureAv, avDown } from './lib/av-session.mjs'

const CASE = '046-v01-av'
const r = recorder(CASE)
const RECENTS = '.auto-jade/recents.txt'
// Root rows in walk order (directories first, then name order), 32 px pitch
// from y=130 in the 1100x750 layout; once dir.ad is expanded its child takes
// y=163 and every later row moves down one pitch.
const files = [
  { rel: 'A.ad', bytes: Buffer.from('# A ad\n') },
  { rel: 'A.md', bytes: Buffer.from('# A md\n') },
  { rel: 'B.AD', bytes: Buffer.from('# B\n') },
  { rel: 'dir.ad/inner.md', bytes: Buffer.from('# inner\n') },
  { rel: 'notes.txt', bytes: Buffer.from('not a document\n') },
  { rel: 'x.ad.bak', bytes: Buffer.from('stale backup\n') },
]
const session = await ensureAv('v01', files)
try {
  const shot = (name) => ({ op: 'shot', name: `${CASE}-${name}` })
  const snap = (name) => ({ op: 'file', path: RECENTS, name })
  const steps = [
    shot('initial'),
    snap('before'),
    { op: 'click', x: 100, y: 195, name: 'A.md' },
    { op: 'pause', seconds: 0.6 },
    snap('after-A.md'),
    shot('A.md-open'),
    { op: 'click', x: 100, y: 163, name: 'A.ad' },
    { op: 'pause', seconds: 0.6 },
    snap('after-A.ad'),
    { op: 'click', x: 100, y: 259, name: 'notes.txt' },
    { op: 'pause', seconds: 0.5 },
    snap('after-notes.txt'),
    { op: 'click', x: 100, y: 291, name: 'x.ad.bak' },
    { op: 'pause', seconds: 0.5 },
    snap('after-x.ad.bak'),
    { op: 'click', x: 100, y: 130, name: 'dir.ad' },
    { op: 'pause', seconds: 0.8 },
    snap('after-dir.ad'),
    shot('dir-expanded'),
    { op: 'click', x: 140, y: 163, name: 'inner.md' },
    { op: 'pause', seconds: 0.8 },
    snap('after-inner.md'),
    { op: 'click', x: 100, y: 259, name: 'B.AD' },
    { op: 'pause', seconds: 0.6 },
    snap('after-B.AD'),
    shot('final'),
  ]
  const stepsFile = path.join(HERE, '.results', `${CASE}.steps.json`)
  const reportFile = path.join(HERE, '.results', `${CASE}.av.json`)
  fs.mkdirSync(path.join(HERE, '.results'), { recursive: true })
  fs.writeFileSync(stepsFile, JSON.stringify(steps))
  const body = t0()
  const run = spawnSync(
    'python3',
    [path.join(HERE, 'tools', 'av_drive.py'), '--workspace', session.ws, '--skip-expand', '--steps', stepsFile, '--report', reportFile, '--shots', path.join(HERE, '.results', 'shots')],
    { encoding: 'utf8', env: process.env, timeout: 60000 },
  )
  const wallMs = Math.round(performance.now() - body)
  if (run.status !== 0) {
    console.error(`[046] av_drive exited ${run.status}:\n${(run.stdout ?? '') + (run.stderr ?? '')}`.slice(-2000))
    process.exitCode = 1
  } else {
    const report = JSON.parse(fs.readFileSync(reportFile, 'utf8'))
    const recents = (name) => {
      const step = report.steps.find((s) => s.name === name)
      if (!step) throw new Error(`step ${name} missing from the AV report`)
      return step.file === null || step.file === undefined ? null : Buffer.from(step.file, 'base64').toString('utf8')
    }
    const lines = (text) => (text === null ? [] : text.split('\n').filter(Boolean))
    for (const f of files) r.eq(fs.readFileSync(path.join(session.ws, f.rel)).toString(), f.bytes.toString(), `disk: ${f.rel} unchanged`)
    r.eq(recents('before'), null, 'boot: nothing has been opened')
    r.eq(lines(recents('after-A.md')).join('|'), 'A.md', 'tree: the A.md row opens A.md')
    r.eq(lines(recents('after-A.ad')).join('|'), 'A.ad|A.md', 'tree: the A.ad row opens A.ad as its own document')
    r.eq(lines(recents('after-notes.txt')).join('|'), 'A.ad|A.md', 'tree: notes.txt does not open')
    r.eq(lines(recents('after-x.ad.bak')).join('|'), 'A.ad|A.md', 'tree: x.ad.bak does not open')
    r.eq(lines(recents('after-dir.ad')).join('|'), 'A.ad|A.md', 'tree: dir.ad is not opened as a document')
    r.eq(lines(recents('after-inner.md')).join('|'), 'dir.ad/inner.md|A.ad|A.md', 'tree: dir.ad expanded and its inner.md opens by full path')
    r.eq(lines(recents('after-B.AD')).join('|'), 'B.AD|dir.ad/inner.md|A.ad|A.md', 'tree: B.AD opens with its original spelling')
    r.check(fs.existsSync(path.join(HERE, '.results', 'shots', `${CASE}-dir-expanded.png`)), 'evidence: screenshot of the expanded dir.ad')
  }
  r.finish({ wallMs, prepMs: session.prepMs })
} finally {
  await avDown()
}
