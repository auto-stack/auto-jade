// PLAN-044 · V-03 / AC-03 (generated Rust backend) — inject failures at
// read-only, disk-full, sync, pre-swap, post-swap read-back/dir-sync, cleanup,
// and terminate the process after temp / before swap / after swap / after
// create install.  Each case checks the target is complete old or new, the
// draft-side recovery clue is truthful, and residual paths are recorded.
import fs from 'node:fs'
import path from 'node:path'
import { recorder, t0 } from './lib/recorder.mjs'
import { startBackend, makeWorkspace, tempFiles } from './lib/backend.mjs'

const r = recorder('044-v03-backend')
const start = t0()
const ws = makeWorkspace(path.resolve('tests/default-editor/044/.runtime/v03-ws'))
const fileOf = (rel) => path.join(ws, rel)
const OLD = 'old complete\n'
const NEW = 'new complete\n'
const residuals = []
let port = Number(process.env.AUTO_JADE_044_PORT ?? 9443)

const seed = (rel, text = OLD) => {
  fs.writeFileSync(fileOf(rel), text)
  fs.chmodSync(fileOf(rel), 0o644)
}
const takePath = (note) => {
  const m = /(?:backup|recovery):\s*(\S+)/.exec(note)
  return m ? m[1] : ''
}

// 1. Read-only file: refused before any write; old bytes/mode intact.
{
  const rel = 'wiki/read-only.ad'
  seed(rel)
  fs.chmodSync(fileOf(rel), 0o444)
  const p = await startBackend({ ws, port: ++port })
  try {
    const o = await p.read(rel)
    const res = await p.write(rel, o[1], NEW, 'replace')
    r.eq(res[0], 'failed', 'readonly: save failed')
    r.check(/readonly/.test(res[2]), 'readonly: named failure stage', res[2])
    r.eq(fs.readFileSync(fileOf(rel), 'utf8'), OLD, 'readonly: old target intact')
    r.eq(fs.statSync(fileOf(rel)).mode & 0o777, 0o444, 'readonly: mode intact')
    r.eq(tempFiles(path.join(ws, 'wiki')).length, 0, 'readonly: no temp residue')
  } finally {
    fs.chmodSync(fileOf(rel), 0o644)
    await p.stop()
  }
}

// 2. Disk full / sync failure before commit: old target intact, temp cleaned.
for (const [fault, label, stage] of [
  ['disk-full', 'disk full', 'disk-full'],
  ['sync', 'sync', 'sync-failed'],
  ['before-swap', 'before swap', 'replace-before-swap'],
]) {
  const rel = `wiki/${fault}.ad`
  seed(rel)
  const p = await startBackend({ ws, port: ++port, env: { AUTO_JADE_SAVE_FAULT: fault } })
  try {
    const o = await p.read(rel)
    const res = await p.write(rel, o[1], NEW, 'replace')
    r.eq(res[0], 'failed', `${label}: failed status`)
    r.check(res[2].includes(stage), `${label}: named stage ${stage}`, res[2])
    r.eq(fs.readFileSync(fileOf(rel), 'utf8'), OLD, `${label}: old target intact`)
    r.eq(tempFiles(path.join(ws, 'wiki')).length, 0, `${label}: no temp residue`)
  } finally {
    await p.stop()
  }
}

// 3. Post-swap read-back / dir-sync unclear: target is complete new, old
// target backup is retained and named in the unknown result.
for (const [fault, label] of [
  ['readback', 'readback'],
  ['dir-sync', 'directory sync'],
]) {
  const rel = `wiki/${fault}.ad`
  seed(rel)
  let backup = ''
  const p = await startBackend({ ws, port: ++port, env: { AUTO_JADE_SAVE_FAULT: fault } })
  try {
    const o = await p.read(rel)
    const res = await p.write(rel, o[1], NEW, 'replace')
    r.eq(res[0], 'unknown', `${label}: result unknown (not success, not retryable)`)
    r.check(res[2].includes('backup:'), `${label}: recovery clue names backup`, res[2])
    backup = takePath(res[2])
    r.check(backup.length > 0 && fs.existsSync(backup), `${label}: backup path exists`, backup)
    if (backup && fs.existsSync(backup)) {
      r.eq(fs.readFileSync(backup, 'utf8'), OLD, `${label}: backup holds the complete old version`)
      residuals.push({ scenario: label, path: backup })
    }
    r.eq(fs.readFileSync(fileOf(rel), 'utf8'), NEW, `${label}: target is the complete new version`)
  } finally {
    await p.stop()
  }
  // Restart with a normal server and verify the target is stable.
  const p2 = await startBackend({ ws, port: ++port })
  try {
    const rr = await p2.read(rel)
    r.eq(rr[0], 'ok', `${label}: restart reads ok`)
    r.eq(rr[3], NEW, `${label}: restart sees complete new target`)
  } finally {
    await p2.stop()
  }
  if (backup) fs.rmSync(backup, { force: true })
}

// 4. Cleanup failure after a verified save: target new, result saved with an
// explicit cleanup warning and residual path.
{
  const rel = 'wiki/cleanup.ad'
  seed(rel)
  const p = await startBackend({ ws, port: ++port, env: { AUTO_JADE_SAVE_FAULT: 'cleanup' } })
  try {
    const o = await p.read(rel)
    const res = await p.write(rel, o[1], NEW, 'replace')
    r.eq(res[0], 'saved', 'cleanup: target verified and saved')
    r.check(res[2].includes('cleanup-failed:'), 'cleanup: warning names residue', res[2])
    const notePath = /cleanup-failed:\s*(\S+)/.exec(res[2])?.[1] ?? ''
    r.check(notePath.length > 0 && fs.existsSync(notePath), 'cleanup: temp residue exists', notePath)
    if (notePath && fs.existsSync(notePath)) {
      r.eq(fs.readFileSync(notePath, 'utf8'), OLD, 'cleanup: residue holds old backup')
      residuals.push({ scenario: 'cleanup', path: notePath })
      fs.rmSync(notePath, { force: true })
    }
    r.eq(fs.readFileSync(fileOf(rel), 'utf8'), NEW, 'cleanup: target complete new')
  } finally {
    await p.stop()
  }
}

// 5. Terminations at each stage; restart normal server and inspect state.
for (const [fault, label, targetWant, tempWant] of [
  ['abort-after-temp', 'after temp', OLD, NEW],
  ['abort-before-swap', 'before swap', OLD, NEW],
  ['abort-after-swap', 'after swap', NEW, OLD],
]) {
  const rel = `wiki/${fault}.ad`
  seed(rel)
  const p = await startBackend({ ws, port: ++port, env: { AUTO_JADE_SAVE_FAULT: fault } })
  const o = await p.read(rel)
  const pending = p.write(rel, o[1], NEW, 'replace')
  let rejected = false
  try {
    await pending
  } catch {
    rejected = true
  }
  const exit = await p.exited
  r.check(rejected, `${label}: request did not report success`, 'request unexpectedly resolved')
  r.check(exit.signal === 'SIGABRT' || exit.code !== 0, `${label}: process terminated`, JSON.stringify(exit))
  r.eq(fs.readFileSync(fileOf(rel), 'utf8'), targetWant, `${label}: target is complete old or new`)
  const temps = tempFiles(path.join(ws, 'wiki'))
  r.eq(temps.length, 1, `${label}: temp/backup residue present`)
  if (temps.length > 0) {
    const tp = path.join(ws, 'wiki', temps[0])
    r.eq(fs.readFileSync(tp, 'utf8'), tempWant, `${label}: temp residue carries ${tempWant === OLD ? 'old' : 'new'} bytes`)
    residuals.push({ scenario: label, path: tp })
  }
  // Restart normally and verify the recovered target; cleanup temp.
  const p2 = await startBackend({ ws, port: ++port })
  try {
    const rr = await p2.read(rel)
    r.eq(rr[0], 'ok', `${label}: restart reads ok`)
    r.eq(rr[3], targetWant, `${label}: restart sees complete target`)
  } finally {
    await p2.stop()
  }
  for (const t of temps) fs.rmSync(path.join(ws, 'wiki', t), { force: true })
}

// 6. Termination after exclusive create install: complete new file + residue.
{
  const rel = 'wiki/abort-create.ad'
  const p = await startBackend({ ws, port: ++port, env: { AUTO_JADE_SAVE_FAULT: 'abort-after-install' } })
  const pending = p.write(rel, '', NEW, 'create')
  let rejected = false
  try { await pending } catch { rejected = true }
  const exit = await p.exited
  r.check(rejected, 'create abort: request did not report success')
  r.check(exit.signal === 'SIGABRT' || exit.code !== 0, 'create abort: process terminated')
  r.eq(fs.readFileSync(fileOf(rel), 'utf8'), NEW, 'create abort: target is complete new file')
  const temps = tempFiles(path.join(ws, 'wiki')).filter((x) => x.includes('abort-create'))
  r.eq(temps.length, 1, 'create abort: temp link residue present')
  const p2 = await startBackend({ ws, port: ++port })
  try {
    const rr = await p2.read(rel)
    r.eq(rr[0], 'ok', 'create abort: restart reads ok')
    r.eq(rr[3], NEW, 'create abort: restart sees complete new file')
  } finally {
    await p2.stop()
  }
  for (const t of temps) {
    const tp = path.join(ws, 'wiki', t)
    residuals.push({ scenario: 'create abort', path: tp })
    fs.rmSync(tp, { force: true })
  }
}

r.finish({ measures: { residuals }, wallMs: Math.round(t0() - start) })
