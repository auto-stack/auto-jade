// PLAN-049 · V-01/AC-01 (Vue, headless Chromium)
// Verifies independent docked in-doc Find bar (Ctrl+F):
// - searches live unsaved active_body (CJK, mixed case, emoji, multi-screen)
// - ZERO /api/search_wiki workspace requests triggered
// - Aa case toggle, Enter/Shift+Enter & prev/next navigation, visible viewport scroll
// - Preview mode (Ctrl+E) allows find only (replace disabled/blocked)
// - Escape closes bar & returns focus to editor
// - Ctrl+Shift+F workspace search remains completely independent
import { chromium } from '@playwright/test'
import { recorder, t0 } from './lib/recorder.mjs'
import { ensureVue, readActiveBody } from './lib/session.mjs'

const r = recorder('049-v01-vue-find')
const B = (s) => Buffer.from(s, 'utf8')

const lines = []
lines.push('# 标题：原文查找测试 🚀')
lines.push('Line 2: Alpha 样本 原文🚀')
for (let i = 3; i <= 45; i++) {
  lines.push(`Line ${i}: 普通填充行用于跨屏滚动验证 padding text ${i}`)
}
lines.push('Line 46: alpha 跨屏命中 原文🚀')
for (let i = 47; i <= 95; i++) {
  lines.push(`Line ${i}: 更多长文填充行用于多屏跳转验证 filler ${i}`)
}
lines.push('Line 96: ALPHA 底部命中 原文🚀')
const DOC = lines.join('\n') + '\n'

const session = await ensureVue('v01-find', [
  { rel: 'LongFind.ad', bytes: B(DOC) },
  { rel: 'Other.ad', bytes: B('另一篇文档 原文🚀\n') },
])
const browser = await chromium.launch({ headless: true })

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } })
  let workspaceSearchCalls = 0
  page.on('request', (req) => {
    if (req.url().includes('/api/search_wiki')) {
      workspaceSearchCalls += 1
    }
  })

  await page.goto(session.url)
  const tree = page.locator('.jade-left-sidebar').first()
  await tree.getByText('LongFind.ad', { exact: true }).waitFor({ state: 'visible', timeout: 15000 })
  await tree.getByText('LongFind.ad', { exact: true }).click()
  await page.locator('.cm-content').waitFor({ state: 'visible', timeout: 8000 })
  await page.waitForTimeout(150)

  const body = t0()

  // ---- 1. Make an UNSAVED edit containing CJK + emoji + mixed case ----
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+Home')
  await page.keyboard.type('未保存新增：alpha 原文🚀\n')
  await page.waitForTimeout(120)
  const unsavedBody = await readActiveBody(page)
  r.check(unsavedBody.startsWith('未保存新增：alpha 原文🚀\n'), 'unsaved edit present in active_body')
  r.eq(workspaceSearchCalls, 0, 'zero /api/search_wiki before Ctrl+F')

  // ---- 2. Ctrl+F opens independent docked in-doc Find bar (NOT workspace FIND panel) ----
  await page.keyboard.press('Control+f')
  const findBar = page.locator('.doc-find-bar')
  await findBar.waitFor({ state: 'visible', timeout: 3000 })
  r.eq(await findBar.isVisible(), true, 'Ctrl+F opens docked in-doc find bar')
  r.eq(await page.locator('.cm-search').count(), 0, 'CodeMirror native search panel did not hijack Ctrl+F')
  const findOpenWs = await page.evaluate(() => window.__autoJadeStore?.find_open?.value ?? window.__autoJadeStore?.find_open)
  r.eq(findOpenWs, false, 'workspace find_panel remains closed on Ctrl+F')

  // ---- 3. Search unsaved CJK + emoji literal across screens ----
  const findInput = findBar.locator('input[placeholder="查找…"]')
  await findInput.fill('原文🚀')
  await page.waitForTimeout(120)
  const counter = findBar.locator('.doc-find-counter')
  // Unsaved line 1 + original lines 2, 46, 96 -> 4 matches!
  r.eq((await counter.textContent()).trim(), '1 / 4', 'unsaved CJK+emoji literal finds 4 matches (1 / 4)')
  r.eq(workspaceSearchCalls, 0, 'in-doc query triggers ZERO /api/search_wiki requests')

  // Jump forward via Enter / next button to match 3 & 4 (deep offscreen) -> must scroll visibly into viewport!
  await findBar.getByRole('button', { name: '↓', exact: true }).click()
  await page.waitForTimeout(80)
  r.eq((await counter.textContent()).trim(), '2 / 4', 'next button moves to 2 / 4')

  await findInput.focus()
  await page.keyboard.press('Enter')
  await page.waitForTimeout(100)
  r.eq((await counter.textContent()).trim(), '3 / 4', 'Enter moves to 3 / 4 (mid-document offscreen match)')

  const vpMid = await page.evaluate(() => {
    const scroller = document.querySelector('.cm-scroller')
    const active = document.querySelector('.cm-jade-find-match-active')
    if (!scroller || !active) return null
    const sr = scroller.getBoundingClientRect()
    const ar = active.getBoundingClientRect()
    return {
      scrollTop: scroller.scrollTop,
      activeText: active.textContent,
      visible: ar.top >= sr.top - 2 && ar.bottom <= sr.bottom + 2 && ar.height > 0,
    }
  })
  r.check(vpMid !== null && vpMid.visible, 'match 3 is visibly scrolled inside editor viewport', JSON.stringify(vpMid))
  r.check(vpMid !== null && vpMid.scrollTop > 200, 'editor scroller actually scrolled past top for match 3', JSON.stringify(vpMid))
  r.eq(vpMid?.activeText, '原文🚀', 'active highlight spans exact CJK+emoji match text')

  // Jump to match 4 (line 96) and back via Shift+Enter
  await findInput.focus()
  await page.keyboard.press('Enter')
  await page.waitForTimeout(100)
  r.eq((await counter.textContent()).trim(), '4 / 4', 'Enter moves to 4 / 4 (bottom match)')
  const scrollBottom = await page.evaluate(() => document.querySelector('.cm-scroller')?.scrollTop ?? 0)
  r.check(scrollBottom > vpMid.scrollTop, 'scrollTop advanced further down for line 96 match')

  await findInput.focus()
  await page.keyboard.press('Shift+Enter')
  await page.waitForTimeout(100)
  r.eq((await counter.textContent()).trim(), '3 / 4', 'Shift+Enter moves back to 3 / 4')

  // ---- 4. Case sensitivity toggle (Aa) ----
  await findInput.fill('alpha')
  await page.waitForTimeout(100)
  // Unsaved 'alpha' + 'Alpha' + 'alpha' + 'ALPHA' = 4 case-insensitive matches
  r.eq((await counter.textContent()).trim(), '1 / 4', 'case-insensitive "alpha" matches 4 occurrences')
  await findBar.getByRole('button', { name: 'Aa', exact: true }).click()
  await page.waitForTimeout(100)
  // Exact lowercase 'alpha' = 2 occurrences (unsaved line 1 + line 46)
  r.eq((await counter.textContent()).trim(), '1 / 2', 'case-sensitive Aa "alpha" matches 2 occurrences')
  r.eq(workspaceSearchCalls, 0, 'all in-doc find navigation & toggles made ZERO /api/search_wiki calls')

  // ---- 5. Preview mode (Ctrl+E): find works, replace controls hidden/blocked ----
  await page.keyboard.press('Control+e')
  await page.waitForTimeout(120)
  await page.keyboard.press('Control+h')
  await page.waitForTimeout(100)
  r.eq(await findBar.isVisible(), true, 'preview mode keeps find bar visible')
  r.eq(await findBar.locator('input[placeholder="替换为…"]').count(), 0, 'preview mode blocks replace input')
  // Return to source mode
  await page.keyboard.press('Control+e')
  await page.waitForTimeout(120)

  // ---- 6. Escape closes in-doc find bar, clears highlights, returns focus to editor ----
  await page.keyboard.press('Escape')
  await page.waitForTimeout(100)
  r.eq(await findBar.count(), 0, 'Escape closes in-doc find bar')
  r.eq(await page.locator('.cm-jade-find-match, .cm-jade-find-match-active').count(), 0, 'Escape clears find highlights')
  const editorFocused = await page.evaluate(() => {
    const cm = document.querySelector('.cm-editor')
    return Boolean(cm && (cm.classList.contains('cm-focused') || cm.contains(document.activeElement)))
  })
  r.eq(editorFocused, true, 'Escape returns focus to editor')

  // ---- 7. Ctrl+Shift+F workspace search remains completely independent ----
  await page.keyboard.press('Control+Shift+F')
  await page.waitForTimeout(150)
  r.eq(await findBar.count(), 0, 'Ctrl+Shift+F does NOT open in-doc find bar')
  const wsFindState = await page.evaluate(() => ({
    open: window.__autoJadeStore?.find_open?.value ?? window.__autoJadeStore?.find_open,
    mode: window.__autoJadeStore?.find_mode?.value ?? window.__autoJadeStore?.find_mode,
  }))
  r.eq(wsFindState.open, true, 'Ctrl+Shift+F opens workspace find panel')
  r.eq(wsFindState.mode, 'text', 'Ctrl+Shift+F switches workspace panel to text mode')
  r.eq(workspaceSearchCalls, 0, 'in-doc search never leaked into /api/search_wiki')

  r.finish({ wallMs: Math.round(t0() - body), prepMs: session.prepMs })
} finally {
  await browser.close()
  await session.stop()
}
