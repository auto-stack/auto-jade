// PLAN-048 · V-02/AC-02 (Vue, headless Chromium) — 6 edit commands (menu +
// toolbar + shortcuts), cross-paragraph Chinese + emoji selection, clipboard
// roundtrip, clipboard-write-denied Cut preservation, read-only preview
// disabling, and modal input focus isolation.
import { chromium } from '@playwright/test'
import { recorder, t0 } from './lib/recorder.mjs'
import { ensureVue, readEditorText } from './lib/session.mjs'

const r = recorder('048-v02-vue-commands')
const B = (s) => Buffer.from(s, 'utf8')
const DOC = '第一段中文内容 📝\n第二段跨段选中。\n第三段保持不变。\n'

const session = await ensureVue('v02-cmds', [
  { rel: 'Sample.ad', bytes: B(DOC) },
])
const browser = await chromium.launch({ headless: true })

try {
  const context = await browser.newContext({
    permissions: ['clipboard-read', 'clipboard-write'],
  })
  const page = await context.newPage()
  await page.goto(session.url)
  const tree = page.locator('.jade-left-sidebar').first()
  await tree.getByText('Sample.ad', { exact: true }).waitFor({ state: 'visible', timeout: 15000 })

  const body = t0()

  const openEditMenu = async () => {
    await page.getByRole('menuitem', { name: '编辑' }).click()
    await page.getByRole('menuitem', { name: /撤销/ }).waitFor({ state: 'visible', timeout: 3000 })
  }

  // ---- 1. No tab open -> Edit menu items & toolbar Undo/Redo are disabled ----
  await openEditMenu()
  for (const label of ['撤销', '重做', '剪切', '复制', '粘贴', '全选']) {
    const item = page.getByRole('menuitem', { name: new RegExp(label) })
    r.eq(await item.count(), 1, `no-tab: Edit menu has "${label}"`)
    const disabled = await item.evaluate((el) => el.hasAttribute('data-disabled') || el.getAttribute('aria-disabled') === 'true')
    r.eq(disabled, true, `no-tab: "${label}" is disabled`)
  }
  await page.keyboard.press('Escape')

  // ---- 2. Open document -> toolbar Undo/Redo present & enabled ----
  await tree.getByText('Sample.ad', { exact: true }).click()
  await page.locator('.cm-content').waitFor({ state: 'visible', timeout: 8000 })
  await page.waitForTimeout(150)
  r.eq(await readEditorText(page), DOC, 'opened Sample.ad')

  const undoBtn = page.locator('button[title="撤销"]').first()
  const redoBtn = page.locator('button[title="重做"]').first()
  r.eq(await undoBtn.count(), 1, 'toolbar has Undo button')
  r.eq(await redoBtn.count(), 1, 'toolbar has Redo button')
  r.eq(await undoBtn.isDisabled(), false, 'toolbar Undo enabled in writable source mode')
  r.eq(await redoBtn.isDisabled(), false, 'toolbar Redo enabled in writable source mode')

  // ---- 3. Cross-paragraph selection (Chinese + emoji) + Copy via Edit menu ----
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+Home')
  // Select across first 2 lines using Shift+Down twice
  await page.keyboard.press('Shift+ArrowDown')
  await page.keyboard.press('Shift+ArrowDown')
  await openEditMenu()
  await page.getByRole('menuitem', { name: /复制/ }).click()
  await page.waitForTimeout(120)
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  r.eq(copied, '第一段中文内容 📝\n第二段跨段选中。\n', 'menu Copy copies cross-paragraph Chinese + emoji text')

  // ---- 4. Menu Cut (clipboard allowed) -> removes selection ONCE, Undo/Redo via toolbar ----
  await openEditMenu()
  await page.getByRole('menuitem', { name: /剪切/ }).click()
  await page.waitForTimeout(150)
  r.eq(await readEditorText(page), '第三段保持不变。\n', 'menu Cut removes cross-paragraph selection once')
  r.eq(await page.evaluate(() => navigator.clipboard.readText()), '第一段中文内容 📝\n第二段跨段选中。\n', 'menu Cut wrote selection to clipboard')

  await undoBtn.click()
  await page.waitForTimeout(120)
  r.eq(await readEditorText(page), DOC, 'toolbar Undo restores cut text in one step')

  await redoBtn.click()
  await page.waitForTimeout(120)
  r.eq(await readEditorText(page), '第三段保持不变。\n', 'toolbar Redo reapplies cut in one step')

  // Restore via menu Undo
  await openEditMenu()
  await page.getByRole('menuitem', { name: /撤销/ }).click()
  await page.waitForTimeout(120)
  r.eq(await readEditorText(page), DOC, 'menu Undo restores full document')

  // ---- 5. External clipboard -> menu Paste -> pasted ONCE + single-step Ctrl+Z ----
  await page.evaluate(() => navigator.clipboard.writeText('外部剪贴板🌟'))
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+Home')
  await openEditMenu()
  await page.getByRole('menuitem', { name: /粘贴/ }).click()
  await page.waitForTimeout(150)
  r.eq(await readEditorText(page), '外部剪贴板🌟' + DOC, 'menu Paste inserts external clipboard text once')
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(120)
  r.eq(await readEditorText(page), DOC, 'Ctrl+Z undoes menu Paste cleanly in one step')

  // ---- 6. Menu Select All + Clipboard-Write-Denied Cut MUST preserve original text ----
  await page.evaluate(() => navigator.clipboard.writeText('sentinel'))
  await openEditMenu()
  await page.getByRole('menuitem', { name: /全选/ }).click()
  await page.waitForTimeout(80)
  await openEditMenu()
  await page.getByRole('menuitem', { name: /复制/ }).click()
  await page.waitForTimeout(100)
  r.eq(await page.evaluate(() => navigator.clipboard.readText()), DOC, 'menu Select All selects entire document')

  // Inject clipboard write failure
  await page.evaluate(() => {
    const orig = navigator.clipboard.writeText.bind(navigator.clipboard)
    window.__origWriteText = orig
    navigator.clipboard.writeText = () => Promise.reject(new DOMException('Clipboard write denied', 'NotAllowedError'))
  })
  await openEditMenu()
  await page.getByRole('menuitem', { name: /剪切/ }).click()
  await page.waitForTimeout(150)
  r.eq(await readEditorText(page), DOC, 'denied clipboard Cut preserves exact original text (zero loss)')
  // Restore clipboard
  await page.evaluate(() => {
    if (window.__origWriteText) navigator.clipboard.writeText = window.__origWriteText
  })

  // ---- 7. Read-only Preview disables Edit commands & does not mutate source ----
  await page.keyboard.press('Control+e')
  await page.waitForTimeout(150)
  r.eq(await undoBtn.isDisabled(), true, 'preview: toolbar Undo disabled')
  r.eq(await redoBtn.isDisabled(), true, 'preview: toolbar Redo disabled')
  await openEditMenu()
  for (const label of ['撤销', '重做', '剪切', '粘贴']) {
    const item = page.getByRole('menuitem', { name: new RegExp(label) })
    const disabled = await item.evaluate((el) => el.hasAttribute('data-disabled') || el.getAttribute('aria-disabled') === 'true')
    r.eq(disabled, true, `preview: Edit write menu "${label}" is disabled`)
  }
  // PLAN-053 read-mode contract: non-mutating Copy / Select All remain enabled in preview/read mode.
  for (const label of ['复制', '全选']) {
    const item = page.getByRole('menuitem', { name: new RegExp(label) })
    const disabled = await item.evaluate((el) => el.hasAttribute('data-disabled') || el.getAttribute('aria-disabled') === 'true')
    r.eq(disabled, false, `preview: Edit read-only menu "${label}" stays enabled (PLAN-053)`)
  }
  await page.keyboard.press('Escape')
  // Return to source mode
  await page.keyboard.press('Control+e')
  await page.waitForTimeout(150)
  r.eq(await readEditorText(page), DOC, 'back from preview: source text untouched')

  // ---- 8. Modal input focus isolation: Ctrl+A/C/V/X in modal input does NOT mutate document ----
  await page.getByText('文件', { exact: true }).first().click()
  await page.getByRole('menuitem', { name: /^重命名…/ }).click()
  const dlg = page.getByRole('dialog')
  const input = dlg.getByPlaceholder('新名称…')
  await input.waitFor({ state: 'visible', timeout: 5000 })
  await input.click()
  await input.fill('临时名称')
  await page.keyboard.press('Control+a')
  await page.keyboard.press('Control+c')
  await page.keyboard.press('Control+x')
  r.eq(await input.inputValue(), '', 'modal input: Ctrl+A + Ctrl+X clears modal input only')
  await page.keyboard.press('Control+v')
  r.eq(await input.inputValue(), '临时名称', 'modal input: Ctrl+V pastes into modal input only')
  await dlg.getByRole('button', { name: '取消' }).click()
  await page.waitForTimeout(100)
  r.eq(await readEditorText(page), DOC, 'modal input clipboard ops left document body 100% untouched')

  r.finish({ wallMs: Math.round(t0() - body), prepMs: session.prepMs })
} finally {
  await browser.close()
  await session.stop()
}
