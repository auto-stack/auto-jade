// PLAN-046 · V-03 / AC-03 (Vue, headless Chromium) — from a `.md` document
// in a subdirectory, a relative standard link in the read-only preview opens
// exactly the right file and passes the anchor through; literal `[[..]]`,
// code and escapes never reach the navigation or the create-page flow; a
// missing relative target is reported, not created; an external URL never
// enters the workspace. The generated app must wire the preview's format
// and link events for this to be the real consumption path.
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { recorder, t0, HERE, REPO } from './lib/recorder.mjs'
import { ensureVue, waitLabel, uiTexts } from './lib/session.mjs'
import { listWorkspace } from './lib/backend.mjs'

const r = recorder('046-v03-vue')
const NOTES = Buffer.from(
  [
    '# 笔记',
    '',
    '[相对](./b.md#sec) [上](../top.ad) [缺](missing.md) [外](https://example.com/x)',
    '',
    '字面 [[A]] 与代码 `[[A]]` 与转义 \\[\\[A\\]\\]',
    '',
    '[[Nope]]',
    '',
  ].join('\n'),
)
const files = [
  { rel: 'sub/notes.md', bytes: NOTES },
  { rel: 'sub/b.md', bytes: Buffer.from('# b\n') },
  { rel: 'top.ad', bytes: Buffer.from('# top\n') },
  { rel: 'A.ad', bytes: Buffer.from('# A ad\n') },
]
const session = await ensureVue('v03', files)
const ws = session.ws
const diskBefore = listWorkspace(ws)
const browser = await chromium.launch({ headless: true })
try {
  const page = await browser.newPage()
  const popups = []
  page.on('popup', (p) => {
    popups.push(p.url())
    p.close().catch(() => {})
  })
  await page.goto(session.url)
  const tree = page.locator('.jade-left-sidebar').first()
  await tree.getByText('top.ad', { exact: true }).waitFor({ state: 'visible', timeout: 15000 })
  const body = t0()
  const flat = (t) => t.replace(/[\n\u200b]/g, '')
  const editorText = async () => (await page.locator('.cm-content').textContent()) ?? ''
  const activeIs = async (rel, bytes) => (await waitLabel(page, rel)) && flat(await editorText()) === flat(bytes.toString())
  const notesTab = () => page.locator('button.h-8', { hasText: /^notes$/ })
  const toPreview = async () => {
    await notesTab().click()
    await page.keyboard.press('Control+e')
    await page.locator('.streaming-document').first().waitFor({ state: 'visible', timeout: 4000 })
  }
  const chooserOpen = async () => (await page.locator('[role="dialog"]').last().getByText('选择链接目标', { exact: true }).isVisible()) || false
  const confirmOpen = async () => (await page.getByText('创建缺失页面？', { exact: true }).isVisible()) || false

  // — the generated app really wires format and both link events
  const appVue = fs.readFileSync(path.join(REPO, 'gen', 'front', 'vue', 'src', 'App.vue'), 'utf8')
  const tag = appVue.match(/<StreamingRenderer[^>]*>/)?.[0] ?? ''
  r.check(tag.includes(':format="preview_fmt_of(store.active_path)"'), 'generated: the preview receives the document format')
  r.check(tag.includes(':doc-links="true"'), 'generated: link clicks are routed to the app')
  r.check(tag.includes('@open-doc-link="OpenDocLink"'), 'generated: standard links reach OpenDocLink')
  r.check(tag.includes('@open-wiki-link="OpenWikiLink"'), 'generated: wiki links reach OpenWikiLink')

  await tree.getByText('sub', { exact: true }).click()
  await tree.getByText('notes.md', { exact: true }).click()
  r.check(await activeIs('sub/notes.md', NOTES), 'open: sub/notes.md is active')
  await page.keyboard.press('Control+e')
  await page.locator('.streaming-document').first().waitFor({ state: 'visible', timeout: 4000 })

  // — Markdown: two grammars stay apart
  const docLinks = await page.evaluate(() =>
    [...document.querySelectorAll('.streaming-document a[data-doc-link]')].map((a) => [a.textContent, a.getAttribute('href'), a.getAttribute('target')]),
  )
  r.eq(
    docLinks.map((d) => d.join('=')).join('|'),
    '相对=./b.md#sec=|上=../top.ad=|缺=missing.md=',
    'preview: exactly the three relative standard links are document links (raw href, no external target)',
  )
  r.eq(await page.locator('.streaming-document .autodown-wikilink-label').count(), 0, 'preview: Markdown renders no wiki-link label')
  const literals = await page.evaluate(() => [...document.querySelectorAll('.streaming-document .autodown-wikilink-literal')].map((e) => e.textContent))
  r.eq(literals.join('|'), '[[A]]|[[Nope]]', 'preview: [[..]] stays literal source text')
  const shown = (await page.locator('.streaming-document').innerText()).replace(/\n/g, '')
  r.check(shown.split('[[A]]').length - 1 >= 3, 'preview: literal, code and escaped [[A]] all appear as text')
  const external = await page.evaluate(() => {
    const a = document.querySelector('.streaming-document a.link-node[href="https://example.com/x"]')
    return a ? [a.getAttribute('target'), a.hasAttribute('data-doc-link'), a.hasAttribute('onclick')] : null
  })
  r.eq(JSON.stringify(external), JSON.stringify(['_blank', false, false]), 'preview: the external URL keeps a plain external anchor')

  // — literals, code and escapes are not navigation and never reach create-page
  await page.locator('.streaming-document .autodown-wikilink-literal').first().click()
  await page.locator('.streaming-document code', { hasText: '[[A]]' }).click()
  await page.waitForTimeout(250)
  r.eq(await chooserOpen(), false, 'literal [[A]] / code: no disambiguation')
  r.eq(await confirmOpen(), false, 'literal [[A]] / code: no create-page prompt')
  r.check((await uiTexts(page)).includes('sub/notes.md'), 'literal [[A]] / code: the source document stays active')
  await page.locator('.streaming-document .autodown-wikilink-literal', { hasText: '[[Nope]]' }).click()
  await page.waitForTimeout(250)
  r.eq(await confirmOpen(), false, 'literal [[Nope]]: Markdown never sends a literal to create-page')
  r.check((await uiTexts(page)).includes('sub/notes.md'), 'literal [[Nope]]: no navigation')
  r.eq(listWorkspace(ws).join('|'), diskBefore.join('|'), 'literals: the disk is unchanged')

  // — relative link from a subdirectory: source-relative target, anchor passed through
  await page.locator('.streaming-document a[data-doc-link]', { hasText: '相对' }).click()
  r.check(await activeIs('sub/b.md', files[1].bytes), 'relative: ./b.md resolves against the source directory')
  r.check((await uiTexts(page)).some((t) => /锚点.*sec/.test(t)), 'relative: the #anchor is passed through unchanged')
  await toPreview()
  await page.locator('.streaming-document a[data-doc-link]', { hasText: '上' }).click()
  r.check(await activeIs('top.ad', files[2].bytes), 'relative: ../top.ad climbs out of the subdirectory')

  // — a missing relative target is visible and is not created
  await toPreview()
  await page.locator('.streaming-document a[data-doc-link]', { hasText: '缺' }).click()
  await page.waitForTimeout(400)
  r.check((await uiTexts(page)).some((t) => t === '链接目标不存在：sub/missing.md'), 'missing: the relative target is reported with its full path')
  r.eq(await confirmOpen(), false, 'missing: no create-page prompt for a relative target')
  r.check((await uiTexts(page)).includes('sub/notes.md'), 'missing: no navigation')
  r.eq(listWorkspace(ws).join('|'), diskBefore.join('|'), 'missing: nothing was created')

  // — external URL: leaves the workspace alone
  await toPreview()
  await page.locator('.streaming-document a.link-node[href="https://example.com/x"]').click()
  await page.waitForTimeout(400)
  r.check((await uiTexts(page)).includes('sub/notes.md'), 'external: the active document is unchanged')
  r.check(popups.every((u) => u.startsWith('https://example.com/')), 'external: only the browser handled the URL')
  r.eq(await confirmOpen(), false, 'external: no create-page prompt')
  r.eq(listWorkspace(ws).join('|'), diskBefore.join('|'), 'external: the disk is unchanged')

  const wallMs = Math.round(performance.now() - body)
  fs.mkdirSync(path.join(HERE, '.results', 'shots'), { recursive: true })
  await page.screenshot({ path: path.join(HERE, '.results', 'shots', '046-v03-vue.png') })
  r.finish({ wallMs, prepMs: session.prepMs, measures: { popups: popups.length } })
} finally {
  await browser.close()
  await session.stop()
}
