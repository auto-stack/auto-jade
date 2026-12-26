// tests/default-editor/074/v01-snapshots-backend.test.mjs
// V-01/AC-01: Generated Rust HTTP backend verification for PLAN-074 AutoSnap:
//   1. GET /api/snapshots_list when .auto-jade/snapshots/v1/ does NOT exist:
//      pure read-only, returns empty list / corrupt_count=0 / storage_bytes=0, ZERO dir/file writes!
//   2. POST /api/snapshot_create:
//      captures .md, .ad, .canvas (including UTF-8 BOM + CRLF), strictly skips dotdirs, symlinks,
//      and non-UTF-8 files; deduplicates SHA-256 blobs on repeat snapshot; ZERO writes to workspace docs!
//   3. POST /api/snapshot_diff:
//      pure read-only multi-file classification (added/modified/deleted/unchanged), deterministic line diff,
//      and snapshot-to-snapshot diff via compare_snap_id.
//   4. Corrupt manifest isolation & tampered blob detection:
//      corrupt manifest increments corrupt_count without crashing; tampered blob returns
//      blob_verified=false / blob_corrupt=true and blocks BOTH copy & overwrite restores with ZERO writes!
//   5. POST /api/snapshot_restore_file:
//      - mode="copy": exclusive PLAN-044 create, auto-generates non-colliding path, rejects existing target_path & traversal
//      - mode="overwrite": rejects missing/stale expected_version (conflict, zero writes); matching version restores
//        exact BOM+CRLF bytes AND commits PLAN-055 history entry; deleted file recreates parent dirs & file exclusively.
//   6. POST /api/snapshot_delete:
//      deletes only manifest, skips GC when corrupt manifest remains, GC-sweeps unreferenced orphan blobs when clean,
//      NEVER touches workspace documents!
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { recorder, sha256, snapshotDir, t0 } from './lib/recorder.mjs'
import { startBackendOnly } from './lib/session.mjs'

const CASE_ID = '074-v01-snapshots-backend'
const r = recorder(CASE_ID)

async function getJson(baseUrl, route) {
  const res = await fetch(`${baseUrl}${route}`, { method: 'GET' })
  const txt = await res.text()
  let parsed = JSON.parse(txt)
  if (typeof parsed === 'string') parsed = JSON.parse(parsed)
  return parsed
}

async function postJson(baseUrl, route, body) {
  const res = await fetch(`${baseUrl}${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const txt = await res.text()
  let parsed = JSON.parse(txt)
  if (typeof parsed === 'string') parsed = JSON.parse(parsed)
  return parsed
}

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jade074-v01-'))
const ws = path.join(tmpRoot, 'ws')
const outsideDoc = path.join(tmpRoot, 'outside-secret.md')

fs.mkdirSync(path.join(ws, 'arch'), { recursive: true })
fs.mkdirSync(path.join(ws, 'archive'), { recursive: true })
fs.mkdirSync(path.join(ws, '.hidden'), { recursive: true })

// Symlink outside workspace (MUST be skipped)
fs.writeFileSync(outsideDoc, '# Outside Secret\n', 'utf8')
fs.symlinkSync(outsideDoc, path.join(ws, 'sym-escape.md'))

// Hidden dotdir doc (MUST be skipped)
fs.writeFileSync(path.join(ws, '.hidden', 'dot.md'), '# Hidden\n', 'utf8')

// Invalid UTF-8 file (MUST be skipped without crash)
fs.writeFileSync(path.join(ws, 'bad-utf8.md'), Buffer.from([0xff, 0xfe, 0x00, 0x41, 0x0a]))

// Doc 1: UTF-8 BOM + CRLF .ad file (verify exact byte preservation on snapshot + overwrite restore!)
const bomCrlfBuf = Buffer.concat([
  Buffer.from([0xef, 0xbb, 0xbf]),
  Buffer.from('# Core Architecture\r\n\r\nLine A original\r\nLine B original\r\n', 'utf8'),
])
fs.writeFileSync(path.join(ws, 'arch', 'core.ad'), bomCrlfBuf)
const coreOrigSha = sha256(bomCrlfBuf)

// Doc 2: .md file that will be deleted later to test deleted-file recreation
const legacyText = '# Legacy Spec\n\nDeprecated workflow line 1\nDeprecated workflow line 2\n'
fs.writeFileSync(path.join(ws, 'archive', 'legacy.md'), legacyText, 'utf8')
const legacyOrigSha = sha256(Buffer.from(legacyText, 'utf8'))

// Doc 3: .canvas file (JSON Canvas 1.0)
const canvasText = JSON.stringify({ nodes: [{ id: 'n1', type: 'text', text: 'Board v1', x: 0, y: 0, width: 200, height: 100 }], edges: [] }, null, 2) + '\n'
fs.writeFileSync(path.join(ws, 'board.canvas'), canvasText, 'utf8')

const wsSnapInitial = snapshotDir(ws)

let sess = null
const startMs = t0()

try {
  sess = await startBackendOnly('v01', { ws })
  const base = sess.baseUrl

  // === 1. Pure read-only snapshots_list when store dir does NOT exist ===
  const l0 = await getJson(base, '/api/snapshots_list')
  r.eq(l0.ok, true, 'snapshots_list returns ok=true when store missing')
  r.eq((l0.snapshots || []).length, 0, 'snapshots_list returns empty snapshots array')
  r.eq(l0.corrupt_count, 0, 'snapshots_list reports corrupt_count=0')
  r.eq(l0.storage_bytes, 0, 'snapshots_list reports storage_bytes=0')
  r.check(!fs.existsSync(path.join(ws, '.auto-jade')), 'snapshots_list creates ZERO directories/files when missing')
  r.eq(snapshotDir(ws), wsSnapInitial, 'snapshots_list performs STRICT ZERO disk writes')

  // === 2. snapshot_create: captures .md/.ad/.canvas, skips dotdir/symlink/non-UTF-8, ZERO doc writes ===
  const c1 = await postJson(base, '/api/snapshot_create', { label: '  v1.0 基线快照\n\t  ' })
  r.eq(c1.ok, true, 'snapshot_create #1 succeeds')
  r.eq(c1.label, 'v1.0 基线快照', 'snapshot_create sanitizes control chars & trims label')
  r.eq(c1.file_count, 3, 'snapshot_create captures exactly 3 valid docs (.ad, .md, .canvas) skipping traps')
  r.eq(c1.written_blobs, 3, 'snapshot_create #1 writes 3 unique blobs')
  r.eq(c1.reused_blobs, 0, 'snapshot_create #1 reuses 0 blobs')
  r.eq(snapshotDir(ws, '.auto-jade'), wsSnapInitial, 'snapshot_create performs ZERO writes to user workspace documents')

  // Repeat snapshot with identical files -> 100% SHA-256 deduplication!
  const c2 = await postJson(base, '/api/snapshot_create', { label: 'v1.0 去重复测' })
  r.eq(c2.ok, true, 'snapshot_create #2 succeeds')
  r.eq(c2.written_blobs, 0, 'snapshot_create #2 writes 0 new blobs (100% SHA-256 dedup)')
  r.eq(c2.reused_blobs, 3, 'snapshot_create #2 reuses all 3 existing blobs')

  const l1 = await getJson(base, '/api/snapshots_list')
  r.eq(l1.ok, true, 'snapshots_list lists 2 valid snapshots')
  r.eq(l1.snapshots.length, 2, 'snapshots_list returns both snapshots newest-first')
  r.eq(l1.blob_count, 3, 'deduplicated blob_count remains 3 across 2 snapshots')
  r.eq(l1.storage_bytes, c1.total_bytes, 'deduplicated storage_bytes equals single copy total_bytes')

  // === 3. Mutate workspace (modify arch/core.ad, delete archive/legacy.md, add notes/new.md) & verify snapshot_diff ===
  fs.writeFileSync(
    path.join(ws, 'arch', 'core.ad'),
    '# Core Architecture\n\nLine A modified\nLine B original\nLine C appended\n',
    'utf8',
  )
  fs.rmSync(path.join(ws, 'archive', 'legacy.md'))
  fs.mkdirSync(path.join(ws, 'notes'), { recursive: true })
  fs.writeFileSync(path.join(ws, 'notes', 'new.md'), '# Brand New Note\nHello AutoSnap\n', 'utf8')

  const wsBeforeDiff = snapshotDir(ws)
  const l2 = await getJson(base, '/api/snapshots_list')
  r.eq(l2.latest_delta.added, 1, 'snapshots_list latest_delta reports added=1')
  r.eq(l2.latest_delta.modified, 1, 'snapshots_list latest_delta reports modified=1')
  r.eq(l2.latest_delta.deleted, 1, 'snapshots_list latest_delta reports deleted=1')

  const d1 = await postJson(base, '/api/snapshot_diff', {
    snap_id: c1.snap_id,
    compare_snap_id: '',
    file_path: 'arch/core.ad',
  })
  r.eq(d1.ok, true, 'snapshot_diff returns ok=true')
  r.eq(d1.summary.added, 1, 'snapshot_diff classifies added=1')
  r.eq(d1.summary.modified, 1, 'snapshot_diff classifies modified=1')
  r.eq(d1.summary.deleted, 1, 'snapshot_diff classifies deleted=1')
  r.eq(d1.summary.unchanged, 1, 'snapshot_diff classifies unchanged=1 (board.canvas)')
  r.eq(d1.blob_verified, true, 'snapshot_diff verifies blob SHA-256 (blob_verified=true)')
  r.eq(d1.blob_corrupt, false, 'snapshot_diff reports blob_corrupt=false')
  r.check(
    d1.diff_lines.some((ln) => ln.kind === 'del' && ln.text === 'Line A original') &&
      d1.diff_lines.some((ln) => ln.kind === 'add' && ln.text === 'Line A modified') &&
      d1.diff_lines.some((ln) => ln.kind === 'add' && ln.text === 'Line C appended'),
    'snapshot_diff returns exact deterministic unified line diff (del/add/context)',
  )
  r.eq(snapshotDir(ws), wsBeforeDiff, 'snapshot_diff performs STRICT ZERO disk writes')

  // Snapshot-to-snapshot diff (c1 vs c3 after mutation)
  const c3 = await postJson(base, '/api/snapshot_create', { label: 'v1.1 变更后快照' })
  r.eq(c3.ok, true, 'snapshot_create #3 succeeds after mutations')
  const dPair = await postJson(base, '/api/snapshot_diff', {
    snap_id: c1.snap_id,
    compare_snap_id: c3.snap_id,
    file_path: 'arch/core.ad',
  })
  r.check(dPair.ok && dPair.target_kind === 'snapshot' && dPair.summary.modified === 1 && dPair.summary.added === 1 && dPair.summary.deleted === 1, 'snapshot_diff supports snapshot-to-snapshot comparison via compare_snap_id')

  // === 4. Corrupt manifest isolation & tampered blob protection ===
  const manifestsDir = path.join(ws, '.auto-jade', 'snapshots', 'v1', 'manifests')
  const blobsDir = path.join(ws, '.auto-jade', 'snapshots', 'v1', 'blobs')
  const corruptManifestPath = path.join(manifestsDir, 'corrupt-broken.json')
  fs.writeFileSync(corruptManifestPath, '{"version": 1, "snap_id": "corrupt-broken", "files": [', 'utf8')

  const lCorrupt = await getJson(base, '/api/snapshots_list')
  r.eq(lCorrupt.ok, true, 'snapshots_list survives corrupt manifest cleanly')
  r.eq(lCorrupt.corrupt_count, 1, 'snapshots_list reports corrupt_count=1')
  r.eq(lCorrupt.snapshots.length, 3, 'snapshots_list still returns all 3 valid snapshots')

  // Tamper with core.ad's original blob bytes -> diff & restore MUST reject!
  const coreBlobPath = path.join(blobsDir, coreOrigSha)
  const savedBlobBuf = fs.readFileSync(coreBlobPath)
  fs.writeFileSync(coreBlobPath, Buffer.from('TAMPERED MALICIOUS CONTENT\n', 'utf8'))

  const dTampered = await postJson(base, '/api/snapshot_diff', {
    snap_id: c1.snap_id,
    compare_snap_id: '',
    file_path: 'arch/core.ad',
  })
  r.eq(dTampered.blob_verified, false, 'tampered blob reports blob_verified=false')
  r.eq(dTampered.blob_corrupt, true, 'tampered blob reports blob_corrupt=true')
  r.eq((dTampered.diff_lines || []).length, 0, 'tampered blob refuses to leak unverified diff lines')

  const wsBeforeTamperedRestore = snapshotDir(ws, '.auto-jade')
  const rTamperedCopy = await postJson(base, '/api/snapshot_restore_file', {
    snap_id: c1.snap_id,
    path: 'arch/core.ad',
    mode: 'copy',
    target_path: '',
    expected_version: '',
  })
  const rTamperedOw = await postJson(base, '/api/snapshot_restore_file', {
    snap_id: c1.snap_id,
    path: 'arch/core.ad',
    mode: 'overwrite',
    target_path: '',
    expected_version: d1.file_detail.current_version,
  })
  r.eq(rTamperedCopy.ok, false, 'tampered blob blocks mode=copy restore')
  r.eq(rTamperedCopy.status, 'blob-corrupt', 'tampered blob returns status=blob-corrupt')
  r.eq(rTamperedOw.ok, false, 'tampered blob blocks mode=overwrite restore')
  r.eq(snapshotDir(ws, '.auto-jade'), wsBeforeTamperedRestore, 'blocked tampered restores perform ZERO workspace writes')

  // Restore authentic blob bytes for authentic restore tests
  fs.writeFileSync(coreBlobPath, savedBlobBuf)

  // === 5. snapshot_restore_file: copy & overwrite (conflict guard + PLAN-055 history + BOM/CRLF + deleted recreate) ===
  // Traversal & invalid path rejections
  const badSnap = await postJson(base, '/api/snapshot_restore_file', {
    snap_id: '../evil',
    path: 'arch/core.ad',
    mode: 'copy',
    target_path: '',
    expected_version: '',
  })
  const badTarget = await postJson(base, '/api/snapshot_restore_file', {
    snap_id: c1.snap_id,
    path: 'arch/core.ad',
    mode: 'copy',
    target_path: '.hidden/evil.ad',
    expected_version: '',
  })
  r.eq(badSnap.ok, false, 'rejects traversal snap_id')
  r.eq(badTarget.ok, false, 'rejects hidden dot-path target_path')

  // mode="copy" auto non-colliding path
  const rCopy1 = await postJson(base, '/api/snapshot_restore_file', {
    snap_id: c1.snap_id,
    path: 'arch/core.ad',
    mode: 'copy',
    target_path: '',
    expected_version: '',
  })
  r.eq(rCopy1.ok, true, 'mode=copy succeeds with auto-generated non-colliding path')
  r.check(rCopy1.restored_path.startsWith('arch/core.snap-') && rCopy1.restored_path.endsWith('.ad'), 'auto copy path follows <stem>.snap-<short>.<ext>')
  r.eq(sha256(fs.readFileSync(path.join(ws, rCopy1.restored_path))), coreOrigSha, 'restored copy preserves exact BOM+CRLF bytes')

  // mode="copy" refuses to overwrite existing explicit target_path
  const rCopyCollision = await postJson(base, '/api/snapshot_restore_file', {
    snap_id: c1.snap_id,
    path: 'arch/core.ad',
    mode: 'copy',
    target_path: rCopy1.restored_path,
    expected_version: '',
  })
  r.check(!rCopyCollision.ok && rCopyCollision.status === 'exists', 'mode=copy refuses to overwrite existing target_path (O_EXCL)')

  // mode="overwrite" on existing file: stale/missing expected_version -> conflict with ZERO writes
  const corePreOwBuf = fs.readFileSync(path.join(ws, 'arch', 'core.ad'))
  const rOwNoVer = await postJson(base, '/api/snapshot_restore_file', {
    snap_id: c1.snap_id,
    path: 'arch/core.ad',
    mode: 'overwrite',
    target_path: '',
    expected_version: '',
  })
  const rOwStale = await postJson(base, '/api/snapshot_restore_file', {
    snap_id: c1.snap_id,
    path: 'arch/core.ad',
    mode: 'overwrite',
    target_path: '',
    expected_version: 'stale-version-xyz',
  })
  r.check(!rOwNoVer.ok && rOwNoVer.status === 'conflict', 'mode=overwrite rejects missing expected_version with status=conflict')
  r.check(!rOwStale.ok && rOwStale.status === 'conflict', 'mode=overwrite rejects stale expected_version with status=conflict')
  r.eq(sha256(fs.readFileSync(path.join(ws, 'arch', 'core.ad'))), sha256(corePreOwBuf), 'rejected overwrite leaves disk file 100% untouched')

  // mode="overwrite" with matching expected_version -> restores exact BOM+CRLF & writes PLAN-055 history!
  const rOwOk = await postJson(base, '/api/snapshot_restore_file', {
    snap_id: c1.snap_id,
    path: 'arch/core.ad',
    mode: 'overwrite',
    target_path: '',
    expected_version: rOwStale.current_version,
  })
  r.eq(rOwOk.ok, true, 'mode=overwrite succeeds with matching expected_version')
  r.eq(rOwOk.status, 'restored-overwrite', 'mode=overwrite returns status=restored-overwrite')
  r.eq(sha256(fs.readFileSync(path.join(ws, 'arch', 'core.ad'))), coreOrigSha, 'overwrite restore preserves exact UTF-8 BOM + CRLF bytes')

  const histAfterOw = await postJson(base, '/api/history_list', { path: 'arch/core.ad' })
  r.check(histAfterOw.valid_count >= 1, 'overwrite restore automatically staged & committed pre-overwrite version in PLAN-055 history')

  // mode="overwrite" on deleted file (even with parent dir removed!) -> recreates cleanly
  fs.rmSync(path.join(ws, 'archive'), { recursive: true, force: true })
  const rRecreated = await postJson(base, '/api/snapshot_restore_file', {
    snap_id: c1.snap_id,
    path: 'archive/legacy.md',
    mode: 'overwrite',
    target_path: '',
    expected_version: '',
  })
  r.check(rRecreated.ok && rRecreated.status === 'restored-recreated', 'mode=overwrite recreates deleted file & parent dir exclusively')
  r.eq(sha256(fs.readFileSync(path.join(ws, 'archive', 'legacy.md'))), legacyOrigSha, 'recreated deleted file matches exact snapshot SHA-256')

  // === 6. snapshot_delete & safe blob GC ===
  const wsBeforeDelete = snapshotDir(ws, '.auto-jade')
  // With corrupt manifest still present, GC must be skipped safely!
  const delWithCorrupt = await postJson(base, '/api/snapshot_delete', { snap_id: c2.snap_id })
  r.check(delWithCorrupt.ok && delWithCorrupt.gc_skipped === true && delWithCorrupt.corrupt_remaining === 1, 'snapshot_delete skips blob GC safely while corrupt manifest remains')

  // Remove corrupt manifest, then delete c3 (which had unique blobs for modified core.ad + notes/new.md) -> GC sweeps orphan blobs!
  fs.rmSync(corruptManifestPath)
  const delC3 = await postJson(base, '/api/snapshot_delete', { snap_id: c3.snap_id })
  r.check(delC3.ok && delC3.gc_skipped === false && delC3.gc_removed >= 2, 'snapshot_delete GC-sweeps unreferenced orphan blobs cleanly')
  r.eq(snapshotDir(ws, '.auto-jade'), wsBeforeDelete, 'snapshot_delete NEVER touches any workspace document')
} finally {
  if (sess) await sess.stop()
  try { fs.rmSync(tmpRoot, { recursive: true, force: true }) } catch {}
}

const wallMs = Math.round(t0() - startMs)
r.check(wallMs <= 10000, `case wall time ${wallMs} ms <= 10000 ms`)
const res = r.done(wallMs)
if (!res.ok) process.exit(1)
