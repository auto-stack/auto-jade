// PLAN-063 · V-02 / AC-02 (Vue track, headless Chromium + compiled Rust backend)
// Verifies AutoBase (.jade-base-overlay):
//   - Opening via Ribbon (.jade-ribbon-base), Ctrl+Shift+K, and Ctrl+Shift+P Command Palette
//   - Escape closes AutoBase and returns focus cleanly to .cm-content
//   - Table view (.jade-base-table): sorting, filtering, inline editing (status / priority / tags)
//   - Clean open-tab sync: editing an open clean tab via AutoBase updates its buffer & disk_version without turning dirty
//   - Kanban view (.jade-base-kanban): HTML5 drag-and-drop across columns persists to disk (body byte-identical) & survives page reload
//   - Kanban + 新建文档: exclusive creation pre-populated with column status frontmatter
//   - Gallery view (.jade-base-gallery): responsive cards with pills/excerpt/tags, click-to-open
//   - Dirty-tab safety guard (.jade-base-dirty-guard): refuses writeback on dirty open tab with ZERO disk writes
//   - Dark & Light screenshots saved to /home/zpm/autostack/plan-artifacts/plan-063/
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { ARTIFACTS_DIR, eqBuf, HERE, readBytes, recorder, t0 } from './lib/recorder.mjs'
import { BACK_PORT, ensureVue, FRONT_PORT } from './lib/session.mjs'

const r = recorder('063-v02-table-kanban-gallery-vue')
const RUNTIME = path.join(HERE, '.runtime', 'v02-vue')
fs.rmSync(RUNTIME, { recursive: true, force: true })
fs.mkdirSync(ARTIFACTS_DIR, { recursive: true })

const ws = path.join(RUNTIME, 'ws')
const dataDir = path.join(RUNTIME, 'data')
fs.mkdirSync(path.join(ws, 'arch'), { recursive: true })
fs.mkdirSync(path.join(ws, 'notes'), { recursive: true })
fs.mkdirSync(path.join(ws, 'guide'), { recursive: true })
fs.mkdirSync(dataDir, { recursive: true })

const archBody = '# Local-First 状态同步引擎\n\n采用确定性版本门控与本地事务日志，保证 [[YAML 增量无损写入器]] 零数据丢失。\n'
fs.writeFileSync(
  path.join(ws, 'arch/sync-engine.ad'),
  [
    '---',
    'title: Local-First 状态同步引擎',
    'status: 待办',
    'priority: P0',
    'tags:',
    '  - 架构',
    '  - 核心',
    '---',
    '',
  ].join('\n') + archBody.slice(0),
  'utf8',
)
// Overwrite cleanly without extra blank line between --- and #
const syncBodyBytes = Buffer.from(archBody, 'utf8')
fs.writeFileSync(
  path.join(ws, 'arch/sync-engine.ad'),
  Buffer.concat([
    Buffer.from('---\ntitle: Local-First 状态同步引擎\nstatus: 待办\npriority: P0\ntags:\n  - 架构\n  - 核心\n---\n', 'utf8'),
    syncBodyBytes,
  ]),
)

fs.writeFileSync(
  path.join(ws, 'arch/yaml-writer.ad'),
  [
    '---',
    'title: YAML 增量无损写入器',
    'status: 进行中',
    'priority: P0',
    'tags:',
    '  - 架构',
    '---',
    '# YAML 增量无损写入器',
    '',
    '仅改写 [0, fmEnd) 字节区间，正文与 UTF-8 BOM / CRLF 100% 逐字节恒等。',
    '',
  ].join('\n'),
  'utf8',
)

fs.writeFileSync(
  path.join(ws, 'notes/file-watch.md'),
  [
    '---',
    'title: 文件监听防抖机制',
    'status: 进行中',
    'priority: P1',
    'tags:',
    '  - 核心',
    '---',
    '# 文件监听防抖机制',
    '',
    '合并高频磁盘变更事件，避免外部同步触发无谓重载与闪烁。',
    '',
  ].join('\n'),
  'utf8',
)

fs.writeFileSync(
  path.join(ws, 'notes/gallery-cache.ad'),
  [
    '---',
    'title: 画廊视图摘要缓存',
    'status: 已完成',
    'priority: P1',
    'tags:',
    '  - 前端',
    '---',
    '# 画廊视图摘要缓存',
    '',
    '响应式卡片网格与两行正文摘要提取，兼顾明暗主题视觉对比度。',
    '',
  ].join('\n'),
  'utf8',
)

fs.writeFileSync(
  path.join(ws, 'guide/quick-start.md'),
  [
    '---',
    'title: 快速入门指南',
    'status: 已完成',
    'priority: P2',
    'tags:',
    '  - 文档',
    '---',
    '# 快速入门指南',
    '',
    '零云锁死、纯本地纯文本的多维数据库视图上手手册。',
    '',
  ].join('\n'),
  'utf8',
)

fs.writeFileSync(
  path.join(ws, 'notes/legacy-sync.md'),
  [
    '---',
    'title: 旧版同步协议弃用',
    'status: 归档',
    'priority: P2',
    'tags:',
    '  - 网络',
    '---',
    '# 旧版同步协议弃用',
    '',
    '已全面迁移至 PLAN-044 条件版本原子替换写入通道。',
    '',
  ].join('\n'),
  'utf8',
)

const wallStart = t0()
let prepMs = 0
const browser = await chromium.launch({ headless: true })

try {
  const sess = await ensureVue('v02-base', {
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
    page.on('pageerror', (err) => pageErrors.push(String(err)))
    page.on('request', (req) => {
      const u = req.url()
      if (!u.startsWith('http://127.0.0.1') && !u.startsWith('http://localhost') && !u.startsWith('data:') && !u.startsWith('blob:')) {
        externalReqs.push(u)
      }
    })

    await page.goto(sess.url)
    await page.locator('.jade-ribbon').waitFor({ state: 'visible', timeout: 10000 })

    // Open arch/yaml-writer.ad so editor has an active clean tab
    await page.evaluate(() => window.__autoJadeStore.Open('arch/yaml-writer.ad'))
    for (let i = 0; i < 60; i++) {
      if ((await page.evaluate(() => window.__autoJadeStore.active_path.value)) === 'arch/yaml-writer.ad') break
      await page.waitForTimeout(20)
    }
    await page.locator('.cm-content').waitFor({ state: 'visible', timeout: 5000 })

    // 1. Open via Ribbon icon -> Escape returns focus to .cm-content
    await page.locator('.jade-ribbon-base').click()
    await page.locator('.jade-base-table').waitFor({ state: 'visible', timeout: 4000 })
    const tableRowCount = await page.locator('.jade-base-table tbody tr').count()
    r.eq(tableRowCount, 6, 'Ribbon opens AutoBase Table showing all 6 workspace docs')

    await page.keyboard.press('Escape')
    await page.locator('.jade-base-overlay').waitFor({ state: 'hidden', timeout: 3000 })
    await page.waitForTimeout(80)
    const focusedCmAfterEsc = await page.evaluate(() => Boolean(document.activeElement?.closest?.('.cm-content')))
    r.eq(focusedCmAfterEsc, true, 'Escape closes AutoBase and returns focus to .cm-content')

    // 2. Open via Ctrl+Shift+K -> Escape -> Open via Ctrl+Shift+P Command Palette
    await page.keyboard.press('Control+Shift+K')
    await page.locator('.jade-base-table').waitFor({ state: 'visible', timeout: 4000 })
    r.check(true, 'Ctrl+Shift+K opens AutoBase')
    await page.keyboard.press('Escape')
    await page.locator('.jade-base-overlay').waitFor({ state: 'hidden', timeout: 3000 })

    await page.keyboard.press('Control+Shift+P')
    await page.locator('.jade-cmd-palette-input').waitFor({ state: 'visible', timeout: 3000 })
    await page.locator('.jade-cmd-palette-input').fill('AutoBase')
    await page.waitForTimeout(60)
    await page.keyboard.press('Enter')
    await page.locator('.jade-base-table').waitFor({ state: 'visible', timeout: 4000 })
    r.check(true, 'Ctrl+Shift+P Command Palette opens AutoBase')

    // Capture Dark Table screenshot
    await page.waitForTimeout(80)
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v01-base-table-dark.png') })

    // 3. Table sorting & filtering
    await page.locator('.jade-base-table thead th[data-sort-col="priority"]').click()
    await page.waitForTimeout(60)
    const firstPrioAsc = await page.locator('.jade-base-table tbody tr').first().locator('.jade-base-cell-priority').inputValue()
    r.eq(firstPrioAsc, 'P0', 'sorting by priority ascending puts P0 first')

    await page.locator('.jade-base-filter-folder').selectOption('arch')
    await page.waitForTimeout(50)
    r.eq(await page.locator('.jade-base-table tbody tr').count(), 2, 'folder filter arch shows 2 docs')
    await page.locator('.jade-base-filter-folder').selectOption('')
    await page.waitForTimeout(50)

    await page.locator('.jade-base-filter-search').fill('防抖')
    await page.waitForTimeout(50)
    r.eq(await page.locator('.jade-base-table tbody tr').count(), 1, 'search filter narrows to 1 matching doc')
    await page.locator('.jade-base-search-clear').click()
    await page.waitForTimeout(50)
    r.eq(await page.locator('.jade-base-table tbody tr').count(), 6, 'clearing search restores all 6 docs')

    // 4. Table inline edit: update priority & add tag on OPEN CLEAN tab arch/yaml-writer.ad
    const yamlRow = page.locator('.jade-base-table tbody tr[data-path="arch/yaml-writer.ad"]')
    await yamlRow.locator('.jade-base-cell-priority').selectOption('P1')
    await page.waitForTimeout(160)
    await yamlRow.locator('.jade-base-tag-add-btn').click()
    await yamlRow.locator('.jade-base-tag-input').fill('里程碑')
    await yamlRow.locator('.jade-base-tag-input').press('Enter')
    await page.waitForTimeout(180)

    const yamlDisk = fs.readFileSync(path.join(ws, 'arch/yaml-writer.ad'), 'utf8')
    r.check(yamlDisk.includes('priority: P1'), 'inline table priority edit persisted to disk')
    r.check(yamlDisk.includes('- 里程碑'), 'inline table tag add persisted to disk')

    const cleanSyncState = await page.evaluate(() => ({
      activePath: window.__autoJadeStore.active_path.value,
      activeDirty: window.__autoJadeStore.active_dirty.value,
      activeBody: window.__autoJadeStore.active_body.value,
    }))
    r.eq(cleanSyncState.activePath, 'arch/yaml-writer.ad', 'open tab remains active')
    r.eq(cleanSyncState.activeDirty, false, 'clean open tab stays dirty=false after AutoBase patch')
    r.check(
      cleanSyncState.activeBody.includes('priority: P1') && cleanSyncState.activeBody.includes('- 里程碑'),
      'clean open tab buffer synced with updated frontmatter',
    )

    // 5. Switch to Kanban View -> Capture Dark & Light screenshots
    await page.locator('.jade-base-view-kanban').click()
    await page.locator('.jade-base-kanban').waitFor({ state: 'visible', timeout: 3000 })
    await page.waitForTimeout(100)
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v02-base-kanban-dark.png') })

    await page.evaluate(() => window.__autoJadeApp.ActToggleTheme())
    await page.waitForTimeout(120)
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v02-base-kanban-light.png') })
    await page.evaluate(() => window.__autoJadeApp.ActToggleTheme())
    await page.waitForTimeout(100)

    // 6. Kanban HTML5 drag-and-drop: drag arch/sync-engine.ad from 待办 -> 进行中
    const srcCard = page.locator('.jade-base-kanban-card[data-path="arch/sync-engine.ad"]')
    const dstCol = page.locator('.jade-base-kanban-col[data-status="进行中"]')
    await srcCard.dragTo(dstCol)
    await page.waitForTimeout(220)

    const movedCardInProg = await page.locator('.jade-base-kanban-col[data-status="进行中"] .jade-base-kanban-card[data-path="arch/sync-engine.ad"]').count()
    r.eq(movedCardInProg, 1, 'Kanban drag-and-drop moves arch/sync-engine.ad into 进行中 column')
    const syncDiskBuf = readBytes(path.join(ws, 'arch/sync-engine.ad'))
    const syncDiskStr = syncDiskBuf.toString('utf8')
    r.check(syncDiskStr.includes('status: 进行中'), 'Kanban drag-and-drop persists status: 进行中 to disk')
    const closeIdx = syncDiskBuf.indexOf(Buffer.from('\n---\n', 'utf8'))
    r.check(closeIdx > 0 && eqBuf(syncDiskBuf.subarray(closeIdx + 5), syncBodyBytes), 'Kanban drag-and-drop keeps body 100% byte-for-byte identical')

    // 7. Kanban + 新建文档 inside 待办 column
    await page.locator('.jade-base-kanban-add-btn[data-status="待办"]').click()
    await page.locator('.jade-base-kanban-create-form .jade-base-create-title-input').fill('看板新建任务')
    await page.locator('.jade-base-kanban-create-form .jade-base-create-submit').click()
    await page.waitForTimeout(240)

    const createdFile = path.join(ws, '看板新建任务.ad')
    r.eq(fs.existsSync(createdFile), true, 'Kanban + 新建文档 creates exclusive .ad file on disk')
    const createdText = fs.readFileSync(createdFile, 'utf8')
    r.check(createdText.includes('status: 待办'), 'newly created Kanban card pre-populated with status: 待办')
    const createdCardVisible = await page.locator('.jade-base-kanban-col[data-status="待办"] .jade-base-kanban-card[data-path="看板新建任务.ad"]').count()
    r.eq(createdCardVisible, 1, 'newly created Kanban card appears immediately in 待办 column')

    // 8. Reload page and verify persisted Kanban view & dragged card status survive reload
    await page.reload()
    await page.locator('.jade-ribbon').waitFor({ state: 'visible', timeout: 10000 })
    await page.locator('.jade-ribbon-base').click()
    await page.locator('.jade-base-kanban').waitFor({ state: 'visible', timeout: 4000 })
    const persistedMovedCard = await page.locator('.jade-base-kanban-col[data-status="进行中"] .jade-base-kanban-card[data-path="arch/sync-engine.ad"]').count()
    r.eq(persistedMovedCard, 1, 'Kanban view mode and dragged status persist across full page reload')

    // 9. Gallery view: switch, capture screenshot, click card to open
    await page.locator('.jade-base-view-gallery').click()
    await page.locator('.jade-base-gallery').waitFor({ state: 'visible', timeout: 3000 })
    await page.waitForTimeout(100)
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v03-base-gallery-dark.png') })

    const galleryCount = await page.locator('.jade-base-gallery-card').count()
    r.eq(galleryCount, 7, 'Gallery renders all 7 cards (6 initial + 1 newly created)')
    await page.locator('.jade-base-gallery-card[data-path="notes/file-watch.md"]').click()
    await page.locator('.jade-base-overlay').waitFor({ state: 'hidden', timeout: 3000 })
    for (let i = 0; i < 60; i++) {
      if ((await page.evaluate(() => window.__autoJadeStore.active_path.value)) === 'notes/file-watch.md') break
      await page.waitForTimeout(20)
    }
    r.eq(await page.evaluate(() => window.__autoJadeStore.active_path.value), 'notes/file-watch.md', 'clicking Gallery card closes AutoBase and opens doc')

    // 10. Dirty-tab safety guard: dirty notes/file-watch.md in editor -> AutoBase refuses writeback with ZERO disk writes
    const dirtyFileBefore = readBytes(path.join(ws, 'notes/file-watch.md'))
    await page.evaluate(() => {
      const cur = window.__autoJadeStore.active_body.value
      window.__autoJadeStore.Edit(cur + '\n未保存的本地编辑内容\n')
    })
    await page.waitForTimeout(60)
    r.eq(await page.evaluate(() => window.__autoJadeStore.active_dirty.value), true, 'target tab is now dirty in editor')

    await page.keyboard.press('Control+Shift+K')
    await page.locator('.jade-base-overlay').waitFor({ state: 'visible', timeout: 3000 })
    await page.locator('.jade-base-view-table').click()
    await page.locator('.jade-base-table').waitFor({ state: 'visible', timeout: 3000 })

    const dirtyRow = page.locator('.jade-base-table tbody tr[data-path="notes/file-watch.md"]')
    await dirtyRow.locator('.jade-base-cell-status').selectOption('已完成')
    await page.waitForTimeout(160)

    const guardVisible = await page.locator('.jade-base-dirty-guard').isVisible()
    r.eq(guardVisible, true, 'dirty-tab guard displays amber warning banner (.jade-base-dirty-guard)')
    r.check(eqBuf(readBytes(path.join(ws, 'notes/file-watch.md')), dirtyFileBefore), 'dirty-tab guard performs ZERO disk writes')
    const snappedStatus = await dirtyRow.locator('.jade-base-cell-status').inputValue()
    r.eq(snappedStatus, '进行中', 'dirty-tab guard reverts status dropdown back to original value')

    r.eq(pageErrors.length, 0, 'zero uncaught page errors', pageErrors.join('; '))
    r.eq(externalReqs.length, 0, 'zero external network requests', externalReqs.join('; '))
  } finally {
    await sess.stop()
  }
} finally {
  await browser.close()
  r.finish({ wallMs: Math.round(t0() - wallStart), prepMs })
}
