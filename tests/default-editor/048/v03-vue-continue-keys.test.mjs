// PLAN-048 · V-03/AC-03 (Vue, headless Chromium) — Real Enter list/quote
// continuation & empty-item exit & fenced code block boundary + single-step
// Ctrl+Z undo + Ctrl+Shift vs unshifted keybinding separation.
import { chromium } from '@playwright/test'
import { recorder, t0 } from './lib/recorder.mjs'
import { ensureVue, readEditorText } from './lib/session.mjs'

const r = recorder('048-v03-vue-continue-keys')
const B = (s) => Buffer.from(s, 'utf8')

const session = await ensureVue('v03-cont', [
  { rel: 'ListDoc.ad', bytes: B('') },
  { rel: 'OrphanPage.ad', bytes: B('# 孤页\n\n无链接。\n') },
])
const browser = await chromium.launch({ headless: true })

try {
  const page = await browser.newPage()
  await page.goto(session.url)
  const tree = page.locator('.jade-left-sidebar').first()
  await tree.getByText('ListDoc.ad', { exact: true }).waitFor({ state: 'visible', timeout: 15000 })
  await tree.getByText('ListDoc.ad', { exact: true }).click()
  await page.locator('.cm-content').waitFor({ state: 'visible', timeout: 8000 })
  await page.waitForTimeout(150)

  const body = t0()

  const setEditorDoc = async (text) => {
    await page.locator('.cm-content').click()
    await page.keyboard.press('Control+a')
    await page.keyboard.press('Backspace')
    await page.keyboard.insertText(text)
    await page.waitForTimeout(60)
  }

  // ---- 1. Unordered list continue, undo, and empty-item exit ----
  await setEditorDoc('- 条目一')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(40)
  r.eq(await readEditorText(page), '- 条目一\n- ', 'unordered list: Enter continues with "- "')
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(40)
  r.eq(await readEditorText(page), '- 条目一', 'unordered list: one Ctrl+Z undoes continuation')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(40)
  r.eq(await readEditorText(page), '- 条目一\n', 'unordered list: Enter on empty "- " exits list')

  // ---- 2. Ordered list continue & increment & exit ----
  await setEditorDoc('1. 第一项')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(40)
  r.eq(await readEditorText(page), '1. 第一项\n2. ', 'ordered list: Enter continues with "2. "')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(40)
  r.eq(await readEditorText(page), '1. 第一项\n', 'ordered list: Enter on empty "2. " exits list')

  // ---- 3. Task list continue (checked -> unchecked) & exit ----
  await setEditorDoc('- [x] 已完成')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(40)
  r.eq(await readEditorText(page), '- [x] 已完成\n- [ ] ', 'task list: checked item continues as "- [ ] "')
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(40)
  r.eq(await readEditorText(page), '- [x] 已完成', 'task list: one Ctrl+Z undoes continuation')

  // ---- 4. Blockquote continue & exit ----
  await setEditorDoc('> 引用内容')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(40)
  r.eq(await readEditorText(page), '> 引用内容\n> ', 'blockquote: Enter continues with "> "')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(40)
  r.eq(await readEditorText(page), '> 引用内容\n', 'blockquote: Enter on empty "> " exits quote')

  // ---- 5. Fenced code block MUST NOT continue ----
  await setEditorDoc('```md\n- 代码中的列表')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(40)
  r.eq(await readEditorText(page), '```md\n- 代码中的列表\n', 'fenced code block: Enter does NOT continue "- "')

  // ---- 6. Ctrl+Shift shortcuts stay distinct from unshifted Ctrl shortcuts ----
  // Ctrl+Shift+O -> opens Find panel in orphans mode (孤页清单), NOT Ctrl+O open!
  await page.keyboard.press('Control+Shift+O')
  await page.waitForTimeout(200)
  const hasOrphans = await page.evaluate(() => document.body.innerText.includes('孤页'))
  r.eq(hasOrphans, true, 'Ctrl+Shift+O opens Orphans panel (distinct from Ctrl+O)')

  // Ctrl+Shift+F -> opens Full-text Search (mode label "全文"), NOT CodeMirror inline Ctrl+F!
  await page.keyboard.press('Control+Shift+F')
  await page.waitForTimeout(200)
  const hasFullText = await page.evaluate(() =>
    [...document.querySelectorAll('*')].some((e) => e.children.length === 0 && e.textContent?.trim() === '全文' && !e.closest('.cm-editor')),
  )
  const hasCmSearch = (await page.locator('.cm-search').count()) > 0
  r.eq(hasFullText, true, 'Ctrl+Shift+F opens Full-text Search panel (distinct from Ctrl+F)')
  r.eq(hasCmSearch, false, 'Ctrl+Shift+F does NOT open CodeMirror inline search panel')

  // Ctrl+Shift+D -> opens Wanted list (悬空清单), NOT Switch Tab (Ctrl+D)!
  await page.keyboard.press('Control+Shift+D')
  await page.waitForTimeout(200)
  const hasWanted = await page.evaluate(() => document.body.innerText.includes('悬空'))
  r.eq(hasWanted, true, 'Ctrl+Shift+D opens Wanted panel (distinct from Ctrl+D)')

  r.finish({ wallMs: Math.round(t0() - body), prepMs: session.prepMs })
} finally {
  await browser.close()
  await session.stop()
}
