// PLAN-045 · V-02 / AC-02 (headless host) — settlement is bounded by the
// revision that was actually saved. A save of revision 1 that is still in
// flight while revision 2's checkpoint is confirmed first must leave the
// revision-2 draft recoverable, both for a normal save and for save-and-quit.
// Quit never passes an unsaved prompt: new input during the wait, a cancelled
// Save As or a failed write all keep the application open.
//
//   node tests/default-editor/045/v02-store.test.mjs
import { loadStore, workspace, run, settle, consoleTrail } from './lib/host.mjs'
import { recorder, t0 } from './lib/recorder.mjs'

const r = recorder('045-v02-store')
const start = t0()
const v = (ref) => ref.value
const ws = workspace()
const store = await loadStore()
const A = 'wiki/a.ad'
const B = 'wiki/b.ad'
const C = 'wiki/c.ad'
ws.files.set(A, Buffer.from('AAA\n'))
ws.files.set(B, Buffer.from('BBB\n'))
ws.files.set(C, Buffer.from('CCC\n'))
const disk = (p) => ws.files.get(p)?.bytes.toString('utf8')
const tab = (p) => v(store.tabs).find((t) => t.path === p)
const idx = (p) => v(store.tabs).findIndex((t) => t.path === p)
const exits = () => consoleTrail().filter((l) => l === 'quit: saved & exit').length
const exited = () => exits() > 0
const until = async (pred) => {
  for (let i = 0; i < 300 && !pred(); i++) await settle()
  return pred()
}
const recs = (doc) => ws.drafts.get(doc) ?? []

// 1. Normal save: revision 1 is in flight, revision 2 is confirmed first.
await run(() => store.Open(B))
await run(() => store.SrcEdit('B1\n'))
r.eq(await until(() => tab(B).draft_seq === 1), true, 'rev1: checkpoint confirmed')
const doc = tab(B).doc_id
const gate = ws.hold('write_source_versioned')
await run(() => store.Save())
r.eq(await until(() => ws.callsTo('write_source_versioned').length === 1), true, 'rev1: save of revision 1 in flight')
await run(() => store.SrcEdit('B2\n'))
r.eq(await until(() => tab(B).draft_seq === 2), true, 'rev2: later checkpoint confirmed while the save waits')
r.eq(recs(doc).map((x) => `${x.seq}:${x.erev}`).join(','), '1:1,2:2', 'rev2: two live checkpoints on record')
gate.release()
r.eq(await until(() => v(store.save_busy_uid) === 0), true, 'rev1: save completed')
const settleCall = ws.callsTo('draft_settle').at(-1)?.body
r.eq(disk(B), 'B1\n', 'normal save: disk carries revision 1')
r.eq(settleCall?.seq, 1, 'normal save: settle bounded by the saved checkpoint sequence')
r.eq(settleCall?.erev, 1, 'normal save: settle bounded by the saved revision')
r.eq(recs(doc)[0].event, 'saved', 'normal save: the saved checkpoint is settled')
r.eq(recs(doc)[1].event, 'checkpoint', 'normal save: the newer confirmed checkpoint survives')
r.check(recs(doc)[1].body === 'B2\n', 'normal save: the surviving draft is revision 2')
r.eq(tab(B).dirty, true, 'normal save: newer input stays dirty')
r.eq(tab(B).body, 'B2\n', 'normal save: buffer keeps revision 2')
r.eq(tab(B).draft_seq, 2, 'normal save: draft account points at the surviving record')
r.eq(tab(B).draft_conf, 2, 'normal save: confirmed revision kept')
const pending = JSON.parse(await (async () => {
  const res = await fetch('http://t/api/draft_pending')
  return res.json()
})())
r.eq(pending.find((p) => p.doc === doc)?.erev, 2, 'normal save: restart listing would offer revision 2')

// 2. The follow-up save commits revision 2 and settles its own account.
await run(() => store.Save())
r.eq(await until(() => v(store.save_busy_uid) === 0), true, 'rev2: save completed')
r.eq(disk(B), 'B2\n', 'rev2: disk carries revision 2')
r.eq(tab(B).dirty, false, 'rev2: clean')
r.eq(tab(B).draft_seq, 0, 'rev2: draft account cleared')
r.eq(recs(doc).every((x) => x.event !== 'checkpoint'), true, 'rev2: no live checkpoint left')

// 2b. The later checkpoint is still in flight when the save is sent: the
// receipt settles only what it saved and leaves the live record on the account.
{
  await run(() => store.TabActivate(idx(B)))
  await run(() => store.SrcEdit('B3\n'))
  const doc2 = tab(B).doc_id
  const n0 = recs(doc2).length
  const cg = ws.hold('draft_checkpoint')
  await run(() => store.SrcEdit('B4\n'))
  r.eq(await until(() => cg.used), true, 'in flight: later checkpoint in flight when the save starts')
  await run(() => store.Save())
  r.eq(await until(() => ws.callsTo('write_source_versioned').length === 3), true, 'in flight: save issued with the snapshot sequence')
  cg.release()
  r.eq(await until(() => v(store.save_busy_uid) === 0 && recs(doc2).length === n0 + 1), true, 'in flight: save finished and the later checkpoint landed')
  r.eq(disk(B), 'B4\n', 'in flight: the buffer at save time was committed')
  const tb = tab(B)
  r.eq(tb.dirty, false, 'in flight: clean after the save')
  r.check(tb.draft_seq === n0 + 1 && tb.draft_conf === tb.draft_erev, 'in flight: the account still names the surviving record', `${tb.draft_seq}:${tb.draft_conf}`)
  r.eq(recs(doc2)[n0].event, 'checkpoint', 'in flight: the surviving record is not disowned')
  await run(() => store.Save())
  r.eq(await until(() => v(store.save_busy_uid) === 0), true, 'in flight: follow-up save finished')
  r.eq(tab(B).draft_seq, 0, 'in flight: the follow-up save consumes the remaining record')
  r.eq(recs(doc2).every((x) => x.event !== 'checkpoint'), true, 'in flight: no live record left')
}

// 3. Save-and-quit: input that arrives during the wait is not passed over.
await run(() => store.Open(A))
await run(() => store.TabActivate(idx(A)))
await run(() => store.SrcEdit('A1\n'))
await run(() => store.CloseRequest())
r.eq(v(store.quit_confirm_open), true, 'quit: unsaved document opens the quit prompt')
r.eq(v(store.quit_keys), tab(A).key, 'quit: prompt lists the dirty document')
const g2 = ws.hold('write_source_versioned')
await run(() => store.QuitSaveClose())
r.eq(await until(() => g2.used), true, 'quit: save of A in flight')
await run(() => store.TabActivate(idx(B)))
await run(() => store.SrcEdit('B9\n'))
r.eq(v(store.quit_keys), tab(A).key, 'quit: the request list is the snapshot taken at the prompt')
g2.release()
r.eq(await until(() => v(store.quit_confirm_open) === false), true, 'quit: sequence finished')
r.eq(exited(), false, 'quit: newer input during the wait keeps the application open')
r.eq(disk(A), 'A1\n', 'quit: the listed document was still saved')
r.eq(tab(A).dirty, false, 'quit: listed document clean')
r.eq(tab(B).dirty, true, 'quit: the document edited during the wait stays dirty')
r.eq(tab(B).body, 'B9\n', 'quit: its buffer is intact')
r.eq(disk(B), 'B4\n', 'quit: nothing written for it without a prompt')
r.check(v(store.save_note).includes('等待中出现新输入'), 'quit: reason reported', v(store.save_note))

// 4. Retrying save-and-quit saves everything and exits.
await run(() => store.CloseRequest())
r.eq(v(store.quit_keys), tab(B).key, 'retry: prompt now lists the document edited during the wait')
await run(() => store.QuitSaveClose())
r.eq(await until(() => exited()), true, 'retry: all listed revisions saved, exit reached')
r.eq(disk(B), 'B9\n', 'retry: disk carries the new revision')
r.eq(tab(B).dirty, false, 'retry: clean')
r.eq(v(store.quit_confirm_open), false, 'retry: prompt closed')

// 5. A cancelled Save As keeps a nameless document open.
const untitledCount = () => v(store.tabs).filter((t) => t.key.startsWith('untitled')).length
await run(() => store.ActNew())
const ut = v(store.tabs).find((t) => t.key.startsWith('untitled'))
await run(() => store.SrcEdit('nameless\n'))
r.eq(await until(() => ut.doc_id !== ''), true, 'untitled: draft identity allocated')
globalThis.__dialog_save = ''
await run(() => store.CloseRequest())
r.eq(v(store.quit_keys), ut.key, 'untitled: prompt lists the nameless document')
const writes = ws.callsTo('write_source_versioned').length
await run(() => store.QuitSaveClose())
r.eq(await until(() => v(store.quit_confirm_open) === false), true, 'untitled: sequence finished')
r.eq(exits(), 1, 'untitled: cancelled Save As keeps the application open')
r.eq(ws.callsTo('write_source_versioned').length, writes, 'untitled: no write without a path')
r.eq(ut.dirty, true, 'untitled: buffer kept dirty')
r.eq(v(store.save_note), '另存取消——保持应用', 'untitled: reason reported')
r.eq(untitledCount(), 1, 'untitled: document still open')
r.eq(v(store.quit_keys), '', 'untitled: the cancelled request is closed, quit must be asked again')
globalThis.__dialog_save = 'wiki/saved.ad'
await run(() => store.CloseRequest())
r.eq(v(store.quit_keys), ut.key, 'untitled: a new quit request lists it again')
await run(() => store.QuitSaveClose())
r.eq(await until(() => tab('wiki/saved.ad') !== undefined && !v(store.quit_confirm_open)), true, 'untitled: retried with a path')
r.eq(disk('wiki/saved.ad'), 'nameless\n', 'untitled: saved to the chosen path')
r.eq(exits(), 2, 'untitled: retried quit saved it and reached the exit')
ws.faults.set('write', 'failed\n\nreadonly\n')

// 6. A failed write keeps the application open with buffer and draft.
await run(() => store.Open(C))
await run(() => store.SrcEdit('C1\n'))
r.eq(await until(() => tab(C).draft_seq === 1), true, 'failed: checkpoint confirmed')
await run(() => store.CloseRequest())
await run(() => store.QuitSaveClose())
r.eq(await until(() => v(store.quit_confirm_open) === false), true, 'failed: sequence finished')
ws.faults.delete('write')
r.eq(exits(), 2, 'failed: no new exit')
r.eq(disk(C), 'CCC\n', 'failed: disk untouched')
r.eq(tab(C).dirty, true, 'failed: buffer stays dirty')
r.eq(tab(C).draft_seq, 1, 'failed: draft account kept')
r.check(v(store.save_note).includes('保存失败'), 'failed: reason reported', v(store.save_note))

const wallMs = Math.round(t0() - start)
r.finish({ wallMs })
