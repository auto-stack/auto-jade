// PLAN-049 · V-02/AC-02 (Vue, headless Chromium)
// Verifies revision-bound single replace & atomic single-undo Replace All:
// - Ctrl+H opens Find & Replace bar
// - empty query & zero-match disable buttons and cause zero edits
// - single replace replaces ONLY active match (verified against source slice)
// - selection-scope replace restricts strictly to selected range
// - Replace All with replacement containing query ("foo" -> "foobar") + overlapping "aaaa"
//   applies non-overlapping once, and ONE Ctrl+Z reverts the entire Replace All
// - stale-after-manual-edit revision refuses replace with zero edits and refreshes matches
// - readonly preview & readonly (undecodable) file refuse replace with zero edits
import { chromium } from '@playwright/test'
import { recorder, t0 } from './lib/recorder.mjs'
import { ensureVue, readActiveBody } from './lib/session.mjs'

const r = recorder('049-v02-vue-replace')
const B = (s) => Buffer.from(s, 'utf8')

const DOC = [
  '第一行 foo 原文🚀',
  '第二行 foo 中间 foo',
  '第三行 aaaa 结束 foo',
  '',
].join('\n')

const session = await ensureVue('v02-replace', [
  { rel: 'Replace.ad', bytes: B(DOC) },
  { rel: 'BadUtf8.ad', bytes: Buffer.from([0xff, 0xfe, 0x00, 0x80]) },
])
const browser = await chromium.launch({ headless: true })

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } })
  await page.goto(session.url)
  const tree = page.locator('.jade-left-sidebar').first()
  await tree.getByText('Replace.ad', { exact: true }).waitFor({ state: 'visible', timeout: 15000 })
  await tree.getByText('Replace.ad', { exact: true }).click()
  await page.locator('.cm-content').waitFor({ state: 'visible', timeout: 8000 })
  await page.waitForTimeout(150)

  const body = t0()

  // ---- 1. Ctrl+H opens Find & Replace; empty query disables Replace & Replace All ----
  await page.keyboard.press('Control+h')
  const findBar = page.locator('.doc-find-bar')
  await findBar.waitFor({ state: 'visible', timeout: 3000 })
  const findInput = findBar.locator('input[placeholder="查找…"]')
  const replInput = findBar.locator('input[placeholder="替换为…"]')
  const btnOne = findBar.getByRole('button', { name: '替换', exact: true })
  const btnAll = findBar.getByRole('button', { name: '全部替换', exact: true })
  await replInput.waitFor({ state: 'visible', timeout: 2000 })

  r.eq(await btnOne.isDisabled(), true, 'empty query: Replace button disabled')
  r.eq(await btnAll.isDisabled(), true, 'empty query: Replace All button disabled')
  // Direct store invocation with empty query must still perform zero edits
  await page.evaluate(() => {
    window.__autoJadeStore?.DocReplaceOne?.()
    window.__autoJadeStore?.DocReplaceAll?.()
  })
  await page.waitForTimeout(80)
  r.eq(await readActiveBody(page), DOC, 'empty query: zero edits')

  // ---- 2. Zero-match query disables Replace & Replace All (zero edits) ----
  await findInput.fill('不存在的词')
  await replInput.fill('X')
  await page.waitForTimeout(80)
  r.eq(await btnOne.isDisabled(), true, 'zero match: Replace disabled')
  r.eq(await btnAll.isDisabled(), true, 'zero match: Replace All disabled')
  await page.evaluate(() => window.__autoJadeStore?.DocReplaceAll?.())
  await page.waitForTimeout(80)
  r.eq(await readActiveBody(page), DOC, 'zero match: zero edits')

  // ---- 3. Single replace replaces ONLY active match ----
  await findInput.fill('foo')
  await replInput.fill('FOO1')
  await page.waitForTimeout(100)
  r.eq(await btnOne.isDisabled(), false, 'active match: Replace enabled')
  await btnOne.click()
  await page.waitForTimeout(120)
  const afterSingle = await readActiveBody(page)
  const expectedAfterSingle = DOC.replace('foo', 'FOO1')
  r.eq(afterSingle, expectedAfterSingle, 'single replace modified ONLY first active match')

  // Undo back to clean DOC
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(120)
  r.eq(await readActiveBody(page), DOC, 'Ctrl+Z reverts single replace cleanly')

  // ---- 4. Selection-scope replace restricts strictly to selected middle line ----
  const line2Start = DOC.indexOf('\n') + 1
  const line2End = DOC.indexOf('\n', line2Start)
  await page.evaluate(([a, b]) => {
    const key = window.__autoJadeStore?.active_key?.value ?? window.__autoJadeStore?.active_key
    window.__autoEditorBridge?.setSelection(key, a, b, false)
  }, [line2Start, line2End])
  await findBar.getByRole('button', { name: '选区', exact: true }).click()
  await page.waitForTimeout(100)
  const counter = findBar.locator('.doc-find-counter')
  r.eq((await counter.textContent()).trim(), '1 / 2', 'selection scope finds only the 2 "foo" matches on line 2')
  await replInput.fill('SCOPED')
  await btnAll.click()
  await page.waitForTimeout(120)
  const expectedScoped = [
    '第一行 foo 原文🚀',
    '第二行 SCOPED 中间 SCOPED',
    '第三行 aaaa 结束 foo',
    '',
  ].join('\n')
  r.eq(await readActiveBody(page), expectedScoped, 'selection-scope Replace All touched ONLY selected range')

  // Single Ctrl+Z reverts selection-scope Replace All
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(120)
  r.eq(await readActiveBody(page), DOC, 'single Ctrl+Z reverts selection-scope Replace All')

  // Turn off selection scope
  await findBar.getByRole('button', { name: '选区', exact: true }).click()
  await page.waitForTimeout(80)

  // ---- 5. Replace All with replacement containing query ("foo" -> "foobar") + ONE Ctrl+Z undo ----
  await findInput.fill('foo')
  await replInput.fill('foobar')
  await page.waitForTimeout(100)
  r.eq((await counter.textContent()).trim(), '1 / 4', 'full-doc finds all 4 "foo" matches')
  await btnAll.click()
  await page.waitForTimeout(140)
  const expectedFoobar = [
    '第一行 foobar 原文🚀',
    '第二行 foobar 中间 foobar',
    '第三行 aaaa 结束 foobar',
    '',
  ].join('\n')
  r.eq(await readActiveBody(page), expectedFoobar, 'Replace All "foo"->"foobar" replaces each occurrence once without loop')

  // ONE single Ctrl+Z reverts ALL 4 replacements at once!
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(140)
  r.eq(await readActiveBody(page), DOC, 'ONE single Ctrl+Z reverts entire Replace All (4 matches)')

  // Non-overlapping overlapping-pattern sample: "aa" -> "ba" on "aaaa" -> "baba"
  await findInput.fill('aa')
  await replInput.fill('ba')
  await page.waitForTimeout(100)
  r.eq((await counter.textContent()).trim(), '1 / 2', 'non-overlapping "aa" in "aaaa" -> 2 matches')
  await btnAll.click()
  await page.waitForTimeout(120)
  r.check((await readActiveBody(page)).includes('第三行 baba 结束 foo'), 'non-overlapping "aa"->"ba" produces "baba" without double replace')
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(120)
  r.eq(await readActiveBody(page), DOC, 'Ctrl+Z reverts non-overlapping Replace All')

  // ---- 6. Stale-after-edit guard: match -> manual edit -> stale replace does ZERO edits ----
  await findInput.fill('foo')
  await replInput.fill('STALE_SHOULD_NOT_APPLY')
  await page.waitForTimeout(80)
  // User manually edits document without re-running search -> active_rev advances past doc_find_rev!
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+Home')
  await page.keyboard.type('X')
  await page.waitForTimeout(100)
  const bodyBeforeStale = await readActiveBody(page)
  const refusedBefore = await page.evaluate(() => window.__autoJadeStore?.doc_replace_refused?.value ?? window.__autoJadeStore?.doc_replace_refused ?? 0)
  await btnOne.click()
  await page.waitForTimeout(100)
  const bodyAfterStale = await readActiveBody(page)
  const refusedAfter = await page.evaluate(() => window.__autoJadeStore?.doc_replace_refused?.value ?? window.__autoJadeStore?.doc_replace_refused ?? 0)
  r.eq(bodyAfterStale, bodyBeforeStale, 'stale-revision replace after manual edit performs ZERO edits')
  r.check(refusedAfter > refusedBefore, 'stale-revision refusal recorded')

  // ---- 7. Preview mode & Readonly file: ZERO edits ----
  await page.keyboard.press('Control+e')
  await page.waitForTimeout(100)
  await page.evaluate(() => {
    window.__autoJadeStore?.DocReplaceOne?.()
    window.__autoJadeStore?.DocReplaceAll?.()
  })
  await page.waitForTimeout(80)
  r.eq(await readActiveBody(page), bodyBeforeStale, 'preview mode refuses replace with ZERO edits')
  await page.keyboard.press('Control+e')
  await page.waitForTimeout(80)

  // Open undecodable (readonly) file -> replace refused with ZERO edits
  await tree.getByText('BadUtf8.ad', { exact: true }).click()
  await page.waitForTimeout(150)
  await page.keyboard.press('Control+h')
  await page.waitForTimeout(80)
  r.eq(await findBar.locator('input[placeholder="替换为…"]').count(), 0, 'readonly file hides replace row')
  await page.evaluate(() => window.__autoJadeStore?.DocReplaceAll?.())
  await page.waitForTimeout(80)
  r.eq(await readActiveBody(page), '', 'readonly file remains unchanged (zero edits)')

  r.finish({ wallMs: Math.round(t0() - body), prepMs: session.prepMs })
} finally {
  await browser.close()
  await session.stop()
}
