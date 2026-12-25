// PLAN-051 · V-02 / AC-02 — auto-down incremental/cancellable ParseSession parity
// & stale cancellation, rapid typing + CJK commit P95 latency & byte integrity on
// 100 KiB daily-upper-bound document, and 1 MiB stress edit/save/reopen byte-for-byte
// integrity without crash, dropped chars, or silent mutation.
//
//   node tests/default-editor/051/v02-typing-and-1mib.test.mjs

import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from '@playwright/test'
import { HERE, REPO, recorder, summarizeLatency, t0 } from './lib/recorder.mjs'
import { generateCorpus } from './lib/corpus.mjs'
import { DEFAULT_BACK_PORT, DEFAULT_FRONT_PORT, ensureVue } from './lib/session.mjs'

const ENGINE_ROOT = path.resolve(REPO, '..', 'auto-down', 'autodown', 'packages', 'engine')
const r = recorder('051-v02-typing-and-1mib')
const RUNTIME = path.join(HERE, '.runtime', 'v02')
fs.rmSync(RUNTIME, { recursive: true, force: true })
fs.mkdirSync(RUNTIME, { recursive: true })

const corpus = generateCorpus(path.join(RUNTIME, 'corpus'))
const { parseSourceMap } = await import(pathToFileURL(path.join(ENGINE_ROOT, 'dist', 'parser.js')).href)
const { ParseSession } = await import(pathToFileURL(path.join(ENGINE_ROOT, 'dist', 'index.js')).href)

const bodyStart = t0()

// 1. auto-down ParseSession incremental parity + stale cancellation (100 KiB & 1 MiB)
{
  const doc100k = fs.readFileSync(corpus.daily100kPath, 'utf8')
  const doc1m = fs.readFileSync(corpus.stress1MiBPath, 'utf8')
  const session = new ParseSession()

  const r1 = session.requestParse(1, doc100k, 'ad')
  r.eq(r1?.mode, 'full', 'parse-cache: initial 100KiB parse is full')
  const r2 = session.requestParse(2, doc100k, 'ad')
  r.eq(r2?.mode, 'cache-hit', 'parse-cache: identical source hits cache')

  const edited100k = doc100k.replace('Section 25', 'Section 25 增量编辑校验')
  const r3 = session.requestParse(3, edited100k, 'ad')
  const fresh100k = parseSourceMap(edited100k, 'ad')
  r.eq(r3?.mode, 'incremental', 'parse-cache: 100KiB local edit uses incremental reuse')
  r.check((r3?.reusedBlocks ?? 0) > 100, 'parse-cache: 100KiB reuses >100 unchanged blocks', r3?.reusedBlocks)
  r.eq(r3?.doc.version, fresh100k.version, 'parse-cache: 100KiB version matches fresh parse')
  r.eq(r3?.doc.blocks.length, fresh100k.blocks.length, 'parse-cache: 100KiB block count matches fresh parse')
  r.eq(r3?.doc.segments.length, fresh100k.segments.length, 'parse-cache: 100KiB segment count matches fresh parse')
  r.eq(JSON.stringify(r3?.doc.blocks), JSON.stringify(fresh100k.blocks), 'parse-cache: 100KiB blocks identical to fresh parse')
  r.eq(JSON.stringify(r3?.doc.segments), JSON.stringify(fresh100k.segments), 'parse-cache: 100KiB segments identical to fresh parse')

  // 1 MiB incremental parity
  const s1m = new ParseSession()
  s1m.requestParse(1, doc1m, 'md')
  const edited1m = doc1m.replace('Section 500', 'Section 500 百万字节增量')
  const mInc = s1m.requestParse(2, edited1m, 'md')
  const mFresh = parseSourceMap(edited1m, 'md')
  r.eq(mInc?.mode, 'incremental', 'parse-cache: 1MiB local edit uses incremental reuse')
  r.eq(mInc?.doc.version, mFresh.version, 'parse-cache: 1MiB version matches fresh parse')
  r.eq(mInc?.doc.blocks.length, mFresh.blocks.length, 'parse-cache: 1MiB block count matches fresh parse')
  r.eq(mInc?.doc.segments.length, mFresh.segments.length, 'parse-cache: 1MiB segment count matches fresh parse')

  // Stale rejection & async cancellation
  r.eq(s1m.requestParse(1, doc1m, 'md'), null, 'parse-cache: stale revision rejected synchronously')
  const delivered = []
  const hOld = s1m.scheduleParse(3, doc1m, 'md', (res) => delivered.push(res.revision), 30)
  const hNew = s1m.scheduleParse(4, edited1m, 'md', (res) => delivered.push(res.revision), 5)
  r.eq(hOld.cancelled, true, 'parse-cache: older scheduled parse auto-cancelled by newer revision')
  r.eq(hNew.cancelled, false, 'parse-cache: latest scheduled parse remains active')
  await new Promise((res) => setTimeout(res, 50))
  r.eq(JSON.stringify(delivered), JSON.stringify([4]), 'parse-cache: only latest revision delivered (zero out-of-order)')
}

// 2. Headless Chromium rapid typing + CJK commit on 100 KiB & 1 MiB roundtrip byte integrity
const stressCopy = path.join(RUNTIME, 'stress-1mib.md')
fs.copyFileSync(corpus.stress1MiBPath, stressCopy)
const orig1m = fs.readFileSync(stressCopy, 'utf8')
const dataDir = path.join(RUNTIME, 'data')
fs.mkdirSync(dataDir, { recursive: true })

const session = await ensureVue('v02', {
  ws: corpus.wsDir,
  backCwd: RUNTIME,
  backPort: DEFAULT_BACK_PORT + 1,
  frontPort: DEFAULT_FRONT_PORT + 1,
  backEnv: {
    AUTO_JADE_DATA_DIR: dataDir,
    AUTO_OPEN_PATH: corpus.daily100kRel,
  },
})

const browser = await chromium.launch({ headless: true })
try {
  const ctx = await browser.newContext()
  const page = await ctx.newPage()
  await page.goto(session.url)
  await page.locator('.cm-content').first().waitFor({ state: 'visible', timeout: 10000 })
  await page.waitForFunction(
    () => (document.querySelector('.cm-content')?.textContent ?? '').includes('日常上界百千字节文档'),
    null,
    { timeout: 10000 },
  )

  // Track workspace index requests during rapid typing -> MUST be zero
  const indexCallsDuringTyping = []
  page.on('request', (req) => {
    const u = req.url()
    if (/\/api\/(tree|link_index|tags_index|page_names)\b/.test(u)) indexCallsDuringTyping.push(u)
  })

  await page.locator('.cm-content').first().click()
  await page.keyboard.press('Control+Home')
  const typingSamples = []
  const seq = 'RapidTyping汉字组合提交测试0123456789中文流畅'
  for (const ch of seq) {
    const ti0 = t0()
    await page.keyboard.insertText(ch)
    await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => res())))
    typingSamples.push(t0() - ti0)
  }
  const typingSummary = summarizeLatency(typingSamples)
  r.check(typingSummary.p95 <= 50, '100KiB rapid typing + CJK proxy frame P95 <= 50 ms', `${typingSummary.p95} ms`)
  r.eq(indexCallsDuringTyping.length, 0, 'rapid typing: zero full workspace tree/index requests fired on keystrokes')

  const body100k = await page.evaluate(() => window.__autoJadeStore.active_body.value)
  r.check(body100k.startsWith(seq), '100KiB rapid typing: zero dropped characters and exact CJK order')

  // 3. Open 1 MiB stress document, edit, save, reopen, verify byte-for-byte integrity
  await page.evaluate(async (p) => {
    await window.__autoJadeStore.Open(p)
  }, stressCopy)
  await page.waitForFunction(
    () => (document.querySelector('.cm-content')?.textContent ?? '').includes('压力测试大文档 1MiB'),
    null,
    { timeout: 10000 },
  )

  await page.locator('.cm-content').first().click()
  await page.keyboard.press('Control+Home')
  const tag1m = '【1MiB大文件校验OK】'
  await page.keyboard.insertText(tag1m)
  await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => res())))

  const saveRes1m = await page.evaluate(async () => {
    await window.__autoJadeStore.SaveSeq(0)
    return window.__autoJadeStore.save_result.value
  })
  r.eq(saveRes1m, 'saved', '1MiB save: SaveSeq(0) returns saved')
  const expected1m = tag1m + orig1m
  const savedDisk = fs.readFileSync(stressCopy, 'utf8')
  r.eq(savedDisk.length, expected1m.length, '1MiB save: exact character length on disk')
  r.eq(savedDisk === expected1m, true, '1MiB save: 100% byte-for-byte integrity on disk (no silent mutation)')

  const reopenBody = await page.evaluate(async (p) => {
    const st = window.__autoJadeStore
    const idx = st.tabs.value.findIndex((t) => t.path === p)
    if (idx >= 0) st.RemoveAt(idx)
    await st.Open(p)
    await new Promise((res) => requestAnimationFrame(() => res()))
    return st.active_body.value
  }, stressCopy)
  r.eq(reopenBody === expected1m, true, '1MiB reopen: readback buffer matches saved bytes verbatim')

  // 4. Verify bench-baseline.json 500-input P95 <= 50ms
  const benchPath = path.join(HERE, 'bench-baseline.json')
  if (fs.existsSync(benchPath)) {
    const rep = JSON.parse(fs.readFileSync(benchPath, 'utf8'))
    r.check(rep.metrics.dailyInput100KiB.n >= 500, 'bench-baseline: >=500 daily input samples', rep.metrics.dailyInput100KiB.n)
    r.check(rep.metrics.dailyInput100KiB.p95 <= 50, 'bench-baseline: daily input P95 <= 50 ms', rep.metrics.dailyInput100KiB.p95)
  }

  await ctx.close()
} finally {
  await browser.close()
  await session.stop()
}

const wallMs = Math.round(t0() - bodyStart)
r.finish({ wallMs })
