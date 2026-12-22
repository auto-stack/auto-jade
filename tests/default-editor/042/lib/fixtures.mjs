// tests/default-editor/042/lib/fixtures.mjs — the replayable read-only fixture set.
//
//   directed/  20 byte-exact directed inputs (fixtures/directed) with
//              hand-anchored segment/edit expectations (expectations.json)
//   page/      the 14 sample-workspace pages, whole files, YAML kept
//   readme/    the two project READMEs pinned at auto-jade@db45539
//   body/      the evaluation baseline: the same pages after the HOST's
//              body_of rule (front matter stripped, blank lines kept) —
//              reported separately from the whole-file measure
//
// Expectations were derived from literal byte anchors / plain regex by
// tools/make-expectations.py and never from the engine.
import { createHash } from 'node:crypto'
import path from 'node:path'
import { HERE, REPO, readBytes, readJson } from './engine.mjs'

export const WIKI = 'docs/releases/v0.1.0-rc/sample-workspace/wiki'
export const FX = path.join(HERE, 'fixtures')
export const exp = () => readJson(path.join(HERE, 'expectations.json'))
export const manifest = () => readJson(path.join(HERE, 'manifest.json'))
export const batches = () => readJson(path.join(HERE, 'batches.json'))
export const LINK_KINDS = ['md_link', 'md_image', 'wiki_link']

const eqBuf = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0

// Port of the host's body_of (src/back/wsys.at) on raw bytes.
export function bodyOf(data) {
  if (data.subarray(0, 4).equals(Buffer.from('---\n')) || data.subarray(0, 5).equals(Buffer.from('---\r\n'))) {
    const cands = []
    for (const mark of [Buffer.from('\n---\n'), Buffer.from('\n---\r\n')]) {
      const i = data.indexOf(mark)
      if (i >= 0) cands.push([i, data.subarray(i + mark.length)])
    }
    if (cands.length) {
      cands.sort((a, b) => a[0] - b[0])
      return cands[0][1]
    }
    if (data.endsWith(Buffer.from('\n---')) || data.endsWith(Buffer.from('\n---\r'))) return Buffer.alloc(0)
  }
  return data
}

// Every fixture: { id, kind, file, bytes, sha256, links, code, fm, edit }
export function fixtures({ includeBodies = true } = {}) {
  const e = exp()
  const out = []
  const sha = (b) => createHash('sha256').update(b).digest('hex')
  const add = (id, kind, file, bytes, x) =>
    out.push({
      id,
      kind,
      file,
      bytes,
      sha256: sha(bytes),
      links: x.links ?? [],
      code: x.code ?? [],
      fm: x.fm ?? null,
      segments: x.segments ?? null,
      edit: x.edit,
      bom: bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0,
    })
  const L = (l) => (Array.isArray(l) && l.length === 6 ? l : null)
  for (const [name, d] of Object.entries(e.directed)) {
    const bytes = readBytes(path.join(FX, 'directed', name))
    const ed = d.edits[0]
    add(`directed/${name}`, 'directed', `fixtures/directed/${name}`, bytes, {
      segments: d.segments,
      links: d.segments.filter((s) => LINK_KINDS.includes(s[0])),
      code: d.segments.filter((s) => s[0] === 'code').map((s) => [s[1], s[2]]),
      edit: { name: ed.name, start: ed.start, end: ed.end, text: ed.text, before: ed.before },
    })
  }
  for (const [rel, p] of Object.entries(e.pages)) {
    add(`page/${rel}`, 'page', `${WIKI}/${rel}`, readBytes(path.join(REPO, WIKI, rel)), {
      links: [...p.wikiLinks.map((w) => ['wiki_link', w[0], w[1], w[0] + 2, w[1] - 2, w[2]]), ...p.mdLinks],
      code: p.codeSegments,
      fm: p.frontMatter[1] >= 0 ? p.frontMatter : null,
      edit: p.insertXAt === undefined || p.insertXAt === null ? { name: 'insert at 0 of the empty page', start: 0, end: 0, text: 'X', before: '' } : { name: 'insert X at the first heading text start', start: p.insertXAt, end: p.insertXAt, text: 'X', before: '' },
    })
  }
  for (const [name, r] of Object.entries(e.readmes)) {
    const first = r.mdLinks[0]
    add(`readme/${name}`, 'readme', `fixtures/readme-db45539/${name}`, readBytes(path.join(FX, 'readme-db45539', name)), {
      links: r.mdLinks,
      code: r.codeSegments,
      edit: { name: 'first markdown link target', start: first[3], end: first[4], text: `${first[5]}?plan042`, before: first[5] },
    })
  }
  if (includeBodies) {
    for (const [rel, b] of Object.entries(e.bodyBaseline.bodies)) {
      add(`body/${rel}`, 'body', `${WIKI}/${rel} (host body_of)`, bodyOf(readBytes(path.join(REPO, WIKI, rel))), {
        links: [...b.wikiLinks.map((w) => ['wiki_link', w[0], w[1], w[0] + 2, w[1] - 2, w[2]]), ...b.mdLinks],
        code: b.codeSegments,
        edit: b.insertXAt === null ? { name: 'insert at 0 of the empty body', start: 0, end: 0, text: 'X', before: '' } : { name: 'insert X at the first heading text start', start: b.insertXAt, end: b.insertXAt, text: 'X', before: '' },
      })
    }
  }
  return out
}

// The expected result of a fixture's edit, built from the raw bytes only.
export function expectedAfter(f) {
  const { start, end, text } = f.edit
  return Buffer.concat([f.bytes.subarray(0, start), Buffer.from(text, 'utf8'), f.bytes.subarray(end)])
}

export { eqBuf }
