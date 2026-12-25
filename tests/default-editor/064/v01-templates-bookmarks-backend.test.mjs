// tests/default-editor/064/v01-templates-bookmarks-backend.test.mjs
// V-01/AC-01: Backend HTTP verification for PLAN-064 Smart Templates, Daily Note Auto-Template & Bookmarks.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { recorder, snapshotDir, t0 } from './lib/recorder.mjs'
import { startBackendOnly } from './lib/session.mjs'

const CASE_ID = '064-v01-templates-bookmarks-backend'
const r = recorder(CASE_ID)

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jade064-v01-'))
const ws = path.join(tmpRoot, 'ws')
const userDataDir = path.join(tmpRoot, 'userdata')
const outsideFile = path.join(tmpRoot, 'outside-secret.ad')
fs.mkdirSync(path.join(ws, 'templates'), { recursive: true })
fs.mkdirSync(userDataDir, { recursive: true })

fs.writeFileSync(outsideFile, '# Outside Secret\nDO NOT READ\n', 'utf8')
fs.writeFileSync(
  path.join(ws, 'notes.ad'),
  '---\ntitle: 架构笔记\n---\n\n# 架构笔记\n\n## 数据安全\n\n正文内容 ^blk1\n',
  'utf8',
)
fs.writeFileSync(
  path.join(ws, 'templates', 'meeting-custom.ad'),
  '---\ntitle: 定制会议模板\n---\n\n# {{title}}\n\n日期: {{date}} {{time}} 目录: {{folder}}\n',
  'utf8',
)
fs.writeFileSync(
  path.join(ws, 'templates', 'daily.ad'),
  '---\ntitle: {{title}}\ndate: {{date}}\n---\n\n# 每日模板 {{date}}\n\n时间: {{time}}\n',
  'utf8',
)
// Symlink escaping workspace & non-UTF-8 file inside templates/ must be rejected
try {
  fs.symlinkSync(outsideFile, path.join(ws, 'templates', 'escape.ad'))
} catch {}
fs.writeFileSync(path.join(ws, 'templates', 'broken.ad'), Buffer.from([0xff, 0xfe, 0x00, 0x80, 0xc3, 0x28]))

const bookmarksFile = path.join(userDataDir, 'bookmarks.json')

const apiJson = async (baseUrl, endpoint, bodyObj) => {
  const res = await fetch(
    `${baseUrl}${endpoint}`,
    bodyObj !== undefined
      ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(bodyObj) }
      : { method: 'GET' },
  )
  const raw = await res.text()
  let parsed = raw
  try {
    parsed = JSON.parse(raw)
    if (typeof parsed === 'string') {
      try { parsed = JSON.parse(parsed) } catch {}
    }
  } catch {}
  return { status: res.status, parsed, raw }
}

const started = t0()
const sess = await startBackendOnly('v01', {
  ws,
  backEnv: {
    AUTO_JADE_USER_DATA_DIR: userDataDir,
    AUTO_JADE_BOOKMARKS_PATH: bookmarksFile,
  },
})

try {
  const wsBeforeReadOnly = snapshotDir(ws)

  // 1. GET /api/templates_list (pure read-only, workspace + built-ins, rejects symlink & non-UTF-8)
  const listRes = await apiJson(sess.baseUrl, '/api/templates_list')
  r.eq(listRes.status, 200, 'templates_list HTTP 200')
  r.eq(listRes.parsed?.ok, true, 'templates_list ok=true')
  const items = Array.isArray(listRes.parsed?.items) ? listRes.parsed.items : []
  const ids = items.map((x) => x.id)
  r.check(ids.includes('ws:templates/meeting-custom.ad'), 'workspace custom template listed', JSON.stringify(ids))
  r.check(ids.includes('ws:templates/daily.ad'), 'workspace daily template listed', JSON.stringify(ids))
  r.check(!ids.includes('ws:templates/escape.ad'), 'symlink template rejected', JSON.stringify(ids))
  r.check(!ids.includes('ws:templates/broken.ad'), 'non-UTF-8 template rejected', JSON.stringify(ids))
  r.check(ids.includes('builtin:meeting') && ids.includes('builtin:rfc') && ids.includes('builtin:daily'), 'all 3 built-in templates included', JSON.stringify(ids))
  const wsCustom = items.find((x) => x.id === 'ws:templates/meeting-custom.ad')
  r.eq(wsCustom?.source, 'workspace', 'workspace template source=workspace')
  r.eq(wsCustom?.name, '定制会议模板', 'workspace template name extracted from frontmatter title')
  r.check(
    Array.isArray(wsCustom?.variables) &&
      wsCustom.variables.includes('date') &&
      wsCustom.variables.includes('time') &&
      wsCustom.variables.includes('title') &&
      wsCustom.variables.includes('folder'),
    'workspace template detects all 4 variables',
    JSON.stringify(wsCustom?.variables),
  )

  // 2. POST /api/template_render (pure read-only variable expansion)
  const renderWs = await apiJson(sess.baseUrl, '/api/template_render', {
    template_id: 'ws:templates/meeting-custom.ad',
    content: '',
    title: 'Q4 架构评审',
    folder: 'docs/arch',
    date_override: '2026-12-25',
    time_override: '14:30',
  })
  r.eq(renderWs.parsed?.ok, true, 'template_render workspace ok=true')
  r.check(
    String(renderWs.parsed?.rendered || '').includes('# Q4 架构评审') &&
      String(renderWs.parsed?.rendered || '').includes('日期: 2026-12-25 14:30 目录: docs/arch'),
    'template_render expands {{title}}/{{date}}/{{time}}/{{folder}} accurately',
    renderWs.parsed?.rendered,
  )

  const renderBuiltin = await apiJson(sess.baseUrl, '/api/template_render', {
    template_id: 'builtin:rfc',
    content: '',
    title: 'PLAN-064 设计',
    folder: 'rfcs',
    date_override: '2026-12-25',
    time_override: '09:15',
  })
  r.eq(renderBuiltin.parsed?.ok, true, 'template_render builtin ok=true')
  r.check(
    String(renderBuiltin.parsed?.rendered || '').includes('# PLAN-064 设计') &&
      String(renderBuiltin.parsed?.rendered || '').includes('2026-12-25') &&
      String(renderBuiltin.parsed?.rendered || '').includes('rfcs'),
    'builtin RFC renders variables',
  )

  const renderRaw = await apiJson(sess.baseUrl, '/api/template_render', {
    template_id: '',
    content: 'Raw {{date}} {{time}} {{title}} {{folder}}',
    title: '标题A',
    folder: 'sub',
    date_override: '2026-01-02',
    time_override: '08:05',
  })
  r.eq(renderRaw.parsed?.rendered, 'Raw 2026-01-02 08:05 标题A sub', 'template_render raw content works')

  // F-01 regression: single-pass expansion (substituted values must NEVER undergo secondary expansion)
  const renderNoCross = await apiJson(sess.baseUrl, '/api/template_render', {
    template_id: '',
    content: 'T={{title}} F={{folder}}',
    title: 'Literal {{folder}}',
    folder: 'docs/arch',
    date_override: '2026-12-25',
    time_override: '10:00',
  })
  r.eq(renderNoCross.parsed?.rendered, 'T=Literal {{folder}} F=docs/arch', 'F-01: title containing {{folder}} is NOT re-expanded')

  const renderNoSelfSpace = await apiJson(sess.baseUrl, '/api/template_render', {
    template_id: '',
    content: 'T={{title}}',
    title: 'Hi {{ title }}',
    folder: '',
    date_override: '2026-12-25',
    time_override: '10:00',
  })
  r.eq(renderNoSelfSpace.parsed?.rendered, 'T=Hi {{ title }}', 'F-01: title containing {{ title }} is NOT self-expanded')

  const renderNoDateCross = await apiJson(sess.baseUrl, '/api/template_render', {
    template_id: '',
    content: 'D={{date}} T={{title}}',
    title: 'RealTitle',
    folder: '',
    date_override: '{{title}}',
    time_override: '10:00',
  })
  r.eq(renderNoDateCross.parsed?.rendered, 'D={{title}} T=RealTitle', 'F-01: date_override containing {{title}} is NOT re-expanded')

  const renderBad = await apiJson(sess.baseUrl, '/api/template_render', {
    template_id: 'ws:../outside-secret.ad',
    content: '',
    title: 'x',
    folder: '',
    date_override: '',
    time_override: '',
  })
  r.eq(renderBad.parsed?.ok, false, 'template_render rejects traversal template_id')

  // 3. GET /api/bookmarks_get on missing file -> zero disk writes!
  const bmMissing = await apiJson(sess.baseUrl, '/api/bookmarks_get')
  r.eq(bmMissing.parsed?.ok, true, 'bookmarks_get missing ok=true')
  r.eq(bmMissing.parsed?.corrupt, false, 'bookmarks_get missing corrupt=false')
  r.eq(Array.isArray(bmMissing.parsed?.items) ? bmMissing.parsed.items.length : -1, 0, 'bookmarks_get missing items=[]')
  r.eq(fs.existsSync(bookmarksFile), false, 'bookmarks_get missing performs ZERO disk writes')

  // Assert ZERO workspace disk writes across all read-only endpoints
  r.eq(JSON.stringify(snapshotDir(ws)), JSON.stringify(wsBeforeReadOnly), 'read-only templates + missing bookmarks perform ZERO workspace writes')

  // 4. POST /api/bookmarks_set + GET /api/bookmarks_get roundtrip
  const sampleBookmarks = [
    { id: 'notes.ad', path: 'notes.ad', anchor: '', title: '架构笔记', created_at: '2026-12-25T10:00:00Z' },
    { id: 'notes.ad#数据安全', path: 'notes.ad', anchor: '数据安全', title: '架构笔记#数据安全', created_at: '2026-12-25T10:01:00Z' },
    { id: 'notes.ad#^blk1', path: 'notes.ad', anchor: '^blk1', title: '核心段落', created_at: '2026-12-25T10:02:00Z' },
  ]
  const bmSave = await apiJson(sess.baseUrl, '/api/bookmarks_set', {
    items_json: JSON.stringify(sampleBookmarks),
  })
  r.eq(bmSave.parsed?.ok, true, 'bookmarks_set ok=true')
  r.eq(bmSave.parsed?.items?.length, 3, 'bookmarks_set returns 3 sanitized items')
  r.eq(fs.existsSync(bookmarksFile), true, 'bookmarks.json created in isolated user_data_dir')

  const bmReload = await apiJson(sess.baseUrl, '/api/bookmarks_get')
  r.eq(bmReload.parsed?.ok, true, 'bookmarks_get after save ok=true')
  r.eq(bmReload.parsed?.corrupt, false, 'bookmarks_get after save corrupt=false')
  r.eq(bmReload.parsed?.items?.length, 3, 'bookmarks_get reloads all 3 items')
  r.eq(bmReload.parsed?.items?.[1]?.anchor, '数据安全', 'heading anchor preserved')
  r.eq(bmReload.parsed?.items?.[2]?.anchor, '^blk1', 'block anchor preserved')

  // 5. Reject path traversal on save (without corrupting saved bookmarks.json)
  const bmTraversal = await apiJson(sess.baseUrl, '/api/bookmarks_set', {
    items_json: JSON.stringify([{ id: 'bad', path: '../outside-secret.ad', anchor: '', title: 'bad', created_at: '' }]),
  })
  r.eq(bmTraversal.parsed?.ok, false, 'bookmarks_set rejects .. traversal')
  r.eq(bmTraversal.parsed?.error, 'invalid-path', 'bookmarks_set returns invalid-path error')
  const bmAfterReject = await apiJson(sess.baseUrl, '/api/bookmarks_get')
  r.eq(bmAfterReject.parsed?.items?.length, 3, 'bookmarks.json untouched after rejected traversal')

  // 6. Corrupt JSON safe fallback (zero crash, zero workspace writes)
  fs.writeFileSync(bookmarksFile, '{"version": 1, "items": [{"path": "broken', 'utf8')
  const bmCorrupt = await apiJson(sess.baseUrl, '/api/bookmarks_get')
  r.eq(bmCorrupt.parsed?.ok, true, 'bookmarks_get corrupt JSON returns ok=true fallback')
  r.eq(bmCorrupt.parsed?.corrupt, true, 'bookmarks_get corrupt JSON sets corrupt=true')
  r.eq(bmCorrupt.parsed?.items?.length, 0, 'bookmarks_get corrupt JSON falls back to []')
  r.check(String(bmCorrupt.parsed?.diagnostic || '').length > 0, 'bookmarks_get corrupt JSON includes diagnostic')
  r.eq(JSON.stringify(snapshotDir(ws)), JSON.stringify(wsBeforeReadOnly), 'bookmarks save/corrupt fallback causes ZERO workspace writes')

  // 7. Daily Note auto-template (`templates/daily.ad`) + exclusive create (never overwrites!)
  const daily1 = await apiJson(sess.baseUrl, '/api/daily_note', {})
  const dailyRel = String(daily1.parsed || '').trim()
  r.check(/^\d{4}_\d{2}_\d{2}\.ad$/.test(dailyRel), 'daily_note returns YYYY_MM_DD.ad path', dailyRel)
  const dailyAbs = path.join(ws, dailyRel)
  r.eq(fs.existsSync(dailyAbs), true, 'daily note file created on disk')
  const dailyContent1 = fs.readFileSync(dailyAbs, 'utf8')
  const expectedDate = dailyRel.slice(0, 10).replace(/_/g, '-')
  r.check(
    dailyContent1.includes(`# 每日模板 ${expectedDate}`) && !dailyContent1.includes('{{date}}') && !dailyContent1.includes('{{time}}'),
    'new daily note expanded templates/daily.ad variables',
    dailyContent1,
  )

  // Modify existing daily note and invoke /api/daily_note again -> MUST NOT overwrite!
  const customUserText = dailyContent1 + '\n用户手动修改内容 — 绝不可覆盖\n'
  fs.writeFileSync(dailyAbs, customUserText, 'utf8')
  const daily2 = await apiJson(sess.baseUrl, '/api/daily_note', {})
  r.eq(String(daily2.parsed || '').trim(), dailyRel, 'second daily_note call returns existing path')
  r.eq(fs.readFileSync(dailyAbs, 'utf8'), customUserText, 'second daily_note call NEVER overwrites existing daily note')
} finally {
  await sess.stop()
  fs.rmSync(tmpRoot, { recursive: true, force: true })
}

r.finish({ wallMs: Math.round(t0() - started), prepMs: sess.prepMs })
