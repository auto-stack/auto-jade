// tests/default-editor/064/v02-transclusion-templates-bookmarks-vue.test.mjs
// V-02/AC-02: Headless Chromium E2E test for PLAN-064 Live Block Transclusion,
// Split Pane Live Dirty Sync, Cycle/Missing Guard, Jump-to-Source, Smart Template Picker
// (single-step Ctrl+Z undo + exclusive creation), Bookmarks persistence, and Dark/Light screenshots.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { ARTIFACTS_DIR, readBytes, recorder, t0 } from './lib/recorder.mjs'
import { ensureVue } from './lib/session.mjs'

const CASE_ID = '064-v02-transclusion-templates-bookmarks-vue'
const r = recorder(CASE_ID)

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jade064-v02-'))
const ws = path.join(tmpRoot, 'ws')
const userDataDir = path.join(tmpRoot, 'userdata')
fs.mkdirSync(path.join(ws, 'templates'), { recursive: true })
fs.mkdirSync(userDataDir, { recursive: true })
fs.mkdirSync(ARTIFACTS_DIR, { recursive: true })

const hostDocPath = path.join(ws, '实时块转嵌与安全规范.ad')
const targetDocPath = path.join(ws, '核心规范.ad')
const cycleAPath = path.join(ws, '循环A.ad')
const cycleBPath = path.join(ws, '循环B.ad')
const scratchDocPath = path.join(ws, '草稿箱.ad')

fs.writeFileSync(
  hostDocPath,
  [
    '---',
    'title: 实时块转嵌与安全规范',
    'tags:',
    '  - 架构规范',
    '  - 安全基线',
    '---',
    '',
    '# 实时块转嵌与安全规范',
    '',
    '本文档定义了 AutoJade 实时块转嵌（Block Transclusion）的安全基线与防护策略。通过块级双向关联与本地纯文本实时联动，确保跨文档信息无缝同步。',
    '',
    '## 嵌入章节示例',
    '',
    '![[核心规范#数据安全基线]]',
    '',
    '## 嵌入块锚点示例',
    '',
    '![[核心规范#^enc-rule]]',
    '',
    '## 环路与缺失防护',
    '',
    '![[循环A]]',
    '',
    '![[不存在的文档#无此节]]',
    '',
    '## 别名与嵌套行内代码测试',
    '',
    '![[核心规范|规范别名]]',
    '',
    '![[核心规范#数据安全基线|安全别名]]',
    '',
    '![[嵌套代码说明]]',
    '',
  ].join('\n'),
  'utf8',
)

fs.writeFileSync(
  targetDocPath,
  [
    '---',
    'title: 核心规范',
    'tags:',
    '  - 架构规范',
    '---',
    '',
    '# 核心规范',
    '',
    '## 数据安全基线',
    '',
    '- 本地索引与块级缓存均采用端到端加密存储',
    '- 转嵌视图自动继承源文档权限与实时变更',
    '',
    '## 其他无关章节',
    '',
    '这段内容绝不应出现在数据安全基线转嵌切片中。',
    '',
    '所有跨文档块级引用严格只读，源文档绝不因转嵌被改写。 ^enc-rule',
    '',
  ].join('\n'),
  'utf8',
)

fs.writeFileSync(cycleAPath, '# 循环A\n\n![[循环B]]\n', 'utf8')
fs.writeFileSync(cycleBPath, '# 循环B\n\n![[循环A]]\n', 'utf8')
fs.writeFileSync(
  path.join(ws, '嵌套代码说明.ad'),
  '# 嵌套代码说明\n\n行内代码语法示例：`![[草稿箱]]` 与 ``![[核心规范]]`` 不应被展开。\n',
  'utf8',
)
fs.writeFileSync(scratchDocPath, '# 草稿箱\n\n初始正文。\n', 'utf8')
fs.writeFileSync(
  path.join(ws, 'templates', '项目周报.ad'),
  '---\ntitle: 项目周报\n---\n\n# {{title}} ({{date}})\n\n- 撰写时间：{{time}}\n- 所在目录：{{folder}}\n- 本周进展：\n',
  'utf8',
)

const hostOrigBytes = readBytes(hostDocPath)
const targetOrigBytes = readBytes(targetDocPath)
const cycleAOrigBytes = readBytes(cycleAPath)
const cycleBOrigBytes = readBytes(cycleBPath)

const bookmarksFile = path.join(userDataDir, 'bookmarks.json')

const started = t0()
const sess = await ensureVue('v02', {
  ws,
  backEnv: {
    AUTO_JADE_USER_DATA_DIR: userDataDir,
    AUTO_JADE_BOOKMARKS_PATH: bookmarksFile,
  },
})

let browser = null
const pageErrors = []

try {
  browser = await chromium.launch({ headless: true })
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await ctx.newPage()
  page.on('pageerror', (err) => pageErrors.push(String(err)))

  await page.goto(sess.url, { waitUntil: 'networkidle' })
  await page.waitForFunction(() => Boolean(window.__autoJadeStore && window.__autoJadeApp && window.__autoJadePlan064), { timeout: 10000 })

  // Ensure dark theme first for initial showcase + test
  await page.evaluate(() => {
    const app = window.__autoJadeApp
    if (!app.dark_mode?.value) app.ActToggleTheme?.()
    app.OpenLink?.('实时块转嵌与安全规范.ad')
  })
  await page.waitForFunction(() => window.__autoJadeStore?.active_path?.value === '实时块转嵌与安全规范.ad', { timeout: 5000 })

  // 1. Switch to Read Mode & verify Live Transclusion cards (Heading slice, ^block slice, Cycle guard, Missing target)
  await page.evaluate(() => window.__autoJadeApp.ActModeRead?.())
  await page.waitForSelector('.jade-editor-stage .jade-read-inner .jade-transclusion-card', { timeout: 5000 })
  await page.waitForSelector('.jade-editor-stage .jade-read-inner .jade-transclusion-cycle', { timeout: 5000 })
  await page.waitForSelector('.jade-editor-stage .jade-read-inner .jade-transclusion-missing', { timeout: 5000 })

  const readSummary = await page.evaluate(() => {
    const root = document.querySelector('.jade-editor-stage .jade-read-inner')
    const cards = Array.from(root?.querySelectorAll('.jade-transclusion-card') || []).map((el) => ({
      path: el.getAttribute('data-tc-path'),
      anchor: el.getAttribute('data-tc-anchor'),
      alias: el.getAttribute('data-tc-alias'),
      raw: el.getAttribute('data-tc-raw'),
      live: el.getAttribute('data-tc-live'),
      nestedCardCount: el.querySelectorAll('.jade-transclusion-card').length,
      inlineCodeTexts: Array.from(el.querySelectorAll('.jade-transclusion-body code')).map((c) => c.textContent || ''),
      text: el.textContent || '',
    }))
    const cycleText = root?.querySelector('.jade-transclusion-cycle')?.textContent || ''
    const missingTexts = Array.from(root?.querySelectorAll('.jade-transclusion-missing') || []).map((el) => el.textContent || '')
    return { cards, cycleText, missingText: missingTexts.join(' | '), missingCount: missingTexts.length }
  })

  const headingCard = readSummary.cards.find((c) => c.raw === '核心规范#数据安全基线')
  r.check(Boolean(headingCard), 'Read mode renders ![[核心规范#数据安全基线]] card')
  r.check(
    Boolean(headingCard && headingCard.text.includes('本地索引与块级缓存均采用端到端加密存储')),
    'Heading slice contains target heading body',
    headingCard?.text,
  )
  r.check(
    Boolean(headingCard && !headingCard.text.includes('这段内容绝不应出现在数据安全基线转嵌切片中')),
    'Heading slice excludes subsequent same-level heading section',
  )

  const blockCard = readSummary.cards.find((c) => c.anchor === '^enc-rule')
  r.check(Boolean(blockCard), 'Read mode renders ![[核心规范#^enc-rule]] card')
  r.check(
    Boolean(blockCard && blockCard.text.includes('所有跨文档块级引用严格只读') && !blockCard.text.includes(' ^enc-rule')),
    'Block anchor slice renders exact paragraph and strips ^enc-rule token',
    blockCard?.text,
  )

  r.check(
    readSummary.cycleText.includes('检测到循环转嵌') && readSummary.cycleText.includes('循环A → 循环B → 循环A') && readSummary.cycleText.includes('已阻断递归渲染'),
    'Cycle A -> B -> A renders amber warning card without infinite recursion',
    readSummary.cycleText,
  )
  r.check(
    readSummary.missingText.includes('目标文档/锚点不存在'),
    'Missing target/anchor renders placeholder card',
    readSummary.missingText,
  )
  r.eq(readSummary.missingCount, 1, 'Only the genuinely missing target renders .jade-transclusion-missing (alias cards do not)')

  // F-02 regression: ![[Target|Alias]] and ![[Target#Heading|Alias]] resolve cleanly
  const aliasDocCard = readSummary.cards.find((c) => c.raw === '核心规范|规范别名')
  r.check(
    Boolean(aliasDocCard && aliasDocCard.path === '核心规范.ad' && aliasDocCard.alias === '规范别名' && aliasDocCard.text.includes('数据安全基线')),
    'F-02: ![[核心规范|规范别名]] resolves cleanly with alias',
    JSON.stringify(aliasDocCard),
  )
  const aliasHeadingCard = readSummary.cards.find((c) => c.raw === '核心规范#数据安全基线|安全别名')
  r.check(
    Boolean(
      aliasHeadingCard &&
        aliasHeadingCard.path === '核心规范.ad' &&
        aliasHeadingCard.anchor === '数据安全基线' &&
        aliasHeadingCard.alias === '安全别名' &&
        aliasHeadingCard.text.includes('本地索引与块级缓存均采用端到端加密存储') &&
        !aliasHeadingCard.text.includes('这段内容绝不应出现在数据安全基线转嵌切片中'),
    ),
    'F-02: ![[核心规范#数据安全基线|安全别名]] slices heading cleanly with alias',
    JSON.stringify(aliasHeadingCard),
  )

  // F-03 regression: inline code `![[...]]` inside a transcluded doc stays literal <code> and spawns NO nested card
  const nestedCodeCard = readSummary.cards.find((c) => c.raw === '嵌套代码说明')
  r.check(
    Boolean(
      nestedCodeCard &&
        nestedCodeCard.nestedCardCount === 0 &&
        nestedCodeCard.inlineCodeTexts.includes('![[草稿箱]]') &&
        nestedCodeCard.inlineCodeTexts.includes('![[核心规范]]'),
    ),
    'F-03: inline code `![[...]]` inside transcluded doc stays literal <code> without nested card expansion',
    JSON.stringify(nestedCodeCard),
  )

  // 2. Bookmarks: bookmark active doc via topbar star + bookmark a #heading anchor via Outline + verify Left Sidebar ★ 书签 tab
  await page.click('.jade-bookmark-star')
  await page.waitForFunction(() => document.querySelector('.jade-bookmark-star')?.classList.contains('is-bookmarked'), { timeout: 3000 })

  // Open Outline right panel and bookmark a heading anchor
  await page.evaluate(() => {
    window.__autoJadeStore.RightTabSelect?.('outline')
    window.__autoJadeApp.OutlineRefresh?.()
  })
  await page.waitForSelector('.jade-outline-bookmark-btn', { timeout: 3000 })
  await page.click('.jade-outline-bookmark-btn >> nth=0')

  // Switch Left Sidebar to ★ 书签 tab
  await page.click('.jade-sidebar-tab-bookmarks')
  await page.waitForSelector('.jade-bookmark-item', { timeout: 3000 })
  const bmCountInitial = await page.locator('.jade-bookmark-item').count()
  r.check(bmCountInitial >= 2, 'Left Sidebar 书签 tab shows both doc & heading anchor bookmarks', `count=${bmCountInitial}`)

  // Collapse Properties card and scroll so transclusion cards & full amber cycle guard card (including subline) are visible
  await page.mouse.move(720, 40)
  await page.evaluate(() => {
    const app = window.__autoJadeApp
    if (app.props_expanded?.value) app.PropsToggle?.()
    const sc = document.querySelector('.jade-editor-stage .jade-read-scroller')
    if (sc) sc.scrollTop = 365
  })
  await page.waitForTimeout(80)

  // Capture Dark screenshot #1: Transclusion cards + Cycle guard + Left Sidebar Bookmarks
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v01-transclusion-and-bookmarks-dark.png'), fullPage: false })

  // 3. Verify Block Rich Mode also renders transclusion cards cleanly without dirtying doc
  await page.evaluate(() => window.__autoJadeApp.ActModeRich?.())
  await page.waitForSelector('.jade-editor-stage .jade-rich-inner .jade-transclusion-card', { timeout: 5000 })
  const richState = await page.evaluate(() => ({
    cardCount: document.querySelectorAll('.jade-editor-stage .jade-rich-inner .jade-transclusion-card').length,
    dirty: Boolean(window.__autoJadeStore?.active_dirty?.value),
  }))
  r.check(richState.cardCount >= 2, 'Block Rich mode renders transclusion cards', JSON.stringify(richState))
  r.eq(richState.dirty, false, 'Block Rich transclusion mounting does NOT dirty document')

  // 4. Jump-to-Source (↗) from transclusion card opens target doc
  await page.click('.jade-editor-stage .jade-rich-inner .jade-transclusion-jump >> nth=0')
  await page.waitForFunction(() => window.__autoJadeStore?.active_path?.value === '核心规范.ad', { timeout: 5000 })
  r.eq(await page.evaluate(() => window.__autoJadeStore?.active_path?.value), '核心规范.ad', 'Clicking ↗ jumps to source doc 核心规范.ad')

  // 5. Split Pane Live Dirty-Buffer Sync (edit 核心规范.ad in Source mode WITHOUT saving -> Split Pane card updates immediately!)
  await page.evaluate(() => {
    window.__autoJadeApp.ActModeSource?.()
    if (!window.__autoJadeApp.split_open?.value) window.__autoJadeApp.ActSplitToggle?.()
    window.__autoJadeApp.SplitLoad?.('实时块转嵌与安全规范.ad')
    window.__autoJadeApp.SplitSetMode?.('read')
  })
  await page.waitForSelector('.jade-split-pane .jade-read-inner .jade-transclusion-card', { timeout: 5000 })

  // Edit 核心规范.ad in memory (dirty buffer, NO Ctrl+S save!)
  await page.evaluate(() => {
    const st = window.__autoJadeStore
    const cur = String(st.active_body?.value || '')
    const marker = '转嵌视图自动继承源文档权限与实时变更'
    const next = cur.replace(marker, marker + '\n- 实时内存同步验证标记-064')
    st.SrcEdit?.(next)
  })
  await page.waitForFunction(
    () => {
      const card = document.querySelector('.jade-split-pane .jade-read-inner .jade-transclusion-card[data-tc-anchor="数据安全基线"]')
      return Boolean(card && card.textContent?.includes('实时内存同步验证标记-064') && card.getAttribute('data-tc-live') === 'true')
    },
    { timeout: 5000 },
  )
  const splitSyncCheck = await page.evaluate(() => {
    const card = document.querySelector('.jade-split-pane .jade-read-inner .jade-transclusion-card[data-tc-anchor="数据安全基线"]')
    return {
      liveAttr: card?.getAttribute('data-tc-live'),
      hasBadge: card?.textContent?.includes('实时同步') || false,
      hasEditedText: card?.textContent?.includes('实时内存同步验证标记-064') || false,
      sourceDirty: Boolean(window.__autoJadeStore?.active_dirty?.value),
    }
  })
  r.eq(splitSyncCheck.liveAttr, 'true', 'Split Pane card reflects data-tc-live="true" on dirty open tab')
  r.eq(splitSyncCheck.hasBadge, true, 'Split Pane card shows 实时同步 indicator')
  r.eq(splitSyncCheck.hasEditedText, true, 'Split Pane transclusion updates immediately from dirty buffer without saving')
  r.eq(splitSyncCheck.sourceDirty, true, 'Target tab remains unsaved in memory')

  // Close Split Pane and discard dirty edit on 核心规范.ad so workspace stays clean
  await page.evaluate(() => {
    window.__autoJadeApp.SplitClose?.()
    window.__autoJadeApp.OpenLink?.('草稿箱.ad')
  })
  await page.waitForFunction(() => window.__autoJadeStore?.active_path?.value === '草稿箱.ad', { timeout: 5000 })
  await page.evaluate(() => window.__autoJadeApp.ActModeSource?.())
  await page.waitForSelector('.jade-editor-stage .cm-content', { timeout: 5000 })

  // 6. Smart Template Picker via Ctrl+Shift+P Command Palette -> insert template + single Ctrl+Z undo!
  const beforeInsertBody = await page.evaluate(() => String(window.__autoJadeStore?.active_body?.value || ''))
  await page.click('.jade-editor-stage .cm-content')
  await page.keyboard.press('Control+Shift+P')
  await page.waitForSelector('.jade-cmd-palette-input', { timeout: 3000 })
  await page.fill('.jade-cmd-palette-input', '插入模板')
  await page.keyboard.press('Enter')
  await page.waitForSelector('.jade-template-modal', { timeout: 4000 })

  const tplListInfo = await page.evaluate(() => {
    const modal = document.querySelector('.jade-template-modal')
    const items = Array.from(modal?.querySelectorAll('.jade-tpl-item') || []).map((el) => el.textContent || '')
    const chips = Array.from(modal?.querySelectorAll('.jade-tpl-chip') || []).map((el) => el.textContent || '')
    return { items, chips }
  })
  r.check(tplListInfo.items.some((t) => t.includes('项目周报') && t.includes('工作区')), 'Template modal lists workspace template with 工作区 badge', JSON.stringify(tplListInfo.items))
  r.check(
    tplListInfo.items.some((t) => t.includes('会议纪要')) &&
      tplListInfo.items.some((t) => t.includes('架构 RFC')) &&
      tplListInfo.items.some((t) => t.includes('每日复盘')),
    'Template modal lists all 3 built-in templates',
  )
  r.check(tplListInfo.chips.some((c) => c.includes('{{date}}')) && tplListInfo.chips.some((c) => c.includes('{{title}}')), 'Template modal shows dynamic variable preview chips', JSON.stringify(tplListInfo.chips))

  // Select 架构 RFC for crisp showcase screenshot matching design mockup
  await page.locator('.jade-tpl-item', { hasText: '架构 RFC' }).click()
  await page.waitForTimeout(80)
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v02-template-modal-dark.png'), fullPage: false })

  // Capture Light theme template modal screenshot
  await page.evaluate(() => {
    const app = window.__autoJadeApp
    if (app.dark_mode?.value) app.ActToggleTheme?.()
  })
  await page.waitForTimeout(100)
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v02-template-modal-light.png'), fullPage: false })
  await page.evaluate(() => {
    const app = window.__autoJadeApp
    if (!app.dark_mode?.value) app.ActToggleTheme?.()
  })

  // Insert template at caret -> verify expanded content -> press SINGLE Ctrl+Z -> verify whole template undone!
  await page.click('.jade-tpl-insert-btn')
  await page.waitForFunction(() => !document.querySelector('.jade-template-modal'), { timeout: 3000 })
  const afterInsertBody = await page.evaluate(() => String(window.__autoJadeStore?.active_body?.value || ''))
  r.check(
    afterInsertBody.length > beforeInsertBody.length && afterInsertBody.includes('## 1. 背景与目标') && !afterInsertBody.includes('{{date}}'),
    'Inserting template expands variables and inserts into active editor',
  )

  await page.keyboard.press('Control+z')
  await page.waitForTimeout(80)
  const afterSingleUndo = await page.evaluate(() => String(window.__autoJadeStore?.active_body?.value || ''))
  r.eq(afterSingleUndo, beforeInsertBody, 'Single Ctrl+Z cleanly undoes ENTIRE inserted template')

  // 7. Create new document from template (Ctrl+Shift+T) + collision refusal + Escape focus return
  await page.keyboard.press('Control+Shift+T')
  await page.waitForSelector('.jade-template-modal', { timeout: 3000 })
  await page.locator('.jade-tpl-item', { hasText: '会议纪要' }).click()
  await page.fill('.jade-tpl-title-input', '周会模板新建')
  await page.click('.jade-tpl-new-btn')
  await page.waitForFunction(() => window.__autoJadeStore?.active_path?.value === '周会模板新建.ad', { timeout: 5000 })
  const createdFilePath = path.join(ws, '周会模板新建.ad')
  r.eq(fs.existsSync(createdFilePath), true, 'New document created exclusively from template on disk')
  const createdText = fs.readFileSync(createdFilePath, 'utf8')
  r.check(createdText.includes('# 周会模板新建') && !createdText.includes('{{title}}'), 'New template document expanded {{title}}')

  // Attempt collision creation -> MUST refuse overwrite!
  const sentinelText = createdText + '\n防覆盖哨兵内容\n'
  fs.writeFileSync(createdFilePath, sentinelText, 'utf8')
  await page.keyboard.press('Control+Shift+T')
  await page.waitForSelector('.jade-template-modal', { timeout: 3000 })
  await page.fill('.jade-tpl-title-input', '周会模板新建')
  await page.click('.jade-tpl-new-btn')
  await page.waitForSelector('.jade-tpl-notice', { timeout: 3000 })
  const collisionMsg = await page.locator('.jade-tpl-notice').textContent()
  r.check(String(collisionMsg || '').includes('已存在'), 'Exclusive creation refuses existing filename collision', collisionMsg)
  r.eq(fs.readFileSync(createdFilePath, 'utf8'), sentinelText, 'Existing file bytes 100% untouched after collision refusal')

  // Escape closes modal & returns focus to .cm-content
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !document.querySelector('.jade-template-modal'), { timeout: 3000 })
  const focusInEditor = await page.evaluate(() => Boolean(document.activeElement?.closest?.('.cm-editor')))
  r.eq(focusInEditor, true, 'Escape closes template modal and returns focus to .cm-content')

  // 8. Reload page -> verify bookmarks persisted -> click navigates -> remove removes cleanly
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForFunction(() => Boolean(window.__autoJadeStore && window.__autoJadeApp && window.__autoJadePlan064), { timeout: 10000 })
  await page.click('.jade-sidebar-tab-bookmarks')
  await page.waitForSelector('.jade-bookmark-item', { timeout: 4000 })
  const bmCountReloaded = await page.locator('.jade-bookmark-item').count()
  r.eq(bmCountReloaded, bmCountInitial, 'Bookmarks persisted accurately across full page reload')

  await page.click('.jade-bookmark-item >> nth=0 >> .jade-bookmark-item-btn')
  await page.waitForFunction(() => window.__autoJadeStore?.active_path?.value === '实时块转嵌与安全规范.ad', { timeout: 5000 })
  r.eq(await page.evaluate(() => window.__autoJadeStore?.active_path?.value), '实时块转嵌与安全规范.ad', 'Clicking bookmark navigates to bookmarked doc')

  await page.click('.jade-bookmark-item >> nth=0 >> .jade-bookmark-remove')
  await page.waitForFunction((want) => document.querySelectorAll('.jade-bookmark-item').length === want, bmCountReloaded - 1, { timeout: 3000 })
  r.eq(await page.locator('.jade-bookmark-item').count(), bmCountReloaded - 1, 'Removing bookmark updates list cleanly')

  // 9. Zero writeback invariant on all transclusion & bookmark source docs
  r.eq(readBytes(hostDocPath), hostOrigBytes, 'Host doc 100% byte-identical on disk (zero transclusion/bookmark writeback)')
  r.eq(readBytes(targetDocPath), targetOrigBytes, 'Target doc 100% byte-identical on disk (unsaved dirty sync never wrote disk)')
  r.eq(readBytes(cycleAPath), cycleAOrigBytes, 'CycleA doc 100% byte-identical on disk')
  r.eq(readBytes(cycleBPath), cycleBOrigBytes, 'CycleB doc 100% byte-identical on disk')
  r.eq(pageErrors.length, 0, 'Zero uncaught pageerror exceptions', pageErrors.join(' | '))
} finally {
  if (browser) await browser.close()
  await sess.stop()
  fs.rmSync(tmpRoot, { recursive: true, force: true })
}

r.finish({ wallMs: Math.round(t0() - started), prepMs: sess.prepMs })
