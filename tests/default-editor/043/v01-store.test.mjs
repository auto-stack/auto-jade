// PLAN-043 · V-01 / AC-01 — the host keeps the whole source, judges dirty by
// bytes against the saved source, and a local edit undone is clean again.
//
//   node tests/default-editor/043/v01-store.test.mjs
//
// Real path: the GENERATED Vue EditorStore composable and API client (the
// files the Vue build consumes), with `fetch` answered by an in-memory
// workspace. The control's text is what v01-shell proved the control emits:
// the file plus one X, then the file again after one undo.
import { loadStore, workspace, run } from './lib/host.mjs'
import { insertXFixtures, withX } from './lib/expect.mjs'
import { recorder, utf8, t0 } from './lib/recorder.mjs'

const r = recorder('043-v01-store')
const start = t0()
const ws = workspace()
const store = await loadStore()
const fx = insertXFixtures()
const v = (x) => x.value

let opened = 0
for (const f of fx) {
  const path = `wiki/${f.name}`
  ws.files.set(path, Buffer.from(f.bytes))
  const before = v(store.edits)
  await run(() => store.Open(path))
  const tab = v(store.tabs).find((t) => t.path === path)
  const label = f.name
  r.check(tab !== undefined, `${label}: the document opens`)
  if (!tab) continue
  r.eq(v(store.active_body), utf8(f.bytes), `${label}: the buffer is the whole file`)
  r.eq(tab.body, utf8(f.bytes), `${label}: the tab holds the whole file`)
  r.eq(tab.original_body, utf8(f.bytes), `${label}: the saved source is the whole file`)
  r.eq(v(store.active_dirty), false, `${label}: a freshly opened document is clean`)
  r.eq(tab.dirty, false, `${label}: the tab is clean`)
  r.eq(v(store.active_rev), 0, `${label}: a freshly opened document is at revision 0`)
  r.eq(v(store.active_ro), '', `${label}: a UTF-8 document is editable`)
  r.check(!ws.calls.some((c) => c.route === 'read_wiki'), `${label}: the front never reads the body`)
  // the control's text after one X
  await run(() => store.SrcEdit(utf8(withX(f))))
  r.eq(v(store.active_body), utf8(withX(f)), `${label}: the buffer is the file plus one X`)
  r.eq(v(store.active_dirty), true, `${label}: one typed byte makes the document dirty`)
  r.eq(tab.dirty, true, `${label}: the tab is dirty`)
  r.eq(v(store.active_rev), 1, `${label}: the revision advanced once`)
  r.eq(v(store.edits), before + 1, `${label}: one edit counted`)
  // the control's text after one undo
  await run(() => store.SrcEdit(utf8(f.bytes)))
  r.eq(v(store.active_body), utf8(f.bytes), `${label}: the buffer is the file again`)
  r.eq(v(store.active_dirty), false, `${label}: undone back to the saved source, the document is clean`)
  r.eq(tab.dirty, false, `${label}: the tab is clean again`)
  r.eq(v(store.active_rev), 2, `${label}: the revision advanced again`)
  r.eq(tab.original_body, utf8(f.bytes), `${label}: the saved source never moved`)
  // a text that equals the buffer is not an edit
  await run(() => store.SrcEdit(utf8(f.bytes)))
  r.eq(v(store.active_rev), 2, `${label}: an unchanged text does not advance the revision`)
  r.eq(v(store.edits), before + 2, `${label}: an unchanged text is not counted`)
  opened += 1
}
r.check(opened === fx.length, 'every fixture opened', `${opened}/${fx.length}`)
r.eq(ws.writes.length, 0, 'no write request was made')
r.eq(ws.files.get(`wiki/${fx[3].name}`), Buffer.from(fx[3].bytes), 'the workspace file is untouched')
const wall = Math.round(t0() - start)
r.finish({ measures: { documents: opened, api_calls: ws.calls.length }, wallMs: wall })
