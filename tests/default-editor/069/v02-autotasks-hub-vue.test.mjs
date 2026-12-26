// tests/default-editor/069/v02-autotasks-hub-vue.test.mjs
// V-02/AC-02: Headless Chromium E2E test for PLAN-069 AutoTasks Global Checklist Hub:
//   - Ctrl+Shift+L, Ribbon (.jade-ribbon-tasks), and Ctrl+Shift+P Command Palette opening
//   - KPI pills & all 6 filter tabs (全部待办 / 今日到期 / 已逾期 / 高优先级 / 按文档分组 / 已完成) + search
//   - Dirty-Tab Auto-Protection on checkbox (.jade-task-dirty-badge, disabled, ZERO disk writes)
//   - Exact 1-byte in-place checkbox toggle on clean open tab -> BaseSyncCleanTab (dirty === false),
//     exact 1-byte disk diff, survives reload, shows "已同步 1 字节" badge
//   - Quick-Add creating/appending to today's note + dirty-tab guard on today's note (.jade-tasks-dirty-guard)
//   - Clicking source link (filename:line ↗) closes overlay & jumps to exact target line
//   - XSS payload strictly escaped
//   - Escape closes overlay & returns focus cleanly to .cm-content
//   - Captures genuine Dark & Light screenshots in /home/zpm/autostack/plan-artifacts/plan-069/
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { ARTIFACTS_DIR, diffByteOffsets, eqBuf, readBytes, recorder, t0 } from './lib/recorder.mjs'
import { ensureVue } from './lib/session.mjs'

const CASE_ID = '069-v02-autotasks-hub-vue'
const r = recorder(CASE_ID)

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jade069-v02-'))
const ws = path.join(tmpRoot, 'ws')
const userDataDir = path.join(tmpRoot, 'userdata')
fs.mkdirSync(path.join(ws, 'notes'), { recursive: true })
fs.mkdirSync(path.join(ws, 'daily'), { recursive: true })
fs.mkdirSync(userDataDir, { recursive: true })
fs.mkdirSync(ARTIFACTS_DIR, { recursive: true })

function localYmd(deltaDays = 0) {
  const d = new Date()
  d.setDate(d.getDate() + deltaDays)
  const y = String(d.getFullYear()).padStart(4, '0')
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}
const todayStr = localYmd(0)
const yesterdayStr = localYmd(-1)

// Doc 1: Overdue P0 task + XSS payload task
const archPath = path.join(ws, 'notes', '架构设计.ad')
const archOrig = [
  '---',
  'title: 架构设计',
  '---',
  '',
  '# 架构设计',
  '',
  `- [ ] 完成 PLAN-068 跨文件替换压测 📅 ${yesterdayStr} P0 #架构`,
  '- [ ] 防注入安全检查 <img src=x onerror="window.__xss069=1"> P2 #安全',
  '',
].join('\n')
fs.writeFileSync(archPath, archOrig, 'utf8')

// Doc 2: Clean open tab (will be opened clean and toggled in-place via 1-byte writeback!)
const specPath = path.join(ws, 'notes', '核心规范.ad')
const specOrig = [
  '---',
  'title: 核心规范',
  '---',
  '',
  '# 核心规范',
  '',
  `- [ ] 核对 AutoOS ACS 能力契约文档 📅 ${todayStr} P1 #规范`,
  `- [ ] 清理临时工作树与归档评审报告 #运维`,
  '',
].join('\n')
const specOrigBuf = Buffer.from(specOrig, 'utf8')
fs.writeFileSync(specPath, specOrigBuf)

// Doc 3: Dirty open tab (will be opened and dirtied -> checkbox disabled & amber badge, ZERO disk writes!)
const kernelPath = path.join(ws, 'notes', '编辑器内核.ad')
const kernelOrig = [
  '---',
  'title: 编辑器内核',
  '---',
  '',
  '# 编辑器内核',
  '',
  '- [ ] 验证工作区脏标签页只读保护策略 P1 #内核',
  '',
].join('\n')
const kernelOrigBuf = Buffer.from(kernelOrig, 'utf8')
fs.writeFileSync(kernelPath, kernelOrigBuf)

// Doc 4: Existing today's daily note with a completed task
const dailyPath = path.join(ws, 'daily', `${todayStr}.ad`)
const dailyOrig = [
  '---',
  `title: ${todayStr}`,
  '---',
  '',
  `# ${todayStr}`,
  '',
  '- [x] 整理 PLAN-069 技术评审纪要 #日报',
  '',
].join('\n')
fs.writeFileSync(dailyPath, dailyOrig, 'utf8')

const session = await ensureVue('v02', {
  ws,
  backEnv: { AUTO_JADE_USER_DATA_DIR: userDataDir },
})

const browser = await chromium.launch({ headless: true })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const start = t0()

try {
  await page.goto(session.url, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.jade-ribbon-tasks', { timeout: 10000 })

  // Prepare open clean tab (notes/核心规范.ad) + open dirty tab (notes/编辑器内核.ad)
  await page.evaluate(async () => {
    const app = window.__autoJadeApp
    const st = window.__autoJadeStore
    const waitActive = async (target) => {
      for (let i = 0; i < 60; i++) {
        if ((st?.active_path?.value ?? st?.active_path) === target) return
        await new Promise((res) => setTimeout(res, 25))
      }
    }
    app?.OpenLink?.('notes/核心规范.ad')
    await waitActive('notes/核心规范.ad')
    app?.OpenLink?.('notes/编辑器内核.ad')
    await waitActive('notes/编辑器内核.ad')
    const cur = String(st?.active_body?.value ?? st?.active_body ?? '')
    st?.SrcEdit?.(cur + '\n// 未保存草稿')
  })
  await page.waitForFunction(
    () => {
      const st = window.__autoJadeStore
      const tabs = st?.tabs?.value ?? st?.tabs ?? []
      return (
        tabs.some((t) => t.path === 'notes/核心规范.ad' && !Boolean(t.dirty)) &&
        tabs.some((t) => t.path === 'notes/编辑器内核.ad' && Boolean(t.dirty))
      )
    },
    { timeout: 5000 },
  )
  r.check(true, 'prepared clean open tab (notes/核心规范.ad) and dirty open tab (notes/编辑器内核.ad)')

  // 1. Open via Ctrl+Shift+L
  await page.keyboard.press('Control+Shift+L')
  await page.waitForSelector('.jade-tasks-overlay .jade-task-row', { timeout: 6000 })
  r.check(await page.locator('.jade-tasks-overlay').isVisible(), 'Ctrl+Shift+L opens .jade-tasks-overlay')

  // Verify XSS escaping
  r.eq(await page.evaluate(() => window.__xss069), undefined, 'task text strictly escapes HTML/XSS payload')

  // Verify KPI pills (5 open, 1 today, 1 overdue, 1 done of 6 total -> 17%)
  const kpiOpen = await page.locator('.jade-tasks-kpi-open').innerText()
  const kpiToday = await page.locator('.jade-tasks-kpi-today').innerText()
  const kpiOverdue = await page.locator('.jade-tasks-kpi-overdue').innerText()
  const kpiRate = await page.locator('.jade-tasks-kpi-rate').innerText()
  r.check(kpiOpen.includes('5'), 'KPI displays 待办 5', kpiOpen)
  r.check(kpiToday.includes('1'), 'KPI displays 今日到期 1', kpiToday)
  r.check(kpiOverdue.includes('1'), 'KPI displays 已逾期 1', kpiOverdue)
  r.check(kpiRate.includes('17%'), 'KPI displays 完成率 17%', kpiRate)

  // Verify Dirty-Tab Auto-Protection on notes/编辑器内核.ad
  const dirtyRow = page.locator('.jade-task-row[data-path="notes/编辑器内核.ad"]')
  const dirtyBtn = dirtyRow.locator('.jade-task-check-btn')
  r.eq(await dirtyBtn.isDisabled(), true, 'dirty-tab task checkbox is disabled')
  const dirtyBadge = await dirtyRow.locator('.jade-task-dirty-badge').innerText()
  r.check(dirtyBadge.includes('文档有未保存修改'), 'dirty-tab row shows amber .jade-task-dirty-badge', dirtyBadge)

  // Verify 6 filter tabs + search
  await page.click('.jade-tasks-tab[data-tab="today"]')
  r.eq(await page.locator('.jade-task-row').count(), 1, '今日到期 filter shows 1 task')

  await page.click('.jade-tasks-tab[data-tab="overdue"]')
  r.eq(await page.locator('.jade-task-row').count(), 1, '已逾期 filter shows 1 task')

  await page.click('.jade-tasks-tab[data-tab="high"]')
  r.eq(await page.locator('.jade-task-row').count(), 1, '高优先级 (P0) filter shows 1 task')

  await page.click('.jade-tasks-tab[data-tab="grouped"]')
  r.check((await page.locator('.jade-tasks-group').count()) >= 3, '按文档分组 renders grouped document sections')

  await page.click('.jade-tasks-tab[data-tab="done"]')
  r.eq(await page.locator('.jade-task-row').count(), 1, '已完成 filter shows 1 completed task')

  await page.click('.jade-tasks-tab[data-tab="all"]')
  await page.fill('.jade-tasks-search-input', 'AutoOS')
  r.eq(await page.locator('.jade-task-row').count(), 1, 'search input filters tasks live')
  await page.fill('.jade-tasks-search-input', '')
  r.eq(await page.locator('.jade-task-row').count(), 5, 'clearing search restores all 5 open tasks')

  // 2. Exact 1-byte in-place checkbox toggle on clean open tab (notes/核心规范.ad line 8)
  const toggleTargetRow = page.locator('.jade-task-row[data-path="notes/核心规范.ad"][data-line="8"]')
  await toggleTargetRow.locator('.jade-task-check-btn').click()
  await page.waitForSelector('.jade-tasks-toast', { timeout: 5000 })
  const toastTxt = await page.locator('.jade-tasks-toast').innerText()
  r.check(toastTxt.includes('已同步 1 字节'), 'clean toggle displays 已同步 1 字节 feedback', toastTxt)

  // Verify EXACT 1-byte diff on disk!
  const specAfterBuf = readBytes(specPath)
  const diffs = diffByteOffsets(specOrigBuf, specAfterBuf)
  r.eq(specAfterBuf.length, specOrigBuf.length, 'toggled file length unchanged on disk')
  r.eq(diffs.length, 1, 'toggled file changed by EXACTLY 1 BYTE on disk', diffs)
  r.check(diffs.length === 1 && diffs[0].before === 0x20 && diffs[0].after === 0x78, 'exact byte changed 0x20 -> 0x78')

  // Verify clean open tab synced via BaseSyncCleanTab with dirty === false (ZERO false dirty!)
  const cleanTabState = await page.evaluate(() => {
    const st = window.__autoJadeStore
    const tabs = st?.tabs?.value ?? st?.tabs ?? []
    const tb = tabs.find((t) => t.path === 'notes/核心规范.ad')
    return tb ? { dirty: Boolean(tb.dirty), body: String(tb.body ?? '') } : null
  })
  r.eq(cleanTabState?.dirty, false, 'clean open tab stays dirty === false after BaseSyncCleanTab sync')
  r.check(
    cleanTabState?.body?.includes('- [x] 清理临时工作树与归档评审报告'),
    'clean open tab body synced with toggled [x] marker',
  )
  // Verify dirty file still ZERO disk writes
  r.check(eqBuf(readBytes(kernelPath), kernelOrigBuf), 'dirty open tab file has ZERO disk writes')

  // 3. Capture genuine Dark & Light theme screenshots (showing overdue P0, today P1, dirty lock, KPI pills & toast!)
  const ensureTheme = async (wantDark) => {
    const isDark = await page.evaluate(() => document.documentElement.classList.contains('dark'))
    if (isDark !== wantDark) {
      await page.evaluate(() => window.__autoJadeApp?.ActToggleTheme?.())
      await page.waitForFunction((w) => document.documentElement.classList.contains('dark') === w, wantDark, { timeout: 3000 })
      await page.waitForTimeout(140)
    }
  }
  await ensureTheme(true)
  r.eq(await page.evaluate(() => document.documentElement.classList.contains('dark')), true, 'Dark theme verified before screenshot')
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v01-autotasks-dark.png') })
  await ensureTheme(false)
  r.eq(await page.evaluate(() => document.documentElement.classList.contains('dark')), false, 'Light theme verified before screenshot')
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v01-autotasks-light.png') })
  await ensureTheme(true)

  // 4. Quick-Add appends cleanly to today's note (daily/<today>.ad)
  await page.fill('.jade-tasks-quick-input', '补充 PLAN-069 视觉验收说明')
  await page.selectOption('.jade-tasks-quick-due', 'today')
  await page.selectOption('.jade-tasks-quick-prio', 'P1')
  await page.click('.jade-tasks-quick-submit')
  await page.waitForSelector('.jade-task-row[data-path="daily/' + todayStr + '.ad"]', { timeout: 5000 })
  const dailyAfterAdd = fs.readFileSync(dailyPath, 'utf8')
  r.check(
    dailyAfterAdd.includes(`- [ ] 补充 PLAN-069 视觉验收说明 📅 ${todayStr} P1`),
    'Quick-Add appended formatted task line to today daily note',
  )

  // 5. Dirty-tab guard on Quick-Add when today's daily note is open & dirty (ZERO writes!)
  await page.evaluate(async (dp) => {
    const app = window.__autoJadeApp
    const st = window.__autoJadeStore
    app?.OpenLink?.(dp)
    for (let i = 0; i < 60; i++) {
      if ((st?.active_path?.value ?? st?.active_path) === dp) break
      await new Promise((res) => setTimeout(res, 25))
    }
    const cur = String(st?.active_body?.value ?? st?.active_body ?? '')
    st?.SrcEdit?.(cur + '\n// 今日笔记未保存草稿')
  }, `daily/${todayStr}.ad`)
  await page.waitForFunction(
    (dp) => {
      const tabs = window.__autoJadeStore?.tabs?.value ?? window.__autoJadeStore?.tabs ?? []
      return tabs.some((t) => t.path === dp && Boolean(t.dirty))
    },
    `daily/${todayStr}.ad`,
    { timeout: 5000 },
  )
  const dailyBeforeDirtyGuard = readBytes(dailyPath)
  await page.fill('.jade-tasks-quick-input', '绝不能覆盖脏今日笔记')
  await page.click('.jade-tasks-quick-submit')
  await page.waitForSelector('.jade-tasks-dirty-guard', { timeout: 4000 })
  r.check(eqBuf(readBytes(dailyPath), dailyBeforeDirtyGuard), 'Quick-Add dirty-tab guard refuses write with ZERO disk writes')

  // 6. Click source link (架构设计.ad:7 ↗) -> closes overlay & jumps to exact line 7
  const jumpBtn = page.locator('.jade-task-row[data-path="notes/架构设计.ad"][data-line="7"] .jade-task-source-btn')
  await jumpBtn.click()
  await page.waitForFunction(() => !document.querySelector('.jade-tasks-overlay'), { timeout: 5000 })
  await page.waitForFunction(
    () => {
      const st = window.__autoJadeStore
      return (st?.active_path?.value ?? st?.active_path) === 'notes/架构设计.ad' &&
        Number(st?.cursor_line?.value ?? st?.cursor_line ?? 0) === 7
    },
    { timeout: 5000 },
  )
  r.check(true, 'clicking filename:line ↗ closes overlay and jumps straight to exact line 7')

  // 7. Open via Ribbon icon & close via Escape returning focus to .cm-content
  await page.click('.jade-ribbon-tasks')
  await page.waitForSelector('.jade-tasks-overlay .jade-task-row', { timeout: 5000 })
  r.check(await page.locator('.jade-tasks-overlay').isVisible(), 'Ribbon .jade-ribbon-tasks opens .jade-tasks-overlay')

  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !document.querySelector('.jade-tasks-overlay'), { timeout: 5000 })
  await page.waitForFunction(
    () => Boolean(document.activeElement && document.activeElement.closest?.('.cm-content')),
    { timeout: 5000 },
  )
  r.check(true, 'Escape closes .jade-tasks-overlay and returns focus cleanly to .cm-content')

  // 8. Open via Ctrl+Shift+P Command Palette ("打开 AutoTasks 全局待办任务")
  await page.keyboard.press('Control+Shift+P')
  await page.waitForSelector('.jade-cmd-palette-input', { timeout: 5000 })
  await page.fill('.jade-cmd-palette-input', '打开 AutoTasks 全局待办任务')
  await page.waitForSelector('.jade-cmd-item', { timeout: 4000 })
  await page.locator('.jade-cmd-item').first().click()
  await page.waitForSelector('.jade-tasks-overlay', { timeout: 5000 })
  r.check(await page.locator('.jade-tasks-overlay').isVisible(), 'Ctrl+Shift+P Command Palette opens AutoTasks overlay')

  // 9. Full page reload confirms 1-byte toggle persisted cleanly
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.jade-ribbon-tasks', { timeout: 10000 })
  await page.keyboard.press('Control+Shift+L')
  await page.waitForSelector('.jade-tasks-overlay .jade-tasks-tab[data-tab="done"]', { timeout: 6000 })
  await page.click('.jade-tasks-tab[data-tab="done"]')
  await page.waitForSelector('.jade-task-row[data-path="notes/核心规范.ad"][data-line="8"]', { timeout: 5000 })
  r.check(true, '1-byte toggled task persists as completed after full page reload')
} finally {
  await browser.close()
  await session.stop()
  fs.rmSync(tmpRoot, { recursive: true, force: true })
}

const out = r.done(Math.round(t0() - start))
if (!out.ok) process.exit(1)
