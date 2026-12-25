// tests/default-editor/051/lib/recorder.mjs — assertion recorder for PLAN-051 cases.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const REPO = path.resolve(HERE, '..', '..', '..')
export const ARTIFACTS_DIR =
  process.env.AUTO_JADE_051_ARTIFACTS ?? '/home/zpm/autostack/plan-artifacts/plan-051'
export const readBytes = (p) => fs.readFileSync(p)
export const utf8 = (b) => Buffer.from(b).toString('utf8')
export const eqBuf = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0
export const t0 = () => performance.now()

/** Exact sorted ceil(0.95 * N) percentile WITHOUT discarding timeouts/outliers. */
export function percentile95(samples) {
  if (!Array.isArray(samples) || samples.length === 0) return NaN
  const sorted = samples.slice().sort((a, b) => a - b)
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(0.95 * sorted.length) - 1))
  return sorted[idx]
}

export function summarizeLatency(samples) {
  const sorted = samples.slice().sort((a, b) => a - b)
  const n = sorted.length
  const p50 = sorted[Math.min(n - 1, Math.max(0, Math.ceil(0.5 * n) - 1))]
  const p95 = percentile95(sorted)
  const min = sorted[0]
  const max = sorted[n - 1]
  const mean = sorted.reduce((acc, x) => acc + x, 0) / n
  return {
    n,
    min: Number(min.toFixed(3)),
    p50: Number(p50.toFixed(3)),
    p95: Number(p95.toFixed(3)),
    max: Number(max.toFixed(3)),
    mean: Number(mean.toFixed(3)),
  }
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
    check(
      same,
      label,
      same
        ? ''
        : `got ${String(typeof got === 'string' || Buffer.isBuffer(got) ? got : JSON.stringify(got)).slice(0, 300)} want ${String(want).slice(0, 300)}`,
    )
    return same
  }
  const finish = (extra = {}) => {
    const passed = assertions - failures.length
    const dir = path.join(HERE, '.results')
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(
      path.join(dir, `${caseId}.json`),
      JSON.stringify({ case: caseId, plan: '051', assertions, passed, failures, ...extra }, null, 1) + '\n',
    )
    console.log(`[051] ${caseId}: ${passed}/${assertions} assertions${extra.wallMs ? ` (${extra.wallMs} ms)` : ''}`)
    for (const f of failures.slice(0, 30)) console.error(`  FAIL ${f}`)
    if (failures.length > 0 || assertions === 0) process.exitCode = 1
  }
  return { check, eq, finish }
}
