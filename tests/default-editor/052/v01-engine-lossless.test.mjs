// PLAN-052 · V-01/AC-01 (TS @autodown/engine dist lossless local patch verification)
// Verifies 13/13 non-empty sample-workspace headings, empty page, both READMEs,
// 写作示例.ad [[欢迎]] preservation, byte-for-byte parity against independent expected bytes,
// exact undo via invertPatches, and every protected/guard refusal reason.
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { eqBuf, recorder, REPO, t0 } from './lib/recorder.mjs'
import { missing } from './lib/backend.mjs'

const r = recorder('052-v01-engine-lossless')
const ENGINE_ROOT = path.resolve(REPO, '..', 'auto-down', 'autodown', 'packages', 'engine')
const EDITOR_DIST = path.join(ENGINE_ROOT, 'dist', 'editor.js')
const PARSER_DIST = path.join(ENGINE_ROOT, 'dist', 'parser.js')
if (!fs.existsSync(EDITOR_DIST) || !fs.existsSync(PARSER_DIST)) {
  missing('@autodown/engine dist missing', 'pnpm --filter @autodown/engine build')
}

const editor = await import(pathToFileURL(EDITOR_DIST).href)
const parser = await import(pathToFileURL(PARSER_DIST).href)

const WIKI_DIR = path.join(REPO, 'docs/releases/v0.1.0-rc/sample-workspace/wiki')
const FX_042 = path.join(REPO, 'tests/default-editor/042')
const exp = JSON.parse(fs.readFileSync(path.join(FX_042, 'expectations.json'), 'utf8'))

const insertByte = (buf, at, text) =>
  Buffer.concat([buf.subarray(0, at), Buffer.from(text, 'utf8'), buf.subarray(at)])

const body = t0()

// 1. Exports present in dist
r.eq(typeof editor.buildLosslessRichModel, 'function', 'dist exports buildLosslessRichModel')
r.eq(typeof editor.applyLosslessRichEdit, 'function', 'dist exports applyLosslessRichEdit')
r.eq(typeof editor.applyLosslessRichRangeEdit, 'function', 'dist exports applyLosslessRichRangeEdit')
r.eq(typeof editor.applyVersionedSrcPatch, 'function', 'dist exports applyVersionedSrcPatch')

// 2. 13/13 non-empty sample pages + empty page
let nonEmptyHeadings = 0
for (const [rel, meta] of Object.entries(exp.pages)) {
  const raw = fs.readFileSync(path.join(WIKI_DIR, rel))
  const src = raw.toString('utf8')
  const model = editor.buildLosslessRichModel(src, 'ad')
  r.eq(model.locatable, true, `page ${rel}: locatable`)

  if (meta.insertXAt === undefined || meta.insertXAt === null) {
    r.eq(raw.length, 0, `empty page ${rel}: 0 bytes`)
    const res = editor.applyLosslessRichEdit(src, 'ad', model.version, model.spans[0].id, 0, 0, 'X')
    r.eq(res.ok, true, `empty page ${rel}: insert X ok`)
    r.eq(res.text, 'X', `empty page ${rel}: text is X`)
    const undone = editor.applyVersionedSrcPatch(res.text, res.version, res.inverse)
    r.eq(undone.ok && undone.text === '', true, `empty page ${rel}: undo restores empty`)
    continue
  }

  nonEmptyHeadings++
  const hSpan = model.spans.find((s) => s.blockKind === 'heading')
  r.check(Boolean(hSpan), `page ${rel}: editable heading span exists`)
  r.eq(hSpan?.byteStart, meta.insertXAt, `page ${rel}: heading byteStart matches insertXAt`)

  const res = editor.applyLosslessRichEdit(src, 'ad', model.version, hSpan.id, 0, 0, 'X')
  r.eq(res.ok, true, `page ${rel}: heading insert X ok (${res.reason})`)
  const expected = insertByte(raw, meta.insertXAt, 'X')
  r.check(eqBuf(Buffer.from(res.text, 'utf8'), expected), `page ${rel}: byte-exact parity`)

  const undone = editor.applyVersionedSrcPatch(res.text, res.version, res.inverse)
  r.eq(undone.ok, true, `page ${rel}: undo ok`)
  r.check(eqBuf(Buffer.from(undone.text, 'utf8'), raw), `page ${rel}: undo byte-exact`)
}
r.eq(nonEmptyHeadings, 13, 'all 13 non-empty headings verified')

// 3. 写作示例.ad: paragraph edit keeps [[欢迎]] & every other byte; editing [[欢迎]] refused
{
  const raw = fs.readFileSync(path.join(WIKI_DIR, '写作示例.ad'))
  const src = raw.toString('utf8')
  const model = editor.buildLosslessRichModel(src, 'ad')
  const retSpan = model.spans.find((s) => s.text.includes('返回'))
  r.check(Boolean(retSpan), '写作示例.ad: editable span before [[欢迎]]')
  const r1 = editor.applyLosslessRichEdit(src, 'ad', model.version, retSpan.id, 0, 0, '请')
  r.eq(r1.ok, true, '写作示例.ad: paragraph insert ok')
  r.check(eqBuf(Buffer.from(r1.text, 'utf8'), insertByte(raw, retSpan.byteStart, '请')), '写作示例.ad: byte-exact diff')
  r.check(r1.text.includes('请返回 [[欢迎]]。'), '写作示例.ad: [[欢迎]] preserved verbatim')

  const wiki = model.protectedSpans.find((p) => p.kind === 'wiki_link' && p.raw === '[[欢迎]]')
  r.check(Boolean(wiki), '写作示例.ad: [[欢迎]] registered as protected wiki_link')
  const denied = editor.applyLosslessRichRangeEdit(src, 'ad', model.version, wiki.byteStart + 2, wiki.byteStart + 2, '改')
  r.eq(denied.ok, false, '写作示例.ad: editing inside [[欢迎]] refused')
  r.eq(denied.reason, 'protected_syntax:wiki_link', '写作示例.ad: refusal reason is protected_syntax:wiki_link')
  r.eq(denied.text, src, '写作示例.ad: source unchanged on refusal')
  r.eq(denied.fallbackLine, 16, '写作示例.ad: fallback line 16')
  r.eq(denied.pendingText, '改', '写作示例.ad: pendingText preserved')
}

// 4. Both READMEs (md)
for (const name of ['README.md', 'README.cn.md']) {
  const raw = fs.readFileSync(path.join(FX_042, 'fixtures/readme-db45539', name))
  const src = raw.toString('utf8')
  const model = editor.buildLosslessRichModel(src, 'md')
  const h = model.spans.find((s) => s.blockKind === 'heading')
  r.check(Boolean(h), `${name}: editable heading span`)
  const res = editor.applyLosslessRichEdit(src, 'md', model.version, h.id, 0, 0, 'X')
  r.eq(res.ok, true, `${name}: heading insert X ok`)
  r.check(eqBuf(Buffer.from(res.text, 'utf8'), insertByte(raw, h.byteStart, 'X')), `${name}: byte-exact parity`)
  const undone = editor.applyVersionedSrcPatch(res.text, res.version, res.inverse)
  r.check(undone.ok && eqBuf(Buffer.from(undone.text, 'utf8'), raw), `${name}: undo exact`)
}

// 5. Protected syntax & guard refusals (BOM, YAML, wiki_link, code, md_image, escape, unknown, cross_block, cut_codepoint, stale, syntax_boundary)
{
  const src =
    '\uFEFF---\r\ntitle: 测试\r\n---\r\n\r\n# 标题\r\n\r\n段落前 [[双链]] 与 `代码` 与 ![图](./a.png "说明") 与 \\*转义\\* 尾。\r\n\r\n```rust\nlet x = 1;\n```\r\n\r\n$CustomExt(a=1)\r\n'
  const model = editor.buildLosslessRichModel(src, 'ad')
  const ver = model.version

  r.eq(editor.applyLosslessRichRangeEdit(src, 'ad', ver, 0, 3, 'A').reason, 'bom_range', 'guard: bom_range')
  const yamlAt = parser.byteLengthOf('\uFEFF---\r\n')
  r.eq(editor.applyLosslessRichRangeEdit(src, 'ad', ver, yamlAt, yamlAt + 5, 'x').reason, 'protected_syntax:unknown', 'guard: YAML unknown')

  for (const kind of ['wiki_link', 'code', 'md_image', 'escape', 'unknown']) {
    const p = model.protectedSpans.find((s) => s.kind === kind && s.byteStart >= 3)
    r.check(Boolean(p), `guard: protected span ${kind} present`)
    const res = editor.applyLosslessRichRangeEdit(src, 'ad', ver, p.byteStart, p.byteEnd, 'NEW')
    r.eq(res.ok, false, `guard: ${kind} rejected`)
    r.eq(res.reason, `protected_syntax:${kind}`, `guard: ${kind} reason`)
    r.eq(res.text, src, `guard: ${kind} source unchanged`)
  }

  const h = model.spans.find((s) => s.blockKind === 'heading')
  const p = model.spans.find((s) => s.blockKind === 'paragraph')
  r.eq(editor.applyLosslessRichRangeEdit(src, 'ad', ver, h.byteStart, p.byteStart + 3, 'Z').reason, 'cross_block', 'guard: cross_block')
  r.eq(editor.applyLosslessRichRangeEdit(src, 'ad', ver, h.byteStart + 1, h.byteStart + 1, 'X').reason, 'cut_codepoint', 'guard: cut_codepoint')
  r.eq(editor.applyLosslessRichEdit(src, 'ad', 'b0:0:0', h.id, 0, 0, 'X').reason, 'stale_version', 'guard: stale_version')
  r.eq(editor.applyLosslessRichEdit(src, 'ad', ver, p.id, 0, 0, '[[link]]').reason, 'syntax_boundary:wikilink', 'guard: wikilink boundary')
  r.eq(editor.applyLosslessRichEdit(src, 'ad', ver, p.id, 0, 0, '`code`').reason, 'syntax_boundary:code', 'guard: code boundary')
  r.eq(editor.applyLosslessRichEdit(src, 'ad', ver, p.id, 0, 0, 'a\nb').reason, 'syntax_boundary:newline', 'guard: newline boundary')
}

r.finish({ wallMs: Math.round(t0() - body), nonEmptyHeadings })
