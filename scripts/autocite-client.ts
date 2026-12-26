// autocite-client.ts — PLAN-075 AutoCite Local Academic Bibliography (BibTeX / CSL-JSON / Notes),
// GB/T 7714-2015 / APA 7th / IEEE Citation Engine, [@citekey] Autocomplete & Preview Hover Popover.
//
// Drives the full-stage AutoCite overlay (.jade-cite-overlay -> .jade-cite-host):
//   - GET  /api/citations_index     (100% read-only; zero disk writes)
//   - POST /api/citation_add_bib    (validated + duplicate check + PLAN-044 O_EXCL / expected_version append)
//   - POST /api/citation_create_note (validated + PLAN-044 O_EXCL exclusive literature note creation)
//
// Safety & UX Invariants:
//   - Focus & keystroke isolation: .jade-cite-shell has tabindex="-1"; immediately blurs background
//     .cm-editor/.cm-content on open; guarded global keydown; Escape cancels open add-form first,
//     then closes AutoCite and returns focus to .cm-content.
//   - Active Doc Bibliography mode parses store.active_body in memory (including unsaved dirty edits)
//     with ZERO disk writes.
//   - Single-step Ctrl+Z undo via CM6 bridge.completeRange(..., true) for inserting [@citekey] and
//     bibliography section; blocked with explicit notice in read-only/preview mode (zero writes).
//   - Strict escapeHtml everywhere (zero XSS) and safe URL sanitization (blocks javascript:/data:/vbscript:).

export type CiteStyle = 'gbt7714' | 'apa' | 'ieee'
export type CiteMode = 'library' | 'active-doc'
export type CiteFilter = 'all' | 'cited' | 'uncited' | 'has-note'

export interface CiteHit {
  citekey: string
  path: string
  title: string
  line: number
  byte_start: number
  snippet: string
}

export interface CiteBibFile {
  path: string
  version: string
}

export interface CiteParseWarn {
  file: string
  line: number
  message: string
}

export interface CiteEntry {
  citekey: string
  entry_type: string
  title: string
  author: string
  authors: string[]
  year: string
  venue: string
  doi: string
  url: string
  volume: string
  number: string
  pages: string
  publisher: string
  abstract: string
  source_kind: string
  source_file: string
  line: number
  note_path: string
  citation_count: number
  cited_by: CiteHit[]
}

export interface CiteIndexStats {
  total_entries: number
  cited_entries: number
  uncited_entries: number
  with_notes: number
  total_citations: number
  unresolved_count: number
  bib_file_count: number
  warning_count: number
}

export interface CiteIndexResponse {
  ok: boolean
  entries: CiteEntry[]
  unresolved: CiteHit[]
  unresolved_keys: string[]
  bib_files: CiteBibFile[]
  parse_warnings: CiteParseWarn[]
  stats: CiteIndexStats
  error?: string
}

export interface ActiveDocCiteItem {
  citekey: string
  firstLine: number
  occurrences: number
  entry: CiteEntry | null
}

const STYLE_ID = 'jade-autocite-styles'
const HOVER_CARD_ID = 'jade-autocite-hover-card'

const ENTRY_TYPES = [
  'article',
  'inproceedings',
  'book',
  'incollection',
  'misc',
  'techreport',
  'phdthesis',
  'mastersthesis',
  'proceedings',
]

function escapeHtml(s: string): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function unrefVal<T>(v: any): T {
  if (v && typeof v === 'object' && 'value' in v) return v.value as T
  return v as T
}

function normPath(p: string): string {
  return String(p ?? '').replace(/\\/g, '/').replace(/^\/+/, '').trim()
}

function sanitizeSafeUrl(raw: string): string {
  const s = String(raw ?? '').trim()
  if (!s) return ''
  // Strip ASCII control chars & whitespace before protocol check
  const compact = s.replace(/[\u0000-\u0020\u007f]/g, '')
  if (/^https?:\/\//i.test(compact)) {
    return compact
  }
  return ''
}

function sanitizeDoiUrl(rawDoi: string): string {
  const d = String(rawDoi ?? '').trim()
  if (!d) return ''
  if (/^https?:\/\//i.test(d)) return sanitizeSafeUrl(d)
  // Valid DOI starts with 10.<digits>/... and has no whitespace/control/quotes
  if (/^10\.\d{4,9}\/[^\s"'<>]+$/.test(d)) {
    return 'https://doi.org/' + d
  }
  return ''
}

function hasCjk(s: string): boolean {
  return /[\u4e00-\u9fff\u3400-\u4dbf]/.test(s)
}

function computeLineUtf16Range(body: string, line1: number): { from: number; to: number } {
  const target = Math.max(1, Number(line1) || 1)
  let ln = 1
  let pos = 0
  while (ln < target && pos < body.length) {
    const nl = body.indexOf('\n', pos)
    if (nl < 0) {
      pos = body.length
      break
    }
    pos = nl + 1
    ln++
  }
  const endNl = body.indexOf('\n', pos)
  const endPos = endNl >= 0 ? endNl : body.length
  return { from: pos, to: endPos }
}

async function apiGetJson(url: string): Promise<any> {
  const res = await fetch(url, { method: 'GET' })
  const txt = await res.text()
  let parsed = JSON.parse(txt)
  if (typeof parsed === 'string') parsed = JSON.parse(parsed)
  return parsed
}

async function apiPostJson(url: string, body: Record<string, any>): Promise<any> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const txt = await res.text()
  let parsed = JSON.parse(txt)
  if (typeof parsed === 'string') parsed = JSON.parse(parsed)
  return parsed
}

// ============================================================================
// Deterministic Citation Formatters: GB/T 7714-2015, APA 7th, IEEE
// ============================================================================

function splitPersonName(name: string): { family: string; given: string; isCjk: boolean } {
  const t = name.trim()
  if (!t) return { family: '', given: '', isCjk: false }
  if (hasCjk(t)) return { family: t, given: '', isCjk: true }
  if (t.includes(',')) {
    const [fam, ...rest] = t.split(',')
    return { family: fam.trim(), given: rest.join(',').trim(), isCjk: false }
  }
  const parts = t.split(/\s+/).filter(Boolean)
  if (parts.length === 1) return { family: parts[0], given: '', isCjk: false }
  return { family: parts[parts.length - 1], given: parts.slice(0, -1).join(' '), isCjk: false }
}

function getInitials(given: string, dotted: boolean): string {
  const parts = given.split(/[\s-]+/).filter(Boolean)
  if (parts.length === 0) return ''
  return parts
    .map((p) => {
      const ch = p.replace(/[^A-Za-z]/g, '').slice(0, 1).toUpperCase()
      if (!ch) return ''
      return dotted ? ch + '.' : ch
    })
    .filter(Boolean)
    .join(dotted ? ' ' : '')
}

function gbtTypeCode(entry: CiteEntry): string {
  const et = (entry.entry_type || '').toLowerCase()
  if (et === 'article') return '[J]'
  if (et === 'inproceedings' || et === 'proceedings') return '[C]'
  if (et === 'book' || et === 'incollection') return '[M]'
  if (et === 'phdthesis' || et === 'mastersthesis') return '[D]'
  if (et === 'techreport') return '[R]'
  if (entry.url) return '[EB/OL]'
  return '[Z]'
}

function formatGbt7714(entry: CiteEntry, indexNum: number): string {
  const authors = Array.isArray(entry.authors) && entry.authors.length > 0
    ? entry.authors
    : (entry.author ? entry.author.split(/,\s*/).filter(Boolean) : [])
  const cjkMode = hasCjk(entry.title) || authors.some(hasCjk)
  const fmtAuthor = (a: string): string => {
    const p = splitPersonName(a)
    if (p.isCjk || !p.given) return p.family
    const init = getInitials(p.given, false)
    return `${p.family.toUpperCase()}${init ? ' ' + init : ''}`
  }
  let authorStr = ''
  if (authors.length > 0) {
    const shown = authors.slice(0, 3).map(fmtAuthor)
    authorStr = shown.join(', ')
    if (authors.length > 3) {
      authorStr += cjkMode ? ', 等' : ', et al'
    }
  }
  const code = gbtTypeCode(entry)
  const title = (entry.title || entry.citekey).replace(/\.$/, '')
  const venue = (entry.venue || entry.publisher || '').trim()
  const year = (entry.year || '').trim()
  const vol = (entry.volume || '').trim()
  const num = (entry.number || '').trim()
  const pages = (entry.pages || '').trim()
  const doi = (entry.doi || '').trim()

  const parts: string[] = []
  parts.push(`[${indexNum}]`)
  if (authorStr) parts.push(`${authorStr}.`)

  if (code === '[C]') {
    let seg = `${title}${code}`
    if (venue) seg += `//${venue}.`
    else seg += '.'
    parts.push(seg)
    let tail = ''
    if (year) tail += year
    if (pages) tail += `${tail ? ': ' : ''}${pages}`
    if (tail) parts.push(`${tail}.`)
  } else if (code === '[J]') {
    parts.push(`${title}${code}.`)
    let vseg = ''
    if (venue) vseg += venue
    if (year) vseg += `${vseg ? ', ' : ''}${year}`
    if (vol) vseg += `${vseg ? ', ' : ''}${vol}${num ? `(${num})` : ''}`
    if (pages) vseg += `${vseg ? ': ' : ''}${pages}`
    if (vseg) parts.push(`${vseg}.`)
  } else {
    parts.push(`${title}${code}.`)
    let vseg = ''
    if (venue) vseg += venue
    if (year) vseg += `${vseg ? ', ' : ''}${year}`
    if (pages) vseg += `${vseg ? ': ' : ''}${pages}`
    if (vseg) parts.push(`${vseg}.`)
  }
  if (doi) parts.push(`DOI:${doi}.`)
  return parts.join(' ').replace(/\.\./g, '.')
}

function formatApa7(entry: CiteEntry): string {
  const authors = Array.isArray(entry.authors) && entry.authors.length > 0
    ? entry.authors
    : (entry.author ? entry.author.split(/,\s*/).filter(Boolean) : [])
  const fmtAuthor = (a: string): string => {
    const p = splitPersonName(a)
    if (p.isCjk || !p.given) return p.family
    const init = getInitials(p.given, true)
    return init ? `${p.family}, ${init}` : p.family
  }
  let authorStr = ''
  if (authors.length === 1) {
    authorStr = fmtAuthor(authors[0])
  } else if (authors.length === 2) {
    authorStr = `${fmtAuthor(authors[0])}, & ${fmtAuthor(authors[1])}`
  } else if (authors.length > 2) {
    const head = authors.slice(0, Math.min(authors.length - 1, 19)).map(fmtAuthor)
    const last = fmtAuthor(authors[authors.length - 1])
    authorStr = authors.length > 20 ? `${head.join(', ')}, ... ${last}` : `${head.join(', ')}, & ${last}`
  }
  const year = entry.year ? `(${entry.year})` : '(n.d.)'
  const title = (entry.title || entry.citekey).replace(/\.$/, '')
  const venue = (entry.venue || entry.publisher || '').trim()
  const vol = (entry.volume || '').trim()
  const num = (entry.number || '').trim()
  const pages = (entry.pages || '').trim()
  const doi = (entry.doi || '').trim()
  const url = sanitizeSafeUrl(entry.url)

  const parts: string[] = []
  if (authorStr) parts.push(`${authorStr}.`)
  parts.push(`${year}.`)
  parts.push(`${title}.`)
  if (venue) {
    let v = venue
    if (vol) v += `, ${vol}${num ? `(${num})` : ''}`
    if (pages) v += `, ${pages}`
    parts.push(`${v}.`)
  }
  if (doi) {
    const doiUrl = sanitizeDoiUrl(doi)
    parts.push(doiUrl || `https://doi.org/${doi}`)
  } else if (url) {
    parts.push(url)
  }
  return parts.join(' ').replace(/\.\./g, '.')
}

function formatIeee(entry: CiteEntry, indexNum: number): string {
  const authors = Array.isArray(entry.authors) && entry.authors.length > 0
    ? entry.authors
    : (entry.author ? entry.author.split(/,\s*/).filter(Boolean) : [])
  const fmtAuthor = (a: string): string => {
    const p = splitPersonName(a)
    if (p.isCjk || !p.given) return p.family
    const init = getInitials(p.given, true)
    return init ? `${init} ${p.family}` : p.family
  }
  let authorStr = ''
  if (authors.length === 1) {
    authorStr = fmtAuthor(authors[0])
  } else if (authors.length === 2) {
    authorStr = `${fmtAuthor(authors[0])} and ${fmtAuthor(authors[1])}`
  } else if (authors.length > 6) {
    authorStr = `${fmtAuthor(authors[0])} et al.`
  } else if (authors.length > 2) {
    authorStr = `${authors.slice(0, -1).map(fmtAuthor).join(', ')}, and ${fmtAuthor(authors[authors.length - 1])}`
  }
  const title = (entry.title || entry.citekey).replace(/\.$/, '')
  const et = (entry.entry_type || '').toLowerCase()
  const venue = (entry.venue || entry.publisher || '').trim()
  const year = (entry.year || '').trim()
  const vol = (entry.volume || '').trim()
  const num = (entry.number || '').trim()
  const pages = (entry.pages || '').trim()
  const doi = (entry.doi || '').trim()

  const segs: string[] = []
  if (authorStr) segs.push(authorStr)
  if (et === 'book') {
    segs.push(title)
  } else {
    segs.push(`"${title}"`)
  }
  if (venue) {
    segs.push(et === 'inproceedings' ? `in ${venue}` : venue)
  }
  if (vol) segs.push(`vol. ${vol}`)
  if (num) segs.push(`no. ${num}`)
  if (pages) segs.push(`pp. ${pages}`)
  if (year) segs.push(year)
  let out = `[${indexNum}] ${segs.join(', ')}.`
  if (doi) out += ` doi: ${doi}.`
  return out
}

export function formatCitation(entry: CiteEntry, style: CiteStyle, indexNum = 1): string {
  if (style === 'apa') return formatApa7(entry)
  if (style === 'ieee') return formatIeee(entry, indexNum)
  return formatGbt7714(entry, indexNum)
}

function styleLabelOf(style: CiteStyle): string {
  if (style === 'apa') return 'APA 7th'
  if (style === 'ieee') return 'IEEE'
  return 'GB/T 7714-2015'
}

// ============================================================================
// Pure In-Memory Active-Document Citation Scanner (Mirrors src/back/citations.at)
// Strictly skips BOM+CRLF YAML Frontmatter, multi-length fences, inline backticks
// ============================================================================

function skipInlineBackticksJs(line: string, pos: number): number {
  let run = 0
  while (pos + run < line.length && line[pos + run] === '`') run++
  if (run <= 0) return pos + 1
  let j = pos + run
  while (j < line.length) {
    if (line[j] === '`') {
      let cr = 0
      while (j + cr < line.length && line[j + cr] === '`') cr++
      if (cr === run) return j + cr
      j += cr
    } else {
      j++
    }
  }
  return pos + run
}

function fenceRunJs(trimmed: string, ch: '`' | '~'): number {
  let r = 0
  while (r < trimmed.length && trimmed[r] === ch) r++
  if (r < 3) return 0
  if (ch === '`' && trimmed.slice(r).includes('`')) return 0
  return r
}

function isFenceCloseJs(trimmed: string, ch: '`' | '~', len: number): boolean {
  let r = 0
  while (r < trimmed.length && trimmed[r] === ch) r++
  return r >= len && trimmed.slice(r).trim() === ''
}

export function extractDocCitationsInMemory(raw: string): Array<{ citekey: string; line: number }> {
  const hits: Array<{ citekey: string; line: number }> = []
  if (!raw) return hits
  let text = raw.startsWith('\uFEFF') ? raw.slice(1) : raw
  let fmLines = 0
  if (text.startsWith('---\r\n') || text.startsWith('---\n')) {
    const openLen = text.startsWith('---\r\n') ? 5 : 4
    const after = text.slice(openLen)
    const linesAll = after.split('\n')
    let closeIdx = -1
    for (let i = 0; i < linesAll.length; i++) {
      const clean = linesAll[i].endsWith('\r') ? linesAll[i].slice(0, -1) : linesAll[i]
      if (clean === '---') {
        closeIdx = i
        break
      }
    }
    if (closeIdx >= 0) {
      fmLines = closeIdx + 2
      text = linesAll.slice(closeIdx + 1).join('\n')
    }
  }

  const lines = text.split('\n')
  let inFence = false
  let fenceCh: '`' | '~' = '`'
  let fenceLen = 0
  for (let li = 0; li < lines.length; li++) {
    const rawLine = lines[li]
    const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine
    const trimmed = line.trim()
    if (!inFence) {
      const r1 = fenceRunJs(trimmed, '`')
      const r2 = fenceRunJs(trimmed, '~')
      if (r1 >= 3) {
        inFence = true
        fenceCh = '`'
        fenceLen = r1
        continue
      }
      if (r2 >= 3) {
        inFence = true
        fenceCh = '~'
        fenceLen = r2
        continue
      }
    } else {
      if (isFenceCloseJs(trimmed, fenceCh, fenceLen)) {
        inFence = false
      }
      continue
    }

    if (!line.includes('[') || !line.includes('@')) continue
    const lineNo = fmLines + li + 1
    let i = 0
    while (i < line.length) {
      const ch = line[i]
      if (ch === '`') {
        i = skipInlineBackticksJs(line, i)
      } else if (ch === '\\' && i + 1 < line.length) {
        i += 2
      } else if (ch === '[') {
        if (line[i + 1] === '[') {
          i += 2
          continue
        }
        let j = i + 1
        let closeIdx = -1
        let nestedOpen = false
        while (j < line.length) {
          const jc = line[j]
          if (jc === '`') {
            j = skipInlineBackticksJs(line, j)
          } else if (jc === '\\' && j + 1 < line.length) {
            j += 2
          } else if (jc === '[') {
            nestedOpen = true
            break
          } else if (jc === ']') {
            closeIdx = j
            break
          } else {
            j++
          }
        }
        if (nestedOpen) {
          i = j
          continue
        }
        if (closeIdx < 0) {
          i++
          continue
        }
        let p = i + 1
        let atSegStart = true
        while (p < closeIdx) {
          if (atSegStart) {
            while (p < closeIdx && (line[p] === ' ' || line[p] === '\t')) p++
            if (p < closeIdx && line[p] === '@') {
              const ks = p + 1
              if (ks < closeIdx && /[A-Za-z0-9]/.test(line[ks])) {
                let ke = ks + 1
                while (ke < closeIdx && /[A-Za-z0-9_.:-]/.test(line[ke])) ke++
                let key = line.slice(ks, ke)
                while (key.length > 1 && (key.endsWith('.') || key.endsWith(':'))) {
                  key = key.slice(0, -1)
                }
                if (/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,95}$/.test(key)) {
                  hits.push({ citekey: key, line: lineNo })
                }
                p = ke
              } else {
                p++
              }
            }
            atSegStart = false
          }
          while (p < closeIdx) {
            if (line[p] === '`') {
              p = skipInlineBackticksJs(line, p)
            } else if (line[p] === ';') {
              p++
              atSegStart = true
              break
            } else {
              p++
            }
          }
        }
        i = closeIdx + 1
      } else {
        i++
      }
    }
  }
  return hits
}

// ============================================================================
// Styles (Dark & Light Theme Tokens matching PLAN-075 UI Mockup)
// ============================================================================

function ensureStyles(): void {
  if (typeof document === 'undefined') return
  if (document.getElementById(STYLE_ID)) return
  const st = document.createElement('style')
  st.id = STYLE_ID
  st.textContent = `
/* ==== PLAN-075 AutoCite Light & Dark Theme Tokens ==== */
.jade-cite-overlay,
#${HOVER_CARD_ID} {
  --ct-bg: #f8fafc;
  --ct-panel-bg: #ffffff;
  --ct-sub-bg: #f1f5f9;
  --ct-card-bg: #ffffff;
  --ct-card-hover: #f1f5f9;
  --ct-card-active-bg: rgba(16, 185, 129, 0.08);
  --ct-card-active-border: #10b981;
  --ct-divider: #e2e8f0;
  --ct-border: #cbd5e1;
  --ct-text: #0f172a;
  --ct-text-soft: #334155;
  --ct-muted: #64748b;
  --ct-input-bg: #ffffff;
  --ct-emerald: #059669;
  --ct-emerald-hover: #047857;
  --ct-emerald-fg: #ffffff;
  --ct-emerald-soft: rgba(16, 185, 129, 0.12);
  --ct-emerald-border: rgba(16, 185, 129, 0.42);
  --ct-emerald-text: #047857;
  --ct-indigo-soft: rgba(99, 102, 241, 0.11);
  --ct-indigo-border: rgba(99, 102, 241, 0.34);
  --ct-indigo-text: #4338ca;
  --ct-amber-soft: rgba(245, 158, 11, 0.13);
  --ct-amber-border: rgba(245, 158, 11, 0.42);
  --ct-amber-text: #b45309;
  --ct-rose-soft: rgba(244, 63, 94, 0.11);
  --ct-rose-border: rgba(244, 63, 94, 0.38);
  --ct-rose-text: #be123c;
  --ct-link: #2563eb;
  --ct-shadow: 0 10px 28px rgba(15, 23, 42, 0.14);
  background-color: var(--ct-bg);
  color: var(--ct-text);
}

.dark .jade-cite-overlay,
.dark #${HOVER_CARD_ID} {
  --ct-bg: #0c1017;
  --ct-panel-bg: #111621;
  --ct-sub-bg: #161c2a;
  --ct-card-bg: #131926;
  --ct-card-hover: #1a2132;
  --ct-card-active-bg: rgba(16, 185, 129, 0.10);
  --ct-card-active-border: #34d399;
  --ct-divider: #1f2738;
  --ct-border: #2c364d;
  --ct-text: #f1f5f9;
  --ct-text-soft: #cbd5e1;
  --ct-muted: #8492ad;
  --ct-input-bg: #0f141e;
  --ct-emerald: #10b981;
  --ct-emerald-hover: #34d399;
  --ct-emerald-fg: #052e16;
  --ct-emerald-soft: rgba(16, 185, 129, 0.15);
  --ct-emerald-border: rgba(52, 211, 153, 0.42);
  --ct-emerald-text: #34d399;
  --ct-indigo-soft: rgba(99, 102, 241, 0.18);
  --ct-indigo-border: rgba(129, 140, 248, 0.36);
  --ct-indigo-text: #a5b4fc;
  --ct-amber-soft: rgba(245, 158, 11, 0.16);
  --ct-amber-border: rgba(251, 191, 36, 0.42);
  --ct-amber-text: #fbbf24;
  --ct-rose-soft: rgba(244, 63, 94, 0.16);
  --ct-rose-border: rgba(251, 113, 133, 0.42);
  --ct-rose-text: #fb7185;
  --ct-link: #60a5fa;
  --ct-shadow: 0 12px 32px rgba(0, 0, 0, 0.55);
}

.jade-cite-shell {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  width: 100%;
  background: var(--ct-bg);
  color: var(--ct-text);
  overflow: hidden;
  font-family: system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
}
.jade-cite-shell:focus { outline: none; }

/* Header Bar */
.jade-cite-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 20px;
  border-bottom: 1px solid var(--ct-divider);
  background: var(--ct-panel-bg);
  flex-shrink: 0;
  flex-wrap: wrap;
}
.jade-cite-brand {
  display: flex;
  align-items: center;
  gap: 10px;
}
.jade-cite-brand-icon {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--ct-emerald-soft);
  border: 1px solid var(--ct-emerald-border);
  color: var(--ct-emerald-text);
  flex-shrink: 0;
}
.jade-cite-title {
  font-size: 16px;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: var(--ct-text);
  white-space: nowrap;
}
.jade-cite-seg {
  display: inline-flex;
  align-items: center;
  padding: 3px;
  border-radius: 9px;
  background: var(--ct-sub-bg);
  border: 1px solid var(--ct-divider);
  gap: 2px;
}
.jade-cite-seg-btn {
  height: 28px;
  padding: 0 12px;
  border-radius: 7px;
  font-size: 12.5px;
  font-weight: 500;
  background: transparent;
  border: 1px solid transparent;
  color: var(--ct-muted);
  cursor: pointer;
  white-space: nowrap;
  transition: all 120ms ease;
}
.jade-cite-seg-btn:hover { color: var(--ct-text); }
.jade-cite-seg-btn.is-active {
  background: var(--ct-panel-bg);
  border-color: var(--ct-border);
  color: var(--ct-text);
  font-weight: 600;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
}
.jade-cite-header-right {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.jade-cite-style-group {
  display: inline-flex;
  align-items: center;
  padding: 3px;
  border-radius: 9px;
  background: var(--ct-sub-bg);
  border: 1px solid var(--ct-divider);
  gap: 2px;
}
.jade-cite-style-btn {
  height: 28px;
  padding: 0 10px;
  border-radius: 7px;
  font-size: 12px;
  font-weight: 500;
  background: transparent;
  border: none;
  color: var(--ct-muted);
  cursor: pointer;
  white-space: nowrap;
  transition: all 120ms ease;
}
.jade-cite-style-btn:hover { color: var(--ct-text); }
.jade-cite-style-btn.is-active {
  background: var(--ct-emerald);
  color: var(--ct-emerald-fg);
  font-weight: 600;
}
.jade-cite-add-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 34px;
  padding: 0 14px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 600;
  background: var(--ct-emerald);
  color: var(--ct-emerald-fg);
  border: 1px solid transparent;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 120ms ease;
}
.jade-cite-add-btn:hover { background: var(--ct-emerald-hover); }
.jade-cite-close-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 30px;
  padding: 0 10px;
  border-radius: 7px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  background: var(--ct-sub-bg);
  border: 1px solid var(--ct-border);
  color: var(--ct-muted);
  cursor: pointer;
}
.jade-cite-close-btn:hover {
  color: var(--ct-text);
  border-color: var(--ct-emerald-border);
}

/* Status Banners */
.jade-cite-banner {
  margin: 10px 20px 0;
  padding: 8px 13px;
  border-radius: 8px;
  font-size: 12.5px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-shrink: 0;
}
.jade-cite-banner.is-ok {
  background: var(--ct-emerald-soft);
  border: 1px solid var(--ct-emerald-border);
  color: var(--ct-emerald-text);
}
.jade-cite-banner.is-warn {
  background: var(--ct-amber-soft);
  border: 1px solid var(--ct-amber-border);
  color: var(--ct-amber-text);
}
.jade-cite-banner.is-err {
  background: var(--ct-rose-soft);
  border: 1px solid var(--ct-rose-border);
  color: var(--ct-rose-text);
}

/* Library 2-Column Body */
.jade-cite-body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 390px minmax(0, 1fr);
  overflow: hidden;
}
.jade-cite-left-col {
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-right: 1px solid var(--ct-divider);
  background: var(--ct-panel-bg);
  overflow: hidden;
}
.jade-cite-controls {
  padding: 14px 16px 12px;
  border-bottom: 1px solid var(--ct-divider);
  display: flex;
  flex-direction: column;
  gap: 10px;
  flex-shrink: 0;
}
.jade-cite-search {
  width: 100%;
  height: 36px;
  padding: 0 12px;
  border-radius: 9px;
  font-size: 13px;
  background: var(--ct-input-bg);
  color: var(--ct-text);
  border: 1px solid var(--ct-border);
  outline: none;
  box-sizing: border-box;
}
.jade-cite-search:focus { border-color: var(--ct-emerald); }
.jade-cite-search::placeholder { color: var(--ct-muted); }
.jade-cite-filters {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.jade-cite-filter-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px;
  border-radius: 7px;
  font-size: 12px;
  font-weight: 500;
  background: var(--ct-sub-bg);
  border: 1px solid var(--ct-divider);
  color: var(--ct-muted);
  cursor: pointer;
  transition: all 120ms ease;
}
.jade-cite-filter-btn:hover { color: var(--ct-text); border-color: var(--ct-border); }
.jade-cite-filter-btn.is-active {
  background: var(--ct-emerald-soft);
  border-color: var(--ct-emerald-border);
  color: var(--ct-emerald-text);
  font-weight: 600;
}
.jade-cite-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: var(--ct-emerald);
}
.jade-cite-filter-cnt {
  font-size: 11px;
  padding: 0 5px;
  border-radius: 5px;
  background: var(--ct-panel-bg);
  color: var(--ct-text-soft);
  font-variant-numeric: tabular-nums;
}
.jade-cite-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 12px 14px 18px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.jade-cite-card {
  width: 100%;
  box-sizing: border-box;
  text-align: left;
  padding: 13px 14px;
  border-radius: 11px;
  background: var(--ct-card-bg);
  border: 1px solid var(--ct-divider);
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 7px;
  transition: background-color 120ms ease, border-color 120ms ease;
}
.jade-cite-card:hover { background: var(--ct-card-hover); border-color: var(--ct-border); }
.jade-cite-card.is-active {
  background: var(--ct-card-active-bg);
  border-color: var(--ct-card-active-border);
  box-shadow: 0 0 0 1px var(--ct-card-active-border) inset;
}
.jade-cite-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.jade-cite-card-tags {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  flex-wrap: wrap;
}
.jade-cite-key-pill {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 6px;
  background: var(--ct-emerald-soft);
  border: 1px solid var(--ct-emerald-border);
  color: var(--ct-emerald-text);
  white-space: nowrap;
}
.jade-cite-venue-pill {
  font-size: 11.5px;
  font-weight: 500;
  padding: 2px 8px;
  border-radius: 6px;
  background: var(--ct-indigo-soft);
  border: 1px solid var(--ct-indigo-border);
  color: var(--ct-indigo-text);
  max-width: 160px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.jade-cite-count-pill {
  font-size: 11px;
  font-weight: 500;
  padding: 2px 8px;
  border-radius: 6px;
  background: var(--ct-sub-bg);
  border: 1px solid var(--ct-divider);
  color: var(--ct-text-soft);
  white-space: nowrap;
  flex-shrink: 0;
}
.jade-cite-card-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--ct-text);
  line-height: 1.38;
  word-break: break-word;
}
.jade-cite-card-authors {
  font-size: 12px;
  color: var(--ct-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Right Inspector */
.jade-cite-inspector {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 20px 26px 28px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  background: var(--ct-bg);
}
.jade-cite-meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.jade-cite-meta-pills {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.jade-cite-doi-pill {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  padding: 3px 9px;
  border-radius: 6px;
  background: var(--ct-indigo-soft);
  border: 1px solid var(--ct-indigo-border);
  color: var(--ct-indigo-text);
  text-decoration: none;
}
.jade-cite-doi-pill:hover { text-decoration: underline; }
.jade-cite-src-pill {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  padding: 3px 10px;
  border-radius: 6px;
  background: var(--ct-sub-bg);
  border: 1px solid var(--ct-divider);
  color: var(--ct-muted);
}
.jade-cite-detail-title {
  font-size: 22px;
  font-weight: 700;
  line-height: 1.3;
  color: var(--ct-text);
  margin: 0;
  word-break: break-word;
}
.jade-cite-detail-sub {
  font-size: 13.5px;
  color: var(--ct-muted);
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.jade-cite-ext-link {
  color: var(--ct-link);
  text-decoration: none;
  font-size: 12.5px;
}
.jade-cite-ext-link:hover { text-decoration: underline; }

/* Formatted Citation Preview Card */
.jade-cite-preview-box {
  padding: 15px 17px;
  border-radius: 11px;
  background: var(--ct-panel-bg);
  border: 1px solid var(--ct-divider);
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.jade-cite-preview-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ct-text-soft);
}
.jade-cite-icon-copy {
  width: 28px;
  height: 28px;
  border-radius: 7px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--ct-sub-bg);
  border: 1px solid var(--ct-divider);
  color: var(--ct-muted);
  cursor: pointer;
}
.jade-cite-icon-copy:hover { color: var(--ct-text); border-color: var(--ct-emerald-border); }
.jade-cite-preview-text {
  font-size: 13.5px;
  line-height: 1.65;
  color: var(--ct-text);
  word-break: break-word;
}

/* Action Toolbar */
.jade-cite-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.jade-cite-primary-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 36px;
  padding: 0 16px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 600;
  background: var(--ct-emerald);
  color: var(--ct-emerald-fg);
  border: 1px solid transparent;
  cursor: pointer;
}
.jade-cite-primary-btn:hover { background: var(--ct-emerald-hover); }
.jade-cite-secondary-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 36px;
  padding: 0 14px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 500;
  background: var(--ct-panel-bg);
  color: var(--ct-text);
  border: 1px solid var(--ct-border);
  cursor: pointer;
}
.jade-cite-secondary-btn:hover {
  background: var(--ct-card-hover);
  border-color: var(--ct-emerald-border);
}

/* Backlinks Section */
.jade-cite-backlinks {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-top: 6px;
  border-top: 1px solid var(--ct-divider);
}
.jade-cite-section-title {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--ct-text);
}
.jade-cite-bl-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 12px;
  border-radius: 9px;
  background: var(--ct-panel-bg);
  border: 1px solid var(--ct-divider);
  text-align: left;
  cursor: pointer;
  width: 100%;
  box-sizing: border-box;
  transition: border-color 120ms ease, background-color 120ms ease;
}
.jade-cite-bl-row:hover {
  border-color: var(--ct-emerald-border);
  background: var(--ct-card-hover);
}
.jade-cite-bl-path {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ct-link);
}
.jade-cite-bl-snip {
  font-size: 12.5px;
  color: var(--ct-muted);
  line-height: 1.5;
  word-break: break-word;
}
.jade-cite-hl {
  color: var(--ct-emerald-text);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-weight: 600;
}

/* Active Document Bibliography Mode */
.jade-cite-doc-mode {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 20px 28px 32px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.jade-cite-doc-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 14px 16px;
  border-radius: 11px;
  background: var(--ct-panel-bg);
  border: 1px solid var(--ct-divider);
}
.jade-cite-doc-meta {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.jade-cite-dirty-pill {
  font-size: 11.5px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 6px;
  background: var(--ct-amber-soft);
  border: 1px solid var(--ct-amber-border);
  color: var(--ct-amber-text);
}
.jade-cite-unres-box {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 15px;
  border-radius: 10px;
  background: var(--ct-amber-soft);
  border: 1px solid var(--ct-amber-border);
  color: var(--ct-amber-text);
}
.jade-cite-unres-pills {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.jade-cite-unres-pill {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  font-weight: 600;
  padding: 3px 9px;
  border-radius: 6px;
  background: var(--ct-panel-bg);
  border: 1px solid var(--ct-amber-border);
  color: var(--ct-amber-text);
}
.jade-cite-bib-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.jade-cite-bib-item {
  padding: 13px 16px;
  border-radius: 10px;
  background: var(--ct-panel-bg);
  border: 1px solid var(--ct-divider);
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.jade-cite-bib-item-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

/* Inline Add BibTeX Drawer */
.jade-cite-add-drawer {
  padding: 18px 22px;
  border-radius: 12px;
  background: var(--ct-panel-bg);
  border: 1px solid var(--ct-emerald-border);
  display: flex;
  flex-direction: column;
  gap: 12px;
  box-shadow: var(--ct-shadow);
}
.jade-cite-add-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.jade-cite-add-title {
  font-size: 15px;
  font-weight: 700;
  color: var(--ct-text);
}
.jade-cite-form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 14px;
}
.jade-cite-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.jade-cite-field.is-full { grid-column: 1 / -1; }
.jade-cite-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--ct-text-soft);
}
.jade-cite-input,
.jade-cite-select {
  height: 34px;
  padding: 0 10px;
  border-radius: 8px;
  font-size: 13px;
  background: var(--ct-input-bg);
  color: var(--ct-text);
  border: 1px solid var(--ct-border);
  outline: none;
  box-sizing: border-box;
  width: 100%;
}
.jade-cite-input:focus,
.jade-cite-select:focus { border-color: var(--ct-emerald); }
.jade-cite-form-err {
  font-size: 12.5px;
  padding: 8px 11px;
  border-radius: 7px;
  background: var(--ct-rose-soft);
  border: 1px solid var(--ct-rose-border);
  color: var(--ct-rose-text);
}
.jade-cite-form-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}

/* Empty State */
.jade-cite-empty {
  padding: 36px 20px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  color: var(--ct-muted);
}
.jade-cite-empty-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--ct-text-soft);
}
.jade-cite-empty-sub {
  font-size: 12.5px;
  max-width: 420px;
  line-height: 1.55;
}

/* Preview / Reading Mode Inline Citation Token & Hover Popover Card */
.jade-cite-token {
  display: inline-block;
  padding: 0 5px;
  margin: 0 1px;
  border-radius: 5px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.88em;
  font-weight: 600;
  background: rgba(16, 185, 129, 0.13);
  color: #047857;
  border: 1px solid rgba(16, 185, 129, 0.35);
  cursor: pointer;
  transition: background-color 120ms ease;
}
.dark .jade-cite-token {
  background: rgba(16, 185, 129, 0.16);
  color: #34d399;
  border-color: rgba(52, 211, 153, 0.40);
}
.jade-cite-token:hover {
  background: rgba(16, 185, 129, 0.24);
}
.jade-cite-token.is-unresolved {
  background: rgba(245, 158, 11, 0.15);
  color: #b45309;
  border-color: rgba(245, 158, 11, 0.42);
}
.dark .jade-cite-token.is-unresolved {
  color: #fbbf24;
}

#${HOVER_CARD_ID} {
  position: fixed;
  z-index: 95;
  width: 340px;
  max-width: calc(100vw - 24px);
  padding: 13px 15px;
  border-radius: 10px;
  background: var(--ct-panel-bg);
  border: 1px solid var(--ct-border);
  box-shadow: var(--ct-shadow);
  color: var(--ct-text);
  display: none;
  flex-direction: column;
  gap: 6px;
  pointer-events: auto;
  font-family: system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
}
#${HOVER_CARD_ID}.is-visible { display: flex; }
.jade-cite-hover-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.jade-cite-hover-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--ct-text);
  line-height: 1.35;
}
.jade-cite-hover-meta {
  font-size: 12px;
  color: var(--ct-muted);
}
.jade-cite-hover-fmt {
  font-size: 12px;
  line-height: 1.5;
  padding: 8px 10px;
  border-radius: 7px;
  background: var(--ct-sub-bg);
  border: 1px solid var(--ct-divider);
  color: var(--ct-text-soft);
  word-break: break-word;
}
`
  document.head.appendChild(st)
}

// ============================================================================
// AutoCite Engine Class
// ============================================================================

class AutoCiteEngine {
  private indexData: CiteIndexResponse | null = null
  private mode: CiteMode = 'library'
  private style: CiteStyle = 'gbt7714'
  private filter: CiteFilter = 'all'
  private searchQuery = ''
  private selectedCitekey = ''

  private addFormOpen = false
  private addSubmitting = false
  private addError = ''
  private addForm = {
    citekey: '',
    entry_type: 'article',
    title: '',
    author: '',
    year: '',
    venue: '',
    doi: '',
    url: '',
    bib_path: 'references.bib',
  }

  private toastKind: '' | 'ok' | 'warn' | 'err' = ''
  private toastText = ''
  private loadSeq = 0
  private loading = false
  private creatingNote = false
  private lastFetchTs = 0

  // Preview hover state
  private hoverCloseTimer: ReturnType<typeof setTimeout> | null = null
  private decorateRaf = 0

  constructor() {
    this.installPreviewHoverListeners()
  }

  private getStore(): any {
    return (globalThis as any).__autoJadeStore
  }

  private getApp(): any {
    return (globalThis as any).__autoJadeApp
  }

  private isOpen(): boolean {
    const st = this.getStore()
    return Boolean(unrefVal(st?.citations_open))
  }

  private getHost(): HTMLElement | null {
    return document.querySelector('.jade-cite-overlay .jade-cite-host') as HTMLElement | null
  }

  private blurBackgroundEditor(): void {
    const ae = document.activeElement as HTMLElement | null
    if (ae && ae.closest('.cm-editor')) {
      try { ae.blur() } catch {}
    }
  }

  private focusShell(): void {
    const shell = document.querySelector('.jade-cite-shell') as HTMLElement | null
    if (shell) {
      try { shell.focus({ preventScroll: true }) } catch {}
    }
  }

  private isExternalModalFocused(e?: KeyboardEvent): boolean {
    const app = this.getApp()
    const st = this.getStore()
    if (app && Boolean(unrefVal(app.cmd_open))) return true
    if (st && Boolean(unrefVal(st.doc_find_open))) return true
    const dialogs = Array.from(document.querySelectorAll('[role="dialog"], [role="alertdialog"]')) as HTMLElement[]
    if (
      dialogs.some((el) => {
        if (el.getAttribute('data-state') === 'closed') return false
        const r = el.getBoundingClientRect()
        return r.width > 0 && r.height > 0
      })
    ) {
      return true
    }
    const target = (e?.target as HTMLElement | null) || (document.activeElement as HTMLElement | null)
    if (
      target &&
      !target.closest('.jade-cite-overlay') &&
      !target.closest('.cm-editor') &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)
    ) {
      return true
    }
    return false
  }

  public onOpenOrRefresh(justOpened: boolean): void {
    ensureStyles()
    if (!this.isOpen()) return
    if (justOpened) {
      this.toastKind = ''
      this.toastText = ''
      this.addError = ''
      this.blurBackgroundEditor()
      this.rerenderIfMounted()
      this.focusShell()
      requestAnimationFrame(() => {
        if (this.isOpen()) {
          this.blurBackgroundEditor()
          this.focusShell()
        }
      })
    }
    void this.refreshIndex(true)
  }

  public async refreshIndex(rerender = true): Promise<CiteIndexResponse | null> {
    const seq = ++this.loadSeq
    this.loading = true
    if (rerender) this.rerenderIfMounted()
    try {
      const resp = (await apiGetJson('/api/citations_index')) as CiteIndexResponse
      if (seq !== this.loadSeq) return null
      if (resp && resp.ok !== false) {
        this.indexData = resp
        this.lastFetchTs = Date.now()
        const entries = resp.entries ?? []
        if (!this.selectedCitekey || !entries.some((e) => e.citekey === this.selectedCitekey)) {
          this.selectedCitekey = entries[0]?.citekey ?? ''
        }
        if (resp.bib_files && resp.bib_files.length > 0 && !this.addFormOpen) {
          this.addForm.bib_path = resp.bib_files[0].path
        }
      }
      return resp
    } catch (err: any) {
      if (seq === this.loadSeq) {
        this.toastKind = 'err'
        this.toastText = String(err?.message ?? err ?? '加载书目索引失败')
      }
      return null
    } finally {
      if (seq === this.loadSeq) {
        this.loading = false
        if (rerender) this.rerenderIfMounted()
        this.schedulePreviewDecorate()
      }
    }
  }

  private async ensureCachedIndex(): Promise<CiteIndexResponse | null> {
    if (this.indexData && Date.now() - this.lastFetchTs < 4000) {
      return this.indexData
    }
    return this.refreshIndex(false)
  }

  private getEntryByKey(key: string): CiteEntry | null {
    const kl = key.toLowerCase()
    for (const e of this.indexData?.entries ?? []) {
      if (e.citekey.toLowerCase() === kl) return e
    }
    return null
  }

  // ---- Active Editor Inspection & Single-Step Ctrl+Z Insertion ----

  private canInsertIntoSourceEditor(): { ok: boolean; reason?: string; key: string; body: string } {
    const st = this.getStore()
    if (!st) return { ok: false, reason: '编辑器状态未就绪', key: '', body: '' }
    const tabCount = Number(unrefVal(st.tab_count) ?? 0)
    const activeKey = String(unrefVal(st.active_key) ?? '')
    const activeBody = String(unrefVal(st.active_body) ?? '')
    const srcShow = Boolean(unrefVal(st.src_show))
    const readMode = Boolean(unrefVal(st.read_mode))
    const preview = Boolean(unrefVal(st.preview))
    const activeRo = String(unrefVal(st.active_ro) ?? '')

    if (tabCount <= 0 || !activeKey) {
      return { ok: false, reason: '当前未打开任何文档，已阻断写入', key: '', body: '' }
    }
    if (readMode || preview || !srcShow || activeRo !== '') {
      return { ok: false, reason: '当前文档处于只读/预览模式，已阻断写入（零写盘），请切换到源码模式后插入', key: activeKey, body: activeBody }
    }
    const bridge = (globalThis as any).__autoEditorBridge
    if (!bridge || typeof bridge.completeRange !== 'function') {
      return { ok: false, reason: '源码编辑器桥未就绪，已阻断写入', key: activeKey, body: activeBody }
    }
    return { ok: true, key: activeKey, body: activeBody }
  }

  public insertCitekeyIntoEditor(citekey: string): boolean {
    const check = this.canInsertIntoSourceEditor()
    if (!check.ok) {
      this.toastKind = 'warn'
      this.toastText = check.reason || '当前无法插入引文'
      this.rerenderIfMounted()
      return false
    }
    const bridge = (globalThis as any).__autoEditorBridge
    const ctx = bridge.caretContext?.(check.key)
    const fromRaw = ctx && ctx.ok && typeof ctx.headRaw === 'number' ? ctx.headRaw : check.body.length
    const toRaw = fromRaw
    const token = `[@${citekey}]`
    const ok = Boolean(bridge.completeRange(check.key, fromRaw, toRaw, token, true))
    if (!ok) {
      this.toastKind = 'err'
      this.toastText = '插入引文失败，未修改原文档'
      this.rerenderIfMounted()
      return false
    }
    this.getApp()?.ActCitationsClose?.()
    return true
  }

  public insertBibliographySection(): boolean {
    const check = this.canInsertIntoSourceEditor()
    if (!check.ok) {
      this.toastKind = 'warn'
      this.toastText = check.reason || '当前无法插入参考文献节'
      this.rerenderIfMounted()
      return false
    }
    const items = this.computeActiveDocBibliography()
    const resolved = items.filter((it) => it.entry !== null)
    if (resolved.length === 0) {
      this.toastKind = 'warn'
      this.toastText = '当前文档暂无可生成的已解析参考文献'
      this.rerenderIfMounted()
      return false
    }
    const mdLines = resolved.map((it, idx) => formatCitation(it.entry!, this.style, idx + 1))
    const prefix = check.body.endsWith('\n\n') ? '' : check.body.endsWith('\n') ? '\n' : '\n\n'
    const section = `${prefix}## 参考文献\n\n${mdLines.join('\n\n')}\n`
    const endPos = check.body.length
    const bridge = (globalThis as any).__autoEditorBridge
    const ok = Boolean(bridge.completeRange(check.key, endPos, endPos, section, true))
    if (!ok) {
      this.toastKind = 'err'
      this.toastText = '插入参考文献节失败，未修改原文档'
      this.rerenderIfMounted()
      return false
    }
    this.getApp()?.ActCitationsClose?.()
    return true
  }

  public copyText(text: string, label: string): void {
    const g = globalThis as any
    if (typeof g.__autoJadeCopyText === 'function') {
      g.__autoJadeCopyText(text)
    } else {
      g.__autoJadeLastCopied = text
      try { navigator.clipboard?.writeText?.(text).catch(() => {}) } catch {}
    }
    this.toastKind = 'ok'
    this.toastText = `已复制${label}`
    this.rerenderIfMounted()
  }

  public openDocAtLine(docPath: string, line1: number): void {
    const app = this.getApp()
    const st = this.getStore()
    if (!docPath || !app) return
    app.ActCitationsOpenDoc?.(docPath)
    const targetNorm = normPath(docPath)
    const startTs = Date.now()
    const tryReveal = () => {
      const activePath = normPath(String(unrefVal(st?.active_path) ?? ''))
      const activeKey = String(unrefVal(st?.active_key) ?? '')
      const activeBody = String(unrefVal(st?.active_body) ?? '')
      if (activePath !== targetNorm || !activeKey) {
        if (Date.now() - startTs < 2500) setTimeout(tryReveal, 35)
        return
      }
      const range = computeLineUtf16Range(activeBody, line1)
      const bridge = (globalThis as any).__autoEditorBridge
      try { bridge?.revealRange?.(activeKey, range.from, range.to) } catch {}
      try { st?.CursorUpdate?.(Math.max(1, Number(line1) || 1), 1) } catch {}
      setTimeout(() => {
        const cmLines = Array.from(document.querySelectorAll('.jade-editor-stage .cm-content .cm-line')) as HTMLElement[]
        const activeLineEl =
          (document.querySelector('.jade-editor-stage .cm-activeLine') as HTMLElement | null) ||
          cmLines[Math.min(cmLines.length - 1, Math.max(0, (Number(line1) || 1) - 1))] ||
          null
        if (activeLineEl) {
          activeLineEl.classList.remove('jade-block-pulse')
          void activeLineEl.offsetWidth
          activeLineEl.classList.add('jade-block-pulse')
        }
      }, 60)
    }
    setTimeout(tryReveal, 35)
  }

  public async openOrCreateLiteratureNote(entry: CiteEntry): Promise<void> {
    if (entry.note_path) {
      this.openDocAtLine(entry.note_path, 1)
      return
    }
    if (this.creatingNote) return
    this.creatingNote = true
    this.toastKind = ''
    this.toastText = ''
    this.rerenderIfMounted()
    try {
      const resp = await apiPostJson('/api/citation_create_note', {
        citekey: entry.citekey,
        folder: 'literature',
      })
      if (!resp || resp.ok === false) {
        if (resp?.status === 'exists' && resp?.path) {
          this.toastKind = 'warn'
          this.toastText = `文献笔记已存在：${resp.path}`
          await this.refreshIndex(true)
        } else {
          this.toastKind = 'err'
          this.toastText = resp?.error || '创建文献笔记失败'
        }
      } else {
        const np = String(resp.path || '')
        this.toastKind = 'ok'
        this.toastText = `已排他创建文献笔记：${np}`
        this.getApp()?.ActCitationsRefreshWs?.()
        await this.refreshIndex(true)
      }
    } catch (err: any) {
      this.toastKind = 'err'
      this.toastText = String(err?.message ?? err ?? '创建文献笔记异常')
    } finally {
      this.creatingNote = false
      this.rerenderIfMounted()
    }
  }

  public async submitAddBib(): Promise<void> {
    if (this.addSubmitting) return
    const ckey = this.addForm.citekey.trim().replace(/^@/, '')
    const title = this.addForm.title.trim()
    if (!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,95}$/.test(ckey)) {
      this.addError = 'citekey 须以字母或数字开头，仅允许 [A-Za-z0-9_.:-]'
      this.rerenderIfMounted()
      return
    }
    if (!title) {
      this.addError = '请输入文献标题'
      this.rerenderIfMounted()
      return
    }
    const bibPath = (this.addForm.bib_path || 'references.bib').trim()
    const matchBib = (this.indexData?.bib_files ?? []).find((b) => b.path === bibPath)
    const expectedVersion = matchBib ? matchBib.version : ''

    this.addSubmitting = true
    this.addError = ''
    this.rerenderIfMounted()
    try {
      const resp = await apiPostJson('/api/citation_add_bib', {
        citekey: ckey,
        entry_type: this.addForm.entry_type || 'article',
        title,
        author: this.addForm.author.trim(),
        year: this.addForm.year.trim(),
        venue: this.addForm.venue.trim(),
        doi: this.addForm.doi.trim(),
        url: this.addForm.url.trim(),
        bib_path: bibPath,
        expected_version: expectedVersion,
      })
      if (!resp || resp.ok === false) {
        this.addError = resp?.error || '写入 BibTeX 失败'
      } else {
        this.addFormOpen = false
        this.addError = ''
        this.selectedCitekey = String(resp.citekey || ckey)
        this.addForm = {
          citekey: '',
          entry_type: 'article',
          title: '',
          author: '',
          year: '',
          venue: '',
          doi: '',
          url: '',
          bib_path: String(resp.bib_path || bibPath),
        }
        this.toastKind = 'ok'
        this.toastText =
          resp.status === 'created'
            ? `已新建 ${resp.bib_path} 并添加 @${resp.citekey}`
            : `已安全追加 @${resp.citekey} 至 ${resp.bib_path} 第 ${resp.line} 行`
        this.getApp()?.ActCitationsRefreshWs?.()
        await this.refreshIndex(true)
        this.focusShell()
      }
    } catch (err: any) {
      this.addError = String(err?.message ?? err ?? '请求异常')
    } finally {
      this.addSubmitting = false
      this.rerenderIfMounted()
    }
  }

  // ---- Active Document In-Memory Bibliography ----

  public computeActiveDocBibliography(): ActiveDocCiteItem[] {
    const st = this.getStore()
    const body = String(unrefVal(st?.active_body) ?? '')
    const hits = extractDocCitationsInMemory(body)
    const map = new Map<string, ActiveDocCiteItem>()
    const order: ActiveDocCiteItem[] = []
    for (const h of hits) {
      const lk = h.citekey.toLowerCase()
      const existing = map.get(lk)
      if (existing) {
        existing.occurrences++
      } else {
        const entry = this.getEntryByKey(h.citekey)
        const item: ActiveDocCiteItem = {
          citekey: entry ? entry.citekey : h.citekey,
          firstLine: h.line,
          occurrences: 1,
          entry,
        }
        map.set(lk, item)
        order.push(item)
      }
    }
    return order
  }

  // ---- Source Mode [@ Autocomplete Integration ----

  public async checkCiteAutocomplete(
    ctx: { ok: boolean; prefix: string; after: string; headRaw: number },
    posX: number,
    computeAcY: (count: number) => number,
    app: any,
  ): Promise<boolean> {
    const prefix = ctx.prefix || ''
    const after = ctx.after || ''
    // Exclude [[ wikilink trigger
    if (/\[\[[^\]]*$/.test(prefix)) return false
    const m = /\[(?:[^\[\]]*;\s*)?@([A-Za-z0-9_.:-]*)$/.exec(prefix)
    if (!m) return false

    const q = (m[1] || '').toLowerCase()
    const idx = await this.ensureCachedIndex()
    const entries = idx?.entries ?? []
    if (entries.length === 0) return false

    const hasCloseBracket = after.startsWith(']')
    const fromRaw = ctx.headRaw - (1 + m[1].length) // start of '@prefix'
    const toRaw = ctx.headRaw + (hasCloseBracket ? 1 : 0)

    const ranked: Array<{ score: number; item: any }> = []
    for (const e of entries) {
      const ckL = e.citekey.toLowerCase()
      const tL = (e.title || '').toLowerCase()
      const aL = (e.author || '').toLowerCase()
      const yL = (e.year || '').toLowerCase()
      let score = 0
      if (!q) score = 100
      else if (ckL === q) score = 1000
      else if (ckL.startsWith(q)) score = 800
      else if (ckL.includes(q)) score = 600
      else if (tL.includes(q) || aL.includes(q) || yL.includes(q)) score = 400
      if (score === 0) continue
      const subParts = [e.title, e.year].filter(Boolean)
      ranked.push({
        score,
        item: {
          kind: 'citation',
          label: '@' + e.citekey,
          sub: subParts.join(' · ') || e.source_file,
          insert: '@' + e.citekey + ']',
        },
      })
    }
    ranked.sort((a, b) => b.score - a.score)
    const slice = ranked.slice(0, 12).map((x) => x.item)
    const posY = computeAcY(slice.length)
    document.documentElement.style.setProperty('--jade-ac-x', posX + 'px')
    document.documentElement.style.setProperty('--jade-ac-y', posY + 'px')
    app.AcUpdate?.(slice.length > 0, 'citation', m[1] || '', fromRaw, toRaw, posX, posY, slice)
    return true
  }

  // ---- Preview / Reading Mode [@citekey] Token Decoration & Hover Card ----

  public schedulePreviewDecorate(): void {
    if (typeof document === 'undefined') return
    if (this.decorateRaf) cancelAnimationFrame(this.decorateRaf)
    this.decorateRaf = requestAnimationFrame(() => {
      this.decorateRaf = 0
      this.decoratePreviewContainers()
    })
  }

  private decoratePreviewContainers(): void {
    ensureStyles()
    const containers = Array.from(
      document.querySelectorAll('.jade-editor-stage .jade-read-inner, .jade-split-pane .jade-read-inner'),
    ) as HTMLElement[]
    if (containers.length === 0) return

    const citeRe = /\[(@[A-Za-z0-9][A-Za-z0-9_.:-]*(?:[^\[\]]*;[ \t]*@[A-Za-z0-9][A-Za-z0-9_.:-]*)*[^\[\]]*)\]/g

    for (const root of containers) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
      const nodes: Text[] = []
      let cur = walker.nextNode()
      while (cur) {
        const parent = cur.parentElement
        if (
          parent &&
          !parent.closest('code, pre, script, style, .jade-cite-token, .katex, .mermaid') &&
          cur.nodeValue &&
          cur.nodeValue.includes('[@')
        ) {
          nodes.push(cur as Text)
        }
        cur = walker.nextNode()
      }
      for (const tn of nodes) {
        const val = tn.nodeValue || ''
        citeRe.lastIndex = 0
        if (!citeRe.test(val)) continue
        citeRe.lastIndex = 0
        const frag = document.createDocumentFragment()
        let lastIdx = 0
        let m: RegExpExecArray | null
        while ((m = citeRe.exec(val)) !== null) {
          if (m.index > lastIdx) {
            frag.appendChild(document.createTextNode(val.slice(lastIdx, m.index)))
          }
          const inner = m[1]
          const keyMatch = /^@([A-Za-z0-9][A-Za-z0-9_.:-]*)/.exec(inner)
          const firstKey = keyMatch ? keyMatch[1].replace(/[.:]+$/, '') : ''
          const span = document.createElement('span')
          const resolved = this.indexData ? Boolean(this.getEntryByKey(firstKey)) : true
          span.className = 'jade-cite-token' + (resolved ? '' : ' is-unresolved')
          span.setAttribute('data-citekey', firstKey)
          span.textContent = m[0]
          frag.appendChild(span)
          lastIdx = m.index + m[0].length
        }
        if (lastIdx < val.length) {
          frag.appendChild(document.createTextNode(val.slice(lastIdx)))
        }
        tn.parentNode?.replaceChild(frag, tn)
      }
    }
  }

  private ensureHoverCard(): HTMLElement {
    ensureStyles()
    let el = document.getElementById(HOVER_CARD_ID) as HTMLElement | null
    if (!el) {
      el = document.createElement('div')
      el.id = HOVER_CARD_ID
      el.setAttribute('role', 'tooltip')
      document.body.appendChild(el)
    }
    return el
  }

  public hideHoverCard(): void {
    if (this.hoverCloseTimer) {
      clearTimeout(this.hoverCloseTimer)
      this.hoverCloseTimer = null
    }
    const el = document.getElementById(HOVER_CARD_ID)
    if (el) el.classList.remove('is-visible')
  }

  private async showHoverCardForToken(tokenEl: HTMLElement): Promise<void> {
    const key = (tokenEl.getAttribute('data-citekey') || '').trim()
    if (!key) return
    await this.ensureCachedIndex()
    const entry = this.getEntryByKey(key)
    const card = this.ensureHoverCard()
    const rect = tokenEl.getBoundingClientRect()
    const vw = window.innerWidth || 1280
    const vh = window.innerHeight || 800
    const left = Math.max(12, Math.min(Math.round(rect.left), vw - 356))
    let top = Math.round(rect.bottom + 8)
    if (top + 170 > vh - 24) top = Math.max(12, Math.round(rect.top - 170))
    card.style.left = left + 'px'
    card.style.top = top + 'px'

    if (!entry) {
      card.innerHTML = `
        <div class="jade-cite-hover-top">
          <span class="jade-cite-unres-pill">@${escapeHtml(key)}</span>
          <span class="jade-cite-hover-meta">未解析引文</span>
        </div>
        <div class="jade-cite-hover-meta">当前工作区 .bib / .csl.json 或文献笔记中未找到此 citekey（纯只读提示，零写盘）。</div>
      `
    } else {
      const venueYear = [entry.venue, entry.year].filter(Boolean).join(' · ')
      const fmtText = formatCitation(entry, this.style, 1)
      card.innerHTML = `
        <div class="jade-cite-hover-top">
          <span class="jade-cite-key-pill">@${escapeHtml(entry.citekey)}</span>
          ${venueYear ? `<span class="jade-cite-venue-pill">${escapeHtml(venueYear)}</span>` : ''}
        </div>
        <div class="jade-cite-hover-title">${escapeHtml(entry.title)}</div>
        ${entry.author ? `<div class="jade-cite-hover-meta">${escapeHtml(entry.author)}</div>` : ''}
        <div class="jade-cite-hover-fmt">${escapeHtml(fmtText)}</div>
      `
    }
    card.classList.add('is-visible')
  }

  private installPreviewHoverListeners(): void {
    if (typeof document === 'undefined') return
    document.addEventListener(
      'mouseover',
      (e: MouseEvent) => {
        const t = e.target as HTMLElement | null
        if (!t) return
        if (t.closest?.(`#${HOVER_CARD_ID}`)) {
          if (this.hoverCloseTimer) {
            clearTimeout(this.hoverCloseTimer)
            this.hoverCloseTimer = null
          }
          return
        }
        const tok = t.closest?.('.jade-cite-token') as HTMLElement | null
        if (!tok) return
        if (this.hoverCloseTimer) {
          clearTimeout(this.hoverCloseTimer)
          this.hoverCloseTimer = null
        }
        void this.showHoverCardForToken(tok)
      },
      true,
    )
    document.addEventListener(
      'mouseout',
      (e: MouseEvent) => {
        const t = e.target as HTMLElement | null
        const rel = e.relatedTarget as HTMLElement | null
        if (!t) return
        if (t.closest?.(`.jade-cite-token, #${HOVER_CARD_ID}`)) {
          if (rel && rel.closest?.(`.jade-cite-token, #${HOVER_CARD_ID}`)) return
          if (this.hoverCloseTimer) clearTimeout(this.hoverCloseTimer)
          this.hoverCloseTimer = setTimeout(() => {
            this.hoverCloseTimer = null
            this.hideHoverCard()
          }, 120)
        }
      },
      true,
    )
    document.addEventListener(
      'click',
      (e: MouseEvent) => {
        const t = e.target as HTMLElement | null
        if (t && t.closest?.('.jade-cite-token')) {
          const key = t.closest('.jade-cite-token')?.getAttribute('data-citekey') || ''
          this.hideHoverCard()
          if (key) {
            this.selectedCitekey = key
            this.mode = 'library'
            this.getApp()?.ActCitationsOpen?.()
          }
        }
      },
      true,
    )
  }

  // ---- Keyboard Handling (Escape Layered Close & Focus Isolation) ----

  public handleKeydown(e: KeyboardEvent): boolean {
    if (!this.isOpen()) return false
    if (this.isExternalModalFocused(e)) return false
    if (e.ctrlKey || e.metaKey || e.altKey) return false

    this.blurBackgroundEditor()

    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      if (this.addFormOpen) {
        this.addFormOpen = false
        this.addError = ''
        this.rerenderIfMounted()
        this.focusShell()
        return true
      }
      this.getApp()?.ActCitationsClose?.()
      return true
    }
    return false
  }

  // ---- Rendering ----

  private getFilteredEntries(): CiteEntry[] {
    const entries = this.indexData?.entries ?? []
    const q = this.searchQuery.trim().toLowerCase()
    return entries.filter((e) => {
      if (this.filter === 'cited' && e.citation_count <= 0) return false
      if (this.filter === 'uncited' && e.citation_count > 0) return false
      if (this.filter === 'has-note' && !e.note_path) return false
      if (q) {
        const hay = `${e.citekey} ${e.title} ${e.author} ${e.year} ${e.venue} ${e.doi}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }

  private renderHighlightedSnippet(snippet: string, citekey: string): string {
    const escaped = escapeHtml(snippet)
    const token = `@${escapeHtml(citekey)}`
    if (!token || !escaped.includes(token)) return escaped
    return escaped.split(token).join(`<span class="jade-cite-hl">${token}</span>`)
  }

  private renderLibraryListHtml(): string {
    const entries = this.indexData?.entries ?? []
    if (this.loading && entries.length === 0) {
      return `<div class="jade-cite-empty"><div class="jade-cite-empty-sub">正在索引工作区书目库…</div></div>`
    }
    if (entries.length === 0) {
      return `
        <div class="jade-cite-empty">
          <div class="jade-cite-empty-title">暂无学术书目</div>
          <div class="jade-cite-empty-sub">在工作区放入 .bib / .csl.json 文件，或点击右上角「+ 新增 BibTeX」创建首个条目。</div>
        </div>
      `
    }
    const filtered = this.getFilteredEntries()
    if (filtered.length === 0) {
      return `<div class="jade-cite-empty"><div class="jade-cite-empty-sub">无匹配当前搜索或筛选条件的书目</div></div>`
    }
    return filtered
      .map((e) => {
        const isActive = e.citekey === this.selectedCitekey
        const venueTag = [e.venue, e.year].filter(Boolean).join(' ')
        const citeBadge = e.citation_count > 0 ? `被 ${e.citation_count} 篇引用` : '未引用'
        const authLine = [e.author, e.year].filter(Boolean).join(' · ')
        return `
          <button type="button" class="jade-cite-card${isActive ? ' is-active' : ''}" data-select-citekey="${escapeHtml(e.citekey)}">
            <div class="jade-cite-card-top">
              <div class="jade-cite-card-tags">
                <span class="jade-cite-key-pill">@${escapeHtml(e.citekey)}</span>
                ${venueTag ? `<span class="jade-cite-venue-pill" title="${escapeHtml(venueTag)}">${escapeHtml(venueTag)}</span>` : ''}
              </div>
              <span class="jade-cite-count-pill">${escapeHtml(citeBadge)}</span>
            </div>
            <div class="jade-cite-card-title">${escapeHtml(e.title)}</div>
            <div class="jade-cite-card-authors">${escapeHtml(authLine || e.source_file)}</div>
          </button>
        `
      })
      .join('')
  }

  private renderAddDrawerHtml(): string {
    const bibFiles = this.indexData?.bib_files ?? []
    const bibHint = bibFiles.length > 0 ? `已有书目库：${bibFiles.map((b) => b.path).join(', ')}` : '默认将排他新建 references.bib'
    const typeOptions = ENTRY_TYPES.map(
      (t) => `<option value="${t}"${this.addForm.entry_type === t ? ' selected' : ''}>@${t}</option>`,
    ).join('')
    return `
      <div class="jade-cite-add-drawer" role="region" aria-label="新增 BibTeX 条目">
        <div class="jade-cite-add-head">
          <span class="jade-cite-add-title">+ 新增 BibTeX 条目</span>
          <button type="button" class="jade-cite-close-btn jade-cite-add-cancel">取消 (ESC)</button>
        </div>
        ${this.addError ? `<div class="jade-cite-form-err" role="alert">${escapeHtml(this.addError)}</div>` : ''}
        <div class="jade-cite-form-grid">
          <div class="jade-cite-field">
            <label class="jade-cite-label">Citekey *</label>
            <input type="text" class="jade-cite-input" data-add-field="citekey" value="${escapeHtml(this.addForm.citekey)}" placeholder="如：vaswani2017attention" />
          </div>
          <div class="jade-cite-field">
            <label class="jade-cite-label">条目类型</label>
            <select class="jade-cite-select" data-add-field="entry_type">${typeOptions}</select>
          </div>
          <div class="jade-cite-field is-full">
            <label class="jade-cite-label">标题 *</label>
            <input type="text" class="jade-cite-input" data-add-field="title" value="${escapeHtml(this.addForm.title)}" placeholder="论文或专著标题" />
          </div>
          <div class="jade-cite-field is-full">
            <label class="jade-cite-label">作者（多位作者可用 and 分隔）</label>
            <input type="text" class="jade-cite-input" data-add-field="author" value="${escapeHtml(this.addForm.author)}" placeholder="如：Ashish Vaswani and Noam Shazeer" />
          </div>
          <div class="jade-cite-field">
            <label class="jade-cite-label">年份</label>
            <input type="text" class="jade-cite-input" data-add-field="year" value="${escapeHtml(this.addForm.year)}" placeholder="如：2024" />
          </div>
          <div class="jade-cite-field">
            <label class="jade-cite-label">期刊 / 会议 / 出版社</label>
            <input type="text" class="jade-cite-input" data-add-field="venue" value="${escapeHtml(this.addForm.venue)}" placeholder="如：NeurIPS" />
          </div>
          <div class="jade-cite-field">
            <label class="jade-cite-label">DOI</label>
            <input type="text" class="jade-cite-input" data-add-field="doi" value="${escapeHtml(this.addForm.doi)}" placeholder="如：10.48550/arXiv.1706.03762" />
          </div>
          <div class="jade-cite-field">
            <label class="jade-cite-label">URL</label>
            <input type="text" class="jade-cite-input" data-add-field="url" value="${escapeHtml(this.addForm.url)}" placeholder="https://..." />
          </div>
          <div class="jade-cite-field is-full">
            <label class="jade-cite-label">目标 .bib 文件（${escapeHtml(bibHint)}）</label>
            <input type="text" class="jade-cite-input" data-add-field="bib_path" value="${escapeHtml(this.addForm.bib_path)}" placeholder="references.bib" />
          </div>
        </div>
        <div class="jade-cite-form-actions">
          <button type="button" class="jade-cite-secondary-btn jade-cite-add-cancel">取消</button>
          <button type="button" class="jade-cite-primary-btn jade-cite-add-submit" ${this.addSubmitting ? 'disabled' : ''}>${this.addSubmitting ? '正在保存…' : '确认写入 BibTeX'}</button>
        </div>
      </div>
    `
  }

  private renderInspectorHtml(): string {
    if (this.addFormOpen) {
      return this.renderAddDrawerHtml()
    }
    const entry = this.getEntryByKey(this.selectedCitekey) || (this.indexData?.entries ?? [])[0] || null
    if (!entry) {
      return `
        <div class="jade-cite-empty">
          <div class="jade-cite-empty-title">选择文献查看引文格式与反链</div>
          <div class="jade-cite-empty-sub">支持本地 BibTeX (.bib)、CSL-JSON (.csl.json) 与含 citekey 的文献笔记，一键切换 GB/T 7714-2015 / APA 7th / IEEE 引文格式。</div>
        </div>
      `
    }

    const doiUrl = sanitizeDoiUrl(entry.doi)
    const doiHtml = entry.doi
      ? doiUrl
        ? `<a class="jade-cite-doi-pill" href="${escapeHtml(doiUrl)}" target="_blank" rel="noopener noreferrer">DOI: ${escapeHtml(entry.doi)}</a>`
        : `<span class="jade-cite-doi-pill">DOI: ${escapeHtml(entry.doi)}</span>`
      : ''

    const safeUrl = sanitizeSafeUrl(entry.url)
    const urlHtml = safeUrl
      ? `<a class="jade-cite-ext-link" href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">原文链接 ↗</a>`
      : ''

    const formatted = formatCitation(entry, this.style, 1)
    const noteBtnLabel = entry.note_path ? '打开文献笔记' : '打开/创建文献笔记'
    const backlinks = entry.cited_by ?? []
    const backlinksHtml =
      backlinks.length === 0
        ? `<div class="jade-cite-empty-sub">当前工作区尚无文档引用 [@${escapeHtml(entry.citekey)}]。点击上方「插入 [@${escapeHtml(entry.citekey)}]」立即引用。</div>`
        : backlinks
            .map(
              (bl) => `
                <button type="button" class="jade-cite-bl-row" data-jump-path="${escapeHtml(bl.path)}" data-jump-line="${bl.line}">
                  <span class="jade-cite-bl-path">${escapeHtml(bl.path)} : 第 ${bl.line} 行 ↗</span>
                  <span class="jade-cite-bl-snip">${this.renderHighlightedSnippet(bl.snippet, entry.citekey)}</span>
                </button>
              `,
            )
            .join('')

    return `
      <div class="jade-cite-meta-row">
        <div class="jade-cite-meta-pills">
          <span class="jade-cite-key-pill">@${escapeHtml(entry.citekey)}</span>
          ${doiHtml}
        </div>
        <span class="jade-cite-src-pill">${escapeHtml(entry.source_file)} : 第 ${entry.line} 行</span>
      </div>
      <h2 class="jade-cite-detail-title">${escapeHtml(entry.title)}</h2>
      <div class="jade-cite-detail-sub">
        <span>${escapeHtml([entry.author, entry.venue, entry.year].filter(Boolean).join(' · ') || '（无作者/年份信息）')}</span>
        ${urlHtml}
      </div>
      <div class="jade-cite-preview-box">
        <div class="jade-cite-preview-head">
          <span class="jade-cite-preview-style-label">${escapeHtml(styleLabelOf(this.style))} 引文预览</span>
          <button type="button" class="jade-cite-icon-copy jade-cite-copy-fmt-btn" title="复制格式化引文" aria-label="复制格式化引文">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>
          </button>
        </div>
        <div class="jade-cite-preview-text">${escapeHtml(formatted)}</div>
      </div>
      <div class="jade-cite-actions">
        <button type="button" class="jade-cite-primary-btn jade-cite-insert-btn">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>
          插入 [@${escapeHtml(entry.citekey)}]
        </button>
        <button type="button" class="jade-cite-secondary-btn jade-cite-note-btn" ${this.creatingNote ? 'disabled' : ''}>
          ${escapeHtml(noteBtnLabel)}
        </button>
        <button type="button" class="jade-cite-secondary-btn jade-cite-copy-fmt-btn">复制引文</button>
      </div>
      <div class="jade-cite-backlinks">
        <div class="jade-cite-section-title">被以下 ${backlinks.length} 篇笔记引用</div>
        ${backlinksHtml}
      </div>
    `
  }

  private renderActiveDocModeHtml(): string {
    const st = this.getStore()
    const activePath = String(unrefVal(st?.active_path) ?? '')
    const activeDirty = Boolean(unrefVal(st?.active_dirty))
    const items = this.computeActiveDocBibliography()
    const resolved = items.filter((it) => it.entry !== null)
    const unresolved = items.filter((it) => it.entry === null)

    if (this.addFormOpen) {
      return `<div class="jade-cite-doc-mode">${this.renderAddDrawerHtml()}</div>`
    }

    const unresHtml =
      unresolved.length > 0
        ? `
          <div class="jade-cite-unres-box" role="alert">
            <div class="jade-cite-section-title">⚠ 检测到 ${unresolved.length} 个未解析引文（工作区书目库中缺失）</div>
            <div class="jade-cite-unres-pills">
              ${unresolved
                .map(
                  (u) =>
                    `<span class="jade-cite-unres-pill" data-unresolved-key="${escapeHtml(u.citekey)}">@${escapeHtml(u.citekey)} · 第 ${u.firstLine} 行</span>`,
                )
                .join('')}
            </div>
          </div>
        `
        : ''

    const listHtml =
      resolved.length === 0
        ? `
          <div class="jade-cite-empty">
            <div class="jade-cite-empty-title">当前文档暂无已解析引文</div>
            <div class="jade-cite-empty-sub">在活动文档中写入 [@citekey] 或复合引用 [@k1; @k2, p. 12]，此处将直接读取内存缓冲实时生成标准参考文献表（零写盘）。</div>
          </div>
        `
        : `
          <div class="jade-cite-bib-list">
            ${resolved
              .map((it, idx) => {
                const formatted = formatCitation(it.entry!, this.style, idx + 1)
                return `
                  <div class="jade-cite-bib-item" data-doc-citekey="${escapeHtml(it.citekey)}">
                    <div class="jade-cite-bib-item-top">
                      <span class="jade-cite-key-pill">@${escapeHtml(it.citekey)}</span>
                      <span class="jade-cite-count-pill">首次出现：第 ${it.firstLine} 行 · 引用 ${it.occurrences} 次</span>
                    </div>
                    <div class="jade-cite-preview-text">${escapeHtml(formatted)}</div>
                  </div>
                `
              })
              .join('')}
          </div>
        `

    return `
      <div class="jade-cite-doc-mode">
        <div class="jade-cite-doc-head">
          <div class="jade-cite-doc-meta">
            <span class="jade-cite-section-title">活动文档：${escapeHtml(activePath || '（未命名 / 未打开）')}</span>
            ${activeDirty ? `<span class="jade-cite-dirty-pill">未保存草稿 · 实时内存解析（零写盘）</span>` : `<span class="jade-cite-count-pill">纯只读内存解析</span>`}
            <span class="jade-cite-count-pill">已解析 ${resolved.length} 条 · 格式 ${escapeHtml(styleLabelOf(this.style))}</span>
          </div>
          <div class="jade-cite-actions">
            <button type="button" class="jade-cite-secondary-btn jade-cite-doc-copy-btn">复制参考文献表</button>
            <button type="button" class="jade-cite-primary-btn jade-cite-doc-insert-btn">插入参考文献节到文档末尾</button>
          </div>
        </div>
        ${unresHtml}
        ${listHtml}
      </div>
    `
  }

  private wireCardClicks(host: HTMLElement): void {
    host.querySelectorAll('.jade-cite-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ck = (btn as HTMLElement).getAttribute('data-select-citekey') || ''
        if (ck) {
          this.selectedCitekey = ck
          this.addFormOpen = false
          this.rerenderIfMounted()
        }
      })
    })
  }

  private rerenderIfMounted(): void {
    const host = this.getHost()
    if (!host) return
    this.renderInto(host)
  }

  private renderInto(host: HTMLElement): void {
    const idx = this.indexData
    const entries = idx?.entries ?? []
    const stats = idx?.stats ?? {
      total_entries: entries.length,
      cited_entries: 0,
      uncited_entries: 0,
      with_notes: 0,
      total_citations: 0,
      unresolved_count: 0,
      bib_file_count: 0,
      warning_count: 0,
    }
    const activeDocItems = this.computeActiveDocBibliography()

    // Preserve active input focus across rerenders
    const prevAe = document.activeElement as HTMLInputElement | HTMLSelectElement | null
    const prevSearch = Boolean(prevAe?.classList.contains('jade-cite-search'))
    const prevAddField = prevAe?.getAttribute?.('data-add-field') || ''
    const prevSel = prevAe && 'selectionStart' in prevAe ? (prevAe as HTMLInputElement).selectionStart : null

    const banners: string[] = []
    if (idx && idx.parse_warnings && idx.parse_warnings.length > 0) {
      const firstWarn = idx.parse_warnings[0]
      banners.push(`
        <div class="jade-cite-banner is-warn" role="alert">
          <span>⚠ 检测到 ${idx.parse_warnings.length} 条书目解析告警（已安全隔离，不影响其余有效文献）：${escapeHtml(firstWarn.file)} 第 ${firstWarn.line} 行 — ${escapeHtml(firstWarn.message)}</span>
        </div>
      `)
    }
    if (this.toastText) {
      const cls = this.toastKind === 'ok' ? 'is-ok' : this.toastKind === 'warn' ? 'is-warn' : 'is-err'
      banners.push(`
        <div class="jade-cite-banner ${cls}" role="status">
          <span>${escapeHtml(this.toastText)}</span>
        </div>
      `)
    }

    const bodyHtml =
      this.mode === 'library'
        ? `
          <div class="jade-cite-body">
            <div class="jade-cite-left-col">
              <div class="jade-cite-controls">
                <input type="text" class="jade-cite-search" value="${escapeHtml(this.searchQuery)}" placeholder="搜索标题、作者、@citekey、年份或期刊..." aria-label="搜索书目" />
                <div class="jade-cite-filters" role="tablist">
                  <button type="button" class="jade-cite-filter-btn${this.filter === 'all' ? ' is-active' : ''}" data-filter="all">
                    ${this.filter === 'all' ? '<span class="jade-cite-dot"></span>' : ''}全部
                  </button>
                  <button type="button" class="jade-cite-filter-btn${this.filter === 'cited' ? ' is-active' : ''}" data-filter="cited">
                    已引用 <span class="jade-cite-filter-cnt">${stats.cited_entries}</span>
                  </button>
                  <button type="button" class="jade-cite-filter-btn${this.filter === 'uncited' ? ' is-active' : ''}" data-filter="uncited">
                    未引用 <span class="jade-cite-filter-cnt">${stats.uncited_entries}</span>
                  </button>
                  <button type="button" class="jade-cite-filter-btn${this.filter === 'has-note' ? ' is-active' : ''}" data-filter="has-note">
                    有文献笔记 <span class="jade-cite-filter-cnt">${stats.with_notes}</span>
                  </button>
                </div>
              </div>
              <div class="jade-cite-list">${this.renderLibraryListHtml()}</div>
            </div>
            <div class="jade-cite-inspector">${this.renderInspectorHtml()}</div>
          </div>
        `
        : this.renderActiveDocModeHtml()

    host.innerHTML = `
      <div class="jade-cite-shell" tabindex="-1">
        <div class="jade-cite-header">
          <div class="jade-cite-brand">
            <span class="jade-cite-brand-icon" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>
            </span>
            <span class="jade-cite-title">AutoCite 学术书目与引用工作台</span>
          </div>
          <div class="jade-cite-seg" role="tablist">
            <button type="button" class="jade-cite-seg-btn${this.mode === 'library' ? ' is-active' : ''}" data-mode="library">全库书目 (${entries.length})</button>
            <button type="button" class="jade-cite-seg-btn${this.mode === 'active-doc' ? ' is-active' : ''}" data-mode="active-doc">本文参考文献 (${activeDocItems.length})</button>
          </div>
          <div class="jade-cite-header-right">
            <div class="jade-cite-style-group" role="radiogroup" aria-label="引文格式">
              <button type="button" class="jade-cite-style-btn${this.style === 'gbt7714' ? ' is-active' : ''}" data-style="gbt7714">GB/T 7714</button>
              <button type="button" class="jade-cite-style-btn${this.style === 'apa' ? ' is-active' : ''}" data-style="apa">APA 7th</button>
              <button type="button" class="jade-cite-style-btn${this.style === 'ieee' ? ' is-active' : ''}" data-style="ieee">IEEE</button>
            </div>
            <button type="button" class="jade-cite-add-btn">+ 新增 BibTeX</button>
            <button type="button" class="jade-cite-close-btn" aria-label="关闭 AutoCite">ESC</button>
          </div>
        </div>
        ${banners.join('')}
        ${bodyHtml}
      </div>
    `

    // Wire header actions
    host.querySelector('.jade-cite-close-btn')?.addEventListener('click', () => {
      this.getApp()?.ActCitationsClose?.()
    })
    host.querySelector('.jade-cite-add-btn')?.addEventListener('click', () => {
      this.addFormOpen = !this.addFormOpen
      this.addError = ''
      this.rerenderIfMounted()
      if (this.addFormOpen) {
        const firstInp = host.querySelector('[data-add-field="citekey"]') as HTMLInputElement | null
        firstInp?.focus()
      }
    })
    host.querySelectorAll('.jade-cite-seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const m = (btn as HTMLElement).getAttribute('data-mode') as CiteMode
        if (m === 'library' || m === 'active-doc') {
          this.mode = m
          this.addFormOpen = false
          this.rerenderIfMounted()
        }
      })
    })
    host.querySelectorAll('.jade-cite-style-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = (btn as HTMLElement).getAttribute('data-style') as CiteStyle
        if (s === 'gbt7714' || s === 'apa' || s === 'ieee') {
          this.style = s
          this.rerenderIfMounted()
        }
      })
    })

    // Wire library search & filter
    const searchInp = host.querySelector('.jade-cite-search') as HTMLInputElement | null
    searchInp?.addEventListener('input', () => {
      this.searchQuery = searchInp.value
      const listEl = host.querySelector('.jade-cite-list') as HTMLElement | null
      if (listEl) {
        listEl.innerHTML = this.renderLibraryListHtml()
        this.wireCardClicks(host)
      }
    })
    host.querySelectorAll('.jade-cite-filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const f = (btn as HTMLElement).getAttribute('data-filter') as CiteFilter
        if (f === 'all' || f === 'cited' || f === 'uncited' || f === 'has-note') {
          this.filter = f
          this.rerenderIfMounted()
        }
      })
    })
    this.wireCardClicks(host)

    // Wire inspector actions
    const selEntry = this.getEntryByKey(this.selectedCitekey) || entries[0] || null
    if (selEntry && !this.addFormOpen) {
      host.querySelector('.jade-cite-insert-btn')?.addEventListener('click', () => {
        this.insertCitekeyIntoEditor(selEntry.citekey)
      })
      host.querySelector('.jade-cite-note-btn')?.addEventListener('click', () => {
        void this.openOrCreateLiteratureNote(selEntry)
      })
      host.querySelectorAll('.jade-cite-copy-fmt-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.copyText(formatCitation(selEntry, this.style, 1), `${styleLabelOf(this.style)} 引文`)
        })
      })
      host.querySelectorAll('.jade-cite-bl-row').forEach((row) => {
        row.addEventListener('click', () => {
          const p = (row as HTMLElement).getAttribute('data-jump-path') || ''
          const ln = Number((row as HTMLElement).getAttribute('data-jump-line') || '1')
          if (p) this.openDocAtLine(p, ln)
        })
      })
    }

    // Wire Active Doc Bibliography actions
    host.querySelector('.jade-cite-doc-copy-btn')?.addEventListener('click', () => {
      const resolved = activeDocItems.filter((it) => it.entry !== null)
      if (resolved.length === 0) {
        this.toastKind = 'warn'
        this.toastText = '当前文档暂无可复制的已解析参考文献'
        this.rerenderIfMounted()
        return
      }
      const text = '## 参考文献\n\n' + resolved.map((it, i) => formatCitation(it.entry!, this.style, i + 1)).join('\n\n')
      this.copyText(text, `参考文献表（${resolved.length} 条）`)
    })
    host.querySelector('.jade-cite-doc-insert-btn')?.addEventListener('click', () => {
      this.insertBibliographySection()
    })

    // Wire Add BibTeX form
    if (this.addFormOpen) {
      host.querySelectorAll('[data-add-field]').forEach((el) => {
        const field = (el as HTMLElement).getAttribute('data-add-field') || ''
        const ev = el.tagName === 'SELECT' ? 'change' : 'input'
        el.addEventListener(ev, () => {
          ;(this.addForm as any)[field] = (el as HTMLInputElement | HTMLSelectElement).value
        })
      })
      host.querySelectorAll('.jade-cite-add-cancel').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.addFormOpen = false
          this.addError = ''
          this.rerenderIfMounted()
          this.focusShell()
        })
      })
      host.querySelector('.jade-cite-add-submit')?.addEventListener('click', () => {
        void this.submitAddBib()
      })
    }

    // Restore focus cleanly without leaking back to hidden background .cm-editor
    if (prevSearch && searchInp) {
      searchInp.focus({ preventScroll: true })
      if (prevSel !== null) {
        try { searchInp.setSelectionRange(prevSel, prevSel) } catch {}
      }
    } else if (prevAddField) {
      const inp = host.querySelector(`[data-add-field="${prevAddField}"]`) as HTMLInputElement | null
      if (inp) {
        inp.focus({ preventScroll: true })
        if (prevSel !== null && inp.tagName === 'INPUT') {
          try { inp.setSelectionRange(prevSel, prevSel) } catch {}
        }
      }
    } else if (this.isOpen() && !this.isExternalModalFocused()) {
      const ae = document.activeElement as HTMLElement | null
      if (!ae || ae === document.body || Boolean(ae.closest('.cm-editor'))) {
        this.focusShell()
      }
    }
  }
}

export function installAutoCiteBridge(): void {
  const g = globalThis as any
  if (g.__autoJadeCiteEngine) return
  ensureStyles()
  g.__autoJadeCiteEngine = new AutoCiteEngine()
}
