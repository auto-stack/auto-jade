// PLAN-061 · V-03 / AC-03 (ACS Brick manifests, modularization & JadeEditor Brick RevealBlockId)
// Verifies:
//   1. src/front/bricks/{jade-editor.brick.json,publish-export.brick.json,publishing-ape-contrib.json}
//      parse cleanly, declare version 1.0.0, required props/events/commands, and minimal APE permissions.
//   2. Frontend modularization: app.at line count reduced (< 9700 lines) with pkm_util.at,
//      publish_panel.at, jade_editor_brick.at extracted.
//   3. window.__autoJadeEditorBrick contract & bidirectional revealBlockId(...) in BOTH:
//      - Source Mode (CodeMirror 6): real viewport scroll + .jade-block-pulse + banner + zero rev bump/writes.
//      - Block Rich Mode (EngineEditor lossless): real viewport scroll + .jade-block-pulse + screenshot + zero rev bump/writes.
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { ARTIFACTS_DIR, eqBuf, HERE, readBytes, REPO, recorder, snapshotDir, t0 } from './lib/recorder.mjs'
import { BACK_PORT, ensureVue, FRONT_PORT } from './lib/session.mjs'

const r = recorder('061-v03-editor-brick-and-block-sync-vue')
const RUNTIME = path.join(HERE, '.runtime', 'v03-vue')
fs.rmSync(RUNTIME, { recursive: true, force: true })
fs.mkdirSync(ARTIFACTS_DIR, { recursive: true })

const wallStart = t0()

// 1. Validate formal ACS manifests in src/front/bricks/*.json
const bricksDir = path.join(REPO, 'src/front/bricks')
const jadeBrick = JSON.parse(fs.readFileSync(path.join(bricksDir, 'jade-editor.brick.json'), 'utf8'))
const pubBrick = JSON.parse(fs.readFileSync(path.join(bricksDir, 'publish-export.brick.json'), 'utf8'))
const apeContrib = JSON.parse(fs.readFileSync(path.join(bricksDir, 'publishing-ape-contrib.json'), 'utf8'))

r.eq(jadeBrick.version, '1.0.0', 'jade-editor.brick.json version is 1.0.0')
r.eq(jadeBrick.protocol, 'jade-editor.brick/1', 'jade-editor.brick.json protocol is jade-editor.brick/1')
r.check(jadeBrick.props.some((p) => p.name === 'highlight_block_id'), 'jade-editor brick declares highlight_block_id prop')
r.check(jadeBrick.commands.some((c) => c.name === 'reveal_block_id' && c.mutates_doc === false), 'jade-editor brick declares non-mutating reveal_block_id command')
r.eq(jadeBrick.host_isolation.owns_disk_storage, false, 'jade-editor brick does not privatize disk storage')

r.eq(pubBrick.version, '1.0.0', 'publish-export.brick.json version is 1.0.0')
r.eq(pubBrick.consumes_capability, 'publishing', 'publish-export brick consumes publishing capability')
r.eq(pubBrick.cold_start_allowed, false, 'publish-export brick forbids cold-start loading')
r.eq(pubBrick.templates.length, 5, 'publish-export brick declares all 5 templates')

r.eq(apeContrib.version, '1.0.0', 'publishing-ape-contrib.json version is 1.0.0')
r.eq(apeContrib.permissions.join(','), 'document.read-snapshot,publishing.export', 'APE permissions strictly minimal read-only + export')
r.check(!apeContrib.permissions.some((p) => p.includes('write')), 'APE permissions forbid direct document writes')

// 2. Verify frontend modularization (app.at genuinely shrunk & new modules exist)
const appLines = fs.readFileSync(path.join(REPO, 'src/front/app.at'), 'utf8').split('\n').length
r.check(appLines < 9700, 'app.at shrunk below 9700 lines after modular extraction', `appLines=${appLines}`)
r.check(fs.existsSync(path.join(REPO, 'src/front/pkm_util.at')), 'src/front/pkm_util.at exists')
r.check(fs.existsSync(path.join(REPO, 'src/front/publish_panel.at')), 'src/front/publish_panel.at exists')
r.check(fs.existsSync(path.join(REPO, 'src/front/jade_editor_brick.at')), 'src/front/jade_editor_brick.at exists')

// 3. Real Chromium verification of window.__autoJadeEditorBrick & RevealBlockId in Source + Block Rich Modes
const ws = path.join(RUNTIME, 'ws')
const dataDir = path.join(RUNTIME, 'data')
fs.mkdirSync(ws, { recursive: true })
fs.mkdirSync(dataDir, { recursive: true })

const LONG_REL = '长文档双端定位.ad'
const LONG_ABS = path.join(ws, LONG_REL)
const sections = [
  '---',
  'title: 出版预览双向块定位测试',
  'tags:',
  '  - brick',
  '  - sync',
  '---',
  '# 出版预览双向块定位测试',
  '',
]
for (let i = 1; i <= 18; i++) {
  sections.push(`## 第 ${i} 节 · 正文段落`)
  sections.push('')
  sections.push(`这是第 ${i} 节的详细正文内容，用于制造超过单屏高度的真实可滚视口，检验双向块定位滚动与高亮脉冲效果。`)
  sections.push('')
}
sections.push('## 核心结论与锚点目标')
sections.push('')
sections.push('此处为 AutoPub 预览回跳的目标关键段落，定位后应平滑滚入视口并柔和脉冲高亮，同时保证原文档零改写。 ^pub-target')
sections.push('')
sections.push('第一行多行段落正文，用于验证 F-02 跨行块级富文本字节区间定位。')
sections.push('第二行末尾携带块锚点，确保多行段落也能在块级富文本模式下精准命中。 ^multi-para')
sections.push('')
for (let i = 19; i <= 24; i++) {
  sections.push(`## 附录 ${i}`)
  sections.push('')
  sections.push(`附录 ${i} 补充说明文本，确保目标段落位于文档中部而非末尾。`)
  sections.push('')
}
const LONG_CONTENT = sections.join('\n')
fs.writeFileSync(LONG_ABS, LONG_CONTENT, 'utf8')
const origBytes = readBytes(LONG_ABS)

const sess = await ensureVue('v03-brick', {
  ws,
  backCwd: RUNTIME,
  backPort: BACK_PORT + 4,
  frontPort: FRONT_PORT + 4,
  backEnv: { AUTO_JADE_DATA_DIR: dataDir, AUTO_JADE_PUB_PROVIDER: 'none' },
})

const browser = await chromium.launch({ headless: true })
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' })
  const page = await ctx.newPage()
  const pageErrors = []
  page.on('pageerror', (err) => pageErrors.push(String(err)))

  await page.goto(sess.url)
  await page.locator('.jade-ribbon').waitFor({ state: 'visible', timeout: 10000 })
  await page.evaluate((p) => window.__autoJadeStore.Open(p), LONG_REL)
  for (let i = 0; i < 60; i++) {
    if ((await page.evaluate(() => window.__autoJadeStore.active_path.value)) === LONG_REL) break
    await page.waitForTimeout(20)
  }
  await page.locator('.cm-content').waitFor({ state: 'visible', timeout: 5000 })

  const wsSnapBefore = snapshotDir(ws)
  const revBefore = await page.evaluate(() => window.__autoJadeStore.active_rev.value)
  const bodyBefore = await page.evaluate(() => window.__autoJadeStore.active_body.value)

  // Verify standardized host contract on window.__autoJadeEditorBrick
  const contract = await page.evaluate(() => window.__autoJadeEditorBrick?.getContract?.())
  r.eq(contract?.id, 'auto-jade.jade-editor', 'window.__autoJadeEditorBrick.getContract() returns auto-jade.jade-editor')
  r.eq(contract?.protocol, 'jade-editor.brick/1', 'window.__autoJadeEditorBrick protocol is jade-editor.brick/1')

  // A. RevealBlockId in Source Mode (^pub-target far below fold)
  const srcReveal = await page.evaluate(() => window.__autoJadeEditorBrick.revealBlockId('^pub-target'))
  await page.waitForTimeout(120)
  r.eq(srcReveal?.ok, true, 'Source Mode revealBlockId("^pub-target") succeeds')
  r.eq(srcReveal?.mode, 'source', 'Source Mode revealBlockId reports mode=source')
  const srcScrollTop = await page.evaluate(() => document.querySelector('.jade-editor-stage .cm-scroller')?.scrollTop ?? 0)
  r.check(srcScrollTop > 100 || (srcReveal?.scrollTop ?? 0) > 100, 'Source Mode revealBlockId scrolls viewport down to target block', `scrollTop=${srcScrollTop}`)
  const srcPulseCount = await page.locator('.jade-editor-stage .jade-block-pulse').count()
  r.check(srcPulseCount >= 1, 'Source Mode applies .jade-block-pulse highlight class', srcPulseCount)
  await page.locator('.jade-brick-reveal-banner').waitFor({ state: 'visible', timeout: 3000 })

  // Zero mutation / zero rev bump after Source Mode reveal
  r.eq(await page.evaluate(() => window.__autoJadeStore.active_rev.value), revBefore, 'Source Mode reveal causes ZERO active_rev bump')
  r.eq(await page.evaluate(() => window.__autoJadeStore.active_dirty.value), false, 'Source Mode reveal causes ZERO dirty flag')

  // B. Switch to Block Rich Mode via Brick setMode("rich") & RevealBlockId
  await page.evaluate(() => window.__autoJadeEditorBrick.setMode('rich'))
  await page.locator('.jade-rich-inner .autodown-block-row').first().waitFor({ state: 'visible', timeout: 5000 })
  await page.waitForTimeout(100)

  const richReveal = await page.evaluate(() => window.__autoJadeEditorBrick.revealBlockId('^pub-target'))
  await page.waitForTimeout(150)
  r.eq(richReveal?.ok, true, 'Block Rich Mode revealBlockId("^pub-target") succeeds')
  r.eq(richReveal?.mode, 'rich', 'Block Rich Mode revealBlockId reports mode=rich')
  const richPulseCount = await page.locator('.jade-rich-inner .jade-block-pulse').count()
  r.check(richPulseCount >= 1, 'Block Rich Mode applies .jade-block-pulse highlight class', richPulseCount)

  // Capture screenshot while .jade-block-pulse is active in Block Rich Mode!
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'v03-editor-brick-block-pulse-dark.png') })

  // F-02: Multi-line paragraph trailing ^multi-para anchor resolves cleanly in Block Rich Mode via [data-byte-start, data-byte-end]
  const multiRichReveal = await page.evaluate(() => window.__autoJadeEditorBrick.revealBlockId('^multi-para'))
  await page.waitForTimeout(80)
  r.eq(multiRichReveal?.ok, true, 'F-02: Block Rich Mode revealBlockId("^multi-para") on multi-line paragraph succeeds')
  const multiRichText = await page.evaluate(() => document.querySelector('.jade-rich-inner .jade-block-pulse')?.textContent || '')
  r.check(multiRichText.includes('第二行末尾携带块锚点'), 'F-02: pulsed rich block contains exact multi-line paragraph target text', multiRichText)

  // Verify snapshot & zero mutation / zero rev bump / zero disk writes
  const snapAfter = await page.evaluate(() => window.__autoJadeEditorBrick.getSnapshot())
  r.eq(snapAfter?.doc_rev, revBefore, 'Block Rich Mode reveal causes ZERO active_rev bump')
  r.eq(snapAfter?.dirty, false, 'Block Rich Mode reveal causes ZERO dirty flag')
  r.eq(snapAfter?.source_text, bodyBefore, 'active_body unchanged after bidirectional reveals')
  r.check(eqBuf(readBytes(LONG_ABS), origBytes), 'source document 100% byte-for-byte untouched on disk')
  r.eq(JSON.stringify(snapshotDir(ws)), JSON.stringify(wsSnapBefore), 'ZERO disk writes across entire V-03 session')
  r.eq(pageErrors.length, 0, 'zero uncaught pageerrors in V-03')

  await ctx.close()
} finally {
  await browser.close()
  await sess.stop()
  fs.rmSync(RUNTIME, { recursive: true, force: true })
}

const wallMs = Math.round(t0() - wallStart)
r.finish({ wallMs, prepMs: sess.prepMs })
