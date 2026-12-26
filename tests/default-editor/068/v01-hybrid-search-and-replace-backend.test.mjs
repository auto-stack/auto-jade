// tests/default-editor/068/v01-hybrid-search-and-replace-backend.test.mjs
// V-01/AC-01: Backend contract verification for PLAN-068:
//   1. POST /api/hybrid_search — BM25 multi-field weighting (title/H1 3.0x > tags 2.2x > body 1.0x),
//      CJK single/bigram + ASCII tokenization, all 9 structured operators (path:/tag:/status:/priority:/
//      ext:/has:tasks/has:links/-exclude/"phrase"), sort modes, UTF-8 byte-exact snippets, zero disk writes.
//   2. POST /api/workspace_replace_plan — pure read-only zero writes, scope filtering, skip_fm_and_code
//      (strictly skipping BOM+CRLF YAML frontmatter and ``` / ~~~ fenced code blocks), case sensitivity.
//   3. POST /api/workspace_replace_commit — 4-layer safety: byte-lossless BOM+CRLF replace, stale
//      expected_version ("conflict"), drifted expected_match / mid-UTF-8 / overlap ("mismatch"),
//      symlink / traversal ("invalid") all refused with ZERO disk writes.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { eqBuf, readBytes, recorder, snapshotDir, t0 } from './lib/recorder.mjs'
import { startBackendOnly } from './lib/session.mjs'

const CASE_ID = '068-v01-hybrid-search-and-replace-backend'
const r = recorder(CASE_ID)

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jade068-v01-'))
const ws = path.join(tmpRoot, 'ws')
const outside = path.join(tmpRoot, 'outside')
fs.mkdirSync(path.join(ws, 'notes'), { recursive: true })
fs.mkdirSync(path.join(ws, 'archive'), { recursive: true })
fs.mkdirSync(path.join(ws, '.auto-jade'), { recursive: true })
fs.mkdirSync(outside, { recursive: true })

// Doc 1: Title/H1 match (3.0x weight), status: done, priority: high, has:tasks, has:links, ext: ad
fs.writeFileSync(
  path.join(ws, 'notes', 'bm25-title.ad'),
  [
    '---',
    'title: 混合检索引擎架构',
    'status: done',
    'priority: high',
    'tags:',
    '  - 架构',
    '  - SearchCore',
    '---',
    '',
    '# 混合检索引擎架构',
    '',
    '- [ ] 优化 BM25 评分与字段加权',
    '参考 [[系统概览]] 获取整体拓扑。',
    '本文介绍核心索引结构。',
    '',
  ].join('\n'),
  'utf8',
)

// Doc 2: Tag match (2.2x weight), status: active, priority: medium, inline #tag, has:links
fs.writeFileSync(
  path.join(ws, 'notes', 'bm25-tag.ad'),
  [
    '---',
    'title: 索引性能调优',
    'status: active',
    'priority: medium',
    'tags:',
    '  - 混合检索',
    '  - 性能',
    '---',
    '',
    '# 索引性能调优',
    '',
    '记录吞吐与延迟指标，附带行内标签 #核心调优 与 [[bm25-title]]。',
    '支持 SearchCore 增量更新与精确短语验证。',
    '',
  ].join('\n'),
  'utf8',
)

// Doc 3: Body-only match (1.0x weight), ext: md, exact phrase + exclusion keyword
fs.writeFileSync(
  path.join(ws, 'notes', 'bm25-body-only.md'),
  [
    '---',
    'title: 随笔备忘',
    'status: draft',
    'priority: low',
    'tags:',
    '  - 随笔',
    '---',
    '',
    '# 随笔备忘',
    '',
    '正文里顺带提到混合检索与精确短语测试样本以及排除关键词。',
    '另外包含普通文本，没有双链也没有任务项。',
    '',
  ].join('\n'),
  'utf8',
)

// Doc 4: UTF-8 BOM + CRLF document testing skip_fm_and_code (FM + ``` + ~~~) & byte-lossless replace
const bomBuf = Buffer.from([0xef, 0xbb, 0xbf])
const legacyCrlf = [
  '---',
  'title: 旧版协议迁移',
  'status: archived',
  'priority: low',
  'summary: LegacyAPI in frontmatter must never be touched',
  'tags:',
  '  - legacy',
  '---',
  '',
  '# 旧版协议迁移',
  '',
  '服务入口仍调用 LegacyAPI 与 legacyapi 处理旧请求。',
  '```ts',
  'const keepCode1 = "LegacyAPI";',
  '```',
  '~~~',
  'LegacyAPI inside tilde fence',
  '~~~',
  '中文混排收尾 LegacyAPI 结束。',
  '',
].join('\r\n')
const legacyPath = path.join(ws, 'archive', 'legacy.ad')
const legacyOrigBuf = Buffer.concat([bomBuf, Buffer.from(legacyCrlf, 'utf8')])
fs.writeFileSync(legacyPath, legacyOrigBuf)

// Doc 5: Clean doc for mixed batch & case-sensitive replace
const cleanPath = path.join(ws, 'notes', 'clean-target.md')
const cleanOrigText = [
  '---',
  'title: 干净目标文档',
  'status: active',
  'tags: [重构]',
  '---',
  '',
  '保留前文，替换目标 LegacyAPI 一次，保留 `其它`。',
  '',
].join('\n')
fs.writeFileSync(cleanPath, cleanOrigText, 'utf8')

// Hidden dotdir, binary non-UTF-8, and symlink (all must be excluded from scan and rejected by commit)
fs.writeFileSync(path.join(ws, '.auto-jade', 'secret.ad'), '混合检索 LegacyAPI\n', 'utf8')
fs.writeFileSync(path.join(ws, 'binary.md'), Buffer.from([0xff, 0xfe, 0x00, 0x80, 0x81]))
const outsideDoc = path.join(outside, 'outside.ad')
const outsideOrigBuf = Buffer.from('混合检索 LegacyAPI outside secret\n', 'utf8')
fs.writeFileSync(outsideDoc, outsideOrigBuf)
let symlinkCreated = false
try {
  fs.symlinkSync(outsideDoc, path.join(ws, 'evil-link.ad'))
  symlinkCreated = true
} catch {}

async function postJson(baseUrl, ep, payload) {
  const res = await fetch(`${baseUrl}${ep}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const txt = await res.text()
  let parsed = JSON.parse(txt)
  if (typeof parsed === 'string') parsed = JSON.parse(parsed)
  return parsed
}

const session = await startBackendOnly('v01', { ws })
const start = t0()

try {
  const snap0 = snapshotDir(ws)

  // 1. BM25 multi-field ranking (CJK): title (3.0x) > tag (2.2x) > body-only (1.0x)
  const sCjk = await postJson(session.baseUrl, '/api/hybrid_search', {
    query: '混合检索',
    sort_by: 'score',
    limit: 50,
  })
  r.eq(sCjk?.ok, true, 'hybrid_search CJK: ok === true')
  r.eq(sCjk?.total_docs, 5, 'hybrid_search: scans exactly 5 valid docs (excludes dotdir, binary, symlink)')
  r.check((sCjk?.items?.length ?? 0) >= 3, 'hybrid_search CJK: matched >= 3 docs', sCjk?.items?.map((x) => x.path))
  r.eq(sCjk?.items?.[0]?.path, 'notes/bm25-title.ad', 'BM25 ranking: title/H1 (3.0x) ranks #1')
  r.eq(sCjk?.items?.[1]?.path, 'notes/bm25-tag.ad', 'BM25 ranking: tag (2.2x) ranks #2')
  r.eq(sCjk?.items?.[2]?.path, 'notes/bm25-body-only.md', 'BM25 ranking: body-only (1.0x) ranks #3')
  r.check(
    sCjk.items[0].score > sCjk.items[1].score && sCjk.items[1].score > sCjk.items[2].score,
    'BM25 scores strictly ordered: title > tag > body',
    sCjk.items.slice(0, 3).map((x) => ({ p: x.path, s: x.score })),
  )

  // Verify UTF-8 byte-exact match snippet on body-only doc
  const bodyHit = sCjk.items[2].matches?.[0]
  r.check(Boolean(bodyHit && bodyHit.line > 0 && bodyHit.byte_end > bodyHit.byte_start), 'hybrid_search: returns byte-exact hit span', bodyHit)
  const bodyBuf = readBytes(path.join(ws, 'notes', 'bm25-body-only.md'))
  r.eq(
    bodyBuf.subarray(bodyHit.byte_start, bodyHit.byte_end).toString('utf8'),
    bodyHit.match_text,
    'hybrid_search: UTF-8 byte slice matches match_text verbatim',
  )

  // 2. ASCII case-insensitive tokenization
  const sAscii = await postJson(session.baseUrl, '/api/hybrid_search', {
    query: 'searchcore',
    sort_by: 'score',
    limit: 50,
  })
  r.eq(sAscii?.items?.length, 2, 'hybrid_search ASCII: case-insensitive token matches 2 docs')
  r.eq(sAscii?.items?.[0]?.path, 'notes/bm25-title.ad', 'hybrid_search ASCII: tag-boosted SearchCore ranks #1')

  // 3. All 9 structured operators
  const opPath = await postJson(session.baseUrl, '/api/hybrid_search', { query: 'path:archive/', sort_by: 'path', limit: 50 })
  r.eq(opPath?.items?.map((x) => x.path).join(','), 'archive/legacy.ad', 'operator path: filters workspace path prefix')

  const opTag = await postJson(session.baseUrl, '/api/hybrid_search', { query: 'tag:#核心调优', sort_by: 'score', limit: 50 })
  r.eq(opTag?.items?.map((x) => x.path).join(','), 'notes/bm25-tag.ad', 'operator tag: matches inline #tag and strips leading #')

  const opStatus = await postJson(session.baseUrl, '/api/hybrid_search', { query: 'status:DONE', sort_by: 'score', limit: 50 })
  r.eq(opStatus?.items?.map((x) => x.path).join(','), 'notes/bm25-title.ad', 'operator status: case-insensitive frontmatter match')

  const opPriority = await postJson(session.baseUrl, '/api/hybrid_search', { query: 'priority:medium', sort_by: 'score', limit: 50 })
  r.eq(opPriority?.items?.map((x) => x.path).join(','), 'notes/bm25-tag.ad', 'operator priority: frontmatter match')

  const opExt = await postJson(session.baseUrl, '/api/hybrid_search', { query: 'ext:md', sort_by: 'path', limit: 50 })
  r.eq(opExt?.items?.map((x) => x.path).join(','), 'notes/bm25-body-only.md,notes/clean-target.md', 'operator ext:md matches only .md docs')

  const opTasks = await postJson(session.baseUrl, '/api/hybrid_search', { query: 'has:tasks', sort_by: 'score', limit: 50 })
  r.eq(opTasks?.items?.map((x) => x.path).join(','), 'notes/bm25-title.ad', 'operator has:tasks matches docs with task list items')

  const opLinks = await postJson(session.baseUrl, '/api/hybrid_search', { query: 'has:links', sort_by: 'path', limit: 50 })
  r.eq(opLinks?.items?.map((x) => x.path).join(','), 'notes/bm25-tag.ad,notes/bm25-title.ad', 'operator has:links matches docs with [[wikilinks]]')

  const opExclude = await postJson(session.baseUrl, '/api/hybrid_search', { query: '混合检索 -排除关键词', sort_by: 'path', limit: 50 })
  r.eq(opExclude?.items?.map((x) => x.path).join(','), 'notes/bm25-tag.ad,notes/bm25-title.ad', 'operator -exclude drops excluded doc')

  const opPhrase = await postJson(session.baseUrl, '/api/hybrid_search', { query: '"精确短语测试样本"', sort_by: 'score', limit: 50 })
  r.eq(opPhrase?.items?.map((x) => x.path).join(','), 'notes/bm25-body-only.md', 'operator "exact phrase" matches exact substring')
  r.check((opPhrase?.items?.[0]?.score ?? 0) >= 2.5, 'exact phrase receives >= +2.5 bonus', opPhrase?.items?.[0]?.score)

  // Sort by title
  const sTitle = await postJson(session.baseUrl, '/api/hybrid_search', { query: 'ext:ad', sort_by: 'title', limit: 2 })
  r.eq(sTitle?.items?.length, 2, 'hybrid_search limit clamps emitted items')

  // Verify ZERO disk writes after all hybrid_search calls
  r.eq(snapshotDir(ws), snap0, 'hybrid_search: ZERO disk writes across all queries')

  // 4. POST /api/workspace_replace_plan (read-only, skip_fm_and_code = true vs false, case_sensitive)
  const planSkipCi = await postJson(session.baseUrl, '/api/workspace_replace_plan', {
    query: 'path:archive/',
    find: 'LegacyAPI',
    replace: 'UnifiedAPI',
    case_sensitive: false,
    skip_fm_and_code: true,
  })
  r.eq(planSkipCi?.ok, true, 'workspace_replace_plan (skip_fm_and_code=true, ci): ok')
  r.eq(planSkipCi?.total_files, 1, 'plan scoped to path:archive/ matches 1 file')
  r.eq(planSkipCi?.total_matches, 3, 'skip_fm_and_code=true skips FM + ``` + ~~~ fences, leaving exactly 3 body matches')
  const legacyPlan = planSkipCi.files[0]
  r.check(Boolean(legacyPlan?.expected_version), 'plan attaches PLAN-044 expected_version')
  r.eq(
    legacyPlan.matches.map((m) => m.expected_match).join(','),
    'LegacyAPI,legacyapi,LegacyAPI',
    'plan captures exact original-case expected_match for each byte span',
  )
  // Verify exact UTF-8 byte offsets against raw BOM+CRLF buffer
  for (const m of legacyPlan.matches) {
    r.eq(
      legacyOrigBuf.subarray(m.byte_start, m.byte_end).toString('utf8'),
      m.expected_match,
      `plan span [${m.byte_start}..${m.byte_end}) matches raw BOM+CRLF bytes verbatim`,
    )
  }

  const planCaseSens = await postJson(session.baseUrl, '/api/workspace_replace_plan', {
    query: 'path:archive/',
    find: 'LegacyAPI',
    replace: 'UnifiedAPI',
    case_sensitive: true,
    skip_fm_and_code: true,
  })
  r.eq(planCaseSens?.total_matches, 2, 'case_sensitive=true skips lowercase legacyapi (2 matches)')

  const planIncludeAll = await postJson(session.baseUrl, '/api/workspace_replace_plan', {
    query: 'path:archive/',
    find: 'LegacyAPI',
    replace: 'UnifiedAPI',
    case_sensitive: true,
    skip_fm_and_code: false,
  })
  r.eq(planIncludeAll?.total_matches, 5, 'skip_fm_and_code=false includes FM + ``` + ~~~ occurrences (5 matches)')

  // Verify ZERO disk writes after all replace_plan calls
  r.eq(snapshotDir(ws), snap0, 'workspace_replace_plan: ZERO disk writes')

  // 5. POST /api/workspace_replace_commit safety refusals (all ZERO writes)
  const badVerCommit = await postJson(session.baseUrl, '/api/workspace_replace_commit', {
    replace: 'UnifiedAPI',
    files_json: JSON.stringify([
      {
        path: 'archive/legacy.ad',
        expected_version: 'stale-version-000',
        spans: legacyPlan.matches.map((m) => ({
          byte_start: m.byte_start,
          byte_end: m.byte_end,
          expected_match: m.expected_match,
        })),
      },
    ]),
  })
  r.eq(badVerCommit?.results?.[0]?.status, 'conflict', 'stale expected_version -> status "conflict"')
  r.check(eqBuf(readBytes(legacyPath), legacyOrigBuf), 'stale expected_version -> ZERO disk writes')

  const badMatchCommit = await postJson(session.baseUrl, '/api/workspace_replace_commit', {
    replace: 'UnifiedAPI',
    files_json: JSON.stringify([
      {
        path: 'archive/legacy.ad',
        expected_version: legacyPlan.expected_version,
        spans: [{ byte_start: legacyPlan.matches[0].byte_start, byte_end: legacyPlan.matches[0].byte_end, expected_match: 'DriftedXX' }],
      },
    ]),
  })
  r.eq(badMatchCommit?.results?.[0]?.status, 'mismatch', 'drifted expected_match -> status "mismatch"')
  r.check(eqBuf(readBytes(legacyPath), legacyOrigBuf), 'drifted expected_match -> ZERO disk writes')

  // Mid-UTF-8 byte offset inside 3-byte CJK character ("旧" right after "title: " in BOM+CRLF file)
  const midUtf8Idx = legacyOrigBuf.indexOf(Buffer.from('旧', 'utf8')) + 1
  const badUtf8Commit = await postJson(session.baseUrl, '/api/workspace_replace_commit', {
    replace: 'X',
    files_json: JSON.stringify([
      {
        path: 'archive/legacy.ad',
        expected_version: legacyPlan.expected_version,
        spans: [{ byte_start: midUtf8Idx, byte_end: midUtf8Idx + 2, expected_match: 'ab' }],
      },
    ]),
  })
  r.eq(badUtf8Commit?.results?.[0]?.status, 'mismatch', 'mid-UTF-8 byte offset -> status "mismatch"')
  r.check(eqBuf(readBytes(legacyPath), legacyOrigBuf), 'mid-UTF-8 byte offset -> ZERO disk writes')

  // Symlink & traversal refusal
  const badPathFiles = [{ path: '../outside/outside.ad', expected_version: 'v1', spans: [{ byte_start: 0, byte_end: 3, expected_match: 'foo' }] }]
  if (symlinkCreated) {
    badPathFiles.push({ path: 'evil-link.ad', expected_version: 'v1', spans: [{ byte_start: 0, byte_end: 3, expected_match: 'foo' }] })
  }
  const badPathCommit = await postJson(session.baseUrl, '/api/workspace_replace_commit', {
    replace: 'HACKED',
    files_json: JSON.stringify(badPathFiles),
  })
  r.eq(badPathCommit?.applied_files, 0, 'traversal & symlink commit applies 0 files')
  r.check(badPathCommit?.results?.every((x) => x.status === 'invalid'), 'traversal & symlink -> status "invalid"')
  r.check(eqBuf(readBytes(outsideDoc), outsideOrigBuf), 'outside symlink target -> ZERO disk writes')

  // 6. Valid commit on BOM+CRLF legacy.ad + mixed stale conflict file in same batch
  const fullPlan = await postJson(session.baseUrl, '/api/workspace_replace_plan', {
    query: '',
    find: 'LegacyAPI',
    replace: 'UnifiedAPI',
    case_sensitive: false,
    skip_fm_and_code: true,
  })
  const cleanPlan = fullPlan.files.find((f) => f.path === 'notes/clean-target.md')
  r.check(Boolean(cleanPlan), 'full plan includes notes/clean-target.md')

  const mixedCommit = await postJson(session.baseUrl, '/api/workspace_replace_commit', {
    replace: 'UnifiedAPI',
    files_json: JSON.stringify([
      {
        path: legacyPlan.path,
        expected_version: legacyPlan.expected_version,
        spans: legacyPlan.matches.map((m) => ({
          byte_start: m.byte_start,
          byte_end: m.byte_end,
          expected_match: m.expected_match,
        })),
      },
      {
        path: cleanPlan.path,
        expected_version: 'wrong-ver-skip-me',
        spans: cleanPlan.matches.map((m) => ({
          byte_start: m.byte_start,
          byte_end: m.byte_end,
          expected_match: m.expected_match,
        })),
      },
    ]),
  })
  r.eq(mixedCommit?.ok, true, 'mixed batch commit: ok === true')
  r.eq(mixedCommit?.applied_files, 1, 'mixed batch: applied 1 valid file')
  r.eq(mixedCommit?.applied_matches, 3, 'mixed batch: applied 3 matches')
  r.eq(mixedCommit?.skipped_files, 1, 'mixed batch: skipped 1 stale file')

  // Verify 100% byte-for-byte expected output on BOM+CRLF file (BOM, CRLF, FM, fences untouched!)
  const expectedLegacyCrlf = [
    '---',
    'title: 旧版协议迁移',
    'status: archived',
    'priority: low',
    'summary: LegacyAPI in frontmatter must never be touched',
    'tags:',
    '  - legacy',
    '---',
    '',
    '# 旧版协议迁移',
    '',
    '服务入口仍调用 UnifiedAPI 与 UnifiedAPI 处理旧请求。',
    '```ts',
    'const keepCode1 = "LegacyAPI";',
    '```',
    '~~~',
    'LegacyAPI inside tilde fence',
    '~~~',
    '中文混排收尾 UnifiedAPI 结束。',
    '',
  ].join('\r\n')
  const expectedLegacyBuf = Buffer.concat([bomBuf, Buffer.from(expectedLegacyCrlf, 'utf8')])
  const afterLegacyBuf = readBytes(legacyPath)
  r.check(eqBuf(afterLegacyBuf, expectedLegacyBuf), 'commit preserves BOM + CRLF + FM + ```/~~~ fences 100% byte-for-byte identically')
  r.eq(fs.readFileSync(cleanPath, 'utf8'), cleanOrigText, 'skipped stale file in mixed batch has ZERO disk writes')
} finally {
  await session.stop()
  fs.rmSync(tmpRoot, { recursive: true, force: true })
}

const out = r.done(Math.round(t0() - start))
if (!out.ok) process.exit(1)
