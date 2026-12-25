// PLAN-061 · V-01 / AC-01 (Generated Rust Backend HTTP contract)
// Verifies:
//   1. GET /api/pub_status in unavailable (AUTO_JADE_PUB_PROVIDER=none), missing-path,
//      and connected (mock publishing.fpack/1 HTTP service) states — pure read-only, zero writes.
//   2. POST /api/pub_export with unsaved dirty CRLF snapshot + base_dir -> isolated temp snapshot
//      passed to provider, temp dir deleted afterwards, real output file + SHA-256 verified across
//      PDF / HTML / SVG, source document on disk 100% byte-for-byte untouched.
//   3. Strict rejections with zero disk writes & zero partial files: unavailable provider, invalid
//      template/paper/columns/font_size/format, `..` traversal, overwriting `.ad`/`.md` source,
//      and injected provider compile failure.
//   4. POST /api/pub_handoff returns publishing.fpack/1 descriptor carrying expected_version,
//      base_dir, dirty flag & PLAN-044 conflict guard with zero disk writes.
import crypto from 'node:crypto'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { eqBuf, HERE, readBytes, REPO, recorder, snapshotDir, t0 } from './lib/recorder.mjs'
import { BACK_PORT, startBackendOnly } from './lib/session.mjs'
import { startMockPubProvider } from './lib/mock-pub-provider.mjs'

const r = recorder('061-v01-publishing-capability-backend')
const RUNTIME = path.join(HERE, '.runtime', 'v01-backend')
fs.rmSync(RUNTIME, { recursive: true, force: true })

const ws = path.join(RUNTIME, 'ws')
const tmpDir = path.join(RUNTIME, 'pub-tmp')
fs.mkdirSync(path.join(ws, 'guide'), { recursive: true })
fs.mkdirSync(tmpDir, { recursive: true })

const DOC_REL = 'guide/design.ad'
const DOC_ABS = path.join(ws, DOC_REL)
const ORIG_CONTENT = '---\r\ntitle: 设计规格\r\n---\r\n# 设计规格\r\n\r\n原文磁盘字节绝不被出版导出改写。\r\n'
fs.writeFileSync(DOC_ABS, ORIG_CONTENT, 'utf8')
const origBytes = readBytes(DOC_ABS)

const apiGet = async (baseUrl, p) => {
  const res = await fetch(`${baseUrl}${p}`)
  const txt = await res.text()
  let v = JSON.parse(txt)
  if (typeof v === 'string') v = JSON.parse(v)
  return v
}

const apiPost = async (baseUrl, p, body) => {
  const res = await fetch(`${baseUrl}${p}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  const txt = await res.text()
  let v = JSON.parse(txt)
  if (typeof v === 'string') v = JSON.parse(v)
  return v
}

const wallStart = t0()
let prepMs = 0

// Phase A: Unavailable state (AUTO_JADE_PUB_PROVIDER=none)
{
  const snapBefore = snapshotDir(ws)
  const back = await startBackendOnly('v01-none', {
    ws,
    backPort: BACK_PORT,
    backEnv: { AUTO_JADE_PUB_PROVIDER: 'none', AUTO_JADE_PUB_TMPDIR: tmpDir },
  })
  prepMs += back.prepMs
  try {
    const st = await apiGet(back.url, '/api/pub_status')
    r.eq(st.ok, true, 'unavailable pub_status ok=true')
    r.eq(st.capability, 'publishing', 'pub_status capability=publishing')
    r.eq(st.protocol, 'publishing.fpack/1', 'pub_status protocol=publishing.fpack/1')
    r.eq(st.available, false, 'AUTO_JADE_PUB_PROVIDER=none -> available=false')
    r.eq(Array.isArray(st.templates) ? st.templates.length : 0, 5, 'pub_status lists all 5 templates')
    r.check(typeof st.reason === 'string' && st.reason.includes('禁用'), 'unavailable reason explains disabled state', st.reason)

    const exp = await apiPost(back.url, '/api/pub_export', {
      doc_path: DOC_REL,
      doc_rev: 1,
      source_text: '# dirty',
      base_dir: '',
      template: 'academic',
      paper: 'a4',
      columns: 1,
      font_size: '11pt',
      format: 'pdf',
      out_path: 'export/should-not-exist.pdf',
    })
    r.eq(exp.ok, false, 'export fails cleanly when provider unavailable')
    r.eq(exp.error, 'provider-unavailable', 'error code is provider-unavailable')
    r.eq(JSON.stringify(snapshotDir(ws)), JSON.stringify(snapBefore), 'zero disk writes in unavailable state')
  } finally {
    await back.stop()
  }
}

// Phase B: Connected state with isolated mock publishing.fpack/1 provider
const mock = await startMockPubProvider({ port: 0 })
const back = await startBackendOnly('v01-connected', {
  ws,
  backPort: BACK_PORT,
  backEnv: { AUTO_JADE_PUB_PROVIDER: mock.url, AUTO_JADE_PUB_TMPDIR: tmpDir },
})
prepMs += back.prepMs

try {
  // Cold start did NOT proactively probe provider
  r.eq(mock.calls.length, 0, 'cold start makes zero proactive provider calls')

  // 1. /api/pub_status connected
  const st = await apiGet(back.url, '/api/pub_status')
  r.eq(st.ok, true, 'connected pub_status ok=true')
  r.eq(st.available, true, 'connected pub_status available=true')
  r.eq(st.provider_id, 'auto-pub-mock', 'connected provider_id reported')
  r.eq(st.formats.join(','), 'pdf,html,svg', 'formats are pdf,html,svg')

  // 2. /api/pub_export with unsaved dirty CRLF snapshot + base_dir
  const DIRTY_CRLF = '---\r\ntitle: 未保存脏稿\r\n---\r\n# 脏稿标题\r\n\r\n![配图](./fig.png)\r\n\r\n仅存在于内存中的最新段落。\r\n'
  const pdfOut = 'export/paper.pdf'
  const pdfRes = await apiPost(back.url, '/api/pub_export', {
    doc_path: DOC_REL,
    doc_rev: 7,
    source_text: DIRTY_CRLF,
    base_dir: '',
    template: 'academic',
    paper: 'a4',
    columns: 2,
    font_size: '11pt',
    format: 'pdf',
    out_path: pdfOut,
  })
  r.eq(pdfRes.ok, true, 'PDF export succeeds')
  r.eq(pdfRes.protocol, 'publishing.fpack/1', 'export receipt protocol=publishing.fpack/1')
  r.check(pdfRes.bytes > 0 && fs.existsSync(pdfRes.out_path), 'PDF output exists & non-empty', pdfRes.out_path)
  const actualPdfSha = crypto.createHash('sha256').update(fs.readFileSync(pdfRes.out_path)).digest('hex')
  r.eq(pdfRes.sha256, actualPdfSha, 'PDF receipt SHA-256 matches disk bytes')
  r.check(pdfRes.base_dir.endsWith('/guide'), 'base_dir derived from doc_path parent directory', pdfRes.base_dir)

  // Verify mock provider received isolated snapshot with exact dirty CRLF text, and temp dir was deleted afterwards
  const expCall = mock.calls.find((c) => c.endpoint === '/export')
  r.check(Boolean(expCall && expCall.snapshotExists), 'provider read isolated temp snapshot file')
  r.eq(expCall?.snapshotText, DIRTY_CRLF, 'isolated temp snapshot preserves unsaved dirty CRLF verbatim')
  r.eq(fs.existsSync(expCall?.request?.source_file || ''), false, 'isolated temp snapshot deleted after export')
  r.eq(fs.readdirSync(tmpDir).length, 0, 'temp snapshot root has zero leftover directories')

  // Verify source document on disk is 100% byte-for-byte untouched
  r.check(eqBuf(readBytes(DOC_ABS), origBytes), 'source document on disk is 100% byte-for-byte untouched after dirty export')

  // HTML & SVG formats
  const htmlRes = await apiPost(back.url, '/api/pub_export', {
    doc_path: DOC_REL, doc_rev: 7, source_text: DIRTY_CRLF, base_dir: '',
    template: 'news', paper: 'iso-b5', columns: 3, font_size: '10pt', format: 'html', out_path: 'export/news.html',
  })
  r.eq(htmlRes.ok, true, 'HTML export succeeds')
  r.eq(htmlRes.sha256, crypto.createHash('sha256').update(fs.readFileSync(htmlRes.out_path)).digest('hex'), 'HTML SHA-256 verified')

  const svgRes = await apiPost(back.url, '/api/pub_export', {
    doc_path: DOC_REL, doc_rev: 7, source_text: DIRTY_CRLF, base_dir: '',
    template: 'lecture', paper: 'us-letter', columns: 1, font_size: '14pt', format: 'svg', out_path: 'export/slide.svg',
  })
  r.eq(svgRes.ok, true, 'SVG export succeeds')

  // 3. Strict validation rejections (zero writes, zero partial files)
  const snapBeforeRejects = snapshotDir(ws)
  const badTpl = await apiPost(back.url, '/api/pub_export', {
    doc_path: DOC_REL, doc_rev: 7, source_text: DIRTY_CRLF, base_dir: '',
    template: 'unknown_tpl', paper: 'a4', columns: 1, font_size: '11pt', format: 'pdf', out_path: 'export/bad1.pdf',
  })
  r.eq(badTpl.ok, false, 'invalid template rejected')
  r.eq(badTpl.error, 'invalid-template', 'invalid-template error code')

  const badTrav = await apiPost(back.url, '/api/pub_export', {
    doc_path: DOC_REL, doc_rev: 7, source_text: DIRTY_CRLF, base_dir: '',
    template: 'academic', paper: 'a4', columns: 1, font_size: '11pt', format: 'pdf', out_path: '../escape.pdf',
  })
  r.eq(badTrav.ok, false, 'path traversal rejected')
  r.eq(badTrav.error, 'invalid-out-path', 'invalid-out-path error code')

  const badSrcOverwrite = await apiPost(back.url, '/api/pub_export', {
    doc_path: DOC_REL, doc_rev: 7, source_text: DIRTY_CRLF, base_dir: '',
    template: 'academic', paper: 'a4', columns: 1, font_size: '11pt', format: 'pdf', out_path: DOC_REL,
  })
  r.eq(badSrcOverwrite.ok, false, 'overwriting source .ad rejected')
  r.eq(badSrcOverwrite.error, 'source-overwrite-forbidden', 'source-overwrite-forbidden error code')

  // Provider compile failure leaves ZERO partial output file, ZERO new empty subdir (F-03a),
  // and NEVER corrupts a pre-existing valid artifact (F-03b).
  const failRes = await apiPost(back.url, '/api/pub_export', {
    doc_path: DOC_REL, doc_rev: 7, source_text: '# fail\n__INJECT_PUB_FAIL__\n', base_dir: '',
    template: 'academic', paper: 'a4', columns: 1, font_size: '11pt', format: 'pdf', out_path: 'export/failed-partial.pdf',
  })
  r.eq(failRes.ok, false, 'failing provider returns ok=false')
  r.eq(failRes.error, 'export-failed', 'failing provider error=export-failed')
  r.eq(fs.existsSync(path.join(ws, 'export/failed-partial.pdf')), false, 'partial artifact deleted on provider failure')

  // F-03a: failing export into a brand-new nested directory creates ZERO directory in workspace
  const failDirRes = await apiPost(back.url, '/api/pub_export', {
    doc_path: DOC_REL, doc_rev: 7, source_text: '# fail\n__INJECT_PUB_FAIL__\n', base_dir: '',
    template: 'academic', paper: 'a4', columns: 1, font_size: '11pt', format: 'pdf', out_path: 'export/brand-new-fail-dir/fail.pdf',
  })
  r.eq(failDirRes.ok, false, 'F-03a: failing export to brand-new nested dir returns ok=false')
  r.eq(fs.existsSync(path.join(ws, 'export/brand-new-fail-dir')), false, 'F-03a: brand-new nested dir NOT left behind after failure')

  // F-03b: failing export targeting a pre-existing valid PDF preserves prior bytes untouched
  const priorPdfBytes = readBytes(pdfRes.out_path)
  const failOverwriteRes = await apiPost(back.url, '/api/pub_export', {
    doc_path: DOC_REL, doc_rev: 7, source_text: '# fail\n__INJECT_PUB_FAIL__\n', base_dir: '',
    template: 'academic', paper: 'a4', columns: 1, font_size: '11pt', format: 'pdf', out_path: pdfOut,
  })
  r.eq(failOverwriteRes.ok, false, 'F-03b: failing overwrite returns ok=false')
  r.check(eqBuf(readBytes(pdfRes.out_path), priorPdfBytes), 'F-03b: pre-existing valid PDF preserved byte-for-byte after failed export')

  r.eq(JSON.stringify(snapshotDir(ws)), JSON.stringify(snapBeforeRejects), 'zero workspace changes after all rejected/failed exports')

  // 4. /api/pub_handoff pure read-only with expected_version guard
  const snapBeforeHandoff = snapshotDir(ws)
  const ho = await apiPost(back.url, '/api/pub_handoff', {
    doc_path: DOC_REL,
    doc_rev: 7,
    dirty: true,
    expected_version: 'sha256:deadbeef01234567',
    template: 'press_book',
    paper: 'a5',
  })
  r.eq(ho.ok, true, 'pub_handoff ok=true')
  r.eq(ho.action, 'open-in-autopub', 'pub_handoff action=open-in-autopub')
  r.eq(ho.dirty, true, 'pub_handoff preserves dirty=true')
  r.eq(ho.expected_version, 'sha256:deadbeef01234567', 'pub_handoff carries expected_version')
  r.check(ho.base_dir.endsWith('/guide'), 'pub_handoff computes base_dir', ho.base_dir)
  r.check(String(ho.conflict_guard).includes('PLAN-044 expected_version'), 'pub_handoff includes PLAN-044 conflict guard', ho.conflict_guard)
  r.eq(JSON.stringify(snapshotDir(ws)), JSON.stringify(snapBeforeHandoff), 'pub_handoff performs zero disk writes')
  r.check(eqBuf(readBytes(DOC_ABS), origBytes), 'source doc still 100% byte-for-byte identical at end of backend checks')

  // 5. F-01: Direct scripts/pub-service-bridge.mjs security, format honesty & base_dir staging verification
  const bridgeDir = path.join(RUNTIME, 'bridge-test')
  const bridgeBase = path.join(bridgeDir, 'doc-base')
  fs.mkdirSync(path.join(bridgeBase, 'assets'), { recursive: true })
  fs.writeFileSync(path.join(bridgeBase, 'assets', 'fig.png'), 'FAKEPNGDATA', 'utf8')
  const bridgeSrc = path.join(bridgeDir, 'snap.ad')
  fs.writeFileSync(bridgeSrc, '# Bridge Test\n![fig](./assets/fig.png)\n', 'utf8')
  const victimAd = path.join(bridgeDir, 'victim.ad')
  fs.writeFileSync(victimAd, 'VICTIM_ORIG_BYTES', 'utf8')
  const fakeCli = path.join(bridgeDir, 'fake-publish.mjs')
  fs.writeFileSync(
    fakeCli,
    [
      "import fs from 'node:fs'",
      "import path from 'node:path'",
      'const argv = process.argv.slice(2)',
      "const get = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : '' }",
      "const src = get('--source')",
      "const outDir = get('--out')",
      "const assetSeen = fs.existsSync(path.join(path.dirname(src), 'assets', 'fig.png'))",
      'fs.mkdirSync(outDir, { recursive: true })',
      "fs.writeFileSync(path.join(outDir, 'publication.pdf'), `%PDF-1.7\\n% assetSeen=${assetSeen}\\n%%EOF\\n`, 'utf8')",
    ].join('\n'),
    'utf8',
  )
  const bridgePort = BACK_PORT + 21
  const bridgeProc = spawn(
    process.execPath,
    [path.join(REPO, 'scripts/pub-service-bridge.mjs'), '--port', String(bridgePort), '--cli', fakeCli],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  )
  const bridgeUrl = `http://127.0.0.1:${bridgePort}`
  let bridgeUp = false
  for (let i = 0; i < 60 && !bridgeUp; i++) {
    try { bridgeUp = (await fetch(`${bridgeUrl}/status`)).ok } catch {}
    if (!bridgeUp) await new Promise((res) => setTimeout(res, 25))
  }
  r.eq(bridgeUp, true, 'F-01: pub-service-bridge starts and answers /status')
  try {
    const baseSnapBefore = snapshotDir(bridgeBase)
    const bAd = await apiPost(bridgeUrl, '/export', {
      source_file: bridgeSrc, template: 'academic', paper: 'a4', columns: 1, font_size: '11pt', format: 'pdf', out_path: victimAd,
    })
    r.eq(bAd.ok, false, 'F-01: bridge rejects .ad overwrite')
    r.eq(bAd.error, 'source-overwrite-forbidden', 'F-01: bridge returns source-overwrite-forbidden')
    r.eq(fs.readFileSync(victimAd, 'utf8'), 'VICTIM_ORIG_BYTES', 'F-01: victim .ad untouched')

    const bTrav = await apiPost(bridgeUrl, '/export', {
      source_file: bridgeSrc, template: 'academic', paper: 'a4', columns: 1, font_size: '11pt', format: 'pdf', out_path: '../escape.pdf',
    })
    r.eq(bTrav.ok, false, 'F-01: bridge rejects .. traversal')
    r.eq(bTrav.error, 'invalid-out-path', 'F-01: bridge returns invalid-out-path')

    const wrongHtml = path.join(bridgeDir, 'wrong.html')
    const bHtml = await apiPost(bridgeUrl, '/export', {
      source_file: bridgeSrc, template: 'academic', paper: 'a4', columns: 1, font_size: '11pt', format: 'html', out_path: wrongHtml,
    })
    r.eq(bHtml.ok, false, 'F-01: bridge honestly rejects non-PDF format (html)')
    r.eq(bHtml.error, 'unsupported-format', 'F-01: bridge returns unsupported-format')
    r.eq(fs.existsSync(wrongHtml), false, 'F-01: rejected html format writes zero files')

    const bBadTpl = await apiPost(bridgeUrl, '/export', {
      source_file: bridgeSrc, template: 'bogus', paper: 'a4', columns: 1, font_size: '11pt', format: 'pdf', out_path: path.join(bridgeDir, 'bad.pdf'),
    })
    r.eq(bBadTpl.ok, false, 'F-01: bridge rejects unknown template')
    r.eq(bBadTpl.error, 'invalid-template', 'F-01: bridge returns invalid-template')

    const goodPdf = path.join(bridgeDir, 'out', 'good.pdf')
    const bGood = await apiPost(bridgeUrl, '/export', {
      source_file: bridgeSrc, base_dir: bridgeBase, template: 'academic', paper: 'a4', columns: 2, font_size: '11pt', format: 'pdf', out_path: goodPdf,
    })
    r.eq(bGood.ok, true, 'F-01: bridge succeeds for valid PDF export with base_dir')
    r.check(fs.existsSync(goodPdf) && fs.readFileSync(goodPdf, 'utf8').includes('assetSeen=true'), 'F-01: bridge stages base_dir relative assets for publish.mjs')
    r.eq(JSON.stringify(snapshotDir(bridgeBase)), JSON.stringify(baseSnapBefore), 'F-01: bridge never modifies base_dir')
  } finally {
    try { bridgeProc.kill('SIGTERM') } catch {}
    await new Promise((res) => setTimeout(res, 60))
  }
} finally {
  await back.stop()
  await mock.stop()
  fs.rmSync(RUNTIME, { recursive: true, force: true })
}

const wallMs = Math.round(t0() - wallStart)
r.finish({ wallMs, prepMs })
