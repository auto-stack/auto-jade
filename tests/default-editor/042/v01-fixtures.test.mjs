// PLAN-042 · V-01 (a) — the fixture set itself: hashes, independence and
// self-consistency of the expectations, without the engine.
//
//   node tests/default-editor/042/v01-fixtures.test.mjs
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { REPO, engineDir, recorder } from './lib/engine.mjs'
import { FX, LINK_KINDS, batches, eqBuf, fixtures, manifest } from './lib/fixtures.mjs'

const r = recorder('042-v01-fixtures')
const m = manifest()
const all = fixtures()

// --- replayable read-only copies: every pinned hash matches the file on disk
r.check(m.pinnedAt === 'db45539', 'README pin is db45539', m.pinnedAt)
for (const [name, r0] of Object.entries(m.readmes)) {
  const disk = readBytes(path.join(FX, 'readme-db45539', name))
  r.eq(sha256(disk), r0.sha256, `readme ${name} sha256`)
  r.eq(disk.length, r0.bytes, `readme ${name} bytes`)
  // the copy IS the blob at the pinned commit
  const blob = execFileSync('git', ['-C', REPO, 'show', `${m.pinnedAt}:${name}`], { maxBuffer: 1 << 26 })
  r.check(eqBuf(blob, disk), `readme ${name} equals git ${m.pinnedAt}:${name}`)
}
for (const [rel, p] of Object.entries(m.pages)) {
  const disk = readBytes(path.join(REPO, 'docs/releases/v0.1.0-rc/sample-workspace/wiki', rel))
  r.eq(sha256(disk), p.sha256, `page ${rel} sha256`)
}
for (const [name, d] of Object.entries(m.directed)) {
  r.eq(sha256(readBytes(path.join(FX, 'directed', name))), d.sha256, `directed ${name} sha256`)
}
for (const [rel, b] of Object.entries(m.bodyBaseline)) {
  const body = all.find((f) => f.id === `body/${rel}`).bytes
  r.eq(sha256(body), b.sha256, `body ${rel} sha256 (host body_of derivation)`)
}

// --- shape of the set required by the plan
r.eq(Object.keys(m.directed).length, 20, 'at least 15 directed inputs')
r.check(Object.keys(m.directed).length >= 15, 'directed count >= 15')
r.eq(Object.keys(m.pages).length, 14, '14 sample pages')
const nonEmptyBodies = Object.values(m.bodyBaseline).filter((b) => b.bytes > 0)
r.eq(nonEmptyBodies.length, 13, '13 non-empty bodies (the evaluation baseline)')
r.eq(Object.keys(m.readmes).length, 2, 'two READMEs')
const names = Object.keys(m.directed).join(' ')
for (const need of ['01-empty', '02-cjk-emoji', '03-bom-yaml-crlf', '04-mixed-newlines', '05-trailing-blank', '06-table-ial', '07-indented-code', '08-fence', '09-image-title', '10-escape', '11-unknown-ext'])
  r.check(names.includes(need), `directed input ${need} present`)

// --- every expectation is a verifiable byte range of its own file
const isBoundary = (buf, o) => {
  if (o === 0 || o === buf.length) return true
  if (o < 0 || o > buf.length) return false
  return (buf[o] & 0xc0) !== 0x80
}
for (const f of all) {
  const at = (label) => `${f.id}: ${label}`
  for (const [kind, s, en, ts, te, target] of f.links) {
    r.check(LINK_KINDS.includes(kind), at(`link kind ${kind}`))
    r.check(isBoundary(f.bytes, s) && isBoundary(f.bytes, en), at(`link range ${s}..${en} on code point boundaries`))
    r.check(s >= 0 && en <= f.bytes.length && s < en, at(`link range inside the file`))
    r.check(isBoundary(f.bytes, ts) && isBoundary(f.bytes, te), at(`target range on code point boundaries`))
    r.eq(f.bytes.subarray(ts, te).toString('utf8'), target, at('target bytes'))
    const slice = f.bytes.subarray(s, en)
    r.check(kind === 'wiki_link' ? slice[0] === 0x5b && slice[1] === 0x5b : slice[0] === (kind === 'md_image' ? 0x21 : 0x5b), at('link opens with its bracket'))
    r.eq(slice[slice.length - 1], kind === 'wiki_link' ? 0x5d : 0x29, at('link closes with its bracket'))
  }
  for (const [s, en] of f.code) r.check(isBoundary(f.bytes, s) && isBoundary(f.bytes, en) && s < en, at(`code range ${s}..${en}`))
  const ed = f.edit
  r.check(isBoundary(f.bytes, ed.start) && isBoundary(f.bytes, ed.end) && ed.start <= ed.end && ed.end <= f.bytes.length, at('edit range on code point boundaries'))
  r.eq(f.bytes.subarray(ed.start, ed.end).toString('utf8'), ed.before, at('edit "before" is what the bytes hold'))
  r.check(typeof ed.text === 'string' && Buffer.from(ed.text, 'utf8').length > 0 || ed.text === '', at('edit text'))
}

// --- the same-name pair and the escape/code examples the plan names
const two = all.find((f) => f.id === 'directed/03-bom-yaml-crlf-two-links.ad')
r.eq(two.bom, 3, '03 starts with a BOM')
r.eq(two.links.length, 2, '03 has two markdown links')
const texts = two.links.map((l) => two.bytes.subarray(l[1], l[3]).toString('utf8'))
r.eq(texts[0], texts[1], 'the two links share one label (same name)')
r.check(two.links[0][4] !== two.links[1][4], 'the two links have different targets')
r.check(two.bytes.includes(Buffer.from('\r\n')) && two.edit.start > two.links[0][2], '03 is CRLF and the edit is the second link')

// --- reject/accept batches point at real fixtures and ranges
const dir = new Map(all.filter((f) => f.kind === 'directed').map((f) => [path.basename(f.file), f]))
const bs = batches()
r.check(bs.reject.length >= 10, 'reject batches present', String(bs.reject.length))
for (const b of [...bs.reject, ...bs.accept]) {
  r.check(dir.has(b.file), `batch ${b.name}: fixture ${b.file} exists`)
}
// accepted batches are valid ranges of their fixture; rejected ones are not
// required to be (that is the point of the batch)
for (const b of bs.accept) {
  const f = dir.get(b.file)
  for (const [s, en] of b.patches) {
    r.check(isBoundary(f.bytes, s) && isBoundary(f.bytes, en) && s <= en && en <= f.bytes.length, `accept batch ${b.name}: ${s}..${en} is a valid range`)
  }
}

// --- the two fixture copies (jade and the engine corpus) are the same bytes
const eng = engineDir()
for (const [name, d] of Object.entries(m.directed)) {
  const p = path.join(eng, '..', '..', '..', 'tests', 'default-editor', '042', 'directed', name)
  if (fs.existsSync(p)) r.eq(sha256(readBytes(p)), d.sha256, `engine corpus copy of ${name}`)
}

r.finish()

function readBytes(p) {
  return fs.readFileSync(p)
}
function sha256(b) {
  return createHash('sha256').update(b).digest('hex')
}
