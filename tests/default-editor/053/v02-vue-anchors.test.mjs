// PLAN-053 · V-02/AC-02 (Vue, headless Chromium)
// Verifies real anchor navigation, dirty-target priority, disambiguation, missing feedback, and stale cancel:
// - Wikilink [[Target#dirty-anchor]] jumps into ALREADY-OPEN DIRTY Target.ad WITHOUT overwriting from disk
// - Target heading scrolls visibly into viewport and nav_anchor_status === 'revealed'
// - Duplicate anchor [[Target#示例]] opens Anchor Disambiguation Popover with parent context, picking 2nd candidate reveals exact line
// - Missing anchor [[Target#不存在的锚点]] opens Target.ad (dirty intact), sets nav_anchor_status === 'missing' with honest message
// - Markdown relative link [Jump MD](./TargetMd.md#md-dirty) jumps into DIRTY TargetMd.md without disk overwrite
// - Same-document Markdown #anchor link [Self Jump](#内部目标) stays in Read Mode and scrolls target visibly into view
// - Tab switch cancels pending delayed anchor reveal (zero cross-tab interference)
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { recorder, readBytes, utf8, t0 } from './lib/recorder.mjs'
import { ensureVue, readActiveBody } from './lib/session.mjs'

const r = recorder('053-v02-vue-anchors')
const B = (s) => Buffer.from(s, 'utf8')
const pad = (tag, n) => Array.from({ length: n }, (_, i) => `${tag} 填充内容行 ${i + 1}`).join('\n')

const TARGET_AD_DISK = [
  '# Target 磁盘原稿',
  pad('T磁盘', 12),
  '',
  '## 2. 核心需求',
  pad('T核心', 10),
  '',
  '### 示例',
  'TARGET_DUP_ONE',
  pad('T中段', 26),
  '',
  '## 3. 架构方案',
  pad('T架构', 12),
  '',
  '### 示例',
  'TARGET_DUP_TWO',
  pad('T末尾', 16),
].join('\n') + '\n'

const TARGET_MD_DISK = [
  '# TargetMd 磁盘原稿',
  pad('M磁盘', 25),
  '',
  '## 磁盘原有节',
  'DISK_SECTION',
].join('\n') + '\n'

const SOURCE_AD = [
  '# Source 导航页',
  '',
  '- 跳到脏锚点：[[Target#dirty-anchor]]',
  '- 跳到同名锚点：[[Target#示例]]',
  '- 跳到缺失锚点：[[Target#不存在的锚点]]',
].join('\n') + '\n'

const SOURCE_MD = [
  '# SourceMd 文档',
  '',
  '- 跨文件相对链接：[Jump MD](./TargetMd.md#md-dirty)',
  '- 同文档锚点：[Self Jump](#内部目标)',
  '',
  pad('S中段', 40),
  '',
  '## 内部目标',
  'SELF_ANCHOR_VISIBLE_MARKER',
  pad('S末尾', 15),
].join('\n') + '\n'

const session = await ensureVue('v02-anchors', [
  { rel: 'Target.ad', bytes: B(TARGET_AD_DISK) },
  { rel: 'TargetMd.md', bytes: B(TARGET_MD_DISK) },
  { rel: 'Source.ad', bytes: B(SOURCE_AD) },
  { rel: 'SourceMd.md', bytes: B(SOURCE_MD) },
])
const browser = await chromium.launch({ headless: true })

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } })
  await page.goto(session.url)
  const tree = page.locator('.jade-left-sidebar').first()
  await tree.getByText('Target.ad', { exact: true }).waitFor({ state: 'visible', timeout: 15000 })

  const body = t0()

  // 1. Open Target.ad and make UNSAVED DIRTY edit adding `## 脏稿新增标题 {#dirty-anchor}` near bottom
  await tree.getByText('Target.ad', { exact: true }).click()
  await page.locator('.cm-content').waitFor({ state: 'visible', timeout: 8000 })
  await page.waitForTimeout(100)
  await page.evaluate(() => {
    const st = window.__autoJadeStore
    const key = st?.active_key?.value ?? st?.active_key
    const raw = st?.active_body?.value ?? st?.active_body ?? ''
    window.__autoEditorBridge?.replaceRange(
      key,
      raw.length,
      raw.length,
      '\n## 脏稿新增标题 {#dirty-anchor}\nDIRTY_ONLY_ANCHOR_BODY\n',
    )
  })
  await page.waitForTimeout(120)
  const targetDirtyBody = await readActiveBody(page)
  r.check(targetDirtyBody.includes('{#dirty-anchor}'), 'setup: Target.ad has unsaved dirty anchor in memory')

  // 2. Open TargetMd.md and make UNSAVED DIRTY edit adding `## MD脏节 {#md-dirty}`
  await tree.getByText('TargetMd.md', { exact: true }).click()
  await page.waitForTimeout(140)
  await page.evaluate(() => {
    const st = window.__autoJadeStore
    const key = st?.active_key?.value ?? st?.active_key
    const raw = st?.active_body?.value ?? st?.active_body ?? ''
    window.__autoEditorBridge?.replaceRange(
      key,
      raw.length,
      raw.length,
      '\n## MD脏节 {#md-dirty}\nMD_DIRTY_ONLY_MARKER\n',
    )
  })
  await page.waitForTimeout(120)
  const targetMdDirtyBody = await readActiveBody(page)
  r.check(targetMdDirtyBody.includes('{#md-dirty}'), 'setup: TargetMd.md has unsaved dirty anchor in memory')

  // 3. Open Source.ad -> enter Read Mode -> click [[Target#dirty-anchor]]
  await tree.getByText('Source.ad', { exact: true }).click()
  await page.waitForTimeout(120)
  await page.getByRole('button', { name: '阅读模式', exact: true }).click()
  await page.locator('.autodown-wikilink-label').first().waitFor({ state: 'visible', timeout: 5000 })
  await page.locator('.autodown-wikilink-label', { hasText: 'Target#dirty-anchor' }).click()
  await page.waitForTimeout(260)

  const afterDirtyJump = await page.evaluate(() => {
    const st = window.__autoJadeStore
    const key = st?.active_key?.value ?? st?.active_key
    const sel = JSON.parse(window.__autoEditorBridge?.getSelection(key) || '{}')
    return {
      path: st?.active_path?.value ?? st?.active_path,
      dirty: st?.active_dirty?.value ?? st?.active_dirty,
      body: st?.active_body?.value ?? st?.active_body,
      anchorStatus: st?.nav_anchor_status?.value ?? st?.nav_anchor_status,
      anchorLine: st?.nav_anchor_line?.value ?? st?.nav_anchor_line,
      navNote: st?.wiki_nav_note?.value ?? st?.wiki_nav_note,
      sel,
    }
  })
  r.eq(afterDirtyJump.path, 'Target.ad', '[[Target#dirty-anchor]] navigated to Target.ad')
  r.eq(afterDirtyJump.dirty, true, 'Target.ad remained dirty (NOT overwritten from disk)')
  r.eq(afterDirtyJump.body, targetDirtyBody, 'Target.ad live dirty buffer preserved byte-for-byte')
  r.eq(utf8(readBytes(path.join(session.ws, 'Target.ad'))), TARGET_AD_DISK, 'Target.ad disk bytes untouched')
  r.eq(afterDirtyJump.anchorStatus, 'revealed', 'dirty explicit anchor confirmed revealed')
  r.check(afterDirtyJump.sel.firstVisibleLine >= 30, 'dirty anchor scrolled visibly into viewport', JSON.stringify(afterDirtyJump.sel))
  r.check(afterDirtyJump.navNote.includes('脏稿新增标题'), 'nav note reports revealed anchor', afterDirtyJump.navNote)

  // 4. Ambiguous duplicate anchor: Source.ad Read Mode -> click [[Target#示例]] -> disambiguation popover -> pick 2nd
  await tree.getByText('Source.ad', { exact: true }).click()
  await page.waitForTimeout(120)
  await page.getByRole('button', { name: '阅读模式', exact: true }).click()
  await page.locator('.autodown-wikilink-label', { hasText: 'Target#示例' }).waitFor({ state: 'visible', timeout: 5000 })
  await page.locator('.autodown-wikilink-label', { hasText: 'Target#示例' }).click()
  await page.locator('.anchor-amb-popover').waitFor({ state: 'visible', timeout: 5000 })

  const ambHeader = await page.locator('.anchor-amb-popover').innerText()
  const ambCandidates = await page.locator('.anchor-amb-candidate').allInnerTexts()
  r.check(ambHeader.includes('发现 2 个同名锚点「示例」'), 'disambiguation popover title matches design', ambHeader)
  r.eq(ambCandidates.length, 2, 'disambiguation popover lists 2 candidates')
  r.check(ambCandidates[0].includes('2. 核心需求') && ambCandidates[1].includes('3. 架构方案'), 'candidates include parent heading context', JSON.stringify(ambCandidates))

  // Pick the SECOND candidate (`3. 架构方案`)
  const secondWantLine = Number(ambCandidates[1].match(/第 (\d+) 行/)[1])
  await page.locator('.anchor-amb-candidate').nth(1).click()
  await page.waitForTimeout(220)
  const afterAmbPick = await page.evaluate(() => {
    const st = window.__autoJadeStore
    const key = st?.active_key?.value ?? st?.active_key
    const sel = JSON.parse(window.__autoEditorBridge?.getSelection(key) || '{}')
    return {
      popVisible: Boolean(document.querySelector('.anchor-amb-popover')),
      anchorStatus: st?.nav_anchor_status?.value ?? st?.nav_anchor_status,
      anchorLine: st?.nav_anchor_line?.value ?? st?.nav_anchor_line,
      caretLine: sel.line + 1,
    }
  })
  r.eq(afterAmbPick.popVisible, false, 'disambiguation popover closed after selection')
  r.eq(afterAmbPick.anchorStatus, 'revealed', 'picked candidate confirmed revealed')
  r.eq(afterAmbPick.caretLine, secondWantLine, 'picked 2nd duplicate candidate scrolled to exact line')

  // 5. Missing anchor: Source.ad Read Mode -> click [[Target#不存在的锚点]]
  await tree.getByText('Source.ad', { exact: true }).click()
  await page.waitForTimeout(120)
  await page.getByRole('button', { name: '阅读模式', exact: true }).click()
  await page.locator('.autodown-wikilink-label', { hasText: 'Target#不存在的锚点' }).waitFor({ state: 'visible', timeout: 5000 })
  await page.locator('.autodown-wikilink-label', { hasText: 'Target#不存在的锚点' }).click()
  await page.waitForTimeout(200)

  const afterMissing = await page.evaluate(() => {
    const st = window.__autoJadeStore
    return {
      path: st?.active_path?.value ?? st?.active_path,
      dirty: st?.active_dirty?.value ?? st?.active_dirty,
      anchorStatus: st?.nav_anchor_status?.value ?? st?.nav_anchor_status,
      navNote: st?.wiki_nav_note?.value ?? st?.wiki_nav_note,
    }
  })
  r.eq(afterMissing.path, 'Target.ad', 'missing anchor still opens target page')
  r.eq(afterMissing.dirty, true, 'missing anchor preserves dirty target page')
  r.eq(afterMissing.anchorStatus, 'missing', 'missing anchor reports status=missing (never falsely revealed)')
  r.check(afterMissing.navNote.includes('不存在') && !afterMissing.navNote.includes('已定位'), 'honest missing anchor feedback', afterMissing.navNote)

  // 6. Markdown relative link `./TargetMd.md#md-dirty` + same-doc `#内部目标`
  await tree.getByText('SourceMd.md', { exact: true }).click()
  await page.waitForTimeout(120)
  await page.getByRole('button', { name: '阅读模式', exact: true }).click()
  await page.locator('a[data-doc-link]', { hasText: 'Self Jump' }).waitFor({ state: 'visible', timeout: 5000 })

  // 6a. Same-doc `#内部目标` stays in Read Mode and scrolls heading into view
  await page.locator('a[data-doc-link]', { hasText: 'Self Jump' }).click()
  await page.waitForTimeout(180)
  const afterSelfMd = await page.evaluate(() => {
    const st = window.__autoJadeStore
    const scroller = document.querySelector('.jade-read-scroller')
    return {
      readMode: st?.read_mode?.value ?? st?.read_mode,
      anchorStatus: st?.nav_anchor_status?.value ?? st?.nav_anchor_status,
      scrollTop: scroller?.scrollTop ?? 0,
      highlighted: document.querySelector('.jade-active-heading-target')?.textContent?.trim() ?? '',
    }
  })
  r.eq(afterSelfMd.readMode, true, 'in-doc #anchor stays in Read Mode')
  r.eq(afterSelfMd.anchorStatus, 'revealed', 'in-doc #anchor confirmed revealed')
  r.check(afterSelfMd.scrollTop > 100, 'in-doc #anchor scrolled Read Mode container', JSON.stringify(afterSelfMd))
  r.check(afterSelfMd.highlighted.includes('内部目标'), 'target heading highlighted in Read Mode', afterSelfMd.highlighted)

  // 6b. Cross-file Markdown relative link `./TargetMd.md#md-dirty` into dirty TargetMd.md
  await page.evaluate(() => {
    const scroller = document.querySelector('.jade-read-scroller')
    if (scroller) scroller.scrollTop = 0
  })
  await page.locator('a[data-doc-link]', { hasText: 'Jump MD' }).click()
  await page.waitForTimeout(260)
  const afterMdRel = await page.evaluate(() => {
    const st = window.__autoJadeStore
    return {
      path: st?.active_path?.value ?? st?.active_path,
      dirty: st?.active_dirty?.value ?? st?.active_dirty,
      body: st?.active_body?.value ?? st?.active_body,
      anchorStatus: st?.nav_anchor_status?.value ?? st?.nav_anchor_status,
    }
  })
  r.eq(afterMdRel.path, 'TargetMd.md', './TargetMd.md#md-dirty navigated to TargetMd.md')
  r.eq(afterMdRel.dirty, true, 'TargetMd.md dirty state preserved')
  r.eq(afterMdRel.body, targetMdDirtyBody, 'TargetMd.md dirty content NOT overwritten from disk')
  r.eq(afterMdRel.anchorStatus, 'revealed', './TargetMd.md#md-dirty anchor confirmed revealed')

  // 7. Tab-switch cancels pending stale anchor reveal (zero cross-tab interference)
  const staleCancel = await page.evaluate(async () => {
    const st = window.__autoJadeStore
    const uidBefore = st?.active_uid?.value ?? st?.active_uid
    const genBefore = st?.sel_gen?.value ?? st?.sel_gen
    // Schedule an anchor reveal for TargetMd.md (using a non-existent key so it enters retry timer)
    window.__autoEditorBridge?.scheduleAnchorReveal(
      9991,
      'TargetMd.md#pending',
      'source',
      1,
      '',
      'h-stale',
      0,
      10,
      uidBefore,
      genBefore,
      'STALE_TARGET',
    )
    // Immediately switch tab to Source.ad (TabActivate increments sel_gen & cancels pending reveal)
    const tabs = st?.tabs?.value ?? st?.tabs ?? []
    const srcIdx = tabs.findIndex((t) => t.path === 'Source.ad')
    st?.TabActivate?.(srcIdx)
    await new Promise((res) => setTimeout(res, 120))
    return {
      activePath: st?.active_path?.value ?? st?.active_path,
      anchorStatus: st?.nav_anchor_status?.value ?? st?.nav_anchor_status,
      anchorTarget: st?.nav_anchor_target?.value ?? st?.nav_anchor_target,
    }
  })
  r.eq(staleCancel.activePath, 'Source.ad', 'switched cleanly to Source.ad')
  r.check(staleCancel.anchorTarget !== 'STALE_TARGET', 'tab switch cancelled stale anchor reveal with zero cross-tab interference', JSON.stringify(staleCancel))

  r.finish({ wallMs: Math.round(t0() - body), prepMs: session.prepMs })
} finally {
  await browser.close()
  await session.stop()
}
