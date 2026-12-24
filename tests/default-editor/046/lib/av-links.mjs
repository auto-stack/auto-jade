// Shared pieces for the native AV link cases (PLAN-046 V-02 / V-03).
//
// Geometry is the 1100x750 layout without folders: tree rows start at y=131
// with a 32 px pitch; the first paragraph line of a preview sits at y=164 and
// starts at x=226. Dialog centres: chooser cancel (686,443), create-confirm
// cancel (619,424).
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { HERE } from './recorder.mjs'

export const RECENTS = '.auto-jade/recents.txt'
export const row = (index) => ({ op: 'click', x: 100, y: 131 + 32 * index })
export const click = (name, x, y) => ({ op: 'click', x, y, name })
export const pause = (seconds) => ({ op: 'pause', seconds })
export const preview = () => [{ op: 'key', keys: ['e+ctrl'] }, pause(0.7)]
export const recents = (name) => ({ op: 'file', path: RECENTS, name })
export const shot = (CASE, name) => ({ op: 'shot', name: `${CASE}-${name}` })
// observe a screen region: mark it, later wait until it changed
export const mark = ([x, y, w, h]) => ({ op: 'markui', x, y, w, h })
export const changed = (name, [x, y, w, h]) => ({ op: 'waitui', name, x, y, w, h, timeout: 3 })
// narrow regions whose mean colour clearly moves: the dialog title line and
// the status-bar notice line (a whole-dialog mean barely moves under the dim overlay)
export const STATUS = [160, 730, 240, 13]
export const DIALOG = [380, 288, 160, 16]
export const CONFIRM = [380, 314, 160, 18]
// a click right after a dialog appears is dropped; give it this long
export const SETTLE = pause(0.8)

/// Drive the window and return a name → record map of the report.
export function drive(session, CASE, steps) {
  const dir = path.join(HERE, '.results')
  fs.mkdirSync(path.join(dir, 'shots'), { recursive: true })
  const stepsFile = path.join(dir, `${CASE}.steps.json`)
  const reportFile = path.join(dir, `${CASE}.av.json`)
  fs.writeFileSync(stepsFile, JSON.stringify(steps))
  const started = performance.now()
  const run = spawnSync(
    'python3',
    [path.join(HERE, 'tools', 'av_drive.py'), '--workspace', session.ws, '--skip-expand', '--steps', stepsFile, '--report', reportFile, '--shots', path.join(dir, 'shots')],
    { encoding: 'utf8', env: process.env, timeout: 60000 },
  )
  const wallMs = Math.round(performance.now() - started)
  if (run.status !== 0) {
    throw new Error(`av_drive exited ${run.status}:\n${(run.stdout ?? '') + (run.stderr ?? '')}`.slice(-2000))
  }
  const report = JSON.parse(fs.readFileSync(reportFile, 'utf8'))
  const byName = new Map(report.steps.filter((s) => s.name).map((s) => [s.name, s]))
  const text = (name) => {
    const step = byName.get(name)
    if (!step) throw new Error(`step ${name} missing from the AV report`)
    return step.file === null || step.file === undefined ? null : Buffer.from(step.file, 'base64').toString('utf8')
  }
  return { wallMs, text, step: (name) => byName.get(name), shot: (name) => path.join(dir, 'shots', `${CASE}-${name}.png`) }
}
