// tests/default-editor/076/v02-autoquery-live-vue.test.mjs
// V-02/AC-02: Headless Chromium E2E test for PLAN-076 AutoQuery Live Embedded Queries & No-Code Builder:
//   1. Opens a dashboard note containing valid ```autoquery blocks (table & tasks) plus an invalid syntax block,
//      switches to Reading Mode -> auto-hydrates interactive AutoQuery Live Cards with KPI strip, sortable table,
//      status pills, progress bars, clickable doc link & clickable task-line jump (ZERO source mutation / dirty!)
//   2. Captures genuine Dark Embedded Live View screenshot (v02-autoquery-embed-dark.png)
//   3. Verifies amber diagnostic card for syntax error block & strict XSS escaping (window.__xss076 === undefined)
//   4. Opens No-Code Visual AutoQuery Builder via Ctrl+Shift+X, Ribbon (.jade-ribbon-autoquery), & Command Palette
//   5. Verifies focus & keystroke isolation (.cm-content blurred, .jade-query-shell focused)
//   6. Adjusts visual form (Folder Scope, Filter Chips, View Type) -> live DSL & right preview update in real time
//   7. Captures genuine Dark & Light Builder screenshots (v01-autoquery-dark.png & v01-autoquery-light.png)
//   8. Verifies Copy DSL block, Read-Only insert guard (blocked with amber notice, zero writes),
//      Source mode single-step Ctrl+Z undo insertion, overlay mutual exclusion (AutoCite <-> AutoQuery),
//      and Escape returning focus cleanly to .cm-content
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { ARTIFACTS_DIR, recorder, sha256, t0 } from './lib/recorder.mjs'
import { ensureVue } from './lib/session.mjs'

const CASE_ID = '076-v02-autoquery-live-vue'
const r = recorder(CASE_ID)

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jade076-v02-'))
const ws = path.join(tmpRoot, 'ws')
const userDataDir = path.join(tmpRoot, 'userdata')

fs.mkdirSync(path.join(ws, 'projects'), { recursive: true })
fs.mkdirSync(userDataDir, { recursive: true })
fs.mkdirSync(ARTIFACTS_DIR, { recursive: true })

// Rich fixture matching PLAN-076 UI mockup
fs.writeFileSync(
  path.join(ws, 'projects', 'q4-engine.ad'),
  [
    '---',
    'title: "Q4 核心算法引擎迭代方案"',
    'status: in-progress',
    'priority: high',
    'tags: [pkm, core]',
    'score: 94',
    'updated: 2026-12-22',
    '---',
    '# Q4 核心算法引擎迭代方案',
    '',
    '本文汇总 Q4 核心算法迭代目标与关键里程碑。',
    '- [x] 完成查询语法解析器 #pkm',
    '- [x] 实现只读索引扫描',
    '- [ ] 完成大仓库压测 P0 📅 2026-12-30',
    ...Array.from({ length: 60 }, (_, idx) => `第 ${idx + 1} 段长文档滚动定位验证正文，用于确保任务行号跳转真实滚动编辑器视口。`),
    '- [ ] 第 75 行深层性能回归检查 P1 #pkm',
  ].join('\n') + '\n',
  'utf8',
)

fs.writeFileSync(
  path.join(ws, 'projects', 'query-arch.ad'),
  [
    '---',
    'title: "知识库多维查询组件架构"',
    'status: in-progress',
    'priority: high',
    'tags: [core]',
    'score: 88',
    'updated: 2026-12-20',
    '---',
    '# 知识库多维查询组件架构',
    '',
    '统一内嵌活视图与无代码查询构建器渲染管线。',
    '- [x] 表格排序与状态胶囊',
    '- [x] KPI 指标汇总条',
    '- [x] 任务行号直达跳转',
    '- [ ] 响应式窄屏微调',
  ].join('\n') + '\n',
  'utf8',
)

fs.writeFileSync(
  path.join(ws, 'projects', 'dsl-spec.ad'),
  [
    '---',
    'title: "AutoQuery DSL 语法规范"',
    'status: review',
    'priority: medium',
    'tags: [core]',
    'score: 82',
    'updated: 2026-12-18',
    '---',
    '# AutoQuery DSL 语法规范',
    '',
    '声明式纯文本查询语言契约。',
    '- [x] 定义 where 条件算子',
    '- [ ] 评审数值聚合边界',
  ].join('\n') + '\n',
  'utf8',
)

fs.writeFileSync(
  path.join(ws, 'projects', 'xss-probe.ad'),
  [
    '---',
    'title: "XSS <img src=x onerror=\\"window.__xss076=1\\"> Probe"',
    'status: done',
    'priority: high',
    'tags: [pkm]',
    'score: 79',
    'updated: 2026-12-16',
    '---',
    '# XSS Probe',
    '',
    '- [x] 已完成安全校验',
  ].join('\n') + '\n',
  'utf8',
)

const dashboardContent = [
  '# 2026 Q4 研发项目总览',
  '',
  '本期文档汇总了 2026 Q4 核心研发项目的所有动态与开发追踪。以下通过 AutoQuery 块实时同步知识库文档与任务进度：',
  '',
  '```autoquery',
  'view: table',
  'from: projects/',
  'fields: title, status, priority, tags, tasks',
  'sort: updated desc',
  '```',
  '',
  '## 待办追踪（任务活视图）',
  '',
  '```autoquery',
  'view: tasks',
  'from: projects/',
  'where: tag=#pkm',
  '```',
  '',
  '## 语法诊断测试块',
  '',
  '```autoquery',
  'view: invalid_view_type',
  'from: ../etc',
  '```',
].join('\n') + '\n'
fs.writeFileSync(path.join(ws, 'dashboard.ad'), dashboardContent, 'utf8')
const dashboardSha0 = sha256(fs.readFileSync(path.join(ws, 'dashboard.ad')))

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
  await page.waitForSelector('.jade-ribbon-autoquery', { timeout: 10000 })
  await page.waitForFunction(() => Boolean(window.__autoJadeApp && window.__autoJadeStore), undefined, { timeout: 8000 })

  // Ensure Dark theme initially
  const isDarkInit = await page.evaluate(() => document.documentElement.classList.contains('dark'))
  if (!isDarkInit) {
    await page.evaluate(() => window.__autoJadeApp?.ActToggleTheme?.())
    await page.waitForFunction(() => document.documentElement.classList.contains('dark'), undefined, { timeout: 4000 })
  }

  // Open dashboard.ad and switch to Reading Mode to verify embedded ```autoquery live hydration
  await page.evaluate(async () => {
    const app = window.__autoJadeApp
    const st = window.__autoJadeStore
    app?.OpenLink?.('dashboard.ad')
    for (let i = 0; i < 60; i++) {
      if ((st?.active_path?.value ?? st?.active_path) === 'dashboard.ad') break
      await new Promise((res) => setTimeout(res, 25))
    }
    app?.ActModeRead?.()
  })
  await page.waitForSelector('.jade-read-inner', { timeout: 6000 })
  await page.waitForSelector('.jade-aq-embed-host .jade-aq-card[data-aq-view="table"]', { timeout: 6000 })
  await page.waitForSelector('.jade-aq-embed-host .jade-aq-card[data-aq-view="tasks"]', { timeout: 6000 })
  await page.waitForSelector('.jade-aq-embed-host .jade-aq-diag-card', { timeout: 6000 })

  // 1. Verify embedded hydration: KPI strip, table rows, XSS safety, zero source mutation
  const embedState = await page.evaluate(() => {
    const tableCard = document.querySelector('.jade-aq-embed-host .jade-aq-card[data-aq-view="table"]')
    const diagCard = document.querySelector('.jade-aq-embed-host .jade-aq-diag-card')
    const st = window.__autoJadeStore
    return {
      badge: tableCard?.querySelector('.jade-aq-live-badge')?.textContent?.trim() || '',
      kpiCount: tableCard?.querySelectorAll('.jade-aq-kpi-box')?.length || 0,
      rowCount: tableCard?.querySelectorAll('tbody tr')?.length || 0,
      firstTitle: tableCard?.querySelector('tbody tr .jade-aq-doc-link')?.textContent?.trim() || '',
      hasDiag: Boolean(diagCard),
      diagText: diagCard?.textContent || '',
      xssFlag: window.__xss076,
      dirty: Boolean(st?.active_dirty?.value ?? st?.active_dirty),
      isDark: document.documentElement.classList.contains('dark'),
    }
  })
  r.check(embedState.badge.includes('AutoQuery') && embedState.badge.includes('4 篇文档'), 'Embedded live card renders AutoQuery live badge with 4 docs', { badge: embedState.badge })
  r.eq(embedState.kpiCount, 4, 'Embedded live card renders 4-card KPI strip')
  r.eq(embedState.rowCount, 4, 'Embedded table renders all 4 project documents')
  r.eq(embedState.firstTitle, 'Q4 核心算法引擎迭代方案', 'Embedded table respects sort: updated desc')
  r.eq(embedState.hasDiag, true, 'Invalid ```autoquery block renders amber diagnostic card')
  r.check(embedState.diagText.includes('在构建器中修复'), 'Diagnostic card includes fix-in-builder button')
  r.eq(embedState.xssFlag, undefined, 'XSS payload in Frontmatter title NEVER executes')
  r.eq(embedState.dirty, false, 'Hydrating embedded blocks leaves active document 100% clean (active_dirty=false)')
  r.eq(sha256(fs.readFileSync(path.join(ws, 'dashboard.ad'))), dashboardSha0, 'Embedded hydration performs ZERO disk writes to dashboard.ad')

  // Capture genuine Dark embedded live view screenshot
  r.eq(embedState.isDark, true, 'Dark theme confirmed before capturing embedded live view screenshot')
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v02-autoquery-embed-dark.png'), fullPage: false })
  r.check(fs.existsSync(path.join(ARTIFACTS_DIR, 'v02-autoquery-embed-dark.png')), 'Captured embedded live view dark screenshot')

  // Test client-side column sorting on embedded table
  await page.locator('.jade-aq-embed-host .jade-aq-card[data-aq-view="table"] th[data-aq-sort-col="title"]').click()
  const sortedFirst = (await page.locator('.jade-aq-embed-host .jade-aq-card[data-aq-view="table"] tbody tr .jade-aq-doc-link').first().textContent())?.trim() || ''
  r.eq(sortedFirst, 'AutoQuery DSL 语法规范', 'Clicking column header sorts embedded table client-side')

  // F-02 Regression: clickable task-line jump button to line 65+ opens source doc AND scrolls .cm-scroller.scrollTop > 0!
  const deepJumpBtn = page
    .locator('.jade-aq-embed-host .jade-aq-card[data-aq-view="tasks"] .jade-aq-task-jump[data-aq-jump-path="projects/q4-engine.ad"]')
    .last()
  const deepLine = Number((await deepJumpBtn.getAttribute('data-aq-jump-line')) || '0')
  r.check(deepLine >= 65, 'F-02: deep task jump target is on line 65+ of long document', { deepLine })
  await deepJumpBtn.click()
  await page.waitForFunction(() => (window.__autoJadeStore?.active_path?.value ?? '') === 'projects/q4-engine.ad', undefined, { timeout: 5000 })
  await page.waitForFunction(
    () => (document.querySelector('.cm-scroller')?.scrollTop ?? 0) > 0,
    undefined,
    { timeout: 5000 },
  )
  const jumpedScrollTop = await page.evaluate(() => document.querySelector('.cm-scroller')?.scrollTop ?? 0)
  r.check(jumpedScrollTop > 0, 'F-02: clicking task line jump button scrolls .cm-scroller to reveal line 65+', { jumpedScrollTop, deepLine })

  // Return to dashboard.ad in Read mode and test clickable document link inside embedded table -> opens projects/q4-engine.ad
  await page.evaluate(async () => {
    const app = window.__autoJadeApp
    const st = window.__autoJadeStore
    app?.OpenLink?.('dashboard.ad')
    for (let i = 0; i < 60; i++) {
      if ((st?.active_path?.value ?? st?.active_path) === 'dashboard.ad') break
      await new Promise((res) => setTimeout(res, 25))
    }
    app?.ActModeRead?.()
  })
  await page.waitForSelector('.jade-aq-embed-host .jade-aq-card[data-aq-view="table"] [data-aq-open-doc="projects/q4-engine.ad"]', { timeout: 5000 })
  await page.locator('.jade-aq-embed-host .jade-aq-card[data-aq-view="table"] [data-aq-open-doc="projects/q4-engine.ad"]').click()
  await page.waitForFunction(() => (window.__autoJadeStore?.active_path?.value ?? '') === 'projects/q4-engine.ad', undefined, { timeout: 5000 })
  r.check(true, 'Clicking document title in embedded AutoQuery table opens target document')

  // Test Read-Only guard in Builder: explicitly enter Read Mode, open Builder via Ribbon -> Insert MUST be blocked with notice
  await page.evaluate(() => window.__autoJadeApp?.ActModeRead?.())
  await page.waitForSelector('.jade-read-inner', { timeout: 4000 })
  const roBodyBefore = await page.evaluate(() => String(window.__autoJadeStore?.active_body?.value ?? ''))
  await page.locator('.jade-ribbon-autoquery').click()
  await page.waitForSelector('.jade-query-shell', { timeout: 5000 })
  await page.locator('.jade-query-insert-btn').click()
  await page.waitForSelector('.jade-query-banner.is-warn', { timeout: 4000 })
  const roBodyAfter = await page.evaluate(() => String(window.__autoJadeStore?.active_body?.value ?? ''))
  r.eq(roBodyAfter, roBodyBefore, 'Insert query block is blocked in Read-Only mode with amber warning and zero writes')

  // Close Builder, switch to Source mode on projects/q4-engine.ad
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !document.querySelector('.jade-query-overlay'), undefined, { timeout: 4000 })
  await page.evaluate(() => window.__autoJadeApp?.ActModeSource?.())
  await page.waitForSelector('.cm-content', { timeout: 5000 })

  // 2. Open No-Code Visual Builder via Ctrl+Shift+X from focused .cm-content & verify focus isolation
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+Shift+KeyX')
  await page.waitForSelector('.jade-query-shell', { timeout: 5000 })
  await page.waitForSelector('.jade-query-preview-card-host .jade-aq-card', { timeout: 5000 })
  await page.waitForFunction(
    () => Boolean(document.activeElement?.closest('.jade-query-shell')) && !document.activeElement?.closest('.cm-editor'),
    undefined,
    { timeout: 3000 },
  )
  r.check(true, 'Ctrl+Shift+X opens AutoQuery Builder, blurs .cm-content and focuses .jade-query-shell')

  // F-01 Regression: Escape inside external sidebar search <input> MUST NOT close AutoQuery Builder!
  await page.locator('.jade-left-tabs button', { hasText: '搜索' }).click()
  await page.waitForSelector('.jade-search-input', { timeout: 4000 })
  await page.locator('.jade-search-input').focus()
  await page.keyboard.press('Escape')
  await page.waitForTimeout(80)
  const stillOpenAfterExtEsc = await page.evaluate(() => Boolean(window.__autoJadeStore?.autoquery_open?.value))
  r.eq(stillOpenAfterExtEsc, true, 'F-01: Escape inside external sidebar .jade-search-input does NOT close AutoQuery Builder')
  await page.locator('.jade-left-tabs button', { hasText: '文件树' }).click()
  await page.locator('.jade-query-shell').focus()

  // 3. Configure Builder visual controls (from: projects/, filters: status=in-progress & tag=#pkm) & verify real-time DSL + Preview
  await page.locator('[data-aq-input="from-text"]').fill('projects/')
  await page.locator('[data-aq-input="flt-field"]').selectOption('status')
  await page.locator('[data-aq-input="flt-val"]').fill('in-progress')
  await page.locator('.jade-query-add-filter-btn').click()
  await page.locator('[data-aq-input="flt-field"]').selectOption('tag')
  await page.locator('[data-aq-input="flt-val"]').fill('#pkm')
  await page.locator('.jade-query-add-filter-btn').click()

  await page.waitForFunction(
    () => (document.querySelector('[data-aq-dsl-preview]')?.textContent || '').includes('status=in-progress, tag=#pkm'),
    undefined,
    { timeout: 4000 },
  )
  await page.waitForFunction(
    () => (document.querySelector('.jade-query-preview-card-host .jade-aq-live-badge')?.textContent || '').includes('1 篇文档'),
    undefined,
    { timeout: 4000 },
  )
  r.check(true, 'Visual filter chips dynamically update generated DSL and live right-pane preview (1 doc)')

  // Capture genuine Dark & Light screenshots of No-Code Builder
  const darkCheck = await page.evaluate(() => document.documentElement.classList.contains('dark'))
  r.eq(darkCheck, true, 'Dark theme active before capturing Builder dark screenshot')
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v01-autoquery-dark.png'), fullPage: false })
  r.check(fs.existsSync(path.join(ARTIFACTS_DIR, 'v01-autoquery-dark.png')), 'Captured Builder dark theme screenshot')

  await page.evaluate(() => window.__autoJadeApp?.ActToggleTheme?.())
  await page.waitForFunction(() => !document.documentElement.classList.contains('dark'), undefined, { timeout: 4000 })
  await page.waitForTimeout(60)
  const lightCheck = await page.evaluate(() => !document.documentElement.classList.contains('dark'))
  r.eq(lightCheck, true, 'Light theme active before capturing Builder light screenshot')
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v01-autoquery-light.png'), fullPage: false })
  r.check(fs.existsSync(path.join(ARTIFACTS_DIR, 'v01-autoquery-light.png')), 'Captured Builder light theme screenshot')

  // Restore Dark theme
  await page.evaluate(() => window.__autoJadeApp?.ActToggleTheme?.())
  await page.waitForFunction(() => document.documentElement.classList.contains('dark'), undefined, { timeout: 4000 })

  // 4. Copy DSL block
  await page.locator('.jade-query-copy-btn').click()
  const copiedDsl = await page.evaluate(() => String(window.__autoJadeLastCopied || ''))
  r.check(copiedDsl.startsWith('```autoquery\n') && copiedDsl.includes('status=in-progress'), 'Copy DSL button copies complete fenced ```autoquery block', { copiedDsl })

  // 5. F-03 Regression: Insert ```autoquery block at caret offset 0 (NOT EOF!) + single-step Ctrl+Z undo
  const bodyBeforeIns = await page.evaluate(() => {
    const st = window.__autoJadeStore
    const key = String(st?.active_key?.value ?? '')
    window.__autoEditorBridge?.setSelection?.(key, 0, 0, true)
    return String(st?.active_body?.value ?? '')
  })
  await page.locator('.jade-query-insert-btn').click()
  await page.waitForFunction(() => !document.querySelector('.jade-query-overlay'), undefined, { timeout: 4000 })
  const bodyAfterIns = await page.evaluate(() => String(window.__autoJadeStore?.active_body?.value ?? ''))
  r.check(
    bodyAfterIns.startsWith('```autoquery\n') && bodyAfterIns.includes('status=in-progress, tag=#pkm'),
    'F-03: Insert button inserts complete ```autoquery block at caret offset 0 (not EOF)',
    { prefix: bodyAfterIns.slice(0, 60) },
  )

  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+KeyZ')
  await page.waitForTimeout(80)
  const bodyAfterUndo = await page.evaluate(() => String(window.__autoJadeStore?.active_body?.value ?? ''))
  r.eq(bodyAfterUndo, bodyBeforeIns, 'Single-step Ctrl+Z completely undoes ```autoquery block insertion')

  // 6. Command Palette opening + Overlay mutual exclusion (AutoCite <-> AutoQuery) + Escape focus return
  await page.keyboard.press('Control+Shift+KeyP')
  await page.waitForSelector('.jade-cmd-palette-input', { timeout: 4000 })
  await page.locator('.jade-cmd-palette-input').fill('AutoQuery')
  await page.keyboard.press('Enter')
  await page.waitForSelector('.jade-query-shell', { timeout: 4000 })
  r.check(await page.locator('.jade-query-overlay').isVisible(), 'Command Palette opens AutoQuery Builder')

  await page.keyboard.press('Control+Shift+KeyQ')
  await page.waitForSelector('.jade-cite-shell', { timeout: 4000 })
  const citeMut = await page.evaluate(() => ({
    cite: Boolean(window.__autoJadeStore?.citations_open?.value),
    aq: Boolean(window.__autoJadeStore?.autoquery_open?.value),
  }))
  r.check(citeMut.cite && !citeMut.aq, 'Opening AutoCite mutually closes AutoQuery')

  await page.keyboard.press('Control+Shift+KeyX')
  await page.waitForSelector('.jade-query-shell', { timeout: 4000 })
  const aqMut = await page.evaluate(() => ({
    cite: Boolean(window.__autoJadeStore?.citations_open?.value),
    aq: Boolean(window.__autoJadeStore?.autoquery_open?.value),
  }))
  r.check(aqMut.aq && !aqMut.cite, 'Opening AutoQuery mutually closes AutoCite')

  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !document.querySelector('.jade-query-overlay'), undefined, { timeout: 4000 })
  await page.waitForFunction(() => Boolean(document.activeElement?.closest('.cm-editor')), undefined, { timeout: 4000 })
  r.check(true, 'Escape closes AutoQuery Builder and cleanly returns focus to .cm-content')

  r.eq(pageErrors.length, 0, 'Zero uncaught pageerror exceptions throughout E2E flow', { pageErrors })
} finally {
  if (browser) await browser.close()
  if (sess) await sess.stop()
  fs.rmSync(tmpRoot, { recursive: true, force: true })
}

const wallMs = Math.round(t0() - startMs)
const summary = r.done(wallMs)
process.exit(summary.ok ? 0 : 1)
