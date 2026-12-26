// tests/default-editor/068/v02-hybrid-search-replace-vue.test.mjs
// V-02/AC-02: Headless Chromium E2E test for PLAN-068 Hybrid Relevance Search & Safe Batch Replace:
//   - Ctrl+Shift+H opens .jade-hybrid-modal; Escape closes & returns focus to .cm-content
//   - Smart Search (BM25 + structured operators) ranks title/tag > body, escapes XSS payloads,
//     and clicking a .jade-hs-hit opens the document & jumps to the exact target line
//   - Ctrl+Shift+P Command Palette opens "高级检索与跨文件批量替换"
//   - Cross-File Replace preview shows red (-) / green (+) XSS-escaped diff lines & ZERO writes before commit
//   - Dirty-Tab Auto-Protection: open dirty file checkbox is disabled & unchecked with amber .jade-hs-dirty-guard
//     and receives ZERO disk writes on commit
//   - Clean checked files commit atomically via PLAN-044: open clean tab syncs via BaseSyncCleanTab
//     with dirty === false (zero false dirty!), persists across page reload, preserves BOM+CRLF & skips FM/code
//   - Captures Dark & Light screenshots in /home/zpm/autostack/plan-artifacts/plan-068/
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { ARTIFACTS_DIR, eqBuf, readBytes, recorder, t0 } from './lib/recorder.mjs'
import { ensureVue } from './lib/session.mjs'

const CASE_ID = '068-v02-hybrid-search-replace-vue'
const r = recorder(CASE_ID)

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jade068-v02-'))
const ws = path.join(tmpRoot, 'ws')
const userDataDir = path.join(tmpRoot, 'userdata')
fs.mkdirSync(path.join(ws, 'notes'), { recursive: true })
fs.mkdirSync(path.join(ws, 'archive'), { recursive: true })
fs.mkdirSync(userDataDir, { recursive: true })
fs.mkdirSync(ARTIFACTS_DIR, { recursive: true })

// File 1: Dirty-tab target (will be opened and dirtied in editor; must be auto-protected!)
const dirtyDocPath = path.join(ws, 'notes', '核心设计.ad')
const dirtyDocOrig = [
  '---',
  'title: 核心设计文档',
  'status: active',
  'priority: high',
  'tags:',
  '  - 架构',
  '  - 检索',
  '---',
  '',
  '# 核心设计文档',
  '',
  '当前服务接口仍使用 LegacyToken 进行握手。',
  '第二处引用 LegacyToken 的说明行。',
  '',
].join('\n')
fs.writeFileSync(dirtyDocPath, dirtyDocOrig, 'utf8')

// File 2: Clean open tab target (opened clean, must update in-place via BaseSyncCleanTab with dirty===false!)
const cleanOpenPath = path.join(ws, 'notes', '检索引擎规范.ad')
const cleanOpenOrig = [
  '---',
  'title: 混合检索引擎规范',
  'status: done',
  'priority: high',
  'tags:',
  '  - 架构',
  '  - BM25',
  '---',
  '',
  '# 混合检索引擎规范',
  '',
  '- [ ] 验证 BM25 标题与标签加权',
  '本节描述 [[核心设计]] 与混合检索引擎协同。',
  '兼容旧参数 LegacyToken 以及防 XSS 样本 <img src=x onerror="window.__xss068=1"> 测试。',
  '',
].join('\n')
fs.writeFileSync(cleanOpenPath, cleanOpenOrig, 'utf8')

// File 3: Unopened BOM + CRLF file with FM + fenced code block (must skip FM/code & preserve BOM+CRLF)
const bomBuf = Buffer.from([0xef, 0xbb, 0xbf])
const archivePath = path.join(ws, 'archive', '迁移清单.md')
const archiveCrlf = [
  '---',
  'title: 迁移清单',
  'status: active',
  'summary: LegacyToken in frontmatter must stay intact',
  'tags:',
  '  - 迁移',
  '---',
  '',
  '# 迁移清单',
  '',
  '```ts',
  'const keepCode = "LegacyToken";',
  '```',
  '正文迁移项：将 LegacyToken 统一升级为新令牌。',
  '',
].join('\r\n')
const archiveOrigBuf = Buffer.concat([bomBuf, Buffer.from(archiveCrlf, 'utf8')])
fs.writeFileSync(archivePath, archiveOrigBuf)

// File 4: Lower-ranked body-only doc for BM25 ranking contrast
fs.writeFileSync(
  path.join(ws, 'notes', '日常随笔.md'),
  [
    '---',
    'title: 日常随笔',
    'status: draft',
    'tags:',
    '  - 随笔',
    '---',
    '',
    '# 日常随笔',
    '',
    '顺便记录一下混合检索引擎这个词，但不在标题和标签中。',
    '',
  ].join('\n'),
  'utf8',
)

const session = await ensureVue('v02', {
  ws,
  backEnv: { AUTO_JADE_USER_DATA_DIR: userDataDir },
})

const browser = await chromium.launch({ headless: true })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const start = t0()

try {
  await page.goto(session.url, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.jade-ribbon-hybrid-search', { timeout: 10000 })

  // 1. Open via Ctrl+Shift+H
  await page.keyboard.press('Control+Shift+H')
  await page.waitForSelector('.jade-hybrid-modal .jade-hs-query-input', { timeout: 6000 })
  r.check(await page.locator('.jade-hybrid-modal').isVisible(), 'Ctrl+Shift+H opens .jade-hybrid-modal')

  // 2. Smart Search (BM25 + structured operator + XSS check + click-hit jump to exact line)
  await page.fill('.jade-hs-query-input', 'tag:架构 混合检索引擎')
  await page.click('.jade-hs-run-btn')
  await page.waitForSelector('.jade-hs-results[data-query="tag:架构 混合检索引擎"] .jade-hs-card', { timeout: 6000 })
  const firstCardPath = await page.locator('.jade-hs-card').first().getAttribute('data-path')
  r.eq(firstCardPath, 'notes/检索引擎规范.ad', 'BM25 structured search ranks title-matching doc #1')
  const scoreBadge = await page.locator('.jade-hs-score-badge').first().innerText()
  r.check(scoreBadge.includes('BM25'), 'result card displays BM25 score badge', scoreBadge)

  // Search for XSS payload token to verify escaping in Smart Search snippets
  await page.fill('.jade-hs-query-input', 'LegacyToken')
  await page.click('.jade-hs-run-btn')
  await page.waitForSelector('.jade-hs-results[data-query="LegacyToken"] .jade-hs-card[data-path="notes/检索引擎规范.ad"] .jade-hs-hit', { timeout: 6000 })
  const xssAfterSearch = await page.evaluate(() => window.__xss068)
  r.eq(xssAfterSearch, undefined, 'Smart Search snippet strictly escapes HTML/XSS payload')

  // Click exact hit on notes/检索引擎规范.ad (line 14) -> closes modal, opens doc, jumps to line 14
  const targetHit = page.locator('.jade-hs-results[data-query="LegacyToken"] .jade-hs-card[data-path="notes/检索引擎规范.ad"] .jade-hs-hit').first()
  const hitLineAttr = Number(await targetHit.getAttribute('data-open-line'))
  r.eq(hitLineAttr, 14, 'Smart Search hit reports exact 1-based line 14')
  await targetHit.click()
  await page.waitForFunction(() => !document.querySelector('.jade-hybrid-modal'), { timeout: 5000 })
  await page.waitForFunction(
    () => {
      const st = window.__autoJadeStore
      const ap = st?.active_path?.value ?? st?.active_path
      const ln = Number(st?.cursor_line?.value ?? st?.cursor_line ?? 0)
      return ap === 'notes/检索引擎规范.ad' && ln === 14
    },
    { timeout: 6000 },
  )
  r.check(true, 'clicking .jade-hs-hit opens target doc and jumps to exact line 14')

  // 3. Also open notes/核心设计.ad and make it DIRTY in editor (leave notes/检索引擎规范.ad open & CLEAN)
  await page.evaluate(async () => {
    const app = window.__autoJadeApp
    const st = window.__autoJadeStore
    app?.OpenLink?.('notes/核心设计.ad')
    for (let i = 0; i < 60; i++) {
      const ap = st?.active_path?.value ?? st?.active_path
      if (ap === 'notes/核心设计.ad') break
      await new Promise((res) => setTimeout(res, 30))
    }
    const cur = String(st?.active_body?.value ?? st?.active_body ?? '')
    st?.SrcEdit?.(cur + '\n// 未保存草稿修改')
  })
  await page.waitForFunction(
    () => {
      const st = window.__autoJadeStore
      const tabs = st?.tabs?.value ?? st?.tabs ?? []
      return (
        tabs.some((t) => t.path === 'notes/核心设计.ad' && Boolean(t.dirty)) &&
        tabs.some((t) => t.path === 'notes/检索引擎规范.ad' && !Boolean(t.dirty))
      )
    },
    { timeout: 5000 },
  )
  r.check(true, 'prepared open dirty tab (notes/核心设计.ad) + open clean tab (notes/检索引擎规范.ad)')

  // 4. Open modal via Ctrl+Shift+P Command Palette ("高级检索与跨文件批量替换")
  await page.keyboard.press('Control+Shift+P')
  await page.waitForSelector('.jade-cmd-palette-input', { timeout: 5000 })
  await page.fill('.jade-cmd-palette-input', '高级检索与跨文件批量替换')
  await page.waitForSelector('.jade-cmd-item', { timeout: 4000 })
  await page.locator('.jade-cmd-item').first().click()
  await page.waitForSelector('.jade-hybrid-modal', { timeout: 5000 })
  r.check(await page.locator('.jade-hybrid-modal').isVisible(), 'Ctrl+Shift+P Command Palette opens .jade-hybrid-modal')

  // 5. Switch to Cross-File Safe Replace mode & generate preview (ZERO writes before commit)
  await page.click('.jade-hs-tab-replace')
  await page.waitForSelector('.jade-hs-find-input', { timeout: 4000 })
  await page.fill('.jade-hs-find-input', 'LegacyToken')
  await page.fill('.jade-hs-replace-input', 'ModernToken')
  await page.click('.jade-hs-plan-btn')
  await page.waitForSelector('.jade-hs-plan-files[data-find="LegacyToken"] .jade-hs-plan-file', { timeout: 6000 })

  const planFileCount = await page.locator('.jade-hs-plan-file').count()
  r.eq(planFileCount, 3, 'replace preview lists all 3 matching files')

  // Verify dirty-tab auto-protection on notes/核心设计.ad
  const dirtyRow = page.locator('.jade-hs-plan-file[data-file-path="notes/核心设计.ad"]')
  const dirtyCb = dirtyRow.locator('.jade-hs-file-check')
  r.eq(await dirtyCb.isDisabled(), true, 'dirty tab checkbox is auto-disabled')
  r.eq(await dirtyCb.isChecked(), false, 'dirty tab checkbox is auto-unchecked')
  const guardText = await dirtyRow.locator('.jade-hs-dirty-guard').innerText()
  r.check(guardText.includes('未保存修改'), 'dirty tab displays amber .jade-hs-dirty-guard badge', guardText)

  // Verify clean files are checked and diff lines escape XSS
  const cleanCb = page.locator('.jade-hs-plan-file[data-file-path="notes/检索引擎规范.ad"] .jade-hs-file-check')
  r.eq(await cleanCb.isDisabled(), false, 'clean open tab checkbox is enabled')
  r.eq(await cleanCb.isChecked(), true, 'clean open tab checkbox is checked by default')
  const xssAfterPlan = await page.evaluate(() => window.__xss068)
  r.eq(xssAfterPlan, undefined, 'Replace diff preview strictly escapes XSS payload')
  const diffDelCount = await page.locator('.jade-hs-diff-del').count()
  const diffAddCount = await page.locator('.jade-hs-diff-add').count()
  r.check(diffDelCount >= 3 && diffAddCount >= 3, 'diff preview renders red (-) and green (+) rows', { diffDelCount, diffAddCount })

  // Verify ZERO disk writes before clicking commit
  r.eq(fs.readFileSync(dirtyDocPath, 'utf8'), dirtyDocOrig, 'before commit: dirty file unchanged on disk')
  r.eq(fs.readFileSync(cleanOpenPath, 'utf8'), cleanOpenOrig, 'before commit: clean open file unchanged on disk')
  r.check(eqBuf(readBytes(archivePath), archiveOrigBuf), 'before commit: archive BOM+CRLF file unchanged on disk')

  // 6. Capture Dark & Light screenshots of the Replace Preview with Dirty-Tab Guard (theme-verified!)
  const ensureTheme = async (wantDark) => {
    const isDark = await page.evaluate(() => document.documentElement.classList.contains('dark'))
    if (isDark !== wantDark) {
      await page.evaluate(() => window.__autoJadeApp?.ActToggleTheme?.())
      await page.waitForFunction((w) => document.documentElement.classList.contains('dark') === w, wantDark, { timeout: 3000 })
      await page.waitForTimeout(140)
    }
  }
  await ensureTheme(true)
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v01-hybrid-replace-dark.png') })
  await ensureTheme(false)
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v01-hybrid-replace-light.png') })
  await ensureTheme(true)
  r.check(
    fs.existsSync(path.join(ARTIFACTS_DIR, 'v01-hybrid-replace-dark.png')) &&
      fs.existsSync(path.join(ARTIFACTS_DIR, 'v01-hybrid-replace-light.png')),
    'captured Dark & Light visual screenshots',
  )

  // 7. Commit safe batch replace (PLAN-044)
  await page.click('.jade-hs-commit-btn')
  await page.waitForSelector('.jade-hs-receipt', { timeout: 6000 })
  const receiptText = await page.locator('.jade-hs-receipt').innerText()
  r.check(receiptText.includes('已替换 2 个文件') && receiptText.includes('2 处'), 'commit receipt reports 2 applied files & 2 matches', receiptText)

  // Verify dirty file ZERO disk writes!
  r.eq(fs.readFileSync(dirtyDocPath, 'utf8'), dirtyDocOrig, 'after commit: dirty file has ZERO disk writes')

  // Verify clean open tab synced via BaseSyncCleanTab with ZERO false dirty!
  const cleanTabState = await page.evaluate(() => {
    const st = window.__autoJadeStore
    const tabs = st?.tabs?.value ?? st?.tabs ?? []
    const tb = tabs.find((t) => t.path === 'notes/检索引擎规范.ad')
    return tb ? { dirty: Boolean(tb.dirty), body: String(tb.body ?? '') } : null
  })
  r.eq(cleanTabState?.dirty, false, 'open clean tab remains dirty === false after BaseSyncCleanTab sync')
  r.check(
    cleanTabState?.body?.includes('ModernToken') && !cleanTabState?.body?.includes('LegacyToken'),
    'open clean tab body synced in-place with ModernToken',
  )

  // Verify archive BOM+CRLF file preserved BOM, CRLF, FM, and ``` code fence
  const expectedArchiveCrlf = [
    '---',
    'title: 迁移清单',
    'status: active',
    'summary: LegacyToken in frontmatter must stay intact',
    'tags:',
    '  - 迁移',
    '---',
    '',
    '# 迁移清单',
    '',
    '```ts',
    'const keepCode = "LegacyToken";',
    '```',
    '正文迁移项：将 ModernToken 统一升级为新令牌。',
    '',
  ].join('\r\n')
  r.check(
    eqBuf(readBytes(archivePath), Buffer.concat([bomBuf, Buffer.from(expectedArchiveCrlf, 'utf8')])),
    'archive BOM+CRLF file updated byte-losslessly (FM & fenced code untouched)',
  )

  // 8. Press Escape -> modal closes & focus returns to .cm-content
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !document.querySelector('.jade-hybrid-modal'), { timeout: 5000 })
  await page.waitForFunction(
    () => Boolean(document.activeElement && document.activeElement.closest?.('.cm-content')),
    { timeout: 5000 },
  )
  r.check(true, 'Escape closes .jade-hybrid-modal and returns focus cleanly to .cm-content')

  // 9. Reload page and verify committed replacement persists on disk & UI
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.jade-ribbon-hybrid-search', { timeout: 10000 })
  await page.evaluate(() => window.__autoJadeApp?.OpenLink?.('notes/检索引擎规范.ad'))
  await page.waitForFunction(
    () => {
      const st = window.__autoJadeStore
      return (st?.active_path?.value ?? st?.active_path) === 'notes/检索引擎规范.ad' &&
        String(st?.active_body?.value ?? st?.active_body ?? '').includes('ModernToken')
    },
    { timeout: 6000 },
  )
  r.check(true, 'committed replacement survives full page reload')
} finally {
  await browser.close()
  await session.stop()
  fs.rmSync(tmpRoot, { recursive: true, force: true })
}

const out = r.done(Math.round(t0() - start))
if (!out.ok) process.exit(1)
