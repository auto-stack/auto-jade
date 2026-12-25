// PLAN-043 · V-02 / AC-02 (Vue desktop) — real keys in a real Chromium page.
//
//   node tests/default-editor/043/v02-vue.test.mjs
//
// A new line in a CRLF file keeps CRLF, an empty document uses LF, and a file
// that is not UTF-8 is read-only: keys and Ctrl+S leave no trace. Evidence is
// what the host wrote (draft records) and the document files.
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { recorder, t0, HERE } from './lib/recorder.mjs'
import { insertXFixtures, withNewLineAfter, FIXTURE_FILE } from './lib/expect.mjs'
import { ensureVue, draftRecords } from './lib/vue-session.mjs'
import { openDoc, caretTo, mark, waitRecord } from './lib/vue-case.mjs'
import { firstDiff } from './lib/av-case.mjs'

const CASE = '043-v02-vue'
const r = recorder(CASE)
const start = t0()
const crlfBytes = fs.readFileSync(FIXTURE_FILE(insertXFixtures().find((f) => f.name === '03-bom-yaml-crlf-two-links.ad')))
const bad = Buffer.from([0xff, 0xfe, 0x23, 0x00, 0x20, 0x00, 0x74, 0x00]) // UTF-16LE "# t"
const files = [
  { name: '00.ad', bytes: crlfBytes },
  { name: '01.ad', bytes: Buffer.alloc(0) },
  { name: '02.ad', bytes: bad },
]
const [P0, P1, P2] = files.map((f) => `wiki/${f.name}`)
const session = await ensureVue(CASE, files)
const prepMs = session.prepMs
const LINE = 2 // ends with CRLF
const col = crlfBytes.toString('utf8').split('\r\n')[LINE].length
const afterEnter = withNewLineAfter(crlfBytes, LINE, '\r\n')

const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  await page.goto(session.url)
  const tree = page.locator('.jade-left-sidebar').first()
  await tree.getByText('wiki', { exact: true }).first().click({ timeout: 15000 })
  const editor = page.locator('.cm-content')
  // 1. CRLF file.
  r.eq(await openDoc(page, tree, '00'), true, 'CRLF: opened')
  await caretTo(page, LINE, col)
  await page.keyboard.press('End')
  let seen = mark(draftRecords(session.ws, P0))
  await page.keyboard.press('Enter')
  const typed = await waitRecord(draftRecords, session.ws, P0, seen, 'checkpoint')
  r.check(typed !== undefined, 'CRLF: Enter is checkpointed')
  r.eq(typed?.orig, crlfBytes, 'CRLF: saved source as loaded')
  r.eq(typed?.body, afterEnter, 'CRLF: the new line break is CRLF')
  r.eq(typed?.body.length ?? 0, crlfBytes.length + 2, 'CRLF: the buffer grew by exactly two bytes')
  const i0 = typed ? firstDiff(typed.body, typed.orig) : -1
  r.check(i0 >= 0, 'CRLF: the buffer differs from the saved source')
  r.eq(typed?.body.subarray(i0, i0 + 2).toString('latin1'), '\r\n', 'CRLF: the inserted bytes are CR LF')
  r.eq(typed && Buffer.concat([typed.body.subarray(0, i0), typed.body.subarray(i0 + 2)]), crlfBytes, 'CRLF: existing lines are unchanged')
  seen = mark(draftRecords(session.ws, P0))
  await page.keyboard.press('Control+z')
  r.check((await waitRecord(draftRecords, session.ws, P0, seen, 'discarded')) !== undefined, 'CRLF: undone — the host discarded the draft')
  r.eq(fs.readFileSync(path.join(session.ws, P0)), crlfBytes, 'CRLF: the file is untouched')
  // 2. Empty document.
  r.eq(await openDoc(page, tree, '01'), true, 'empty: opened')
  await caretTo(page, 0, 0)
  seen = mark(draftRecords(session.ws, P1))
  await page.keyboard.type('a')
  await page.keyboard.press('Enter')
  await page.keyboard.type('b')
  const ab = await waitRecord(draftRecords, session.ws, P1, seen, 'checkpoint')
  r.eq(ab?.body, Buffer.from('a\nb'), 'empty: "a", Enter, "b" — the new line has no sample → LF')
  // Undo back to the empty saved source. CodeMirror may group quick typing
  // into one history entry, so undo until the host discards the draft.
  let undos = 0
  let discarded
  while (!discarded && undos < 4) {
    seen = mark(draftRecords(session.ws, P1))
    await page.keyboard.press('Control+z')
    discarded = await waitRecord(draftRecords, session.ws, P1, seen, 'discarded', 2500)
    undos += 1
  }
  r.check(undos <= 3, `empty: back to the saved source in ${undos} undo(s)`, String(undos))
  r.check(discarded !== undefined, 'empty: undone — the host discarded the draft')
  r.eq(draftRecords(session.ws, P1).filter((d) => d.kind === 'checkpoint').length, 0, 'empty: no live checkpoint after three undos')
  r.eq(fs.readFileSync(path.join(session.ws, P1)), Buffer.alloc(0), 'empty: the file is untouched')
  // 3. Not UTF-8.
  r.eq(await openDoc(page, tree, '02'), true, 'not UTF-8: opened')
  const banner = page.getByText(/不是 UTF-8/)
  r.eq(await banner.first().isVisible(), true, 'not UTF-8: the reason is shown')
  r.eq(await editor.getAttribute('contenteditable'), 'false', 'not UTF-8: the control is not editable')
  seen = mark(draftRecords(session.ws, P2))
  await editor.click({ force: true })
  await page.keyboard.type('XYZ')
  await page.keyboard.press('Control+s')
  await page.waitForTimeout(500)
  r.eq(draftRecords(session.ws, P2).filter((d) => !seen.has(`${d.seq}:${d.kind}:${Math.round(d.mtime * 1000)}`)).length, 0, 'not UTF-8: keys and Ctrl+S leave no draft record')
  r.eq(fs.readFileSync(path.join(session.ws, P2)), bad, 'not UTF-8: the file is untouched')
  await page.screenshot({ path: path.join(HERE, '.results', 'shots', `${CASE}-not-utf8.png`) })
} finally {
  await browser.close()
  await session.stop()
}
const wallMs = Math.round(t0() - start) - prepMs
r.finish({ wallMs, prepMs })
