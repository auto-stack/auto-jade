// tests/default-editor/042/lib/engine.mjs — PLAN-042 driver helpers.
//
// Both ends of the engine are exercised through their REAL consumption paths:
//   TS   — `@autodown/engine` `./parser` exit source, run by vitest inside the
//          engine package (the module the Vue build consumes);
//   Rust — the `autodown-core` crate, through the prepared bridge binary
//          `rust/target/debug/source-map-042` (the crate auto-ui's
//          autodown_editor consumes). Daily cases never build it: a missing
//          binary is a named preparation failure.
//
// Engine discovery (PLAN-042 work skill): env override, then the group
// sibling worktree, then the sibling main checkout.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const REPO = path.resolve(HERE, '../../..')
const ENGINE_REL = path.join('auto-down', 'autodown', 'packages', 'engine')

export function engineDir() {
  const candidates = [
    process.env.AUTODOWN_ENGINE_DIR,
    path.resolve(REPO, '..', ENGINE_REL),
    path.resolve(REPO, '..', '..', '..', '..', ENGINE_REL),
  ].filter(Boolean)
  for (const c of candidates) {
    if (fs.existsSync(path.join(c, 'package.json')) && fs.existsSync(path.join(c, 'auto', 'parser', 'source_map.at'))) {
      return path.resolve(c)
    }
  }
  throw new Error(`engine not found (looked in ${candidates.join(', ')}) — set AUTODOWN_ENGINE_DIR`)
}

export function rustBin(engine) {
  const bin = process.env.AUTODOWN_042_RUST_BIN ?? path.join(engine, 'rust', 'target', 'debug', 'source-map-042')
  if (!fs.existsSync(bin)) throw new Error(`preparation failure: rust bridge missing at ${bin} — build it first:
  cargo build --manifest-path ${path.join(engine, 'rust', 'Cargo.toml')} --bin source-map-042`)
  return bin
}

class Writer {
  constructor() {
    this.parts = []
  }
  line(s) {
    this.parts.push(Buffer.from(s + '\n', 'utf8'))
    return this
  }
  blob(s) {
    const b = Buffer.from(s, 'utf8')
    this.parts.push(Buffer.from(String(b.length) + '\n', 'utf8'), b, Buffer.from('\n', 'utf8'))
    return this
  }
  bytes() {
    return Buffer.concat(this.parts)
  }
}

export class Request {
  constructor() {
    this.w = new Writer()
    this.ids = []
  }
  map(id, src) {
    this.w.line('MAP ' + id).blob(src)
    this.ids.push({ seq: this.ids.length, id, op: 'MAP' })
    return this
  }
  apply(id, base, src, patches) {
    this.w.line('APPLY ' + id).blob(base).line(String(patches.length)).blob(src)
    for (const p of patches) this.w.line(`${p.start} ${p.end}`).blob(p.text)
    this.ids.push({ seq: this.ids.length, id, op: 'APPLY', patches })
    return this
  }
  roundtrip(id, src, patches) {
    this.w.line('ROUNDTRIP ' + id).line(String(patches.length)).blob(src)
    for (const p of patches) this.w.line(`${p.start} ${p.end}`).blob(p.text)
    this.ids.push({ seq: this.ids.length, id, op: 'ROUNDTRIP', patches })
    return this
  }
  toBuffer() {
    return this.w.bytes()
  }
}

class Reader {
  constructor(buf) {
    this.buf = buf
    this.pos = 0
  }
  line() {
    const end = this.buf.indexOf(0x0a, this.pos)
    if (end === -1) throw new Error('answer: missing newline')
    const s = this.buf.subarray(this.pos, end).toString('utf8')
    this.pos = end + 1
    return s
  }
  bytes(n) {
    if (this.pos + n + 1 > this.buf.length) throw new Error(`answer: field of ${n} bytes overruns the answer`)
    const b = this.buf.subarray(this.pos, this.pos + n)
    this.pos += n
    if (this.buf[this.pos] !== 0x0a) throw new Error('answer: field not terminated')
    this.pos += 1
    return b
  }
  blob() {
    const n = Number(this.line())
    if (this.pos + n + 1 > this.buf.length) throw new Error(`answer: blob of ${n} bytes overruns the answer`)
    const b = this.buf.subarray(this.pos, this.pos + n)
    this.pos += n
    if (this.buf[this.pos] !== 0x0a) throw new Error('answer: blob not terminated')
    this.pos += 1
    return b
  }
}

// Parse one answer file into a plain object (buffers for text fields).
export function parseAnswer(buf) {
  const r = new Reader(buf)
  const head = r.line().split(' ')
  const res = { seq: Number(head[1]), op: head[2] }
  if (res.op === 'MAP') {
    res.version = r.blob()
    const [bytes, bom, locatable, nBlocks, nSegs] = r.line().split(' ').map(Number)
    Object.assign(res, { bytes, bom, locatable, blocks: [], segments: [] })
    for (let i = 0; i < nBlocks; i++) {
      const [kind, start, end] = r.line().split(' ')
      res.blocks.push({ kind, start: Number(start), end: Number(end) })
    }
    for (let i = 0; i < nSegs; i++) {
      // the segment line ends with the target length; the bytes follow directly
      const [kind, start, end, targetStart, targetEnd, block, nT] = r.line().split(' ').map((x, i) => (i === 0 ? x : Number(x)))
      const target = r.bytes(nT)
      res.segments.push({ kind, start, end, targetStart, targetEnd, block, target })
    }
  } else if (res.op === 'APPLY') {
    res.ok = Number(head[3]) === 1
    res.reason = r.blob()
    const nErrors = Number(r.line())
    res.errors = []
    for (let i = 0; i < nErrors; i++) res.errors.push(r.line())
    res.version = r.blob()
    res.text = r.blob()
    const nApplied = Number(r.line())
    res.applied = []
    for (let i = 0; i < nApplied; i++) {
      const [start, end] = r.line().split(' ').map(Number)
      res.applied.push({ start, end, before: r.blob(), after: r.blob() })
    }
  } else if (res.op === 'ROUNDTRIP') {
    res.ok = Number(head[3]) === 1
    if (res.ok) {
      res.text = r.blob()
      const [restored, backOk, versionEqual] = r.line().split(' ').map(Number)
      Object.assign(res, { restored: restored === 1, backOk: backOk === 1, versionEqual: versionEqual === 1 })
      const nBack = Number(r.line())
      res.backErrors = []
      for (let i = 0; i < nBack; i++) res.backErrors.push(r.line())
    } else {
      const nErrors = Number(head[4])
      res.errors = []
      for (let i = 0; i < nErrors; i++) res.errors.push(r.line())
    }
  } else {
    throw new Error(`answer: unknown op '${res.op}'`)
  }
  if (r.pos !== buf.length) throw new Error(`answer: ${buf.length - r.pos} trailing bytes`)
  return res
}

// Run one end over the request; returns answers indexed by seq.
function runEnd(label, command, args, cwd, env, req, outDir) {
  fs.rmSync(outDir, { recursive: true, force: true })
  fs.mkdirSync(outDir, { recursive: true })
  const t0 = performance.now()
  const r = spawnSync(command, args, { cwd, env: { ...process.env, ...env }, encoding: 'buffer', maxBuffer: 1 << 28 })
  const elapsed = performance.now() - t0
  const log = path.join(outDir, `..`, `${label}.log`)
  fs.writeFileSync(log, Buffer.concat([r.stdout ?? Buffer.alloc(0), r.stderr ?? Buffer.alloc(0)]))
  if (r.error) throw new Error(`${label}: spawn failed: ${r.error.message}`)
  if (r.status !== 0) throw new Error(`${label}: exited with ${r.status} (see ${log})`)
  const answers = []
  for (let i = 0; ; i++) {
    const f = path.join(outDir, `${i}.txt`)
    if (!fs.existsSync(f)) break
    answers.push(parseAnswer(fs.readFileSync(f)))
  }
  return { answers, elapsed }
}

export const vitestBin = (engine) => path.join(engine, 'node_modules', '.bin', 'vitest')

// Both ends over the same request. `extra` = extra vitest files to run in the
// same process (e.g. the engine's own corpus test), counted in `tsTests`.
export function runBoth(req, { work, engine, extraVitest = [] } = {}) {
  const eng = engine ?? engineDir()
  const scratch = work ?? path.join(HERE, '.work')
  fs.rmSync(scratch, { recursive: true, force: true })
  fs.mkdirSync(scratch, { recursive: true })
  const request = path.join(scratch, 'request.bin')
  fs.writeFileSync(request, req.toBuffer())
  const env = { AUTODOWN_042_REQUEST: request, AUTODOWN_042_OUT: path.join(scratch, 'ts') }
  const vitest = vitestBin(eng)
  if (!fs.existsSync(vitest)) {
    throw new Error(`preparation failure: vitest missing at ${vitest} — run pnpm install in the engine workspace`)
  }
  const ts = runEnd(
    'ts',
    vitest,
    [
      'run',
    'src/parser/__tests__/source-map-042.projection.test.ts',
      ...extraVitest,
      '--reporter=json',
      `--outputFile=${path.join(scratch, 'vitest.json')}`,
    ],
    eng,
    env,
    req,
    env.AUTODOWN_042_OUT,
  )
  let report
  try {
    report = JSON.parse(fs.readFileSync(path.join(scratch, 'vitest.json'), 'utf8'))
  } catch {
    throw new Error('ts: vitest did not write its JSON report')
  }
  if (ts.answers.length !== req.ids.length) {
    throw new Error(`ts: answered ${ts.answers.length} of ${req.ids.length} requests (see ${path.join(scratch, 'ts.log')})`)
  }
  const rs = runEnd(
    'rs',
    rustBin(eng),
    ['serve', request, path.join(scratch, 'rs')],
    path.join(eng, 'rust'),
    {},
    req,
    path.join(scratch, 'rs'),
  )
  if (rs.answers.length !== req.ids.length) {
    throw new Error(`rust: answered ${rs.answers.length} of ${req.ids.length} requests (see ${path.join(scratch, 'rs.log')})`)
  }
  return { ts, rs, report, scratch, engine: eng }
}

// Minimal assertion recorder shared by the 042 cases.
export function recorder(caseId, plan = '042') {
  const failures = []
  let assertions = 0
  const check = (cond, label, detail = '') => {
    assertions += 1
    if (!cond) failures.push(detail ? `${label}: ${String(detail).slice(0, 300)}` : label)
    return cond
  }
  const eq = (got, want, label) => {
    const g = typeof got === 'string' || Buffer.isBuffer(got) ? got : JSON.stringify(got)
    const w = typeof want === 'string' || Buffer.isBuffer(want) ? want : JSON.stringify(want)
    const same = Buffer.isBuffer(got) || Buffer.isBuffer(want) ? Buffer.compare(Buffer.from(got), Buffer.from(want)) === 0 : g === w
    check(same, label, same ? '' : `got ${String(g).slice(0, 300)} want ${String(w).slice(0, 300)}`)
  }
  const finish = () => {
    const passed = assertions - failures.length
    const dir = path.join(HERE, '.results')
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, `${caseId}.json`), JSON.stringify({ case: caseId, plan, assertions, passed, failures }, null, 1) + '\n')
    console.log(`[042] ${caseId}: ${passed}/${assertions} assertions`)
    for (const f of failures.slice(0, 20)) console.error(`  FAIL ${f}`)
    if (failures.length > 0) process.exit(1)
  }
  return { check, eq, finish }
}

export const readBytes = (p) => fs.readFileSync(p)
export const utf8 = (b) => Buffer.from(b).toString('utf8')
export const bytes = (s) => Buffer.from(s, 'utf8')
export const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'))
export const nowMs = () => performance.now()
