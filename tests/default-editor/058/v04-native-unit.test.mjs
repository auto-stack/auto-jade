// PLAN-058 · V-04 (Native Rust kernel unit tests in auto-ui-runtime)
// Runs the prebuilt `plan058_*` tests in `auto-ui-runtime` covering:
//   - Typography preference defaults & valid roundtrip (readable_width, font_size, line_height, font_family)
//   - Out-of-range & corrupted typography preference clamping / safe fallback (font_size: 999 -> 16, line_height: -3 -> 1.75)
//   - Readable 720px content width & 40px Ribbon visibility across Wide/Compact/Narrow/Focus
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { REPO, recorder, t0 } from './lib/recorder.mjs'

const r = recorder('058-v04-native-unit')
const uiRoot = path.resolve(REPO, '..', 'auto-ui')
const targetDir = process.env.CARGO_TARGET_DIR || path.resolve(REPO, '..', 'target')

const scanRoots = [
  path.join(targetDir, 'debug', 'deps'),
  path.join(targetDir, 'debug', 'build', 'auto-ui-runtime'),
]
const candidates = []
const scanBins = (dir, depth = 0) => {
  if (depth > 4 || !fs.existsSync(dir)) return
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name)
    if (ent.isDirectory()) scanBins(p, depth + 1)
    else if (ent.isFile() && /^auto_ui_runtime-[0-9a-f]+$/.test(ent.name)) {
      const st = fs.statSync(p)
      if ((st.mode & 0o111) !== 0) candidates.push({ p, mtimeMs: st.mtimeMs })
    }
  }
}
for (const root of scanRoots) scanBins(root, 0)
candidates.sort((a, b) => b.mtimeMs - a.mtimeMs)
let testBin = candidates[0]?.p ?? ''

const bodyStart = t0()
let out = ''
let status = 1
if (testBin) {
  const res = spawnSync(testBin, ['plan058_', '--nocapture'], {
    cwd: uiRoot,
    encoding: 'utf8',
    env: process.env,
  })
  status = res.status ?? 1
  out = `${res.stdout || ''}\n${res.stderr || ''}`
} else {
  const res = spawnSync('cargo', ['test', '--lib', '-p', 'auto-ui-runtime', '--features', 'code-editor', 'plan058_', '--', '--nocapture'], {
    cwd: uiRoot,
    encoding: 'utf8',
    env: { ...process.env, CARGO_TARGET_DIR: targetDir },
  })
  status = res.status ?? 1
  out = `${res.stdout || ''}\n${res.stderr || ''}`
}

r.eq(status, 0, 'auto-ui-runtime plan058_ unit test binary exited 0')
r.check(out.includes('plan058_typography_prefs_defaults_and_valid_roundtrip ... ok'), 'plan058_typography_prefs_defaults_and_valid_roundtrip passed', out.slice(-500))
r.check(out.includes('plan058_typography_prefs_corrupt_and_out_of_range_fallback ... ok'), 'plan058_typography_prefs_corrupt_and_out_of_range_fallback passed', out.slice(-500))
r.check(out.includes('plan058_readable_width_and_ribbon_geometry ... ok'), 'plan058_readable_width_and_ribbon_geometry passed', out.slice(-500))

const wallMs = Math.round(t0() - bodyStart)
r.finish({ wallMs, testBin: testBin || 'cargo test fallback' })
