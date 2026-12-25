// PLAN-059 · V-02/AC-02 (Vue, headless Chromium) — Left gutter (+ / ⋮⋮), `/` Slash menu,
// Block action menu (convert/duplicate/move-up/move-down/delete), HTML5 drag-and-drop reorder,
// Selection Bubble Menu (bold wrap+unwrap, italic, inline code), and unified single-step Ctrl+Z undo
// across Block Rich Mode and Source Mode.
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { ARTIFACTS_DIR, recorder, t0 } from './lib/recorder.mjs'
import { ensureVue, readEditorText, readStoreState } from './lib/session.mjs'

const r = recorder('059-v02-gutter-slash-bubble-undo-vue')

const DOC = [
  '---',
  'title: 块交互测试',
  '---',
  '',
  '# 主标题',
  '',
  '第一段包含重点词汇与 [[欢迎]] 保留。',
  '',
  '第二段用于转换与拖拽测试。',
  '',
  '第三段保持末尾位置。',
  '',
].join('\n')

const session = await ensureVue('v02-interact', [
  { rel: 'Interact.ad', bytes: Buffer.from(DOC, 'utf8') },
])
const browser = await chromium.launch({ headless: true })

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()
  await page.goto(session.url)

  const tree = page.locator('.jade-left-sidebar').first()
  await tree.getByText(/Interact\.ad|块交互测试/).first().waitFor({ state: 'visible', timeout: 15000 })
  await tree.getByText(/Interact\.ad|块交互测试/).first().click()
  await page.locator('.cm-content').waitFor({ state: 'visible', timeout: 8000 })
  await page.waitForTimeout(120)

  const body = t0()
  fs.mkdirSync(ARTIFACTS_DIR, { recursive: true })

  // Switch to dark theme so Slash / Block / Bubble menu screenshots match the dark design mockup
  const isDarkInit = await page.evaluate(() => Boolean(globalThis.__autoJadeApp?.dark_mode?.value ?? globalThis.__autoJadeApp?.dark_mode))
  if (!isDarkInit) {
    await page.evaluate(() => globalThis.__autoJadeApp?.ActToggleTheme?.())
    await page.waitForTimeout(100)
  }

  await page.getByRole('button', { name: '块级富文本', exact: true }).click()
  await page.locator('[data-lossless-editor="true"]').waitFor({ state: 'visible', timeout: 5000 })
  await page.waitForTimeout(80)

  // 1. Hover heading row -> click `+` gutter button -> open `/` Slash Command Menu -> screenshot -> insert Callout
  const headingRow = page.locator('.autodown-block-row[data-block-kind="heading"]').first()
  await headingRow.hover()
  await headingRow.locator('[data-gutter-plus="true"]').click()
  const slashMenu = page.locator('[data-lossless-slash-menu="true"]')
  await slashMenu.waitFor({ state: 'visible', timeout: 3000 })
  r.eq(await slashMenu.isVisible(), true, '+ gutter button opens Slash Command Menu')
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'plan059-slash-menu-dark.png') })

  await slashMenu.locator('.autodown-lossless-slash-search').fill('callout')
  await page.waitForTimeout(50)
  r.eq(await slashMenu.locator('[data-slash-kind="callout"]').isVisible(), true, 'slash menu filters to callout')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(100)

  let st = await readStoreState(page)
  r.check(st.active_body.includes('> [!NOTE]\n> 提示内容'), 'slash menu inserted Callout block')
  r.check(st.active_body.startsWith('---\ntitle: 块交互测试\n---\n'), 'YAML preserved after slash insert')
  r.check(st.active_body.includes('[[欢迎]]'), '[[欢迎]] preserved after slash insert')

  // Single Ctrl+Z undoes the entire Callout insertion in ONE step!
  await page.locator('[data-lossless-editor="true"]').click({ position: { x: 10, y: 10 } })
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(100)
  st = await readStoreState(page)
  r.eq(st.active_body, DOC, 'single Ctrl+Z undoes Callout insert byte-for-byte')
  r.eq(st.active_dirty, false, 'dirty cleared after undoing Callout insert')

  // 2. Typing `/` in a paragraph opens `/` Slash Menu via keyboard and inserts a Task block
  const para3Span = page.locator('[data-block-kind="paragraph"][data-span-id]', { hasText: '第三段保持末尾位置' }).first()
  await para3Span.click()
  await page.keyboard.press('Home')
  await page.keyboard.press('/')
  await slashMenu.waitFor({ state: 'visible', timeout: 3000 })
  r.eq(await slashMenu.isVisible(), true, 'typing / at paragraph start opens Slash Command Menu')
  await slashMenu.locator('[data-slash-kind="task"]').click()
  await page.waitForTimeout(100)
  st = await readStoreState(page)
  r.check(st.active_body.includes('- [ ] 待办事项'), 'slash menu via / inserted Task block')

  // Undo back to DOC cleanly
  await page.locator('[data-lossless-editor="true"]').click({ position: { x: 10, y: 10 } })
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(100)
  st = await readStoreState(page)
  r.eq(st.active_body, DOC, 'single Ctrl+Z undoes / task insert')

  // 3. Block Action Menu (⋮⋮): Convert, Duplicate, Move Up/Down, Delete
  const para2Row = page.locator('.autodown-block-row[data-block-kind="paragraph"]', { hasText: '第二段用于转换与拖拽测试' }).first()
  await para2Row.hover()
  await para2Row.locator('[data-gutter-drag="true"]').click()
  const blockMenu = page.locator('[data-lossless-block-menu="true"]')
  await blockMenu.waitFor({ state: 'visible', timeout: 3000 })
  r.eq(await blockMenu.isVisible(), true, '⋮⋮ click opens Block Action Menu')
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'plan059-block-menu-dark.png') })

  // Convert paragraph 2 -> H2
  await blockMenu.locator('[data-convert-kind="h2"]').click()
  await page.waitForTimeout(100)
  st = await readStoreState(page)
  r.check(st.active_body.includes('## 第二段用于转换与拖拽测试。'), 'block menu converted paragraph to H2')
  const afterConvert = st.active_body

  // Duplicate H2
  const h2Row = page.locator('.autodown-block-row[data-block-kind="heading"]', { hasText: '第二段用于转换与拖拽测试' }).first()
  await h2Row.hover()
  await h2Row.locator('[data-gutter-drag="true"]').click()
  await blockMenu.waitFor({ state: 'visible', timeout: 3000 })
  await blockMenu.locator('[data-block-action="duplicate"]').click()
  await page.waitForTimeout(100)
  st = await readStoreState(page)
  r.eq(st.active_body.split('## 第二段用于转换与拖拽测试。').length, 3, 'block menu duplicated H2 exact bytes')

  // Delete the duplicated H2
  const dupH2Row = page.locator('.autodown-block-row[data-block-kind="heading"]', { hasText: '第二段用于转换与拖拽测试' }).nth(1)
  await dupH2Row.hover()
  await dupH2Row.locator('[data-gutter-drag="true"]').click()
  await blockMenu.waitFor({ state: 'visible', timeout: 3000 })
  await blockMenu.locator('[data-block-action="delete"]').click()
  await page.waitForTimeout(100)
  st = await readStoreState(page)
  r.eq(st.active_body, afterConvert, 'block menu deleted duplicate cleanly')

  // Move Up via block menu (moves H2 above paragraph 1)
  await h2Row.hover()
  await h2Row.locator('[data-gutter-drag="true"]').click()
  await blockMenu.waitFor({ state: 'visible', timeout: 3000 })
  await blockMenu.locator('[data-block-action="move-up"]').click()
  await page.waitForTimeout(100)
  st = await readStoreState(page)
  r.check(
    st.active_body.indexOf('## 第二段用于转换与拖拽测试。') < st.active_body.indexOf('第一段包含重点词汇'),
    'move-up moved H2 above paragraph 1',
  )
  r.check(st.active_body.includes('[[欢迎]]'), '[[欢迎]] intact after block move-up')

  // Single Ctrl+Z undoes the move-up in ONE step!
  await page.locator('[data-lossless-editor="true"]').click({ position: { x: 10, y: 10 } })
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(100)
  st = await readStoreState(page)
  r.eq(st.active_body, afterConvert, 'single Ctrl+Z undoes move-up atomically')

  // 4. HTML5 drag-and-drop reorder (drag paragraph 3 before H2)
  const para3Row = page.locator('.autodown-block-row[data-block-kind="paragraph"]', { hasText: '第三段保持末尾位置' }).first()
  await page.evaluate(() => {
    const srcRow = Array.from(document.querySelectorAll('.autodown-block-row')).find((el) =>
      el.textContent?.includes('第三段保持末尾位置'),
    )
    const dstRow = Array.from(document.querySelectorAll('.autodown-block-row')).find((el) =>
      el.textContent?.includes('第二段用于转换与拖拽测试'),
    )
    const handle = srcRow?.querySelector('[data-gutter-drag="true"]')
    if (!handle || !dstRow) return
    const dt = new DataTransfer()
    handle.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }))
    const rect = dstRow.getBoundingClientRect()
    dstRow.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, clientY: rect.top + 2, dataTransfer: dt }))
    dstRow.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, clientY: rect.top + 2, dataTransfer: dt }))
    handle.dispatchEvent(new DragEvent('dragend', { bubbles: true, cancelable: true, dataTransfer: dt }))
  })
  await page.waitForTimeout(100)
  st = await readStoreState(page)
  r.check(
    st.active_body.indexOf('第三段保持末尾位置。') < st.active_body.indexOf('## 第二段用于转换与拖拽测试。'),
    'HTML5 drag-and-drop reordered paragraph 3 before H2',
  )

  // Undo drag reorder in ONE step
  await page.locator('[data-lossless-editor="true"]').click({ position: { x: 10, y: 10 } })
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(100)
  st = await readStoreState(page)
  r.eq(st.active_body, afterConvert, 'single Ctrl+Z undoes drag reorder atomically')

  // 5. Selection Bubble Menu: bold wrap -> screenshot -> bold smart unwrap -> italic -> inline code
  const selectWordInPara1 = async (word) => {
    await page.evaluate((w) => {
      const span = Array.from(document.querySelectorAll('[data-block-kind="paragraph"][data-span-id]')).find((el) =>
        el.textContent?.includes(w),
      )
      if (!span || !span.firstChild) return
      const txt = span.firstChild.textContent ?? ''
      const idx = txt.indexOf(w)
      if (idx < 0) return
      const range = document.createRange()
      range.setStart(span.firstChild, idx)
      range.setEnd(span.firstChild, idx + w.length)
      const sel = window.getSelection()
      sel?.removeAllRanges()
      sel?.addRange(range)
      document.dispatchEvent(new Event('selectionchange'))
    }, word)
    await page.waitForTimeout(80)
  }

  await selectWordInPara1('重点词汇')
  const bubble = page.locator('[data-lossless-bubble="true"]')
  await bubble.waitFor({ state: 'visible', timeout: 3000 })
  r.eq(await bubble.isVisible(), true, 'Selection Bubble Menu appears over non-empty span selection')
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'plan059-bubble-menu-dark.png') })

  // Bold wrap
  await bubble.locator('[data-bubble-mark="bold"]').click()
  await page.waitForTimeout(100)
  st = await readStoreState(page)
  r.check(st.active_body.includes('第一段包含**重点词汇**与 [[欢迎]] 保留。'), 'bubble menu wrapped selection with **bold**')

  // Bold smart unwrap
  await selectWordInPara1('重点词汇')
  await bubble.waitFor({ state: 'visible', timeout: 3000 })
  await bubble.locator('[data-bubble-mark="bold"]').click()
  await page.waitForTimeout(100)
  st = await readStoreState(page)
  r.check(st.active_body.includes('第一段包含重点词汇与 [[欢迎]] 保留。'), 'bubble menu smartly unwrapped **bold**')

  // Italic wrap
  await selectWordInPara1('重点词汇')
  await bubble.waitFor({ state: 'visible', timeout: 3000 })
  await bubble.locator('[data-bubble-mark="italic"]').click()
  await page.waitForTimeout(100)
  st = await readStoreState(page)
  r.check(st.active_body.includes('第一段包含*重点词汇*与 [[欢迎]] 保留。'), 'bubble menu wrapped selection with *italic*')

  // Undo italic -> wrap inline code
  await page.locator('[data-lossless-editor="true"]').click({ position: { x: 10, y: 10 } })
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(100)
  await selectWordInPara1('重点词汇')
  await bubble.waitFor({ state: 'visible', timeout: 3000 })
  await bubble.locator('[data-bubble-mark="code"]').click()
  await page.waitForTimeout(100)
  st = await readStoreState(page)
  r.check(st.active_body.includes('第一段包含`重点词汇`与 [[欢迎]] 保留。'), 'bubble menu wrapped selection with `inline code`')

  // 6. Switch back to Source Mode and undo all remaining operations continuously back to original DOC!
  await page.getByRole('button', { name: '源码', exact: true }).click()
  await page.locator('.cm-content').waitFor({ state: 'visible', timeout: 5000 })
  await page.waitForTimeout(80)
  r.eq(await readEditorText(page), st.active_body, 'Source mode displays exact patched bytes after block operations')

  await page.locator('.cm-content').click()
  for (let i = 0; i < 12; i++) {
    st = await readStoreState(page)
    if (st.active_body === DOC) break
    await page.keyboard.press('Control+z')
    await page.waitForTimeout(60)
  }
  st = await readStoreState(page)
  r.eq(st.active_body, DOC, 'unified Ctrl+Z across Source mode restores exact original bytes')
  r.eq(st.active_dirty, false, 'dirty cleared after cross-mode full undo')

  // Verify Ctrl+Y redo works in unified history
  await page.keyboard.press('Control+y')
  await page.waitForTimeout(80)
  st = await readStoreState(page)
  r.check(st.active_body !== DOC && st.active_dirty, 'Ctrl+Y redoes operation in unified history')

  r.finish({ wallMs: Math.round(t0() - body), prepMs: session.prepMs })
} finally {
  await browser.close()
  await session.stop()
}
