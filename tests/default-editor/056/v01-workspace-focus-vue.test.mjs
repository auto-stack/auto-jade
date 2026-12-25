// PLAN-056 · V-01 / AC-01 (Vue track, headless Chromium + compiled Rust backend)
// Verifies:
//   1. Standalone single-file startup collapses Left Workspace nav (no workspace clutter, zero .auto-jade/).
//   2. Workspace 3-column separation: Left = 文件树/搜索/标签/回收站; Right = 大纲/反链/历史.
//   3. Focus Mode hides sidebars & non-essential chrome while keeping visible:
//      filename, unsaved dirty badge, draft recovery pill, draft error banner & conflict dialog!
//   4. Closing sidebars / exiting Focus Mode returns keyboard focus cleanly to .cm-content (no misrouted keystrokes).
//   5. Preserves PLAN-038 Quick Open (Ctrl+P) & PLAN-049 In-Doc Find (Ctrl+F + Escape).
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { ARTIFACTS_DIR, HERE, recorder, t0 } from './lib/recorder.mjs'
import { ensureVue } from './lib/session.mjs'

const r = recorder('056-v01-workspace-focus-vue')
const RUNTIME = path.join(HERE, '.runtime', 'v01-vue')
fs.rmSync(RUNTIME, { recursive: true, force: true })
fs.mkdirSync(ARTIFACTS_DIR, { recursive: true })

// --- Phase A: Standalone single-file startup ---
const saDir = path.join(RUNTIME, 'standalone')
const saData = path.join(RUNTIME, 'sa-data')
fs.mkdirSync(saDir, { recursive: true })
fs.mkdirSync(saData, { recursive: true })
const saFile = path.join(saDir, '单文件笔记.md')
const SA_CONTENT = '# 单文件专注写作\n\n## 第一节\n独立单文件启动不挂载工作区导航。\n'
fs.writeFileSync(saFile, SA_CONTENT, 'utf8')

const saSession = await ensureVue('v01-sa', {
  ws: '',
  backCwd: RUNTIME,
  backEnv: {
    AUTO_JADE_STANDALONE: '1',
    AUTO_OPEN_PATH: saFile,
    AUTO_JADE_DATA_DIR: saData,
  },
})

const browser = await chromium.launch({ headless: true })
try {
  const ctx1 = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page1 = await ctx1.newPage()
  await page1.goto(saSession.url)
  await page1.locator('.cm-content').waitFor({ state: 'visible', timeout: 15000 })
  const bodyStart = t0()

  const saSnap = await page1.evaluate(() => {
    const st = window.__autoJadeStore
    return {
      standalone: st.standalone_mode.value,
      leftOpen: st.left_open.value,
      activePath: st.active_path.value,
      activeBody: st.active_body.value,
      leftSidebarCount: document.querySelectorAll('.jade-left-sidebar').length,
    }
  })
  r.eq(saSnap.standalone, true, 'standalone startup: standalone_mode is true')
  r.eq(saSnap.leftOpen, false, 'standalone startup: left workspace nav collapsed by default')
  r.eq(saSnap.leftSidebarCount, 0, 'standalone startup: zero workspace sidebar DOM clutter')
  r.eq(saSnap.activePath, saFile, 'standalone startup: opened explicit standalone file')
  r.eq(saSnap.activeBody, SA_CONTENT, 'standalone startup: body loaded verbatim')
  r.eq(fs.existsSync(path.join(saDir, '.auto-jade')), false, 'standalone startup: zero .auto-jade created in file dir')

  // Open right document tools (Outline) in standalone mode -> closes cleanly & returns focus to editor
  await page1.locator('.jade-btn-right-toggle').click()
  await page1.locator('.jade-right-sidebar').waitFor({ state: 'visible', timeout: 5000 })
  r.eq(await page1.locator('.jade-right-sidebar').isVisible(), true, 'standalone: right doc tools accessible')
  await page1.locator('.jade-right-close').click()
  await page1.waitForTimeout(50)
  const saFocused = await page1.evaluate(() => {
    const cm = document.querySelector('.cm-content')
    return Boolean(cm && (document.activeElement === cm || cm.contains(document.activeElement)))
  })
  r.eq(saFocused, true, 'standalone: closing right panel returns focus to editor')

  await ctx1.close()
  await saSession.stop()

  // --- Phase B: Workspace 3-column layout & Focus Mode ---
  const ws = path.join(RUNTIME, 'ws')
  const wsData = path.join(RUNTIME, 'ws-data')
  fs.mkdirSync(path.join(ws, '笔记库'), { recursive: true })
  fs.mkdirSync(wsData, { recursive: true })
  const DOC_REL = '笔记库/写作示例.ad'
  const DOC_ABS = path.join(ws, DOC_REL)
  const DOC_INIT = '---\ntags:\n  - 写作\n  - 架构\n---\n# 第一章：架构与写作流\n\n## 1.1 自动Markdown解析引擎\nAutoJade 支持 [[设计文档]] 双链。\n'
  const DOC2_ABS = path.join(ws, '笔记库/设计文档.ad')
  fs.writeFileSync(DOC_ABS, DOC_INIT, 'utf8')
  fs.writeFileSync(DOC2_ABS, '# 设计文档\n\n反向引用 [[写作示例]]。\n', 'utf8')

  const wsSession = await ensureVue('v01-ws', {
    ws,
    backCwd: RUNTIME,
    backEnv: {
      AUTO_JADE_DATA_DIR: wsData,
    },
  })

  try {
    const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' })
    const page = await ctx2.newPage()
    await page.goto(wsSession.url)
    await page.locator('.jade-left-sidebar').waitFor({ state: 'visible', timeout: 15000 })

    // Open 写作示例.ad
    await page.evaluate((p) => window.__autoJadeStore.Open(p), DOC_REL)
    for (let i = 0; i < 60; i++) {
      if ((await page.evaluate(() => window.__autoJadeStore.active_path.value)) === DOC_REL) break
      await page.waitForTimeout(30)
    }
    r.eq(await page.evaluate(() => window.__autoJadeStore.active_path.value), DOC_REL, 'workspace: opened 写作示例.ad')

    // Verify Left Workspace Sidebar owns 文件树 / 搜索 / 标签 / 回收站
    const leftTabsText = await page.locator('.jade-left-tabs').innerText()
    r.check(leftTabsText.includes('文件树') && leftTabsText.includes('搜索') && leftTabsText.includes('标签') && leftTabsText.includes('回收站'), 'left sidebar owns 文件树/搜索/标签/回收站', leftTabsText)

    await page.locator('.jade-left-tabs').getByRole('button', { name: '搜索' }).click()
    await page.waitForTimeout(40)
    r.eq(await page.evaluate(() => window.__autoJadeStore.left_tab.value), 'search', 'left tab switches to search')
    await page.locator('.jade-left-tabs').getByRole('button', { name: '标签' }).click()
    await page.waitForTimeout(60)
    r.eq(await page.evaluate(() => window.__autoJadeStore.left_tab.value), 'tags', 'left tab switches to tags')
    await page.locator('.jade-left-tabs').getByRole('button', { name: '回收站' }).click()
    await page.waitForTimeout(60)
    r.eq(await page.evaluate(() => window.__autoJadeStore.left_tab.value), 'trash', 'left tab switches to trash')
    await page.locator('.jade-left-tabs').getByRole('button', { name: '文件树' }).click()
    await page.waitForTimeout(40)
    r.eq(await page.evaluate(() => window.__autoJadeStore.left_tab.value), 'files', 'left tab switches back to files')

    // Open Right Document Tools Sidebar & verify it owns 大纲 / 反链 / 历史 (no workspace panels!)
    await page.locator('.jade-btn-right-toggle').click()
    await page.locator('.jade-right-sidebar').waitFor({ state: 'visible', timeout: 5000 })
    const rightTabsText = await page.locator('.jade-right-tabs').innerText()
    r.check(rightTabsText.includes('大纲') && rightTabsText.includes('反链') && rightTabsText.includes('历史'), 'right sidebar owns 大纲/反链/历史', rightTabsText)
    r.check(!rightTabsText.includes('文件树') && !rightTabsText.includes('标签') && !rightTabsText.includes('回收站'), 'right sidebar excludes workspace panels', rightTabsText)

    // Switch through all 3 right tabs
    await page.locator('.jade-right-tabs').getByRole('button', { name: '反链' }).click()
    await page.waitForTimeout(60)
    r.eq(await page.evaluate(() => window.__autoJadeStore.right_tab.value), 'backlinks', 'right tab switches to backlinks')
    await page.locator('.jade-right-tabs').getByRole('button', { name: '历史' }).click()
    await page.waitForTimeout(60)
    r.eq(await page.evaluate(() => window.__autoJadeStore.right_tab.value), 'history', 'right tab switches to history')
    await page.locator('.jade-right-tabs').getByRole('button', { name: '大纲' }).click()
    await page.waitForTimeout(60)
    r.eq(await page.evaluate(() => window.__autoJadeStore.right_tab.value), 'outline', 'right tab switches back to outline')

    // Capture 1440x900 3-column screenshot
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v01-three-column-1440x900.png') })

    // Verify PLAN-038 Quick Open (Ctrl+P) & PLAN-049 Doc Find (Ctrl+F) still work
    await page.keyboard.press('Control+p')
    await page.getByText('快速打开').first().waitFor({ state: 'visible', timeout: 3000 })
    r.eq(await page.evaluate(() => window.__autoJadeStore.quick_open.value), true, 'PLAN-038 Ctrl+P quick open preserved')
    await page.getByRole('button', { name: '取消' }).first().click()
    await page.waitForTimeout(40)

    await page.keyboard.press('Control+f')
    await page.locator('.doc-find-bar').waitFor({ state: 'visible', timeout: 3000 })
    r.eq(await page.evaluate(() => window.__autoJadeStore.doc_find_open.value), true, 'PLAN-049 Ctrl+F doc find preserved')
    await page.keyboard.press('Escape')
    await page.waitForTimeout(40)
    r.eq(await page.evaluate(() => window.__autoJadeStore.doc_find_open.value), false, 'PLAN-049 Escape closes doc find')

    // Enter Focus Mode (button click) -> verify sidebars & top chrome hidden, focus in editor
    await page.locator('.jade-btn-focus-toggle').click()
    await page.locator('.jade-focus-bar').waitFor({ state: 'visible', timeout: 5000 })
    const fmState = await page.evaluate(() => ({
      focusMode: window.__autoJadeStore.focus_mode.value,
      leftCount: document.querySelectorAll('.jade-left-sidebar').length,
      rightCount: document.querySelectorAll('.jade-right-sidebar').length,
      topbarCount: document.querySelectorAll('.jade-topbar').length,
      focusFilename: document.querySelector('.jade-focus-filename')?.textContent?.trim() ?? '',
      cmFocused: Boolean(document.querySelector('.cm-content')?.contains(document.activeElement) || document.activeElement === document.querySelector('.cm-content')),
    }))
    r.eq(fmState.focusMode, true, 'focus mode: enabled')
    r.eq(fmState.leftCount, 0, 'focus mode: left sidebar hidden')
    r.eq(fmState.rightCount, 0, 'focus mode: right sidebar hidden')
    r.eq(fmState.topbarCount, 0, 'focus mode: top menubar chrome hidden')
    r.check(fmState.focusFilename.includes('写作示例.ad'), 'focus mode: current filename remains visible', fmState.focusFilename)
    r.eq(fmState.cmFocused, true, 'focus mode: keyboard focus stays in active editor')

    // Type real text in Focus Mode -> lands in active editor, never misrouted, dirty badge visible!
    await page.keyboard.type('专注输入测试')
    await page.waitForTimeout(80)
    const afterType = await page.evaluate(() => ({
      body: window.__autoJadeStore.active_body.value,
      dirty: window.__autoJadeStore.active_dirty.value,
      dirtyBadgeVisible: Boolean(document.querySelector('.jade-focus-dirty')),
    }))
    r.check(afterType.body.includes('专注输入测试'), 'focus mode typing: keystrokes land in active editor')
    r.eq(afterType.dirty, true, 'focus mode typing: tab marked dirty')
    r.eq(afterType.dirtyBadgeVisible, true, 'focus mode typing: unsaved dirty badge visible')

    // Trigger draft error & pending draft recovery while in Focus Mode -> both remain visible!
    await page.evaluate(() => {
      window.__autoJadeStore.DraftErrorSet('模拟磁盘只读：草稿写入失败')
      window.__autoJadeStore.RecoverHint(1)
    })
    await page.waitForTimeout(50)
    r.eq(await page.locator('.jade-draft-error-banner').isVisible(), true, 'focus mode danger: draft error banner stays visible')
    r.eq(await page.locator('.jade-focus-recover').isVisible(), true, 'focus mode danger: draft recovery entry stays visible')
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v01-focus-mode-danger-visible.png') })

    // Trigger external disk conflict while in Focus Mode -> conflict dialog surfaces!
    const EXT_DISK = '# 外部进程覆盖内容\n'
    fs.writeFileSync(DOC_ABS, EXT_DISK, 'utf8')
    await page.keyboard.press('Control+s')
    await page.getByText('文件已在外部变化').waitFor({ state: 'visible', timeout: 5000 })
    r.eq(await page.evaluate(() => window.__autoJadeStore.conflict_open.value), true, 'focus mode danger: conflict dialog visible')
    r.eq(fs.readFileSync(DOC_ABS, 'utf8'), EXT_DISK, 'focus mode conflict: external bytes untouched')

    // Cancel conflict dialog, then press Escape to exit Focus Mode -> focus returns cleanly to editor!
    await page.getByRole('button', { name: '取消' }).first().click()
    await page.waitForTimeout(60)
    await page.keyboard.press('Escape')
    await page.locator('.jade-topbar').waitFor({ state: 'visible', timeout: 5000 })
    r.eq(await page.evaluate(() => window.__autoJadeStore.focus_mode.value), false, 'focus mode exit: Escape exits Focus Mode')
    await page.waitForTimeout(60)
    await page.keyboard.type('退出后继续键入')
    await page.waitForTimeout(60)
    r.check((await page.evaluate(() => window.__autoJadeStore.active_body.value)).includes('退出后继续键入'), 'focus mode exit: focus returned cleanly to editor for typing')

    const wallMs = Math.round(t0() - bodyStart)
    r.finish({ wallMs })
    await ctx2.close()
  } finally {
    await wsSession.stop()
  }
} finally {
  await browser.close()
  await saSession.stop()
}
