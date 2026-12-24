// PLAN-044 · V-01 / AC-01 (generated Rust backend) — every 042 fixture is
// read with its version, one byte is edited, saved, read back, genuinely
// re-opened, and saved again unchanged with zero writes.
import fs from 'node:fs'
import path from 'node:path'
import { recorder, t0 } from './lib/recorder.mjs'
import { insertXFixtures, withX, FIXTURE_FILE } from './lib/expect.mjs'
import { startBackend, makeWorkspace, tempFiles } from './lib/backend.mjs'

const r = recorder('044-v01-backend')
const start = t0()
const ws = makeWorkspace(path.resolve('tests/default-editor/044/.runtime/v01-ws'))
const fx = insertXFixtures()
const p = await startBackend({ ws, port: Number(process.env.AUTO_JADE_044_PORT ?? 9441) })
try {
  let i = 0
  for (const f of fx) {
    const rel = `wiki/${String(i).padStart(2, '0')}-${f.name}`
    const file = path.join(ws, rel)
    const bytes = fs.readFileSync(FIXTURE_FILE(f))
    r.eq(bytes, f.bytes, `${f.name}: fixture is the pinned input`)
    fs.writeFileSync(file, bytes, { mode: 0o640 })
    fs.chmodSync(file, 0o640)
    const expected = withX(f)
    const opened = await p.read(rel)
    r.eq(opened[0], 'ok', `${f.name}: versioned read ok`)
    r.check(opened[1].length > 0, `${f.name}: version returned`)
    r.check(opened[1].includes('-'), `${f.name}: version is identity+metadata+digest`)
    r.eq(Buffer.from(opened[3], 'utf8'), bytes, `${f.name}: whole source byte-exact (BOM/YAML/EOL/tail kept)`)
    const saved = await p.write(rel, opened[1], expected.toString('utf8'), 'replace')
    r.eq(saved[0], 'saved', `${f.name}: replace saved`)
    r.eq(fs.readFileSync(file), expected, `${f.name}: disk has exactly the expected bytes`)
    r.eq(fs.statSync(file).mode & 0o777, 0o640, `${f.name}: permissions preserved`)
    r.eq(tempFiles(path.dirname(file)).length, 0, `${f.name}: no temp residue after save`)
    r.check(saved[1] !== opened[1], `${f.name}: new disk version differs after save`)
    const reopened = await p.read(rel)
    r.eq(reopened[0], 'ok', `${f.name}: read after close/reopen ok`)
    r.eq(Buffer.from(reopened[3], 'utf8'), expected, `${f.name}: reopened bytes carry only the expected one-byte edit`)
    r.eq(reopened[1], saved[1], `${f.name}: version stable across reopen`)
    r.check(!reopened[3].includes('updated_at:'), `${f.name}: no YAML key is invented by a raw source save`)
    const before = fs.statSync(file)
    const again = await p.write(rel, reopened[1], expected.toString('utf8'), 'replace')
    const after = fs.statSync(file)
    r.eq(again[0], 'no-change', `${f.name}: unchanged save reports no-change`)
    r.eq(after.mtimeMs, before.mtimeMs, `${f.name}: no-change keeps mtime`)
    r.eq(after.ino, before.ino, `${f.name}: no-change keeps identity`)
    r.eq(tempFiles(path.dirname(file)).length, 0, `${f.name}: no-change creates no temp file`)
    i += 1
  }
  r.eq(i, fx.length, 'all 042 fixtures exercised')

  // Explicit updated_at sample: 042 provides no fixture with that YAML key,
  // so extend a real 042 page's frontmatter with the documented key and check
  // that saving the raw source keeps the line byte-exact (no timestamp bump or
  // YAML rewrite).  This is an unconditional assertion, not a name guard.
  const fmBase = fx.find((f) => f.bytes.subarray(0, 4).equals(Buffer.from('---\n')) && f.start >= 4)
  if (!fmBase) {
    console.error('[044] preparation missing: no 042 page starts with plain YAML frontmatter')
    process.exit(3)
  }
  const updatedLine = Buffer.from('updated_at: 2026-08-27T00:40:36\n')
  const withUpdated = Buffer.concat([fmBase.bytes.subarray(0, 4), updatedLine, fmBase.bytes.subarray(4)])
  const at = fmBase.start + updatedLine.length
  const expectedUpdated = Buffer.concat([withUpdated.subarray(0, at), Buffer.from('X'), withUpdated.subarray(at)])
  const uRel = 'wiki/044-updated-at.ad'
  const uFile = path.join(ws, uRel)
  fs.writeFileSync(uFile, withUpdated, { mode: 0o640 })
  const uo = await p.read(uRel)
  r.eq(uo[0], 'ok', 'updated_at: versioned read ok')
  r.eq(Buffer.from(uo[3], 'utf8'), withUpdated, 'updated_at: whole source round-trips with the key intact')
  const us = await p.write(uRel, uo[1], expectedUpdated.toString('utf8'), 'replace')
  r.eq(us[0], 'saved', 'updated_at: raw source save succeeds')
  const uDisk = fs.readFileSync(uFile)
  r.eq(uDisk, expectedUpdated, 'updated_at: disk = original + only the typed X')
  r.eq(uDisk.toString('utf8').split('updated_at: 2026-08-27T00:40:36\n').length - 1, 1, 'updated_at: line appears once and byte-exact')
  const ur = await p.read(uRel)
  r.eq(ur[0], 'ok', 'updated_at: reopened ok')
  r.eq(Buffer.from(ur[3], 'utf8'), expectedUpdated, 'updated_at: reopened bytes still carry the original timestamp')
  r.eq(tempFiles(path.dirname(uFile)).length, 0, 'updated_at: no temp residue')

  // Exclusive create: missing target only; existing target or empty new file
  // is never overwritten.  The old write_wiki endpoint is blocked.
  const newRel = 'wiki/044-new.ad'
  let c = await p.write(newRel, '', '', 'create')
  r.eq(c[0], 'saved', 'create: empty new file saved')
  r.eq(fs.readFileSync(path.join(ws, newRel)).length, 0, 'create: empty bytes written')
  c = await p.read(newRel)
  r.eq(c[0], 'ok', 'create: empty file is readable')
  r.eq(c[3], '', 'create: empty source')
  const exists = await p.write(newRel, '', 'OVERWRITE', 'create')
  r.eq(exists[0], 'exists', 'create: existing target refused')
  r.eq(fs.readFileSync(path.join(ws, newRel)).length, 0, 'create: existing bytes untouched')
  const firstRel = `wiki/00-${fx[0].name}`
  const first = fs.readFileSync(path.join(ws, firstRel))
  const refused = await p.write(firstRel, '', 'OVERWRITE', 'create')
  r.eq(refused[0], 'exists', 'create: existing sample refused')
  r.eq(fs.readFileSync(path.join(ws, firstRel)), first, 'create: existing sample bytes untouched')
  const oldWrite = await p.post('write_wiki', { path: firstRel, body: 'legacy' })
  r.eq(oldWrite, false, 'legacy write_wiki: refused')
  r.eq(fs.readFileSync(path.join(ws, firstRel)), first, 'legacy write_wiki: file untouched')
  const badMode = await p.write(firstRel, '', 'x', 'truncate')
  r.eq(badMode[0], 'failed', 'invalid mode refused')
  const compat = await p.post('read_source', { path: firstRel })
  r.eq(Buffer.from(compat, 'utf8'), first, 'compat read_source still returns whole source')
} finally {
  await p.stop()
}
r.finish({ measures: { fixtures: fx.length }, wallMs: Math.round(t0() - start) })
