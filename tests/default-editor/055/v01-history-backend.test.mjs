// PLAN-055 · V-01 / AC-01 (generated Rust backend HTTP) — A->B->C saves, duplicate C no-op,
// conflict/save-fail zero fake record, write-fail honesty (cancel vs explicit proceed),
// disable toggle without affecting save or draft recovery, rename preserves history identity,
// Save As starts a fresh identity, and cross-restart exact byte verification of A & B.
//
//   node tests/default-editor/055/v01-history-backend.test.mjs
import fs from 'node:fs'
import path from 'node:path'
import { HERE, parseEnv, recorder, t0 } from './lib/recorder.mjs'
import { startBackend } from './lib/backend.mjs'

const r = recorder('055-v01-history-backend')
const RUNTIME = path.join(HERE, '.runtime', 'v01-backend')
fs.rmSync(RUNTIME, { recursive: true, force: true })
const ws = path.join(RUNTIME, 'ws')
const dataDir = path.join(RUNTIME, 'data')
fs.mkdirSync(path.join(ws, 'notes'), { recursive: true })
fs.mkdirSync(dataDir, { recursive: true })

const REL_ORIG = 'notes/架构说明.ad'
const REL_RENAMED = 'notes/架构说明-新版.ad'
const REL_SAVEAS = 'notes/另存新档.ad'
const absOrig = path.join(ws, REL_ORIG)

const CONTENT_A = '---\ntitle: 架构说明\n---\n# 存储与快照架构说明\n\n第一版内容 A（含 emoji 🎯 与 CRLF 段落）。\r\n第二行原始文本。\n'
const CONTENT_B = '---\ntitle: 架构说明\n---\n# 存储与快照架构说明\n\n第二版内容 B（首次修改后的版本）。\r\n新增一行说明。\n'
const CONTENT_C = '---\ntitle: 架构说明\n---\n# 存储与快照架构说明\n\n第三版内容 C（最新提交版本）。\r\n最终更新行。\n'
const CONTENT_D = '---\ntitle: 架构说明\n---\n# 存储与快照架构说明\n\n第四版内容 D（无历史保护显式继续）。\n'
const CONTENT_E = '---\ntitle: 架构说明\n---\n# 存储与快照架构说明\n\n第五版内容 E（历史关闭时保存）。\n'
const CONTENT_SA2 = '# 另存新档\n\n这是另存新档独立修改后的内容。\n'

fs.writeFileSync(absOrig, CONTENT_A, 'utf8')

const PORT = Number(process.env.AUTO_JADE_055_PORT ?? 9557) + 1
const baseEnv = { AUTO_JADE_DATA_DIR: dataDir }

let back = await startBackend({ ws, port: PORT, env: baseEnv })
const bodyStart = t0()

try {
  // 1. Initial status & empty history list.
  const st0 = await back.get('history_status')
  r.eq(st0.enabled, true, 'initial: history enabled by default')
  r.eq(st0.max_per_doc, 20, 'initial: default max_per_doc is 20')
  r.eq(st0.max_bytes, 536870912, 'initial: default max_bytes is 512 MiB')
  const hl0 = await back.post('history_list', { path: REL_ORIG })
  r.eq(hl0.count, 0, 'initial: zero history entries before first edit')

  // 2. Save A -> B -> C: first edit records A, second edit records B.
  const rdA = parseEnv(await back.postRaw('read_source_versioned', { path: REL_ORIG }))
  r.eq(rdA[0], 'ok', 'read A: status ok')
  const verA = rdA[1]

  const wrB = parseEnv(await back.postRaw('write_source_versioned', { path: REL_ORIG, expected_version: verA, body: CONTENT_B, mode: 'replace' }))
  r.eq(wrB[0], 'saved', 'save A->B: status saved')
  const verB = wrB[1]

  const hl1 = await back.post('history_list', { path: REL_ORIG })
  r.eq(hl1.count, 1, 'after A->B: 1 committed history entry')
  const entryA = hl1.entries[0]
  r.eq(entryA.corrupt, false, 'entry A: not corrupt')
  r.eq(await back.postRaw('history_read', { entry_id: entryA.id }), CONTENT_A, 'entry A: exact original bytes preserved')
  const origDocId = hl1.doc
  r.check(origDocId.startsWith('h'), 'orig doc id allocated', origDocId)

  const wrC = parseEnv(await back.postRaw('write_source_versioned', { path: REL_ORIG, expected_version: verB, body: CONTENT_C, mode: 'replace' }))
  r.eq(wrC[0], 'saved', 'save B->C: status saved')
  const verC = wrC[1]

  const hl2 = await back.post('history_list', { path: REL_ORIG })
  r.eq(hl2.count, 2, 'after B->C: 2 committed history entries (newest first)')
  const entryB = hl2.entries[0]
  r.eq(await back.postRaw('history_read', { entry_id: entryB.id }), CONTENT_B, 'entry B: exact bytes preserved')
  r.eq(await back.postRaw('history_read', { entry_id: hl2.entries[1].id }), CONTENT_A, 'entry A: still second in newest-first order')

  // 3. Repeat save C -> C (no-change): creates zero duplicate history entry.
  const wrNoop = parseEnv(await back.postRaw('write_source_versioned', { path: REL_ORIG, expected_version: verC, body: CONTENT_C, mode: 'replace' }))
  r.eq(wrNoop[0], 'no-change', 'repeat C->C: no-change')
  const hlNoop = await back.post('history_list', { path: REL_ORIG })
  r.eq(hlNoop.count, 2, 'repeat C->C: zero duplicate record')

  // 4. Stale version conflict & simulated disk write failure: zero fake history record.
  const wrConf = parseEnv(await back.postRaw('write_source_versioned', { path: REL_ORIG, expected_version: verA, body: 'should-not-write', mode: 'replace' }))
  r.eq(wrConf[0], 'conflict', 'stale version: conflict')
  r.eq((await back.post('history_list', { path: REL_ORIG })).count, 2, 'conflict: zero fake history record')

  await back.stop()
  back = await startBackend({ ws, port: PORT, env: { ...baseEnv, AUTO_JADE_SAVE_FAULT: 'before-swap' } })
  const wrFail = parseEnv(await back.postRaw('write_source_versioned', { path: REL_ORIG, expected_version: verC, body: 'fail-swap-body', mode: 'replace' }))
  r.eq(wrFail[0], 'failed', 'injected save fail: status failed')
  const hlAfterFail = await back.post('history_list', { path: REL_ORIG })
  r.eq(hlAfterFail.count, 2, 'save fail: staged entry aborted, zero fake committed record')
  r.eq(hlAfterFail.staged_count, 0, 'save fail: staged files cleaned up')
  r.eq(fs.readFileSync(absOrig, 'utf8'), CONTENT_C, 'save fail: disk bytes unchanged')

  // 5. History write failure honesty: warns "本次无历史保护", cancel leaves disk unchanged, explicit proceed saves with honest warning.
  await back.stop()
  back = await startBackend({ ws, port: PORT, env: { ...baseEnv, AUTO_JADE_HISTORY_FAULT: 'write-fail' } })
  const wrHfail = parseEnv(await back.postRaw('write_source_versioned', { path: REL_ORIG, expected_version: verC, body: CONTENT_D, mode: 'replace' }))
  r.eq(wrHfail[0], 'history-warn', 'history write-fail: returns history-warn so caller can cancel')
  r.check(wrHfail[2].includes('本次无历史保护'), 'history write-fail: note explicitly warns 本次无历史保护', wrHfail[2])
  r.eq(fs.readFileSync(absOrig, 'utf8'), CONTENT_C, 'history write-fail cancel: disk file untouched')
  r.eq((await back.post('history_list', { path: REL_ORIG })).count, 2, 'history write-fail: zero fake history entry')

  const wrProceed = parseEnv(await back.postRaw('write_source_versioned', { path: REL_ORIG, expected_version: verC, body: CONTENT_D, mode: 'replace-no-history' }))
  r.eq(wrProceed[0], 'saved', 'history write-fail explicit proceed: saves to disk')
  r.check(wrProceed[2].includes('本次无历史保护'), 'history write-fail explicit proceed: receipt honestly notes 本次无历史保护', wrProceed[2])
  const verD = wrProceed[1]
  r.eq(fs.readFileSync(absOrig, 'utf8'), CONTENT_D, 'history write-fail explicit proceed: disk updated to D')
  r.eq((await back.post('history_list', { path: REL_ORIG })).count, 2, 'history write-fail explicit proceed: never fabricates history entry')

  // 6. History disabled toggle: saves & draft recovery work normally, zero new history recorded.
  await back.stop()
  back = await startBackend({ ws, port: PORT, env: { ...baseEnv, AUTO_JADE_HISTORY_ENABLED: '0' } })
  r.eq((await back.get('history_status')).enabled, false, 'disabled toggle: status enabled=false')
  const wrDis = parseEnv(await back.postRaw('write_source_versioned', { path: REL_ORIG, expected_version: verD, body: CONTENT_E, mode: 'replace' }))
  r.eq(wrDis[0], 'saved', 'disabled toggle: save still succeeds cleanly')
  const verE = wrDis[1]
  r.eq((await back.post('history_list', { path: REL_ORIG })).count, 2, 'disabled toggle: zero new history recorded')
  const did = await back.get('draft_alloc')
  const ck = await back.postRaw('draft_checkpoint', { doc_id: did, epoch: 1, erev: 1, path: REL_ORIG, name: '架构说明', body: '草稿检查点', orig: CONTENT_E })
  r.check(String(ck).startsWith('ok:'), 'disabled toggle: draft checkpoint unaffected', ck)
  r.eq(await back.postRaw('draft_settle', { doc_id: did, seq: 1, event: 'discarded', link_id: '', erev: 1 }), 'ok', 'disabled toggle: draft settle unaffected')

  // 7. Rename preserves history identity; Save As starts a brand-new identity.
  await back.stop()
  back = await startBackend({ ws, port: PORT, env: baseEnv })
  const renRes = await back.postRaw('rename_page', { old_path: REL_ORIG, new_name: '架构说明-新版' })
  r.eq(renRes, REL_RENAMED, 'rename_page: succeeded')
  const hlRen = await back.post('history_list', { path: REL_RENAMED })
  r.eq(hlRen.doc, origDocId, 'rename: preserves exact history doc identity')
  r.eq(hlRen.origin_path, REL_ORIG, 'rename: retains origin_path')
  r.eq(hlRen.current_path, REL_RENAMED, 'rename: updates current_path')
  r.eq(hlRen.count, 2, 'rename: retains all previous history entries')
  r.eq((await back.post('history_list', { path: REL_ORIG })).count, 0, 'rename: old path no longer maps to history')

  // Save As creates new file (mode=create) and editing it starts a fresh history identity.
  const wrSa1 = parseEnv(await back.postRaw('write_source_versioned', { path: REL_SAVEAS, expected_version: '', body: CONTENT_E, mode: 'create' }))
  r.eq(wrSa1[0], 'saved', 'save-as create: status saved')
  const verSa1 = wrSa1[1]
  r.eq((await back.post('history_list', { path: REL_SAVEAS })).count, 0, 'save-as create: does not inherit old document history')
  const wrSa2 = parseEnv(await back.postRaw('write_source_versioned', { path: REL_SAVEAS, expected_version: verSa1, body: CONTENT_SA2, mode: 'replace' }))
  r.eq(wrSa2[0], 'saved', 'save-as edit: status saved')
  const hlSa = await back.post('history_list', { path: REL_SAVEAS })
  r.eq(hlSa.count, 1, 'save-as edit: records only new document version')
  r.check(hlSa.doc !== origDocId && hlSa.doc.startsWith('h'), 'save-as: fresh history doc identity != original', `${hlSa.doc} vs ${origDocId}`)
  r.eq(hlSa.origin_path, REL_SAVEAS, 'save-as: origin_path is new path')
  r.eq(await back.postRaw('history_read', { entry_id: hlSa.entries[0].id }), CONTENT_E, 'save-as: entry bytes match initial saved-as content')

  // 8. Full restart persistence & exact byte verification of A & B.
  await back.stop()
  back = await startBackend({ ws, port: PORT, env: baseEnv })
  const hlFinal = await back.post('history_list', { path: REL_RENAMED })
  r.eq(hlFinal.count, 2, 'after restart: renamed doc keeps 2 entries')
  r.eq(await back.postRaw('history_read', { entry_id: hlFinal.entries[0].id }), CONTENT_B, 'after restart: exact bytes of B match verbatim')
  r.eq(await back.postRaw('history_read', { entry_id: hlFinal.entries[1].id }), CONTENT_A, 'after restart: exact bytes of A match verbatim')
  const hlSaFinal = await back.post('history_list', { path: REL_SAVEAS })
  r.eq(hlSaFinal.count, 1, 'after restart: Save As doc retains separate 1-entry history')
  r.check(hlSaFinal.doc !== hlFinal.doc, 'after restart: identities remain strictly separate', `${hlSaFinal.doc} vs ${hlFinal.doc}`)
  // Confirm zero pollution of drafts directory from history store.
  r.eq(fs.existsSync(path.join(ws, '.auto-jade', 'history', 'v1')), true, 'history stored in dedicated .auto-jade/history/v1')
} finally {
  await back.stop()
}

const wallMs = Math.round(t0() - bodyStart)
r.finish({ wallMs })
