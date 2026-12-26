// tests/default-editor/072/v02-automigrate-hub-vue.test.mjs
// V-02/AC-02: Headless Chromium E2E test for PLAN-072 AutoMigrate 3-Tab Hub:
//   - Ctrl+Shift+P Command Palette & File menu & Left Ribbon (.jade-ribbon-migrate) opening
//   - Tab 1 (Notion / Markdown 导入): preview showing emerald 安全新建 + amber 同名冲突 + teal [[双链]] pills,
//     XSS filename escaping, executing exclusive import & verifying imported doc appears in workspace tree & opens cleanly
//   - Tab 2 (离线静态 HTML 站导出): exporting to isolated out_dir, clean receipt & verified index.html on disk
//   - Tab 3 (孤儿附件安全清理): scanning orphans, reversible archive to .auto-jade/trash/assets/ with exact bytes
//   - Escape closes modal and returns focus cleanly to .cm-content
//   - Genuine Dark & Light screenshots in /home/zpm/autostack/plan-artifacts/plan-072/
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { ARTIFACTS_DIR, recorder, sha256, t0 } from './lib/recorder.mjs'
import { ensureVue } from './lib/session.mjs'

const CASE_ID = '072-v02-automigrate-hub-vue'
const r = recorder(CASE_ID)

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jade072-v02-'))
const ws = path.join(tmpRoot, 'ws')
const userDataDir = path.join(tmpRoot, 'userdata')
const notionSrc = path.join(tmpRoot, 'Notion-Export')
const siteOut = path.join(tmpRoot, 'exported-site')

fs.mkdirSync(path.join(ws, 'imported', 'notion'), { recursive: true })
fs.mkdirSync(path.join(ws, 'assets'), { recursive: true })
fs.mkdirSync(userDataDir, { recursive: true })
fs.mkdirSync(notionSrc, { recursive: true })
fs.mkdirSync(ARTIFACTS_DIR, { recursive: true })

// Pre-existing workspace files
fs.writeFileSync(
  path.join(ws, 'AutoOS 架构总览.ad'),
  '# AutoOS 架构总览\n\n本地优先知识资产管理工作区。\n![架构图](assets/diagram.png)\n',
  'utf8',
)
const existingConflictContent = '# 核心规范（本地原件）\n\n不可覆写。\n'
fs.writeFileSync(path.join(ws, 'imported', 'notion', '核心规范.ad'), existingConflictContent, 'utf8')
const existingConflictSha = sha256(fs.readFileSync(path.join(ws, 'imported', 'notion', '核心规范.ad')))

// Assets: 1 referenced + 2 orphans
fs.writeFileSync(path.join(ws, 'assets', 'diagram.png'), Buffer.from('PNG-REF-OK-072'))
const orphanBannerBuf = Buffer.from('ORPHAN-BANNER-PNG-' + 'A'.repeat(240))
const orphanDraftBuf = Buffer.from('ORPHAN-DRAFT-PNG-' + 'B'.repeat(180))
fs.writeFileSync(path.join(ws, 'assets', 'old-banner.png'), orphanBannerBuf)
fs.writeFileSync(path.join(ws, 'assets', 'draft-unused.png'), orphanDraftBuf)

// Realistic Notion export source files (matching design mockup feel + XSS check)
fs.writeFileSync(
  path.join(notionSrc, '架构设计 9a4f3b2c1d0e4f5a6b7c8d9e0f1a2b3c.md'),
  '# 架构设计\n\n关联 [项目复盘](%E9%A1%B9%E7%9B%AE%E5%A4%8D%E7%9B%98%207e12c80d1a2b3c4d5e6f7a8b9c0d1e2f.md)、[技术选型](%E6%8A%80%E6%9C%AF%E9%80%89%E5%9E%8B%203b2c4f1a8d9e0f1a2b3c4d5e6f7a8b9c.md) 与 [核心规范](%E6%A0%B8%E5%BF%83%E8%A7%84%E8%8C%83.md)。\n',
  'utf8',
)
fs.writeFileSync(
  path.join(notionSrc, '项目复盘 7e12c80d1a2b3c4d5e6f7a8b9c0d1e2f.md'),
  '# 项目复盘\n\n回顾 [架构设计](%E6%9E%B6%E6%9E%84%E8%AE%BE%E8%AE%A1%209a4f3b2c1d0e4f5a6b7c8d9e0f1a2b3c.md) 落地经验。\n',
  'utf8',
)
fs.writeFileSync(path.join(notionSrc, '核心规范.md'), '# 外部冲突稿\n', 'utf8')
fs.writeFileSync(
  path.join(notionSrc, '技术选型 3b2c4f1a8d9e0f1a2b3c4d5e6f7a8b9c.md'),
  '# 技术选型\n\n详见 [架构设计](%E6%9E%B6%E6%9E%84%E8%AE%BE%E8%AE%A1%209a4f3b2c1d0e4f5a6b7c8d9e0f1a2b3c.md) 与 [项目复盘](%E9%A1%B9%E7%9B%AE%E5%A4%8D%E7%9B%98%207e12c80d1a2b3c4d5e6f7a8b9c0d1e2f.md)。\n',
  'utf8',
)
fs.writeFileSync(
  path.join(notionSrc, '安全测试 <img src=x onerror=window.__xss072=1>.md'),
  '# 安全测试\n\n确保文件名中的 HTML 标签严格转义。\n',
  'utf8',
)

let sess = null
let browser = null
const startMs = t0()

try {
  sess = await ensureVue('v02', { ws, backEnv: { AUTO_JADE_USER_DATA_DIR: userDataDir } })
  browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })

  const pageErrors = []
  page.on('pageerror', (e) => pageErrors.push(String(e)))

  await page.goto(sess.vueUrl, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.jade-ribbon-migrate', { timeout: 10000 })
  await page.waitForFunction(() => Boolean(window.__autoJadeApp && window.__autoJadeStore), undefined, { timeout: 8000 })

  // Open an initial document so editor & .cm-content are mounted cleanly
  await page.evaluate(async () => {
    const app = window.__autoJadeApp
    const st = window.__autoJadeStore
    app?.OpenLink?.('AutoOS 架构总览.ad')
    for (let i = 0; i < 60; i++) {
      if ((st?.active_path?.value ?? st?.active_path) === 'AutoOS 架构总览.ad') break
      await new Promise((res) => setTimeout(res, 25))
    }
  })
  await page.waitForSelector('.cm-content', { timeout: 6000 })
  await page.waitForTimeout(80)

  // Ensure initial Dark theme for first visual check
  const isDarkInit = await page.evaluate(() => document.documentElement.classList.contains('dark'))
  if (!isDarkInit) {
    await page.evaluate(() => window.__autoJadeApp?.ActToggleTheme?.())
    await page.waitForFunction(() => document.documentElement.classList.contains('dark'), undefined, { timeout: 4000 })
  }

  // 1. Open AutoMigrate via Ctrl+Shift+P Command Palette
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+Shift+KeyP')
  await page.waitForSelector('.jade-cmd-palette-input', { timeout: 4000 })
  await page.locator('.jade-cmd-palette-input').fill('AutoMigrate')
  await page.waitForTimeout(80)
  await page.keyboard.press('Enter')
  await page.waitForSelector('.jade-migrate-modal', { timeout: 4000 })
  r.check(await page.locator('.jade-migrate-modal').isVisible(), 'Ctrl+Shift+P Command Palette opens AutoMigrate modal')
  r.eq(await page.locator('.jade-mg-tab').count(), 3, 'AutoMigrate modal displays 3 tabs')

  // Escape closes modal and returns focus to .cm-content
  await page.keyboard.press('Escape')
  await page.waitForSelector('.jade-migrate-modal', { state: 'detached', timeout: 4000 })
  await page.waitForTimeout(80)
  const focusAfterEsc1 = await page.evaluate(() => Boolean(document.activeElement?.closest('.cm-content, .cm-editor')))
  r.check(focusAfterEsc1, 'Escape closes AutoMigrate modal and returns focus to .cm-content')

  // 2. Open via File Menu ("文件" -> "迁移、导出与清理…")
  await page.locator('button:has-text("文件")').first().click()
  await page.locator('[role="menuitem"]:has-text("迁移、导出与清理")').first().click()
  await page.waitForSelector('.jade-migrate-modal', { timeout: 4000 })
  r.check(await page.locator('.jade-migrate-modal').isVisible(), 'File menu opens AutoMigrate modal')

  // 3. Tab 1: Preview Notion import
  await page.locator('.jade-mg-source-dir').fill(notionSrc)
  await page.locator('.jade-mg-preview-btn').click()
  await page.waitForSelector('.jade-mg-preview-row', { timeout: 5000 })

  const rowCount = await page.locator('.jade-mg-preview-row').count()
  const safeCount = await page.locator('.jade-mg-badge-safe').count()
  const conflictCount = await page.locator('.jade-mg-badge-conflict').count()
  const linkPillCount = await page.locator('.jade-mg-links-pill').count()
  r.eq(rowCount, 5, 'Tab 1 preview renders 5 rows')
  r.eq(safeCount, 4, 'Tab 1 preview shows 4 emerald 安全新建 badges')
  r.eq(conflictCount, 1, 'Tab 1 preview shows 1 amber 同名冲突 badge')
  r.check(linkPillCount >= 3, 'Tab 1 preview shows teal [[双链]] conversion badges')

  // Verify XSS payload strictly escaped
  const xssVal = await page.evaluate(() => window.__xss072)
  r.eq(xssVal, undefined, 'XSS payload in Notion filename strictly escaped (window.__xss072 === undefined)')

  // Capture genuine DARK screenshot
  const isDarkForShot = await page.evaluate(() => document.documentElement.classList.contains('dark'))
  r.eq(isDarkForShot, true, 'Dark theme class active before Dark screenshot')
  const darkShot = path.join(ARTIFACTS_DIR, 'v01-automigrate-dark.png')
  await page.screenshot({ path: darkShot })
  r.check(fs.existsSync(darkShot) && fs.statSync(darkShot).size > 5000, 'Dark theme screenshot captured')

  // Switch to LIGHT theme and capture genuine LIGHT screenshot
  await page.evaluate(() => window.__autoJadeApp?.ActToggleTheme?.())
  await page.waitForFunction(() => !document.documentElement.classList.contains('dark'), undefined, { timeout: 4000 })
  await page.waitForTimeout(80)
  const isDarkInLight = await page.evaluate(() => document.documentElement.classList.contains('dark'))
  r.eq(isDarkInLight, false, 'Light theme class active (not dark) before Light screenshot')
  const lightShot = path.join(ARTIFACTS_DIR, 'v01-automigrate-light.png')
  await page.screenshot({ path: lightShot })
  r.check(fs.existsSync(lightShot) && fs.statSync(lightShot).size > 5000, 'Light theme screenshot captured')

  // Switch back to Dark for remaining actions
  await page.evaluate(() => window.__autoJadeApp?.ActToggleTheme?.())
  await page.waitForFunction(() => document.documentElement.classList.contains('dark'), undefined, { timeout: 4000 })

  // Execute safe exclusive import
  await page.locator('.jade-mg-import-btn').click()
  await page.waitForSelector('.jade-mg-import-receipt', { timeout: 5000 })
  const receiptTxt = await page.locator('.jade-mg-import-receipt').textContent()
  r.check(Boolean(receiptTxt?.includes('4') && receiptTxt?.includes('1')), 'Import receipt shows 4 imported and 1 skipped')
  r.eq(
    sha256(fs.readFileSync(path.join(ws, 'imported', 'notion', '核心规范.ad'))),
    existingConflictSha,
    'Existing 核心规范.ad untouched on disk after UI import',
  )

  // Verify imported doc appears in refreshed workspace index and opens cleanly
  await page.waitForFunction(
    () => {
      const nms = window.__autoJadeApp?.names?.value ?? window.__autoJadeApp?.names ?? []
      return nms.some((it) => JSON.stringify(it).includes('架构设计'))
    },
    undefined,
    { timeout: 5000 },
  )
  r.check(true, 'Imported doc 架构设计.ad immediately appears in refreshed workspace index')

  await page.locator('.jade-mg-doc-chip', { hasText: '架构设计.ad' }).first().click()
  await page.waitForSelector('.jade-migrate-modal', { state: 'detached', timeout: 4000 })
  await page.waitForFunction(
    () => String(window.__autoJadeStore?.active_path?.value ?? window.__autoJadeStore?.active_path ?? '').endsWith('架构设计.ad'),
    undefined,
    { timeout: 5000 },
  )
  const activeBody = await page.evaluate(() => String(window.__autoJadeStore?.active_body?.value ?? window.__autoJadeStore?.active_body ?? ''))
  r.check(activeBody.includes('[[项目复盘]]') && activeBody.includes('[[技术选型]]'), 'Opened imported doc contains clean converted [[wikilinks]]')

  // Ensure left sidebar Files tab is active, expand imported/notion in file tree, and confirm 架构设计.ad appears
  await page.evaluate(() => {
    const st = window.__autoJadeStore
    if (!(st?.left_open?.value ?? st?.left_open)) window.__autoJadeApp?.ActLeftToggle?.()
  })
  await page.locator('.jade-left-sidebar button', { hasText: '文件树' }).first().click()
  await page.locator('.jade-left-sidebar button', { hasText: 'imported' }).first().click()
  await page.locator('.jade-left-sidebar button', { hasText: 'notion' }).first().click()
  await page.locator('.jade-left-sidebar button', { hasText: '架构设计.ad' }).first().waitFor({ state: 'visible', timeout: 4000 })
  r.check(true, 'Imported doc 架构设计.ad is visible inside expanded workspace file tree')

  // 4. Re-open via Left Ribbon (.jade-ribbon-migrate) -> Tab 2: Static HTML Site Export
  await page.locator('.jade-ribbon-migrate').click()
  await page.waitForSelector('.jade-migrate-modal', { timeout: 4000 })
  r.check(await page.locator('.jade-migrate-modal').isVisible(), 'Left Ribbon (.jade-ribbon-migrate) opens AutoMigrate modal')

  await page.locator('.jade-mg-tab[data-tab="export"]').click()
  await page.locator('.jade-mg-out-dir').fill(siteOut)
  await page.locator('.jade-mg-site-title').fill('AutoOS 离线知识站')
  await page.locator('.jade-mg-export-btn').click()
  await page.waitForSelector('.jade-mg-export-receipt', { timeout: 5000 })
  const expTxt = await page.locator('.jade-mg-export-receipt').textContent()
  r.check(Boolean(expTxt?.includes('index.html')), 'Tab 2 export receipt displays index.html path')
  r.check(fs.existsSync(path.join(siteOut, 'index.html')), 'Exported offline site index.html verified on disk')
  r.check(fs.existsSync(path.join(siteOut, 'search-index.json')), 'Exported offline site search-index.json verified on disk')

  // 5. Tab 3: Orphan Assets Scan & Reversible Archive
  await page.locator('.jade-mg-tab[data-tab="assets"]').click()
  await page.waitForSelector('.jade-mg-orphan-row', { timeout: 5000 })
  const orphanRowCount = await page.locator('.jade-mg-orphan-row').count()
  r.eq(orphanRowCount, 2, 'Tab 3 lists exactly 2 unreferenced orphan assets')

  await page.locator('.jade-mg-trash-btn').click()
  await page.waitForSelector('.jade-mg-trash-receipt', { timeout: 5000 })
  const trashTxt = await page.locator('.jade-mg-trash-receipt').textContent()
  r.check(Boolean(trashTxt?.includes('.auto-jade/trash/assets/')), 'Tab 3 displays reversible .auto-jade/trash/assets/ receipt')
  r.check(!fs.existsSync(path.join(ws, 'assets', 'old-banner.png')), 'Orphan old-banner.png moved out of assets/')
  r.check(fs.existsSync(path.join(ws, 'assets', 'diagram.png')), 'Referenced diagram.png untouched in assets/')

  const trashDir = path.join(ws, '.auto-jade', 'trash', 'assets')
  const archivedFiles = fs.existsSync(trashDir) ? fs.readdirSync(trashDir) : []
  r.eq(archivedFiles.length, 2, 'Exactly 2 archived files exist in .auto-jade/trash/assets/')
  const bannerArchived = archivedFiles.find((f) => f.includes('old-banner.png'))
  r.check(
    Boolean(bannerArchived) && sha256(fs.readFileSync(path.join(trashDir, bannerArchived))) === sha256(orphanBannerBuf),
    'Archived old-banner.png matches exact original bytes',
  )

  // Final Escape returns focus cleanly to .cm-content
  await page.keyboard.press('Escape')
  await page.waitForSelector('.jade-migrate-modal', { state: 'detached', timeout: 4000 })
  await page.waitForTimeout(80)
  const focusAfterEsc2 = await page.evaluate(() => Boolean(document.activeElement?.closest('.cm-content, .cm-editor')))
  r.check(focusAfterEsc2, 'Final Escape closes AutoMigrate modal and returns focus to .cm-content')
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
