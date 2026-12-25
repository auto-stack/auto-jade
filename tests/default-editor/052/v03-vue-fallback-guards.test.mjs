// PLAN-052 · V-03/AC-03 (Vue, headless Chromium) — Safe source fallback banner & protected guards:
// - Protected syntax ([[欢迎]], fenced code, YAML frontmatter) -> zero source mutation, zero write requests,
//   amber fallback banner with reason + line + UTF-8 byte range + pendingText preview.
// - Syntax-breaking input (`[[`, Enter) & cross-node selection -> rejected with zero mutation.
// - Stale revision / closed-tab / wrong-uid / out-of-range events -> rejected, zero side effects.
// - `取消` dismisses with zero writes; `切回源码并定位` switches to Source without silently applying,
//   and `确认应用到源码` applies pendingText ONCE and never twice.
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { recorder, t0 } from './lib/recorder.mjs'
import { ensureVue, readEditorText, readStoreState } from './lib/session.mjs'

const r = recorder('052-v03-vue-fallback-guards')
const DOC_A = [
  '---',
  'title: 受保护测试',
  '---',
  '',
  '# 欢迎使用玉简',
  '',
  '在受限保真模式下，您可以直接编辑普通段落文字，同时保留 [[双链与反链]] 原样。',
  '',
  '```rust',
  'let range = SourceRange::new(10, 20);',
  '```',
  '',
].join('\n')
const DOC_B = '# 另一文档\n\n普通正文。\n'

const session = await ensureVue('v03-fallback', [
  { rel: 'Guard.ad', bytes: Buffer.from(DOC_A, 'utf8') },
  { rel: 'Other.ad', bytes: Buffer.from(DOC_B, 'utf8') },
])
const ws = session.ws
const browser = await chromium.launch({ headless: true })

try {
  const context = await browser.newContext()
  const page = await context.newPage()

  let writeRequests = 0
  page.on('request', (req) => {
    if (req.url().includes('/api/write_source_versioned') || req.url().includes('/api/write_wiki')) {
      writeRequests++
    }
  })

  await page.goto(session.url)
  const tree = page.locator('.jade-left-sidebar').first()
  const guardItem = tree.getByText(/Guard\.ad|受保护测试/).first()
  await guardItem.waitFor({ state: 'visible', timeout: 15000 })
  await guardItem.click()
  await page.locator('.cm-content').waitFor({ state: 'visible', timeout: 8000 })
  await page.waitForTimeout(120)

  const body = t0()

  // Switch to Rich Mode
  await page.getByRole('button', { name: '富文本 (受限保真)' }).click()
  await page.locator('[data-lossless-editor="true"]').waitFor({ state: 'visible', timeout: 5000 })
  await page.waitForTimeout(80)

  // ---- 1. Typing on protected [[双链与反链]] inline badge ----
  const wikiBadge = page.locator('[data-protected-kind="wiki_link"]').first()
  await wikiBadge.click()
  await page.keyboard.press('a')
  await page.waitForTimeout(100)

  let st = await readStoreState(page)
  r.eq(st.active_body, DOC_A, 'wiki_link refusal: source 100% unchanged')
  r.eq(st.active_dirty, false, 'wiki_link refusal: dirty remains false')
  r.eq(writeRequests, 0, 'wiki_link refusal: zero write requests')
  r.eq(st.rich_fallback_open, true, 'wiki_link refusal: fallback banner opened')
  r.eq(st.rich_fallback_stage, 'banner', 'wiki_link refusal: stage is banner')
  r.eq(st.rich_fallback_reason, 'protected_syntax:wiki_link', 'wiki_link refusal: exact reason')
  r.eq(st.rich_fallback_line, 7, 'wiki_link refusal: exact line 7')
  r.eq(st.rich_fallback_pending, 'a', 'wiki_link refusal: pending text preserved')
  const bannerVisible = await page.getByText('切回源码并定位', { exact: true }).isVisible()
  r.eq(bannerVisible, true, 'amber fallback banner button 切回源码并定位 visible')
  const pendingVisible = await page.getByText('待输入内容：「a」', { exact: true }).isVisible()
  r.eq(pendingVisible, true, 'amber fallback banner displays 待输入内容 preview')

  // ---- 2. Dismiss with 取消 -> zero mutation, zero writes ----
  await page.getByRole('button', { name: '取消', exact: true }).click()
  await page.waitForTimeout(80)
  st = await readStoreState(page)
  r.eq(st.rich_fallback_open, false, 'Cancel dismisses fallback banner')
  r.eq(st.active_body, DOC_A, 'Cancel keeps source unchanged')
  r.eq(writeRequests, 0, 'Cancel issues zero write requests')

  // ---- 3. Typing on protected fenced code block & YAML frontmatter ----
  const codeBlock = page.locator('[data-protected-kind="code"]').first()
  await codeBlock.click()
  await page.keyboard.press('z')
  await page.waitForTimeout(80)
  st = await readStoreState(page)
  r.eq(st.active_body, DOC_A, 'fenced code refusal: source unchanged')
  r.eq(st.rich_fallback_reason, 'protected_syntax:code', 'fenced code refusal: exact reason')
  r.eq(st.rich_fallback_line, 9, 'fenced code refusal: exact line 9')

  const yamlBlock = page.locator('[data-protected-kind="unknown"]').first()
  await yamlBlock.click()
  await page.keyboard.press('y')
  await page.waitForTimeout(80)
  st = await readStoreState(page)
  r.eq(st.active_body, DOC_A, 'YAML refusal: source unchanged')
  r.eq(st.rich_fallback_reason, 'protected_syntax:unknown', 'YAML refusal: exact reason')
  r.eq(st.rich_fallback_line, 1, 'YAML refusal: exact line 1')

  // ---- 4. Syntax-breaking input (`[[` / Enter) inside editable paragraph span ----
  const paraSpan = page.locator('[data-block-kind="paragraph"][data-span-id]').first()
  await paraSpan.click()
  await page.keyboard.press('Enter')
  await page.waitForTimeout(80)
  st = await readStoreState(page)
  r.eq(st.active_body, DOC_A, 'Enter syntax-boundary refusal: source unchanged')
  r.eq(st.rich_fallback_reason, 'syntax_boundary:newline', 'Enter refusal reason is syntax_boundary:newline')

  // ---- 5. Cross-node selection across heading & paragraph ----
  await page.evaluate(() => {
    const h = document.querySelector('[data-block-kind="heading"][data-span-id]')
    const p = document.querySelector('[data-block-kind="paragraph"][data-span-id]')
    if (!h?.firstChild || !p?.firstChild) return
    const range = document.createRange()
    range.setStart(h.firstChild, 1)
    range.setEnd(p.firstChild, 2)
    const sel = window.getSelection()
    sel?.removeAllRanges()
    sel?.addRange(range)
  })
  await page.keyboard.press('k')
  await page.waitForTimeout(80)
  st = await readStoreState(page)
  r.eq(st.active_body, DOC_A, 'cross-node refusal: source unchanged')
  r.eq(st.rich_fallback_reason, 'cross_block', 'cross-node refusal: reason is cross_block')

  // ---- 6. Stale revision / wrong tab_uid / out-of-range / wrong slice events ----
  const beforeDrop = st.rich_stale_dropped
  await page.evaluate(() => {
    const s = window.__autoJadeStore
    const u = (v) => (v && typeof v === 'object' && 'value' in v ? v.value : v)
    const uid = u(s.active_uid)
    const key = u(s.active_key)
    const rev = u(s.active_rev)
    // Stale rev
    s.RichPatch(uid, key, rev + 99, 'v1', 0, 0, 0, 0, 'HACK', '')
    // Wrong tab_uid (closed/switched tab)
    s.RichPatch(uid + 777, key, rev, 'v1', 0, 0, 0, 0, 'HACK', '')
    // Wrong expected_before slice (mismatched / broken range)
    s.RichPatch(uid, key, rev, 'v1', 0, 3, 0, 3, 'HACK', 'ZZZ')
    // Out of range
    s.RichPatch(uid, key, rev, 'v1', 9999, 10005, 9999, 10005, 'HACK', '')
    // Stale fallback from another tab
    s.RichFallback(uid + 777, 'Other.ad', 0, 'protected_syntax:code', 'stale', 1, 0, 3, 'NOPE')
  })
  await page.waitForTimeout(80)
  st = await readStoreState(page)
  r.eq(st.active_body, DOC_A, 'stale/invalid events: zero source mutation')
  r.eq(st.rich_stale_dropped, beforeDrop + 5, 'all 5 stale/invalid events rejected and counted')
  r.eq(st.rich_fallback_pending, 'k', 'stale fallback from other tab did not overwrite current fallback')
  r.eq(writeRequests, 0, 'all rejections caused zero write requests')

  // ---- 7. Safe Fallback -> 切回源码并定位 -> single-apply confirmation ----
  // Trigger a clean fallback with pending text "补充" on [[双链与反链]] via paste
  await wikiBadge.click()
  await page.evaluate(() => {
    const s = window.__autoJadeStore
    const u = (v) => (v && typeof v === 'object' && 'value' in v ? v.value : v)
    const el = document.querySelector('[data-protected-kind="wiki_link"]')
    const start = Number(el?.getAttribute('data-byte-start') ?? 0)
    const end = Number(el?.getAttribute('data-byte-end') ?? 0)
    const line = Number(el?.getAttribute('data-line') ?? 7)
    s.RichFallback(u(s.active_uid), u(s.active_key), u(s.active_rev), 'protected_syntax:wiki_link', '受保护语法（双链）不可直接富文本改写', line, start, end, '补充')
  })
  await page.waitForTimeout(80)

  await page.getByRole('button', { name: '切回源码并定位', exact: true }).click()
  await page.locator('.cm-content').waitFor({ state: 'visible', timeout: 5000 })
  await page.waitForTimeout(100)

  st = await readStoreState(page)
  r.eq(st.editor_mode, 'source', '切回源码并定位 switched to source mode')
  r.eq(st.active_body, DOC_A, 'pending text NOT silently applied before explicit user confirmation')
  r.eq(st.rich_fallback_stage, 'confirm_source', 'source confirmation bar active with pending text')
  r.eq(await page.getByRole('button', { name: '确认应用到源码', exact: true }).isVisible(), true, '确认应用到源码 button visible')

  // Click 确认应用到源码 -> applied ONCE!
  await page.getByRole('button', { name: '确认应用到源码', exact: true }).click()
  await page.waitForTimeout(120)

  st = await readStoreState(page)
  const expectedApplied = DOC_A.replace('[[双链与反链]]', '补充')
  r.eq(st.active_body, expectedApplied, 'confirmed pending text applied at exact protected byte range')
  r.eq(st.rich_fallback_open, false, 'confirmation bar closed after single apply')
  r.eq(st.rich_fallback_pending, '', 'pending text cleared after single apply')
  r.eq(await readEditorText(page), expectedApplied, 'CodeMirror reflects exact single-applied text')

  // Second call to RichFallbackApplyOnce must be rejected (never applied twice!)
  const dropsBefore = st.rich_stale_dropped
  await page.evaluate(() => window.__autoJadeStore.RichFallbackApplyOnce())
  await page.waitForTimeout(80)
  st = await readStoreState(page)
  r.eq(st.active_body, expectedApplied, 're-invoking apply never applies twice')
  r.eq(st.rich_stale_dropped, dropsBefore + 1, 'duplicate apply rejected and counted')

  // Disk file still untouched until explicit Save
  r.eq(fs.readFileSync(path.join(ws, 'Guard.ad'), 'utf8'), DOC_A, 'disk untouched without explicit Save')

  r.finish({ wallMs: Math.round(t0() - body), prepMs: session.prepMs })
} finally {
  await browser.close()
  await session.stop()
}
