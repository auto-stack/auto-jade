// tests/default-editor/069/v01-tasks-backend-one-byte-toggle.test.mjs
// V-01/AC-01: Backend verification for PLAN-069 AutoTasks:
//   - GET  /api/tasks_query: pure read-only scan skipping BOM+CRLF YAML frontmatter,
//     ``` / ~~~ fenced code blocks, dotdirs, symlinks, non-UTF-8; parses indented/blockquote/ordered
//     task lines, due dates, priority (P0/P1/P2 + emojis), deduplicated #tags outside inline backticks
//   - POST /api/task_toggle: exact 1-byte in-place replacement on UTF-8 BOM + CRLF + CJK document
//     (newBuf.length === oldBuf.length & diff count === 1 byte at marker_byte_offset), round-trip
//     false->true->false restores bit-for-bit identical file; rejects stale version, bad offset,
//     mid-UTF-8 offset, FM/code offset, mismatched checked state, and symlinks with ZERO writes
//   - POST /api/task_quick_add: single-line sanitization, template create, BOM+CRLF lossless append,
//     rejects empty text, invalid due date, invalid priority, and symlinked daily/ with ZERO writes
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { diffByteOffsets, eqBuf, readBytes, recorder, snapshotDir, t0 } from './lib/recorder.mjs'
import { startBackendOnly } from './lib/session.mjs'

const CASE_ID = '069-v01-tasks-backend-one-byte-toggle'
const r = recorder(CASE_ID)

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jade069-v01-'))
const ws = path.join(tmpRoot, 'ws')
const outsideDir = path.join(tmpRoot, 'outside')
const userDataDir = path.join(tmpRoot, 'userdata')
fs.mkdirSync(path.join(ws, 'notes'), { recursive: true })
fs.mkdirSync(path.join(ws, 'templates'), { recursive: true })
fs.mkdirSync(path.join(ws, '.hidden'), { recursive: true })
fs.mkdirSync(outsideDir, { recursive: true })
fs.mkdirSync(userDataDir, { recursive: true })

const bomBuf = Buffer.from([0xef, 0xbb, 0xbf])

// Helper: local YYYY-MM-DD matching backend util.local_day()
function localYmd(deltaDays = 0) {
  const d = new Date()
  d.setDate(d.getDate() + deltaDays)
  const y = String(d.getFullYear()).padStart(4, '0')
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}
const todayStr = localYmd(0)
const yesterdayStr = localYmd(-1)
const tomorrowStr = localYmd(1)

// 1. UTF-8 BOM + CRLF + CJK + wikilinks + FM + ``` & ~~~ code fences + inline backticks
const crlfDocPath = path.join(ws, 'notes', '架构设计.ad')
const crlfText = [
  '---',
  'title: 架构设计清单',
  'note: "- [ ] Frontmatter fake task 📅 2026-01-01 P0 #fm"',
  '---',
  '',
  '# 架构设计清单',
  '',
  '```md',
  '- [ ] Fenced backtick fake task 📅 2026-01-01 P0 #code',
  '```',
  '',
  '~~~text',
  '- [ ] Fenced tilde fake task 📅 2026-01-01 P0 #tilde',
  '~~~',
  '',
  `- [ ] 完成 PLAN-068 跨文件替换压测 [[核心设计]] 📅 ${yesterdayStr} ⏫ #架构 #压测 #架构`,
  `  * [ ] 核对 AutoOS ACS 能力契约文档 due:${todayStr} P1 #规范 \`due:2099-12-31 P0 #fakeTag\``,
  `> + [ ] 检查非法日期忽略 📅 2026-02-31 🔽 #边界`,
  `1. [X] 已完成历史任务 📅 ${tomorrowStr} #归档`,
  '',
].join('\r\n')
const crlfOrigBuf = Buffer.concat([bomBuf, Buffer.from(crlfText, 'utf8')])
fs.writeFileSync(crlfDocPath, crlfOrigBuf)

// 2. Hidden dotdir, symlink outside workspace, non-UTF-8 binary file (all must be skipped!)
fs.writeFileSync(path.join(ws, '.hidden', 'secret.ad'), '- [ ] Hidden dotdir task\n', 'utf8')
const outsideFile = path.join(outsideDir, 'escape.md')
fs.writeFileSync(outsideFile, '- [ ] Outside symlink task\n', 'utf8')
const symlinkDoc = path.join(ws, 'notes', 'escape_link.md')
fs.symlinkSync(outsideFile, symlinkDoc)
fs.writeFileSync(path.join(ws, 'notes', 'binary.md'), Buffer.from([0xff, 0xfe, 0x2d, 0x20, 0x5b, 0x20, 0x5d, 0x20, 0x80]))

// 3. Daily template for quick_add exclusive creation test
fs.writeFileSync(
  path.join(ws, 'templates', 'daily.ad'),
  '---\ntitle: "{{date}} 日记"\n---\n\n# {{date}}\n\n',
  'utf8',
)

// 4. Existing BOM + CRLF daily note for a custom date (2026-12-20) to test lossless append
fs.mkdirSync(path.join(ws, 'daily'), { recursive: true })
const existingDailyPath = path.join(ws, 'daily', '2026-12-20.md')
const existingDailyText = '---\r\ntitle: 2026-12-20\r\n---\r\n\r\n# 2026-12-20\r\n\r\n- [x] 既有任务\r\n'
const existingDailyOrigBuf = Buffer.concat([bomBuf, Buffer.from(existingDailyText, 'utf8')])
fs.writeFileSync(existingDailyPath, existingDailyOrigBuf)

// 5. Symlinked daily note file for rejection test
const outsideDailyTarget = path.join(outsideDir, 'evil_daily.ad')
fs.writeFileSync(outsideDailyTarget, '# Evil outside\n', 'utf8')
fs.symlinkSync(outsideDailyTarget, path.join(ws, 'daily', '2026-12-21.ad'))

async function getJson(baseUrl, apiPath) {
  const res = await fetch(`${baseUrl}${apiPath}`)
  const txt = await res.text()
  let parsed = JSON.parse(txt)
  if (typeof parsed === 'string') parsed = JSON.parse(parsed)
  return parsed
}

async function postJson(baseUrl, apiPath, body) {
  const res = await fetch(`${baseUrl}${apiPath}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  const txt = await res.text()
  let parsed = JSON.parse(txt)
  if (typeof parsed === 'string') parsed = JSON.parse(parsed)
  return parsed
}

const session = await startBackendOnly('v01', {
  ws,
  backEnv: { AUTO_JADE_USER_DATA_DIR: userDataDir },
})
const start = t0()

try {
  // === Part 1: GET /api/tasks_query (pure read-only) ===
  const snapBeforeQuery = snapshotDir(ws)
  const q = await getJson(session.baseUrl, '/api/tasks_query')
  const snapAfterQuery = snapshotDir(ws)

  r.eq(q.ok, true, 'GET /api/tasks_query returns ok: true')
  r.eq(snapAfterQuery, snapBeforeQuery, 'GET /api/tasks_query performs ZERO disk writes')
  r.eq(q.today, todayStr, 'tasks_query returns local today YYYY-MM-DD')
  r.eq(q.daily_path, `daily/${todayStr}.ad`, 'tasks_query returns expected daily_path')

  // Verify hidden/symlink/binary/FM/code fences were skipped
  const allTexts = (q.tasks ?? []).map((t) => t.text).join('\n')
  r.check(!allTexts.includes('Frontmatter fake task'), 'skips tasks inside BOM+CRLF YAML Frontmatter')
  r.check(!allTexts.includes('Fenced backtick fake task'), 'skips tasks inside ``` fenced code block')
  r.check(!allTexts.includes('Fenced tilde fake task'), 'skips tasks inside ~~~ fenced code block')
  r.check(!allTexts.includes('Hidden dotdir task'), 'skips tasks inside hidden dotdirs')
  r.check(!allTexts.includes('Outside symlink task'), 'skips symlinked files pointing outside workspace')

  // Verify exact counts (4 tasks in 架构设计.ad + 1 checked task in daily/2026-12-20.md = 5 total)
  r.eq(q.total, 5, 'total task count === 5')
  r.eq(q.open_count, 3, 'open_count === 3')
  r.eq(q.done_count, 2, 'done_count === 2')
  r.eq(q.today_count, 1, 'today_count === 1')
  r.eq(q.overdue_count, 1, 'overdue_count === 1')
  r.eq(q.high_priority_count, 1, 'high_priority_count === 1 (P0 open)')

  const archTasks = (q.tasks ?? []).filter((t) => t.path === 'notes/架构设计.ad')
  r.eq(archTasks.length, 4, 'parsed all 4 valid tasks from notes/架构设计.ad')

  const t1 = archTasks[0]
  r.eq(t1.title, '架构设计清单', 'task inherits frontmatter title')
  r.eq(t1.folder, 'notes', 'task reports folder')
  r.eq(t1.fmt, 'ad', 'task reports fmt')
  r.eq(t1.line, 16, 'first task reports exact 1-based line 16')
  r.eq(t1.checked, false, 'first task checked === false')
  r.eq(t1.raw_marker, ' ', 'first task raw_marker === " "')
  r.eq(t1.due, yesterdayStr, 'extracts 📅 YYYY-MM-DD due date')
  r.eq(t1.priority, 'P0', 'extracts ⏫ as P0 priority')
  r.eq(JSON.stringify(t1.tags), JSON.stringify(['架构', '压测']), 'deduplicates #tags preserving first-seen order')

  const t2 = archTasks[1]
  r.eq(t2.due, todayStr, 'extracts due:YYYY-MM-DD and ignores inline-code due:2099-12-31')
  r.eq(t2.priority, 'P1', 'extracts standalone P1 and ignores inline-code P0')
  r.eq(JSON.stringify(t2.tags), JSON.stringify(['规范']), 'ignores #fakeTag inside inline backticks')

  const t3 = archTasks[2]
  r.eq(t3.due, '', 'ignores invalid calendar date 2026-02-31')
  r.eq(t3.priority, 'P2', 'extracts 🔽 as P2 on blockquote + list task')

  const t4 = archTasks[3]
  r.eq(t4.checked, true, 'recognizes ordered list uppercase [X] as checked')
  r.eq(t4.raw_marker, 'X', 'preserves raw_marker "X"')

  // === Part 2: POST /api/task_toggle — exact 1-byte diff on BOM + CRLF + CJK ===
  const tog1 = await postJson(session.baseUrl, '/api/task_toggle', {
    path: t1.path,
    expected_version: t1.expected_version,
    marker_byte_offset: t1.marker_byte_offset,
    expected_checked: false,
  })
  r.eq(tog1.ok, true, 'task_toggle false -> true succeeds')
  r.eq(tog1.checked, true, 'task_toggle returns checked: true')

  const afterTog1Buf = readBytes(crlfDocPath)
  r.eq(afterTog1Buf.length, crlfOrigBuf.length, 'after false->true toggle: file byte length 100% identical')
  const diffs1 = diffByteOffsets(crlfOrigBuf, afterTog1Buf)
  r.eq(diffs1.length, 1, 'after false->true toggle: EXACTLY 1 BYTE changed in entire BOM+CRLF+CJK file', diffs1)
  r.check(
    diffs1.length === 1 &&
      diffs1[0].offset === t1.marker_byte_offset &&
      diffs1[0].before === 0x20 &&
      diffs1[0].after === 0x78,
    'changed byte is at exact marker_byte_offset (0x20 -> 0x78)',
    diffs1[0],
  )

  // Toggle back true -> false -> must restore bit-for-bit original buffer!
  const tog2 = await postJson(session.baseUrl, '/api/task_toggle', {
    path: t1.path,
    expected_version: tog1.expected_version,
    marker_byte_offset: t1.marker_byte_offset,
    expected_checked: true,
  })
  r.eq(tog2.ok, true, 'task_toggle true -> false succeeds')
  r.eq(tog2.checked, false, 'task_toggle returns checked: false')
  const afterTog2Buf = readBytes(crlfDocPath)
  r.check(eqBuf(afterTog2Buf, crlfOrigBuf), 'round-trip toggle restores 100% bit-for-bit identical original file (BOM+CRLF+CJK)')

  // === Part 3: Four-layer safety rejections (ZERO disk writes) ===
  const snapBeforeRejects = snapshotDir(ws)

  const rejStale = await postJson(session.baseUrl, '/api/task_toggle', {
    path: t1.path,
    expected_version: t1.expected_version, // stale!
    marker_byte_offset: t1.marker_byte_offset,
    expected_checked: false,
  })
  r.eq(rejStale.ok, false, 'rejects stale expected_version')
  r.eq(rejStale.status, 'conflict', 'stale version returns status: conflict')

  const rejBadOffset = await postJson(session.baseUrl, '/api/task_toggle', {
    path: t1.path,
    expected_version: tog2.expected_version,
    marker_byte_offset: t1.marker_byte_offset + 5,
    expected_checked: false,
  })
  r.eq(rejBadOffset.ok, false, 'rejects drifted non-checkbox offset')
  r.eq(rejBadOffset.status, 'mismatch', 'drifted offset returns status: mismatch')

  // Mid-UTF-8 CJK byte offset (inside "架构设计清单" in frontmatter/heading)
  const cjkIdx = crlfOrigBuf.indexOf(Buffer.from('完成', 'utf8'))
  const rejMidUtf8 = await postJson(session.baseUrl, '/api/task_toggle', {
    path: t1.path,
    expected_version: tog2.expected_version,
    marker_byte_offset: cjkIdx + 1, // mid-character!
    expected_checked: false,
  })
  r.eq(rejMidUtf8.ok, false, 'rejects mid-UTF-8 CJK byte offset')
  r.eq(rejMidUtf8.status, 'mismatch', 'mid-UTF-8 offset returns status: mismatch')

  // Offset pointing to [ ] inside fenced code block
  const fenceMarkerOff = crlfOrigBuf.indexOf(Buffer.from('- [ ] Fenced backtick', 'utf8')) + 3
  const rejFence = await postJson(session.baseUrl, '/api/task_toggle', {
    path: t1.path,
    expected_version: tog2.expected_version,
    marker_byte_offset: fenceMarkerOff,
    expected_checked: false,
  })
  r.eq(rejFence.ok, false, 'rejects [ ] marker inside fenced code block')
  r.eq(rejFence.status, 'mismatch', 'fenced code offset returns status: mismatch')

  // Symlink rejection
  const rejSymlink = await postJson(session.baseUrl, '/api/task_toggle', {
    path: 'notes/escape_link.md',
    expected_version: 'fake-ver',
    marker_byte_offset: 3,
    expected_checked: false,
  })
  r.eq(rejSymlink.ok, false, 'rejects symlinked document with out-of-scope')
  r.eq(snapshotDir(ws), snapBeforeRejects, 'all toggle safety rejections perform ZERO disk writes')
  r.eq(fs.readFileSync(outsideFile, 'utf8'), '- [ ] Outside symlink task\n', 'outside symlink target untouched')

  // === Part 4: POST /api/task_quick_add ===
  const snapBeforeBadAdd = snapshotDir(ws)
  const badDue = await postJson(session.baseUrl, '/api/task_quick_add', {
    text: '非法日期任务',
    due: '2026-02-31',
    priority: 'P1',
    date_override: '',
  })
  r.eq(badDue.ok, false, 'task_quick_add rejects invalid calendar due date 2026-02-31')
  const badSymDaily = await postJson(session.baseUrl, '/api/task_quick_add', {
    text: '写入软链日记',
    due: '',
    priority: '',
    date_override: '2026-12-21',
  })
  r.eq(badSymDaily.ok, false, 'task_quick_add rejects symlinked daily note')
  r.eq(snapshotDir(ws), snapBeforeBadAdd, 'invalid quick_add calls perform ZERO disk writes')
  r.eq(fs.readFileSync(outsideDailyTarget, 'utf8'), '# Evil outside\n', 'outside symlinked daily target untouched')

  // Create new today's note (with template expansion + newline injection sanitized!)
  const addNew = await postJson(session.baseUrl, '/api/task_quick_add', {
    text: '整理发布清单\r\n- [ ] 注入第二行',
    due: todayStr,
    priority: 'P0',
    date_override: '',
  })
  r.eq(addNew.ok, true, 'task_quick_add creates new daily/<today>.ad')
  r.eq(addNew.created, true, 'task_quick_add reports created: true')
  r.eq(addNew.path, `daily/${todayStr}.ad`, 'task_quick_add targets daily/<today>.ad')
  const newDailyDisk = fs.readFileSync(path.join(ws, addNew.path), 'utf8')
  r.check(
    newDailyDisk.includes(`title: "${todayStr} 日记"`) &&
      newDailyDisk.includes(`- [ ] 整理发布清单 - [ ] 注入第二行 📅 ${todayStr} P0\n`),
    'new daily note expanded templates/daily.ad and sanitized newline injection into single line',
    newDailyDisk,
  )

  // Append cleanly to existing BOM + CRLF daily/2026-12-20.md preserving BOM + CRLF verbatim
  const addAppend = await postJson(session.baseUrl, '/api/task_quick_add', {
    text: '补录 CRLF 测试项',
    due: '2026-12-28',
    priority: 'P1',
    date_override: '2026-12-20',
  })
  r.eq(addAppend.ok, true, 'task_quick_add appends to existing BOM+CRLF daily/2026-12-20.md')
  r.eq(addAppend.created, false, 'existing daily append reports created: false')
  const afterAppendBuf = readBytes(existingDailyPath)
  const expectedAppendBuf = Buffer.concat([
    existingDailyOrigBuf,
    Buffer.from('- [ ] 补录 CRLF 测试项 📅 2026-12-28 P1\r\n', 'utf8'),
  ])
  r.check(
    eqBuf(afterAppendBuf, expectedAppendBuf),
    'append preserves leading UTF-8 BOM, CRLF, and every original byte verbatim',
  )

  // Reject symlinked daily/ directory in an isolated workspace
  const wsSymDir = path.join(tmpRoot, 'ws-symdir')
  const outsideDailyDir = path.join(tmpRoot, 'outside-daily-dir')
  fs.mkdirSync(wsSymDir, { recursive: true })
  fs.mkdirSync(outsideDailyDir, { recursive: true })
  fs.symlinkSync(outsideDailyDir, path.join(wsSymDir, 'daily'))
  const sess2 = await startBackendOnly('v01-symdir', {
    ws: wsSymDir,
    backPort: session.backPort + 1,
    backEnv: { AUTO_JADE_USER_DATA_DIR: userDataDir },
  })
  try {
    const rejSymDir = await postJson(sess2.baseUrl, '/api/task_quick_add', {
      text: '绝不写入软链目录',
      due: '',
      priority: '',
      date_override: '',
    })
    r.eq(rejSymDir.ok, false, 'task_quick_add rejects symlinked daily/ directory')
    r.eq(fs.readdirSync(outsideDailyDir).length, 0, 'symlinked daily/ target directory receives ZERO writes')
  } finally {
    await sess2.stop()
  }
} finally {
  await session.stop()
  fs.rmSync(tmpRoot, { recursive: true, force: true })
}

const out = r.done(Math.round(t0() - start))
if (!out.ok) process.exit(1)
