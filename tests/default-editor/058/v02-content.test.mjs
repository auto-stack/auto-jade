// PLAN-058 V-02 / AC-02 — exact saved-body matching, first-hit selection,
// scalar-bounded snippets, UTF-8 half-open ranges including BOM/YAML/CRLF,
// non-BMP boundaries, metadata exclusion, stable byte order and truncation.
import fs from 'node:fs'
import path from 'node:path'
import { recorder, t0, REPO } from './lib/recorder.mjs'
import { launchCase, policyFor, grant, lookup, locatorFields } from './lib/service.mjs'

const r = recorder('058-v02-content')
const start = t0()
const h = await launchCase('v02-content')

function bodyOfRaw(buf) {
  let text = buf.toString('utf8')
  let bom = 0
  if (text.startsWith('\uFEFF')) { bom = 3; text = text.slice(1) }
  if (text.startsWith('---\n') || text.startsWith('---\r\n')) {
    for (const marker of ['\n---\n', '\n---\r\n']) {
      const i = text.indexOf(marker)
      if (i >= 0) return text.slice(i + marker.length)
    }
    return ''
  }
  return text
}

function expectedSnippet(body, query) {
  const chars = Array.from(body)
  const qs = Array.from(query)
  let hit = -1
  for (let i = 0; i + qs.length <= chars.length; i++) {
    if (qs.every((c, j) => chars[i + j] === c)) { hit = i; break }
  }
  if (hit < 0) return null
  return chars.slice(Math.max(0, hit - 16), hit).join('') + query + chars.slice(hit + qs.length, hit + qs.length + 16).join('')
}

try {
  const extra = {
    edge: 'wiki/058-边缘.ad',
    caseDoc: 'wiki/058-大小写.ad',
    meta: 'wiki/058-仅元数据.ad',
    empty: 'wiki/058-空页.ad',
    bad: 'wiki/058-坏.ad',
    bom: 'wiki/058-BOM无头.ad',
    sameA: 'wiki/058-同名甲/同名.ad',
    sameB: 'wiki/058-同名乙/同名.ad',
  }
  const edgeText = '\uFEFF---\r\ntitle: 边缘\r\n---\r\n𠀀前文 Needle 后文😀\r\n'
  fs.writeFileSync(path.join(h.A, extra.edge), edgeText, 'utf8')
  fs.writeFileSync(path.join(h.A, extra.caseDoc), '---\ntitle: 专属标题词\naliases: [专属标题词]\n---\n# 词样例\nAlpha alpha ALPHA\n')
  fs.writeFileSync(path.join(h.A, extra.meta), '---\ntitle: 元数据专属\naliases: [元数据专属]\n---\n# 正文\n这里没有那个词\n')
  fs.writeFileSync(path.join(h.A, extra.empty), '')
  fs.writeFileSync(path.join(h.A, extra.bad), Buffer.from([0xff, 0xfe, 0x23, 0x00, 0xbd, 0x90]))
  fs.writeFileSync(path.join(h.A, extra.bom), '\uFEFF前文 BoM词 后文', 'utf8')
  fs.mkdirSync(path.dirname(path.join(h.A, extra.sameA)), { recursive: true })
  fs.mkdirSync(path.dirname(path.join(h.A, extra.sameB)), { recursive: true })
  fs.writeFileSync(path.join(h.A, extra.sameA), '# 同名\n共同词\n')
  fs.writeFileSync(path.join(h.A, extra.sameB), '# 同名\n共同词\n')
  fs.mkdirSync(path.join(h.A, 'wiki', '058-排序'), { recursive: true })
  const sortNames = ['😀.ad', '.ad']
  fs.writeFileSync(path.join(h.A, 'wiki', '058-排序', sortNames[0]), '# 非BMP\n排序词\n', 'utf8')
  fs.writeFileSync(path.join(h.A, 'wiki', '058-排序', sortNames[1]), '# 私用区\n排序词\n', 'utf8')
  for (let i = 1; i <= 11; i++) {
    const name = `wiki/058-多命中/${String(i).padStart(2, '0')}.ad`
    fs.mkdirSync(path.dirname(path.join(h.A, name)), { recursive: true })
    fs.writeFileSync(path.join(h.A, name), `# 多命中 ${i}\n限定命中\n`, 'utf8')
  }
  const docs = [
    'wiki/子目录/嵌套页.ad', 'wiki/欢迎.ad', extra.edge, extra.caseDoc,
    extra.meta, extra.empty, extra.bad, extra.bom, extra.sameA, extra.sameB,
    'wiki/058-排序/😀.ad', 'wiki/058-排序/.ad',
    ...Array.from({ length: 11 }, (_, i) => `wiki/058-多命中/${String(i + 1).padStart(2, '0')}.ad`),
  ]
  h.writePolicy(policyFor(h.A, h.B, [grant('cred-content', 'alice', 'app-content', 'lib-A', docs)]))

  // Three fixed sample hits from the contract, each checked against the
  // untouched Git bytes rather than a provider-derived expectation.
  const sample = path.join(REPO, 'docs/releases/v0.1.0-rc/sample-workspace')
  const fixed = [
    ['深度导航', '嵌套页', 'wiki/子目录/嵌套页.ad', 'r-fixed-1'],
    ['产品手册即示例库', '欢迎', 'wiki/欢迎.ad', 'r-fixed-2'],
    ['保存', '欢迎', 'wiki/欢迎.ad', 'r-fixed-3'],
  ]
  for (const [q, title, rel, rid] of fixed) {
    const buf = fs.readFileSync(path.join(sample, rel))
    const body = bodyOfRaw(buf)
    const startByte = buf.indexOf(Buffer.from(q, 'utf8'))
    const endByte = startByte + Buffer.byteLength(q, 'utf8')
    const res = await lookup(h, 'cred-content', q, rid)
    const item = res.json?.items?.[0]
    r.eq(res.json?.status, 'ok', `${q}: fixed sample hit`)
    r.eq(item?.title, title, `${q}: title from page stem`)
    const lf = locatorFields(item?.source?.locator)
    r.eq(lf.start, startByte, `${q}: locator start is the independent file byte offset`)
    r.eq(lf.end, endByte, `${q}: locator end is the independent exclusive byte offset`)
    r.eq(Buffer.compare(buf.subarray(startByte, endByte), Buffer.from(q, 'utf8')), 0, `${q}: original bytes at range equal query bytes`)
    r.eq(item?.snippet, expectedSnippet(body, q), `${q}: snippet equals the bounded scalar-context oracle`)
    r.eq(item?.item_id, lf.item_id, `${q}: item id is bound into the opaque locator`)
    r.check(lf.signature?.length > 0, `${q}: locator carries an integrity tag`)
  }
  const save = await lookup(h, 'cred-content', '保存', 'r-save-first')
  const saveLf = locatorFields(save.json.items[0].source.locator)
  r.eq(`${saveLf.start},${saveLf.end}`, '363,369', '保存: first occurrence is line 17 [363,369), not line 26')
  r.check(save.json.items[0].snippet.startsWith('始]] 出发，三分钟跑通「输入—保存—重开」。'), '保存: bounded snippet begins at its real context')
  r.check(save.json.items[0].snippet.endsWith('想认识界面：读 '), '保存: bounded snippet ends at real context (no ellipsis)')

  // BOM + CRLF + YAML + a non-BMP character before the hit.
  const edgeBuf = fs.readFileSync(path.join(h.A, extra.edge))
  const edgeRes = await lookup(h, 'cred-content', 'Needle', 'r-edge')
  const edgeItem = edgeRes.json?.items?.[0]
  const edgeLf = locatorFields(edgeItem?.source?.locator)
  r.eq(edgeRes.json?.status, 'ok', 'BOM/CRLF/non-BMP edge page matches')
  r.eq(edgeItem?.title, '058-边缘', 'edge page title')
  r.eq(edgeLf.start, edgeBuf.indexOf(Buffer.from('Needle')), 'BOM/YAML/CRLF widths are included before the hit')
  r.eq(edgeLf.end - edgeLf.start, 6, 'ASCII query has a 6-byte range at a non-BMP-prefixed location')
  r.eq(Buffer.compare(edgeBuf.subarray(edgeLf.start, edgeLf.end), Buffer.from('Needle')), 0, 'edge range slices to the exact saved bytes')
  r.eq(edgeItem?.snippet, expectedSnippet(bodyOfRaw(edgeBuf), 'Needle'), 'edge snippet keeps the non-BMP scalar boundary and CRLF')
  r.check(edgeItem?.snippet.includes('𠀀'), 'edge snippet retains the 4-byte scalar')

  const bomBuf = fs.readFileSync(path.join(h.A, extra.bom))
  const bomRes = await lookup(h, 'cred-content', 'BoM词', 'r-bom')
  const bomLf = locatorFields(bomRes.json?.items?.[0]?.source?.locator)
  r.eq(bomRes.json?.status, 'ok', 'BOM-only body page matches')
  r.eq(bomLf.start, bomBuf.indexOf(Buffer.from('BoM词')), 'leading BOM is included in the absolute byte range')
  r.eq(Buffer.compare(bomBuf.subarray(bomLf.start, bomLf.end), Buffer.from('BoM词')), 0, 'BOM page slice equals the UTF-8 query')
  r.eq(bomRes.json?.items?.[0]?.snippet, expectedSnippet(bodyOfRaw(bomBuf), 'BoM词'), 'BOM snippet uses body context without exposing BOM')

  // Case-sensitive literal matching.
  for (const q of ['alpha', 'ALPHA']) {
    const res = await lookup(h, 'cred-content', q, `r-case-${q}`)
    r.eq(res.json?.status, 'ok', `case ${q}: exact case exists`)
    r.eq(res.json?.items?.[0]?.snippet?.includes(q), true, `case ${q}: snippet has the exact query`)
  }
  r.eq((await lookup(h, 'cred-content', 'aLpHa', 'r-case-no')).json?.status, 'not_found', 'mixed case is not folded')

  // Metadata/title/alias/path-only matches never produce a body hit.
  r.eq((await lookup(h, 'cred-content', '元数据专属', 'r-meta')).json?.status, 'not_found', 'YAML title/alias-only match is excluded')
  r.eq((await lookup(h, 'cred-content', '058-仅元数据', 'r-meta-path')).json?.status, 'not_found', 'path-only match is excluded')
  r.eq((await lookup(h, 'cred-content', '专属标题词', 'r-title-only')).json?.status, 'not_found', 'frontmatter title-only match is excluded')
  r.eq((await lookup(h, 'cred-content', '空页词', 'r-empty')).json?.status, 'not_found', 'empty page has no reference')
  r.eq((await lookup(h, 'cred-content', '坏', 'r-bad')).json?.status, 'not_found', 'undecodable page does not crash or yield a reference')

  // Two same-titled pages remain two different instances.
  const same = await lookup(h, 'cred-content', '共同词', 'r-same')
  r.eq(same.json?.status, 'ok', 'same-title pages are both searchable')
  r.eq(same.json?.items?.length, 2, 'both same-title pages yield one hit each')
  r.eq(same.json.items.map((x) => x.title).join(','), '同名,同名', 'both results share the visible title')
  r.check(same.json.items[0].source.resource_id !== same.json.items[1].source.resource_id, 'same-title pages have distinct opaque instance ids')
  r.check(same.json.items[0].source.locator !== same.json.items[1].source.locator, 'same-title pages have distinct locators')

  // UTF-8 byte order, including a non-BMP vs private-use pair whose JS
  // default UTF-16 ordering would be opposite.
  const sorted = await lookup(h, 'cred-content', '排序词', 'r-sort')
  const relOrder = ['wiki/058-排序/.ad', 'wiki/058-排序/😀.ad'].sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)))
  const wantTitles = relOrder.map((p) => path.basename(p, '.ad'))
  r.eq(sorted.json?.items?.map((x) => x.title).join(','), wantTitles.join(','), 'results follow normalized relative-path UTF-8 byte order')
  r.eq(sorted.json?.items?.[0]?.title, '', 'UTF-8 order places U+E000 before U+1F600')

  // More than ten authorized matches: ten visible hits, stable order, true
  // truncation. Unauthorized filtering already happened before this count.
  const many = await lookup(h, 'cred-content', '限定命中', 'r-many')
  r.eq(many.json?.status, 'ok', 'eleven authorized hits produce a result')
  r.eq(many.json?.items?.length, 10, 'eleven authorized hits are capped at ten')
  r.eq(many.json?.truncated, true, 'truncation is reported when an eleventh authorized hit exists')
  r.eq(many.json?.items?.map((x) => x.title).join(','), '01,02,03,04,05,06,07,08,09,10', 'first ten are stable relative-path order')
  r.check(new Set(many.json.items.map((x) => x.item_id)).size === 10, 'item ids are unique within the response')
  const many2 = await lookup(h, 'cred-content', '限定命中', 'r-many-2')
  r.eq(JSON.stringify(many.json.items), JSON.stringify(many2.json.items), 'repeated query returns identical items and locators')
} finally {
  await h.stop()
}
r.finish({ wallMs: Math.round(t0() - start) })
