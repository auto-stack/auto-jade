// PLAN-053 · V-01/AC-01 (Vue, headless Chromium)
// Verifies revision-bound OUTLINE panel:
// - Skipped levels (H1 -> H3) preserved without inventing fake H2
// - Pseudo-headings inside fenced & indented code blocks excluded
// - Duplicate headings (`示例`) listed distinctly with line numbers (`示例 (第 N 行)`)
// - Clicking each duplicate outline item scrolls viewport to its distinct line & updates active item
// - Collapsing/expanding parent heading group hides/restores children
// - Live edit to heading updates outline synchronously from unsaved dirty buffer
// - Stale older parse result (older rev or wrong doc_key) dropped without rolling back outline
import { chromium } from '@playwright/test'
import { recorder, t0 } from './lib/recorder.mjs'
import { ensureVue } from './lib/session.mjs'

const r = recorder('053-v01-vue-outline')
const B = (s) => Buffer.from(s, 'utf8')

const padLines = (tag, n) => Array.from({ length: n }, (_, i) => `${tag} 正文填充行 ${i + 1}`).join('\n')

const DOC = [
  '# 1. 指南总览',
  padLines('总览', 8),
  '',
  '### 1.1 跳级小节',
  padLines('跳级', 10),
  '',
  '```markdown',
  '# 围栏里的伪标题',
  '## 围栏里的次级伪标题',
  '```',
  '',
  '    # 缩进代码里的伪标题',
  '',
  '## 2. 核心需求',
  padLines('核心', 14),
  '',
  '### 示例',
  'FIRST_DUP_TARGET 第一处示例内容',
  padLines('示例一', 22),
  '',
  '## 3. 架构方案',
  padLines('架构', 18),
  '',
  '### 示例',
  'SECOND_DUP_TARGET 第二处示例内容',
  padLines('示例二', 18),
  '',
  '## 4. 结尾总结',
  'FINAL_SECTION_CONTENT',
].join('\n') + '\n'

const session = await ensureVue('v01-outline', [{ rel: 'OutlineDoc.ad', bytes: B(DOC) }])
const browser = await chromium.launch({ headless: true })

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } })
  await page.goto(session.url)
  const tree = page.locator('.jade-left-sidebar').first()
  await tree.getByText('OutlineDoc.ad', { exact: true }).waitFor({ state: 'visible', timeout: 15000 })

  const body = t0()

  // 1. Open document and open OUTLINE panel
  await tree.getByText('OutlineDoc.ad', { exact: true }).click()
  await page.locator('.cm-content').waitFor({ state: 'visible', timeout: 8000 })
  await page.getByRole('button', { name: '大纲', exact: true }).click()
  await page.getByText('OUTLINE', { exact: true }).waitFor({ state: 'visible', timeout: 5000 })
  await page.waitForTimeout(120)

  const initialItems = await page.locator('.jade-outline-item').allInnerTexts()
  r.eq(initialItems.length, 7, 'outline lists exactly 7 real headings (pseudo-headings excluded)')
  r.eq(initialItems[0].trim(), '1. 指南总览', 'item 0 is H1 1. 指南总览')
  r.eq(initialItems[1].trim(), '1.1 跳级小节', 'item 1 preserves skipped H1->H3 without fake H2')
  r.check(!initialItems.some((t) => t.includes('伪标题')), 'pseudo-headings in code fences & indented code excluded')

  const dupLabels = initialItems.filter((t) => t.includes('示例'))
  r.eq(dupLabels.length, 2, 'both duplicate 示例 headings listed distinctly')
  r.check(dupLabels[0] !== dupLabels[1], 'duplicate headings have distinct line-numbered labels', JSON.stringify(dupLabels))
  r.check(/示例 \(第 \d+ 行\)/.test(dupLabels[0]) && /示例 \(第 \d+ 行\)/.test(dupLabels[1]), 'duplicate labels match design format 示例 (第 N 行)', JSON.stringify(dupLabels))

  // 2. Click FIRST duplicate `示例` -> scrolls to first duplicate line
  await page.locator('.jade-outline-item').filter({ hasText: dupLabels[0] }).click()
  await page.waitForTimeout(150)
  const afterFirstDup = await page.evaluate(() => {
    const st = window.__autoJadeStore
    const key = st?.active_key?.value ?? st?.active_key
    const sel = JSON.parse(window.__autoEditorBridge?.getSelection(key) || '{}')
    return {
      line: sel.line + 1,
      firstVisible: sel.firstVisibleLine + 1,
      activeId: st?.outline_active_id?.value ?? st?.outline_active_id,
      activeText: document.querySelector('.jade-outline-active')?.textContent?.trim() ?? '',
    }
  })
  const firstLineWant = Number(dupLabels[0].match(/第 (\d+) 行/)[1])
  r.eq(afterFirstDup.line, firstLineWant, 'clicking 1st duplicate moves caret to 1st 示例 line')
  r.check(
    Math.abs(afterFirstDup.firstVisible - firstLineWant) <= 25,
    '1st duplicate scrolled into visible viewport',
    JSON.stringify(afterFirstDup),
  )
  r.eq(afterFirstDup.activeText, dupLabels[0].trim(), '1st duplicate highlighted as active outline item')

  // 3. Click SECOND duplicate `示例` -> scrolls further down to distinct second line
  await page.locator('.jade-outline-item').filter({ hasText: dupLabels[1] }).click()
  await page.waitForTimeout(150)
  const afterSecondDup = await page.evaluate(() => {
    const st = window.__autoJadeStore
    const key = st?.active_key?.value ?? st?.active_key
    const sel = JSON.parse(window.__autoEditorBridge?.getSelection(key) || '{}')
    return {
      line: sel.line + 1,
      firstVisible: sel.firstVisibleLine + 1,
      activeText: document.querySelector('.jade-outline-active')?.textContent?.trim() ?? '',
    }
  })
  const secondLineWant = Number(dupLabels[1].match(/第 (\d+) 行/)[1])
  r.eq(afterSecondDup.line, secondLineWant, 'clicking 2nd duplicate moves caret to 2nd 示例 line')
  r.check(secondLineWant > firstLineWant + 20, '2nd duplicate is distinctly further down than 1st')
  r.check(afterSecondDup.firstVisible > afterFirstDup.firstVisible, 'viewport scrolled down to 2nd duplicate', JSON.stringify({ afterFirstDup, afterSecondDup }))
  r.eq(afterSecondDup.activeText, dupLabels[1].trim(), '2nd duplicate highlighted as active outline item')

  // 4. Collapse/expand parent heading group (`## 3. 架构方案`)
  const archRow = page.locator('.outline-tree-list > div').filter({ hasText: '3. 架构方案' }).first()
  await archRow.getByRole('button', { name: '▼' }).click()
  await page.waitForTimeout(80)
  const collapsedItems = await page.locator('.jade-outline-item').allInnerTexts()
  r.eq(collapsedItems.length, 6, 'collapsing 3. 架构方案 hides its child 示例 row')
  await archRow.getByRole('button', { name: '▷' }).click()
  await page.waitForTimeout(80)
  const expandedItems = await page.locator('.jade-outline-item').allInnerTexts()
  r.eq(expandedItems.length, 7, 'expanding 3. 架构方案 restores all 7 headings')

  // 5. Live heading edit in Source Mode -> outline updates immediately from dirty buffer
  await page.evaluate(() => {
    const st = window.__autoJadeStore
    const key = st?.active_key?.value ?? st?.active_key
    const raw = st?.active_body?.value ?? st?.active_body ?? ''
    const idx = raw.indexOf('## 4. 结尾总结')
    window.__autoEditorBridge?.replaceRange(key, idx, idx + '## 4. 结尾总结'.length, '## 4. 实时更新标题\n\n### 4.1 脏稿新增节')
  })
  await page.waitForTimeout(160)
  const editedItems = await page.locator('.jade-outline-item').allInnerTexts()
  r.eq(editedItems.length, 8, 'live edit updates outline count to 8 headings')
  r.check(editedItems.some((t) => t.includes('4. 实时更新标题')), 'outline reflects renamed heading live')
  r.check(editedItems.some((t) => t.includes('4.1 脏稿新增节')), 'outline reflects newly typed heading live')

  // 6. Stale older parse result injection -> MUST be rejected without rolling back outline
  const staleCheck = await page.evaluate(() => {
    const st = window.__autoJadeStore
    const app = window.__autoJadeApp
    const key = st?.active_key?.value ?? st?.active_key
    const curRev = app?.outline_rev?.value ?? app?.outline_rev ?? 0
    const droppedBefore = app?.outline_stale_dropped?.value ?? app?.outline_stale_dropped ?? 0
    const stalePayload = JSON.stringify({
      ok: true,
      error: '',
      revision: Math.max(0, curRev - 1),
      headings: [{ id: 'stale-h', index: 0, level: 1, text: 'STALE_ROLLBACK_HEADING', rawText: 'STALE', line: 1, byteStart: 0, byteEnd: 10, unitStart: 0, unitEnd: 10, explicitAnchor: '', parentIndex: -1, parentTitle: '', duplicateIndex: 0, duplicateTotal: 1 }],
      blockAnchors: [],
    })
    app?.OutlineApply?.(key, curRev - 1, stalePayload)
    app?.OutlineApply?.('OtherDoc.ad', curRev + 10, stalePayload)
    const droppedAfter = app?.outline_stale_dropped?.value ?? app?.outline_stale_dropped ?? 0
    const textsNow = Array.from(document.querySelectorAll('.jade-outline-item')).map((e) => e.textContent?.trim() ?? '')
    return { curRev, droppedBefore, droppedAfter, textsNow }
  })
  r.eq(staleCheck.droppedAfter - staleCheck.droppedBefore, 2, 'both older-rev and wrong-doc stale parse results dropped')
  r.check(!staleCheck.textsNow.some((t) => t.includes('STALE_ROLLBACK_HEADING')), 'stale parse result NEVER rolled back outline')
  r.check(staleCheck.textsNow.some((t) => t.includes('4.1 脏稿新增节')), 'latest dirty heading preserved after stale injection')

  r.finish({ wallMs: Math.round(t0() - body), prepMs: session.prepMs })
} finally {
  await browser.close()
  await session.stop()
}
