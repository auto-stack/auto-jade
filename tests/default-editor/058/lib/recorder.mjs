// PLAN-058 assertion recorder. Every case writes .results/<case>.json and
// exits non-zero on failure or zero assertions (same contract as 042/043).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const REPO = path.resolve(HERE, '..', '..', '..')
export const t0 = () => performance.now()

export function recorder(caseId) {
  const failures = []
  let assertions = 0
  const check = (cond, label, detail = '') => {
    assertions += 1
    if (!cond) failures.push(detail ? `${label}: ${String(detail).slice(0, 500)}` : label)
    return cond
  }
  const eq = (got, want, label) => {
    const same = Object.is(got, want)
    check(same, label, same ? '' : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`)
    return same
  }
  const finish = (extra = {}) => {
    const passed = assertions - failures.length
    const dir = path.join(HERE, '.results')
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(
      path.join(dir, `${caseId}.json`),
      JSON.stringify({ case: caseId, plan: '058', assertions, passed, failures, ...extra }, null, 1) + '\n',
    )
    console.log(`[058] ${caseId}: ${passed}/${assertions} assertions${extra.wallMs != null ? ` (${extra.wallMs} ms)` : ''}`)
    for (const f of failures.slice(0, 40)) console.error(`  FAIL ${f}`)
    if (failures.length > 0 || assertions === 0) process.exitCode = 1
  }
  return { check, eq, finish }
}
