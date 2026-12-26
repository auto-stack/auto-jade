// tests/default-editor/070/v02-slides-and-mindmap-vue.test.mjs
// V-02/AC-02: Headless Chromium E2E test for PLAN-070 AutoSlides & Interactive Mindmap View:
//   - Edit active document in-memory (leaving it dirty without saving -> ZERO disk writes)
//   - Open AutoSlides via Ctrl+Shift+M: live dirty content + emerald "实时同步未保存草稿" pill
//   - Keyboard navigation: ArrowRight / ArrowLeft / End / Home
//   - O opens thumbnail overview grid & clicking thumbnail jumps slide
//   - N toggles speaker notes drawer displaying extracted <!-- note: ... -->
//   - T toggles Dark/Light presentation theme independently without mutating workspace or host theme
//   - Layered Escape: 1st Escape closes overview ONLY -> 2nd Escape closes AutoSlides & returns focus to .cm-content
//   - Open Mindmap via Ctrl+Shift+P Command Palette & Ribbon (.jade-ribbon-mindmap)
//   - Verify SVG cubic Bezier paths & branch colors, collapse/expand (+K badge updates visible nodes), zoom/fit
//   - Click heading node at exact line 28 -> closes Mindmap, jumps editor to Ln 28, focuses .cm-content,
//     with ZERO disk writes and ZERO mutation to document content, active_rev, or active_dirty
//   - Verify XSS payload (<img src=x onerror="window.__xss070=1">) strictly escaped in both views
//   - Capture genuine Dark & Light screenshots in /home/zpm/autostack/plan-artifacts/plan-070/
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { ARTIFACTS_DIR, eqBuf, readBytes, recorder, snapshotDir, t0 } from './lib/recorder.mjs'
import { ensureVue } from './lib/session.mjs'

const CASE_ID = '070-v02-slides-and-mindmap-vue'
const r = recorder(CASE_ID)

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jade070-v02-'))
const ws = path.join(tmpRoot, 'ws')
const userDataDir = path.join(tmpRoot, 'userdata')
fs.mkdirSync(path.join(ws, 'notes'), { recursive: true })
fs.mkdirSync(userDataDir, { recursive: true })
fs.mkdirSync(ARTIFACTS_DIR, { recursive: true })

// Construct rich architecture document with exact 1-based line 28 == "## 多维视图"
const docLines = [
  '---', // 1
  'title: AutoJade 架构总览', // 2
  '---', // 3
  '# AutoJade 架构总览', // 4
  '', // 5
  '## 本地优先知识引擎架构', // 6
  '', // 7
  '- 毫秒级增量解析与零写盘预览', // 8
  '- 源码级双向绑定与实时同步', // 9
  '- 纯本地 Markdown 无锁定存储', // 10
  '', // 11
  '```ts', // 12
  'import { engine } from "@autojade/core";', // 13
  'await engine.syncDraft({ zeroDiskWrite: true });', // 14
  '```', // 15
  '<!-- note: 强调零写盘与毫秒级切换 -->', // 16
  '', // 17
  '---', // 18
  '', // 19
  '## 无损存储层', // 20
  '', // 21
  '- UTF-8 字节区间', // 22
  '- PLAN-044 原子保存', // 23
  '- 防注入测试 <img src=x onerror="window.__xss070=1">', // 24
  '<!-- note: 第二页备注：逐字节校验保障零数据丢失 -->', // 25
  '', // 26
  '---', // 27
  '## 多维视图', // 28  <-- EXACT LINE 28 TARGET!
  '', // 29
  '- 知识图谱', // 30
  '- AutoBase', // 31
  '- AutoCanvas', // 32
  '', // 33
  '---', // 34
  '', // 35
  '## 智能与自愈', // 36
  '', // 37
  '- 知识库健康巡检', // 38
  '- 周期日历复盘', // 39
  '- 本地 AI 副驾驶', // 40
]
if (docLines[27] !== '## 多维视图') {
  throw new Error(`Fixture sanity failed: expected line 28 to be "## 多维视图", got "${docLines[27]}"`)
}

const docPath = path.join(ws, 'notes', '架构总览.ad')
const docOrigBuf = Buffer.from(docLines.join('\n') + '\n', 'utf8')
fs.writeFileSync(docPath, docOrigBuf)

const session = await ensureVue('v02', {
  ws,
  backEnv: { AUTO_JADE_USER_DATA_DIR: userDataDir },
})

const browser = await chromium.launch({ headless: true })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const start = t0()

try {
  await page.goto(session.url, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.jade-ribbon-slides', { timeout: 10000 })
  await page.waitForSelector('.jade-ribbon-mindmap', { timeout: 5000 })

  // Open notes/架构总览.ad and apply an unsaved in-memory edit (dirty === true, ZERO disk writes!)
  const liveDirtyMarker = '实时脏草稿要点-070'
  await page.evaluate(async (marker) => {
    const app = window.__autoJadeApp
    const st = window.__autoJadeStore
    app?.OpenLink?.('notes/架构总览.ad')
    for (let i = 0; i < 60; i++) {
      if ((st?.active_path?.value ?? st?.active_path) === 'notes/架构总览.ad') break
      await new Promise((res) => setTimeout(res, 25))
    }
    const cur = String(st?.active_body?.value ?? st?.active_body ?? '')
    // Append marker at the end of line 10 (keeps line 28 at EXACTLY line 28!)
    const edited = cur.replace('- 纯本地 Markdown 无锁定存储', `- 纯本地 Markdown 无锁定存储（${marker}）`)
    st?.SrcEdit?.(edited)
  }, liveDirtyMarker)

  await page.waitForFunction(
    (marker) => {
      const st = window.__autoJadeStore
      return (
        Boolean(st?.active_dirty?.value ?? st?.active_dirty) &&
        String(st?.active_body?.value ?? st?.active_body ?? '').includes(marker)
      )
    },
    liveDirtyMarker,
    { timeout: 5000 },
  )

  // Wait briefly for PLAN-051 80ms draft checkpoint debounce after SrcEdit before snapshotting workspace
  await page.waitForTimeout(200)
  const wsSnapAfterEdit = snapshotDir(ws)

  const preState = await page.evaluate(() => {
    const st = window.__autoJadeStore
    return {
      rev: Number(st?.active_rev?.value ?? st?.active_rev ?? 0),
      dirty: Boolean(st?.active_dirty?.value ?? st?.active_dirty),
      body: String(st?.active_body?.value ?? st?.active_body ?? ''),
    }
  })
  r.eq(preState.dirty, true, 'active doc has unsaved in-memory dirty edit before opening AutoSlides')

  const ensureTheme = async (wantDark) => {
    const isDark = await page.evaluate(() => document.documentElement.classList.contains('dark'))
    if (isDark !== wantDark) {
      await page.evaluate(() => window.__autoJadeApp?.ActToggleTheme?.())
      await page.waitForFunction((w) => document.documentElement.classList.contains('dark') === w, wantDark, { timeout: 3000 })
      await page.waitForTimeout(120)
    }
  }

  // ==================== 1. AutoSlides Immersive Presentation Mode ====================
  await ensureTheme(true)
  await page.keyboard.press('Control+Shift+M')
  await page.waitForSelector('.jade-slides-overlay .jade-slides-card', { timeout: 6000 })
  r.check(await page.locator('.jade-slides-overlay').isVisible(), 'Ctrl+Shift+M opens fullscreen .jade-slides-overlay')

  const slide1Text = await page.locator('.jade-slides-card').innerText()
  r.check(slide1Text.includes(liveDirtyMarker), 'AutoSlides projects live unsaved dirty edit without saving')
  const dirtyPillText = await page.locator('.jade-slides-dirty-pill').innerText()
  r.check(dirtyPillText.includes('实时同步未保存草稿'), 'AutoSlides displays emerald 实时同步未保存草稿 pill', dirtyPillText)
  r.eq(await page.locator('.jade-slides-page-ind').innerText(), '第 1 / 4 页', 'slide counter shows 第 1 / 4 页')

  // Open speaker notes drawer via N key & verify extracted note
  await page.keyboard.press('n')
  await page.waitForSelector('.jade-slides-notes-drawer', { timeout: 3000 })
  const noteText = await page.locator('.jade-slides-notes-drawer').innerText()
  r.check(noteText.includes('强调零写盘与毫秒级切换'), 'N key toggles speaker notes drawer with extracted note', noteText)

  // Capture genuine Dark & Light AutoSlides screenshots (showing dirty pill, code block, controls, speaker notes!)
  await ensureTheme(true)
  r.eq(await page.evaluate(() => document.documentElement.classList.contains('dark')), true, 'Dark theme verified for AutoSlides screenshot')
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v01-autoslides-dark.png') })

  await ensureTheme(false)
  r.eq(await page.evaluate(() => document.documentElement.classList.contains('dark')), false, 'Light theme verified for AutoSlides screenshot')
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v01-autoslides-light.png') })

  await ensureTheme(true)

  // Independent T key toggles slide presentation theme without changing host dark_mode
  const themeBeforeT = await page.locator('.jade-slides-shell').getAttribute('data-slide-theme')
  await page.keyboard.press('t')
  const themeAfterT = await page.locator('.jade-slides-shell').getAttribute('data-slide-theme')
  r.check(themeBeforeT === 'dark' && themeAfterT === 'light', 'T key toggles slide theme dark -> light independently', { themeBeforeT, themeAfterT })
  r.eq(await page.evaluate(() => document.documentElement.classList.contains('dark')), true, 'T key leaves host document dark class untouched')
  await page.keyboard.press('t') // restore dark

  // Keyboard navigation: ArrowRight -> Slide 2 (also check XSS payload escaped!), End -> Slide 4, Home -> Slide 1, ArrowLeft
  await page.keyboard.press('ArrowRight')
  r.eq(await page.locator('.jade-slides-page-ind').innerText(), '第 2 / 4 页', 'ArrowRight advances to 第 2 / 4 页')
  r.eq(await page.evaluate(() => window.__xss070), undefined, 'XSS payload in slide 2 strictly escaped')

  await page.keyboard.press('End')
  r.eq(await page.locator('.jade-slides-page-ind').innerText(), '第 4 / 4 页', 'End jumps to last slide (第 4 / 4 页)')

  await page.keyboard.press('Home')
  r.eq(await page.locator('.jade-slides-page-ind').innerText(), '第 1 / 4 页', 'Home jumps back to 第 1 / 4 页')

  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowLeft')
  r.eq(await page.locator('.jade-slides-page-ind').innerText(), '第 1 / 4 页', 'ArrowLeft moves back to 第 1 / 4 页')

  // O key opens slide thumbnail overview grid; clicking thumbnail 3 jumps to slide 3
  await page.keyboard.press('o')
  await page.waitForSelector('.jade-slides-overview .jade-slides-thumb', { timeout: 3000 })
  r.eq(await page.locator('.jade-slides-thumb').count(), 4, 'O key opens overview grid with 4 slide thumbnails')
  await page.locator('.jade-slides-thumb[data-slide-idx="2"]').click()
  await page.waitForFunction(() => !document.querySelector('.jade-slides-overview'), { timeout: 3000 })
  r.eq(await page.locator('.jade-slides-page-ind').innerText(), '第 3 / 4 页', 'clicking slide thumbnail jumps to 第 3 / 4 页 and closes overview')

  // Layered Escape: open overview with O -> 1st Escape closes overview ONLY -> 2nd Escape closes AutoSlides & focuses .cm-content
  await page.keyboard.press('o')
  await page.waitForSelector('.jade-slides-overview', { timeout: 3000 })
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !document.querySelector('.jade-slides-overview'), { timeout: 3000 })
  r.check(await page.locator('.jade-slides-overlay').isVisible(), '1st Escape closes overview grid while keeping AutoSlides open')

  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !document.querySelector('.jade-slides-overlay'), { timeout: 4000 })
  await page.waitForFunction(
    () => Boolean(document.activeElement && document.activeElement.closest?.('.cm-content')),
    { timeout: 4000 },
  )
  r.check(true, '2nd Escape closes AutoSlides and returns focus cleanly to .cm-content')

  // Verify ZERO disk writes & ZERO rev/dirty mutation after AutoSlides session
  r.check(eqBuf(readBytes(docPath), docOrigBuf), 'AutoSlides produces ZERO disk writes on active document')
  r.eq(snapshotDir(ws), wsSnapAfterEdit, 'AutoSlides leaves entire workspace tree byte-identical')

  // F-01 Regression: AutoSlides mutual exclusion with HybridSearchModal & zero keystroke hijacking in inputs
  await page.keyboard.press('Control+Shift+M')
  await page.waitForSelector('.jade-slides-overlay .jade-slides-card', { timeout: 4000 })
  await page.keyboard.press('Control+Shift+H')
  await page.waitForSelector('.jade-hybrid-modal input', { timeout: 4000 })
  const f01OpenState = await page.evaluate(() => {
    const st = window.__autoJadeStore
    return {
      slidesOpen: Boolean(st?.slides_open?.value ?? st?.slides_open),
      hybridOpen: Boolean(st?.hybrid_open?.value ?? st?.hybrid_open),
    }
  })
  r.eq(f01OpenState.slidesOpen, false, 'F-01: Ctrl+Shift+H while AutoSlides open closes slides_open')
  r.eq(f01OpenState.hybridOpen, true, 'F-01: Ctrl+Shift+H opens hybrid_open cleanly')
  // Wait for HybridSearchModal initial async search render to settle before focusing & typing (zero DOM-replace focus race)
  await page.waitForSelector('.jade-hybrid-modal .jade-hs-results, .jade-hybrid-modal .jade-hs-empty:not(.jade-hs-loading)', {
    timeout: 5000,
  })
  const hsInput = page.locator('.jade-hybrid-modal .jade-hs-query-input')
  await hsInput.click()
  await page.keyboard.type('not ')
  r.eq(await hsInput.inputValue(), 'not ', 'F-01: typing "not " into HybridSearch input has zero swallowed keystrokes')
  await page.keyboard.press('Escape')
  await page.waitForFunction(
    () => !Boolean(window.__autoJadeStore?.hybrid_open?.value ?? window.__autoJadeStore?.hybrid_open),
    { timeout: 4000 },
  )
  r.check(true, 'F-01: Escape closes HybridSearchModal cleanly')

  // ==================== 2. Interactive Document Mindmap View ====================
  // Open via Ctrl+Shift+P Command Palette ("打开文档思维导图 (Mindmap)")
  await page.keyboard.press('Control+Shift+P')
  await page.waitForSelector('.jade-cmd-palette-input', { timeout: 4000 })
  await page.fill('.jade-cmd-palette-input', '打开文档思维导图')
  await page.waitForSelector('.jade-cmd-item', { timeout: 4000 })
  await page.locator('.jade-cmd-item').first().click()
  await page.waitForSelector('.jade-mindmap-overlay .jade-mm-node', { timeout: 6000 })
  r.check(await page.locator('.jade-mindmap-overlay').isVisible(), 'Ctrl+Shift+P opens .jade-mindmap-overlay')

  // Verify SVG cubic Bezier edges, multi-branch colors, live dirty pill, and XSS escaping
  const mmStats = await page.evaluate(() => {
    const edges = Array.from(document.querySelectorAll('.jade-mm-edge'))
    const nodes = Array.from(document.querySelectorAll('.jade-mm-node'))
    const colors = new Set(edges.map((e) => e.getAttribute('stroke')))
    const validBezier = edges.length > 0 && edges.every((e) => (e.getAttribute('d') || '').includes(' C '))
    return { edgeCount: edges.length, nodeCount: nodes.length, colorCount: colors.size, validBezier }
  })
  r.check(mmStats.validBezier && mmStats.edgeCount >= 10, 'Mindmap renders SVG cubic Bezier edges', mmStats)
  r.check(mmStats.colorCount >= 3, 'Mindmap applies distinct colors across top-level branches', mmStats)
  r.eq(await page.evaluate(() => window.__xss070), undefined, 'XSS payload in Mindmap node strictly escaped')

  // Collapse branch "智能与自愈" (line 36, has 3 leaf children) -> shows +3 badge and reduces visible node count by 3
  const nodesBeforeCollapse = await page.locator('.jade-mm-node').count()
  const collapseBtn = page.locator('.jade-mm-collapse-btn[data-collapse-id="mm-h-36"]')
  await collapseBtn.click()
  await page.waitForSelector('.jade-mm-collapse-btn[data-collapse-id="mm-h-36"].is-collapsed', { timeout: 3000 })
  const badgeText = await page.locator('.jade-mm-collapse-btn[data-collapse-id="mm-h-36"]').innerText()
  const nodesAfterCollapse = await page.locator('.jade-mm-node').count()
  r.eq(badgeText, '+3', 'collapsed branch displays +3 hidden descendant badge')
  r.eq(nodesAfterCollapse, nodesBeforeCollapse - 3, 'collapsing branch hides exactly 3 descendant nodes')

  // Hover line 28 node ("多维视图") and capture genuine Dark & Light Mindmap screenshots
  await page.locator('.jade-mm-node[data-line="28"]').hover()
  await page.waitForTimeout(160)

  await ensureTheme(true)
  r.eq(await page.evaluate(() => document.documentElement.classList.contains('dark')), true, 'Dark theme verified for Mindmap screenshot')
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v02-mindmap-dark.png') })

  await ensureTheme(false)
  r.eq(await page.evaluate(() => document.documentElement.classList.contains('dark')), false, 'Light theme verified for Mindmap screenshot')
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v02-mindmap-light.png') })

  await ensureTheme(true)

  // Expand collapsed branch again -> restores visible node count
  await page.locator('.jade-mm-collapse-btn[data-collapse-id="mm-h-36"]').click()
  await page.waitForFunction(
    (expected) => document.querySelectorAll('.jade-mm-node').length === expected,
    nodesBeforeCollapse,
    { timeout: 3000 },
  )
  r.check(true, 'clicking +3 badge expands branch and restores full node count')

  // Test Zoom-in & Fit controls
  const zoomBefore = await page.locator('.jade-mm-zoom-pct').innerText()
  await page.click('.jade-mm-zoom-in')
  const zoomAfterIn = await page.locator('.jade-mm-zoom-pct').innerText()
  r.check(zoomAfterIn !== zoomBefore, 'zoom-in control updates scale percentage', { zoomBefore, zoomAfterIn })
  await page.click('.jade-mm-zoom-fit')
  const zoomAfterFit = await page.locator('.jade-mm-zoom-pct').innerText()
  r.check(/^\d+%$/.test(zoomAfterFit), 'fit-to-view control computes valid scale percentage', zoomAfterFit)

  // Click heading node at exact line 28 ("## 多维视图") -> closes Mindmap & jumps active editor to Ln 28!
  await page.locator('.jade-mm-node[data-line="28"]').click()
  await page.waitForFunction(() => !document.querySelector('.jade-mindmap-overlay'), { timeout: 4000 })
  await page.waitForFunction(
    () => {
      const st = window.__autoJadeStore
      return Number(st?.cursor_line?.value ?? st?.cursor_line ?? 0) === 28
    },
    { timeout: 4000 },
  )
  await page.waitForFunction(
    () => Boolean(document.activeElement && document.activeElement.closest?.('.cm-content')),
    { timeout: 4000 },
  )
  const postState = await page.evaluate(() => {
    const st = window.__autoJadeStore
    const statusText = document.querySelector('.jade-status-bar, [class*="status"]')?.textContent || document.body.innerText
    return {
      cursorLine: Number(st?.cursor_line?.value ?? st?.cursor_line ?? 0),
      rev: Number(st?.active_rev?.value ?? st?.active_rev ?? 0),
      dirty: Boolean(st?.active_dirty?.value ?? st?.active_dirty),
      body: String(st?.active_body?.value ?? st?.active_body ?? ''),
      hasLine28: statusText.includes('行 28') || statusText.includes('Ln 28'),
      statusText: statusText.slice(-120),
    }
  })
  r.eq(postState.cursorLine, 28, 'clicking Mindmap node jumps cursor_line to exact line 28')
  r.check(postState.hasLine28, 'status bar displays exact line 28 (行 28) after Mindmap node click', postState.statusText)
  r.eq(postState.rev, preState.rev, 'Mindmap jump preserves active_rev without mutation')
  r.eq(postState.dirty, true, 'Mindmap jump preserves active_dirty state')
  r.eq(postState.body, preState.body, 'Mindmap jump leaves document body 100% unchanged')

  // Open Mindmap via Left Ribbon icon (.jade-ribbon-mindmap) & close via Escape returning focus to .cm-content
  await page.click('.jade-ribbon-mindmap')
  await page.waitForSelector('.jade-mindmap-overlay .jade-mm-node', { timeout: 4000 })
  r.check(await page.locator('.jade-mindmap-overlay').isVisible(), 'Ribbon .jade-ribbon-mindmap opens Mindmap overlay')

  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !document.querySelector('.jade-mindmap-overlay'), { timeout: 4000 })
  await page.waitForFunction(
    () => Boolean(document.activeElement && document.activeElement.closest?.('.cm-content')),
    { timeout: 4000 },
  )
  r.check(true, 'Escape closes Mindmap overlay and returns focus cleanly to .cm-content')

  // Final strict ZERO disk writes check across entire workspace!
  r.check(eqBuf(readBytes(docPath), docOrigBuf), 'end-to-end AutoSlides + Mindmap produces ZERO disk writes')
  r.eq(snapshotDir(ws), wsSnapAfterEdit, 'entire workspace snapshot byte-identical after all operations')
} finally {
  await browser.close()
  await session.stop()
  fs.rmSync(tmpRoot, { recursive: true, force: true })
}

const out = r.done(Math.round(t0() - start))
if (!out.ok) process.exit(1)
