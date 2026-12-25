// PLAN-046 · V-02 / AC-02 (Vue, headless Chromium) — same-stem documents
// in different directories: navigation, the link index and backlinks share
// one target identity. An ambiguous `[[A]]` offers the candidates and never
// picks the first, creates a page or counts as a backlink; a unique alias
// and an explicit path open exactly one document; cancel leaves the disk
// untouched.
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { recorder, t0, HERE } from './lib/recorder.mjs'
import { ensureVue, waitLabel, uiTexts } from './lib/session.mjs'
import { listWorkspace } from './lib/backend.mjs'

const r = recorder('046-v02-vue')
const files = [
  { rel: 'A.ad', bytes: Buffer.from('# A ad\n') },
  { rel: 'A.md', bytes: Buffer.from('# A md\n') },
  { rel: 'sub/C.ad', bytes: Buffer.from('# C\n\n[[A]] 和 [[Shared]] 和 [[sub/D.ad#sec]] 和 [[Nope]]\n') },
  { rel: 'sub/D.ad', bytes: Buffer.from('# D\n') },
  { rel: 'other/E.md', bytes: Buffer.from('---\naliases:\n  - Shared\n---\n# E\n') },
]
const session = await ensureVue('v02', files)
const ws = session.ws
const backPort = Number(process.env.AUTO_JADE_046_PORT ?? 9468) + 10
const browser = await chromium.launch({ headless: true })
const diskBefore = listWorkspace(ws)
try {
  const page = await browser.newPage()
  await page.goto(session.url)
  const tree = page.locator('.jade-left-sidebar').first()
  await tree.getByText('A.ad', { exact: true }).waitFor({ state: 'visible', timeout: 15000 })
  const body = t0()
  // CodeMirror renders line boxes; compare the visible characters only.
  const flat = (t) => t.replace(/[\n\u200b]/g, '')
  const editorText = async () => (await page.locator('.cm-content').textContent()) ?? ''
  const tab = (name) => page.locator('button.h-8', { hasText: new RegExp(`^${name}$`) })
  const activeIs = async (rel, bytes) => {
    const ok = await waitLabel(page, rel)
    return ok && flat(await editorText()) === flat(bytes.toString())
  }
  const toPreview = async (name) => {
    await tab(name).click()
    await page.keyboard.press('Control+e')
    await page.locator('.streaming-document').first().waitFor({ state: 'visible', timeout: 4000 })
  }
  const label = (title) => page.locator(`.autodown-wikilink-label[data-wikilink-title="${title}"]`)

  // — index level: the ambiguous link resolves to no single target
  const res = await fetch(`http://127.0.0.1:${backPort}/api/link_index?path=&depth=8`)
  let index = JSON.parse(await res.text())
  if (typeof index === 'string') index = JSON.parse(index)
  const cLinks = index.find((p) => p.path === 'sub/C.ad').links
  const amb = cLinks.find((l) => l.target === 'A')
  r.eq(amb.exists, false, 'index: [[A]] is not resolved to a first match')
  r.eq(amb.ambiguous, true, 'index: [[A]] is marked ambiguous')
  r.eq(amb.candidates.join('|'), 'A.ad|A.md', 'index: [[A]] lists both candidates with full paths')
  r.eq(amb.target_path, '', 'index: the ambiguous link has no target path')
  r.eq(cLinks.find((l) => l.target === 'Shared').target_path, 'other/E.md', 'index: a unique alias on an md document resolves to it')
  r.eq(cLinks.find((l) => l.target === 'sub/D.ad').target_path, 'sub/D.ad', 'index: an explicit path resolves exactly')
  r.eq(cLinks.find((l) => l.target === 'Nope').exists, false, 'index: a missing target is visible as missing')

  await tree.getByText('sub', { exact: true }).click()
  await tree.getByText('C.ad', { exact: true }).click()
  r.check(await activeIs('sub/C.ad', files[2].bytes), 'open: sub/C.ad is active')

  // — backlinks never count the ambiguous link
  await tree.getByText('A.md', { exact: true }).click()
  r.check(await activeIs('A.md', files[1].bytes), 'open: A.md is active')
  await page.keyboard.press('Control+l')
  const right = page.locator('.jade-right-sidebar').first()
  await right.waitFor({ state: 'visible', timeout: 3000 })
  await right.getByText('（无反链）', { exact: true }).waitFor({ state: 'visible', timeout: 3000 })
  r.eq(await right.getByText('（无反链）', { exact: true }).count(), 1, 'backlinks: A.md has none — the ambiguous [[A]] is not counted')
  await tree.getByText('other', { exact: true }).click()
  await tree.getByText('E.md', { exact: true }).click()
  r.check(await activeIs('other/E.md', files[4].bytes), 'open: other/E.md is active')
  await right.getByText('C', { exact: true }).waitFor({ timeout: 3000 })
  r.eq(await right.getByText('C', { exact: true }).count(), 1, 'backlinks: the unique alias link makes C a backlink of E.md')
  await page.keyboard.press('Control+l')

  // — preview click: unique alias opens exactly one document
  await toPreview('C')
  r.eq(await page.locator('.autodown-wikilink-label').count(), 4, 'preview: the ad document renders its four wiki links')
  await label('Shared').click()
  r.check(await activeIs('other/E.md', files[4].bytes), 'click: [[Shared]] opens other/E.md')

  // — ambiguity: candidates are offered, cancel writes nothing
  await toPreview('C')
  await label('A').click()
  const chooser = page.locator('[role="dialog"]').last()
  await chooser.getByText('选择链接目标', { exact: true }).waitFor({ timeout: 3000 })
  r.check(true, 'ambiguity: the chooser opens for [[A]]')
  r.eq(await chooser.getByRole('button', { name: 'A.ad', exact: true }).count(), 1, 'ambiguity: A.ad is a candidate')
  r.eq(await chooser.getByRole('button', { name: 'A.md', exact: true }).count(), 1, 'ambiguity: A.md is a candidate')
  r.check((await uiTexts(page)).some((t) => t.includes('匹配多个文档')), 'ambiguity: the dialog says several documents match')
  await chooser.getByRole('button', { name: '取消', exact: true }).click()
  await chooser.getByText('选择链接目标', { exact: true }).waitFor({ state: 'hidden', timeout: 3000 })
  r.check(true, 'ambiguity: cancel closes the chooser')
  r.check((await uiTexts(page)).includes('sub/C.ad'), 'ambiguity: cancel navigates nowhere (the source C.ad stays active)')
  r.eq(listWorkspace(ws).join('|'), diskBefore.join('|'), 'ambiguity: cancel leaves the disk byte-for-byte unchanged')
  r.check(!fs.existsSync(path.join(ws, 'A.ad.ad')), 'ambiguity: no page was created')

  // — ambiguity: picking a candidate opens that document
  await tab('E').click()
  await toPreview('C')
  await label('A').click()
  await chooser.getByText('选择链接目标', { exact: true }).waitFor({ timeout: 3000 })
  await chooser.getByRole('button', { name: 'A.md', exact: true }).click()
  r.check(await activeIs('A.md', files[1].bytes), 'ambiguity: choosing A.md opens A.md')
  r.eq(listWorkspace(ws).join('|'), diskBefore.join('|'), 'ambiguity: choosing a candidate writes nothing')

  // — explicit path with anchor
  // only A.md is open now, so its tab shows the plain stem
  await tab('A').click()
  await tab('C').click()
  await toPreview('C')
  await label('sub/D.ad').click()
  r.check(await activeIs('sub/D.ad', files[3].bytes), 'click: [[sub/D.ad#sec]] opens exactly sub/D.ad')
  r.check((await uiTexts(page)).some((t) => /锚点.*sec/.test(t)), 'click: the anchor is passed through and reported')

  // — missing target stays a missing target (no accidental create)
  await tab('C').click()
  await toPreview('C')
  await label('Nope').click()
  await page.getByText('创建缺失页面？', { exact: true }).waitFor({ timeout: 3000 })
  r.check(true, 'missing: [[Nope]] asks before creating')
  r.eq(listWorkspace(ws).join('|'), diskBefore.join('|'), 'missing: asking creates nothing')
  await page.locator('[role="alertdialog"]').getByRole('button', { name: '取消', exact: true }).click()
  await page.waitForTimeout(200)
  r.eq(listWorkspace(ws).join('|'), diskBefore.join('|'), 'missing: cancel creates nothing')
  r.eq(fs.readdirSync(ws).filter((f) => /^Nope/.test(f)).length, 0, 'missing: no Nope page exists')

  const wallMs = Math.round(performance.now() - body)
  fs.mkdirSync(path.join(HERE, '.results', 'shots'), { recursive: true })
  await page.screenshot({ path: path.join(HERE, '.results', 'shots', '046-v02-vue.png') })
  r.finish({ wallMs, prepMs: session.prepMs })
} finally {
  await browser.close()
  await session.stop()
}
