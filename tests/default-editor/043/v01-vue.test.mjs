// PLAN-043 · V-01 / AC-01 (Vue desktop) — real keys in a real Chromium page.
//
//   node tests/default-editor/043/v01-vue.test.mjs <batch 0..N-1>
//
// Real path: the generated Vue app (CodeEditor shell over CodeMirror) in
// headless Chromium against the generated Rust backend; input is Playwright's
// keyboard (DOM key events). Every 042 sample is opened from the file tree, X
// is typed before the first heading (an empty document: directly), then undone.
// Evidence is what the host wrote — draft checkpoints (whole buffer + saved
// source) — plus the editor DOM. No store message is dispatched by hand.
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { recorder, t0, HERE } from './lib/recorder.mjs'
import { insertXFixtures, withX, lineCol, FIXTURE_FILE, v01VueBatches } from './lib/expect.mjs'
import { ensureVue, draftRecords } from './lib/vue-session.mjs'
import { firstDiff } from './lib/av-case.mjs'

const batches = v01VueBatches()
const batch = Number(process.argv[2])
if (!Number.isInteger(batch) || batch < 0 || batch >= batches.length) {
  console.error(`usage: v01-vue.test.mjs <batch 0..${batches.length - 1}>`)
  process.exit(2)
}
const CASE = `043-v01-vue-${batch + 1}`
const r = recorder(CASE)
const start = t0()
const all = insertXFixtures()
const pages = all.filter((f) => batches[batch].includes(f.id))
const files = pages.map((f) => ({ name: `${String(all.indexOf(f)).padStart(2, '0')}.ad`, bytes: f.bytes }))
const session = await ensureVue(CASE, files)
const prepMs = session.prepMs

const browser = await chromium.launch()
let measures = []
try {
  const page = await browser.newPage()
  await page.goto(session.url)
  // The tree lists the workspace folder collapsed; open it, then each sample.
  const tree = page.locator('.jade-left-sidebar').first()
  await tree.getByText('wiki', { exact: true }).first().click({ timeout: 15000 })
  const editor = page.locator('.cm-content')
  for (let i = 0; i < pages.length; i++) {
    const p = pages[i]
    const rel = `wiki/${files[i].name}`
    const label = p.name
    const lc = lineCol(p.bytes, p.start)
    const original = fs.readFileSync(FIXTURE_FILE(p))
    r.eq(original, p.bytes, `${label}: fixture file is the pinned input`)
    // Scoped to the file tree (a bare "20" also matches an editor line number).
    // The tree shows a sample's front-matter title, else its stem.
    const stem = files[i].name.replace(/\.ad$/, '')
    const rowLoc = tree.getByText(treeLabel(p, i), { exact: true }).first()
    if (!(await rowLoc.isVisible())) {
      r.eq(await tree.getByText(stem, { exact: true }).first().isVisible(), true, `${label}: the tree lists the sample (as "${treeLabel(p, i)}" or "${stem}")`)
      await tree.getByText(stem, { exact: true }).first().click()
    } else {
      await rowLoc.click()
    }
    // Opening is asynchronous: wait until the document's tab is up, so the
    // keys go to this document and not to the one shown before it.
    const tabUp = (labels) =>
      page.evaluate(
        (labels) => [...document.querySelectorAll('*')].some((e) => e.children.length === 0 && labels.includes(e.textContent) && !e.closest('.jade-left-sidebar') && !e.closest('.cm-editor')),
        labels,
      )
    const labels = [stem, treeLabel(p, i)]
    for (const till = Date.now() + 8000; Date.now() < till && !(await tabUp(labels)); ) await page.waitForTimeout(20)
    r.eq(await tabUp(labels), true, `${label}: the document's tab is open`)
    await editor.click()
    const seen = new Set(draftRecords(session.ws, rel).map((d) => `${d.seq}:${d.kind}:${d.mtime}`))
    const fresh = () => draftRecords(session.ws, rel).filter((d) => !seen.has(`${d.seq}:${d.kind}:${d.mtime}`))
    await page.keyboard.press('Control+Home')
    for (let k = 0; k < lc.line; k++) await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Home')
    // In the DOM the BOM is one character wide, so Home→Right steps over it
    // (the native control treats the BOM as zero-width and needs the extra step).
    const bomSteps = lc.line === 0 && p.bytes[0] === 0xef ? 1 : 0
    for (let k = 0; k < lc.col - bomSteps; k++) await page.keyboard.press('ArrowRight')
    await page.keyboard.type('X')
    let typedRec
    for (const till = Date.now() + 5000; Date.now() < till && !typedRec; ) {
      typedRec = fresh().find((d) => d.kind === 'checkpoint')
      if (!typedRec) await page.waitForTimeout(10)
    }
    r.check(typedRec !== undefined, `${label}: the typed key reached the host (a checkpoint was written)`)
    if (!typedRec) continue
    r.eq(typedRec.orig, original, `${label}: the host keeps the saved source as loaded`)
    r.eq(typedRec.body, withX(p), `${label}: buffer = source with X before the first heading`)
    r.eq(typedRec.body.length, original.length + 1, `${label}: the buffer grew by exactly one byte`)
    // The control itself shows the edited source (BOM included, line by line).
    // One `.cm-line` per source line, joined with LF: innerText of the whole
    // editor pads empty lines with block spacing.
    // The control draws the BOM as a dot and a lone CR as a row break (the
    // bytes stay exact in the checkpoint), pads blank rows with block spacing
    // and only renders the rows near the viewport; so the DOM check compares
    // the non-empty rows it does show with the head of the source.
    const row = (t) => t.replace(/[\uFEFF\u2022\u200b]/g, '')
    const shown = (await page.locator('.cm-line').allInnerTexts()).map(row).filter((t) => t.trim() !== '')
    const wanted = withX(p).toString('utf8').split(/\r\n|\r|\n/).map(row).filter((t) => t.trim() !== '')
    r.check(shown.length > 0 && shown.length <= wanted.length, `${label}: the editor DOM shows rows of the edited source`, JSON.stringify(shown).slice(0, 200))
    r.eq(shown.join('\n'), wanted.slice(0, shown.length).join('\n'), `${label}: the editor DOM rows match the edited source`)
    await page.keyboard.press('Control+z')
    let settled
    for (const till = Date.now() + 5000; Date.now() < till && !settled; ) {
      settled = fresh().find((d) => d.kind === 'discarded')
      if (!settled) await page.waitForTimeout(10)
    }
    r.check(settled !== undefined, `${label}: undo — the host discarded the draft (clean again)`, JSON.stringify({ records: draftRecords(session.ws, rel).map((d) => d.kind), dom: (await page.locator('.cm-content').allInnerTexts()).join('|').slice(0, 120) }))
    r.eq(draftRecords(session.ws, rel).filter((d) => d.kind === 'checkpoint').length, 0, `${label}: no live checkpoint remains after undo`)
    r.eq(fs.readFileSync(path.join(session.ws, rel)), original, `${label}: the document file is untouched`)
    measures.push({ sample: p.name, kind: p.kind, typedAt: firstDiff(typedRec.body, typedRec.orig), expectedAt: p.start, line: lc.line, col: lc.col })
  }
  await page.screenshot({ path: path.join(HERE, '.results', 'shots', `${CASE}.png`) })
  r.eq(measures.filter((m) => m.typedAt !== m.expectedAt).length, 0, 'every X landed at the first heading (diff position)')
  r.eq(measures.length, pages.length, 'every sample in the batch was exercised')
} finally {
  await browser.close()
  await session.stop()
}
const wallMs = Math.round(t0() - start) - prepMs
r.finish({
  batch,
  samples: measures,
  prepMs,
  wallMs,
  limits: 'samples are opened under .ad names on an isolated copy (the file tree opens .ad only)',
})

/** What the file tree shows for a sample: its front-matter title, else the stem. */
function treeLabel(p, i) {
  const m = p.bytes.toString('utf8').replace(/^\uFEFF/, '').match(/^title: (.*)$/m)
  return m ? m[1].trim() : files[i].name.replace(/\.ad$/, '')
}

/** The DOM renders one line per row; trailing empty lines are not rows. */
function shornSafe(text) {
  // The DOM draws the BOM as a visible dot and drops nothing else; blank
  // lines at the end of a document are not rows.
  return text.replace(/\r\n/g, '\n').replace(/[\uFEFF\u2022\u200b]/g, '').replace(/\s+$/, '')
}
