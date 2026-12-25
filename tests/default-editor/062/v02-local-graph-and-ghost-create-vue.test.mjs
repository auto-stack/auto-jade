// PLAN-062 · V-02 / AC-02 (Vue track, headless Chromium + compiled Rust backend)
// Verifies Right Sidebar Local Star Graph (.jade-graph-local) & Ghost Node Safe Creation:
//   - Right Sidebar 4th tab "图谱" renders Local Graph synced to active document
//   - 1-hop vs 2-hop depth switching on chain A -> B -> C -> D (1-hop = A+B+Ghost, 2-hop adds C!)
//   - Switching active document immediately re-centers Local Graph (B sees A backlink + C outlink)
//   - Clicking Ghost Unresolved Node opens safe CreateConfirm dialog:
//     * Cancel -> ZERO disk writes, ghost remains
//     * Confirm -> creates page safely, graph refreshes and ghost turns solid!
//   - Ctrl+Shift+P Command Palette ("打开知识图谱") opens Global Graph showing ghost count = 0
//   - 200-node deterministic force-directed layout benchmark (< 150ms)
//   - Captures Right Sidebar Local Graph Dark screenshot
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { ARTIFACTS_DIR, HERE, recorder, snapshotDir, t0 } from './lib/recorder.mjs'
import { BACK_PORT, ensureVue, FRONT_PORT } from './lib/session.mjs'

const r = recorder('062-v02-local-graph-and-ghost-create-vue')
const RUNTIME = path.join(HERE, '.runtime', 'v02-vue')
fs.rmSync(RUNTIME, { recursive: true, force: true })
fs.mkdirSync(ARTIFACTS_DIR, { recursive: true })

const ws = path.join(RUNTIME, 'ws')
const dataDir = path.join(RUNTIME, 'data')
fs.mkdirSync(ws, { recursive: true })
fs.mkdirSync(dataDir, { recursive: true })

fs.writeFileSync(
  path.join(ws, 'chain-a.ad'),
  ['---', 'title: 节点A', 'aliases:', '  - 节点A', 'tags:', '  - 链路', '---', '# 节点A', '', '起点指向 [[节点B]] 以及悬空页 [[待建目标]]。', ''].join('\n'),
  'utf8',
)
fs.writeFileSync(
  path.join(ws, 'chain-b.ad'),
  ['---', 'title: 节点B', 'aliases:', '  - 节点B', 'tags:', '  - 链路', '---', '# 节点B', '', '中间节点指向 [[节点C]]。', ''].join('\n'),
  'utf8',
)
fs.writeFileSync(
  path.join(ws, 'chain-c.ad'),
  ['---', 'title: 节点C', 'aliases:', '  - 节点C', 'tags:', '  - 链路', '---', '# 节点C', '', '三跳节点指向 [[节点D]]。', ''].join('\n'),
  'utf8',
)
fs.writeFileSync(
  path.join(ws, 'chain-d.ad'),
  ['---', 'title: 节点D', 'aliases:', '  - 节点D', 'tags:', '  - 链路', '---', '# 节点D', '', '末端节点。', ''].join('\n'),
  'utf8',
)

const stripCache = (snap) => Object.fromEntries(Object.entries(snap).filter(([k]) => !k.startsWith('.auto-jade/')))
const snapBefore = stripCache(snapshotDir(ws))
const wallStart = t0()
let prepMs = 0
let benchResult = null
const browser = await chromium.launch({ headless: true })

try {
  const sess = await ensureVue('v02-local', {
    ws,
    backCwd: RUNTIME,
    backPort: BACK_PORT + 2,
    frontPort: FRONT_PORT + 2,
    backEnv: { AUTO_JADE_DATA_DIR: dataDir },
  })
  prepMs += sess.prepMs

  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' })
    const page = await ctx.newPage()
    const pageErrors = []
    page.on('pageerror', (err) => pageErrors.push(String(err)))

    await page.goto(sess.url)
    await page.locator('.jade-ribbon').waitFor({ state: 'visible', timeout: 10000 })

    // Open chain-a.ad
    await page.evaluate(() => window.__autoJadeStore.Open('chain-a.ad'))
    for (let i = 0; i < 60; i++) {
      if ((await page.evaluate(() => window.__autoJadeStore.active_path.value)) === 'chain-a.ad') break
      await page.waitForTimeout(20)
    }
    await page.locator('.cm-content').waitFor({ state: 'visible', timeout: 5000 })
    const revBefore = await page.evaluate(() => window.__autoJadeStore.active_rev.value)

    // 1. Open Right Sidebar and click 4th tab "图谱"
    await page.locator('.jade-btn-right-toggle').click()
    await page.locator('.jade-right-tabs').waitFor({ state: 'visible', timeout: 4000 })
    await page.locator('.jade-right-tabs button:has-text("图谱")').click()
    await page.locator('.jade-graph-local').waitFor({ state: 'visible', timeout: 4000 })
    await page.locator('.jade-graph-svg-local').waitFor({ state: 'visible', timeout: 4000 })
    await page.waitForTimeout(80)

    // 2. Verify 1-hop Local Graph centered on chain-a.ad: {chain-a, chain-b, ghost:待建目标} (NO chain-c)
    const hop1 = await page.evaluate(() => {
      const svg = document.querySelector('.jade-graph-svg-local')
      const ids = Array.from(document.querySelectorAll('.jade-graph-svg-local .jade-graph-node')).map((el) => el.getAttribute('data-node-id'))
      return {
        depth: Number(svg?.getAttribute('data-local-depth') || 0),
        center: svg?.getAttribute('data-center-path') || '',
        ids: ids.sort(),
        hasActiveRing: Boolean(document.querySelector('.jade-graph-svg-local .jade-graph-active-ring')),
      }
    })
    r.eq(hop1.depth, 1, 'Local Graph defaults to 1-hop depth')
    r.eq(hop1.center, 'chain-a.ad', 'Local Graph centers on active doc chain-a.ad')
    r.eq(hop1.hasActiveRing, true, 'Local Graph renders accent ring on active center node')
    r.eq(hop1.ids.length, 3, '1-hop from A shows exact 3 nodes (A + B + ghost:待建目标)')
    r.check(hop1.ids.includes('chain-a.ad') && hop1.ids.includes('chain-b.ad') && hop1.ids.includes('ghost:待建目标'), '1-hop includes A, B, and ghost', JSON.stringify(hop1.ids))
    r.check(!hop1.ids.includes('chain-c.ad'), '1-hop excludes 2-hop node C')

    // 3. Switch to 2-hop -> now includes chain-c.ad, still excludes chain-d.ad
    await page.locator('.jade-graph-hop-2').click()
    await page.waitForTimeout(80)
    const hop2 = await page.evaluate(() => {
      const svg = document.querySelector('.jade-graph-svg-local')
      const ids = Array.from(document.querySelectorAll('.jade-graph-svg-local .jade-graph-node')).map((el) => el.getAttribute('data-node-id'))
      return {
        depth: Number(svg?.getAttribute('data-local-depth') || 0),
        ids: ids.sort(),
      }
    })
    r.eq(hop2.depth, 2, 'clicking 2 跳 updates Local Graph depth to 2')
    r.eq(hop2.ids.length, 4, '2-hop from A shows exact 4 nodes (A + B + C + ghost:待建目标)')
    r.check(hop2.ids.includes('chain-c.ad') && !hop2.ids.includes('chain-d.ad'), '2-hop includes C and excludes 3-hop node D', JSON.stringify(hop2.ids))

    // Capture Right Sidebar Local Graph Dark screenshot (at rich 2-hop view!)
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v02-local-graph-sidebar-dark.png') })

    // 4. Switch back to 1-hop and open chain-b.ad -> Local Graph auto-syncs to B (A backlink + B + C outlink)
    await page.locator('.jade-graph-hop-1').click()
    await page.evaluate(() => window.__autoJadeStore.Open('chain-b.ad'))
    for (let i = 0; i < 60; i++) {
      if ((await page.evaluate(() => document.querySelector('.jade-graph-svg-local')?.getAttribute('data-center-path'))) === 'chain-b.ad') break
      await page.waitForTimeout(20)
    }
    await page.waitForTimeout(60)
    const hop1B = await page.evaluate(() =>
      Array.from(document.querySelectorAll('.jade-graph-svg-local .jade-graph-node'))
        .map((el) => el.getAttribute('data-node-id'))
        .sort(),
    )
    r.eq(hop1B.length, 3, 'Local Graph on B (1-hop) shows 3 nodes (A backlink + B + C outlink)')
    r.check(hop1B.includes('chain-a.ad') && hop1B.includes('chain-b.ad') && hop1B.includes('chain-c.ad'), 'Local Graph auto-syncs on tab switch', JSON.stringify(hop1B))

    // 5. Switch back to chain-a.ad & verify zero rev bump / zero workspace writes before ghost creation
    await page.evaluate(() => window.__autoJadeStore.Open('chain-a.ad'))
    for (let i = 0; i < 60; i++) {
      if ((await page.evaluate(() => document.querySelector('.jade-graph-svg-local')?.getAttribute('data-center-path'))) === 'chain-a.ad') break
      await page.waitForTimeout(20)
    }
    await page.waitForTimeout(60)
    const revA = await page.evaluate(() => window.__autoJadeStore.active_rev.value)
    r.eq(revA, revBefore, 'Local Graph browsing never bumps active_rev')
    r.eq(JSON.stringify(stripCache(snapshotDir(ws))), JSON.stringify(snapBefore), 'Local Graph browsing performs ZERO workspace disk writes')

    const clickGhost = async () => {
      await page.evaluate(() => {
        const el = document.querySelector('.jade-graph-svg-local .jade-graph-node[data-node-id="ghost:待建目标"]')
        const rect = el.getBoundingClientRect()
        const cx = rect.left + rect.width / 2
        const cy = rect.top + rect.height / 2
        el.dispatchEvent(new PointerEvent('pointerdown', { button: 0, clientX: cx, clientY: cy, bubbles: true }))
        window.dispatchEvent(new PointerEvent('pointerup', { button: 0, clientX: cx, clientY: cy, bubbles: true }))
      })
    }

    await clickGhost()
    await page.locator('[role="alertdialog"]').waitFor({ state: 'visible', timeout: 4000 })
    const dialogText = await page.locator('[role="alertdialog"]').innerText()
    r.check(dialogText.includes('创建缺失页面') && dialogText.includes('待建目标'), 'clicking ghost node opens safe CreateConfirm dialog', dialogText)

    // Cancel -> ZERO disk writes!
    await page.locator('[role="alertdialog"] button:has-text("取消")').click()
    await page.locator('[role="alertdialog"]').waitFor({ state: 'hidden', timeout: 4000 })
    await page.waitForTimeout(80)
    r.eq(fs.existsSync(path.join(ws, '待建目标.ad')), false, 'cancelling CreateConfirm creates NO file on disk')
    r.eq(JSON.stringify(stripCache(snapshotDir(ws))), JSON.stringify(snapBefore), 'cancelling ghost creation leaves workspace 100% untouched')

    // 6. Click Ghost Unresolved Node again -> Confirm -> page created & ghost turns SOLID!
    await clickGhost()
    await page.locator('[role="alertdialog"]').waitFor({ state: 'visible', timeout: 4000 })
    await page.locator('[role="alertdialog"] button:has-text("创建")').click()
    await page.locator('[role="alertdialog"]').waitFor({ state: 'hidden', timeout: 4000 })

    for (let i = 0; i < 80; i++) {
      const done = await page.evaluate(() => {
        const solid = document.querySelector('.jade-graph-svg-local [data-node-id="待建目标.ad"]')
        const ghost = document.querySelector('.jade-graph-svg-local [data-node-id="ghost:待建目标"]')
        return Boolean(solid && !ghost)
      })
      if (done) break
      await page.waitForTimeout(30)
    }
    r.eq(fs.existsSync(path.join(ws, '待建目标.ad')), true, 'confirming ghost CreateConfirm creates 待建目标.ad on disk')
    const afterCreate = await page.evaluate(() => {
      const solid = document.querySelector('.jade-graph-svg-local [data-node-id="待建目标.ad"]')
      const ghost = document.querySelector('.jade-graph-svg-local [data-node-id="ghost:待建目标"]')
      return {
        activePath: window.__autoJadeStore.active_path.value,
        solidExists: Boolean(solid),
        solidGhostAttr: solid?.getAttribute('data-node-ghost') || '',
        ghostGone: !ghost,
      }
    })
    r.eq(afterCreate.activePath, '待建目标.ad', 'newly created page opens in EditorStore')
    r.eq(afterCreate.solidExists, true, 'ghost node refreshes into solid node 待建目标.ad in Local Graph')
    r.eq(afterCreate.solidGhostAttr, 'false', 'newly created node has data-node-ghost=false')
    r.eq(afterCreate.ghostGone, true, 'ghost:待建目标 is gone after creation')

    // 7. Open Global Graph via Ctrl+Shift+P Command Palette ("打开知识图谱") -> verify 0 ghosts!
    await page.keyboard.press('Control+Shift+P')
    await page.locator('.jade-cmd-palette').waitFor({ state: 'visible', timeout: 4000 })
    await page.locator('.jade-cmd-palette-input').fill('打开知识图谱')
    await page.waitForTimeout(60)
    await page.keyboard.press('Enter')
    await page.locator('.jade-graph-global').waitFor({ state: 'visible', timeout: 4000 })
    await page.waitForTimeout(80)
    const globalGhostsAfter = Number(await page.locator('.jade-graph-svg-global').getAttribute('data-ghost-count'))
    r.eq(globalGhostsAfter, 0, 'Global Graph reflects ghost -> solid transition (0 ghosts remaining)')

    // 8. 200-node deterministic layout performance benchmark (< 150ms!)
    const bench = await page.evaluate(() => window.__autoJadeGraphEngine.benchmarkLayout(200))
    benchResult = bench
    r.eq(bench.nodeCount, 200, '200-node benchmark constructs 200 nodes')
    r.check(bench.layoutMs < 150, `200-node force-directed layout finishes under 150ms (actual: ${bench.layoutMs} ms)`, JSON.stringify(bench))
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
r.finish({ wallMs, prepMs, bench200: benchResult })
