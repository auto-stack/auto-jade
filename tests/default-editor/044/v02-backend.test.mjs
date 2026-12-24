// PLAN-044 · V-02 / AC-02 (generated Rust backend) — external changes to the
// same length (with restored mtime), deletion, same-name replacement and a
// write inserted after the last pre-commit check are reported as conflicts;
// external bytes are preserved and the conditional replace path is unreachable.
import fs from 'node:fs'
import path from 'node:path'
import { recorder, t0 } from './lib/recorder.mjs'
import { startBackend, makeWorkspace, tempFiles, waitFor } from './lib/backend.mjs'

const r = recorder('044-v02-backend')
const start = t0()
const ws = makeWorkspace(path.resolve('tests/default-editor/044/.runtime/v02-ws'))
const fileOf = (rel) => path.join(ws, rel)
const seed = (rel, text) => {
  fs.writeFileSync(fileOf(rel), text)
  return text
}

let p = await startBackend({ ws, port: Number(process.env.AUTO_JADE_044_PORT ?? 9442) })
try {
  // 1. Same length, mtime restored: size/mtime alone cannot hide the change.
  const rel1 = 'wiki/same-len.ad'
  const oldText = seed(rel1, 'alpha\nbeta\n')
  const opened = await p.read(rel1)
  r.eq(opened[0], 'ok', 'same length: opened')
  const st = fs.statSync(fileOf(rel1))
  const external = 'ALPHA\nBETA\n'
  r.eq(external.length, oldText.length, 'same length: external text is the same byte length')
  fs.writeFileSync(fileOf(rel1), external)
  fs.utimesSync(fileOf(rel1), st.atime, st.mtime)
  const st2 = fs.statSync(fileOf(rel1))
  r.eq(st2.size, st.size, 'same length: size unchanged')
  r.eq(Math.round(st2.mtimeMs), Math.round(st.mtimeMs), 'same length: mtime restored')
  const c1 = await p.write(rel1, opened[1], 'my local version\n', 'replace')
  r.eq(c1[0], 'conflict', 'same length: conflict reported')
  r.check(c1[1].length > 0 && c1[1] !== opened[1], 'same length: conflict carries the new external version', c1[1])
  r.eq(c1[3], external, 'same length: conflict shows the external source for comparison')
  r.eq(fs.readFileSync(fileOf(rel1), 'utf8'), external, 'same length: external bytes never overwritten')
  r.eq(tempFiles(path.join(ws, 'wiki')).length, 0, 'same length: no temp residue')

  // 2. Deletion between read and save.
  const rel2 = 'wiki/deleted.ad'
  seed(rel2, 'will be deleted\n')
  const o2 = await p.read(rel2)
  fs.unlinkSync(fileOf(rel2))
  const c2 = await p.write(rel2, o2[1], 'local\n', 'replace')
  r.eq(c2[0], 'missing', 'deleted: reported missing')
  r.check(!fs.existsSync(fileOf(rel2)), 'deleted: save did not recreate silently')
  r.eq(tempFiles(path.join(ws, 'wiki')).length, 0, 'deleted: no temp residue')

  // 3. Same-name replacement (new inode, even with same bytes/mtime).
  const rel3 = 'wiki/replaced.ad'
  seed(rel3, 'same bytes\n')
  const o3 = await p.read(rel3)
  const st3 = fs.statSync(fileOf(rel3))
  const tmpExt = fileOf('wiki/.external-tmp')
  fs.writeFileSync(tmpExt, 'same bytes\n')
  fs.utimesSync(tmpExt, st3.atime, st3.mtime)
  fs.renameSync(tmpExt, fileOf(rel3))
  const st3b = fs.statSync(fileOf(rel3))
  r.check(st3b.ino !== st3.ino, 'replacement: external replacement changed identity')
  const c3 = await p.write(rel3, o3[1], 'local replacement\n', 'replace')
  r.eq(c3[0], 'conflict', 'replacement: same-name replacement is a conflict')
  r.eq(fs.readFileSync(fileOf(rel3), 'utf8'), 'same bytes\n', 'replacement: external file preserved')
  r.check(!fs.existsSync(tmpExt), 'replacement: external temp consumed by rename')

  // 4. Save As / copy path only uses exclusive create.
  const copyRel = 'wiki/copy-ok.ad'
  const c4 = await p.write(copyRel, '', 'local replacement\n', 'create')
  r.eq(c4[0], 'saved', 'copy: exclusive create saved')
  r.eq(fs.readFileSync(fileOf(copyRel), 'utf8'), 'local replacement\n', 'copy: new file has local bytes')
  r.eq(fs.readFileSync(fileOf(rel3), 'utf8'), 'same bytes\n', 'copy: original external file stays')
  const c5 = await p.write(copyRel, '', 'overwrite attempt', 'create')
  r.eq(c5[0], 'exists', 'copy: existing copy target refused')
  r.eq(fs.readFileSync(fileOf(copyRel), 'utf8'), 'local replacement\n', 'copy: existing copy untouched')
} finally {
  await p.stop()
}

// 5. External write inserted after the last pre-commit version check.  The
// backend pauses between the check and RENAME_EXCHANGE so the test can land
// the write in that exact window; the swapped-out file exposes the race and
// the swap is rolled back to preserve the external bytes.
{
  const rel = 'wiki/race.ad'
  seed(rel, 'base\n')
  p = await startBackend({
    ws,
    port: Number(process.env.AUTO_JADE_044_PORT ?? 9442) + 100,
    env: { AUTO_JADE_SAVE_PAUSE_BEFORE_SWAP_MS: '700' },
  })
  try {
    const opened = await p.read(rel)
    r.eq(opened[0], 'ok', 'race: opened')
    const pending = p.write(rel, opened[1], 'local\n', 'replace')
    const staged = await waitFor(() => tempFiles(path.join(ws, 'wiki')).length > 0, 1500)
    r.check(staged, 'race: temp was staged before the pause')
    await new Promise((x) => setTimeout(x, 150))
    fs.writeFileSync(fileOf(rel), 'external during window\n')
    let res
    try {
      res = await pending
    } catch (e) {
      r.check(false, 'race: request should answer a conflict, not fail', e.message)
    }
    r.eq(res?.[0], 'conflict', 'race: conflict reported after swap detection')
    r.eq(res?.[3], 'external during window\n', 'race: response carries external text')
    r.eq(fs.readFileSync(fileOf(rel), 'utf8'), 'external during window\n', 'race: external bytes preserved')
    r.eq(tempFiles(path.join(ws, 'wiki')).length, 0, 'race: our new temp was cleaned after rollback')
  } finally {
    await p.stop()
  }
}

r.finish({ wallMs: Math.round(t0() - start) })
