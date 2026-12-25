#!/usr/bin/env node
// tests/default-editor/051/run-bench.mjs — PLAN-051 full P95 benchmark harness
// (30 cold opens x2, 50 warm opens x2, 500 keystroke-to-visible inputs on 100 KiB
// daily-upper-bound doc, 1 MiB stress + peak RSS, auto-down incremental parse
// before/after, and 200-page incremental workspace index before/after).
//
// Saves raw samples under /home/zpm/autostack/plan-artifacts/plan-051/samples/
// and summary JSON under both tests/default-editor/051/bench-baseline.json and
// /home/zpm/autostack/plan-artifacts/plan-051/bench-baseline.json.

import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from '@playwright/test'
import { ARTIFACTS_DIR, HERE, REPO, summarizeLatency } from './lib/recorder.mjs'
import { findBackend, missing, startBackend } from './lib/backend.mjs'
import { collectMachineMetadata, generateCorpus } from './lib/corpus.mjs'
import { DEFAULT_BACK_PORT, DEFAULT_FRONT_PORT } from './lib/session.mjs'

const VUE_DIR = path.join(REPO, 'gen', 'front', 'vue')
const ENGINE_ROOT = path.resolve(REPO, '..', 'auto-down', 'autodown', 'packages', 'engine')
const RUNTIME = path.join(HERE, '.runtime', 'bench')
const SAMPLES_DIR = path.join(ARTIFACTS_DIR, 'samples')

const COLD_RUNS = Number(process.env.PLAN051_COLD_RUNS ?? 30)
const WARM_RUNS = Number(process.env.PLAN051_WARM_RUNS ?? 50)
const INPUT_RUNS = Number(process.env.PLAN051_INPUT_RUNS ?? 500)
const BACK_PORT = DEFAULT_BACK_PORT
const FRONT_PORT = DEFAULT_FRONT_PORT

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function readVmHwmKiB(pid) {
  try {
    const raw = fs.readFileSync(`/proc/${pid}/status`, 'utf8')
    const m = /^VmHWM:\s+(\d+)\s+kB/m.exec(raw)
    return m ? Number(m[1]) : null
  } catch {
    return null
  }
}

async function startVite(frontPort, backPort) {
  const logFile = path.join(RUNTIME, 'bench-vite.log')
  const front = spawn(
    process.execPath,
    ['node_modules/vite/bin/vite.js', '--strictPort', '--host', '127.0.0.1', '--port', String(frontPort)],
    {
      cwd: VUE_DIR,
      env: { ...process.env, AUTO_HTTP_PORT: String(backPort), AUTO_FRONT_PORT: String(frontPort), TAURI_ENV: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  )
  front.stdout.on('data', (d) => fs.appendFileSync(logFile, d))
  front.stderr.on('data', (d) => fs.appendFileSync(logFile, d))
  for (const till = Date.now() + 30000; Date.now() < till; ) {
    try {
      if ((await fetch(`http://127.0.0.1:${frontPort}/`)).ok) return front
    } catch {}
    await sleep(80)
  }
  try { front.kill('SIGTERM') } catch {}
  throw new Error(`[051-bench] Vite failed to start on ${frontPort}`)
}

const bin = findBackend()
if (!bin) missing('compiled generated backend missing or stale', 'build auto-jade-*-back first')
if (!fs.existsSync(path.join(VUE_DIR, 'node_modules', 'vite', 'bin', 'vite.js'))) {
  missing('generated Vue app missing', 'run node scripts/regen-vue.mjs')
}

fs.rmSync(RUNTIME, { recursive: true, force: true })
fs.mkdirSync(RUNTIME, { recursive: true })
fs.mkdirSync(SAMPLES_DIR, { recursive: true })

console.log('[051-bench] generating deterministic 200-page depth-8 corpus...')
const corpus = generateCorpus(path.join(RUNTIME, 'corpus'))
const machine = collectMachineMetadata()
console.log(
  `[051-bench] corpus ready: pages=${corpus.pageCount} (.ad=${corpus.adCount}, .md=${corpus.mdCount}), maxDepth=${corpus.maxDepth}, 100k=${corpus.daily100kBytes}B, 1MiB=${corpus.stress1MiBBytes}B, sha256=${corpus.corpusHash.slice(0, 16)}`,
)

// --- Part 1: auto-down ParseSession incremental vs full parseSourceMap ---
console.log('[051-bench] measuring auto-down parseSourceMap (full vs incremental)...')
const { parseSourceMap } = await import(pathToFileURL(path.join(ENGINE_ROOT, 'dist', 'parser.js')).href)
const { ParseSession } = await import(pathToFileURL(path.join(ENGINE_ROOT, 'dist', 'index.js')).href)

function benchParse(label, baseSrc, format, iters) {
  const fullSamples = []
  const incSamples = []
  const session = new ParseSession()
  session.requestParse(0, baseSrc, format)
  let cur = baseSrc
  const marker = 'Section 20'
  for (let i = 1; i <= iters; i++) {
    const next = cur.includes(marker)
      ? cur.replace(marker, `Section 20 edit${i}`)
      : cur + `\n增量段落 ${i}\n`
    const tFull0 = performance.now()
    const fresh = parseSourceMap(next, format)
    fullSamples.push(performance.now() - tFull0)

    const tInc0 = performance.now()
    const inc = session.requestParse(i, next, format)
    incSamples.push(performance.now() - tInc0)

    if (!inc || inc.doc.version !== fresh.version || inc.doc.blocks.length !== fresh.blocks.length || inc.doc.segments.length !== fresh.segments.length) {
      throw new Error(`[051-bench] parse parity mismatch on ${label} iter ${i}`)
    }
    cur = next.replace(`Section 20 edit${i}`, marker)
    // Reset to base-adjacent edit so marker remains found
  }
  return {
    label,
    iters,
    full: summarizeLatency(fullSamples),
    incremental: summarizeLatency(incSamples),
    stats: session.getStats(),
    fullSamples,
    incSamples,
  }
}

const doc100kSrc = fs.readFileSync(corpus.daily100kPath, 'utf8')
const doc1mSrc = fs.readFileSync(corpus.stress1MiBPath, 'utf8')
const parse100k = benchParse('100KiB(.ad)', doc100kSrc, 'ad', 40)
const parse1m = benchParse('1MiB(.md)', doc1mSrc, 'md', 15)
console.log(
  `[051-bench] parse 100KiB P95: full=${parse100k.full.p95}ms -> incremental=${parse100k.incremental.p95}ms | 1MiB P95: full=${parse1m.full.p95}ms -> incremental=${parse1m.incremental.p95}ms`,
)

// --- Part 2: 200-page incremental workspace index (full vs incremental 1-file edit) ---
console.log('[051-bench] measuring 200-page workspace index (full vs incremental)...')
const idxWs = path.join(RUNTIME, 'idx-ws')
fs.cpSync(corpus.wsDir, idxWs, { recursive: true })
const idxBack = await startBackend({ ws: idxWs, port: BACK_PORT })
let indexBench
try {
  // Cold full build
  const tFullLinks0 = performance.now()
  const fullLinks = await idxBack.getRaw('link_index?path=&depth=8')
  const fullLinksMs = performance.now() - tFullLinks0
  const stFull = await idxBack.get('index_status')

  // Warm cache hit
  const tHitLinks0 = performance.now()
  const hitLinks = await idxBack.getRaw('link_index?path=&depth=8')
  const hitLinksMs = performance.now() - tHitLinks0
  const stHit = await idxBack.get('index_status')

  // Edit 1 file via versioned save and measure incremental refresh
  const targetRel = corpus.indexRel
  const curRaw = String(await idxBack.post('read_source_versioned', { path: targetRel }))
  const parts = curRaw.split('\n')
  const ver = parts[1]
  const body = parts.slice(3).join('\n')
  const updatedBody = body + '\n- 增量索引验证链接：[[page-005]] #inc_tag_051\n'
  const saveRes = String(await idxBack.post('write_source_versioned', {
    path: targetRel,
    expected_version: ver,
    body: updatedBody,
    mode: 'replace',
  }))
  if (!saveRes.startsWith('saved\n')) throw new Error(`[051-bench] index edit save failed: ${saveRes}`)

  const tIncLinks0 = performance.now()
  const incLinks = await idxBack.getRaw('link_index?path=&depth=8')
  const incLinksMs = performance.now() - tIncLinks0
  const stInc = await idxBack.get('index_status')

  const tIncTags0 = performance.now()
  const incTags = await idxBack.getRaw('tags_index?path=&depth=8')
  const incTagsMs = performance.now() - tIncTags0

  const tIncNames0 = performance.now()
  const incNames = await idxBack.getRaw('page_names')
  const incNamesMs = performance.now() - tIncNames0

  // Independent fresh rebuild parity check (delete cache dir and rebuild)
  fs.rmSync(path.join(idxWs, '.auto-jade', 'index-cache'), { recursive: true, force: true })
  const freshLinks = await idxBack.getRaw('link_index?path=&depth=8')
  const freshTags = await idxBack.getRaw('tags_index?path=&depth=8')
  const freshNames = await idxBack.getRaw('page_names')

  if (incLinks !== freshLinks || incTags !== freshTags || incNames !== freshNames || fullLinks !== hitLinks) {
    throw new Error('[051-bench] incremental index parity mismatch vs fresh rebuild!')
  }
  indexBench = {
    fullLinksMs: Number(fullLinksMs.toFixed(3)),
    hitLinksMs: Number(hitLinksMs.toFixed(3)),
    incLinksMs: Number(incLinksMs.toFixed(3)),
    incTagsMs: Number(incTagsMs.toFixed(3)),
    incNamesMs: Number(incNamesMs.toFixed(3)),
    fullStatus: stFull,
    hitStatus: stHit,
    incStatus: stInc,
    parityExact: true,
  }
  console.log(
    `[051-bench] 200-page index: full=${indexBench.fullLinksMs}ms, hit=${indexBench.hitLinksMs}ms, inc(1-file)=${indexBench.incLinksMs}ms (hits=${stInc.last_hits}, misses=${stInc.last_misses}), parity=EXACT`,
  )
} finally {
  await idxBack.stop()
}

// --- Part 3: Headless Chromium Vue + Rust backend cold/warm/input/1MiB measurements ---
const viteProc = await startVite(FRONT_PORT, BACK_PORT)
const browser = await chromium.launch({ headless: true })
const APP_URL = `http://127.0.0.1:${FRONT_PORT}`

const coldStandaloneSamples = []
const coldStandaloneSegments = []
const coldWorkspaceSamples = []
const coldWorkspaceSegments = []
const warmStandaloneSamples = []
const warmWorkspaceSamples = []
const inputSamples = []
let standaloneZeroWalkVerified = true
let stress1MiBResult = null

try {
  // 3A. Standalone Cold Open (>=30 runs): backend process spawn -> page mount -> .cm-content visible & editable
  console.log(`[051-bench] measuring ${COLD_RUNS} standalone cold opens...`)
  for (let i = 0; i < COLD_RUNS; i++) {
    const dataDir = path.join(RUNTIME, `cold-sa-data-${i}`)
    fs.mkdirSync(dataDir, { recursive: true })
    const tStart = performance.now()
    const back = await startBackend({
      ws: '',
      port: BACK_PORT,
      cwd: RUNTIME,
      env: { AUTO_JADE_DATA_DIR: dataDir, AUTO_OPEN_PATH: corpus.standaloneDailyPath },
    })
    const backendReadyMs = back.readyMs
    const ctx = await browser.newContext()
    const page = await ctx.newPage()
    const wsApiCalls = []
    page.on('request', (req) => {
      const u = req.url()
      if (/\/api\/(tree|link_index|tags_index|page_names|trash_list)\b/.test(u)) wsApiCalls.push(u)
    })
    try {
      const tNav0 = performance.now()
      await page.goto(APP_URL)
      await page.locator('.cm-content').first().waitFor({ state: 'visible', timeout: 15000 })
      await page.waitForFunction(
        () => {
          const el = document.querySelector('.cm-content')
          return el && el.textContent && el.textContent.includes('独立单文件冷开样本')
        },
        null,
        { timeout: 15000 },
      )
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
      const totalMs = performance.now() - tStart
      const pageMountMs = performance.now() - tNav0

      const idxStat = await back.get('index_status')
      if (wsApiCalls.length > 0 || idxStat.walk_count !== 0) {
        standaloneZeroWalkVerified = false
      }
      coldStandaloneSamples.push(totalMs)
      coldStandaloneSegments.push({
        run: i + 1,
        backendReadyMs: Number(backendReadyMs.toFixed(3)),
        pageMountMs: Number(pageMountMs.toFixed(3)),
        totalMs: Number(totalMs.toFixed(3)),
        walkCount: idxStat.walk_count,
        wsApiCalls: wsApiCalls.length,
      })
    } finally {
      await ctx.close()
      await back.stop()
    }
  }
  console.log(`[051-bench] standalone cold open (${COLD_RUNS} runs):`, summarizeLatency(coldStandaloneSamples))

  // 3B. 200-Page Depth-8 Workspace Cold Open (>=30 runs): backend spawn -> open depth-8 100KiB doc visible
  console.log(`[051-bench] measuring ${COLD_RUNS} workspace (200-page depth-8) cold opens...`)
  for (let i = 0; i < COLD_RUNS; i++) {
    const tStart = performance.now()
    const back = await startBackend({
      ws: corpus.wsDir,
      port: BACK_PORT,
      cwd: RUNTIME,
      env: { AUTO_OPEN_PATH: corpus.daily100kRel },
    })
    const backendReadyMs = back.readyMs
    const ctx = await browser.newContext()
    const page = await ctx.newPage()
    try {
      const tNav0 = performance.now()
      await page.goto(APP_URL)
      await page.locator('.cm-content').first().waitFor({ state: 'visible', timeout: 15000 })
      await page.waitForFunction(
        () => {
          const el = document.querySelector('.cm-content')
          return el && el.textContent && el.textContent.includes('日常上界百千字节文档')
        },
        null,
        { timeout: 15000 },
      )
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
      const totalMs = performance.now() - tStart
      const pageMountMs = performance.now() - tNav0
      coldWorkspaceSamples.push(totalMs)
      coldWorkspaceSegments.push({
        run: i + 1,
        backendReadyMs: Number(backendReadyMs.toFixed(3)),
        pageMountMs: Number(pageMountMs.toFixed(3)),
        totalMs: Number(totalMs.toFixed(3)),
      })
    } finally {
      await ctx.close()
      await back.stop()
    }
  }
  console.log(`[051-bench] workspace cold open (${COLD_RUNS} runs):`, summarizeLatency(coldWorkspaceSamples))

  // 3C. Standalone Warm Open (>=50 runs)
  console.log(`[051-bench] measuring ${WARM_RUNS} standalone warm opens...`)
  {
    const dataDir = path.join(RUNTIME, 'warm-sa-data')
    fs.mkdirSync(dataDir, { recursive: true })
    const back = await startBackend({
      ws: '',
      port: BACK_PORT,
      cwd: RUNTIME,
      env: { AUTO_JADE_DATA_DIR: dataDir, AUTO_OPEN_PATH: corpus.standaloneDailyPath },
    })
    const ctx = await browser.newContext()
    const page = await ctx.newPage()
    try {
      await page.goto(APP_URL)
      await page.locator('.cm-content').first().waitFor({ state: 'visible', timeout: 15000 })
      const targets = [
        { p: corpus.standaloneWarmPath, marker: '独立单文件热开样本' },
        { p: corpus.standaloneDailyPath, marker: '独立单文件冷开样本' },
      ]
      for (let i = 0; i < WARM_RUNS; i++) {
        const tgt = targets[i % 2]
        const ms = await page.evaluate(async ({ p, marker }) => {
          const st = window.__autoJadeStore
          const t0 = performance.now()
          // Close existing tab if > 1 so each warm open actually loads/mounts or activates cleanly
          const idx = st.tabs.value.findIndex((t) => t.path === p)
          if (idx >= 0) st.RemoveAt(idx)
          await st.Open(p)
          await new Promise((resolve) => {
            const check = () => {
              const el = document.querySelector('.cm-content')
              if (el && el.textContent && el.textContent.includes(marker)) {
                requestAnimationFrame(() => resolve())
              } else {
                requestAnimationFrame(check)
              }
            }
            requestAnimationFrame(check)
          })
          return performance.now() - t0
        }, tgt)
        warmStandaloneSamples.push(ms)
      }
    } finally {
      await ctx.close()
      await back.stop()
    }
  }
  console.log(`[051-bench] standalone warm open (${WARM_RUNS} runs):`, summarizeLatency(warmStandaloneSamples))

  // 3D. Workspace Warm Open (>=50 runs) + 500 Keystroke-to-Visible Inputs on 100 KiB Daily-Upper-Bound Doc
  console.log(`[051-bench] measuring ${WARM_RUNS} workspace warm opens + ${INPUT_RUNS} inputs on 100 KiB doc...`)
  {
    const back = await startBackend({
      ws: corpus.wsDir,
      port: BACK_PORT,
      cwd: RUNTIME,
      env: { AUTO_OPEN_PATH: corpus.indexRel },
    })
    const ctx = await browser.newContext()
    const page = await ctx.newPage()
    try {
      await page.goto(APP_URL)
      await page.locator('.cm-content').first().waitFor({ state: 'visible', timeout: 15000 })
      const warmTargets = [
        { p: corpus.daily100kRel, marker: '日常上界百千字节文档' },
        { p: corpus.deepCjkMdRel, marker: '深层中文指南' },
        { p: corpus.indexRel, marker: '性能基准总览' },
      ]
      for (let i = 0; i < WARM_RUNS; i++) {
        const tgt = warmTargets[i % warmTargets.length]
        const ms = await page.evaluate(async ({ p, marker }) => {
          const st = window.__autoJadeStore
          const t0 = performance.now()
          const idx = st.tabs.value.findIndex((t) => t.path === p)
          if (idx >= 0) st.RemoveAt(idx)
          await st.Open(p)
          await new Promise((resolve) => {
            const check = () => {
              const el = document.querySelector('.cm-content')
              if (el && el.textContent && el.textContent.includes(marker)) {
                requestAnimationFrame(() => resolve())
              } else {
                requestAnimationFrame(check)
              }
            }
            requestAnimationFrame(check)
          })
          return performance.now() - t0
        }, tgt)
        warmWorkspaceSamples.push(ms)
      }

      // Open 100 KiB daily-upper-bound document and measure 500 keystroke-to-visible inputs
      await page.evaluate(async (p) => {
        const st = window.__autoJadeStore
        await st.Open(p)
      }, corpus.daily100kRel)
      await page.waitForFunction(
        () => (document.querySelector('.cm-content')?.textContent ?? '').includes('日常上界百千字节文档'),
        null,
        { timeout: 10000 },
      )
      await page.locator('.cm-content').first().click()
      await page.keyboard.press('Control+Home')
      await page.keyboard.press('Enter')
      await page.keyboard.press('ArrowUp')

      const cjkChars = ['汉', '字', '输', '入', '测', '试', '延', '迟', '基', '准']
      let expectedTyped = ''
      for (let i = 0; i < INPUT_RUNS; i++) {
        const ch = i % 5 === 0 ? cjkChars[i % cjkChars.length] : String.fromCharCode(97 + (i % 26))
        expectedTyped += ch
        const t0 = performance.now()
        await page.keyboard.insertText(ch)
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())))
        inputSamples.push(performance.now() - t0)
      }
      const finalBody = await page.evaluate(() => window.__autoJadeStore.active_body.value)
      if (!finalBody.includes(expectedTyped)) {
        throw new Error(`[051-bench] 500-input integrity check failed (expected ${expectedTyped.length} chars)`)
      }
    } finally {
      await ctx.close()
      await back.stop()
    }
  }
  console.log(`[051-bench] workspace warm open (${WARM_RUNS} runs):`, summarizeLatency(warmWorkspaceSamples))
  console.log(`[051-bench] 100KiB keystroke-to-visible proxy frame (${INPUT_RUNS} inputs):`, summarizeLatency(inputSamples))

  // 3E. Separate 1 MiB Stress Test (open + typing + save + reopen byte-for-byte + peak RSS)
  console.log('[051-bench] measuring 1 MiB stress document (open, typing, save, reopen, RSS)...')
  {
    const stressCopy = path.join(RUNTIME, 'stress-1mib-run.md')
    fs.copyFileSync(corpus.stress1MiBPath, stressCopy)
    const orig1m = fs.readFileSync(stressCopy, 'utf8')
    const dataDir = path.join(RUNTIME, 'stress-data')
    fs.mkdirSync(dataDir, { recursive: true })
    const back = await startBackend({
      ws: '',
      port: BACK_PORT,
      cwd: RUNTIME,
      env: { AUTO_JADE_DATA_DIR: dataDir, AUTO_OPEN_PATH: stressCopy },
    })
    const ctx = await browser.newContext()
    const page = await ctx.newPage()
    try {
      const tOpen0 = performance.now()
      await page.goto(APP_URL)
      await page.locator('.cm-content').first().waitFor({ state: 'visible', timeout: 20000 })
      await page.waitForFunction(
        () => (document.querySelector('.cm-content')?.textContent ?? '').includes('压力测试大文档 1MiB'),
        null,
        { timeout: 20000 },
      )
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
      const openMs = performance.now() - tOpen0

      await page.locator('.cm-content').first().click()
      await page.keyboard.press('Control+Home')
      const stressInputSamples = []
      const stressAppend = '【1MiB压力输入校验-OK】'
      for (const ch of stressAppend) {
        const ti0 = performance.now()
        await page.keyboard.insertText(ch)
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())))
        stressInputSamples.push(performance.now() - ti0)
      }

      const tSave0 = performance.now()
      const saveResult = await page.evaluate(async () => {
        await window.__autoJadeStore.SaveSeq(0)
        return window.__autoJadeStore.save_result.value
      })
      const saveMs = performance.now() - tSave0
      if (saveResult !== 'saved') {
        throw new Error(`[051-bench] 1 MiB save failed: save_result=${saveResult}`)
      }

      const savedDisk = fs.readFileSync(stressCopy, 'utf8')
      const expected1m = stressAppend + orig1m
      const exactBytesMatch = savedDisk === expected1m

      // Reopen and verify exact readback
      const tReopen0 = performance.now()
      const reopenBody = await page.evaluate(async (p) => {
        const st = window.__autoJadeStore
        st.RemoveAt(0)
        await st.Open(p)
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
        return st.active_body.value
      }, stressCopy)
      const reopenMs = performance.now() - tReopen0
      const reopenBytesMatch = reopenBody === expected1m

      const backPeakRssKiB = readVmHwmKiB(back.child.pid)
      const nodePeakRssMiB = Number((process.memoryUsage().rss / (1024 * 1024)).toFixed(2))
      const browserHeapMiB = await page.evaluate(() => {
        const m = performance.memory
        return m ? Number((m.usedJSHeapSize / (1024 * 1024)).toFixed(2)) : null
      })

      stress1MiBResult = {
        bytes: Buffer.byteLength(orig1m, 'utf8'),
        openMs: Number(openMs.toFixed(3)),
        typing: summarizeLatency(stressInputSamples),
        saveMs: Number(saveMs.toFixed(3)),
        reopenMs: Number(reopenMs.toFixed(3)),
        exactBytesMatch,
        reopenBytesMatch,
        backendPeakRssMiB: backPeakRssKiB !== null ? Number((backPeakRssKiB / 1024).toFixed(2)) : null,
        harnessNodeRssMiB: nodePeakRssMiB,
        browserUsedJsHeapMiB: browserHeapMiB,
        samples: stressInputSamples,
      }
      if (!exactBytesMatch || !reopenBytesMatch) {
        throw new Error('[051-bench] 1 MiB byte-for-byte integrity failed!')
      }
      console.log('[051-bench] 1 MiB stress:', { ...stress1MiBResult, samples: undefined })
    } finally {
      await ctx.close()
      await back.stop()
    }
  }
} finally {
  await browser.close()
  try { viteProc.kill('SIGTERM') } catch {}
}

// Write raw sample files to artifacts directory
fs.writeFileSync(
  path.join(SAMPLES_DIR, 'cold-standalone-30.json'),
  JSON.stringify({ summary: summarizeLatency(coldStandaloneSamples), segments: coldStandaloneSegments, samples: coldStandaloneSamples }, null, 2) + '\n',
)
fs.writeFileSync(
  path.join(SAMPLES_DIR, 'cold-workspace-200-30.json'),
  JSON.stringify({ summary: summarizeLatency(coldWorkspaceSamples), segments: coldWorkspaceSegments, samples: coldWorkspaceSamples }, null, 2) + '\n',
)
fs.writeFileSync(
  path.join(SAMPLES_DIR, 'warm-standalone-50.json'),
  JSON.stringify({ summary: summarizeLatency(warmStandaloneSamples), samples: warmStandaloneSamples }, null, 2) + '\n',
)
fs.writeFileSync(
  path.join(SAMPLES_DIR, 'warm-workspace-200-50.json'),
  JSON.stringify({ summary: summarizeLatency(warmWorkspaceSamples), samples: warmWorkspaceSamples }, null, 2) + '\n',
)
fs.writeFileSync(
  path.join(SAMPLES_DIR, 'input-100k-500.json'),
  JSON.stringify({ summary: summarizeLatency(inputSamples), clockNote: 'Headless Chromium requestAnimationFrame proxy frame clock (not physical native desktop VSync)', samples: inputSamples }, null, 2) + '\n',
)
fs.writeFileSync(
  path.join(SAMPLES_DIR, 'stress-1mib.json'),
  JSON.stringify(stress1MiBResult, null, 2) + '\n',
)
fs.writeFileSync(
  path.join(SAMPLES_DIR, 'parse-incremental.json'),
  JSON.stringify({ doc100k: parse100k, doc1m: parse1m }, null, 2) + '\n',
)

const report = {
  plan: 'PLAN-051',
  track: 'vue (headless Chromium + compiled generated Rust backend)',
  frameClockNote: 'Headless Chromium requestAnimationFrame proxy frame clock; physical native desktop presentation clock is reported separately and not mixed.',
  machine,
  corpus: {
    pageCount: corpus.pageCount,
    adCount: corpus.adCount,
    mdCount: corpus.mdCount,
    maxDepth: corpus.maxDepth,
    totalWorkspaceBytes: corpus.totalWorkspaceBytes,
    corpusHash: corpus.corpusHash,
    daily100kRel: corpus.daily100kRel,
    daily100kBytes: corpus.daily100kBytes,
    daily100kHash: corpus.daily100kHash,
    stress1MiBBytes: corpus.stress1MiBBytes,
    stress1MiBHash: corpus.stress1MiBHash,
  },
  budgetsMs: {
    coldOpenP95Max: 2000,
    warmOpenP95Max: 500,
    dailyInputP95Max: 50,
  },
  metrics: {
    coldOpenStandalone: summarizeLatency(coldStandaloneSamples),
    coldOpenWorkspace200: summarizeLatency(coldWorkspaceSamples),
    warmOpenStandalone: summarizeLatency(warmStandaloneSamples),
    warmOpenWorkspace200: summarizeLatency(warmWorkspaceSamples),
    dailyInput100KiB: summarizeLatency(inputSamples),
    standaloneZeroWalkVerified,
    stress1MiB: { ...stress1MiBResult, samples: undefined },
    parseCache: {
      doc100kFullP95Ms: parse100k.full.p95,
      doc100kIncrementalP95Ms: parse100k.incremental.p95,
      doc1mFullP95Ms: parse1m.full.p95,
      doc1mIncrementalP95Ms: parse1m.incremental.p95,
    },
    workspaceIndex200: indexBench,
  },
  rawSamplesDir: SAMPLES_DIR,
}

const budgetPass =
  report.metrics.coldOpenStandalone.p95 <= 2000 &&
  report.metrics.coldOpenWorkspace200.p95 <= 2000 &&
  report.metrics.warmOpenStandalone.p95 <= 500 &&
  report.metrics.warmOpenWorkspace200.p95 <= 500 &&
  report.metrics.dailyInput100KiB.p95 <= 50 &&
  standaloneZeroWalkVerified &&
  stress1MiBResult.exactBytesMatch &&
  stress1MiBResult.reopenBytesMatch

report.allBudgetsMet = budgetPass

fs.writeFileSync(path.join(HERE, 'bench-baseline.json'), JSON.stringify(report, null, 2) + '\n')
fs.writeFileSync(path.join(ARTIFACTS_DIR, 'bench-baseline.json'), JSON.stringify(report, null, 2) + '\n')

console.log('\n=== PLAN-051 BENCHMARK SUMMARY ===')
console.log(JSON.stringify(report.metrics, null, 2))
console.log(`ALL BUDGETS MET: ${budgetPass}`)
if (!budgetPass) process.exit(1)
