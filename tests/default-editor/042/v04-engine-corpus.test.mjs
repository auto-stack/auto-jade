// PLAN-042 · the engine's own directed corpus on both of its legs, run from
// the plan selector and counted:
//   TS   — vitest runs ONLY src/parser/__tests__/source-map-042*.test.ts in
//          the engine package (the corpus test + the projection bridge)
//   Rust — the prepared bridge's `check` over the same corpus records
// Nothing else of the engine's suites is selected.
//
//   node tests/default-editor/042/v04-engine-corpus.test.mjs
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { Request, runBoth, recorder, rustBin } from './lib/engine.mjs'

const r = recorder('042-engine-corpus')
const CORPUS_FILE = 'src/parser/__tests__/source-map-042.test.ts'
const BRIDGE_FILE = 'src/parser/__tests__/source-map-042.projection.test.ts'
const req = new Request()
req.map('empty', '')
const { report, scratch, engine } = runBoth(req, { extraVitest: [CORPUS_FILE] })

// --- the vitest run selected exactly this plan's two files
const files = (report.testResults ?? []).map((t) => path.relative(engine, t.name))
r.eq(files.length, 2, 'exactly two test files ran', files.join(', '))
r.check(files.some((f) => f === CORPUS_FILE), `the corpus test ran (${CORPUS_FILE})`, files.join(', '))
r.check(files.some((f) => f === BRIDGE_FILE), `the projection bridge ran (${BRIDGE_FILE})`, files.join(', '))
for (const t of report.testResults ?? []) r.eq(t.status, 'passed', `${path.basename(t.name)} status`)

// --- nothing failed, nothing was skipped, nothing is a todo
r.eq(report.numFailedTests, 0, 'no failed test')
r.eq(report.numPendingTests, 0, 'no skipped test (a skipped case is not a pass)')
r.eq(report.numTodoTests, 0, 'no todo test')
r.eq(report.numPassedTests, report.numTotalTests, 'every selected test passed')
// 104 corpus tests (20 cases × … + the conversion and version checks) + 1 bridge test
r.check(report.numPassedTests >= 105, `all corpus tests ran (${report.numPassedTests})`, `only ${report.numPassedTests}`)
// each directed input has its own describe block
const names = (report.testResults ?? []).flatMap((t) => (t.assertionResults ?? []).map((a) => a.fullName))
for (const c of ['01-empty.ad', '03-bom-yaml-crlf-two-links.ad', '15-emoji-pair.ad', '20-tabs-brackets.ad']) {
  r.check(names.some((n) => n.includes(c)), `corpus case ${c} ran`)
}

// --- the Rust leg: the same corpus, through the prepared bridge
const corpus = path.join(engine, '..', '..', '..', 'tests', 'default-editor', '042')
const bin = rustBin(engine)
const t0 = performance.now()
const rs = spawnSync(bin, ['check', corpus], { encoding: 'utf8' })
const ms = performance.now() - t0
r.eq(rs.status, 0, `rust bridge check exit status (${rs.stderr?.slice(0, 300)})`)
const m = /(\d+) cases, (\d+) corpus \+ (\d+) conversion assertions/.exec(rs.stdout ?? '')
r.check(!!m, 'rust bridge reports its counts', rs.stdout)
if (m) {
  r.eq(Number(m[1]), 20, 'rust: 20 corpus cases')
  r.check(Number(m[2]) >= 400, `rust: corpus assertions (${m[2]})`)
  r.eq(Number(m[3]), 17, 'rust: 17 conversion assertions')
}
console.log(`[042] ts ${report.numPassedTests} tests, rust ${rs.stdout?.trim()} (${ms.toFixed(0)} ms)`)
r.finish()
void scratch
