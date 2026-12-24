// PLAN-046 · V-01 / AC-01 (backend) — one workspace holds `.md` and `.ad`
// side by side: the catalog, search and name directory list exactly the
// documents (case-insensitive tail extension, original spelling kept); a
// directory named `dir.ad`, a `.ad.bak` file and internal data stay out.
// create_document creates exclusively in the chosen format and never
// overwrites an existing document.
import fs from 'node:fs'
import path from 'node:path'
import { recorder, t0, HERE } from './lib/recorder.mjs'
import { startBackend, makeWorkspace } from './lib/backend.mjs'

const r = recorder('046-v01-backend')
const start = t0()
const files = [
  { rel: 'A.ad', bytes: Buffer.from('---\ntitle: A 自动降\n---\n# A ad\n[[B]]\n') },
  { rel: 'A.md', bytes: Buffer.from('---\ntitle: A 笔记\n---\n# A md\n') },
  { rel: '甲.MD', bytes: Buffer.from('# 甲\n') },
  { rel: 'B.AD', bytes: Buffer.from('# B\n[[甲]] [[A.md]]\n') },
  { rel: 'dir.ad/inner.md', bytes: Buffer.from('# inner\n') },
  { rel: 'x.ad.bak', bytes: Buffer.from('stale backup\n') },
  { rel: 'notes.txt', bytes: Buffer.from('not a document\n') },
  { rel: '.auto-jade/recents.txt', bytes: Buffer.from('A.ad\n') },
  { rel: 'sub/C.ad', bytes: Buffer.from('# C\n[[A]]\n') },
]
const ws = makeWorkspace(path.join(HERE, '.runtime', 'backend-ws-v01'), files)
const port = Number(process.env.AUTO_JADE_046_PORT ?? 9468) + 20
const back = await startBackend({ ws, port })
const A_AD = fs.readFileSync(path.join(ws, 'A.ad'))
const A_MD = fs.readFileSync(path.join(ws, 'A.md'))
try {
  const body = t0()
  // — catalog: name directory, link index and search share one document set
  const names = await back.get('page_names')
  r.eq(names.map((n) => n.path).join('|'), 'dir.ad/inner.md|sub/C.ad|A.ad|A.md|B.AD|甲.MD', 'names: exactly the documents, walk order')
  r.eq(names.map((n) => n.ext).join('|'), 'md|ad|ad|md|ad|md', 'names: ext per document (ASCII case-insensitive tail)')
  r.eq(names.find((n) => n.path === '甲.MD').path, '甲.MD', 'names: original extension spelling kept')
  r.eq(names.find((n) => n.path === 'A.md').dtitle, 'A 笔记', 'names: md frontmatter title is the display name')
  r.eq(names.find((n) => n.path === 'A.ad').dtitle, 'A 自动降', 'names: ad frontmatter title is the display name')

  const links = await back.get('link_index?path=&depth=8')
  r.eq(links.map((p) => p.path).join('|'), 'dir.ad/inner.md|sub/C.ad|A.ad|A.md|B.AD|甲.MD', 'links: same document set as names')
  r.eq(links.find((p) => p.path === 'A.md').links.length, 0, 'links: Markdown page emits no wiki links (literal by default)')
  r.eq(links.find((p) => p.path === 'B.AD').ext, 'ad', 'links: ext field present')
  r.eq(links.find((p) => p.path === 'B.AD').links.find((l) => l.target === '甲').target_path, '甲.MD', 'links: an ad page can point at an md document')

  const hits = await back.post('search_wiki', { query: 'a', limit: 20 })
  r.check(hits.some((h) => h.path === 'A.md'), 'search: the md document is found')
  r.check(hits.some((h) => h.path === 'B.AD'), 'search: the upper-case ad document is found')
  r.check(!hits.some((h) => h.path === 'x.ad.bak'), 'search: .ad.bak is not a document')
  const inner = await back.post('search_wiki', { query: 'inner', limit: 20 })
  r.eq(inner.map((h) => h.path).join('|'), 'dir.ad/inner.md', 'search: a document inside a directory named dir.ad')

  const tree = await back.get('tree?path=&depth=8')
  const flat = []
  const walk = (nodes) => {
    for (const n of nodes) {
      flat.push(`${n.kind}:${n.id}`)
      if (n.children) walk(n.children)
    }
  }
  walk(tree)
  r.check(flat.includes('dir:dir.ad'), 'tree: dir.ad is a directory node')
  r.check(flat.includes('file:dir.ad/inner.md'), 'tree: the document inside dir.ad is a file node')
  r.check(flat.includes('file:x.ad.bak'), 'tree: x.ad.bak is a plain file (kept in the tree, not a document)')
  r.check(!flat.some((f) => f.includes('.auto-jade')), 'tree: internal data directory is hidden')

  // — exclusive create per format
  const snapshot = (rel) => fs.readFileSync(path.join(ws, rel))
  r.eq(await back.post('create_document', { title: '新建', format: 'md' }), '新建.md', 'create md: returns the .md path')
  r.eq(snapshot('新建.md').toString(), '# 新建\n\n', 'create md: template written once')
  r.eq(await back.post('create_document', { title: 'Twin', format: 'ad' }), 'Twin.ad', 'create ad: returns the .ad path')
  r.check(!fs.existsSync(path.join(ws, 'Twin.md')), 'create ad: no implicit .md twin')
  r.check(!fs.existsSync(path.join(ws, '新建.ad')), 'create md: no implicit .ad twin')
  fs.writeFileSync(path.join(ws, '新建.md'), 'user edit\n')
  r.eq(await back.post('create_document', { title: '新建', format: 'md' }), '新建.md', 'create md: existing document returns its path')
  r.eq(snapshot('新建.md').toString(), 'user edit\n', 'create md: existing document is never overwritten')
  r.eq(await back.post('create_document', { title: 'A', format: 'md' }), 'A.md', 'create: A.md exists, returns its path')
  r.eq(Buffer.compare(snapshot('A.md'), A_MD) === 0, true, 'create: A.md bytes unchanged')
  r.eq(await back.post('create_document', { title: 'A', format: 'ad' }), 'A.ad', 'create: A.ad exists, returns its path')
  r.eq(Buffer.compare(snapshot('A.ad'), A_AD) === 0, true, 'create: A.ad bytes unchanged')
  r.eq(await back.post('create_document', { title: 'Bad', format: 'txt' }), '', 'create: unknown format rejected')
  r.check(!fs.existsSync(path.join(ws, 'Bad.txt')), 'create: unknown format writes nothing')
  r.eq(await back.post('create_document', { title: 'a/b', format: 'md' }), 'a-b.md', 'create: path separators are cleaned like create_page')
  r.eq(await back.post('create_page', { title: '旧法' }), '旧法.ad', 'legacy create_page: still creates .ad (old libraries keep working)')
  const before = fs.readdirSync(ws).sort().join('|')
  r.eq(await back.post('create_document', { title: '', format: 'md' }), '', 'create: empty title rejected')
  r.eq(fs.readdirSync(ws).sort().join('|'), before, 'create: empty title leaves the workspace unchanged')

  const wallMs = Math.round(performance.now() - body)
  r.finish({ wallMs, measures: { backend: path.basename(back.bin) } })
} finally {
  await back.stop()
}
