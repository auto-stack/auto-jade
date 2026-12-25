// PLAN-056 · V-04 (Native Rust kernel unit tests in auto-ui-runtime)
// Runs the prebuilt `plan056_*` tests in `auto-ui-runtime` covering:
//   - Wide/Compact/Narrow breakpoints & 150% zoom effective width clamping
//   - Corrupted/oversized preference sanitization & fallback
//   - Escape dismissal priority & Focus Mode danger-banner visibility
//   - CodeEditorCore real resize & focus return preserving directional selection and zero revision bump
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { REPO, recorder, t0 } from './lib/recorder.mjs'

const r = recorder('056-v04-native-layout-unit')
const uiRoot = path.resolve(REPO, '..', 'auto-ui')
const targetDir = process.env.CARGO_TARGET_DIR || path.resolve(REPO, '..', 'target')

// Find prebuilt auto_ui_runtime test binary to avoid any implicit compilation.
const depsDir = path.join(targetDir, 'debug', 'deps')
let testBin = ''
if (fs.existsSync(depsDir)) {
  const candidates = fs
    .readdirSync(depsDir)
    .filter((f) => /^auto_ui_runtime-[0-9a-f]+$/.test(f))
    .map((f) => {
      const p = path.join(depsDir, f)
      const st = fs.statSync(p)
      return { p, mtimeMs: st.mtimeMs, exec: st.isFile() && (st.mode & 0o111) !== 0 }
    })
    .filter((x) => x.exec)
    .sort((a, b) => b.mtimeMs - a.mtimeMs)
  if (candidates.length > 0) testBin = candidates[0].p
}

const bodyStart = t0()
let out = ''
let status = 1
if (testBin) {
  const res = spawnSync(testBin, ['plan056_', '--nocapture'], {
    cwd: uiRoot,
    encoding: 'utf8',
    env: process.env,
  })
  status = res.status ?? 1
  out = `${res.stdout || ''}\n${res.stderr || ''}`
} else {
  const res = spawnSync('cargo', ['test', '--lib', '-p', 'auto-ui-runtime', '--features', 'code-editor', 'plan056_', '--', '--nocapture'], {
    cwd: uiRoot,
    encoding: 'utf8',
    env: { ...process.env, CARGO_TARGET_DIR: targetDir },
  })
  status = res.status ?? 1
  out = `${res.stdout || ''}\n${res.stderr || ''}`
}

r.eq(status, 0, 'auto-ui-runtime plan056_ unit test binary exited 0')
r.check(out.includes('plan056_breakpoints_wide_compact_narrow_and_zoom ... ok'), 'plan056_breakpoints_wide_compact_narrow_and_zoom passed', out.slice(-500))
r.check(out.includes('plan056_corrupt_and_oversized_prefs_fallback ... ok'), 'plan056_corrupt_and_oversized_prefs_fallback passed', out.slice(-500))
r.check(out.includes('plan056_narrow_drawer_and_focus_mode_escape_priority ... ok'), 'plan056_narrow_drawer_and_focus_mode_escape_priority passed', out.slice(-500))
r.check(out.includes('plan056_focus_return_and_resize_preserve_selection_and_zero_rev_bump ... ok'), 'plan056_focus_return_and_resize_preserve_selection_and_zero_rev_bump passed', out.slice(-500))

const wallMs = Math.round(t0() - bodyStart)
r.finish({ wallMs, testBin: testBin || 'cargo test fallback' })
