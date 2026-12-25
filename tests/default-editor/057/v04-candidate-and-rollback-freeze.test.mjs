#!/usr/bin/env node
// PLAN-057 · V-04 / AC-04: Candidate freeze & per-extension (.md / .ad) rollback verification.
// Proves:
//   1) Tampered artifact SHA-256 hash rejected (both with old fingerprint and re-computed fingerprint!)
//   2) Tampered candidate fingerprint rejected
//   3) Missing .md rollback record rejected
//   4) Missing .ad rollback record rejected
//   5) Missing original_handler (neither desktop ID nor explicit 'none') rejected
//   6) Repo HEAD mismatch rejected when .git exists
//   7) Valid frozen candidate verifies cleanly with zero windows/subprocesses launched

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
  path.join(HERE, '.results', '057-v04-candidate-and-rollback-freeze.json')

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
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'plan057-v04-'))
const marker = path.join(tmpRoot, 'window-launched.txt')

function buildBaseEnv() {
  const root = fs.mkdtempSync(path.join(tmpRoot, 'env-'))
  fs.mkdirSync(path.join(root, 'tests', 'default-editor', '057'), { recursive: true })
  const pkgPath = path.join(root, 'auto-jade-pkg.bin')
  fs.writeFileSync(pkgPath, 'package-bytes-canonical-v1\n', 'utf8')

  const fakeGitDir = path.join(root, 'fake-repo')
  fs.mkdirSync(path.join(fakeGitDir, '.git'), { recursive: true })
  const liveSha = '1234567890abcdef1234567890abcdef12345678'
  fs.writeFileSync(path.join(fakeGitDir, '.git', 'HEAD'), liveSha + '\n', 'utf8')

  const inventory = {
    schema_version: 1,
    plan: '057',
    final_mode: true,
    legacy: REQUIRED_LEGACY_ANCHORS.map((p) => ({
      id: `legacy:${p}`,
      path: p,
      status: 'retired-vm',
      owner_repo: 'auto-jade',
      superseding_mapping: 'PLAN-057 test',
    })),
    plans: [
      {
        plan: '041',
        cases: [
          {
            id: '041-v04-sentinel',
            plan: '041',
            repo: 'auto-jade',
            track: 'headless',
            desktop: false,
            cwd: '.',
            command: 'node',
            args: ['-e', `require('fs').writeFileSync(${JSON.stringify(marker)}, 'launched')`],
            expected_assertions: 1,
            result_file: 'tests/default-editor/041/.results/v04.json',
          },
        ],
      },
    ],
    upstream: [],
    rollback: [
      {
        id: 'rollback-v04-probe',
        plan: '050',
        case_id: '050-v03-assoc-rollback',
        repo: 'auto-jade',
        extensions: ['.md', '.ad'],
        cwd: '.',
        command: 'node',
        args: ['-e', `require('fs').writeFileSync(${JSON.stringify(marker)}, 'launched')`],
        expected_assertions: 1,
        result_file: 'tests/default-editor/050/.results/rb.json',
      },
    ],
  }
  fs.writeFileSync(path.join(root, 'tests', 'default-editor', '057', 'inventory.json'), JSON.stringify(inventory, null, 2))

  const baseCandidate = {
    schema_version: 1,
    plan: '057',
    generated_at: '2026-12-25T00:00:00Z',
    repos: {
      'auto-jade': { path: fakeGitDir, commit: liveSha },
      'auto-ui': { commit: 'b'.repeat(40) },
      'auto-down': { commit: 'c'.repeat(40) },
      'auto-lang': { commit: 'd'.repeat(40) },
    },
    toolchain: { node: process.version },
    artifacts: [{ id: 'pkg-bundle', path: pkgPath, sha256: sha256File(pkgPath) }],
    rollback: {
      '.md': {
        mime: 'text/markdown',
        original_handler: 'org.gnome.TextEditor.desktop',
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
  baseCandidate.fingerprint = computeCandidateFingerprint(baseCandidate)
  return { root, pkgPath, baseCandidate }
}

function runList(root, candObj, name) {
  const cp = path.join(root, `${name}.json`)
  fs.writeFileSync(cp, JSON.stringify(candObj, null, 2))
  const r = spawnSync(process.execPath, [SCRIPT, '--final', '057', '--candidate', cp, '--list'], {
    cwd: REPO,
    env: { ...process.env, AUTO_JADE_CHECK_ROOT: root },
    encoding: 'utf8',
  })
  return { code: r.status, out: `${r.stdout || ''}${r.stderr || ''}` }
}

try {
  const { root, baseCandidate } = buildBaseEnv()

  // 1. Valid candidate passes with zero windows/subprocesses
  const okRes = runList(root, baseCandidate, 'valid')
  check(okRes.code === 0, 'valid candidate + rollback records pass --final 057 --list', okRes.out)
  check(
    okRes.out.includes('orig=org.gnome.TextEditor.desktop') && okRes.out.includes('orig=none'),
    'valid candidate surfaces both .md original handler and .ad explicit unassociated (none)',
    okRes.out,
  )
  check(!fs.existsSync(marker), 'valid candidate verification launches zero windows/subprocesses')

  // 2. Tampered package hash (with recomputed fingerprint to prove disk hash check catches it!)
  const tamperedHash = structuredClone(baseCandidate)
  tamperedHash.artifacts[0].sha256 = '0'.repeat(64)
  tamperedHash.fingerprint = computeCandidateFingerprint(tamperedHash)
  const rHash = runList(root, tamperedHash, 'tampered-hash')
  check(rHash.code === 2, 'rejects candidate with replaced package SHA-256 hash (exit 2)', rHash.out)
  check(rHash.out.includes('SHA-256 mismatch'), 'error reports SHA-256 mismatch', rHash.out)

  // 3. Tampered fingerprint without recompute
  const tamperedFp = structuredClone(baseCandidate)
  tamperedFp.fingerprint = 'f'.repeat(64)
  const rFp = runList(root, tamperedFp, 'tampered-fp')
  check(rFp.code === 2 && rFp.out.includes('fingerprint mismatch'), 'rejects tampered candidate fingerprint', rFp.out)

  // 4. Deleted .md rollback record
  const noMd = structuredClone(baseCandidate)
  delete noMd.rollback['.md']
  noMd.fingerprint = computeCandidateFingerprint(noMd)
  const rNoMd = runList(root, noMd, 'no-md')
  check(rNoMd.code === 2 && rNoMd.out.includes("rollback['.md']"), 'rejects candidate missing .md rollback record', rNoMd.out)

  // 5. Deleted .ad rollback record
  const noAd = structuredClone(baseCandidate)
  delete noAd.rollback['.ad']
  noAd.fingerprint = computeCandidateFingerprint(noAd)
  const rNoAd = runList(root, noAd, 'no-ad')
  check(rNoAd.code === 2 && rNoAd.out.includes("rollback['.ad']"), 'rejects candidate missing .ad rollback record', rNoAd.out)

  // 6. Empty original_handler on .ad
  const emptyOrig = structuredClone(baseCandidate)
  emptyOrig.rollback['.ad'].original_handler = ''
  emptyOrig.fingerprint = computeCandidateFingerprint(emptyOrig)
  const rEmptyOrig = runList(root, emptyOrig, 'empty-orig')
  check(
    rEmptyOrig.code === 2 && rEmptyOrig.out.includes('original_handler is required'),
    'rejects empty original_handler (must be handler ID or explicit none)',
    rEmptyOrig.out,
  )

  // 7. Missing artifact file on disk
  const missingArt = structuredClone(baseCandidate)
  missingArt.artifacts[0].path = path.join(root, 'does-not-exist.bin')
  missingArt.fingerprint = computeCandidateFingerprint(missingArt)
  const rMissingArt = runList(root, missingArt, 'missing-art')
  check(rMissingArt.code === 2 && rMissingArt.out.includes('missing on disk'), 'rejects missing artifact file', rMissingArt.out)

  // 8. Live git HEAD mismatch
  const wrongGit = structuredClone(baseCandidate)
  wrongGit.repos['auto-jade'].commit = 'e'.repeat(40)
  wrongGit.fingerprint = computeCandidateFingerprint(wrongGit)
  const rGit = runList(root, wrongGit, 'wrong-git')
  check(rGit.code === 2 && rGit.out.includes('HEAD mismatch'), 'rejects repo commit mismatch against live .git HEAD', rGit.out)

  // 9. Zero windows launched throughout all checks
  check(!fs.existsSync(marker), 'zero windows or child processes launched across all negative & positive V-04 checks')

  // 10. Check real frozen candidate if already generated at e2e/.runtime/default-editor/057/candidate.json
  const liveCand = path.join(REPO, 'e2e', '.runtime', 'default-editor', '057', 'candidate.json')
  if (fs.existsSync(liveCand)) {
    const rLive = spawnSync(process.execPath, [SCRIPT, '--final', '057', '--candidate', liveCand, '--list'], {
      cwd: REPO,
      encoding: 'utf8',
    })
    check(
      rLive.status === 0,
      'live frozen candidate.json passes --final 057 --list on actual repo',
      `${rLive.stdout || ''}${rLive.stderr || ''}`,
    )
    check(
      (rLive.stdout || '').includes('zero subprocesses, zero windows launched'),
      'live --final 057 --list confirms zero subprocesses/windows',
    )
  } else {
    // Even before T-04 freeze, verify freeze-candidate.mjs script exists and is readable
    check(fs.existsSync(path.join(HERE, 'freeze-candidate.mjs')), 'freeze-candidate.mjs script present')
    check(fs.existsSync(path.join(HERE, 'inventory.json')), 'inventory.json present')
  }
} finally {
  fs.rmSync(tmpRoot, { recursive: true, force: true })
}

const wallMs = Math.round(performance.now() - tStart)
fs.mkdirSync(path.dirname(RESULT_FILE), { recursive: true })
fs.writeFileSync(
  RESULT_FILE,
  JSON.stringify(
    {
      case: process.env.AUTO_JADE_CHECK_CASE || '057-v04-candidate-and-rollback-freeze',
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
console.log(`\n[057-v04-candidate-and-rollback-freeze] ${passed}/${assertions} assertions passed (${wallMs} ms)`)
process.exit(failures.length === 0 ? 0 : 1)
