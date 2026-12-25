// PLAN-047 · V-01 / AC-01 (backend) — preview and execution share one plan:
// renaming and moving a document rewrites exactly the listed link addresses
// (byte ranges), keeps examples, escapes, display text, titles and anchors
// byte for byte, and the references resolve again afterwards.
//
//   node tests/default-editor/047/v01-backend.test.mjs
import fs from 'node:fs'
import path from 'node:path'
import { recorder, t0, HERE } from './lib/recorder.mjs'
import { startBackend, makeWorkspace } from './lib/backend.mjs'

const r = recorder('047-v01-backend')
const ws = makeWorkspace(path.join(HERE, '.runtime', 'v01-ws'), [])
const port = Number(process.env.AUTO_JADE_047_PORT ?? 9477) + 10
const back = await startBackend({ ws, port })
const read = (rel) => fs.readFileSync(path.join(ws, rel))
const write = (rel, bytes) => {
  fs.mkdirSync(path.dirname(path.join(ws, rel)), { recursive: true })
  fs.writeFileSync(path.join(ws, rel), bytes)
}
const b = (s) => Buffer.from(s, 'utf8')
const plan = async (bundle) => back.post('lc_plan_b', { bundle })
const impact = async (bundle) => {
  const text = await back.post('lc_impact_b', { bundle })
  return text.split('\n').filter(Boolean).map((l) => l.split('|'))
}
const editsOf = (rows, file) => rows.filter((x) => x[0] === 'E' && x[1] === file).map((x) => ({ start: Number(x[2]), end: Number(x[3]), old: x[4], new: x[5] }))
const applyEdits = (bytes, edits) => {
  let out = Buffer.from(bytes)
  for (const e of [...edits].sort((x, y) => y.start - x.start)) {
    out = Buffer.concat([out.subarray(0, e.start), b(e.new), out.subarray(e.end)])
  }
  return out
}
const run = async (kind, a, bb, c = '') => {
  const bundle = `${kind}|${a}|${bb}|${c}`
  const lp = await plan(bundle)
  const basis = lp.split('|')[2]
  const rc = await back.post('lc_commit_b', { bundle: `${bundle}|${basis}` })
  return { lp, rc, segs: rc.split('|') }
}

try {
  const body = t0()
  // ---- fixture: one target, references of every kind around it
  write('Target.ad', b('---\ntitle: 靶\ntags:\n  - t\naliases:\n  - 别名\n---\n# Target\n\n看 [[Target]] 和 [[Target#要点]]。\n\n| 列 | 链接 |\n| --- | --- |\n| 甲 | [[Target]] |\n\n## 标题里的 [[Target]]\n\n```auto\n示例 [[Target]]\n```\n\n行内代码 `[[Target]]` 不算。\n\n转义 \\[\\[Target\\]\\] 不算。\n\n# 要点\n\n正文。\n'))
  write('Notes.ad', b('---\ntitle: 笔记\n---\n# Notes\n\n链接 [[Target]]、带锚 [[Target#要点]]、别名 [[别名]]、显式 [[Target.ad]]。\n\n```md\n[[Target]]\n```\n\n`[[Target]]` 与 \\[\\[Target\\]\\] 保持原样。\n\n[标准](Target.ad) 和 [带题](<Target.ad> \"题目\")。\n'))
  write('M.md', b('---\ntitle: M\n---\n# M\n\n[甲](Target.ad) [乙](./Target.ad#要点) [丙](Notes.ad "标题")\n\n字面 [[Target]] 不动。\n\n```\n[示例](Target.ad)\n```\n\n`[x](Target.ad)` 不动。\n'))
  write('sub/In.ad', b('# In\n\n[[Target]] 与 [相对](../Target.ad)。\n'))
  write('sub2/Other.ad', b('# Other\n\n无关文档。\n'))
  const before = Object.fromEntries(['Notes.ad', 'M.md', 'sub/In.ad', 'sub2/Other.ad', 'Target.ad'].map((f) => [f, read(f)]))

  // ---- rename: preview lists exact addresses; execution changes exactly those
  const bundleR = 'rename|Target.ad|Renamed|'
  const rowsR = await impact(bundleR)
  r.eq(rowsR[0].slice(0, 2).join('|'), 'S|ok', 'rename: plan is ok')
  r.eq(rowsR.filter((x) => x[0] === 'M').map((x) => x.slice(1).join('>')).join(','), 'Target.ad>Renamed.ad', 'rename: one move pair')
  const editsR = {}
  for (const x of rowsR.filter((x) => x[0] === 'E')) (editsR[x[1]] ??= []).push(x)
  const oldR = editsR['Notes.ad'].map((x) => x[4]).join(' ')
  r.eq(oldR, 'Target Target Target.ad Target.ad Target.ad', 'rename: Notes.ad edits = 3 wikilink addresses + 2 standard-link addresses (alias untouched)')
  const newR = editsR['Notes.ad'].map((x) => x[5]).join(' ')
  r.eq(newR, 'Renamed Renamed Renamed.ad Renamed.ad Renamed.ad', 'rename: display name and anchors are kept; explicit path and standard links follow the new name')
  r.eq(editsR['M.md'].map((x) => `${x[4]}>${x[5]}`).join(' '), 'Target.ad>Renamed.ad ./Target.ad#要点>./Renamed.ad#要点', 'rename: M.md standard links are recomputed, "./" style and anchor kept')
  r.eq(editsR['sub/In.ad'].map((x) => `${x[4]}>${x[5]}`).join(' '), 'Target>Renamed ../Target.ad>../Renamed.ad', 'rename: sub/In.ad wiki + relative link')
  for (const f of Object.keys(editsR)) {
    for (const x of editsR[f]) {
      const at = before[f].subarray(Number(x[2]), Number(x[3]))
      r.eq(at.toString('utf8'), x[4], `rename: preview range of ${f} holds the old address (UTF-8 bytes)`)
    }
  }
  const rcR = await run('rename', 'Target.ad', 'Renamed')
  r.eq(rcR.segs[1], 'ok', 'rename: commit ok')
  r.eq(rcR.segs[3], 'Target.ad>Renamed.ad', 'rename: receipt carries the move')
  r.eq(rcR.segs[4].split('*').sort().join(','), 'M.md,Notes.ad,Renamed.ad,sub/In.ad', 'rename: receipt lists the rewritten files (the moved document rewrote its own links to itself)')
  for (const f of Object.keys(editsR)) {
    r.eq(read(f === 'Target.ad' ? 'Renamed.ad' : f).equals(applyEdits(before[f], editsR[f].map((x) => ({ start: Number(x[2]), end: Number(x[3]), old: x[4], new: x[5] })))), true, `rename: ${f} on disk == preview edits applied to the old bytes`)
  }
  r.eq(read('sub2/Other.ad').equals(before['sub2/Other.ad']), true, 'rename: an unrelated document is byte for byte unchanged')
  r.eq(fs.existsSync(path.join(ws, 'Target.ad')), false, 'rename: the old path is gone')
  r.eq(read('Renamed.ad').toString('utf8').slice(0, 30), before['Target.ad'].toString('utf8').slice(0, 30), 'rename: the moved document keeps its frontmatter')
  r.eq(!read('Renamed.ad').equals(before['Target.ad']), true, 'rename: the moved document\'s own self-links were rewritten too')
  const notesAfter = read('Notes.ad').toString('utf8')
  r.eq(notesAfter.includes('```md\n[[Target]]\n```'), true, 'rename: fenced example unchanged')
  r.eq(notesAfter.includes('`[[Target]]`'), true, 'rename: inline code example unchanged')
  r.eq(notesAfter.includes('\\[\\[Target\\]\\]'), true, 'rename: escaped mention unchanged')
  r.eq(notesAfter.includes('[[别名]]'), true, 'rename: alias link unchanged')
  r.eq(notesAfter.includes('[带题](<Renamed.ad> "题目")'), true, 'rename: title and angle form kept')
  r.eq(notesAfter.includes('[[Renamed#要点]]'), true, 'rename: anchor kept')
  const mAfter = read('M.md').toString('utf8')
  r.eq(mAfter.includes('字面 [[Target]] 不动'), true, 'rename: literal wikilink in Markdown unchanged')
  r.eq(mAfter.includes('[示例](Target.ad)'), true, 'rename: fenced link example in Markdown unchanged')
  r.eq(mAfter.includes('`[x](Target.ad)`'), true, 'rename: inline code link in Markdown unchanged')
  r.eq(mAfter.includes('[丙](Notes.ad "标题")'), true, 'rename: link to an unmoved document untouched')
  const links = await back.get('link_index?path=&depth=8')
  const out = (p) => links.find((n) => n.path === p).links
  r.eq(out('Notes.ad').every((l) => l.exists), true, 'rename: every link of Notes.ad resolves again')
  r.eq(out('M.md').length, 0, 'rename: Markdown keeps literal wikilinks out of the index')

  // ---- move: incoming relative links and the document's own relative links
  const bundleM = 'move|Renamed.ad|sub2|'
  const rowsM = await impact(bundleM)
  const mM = rowsM.filter((x) => x[0] === 'M').map((x) => x.slice(1).join('>')).join(',')
  r.eq(mM, 'Renamed.ad>sub2/Renamed.ad', 'move: one move pair into sub2')
  const em = rowsM.filter((x) => x[0] === 'E').map((x) => `${x[1]}:${x[4]}>${x[5]}`).sort().join(' ')
  r.eq(em, 'M.md:./Renamed.ad#要点>./sub2/Renamed.ad#要点 M.md:Renamed.ad>sub2/Renamed.ad Notes.ad:Renamed.ad>sub2/Renamed.ad Notes.ad:Renamed.ad>sub2/Renamed.ad Notes.ad:Renamed.ad>sub2/Renamed.ad sub/In.ad:../Renamed.ad>../sub2/Renamed.ad', 'move: only path-form addresses change; bare wikilinks and aliases do not')
  const preMove = Object.fromEntries(['M.md', 'Notes.ad', 'sub/In.ad', 'Renamed.ad'].map((f) => [f, read(f)]))
  const rcM = await run('move', 'Renamed.ad', 'sub2')
  r.eq(rcM.segs[1], 'ok', 'move: commit ok')
  for (const f of ['M.md', 'Notes.ad', 'sub/In.ad']) {
    const edits = editsOf(rowsM, f)
    r.eq(read(f).equals(applyEdits(preMove[f], edits)), true, `move: ${f} on disk == preview edits applied`)
  }
  r.eq(read('sub2/Renamed.ad').equals(preMove['Renamed.ad']), true, 'move: the moved document keeps its bytes')
  r.eq(fs.existsSync(path.join(ws, 'Renamed.ad')), false, 'move: the old path is gone')
  const inAfter = read('sub/In.ad').toString('utf8')
  r.eq(inAfter.includes('[[Renamed]] 与 [相对](../sub2/Renamed.ad)。'), true, 'move: bare wikilink stays, relative link is recomputed')

  // ---- the moved document's own relative links follow its new directory
  write('sub2/Renamed.ad', b('# Renamed\n\n[去](Other.ad) [上](../M.md)\n'))
  const rcD = await run('move', 'sub2/Renamed.ad', '')
  const selfAfter = read('Renamed.ad').toString('utf8')
  r.eq(rcD.segs[1], 'ok', 'move back: commit ok')
  r.eq(selfAfter, '# Renamed\n\n[去](sub2/Other.ad) [上](M.md)\n', "move: the document's own relative links are recomputed from its new directory")

  // ---- mention → link: only plain-text mentions, never code, escapes or links
  write('P.ad', b('---\ntitle: P\n---\n# P\n\nRenamed 是一处提及。`Renamed` 在代码里，\\Renamed 被转义。\n\n[文字](Renamed.ad) 的地址和 [[Renamed]] 已是链接。\n\nRENAMED 大小写不同，xRenamed 不是词。\n'))
  const rowsP = await impact('linkify|P.ad|Renamed|')
  r.eq(rowsP.filter((x) => x[0] === 'E').map((x) => `${x[1]}:${x[4]}>${x[5]}`).join(','), 'P.ad:Renamed>[[Renamed]]', 'linkify: exactly one plain-text mention is listed')
  const rcP = await run('linkify', 'P.ad', 'Renamed')
  r.eq(rcP.segs[1], 'ok', 'linkify: commit ok')
  r.eq(read('P.ad').toString('utf8'), '---\ntitle: P\n---\n# P\n\n[[Renamed]] 是一处提及。`Renamed` 在代码里，\\Renamed 被转义。\n\n[文字](Renamed.ad) 的地址和 [[Renamed]] 已是链接。\n\nRENAMED 大小写不同，xRenamed 不是词。\n', 'linkify: only the mention changed; frontmatter, code, escape, link address untouched')

  // ---- uncertain syntax refuses to rewrite
  write('Bad.ad', b('# Bad\n\n[[Renamed]]\n\n```\n未闭合\n'))
  const rowsB = await impact('rename|Renamed.ad|Again|')
  r.eq(rowsB[0].slice(0, 2).join('|'), 'S|reject', 'unclosed fence: plan rejected')
  r.eq(rowsB.some((x) => x[0] === 'P' && x[1].startsWith('syntax:Bad.ad')), true, 'unclosed fence: the problem names the document')
  r.eq((await plan('rename|Renamed.ad|Again|')).split('|')[1], 'reject', 'unclosed fence: lc_plan rejects too')
  r.eq(read('Bad.ad').toString('utf8'), '# Bad\n\n[[Renamed]]\n\n```\n未闭合\n', 'unclosed fence: nothing was written')

  r.finish({ wallMs: Math.round(performance.now() - body) })
} finally {
  await back.stop()
}
