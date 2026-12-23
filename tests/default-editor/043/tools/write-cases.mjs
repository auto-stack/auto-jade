// tests/default-editor/043/tools/write-cases.mjs — regenerate cases.json.
//
//   node tests/default-editor/043/tools/write-cases.mjs
//
// The selector (scripts/editor-check.mjs) reads cases.json only; this script
// derives the desktop batch cases from the same batch tables the cases use,
// so the manifest can never list a batch the cases do not have.
import fs from 'node:fs'
import path from 'node:path'
import { HERE } from '../lib/recorder.mjs'
import { v01AvBatches, v01VueBatches } from '../lib/expect.mjs'

const D = 'tests/default-editor/043'
const entry = (id, track, desktop, args, expected, description) => ({
  id,
  plan: '043',
  repo: 'auto-jade',
  case: description,
  track,
  desktop,
  cwd: '.',
  command: 'node',
  args,
  expected_assertions: expected,
  result_file: `${D}/.results/${id}.json`,
})
const headless = [
  entry('043-v01-shell', 'vue control (generated shell over CodeMirror, headless)', false, [`${D}/v01-shell.test.mjs`], 1100, 'V-01 / AC-01 — the real Vue CodeEditor control: every 042 sample, X before the first heading, empty document typed directly, undo by bytes; BOM/CRLF kept; caret and history kept when the host re-sends the same value'),
  entry('043-v02-shell', 'vue control', false, [`${D}/v02-shell.test.mjs`], 2000, 'V-02 / AC-02 — the Vue control: new lines inherit the adjacent line ending (LF with no sample), pasted block takes the adjacent ending, read-only refuses input, no replacement character'),
  entry('043-v01-store', 'vue host (generated EditorStore + API client, in-memory workspace)', false, [`${D}/v01-store.test.mjs`], 850, 'V-01 / AC-01 — the host: whole-source buffer, dirty by bytes, single edits, undo clean again, revision per edit'),
  entry('043-v02-store', 'vue host', false, [`${D}/v02-store.test.mjs`], 60, 'V-02 / AC-02 — the host: CRLF new line, undecodable file read-only with a reason, Save closed (PLAN-044), zero write requests'),
  entry('043-v03-store', 'vue host', false, [`${D}/v03-store.test.mjs`], 50, 'V-03 / AC-03 — the host: preview ticket (document + revision), late and foreign receipts dropped, injected failure returns to source with a retry hint, Ctrl+E round trip, zero write requests'),
  entry('043-v01-native', 'native core (auto-ui-runtime unit tests, prebuilt binary)', false, [`${D}/v01-native.test.mjs`], 15, 'V-01..03 / AC-01..03 — the native editor core: typed byte only, Enter inherits the adjacent ending, copy/paste carry real endings, same-value re-push keeps caret and history, read-only leaves bytes alone; Ctrl+letter shortcut lookup'),
  entry('043-v02-backend', 'generated Rust backend (prebuilt binary)', false, [`${D}/v02-backend.test.mjs`], 90, 'V-02 / AC-02 — read_source/source_state over HTTP: whole source byte-exact for every sample, undecodable/empty/missing states'),
]
const desktop = [
  ...v01AvBatches().map((_, i) => entry(`043-v01-av-${i + 1}`, 'av desktop (XTest real keys, Xvfb)', true, [`${D}/v01-av.test.mjs`, String(i)], [5, 5, 5, 5, 5, 3, 3, 3, 3, 3, 3, 1][i] * 13, 'V-01 / AC-01 — the native AutoJade window: samples opened from the tree, X typed before the first heading by real keys, host checkpoints compared byte-exact, undo discards the draft')),
  entry('043-v02-av', 'av desktop (XTest real keys, Xvfb)', true, [`${D}/v02-av.test.mjs`], 22, 'V-02 / AC-02 — the native window: Enter in a CRLF file keeps CRLF, empty document uses LF, a non-UTF-8 file is read-only (keys and Ctrl+S leave no trace)'),
  entry('043-v03-av', 'av desktop (XTest real keys, Xvfb)', true, [`${D}/v03-av.test.mjs`], 22, 'V-03 / AC-03 — the native window: edit, Ctrl+E preview, typing and Save from the preview refused, switch to B and back, history intact after the round trip'),
  ...v01VueBatches().map((b, i) => entry(`043-v01-vue-${i + 1}`, 'vue desktop (generated Vue app in headless Chromium, Playwright keyboard)', true, [`${D}/v01-vue.test.mjs`, String(i)], b.length * 7 + 4, 'V-01 / AC-01 — the generated Vue app in a real browser: samples opened from the tree, X typed before the first heading, host checkpoints byte-exact, undo discards the draft')),
  entry('043-v02-vue', 'vue desktop (headless Chromium)', true, [`${D}/v02-vue.test.mjs`], 16, 'V-02 / AC-02 — the Vue app: Enter in a CRLF file keeps CRLF, empty document uses LF, a non-UTF-8 file shows its reason and is not editable, zero draft records'),
  entry('043-v03-vue', 'vue desktop (headless Chromium)', true, [`${D}/v03-vue.test.mjs`], 11, 'V-03 / AC-03 — the Vue app: edit, Ctrl+E preview (rendered snapshot, control hidden), typing and Save refused, Ctrl+E back, undo, B holds only B'),
]
const manifest = { plan: '043', cases: [...headless, ...desktop] }
fs.writeFileSync(path.join(HERE, 'cases.json'), JSON.stringify(manifest, null, 2) + '\n')
console.log(`[043] cases.json: ${headless.length} headless, ${desktop.length} desktop`)
