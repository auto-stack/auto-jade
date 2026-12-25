// PLAN-055 · V-02 / AC-02 (Vue track, headless Chromium + real compiled Rust backend
// on ports 5581 / 9557) — History panel listing, clicking version pins & opens
// read-only side-by-side diff against dirty buffer (strict focus isolation),
// restoring B to a brand-new copy tab leaves dirty tab & disk untouched,
// Save As on restored copy writes exact B bytes, and external disk modification
// before Write-Back triggers PLAN-044 conflict protection preserving external bytes.
//
//   node tests/default-editor/055/v02-diff-restore-vue.test.mjs
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { HERE, parseEnv, recorder, t0 } from './lib/recorder.mjs'
import { ensureVue } from './lib/session.mjs'

const r = recorder('055-v02-diff-restore-vue')
const RUNTIME = path.join(HERE, '.runtime', 'v02-vue')
fs.rmSync(RUNTIME, { recursive: true, force: true })
const ws = path.join(RUNTIME, 'ws')
const dataDir = path.join(RUNTIME, 'data')
fs.mkdirSync(path.join(ws, 'wiki'), { recursive: true })
fs.mkdirSync(dataDir, { recursive: true })

const REL_DOC = 'wiki/架构说明.ad'
const REL_RESTORED = 'wiki/恢复副本B.ad'
const absDoc = path.join(ws, REL_DOC)
const absRestored = path.join(ws, REL_RESTORED)

const CONTENT_A = '# 存储与快照架构说明\n\n## 1. 核心架构概述\n本文档阐述 AutoJade 本地底层架构。\n\n## 2. 快照机制与故障恢复\n- 定时每 30 秒自动保存一次，保留最近 50 个版本\n- 快照目录：~/.autojade/snapshots/\n'
const CONTENT_B = '# 存储与快照架构说明\n\n## 1. 核心架构概述\n本文档阐述 AutoJade 本地底层架构。\n\n## 2. 快照机制与故障恢复\n- 每次显式保存写入版本 B 快照，保留最近 20 个版本\n- 历史目录：.auto-jade/history/v1/\n- SHA-256 完整性校验\n'
const CONTENT_C = '# 存储与快照架构说明\n\n## 1. 核心架构概述\n本文档阐述 AutoJade 本地底层架构。\n\n## 2. 快照机制与故障恢复\n- 版本 C 已提交至磁盘\n- 历史目录：.auto-jade/history/v1/\n- SHA-256 完整性校验\n'
const CONTENT_DIRTY = '# 存储与快照架构说明\n\n## 1. 核心架构概述\n本文档阐述 AutoJade 本地底层架构。\n\n## 2. 快照机制与故障恢复\n- 当前未保存脏草稿修改行（禁止被恢复破坏）\n- 历史目录：.auto-jade/history/v1/\n- SHA-256 完整性校验\n'
const CONTENT_EXTERNAL = '# 存储与快照架构说明\n\n外部进程刚刚修改了此文件（绝对不能被历史写回静默覆盖）！\n'

fs.writeFileSync(absDoc, CONTENT_A, 'utf8')

const session = await ensureVue('v02', {
  ws,
  backCwd: RUNTIME,
  backEnv: {
    AUTO_JADE_DATA_DIR: dataDir,
  },
})

const apiPost = async (route, body) => {
  const res = await fetch(`http://127.0.0.1:${session.backPort}/api/${route}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  return JSON.parse(await res.text())
}

// Seed real A -> B -> C history through the running Rust backend before launching browser.
const rdA = parseEnv(await apiPost('read_source_versioned', { path: REL_DOC }))
const wrB = parseEnv(await apiPost('write_source_versioned', { path: REL_DOC, expected_version: rdA[1], body: CONTENT_B, mode: 'replace' }))
const wrC = parseEnv(await apiPost('write_source_versioned', { path: REL_DOC, expected_version: wrB[1], body: CONTENT_C, mode: 'replace' }))
if (wrC[0] !== 'saved') throw new Error(`seed A->B->C failed: ${wrC[0]}`)

const browser = await chromium.launch({ headless: true })
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const page = await context.newPage()
  await page.goto(session.url)
  await page.getByText('EXPLORER', { exact: true }).waitFor({ state: 'visible', timeout: 15000 })
  const bodyStart = t0()

  // 1. Open wiki/架构说明.ad and create a dirty unsaved buffer in the editor.
  await page.evaluate((p) => (window).__autoJadeStore.Open(p), REL_DOC)
  for (let i = 0; i < 60; i++) {
    const ap = await page.evaluate(() => (window).__autoJadeStore.active_path.value)
    if (ap === REL_DOC) break
    await page.waitForTimeout(40)
  }
  r.eq(await page.evaluate(() => (window).__autoJadeStore.active_path.value), REL_DOC, 'vue open: active document is wiki/架构说明.ad')

  await page.evaluate((txt) => (window).__autoJadeStore.SrcEdit(txt), CONTENT_DIRTY)
  await page.waitForTimeout(60)
  r.eq(await page.evaluate(() => (window).__autoJadeStore.active_dirty.value), true, 'vue dirty: active tab marked dirty before opening history')

  // 2. Open History panel via editor toolbar button "版本历史".
  await page.getByRole('button', { name: '版本历史' }).click()
  await page.getByText('HISTORY（本地版本历史）').waitFor({ state: 'visible', timeout: 5000 })
  await page.getByText('2 / 20 版本').waitFor({ state: 'visible', timeout: 5000 })
  r.check((await page.getByText('历史记录与未保存草稿独立存放，清理不影响草稿').count()) >= 1, 'vue history panel: draft isolation footer visible')

  // 3. Click v2 (CONTENT_B) -> pins entry and opens side-by-side read-only diff against dirty buffer.
  await page.locator('button', { hasText: /^v2 ·/ }).first().click()
  await page.getByText('恢复为新副本 (新标签)').waitFor({ state: 'visible', timeout: 5000 })
  r.eq(await page.evaluate(() => (window).__autoJadeStore.history_diff_open.value), true, 'vue diff: diff view opened')
  r.eq(await page.evaluate(() => (window).__autoJadeStore.src_show.value), false, 'vue diff focus isolation: main code_editor hidden while diff is open')
  r.check((await page.getByText('历史对比（只读）').count()) >= 1, 'vue diff: status bar shows 历史对比（只读）')
  r.check((await page.getByText('当前工作区草稿（未保存）').count()) >= 1, 'vue diff: right header labels current unsaved draft')
  r.check((await page.getByText('每次显式保存写入版本 B 快照').count()) >= 1, 'vue diff: left pane renders historical version B line')
  r.check((await page.getByText('当前未保存脏草稿修改行（禁止被恢复破坏）').count()) >= 1, 'vue diff: right pane renders current dirty line')
  r.check((await page.getByText('## 2. 快照机制与故障恢复').count()) >= 1, 'vue diff: heading section context visible')

  // Verify active pin file exists on disk while viewing.
  const histDocDir = path.join(ws, '.auto-jade', 'history', 'v1', 'h0001')
  r.eq(fs.existsSync(path.join(histDocDir, 'p00002.pin')), true, 'vue diff pin: active entry v2 pinned on disk while comparing')

  // Save screenshot evidence to plan-artifacts/plan-055/
  const evidenceDir = '/home/zpm/autostack/plan-artifacts/plan-055'
  fs.mkdirSync(evidenceDir, { recursive: true })
  await page.screenshot({ path: path.join(evidenceDir, 'v02-history-diff.png') })

  // 4. Restore B to a brand-new copy tab without touching original dirty tab or disk file.
  await page.getByRole('button', { name: '恢复为新副本 (新标签)' }).click()
  for (let i = 0; i < 60; i++) {
    const n = await page.evaluate(() => (window).__autoJadeStore.tabs.value.length)
    if (n === 2) break
    await page.waitForTimeout(40)
  }
  const tabSnap = await page.evaluate(() => (window).__autoJadeStore.tabs.value.map((t) => ({
    path: t.path,
    title: t.title,
    dirty: t.dirty,
    body: t.body,
  })))
  r.eq(tabSnap.length, 2, 'restore copy: opened as second tab')
  r.eq(tabSnap[0].path, REL_DOC, 'restore copy: original tab identity preserved')
  r.eq(tabSnap[0].dirty, true, 'restore copy: original tab stays dirty')
  r.eq(tabSnap[0].body, CONTENT_DIRTY, 'restore copy: original dirty buffer untouched byte-for-byte')
  r.eq(tabSnap[1].path, '', 'restore copy: copy tab has empty path (untitled copy)')
  r.check(tabSnap[1].title.includes('历史副本 #2'), 'restore copy: copy tab labeled 历史副本 #2', tabSnap[1].title)
  r.eq(tabSnap[1].body, CONTENT_B, 'restore copy: copy tab bytes equal historical version B verbatim')
  r.eq(fs.readFileSync(absDoc, 'utf8'), CONTENT_C, 'restore copy: disk file untouched')
  r.eq(fs.existsSync(path.join(histDocDir, 'p00002.pin')), false, 'restore copy: pin released after leaving diff')

  // 5. Save As on the restored copy tab & confirm written file matches B verbatim.
  await page.getByText('文件', { exact: true }).first().click()
  await page.getByText('另存为…').first().click()
  const dlg = page.getByRole('dialog')
  await dlg.getByPlaceholder('输入目标文件路径（.md / .ad）…').fill(REL_RESTORED)
  await dlg.getByRole('button', { name: '确定另存' }).click()
  for (let i = 0; i < 60 && !fs.existsSync(absRestored); i++) await page.waitForTimeout(40)
  r.eq(fs.existsSync(absRestored), true, 'restore copy save-as: new file created on disk')
  r.eq(fs.readFileSync(absRestored, 'utf8'), CONTENT_B, 'restore copy save-as: saved bytes equal B verbatim')
  r.eq(fs.readFileSync(absDoc, 'utf8'), CONTENT_C, 'restore copy save-as: original disk file still C')

  // 6. Switch back to original dirty tab, modify disk externally, then attempt Write-Back -> PLAN-044 conflict!
  await page.evaluate(() => (window).__autoJadeStore.TabActivate(0))
  await page.waitForTimeout(60)
  await page.getByRole('button', { name: '刷新' }).click()
  await page.waitForTimeout(80)
  await page.locator('button', { hasText: /^v2 ·/ }).first().click()
  await page.getByRole('button', { name: '写回原文件 (需版本校验)…' }).waitFor({ state: 'visible', timeout: 5000 })

  // External writer modifies disk file before user confirms write-back!
  fs.writeFileSync(absDoc, CONTENT_EXTERNAL, 'utf8')

  await page.getByRole('button', { name: '写回原文件 (需版本校验)…' }).click()
  await page.getByRole('button', { name: '确认写回原文件' }).waitFor({ state: 'visible', timeout: 5000 })
  await page.getByRole('button', { name: '确认写回原文件' }).click()

  await page.getByText('文件已在外部变化').waitFor({ state: 'visible', timeout: 5000 })
  r.eq(await page.evaluate(() => (window).__autoJadeStore.conflict_open.value), true, 'write-back conflict: PLAN-044 conflict dialog surfaced')
  r.eq(await page.evaluate(() => (window).__autoJadeStore.conflict_kind.value), 'conflict', 'write-back conflict: conflict kind is conflict')
  r.eq(fs.readFileSync(absDoc, 'utf8'), CONTENT_EXTERNAL, 'write-back conflict: external disk bytes 100% preserved')
  const origBodyAfter = await page.evaluate(() => (window).__autoJadeStore.tabs.value[0].body)
  r.eq(origBodyAfter, CONTENT_DIRTY, 'write-back conflict: original dirty tab buffer 100% preserved')

  // Dismiss conflict dialog & verify corrupt entry diagnostic badge renders cleanly in Vue UI.
  await page.getByRole('button', { name: '取消' }).first().click()
  await page.waitForTimeout(60)
  fs.writeFileSync(path.join(histDocDir, 'v00001.body'), 'TAMPERED-CORRUPT-V1\n', 'utf8')
  await page.getByRole('button', { name: '刷新' }).click()
  await page.getByText('损坏诊断').waitFor({ state: 'visible', timeout: 5000 })
  r.check((await page.getByText('损坏诊断').count()) >= 1, 'vue corrupt diagnostic: 损坏诊断 badge visible in History panel')
  await page.locator('button', { hasText: /^v1 ·/ }).first().click()
  await page.getByText('该历史版本已损坏，无法读取对比或恢复').waitFor({ state: 'visible', timeout: 5000 })
  r.check((await page.getByText('该历史版本已损坏，无法读取对比或恢复').count()) >= 1, 'vue corrupt diagnostic: error banner shown instead of corrupted bytes')

  // Verify saved restored copy can be reopened cleanly with exact B bytes.
  await page.evaluate((p) => (window).__autoJadeStore.Open(p), REL_RESTORED)
  for (let i = 0; i < 60; i++) {
    const ap = await page.evaluate(() => (window).__autoJadeStore.active_path.value)
    if (ap === REL_RESTORED) break
    await page.waitForTimeout(40)
  }
  r.eq(await page.evaluate(() => (window).__autoJadeStore.active_body.value), CONTENT_B, 'reopen restored copy: loaded bytes match B verbatim')

  const wallMs = Math.round(t0() - bodyStart)
  r.finish({ wallMs })
} finally {
  await browser.close()
  await session.stop()
}
