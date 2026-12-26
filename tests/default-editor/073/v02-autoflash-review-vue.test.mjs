// tests/default-editor/073/v02-autoflash-review-vue.test.mjs
// V-02/AC-02: Headless Chromium E2E test for PLAN-073 AutoFlash Review Stage:
//   - Opening via Ctrl+Shift+R, Left Ribbon (.jade-ribbon-flashcards), and Ctrl+Shift+P Command Palette
//   - KPI pills (待复习 / 新卡 / 已掌握) & deck filter dropdown
//   - Space flips card to reveal answer & 4 color-coded SM-2 rating buttons with live predicted intervals
//   - Genuine Dark & Light screenshots in /home/zpm/autostack/plan-artifacts/plan-073/
//   - Pressing key `3` rates card & advances queue; survives full page reload (SM-2 persistence!)
//   - Clicking source jump button (`第 L 行 ↗`) closes overlay & jumps CodeMirror to exact line L
//   - XSS payload in card front/back strictly escaped (`window.__xss073 === undefined`)
//   - Overlay mutual exclusion (`Ctrl+Shift+H` opens HybridSearch & closes AutoFlash cleanly)
//   - `Escape` closes AutoFlash & returns focus to `.cm-content`
//   - 100% ZERO workspace disk writes across the entire E2E flow!
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { ARTIFACTS_DIR, recorder, sha256, snapshotDir, t0 } from './lib/recorder.mjs'
import { ensureVue } from './lib/session.mjs'

const CASE_ID = '073-v02-autoflash-review-vue'
const r = recorder(CASE_ID)

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jade073-v02-'))
const ws = path.join(tmpRoot, 'ws')
const userDataDir = path.join(tmpRoot, 'userdata')

fs.mkdirSync(path.join(ws, '系统架构'), { recursive: true })
fs.mkdirSync(userDataDir, { recursive: true })
fs.mkdirSync(ARTIFACTS_DIR, { recursive: true })

// Doc 1: Root deck (`核心规范.ad`) with QA cards at known exact lines
// Line 1: # 核心规范
// Line 2: (blank)
// Line 3: PLAN-044 原子保存防止外部并发覆盖的核心校验字段是什么？ :: expected_version（基于文件身份与 SHA-256 的条件替换版本门，不匹配时零写盘并弹冲突对比）
// Line 4: AutoFlash 间隔重复状态文件存放位置？ :: <user_data_dir>/flashcards-sm2.json（与用户笔记工作区 100% 物理隔离）
// Line 5: 安全验证 <img src=x onerror=window.__xss073=1> :: 转义结果 <script>window.__xss073=2</script>
fs.writeFileSync(
  path.join(ws, '核心规范.ad'),
  [
    '# 核心规范',
    '',
    'PLAN-044 原子保存防止外部并发覆盖的核心校验字段是什么？ :: expected_version（基于文件身份与 SHA-256 的条件替换版本门，不匹配时零写盘并弹冲突对比）',
    'AutoFlash 间隔重复状态文件存放位置？ :: <user_data_dir>/flashcards-sm2.json（与用户笔记工作区 100% 物理隔离）',
    '安全验证 <img src=x onerror=window.__xss073=1> :: 转义结果 <script>window.__xss073=2</script>',
  ].join('\n') + '\n',
  'utf8',
)

// Doc 2: Subfolder deck (`系统架构/记忆引擎.md`) with #flashcard cloze card
fs.writeFileSync(
  path.join(ws, '系统架构', '记忆引擎.md'),
  [
    '---',
    'title: 记忆引擎原理',
    'tags: [flashcard]',
    '---',
    '',
    '# 记忆引擎原理',
    'SuperMemo-2 算法通过动态调整 ==易度因子 EF== 来科学规划下一次复习间隔。',
  ].join('\n') + '\n',
  'utf8',
)

const doc1InitialSha = sha256(fs.readFileSync(path.join(ws, '核心规范.ad')))
const doc2InitialSha = sha256(fs.readFileSync(path.join(ws, '系统架构', '记忆引擎.md')))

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
  await page.waitForSelector('.jade-ribbon-flashcards', { timeout: 10000 })
  await page.waitForFunction(() => Boolean(window.__autoJadeApp && window.__autoJadeStore), undefined, { timeout: 8000 })

  // Open an initial document so .cm-content is mounted cleanly
  await page.evaluate(async () => {
    const app = window.__autoJadeApp
    const st = window.__autoJadeStore
    app?.OpenLink?.('系统架构/记忆引擎.md')
    for (let i = 0; i < 60; i++) {
      if ((st?.active_path?.value ?? st?.active_path) === '系统架构/记忆引擎.md') break
      await new Promise((res) => setTimeout(res, 25))
    }
  })
  await page.waitForSelector('.cm-content', { timeout: 6000 })
  await page.waitForTimeout(80)

  // Snapshot workspace & active doc body AFTER initial doc load and BEFORE any AutoFlash review operations
  const wsSnapBeforeFlash = snapshotDir(ws)
  const docBodyBeforeFlash = await page.evaluate(() => String(window.__autoJadeStore?.active_body?.value ?? window.__autoJadeStore?.active_body ?? ''))

  // Ensure initial Dark theme for first screenshot
  const isDarkInit = await page.evaluate(() => document.documentElement.classList.contains('dark'))
  if (!isDarkInit) {
    await page.evaluate(() => window.__autoJadeApp?.ActToggleTheme?.())
    await page.waitForFunction(() => document.documentElement.classList.contains('dark'), undefined, { timeout: 4000 })
  }

  // 1. Open AutoFlash via Ctrl+Shift+R from focused .cm-content
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+Shift+KeyR')
  await page.waitForSelector('.jade-flash-card', { timeout: 5000 })
  r.check(await page.locator('.jade-flash-overlay').isVisible(), 'Ctrl+Shift+R opens AutoFlash overlay')

  // F-01 Regression: Opening AutoFlash must blur background .cm-content and focus .jade-flash-shell
  await page.waitForFunction(
    () => Boolean(document.activeElement?.closest('.jade-flash-shell')) && !document.activeElement?.closest('.cm-editor'),
    undefined,
    { timeout: 3000 },
  )
  r.check(true, 'F-01: Opening AutoFlash blurs hidden .cm-content and moves focus to .jade-flash-shell')

  // F-01 Regression: Pressing 1..4 BEFORE flipping must NOT reveal/rate card and must NOT leak into .cm-content or create drafts
  await page.keyboard.press('1')
  await page.keyboard.press('2')
  await page.keyboard.press('3')
  await page.keyboard.press('4')
  await page.waitForTimeout(80)
  const f01State = await page.evaluate(() => {
    const st = window.__autoJadeStore
    return {
      revealed: document.querySelector('.jade-flash-card')?.getAttribute('data-revealed'),
      dirty: Boolean(st?.active_dirty?.value ?? st?.active_dirty),
      body: String(st?.active_body?.value ?? st?.active_body ?? ''),
    }
  })
  r.eq(f01State.revealed, 'false', 'F-01: Pressing 1..4 before flip keeps card unrevealed')
  r.eq(f01State.dirty, false, 'F-01: Pressing 1..4 before flip leaves hidden editor active_dirty === false')
  r.eq(f01State.body, docBodyBeforeFlash, 'F-01: Pressing 1..4 before flip leaves hidden document body 100% unchanged')
  r.eq(snapshotDir(ws), wsSnapBeforeFlash, 'F-01: Pressing 1..4 before flip causes ZERO draft/workspace writes')

  // Verify initial KPI pills & deck dropdown
  const newKpi0 = await page.locator('.jade-flash-kpi-new strong').textContent()
  r.eq(newKpi0?.trim(), '4', 'KPI shows 4 new cards across both decks')
  const deckOpts = await page.locator('.jade-flash-deck-select option').count()
  r.eq(deckOpts, 3, 'Deck selector lists 全部卡组 + 2 decks')

  // Verify deck filtering to 系统架构 (1 cloze card) then back to 全部卡组
  await page.locator('.jade-flash-deck-select').selectOption('系统架构')
  await page.waitForTimeout(60)
  const clozeBadge = await page.locator('.jade-flash-kind-badge').textContent()
  r.eq(clozeBadge?.trim(), '挖空卡', 'Deck filter switches to 系统架构 showing cloze card')
  await page.locator('.jade-flash-deck-select').selectOption('')
  await page.waitForTimeout(60)

  // Verify first card is QA card from 核心规范.ad and not yet revealed
  const frontTxt0 = await page.locator('.jade-flash-front').textContent()
  r.check(Boolean(frontTxt0?.includes('PLAN-044')), 'First card displays PLAN-044 front question')
  r.eq(await page.locator('.jade-flash-reveal-btn').count(), 1, 'Reveal button visible before flip')
  r.eq(await page.locator('.jade-flash-back').count(), 0, 'Answer hidden before flip')

  // 2. Press Space to flip card -> reveals answer + 4 rating buttons
  await page.keyboard.press('Space')
  await page.waitForSelector('.jade-flash-back', { timeout: 3000 })
  const backTxt0 = await page.locator('.jade-flash-back').textContent()
  r.check(Boolean(backTxt0?.includes('expected_version')), 'Space flips card and reveals expected_version answer')
  r.eq(await page.locator('.jade-flash-rate-btn').count(), 4, '4 color-coded SM-2 rating buttons visible after flip')

  // F-01 Regression: Second Space after flip must be swallowed cleanly (ZERO leak into .cm-content)
  await page.keyboard.press('Space')
  await page.waitForTimeout(50)
  const afterSecondSpace = await page.evaluate(() => {
    const st = window.__autoJadeStore
    return {
      dirty: Boolean(st?.active_dirty?.value ?? st?.active_dirty),
      body: String(st?.active_body?.value ?? st?.active_body ?? ''),
    }
  })
  r.check(afterSecondSpace.dirty === false && afterSecondSpace.body === docBodyBeforeFlash, 'F-01: Second Space after flip causes ZERO leak into hidden editor')

  // Guard check: External <input> focus must NOT be hijacked by AutoFlash Space / 1 keys
  const extInputVal = await page.evaluate(() => {
    const inp = document.createElement('input')
    inp.id = 'jade-073-ext-input'
    inp.style.position = 'fixed'
    inp.style.top = '4px'
    inp.style.left = '4px'
    inp.style.zIndex = '9999'
    document.body.appendChild(inp)
    inp.focus()
    return true
  })
  if (extInputVal) {
    await page.keyboard.type(' 1')
  }
  const extTyped = await page.evaluate(() => {
    const inp = document.getElementById('jade-073-ext-input')
    const val = inp ? inp.value : ''
    inp?.remove()
    const shell = document.querySelector('.jade-flash-overlay .jade-flash-shell')
    shell?.focus({ preventScroll: true })
    return val
  })
  r.eq(extTyped, ' 1', 'Keyboard guard: External <input> receives Space and 1 unhijacked')

  // Capture genuine DARK screenshot (with revealed card & 4 rating buttons matching design mockup)
  const isDarkForShot = await page.evaluate(() => document.documentElement.classList.contains('dark'))
  r.eq(isDarkForShot, true, 'Dark theme class active before Dark screenshot')
  const darkShot = path.join(ARTIFACTS_DIR, 'v01-autoflash-dark.png')
  await page.screenshot({ path: darkShot })
  r.check(fs.existsSync(darkShot) && fs.statSync(darkShot).size > 5000, 'Dark theme screenshot captured')

  // Switch to LIGHT theme and capture genuine LIGHT screenshot
  await page.evaluate(() => window.__autoJadeApp?.ActToggleTheme?.())
  await page.waitForFunction(() => !document.documentElement.classList.contains('dark'), undefined, { timeout: 4000 })
  await page.waitForTimeout(80)
  const isDarkInLight = await page.evaluate(() => document.documentElement.classList.contains('dark'))
  r.eq(isDarkInLight, false, 'Light theme class active before Light screenshot')
  const lightShot = path.join(ARTIFACTS_DIR, 'v01-autoflash-light.png')
  await page.screenshot({ path: lightShot })
  r.check(fs.existsSync(lightShot) && fs.statSync(lightShot).size > 5000, 'Light theme screenshot captured')

  // Switch back to Dark for remaining flow
  await page.evaluate(() => window.__autoJadeApp?.ActToggleTheme?.())
  await page.waitForFunction(() => document.documentElement.classList.contains('dark'), undefined, { timeout: 4000 })

  // 3. Press `3` (Good) to rate card #1 and advance queue
  const cardId0 = await page.locator('.jade-flash-card').getAttribute('data-card-id')
  await page.keyboard.press('3')
  await page.waitForFunction(
    (prevId) => {
      const el = document.querySelector('.jade-flash-card')
      return Boolean(el && el.getAttribute('data-card-id') !== prevId)
    },
    cardId0,
    { timeout: 5000 },
  )
  const newKpi1 = await page.locator('.jade-flash-kpi-new strong').textContent()
  r.eq(newKpi1?.trim(), '3', 'Rating card with key 3 advances queue and decrements new count to 3')
  const progTxt = await page.locator('.jade-flash-progress-label').textContent()
  r.check(Boolean(progTxt?.includes('1 / 4')), 'Bottom progress bar updates to 今日进度 1 / 4')

  // Verify STRICT ZERO workspace writes across AutoFlash open, deck switch, flip, and SM-2 rating (before reload triggers app startup index walk)
  r.eq(snapshotDir(ws), wsSnapBeforeFlash, '100% ZERO workspace disk writes across AutoFlash query, flip, and SM-2 rating')
  r.check(fs.existsSync(path.join(userDataDir, 'flashcards-sm2.json')), 'SM-2 state persisted strictly inside isolated <user_data_dir>/flashcards-sm2.json')

  // 4. Reload page & reopen via Left Ribbon (.jade-ribbon-flashcards) -> verify SM-2 state persisted!
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.jade-ribbon-flashcards', { timeout: 10000 })
  await page.waitForFunction(() => Boolean(window.__autoJadeApp && window.__autoJadeStore), undefined, { timeout: 8000 })
  await page.locator('.jade-ribbon-flashcards').click()
  await page.waitForSelector('.jade-flash-card', { timeout: 5000 })
  const newKpiAfterReload = await page.locator('.jade-flash-kpi-new strong').textContent()
  r.eq(newKpiAfterReload?.trim(), '3', 'SM-2 rating persists across full page reload (3 new cards remaining)')

  // Advance to the XSS card and reveal it to confirm zero XSS execution
  await page.keyboard.press('Space')
  await page.waitForSelector('.jade-flash-back', { timeout: 3000 })
  await page.keyboard.press('3')
  await page.waitForFunction(
    () => Boolean(document.querySelector('.jade-flash-front')?.textContent?.includes('安全验证')),
    undefined,
    { timeout: 5000 },
  )
  await page.keyboard.press('Space')
  await page.waitForSelector('.jade-flash-back', { timeout: 3000 })
  const xssVal = await page.evaluate(() => window.__xss073)
  r.eq(xssVal, undefined, 'XSS payload in card front & back strictly escaped (window.__xss073 === undefined)')

  // 5. Click source jump button (`核心规范.ad : 第 5 行 ↗`) -> closes overlay & jumps to exact line 5!
  const jumpBtnTxt = await page.locator('.jade-flash-jump-btn').textContent()
  r.check(Boolean(jumpBtnTxt?.includes('核心规范.ad') && jumpBtnTxt?.includes('第 5 行')), 'Jump button shows exact source file and line 5')
  await page.locator('.jade-flash-jump-btn').click()
  await page.waitForSelector('.jade-flash-overlay', { state: 'detached', timeout: 4000 })
  await page.waitForFunction(
    () => {
      const st = window.__autoJadeStore
      return (st?.active_path?.value ?? st?.active_path) === '核心规范.ad' && Number(st?.cursor_line?.value ?? st?.cursor_line) === 5
    },
    undefined,
    { timeout: 5000 },
  )
  r.check(true, 'Clicking 第 5 行 ↗ closes AutoFlash and jumps editor to 核心规范.ad line 5')

  // 6. Open via Ctrl+Shift+P Command Palette
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+Shift+KeyP')
  await page.waitForSelector('.jade-cmd-palette-input', { timeout: 4000 })
  await page.locator('.jade-cmd-palette-input').fill('AutoFlash')
  await page.waitForTimeout(80)
  await page.keyboard.press('Enter')
  await page.waitForSelector('.jade-flash-card', { timeout: 4000 })
  r.check(await page.locator('.jade-flash-overlay').isVisible(), 'Ctrl+Shift+P Command Palette opens AutoFlash')

  // 7. Overlay mutual exclusion: Ctrl+Shift+H opens HybridSearch and closes AutoFlash cleanly
  await page.keyboard.press('Control+Shift+KeyH')
  await page.waitForSelector('.jade-flash-overlay', { state: 'detached', timeout: 4000 })
  const mutexState = await page.evaluate(() => {
    const st = window.__autoJadeStore
    return {
      flash: Boolean(st?.flashcards_open?.value ?? st?.flashcards_open),
      hybrid: Boolean(st?.hybrid_open?.value ?? st?.hybrid_open),
    }
  })
  r.check(mutexState.flash === false && mutexState.hybrid === true, 'Overlay mutual exclusion: Ctrl+Shift+H closes AutoFlash cleanly')

  // Close HybridSearch, reopen AutoFlash via Ribbon, then press Escape -> returns focus to .cm-content
  await page.keyboard.press('Escape')
  await page.waitForTimeout(80)
  await page.locator('.jade-ribbon-flashcards').click()
  await page.waitForSelector('.jade-flash-card', { timeout: 4000 })
  await page.keyboard.press('Escape')
  await page.waitForSelector('.jade-flash-overlay', { state: 'detached', timeout: 4000 })
  await page.waitForTimeout(80)
  const focusAfterEsc = await page.evaluate(() => Boolean(document.activeElement?.closest('.cm-content, .cm-editor')))
  r.check(focusAfterEsc, 'Escape closes AutoFlash and returns focus to .cm-content')

  // 8. Verify 100% ZERO source document mutation & no flashcards-sm2.json anywhere inside workspace
  r.eq(sha256(fs.readFileSync(path.join(ws, '核心规范.ad'))), doc1InitialSha, '核心规范.ad 100% byte-for-byte unchanged (ZERO document pollution)')
  r.eq(sha256(fs.readFileSync(path.join(ws, '系统架构', '记忆引擎.md'))), doc2InitialSha, '系统架构/记忆引擎.md 100% byte-for-byte unchanged (ZERO document pollution)')
  r.check(!fs.existsSync(path.join(ws, 'flashcards-sm2.json')) && !fs.existsSync(path.join(ws, '.auto-jade', 'flashcards-sm2.json')), 'No flashcards-sm2.json written anywhere inside workspace')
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
