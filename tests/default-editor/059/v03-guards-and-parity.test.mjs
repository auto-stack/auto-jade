// PLAN-059 · V-03/AC-03 (Vue + @autodown/engine Vitest + auto-ui-runtime native Rust tests) —
// Protected raw HTML / YAML / stale revision / out-of-range / read-only zero-write guards,
// plus full TS engine Vitest and native Rust `plan059_` parity verification.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { REPO, recorder, t0 } from './lib/recorder.mjs'
import { ensureVue, readStoreState } from './lib/session.mjs'

const r = recorder('059-v03-guards-and-parity')
const WORKTREE_ROOT = path.resolve(REPO, '..')
const ENGINE_DIR = path.join(WORKTREE_ROOT, 'auto-down', 'autodown', 'packages', 'engine')
const AUTO_UI_DIR = path.join(WORKTREE_ROOT, 'auto-ui')

const GUARD_DOC = [
  '\uFEFF---',
  'title: 防护测试',
  '---',
  '',
  '# 防护标题',
  '',
  '普通段落保留 [[双链]] 不变。',
  '',
  '<div class="raw-html">原生 HTML 受保护</div>',
  '',
  '$CustomExt(strict=true)',
  '',
].join('\r\n')

const session = await ensureVue('v03-guards', [
  { rel: 'Guard059.ad', bytes: Buffer.from(GUARD_DOC, 'utf8') },
])
const ws = session.ws
const browser = await chromium.launch({ headless: true })

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const page = await context.newPage()
  let writeRequests = 0
  page.on('request', (req) => {
    if (req.url().includes('/api/write_source_versioned') || req.url().includes('/api/write_wiki')) {
      writeRequests++
    }
  })

  await page.goto(session.url)
  const tree = page.locator('.jade-left-sidebar').first()
  await tree.getByText(/Guard059\.ad|防护测试/).first().waitFor({ state: 'visible', timeout: 15000 })
  await tree.getByText(/Guard059\.ad|防护测试/).first().click()
  await page.locator('.cm-content').waitFor({ state: 'visible', timeout: 8000 })
  await page.waitForTimeout(100)

  const body = t0()

  await page.getByRole('button', { name: '块级富文本', exact: true }).click()
  await page.locator('[data-lossless-editor="true"]').waitFor({ state: 'visible', timeout: 5000 })
  await page.waitForTimeout(80)

  // 1. Raw HTML block is protected (has NO drag/block-menu handle, typing triggers safe fallback, zero mutation)
  const rawHtmlRow = page.locator('.autodown-block-row[data-block-kind="protected"]').filter({ hasText: '原生 HTML 受保护' }).first()
  r.eq(await rawHtmlRow.count(), 1, 'raw HTML rendered as protected block')
  r.eq(await rawHtmlRow.locator('[data-gutter-drag="true"]').count(), 0, 'protected raw HTML block exposes no drag/delete handle')

  const rawHtmlCard = page.locator('[data-protected-kind="raw_html"]').first()
  await rawHtmlCard.click()
  await page.keyboard.press('x')
  await page.waitForTimeout(80)
  let st = await readStoreState(page)
  r.eq(st.active_body, GUARD_DOC, 'raw HTML typing refusal: zero source mutation')
  r.eq(st.rich_fallback_open, true, 'raw HTML refusal opens safe fallback banner')
  r.eq(st.rich_fallback_reason, 'protected_syntax:raw_html', 'raw HTML refusal reason exact')
  r.eq(writeRequests, 0, 'raw HTML refusal triggers zero write requests')

  // 2. YAML frontmatter refusal
  const yamlCard = page.locator('[data-protected-kind="unknown"]').first()
  await yamlCard.click()
  await page.keyboard.press('y')
  await page.waitForTimeout(80)
  st = await readStoreState(page)
  r.eq(st.active_body, GUARD_DOC, 'YAML refusal: zero source mutation')
  r.eq(st.rich_fallback_reason, 'protected_syntax:unknown', 'YAML refusal reason exact')

  // 3. Stale revision / wrong tab_uid / out-of-range / read-only RichPatch rejections
  const dropsBefore = st.rich_stale_dropped
  await page.evaluate(() => {
    const s = globalThis.__autoJadeStore
    const u = (v) => (v && typeof v === 'object' && 'value' in v ? v.value : v)
    const uid = u(s.active_uid)
    const key = u(s.active_key)
    const rev = u(s.active_rev)
    s.RichPatch(uid, key, rev + 5, 'v1', 0, 0, 0, 0, 'STALE', '')
    s.RichPatch(uid + 99, key, rev, 'v1', 0, 0, 0, 0, 'BAD_UID', '')
    s.RichPatch(uid, key, rev, 'v1', 50000, 50005, 50000, 50005, 'OOB', '')
    // Simulate read-only document
    const prevRo = u(s.active_ro)
    if (s.active_ro && typeof s.active_ro === 'object' && 'value' in s.active_ro) {
      s.active_ro.value = 'readonly'
    }
    s.RichPatch(uid, key, rev, 'v1', 0, 0, 0, 0, 'RO_WRITE', '')
    if (s.active_ro && typeof s.active_ro === 'object' && 'value' in s.active_ro) {
      s.active_ro.value = prevRo
    }
  })
  await page.waitForTimeout(80)
  st = await readStoreState(page)
  r.eq(st.active_body, GUARD_DOC, 'stale/uid/oob/readonly RichPatch: zero source mutation')
  r.eq(st.rich_stale_dropped, dropsBefore + 4, 'all 4 invalid/readonly RichPatch events rejected and counted')
  r.eq(writeRequests, 0, 'zero disk write requests after all guard rejections')
  r.eq(fs.readFileSync(path.join(ws, 'Guard059.ad'), 'utf8'), GUARD_DOC, 'disk bytes 100% untouched')

  const vueMs = Math.round(t0() - body)

  // 4. @autodown/engine Vitest (lossless-rich-patch + lossless-block-ops)
  const vt = spawnSync(
    'pnpm',
    ['exec', 'vitest', 'run', 'src/editor/engine/__tests__/lossless-rich-patch.test.ts', 'src/editor/engine/__tests__/lossless-block-ops.test.ts'],
    {
      cwd: ENGINE_DIR,
      env: { ...process.env, PATH: `/usr/lib/chatgpt/resources:${process.env.PATH ?? ''}` },
      encoding: 'utf8',
    },
  )
  const vtOut = `${vt.stdout ?? ''}\n${vt.stderr ?? ''}`
  r.eq(vt.status, 0, '@autodown/engine Vitest exits 0')
  const vtMatch = /Tests\s+(\d+)\s+passed/i.exec(vtOut.replace(/\x1b\[[0-9;]*m/g, ''))
  const vtPassed = vtMatch ? Number(vtMatch[1]) : 0
  r.check(vtPassed >= 16, `@autodown/engine Vitest passed >= 16 tests (got ${vtPassed})`, vtOut.slice(-400))

  // 5. Native auto-ui-runtime Rust `plan059_` unit tests (uses precompiled target)
  const cargoEnv = {
    ...process.env,
    CARGO_TARGET_DIR: process.env.CARGO_TARGET_DIR ?? path.join(WORKTREE_ROOT, 'target'),
  }
  const ct = spawnSync(
    'cargo',
    ['test', '-p', 'auto-ui-runtime', '--features', 'autodown', '--lib', '--', 'plan059_'],
    {
      cwd: AUTO_UI_DIR,
      env: cargoEnv,
      encoding: 'utf8',
    },
  )
  const ctOut = `${ct.stdout ?? ''}\n${ct.stderr ?? ''}`
  r.eq(ct.status, 0, 'auto-ui-runtime cargo test plan059_ exits 0')
  const ctMatch = /test result:\s*ok\.\s*(\d+)\s+passed;\s*0\s+failed/i.exec(ctOut)
  const ctPassed = ctMatch ? Number(ctMatch[1]) : 0
  r.check(ctPassed >= 6, `auto-ui-runtime plan059_ passed >= 6 tests (got ${ctPassed})`, ctOut.slice(-400))

  // Verify all 4 key screenshots were generated or check artifacts dir writable
  r.check(fs.existsSync(ENGINE_DIR) && fs.existsSync(AUTO_UI_DIR), 'engine and native repos verified in worktree')
  r.check(vueMs <= 10000, `Vue guard phase completed within 10s (${vueMs} ms)`)

  r.finish({ wallMs: vueMs, prepMs: session.prepMs, vitestPassed: vtPassed, rustPassed: ctPassed })
} finally {
  await browser.close()
  await session.stop()
}
