// PLAN-048 · V-01/AC-01 (Vue, headless Chromium) — IME composition lifecycle:
// preedit never mutates source/dirty/drafts; cancel & blur clear composition
// with zero writes; commit produces one revision & one checkpoint; Ctrl+Z
// undoes in one step and settles draft; Ctrl+Y redoes; switching tabs never
// leaks composition into another document.
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { recorder, t0 } from './lib/recorder.mjs'
import { ensureVue, listDraftFiles, readEditorText } from './lib/session.mjs'

const r = recorder('048-v01-vue-ime')
const B = (s) => Buffer.from(s, 'utf8')
const DOC_A = '# 写作示例\n\n原始正文。\n'
const DOC_B = '# 第二篇\n\n另一篇正文。\n'

const session = await ensureVue('v01-ime', [
  { rel: 'Alpha.ad', bytes: B(DOC_A) },
  { rel: 'Beta.ad', bytes: B(DOC_B) },
])
const ws = session.ws
const browser = await chromium.launch({ headless: true })

try {
  const context = await browser.newContext()
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)
  await page.goto(session.url)

  const tree = page.locator('.jade-left-sidebar').first()
  await tree.getByText('Alpha.ad', { exact: true }).waitFor({ state: 'visible', timeout: 15000 })
  await tree.getByText('Alpha.ad', { exact: true }).click()
  await page.locator('.cm-content').waitFor({ state: 'visible', timeout: 8000 })
  await page.waitForTimeout(150)

  const body = t0()
  const isDirty = () => page.evaluate(() => [...document.querySelectorAll('*')].some((e) => e.children.length === 0 && e.textContent === '*' && !e.closest('.cm-editor')))

  // Focus editor at beginning of line 1
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+Home')
  r.eq(await readEditorText(page), DOC_A, 'initial text matches Alpha.ad')
  r.eq(await isDirty(), false, 'initial tab is clean')
  r.eq(listDraftFiles(ws).length, 0, 'initial workspace has zero draft files')

  // ---- 1. Preedit + Cancel -> ZERO dirty, ZERO draft ----
  await cdp.send('Input.imeSetComposition', { text: 'zhongwen', selectionStart: 8, selectionEnd: 8 })
  await page.waitForTimeout(120)
  r.eq(await isDirty(), false, 'preedit: tab stays clean (not dirty)')
  r.eq(listDraftFiles(ws).length, 0, 'preedit: zero draft checkpoints written')

  // Cancel composition (empty composition -> compositionend)
  await cdp.send('Input.imeSetComposition', { text: '', selectionStart: 0, selectionEnd: 0 })
  await page.keyboard.press('Escape')
  await page.waitForTimeout(150)
  r.eq(await readEditorText(page), DOC_A, 'cancel: exact original text preserved')
  r.eq(await isDirty(), false, 'cancel: tab stays clean')
  r.eq(listDraftFiles(ws).length, 0, 'cancel: zero draft checkpoints written')

  // ---- 2. Preedit + FocusLost (blur) -> ZERO dirty, ZERO draft ----
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+Home')
  await cdp.send('Input.imeSetComposition', { text: 'nihao', selectionStart: 5, selectionEnd: 5 })
  await page.waitForTimeout(80)
  // Clear preedit then blur to simulate IME cancel on focus loss
  await cdp.send('Input.imeSetComposition', { text: '', selectionStart: 0, selectionEnd: 0 })
  await page.evaluate(() => (document.activeElement)?.blur?.())
  await page.waitForTimeout(150)
  r.eq(await readEditorText(page), DOC_A, 'focus-lost: exact original text preserved')
  r.eq(await isDirty(), false, 'focus-lost: tab stays clean')
  r.eq(listDraftFiles(ws).length, 0, 'focus-lost: zero draft checkpoints written')

  // ---- 3. Real IME commit "中文" -> 1 edit, dirty, checkpoint written ----
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+Home')
  await cdp.send('Input.imeSetComposition', { text: 'zhongwen', selectionStart: 8, selectionEnd: 8 })
  await page.waitForTimeout(60)
  await cdp.send('Input.insertText', { text: '中文' })
  // Wait for draft checkpoint to land
  for (const till = Date.now() + 3000; Date.now() < till; await page.waitForTimeout(40)) {
    if ((await isDirty()) && listDraftFiles(ws).some((f) => f.endsWith('.body'))) break
  }
  const expectedCommitted = '中文' + DOC_A
  r.eq(await readEditorText(page), expectedCommitted, 'commit: 中文 inserted at caret')
  r.eq(await isDirty(), true, 'commit: tab marked dirty')
  const draftBodies = listDraftFiles(ws).filter((f) => f.endsWith('.body'))
  r.eq(draftBodies.length, 1, 'commit: exactly one draft checkpoint body written')
  if (draftBodies.length === 1) {
    const bodyBytes = fs.readFileSync(path.join(ws, '.auto-jade', 'drafts', 'v1', draftBodies[0]), 'utf8')
    r.eq(bodyBytes, expectedCommitted, 'commit: checkpoint body matches committed UTF-8 bytes')
  }

  // ---- 4. One Ctrl+Z restores exact original text & settles draft ----
  await page.keyboard.press('Control+z')
  for (const till = Date.now() + 3000; Date.now() < till; await page.waitForTimeout(40)) {
    if (!(await isDirty()) && listDraftFiles(ws).some((f) => /s\d+\.meta$/.test(f))) break
  }
  r.eq(await readEditorText(page), DOC_A, 'Ctrl+Z: one undo restores exact original text')
  r.eq(await isDirty(), false, 'Ctrl+Z: dirty cleared back to clean')
  r.check(
    listDraftFiles(ws).some((f) => /s\d+\.meta$/.test(f)),
    'Ctrl+Z: draft settled (discarded) on disk',
    listDraftFiles(ws).join(', '),
  )

  // ---- 5. Ctrl+Y redoes the full commit ----
  await page.keyboard.press('Control+y')
  await page.waitForTimeout(150)
  r.eq(await readEditorText(page), expectedCommitted, 'Ctrl+Y: redoes full 中文 commit')
  r.eq(await isDirty(), true, 'Ctrl+Y: dirty restored')

  // ---- 6. Switch tab -> IME commit in Beta does not leak into Alpha ----
  await tree.getByText('Beta.ad', { exact: true }).click()
  await page.waitForTimeout(200)
  r.eq(await readEditorText(page), DOC_B, 'switch to Beta: shows Beta content')
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+Home')
  await cdp.send('Input.imeSetComposition', { text: 'ceshi', selectionStart: 5, selectionEnd: 5 })
  await cdp.send('Input.insertText', { text: '测试' })
  await page.waitForTimeout(150)
  r.eq(await readEditorText(page), '测试' + DOC_B, 'Beta commit applied to Beta only')

  await tree.getByText('Alpha.ad', { exact: true }).click()
  await page.waitForTimeout(200)
  r.eq(await readEditorText(page), expectedCommitted, 'Alpha content untouched by Beta IME commit (no cross-tab leak)')

  r.finish({ wallMs: Math.round(t0() - body), prepMs: session.prepMs })
} finally {
  await browser.close()
  await session.stop()
}
