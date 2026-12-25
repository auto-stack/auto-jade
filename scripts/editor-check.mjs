#!/usr/bin/env node
// editor-check.mjs — 按计划号定向测试入口（PLAN-041 T-03）+ PLAN-057 受限最终模式。
//
// 两种显式互斥模式（严禁从普通 --plan 模式自动切入 --final）：
//   1. 普通计划定向模式（PLAN-041+）：
//        node scripts/editor-check.mjs --plan NNN [--list | --desktop-only]
//      只运行 tests/default-editor/<NNN>/cases.json 中登记的、归属该计划的用例。
//   2. 受限最终回归模式（PLAN-057 T-01/T-05）：
//        node scripts/editor-check.mjs --final 057 --candidate <path> [--list] [--desktop-only] [--report <path>]
//      启动任何子进程/窗口前，先静态强制校验：
//        - 显式 --final 057 与 --candidate <path>（缺失即拒，exit 2）
//        - 总清单 tests/default-editor/057/inventory.json 完整（无遗漏旧能力锚点/探针/e2e，
//          无重复用例 ID，041-056 各计划 cases.json 无缺项，选择集非空）
//        - 候选清单 candidate.json 完整（指纹自洽、四仓 git HEAD 匹配、全部冻结工件 SHA-256 匹配、
//          .md 与 .ad 双后缀独立回退记录与原处理器齐备）
//      --list 模式零子进程、零窗口，仅输出校验结果与计划执行清单。
//
// 退出码：0 全部通过；1 用例失败/断言或测试数不足；2 参数、总清单或候选校验失败。

import crypto from 'node:crypto'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const REQUIRED_LEGACY_ANCHORS = [
  'scripts/gate.mjs',
  'tests/vm_matrix.mjs',
  'tests/ace_acceptance.py',
  'tests/bench_release_150.mjs',
  'tests/draft_recovery_matrix.mjs',
  'tests/test_061_theme.py',
]

export function canonicalStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return '[' + value.map(canonicalStringify).join(',') + ']'
  const keys = Object.keys(value).sort()
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalStringify(value[k])).join(',') + '}'
}

export function sha256Buffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex')
}

export function sha256File(filePath) {
  return sha256Buffer(fs.readFileSync(filePath))
}

export function computeCandidateFingerprint(candidate) {
  const payload = {
    schema_version: candidate.schema_version,
    plan: candidate.plan,
    repos: candidate.repos,
    toolchain: candidate.toolchain,
    artifacts: candidate.artifacts,
    rollback: candidate.rollback,
  }
  return sha256Buffer(Buffer.from(canonicalStringify(payload), 'utf8'))
}

export function computeArtifactFingerprint(candidate) {
  const upstreamRepos = {}
  if (candidate.repos && typeof candidate.repos === 'object') {
    for (const [k, v] of Object.entries(candidate.repos)) {
      if (k !== 'auto-jade') upstreamRepos[k] = v
    }
  }
  const payload = {
    schema_version: candidate.schema_version,
    plan: candidate.plan,
    upstream_repos: upstreamRepos,
    toolchain: candidate.toolchain,
    artifacts: candidate.artifacts,
    rollback: candidate.rollback,
  }
  return sha256Buffer(Buffer.from(canonicalStringify(payload), 'utf8'))
}

// Pure-Node Git HEAD reader (zero subprocesses spawned).
export function readGitHead(repoDir) {
  const dotGit = path.join(repoDir, '.git')
  if (!fs.existsSync(dotGit)) return null
  let gitDir = dotGit
  const st = fs.statSync(dotGit)
  if (st.isFile()) {
    const content = fs.readFileSync(dotGit, 'utf8').trim()
    const m = /^gitdir:\s*(.+)$/.exec(content)
    if (!m) return null
    gitDir = path.resolve(repoDir, m[1].trim())
  }
  const headPath = path.join(gitDir, 'HEAD')
  if (!fs.existsSync(headPath)) return null
  const head = fs.readFileSync(headPath, 'utf8').trim()
  if (/^[0-9a-f]{40}$/i.test(head)) return head.toLowerCase()
  const refMatch = /^ref:\s*(.+)$/.exec(head)
  if (!refMatch) return null
  const refName = refMatch[1].trim()

  const searchDirs = [gitDir]
  const commonDirFile = path.join(gitDir, 'commondir')
  if (fs.existsSync(commonDirFile)) {
    const rel = fs.readFileSync(commonDirFile, 'utf8').trim()
    if (rel) searchDirs.push(path.resolve(gitDir, rel))
  }
  for (const dir of searchDirs) {
    const loose = path.join(dir, refName)
    if (fs.existsSync(loose)) {
      const sha = fs.readFileSync(loose, 'utf8').trim()
      if (/^[0-9a-f]{40}$/i.test(sha)) return sha.toLowerCase()
    }
    const packed = path.join(dir, 'packed-refs')
    if (fs.existsSync(packed)) {
      for (const line of fs.readFileSync(packed, 'utf8').split(/\r?\n/)) {
        if (!line || line.startsWith('#') || line.startsWith('^')) continue
        const parts = line.trim().split(/\s+/)
        if (parts.length >= 2 && parts[1] === refName && /^[0-9a-f]{40}$/i.test(parts[0])) {
          return parts[0].toLowerCase()
        }
      }
    }
  }
  return null
}

function parseTestCounts(runner, output) {
  if (runner === 'vitest') {
    const clean = output.replace(/\x1b\[[0-9;]*m/g, '')
    const m = /Tests\s+(?:(\d+)\s+failed\s*\|\s*)?(\d+)\s+passed(?:\s*\|\s*(\d+)\s+skipped)?/i.exec(clean)
    if (!m) return { passed: 0, failed: 0, skipped: 0, parsed: false }
    return {
      failed: Number(m[1] || 0),
      passed: Number(m[2] || 0),
      skipped: Number(m[3] || 0),
      parsed: true,
    }
  }
  if (runner === 'cargo-test') {
    let passed = 0
    let failed = 0
    let ignored = 0
    let found = false
    for (const m of output.matchAll(/test result:\s*(\w+)\.\s*(\d+)\s+passed;\s*(\d+)\s+failed;\s*(\d+)\s+ignored/g)) {
      found = true
      passed += Number(m[2])
      failed += Number(m[3])
      ignored += Number(m[4])
    }
    return { passed, failed, skipped: ignored, parsed: found }
  }
  if (runner === 'node-test') {
    const clean = output.replace(/\x1b\[[0-9;]*m/g, '')
    const mp = /pass\s+(\d+)/i.exec(clean)
    const mf = /fail\s+(\d+)/i.exec(clean)
    const ms = /skipped\s+(\d+)/i.exec(clean)
    if (!mp) return { passed: 0, failed: 0, skipped: 0, parsed: false }
    return {
      passed: Number(mp[1]),
      failed: Number(mf ? mf[1] : 0),
      skipped: Number(ms ? ms[1] : 0),
      parsed: true,
    }
  }
  return { passed: 0, failed: 0, skipped: 0, parsed: false }
}

function main() {
  const repoRoot = process.env.AUTO_JADE_CHECK_ROOT
    ? path.resolve(process.env.AUTO_JADE_CHECK_ROOT)
    : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

  const args = process.argv.slice(2)
  const usage = (msg) => {
    console.error(`[editor-check] ${msg}`)
    console.error('usage:')
    console.error('  node scripts/editor-check.mjs --plan NNN [--list | --desktop-only]')
    console.error('  node scripts/editor-check.mjs --final 057 --candidate <path> [--list] [--desktop-only] [--report <path>]')
    process.exit(2)
  }

  let plan = null
  let finalPlan = null
  let candidateArg = null
  let reportArg = null
  let listOnly = false
  let desktopOnly = false

  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (a === '--plan') {
      if (plan !== null) usage('duplicate --plan')
      const v = args[++i]
      if (v === undefined || v.startsWith('--')) usage('--plan requires a plan number')
      if (!/^\d{3}$/.test(v)) usage(`invalid plan number '${v}' (expected 3 digits)`)
      plan = v
    } else if (a === '--final') {
      if (finalPlan !== null) usage('duplicate --final')
      const v = args[++i]
      if (v === undefined || v.startsWith('--')) usage('--final requires a plan number (e.g. 057)')
      if (!/^\d{3}$/.test(v)) usage(`invalid final plan number '${v}' (expected 3 digits)`)
      finalPlan = v
    } else if (a === '--candidate') {
      if (candidateArg !== null) usage('duplicate --candidate')
      const v = args[++i]
      if (v === undefined || v.startsWith('--')) usage('--candidate requires a file path')
      candidateArg = v
    } else if (a === '--report') {
      if (reportArg !== null) usage('duplicate --report')
      const v = args[++i]
      if (v === undefined || v.startsWith('--')) usage('--report requires a file path')
      reportArg = v
    } else if (a === '--list') {
      listOnly = true
    } else if (a === '--desktop-only') {
      desktopOnly = true
    } else {
      usage(`unknown argument '${a}'`)
    }
  }

  if (plan !== null && finalPlan !== null) {
    usage('--plan and --final are mutually exclusive; ordinary --plan mode never enters --final')
  }
  if (plan === null && finalPlan === null) {
    usage('missing required --plan NNN (or restricted --final 057 --candidate <path>)')
  }
  if (plan !== null && (candidateArg !== null || reportArg !== null)) {
    usage('--candidate and --report are only allowed with --final')
  }
  if (finalPlan !== null && candidateArg === null) {
    usage('--final requires explicit --candidate <path>')
  }
  if (listOnly && desktopOnly && plan !== null) {
    usage('--list and --desktop-only are mutually exclusive')
  }

  if (finalPlan !== null) {
    runFinalMode({ repoRoot, finalPlan, candidateArg, reportArg, listOnly, desktopOnly, usage })
    return
  }

  runPlanMode({ repoRoot, plan, listOnly, desktopOnly, usage })
}

function runPlanMode({ repoRoot, plan, listOnly, desktopOnly, usage }) {
  const manifestPath = path.join(repoRoot, 'tests', 'default-editor', plan, 'cases.json')
  if (!fs.existsSync(manifestPath)) usage(`manifest not found: ${manifestPath}`)

  let manifest
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
  } catch (e) {
    usage(`manifest is not valid JSON: ${e.message}`)
  }
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    usage('manifest must be a JSON object')
  }
  if (String(manifest.plan) !== plan) {
    usage(`manifest belongs to plan '${manifest.plan}', not '${plan}' (cross-plan manifest rejected)`)
  }
  if (!Array.isArray(manifest.cases) || manifest.cases.length === 0) {
    usage(`manifest has no cases: ${manifestPath}`)
  }

  const seen = new Set()
  for (const [idx, c] of manifest.cases.entries()) {
    const where = `cases[${idx}]`
    if (!c || typeof c !== 'object') usage(`${where} must be an object`)
    for (const key of ['id', 'plan', 'repo', 'case', 'track', 'command', 'result_file']) {
      if (typeof c[key] !== 'string' || c[key].trim() === '') usage(`${where}.${key} is required`)
    }
    if (c.plan !== plan) {
      usage(`${where} (${c.id}) belongs to plan '${c.plan}', not '${plan}' — foreign case rejected before launch`)
    }
    if (c.foreign === true) usage(`${where} (${c.id}) is marked foreign — rejected before launch`)
    if (seen.has(c.id)) usage(`duplicate case id '${c.id}'`)
    seen.add(c.id)
    if (typeof c.desktop !== 'boolean') usage(`${where}.desktop must be boolean`)
    if (!Number.isInteger(c.expected_assertions) || c.expected_assertions < 1) {
      usage(`${where}.expected_assertions must be an integer >= 1`)
    }
    if (!Array.isArray(c.args) || c.args.some((a) => typeof a !== 'string')) {
      usage(`${where}.args must be an array of strings`)
    }
  }

  const selected = listOnly
    ? manifest.cases
    : manifest.cases.filter((c) => (desktopOnly ? c.desktop === true : c.desktop === false))
  if (selected.length === 0) {
    usage(
      desktopOnly
        ? `no desktop cases selected for plan ${plan}`
        : `no headless cases selected for plan ${plan}`,
    )
  }

  const describe = (c) =>
    `${c.id}  [${c.track}${c.desktop ? ', desktop' : ', headless'}]  ` +
    `${c.command} ${c.args.join(' ')}  (expect >=${c.expected_assertions} assertions)`

  if (listOnly) {
    console.log(`[editor-check] plan ${plan}: ${selected.length} case(s) in manifest`)
    for (const c of selected) console.log(`  ${describe(c)}`)
    process.exit(0)
  }

  console.log(`[editor-check] plan ${plan}: running ${selected.length} ${desktopOnly ? 'desktop' : 'headless'} case(s)`)
  let failed = 0
  for (const c of selected) {
    console.log(`\n=== [editor-check] ${describe(c)} ===`)
    const res = executeRegisteredCase(repoRoot, plan, c, { inheritStdio: true })
    if (!res.ok) {
      console.error(`[editor-check] FAIL ${c.id}: ${res.error}`)
      failed++
    } else {
      console.log(`[editor-check] PASS ${c.id}: ${res.passed}/${res.assertions} assertions`)
    }
  }

  console.log(`\n[editor-check] plan ${plan}: ${selected.length - failed}/${selected.length} case(s) passed`)
  process.exit(failed === 0 ? 0 : 1)
}

function executeRegisteredCase(repoRoot, expectedPlan, c, { inheritStdio = true } = {}) {
  const start = Date.now()
  const resultPath = path.resolve(repoRoot, c.result_file)
  fs.rmSync(resultPath, { force: true })
  const cwd = path.resolve(repoRoot, c.cwd || '.')
  if (!fs.existsSync(cwd)) {
    return { ok: false, error: `cwd missing: ${cwd}`, duration_ms: Date.now() - start, output: '' }
  }
  const command = c.command === 'node' ? process.execPath : c.command
  const r = spawnSync(command, c.args, {
    cwd,
    stdio: inheritStdio ? 'inherit' : 'pipe',
    encoding: inheritStdio ? undefined : 'utf8',
    shell: false,
    env: {
      ...process.env,
      AUTO_JADE_CHECK_PLAN: expectedPlan,
      AUTO_JADE_CHECK_CASE: c.id,
    },
  })
  const output = inheritStdio ? '' : `${r.stdout || ''}${r.stderr ? '\n' + r.stderr : ''}`
  const duration_ms = Date.now() - start
  if (r.error) return { ok: false, error: `spawn failed: ${r.error.message}`, duration_ms, output }
  if (r.status !== 0) return { ok: false, error: `child exited with ${r.status}`, duration_ms, output }
  if (!fs.existsSync(resultPath)) {
    return { ok: false, error: `result file missing: ${c.result_file}`, duration_ms, output }
  }
  let result
  try {
    result = JSON.parse(fs.readFileSync(resultPath, 'utf8'))
  } catch (e) {
    return { ok: false, error: `result file is not valid JSON: ${e.message}`, duration_ms, output }
  }
  if (result.case !== c.id) {
    return { ok: false, error: `result case id '${result.case}' does not match selected case`, duration_ms, output }
  }
  if (String(result.plan) !== expectedPlan) {
    return { ok: false, error: `result plan '${result.plan}' does not match '${expectedPlan}'`, duration_ms, output }
  }
  if (!Number.isInteger(result.assertions) || !Number.isInteger(result.passed)) {
    return { ok: false, error: 'result assertions/passed must be integers', duration_ms, output }
  }
  if (result.assertions === 0) {
    return { ok: false, error: 'zero assertions recorded', duration_ms, output }
  }
  if (result.assertions < c.expected_assertions) {
    return {
      ok: false,
      error: `assertions ${result.assertions} < expected ${c.expected_assertions}`,
      duration_ms,
      output,
      assertions: result.assertions,
      passed: result.passed,
    }
  }
  if (result.passed !== result.assertions) {
    return {
      ok: false,
      error: `passed ${result.passed}/${result.assertions}`,
      duration_ms,
      output,
      assertions: result.assertions,
      passed: result.passed,
    }
  }
  return { ok: true, assertions: result.assertions, passed: result.passed, duration_ms, output, raw: result }
}

function validateFinalInventory(repoRoot, finalPlan, usage) {
  const invPath = path.join(repoRoot, 'tests', 'default-editor', finalPlan, 'inventory.json')
  if (!fs.existsSync(invPath)) {
    usage(`final inventory not found: ${invPath} (only PLAN-057 final mode is authorized)`)
  }
  let inv
  try {
    inv = JSON.parse(fs.readFileSync(invPath, 'utf8'))
  } catch (e) {
    usage(`final inventory is not valid JSON: ${e.message}`)
  }
  if (!inv || typeof inv !== 'object' || Array.isArray(inv)) usage('inventory must be a JSON object')
  if (String(inv.plan) !== finalPlan || inv.final_mode !== true) {
    usage(`inventory at ${invPath} is not authorized for --final ${finalPlan}`)
  }
  for (const field of ['legacy', 'plans', 'upstream', 'rollback']) {
    if (!Array.isArray(inv[field])) usage(`inventory.${field} must be an array`)
  }

  const seenIds = new Set()
  const claimId = (id, where) => {
    if (typeof id !== 'string' || id.trim() === '') usage(`${where}: missing non-empty id`)
    if (seenIds.has(id)) usage(`duplicate inventory id '${id}' at ${where}`)
    seenIds.add(id)
  }

  // 1. Legacy reconciliation validation (no missing anchors, probes, or e2e specs)
  const legacyPaths = new Set()
  const validStatuses = new Set(['runnable', 'migrated', 'retired-vm'])
  for (const [idx, entry] of inv.legacy.entries()) {
    const where = `inventory.legacy[${idx}]`
    if (!entry || typeof entry !== 'object') usage(`${where} must be an object`)
    claimId(entry.id, where)
    if (typeof entry.path !== 'string' || entry.path.trim() === '') usage(`${where}.path is required`)
    if (!validStatuses.has(entry.status)) {
      usage(`${where}.status '${entry.status}' must be one of runnable|migrated|retired-vm`)
    }
    if (typeof entry.owner_repo !== 'string' || entry.owner_repo.trim() === '') {
      usage(`${where}.owner_repo is required`)
    }
    if (
      (typeof entry.superseding_mapping !== 'string' || entry.superseding_mapping.trim() === '') &&
      (!Array.isArray(entry.superseding_mapping) || entry.superseding_mapping.length === 0)
    ) {
      usage(`${where}.superseding_mapping is required`)
    }
    if (entry.status === 'runnable') {
      if (typeof entry.command !== 'string' || entry.command.trim() === '') {
        usage(`${where}: runnable legacy entry requires command`)
      }
      if (!Array.isArray(entry.args)) usage(`${where}: runnable legacy entry requires args array`)
    }
    legacyPaths.add(entry.path.replace(/\\/g, '/'))
  }

  // Check required legacy anchors (if inventory declares custom required_legacy_anchors, enforce union or defaults)
  const requiredAnchors = Array.isArray(inv.required_legacy_anchors)
    ? inv.required_legacy_anchors
    : REQUIRED_LEGACY_ANCHORS
  for (const anchor of requiredAnchors) {
    if (!legacyPaths.has(anchor)) {
      usage(`missing required legacy entry '${anchor}' in inventory.legacy`)
    }
  }
  // Discover actual tests/probe_*.mjs and e2e/*.spec.ts files in repoRoot and ensure none are omitted
  const testsDir = path.join(repoRoot, 'tests')
  if (fs.existsSync(testsDir)) {
    for (const name of fs.readdirSync(testsDir)) {
      if (/^probe_.*\.mjs$/.test(name)) {
        const rel = `tests/${name}`
        if (!legacyPaths.has(rel)) {
          usage(`missing discovered legacy probe '${rel}' in inventory.legacy`)
        }
      }
    }
  }
  const e2eDir = path.join(repoRoot, 'e2e')
  if (fs.existsSync(e2eDir)) {
    for (const name of fs.readdirSync(e2eDir)) {
      if (name.endsWith('.spec.ts')) {
        const rel = `e2e/${name}`
        if (!legacyPaths.has(rel)) {
          usage(`missing discovered legacy e2e spec '${rel}' in inventory.legacy`)
        }
      }
    }
  }

  // 2. Plans (041-056+) validation + cross-check with live cases.json files
  const planCases = []
  const seenPlanNumbers = new Set()
  for (const [pIdx, pEntry] of inv.plans.entries()) {
    const pWhere = `inventory.plans[${pIdx}]`
    if (!pEntry || typeof pEntry !== 'object') usage(`${pWhere} must be an object`)
    if (typeof pEntry.plan !== 'string' || !/^\d{3}$/.test(pEntry.plan)) {
      usage(`${pWhere}.plan must be a 3-digit plan string`)
    }
    if (seenPlanNumbers.has(pEntry.plan)) usage(`duplicate plan entry '${pEntry.plan}' in inventory.plans`)
    seenPlanNumbers.add(pEntry.plan)
    if (!Array.isArray(pEntry.cases) || pEntry.cases.length === 0) {
      usage(`${pWhere} (plan ${pEntry.plan}) must have a non-empty cases array`)
    }
    const invCaseIdsForPlan = new Set()
    for (const [cIdx, c] of pEntry.cases.entries()) {
      const cWhere = `${pWhere}.cases[${cIdx}]`
      if (!c || typeof c !== 'object') usage(`${cWhere} must be an object`)
      claimId(c.id, cWhere)
      if (c.plan !== pEntry.plan) usage(`${cWhere}.plan '${c.plan}' != '${pEntry.plan}'`)
      for (const k of ['repo', 'track', 'command', 'result_file']) {
        if (typeof c[k] !== 'string' || c[k].trim() === '') usage(`${cWhere}.${k} is required`)
      }
      if (typeof c.desktop !== 'boolean') usage(`${cWhere}.desktop must be boolean`)
      if (!Number.isInteger(c.expected_assertions) || c.expected_assertions < 1) {
        usage(`${cWhere}.expected_assertions must be an integer >= 1`)
      }
      if (!Array.isArray(c.args) || c.args.some((x) => typeof x !== 'string')) {
        usage(`${cWhere}.args must be an array of strings`)
      }
      invCaseIdsForPlan.add(c.id)
      planCases.push(c)
    }

    // Cross-check against tests/default-editor/<plan>/cases.json if present
    const liveCasesPath = path.join(repoRoot, 'tests', 'default-editor', pEntry.plan, 'cases.json')
    if (fs.existsSync(liveCasesPath)) {
      let liveManifest
      try {
        liveManifest = JSON.parse(fs.readFileSync(liveCasesPath, 'utf8'))
      } catch (e) {
        usage(`failed reading ${liveCasesPath}: ${e.message}`)
      }
      for (const lc of liveManifest.cases || []) {
        if (!invCaseIdsForPlan.has(lc.id)) {
          usage(`inventory.plans (${pEntry.plan}) omits live registered case '${lc.id}' from ${liveCasesPath}`)
        }
      }
    }
  }

  // 3. Upstream suites validation
  const validRunners = new Set(['vitest', 'cargo-test', 'node-test', 'script'])
  for (const [idx, u] of inv.upstream.entries()) {
    const where = `inventory.upstream[${idx}]`
    if (!u || typeof u !== 'object') usage(`${where} must be an object`)
    claimId(u.id, where)
    for (const k of ['repo', 'title', 'command', 'cwd', 'runner']) {
      if (typeof u[k] !== 'string' || u[k].trim() === '') usage(`${where}.${k} is required`)
    }
    if (!validRunners.has(u.runner)) usage(`${where}.runner '${u.runner}' invalid`)
    if (!Array.isArray(u.args) || u.args.some((x) => typeof x !== 'string')) {
      usage(`${where}.args must be an array of strings`)
    }
    if (!Number.isInteger(u.expected_min_tests) || u.expected_min_tests < 1) {
      usage(`${where}.expected_min_tests must be an integer >= 1`)
    }
  }

  // 4. Rollback probes validation
  const rollbackExts = new Set()
  for (const [idx, rb] of inv.rollback.entries()) {
    const where = `inventory.rollback[${idx}]`
    if (!rb || typeof rb !== 'object') usage(`${where} must be an object`)
    claimId(rb.id, where)
    if (!Array.isArray(rb.extensions) || rb.extensions.length === 0) {
      usage(`${where}.extensions must list covered extensions`)
    }
    for (const ext of rb.extensions) rollbackExts.add(ext)
    if (typeof rb.command !== 'string' || rb.command.trim() === '') usage(`${where}.command is required`)
    if (!Array.isArray(rb.args)) usage(`${where}.args must be an array`)
    if (typeof rb.result_file !== 'string' || rb.result_file.trim() === '') usage(`${where}.result_file is required`)
    if (!Number.isInteger(rb.expected_assertions) || rb.expected_assertions < 1) {
      usage(`${where}.expected_assertions must be >= 1`)
    }
  }
  for (const ext of ['.md', '.ad']) {
    if (!rollbackExts.has(ext)) {
      usage(`inventory.rollback missing coverage for required extension '${ext}'`)
    }
  }

  return { invPath, inv, planCases }
}

function validateCandidate(repoRoot, finalPlan, candidateArg, usage) {
  const candidatePath = path.isAbsolute(candidateArg)
    ? candidateArg
    : path.resolve(repoRoot, candidateArg)
  if (!fs.existsSync(candidatePath)) {
    usage(`candidate manifest not found: ${candidatePath}`)
  }
  let cand
  try {
    cand = JSON.parse(fs.readFileSync(candidatePath, 'utf8'))
  } catch (e) {
    usage(`candidate manifest is not valid JSON: ${e.message}`)
  }
  if (!cand || typeof cand !== 'object' || Array.isArray(cand)) {
    usage('candidate manifest must be a JSON object')
  }
  if (String(cand.plan) !== finalPlan) {
    usage(`candidate belongs to plan '${cand.plan}', not '${finalPlan}'`)
  }
  if (typeof cand.fingerprint !== 'string' || !/^[0-9a-f]{64}$/i.test(cand.fingerprint)) {
    usage('candidate.fingerprint must be a 64-hex SHA-256 string')
  }
  const expectedFp = computeCandidateFingerprint(cand)
  if (cand.fingerprint.toLowerCase() !== expectedFp.toLowerCase()) {
    usage(`candidate.fingerprint mismatch (file=${cand.fingerprint}, computed=${expectedFp}) — candidate manifest was modified/tampered`)
  }

  // Validate required 4 repos
  if (!cand.repos || typeof cand.repos !== 'object') usage('candidate.repos is required')
  for (const repoName of ['auto-jade', 'auto-ui', 'auto-down', 'auto-lang']) {
    const r = cand.repos[repoName]
    if (!r || typeof r !== 'object') usage(`candidate.repos.${repoName} is required`)
    if (typeof r.commit !== 'string' || !/^[0-9a-f]{40}$/i.test(r.commit)) {
      usage(`candidate.repos.${repoName}.commit must be a 40-hex git SHA`)
    }
    if (r.path) {
      const resolved = path.isAbsolute(r.path) ? r.path : path.resolve(repoRoot, r.path)
      const liveHead = readGitHead(resolved)
      if (liveHead !== null && liveHead.toLowerCase() !== r.commit.toLowerCase()) {
        usage(`repo '${repoName}' HEAD mismatch: candidate=${r.commit}, live=${liveHead} — re-freeze candidate before final run`)
      }
    }
  }

  // Validate frozen artifact hashes against live files on disk
  if (!Array.isArray(cand.artifacts) || cand.artifacts.length === 0) {
    usage('candidate.artifacts must be a non-empty array of hashed artifacts')
  }
  for (const [idx, art] of cand.artifacts.entries()) {
    const where = `candidate.artifacts[${idx}]`
    if (!art || typeof art !== 'object') usage(`${where} must be an object`)
    if (typeof art.id !== 'string' || art.id.trim() === '') usage(`${where}.id is required`)
    if (typeof art.path !== 'string' || art.path.trim() === '') usage(`${where}.path is required`)
    if (typeof art.sha256 !== 'string' || !/^[0-9a-f]{64}$/i.test(art.sha256)) {
      usage(`${where}.sha256 must be a 64-hex SHA-256 string`)
    }
    const resolved = path.isAbsolute(art.path) ? art.path : path.resolve(repoRoot, art.path)
    if (!fs.existsSync(resolved)) {
      usage(`frozen artifact '${art.id}' missing on disk: ${resolved}`)
    }
    const liveHash = sha256File(resolved)
    if (liveHash.toLowerCase() !== art.sha256.toLowerCase()) {
      usage(`frozen artifact '${art.id}' SHA-256 mismatch: candidate=${art.sha256}, live=${liveHash} (${resolved})`)
    }
  }

  // Validate per-extension rollback records (.md AND .ad MUST both exist and be complete)
  if (!cand.rollback || typeof cand.rollback !== 'object' || Array.isArray(cand.rollback)) {
    usage('candidate.rollback is required and must cover both .md and .ad')
  }
  const expectedMimes = { '.md': 'text/markdown', '.ad': 'text/x-autodown' }
  for (const ext of ['.md', '.ad']) {
    const rec = cand.rollback[ext]
    if (!rec || typeof rec !== 'object') {
      usage(`candidate.rollback['${ext}'] is missing — rollback record required for both .md and .ad`)
    }
    if (rec.mime !== expectedMimes[ext]) {
      usage(`candidate.rollback['${ext}'].mime must be '${expectedMimes[ext]}', got '${rec.mime}'`)
    }
    if (typeof rec.original_handler !== 'string' || rec.original_handler.trim() === '') {
      usage(`candidate.rollback['${ext}'].original_handler is required (desktop/app id or explicit 'none')`)
    }
    if (typeof rec.rollback_cmd !== 'string' || rec.rollback_cmd.trim() === '') {
      usage(`candidate.rollback['${ext}'].rollback_cmd is required`)
    }
    if (typeof rec.verified_by !== 'string' || rec.verified_by.trim() === '') {
      usage(`candidate.rollback['${ext}'].verified_by is required`)
    }
    if (typeof rec.isolated_verified !== 'boolean') {
      usage(`candidate.rollback['${ext}'].isolated_verified must be boolean`)
    }
  }

  return { candidatePath, cand }
}

function runFinalMode({ repoRoot, finalPlan, candidateArg, reportArg, listOnly, desktopOnly, usage }) {
  const { invPath, inv, planCases } = validateFinalInventory(repoRoot, finalPlan, usage)
  const { candidatePath, cand } = validateCandidate(repoRoot, finalPlan, candidateArg, usage)

  const runnableLegacy = inv.legacy.filter((l) => l.status === 'runnable')
  const migratedLegacy = inv.legacy.filter((l) => l.status === 'migrated')
  const retiredLegacy = inv.legacy.filter((l) => l.status === 'retired-vm')

  const headlessPlanCases = planCases.filter((c) => !c.desktop)
  const desktopPlanCases = planCases.filter((c) => c.desktop)

  const selectedPlanCases = desktopOnly ? desktopPlanCases : headlessPlanCases
  const selectedUpstream = desktopOnly ? [] : inv.upstream
  const selectedLegacy = desktopOnly ? [] : runnableLegacy
  const selectedRollback = desktopOnly ? [] : inv.rollback

  const totalRunnable =
    selectedPlanCases.length + selectedUpstream.length + selectedLegacy.length + selectedRollback.length
  if (totalRunnable === 0) {
    usage(`empty selection in --final ${finalPlan} mode (desktopOnly=${desktopOnly}) — rejected before launch`)
  }

  if (listOnly) {
    console.log(`[editor-check] FINAL ${finalPlan} --list VALIDATED (zero subprocesses, zero windows launched)`)
    console.log(`  inventory:   ${invPath}`)
    console.log(`  candidate:   ${candidatePath}`)
    console.log(`  fingerprint: ${cand.fingerprint}`)
    console.log(`  repos:       ${Object.entries(cand.repos).map(([k, v]) => `${k}@${v.commit.slice(0, 8)}`).join(', ')}`)
    console.log(`  artifacts:   ${cand.artifacts.length} verified SHA-256 artifact(s)`)
    console.log(`  rollback:    .md(orig=${cand.rollback['.md'].original_handler}), .ad(orig=${cand.rollback['.ad'].original_handler})`)
    console.log(`  legacy:      total=${inv.legacy.length} (runnable=${runnableLegacy.length}, migrated=${migratedLegacy.length}, retired-vm=${retiredLegacy.length})`)
    console.log(`  plans:       total=${planCases.length} (headless=${headlessPlanCases.length}, desktop=${desktopPlanCases.length})`)
    console.log(`  upstream:    ${inv.upstream.length} suite(s)`)
    console.log(`  rollback_probes: ${inv.rollback.length}`)
    console.log('\n[planned execution items]')
    for (const c of selectedPlanCases) {
      console.log(`  [plan:${c.plan}] ${c.id} (${c.desktop ? 'desktop' : 'headless'}, expect >=${c.expected_assertions})`)
    }
    for (const l of selectedLegacy) {
      console.log(`  [legacy] ${l.id} (${l.command} ${l.args.join(' ')})`)
    }
    for (const u of selectedUpstream) {
      console.log(`  [upstream:${u.repo}] ${u.id} (runner=${u.runner}, expect >=${u.expected_min_tests})`)
    }
    for (const rb of selectedRollback) {
      console.log(`  [rollback] ${rb.id} (exts=${rb.extensions.join(',')}, expect >=${rb.expected_assertions})`)
    }
    if (!desktopOnly && desktopPlanCases.length > 0) {
      console.log(`\n[deferred desktop-only items (${desktopPlanCases.length}) — recorded as skipped in headless final run]`)
      for (const c of desktopPlanCases) {
        console.log(`  [desktop-skip:${c.plan}] ${c.id}`)
      }
    }
    process.exit(0)
  }

  const reportPath = reportArg
    ? path.resolve(reportArg)
    : path.join(repoRoot, 'e2e', '.runtime', 'default-editor', finalPlan, 'final-run.json')
  const logsDir = path.join(path.dirname(reportPath), 'logs')
  fs.mkdirSync(logsDir, { recursive: true })

  console.log(`[editor-check] FINAL ${finalPlan} EXECUTION STARTING`)
  console.log(`  candidate:   ${candidatePath}`)
  console.log(`  fingerprint: ${cand.fingerprint}`)
  console.log(`  report:      ${reportPath}`)

  const items = []
  const startedAt = new Date().toISOString()
  let totalFailed = 0

  // 1. Execute selected plan cases
  for (const c of selectedPlanCases) {
    process.stdout.write(`  [plan:${c.plan}] ${c.id} ... `)
    const res = executeRegisteredCase(repoRoot, c.plan, c, { inheritStdio: false })
    const logFile = path.join(logsDir, `plan-${c.id}.log`)
    fs.writeFileSync(logFile, res.output || '', 'utf8')
    if (res.ok) {
      console.log(`PASS (${res.passed}/${res.assertions} assertions, ${res.duration_ms} ms)`)
      items.push({
        id: c.id,
        category: c.desktop ? 'plan_desktop' : 'plan_headless',
        plan: c.plan,
        repo: c.repo,
        track: c.track,
        status: 'passed',
        expected: c.expected_assertions,
        assertions: res.assertions,
        passed: res.passed,
        duration_ms: res.duration_ms,
        log_file: logFile,
      })
    } else {
      totalFailed++
      console.log(`FAIL (${res.error}, ${res.duration_ms} ms)`)
      items.push({
        id: c.id,
        category: c.desktop ? 'plan_desktop' : 'plan_headless',
        plan: c.plan,
        repo: c.repo,
        track: c.track,
        status: 'failed',
        expected: c.expected_assertions,
        assertions: res.assertions ?? 0,
        passed: res.passed ?? 0,
        duration_ms: res.duration_ms,
        error: res.error,
        log_file: logFile,
      })
    }
  }

  // Record deferred desktop-only plan cases explicitly as skipped with reason
  if (!desktopOnly) {
    for (const c of desktopPlanCases) {
      items.push({
        id: c.id,
        category: 'plan_desktop',
        plan: c.plan,
        repo: c.repo,
        track: c.track,
        status: 'skipped',
        expected: c.expected_assertions,
        assertions: 0,
        passed: 0,
        duration_ms: 0,
        skip_reason: 'desktop-only: requires dedicated physical X11/Windows desktop session (not executed in headless --final pass)',
      })
    }
  }

  // 2. Execute runnable legacy items (if any)
  for (const l of selectedLegacy) {
    process.stdout.write(`  [legacy] ${l.id} ... `)
    const t0 = Date.now()
    const cwd = path.resolve(repoRoot, l.cwd || '.')
    const cmd = l.command === 'node' ? process.execPath : l.command
    const r = spawnSync(cmd, l.args, { cwd, encoding: 'utf8', env: process.env, shell: false })
    const duration_ms = Date.now() - t0
    const output = `${r.stdout || ''}${r.stderr ? '\n' + r.stderr : ''}`
    const logFile = path.join(logsDir, `legacy-${l.id.replace(/[^a-zA-Z0-9._-]/g, '_')}.log`)
    fs.writeFileSync(logFile, output, 'utf8')
    const ok = !r.error && r.status === 0
    if (!ok) totalFailed++
    console.log(ok ? `PASS (${duration_ms} ms)` : `FAIL (exit ${r.status}, ${duration_ms} ms)`)
    items.push({
      id: l.id,
      category: 'legacy_runnable',
      repo: l.owner_repo,
      status: ok ? 'passed' : 'failed',
      duration_ms,
      error: ok ? undefined : (r.error ? r.error.message : `exit ${r.status}`),
      log_file: logFile,
    })
  }

  // 3. Execute upstream suites
  for (const u of selectedUpstream) {
    process.stdout.write(`  [upstream:${u.repo}] ${u.id} ... `)
    const t0 = Date.now()
    const cwd = path.resolve(repoRoot, u.cwd)
    const cmd = u.command === 'node' ? process.execPath : u.command
    const extraEnv = u.env ? Object.fromEntries(
      Object.entries(u.env).map(([k, v]) => [k, String(v).replace(/\$\{REPO_ROOT\}/g, repoRoot)])
    ) : {}
    const r = spawnSync(cmd, u.args, {
      cwd,
      encoding: 'utf8',
      env: { ...process.env, ...extraEnv },
      shell: false,
      maxBuffer: 64 * 1024 * 1024,
    })
    const duration_ms = Date.now() - t0
    const output = `${r.stdout || ''}${r.stderr ? '\n' + r.stderr : ''}`
    const logFile = path.join(logsDir, `upstream-${u.id}.log`)
    fs.writeFileSync(logFile, output, 'utf8')

    let ok = !r.error && r.status === 0
    let error = r.error ? r.error.message : (r.status !== 0 ? `exit ${r.status}` : undefined)
    let counts = { passed: 0, failed: 0, skipped: 0, parsed: false }
    if (u.runner === 'vitest' || u.runner === 'cargo-test' || u.runner === 'node-test') {
      counts = parseTestCounts(u.runner, output)
      if (ok && (!counts.parsed || counts.passed < u.expected_min_tests || counts.failed > 0)) {
        ok = false
        error = `test count check failed: parsed=${counts.parsed}, passed=${counts.passed}, failed=${counts.failed}, expected_min=${u.expected_min_tests}`
      }
    }
    if (!ok) totalFailed++
    console.log(
      ok
        ? `PASS (${counts.passed} tests passed${counts.skipped ? `, ${counts.skipped} skipped` : ''}, ${duration_ms} ms)`
        : `FAIL (${error}, ${duration_ms} ms)`,
    )
    items.push({
      id: u.id,
      category: 'upstream',
      repo: u.repo,
      title: u.title,
      runner: u.runner,
      status: ok ? 'passed' : 'failed',
      expected: u.expected_min_tests,
      passed: counts.passed,
      failed_tests: counts.failed,
      skipped_tests: counts.skipped,
      duration_ms,
      error,
      log_file: logFile,
    })
  }

  // 4. Execute rollback probes
  for (const rb of selectedRollback) {
    process.stdout.write(`  [rollback] ${rb.id} ... `)
    const res = executeRegisteredCase(
      repoRoot,
      rb.plan || '050',
      {
        id: rb.case_id || rb.id,
        plan: rb.plan || '050',
        repo: rb.repo || 'auto-jade',
        track: 'rollback',
        desktop: false,
        cwd: rb.cwd || '.',
        command: rb.command,
        args: rb.args,
        expected_assertions: rb.expected_assertions,
        result_file: rb.result_file,
      },
      { inheritStdio: false },
    )
    const logFile = path.join(logsDir, `rollback-${rb.id}.log`)
    fs.writeFileSync(logFile, res.output || '', 'utf8')
    if (res.ok) {
      console.log(`PASS (${res.passed}/${res.assertions} assertions, ${res.duration_ms} ms)`)
      items.push({
        id: rb.id,
        category: 'rollback',
        repo: rb.repo || 'auto-jade',
        extensions: rb.extensions,
        status: 'passed',
        expected: rb.expected_assertions,
        assertions: res.assertions,
        passed: res.passed,
        duration_ms: res.duration_ms,
        log_file: logFile,
      })
    } else {
      totalFailed++
      console.log(`FAIL (${res.error}, ${res.duration_ms} ms)`)
      items.push({
        id: rb.id,
        category: 'rollback',
        repo: rb.repo || 'auto-jade',
        extensions: rb.extensions,
        status: 'failed',
        expected: rb.expected_assertions,
        assertions: res.assertions ?? 0,
        passed: res.passed ?? 0,
        duration_ms: res.duration_ms,
        error: res.error,
        log_file: logFile,
      })
    }
  }

  const countBy = (cat) => {
    const subset = items.filter((x) => x.category === cat)
    return {
      expected: subset.length,
      executed: subset.filter((x) => x.status !== 'skipped').length,
      passed: subset.filter((x) => x.status === 'passed').length,
      failed: subset.filter((x) => x.status === 'failed').length,
      skipped: subset.filter((x) => x.status === 'skipped').length,
    }
  }

  const report = {
    schema_version: 1,
    plan: finalPlan,
    mode: desktopOnly ? 'final-desktop-only' : 'final-headless',
    started_at: startedAt,
    finished_at: new Date().toISOString(),
    candidate_path: candidatePath,
    candidate_fingerprint: cand.fingerprint,
    repos: cand.repos,
    rollback_baseline: cand.rollback,
    legacy_reconciliation: {
      total: inv.legacy.length,
      runnable: runnableLegacy.length,
      migrated: migratedLegacy.length,
      retired_vm: retiredLegacy.length,
    },
    summary: {
      plan_headless: countBy('plan_headless'),
      plan_desktop: countBy('plan_desktop'),
      legacy_runnable: countBy('legacy_runnable'),
      upstream: countBy('upstream'),
      rollback: countBy('rollback'),
      total_expected: items.length,
      total_executed: items.filter((x) => x.status !== 'skipped').length,
      total_passed: items.filter((x) => x.status === 'passed').length,
      total_failed: totalFailed,
      total_skipped: items.filter((x) => x.status === 'skipped').length,
    },
    items,
  }

  fs.mkdirSync(path.dirname(reportPath), { recursive: true })
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf8')

  console.log(`\n[editor-check] FINAL ${finalPlan} SUMMARY:`)
  console.log(`  executed=${report.summary.total_executed}/${report.summary.total_expected}, passed=${report.summary.total_passed}, failed=${report.summary.total_failed}, skipped=${report.summary.total_skipped}`)
  console.log(`  report written to: ${reportPath}`)
  process.exit(totalFailed === 0 ? 0 : 1)
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) main()
