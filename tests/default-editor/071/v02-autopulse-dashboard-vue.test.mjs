// tests/default-editor/071/v02-autopulse-dashboard-vue.test.mjs
// V-02/AC-02: Headless Chromium E2E test for PLAN-071 AutoPulse Dashboard:
//   - Ctrl+Shift+U, Left Ribbon (.jade-ribbon-pulse), and Ctrl+Shift+P Command Palette opening
//   - 4 KPI cards & 365 heatmap cells rendered
//   - Hovering & clicking active heatmap day cell expands .jade-pulse-day-detail and opens doc
//   - Clicking Top Tag pill closes Pulse and opens PLAN-068 HybridSearch pre-populated with tag:<name> & executes search
//   - Clicking Top Hub opens target document
//   - XSS payload in doc title/tag safely escaped (window.__xss071 === undefined)
//   - Escape closes Pulse and returns focus cleanly to .cm-content
//   - STRICT ZERO DISK WRITES
//   - Genuine Dark & Light theme screenshots in /home/zpm/autostack/plan-artifacts/plan-071/
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { ARTIFACTS_DIR, recorder, snapshotDir, t0 } from './lib/recorder.mjs'
import { ensureVue } from './lib/session.mjs'

const CASE_ID = '071-v02-autopulse-dashboard-vue'
const r = recorder(CASE_ID)

function localYmd(deltaDays = 0) {
  const d = new Date()
  d.setDate(d.getDate() + deltaDays)
  const y = String(d.getFullYear()).padStart(4, '0')
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jade071-v02-'))
const ws = path.join(tmpRoot, 'ws')
const userDataDir = path.join(tmpRoot, 'userdata')
fs.mkdirSync(path.join(ws, 'daily'), { recursive: true })
fs.mkdirSync(path.join(ws, 'notes'), { recursive: true })
fs.mkdirSync(path.join(ws, 'projects'), { recursive: true })
fs.mkdirSync(path.join(ws, 'research'), { recursive: true })
fs.mkdirSync(userDataDir, { recursive: true })
fs.mkdirSync(ARTIFACTS_DIR, { recursive: true })

const today = localYmd(0)

// Build a vibrant multi-month writing history so the 365-day heatmap displays levels 1..4 cleanly
const dailyActivityOffsets = [
  { d: 0, extraWords: 120, links: '[[AutoOS 核心架构]] [[编译器前端设计]]' },
  { d: -1, extraWords: 90, links: '[[AutoOS 核心架构]]' },
  { d: -2, extraWords: 60, links: '[[知识图谱算法]]' },
  { d: -3, extraWords: 45, links: '[[AutoOS 核心架构]]' },
  { d: -4, extraWords: 30, links: '[[AutoPulse 指标体系]]' },
  { d: -8, extraWords: 110, links: '[[AutoOS 核心架构]] [[编译器前端设计]]' },
  { d: -9, extraWords: 75, links: '[[知识图谱算法]]' },
  { d: -10, extraWords: 50, links: '' },
  { d: -11, extraWords: 35, links: '' },
  { d: -12, extraWords: 80, links: '[[AutoOS 核心架构]]' },
  { d: -13, extraWords: 20, links: '' },
  { d: -22, extraWords: 100, links: '[[编译器前端设计]]' },
  { d: -23, extraWords: 40, links: '' },
  { d: -35, extraWords: 130, links: '[[AutoOS 核心架构]]' },
  { d: -48, extraWords: 65, links: '[[知识图谱算法]]' },
  { d: -64, extraWords: 95, links: '' },
  { d: -88, extraWords: 55, links: '' },
  { d: -115, extraWords: 115, links: '' },
  { d: -150, extraWords: 70, links: '' },
  { d: -190, extraWords: 40, links: '' },
  { d: -240, extraWords: 85, links: '' },
  { d: -300, extraWords: 30, links: '' },
]

for (const item of dailyActivityOffsets) {
  const dk = localYmd(item.d)
  const filler = '持续沉淀本地知识库工程实践与深度复盘思考。'.repeat(Math.max(1, Math.round(item.extraWords / 18)))
  fs.writeFileSync(
    path.join(ws, 'daily', `${dk}.ad`),
    [
      `# ${dk} 写作日志`,
      '',
      `${filler} ${item.links}`,
      '- [x] 完成当日复盘记录 #日报',
    ].join('\n') + '\n',
    'utf8',
  )
}

// Core Hub #1
fs.writeFileSync(
  path.join(ws, 'notes', 'AutoOS 核心架构.ad'),
  [
    '---',
    'title: AutoOS 核心架构',
    `updated: ${today}`,
    'tags:',
    '  - 架构',
    '  - AutoOS',
    '  - 设计',
    '---',
    '',
    '# AutoOS 核心架构',
    '',
    '连接 [[编译器前端设计]]、[[知识图谱算法]] 与 [[AutoPulse 指标体系]]，统筹本地优先知识引擎的读写安全边界与无损持久化能力。',
    '- [x] 完成四重安全落盘协议',
    '- [x] 完成零写盘只读分析架构',
    '- [ ] 扩展多年度对比视图 #架构',
  ].join('\n') + '\n',
  'utf8',
)

// Core Hub #2
fs.writeFileSync(
  path.join(ws, 'projects', '编译器前端设计.ad'),
  [
    '---',
    'title: 编译器前端设计',
    `updated: ${localYmd(-6)}`,
    'tags:',
    '  - 架构',
    '  - 编译器',
    '---',
    '',
    '# 编译器前端设计',
    '',
    '深入阐述 [[AutoOS 核心架构]] 下的增量词法分析、语法树构建与 [[知识图谱算法]] 联动机制。',
    '- [x] 实现 UTF-8 字节区间精准切片',
    '- [ ] 优化大文档增量解析性能',
  ].join('\n') + '\n',
  'utf8',
)

// Research doc with XSS payload in title & tag (must be strictly escaped!)
fs.writeFileSync(
  path.join(ws, 'research', '知识图谱算法.md'),
  [
    '---',
    'title: "知识图谱中心度 <img src=x onerror=\\"window.__xss071=1\\">"',
    `date: ${localYmd(-16)}`,
    'tags:',
    '  - 图谱',
    '  - 架构',
    '  - "<script>window.__xss071=2</script>"',
    '---',
    '',
    '# 知识图谱算法',
    '',
    '基于 [[AutoOS 核心架构]] 计算入链、出链与综合中心度排序，支持局部星图与全景统计洞察。',
    '- [x] 验证度中心性排序',
  ].join('\n') + '\n',
  'utf8',
)

// Root doc
fs.writeFileSync(
  path.join(ws, 'AutoPulse 指标体系.md'),
  [
    '---',
    'title: AutoPulse 指标体系',
    `updated: ${localYmd(-20)}`,
    'tags:',
    '  - 设计',
    '  - AutoOS',
    '---',
    '',
    '# AutoPulse 指标体系',
    '',
    '定义 365 天写作热力图、连续写作天数与 [[AutoOS 核心架构]] 核心枢纽度量口径。',
    '- [x] 核对热力图色阶分段',
  ].join('\n') + '\n',
  'utf8',
)

function snapshotUserDocs(root) {
  const full = JSON.parse(snapshotDir(root))
  const filtered = {}
  for (const [k, v] of Object.entries(full)) {
    if (k === '.auto-jade' || k.startsWith('.auto-jade/')) continue
    filtered[k] = v
  }
  return JSON.stringify(filtered)
}

const wsUserSnapBefore = snapshotUserDocs(ws)

const session = await ensureVue('v02', {
  ws,
  backEnv: { AUTO_JADE_USER_DATA_DIR: userDataDir },
})

const browser = await chromium.launch({ headless: true })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const start = t0()

try {
  await page.goto(session.url, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.jade-ribbon-pulse', { timeout: 10000 })

  // Open an initial doc so editor & .cm-content are mounted cleanly
  await page.evaluate(async () => {
    const app = window.__autoJadeApp
    const st = window.__autoJadeStore
    app?.OpenLink?.('AutoPulse 指标体系.md')
    for (let i = 0; i < 60; i++) {
      if ((st?.active_path?.value ?? st?.active_path) === 'AutoPulse 指标体系.md') break
      await new Promise((res) => setTimeout(res, 25))
    }
  })
  await page.waitForSelector('.cm-content', { timeout: 6000 })
  await page.waitForTimeout(150)
  const wsFullSnapBeforePulse = snapshotDir(ws)
  r.check(true, 'initial document loaded with .cm-content mounted')

  // 1. Open via Ctrl+Shift+U
  await page.keyboard.press('Control+Shift+U')
  await page.waitForSelector('.jade-pulse-overlay .jade-pulse-heatmap .jade-pulse-cell', { timeout: 6000 })
  r.check(await page.locator('.jade-pulse-overlay').isVisible(), 'Ctrl+Shift+U opens .jade-pulse-overlay')

  // Verify 4 KPI cards, 365 heatmap cells, folders, tags, and hubs rendered
  r.eq(await page.locator('.jade-pulse-kpi-card').count(), 4, 'renders 4 KPI cards')
  r.eq(await page.locator('.jade-pulse-heatmap .jade-pulse-cell').count(), 365, 'renders exactly 365 heatmap cells')
  r.eq(await page.locator('.jade-pulse-folder-row').count(), 5, 'renders 5 folder distribution bars')
  r.check((await page.locator('.jade-pulse-tag-pill').count()) >= 6, 'renders Top Tag pills')
  r.check((await page.locator('.jade-pulse-hub-row').count()) >= 4, 'renders Top Hubs list')

  const docsKpi = await page.locator('.jade-pulse-kpi-card[data-kpi="docs"]').innerText()
  const wordsKpi = await page.locator('.jade-pulse-kpi-card[data-kpi="words"]').innerText()
  const streakKpi = await page.locator('.jade-pulse-kpi-card[data-kpi="streak"]').innerText()
  const netKpi = await page.locator('.jade-pulse-kpi-card[data-kpi="network"]').innerText()
  r.check(docsKpi.includes('26'), '总文档数 KPI shows 26', docsKpi)
  r.check(wordsKpi.includes('2,'), '累计字数 KPI shows formatted total words', wordsKpi)
  r.check(streakKpi.includes('5 天') && streakKpi.includes('最长 6 天'), '连续写作 KPI shows current 5天 / longest 6天', streakKpi)
  r.check(netKpi.includes('20 链接') && netKpi.includes('待办完成率'), '知识网络 KPI shows links and task completion %', netKpi)

  // Verify zero overflow on tag pills and heatmap right edge
  const tagNoOverflow = await page.evaluate(() => {
    const card = document.querySelector('.jade-pulse-tags-card')
    if (!card) return false
    const cr = card.getBoundingClientRect()
    return Array.from(card.querySelectorAll('.jade-pulse-tag-pill')).every((el) => {
      const r2 = el.getBoundingClientRect()
      return r2.right <= cr.right + 1
    })
  })
  r.eq(tagNoOverflow, true, 'all tag pills stay strictly inside .jade-pulse-tags-card bounds')

  // Verify XSS escaping
  r.eq(await page.evaluate(() => window.__xss071), undefined, 'XSS payload in doc title & tag strictly escaped')

  // Verify hover tooltip readout
  const todayCell = page.locator(`.jade-pulse-cell[data-date="${today}"]`)
  await todayCell.hover()
  const tipText = await page.locator('.jade-pulse-hover-tip').innerText()
  r.check(tipText.includes(today) && tipText.includes('2 篇'), 'hovering today cell updates tooltip with date & doc count', tipText)

  // 2. Click active heatmap day cell (today) -> expands .jade-pulse-day-detail
  await todayCell.click()
  await page.waitForSelector('.jade-pulse-day-detail .jade-pulse-day-doc-btn', { timeout: 4000 })
  const detailText = await page.locator('.jade-pulse-day-detail').innerText()
  r.check(detailText.includes(today) && detailText.includes('AutoOS 核心架构'), '.jade-pulse-day-detail lists active docs for clicked day', detailText)

  // Verify Refresh button works cleanly and causes ZERO disk writes (not even .auto-jade!)
  await page.click('.jade-pulse-refresh-btn')
  await page.waitForSelector('.jade-pulse-overlay .jade-pulse-heatmap .jade-pulse-cell', { timeout: 5000 })
  r.eq(snapshotDir(ws), wsFullSnapBeforePulse, 'AutoPulse open/hover/click/refresh performs STRICT ZERO DISK WRITES (entire workspace incl. .auto-jade)')

  // 3. Capture genuine Dark & Light screenshots (with day-detail expanded!)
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
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v01-autopulse-dark.png') })

  await ensureTheme(false)
  r.eq(await page.evaluate(() => document.documentElement.classList.contains('dark')), false, 'Light theme verified before screenshot')
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v01-autopulse-light.png') })

  await ensureTheme(true)

  // 4. Click a document inside .jade-pulse-day-detail -> opens doc & closes overlay
  await page.locator(`.jade-pulse-day-doc-btn[data-open-path="daily/${today}.ad"]`).click()
  await page.waitForFunction(() => !document.querySelector('.jade-pulse-overlay'), { timeout: 5000 })
  await page.waitForFunction(
    (p) => (window.__autoJadeStore?.active_path?.value ?? window.__autoJadeStore?.active_path) === p,
    `daily/${today}.ad`,
    { timeout: 5000 },
  )
  r.check(true, 'clicking doc in .jade-pulse-day-detail closes Pulse and opens target doc')

  // 5. Re-open via Left Ribbon (.jade-ribbon-pulse)
  await page.click('.jade-ribbon-pulse')
  await page.waitForSelector('.jade-pulse-overlay .jade-pulse-tag-pill', { timeout: 5000 })
  r.check(await page.locator('.jade-pulse-overlay').isVisible(), 'Ribbon .jade-ribbon-pulse opens .jade-pulse-overlay')

  // 6. Click Top Tag pill ("架构") -> closes Pulse and opens PLAN-068 HybridSearch with tag:架构 & executes search
  await page.locator('.jade-pulse-tag-pill[data-tag="架构"]').click()
  await page.waitForFunction(() => !document.querySelector('.jade-pulse-overlay'), { timeout: 5000 })
  await page.waitForSelector('.jade-hybrid-modal .jade-hs-results .jade-hs-card', { timeout: 6000 })
  const hsQueryVal = await page.locator('.jade-hs-query-input').inputValue()
  const hsCards = await page.locator('.jade-hybrid-modal .jade-hs-card').count()
  r.eq(hsQueryVal, 'tag:架构', 'clicking Top Tag pill pre-populates HybridSearch with tag:架构')
  r.check(hsCards >= 3, 'HybridSearch automatically executes tag:架构 search and returns matching docs', hsCards)

  // Close HybridSearch via Escape
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !document.querySelector('.jade-hybrid-modal'), { timeout: 5000 })
  r.check(true, 'Escape closes HybridSearch modal cleanly')

  // 7. Open via Ctrl+Shift+P Command Palette
  await page.keyboard.press('Control+Shift+P')
  await page.waitForSelector('.jade-cmd-palette-input', { timeout: 5000 })
  await page.fill('.jade-cmd-palette-input', '打开写作热力图与知识仪表盘 (AutoPulse)')
  await page.waitForSelector('.jade-cmd-item', { timeout: 4000 })
  await page.locator('.jade-cmd-item').first().click()
  await page.waitForSelector('.jade-pulse-overlay .jade-pulse-hub-row', { timeout: 5000 })
  r.check(await page.locator('.jade-pulse-overlay').isVisible(), 'Ctrl+Shift+P Command Palette opens AutoPulse overlay')

  // 8. Click Top Hub row -> closes Pulse and opens hub doc (notes/AutoOS 核心架构.ad)
  const topHub = page.locator('.jade-pulse-hub-row').first()
  const topHubPath = await topHub.getAttribute('data-open-path')
  const topHubText = await topHub.innerText()
  r.eq(topHubPath, 'notes/AutoOS 核心架构.ad', 'Top Hub #1 is notes/AutoOS 核心架构.ad')
  r.check(topHubText.includes('入 ') && topHubText.includes('出 ') && topHubText.includes('度 '), 'Top Hub row displays in/out/degree badges', topHubText)
  await topHub.click()
  await page.waitForFunction(() => !document.querySelector('.jade-pulse-overlay'), { timeout: 5000 })
  await page.waitForFunction(
    (p) => (window.__autoJadeStore?.active_path?.value ?? window.__autoJadeStore?.active_path) === p,
    'notes/AutoOS 核心架构.ad',
    { timeout: 5000 },
  )
  r.check(true, 'clicking Top Hub row closes Pulse and opens target hub document')

  // 9. Re-open via Ctrl+Shift+U and close via Escape -> returns focus cleanly to .cm-content
  await page.keyboard.press('Control+Shift+U')
  await page.waitForSelector('.jade-pulse-overlay .jade-pulse-heatmap', { timeout: 5000 })
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !document.querySelector('.jade-pulse-overlay'), { timeout: 5000 })
  await page.waitForFunction(
    () => Boolean(document.activeElement && document.activeElement.closest?.('.cm-content')),
    { timeout: 5000 },
  )
  r.check(true, 'Escape closes .jade-pulse-overlay and returns focus cleanly to .cm-content')

  // Final XSS & zero-disk-write verification
  r.eq(await page.evaluate(() => window.__xss071), undefined, 'window.__xss071 remains undefined after all interactions')
} finally {
  await browser.close()
  await session.stop()
}

// Check STRICT ZERO DISK WRITES on all user documents across the entire E2E session
r.eq(snapshotUserDocs(ws), wsUserSnapBefore, 'entire AutoPulse E2E session performs STRICT ZERO WRITES to all user docs')
fs.rmSync(tmpRoot, { recursive: true, force: true })

const out = r.done(Math.round(t0() - start))
if (!out.ok) process.exit(1)
