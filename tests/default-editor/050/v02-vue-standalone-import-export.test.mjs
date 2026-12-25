// PLAN-050 · V-01 + V-02 (Vue track, headless Chromium + real compiled Rust
// backend on ports 5081 / 9507) — standalone single-file boot without workspace
// sidebar, drag-and-drop multi-file + cancelled drag, Save As dialog cancel &
// commit, and real Vue <input type="file"> import + real Blob download export
// clearly distinguished from saving.
//
//   node tests/default-editor/050/v02-vue-standalone-import-export.test.mjs
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { HERE, recorder, t0 } from './lib/recorder.mjs'
import { ensureVue } from './lib/session.mjs'

const r = recorder('050-v02-vue')
const RUNTIME = path.join(HERE, '.runtime', 'v02-vue')
fs.rmSync(RUNTIME, { recursive: true, force: true })
const docsDir = path.join(RUNTIME, 'docs')
const dataDir = path.join(RUNTIME, 'user-data')
fs.mkdirSync(docsDir, { recursive: true })
fs.mkdirSync(dataDir, { recursive: true })

const mdFile = path.join(docsDir, '中文 甲.md')
const adFile = path.join(docsDir, '中文 乙.ad')
const saveAsFile = path.join(docsDir, '界面另存 丁.md')
const importSrc = path.join(docsDir, '导入样本.md')

const MD_ORIG = '# 独立首开\n\n这是一份独立 Markdown 文档。\n'
const AD_ORIG = '# 拖入文档\n\n这是一份拖入的 AutoDown 文档。\n'
const IMPORT_ORIG = '# 浏览器导入\n\n原始导入内容。\n'
fs.writeFileSync(mdFile, MD_ORIG, 'utf8')
fs.writeFileSync(adFile, AD_ORIG, 'utf8')
fs.writeFileSync(importSrc, IMPORT_ORIG, 'utf8')

const session = await ensureVue('v02', {
  ws: '',
  backCwd: RUNTIME,
  backEnv: {
    AUTO_JADE_DATA_DIR: dataDir,
    AUTO_OPEN_PATH: mdFile,
  },
})

const browser = await chromium.launch({ headless: true })
try {
  const context = await browser.newContext({ acceptDownloads: true })
  const page = await context.newPage()
  await page.goto(session.url)
  await page.getByText('独立文件').first().waitFor({ state: 'visible', timeout: 15000 })
  await page.locator('.cm-content').first().waitFor({ state: 'visible', timeout: 15000 })
  const bodyStart = t0()

  // 1. Standalone single-file startup: no EXPLORER sidebar forced open, zero .auto-jade in file dir.
  r.eq(await page.getByText('EXPLORER', { exact: true }).count(), 0, 'vue standalone: workspace EXPLORER sidebar hidden')
  r.check((await page.getByText('独立文件').count()) >= 1, 'vue standalone: 独立文件 badge visible')
  r.check((await page.locator('.cm-content').first().innerText()).includes('独立首开'), 'vue standalone: initial file content loaded')
  r.eq(fs.existsSync(path.join(docsDir, '.auto-jade')), false, 'vue standalone: zero .auto-jade in file directory')

  // 2. Drag-and-drop: cancelled drag leaves tab count 1; multi-file drop opens B and deduplicates A.
  await page.evaluate(() => {
    window.dispatchEvent(new DragEvent('dragover', { cancelable: true }))
    window.dispatchEvent(new DragEvent('dragleave'))
  })
  await page.waitForTimeout(80)
  const countAfterCancel = await page.evaluate(() => (window).__autoJadeStore.tabs.value.length)
  r.eq(countAfterCancel, 1, 'vue dnd cancel: tab count remains 1')

  await page.evaluate(({ a, b }) => {
    const dt = new DataTransfer()
    dt.setData('text/x-auto-jade-path', `${b}\n${a}`)
    window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, cancelable: true }))
  }, { a: mdFile, b: adFile })
  for (let i = 0; i < 60; i++) {
    const n = await page.evaluate(() => (window).__autoJadeStore.tabs.value.length)
    if (n === 2) break
    await page.waitForTimeout(50)
  }
  const tabsAfterDrop = await page.evaluate(() => (window).__autoJadeStore.tabs.value.map((t) => t.path))
  r.eq(tabsAfterDrop.length, 2, 'vue dnd multi: opened B and deduplicated A')
  r.eq(tabsAfterDrop.includes(adFile), true, 'vue dnd multi: dropped .ad file opened')

  // 3. Save As via File menu: cancel writes nothing, then save to new path switches identity.
  await page.getByText('文件', { exact: true }).first().click()
  await page.getByText('另存为…').first().click()
  const dlg = page.getByRole('dialog')
  await dlg.getByPlaceholder('输入目标文件路径（.md / .ad）…').waitFor({ state: 'visible', timeout: 5000 })
  await dlg.getByRole('button', { name: '取消' }).click()
  await dlg.waitFor({ state: 'hidden', timeout: 3000 })
  r.eq(fs.existsSync(saveAsFile), false, 'vue save-as cancel: target not created')

  await page.getByText('文件', { exact: true }).first().click()
  await page.getByText('另存为…').first().click()
  await dlg.getByPlaceholder('输入目标文件路径（.md / .ad）…').fill(saveAsFile)
  await dlg.getByRole('button', { name: '确定另存' }).click()
  for (let i = 0; i < 60 && !fs.existsSync(saveAsFile); i++) await page.waitForTimeout(50)
  r.eq(fs.existsSync(saveAsFile), true, 'vue save-as commit: new target file created on disk')
  r.eq(fs.readFileSync(saveAsFile, 'utf8'), MD_ORIG, 'vue save-as commit: written bytes match active buffer')
  r.eq(fs.readFileSync(mdFile, 'utf8'), MD_ORIG, 'vue save-as commit: original file bytes untouched')
  const activeAfterSaveAs = await page.evaluate(() => (window).__autoJadeStore.active_path.value)
  r.eq(activeAfterSaveAs, saveAsFile, 'vue save-as commit: active tab switched to new path')

  // 4. Real Vue browser file import (<input type="file">) + edit + real Blob download copy export.
  const fileInput = page.locator('#auto-jade-web-import')
  await fileInput.setInputFiles(importSrc)
  for (let i = 0; i < 60; i++) {
    const title = await page.evaluate(() => (window).__autoJadeStore.active_title.value)
    if (title.includes('导入样本')) break
    await page.waitForTimeout(50)
  }
  const importPath = await page.evaluate(() => (window).__autoJadeStore.active_path.value)
  r.eq(importPath, '', 'vue web import: imported tab has empty native path')
  const IMPORT_EDITED = IMPORT_ORIG + '浏览器修改后的导出副本。\n'
  await page.evaluate((txt) => (window).__autoJadeStore.SrcEdit(txt), IMPORT_EDITED)
  await page.waitForTimeout(100)

  const downloadPromise = page.waitForEvent('download', { timeout: 8000 })
  await page.getByText('文件', { exact: true }).first().click()
  await page.getByRole('menuitem', { name: '导出副本' }).click()
  const download = await downloadPromise
  const dlPath = await download.path()
  r.eq(download.suggestedFilename(), '导入样本.md', 'vue export copy: suggested filename matches imported file')
  const dlBytes = fs.readFileSync(dlPath, 'utf8')
  r.eq(dlBytes, IMPORT_EDITED, 'vue export copy: real downloaded file bytes equal edited buffer')
  r.eq(fs.readFileSync(importSrc, 'utf8'), IMPORT_ORIG, 'vue export copy: original disk file untouched')
  const expNote = await page.evaluate(() => (window).__autoJadeStore.save_note.value)
  const expDirty = await page.evaluate(() => (window).__autoJadeStore.active_dirty.value)
  r.check(expNote.includes('导出副本（原路径未写回）'), 'vue export copy: explicitly labeled as export copy, NOT saved', expNote)
  r.eq(expNote.includes('已保存'), false, 'vue export copy: never falsely claims 已保存')
  r.eq(expDirty, true, 'vue export copy: tab stays dirty because original path was not written back')

  const wallMs = Math.round(t0() - bodyStart)
  r.finish({ wallMs })
} finally {
  await browser.close()
  await session.stop()
}
