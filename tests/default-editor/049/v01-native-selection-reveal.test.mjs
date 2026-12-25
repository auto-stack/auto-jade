// PLAN-049 · V-01/V-03 (Native core: auto-ui-runtime code_editor unit tests)
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { recorder, REPO, t0 } from './lib/recorder.mjs'
import { missing } from './lib/backend.mjs'

const r = recorder('049-v01-native-selection-reveal')
const TARGET_DIR =
  process.env.AUTO_JADE_NATIVE_TARGET ??
  process.env.CARGO_TARGET_DIR ??
  path.resolve(REPO, '..', 'target')

function findTestBinary(prefix) {
  const cands = []
  const scan = (dir, depth = 0) => {
    if (!fs.existsSync(dir) || depth > 4) return
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name)
      if (ent.isDirectory()) {
        scan(p, depth + 1)
      } else if (
        ent.isFile() &&
        ent.name.startsWith(prefix + '-') &&
        !ent.name.endsWith('.d') &&
        !ent.name.endsWith('.rmeta')
      ) {
        const st = fs.statSync(p)
        if ((st.mode & 0o111) !== 0) cands.push({ p, mtimeMs: st.mtimeMs })
      }
    }
  }
  scan(path.join(TARGET_DIR, 'debug', 'deps'))
  scan(path.join(TARGET_DIR, 'debug', 'build', prefix.replace(/_/g, '-')))
  cands.sort((a, b) => b.mtimeMs - a.mtimeMs)
  return cands[0]?.p ?? ''
}

const runtimeBin = findTestBinary('auto_ui_runtime')
if (!runtimeBin) {
  missing(
    `prebuilt auto_ui_runtime test binary missing under ${TARGET_DIR}/debug/`,
    'run: CARGO_TARGET_DIR=<target> cargo test -p auto-ui-runtime --lib --no-run',
  )
}

const body = t0()
const out = spawnSync(runtimeBin, ['--test-threads=1', 'plan049_'], {
  encoding: 'utf8',
  timeout: 9000,
})
r.eq(out.status, 0, 'auto-ui-runtime plan049_ tests exited 0')
const text = (out.stdout || '') + '\n' + (out.stderr || '')
const passedTests = []
for (const line of text.split(/\r?\n/)) {
  const m = /^test\s+(\S+)\s+\.\.\.\s+(\w+)/.exec(line.trim())
  if (m) {
    r.eq(m[2], 'ok', `runtime test: ${m[1]}`)
    if (m[2] === 'ok') passedTests.push(m[1])
  }
}
r.check(passedTests.length >= 5, 'at least 5 plan049_ native tests ran', text.slice(-500))

for (const expected of [
  'plan049_directional_selection_preserves_backward_and_clamps_on_shrink',
  'plan049_reveal_range_reports_actual_viewport_and_rejects_unmounted',
  'plan049_reveal_range_rejects_disposed_and_stale_revision',
  'plan049_user_scroll_cancels_pending_reveal',
  'plan049_provider_scroll_to_rejects_unmounted_or_disposed',
]) {
  r.check(
    passedTests.some((t) => t.includes(expected)),
    `runtime passed: ${expected}`,
  )
}

r.finish({
  wallMs: Math.round(t0() - body),
  runtimeBin,
  testsRun: passedTests.length,
})
