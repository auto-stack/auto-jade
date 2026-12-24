// tests/default-editor/046/tools/engine-case.mjs — run the engine's document
// link policy tests (auto-down, vitest) as one selector case and record the
// per-test results. Skipped, todo or failed tests never count as passed.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { HERE, REPO } from '../lib/recorder.mjs'

const caseId = process.env.AUTO_JADE_CHECK_CASE ?? '046-v03-engine'
const out = path.join(HERE, '.results')
fs.mkdirSync(out, { recursive: true })
const engine = process.env.AUTO_JADE_ENGINE_ROOT ?? path.resolve(REPO, '..', 'auto-down', 'autodown', 'packages', 'engine')
const report = path.join(out, 'engine-vitest.json')
const t0 = performance.now()
const r = spawnSync(
  'pnpm',
  [
    'exec',
    'vitest',
    'run',
    'src/render/__tests__/doc-link-policy.test.ts',
    'src/render/__tests__/wikilink-render.test.ts',
    '--reporter=json',
    `--outputFile=${report}`,
  ],
  { cwd: engine, encoding: 'utf8', env: process.env },
)
const wallMs = Math.round(performance.now() - t0)
if (r.status !== 0 && !fs.existsSync(report)) {
  console.error(`[046] engine tests failed to run (exit ${r.status}):\n${(r.stdout ?? '') + (r.stderr ?? '')}`.slice(-2000))
  process.exit(1)
}
const data = JSON.parse(fs.readFileSync(report, 'utf8'))
const tests = []
for (const f of data.testResults ?? []) {
  for (const a of f.assertionResults ?? []) tests.push({ name: a.fullName || a.title, status: a.status })
}
const passed = tests.filter((t) => t.status === 'passed').length
const failed = tests.filter((t) => t.status === 'failed')
const skipped = tests.filter((t) => t.status !== 'passed' && t.status !== 'failed')
fs.writeFileSync(
  path.join(out, `${caseId}.json`),
  JSON.stringify({ case: caseId, plan: '046', assertions: tests.length, passed, wallMs, failed, skipped, tests }, null, 1) + '\n',
)
console.log(`[046] ${caseId}: ${passed}/${tests.length} tests (${wallMs} ms)`)
if (failed.length || skipped.length || tests.length === 0) {
  for (const t of [...failed, ...skipped]) console.error(`  FAIL ${t.status} ${t.name}`)
  process.exitCode = 1
}
