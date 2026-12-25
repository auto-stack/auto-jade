// tests/default-editor/047/lib/recorder.mjs — assertion recorder for the 047 cases (046 recorder form).
// Mirrors the 042 recorder: every case writes .results/<case>.json and exits
// non-zero on any failure; zero assertions never count as a pass.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const REPO = path.resolve(HERE, '..', '..', '..')
export const readBytes = (p) => fs.readFileSync(p)
export const utf8 = (b) => Buffer.from(b).toString('utf8')
export const eqBuf = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0
export const t0 = () => performance.now()

export function recorder(caseId) {
  const failures = []
  let assertions = 0
  const check = (cond, label, detail = '') => {
    assertions += 1
    if (!cond) failures.push(detail ? `${label}: ${String(detail).slice(0, 400)}` : label)
    return cond
  }
  const eq = (got, want, label) => {
    const same = Buffer.isBuffer(got) || Buffer.isBuffer(want)
      ? eqBuf(got, want)
      : got === want
    check(same, label, same ? '' : `got ${String(typeof got === 'string' || Buffer.isBuffer(got) ? got : JSON.stringify(got)).slice(0, 300)} want ${String(want).slice(0, 300)}`)
    return same
  }
  const finish = (extra = {}) => {
    const passed = assertions - failures.length
    const dir = path.join(HERE, '.results')
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(
      path.join(dir, `${caseId}.json`),
      JSON.stringify({ case: caseId, plan: '047', assertions, passed, failures, ...extra }, null, 1) + '\n',
    )
    console.log(`[047] ${caseId}: ${passed}/${assertions} assertions${extra.wallMs ? ` (${extra.wallMs} ms)` : ''}`)
    for (const f of failures.slice(0, 30)) console.error(`  FAIL ${f}`)
    if (failures.length > 0 || assertions === 0) process.exitCode = 1
  }
  return { check, eq, finish }
}
