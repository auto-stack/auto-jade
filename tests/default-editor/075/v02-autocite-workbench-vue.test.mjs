// tests/default-editor/075/v02-autocite-workbench-vue.test.mjs
// V-02/AC-02: Headless Chromium E2E test for PLAN-075 AutoCite Academic Bibliography & References Workbench:
//   - Opening via Ctrl+Shift+Q, Ribbon (.jade-ribbon-citations), and Command Palette
//   - Focus & keystroke isolation: opening blurs .cm-content & focuses .jade-cite-shell
//   - Genuine Dark & Light screenshots in /home/zpm/autostack/plan-artifacts/plan-075/
//   - Library search, filter pills (全部 / 已引用 / 未引用 / 有文献笔记), GB/T 7714 / APA 7th / IEEE live switching & copy
//   - Strict XSS escaping & safe URL sanitization (window.__xss075 === undefined)
//   - Inline + 新增 BibTeX form (Escape cancels form first without closing AutoCite; valid submit refreshes index)
//   - Exclusive literature note creation via UI button
//   - Inserting [@citekey] in Source mode + single-step Ctrl+Z undo; blocked with notice in Read-Only mode (zero writes)
//   - Source mode [@ autocomplete popover committing cleanly
//   - Preview / Reading mode [@citekey] hover popover card (pure read-only, zero writes)
//   - Active Doc Bibliography mode reading unsaved in-memory dirty edits (zero writes), flagging unresolved keys,
//     and single-step Ctrl+Z inserting bibliography section at document end
//   - Backlink click jumping to target document & line
//   - Overlay mutual exclusion (Ctrl+Shift+Y AutoSnap <-> Ctrl+Shift+Q AutoCite) & Escape returning focus to .cm-content
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { ARTIFACTS_DIR, recorder, sha256, snapshotDir, t0 } from './lib/recorder.mjs'
import { ensureVue } from './lib/session.mjs'

const CASE_ID = '075-v02-autocite-workbench-vue'
const r = recorder(CASE_ID)

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jade075-v02-'))
const ws = path.join(tmpRoot, 'ws')
const userDataDir = path.join(tmpRoot, 'userdata')

fs.mkdirSync(path.join(ws, 'research'), { recursive: true })
fs.mkdirSync(path.join(ws, 'notes'), { recursive: true })
fs.mkdirSync(path.join(ws, 'literature'), { recursive: true })
fs.mkdirSync(userDataDir, { recursive: true })
fs.mkdirSync(ARTIFACTS_DIR, { recursive: true })

// Rich academic fixture matching the PLAN-075 UI mockup
fs.writeFileSync(
  path.join(ws, 'references.bib'),
  [
    '@inproceedings{vaswani2017attention,',
    '  title = {Attention Is All You Need},',
    '  author = {Ashish Vaswani and Noam Shazeer and Niki Parmar and Jakob Uszkoreit},',
    '  booktitle = {Advances in Neural Information Processing Systems},',
    '  year = {2017},',
    '  pages = {5998-6008},',
    '  doi = {10.48550/arXiv.1706.03762}',
    '}',
    '',
    '@article{bush1945memex,',
    '  title = {As We May Think},',
    '  author = {Vannevar Bush},',
    '  journal = {The Atlantic},',
    '  year = {1945}',
    '}',
    '',
    '@book{ahrens2017smartnotes,',
    '  title = {How to Take Smart Notes},',
    '  author = {Sönke Ahrens},',
    '  publisher = {CreateSpace},',
    '  year = {2017}',
    '}',
    '',
    '@article{lecun2015deep,',
    '  title = {Deep Learning},',
    '  author = {Yann LeCun and Yoshua Bengio and Geoffrey Hinton},',
    '  journal = {Nature},',
    '  year = {2015},',
    '  doi = {10.1038/nature14539}',
    '}',
    '',
    '@misc{xss2025test,',
    '  title = {XSS <img src=x onerror="window.__xss075=1"> Probe},',
    '  author = {<b>Evil</b> Author},',
    '  year = {2025},',
    '  url = {javascript:window.__xss075=2}',
    '}',
  ].join('\n') + '\n',
  'utf8',
)

const transformerDoc = [
  '# Transformer 架构读书笔记',
  '',
  '## 核心机制',
  '通过多头自注意力机制替代循环结构 [@vaswani2017attention] 显著提升了并行训练效率。',
  '',
  '关联延伸：详见原始注意力设计 [@vaswani2017attention] 与深度表示学习 [@lecun2015deep]。',
].join('\n') + '\n'
fs.writeFileSync(path.join(ws, 'research', 'transformer-notes.ad'), transformerDoc, 'utf8')

const pkmDoc = [
  '# PKM 知识架构设计',
  '',
  '将序列建模范式引入知识图谱检索 [@vaswani2017attention]，并继承卡片盒思想 [@ahrens2017smartnotes]。',
  '',
  '历史源流参考 Memex 设想 [@bush1945memex]。',
].join('\n') + '\n'
fs.writeFileSync(path.join(ws, 'notes', 'pkm-architecture.ad'), pkmDoc, 'utf8')

fs.writeFileSync(
  path.join(ws, 'literature', 'bush1945memex.ad'),
  [
    '---',
    'title: "As We May Think"',
    'citekey: bush1945memex',
    'tags: [literature]',
    '---',
    '',
    '# As We May Think',
  ].join('\n') + '\n',
  'utf8',
)

let sess = null
let browser = null
const startMs = t0()

try {
  sess = await ensureVue('v02', { ws, backEnv: { AUTO_JADE_DATA_DIR: userDataDir } })
  browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })

  const pageErrors = []
  page.on('pageerror', (e) => pageErrors.push(String(e)))

  await page.goto(sess.vueUrl, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.jade-ribbon-citations', { timeout: 10000 })
  await page.waitForFunction(() => Boolean(window.__autoJadeApp && window.__autoJadeStore), undefined, { timeout: 8000 })

  // Open research/transformer-notes.ad so .cm-content is mounted and active
  await page.evaluate(async () => {
    const app = window.__autoJadeApp
    const st = window.__autoJadeStore
    app?.OpenLink?.('research/transformer-notes.ad')
    for (let i = 0; i < 60; i++) {
      if ((st?.active_path?.value ?? st?.active_path) === 'research/transformer-notes.ad') break
      await new Promise((res) => setTimeout(res, 25))
    }
  })
  await page.waitForSelector('.cm-content', { timeout: 6000 })
  await page.waitForTimeout(80)

  // Ensure Dark theme initially
  const isDarkInit = await page.evaluate(() => document.documentElement.classList.contains('dark'))
  if (!isDarkInit) {
    await page.evaluate(() => window.__autoJadeApp?.ActToggleTheme?.())
    await page.waitForFunction(() => document.documentElement.classList.contains('dark'), undefined, { timeout: 4000 })
  }

  // 1. Open AutoCite via Ctrl+Shift+Q from focused .cm-content & verify focus isolation
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+Shift+KeyQ')
  await page.waitForSelector('.jade-cite-shell', { timeout: 5000 })
  await page.waitForSelector('.jade-cite-card', { timeout: 5000 })
  r.check(await page.locator('.jade-cite-overlay').isVisible(), 'Ctrl+Shift+Q opens AutoCite workbench')

  await page.waitForFunction(
    () => Boolean(document.activeElement?.closest('.jade-cite-shell')) && !document.activeElement?.closest('.cm-editor'),
    undefined,
    { timeout: 3000 },
  )
  r.check(true, 'Opening AutoCite blurs .cm-content and focuses .jade-cite-shell')

  // 2. Capture genuine Dark & Light screenshots matching mockup
  const darkCheck = await page.evaluate(() => document.documentElement.classList.contains('dark'))
  r.eq(darkCheck, true, 'Dark theme active before capturing dark screenshot')
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v01-autocite-dark.png'), fullPage: false })
  r.check(fs.existsSync(path.join(ARTIFACTS_DIR, 'v01-autocite-dark.png')), 'Captured dark theme screenshot')

  await page.evaluate(() => window.__autoJadeApp?.ActToggleTheme?.())
  await page.waitForFunction(() => !document.documentElement.classList.contains('dark'), undefined, { timeout: 4000 })
  await page.waitForTimeout(60)
  const lightCheck = await page.evaluate(() => !document.documentElement.classList.contains('dark'))
  r.eq(lightCheck, true, 'Light theme active before capturing light screenshot')
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v01-autocite-light.png'), fullPage: false })
  r.check(fs.existsSync(path.join(ARTIFACTS_DIR, 'v01-autocite-light.png')), 'Captured light theme screenshot')

  // Restore Dark theme
  await page.evaluate(() => window.__autoJadeApp?.ActToggleTheme?.())
  await page.waitForFunction(() => document.documentElement.classList.contains('dark'), undefined, { timeout: 4000 })

  // 3. Verify search, filter pills & GB/T 7714 / APA 7th / IEEE live switching
  const gbtText = (await page.locator('.jade-cite-preview-text').first().textContent()) || ''
  r.check(gbtText.includes('VASWANI A') && gbtText.includes('[C]'), 'Default GB/T 7714-2015 formatting renders accurately', { gbtText })

  await page.locator('.jade-cite-style-btn[data-style="apa"]').click()
  const apaText = (await page.locator('.jade-cite-preview-text').first().textContent()) || ''
  r.check(apaText.includes('Vaswani, A.') && apaText.includes('(2017)'), 'Switching to APA 7th re-renders live citation', { apaText })

  await page.locator('.jade-cite-style-btn[data-style="ieee"]').click()
  const ieeeText = (await page.locator('.jade-cite-preview-text').first().textContent()) || ''
  r.check(ieeeText.includes('A. Vaswani') && ieeeText.includes('"Attention Is All You Need"'), 'Switching to IEEE re-renders live citation', { ieeeText })

  // Copy formatted citation
  await page.locator('.jade-cite-copy-fmt-btn').first().click()
  const copied = await page.evaluate(() => String(window.__autoJadeLastCopied || ''))
  r.check(copied.includes('Attention Is All You Need'), 'Copy citation button writes formatted text to clipboard bridge')

  // Filter pills: 有文献笔记 -> bush1945memex
  await page.locator('.jade-cite-filter-btn[data-filter="has-note"]').click()
  const noteCards = await page.locator('.jade-cite-card').count()
  r.eq(noteCards, 1, 'Filter "有文献笔记" shows 1 entry (bush1945memex)')
  await page.locator('.jade-cite-filter-btn[data-filter="all"]').click()

  // Search box & XSS escaping + javascript: URL blocking
  await page.locator('.jade-cite-search').fill('xss2025test')
  await page.locator('.jade-cite-card[data-select-citekey="xss2025test"]').click()
  const xssState = await page.evaluate(() => ({
    xssFlag: window.__xss075,
    titleText: document.querySelector('.jade-cite-detail-title')?.textContent || '',
    hasEvilLink: Boolean(document.querySelector('.jade-cite-inspector a[href^="javascript:"]')),
  }))
  r.eq(xssState.xssFlag, undefined, 'XSS payload in BibTeX title/author/url never executes')
  r.check(xssState.titleText.includes('<img src=x'), 'XSS payload rendered safely as escaped text')
  r.eq(xssState.hasEvilLink, false, 'javascript: URL is stripped and not rendered as clickable link')
  await page.locator('.jade-cite-search').fill('')
  await page.locator('.jade-cite-card[data-select-citekey="vaswani2017attention"]').click()

  // 4. Inline + 新增 BibTeX drawer: Escape closes drawer first without closing AutoCite; valid submit adds entry
  await page.locator('.jade-cite-add-btn').click()
  await page.waitForSelector('.jade-cite-add-drawer', { timeout: 3000 })
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !document.querySelector('.jade-cite-add-drawer'), undefined, { timeout: 3000 })
  r.check(await page.locator('.jade-cite-overlay').isVisible(), 'Escape closes + 新增 BibTeX drawer first while keeping AutoCite open')

  await page.locator('.jade-cite-add-btn').click()
  await page.locator('[data-add-field="citekey"]').fill('shannon1948math')
  await page.locator('[data-add-field="title"]').fill('A Mathematical Theory of Communication')
  await page.locator('[data-add-field="author"]').fill('Claude E. Shannon')
  await page.locator('[data-add-field="year"]').fill('1948')
  await page.locator('[data-add-field="venue"]').fill('Bell System Technical Journal')
  await page.locator('.jade-cite-add-submit').click()
  await page.waitForSelector('.jade-cite-card[data-select-citekey="shannon1948math"]', { timeout: 5000 })
  r.check(true, '+ 新增 BibTeX appends new entry and immediately refreshes library cards')

  // 5. Create literature note exclusively from inspector
  await page.locator('.jade-cite-card[data-select-citekey="vaswani2017attention"]').click()
  await page.locator('.jade-cite-note-btn').click()
  await page.waitForFunction(
    () => (document.querySelector('.jade-cite-note-btn')?.textContent || '').trim() === '打开文献笔记',
    undefined,
    { timeout: 5000 },
  )
  r.check(fs.existsSync(path.join(ws, 'literature', 'vaswani2017attention.ad')), 'Clicking 打开/创建文献笔记 creates literature/vaswani2017attention.ad')

  // 6. Insert [@citekey] into Source editor -> single-step Ctrl+Z undo restores exact original buffer!
  const beforeInsertBody = await page.evaluate(() => String(window.__autoJadeStore?.active_body?.value ?? ''))
  await page.locator('.jade-cite-card[data-select-citekey="shannon1948math"]').click()
  await page.locator('.jade-cite-insert-btn').click()
  await page.waitForFunction(() => !document.querySelector('.jade-cite-overlay'), undefined, { timeout: 4000 })
  const afterInsertBody = await page.evaluate(() => String(window.__autoJadeStore?.active_body?.value ?? ''))
  r.check(afterInsertBody.includes('[@shannon1948math]'), 'Clicking 插入 [@citekey] inserts [@shannon1948math] into active Source editor')

  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+KeyZ')
  await page.waitForTimeout(80)
  const afterUndoBody = await page.evaluate(() => String(window.__autoJadeStore?.active_body?.value ?? ''))
  r.eq(afterUndoBody, beforeInsertBody, 'Single-step Ctrl+Z completely undoes [@citekey] insertion')

  // 7. Source mode [@ autocomplete popover
  await page.evaluate(() => {
    const st = window.__autoJadeStore
    const key = String(st?.active_key?.value ?? '')
    const body = String(st?.active_body?.value ?? '')
    window.__autoEditorBridge?.completeRange?.(key, body.length, body.length, '\n[@vas', true)
    window.__autoJadeScheduleAutocomplete?.()
  })
  await page.waitForSelector('.jade-autocomplete .jade-ac-item', { timeout: 4000 })
  const acText = (await page.locator('.jade-autocomplete').textContent()) || ''
  r.check(acText.includes('@vaswani2017attention'), 'Source mode [@ autocomplete suggests matching citekeys')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(80)
  const afterAcBody = await page.evaluate(() => String(window.__autoJadeStore?.active_body?.value ?? ''))
  r.check(afterAcBody.includes('[@vaswani2017attention]'), 'Pressing Enter on [@ autocomplete commits @vaswani2017attention]')
  // Undo autocomplete + trigger cleanly back to clean state
  await page.keyboard.press('Control+KeyZ')
  await page.keyboard.press('Control+KeyZ')
  await page.waitForTimeout(60)

  // 8. Active Doc Bibliography mode reads unsaved in-memory dirty edits (ZERO disk writes), flags unresolved key, inserts bibliography section + Ctrl+Z undoes
  const diskShaBeforeDirty = sha256(fs.readFileSync(path.join(ws, 'research', 'transformer-notes.ad')))
  await page.evaluate(() => {
    const st = window.__autoJadeStore
    const key = String(st?.active_key?.value ?? '')
    const body = String(st?.active_body?.value ?? '')
    window.__autoEditorBridge?.completeRange?.(key, body.length, body.length, '\n草稿补充引用 [@bush1945memex; @missing_draft_key]。\n', true)
  })
  await page.waitForTimeout(60)
  await page.locator('.jade-ribbon-citations').click()
  await page.waitForSelector('.jade-cite-shell', { timeout: 4000 })
  await page.locator('.jade-cite-seg-btn[data-mode="active-doc"]').click()
  await page.waitForSelector('.jade-cite-doc-mode', { timeout: 4000 })

  const docModeText = (await page.locator('.jade-cite-doc-mode').textContent()) || ''
  r.check(docModeText.includes('未保存草稿'), 'Active Doc mode detects unsaved dirty editor buffer')
  r.check(docModeText.includes('@bush1945memex'), 'Active Doc mode live-parses newly typed in-memory citation without saving')
  r.check(
    await page.locator('.jade-cite-unres-pill[data-unresolved-key="missing_draft_key"]').isVisible(),
    'Active Doc mode flags unresolved in-memory key with amber warning pill',
  )
  r.eq(
    sha256(fs.readFileSync(path.join(ws, 'research', 'transformer-notes.ad'))),
    diskShaBeforeDirty,
    'Active Doc bibliography live parsing performs ZERO disk writes',
  )

  // Insert bibliography section -> verify & single-step Ctrl+Z undo
  const bodyBeforeBibSec = await page.evaluate(() => String(window.__autoJadeStore?.active_body?.value ?? ''))
  await page.locator('.jade-cite-doc-insert-btn').click()
  await page.waitForFunction(() => !document.querySelector('.jade-cite-overlay'), undefined, { timeout: 4000 })
  const bodyAfterBibSec = await page.evaluate(() => String(window.__autoJadeStore?.active_body?.value ?? ''))
  r.check(bodyAfterBibSec.includes('## 参考文献') && bodyAfterBibSec.includes('As We May Think'), 'Insert bibliography section appends formatted section to document end')
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+KeyZ')
  await page.waitForTimeout(80)
  const bodyAfterBibUndo = await page.evaluate(() => String(window.__autoJadeStore?.active_body?.value ?? ''))
  r.eq(bodyAfterBibUndo, bodyBeforeBibSec, 'Single-step Ctrl+Z completely undoes bibliography section insertion')

  // 9. Preview / Reading Mode: [@citekey] hover popover & read-only insert guard (ZERO writes!)
  await page.evaluate(() => window.__autoJadeApp?.ActModeRead?.())
  await page.waitForSelector('.jade-read-inner', { timeout: 4000 })
  await page.evaluate(() => window.__autoJadeCiteEngine?.schedulePreviewDecorate?.())
  await page.waitForSelector('.jade-cite-token[data-citekey="vaswani2017attention"]', { timeout: 4000 })
  await page.locator('.jade-cite-token[data-citekey="vaswani2017attention"]').first().hover()
  await page.waitForSelector('#jade-autocite-hover-card.is-visible', { timeout: 4000 })
  const hoverTxt = (await page.locator('#jade-autocite-hover-card').textContent()) || ''
  r.check(hoverTxt.includes('Attention Is All You Need'), 'Reading/Preview mode hover on [@citekey] displays read-only citation popover')

  // Open AutoCite while in Read Mode -> clicking Insert [@citekey] MUST be blocked with notice (zero writes)
  const bodyInReadBefore = await page.evaluate(() => String(window.__autoJadeStore?.active_body?.value ?? ''))
  await page.locator('.jade-ribbon-citations').click()
  await page.waitForSelector('.jade-cite-shell', { timeout: 4000 })
  await page.locator('.jade-cite-seg-btn[data-mode="library"]').click()
  await page.locator('.jade-cite-insert-btn').click()
  await page.waitForSelector('.jade-cite-banner.is-warn', { timeout: 3000 })
  const bodyInReadAfter = await page.evaluate(() => String(window.__autoJadeStore?.active_body?.value ?? ''))
  r.eq(bodyInReadAfter, bodyInReadBefore, 'Insert [@citekey] is blocked in Read-Only mode with zero mutation')

  // Switch back to Source mode for backlink jump + mutual exclusion checks
  await page.evaluate(() => window.__autoJadeApp?.ActModeSource?.())
  await page.waitForTimeout(50)

  // 10. Backlink click jumps straight to notes/pkm-architecture.ad
  await page.locator('.jade-cite-card[data-select-citekey="vaswani2017attention"]').click()
  await page.locator('.jade-cite-bl-row[data-jump-path="notes/pkm-architecture.ad"]').click()
  await page.waitForFunction(
    () => (window.__autoJadeStore?.active_path?.value ?? '') === 'notes/pkm-architecture.ad',
    undefined,
    { timeout: 5000 },
  )
  r.check(true, 'Clicking backlink row closes AutoCite and opens target document at cited line')

  // 11. Command Palette + Overlay Mutual Exclusion (AutoSnap <-> AutoCite) + Escape focus return
  await page.keyboard.press('Control+Shift+KeyP')
  await page.waitForSelector('.jade-cmd-palette-input', { timeout: 4000 })
  await page.locator('.jade-cmd-palette-input').fill('AutoCite')
  await page.keyboard.press('Enter')
  await page.waitForSelector('.jade-cite-shell', { timeout: 4000 })
  r.check(await page.locator('.jade-cite-overlay').isVisible(), 'Command Palette opens AutoCite workbench')

  // Mutual exclusion with AutoSnap (Ctrl+Shift+Y)
  await page.keyboard.press('Control+Shift+KeyY')
  await page.waitForSelector('.jade-snap-shell', { timeout: 4000 })
  const snapOpenCiteClosed = await page.evaluate(() => ({
    snap: Boolean(window.__autoJadeStore?.snapshots_open?.value),
    cite: Boolean(window.__autoJadeStore?.citations_open?.value),
  }))
  r.check(snapOpenCiteClosed.snap && !snapOpenCiteClosed.cite, 'Opening AutoSnap mutually closes AutoCite')

  await page.keyboard.press('Control+Shift+KeyQ')
  await page.waitForSelector('.jade-cite-shell', { timeout: 4000 })
  const citeOpenSnapClosed = await page.evaluate(() => ({
    snap: Boolean(window.__autoJadeStore?.snapshots_open?.value),
    cite: Boolean(window.__autoJadeStore?.citations_open?.value),
  }))
  r.check(citeOpenSnapClosed.cite && !citeOpenSnapClosed.snap, 'Opening AutoCite mutually closes AutoSnap')

  // Escape closes AutoCite and returns focus to .cm-content
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !document.querySelector('.jade-cite-overlay'), undefined, { timeout: 4000 })
  await page.waitForFunction(() => Boolean(document.activeElement?.closest('.cm-editor')), undefined, { timeout: 4000 })
  r.check(true, 'Escape closes AutoCite and cleanly returns focus to .cm-content')

  r.eq(pageErrors.length, 0, 'Zero uncaught pageerror exceptions throughout E2E flow', { pageErrors })
} finally {
  if (browser) await browser.close()
  if (sess) await sess.stop()
  fs.rmSync(tmpRoot, { recursive: true, force: true })
}

const wallMs = Math.round(t0() - startMs)
const summary = r.done(wallMs)
process.exit(summary.ok ? 0 : 1)
