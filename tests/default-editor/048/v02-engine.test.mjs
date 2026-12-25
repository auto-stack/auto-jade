// PLAN-048 · V-01/V-02/V-03 (Engine dist + Vue generated sourceEol & App.vue keymap)
// Pure headless verification of:
// - @autodown/engine dist `computeSourceEnter`, `applySourceEnter`, `isInsideFencedCodeBlock`
// - generated `gen/front/vue/src/lib/sourceEol.ts` (`SourceText` IME defer-emit / cancel /
//   single commit / exact CRLF slice + `markdownNewlineCommand` with CodeMirror 6 history)
// - generated `gen/front/vue/src/App.vue` (`__autoActionsKeymap` Shift preservation &
//   no global hijacking of Ctrl+z/y/x/c/v/a)
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'
import { recorder, REPO, t0 } from './lib/recorder.mjs'
import { missing } from './lib/backend.mjs'

const r = recorder('048-v02-engine')
const VUE_DIR = path.join(REPO, 'gen', 'front', 'vue')
const ENGINE_DIST = path.resolve(REPO, '..', 'auto-down', 'autodown', 'packages', 'engine', 'dist', 'editor.js')
const SOURCE_EOL_TS = path.join(VUE_DIR, 'src', 'lib', 'sourceEol.ts')
const APP_VUE = path.join(VUE_DIR, 'src', 'App.vue')

if (!fs.existsSync(ENGINE_DIST)) missing('@autodown/engine dist missing', 'pnpm --filter @autodown/engine build')
if (!fs.existsSync(SOURCE_EOL_TS) || !fs.existsSync(APP_VUE)) missing('generated Vue app missing', 'run regen-vue.mjs')

// Load @autodown/engine dist directly.
const engine = await import(pathToFileURL(ENGINE_DIST).href)
// Load CodeMirror state & commands from gen/front/vue/node_modules.
const vueReq = createRequire(path.join(VUE_DIR, 'package.json'))
const { EditorState } = vueReq('@codemirror/state')
const { history, undo, redo } = vueReq('@codemirror/commands')

// Transpile sourceEol.ts on the fly via Node's built-in stripTypeScriptTypes (Node 22.6+/24)
// or import directly (Node 24 executes .ts natively).
const sourceEol = await import(pathToFileURL(SOURCE_EOL_TS).href)

const body = t0()

// ---- 1. @autodown/engine dist source-list-continue ----
r.eq(typeof engine.computeSourceEnter, 'function', 'engine exports computeSourceEnter')
r.eq(typeof engine.applySourceEnter, 'function', 'engine exports applySourceEnter')
r.eq(typeof engine.isInsideFencedCodeBlock, 'function', 'engine exports isInsideFencedCodeBlock')

r.eq(engine.applySourceEnter('- 条目一', 5).text, '- 条目一\n- ', 'engine: unordered - ')
r.eq(engine.applySourceEnter('  * 缩进', 6).text, '  * 缩进\n  * ', 'engine: indented * ')
r.eq(engine.applySourceEnter('+ 加号', 4).text, '+ 加号\n+ ', 'engine: unordered + ')
r.eq(engine.applySourceEnter('1. 第一', 5).text, '1. 第一\n2. ', 'engine: ordered 1. -> 2.')
r.eq(engine.applySourceEnter('  9) 第九', 7).text, '  9) 第九\n  10) ', 'engine: ordered 9) -> 10)')
r.eq(engine.applySourceEnter('- [ ] 待办', 8).text, '- [ ] 待办\n- [ ] ', 'engine: task unchecked')
r.eq(engine.applySourceEnter('- [x] 完成', 8).text, '- [x] 完成\n- [ ] ', 'engine: task checked -> unchecked')
r.eq(engine.applySourceEnter('> 引用', 4).text, '> 引用\n> ', 'engine: quote')
r.eq(engine.applySourceEnter('> > 嵌套', 6).text, '> > 嵌套\n> > ', 'engine: nested quote')
for (const m of ['- ', '2. ', '- [ ] ', '- [x] ', '> ']) {
  r.eq(engine.applySourceEnter(m, m.length).text, '', `engine: empty ${JSON.stringify(m)} exits`)
}
r.eq(engine.applySourceEnter('```md\n- 代码内', 11).text, '```md\n- 代码内\n', 'engine: backtick fence no continue')
r.eq(engine.applySourceEnter('~~~\n> 代码内', 9).text, '~~~\n> 代码内\n', 'engine: tilde fence no continue')
r.eq(engine.applySourceEnter('- CRLF项', 7, '\r\n').text, '- CRLF项\r\n- ', 'engine: CRLF preserved')

// ---- 2. Vue sourceEol.ts SourceText IME defer-emit + CRLF slice + CM6 markdownNewlineCommand ----
{
  const src = new sourceEol.SourceText('第一行\r\n第二行\r\n')
  let state = EditorState.create({ doc: src.doc, extensions: [history()] })
  const emits = []
  const dispatch = (tr, inIme = false) => {
    const startDoc = state.doc
    state = tr.state
    if (tr.docChanged) {
      const emitted = src.apply(tr.changes, startDoc, inIme)
      if (emitted !== null) emits.push(emitted)
    }
  }

  // Preedit "zh" -> "zhong" -> cancel back to original: ZERO emits!
  dispatch(state.update({ changes: { from: 0, to: 0, insert: 'zh' } }), true)
  dispatch(state.update({ changes: { from: 0, to: 2, insert: 'zhong' } }), true)
  r.eq(emits.length, 0, 'sourceEol IME: preedit emits nothing')
  dispatch(state.update({ changes: { from: 0, to: 5, insert: '' } }), true)
  const flushedCancel = src.flush()
  r.eq(flushedCancel, null, 'sourceEol IME: cancel flush emits nothing')
  r.eq(emits.length, 0, 'sourceEol IME: total emits after cancel is 0')
  r.eq(src.text, '第一行\r\n第二行\r\n', 'sourceEol IME: text unchanged after cancel')

  // Preedit -> commit "中文": ONE flush emit!
  dispatch(state.update({ changes: { from: 0, to: 0, insert: 'zw' } }), true)
  dispatch(state.update({ changes: { from: 0, to: 2, insert: '中文' } }), true)
  r.eq(emits.length, 0, 'sourceEol IME: still deferred during preedit')
  const flushedCommit = src.flush()
  r.eq(flushedCommit, '中文第一行\r\n第二行\r\n', 'sourceEol IME: commit flushes exact CRLF text once')
  r.eq(src.flush(), null, 'sourceEol IME: second flush is idempotent no-op')

  // Exact CRLF slice across paragraphs
  r.eq(src.slice(0, state.doc.length, state.doc), '中文第一行\r\n第二行\r\n', 'sourceEol: slice preserves CRLF')
}

// CM6 markdownNewlineCommand + single-step undo/redo
{
  const runCmEnter = (docStr, anchor) => {
    let state = EditorState.create({
      doc: docStr,
      selection: { anchor },
      extensions: [history()],
    })
    const target = {
      get state() { return state },
      dispatch(tr) { state = tr.state },
    }
    sourceEol.markdownNewlineCommand(target)
    const afterEnter = state.doc.toString()
    undo(target)
    const afterUndo = state.doc.toString()
    redo(target)
    const afterRedo = state.doc.toString()
    return { afterEnter, afterUndo, afterRedo }
  }
  const c1 = runCmEnter('- [x] 任务一', 9)
  r.eq(c1.afterEnter, '- [x] 任务一\n- [ ] ', 'CM6 Enter: task list continues unchecked')
  r.eq(c1.afterUndo, '- [x] 任务一', 'CM6 Undo: one undo restores before Enter')
  r.eq(c1.afterRedo, '- [x] 任务一\n- [ ] ', 'CM6 Redo: one redo reapplies Enter')

  const c2 = runCmEnter('1. 第一项', 6)
  r.eq(c2.afterEnter, '1. 第一项\n2. ', 'CM6 Enter: ordered list increments')
  r.eq(c2.afterUndo, '1. 第一项', 'CM6 Undo: ordered list one-step undo')

  const c3 = runCmEnter('- ', 2)
  r.eq(c3.afterEnter, '', 'CM6 Enter: empty item exits')
  r.eq(c3.afterUndo, '- ', 'CM6 Undo: empty exit one-step undo')

  const c4 = runCmEnter('```\n- 代码', 8)
  r.eq(c4.afterEnter, '```\n- 代码\n', 'CM6 Enter: fenced code block does not continue')
}

// ---- 3. Generated App.vue keymap & Shift preservation ----
{
  const appSrc = fs.readFileSync(APP_VUE, 'utf8')
  const kmMatch = /const __autoActionsKeymap[^\n]*=\s*\{([\s\S]*?)\n\}/.exec(appSrc)
  r.check(Boolean(kmMatch), 'App.vue contains __autoActionsKeymap')
  const km = kmMatch ? kmMatch[1] : ''
  r.check(km.includes("'Ctrl+o':"), 'App.vue keymap keeps Ctrl+o (ActOpen)')
  r.check(km.includes("'Ctrl+Shift+o':"), 'App.vue keymap preserves Ctrl+Shift+o (ActFindOrphans)')
  r.check(km.includes("'Ctrl+Shift+f':"), 'App.vue keymap preserves Ctrl+Shift+f (ActFindText)')
  r.check(km.includes("'Ctrl+Shift+d':"), 'App.vue keymap preserves Ctrl+Shift+d (ActFindWanted)')
  r.check(km.includes("'Ctrl+Shift+m':"), 'App.vue keymap preserves Ctrl+Shift+m (ActMove)')
  r.check(km.includes("'Ctrl+Shift+r':"), 'App.vue keymap preserves Ctrl+Shift+r (ActRenDir)')
  r.check(km.includes("'Ctrl+Shift+t':"), 'App.vue keymap preserves Ctrl+Shift+t (ActTrash)')
  r.check(km.includes("'Shift+Delete':"), 'App.vue keymap preserves Shift+Delete (ActDelDir)')
  r.check(appSrc.includes("e.shiftKey ? 'Shift+' : ''"), 'App.vue __autoActionsKeydown builds Shift+ prefix')
  r.check(appSrc.includes('if (e.defaultPrevented) return'), 'App.vue __autoActionsKeydown skips defaultPrevented events')
  // 6 edit commands MUST NOT hijack global Ctrl+z/y/x/c/v/a
  for (const k of ["'Ctrl+z':", "'Ctrl+y':", "'Ctrl+x':", "'Ctrl+c':", "'Ctrl+v':", "'Ctrl+a':"]) {
    r.eq(km.includes(k), false, `App.vue keymap does not globally hijack ${k}`)
  }
}

r.finish({ wallMs: Math.round(t0() - body) })
