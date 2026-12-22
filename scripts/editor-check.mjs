#!/usr/bin/env node
// editor-check.mjs — 按计划号定向测试入口（PLAN-041 T-03）。
//
// 只运行 tests/default-editor/<NNN>/cases.json 中登记的、归属该计划的用例。
// 与历史全量入口 scripts/gate.mjs 完全分离：本脚本不调用 gate、vm_matrix、
// 完整 e2e 或任何未在清单登记的子命令。
//
// 用法：
//   node scripts/editor-check.mjs --plan 041 --list       只列清单，不启动子进程
//   node scripts/editor-check.mjs --plan 041              跑无头项（desktop: false）
//   node scripts/editor-check.mjs --plan 041 --desktop-only  只跑真机桌面项
//
// 退出码：0 全部通过；1 用例失败/断言不足；2 参数或清单校验失败。
//
// 清单条目字段（至少）：
//   id, plan, repo, case, track, desktop, cwd, command, args,
//   expected_assertions, result_file
// 子进程必须把结果写到 result_file（JSON）：
//   { "case": "<id>", "plan": "<NNN>", "assertions": <int>, "passed": <int> }
// 子进程退出非零、结果缺失/用例号不符、断言数不足或为零，均返回非零。

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = process.env.AUTO_JADE_CHECK_ROOT
  ? path.resolve(process.env.AUTO_JADE_CHECK_ROOT)
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const args = process.argv.slice(2)
const usage = (msg) => {
  console.error(`[editor-check] ${msg}`)
  console.error('usage: node scripts/editor-check.mjs --plan NNN [--list | --desktop-only]')
  process.exit(2)
}

let plan = null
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
  } else if (a === '--list') {
    listOnly = true
  } else if (a === '--desktop-only') {
    desktopOnly = true
  } else {
    usage(`unknown argument '${a}'`)
  }
}
if (plan === null) usage('missing required --plan NNN')
if (listOnly && desktopOnly) usage('--list and --desktop-only are mutually exclusive')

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

// Validate every entry BEFORE any subprocess starts: a foreign/plan-mixed or
// malformed entry rejects the whole selection.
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
  const resultPath = path.resolve(repoRoot, c.result_file)
  fs.rmSync(resultPath, { force: true })
  const cwd = path.resolve(repoRoot, c.cwd || '.')
  if (!fs.existsSync(cwd)) {
    console.error(`[editor-check] FAIL ${c.id}: cwd missing: ${cwd}`)
    failed++
    continue
  }
  const command = c.command === 'node' ? process.execPath : c.command
  const r = spawnSync(command, c.args, {
    cwd,
    stdio: 'inherit',
    shell: false,
    env: {
      ...process.env,
      AUTO_JADE_CHECK_PLAN: plan,
      AUTO_JADE_CHECK_CASE: c.id,
    },
  })
  if (r.error) {
    console.error(`[editor-check] FAIL ${c.id}: spawn failed: ${r.error.message}`)
    failed++
    continue
  }
  if (r.status !== 0) {
    console.error(`[editor-check] FAIL ${c.id}: child exited with ${r.status}`)
    failed++
    continue
  }
  if (!fs.existsSync(resultPath)) {
    console.error(`[editor-check] FAIL ${c.id}: result file missing: ${c.result_file}`)
    failed++
    continue
  }
  let result
  try {
    result = JSON.parse(fs.readFileSync(resultPath, 'utf8'))
  } catch (e) {
    console.error(`[editor-check] FAIL ${c.id}: result file is not valid JSON: ${e.message}`)
    failed++
    continue
  }
  if (result.case !== c.id) {
    console.error(`[editor-check] FAIL ${c.id}: result case id '${result.case}' does not match selected case`)
    failed++
    continue
  }
  if (String(result.plan) !== plan) {
    console.error(`[editor-check] FAIL ${c.id}: result plan '${result.plan}' does not match '${plan}'`)
    failed++
    continue
  }
  if (!Number.isInteger(result.assertions) || !Number.isInteger(result.passed)) {
    console.error(`[editor-check] FAIL ${c.id}: result assertions/passed must be integers`)
    failed++
    continue
  }
  if (result.assertions === 0) {
    console.error(`[editor-check] FAIL ${c.id}: zero assertions recorded`)
    failed++
    continue
  }
  if (result.assertions < c.expected_assertions) {
    console.error(
      `[editor-check] FAIL ${c.id}: assertions ${result.assertions} < expected ${c.expected_assertions}`,
    )
    failed++
    continue
  }
  if (result.passed !== result.assertions) {
    console.error(`[editor-check] FAIL ${c.id}: passed ${result.passed}/${result.assertions}`)
    failed++
    continue
  }
  console.log(`[editor-check] PASS ${c.id}: ${result.passed}/${result.assertions} assertions`)
}

console.log(`\n[editor-check] plan ${plan}: ${selected.length - failed}/${selected.length} case(s) passed`)
process.exit(failed === 0 ? 0 : 1)
