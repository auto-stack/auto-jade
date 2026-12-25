// PLAN-054 · V-01 / AC-01 / AC-03 (native Rust + @autodown/engine Vitest):
// Verifies:
//   1. @autodown/engine Vitest suite (`image-relative-assets`, `markdown-parity`,
//      `serializer-roundtrip`, `source-map-042`) — image title preservation,
//      CJK/spaces/parens/angle-brackets, remote-URL zero-fetch block, broken placeholder.
//   2. Compiled Rust unit test binaries (`auto-ui-runtime` `plan054_*` & `a2r-std` `plan054_*`).
//   3. Engine dist freshness (`assert-dist-fresh.mjs`) & parser purity (`assert-parser-pure.mjs`).
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { REPO, recorder, t0 } from './lib/recorder.mjs'

const r = recorder('054-v01-native-engine')
const WT = path.resolve(REPO, '..')
const ENGINE = path.join(WT, 'auto-down', 'autodown', 'packages', 'engine')
const TARGET_DEBUG = path.join(WT, 'target', 'debug')

function findTestBin(prefix) {
  const dirs = [
    path.join(TARGET_DEBUG, 'deps'),
    path.join(TARGET_DEBUG, 'build'),
  ]
  const found = []
  const scan = (dir, depth) => {
    if (depth > 3 || !fs.existsSync(dir)) return
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name)
      if (e.isDirectory()) scan(p, depth + 1)
      else if (e.isFile() && e.name.startsWith(prefix) && !e.name.endsWith('.d') && !e.name.endsWith('.rlib') && !e.name.endsWith('.rmeta')) {
        const st = fs.statSync(p)
        if ((st.mode & 0o111) !== 0) found.push({ p, mtimeMs: st.mtimeMs })
      }
    }
  }
  for (const d of dirs) scan(d, 0)
  found.sort((a, b) => b.mtimeMs - a.mtimeMs)
  return found[0]?.p ?? ''
}

const started = t0()

// 1. Engine dist freshness & parser purity guards.
const fresh = spawnSync(process.execPath, [path.join(ENGINE, 'scripts', 'assert-dist-fresh.mjs')], { encoding: 'utf8' })
r.eq(fresh.status, 0, 'engine dist fresh guard exits 0')
r.check((fresh.stdout || '').includes('dist up to date'), 'engine dist fresh output ok', fresh.stdout + fresh.stderr)

const pure = spawnSync(process.execPath, [path.join(ENGINE, 'scripts', 'assert-parser-pure.mjs')], { encoding: 'utf8' })
r.eq(pure.status, 0, 'engine parser purity guard exits 0')
r.check((pure.stdout || '').includes('parser-pure] ok'), 'engine parser purity output ok', pure.stdout + pure.stderr)

// 2. Engine Vitest (image title, CJK/parens/angle-brackets, remote block, broken placeholder, parity, source-map).
const vitestBin = path.join(ENGINE, 'node_modules', '.bin', 'vitest')
const vit = spawnSync(vitestBin, [
  'run',
  'src/render/__tests__/image-relative-assets.test.ts',
  'src/render/__tests__/markdown-parity.test.ts',
  'src/parser/__tests__/serializer-roundtrip.test.ts',
  'src/parser/__tests__/source-map-042.test.ts',
], { cwd: ENGINE, encoding: 'utf8' })
r.eq(vit.status, 0, 'engine Vitest image & parity suite passes')
r.check((vit.stdout || '').includes('image-relative-assets.test.ts'), 'image-relative-assets.test.ts executed', vit.stdout.slice(-400))
r.check((vit.stdout || '').includes('markdown-parity.test.ts'), 'markdown-parity.test.ts executed')
r.check((vit.stdout || '').includes('source-map-042.test.ts'), 'source-map-042.test.ts executed')

// 3. Precompiled Rust unit tests: auto-ui-runtime plan054_*
const uiBin = findTestBin('auto_ui_runtime-')
r.check(Boolean(uiBin), 'compiled auto-ui-runtime test binary located', uiBin)
if (uiBin) {
  const uiRes = spawnSync(uiBin, ['plan054_'], { encoding: 'utf8' })
  r.eq(uiRes.status, 0, 'auto-ui-runtime plan054_* tests pass')
  const m = (uiRes.stdout || '').match(/test result: ok\. (\d+) passed; 0 failed/)
  r.check(Boolean(m && Number(m[1]) >= 4), 'auto-ui-runtime ran >=4 plan054_ tests', uiRes.stdout + uiRes.stderr)
}

// 4. Precompiled Rust unit tests: a2r-std plan054_*
const stdBin = findTestBin('a2r_std-')
r.check(Boolean(stdBin), 'compiled a2r-std test binary located', stdBin)
if (stdBin) {
  const stdRes = spawnSync(stdBin, ['plan054_'], { encoding: 'utf8' })
  r.eq(stdRes.status, 0, 'a2r-std plan054_* tests pass')
  const m = (stdRes.stdout || '').match(/test result: ok\. (\d+) passed; 0 failed/)
  r.check(Boolean(m && Number(m[1]) >= 1), 'a2r-std ran >=1 plan054_ tests', stdRes.stdout + stdRes.stderr)
}

r.finish({ wallMs: Math.round(t0() - started) })
