// PLAN-056 · V-02 / AC-02 (Vue track, headless Chromium + compiled Rust backend)
// Verifies:
//   1. Responsive breakpoints at 1440x900 (wide), 1100x750 (compact), 640x480 (narrow).
//   2. Narrow window opens dismissible temporary slide-over drawers (left & right),
//      dismissed via Escape, close button (×), and backdrop click, returning focus to editor.
//   3. Light & Dark theme token contrast without editing vendor/themes.
//   4. 150% zoom readability & operability (no permanently trapped/obscured editor).
//   5. Zero document re-serialization, zero active_rev bump, zero disk writes, preserved directional selection!
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { ARTIFACTS_DIR, HERE, recorder, t0 } from './lib/recorder.mjs'
import { ensureVue } from './lib/session.mjs'

const r = recorder('056-v02-narrow-theme-zoom-vue')
const RUNTIME = path.join(HERE, '.runtime', 'v02-vue')
fs.rmSync(RUNTIME, { recursive: true, force: true })
fs.mkdirSync(ARTIFACTS_DIR, { recursive: true })

const ws = path.join(RUNTIME, 'ws')
const dataDir = path.join(RUNTIME, 'data')
fs.mkdirSync(path.join(ws, '笔记库'), { recursive: true })
fs.mkdirSync(dataDir, { recursive: true })

const DOC_REL = '笔记库/窄窗与缩放验证.ad'
const DOC_ABS = path.join(ws, DOC_REL)
const DOC_BYTES = '# 窄窗与主题缩放验证\r\n\r\n## 第一节\r\n保留 CRLF 与选区方向，布局变化绝不触发重写或落盘。\r\n第二段用于测试反向选区锚点与焦点。\r\n'
fs.writeFileSync(DOC_ABS, DOC_BYTES, 'utf8')

const session = await ensureVue('v02', {
  ws,
  backCwd: RUNTIME,
  backEnv: { AUTO_JADE_DATA_DIR: dataDir },
})

const browser = await chromium.launch({ headless: true })
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' })
  const page = await ctx.newPage()
  await page.goto(session.url)
  await page.locator('.jade-left-sidebar').waitFor({ state: 'visible', timeout: 15000 })
  const bodyStart = t0()

  // Open document & establish a backward directional selection (anchor > head)
  await page.evaluate((p) => window.__autoJadeStore.Open(p), DOC_REL)
  for (let i = 0; i < 60; i++) {
    if ((await page.evaluate(() => window.__autoJadeStore.active_path.value)) === DOC_REL) break
    await page.waitForTimeout(30)
  }
  await page.locator('.cm-content').waitFor({ state: 'visible', timeout: 5000 })
  await page.waitForTimeout(80)
  const initMeta = await page.evaluate(() => {
    const st = window.__autoJadeStore
    const key = st.active_key.value
    window.__autoEditorBridge.setSelection(key, 45, 22)
    const sel = JSON.parse(window.__autoEditorBridge.getSelection(key))
    return {
      key,
      rev: st.active_rev.value,
      body: st.active_body.value,
      anchor: sel.anchor,
      head: sel.head,
    }
  })
  r.eq(initMeta.body, DOC_BYTES, 'initial body matches CRLF disk bytes')
  r.check(initMeta.anchor > initMeta.head, 'initial directional selection is backward (anchor > head)', `${initMeta.anchor} > ${initMeta.head}`)

  // Open right sidebar too so we test full 3-column clamping at 1440x900 & 1100x750
  await page.locator('.jade-btn-right-toggle').click()
  await page.locator('.jade-right-sidebar').waitFor({ state: 'visible', timeout: 5000 })

  // 1. Wide: 1440x900
  const wideBox = await page.evaluate(() => ({
    bp: window.__autoJadeStore.layout_bp.value,
    leftW: document.querySelector('.jade-left-sidebar')?.getBoundingClientRect().width ?? 0,
    rightW: document.querySelector('.jade-right-sidebar')?.getBoundingClientRect().width ?? 0,
    centerW: document.querySelector('.jade-center-column')?.getBoundingClientRect().width ?? 0,
    cmW: document.querySelector('.cm-content')?.getBoundingClientRect().width ?? 0,
  }))
  r.eq(wideBox.bp, 'wide', '1440x900: breakpoint is wide')
  r.check(wideBox.leftW >= 180 && wideBox.rightW >= 180, '1440x900: both inline sidebars visible', JSON.stringify(wideBox))
  r.check(wideBox.centerW >= 500 && wideBox.cmW >= 400, '1440x900: center editor generously readable', JSON.stringify(wideBox))

  // 2. Compact: 1100x750
  await page.setViewportSize({ width: 1100, height: 750 })
  await page.waitForTimeout(80)
  const compactBox = await page.evaluate(() => ({
    bp: window.__autoJadeStore.layout_bp.value,
    leftW: document.querySelector('.jade-left-sidebar')?.getBoundingClientRect().width ?? 0,
    rightW: document.querySelector('.jade-right-sidebar')?.getBoundingClientRect().width ?? 0,
    centerW: document.querySelector('.jade-center-column')?.getBoundingClientRect().width ?? 0,
    cmW: document.querySelector('.cm-content')?.getBoundingClientRect().width ?? 0,
  }))
  r.eq(compactBox.bp, 'compact', '1100x750: breakpoint is compact')
  r.check(compactBox.centerW >= 320 && compactBox.cmW >= 300, '1100x750: center editor stays >= 320px readable', JSON.stringify(compactBox))

  // 3. Narrow: 640x480 -> inline sidebars disappear, temporary slide-over drawers work!
  await page.setViewportSize({ width: 640, height: 480 })
  await page.waitForTimeout(80)
  const narrowClosed = await page.evaluate(() => ({
    bp: window.__autoJadeStore.layout_bp.value,
    inlineLeft: document.querySelectorAll('.jade-left-sidebar').length,
    inlineRight: document.querySelectorAll('.jade-right-sidebar').length,
    drawerCount: document.querySelectorAll('.jade-narrow-drawer').length,
    centerW: document.querySelector('.jade-center-column')?.getBoundingClientRect().width ?? 0,
    cmVisible: (document.querySelector('.cm-content')?.getBoundingClientRect().width ?? 0) >= 320,
  }))
  r.eq(narrowClosed.bp, 'narrow', '640x480: breakpoint is narrow')
  r.eq(narrowClosed.inlineLeft, 0, '640x480: no inline left sidebar squeezing editor')
  r.eq(narrowClosed.inlineRight, 0, '640x480: no inline right sidebar squeezing editor')
  r.eq(narrowClosed.drawerCount, 0, '640x480: no stuck drawer on entry')
  r.check(narrowClosed.centerW >= 600 && narrowClosed.cmVisible, '640x480: center editor occupies full narrow window', JSON.stringify(narrowClosed))

  // Open Left temporary drawer -> verify backdrop, close button, Esc hint, screenshot
  await page.locator('.jade-btn-left-toggle').click()
  await page.locator('.jade-narrow-drawer-left').waitFor({ state: 'visible', timeout: 5000 })
  r.eq(await page.locator('.jade-drawer-backdrop').isVisible(), true, '640x480 left drawer: backdrop visible')
  r.eq(await page.locator('.jade-drawer-close').isVisible(), true, '640x480 left drawer: explicit close button visible')
  r.check((await page.locator('.jade-drawer-header').innerText()).includes('Esc 返回编辑'), '640x480 left drawer: Esc hint visible')
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v02-narrow-640x480-drawer.png') })

  // Dismiss left drawer with Escape -> returns focus directly to editor!
  await page.keyboard.press('Escape')
  await page.waitForTimeout(60)
  r.eq(await page.locator('.jade-narrow-drawer').count(), 0, '640x480 left drawer: Escape closes drawer')
  const focusAfterEsc = await page.evaluate(() => {
    const cm = document.querySelector('.cm-content')
    return Boolean(cm && (document.activeElement === cm || cm.contains(document.activeElement)))
  })
  r.eq(focusAfterEsc, true, '640x480 left drawer: Escape returns focus to editor')

  // Open Right temporary drawer -> dismiss via explicit close button (×) -> focus returns!
  await page.locator('.jade-btn-right-toggle').click()
  await page.locator('.jade-narrow-drawer-right').waitFor({ state: 'visible', timeout: 5000 })
  r.eq(await page.locator('.jade-narrow-drawer-right').isVisible(), true, '640x480 right drawer: opens as slide-over')
  await page.locator('.jade-drawer-close').click()
  await page.waitForTimeout(60)
  r.eq(await page.locator('.jade-narrow-drawer').count(), 0, '640x480 right drawer: close button dismisses drawer')

  // Open Left drawer again -> dismiss via backdrop click!
  await page.locator('.jade-btn-left-toggle').click()
  await page.locator('.jade-drawer-backdrop').waitFor({ state: 'visible', timeout: 5000 })
  await page.locator('.jade-drawer-backdrop').click({ position: { x: 580, y: 240 } })
  await page.waitForTimeout(60)
  r.eq(await page.locator('.jade-narrow-drawer').count(), 0, '640x480 left drawer: backdrop click dismisses drawer')

  // 4. Light & Dark theme verification at 1440x900
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.waitForTimeout(80)
  const darkBg = await page.evaluate(() => getComputedStyle(document.querySelector('.jade-left-sidebar')).backgroundColor)
  await page.evaluate(() => window.__autoJadeApp.ActToggleTheme())
  await page.waitForTimeout(80)
  const lightCheck = await page.evaluate(() => ({
    darkMode: window.__autoJadeApp.dark_mode.value,
    htmlHasDark: document.documentElement.classList.contains('dark'),
    bg: getComputedStyle(document.querySelector('.jade-left-sidebar')).backgroundColor,
    fg: getComputedStyle(document.querySelector('.jade-left-sidebar')).color,
  }))
  r.eq(lightCheck.darkMode, false, 'theme switch: dark_mode flipped to false (Light)')
  r.eq(lightCheck.htmlHasDark, false, 'theme switch: html.dark removed in Light mode')
  r.check(lightCheck.bg !== darkBg, 'theme switch: sidebar semantic bg-card updates between Dark & Light', `${darkBg} -> ${lightCheck.bg}`)
  r.check(lightCheck.bg !== lightCheck.fg, 'theme switch: Light theme preserves foreground/background contrast', `${lightCheck.fg} on ${lightCheck.bg}`)
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v02-light-theme-1440x900.png') })

  // Switch back to Dark theme
  await page.evaluate(() => window.__autoJadeApp.ActToggleTheme())
  await page.waitForTimeout(60)
  r.eq(await page.evaluate(() => window.__autoJadeApp.dark_mode.value), true, 'theme switch: restored Dark mode')

  // 5. 150% Zoom verification (CSS zoom 1.5 + narrow/compact operability)
  await page.setViewportSize({ width: 1100, height: 750 })
  await page.evaluate(() => {
    document.documentElement.style.zoom = '1.5'
    window.__autoJadeSyncViewport?.()
  })
  await page.waitForTimeout(80)
  const zoomBox = await page.evaluate(() => {
    const cm = document.querySelector('.cm-content')
    const r0 = cm?.getBoundingClientRect()
    return {
      cmW: r0?.width ?? 0,
      cmH: r0?.height ?? 0,
      leftBtnVisible: Boolean(document.querySelector('.jade-btn-left-toggle')),
      rightBtnVisible: Boolean(document.querySelector('.jade-btn-right-toggle')),
      focusBtnVisible: Boolean(document.querySelector('.jade-btn-focus-toggle')),
    }
  })
  r.check(zoomBox.cmW >= 250 && zoomBox.cmH >= 100, '150% zoom: center editor remains clearly readable', JSON.stringify(zoomBox))
  r.check(zoomBox.leftBtnVisible && zoomBox.rightBtnVisible && zoomBox.focusBtnVisible, '150% zoom: layout controls remain accessible')
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v02-zoom-150pct.png') })
  await page.evaluate(() => {
    document.documentElement.style.zoom = '1'
    window.__autoJadeSyncViewport?.()
  })

  // 6. Zero-write, zero-rev-bump & preserved directional selection invariant across ALL layout/theme/zoom operations!
  const finalMeta = await page.evaluate((key) => {
    const st = window.__autoJadeStore
    const sel = JSON.parse(window.__autoEditorBridge.getSelection(key))
    return {
      rev: st.active_rev.value,
      dirty: st.active_dirty.value,
      body: st.active_body.value,
      anchor: sel.anchor,
      head: sel.head,
    }
  }, initMeta.key)
  r.eq(finalMeta.rev, initMeta.rev, 'zero-rev-bump: layout/resize/drawer/theme/zoom caused zero revision increments')
  r.eq(finalMeta.dirty, false, 'zero-dirty: document stays clean')
  r.eq(finalMeta.body, DOC_BYTES, 'zero-rewrite: in-memory body unchanged byte-for-byte (CRLF preserved)')
  r.eq(fs.readFileSync(DOC_ABS, 'utf8'), DOC_BYTES, 'zero-disk-write: disk bytes unchanged')
  r.eq(finalMeta.anchor, initMeta.anchor, 'selection preserved: anchor unchanged')
  r.eq(finalMeta.head, initMeta.head, 'selection preserved: head unchanged (backward direction intact)')

  const wallMs = Math.round(t0() - bodyStart)
  r.finish({ wallMs })
  await ctx.close()
} finally {
  await browser.close()
  await session.stop()
}
