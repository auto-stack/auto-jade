#!/usr/bin/env node
// PLAN-057 · V-02 / V-03 / V-05 audit integrity & honesty check.
// Verifies (headless, <= 10s, zero windows):
//   1) tests/default-editor/057/inventory.json reconciles ALL legacy files, ALL 16 plans 041..056,
//      all upstream suites (auto-down TS+Rust, auto-ui, auto-lang), and .md/.ad rollback.
//   2) docs/analysis/default-editor-final-report.md exists and contains:
//      - Single-candidate fingerprint matching candidate.json (when present)
//      - T-02 Defect Ledger section
//      - T-03 Real-Author Trial Gate honestly marked PENDING external execution (zero fabricated 5x10 logs!)
//      - Per-platform x per-format (.md / .ad) x per-mode (源码 / 富文本) sign-off table recommending
//        conservative deferral (暂缓默认切换 / 保留现有关联) while external human/desktop gates remain pending
//      - Step-by-step independent .md / .ad rollback runbook
//   3) docs/specs/release-readiness.md contains PLAN-057 SD-01 (§9) contract.

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { REQUIRED_LEGACY_ANCHORS } from '../../../scripts/editor-check.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(HERE, '..', '..', '..')
const RESULT_FILE =
  process.env.AUTO_JADE_CHECK_RESULT ||
  path.join(HERE, '.results', '057-v02-v03-v05-audit-integrity.json')

let assertions = 0
let passed = 0
const failures = []
const check = (ok, label, detail = '') => {
  assertions++
  if (ok) passed++
  else failures.push(detail ? `${label}: ${detail}` : label)
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${!ok && detail ? ' -- ' + detail : ''}`)
}

const tStart = performance.now()

// 1. Master inventory audit
const invPath = path.join(HERE, 'inventory.json')
check(fs.existsSync(invPath), 'inventory.json exists')
const inv = JSON.parse(fs.readFileSync(invPath, 'utf8'))
check(inv.plan === '057' && inv.final_mode === true, 'inventory.json authorized for PLAN-057 final_mode')

const planNums = inv.plans.map((p) => p.plan).sort()
const expectedPlans = Array.from({ length: 16 }, (_, i) => String(41 + i).padStart(3, '0'))
check(
  JSON.stringify(planNums) === JSON.stringify(expectedPlans),
  'inventory.json covers all 16 plans 041..056 exactly',
  `got ${planNums.join(',')}`,
)

const legacyPaths = new Set(inv.legacy.map((l) => l.path))
const missingAnchors = REQUIRED_LEGACY_ANCHORS.filter((a) => !legacyPaths.has(a))
check(missingAnchors.length === 0, 'all required legacy anchors accounted for', missingAnchors.join(', '))

const liveProbes = fs.readdirSync(path.join(REPO, 'tests')).filter((f) => /^probe_.*\.mjs$/.test(f)).map((f) => `tests/${f}`)
const missingProbes = liveProbes.filter((p) => !legacyPaths.has(p))
check(missingProbes.length === 0, `all ${liveProbes.length} legacy probe_*.mjs files accounted for`, missingProbes.join(', '))

const liveE2e = fs.readdirSync(path.join(REPO, 'e2e')).filter((f) => f.endsWith('.spec.ts')).map((f) => `e2e/${f}`)
const missingE2e = liveE2e.filter((p) => !legacyPaths.has(p))
check(missingE2e.length === 0, `all ${liveE2e.length} legacy e2e/*.spec.ts files accounted for`, missingE2e.join(', '))

const upstreamRepos = new Set(inv.upstream.map((u) => u.repo))
check(
  upstreamRepos.has('auto-down') && upstreamRepos.has('auto-ui') && upstreamRepos.has('auto-lang'),
  'inventory.upstream covers auto-down, auto-ui, and auto-lang',
  [...upstreamRepos].join(', '),
)

// 2. Final report audit (AC-02, AC-03, AC-05)
const reportPath = path.join(REPO, 'docs', 'analysis', 'default-editor-final-report.md')
check(fs.existsSync(reportPath), 'docs/analysis/default-editor-final-report.md exists')
const report = fs.existsSync(reportPath) ? fs.readFileSync(reportPath, 'utf8') : ''

check(report.includes('DEF-057-'), 'final report contains structured T-02 defect ledger entries (DEF-057-*)')
check(
  report.includes('待外部') || report.includes('PENDING'),
  'final report honestly marks T-03 real-author 5x10 human trial as pending external execution',
)
check(
  !report.includes('5 位真实作者已完成连续 10 个工作日') && !report.includes('试用结论：通过'),
  'final report does NOT fabricate a completed 5-author x 10-workday trial',
)
check(
  report.includes('暂缓默认切换') && report.includes('保留现有关联'),
  'final report sign-off table recommends conservative deferral (暂缓默认切换 / 保留现有关联)',
)
check(
  !report.includes('| 建议默认 |') && !report.includes('**建议默认**'),
  'no platform/format row prematurely signs off 建议默认 while external gates remain open',
)
check(
  report.includes('.md') && report.includes('.ad') && report.includes('源码') && report.includes('富文本'),
  'final report covers .md/.ad and 源码/富文本 sign-off dimensions',
)
check(
  report.includes('file-assoc.mjs') && report.includes('rollback --ext .md') && report.includes('rollback --ext .ad'),
  'final report documents step-by-step independent .md and .ad rollback runbook',
)

// Single-candidate fingerprint consistency when candidate.json is present
// (Per release-readiness §2.4, committed docs avoid self-referential commit-hash cycles
// by recording the frozen code-candidate fingerprint AND the invariant artifact_fingerprint;
// final-run.json must bind directly to live candidate.json's exact commit-bound fingerprint.)
const candPath = path.join(REPO, 'e2e', '.runtime', 'default-editor', '057', 'candidate.json')
if (fs.existsSync(candPath)) {
  const cand = JSON.parse(fs.readFileSync(candPath, 'utf8'))
  const fpMatch =
    report.includes(cand.fingerprint) ||
    (typeof cand.artifact_fingerprint === 'string' && report.includes(cand.artifact_fingerprint))
  check(
    fpMatch,
    'final report fingerprint / artifact_fingerprint matches frozen candidate.json',
    `expected ${cand.fingerprint} or ${cand.artifact_fingerprint}`,
  )
  const finalRunPath = '/home/zpm/autostack/plan-artifacts/plan-057/final-run.json'
  if (fs.existsSync(finalRunPath)) {
    const finalRun = JSON.parse(fs.readFileSync(finalRunPath, 'utf8'))
    check(
      finalRun.candidate_fingerprint === cand.fingerprint,
      'final-run.json binds to live candidate.json exact fingerprint',
      `got ${finalRun.candidate_fingerprint} want ${cand.fingerprint}`,
    )
    check(
      finalRun.summary && finalRun.summary.total_failed === 0 && finalRun.summary.total_executed > 0,
      'final-run.json records >0 executed items and 0 failures',
      JSON.stringify(finalRun.summary),
    )
  }
} else {
  check(/[0-9a-f]{64}/.test(report), 'final report records a 64-hex single-candidate fingerprint')
}

// 3. Spec & plan document alignment
const specPath = path.join(REPO, 'docs', 'specs', 'release-readiness.md')
const spec = fs.readFileSync(specPath, 'utf8')
check(
  spec.includes('PLAN-057') && spec.includes('--final 057'),
  'docs/specs/release-readiness.md records PLAN-057 SD-01 (--final 057 & sign-off/rollback gates)',
)

const planPathActive = path.join(REPO, 'docs', 'plans', '057-final-regression-and-bugfix.md')
const planPathArchived = path.join(REPO, 'docs', 'plans', 'archived', '057-final-regression-and-bugfix.md')
const planPath = fs.existsSync(planPathActive) ? planPathActive : planPathArchived
const planDoc = fs.readFileSync(planPath, 'utf8')
check(
  planDoc.includes('DEF-057-') && planDoc.includes('暂缓默认切换'),
  'PLAN-057 document (active or archived) updated with measured defect ledger and honest deferral decision',
)

const wallMs = Math.round(performance.now() - tStart)
fs.mkdirSync(path.dirname(RESULT_FILE), { recursive: true })
fs.writeFileSync(
  RESULT_FILE,
  JSON.stringify(
    {
      case: process.env.AUTO_JADE_CHECK_CASE || '057-v02-v03-v05-audit-integrity',
      plan: process.env.AUTO_JADE_CHECK_PLAN || '057',
      assertions,
      passed,
      wallMs,
      failures,
    },
    null,
    2,
  ) + '\n',
)
console.log(`\n[057-v02-v03-v05-audit-integrity] ${passed}/${assertions} assertions passed (${wallMs} ms)`)
process.exit(failures.length === 0 ? 0 : 1)
