// tests/default-editor/043/lib/cm.mjs — the Vue source control's real text
// path under Node: CodeMirror state/commands plus the GENERATED shell library
// (gen/front/vue/src/lib/sourceEol.ts, the file CodeEditor.vue imports). No DOM
// is involved: transactions are what the shell's updateListener receives.
import fs from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { GEN } from './host.mjs'

export async function loadCm() {
  // Resolve both packages from inside the generated project (its lockfile and
  // node_modules) so @codemirror/state is ONE instance for state, commands and
  // the shell library — the same resolution Vite performs for the app.
  const loader = path.join(GEN, '.plan043-cm.mjs')
  await fs.writeFile(loader, [
    "export * as state from '@codemirror/state'",
    "export * as commands from '@codemirror/commands'",
    "export * as eol from './src/lib/sourceEol.ts'",
    '',
  ].join('\n'))
  try {
    return await import(pathToFileURL(loader).href)
  } finally {
    await fs.rm(loader, { force: true })
  }
}

/** A source control instance built the way CodeEditor.vue builds its EditorState. */
export function openSource(cm, text) {
  const source = new cm.eol.SourceText(text)
  // history() only: the shell's keymaps map keys to these same commands, which the
  // case drives directly (a keymap is not an Extension by itself).
  const extensions = [cm.commands.history()]
  let st = cm.state.EditorState.create({ doc: source.doc, extensions })
  let emitted = null
  const emit = (s) => { emitted = s }
  let applyingExternal = false   // the shell's flag of the same name
  const apply = (spec) => {
    const tr = st.update(spec)
    st = tr.state
    if (tr.docChanged && !applyingExternal) emit(source.apply(tr.changes, tr.startState.doc))
    return tr
  }
  // A command reports false when it has nothing to do (an empty history).
  const cmd = (command) => {
    let ran = false
    command({ state: st, dispatch: (tr) => { ran = true; apply(tr) } })
    return ran
  }
  const undo = () => cmd(cm.commands.undo)
  const redo = () => cmd(cm.commands.redo)
  // Enter: the shell's own key binding (sourceEol.newlineCommand).
  const enter = (pos) => {
    st = st.update({ selection: { anchor: pos }, scrollIntoView: false }).state
    return cmd(cm.eol.newlineCommand)
  }
  // The caret is placed first (its own transaction, as a click or an arrow
  // key would), then the text is typed — so undo restores the caret.
  const type = (pos, s) => {
    if (st.selection.main.head !== pos) st = st.update({ selection: { anchor: pos }, scrollIntoView: false }).state
    return apply({ changes: { from: pos, insert: s }, selection: { anchor: pos + s.length }, scrollIntoView: false })
  }
  const del = (from, to) => apply({ changes: { from, to }, selection: { anchor: from }, scrollIntoView: false })
  /** What the shell does when the host pushes `value` (applyExternal). */
  const external = (value) => {
    const doc = source.external(value)
    if (doc !== null) {
      applyingExternal = true
      try {
        apply({ changes: { from: 0, to: st.doc.length, insert: doc }, annotations: cm.state.Transaction.addToHistory.of(false) })
      } finally {
        applyingExternal = false
      }
    }
    return doc
  }
  return {
    get st() { return st }, get text() { return source.text },
    get emitted() { return emitted }, get caret() { return st.selection.main.head },
    get historyDepth() { return cm.commands.undoDepth(st) },
    apply, undo, redo, enter, type, del, external,
  }
}

/**
 * Position in the LF document of a byte offset of the exact text (042
 * expectations are UTF-8 byte offsets of the whole file).
 */
export function docPos(cm, text, byteOffset) {
  const bytes = Buffer.from(text, 'utf8')
  const index = bytes.subarray(0, byteOffset).toString('utf8').length
  let seen = 0
  let doc = 0
  for (const line of cm.eol.splitRaw(text)) {
    const end = seen + line.text.length
    if (index <= end) return doc + (index - seen)
    seen = end + line.eol.length
    doc += line.text.length + 1
  }
  return doc
}
