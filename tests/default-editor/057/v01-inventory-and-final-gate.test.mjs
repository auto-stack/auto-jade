#!/usr/bin/env node
// PLAN-057 · V-01 / AC-01: Restricted --final 057 mode & master inventory gate.
// Proves all four negative rejections BEFORE launching any child/window:
//   1) Missing required legacy entry (deleted from inventory copy)
//   2) Duplicate new case ID in inventory copy
//   3) Missing / wrong candidate path or plan mismatch
//   4) Empty execution selection
// Plus: ordinary --plan never enters --final; valid minimal & live --final 057 --list
// succeed with ZERO subprocesses / ZERO windows launched.

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  REQUIRED_LEGACY_ANCHORS,
  computeCandidateFingerprint,
  sha256File,
} from '../../../scripts/editor-check.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(HERE, '..', '..', '..')
const SCRIPT = path.join(REPO, 'scripts', 'editor-check.mjs')
const RESULT_FILE =
  process.env.AUTO_JADE_CHECK_RESULT ||
  path.join(HERE, '.results', '057-v01-inventory-and-final-gate.json')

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
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'plan057-v01-'))
const sentinelMarker = path.join(tmpRoot, 'sentinel-spawned.txt')

function makeFixture(opts = {}) {
  const root = fs.mkdtempSync(path.join(tmpRoot, 'case-'))
  const invDir = path.join(root, 'tests', 'default-editor', '057')
  fs.mkdirSync(invDir, { recursive: true })
  const dummyPkg = path.join(root, 'dist-dummy.txt')
  fs.writeFileSync(dummyPkg, 'frozen-package-v1\n', 'utf8')

  const legacy = REQUIRED_LEGACY_ANCHORS.map((p) => ({
    id: `legacy:${p}`,
    path: p,
    status: 'retired-vm',
    owner_repo: 'auto-jade',
    superseding_mapping: 'PLAN-057 minimal fixture',
  }))
  if (opts.dropLegacyAnchor) legacy.pop()

  const planCases = opts.emptySelection
    ? []
    : [
        {
          id: '041-min-sentinel',
          plan: '041',
          repo: 'auto-jade',
          track: 'headless',
          desktop: opts.desktopOnlyCase ? true : false,
          cwd: '.',
          command: 'node',
          args: ['-e', `require('fs').writeFileSync(${JSON.stringify(sentinelMarker)}, 'ran')`],
          expected_assertions: 1,
          result_file: 'tests/default-editor/041/.results/min.json',
        },
      ]
  if (opts.duplicateNewCase) {
    planCases.push({ ...planCases[0] })
  }

  const inventory = {
    schema_version: 1,
    plan: '057',
    final_mode: true,
    legacy,
    plans: planCases.length > 0 ? [{ plan: '041', cases: planCases }] : [],
    upstream: opts.emptySelection
      ? []
      : [
          {
            id: 'upstream-min',
            repo: 'auto-down',
            title: 'minimal upstream',
            cwd: '.',
            command: 'node',
            args: ['-e', `require('fs').writeFileSync(${JSON.stringify(sentinelMarker)}, 'ran')`],
            runner: 'script',
            expected_min_tests: 1,
          },
        ],
    rollback: opts.emptySelection
      ? []
      : [
          {
            id: 'rollback-min',
            plan: '050',
            case_id: '050-v03-assoc-rollback',
            repo: 'auto-jade',
            extensions: ['.md', '.ad'],
            cwd: '.',
            command: 'node',
            args: ['-e', `require('fs').writeFileSync(${JSON.stringify(sentinelMarker)}, 'ran')`],
            expected_assertions: 1,
            result_file: 'tests/default-editor/050/.results/rb.json',
          },
        ],
  }
  if (opts.emptySelection) {
    // Provide valid rollback schema entry only if needed? Wait: test empty selection via desktopOnly=true with zero desktop cases!
    inventory.plans = [
      {
        plan: '041',
        cases: [
          {
            id: '041-headless-only',
            plan: '041',
            repo: 'auto-jade',
            track: 'headless',
            desktop: false,
            cwd: '.',
            command: 'node',
            args: ['-e', `require('fs').writeFileSync(${JSON.stringify(sentinelMarker)}, 'ran')`],
            expected_assertions: 1,
            result_file: 'tests/default-editor/041/.results/min.json',
          },
        ],
      },
    ]
    inventory.rollback = [
      {
        id: 'rollback-min',
        plan: '050',
        case_id: '050-v03-assoc-rollback',
        repo: 'auto-jade',
        extensions: ['.md', '.ad'],
        cwd: '.',
        command: 'node',
        args: ['-e', 'process.exit(0)'],
        expected_assertions: 1,
        result_file: 'tests/default-editor/050/.results/rb.json',
      },
    ]
  }
  fs.writeFileSync(path.join(invDir, 'inventory.json'), JSON.stringify(inventory, null, 2))

  const sha = 'a'.repeat(40)
  const cand = {
    schema_version: 1,
    plan: opts.wrongCandidatePlan ? '056' : '057',
    generated_at: '2026-12-25T00:00:00Z',
    repos: {
      'auto-jade': { commit: sha },
      'auto-ui': { commit: sha },
      'auto-down': { commit: sha },
      'auto-lang': { commit: sha },
    },
    toolchain: { node: process.version },
    artifacts: [{ id: 'dummy-pkg', path: 'dist-dummy.txt', sha256: sha256File(dummyPkg) }],
    rollback: {
      '.md': {
        mime: 'text/markdown',
        original_handler: 'legacy-md.desktop',
        rollback_cmd: 'node scripts/file-assoc.mjs --home <iso> rollback --ext .md',
        verified_by: '050-v03-assoc-rollback',
        isolated_verified: true,
      },
      '.ad': {
        mime: 'text/x-autodown',
        original_handler: 'none',
        rollback_cmd: 'node scripts/file-assoc.mjs --home <iso> rollback --ext .ad',
        verified_by: '050-v03-assoc-rollback',
        isolated_verified: true,
      },
    },
  }
  cand.fingerprint = computeCandidateFingerprint(cand)
  const candPath = path.join(root, 'candidate.json')
  fs.writeFileSync(candPath, JSON.stringify(cand, null, 2))
  return { root, candPath }
}

function runCheck(root, extraArgs) {
  const r = spawnSync(process.execPath, [SCRIPT, ...extraArgs], {
    cwd: REPO,
    env: { ...process.env, AUTO_JADE_CHECK_ROOT: root },
    encoding: 'utf8',
  })
  return { code: r.status, out: `${r.stdout || ''}${r.stderr || ''}` }
}

try {
  // 1. Missing legacy entry rejected before launch
  const f1 = makeFixture({ dropLegacyAnchor: true })
  const r1 = runCheck(f1.root, ['--final', '057', '--candidate', f1.candPath, '--list'])
  check(r1.code === 2, 'rejects inventory with deleted legacy entry (exit 2)', r1.out)
  check(r1.out.includes('missing required legacy entry'), 'missing legacy error names omitted anchor', r1.out)
  check(!fs.existsSync(sentinelMarker), 'missing legacy rejection spawns zero subprocesses')

  // 2. Duplicate new case ID rejected before launch
  const f2 = makeFixture({ duplicateNewCase: true })
  const r2 = runCheck(f2.root, ['--final', '057', '--candidate', f2.candPath, '--list'])
  check(r2.code === 2, 'rejects inventory with duplicate new case ID (exit 2)', r2.out)
  check(r2.out.includes('duplicate inventory id'), 'duplicate case error mentions duplicate inventory id', r2.out)

  // 3. Wrong/missing candidate rejected before launch
  const f3 = makeFixture({ wrongCandidatePlan: true })
  const r3a = runCheck(f3.root, ['--final', '057', '--list'])
  check(r3a.code === 2, 'rejects --final without --candidate (exit 2)', r3a.out)
  const r3b = runCheck(f3.root, ['--final', '057', '--candidate', path.join(f3.root, 'nope.json'), '--list'])
  check(r3b.code === 2, 'rejects nonexistent --candidate file (exit 2)', r3b.out)
  const r3c = runCheck(f3.root, ['--final', '057', '--candidate', f3.candPath, '--list'])
  check(r3c.code === 2 && r3c.out.includes('belongs to plan'), 'rejects wrong-plan candidate (exit 2)', r3c.out)

  // 4. Empty selection rejected before launch (--desktop-only when 0 desktop cases exist)
  const f4 = makeFixture({ emptySelection: true })
  const r4 = runCheck(f4.root, ['--final', '057', '--candidate', f4.candPath, '--desktop-only', '--list'])
  check(r4.code === 2 && r4.out.includes('empty selection'), 'rejects empty selection in --final mode (exit 2)', r4.out)

  // 5. Ordinary --plan mode never auto-enters --final and rejects mixing flags
  const r5a = runCheck(REPO, ['--plan', '057', '--final', '057', '--candidate', f3.candPath])
  check(r5a.code === 2, 'rejects mixing --plan and --final (exit 2)', r5a.out)
  const r5b = runCheck(REPO, ['--plan', '057', '--candidate', f3.candPath])
  check(r5b.code === 2, 'rejects --candidate under ordinary --plan mode (exit 2)', r5b.out)
  const r5c = runCheck(REPO, ['--plan', '057', '--list'])
  check(
    r5c.code === 0 && !r5c.out.includes('FINAL 057') && r5c.out.includes('057-v01-inventory-and-final-gate'),
    'ordinary --plan 057 --list stays scoped and never enters --final',
    r5c.out,
  )

  // 6. Valid minimal inventory + candidate succeeds in --final 057 --list with zero subprocesses/windows
  const f6 = makeFixture({})
  const r6 = runCheck(f6.root, ['--final', '057', '--candidate', f6.candPath, '--list'])
  check(r6.code === 0, 'valid minimal --final 057 --list exits 0', r6.out)
  check(
    r6.out.includes('zero subprocesses, zero windows launched') &&
      r6.out.includes('041-min-sentinel') &&
      r6.out.includes('upstream-min') &&
      r6.out.includes('rollback-min'),
    'valid --final 057 --list prints all planned execution items',
    r6.out,
  )
  check(!fs.existsSync(sentinelMarker), 'valid --list launches zero child processes/windows')

  // 7. Discovered live legacy probe omission check (simulate un-inventoried tests/probe_orphan.mjs)
  const f7 = makeFixture({})
  fs.mkdirSync(path.join(f7.root, 'tests'), { recursive: true })
  fs.writeFileSync(path.join(f7.root, 'tests', 'probe_orphan.mjs'), '// orphan\n', 'utf8')
  const r7 = runCheck(f7.root, ['--final', '057', '--candidate', f7.candPath, '--list'])
  check(
    r7.code === 2 && r7.out.includes('probe_orphan.mjs'),
    'detects un-inventoried legacy probe_*.mjs file under repo root',
    r7.out,
  )
} finally {
  fs.rmSync(tmpRoot, { recursive: true, force: true })
}

const wallMs = Math.round(performance.now() - tStart)
fs.mkdirSync(path.dirname(RESULT_FILE), { recursive: true })
fs.writeFileSync(
  RESULT_FILE,
  JSON.stringify(
    {
      case: process.env.AUTO_JADE_CHECK_CASE || '057-v01-inventory-and-final-gate',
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
console.log(`\n[057-v01-inventory-and-final-gate] ${passed}/${assertions} assertions passed (${wallMs} ms)`)
process.exit(failures.length === 0 ? 0 : 1)
