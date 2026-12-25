// tests/default-editor/064/lib/recorder.mjs — assertion recorder for PLAN-064 cases.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const REPO = path.resolve(HERE, '..', '..', '..')
export const ARTIFACTS_DIR = '/home/zpm/autostack/plan-artifacts/plan-064'
export const readBytes = (p) => fs.readFileSync(p)
export const utf8 = (b) => Buffer.from(b).toString('utf8')
export const eqBuf = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0
export const t0 = () => performance.now()

export function snapshotDir(root) {
  const out = {}
  const walk = (dir, relBase) => {
    if (!fs.existsSync(dir)) return
    for (const ent of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const abs = path.join(dir, ent.name)
      const rel = relBase ? `${relBase}/${ent.name}` : ent.name
      if (ent.isSymbolicLink()) {
        out[rel] = `symlink:${fs.readlinkSync(abs)}`
      } else if (ent.isDirectory()) {
        out[rel + '/'] = 'dir'
        walk(abs, rel)
      } else if (ent.isFile()) {
        const buf = fs.readFileSync(abs)
        out[rel] = `${buf.length}:${buf.toString('hex')}`
      }
    }
  }
  walk(root, '')
  return out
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
    const payload = { case: caseId, plan: '064', assertions, passed, failures, ...extra }
    const dir = path.join(HERE, '.results')
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, `${caseId}.json`), JSON.stringify(payload, null, 2) + '\n')
    try {
      fs.mkdirSync(ARTIFACTS_DIR, { recursive: true })
      fs.writeFileSync(path.join(ARTIFACTS_DIR, `${caseId}.json`), JSON.stringify(payload, null, 2) + '\n')
    } catch {}
    console.log(`[064] ${caseId}: ${passed}/${assertions} assertions${extra.wallMs !== undefined ? ` (${extra.wallMs} ms)` : ''}`)
    for (const f of failures.slice(0, 30)) console.error(`  FAIL ${f}`)
    if (failures.length > 0 || assertions === 0) process.exitCode = 1
  }
  return { check, eq, finish }
}
