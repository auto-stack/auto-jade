// tests/default-editor/043/lib/expect.mjs — expectations derived from the 042
// fixtures by byte arithmetic only (never from an editor or the host).
import fs from 'node:fs'
import path from 'node:path'
import { fixtures } from '../../042/lib/fixtures.mjs'
import { REPO, utf8 } from './recorder.mjs'

export const utf8Len = (s) => Buffer.from(s, 'utf8').length

/**
 * Every 042 fixture with the byte offset where V-01 types its X ("在首标题前部"):
 * the 14 pages keep 042's own `insertXAt` (first heading text start); the
 * directed inputs and READMEs follow the same rule, computed here from bytes:
 * after the BOM and a YAML front matter, the first `#`-heading's text start, or
 * else the first non-blank line's first character (an empty document: 0).
 */
export function insertXFixtures() {
  return fixtures({ includeBodies: false }).map((f) => {
    const bytes = Buffer.from(f.bytes)
    const at = f.kind === 'page' ? f.edit.start : firstHeadingX(bytes)
    return { id: f.id, kind: f.kind, name: path.basename(f.file), bytes, start: at, end: at, file: f.file }
  })
}

export function firstHeadingX(bytes) {
  const text = utf8(bytes)
  let offset = text.charCodeAt(0) === 0xfeff ? 1 : 0
  const rest = text.slice(offset)
  const open = rest.startsWith('---\r\n') ? 5 : rest.startsWith('---\n') ? 4 : 0
  if (open) {
    const close = /\n---(\r?\n)/.exec(rest.slice(open))
    if (close) offset += open + close.index + close[0].length
  }
  const tail = text.slice(offset)
  const h = /^(#{1,6})[ \t]/m.exec(tail)
  if (h) return utf8Len(text.slice(0, offset + h.index + h[1].length + 1))
  const nb = /^[ \t]*\S/m.exec(tail)
  if (!nb) return utf8Len(text.slice(0, offset))
  return utf8Len(text.slice(0, offset + nb.index + nb[0].length - 1))
}

/** The bytes after "X" is typed at the fixture's first heading. */
export function withX(f) {
  return Buffer.concat([f.bytes.subarray(0, f.start), Buffer.from('X'), f.bytes.subarray(f.end)])
}

/** (line, column-in-characters) of byte offset `at` inside `bytes`. */
export function lineCol(bytes, at) {
  const text = utf8(bytes.subarray(0, at))
  const line = (text.match(/\n/g) ?? []).length
  const lastNl = text.lastIndexOf('\n')
  return { line, col: text.length - lastNl - 1 }
}

/** The bytes after a new (empty) line is started at the end of 0-based `line`. */
export function withNewLineAfter(bytes, line, eol) {
  const text = utf8(bytes)
  const ends = []
  for (let i = 0; i < text.length && ends.length <= line; i++) if (text[i] === '\n') ends.push(i)
  const end = ends.length > line ? ends[line] : text.length
  const cut = end > 0 && text[end - 1] === '\r' ? end - 1 : end
  return Buffer.from(text.slice(0, cut) + eol + text.slice(cut), 'utf8')
}

// 042 lists pages relative to the repo root and its directed inputs relative
// to its own folder; resolve either.
export const FIXTURE_FILE = (f) => {
  const own = path.join(REPO, 'tests/default-editor/042', f.file)
  return fs.existsSync(own) ? own : path.join(REPO, f.file)
}

/**
 * V-01 native desktop batches: the directed inputs 5 per case, the sample
 * pages and READMEs (deeper front matter, more real Down keys) 3 per case, so
 * every case stays inside its 10 s budget. Returns arrays of fixture ids.
 */
export function v01AvBatches() {
  const fx = insertXFixtures()
  const directed = fx.filter((f) => f.kind !== 'page' && !f.name.startsWith('README'))
  const rest = fx.filter((f) => !directed.includes(f))
  const out = []
  for (const [list, size] of [[directed, 5], [rest, 3]]) {
    for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size).map((f) => f.id))
  }
  return out
}

/** V-01 Vue desktop batches: the browser is fast enough for 8 per case. */
export function v01VueBatches() {
  const out = []
  const fx = insertXFixtures().map((f) => f.id)
  for (let i = 0; i < fx.length; i += 8) out.push(fx.slice(i, i + 8))
  return out
}
