// hybrid-search-client.ts — PLAN-068 Hybrid Relevance Search Engine (BM25 + Structured Operators)
// & Preview-Driven Safe Cross-File Batch Replace Client Engine.
//
// Drives the floating modal workspace (.jade-hybrid-modal -> .jade-hybrid-host):
//   1. Smart Search (BM25):
//      - Calls POST /api/hybrid_search (pure read-only, ZERO disk writes)
//      - Quick operator pills (status:, tag:, path:, priority:, ext:ad, has:tasks, has:links, "短语", -排除)
//      - Sort selector (score / title / path)
//      - Ranked document cards with BM25 score badge, status/priority/tag pills, and
//        strictly HTML-escaped highlighted multi-match snippets (.jade-hs-hit)
//      - Clicking any hit closes modal, opens the document, and jumps/pulses the exact line
//   2. Cross-File Safe Replace:
//      - Calls POST /api/workspace_replace_plan (pure read-only, ZERO disk writes)
//      - Optional scope filter (path:/tag:/status:), skip Frontmatter & code fences (default on),
//        case-sensitive toggle
//      - Per-file preview cards with checkbox, red (-) / green (+) strictly HTML-escaped diff lines
//      - Dirty-Tab Auto-Protection: inspects EditorStore.tabs; any open tab with dirty === true
//        has its checkbox disabled & unchecked with an amber badge (.jade-hs-dirty-guard)
//      - Commits ONLY checked clean files via POST /api/workspace_replace_commit (PLAN-044)
//      - Syncs any open clean tab via store.BaseSyncCleanTab(path, content, expected_version)
//        (zero false dirty!) and displays a structured receipt.

export interface HybridMatchSpan {
  line: number
  byte_start: number
  byte_end: number
  match_text: string
  snippet: string
}

export interface HybridSearchItem {
  path: string
  title: string
  folder: string
  fmt: string
  status: string
  priority: string
  tags: string[]
  score: number
  match_count: number
  matches: HybridMatchSpan[]
}

export interface HybridSearchResponse {
  ok: boolean
  query: string
  sort_by: string
  total_docs: number
  matched_docs: number
  parsed_operators?: {
    paths?: string[]
    tags?: string[]
    statuses?: string[]
    priorities?: string[]
    exts?: string[]
    has_tasks?: boolean
    has_links?: boolean
    excludes?: string[]
    phrases?: string[]
    terms?: string[]
  }
  items: HybridSearchItem[]
  error?: string
}

export interface ReplacePlanMatch {
  line: number
  byte_start: number
  byte_end: number
  expected_match: string
  before_line: string
  after_line: string
}

export interface ReplacePlanFile {
  path: string
  title: string
  fmt: string
  expected_version: string
  match_count: number
  matches: ReplacePlanMatch[]
}

export interface ReplacePlanResponse {
  ok: boolean
  find: string
  replace: string
  case_sensitive?: boolean
  skip_fm_and_code?: boolean
  total_files: number
  total_matches: number
  files: ReplacePlanFile[]
  error?: string
}

export interface ReplaceCommitResult {
  path: string
  status: 'applied' | 'conflict' | 'mismatch' | 'invalid'
  replaced_count: number
  expected_version: string
  content: string
  error: string
}

export interface ReplaceCommitResponse {
  ok: boolean
  applied_files: number
  applied_matches: number
  skipped_files: number
  results: ReplaceCommitResult[]
  error?: string
}

type HybridMode = 'search' | 'replace'
type SortMode = 'score' | 'title' | 'path'

const STYLE_ID = 'jade-hybrid-search-styles'

const QUICK_OPERATORS: Array<{ label: string; insert: string; title: string }> = [
  { label: 'status:', insert: 'status:', title: '按 Frontmatter status 过滤' },
  { label: 'tag:', insert: 'tag:', title: '按标签过滤（支持 Frontmatter 与行内 #tag）' },
  { label: 'path:', insert: 'path:', title: '按路径前缀过滤' },
  { label: 'priority:', insert: 'priority:', title: '按优先级过滤' },
  { label: 'ext:ad', insert: 'ext:ad ', title: '仅筛选 .ad 文档' },
  { label: 'has:tasks', insert: 'has:tasks ', title: '仅含待办任务列表' },
  { label: 'has:links', insert: 'has:links ', title: '仅含 [[双链]]' },
  { label: '"短语"', insert: '"精确短语"', title: '精确短语匹配 (+2.5 BM25 加权)' },
  { label: '-排除', insert: '-排除词', title: '排除含指定词的文档' },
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
  return String(p ?? '').trim().replace(/\\/g, '/').replace(/^\/+/, '')
}

async function apiPostJson(url: string, body: Record<string, unknown>): Promise<any> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  const txt = await res.text()
  let parsed = JSON.parse(txt)
  if (typeof parsed === 'string') parsed = JSON.parse(parsed)
  return parsed
}

function highlightMatchInSnippet(snippet: string, matchText: string): string {
  const src = String(snippet ?? '')
  const needle = String(matchText ?? '')
  if (!needle) return escapeHtml(src)
  const idx = src.toLowerCase().indexOf(needle.toLowerCase())
  if (idx < 0) return escapeHtml(src)
  return (
    escapeHtml(src.slice(0, idx)) +
    `<mark class="jade-hs-mark">${escapeHtml(src.slice(idx, idx + needle.length))}</mark>` +
    escapeHtml(src.slice(idx + needle.length))
  )
}

function computeLineUtf16Range(text: string, line1: number, byteStart?: number, byteEnd?: number): { from: number; to: number } {
  const raw = String(text ?? '')
  if (typeof byteStart === 'number' && typeof byteEnd === 'number' && byteStart >= 0 && byteEnd > byteStart) {
    try {
      const enc = new TextEncoder()
      const fullBytes = enc.encode(raw)
      if (byteEnd <= fullBytes.length) {
        const dec = new TextDecoder('utf-8', { fatal: false })
        const prefixStr = dec.decode(fullBytes.subarray(0, byteStart))
        const matchStr = dec.decode(fullBytes.subarray(byteStart, byteEnd))
        return { from: prefixStr.length, to: prefixStr.length + matchStr.length }
      }
    } catch {
      // Fall back to line offset calculation
    }
  }
  const targetLine = Math.max(1, Number(line1) || 1)
  let lineNo = 1
  let offset = 0
  while (lineNo < targetLine && offset < raw.length) {
    const nl = raw.indexOf('\n', offset)
    if (nl < 0) {
      offset = raw.length
      break
    }
    offset = nl + 1
    lineNo++
  }
  const endNl = raw.indexOf('\n', offset)
  const lineEnd = endNl < 0 ? raw.length : endNl
  return { from: offset, to: Math.min(lineEnd, offset + 48) }
}

function ensureStyles(): void {
  if (typeof document === 'undefined') return
  if (document.getElementById(STYLE_ID)) return
  const st = document.createElement('style')
  st.id = STYLE_ID
  st.textContent = `
/* ==== PLAN-068 Light & Dark Theme Tokens ==== */
.jade-hybrid-modal {
  --hs-bg: #f8fafc;
  --hs-surface: #ffffff;
  --hs-surface-2: #f1f5f9;
  --hs-surface-hover: #eef2ff;
  --hs-border: #e2e8f0;
  --hs-border-strong: #cbd5e1;
  --hs-text: #0f172a;
  --hs-text-soft: #334155;
  --hs-muted: #64748b;
  --hs-accent: #4f46e5;
  --hs-accent-hover: #4338ca;
  --hs-accent-fg: #ffffff;
  --hs-accent-soft: rgba(79, 70, 229, 0.11);
  --hs-accent-border: rgba(79, 70, 229, 0.38);
  --hs-emerald: #047857;
  --hs-emerald-bg: rgba(5, 150, 105, 0.12);
  --hs-emerald-border: rgba(5, 150, 105, 0.35);
  --hs-amber-bg: #fffbeb;
  --hs-amber-fg: #92400e;
  --hs-amber-border: #f59e0b;
  --hs-del-bg: rgba(220, 38, 38, 0.10);
  --hs-del-fg: #991b1b;
  --hs-del-border: rgba(220, 38, 38, 0.28);
  --hs-add-bg: rgba(5, 150, 105, 0.11);
  --hs-add-fg: #065f46;
  --hs-add-border: rgba(5, 150, 105, 0.30);
  --hs-mark-bg: rgba(245, 158, 11, 0.28);
  --hs-mark-fg: #78350f;
  --hs-input-bg: #ffffff;
  background-color: var(--hs-bg);
  color: var(--hs-text);
}
.dark .jade-hybrid-modal {
  --hs-bg: #11141d;
  --hs-surface: #171b27;
  --hs-surface-2: #1f2536;
  --hs-surface-hover: rgba(99, 102, 241, 0.16);
  --hs-border: #2a3146;
  --hs-border-strong: #3b4561;
  --hs-text: #f1f5f9;
  --hs-text-soft: #cbd5e1;
  --hs-muted: #94a3b8;
  --hs-accent: #6366f1;
  --hs-accent-hover: #4f46e5;
  --hs-accent-fg: #ffffff;
  --hs-accent-soft: rgba(99, 102, 241, 0.22);
  --hs-accent-border: rgba(129, 140, 248, 0.48);
  --hs-emerald: #34d399;
  --hs-emerald-bg: rgba(16, 185, 129, 0.16);
  --hs-emerald-border: rgba(52, 211, 153, 0.40);
  --hs-amber-bg: rgba(245, 158, 11, 0.16);
  --hs-amber-fg: #fde68a;
  --hs-amber-border: rgba(245, 158, 11, 0.55);
  --hs-del-bg: rgba(244, 63, 94, 0.15);
  --hs-del-fg: #fda4af;
  --hs-del-border: rgba(244, 63, 94, 0.36);
  --hs-add-bg: rgba(16, 185, 129, 0.15);
  --hs-add-fg: #6ee7b7;
  --hs-add-border: rgba(16, 185, 129, 0.36);
  --hs-mark-bg: rgba(245, 158, 11, 0.30);
  --hs-mark-fg: #fde68a;
  --hs-input-bg: #0f121b;
  background-color: var(--hs-bg);
  color: var(--hs-text);
}

.jade-hs-shell {
  display: flex;
  flex-direction: column;
  height: 100%;
  max-height: 84vh;
  min-height: 440px;
  font-family: system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif;
}

.jade-hs-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  background: var(--hs-surface);
  border-bottom: 1px solid var(--hs-border);
  flex-shrink: 0;
}
.jade-hs-brand {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
}
.jade-hs-brand-dot {
  width: 26px;
  height: 26px;
  border-radius: 8px;
  background: var(--hs-accent-soft);
  border: 1px solid var(--hs-accent-border);
  color: var(--hs-accent);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  font-weight: 700;
  flex-shrink: 0;
}
.jade-hs-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--hs-text);
  white-space: nowrap;
}
.jade-hs-mode-switch {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 3px;
  border-radius: 9px;
  background: var(--hs-surface-2);
  border: 1px solid var(--hs-border);
}
.jade-hs-mode-btn {
  height: 28px;
  padding: 0 12px;
  border-radius: 6px;
  border: none;
  background: transparent;
  color: var(--hs-text-soft);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease;
}
.jade-hs-mode-btn:hover {
  color: var(--hs-text);
}
.jade-hs-mode-btn.active {
  background: var(--hs-accent);
  color: var(--hs-accent-fg);
}
.jade-hs-header-right {
  display: flex;
  align-items: center;
  gap: 8px;
}
.jade-hs-kbd {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  color: var(--hs-muted);
  background: var(--hs-surface-2);
  border: 1px solid var(--hs-border);
  border-radius: 5px;
  padding: 2px 6px;
}
.jade-hs-close-btn {
  width: 28px;
  height: 28px;
  border-radius: 7px;
  border: 1px solid var(--hs-border);
  background: transparent;
  color: var(--hs-muted);
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.jade-hs-close-btn:hover {
  background: var(--hs-surface-2);
  color: var(--hs-text);
}

.jade-hs-controls {
  display: flex;
  flex-direction: column;
  gap: 9px;
  padding: 12px 16px;
  background: var(--hs-surface);
  border-bottom: 1px solid var(--hs-border);
  flex-shrink: 0;
}
.jade-hs-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.jade-hs-input {
  flex: 1 1 220px;
  min-width: 140px;
  height: 36px;
  padding: 0 11px;
  border-radius: 8px;
  border: 1px solid var(--hs-border-strong);
  background: var(--hs-input-bg);
  color: var(--hs-text);
  font-size: 13px;
  outline: none;
}
.jade-hs-input:focus {
  border-color: var(--hs-accent);
  box-shadow: 0 0 0 2px var(--hs-accent-soft);
}
.jade-hs-input::placeholder {
  color: var(--hs-muted);
}
.jade-hs-select {
  height: 36px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid var(--hs-border-strong);
  background: var(--hs-input-bg);
  color: var(--hs-text);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}
.jade-hs-btn-primary {
  height: 36px;
  padding: 0 14px;
  border-radius: 8px;
  border: none;
  background: var(--hs-accent);
  color: var(--hs-accent-fg);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
}
.jade-hs-btn-primary:hover:not(:disabled) {
  background: var(--hs-accent-hover);
}
.jade-hs-btn-primary:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.jade-hs-btn-ghost {
  height: 28px;
  padding: 0 9px;
  border-radius: 6px;
  border: 1px solid var(--hs-border);
  background: var(--hs-surface);
  color: var(--hs-text-soft);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}
.jade-hs-btn-ghost:hover {
  background: var(--hs-surface-2);
  color: var(--hs-text);
}

.jade-hs-op-pills {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.jade-hs-op-label {
  font-size: 11px;
  color: var(--hs-muted);
  margin-right: 2px;
}
.jade-hs-op-pill {
  height: 24px;
  padding: 0 8px;
  border-radius: 999px;
  border: 1px solid var(--hs-border);
  background: var(--hs-surface-2);
  color: var(--hs-text-soft);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  cursor: pointer;
}
.jade-hs-op-pill:hover {
  border-color: var(--hs-accent-border);
  background: var(--hs-accent-soft);
  color: var(--hs-accent);
}

.jade-hs-check-label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--hs-text-soft);
  cursor: pointer;
  user-select: none;
}

.jade-hs-status-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 16px;
  background: var(--hs-bg);
  border-bottom: 1px solid var(--hs-border);
  font-size: 12px;
  color: var(--hs-muted);
  flex-shrink: 0;
  flex-wrap: wrap;
}

.jade-hs-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 12px 16px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.jade-hs-card {
  border-radius: 10px;
  border: 1px solid var(--hs-border);
  background: var(--hs-surface);
  overflow: hidden;
  transition: border-color 120ms ease;
}
.jade-hs-card:hover {
  border-color: var(--hs-border-strong);
}
.jade-hs-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--hs-border);
  background: var(--hs-surface);
}
.jade-hs-card-head-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex-wrap: wrap;
}
.jade-hs-doc-btn {
  border: none;
  background: transparent;
  padding: 0;
  font-size: 13px;
  font-weight: 700;
  color: var(--hs-text);
  cursor: pointer;
  text-align: left;
}
.jade-hs-doc-btn:hover {
  color: var(--hs-accent);
  text-decoration: underline;
}
.jade-hs-path {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  color: var(--hs-muted);
}
.jade-hs-fmt {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--hs-surface-2);
  border: 1px solid var(--hs-border);
  color: var(--hs-text-soft);
}
.jade-hs-score-badge {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--hs-accent-soft);
  border: 1px solid var(--hs-accent-border);
  color: var(--hs-accent);
  white-space: nowrap;
  flex-shrink: 0;
}
.jade-hs-meta-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px 0;
  flex-wrap: wrap;
}
.jade-hs-meta-pill {
  font-size: 11px;
  font-weight: 600;
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--hs-surface-2);
  border: 1px solid var(--hs-border);
  color: var(--hs-text-soft);
}
.jade-hs-tag-pill {
  font-size: 11px;
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--hs-emerald-bg);
  border: 1px solid var(--hs-emerald-border);
  color: var(--hs-emerald);
}
.jade-hs-hits {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px 12px 10px;
}
.jade-hs-hit {
  display: flex;
  align-items: baseline;
  gap: 8px;
  width: 100%;
  text-align: left;
  padding: 6px 8px;
  border-radius: 7px;
  border: 1px solid transparent;
  background: var(--hs-bg);
  color: var(--hs-text-soft);
  font-size: 12px;
  line-height: 1.5;
  cursor: pointer;
}
.jade-hs-hit:hover {
  background: var(--hs-surface-hover);
  border-color: var(--hs-accent-border);
  color: var(--hs-text);
}
.jade-hs-line-no {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  font-weight: 700;
  color: var(--hs-muted);
  min-width: 34px;
  flex-shrink: 0;
}
.jade-hs-mark {
  background: var(--hs-mark-bg);
  color: var(--hs-mark-fg);
  border-radius: 3px;
  padding: 0 3px;
  font-weight: 700;
}

.jade-hs-dirty-guard {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--hs-amber-bg);
  border: 1px solid var(--hs-amber-border);
  color: var(--hs-amber-fg);
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
}
.jade-hs-clean-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--hs-emerald-bg);
  border: 1px solid var(--hs-emerald-border);
  color: var(--hs-emerald);
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
}

.jade-hs-diff-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 12px 10px;
}
.jade-hs-diff-pair {
  border-radius: 7px;
  border: 1px solid var(--hs-border);
  overflow: hidden;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  line-height: 1.5;
}
.jade-hs-diff-del {
  display: flex;
  gap: 8px;
  padding: 4px 8px;
  background: var(--hs-del-bg);
  color: var(--hs-del-fg);
  border-bottom: 1px solid var(--hs-del-border);
  white-space: pre-wrap;
  word-break: break-word;
}
.jade-hs-diff-add {
  display: flex;
  gap: 8px;
  padding: 4px 8px;
  background: var(--hs-add-bg);
  color: var(--hs-add-fg);
  white-space: pre-wrap;
  word-break: break-word;
}
.jade-hs-diff-sign {
  font-weight: 700;
  width: 12px;
  flex-shrink: 0;
}

.jade-hs-receipt {
  padding: 10px 12px;
  border-radius: 9px;
  border: 1px solid var(--hs-emerald-border);
  background: var(--hs-emerald-bg);
  color: var(--hs-emerald);
  font-size: 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.jade-hs-receipt.warn {
  border-color: var(--hs-amber-border);
  background: var(--hs-amber-bg);
  color: var(--hs-amber-fg);
}
.jade-hs-error {
  padding: 10px 12px;
  border-radius: 9px;
  border: 1px solid var(--hs-del-border);
  background: var(--hs-del-bg);
  color: var(--hs-del-fg);
  font-size: 12px;
}
.jade-hs-empty {
  padding: 36px 16px;
  text-align: center;
  color: var(--hs-muted);
  font-size: 13px;
}
`
  document.head.appendChild(st)
}

class HybridSearchEngine {
  private mode: HybridMode = 'search'
  private query = ''
  private sortBy: SortMode = 'score'
  private searchLoading = false
  private searchError = ''
  private searchResp: HybridSearchResponse | null = null

  private scopeQuery = ''
  private findText = ''
  private replaceText = ''
  private caseSensitive = false
  private skipFmAndCode = true
  private planLoading = false
  private planError = ''
  private planResp: ReplacePlanResponse | null = null
  private checkedPaths = new Set<string>()
  private committing = false
  private commitReceipt: ReplaceCommitResponse | null = null
  private searchSeq = 0
  private planSeq = 0

  private getStore(): any {
    return (globalThis as any).__autoJadeStore
  }

  private getApp(): any {
    return (globalThis as any).__autoJadeApp
  }

  private getDirtyPathSet(): Set<string> {
    const out = new Set<string>()
    const st = this.getStore()
    const tabs: any[] = unrefVal(st?.tabs) ?? []
    if (Array.isArray(tabs)) {
      for (const tb of tabs) {
        if (tb && Boolean(tb.dirty)) {
          const p = normPath(String(tb.path ?? ''))
          if (p) out.add(p)
        }
      }
    }
    return out
  }

  public onOpenOrRefresh(resetFocus = false): void {
    ensureStyles()
    const host = document.querySelector('.jade-hybrid-host') as HTMLElement | null
    if (!host) return
    this.render(host)
    if (resetFocus) {
      setTimeout(() => {
        const selector = this.mode === 'search' ? '.jade-hs-query-input' : '.jade-hs-find-input'
        const inp = host.querySelector(selector) as HTMLInputElement | null
        if (inp) {
          inp.focus()
          inp.select()
        }
      }, 20)
    }
    if (this.mode === 'search' && !this.searchResp && !this.searchLoading) {
      void this.runSearch()
    }
  }

  public setMode(next: HybridMode): void {
    this.mode = next
    const host = document.querySelector('.jade-hybrid-host') as HTMLElement | null
    if (host) {
      this.render(host)
      setTimeout(() => {
        const selector = next === 'search' ? '.jade-hs-query-input' : '.jade-hs-find-input'
        const inp = host.querySelector(selector) as HTMLInputElement | null
        if (inp) inp.focus()
      }, 15)
    }
  }

  public openWithQuery(nextQuery: string): void {
    this.mode = 'search'
    this.query = String(nextQuery ?? '').trim()
    this.searchError = ''
    this.searchResp = null
    this.getStore()?.HybridSearchOpen?.()
    setTimeout(() => {
      const host = document.querySelector('.jade-hybrid-host') as HTMLElement | null
      if (host) this.render(host)
      void this.runSearch()
    }, 25)
  }

  public async runSearch(): Promise<void> {
    const mySeq = ++this.searchSeq
    this.searchLoading = true
    this.searchError = ''
    this.rerenderIfMounted()
    try {
      const resp = (await apiPostJson('/api/hybrid_search', {
        query: this.query,
        sort_by: this.sortBy,
        limit: 50,
      })) as HybridSearchResponse
      if (mySeq !== this.searchSeq) return
      if (!resp || resp.ok === false) {
        this.searchError = resp?.error || '检索失败'
        this.searchResp = null
      } else {
        this.searchResp = resp
      }
    } catch (err: any) {
      if (mySeq !== this.searchSeq) return
      this.searchError = String(err?.message ?? err ?? '检索请求失败')
    } finally {
      if (mySeq === this.searchSeq) {
        this.searchLoading = false
        this.rerenderIfMounted()
      }
    }
  }

  public async runReplacePlan(): Promise<void> {
    const mySeq = ++this.planSeq
    this.commitReceipt = null
    this.planError = ''
    if (!this.findText) {
      this.planError = '请输入要查找的文本'
      this.planResp = null
      this.checkedPaths.clear()
      this.planLoading = false
      this.rerenderIfMounted()
      return
    }
    this.planLoading = true
    this.rerenderIfMounted()
    try {
      const resp = (await apiPostJson('/api/workspace_replace_plan', {
        query: this.scopeQuery,
        find: this.findText,
        replace: this.replaceText,
        case_sensitive: this.caseSensitive,
        skip_fm_and_code: this.skipFmAndCode,
      })) as ReplacePlanResponse
      if (mySeq !== this.planSeq) return
      if (!resp || resp.ok === false) {
        this.planError = resp?.error || '生成替换预览失败'
        this.planResp = null
        this.checkedPaths.clear()
      } else {
        this.planResp = resp
        const dirtySet = this.getDirtyPathSet()
        this.checkedPaths.clear()
        for (const f of resp.files ?? []) {
          const np = normPath(f.path)
          if (!dirtySet.has(np)) {
            this.checkedPaths.add(np)
          }
        }
      }
    } catch (err: any) {
      if (mySeq !== this.planSeq) return
      this.planError = String(err?.message ?? err ?? '替换预览请求失败')
    } finally {
      if (mySeq === this.planSeq) {
        this.planLoading = false
        this.rerenderIfMounted()
      }
    }
  }

  public async commitReplace(): Promise<void> {
    if (!this.planResp || this.committing || this.planLoading) return
    const dirtySet = this.getDirtyPathSet()
    const payloadFiles: Array<{
      path: string
      expected_version: string
      spans: Array<{ byte_start: number; byte_end: number; expected_match: string }>
    }> = []

    for (const f of this.planResp.files ?? []) {
      const np = normPath(f.path)
      if (dirtySet.has(np)) continue
      if (!this.checkedPaths.has(np)) continue
      payloadFiles.push({
        path: f.path,
        expected_version: f.expected_version,
        spans: (f.matches ?? []).map((m) => ({
          byte_start: m.byte_start,
          byte_end: m.byte_end,
          expected_match: m.expected_match,
        })),
      })
    }

    if (payloadFiles.length === 0) {
      this.planError = '请至少勾选一个干净文件再执行替换'
      this.rerenderIfMounted()
      return
    }

    this.committing = true
    this.planError = ''
    this.rerenderIfMounted()
    try {
      const resp = (await apiPostJson('/api/workspace_replace_commit', {
        replace: this.replaceText,
        files_json: JSON.stringify(payloadFiles),
      })) as ReplaceCommitResponse

      if (!resp || resp.ok === false) {
        this.planError = resp?.error || '批量替换提交失败'
      } else {
        this.commitReceipt = resp
        const st = this.getStore()
        const app = this.getApp()
        for (const item of resp.results ?? []) {
          if (item.status === 'applied') {
            st?.BaseSyncCleanTab?.(item.path, String(item.content ?? ''), String(item.expected_version ?? ''))
            this.checkedPaths.delete(normPath(item.path))
          }
        }
        try {
          app?.NamesRefresh?.()
          app?.LinksRefresh?.()
          st?.BaseBumpRefresh?.()
          st?.HealthBumpRefresh?.()
        } catch {}
      }
    } catch (err: any) {
      this.planError = String(err?.message ?? err ?? '批量替换提交异常')
    } finally {
      this.committing = false
      this.rerenderIfMounted()
    }
  }

  public openDocAtLine(path: string, line1: number, byteStart?: number, byteEnd?: number): void {
    const app = this.getApp()
    const st = this.getStore()
    if (!path || !app) return
    app.ActHybridSearchOpenDoc?.(path)
    const targetNorm = normPath(path)
    const startTs = Date.now()
    const tryReveal = () => {
      const activePath = normPath(String(unrefVal(st?.active_path) ?? ''))
      const activeKey = String(unrefVal(st?.active_key) ?? '')
      const activeBody = String(unrefVal(st?.active_body) ?? '')
      if (activePath !== targetNorm || !activeKey) {
        if (Date.now() - startTs < 2500) {
          setTimeout(tryReveal, 40)
        }
        return
      }
      const range = computeLineUtf16Range(activeBody, line1, byteStart, byteEnd)
      const bridge = (globalThis as any).__autoEditorBridge
      try {
        bridge?.revealRange?.(activeKey, range.from, range.to)
      } catch {}
      try {
        st?.CursorUpdate?.(Math.max(1, Number(line1) || 1), 1)
      } catch {}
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
    setTimeout(tryReveal, 40)
  }

  private rerenderIfMounted(): void {
    const host = document.querySelector('.jade-hybrid-host') as HTMLElement | null
    if (host) this.render(host)
  }

  private render(host: HTMLElement): void {
    const dirtySet = this.getDirtyPathSet()
    const isSearch = this.mode === 'search'

    let controlsHtml = ''
    let statusBarHtml = ''
    let bodyHtml = ''

    if (isSearch) {
      const pillsHtml = QUICK_OPERATORS.map(
        (op) =>
          `<button type="button" class="jade-hs-op-pill" data-op="${escapeHtml(op.insert)}" title="${escapeHtml(op.title)}">${escapeHtml(op.label)}</button>`,
      ).join('')

      controlsHtml = `
        <div class="jade-hs-row">
          <input type="text" class="jade-hs-input jade-hs-query-input" value="${escapeHtml(this.query)}" placeholder="输入关键词或算子：path:notes/ tag:架构 status:done &quot;精确短语&quot; -草稿" />
          <select class="jade-hs-select jade-hs-sort-select" aria-label="排序方式">
            <option value="score"${this.sortBy === 'score' ? ' selected' : ''}>相关性 BM25</option>
            <option value="title"${this.sortBy === 'title' ? ' selected' : ''}>标题 A-Z</option>
            <option value="path"${this.sortBy === 'path' ? ' selected' : ''}>路径 A-Z</option>
          </select>
          <button type="button" class="jade-hs-btn-primary jade-hs-run-btn">${this.searchLoading ? '检索中…' : '智能检索'}</button>
        </div>
        <div class="jade-hs-op-pills">
          <span class="jade-hs-op-label">快捷算子:</span>
          ${pillsHtml}
        </div>
      `

      const resp = this.searchResp
      const totalDocs = resp?.total_docs ?? 0
      const matchedDocs = resp?.matched_docs ?? 0
      statusBarHtml = `
        <span>${this.searchLoading ? '正在计算 BM25 相关性评分…' : `匹配 <strong>${matchedDocs}</strong> / ${totalDocs} 篇文档 · BM25 多字段加权（标题 3.0× · 标签 2.2× · 正文 1.0×）`}</span>
        <span>纯只读 · 零写盘</span>
      `

      if (this.searchLoading) {
        bodyHtml = `<div class="jade-hs-empty jade-hs-loading">正在计算 BM25 相关性评分…</div>`
      } else if (this.searchError) {
        bodyHtml = `<div class="jade-hs-error">${escapeHtml(this.searchError)}</div>`
      } else if (!resp || (resp.items ?? []).length === 0) {
        bodyHtml = `<div class="jade-hs-empty" data-query="${escapeHtml(resp?.query ?? this.query)}">未找到匹配文档，试试调整关键词或结构化算子</div>`
      } else {
        bodyHtml = `<div class="jade-hs-results" data-query="${escapeHtml(resp.query)}">${resp.items
          .map((item) => {
            const metaPills: string[] = []
            if (item.status) metaPills.push(`<span class="jade-hs-meta-pill">status: ${escapeHtml(item.status)}</span>`)
            if (item.priority) metaPills.push(`<span class="jade-hs-meta-pill">priority: ${escapeHtml(item.priority)}</span>`)
            for (const tg of item.tags ?? []) {
              metaPills.push(`<span class="jade-hs-tag-pill">#${escapeHtml(tg)}</span>`)
            }
            const metaRowHtml = metaPills.length > 0 ? `<div class="jade-hs-meta-row">${metaPills.join('')}</div>` : ''
            const hitsHtml =
              (item.matches ?? []).length > 0
                ? `<div class="jade-hs-hits">${item.matches
                    .map(
                      (m) => `
                        <button type="button" class="jade-hs-hit" data-open-path="${escapeHtml(item.path)}" data-open-line="${m.line}" data-byte-start="${m.byte_start}" data-byte-end="${m.byte_end}">
                          <span class="jade-hs-line-no">L${m.line}</span>
                          <span>${highlightMatchInSnippet(m.snippet, m.match_text)}</span>
                        </button>
                      `,
                    )
                    .join('')}</div>`
                : `<div class="jade-hs-hits"><button type="button" class="jade-hs-hit" data-open-path="${escapeHtml(item.path)}" data-open-line="1"><span class="jade-hs-line-no">L1</span><span>点击打开文档（结构化元数据匹配）</span></button></div>`
            const scoreStr = typeof item.score === 'number' ? item.score.toFixed(2) : String(item.score ?? '0.00')
            return `
              <div class="jade-hs-card" data-path="${escapeHtml(item.path)}">
                <div class="jade-hs-card-head">
                  <div class="jade-hs-card-head-left">
                    <button type="button" class="jade-hs-doc-btn" data-open-path="${escapeHtml(item.path)}" data-open-line="${item.matches?.[0]?.line ?? 1}">${escapeHtml(item.title)}</button>
                    <span class="jade-hs-fmt">${escapeHtml(item.fmt)}</span>
                    <span class="jade-hs-path">${escapeHtml(item.path)}</span>
                  </div>
                  <span class="jade-hs-score-badge">BM25 ${escapeHtml(scoreStr)}</span>
                </div>
                ${metaRowHtml}
                ${hitsHtml}
              </div>
            `
          })
          .join('')}</div>`
      }
    } else {
      // Cross-File Safe Replace mode
      controlsHtml = `
        <div class="jade-hs-row">
          <input type="text" class="jade-hs-input jade-hs-find-input" value="${escapeHtml(this.findText)}" placeholder="查找文本（必填，精确 UTF-8 字节区间匹配）" />
          <input type="text" class="jade-hs-input jade-hs-replace-input" value="${escapeHtml(this.replaceText)}" placeholder="替换为…" />
          <button type="button" class="jade-hs-btn-primary jade-hs-plan-btn">${this.planLoading ? '扫描中…' : '生成替换预览'}</button>
        </div>
        <div class="jade-hs-row">
          <input type="text" class="jade-hs-input jade-hs-scope-input" value="${escapeHtml(this.scopeQuery)}" placeholder="可选范围过滤：path:notes/ tag:架构 status:active" />
          <label class="jade-hs-check-label">
            <input type="checkbox" class="jade-hs-skip-fm"${this.skipFmAndCode ? ' checked' : ''} />
            <span>跳过 Frontmatter 与代码块</span>
          </label>
          <label class="jade-hs-check-label">
            <input type="checkbox" class="jade-hs-case-sensitive"${this.caseSensitive ? ' checked' : ''} />
            <span>区分大小写</span>
          </label>
        </div>
      `

      const plan = this.planResp
      const files = plan?.files ?? []
      let dirtyCount = 0
      let checkedCleanCount = 0
      let checkedMatchesCount = 0
      for (const f of files) {
        const np = normPath(f.path)
        if (dirtySet.has(np)) {
          dirtyCount++
        } else if (this.checkedPaths.has(np)) {
          checkedCleanCount++
          checkedMatchesCount += f.match_count
        }
      }

      statusBarHtml = `
        <span>${
          this.planLoading
            ? '正在只读扫描跨文件替换预览…'
            : plan
              ? `命中 <strong>${plan.total_files}</strong> 个文件 · <strong>${plan.total_matches}</strong> 处 · 已勾选 <strong>${checkedCleanCount}</strong> 个干净文件（${checkedMatchesCount} 处）${dirtyCount > 0 ? ` · 自动保护 <strong>${dirtyCount}</strong> 个脏标签` : ''}`
              : '预览阶段纯只读零写盘 · 自动保护所有未保存脏标签 · PLAN-044 原子落盘'
        }</span>
        <div style="display:flex;align-items:center;gap:6px;">
          ${
            !this.planLoading && plan && files.length > 0
              ? `
                <button type="button" class="jade-hs-btn-ghost jade-hs-select-all">全选干净文件</button>
                <button type="button" class="jade-hs-btn-ghost jade-hs-deselect-all">取消全选</button>
                <button type="button" class="jade-hs-btn-primary jade-hs-commit-btn"${checkedCleanCount === 0 || this.committing || this.planLoading ? ' disabled' : ''}>${
                  this.committing ? '安全写入中…' : `执行安全批量替换 (PLAN-044)`
                }</button>
              `
              : ''
          }
        </div>
      `

      const sections: string[] = []
      if (this.planError) {
        sections.push(`<div class="jade-hs-error">${escapeHtml(this.planError)}</div>`)
      }
      if (this.commitReceipt) {
        const rc = this.commitReceipt
        const warnCls = rc.skipped_files > 0 ? ' warn' : ''
        const detailHtml = (rc.results ?? [])
          .map((res) => {
            const label =
              res.status === 'applied'
                ? `✓ ${escapeHtml(res.path)}（已替换 ${res.replaced_count} 处）`
                : `⚠ ${escapeHtml(res.path)}（已跳过：${escapeHtml(res.status)} ${escapeHtml(res.error)}）`
            return `<div>${label}</div>`
          })
          .join('')
        sections.push(`
          <div class="jade-hs-receipt${warnCls}">
            <strong>已替换 ${rc.applied_files} 个文件 · ${rc.applied_matches} 处 · 跳过 ${rc.skipped_files} 个</strong>
            ${detailHtml}
          </div>
        `)
      }

      if (this.planLoading) {
        sections.push(`<div class="jade-hs-empty jade-hs-loading">正在只读扫描跨文件替换预览…</div>`)
      } else if (!plan) {
        sections.push(`<div class="jade-hs-empty">输入「查找」与「替换为」后点击「生成替换预览」，逐文件审查 Diff 后再执行安全替换</div>`)
      } else if (files.length === 0) {
        sections.push(`<div class="jade-hs-empty" data-find="${escapeHtml(plan.find)}">当前范围下没有命中可替换项</div>`)
      } else {
        const resultByPath = new Map<string, ReplaceCommitResult>()
        for (const r of this.commitReceipt?.results ?? []) {
          resultByPath.set(normPath(r.path), r)
        }
        sections.push(
          `<div class="jade-hs-plan-files" data-find="${escapeHtml(plan.find)}">${files
            .map((f) => {
              const np = normPath(f.path)
              const isDirty = dirtySet.has(np)
              const isChecked = !isDirty && this.checkedPaths.has(np)
              const commitRes = resultByPath.get(np)
              const badgeHtml = isDirty
                ? `<span class="jade-hs-dirty-guard">⚠ 未保存修改 · 已自动保护跳过</span>`
                : commitRes?.status === 'applied'
                  ? `<span class="jade-hs-clean-badge">✓ 已安全替换 ${commitRes.replaced_count} 处</span>`
                  : `<span class="jade-hs-clean-badge">${f.match_count} 处命中 · PLAN-044 锁定</span>`
              const diffsHtml = (f.matches ?? [])
                .map(
                  (m) => `
                    <div class="jade-hs-diff-pair">
                      <div class="jade-hs-diff-del"><span class="jade-hs-line-no">L${m.line}</span><span class="jade-hs-diff-sign">-</span><span>${escapeHtml(m.before_line)}</span></div>
                      <div class="jade-hs-diff-add"><span class="jade-hs-line-no">L${m.line}</span><span class="jade-hs-diff-sign">+</span><span>${escapeHtml(m.after_line)}</span></div>
                    </div>
                  `,
                )
                .join('')
              return `
                <div class="jade-hs-card jade-hs-plan-file" data-file-path="${escapeHtml(f.path)}" data-dirty="${isDirty ? 'true' : 'false'}">
                  <div class="jade-hs-card-head">
                    <div class="jade-hs-card-head-left">
                      <input type="checkbox" class="jade-hs-file-check" data-check-path="${escapeHtml(f.path)}"${isChecked ? ' checked' : ''}${isDirty ? ' disabled' : ''} />
                      <button type="button" class="jade-hs-doc-btn" data-open-path="${escapeHtml(f.path)}" data-open-line="${f.matches?.[0]?.line ?? 1}">${escapeHtml(f.title)}</button>
                      <span class="jade-hs-fmt">${escapeHtml(f.fmt)}</span>
                      <span class="jade-hs-path">${escapeHtml(f.path)}</span>
                    </div>
                    ${badgeHtml}
                  </div>
                  <div class="jade-hs-diff-list">${diffsHtml}</div>
                </div>
              `
            })
            .join('')}</div>`,
        )
      }
      bodyHtml = sections.join('')
    }

    host.innerHTML = `
      <div class="jade-hs-shell">
        <div class="jade-hs-header">
          <div class="jade-hs-brand">
            <span class="jade-hs-brand-dot">⌘</span>
            <span class="jade-hs-title">高级检索与跨文件批量替换</span>
          </div>
          <div class="jade-hs-mode-switch" role="tablist">
            <button type="button" role="tab" class="jade-hs-mode-btn jade-hs-tab-search${isSearch ? ' active' : ''}" aria-selected="${isSearch}">智能检索 (BM25)</button>
            <button type="button" role="tab" class="jade-hs-mode-btn jade-hs-tab-replace${!isSearch ? ' active' : ''}" aria-selected="${!isSearch}">跨文件替换</button>
          </div>
          <div class="jade-hs-header-right">
            <span class="jade-hs-kbd">Esc 关闭</span>
            <button type="button" class="jade-hs-close-btn" title="关闭 (Esc)">×</button>
          </div>
        </div>
        <div class="jade-hs-controls">${controlsHtml}</div>
        <div class="jade-hs-status-bar">${statusBarHtml}</div>
        <div class="jade-hs-body">${bodyHtml}</div>
      </div>
    `

    this.bindEvents(host)
  }

  private bindEvents(host: HTMLElement): void {
    host.querySelector('.jade-hs-tab-search')?.addEventListener('click', () => this.setMode('search'))
    host.querySelector('.jade-hs-tab-replace')?.addEventListener('click', () => this.setMode('replace'))
    host.querySelector('.jade-hs-close-btn')?.addEventListener('click', () => this.getStore()?.HybridSearchClose?.())

    const backdrop = host.closest('.jade-hybrid-backdrop') as HTMLElement | null
    if (backdrop && !(backdrop as any).__hsBackdropBound) {
      ;(backdrop as any).__hsBackdropBound = true
      backdrop.addEventListener('mousedown', (e) => {
        if (e.target === backdrop) {
          this.getStore()?.HybridSearchClose?.()
        }
      })
    }

    if (this.mode === 'search') {
      const qInp = host.querySelector('.jade-hs-query-input') as HTMLInputElement | null
      qInp?.addEventListener('input', () => {
        this.query = qInp.value
      })
      qInp?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          void this.runSearch()
        }
      })
      const sortSel = host.querySelector('.jade-hs-sort-select') as HTMLSelectElement | null
      sortSel?.addEventListener('change', () => {
        const v = sortSel.value
        this.sortBy = v === 'title' || v === 'path' ? v : 'score'
        void this.runSearch()
      })
      host.querySelector('.jade-hs-run-btn')?.addEventListener('click', () => void this.runSearch())

      host.querySelectorAll('.jade-hs-op-pill').forEach((btn) => {
        btn.addEventListener('click', () => {
          const op = (btn as HTMLElement).dataset.op ?? ''
          if (!op) return
          const sep = this.query && !this.query.endsWith(' ') ? ' ' : ''
          this.query = this.query + sep + op
          const inp = host.querySelector('.jade-hs-query-input') as HTMLInputElement | null
          if (inp) {
            inp.value = this.query
            inp.focus()
          }
        })
      })
    } else {
      const findInp = host.querySelector('.jade-hs-find-input') as HTMLInputElement | null
      const repInp = host.querySelector('.jade-hs-replace-input') as HTMLInputElement | null
      const scopeInp = host.querySelector('.jade-hs-scope-input') as HTMLInputElement | null
      const skipChk = host.querySelector('.jade-hs-skip-fm') as HTMLInputElement | null
      const caseChk = host.querySelector('.jade-hs-case-sensitive') as HTMLInputElement | null

      findInp?.addEventListener('input', () => {
        this.findText = findInp.value
      })
      repInp?.addEventListener('input', () => {
        this.replaceText = repInp.value
      })
      scopeInp?.addEventListener('input', () => {
        this.scopeQuery = scopeInp.value
      })
      const onEnterPlan = (e: KeyboardEvent) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          void this.runReplacePlan()
        }
      }
      findInp?.addEventListener('keydown', onEnterPlan)
      repInp?.addEventListener('keydown', onEnterPlan)
      scopeInp?.addEventListener('keydown', onEnterPlan)

      skipChk?.addEventListener('change', () => {
        this.skipFmAndCode = Boolean(skipChk.checked)
      })
      caseChk?.addEventListener('change', () => {
        this.caseSensitive = Boolean(caseChk.checked)
      })
      host.querySelector('.jade-hs-plan-btn')?.addEventListener('click', () => void this.runReplacePlan())

      host.querySelector('.jade-hs-select-all')?.addEventListener('click', () => {
        const dirtySet = this.getDirtyPathSet()
        for (const f of this.planResp?.files ?? []) {
          const np = normPath(f.path)
          if (!dirtySet.has(np)) this.checkedPaths.add(np)
        }
        this.rerenderIfMounted()
      })
      host.querySelector('.jade-hs-deselect-all')?.addEventListener('click', () => {
        this.checkedPaths.clear()
        this.rerenderIfMounted()
      })
      host.querySelector('.jade-hs-commit-btn')?.addEventListener('click', () => void this.commitReplace())

      host.querySelectorAll('.jade-hs-file-check').forEach((el) => {
        el.addEventListener('change', () => {
          const cb = el as HTMLInputElement
          if (cb.disabled) {
            cb.checked = false
            return
          }
          const np = normPath(cb.dataset.checkPath ?? '')
          if (!np) return
          if (cb.checked) this.checkedPaths.add(np)
          else this.checkedPaths.delete(np)
          this.rerenderIfMounted()
        })
      })
    }

    host.querySelectorAll('[data-open-path]').forEach((el) => {
      el.addEventListener('click', () => {
        const btn = el as HTMLElement
        const p = btn.dataset.openPath ?? ''
        const ln = Number(btn.dataset.openLine ?? '1') || 1
        const bs = btn.dataset.byteStart !== undefined ? Number(btn.dataset.byteStart) : undefined
        const be = btn.dataset.byteEnd !== undefined ? Number(btn.dataset.byteEnd) : undefined
        if (p) this.openDocAtLine(p, ln, bs, be)
      })
    })
  }
}

export function installHybridSearchBridge(): void {
  const g = globalThis as any
  if (!g.__autoJadeHybridSearchEngine) {
    g.__autoJadeHybridSearchEngine = new HybridSearchEngine()
  }
}
