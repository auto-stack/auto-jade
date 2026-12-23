// PLAN-043 · V-01 / AC-01 — the Vue source control's text path keeps every
// byte it did not type, and one undo restores the file.
//
//   node tests/default-editor/043/v01-shell.test.mjs
//
// Real path: CodeMirror state (the generated project's own packages) driven by
// transactions, mapped by the GENERATED shell library sourceEol.ts — the same
// code CodeEditor.vue's updateListener runs for every keystroke. Each of the
// 44 replayable 042 inputs is opened, X is typed at its first heading (an
// empty document: at 0), then undone.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { loadCm, openSource, docPos } from './lib/cm.mjs'
import { insertXFixtures, withX } from './lib/expect.mjs'
import { recorder, utf8, t0, eqBuf } from './lib/recorder.mjs'

const r = recorder('043-v01-shell')
const start = t0()
const cm = await loadCm()
const fx = insertXFixtures()
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'editor-check-043-shell-'))

let typed = 0
for (const f of fx) {
  const original = utf8(f.bytes)
  const expected = utf8(withX(f))
  const ed = openSource(cm, original)
  const label = f.name
  r.eq(ed.text, original, `${label}: the opened text is the file`)
  r.eq(ed.st.doc.toString(), new cm.eol.SourceText(original).doc, `${label}: the document is the file's lines`)
  const pos = docPos(cm, original, f.start)
  ed.type(pos, 'X')
  r.eq(ed.emitted, expected, `${label}: the emitted text is the file plus one X`)
  r.eq(ed.text, expected, `${label}: the buffer is the file plus one X`)
  r.eq(new cm.eol.SourceText(ed.text).doc, ed.st.doc.toString(), `${label}: the line table agrees with the document`)
  r.eq(ed.caret, pos + 1, `${label}: the caret follows the typed byte`)
  r.eq(ed.historyDepth, 1, `${label}: one history entry`)
  // What the host does on every render: it pushes the value it holds. Right
  // after the keystroke that is still the loaded value — a stale picture that
  // must not revert the typed text.
  r.eq(ed.external(original), null, `${label}: a stale re-push is ignored`)
  r.eq(ed.text, expected, `${label}: the stale re-push leaves the typed text`)
  r.eq(ed.caret, pos + 1, `${label}: the stale re-push leaves the caret`)
  r.eq(ed.historyDepth, 1, `${label}: the stale re-push leaves the history alone`)
  // Then the handler has run and the host pushes the text it was told.
  r.eq(ed.external(ed.emitted), null, `${label}: echoing the emitted text changes nothing`)
  r.eq(ed.historyDepth, 1, `${label}: the echo leaves the history alone`)
  // A second keystroke; the host lags behind by one render again.
  ed.type(pos + 1, 'Y')
  const both = utf8(Buffer.concat([f.bytes.subarray(0, f.start), Buffer.from('XY'), f.bytes.subarray(f.end)]))
  r.eq(ed.emitted, both, `${label}: the second byte is emitted`)
  r.eq(ed.external(expected), null, `${label}: the previous emitted text is not new`)
  r.eq(ed.external(original), null, `${label}: the loaded value is still not new`)
  r.eq(ed.text, both, `${label}: two typed bytes survive the lagging host`)
  // CodeMirror groups neighbouring keystrokes into one undo event (as editors
  // do): one undo takes both bytes back to the file.
  r.check(ed.undo(), `${label}: undo has an entry to undo`)
  r.eq(ed.emitted, original, `${label}: undo emits the file again`)
  r.eq(ed.caret, pos, `${label}: undo puts the caret back`)
  r.eq(ed.historyDepth, 0, `${label}: the history is exhausted by that undo`)
  r.check(ed.redo(), `${label}: redo has an entry to redo`)
  r.eq(ed.emitted, both, `${label}: redo restores the typed bytes`)
  // The host replaces the document (another file is opened): a NEW value with
  // no edit outstanding is applied, and is not an undo step.
  r.eq(ed.external(ed.emitted), null, `${label}: the host acknowledges the redo`)
  const other = 'other\r\ndocument\r\n'
  r.eq(ed.external(other), new cm.eol.SourceText(other).doc, `${label}: a new host value replaces the document`)
  r.eq(ed.text, other, `${label}: the buffer is the new host value`)
  // CodeMirror cannot rebase its history over a replacement it did not
  // record: the history before it is gone, and undo never resurrects the
  // previous document.
  ed.undo()
  r.eq(ed.text, other, `${label}: the replaced document is not undone`)
  typed += 1
}
// Evidence: the edited text of three representative inputs, for the record.
fs.writeFileSync(path.join(scratch, 'expected.txt'), fx.map((f) => `${f.name} ${utf8(withX(f)).length}`).join('\n'))
const wall = Math.round(t0() - start)
r.finish({ measures: { fixtures: typed, ms_per_fixture: +(wall / typed).toFixed(1) }, scratch, wallMs: wall })
