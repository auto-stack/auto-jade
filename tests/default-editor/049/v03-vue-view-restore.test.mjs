// PLAN-049 · V-03/AC-03 (Vue, headless Chromium)
// Verifies per-tab view state save & restore:
// - Long file A: backward multi-screen selection (anchor > head) + scrolled viewport
// - Switch to long file B, scroll to a different line
// - Switch back to file A: actual visible first line, backward selection (anchor > head),
//   and cursor restored accurately with ZERO content or dirty mutation
// - Stale callback (wrong key or old instanceGen) rejected with ZERO mutation
// - User manual wheel scroll cancels pending delayed restore (new scroll/input not interrupted)
// - Disk truncation + reload (F5) clamps saved view state safely without out-of-bounds or dirty flip
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { recorder, t0 } from './lib/recorder.mjs'
import { ensureVue, readActiveBody } from './lib/session.mjs'

const r = recorder('049-v03-vue-view-restore')
const B = (s) => Buffer.from(s, 'utf8')

const makeLong = (prefix, count) => {
  const arr = []
  for (let i = 1; i <= count; i++) {
    arr.push(`${prefix} 第${String(i).padStart(3, '0')}行：多屏视口恢复测试内容 🚀 line-${i}`)
  }
  return arr.join('\n') + '\n'
}
const DOC_A = makeLong('FileA', 120)
const DOC_B = makeLong('FileB', 120)
const DOC_A_SHORT = 'FileA 截短后仅剩一行\n第二行结束\n'

const session = await ensureVue('v03-view-restore', [
  { rel: 'FileA.ad', bytes: B(DOC_A) },
  { rel: 'FileB.ad', bytes: B(DOC_B) },
])
const browser = await chromium.launch({ headless: true })

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } })
  await page.goto(session.url)
  const tree = page.locator('.jade-left-sidebar').first()
  await tree.getByText('FileA.ad', { exact: true }).waitFor({ state: 'visible', timeout: 15000 })

  const body = t0()

  // ---- 1. Open FileA and set scrolled backward multi-screen selection (anchor > head) ----
  await tree.getByText('FileA.ad', { exact: true }).click()
  await page.locator('.cm-content').waitFor({ state: 'visible', timeout: 8000 })
  await page.waitForTimeout(150)

  // Compute exact offsets for line 75 (anchor) -> line 55 (head)
  const linesA = DOC_A.split('\n')
  const offsetOfLine = (ls, zeroIdx) => {
    let off = 0
    for (let i = 0; i < zeroIdx; i++) off += ls[i].length + 1
    return off
  }
  const anchorA = offsetOfLine(linesA, 75) + 10
  const headA = offsetOfLine(linesA, 55) + 4
  r.check(anchorA > headA, 'setup: FileA selection is backward (anchor > head)')

  await page.evaluate(([anc, hd]) => {
    const key = window.__autoJadeStore?.active_key?.value ?? window.__autoJadeStore?.active_key
    window.__autoEditorBridge?.setSelection(key, anc, hd, true)
    const scroller = document.querySelector('.cm-scroller')
    if (scroller) scroller.scrollTop = 900
  }, [anchorA, headA])
  await page.waitForTimeout(150)

  const beforeSwitchA = await page.evaluate(() => {
    const st = window.__autoJadeStore
    const key = st?.active_key?.value ?? st?.active_key
    const sel = JSON.parse(window.__autoEditorBridge?.getSelection(key) || '{}')
    return {
      key,
      sel,
      dirty: st?.active_dirty?.value ?? st?.active_dirty,
      bodyLen: (st?.active_body?.value ?? st?.active_body ?? '').length,
    }
  })
  r.eq(beforeSwitchA.sel.anchor, anchorA, 'FileA anchor set before switch')
  r.eq(beforeSwitchA.sel.head, headA, 'FileA head set before switch')
  r.check(beforeSwitchA.sel.anchor > beforeSwitchA.sel.head, 'FileA backward direction before switch')
  r.check(beforeSwitchA.sel.firstVisibleLine >= 20, 'FileA scrolled past first screen', JSON.stringify(beforeSwitchA.sel))
  r.eq(beforeSwitchA.dirty, false, 'FileA is clean before switch')

  // ---- 2. Open & scroll FileB to a different location ----
  await tree.getByText('FileB.ad', { exact: true }).click()
  await page.waitForTimeout(180)
  const linesB = DOC_B.split('\n')
  const posB = offsetOfLine(linesB, 90) + 5
  await page.evaluate((pos) => {
    const key = window.__autoJadeStore?.active_key?.value ?? window.__autoJadeStore?.active_key
    window.__autoEditorBridge?.setSelection(key, pos, pos, true)
    const scroller = document.querySelector('.cm-scroller')
    if (scroller) scroller.scrollTop = 1500
  }, posB)
  await page.waitForTimeout(120)

  // ---- 3. Switch back to FileA -> verify restored firstVisibleLine, backward selection & zero mutation ----
  await tree.getByText('FileA.ad', { exact: true }).click()
  await page.waitForTimeout(220)

  const afterReturnA = await page.evaluate(() => {
    const st = window.__autoJadeStore
    const key = st?.active_key?.value ?? st?.active_key
    const sel = JSON.parse(window.__autoEditorBridge?.getSelection(key) || '{}')
    return {
      key,
      sel,
      dirty: st?.active_dirty?.value ?? st?.active_dirty,
      restoreCount: st?.view_restore_count?.value ?? st?.view_restore_count ?? 0,
    }
  })
  r.eq(afterReturnA.sel.anchor, anchorA, 'FileA anchor restored after A->B->A')
  r.eq(afterReturnA.sel.head, headA, 'FileA head restored after A->B->A')
  r.check(afterReturnA.sel.anchor > afterReturnA.sel.head, 'FileA backward selection direction preserved after return')
  r.check(
    Math.abs(afterReturnA.sel.firstVisibleLine - beforeSwitchA.sel.firstVisibleLine) <= 2,
    'FileA actual firstVisibleLine restored accurately',
    `got ${afterReturnA.sel.firstVisibleLine} want ~${beforeSwitchA.sel.firstVisibleLine}`,
  )
  r.eq(afterReturnA.dirty, false, 'view state restore NEVER marks document dirty')
  r.eq(await readActiveBody(page), DOC_A, 'view state restore NEVER mutates file content')
  r.check(afterReturnA.restoreCount >= 1, 'view_restore_count incremented')

  // ---- 4. Stale callback injection (wrong tab key & old instanceGen) rejected with zero mutation ----
  const staleRes = await page.evaluate(([oldGen, activeKey]) => {
    const st = window.__autoJadeStore
    const staleBefore = st?.view_restore_stale?.value ?? st?.view_restore_stale ?? 0
    // Wrong key callback
    st?.RestoreTabViewState?.('FileB.ad', 99999)
    // Old destroyed instance generation callback
    const directRes = JSON.parse(
      window.__autoEditorBridge?.viewRestore(
        activeKey,
        JSON.stringify({ anchor: 0, head: 0, scrollTop: 0, firstVisibleLine: 0 }),
        oldGen,
      ) || '{}',
    )
    const staleAfter = st?.view_restore_stale?.value ?? st?.view_restore_stale ?? 0
    const selNow = JSON.parse(window.__autoEditorBridge?.getSelection(activeKey) || '{}')
    return { staleBefore, staleAfter, directRes, selNow }
  }, [beforeSwitchA.sel.instanceGen, afterReturnA.key])

  r.check(staleRes.staleAfter > staleRes.staleBefore, 'stale wrong-key restore rejected by store')
  r.eq(staleRes.directRes.status, 'stale', 'stale old-instanceGen restore rejected by editorBridge')
  r.eq(staleRes.selNow.anchor, anchorA, 'stale callback did NOT overwrite FileA anchor')
  r.eq(staleRes.selNow.head, headA, 'stale callback did NOT overwrite FileA head')

  // ---- 5. User manual scroll cancels pending delayed restore (user input/scroll never interrupted) ----
  const cancelRes = await page.evaluate(async () => {
    const key = window.__autoJadeStore?.active_key?.value ?? window.__autoJadeStore?.active_key
    const cur = JSON.parse(window.__autoEditorBridge?.getSelection(key) || '{}')
    const p = window.__autoEditorBridge?.scheduleRestore(
      key,
      JSON.stringify({ anchor: 0, head: 0, scrollTop: 0, firstVisibleLine: 0 }),
      90,
      cur.instanceGen,
    )
    // User scrolls manually before the 90ms delayed restore fires
    const scroller = document.querySelector('.cm-scroller')
    if (scroller) {
      scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true }))
      scroller.scrollTop = 420
    }
    const status = JSON.parse(await p)
    return { status, finalScrollTop: scroller?.scrollTop ?? -1 }
  })
  r.eq(cancelRes.status.status, 'cancelled_by_user_scroll', 'user scroll cancelled pending delayed restore')
  r.check(Math.abs(cancelRes.finalScrollTop - 420) <= 5, 'user manual scroll position preserved', JSON.stringify(cancelRes))

  // ---- 6. Shorten FileA on disk & trigger reload (F5) -> clamps safely with zero error/dirty ----
  fs.writeFileSync(path.join(session.ws, 'FileA.ad'), B(DOC_A_SHORT))
  await page.keyboard.press('F5')
  await page.waitForTimeout(260)

  const afterTruncate = await page.evaluate(() => {
    const st = window.__autoJadeStore
    const key = st?.active_key?.value ?? st?.active_key
    const sel = JSON.parse(window.__autoEditorBridge?.getSelection(key) || '{}')
    return {
      key,
      sel,
      dirty: st?.active_dirty?.value ?? st?.active_dirty,
      body: st?.active_body?.value ?? st?.active_body,
    }
  })
  r.eq(afterTruncate.body, DOC_A_SHORT, 'reload loaded shortened FileA from disk')
  r.eq(afterTruncate.dirty, false, 'shortened reload stays clean (dirty=false)')
  r.check(
    afterTruncate.sel.anchor >= 0 && afterTruncate.sel.anchor <= DOC_A_SHORT.length,
    'clamped anchor within shortened file bounds',
    JSON.stringify(afterTruncate.sel),
  )
  r.check(
    afterTruncate.sel.head >= 0 && afterTruncate.sel.head <= DOC_A_SHORT.length,
    'clamped head within shortened file bounds',
    JSON.stringify(afterTruncate.sel),
  )
  r.eq(afterTruncate.sel.firstVisibleLine, 0, 'clamped viewport firstVisibleLine is 0 for 2-line file')

  r.finish({ wallMs: Math.round(t0() - body), prepMs: session.prepMs })
} finally {
  await browser.close()
  await session.stop()
}
