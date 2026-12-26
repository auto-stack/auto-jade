// tests/default-editor/076/v01-autoquery-backend.test.mjs
// V-01/AC-01: Generated Rust HTTP backend verification for PLAN-076 AutoQuery:
//   - POST /api/autoquery_eval is 100% PURE READ-ONLY (strict ZERO writes to workspace & userDataDir)
//   - Evaluates declarative ```autoquery DSL (CRLF/LF, comments, blank lines) and structured JSON inputs
//   - Supports all 4 views: table, list, tasks, metrics (+ group_by & metric_field sum/avg/min/max)
//   - Supports from folder scoping & compound where predicates:
//     tag, status, priority, ext, has:tasks, has:links, min_words, contains, -path,
//     custom Frontmatter key=val, key!=val, key>=N, key<=N, key>N, key<N
//   - Deterministic sorting (numeric & string) with path tie-breaker + limit clamping [1, 200]
//   - Strictly skips BOM+CRLF Frontmatter, multi-length fenced code blocks, and inline backticks
//   - Strictly skips dotdirs (.hidden), symlinks escaping workspace, and non-UTF-8 files
//   - Rejects path traversal (../etc, /etc, .auto-jade/) and invalid DSL with structured errors[] & zero crashes
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { recorder, snapshotDir, t0 } from './lib/recorder.mjs'
import { startBackendOnly } from './lib/session.mjs'

const CASE_ID = '076-v01-autoquery-backend'
const r = recorder(CASE_ID)

async function postJson(baseUrl, route, body) {
  const payload =
    route === '/api/autoquery_eval'
      ? {
          query_text: String(body.query_text ?? ''),
          view_type: String(body.view_type ?? body.view ?? ''),
          from: String(body.from ?? ''),
          where_expr: String(body.where_expr ?? body.where ?? ''),
          fields: String(body.fields ?? ''),
          sort: String(body.sort ?? ''),
          limit: Number(body.limit ?? 0) || 0,
          metric_field: String(body.metric_field ?? ''),
          group_by: String(body.group_by ?? ''),
        }
      : body
  const res = await fetch(`${baseUrl}${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const txt = await res.text()
  let parsed = JSON.parse(txt)
  if (typeof parsed === 'string') parsed = JSON.parse(parsed)
  return parsed
}

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jade076-v01-'))
const ws = path.join(tmpRoot, 'ws')
const userDataDir = path.join(tmpRoot, 'userdata')
const outsideDoc = path.join(tmpRoot, 'outside-secret.ad')

fs.mkdirSync(path.join(ws, 'projects', 'archive'), { recursive: true })
fs.mkdirSync(path.join(ws, 'notes'), { recursive: true })
fs.mkdirSync(path.join(ws, '.hidden'), { recursive: true })
fs.mkdirSync(userDataDir, { recursive: true })

// Traps that MUST be skipped:
fs.writeFileSync(outsideDoc, '---\ntitle: "Outside Secret"\nstatus: in-progress\nscore: 999\n---\n# Secret\n', 'utf8')
fs.symlinkSync(outsideDoc, path.join(ws, 'projects', 'sym-escape.ad'))
fs.writeFileSync(path.join(ws, '.hidden', 'secret.ad'), '---\ntitle: "Hidden Dotdir"\nstatus: in-progress\n---\n# Hidden\n', 'utf8')
fs.writeFileSync(path.join(ws, 'projects', 'bad-utf8.md'), Buffer.from([0xff, 0xfe, 0x23, 0x20]))

// 1. projects/alpha.ad — UTF-8 BOM + CRLF Frontmatter, multi-length fences, inline backticks, tasks, wikilink
const alphaBuf = Buffer.concat([
  Buffer.from([0xef, 0xbb, 0xbf]),
  Buffer.from(
    [
      '---', // line 1
      'title: "Q4 核心算法引擎迭代方案"', // line 2
      'status: in-progress', // line 3
      'priority: high', // line 4
      'tags: [pkm, core]', // line 5
      'owner: alice', // line 6
      'score: 92', // line 7
      'updated: 2026-12-20', // line 8
      '---', // line 9
      '# Q4 核心算法引擎迭代方案', // line 10
      '', // line 11
      '本文讨论核心算法引擎并与 [[beta]] 协同演进 #engine。', // line 12
      '行内代码 `#faketag [[fake_target]]` 和 ``- [ ] fake inline task`` 必须被忽略。', // line 13
      '```markdown', // line 14
      '- [ ] fenced backtick fake task #fencetag', // line 15
      '[[fence_link]]', // line 16
      '```', // line 17
      '~~~~text', // line 18
      '- [x] fenced tilde fake task', // line 19
      '~~~~', // line 20
      '- [x] 完成查询解析器单测 P0 📅 2026-12-25 #pkm', // line 21
      '- [ ] 补充性能基准测试 P1 due:2026-12-30 #core', // line 22
    ].join('\r\n') + '\r\n',
    'utf8',
  ),
])
fs.writeFileSync(path.join(ws, 'projects', 'alpha.ad'), alphaBuf)

// 2. projects/beta.ad
fs.writeFileSync(
  path.join(ws, 'projects', 'beta.ad'),
  [
    '---',
    'title: "知识库多维查询组件架构"',
    'status: in-progress',
    'priority: high',
    'tags:',
    '  - core',
    'owner: bob',
    'score: 84.5',
    'updated: 2026-12-18',
    '---',
    '# 知识库多维查询组件架构',
    '',
    '依赖 [[alpha]] 提供的核心索引能力，支持表格与指标视图。',
    '- [x] 设计表格列排序交互 #ui',
    '- [x] 实现指标卡汇总',
    '- [ ] 完善构建器交互 P1',
  ].join('\n') + '\n',
  'utf8',
)

// 3. projects/gamma.md
fs.writeFileSync(
  path.join(ws, 'projects', 'gamma.md'),
  [
    '---',
    'title: "AutoQuery DSL 语法规范"',
    'status: review',
    'priority: medium',
    'tags: [core]',
    'owner: alice',
    'score: 75',
    'updated: 2026-12-15',
    '---',
    '# AutoQuery DSL 语法规范',
    '',
    '## HeadingWithoutTag #inheadingtag',
    '#starttag #secondtag',
    '定义纯文本声明式查询契约，严格零写盘。',
    '- [ ] 评审自定义属性过滤语法',
  ].join('\n') + '\n',
  'utf8',
)

// 4. projects/archive/old.ad
fs.writeFileSync(
  path.join(ws, 'projects', 'archive', 'old.ad'),
  [
    '---',
    'title: "已归档历史方案"',
    'status: done',
    'priority: low',
    'tags: [pkm]',
    'owner: carol',
    'score: 60',
    'updated: 2026-12-01',
    '---',
    '# 已归档历史方案',
    '',
    '归档记录。',
  ].join('\n') + '\n',
  'utf8',
)

// 5. notes/misc.md (links to alpha, outside projects/)
fs.writeFileSync(
  path.join(ws, 'notes', 'misc.md'),
  [
    '---',
    'title: "外部随笔引用"',
    'status: done',
    'priority: high',
    'tags: [pkm]',
    'owner: alice',
    'score: 95',
    'updated: 2026-12-22',
    '---',
    '# 外部随笔引用',
    '',
    '参考 [[alpha]] 的设计原则。',
  ].join('\n') + '\n',
  'utf8',
)

const wsSnap0 = snapshotDir(ws)
const udSnap0 = snapshotDir(userDataDir)

let sess = null
const startMs = t0()

try {
  sess = await startBackendOnly('v01', { ws, backEnv: { AUTO_JADE_DATA_DIR: userDataDir } })
  const base = sess.baseUrl

  // === 1. Declarative DSL (CRLF + comments) table view + from + where + sort + metric_field ===
  const q1 = [
    '# Q4 研发核心项目查询',
    '',
    'view: table',
    'from: projects/',
    'where: status=in-progress, tag=#core',
    'fields: title, status, priority, words, tasks, score, owner, in_links, out_links',
    'sort: score desc',
    'metric_field: score',
  ].join('\r\n')
  const res1 = await postJson(base, '/api/autoquery_eval', { query_text: q1 })
  r.eq(res1.ok, true, 'DSL table query returns ok=true')
  r.eq(res1.stats.scanned_docs, 5, 'Scans exactly 5 canonical non-symlink UTF-8 docs (skips dotdir/symlink/bad-utf8)')
  r.eq(res1.stats.total_matched, 2, 'Matches exactly 2 docs in projects/ with status=in-progress & tag=#core')
  r.eq(res1.rows.length, 2, 'Returns 2 rows')
  r.eq(res1.rows[0].path, 'projects/alpha.ad', 'Sorts numeric custom FM score desc: alpha (92) first')
  r.eq(res1.rows[1].path, 'projects/beta.ad', 'Sorts numeric custom FM score desc: beta (84.5) second')

  const alpha = res1.rows[0]
  r.eq(alpha.title, 'Q4 核心算法引擎迭代方案', 'Parses BOM+CRLF FM title accurately')
  r.eq(alpha.tasks_done, 1, 'Counts ONLY real body done task (ignores tilde fenced fake task)')
  r.eq(alpha.tasks_open, 1, 'Counts ONLY real body open task (ignores backtick fenced & inline-code fake tasks)')
  r.eq(alpha.task_pct, 50, 'Computes task completion pct = 50%')
  r.check(alpha.tags.includes('engine') && !alpha.tags.includes('faketag') && !alpha.tags.includes('fencetag'), 'Extracts inline #engine tag while skipping inline-code & fenced tags', { tags: alpha.tags })
  r.eq(alpha.out_links, 1, 'Counts ONLY real wikilink [[beta]] (skips inline-code & fenced links)')
  r.eq(alpha.in_links, 2, 'Resolves inbound wikilinks from beta.ad and notes/misc.md -> in_links=2')
  r.eq(alpha.cells.score, '92', 'Projects custom FM column score')
  r.eq(alpha.cells.owner, 'alice', 'Projects custom FM column owner')

  // Numeric metric_field aggregation
  r.eq(res1.metrics.doc_count, 2, 'metrics.doc_count = 2')
  r.eq(res1.metrics.high_priority_count, 2, 'metrics.high_priority_count = 2')
  r.eq(res1.metrics.tasks_done, 3, 'metrics.tasks_done = 3 (1 + 2)')
  r.eq(res1.metrics.tasks_open, 2, 'metrics.tasks_open = 2 (1 + 1)')
  r.eq(res1.metrics.task_completion_pct, 60, 'metrics.task_completion_pct = 60%')
  r.eq(res1.metrics.metric_field, 'score', 'metrics.metric_field = score')
  r.eq(res1.metrics.metric_count, 2, 'metrics.metric_count = 2')
  r.eq(res1.metrics.metric_sum, 176.5, 'metrics.metric_sum = 176.5 (92 + 84.5)')
  r.eq(res1.metrics.metric_avg, 88.25, 'metrics.metric_avg = 88.25')
  r.eq(res1.metrics.metric_min, 84.5, 'metrics.metric_min = 84.5')
  r.eq(res1.metrics.metric_max, 92, 'metrics.metric_max = 92')

  // === 2. List view with compound where predicates: -path, ext, has:tasks, has:links, min_words, contains, custom >= / != ===
  const q2 = [
    'view: list',
    'from: projects/',
    'where: -path=projects/archive/; ext=ad; has:tasks; has:links; min_words=5; contains=核心; score>=80; owner!=bob',
    'sort: words asc',
  ].join('\n')
  const res2 = await postJson(base, '/api/autoquery_eval', { query_text: q2 })
  r.eq(res2.ok, true, 'Compound where query returns ok=true')
  r.eq(res2.query.view, 'list', 'View parsed as list')
  r.eq(res2.rows.length, 1, 'Matches solely projects/alpha.ad after -path/ext/has:tasks/has:links/min_words/contains/score>=80/owner!=bob')
  r.eq(res2.rows[0].path, 'projects/alpha.ad', 'Matched row is projects/alpha.ad')

  // Test ext=md filtering
  const resMd = await postJson(base, '/api/autoquery_eval', { query_text: 'view: list\nfrom: projects/\nwhere: ext=md, score<=80' })
  r.eq(resMd.ok, true, 'ext=md + score<=80 returns ok=true')
  r.eq(resMd.rows.length, 1, 'Matches 1 .md doc in projects/ with score<=80')
  r.eq(resMd.rows[0].path, 'projects/gamma.md', 'Matched .md doc is projects/gamma.md')

  // F-04 Regression: line-start inline tags (#starttag #secondtag) extracted vs ATX heading hashes skipped
  const resStartTag = await postJson(base, '/api/autoquery_eval', { query_text: 'view: list\nwhere: tag=#starttag' })
  r.eq(resStartTag.ok, true, 'F-04: line-start tag=#starttag query returns ok=true')
  r.eq(resStartTag.rows.length, 1, 'F-04: line-start #starttag matches projects/gamma.md')
  r.check(
    resStartTag.rows[0]?.tags?.includes('starttag') && resStartTag.rows[0]?.tags?.includes('secondtag'),
    'F-04: extracts both #starttag and #secondtag from line start',
    { tags: resStartTag.rows[0]?.tags },
  )
  const resHeadingTag = await postJson(base, '/api/autoquery_eval', { query_text: 'view: list\nwhere: tag=#HeadingWithoutTag' })
  r.eq(resHeadingTag.rows.length, 0, 'F-04: ATX heading prefix (## HeadingWithoutTag) is NOT extracted as a tag')
  const resInHeadingTag = await postJson(base, '/api/autoquery_eval', { query_text: 'view: list\nwhere: tag=#inheadingtag' })
  r.eq(resInHeadingTag.rows.length, 1, 'F-04: inline #inheadingtag inside ATX heading IS extracted')

  // === 3. Tasks view: exact 1-based line numbers after BOM+CRLF frontmatter ===
  const resTasks = await postJson(base, '/api/autoquery_eval', {
    query_text: 'view: tasks\nfrom: projects/\nwhere: owner=alice\nsort: updated desc',
  })
  r.eq(resTasks.ok, true, 'Tasks view returns ok=true')
  r.eq(resTasks.tasks.length, 3, 'Returns 3 real tasks across alpha.ad (2) & gamma.md (1)')
  const tAlpha1 = resTasks.tasks.find((t) => t.path === 'projects/alpha.ad' && t.done === true)
  const tAlpha2 = resTasks.tasks.find((t) => t.path === 'projects/alpha.ad' && t.done === false)
  r.eq(tAlpha1?.line, 21, 'BOM+CRLF done task has exact line number 21')
  r.eq(tAlpha1?.priority, 'P0', 'Task priority P0 extracted')
  r.eq(tAlpha1?.due, '2026-12-25', 'Task due date 📅 2026-12-25 extracted')
  r.eq(tAlpha2?.line, 22, 'BOM+CRLF open task has exact line number 22')
  r.eq(tAlpha2?.due, '2026-12-30', 'Task due:2026-12-30 extracted')

  // === 4. Metrics view + group_by + zero-match div-by-zero safety ===
  const resMetrics = await postJson(base, '/api/autoquery_eval', {
    query_text: 'view: metrics\nmetric_field: score\ngroup_by: status',
  })
  r.eq(resMetrics.ok, true, 'Metrics view with group_by returns ok=true')
  r.eq(resMetrics.metrics.doc_count, 5, 'Workspace-wide metrics counts all 5 valid docs')
  r.eq(resMetrics.metrics.metric_count, 5, 'Metric count = 5')
  r.eq(resMetrics.metrics.metric_min, 60, 'Metric min = 60')
  r.eq(resMetrics.metrics.metric_max, 95, 'Metric max = 95')
  r.check(resMetrics.groups.length === 3, 'Groups into 3 status buckets (in-progress, done, review)', { groups: resMetrics.groups })

  const resZero = await postJson(base, '/api/autoquery_eval', {
    query_text: 'view: metrics\nwhere: status=nonexistent_status\nmetric_field: score',
  })
  r.eq(resZero.ok, true, 'Zero-match metrics returns ok=true cleanly')
  r.eq(resZero.metrics.metric_count, 0, 'Zero-match metric_count = 0')
  r.eq(resZero.metrics.metric_avg, 0, 'Zero-match metric_avg = 0 (zero div-by-zero)')
  r.eq(resZero.metrics.task_completion_pct, 0, 'Zero-match task_completion_pct = 0')

  // === 5. Limit clamping [1, 200] ===
  const resLimHigh = await postJson(base, '/api/autoquery_eval', { query_text: 'view: table\nlimit: 999' })
  r.eq(resLimHigh.ok, true, 'limit: 999 succeeds and clamps')
  r.eq(resLimHigh.query.limit, 200, 'limit: 999 clamped to 200')

  const resLimLow = await postJson(base, '/api/autoquery_eval', { query_text: 'view: table\nlimit: 0' })
  r.eq(resLimLow.ok, true, 'limit: 0 succeeds and clamps')
  r.eq(resLimLow.query.limit, 1, 'limit: 0 clamped to 1')
  r.eq(resLimLow.rows.length, 1, 'limit=1 returns exactly 1 row')
  r.eq(resLimLow.stats.total_matched, 5, 'total_matched still reports all 5 matched docs')

  // === 6. Structured JSON input (direct fields + JSON object in query_text) ===
  const resStruct = await postJson(base, '/api/autoquery_eval', {
    view_type: 'table',
    from: 'projects/',
    where_expr: 'score>80',
    fields: 'title, score',
    sort: 'score asc',
    limit: 10,
    metric_field: 'score',
  })
  r.eq(resStruct.ok, true, 'Structured JSON fields input returns ok=true')
  r.eq(resStruct.rows.length, 2, 'Structured query matches 2 docs with score>80')
  r.eq(resStruct.rows[0].path, 'projects/beta.ad', 'Structured sort score asc puts beta (84.5) first')

  const resJsonObj = await postJson(base, '/api/autoquery_eval', {
    query_text: JSON.stringify({ view: 'list', from: 'notes/', where: 'tag=#pkm', limit: 5 }),
  })
  r.eq(resJsonObj.ok, true, 'JSON object inside query_text returns ok=true')
  r.eq(resJsonObj.rows.length, 1, 'JSON object query matches notes/misc.md')

  // === 7. Security & Syntax Error Validation (NEVER crashes, structured errors[]) ===
  const errTrav = await postJson(base, '/api/autoquery_eval', { query_text: 'view: table\nfrom: ../etc' })
  r.eq(errTrav.ok, false, 'Rejects path traversal from: ../etc')
  r.check(errTrav.errors.length >= 1 && errTrav.errors[0].line === 2, 'Traversal error reports line 2', { errors: errTrav.errors })

  const errAbs = await postJson(base, '/api/autoquery_eval', { query_text: 'from: /etc/passwd' })
  r.eq(errAbs.ok, false, 'Rejects absolute path from: /etc/passwd')

  const errDot = await postJson(base, '/api/autoquery_eval', { query_text: 'from: .auto-jade/' })
  r.eq(errDot.ok, false, 'Rejects dotdir from: .auto-jade/')

  const errView = await postJson(base, '/api/autoquery_eval', { query_text: 'view: kanban_bogus' })
  r.eq(errView.ok, false, 'Rejects invalid view type')

  const errWhere = await postJson(base, '/api/autoquery_eval', { query_text: 'view: table\nwhere: malformed_no_op' })
  r.eq(errWhere.ok, false, 'Rejects malformed where predicate without crashing')
  r.eq(errWhere.errors[0].line, 2, 'Malformed where reports exact line 2')

  const errLim = await postJson(base, '/api/autoquery_eval', { query_text: 'limit: not_a_number' })
  r.eq(errLim.ok, false, 'Rejects non-integer limit')

  const errUnknown = await postJson(base, '/api/autoquery_eval', { query_text: 'bogus_directive: 123' })
  r.eq(errUnknown.ok, false, 'Rejects unknown DSL directive')

  // === 8. Strict ZERO disk writes invariant ===
  r.eq(snapshotDir(ws), wsSnap0, 'Workspace directory 100% unchanged (STRICT ZERO disk writes)')
  r.eq(snapshotDir(userDataDir), udSnap0, 'User data directory 100% unchanged (STRICT ZERO disk writes)')
} finally {
  if (sess) await sess.stop()
  fs.rmSync(tmpRoot, { recursive: true, force: true })
}

const wallMs = Math.round(t0() - startMs)
const summary = r.done(wallMs)
process.exit(summary.ok ? 0 : 1)
