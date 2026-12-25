// PLAN-046 · V-01 / AC-01 (Vue, headless Chromium) — the file tree, quick
// open, tab bar and status bar agree on the same documents: `.md` and `.ad`
// (any ASCII case of the tail) are opened with their own suffix and path, a
// directory named `dir.ad` still expands, non-documents do not open, and
// the New dialog creates in the explicitly chosen format without touching
// an existing same-name document.
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { recorder, t0, HERE } from './lib/recorder.mjs'
import { ensureVue, waitLabel, uiTexts } from './lib/session.mjs'

const r = recorder('046-v01-vue')
const A_AD = Buffer.from('# A ad\n')
const A_MD = Buffer.from('# A md\n')
const files = [
  { rel: 'A.ad', bytes: A_AD },
  { rel: 'A.md', bytes: A_MD },
  { rel: '甲.MD', bytes: Buffer.from('# 甲\n') },
  { rel: 'B.AD', bytes: Buffer.from('# B\n') },
  { rel: 'dir.ad/inner.md', bytes: Buffer.from('# inner\n') },
  { rel: 'x.ad.bak', bytes: Buffer.from('stale backup\n') },
  { rel: 'notes.txt', bytes: Buffer.from('not a document\n') },
]
const session = await ensureVue('v01', files)
const ws = session.ws
const browser = await chromium.launch({ headless: true })
try {
  const page = await browser.newPage()
  await page.goto(session.url)
  const tree = page.locator('.jade-left-sidebar').first()
  await tree.getByText('A.ad', { exact: true }).waitFor({ state: 'visible', timeout: 15000 })
  const body = t0()
  const editorText = async () => ((await page.locator('.cm-content').textContent()) ?? '').replace(/\n+$/, '') + '\n'

  // — the tree lists documents with their suffix; a directory named dir.ad expands
  for (const label of ['A.ad', 'A.md', '甲.MD', 'B.AD', 'dir.ad', 'x.ad.bak', 'notes.txt']) {
    r.eq(await tree.getByText(label, { exact: true }).count(), 1, `tree: one row for ${label}`)
  }
  const docsCount = async () => Number((await uiTexts(page)).find((t) => t.startsWith('docs:'))?.slice(5))
  await tree.getByText('dir.ad', { exact: true }).click()
  await tree.getByText('inner.md', { exact: true }).waitFor({ state: 'visible', timeout: 3000 })
  r.check(true, 'tree: dir.ad expands as a directory')
  await tree.getByText('inner.md', { exact: true }).click()
  r.check(await waitLabel(page, 'dir.ad/inner.md'), 'tree: the document inside dir.ad opens')
  r.eq(await docsCount(), 1, 'tree: one document open')

  // — non-documents never open
  await tree.getByText('x.ad.bak', { exact: true }).click()
  await tree.getByText('notes.txt', { exact: true }).click()
  await page.waitForTimeout(200)
  r.eq(await docsCount(), 1, 'tree: .ad.bak and .txt rows do not open a document')
  r.eq(await editorText(), '# inner\n', 'tree: the open document is still inner.md')

  // — same stem, two formats: suffix and path distinguish them everywhere
  await tree.getByText('A.md', { exact: true }).click()
  r.check(await waitLabel(page, 'A.md'), 'open: A.md opens')
  let texts = await uiTexts(page)
  r.check(texts.includes('.md') && texts.includes('A.md'), 'status: shows .md and the path A.md')
  await tree.getByText('A.ad', { exact: true }).click()
  r.check(await waitLabel(page, 'A.ad'), 'open: A.ad opens as a second document')
  texts = await uiTexts(page)
  r.check(texts.includes('A.ad') && texts.includes('A.md'), 'tabs: A.ad and A.md are both labelled with their file name')
  r.check(texts.includes('.ad'), 'status: the active A.ad shows .ad')
  r.eq(await editorText(), '# A ad\n', 'open: A.ad shows its own bytes')
  // the tab bar button (the file tree has a row with the same label)
  await page.locator('button.h-8', { hasText: /^A.md$/ }).click()
  r.eq(await editorText(), '# A md\n', 'tabs: switching back to A.md shows its own bytes')

  // — the original extension spelling is kept on screen
  await tree.getByText('甲.MD', { exact: true }).click()
  r.check(await waitLabel(page, '甲.MD'), 'open: 甲.MD opens')
  texts = await uiTexts(page)
  r.check(texts.includes('.md') && texts.includes('甲.MD') && !texts.includes('甲.md'), 'status: 甲.MD keeps its spelling, format tag is .md')

  // — quick open offers both same-stem documents with their paths
  await page.keyboard.press('Control+p')
  await page.getByText('快速打开', { exact: true }).waitFor({ state: 'visible', timeout: 3000 })
  const dialog = page.locator('[role="dialog"]').last()
  await dialog.getByText('A.md', { exact: true }).waitFor({ state: 'visible', timeout: 3000 })
  r.eq(await dialog.getByText('A.ad', { exact: true }).count(), 1, 'quick open: A.ad listed with its path')
  r.eq(await dialog.getByText('A.md', { exact: true }).count(), 1, 'quick open: A.md listed with its path')
  const quickInput = page.getByPlaceholder('输入标题、别名或路径…')
  await quickInput.fill('b')
  await dialog.getByText('B.AD', { exact: true }).waitFor({ state: 'visible', timeout: 3000 })
  r.eq(await dialog.getByText('B.AD', { exact: true }).count(), 1, 'quick open: a name query lists B.AD with its path')
  await quickInput.fill('x.ad.bak')
  await page.waitForTimeout(200)
  r.check((await dialog.getByText('x.ad.bak', { exact: true }).count()) === 0, 'quick open: x.ad.bak is not offered')
  r.check((await dialog.getByText('（无匹配文件）', { exact: true }).count()) === 1, 'quick open: a non-document name finds nothing')
  await quickInput.fill('notes.txt')
  await page.waitForTimeout(200)
  r.check((await dialog.getByText('notes.txt', { exact: true }).count()) === 0, 'quick open: notes.txt is not offered')
  await quickInput.fill('')
  await dialog.getByText('A.md', { exact: true }).waitFor({ state: 'visible', timeout: 3000 })
  const picked = await page.evaluate(() => {
    const paths = [...document.querySelectorAll('[role="dialog"] span')].filter((e) => e.textContent === 'A.md')
    const row = paths[0]?.previousElementSibling
    if (!row) return ''
    row.click()
    return row.textContent
  })
  r.eq(picked, 'A', 'quick open: the A.md row is picked by its path identity')
  r.check(await waitLabel(page, 'A.md'), 'quick open: A.md becomes the active document')
  r.eq(await editorText(), '# A md\n', 'quick open: the editor shows A.md')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(150)

  // — New dialog: explicit format, exclusive create
  const explorerPlus = page.locator('.jade-left-sidebar button.ml-auto').first()
  await explorerPlus.click()
  await page.getByText('新建页面', { exact: true }).waitFor({ state: 'visible', timeout: 3000 })
  await page.getByPlaceholder('页面名…').fill('Created')
  await page.getByRole('button', { name: 'Markdown (.md)', exact: true }).click()
  await page.getByText('将创建：Created.md', { exact: true }).waitFor({ state: 'visible', timeout: 2000 })
  r.check(true, 'new: Markdown choice previews Created.md')
  await page.getByRole('button', { name: '创建', exact: true }).click()
  r.check(await waitLabel(page, 'Created.md'), 'new: Created.md is created and opened')
  r.eq(fs.readFileSync(path.join(ws, 'Created.md')).toString(), '# Created\n\n', 'new: Created.md holds the template')
  r.check(!fs.existsSync(path.join(ws, 'Created.ad')), 'new: no implicit .ad twin')

  await explorerPlus.click()
  await page.getByText('新建页面', { exact: true }).waitFor({ state: 'visible', timeout: 3000 })
  await page.getByPlaceholder('页面名…').fill('Twin')
  await page.getByRole('button', { name: 'AutoDown (.ad)', exact: true }).click()
  await page.getByText('将创建：Twin.ad', { exact: true }).waitFor({ state: 'visible', timeout: 2000 })
  r.check(true, 'new: AutoDown choice previews Twin.ad')
  await page.getByRole('button', { name: '创建', exact: true }).click()
  r.check(await waitLabel(page, 'Twin.ad'), 'new: Twin.ad is created and opened')
  r.check(fs.existsSync(path.join(ws, 'Twin.ad')) && !fs.existsSync(path.join(ws, 'Twin.md')), 'new: only Twin.ad exists')

  await explorerPlus.click()
  await page.getByText('新建页面', { exact: true }).waitFor({ state: 'visible', timeout: 3000 })
  await page.getByPlaceholder('页面名…').fill('A')
  await page.getByText('将创建：A.ad', { exact: true }).waitFor({ state: 'visible', timeout: 2000 })
  await page.getByRole('button', { name: '创建', exact: true }).click()
  r.check(await waitLabel(page, 'A.ad'), 'new: existing A.ad is opened instead of recreated')
  r.eq(fs.readFileSync(path.join(ws, 'A.ad')).toString(), A_AD.toString(), 'new: A.ad bytes unchanged')
  r.eq(fs.readFileSync(path.join(ws, 'A.md')).toString(), A_MD.toString(), 'new: A.md bytes unchanged')

  const wallMs = Math.round(performance.now() - body)
  fs.mkdirSync(path.join(HERE, '.results', 'shots'), { recursive: true })
  await page.screenshot({ path: path.join(HERE, '.results', 'shots', '046-v01-vue.png') })
  r.finish({ wallMs, prepMs: session.prepMs })
} finally {
  await browser.close()
  await session.stop()
}
