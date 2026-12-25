// PLAN-063 · V-01 / AC-01 (Generated Rust Backend)
// Verifies:
//   - GET  /api/base_query (pure read-only, zero disk writes, full field extraction)
//   - POST /api/base_patch_prop lossless [0, fmEnd) frontmatter edits on .md & .ad:
//       * UTF-8 BOM (EF BB BF) + CRLF + YAML comments + wikilinks + code fence with `---` + trailing blank lines
//       * 100% byte-for-byte identical body slice after closing `---`
//       * Prepending frontmatter on frontmatter-less BOM+CRLF doc keeps body 100% byte-identical
//       * Removing empty property cleanly deletes key while preserving unrelated keys
//       * Stale expected_version strictly rejected with status=conflict & ZERO disk writes
//       * Path traversal, symlink escape, and undecodable non-UTF-8 strictly rejected
//   - GET/POST /api/base_views_{get,set}:
//       * Missing file returns defaults with ZERO writes
//       * Isolated persistence into <user_data_dir>/base-views.json (zero workspace pollution)
//       * Corrupt/truncated JSON safely falls back to defaults with diagnostic flag
import fs from 'node:fs'
import path from 'node:path'
import { eqBuf, HERE, readBytes, recorder, snapshotDir, t0 } from './lib/recorder.mjs'
import { BACK_PORT, startBackendOnly } from './lib/session.mjs'

const r = recorder('063-v01-base-backend-lossless-patch')
const RUNTIME = path.join(HERE, '.runtime', 'v01-backend')
fs.rmSync(RUNTIME, { recursive: true, force: true })

const ws = path.join(RUNTIME, 'ws')
const outsideDir = path.join(RUNTIME, 'outside')
const dataDir = path.join(RUNTIME, 'data')
fs.mkdirSync(path.join(ws, 'arch'), { recursive: true })
fs.mkdirSync(path.join(ws, 'notes'), { recursive: true })
fs.mkdirSync(outsideDir, { recursive: true })
fs.mkdirSync(dataDir, { recursive: true })

const BOM = Buffer.from([0xef, 0xbb, 0xbf])

// Fixture 1: .md with UTF-8 BOM + CRLF + YAML comments + wikilinks + fenced code block containing `---` + trailing blank lines
const bomCrlfFm = [
  '---',
  '# keep top comment',
  'author: zpm',
  'title: 核心协议',
  'status: 待办',
  'priority: P1',
  'tags: [核心, 架构]',
  '# keep bottom comment',
  '---',
].join('\r\n') + '\r\n'

const bomCrlfBodyStr = [
  '# 核心协议',
  '',
  '参见 [[架构说明]] 与 **无损规范**。',
  '',
  '```yaml',
  '---',
  'inside_fence: must_not_be_touched',
  '---',
  '```',
  '',
  '末尾保留三个空行：',
  '',
  '',
  '',
].join('\r\n')

const bomCrlfBodyBytes = Buffer.from(bomCrlfBodyStr, 'utf8')
fs.writeFileSync(
  path.join(ws, 'arch/bom-crlf.md'),
  Buffer.concat([BOM, Buffer.from(bomCrlfFm, 'utf8'), bomCrlfBodyBytes]),
)

// Fixture 2: .ad with LF + block-list tags + custom_props
const adFm = [
  '---',
  'title: 状态引擎',
  'status: 进行中',
  'priority: P0',
  'owner: alice',
  'tags:',
  '  - 内核',
  '  - 同步',
  '---',
].join('\n') + '\n'

const adBodyStr = [
  '# 状态引擎',
  '',
  '关联 [[核心协议]]，确保逐字节恒等。',
  '',
].join('\n')
const adBodyBytes = Buffer.from(adBodyStr, 'utf8')
fs.writeFileSync(path.join(ws, 'notes/design.ad'), Buffer.concat([Buffer.from(adFm, 'utf8'), adBodyBytes]))

// Fixture 3: BOM + CRLF with NO frontmatter
const plainBodyStr = '# 无头部文档\r\n\r\n这里是正文，保留 CRLF 与尾行。\r\n\r\n'
const plainBodyBytes = Buffer.from(plainBodyStr, 'utf8')
fs.writeFileSync(path.join(ws, 'plain-no-fm.md'), Buffer.concat([BOM, plainBodyBytes]))

// Fixture 4: undecodable non-UTF-8 file
const badUtf8Bytes = Buffer.from([0xff, 0xfe, 0x00, 0x01, 0x80, 0x81])
fs.writeFileSync(path.join(ws, 'bad-utf8.md'), badUtf8Bytes)

// Fixture 5: outside file + symlink inside workspace
const outsideFile = path.join(outsideDir, 'secret.md')
const outsideOrig = Buffer.from('---\nstatus: secret\n---\nDO NOT TOUCH\n', 'utf8')
fs.writeFileSync(outsideFile, outsideOrig)
fs.symlinkSync(outsideFile, path.join(ws, 'link-escape.md'))

function splitAfterClosingDelimBytes(buf, eolStr) {
  const startOffset = buf.subarray(0, 3).equals(BOM) ? 3 : 0
  const openToken = Buffer.from(`---${eolStr}`, 'utf8')
  const closeToken = Buffer.from(`${eolStr}---${eolStr}`, 'utf8')
  if (!buf.subarray(startOffset, startOffset + openToken.length).equals(openToken)) {
    return null
  }
  const idx = buf.indexOf(closeToken, startOffset + openToken.length - eolStr.length)
  if (idx < 0) return null
  return {
    hasBom: startOffset === 3,
    fmBytes: buf.subarray(startOffset + openToken.length, idx),
    bodyBytes: buf.subarray(idx + closeToken.length),
  }
}

async function apiGet(baseUrl, ep) {
  const res = await fetch(`${baseUrl}${ep}`)
  const outer = JSON.parse(await res.text())
  return typeof outer === 'string' ? JSON.parse(outer) : outer
}

async function apiPost(baseUrl, ep, payload) {
  const res = await fetch(`${baseUrl}${ep}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const outer = JSON.parse(await res.text())
  return typeof outer === 'string' ? JSON.parse(outer) : outer
}

const wallStart = t0()
let prepMs = 0

const sess = await startBackendOnly('v01', {
  ws,
  backCwd: RUNTIME,
  backPort: BACK_PORT,
  backEnv: { AUTO_JADE_DATA_DIR: dataDir },
})
prepMs += sess.prepMs

try {
  // 1. GET /api/base_query is strictly read-only
  const snapBeforeQuery = snapshotDir(ws)
  const q1 = await apiGet(sess.baseUrl, '/api/base_query')
  const snapAfterQuery = snapshotDir(ws)

  r.eq(q1.ok, true, 'base_query returns ok=true')
  r.eq(JSON.stringify(snapAfterQuery), JSON.stringify(snapBeforeQuery), 'base_query performs ZERO disk writes')
  const bomItem = q1.items.find((x) => x.path === 'arch/bom-crlf.md')
  const adItem = q1.items.find((x) => x.path === 'notes/design.ad')
  const plainItem = q1.items.find((x) => x.path === 'plain-no-fm.md')

  r.check(Boolean(bomItem), 'base_query finds arch/bom-crlf.md')
  r.eq(bomItem.title, '核心协议', 'extracts YAML title')
  r.eq(bomItem.status, '待办', 'extracts YAML status')
  r.eq(bomItem.priority, 'P1', 'extracts YAML priority')
  r.eq(bomItem.tags.join(','), '核心,架构', 'extracts inline YAML flow array tags')
  r.eq(bomItem.folder, 'arch', 'extracts folder')
  r.eq(bomItem.fmt, 'md', 'extracts fmt=md')
  r.check(bomItem.expected_version.length > 8, 'returns non-empty PLAN-044 expected_version', bomItem.expected_version)
  r.eq(bomItem.custom_props?.author, 'zpm', 'extracts custom_props.author')
  r.check(bomItem.excerpt.includes('架构说明'), 'extracts stripped body excerpt', bomItem.excerpt)

  r.check(Boolean(adItem), 'base_query finds notes/design.ad')
  r.eq(adItem.tags.join(','), '内核,同步', 'extracts YAML block-list tags')
  r.eq(adItem.custom_props?.owner, 'alice', 'extracts custom_props.owner')

  r.check(Boolean(plainItem), 'base_query finds plain-no-fm.md')
  r.eq(plainItem.has_frontmatter, false, 'plain-no-fm.md has_frontmatter=false')
  r.eq(plainItem.title, '无头部文档', 'plain-no-fm.md falls back to H1 title')

  // 2. Patch BOM+CRLF .md: status, priority, tags, title -> verify BOM, CRLF, comments, and EXACT body bytes!
  const p1 = await apiPost(sess.baseUrl, '/api/base_patch_prop', {
    path: 'arch/bom-crlf.md',
    expected_version: bomItem.expected_version,
    key: 'status',
    value: '进行中',
  })
  r.eq(p1.ok, true, 'patch status on BOM+CRLF .md succeeds')
  r.eq(p1.status, 'saved', 'patch returns status=saved')
  r.check(p1.expected_version !== bomItem.expected_version, 'expected_version advances after save')

  const p2 = await apiPost(sess.baseUrl, '/api/base_patch_prop', {
    path: 'arch/bom-crlf.md',
    expected_version: p1.expected_version,
    key: 'priority',
    value: 'P0',
  })
  const p3 = await apiPost(sess.baseUrl, '/api/base_patch_prop', {
    path: 'arch/bom-crlf.md',
    expected_version: p2.expected_version,
    key: 'tags',
    value: '核心,发布',
  })
  const p4 = await apiPost(sess.baseUrl, '/api/base_patch_prop', {
    path: 'arch/bom-crlf.md',
    expected_version: p3.expected_version,
    key: 'title',
    value: '核心协议 v2',
  })
  r.eq(p4.ok, true, 'sequential patches on BOM+CRLF .md all succeed')

  const diskBomBuf = readBytes(path.join(ws, 'arch/bom-crlf.md'))
  const parsedBom = splitAfterClosingDelimBytes(diskBomBuf, '\r\n')
  r.check(Boolean(parsedBom) && parsedBom.hasBom, 'UTF-8 BOM (EF BB BF) preserved byte-for-byte')
  const fmText = parsedBom.fmBytes.toString('utf8')
  r.check(fmText.includes('# keep top comment') && fmText.includes('# keep bottom comment'), 'YAML comments preserved verbatim', fmText)
  r.check(fmText.includes('author: zpm'), 'unrelated YAML key author preserved', fmText)
  r.check(!fmText.replace(/\r\n/g, '').includes('\n'), 'CRLF line endings preserved with zero bare LF in frontmatter')
  r.check(eqBuf(parsedBom.bodyBytes, bomCrlfBodyBytes), 'BOM+CRLF .md body after closing --- is 100% BYTE-FOR-BYTE IDENTICAL')

  // 3. Patch LF .ad: remove priority (empty value) & update status -> verify exact body bytes
  const pa1 = await apiPost(sess.baseUrl, '/api/base_patch_prop', {
    path: 'notes/design.ad',
    expected_version: adItem.expected_version,
    key: 'priority',
    value: '',
  })
  const pa2 = await apiPost(sess.baseUrl, '/api/base_patch_prop', {
    path: 'notes/design.ad',
    expected_version: pa1.expected_version,
    key: 'status',
    value: '已完成',
  })
  r.eq(pa2.ok, true, 'clearing priority and updating status on .ad succeeds')
  r.eq(pa2.item.priority, '', 'cleared priority is empty')
  r.eq(pa2.item.status, '已完成', 'updated status is 已完成')
  const diskAdBuf = readBytes(path.join(ws, 'notes/design.ad'))
  const parsedAd = splitAfterClosingDelimBytes(diskAdBuf, '\n')
  r.check(Boolean(parsedAd) && eqBuf(parsedAd.bodyBytes, adBodyBytes), '.ad body after closing --- is 100% BYTE-FOR-BYTE IDENTICAL')
  r.check(parsedAd.fmBytes.toString('utf8').includes('owner: alice') && !parsedAd.fmBytes.toString('utf8').includes('priority:'), '.ad preserves owner and removes priority key')

  // 4. Prepend frontmatter on frontmatter-less BOM+CRLF doc -> body 100% byte-identical
  const pp1 = await apiPost(sess.baseUrl, '/api/base_patch_prop', {
    path: 'plain-no-fm.md',
    expected_version: plainItem.expected_version,
    key: 'status',
    value: '待办',
  })
  r.eq(pp1.ok, true, 'prepending frontmatter on frontmatter-less BOM+CRLF doc succeeds')
  const diskPlainBuf = readBytes(path.join(ws, 'plain-no-fm.md'))
  const parsedPlain = splitAfterClosingDelimBytes(diskPlainBuf, '\r\n')
  r.check(Boolean(parsedPlain) && parsedPlain.hasBom, 'prepended doc keeps leading BOM and CRLF')
  r.check(eqBuf(parsedPlain.bodyBytes, plainBodyBytes), 'frontmatter-less doc body is 100% BYTE-FOR-BYTE IDENTICAL after prepend')

  // 5. Stale expected_version rejection -> ZERO disk writes
  const beforeConflictBuf = readBytes(path.join(ws, 'arch/bom-crlf.md'))
  const pStale = await apiPost(sess.baseUrl, '/api/base_patch_prop', {
    path: 'arch/bom-crlf.md',
    expected_version: bomItem.expected_version, // stale!
    key: 'status',
    value: '已完成',
  })
  r.eq(pStale.ok, false, 'stale expected_version rejected with ok=false')
  r.eq(pStale.status, 'conflict', 'stale expected_version returns status=conflict')
  r.check(eqBuf(readBytes(path.join(ws, 'arch/bom-crlf.md')), beforeConflictBuf), 'conflict causes ZERO disk writes')

  // 6. Traversal, symlink, and non-UTF-8 rejection
  const pTrav = await apiPost(sess.baseUrl, '/api/base_patch_prop', {
    path: '../outside/secret.md',
    expected_version: 'any',
    key: 'status',
    value: 'hacked',
  })
  r.eq(pTrav.ok, false, 'path traversal rejected')

  const pSym = await apiPost(sess.baseUrl, '/api/base_patch_prop', {
    path: 'link-escape.md',
    expected_version: 'any',
    key: 'status',
    value: 'hacked',
  })
  r.eq(pSym.ok, false, 'symlink escape rejected')
  r.check(eqBuf(readBytes(outsideFile), outsideOrig), 'outside symlink target untouched')

  const pBadUtf = await apiPost(sess.baseUrl, '/api/base_patch_prop', {
    path: 'bad-utf8.md',
    expected_version: 'any',
    key: 'status',
    value: '待办',
  })
  r.eq(pBadUtf.ok, false, 'non-UTF-8 binary doc rejected')
  r.check(eqBuf(readBytes(path.join(ws, 'bad-utf8.md')), badUtf8Bytes), 'non-UTF-8 file bytes untouched')

  // 7. Isolated base-views.json persistence & corrupt JSON fallback
  const viewsFile = path.join(dataDir, 'base-views.json')
  r.eq(fs.existsSync(viewsFile), false, 'base-views.json does not exist before first get')
  const vg0 = await apiGet(sess.baseUrl, '/api/base_views_get')
  r.eq(vg0.ok, true, 'base_views_get missing returns ok=true')
  r.eq(vg0.source, 'default', 'base_views_get missing returns source=default')
  r.eq(vg0.view_mode, 'table', 'default view_mode is table')
  r.eq(fs.existsSync(viewsFile), false, 'base_views_get missing performs ZERO disk writes')

  const wsSnapBeforeViews = snapshotDir(ws)
  const vs1 = await apiPost(sess.baseUrl, '/api/base_views_set', {
    view_mode: 'kanban',
    folder: 'arch',
    status: '进行中',
    tag: '核心',
    search: '协议',
    sort_by: 'priority',
    sort_dir: 'desc',
  })
  r.eq(vs1.ok, true, 'base_views_set succeeds')
  r.eq(fs.existsSync(viewsFile), true, 'base-views.json persisted in isolated user_data_dir')
  r.eq(JSON.stringify(snapshotDir(ws)), JSON.stringify(wsSnapBeforeViews), 'base_views_set never writes into workspace')

  const vg1 = await apiGet(sess.baseUrl, '/api/base_views_get')
  r.eq(vg1.source, 'disk', 'base_views_get reads back from disk')
  r.eq(vg1.view_mode, 'kanban', 'persisted view_mode=kanban round-trips')
  r.eq(vg1.folder, 'arch', 'persisted folder=arch round-trips')
  r.eq(vg1.sort_by, 'priority', 'persisted sort_by=priority round-trips')
  r.eq(vg1.sort_dir, 'desc', 'persisted sort_dir=desc round-trips')

  // Corrupt JSON fallback
  fs.writeFileSync(viewsFile, '{"version": 1, "view_mode": "kanban", BROKEN', 'utf8')
  const vgCorrupt = await apiGet(sess.baseUrl, '/api/base_views_get')
  r.eq(vgCorrupt.ok, true, 'corrupt base-views.json falls back cleanly with ok=true')
  r.eq(vgCorrupt.source, 'fallback-corrupt', 'corrupt base-views.json reports source=fallback-corrupt')
  r.eq(vgCorrupt.corrupt, true, 'corrupt flag is true')
  r.eq(vgCorrupt.view_mode, 'table', 'corrupt fallback restores default view_mode=table')
} finally {
  await sess.stop()
  r.finish({ wallMs: Math.round(t0() - wallStart), prepMs })
}
