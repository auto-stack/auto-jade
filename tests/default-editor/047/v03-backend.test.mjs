// PLAN-047 · V-03 / AC-03 (backend) — moves, trash and restore never lose the
// last good copy and never report full success when something is left behind.
// Faults are injected through AUTO_JADE_LC_FAULT; an interrupted run is
// resumed by the next start, the next commit or an explicit recovery call.
//
//   node tests/default-editor/047/v03-backend.test.mjs
import fs from 'node:fs'
import path from 'node:path'
import { recorder, t0, HERE } from './lib/recorder.mjs'
import { startBackend } from './lib/backend.mjs'

const r = recorder('047-v03-backend')
const ws = path.join(HERE, '.runtime', 'v03-ws')
const port = Number(process.env.AUTO_JADE_047_PORT ?? 9477) + 12
const abs = (rel) => path.join(ws, rel)
const read = (rel) => fs.readFileSync(abs(rel))
const text = (rel) => read(rel).toString('utf8')
const exists = (rel) => fs.existsSync(abs(rel))
const write = (rel, body) => {
  fs.mkdirSync(path.dirname(abs(rel)), { recursive: true })
  fs.writeFileSync(abs(rel), Buffer.from(body, 'utf8'))
}
const journals = () => (exists('.auto-jade/lc') ? fs.readdirSync(abs('.auto-jade/lc')).filter((n) => n.endsWith('.rec')) : [])
const SRC = '# 源文档\n\n第一段 a01。\n\n## 节\n\n内容 e02 x03。\n'
let back
const start = async (env = {}) => {
  if (back) await back.stop()
  back = await startBackend({ ws, port, env })
}
const fresh = async (env = {}) => {
  if (back) await back.stop()
  fs.rmSync(ws, { recursive: true, force: true })
  fs.mkdirSync(ws, { recursive: true })
  write('T.ad', SRC)
  write('Link.ad', '# L\n\n见 [[T]]。\n')
  await start(env)
}
const basisOf = (lp) => lp.split('|')[2]
const commit = async (kind, a, b = '', c = '') => {
  const bundle = `${kind}|${a}|${b}|${c}`
  const lp = await back.post('lc_plan_b', { bundle })
  return back.post('lc_commit_b', { bundle: `${bundle}|${basisOf(lp)}` })
}
const status = (rc) => rc.split('|')[1]
const errors = (rc) => rc.split('|')[6]
const recover = async () => (await back.get('lc_recover')).split('\n').filter(Boolean)

try {
  const body = t0()

  // ---- same size, wrong bytes: the bad copy is removed, the source stays
  await fresh({ AUTO_JADE_LC_FAULT: 'no-rename,copy-flip' })
  const rcFlip = await commit('rename', 'T.ad', 'U')
  r.eq(status(rcFlip), 'partial', 'copy-flip: the commit is reported partial, never ok')
  r.eq(errors(rcFlip), 'verify-failed:T.ad*links-deferred:1', 'copy-flip: the failure is named and the link rewrite is reported as deferred')
  r.eq(rcFlip.split('|')[3], '', 'copy-flip: no move is reported as done')
  r.eq(text('T.ad'), SRC, 'copy-flip: the source is intact')
  r.eq(exists('U.ad'), false, 'copy-flip: the corrupted copy is gone')
  r.eq(journals().length, 0, 'copy-flip: no journal is left behind')
  r.eq(text('Link.ad'), '# L\n\n见 [[T]]。\n', 'copy-flip: the referencing document still points at the intact source')

  // ---- short write: same guarantees
  await fresh({ AUTO_JADE_LC_FAULT: 'no-rename,write-full' })
  const rcShort = await commit('rename', 'T.ad', 'U')
  r.eq(status(rcShort), 'partial', 'write-full: partial')
  r.eq(errors(rcShort), 'verify-failed:T.ad*links-deferred:1', 'write-full: the failure is named and the link rewrite is reported as deferred')
  r.eq(text('T.ad'), SRC, 'write-full: the source is intact')
  r.eq(exists('U.ad'), false, 'write-full: the short copy is gone')
  r.eq(journals().length, 0, 'write-full: no journal is left behind')

  // ---- the source survives the delete: both copies exist, recovery finishes the move
  await fresh({ AUTO_JADE_LC_FAULT: 'no-rename,delete-fail' })
  const rcDel = await commit('rename', 'T.ad', 'U')
  r.eq(status(rcDel), 'partial', 'delete-fail: partial')
  r.eq(errors(rcDel), 'delete-failed:T.ad', 'delete-fail: the failure is named')
  r.eq(text('T.ad'), SRC, 'delete-fail: the source is intact')
  r.eq(text('U.ad'), SRC, 'delete-fail: the verified copy exists')
  r.eq(journals().length, 1, 'delete-fail: one journal record is left')
  r.eq(text('Link.ad'), '# L\n\n见 [[U]]。\n', 'delete-fail: the link rewrite of the same plan was still applied')
  await start()
  r.eq((await recover()).join('\n'), 'resumed|T.ad|U.ad', 'delete-fail: recovery resumes the interrupted move')
  r.eq(exists('T.ad'), false, 'delete-fail: recovery removed the source whose verified copy exists')
  r.eq(text('U.ad'), SRC, 'delete-fail: the copy keeps its content')
  r.eq(journals().length, 0, 'delete-fail: the journal is cleared')
  r.eq(await back.get('lc_recover'), '', 'delete-fail: a second recovery has nothing to do')

  // ---- the source was edited after the interruption: both copies are kept
  await fresh({ AUTO_JADE_LC_FAULT: 'no-rename,delete-fail' })
  await commit('rename', 'T.ad', 'U')
  write('T.ad', SRC + '中断之后又改过。\n')
  await start()
  r.eq((await recover()).join('\n'), 'kept-both|T.ad|U.ad', 'kept-both: recovery reports both copies kept')
  r.eq(text('T.ad'), SRC + '中断之后又改过。\n', 'kept-both: the edited source is kept')
  r.eq(text('U.ad'), SRC, 'kept-both: the verified copy is kept')
  r.eq(journals().length, 0, 'kept-both: the journal is cleared')
  r.eq(await back.post('rename_page', { old_path: 'T.ad', new_name: 'W' }), 'W.ad', 'kept-both: the kept source is a normal document again')

  // ---- a target that is not the verified copy is never touched
  await fresh({ AUTO_JADE_LC_FAULT: 'no-rename,delete-fail' })
  await commit('rename', 'T.ad', 'U')
  write('U.ad', '外部改过的目标。\n')
  await start()
  r.eq((await recover()).join('\n'), 'needs-manual|T.ad|U.ad', 'needs-manual: an edited target is reported, not overwritten')
  r.eq(text('U.ad'), '外部改过的目标。\n', 'needs-manual: the edited target is kept')
  r.eq(text('T.ad'), SRC, 'needs-manual: the source is kept')
  r.eq(journals().length, 1, 'needs-manual: the record stays for a human decision')

  // ---- the process is killed between the verified copy and the source deletion
  await fresh({ AUTO_JADE_LC_FAULT: 'no-rename,crash', AUTO_JADE_LC_PAUSE_MS: '30' })
  const lpC = await back.post('lc_plan_b', { bundle: 'rename|T.ad|U|' })
  const pending = back.post('lc_commit_b', { bundle: `rename|T.ad|U||${basisOf(lpC)}` })
  pending.catch(() => {})
  let seen = 0
  for (const till = Date.now() + 8000; Date.now() < till && seen === 0; await new Promise((res) => setTimeout(res, 20))) seen = journals().length && exists('U.ad') ? 1 : 0
  r.eq(seen, 1, 'crash: the journal record exists while the move is in flight')
  r.eq(exists('U.ad'), true, 'crash: the verified copy was written')
  r.eq(text('T.ad'), SRC, 'crash: the source is still in place')
  back.child.kill('SIGKILL')
  await new Promise((res) => setTimeout(res, 200))
  back = null
  await start()
  r.eq(journals().length, 1, 'crash: the record survives the restart until recovery runs')
  r.eq((await recover()).join('\n'), 'resumed|T.ad|U.ad', 'crash: recovery resumes the interrupted move')
  r.eq(exists('T.ad'), false, 'crash: the source is gone')
  r.eq(text('U.ad'), SRC, 'crash: the copy keeps its content')

  // ---- the same interruption, finished by the next commit without an explicit recovery call
  await fresh({ AUTO_JADE_LC_FAULT: 'no-rename,crash', AUTO_JADE_LC_PAUSE_MS: '30' })
  write('Other.ad', '# 其他\n')
  const lpD = await back.post('lc_plan_b', { bundle: 'rename|T.ad|U|' })
  const pending2 = back.post('lc_commit_b', { bundle: `rename|T.ad|U||${basisOf(lpD)}` })
  pending2.catch(() => {})
  let seen2 = 0
  for (const till = Date.now() + 8000; Date.now() < till && seen2 === 0; await new Promise((res) => setTimeout(res, 20))) seen2 = journals().length && exists('U.ad') ? 1 : 0
  r.eq(seen2, 1, 'crash+commit: the record exists')
  back.child.kill('SIGKILL')
  await new Promise((res) => setTimeout(res, 200))
  back = null
  await start()
  // The first commit runs recovery first; its basis predates that recovery,
  // so it is refused as stale and the caller re-plans (no blind write).
  const rcStale = await commit('rename', 'Other.ad', 'Another')
  r.eq(status(rcStale), 'stale', 'crash+commit: the first commit after recovery is stale and writes nothing')
  r.eq(exists('T.ad'), false, 'crash+commit: recovery already finished the interrupted move')
  r.eq(text('U.ad'), SRC, 'crash+commit: the copy is intact')
  r.eq(exists('Other.ad'), true, 'crash+commit: the stale commit did not move anything')
  r.eq(journals().length, 0, 'crash+commit: no record is left')
  const rcNext = await commit('rename', 'Other.ad', 'Another')
  r.eq(status(rcNext), 'ok', 'crash+commit: the re-planned commit succeeds')
  r.eq(exists('Another.ad'), true, 'crash+commit: the new operation was applied')

  // ---- restore: the trash entry survives a failed delete and recovery completes it
  await fresh()
  r.eq(await back.post('delete_page', { path: 'T.ad' }), 'T.ad', 'restore: delete to trash ok')
  const trashFiles = fs.readdirSync(abs('.trash')).filter((n) => n.endsWith('.ad'))
  r.eq(trashFiles.length, 1, 'restore: one entry in the trash')
  await start({ AUTO_JADE_LC_FAULT: 'no-rename,delete-fail' })
  r.eq(await back.post('trash_restore', { entry: `.trash/${trashFiles[0]}` }), '', 'restore: an interrupted restore is not reported as success')
  r.eq(text('T.ad'), SRC, 'restore: the restored copy exists')
  r.eq(text(`.trash/${trashFiles[0]}`), SRC, 'restore: the trash entry still exists')
  r.eq(journals().length, 1, 'restore: one record is left')
  await start()
  r.eq((await recover()).join('\n'), `resumed|.trash/${trashFiles[0]}|T.ad`, 'restore: recovery finishes the restore')
  r.eq(exists('.trash') ? fs.readdirSync(abs('.trash')).length === 0 : true, true, 'restore: the trash is empty after the restore')
  r.eq(text('T.ad'), SRC, 'restore: the document is back with its content')

  // ---- restore_all: one conflicting entry does not stop the others and is reported
  await fresh()
  write('A.ad', '# A\n')
  write('B.ad', '# B\n')
  r.eq(await back.post('delete_page', { path: 'A.ad' }), 'A.ad', 'restore_all: A to trash')
  r.eq(await back.post('delete_page', { path: 'B.ad' }), 'B.ad', 'restore_all: B to trash')
  write('B.ad', '# 新建的 B\n')
  const lpAll = await back.post('lc_plan_b', { bundle: 'restore_all|||' })
  r.eq(status(lpAll), 'ok', 'restore_all: the plan is complete (the conflict is decided at commit)')
  const rcAll = await back.post('lc_commit_b', { bundle: `restore_all|||${basisOf(lpAll)}` })
  r.eq(status(rcAll), 'partial', 'restore_all: a conflicting entry makes the result partial')
  r.eq(errors(rcAll), 'restore-rejected:.trash/B.ad', 'restore_all: the conflicting entry is named')
  r.eq(text('A.ad'), '# A\n', 'restore_all: the non-conflicting entry was restored')
  r.eq(text('B.ad'), '# 新建的 B\n', 'restore_all: the new document that caused the conflict is untouched')
  r.eq(exists('.trash/B.ad'), true, 'restore_all: the conflicting entry stays in the trash')
  r.eq(journals().length, 0, 'restore_all: no record is left')

  // ---- purge and a clean end state
  r.eq(await back.post('trash_purge', {}), 'ok', 'purge: ok')
  r.eq(exists('.trash'), false, 'purge: the trash is gone')
  r.eq(await back.get('lc_recover'), '', 'end: nothing left to recover')

  r.finish({ wallMs: Math.round(performance.now() - body) })
} finally {
  await back?.stop()
}
