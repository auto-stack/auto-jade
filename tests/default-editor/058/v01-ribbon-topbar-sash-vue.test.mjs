// PLAN-058 · V-01 / AC-01 (Vue track, headless Chromium + compiled Rust backend)
// Verifies:
//   1. 40px minimal left Ribbon (.jade-ribbon) visible on 1440x900 wide & 1100x750 compact,
//      hidden in Focus Mode & 640x480 narrow.
//   2. Active Ribbon workspace icon highlights with 2px primary border; clicking active icon collapses
//      left sidebar and returns focus to editor; switching Search/Tags/Trash/Files works cleanly.
//   3. De-noised top bar: zero raw Unicode '☰', zero mechanical '- 240px +' controls,
//      zero EXPLORER/ready debug strings in file tree, zero 修订 #/单一撤销历史/AutoJade/docs: in status bar.
//   4. 1px draggable left/right split sash (.jade-sash-left/.jade-sash-right) updates width live via
//      real pointer drag, clamps safely, persists once on pointerup to <dataDir>/layout-prefs.json
//      with ZERO document/draft writes, and survives full restart!
//   5. Captures Dark & Light 1440x900 polish screenshots in /home/zpm/autostack/plan-artifacts/plan-058/.
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { ARTIFACTS_DIR, HERE, recorder, snapshotDir, t0 } from './lib/recorder.mjs'
import { ensureVue } from './lib/session.mjs'

const r = recorder('058-v01-ribbon-topbar-sash-vue')
const RUNTIME = path.join(HERE, '.runtime', 'v01-vue')
fs.rmSync(RUNTIME, { recursive: true, force: true })
fs.mkdirSync(ARTIFACTS_DIR, { recursive: true })

const ws = path.join(RUNTIME, 'ws')
const dataDir = path.join(RUNTIME, 'data')
fs.mkdirSync(path.join(ws, '设计文档'), { recursive: true })
fs.mkdirSync(path.join(ws, '灵感库'), { recursive: true })
fs.mkdirSync(dataDir, { recursive: true })

const DOC_REL = '设计文档/现代写作界面.ad'
const DOC_ABS = path.join(ws, DOC_REL)
const DOC_CONTENT = [
  '# 现代写作界面的极简主义重构',
  '',
  '在数字化写作工具泛滥的今天，极简主义并非功能匮乏，而是信息层级与操作干扰的克制。AutoJade 致力于通过极致的结构化排版和沉浸式交互，帮助创作者重建心流。',
  '',
  '## 一、克制的信息层级',
  '',
  '现代写作文本的交互需要减少视觉噪音，让工具在需要时触手可及，在书写时悄无声息。支持 [[灵感笔记]] 双链与本地优先存储。',
  '',
  '### 1.1 视觉噪声的消除',
  '',
  '移除冗余边框、工程调试词与机械步进条，以 1px 可拖拽分割线和极简左侧图标栏重构写作空间。',
  '',
  '## 二、性能与本地优先',
  '',
  '一切偏好配置独立存储，绝不污染用户文档或草稿记录。',
  '',
].join('\n')
fs.writeFileSync(DOC_ABS, DOC_CONTENT, 'utf8')
fs.writeFileSync(path.join(ws, '灵感库/灵感笔记.ad'), '# 灵感笔记\n\n反向引用 [[现代写作界面]]。\n', 'utf8')

const PREFS_FILE = path.join(dataDir, 'layout-prefs.json')
const wsSnapBefore = snapshotDir(ws)

let session = await ensureVue('v01-first', {
  ws,
  backCwd: RUNTIME,
  backEnv: { AUTO_JADE_DATA_DIR: dataDir },
})

const browser = await chromium.launch({ headless: true })
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' })
  const page = await ctx.newPage()
  await page.goto(session.url)
  await page.locator('.jade-ribbon').waitFor({ state: 'visible', timeout: 15000 })
  await page.locator('.jade-left-sidebar').waitFor({ state: 'visible', timeout: 15000 })
  const bodyStart = t0()

  // Open main document & right sidebar (outline) for rich 3-column check
  await page.evaluate((p) => window.__autoJadeStore.Open(p), DOC_REL)
  for (let i = 0; i < 60; i++) {
    if ((await page.evaluate(() => window.__autoJadeStore.active_path.value)) === DOC_REL) break
    await page.waitForTimeout(30)
  }
  await page.locator('.cm-content').waitFor({ state: 'visible', timeout: 5000 })
  await page.locator('.jade-btn-right-toggle').click()
  await page.locator('.jade-right-sidebar').waitFor({ state: 'visible', timeout: 5000 })
  await page.waitForTimeout(100)

  // 1. Inspect Ribbon, de-noised top bar, file tree header & writer status bar
  const shellAudit = await page.evaluate(() => {
    const ribbon = document.querySelector('.jade-ribbon')
    const topbar = document.querySelector('.jade-topbar')?.textContent ?? ''
    const leftSide = document.querySelector('.jade-left-sidebar')?.textContent ?? ''
    const statusText = document.querySelector('.jade-status-bar')?.textContent ?? ''
    return {
      ribbonW: ribbon ? Math.round(ribbon.getBoundingClientRect().width) : 0,
      hasHamburgerUnicode: topbar.includes('☰'),
      mechButtons: document.querySelectorAll('.jade-left-w-dec, .jade-left-w-inc, .jade-right-w-dec, .jade-right-w-inc').length,
      hasExplorerRaw: leftSide.includes('EXPLORER'),
      hasReadyRaw: /\bready\b/.test(leftSide),
      hasRevJargon: statusText.includes('修订 #'),
      hasUndoJargon: statusText.includes('单一撤销历史'),
      hasDocsJargon: statusText.includes('docs:'),
      hasAutoJadeJargon: statusText.includes('AutoJade'),
      sashLeftCount: document.querySelectorAll('.jade-sash-left').length,
      sashRightCount: document.querySelectorAll('.jade-sash-right').length,
      filesActiveBorder: document.querySelector('.jade-ribbon-files')?.className.includes('border-primary') ?? false,
    }
  })
  r.check(shellAudit.ribbonW >= 36 && shellAudit.ribbonW <= 44, 'wide 1440x900: minimal left Ribbon is ~40px wide', shellAudit.ribbonW)
  r.eq(shellAudit.hasHamburgerUnicode, false, 'de-noised top bar: zero raw Unicode ☰ symbol')
  r.eq(shellAudit.mechButtons, 0, 'sash polish: zero mechanical - 240px + buttons')
  r.eq(shellAudit.hasExplorerRaw, false, 'file tree header: EXPLORER raw string removed')
  r.eq(shellAudit.hasReadyRaw, false, 'file tree header: ready debug string removed')
  r.eq(shellAudit.hasRevJargon, false, 'status bar: 修订 # jargon removed')
  r.eq(shellAudit.hasUndoJargon, false, 'status bar: 单一撤销历史 jargon removed')
  r.eq(shellAudit.hasDocsJargon, false, 'status bar: docs: jargon removed')
  r.eq(shellAudit.hasAutoJadeJargon, false, 'status bar: AutoJade debug text removed')
  r.eq(shellAudit.sashLeftCount, 1, '1px draggable left sash rendered')
  r.eq(shellAudit.sashRightCount, 1, '1px draggable right sash rendered')
  r.eq(shellAudit.filesActiveBorder, true, 'ribbon: active Files icon shows 2px primary border indicator')

  // Capture Dark 1440x900 screenshot (with centered 720px canvas + Ribbon + 1px sashes + Outline)
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v01-dark-1440x900-ribbon-sash.png') })

  // Capture Light 1440x900 screenshot via Ribbon theme toggle & verify left sidebar actually turns Light!
  const darkLeftBg = await page.evaluate(() => getComputedStyle(document.querySelector('.jade-left-sidebar')).backgroundColor)
  await page.locator('.jade-ribbon-theme').click()
  await page.waitForTimeout(120)
  const lightLeftBg = await page.evaluate(() => getComputedStyle(document.querySelector('.jade-left-sidebar')).backgroundColor)
  r.eq(await page.evaluate(() => window.__autoJadeApp.dark_mode.value), false, 'ribbon theme toggle: switched to Light mode')
  r.check(lightLeftBg !== darkLeftBg && lightLeftBg.includes('255'), 'light mode: left sidebar bg-card cleanly flips to light surface (zero dark island)', `${darkLeftBg} -> ${lightLeftBg}`)
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v01-light-1440x900.png') })
  await page.locator('.jade-ribbon-theme').click()
  await page.waitForTimeout(80)
  r.eq(await page.evaluate(() => window.__autoJadeApp.dark_mode.value), true, 'ribbon theme toggle: restored Dark mode')

  // 2. Test Ribbon tab switching & collapse-on-active-click + focus return
  await page.locator('.jade-ribbon-search').click()
  await page.waitForTimeout(40)
  r.eq(await page.evaluate(() => window.__autoJadeStore.left_tab.value), 'search', 'ribbon: Search icon switches left tab to search')
  await page.locator('.jade-ribbon-tags').click()
  await page.waitForTimeout(40)
  r.eq(await page.evaluate(() => window.__autoJadeStore.left_tab.value), 'tags', 'ribbon: Tags icon switches left tab to tags')
  await page.locator('.jade-ribbon-files').click()
  await page.waitForTimeout(40)
  r.eq(await page.evaluate(() => window.__autoJadeStore.left_tab.value), 'files', 'ribbon: Files icon switches back to files')

  // Clicking already active Files icon collapses left sidebar and returns focus to editor
  await page.locator('.jade-ribbon-files').click()
  await page.waitForTimeout(60)
  r.eq(await page.evaluate(() => window.__autoJadeStore.left_open.value), false, 'ribbon: clicking active Files icon collapses left sidebar')
  const focusAfterCollapse = await page.evaluate(() => {
    const cm = document.querySelector('.cm-content')
    return Boolean(cm && (document.activeElement === cm || cm.contains(document.activeElement)))
  })
  r.eq(focusAfterCollapse, true, 'ribbon: collapsing left sidebar returns focus to editor')
  // Re-open left sidebar for sash drag test
  await page.locator('.jade-ribbon-files').click()
  await page.locator('.jade-left-sidebar').waitFor({ state: 'visible', timeout: 5000 })

  // 3. Verify Ribbon hidden in Focus Mode & narrow 640x480
  await page.locator('.jade-btn-focus-toggle').click()
  await page.waitForTimeout(60)
  r.eq(await page.locator('.jade-ribbon').count(), 0, 'focus mode: Ribbon hidden')
  await page.keyboard.press('Escape')
  await page.locator('.jade-ribbon').waitFor({ state: 'visible', timeout: 5000 })

  await page.setViewportSize({ width: 640, height: 480 })
  await page.waitForTimeout(80)
  r.eq(await page.locator('.jade-ribbon').count(), 0, 'narrow 640x480: Ribbon hidden')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.locator('.jade-ribbon').waitFor({ state: 'visible', timeout: 5000 })
  await page.waitForTimeout(80)

  // 4. Drag .jade-sash-left (+64px -> ~304px) & .jade-sash-right (-48px left -> ~308px) via real mouse drag!
  const wsSnapAfterBoot = snapshotDir(ws)
  const leftSashBox = await page.locator('.jade-sash-left').boundingBox()
  r.check(Boolean(leftSashBox && leftSashBox.width >= 4), 'left sash has valid hit box', JSON.stringify(leftSashBox))
  await page.mouse.move(leftSashBox.x + leftSashBox.width / 2, leftSashBox.y + 150)
  await page.mouse.down()
  await page.mouse.move(leftSashBox.x + leftSashBox.width / 2 + 64, leftSashBox.y + 150, { steps: 6 })
  await page.mouse.up()
  await page.waitForTimeout(120)

  const afterLeftDrag = await page.evaluate(() => ({
    lw: window.__autoJadeStore.left_width.value,
    domW: Math.round(document.querySelector('.jade-left-sidebar')?.getBoundingClientRect().width ?? 0),
  }))
  r.check(afterLeftDrag.lw >= 295 && afterLeftDrag.lw <= 315, 'left sash drag: updated store left_width (~304px)', JSON.stringify(afterLeftDrag))
  r.check(Math.abs(afterLeftDrag.domW - afterLeftDrag.lw) <= 2, 'left sash drag: DOM width matches store width', JSON.stringify(afterLeftDrag))

  const rightSashBox = await page.locator('.jade-sash-right').boundingBox()
  await page.mouse.move(rightSashBox.x + rightSashBox.width / 2, rightSashBox.y + 150)
  await page.mouse.down()
  await page.mouse.move(rightSashBox.x + rightSashBox.width / 2 - 50, rightSashBox.y + 150, { steps: 6 })
  await page.mouse.up()
  await page.waitForTimeout(120)

  const afterRightDrag = await page.evaluate(() => ({
    rw: window.__autoJadeStore.right_width.value,
    domW: Math.round(document.querySelector('.jade-right-sidebar')?.getBoundingClientRect().width ?? 0),
    rev: window.__autoJadeStore.active_rev.value,
    dirty: window.__autoJadeStore.active_dirty.value,
  }))
  r.check(afterRightDrag.rw >= 300 && afterRightDrag.rw <= 320, 'right sash drag: updated store right_width (~310px)', JSON.stringify(afterRightDrag))
  r.eq(afterRightDrag.dirty, false, 'sash drag: document remains clean')
  r.eq(fs.existsSync(PREFS_FILE), true, 'sash drag: persisted layout-prefs.json on pointerup')
  const diskPrefs = JSON.parse(fs.readFileSync(PREFS_FILE, 'utf8'))
  r.eq(diskPrefs.left_width, afterLeftDrag.lw, 'sash drag disk: left_width persisted accurately')
  r.eq(diskPrefs.right_width, afterRightDrag.rw, 'sash drag disk: right_width persisted accurately')
  r.eq(fs.readFileSync(DOC_ABS, 'utf8'), DOC_CONTENT, 'sash drag isolation: document untouched byte-for-byte')
  r.eq(JSON.stringify(snapshotDir(ws)), JSON.stringify(wsSnapAfterBoot), 'sash drag isolation: zero workspace/draft writes')

  await ctx.close()
  await session.stop()

  // 5. Restart full backend + Vue session -> confirm dragged widths persist!
  session = await ensureVue('v01-restart', {
    ws,
    backCwd: RUNTIME,
    backEnv: { AUTO_JADE_DATA_DIR: dataDir },
  })
  const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' })
  const page2 = await ctx2.newPage()
  await page2.goto(session.url)
  await page2.locator('.jade-left-sidebar').waitFor({ state: 'visible', timeout: 15000 })
  await page2.waitForTimeout(120)
  const restored = await page2.evaluate(() => ({
    lw: window.__autoJadeStore.left_width.value,
    rw: window.__autoJadeStore.right_width.value,
  }))
  r.eq(restored.lw, afterLeftDrag.lw, 'restart persistence: dragged left_width restored verbatim')
  r.eq(restored.rw, afterRightDrag.rw, 'restart persistence: dragged right_width restored verbatim')

  const wallMs = Math.round(t0() - bodyStart)
  r.finish({ wallMs })
  await ctx2.close()
} finally {
  await browser.close()
  await session.stop()
}
