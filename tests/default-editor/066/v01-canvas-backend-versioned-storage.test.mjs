// tests/default-editor/066/v01-canvas-backend-versioned-storage.test.mjs
// V-01/AC-01: Backend contract verification for PLAN-066 AutoCanvas (JSON Canvas 1.0):
//   - GET  /api/canvas_list (pure read-only, recursive, excludes dotdirs/symlinks/non-canvas/non-UTF-8)
//   - POST /api/canvas_save (exclusive create + collision refusal, versioned replace, stale/empty
//     expected_version conflict refusal with zero writes, invalid JSON rejection, path security)
//   - POST /api/canvas_read (expected_version, corrupt JSON returns corrupt:true with zero overwrite)
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { eqBuf, readBytes, recorder, snapshotDir, t0 } from './lib/recorder.mjs'
import { startBackendOnly } from './lib/session.mjs'

const CASE_ID = '066-v01-canvas-backend-versioned-storage'
const r = recorder(CASE_ID)

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jade066-v01-'))
const ws = path.join(tmpRoot, 'ws')
const outside = path.join(tmpRoot, 'outside')
const userDataDir = path.join(tmpRoot, 'userdata')
fs.mkdirSync(path.join(ws, 'boards'), { recursive: true })
fs.mkdirSync(path.join(ws, '.auto-jade'), { recursive: true })
fs.mkdirSync(outside, { recursive: true })
fs.mkdirSync(userDataDir, { recursive: true })

const validBoard = JSON.stringify(
  {
    nodes: [
      { id: 'n1', type: 'text', x: 10, y: 20, width: 240, height: 140, text: '# 核心原则', x_custom: 'keep-me' },
    ],
    edges: [],
    x_meta: { version: '1.0-ext' },
  },
  null,
  2,
) + '\n'

fs.writeFileSync(path.join(ws, 'root-board.canvas'), validBoard, 'utf8')
fs.writeFileSync(path.join(ws, 'boards', 'nested.CANVAS'), '{"nodes":[],"edges":[]}\n', 'utf8')
fs.writeFileSync(path.join(ws, 'notes.md'), '# Not a canvas\n', 'utf8')
fs.writeFileSync(path.join(ws, '.hidden.canvas'), '{"nodes":[],"edges":[]}\n', 'utf8')
fs.writeFileSync(path.join(ws, '.auto-jade', 'internal.canvas'), '{"nodes":[],"edges":[]}\n', 'utf8')
fs.writeFileSync(path.join(ws, 'corrupt.canvas'), '{ "nodes": [ broken json', 'utf8')
fs.writeFileSync(path.join(ws, 'corrupt-ctrl.canvas'), '\x01\x02{broken\x07control', 'utf8')
fs.writeFileSync(path.join(ws, 'bad-shape.canvas'), '{"nodes": "not-an-array", "edges": []}', 'utf8')
fs.writeFileSync(path.join(ws, 'binary.canvas'), Buffer.from([0xff, 0xfe, 0x00, 0x80, 0x81]))

const outsideCanvas = path.join(outside, 'secret.canvas')
fs.writeFileSync(outsideCanvas, '{"nodes":[{"id":"o1","type":"text","x":0,"y":0,"width":100,"height":100,"text":"secret"}],"edges":[]}\n', 'utf8')
fs.symlinkSync(outsideCanvas, path.join(ws, 'link-out.canvas'))
fs.symlinkSync(outside, path.join(ws, 'link-dir'))

const sess = await startBackendOnly('v01', {
  ws,
  backEnv: {
    AUTO_JADE_USER_DATA_DIR: userDataDir,
    AUTO_JADE_LAYOUT_PREFS_PATH: path.join(userDataDir, 'layout-prefs.json'),
  },
})

async function apiGet(p) {
  const res = await fetch(`${sess.baseUrl}${p}`)
  let parsed = JSON.parse(await res.text())
  if (typeof parsed === 'string') parsed = JSON.parse(parsed)
  return parsed
}
async function apiPost(p, body) {
  const res = await fetch(`${sess.baseUrl}${p}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  let parsed = JSON.parse(await res.text())
  if (typeof parsed === 'string') parsed = JSON.parse(parsed)
  return parsed
}

const started = t0()
try {
  // 1. GET /api/canvas_list — pure read-only, recursive, excludes hidden/symlink/non-canvas/non-UTF-8
  const snapBeforeList = snapshotDir(ws)
  const listRes = await apiGet('/api/canvas_list')
  const snapAfterList = snapshotDir(ws)
  r.eq(listRes.ok, true, 'canvas_list returns ok:true')
  r.check(Array.isArray(listRes.items), 'canvas_list returns items array')
  const listedPaths = (listRes.items || []).map((it) => it.path)
  r.check(listedPaths.includes('root-board.canvas'), 'canvas_list includes root-board.canvas')
  r.check(listedPaths.includes('boards/nested.CANVAS'), 'canvas_list includes nested case-insensitive .CANVAS')
  r.check(listedPaths.includes('corrupt.canvas'), 'canvas_list lists UTF-8 corrupt.canvas so user can inspect safely')
  r.check(!listedPaths.includes('notes.md'), 'canvas_list excludes non-.canvas files')
  r.check(!listedPaths.includes('.hidden.canvas'), 'canvas_list excludes dot-files')
  r.check(!listedPaths.includes('.auto-jade/internal.canvas'), 'canvas_list excludes .auto-jade hidden dir')
  r.check(!listedPaths.includes('link-out.canvas'), 'canvas_list excludes file symlinks')
  r.check(!listedPaths.some((p) => p.startsWith('link-dir/')), 'canvas_list excludes symlinked directories')
  r.check(!listedPaths.includes('binary.canvas'), 'canvas_list excludes non-UTF-8 binary .canvas')
  r.eq(JSON.stringify(snapAfterList), JSON.stringify(snapBeforeList), 'canvas_list performs strictly ZERO disk writes')

  // 2. POST /api/canvas_read — valid file returns expected_version & corrupt:false
  const readOk = await apiPost('/api/canvas_read', { path: 'root-board.canvas' })
  r.eq(readOk.ok, true, 'canvas_read valid file ok:true')
  r.eq(readOk.corrupt, false, 'canvas_read valid file corrupt:false')
  r.check(typeof readOk.expected_version === 'string' && readOk.expected_version.length > 8, 'canvas_read returns PLAN-044 expected_version')
  r.check(readOk.content.includes('"x_custom": "keep-me"'), 'canvas_read preserves raw content & unknown fields')

  // 3. POST /api/canvas_read — corrupt JSON returns corrupt:true with ZERO disk writes & ZERO silent overwrite
  const corruptBefore = readBytes(path.join(ws, 'corrupt.canvas'))
  const snapBeforeCorrupt = snapshotDir(ws)
  const readCorrupt = await apiPost('/api/canvas_read', { path: 'corrupt.canvas' })
  const corruptAfter = readBytes(path.join(ws, 'corrupt.canvas'))
  r.eq(readCorrupt.ok, true, 'canvas_read corrupt JSON returns ok:true envelope')
  r.eq(readCorrupt.corrupt, true, 'canvas_read corrupt JSON sets corrupt:true')
  r.eq(readCorrupt.error, 'Invalid JSON Canvas format', 'canvas_read corrupt JSON sets clear error message')
  r.check(eqBuf(corruptBefore, corruptAfter), 'corrupt.canvas bytes untouched (ZERO silent overwrite)')
  r.eq(JSON.stringify(snapshotDir(ws)), JSON.stringify(snapBeforeCorrupt), 'canvas_read corrupt performs ZERO disk writes')

  const readBadShape = await apiPost('/api/canvas_read', { path: 'bad-shape.canvas' })
  r.eq(readBadShape.corrupt, true, 'canvas_read flags non-array nodes as corrupt:true')

  // F-03 regression: corrupt UTF-8 .canvas with ASCII control chars (\x01\x02\x07) returns valid RFC 8259 JSON
  const ctrlBefore = readBytes(path.join(ws, 'corrupt-ctrl.canvas'))
  const snapBeforeCtrl = snapshotDir(ws)
  const readCtrl = await apiPost('/api/canvas_read', { path: 'corrupt-ctrl.canvas' })
  r.eq(readCtrl.ok, true, 'F-03: canvas_read control-char corrupt file returns valid JSON ok:true')
  r.eq(readCtrl.corrupt, true, 'F-03: canvas_read control-char corrupt file flags corrupt:true')
  r.eq(readCtrl.error, 'Invalid JSON Canvas format', 'F-03: canvas_read control-char corrupt file returns clear error')
  r.check(eqBuf(ctrlBefore, readBytes(path.join(ws, 'corrupt-ctrl.canvas'))), 'F-03: corrupt-ctrl.canvas bytes untouched')
  r.eq(JSON.stringify(snapshotDir(ws)), JSON.stringify(snapBeforeCtrl), 'F-03: control-char corrupt read performs ZERO disk writes')

  // 4. POST /api/canvas_save mode="create" — exclusive create + collision refusal
  const createBody = '{"nodes":[{"id":"c1","type":"text","x":0,"y":0,"width":220,"height":120,"text":"新建白板"}],"edges":[]}\n'
  const created = await apiPost('/api/canvas_save', {
    path: 'boards/fresh.canvas',
    content: createBody,
    expected_version: '',
    mode: 'create',
  })
  r.eq(created.ok, true, 'canvas_save mode=create succeeds for new path')
  r.check(typeof created.expected_version === 'string' && created.expected_version.length > 8, 'canvas_save create returns expected_version')
  r.check(created.bytes > 0, 'canvas_save create returns positive bytes')
  r.eq(fs.readFileSync(path.join(ws, 'boards', 'fresh.canvas'), 'utf8'), createBody, 'created file matches exact content')

  const collision = await apiPost('/api/canvas_save', {
    path: 'boards/fresh.canvas',
    content: '{"nodes":[],"edges":[]}',
    expected_version: '',
    mode: 'create',
  })
  r.eq(collision.ok, false, 'canvas_save mode=create refuses existing file collision')
  r.eq(collision.status, 'exists', 'canvas_save collision returns status:exists')
  r.eq(fs.readFileSync(path.join(ws, 'boards', 'fresh.canvas'), 'utf8'), createBody, 'collision refusal leaves original file untouched')

  // 5. POST /api/canvas_save mode="replace" — versioned replace + stale/empty expected_version conflict refusal
  const updatedBody = '{"nodes":[{"id":"c1","type":"text","x":50,"y":60,"width":220,"height":120,"text":"已更新"}],"edges":[]}\n'
  const replaced = await apiPost('/api/canvas_save', {
    path: 'boards/fresh.canvas',
    content: updatedBody,
    expected_version: created.expected_version,
    mode: 'replace',
  })
  r.eq(replaced.ok, true, 'canvas_save mode=replace succeeds with matching expected_version')
  r.check(replaced.expected_version !== created.expected_version, 'canvas_save replace advances expected_version')
  r.eq(fs.readFileSync(path.join(ws, 'boards', 'fresh.canvas'), 'utf8'), updatedBody, 'replaced content written atomically')

  // Stale expected_version (old version) -> conflict & ZERO writes
  const snapBeforeConflict = snapshotDir(ws)
  const staleRes = await apiPost('/api/canvas_save', {
    path: 'boards/fresh.canvas',
    content: '{"nodes":[],"edges":[]}',
    expected_version: created.expected_version,
    mode: 'replace',
  })
  r.eq(staleRes.ok, false, 'canvas_save rejects stale expected_version')
  r.eq(staleRes.status, 'conflict', 'canvas_save stale returns status:conflict')
  r.eq(JSON.stringify(snapshotDir(ws)), JSON.stringify(snapBeforeConflict), 'stale conflict performs ZERO disk writes')

  // Empty expected_version -> conflict & ZERO writes
  const emptyVerRes = await apiPost('/api/canvas_save', {
    path: 'boards/fresh.canvas',
    content: '{"nodes":[],"edges":[]}',
    expected_version: '',
    mode: 'replace',
  })
  r.eq(emptyVerRes.ok, false, 'canvas_save mode=replace rejects empty expected_version')
  r.eq(emptyVerRes.status, 'conflict', 'canvas_save empty expected_version returns status:conflict')
  r.eq(JSON.stringify(snapshotDir(ws)), JSON.stringify(snapBeforeConflict), 'empty version rejection performs ZERO disk writes')

  // 6. Invalid JSON save rejection (syntax error, root array, non-array nodes)
  const invalidPayloads = ['{ broken', '[]', '{"nodes": 42}', '{"edges": {}}']
  let allInvalidRejected = true
  for (const bad of invalidPayloads) {
    const res = await apiPost('/api/canvas_save', {
      path: 'boards/fresh.canvas',
      content: bad,
      expected_version: replaced.expected_version,
      mode: 'replace',
    })
    if (res.ok !== false || res.status !== 'invalid-json') allInvalidRejected = false
  }
  r.check(allInvalidRejected, 'canvas_save rejects invalid JSON & non-object/non-array canvas payloads')
  r.eq(JSON.stringify(snapshotDir(ws)), JSON.stringify(snapBeforeConflict), 'invalid JSON rejections perform ZERO disk writes')

  // 7. Path traversal, absolute path, dot-dir, backslash, non-.canvas, symlink rejection on BOTH read & save
  const outsideBefore = readBytes(outsideCanvas)
  const badPaths = [
    '../outside/secret.canvas',
    '/etc/passwd.canvas',
    '.auto-jade/internal.canvas',
    '.hidden.canvas',
    'boards\\win.canvas',
    'bad\nline.canvas',
    'notes.md',
    '.canvas',
    'link-out.canvas',
    'link-dir/secret.canvas',
    'link-dir/new-escape.canvas',
  ]
  let allPathsRejected = true
  for (const bp of badPaths) {
    const rr = await apiPost('/api/canvas_read', { path: bp })
    const sr1 = await apiPost('/api/canvas_save', { path: bp, content: '{}', expected_version: '', mode: 'create' })
    const sr2 = await apiPost('/api/canvas_save', { path: bp, content: '{}', expected_version: 'v1', mode: 'replace' })
    if (rr.ok !== false || sr1.ok !== false || sr2.ok !== false) {
      allPathsRejected = false
    }
  }
  r.check(allPathsRejected, 'read and save reject traversal, absolute, dotdirs, backslashes, non-.canvas, and symlinks')
  r.check(eqBuf(outsideBefore, readBytes(outsideCanvas)), 'outside symlink target completely untouched')
  r.eq(JSON.stringify(snapshotDir(ws)), JSON.stringify(snapBeforeConflict), 'path security rejections perform ZERO workspace disk writes')
} finally {
  await sess.stop()
  fs.rmSync(tmpRoot, { recursive: true, force: true })
  const wallMs = Math.round(t0() - started)
  r.check(wallMs <= 10000, `wall time within 10s budget (${wallMs} ms)`)
  r.finish({ wallMs, prepMs: sess.prepMs })
}
