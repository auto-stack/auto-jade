// PLAN-061 · V-02 / AC-02 (Vue track, headless Chromium + compiled Rust backend)
// Verifies PublishExport Brick in BOTH:
//   1. Connected state (backed by mock publishing.fpack/1 service):
//      - Lazy discovery (ZERO /api/pub_status calls during cold start).
//      - Open via File -> 出版级导出… menu item & via Ctrl+Shift+P Command Palette.
//      - Green connected badge, all 5 templates, switch template/paper/columns/font-size/format,
//        execute dirty-buffer read-only export, verify receipt & disk file & untouched source doc.
//      - Click "在 AutoPub 中深入精排", verify PLAN-044 handoff receipt.
//      - Dark & Light theme visual screenshots + Escape closes dialog & returns focus to .cm-content.
//   2. Unavailable / Graceful Fallback state (AUTO_JADE_PUB_PROVIDER=none):
//      - Honest amber fallback card + reason, disabled "开始出版导出" button.
//      - Fallback "导出原文副本" works cleanly with zero crash, zero doc mutation, zero rev bump.
//      - Fallback Dark visual screenshot.
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { ARTIFACTS_DIR, eqBuf, HERE, readBytes, recorder, t0 } from './lib/recorder.mjs'
import { BACK_PORT, ensureVue, FRONT_PORT } from './lib/session.mjs'
import { startMockPubProvider } from './lib/mock-pub-provider.mjs'

const r = recorder('061-v02-publish-brick-and-fallback-vue')
const RUNTIME = path.join(HERE, '.runtime', 'v02-vue')
fs.rmSync(RUNTIME, { recursive: true, force: true })
fs.mkdirSync(ARTIFACTS_DIR, { recursive: true })

const ws = path.join(RUNTIME, 'ws')
const dataDir = path.join(RUNTIME, 'data')
const tmpDir = path.join(RUNTIME, 'pub-tmp')
fs.mkdirSync(path.join(ws, 'guide'), { recursive: true })
fs.mkdirSync(dataDir, { recursive: true })
fs.mkdirSync(tmpDir, { recursive: true })

const DOC_REL = 'guide/论文草稿.ad'
const DOC_ABS = path.join(ws, DOC_REL)
const ORIG_DOC = [
  '---',
  'title: 激光雷达与相机融合研究',
  'tags:',
  '  - 出版排版',
  '  - 自动驾驶',
  '---',
  '# 激光雷达与相机融合研究',
  '',
  '本文验证 AutoJade 出版能力消费口（publishing.fpack/1）在只读快照下的排版导出与优雅降级。',
  '',
  '## 方法概述',
  '',
  '通过统一时空标定与特征级融合，实现复杂光照下的高精度感知。',
  '',
].join('\n')
fs.writeFileSync(DOC_ABS, ORIG_DOC, 'utf8')
const origBytes = readBytes(DOC_ABS)

const wallStart = t0()
let prepMs = 0
const browser = await chromium.launch({ headless: true })

try {
  // ===== PART 1: CONNECTED STATE =====
  const mock = await startMockPubProvider({ port: 0 })
  const sess1 = await ensureVue('v02-conn', {
    ws,
    backCwd: RUNTIME,
    backPort: BACK_PORT,
    frontPort: FRONT_PORT,
    backEnv: {
      AUTO_JADE_DATA_DIR: dataDir,
      AUTO_JADE_PUB_PROVIDER: mock.url,
      AUTO_JADE_PUB_TMPDIR: tmpDir,
    },
  })
  prepMs += sess1.prepMs

  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' })
    const page = await ctx.newPage()
    const pageErrors = []
    let pubStatusFetches = 0
    page.on('pageerror', (err) => pageErrors.push(String(err)))
    page.on('request', (req) => {
      if (req.url().includes('/api/pub_status')) pubStatusFetches += 1
    })

    await page.goto(sess1.url)
    await page.locator('.jade-ribbon').waitFor({ state: 'visible', timeout: 10000 })

    // Open document & make an unsaved dirty edit
    await page.evaluate((p) => window.__autoJadeStore.Open(p), DOC_REL)
    for (let i = 0; i < 60; i++) {
      if ((await page.evaluate(() => window.__autoJadeStore.active_path.value)) === DOC_REL) break
      await page.waitForTimeout(20)
    }
    await page.locator('.cm-content').waitFor({ state: 'visible', timeout: 5000 })
    r.eq(pubStatusFetches, 0, 'cold start & document open make ZERO /api/pub_status requests')

    await page.evaluate(() => {
      const st = window.__autoJadeStore
      st.SrcEdit(st.active_body.value + '\n<!-- 未保存内存脏稿段 -->\n')
    })
    const dirtyRevBefore = await page.evaluate(() => window.__autoJadeStore.active_rev.value)
    r.eq(await page.evaluate(() => window.__autoJadeStore.active_dirty.value), true, 'buffer is unsaved dirty before publish')

    // Open PublishExport Brick via File -> 出版级导出… menu
    await page.locator('button:has-text("文件")').first().click()
    await page.locator('[role="menuitem"]:has-text("出版级导出…")').waitFor({ state: 'visible', timeout: 4000 })
    await page.locator('[role="menuitem"]:has-text("出版级导出…")').click()
    await page.locator('.jade-publish-dialog').waitFor({ state: 'visible', timeout: 4000 })
    await page.locator('.jade-publish-badge-connected').waitFor({ state: 'visible', timeout: 4000 })

    r.check(pubStatusFetches >= 1, 'opening PublishExport triggers lazy /api/pub_status discovery', pubStatusFetches)
    r.eq(await page.locator('.jade-pub-tpl-card').count(), 5, 'PublishExport displays all 5 publication template cards')

    // Select academic template, B5 paper, 2 columns, 12pt, HTML format -> run export
    await page.locator('.jade-pub-tpl-academic').click()
    await page.locator('.jade-pub-paper-iso-b5').click()
    await page.locator('.jade-pub-col-2').click()
    await page.locator('.jade-pub-fs-12pt').click()
    await page.locator('.jade-pub-fmt-html').click()
    const outVal = await page.locator('.jade-pub-out-input').inputValue()
    r.check(outVal.endsWith('.html'), 'switching format to HTML updates output extension', outVal)

    await page.locator('.jade-pub-btn-export').click()
    await page.locator('.jade-publish-receipt').waitFor({ state: 'visible', timeout: 5000 })
    const receiptText = await page.locator('.jade-publish-receipt').innerText()
    r.check(receiptText.includes('出版导出成功') && receiptText.includes('SHA-256'), 'export receipt displays success & SHA-256', receiptText)

    // Verify real file on disk contains unsaved dirty buffer, while original .ad file on disk is untouched
    const exportedAbs = path.join(ws, outVal)
    r.check(fs.existsSync(exportedAbs), 'exported HTML artifact exists on disk', exportedAbs)
    r.check(fs.readFileSync(exportedAbs, 'utf8').includes('未保存内存脏稿段'), 'exported artifact rendered from unsaved in-memory snapshot')
    r.check(eqBuf(readBytes(DOC_ABS), origBytes), 'source .ad document on disk is 100% untouched after UI export')

    // Trigger "在 AutoPub 中深入精排" handoff receipt
    await page.locator('.jade-pub-btn-handoff').click()
    await page.locator('.jade-publish-handoff-receipt').waitFor({ state: 'visible', timeout: 4000 })
    const handoffText = await page.locator('.jade-publish-handoff-receipt').innerText()
    r.check(handoffText.includes('PLAN-044 expected_version'), 'handoff receipt displays PLAN-044 conflict guard', handoffText)

    // Capture Connected Dark screenshot
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v02-publish-brick-connected-dark.png') })

    // Toggle to Light mode and capture Connected Light screenshot
    await page.evaluate(() => window.__autoJadeApp.ActToggleTheme())
    await page.waitForTimeout(120)
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v02-publish-brick-connected-light.png') })
    await page.evaluate(() => window.__autoJadeApp.ActToggleTheme())
    await page.waitForTimeout(80)

    // Escape closes dialog & returns focus to .cm-content
    await page.keyboard.press('Escape')
    await page.locator('.jade-publish-dialog').waitFor({ state: 'hidden', timeout: 4000 })
    await page.waitForTimeout(80)
    const focusedEditor = await page.evaluate(() => Boolean(document.activeElement?.closest?.('.cm-content, .cm-editor')))
    r.eq(focusedEditor, true, 'Escape closes PublishExport dialog & returns focus to .cm-content')

    // Verify Ctrl+Shift+P Command Palette can also open PublishExport Brick
    await page.keyboard.press('Control+Shift+P')
    await page.locator('.jade-cmd-palette').waitFor({ state: 'visible', timeout: 4000 })
    await page.locator('.jade-cmd-palette-input').fill('出版')
    await page.waitForTimeout(60)
    const paletteHits = await page.locator('.jade-cmd-item').count()
    r.check(paletteHits >= 2, 'Ctrl+Shift+P finds both publishing commands', paletteHits)
    await page.keyboard.press('Enter')
    await page.locator('.jade-publish-dialog').waitFor({ state: 'visible', timeout: 4000 })
    await page.keyboard.press('Escape')
    await page.locator('.jade-publish-dialog').waitFor({ state: 'hidden', timeout: 4000 })

    r.eq(await page.evaluate(() => window.__autoJadeStore.active_rev.value), dirtyRevBefore, 'PublishExport flow never bumps active_rev')
    r.eq(pageErrors.length, 0, 'zero uncaught pageerrors in connected state')
    await ctx.close()
  } finally {
    await sess1.stop()
    await mock.stop()
  }

  // ===== PART 2: UNAVAILABLE / GRACEFUL FALLBACK STATE =====
  const sess2 = await ensureVue('v02-fallback', {
    ws,
    backCwd: RUNTIME,
    backPort: BACK_PORT + 2,
    frontPort: FRONT_PORT + 2,
    backEnv: {
      AUTO_JADE_DATA_DIR: dataDir,
      AUTO_JADE_PUB_PROVIDER: 'none',
    },
  })
  prepMs += sess2.prepMs

  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' })
    const page = await ctx.newPage()
    const pageErrors = []
    page.on('pageerror', (err) => pageErrors.push(String(err)))

    await page.goto(sess2.url)
    await page.locator('.jade-ribbon').waitFor({ state: 'visible', timeout: 10000 })
    await page.evaluate((p) => window.__autoJadeStore.Open(p), DOC_REL)
    for (let i = 0; i < 60; i++) {
      if ((await page.evaluate(() => window.__autoJadeStore.active_path.value)) === DOC_REL) break
      await page.waitForTimeout(20)
    }
    const revBefore = await page.evaluate(() => window.__autoJadeStore.active_rev.value)

    // Open via Ctrl+Shift+P -> enter "出版级导出"
    await page.keyboard.press('Control+Shift+P')
    await page.locator('.jade-cmd-palette-input').fill('出版级导出')
    await page.waitForTimeout(50)
    await page.keyboard.press('Enter')
    await page.locator('.jade-publish-fallback-card').waitFor({ state: 'visible', timeout: 4000 })

    const fallbackText = await page.locator('.jade-publish-fallback-card').innerText()
    r.check(fallbackText.includes('未检测到 AutoPub 出版服务'), 'unavailable state shows honest amber fallback banner', fallbackText)
    const exportDisabled = await page.locator('.jade-pub-btn-export').isDisabled()
    r.eq(exportDisabled, true, 'export button is genuinely disabled in unavailable state')

    // Capture Fallback Dark screenshot
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v02-publish-brick-fallback-dark.png') })

    // Click fallback "导出原文副本" (spy on __autoJadeTriggerExport)
    await page.evaluate(() => {
      window.__pubFallbackExported = null
      const orig = window.__autoJadeTriggerExport
      window.__autoJadeTriggerExport = (name, content) => {
        window.__pubFallbackExported = { name, len: String(content || '').length }
        return orig?.(name, content)
      }
    })
    await page.locator('.jade-publish-fallback-copy').click()
    await page.waitForTimeout(100)
    const fb = await page.evaluate(() => window.__pubFallbackExported)
    r.check(Boolean(fb && fb.len > 0), 'fallback Export Source Copy triggers cleanly', JSON.stringify(fb))

    r.eq(await page.evaluate(() => window.__autoJadeStore.active_rev.value), revBefore, 'fallback flow causes zero active_rev bump')
    r.eq(await page.evaluate(() => window.__autoJadeStore.active_dirty.value), false, 'fallback flow causes zero dirty mutation')
    r.check(eqBuf(readBytes(DOC_ABS), origBytes), 'source document remains 100% untouched after fallback flow')
    r.eq(pageErrors.length, 0, 'zero uncaught pageerrors in fallback state')
    await ctx.close()
  } finally {
    await sess2.stop()
  }
} finally {
  await browser.close()
  fs.rmSync(RUNTIME, { recursive: true, force: true })
}

const wallMs = Math.round(t0() - wallStart)
r.finish({ wallMs, prepMs })
