// tests/default-editor/067/v01-unlinked-calendar-health-backend.test.mjs
// V-01/AC-01: Backend contract verification for PLAN-067 Knowledge Network Self-Healing Center:
//   1. POST /api/unlinked_mentions (read-only exact UTF-8 byte spans, exclusion zones, aliases, ASCII boundaries)
//   2. POST /api/link_mention (UTF-8 BOM + CRLF byte-exact single-span splice, [[target|alias]], conflict/mismatch refusal)
//   3. GET  /api/calendar_overview & POST /api/periodic_note (daily/weekly template exclusive create, non-overwrite, invalid key rejection)
//   4. GET  /api/vault_health (read-only broken links, orphans, missing meta, ambiguous stems, score, symlink exclusion)
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { eqBuf, readBytes, recorder, snapshotDir, t0 } from './lib/recorder.mjs'
import { startBackendOnly } from './lib/session.mjs'

const CASE_ID = '067-v01-unlinked-calendar-health-backend'
const r = recorder(CASE_ID)

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jade067-v01-'))
const ws = path.join(tmpRoot, 'ws')
const outside = path.join(tmpRoot, 'outside')
const userDataDir = path.join(tmpRoot, 'userdata')
fs.mkdirSync(path.join(ws, 'daily'), { recursive: true })
fs.mkdirSync(path.join(ws, 'templates'), { recursive: true })
fs.mkdirSync(path.join(ws, 'sub'), { recursive: true })
fs.mkdirSync(path.join(ws, '.auto-jade'), { recursive: true })
fs.mkdirSync(outside, { recursive: true })
fs.mkdirSync(userDataDir, { recursive: true })

// Target document with stem "核心规范" and aliases ["Core", "CoreSpec"]
fs.writeFileSync(
  path.join(ws, '核心规范.ad'),
  [
    '---',
    'title: 核心规范',
    'aliases:',
    '  - Core',
    '  - CoreSpec',
    'tags:',
    '  - 规范',
    '---',
    '',
    '# 核心规范',
    '',
    '这里提到了 [[系统架构]] 与悬空的 [[分布式同步协议]]。',
    '',
  ].join('\n'),
  'utf8',
)

// Source document with UTF-8 BOM + CRLF testing EVERY exclusion zone + real CJK & alias mentions
const bomBuf = Buffer.from([0xef, 0xbb, 0xbf])
const perfTextCrlf = [
  '---',
  'title: 性能报告',
  'summary: 核心规范 Core CoreSpec 不应在 Frontmatter 命中',
  'tags:',
  '  - 性能',
  '---',
  '',
  '压测指标严格对齐 核心规范 定义的 P99 延迟阈值。',
  '行内代码 `核心规范` 与 ``Core `x` CoreSpec`` 必须跳过。',
  '已有双链 [[核心规范]] 与转嵌 ![[核心规范]] 必须跳过。',
  'Markdown 链接 [核心规范](https://example.com/Core) 和 [文档](./CoreSpec.md) 必须跳过。',
  '部分 ASCII 词 CoreEngine 与 myCore 与 Core_2 不得命中，但独立的 CoreSpec 应当命中。',
  '```ts',
  'const skip1 = "核心规范 Core CoreSpec";',
  '```',
  '~~~',
  '核心规范 Core',
  '~~~',
  '纯链接到 [[系统架构]] 保持连接。',
  '',
].join('\r\n')
const perfPath = path.join(ws, '性能报告.ad')
fs.writeFileSync(perfPath, Buffer.concat([bomBuf, Buffer.from(perfTextCrlf, 'utf8')]))

// Connected doc with tags + frontmatter
fs.writeFileSync(
  path.join(ws, '系统架构.ad'),
  [
    '---',
    'title: 系统架构',
    'tags:',
    '  - 架构',
    '---',
    '',
    '依赖 [[核心规范]]，代码块内 `[[忽略行内断链]]` 与围栏内不计断链：',
    '```',
    '[[忽略围栏断链]]',
    '```',
    '',
  ].join('\n'),
  'utf8',
)

// Orphan doc WITH frontmatter & tags
fs.writeFileSync(
  path.join(ws, '孤立笔记.ad'),
  ['---', 'title: 孤立笔记', 'tags:', '  - 随笔', '---', '', '这是一篇没有入链也没有出链的独立笔记。', ''].join('\n'),
  'utf8',
)

// Missing frontmatter & tags doc (also orphan)
fs.writeFileSync(path.join(ws, '无属性草稿.md'), '# 无属性草稿\n\n这里提及了 孤立笔记 作为推荐关联线索。\n', 'utf8')

// Ambiguous case-insensitive duplicate stems across folders
fs.writeFileSync(
  path.join(ws, '重名页.ad'),
  ['---', 'title: 重名页', 'tags: [测试]', '---', '', '连接到 [[核心规范]]。', ''].join('\n'),
  'utf8',
)
fs.writeFileSync(
  path.join(ws, 'sub', '重名页.md'),
  ['---', 'title: 子目录重名页', 'tags: [测试]', '---', '', '也链接到 [[核心规范]]。', ''].join('\n'),
  'utf8',
)

// Hidden dotdir doc & non-UTF8 doc & symlink (all must be excluded!)
fs.writeFileSync(path.join(ws, '.auto-jade', 'internal.ad'), '核心规范 CoreSpec\n', 'utf8')
fs.writeFileSync(path.join(ws, 'binary.md'), Buffer.from([0xff, 0xfe, 0x00, 0x80, 0x81]))
const outsideDoc = path.join(outside, 'secret.ad')
fs.writeFileSync(outsideDoc, '核心规范 [[外部断链]]\n', 'utf8')
fs.symlinkSync(outsideDoc, path.join(ws, 'link-secret.ad'))

// Existing daily & weekly notes + templates
fs.writeFileSync(path.join(ws, 'daily', '2026-12-24.ad'), '# 2026-12-24\n已有内容不可覆盖\n', 'utf8')
const existingDailyMdPath = path.join(ws, 'daily', '2026-12-25.md')
const existingDailyMdOrig = Buffer.from('# 2026-12-25 MD 既有日记\n保留原文\n', 'utf8')
fs.writeFileSync(existingDailyMdPath, existingDailyMdOrig)
fs.writeFileSync(path.join(ws, 'daily', '2026-W51.ad'), '# 2026-W51\n', 'utf8')
fs.writeFileSync(path.join(ws, 'daily', 'not-a-date.ad'), '# ignore\n', 'utf8')

fs.writeFileSync(
  path.join(ws, 'templates', 'daily.ad'),
  '---\ntitle: {{title}}\ndate: {{date}}\ntags:\n  - 日记\n---\n\n# {{date}} 每日记录（{{folder}}）\n',
  'utf8',
)
fs.writeFileSync(
  path.join(ws, 'templates', 'weekly.ad'),
  '---\ntitle: {{title}}\ntags:\n  - 周复盘\n---\n\n# {{title}} 本周复盘\n',
  'utf8',
)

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
  // ===== 1. POST /api/unlinked_mentions (pure read-only + strict exclusion zones) =====
  const snapBeforeMentions = snapshotDir(ws)
  const um = await apiPost('/api/unlinked_mentions', { target_path: '核心规范.ad' })
  const snapAfterMentions = snapshotDir(ws)

  r.eq(um.ok, true, 'unlinked_mentions ok:true')
  r.eq(um.target_stem, '核心规范', 'unlinked_mentions returns target_stem')
  r.eq(JSON.stringify(snapAfterMentions), JSON.stringify(snapBeforeMentions), 'unlinked_mentions performs ZERO disk writes')

  const hits = Array.isArray(um.mentions) ? um.mentions : []
  const perfHits = hits.filter((h) => h.path === '性能报告.ad')
  r.eq(perfHits.length, 2, '性能报告.ad yields exactly 2 valid unlinked mentions (CJK stem + alias CoreSpec, all exclusion zones skipped)')
  r.check(!hits.some((h) => h.path === '核心规范.ad'), 'excludes self target_path')
  r.check(!hits.some((h) => h.path.startsWith('.auto-jade/')), 'excludes hidden dotdir')
  r.check(!hits.some((h) => h.path === 'link-secret.ad'), 'excludes symlinked file')
  r.check(!hits.some((h) => h.path === 'binary.md'), 'excludes non-UTF-8 file')

  const hitCjk = perfHits.find((h) => h.matched_text === '核心规范')
  const hitAlias = perfHits.find((h) => h.matched_text === 'CoreSpec')
  r.check(Boolean(hitCjk), 'found CJK stem mention 核心规范')
  r.check(Boolean(hitAlias && hitAlias.is_alias === true), 'found alias mention CoreSpec with is_alias:true')

  const rawPerfBefore = readBytes(perfPath)
  if (hitCjk) {
    const sliced = rawPerfBefore.subarray(hitCjk.byte_start, hitCjk.byte_end).toString('utf8')
    r.eq(sliced, '核心规范', 'CJK byte_start..byte_end slices exact UTF-8 bytes from BOM+CRLF buffer')
  }
  if (hitAlias) {
    const slicedA = rawPerfBefore.subarray(hitAlias.byte_start, hitAlias.byte_end).toString('utf8')
    r.eq(slicedA, 'CoreSpec', 'Alias byte_start..byte_end slices exact UTF-8 bytes from BOM+CRLF buffer')
  }

  // ===== 2. POST /api/link_mention — safety rejections (ZERO writes) & byte-exact splice =====
  // 2a. Stale & empty expected_version -> conflict, zero writes
  const badVer = await apiPost('/api/link_mention', {
    path: '性能报告.ad',
    expected_version: 'stale-version-000',
    byte_start: hitCjk.byte_start,
    byte_end: hitCjk.byte_end,
    expected_match: '核心规范',
    target_stem: '核心规范',
  })
  r.eq(badVer.ok, false, 'stale expected_version rejected')
  r.eq(badVer.status, 'conflict', 'stale expected_version status=conflict')
  r.check(eqBuf(readBytes(perfPath), rawPerfBefore), 'stale version causes ZERO disk writes')

  // 2b. Drifted expected_match & mid-UTF8 byte boundary -> mismatch, zero writes
  const badMatch = await apiPost('/api/link_mention', {
    path: '性能报告.ad',
    expected_version: hitCjk.expected_version,
    byte_start: hitCjk.byte_start,
    byte_end: hitCjk.byte_end,
    expected_match: '错误文本',
    target_stem: '核心规范',
  })
  r.eq(badMatch.ok, false, 'drifted expected_match rejected')
  r.eq(badMatch.status, 'mismatch', 'drifted expected_match status=mismatch')

  const midUtf8 = await apiPost('/api/link_mention', {
    path: '性能报告.ad',
    expected_version: hitCjk.expected_version,
    byte_start: hitCjk.byte_start + 1,
    byte_end: hitCjk.byte_end,
    expected_match: '核心规范',
    target_stem: '核心规范',
  })
  r.eq(midUtf8.ok, false, 'mid-UTF8 char byte_start rejected')
  r.eq(midUtf8.status, 'mismatch', 'mid-UTF8 char byte_start status=mismatch')
  r.check(eqBuf(readBytes(perfPath), rawPerfBefore), 'mismatch & mid-UTF8 cause ZERO disk writes')

  // 2c. Symlink & invalid target_stem rejected
  const badTarget = await apiPost('/api/link_mention', {
    path: '性能报告.ad',
    expected_version: hitCjk.expected_version,
    byte_start: hitCjk.byte_start,
    byte_end: hitCjk.byte_end,
    expected_match: '核心规范',
    target_stem: '核心]]注入',
  })
  r.eq(badTarget.ok, false, 'invalid target_stem with ]] rejected')

  // 2d. Real byte-exact CJK conversion on BOM + CRLF file
  const linkOk1 = await apiPost('/api/link_mention', {
    path: '性能报告.ad',
    expected_version: hitCjk.expected_version,
    byte_start: hitCjk.byte_start,
    byte_end: hitCjk.byte_end,
    expected_match: '核心规范',
    target_stem: '核心规范',
  })
  r.eq(linkOk1.ok, true, 'CJK link_mention succeeds')
  r.eq(linkOk1.replacement, '[[核心规范]]', 'CJK replacement is [[核心规范]]')
  const rawPerfAfter1 = readBytes(perfPath)
  const expectedAfter1 = Buffer.concat([
    rawPerfBefore.subarray(0, hitCjk.byte_start),
    Buffer.from('[[核心规范]]', 'utf8'),
    rawPerfBefore.subarray(hitCjk.byte_end),
  ])
  r.check(eqBuf(rawPerfAfter1, expectedAfter1), 'BOM+CRLF file is 100% byte-for-byte identical outside [byte_start, byte_end)')
  r.check(rawPerfAfter1[0] === 0xef && rawPerfAfter1[1] === 0xbb && rawPerfAfter1[2] === 0xbf, 'UTF-8 BOM preserved intact')

  // 2e. Re-scan and convert alias CoreSpec -> [[核心规范|CoreSpec]]
  const um2 = await apiPost('/api/unlinked_mentions', { target_path: '核心规范.ad' })
  const remPerf = (um2.mentions || []).filter((h) => h.path === '性能报告.ad')
  r.eq(remPerf.length, 1, 'after linking CJK stem, only 1 mention (CoreSpec) remains')
  const h2 = remPerf[0]
  const linkOk2 = await apiPost('/api/link_mention', {
    path: '性能报告.ad',
    expected_version: h2.expected_version,
    byte_start: h2.byte_start,
    byte_end: h2.byte_end,
    expected_match: 'CoreSpec',
    target_stem: '核心规范',
  })
  r.eq(linkOk2.ok, true, 'alias link_mention succeeds')
  r.eq(linkOk2.replacement, '[[核心规范|CoreSpec]]', 'alias replacement uses [[target|match]] syntax')
  const rawPerfAfter2 = readBytes(perfPath)
  const expectedAfter2 = Buffer.concat([
    rawPerfAfter1.subarray(0, h2.byte_start),
    Buffer.from('[[核心规范|CoreSpec]]', 'utf8'),
    rawPerfAfter1.subarray(h2.byte_end),
  ])
  r.check(eqBuf(rawPerfAfter2, expectedAfter2), 'alias link_mention preserves surrounding BOM+CRLF bytes 100% identically')

  // ===== 3. GET /api/calendar_overview & POST /api/periodic_note =====
  const snapBeforeCal = snapshotDir(ws)
  const cal = await apiGet('/api/calendar_overview')
  r.eq(cal.ok, true, 'calendar_overview ok:true')
  r.check(/^\d{4}-\d{2}-\d{2}$/.test(cal.today), 'calendar_overview returns valid today')
  r.check(/^\d{4}-W\d{2}$/.test(cal.current_week), 'calendar_overview returns valid ISO current_week')
  r.eq((cal.daily_dates || []).map((d) => d.date).join(','), '2026-12-24,2026-12-25', 'calendar_overview lists sorted valid daily dates only')
  r.eq((cal.weekly_notes || []).map((w) => w.week).join(','), '2026-W51', 'calendar_overview lists sorted valid weekly notes')
  r.eq(JSON.stringify(snapshotDir(ws)), JSON.stringify(snapBeforeCal), 'calendar_overview performs ZERO disk writes')

  // 3a. Reject invalid dates/weeks/traversal with ZERO disk writes
  const snapBeforeBadCal = snapshotDir(ws)
  for (const [k, v] of [
    ['daily', '2026-02-31'],
    ['daily', '2026-02-29'],
    ['daily', '../evil'],
    ['weekly', '2026-W99'],
    ['weekly', '2026-W00'],
    ['monthly', '2026-12'],
  ]) {
    const bad = await apiPost('/api/periodic_note', { kind: k, key: v })
    r.eq(bad.ok, false, `periodic_note rejects invalid (${k}, ${v})`)
  }
  r.eq(JSON.stringify(snapshotDir(ws)), JSON.stringify(snapBeforeBadCal), 'invalid periodic_note requests perform ZERO disk writes')

  // 3b. Existing note non-overwrite
  const existMd = await apiPost('/api/periodic_note', { kind: 'daily', key: '2026-12-25' })
  r.eq(existMd.ok, true, 'existing daily .md ok:true')
  r.eq(existMd.path, 'daily/2026-12-25.md', 'returns existing .md path')
  r.eq(existMd.created, false, 'existing daily created:false')
  r.eq(existMd.existed, true, 'existing daily existed:true')
  r.check(eqBuf(readBytes(existingDailyMdPath), existingDailyMdOrig), 'existing daily .md bytes untouched')

  // 3c. Exclusive daily & weekly create with template auto-apply
  const newDaily = await apiPost('/api/periodic_note', { kind: 'daily', key: '2026-12-26' })
  r.eq(newDaily.ok, true, 'new daily ok:true')
  r.eq(newDaily.path, 'daily/2026-12-26.ad', 'new daily path daily/2026-12-26.ad')
  r.eq(newDaily.created, true, 'new daily created:true')
  const newDailyTxt = fs.readFileSync(path.join(ws, 'daily/2026-12-26.ad'), 'utf8')
  r.check(newDailyTxt.includes('# 2026-12-26 每日记录（daily）'), 'new daily expanded templates/daily.ad variables')

  const newWeekly = await apiPost('/api/periodic_note', { kind: 'weekly', key: '2026-W52' })
  r.eq(newWeekly.ok, true, 'new weekly ok:true')
  r.eq(newWeekly.path, 'daily/2026-W52.ad', 'new weekly path daily/2026-W52.ad')
  r.eq(newWeekly.created, true, 'new weekly created:true')
  const newWeeklyTxt = fs.readFileSync(path.join(ws, 'daily/2026-W52.ad'), 'utf8')
  r.check(newWeeklyTxt.includes('# 2026-W52 本周复盘'), 'new weekly expanded templates/weekly.ad variables')

  // ===== 4. GET /api/vault_health (pure read-only accuracy) =====
  const snapBeforeHealth = snapshotDir(ws)
  const vh = await apiGet('/api/vault_health')
  const snapAfterHealth = snapshotDir(ws)
  r.eq(vh.ok, true, 'vault_health ok:true')
  r.eq(JSON.stringify(snapAfterHealth), JSON.stringify(snapBeforeHealth), 'vault_health performs ZERO disk writes')
  r.check(typeof vh.health_score === 'number' && vh.health_score >= 0 && vh.health_score <= 100, 'health_score is in 0..100')

  const brokenTargets = (vh.broken_links || []).map((b) => b.target)
  r.check(brokenTargets.includes('分布式同步协议'), 'vault_health detects real broken link 分布式同步协议')
  r.check(!brokenTargets.includes('忽略行内断链') && !brokenTargets.includes('忽略围栏断链'), 'vault_health skips broken links inside inline & fenced code')
  r.check(!brokenTargets.includes('外部断链'), 'vault_health excludes symlinked file from broken links')

  const orphanPaths = (vh.orphan_docs || []).map((o) => o.path)
  r.check(orphanPaths.includes('孤立笔记.ad'), 'vault_health detects orphan 孤立笔记.ad')
  const orphanNode = (vh.orphan_docs || []).find((o) => o.path === '孤立笔记.ad')
  r.eq(orphanNode?.suggested_path, '无属性草稿.md', 'orphan doc suggests related doc mentioning its title')
  r.check(!orphanPaths.includes('核心规范.ad'), 'linked doc 核心规范.ad is NOT an orphan')

  const missingPaths = (vh.missing_meta_docs || []).map((m) => m.path)
  r.check(missingPaths.includes('无属性草稿.md'), 'vault_health detects missing frontmatter/tags doc')
  const missingNode = (vh.missing_meta_docs || []).find((m) => m.path === '无属性草稿.md')
  r.eq(missingNode?.missing_frontmatter, true, 'missing_frontmatter=true on 无属性草稿.md')
  r.eq(missingNode?.missing_tags, true, 'missing_tags=true on 无属性草稿.md')

  const ambigStems = (vh.ambiguous_names || []).map((a) => a.stem)
  r.check(ambigStems.includes('重名页'), 'vault_health detects duplicate stem 重名页 across folders')
} finally {
  await sess.stop()
  fs.rmSync(tmpRoot, { recursive: true, force: true })
  r.finish({ wallMs: Math.round(t0() - started), prepMs: sess.prepMs })
}
