// PLAN-047 · V-02 / AC-02 (backend) — a plan cannot be committed once the
// files it was computed from have changed, uncertain targets are refused
// before anything is written, and every directory-merge choice does exactly
// what its preview listed. The legacy raw endpoints run through the same
// checked path.
//
//   node tests/default-editor/047/v02-backend.test.mjs
import fs from 'node:fs'
import path from 'node:path'
import { recorder, t0, HERE } from './lib/recorder.mjs'
import { startBackend } from './lib/backend.mjs'

const r = recorder('047-v02-backend')
const ws = path.join(HERE, '.runtime', 'v02-ws')
const port = Number(process.env.AUTO_JADE_047_PORT ?? 9477) + 11
let back
const abs = (rel) => path.join(ws, rel)
const read = (rel) => fs.readFileSync(abs(rel))
const exists = (rel) => fs.existsSync(abs(rel))
const write = (rel, text) => {
  fs.mkdirSync(path.dirname(abs(rel)), { recursive: true })
  fs.writeFileSync(abs(rel), Buffer.from(text, 'utf8'))
}
const plan = async (bundle) => back.post('lc_plan_b', { bundle })
const impact = async (bundle) => (await back.post('lc_impact_b', { bundle })).split('\n').filter(Boolean).map((l) => l.split('|'))
const head = (rows) => rows[0].slice(0, 3).join('|')
const commit = async (bundle, basis) => back.post('lc_commit_b', { bundle: `${bundle}|${basis}` })
/** Snapshot every file under the workspace (path → bytes). */
const snapshot = () => {
  const out = {}
  const walk = (dir, rel) => {
    for (const e of fs.readdirSync(abs(dir), { withFileTypes: true })) {
      const crel = rel ? `${rel}/${e.name}` : e.name
      if (e.isDirectory()) walk(crel, crel)
      else out[crel] = read(crel).toString('utf8')
    }
  }
  walk('', '')
  return out
}
const same = (a, b) => JSON.stringify(Object.keys(a).sort()) === JSON.stringify(Object.keys(b).sort()) && Object.keys(a).every((k) => a[k] === b[k])
const fresh = async () => {
  if (back) await back.stop()
  fs.rmSync(ws, { recursive: true, force: true })
  fs.mkdirSync(ws, { recursive: true })
  back = await startBackend({ ws, port })
}
const REF = '---\ntitle: L\n---\n# L\n\n见 [[Topic]] 与 [[Topic#要点]]。\n'

const body = t0()
try {
  // ---- fixture: a referenced document, an unrelated document, two same-stem documents
  await fresh()
  write('Topic.ad', '---\ntitle: 主题\n---\n# Topic\n\n正文 [[Topic]]。\n\n## 要点\n\n内容。\n')
  write('Ref.ad', REF)
  write('sub/Ref.ad', '---\ntitle: S\n---\n# S\n\n[[Topic]]\n')
  write('Unrelated.md', '---\ntitle: U\n---\n# U\n\n不相关内容，字面 [[Topic]]。\n')
  const unrelatedBefore = read('Unrelated.md')
  const basisOf = (lp) => lp.split('|')[2]
  const statusOf = (rc) => rc.split('|')[1]

  // ---- stale: a referencing file changed after the preview → nothing is written
  const bundle = 'rename|Topic.ad|Theme|'
  const lp0 = await plan(bundle)
  r.eq(statusOf(lp0), 'ok', 'stale: the initial plan is ok')
  r.eq(lp0.split('|')[5].split('*').sort().join(','), 'Ref.ad,Topic.ad,sub/Ref.ad', 'stale: the plan lists the referencing files and the self-links; Markdown literals are left alone')
  write('Ref.ad', REF + '预览之后追加的一行。\n')
  const staleSnap = snapshot()
  const rcS = await commit(bundle, basisOf(lp0))
  r.eq(statusOf(rcS), 'stale', 'stale: commit with the old basis is refused as stale')
  r.eq(rcS.split('|')[3], '', 'stale: no move is reported')
  r.eq(same(snapshot(), staleSnap), true, 'stale: the workspace is byte for byte what it was before the commit')
  r.eq(exists('Topic.ad'), true, 'stale: the source is still in place')
  r.eq(exists('Theme.ad'), false, 'stale: the target was not created')
  r.eq(fs.existsSync(abs('.auto-jade/lc')) ? fs.readdirSync(abs('.auto-jade/lc')).length : 0, 0, 'stale: no journal is left behind')
  // the same operation with a fresh plan succeeds and now covers the appended link
  const lp1 = await plan(bundle)
  r.eq(lp1.split('|')[2] !== lp0.split('|')[2], true, 'stale: a fresh plan carries a different basis')
  const rc1 = await commit(bundle, basisOf(lp1))
  r.eq(statusOf(rc1), 'ok', 'stale: the re-planned commit is ok')
  r.eq(read('Ref.ad').toString('utf8'), REF.replace(/\[\[Topic/g, '[[Theme') + '预览之后追加的一行。\n', 'stale: after re-planning the appended line is rewritten too')
  r.eq(read('Unrelated.md').equals(unrelatedBefore), true, 'stale: an unrelated document is untouched')

  // ---- stale: the target itself changed after the preview
  await fresh()
  write('A.ad', '# A\n\n正文。\n')
  write('Link.ad', '# Link\n\n[[A]]\n')
  const lpA = await plan('rename|A.ad|B|')
  write('A.ad', '# A\n\n预览后改过。\n')
  const snapA = snapshot()
  r.eq(statusOf(await commit('rename|A.ad|B|', basisOf(lpA))), 'stale', 'stale target: commit refused')
  r.eq(same(snapshot(), snapA), true, 'stale target: nothing written')

  // ---- ambiguous: two documents share the stem, a bare link cannot be attributed
  await fresh()
  write('a/Topic.ad', '# T1\n')
  write('b/Topic.ad', '# T2\n')
  write('Who.ad', '# Who\n\n[[Topic]]\n')
  const snapAmb = snapshot()
  const rowsAmb = await impact('rename|a/Topic.ad|Renamed|')
  r.eq(rowsAmb[0].slice(0, 2).join('|'), 'S|reject', 'ambiguous: the rename is refused')
  r.eq(rowsAmb.some((x) => x[0] === 'P' && x[1].startsWith('ambiguous-link:Who.ad:Topic')), true, 'ambiguous: the problem names the document and the link')
  r.eq(rowsAmb.some((x) => x[0] === 'E'), false, 'ambiguous: no edit is proposed')
  r.eq(statusOf(await plan('rename|a/Topic.ad|Renamed|')), 'reject', 'ambiguous: lc_plan rejects too')
  // a path-qualified link to the same document stays unambiguous
  write('Who.ad', '# Who\n\n[[a/Topic]]\n')
  const snapQual = snapshot()
  const rowsQual = await impact('rename|a/Topic.ad|Renamed|')
  r.eq(rowsQual[0].slice(0, 2).join('|'), 'S|ok', 'ambiguous: a directory-qualified link is attributed unambiguously')
  r.eq(rowsQual.filter((x) => x[0] === 'E').map((x) => `${x[4]}>${x[5]}`).join(','), 'a/Topic>a/Renamed', 'ambiguous: the qualified address is rewritten')
  r.eq(same(snapshot(), snapQual), true, 'ambiguous: nothing was written by the previews')

  // ---- case: a case-only rename and a case-colliding target are refused
  await fresh()
  write('Topic.ad', '# T\n')
  const snapCase = snapshot()
  r.eq(head(await impact('rename|Topic.ad|topic|')), 'S|reject|case-conflict', 'case: a case-only rename is refused')
  r.eq(head(await impact('rename|Topic.ad|TOPIC|')), 'S|reject|case-conflict', 'case: a case-folding collision with the source is refused')
  write('Other.ad', '# O\n')
  r.eq(head(await impact('rename|Other.ad|TOPIC|')), 'S|reject|case-conflict', 'case: a target that case-folds to an existing name is refused')
  r.eq(head(await impact('rename|Other.ad|Topic|')), 'S|reject|target-exists', 'case: an exactly existing target is refused as target-exists')
  r.eq(head(await impact('rendir|sub|SUB|')), 'S|reject|dir-missing', 'case: directory guards still reject a missing directory')
  fs.mkdirSync(abs('Sub'))
  write('Sub/X.ad', '# X\n')
  r.eq(head(await impact('rendir|Sub|sub|')), 'S|reject|case-conflict', 'case: a case-only directory rename is refused')
  r.eq(same(snapshot(), { ...snapCase, 'Other.ad': '# O\n', 'Sub/X.ad': '# X\n' }), true, 'case: no refused operation wrote anything')

  // ---- movedir: the directory becomes a child of the new parent; when that
  // child already exists the three merge choices each match their preview
  const mkMerge = async () => {
    await fresh()
    write('src/A.ad', '# 源 A\n\n[[B]]\n')
    write('src/B.ad', '# 源 B\n')
    write('src/inner/C.ad', '# 源 C\n')
    write('dst/src/A.ad', '# 目标 A\n')
    write('dst/Keep.ad', '# 保留\n\n[[B]]\n')
    write('Outside.ad', '# 外\n\n[[B]]\n')
  }
  const inTrash = (stem) => exists('.trash') && Object.keys(snapshot()).some((k) => k.startsWith('.trash/') && path.basename(k).startsWith(stem) && k.endsWith('.ad'))
  await mkMerge()
  const snapReq = snapshot()
  const rowsReq = await impact('movedir|src|dst|')
  r.eq(head(rowsReq), 'S|reject|choice-required', 'movedir: without a choice the merge is refused')
  r.eq(same(snapshot(), snapReq), true, 'movedir: the refusal wrote nothing')
  r.eq(await back.post('move_dir', { path: 'src', new_parent: 'dst', merge: true, strategy: '' }), '', 'movedir: the legacy endpoint no longer merges on a bare flag')

  await mkMerge()
  const rowsSkip = await impact('movedir|src|dst|skip')
  const lpSkip = await plan('movedir|src|dst|skip')
  r.eq(rowsSkip[0].slice(0, 2).join('|'), 'S|ok', 'movedir skip: plan ok')
  r.eq(rowsSkip.filter((x) => x[0] === 'M').map((x) => `${x[1]}>${x[2]}`).sort().join(','), 'src/B.ad>dst/src/B.ad,src/inner/C.ad>dst/src/inner/C.ad', 'movedir skip: the non-colliding files move')
  r.eq(rowsSkip.filter((x) => x[0] === 'D').map((x) => x[1]).join(','), 'src/A.ad', 'movedir skip: the colliding source goes to the trash')
  r.eq(statusOf(await commit('movedir|src|dst|skip', basisOf(lpSkip))), 'ok', 'movedir skip: commit ok')
  r.eq(read('dst/src/A.ad').toString('utf8'), '# 目标 A\n', 'movedir skip: the existing destination file is kept')
  r.eq(read('dst/src/B.ad').toString('utf8'), '# 源 B\n', 'movedir skip: a non-colliding file moved in')
  r.eq(exists('dst/src/inner/C.ad'), true, 'movedir skip: nested files follow')
  r.eq(exists('src'), false, 'movedir skip: the emptied source directory is removed')
  r.eq(inTrash('A'), true, 'movedir skip: the skipped source copy is in the trash')
  r.eq(read('dst/Keep.ad').toString('utf8'), '# 保留\n\n[[B]]\n', 'movedir skip: a document whose link still resolves is untouched')
  r.eq(read('Outside.ad').toString('utf8'), '# 外\n\n[[B]]\n', 'movedir skip: a bare link that stays unique is left alone')

  await mkMerge()
  const rowsOver = await impact('movedir|src|dst|overwrite')
  const lpOver = await plan('movedir|src|dst|overwrite')
  r.eq(rowsOver.filter((x) => x[0] === 'M').map((x) => `${x[1]}>${x[2]}`).sort().join(','), 'src/A.ad>dst/src/A.ad,src/B.ad>dst/src/B.ad,src/inner/C.ad>dst/src/inner/C.ad', 'movedir overwrite: every source file moves')
  r.eq(rowsOver.filter((x) => x[0] === 'D').map((x) => x[1]).join(','), 'dst/src/A.ad', 'movedir overwrite: the destination file goes to the trash')
  r.eq(statusOf(await commit('movedir|src|dst|overwrite', basisOf(lpOver))), 'ok', 'movedir overwrite: commit ok')
  r.eq(read('dst/src/A.ad').toString('utf8'), '# 源 A\n\n[[B]]\n', 'movedir overwrite: the source file replaced the destination file')
  r.eq(inTrash('A'), true, 'movedir overwrite: the overwritten destination copy is in the trash')

  await mkMerge()
  const rowsBoth = await impact('movedir|src|dst|both')
  const lpBoth = await plan('movedir|src|dst|both')
  r.eq(rowsBoth.filter((x) => x[0] === 'M').map((x) => `${x[1]}>${x[2]}`).sort().join(','), 'src/A.ad>dst/src/A--1.ad,src/B.ad>dst/src/B.ad,src/inner/C.ad>dst/src/inner/C.ad', 'movedir both: the colliding source is renamed aside')
  r.eq(rowsBoth.filter((x) => x[0] === 'D').length, 0, 'movedir both: nothing goes to the trash')
  r.eq(statusOf(await commit('movedir|src|dst|both', basisOf(lpBoth))), 'ok', 'movedir both: commit ok')
  r.eq(read('dst/src/A.ad').toString('utf8'), '# 目标 A\n', 'movedir both: the destination file is kept')
  r.eq(read('dst/src/A--1.ad').toString('utf8'), '# 源 A\n\n[[B]]\n', 'movedir both: the source copy is kept beside it')
  r.eq(exists('.trash'), false, 'movedir both: the trash is not used')
  r.eq(head(await impact('movedir|dst|dst/src|')), 'S|reject|into-self', 'movedir: moving a directory into its own subtree is refused')

  // ---- a bare link that already names both colliding files cannot be attributed → blocked
  await fresh()
  write('src/A.ad', '# 源 A\n')
  write('dst/src/A.ad', '# 目标 A\n')
  write('Amb.ad', '# Amb\n\n[[A]]\n')
  const snapBothAmb = snapshot()
  const rowsBothAmb = await impact('movedir|src|dst|both')
  r.eq(head(rowsBothAmb), 'S|reject|link-problem', 'movedir both: a link naming both colliding files blocks the merge')
  r.eq(rowsBothAmb.some((x) => x[0] === 'P' && x[1].startsWith('ambiguous-link:Amb.ad:A')), true, 'movedir both: the problem names the link')
  r.eq(same(snapshot(), snapBothAmb), true, 'movedir both: the refusal wrote nothing')

  r.eq(statusOf(await plan('movedir|src|dst|maybe')), 'reject', 'movedir: an unknown choice is refused')

  // ---- directory rename: links keep resolving, relative links are recomputed
  await fresh()
  write('d1/P.ad', '# P\n\n[去](../d2/Q.ad)\n')
  write('d2/Q.ad', '# Q\n\n[来](../d1/P.ad)\n')
  const rowsRd = await impact('rendir|d1|d1renamed|')
  r.eq(rowsRd.filter((x) => x[0] === 'M').map((x) => `${x[1]}>${x[2]}`).join(','), 'd1/P.ad>d1renamed/P.ad', 'rendir: the document moves under the renamed directory')
  r.eq(rowsRd.filter((x) => x[0] === 'E').map((x) => `${x[1]}:${x[4]}>${x[5]}`).join(','), 'd2/Q.ad:../d1/P.ad>../d1renamed/P.ad', 'rendir: the incoming relative link is recomputed')
  const lpRd = await plan('rendir|d1|d1renamed|')
  r.eq(statusOf(await commit('rendir|d1|d1renamed|', basisOf(lpRd))), 'ok', 'rendir: commit ok')
  r.eq(read('d1renamed/P.ad').toString('utf8'), '# P\n\n[去](../d2/Q.ad)\n', 'rendir: the document itself is unchanged')
  r.eq(exists('d1'), false, 'rendir: the old directory is removed')

  // ---- non-document files in a directory stop the whole operation
  await fresh()
  write('mix/A.ad', '# A\n')
  write('mix/notes.txt', '不是文档\n')
  const snapMix = snapshot()
  r.eq(head(await impact('deldir|mix||')), 'S|reject|non-document-in-dir', 'deldir: a directory with a non-document file is refused')
  r.eq(head(await impact('rendir|mix|mix2|')), 'S|reject|non-document-in-dir', 'rendir: a directory with a non-document file is refused')
  r.eq(same(snapshot(), snapMix), true, 'mixed directory: nothing written')

  // ---- legacy raw endpoints run through the checked path
  await fresh()
  write('Old.ad', '# Old\n\n自链 [[Old]]。\n')
  write('Use.ad', '# Use\n\n[[Old]] `[[Old]]`\n')
  r.eq(await back.post('rename_page', { old_path: 'Old.ad', new_name: 'New' }), 'New.ad', 'raw rename: returns the new path')
  r.eq(exists('Old.ad'), false, 'raw rename: the old path is gone')
  r.eq(read('New.ad').toString('utf8'), '# Old\n\n自链 [[New]]。\n', 'raw rename: the self link follows the new name; the heading text is not touched')
  r.eq(read('Use.ad').toString('utf8'), '# Use\n\n[[New]] `[[Old]]`\n', 'raw rename: links are rewritten, inline code is not')
  r.eq(await back.post('rename_page', { old_path: 'New.ad', new_name: 'new' }), '', 'raw rename: a case-only rename is refused')
  r.eq(await back.post('rename_page', { old_path: 'Missing.ad', new_name: 'X' }), '', 'raw rename: a missing source is refused')
  write('Dup.ad', '# Dup\n')
  r.eq(await back.post('rename_page', { old_path: 'Dup.ad', new_name: 'Use' }), '', 'raw rename: an existing target is refused')
  r.eq(read('Dup.ad').toString('utf8'), '# Dup\n', 'raw rename: the refused rename left the source in place')
  fs.mkdirSync(abs('box'))
  r.eq(await back.post('move_page', { path: 'Dup.ad', dir: 'box' }), 'box/Dup.ad', 'raw move: returns the new path')
  r.eq(await back.post('delete_page', { path: 'box/Dup.ad' }), 'box/Dup.ad', 'raw delete: returns the trashed path')
  r.eq(exists('box/Dup.ad'), false, 'raw delete: the file left the tree')
  const trashed = fs.readdirSync(abs('.trash/box'))
  r.eq(trashed.length, 1, 'raw delete: one entry under .trash/box')
  const entry = `.trash/box/${trashed[0]}`
  r.eq(await back.post('trash_restore', { entry }), 'box/Dup.ad', 'raw restore: returns the restored path')
  r.eq(read('box/Dup.ad').toString('utf8'), '# Dup\n', 'raw restore: the content is back')
  r.eq(await back.post('trash_purge', {}), 'ok', 'raw purge: ok')
  r.eq(exists('.trash'), false, 'raw purge: the trash is gone')

  r.finish({ wallMs: Math.round(performance.now() - body) })
} finally {
  await back?.stop()
}
