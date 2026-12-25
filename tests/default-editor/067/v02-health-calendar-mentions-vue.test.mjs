// tests/default-editor/067/v02-health-calendar-mentions-vue.test.mjs
// V-02/AC-02: Headless Chromium E2E test for PLAN-067 Knowledge Network Self-Healing Center:
//   - Right Sidebar Backlinks tab shows collapsible Unlinked Mentions (.jade-unlinked-mentions)
//   - Dirty-tab guard: refuses link conversion with amber .jade-mention-dirty-guard & ZERO disk write
//   - Atomic byte-lossless conversion promotes mention into formal Backlinks & syncs clean tab without false dirty
//   - Periodic Calendar highlights existing daily note dates, creates daily/YYYY-MM-DD.ad & weekly daily/YYYY-Www.ad
//   - Vault Health Dashboard shows score ring, 4 KPI cards, filters, safe CreateConfirm (cancel=zero write, confirm=create & refresh), AutoBase jump
//   - Escape returns focus cleanly to .cm-content
//   - Dark & Light theme screenshots in /home/zpm/autostack/plan-artifacts/plan-067/
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { ARTIFACTS_DIR, eqBuf, readBytes, recorder, t0 } from './lib/recorder.mjs'
import { ensureVue } from './lib/session.mjs'

const CASE_ID = '067-v02-health-calendar-mentions-vue'
const r = recorder(CASE_ID)

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jade067-v02-'))
const ws = path.join(tmpRoot, 'ws')
const userDataDir = path.join(tmpRoot, 'userdata')
fs.mkdirSync(path.join(ws, 'daily'), { recursive: true })
fs.mkdirSync(path.join(ws, 'templates'), { recursive: true })
fs.mkdirSync(path.join(ws, 'archive'), { recursive: true })
fs.mkdirSync(userDataDir, { recursive: true })
fs.mkdirSync(ARTIFACTS_DIR, { recursive: true })

// Determine current local YYYY-MM for calendar fixture dates so dots appear on initial month view!
const now = new Date()
const curYear = now.getFullYear()
const curMonth = now.getMonth() + 1
const pad2 = (n) => (n < 10 ? `0${n}` : `${n}`)
const existingDay1 = `${curYear}-${pad2(curMonth)}-03`
const existingDay2 = `${curYear}-${pad2(curMonth)}-07`
const clickCreateDay = `${curYear}-${pad2(curMonth)}-14`

fs.writeFileSync(
  path.join(ws, '核心规范.ad'),
  [
    '---',
    'title: 核心规范',
    'aliases:',
    '  - CoreSpec',
    'tags:',
    '  - 规范',
    '---',
    '',
    '# 核心规范',
    '',
    '知识网络自愈中心与逐字节无损双链规范。',
    '',
  ].join('\n'),
  'utf8',
)

// Source doc with UTF-8 BOM + CRLF and unlinked mention of 核心规范
const perfPath = path.join(ws, '性能报告.ad')
const perfBodyCrlf = [
  '---',
  'title: 性能报告',
  'tags:',
  '  - 性能',
  '---',
  '',
  '压测指标严格对齐 核心规范 定义的 P99 延迟阈值。',
  '行内代码 `核心规范` 保持原样不误伤。',
  '',
].join('\r\n')
const perfOrigBuf = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(perfBodyCrlf, 'utf8')])
fs.writeFileSync(perfPath, perfOrigBuf)

// Additional unlinked mention doc so Right Sidebar still shows an unlinked mention in Vault Health screenshot
fs.writeFileSync(
  path.join(ws, '周会纪要.ad'),
  [
    '---',
    'title: 周会纪要',
    'tags:',
    '  - 会议',
    '---',
    '',
    '同步最新数据校验规则，参考 核心规范 与周报模板。',
    '',
  ].join('\n'),
  'utf8',
)

fs.writeFileSync(
  path.join(ws, '系统架构.ad'),
  [
    '---',
    'title: 系统架构',
    'tags:',
    '  - 架构',
    '---',
    '',
    '核心模块依赖 [[核心规范]] 与 [[分布式同步协议]] 实现多端一致性。',
    '',
  ].join('\n'),
  'utf8',
)

fs.writeFileSync(
  path.join(ws, '阅读笔记.ad'),
  ['---', 'title: 阅读笔记', 'tags:', '  - 阅读', '---', '', '独立读书摘要，暂无入链和出链。', ''].join('\n'),
  'utf8',
)

fs.writeFileSync(path.join(ws, '会议草稿.md'), '# 会议草稿\n\n尚未补充 Frontmatter 与标签。\n', 'utf8')
fs.writeFileSync(
  path.join(ws, '重名笔记.ad'),
  ['---', 'title: 重名笔记', 'tags: [测试]', '---', '', '连接到 [[系统架构]]。', ''].join('\n'),
  'utf8',
)
fs.writeFileSync(
  path.join(ws, 'archive', '重名笔记.md'),
  ['---', 'title: 归档重名笔记', 'tags: [测试]', '---', '', '连接到 [[系统架构]]。', ''].join('\n'),
  'utf8',
)

fs.writeFileSync(path.join(ws, 'daily', `${existingDay1}.ad`), `# ${existingDay1}\n已有日记 1\n`, 'utf8')
fs.writeFileSync(path.join(ws, 'daily', `${existingDay2}.ad`), `# ${existingDay2}\n已有日记 2\n`, 'utf8')
fs.writeFileSync(
  path.join(ws, 'templates', 'daily.ad'),
  '---\ntitle: {{title}}\ndate: {{date}}\ntags:\n  - 日记\n---\n\n# {{date}} 每日记录\n',
  'utf8',
)
fs.writeFileSync(
  path.join(ws, 'templates', 'weekly.ad'),
  '---\ntitle: {{title}}\ntags:\n  - 周复盘\n---\n\n# {{title}} 本周复盘\n',
  'utf8',
)

const sess = await ensureVue('v02', {
  ws,
  backEnv: {
    AUTO_JADE_USER_DATA_DIR: userDataDir,
    AUTO_JADE_LAYOUT_PREFS_PATH: path.join(userDataDir, 'layout-prefs.json'),
  },
})

const browser = await chromium.launch({ headless: true })
const started = t0()
const pageErrors = []

try {
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 820 } })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => pageErrors.push(String(e)))

  await page.goto(sess.url, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => Boolean(window.__autoJadeApp && window.__autoJadeStore && window.__autoJadeHealthEngine), { timeout: 10000 })

  // Switch to Dark theme for baseline & open 核心规范.ad + Right Sidebar Backlinks tab
  await page.evaluate(() => {
    const app = window.__autoJadeApp
    const isDark = Boolean(app.dark_mode?.value ?? app.dark_mode)
    if (!isDark) app.ActToggleTheme?.()
    app.OpenLink?.('核心规范.ad')
    window.__autoJadeStore?.RightTabSelect?.('backlinks')
  })
  await page.waitForSelector('.jade-unlinked-mentions .jade-mention-card', { timeout: 6000 })

  const initialCards = await page.locator('.jade-unlinked-mentions .jade-mention-card').count()
  r.check(initialCards >= 2, `Right Sidebar Unlinked Mentions shows >= 2 cards (got ${initialCards})`)

  // 1. Dirty-tab safety guard: open 性能报告.ad, make it dirty, switch back to 核心规范.ad, click 转为双链 -> refuse with ZERO disk write
  await page.evaluate(() => {
    const app = window.__autoJadeApp
    const st = window.__autoJadeStore
    app.OpenLink?.('性能报告.ad')
    setTimeout(() => {}, 0)
  })
  await page.waitForFunction(() => String(window.__autoJadeStore?.active_path?.value ?? window.__autoJadeStore?.active_path ?? '') === '性能报告.ad', { timeout: 4000 })
  await page.evaluate(() => {
    const st = window.__autoJadeStore
    const cur = String(st.active_body?.value ?? st.active_body ?? '')
    st.SrcEdit?.(cur + '\n未保存草稿行')
  })
  await page.waitForFunction(() => Boolean(window.__autoJadeStore?.active_dirty?.value ?? window.__autoJadeStore?.active_dirty), { timeout: 3000 })

  // Switch back to 核心规范.ad (keeping 性能报告.ad open & dirty)
  await page.evaluate(() => {
    window.__autoJadeApp?.OpenLink?.('核心规范.ad')
  })
  await page.waitForSelector('.jade-mention-card[data-path="性能报告.ad"] .jade-link-mention-btn', { timeout: 4000 })
  await page.locator('.jade-mention-card[data-path="性能报告.ad"] .jade-link-mention-btn').first().click()
  await page.waitForSelector('.jade-mention-dirty-guard', { timeout: 3000 })

  const guardText = await page.locator('.jade-mention-dirty-guard').textContent()
  r.check(String(guardText).includes('未保存修改'), 'dirty-tab guard displays amber warning message')
  r.check(eqBuf(readBytes(perfPath), perfOrigBuf), 'dirty-tab guard performs ZERO disk writes on 性能报告.ad')

  // 2. Clean-tab sync & atomic byte-lossless conversion: make 性能报告.ad clean again, then click 转为双链
  await page.evaluate(() => {
    const st = window.__autoJadeStore
    const tabs = st.tabs?.value ?? st.tabs ?? []
    const t = tabs.find((x) => String(x.path) === '性能报告.ad')
    if (t) {
      t.body = t.original_body
      t.dirty = false
    }
  })
  await page.locator('.jade-mention-card[data-path="性能报告.ad"] .jade-link-mention-btn').first().click()
  await page.waitForFunction(
    () => !document.querySelector('.jade-mention-card[data-path="性能报告.ad"]'),
    { timeout: 5000 },
  )

  const perfAfterBuf = readBytes(perfPath)
  const expectedLinkedBuf = Buffer.concat([
    Buffer.from([0xef, 0xbb, 0xbf]),
    Buffer.from(perfBodyCrlf.replace('对齐 核心规范 定义', '对齐 [[核心规范]] 定义'), 'utf8'),
  ])
  r.check(eqBuf(perfAfterBuf, expectedLinkedBuf), 'UI link conversion preserves BOM+CRLF & every other byte 100% identically')

  // Verify formal Backlinks now includes 性能报告.ad AND open clean tab stayed clean!
  await page.waitForFunction(() => {
    const btns = Array.from(document.querySelectorAll('.jade-bl-link'))
    return btns.some((b) => String(b.textContent || '').includes('性能报告'))
  }, { timeout: 5000 })
  r.check(true, 'converted mention promoted immediately into formal Backlinks (.jade-bl-link)')

  const perfTabState = await page.evaluate(() => {
    const tabs = window.__autoJadeStore?.tabs?.value ?? window.__autoJadeStore?.tabs ?? []
    const t = tabs.find((x) => String(x.path) === '性能报告.ad')
    return t ? { dirty: Boolean(t.dirty), hasLink: String(t.body || '').includes('[[核心规范]]') } : null
  })
  r.eq(perfTabState?.dirty, false, 'clean open tab stays dirty=false after BaseSyncCleanTab sync')
  r.eq(perfTabState?.hasLink, true, 'clean open tab memory body synced to [[核心规范]]')

  // 3. Vault Health Dashboard + Dark & Light Screenshots (Right Sidebar Unlinked Mentions visible alongside!)
  await page.locator('.jade-ribbon-health').click()
  await page.waitForSelector('.jade-health-overlay .jade-health-score-ring', { timeout: 5000 })
  await page.waitForSelector('.jade-health-row-broken', { timeout: 5000 })

  const healthSummary = await page.evaluate(() => ({
    score: Number(document.querySelector('.jade-health-score-ring')?.getAttribute('data-score') || -1),
    broken: document.querySelectorAll('.jade-health-row-broken').length,
    orphans: document.querySelectorAll('.jade-health-row-orphan').length,
    missingMeta: document.querySelectorAll('.jade-health-row-meta').length,
    ambiguous: document.querySelectorAll('.jade-health-row-ambiguous').length,
  }))
  r.check(healthSummary.score >= 0 && healthSummary.score <= 100, `Vault Health displays valid score (${healthSummary.score})`)
  r.check(healthSummary.broken >= 1, 'Vault Health lists broken link [[分布式同步协议]]')
  r.check(healthSummary.orphans >= 1, 'Vault Health lists orphan doc 阅读笔记.ad')
  r.check(healthSummary.missingMeta >= 1, 'Vault Health lists missing meta doc 会议草稿.md')
  r.check(healthSummary.ambiguous >= 1, 'Vault Health lists ambiguous duplicate stem 重名笔记')

  // Capture Dark theme screenshot
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v01-vault-health-and-mentions-dark.png') })
  r.check(fs.existsSync(path.join(ARTIFACTS_DIR, 'v01-vault-health-and-mentions-dark.png')), 'captured v01-vault-health-and-mentions-dark.png')

  // Toggle Light theme and capture Light screenshot
  await page.evaluate(() => window.__autoJadeApp?.ActToggleTheme?.())
  await page.waitForTimeout(160)
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v01-vault-health-and-mentions-light.png') })
  r.check(fs.existsSync(path.join(ARTIFACTS_DIR, 'v01-vault-health-and-mentions-light.png')), 'captured v01-vault-health-and-mentions-light.png')

  // Switch back to Dark theme & test filter pills
  await page.evaluate(() => window.__autoJadeApp?.ActToggleTheme?.())
  await page.waitForTimeout(120)
  await page.locator('.jade-health-filter-pill[data-filter="broken"]').click()
  r.eq(await page.locator('.jade-health-row-orphan').count(), 0, 'broken filter hides orphan rows')
  r.check((await page.locator('.jade-health-row-broken').count()) >= 1, 'broken filter retains broken link row')
  await page.locator('.jade-health-filter-pill[data-filter="ambiguous"]').click()
  r.check((await page.locator('.jade-health-row-ambiguous .jade-health-ambig-pill').count()) >= 2, 'ambiguous filter shows clickable duplicate path pills')
  await page.locator('.jade-health-filter-pill[data-filter="all"]').click()

  // 4. Vault Health Broken Link -> 一键安全建页 (CreateConfirm Cancel = ZERO write, Confirm = create & refresh)
  const ghostPath = path.join(ws, '分布式同步协议.ad')
  await page.locator('.jade-health-row-broken[data-broken-target="分布式同步协议"] .jade-health-create-btn').click()
  await page.waitForSelector('[role="alertdialog"], [role="dialog"]', { timeout: 3000 })
  await page.locator('[role="alertdialog"] button, [role="dialog"] button').filter({ hasText: '取消' }).first().click()
  await page.waitForTimeout(150)
  r.eq(fs.existsSync(ghostPath), false, 'CreateConfirm Cancel creates ZERO file on disk')

  await page.locator('.jade-health-row-broken[data-broken-target="分布式同步协议"] .jade-health-create-btn').click()
  await page.waitForSelector('[role="alertdialog"], [role="dialog"]', { timeout: 3000 })
  await page.locator('[role="alertdialog"] button, [role="dialog"] button').filter({ hasText: '创建' }).first().click()
  await page.waitForFunction(
    () => !document.querySelector('.jade-health-row-broken[data-broken-target="分布式同步协议"]'),
    { timeout: 6000 },
  )
  r.eq(fs.existsSync(ghostPath), true, 'CreateConfirm Confirm creates 分布式同步协议.ad and refreshes Vault Health')

  // 5. Missing meta -> 在 AutoBase 补齐 opens PLAN-063 AutoBase cleanly
  await page.locator('.jade-health-row-meta .jade-health-autobase-btn').first().click()
  await page.waitForSelector('.jade-base-overlay', { timeout: 4000 })
  r.check(true, 'clicking 在 AutoBase 补齐 opens PLAN-063 AutoBase overlay')
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !document.querySelector('.jade-base-overlay'), { timeout: 3000 })

  // 6. Periodic Calendar & Weekly Note via Ctrl+Shift+D
  await page.keyboard.press('Control+Shift+D')
  await page.waitForSelector('.jade-calendar-popover .jade-cal-has-note', { timeout: 4000 })
  const dottedCount = await page.locator('.jade-calendar-popover .jade-cal-has-note').count()
  r.check(dottedCount >= 2, `Periodic Calendar marks existing daily notes with emerald dots (got ${dottedCount})`)

  // Capture Dark calendar popover screenshot
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v02-calendar-popover-dark.png') })
  r.check(fs.existsSync(path.join(ARTIFACTS_DIR, 'v02-calendar-popover-dark.png')), 'captured v02-calendar-popover-dark.png')

  // Click an existing daily note date -> opens without overwriting!
  const existingDay1Path = path.join(ws, 'daily', `${existingDay1}.ad`)
  const existingDay1Before = readBytes(existingDay1Path)
  await page.locator(`.jade-cal-day[data-date="${existingDay1}"]`).click()
  await page.waitForFunction(
    (expected) => String(window.__autoJadeStore?.active_path?.value ?? window.__autoJadeStore?.active_path ?? '') === expected,
    `daily/${existingDay1}.ad`,
    { timeout: 5000 },
  )
  r.check(eqBuf(readBytes(existingDay1Path), existingDay1Before), 'clicking existing daily date opens it with ZERO overwrite')

  // Reopen Calendar & click a new day cell -> creates daily/YYYY-MM-14.ad & opens it
  await page.locator('.jade-ribbon-calendar').click()
  await page.waitForSelector(`.jade-cal-day[data-date="${clickCreateDay}"]`, { timeout: 4000 })
  await page.locator(`.jade-cal-day[data-date="${clickCreateDay}"]`).click()
  await page.waitForFunction(
    (expected) => String(window.__autoJadeStore?.active_path?.value ?? window.__autoJadeStore?.active_path ?? '') === expected,
    `daily/${clickCreateDay}.ad`,
    { timeout: 5000 },
  )
  r.eq(fs.existsSync(path.join(ws, 'daily', `${clickCreateDay}.ad`)), true, `clicking ${clickCreateDay} creates daily/${clickCreateDay}.ad`)

  // Reopen Calendar via Ribbon icon & click 本周复盘 -> creates weekly note
  await page.locator('.jade-ribbon-calendar').click()
  await page.waitForSelector('.jade-cal-weekly-btn', { timeout: 4000 })
  const weekKey = await page.locator('.jade-cal-weekly-btn').getAttribute('data-week')
  await page.locator('.jade-cal-weekly-btn').click()
  await page.waitForFunction(
    (expected) => String(window.__autoJadeStore?.active_path?.value ?? window.__autoJadeStore?.active_path ?? '') === expected,
    `daily/${weekKey}.ad`,
    { timeout: 5000 },
  )
  r.eq(fs.existsSync(path.join(ws, 'daily', `${weekKey}.ad`)), true, `clicking 本周复盘 creates daily/${weekKey}.ad`)

  // 7. Command Palette (Ctrl+Shift+P) opens Vault Health & Escape returns focus cleanly to .cm-content
  await page.keyboard.press('Control+Shift+P')
  await page.waitForSelector('.jade-cmd-palette-input', { timeout: 3000 })
  await page.locator('.jade-cmd-palette-input').fill('知识库健康巡检')
  await page.waitForSelector('.jade-cmd-item', { timeout: 2000 })
  await page.locator('.jade-cmd-item').first().click()
  await page.waitForSelector('.jade-health-overlay', { timeout: 4000 })
  r.check(true, 'Command Palette opens Vault Health Dashboard cleanly')
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !document.querySelector('.jade-health-overlay'), { timeout: 3000 })
  await page.waitForTimeout(120)
  const cmFocused = await page.evaluate(() => Boolean(document.activeElement?.closest?.('.cm-content')))
  r.eq(cmFocused, true, 'Escape closes Vault Health overlay and returns focus cleanly to .cm-content')
  r.eq(pageErrors.length, 0, 'zero uncaught pageerror exceptions')

  await ctx.close()
} finally {
  await browser.close()
  await sess.stop()
  fs.rmSync(tmpRoot, { recursive: true, force: true })
  r.finish({ wallMs: Math.round(t0() - started), prepMs: sess.prepMs })
}
