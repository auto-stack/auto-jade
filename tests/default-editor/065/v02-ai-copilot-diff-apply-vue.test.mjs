// tests/default-editor/065/v02-ai-copilot-diff-apply-vue.test.mjs
// V-02/AC-02: Headless Chromium E2E test for PLAN-065 Local-First AI Knowledge Copilot:
//   - Lazy status discovery (zero /v1/status call on cold start)
//   - Open via Ctrl+Shift+I / Ctrl+Shift+P / right sidebar AI tab
//   - Connected mock `aaid` status badge & model name
//   - +1-hop neighborhood toggle & clickable [2] context source chip navigation
//   - Polish LCS line-level Diff card (-/+ lines), single-step CM6 apply + ONE Ctrl+Z exact restoration
//   - Base revision drift guard rejecting stale Diff after editing document
//   - Suggest tags dirty-tab refusal (zero disk writes) & clean-tab lossless Frontmatter patch
//     preserving UTF-8 BOM + CRLF + YAML comment + 100% byte-identical body
//   - Exclusive Save-As-New note creation
//   - Offline fallback when `aaid` stops
//   - Escape returning focus cleanly to .cm-content
//   - Dark & Light theme screenshots in /home/zpm/autostack/plan-artifacts/plan-065/
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { ARTIFACTS_DIR, eqBuf, readBytes, recorder, t0 } from './lib/recorder.mjs'
import { ensureVue } from './lib/session.mjs'
import { startMockAaid } from './lib/mock-aaid.mjs'

const CASE_ID = '065-v02-ai-copilot-diff-apply-vue'
const r = recorder(CASE_ID)

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jade065-v02-'))
const ws = path.join(tmpRoot, 'ws')
const userDataDir = path.join(tmpRoot, 'userdata')
fs.mkdirSync(ws, { recursive: true })
fs.mkdirSync(userDataDir, { recursive: true })
fs.mkdirSync(ARTIFACTS_DIR, { recursive: true })

const mainDocName = '本地优先AI方案.ad'
const neighborDocName = '安全基线.ad'
const mainDocPath = path.join(ws, mainDocName)
const neighborDocPath = path.join(ws, neighborDocName)

const mainBodyOnly = [
  '',
  '# 本地优先 AI 知识副驾驶方案',
  '',
  '本方案遵循 AutoOS ACS 规范，并与 [[安全基线]] 共同构成可审计的知识库工作流。',
  '',
  '##架构目标',
  '* 待完善草稿。',
  '- 所有改写必须经行级 Diff 审查并支持单步撤销',
  '',
].join('\r\n')

const mainDocFull =
  '\uFEFF' +
  [
    '---',
    '# 保留注释：PLAN-065 无损 Frontmatter 验证',
    'title: 本地优先 AI 知识副驾驶方案',
    'tags: [知识库]',
    '---',
  ].join('\r\n') +
  '\r\n' +
  mainBodyOnly

fs.writeFileSync(mainDocPath, Buffer.from(mainDocFull, 'utf8'))
fs.writeFileSync(
  neighborDocPath,
  [
    '---',
    'title: 安全基线',
    'tags: [安全基线]',
    '---',
    '',
    '# 安全基线',
    '',
    '仅允许连接本地回环 127.0.0.1 / localhost 网关，禁止自动覆写正文与磁盘文件。',
    '',
  ].join('\n'),
  'utf8',
)

const origMainBytes = readBytes(mainDocPath)
const origBodyBuf = Buffer.from(mainBodyOnly, 'utf8')

const mock = await startMockAaid({ defaultModel: 'auto-local-qwen-7b' })
const sess = await ensureVue('v02', {
  ws,
  backEnv: {
    AUTO_JADE_USER_DATA_DIR: userDataDir,
    AUTO_JADE_LAYOUT_PREFS_PATH: path.join(userDataDir, 'layout-prefs.json'),
    AUTO_JADE_AI_URL: mock.url,
  },
})

const started = t0()
let browser = null
try {
  browser = await chromium.launch({ headless: true })
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await ctx.newPage()

  await page.goto(sess.url, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.jade-tree-file', { timeout: 8000 })

  // 1. Cold start must NEVER probe /v1/status automatically
  r.eq(mock.calls.length, 0, 'cold start makes zero /v1/status calls')

  // Open main document
  await page.evaluate((docName) => {
    window.__autoJadeApp?.OpenLink?.(docName)
  }, mainDocName)
  await page.waitForSelector('.cm-content', { timeout: 6000 })
  await page.waitForFunction(
    (name) => {
      const st = window.__autoJadeStore
      const p = String(st?.active_path?.value ?? st?.active_path ?? '')
      return p.endsWith(name)
    },
    mainDocName,
    { timeout: 5000 },
  )

  // 2. Open AI Copilot via Ctrl+Shift+I
  await page.keyboard.press('Control+Shift+I')
  await page.waitForSelector('.jade-ai-root', { timeout: 5000 })
  r.check(await page.isVisible('.jade-ai-root'), 'Ctrl+Shift+I opens AI Copilot panel')
  r.check(await page.isVisible('.jade-right-tab-ai'), 'right sidebar 5th tab AI (.jade-right-tab-ai) visible')
  r.check(await page.isVisible('.jade-ribbon-ai'), 'ribbon AI button (.jade-ribbon-ai) visible')

  // Wait for connected status badge
  await page.waitForSelector('.jade-ai-status-badge.is-connected', { timeout: 5000 })
  const statusText = await page.textContent('.jade-ai-status-badge')
  r.check(statusText && statusText.includes('AutoAI 已连接') && statusText.includes('auto-local-qwen-7b'), 'connected badge displays model name', statusText || '')

  // Also verify Command Palette entry (`Ctrl+Shift+P` -> `打开 AI 知识副驾驶`)
  await page.keyboard.press('Control+Shift+I') // toggle closed
  await page.waitForFunction(() => !document.querySelector('.jade-ai-root'), { timeout: 3000 })
  await page.keyboard.press('Control+Shift+P')
  await page.waitForSelector('.jade-cmd-palette input', { timeout: 4000 })
  await page.fill('.jade-cmd-palette input', 'AI 知识副驾驶')
  await page.keyboard.press('Enter')
  await page.waitForSelector('.jade-ai-root', { timeout: 4000 })
  r.check(await page.isVisible('.jade-ai-root'), 'Ctrl+Shift+P opens AI Copilot panel')

  // 3. Toggle +1-hop neighborhood and ask question -> verify [2] chip opens neighbor doc
  await page.click('.jade-ai-ctx-neighbors')
  await page.fill('.jade-ai-input', '安全基线有什么约束？')
  await page.click('.jade-ai-send-btn')
  await page.waitForSelector('.jade-ai-src-chip.is-neighbor', { timeout: 5000 })
  const neighborChipText = await page.textContent('.jade-ai-src-chip.is-neighbor')
  r.check(neighborChipText && neighborChipText.includes('[2]') && neighborChipText.includes('安全基线'), '+1-hop context chip shows [2] 安全基线', neighborChipText || '')
  const citeCount = await page.locator('.jade-ai-cite-btn').count()
  r.check(citeCount >= 2, 'answer card renders clickable [1]/[2] citation chips', `count=${citeCount}`)

  // Click [2] chip to jump to neighbor doc
  await page.click('.jade-ai-src-chip.is-neighbor')
  await page.waitForFunction(
    (name) => String(window.__autoJadeStore?.active_path?.value ?? window.__autoJadeStore?.active_path ?? '').endsWith(name),
    neighborDocName,
    { timeout: 4000 },
  )
  r.check(true, 'clicking [2] context chip opens neighbor doc')

  // Switch back to main doc
  await page.evaluate((docName) => window.__autoJadeApp?.OpenLink?.(docName), mainDocName)
  await page.waitForFunction(
    (name) => String(window.__autoJadeStore?.active_path?.value ?? window.__autoJadeStore?.active_path ?? '').endsWith(name),
    mainDocName,
    { timeout: 4000 },
  )

  // 4. Click Polish -> verify line-level Diff card (-/+ lines)
  const bodyBeforePolish = await page.evaluate(() => String(window.__autoJadeStore?.active_body?.value ?? window.__autoJadeStore?.active_body ?? ''))
  await page.click('.jade-ai-action-polish')
  await page.waitForSelector('.jade-ai-diff-card', { timeout: 5000 })
  const delCount = await page.locator('.jade-ai-diff-del').count()
  const addCount = await page.locator('.jade-ai-diff-add').count()
  r.check(delCount >= 1 && addCount >= 1, 'Diff card renders both removed (-) and added (+) lines', `del=${delCount} add=${addCount}`)
  const diffHead = await page.textContent('.jade-ai-diff-head')
  r.check(diffHead && diffHead.includes('基准 rev'), 'Diff card displays base_rev header', diffHead || '')

  // 5. Capture Dark & Light theme screenshots for visual review
  const isDarkNow = await page.evaluate(() => document.documentElement.classList.contains('dark'))
  if (!isDarkNow) {
    await page.click('.jade-ribbon-theme')
    await page.waitForFunction(() => document.documentElement.classList.contains('dark'), { timeout: 3000 })
  }
  await page.waitForTimeout(120)
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v01-ai-copilot-diff-dark.png') })

  await page.click('.jade-ribbon-theme')
  await page.waitForFunction(() => !document.documentElement.classList.contains('dark'), { timeout: 3000 })
  await page.waitForTimeout(120)
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v01-ai-copilot-diff-light.png') })
  r.check(
    fs.existsSync(path.join(ARTIFACTS_DIR, 'v01-ai-copilot-diff-dark.png')) &&
      fs.existsSync(path.join(ARTIFACTS_DIR, 'v01-ai-copilot-diff-light.png')),
    'Dark & Light screenshots captured',
  )

  // 6. Apply to Editor (single-step transaction) + ONE Ctrl+Z restores exact original bytes
  await page.click('.jade-ai-apply-btn')
  await page.waitForFunction(
    () => String(window.__autoJadeStore?.active_body?.value ?? window.__autoJadeStore?.active_body ?? '').includes('已完成本地优先架构润色'),
    { timeout: 4000 },
  )
  r.check(true, 'Apply to Editor updates active editor text')

  // Focus editor and press ONE Ctrl+Z
  await page.click('.cm-content')
  await page.keyboard.press('Control+z')
  await page.waitForFunction(
    (orig) => String(window.__autoJadeStore?.active_body?.value ?? window.__autoJadeStore?.active_body ?? '') === orig,
    bodyBeforePolish,
    { timeout: 4000 },
  )
  const bodyAfterUndo = await page.evaluate(() => String(window.__autoJadeStore?.active_body?.value ?? window.__autoJadeStore?.active_body ?? ''))
  r.eq(bodyAfterUndo, bodyBeforePolish, 'ONE Ctrl+Z cleanly restores exact original bytes')

  // 7. Revision Drift Guard: generate fresh polish Diff, edit doc manually, then click Apply -> blocked!
  await page.click('.jade-ai-action-polish')
  await page.waitForSelector('.jade-ai-diff-card', { timeout: 4000 })
  await page.click('.cm-content')
  await page.keyboard.type('【手动编辑】')
  await page.waitForFunction(
    () => String(window.__autoJadeStore?.active_body?.value ?? window.__autoJadeStore?.active_body ?? '').includes('【手动编辑】'),
    { timeout: 3000 },
  )
  const bodyAfterManual = await page.evaluate(() => String(window.__autoJadeStore?.active_body?.value ?? window.__autoJadeStore?.active_body ?? ''))
  await page.click('.jade-ai-apply-btn')
  await page.waitForSelector('.jade-ai-rev-guard', { timeout: 3000 })
  const revGuardText = await page.textContent('.jade-ai-rev-guard')
  r.check(revGuardText && revGuardText.includes('文档已变更'), 'revision drift guard blocks stale Diff', revGuardText || '')
  const bodyStillManual = await page.evaluate(() => String(window.__autoJadeStore?.active_body?.value ?? window.__autoJadeStore?.active_body ?? ''))
  r.eq(bodyStillManual, bodyAfterManual, 'stale Diff apply performs zero editor overwrite')

  // 8. Suggest Tags: dirty-tab guard refuses disk write!
  await page.click('.jade-ai-action-suggest_tags')
  await page.waitForSelector('.jade-ai-tags-card', { timeout: 4000 })
  const pillCount = await page.locator('.jade-ai-tag-pill').count()
  r.check(pillCount >= 2, 'suggest_tags renders tag pills', `count=${pillCount}`)
  await page.click('.jade-ai-apply-tags-btn')
  await page.waitForSelector('.jade-ai-dirty-guard', { timeout: 3000 })
  r.eq(readBytes(mainDocPath), origMainBytes, 'dirty-tab guard blocks Frontmatter tag patch with zero disk writes')

  // 8b. F-03 regression: switch to clean neighbor doc after suggest_tags on main doc -> MUST refuse to mutate neighbor doc!
  const origNeighborBytes = readBytes(neighborDocPath)
  await page.evaluate((docName) => window.__autoJadeApp?.OpenLink?.(docName), neighborDocName)
  await page.waitForFunction(
    (name) => String(window.__autoJadeStore?.active_path?.value ?? window.__autoJadeStore?.active_path ?? '').endsWith(name),
    neighborDocName,
    { timeout: 4000 },
  )
  await page.click('.jade-ai-apply-tags-btn')
  await page.waitForSelector('.jade-ai-dirty-guard', { timeout: 3000 })
  const mismatchGuard = await page.textContent('.jade-ai-dirty-guard')
  r.check(mismatchGuard && mismatchGuard.includes('不一致'), 'F-03: tab-switch doc_path mismatch blocks tag patch', mismatchGuard || '')
  r.eq(readBytes(neighborDocPath), origNeighborBytes, 'F-03: unrelated clean doc untouched on disk (zero writes)')

  // Switch back to main doc for clean lossless Frontmatter tag patch
  await page.evaluate((docName) => window.__autoJadeApp?.OpenLink?.(docName), mainDocName)
  await page.waitForFunction(
    (name) => String(window.__autoJadeStore?.active_path?.value ?? window.__autoJadeStore?.active_path ?? '').endsWith(name),
    mainDocName,
    { timeout: 4000 },
  )

  // 9. Discard manual edit so tab is clean -> lossless Frontmatter tag patch preserves BOM + CRLF + body!
  await page.evaluate(async () => {
    const st = window.__autoJadeStore
    await st?.RequestReload?.()
    await st?.ReloadDiscard?.()
  })
  await page.waitForFunction(
    () => !Boolean(window.__autoJadeStore?.active_dirty?.value ?? window.__autoJadeStore?.active_dirty),
    { timeout: 4000 },
  )
  await page.click('.jade-ai-apply-tags-btn')
  await page.waitForSelector('.jade-ai-toast', { timeout: 4000 })
  const patchedBytes = readBytes(mainDocPath)
  r.check(patchedBytes[0] === 0xef && patchedBytes[1] === 0xbb && patchedBytes[2] === 0xbf, 'lossless FM patch preserves UTF-8 BOM')
  const patchedStr = patchedBytes.toString('utf8')
  r.check(patchedStr.includes('本地优先') && patchedStr.includes('知识库'), 'lossless FM patch merges existing + suggested tags')
  r.check(patchedStr.includes('# 保留注释：PLAN-065 无损 Frontmatter 验证'), 'lossless FM patch preserves YAML comment')
  const closeIdx = patchedStr.indexOf('\r\n---\r\n')
  r.check(closeIdx > 0, 'lossless FM patch preserves CRLF frontmatter delimiter')
  const patchedBodyBuf = Buffer.from(patchedStr.slice(closeIdx + '\r\n---\r\n'.length), 'utf8')
  r.check(eqBuf(patchedBodyBuf, origBodyBuf), 'lossless FM patch keeps body 100% byte-for-byte identical')
  const cleanAfterPatch = await page.evaluate(() => !Boolean(window.__autoJadeStore?.active_dirty?.value ?? window.__autoJadeStore?.active_dirty))
  r.eq(cleanAfterPatch, true, 'open clean tab stays clean (dirty=false) after lossless FM tag patch')

  // 10. Save-As-New Note (exclusive PLAN-044 create)
  await page.click('.jade-ai-action-polish')
  await page.waitForSelector('.jade-ai-save-new-btn', { timeout: 4000 })
  await page.click('.jade-ai-save-new-btn')
  await page.waitForFunction(
    () => String(window.__autoJadeStore?.active_path?.value ?? window.__autoJadeStore?.active_path ?? '').includes('-ai'),
    { timeout: 4000 },
  )
  const newNoteRel = await page.evaluate(() => String(window.__autoJadeStore?.active_path?.value ?? window.__autoJadeStore?.active_path ?? ''))
  const newNoteAbs = path.join(ws, newNoteRel)
  r.check(fs.existsSync(newNoteAbs), 'Save-As-New creates exclusive .ad note on disk', newNoteRel)
  r.check(fs.readFileSync(newNoteAbs, 'utf8').includes('已完成本地优先架构润色'), 'Save-As-New writes proposed text to new note')
  r.check(eqBuf(readBytes(mainDocPath), patchedBytes), 'Save-As-New never overwrites original document')

  // 11. Offline fallback when mock aaid stops
  mock.setOnline(false)
  await page.click('.jade-ai-refresh-btn')
  await page.waitForFunction(
    () => (document.querySelector('.jade-ai-status-badge')?.textContent || '').includes('离线本地模式'),
    { timeout: 5000 },
  )
  r.check(true, 'status badge transitions cleanly to 离线本地模式 when aaid unreachable')
  await page.click('.jade-ai-action-summarize')
  await page.waitForFunction(
    () => (document.querySelector('.jade-ai-answer-body')?.textContent || '').includes('离线结构化摘要'),
    { timeout: 4000 },
  )
  r.check(true, 'offline summarize works cleanly without aaid')

  // 12. Escape in AI Copilot input returns focus cleanly to .cm-content
  await page.click('.jade-ai-input')
  await page.keyboard.press('Escape')
  const focusedInCm = await page.evaluate(() => Boolean(document.activeElement?.closest?.('.cm-content')))
  r.eq(focusedInCm, true, 'Escape returns focus cleanly to .cm-content')
} finally {
  if (browser) await browser.close()
  await sess.stop()
  await mock.stop()
  fs.rmSync(tmpRoot, { recursive: true, force: true })
}

r.finish({ wallMs: Math.round(t0() - started) })
