// PLAN-043 · V-03 / AC-03 (Vue desktop) — real keys in a real Chromium page.
//
//   node tests/default-editor/043/v03-vue.test.mjs
//
// Edit A, Ctrl+E into its read-only preview, try to type and to Save from
// the preview, Ctrl+E back, switch to B, come back to A. Evidence: the host's
// draft records and the document files. (The delayed render and the injected
// failure are covered by v03-store — they cannot be timed from a keyboard.)
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { recorder, t0, HERE } from './lib/recorder.mjs'
import { ensureVue, draftRecords } from './lib/vue-session.mjs'
import { openDoc, caretTo, mark, waitRecord } from './lib/vue-case.mjs'

const CASE = '043-v03-vue'
const r = recorder(CASE)
const start = t0()
const A0 = Buffer.from('\uFEFF---\r\ntitle: A\r\n---\r\n# A 标题\r\n正文\r\n')
const B0 = Buffer.from('# B 标题\n正文\n')
const files = [
  { name: 'a.ad', bytes: A0 },
  { name: 'b.ad', bytes: B0 },
]
const [A, B] = files.map((f) => `wiki/${f.name}`)
const session = await ensureVue(CASE, files)
const prepMs = session.prepMs
const kinds = (rel) => draftRecords(session.ws, rel).map((d) => `${d.seq}${d.kind[0]}`).join()

const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  await page.goto(session.url)
  const tree = page.locator('.jade-left-sidebar').first()
  await tree.getByText('wiki', { exact: true }).first().click({ timeout: 15000 })
  const editor = page.locator('.cm-content')
  // A edited.
  r.eq(await openDoc(page, tree, 'a'), true, 'A: opened')
  await caretTo(page, 0, 0)
  let seen = mark(draftRecords(session.ws, A))
  await page.keyboard.type('X')
  const ck = await waitRecord(draftRecords, session.ws, A, seen, 'checkpoint')
  r.check(ck !== undefined, 'A: the edit is checkpointed')
  // In the DOM editor the document start is after the BOM (one character wide).
  r.eq(ck?.body, Buffer.concat([A0.subarray(0, 3), Buffer.from('X'), A0.subarray(3)]), 'A: X typed at the start of the text')
  const afterEdit = kinds(A)
  // Preview: read-only snapshot; typing and Save do not reach the host.
  await page.keyboard.press('Control+e')
  await page.getByRole('button', { name: '返回源码' }).waitFor({ timeout: 5000 })
  r.eq(await editor.isVisible(), false, 'A: the source control is hidden in the preview')
  r.eq(await page.locator('h1', { hasText: 'A 标题' }).first().isVisible(), true, 'A: the preview shows the rendered snapshot')
  await page.keyboard.type('Q')
  await page.keyboard.press('Control+s')
  await page.waitForTimeout(500)
  r.eq(kinds(A), afterEdit, 'A: typing and Save in the preview leave the host records unchanged')
  r.eq(fs.readFileSync(path.join(session.ws, A)), A0, 'A: the file is untouched by the Save attempt')
  await page.screenshot({ path: path.join(HERE, '.results', 'shots', `${CASE}-preview.png`) })
  // Back to source with the same key; the edit and the history are there.
  await page.keyboard.press('Control+e')
  await editor.waitFor({ timeout: 5000 })
  r.eq(kinds(A), afterEdit, 'A: the round trip wrote no draft record')
  seen = mark(draftRecords(session.ws, A))
  await editor.click()
  await page.keyboard.press('Control+z')
  r.check((await waitRecord(draftRecords, session.ws, A, seen, 'discarded')) !== undefined, 'A: undo still works after the preview round trip')
  // B carries B's bytes only.
  r.eq(await openDoc(page, tree, 'b'), true, 'B: opened')
  r.eq(draftRecords(session.ws, B).length, 0, 'B: no draft record when opened')
  await caretTo(page, 0, 0)
  seen = mark(draftRecords(session.ws, B))
  await page.keyboard.type('Z')
  const bk = await waitRecord(draftRecords, session.ws, B, seen, 'checkpoint')
  r.eq(bk?.body, Buffer.concat([Buffer.from('Z'), B0]), 'B: the buffer holds B\'s bytes exactly — nothing of A')
  seen = mark(draftRecords(session.ws, B))
  await page.keyboard.press('Control+z')
  await waitRecord(draftRecords, session.ws, B, seen, 'discarded')
  r.eq(fs.readFileSync(path.join(session.ws, B)), B0, 'B: the file is untouched')
  r.eq(fs.readFileSync(path.join(session.ws, A)), A0, 'A: the file is untouched')
} finally {
  await browser.close()
  await session.stop()
}
const wallMs = Math.round(t0() - start) - prepMs
r.finish({ wallMs, prepMs })
