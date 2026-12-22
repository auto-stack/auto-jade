// PLAN-042 · V-03 / AC-03 — untrusted ranges never take effect partially.
//
//   node tests/default-editor/042/v03-reject.test.mjs
import fs from 'node:fs'
import path from 'node:path'
import { Request, runBoth, recorder, utf8 } from './lib/engine.mjs'
import { batches, eqBuf, fixtures } from './lib/fixtures.mjs'

const r = recorder('042-v03-reject')
const directed = fixtures({ includeBodies: false }).filter((f) => f.kind === 'directed')
const byFile = new Map(directed.map((f) => [f.file.split('/').pop(), f]))
const bs = batches()
const P = (patches) => patches.map(([start, end, text]) => ({ start, end, text }))

// pass 1 — the current revision of every directed input
const maps = new Request()
directed.forEach((f) => maps.map(f.id, utf8(f.bytes)))
const pass1 = runBoth(maps)
const version = new Map(directed.map((f, i) => [f.file.split('/').pop(), pass1.ts.answers[i].version]))

// pass 2 — every batch with its intended base revision
const reqs = []
for (const b of bs.reject) reqs.push({ op: 'reject', b, f: byFile.get(b.file) })
// every reject batch again with the CURRENT revision: only the revision can
// change a verdict, so batches whose sole fault is `stale_version` must now
// be accepted and every other batch must still be refused
for (const b of bs.reject) reqs.push({ op: 'reject-current', b, f: byFile.get(b.file) })
for (const b of bs.accept) reqs.push({ op: 'accept', b, f: byFile.get(b.file) })
const req = new Request()
reqs.forEach((e, i) => {
  if (e.op === 'accept') req.roundtrip(String(i), utf8(e.f.bytes), P(e.b.patches))
  else req.apply(String(i), e.op === 'reject' && e.b.stale ? 'b0:0:1:1' : utf8(version.get(e.b.file)), utf8(e.f.bytes), P(e.b.patches))
})
const { ts, rs, scratch } = runBoth(req)
const A = (i) => ts.answers[i]
for (const [i, e] of reqs.entries()) {
  r.check(eqBuf(fs.readFileSync(path.join(scratch, 'ts', `${i}.txt`)), fs.readFileSync(path.join(scratch, 'rs', `${i}.txt`))), `TS and Rust agree on answer ${i} (${e.b.name})`)
}

// Bytes after applying a set of disjoint byte-range patches: walk the source
// once, copying what is between the ranges and substituting each range's text.
function expected(src, patches) {
  const out = []
  let cursor = 0
  for (const [s, e, text] of [...patches].sort((x, y) => x[0] - y[0] || x[1] - y[1])) {
    out.push(src.subarray(cursor, s), Buffer.from(text, 'utf8'))
    cursor = e
  }
  out.push(src.subarray(cursor))
  return Buffer.concat(out)
}

let refusedWhole = 0
let legalAlone = 0
for (const [i, e] of reqs.entries()) {
  const a = A(i)
  const src = Buffer.from(e.f.bytes)
  const label = e.b.name
  if (e.op === 'accept') {
    r.check(a.ok === true, `accepted batch "${label}" applies`)
    r.check(eqBuf(a.text, expected(src, e.b.patches)), `accepted batch "${label}" changes only the named ranges`)
    r.check(a.restored === true && a.backOk === true && a.versionEqual === true, `accepted batch "${label}" inverts to the original bytes and revision`)
    continue
  }
  const want = e.op === 'reject' ? e.b.errors : e.b.errors.filter((x) => x !== 'stale_version')
  if (want.length === 0) {
    // its only fault was the revision: with the current one it is a legal edit
    r.check(a.ok === true, `"${label}" with the current revision is accepted`)
    r.check(eqBuf(a.text, expected(src, e.b.patches)), `"${label}" with the current revision changes only its range`)
    legalAlone += 1
    continue
  }
  refusedWhole += 1
  r.check(a.ok === false, `batch "${label}" is refused as a whole`, JSON.stringify(a.errors))
  r.eq(a.errors, want, `"${label}": every reason is reported`)
  r.eq(utf8(a.reason), want[0], `"${label}": the first reason is named`)
  r.check(eqBuf(a.text, src), `"${label}": the file is unchanged`)
  r.eq(utf8(a.version), utf8(version.get(e.b.file)), `"${label}": the revision is unchanged`)
  r.eq(a.applied.length, 0, `"${label}": nothing was applied`)
}
r.eq(bs.reject.length, 15, '15 reject batches exercised')
r.eq(refusedWhole + legalAlone, reqs.filter((e) => e.op !== 'accept').length, 'every reject batch has a verdict')
// the two batches whose ONLY fault was the revision become legal; every
// other batch keeps its verdict with the current revision
r.eq(bs.reject.filter((b) => b.errors.every((x) => x === 'stale_version')).map((b) => b.name).sort(), ['legal-plus-stale', 'stale-version'], 'the stale-only batches are exactly these two')
r.eq(legalAlone, 2, 'exactly the stale-only batches become legal with the current revision')

// a legal edit mixed with an invalid one: nothing takes effect
const mixed = reqs.findIndex((e) => e.b.name === 'legal-plus-invalid')
const mx = A(mixed)
r.check(mx.ok === false && eqBuf(mx.text, Buffer.from(reqs[mixed].f.bytes)), 'legal + cut-into-emoji: the whole batch is refused, the legal edit does not leak')

// a single legal edit changes only its range
const f = byFile.get('15-emoji-pair.ad')
const one = new Request()
one.apply('one', utf8(version.get('15-emoji-pair.ad')), utf8(f.bytes), [{ start: 0, end: 4, text: '🙂' }])
const o = runBoth(one)
r.check(o.ts.answers[0].ok === true && eqBuf(o.ts.answers[0].text, Buffer.from('🙂😀\n', 'utf8')), 'a lone legal edit replaces exactly the first emoji')
r.check(eqBuf(fs.readFileSync(path.join(o.scratch, 'ts', '0.txt')), fs.readFileSync(path.join(o.scratch, 'rs', '0.txt'))), 'TS and Rust agree on the lone legal edit')

r.finish()
