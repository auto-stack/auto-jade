// PLAN-048 · V-01/V-02/V-03 (Native core: auto-ui-compiler + auto-ui-runtime)
// Runs the prebuilt Rust unit-test binaries for:
// - action_config::normalize_shortcut (Shift preservation)
// - autodown_editor IME commit single-step undo/redo, cancel/focus-lost zero-write,
//   doc_selection replacement, failing-clipboard cut preservation
// - code_editor IME commit single-step undo/redo, preedit/cancel/focus-lost zero-write,
//   paste single-step undo/redo, failing-clipboard cut preservation,
//   Markdown list/quote Enter continuation & fenced code block boundary
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { recorder, REPO, t0 } from './lib/recorder.mjs'
import { missing } from './lib/backend.mjs'

const r = recorder('048-v01-native')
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
      } else if (ent.isFile() && ent.name.startsWith(prefix + '-') && !ent.name.endsWith('.d') && !ent.name.endsWith('.rmeta')) {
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

const compilerBin = findTestBinary('auto_ui_compiler')
const runtimeBin = findTestBinary('auto_ui_runtime')
if (!compilerBin || !runtimeBin) {
  missing(
    `prebuilt auto-ui test binaries missing under ${TARGET_DIR}/debug/deps`,
    'run: CARGO_TARGET_DIR=<target> cargo test -p auto-ui-compiler --lib --no-run && cargo test -p auto-ui-runtime --lib --no-run',
  )
}

function runSuite(bin, filters, label) {
  const args = ['--test-threads=2', ...filters]
  const out = spawnSync(bin, args, { encoding: 'utf8', timeout: 9000 })
  r.eq(out.status, 0, `${label}: exit status 0`)
  const text = (out.stdout || '') + '\n' + (out.stderr || '')
  const passedTests = []
  for (const line of text.split(/\r?\n/)) {
    const m = /^test\s+(\S+)\s+\.\.\.\s+(\w+)/.exec(line.trim())
    if (m) {
      r.eq(m[2], 'ok', `${label}: ${m[1]}`)
      if (m[2] === 'ok') passedTests.push(m[1])
    }
  }
  r.check(passedTests.length > 0, `${label}: at least one test executed`, text.slice(-500))
  return passedTests
}

const body = t0()
const compilerTests = runSuite(compilerBin, ['action_config'], 'auto-ui-compiler')
r.check(
  compilerTests.some((t) => t.includes('plan048_normalize_shortcut_preserves_shift_combos')),
  'compiler: plan048 Shift normalization test ran',
)

const runtimeTests = runSuite(
  runtimeBin,
  ['plan048_', 'ime_commit_undoes_and_redoes_as_one_edit'],
  'auto-ui-runtime',
)
for (const expected of [
  'plan048_autodown_ime_commit_single_step_undo_and_redo',
  'plan048_autodown_ime_cancel_and_focus_lost_zero_write',
  'plan048_autodown_ime_commit_replaces_doc_selection',
  'plan048_autodown_cut_with_failing_clipboard_preserves_text',
  'plan048_failing_clipboard_cut_preserves_selection',
  'plan048_paste_is_single_undo_step',
  'plan048_ime_preedit_cancel_focus_lost_zero_write',
  'plan048_markdown_enter_list_quote_and_fence_rules',
  'ime_commit_undoes_and_redoes_as_one_edit',
]) {
  r.check(
    runtimeTests.some((t) => t.includes(expected)),
    `runtime: ${expected} ran and passed`,
  )
}

r.finish({
  wallMs: Math.round(t0() - body),
  compilerBin,
  runtimeBin,
  testsRun: compilerTests.length + runtimeTests.length,
})
