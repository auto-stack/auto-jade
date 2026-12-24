// PLAN-045 · V-03 / AC-03 (headless host) — the generated Vue EditorStore
// routes drafts of files outside the workspace to the independent store with
// their absolute source, recovers a draft as a separate copy selected by
// identity (two same-named sources stay apart), settles the source only once
// the copy's own first checkpoint is confirmed, and keeps the application
// open when a checkpoint is rejected.
//
//   node tests/default-editor/045/v03-store.test.mjs
import { loadStore, workspace, run, settle, consoleTrail } from './lib/host.mjs'
import { recorder, t0 } from './lib/recorder.mjs'

const r = recorder('045-v03-store')
const start = t0()
const v = (ref) => ref.value
const ws = workspace()
const store = await loadStore()
const X = '/ext/x/a.ad'
const Y = '/ext/y/a.ad'
const Z = '/ext/z/a.ad'
const W = 'wiki/in.ad'
ws.files.set(X, Buffer.from('ONE\n'))
ws.files.set(Y, Buffer.from('TWO\n'))
ws.files.set(Z, Buffer.from('ZEE\n'))
ws.files.set(W, Buffer.from('IN\n'))
const disk = (p) => {
  const f = ws.files.get(p)
  return Buffer.isBuffer(f) ? f.toString('utf8') : f?.bytes.toString('utf8')
}
const tab = (p) => v(store.tabs).find((t) => t.path === p)
const until = async (pred) => {
  for (let i = 0; i < 300 && !pred(); i++) await settle()
  return pred()
}
const exits = () => consoleTrail().filter((l) => l === 'quit: kept & exit' || l === 'quit: drafts kept & exit').length

// 1. A file outside the workspace is protected in the independent store.
await run(() => store.Open(X))
r.eq(tab(X)?.path, X, 'external: opened by absolute path')
await run(() => store.SrcEdit('ONE-X\n'))
r.eq(await until(() => tab(X).draft_seq === 1), true, 'external: checkpoint confirmed')
r.eq(ws.callsTo('draft_alloc_ext').length, 1, 'external: independent identity requested')
r.eq(ws.callsTo('draft_alloc').length, 0, 'external: workspace identity not used')
const ck = ws.callsTo('draft_checkpoint').at(-1).body
r.eq(ck.path, X, 'external: checkpoint carries the absolute source')
r.eq(ck.body, 'ONE-X\n', 'external: checkpoint carries the edit')
r.eq(disk(X), 'ONE\n', 'external: source file untouched by protection')
await run(() => store.SrcEdit('ONE-XY\n'))
r.eq(await until(() => tab(X).draft_seq === 2), true, 'external: next checkpoint confirmed')
await run(() => store.Save())
r.eq(await until(() => v(store.save_busy_uid) === 0), true, 'external: save completed')
r.eq(disk(X), 'ONE-XY\n', 'external: save wrote the external file')
r.eq(tab(X).dirty, false, 'external: clean after save')
r.eq(ws.callsTo('draft_settle').at(-1).body.doc_id.startsWith('ext-'), true, 'external: settlement addresses the independent identity')

// 2. A workspace file keeps the workspace store.
await run(() => store.Open(W))
await run(() => store.SrcEdit('IN-1\n'))
r.eq(await until(() => tab(W).draft_seq === 1), true, 'internal: checkpoint confirmed')
r.eq(tab(W).doc_id.startsWith('doc-'), true, 'internal: workspace identity used')
r.eq(ws.callsTo('draft_alloc').length, 1, 'internal: no independent identity requested')

// 3. Recovery selects the source by identity and creates a separate copy.
ws.drafts.set('x0001', [{ seq: 1, erev: 1, body: 'draft from x', orig: 'ONE\n', path: X, event: 'checkpoint' }])
ws.drafts.set('x0002', [{ seq: 1, erev: 1, body: 'draft from y', orig: 'TWO\n', path: Y, event: 'checkpoint' }])
const writes = ws.callsTo('write_source_versioned').length
await run(() => store.DraftRecover('x0002', 1, 12, 'a.ad · ' + Y, 1))
const copy = v(store.tabs).find((t) => t.recover_src_doc === 'x0002')
r.check(copy !== undefined, 'recover: copy created for the selected identity')
r.eq(copy?.body, 'draft from y', 'recover: copy carries that source draft, not the same-named other')
r.check((copy?.title ?? '').includes(Y), 'recover: copy title names the source folder', copy?.title)
r.eq(copy?.path, '', 'recover: copy is a separate nameless document')
r.eq(copy?.dirty, true, 'recover: copy needs an explicit save')
r.eq(v(store.tabs).filter((t) => t.path === Y).length, 0, 'recover: the source itself is not opened or changed')
r.eq(v(store.tabs).find((t) => t.recover_src_doc === 'x0001'), undefined, 'recover: the other source is untouched')
r.eq(ws.callsTo('draft_settle').filter((c) => c.body.doc_id === 'x0002').length, 0, 'recover: source draft kept until the copy is confirmed')
r.eq(ws.callsTo('write_source_versioned').length, writes, 'recover: recovery writes nothing')
r.eq(disk(Y), 'TWO\n', 'recover: source file unchanged')

// 4. The source draft is consumed once the copy's first checkpoint is confirmed.
await run(() => store.SrcEdit('draft from y!\n'))
r.eq(await until(() => copy.doc_id !== '' && copy.draft_seq === 1), true, 'recover: copy protected under its own identity')
r.eq(copy.doc_id.startsWith('doc-'), true, 'recover: the nameless copy uses the workspace store')
const settled = ws.callsTo('draft_settle').find((c) => c.body.doc_id === 'x0002')
r.eq(settled?.body.event, 'recovered', 'recover: source settled as recovered')
r.eq(settled?.body.link_id, copy.doc_id, 'recover: tombstone links the copy')
r.eq(settled?.body.erev, 1, 'recover: settlement bounded by the source revision')
r.eq(ws.callsTo('draft_settle').filter((c) => c.body.doc_id === 'x0001').length, 0, 'recover: the other same-named source is still pending')
await run(() => store.CloseTab(v(store.tabs).findIndex((t) => t.recover_src_doc === 'x0002')))
await run(() => store.ConfirmClose())

// 5. A rejected checkpoint is reported and quit-with-drafts keeps the window.
await run(() => store.Open(Z))
ws.faults.set('draft_checkpoint', 'err:body-readback')
await run(() => store.SrcEdit('ZEE-1\n'))
r.eq(await until(() => tab(Z).draft_state === 'error'), true, 'refused: checkpoint reported as failed')
r.check(v(store.save_note).includes('草稿保护失败'), 'refused: reason shown', v(store.save_note))
r.eq(tab(Z).dirty, true, 'refused: buffer stays dirty')
await run(() => store.CloseRequest())
r.eq(v(store.quit_confirm_open), true, 'refused: quit prompt lists the unprotected document')
await run(() => store.QuitKeepClose())
r.eq(await until(() => v(store.quit_confirm_open) === false), true, 'refused: keep-drafts decision finished')
r.eq(exits(), 0, 'refused: quit-with-drafts keeps the application open')
r.eq(v(store.tabs).some((t) => t.path === Z && t.body === 'ZEE-1\n'), true, 'refused: document and buffer stay open')
r.check(v(store.save_note).includes('保持应用') || v(store.save_note).includes('草稿保护失败'), 'refused: reason reported', v(store.save_note))
r.eq(disk(Z), 'ZEE\n', 'refused: source untouched')

// 6. Once the store accepts writes again, save-and-quit still works.
ws.faults.delete('draft_checkpoint')
await run(() => store.SrcEdit('ZEE-12\n'))
r.eq(await until(() => tab(Z).draft_seq > 0 && tab(Z).draft_state !== 'error'), true, 'recovered store: checkpoint accepted again')
await run(() => store.CloseRequest())
await run(() => store.QuitSaveClose())
r.eq(await until(() => consoleTrail().includes('quit: saved & exit')), true, 'recovered store: save-and-quit reaches the exit')
r.eq(disk(Z), 'ZEE-12\n', 'recovered store: external file saved')
r.eq(disk(X), 'ONE-XY\n', 'recovered store: the other external file unchanged')

const wallMs = Math.round(t0() - start)
r.finish({ wallMs })
