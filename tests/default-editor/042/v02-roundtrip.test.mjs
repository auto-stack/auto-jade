// PLAN-042 · V-02 / AC-02 — one real target among look-alikes, exclusion
// domains, and the round trip source -> edit -> inverse with no drift.
//
//   node tests/default-editor/042/v02-roundtrip.test.mjs
import fs from 'node:fs'
import path from 'node:path'
import { Request, runBoth, recorder, utf8 } from './lib/engine.mjs'
import { LINK_KINDS, eqBuf, expectedAfter, fixtures } from './lib/fixtures.mjs'

const r = recorder('042-v02-roundtrip')
const all = fixtures()
const by = (id) => all.find((f) => f.id === id)
const two = by('directed/03-bom-yaml-crlf-two-links.ad')
const first = two.links[0]
const second = two.links[1]
const NEW = 'https://新.example/😀目标'
const NEW_B = Buffer.from(NEW, 'utf8')
const isLink = (s) => LINK_KINDS.includes(s.kind)

// --- requests: answer i answers reqs[i] ---------------------------------------
const reqs = []
const map = (f, label) => reqs.push({ f, kind: 'map', label })
const rt = (f, patches, label) => reqs.push({ f, kind: 'rt', patches, label })
map(two, 'map two')
rt(two, [{ start: second[3], end: second[4], text: NEW }], 'second target')
rt(two, [{ start: first[3], end: first[4], text: NEW }], 'first target (control)')
const excluded = ['directed/07-indented-code.ad', 'directed/08-fence.ad', 'directed/10-escape.ad', 'directed/12-inline-code.ad', 'directed/13-wikilink.ad', 'page/AutoDown 语法速查.ad', 'readme/README.md']
const excludedAt = new Map()
for (const id of excluded) {
  excludedAt.set(id, reqs.length)
  map(by(id), `map ${id}`)
}
const round = all.filter((f) => f.kind === 'page' || f.kind === 'body')
const roundAt = new Map()
for (const f of round) {
  roundAt.set(f.id, reqs.length)
  rt(f, [f.edit], `roundtrip ${f.id}`)
}
const req = new Request()
reqs.forEach((e, i) => (e.kind === 'map' ? req.map(String(i), utf8(e.f.bytes)) : req.roundtrip(String(i), utf8(e.f.bytes), e.patches)))
const { ts, rs, scratch } = runBoth(req)
const A = (i) => ts.answers[i]
for (const [i, e] of reqs.entries()) {
  r.check(eqBuf(fs.readFileSync(path.join(scratch, 'ts', `${i}.txt`)), fs.readFileSync(path.join(scratch, 'rs', `${i}.txt`))), `TS and Rust agree on answer ${i} (${e.label})`)
}

// --- only the second real target is selected ---------------------------------
r.eq(two.bom, 3, 'the file starts with a BOM')
r.check(two.bytes.includes(Buffer.from('---\r\n')) && two.bytes.includes(Buffer.from('中文😀')), 'YAML, CRLF, CJK and emoji precede the links')
r.eq(utf8(two.bytes.subarray(first[1], first[3])), utf8(two.bytes.subarray(second[1], second[3])), 'the two links share one label')
r.check(first[4] !== second[4], 'the two links have different targets')
const m = A(0)
const links = m.segments.filter(isLink)
r.eq(links.length, 2, 'exactly two link segments')
r.eq([links[0].start, links[0].end, links[1].start, links[1].end], [first[1], first[2], second[1], second[2]], 'both link ranges are reported in order')
r.check(m.segments[0].kind === 'unknown' && m.segments[0].start === 0, 'the YAML head is one unknown segment starting at byte 0 (BOM included)')

const s2 = A(1)
r.check(s2.ok && s2.restored && s2.backOk && s2.versionEqual, 'second target: edit + inverse round trip')
const wantSecond = Buffer.concat([two.bytes.subarray(0, second[3]), NEW_B, two.bytes.subarray(second[4])])
r.check(eqBuf(s2.text, wantSecond), 'second target: only the second target bytes changed')
r.check(eqBuf(s2.text.subarray(0, second[3]), two.bytes.subarray(0, second[3])), 'second target: BOM + YAML + CRLF + preceding text untouched')
r.check(eqBuf(s2.text.subarray(second[3] + NEW_B.length), two.bytes.subarray(second[4])), 'second target: text after the link untouched')
r.check(s2.text.subarray(first[1], first[2]).equals(two.bytes.subarray(first[1], first[2])), 'second target: the first (look-alike) link is untouched')

const s1 = A(2)
r.check(s1.ok && s1.restored && s1.versionEqual, 'first target (control): edit + inverse round trip')
r.check(eqBuf(s1.text, Buffer.concat([two.bytes.subarray(0, first[3]), NEW_B, two.bytes.subarray(first[4])])), 'first target (control): only the first target bytes changed')

// --- exclusion domains: code and escapes never yield a link ------------------
for (const [id, i] of excludedAt) {
  const f = by(id)
  const a = A(i)
  const code = a.segments.filter((s) => s.kind === 'code')
  const segLinks = a.segments.filter(isLink)
  for (const s of segLinks) r.check(!code.some((c) => s.start < c.end && c.start < s.end), `${id}: link ${s.start}..${s.end} lies outside every code segment`)
  // every literal `[[` in the file is a reported wiki link, or sits in code /
  // the `[[[` escape form / an unclosed `[[`
  let elsewhere = 0
  let reported = 0
  for (let at = f.bytes.indexOf(Buffer.from('[[')); at !== -1; at = f.bytes.indexOf(Buffer.from('[['), at + 1)) {
    if (segLinks.some((l) => l.kind === 'wiki_link' && at >= l.start && at < l.end)) reported += 1
    else elsewhere += 1
  }
  const wikis = segLinks.filter((l) => l.kind === 'wiki_link').length
  r.check(reported === wikis, `${id}: each reported wiki link is one literal [[ (${wikis} reported; ${elsewhere} more in code / escape / unclosed)`)
  for (const s of a.segments.filter((x) => x.kind === 'escape')) {
    const slice = f.bytes.subarray(s.start, s.end)
    r.check(slice[0] === 0x5c || (slice[0] === 0x5b && slice[1] === 0x5b && slice[2] === 0x5b), `${id}: escape ${s.start}..${s.end} starts with a backslash or the [[[ form`)
  }
}
const segsOf = (id) => A(excludedAt.get(id)).segments
r.check(!segsOf('directed/08-fence.ad').some(isLink), 'a fence holding [not](a link) [[not]] yields no link')
r.check(!segsOf('directed/10-escape.ad').some(isLink), '\\[not\\](x) is escaped text, not a link')
r.eq(segsOf('directed/12-inline-code.ad').filter((s) => s.kind === 'md_link').map((s) => s.start), [9], 'inline code hides [x](y); only [real](z) is a link')
r.check(!segsOf('directed/07-indented-code.ad').some(isLink), 'four-space indented code yields no link')
const wiki = segsOf('directed/13-wikilink.ad')
r.eq(wiki.filter((s) => s.kind === 'wiki_link').length, 2, 'two wiki links; [[[字面]]] is an escape and [[未闭合 is text')
r.eq(wiki.filter((s) => s.kind === 'escape').length, 1, 'the [[[ form is one escape')
const quick = segsOf('page/AutoDown 语法速查.ad')
r.eq(quick.filter((s) => s.kind === 'wiki_link').length, 4, 'the quick-reference page: 4 real wiki links')
r.check(utf8(by('page/AutoDown 语法速查.ad').bytes).includes('[[不会变成链接]]') && utf8(by('page/AutoDown 语法速查.ad').bytes).includes('`[[页面名]]`'), '…although the page holds more literal [[ inside code')

// --- source -> view -> source without drift (whole files and bodies) ----------
let restored = 0
for (const [id, i] of roundAt) {
  const f = by(id)
  const a = A(i)
  if (a.ok && a.restored && a.backOk && a.versionEqual && eqBuf(a.text, expectedAfter(f))) restored += 1
  else r.check(false, `round trip drift on ${id}`)
}
r.eq(restored, round.length, 'every page and body round-trips byte for byte')
r.eq(round.filter((f) => f.kind === 'body' && f.bytes.length > 0).length, 13, '13 non-empty bodies in the round trip')
r.eq(round.filter((f) => f.kind === 'page').length, 14, '14 pages in the round trip')

r.finish()
