// PLAN-044 · V-01 / AC-01 (Vue desktop) — real Chromium keyboard and UI
// save entries: one 042 fixture each through the File menu, the toolbar
// button and Ctrl+S; disk bytes must equal the expected edit, a second save
// must be a zero-write no-change, and reopening must load the saved bytes.
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { recorder, t0 } from './lib/recorder.mjs'
import { insertXFixtures, withX, lineCol, FIXTURE_FILE } from './lib/expect.mjs'
import { ensureVue, waitFile } from './lib/session.mjs'

const r = recorder('044-v01-vue')
const start = t0()
const fx = insertXFixtures().filter((f) => f.bytes.length > 0 && !f.name.startsWith('README')).slice(0, 3)
const entries = ['menu', 'toolbar', 'shortcut']
const files = fx.map((f, i) => ({ name: `v01-${entries[i]}.ad`, bytes: f.bytes }))
const session = await ensureVue('v01', files)
const prepMs = session.prepMs
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  const open = async () => {
    await page.goto(session.url)
    const tree = page.locator('.jade-left-sidebar').first()
    const folder = tree.getByText('wiki', { exact: true }).first()
    await folder.waitFor({ state: 'visible', timeout: 15000 })
    await folder.click()
    return tree
  }
  const treeLabel = (f, name) => {
    const m = f.bytes.toString('utf8').replace(/^\uFEFF/, '').match(/^title: (.*)$/m)
    return m ? m[1].trim() : name.replace(/\.ad$/, '')
  }
  const openRow = async (tree, f, name) => {
    const stem = name.replace(/\.ad$/, '')
    const lbl = treeLabel(f, name)
    const row = tree.getByText(lbl, { exact: true }).first()
    if (await row.isVisible()) await row.click()
    else await tree.getByText(stem, { exact: true }).first().click()
    const tabUp = () => page.evaluate(
      (labels) => [...document.querySelectorAll('*')].some((e) => e.children.length === 0 && labels.includes(e.textContent) && !e.closest('.jade-left-sidebar') && !e.closest('.cm-editor')),
      [stem, lbl],
    )
    for (const till = Date.now() + 8000; Date.now() < till && !(await tabUp()); ) await page.waitForTimeout(20)
    return tabUp()
  }
  const save = async (entry) => {
    if (entry === 'menu') {
      await page.getByText('文件', { exact: true }).first().click()
      await page.getByRole('menuitem', { name: /保存/ }).first().click({ timeout: 3000 })
    } else if (entry === 'toolbar') {
      await page.locator('button[title="保存"]').click()
    } else {
      await page.locator('.cm-content').click()
      await page.keyboard.press('Control+s')
    }
  }

  let tree = await open()
  for (let i = 0; i < fx.length; i++) {
    const f = fx[i]
    const entry = entries[i]
    const rel = `wiki/${files[i].name}`
    const file = path.join(session.ws, rel)
    const expected = withX(f)
    r.eq(fs.readFileSync(file), f.bytes, `${entry}: fixture bytes are pinned`)
    r.eq(await openRow(tree, f, files[i].name), true, `${entry}: document tab opened`)
    await page.locator('.cm-content').click()
    const lc = lineCol(f.bytes, f.start)
    await page.keyboard.press('Control+Home')
    for (let k = 0; k < lc.line; k++) await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Home')
    const bomSteps = lc.line === 0 && f.bytes[0] === 0xef ? 1 : 0
    for (let k = 0; k < lc.col - bomSteps; k++) await page.keyboard.press('ArrowRight')
    await page.keyboard.type('X')
    await page.waitForTimeout(250)
    await save(entry)
    const saved = await waitFile(file, (b) => b.equals(expected), 6000)
    r.eq(saved, true, `${entry}: ${entry} save wrote the expected bytes`)
    r.eq(fs.readFileSync(file), expected, `${entry}: disk = source with one typed X`)
    // no-change save: same entry again, zero disk write (mtime/inode kept).
    const before = fs.statSync(file)
    await save(entry)
    let sawNoChange = false
    for (const till = Date.now() + 2500; Date.now() < till && !sawNoChange; ) {
      sawNoChange = (await page.locator('body').innerText()).includes(`no-change: ${rel}`)
      if (!sawNoChange) await page.waitForTimeout(30)
    }
    r.eq(sawNoChange, true, `${entry}: unchanged save reports no-change in the host status`)
    const after = fs.statSync(file)
    r.eq(after.mtimeMs, before.mtimeMs, `${entry}: no-change keeps mtime`)
    r.eq(after.ino, before.ino, `${entry}: no-change keeps file identity`)
  }
  // Close/reopen the app and open each saved file again from the tree.
  tree = await open()
  for (let i = 0; i < fx.length; i++) {
    const f = fx[i]
    const entry = entries[i]
    r.eq(await openRow(tree, f, files[i].name), true, `${entry}: reopened document tab`)
    const shown = (await page.locator('.cm-line').allInnerTexts()).join('\n')
    r.check(shown.includes('X'), `${entry}: reopened editor shows the saved edit`, shown.slice(0, 200))
    r.eq(fs.readFileSync(path.join(session.ws, `wiki/${files[i].name}`)), withX(f), `${entry}: reopened file still has exact bytes`)
  }
} finally {
  await browser.close()
  await session.stop()
}
const wallMs = Math.round(t0() - start) - prepMs
r.finish({ prepMs, wallMs })
