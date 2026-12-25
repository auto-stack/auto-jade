// tests/default-editor/066/v02-autocanvas-spatial-board-vue.test.mjs
// V-02/AC-02: Headless Chromium E2E test for PLAN-066 AutoCanvas Spatial Whiteboard:
//   - Open via Ribbon (.jade-ribbon-canvas), Ctrl+Shift+C, and Ctrl+Shift+P Command Palette
//   - Exclusive create new .canvas via UI modal
//   - Add group frame, text card, file card, drag move node, connect directed labeled edge
//   - Undo (Ctrl+Z) & Redo (Ctrl+Y) inside canvas
//   - Save & reload persistence verifying JSON Canvas 1.0 schema AND preservation of custom unknown fields
//   - Live dirty-buffer preview on file card (emerald 实时同步) + ↗ jump-to-source
//   - 1-hop knowledge graph import (deduplicated)
//   - Card-to-Note (.ad) exclusive creation + collision refusal + in-place conversion to file node
//   - Corrupt .canvas amber warning banner + locked Save + zero silent overwrite
//   - Layered Escape returning focus cleanly to .cm-content
//   - Dark & Light theme screenshots in /home/zpm/autostack/plan-artifacts/plan-066/
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { ARTIFACTS_DIR, eqBuf, readBytes, recorder, t0 } from './lib/recorder.mjs'
import { ensureVue } from './lib/session.mjs'

const CASE_ID = '066-v02-autocanvas-spatial-board-vue'
const r = recorder(CASE_ID)

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jade066-v02-'))
const ws = path.join(tmpRoot, 'ws')
const userDataDir = path.join(tmpRoot, 'userdata')
fs.mkdirSync(ws, { recursive: true })
fs.mkdirSync(userDataDir, { recursive: true })
fs.mkdirSync(ARTIFACTS_DIR, { recursive: true })

// Seed workspace docs with real 1-hop links for graph import & live preview
fs.writeFileSync(
  path.join(ws, '核心规范.ad'),
  [
    '---',
    'title: 核心规范',
    '---',
    '',
    '- JSON Canvas 1.0 协议',
    '- 双向图谱实时映射 [[AutoBase]]',
    '- 增量变更自动落盘',
    '',
  ].join('\n'),
  'utf8',
)
fs.writeFileSync(
  path.join(ws, 'AutoBase.ad'),
  [
    '---',
    'title: AutoBase',
    '---',
    '',
    '- 全量自动化多端存储基座',
    '- 提供低延迟本地缓存',
    '- 支持大文件流式同步',
    '',
  ].join('\n'),
  'utf8',
)
fs.writeFileSync(
  path.join(ws, '性能基准.ad'),
  [
    '---',
    'title: 性能基准',
    '---',
    '',
    '参考 [[核心规范]] 的交互感知延迟预算（< 50ms）。',
    '',
  ].join('\n'),
  'utf8',
)
// Existing file to test Card-to-Note collision refusal
const existingNotePath = path.join(ws, '已存在笔记.ad')
const existingNoteOrig = '# 不可覆写的既有笔记\n'
fs.writeFileSync(existingNotePath, existingNoteOrig, 'utf8')

// Seed a showcase canvas with custom unknown extension fields (JSON Canvas 1.0 fidelity)
const showcaseCanvasPath = path.join(ws, '架构思考.canvas')
const showcaseDoc = {
  nodes: [
    {
      id: 'grp-arch',
      type: 'group',
      x: 40,
      y: 60,
      width: 470,
      height: 410,
      color: '6',
      label: '三期核心架构',
      x_group_owner: 'jade-team',
    },
    {
      id: 'file-core',
      type: 'file',
      x: 78,
      y: 108,
      width: 266,
      height: 158,
      color: '4',
      file: '核心规范.ad',
      x_node_priority: 'P0',
    },
    {
      id: 'text-offline',
      type: 'text',
      x: 210,
      y: 306,
      width: 268,
      height: 142,
      color: '6',
      text: '### 离线优先原则\n- 本地优先写入队列\n- 后台冲突自动合并\n- 异常状态持久重试',
      x_card_tag: 'offline-first',
    },
    {
      id: 'file-base',
      type: 'file',
      x: 640,
      y: 96,
      width: 268,
      height: 148,
      color: '2',
      file: 'AutoBase.ad',
    },
    {
      id: 'text-perf',
      type: 'text',
      x: 640,
      y: 312,
      width: 268,
      height: 146,
      color: '6',
      text: '### 性能预算 < 50ms\n- 交互感知延迟严格约束\n- 增量序列化开销测试\n- 主线程零阻塞计算',
    },
  ],
  edges: [
    {
      id: 'e-ref',
      fromNode: 'file-core',
      fromSide: 'right',
      toNode: 'file-base',
      toSide: 'left',
      label: '引用',
      x_edge_weight: 9,
    },
    {
      id: 'e-dep',
      fromNode: 'text-offline',
      fromSide: 'right',
      toNode: 'file-base',
      toSide: 'left',
      label: '依赖',
    },
    {
      id: 'e-der',
      fromNode: 'text-offline',
      fromSide: 'right',
      toNode: 'text-perf',
      toSide: 'left',
      label: '推导',
    },
  ],
  x_custom_meta: { generator: 'plan-066-test', keep: true },
}
fs.writeFileSync(showcaseCanvasPath, JSON.stringify(showcaseDoc, null, 2) + '\n', 'utf8')

// Seed a corrupt .canvas file
const corruptCanvasPath = path.join(ws, '损坏白板.canvas')
const corruptBytes = Buffer.from('{ "nodes": [ corrupted json', 'utf8')
fs.writeFileSync(corruptCanvasPath, corruptBytes)

// F-01 regression fixtures: malicious geometry XSS payload + null entry in nodes/edges
fs.writeFileSync(
  path.join(ws, '安全回归-xss.canvas'),
  JSON.stringify({
    nodes: [
      {
        id: 'n_geom',
        type: 'text',
        x: '10px"><img src=x onerror="window.__xss_geom=1"><div style="',
        y: 20,
        width: 220,
        height: 120,
        text: 'geom xss test',
      },
      null,
    ],
    edges: [null],
  }) + '\n',
  'utf8',
)

const sess = await ensureVue('v02', {
  ws,
  backEnv: {
    AUTO_JADE_USER_DATA_DIR: userDataDir,
    AUTO_JADE_LAYOUT_PREFS_PATH: path.join(userDataDir, 'layout-prefs.json'),
  },
})

const started = t0()
let browser = null
try {
  browser = await chromium.launch({ headless: true })
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await ctx.newPage()
  const pageErrors = []
  page.on('pageerror', (err) => pageErrors.push(String(err)))

  await page.goto(sess.url, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.jade-tree-file', { timeout: 8000 })

  // Open 核心规范.ad and make an UNSAVED dirty in-memory edit to verify live dirty-buffer preview
  await page.evaluate(() => {
    window.__autoJadeApp?.OpenLink?.('核心规范.ad')
  })
  await page.waitForSelector('.cm-content', { timeout: 6000 })
  await page.waitForFunction(() => {
    const p = String(window.__autoJadeStore?.active_path?.value ?? window.__autoJadeStore?.active_path ?? '')
    return p.endsWith('核心规范.ad')
  }, { timeout: 5000 })

  await page.evaluate(() => {
    const st = window.__autoJadeStore
    const cur = String(st?.active_body?.value ?? st?.active_body ?? '')
    st?.Edit?.(cur.trimEnd() + '\n- 内存脏缓冲实时同步校验\n')
  })

  // 1. Entry points: Ribbon -> Ctrl+Shift+C -> Ctrl+Shift+P Command Palette
  await page.click('.jade-ribbon-canvas')
  await page.waitForSelector('.jade-canvas-toolbar', { timeout: 5000 })
  r.check(await page.isVisible('.jade-canvas-overlay'), 'Ribbon button opens AutoCanvas overlay')

  await page.keyboard.press('Control+Shift+C')
  await page.waitForSelector('.jade-canvas-overlay', { state: 'detached', timeout: 4000 })
  r.check(!(await page.isVisible('.jade-canvas-overlay')), 'Ctrl+Shift+C toggles AutoCanvas closed')

  await page.keyboard.press('Control+Shift+C')
  await page.waitForSelector('.jade-canvas-overlay', { timeout: 4000 })
  r.check(await page.isVisible('.jade-canvas-overlay'), 'Ctrl+Shift+C reopens AutoCanvas')

  await page.click('.jade-canvas-close-btn')
  await page.waitForSelector('.jade-canvas-overlay', { state: 'detached', timeout: 4000 })

  // Command Palette entry
  await page.keyboard.press('Control+Shift+P')
  await page.waitForSelector('.jade-cmd-palette-input', { timeout: 4000 })
  await page.fill('.jade-cmd-palette-input', 'AutoCanvas')
  await page.keyboard.press('Enter')
  await page.waitForSelector('.jade-canvas-overlay', { timeout: 4000 })
  r.check(await page.isVisible('.jade-canvas-overlay'), 'Ctrl+Shift+P Command Palette opens AutoCanvas')

  // Load showcase board explicitly so screenshots & assertions are deterministic
  await page.selectOption('.jade-canvas-select', '架构思考.canvas')
  await page.waitForSelector('[data-node-id="file-core"]', { timeout: 5000 })
  await page.waitForSelector('[data-node-id="text-offline"]', { timeout: 5000 })

  // 2. Verify live dirty-buffer preview on file card
  const coreCardText = await page.locator('[data-node-id="file-core"]').innerText()
  r.check(coreCardText.includes('实时同步'), 'file card shows emerald 实时同步 live indicator')
  r.check(coreCardText.includes('内存脏缓冲实时同步校验'), 'file card renders unsaved dirty editor buffer in real time')

  // Select text-offline card so the floating mini-bar (`转为独立笔记 .ad | 配色 | 删除`) is visible for Dark & Light screenshots!
  await page.click('[data-node-id="text-offline"]')
  await page.waitForSelector('.jade-canvas-node-minibar', { timeout: 3000 })
  await page.waitForTimeout(120)

  // Ensure Dark theme explicitly before capturing Dark theme screenshot
  await page.evaluate(() => {
    const isDark = Boolean(window.__autoJadeApp?.dark_mode?.value)
    if (!isDark) window.__autoJadeApp?.ActToggleTheme?.()
  })
  await page.waitForTimeout(150)
  const darkShot = path.join(ARTIFACTS_DIR, 'v01-autocanvas-dark.png')
  await page.screenshot({ path: darkShot })
  r.check(fs.existsSync(darkShot) && fs.statSync(darkShot).size > 5000, 'Dark theme screenshot captured')

  // Switch explicitly to Light theme and capture Light screenshot
  await page.evaluate(() => {
    const isDark = Boolean(window.__autoJadeApp?.dark_mode?.value)
    if (isDark) window.__autoJadeApp?.ActToggleTheme?.()
  })
  await page.waitForTimeout(150)
  const lightShot = path.join(ARTIFACTS_DIR, 'v01-autocanvas-light.png')
  await page.screenshot({ path: lightShot })
  r.check(fs.existsSync(lightShot) && fs.statSync(lightShot).size > 5000, 'Light theme screenshot captured')

  // Restore Dark theme
  await page.evaluate(() => {
    const isDark = Boolean(window.__autoJadeApp?.dark_mode?.value)
    if (!isDark) window.__autoJadeApp?.ActToggleTheme?.()
  })
  await page.waitForTimeout(80)

  // 3. Drag node position + Undo (Ctrl+Z) + Redo (Ctrl+Y) + Save & reload preserving custom unknown fields
  const origPos = await page.evaluate(() => {
    const doc = window.__autoJadeCanvasEngine.getState().doc
    const n = doc.nodes.find((x) => x.id === 'text-perf')
    return { x: n.x, y: n.y }
  })
  const perfBox = await page.locator('[data-node-id="text-perf"]').boundingBox()
  r.check(Boolean(perfBox), 'text-perf card has valid bounding box')
  await page.mouse.move(perfBox.x + perfBox.width / 2, perfBox.y + 32)
  await page.mouse.down()
  await page.mouse.move(perfBox.x + perfBox.width / 2 + 60, perfBox.y + 72, { steps: 6 })
  await page.mouse.up()

  const movedPos = await page.evaluate(() => {
    const doc = window.__autoJadeCanvasEngine.getState().doc
    const n = doc.nodes.find((x) => x.id === 'text-perf')
    return { x: n.x, y: n.y }
  })
  r.check(movedPos.x > origPos.x + 20 && movedPos.y > origPos.y + 10, 'dragging node updates x/y coordinates')

  // Undo restores original coords; Redo reapplies moved coords
  await page.keyboard.press('Control+z')
  const undonePos = await page.evaluate(() => {
    const n = window.__autoJadeCanvasEngine.getState().doc.nodes.find((x) => x.id === 'text-perf')
    return { x: n.x, y: n.y }
  })
  r.eq(undonePos.x, origPos.x, 'Ctrl+Z undoes node drag x')
  r.eq(undonePos.y, origPos.y, 'Ctrl+Z undoes node drag y')

  await page.keyboard.press('Control+y')
  const redonePos = await page.evaluate(() => {
    const n = window.__autoJadeCanvasEngine.getState().doc.nodes.find((x) => x.id === 'text-perf')
    return { x: n.x, y: n.y }
  })
  r.eq(redonePos.x, movedPos.x, 'Ctrl+Y redoes node drag x')

  // Save via Ctrl+S and verify standard JSON Canvas 1.0 + unknown custom fields persisted on disk!
  await page.keyboard.press('Control+s')
  await page.waitForFunction(() => window.__autoJadeCanvasEngine?.getState?.().dirty === false, { timeout: 4000 })
  const savedOnDisk = JSON.parse(fs.readFileSync(showcaseCanvasPath, 'utf8'))
  r.check(Array.isArray(savedOnDisk.nodes) && Array.isArray(savedOnDisk.edges), 'saved .canvas has standard JSON Canvas 1.0 nodes/edges arrays')
  r.eq(savedOnDisk.x_custom_meta?.generator, 'plan-066-test', 'unknown top-level extension field preserved verbatim')
  r.eq(savedOnDisk.nodes.find((n) => n.id === 'file-core')?.x_node_priority, 'P0', 'unknown node-level extension field preserved verbatim')
  r.eq(savedOnDisk.edges.find((e) => e.id === 'e-ref')?.x_edge_weight, 9, 'unknown edge-level extension field preserved verbatim')
  r.eq(savedOnDisk.nodes.find((n) => n.id === 'text-perf')?.x, movedPos.x, 'moved node position persisted to disk')

  // 4. Card-to-Note (`转为独立笔记 .ad`): collision refusal + exclusive create + in-place conversion to file node
  await page.click('[data-node-id="text-offline"]')
  await page.click('.jade-canvas-promote-btn')
  await page.waitForSelector('.jade-canvas-promote-modal', { timeout: 3000 })

  // Attempt collision first
  await page.fill('.jade-canvas-promote-modal .jade-canvas-modal-input', '已存在笔记.ad')
  await page.click('.jade-canvas-promote-confirm')
  await page.waitForSelector('.jade-canvas-modal-err', { timeout: 3000 })
  r.eq(fs.readFileSync(existingNotePath, 'utf8'), existingNoteOrig, 'Card-to-Note collision refuses overwrite of existing .ad')

  // F-02 regression: reject hidden dotdirs (.auto-jade/evil.ad) & dotfiles (.hidden.ad) with ZERO disk writes
  const dotdirRes = await page.evaluate(async () => {
    const r1 = await window.__autoJadeCanvasEngine.promoteNodeToAd('text-offline', '.auto-jade/evil.ad')
    const r2 = await window.__autoJadeCanvasEngine.promoteNodeToAd('text-offline', '.hidden.ad')
    return { r1, r2 }
  })
  r.eq(dotdirRes.r1.ok, false, 'F-02: promoteNodeToAd rejects .auto-jade/evil.ad')
  r.eq(dotdirRes.r2.ok, false, 'F-02: promoteNodeToAd rejects .hidden.ad')
  r.check(!fs.existsSync(path.join(ws, '.auto-jade', 'evil.ad')), 'F-02: .auto-jade/evil.ad not written to disk')
  r.check(!fs.existsSync(path.join(ws, '.hidden.ad')), 'F-02: .hidden.ad not written to disk')

  // Now promote to fresh .ad file
  await page.fill('.jade-canvas-promote-modal .jade-canvas-modal-input', '离线优先原则.ad')
  await page.click('.jade-canvas-promote-confirm')
  await page.waitForSelector('.jade-canvas-promote-modal', { state: 'detached', timeout: 4000 })
  const promotedFile = path.join(ws, '离线优先原则.ad')
  r.check(fs.existsSync(promotedFile), 'Card-to-Note exclusively creates new .ad file on disk')
  r.check(fs.readFileSync(promotedFile, 'utf8').includes('离线优先原则'), 'new .ad file contains original card markdown')
  const promotedNode = await page.evaluate(() =>
    window.__autoJadeCanvasEngine.getState().doc.nodes.find((n) => n.id === 'text-offline'),
  )
  r.eq(promotedNode.type, 'file', 'promoted node converted in-place to type:file')
  r.eq(promotedNode.file, '离线优先原则.ad', 'promoted node points to newly created .ad file')
  r.eq(promotedNode.x_card_tag, 'offline-first', 'promoted node preserves custom extension fields')

  // 5. Create new .canvas via UI modal, add group/text/file/edge, and test 1-hop graph import (deduplicated)
  await page.click('.jade-canvas-new-btn')
  await page.waitForSelector('.jade-canvas-new-modal', { timeout: 3000 })
  await page.fill('.jade-canvas-new-modal .jade-canvas-modal-input', '图谱白板')
  await page.click('[data-modal-confirm="new"]')
  await page.waitForSelector('.jade-canvas-new-modal', { state: 'detached', timeout: 4000 })
  r.check(fs.existsSync(path.join(ws, '图谱白板.canvas')), 'UI modal exclusively creates 图谱白板.canvas')

  await page.click('.jade-canvas-add-group')
  await page.click('.jade-canvas-add-text')
  await page.click('.jade-canvas-add-file')
  await page.waitForSelector('.jade-canvas-file-picker', { timeout: 3000 })
  await page.click('[data-pick-doc="AutoBase.ad"]')
  await page.waitForSelector('.jade-canvas-file-picker', { state: 'detached', timeout: 3000 })

  const afterAdd = await page.evaluate(() => {
    const doc = window.__autoJadeCanvasEngine.getState().doc
    const t = doc.nodes.find((n) => n.type === 'text')
    const f = doc.nodes.find((n) => n.type === 'file')
    window.__autoJadeCanvasEngine.connectNodes(t.id, f.id, { label: '手工连线' })
    return window.__autoJadeCanvasEngine.getState()
  })
  r.eq(afterAdd.nodeCount, 3, 'added group + text + file nodes')
  r.eq(afterAdd.edgeCount, 1, 'connected text and file nodes with labeled edge')

  // Click 从 1 跳图谱导入 (active doc is 核心规范.ad; neighbors: AutoBase.ad outlink + 性能基准.ad backlink)
  await page.click('.jade-canvas-import-graph')
  await page.waitForFunction(() => {
    const doc = window.__autoJadeCanvasEngine?.getState?.().doc
    return doc?.nodes?.some((n) => n.file === '性能基准.ad')
  }, { timeout: 4000 })
  const afterImport1 = await page.evaluate(() => window.__autoJadeCanvasEngine.getState())
  const fileNodes1 = afterImport1.doc.nodes.filter((n) => n.type === 'file').map((n) => n.file)
  r.check(fileNodes1.includes('核心规范.ad') && fileNodes1.includes('AutoBase.ad') && fileNodes1.includes('性能基准.ad'), '1-hop graph import adds center doc + outgoing & incoming neighbors')
  r.eq(fileNodes1.filter((f) => f === 'AutoBase.ad').length, 1, '1-hop graph import does not duplicate existing AutoBase.ad file node')

  // Click again -> zero duplicate nodes/edges
  await page.click('.jade-canvas-import-graph')
  await page.waitForTimeout(100)
  const afterImport2 = await page.evaluate(() => window.__autoJadeCanvasEngine.getState())
  r.eq(afterImport2.nodeCount, afterImport1.nodeCount, 'repeat 1-hop graph import adds zero duplicate nodes')
  r.eq(afterImport2.edgeCount, afterImport1.edgeCount, 'repeat 1-hop graph import adds zero duplicate edges')

  // 6. Corrupt .canvas guard: shows amber banner, disables Save, zero silent overwrite
  await page.selectOption('.jade-canvas-select', '损坏白板.canvas')
  await page.waitForSelector('.jade-canvas-corrupt-banner', { timeout: 4000 })
  r.check(await page.isVisible('.jade-canvas-corrupt-banner'), 'corrupt .canvas displays amber warning banner')
  r.check(await page.isDisabled('.jade-canvas-save-btn'), 'Save button disabled on corrupt .canvas')
  await page.keyboard.press('Control+s')
  await page.waitForTimeout(80)
  r.check(eqBuf(readBytes(corruptCanvasPath), corruptBytes), 'corrupt .canvas untouched after open & Ctrl+S (ZERO silent overwrite)')

  // 7. F-01 regression: malicious geometry string XSS + null nodes/edges renders with ZERO XSS & ZERO pageerror
  await page.selectOption('.jade-canvas-select', '安全回归-xss.canvas')
  await page.waitForSelector('[data-node-id="n_geom"]', { timeout: 4000 })
  const xssState = await page.evaluate(() => ({
    xssFired: window.__xss_geom,
    nodeLeft: document.querySelector('[data-node-id="n_geom"]')?.style?.left,
  }))
  r.eq(xssState.xssFired, undefined, 'F-01: geometry attribute injection does NOT execute JS (window.__xss_geom === undefined)')
  r.check(/^-?\d+px$/.test(xssState.nodeLeft || ''), 'F-01: geometry style coerced to safe finite pixel value')
  r.eq(pageErrors.length, 0, 'F-01: null nodes/edges + malformed geometry produce ZERO pageerrors')

  // 8. F-04a regression: inline edit + immediate Ctrl+S (without blur) commits & saves typed text to disk
  await page.dblclick('[data-card-body="n_geom"]')
  await page.waitForSelector('.jade-canvas-inline-editor', { timeout: 3000 })
  await page.fill('.jade-canvas-inline-editor', 'TYPED_BEFORE_CTRL_S_F04A')
  await page.keyboard.press('Control+s')
  await page.waitForFunction(() => window.__autoJadeCanvasEngine?.getState?.().dirty === false, { timeout: 4000 })
  const savedAfterCtrlS = JSON.parse(fs.readFileSync(path.join(ws, '安全回归-xss.canvas'), 'utf8'))
  r.eq(savedAfterCtrlS.nodes[0]?.text, 'TYPED_BEFORE_CTRL_S_F04A', 'F-04a: Ctrl+S during inline edit commits & persists typed text')

  // 9. F-04b regression: saving an unsaved scratch canvas (!currentPath) with cards preserves all cards on disk
  await page.evaluate(() => {
    const eng = window.__autoJadeCanvasEngine
    eng.currentPath = ''
    eng.expectedVersion = ''
    eng.corrupt = false
    eng.doc = { nodes: [], edges: [] }
    eng.addTextNode('### 草稿卡片保留测试', '4')
    eng.render()
  })
  await page.click('.jade-canvas-save-btn')
  await page.waitForSelector('.jade-canvas-new-modal', { timeout: 3000 })
  await page.fill('.jade-canvas-new-modal .jade-canvas-modal-input', 'scratch-saved.canvas')
  await page.click('[data-modal-confirm="new"]')
  await page.waitForSelector('.jade-canvas-new-modal', { state: 'detached', timeout: 4000 })
  const scratchDisk = JSON.parse(fs.readFileSync(path.join(ws, 'scratch-saved.canvas'), 'utf8'))
  r.eq(scratchDisk.nodes.length, 1, 'F-04b: saving scratch canvas preserves in-memory nodes on disk')
  r.check(String(scratchDisk.nodes[0]?.text || '').includes('草稿卡片保留测试'), 'F-04b: scratch canvas card text preserved verbatim')

  // 10. File card ↗ jump-to-source opens AutoBase.ad and closes canvas overlay
  await page.selectOption('.jade-canvas-select', '架构思考.canvas')
  await page.waitForSelector('[data-node-id="file-base"]', { timeout: 4000 })
  await page.click('[data-node-id="file-base"] .jade-canvas-jump-btn')
  await page.waitForSelector('.jade-canvas-overlay', { state: 'detached', timeout: 4000 })
  await page.waitForFunction(() => {
    const p = String(window.__autoJadeStore?.active_path?.value ?? window.__autoJadeStore?.active_path ?? '')
    return p.endsWith('AutoBase.ad')
  }, { timeout: 4000 })
  r.check(true, 'clicking ↗ on file card closes canvas and opens target document AutoBase.ad')

  // 8. Layered Escape: first deselects selected node, second closes AutoCanvas and returns focus to .cm-content
  await page.keyboard.press('Control+Shift+C')
  await page.waitForSelector('[data-node-id="text-perf"]', { timeout: 4000 })
  await page.click('[data-node-id="text-perf"]')
  await page.keyboard.press('Escape')
  r.check(await page.isVisible('.jade-canvas-overlay'), 'first Escape deselects active node without closing AutoCanvas')
  await page.keyboard.press('Escape')
  await page.waitForSelector('.jade-canvas-overlay', { state: 'detached', timeout: 4000 })
  const focusedInCm = await page.evaluate(() => Boolean(document.activeElement?.closest('.cm-content')))
  r.check(focusedInCm, 'second Escape closes AutoCanvas and returns focus cleanly to .cm-content')
} finally {
  if (browser) await browser.close()
  await sess.stop()
  fs.rmSync(tmpRoot, { recursive: true, force: true })
  const wallMs = Math.round(t0() - started)
  r.check(wallMs <= 10000, `wall time within 10s budget (${wallMs} ms)`)
  r.finish({ wallMs, prepMs: sess.prepMs })
}
