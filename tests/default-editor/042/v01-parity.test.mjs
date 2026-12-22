// PLAN-042 · V-01 (b) / AC-01 — both ends locate the same bytes on the whole
// fixture set (directed inputs, the 14 sample pages, the two READMEs pinned
// at db45539, and the 13-page front-matter-stripped baseline).
//
// TS leg  = @autodown/engine ./parser exit source under vitest (Vue path)
// Rust leg = autodown-core through the prepared bridge (native path)
//
//   node tests/default-editor/042/v01-parity.test.mjs
import fs from 'node:fs'
import path from 'node:path'
import { Request, runBoth, recorder, utf8 } from './lib/engine.mjs'
import { LINK_KINDS, eqBuf, expectedAfter, fixtures } from './lib/fixtures.mjs'

const r = recorder('042-v01-parity')
const all = fixtures()
const req = new Request()
all.forEach((f) => {
  req.map(`map:${f.id}`, utf8(f.bytes))
  req.roundtrip(`edit:${f.id}`, utf8(f.bytes), [f.edit])
})
const t0 = performance.now()
const { ts, rs, scratch } = runBoth(req)
const wall = performance.now() - t0
const groups = {}
const bump = (kind, ok) => {
  groups[kind] ??= { assertions: 0, failed: 0 }
  groups[kind].assertions += 1
  if (!ok) groups[kind].failed += 1
}
const ck = (f, cond, label, detail) => {
  bump(f.kind, !!cond)
  r.check(cond, `${f.id}: ${label}`, detail)
}

// --- the two ends answer byte for byte alike
let same = 0
for (let i = 0; i < req.ids.length; i++) {
  const a = fs.readFileSync(path.join(scratch, 'ts', `${i}.txt`))
  const b = fs.readFileSync(path.join(scratch, 'rs', `${i}.txt`))
  if (eqBuf(a, b)) same += 1
  else r.check(false, `end parity for answer ${i} (${req.ids[i].id})`, `ts ${a.length} bytes vs rust ${b.length} bytes`)
}
r.eq(same, req.ids.length, 'TS and Rust answers are byte-identical')
r.eq(ts.answers.length, all.length * 2, 'TS answered every request')
r.eq(rs.answers.length, all.length * 2, 'Rust answered every request')

// --- whole-file and body measures, each against its own expectations
const normCode = (f, [s, e]) => (e > s && f.bytes[e - 1] === 0x0a ? [s, e - 1] : [s, e])
for (const [i, f] of all.entries()) {
  const m = ts.answers[2 * i]
  const rt = ts.answers[2 * i + 1]
  ck(f, m.op === 'MAP' && rt.op === 'ROUNDTRIP', 'answers in request order')
  ck(f, m.bytes === f.bytes.length, 'byte length equals the file size', `${m.bytes} vs ${f.bytes.length}`)
  ck(f, m.bom === f.bom, 'BOM counted', `${m.bom} vs ${f.bom}`)
  ck(f, m.locatable === 1, 'locatable')
  ck(f, utf8(m.version).startsWith(`b${f.bytes.length}:`), 'version is bound to the byte length', utf8(m.version))
  // no segment may cross the BOM region except a leading `unknown` (front matter)
  for (const s of m.segments) {
    if (f.bom && s.start < f.bom) ck(f, s.kind === 'unknown' && s.start === 0, `only front matter may cover the BOM (${s.kind})`)
  }
  // segments: ordered, disjoint, inside the file
  let end = 0
  for (const s of m.segments) {
    ck(f, s.start >= end && s.end >= s.start && s.end <= f.bytes.length, `segment ${s.kind} ${s.start}..${s.end} ordered and inside the file`)
    end = s.end
  }
  // links: exactly the independently expected ones (both directions)
  const got = m.segments
    .filter((s) => LINK_KINDS.includes(s.kind))
    .map((s) => [s.kind, s.start, s.end, s.targetStart, s.targetEnd, utf8(s.target)])
  ck(f, JSON.stringify(got) === JSON.stringify(f.links), `links match the independent expectations (${got.length} vs ${f.links.length})`, got.length !== f.links.length ? `${JSON.stringify(got.slice(0, 4))} vs ${JSON.stringify(f.links.slice(0, 4))}` : '')
  for (const [kind, s, e, ts0, te0, target] of f.links) {
    const seg = m.segments.find((x) => x.kind === kind && x.start === s && x.end === e)
    ck(f, !!seg, `link ${kind} ${s}..${e} is reported by both ends`)
    ck(f, utf8(f.bytes.subarray(s, e)) !== '' && f.bytes[s] === (kind === 'md_image' ? 0x21 : 0x5b), `link ${s}..${e} slice starts at its bracket`)
    ck(f, utf8(f.bytes.subarray(ts0, te0)) === target, `target ${ts0}..${te0} slice is the target text`)
    if (kind === 'wiki_link') ck(f, utf8(f.bytes.subarray(s, e)) === `[[${target}]]`, `wiki link ${s}..${e} re-assembles from its target`)
  }
  // code: every independently found code region is reported as code
  const engineCode = m.segments.filter((s) => s.kind === 'code').map((s) => [s.start, s.end])
  for (const c of f.code) ck(f, JSON.stringify(engineCode).includes(JSON.stringify(normCode(f, c))), `code ${c[0]}..${c[1]} is a code segment`)
  // no link inside a code segment
  for (const s of m.segments) {
    if (!LINK_KINDS.includes(s.kind)) continue
    ck(f, !engineCode.some(([a, b]) => s.start < b && a < s.end), `link ${s.start}..${s.end} lies outside code`)
  }
  // directed inputs: the complete segment list is hand-anchored
  if (f.segments) {
    const all2 = m.segments.map((s) => [s.kind, s.start, s.end, s.targetStart, s.targetEnd, utf8(s.target)])
    ck(f, JSON.stringify(all2) === JSON.stringify(f.segments), 'complete segment list matches the independent expectations', JSON.stringify(all2.slice(0, 5)))
  }
  // front matter is one `unknown` segment ending at the closing delimiter
  if (f.fm) ck(f, m.segments.some((s) => s.kind === 'unknown' && s.start === 0 && s.end === f.fm[1]), `front matter kept verbatim as unknown 0..${f.fm[1]}`)
  // blocks: ordered, disjoint, inside the file
  let bend = 0
  for (const b of m.blocks) {
    ck(f, b.start >= bend && b.end >= b.start && b.end <= f.bytes.length, `block ${b.kind} ${b.start}..${b.end} ordered and inside the file`)
    bend = b.end
  }
  // the edit: only the named range changes, the inverse restores every byte
  ck(f, rt.ok === true, 'edit applies')
  ck(f, eqBuf(rt.text, expectedAfter(f)), `edited text equals bytes[:start] + text + bytes[end:] (${f.edit.name})`)
  const after = Buffer.from(f.edit.text, 'utf8')
  ck(f, eqBuf(rt.text.subarray(0, f.edit.start), f.bytes.subarray(0, f.edit.start)), 'bytes before the edit are untouched')
  ck(f, eqBuf(rt.text.subarray(f.edit.start + after.length), f.bytes.subarray(f.edit.end)), 'bytes after the edit are untouched')
  ck(f, rt.restored === true && rt.backOk === true && rt.versionEqual === true, 'inverse restores the original bytes and revision')
}

// --- reported separately: whole files vs the evaluation baseline
for (const [kind, g] of Object.entries(groups)) {
  console.log(`[042] measure ${kind}: ${g.assertions - g.failed}/${g.assertions} assertions`)
  r.check(g.failed === 0, `measure '${kind}' has no failure`, `${g.failed} failed`)
}
console.log(`[042] wall ${wall.toFixed(0)} ms (ts ${ts.elapsed.toFixed(0)} ms, rust ${rs.elapsed.toFixed(0)} ms)`)
r.finish()
