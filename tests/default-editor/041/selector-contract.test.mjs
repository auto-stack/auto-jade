#!/usr/bin/env node
// selector-contract.test.mjs — PLAN-041 V-03 选择器契约（无头、无构建）。
// 在临时根目录布置哨兵计划，验证 editor-check.mjs 的归属校验、负例传播、
// 空选与桌面分组；不启动任何真实应用。
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const script = path.join(repoRoot, 'scripts', 'editor-check.mjs')
const resultFile = process.env.AUTO_JADE_CHECK_RESULT
  || path.join(repoRoot, 'tests', 'default-editor', '041', '.results', '041-v03-selector.json')
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'editor-check-041-'))
const marker = path.join(root, 'sentinel-ran.txt')
let assertions = 0
let passed = 0
const failures = []
const check = (ok, label) => {
  assertions++
  if (ok) passed++
  else failures.push(label)
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`)
}

const writePlan = (plan, cases, extra = {}) => {
  const dir = path.join(root, 'tests', 'default-editor', plan)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'cases.json'), JSON.stringify({ plan, cases, ...extra }, null, 2))
}

const child = (plan, mode) => {
  const args = []
  if (plan !== undefined) args.push('--plan', plan)
  if (mode === 'list') args.push('--list')
  if (mode === 'desktop') args.push('--desktop-only')
  const r = spawnSync(process.execPath, [script, ...args], {
    cwd: repoRoot,
    env: { ...process.env, AUTO_JADE_CHECK_ROOT: root },
    encoding: 'utf8',
  })
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') }
}

const sentinelResultRel = (id) => `tests/default-editor/041/.results/sentinel-${id}.json`
const sentinel = (id, opts = {}) => {
  const rel = opts.result_file ?? sentinelResultRel(id)
  const abs = path.join(root, rel)
  return {
    id,
    plan: opts.plan ?? '999',
    repo: 'auto-jade',
    case: `sentinel ${id}`,
    track: 'sentinel',
    desktop: opts.desktop ?? false,
    cwd: '.',
    command: 'node',
    args: ['-e', `require('fs').writeFileSync(${JSON.stringify(marker)}, 'ran');require('fs').mkdirSync(require('path').dirname(${JSON.stringify(abs)}),{recursive:true});require('fs').writeFileSync(${JSON.stringify(abs)}, JSON.stringify(${JSON.stringify(opts.result)}))`],
    expected_assertions: opts.expected_assertions ?? 1,
    result_file: rel,
  }
}

try {
  // 1. --list lists only, never spawns the case child.
  const passResult = { case: 'sentinel-pass', plan: '999', assertions: 2, passed: 2 }
  writePlan('999', [
    sentinel('sentinel-pass', { result: passResult }),
    sentinel('sentinel-desktop', { desktop: true, result: { case: 'sentinel-desktop', plan: '999', assertions: 1, passed: 1 } }),
  ])
  let r = child('999', 'list')
  check(r.code === 0, '--list exits 0')
  check(r.out.includes('sentinel-pass') && r.out.includes('sentinel-desktop'), '--list shows selected cases')
  check(!fs.existsSync(marker), '--list does not spawn any child')

  // 2. missing/unknown arguments are non-zero.
  check(child(undefined).code !== 0, 'missing --plan is non-zero')
  check(child('99').code !== 0, 'malformed plan number is non-zero')
  check(child('998').code !== 0, 'unknown plan (missing manifest) is non-zero')

  // 3. headless run executes only headless case, verifies assertions and id.
  r = child('999')
  check(r.code === 0, 'headless run exits 0 for passing sentinel')
  check(r.out.includes('PASS sentinel-pass: 2/2 assertions'), 'headless run reports assertion count')
  check(!r.out.includes('sentinel-desktop'), 'headless run excludes desktop case')
  fs.rmSync(marker, { force: true })

  // 4. desktop-only selects only desktop case.
  r = child('999', 'desktop')
  check(r.code === 0 && r.out.includes('sentinel-desktop') && !r.out.includes('sentinel-pass'), 'desktop-only selects only desktop case')

  // 5. cross-plan entry rejects before launching any child.
  writePlan('999', [sentinel('foreign', { plan: '041', result: passResult })])
  fs.rmSync(marker, { force: true })
  r = child('999')
  check(r.code !== 0 && !fs.existsSync(marker), 'cross-plan case rejected before any child launch')

  // 6. manifest-level plan mismatch rejects.
  writePlan('999', [sentinel('ok', { result: passResult })], { plan: '041' })
  r = child('999')
  check(r.code !== 0, 'manifest with wrong plan rejected')

  // 7. empty selection (desktop-only with no desktop cases) is non-zero.
  writePlan('999', [sentinel('headless-only', { result: passResult })])
  check(child('999', 'desktop').code !== 0, 'empty desktop selection is non-zero')

  // 8. zero assertions is non-zero.
  writePlan('999', [sentinel('zero', { result: { case: 'zero', plan: '999', assertions: 0, passed: 0 } })])
  check(child('999').code !== 0, 'zero assertions is non-zero')

  // 9. failing child is non-zero.
  writePlan('999', [{
    ...sentinel('fail', { result: passResult }),
    args: ['-e', 'process.exit(1)'],
  }])
  check(child('999').code !== 0, 'failing child is non-zero')

  // 10. result case-id mismatch is non-zero.
  writePlan('999', [sentinel('mismatch', { result: { case: 'other', plan: '999', assertions: 1, passed: 1 } })])
  check(child('999').code !== 0, 'result case-id mismatch is non-zero')

  // 11. assertions below expected is non-zero.
  writePlan('999', [sentinel('short', { expected_assertions: 3, result: { case: 'short', plan: '999', assertions: 2, passed: 2 } })])
  check(child('999').code !== 0, 'assertions below expected is non-zero')
} finally {
  fs.rmSync(root, { recursive: true, force: true })
}

fs.mkdirSync(path.dirname(resultFile), { recursive: true })
fs.writeFileSync(resultFile, JSON.stringify({
  case: process.env.AUTO_JADE_CHECK_CASE || '041-v03-selector',
  plan: process.env.AUTO_JADE_CHECK_PLAN || '041',
  assertions,
  passed,
  failures,
}, null, 2))
console.log(`\n[041-v03-selector] ${passed}/${assertions} assertions passed`)
process.exit(failures.length === 0 ? 0 : 1)
