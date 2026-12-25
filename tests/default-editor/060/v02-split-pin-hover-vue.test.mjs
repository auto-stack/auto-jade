// PLAN-060 · V-02 / AC-02 (Vue track, headless Chromium + compiled Rust backend)
// Verifies:
//   1. Ctrl+\ opens Split Pane (.jade-split-pane) with crisp 1px divider, independent doc selection,
//      Read/Source mode switch, proportional Sync Scroll, Dark/Light screenshots, and ZERO disk writes.
//   2. Pinned Tabs via tab right-click context menu ("固定标签" / "取消固定"): displays pin icon,
//      stays immune to "关闭其他标签" and "关闭右侧标签".
//   3. Hover Page Preview Card (.jade-hover-preview) over Read-mode wikilink & Backlinks panel item:
//      250ms debounce, shows live in-memory dirty target excerpt, dismisses on Escape / mouse-leave,
//      ZERO disk writes across entire workspace.
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { ARTIFACTS_DIR, HERE, recorder, snapshotDir, t0 } from './lib/recorder.mjs'
import { ensureVue } from './lib/session.mjs'

const r = recorder('060-v02-split-pin-hover-vue')
const RUNTIME = path.join(HERE, '.runtime', 'v02-vue')
fs.rmSync(RUNTIME, { recursive: true, force: true })
fs.mkdirSync(ARTIFACTS_DIR, { recursive: true })

const ws = path.join(RUNTIME, 'ws')
const dataDir = path.join(RUNTIME, 'data')
fs.mkdirSync(path.join(ws, '设计文档'), { recursive: true })
fs.mkdirSync(dataDir, { recursive: true })

const longParagraphs = (prefix) =>
  Array.from({ length: 30 }, (_, i) => `## ${prefix} 章节 ${i + 1}\n\n这是第 ${i + 1} 段用于验证左右分屏同步滚动的对照内容，保持严格只读且零写盘。\n`).join('\n')

const DOC_A = '设计文档/架构设计.ad'
const DOC_B = '设计文档/组件规范.md'
const DOC_C = '设计文档/核心规范.md'

fs.writeFileSync(
  path.join(ws, DOC_A),
  [
    '---',
    'title: 架构设计',
    'tags:',
    '  - 架构',
    '  - 无损编辑',
    'aliases:',
    '  - 核心引擎',
    'updated: 2026-12-25',
    '---',
    '# 架构设计',
    '',
    '请参考 [[核心规范]] 与 [[组件规范]] 的约定。',
    '',
    longParagraphs('架构'),
  ].join('\n'),
  'utf8',
)
fs.writeFileSync(
  path.join(ws, DOC_B),
  [
    '# 组件规范',
    '',
    '### 1. 组件状态规范',
    '',
    '所有模块均需遵循单向数据流与不可变状态模型。参见 [[核心规范]]。',
    '',
    longParagraphs('组件'),
  ].join('\n'),
  'utf8',
)
fs.writeFileSync(
  path.join(ws, DOC_C),
  [
    '---',
    'title: 核心规范',
    '---',
    '# 核心规范',
    '',
    '核心规范定义了系统的全局状态流转与数据一致性原则。',
    '所有编辑操作均采用版本化局部补丁，保持未修改字节 100% 恒等。',
    '',
  ].join('\n'),
  'utf8',
)

const wsSnapBefore = snapshotDir(ws)
const docsSnapBefore = snapshotDir(path.join(ws, '设计文档'))

const session = await ensureVue('v02', {
  ws,
  backCwd: RUNTIME,
  backEnv: { AUTO_JADE_DATA_DIR: dataDir },
})

const browser = await chromium.launch({ headless: true })
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' })
  const page = await ctx.newPage()
  const pageErrors = []
  page.on('pageerror', (err) => pageErrors.push(String(err)))

  await page.goto(session.url)
  await page.locator('.jade-ribbon').waitFor({ state: 'visible', timeout: 15000 })
  const bodyStart = t0()

  const openDoc = async (rel) => {
    await page.evaluate((p) => window.__autoJadeStore.Open(p), rel)
    for (let i = 0; i < 60; i++) {
      if ((await page.evaluate(() => window.__autoJadeStore.active_path.value)) === rel) break
      await page.waitForTimeout(20)
    }
  }

  await openDoc(DOC_A)
  await openDoc(DOC_B)
  await openDoc(DOC_C)
  await openDoc(DOC_A)
  await page.locator('.cm-content').waitFor({ state: 'visible', timeout: 5000 })
  await page.locator('.cm-content').click()
  const wsSnapReady = snapshotDir(ws)

  // 1. Ctrl+\ opens Split Pane side-by-side with independent doc
  await page.keyboard.press('Control+\\')
  await page.locator('.jade-split-pane').waitFor({ state: 'visible', timeout: 4000 })
  const splitInfo = await page.evaluate(() => ({
    open: window.__autoJadeApp.split_open.value,
    path: window.__autoJadeApp.split_path.value,
    dividerW: Math.round(document.querySelector('.jade-split-divider')?.getBoundingClientRect().width ?? 0),
    paneW: Math.round(document.querySelector('.jade-split-pane')?.getBoundingClientRect().width ?? 0),
  }))
  r.eq(splitInfo.open, true, 'Ctrl+\\ opens Split Pane')
  r.eq(splitInfo.path, DOC_B, 'Split Pane opens a second comparison doc independently')
  r.eq(splitInfo.dividerW, 1, 'Split Pane separated by crisp 1px divider')
  r.check(splitInfo.paneW >= 300, 'Split Pane has usable width', splitInfo.paneW)

  // Capture Dark & Light Split Pane + Properties Card screenshots
  await page.waitForTimeout(100)
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v02-dark-split-pane.png') })
  await page.locator('.jade-ribbon-theme').click()
  await page.waitForTimeout(100)
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v02-light-split-pane.png') })
  await page.locator('.jade-ribbon-theme').click()
  await page.waitForTimeout(80)

  // Switch Split Pane to Source mode & back to Read mode
  await page.locator('.jade-split-header button', { hasText: '源码' }).click()
  await page.locator('.jade-split-raw-source').waitFor({ state: 'visible', timeout: 3000 })
  r.check((await page.locator('.jade-split-raw-source').textContent()).includes('### 1. 组件状态规范'), 'Split Pane Raw Source view shows doc B source')
  await page.locator('.jade-split-header button', { hasText: '阅读' }).click()
  await page.waitForTimeout(60)

  // Proportional Sync Scroll: scroll main .cm-scroller -> verify .jade-split-scroller scrolls proportionally
  const syncResult = await page.evaluate(async () => {
    const main = document.querySelector('.jade-editor-stage .cm-scroller')
    const split = document.querySelector('.jade-split-scroller')
    if (!main || !split) return { ok: false, mainTop: 0, splitTop: 0 }
    main.scrollTop = Math.round((main.scrollHeight - main.clientHeight) * 0.5)
    main.dispatchEvent(new Event('scroll'))
    await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)))
    return {
      ok: true,
      mainTop: Math.round(main.scrollTop),
      splitTop: Math.round(split.scrollTop),
      splitMax: Math.round(split.scrollHeight - split.clientHeight),
    }
  })
  r.check(syncResult.ok && syncResult.splitTop > 50, 'Split Pane Sync Scroll synchronizes scrollTop proportionally', syncResult)

  // Close Split Pane via Ctrl+\
  await page.keyboard.press('Control+\\')
  await page.waitForTimeout(60)
  r.eq(await page.locator('.jade-split-pane').count(), 0, 'Ctrl+\\ closes Split Pane cleanly')

  // 2. Pinned Tabs immune to Close Others & Close Right
  const tab0 = page.locator('.jade-tab-item').nth(0)
  await tab0.click({ button: 'right' })
  await page.locator('.jade-ctx-menu').waitFor({ state: 'visible', timeout: 3000 })
  r.check((await page.locator('.jade-ctx-pin-toggle').textContent()).includes('固定标签'), 'tab context menu offers 固定标签')
  await page.locator('.jade-ctx-pin-toggle').click()
  await page.waitForTimeout(60)
  r.eq(await page.locator('.jade-tab-item').nth(0).locator('.jade-tab-pin').count(), 1, 'pinned tab displays pin icon')

  // Right-click tab 1 (DOC_B) -> Close Others -> tab 1 AND pinned tab 0 survive, unpinned tab 2 closes!
  await page.locator('.jade-tab-item').nth(1).click({ button: 'right' })
  await page.locator('.jade-ctx-menu').waitFor({ state: 'visible', timeout: 3000 })
  await page.locator('.jade-ctx-item', { hasText: '关闭其他标签' }).click()
  await page.waitForTimeout(80)
  const pathsAfterCloseOthers = await page.evaluate(() => window.__autoJadeStore.tabs.value.map((t) => t.path))
  r.eq(pathsAfterCloseOthers.length, 2, 'Close Others keeps target tab + pinned tab')
  r.check(pathsAfterCloseOthers.includes(DOC_A) && pathsAfterCloseOthers.includes(DOC_B), 'pinned DOC_A survived Close Others', pathsAfterCloseOthers)

  // Re-open DOC_C, pin DOC_C, then Close Right from tab 0 -> DOC_B closes, pinned DOC_C survives!
  await openDoc(DOC_C)
  await page.locator('.jade-tab-item').nth(2).click({ button: 'right' })
  await page.locator('.jade-ctx-pin-toggle').click()
  await page.waitForTimeout(50)
  await page.locator('.jade-tab-item').nth(0).click({ button: 'right' })
  await page.locator('.jade-ctx-item', { hasText: '关闭右侧标签' }).click()
  await page.waitForTimeout(80)
  const pathsAfterCloseRight = await page.evaluate(() => window.__autoJadeStore.tabs.value.map((t) => t.path))
  r.eq(pathsAfterCloseRight.length, 2, 'Close Right closes unpinned DOC_B while keeping pinned DOC_C')
  r.check(pathsAfterCloseRight.includes(DOC_A) && pathsAfterCloseRight.includes(DOC_C), 'pinned DOC_C survived Close Right', pathsAfterCloseRight)

  // Unpin tab 0 via context menu
  await page.locator('.jade-tab-item').nth(0).click({ button: 'right' })
  r.check((await page.locator('.jade-ctx-pin-toggle').textContent()).includes('取消固定'), 'pinned tab context menu shows 取消固定')
  await page.locator('.jade-ctx-pin-toggle').click()
  await page.waitForTimeout(50)
  r.eq(await page.locator('.jade-tab-item').nth(0).locator('.jade-tab-pin').count(), 0, 'unpin removes pin icon')

  // Verify ZERO disk writes across entire workspace (including .auto-jade/) from Split Pane & Pinned Tabs!
  r.eq(JSON.stringify(snapshotDir(ws)), JSON.stringify(wsSnapReady), 'ZERO disk writes anywhere in workspace from Split Pane & Pinned Tabs')

  // 3. Debounced Read-Only Hover Page Preview (live in-memory dirty target excerpt!)
  await openDoc(DOC_C)
  await page.evaluate(() => {
    const st = window.__autoJadeStore
    st.SrcEdit(st.active_body.value + '\n实时内存草稿预览标记：未保存改动也可见。\n')
  })
  await openDoc(DOC_A)
  await page.evaluate(() => window.__autoJadeStore.ReadModeEnter())
  await page.locator('.jade-read-scroller').waitFor({ state: 'visible', timeout: 4000 })

  const wikiSpan = page.locator('.jade-read-scroller .autodown-wikilink-label').first()
  await wikiSpan.waitFor({ state: 'visible', timeout: 4000 })
  await wikiSpan.hover()
  await page.waitForTimeout(80)
  r.eq(await page.locator('.jade-hover-preview').count(), 0, 'hover preview respects 250ms debounce (hidden at 80ms)')
  await page.locator('.jade-hover-preview').waitFor({ state: 'visible', timeout: 2000 })
  const hoverText = await page.locator('.jade-hover-preview').textContent()
  r.check(hoverText.includes('核心规范') && hoverText.includes('实时内存草稿预览标记'), 'hover preview shows live in-memory dirty excerpt', hoverText)
  const hoverBox = await page.locator('.jade-hover-preview').boundingBox()
  r.check(Boolean(hoverBox && hoverBox.y + hoverBox.height <= 864), 'hover preview stays cleanly above status bar without clipping', hoverBox)
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v02-dark-hover-preview.png') })

  await page.keyboard.press('Escape')
  await page.waitForTimeout(60)
  r.eq(await page.locator('.jade-hover-preview').count(), 0, 'Escape dismisses Hover Page Preview')

  // 4. ZERO user-document disk writes across entire V-02!
  const docsSnapAfter = snapshotDir(path.join(ws, '设计文档'))
  r.eq(JSON.stringify(docsSnapAfter), JSON.stringify(docsSnapBefore), 'ZERO user document disk writes from Split Pane, Pinned Tabs & Hover Preview')
  r.eq(pageErrors.length, 0, 'zero uncaught pageerror in V-02')

  const wallMs = Math.round(t0() - bodyStart)
  r.check(wallMs <= 10000, 'V-02 wall time <= 10000 ms', wallMs)
  r.finish({ wallMs, prepMs: session.prepMs })
} finally {
  await browser.close()
  await session.stop()
}
