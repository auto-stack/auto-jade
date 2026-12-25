// PLAN-044 · V-02 / AC-02 (Vue desktop) — a real external write triggers the
// conflict dialog with local/disk comparison; cancel keeps edits, Save As
// copy uses exclusive create, and reload requires confirmation before it
// replaces the confirmed buffer.
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { recorder, t0 } from './lib/recorder.mjs'
import { insertXFixtures, withX, lineCol } from './lib/expect.mjs'
import { ensureVue, waitFile } from './lib/session.mjs'

const r = recorder('044-v02-vue')
const start = t0()
const fx = insertXFixtures()
const f = fx.find((x) => x.bytes.length >= 9 && x.bytes.length <= 40 && x.bytes[0] < 0x80)
if (!f) {
  console.error('[044] preparation missing: no suitable ASCII 042 fixture')
  process.exit(3)
}
const original = f.bytes
const local = withX(f)
const external = Buffer.from(original)
external[0] = external[0] === 0x61 ? 0x5a : 0x61
const name = 'v02-conflict.ad'
const rel = `wiki/${name}`
const session = await ensureVue('v02', [{ name, bytes: original }])
const prepMs = session.prepMs
const file = path.join(session.ws, rel)
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  await page.goto(session.url)
  const tree = page.locator('.jade-left-sidebar').first()
  const folder = tree.getByText('wiki', { exact: true }).first()
  await folder.waitFor({ state: 'visible', timeout: 15000 })
  await folder.click()
  const stem = name.replace(/\.ad$/, '')
  const openRow = async () => {
    await tree.getByText(stem, { exact: true }).first().click()
    for (const till = Date.now() + 8000; Date.now() < till; ) {
      const up = await page.evaluate((s) => [...document.querySelectorAll('*')].some((e) => e.children.length === 0 && e.textContent === s && !e.closest('.jade-left-sidebar') && !e.closest('.cm-editor')), stem)
      if (up) return true
      await page.waitForTimeout(20)
    }
    return false
  }
  const typeLocalX = async () => {
    await page.locator('.cm-content').click()
    const lc = lineCol(original, f.start)
    await page.keyboard.press('Control+Home')
    for (let k = 0; k < lc.line; k++) await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Home')
    for (let k = 0; k < lc.col; k++) await page.keyboard.press('ArrowRight')
    await page.keyboard.type('X')
    await page.waitForTimeout(250)
  }
  r.eq(await openRow(), true, 'conflict: file opened')
  await typeLocalX()
  const st = fs.statSync(file)
  fs.writeFileSync(file, external)
  fs.utimesSync(file, st.atime, st.mtime)
  r.eq(fs.readFileSync(file), external, 'conflict: external same-length write landed')

  // 1. Save reports the conflict and shows both sides.
  await page.locator('button[title="保存"]').click()
  const dialog = page.getByRole('dialog')
  await dialog.waitFor({ state: 'visible', timeout: 5000 })
  r.check(await dialog.getByText('文件已在外部变化').isVisible(), 'conflict: dialog title visible')
  const dtext = await dialog.innerText()
  r.check(dtext.includes('本地缓冲') && dtext.includes('磁盘版本'), 'conflict: comparison columns visible', dtext.slice(0, 160))
  r.check(dtext.includes(local.toString('utf8')), 'conflict: local buffer shown')
  r.check(dtext.includes(external.toString('utf8')), 'conflict: disk bytes shown for comparison')
  r.eq(fs.readFileSync(file), external, 'conflict: external bytes not overwritten')

  // 2. Cancel keeps the edit and the external file.
  await dialog.getByRole('button', { name: '取消' }).click()
  await dialog.waitFor({ state: 'hidden', timeout: 3000 })
  r.eq(fs.readFileSync(file), external, 'cancel: disk untouched')
  const shownAfterCancel = await page.locator('.cm-content').innerText()
  r.check(shownAfterCancel.includes('X'), 'cancel: local edit still visible', shownAfterCancel.slice(0, 100))

  // 3. Save As copy: exclusive create only; the original external file stays.
  await page.locator('button[title="保存"]').click()
  await dialog.waitFor({ state: 'visible', timeout: 5000 })
  await dialog.locator('input[placeholder="另存副本路径…"]').fill('wiki/copy-vue.ad')
  await dialog.getByRole('button', { name: '另存为副本' }).click()
  await dialog.waitFor({ state: 'hidden', timeout: 5000 })
  const copyFile = path.join(session.ws, 'wiki/copy-vue.ad')
  r.eq(await waitFile(copyFile, (b) => b.equals(local), 5000), true, 'copy: new file has local buffer')
  r.eq(fs.readFileSync(copyFile), local, 'copy: exact local bytes')
  r.eq(fs.readFileSync(file), external, 'copy: original external file intact')

  // 4. Reload confirmation for a freshly opened original.
  r.eq(await openRow(), true, 'reload: original opened again')
  const treeLabels = await tree.locator('button').allInnerTexts().catch(() => [])
  void treeLabels
  await typeLocalX()
  fs.writeFileSync(file, external)
  await page.locator('button[title="保存"]').click()
  await dialog.waitFor({ state: 'visible', timeout: 5000 })
  await dialog.getByRole('button', { name: '重新载入…' }).click()
  const confirm = page.getByRole('alertdialog')
  await confirm.waitFor({ state: 'visible', timeout: 5000 })
  r.check((await confirm.innerText()).includes('重载会放弃此文档未保存的修改'), 'reload: confirmation dialog shown')
  await confirm.getByRole('button', { name: '放弃修改并重载' }).click()
  await confirm.waitFor({ state: 'hidden', timeout: 3000 })
  await page.waitForTimeout(400)
  const reloaded = await page.locator('.cm-content').innerText()
  r.eq(reloaded.replace(/\r\n?/g, '\n').trim(), external.toString('utf8').replace(/\r\n?/g, '\n').trim(), 'reload: external source loaded into editor')
  r.eq(fs.readFileSync(file), external, 'reload: disk external source kept')
} finally {
  await browser.close()
  await session.stop()
}
const wallMs = Math.round(t0() - start) - prepMs
r.finish({ prepMs, wallMs })
