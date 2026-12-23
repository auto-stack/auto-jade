// PLAN-043 · V-02 / AC-02 — new lines inherit the adjacent line ending and
// existing lines keep theirs (Vue source control).
//
//   node tests/default-editor/043/v02-shell.test.mjs
//
// Enter is CodeMirror's own insertNewlineAndIndent (the shell's Enter key);
// the text is read back through the GENERATED shell library. Then a randomized
// run checks the invariant the shell relies on: the line table always agrees
// with the document, and on uniform-ending files every undo returns to the
// previous exact bytes.
import { loadCm, openSource, docPos } from './lib/cm.mjs'
import { insertXFixtures, withNewLineAfter } from './lib/expect.mjs'
import { recorder, utf8, t0 } from './lib/recorder.mjs'

const r = recorder('043-v02-shell')
const start = t0()
const cm = await loadCm()
const fx = insertXFixtures()
const by = (name) => fx.find((f) => f.name === name)

// (fixture, 0-based line whose END gets the new line, the ending it must take)
for (const [name, line, eol] of [
  ['03-bom-yaml-crlf-two-links.ad', 0, '\r\n'],
  ['03-bom-yaml-crlf-two-links.ad', 4, '\r\n'],
  ['04-mixed-newlines.ad', 0, '\r\n'],
  ['04-mixed-newlines.ad', 1, '\n'],
  ['05-trailing-blank.ad', 0, '\n'],
  ['16-no-final-newline.ad', 0, '\n'],
  ['AutoDown 语法速查.ad', 8, '\n'],
  ['写作示例.ad', 12, '\n'],
]) {
  const f = by(name)
  const original = utf8(f.bytes)
  const ed = openSource(cm, original)
  // document position of the end of `line` (before its line break)
  const lines = cm.eol.splitRaw(original)
  let at = 0
  for (let i = 0; i < line; i++) at += lines[i].text.length + 1
  at += lines[line].text.length
  if (!(at <= ed.st.doc.length)) throw new Error(`${name}:${line}: caret ${at} outside document of ${ed.st.doc.length}: ${JSON.stringify(original)}`)
  r.check(ed.enter(at), `${name}:${line}: Enter is accepted`)
  r.eq(ed.emitted, utf8(withNewLineAfter(f.bytes, line, eol)), `${name}:${line}: the new line takes ${JSON.stringify(eol)}`)
  r.check(ed.undo(), `${name}:${line}: undo has an entry`)
  r.eq(ed.emitted, original, `${name}:${line}: one undo restores the file`)
  r.check(ed.redo(), `${name}:${line}: redo has an entry`)
  r.eq(ed.emitted, utf8(withNewLineAfter(f.bytes, line, eol)), `${name}:${line}: redo restores the new line`)
}

// An empty document starts with LF, whatever is typed around it; undoing
// everything returns to empty (CodeMirror may group neighbouring keystrokes
// into one undo event, so the number of events is not an expectation).
{
  const ed = openSource(cm, '')
  ed.type(0, '甲')
  r.check(ed.enter(1), 'empty document: Enter is accepted')
  ed.type(2, '乙')
  r.eq(ed.emitted, '甲\n乙', 'empty document: the first line break is LF')
  let guard = 0
  while (ed.undo() && guard++ < 20) {}
  r.eq(ed.emitted, '', 'empty document: undoing everything returns to empty')
}

// Randomized invariant (seeded, replayable). CodeMirror groups adjacent
// keystrokes into one undo event, so the check is per round: the line table
// agrees with the document after every operation; a CRLF document never grows
// a bare LF; undoing the whole round returns to the exact starting bytes and
// redoing it returns to the exact final bytes.
{
  let seed = 2043
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
  const alphabet = ['a', 'b', '中', '😀', '\n']
  let ops = 0
  for (let round = 0; round < 120; round++) {
    const eol = round % 3 === 0 ? '\r\n' : '\n'
    const n = 1 + Math.floor(rnd() * 6)
    const start = Array.from({ length: n }, () => 'ab中'.repeat(Math.floor(rnd() * 3))).join(eol) + (rnd() < 0.3 ? eol : '')
    const ed = openSource(cm, start)
    // Redo replays every edit undone since the last edit that changed the
    // text (undoing, or a transaction that changes nothing, clears nothing),
    // so redoing the whole round ends right after the round's last edit that
    // changed the text.
    let lastEdit = start
    const hasSample = start.includes(eol)
    for (let op = 0; op < 12; op++) {
      const pos = Math.floor(rnd() * (ed.st.doc.length + 1))
      const kind = rnd()
      const before = ed.text
      if (kind < 0.35) ed.type(pos, alphabet[Math.floor(rnd() * alphabet.length)])
      else if (kind < 0.6) ed.enter(pos)
      else if (kind < 0.85 && ed.st.doc.length > 0) ed.del(pos, Math.min(ed.st.doc.length, pos + 1))
      else ed.undo()
      if (kind < 0.85 && ed.text !== before) lastEdit = ed.text
      r.eq(new cm.eol.SourceText(ed.text).doc, ed.st.doc.toString(), `round ${round} op ${op}: the line table agrees with the document`)
      // A document that shows CRLF once never grows a bare LF (a one-line
      // document has no sample: its first break is LF, by rule).
      if (eol === '\r\n' && hasSample) r.check(!/(?<!\r)\n/.test(ed.text), `round ${round} op ${op}: no bare LF appears in a CRLF document`)
      ops += 1
    }
    let guard = 0
    while (ed.undo() && guard++ < 200) {}
    r.eq(ed.text, start, `round ${round}: undoing the whole round restores the exact bytes`)
    guard = 0
    while (ed.redo() && guard++ < 200) {}
    r.eq(ed.text, lastEdit, `round ${round}: redoing everything undone restores the last edited bytes`)
  }
  r.check(ops === 120 * 12, 'randomized run executed', String(ops))
}
const wall = Math.round(t0() - start)
r.finish({ wallMs: wall })
