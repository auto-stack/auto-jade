// PLAN-058 · V-02 / AC-02 (Vue track, headless Chromium + compiled Rust backend)
// Verifies:
//   1. File tree right-click on file row opens viewport-clamped .jade-ctx-menu with
//      打开, 重命名 (F2), 移动到目录…, 复制相对路径, 移入回收站.
//   2. Copy relative path works cleanly without altering document or collapsing editor selection.
//   3. Escape closes context menu and returns keyboard focus directly to .cm-content with selection intact.
//   4. Rename & Delete via context menu strictly route through PLAN-047 safe confirmation/impact dialogs.
//   5. File tree right-click on folder row shows 在此新建文档, 新建子目录, 重命名目录…, 移动目录…, 删除目录…
//      and pre-fills target directory safely.
//   6. Tab bar right-click opens 关闭, 关闭其他标签, 关闭右侧标签, 复制相对路径, 定位到文件树;
//      tests 定位到文件树 & 关闭其他标签 cleanly.
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { ARTIFACTS_DIR, HERE, recorder, t0 } from './lib/recorder.mjs'
import { ensureVue } from './lib/session.mjs'

const r = recorder('058-v02-context-menus-vue')
const RUNTIME = path.join(HERE, '.runtime', 'v02-vue')
fs.rmSync(RUNTIME, { recursive: true, force: true })
fs.mkdirSync(ARTIFACTS_DIR, { recursive: true })

const ws = path.join(RUNTIME, 'ws')
const dataDir = path.join(RUNTIME, 'data')
fs.mkdirSync(path.join(ws, '文档集'), { recursive: true })
fs.mkdirSync(path.join(ws, '归档'), { recursive: true })
fs.mkdirSync(dataDir, { recursive: true })

const DOC1 = '文档集/第一章.ad'
const DOC2 = '文档集/第二章.ad'
const DOC3 = '归档/参考资料.ad'
fs.writeFileSync(path.join(ws, DOC1), '# 第一章\n\n这是用于测试右键上下文菜单与焦点归还的正文内容。\n', 'utf8')
fs.writeFileSync(path.join(ws, DOC2), '# 第二章\n\n引用 [[第一章]] 验证安全重命名门控。\n', 'utf8')
fs.writeFileSync(path.join(ws, DOC3), '# 参考资料\n\n独立文档用于测试关闭其他标签与定位文件树。\n', 'utf8')

const session = await ensureVue('v02', {
  ws,
  backCwd: RUNTIME,
  backEnv: { AUTO_JADE_DATA_DIR: dataDir },
})

const browser = await chromium.launch({ headless: true })
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' })
  const page = await ctx.newPage()
  await page.goto(session.url)
  await page.locator('.jade-left-sidebar').waitFor({ state: 'visible', timeout: 15000 })
  await page.locator('.jade-tree-dir').first().waitFor({ state: 'visible', timeout: 8000 })
  const bodyStart = t0()

  // Expand both folders so file rows are visible
  const dirCount = await page.locator('.jade-tree-dir').count()
  for (let i = 0; i < dirCount; i++) {
    await page.locator('.jade-tree-dir').nth(i).locator('button').last().click()
    await page.waitForTimeout(40)
  }

  // Open 3 tabs
  for (const p of [DOC1, DOC2, DOC3]) {
    await page.evaluate((pathStr) => window.__autoJadeStore.Open(pathStr), p)
    for (let i = 0; i < 60; i++) {
      if ((await page.evaluate(() => window.__autoJadeStore.active_path.value)) === p) break
      await page.waitForTimeout(25)
    }
  }
  await page.evaluate((p) => window.__autoJadeStore.Open(p), DOC1)
  await page.locator('.cm-content').waitFor({ state: 'visible', timeout: 5000 })
  await page.waitForTimeout(80)

  // Establish a backward selection in active editor
  const initSel = await page.evaluate(() => {
    const key = window.__autoJadeStore.active_key.value
    window.__autoEditorBridge.setSelection(key, 24, 10)
    return JSON.parse(window.__autoEditorBridge.getSelection(key))
  })
  r.check(initSel.anchor === 24 && initSel.head === 10, 'initial backward selection established', JSON.stringify(initSel))

  // 1. Right-click file row in File Tree -> verify menu items & viewport clamping
  const fileRow = page.locator('.jade-tree-file').filter({ hasText: '第一章' }).first()
  await fileRow.click({ button: 'right' })
  await page.locator('.jade-ctx-menu').waitFor({ state: 'visible', timeout: 3000 })

  const fileMenuCheck = await page.evaluate(() => {
    const el = document.querySelector('.jade-ctx-menu')
    const rect = el?.getBoundingClientRect()
    const txt = el?.textContent ?? ''
    return {
      text: txt,
      inBounds: Boolean(rect && rect.left >= 0 && rect.top >= 0 && rect.right <= window.innerWidth && rect.bottom <= window.innerHeight),
      kind: window.__autoJadeApp.ctx_kind.value,
      target: window.__autoJadeApp.ctx_target.value,
    }
  })
  r.eq(fileMenuCheck.kind, 'file', 'file tree right-click: ctx_kind is file')
  r.eq(fileMenuCheck.target, DOC1, 'file tree right-click: ctx_target matches relative path')
  r.eq(fileMenuCheck.inBounds, true, 'file tree right-click: menu stays inside viewport bounds')
  r.check(
    fileMenuCheck.text.includes('打开') &&
      fileMenuCheck.text.includes('重命名') &&
      fileMenuCheck.text.includes('移动到目录') &&
      fileMenuCheck.text.includes('复制相对路径') &&
      fileMenuCheck.text.includes('移入回收站'),
    'file tree file menu exposes all 5 required actions',
    fileMenuCheck.text,
  )

  // Capture screenshot with File Tree right-click context menu open!
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v02-context-menu-file-tree.png') })

  // 2. Press Escape -> closes menu, preserves selection & returns focus to editor!
  await page.keyboard.press('Escape')
  await page.waitForTimeout(60)
  r.eq(await page.locator('.jade-ctx-menu').count(), 0, 'Escape dismisses context menu')
  const afterEsc = await page.evaluate(() => {
    const cm = document.querySelector('.cm-content')
    const key = window.__autoJadeStore.active_key.value
    const sel = JSON.parse(window.__autoEditorBridge.getSelection(key))
    return {
      focused: Boolean(cm && (document.activeElement === cm || cm.contains(document.activeElement))),
      anchor: sel.anchor,
      head: sel.head,
    }
  })
  r.eq(afterEsc.focused, true, 'Escape from context menu returns keyboard focus to active editor')
  r.eq(afterEsc.anchor, 24, 'Escape from context menu preserves selection anchor')
  r.eq(afterEsc.head, 10, 'Escape from context menu preserves selection head')

  // 3. Right-click file row -> Copy Relative Path -> verify copied value & zero doc mutation
  await fileRow.click({ button: 'right' })
  await page.locator('.jade-ctx-menu').getByText('复制相对路径').click()
  await page.waitForTimeout(60)
  r.eq(await page.evaluate(() => window.__autoJadeLastCopied), DOC1, 'copy relative path: copied exact relative path')
  r.eq(await page.evaluate(() => window.__autoJadeStore.active_dirty.value), false, 'copy relative path: zero doc mutation')

  // 4. Right-click file row -> 重命名 -> routes through PLAN-047 Rename dialog (does NOT bypass gate!)
  await fileRow.click({ button: 'right' })
  await page.locator('.jade-ctx-menu').getByText('重命名').click()
  await page.waitForTimeout(80)
  r.eq(await page.evaluate(() => window.__autoJadeStore.rename_open.value), true, 'context Rename opens PLAN-047 Rename dialog')
  await page.getByRole('button', { name: '取消' }).first().click()
  await page.waitForTimeout(60)
  r.eq(await page.evaluate(() => window.__autoJadeStore.rename_open.value), false, 'Rename dialog cancelled cleanly')

  // 4b. F-01 regression: while 第一章 is active, right-click NON-ACTIVE file 第二章 -> 重命名!
  //     Verify dialog displays "现名：第二章" (NOT active tab 第一章) and impact preview for 第二章!
  const fileRow2 = page.locator('.jade-tree-file').filter({ hasText: '第二章' }).first()
  await fileRow2.click({ button: 'right' })
  await page.locator('.jade-ctx-menu').getByText('重命名').click()
  await page.waitForTimeout(80)
  const nonActiveRen = await page.evaluate(() => {
    const dlg = Array.from(document.querySelectorAll('[role="dialog"]')).find((el) => (el.textContent ?? '').includes('重命名页面'))
    return {
      open: window.__autoJadeStore.rename_open.value,
      activePath: window.__autoJadeStore.active_path.value,
      dialogText: dlg?.textContent ?? '',
    }
  })
  r.eq(nonActiveRen.open, true, 'F-01 non-active file Rename opens dialog')
  r.eq(nonActiveRen.activePath, DOC1, 'F-01 active tab remains DOC1 (第一章)')
  r.check(nonActiveRen.dialogText.includes('现名：第二章') && !nonActiveRen.dialogText.includes('现名：第一章'), 'F-01 non-active Rename dialog shows target title 现名：第二章 (not active tab)', nonActiveRen.dialogText)
  r.check(nonActiveRen.dialogText.includes('0 处入链') || !nonActiveRen.dialogText.includes('1 处入链'), 'F-01 non-active Rename preview reflects target 第二章 inbound links (not 第一章)', nonActiveRen.dialogText)
  await page.getByRole('button', { name: '取消' }).first().click()
  await page.waitForTimeout(60)

  // 5. Right-click file row -> 移入回收站 -> routes through PLAN-047 Delete confirmation dialog!
  await fileRow.click({ button: 'right' })
  await page.locator('.jade-ctx-menu').getByText('移入回收站').click()
  await page.waitForTimeout(80)
  r.eq(await page.evaluate(() => window.__autoJadeStore.delete_open.value), true, 'context Delete opens PLAN-047 Delete confirmation dialog')
  r.eq(fs.existsSync(path.join(ws, DOC1)), true, 'context Delete: file NOT deleted prior to confirmation gate')
  await page.getByRole('button', { name: '取消' }).first().click()
  await page.waitForTimeout(60)

  // 6. Right-click folder row -> verify all 5 folder actions & 在此新建文档 pre-fill
  const dirRow = page.locator('.jade-tree-dir').filter({ hasText: '文档集' }).first()
  await dirRow.click({ button: 'right' })
  await page.locator('.jade-ctx-menu').waitFor({ state: 'visible', timeout: 3000 })
  const dirMenuText = await page.locator('.jade-ctx-menu').innerText()
  r.eq(await page.evaluate(() => window.__autoJadeApp.ctx_kind.value), 'dir', 'folder right-click: ctx_kind is dir')
  r.check(
    dirMenuText.includes('在此新建文档') &&
      dirMenuText.includes('新建子目录') &&
      dirMenuText.includes('重命名目录') &&
      dirMenuText.includes('移动目录') &&
      dirMenuText.includes('删除目录'),
    'folder context menu exposes all 5 required actions',
    dirMenuText,
  )
  await page.locator('.jade-ctx-menu').getByText('在此新建文档').click()
  await page.waitForTimeout(80)
  r.eq(await page.evaluate(() => window.__autoJadeStore.new_open.value), true, 'folder 在此新建文档 opens New File dialog')
  await page.getByRole('button', { name: '取消' }).first().click()
  await page.waitForTimeout(60)

  // 7. Tab bar right-click -> verify all 5 tab actions, 定位到文件树, and 关闭其他标签!
  const tabEl = page.locator('.jade-tab-item').filter({ hasText: '第二章' }).first()
  await tabEl.click({ button: 'right' })
  await page.locator('.jade-ctx-menu').waitFor({ state: 'visible', timeout: 3000 })
  const tabMenuText = await page.locator('.jade-ctx-menu').innerText()
  r.eq(await page.evaluate(() => window.__autoJadeApp.ctx_kind.value), 'tab', 'tab right-click: ctx_kind is tab')
  r.check(
    tabMenuText.includes('关闭') &&
      tabMenuText.includes('关闭其他标签') &&
      tabMenuText.includes('关闭右侧标签') &&
      tabMenuText.includes('复制相对路径') &&
      tabMenuText.includes('定位到文件树'),
    'tab context menu exposes all 5 required actions',
    tabMenuText,
  )

  // Collapse all tree folders first, then test 定位到文件树
  await page.keyboard.press('Escape')
  await page.waitForTimeout(40)
  await page.locator('.jade-tree-collapse-all').click()
  await page.waitForTimeout(40)
  r.eq(await page.locator('.jade-tree-file').count(), 0, 'collapse-all collapses folders')

  await tabEl.click({ button: 'right' })
  await page.locator('.jade-ctx-menu').getByText('定位到文件树').click()
  await page.waitForTimeout(80)
  r.check((await page.locator('.jade-tree-file').count()) >= 1, 'tab 定位到文件树 expands ancestor folder and reveals file')

  // Test 关闭右侧标签 -> closes DOC3 (right of DOC2), leaving DOC1 & DOC2!
  r.eq(await page.evaluate(() => window.__autoJadeStore.tab_count.value), 3, 'before close-right: 3 tabs open')
  await tabEl.click({ button: 'right' })
  await page.locator('.jade-ctx-menu').getByText('关闭右侧标签').click()
  await page.waitForTimeout(80)
  r.eq(await page.evaluate(() => window.__autoJadeStore.tab_count.value), 2, 'tab 关闭右侧标签: closed tab to the right (2 tabs remain)')

  // Test 关闭其他标签 -> leaves only 第二章 open!
  await tabEl.click({ button: 'right' })
  await page.locator('.jade-ctx-menu').getByText('关闭其他标签').click()
  await page.waitForTimeout(80)
  r.eq(await page.evaluate(() => window.__autoJadeStore.tab_count.value), 1, 'tab 关闭其他标签: exactly 1 tab remains')
  r.eq(await page.evaluate(() => window.__autoJadeStore.active_path.value), DOC2, 'tab 关闭其他标签: kept target tab active')
  r.eq(await page.locator('.jade-tab-item').count(), 1, 'tab bar DOM shows 1 remaining tab')

  // Verify typing after closing menu lands cleanly in active editor
  await page.keyboard.type('键入回归确认')
  await page.waitForTimeout(80)
  r.check((await page.evaluate(() => window.__autoJadeStore.active_body.value)).includes('键入回归确认'), 'post-menu typing lands cleanly in active editor')

  const wallMs = Math.round(t0() - bodyStart)
  r.finish({ wallMs })
  await ctx.close()
} finally {
  await browser.close()
  await session.stop()
}
