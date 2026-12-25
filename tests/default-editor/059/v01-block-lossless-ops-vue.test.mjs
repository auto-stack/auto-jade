// PLAN-059 · V-01/AC-01 (Vue, headless Chromium) — Interactive block-level lossless editing
// across .ad and .md with BOM + YAML frontmatter + CRLF + [[欢迎]] + untouched raw HTML:
// task checkbox 1-byte toggle, list item edit, Callout type/body edit, Code block lang/body edit,
// Table cell edit + add row + add col, readable width & typography vars, PLAN-044 save & reopen,
// plus Dark/Light visual screenshots.
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { ARTIFACTS_DIR, recorder, t0 } from './lib/recorder.mjs'
import { ensureVue, readEditorText, readStoreState } from './lib/session.mjs'

const r = recorder('059-v01-block-lossless-ops-vue')

const SAMPLE_LINES = [
  '\uFEFF---',
  'title: PLAN-059 块级无损保真测试',
  'tags: [lossless, block]',
  '---',
  '',
  '# PLAN-059 块级无损富文本编辑器',
  '',
  '本方案采用原生的字节区间修补算法，同时保留 [[欢迎]] 双链与 `行内代码` 逐字节无损。',
  '',
  '- [ ] 已完成原生字节范围引擎，参见 [[双链]]',
  '- [x] 接入块级无损补丁',
  '',
  '> [!NOTE]',
  '> 提示：所有块操作仅修改对应 UTF-8 字节区间，绝不改写文档其余部分',
  '',
  '```rust',
  'pub fn patch_range(start: usize, end: usize) -> bool {',
  '    start <= end',
  '}',
  '```',
  '',
  '| 模块 | 字节区间 | 状态 |',
  '| --- | --- | --- |',
  '| 块引擎 | [0..128] | 已验证 |',
  '| 补丁器 | [128..312] | 开发中 |',
  '',
  '---',
  '',
  '<div class="raw-html">原生 HTML 受保护块</div>',
  '',
]
const DOC_AD = SAMPLE_LINES.join('\r\n')
const DOC_MD = SAMPLE_LINES.join('\r\n')
const YAML_PREFIX = '\uFEFF---\r\ntitle: PLAN-059 块级无损保真测试\r\ntags: [lossless, block]\r\n---\r\n'
const RAW_HTML_TAIL = '<div class="raw-html">原生 HTML 受保护块</div>\r\n'

const session = await ensureVue('v01-ops', [
  { rel: 'BlockRich.ad', bytes: Buffer.from(DOC_AD, 'utf8') },
  { rel: 'BlockRich.md', bytes: Buffer.from(DOC_MD, 'utf8') },
])
const ws = session.ws
const browser = await chromium.launch({ headless: true })

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()
  await page.goto(session.url)

  const tree = page.locator('.jade-left-sidebar').first()
  await tree.getByText(/BlockRich\.ad|PLAN-059 块级无损保真测试/).first().waitFor({ state: 'visible', timeout: 15000 })
  await tree.getByText(/BlockRich\.ad|PLAN-059 块级无损保真测试/).first().click()
  await page.locator('.cm-content').waitFor({ state: 'visible', timeout: 8000 })
  await page.waitForTimeout(120)

  const body = t0()

  // 1. Switch to Block Rich Mode ("块级富文本") -> zero re-serialization
  const richBtn = page.getByRole('button', { name: '块级富文本', exact: true })
  await richBtn.waitFor({ state: 'visible', timeout: 5000 })
  await richBtn.click()
  await page.locator('[data-lossless-editor="true"]').waitFor({ state: 'visible', timeout: 5000 })
  await page.waitForTimeout(100)

  let st = await readStoreState(page)
  r.eq(st.editor_mode, 'rich', 'switched to 块级富文本 (rich) mode')
  r.eq(st.active_body, DOC_AD, 'entering block rich mode preserves every byte (zero serialize)')
  r.eq(st.active_dirty, false, 'entering block rich mode does not mark dirty')
  r.eq(st.active_rev, 0, 'entering block rich mode does not bump rev')

  // Verify PLAN-058 readable width & typography CSS vars apply cleanly to block rich canvas
  const canvasStyle = await page.evaluate(() => {
    const ed = document.querySelector('.autodown-lossless-editor')
    const cs = ed ? getComputedStyle(ed) : null
    const rootStyle = getComputedStyle(document.documentElement)
    return {
      maxWidth: cs?.maxWidth ?? '',
      fontSizeVar: rootStyle.getPropertyValue('--jade-editor-font-size').trim(),
      lineHeightVar: rootStyle.getPropertyValue('--jade-editor-line-height').trim(),
      hasReadable: Boolean(document.querySelector('.jade-canvas-readable')),
    }
  })
  r.eq(canvasStyle.hasReadable, true, 'readable width mode active on block rich stage')
  r.eq(canvasStyle.maxWidth, '760px', 'block rich canvas centered at 760px (720px body + gutter)')
  r.check(canvasStyle.fontSizeVar.endsWith('px'), 'typography --jade-editor-font-size CSS var applied', canvasStyle.fontSizeVar)

  // Verify interactive cards rendered (NOT protected 🔒 for task/callout/code/table)
  r.eq(await page.locator('.autodown-block-row[data-block-kind="task_list"]').count(), 1, 'task_list rendered interactively')
  r.eq(await page.locator('.autodown-block-row[data-block-kind="callout"]').count(), 1, 'callout rendered interactively')
  r.eq(await page.locator('.autodown-block-row[data-block-kind="code_block"]').count(), 1, 'code_block rendered interactively')
  r.eq(await page.locator('.autodown-block-row[data-block-kind="table"]').count(), 1, 'table rendered interactively')
  r.eq(await page.locator('[data-protected-kind="raw_html"]').count(), 1, 'raw HTML stays read-only protected')

  // Capture Light & Dark Theme visual screenshots with hover gutter visible on Task block
  fs.mkdirSync(ARTIFACTS_DIR, { recursive: true })
  const ensureTheme = async (wantDark) => {
    const isDark = await page.evaluate(() => Boolean(globalThis.__autoJadeApp?.dark_mode?.value ?? globalThis.__autoJadeApp?.dark_mode))
    if (isDark !== wantDark) {
      await page.evaluate(() => globalThis.__autoJadeApp?.ActToggleTheme?.())
      await page.waitForTimeout(120)
    }
  }
  await ensureTheme(false)
  await page.locator('.autodown-block-row[data-block-kind="task_list"]').first().hover()
  await page.waitForTimeout(80)
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'plan059-block-canvas-light.png') })

  await ensureTheme(true)
  await page.locator('.autodown-block-row[data-block-kind="task_list"]').first().hover()
  await page.waitForTimeout(80)
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'plan059-block-canvas-dark.png') })

  // 2. Task checkbox click -> exact 1-byte patch (`[ ]` -> `[x]`)
  const beforeTask = st.active_body
  await page.locator('[data-task-checkbox]').first().click()
  await page.waitForTimeout(100)
  st = await readStoreState(page)
  const expectedAfterTask = beforeTask.replace('- [ ] 已完成原生字节范围引擎', '- [x] 已完成原生字节范围引擎')
  r.eq(st.active_body, expectedAfterTask, 'task checkbox click flips ONLY 1 byte ([ ] -> [x])')
  r.check(st.active_body.startsWith(YAML_PREFIX), 'BOM + YAML frontmatter byte-identical after task toggle')
  r.check(st.active_body.endsWith(RAW_HTML_TAIL), 'raw HTML tail byte-identical after task toggle')

  // 3. Edit task list item text preserving [[双链]]
  const taskSpan = page.locator('[data-block-kind="task_item"][data-span-id]', { hasText: '已完成原生字节范围引擎' }).first()
  await taskSpan.click()
  await page.keyboard.press('Home')
  await page.keyboard.type('【已测】')
  await page.waitForTimeout(100)
  st = await readStoreState(page)
  r.check(st.active_body.includes('- [x] 【已测】已完成原生字节范围引擎，参见 [[双链]]\r\n'), 'task item edit preserves [[双链]] & CRLF')

  // 4. Callout type switch (NOTE -> TIP) + Callout body edit
  await page.locator('[data-callout-select]').first().selectOption('TIP')
  await page.waitForTimeout(100)
  st = await readStoreState(page)
  r.check(st.active_body.includes('> [!TIP]\r\n> 提示：所有块操作仅修改对应 UTF-8 字节区间'), 'callout type switch patches only [!NOTE] -> [!TIP]')

  const calloutSpan = page.locator('[data-block-kind="callout"][data-span-id]').first()
  await calloutSpan.click()
  await page.keyboard.press('Home')
  await page.keyboard.type('★')
  await page.waitForTimeout(100)
  st = await readStoreState(page)
  r.check(st.active_body.includes('> [!TIP]\r\n> ★提示：所有块操作'), 'callout body edit preserves > prefix & CRLF')

  // 5. Code block language switch (rust -> ts) + body edit
  await page.locator('[data-code-lang-select]').first().selectOption('ts')
  await page.waitForTimeout(100)
  st = await readStoreState(page)
  r.check(st.active_body.includes('```ts\r\npub fn patch_range'), 'code lang select patches only opening fence lang')

  const codeTa = page.locator('[data-code-body]').first()
  await codeTa.fill('export const ok = true\nexport const bytes = 128')
  await page.waitForTimeout(100)
  st = await readStoreState(page)
  r.check(st.active_body.includes('```ts\r\nexport const ok = true\r\nexport const bytes = 128\r\n```\r\n'), 'code body edit preserves fences & normalizes to CRLF')

  // 6. Table cell edit + add row + add col
  const statusCell = page.locator('[data-table-cell$=":2:2"]').first()
  await statusCell.fill('已完成')
  await statusCell.press('Enter')
  await page.waitForTimeout(100)
  st = await readStoreState(page)
  r.check(st.active_body.includes('| 补丁器 | [128..312] | 已完成 |\r\n'), 'table cell edit patches only target cell')
  r.check(st.active_body.includes('| --- | --- | --- |\r\n'), 'table delimiter row preserved')

  await page.locator('[data-table-add-row]').first().click()
  await page.waitForTimeout(100)
  st = await readStoreState(page)
  r.check(st.active_body.includes('| 补丁器 | [128..312] | 已完成 |\r\n|   |   |   |\r\n'), 'table + 行 appends clean CRLF row')

  await page.locator('[data-table-add-col]').first().click()
  await page.waitForTimeout(100)
  st = await readStoreState(page)
  r.check(st.active_body.includes('| 模块 | 字节区间 | 状态 | 新列 |\r\n| --- | --- | --- | --- |\r\n'), 'table + 列 appends column & delimiter cleanly')

  // Assert untouched regions remain 100% byte-for-byte identical
  r.check(st.active_body.startsWith(YAML_PREFIX), 'final .ad starts with exact BOM + YAML CRLF')
  r.check(st.active_body.includes('[[欢迎]]'), 'final .ad preserves [[欢迎]]')
  r.check(st.active_body.includes('`行内代码`'), 'final .ad preserves inline code')
  r.check(st.active_body.endsWith(RAW_HTML_TAIL), 'final .ad preserves untouched raw HTML tail')
  const expectedAdSaved = st.active_body

  // 7. Save via Ctrl+S (PLAN-044) & verify disk bytes
  await page.locator('[data-lossless-editor="true"]').click({ position: { x: 10, y: 10 } })
  await page.keyboard.press('Control+s')
  for (const till = Date.now() + 3000; Date.now() < till; await page.waitForTimeout(50)) {
    st = await readStoreState(page)
    if (!st.active_dirty && st.save_result === 'saved') break
  }
  r.eq(st.save_result, 'saved', '.ad saved via PLAN-044 atomic door')
  r.eq(st.active_dirty, false, '.ad dirty cleared after save')
  const diskAd = fs.readFileSync(path.join(ws, 'BlockRich.ad'), 'utf8')
  r.eq(diskAd, expectedAdSaved, '.ad disk bytes match exact patched document')

  // 8. Also test .md file (task toggle + code lang + save) preserving BOM/YAML/CRLF/raw HTML
  await tree.getByText('BlockRich.md', { exact: true }).first().click()
  await page.waitForTimeout(150)
  await page.getByRole('button', { name: '块级富文本', exact: true }).click()
  await page.locator('[data-lossless-editor="true"]').waitFor({ state: 'visible', timeout: 5000 })
  await page.waitForTimeout(80)

  await page.locator('[data-task-checkbox]').first().click()
  await page.waitForTimeout(80)
  await page.locator('[data-code-lang-select]').first().selectOption('python')
  await page.waitForTimeout(80)
  st = await readStoreState(page)
  r.check(st.active_body.startsWith(YAML_PREFIX), '.md preserves BOM + YAML frontmatter CRLF')
  r.check(st.active_body.includes('- [x] 已完成原生字节范围引擎，参见 [[双链]]\r\n'), '.md task toggle exact')
  r.check(st.active_body.includes('```python\r\npub fn patch_range'), '.md code lang switch exact')
  r.check(st.active_body.endsWith(RAW_HTML_TAIL), '.md preserves untouched raw HTML tail')
  const expectedMdSaved = st.active_body

  await page.locator('[data-lossless-editor="true"]').click({ position: { x: 10, y: 10 } })
  await page.keyboard.press('Control+s')
  for (const till = Date.now() + 3000; Date.now() < till; await page.waitForTimeout(50)) {
    st = await readStoreState(page)
    if (!st.active_dirty && st.save_result === 'saved') break
  }
  r.eq(fs.readFileSync(path.join(ws, 'BlockRich.md'), 'utf8'), expectedMdSaved, '.md disk bytes match exact patched document')

  // Reopen .ad and verify exact saved bytes in Source mode
  await page.reload()
  await tree.getByText(/BlockRich\.ad|PLAN-059 块级无损保真测试/).first().waitFor({ state: 'visible', timeout: 10000 })
  await tree.getByText(/BlockRich\.ad|PLAN-059 块级无损保真测试/).first().click()
  await page.locator('.cm-content').waitFor({ state: 'visible', timeout: 5000 })
  await page.waitForTimeout(100)
  r.eq(await readEditorText(page), expectedAdSaved, 'reopen .ad after save loads exact bytes')

  r.finish({ wallMs: Math.round(t0() - body), prepMs: session.prepMs })
} finally {
  await browser.close()
  await session.stop()
}
