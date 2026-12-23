// PLAN-043 · V-03 / AC-03 — the preview is read-only and may fail; switching
// between documents and modes never carries text across.
//
//   node tests/default-editor/043/v03-store.test.mjs
//
// Real path: the GENERATED Vue EditorStore + API client (in-memory workspace).
// Edit A, enter its preview, switch to B, then let A's (delayed) render report
// back and a failure be injected; finally Save is attempted from a preview.
import { loadStore, workspace, run } from './lib/host.mjs'
import { recorder, utf8, t0 } from './lib/recorder.mjs'

const r = recorder('043-v03-store')
const start = t0()
const A = 'wiki/a.ad'
const B = 'wiki/b.ad'
const A0 = Buffer.from('\uFEFF---\r\ntitle: A\r\n---\r\n# A 标题\r\n正文\r\n')
const A1 = Buffer.from('\uFEFF---\r\ntitle: A\r\n---\r\n# XA 标题\r\n正文\r\n')
const B0 = Buffer.from('# B 标题\n正文\n')
const ws = workspace(new Map([[A, Buffer.from(A0)], [B, Buffer.from(B0)]]))
const store = await loadStore()
const v = (x) => x.value
const tab = (p) => v(store.tabs).find((t) => t.path === p)

await run(() => store.Open(A))
r.eq(v(store.active_body), utf8(A0), 'A opens with its own bytes')
r.eq(v(store.preview), false, 'A opens in source mode')
r.eq(v(store.src_show), true, 'A: the source control is shown')
await run(() => store.SrcEdit(utf8(A1)))
r.eq(v(store.active_rev), 1, 'A: edited once')
const aTab = tab(A)

// Enter A's preview: a ticket for (A, revision 1) and a snapshot of the text.
await run(() => store.SrcMode('preview'))
r.eq(v(store.preview), true, 'A: preview on')
r.eq(v(store.src_show), false, 'A: the source control is hidden, not replaced')
r.eq(v(store.preview_key), A, 'A: the ticket names the document')
r.eq(v(store.preview_rev), 1, 'A: the ticket names the revision')
r.eq(v(store.preview_src), utf8(A1), 'A: the preview reads a snapshot of the edited text')
r.eq(aTab.body, utf8(A1), 'A: the preview does not touch the buffer')
r.eq(v(store.active_dirty), true, 'A: still dirty in preview')

// Switch to B while A's render is still on its way.
await run(() => store.Open(B))
r.eq(v(store.active_key), B, 'B is the active document')
r.eq(v(store.preview), false, 'switching tabs leaves the preview')
r.eq(v(store.src_show), true, 'B: shown in source mode')
r.eq(v(store.active_body), utf8(B0), 'B carries B\'s bytes, none of A')
r.eq(v(store.active_rev), 0, 'B is at revision 0')
r.eq(tab(A).body, utf8(A1), 'A keeps its own bytes while B is active')
r.eq(tab(A).dirty, true, 'A is still dirty')

// A's delayed report for its own (old) ticket arrives now: dropped.
await run(() => store.PreviewShown(A, 1))
r.eq(v(store.preview), false, 'A\'s late render report does not reopen a preview')
r.eq(v(store.preview_dropped), 1, 'A\'s late report is counted as dropped')
r.eq(v(store.active_body), utf8(B0), "A's late report does not touch B")

// B's preview, then reports that do not match its ticket: dropped.
await run(() => store.SrcMode('preview'))
r.eq(v(store.preview_key), B, 'B: the ticket names B')
r.eq(v(store.preview_rev), 0, 'B: the ticket names revision 0')
r.eq(v(store.preview_src), utf8(B0), 'B: the preview reads B\'s bytes')
await run(() => store.PreviewFail(B, 7, 'late'))
r.eq(v(store.preview), true, 'B: a report for another revision is dropped')
r.eq(v(store.preview_state), 'render', 'B: still rendering')
await run(() => store.PreviewFail(A, 1, 'late A'))
r.eq(v(store.preview), true, 'B: a report for another document is dropped')
r.eq(v(store.preview_dropped), 3, 'two more drops counted')
await run(() => store.PreviewShown(B, 0))
r.eq(v(store.preview_state), 'shown', 'B: the matching report marks the preview shown')

// The failure for the current ticket: back to source, with a retry hint.
await run(() => store.SrcMode('source'))
await run(() => store.SrcMode('preview'))
await run(() => store.PreviewFail(B, 0, '渲染器报错'))
r.eq(v(store.preview), false, 'B: a failed preview returns to source')
r.eq(v(store.src_show), true, 'B: the source control is shown again')
r.eq(v(store.preview_state), 'error', 'B: the failure is recorded')
r.eq(v(store.preview_error), '渲染器报错', 'B: the reason is kept')
r.check(/重试/.test(v(store.save_note)), 'B: the note offers a retry', v(store.save_note))
r.eq(v(store.active_body), utf8(B0), 'B: a failed preview leaves the buffer alone')
r.eq(tab(A).body, utf8(A1), 'A: unaffected by B\'s failed preview')
r.eq(v(store.active_rev), 0, 'B: no revision change from a preview')
r.eq(tab(B).dirty, false, 'B: still clean')

// Retry opens a fresh ticket; the failure state clears.
await run(() => store.SrcMode('preview'))
r.eq(v(store.preview), true, 'B: retry turns the preview on')
r.eq(v(store.preview_state), 'render', 'B: retry starts a new render')
r.eq(v(store.preview_error), '', 'B: the previous failure is cleared')
// An edit invalidates the ticket: its late report is dropped.
await run(() => store.SrcMode('source'))
await run(() => store.SrcEdit('# YB 标题\n正文\n'))
r.eq(v(store.active_rev), 1, 'B: edited')
r.eq(v(store.preview), false, 'B: an edit leaves no preview')
await run(() => store.PreviewShown(B, 0))
r.eq(v(store.preview_dropped), 4, 'the report for the invalidated ticket is dropped')

// Save attempted while a preview is open: closed, no request, buffers intact.

// Ctrl+E is a round trip: from the preview it returns to source, writes nothing.
r.eq(v(store.preview), false, 'toggle: B starts in source')
await run(() => store.SrcToggle())
r.eq(v(store.preview), true, 'toggle: Ctrl+E from source enters the preview')
r.eq(v(store.preview_src), '# YB 标题\n正文\n', 'toggle: the preview reads the edited text')
await run(() => store.SrcToggle())
r.eq(v(store.preview), false, 'toggle: Ctrl+E from the preview returns to source')
r.eq(v(store.src_show), true, 'toggle: the source control is shown again')
r.eq(v(store.active_rev), 1, 'toggle: no revision change')
r.eq(v(store.active_body), '# YB 标题\n正文\n', 'toggle: the buffer is untouched')
await run(() => store.SrcToggle())
r.eq(v(store.preview), true, 'toggle: and back again')
r.eq(v(store.preview_rev), 1, 'toggle: the new ticket names the current revision')
const writesBeforeToggle = ws.writes.length
await run(() => store.Save())
r.eq(ws.writes.length, writesBeforeToggle, 'toggle: Save from the preview makes no write request')
r.eq(v(store.preview), true, 'toggle: the preview stays on after the refused Save')

// Back to A: its edited bytes and its dirty state are intact.
await run(() => store.Open(A))
r.eq(v(store.active_body), utf8(A1), 'A: the edited bytes are intact')
r.eq(v(store.active_rev), 1, 'A: still at revision 1')
r.eq(v(store.active_dirty), true, 'A: still dirty')
r.eq(tab(B).body, '# YB 标题\n正文\n', 'B: keeps its own edit')
r.eq(ws.files.get(A), Buffer.from(A0), 'A on disk is untouched')
r.eq(ws.files.get(B), Buffer.from(B0), 'B on disk is untouched')
const wall = Math.round(t0() - start)
r.finish({ measures: { api_calls: ws.calls.length }, wallMs: wall })
