// PLAN-050 · V-01 / AC-01 (generated Rust backend HTTP) — standalone open of
// CJK/spaced `.md` & `.ad` files without AUTO_JADE_WORKSPACE, zero `.auto-jade`
// created in file dir or cwd, running-instance open queue push/drain, and
// external draft recovery across backend restart.
//
//   node tests/default-editor/050/v01-standalone-backend.test.mjs
import fs from 'node:fs'
import path from 'node:path'
import { HERE, recorder, t0 } from './lib/recorder.mjs'
import { startBackend } from './lib/backend.mjs'

const r = recorder('050-v01-backend')
const RUNTIME = path.join(HERE, '.runtime', 'v01-backend')
fs.rmSync(RUNTIME, { recursive: true, force: true })
const docsDir = path.join(RUNTIME, 'docs')
const dataDir = path.join(RUNTIME, 'user-data')
const runCwd = path.join(RUNTIME, 'cwd')
fs.mkdirSync(docsDir, { recursive: true })
fs.mkdirSync(dataDir, { recursive: true })
fs.mkdirSync(runCwd, { recursive: true })

const mdFile = path.join(docsDir, '中文 甲.md')
const adFile = path.join(docsDir, '中文 乙.ad')
const extraFile = path.join(docsDir, '队列 丙.md')
const MD_ORIG = '# 独立 Markdown\n\n第一行中文内容。\n'
const AD_ORIG = '---\ntitle: 独立 AutoDown\n---\n# 独立正文\n\n含 [[字面链接]]。\n'
const EXTRA_ORIG = '# 队列文档\n\n来自运行中投递。\n'
fs.writeFileSync(mdFile, MD_ORIG, 'utf8')
fs.writeFileSync(adFile, AD_ORIG, 'utf8')
fs.writeFileSync(extraFile, EXTRA_ORIG, 'utf8')

const PORT = Number(process.env.AUTO_JADE_050_PORT ?? 9507) + 1
const env = {
  AUTO_JADE_DATA_DIR: dataDir,
  AUTO_OPEN_PATHS: `${mdFile}\n${adFile}\n${mdFile}`,
}

let back = await startBackend({ ws: '', port: PORT, env, cwd: runCwd })
const bodyStart = t0()

try {
  // 1. Standalone detection & deduplicated startup open list.
  const isSa = await back.get('is_standalone')
  r.eq(isSa, true, 'standalone: detected when AUTO_JADE_WORKSPACE is absent and AUTO_OPEN_PATHS is set')
  const startup = await back.get('startup_open')
  const startupLines = String(startup).split('\n').filter(Boolean)
  r.eq(startupLines.length, 2, 'startup_open: deduplicates repeated explicit paths')
  r.eq(startupLines[0], mdFile, 'startup_open: first path preserves CJK & space (.md)')
  r.eq(startupLines[1], adFile, 'startup_open: second path preserves CJK & space (.ad)')

  // 2. Versioned reads of both standalone files preserve exact bytes.
  const parseEnv = (raw) => {
    const s = String(raw)
    const parts = []
    let rest = s
    for (let i = 0; i < 3; i++) {
      const idx = rest.indexOf('\n')
      if (idx < 0) { parts.push(rest); rest = '' }
      else { parts.push(rest.slice(0, idx)); rest = rest.slice(idx + 1) }
    }
    parts.push(rest)
    return parts
  }
  const mdEnv = parseEnv(await back.post('read_source_versioned', { path: mdFile }))
  const adEnv = parseEnv(await back.post('read_source_versioned', { path: adFile }))
  r.eq(mdEnv[0], 'ok', 'read .md: status ok')
  r.eq(mdEnv[3], MD_ORIG, 'read .md: exact UTF-8 bytes')
  r.eq(adEnv[0], 'ok', 'read .ad: status ok')
  r.eq(adEnv[3], AD_ORIG, 'read .ad: exact UTF-8 bytes')

  // 3. Recents persist to user data dir, NEVER creating .auto-jade in file dir or cwd.
  const rpSet = await back.post('recent_paths_set', { paths: `${mdFile}\n${adFile}` })
  r.eq(rpSet, true, 'standalone recents: persisted to user data dir')
  r.eq(await back.get('recent_paths_get'), `${mdFile}\n${adFile}`, 'standalone recents: round-trips verbatim')
  r.eq(fs.existsSync(path.join(dataDir, 'recents.txt')), true, 'standalone recents: stored in AUTO_JADE_DATA_DIR')
  r.eq(fs.existsSync(path.join(docsDir, '.auto-jade')), false, 'standalone: zero .auto-jade in opened file directory')
  r.eq(fs.existsSync(path.join(runCwd, '.auto-jade')), false, 'standalone: zero .auto-jade in process cwd')

  // 4. Running-instance open queue: push, deduplicate on drain, and clear.
  r.eq(await back.post('open_queue_push', { path: extraFile }), true, 'queue: push first path')
  r.eq(await back.post('open_queue_push', { path: extraFile }), true, 'queue: push duplicate path')
  r.eq(await back.post('open_queue_push', { path: adFile }), true, 'queue: push second path')
  const drained = String(await back.post('open_queue_drain', {})).split('\n').filter(Boolean)
  r.eq(drained.length, 2, 'queue: drain deduplicates paths')
  r.eq(drained[0], extraFile, 'queue: preserves queued CJK path order (1)')
  r.eq(drained[1], adFile, 'queue: preserves queued CJK path order (2)')
  r.eq(await back.post('open_queue_drain', {}), '', 'queue: second drain is empty after consume')

  // 5. External draft checkpoint stored in user data dir, zero .auto-jade pollution.
  const epoch = Number(await back.get('draft_begin'))
  r.check(epoch >= 1, 'draft: epoch allocated', epoch)
  const extId = await back.get('draft_alloc_ext')
  r.check(String(extId).startsWith('x'), 'draft: external id starts with x', extId)
  const MD_DRAFT = MD_ORIG + '\n未保存的独立编辑。\n'
  const ck = await back.post('draft_checkpoint', {
    doc_id: extId,
    epoch,
    erev: 1,
    path: mdFile,
    name: '中文 甲',
    body: MD_DRAFT,
    orig: MD_ORIG,
  })
  r.check(String(ck).startsWith('ok:'), 'draft: checkpoint confirmed', ck)
  // Also allocate untitled draft in standalone mode -> must stay in user data dir!
  const untitledId = await back.get('draft_alloc')
  r.check(String(untitledId).startsWith('d'), 'draft: standalone untitled id allocated', untitledId)
  r.eq(fs.existsSync(path.join(docsDir, '.auto-jade')), false, 'after draft: still zero .auto-jade in file dir')
  r.eq(fs.existsSync(path.join(runCwd, '.auto-jade')), false, 'after draft: still zero .auto-jade in cwd')
  r.eq(fs.readFileSync(mdFile, 'utf8'), MD_ORIG, 'after draft: original file on disk untouched')

  // 6. Restart backend and confirm external draft recovers cleanly.
  await back.stop()
  back = await startBackend({ ws: '', port: PORT, env: { AUTO_JADE_DATA_DIR: dataDir, AUTO_JADE_STANDALONE: '1' }, cwd: runCwd })
  const pending = await back.get('draft_pending')
  r.check(Array.isArray(pending) && pending.length === 1, 'restart: pending external draft discovered', JSON.stringify(pending))
  r.eq(pending[0]?.doc, extId, 'restart: pending draft matches doc id')
  r.eq(pending[0]?.path, mdFile, 'restart: pending draft preserves absolute CJK path')
  const recovered = await back.post('draft_read', { doc_id: extId, seq: pending[0].seq })
  r.eq(recovered, MD_DRAFT, 'restart: recovered external draft bytes match verbatim')
  r.eq(fs.readFileSync(mdFile, 'utf8'), MD_ORIG, 'restart: original file bytes still untouched')
} finally {
  await back.stop()
}

const wallMs = Math.round(t0() - bodyStart)
r.finish({ wallMs })
