// PLAN-049 · V-02 (Engine dist selection-map + generated sourceEol & App.vue keymap)
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { recorder, REPO, t0 } from './lib/recorder.mjs'
import { missing } from './lib/backend.mjs'

const r = recorder('049-v02-engine-range-map')
const VUE_DIR = path.join(REPO, 'gen', 'front', 'vue')
const ENGINE_DIST = path.resolve(REPO, '..', 'auto-down', 'autodown', 'packages', 'engine', 'dist', 'editor.js')
const SOURCE_EOL_TS = path.join(VUE_DIR, 'src', 'lib', 'sourceEol.ts')
const APP_VUE = path.join(VUE_DIR, 'src', 'App.vue')
const BRIDGE_TS = path.join(VUE_DIR, 'src', 'lib', 'editorBridge.ts')

if (!fs.existsSync(ENGINE_DIST)) missing('@autodown/engine dist missing', 'pnpm --filter @autodown/engine build')
if (!fs.existsSync(SOURCE_EOL_TS) || !fs.existsSync(APP_VUE) || !fs.existsSync(BRIDGE_TS)) {
  missing('generated Vue app missing', 'run regen-vue.mjs')
}

const engine = await import(pathToFileURL(ENGINE_DIST).href)
const sourceEol = await import(pathToFileURL(SOURCE_EOL_TS).href)

const body = t0()

// ---- 1. @autodown/engine dist selection-map exports ----
for (const fnName of [
  'clampUtf16Boundary',
  'utf8ByteToUtf16',
  'utf16ToUtf8Byte',
  'sourceRangeToUtf16',
  'utf16RangeToSource',
  'clampDirectionalRange',
  'findLiteralMatchesInSource',
  'computeSingleReplacePatch',
  'computeNonOverlappingReplaceAllPatches',
]) {
  r.eq(typeof engine[fnName], 'function', `engine dist exports ${fnName}`)
}

// UTF-8 byte <-> UTF-16 code unit mapping across ASCII, CJK, emoji (4-byte / surrogate pair), CRLF
const sample = 'Hi中文🚀!\r\n第二行foo'
const enc = new TextEncoder()
r.eq(engine.utf16ToUtf8Byte(sample, 0), 0, 'u16->utf8 at 0')
r.eq(engine.utf16ToUtf8Byte(sample, 2), 2, 'u16->utf8 before CJK')
r.eq(engine.utf16ToUtf8Byte(sample, 4), 8, 'u16->utf8 before emoji')
r.eq(engine.utf16ToUtf8Byte(sample, 5), 8, 'u16->utf8 mid-surrogate snaps safely to emoji start')
r.eq(engine.utf16ToUtf8Byte(sample, 6), 12, 'u16->utf8 after emoji')
r.eq(engine.utf16ToUtf8Byte(sample, sample.length), enc.encode(sample).byteLength, 'u16->utf8 at end')

r.eq(engine.utf8ByteToUtf16(sample, 3), 2, 'utf8->u16 mid-CJK snaps to char start')
r.eq(engine.utf8ByteToUtf16(sample, 10), 4, 'utf8->u16 mid-emoji snaps to char start')
r.eq(engine.utf8ByteToUtf16(sample, 12), 6, 'utf8->u16 after emoji')
r.eq(engine.utf8ByteToUtf16(sample, 9999), sample.length, 'utf8->u16 out of bounds clamps')

const br = engine.utf16RangeToSource(sample, { startUtf16: 2, endUtf16: 6 })
r.eq(br.startByte, 2, 'range startByte')
r.eq(br.endByte, 12, 'range endByte')
const ur = engine.sourceRangeToUtf16(sample, br)
r.eq(ur.startUtf16, 2, 'roundtrip startUtf16')
r.eq(ur.endUtf16, 6, 'roundtrip endUtf16')

// Backward directional selection clamping (anchor > head)
const back = engine.clampDirectionalRange('前🚀后', 999, 2)
r.eq(back.anchor, 4, 'backward anchor clamped')
r.eq(back.head, 1, 'backward head mid-surrogate snapped')
r.check(back.anchor > back.head, 'backward direction anchor > head preserved')

// Literal matches + case sensitivity + overlapping + scope
const doc = 'Alpha 原文🚀\nalpha 原文🚀\naaaa foo bar foo'
const mCi = engine.findLiteralMatchesInSource(doc, 'alpha', { caseSensitive: false, revision: 5 })
r.eq(mCi.matches.length, 2, 'case-insensitive alpha finds 2 matches')
const mCs = engine.findLiteralMatchesInSource(doc, 'alpha', { caseSensitive: true, revision: 5 })
r.eq(mCs.matches.length, 1, 'case-sensitive alpha finds 1 match')
const mOverlap = engine.findLiteralMatchesInSource(doc, 'aa', { caseSensitive: true })
r.eq(mOverlap.matches.length, 2, 'non-overlapping "aa" in "aaaa" yields 2')
const mCjk = engine.findLiteralMatchesInSource(doc, '原文🚀', { caseSensitive: true })
r.eq(mCjk.matches.length, 2, 'CJK + emoji matches count')
r.eq(enc.encode(doc.slice(0, mCjk.matches[1].startUtf16)).byteLength, mCjk.matches[1].startByte, 'exact UTF-8 startByte on line 2')

// Replace All with replacement containing query ("foo" -> "foobar") + reverse patch order
const plan = engine.computeNonOverlappingReplaceAllPatches(doc, 'foo', 'foobar', {
  expectedRevision: 5,
  currentRevision: 5,
  caseSensitive: true,
})
r.eq(plan.ok, true, 'replace-all plan ok')
r.eq(plan.count, 2, 'replace-all count 2')
r.eq(plan.resultText, 'Alpha 原文🚀\nalpha 原文🚀\naaaa foobar bar foobar', 'replacement containing query replaces once without loop')
r.check(plan.patches[0].fromUtf16 > plan.patches[1].fromUtf16, 'patches ordered in reverse offset order')

// Guards: empty query, stale revision, zero matches, single stale-content
r.eq(
  engine.computeNonOverlappingReplaceAllPatches(doc, '', 'X', { expectedRevision: 5, currentRevision: 5 }).reason,
  'empty-query',
  'empty query rejected',
)
r.eq(
  engine.computeNonOverlappingReplaceAllPatches(doc, 'foo', 'X', { expectedRevision: 4, currentRevision: 5 }).reason,
  'stale-revision',
  'stale revision rejected',
)
r.eq(
  engine.computeNonOverlappingReplaceAllPatches(doc, 'nope', 'X', { expectedRevision: 5, currentRevision: 5 }).reason,
  'no-matches',
  'zero matches rejected',
)
r.eq(
  engine.computeSingleReplacePatch(doc, mCjk.matches[0], '替换', { expectedRevision: 4, currentRevision: 5 }).reason,
  'stale-revision',
  'single replace stale revision rejected',
)

// ---- 2. Generated sourceEol.ts CRLF <-> CM6 offset mapping ----
{
  const src = new sourceEol.SourceText('第一行🚀\r\n第二行\r\n第三行')
  // Line 0: '第一行🚀' = 5 u16 + '\r\n' (2 raw, 1 doc) -> line 1 starts at raw 7, doc 6
  r.eq(src.rawToDocOffset(0), 0, 'sourceEol rawToDoc at 0')
  r.eq(src.rawToDocOffset(7), 6, 'sourceEol rawToDoc skips CRLF extra char')
  r.eq(src.docToRawOffset(6), 7, 'sourceEol docToRaw restores CRLF offset')
  // Line 2 starts at raw 7+3+2=12, doc 6+3+1=10
  r.eq(src.rawToDocOffset(12), 10, 'sourceEol rawToDoc line 2')
  r.eq(src.docToRawOffset(10), 12, 'sourceEol docToRaw line 2')
}

// ---- 3. Generated App.vue shortcut isolation & editorBridge surface ----
{
  const appSrc = fs.readFileSync(APP_VUE, 'utf8')
  const bridgeSrc = fs.readFileSync(BRIDGE_TS, 'utf8')
  r.check(appSrc.includes("'Ctrl+f':"), 'App.vue binds Ctrl+f for in-doc find')
  r.check(appSrc.includes("'Ctrl+h':"), 'App.vue binds Ctrl+h for in-doc replace')
  r.check(appSrc.includes("'Ctrl+Shift+f':"), 'App.vue keeps Ctrl+Shift+f independent for workspace search')
  r.check(bridgeSrc.includes('codeEditorRevealRange'), 'editorBridge exports codeEditorRevealRange')
  r.check(bridgeSrc.includes('codeEditorReplaceBatch'), 'editorBridge exports codeEditorReplaceBatch')
  r.check(bridgeSrc.includes('codeEditorViewRestore'), 'editorBridge exports codeEditorViewRestore')
}

r.finish({ wallMs: Math.round(t0() - body) })
