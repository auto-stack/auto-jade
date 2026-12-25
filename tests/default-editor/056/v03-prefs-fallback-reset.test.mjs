// PLAN-056 · V-03 / AC-03 (Backend HTTP + Vue restart persistence)
// Verifies:
//   1. Independent layout prefs (<user_data_dir>/layout-prefs.json) strictly isolated from user docs/drafts/recents.
//   2. Pure-read default on missing file (creates nothing on disk).
//   3. Adjusting widths & tabs persists cleanly across restart (backend & Vue UI).
//   4. Oversized/negative widths (99999 / -500) & invalid tabs fall back safely with diagnostics.
//   5. Corrupted/truncated JSON falls back to defaults without crashing or touching docs/drafts/recents.
//   6. Reset Layout (重置布局) restores clean defaults with zero document or draft writes.
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { HERE, recorder, snapshotDir, t0 } from './lib/recorder.mjs'
import { startBackend } from './lib/backend.mjs'
import { ensureVue } from './lib/session.mjs'

const r = recorder('056-v03-prefs-fallback-reset')
const RUNTIME = path.join(HERE, '.runtime', 'v03')
fs.rmSync(RUNTIME, { recursive: true, force: true })

const ws = path.join(RUNTIME, 'ws')
const dataDir = path.join(RUNTIME, 'data')
fs.mkdirSync(path.join(ws, 'notes'), { recursive: true })
fs.mkdirSync(dataDir, { recursive: true })

const DOC_ABS = path.join(ws, 'notes', '原文保护.ad')
const DOC_BYTES = '# 原文保护\n\n布局偏好读写、损坏回退与重置绝不得改写本文或草稿。\n'
fs.writeFileSync(DOC_ABS, DOC_BYTES, 'utf8')

// Seed a recents file & a pending draft file to prove zero collateral mutation!
const recentsDir = path.join(ws, '.auto-jade')
const draftDir = path.join(ws, '.auto-jade', 'drafts', 'v1', 'd0001')
fs.mkdirSync(draftDir, { recursive: true })
const RECENTS_FILE = path.join(recentsDir, 'recents.txt')
const DRAFT_BODY = path.join(draftDir, 'c00001.body')
fs.writeFileSync(RECENTS_FILE, 'notes/原文保护.ad\n', 'utf8')
fs.writeFileSync(DRAFT_BODY, '未保存草稿内容必须保持原样\n', 'utf8')

const wsSnapBefore = snapshotDir(ws)
const draftsSnapBefore = snapshotDir(path.join(ws, '.auto-jade', 'drafts'))
const PREFS_FILE = path.join(dataDir, 'layout-prefs.json')
const bodyStart = t0()

// 1. Pure-read default on missing layout-prefs.json
let back = await startBackend({ ws, cwd: RUNTIME, env: { AUTO_JADE_DATA_DIR: dataDir } })
try {
  const def = await back.get('layout_prefs_get')
  r.eq(def.ok, true, 'default get: ok=true')
  r.eq(def.source, 'default', 'default get: source=default')
  r.eq(def.left_open, true, 'default get: left_open=true')
  r.eq(def.left_tab, 'files', 'default get: left_tab=files')
  r.eq(def.left_width, 240, 'default get: left_width=240')
  r.eq(def.right_open, false, 'default get: right_open=false')
  r.eq(def.right_tab, 'outline', 'default get: right_tab=outline')
  r.eq(def.right_width, 260, 'default get: right_width=260')
  r.eq(def.focus_mode, false, 'default get: focus_mode=false')
  r.eq(fs.existsSync(PREFS_FILE), false, 'default get: pure read creates no file on disk')

  // 2. Save custom layout widths & tabs -> verify ONLY <dataDir>/layout-prefs.json written
  const saved = await back.post('layout_prefs_set', {
    left_open: true,
    left_tab: 'tags',
    left_width: 312,
    right_open: true,
    right_tab: 'history',
    right_width: 344,
    focus_mode: false,
  })
  r.eq(saved.ok, true, 'save prefs: ok=true')
  r.eq(saved.left_width, 312, 'save prefs: left_width=312')
  r.eq(saved.right_width, 344, 'save prefs: right_width=344')
  r.eq(fs.existsSync(PREFS_FILE), true, 'save prefs: wrote isolated <dataDir>/layout-prefs.json')
  r.eq(JSON.stringify(snapshotDir(ws)), JSON.stringify(wsSnapBefore), 'save prefs: zero writes in workspace/docs/drafts/recents')
} finally {
  await back.stop()
}

// 3. Restart backend -> confirm custom widths & tabs restored verbatim
back = await startBackend({ ws, cwd: RUNTIME, env: { AUTO_JADE_DATA_DIR: dataDir } })
try {
  const reloaded = await back.get('layout_prefs_get')
  r.eq(reloaded.source, 'file', 'restart: source=file')
  r.eq(reloaded.left_width, 312, 'restart: restored left_width=312')
  r.eq(reloaded.right_width, 344, 'restart: restored right_width=344')
  r.eq(reloaded.left_tab, 'tags', 'restart: restored left_tab=tags')
  r.eq(reloaded.right_open, true, 'restart: restored right_open=true')
  r.eq(reloaded.right_tab, 'history', 'restart: restored right_tab=history')

  // 4. Inject oversized & negative widths + invalid tab -> safe clamped/default fallback!
  fs.writeFileSync(
    PREFS_FILE,
    JSON.stringify({
      version: 1,
      left_open: true,
      left_tab: 'unknown_tab',
      left_width: 99999,
      right_open: true,
      right_tab: 'outline',
      right_width: -500,
      focus_mode: false,
    }),
    'utf8',
  )
  const clamped = await back.get('layout_prefs_get')
  r.eq(clamped.ok, true, 'oversized fallback: ok=true')
  r.eq(clamped.source, 'fallback-clamped', 'oversized fallback: source=fallback-clamped')
  r.eq(clamped.clamped, true, 'oversized fallback: clamped=true')
  r.eq(clamped.left_width, 240, 'oversized fallback: left_width 99999 -> safe default 240')
  r.eq(clamped.right_width, 260, 'oversized fallback: right_width -500 -> safe default 260')
  r.eq(clamped.left_tab, 'files', 'oversized fallback: invalid left_tab -> files')
  r.check(clamped.diagnostic.length > 0, 'oversized fallback: diagnostic populated', clamped.diagnostic)

  // 5. Inject corrupted/truncated JSON -> safe corrupt fallback without crashing!
  fs.writeFileSync(PREFS_FILE, '{"version":1,"left_width":BROKEN_TRUNCATED', 'utf8')
  const corrupt = await back.get('layout_prefs_get')
  r.eq(corrupt.ok, true, 'corrupt fallback: ok=true')
  r.eq(corrupt.source, 'fallback-corrupt', 'corrupt fallback: source=fallback-corrupt')
  r.eq(corrupt.corrupt, true, 'corrupt fallback: corrupt=true')
  r.eq(corrupt.left_width, 240, 'corrupt fallback: left_width=240')
  r.eq(corrupt.right_width, 260, 'corrupt fallback: right_width=260')
  r.eq(corrupt.focus_mode, false, 'corrupt fallback: focus_mode=false')
  r.check(corrupt.diagnostic.length > 0, 'corrupt fallback: diagnostic populated', corrupt.diagnostic)
} finally {
  await back.stop()
}

// 6. Boot real Vue UI on the corrupted prefs file -> verify UI renders cleanly, shows diagnostic,
//    then execute "重置布局" (Reset Layout) via View menu / action and verify clean defaults + zero workspace writes!
const vueSession = await ensureVue('v03-vue', {
  ws,
  backCwd: RUNTIME,
  backEnv: { AUTO_JADE_DATA_DIR: dataDir },
})
const browser = await chromium.launch({ headless: true })
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await ctx.newPage()
  await page.goto(vueSession.url)
  await page.locator('.jade-left-sidebar').waitFor({ state: 'visible', timeout: 15000 })
  // Wait for initial boot tree fetch to settle before snapshotting workspace
  await page.locator('.jade-left-sidebar').getByText('notes', { exact: true }).waitFor({ state: 'visible', timeout: 8000 })
  await page.waitForTimeout(100)

  const corruptUi = await page.evaluate(() => ({
    corrupt: window.__autoJadeStore.layout_pref_corrupt.value,
    lw: window.__autoJadeStore.left_width.value,
    rw: window.__autoJadeStore.right_width.value,
    diag: window.__autoJadeStore.layout_pref_diag.value,
    centerW: document.querySelector('.jade-center-column')?.getBoundingClientRect().width ?? 0,
  }))
  r.eq(corruptUi.corrupt, true, 'vue boot on corrupt prefs: flagged corrupt')
  r.eq(corruptUi.lw, 240, 'vue boot on corrupt prefs: usable left_width=240')
  r.check(corruptUi.centerW >= 600, 'vue boot on corrupt prefs: center editor completely usable', JSON.stringify(corruptUi))

  // Snapshot workspace after boot index scan to verify width adjust + Reset Layout perform ZERO workspace writes
  const wsSnapAfterBoot = snapshotDir(ws)

  // Change widths via 1px draggable sash (PLAN-058 replaced mechanical +/- bar while keeping LayoutWidthStep compat),
  // then invoke Reset Layout from View menu
  const sashBox = await page.locator('.jade-sash-left').boundingBox()
  await page.mouse.move(sashBox.x + sashBox.width / 2, sashBox.y + 120)
  await page.mouse.down()
  await page.mouse.move(sashBox.x + sashBox.width / 2 + 24, sashBox.y + 120, { steps: 4 })
  await page.mouse.up()
  await page.waitForTimeout(80)
  r.eq(await page.evaluate(() => window.__autoJadeStore.left_width.value), 264, 'vue width adjust: sash +24 -> 264px')

  await page.getByText('视图', { exact: true }).first().click()
  await page.getByText('重置布局').first().click()
  await page.waitForTimeout(100)

  const afterReset = await page.evaluate(() => ({
    lw: window.__autoJadeStore.left_width.value,
    rw: window.__autoJadeStore.right_width.value,
    leftOpen: window.__autoJadeStore.left_open.value,
    leftTab: window.__autoJadeStore.left_tab.value,
    rightOpen: window.__autoJadeStore.right_open.value,
    focusMode: window.__autoJadeStore.focus_mode.value,
    source: window.__autoJadeStore.layout_pref_source.value,
  }))
  r.eq(afterReset.lw, 240, 'reset layout: left_width restored to 240')
  r.eq(afterReset.rw, 260, 'reset layout: right_width restored to 260')
  r.eq(afterReset.leftOpen, true, 'reset layout: left_open=true')
  r.eq(afterReset.leftTab, 'files', 'reset layout: left_tab=files')
  r.eq(afterReset.rightOpen, false, 'reset layout: right_open=false')
  r.eq(afterReset.focusMode, false, 'reset layout: focus_mode=false')
  r.eq(afterReset.source, 'reset', 'reset layout: source=reset')

  // Verify on-disk layout-prefs.json is valid JSON again & workspace/docs/drafts/recents 100% untouched!
  const diskReset = JSON.parse(fs.readFileSync(PREFS_FILE, 'utf8'))
  r.eq(diskReset.left_width, 240, 'reset layout disk: left_width=240 persisted cleanly')
  r.eq(diskReset.right_width, 260, 'reset layout disk: right_width=260 persisted cleanly')
  r.eq(fs.readFileSync(DOC_ABS, 'utf8'), DOC_BYTES, 'isolation: original document untouched byte-for-byte')
  r.eq(fs.readFileSync(DRAFT_BODY, 'utf8'), '未保存草稿内容必须保持原样\n', 'isolation: pending draft untouched byte-for-byte')
  r.eq(fs.readFileSync(RECENTS_FILE, 'utf8'), 'notes/原文保护.ad\n', 'isolation: recents untouched byte-for-byte')
  r.eq(JSON.stringify(snapshotDir(path.join(ws, 'notes'))), JSON.stringify({ '原文保护.ad': wsSnapBefore['notes/原文保护.ad'] }), 'isolation: user notes dir 100% untouched')
  r.eq(JSON.stringify(snapshotDir(path.join(ws, '.auto-jade', 'drafts'))), JSON.stringify(draftsSnapBefore), 'isolation: drafts tree 100% untouched')
  r.eq(JSON.stringify(snapshotDir(ws)), JSON.stringify(wsSnapAfterBoot), 'isolation: width adjust + Reset Layout performed zero workspace writes')

  const wallMs = Math.round(t0() - bodyStart)
  r.finish({ wallMs })
  await ctx.close()
} finally {
  await browser.close()
  await vueSession.stop()
}
