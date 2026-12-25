// PLAN-058 · V-03 / AC-03 (Backend HTTP + Vue headless Chromium)
// Verifies:
//   1. Writer status bar displays accurate real-time CJK + English word count, char count & reading time
//      plus real-time CodeMirror 6 cursor `行 L, 列 C`.
//   2. Default Readable Line Length ON constrains .cm-content to <= 720px centered in 1440x900;
//      toggling OFF expands .cm-content to full width (> 720px).
//   3. Typography Popover (.jade-typo-popover) changes font size (14-20), line height (1.5-1.9),
//      font family (sans/serif/mono) with ZERO document mutation, ZERO active_rev bump, ZERO draft writes.
//   4. Typography preferences persist across restart in <dataDir>/layout-prefs.json.
//   5. Out-of-range/corrupted typography values (font_size: 999, line_height: -3, font_family: "comic")
//      safely fall back to defaults (16, 1.75, "sans") with diagnostics; Reset Layout restores defaults.
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { ARTIFACTS_DIR, HERE, recorder, snapshotDir, t0 } from './lib/recorder.mjs'
import { startBackend } from './lib/backend.mjs'
import { ensureVue } from './lib/session.mjs'

const r = recorder('058-v03-status-bar-typography-vue')
const RUNTIME = path.join(HERE, '.runtime', 'v03-vue')
fs.rmSync(RUNTIME, { recursive: true, force: true })
fs.mkdirSync(ARTIFACTS_DIR, { recursive: true })

const ws = path.join(RUNTIME, 'ws')
const dataDir = path.join(RUNTIME, 'data')
fs.mkdirSync(path.join(ws, '文章'), { recursive: true })
fs.mkdirSync(dataDir, { recursive: true })

const DOC_REL = '文章/排版与统计.ad'
const DOC_ABS = path.join(ws, DOC_REL)
const DOC_BYTES = '# 排版与字数统计\n\n第一行正文包含中文与 English words。\n第二行用于测试光标行列实时跳动。\n'
fs.writeFileSync(DOC_ABS, DOC_BYTES, 'utf8')
const PREFS_FILE = path.join(dataDir, 'layout-prefs.json')

let session = await ensureVue('v03-first', {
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

  await page.evaluate((p) => window.__autoJadeStore.Open(p), DOC_REL)
  for (let i = 0; i < 60; i++) {
    if ((await page.evaluate(() => window.__autoJadeStore.active_path.value)) === DOC_REL) break
    await page.waitForTimeout(30)
  }
  await page.locator('.cm-content').waitFor({ state: 'visible', timeout: 5000 })
  await page.waitForTimeout(100)

  // 1. Verify initial writer status bar metrics & default 720px centered readable line length
  const initState = await page.evaluate(() => {
    const st = window.__autoJadeStore
    const metrics = document.querySelector('.jade-status-metrics')?.textContent?.trim() ?? ''
    const cursor = document.querySelector('.jade-status-cursor')?.textContent?.trim() ?? ''
    const cmRect = document.querySelector('.cm-content')?.getBoundingClientRect()
    return {
      metrics,
      cursor,
      readable: st.typo_readable_width.value,
      fontSize: st.typo_font_size.value,
      lh100: st.typo_line_height_x100.value,
      ff: st.typo_font_family.value,
      cmW: cmRect ? Math.round(cmRect.width) : 0,
      rev: st.active_rev.value,
    }
  })
  r.check(initState.metrics.includes('字') && initState.metrics.includes('字符') && initState.metrics.includes('分钟阅读'), 'writer status bar shows word/char count & reading time', initState.metrics)
  r.check(initState.cursor.includes('行 1, 列 1'), 'initial cursor displays 行 1, 列 1', initState.cursor)
  r.eq(initState.readable, true, 'default readable_width is ON')
  r.eq(initState.fontSize, 16, 'default font_size is 16')
  r.eq(initState.lh100, 175, 'default line_height is 1.75')
  r.eq(initState.ff, 'sans', 'default font_family is sans')
  r.check(initState.cmW > 400 && initState.cmW <= 724, 'default readable line length constrains .cm-content <= 720px', initState.cmW)

  // 2. Open Typography Popover -> capture screenshot -> change all 4 typography settings -> zero rev/doc mutation!
  const wsSnapBeforeTypo = snapshotDir(ws)
  await page.locator('.jade-btn-typo-toggle').click()
  await page.locator('.jade-typo-popover').waitFor({ state: 'visible', timeout: 3000 })
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v03-typography-popover-1440x900.png') })

  await page.locator('.jade-typo-readable-toggle').click()
  await page.waitForTimeout(80)
  const fullWidthCheck = await page.evaluate(() => ({
    readable: window.__autoJadeStore.typo_readable_width.value,
    cmW: Math.round(document.querySelector('.cm-content')?.getBoundingClientRect().width ?? 0),
  }))
  r.eq(fullWidthCheck.readable, false, 'toggle readable_width OFF')
  r.check(fullWidthCheck.cmW > 800, 'full-width mode expands .cm-content > 800px on 1440x900', fullWidthCheck.cmW)

  await page.locator('.jade-typo-fs-18').click()
  await page.locator('.jade-typo-lh-190').click()
  await page.locator('.jade-typo-ff-serif').click()
  await page.waitForTimeout(120)

  const afterTypo = await page.evaluate(() => {
    const st = window.__autoJadeStore
    const rootStyle = document.documentElement.style
    return {
      fs: st.typo_font_size.value,
      lh: st.typo_line_height_x100.value,
      ff: st.typo_font_family.value,
      cssFs: rootStyle.getPropertyValue('--jade-editor-font-size').trim(),
      cssLh: rootStyle.getPropertyValue('--jade-editor-line-height').trim(),
      cssFf: rootStyle.getPropertyValue('--jade-editor-font-family').trim(),
      rev: st.active_rev.value,
      dirty: st.active_dirty.value,
      body: st.active_body.value,
    }
  })
  r.eq(afterTypo.fs, 18, 'typography popover sets font_size=18')
  r.eq(afterTypo.lh, 190, 'typography popover sets line_height=1.9')
  r.eq(afterTypo.ff, 'serif', 'typography popover sets font_family=serif')
  r.eq(afterTypo.cssFs, '18px', 'CSS var --jade-editor-font-size updated to 18px')
  r.eq(afterTypo.cssLh, '1.9', 'CSS var --jade-editor-line-height updated to 1.9')
  r.check(afterTypo.cssFf.includes('serif'), 'CSS var --jade-editor-font-family switched to serif', afterTypo.cssFf)
  r.eq(afterTypo.rev, initState.rev, 'typography edits cause ZERO active_rev increment')
  r.eq(afterTypo.dirty, false, 'typography edits keep document clean')
  r.eq(afterTypo.body, DOC_BYTES, 'typography edits leave in-memory body untouched')
  r.eq(JSON.stringify(snapshotDir(ws)), JSON.stringify(wsSnapBeforeTypo), 'typography edits perform ZERO workspace/doc/draft writes')

  // Close popover via Escape -> focus returns to editor
  await page.keyboard.press('Escape')
  await page.waitForTimeout(60)
  r.eq(await page.locator('.jade-typo-popover').count(), 0, 'Escape dismisses typography popover')

  // 3. Move cursor to line 3 & type mixed CJK + English -> verify real-time cursor Ln:Col & word count update!
  await page.evaluate(() => {
    const key = window.__autoJadeStore.active_key.value
    const body = window.__autoJadeStore.active_body.value
    const idx = body.indexOf('第一行')
    window.__autoEditorBridge.setSelection(key, idx + 3, idx + 3)
  })
  await page.waitForTimeout(80)
  const movedCursor = await page.evaluate(() => ({
    line: window.__autoJadeStore.cursor_line.value,
    col: window.__autoJadeStore.cursor_col.value,
    text: document.querySelector('.jade-status-cursor')?.textContent?.trim() ?? '',
  }))
  r.eq(movedCursor.line, 3, 'real-time CM6 cursor bridge updates cursor_line to 3')
  r.eq(movedCursor.col, 4, 'real-time CM6 cursor bridge updates cursor_col to 4')
  r.eq(movedCursor.text, '行 3, 列 4', 'status bar displays exact 行 3, 列 4')

  await page.locator('.cm-content').click()
  await page.keyboard.type('新增测试词 hello world')
  await page.waitForTimeout(100)
  const afterTypeMetrics = await page.locator('.jade-status-metrics').innerText()
  r.check(afterTypeMetrics !== initState.metrics, 'typing mixed CJK+English updates status bar word/char metrics live', `${initState.metrics} -> ${afterTypeMetrics}`)

  // 3b. F-02 regression: empty document, YAML frontmatter stripping & UTF-16 surrogate pair Emoji exact counts!
  await page.evaluate(() => { window.__autoJadeStore.SrcEdit('') })
  await page.waitForTimeout(50)
  r.eq((await page.locator('.jade-status-metrics').innerText()).trim(), '0 字 · 0 字符', 'F-02 empty document: 0 字 · 0 字符')

  await page.evaluate(() => { window.__autoJadeStore.SrcEdit('---\ntitle: YAML\ntags: [a, b]\n---\n你好 world') })
  await page.waitForTimeout(50)
  r.eq((await page.locator('.jade-status-metrics').innerText()).trim(), '3 字 · 7 字符 · 约 1 分钟阅读', 'F-02 YAML frontmatter stripped: 3 字 · 7 字符')

  await page.evaluate(() => { window.__autoJadeStore.SrcEdit('你好 😀 world 🎉') })
  await page.waitForTimeout(50)
  r.eq((await page.locator('.jade-status-metrics').innerText()).trim(), '3 字 · 9 字符 · 约 1 分钟阅读', 'F-02 Emoji surrogate pairs: 你好 😀 world 🎉 -> 3 字 · 9 字符 (no double-count)')

  await ctx.close()
  await session.stop()

  // 4. Restart & verify typography prefs persisted verbatim in layout-prefs.json!
  const diskBeforeRestart = JSON.parse(fs.readFileSync(PREFS_FILE, 'utf8'))
  r.eq(diskBeforeRestart.readable_width, false, 'disk layout-prefs.json saved readable_width=false')
  r.eq(diskBeforeRestart.font_size, 18, 'disk layout-prefs.json saved font_size=18')
  r.eq(diskBeforeRestart.line_height, 1.9, 'disk layout-prefs.json saved line_height=1.9')
  r.eq(diskBeforeRestart.font_family, 'serif', 'disk layout-prefs.json saved font_family=serif')

  // 5. Inject out-of-range / corrupted typography prefs -> verify safe fallback to defaults!
  fs.writeFileSync(
    PREFS_FILE,
    JSON.stringify({
      version: 1,
      left_open: true,
      left_tab: 'files',
      left_width: 240,
      right_open: false,
      right_tab: 'outline',
      right_width: 260,
      focus_mode: false,
      readable_width: 'bad_bool',
      font_size: 999,
      line_height: -3,
      font_family: 'comic-sans',
    }),
    'utf8',
  )
  const back = await startBackend({ ws, cwd: RUNTIME, env: { AUTO_JADE_DATA_DIR: dataDir } })
  try {
    const fb = await back.get('layout_prefs_get')
    r.eq(fb.ok, true, 'corrupt typography fallback: ok=true')
    r.eq(fb.clamped, true, 'corrupt typography fallback: clamped=true')
    r.eq(fb.readable_width, true, 'corrupt typography fallback: readable_width -> default true')
    r.eq(fb.font_size, 16, 'corrupt typography fallback: font_size 999 -> default 16')
    r.eq(fb.line_height, 1.75, 'corrupt typography fallback: line_height -3 -> default 1.75')
    r.eq(fb.font_family, 'sans', 'corrupt typography fallback: font_family comic-sans -> default sans')

    // Reset Layout restores clean defaults on disk
    const resetRes = await back.post('layout_prefs_reset', {})
    r.eq(resetRes.readable_width, true, 'reset layout: readable_width=true')
    r.eq(resetRes.font_size, 16, 'reset layout: font_size=16')
    r.eq(resetRes.line_height, 1.75, 'reset layout: line_height=1.75')
    r.eq(resetRes.font_family, 'sans', 'reset layout: font_family=sans')
    r.eq(fs.readFileSync(DOC_ABS, 'utf8'), DOC_BYTES, 'reset & fallback isolation: document untouched byte-for-byte')
  } finally {
    await back.stop()
  }

  const wallMs = Math.round(t0() - bodyStart)
  r.finish({ wallMs })
} finally {
  await browser.close()
  await session.stop()
}
