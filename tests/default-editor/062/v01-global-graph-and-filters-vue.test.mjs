// PLAN-062 · V-01 / AC-01 (Vue track, headless Chromium + compiled Rust backend)
// Verifies Global Knowledge Graph (.jade-graph-global):
//   - Ctrl+G and Left Ribbon (.jade-ribbon-graph) open Global Graph
//   - Exact node / edge / orphan / ghost counts on rich multi-folder .ad + .md workspace
//   - Cluster color-coding switching (folder / tag / format)
//   - Toggling orphans, ghost nodes, and labels
//   - Live search filtering (.jade-graph-search)
//   - Hover 1-hop neighborhood highlight & floating tooltip (.jade-graph-tooltip)
//   - Wheel zoom & Reset View (居中复位)
//   - Click existing node to open doc & close Global Graph cleanly
//   - Escape closes Global Graph & returns focus to .cm-content
//   - ZERO workspace disk writes, ZERO external network requests, ZERO active_rev bumps
//   - Captures Dark & Light visual screenshots
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { ARTIFACTS_DIR, HERE, recorder, snapshotDir, t0 } from './lib/recorder.mjs'
import { BACK_PORT, ensureVue, FRONT_PORT } from './lib/session.mjs'

const r = recorder('062-v01-global-graph-and-filters-vue')
const RUNTIME = path.join(HERE, '.runtime', 'v01-vue')
fs.rmSync(RUNTIME, { recursive: true, force: true })
fs.mkdirSync(ARTIFACTS_DIR, { recursive: true })

const ws = path.join(RUNTIME, 'ws')
const dataDir = path.join(RUNTIME, 'data')
fs.mkdirSync(path.join(ws, 'arch'), { recursive: true })
fs.mkdirSync(path.join(ws, 'notes'), { recursive: true })
fs.mkdirSync(path.join(ws, 'guide'), { recursive: true })
fs.mkdirSync(dataDir, { recursive: true })

fs.writeFileSync(
  path.join(ws, 'index.ad'),
  [
    '---',
    'title: 知识总览',
    'aliases:',
    '  - 知识总览',
    'tags:',
    '  - 核心',
    '  - 图谱',
    '---',
    '# 知识总览',
    '',
    '核心架构参考 [[内核设计]] 与 [[双链规范]]，入门阅读 [[guide/指南.md]]，后续规划见 [[未来路线]]。',
    '',
  ].join('\n'),
  'utf8',
)

fs.writeFileSync(
  path.join(ws, 'arch/内核设计.ad'),
  [
    '---',
    'title: 内核设计',
    'tags:',
    '  - 核心',
    '  - 架构',
    '---',
    '# 内核设计',
    '',
    '返回 [[知识总览]]，算法实现见 [[算法笔记]]，待补齐 [[未建模块]]。',
    '',
  ].join('\n'),
  'utf8',
)

fs.writeFileSync(
  path.join(ws, 'arch/双链规范.ad'),
  [
    '---',
    'title: 双链规范',
    'tags:',
    '  - 架构',
    '---',
    '# 双链规范',
    '',
    '参见 [[知识总览]] 与 [[未来路线]]。',
    '',
  ].join('\n'),
  'utf8',
)

fs.writeFileSync(
  path.join(ws, 'notes/算法笔记.ad'),
  [
    '---',
    'title: 算法笔记',
    'tags:',
    '  - 算法',
    '---',
    '# 算法笔记',
    '',
    '力导向布局参考 [[内核设计]]。',
    '',
  ].join('\n'),
  'utf8',
)

fs.writeFileSync(
  path.join(ws, 'guide/指南.md'),
  [
    '---',
    'title: 使用指南',
    'tags:',
    '  - 文档',
    '---',
    '# 使用指南',
    '',
    '标准 Markdown 文档（`.md` 格式），被知识总览引用。',
    '',
  ].join('\n'),
  'utf8',
)

fs.writeFileSync(
  path.join(ws, 'notes/孤立随笔.ad'),
  [
    '---',
    'title: 孤立随笔',
    'tags:',
    '  - 随笔',
    '---',
    '# 孤立随笔',
    '',
    '这是一篇没有任何入链与出链的孤立笔记。',
    '',
  ].join('\n'),
  'utf8',
)

const wallStart = t0()
let prepMs = 0
const browser = await chromium.launch({ headless: true })

try {
  const sess = await ensureVue('v01-global', {
    ws,
    backCwd: RUNTIME,
    backPort: BACK_PORT,
    frontPort: FRONT_PORT,
    backEnv: { AUTO_JADE_DATA_DIR: dataDir },
  })
  prepMs += sess.prepMs

  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' })
    const page = await ctx.newPage()
    const pageErrors = []
    const externalReqs = []
    const writeApiCalls = []
    page.on('pageerror', (err) => pageErrors.push(String(err)))
    page.on('request', (req) => {
      const u = req.url()
      if (!u.startsWith('http://127.0.0.1') && !u.startsWith('http://localhost') && !u.startsWith('data:') && !u.startsWith('blob:')) {
        externalReqs.push(u)
      }
      if (req.method() !== 'GET' && /\/api\/(write_source|create_document|create_page|write_wiki|set_page_meta|lc_commit)/.test(u)) {
        writeApiCalls.push(`${req.method()} ${u}`)
      }
    })

    await page.goto(sess.url)
    await page.locator('.jade-ribbon').waitFor({ state: 'visible', timeout: 10000 })

    // Open index.ad so editor & active_path are active
    await page.evaluate(() => window.__autoJadeStore.Open('index.ad'))
    for (let i = 0; i < 60; i++) {
      if ((await page.evaluate(() => window.__autoJadeStore.active_path.value)) === 'index.ad') break
      await page.waitForTimeout(20)
    }
    await page.locator('.cm-content').waitFor({ state: 'visible', timeout: 5000 })
    await page.waitForTimeout(100)
    const snapBefore = snapshotDir(ws)
    const revBefore = await page.evaluate(() => window.__autoJadeStore.active_rev.value)

    // 1. Open Global Knowledge Graph via Ctrl+G
    await page.keyboard.press('Control+g')
    await page.locator('.jade-graph-global').waitFor({ state: 'visible', timeout: 4000 })
    await page.locator('.jade-graph-svg-global').waitFor({ state: 'visible', timeout: 4000 })
    await page.waitForTimeout(80)

    const initialMetrics = await page.evaluate(() => {
      const svg = document.querySelector('.jade-graph-svg-global')
      return {
        nodes: Number(svg?.getAttribute('data-node-count') || 0),
        edges: Number(svg?.getAttribute('data-edge-count') || 0),
        orphans: Number(svg?.getAttribute('data-orphan-count') || 0),
        ghosts: Number(svg?.getAttribute('data-ghost-count') || 0),
        colorMode: svg?.getAttribute('data-color-mode') || '',
        layoutMs: Number(svg?.getAttribute('data-layout-ms') || 999),
        statsText: document.querySelector('.jade-graph-stats')?.textContent?.trim() || '',
        topHubText: document.querySelector('.jade-graph-top-hub')?.textContent?.trim() || '',
      }
    })

    r.eq(initialMetrics.nodes, 8, 'Global Graph renders exact 8 nodes (6 docs + 2 ghosts)')
    r.eq(initialMetrics.edges, 10, 'Global Graph renders exact 10 directed edges')
    r.eq(initialMetrics.orphans, 1, 'Global Graph detects exact 1 orphan node')
    r.eq(initialMetrics.ghosts, 2, 'Global Graph detects exact 2 ghost unresolved nodes')
    r.eq(initialMetrics.statsText, '8 节点 · 10 连接 · 1 孤页 · 2 悬空', 'stats badge shows exact counts')
    r.check(initialMetrics.topHubText.includes('知识总览'), 'Top Hub pill highlights 知识总览', initialMetrics.topHubText)
    r.check(initialMetrics.layoutMs < 100, 'initial layout finishes well under 100ms', initialMetrics.layoutMs)

    // Capture Dark & Light screenshots
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v01-global-graph-dark.png') })
    await page.evaluate(() => window.__autoJadeApp.ActToggleTheme())
    await page.waitForTimeout(100)
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v01-global-graph-light.png') })
    await page.evaluate(() => window.__autoJadeApp.ActToggleTheme())
    await page.waitForTimeout(80)

    // 2. Cluster color-coding switching: folder -> tag -> format
    const folderColors = await page.evaluate(() => ({
      root: document.querySelector('.jade-graph-svg-global [data-node-id="index.ad"]')?.getAttribute('data-node-color'),
      arch: document.querySelector('.jade-graph-svg-global [data-node-id="arch/内核设计.ad"]')?.getAttribute('data-node-color'),
      md: document.querySelector('.jade-graph-svg-global [data-node-id="guide/指南.md"]')?.getAttribute('data-node-color'),
    }))
    r.check(folderColors.root && folderColors.arch && folderColors.root !== folderColors.arch, 'folder color mode differentiates root vs arch/', JSON.stringify(folderColors))

    await page.locator('.jade-graph-color-tag').click()
    await page.waitForTimeout(60)
    const tagColors = await page.evaluate(() => ({
      mode: document.querySelector('.jade-graph-svg-global')?.getAttribute('data-color-mode'),
      indexC: document.querySelector('.jade-graph-svg-global [data-node-id="index.ad"]')?.getAttribute('data-node-color'),
      archC: document.querySelector('.jade-graph-svg-global [data-node-id="arch/内核设计.ad"]')?.getAttribute('data-node-color'),
      algoC: document.querySelector('.jade-graph-svg-global [data-node-id="notes/算法笔记.ad"]')?.getAttribute('data-node-color'),
    }))
    r.eq(tagColors.mode, 'tag', 'switching to tag color mode updates data-color-mode')
    r.eq(tagColors.indexC, tagColors.archC, 'tag color mode groups index.ad & arch/内核设计.ad (#核心) in same color')
    r.check(tagColors.indexC !== tagColors.algoC, 'tag color mode separates #核心 vs #算法', JSON.stringify(tagColors))

    await page.locator('.jade-graph-color-format').click()
    await page.waitForTimeout(60)
    const fmtColors = await page.evaluate(() => ({
      mode: document.querySelector('.jade-graph-svg-global')?.getAttribute('data-color-mode'),
      adC: document.querySelector('.jade-graph-svg-global [data-node-id="index.ad"]')?.getAttribute('data-node-color'),
      mdC: document.querySelector('.jade-graph-svg-global [data-node-id="guide/指南.md"]')?.getAttribute('data-node-color'),
    }))
    r.eq(fmtColors.mode, 'format', 'switching to format color mode updates data-color-mode')
    r.eq(fmtColors.adC, '#6366f1', '.ad nodes colored indigo (#6366f1)')
    r.eq(fmtColors.mdC, '#10b981', '.md nodes colored emerald (#10b981)')
    await page.locator('.jade-graph-color-folder').click()
    await page.waitForTimeout(50)

    // 3. Toggle hiding orphans, ghost nodes, and labels
    await page.locator('.jade-graph-toggle-orphans').click()
    await page.waitForTimeout(60)
    const afterHideOrphans = await page.evaluate(() => ({
      nodes: Number(document.querySelector('.jade-graph-svg-global')?.getAttribute('data-node-count') || 0),
      orphans: Number(document.querySelector('.jade-graph-svg-global')?.getAttribute('data-orphan-count') || 0),
    }))
    r.eq(afterHideOrphans.nodes, 7, 'hiding orphans drops visible node count 8 -> 7')
    r.eq(afterHideOrphans.orphans, 0, 'hiding orphans drops visible orphan count to 0')
    await page.locator('.jade-graph-toggle-orphans').click()
    await page.waitForTimeout(50)

    await page.locator('.jade-graph-toggle-ghosts').click()
    await page.waitForTimeout(60)
    const afterHideGhosts = await page.evaluate(() => ({
      nodes: Number(document.querySelector('.jade-graph-svg-global')?.getAttribute('data-node-count') || 0),
      ghosts: Number(document.querySelector('.jade-graph-svg-global')?.getAttribute('data-ghost-count') || 0),
      edges: Number(document.querySelector('.jade-graph-svg-global')?.getAttribute('data-edge-count') || 0),
    }))
    r.eq(afterHideGhosts.nodes, 6, 'hiding ghosts drops visible node count 8 -> 6')
    r.eq(afterHideGhosts.ghosts, 0, 'hiding ghosts drops visible ghost count to 0')
    r.eq(afterHideGhosts.edges, 7, 'hiding ghosts drops ghost edges (10 -> 7)')
    await page.locator('.jade-graph-toggle-ghosts').click()
    await page.waitForTimeout(50)

    // 4. Live search filter
    await page.locator('.jade-graph-search').fill('算法')
    await page.waitForTimeout(60)
    const searchRes = await page.evaluate(() => ({
      matched: Number(document.querySelector('.jade-graph-svg-global')?.getAttribute('data-matched-count') || 0),
      algoMatch: document.querySelector('.jade-graph-svg-global [data-node-id="notes/算法笔记.ad"]')?.getAttribute('data-search-match'),
      orphanDim: document.querySelector('.jade-graph-svg-global [data-node-id="notes/孤立随笔.ad"]')?.getAttribute('data-search-dimmed'),
    }))
    r.eq(searchRes.matched, 1, 'live search "算法" matches exact 1 node')
    r.eq(searchRes.algoMatch, 'true', 'matching node marked data-search-match=true')
    r.eq(searchRes.orphanDim, 'true', 'non-matching node dimmed during search')
    await page.locator('.jade-graph-search-clear').click()
    await page.waitForTimeout(50)

    // 5. Hover 1-hop neighborhood highlight & floating tooltip
    await page.evaluate(() => {
      const target = document.querySelector('.jade-graph-svg-global [data-node-id="notes/算法笔记.ad"]')
      target?.dispatchEvent(new PointerEvent('pointerenter', { bubbles: false }))
    })
    await page.waitForTimeout(50)
    const hoverState = await page.evaluate(() => {
      const tip = document.querySelector('.jade-graph-global-host .jade-graph-tooltip')
      return {
        tipVisible: Boolean(tip && !tip.classList.contains('hidden')),
        tipText: tip?.textContent || '',
        nbrHighlight: document.querySelector('.jade-graph-svg-global [data-node-id="arch/内核设计.ad"]')?.getAttribute('data-highlight'),
        nonNbrDimmed: document.querySelector('.jade-graph-svg-global [data-node-id="guide/指南.md"]')?.getAttribute('data-dimmed'),
        nonNbrOpacity: document.querySelector('.jade-graph-svg-global [data-node-id="guide/指南.md"]')?.getAttribute('opacity'),
      }
    })
    r.eq(hoverState.tipVisible, true, 'hovering node displays floating .jade-graph-tooltip')
    r.check(hoverState.tipText.includes('算法笔记') && hoverState.tipText.includes('入链 1 · 出链 1') && hoverState.tipText.includes('#算法'), 'tooltip shows title, in/out degrees, and tags', hoverState.tipText)
    r.eq(hoverState.nbrHighlight, 'true', '1-hop neighbor highlighted on hover')
    r.eq(hoverState.nonNbrDimmed, 'true', 'non-neighbor dimmed on hover')
    r.eq(hoverState.nonNbrOpacity, '0.2', 'non-neighbor dimmed to opacity 0.2')

    await page.evaluate(() => {
      const target = document.querySelector('.jade-graph-svg-global [data-node-id="notes/算法笔记.ad"]')
      target?.dispatchEvent(new PointerEvent('pointerleave', { bubbles: false }))
    })
    await page.waitForTimeout(40)

    // 6. Wheel zoom & Reset View
    const svgBox = await page.locator('.jade-graph-svg-global').boundingBox()
    await page.mouse.move(svgBox.x + svgBox.width / 2, svgBox.y + svgBox.height / 2)
    await page.mouse.wheel(0, -120)
    await page.waitForTimeout(40)
    const zoomAfterWheel = Number(await page.locator('.jade-graph-svg-global').getAttribute('data-zoom'))
    r.check(zoomAfterWheel > 1.01, 'mouse wheel zooms graph smoothly', zoomAfterWheel)
    await page.locator('.jade-graph-reset').click()
    await page.waitForTimeout(40)
    const zoomAfterReset = Number(await page.locator('.jade-graph-svg-global').getAttribute('data-zoom'))
    r.eq(zoomAfterReset, 1, 'Reset View button resets zoom to 1')

    // 7. Escape closes Global Graph & returns focus to .cm-content
    await page.keyboard.press('Escape')
    await page.locator('.jade-graph-global').waitFor({ state: 'hidden', timeout: 4000 })
    await page.waitForTimeout(80)
    const focusedEditor = await page.evaluate(() => Boolean(document.activeElement?.closest?.('.cm-content, .cm-editor')))
    r.eq(focusedEditor, true, 'Escape closes Global Graph and returns focus to .cm-content')

    // 8. Left Ribbon opens Global Graph & clicking existing node opens document + closes Global Graph
    await page.locator('.jade-ribbon-graph').click()
    await page.locator('.jade-graph-global').waitFor({ state: 'visible', timeout: 4000 })
    await page.locator('.jade-graph-svg-global .jade-graph-node[data-node-id="notes/算法笔记.ad"]').waitFor({ state: 'visible', timeout: 4000 })
    await page.evaluate(() => {
      const el = document.querySelector('.jade-graph-svg-global .jade-graph-node[data-node-id="notes/算法笔记.ad"]')
      const rect = el.getBoundingClientRect()
      const cx = rect.left + rect.width / 2
      const cy = rect.top + rect.height / 2
      el.dispatchEvent(new PointerEvent('pointerdown', { button: 0, clientX: cx, clientY: cy, bubbles: true }))
      window.dispatchEvent(new PointerEvent('pointerup', { button: 0, clientX: cx, clientY: cy, bubbles: true }))
    })
    await page.locator('.jade-graph-global').waitFor({ state: 'hidden', timeout: 4000 })
    for (let i = 0; i < 50; i++) {
      if ((await page.evaluate(() => window.__autoJadeStore.active_path.value)) === 'notes/算法笔记.ad') break
      await page.waitForTimeout(20)
    }
    const openedPath = await page.evaluate(() => window.__autoJadeStore.active_path.value)
    r.eq(openedPath, 'notes/算法笔记.ad', 'clicking existing node in Global Graph opens document & closes overlay')

    // 9. Zero-write, zero-external-network, zero-rev-bump guarantees
    await page.evaluate(() => window.__autoJadeStore.Open('index.ad'))
    for (let i = 0; i < 50; i++) {
      if ((await page.evaluate(() => window.__autoJadeStore.active_path.value)) === 'index.ad') break
      await page.waitForTimeout(20)
    }
    const indexRevAfter = await page.evaluate(() => window.__autoJadeStore.active_rev.value)
    r.eq(indexRevAfter, revBefore, 'Global Graph interaction never bumps document rev')
    const stripCache = (snap) => Object.fromEntries(Object.entries(snap).filter(([k]) => !k.startsWith('.auto-jade/')))
    r.eq(JSON.stringify(stripCache(snapshotDir(ws))), JSON.stringify(stripCache(snapBefore)), 'Global Graph interaction performs ZERO workspace disk writes')
    r.eq(writeApiCalls.length, 0, 'Global Graph makes ZERO write API calls')
    r.eq(externalReqs.length, 0, 'Global Graph makes ZERO external network requests')
    r.eq(pageErrors.length, 0, 'zero uncaught pageerrors')
    await ctx.close()
  } finally {
    await sess.stop()
  }
} finally {
  await browser.close()
  fs.rmSync(RUNTIME, { recursive: true, force: true })
}

const wallMs = Math.round(t0() - wallStart)
r.finish({ wallMs, prepMs })
