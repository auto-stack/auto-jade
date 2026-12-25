// PLAN-052 · V-02/AC-02 (Vue, headless Chromium) — 3-mode switcher, lossless rich editing
// (heading + paragraph CJK IME commit, delete, replace, preserving [[欢迎]] & YAML),
// unified single undo/redo across modes clearing dirty on original bytes, and Ctrl+S save & reopen.
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { recorder, REPO, t0 } from './lib/recorder.mjs'
import { ensureVue, readEditorText, readStoreState } from './lib/session.mjs'

const r = recorder('052-v02-vue-rich-edit')
const WRITING_PATH = path.join(REPO, 'docs/releases/v0.1.0-rc/sample-workspace/wiki/写作示例.ad')
const WRITING_BYTES = fs.readFileSync(WRITING_PATH)
const WRITING_SRC = WRITING_BYTES.toString('utf8')

const session = await ensureVue('v02-rich', [
  { rel: '写作示例.ad', bytes: WRITING_BYTES },
])
const ws = session.ws
const browser = await chromium.launch({ headless: true })

try {
  const context = await browser.newContext()
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)
  await page.goto(session.url)

  const tree = page.locator('.jade-left-sidebar').first()
  await tree.getByText('写作示例.ad', { exact: true }).waitFor({ state: 'visible', timeout: 15000 })
  await tree.getByText('写作示例.ad', { exact: true }).click()
  await page.locator('.cm-content').waitFor({ state: 'visible', timeout: 8000 })
  await page.waitForTimeout(150)

  const body = t0()

  // 1. Default mode is Source ("源码"), clean, exact original bytes
  let st = await readStoreState(page)
  r.eq(st.editor_mode, 'source', 'default editor_mode is source')
  r.eq(st.active_dirty, false, 'initial tab is clean')
  r.eq(st.active_body, WRITING_SRC, 'initial body matches 写作示例.ad byte-for-byte')
  r.eq(st.active_rev, 0, 'initial revision is 0')

  // 2. Switch to Rich Mode ("富文本 (受限保真)") -> zero re-serialization, no Save button
  await page.getByRole('button', { name: /块级富文本|富文本 \(受限保真\)/ }).click()
  await page.locator('[data-lossless-editor="true"]').waitFor({ state: 'visible', timeout: 5000 })
  await page.waitForTimeout(80)

  st = await readStoreState(page)
  r.eq(st.editor_mode, 'rich', 'switched to rich mode')
  r.eq(st.active_body, WRITING_SRC, 'switching to rich mode never re-serializes body')
  r.eq(st.active_dirty, false, 'switching to rich mode never marks dirty')
  r.eq(st.active_rev, 0, 'switching to rich mode never bumps rev')
  const engineSaveCount = await page.locator('.autodown-editor-save').count()
  r.eq(engineSaveCount, 0, 'engine built-in Save button is hidden in lossless rich mode')

  // 3. Edit heading in Rich Mode (insert "X" at start of `# 写作示例`)
  const headingSpan = page.locator('[data-lossless-editor="true"] [data-block-kind="heading"][data-span-id]').first()
  await headingSpan.click()
  await page.keyboard.press('Home')
  await page.keyboard.type('X')
  await page.waitForTimeout(100)

  st = await readStoreState(page)
  const expectedAfterH = WRITING_SRC.replace('# 写作示例', '# X写作示例')
  r.eq(st.active_body, expectedAfterH, 'heading insert X produces byte-exact source patch')
  r.eq(st.active_dirty, true, 'heading edit marks dirty')
  r.eq(st.rich_patches_applied, 1, 'rich_patches_applied is 1')

  // 4. Edit ordinary paragraph before [[欢迎]] with real CDP CJK IME commit ("请")
  const retSpan = page.locator('[data-lossless-editor="true"] [data-block-kind="paragraph"][data-span-id]', { hasText: '返回' }).first()
  await retSpan.click()
  await page.keyboard.press('Home')
  await cdp.send('Input.imeSetComposition', { text: 'qing', selectionStart: 4, selectionEnd: 4 })
  await page.waitForTimeout(60)
  // Preedit must NOT mutate source
  st = await readStoreState(page)
  r.eq(st.active_body, expectedAfterH, 'IME preedit in rich mode does not mutate source')
  await cdp.send('Input.insertText', { text: '请' })
  await page.waitForTimeout(120)

  st = await readStoreState(page)
  const expectedAfterP = expectedAfterH.replace('返回 [[欢迎]]。', '请返回 [[欢迎]]。')
  r.eq(st.active_body, expectedAfterP, 'CJK IME commit in rich paragraph preserves [[欢迎]] and every other byte')
  r.check(st.active_body.includes('[[欢迎]]'), '[[欢迎]] intact after rich edits')
  r.check(st.active_body.startsWith('---\ntitle: 写作示例\n'), 'YAML frontmatter intact byte-for-byte')
  r.eq(st.rich_patches_applied, 2, 'rich_patches_applied is 2')

  // 5. Delete & Replace in paragraph (`请` -> delete -> type `已`)
  await retSpan.click()
  await page.keyboard.press('Home')
  await page.keyboard.press('Delete')
  await page.waitForTimeout(80)
  st = await readStoreState(page)
  r.eq(st.active_body, expectedAfterH, 'Delete in rich paragraph removes only 请')

  await page.keyboard.type('已')
  await page.waitForTimeout(80)
  st = await readStoreState(page)
  const expectedAfterReplace = expectedAfterH.replace('返回 [[欢迎]]。', '已返回 [[欢迎]]。')
  r.eq(st.active_body, expectedAfterReplace, 'Replace in rich paragraph patches only target span')

  // 6. Mode switching round-trip (Rich -> Source -> Preview -> Rich) with ZERO re-serialization
  await page.getByRole('button', { name: '源码', exact: true }).click()
  await page.locator('.cm-content').waitFor({ state: 'visible', timeout: 5000 })
  await page.waitForTimeout(80)
  r.eq(await readEditorText(page), expectedAfterReplace, 'Source mode displays exact patched bytes')

  await page.getByRole('button', { name: '只读预览 (Ctrl+E)' }).click()
  await page.waitForTimeout(100)
  st = await readStoreState(page)
  r.eq(st.editor_mode, 'preview', 'switched to preview mode')
  r.eq(st.active_body, expectedAfterReplace, 'preview mode does not mutate body')

  await page.getByRole('button', { name: /块级富文本|富文本 \(受限保真\)/ }).click()
  await page.locator('[data-lossless-editor="true"]').waitFor({ state: 'visible', timeout: 5000 })
  await page.waitForTimeout(80)

  // 7. Single unified Undo history across rich edits & mode switches: undo all the way back to original clears dirty!
  await page.locator('[data-lossless-editor="true"]').click()
  for (let i = 0; i < 6; i++) {
    st = await readStoreState(page)
    if (st.active_body === WRITING_SRC) break
    await page.keyboard.press('Control+z')
    await page.waitForTimeout(80)
  }
  st = await readStoreState(page)
  r.eq(st.active_body, WRITING_SRC, 'Ctrl+Z in unified history restores exact original bytes')
  r.eq(st.active_dirty, false, 'undoing back to original clears dirty cleanly')

  // 8. Ctrl+Y redoes back in rich mode
  await page.keyboard.press('Control+y')
  await page.waitForTimeout(100)
  st = await readStoreState(page)
  r.eq(st.active_body, expectedAfterH, 'Ctrl+Y redoes first edit (# X写作示例)')
  r.eq(st.active_dirty, true, 'dirty restored after redo')

  // 9. Save via Ctrl+S (PLAN-044 write_source_versioned) & verify disk bytes + reopen
  await page.keyboard.press('Control+s')
  for (const till = Date.now() + 3000; Date.now() < till; await page.waitForTimeout(50)) {
    st = await readStoreState(page)
    if (!st.active_dirty && st.save_result === 'saved') break
  }
  st = await readStoreState(page)
  r.eq(st.save_result, 'saved', 'Ctrl+S saves via PLAN-044 gate')
  r.eq(st.active_dirty, false, 'dirty cleared after save')
  const diskText = fs.readFileSync(path.join(ws, '写作示例.ad'), 'utf8')
  r.eq(diskText, expectedAfterH, 'disk file matches exact patched bytes ([[欢迎]] & YAML preserved)')

  // Reload page to verify reopen reads exact bytes
  await page.reload()
  await tree.getByText('写作示例.ad', { exact: true }).waitFor({ state: 'visible', timeout: 10000 })
  await tree.getByText('写作示例.ad', { exact: true }).click()
  await page.locator('.cm-content').waitFor({ state: 'visible', timeout: 5000 })
  await page.waitForTimeout(120)
  r.eq(await readEditorText(page), expectedAfterH, 'reopen after save loads exact bytes')

  r.finish({ wallMs: Math.round(t0() - body), prepMs: session.prepMs })
} finally {
  await browser.close()
  await session.stop()
}
