// PLAN-043 · V-02 / AC-02 — line endings stay observable, an undecodable file
// is read-only with a reason, and no write request leaves the host.
//
//   node tests/default-editor/043/v02-store.test.mjs
//
// Real path: the GENERATED Vue EditorStore + API client (in-memory workspace).
// The texts fed to the store are what v02-shell proved the Vue control emits.
import { loadStore, workspace, run, consoleTrail } from './lib/host.mjs'
import { loadCm, openSource } from './lib/cm.mjs'
import { insertXFixtures, withNewLineAfter } from './lib/expect.mjs'
import { recorder, utf8, t0 } from './lib/recorder.mjs'

const r = recorder('043-v02-store')
const start = t0()
const ws = workspace()
const store = await loadStore()
const cm = await loadCm()
const fx = insertXFixtures()
const crlf = fx.find((f) => f.name === '03-bom-yaml-crlf-two-links.ad')
const v = (x) => x.value

// 1. A new line in a CRLF file keeps CRLF; existing lines keep their bytes.
{
  const path = 'wiki/crlf.ad'
  ws.files.set(path, Buffer.from(crlf.bytes))
  await run(() => store.Open(path))
  r.eq(v(store.active_body), utf8(crlf.bytes), 'CRLF file: opened byte-exact')
  const ed = openSource(cm, utf8(crlf.bytes))
  const lines = cm.eol.splitRaw(utf8(crlf.bytes))
  let at = 0
  for (let i = 0; i < 2; i++) at += lines[i].text.length + 1
  at += lines[2].text.length
  r.check(ed.enter(at), 'CRLF file: Enter accepted at the end of line 3')
  await run(() => store.SrcEdit(ed.emitted))
  r.eq(v(store.active_body), utf8(withNewLineAfter(crlf.bytes, 2, '\r\n')), 'CRLF file: the buffer has a new CRLF line')
  r.check(v(store.active_body).includes('\r\n\r\n'), 'CRLF file: the new line break is CRLF (observable)')
  r.eq(v(store.active_body).replace('\r\n\r\n', '\r\n'), utf8(crlf.bytes), 'CRLF file: existing lines are unchanged')
  r.eq(v(store.active_dirty), true, 'CRLF file: dirty after the new line')
  ed.undo()
  await run(() => store.SrcEdit(ed.emitted))
  r.eq(v(store.active_body), utf8(crlf.bytes), 'CRLF file: undone to the saved source')
  r.eq(v(store.active_dirty), false, 'CRLF file: clean after the undo')
}

// 2. A file that is not UTF-8 opens read-only with a reason; nothing gets in.
{
  const path = 'wiki/not-utf8.ad'
  const bytes = Buffer.from([0xff, 0xfe, 0x23, 0x00, 0x20, 0x00, 0x74, 0x00]) // UTF-16LE "# t"
  ws.files.set(path, { undecodable: true, bytes })
  await run(() => store.Open(path))
  const tab = v(store.tabs).find((t) => t.path === path)
  r.check(tab !== undefined, 'undecodable: the document opens')
  r.eq(v(store.active_body), '', 'undecodable: nothing is loaded into the buffer')
  r.check(v(store.active_ro) !== '', 'undecodable: a read-only reason is shown')
  r.check(/UTF-8/.test(v(store.active_ro)), 'undecodable: the reason names the encoding', v(store.active_ro))
  r.eq(tab.src_ro, v(store.active_ro), 'undecodable: the tab carries the reason')
  r.eq(v(store.active_dirty), false, 'undecodable: clean')
  const before = v(store.edits)
  await run(() => store.SrcEdit('X'))
  r.eq(v(store.active_body), '', 'undecodable: typed text is refused')
  r.eq(v(store.edits), before, 'undecodable: the refused text is not an edit')
  r.eq(v(store.edits_refused), 1, 'undecodable: the refusal is counted')
  await run(() => store.Edit('Y'))
  r.eq(v(store.active_body), '', 'undecodable: the store entry refuses too')
  r.eq(v(store.edits_refused), 2, 'undecodable: the second refusal is counted')
  await run(() => store.Save())
  r.eq(v(store.writes_refused), 1, 'undecodable: Save is closed and counted')
  r.eq(ws.writes.length, 0, 'undecodable: no write request')
  r.eq(ws.files.get(path).bytes, bytes, 'undecodable: the file is untouched')
  r.check(!v(store.active_body).includes('\ufffd'), 'undecodable: no replacement character in the buffer')
}

// 3. Legacy raw write_wiki stays permanently closed after PLAN-044: Save routes
//    only through versioned save (and on transport failure keeps buffer dirty & disk untouched).
{
  const f = fx.find((x) => x.name === '写作示例.ad')
  const path = 'wiki/save-closed.ad'
  ws.files.set(path, Buffer.from(f.bytes))
  await run(() => store.Open(path))
  const text = utf8(Buffer.concat([f.bytes.subarray(0, f.start), Buffer.from('X'), f.bytes.subarray(f.end)]))
  await run(() => store.SrcEdit(text))
  r.eq(v(store.active_dirty), true, 'save closed: dirty before Save')
  const writesBefore = ws.writes.length
  await run(() => store.Save())
  r.eq(ws.writes.length, writesBefore, 'save closed: zero legacy write_wiki requests')
  r.check(ws.calls.some((c) => c.route === 'write_source_versioned'), 'save closed: Save routes exclusively via versioned save')
  r.check(/save-failed|failed/.test(v(store.save_note)), 'save closed: transport failure reported honestly', v(store.save_note))
  r.eq(v(store.active_body), text, 'save closed: the buffer keeps the edit')
  r.eq(v(store.active_dirty), true, 'save closed: the document stays dirty')
  r.eq(ws.files.get(path), Buffer.from(f.bytes), 'save closed: the file on disk is untouched')
  r.check(!ws.calls.some((c) => c.route === 'write_wiki'), 'save closed: legacy write_wiki never called')
}

// 4. No buffer ever carries a replacement character for undecodable bytes.
for (const f of fx) {
  const path = `wiki/${f.name}`
  ws.files.set(path, Buffer.from(f.bytes))
  await run(() => store.Open(path))
  r.check(!v(store.active_body).includes('\ufffd') || utf8(f.bytes).includes('\ufffd'), `${f.name}: no replacement character introduced`)
}
r.eq(ws.writes.length, 0, 'no write request was made in this case')
const wall = Math.round(t0() - start)
r.finish({ measures: { api_calls: ws.calls.length }, wallMs: wall })
