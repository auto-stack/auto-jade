// PLAN-051 · V-03 / AC-03 — draft checkpoint coalescing during rapid typing,
// forced drain on Save / Close / Quit, crash recovery of latest confirmed revision,
// incremental 200-page workspace index 100% parity vs independent fresh rebuild
// after edit, save, rename, and delete, corrupt-cache fallback, and stale-result
// non-backfill.
//
//   node tests/default-editor/051/v03-coalesce-and-inc-index.test.mjs

import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { register } from 'node:module'
import { HERE, REPO, recorder, t0 } from './lib/recorder.mjs'
import { startBackend } from './lib/backend.mjs'
import { generateCorpus } from './lib/corpus.mjs'
import { DEFAULT_BACK_PORT } from './lib/session.mjs'

const r = recorder('051-v03-coalesce-and-inc-index')
const RUNTIME = path.join(HERE, '.runtime', 'v03')
fs.rmSync(RUNTIME, { recursive: true, force: true })
fs.mkdirSync(RUNTIME, { recursive: true })

const corpus = generateCorpus(path.join(RUNTIME, 'corpus'))
const ws = path.join(RUNTIME, 'ws')
fs.cpSync(corpus.wsDir, ws, { recursive: true })

const PORT = DEFAULT_BACK_PORT + 2
let back = await startBackend({ ws, port: PORT, cwd: RUNTIME })

// Minimal Vue store runtime shim pointing /api/* at real compiled Rust backend
const consoleBuf = []
globalThis.console_log = (...args) => consoleBuf.push(args.map(String).join(' '))
globalThis.console_lines = () => consoleBuf.join('\n')
globalThis.console_clear = () => { consoleBuf.length = 0 }
globalThis.file_basename = (p) => String(p).replace(/\\/g, '/').split('/').filter(Boolean).pop() ?? ''
globalThis.dialog_open = () => ''
globalThis.dialog_save = () => ''
globalThis.Process = { exit: () => { globalThis.__exitCalled = (globalThis.__exitCalled ?? 0) + 1 } }
globalThis.__vmOnly = () => {}
globalThis.code_editor_cancel_anchor_reveal = () => {}
globalThis.code_editor_view_snapshot = () => ''

const origFetch = globalThis.fetch
globalThis.fetch = (input, init) => {
  const u = typeof input === 'string' && input.startsWith('/') ? `http://127.0.0.1:${PORT}${input}` : input
  return origFetch(u, init)
}

const GEN = path.join(REPO, 'gen', 'front', 'vue')
register(pathToFileURL(path.join(HERE, 'lib', 'alias-hook.mjs')).href)
const mod = await import(pathToFileURL(path.join(GEN, 'src', 'stores', 'useEditorStore.ts')).href)

const v = (ref) => ref.value
const settle = (ms = 15) => new Promise((res) => setTimeout(res, ms))
const until = async (pred, limit = 150) => {
  for (let i = 0; i < limit && !pred(); i++) await settle(10)
  return pred()
}

const bodyStart = t0()
try {
  // === Part A: Draft Checkpoint Coalescing, Forced Drain on Quit/Save, Crash Recovery ===
  const store = mod.createEditorStore()
  await store.Open(corpus.indexRel)
  const origBody = v(store.active_body)
  r.check(origBody.includes('性能基准总览'), 'coalesce: opened index.ad')

  // First edit triggers initial protection checkpoint
  const edit1 = origBody + '\n首笔编辑-1\n'
  await store.SrcEdit(edit1)
  r.eq(await until(() => v(store.tabs)[0]?.draft_seq >= 1), true, 'coalesce: first edit confirmed on disk')
  const firstDocId = v(store.tabs)[0].doc_id
  let prevConf = v(store.tabs)[0].draft_conf
  r.eq(prevConf, 1, 'coalesce: initial confirmed revision is 1')

  // Burst of 20 rapid edits -> MUST coalesce intermediate unsubmitted snapshots!
  let latestBody = edit1
  let confRegressed = false
  for (let k = 2; k <= 21; k++) {
    latestBody = origBody + `\n快速连打修订-${k}\n`
    store.SrcEdit(latestBody)
    const curConf = v(store.tabs)[0].draft_conf
    if (curConf < prevConf) confRegressed = true
    prevConf = curConf
  }

  const coalescedCount = v(store.draft_coalesced_count)
  const writesBeforeQuit = v(store.draft_checkpoint_writes)
  r.check(coalescedCount >= 15, 'coalesce: rapid typing coalesced >=15 intermediate snapshots', coalescedCount)
  r.check(writesBeforeQuit < 10, 'coalesce: rapid typing avoided writing all 21 snapshots individually', writesBeforeQuit)
  r.eq(confRegressed, false, 'coalesce: confirmed revision never regressed')

  // Immediately invoke QuitKeepClose BEFORE debounce timer fires -> MUST force-drain rev 21!
  globalThis.__exitCalled = 0
  store.CloseRequest()
  r.eq(v(store.quit_confirm_open), true, 'quit-keep: opens quit confirm dialog for dirty tab')
  await store.QuitKeepClose()
  r.check(v(store.draft_force_drains) >= 1, 'quit-keep: force-drained pending coalesced draft checkpoint', v(store.draft_force_drains))
  r.eq(v(store.tabs)[0].draft_state, 'saved', 'quit-keep: draft state is saved after forced drain')
  r.eq(v(store.tabs)[0].draft_conf, v(store.tabs)[0].draft_erev, 'quit-keep: confirmed revision matches latest erev (21)')
  r.eq(v(store.tabs)[0].draft_conf, 21, 'quit-keep: latest revision 21 confirmed')
  r.check(consoleBuf.some((l) => l.includes('quit: drafts kept & exit')), 'quit-keep: proceeded to exit after forced drain')

  // Simulate crash / process restart and verify latest revision (21) recovers verbatim
  await back.stop()
  back = await startBackend({ ws, port: PORT, cwd: RUNTIME })
  const pending = await back.get('draft_pending')
  r.check(Array.isArray(pending) && pending.length === 1, 'restart recovery: 1 pending draft discovered', JSON.stringify(pending))
  r.eq(pending[0]?.doc, firstDocId, 'restart recovery: matches document draft id')
  r.eq(pending[0]?.erev, 21, 'restart recovery: recovers latest coalesced revision 21')
  const recoveredBody = await back.post('draft_read', { doc_id: firstDocId, seq: pending[0].seq })
  r.eq(recoveredBody, latestBody, 'restart recovery: recovered bytes equal 21st edit verbatim')

  // Save forced drain + settlement test on a second tab
  const store2 = mod.createEditorStore()
  await store2.Open(corpus.deepCjkMdRel)
  const mdOrig = v(store2.active_body)
  await store2.SrcEdit(mdOrig + '\n首改\n')
  r.eq(await until(() => v(store2.tabs)[0]?.draft_seq >= 1), true, 'save-drain: initial checkpoint confirmed')
  const mdFinal = mdOrig + '\n连打最终版-Save\n'
  for (let k = 2; k <= 10; k++) {
    store2.SrcEdit(k === 10 ? mdFinal : mdOrig + `\n中间-${k}\n`)
  }
  const drainsBeforeSave = v(store2.draft_force_drains)
  await store2.SaveSeq(0)
  r.check(v(store2.draft_force_drains) > drainsBeforeSave, 'save: force-drained pending coalesced draft before commit')
  r.eq(v(store2.save_result), 'saved', 'save: versioned save succeeded')
  r.eq(fs.readFileSync(path.join(ws, corpus.deepCjkMdRel), 'utf8'), mdFinal, 'save: exact final bytes written on disk')
  r.eq(v(store2.active_dirty), false, 'save: tab clean after save')

  // F-02 regression: SaveSeq pre-drain draft_checkpoint transient failure + save conflict
  // must reset draft_state to "error" (never stuck in "sending") so subsequent edits recover!
  const store3 = mod.createEditorStore()
  await store3.Open(corpus.indexRel)
  const idxOrig3 = v(store3.active_body)
  await store3.SrcEdit(idxOrig3 + '\nF02首笔\n')
  r.eq(await until(() => v(store3.tabs)[0]?.draft_seq >= 1), true, 'f02: initial checkpoint confirmed')
  store3.SrcEdit(idxOrig3 + '\nF02二笔\n')
  store3.SrcEdit(idxOrig3 + '\nF02三笔\n')
  r.eq(v(store3.tabs)[0].draft_state, 'pending', 'f02: tab enters pending coalesced window')

  const realFetch = globalThis.fetch
  let injectFault = true
  globalThis.fetch = (input, init) => {
    const s = String(input)
    if (injectFault && s.includes('/api/draft_checkpoint')) {
      return Promise.resolve(new Response(JSON.stringify('err:transient'), { status: 200, headers: { 'content-type': 'application/json' } }))
    }
    if (injectFault && s.includes('/api/write_source_versioned')) {
      return Promise.resolve(new Response(JSON.stringify('conflict\nv-ext\nexternal change\n'), { status: 200, headers: { 'content-type': 'application/json' } }))
    }
    return realFetch(input, init)
  }
  try {
    await store3.SaveSeq(0)
  } finally {
    injectFault = false
    globalThis.fetch = realFetch
  }
  r.eq(v(store3.save_result), 'conflict', 'f02: save reported conflict as injected')
  r.eq(v(store3.tabs)[0].draft_state, 'error', 'f02: failed SaveSeq pre-drain resets draft_state to error (not stuck in sending)')

  // Subsequent rapid edits after fault clears MUST resume checkpointing and confirm latest revision!
  const f02Final = idxOrig3 + '\nF02故障恢复最终版\n'
  for (let k = 4; k <= 8; k++) {
    store3.SrcEdit(k === 8 ? f02Final : idxOrig3 + `\nF02后续-${k}\n`)
  }
  r.eq(
    await until(() => v(store3.tabs)[0]?.draft_state === 'saved' && v(store3.tabs)[0]?.draft_conf === 8, 80),
    true,
    'f02: subsequent edits after pre-drain failure resume checkpointing and confirm latest rev 8',
  )
  r.eq(v(store3.tabs)[0].draft_conf, 8, 'f02: confirmed revision advanced to 8 after recovery')

  // === Part B: Incremental Workspace Index Exact Parity, Ground-Truth Tags, Corrupt Fallback & Stale Non-Backfill ===
  // 1. Cold full build + F-01 ground-truth tags_index assertions on full 200-page corpus
  const coldLinks = await back.getRaw('link_index?path=&depth=8')
  const coldTagsRaw = await back.getRaw('tags_index?path=&depth=8')
  const coldTags = JSON.parse(coldTagsRaw)
  const stCold = await back.get('index_status')
  r.eq(stCold.cached_files, 200, 'inc-index: cold build caches all 200 workspace files')
  const coldEmptyTags = coldTags.filter((t) => !Array.isArray(t.paths) || t.paths.length === 0)
  r.eq(coldEmptyTags.length, 0, 'f01-truth: zero tags with empty paths[] on 200-page corpus')
  const coldPerfTag = coldTags.find((t) => t.tag === '性能基准')
  r.eq(coldPerfTag?.paths?.length, 200, 'f01-truth: 性能基准 tag covers all 200 corpus pages')
  const coldDailyTag = coldTags.find((t) => t.tag === 'daily100k')
  r.eq(JSON.stringify(coldDailyTag?.paths), JSON.stringify([corpus.daily100kRel]), 'f01-truth: daily100k tag contains 100 KiB doc path')

  // 2. Edit + save 1 file (adding new wikilink, tag, alias, and title)
  const editTarget = 'guide/中文模块/notes/specs/drafts/page-005.ad'
  const raw5 = String(await back.post('read_source_versioned', { path: editTarget }))
  const p5 = raw5.split('\n')
  const newBody5 =
    `---\ntitle: 增量修改标题五\ntags:\n- inc-tag-alpha\n- 增量标签\naliases:\n- 增量别名五\n---\n\n` +
    `# 增量修改标题五\n\n新增双链 [[首页]] 与 [[page-007]] 与行内标签 #inline_inc_051 结束。\n`
  const w5 = String(await back.post('write_source_versioned', {
    path: editTarget,
    expected_version: p5[1],
    body: newBody5,
    mode: 'replace',
  }))
  r.check(w5.startsWith('saved\n'), 'inc-index: edited page-005.ad saved')

  const incLinks1 = await back.getRaw('link_index?path=&depth=8')
  const stInc1 = await back.get('index_status')
  r.eq(stInc1.mode, 'incremental', 'inc-index: 1-file edit triggers incremental mode (not full rebuild)')
  r.eq(stInc1.last_hits, 199, 'inc-index: 199 unchanged files hit cache')
  r.eq(stInc1.last_misses, 1, 'inc-index: only 1 modified file re-parsed')

  // 3. Rename 1 depth-8 .ad file via lifecycle rename_page
  const renameTarget = 'd1/d2/d3/d4/d5/d6/d7/page-007.ad'
  const renamedNew = await back.post('rename_page', { old_path: renameTarget, new_name: 'page-007-已改名' })
  r.check(String(renamedNew).endsWith('page-007-已改名.ad'), 'inc-index: renamed depth-8 page-007.ad', renamedNew)
  await back.getRaw('link_index?path=&depth=8')
  const stAfterRename = await back.get('index_status')
  r.check(stAfterRename.last_hits >= 190, 'inc-index: after rename >=190 unchanged files still hit cache', stAfterRename.last_hits)

  // 4. Delete 1 .ad file via delete_page + O-1 dirty.txt hygiene check
  const delRes = await back.post('delete_page', { path: 'page-009.ad' })
  r.eq(delRes, 'page-009.ad', 'inc-index: deleted page-009.ad')
  const dirtyAfterDel = fs.readFileSync(path.join(ws, '.auto-jade', 'index-cache', 'v1', 'dirty.txt'), 'utf8')
  r.check(dirtyAfterDel.split('\n').includes('page-009.ad'), 'o01: delete records clean path in dirty.txt')
  r.eq(dirtyAfterDel.includes('\t'), false, 'o01: dirty.txt contains no raw tab-delimited trash pairs')

  const incLinksFinal = await back.getRaw('link_index?path=&depth=8')
  const incTagsFinal = await back.getRaw('tags_index?path=&depth=8')
  const incNamesFinal = await back.getRaw('page_names')
  const incSearchPost = JSON.stringify(await back.post('search_wiki', { query: '增量修改标题五', limit: 20 }))
  const stAfterDelete = await back.get('index_status')
  r.eq(stAfterDelete.cached_files, 199, 'inc-index: deleted file pruned (199 cached files)')

  // 5. Independent fresh rebuild comparison (delete cache directory -> 100% byte-for-byte identical!)
  fs.rmSync(path.join(ws, '.auto-jade', 'index-cache'), { recursive: true, force: true })
  const freshLinksFinal = await back.getRaw('link_index?path=&depth=8')
  const freshTagsFinal = await back.getRaw('tags_index?path=&depth=8')
  const freshNamesFinal = await back.getRaw('page_names')
  const freshSearchPost = JSON.stringify(await back.post('search_wiki', { query: '增量修改标题五', limit: 20 }))

  r.eq(incLinksFinal, freshLinksFinal, 'parity: incremental link_index 100% identical to fresh rebuild after edit+rename+delete')
  r.eq(incTagsFinal, freshTagsFinal, 'parity: incremental tags_index 100% identical to fresh rebuild after edit+rename+delete')
  r.eq(incNamesFinal, freshNamesFinal, 'parity: incremental page_names 100% identical to fresh rebuild after edit+rename+delete')
  r.eq(incSearchPost, freshSearchPost, 'parity: search_wiki 100% identical after edit+rename+delete')
  r.check(incLinksFinal.includes('page-007-已改名.ad'), 'parity: renamed target reflected in link_index')
  r.check(incTagsFinal.includes('inline_inc_051'), 'parity: inline tag from edited file reflected in tags_index')
  r.check(incNamesFinal.includes('增量别名五'), 'parity: updated alias reflected in page_names')
  // F-01 ground-truth tag membership assertions after edit + rename + delete
  const finalTags = JSON.parse(incTagsFinal)
  r.eq(finalTags.filter((t) => !Array.isArray(t.paths) || t.paths.length === 0).length, 0, 'f01-truth: zero empty-path tags after edit+rename+delete')
  r.eq(finalTags.find((t) => t.tag === '性能基准')?.paths?.length, 198, 'f01-truth: 性能基准 updated to 198 pages after 1 edit-replace + 1 delete')
  r.eq(JSON.stringify(finalTags.find((t) => t.tag === 'daily100k')?.paths), JSON.stringify([corpus.daily100kRel]), 'f01-truth: daily100k still maps to 100 KiB doc')
  r.eq(JSON.stringify(finalTags.find((t) => t.tag === 'inline_inc_051')?.paths), JSON.stringify([editTarget]), 'f01-truth: inline_inc_051 maps strictly to edited page')
  r.eq(JSON.stringify(finalTags.find((t) => t.tag === 'inc-tag-alpha')?.paths), JSON.stringify([editTarget]), 'f01-truth: inc-tag-alpha maps strictly to edited page')

  // 6. Corrupt cache fallback -> clean full rebuild + parity
  const entriesFile = path.join(ws, '.auto-jade', 'index-cache', 'v1', 'entries.idx')
  fs.writeFileSync(entriesFile, 'IDX1|999|200\nE|corrupt|truncated\n', 'utf8')
  const recoveredLinks = await back.getRaw('link_index?path=&depth=8')
  const stCorrupt = await back.get('index_status')
  r.eq(stCorrupt.corrupt_recovered, true, 'corrupt-cache: detected corrupt cache and recovered')
  r.eq(stCorrupt.mode, 'rebuild-after-corrupt', 'corrupt-cache: mode reports rebuild-after-corrupt')
  r.eq(stCorrupt.stale, false, 'corrupt-cache: clean non-stale status after recovery')
  r.eq(recoveredLinks, freshLinksFinal, 'corrupt-cache: recovered link_index 100% identical to fresh rebuild')

  // 7. Verify frontend stale-index guard exists in generated App.vue (seq + gen non-backfill)
  const appVue = fs.readFileSync(path.join(GEN, 'src', 'App.vue'), 'utf8')
  r.check(appVue.includes('links_seq.value == myseq && links_gen.value == mygen'), 'stale-guard: LinksRefreshOf guards seq+gen against stale backfill')
  r.check(appVue.includes('tags_seq.value == myseq && tags_gen.value == mygen'), 'stale-guard: TagsRefresh guards seq+gen against stale backfill')
  r.check(appVue.includes('stale_index_dropped.value = stale_index_dropped.value + 1'), 'stale-guard: counts dropped stale index responses')
} finally {
  await back.stop()
}

const wallMs = Math.round(t0() - bodyStart)
r.finish({ wallMs })
