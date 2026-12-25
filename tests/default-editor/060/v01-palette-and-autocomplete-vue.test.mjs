// PLAN-060 · V-01 / AC-01 (Vue track, headless Chromium + compiled Rust backend)
// Verifies:
//   1. Ctrl+Shift+P opens Command Palette (.jade-cmd-palette) with 15+ real commands & shortcut badges,
//      without conflicting with Ctrl+P Quick Open.
//   2. Fuzzy filter + ArrowDown/ArrowUp + Enter executes command (Focus Mode toggle) & returns focus to editor;
//      Escape cancels palette & returns focus cleanly to .cm-content.
//   3. Inline [[ wikilink autocomplete (filename/title/alias), [[Target# heading & ^block anchor autocomplete,
//      and # tag autocomplete (at line start or after whitespace) commit as ONE atomic CM6 transaction
//      so ONE Ctrl+Z undoes the completion cleanly; Escape dismisses without altering typed text.
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { ARTIFACTS_DIR, HERE, recorder, t0 } from './lib/recorder.mjs'
import { ensureVue } from './lib/session.mjs'

const r = recorder('060-v01-palette-and-autocomplete-vue')
const RUNTIME = path.join(HERE, '.runtime', 'v01-vue')
fs.rmSync(RUNTIME, { recursive: true, force: true })
fs.mkdirSync(ARTIFACTS_DIR, { recursive: true })

const ws = path.join(RUNTIME, 'ws')
const dataDir = path.join(RUNTIME, 'data')
fs.mkdirSync(path.join(ws, '设计文档'), { recursive: true })
fs.mkdirSync(dataDir, { recursive: true })

const ARCH_REL = '设计文档/架构设计.ad'
const SPEC_REL = '设计文档/组件规范.md'
const CORE_REL = '设计文档/核心规范.md'
const UI_REL = '设计文档/界面组件设计.ad'

fs.writeFileSync(
  path.join(ws, ARCH_REL),
  [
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
    '# 架构设计',
    '',
    '架构设计文档定义了局部无损编辑与双链工作流。',
    '',
  ].join('\n'),
  'utf8',
)
fs.writeFileSync(
  path.join(ws, SPEC_REL),
  [
    '---',
    'title: 组件规范',
    'tags:',
    '  - 设计',
    'aliases:',
    '  - 规范手册',
    '---',
    '# 组件规范',
    '',
    '### 1. 组件状态规范',
    '',
    '核心状态流转需保持不可变数据模型。 ^core-rule',
    '',
    '## 状态管理',
    '',
    '参见 [[核心规范]]。',
    '',
  ].join('\n'),
  'utf8',
)
fs.writeFileSync(
  path.join(ws, CORE_REL),
  '# 核心规范\n\n单向数据流与严格字节保真原则。\n',
  'utf8',
)
fs.writeFileSync(
  path.join(ws, UI_REL),
  '# 界面组件设计\n\n采用语义令牌与 720px 舒适阅读行宽。\n',
  'utf8',
)

const session = await ensureVue('v01', {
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

  // Open main document
  await page.evaluate((p) => window.__autoJadeStore.Open(p), ARCH_REL)
  for (let i = 0; i < 60; i++) {
    if ((await page.evaluate(() => window.__autoJadeStore.active_path.value)) === ARCH_REL) break
    await page.waitForTimeout(25)
  }
  await page.locator('.cm-content').waitFor({ state: 'visible', timeout: 5000 })
  await page.locator('.cm-content').click()

  // 1. Ctrl+Shift+P opens Command Palette (NOT Quick Open)
  await page.keyboard.press('Control+Shift+P')
  await page.locator('.jade-cmd-palette').waitFor({ state: 'visible', timeout: 4000 })
  const cmdCount = await page.locator('.jade-cmd-item').count()
  r.check(cmdCount >= 15, 'command palette lists >= 15 real commands', cmdCount)
  r.eq(await page.evaluate(() => window.__autoJadeStore.quick_open.value), false, 'Ctrl+Shift+P does not open Ctrl+P Quick Open')
  const shortcutCount = await page.locator('.jade-cmd-shortcut').count()
  r.check(shortcutCount >= 8, 'command palette displays shortcut badges', shortcutCount)

  // Capture screenshot with Command Palette open
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v01-dark-cmd-palette.png') })

  // Fuzzy search "专注" -> Enter executes Focus Mode & returns focus to editor
  await page.keyboard.type('专注')
  await page.waitForTimeout(50)
  const filteredTitles = await page.locator('.jade-cmd-item').allTextContents()
  r.check(filteredTitles.length >= 1 && filteredTitles[0].includes('切换专注模式'), 'fuzzy filter narrows to 切换专注模式', filteredTitles)
  await page.keyboard.press('Enter')
  await page.waitForTimeout(80)
  r.eq(await page.locator('.jade-cmd-palette').count(), 0, 'Enter executes command and closes palette')
  r.eq(await page.evaluate(() => window.__autoJadeStore.focus_mode.value), true, 'command palette executed Focus Mode toggle')
  const focusAfterExec = await page.evaluate(() => {
    const cm = document.querySelector('.cm-content')
    return Boolean(cm && (document.activeElement === cm || cm.contains(document.activeElement)))
  })
  r.eq(focusAfterExec, true, 'command palette execution returns focus to editor')

  // Exit Focus Mode, reopen palette & test Escape focus return
  await page.keyboard.press('Escape')
  await page.waitForTimeout(60)
  r.eq(await page.evaluate(() => window.__autoJadeStore.focus_mode.value), false, 'Escape exits Focus Mode')
  await page.keyboard.press('Control+Shift+P')
  await page.locator('.jade-cmd-palette').waitFor({ state: 'visible', timeout: 4000 })
  await page.keyboard.press('Escape')
  await page.waitForTimeout(60)
  r.eq(await page.locator('.jade-cmd-palette').count(), 0, 'Escape cancels Command Palette')
  const focusAfterEsc = await page.evaluate(() => {
    const cm = document.querySelector('.cm-content')
    return Boolean(cm && (document.activeElement === cm || cm.contains(document.activeElement)))
  })
  r.eq(focusAfterEsc, true, 'Escape from Command Palette returns focus cleanly to editor')

  // Verify Ctrl+P still opens Quick Open without conflict
  await page.keyboard.press('Control+p')
  await page.waitForTimeout(80)
  r.eq(await page.evaluate(() => window.__autoJadeStore.quick_open.value), true, 'Ctrl+P still opens Quick Open cleanly')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(60)

  // 2. Inline [[ page autocomplete (including alias match) + single-step Ctrl+Z undo
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+End')
  await page.keyboard.press('Enter')
  await page.keyboard.type('[[规范手册')
  await page.locator('.jade-autocomplete').waitFor({ state: 'visible', timeout: 4000 })
  const aliasItems = await page.locator('.jade-ac-item').allTextContents()
  r.check(aliasItems.some((t) => t.includes('组件规范') && t.includes('别名')), '[[ autocomplete matches page by alias', aliasItems)

  // Replace filter with [[组件 for clean screenshot showing Properties Card + [[ popover
  for (let i = 0; i < 4; i++) await page.keyboard.press('Backspace')
  await page.keyboard.type('组件')
  await page.waitForTimeout(100)
  const pageItems = await page.locator('.jade-ac-item').allTextContents()
  r.check(pageItems.some((t) => t.includes('组件规范')), '[[ autocomplete lists 组件规范', pageItems)
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v01-dark-autocomplete-props.png') })

  await page.keyboard.press('Enter')
  await page.waitForTimeout(80)
  r.eq(await page.locator('.jade-autocomplete').count(), 0, 'Enter commits [[ completion and closes popover')
  const bodyAfterPage = await page.evaluate(() => window.__autoJadeStore.active_body.value)
  r.check(bodyAfterPage.includes('[[组件规范]]'), '[[ page completion inserts [[组件规范]]', bodyAfterPage.slice(-40))

  // Single Ctrl+Z undoes completion cleanly
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(80)
  const bodyAfterUndo1 = await page.evaluate(() => window.__autoJadeStore.active_body.value)
  r.check(!bodyAfterUndo1.includes('[[组件规范]]') && bodyAfterUndo1.includes('[[组件'), 'ONE Ctrl+Z undoes [[ completion cleanly', bodyAfterUndo1.slice(-40))

  // Escape dismisses autocomplete without altering typed text
  await page.keyboard.press('Escape')
  await page.waitForTimeout(50)
  r.eq(await page.locator('.jade-autocomplete').count(), 0, 'Escape dismisses [[ autocomplete')
  r.eq(await page.evaluate(() => window.__autoJadeStore.active_body.value), bodyAfterUndo1, 'Escape preserves typed text untouched')

  // 3. Inline [[Target# heading & ^block anchor autocomplete + single-step undo
  await page.keyboard.type('规范#状态')
  await page.locator('.jade-autocomplete').waitFor({ state: 'visible', timeout: 4000 })
  const headingItems = await page.locator('.jade-ac-item').allTextContents()
  r.check(headingItems.some((t) => t.includes('状态管理') || t.includes('组件状态规范')), '[[Target# extracts headings via outline engine', headingItems)
  await page.keyboard.press('Enter')
  await page.waitForTimeout(80)
  const bodyAfterHeading = await page.evaluate(() => window.__autoJadeStore.active_body.value)
  r.check(bodyAfterHeading.includes('[[组件规范#') && bodyAfterHeading.includes(']]'), '[[Target# commits heading anchor completion', bodyAfterHeading.slice(-50))

  await page.keyboard.press('Enter')
  await page.keyboard.type('[[组件规范#^')
  await page.locator('.jade-autocomplete').waitFor({ state: 'visible', timeout: 4000 })
  const blockItems = await page.locator('.jade-ac-item').allTextContents()
  r.check(blockItems.some((t) => t.includes('^core-rule')), '[[Target#^ lists block anchor ^core-rule', blockItems)
  await page.keyboard.press('Enter')
  await page.waitForTimeout(80)
  const bodyAfterBlock = await page.evaluate(() => window.__autoJadeStore.active_body.value)
  r.check(bodyAfterBlock.includes('[[组件规范#^core-rule]]'), '[[Target#^ commits ^core-rule block anchor', bodyAfterBlock.slice(-50))

  // 4. Inline #tag autocomplete + Tab commit + single-step Ctrl+Z undo
  await page.keyboard.press('Enter')
  await page.keyboard.type('#架')
  await page.locator('.jade-autocomplete').waitFor({ state: 'visible', timeout: 4000 })
  const tagItems = await page.locator('.jade-ac-item').allTextContents()
  r.check(tagItems.some((t) => t.includes('#架构')), '# tag autocomplete lists workspace tag #架构', tagItems)
  await page.keyboard.press('Tab')
  await page.waitForTimeout(80)
  const bodyAfterTag = await page.evaluate(() => window.__autoJadeStore.active_body.value)
  r.check(bodyAfterTag.endsWith('#架构') || bodyAfterTag.includes('\n#架构'), 'Tab commits #架构 tag completion', bodyAfterTag.slice(-30))

  await page.keyboard.press('Control+z')
  await page.waitForTimeout(80)
  const bodyAfterTagUndo = await page.evaluate(() => window.__autoJadeStore.active_body.value)
  r.check(!bodyAfterTagUndo.endsWith('#架构') && bodyAfterTagUndo.endsWith('#架'), 'ONE Ctrl+Z undoes #tag completion cleanly', bodyAfterTagUndo.slice(-30))

  r.eq(pageErrors.length, 0, 'zero uncaught pageerror in V-01')

  const wallMs = Math.round(t0() - bodyStart)
  r.check(wallMs <= 10000, 'V-01 wall time <= 10000 ms', wallMs)
  r.finish({ wallMs, prepMs: session.prepMs })
} finally {
  await browser.close()
  await session.stop()
}
