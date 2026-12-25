// tests/default-editor/055/lib/recorder.mjs — assertion recorder for PLAN-055 cases.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const REPO = path.resolve(HERE, '..', '..', '..')
export const readBytes = (p) => fs.readFileSync(p)
export const utf8 = (b) => Buffer.from(b).toString('utf8')
export const eqBuf = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0
export const t0 = () => performance.now()

export function parseEnv(raw) {
  const s = String(raw)
  const parts = []
  let rest = s
  for (let i = 0; i < 3; i++) {
    const idx = rest.indexOf('\n')
    if (idx < 0) { parts.push(rest); rest = '' }
    else { parts.push(rest.slice(0, idx)); rest = rest.slice(idx + 1) }
  }
  parts.push(rest)
  return parts
}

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
      JSON.stringify({ case: caseId, plan: '055', assertions, passed, failures, ...extra }, null, 1) + '\n',
    )
    console.log(`[055] ${caseId}: ${passed}/${assertions} assertions${extra.wallMs !== undefined ? ` (${extra.wallMs} ms)` : ''}`)
    for (const f of failures.slice(0, 30)) console.error(`  FAIL ${f}`)
    if (failures.length > 0 || assertions === 0) process.exitCode = 1
  }
  return { check, eq, finish }
}
