// PLAN-044 · V-01/V-02/V-03 (headless host) — the generated Vue EditorStore
// + API client consume the versioned request; conflicts preserve the buffer,
// dirty flag and draft and expose cancel / reload / save-copy / recheck.
//
//   node tests/default-editor/044/v01-store.test.mjs
import { loadStore, workspace, run } from './lib/host.mjs'
import { insertXFixtures, withX, utf8 } from './lib/expect.mjs'
import { recorder, t0 } from './lib/recorder.mjs'

const r = recorder('044-v01-store')
const start = t0()
const v = (ref) => ref.value
const fx = insertXFixtures()
const sample = fx.find((f) => f.name === '写作示例.ad') ?? fx.find((f) => f.kind === 'page')
const original = sample.bytes
const originalText = utf8(original)
const editedText = utf8(withX(sample))

const ws = workspace()
const store = await loadStore()
async function clearTabs() {
  while (v(store.tab_count) > 0) {
    await run(() => store.CloseTab(0))
    if (v(store.confirm_open)) await run(() => store.ConfirmClose())
  }
}
const path = `wiki/${sample.name}`
ws.files.set(path, Buffer.from(original))

// 1. Open captures a disk version; a clean save is a no-change request with
// zero disk writes.  The version is not derived from size/mtime alone.
{
  await run(() => store.Open(path))
  let tab = v(store.tabs).find((t) => t.path === path)
  r.check(tab !== undefined, 'open: document tab exists')
  r.eq(v(store.active_body), originalText, 'open: whole source loaded byte-exact')
  r.check(tab.disk_version.length > 0, 'open: disk version recorded', tab.disk_version)
  r.check(ws.calls.some((c) => c.route === 'read_source_versioned'), 'open: versioned read endpoint used')
  const beforeWrites = ws.diskWrites.length
  const beforeVersion = tab.disk_version
  await run(() => store.Save())
  r.eq(ws.diskWrites.length, beforeWrites, 'no-change: zero disk writes')
  r.eq(v(store.save_note), `no-change: ${path}`, 'no-change: result reported')
  r.eq(tab.disk_version, beforeVersion, 'no-change: version unchanged')
  r.eq(v(store.active_dirty), false, 'no-change: still clean')
  r.eq(v(store.conflict_open), false, 'no-change: no conflict dialog')
}

// 2. One-byte edit: Save sends replace with the expected version; the file
// is re-opened after closing the tab and carries exactly the expected bytes.
{
  await run(() => store.SrcEdit(editedText))
  let tab = v(store.tabs).find((t) => t.path === path)
  r.eq(v(store.active_body), editedText, 'edit: buffer has one X')
  r.eq(v(store.active_dirty), true, 'edit: dirty')
  r.check(ws.drafts.get(tab.doc_id)?.event === 'checkpoint', 'edit: draft checkpoint written')
  const before = ws.diskWrites.length
  await run(() => store.Save())
  r.eq(ws.diskWrites.length, before + 1, 'save: exactly one disk write')
  const call = ws.writeCalls.at(-1)
  r.eq(call.body.mode, 'replace', 'save: used replace mode')
  r.check(call.body.expected_version.length > 0, 'save: expected version sent')
  r.eq(ws.files.get(path).bytes.toString('utf8'), editedText, 'save: disk bytes are the edited source')
  r.eq(v(store.active_body), editedText, 'save: buffer unchanged')
  r.eq(v(store.active_dirty), false, 'save: clean after verified write')
  r.eq(tab.original_body, editedText, 'save: original baseline updated')
  r.check(tab.disk_version !== call.body.expected_version, 'save: new disk version recorded')
  r.eq(ws.drafts.get(tab.doc_id)?.event, 'saved', 'save: draft settled as saved')
  r.eq(v(store.save_note), `saved: ${path}`, 'save: success reported')
  // close clean tab and reopen from disk
  await clearTabs()
  r.eq(v(store.tab_count), 0, 'reopen: tab closed cleanly')
  await run(() => store.Open(path))
  r.eq(v(store.active_body), editedText, 'reopen: saved bytes reopened byte-exact')
  r.eq(v(store.active_dirty), false, 'reopen: clean')
}

// 3. External same-length change (mtime kept in the backend test): Save must
// not overwrite; the conflict modal compares local and disk and cancel keeps
// the local edit.  Saving a copy uses create mode only.
{
  const external = Buffer.from(editedText.replace('X', 'Y'))
  ws.setExternal(path, external, { keepStat: true })
  await run(() => store.SrcEdit(editedText.replace('X', 'Z')))
  const beforeWrites = ws.diskWrites.length
  await run(() => store.Save())
  r.eq(v(store.conflict_open), true, 'conflict: dialog opened')
  r.eq(v(store.conflict_kind), 'conflict', 'conflict: kind conflict')
  r.eq(v(store.conflict_local_body), editedText.replace('X', 'Z'), 'conflict: local buffer shown')
  r.eq(v(store.conflict_disk_body), external.toString('utf8'), 'conflict: disk version shown')
  r.eq(v(store.active_body), editedText.replace('X', 'Z'), 'conflict: local buffer kept')
  r.eq(v(store.active_dirty), true, 'conflict: still dirty')
  r.eq(ws.diskWrites.length, beforeWrites, 'conflict: no unconditional overwrite')
  r.eq(ws.files.get(path).bytes, external, 'conflict: external bytes intact')
  const conflictTab = v(store.tabs).find((t) => t.path === path)
  r.check(ws.drafts.get(conflictTab.doc_id)?.event === 'checkpoint', 'conflict: draft remains checkpoint')
  await run(() => store.ConflictCancel())
  r.eq(v(store.conflict_open), false, 'cancel: dialog closed')
  r.eq(v(store.active_body), editedText.replace('X', 'Z'), 'cancel: buffer preserved')
  r.eq(ws.files.get(path).bytes, external, 'cancel: disk untouched')
  // try again, then save copy to a new path (exclusive create)
  await run(() => store.Save())
  r.eq(v(store.conflict_open), true, 'conflict again: dialog reopens')
  const copyPath = 'wiki/conflict-copy.ad'
  await run(() => store.ConflictCopyEdit(copyPath))
  await run(() => store.ConflictSaveCopy())
  r.eq(v(store.conflict_open), false, 'copy: dialog closed after success')
  r.eq(ws.files.get(copyPath)?.bytes.toString('utf8'), editedText.replace('X', 'Z'), 'copy: new file has local buffer')
  const copyCall = ws.writeCalls.at(-1)
  r.eq(copyCall.body.mode, 'create', 'copy: uses exclusive create')
  r.eq(copyCall.body.expected_version, '', 'copy: create carries no expected version')
  r.eq(ws.files.get(path).bytes, external, 'copy: original external file remains')
  r.eq(v(store.active_path), copyPath, 'copy: active document now points to copy')
  r.eq(v(store.active_dirty), false, 'copy: saved copy is clean')
  const copyTab = v(store.tabs).find((t) => t.path === copyPath)
  r.check(copyTab.disk_version.length > 0, 'copy: copy has disk version')
  // a second copy attempt onto the same path is refused exclusively
  await run(() => store.SrcEdit(editedText.replace('X', 'Q')))
  // Force a conflict by external change on the copy path.
  ws.setExternal(copyPath, Buffer.from('other external'))
  await run(() => store.Save())
  r.eq(v(store.conflict_open), true, 'copy conflict: dialog opened')
  await run(() => store.ConflictCopyEdit(copyPath))
  await run(() => store.ConflictSaveCopy())
  r.eq(v(store.conflict_kind), 'exists', 'copy conflict: exclusive create refuses existing target')
  r.eq(ws.files.get(copyPath).bytes.toString('utf8'), 'other external', 'copy conflict: existing target bytes intact')
  r.check(v(store.active_dirty), true, 'copy conflict: buffer still dirty')
}

// 4. Conflict reload: confirm opens for a dirty document, then reads the
// external version and clears dirty/review with a fresh version.
{
  const path2 = `wiki/${sample.name}`
  await clearTabs()
  ws.files.set(path2, Buffer.from(original))
  await run(() => store.Open(path2))
  await run(() => store.SrcEdit(editedText))
  ws.setExternal(path2, Buffer.from('EXTERNAL'))
  await run(() => store.Save())
  r.eq(v(store.conflict_open), true, 'reload: conflict dialog')
  await run(() => store.ConflictReload())
  r.eq(v(store.reload_confirm_open), true, 'reload: dirty document asks confirmation')
  r.eq(v(store.active_body), editedText, 'reload: buffer kept while confirmation pending')
  await run(() => store.ReloadDiscard())
  r.eq(v(store.active_body), 'EXTERNAL', 'reload: external version loaded')
  r.eq(v(store.active_dirty), false, 'reload: clean after reload')
  r.eq(v(store.reload_confirm_open), false, 'reload: confirmation closed')
  const tab = v(store.tabs).find((t) => t.path === path2)
  r.eq(tab.disk_version, ws.files.get(path2).version, 'reload: fresh disk version recorded')
}

// 5. Unknown post-replace result: keep draft + lc_review, block a blind
// retry on the same path, and allow explicit recheck.
{
  const path3 = `wiki/${sample.name}`
  await clearTabs()
  ws.files.set(path3, Buffer.from(original))
  await run(() => store.Open(path3))
  await run(() => store.SrcEdit(editedText))
  const docAfter = v(store.tabs).find((t) => t.path === path3).doc_id
  const writesBefore = ws.diskWrites.length
  const callsBefore = ws.writeCalls.length
  ws.faults.set('write', 'unknown\n\nreadback-failed; backup: .a.jade-save-x.tmp\n\n')
  await run(() => store.Save())
  const tab3 = v(store.tabs).find((t) => t.path === path3)
  r.eq(v(store.conflict_open), true, 'unknown: dialog opened with recovery note')
  r.eq(v(store.conflict_kind), 'unknown', 'unknown: kind unknown')
  r.eq(tab3.lc_review, true, 'unknown: marked for review')
  r.eq(v(store.active_dirty), true, 'unknown: dirty kept')
  r.eq(ws.drafts.get(docAfter)?.event, 'checkpoint', 'unknown: draft kept')
  r.check(/backup|recovery/.test(v(store.conflict_note)), 'unknown: recovery clue shown', v(store.conflict_note))
  ws.faults.delete('write')
  await run(() => store.Save())
  r.eq(ws.writeCalls.length, callsBefore + 1, 'unknown: second Save does not blindly retry')
  r.eq(ws.diskWrites.length, writesBefore, 'unknown: second Save wrote nothing')
  // simulate the write actually landed (disk now equals local buffer)
  ws.setExternal(path3, Buffer.from(editedText))
  await run(() => store.ConflictRecheck())
  r.eq(v(store.conflict_open), false, 'recheck: dialog closed after verified')
  r.eq(tab3.lc_review, false, 'recheck: review cleared')
  r.eq(v(store.active_dirty), false, 'recheck: clean after verified')
}

// 5b. Copy Save As returns unknown: recheck must inspect the copy path, not
// the original conflicted path; original matching local must not clear the
// review/draft.  Once the copy itself is confirmed, the tab switches to it.
{
  await clearTabs()
  const path5 = `wiki/${sample.name}`
  ws.files.set(path5, Buffer.from(original))
  await run(() => store.Open(path5))
  await run(() => store.SrcEdit(editedText))
  const tab5 = v(store.tabs).find((t) => t.path === path5)
  ws.setExternal(path5, Buffer.from(editedText.replace('X', 'Y')), { keepStat: true })
  await run(() => store.Save())
  r.eq(v(store.conflict_open), true, 'copy unknown: original conflict opened')
  const copyUnknown = 'wiki/copy-unknown.ad'
  await run(() => store.ConflictCopyEdit(copyUnknown))
  ws.faults.set('write', 'unknown\n\nreadback-failed; recovery: .copy.tmp\n\n')
  await run(() => store.ConflictSaveCopy())
  r.eq(v(store.conflict_kind), 'unknown', 'copy unknown: unknown reported')
  r.eq(tab5.lc_review, true, 'copy unknown: tab marked for review')
  r.eq(v(store.conflict_recheck), true, 'copy unknown: recheck offered')
  r.eq(v(store.conflict_recheck_path), copyUnknown, 'copy unknown: recheck target is the copy path')
  r.eq(v(store.active_dirty), true, 'copy unknown: dirty kept')
  r.check(ws.drafts.get(tab5.doc_id)?.event === 'checkpoint', 'copy unknown: draft kept')
  // The original path now happens to equal the local bytes.  A buggy recheck
  // reading the original would close the dialog and clear review/dirty.
  ws.faults.delete('write')
  ws.setExternal(path5, Buffer.from(editedText))
  await run(() => store.ConflictRecheck())
  const readCall = ws.calls.filter((c) => c.route === 'read_source_versioned').at(-1)
  r.eq(readCall.body.path, copyUnknown, 'copy recheck: reads the copy path, not the original')
  r.eq(v(store.conflict_open), true, 'copy recheck missing: dialog stays open')
  r.eq(tab5.lc_review, true, 'copy recheck missing: review stays set')
  r.eq(v(store.active_dirty), true, 'copy recheck missing: dirty stays set')
  r.eq(tab5.path, path5, 'copy recheck missing: tab does not switch'
  )
  r.eq(ws.drafts.get(tab5.doc_id)?.event, 'checkpoint', 'copy recheck missing: draft stays checkpoint')
  // Now the copy exists with the local bytes: recheck confirms and switches.
  ws.files.set(copyUnknown, Buffer.from(editedText))
  await run(() => store.ConflictRecheck())
  r.eq(v(store.conflict_open), false, 'copy recheck ok: dialog closes')
  r.eq(tab5.path, copyUnknown, 'copy recheck ok: tab switches to copy')
  r.eq(tab5.key, copyUnknown, 'copy recheck ok: tab key switches to copy')
  r.eq(tab5.lc_review, false, 'copy recheck ok: review cleared')
  r.eq(v(store.active_dirty), false, 'copy recheck ok: clean after verification')
  r.eq(tab5.disk_version, ws.files.get(copyUnknown).version, 'copy recheck ok: copy version recorded')
  r.eq(ws.drafts.get(tab5.doc_id)?.event, 'saved', 'copy recheck ok: draft settled')
}

// 6. A failed save (read-only / sync etc.) reports failure, keeps dirty and
// draft, and does not open a conflict dialog.
{
  const path4 = `wiki/${sample.name}`
  await clearTabs()
  ws.files.set(path4, Buffer.from(original))
  await run(() => store.Open(path4))
  await run(() => store.SrcEdit(editedText))
  const doc4 = v(store.tabs).find((t) => t.path === path4).doc_id
  ws.faults.set('write', 'failed\n\nreadonly\n\n')
  await run(() => store.Save())
  r.eq(v(store.conflict_open), false, 'failed: no conflict dialog')
  r.check(v(store.save_note).startsWith('save-failed:'), 'failed: failure reported honestly', v(store.save_note))
  r.eq(v(store.active_dirty), true, 'failed: dirty kept')
  r.eq(ws.files.get(path4).bytes.toString('utf8'), originalText, 'failed: disk unchanged')
  r.eq(ws.drafts.get(doc4)?.event, 'checkpoint', 'failed: draft kept')
  ws.faults.delete('write')
}

// 7. Untitled Save As uses exclusive create and records the new version.
{
  await clearTabs()
  ws.envVars.set('AUTO_SAVE_PATH', 'wiki/untitled-new.ad')
  await run(() => store.ActNew())
  await run(() => store.SrcEdit('fresh\n'))
  r.eq(v(store.active_dirty), true, 'untitled: dirty')
  const before = ws.diskWrites.length
  await run(() => store.Save())
  r.eq(ws.diskWrites.length, before + 1, 'untitled: one create write')
  r.eq(ws.writeCalls.at(-1).body.mode, 'create', 'untitled: create mode')
  r.eq(ws.files.get('wiki/untitled-new.ad')?.bytes.toString('utf8'), 'fresh\n', 'untitled: bytes created')
  r.eq(v(store.active_path), 'wiki/untitled-new.ad', 'untitled: path updated')
  r.eq(v(store.active_dirty), false, 'untitled: clean after save')
  r.eq(ws.files.get('wiki/untitled-new.ad').version, v(store.tabs)[0].disk_version, 'untitled: version recorded')
}

// 8. Existing create target is refused without overwrite (Save As conflict).
{
  ws.envVars.set('AUTO_SAVE_PATH', 'wiki/untitled-new.ad')
  await clearTabs()
  await run(() => store.ActNew())
  await run(() => store.SrcEdit('different\n'))
  await run(() => store.Save())
  r.eq(v(store.conflict_open), true, 'create exists: conflict dialog')
  r.eq(v(store.conflict_kind), 'exists', 'create exists: kind exists')
  r.eq(ws.files.get('wiki/untitled-new.ad').bytes.toString('utf8'), 'fresh\n', 'create exists: target intact')
  r.eq(v(store.active_dirty), true, 'create exists: local buffer kept')
}

const wall = Math.round(t0() - start)
r.finish({ measures: { api_calls: ws.calls.length, disk_writes: ws.diskWrites.length }, wallMs: wall })
