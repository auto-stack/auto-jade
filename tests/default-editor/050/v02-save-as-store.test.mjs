// PLAN-050 · V-01 + V-02 / AC-01 + AC-02 (generated Vue EditorStore + real
// compiled Rust backend HTTP) — deduplicated reopen keeps dirty buffer, Save As
// cancel / target-open / concurrent-exists / readonly preserve old identity,
// bytes, dirty & draft; Save As success switches identity, preserves old file,
// updates recents, settles old draft, and changing extension does NOT rewrite bytes.
//
//   node tests/default-editor/050/v02-save-as-store.test.mjs
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { register } from 'node:module'
import { HERE, REPO, recorder, t0 } from './lib/recorder.mjs'
import { startBackend } from './lib/backend.mjs'

const r = recorder('050-v02-save-as-store')
const RUNTIME = path.join(HERE, '.runtime', 'v02-save-as')
fs.rmSync(RUNTIME, { recursive: true, force: true })
const docsDir = path.join(RUNTIME, 'docs')
const dataDir = path.join(RUNTIME, 'user-data')
const roDir = path.join(RUNTIME, 'readonly-dir')
fs.mkdirSync(docsDir, { recursive: true })
fs.mkdirSync(dataDir, { recursive: true })
fs.mkdirSync(roDir, { recursive: true })

const fileA = path.join(docsDir, '中文 甲.md')
const fileB = path.join(docsDir, '中文 乙.ad')
const appearFile = path.join(docsDir, '突现目标.md')
const saveAsNew = path.join(docsDir, '另存目标 丙.ad')
const roTarget = path.join(roDir, '受限目标.md')

const ORIG_A = '# 原始甲\r\n\r\n保留 CRLF 与 [[字面双链]]。\r\n'
const ORIG_B = '# 原始乙\n\n另一个已打开标签。\n'
const APPEAR_ORIG = '# 并发出现的文件\n\n绝不能被覆盖。\n'
fs.writeFileSync(fileA, ORIG_A, 'utf8')
fs.writeFileSync(fileB, ORIG_B, 'utf8')

const PORT = Number(process.env.AUTO_JADE_050_PORT ?? 9507) + 2
const back = await startBackend({
  ws: '',
  port: PORT,
  env: { AUTO_JADE_DATA_DIR: dataDir, AUTO_JADE_STANDALONE: '1' },
  cwd: RUNTIME,
})

// Install minimal Vue store natives and route relative /api/* fetch to real Rust backend.
const consoleBuf = []
globalThis.console_log = (...args) => consoleBuf.push(args.map(String).join(' '))
globalThis.console_lines = () => consoleBuf.join('\n')
globalThis.console_clear = () => { consoleBuf.length = 0 }
globalThis.file_basename = (p) => String(p).replace(/\\/g, '/').split('/').filter(Boolean).pop() ?? ''
globalThis.dialog_open = () => ''
globalThis.dialog_save = () => globalThis.__dialog_save ?? ''
globalThis.Process = { exit: () => {} }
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
const store = mod.createEditorStore()

const v = (ref) => ref.value
const settle = () => new Promise((res) => setTimeout(res, 15))
const until = async (pred, limit = 150) => {
  for (let i = 0; i < limit && !pred(); i++) await settle()
  return pred()
}

const bodyStart = t0()
try {
  store.SetStandalone(true)

  // 1. Open standalone file A & edit -> dirty + external draft checkpoint.
  await store.Open(fileA)
  r.eq(v(store.tab_count), 1, 'open A: tab count is 1')
  r.eq(v(store.active_path), fileA, 'open A: active path matches CJK path')
  const EDITED_A = ORIG_A + '新编辑行（保留 CRLF 与 [[字面双链]]）\r\n'
  await store.SrcEdit(EDITED_A)
  r.eq(await until(() => v(store.tabs)[0]?.draft_seq >= 1), true, 'edit A: external draft checkpoint confirmed')
  const origDocId = v(store.tabs)[0].doc_id
  const origDraftSeq = v(store.tabs)[0].draft_seq
  r.check(origDocId.startsWith('x'), 'edit A: uses external draft store x*', origDocId)
  r.eq(v(store.active_dirty), true, 'edit A: tab is dirty')

  // 2. Repeated open with canonical + non-canonical path must NOT duplicate or reset dirty tab.
  const nonCanonA = path.join(docsDir, '.', '中文 甲.md').replace('/', '//')
  await store.Open(fileA)
  await store.Open(nonCanonA)
  r.eq(v(store.tab_count), 1, 'reopen A: deduplicated tab count remains 1')
  r.eq(v(store.active_body), EDITED_A, 'reopen A: dirty edits preserved')
  r.eq(v(store.active_dirty), true, 'reopen A: dirty flag preserved')

  // 3. Save As cancel -> zero write, old path/dirty/draft untouched.
  globalThis.__dialog_save = ''
  await store.SaveAsTo('')
  r.eq(v(store.save_result), 'cancelled', 'save-as cancel: result is cancelled')
  r.eq(v(store.active_path), fileA, 'save-as cancel: path unchanged')
  r.eq(v(store.active_dirty), true, 'save-as cancel: dirty unchanged')
  r.eq(v(store.tabs)[0].doc_id, origDocId, 'save-as cancel: draft identity unchanged')
  r.eq(v(store.tabs)[0].draft_seq, origDraftSeq, 'save-as cancel: draft seq unchanged')
  r.eq(fs.readFileSync(fileA, 'utf8'), ORIG_A, 'save-as cancel: original file untouched')

  // 4. Save As to target already open in another tab -> refused, neither tab nor file altered.
  await store.Open(fileB)
  r.eq(v(store.tab_count), 2, 'open B: tab count is 2')
  store.TabActivate(0)
  r.eq(v(store.active_path), fileA, 'switch back to A')
  await store.SaveAsTo(fileB)
  r.eq(v(store.save_result), 'target-open', 'save-as target-open: refused before write')
  r.eq(v(store.active_path), fileA, 'save-as target-open: A keeps original path')
  r.eq(v(store.active_dirty), true, 'save-as target-open: A stays dirty')
  r.eq(v(store.tabs)[0].doc_id, origDocId, 'save-as target-open: A draft preserved')
  r.eq(fs.readFileSync(fileB, 'utf8'), ORIG_B, 'save-as target-open: B file untouched')

  // 5. Save As when target suddenly appears concurrently -> refused (`exists`), old & target preserved.
  fs.writeFileSync(appearFile, APPEAR_ORIG, 'utf8')
  await store.SaveAsTo(appearFile)
  r.eq(v(store.save_result), 'exists', 'save-as concurrent-exists: refused by exclusive create')
  r.eq(fs.readFileSync(appearFile, 'utf8'), APPEAR_ORIG, 'save-as concurrent-exists: existing target bytes untouched')
  r.eq(v(store.active_path), fileA, 'save-as concurrent-exists: A keeps old path')
  r.eq(v(store.active_dirty), true, 'save-as concurrent-exists: A stays dirty')
  r.eq(v(store.tabs)[0].doc_id, origDocId, 'save-as concurrent-exists: A draft preserved')

  // 6. Save As to read-only target directory -> refused (`failed`), old identity/dirty/draft preserved.
  fs.chmodSync(roDir, 0o555)
  try {
    await store.SaveAsTo(roTarget)
    const isRoot = typeof process.getuid === 'function' && process.getuid() === 0
    if (!isRoot) {
      r.eq(v(store.save_result), 'failed', 'save-as readonly: refused with failed')
      r.eq(fs.existsSync(roTarget), false, 'save-as readonly: target file not created')
      r.eq(v(store.active_path), fileA, 'save-as readonly: A keeps old path')
      r.eq(v(store.active_dirty), true, 'save-as readonly: A stays dirty')
      r.eq(v(store.tabs)[0].doc_id, origDocId, 'save-as readonly: A draft preserved')
    } else {
      r.check(true, 'save-as readonly: skipped chmod assertion under uid 0')
    }
  } finally {
    fs.chmodSync(roDir, 0o755)
  }

  // 7. Save As success (.md -> .ad): exact bytes verbatim, old file untouched, identity switched,
  //    old draft settled, recents updated, zero .auto-jade in docsDir!
  await store.SaveAsTo(saveAsNew)
  r.eq(v(store.save_result), 'saved', 'save-as success: status saved')
  r.eq(fs.existsSync(saveAsNew), true, 'save-as success: new file created')
  r.eq(fs.readFileSync(saveAsNew, 'utf8'), EDITED_A, 'save-as success: extension change (.md->.ad) writes exact bytes without rewriting')
  r.eq(fs.readFileSync(fileA, 'utf8'), ORIG_A, 'save-as success: old file bytes untouched on disk')
  r.eq(v(store.active_path), saveAsNew, 'save-as success: tab path switched to new path')
  r.eq(v(store.active_key), saveAsNew, 'save-as success: tab key switched to new path')
  r.eq(v(store.active_dirty), false, 'save-as success: tab is now clean')
  r.eq(v(store.tabs)[0].draft_seq, 0, 'save-as success: old draft cleared on tab')
  const pendingAfter = await back.get('draft_pending')
  r.eq(pendingAfter.length, 0, 'save-as success: old draft settled on backend')
  const recentsAfter = String(await back.get('recent_paths_get')).split('\n').filter(Boolean)
  r.eq(recentsAfter[0], saveAsNew, 'save-as success: new path placed at top of recents')
  r.eq(fs.existsSync(path.join(docsDir, '.auto-jade')), false, 'save-as success: zero .auto-jade in docs directory')

  // 8. Editing after Save As allocates a fresh draft bound to the NEW path.
  await store.SrcEdit(EDITED_A + '另存后的新修改\r\n')
  r.eq(await until(() => v(store.tabs)[0]?.draft_seq >= 1), true, 'post-save-as edit: fresh draft checkpoint confirmed')
  const pendingNew = await back.get('draft_pending')
  r.eq(pendingNew.length, 1, 'post-save-as edit: one pending draft exists')
  r.eq(pendingNew[0].path, saveAsNew, 'post-save-as edit: draft bound to NEW path')
  r.check(pendingNew[0].doc !== origDocId, 'post-save-as edit: fresh draft identity allocated', pendingNew[0].doc)

  // 9. Vue browser WebImportLoad + ExportCopy never claims saved & leaves dirty true.
  await store.WebImportLoad('浏览器导入.md', '# 导入原文\n')
  r.eq(v(store.active_path), '', 'web import: has no native write-back path')
  await store.SrcEdit('# 导入原文\n修改后导出。\n')
  r.eq(v(store.active_dirty), true, 'web import edit: tab is dirty')
  await store.ExportCopy()
  r.eq(v(store.save_result), 'exported-copy', 'export copy: result is exported-copy (not saved)')
  r.eq(v(store.active_dirty), true, 'export copy: dirty remains true (source not written back)')
  r.check(v(store.save_note).includes('导出副本（原路径未写回）'), 'export copy: status explicitly distinguishes export from save', v(store.save_note))
  r.eq(v(store.export_name), '浏览器导入.md', 'export copy: preserves imported filename')
  r.eq(v(store.export_body), '# 导入原文\n修改后导出。\n', 'export copy: exports exact edited bytes')
} finally {
  globalThis.fetch = origFetch
  await back.stop()
}

const wallMs = Math.round(t0() - bodyStart)
r.finish({ wallMs })
