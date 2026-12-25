// tests/default-editor/043/lib/vue-case.mjs — Chromium-page steps shared by the
// Vue desktop cases: open a document from the tree, place the caret with real
// keys, and wait for the host's draft records.
export async function openDoc(page, tree, stem, labels = [stem]) {
  const row = tree.getByText(labels[labels.length - 1], { exact: true }).first()
  if (await row.isVisible()) await row.click()
  else await tree.getByText(stem, { exact: true }).first().click()
  const tabUp = () =>
    page.evaluate(
      (labels) => [...document.querySelectorAll('*')].some((e) => e.children.length === 0 && labels.includes(e.textContent) && !e.closest('.jade-left-sidebar') && !e.closest('.cm-editor')),
      labels,
    )
  for (const till = Date.now() + 8000; Date.now() < till && !(await tabUp()); ) await page.waitForTimeout(20)
  return tabUp()
}

/** Click into the control and move the caret by keys only. */
export async function caretTo(page, line, col) {
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+Home')
  for (let k = 0; k < line; k++) await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Home')
  for (let k = 0; k < col; k++) await page.keyboard.press('ArrowRight')
}

/** A marker of the records present now; `waitRecord` reports what is new. */
export function mark(records) {
  return new Set(records.map((d) => `${d.seq}:${d.kind}:${Math.round(d.mtime * 1000)}`))
}

export async function waitRecord(draftRecords, ws, rel, seen, kind, ms = 5000) {
  let found
  for (const till = Date.now() + ms; Date.now() < till && !found; ) {
    found = draftRecords(ws, rel).filter((d) => !seen.has(`${d.seq}:${d.kind}:${Math.round(d.mtime * 1000)}`) && d.kind === kind)[0]
    if (!found) await new Promise((r) => setTimeout(r, 10))
  }
  return found
}
