// PLAN-052 · V-01/AC-01 (Native core: auto-ui-runtime --features autodown)
// Runs the prebuilt Rust unit-test binary for `plan052_` lossless rich-edit tests:
// - 13/13 non-empty sample-workspace heading insert-X byte-for-byte parity + exact undo
// - empty page, both READMEs, 写作示例.ad [[欢迎]] preservation
// - CJK IME preedit/cancel/commit, delete/replace, single-step undo/redo, emit_document lossless
// - protected syntax (wiki_link, code, md_image, escape, unknown, YAML, BOM), cross-block,
//   mid-codepoint, stale version, and syntax-boundary rejections
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { recorder, REPO, t0 } from './lib/recorder.mjs'
import { missing } from './lib/backend.mjs'

const r = recorder('052-v01-native-lossless')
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
    `prebuilt auto-ui-runtime test binary missing under ${TARGET_DIR}/debug/deps`,
    'run: CARGO_TARGET_DIR=<target> cargo test -p auto-ui-runtime --features autodown --lib --no-run',
  )
}

const body = t0()
const out = spawnSync(runtimeBin, ['--test-threads=2', 'plan052_'], {
  encoding: 'utf8',
  timeout: 9000,
})
r.eq(out.status, 0, 'auto-ui-runtime plan052_ exit status 0')
const text = (out.stdout || '') + '\n' + (out.stderr || '')
const passedTests = []
for (const line of text.split(/\r?\n/)) {
  const m = /^test\s+(\S+)\s+\.\.\.\s+(\w+)/.exec(line.trim())
  if (m) {
    r.eq(m[2], 'ok', `runtime: ${m[1]}`)
    if (m[2] === 'ok') passedTests.push(m[1])
  }
}
r.check(passedTests.length >= 3, 'at least 3 plan052_ native tests passed', text.slice(-500))
for (const expected of [
  'plan052_lossless_13_headings_readmes_empty_and_writing_sample',
  'plan052_lossless_cjk_ime_delete_replace_undo_redo_and_core_disable_reserialize',
  'plan052_lossless_protected_syntax_and_guard_rejections',
]) {
  r.check(
    passedTests.some((t) => t.includes(expected)),
    `runtime: ${expected} ran and passed`,
  )
}

r.finish({
  wallMs: Math.round(t0() - body),
  runtimeBin,
  testsRun: passedTests.length,
})
