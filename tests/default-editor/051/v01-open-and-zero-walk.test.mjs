// PLAN-051 · V-01 / AC-01 — 200-page depth-8 deterministic corpus verification,
// standalone single-file cold open with ZERO workspace directory walk, deferred
// workspace panel indexing, cold/warm open budgets, and first-keystroke efficacy.
//
//   node tests/default-editor/051/v01-open-and-zero-walk.test.mjs

import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { HERE, recorder, t0 } from './lib/recorder.mjs'
import { generateCorpus } from './lib/corpus.mjs'
import { DEFAULT_BACK_PORT, DEFAULT_FRONT_PORT, ensureVue } from './lib/session.mjs'

const r = recorder('051-v01-open-and-zero-walk')
const RUNTIME = path.join(HERE, '.runtime', 'v01')
fs.rmSync(RUNTIME, { recursive: true, force: true })
fs.mkdirSync(RUNTIME, { recursive: true })

// 1. Deterministic 200-page depth-8 corpus verification
const corpusA = generateCorpus(path.join(RUNTIME, 'corpus-a'))
const corpusB = generateCorpus(path.join(RUNTIME, 'corpus-b'))
const bodyStart = t0()

r.eq(corpusA.pageCount, 200, 'corpus: exactly 200 workspace pages')
r.eq(corpusA.adCount, 120, 'corpus: 120 .ad pages')
r.eq(corpusA.mdCount, 80, 'corpus: 80 .md pages')
r.eq(corpusA.maxDepth, 8, 'corpus: nested up to depth 8')
r.check(corpusA.daily100kBytes >= 100 * 1024, 'corpus: includes >=100 KiB daily upper bound doc', corpusA.daily100kBytes)
r.check(corpusA.stress1MiBBytes >= 1024 * 1024, 'corpus: includes separate >=1 MiB stress doc', corpusA.stress1MiBBytes)
r.eq(corpusA.corpusHash, corpusB.corpusHash, 'corpus: SHA-256 hash is 100% deterministic')
r.eq(corpusA.daily100kHash, corpusB.daily100kHash, 'corpus: 100 KiB doc hash deterministic')
r.eq(corpusA.stress1MiBHash, corpusB.stress1MiBHash, 'corpus: 1 MiB doc hash deterministic')

const browser = await chromium.launch({ headless: true })
try {
  // 2. Standalone cold open: ZERO workspace directory walk, cold <= 2000ms, warm <= 500ms, first keystroke effective
  const saData = path.join(RUNTIME, 'sa-data')
  fs.mkdirSync(saData, { recursive: true })
  const saSession = await ensureVue('v01-sa', {
    ws: '',
    backCwd: RUNTIME,
    backPort: DEFAULT_BACK_PORT,
    frontPort: DEFAULT_FRONT_PORT,
    backEnv: {
      AUTO_JADE_DATA_DIR: saData,
      AUTO_OPEN_PATH: corpusA.standaloneDailyPath,
    },
  })
  try {
    const ctx = await browser.newContext()
    const page = await ctx.newPage()
    const wsApiCalls = []
    page.on('request', (req) => {
      const u = req.url()
      if (/\/api\/(tree|link_index|tags_index|page_names|trash_list)\b/.test(u)) wsApiCalls.push(u)
    })

    const tCold0 = t0()
    await page.goto(saSession.url)
    await page.locator('.cm-content').first().waitFor({ state: 'visible', timeout: 10000 })
    await page.waitForFunction(
      () => (document.querySelector('.cm-content')?.textContent ?? '').includes('独立单文件冷开样本'),
      null,
      { timeout: 10000 },
    )
    await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res))))
    const saColdMs = t0() - tCold0

    r.check(saColdMs <= 2000, 'standalone cold open <= 2000 ms', `${saColdMs.toFixed(1)} ms`)
    r.eq(wsApiCalls.length, 0, 'standalone cold open: zero workspace index/tree HTTP requests')

    const idxStatusRes = await fetch(`${saSession.apiUrl}/index_status`)
    const idxStatus = JSON.parse(JSON.parse(await idxStatusRes.text()))
    r.eq(idxStatus.mode, 'standalone', 'standalone backend status mode is standalone')
    r.eq(idxStatus.walk_count, 0, 'standalone cold open: backend walk_count === 0 (zero workspace directory walk)')
    r.eq(fs.existsSync(path.join(corpusA.standaloneDir, '.auto-jade')), false, 'standalone: zero .auto-jade in file dir')
    r.eq(fs.existsSync(path.join(RUNTIME, '.auto-jade')), false, 'standalone: zero .auto-jade in cwd')

    // First keystroke actually lands in buffer & DOM
    await page.locator('.cm-content').first().click()
    await page.keyboard.press('Control+Home')
    await page.keyboard.insertText('首键有效!')
    await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => res())))
    const bodyAfterFirstKey = await page.evaluate(() => window.__autoJadeStore.active_body.value)
    r.check(bodyAfterFirstKey.startsWith('首键有效!'), 'standalone: first keystroke takes effect immediately')

    // Warm open of second standalone file <= 500 ms
    const tWarm0 = t0()
    await page.evaluate(async (p) => {
      await window.__autoJadeStore.Open(p)
    }, corpusA.standaloneWarmPath)
    await page.waitForFunction(
      () => (document.querySelector('.cm-content')?.textContent ?? '').includes('独立单文件热开样本'),
      null,
      { timeout: 5000 },
    )
    await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => res())))
    const saWarmMs = t0() - tWarm0
    r.check(saWarmMs <= 500, 'standalone warm open <= 500 ms', `${saWarmMs.toFixed(1)} ms`)

    await ctx.close()
  } finally {
    await saSession.stop()
  }

  // 3. 200-page depth-8 workspace cold open: deferred non-critical panel indexes, cold <= 2000ms, warm <= 500ms
  const wsData = path.join(RUNTIME, 'ws-data')
  fs.mkdirSync(wsData, { recursive: true })
  const wsSession = await ensureVue('v01-ws', {
    ws: corpusA.wsDir,
    backCwd: RUNTIME,
    backPort: DEFAULT_BACK_PORT,
    frontPort: DEFAULT_FRONT_PORT,
    backEnv: {
      AUTO_JADE_DATA_DIR: wsData,
      AUTO_OPEN_PATH: corpusA.daily100kRel,
    },
  })
  try {
    const ctx = await browser.newContext()
    const page = await ctx.newPage()
    const deferredCalls = []
    page.on('request', (req) => {
      const u = req.url()
      if (/\/api\/(link_index|tags_index|trash_list)\b/.test(u)) deferredCalls.push(u)
    })

    const tWsCold0 = t0()
    await page.goto(wsSession.url)
    await page.locator('.cm-content').first().waitFor({ state: 'visible', timeout: 10000 })
    await page.waitForFunction(
      () => (document.querySelector('.cm-content')?.textContent ?? '').includes('日常上界百千字节文档'),
      null,
      { timeout: 10000 },
    )
    await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res))))
    const wsColdMs = t0() - tWsCold0

    r.check(wsColdMs <= 2000, 'workspace 200-page depth-8 100KiB cold open <= 2000 ms', `${wsColdMs.toFixed(1)} ms`)
    r.eq(deferredCalls.length, 0, 'workspace cold open: non-critical link_index/tags_index/trash_list deferred when panels closed')

    // Warm open deep depth-8 CJK .md file <= 500 ms
    const tWsWarm0 = t0()
    await page.evaluate(async (p) => {
      await window.__autoJadeStore.Open(p)
    }, corpusA.deepCjkMdRel)
    await page.waitForFunction(
      () => (document.querySelector('.cm-content')?.textContent ?? '').includes('深层中文指南'),
      null,
      { timeout: 5000 },
    )
    await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => res())))
    const wsWarmMs = t0() - tWsWarm0
    r.check(wsWarmMs <= 500, 'workspace 200-page depth-8 warm open <= 500 ms', `${wsWarmMs.toFixed(1)} ms`)

    // First keystroke effective in depth-8 workspace document
    await page.locator('.cm-content').first().click()
    await page.keyboard.press('Control+Home')
    await page.keyboard.insertText('深层首键OK')
    await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => res())))
    const wsBody = await page.evaluate(() => window.__autoJadeStore.active_body.value)
    r.check(wsBody.startsWith('深层首键OK'), 'workspace depth-8: first keystroke takes effect immediately')

    await ctx.close()
  } finally {
    await wsSession.stop()
  }

  // 4. Verify recorded P95 baseline report (from run-bench.mjs) meets all budgets
  const benchPath = path.join(HERE, 'bench-baseline.json')
  r.eq(fs.existsSync(benchPath), true, 'bench-baseline.json exists with recorded P95 samples')
  if (fs.existsSync(benchPath)) {
    const rep = JSON.parse(fs.readFileSync(benchPath, 'utf8'))
    r.eq(rep.corpus.corpusHash, corpusA.corpusHash, 'bench-baseline: matches exact deterministic 200-page corpus hash')
    r.check(rep.metrics.coldOpenStandalone.n >= 30, 'bench-baseline: standalone cold open >= 30 runs', rep.metrics.coldOpenStandalone.n)
    r.check(rep.metrics.coldOpenWorkspace200.n >= 30, 'bench-baseline: workspace cold open >= 30 runs', rep.metrics.coldOpenWorkspace200.n)
    r.check(rep.metrics.warmOpenStandalone.n >= 50, 'bench-baseline: standalone warm open >= 50 runs', rep.metrics.warmOpenStandalone.n)
    r.check(rep.metrics.warmOpenWorkspace200.n >= 50, 'bench-baseline: workspace warm open >= 50 runs', rep.metrics.warmOpenWorkspace200.n)
    r.check(rep.metrics.coldOpenStandalone.p95 <= 2000, 'bench-baseline: standalone cold P95 <= 2000ms', rep.metrics.coldOpenStandalone.p95)
    r.check(rep.metrics.coldOpenWorkspace200.p95 <= 2000, 'bench-baseline: workspace cold P95 <= 2000ms', rep.metrics.coldOpenWorkspace200.p95)
    r.check(rep.metrics.warmOpenStandalone.p95 <= 500, 'bench-baseline: standalone warm P95 <= 500ms', rep.metrics.warmOpenStandalone.p95)
    r.check(rep.metrics.warmOpenWorkspace200.p95 <= 500, 'bench-baseline: workspace warm P95 <= 500ms', rep.metrics.warmOpenWorkspace200.p95)
  }
} finally {
  await browser.close()
}

const wallMs = Math.round(t0() - bodyStart)
r.finish({ wallMs })
