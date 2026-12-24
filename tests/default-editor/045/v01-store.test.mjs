// PLAN-045 · V-01 / AC-01 (headless host) — the generated Vue EditorStore
// with responses held and released per request. A save of B that is still in
// flight while the user closes A, switches to C or closes and reopens B must
// only ever write B, never rewrite the page the user is on, and never be
// accepted by a newer instance of B. Concurrent opens of one file identity
// produce one tab.
//
//   node tests/default-editor/045/v01-store.test.mjs
import { loadStore, workspace, run, settle, consoleTrail } from './lib/host.mjs'
import { recorder, t0 } from './lib/recorder.mjs'

const r = recorder('045-v01-store')
const start = t0()
const v = (ref) => ref.value
const ws = workspace()
const store = await loadStore()
const A = 'wiki/a.ad'
const B = 'wiki/b.ad'
const C = 'wiki/c.ad'
const D = 'wiki/d.ad'
const E = 'wiki/e.ad'
ws.files.set(A, Buffer.from('AAA\n'))
ws.files.set(B, Buffer.from('BBB\n'))
ws.files.set(C, Buffer.from('CCC\n'))
ws.files.set(D, Buffer.from('DDD\n'))
ws.files.set(E, Buffer.from('EEE\n'))
ws.files.set('wiki/f.ad', Buffer.from('FFF\n'))
ws.files.set('wiki/f.ad', Buffer.from('FFF\n'))
const disk = (p) => ws.files.get(p)?.bytes.toString('utf8')
const tab = (p) => v(store.tabs).find((t) => t.path === p)
const idx = (p) => v(store.tabs).findIndex((t) => t.path === p)
const until = async (pred) => {
  for (let i = 0; i < 200 && !pred(); i++) await settle()
  return pred()
}

await run(() => store.Open(A))
await run(() => store.Open(B))
await run(() => store.Open(C))
r.eq(v(store.tab_count), 3, 'open: three tabs for three files')

// 1. Delayed save of B: close A, switch to C while the write is in flight.
{
  await run(() => store.TabActivate(idx(B)))
  await run(() => store.SrcEdit('BBB-X\n'))
  const b = tab(B)
  r.eq(v(store.active_dirty), true, 'edit: B dirty')
  r.eq(b.draft_seq, 1, 'edit: B draft checkpoint confirmed')
  const bVersion = b.disk_version
  const gate = ws.hold('write_source_versioned')
  const saving = run(() => store.Save())
  r.eq(await until(() => ws.callsTo('write_source_versioned').length === 1), true, 'save: write request issued')
  const req = ws.callsTo('write_source_versioned')[0].body
  r.eq(req.path, B, 'save: request path is B')
  r.eq(req.expected_version, bVersion, 'save: expected version is the version read for B')
  r.eq(req.body, 'BBB-X\n', 'save: request body is the B revision')
  await run(() => store.CloseTab(idx(A)))
  r.eq(v(store.tab_count), 2, 'in flight: clean A closed')
  await run(() => store.TabActivate(idx(C)))
  r.eq(v(store.active_path), C, 'in flight: user switched to C')
  gate.release()
  await saving
  r.eq(await until(() => v(store.save_busy_uid) === 0), true, 'receipt: the in-flight save completed')
  r.eq(disk(B), 'BBB-X\n', 'receipt: disk has the B revision')
  r.eq(disk(C), 'CCC\n', 'receipt: C on disk untouched')
  r.eq(ws.callsTo('write_source_versioned').length, 1, 'receipt: exactly one write request')
  r.eq(v(store.active_path), C, 'receipt: active page stays C')
  r.eq(v(store.active_key), C, 'receipt: active key stays C')
  r.eq(v(store.active_body), 'CCC\n', 'receipt: C buffer is not rewritten with B')
  r.eq(v(store.active_dirty), false, 'receipt: C not marked and not cleared')
  r.eq(tab(C).dirty, false, 'receipt: C tab stays clean')
  r.eq(v(store.tabs)[v(store.tab)].path, C, 'receipt: tab index and active projection agree')
  r.eq(tab(B).dirty, false, 'receipt: B clean after its own save')
  r.eq(tab(B).original_body, 'BBB-X\n', 'receipt: B baseline advanced')
  r.check(tab(B).disk_version !== bVersion, 'receipt: B version advanced')
  r.check(consoleTrail().some((l) => l === 'saved: ' + B), 'receipt: success logged for B')
  r.eq(v(store.save_busy_uid), 0, 'receipt: B no longer busy')
}

// 2. Close and reopen B during its save: the new instance does not accept the
// old receipt; it keeps its own buffer and its own version baseline.
{
  const oldUid = tab(B).tab_uid
  await run(() => store.TabActivate(idx(B)))
  await run(() => store.SrcEdit('BBB-XY\n'))
  const gate = ws.hold('write_source_versioned')
  const saving = run(() => store.Save())
  r.eq(await until(() => ws.callsTo('write_source_versioned').length === 2), true, 'reopen: second write in flight')
  const count = v(store.tab_count)
  await run(() => store.CloseTab(idx(B)))
  r.eq(v(store.confirm_open), true, 'reopen: dirty B asks for confirmation')
  await run(() => store.ConfirmClose())
  r.eq(v(store.tab_count), count - 1, 'reopen: old B instance closed')
  const readGate = ws.hold('read_source_versioned')
  const opening = run(() => store.Open(B))
  const enteredOk = await Promise.race([readGate.entered.then(() => true), new Promise((res) => setTimeout(() => res(false), 1500))])
  if (!enteredOk) { console.error('DBG', JSON.stringify(v(store.open_inflight)), v(store.tab_count), ws.calls.slice(-6).map((c) => c.route).join(',')) }
  r.eq(enteredOk, true, 'reopen: read in flight')
  readGate.release()
  await opening
  const nb = tab(B)
  r.eq(v(store.tab_count), count, 'reopen: B reopened as one tab')
  r.check(nb && nb.tab_uid !== oldUid, 'reopen: new instance has a new identity')
  r.eq(nb.body, 'BBB-X\n', 'reopen: new instance read the pre-save bytes')
  const reopenedVersion = nb.disk_version
  gate.release()
  await saving
  r.eq(await until(() => v(store.save_busy_uid) === 0), true, 'stale receipt: the in-flight save completed')
  r.eq(disk(B), 'BBB-XY\n', 'stale receipt: the closed instance had already committed')
  r.eq(v(store.tabs).filter((t) => t.path === B).length, 1, 'stale receipt: still one B tab')
  r.eq(nb.body, 'BBB-X\n', 'stale receipt: new instance buffer unchanged')
  r.eq(nb.original_body, 'BBB-X\n', 'stale receipt: new instance baseline unchanged')
  r.eq(nb.dirty, false, 'stale receipt: new instance not cleared or dirtied by the old receipt')
  r.eq(nb.disk_version, reopenedVersion, 'stale receipt: new instance keeps its own version baseline')
  r.eq(v(store.active_path), B, 'stale receipt: active page still the reopened B')
  r.check(v(store.save_note).includes('重新载入'), 'stale receipt: user told the page needs a reload', v(store.save_note))
  r.eq(ws.drafts.get(nb.doc_id)?.some((x) => x.event === 'checkpoint') ?? false, false, 'stale receipt: no draft left for the closed revision')
}

// 3. Two opens of one file identity while its read is in flight: one read,
// one tab, activated once the read completes.
{
  const before = v(store.tab_count)
  const reads = ws.callsTo('read_source_versioned').length
  const gate = ws.hold('read_source_versioned')
  const first = run(() => store.Open(D))
  await gate.entered
  await run(() => store.Open('./wiki//d.ad'))
  r.eq(v(store.tab_count), before, 'concurrent open: no tab before the read returns')
  r.eq(v(store.active_path), B, 'concurrent open: the duplicate request does not activate')
  gate.release()
  await first
  r.eq(ws.callsTo('read_source_versioned').length, reads + 1, 'concurrent open: exactly one read')
  r.eq(v(store.tab_count), before + 1, 'concurrent open: exactly one tab')
  r.eq(v(store.tabs).filter((t) => t.path === D).length, 1, 'concurrent open: one identity')
  r.eq(v(store.active_path), D, 'concurrent open: first request activates the document')
  await run(() => store.Open('wiki/./d.ad'))
  r.eq(v(store.tab_count), before + 1, 'canonical identity: alias path resolves to the open tab')
}

// 4. A document opened while the user moves to another page opens in the
// background; the late read does not steal the activation.
{
  const gate = ws.hold('read_source_versioned')
  const opening = run(() => store.Open(E))
  await gate.entered
  await run(() => store.TabActivate(idx(C)))
  r.eq(v(store.active_path), C, 'late read: user on C')
  gate.release()
  await opening
  r.check(tab(E) !== undefined, 'late read: E opened in the background')
  r.eq(v(store.active_path), C, 'late read: C stays active')

  // 4b. A request that fails does not take the activation right of the read
// that is still in flight and succeeds.
{
  const gate = ws.hold('read_source_versioned')
  const opening = run(() => store.Open(D.replace('d.ad', 'zz-missing.ad')))
  const held = ws.hold('read_source_versioned')
  const good = run(() => store.Open('wiki/f.ad'))
  await Promise.all([gate.entered, held.entered])
  held.release()
  await good
  r.check(tab('wiki/f.ad') !== undefined, 'failed open: the successful read opened its document')
  gate.release()
  await opening
  r.eq(v(store.active_path), 'wiki/f.ad', 'failed open: the failed request does not take the activation')
}

// 5. Saves of one document are serial: a second Save during the in-flight
  // one is refused and issues no second write.
  await run(() => store.TabActivate(idx(E)))
  await run(() => store.SrcEdit('EEE-1\n'))
  const writes = ws.callsTo('write_source_versioned').length
  const g2 = ws.hold('write_source_versioned')
  const s1 = run(() => store.Save())
  await g2.entered
  await run(() => store.Save())
  await until(() => v(store.save_result) === 'busy')
  r.eq(ws.callsTo('write_source_versioned').length, writes + 1, 'serial save: no second write while the first is in flight')
  r.eq(v(store.save_result), 'busy', 'serial save: second Save reported busy')
  g2.release()
  await s1
  r.eq(await until(() => v(store.save_busy_uid) === 0), true, 'serial save: the first write completed')
  r.eq(ws.callsTo('write_source_versioned').length, writes + 1, 'serial save: still one write after the receipt')
  r.eq(disk(E), 'EEE-1\n', 'serial save: E saved')
  r.eq(tab(E).dirty, false, 'serial save: E clean')
}

for (const t of v(store.tabs)) r.eq(t.dirty, false, `end: ${t.path} clean`)
r.eq([A, C].map(disk).join('|'), 'AAA\n|CCC\n', 'end: A and C never written')
const wallMs = Math.round(t0() - start)
r.finish({ wallMs })
