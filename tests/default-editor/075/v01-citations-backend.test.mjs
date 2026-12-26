// tests/default-editor/075/v01-citations-backend.test.mjs
// V-01/AC-01: Generated Rust HTTP backend verification for PLAN-075 AutoCite:
//   1. GET /api/citations_index:
//      - Pure read-only (ZERO disk writes verified via snapshotDir)
//      - Parses BibTeX (@InProceedings, @ARTICLE, @Book, @misc, case-insensitive) with nested braces
//        {Auto{Jade}}, "..." values, multi-line fields, unquoted numeric years, trailing commas,
//        % line comments, @comment/@preamble
//      - Parses CSL-JSON (*.csl.json) arrays
//      - Parses YAML Frontmatter literature notes (attaching note_path + synthesizing note-only entry)
//      - Isolates malformed/truncated .bib and .csl.json in parse_warnings[] without crashing or dropping valid entries
//      - Scans .md/.ad for [@citekey] and multi-citations [@k1; @k2, p. 42] with exact line & byte_start,
//        strictly skipping BOM+CRLF YAML Frontmatter, multi-length fenced code blocks (``` / ~~~~),
//        single/multi-backtick inline code, emails user@host.com, [a@b], and [[@wikilink]]
//      - Skips dotdirs (.hidden), symlinks escaping workspace, and non-UTF-8 files
//   2. POST /api/citation_add_bib:
//      - Validates citekey, entry_type allowlist, non-empty title, safe bib_path (rejects traversal/dotdir/symlink)
//      - Rejects workspace-wide duplicate citekey (status="duplicate", ZERO writes)
//      - Creates missing .bib via PLAN-044 create (O_EXCL)
//      - On existing .bib: rejects missing/stale expected_version (status="conflict", ZERO writes);
//        matching expected_version atomically appends preserving all existing bytes (incl. BOM/CRLF/comments) 100% verbatim
//      - Sanitizes control chars & unbalanced braces so appended entry parses back cleanly
//   3. POST /api/citation_create_note:
//      - Validates citekey & canonical non-symlink folder (rejects traversal/symlink, ZERO writes)
//      - Exclusively creates <folder>/<safe_citekey>.ad with structured YAML Frontmatter
//      - Re-calling on existing note returns status="exists" with ZERO overwrite
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { recorder, sha256, snapshotDir, t0 } from './lib/recorder.mjs'
import { startBackendOnly } from './lib/session.mjs'

const CASE_ID = '075-v01-citations-backend'
const r = recorder(CASE_ID)

async function getJson(baseUrl, route) {
  const res = await fetch(`${baseUrl}${route}`, { method: 'GET' })
  const txt = await res.text()
  let parsed = JSON.parse(txt)
  if (typeof parsed === 'string') parsed = JSON.parse(parsed)
  return parsed
}

async function postJson(baseUrl, route, body) {
  const res = await fetch(`${baseUrl}${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const txt = await res.text()
  let parsed = JSON.parse(txt)
  if (typeof parsed === 'string') parsed = JSON.parse(parsed)
  return parsed
}

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jade075-v01-'))
const ws = path.join(tmpRoot, 'ws')
const outsideBib = path.join(tmpRoot, 'outside.bib')
const outsideDir = path.join(tmpRoot, 'outside-dir')

fs.mkdirSync(path.join(ws, 'notes'), { recursive: true })
fs.mkdirSync(path.join(ws, 'literature'), { recursive: true })
fs.mkdirSync(path.join(ws, '.hidden'), { recursive: true })
fs.mkdirSync(outsideDir, { recursive: true })

// Traps that MUST be skipped:
// 1. Symlink .bib & symlink folder escaping workspace
fs.writeFileSync(outsideBib, '@article{secret2025, title={Outside Secret}, year=2025}\n', 'utf8')
fs.symlinkSync(outsideBib, path.join(ws, 'sym-escape.bib'))
fs.symlinkSync(outsideDir, path.join(ws, 'sym-lit'))

// 2. Hidden dotdir .bib & .md (MUST be skipped)
fs.writeFileSync(path.join(ws, '.hidden', 'dot.bib'), '@misc{hidden2025, title={Hidden Bib}}\n', 'utf8')
fs.writeFileSync(path.join(ws, '.hidden', 'dot.md'), 'Should ignore [@vaswani2017attention]\n', 'utf8')

// 3. Invalid UTF-8 .bib and .md (MUST be skipped without crash)
fs.writeFileSync(path.join(ws, 'bad-utf8.bib'), Buffer.from([0xff, 0xfe, 0x40, 0x61]))
fs.writeFileSync(path.join(ws, 'bad-utf8.md'), Buffer.from([0xff, 0xfe, 0x5b, 0x40]))

// 4. Primary references.bib with UTF-8 BOM + CRLF, comments, nested braces, multi-line fields, quotes, unquoted numeric year, trailing comma
const refsBibContent = Buffer.concat([
  Buffer.from([0xef, 0xbb, 0xbf]),
  Buffer.from(
    [
      '% Top-level BibTeX comment (must be preserved verbatim!)',
      '@comment{ignored comment block}',
      '@InProceedings{vaswani2017attention,',
      '  title = {Attention Is All You Need in {Auto{Jade}}},',
      '  author = {Vaswani, Ashish and Shazeer, Noam and',
      '            Parmar, Niki and Uszkoreit, Jakob},',
      '  booktitle = "Advances in Neural Information Processing Systems",',
      '  year = 2017,',
      '  pages = {5998--6008},',
      '  doi = {10.48550/arXiv.1706.03762},',
      '}',
      '',
      '@ARTICLE{bush1945memex,',
      '  title = "As We May Think",',
      '  author = {Vannevar Bush},',
      '  journal = {The Atlantic Monthly},',
      '  year = 1945,',
      '}',
      '',
    ].join('\r\n'),
    'utf8',
  ),
])
fs.writeFileSync(path.join(ws, 'references.bib'), refsBibContent)
const refsBibOrigSha = sha256(refsBibContent)

// 5. Malformed/truncated .bib file (MUST produce parse_warnings without crashing or dropping valid entry)
fs.writeFileSync(
  path.join(ws, 'broken.bib'),
  [
    '@misc{broken_entry,',
    '  title = {Unclosed brace value without end',
    '',
  ].join('\n'),
  'utf8',
)

// 6. Valid CSL-JSON file
fs.writeFileSync(
  path.join(ws, 'library.csl.json'),
  JSON.stringify(
    [
      {
        id: 'lecun2015deep',
        type: 'article-journal',
        title: 'Deep Learning',
        author: [
          { family: 'LeCun', given: 'Yann' },
          { family: 'Bengio', given: 'Yoshua' },
          { family: 'Hinton', given: 'Geoffrey' },
        ],
        issued: { 'date-parts': [[2015, 5, 28]] },
        'container-title': 'Nature',
        DOI: '10.1038/nature14539',
        URL: 'https://www.nature.com/articles/nature14539',
        abstract: 'Deep learning allows computational models...',
      },
    ],
    null,
    2,
  ) + '\n',
  'utf8',
)

// 7. Malformed CSL-JSON file (MUST record warning without crashing)
fs.writeFileSync(path.join(ws, 'corrupt.csl.json'), '[{"id": "trunc"', 'utf8')

// 8. Literature notes:
//    - one matching existing BibTeX entry (bush1945memex) -> attaches note_path
//    - one standalone note-only entry (ahrens2017smartnotes) -> creates entry with source_kind="note"
fs.writeFileSync(
  path.join(ws, 'literature', 'bush-note.ad'),
  [
    '---',
    'title: "Memex Reading Notes"',
    'citekey: bush1945memex',
    'tags: [literature]',
    '---',
    '',
    '# Memex Reading Notes',
    '',
    'Key precursor to associative indexing [@bush1945memex].',
  ].join('\n') + '\n',
  'utf8',
)

fs.writeFileSync(
  path.join(ws, 'literature', 'ahrens2017smartnotes.ad'),
  [
    '---',
    'title: "How to Take Smart Notes"',
    'citekey: ahrens2017smartnotes',
    'author: "Sönke Ahrens"',
    'year: "2017"',
    'venue: "CreateSpace"',
    'tags: [literature]',
    '---',
    '',
    '# How to Take Smart Notes',
    '',
    'Zettelkasten workflow overview.',
  ].join('\n') + '\n',
  'utf8',
)

// 9. Document with UTF-8 BOM + CRLF frontmatter, multi-length fences, inline backticks, emails, [a@b], [[@wiki]], multi-citation, unresolved key
const paperDoc = Buffer.concat([
  Buffer.from([0xef, 0xbb, 0xbf]),
  Buffer.from(
    [
      '---', // line 1
      'title: "Transformer Survey"', // line 2
      'note: "Frontmatter [@vaswani2017attention] must be skipped"', // line 3
      '---', // line 4
      '# Transformer Survey', // line 5
      '', // line 6
      'Contact author at user@host.com or array [a@b] or wikilink [[@vaswani2017attention]].', // line 7
      'Inline code `[@vaswani2017attention]` and double ``[@bush1945memex]`` must be skipped.', // line 8
      '```markdown', // line 9
      'Fenced backtick [@vaswani2017attention] must be skipped.', // line 10
      '```', // line 11
      '~~~~text', // line 12
      'Fenced tilde [@lecun2015deep] must be skipped.', // line 13
      '~~~~', // line 14
      'Real single citation [@vaswani2017attention] on line 15.', // line 15
      'Multi-citation [@lecun2015deep; @ahrens2017smartnotes, p. 42; @missing2099] on line 16.', // line 16
    ].join('\r\n') + '\r\n',
    'utf8',
  ),
])
fs.writeFileSync(path.join(ws, 'notes', 'survey.ad'), paperDoc)

const wsSnapInitial = snapshotDir(ws)

let sess = null
const startMs = t0()

try {
  sess = await startBackendOnly('v01', { ws })
  const base = sess.baseUrl

  // === 1. Pure read-only GET /api/citations_index ===
  const idx = await getJson(base, '/api/citations_index')
  r.eq(idx.ok, true, 'citations_index returns ok=true')
  r.eq(snapshotDir(ws), wsSnapInitial, 'citations_index performs STRICT ZERO disk writes')

  const entries = idx.entries || []
  r.eq(entries.length, 4, 'indexes exactly 4 valid entries (2 BibTeX + 1 CSL-JSON + 1 note-only), skipping traps')

  const byKey = new Map(entries.map((e) => [e.citekey, e]))
  r.check(!byKey.has('secret2025'), 'skips symlink .bib escaping workspace')
  r.check(!byKey.has('hidden2025'), 'skips dotdir .hidden/dot.bib')

  const vas = byKey.get('vaswani2017attention')
  r.check(Boolean(vas), 'parses case-insensitive @InProceedings vaswani2017attention')
  r.eq(vas?.entry_type, 'inproceedings', 'normalizes entry_type to lowercase inproceedings')
  r.eq(vas?.title, 'Attention Is All You Need in AutoJade', 'parses nested braces {Auto{Jade}} cleanly without premature truncation')
  r.eq(vas?.year, '2017', 'parses unquoted numeric year = 2017')
  r.eq(vas?.venue, 'Advances in Neural Information Processing Systems', 'parses quoted booktitle value')
  r.eq(vas?.authors?.length, 4, 'parses multi-line author list split on "and"')
  r.eq(vas?.authors?.[0], 'Ashish Vaswani', 'normalizes "Vaswani, Ashish" to "Ashish Vaswani"')
  r.eq(vas?.doi, '10.48550/arXiv.1706.03762', 'parses DOI field')
  r.eq(vas?.source_file, 'references.bib', 'records source_file references.bib')
  r.eq(vas?.line, 3, 'records exact 1-based line number of @InProceedings entry')
  r.eq(vas?.citation_count, 1, 'counts ONLY real body citation for vaswani2017attention (skips FM/fence/backtick/wikilink/dotdir)')
  r.eq(vas?.cited_by?.[0]?.path, 'notes/survey.ad', 'backlink records notes/survey.ad')
  r.eq(vas?.cited_by?.[0]?.line, 15, 'backlink records exact line 15 after BOM+CRLF frontmatter')
  const expectedByteOff = paperDoc.indexOf(Buffer.from('@vaswani2017attention] on line 15', 'utf8'))
  r.eq(vas?.cited_by?.[0]?.byte_start, expectedByteOff, 'backlink records exact UTF-8 byte_start offset')

  const bush = byKey.get('bush1945memex')
  r.eq(bush?.entry_type, 'article', 'parses @ARTICLE bush1945memex')
  r.eq(bush?.note_path, 'literature/bush-note.ad', 'attaches YAML Frontmatter note_path to matching BibTeX entry')
  r.eq(bush?.citation_count, 1, 'counts bush1945memex citation in bush-note.ad (skips double-backtick in survey.ad)')

  const lecun = byKey.get('lecun2015deep')
  r.check(Boolean(lecun), 'parses CSL-JSON entry lecun2015deep')
  r.eq(lecun?.source_kind, 'csl', 'records source_kind="csl"')
  r.eq(lecun?.title, 'Deep Learning', 'parses CSL-JSON title')
  r.eq(lecun?.year, '2015', 'parses CSL-JSON issued date-parts year')
  r.eq(lecun?.venue, 'Nature', 'parses CSL-JSON container-title')
  r.eq(lecun?.authors?.length, 3, 'parses CSL-JSON author array')
  r.eq(lecun?.citation_count, 1, 'extracts first key from multi-citation [@lecun2015deep; ...]')
  r.eq(lecun?.cited_by?.[0]?.line, 16, 'records line 16 for multi-citation')

  const ahrens = byKey.get('ahrens2017smartnotes')
  r.check(Boolean(ahrens), 'synthesizes standalone entry from citekey: literature note')
  r.eq(ahrens?.source_kind, 'note', 'records source_kind="note"')
  r.eq(ahrens?.note_path, 'literature/ahrens2017smartnotes.ad', 'records note_path for standalone literature note')
  r.eq(ahrens?.citation_count, 1, 'extracts second key with locator (@ahrens2017smartnotes, p. 42) from multi-citation')

  // Unresolved citations & zero false positives from emails / [a@b]
  const unres = idx.unresolved || []
  r.eq(unres.length, 1, 'records exactly 1 unresolved citation (zero false positives from user@host.com or [a@b])')
  r.eq(unres[0]?.citekey, 'missing2099', 'captures unresolved key missing2099')
  r.eq(unres[0]?.line, 16, 'records exact line 16 for unresolved key')

  // Malformed .bib and .csl.json warnings isolated
  const warns = idx.parse_warnings || []
  r.check(warns.length >= 2, 'isolates malformed .bib and .csl.json in parse_warnings[] without crashing', { warns })
  r.check(warns.some((w) => w.file === 'broken.bib'), 'parse_warnings includes broken.bib')
  r.check(warns.some((w) => w.file === 'corrupt.csl.json'), 'parse_warnings includes corrupt.csl.json')

  // bib_files includes references.bib with non-empty PLAN-044 version
  const refsBibInfo = (idx.bib_files || []).find((b) => b.path === 'references.bib')
  r.check(Boolean(refsBibInfo && refsBibInfo.version), 'bib_files returns references.bib with PLAN-044 version')

  // === 2. POST /api/citation_add_bib validation & security guards ===
  const wsBeforeGuards = snapshotDir(ws)
  const badKey = await postJson(base, '/api/citation_add_bib', {
    citekey: 'bad key/1', entry_type: 'article', title: 'X', author: '', year: '', venue: '', doi: '', url: '', bib_path: 'references.bib', expected_version: refsBibInfo.version,
  })
  r.eq(badKey.ok, false, 'rejects invalid citekey with space/slash')
  r.eq(badKey.status, 'invalid', 'invalid citekey returns status="invalid"')

  const badType = await postJson(base, '/api/citation_add_bib', {
    citekey: 'valid2025', entry_type: 'eviltype', title: 'X', author: '', year: '', venue: '', doi: '', url: '', bib_path: 'references.bib', expected_version: refsBibInfo.version,
  })
  r.eq(badType.ok, false, 'rejects entry_type outside allowlist')

  const badPathTrav = await postJson(base, '/api/citation_add_bib', {
    citekey: 'valid2025', entry_type: 'article', title: 'X', author: '', year: '', venue: '', doi: '', url: '', bib_path: '../escape.bib', expected_version: '',
  })
  r.eq(badPathTrav.ok, false, 'rejects path traversal bib_path')

  const badPathSym = await postJson(base, '/api/citation_add_bib', {
    citekey: 'valid2025', entry_type: 'article', title: 'X', author: '', year: '', venue: '', doi: '', url: '', bib_path: 'sym-escape.bib', expected_version: '',
  })
  r.eq(badPathSym.ok, false, 'rejects symlink bib_path')

  const dupBib = await postJson(base, '/api/citation_add_bib', {
    citekey: 'lecun2015deep', entry_type: 'article', title: 'Duplicate across CSL', author: '', year: '', venue: '', doi: '', url: '', bib_path: 'references.bib', expected_version: refsBibInfo.version,
  })
  r.eq(dupBib.ok, false, 'rejects workspace-wide duplicate citekey (even from CSL-JSON)')
  r.eq(dupBib.status, 'duplicate', 'duplicate citekey returns status="duplicate"')

  const staleVer = await postJson(base, '/api/citation_add_bib', {
    citekey: 'new2025a', entry_type: 'article', title: 'New Paper', author: 'Alice', year: '2025', venue: 'Conf', doi: '', url: '', bib_path: 'references.bib', expected_version: 'stale-version-000',
  })
  r.eq(staleVer.ok, false, 'rejects stale expected_version on existing .bib')
  r.eq(staleVer.status, 'conflict', 'stale expected_version returns status="conflict"')

  const emptyVer = await postJson(base, '/api/citation_add_bib', {
    citekey: 'new2025a', entry_type: 'article', title: 'New Paper', author: 'Alice', year: '2025', venue: 'Conf', doi: '', url: '', bib_path: 'references.bib', expected_version: '',
  })
  r.eq(emptyVer.ok, false, 'rejects empty expected_version on existing .bib')
  r.eq(emptyVer.status, 'conflict', 'empty expected_version returns status="conflict"')

  r.eq(snapshotDir(ws), wsBeforeGuards, 'all rejected citation_add_bib calls perform ZERO disk writes')

  // Valid append to existing references.bib with unbalanced brace + control char in title -> preserves original bytes 100% verbatim!
  const appOk = await postJson(base, '/api/citation_add_bib', {
    citekey: 'shannon1948math',
    entry_type: 'article',
    title: 'A Mathematical Theory of {Communication\n\tPart 1',
    author: 'Claude E. Shannon',
    year: '1948',
    venue: 'Bell System Technical Journal',
    doi: '10.1002/j.1538-7305.1948.tb01338.x',
    url: '',
    bib_path: 'references.bib',
    expected_version: refsBibInfo.version,
  })
  r.eq(appOk.ok, true, 'citation_add_bib appends with matching expected_version')
  r.eq(appOk.status, 'appended', 'append returns status="appended"')
  const refsAfter = fs.readFileSync(path.join(ws, 'references.bib'))
  r.eq(
    sha256(refsAfter.subarray(0, refsBibContent.length)),
    refsBibOrigSha,
    'existing references.bib bytes (incl. BOM, CRLF & comments) preserved 100% verbatim before appended entry',
  )

  // Verify newly appended entry with sanitized unbalanced brace parses back cleanly without warnings!
  const idxAfterApp = await getJson(base, '/api/citations_index')
  const shannon = (idxAfterApp.entries || []).find((e) => e.citekey === 'shannon1948math')
  r.check(Boolean(shannon), 'appended entry with sanitized unbalanced brace parses back cleanly')
  r.check(
    !(idxAfterApp.parse_warnings || []).some((w) => w.file === 'references.bib'),
    'references.bib has ZERO parse warnings after append',
  )

  // === 2b. Regression tests for F-01 (trailing 1, 2, 3 backslashes) and F-02 (\ + multibyte UTF-8) ===
  let curRefsVer = appOk.version
  const f01Cases = [
    { key: 'trailbs1_2026', title: 'Title Ends With Backslash\\' },
    { key: 'trailbs2_2026', title: 'Title Ends With Two\\\\' },
    { key: 'trailbs3_2026', title: 'Title Ends With Three\\\\\\' },
  ]
  for (const tc of f01Cases) {
    const res = await postJson(base, '/api/citation_add_bib', {
      citekey: tc.key,
      entry_type: 'misc',
      title: tc.title,
      author: 'Bob',
      year: '2026',
      venue: '',
      doi: '',
      url: '',
      bib_path: 'references.bib',
      expected_version: curRefsVer,
    })
    r.eq(res.ok, true, `F-01: citation_add_bib accepts ${tc.key}`)
    curRefsVer = res.version
  }

  // F-02: backslash followed by multibyte UTF-8 CJK characters (both unbalanced Pass 2 & balanced Pass 1)
  const f02Unbal = await postJson(base, '/api/citation_add_bib', {
    citekey: 'cjkbs_unbal_2026',
    entry_type: 'misc',
    title: '测试\\中文 {未闭合',
    author: '李\\明',
    year: '2026',
    venue: '',
    doi: '',
    url: '',
    bib_path: 'references.bib',
    expected_version: curRefsVer,
  })
  r.eq(f02Unbal.ok, true, 'F-02: citation_add_bib accepts "测试\\中文 {未闭合"')
  curRefsVer = f02Unbal.version

  const f02Bal = await postJson(base, '/api/citation_add_bib', {
    citekey: 'cjkbs_bal_2026',
    entry_type: 'misc',
    title: '\\中文',
    author: '王\\芳',
    year: '2026',
    venue: '',
    doi: '',
    url: '',
    bib_path: 'references.bib',
    expected_version: curRefsVer,
  })
  r.eq(f02Bal.ok, true, 'F-02: citation_add_bib accepts "\\中文"')

  const idxAfterFixes = await getJson(base, '/api/citations_index')
  r.check(
    !(idxAfterFixes.parse_warnings || []).some((w) => w.file === 'references.bib'),
    'F-01/F-02: references.bib has ZERO parse warnings after trailing backslashes & CJK backslash entries',
  )
  const byKeyAfter = new Map((idxAfterFixes.entries || []).map((e) => [e.citekey, e]))
  for (const tc of f01Cases) {
    const ent = byKeyAfter.get(tc.key)
    r.eq(ent?.title, tc.title, `F-01: ${tc.key} roundtrips exact title with zero corruption`)
  }
  const entF02Unbal = byKeyAfter.get('cjkbs_unbal_2026')
  r.eq(entF02Unbal?.title, '测试\\中文 {未闭合', 'F-02: "测试\\中文 {未闭合" roundtrips preserving 中 intact')
  r.eq(entF02Unbal?.author, '李\\明', 'F-02: author "李\\明" roundtrips preserving 明 intact')
  const entF02Bal = byKeyAfter.get('cjkbs_bal_2026')
  r.eq(entF02Bal?.title, '\\中文', 'F-02: "\\中文" roundtrips preserving 中 intact')
  r.eq(entF02Bal?.author, '王\\芳', 'F-02: author "王\\芳" roundtrips preserving 芳 intact')

  // Exclusive creation of missing target .bib file
  const crBib = await postJson(base, '/api/citation_add_bib', {
    citekey: 'turing1950mind',
    entry_type: 'article',
    title: 'Computing Machinery and Intelligence',
    author: 'Alan M. Turing',
    year: '1950',
    venue: 'Mind',
    doi: '',
    url: '',
    bib_path: 'bib/extra.bib',
    expected_version: '',
  })
  r.eq(crBib.ok, true, 'citation_add_bib creates missing bib/extra.bib via PLAN-044 create')
  r.eq(crBib.status, 'created', 'create returns status="created"')
  r.check(fs.existsSync(path.join(ws, 'bib', 'extra.bib')), 'bib/extra.bib exists on disk')

  // === 3. POST /api/citation_create_note exclusive creation & security ===
  const badFolderSym = await postJson(base, '/api/citation_create_note', { citekey: 'vaswani2017attention', folder: 'sym-lit' })
  r.eq(badFolderSym.ok, false, 'citation_create_note rejects symlink folder')
  const badFolderTrav = await postJson(base, '/api/citation_create_note', { citekey: 'vaswani2017attention', folder: '../outside-dir' })
  r.eq(badFolderTrav.ok, false, 'citation_create_note rejects traversal folder')

  const cn1 = await postJson(base, '/api/citation_create_note', { citekey: 'vaswani2017attention', folder: 'literature' })
  r.eq(cn1.ok, true, 'citation_create_note creates literature/vaswani2017attention.ad')
  r.eq(cn1.path, 'literature/vaswani2017attention.ad', 'returns expected note path')
  const noteFull = path.join(ws, 'literature', 'vaswani2017attention.ad')
  const noteText = fs.readFileSync(noteFull, 'utf8')
  const noteSha = sha256(Buffer.from(noteText, 'utf8'))
  r.check(
    noteText.includes('citekey: vaswani2017attention') && noteText.includes('10.48550/arXiv.1706.03762'),
    'created literature note contains pre-filled YAML Frontmatter metadata',
  )

  // Calling again MUST return status="exists" with ZERO overwrite!
  const cn2 = await postJson(base, '/api/citation_create_note', { citekey: 'vaswani2017attention', folder: 'literature' })
  r.eq(cn2.ok, false, 'second citation_create_note returns ok=false')
  r.eq(cn2.status, 'exists', 'second citation_create_note returns status="exists"')
  r.eq(sha256(fs.readFileSync(noteFull)), noteSha, 'existing literature note is NEVER overwritten')
} finally {
  if (sess) await sess.stop()
  fs.rmSync(tmpRoot, { recursive: true, force: true })
}

const wallMs = Math.round(t0() - startMs)
const summary = r.done(wallMs)
process.exit(summary.ok ? 0 : 1)
