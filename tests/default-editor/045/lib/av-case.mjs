// tests/default-editor/045/lib/av-case.mjs — run av_drive.py for a session and
// compare what the host checkpointed with the bytes the case expects.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { HERE } from './recorder.mjs'

export const buf = (b64) => Buffer.from(b64 ?? '', 'base64')
/** Live checkpoints only (settle records carry no buffer). */
export const checkpoints = (rec) => (rec.drafts ?? []).filter((d) => d.kind === 'checkpoint')
export const lastBody = (rec) => buf(checkpoints(rec).at(-1)?.body)
export const lastOrig = (rec) => buf(checkpoints(rec).at(-1)?.orig)
export const metaOf = (rec) => Object.fromEntries(rec.meta.split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]))

/** Steps of a report by their `name`. */
export const named = (report, name) => report.steps.filter((s) => s.name === name)

/** First byte where a and b differ; -1 when equal. */
export function firstDiff(a, b) {
  const n = Math.min(a.length, b.length)
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) return i
  return a.length === b.length ? -1 : n
}

export function drive(session, steps, tag) {
  const dir = path.join(HERE, '.results')
  fs.mkdirSync(dir, { recursive: true })
  const stepsFile = path.join(dir, `${tag}.steps.json`)
  const reportFile = path.join(dir, `${tag}.av.json`)
  fs.writeFileSync(stepsFile, JSON.stringify(steps))
  const res = spawnSync(
    'python3',
    [path.join(HERE, 'tools', 'av_drive.py'), '--workspace', session.ws, '--steps', stepsFile, '--report', reportFile, '--shots', path.join(dir, 'shots')],
    { env: process.env, encoding: 'utf8', timeout: 60000 },
  )
  if (res.status !== 0) {
    throw new Error(`av_drive exited ${res.status}:\n${(res.stdout ?? '') + (res.stderr ?? '')}`.slice(-2000))
  }
  return JSON.parse(fs.readFileSync(reportFile, 'utf8'))
}

/** The V-01 sequence on one document, as driver steps. */
export function typeUndoSteps(row, f, path, extra = []) {
  return [
    { op: 'open', row, path }, // carries path so the file bytes are recorded
    ...extra,
    { op: 'goto', line: f.line, col: f.col, path },
    { op: 'type', text: 'X', path },
    { op: 'wait', path },
    { op: 'grab', path },
    { op: 'key', keys: ['z+ctrl'], path },
    { op: 'wait', path },
    { op: 'grab', path },
  ]
}
