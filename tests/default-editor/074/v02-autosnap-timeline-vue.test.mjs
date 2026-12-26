// tests/default-editor/074/v02-autosnap-timeline-vue.test.mjs
// V-02/AC-02: Headless Chromium E2E test for PLAN-074 AutoSnap Vault Snapshots & Visual Diff Timeline:
//   - Opening via Ctrl+Shift+Y, Left Ribbon (.jade-ribbon-snapshots), Command Palette, and HistoryPanel button
//   - Focus & keystroke isolation: opening blurs .cm-content & focuses .jade-snap-shell
//   - Creating named snapshots with inline label input, verifying KPI pills & timeline cards
//   - Live workspace mutations (A/M/D) reflected in filter pills, search box, SHA-256 verified badge, & color-coded unified diff
//   - Genuine Dark & Light screenshots in /home/zpm/autostack/plan-artifacts/plan-074/
//   - Clicking "恢复为新副本" creates non-colliding copy without mutating original
//   - Dirty tab protection blocks "安全恢复到当前文件" with explicit warning banner (zero silent overwrite)
//   - Clean open tab executes "安全恢复到当前文件" & syncs live via BaseSyncCleanTab (zero dirty flag)
//   - Strict XSS escaping for snapshot labels & document diff content (window.__xss074 === undefined)
//   - Inline delete confirmation deletes snapshot cleanly without touching workspace docs
//   - Overlay mutual exclusion (Ctrl+Shift+R / Ctrl+Shift+H) & Escape returning focus to .cm-content
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { ARTIFACTS_DIR, recorder, sha256, t0 } from './lib/recorder.mjs'
import { ensureVue } from './lib/session.mjs'

const CASE_ID = '074-v02-autosnap-timeline-vue'
const r = recorder(CASE_ID)

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jade074-v02-'))
const ws = path.join(tmpRoot, 'ws')
const userDataDir = path.join(tmpRoot, 'userdata')

fs.mkdirSync(path.join(ws, 'architecture'), { recursive: true })
fs.mkdirSync(path.join(ws, 'workflows'), { recursive: true })
fs.mkdirSync(path.join(ws, 'archive'), { recursive: true })
fs.mkdirSync(userDataDir, { recursive: true })
fs.mkdirSync(ARTIFACTS_DIR, { recursive: true })

// Initial rich vault documents matching mockup visual clarity
const pkmCoreV1 = [
  '# AutoJade Core Architecture',
  '',
  '## 存储引擎设计',
  '- 采用全量目录拷贝备份，占用空间大',
  '',
  '### 快照版本控制与索引',
  '- 支持本地单文件版本历史保护',
].join('\n') + '\n'
fs.writeFileSync(path.join(ws, 'architecture', 'pkm-core.ad'), pkmCoreV1, 'utf8')
const pkmCoreV1Sha = sha256(Buffer.from(pkmCoreV1, 'utf8'))

const readmeV1 = [
  '# AutoJade 知识库',
  '',
  '本地优先、双格式（.ad / .md）无损知识库编辑器。',
  '状态：v2.3 稳定基线',
].join('\n') + '\n'
fs.writeFileSync(path.join(ws, 'README.md'), readmeV1, 'utf8')
const readmeV1Sha = sha256(Buffer.from(readmeV1, 'utf8'))

const canvasV1 = JSON.stringify({ nodes: [{ id: 'sync-1', type: 'text', text: 'Daily Sync v1', x: 0, y: 0, width: 220, height: 100 }], edges: [] }, null, 2) + '\n'
fs.writeFileSync(path.join(ws, 'workflows', 'daily-sync.canvas'), canvasV1, 'utf8')

const legacyV1 = [
  '# Legacy Vault v1',
  '',
  '旧版归档说明文档，待整理清理。',
].join('\n') + '\n'
fs.writeFileSync(path.join(ws, 'archive', 'legacy-v1.md'), legacyV1, 'utf8')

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
  await page.waitForSelector('.jade-ribbon-snapshots', { timeout: 10000 })
  await page.waitForFunction(() => Boolean(window.__autoJadeApp && window.__autoJadeStore), undefined, { timeout: 8000 })

  // Open README.md so .cm-content is mounted and active
  await page.evaluate(async () => {
    const app = window.__autoJadeApp
    const st = window.__autoJadeStore
    app?.OpenLink?.('README.md')
    for (let i = 0; i < 60; i++) {
      if ((st?.active_path?.value ?? st?.active_path) === 'README.md') break
      await new Promise((res) => setTimeout(res, 25))
    }
  })
  await page.waitForSelector('.cm-content', { timeout: 6000 })
  await page.waitForTimeout(80)

  // Ensure Dark theme initially
  const isDarkInit = await page.evaluate(() => document.documentElement.classList.contains('dark'))
  if (!isDarkInit) {
    await page.evaluate(() => window.__autoJadeApp?.ActToggleTheme?.())
    await page.waitForFunction(() => document.documentElement.classList.contains('dark'), undefined, { timeout: 4000 })
  }

  // 1. Open AutoSnap via Ctrl+Shift+Y from focused .cm-content & verify focus isolation
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+Shift+KeyY')
  await page.waitForSelector('.jade-snap-shell', { timeout: 5000 })
  r.check(await page.locator('.jade-snap-overlay').isVisible(), 'Ctrl+Shift+Y opens AutoSnap overlay')

  await page.waitForFunction(
    () => Boolean(document.activeElement?.closest('.jade-snap-shell')) && !document.activeElement?.closest('.cm-editor'),
    undefined,
    { timeout: 3000 },
  )
  r.check(true, 'Opening AutoSnap immediately blurs .cm-content and focuses .jade-snap-shell')

  // Verify empty initial state (0 snapshots)
  const kpiInit = await page.locator('.jade-snap-kpi-storage').textContent()
  r.check(Boolean(kpiInit?.includes('0 个快照')), 'Initial empty vault shows 0 个快照')

  // 2. Create two baseline snapshots so timeline looks rich (v2.3 & v2.4)
  await page.locator('.jade-snap-label-input').fill('架构重构基线')
  await page.locator('.jade-snap-create-btn').click()
  await page.waitForSelector('.jade-snap-tl-row', { timeout: 5000 })

  await page.locator('.jade-snap-label-input').fill('v2.4 目录整理前')
  await page.locator('.jade-snap-create-btn').click()
  await page.waitForFunction(() => document.querySelectorAll('.jade-snap-tl-row').length === 2, undefined, { timeout: 5000 })
  r.eq(await page.locator('.jade-snap-tl-row').count(), 2, 'Timeline displays 2 created snapshots newest-first')

  // 3. Mutate workspace on disk (Modify pkm-core.ad & README.md & canvas, Add new plan doc, Delete legacy-v1.md)
  fs.writeFileSync(
    path.join(ws, 'architecture', 'pkm-core.ad'),
    [
      '# AutoJade Core Architecture',
      '',
      '## 存储引擎设计',
      '- 启用 Content-Addressed SHA-256 去重快照',
      '- 支持可视化时间轴 Diff 与单文件原子恢复',
      '- 防 XSS 测试 <img src=x onerror=window.__xss074=1>',
      '',
      '### 快照版本控制与索引',
      '- 支持本地单文件版本历史保护',
    ].join('\n') + '\n',
    'utf8',
  )
  fs.writeFileSync(
    path.join(ws, 'README.md'),
    [
      '# AutoJade 知识库',
      '',
      '本地优先、双格式（.ad / .md）无损知识库编辑器。',
      '状态：v2.4 已启用 AutoSnap 内容寻址快照',
    ].join('\n') + '\n',
    'utf8',
  )
  fs.mkdirSync(path.join(ws, 'plans'), { recursive: true })
  fs.writeFileSync(path.join(ws, 'plans', 'plan-074-autosnap.md'), '# PLAN-074 AutoSnap\n\nContent-addressed vault snapshots.\n', 'utf8')
  fs.rmSync(path.join(ws, 'archive', 'legacy-v1.md'))

  // Refresh AutoSnap list & diff
  await page.evaluate(() => window.__autoJadeSnapEngine?.refreshList?.(true))
  await page.waitForFunction(() => document.querySelectorAll('.jade-snap-file-row').length === 4, undefined, { timeout: 5000 })

  const deltaKpi = await page.locator('.jade-snap-kpi-delta').textContent()
  r.check(
    Boolean(deltaKpi?.includes('+1 新增') && deltaKpi?.includes('~2 修改') && deltaKpi?.includes('-1 删除')),
    'KPI pill shows live delta +1 新增 · ~2 修改 · -1 删除',
    deltaKpi,
  )

  // Select architecture/pkm-core.ad so diff viewer shows rich red/green diff + SHA-256 badge
  await page.locator('.jade-snap-file-row[data-file-path="architecture/pkm-core.ad"]').click()
  await page.waitForFunction(
    () =>
      document.querySelector('.jade-snap-diff-path')?.textContent?.trim() === 'architecture/pkm-core.ad' &&
      document.querySelectorAll('.jade-snap-diff-row.is-del').length >= 1,
    undefined,
    { timeout: 4000 },
  )
  const shaStatus = await page.locator('.jade-snap-sha-badge').getAttribute('data-sha-status')
  r.eq(shaStatus, 'verified', 'Selected modified file displays verified SHA-256 badge')
  r.check((await page.locator('.jade-snap-diff-row.is-del').count()) >= 1 && (await page.locator('.jade-snap-diff-row.is-add').count()) >= 2, 'Unified diff viewer renders color-coded del & add rows')

  // Verify XSS payload in diff content did NOT execute
  r.eq(await page.evaluate(() => window.__xss074), undefined, 'XSS payload in document diff strictly escaped')

  // Capture genuine DARK screenshot
  const isDarkShot = await page.evaluate(() => document.documentElement.classList.contains('dark'))
  r.eq(isDarkShot, true, 'Dark theme class active before Dark screenshot')
  const darkShot = path.join(ARTIFACTS_DIR, 'v01-autosnap-dark.png')
  await page.screenshot({ path: darkShot })
  r.check(fs.existsSync(darkShot) && fs.statSync(darkShot).size > 5000, 'Dark theme screenshot captured')

  // Switch to LIGHT theme and capture genuine LIGHT screenshot
  await page.evaluate(() => window.__autoJadeApp?.ActToggleTheme?.())
  await page.waitForFunction(() => !document.documentElement.classList.contains('dark'), undefined, { timeout: 4000 })
  await page.waitForTimeout(80)
  const isLightShot = await page.evaluate(() => !document.documentElement.classList.contains('dark'))
  r.eq(isLightShot, true, 'Light theme class active before Light screenshot')
  const lightShot = path.join(ARTIFACTS_DIR, 'v01-autosnap-light.png')
  await page.screenshot({ path: lightShot })
  r.check(fs.existsSync(lightShot) && fs.statSync(lightShot).size > 5000, 'Light theme screenshot captured')

  // Switch back to Dark for remaining interactions
  await page.evaluate(() => window.__autoJadeApp?.ActToggleTheme?.())
  await page.waitForFunction(() => document.documentElement.classList.contains('dark'), undefined, { timeout: 4000 })

  // 4. Filter pills & search box
  await page.locator('.jade-snap-filter-btn[data-filter="deleted"]').click()
  r.eq(await page.locator('.jade-snap-file-row').count(), 1, 'Filter pill "删除" filters to 1 deleted file')
  await page.locator('.jade-snap-filter-btn[data-filter="all"]').click()
  await page.locator('.jade-snap-file-search').fill('pkm-core')
  r.eq(await page.locator('.jade-snap-file-row').count(), 1, 'Search box filters changed files to pkm-core')
  await page.locator('.jade-snap-file-search').fill('')

  // 5. Click "恢复为新副本" -> creates non-colliding copy without mutating original
  const beforeCopySha = sha256(fs.readFileSync(path.join(ws, 'architecture', 'pkm-core.ad')))
  await page.locator('.jade-snap-restore-copy-btn').click()
  await page.waitForSelector('.jade-snap-banner.is-ok', { timeout: 5000 })
  const copyFiles = fs.readdirSync(path.join(ws, 'architecture')).filter((f) => f.startsWith('pkm-core.snap-'))
  r.eq(copyFiles.length, 1, 'Clicking "恢复为新副本" creates non-colliding .snap- copy on disk')
  r.eq(sha256(fs.readFileSync(path.join(ws, 'architecture', copyFiles[0]))), pkmCoreV1Sha, 'Restored copy matches exact snapshot SHA-256')
  r.eq(sha256(fs.readFileSync(path.join(ws, 'architecture', 'pkm-core.ad'))), beforeCopySha, 'Restore as copy leaves original live file untouched')

  // 6. Clean open tab safe overwrite & live BaseSyncCleanTab sync (zero dirty flag!)
  // Reload README.md from live disk (v2.4) cleanly, then restore it to v2.3 via AutoSnap!
  await page.evaluate(async () => {
    const app = window.__autoJadeApp
    const st = window.__autoJadeStore
    app?.ActSnapshotsClose?.()
    await st?.Reload?.()
  })
  await page.waitForSelector('.jade-snap-overlay', { state: 'detached', timeout: 4000 })
  await page.waitForFunction(
    () => String(window.__autoJadeStore?.active_body?.value ?? window.__autoJadeStore?.active_body ?? '').includes('v2.4 已启用 AutoSnap'),
    undefined,
    { timeout: 5000 },
  )
  // Reopen via Ribbon icon
  await page.locator('.jade-ribbon-snapshots').click()
  await page.waitForSelector('.jade-snap-file-row[data-file-path="README.md"]', { timeout: 5000 })
  await page.locator('.jade-snap-file-row[data-file-path="README.md"]').click()
  await page.waitForFunction(() => document.querySelector('.jade-snap-diff-path')?.textContent?.trim() === 'README.md', undefined, { timeout: 4000 })
  await page.locator('.jade-snap-restore-overwrite-btn').click()
  await page.waitForSelector('.jade-snap-banner.is-ok', { timeout: 5000 })

  const cleanSyncState = await page.evaluate(() => {
    const st = window.__autoJadeStore
    return {
      dirty: Boolean(st?.active_dirty?.value ?? st?.active_dirty),
      body: String(st?.active_body?.value ?? st?.active_body ?? ''),
    }
  })
  r.eq(sha256(fs.readFileSync(path.join(ws, 'README.md'))), readmeV1Sha, 'Safe overwrite restores README.md on disk to exact snapshot bytes')
  r.check(cleanSyncState.body.includes('v2.3 稳定基线') && cleanSyncState.dirty === false, 'Clean open tab live-syncs restored snapshot content with ZERO dirty flag')

  // 7. Dirty tab protection: make architecture/pkm-core.ad dirty in editor -> overwrite MUST be blocked!
  await page.keyboard.press('Escape')
  await page.waitForSelector('.jade-snap-overlay', { state: 'detached', timeout: 4000 })
  await page.evaluate(async () => {
    const app = window.__autoJadeApp
    const st = window.__autoJadeStore
    app?.OpenLink?.('architecture/pkm-core.ad')
    for (let i = 0; i < 60; i++) {
      if ((st?.active_path?.value ?? st?.active_path) === 'architecture/pkm-core.ad') break
      await new Promise((res) => setTimeout(res, 25))
    }
    st?.SrcEdit?.(String(st?.active_body?.value ?? st?.active_body ?? '') + '\nUNSAVED_DIRTY_LINE\n')
  })
  await page.waitForFunction(() => Boolean(window.__autoJadeStore?.active_dirty?.value ?? window.__autoJadeStore?.active_dirty), undefined, { timeout: 4000 })

  // Reopen via Command Palette (Ctrl+Shift+P -> AutoSnap)
  await page.keyboard.press('Control+Shift+KeyP')
  await page.waitForSelector('.jade-cmd-palette-input', { timeout: 4000 })
  await page.locator('.jade-cmd-palette-input').fill('AutoSnap')
  await page.waitForTimeout(80)
  await page.keyboard.press('Enter')
  await page.waitForSelector('.jade-snap-file-row[data-file-path="architecture/pkm-core.ad"]', { timeout: 5000 })
  await page.locator('.jade-snap-file-row[data-file-path="architecture/pkm-core.ad"]').click()
  await page.waitForSelector('.jade-snap-dirty-banner', { timeout: 4000 })
  const owDisabled = await page.locator('.jade-snap-restore-overwrite-btn').isDisabled()
  r.eq(owDisabled, true, 'Dirty tab protection disables "安全恢复到当前文件" and shows explicit warning banner')

  // 8. XSS snapshot label & inline delete confirmation
  await page.locator('.jade-snap-label-input').fill('<img src=x onerror=window.__xss074=2> XSS测试')
  await page.locator('.jade-snap-create-btn').click()
  await page.waitForFunction(() => document.querySelectorAll('.jade-snap-tl-row').length === 3, undefined, { timeout: 5000 })
  r.eq(await page.evaluate(() => window.__xss074), undefined, 'XSS payload in snapshot label strictly escaped')

  await page.locator('.jade-snap-tl-row').first().locator('.jade-snap-del-trigger').click()
  await page.waitForSelector('.jade-snap-del-confirm', { timeout: 3000 })
  await page.locator('.jade-snap-del-confirm').click()
  await page.waitForFunction(() => document.querySelectorAll('.jade-snap-tl-row').length === 2, undefined, { timeout: 5000 })
  r.eq(await page.locator('.jade-snap-tl-row').count(), 2, 'Inline delete confirmation removes snapshot cleanly')

  // 9. Overlay mutual exclusion (Ctrl+Shift+R opens AutoFlash & closes AutoSnap)
  await page.keyboard.press('Control+Shift+KeyR')
  await page.waitForSelector('.jade-snap-overlay', { state: 'detached', timeout: 4000 })
  const mutex = await page.evaluate(() => {
    const st = window.__autoJadeStore
    return {
      snap: Boolean(st?.snapshots_open?.value ?? st?.snapshots_open),
      flash: Boolean(st?.flashcards_open?.value ?? st?.flashcards_open),
    }
  })
  r.check(mutex.snap === false && mutex.flash === true, 'Overlay mutual exclusion: Ctrl+Shift+R closes AutoSnap cleanly')

  // Close AutoFlash, open right sidebar History tab & click HistoryPanel "整库快照" entry button!
  await page.keyboard.press('Escape')
  await page.waitForSelector('.jade-flash-overlay', { state: 'detached', timeout: 4000 })
  await page.evaluate(() => window.__autoJadeStore?.RightTabSelect?.('history'))
  await page.waitForSelector('.jade-history-open-snapshots', { timeout: 4000 })
  await page.locator('.jade-history-open-snapshots').click()
  await page.waitForSelector('.jade-snap-shell', { timeout: 4000 })
  r.check(await page.locator('.jade-snap-overlay').isVisible(), 'HistoryPanel "整库快照" button opens AutoSnap')

  // 10. Escape closes AutoSnap & returns focus to .cm-content
  await page.keyboard.press('Escape')
  await page.waitForSelector('.jade-snap-overlay', { state: 'detached', timeout: 4000 })
  await page.waitForTimeout(80)
  const focusAfterEsc = await page.evaluate(() => Boolean(document.activeElement?.closest('.cm-content, .cm-editor')))
  r.check(focusAfterEsc, 'Escape closes AutoSnap and returns focus to .cm-content')

  r.eq(pageErrors.length, 0, 'Zero uncaught page errors throughout E2E flow', pageErrors)
} finally {
  if (browser) await browser.close()
  if (sess) await sess.stop()
  try { fs.rmSync(tmpRoot, { recursive: true, force: true }) } catch {}
}

const wallMs = Math.round(t0() - startMs)
r.check(wallMs <= 10000, `case wall time ${wallMs} ms <= 10000 ms`)
const res = r.done(wallMs)
if (!res.ok) process.exit(1)
