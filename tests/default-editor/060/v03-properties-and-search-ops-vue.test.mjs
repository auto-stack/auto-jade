// PLAN-060 · V-03 / AC-03 (Vue track, headless Chromium + compiled Rust backend)
// Verifies:
//   1. Structured Properties Card (.jade-properties-card):
//      - Collapsed by default when document has NO YAML frontmatter (plain .md stays uncluttered).
//      - Auto-expanded when document has YAML frontmatter, showing title, tags pills, aliases pills & custom keys.
//      - Adding/removing tags & aliases and saving via PLAN-044 updates ONLY frontmatter while keeping
//        the document body 100% BYTE-FOR-BYTE IDENTICAL (including CRLF \r\n, [[wikilinks]], code blocks & trailing newline)
//        after save & full close/reopen!
//   2. Workspace Search Operators:
//      - `path:<prefix>` directory prefix filter
//      - `tag:<tagname>` tag filter (including newly saved tag!)
//      - Regex toggle (`.*`) with valid regex match + combined `path:` + regex
//      - Invalid regex (`[unclosed`) renders graceful inline error banner (.jade-search-error) with zero crash.
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { ARTIFACTS_DIR, HERE, readBytes, recorder, t0 } from './lib/recorder.mjs'
import { ensureVue } from './lib/session.mjs'

const r = recorder('060-v03-properties-and-search-ops-vue')
const RUNTIME = path.join(HERE, '.runtime', 'v03-vue')
fs.rmSync(RUNTIME, { recursive: true, force: true })
fs.mkdirSync(ARTIFACTS_DIR, { recursive: true })

const ws = path.join(RUNTIME, 'ws')
const dataDir = path.join(RUNTIME, 'data')
fs.mkdirSync(path.join(ws, 'guide'), { recursive: true })
fs.mkdirSync(path.join(ws, 'notes'), { recursive: true })
fs.mkdirSync(dataDir, { recursive: true })

const GUIDE_ARCH = 'guide/架构设计.ad'
const GUIDE_SPEC = 'guide/设计规范.md'
const NOTES_PLAIN = 'notes/纯文本.md'

const EXACT_CRLF_BODY = [
  '# 架构设计正文',
  '',
  '保留双链 [[设计规范]] 与行内代码 `keep_exact_bytes()`。',
  '',
  '```rust',
  'fn lossless_check() -> bool {',
  '    // 绝不改写正文任何字节',
  '    true',
  '}',
  '```',
  '',
  '末尾 CRLF 空行保留。',
  '',
].join('\r\n')

const ARCH_INITIAL = [
  '---',
  'title: 架构设计',
  'tags:',
  '  - 架构',
  '  - 无损编辑',
  'aliases:',
  '  - 核心引擎',
  'updated: 2026-12-25',
  'status: 已验证',
  '---',
  '',
].join('\r\n') + EXACT_CRLF_BODY

fs.writeFileSync(path.join(ws, GUIDE_ARCH), Buffer.from(ARCH_INITIAL, 'utf8'))
fs.writeFileSync(
  path.join(ws, GUIDE_SPEC),
  [
    '---',
    'title: 设计规范',
    'tags:',
    '  - 设计',
    '  - 规范',
    '---',
    '# 设计规范',
    '',
    '组件渲染状态2026 需要符合无损规范。',
    '',
  ].join('\n'),
  'utf8',
)
fs.writeFileSync(
  path.join(ws, NOTES_PLAIN),
  '# 纯文本笔记\n\n这篇架构笔记没有任何 YAML frontmatter。\n',
  'utf8',
)

const splitBodyBytes = (buf) => {
  const txt = buf.toString('utf8')
  const m = /^---\r?\n[\s\S]*?\r?\n---\r?\n/.exec(txt)
  return m ? Buffer.from(txt.slice(m[0].length), 'utf8') : buf
}

const session = await ensureVue('v03', {
  ws,
  backCwd: RUNTIME,
  backEnv: { AUTO_JADE_DATA_DIR: dataDir },
})

const browser = await chromium.launch({ headless: true })
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' })
  const page = await ctx.newPage()
  const pageErrors = []
  page.on('pageerror', (err) => pageErrors.push(String(err)))

  await page.goto(session.url)
  await page.locator('.jade-ribbon').waitFor({ state: 'visible', timeout: 15000 })
  const bodyStart = t0()

  const openDoc = async (rel) => {
    await page.evaluate((p) => window.__autoJadeStore.Open(p), rel)
    for (let i = 0; i < 60; i++) {
      if ((await page.evaluate(() => window.__autoJadeStore.active_path.value)) === rel) break
      await page.waitForTimeout(20)
    }
  }

  // 1. Plain .md without frontmatter -> Properties Card collapsed by default
  await openDoc(NOTES_PLAIN)
  await page.waitForTimeout(80)
  r.eq(await page.locator('.jade-properties-card').count(), 0, 'plain .md without frontmatter keeps Properties Card collapsed by default')
  r.eq(await page.locator('.jade-props-toggle').count(), 1, 'collapsed Properties toggle chip is accessible')

  // 2. Document WITH frontmatter -> Properties Card auto-expanded
  await openDoc(GUIDE_ARCH)
  await page.locator('.jade-properties-card').waitFor({ state: 'visible', timeout: 4000 })
  const initialTags = await page.locator('.jade-prop-tag-pill').allTextContents()
  const initialAliases = await page.locator('.jade-prop-alias-pill').allTextContents()
  const customText = await page.locator('.jade-prop-custom-row').allTextContents()
  r.check(initialTags.some((t) => t.includes('#架构')) && initialTags.some((t) => t.includes('#无损编辑')), 'Properties Card renders existing tag pills', initialTags)
  r.check(initialAliases.some((a) => a.includes('核心引擎')), 'Properties Card renders existing alias pills', initialAliases)
  r.check(customText.some((c) => c.includes('updated') && c.includes('2026-12-25')), 'Properties Card displays read-only custom keys', customText)

  // Add tag "工作流", remove tag "无损编辑", add alias "系统架构"
  await page.locator('.jade-prop-tag-input').fill('工作流')
  await page.locator('.jade-prop-tag-input').press('Enter')
  await page.waitForTimeout(60)
  await page.locator('.jade-prop-tag-pill', { hasText: '#无损编辑' }).locator('.jade-prop-tag-remove').click()
  await page.waitForTimeout(60)
  await page.locator('.jade-prop-alias-input').fill('系统架构')
  await page.locator('.jade-prop-alias-input').press('Enter')
  await page.waitForTimeout(60)

  r.eq(await page.evaluate(() => window.__autoJadeStore.active_dirty.value), true, 'editing Properties Card marks document dirty')
  await page.locator('.jade-props-save-btn').click()
  for (let i = 0; i < 60; i++) {
    if (!(await page.evaluate(() => window.__autoJadeStore.active_dirty.value))) break
    await page.waitForTimeout(25)
  }
  r.eq(await page.evaluate(() => window.__autoJadeStore.active_dirty.value), false, 'saving Properties Card persists cleanly via PLAN-044')

  // Close tab & reopen from disk -> verify frontmatter updated AND body is 100% BYTE-FOR-BYTE IDENTICAL!
  await page.evaluate(() => window.__autoJadeStore.CloseTab(window.__autoJadeStore.tab.value))
  await page.waitForTimeout(50)
  await openDoc(GUIDE_ARCH)
  await page.locator('.jade-properties-card').waitFor({ state: 'visible', timeout: 4000 })

  const diskBytes = readBytes(path.join(ws, GUIDE_ARCH))
  const diskText = diskBytes.toString('utf8')
  const diskBodyBytes = splitBodyBytes(diskBytes)
  r.check(diskText.includes('工作流') && !diskText.includes('无损编辑') && diskText.includes('系统架构'), 'disk YAML updated tags & aliases cleanly', diskText.slice(0, 220))
  r.check(diskText.includes('updated: 2026-12-25') && diskText.includes('status: 已验证'), 'disk YAML preserved custom keys untouched')
  r.eq(diskBodyBytes, Buffer.from(EXACT_CRLF_BODY, 'utf8'), 'STRICT LOSSLESS BODY INVARIANT: CRLF body is 100% byte-for-byte identical after Properties save & reopen')

  const reopenedTags = await page.locator('.jade-prop-tag-pill').allTextContents()
  const reopenedAliases = await page.locator('.jade-prop-alias-pill').allTextContents()
  r.check(reopenedTags.some((t) => t.includes('#工作流')) && !reopenedTags.some((t) => t.includes('#无损编辑')), 'reopened Properties Card reflects persisted tags', reopenedTags)
  r.check(reopenedAliases.some((a) => a.includes('系统架构')), 'reopened Properties Card reflects persisted aliases', reopenedAliases)

  // 3. Workspace Search Operators: path:, tag:, valid Regex, invalid Regex graceful error
  await page.locator('.jade-ribbon-search').click()
  await page.locator('.jade-search-input').waitFor({ state: 'visible', timeout: 4000 })

  const runSearch = async (q) => {
    await page.locator('.jade-search-input').fill(q)
    await page.locator('.jade-search-run-btn').click()
    await page.waitForTimeout(140)
    return page.evaluate(() => ({
      err: document.querySelector('.jade-search-error')?.textContent ?? '',
      rows: Array.from(document.querySelectorAll('.jade-left-sidebar button')).map((b) => b.textContent || ''),
      panelText: document.querySelector('.jade-left-sidebar')?.textContent ?? '',
    }))
  }

  const resPath = await runSearch('path:guide/ 架构')
  r.check(resPath.panelText.includes('guide/架构设计.ad') && !resPath.panelText.includes('notes/纯文本.md'), 'search operator path:guide/ filters strictly to guide/', resPath.panelText.slice(0, 260))

  const resTag = await runSearch('tag:设计 规范')
  r.check(resTag.panelText.includes('guide/设计规范.md') && !resTag.panelText.includes('guide/架构设计.ad'), 'search operator tag:设计 filters strictly by tag', resTag.panelText.slice(0, 260))

  const resSavedTag = await runSearch('tag:工作流')
  r.check(resSavedTag.panelText.includes('guide/架构设计.ad'), 'search operator tag:工作流 finds doc updated via Properties Card', resSavedTag.panelText.slice(0, 260))

  // Toggle Regex mode (.*) ON
  await page.locator('.jade-search-regex-btn').click()
  await page.waitForTimeout(50)
  r.eq(await page.evaluate(() => window.__autoJadeApp.find_regex.value), true, 'regex toggle activates .* mode')

  const resRegex = await runSearch('path:guide/ 组件.*状态\\d+')
  r.eq(resRegex.err, '', 'valid regex produces zero error')
  r.check(resRegex.panelText.includes('guide/设计规范.md') && !resRegex.panelText.includes('guide/架构设计.ad'), 'regex + path: matches target doc accurately', resRegex.panelText.slice(0, 260))

  // Invalid regex -> graceful inline error banner, zero crash
  const resBadRegex = await runSearch('[unclosed')
  r.check(resBadRegex.err.includes('正则表达式无效'), 'invalid regex shows graceful inline error banner', resBadRegex.err)
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v03-dark-properties-search-ops.png') })

  r.eq(pageErrors.length, 0, 'zero uncaught pageerror in V-03')

  const wallMs = Math.round(t0() - bodyStart)
  r.check(wallMs <= 10000, 'V-03 wall time <= 10000 ms', wallMs)
  r.finish({ wallMs, prepMs: session.prepMs })
} finally {
  await browser.close()
  await session.stop()
}
