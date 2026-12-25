// PLAN-053 · V-03/AC-03 (Vue, headless Chromium)
// Verifies Read-Only Reading Mode & Edit Position Restore:
// - Opens long multi-screen doc, makes unsaved dirty edit, scrolls to line ~55, sets backward selection (anchor > head)
// - Enters Read Mode: badge & return button visible, live dirty edits rendered
// - Selects text in Read Mode & copies via Ctrl+C -> clipboard/copied text matches exact selection
// - Attempts typing, Backspace, Delete, Ctrl+V (paste), Ctrl+X (cut), Ctrl+S (save shortcut) in Read Mode:
//   ZERO buffer mutations, ZERO revision bumps, ZERO disk writes, writes_refused & edits_refused incremented
// - Clicks `← 返回编辑 (恢复原光标)` -> restores Source Mode with EXACT original directional selection & viewport scroll
import path from 'node:path'
import { chromium } from '@playwright/test'
import { recorder, readBytes, eqBuf, t0 } from './lib/recorder.mjs'
import { ensureVue, readActiveBody } from './lib/session.mjs'

const r = recorder('053-v03-vue-reading-mode')
const B = (s) => Buffer.from(s, 'utf8')

const lines = ['# 长文阅读测试文档', '']
for (let i = 1; i <= 110; i++) {
  if (i === 10) lines.push('## 第二章 阅读复制段落')
  if (i === 12) lines.push('COPY_TARGET_SEGMENT 可选择复制但严格禁止改写的阅读正文段落。')
  if (i === 55) lines.push('## 第五章 编辑返回锚点')
  lines.push(`长文第 ${String(i).padStart(3, '0')} 行：阅读模式零写与编辑位置恢复验证。`)
}
const DOC_DISK = lines.join('\n') + '\n'

const session = await ensureVue('v03-reading-mode', [{ rel: 'LongRead.ad', bytes: B(DOC_DISK) }])
const browser = await chromium.launch({ headless: true })

try {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 760 },
    permissions: ['clipboard-read', 'clipboard-write'],
  })
  const page = await context.newPage()
  await page.goto(session.url)
  const tree = page.locator('.jade-left-sidebar').first()
  await tree.getByText('LongRead.ad', { exact: true }).waitFor({ state: 'visible', timeout: 15000 })

  const body = t0()

  // 1. Open LongRead.ad, make an unsaved dirty edit so Read Mode proves live dirty buffer subscription
  await tree.getByText('LongRead.ad', { exact: true }).click()
  await page.locator('.cm-content').waitFor({ state: 'visible', timeout: 8000 })
  await page.waitForTimeout(120)

  await page.evaluate(() => {
    const st = window.__autoJadeStore
    const key = st?.active_key?.value ?? st?.active_key
    window.__autoEditorBridge?.replaceRange(key, 0, 0, 'UNSAVED_DIRTY_BANNER_LINE\n')
  })
  await page.waitForTimeout(140)

  const dirtyBodyBefore = await readActiveBody(page)
  const docLines = dirtyBodyBefore.split('\n')
  const offsetOfLine = (ls, zeroIdx) => {
    let off = 0
    for (let i = 0; i < zeroIdx; i++) off += ls[i].length + 1
    return off
  }
  const anchorBefore = offsetOfLine(docLines, 68) + 8
  const headBefore = offsetOfLine(docLines, 56) + 3
  r.check(anchorBefore > headBefore, 'setup: backward directional selection (anchor > head)')

  await page.evaluate(([anc, hd]) => {
    const st = window.__autoJadeStore
    const key = st?.active_key?.value ?? st?.active_key
    window.__autoEditorBridge?.setSelection(key, anc, hd, true)
    const scroller = document.querySelector('.cm-scroller')
    if (scroller) scroller.scrollTop = 980
  }, [anchorBefore, headBefore])
  await page.waitForTimeout(140)

  const snapBefore = await page.evaluate(() => {
    const st = window.__autoJadeStore
    const key = st?.active_key?.value ?? st?.active_key
    const sel = JSON.parse(window.__autoEditorBridge?.getSelection(key) || '{}')
    return {
      sel,
      rev: st?.active_rev?.value ?? st?.active_rev,
      dirty: st?.active_dirty?.value ?? st?.active_dirty,
      writesRefused: st?.writes_refused?.value ?? st?.writes_refused ?? 0,
      editsRefused: st?.edits_refused?.value ?? st?.edits_refused ?? 0,
    }
  })
  r.eq(snapBefore.sel.anchor, anchorBefore, 'anchor set before entering Read Mode')
  r.eq(snapBefore.sel.head, headBefore, 'head set before entering Read Mode')
  r.check(snapBefore.sel.firstVisibleLine >= 20, 'viewport scrolled before entering Read Mode', JSON.stringify(snapBefore.sel))
  r.eq(snapBefore.dirty, true, 'document has unsaved dirty edit before Read Mode')

  // 2. Enter Read Mode
  await page.getByRole('button', { name: '阅读模式', exact: true }).click()
  await page.getByText('只读阅读模式（可选择复制，禁止改写）').waitFor({ state: 'visible', timeout: 5000 })
  await page.waitForTimeout(160)

  const readState = await page.evaluate(() => {
    const st = window.__autoJadeStore
    const readEl = document.querySelector('.jade-read-scroller')
    return {
      editorMode: st?.editor_mode?.value ?? st?.editor_mode,
      readMode: st?.read_mode?.value ?? st?.read_mode,
      text: readEl?.textContent ?? '',
    }
  })
  r.eq(readState.editorMode, 'read', 'editor_mode switched to read')
  r.eq(readState.readMode, true, 'read_mode flag is true')
  r.check(readState.text.includes('UNSAVED_DIRTY_BANNER_LINE'), 'Read Mode renders live unsaved dirty buffer')
  r.check(readState.text.includes('COPY_TARGET_SEGMENT'), 'Read Mode renders target paragraph')

  // 3. Select text inside Read Mode & press Ctrl+C -> verify clipboard contains exact selection
  const selectedStr = await page.evaluate(() => {
    const paras = Array.from(document.querySelectorAll('.jade-read-scroller p'))
    const p = paras.find((el) => (el.textContent ?? '').includes('COPY_TARGET_SEGMENT'))
    if (!p) return ''
    const range = document.createRange()
    range.selectNodeContents(p)
    const sel = window.getSelection()
    sel.removeAllRanges()
    sel.addRange(range)
    return sel.toString()
  })
  r.check(selectedStr.includes('COPY_TARGET_SEGMENT'), 'text selected in Read Mode', selectedStr)

  await page.keyboard.press('Control+c')
  await page.waitForTimeout(120)
  const copiedText = await page.evaluate(async () => {
    let clip = ''
    try {
      clip = await navigator.clipboard.readText()
    } catch {
      clip = ''
    }
    return { clip, mirrored: window.__autoJadeLastCopied ?? '' }
  })
  const effectiveCopied = copiedText.clip || copiedText.mirrored
  r.check(effectiveCopied.includes('COPY_TARGET_SEGMENT'), 'Ctrl+C copied selected text in Read Mode', JSON.stringify(copiedText))

  // 4. Attempt mutating inputs in Read Mode: typing, Backspace, Delete, Ctrl+V, Ctrl+X, Ctrl+S
  await page.locator('.jade-read-scroller').click({ position: { x: 40, y: 40 } })
  await page.keyboard.type('MUTATION_INJECT')
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Delete')
  await page.keyboard.press('Control+v')
  await page.keyboard.press('Control+x')
  await page.keyboard.press('Control+s')
  await page.waitForTimeout(180)

  const afterMutations = await page.evaluate(() => {
    const st = window.__autoJadeStore
    return {
      body: st?.active_body?.value ?? st?.active_body,
      rev: st?.active_rev?.value ?? st?.active_rev,
      dirty: st?.active_dirty?.value ?? st?.active_dirty,
      writesRefused: st?.writes_refused?.value ?? st?.writes_refused ?? 0,
      editsRefused: st?.edits_refused?.value ?? st?.edits_refused ?? 0,
      saveResult: st?.save_result?.value ?? st?.save_result,
      readMode: st?.read_mode?.value ?? st?.read_mode,
    }
  })
  r.eq(afterMutations.body, dirtyBodyBefore, 'Read Mode blocked ALL text mutations (buffer byte-identical)')
  r.eq(afterMutations.rev, snapBefore.rev, 'Read Mode zero revision bump')
  r.eq(afterMutations.dirty, true, 'Read Mode preserved dirty flag unchanged')
  r.check(eqBuf(readBytes(path.join(session.ws, 'LongRead.ad')), B(DOC_DISK)), 'Read Mode Ctrl+S performed ZERO disk writes')
  r.check(afterMutations.writesRefused > snapBefore.writesRefused, 'Ctrl+S in Read Mode incremented writes_refused')
  r.check(afterMutations.editsRefused > snapBefore.editsRefused, 'mutating keys in Read Mode incremented edits_refused')
  r.eq(afterMutations.saveResult, 'refused-readonly', 'Ctrl+S in Read Mode recorded save_result=refused-readonly')

  // 5. Return to Edit Mode (`← 返回编辑 (恢复原光标)`) -> restore exact pre-reading selection & viewport
  await page.getByRole('button', { name: '← 返回编辑 (恢复原光标)', exact: true }).click()
  await page.waitForTimeout(240)

  const afterReturn = await page.evaluate(() => {
    const st = window.__autoJadeStore
    const key = st?.active_key?.value ?? st?.active_key
    const sel = JSON.parse(window.__autoEditorBridge?.getSelection(key) || '{}')
    return {
      editorMode: st?.editor_mode?.value ?? st?.editor_mode,
      readMode: st?.read_mode?.value ?? st?.read_mode,
      body: st?.active_body?.value ?? st?.active_body,
      rev: st?.active_rev?.value ?? st?.active_rev,
      readRestoreCount: st?.read_restore_count?.value ?? st?.read_restore_count ?? 0,
      sel,
    }
  })
  r.eq(afterReturn.editorMode, 'source', 'returned to Source Mode')
  r.eq(afterReturn.readMode, false, 'read_mode cleared on return')
  r.eq(afterReturn.body, dirtyBodyBefore, 'returning to Edit Mode never mutates buffer')
  r.eq(afterReturn.rev, snapBefore.rev, 'returning to Edit Mode never bumps revision')
  r.eq(afterReturn.sel.anchor, anchorBefore, 'exact pre-reading anchor restored')
  r.eq(afterReturn.sel.head, headBefore, 'exact pre-reading head restored')
  r.check(afterReturn.sel.anchor > afterReturn.sel.head, 'backward selection direction preserved on return')
  r.check(
    Math.abs(afterReturn.sel.firstVisibleLine - snapBefore.sel.firstVisibleLine) <= 2,
    'exact pre-reading viewport scroll restored',
    `got ${afterReturn.sel.firstVisibleLine} want ~${snapBefore.sel.firstVisibleLine}`,
  )
  r.check(afterReturn.readRestoreCount >= 1, 'read_restore_count incremented')

  r.finish({ wallMs: Math.round(t0() - body), prepMs: session.prepMs })
} finally {
  await browser.close()
  await session.stop()
}
