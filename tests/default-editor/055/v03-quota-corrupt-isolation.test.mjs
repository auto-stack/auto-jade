// PLAN-055 · V-03 / AC-03 (generated Rust backend HTTP) — Small per-doc & global byte
// quota pruning (new record verified before oldest evicted), active/pinned entry protection,
// corrupt entry diagnostic visibility without crash or silent deletion, interrupted staged
// crash recovery, prune-fail honesty (never falsely marked protected), foreign file safety,
// and byte-for-byte proof that unsettled drafts and user source files are completely untouched.
//
//   node tests/default-editor/055/v03-quota-corrupt-isolation.test.mjs
import fs from 'node:fs'
import path from 'node:path'
import { HERE, parseEnv, recorder, t0 } from './lib/recorder.mjs'
import { startBackend } from './lib/backend.mjs'

const r = recorder('055-v03-quota-corrupt-isolation')
const RUNTIME = path.join(HERE, '.runtime', 'v03-quota')
fs.rmSync(RUNTIME, { recursive: true, force: true })
const ws = path.join(RUNTIME, 'ws')
const dataDir = path.join(RUNTIME, 'data')
fs.mkdirSync(path.join(ws, 'docs'), { recursive: true })
fs.mkdirSync(dataDir, { recursive: true })

const DOC1 = 'docs/alpha.ad'
const DOC2 = 'docs/beta.ad'
const absDoc1 = path.join(ws, DOC1)
const absDoc2 = path.join(ws, DOC2)

const A1 = '# Alpha v1\n' + 'a'.repeat(70) + '\n'
const A2 = '# Alpha v2\n' + 'b'.repeat(70) + '\n'
const A3 = '# Alpha v3\n' + 'c'.repeat(70) + '\n'
const A4 = '# Alpha v4\n' + 'd'.repeat(70) + '\n'
const A5 = '# Alpha v5\n' + 'e'.repeat(70) + '\n'
const B1 = '# Beta v1\n' + 'x'.repeat(70) + '\n'
const B2 = '# Beta v2\n' + 'y'.repeat(70) + '\n'
const B3 = '# Beta v3\n' + 'z'.repeat(70) + '\n'
const DRAFT_BODY = '# 未结算草稿正文\n包含不可丢失的未保存草稿字节 🎯\r\n'
const DRAFT_ORIG = '# 未结算草稿原文\n'

fs.writeFileSync(absDoc1, A1, 'utf8')
fs.writeFileSync(absDoc2, B1, 'utf8')

const PORT = Number(process.env.AUTO_JADE_055_PORT ?? 9557) + 2

// Helper: snapshot all files in a directory recursively as { relPath -> Buffer }
function snapshotDir(dir) {
  const out = {}
  if (!fs.existsSync(dir)) return out
  const walk = (cur, pref) => {
    for (const ent of fs.readdirSync(cur, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(cur, ent.name)
      const rel = pref ? `${pref}/${ent.name}` : ent.name
      if (ent.isDirectory()) walk(full, rel)
      else out[rel] = fs.readFileSync(full)
    }
  }
  walk(dir, '')
  return out
}

// Start with small per-doc cap = 2 and generous byte cap first.
let back = await startBackend({
  ws,
  port: PORT,
  env: {
    AUTO_JADE_DATA_DIR: dataDir,
    AUTO_JADE_HISTORY_MAX_PER_DOC: '2',
    AUTO_JADE_HISTORY_MAX_BYTES: '4096',
  },
})
const bodyStart = t0()

try {
  // 0. Create an unsettled draft checkpoint BEFORE any history activity, and snapshot every byte.
  const epoch = Number(await back.get('draft_begin'))
  const draftId = await back.get('draft_alloc')
  const ck = await back.postRaw('draft_checkpoint', {
    doc_id: draftId,
    epoch,
    erev: 1,
    path: DOC2,
    name: 'beta',
    body: DRAFT_BODY,
    orig: DRAFT_ORIG,
  })
  r.check(String(ck).startsWith('ok:'), 'setup: unsettled draft checkpoint created', ck)
  const draftsRoot = path.join(ws, '.auto-jade', 'drafts')
  const draftsBefore = snapshotDir(draftsRoot)
  r.check(Object.keys(draftsBefore).length >= 3, 'setup: draft files snapshotted', Object.keys(draftsBefore).length)

  // 1. Per-doc cap = 2: save A1 -> A2 -> A3 -> A4 (3 history writes -> oldest A1 evicted, A2 & A3 remain).
  let v1 = parseEnv(await back.postRaw('read_source_versioned', { path: DOC1 }))[1]
  v1 = parseEnv(await back.postRaw('write_source_versioned', { path: DOC1, expected_version: v1, body: A2, mode: 'replace' }))[1]
  v1 = parseEnv(await back.postRaw('write_source_versioned', { path: DOC1, expected_version: v1, body: A3, mode: 'replace' }))[1]
  const hlCap2 = await back.post('history_list', { path: DOC1 })
  r.eq(hlCap2.count, 2, 'per-doc cap boundary (2/2): retains both A1 and A2')

  // Plant a foreign file inside the history doc dir to prove pruning never deletes unowned files.
  const doc1HistDir = path.join(ws, '.auto-jade', 'history', 'v1', hlCap2.doc)
  const foreignFile = path.join(doc1HistDir, 'user-keep.txt')
  fs.writeFileSync(foreignFile, 'DO-NOT-DELETE-FOREIGN-FILE\n', 'utf8')

  v1 = parseEnv(await back.postRaw('write_source_versioned', { path: DOC1, expected_version: v1, body: A4, mode: 'replace' }))[1]
  const hlAfterEvict = await back.post('history_list', { path: DOC1 })
  r.eq(hlAfterEvict.count, 2, 'per-doc cap exceeded (3->2): pruned back to 2')
  r.eq(await back.postRaw('history_read', { entry_id: hlAfterEvict.entries[0].id }), A3, 'per-doc cap: newest entry A3 preserved & readable')
  r.eq(await back.postRaw('history_read', { entry_id: hlAfterEvict.entries[1].id }), A2, 'per-doc cap: second newest A2 preserved (oldest A1 evicted)')
  r.eq(fs.readFileSync(foreignFile, 'utf8'), 'DO-NOT-DELETE-FOREIGN-FILE\n', 'foreign file protection: unowned file untouched')

  // 2. Pin oldest remaining entry (A2) -> next save (A4 -> A5) MUST NOT evict pinned A2!
  const pinnedEntry = hlAfterEvict.entries[1] // A2
  r.eq(await back.postRaw('history_pin', { entry_id: pinnedEntry.id, pinned: true }), 'ok', 'pin: pinned A2')
  v1 = parseEnv(await back.postRaw('write_source_versioned', { path: DOC1, expected_version: v1, body: A5, mode: 'replace' }))[1]
  const hlPinned = await back.post('history_list', { path: DOC1 })
  const pinnedIds = hlPinned.entries.map((e) => e.id)
  r.eq(pinnedIds.includes(pinnedEntry.id), true, 'pinned protection: active/viewed entry A2 NOT evicted by quota')
  r.eq(await back.postRaw('history_read', { entry_id: pinnedEntry.id }), A2, 'pinned protection: A2 bytes intact verbatim')
  r.eq(await back.postRaw('history_read', { entry_id: hlPinned.entries[0].id }), A4, 'pinned protection: newly committed A4 preserved')
  r.eq(hlPinned.count, 2, 'pinned protection: unpinned A3 evicted instead of pinned A2')

  // Unpin A2 before global byte quota test.
  r.eq(await back.postRaw('history_pin', { entry_id: pinnedEntry.id, pinned: false }), 'ok', 'unpin: released A2 pin')

  // 3. Global byte quota (200 bytes: each ~82 bytes -> max 2 entries globally; oversized single entry rejected honestly).
  await back.stop()
  back = await startBackend({
    ws,
    port: PORT,
    env: {
      AUTO_JADE_DATA_DIR: dataDir,
      AUTO_JADE_HISTORY_MAX_PER_DOC: '10',
      AUTO_JADE_HISTORY_MAX_BYTES: '200',
    },
  })
  let v2 = parseEnv(await back.postRaw('read_source_versioned', { path: DOC2 }))[1]
  v2 = parseEnv(await back.postRaw('write_source_versioned', { path: DOC2, expected_version: v2, body: B2, mode: 'replace' }))[1]
  const stAfterGlobal = await back.get('history_status')
  r.check(stAfterGlobal.total_bytes <= 200, 'global byte cap: total_bytes pruned <= 200', stAfterGlobal.total_bytes)
  r.eq(stAfterGlobal.valid_entries, 2, 'global byte cap: 2 entries fit within 200 bytes')

  // Oversized single file (> max_bytes=200): must return history-warn, never fake protected!
  const HUGE_DOC = 'docs/huge.ad'
  fs.writeFileSync(path.join(ws, HUGE_DOC), '# Huge\n' + 'H'.repeat(260) + '\n', 'utf8')
  const vHuge = parseEnv(await back.postRaw('read_source_versioned', { path: HUGE_DOC }))[1]
  const wrHuge = parseEnv(await back.postRaw('write_source_versioned', { path: HUGE_DOC, expected_version: vHuge, body: '# Huge updated\n', mode: 'replace' }))
  r.eq(wrHuge[0], 'history-warn', 'oversized entry > max_bytes: warns history-warn instead of faking protection')
  r.check(wrHuge[2].includes('本次无历史保护'), 'oversized entry: explicitly warns 本次无历史保护', wrHuge[2])

  // 4. Corrupt entry diagnostic visibility (SHA-256 mismatch) — stays visible, does not crash list/prune, refuses to return bad bytes.
  const hlDoc2 = await back.post('history_list', { path: DOC2 })
  r.eq(hlDoc2.count, 1, 'doc2 has 1 valid entry before corruption injection')
  const targetEntry = hlDoc2.entries[0]
  const targetBodyPath = path.join(ws, '.auto-jade', 'history', 'v1', targetEntry.doc, `v${String(targetEntry.seq).padStart(5, '0')}.body`)
  fs.writeFileSync(targetBodyPath, 'CORRUPTED-TAMPERED-BYTES\n', 'utf8')

  const hlCorrupt = await back.post('history_list', { path: DOC2 })
  r.eq(hlCorrupt.count, 1, 'corrupt entry: remains visible in history_list (not silently hidden)')
  r.eq(hlCorrupt.corrupt_count, 1, 'corrupt entry: counted in corrupt_count')
  r.eq(hlCorrupt.entries[0].corrupt, true, 'corrupt entry: marked corrupt=true')
  r.check(hlCorrupt.entries[0].reason.includes('mismatch'), 'corrupt entry: diagnostic reason reported', hlCorrupt.entries[0].reason)
  r.eq(await back.postRaw('history_read', { entry_id: targetEntry.id }), '', 'corrupt entry: history_read refuses to return tampered bytes')
  const diffCorrupt = await back.post('history_diff', { entry_id: targetEntry.id, current_text: B2 })
  r.eq(diffCorrupt.ok, false, 'corrupt entry: history_diff reports ok=false without crashing')
  const prWithCorrupt = await back.post('history_prune', {})
  r.eq(prWithCorrupt.ok, true, 'corrupt entry: history_prune does not crash')
  r.eq((await back.post('history_list', { path: DOC2 })).corrupt_count, 1, 'corrupt entry: prune does not silently destroy diagnostic entry')

  // 5. Interrupted staging crash (stage-crash) + restart recovery.
  await back.stop()
  back = await startBackend({
    ws,
    port: PORT,
    env: {
      AUTO_JADE_DATA_DIR: dataDir,
      AUTO_JADE_HISTORY_MAX_PER_DOC: '10',
      AUTO_JADE_HISTORY_MAX_BYTES: '4096',
      AUTO_JADE_HISTORY_FAULT: 'stage-crash',
    },
  })
  const wrCrash = parseEnv(await back.postRaw('write_source_versioned', { path: DOC2, expected_version: v2, body: B3, mode: 'replace' }))
  r.eq(wrCrash[0], 'history-warn', 'stage-crash: save aborted before disk replace with history-warn')
  r.eq(fs.readFileSync(absDoc2, 'utf8'), B2, 'stage-crash: disk file B2 untouched')

  // Restart cleanly without fault -> staged entry must NOT appear as committed version; prune cleans it.
  await back.stop()
  back = await startBackend({
    ws,
    port: PORT,
    env: {
      AUTO_JADE_DATA_DIR: dataDir,
      AUTO_JADE_HISTORY_MAX_PER_DOC: '10',
      AUTO_JADE_HISTORY_MAX_BYTES: '4096',
    },
  })
  const hlAfterCrash = await back.post('history_list', { path: DOC2 })
  r.eq(hlAfterCrash.staged_count, 1, 'after stage-crash restart: abandoned staged entry detected')
  r.eq(hlAfterCrash.valid_count, 0, 'after stage-crash restart: staged entry NEVER shown as valid committed version')
  const prCleanStaged = await back.post('history_prune', {})
  r.eq(prCleanStaged.ok, true, 'stage-crash cleanup: prune succeeded')
  r.eq(prCleanStaged.cleaned_staged, 1, 'stage-crash cleanup: abandoned staged record removed')
  r.eq((await back.post('history_list', { path: DOC2 })).staged_count, 0, 'stage-crash cleanup: zero staged records remain')

  // 6. Prune failure honesty (prune-fail): reports ok=false & warning, save notes warning honestly.
  await back.stop()
  back = await startBackend({
    ws,
    port: PORT,
    env: {
      AUTO_JADE_DATA_DIR: dataDir,
      AUTO_JADE_HISTORY_MAX_PER_DOC: '10',
      AUTO_JADE_HISTORY_MAX_BYTES: '4096',
      AUTO_JADE_HISTORY_FAULT: 'prune-fail',
    },
  })
  const prFail = await back.post('history_prune', {})
  r.eq(prFail.ok, false, 'prune-fail: history_prune returns ok=false')
  r.check(String(prFail.warning).includes('失败'), 'prune-fail: honest failure warning returned', prFail.warning)
  const wrPrFail = parseEnv(await back.postRaw('write_source_versioned', { path: DOC2, expected_version: v2, body: B3, mode: 'replace' }))
  r.eq(wrPrFail[0], 'saved', 'prune-fail save: disk save succeeds')
  r.check(wrPrFail[2].includes('history-warn:'), 'prune-fail save: envelope honestly warns about prune failure', wrPrFail[2])

  // 7. BYTE-FOR-BYTE PROOF: unsettled drafts & user source files & foreign files completely untouched!
  const draftsAfter = snapshotDir(draftsRoot)
  r.eq(Object.keys(draftsAfter).join(','), Object.keys(draftsBefore).join(','), 'draft isolation: exact same draft file set before and after all history ops')
  let allDraftBytesMatch = true
  for (const [rel, buf] of Object.entries(draftsBefore)) {
    if (!draftsAfter[rel] || Buffer.compare(buf, draftsAfter[rel]) !== 0) {
      allDraftBytesMatch = false
    }
  }
  r.eq(allDraftBytesMatch, true, 'draft isolation: every byte of every draft file identical before & after')
  const pendingDrafts = await back.get('draft_pending')
  r.eq(Array.isArray(pendingDrafts) && pendingDrafts.length === 1, true, 'draft isolation: unsettled draft still pending')
  r.eq(await back.postRaw('draft_read', { doc_id: draftId, seq: pendingDrafts[0].seq }), DRAFT_BODY, 'draft isolation: draft_read returns exact bytes verbatim')
  r.eq(fs.readFileSync(absDoc1, 'utf8'), A5, 'source isolation: alpha.ad bytes intact')
  r.eq(fs.readFileSync(absDoc2, 'utf8'), B3, 'source isolation: beta.ad bytes intact')
  r.eq(fs.readFileSync(foreignFile, 'utf8'), 'DO-NOT-DELETE-FOREIGN-FILE\n', 'foreign isolation: unowned file still intact after all prunes')
} finally {
  await back.stop()
}

const wallMs = Math.round(t0() - bodyStart)
r.finish({ wallMs })
