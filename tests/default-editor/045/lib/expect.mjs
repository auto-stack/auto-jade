// tests/default-editor/045/lib/expect.mjs — expected bytes derived from the
// pinned 042 fixtures by arithmetic only.
import fs from 'node:fs'
import path from 'node:path'
import { fixtures } from '../../042/lib/fixtures.mjs'
import { REPO } from './recorder.mjs'

export const utf8 = (b) => Buffer.from(b).toString('utf8')
export const utf8Len = (s) => Buffer.from(s, 'utf8').length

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

export function withX(f) {
  return Buffer.concat([f.bytes.subarray(0, f.start), Buffer.from('X'), f.bytes.subarray(f.end)])
}

export function lineCol(bytes, at) {
  const text = utf8(bytes.subarray(0, at))
  const line = (text.match(/\n/g) ?? []).length
  const lastNl = text.lastIndexOf('\n')
  return { line, col: text.length - lastNl - 1 }
}

export const FIXTURE_FILE = (f) => {
  const own = path.join(REPO, 'tests/default-editor/042', f.file)
  return fs.existsSync(own) ? own : path.join(REPO, f.file)
}
