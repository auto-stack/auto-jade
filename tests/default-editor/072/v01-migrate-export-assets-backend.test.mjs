// tests/default-editor/072/v01-migrate-export-assets-backend.test.mjs
// V-01/AC-01: Generated Rust HTTP backend verification for PLAN-072 AutoMigrate:
//   1. POST /api/migrate_preview (pure read-only, ZERO disk writes) & POST /api/migrate_import
//      - Notion 32-hex UUID stripping on folders & stems
//      - UTF-8 percent-decoded relative .md/.ad -> [[wikilink]] conversion (skipping FM, code fences, inline backticks)
//      - PLAN-044 exclusive create skipping existing collisions with ZERO overwrite
//      - Rejecting workspace self-recursion (ws, ws subdir, ws ancestor), symlinked source, dotdir/traversal subdir
//   2. POST /api/export_static_site
//      - Generates index.html, pages/p-*.html, search-index.json with resolved wikilinks & per-page backlinks
//      - Strict HTML escaping, dangerous URL scheme blocking, </script> JSON escape
//      - Rejecting workspace-inside / workspace-equal / workspace-ancestor / symlinked out_dir
//      - Workspace receives ZERO disk writes
//   3. GET /api/orphan_assets (ZERO disk writes) & POST /api/orphan_assets_trash (reversible archive)
//      - Matches raw, %20-decoded, and ![[embed]] asset references; skips symlinks
//      - Archives selected orphans to .auto-jade/trash/assets/ with exact byte-for-byte SHA-256 preservation
//      - Rejects non-assets/, traversal, and symlink targets
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { recorder, sha256, snapshotDir, t0 } from './lib/recorder.mjs'
import { startBackendOnly } from './lib/session.mjs'

const CASE_ID = '072-v01-migrate-export-assets-backend'
const r = recorder(CASE_ID)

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

async function getJson(baseUrl, route) {
  const res = await fetch(`${baseUrl}${route}`, { method: 'GET' })
  const txt = await res.text()
  let parsed = JSON.parse(txt)
  if (typeof parsed === 'string') parsed = JSON.parse(parsed)
  return parsed
}

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jade072-v01-'))
const ws = path.join(tmpRoot, 'ws')
const notionSrc = path.join(tmpRoot, 'notion-export')
const siteOut = path.join(tmpRoot, 'static-site-out')
const symSrc = path.join(tmpRoot, 'sym-src')
const symOut = path.join(tmpRoot, 'sym-out')
const outsideFile = path.join(tmpRoot, 'outside.txt')

fs.mkdirSync(path.join(ws, 'imported', 'notion'), { recursive: true })
fs.mkdirSync(path.join(ws, 'assets'), { recursive: true })
fs.mkdirSync(path.join(notionSrc, '工程文档 9a4f3b2c1d0e4f5a6b7c8d9e0f1a2b3c'), { recursive: true })
fs.writeFileSync(outsideFile, 'do-not-touch', 'utf8')
fs.symlinkSync(notionSrc, symSrc)
fs.symlinkSync(siteOut, symOut)

// Pre-existing workspace file that MUST NOT be overwritten during import
const existingNormPath = path.join(ws, 'imported', 'notion', '核心规范.ad')
const EXISTING_CONTENT = '# 核心规范（工作区既有版本）\n\n绝对不可被导入覆写！\n'
fs.writeFileSync(existingNormPath, EXISTING_CONTENT, 'utf8')
const existingSha = sha256(fs.readFileSync(existingNormPath))

// Pre-existing workspace docs referencing assets (including %20-encoded & ![[embed]]) + XSS doc
fs.writeFileSync(
  path.join(ws, '首页.ad'),
  [
    '---',
    'title: 知识库首页',
    '---',
    '',
    '# 知识库首页',
    '',
    '欢迎阅读 [[架构设计]] 与 [[核心规范]]。',
    '![主图](assets/used.png)',
    '![空格图](assets/my%20photo.png)',
    '![[embed.png]]',
  ].join('\n') + '\n',
  'utf8',
)

fs.writeFileSync(
  path.join(ws, '安全测试.md'),
  [
    '---',
    'title: 安全 <script>window.__xss=1</script> 标题',
    '---',
    '',
    '# 安全测试',
    '',
    '负载：<img src=x onerror=alert(1)> 与 </script><script>alert(2)</script>',
    '恶意链接：[点我](javascript:alert(1))',
    '有效双链：[[首页]]',
  ].join('\n') + '\n',
  'utf8',
)

// Assets: 3 referenced, 2 orphans, 1 symlink (must be excluded)
const pngStub1 = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])
const pngStub2 = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 5, 6, 7, 8, 9])
const orphan1Buf = Buffer.from('ORPHAN-IMAGE-BYTES-072-ALPHA-' + 'X'.repeat(64))
const orphan2Buf = Buffer.from('ORPHAN-BINARY-BYTES-072-BETA-' + 'Y'.repeat(32))
fs.writeFileSync(path.join(ws, 'assets', 'used.png'), pngStub1)
fs.writeFileSync(path.join(ws, 'assets', 'my photo.png'), pngStub2)
fs.writeFileSync(path.join(ws, 'assets', 'embed.png'), pngStub1)
fs.writeFileSync(path.join(ws, 'assets', 'orphan-old.png'), orphan1Buf)
fs.writeFileSync(path.join(ws, 'assets', 'orphan-unused.bin'), orphan2Buf)
fs.symlinkSync(outsideFile, path.join(ws, 'assets', 'sym.png'))

// External Notion export fixtures
const archNotionMd = [
  '---',
  'title: 架构设计',
  'ref: "[fm-link](other.md)"',
  '---',
  '',
  '# 架构设计',
  '',
  '参考 [项目复盘](%E9%A1%B9%E7%9B%AE%E5%A4%8D%E7%9B%98%207e12c80d1a2b3c4d5e6f7a8b9c0d1e2f.md) 以及 [查看核心规范](../%E6%A0%B8%E5%BF%83%E8%A7%84%E8%8C%83.md)。',
  '保留外部链接 [官网](https://example.com/doc.md) 与行内代码 `[行内](inline.md)`。',
  '',
  '```markdown',
  '代码块内绝不转换：[代码内链](inside-code.md)',
  '```',
].join('\n') + '\n'

fs.writeFileSync(
  path.join(notionSrc, '工程文档 9a4f3b2c1d0e4f5a6b7c8d9e0f1a2b3c', '架构设计 9a4f3b2c1d0e4f5a6b7c8d9e0f1a2b3c.md'),
  archNotionMd,
  'utf8',
)
fs.writeFileSync(
  path.join(notionSrc, '项目复盘 7e12c80d1a2b3c4d5e6f7a8b9c0d1e2f.md'),
  '# 项目复盘\n\n回到 [架构设计](%E5%B7%A5%E7%A8%8B%E6%96%87%E6%A1%A3%209a4f3b2c1d0e4f5a6b7c8d9e0f1a2b3c/%E6%9E%B6%E6%9E%84%E8%AE%BE%E8%AE%A1%209a4f3b2c1d0e4f5a6b7c8d9e0f1a2b3c.md)。\n',
  'utf8',
)
fs.writeFileSync(path.join(notionSrc, '核心规范.md'), '# 外部覆盖企图\n', 'utf8')
fs.writeFileSync(path.join(notionSrc, '团队周报.md'), '# 团队周报\n\n无 UUID 文件名原样保留。\n', 'utf8')
fs.symlinkSync(outsideFile, path.join(notionSrc, 'evil-link.md'))

let sess = null
const startMs = t0()

try {
  sess = await startBackendOnly('v01', { ws })
  const base = sess.baseUrl

  // === 1. POST /api/migrate_preview (pure read-only, ZERO disk writes) ===
  const snapBeforePreview = snapshotDir(ws)
  const pv = await postJson(base, '/api/migrate_preview', {
    source_dir: notionSrc,
    target_subdir: 'imported/notion',
    strip_notion_id: true,
    convert_links: true,
    target_fmt: 'ad',
  })
  const snapAfterPreview = snapshotDir(ws)

  r.eq(pv.ok, true, 'migrate_preview returns ok=true')
  r.eq(snapAfterPreview, snapBeforePreview, 'migrate_preview performs STRICT ZERO disk writes on workspace')
  r.eq(pv.total_files, 4, 'migrate_preview finds 4 valid docs and skips symlinked evil-link.md')
  r.eq(pv.importable_count, 3, 'migrate_preview marks 3 non-conflicting files importable')
  r.eq(pv.conflict_count, 1, 'migrate_preview marks 1 pre-existing collision as conflict')

  const pvArch = (pv.items || []).find((x) => x.dest_path === 'imported/notion/工程文档/架构设计.ad')
  const pvConf = (pv.items || []).find((x) => x.dest_path === 'imported/notion/核心规范.ad')
  const pvPlain = (pv.items || []).find((x) => x.dest_path === 'imported/notion/团队周报.ad')
  r.check(Boolean(pvArch), 'Notion 32-hex UUID stripped from both folder and filename')
  r.eq(pvArch?.links_converted, 2, 'preview counts exactly 2 relative links converted (skipping FM/code/inline/http)')
  r.eq(pvConf?.conflict, true, 'existing 核心规范.ad flagged as conflict')
  r.check(Boolean(pvPlain) && pvPlain.conflict === false, 'non-Notion filename preserved cleanly')

  // Security rejections for migrate_preview
  const rejSelf = await postJson(base, '/api/migrate_preview', {
    source_dir: ws, target_subdir: 'imported', strip_notion_id: true, convert_links: true, target_fmt: 'ad',
  })
  const rejSub = await postJson(base, '/api/migrate_preview', {
    source_dir: path.join(ws, 'imported'), target_subdir: 'imported', strip_notion_id: true, convert_links: true, target_fmt: 'ad',
  })
  const rejAnc = await postJson(base, '/api/migrate_preview', {
    source_dir: tmpRoot, target_subdir: 'imported', strip_notion_id: true, convert_links: true, target_fmt: 'ad',
  })
  const rejSym = await postJson(base, '/api/migrate_preview', {
    source_dir: symSrc, target_subdir: 'imported', strip_notion_id: true, convert_links: true, target_fmt: 'ad',
  })
  const rejDot = await postJson(base, '/api/migrate_preview', {
    source_dir: notionSrc, target_subdir: '.auto-jade/evil', strip_notion_id: true, convert_links: true, target_fmt: 'ad',
  })
  const rejTrav = await postJson(base, '/api/migrate_preview', {
    source_dir: notionSrc, target_subdir: '../escape', strip_notion_id: true, convert_links: true, target_fmt: 'ad',
  })
  r.eq(rejSelf.ok, false, 'rejects workspace root itself as source_dir')
  r.eq(rejSub.ok, false, 'rejects workspace subdirectory as source_dir')
  r.eq(rejAnc.ok, false, 'rejects workspace ancestor as source_dir')
  r.eq(rejSym.ok, false, 'rejects symlinked source_dir')
  r.eq(rejDot.ok, false, 'rejects dot-prefixed target_subdir')
  r.eq(rejTrav.ok, false, 'rejects .. traversal target_subdir')

  // === 2. POST /api/migrate_import (exclusive create, ZERO overwrite) ===
  const imp = await postJson(base, '/api/migrate_import', {
    source_dir: notionSrc,
    target_subdir: 'imported/notion',
    strip_notion_id: true,
    convert_links: true,
    target_fmt: 'ad',
  })
  r.eq(imp.ok, true, 'migrate_import returns ok=true')
  r.eq(imp.imported_count, 3, 'migrate_import imports exactly 3 non-conflicting docs')
  r.eq(imp.skipped_count, 1, 'migrate_import skips 1 conflicting doc')

  const importedArchPath = path.join(ws, 'imported', 'notion', '工程文档', '架构设计.ad')
  r.check(fs.existsSync(importedArchPath), 'imported 架构设计.ad created on disk')
  const importedArchText = fs.readFileSync(importedArchPath, 'utf8')
  r.check(importedArchText.includes('[[项目复盘]]'), 'percent-decoded Notion link converted to [[项目复盘]]')
  r.check(importedArchText.includes('[[核心规范|查看核心规范]]'), 'aliased relative link converted to [[核心规范|查看核心规范]]')
  r.check(importedArchText.includes('[fm-link](other.md)'), 'YAML Frontmatter link preserved untouched')
  r.check(importedArchText.includes('[代码内链](inside-code.md)'), 'fenced code block link preserved untouched')
  r.check(importedArchText.includes('`[行内](inline.md)`'), 'inline backtick link preserved untouched')
  r.check(importedArchText.includes('[官网](https://example.com/doc.md)'), 'external https link preserved untouched')
  r.eq(sha256(fs.readFileSync(existingNormPath)), existingSha, 'pre-existing 核心规范.ad is 100% byte-identical (ZERO overwrite)')

  // === 3. POST /api/export_static_site (isolated out_dir, workspace ZERO writes, anti-XSS) ===
  const rejOutWs = await postJson(base, '/api/export_static_site', { out_dir: ws, site_title: 'Bad', default_theme: 'dark' })
  const rejOutIn = await postJson(base, '/api/export_static_site', { out_dir: path.join(ws, 'site'), site_title: 'Bad', default_theme: 'dark' })
  const rejOutAnc = await postJson(base, '/api/export_static_site', { out_dir: tmpRoot, site_title: 'Bad', default_theme: 'dark' })
  const rejOutSym = await postJson(base, '/api/export_static_site', { out_dir: symOut, site_title: 'Bad', default_theme: 'dark' })
  r.eq(rejOutWs.ok, false, 'export_static_site rejects workspace root as out_dir')
  r.eq(rejOutIn.ok, false, 'export_static_site rejects workspace subdirectory as out_dir')
  r.eq(rejOutAnc.ok, false, 'export_static_site rejects workspace ancestor as out_dir')
  r.eq(rejOutSym.ok, false, 'export_static_site rejects symlinked out_dir')

  const snapBeforeExport = snapshotDir(ws)
  const exp = await postJson(base, '/api/export_static_site', {
    out_dir: siteOut,
    site_title: 'AutoJade <script>bad</script> 知识站',
    default_theme: 'dark',
  })
  const snapAfterExport = snapshotDir(ws)
  r.eq(exp.ok, true, 'export_static_site returns ok=true')
  r.eq(snapAfterExport, snapBeforeExport, 'export_static_site performs STRICT ZERO disk writes on workspace')
  r.eq(exp.page_count, 6, 'export_static_site exports all 6 workspace docs')
  r.eq(exp.files_written, 8, 'export_static_site writes 6 pages + index.html + search-index.json')
  r.check(fs.existsSync(path.join(siteOut, 'index.html')), 'index.html exists on disk')
  r.check(fs.existsSync(path.join(siteOut, 'search-index.json')), 'search-index.json exists on disk')

  const indexHtml = fs.readFileSync(path.join(siteOut, 'index.html'), 'utf8')
  const searchIdx = JSON.parse(fs.readFileSync(path.join(siteOut, 'search-index.json'), 'utf8'))
  r.eq(searchIdx.length, 6, 'search-index.json parses as valid JSON with 6 entries')
  r.check(!indexHtml.includes('<script>bad</script>'), 'site title XSS script tags strictly escaped in index.html')
  r.check(!indexHtml.includes('</script><script>alert(2)'), 'embedded JSON escapes < as \\u003c preventing </script> breakout')

  const xssPageEntry = searchIdx.find((e) => e.path === '安全测试.md')
  const homeEntry = searchIdx.find((e) => e.path === '首页.ad')
  r.check(Boolean(xssPageEntry) && Boolean(homeEntry), 'search-index contains 安全测试.md and 首页.ad')
  const xssPageHtml = fs.readFileSync(path.join(siteOut, xssPageEntry.href), 'utf8')
  const homePageHtml = fs.readFileSync(path.join(siteOut, homeEntry.href), 'utf8')
  r.check(!xssPageHtml.includes('<img src=x onerror'), 'body <img onerror> payload strictly HTML-escaped')
  r.check(!xssPageHtml.includes('href="javascript:'), 'javascript: link strictly blocked')
  r.check(homePageHtml.includes('class="wl"') && homePageHtml.includes('反向链接'), 'generated page contains resolved wikilinks and backlinks section')

  // === 4. GET /api/orphan_assets (ZERO disk writes) & POST /api/orphan_assets_trash ===
  const snapBeforeOrphan = snapshotDir(ws)
  const orph = await getJson(base, '/api/orphan_assets')
  const snapAfterOrphan = snapshotDir(ws)
  r.eq(orph.ok, true, 'orphan_assets returns ok=true')
  r.eq(snapAfterOrphan, snapBeforeOrphan, 'orphan_assets performs STRICT ZERO disk writes')
  r.eq(orph.total_assets, 5, 'orphan_assets finds 5 canonical assets and excludes symlink')
  r.eq(orph.referenced_count, 3, 'orphan_assets recognizes raw, %20-decoded, and ![[embed]] references')
  r.eq(orph.orphan_count, 2, 'orphan_assets identifies exactly 2 unreferenced orphans')
  r.eq(orph.orphan_bytes, orphan1Buf.length + orphan2Buf.length, 'orphan_bytes matches exact byte sum')

  const orphan1Sha = sha256(orphan1Buf)
  const trashRes = await postJson(base, '/api/orphan_assets_trash', {
    paths_json: JSON.stringify([
      'assets/orphan-old.png',
      '../outside.txt',
      'imported/notion/核心规范.ad',
      'assets/sym.png',
    ]),
  })
  r.eq(trashRes.ok, true, 'orphan_assets_trash returns ok=true')
  r.eq(trashRes.archived_count, 1, 'orphan_assets_trash archives only the 1 valid orphan asset')
  r.eq(trashRes.failed_count, 3, 'orphan_assets_trash rejects traversal, non-assets, and symlink targets')
  const archRec = (trashRes.results || []).find((x) => x.path === 'assets/orphan-old.png')
  r.check(archRec?.status === 'archived' && archRec.trash_path.startsWith('.auto-jade/trash/assets/'), 'archived path resides inside .auto-jade/trash/assets/')
  r.check(!fs.existsSync(path.join(ws, 'assets', 'orphan-old.png')), 'original orphan removed from assets/ after verified archive')
  const archivedAbs = path.join(ws, archRec.trash_path)
  r.check(fs.existsSync(archivedAbs) && sha256(fs.readFileSync(archivedAbs)) === orphan1Sha, 'archived copy in .auto-jade/trash/assets/ matches exact SHA-256 bytes')
  r.check(fs.existsSync(existingNormPath) && fs.existsSync(outsideFile), 'rejected non-assets and outside files untouched')
} finally {
  if (sess) await sess.stop()
  try { fs.rmSync(tmpRoot, { recursive: true, force: true }) } catch {}
}

const wallMs = Math.round(t0() - startMs)
r.check(wallMs <= 10000, `case wall time ${wallMs} ms <= 10000 ms`)
const res = r.done(wallMs)
if (!res.ok) process.exit(1)
