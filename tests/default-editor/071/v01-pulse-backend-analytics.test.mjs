// tests/default-editor/071/v01-pulse-backend-analytics.test.mjs
// V-01/AC-01: Pure read-only backend analytics verification for GET /api/vault_pulse:
//   - Multi-folder .ad/.md docs, consecutive daily/YYYY-MM-DD.ad notes, Frontmatter updated/date,
//     and mtime fallback date attribution
//   - Resolved [[wikilink]] centrality (in_degree, out_degree, degree, total_links, top_hubs)
//   - Open/done tasks & completion % (skipping FM & fenced code)
//   - CJK + ASCII word counts outside FM
//   - current_streak (including yesterday-preserving streak when today has 0 docs) & longest_streak
//   - Exact 365-day consecutive monotonic heatmap array
//   - Dotdir / symlink / non-UTF-8 exclusion
//   - Empty workspace zero div-by-zero & STRICT ZERO DISK WRITES
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { recorder, snapshotDir, t0 } from './lib/recorder.mjs'
import { BACK_PORT, startBackendOnly } from './lib/session.mjs'

const CASE_ID = '071-v01-pulse-backend-analytics'
const r = recorder(CASE_ID)

function localYmd(deltaDays = 0) {
  const d = new Date()
  d.setDate(d.getDate() + deltaDays)
  const y = String(d.getFullYear()).padStart(4, '0')
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function localNoonDate(deltaDays = 0) {
  const d = new Date()
  d.setDate(d.getDate() + deltaDays)
  d.setHours(12, 0, 0, 0)
  return d
}

async function getPulse(baseUrl) {
  const res = await fetch(`${baseUrl}/api/vault_pulse`)
  const txt = await res.text()
  let parsed = JSON.parse(txt)
  if (typeof parsed === 'string') parsed = JSON.parse(parsed)
  return { status: res.status, data: parsed }
}

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jade071-v01-'))
const ws1 = path.join(tmpRoot, 'ws-rich')
const ws2 = path.join(tmpRoot, 'ws-yesterday-streak')
const ws3 = path.join(tmpRoot, 'ws-empty')
const outsideFile = path.join(tmpRoot, 'outside-secret.ad')

fs.mkdirSync(path.join(ws1, 'daily'), { recursive: true })
fs.mkdirSync(path.join(ws1, 'notes'), { recursive: true })
fs.mkdirSync(path.join(ws1, '.hidden'), { recursive: true })
fs.mkdirSync(path.join(ws1, '.auto-jade'), { recursive: true })
fs.mkdirSync(path.join(ws2, 'daily'), { recursive: true })
fs.mkdirSync(ws3, { recursive: true })

fs.writeFileSync(outsideFile, '# Outside Secret\n\nNever read #leak\n', 'utf8')

const today = localYmd(0)
const d1 = localYmd(-1)
const d2 = localYmd(-2)
const d5 = localYmd(-5)
const d6 = localYmd(-6)
const d7 = localYmd(-7)
const d8 = localYmd(-8)
const d10 = localYmd(-10)
const d12 = localYmd(-12)
const d15 = localYmd(-15)

// 1. Consecutive daily notes: today, d1, d2 (current_streak = 3)
fs.writeFileSync(
  path.join(ws1, 'daily', `${today}.ad`),
  [
    '# 今日复盘',
    '回顾 [[架构总览|核心架构]] 与 [[编译器设计#词法分析]] 进展。',
    '- [ ] 补全热力图用例 #日报',
    '- [x] 完成语法设计',
  ].join('\n') + '\n',
  'utf8',
)
fs.writeFileSync(
  path.join(ws1, 'daily', `${d1}.ad`),
  '# 昨日日志\n同步 [[架构总览]] 进度 #日报\n',
  'utf8',
)
fs.writeFileSync(
  path.join(ws1, 'daily', `${d2}.ad`),
  '# 前日记录\n整理思路 #日报\n',
  'utf8',
)

// 2. Earlier 4-day streak (d5..d8 -> longest_streak = 4 > current_streak = 3)
for (const dk of [d5, d6, d7, d8]) {
  fs.writeFileSync(
    path.join(ws1, 'daily', `${dk}.ad`),
    `# 日记 ${dk}\n持续输出 AutoPulse 笔记 #日报\n`,
    'utf8',
  )
}

// 3. Hub doc in notes/ with Frontmatter title (with quotes!), updated date, tags, tasks, wikilinks, code fence & inline backtick traps
fs.writeFileSync(
  path.join(ws1, 'notes', '架构总览.ad'),
  [
    '---',
    'title: "知识库 \\"架构\\" 总览"',
    `updated: ${d10}`,
    'tags:',
    '  - 架构',
    '  - AutoOS',
    '---',
    '',
    '# 忽略这个H1因为FM有title',
    '连接 [[编译器设计]] 与 [[README]]，含 #核心 标签与 `#inline_fake` 及 `[[InlineFake]]`。',
    '- [ ] 验证核心指标',
    '- [x] 完成零写盘设计',
    '- [x] 完成 RFC8259 转义',
    '```markdown',
    '- [ ] 围栏内假任务 #fake_tag [[FakeLink]]',
    '```',
  ].join('\n') + '\n',
  'utf8',
)

// 4. Markdown doc in notes/ with Frontmatter `date` and H1 title fallback
fs.writeFileSync(
  path.join(ws1, 'notes', '编译器设计.md'),
  [
    '---',
    `date: ${d12}`,
    '---',
    '',
    '# 编译器核心设计',
    '参考 [[架构总览]] 完成词法与语法阶段 #编译 #架构',
    '- [x] 词法扫描器',
  ].join('\n') + '\n',
  'utf8',
)

// 5. Root doc README.md using mtime fallback (set to d15 noon local time)
const readmePath = path.join(ws1, 'README.md')
fs.writeFileSync(
  readmePath,
  'AutoPulse 知识库 引擎 v1 链接到 [[架构总览]]。\n',
  'utf8',
)
const d15Time = localNoonDate(-15)
fs.utimesSync(readmePath, d15Time, d15Time)

// 6. Security boundary & exclusion traps in ws1
fs.writeFileSync(path.join(ws1, '.hidden', 'secret.ad'), '# Secret\n#secret_tag\n- [ ] hidden task\n', 'utf8')
fs.writeFileSync(path.join(ws1, '.auto-jade', 'internal.ad'), '# Internal\n#internal_tag\n', 'utf8')
fs.symlinkSync(outsideFile, path.join(ws1, 'notes', 'symlink_outside.ad'))
fs.writeFileSync(path.join(ws1, 'notes', 'binary_bad.ad'), Buffer.from([0xff, 0xfe, 0x00, 0x80, 0xc3, 0x28]))
fs.writeFileSync(path.join(ws1, 'notes', 'ignore.txt'), 'plain text ignored\n', 'utf8')

// ws2: yesterday-preserving streak (active on d1 and d2, 0 docs today!)
fs.writeFileSync(path.join(ws2, 'daily', `${d1}.ad`), '# 昨日笔记\n坚持写作第一天\n', 'utf8')
fs.writeFileSync(path.join(ws2, 'daily', `${d2}.ad`), '# 前日笔记\n坚持写作第二天\n', 'utf8')

const start = t0()

try {
  // === Phase 1: Rich workspace ===
  const snap1Before = snapshotDir(ws1)
  const b1 = await startBackendOnly('v01-rich', { ws: ws1, backPort: BACK_PORT })
  try {
    const { status, data } = await getPulse(b1.baseUrl)
    r.eq(status, 200, 'rich workspace GET /api/vault_pulse returns HTTP 200')
    r.eq(data.ok, true, 'rich workspace response ok === true')
    r.eq(data.today, today, 'today matches local YYYY-MM-DD')

    r.eq(data.total_docs, 10, 'total_docs counts exactly 10 valid docs (dotdirs/symlinks/non-UTF-8 excluded)')
    r.eq(data.ad_docs, 8, 'ad_docs === 8')
    r.eq(data.md_docs, 2, 'md_docs === 2')
    r.check(data.total_words > 100, 'total_words counts CJK chars + ASCII words outside FM', data.total_words)

    // Tasks: 2 open (daily/today + notes/架构总览), 4 done (daily/today + 2 in 架构总览 + 1 in 编译器设计)
    r.eq(data.tasks_open, 2, 'tasks_open === 2 (code fence task excluded)')
    r.eq(data.tasks_done, 4, 'tasks_done === 4')
    r.eq(data.task_completion_pct, 67, 'task_completion_pct === 67')

    // Wikilink centrality:
    // daily/today -> 架构总览, 编译器设计 (2)
    // daily/d1 -> 架构总览 (1)
    // notes/架构总览 -> 编译器设计, README (2)
    // notes/编译器设计 -> 架构总览 (1)
    // README -> 架构总览 (1)
    // Total links = 7; 架构总览: in=4, out=2, degree=6
    r.eq(data.total_links, 7, 'total_links === 7 (resolved wikilinks outside code fences/inline backticks)')
    r.check(Array.isArray(data.top_hubs) && data.top_hubs.length === 10, 'top_hubs returns top 10 hubs')
    const hub0 = data.top_hubs[0]
    r.eq(hub0?.path, 'notes/架构总览.ad', 'top hub #1 is notes/架构总览.ad')
    r.eq(hub0?.title, '知识库 "架构" 总览', 'RFC 8259 json.encode preserves quoted YAML title')
    r.eq(hub0?.in_degree, 4, 'top hub #1 in_degree === 4')
    r.eq(hub0?.out_degree, 2, 'top hub #1 out_degree === 2')
    r.eq(hub0?.degree, 6, 'top hub #1 degree === 6')

    const compHub = data.top_hubs.find((h) => h.path === 'notes/编译器设计.md')
    r.eq(compHub?.title, '编译器核心设计', 'H1 fallback title works when YAML title absent')
    r.eq(compHub?.in_degree, 2, 'notes/编译器设计.md in_degree === 2')
    r.eq(compHub?.out_degree, 1, 'notes/编译器设计.md out_degree === 1')

    // 365-day heatmap invariants
    r.eq(Array.isArray(data.heatmap) ? data.heatmap.length : -1, 365, 'heatmap has exactly 365 days')
    r.eq(data.heatmap[364]?.date, today, 'heatmap[364].date === today')
    let monotonic = true
    for (let i = 1; i < data.heatmap.length; i++) {
      if (!(data.heatmap[i - 1].date < data.heatmap[i].date)) {
        monotonic = false
        break
      }
    }
    r.check(monotonic, 'heatmap dates are strictly ascending oldest -> newest')
    const cellToday = data.heatmap.find((c) => c.date === today)
    const cellD10 = data.heatmap.find((c) => c.date === d10)
    const cellD12 = data.heatmap.find((c) => c.date === d12)
    const cellD15 = data.heatmap.find((c) => c.date === d15)
    r.check(cellToday?.docs === 1 && cellToday?.paths?.includes(`daily/${today}.ad`) && cellToday?.level >= 1, 'daily/YYYY-MM-DD.ad attributed to today', cellToday)
    r.check(cellD10?.docs === 1 && cellD10?.paths?.includes('notes/架构总览.ad'), 'Frontmatter updated attributed to d10', cellD10)
    r.check(cellD12?.docs === 1 && cellD12?.paths?.includes('notes/编译器设计.md'), 'Frontmatter date attributed to d12', cellD12)
    r.check(cellD15?.docs === 1 && cellD15?.paths?.includes('README.md'), 'mtime fallback attributed README.md to d15', cellD15)

    // Streaks & active days
    r.eq(data.active_days, 10, 'active_days === 10')
    r.eq(data.current_streak, 3, 'current_streak === 3 (today, d1, d2)')
    r.eq(data.longest_streak, 4, 'longest_streak === 4 (d5..d8)')

    // Folders distribution
    r.eq(data.folders?.[0]?.folder, 'daily', 'top folder is daily')
    r.eq(data.folders?.[0]?.count, 7, 'daily folder count === 7')
    r.eq(data.folders?.[1]?.folder, 'notes', 'second folder is notes')
    r.eq(data.folders?.[1]?.count, 2, 'notes folder count === 2')
    r.eq(data.folders?.[2]?.folder, '(根目录)', 'root files grouped under (根目录)')
    r.eq(data.folders?.[2]?.count, 1, '(根目录) count === 1')

    // Tags
    const tagNames = (data.top_tags ?? []).map((t) => t.tag)
    r.check(tagNames.includes('日报') && tagNames.includes('架构') && tagNames.includes('AutoOS') && tagNames.includes('核心') && tagNames.includes('编译'), 'top_tags merges YAML & inline tags', tagNames)
    r.check(!tagNames.includes('fake_tag') && !tagNames.includes('inline_fake') && !tagNames.includes('secret_tag') && !tagNames.includes('internal_tag') && !tagNames.includes('leak'), 'excluded traps never leak into top_tags', tagNames)
    const allPaths = (data.top_hubs ?? []).map((h) => h.path)
    r.check(!allPaths.some((p) => p.includes('.hidden') || p.includes('.auto-jade') || p.includes('symlink_outside') || p.includes('binary_bad')), 'dotdirs, symlinks, and non-UTF-8 files excluded')
  } finally {
    await b1.stop()
  }
  r.eq(snapshotDir(ws1), snap1Before, 'rich workspace STRICT ZERO DISK WRITES')

  // === Phase 2: Yesterday-preserving streak ===
  const snap2Before = snapshotDir(ws2)
  const b2 = await startBackendOnly('v01-yday', { ws: ws2, backPort: BACK_PORT + 1 })
  try {
    const { data } = await getPulse(b2.baseUrl)
    r.eq(data.ok, true, 'yesterday-streak workspace ok === true')
    r.eq(data.heatmap?.[364]?.docs, 0, 'today has 0 docs in yesterday-streak workspace')
    r.eq(data.current_streak, 2, 'current_streak preserves 2-day streak ending yesterday')
    r.eq(data.longest_streak, 2, 'longest_streak === 2')
  } finally {
    await b2.stop()
  }
  r.eq(snapshotDir(ws2), snap2Before, 'yesterday-streak workspace STRICT ZERO DISK WRITES')

  // === Phase 3: Empty workspace (zero div-by-zero, 365 zero-level cells, zero writes) ===
  const snap3Before = snapshotDir(ws3)
  const b3 = await startBackendOnly('v01-empty', { ws: ws3, backPort: BACK_PORT + 2 })
  try {
    const { data } = await getPulse(b3.baseUrl)
    r.eq(data.ok, true, 'empty workspace ok === true')
    r.eq(data.total_docs, 0, 'empty workspace total_docs === 0')
    r.eq(data.task_completion_pct, 0, 'empty workspace task_completion_pct === 0 (zero div-by-zero)')
    r.eq(data.current_streak, 0, 'empty workspace current_streak === 0')
    r.eq(data.longest_streak, 0, 'empty workspace longest_streak === 0')
    r.eq(data.heatmap?.length, 365, 'empty workspace heatmap has 365 cells')
    r.check((data.heatmap ?? []).every((c) => c.docs === 0 && c.level === 0 && c.words === 0), 'empty workspace all 365 heatmap cells are level 0')
    r.eq(data.folders?.length, 0, 'empty workspace folders === []')
    r.eq(data.top_tags?.length, 0, 'empty workspace top_tags === []')
    r.eq(data.top_hubs?.length, 0, 'empty workspace top_hubs === []')
  } finally {
    await b3.stop()
  }
  r.eq(snapshotDir(ws3), snap3Before, 'empty workspace STRICT ZERO DISK WRITES')
} finally {
  fs.rmSync(tmpRoot, { recursive: true, force: true })
}

const out = r.done(Math.round(t0() - start))
if (!out.ok) process.exit(1)
