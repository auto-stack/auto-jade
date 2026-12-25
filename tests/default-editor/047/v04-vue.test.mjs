// PLAN-047 · V-02 / AC-02 + V-03 (Vue, headless Chromium) — every lifecycle
// entry shows the backend's impact list and commits only after "确认执行";
// cancel writes nothing; a change after the preview leads to a fresh preview
// instead of a blind commit; a refused plan has no confirm button; an
// interrupted move left in the workspace is recovered when the app starts.
//
//   node tests/default-editor/047/v04-vue.test.mjs
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { chromium } from '@playwright/test'
import { recorder, t0 } from './lib/recorder.mjs'
import { ensureVue } from './lib/session.mjs'

const r = recorder('047-v04-vue')
const B = (s) => Buffer.from(s, 'utf8')
const sha = (b) => createHash('sha256').update(b).digest('hex')
const SRC = '# 源\n\n第一段。\n'
const files = [
  { rel: 'Target.ad', bytes: B('# Target\n\n自链 [[Target]]。\n') },
  { rel: 'Notes.ad', bytes: B('---\ntitle: 笔记\n---\n# Notes\n\n见 [[Target]] 与 [显式](Target.ad)。\n\n```md\n[[Target]]\n```\n') },
  { rel: 'Other.ad', bytes: B('# Other\n\n无关。\n') },
  // an interrupted move from an earlier session: verified copy + journal record
  { rel: 'T.ad', bytes: B(SRC) },
  { rel: 'U.ad', bytes: B(SRC) },
  { rel: '.auto-jade/lc/1.rec', bytes: B(`src\nT.ad\ndst\nU.ad\nsha\n${sha(B(SRC))}\n`) },
]
const session = await ensureVue('v04', files)
const ws = session.ws
const text = (rel) => fs.readFileSync(path.join(ws, rel), 'utf8')
const exists = (rel) => fs.existsSync(path.join(ws, rel))
const browser = await chromium.launch({ headless: true })
const alert = (page) => page.getByRole('alertdialog').filter({ hasText: '确认文件操作的影响' })
const alertRows = async (page) => (await alert(page).locator('p, div, span').allTextContents()).map((t) => t.trim()).filter(Boolean)

try {
  const page = await browser.newPage()
  await page.goto(session.url)
  const tree = page.locator('.jade-left-sidebar').first()
  await tree.getByText('Target.ad', { exact: true }).waitFor({ state: 'visible', timeout: 15000 })
  const body = t0()

  // ---- startup recovery: the interrupted move is finished before the user acts
  for (const till = Date.now() + 8000; Date.now() < till && exists('T.ad'); await page.waitForTimeout(50)) {
    await page.waitForTimeout(50)
  }
  r.eq(exists('T.ad'), false, 'startup: the source whose verified copy exists is removed by recovery')
  r.eq(exists('U.ad'), true, 'startup: the verified copy is kept')
  r.eq(text('U.ad'), SRC, 'startup: the copy keeps its content')
  r.eq(exists('.auto-jade/lc/1.rec'), false, 'startup: the journal record is cleared')
  await tree.getByText('U.ad', { exact: true }).waitFor({ state: 'visible', timeout: 8000 })
  r.eq(await tree.getByText('T.ad', { exact: true }).count(), 0, 'startup: the tree reflects the recovered state')

  // ---- rename: the impact list is shown; cancel writes nothing
  await tree.getByText('Target.ad', { exact: true }).click()
  const openRename = async (name) => {
    await page.waitForTimeout(250)
    await page.keyboard.press('F2')
    const dlg = page.getByRole('dialog')
    await dlg.getByPlaceholder('新名称…').waitFor({ state: 'visible', timeout: 5000 })
    await dlg.getByPlaceholder('新名称…').fill(name)
    await dlg.getByRole('button', { name: '重命名' }).click()
    await alert(page).waitFor({ state: 'visible', timeout: 8000 })
    await page.waitForTimeout(150)
  }
  await openRename('Renamed')
  r.eq(await alert(page).getByText('确认文件操作的影响').count(), 1, 'rename: the impact dialog opens before anything is committed')
  r.eq(exists('Renamed.ad'), false, 'rename: nothing is committed before confirmation')
  let rows = await alertRows(page)
  r.check(rows.some((t) => t.includes('移动：Target.ad → Renamed.ad')), 'rename: the move is listed', rows.join(' / '))
  r.check(rows.some((t) => t.includes('改写链接：Notes.ad「Target」→「Renamed」')), 'rename: the link rewrite is listed', rows.join(' / '))
  r.check(rows.some((t) => t.includes('改写链接：Notes.ad「Target.ad」→「Renamed.ad」')), 'rename: the explicit-path link is listed', rows.join(' / '))
  r.check(rows.some((t) => t.includes('改写链接：Target.ad「Target」→「Renamed」')), 'rename: the self link is listed', rows.join(' / '))
  r.eq(rows.some((t) => t.includes('Other.ad')), false, 'rename: an unrelated document is not listed')
  r.eq(await alert(page).getByRole('button', { name: '确认执行' }).count(), 1, 'rename: a feasible plan has a confirm button')
  await alert(page).getByRole('button', { name: '取消' }).click()
  await alert(page).waitFor({ state: 'hidden', timeout: 3000 })
  r.eq(exists('Target.ad'), true, 'rename cancel: the source is untouched')
  r.eq(exists('Renamed.ad'), false, 'rename cancel: the target is not created')
  r.eq(text('Notes.ad'), files[1].bytes.toString('utf8'), 'rename cancel: the referencing document is byte for byte unchanged')
  await page.getByRole('dialog').getByRole('button', { name: '取消' }).click()

  // ---- rename: confirm commits exactly the listed change
  await openRename('Renamed')
  await alert(page).getByRole('button', { name: '确认执行' }).click()
  for (const till = Date.now() + 8000; Date.now() < till && !exists('Renamed.ad'); await page.waitForTimeout(50)) {
    await page.waitForTimeout(50)
  }
  r.eq(exists('Renamed.ad'), true, 'rename confirm: the document is renamed')
  r.eq(exists('Target.ad'), false, 'rename confirm: the old path is gone')
  r.eq(text('Renamed.ad'), '# Target\n\n自链 [[Renamed]]。\n', 'rename confirm: the self link follows, the heading stays')
  r.eq(text('Notes.ad'), '---\ntitle: 笔记\n---\n# Notes\n\n见 [[Renamed]] 与 [显式](Renamed.ad)。\n\n```md\n[[Target]]\n```\n', 'rename confirm: exactly the listed addresses changed; the fenced example is kept')
  r.eq(text('Other.ad'), '# Other\n\n无关。\n', 'rename confirm: an unrelated document is untouched')
  for (const till = Date.now() + 3000; Date.now() < till && (await alert(page).count()) > 0; await page.waitForTimeout(50)) {
    await page.waitForTimeout(50)
  }
  r.eq(await alert(page).count(), 0, 'rename confirm: the impact dialog closes after the commit')

  // ---- a change after the preview: the confirmed preview is not reused
  await tree.getByText('Renamed.ad', { exact: true }).click()
  await openRename('Again')
  fs.appendFileSync(path.join(ws, 'Notes.ad'), '预览之后新增 [[Renamed]]。\n')
  await alert(page).getByRole('button', { name: '确认执行' }).click()
  await page.waitForTimeout(300)
  r.eq(exists('Again.ad'), false, 'changed after preview: nothing is committed on the stale preview')
  r.eq(exists('Renamed.ad'), true, 'changed after preview: the source is still in place')
  r.eq(await alert(page).count(), 1, 'changed after preview: the dialog stays open')
  rows = await alertRows(page)
  r.check(rows.some((t) => t.includes('文件在预览之后有变化')), 'changed after preview: the new preview says why it was recomputed', rows.join(' / '))
  r.check(rows.filter((t) => t.includes('改写链接：Notes.ad')).length === 3, 'changed after preview: the new preview lists the added link too', rows.join(' / '))
  await alert(page).getByRole('button', { name: '确认执行' }).click()
  for (const till = Date.now() + 8000; Date.now() < till && !exists('Again.ad'); await page.waitForTimeout(50)) {
    await page.waitForTimeout(50)
  }
  r.eq(exists('Again.ad'), true, 'changed after preview: confirming the fresh preview commits')
  r.eq(text('Notes.ad').endsWith('预览之后新增 [[Again]]。\n'), true, 'changed after preview: the link added after the first preview is rewritten as well')

  // ---- a refused plan: listed with its reason and without a confirm button
  await tree.getByText('Again.ad', { exact: true }).click()
  await openRename('Other')
  rows = await alertRows(page)
  r.check(rows.some((t) => t.includes('方案被拒绝：target-exists')), 'refused: the reason is shown', rows.join(' / '))
  r.eq(await alert(page).getByRole('button', { name: '确认执行' }).count(), 0, 'refused: no confirm button')
  await alert(page).getByRole('button', { name: '取消' }).click()
  await page.getByRole('dialog').getByRole('button', { name: '取消' }).click()
  r.eq(exists('Other.ad') && exists('Again.ad'), true, 'refused: nothing changed')

  // ---- delete: the impact list precedes the commit, cancel keeps the file
  await tree.getByText('Other.ad', { exact: true }).click()
  await page.waitForTimeout(250)
  await page.keyboard.press('Delete')
  const del = page.getByRole('dialog')
  await del.getByRole('button', { name: '删除' }).waitFor({ state: 'visible', timeout: 5000 })
  await del.getByRole('button', { name: '删除' }).click()
  await alert(page).waitFor({ state: 'visible', timeout: 8000 })
  rows = await alertRows(page)
  r.check(rows.some((t) => t.includes('移入回收站：Other.ad')), 'delete: the trash move is listed', rows.join(' / '))
  await alert(page).getByRole('button', { name: '取消' }).click()
  r.eq(exists('Other.ad'), true, 'delete cancel: the document stays')
  r.eq(exists('.trash'), false, 'delete cancel: nothing went to the trash')
  await del.getByRole('button', { name: '取消' }).click()
  await page.getByRole('dialog').waitFor({ state: 'hidden', timeout: 5000 })

  // ---- a dirty open document still stops the operation before any preview or write (032 gate)
  await tree.getByText(/Notes\.ad$/).click()
  await page.waitForTimeout(250)
  if (!(await page.locator('.cm-content').first().isVisible())) await page.keyboard.press('Control+E')
  await page.locator('.cm-content').first().click()
  await page.keyboard.press('Control+End')
  await page.keyboard.type('草稿')
  await page.waitForTimeout(300)
  await tree.getByText('Again.ad', { exact: true }).click()
  await page.waitForTimeout(250)
  await page.keyboard.press('F2')
  const last = page.getByRole('dialog')
  await last.getByPlaceholder('新名称…').waitFor({ state: 'visible', timeout: 5000 })
  await last.getByPlaceholder('新名称…').fill('Final')
  await last.getByRole('button', { name: '重命名' }).click()
  const block = page.getByRole('alertdialog').filter({ hasText: '文件操作被阻止' })
  await block.waitFor({ state: 'visible', timeout: 8000 })
  r.eq(await alert(page).count(), 0, 'dirty page: no impact preview is offered')
  r.check((await block.allTextContents()).some((t) => /Notes|笔记/.test(t)), 'dirty page: the dirty document is named')
  r.eq(exists('Final.ad'), false, 'dirty page: nothing is written')
  await block.getByRole('button', { name: '取消' }).click()
  await last.getByRole('button', { name: '取消' }).click()

  r.finish({ wallMs: Math.round(performance.now() - body), prepMs: session.prepMs })
} finally {
  await browser.close()
  await session.stop()
}
