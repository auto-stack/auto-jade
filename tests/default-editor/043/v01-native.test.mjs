// PLAN-043 · V-01 / AC-01 (native core) — the AV code editor's own buffer.
//
//   node tests/default-editor/043/v01-native.test.mjs
//
// Real path: the auto-ui-runtime unit tests compiled from the worktree
// (ui/code_editor/core/mod.rs + the window shortcut lookup), run from the binary built by
// tools/prepare-native.sh. No whole-text edit is dispatched: each step is a
// key/paste/undo on the editor, then the full buffer is compared.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { recorder, HERE, REPO } from './lib/recorder.mjs'

const r = recorder('043-v01-native')
const source = process.env.AUTO_UI_SOURCE_ROOT
const missing = (why) => {
  console.error(`[043] preparation missing: ${why}`)
  console.error('  run: AUTO_UI_SOURCE_ROOT=<auto-ui> bash tests/default-editor/043/tools/prepare-native.sh')
  process.exit(3)
}
if (!source) missing('AUTO_UI_SOURCE_ROOT is not set (the auto-ui checkout under test)')
const target = process.env.AUTO_JADE_NATIVE_TARGET ?? path.join(source, 'target')
const buildDir = path.join(target, 'debug', 'build')
if (!fs.existsSync(buildDir)) missing(`no cargo build dir under ${target}`)
const hashes = path.join(buildDir, 'auto-ui-runtime')
if (!fs.existsSync(hashes)) missing(`no auto-ui-runtime build dir under ${target}`)
const bin = fs
  .readdirSync(hashes)
  .flatMap((d) => {
    // <target>/debug/build/auto-ui-runtime/<hash>/out/auto_ui_runtime-<hash>
    const out = path.join(hashes, d, 'out')
    return fs.existsSync(out) ? fs.readdirSync(out).map((f) => path.join(out, f)) : []
  })
  .filter((f) => /auto_ui_runtime-[0-9a-f]+$/.test(f))
  .map((f) => ({ f, m: fs.statSync(f).mtimeMs }))
  .sort((a, b) => b.m - a.m)[0]
if (!bin) missing(`no auto_ui_runtime test binary under ${buildDir}`)
const modRs = path.join(source, 'crates/auto-ui-runtime/src/ui/code_editor/core/mod.rs')
if (bin.m < fs.statSync(modRs).mtimeMs) missing(`test binary is older than core/mod.rs (${bin.f})`)

const FILTER = 'plan043_'
const res = spawnSync(bin.f, [FILTER, '--test-threads=1'], { encoding: 'utf8', timeout: 60000 })
const out = `${res.stdout ?? ''}${res.stderr ?? ''}`
fs.mkdirSync(path.join(HERE, '.results'), { recursive: true })
fs.writeFileSync(path.join(HERE, '.results', '043-v01-native.log'), out)
if (res.error || res.status !== 0) {
  console.error(out.slice(-3000))
  r.check(false, `native test run exits 0 (status ${res.status})`)
  r.finish({ binary: path.relative(REPO, bin.f) })
  process.exit(1)
}

const started = [...out.matchAll(/^test (\S+) \.\.\./gm)].map((m) => m[1]).filter((n) => n.includes('plan043_'))
const summary = out.match(/test result: (\w+)\. (\d+) passed; (\d+) failed; (\d+) ignored/)
const NAMED = [
  'local_edit_and_undo_change_only_the_typed_byte',
  'enter_inherits_the_adjacent_line_ending',
  'copy_and_paste_carry_real_line_endings',
  'same_value_repush_keeps_caret_and_history',
  'readonly_leaves_the_loaded_bytes_alone',
]
const LOOKUP = 'ui::ace_node_desktop::shortcut_lookup_tests::plan043_ctrl_letter_shortcut_matches_the_normalized_table_entry'
r.eq(res.status, 0, 'native: the test binary exits 0')
r.check(summary !== null, 'native: cargo prints a test summary')
r.eq(summary?.[1], 'ok', 'native: summary says ok')
r.eq(Number(summary?.[3]), 0, 'native: zero failed')
for (const n of NAMED) {
  const line = out.split('\n').find((l) => l.startsWith(`test ui::code_editor::core::tests::plan043_native_${n} `))
  r.check(started.includes(`ui::code_editor::core::tests::plan043_native_${n}`), `native: ${n} ran`)
  r.eq(line?.trim().split(' ').pop(), 'ok', `native: ${n} passed`)
}
r.eq(started.length, NAMED.length + 1, 'native: exactly the six PLAN-043 tests ran under the filter')
r.check(started.includes(LOOKUP), 'native: the Ctrl+letter shortcut lookup test ran')
r.eq(out.split('\n').find((l) => l.startsWith(`test ${LOOKUP} `))?.trim().split(' ').pop(), 'ok', 'native: a real Ctrl+E key name finds the normalized action (Ctrl+e)')
r.finish({
  assertions_in_rust: Number(summary?.[2]),
  binary: path.relative(REPO, bin.f),
  log: 'tests/default-editor/043/.results/043-v01-native.log',
})
