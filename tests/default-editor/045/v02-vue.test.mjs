// PLAN-045 · V-02 / AC-02 (Vue desktop) — the generated Vue application with
// the compiled Rust backend. A save of revision 1 is held by the backend while
// revision 2's checkpoint is confirmed; the settlement of revision 1 leaves
// revision 2 recoverable. Both processes are then killed without cleanup and
// the restarted application offers exactly that revision.
//
//   node tests/default-editor/045/v02-vue.test.mjs
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { recorder, t0, HERE } from './lib/recorder.mjs'
import { ensureVue, waitFile } from './lib/session.mjs'

const r = recorder('045-v02-vue')
const start = t0()
const RUNTIME = path.join(HERE, '.runtime')
const ws = path.join(RUNTIME, 'vue-ws-v02')
fs.rmSync(ws, { recursive: true, force: true })
const ORIGINAL = Buffer.from('held-save\n')
const REV1 = Buffer.from('Xheld-save\n')
const REV2 = Buffer.from('XYheld-save\n')
const rel = 'wiki/q.ad'
const file = path.join(ws, rel)
const docDir = path.join(ws, '.auto-jade', 'drafts', 'v1')
const body = () => fs.readFileSync(file)
process.env.AUTO_JADE_SAVE_PAUSE_BEFORE_SWAP_MS = '3000'
let session = await ensureVue('v02', [{ name: 'q.ad', bytes: ORIGINAL }], { ws })
const prepMs = session.prepMs
const browser = await chromium.launch()
const openApp = async () => {
  const page = await browser.newPage()
  await page.goto(session.url)
  const tree = page.locator('.jade-left-sidebar').first()
  await tree.getByText('wiki', { exact: true }).first().waitFor({ state: 'visible', timeout: 15000 })
  await tree.getByText('wiki', { exact: true }).first().click()
  await tree.getByText('q.ad', { exact: true }).first().click()
  for (let till = Date.now() + 8000; Date.now() < till; ) {
    if (await page.locator('.cm-content').count()) break
    await page.waitForTimeout(20)
  }
  return page
}
// The backend answers with a JSON string that itself holds JSON.
const draftList = async (page) => {
  let v = JSON.parse(await page.evaluate(async () => (await fetch('/api/draft_list')).text()))
  if (typeof v === 'string') v = JSON.parse(v)
  return v
}
const text = async (page, sel) => (await page.locator(sel).innerText()).replace(/\r\n?/g, '\n').trim()
let page = await openApp()
try {
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+Home')
  await page.keyboard.type('X')
  r.eq(await waitFile(path.join(docDir, 'd0001', 'c00001.body'), (b) => b.equals(REV1), 4000), true, 'rev1: checkpoint confirmed')
  // The save of revision 1 is held inside the backend transaction.
  await page.keyboard.press('Control+s')
  await page.keyboard.type('Y')
  r.eq(await waitFile(path.join(docDir, 'd0001', 'c00002.body'), (b) => b.equals(REV2), 4000), true, 'rev2: later checkpoint confirmed while the save waits')
  r.eq(await waitFile(file, (b) => b.equals(REV1), 9000), true, 'settle: disk carries revision 1 only')
  r.eq(body(), REV1, 'settle: exact revision-1 bytes')
  // The page settles the saved revision once its write is confirmed.
  r.eq(await waitFile(path.join(docDir, 'd0001', 's00001.meta'), () => true, 5000), true, 'settle: the saved revision is settled')
  r.eq(fs.existsSync(path.join(docDir, 'd0001', 'c00001.body')), false, 'settle: the saved checkpoint is removed')
  r.eq(fs.readFileSync(path.join(docDir, 'd0001', 'c00002.body')), REV2, 'settle: the newer confirmed checkpoint survives')
  const tomb = fs.readFileSync(path.join(docDir, 'd0001', 's00001.meta'), 'utf8')
  r.check(tomb.includes('settle_erev=1') && tomb.includes('seq=1'), 'settle: tombstone bounded by the saved revision', tomb)
  r.eq(await text(page, '.cm-content'), REV2.toString('utf8').trim(), 'settle: the buffer keeps revision 2 (still unsaved)')
  const list1 = await draftList(page)
  r.eq(JSON.stringify(list1.pending.map((p) => [p.doc, p.seq, p.erev])), JSON.stringify([['d0001', 2, 2]]), 'settle: the restart listing offers revision 2')

  // Crash: backend and page server die without cleanup.
  await page.close()
  await session.crash()
  session = await ensureVue('v02-restart', [], { ws })
  page = await openApp()
  r.eq(body(), REV1, 'restart: the source still carries revision 1')
  r.check((await text(page, 'body')).includes('待恢复草稿'), 'restart: recoverable drafts are announced')
  await page.getByText('视图', { exact: true }).first().click()
  await page.getByRole('menuitem', { name: /待恢复草稿/ }).first().click({ timeout: 3000 })
  const dialog = page.getByRole('dialog')
  await dialog.waitFor({ state: 'visible', timeout: 5000 })
  let shown = ''
  for (let till = Date.now() + 5000; Date.now() < till; ) {
    shown = await dialog.innerText()
    if (shown.includes('XYheld-save')) break
    await page.waitForTimeout(30)
  }
  r.check(shown.includes('XYheld-save'), 'restart: the panel offers the revision-2 draft', shown.slice(0, 200))
  r.check(shown.includes(rel), 'restart: the panel names the source')
  await dialog.getByRole('button', { name: '恢复副本' }).first().click()
  for (let till = Date.now() + 6000; Date.now() < till; ) {
    if ((await text(page, '.cm-content')).includes('XYheld-save')) break
    await page.waitForTimeout(30)
  }
  r.eq(await text(page, '.cm-content'), REV2.toString('utf8').trim(), 'recover: the copy carries revision 2')
  r.eq(body(), REV1, 'recover: recovering writes nothing to the source')
} finally {
  await browser.close().catch(() => {})
  await session.stop()
}
const wallMs = Math.round(t0() - start) - prepMs
r.finish({ prepMs, wallMs })
