// tests/default-editor/068/lib/recorder.mjs — Evidence recorder & byte/tree snapshot helpers for PLAN-068.
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const REPO = path.resolve(HERE, '..', '..', '..')
export const RESULTS = path.join(HERE, '.results')
export const ARTIFACTS_DIR = '/home/zpm/autostack/plan-artifacts/plan-068'

export const t0 = () => Number(process.hrtime.bigint()) / 1e6
export const dt = (s) => Math.round(t0() - s)

export const readBytes = (p) => fs.readFileSync(p)
export const eqBuf = (a, b) => Buffer.compare(a, b) === 0
export const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex')

export function snapshotDir(root) {
  const out = {}
  const walk = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(dir, ent.name)
      const rel = path.relative(root, full).replace(/\\/g, '/')
      if (ent.isSymbolicLink()) {
        out[rel] = `symlink:${fs.readlinkSync(full)}`
      } else if (ent.isDirectory()) {
        out[rel] = 'dir'
        walk(full)
      } else {
        const b = fs.readFileSync(full)
        out[rel] = `file:${b.length}:${sha256(b)}`
      }
    }
  }
  if (fs.existsSync(root)) walk(root)
  return JSON.stringify(out)
}

export function recorder(caseId) {
  const checks = []
  const check = (ok, label, detail) => {
    const pass = Boolean(ok)
    checks.push(detail === undefined ? { label, ok: pass } : { label, ok: pass, detail })
    console.log(`  ${pass ? 'PASS' : 'FAIL'}  ${label}${detail !== undefined && !pass ? ` (${JSON.stringify(detail)})` : ''}`)
  }
  const eq = (actual, expected, label) => {
    const ok = actual === expected
    check(ok, label, ok ? undefined : { actual, expected })
  }
  const done = (wallMs, extra = {}) => {
    const passed = checks.filter((c) => c.ok).length
    const failures = checks
      .filter((c) => !c.ok)
      .map((c) => (c.detail !== undefined ? `${c.label}: ${JSON.stringify(c.detail).slice(0, 300)}` : c.label))
    const out = {
      case: caseId,
      plan: '068',
      ok: failures.length === 0,
      assertions: checks.length,
      passed,
      failed: failures.length,
      failures,
      wallMs,
      ...extra,
      checks,
    }
    fs.mkdirSync(RESULTS, { recursive: true })
    fs.writeFileSync(path.join(RESULTS, `${caseId}.json`), JSON.stringify(out, null, 2) + '\n')
    try {
      fs.mkdirSync(ARTIFACTS_DIR, { recursive: true })
      fs.writeFileSync(path.join(ARTIFACTS_DIR, `${caseId}.json`), JSON.stringify(out, null, 2) + '\n')
    } catch {}
    console.log(`[${caseId}] ${passed}/${checks.length} passed in ${wallMs} ms`)
    return out
  }
  return { check, eq, done }
}
