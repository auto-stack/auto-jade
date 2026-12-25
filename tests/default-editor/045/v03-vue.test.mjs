// PLAN-045 · V-03 / AC-03 (Vue desktop) — the generated Vue application with
// the compiled Rust backend. A file outside the workspace is edited and its
// draft is protected under the user data directory, never next to the file;
// both processes are killed without cleanup; the restarted application lists
// the draft with its absolute source and recovers it as a separate copy that
// is saved to a new path while the source stays unchanged.
//
//   node tests/default-editor/045/v03-vue.test.mjs
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { chromium } from '@playwright/test'
import { recorder, t0, HERE } from './lib/recorder.mjs'
import { ensureVue, waitFile } from './lib/session.mjs'

const r = recorder('045-v03-vue')
const start = t0()
const RUNTIME = path.join(HERE, '.runtime')
const ws = path.join(RUNTIME, 'vue-ws-v03')
const ext = path.join(RUNTIME, 'vue-ext-v03')
const data = path.join(RUNTIME, 'vue-data-v03')
for (const d of [ws, ext, data]) fs.rmSync(d, { recursive: true, force: true })
fs.mkdirSync(path.join(ext, 'x'), { recursive: true })
fs.mkdirSync(path.join(ext, 'y'), { recursive: true })
const X = path.join(ext, 'x', 'a.ad')
const Y = path.join(ext, 'y', 'a.ad')
const ORIGINAL = Buffer.from('ONE\n')
const EDITED = Buffer.from('XONE\n')
fs.writeFileSync(X, ORIGINAL)
fs.writeFileSync(Y, Buffer.from('TWO\n'))
const recovered = path.join(ext, 'recovered.ad')
const tree = (dir) => spawnSync('find', [dir, '-type', 'f'], { encoding: 'utf8' }).stdout.trim().split('\n').sort()
const outsideBefore = tree(ext)
const xroot = path.join(data, 'drafts', 'x1')
process.env.AUTO_OPEN_PATH = X
process.env.AUTO_JADE_DATA_DIR = data
process.env.AUTO_SAVE_PATH = recovered
delete process.env.AUTO_JADE_SAVE_PAUSE_BEFORE_SWAP_MS
let session = await ensureVue('v03', [{ name: 'in.ad', bytes: Buffer.from('inside\n') }], { ws })
const prepMs = session.prepMs
const browser = await chromium.launch()
const text = async (page, sel) => (await page.locator(sel).innerText()).replace(/\r\n?/g, '\n').trim()
const openApp = async () => {
  const page = await browser.newPage()
  await page.goto(session.url)
  await page.locator('.jade-left-sidebar').first().waitFor({ state: 'visible', timeout: 15000 })
  return page
}
const waitText = async (page, sel, needle, ms) => {
  for (let till = Date.now() + ms; Date.now() < till; ) {
    const t = await text(page, sel).catch(() => '')
    if (t.includes(needle)) return t
    await page.waitForTimeout(30)
  }
  return text(page, sel).catch(() => '')
}
let page = await openApp()
try {
  // Open the outside file through the application's Open action.
  await page.keyboard.press('Control+o')
  await page.locator('.cm-content').waitFor({ state: 'visible', timeout: 6000 })
  r.eq(await text(page, '.cm-content'), ORIGINAL.toString('utf8').trim(), 'external: the outside file opened in the editor')
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+Home')
  await page.keyboard.type('X')
  const ck = path.join(xroot, 'x0001', 'c00001.body')
  r.eq(await waitFile(ck, (b) => b.equals(EDITED), 5000), true, 'protect: the edit reached a checkpoint under the data directory')
  const meta = fs.readFileSync(ck.replace(/\.body$/, '.meta'), 'utf8')
  r.check(meta.includes('src_kind=external'), 'protect: source kind recorded', meta)
  r.check(meta.includes(`path=${X}`), 'protect: absolute source recorded', meta)
  r.eq(fs.readFileSync(X), ORIGINAL, 'protect: the source was not written')
  r.eq(fs.existsSync(path.join(ws, '.auto-jade', 'drafts')), false, 'protect: nothing stored in the workspace for an outside file')
  r.eq(tree(ext).join('|'), outsideBefore.join('|'), 'protect: nothing created next to the file')

  // Crash, restart, recover.
  await page.close()
  await session.crash()
  session = await ensureVue('v03-restart', [], { ws })
  page = await openApp()
  r.check((await waitText(page, 'body', '待恢复草稿', 6000)).includes('待恢复草稿'), 'restart: recoverable drafts are announced')
  await page.getByText('视图', { exact: true }).first().click()
  await page.getByRole('menuitem', { name: /待恢复草稿/ }).first().click({ timeout: 3000 })
  const dialog = page.getByRole('dialog')
  await dialog.waitFor({ state: 'visible', timeout: 5000 })
  const shown = await waitText(page, '[role="dialog"]', 'XONE', 5000)
  r.check(shown.includes('XONE'), 'restart: the panel offers the protected edit', shown.slice(0, 200))
  r.check(shown.includes(X), 'restart: the panel names the absolute source', shown.slice(0, 300))
  await dialog.getByRole('button', { name: '恢复副本' }).first().click()
  r.eq(await waitText(page, '.cm-content', 'XONE', 6000), EDITED.toString('utf8').trim(), 'recover: the copy carries the protected edit')
  r.eq(fs.readFileSync(X), ORIGINAL, 'recover: recovering writes nothing to the source')
  await dialog.getByRole('button', { name: '关闭' }).first().click()
  await dialog.waitFor({ state: 'hidden', timeout: 3000 })
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+s')
  r.eq(await waitFile(recovered, (b) => b.equals(EDITED), 6000), true, 'recover: the copy is saved to a new path')
  r.eq(fs.readFileSync(recovered), EDITED, 'recover: recovered file carries the draft, not the source')
  r.eq(fs.readFileSync(X), ORIGINAL, 'recover: the source stays unchanged')
  r.eq(fs.readFileSync(Y), Buffer.from('TWO\n'), 'recover: the same-named neighbour is untouched')
  r.eq(tree(ext).join('|'), [...outsideBefore, recovered].sort().join('|'), 'recover: only the recovered copy was added')
} finally {
  await browser.close().catch(() => {})
  await session.stop()
}
const wallMs = Math.round(t0() - start) - prepMs
r.finish({ prepMs, wallMs })
