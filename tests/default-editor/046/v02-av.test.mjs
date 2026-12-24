// PLAN-046 · V-01 / AC-01 (native AV window, XTest on the virtual display) —
// the New dialog of the native track creates a document only in the explicitly
// chosen format (no implicit twin of the other format) and opens an existing
// same-name document instead of recreating it. Booting the window is
// preparation; the case only clicks and types.
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { recorder, t0, HERE } from './lib/recorder.mjs'
import { ensureAv, avDown } from './lib/av-session.mjs'

const CASE = '046-v02-av'
const r = recorder(CASE)
const RECENTS = '.auto-jade/recents.txt'
const files = [
  { rel: 'A.ad', bytes: Buffer.from('# A ad\n') },
  { rel: 'A.md', bytes: Buffer.from('# A md\n') },
]
const session = await ensureAv('v02', files)
try {
  const shot = (name) => ({ op: 'shot', name: `${CASE}-${name}` })
  const snap = (name) => ({ op: 'file', path: RECENTS, name })
  // after 创建 the file appears asynchronously: wait for it
  const created = (rel) => ({ op: 'file', path: rel, name: rel, wait: true })
  // Dialog geometry in the 1100x750 layout: the explorer "+" button, the
  // name input, the two format buttons and the "创建" button.
  const dialog = (name) => [
    { op: 'click', x: 141, y: 53, name: `plus-${name}` },
    { op: 'pause', seconds: 0.35 },
    { op: 'click', x: 550, y: 343, name: `input-${name}` },
  ]
  const steps = [
    snap('before'),
    ...dialog('md'),
    { op: 'type', text: 'Twin' },
    { op: 'pause', seconds: 0.2 },
    { op: 'click', x: 610, y: 387, name: 'markdown-choice' },
    { op: 'pause', seconds: 0.5 },
    shot('new-markdown'),
    { op: 'click', x: 689, y: 468, name: 'create' },
    { op: 'pause', seconds: 0.2 },
    created('Twin.md'),
    snap('after-Twin.md'),
    ...dialog('ad'),
    { op: 'type', text: 'Old' },
    { op: 'pause', seconds: 0.2 },
    { op: 'click', x: 478, y: 387, name: 'autodown-choice' },
    { op: 'pause', seconds: 0.2 },
    { op: 'click', x: 689, y: 468, name: 'create' },
    { op: 'pause', seconds: 0.2 },
    created('Old.ad'),
    ...dialog('existing'),
    { op: 'type', text: 'A' },
    { op: 'pause', seconds: 0.2 },
    { op: 'click', x: 610, y: 387, name: 'markdown-choice' },
    { op: 'pause', seconds: 0.2 },
    { op: 'click', x: 689, y: 468, name: 'create' },
    { op: 'pause', seconds: 0.2 },
    created('A.md'),
    snap('after-existing'),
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
    const text = (name) => {
      const step = report.steps.find((s) => s.name === name)
      if (!step) throw new Error(`step ${name} missing from the AV report`)
      return step.file === null || step.file === undefined ? null : Buffer.from(step.file, 'base64').toString('utf8')
    }
    const lines = (t) => (t === null ? [] : t.split('\n').filter(Boolean))
    for (const f of files) r.eq(fs.readFileSync(path.join(session.ws, f.rel)).toString(), f.bytes.toString(), `disk: ${f.rel} unchanged`)
    r.eq(text('before'), null, 'boot: nothing has been opened')
    r.check(fs.existsSync(path.join(HERE, '.results', 'shots', `${CASE}-new-markdown.png`)), 'evidence: screenshot of the dialog with the Markdown choice')
    r.eq(text('Twin.md'), '# Twin\n\n', 'new: the Markdown choice creates Twin.md with the template')
    r.check(!fs.existsSync(path.join(session.ws, 'Twin.ad')), 'new: no implicit .ad twin')
    r.eq(lines(text('after-Twin.md'))[0], 'Twin.md', 'new: Twin.md is opened after creation')
    r.eq(text('Old.ad'), '# Old\n\n', 'new: the AutoDown choice creates Old.ad')
    r.check(!fs.existsSync(path.join(session.ws, 'Old.md')), 'new: no implicit .md twin')
    r.eq(text('A.md'), files[1].bytes.toString(), 'new: creating an existing A.md leaves its bytes unchanged')
    r.eq(lines(text('after-existing'))[0], 'A.md', 'new: the existing A.md is opened instead of recreated')
  }
  r.finish({ wallMs, prepMs: session.prepMs })
} finally {
  await avDown()
}
