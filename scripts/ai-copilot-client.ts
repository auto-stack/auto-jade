// ai-copilot-client.ts — PLAN-065 Local-First AI Knowledge Copilot Client Engine.
//
// Consumes:
//   - GET  /api/ai_status               (lazy read-only AutoAI `aaid` discovery, never on cold start)
//   - POST /api/ai_assist               (read-only 1-hop context + canonical `aaid` / offline fallback)
//   - POST /api/read_source_versioned   (PLAN-044 versioned read for clean FM tag patch)
//   - POST /api/base_patch_prop         (PLAN-063 lossless [0, fmEnd) frontmatter tag patch)
//   - POST /api/write_source_versioned  (PLAN-044 mode="create" exclusive new-note creation)
//
// Safety invariants (SD-02 §13):
//   - Zero automatic overwrite of editor buffer or disk.
//   - Every proposed edit is rendered as an LCS line-level Diff (.jade-ai-diff-card) bound to
//     doc_path + base_rev + base_body snapshot. Revision drift or non-source/readonly mode blocks
//     application with an explicit amber guard (.jade-ai-rev-guard).
//   - Applying to editor uses a single isolated CM6 transaction (bridge.completeRange(..., true))
//     so ONE Ctrl+Z restores the exact original bytes.
//   - Applying suggested tags refuses dirty tabs (zero disk writes) and syncs clean open tabs
//     via store.BaseSyncCleanTab without flipping dirty.

export interface AiStatusInfo {
  ok: boolean
  capability: string
  protocol: string
  available: boolean
  disabled: boolean
  rejected_url: boolean
  offline_fallback: boolean
  provider_url: string
  default_model: string
  models: string[]
  reason: string
}

export interface AiContextSource {
  index: number
  path: string
  title: string
  role: 'active' | 'neighbor' | string
  chars: number
}

export interface AiAssistResult {
  ok: boolean
  mode: 'aaid' | 'offline' | string
  model: string
  action: 'ask' | 'summarize' | 'polish' | 'outline' | 'suggest_tags' | string
  doc_path: string
  base_rev: number
  answer: string
  proposed_text: string
  target_scope: 'selection' | 'replace_full' | 'append' | 'frontmatter_tags' | 'none' | string
  suggested_tags: string[]
  context_sources: AiContextSource[]
  reason: string
}

interface ProposalBinding {
  doc_path: string
  base_rev: number
  base_body: string
  sel_from: number
  sel_to: number
  sel_text: string
  result: AiAssistResult
}

interface DiffLine {
  kind: 'ctx' | 'del' | 'add' | 'sep'
  text: string
}

const STYLE_ID = 'jade-ai-copilot-styles'

function escapeHtml(s: string): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function normSlash(p: string): string {
  return String(p ?? '').replace(/\\/g, '/').replace(/^\/+/, '').trim()
}

function fileStem(p: string): string {
  const base = normSlash(p).split('/').filter(Boolean).pop() || 'untitled'
  return base.replace(/\.(ad|md)$/i, '')
}

async function readApiJson(url: string, bodyObj?: any): Promise<any> {
  const res = await fetch(
    url,
    bodyObj !== undefined
      ? {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(bodyObj),
        }
      : { method: 'GET' },
  )
  const txt = await res.text()
  try {
    let v: any = JSON.parse(txt)
    if (typeof v === 'string') {
      try {
        return JSON.parse(v)
      } catch {
        return v
      }
    }
    return v
  } catch {
    return txt
  }
}

/** Parse YAML frontmatter tags from raw source text (for merging without losing existing tags). */
function extractExistingFmTags(raw: string): string[] {
  const stripped = raw.startsWith('\uFEFF') ? raw.slice(1) : raw
  const m = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(stripped)
  if (!m) return []
  const fm = m[1]
  const lines = fm.replace(/\r\n/g, '\n').split('\n')
  const out: string[] = []
  const pushClean = (v: string) => {
    const clean = v
      .trim()
      .replace(/^["']|["']$/g, '')
      .replace(/^#/, '')
      .trim()
    if (clean && !out.some((x) => x.toLowerCase() === clean.toLowerCase())) {
      out.push(clean)
    }
  }
  let inBlock = false
  for (const rawLn of lines) {
    const ln = rawLn.trim()
    if (inBlock) {
      if (ln.startsWith('- ')) {
        pushClean(ln.slice(2))
        continue
      }
      if (ln === '' || ln.startsWith('#')) continue
      inBlock = false
    }
    if (/^tags\s*:/.test(ln)) {
      const rhs = ln.replace(/^tags\s*:/, '').trim()
      if (!rhs) {
        inBlock = true
      } else {
        const inner = rhs.startsWith('[') && rhs.endsWith(']') ? rhs.slice(1, -1) : rhs
        for (const part of inner.split(',')) {
          pushClean(part)
        }
      }
    }
  }
  return out
}

/** LCS line-level diff between beforeText and afterText (bounded for instant UI rendering). */
function computeLineDiff(beforeText: string, afterText: string): { lines: DiffLine[]; added: number; removed: number } {
  const a = beforeText.replace(/\r\n/g, '\n').split('\n')
  const b = afterText.replace(/\r\n/g, '\n').split('\n')

  // Guard huge docs: fallback to compact prefix/suffix diff if product too large
  const maxDim = 260
  if (a.length > maxDim || b.length > maxDim) {
    let pref = 0
    while (pref < a.length && pref < b.length && a[pref] === b[pref]) pref++
    let suff = 0
    while (
      suff < a.length - pref &&
      suff < b.length - pref &&
      a[a.length - 1 - suff] === b[b.length - 1 - suff]
    ) {
      suff++
    }
    const raw: DiffLine[] = []
    if (pref > 0) raw.push({ kind: 'ctx', text: a[pref - 1] })
    for (let i = pref; i < a.length - suff; i++) raw.push({ kind: 'del', text: a[i] })
    for (let j = pref; j < b.length - suff; j++) raw.push({ kind: 'add', text: b[j] })
    if (suff > 0) raw.push({ kind: 'ctx', text: a[a.length - suff] })
    return {
      lines: raw,
      removed: a.length - suff - pref,
      added: b.length - suff - pref,
    }
  }

  const m = a.length
  const n = b.length
  const dp: Uint16Array[] = new Array(m + 1)
  for (let i = 0; i <= m; i++) dp[i] = new Uint16Array(n + 1)
  for (let i = m - 1; i >= 0; i--) {
    const row = dp[i]
    const next = dp[i + 1]
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) row[j] = next[j + 1] + 1
      else row[j] = next[j] >= row[j + 1] ? next[j] : row[j + 1]
    }
  }

  const full: DiffLine[] = []
  let i = 0
  let j = 0
  let added = 0
  let removed = 0
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      full.push({ kind: 'ctx', text: a[i] })
      i++
      j++
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      full.push({ kind: 'del', text: a[i] })
      removed++
      i++
    } else {
      full.push({ kind: 'add', text: b[j] })
      added++
      j++
    }
  }
  while (i < m) {
    full.push({ kind: 'del', text: a[i++] })
    removed++
  }
  while (j < n) {
    full.push({ kind: 'add', text: b[j++] })
    added++
  }

  // Collapse long unchanged spans (keep 2 context lines around every change)
  const keep = new Uint8Array(full.length)
  for (let k = 0; k < full.length; k++) {
    if (full[k].kind !== 'ctx') {
      const lo = Math.max(0, k - 2)
      const hi = Math.min(full.length - 1, k + 2)
      for (let t = lo; t <= hi; t++) keep[t] = 1
    }
  }
  const compact: DiffLine[] = []
  let skipping = false
  for (let k = 0; k < full.length; k++) {
    if (keep[k]) {
      skipping = false
      compact.push(full[k])
    } else if (!skipping) {
      skipping = true
      compact.push({ kind: 'sep', text: '…' })
    }
  }
  if (compact.length === 0 && full.length > 0) {
    return { lines: full.slice(0, 6), added: 0, removed: 0 }
  }
  return { lines: compact, added, removed }
}

function renderAnswerHtml(raw: string, sources: AiContextSource[]): string {
  const escaped = escapeHtml(raw)
  // Apply safe bold (**...**) & newline formatting BEFORE inserting HTML citation buttons
  // so document titles containing `**...**` inside title="..." are never mutated.
  const formatted = escaped
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\n/g, '<br>')
  return formatted.replace(/\[(\d+)\]/g, (_m, numStr) => {
    const idx = Number(numStr)
    const src = sources.find((s) => s.index === idx)
    if (!src) return `[${numStr}]`
    const tip = escapeHtml(src.title || src.path)
    return `<button type="button" class="jade-ai-cite-btn" data-cite-path="${escapeHtml(src.path)}" title="跳转至 ${tip}">[${idx}]</button>`
  })
}

function ensureStyles(): void {
  if (typeof document === 'undefined') return
  if (document.getElementById(STYLE_ID)) return
  const st = document.createElement('style')
  st.id = STYLE_ID
  st.textContent = `
.jade-ai-root {
  display: flex;
  flex-direction: column;
  flex: 1 1 0%;
  min-height: 0;
  width: 100%;
  overflow: hidden;
  font-size: 12px;
  line-height: 1.45;
  --jai-bg: #f8fafc;
  --jai-card: #ffffff;
  --jai-surface: #f1f5f9;
  --jai-border: #e2e8f0;
  --jai-border-strong: #cbd5e1;
  --jai-text: #0f172a;
  --jai-muted: #475569;
  --jai-accent: #4f46e5;
  --jai-accent-fg: #ffffff;
  --jai-accent-soft: rgba(79, 70, 229, 0.10);
  --jai-accent-bd: rgba(79, 70, 229, 0.35);
  --jai-ok-bg: #ecfdf5;
  --jai-ok-fg: #047857;
  --jai-ok-bd: #6ee7b7;
  --jai-warn-bg: #fffbeb;
  --jai-warn-fg: #92400e;
  --jai-warn-bd: #f59e0b;
  --jai-off-bg: #f1f5f9;
  --jai-off-fg: #334155;
  --jai-off-bd: #cbd5e1;
  --jai-del-bg: #fef2f2;
  --jai-del-fg: #b91c1c;
  --jai-del-bd: #fecaca;
  --jai-add-bg: #ecfdf5;
  --jai-add-fg: #047857;
  --jai-add-bd: #a7f3d0;
  --jai-tag-bg: #eef2ff;
  --jai-tag-fg: #3730a3;
  --jai-tag-bd: #c7d2fe;
  background: var(--jai-bg);
  color: var(--jai-text);
}
.dark .jade-ai-root {
  --jai-bg: #111520;
  --jai-card: #171c29;
  --jai-surface: #1e2536;
  --jai-border: #2a3347;
  --jai-border-strong: #3b4761;
  --jai-text: #f1f5f9;
  --jai-muted: #94a3b8;
  --jai-accent: #6366f1;
  --jai-accent-fg: #ffffff;
  --jai-accent-soft: rgba(99, 102, 241, 0.22);
  --jai-accent-bd: rgba(129, 140, 248, 0.50);
  --jai-ok-bg: rgba(16, 185, 129, 0.16);
  --jai-ok-fg: #6ee7b7;
  --jai-ok-bd: rgba(52, 211, 153, 0.45);
  --jai-warn-bg: rgba(245, 158, 11, 0.16);
  --jai-warn-fg: #fcd34d;
  --jai-warn-bd: rgba(245, 158, 11, 0.50);
  --jai-off-bg: #1e2536;
  --jai-off-fg: #cbd5e1;
  --jai-off-bd: #3b4761;
  --jai-del-bg: rgba(239, 68, 68, 0.17);
  --jai-del-fg: #fca5a5;
  --jai-del-bd: rgba(248, 113, 113, 0.35);
  --jai-add-bg: rgba(16, 185, 129, 0.16);
  --jai-add-fg: #6ee7b7;
  --jai-add-bd: rgba(52, 211, 153, 0.35);
  --jai-tag-bg: rgba(99, 102, 241, 0.20);
  --jai-tag-fg: #c7d2fe;
  --jai-tag-bd: rgba(129, 140, 248, 0.42);
}
.jade-ai-header {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 10px;
  border-bottom: 1px solid var(--jai-border);
  background: var(--jai-card);
  flex-shrink: 0;
}
.jade-ai-status-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-width: 0;
}
.jade-ai-status-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 600;
  max-width: 100%;
  min-width: 0;
  flex: 0 1 auto;
  overflow: hidden;
  border: 1px solid var(--jai-off-bd);
  background: var(--jai-off-bg);
  color: var(--jai-off-fg);
}
.jade-ai-status-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.jade-ai-status-badge.is-connected {
  background: var(--jai-ok-bg);
  color: var(--jai-ok-fg);
  border-color: var(--jai-ok-bd);
}
.jade-ai-status-badge.is-rejected {
  background: var(--jai-warn-bg);
  color: var(--jai-warn-fg);
  border-color: var(--jai-warn-bd);
}
.jade-ai-status-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: currentColor;
  flex-shrink: 0;
}
.jade-ai-refresh-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 22px;
  padding: 0 7px;
  border-radius: 5px;
  font-size: 11px;
  color: var(--jai-muted);
  background: transparent;
  border: 1px solid var(--jai-border);
  cursor: pointer;
  flex-shrink: 0;
}
.jade-ai-refresh-btn:hover {
  color: var(--jai-text);
  background: var(--jai-surface);
}
.jade-ai-ctx-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-wrap: wrap;
}
.jade-ai-ctx-toggle {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  background: var(--jai-surface);
  padding: 2px;
  border-radius: 6px;
  border: 1px solid var(--jai-border);
}
.jade-ai-ctx-btn {
  border: 0;
  background: transparent;
  color: var(--jai-muted);
  font-size: 11px;
  font-weight: 500;
  padding: 2px 7px;
  border-radius: 4px;
  cursor: pointer;
  white-space: nowrap;
}
.jade-ai-ctx-btn.is-active {
  background: var(--jai-accent);
  color: var(--jai-accent-fg);
}
.jade-ai-budget-tag {
  font-size: 10px;
  color: var(--jai-muted);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.jade-ai-context-sources {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 6px 10px;
  border-bottom: 1px solid var(--jai-border);
  background: var(--jai-bg);
  flex-shrink: 0;
}
.jade-ai-src-chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  max-width: 100%;
  padding: 2px 6px;
  border-radius: 5px;
  font-size: 10.5px;
  background: var(--jai-card);
  color: var(--jai-text);
  border: 1px solid var(--jai-border);
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.jade-ai-src-chip:hover {
  border-color: var(--jai-accent-bd);
  background: var(--jai-accent-soft);
}
.jade-ai-src-chip.is-neighbor {
  border-color: var(--jai-accent-bd);
  color: var(--jai-accent);
}
.jade-ai-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px;
  padding: 7px 10px;
  border-bottom: 1px solid var(--jai-border);
  background: var(--jai-card);
  flex-shrink: 0;
}
.jade-ai-action-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 26px;
  padding: 0 8px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 500;
  color: var(--jai-text);
  background: var(--jai-surface);
  border: 1px solid var(--jai-border);
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.jade-ai-action-btn:hover:not(:disabled) {
  border-color: var(--jai-accent-bd);
  background: var(--jai-accent-soft);
  color: var(--jai-accent);
}
.jade-ai-action-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.jade-ai-scroll {
  flex: 1 1 0%;
  min-height: 0;
  overflow-y: auto;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.jade-ai-empty {
  padding: 14px 10px;
  border-radius: 8px;
  border: 1px dashed var(--jai-border-strong);
  background: var(--jai-card);
  color: var(--jai-muted);
  font-size: 11.5px;
  line-height: 1.55;
}
.jade-ai-empty-title {
  font-weight: 600;
  color: var(--jai-text);
  margin-bottom: 4px;
}
.jade-ai-reason-note {
  padding: 6px 8px;
  border-radius: 6px;
  font-size: 11px;
  background: var(--jai-warn-bg);
  color: var(--jai-warn-fg);
  border: 1px solid var(--jai-warn-bd);
  overflow-wrap: anywhere;
}
.jade-ai-toast {
  padding: 6px 8px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 500;
  background: var(--jai-ok-bg);
  color: var(--jai-ok-fg);
  border: 1px solid var(--jai-ok-bd);
  overflow-wrap: anywhere;
}
.jade-ai-answer-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 9px 10px;
  border-radius: 8px;
  border: 1px solid var(--jai-border);
  background: var(--jai-card);
  min-width: 0;
}
.jade-ai-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 10.5px;
  color: var(--jai-muted);
  flex-wrap: wrap;
}
.jade-ai-card-title {
  font-weight: 600;
  color: var(--jai-text);
}
.jade-ai-answer-body {
  font-size: 12px;
  line-height: 1.55;
  color: var(--jai-text);
  overflow-wrap: anywhere;
  word-break: break-word;
}
.jade-ai-cite-btn {
  display: inline-flex;
  align-items: center;
  padding: 0 4px;
  margin: 0 1px;
  border-radius: 4px;
  font-size: 10.5px;
  font-weight: 600;
  background: var(--jai-accent-soft);
  color: var(--jai-accent);
  border: 1px solid var(--jai-accent-bd);
  cursor: pointer;
}
.jade-ai-cite-btn:hover {
  background: var(--jai-accent);
  color: var(--jai-accent-fg);
}
.jade-ai-diff-card {
  display: flex;
  flex-direction: column;
  border-radius: 8px;
  border: 1px solid var(--jai-border-strong);
  background: var(--jai-card);
  overflow: hidden;
  min-width: 0;
}
.jade-ai-diff-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 6px 9px;
  background: var(--jai-surface);
  border-bottom: 1px solid var(--jai-border);
  font-size: 11px;
  font-weight: 600;
  color: var(--jai-text);
  flex-wrap: wrap;
}
.jade-ai-diff-stats {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
}
.jade-ai-diff-stat-add { color: var(--jai-add-fg); }
.jade-ai-diff-stat-del { color: var(--jai-del-fg); }
.jade-ai-diff-body {
  max-height: 220px;
  overflow-y: auto;
  overflow-x: auto;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 11px;
  line-height: 1.45;
  padding: 4px 0;
}
.jade-ai-diff-line {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  padding: 1px 8px;
  white-space: pre-wrap;
  word-break: break-word;
}
.jade-ai-diff-del {
  background: var(--jai-del-bg);
  color: var(--jai-del-fg);
}
.jade-ai-diff-add {
  background: var(--jai-add-bg);
  color: var(--jai-add-fg);
}
.jade-ai-diff-ctx {
  color: var(--jai-muted);
}
.jade-ai-diff-sep {
  color: var(--jai-muted);
  text-align: center;
  font-size: 10px;
  padding: 1px 8px;
  opacity: 0.7;
}
.jade-ai-diff-gutter {
  width: 10px;
  flex-shrink: 0;
  font-weight: 700;
  user-select: none;
}
.jade-ai-rev-guard,
.jade-ai-dirty-guard {
  margin: 6px 8px 0;
  padding: 6px 8px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 500;
  background: var(--jai-warn-bg);
  color: var(--jai-warn-fg);
  border: 1px solid var(--jai-warn-bd);
  overflow-wrap: anywhere;
}
.jade-ai-diff-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  padding: 7px 8px;
  border-top: 1px solid var(--jai-border);
  background: var(--jai-surface);
}
.jade-ai-apply-btn {
  flex: 1 1 100%;
  height: 27px;
  padding: 0 10px;
  border-radius: 6px;
  border: 0;
  background: var(--jai-accent);
  color: var(--jai-accent-fg);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}
.jade-ai-apply-btn:hover {
  filter: brightness(1.06);
}
.jade-ai-save-new-btn,
.jade-ai-copy-btn {
  flex: 1 1 auto;
  height: 25px;
  padding: 0 8px;
  border-radius: 6px;
  border: 1px solid var(--jai-border-strong);
  background: var(--jai-card);
  color: var(--jai-text);
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
}
.jade-ai-save-new-btn:hover,
.jade-ai-copy-btn:hover {
  background: var(--jai-surface);
}
.jade-ai-tags-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 9px;
  border-radius: 8px;
  border: 1px solid var(--jai-border);
  background: var(--jai-card);
}
.jade-ai-tags-list {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.jade-ai-tag-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 500;
  background: var(--jai-tag-bg);
  color: var(--jai-tag-fg);
  border: 1px solid var(--jai-tag-bd);
}
.jade-ai-apply-tags-btn {
  height: 27px;
  padding: 0 10px;
  border-radius: 6px;
  border: 1px solid var(--jai-ok-bd);
  background: var(--jai-ok-bg);
  color: var(--jai-ok-fg);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}
.jade-ai-apply-tags-btn:hover {
  filter: brightness(0.97);
}
.jade-ai-composer {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 8px 10px;
  border-top: 1px solid var(--jai-border);
  background: var(--jai-card);
  flex-shrink: 0;
}
.jade-ai-input {
  width: 100%;
  min-height: 48px;
  max-height: 110px;
  resize: vertical;
  padding: 6px 8px;
  border-radius: 6px;
  border: 1px solid var(--jai-border-strong);
  background: var(--jai-bg);
  color: var(--jai-text);
  font-size: 12px;
  font-family: inherit;
  outline: none;
  box-sizing: border-box;
}
.jade-ai-input:focus {
  border-color: var(--jai-accent);
}
.jade-ai-composer-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.jade-ai-composer-hint {
  font-size: 10px;
  color: var(--jai-muted);
}
.jade-ai-send-btn {
  height: 25px;
  padding: 0 12px;
  border-radius: 6px;
  border: 0;
  background: var(--jai-accent);
  color: var(--jai-accent-fg);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}
.jade-ai-send-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
`
  document.head.appendChild(st)
}

class AiCopilotController {
  private status: AiStatusInfo | null = null
  private statusLoaded = false
  private statusLoading = false
  private includeNeighbors = false
  private busy = false
  private promptText = ''
  private binding: ProposalBinding | null = null
  private revGuardMsg = ''
  private tagsGuardMsg = ''
  private toastMsg = ''
  private lastHost: HTMLElement | null = null
  private lastActivePath = ''
  private observer: MutationObserver | null = null

  constructor() {
    if (typeof window !== 'undefined') {
      ;(globalThis as any).__autoJadeAiCopilot = this
      this.startWatching()
    }
  }

  private getStore(): any {
    return (globalThis as any).__autoJadeStore
  }

  private getApp(): any {
    return (globalThis as any).__autoJadeApp
  }

  private unwrap<T>(v: any, fb: T): T {
    if (v && typeof v === 'object' && 'value' in v) return v.value as T
    return v === undefined || v === null ? fb : (v as T)
  }

  private getActiveDocState() {
    const st = this.getStore()
    return {
      tabCount: Number(this.unwrap(st?.tab_count, 0)),
      path: normSlash(String(this.unwrap(st?.active_path, ''))),
      title: String(this.unwrap(st?.active_title, '')),
      body: String(this.unwrap(st?.active_body, '')),
      rev: Number(this.unwrap(st?.active_rev, 0)),
      key: String(this.unwrap(st?.active_key, '')),
      dirty: Boolean(this.unwrap(st?.active_dirty, false)),
      readMode: Boolean(this.unwrap(st?.read_mode, false)),
      preview: Boolean(this.unwrap(st?.preview, false)),
      richMode: Boolean(this.unwrap(st?.rich_mode, false)),
      ro: String(this.unwrap(st?.active_ro, '')),
    }
  }

  private isTabDirty(targetPath: string): boolean {
    const st = this.getStore()
    const norm = normSlash(targetPath)
    const tabs: any[] = this.unwrap(st?.tabs, [])
    if (Array.isArray(tabs)) {
      for (const t of tabs) {
        if (normSlash(String(t?.path || '')) === norm) {
          return Boolean(t?.dirty)
        }
      }
    }
    const active = this.getActiveDocState()
    if (active.path === norm) return active.dirty
    return false
  }

  private captureSelection(activeKey: string, body: string): { from: number; to: number; text: string } {
    const bridge = (globalThis as any).__autoEditorBridge
    if (activeKey && bridge && typeof bridge.getSelection === 'function') {
      try {
        const sel = bridge.getSelection(activeKey)
        if (sel && typeof sel.from === 'number' && typeof sel.to === 'number' && sel.to > sel.from) {
          const from = Math.max(0, Math.min(body.length, sel.from))
          const to = Math.max(from, Math.min(body.length, sel.to))
          return { from, to, text: body.slice(from, to) }
        }
      } catch {}
    }
    return { from: 0, to: 0, text: '' }
  }

  private startWatching(): void {
    const check = () => {
      const host = document.querySelector('.jade-ai-host') as HTMLElement | null
      if (!host) {
        this.lastHost = null
        return
      }
      const curPath = this.getActiveDocState().path
      if (host !== this.lastHost) {
        this.lastHost = host
        this.lastActivePath = curPath
        ensureStyles()
        this.bindHostEvents(host)
        this.render()
        if (!this.statusLoaded && !this.statusLoading) {
          void this.refreshStatus()
        }
      } else if (curPath !== this.lastActivePath) {
        this.lastActivePath = curPath
        this.render()
      }
    }

    if (typeof MutationObserver !== 'undefined') {
      this.observer = new MutationObserver(() => check())
      const attach = () => {
        if (document.body) {
          this.observer!.observe(document.body, { childList: true, subtree: true })
          check()
        }
      }
      if (document.body) attach()
      else window.addEventListener('DOMContentLoaded', attach, { once: true })
    }
    setInterval(check, 350)
  }

  private returnFocusToEditor(): void {
    const st = this.getStore()
    try {
      st?.FocusReturn?.()
    } catch {}
    const cm = document.querySelector('.cm-content') as HTMLElement | null
    if (cm) {
      try {
        cm.focus()
      } catch {}
    }
  }

  private bindHostEvents(host: HTMLElement): void {
    if ((host as any).__jadeAiBound) return
    ;(host as any).__jadeAiBound = true

    host.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        this.returnFocusToEditor()
      }
    })

    host.addEventListener('click', (e: MouseEvent) => {
      const target = e.target as HTMLElement | null
      if (!target) return

      const refreshBtn = target.closest('.jade-ai-refresh-btn')
      if (refreshBtn) {
        void this.refreshStatus()
        return
      }
      const ctxActive = target.closest('.jade-ai-ctx-active')
      if (ctxActive) {
        this.includeNeighbors = false
        this.render()
        return
      }
      const ctxNeighbors = target.closest('.jade-ai-ctx-neighbors')
      if (ctxNeighbors) {
        this.includeNeighbors = true
        this.render()
        return
      }
      const srcChip = target.closest('.jade-ai-src-chip, .jade-ai-cite-btn') as HTMLElement | null
      if (srcChip) {
        const p = srcChip.getAttribute('data-src-path') || srcChip.getAttribute('data-cite-path') || ''
        if (p) {
          this.getApp()?.OpenLink?.(p)
        }
        return
      }
      const actBtn = target.closest('.jade-ai-action-btn') as HTMLElement | null
      if (actBtn) {
        const action = actBtn.getAttribute('data-ai-action') || 'summarize'
        void this.runAssist(action)
        return
      }
      if (target.closest('.jade-ai-apply-btn')) {
        void this.applyProposalToEditor()
        return
      }
      if (target.closest('.jade-ai-save-new-btn')) {
        void this.saveProposalAsNewNote()
        return
      }
      if (target.closest('.jade-ai-copy-btn')) {
        void this.copyProposalText()
        return
      }
      if (target.closest('.jade-ai-apply-tags-btn')) {
        void this.applySuggestedTags()
        return
      }
      if (target.closest('.jade-ai-send-btn')) {
        void this.runAssist('ask')
      }
    })

    host.addEventListener('input', (e: Event) => {
      const t = e.target as HTMLTextAreaElement | null
      if (t && t.classList.contains('jade-ai-input')) {
        this.promptText = t.value
      }
    })

    host.addEventListener('keydown', (e: KeyboardEvent) => {
      const t = e.target as HTMLTextAreaElement | null
      if (t && t.classList.contains('jade-ai-input')) {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault()
          void this.runAssist('ask')
        }
      }
    })
  }

  async refreshStatus(): Promise<AiStatusInfo | null> {
    this.statusLoading = true
    this.render()
    try {
      const data = await readApiJson('/api/ai_status')
      if (data && typeof data === 'object') {
        this.status = {
          ok: Boolean(data.ok),
          capability: String(data.capability || 'ai'),
          protocol: String(data.protocol || 'auto-ai.aaid/1'),
          available: Boolean(data.available),
          disabled: Boolean(data.disabled),
          rejected_url: Boolean(data.rejected_url),
          offline_fallback: data.offline_fallback !== false,
          provider_url: String(data.provider_url || ''),
          default_model: String(data.default_model || ''),
          models: Array.isArray(data.models) ? data.models.map(String) : [],
          reason: String(data.reason || ''),
        }
      }
    } catch {
      this.status = {
        ok: true,
        capability: 'ai',
        protocol: 'auto-ai.aaid/1',
        available: false,
        disabled: false,
        rejected_url: false,
        offline_fallback: true,
        provider_url: '',
        default_model: '',
        models: [],
        reason: '状态探测失败，已自动运行在离线本地模式',
      }
    } finally {
      this.statusLoaded = true
      this.statusLoading = false
      this.render()
    }
    return this.status
  }

  async runAssist(action: string): Promise<AiAssistResult | null> {
    if (this.busy) return null
    const doc = this.getActiveDocState()
    const sel = this.captureSelection(doc.key, doc.body)
    const q = this.promptText.trim()

    this.busy = true
    this.revGuardMsg = ''
    this.tagsGuardMsg = ''
    this.toastMsg = ''
    this.render()

    try {
      const res = await readApiJson('/api/ai_assist', {
        action,
        doc_path: doc.path,
        doc_rev: doc.rev,
        source_text: doc.body,
        selection_text: action === 'polish' ? sel.text : '',
        question: action === 'ask' ? q : '',
        include_neighbors: this.includeNeighbors,
        model: this.status?.default_model || '',
        max_context_chars: 6000,
      })

      if (res && res.ok) {
        const parsed: AiAssistResult = {
          ok: true,
          mode: String(res.mode || 'offline'),
          model: String(res.model || 'offline-local'),
          action: String(res.action || action),
          doc_path: normSlash(String(res.doc_path ?? doc.path)),
          base_rev: Number(res.base_rev ?? doc.rev),
          answer: String(res.answer || ''),
          proposed_text: String(res.proposed_text || ''),
          target_scope: String(res.target_scope || 'none'),
          suggested_tags: Array.isArray(res.suggested_tags) ? res.suggested_tags.map(String) : [],
          context_sources: Array.isArray(res.context_sources) ? res.context_sources : [],
          reason: String(res.reason || ''),
        }
        this.binding = {
          doc_path: doc.path,
          base_rev: doc.rev,
          base_body: doc.body,
          sel_from: sel.from,
          sel_to: sel.to,
          sel_text: sel.text,
          result: parsed,
        }
        if (this.status) {
          this.status = {
            ...this.status,
            available: parsed.mode === 'aaid',
            default_model: parsed.mode === 'aaid' ? parsed.model : this.status.default_model,
            reason: parsed.reason || this.status.reason,
          }
        }
        if (action === 'ask') {
          this.promptText = ''
        }
        return parsed
      }
      this.revGuardMsg = 'AI 辅助请求失败，请重试'
      return null
    } catch (err) {
      this.revGuardMsg = 'AI 辅助请求异常：' + String(err)
      return null
    } finally {
      this.busy = false
      this.render()
    }
  }

  async applyProposalToEditor(): Promise<boolean> {
    if (!this.binding || !this.binding.result.proposed_text) return false
    const prop = this.binding
    const doc = this.getActiveDocState()

    // Guard 1: Editable Source Mode check
    if (doc.tabCount === 0 || doc.readMode || doc.preview || doc.richMode || doc.ro !== '') {
      this.revGuardMsg =
        '当前为只读/预览/富文本模式或无活动文档，已拦截覆写。请切换至源码编辑态后重试，或使用「另存为新笔记」/「复制」。'
      this.toastMsg = ''
      this.render()
      return false
    }

    // Guard 2: Strict Path Binding + Revision Drift Gate
    if (doc.path !== prop.doc_path) {
      this.revGuardMsg = `当前活动文档（${doc.path || '无'}）与建议归属文档（${prop.doc_path}）不一致，已拦截覆写，请切回原文档或重新生成。`
      this.toastMsg = ''
      this.render()
      return false
    }
    if (doc.rev !== prop.base_rev || doc.body !== prop.base_body) {
      this.revGuardMsg = `文档已变更（当前 rev ${doc.rev} ≠ 基准 rev ${prop.base_rev}），已拦截覆写，请重新生成或复制。`
      this.toastMsg = ''
      this.render()
      return false
    }

    const bridge = (globalThis as any).__autoEditorBridge
    if (!bridge || typeof bridge.completeRange !== 'function' || !doc.key) {
      this.revGuardMsg = '源码编辑器尚未就绪，未能应用修改。'
      this.render()
      return false
    }

    const scope = prop.result.target_scope
    let fromRaw = 0
    let toRaw = doc.body.length
    let replacement = prop.result.proposed_text
    if (scope === 'selection' && prop.sel_to > prop.sel_from) {
      fromRaw = prop.sel_from
      toRaw = prop.sel_to
    } else if (scope === 'append') {
      fromRaw = doc.body.length
      toRaw = doc.body.length
    } else {
      fromRaw = 0
      toRaw = doc.body.length
    }

    // Single isolated CM6 transaction -> ONE Ctrl+Z cleanly restores exact original bytes!
    const ok = Boolean(bridge.completeRange(doc.key, fromRaw, toRaw, replacement, true))
    if (!ok) {
      this.revGuardMsg = '编辑器事务未生效，请重试。'
      this.render()
      return false
    }

    this.revGuardMsg = ''
    this.toastMsg = '已单步应用到编辑区（按一次 Ctrl+Z 即可完整撤销）'
    this.render()
    this.returnFocusToEditor()
    return true
  }

  async saveProposalAsNewNote(): Promise<boolean> {
    if (!this.binding) return false
    const content = this.binding.result.proposed_text || this.binding.result.answer
    if (!content.trim()) return false

    const stem = fileStem(this.binding.doc_path || this.getActiveDocState().path)
    const baseStem = `${stem}-ai`
    let createdPath = ''
    for (let attempt = 0; attempt < 10; attempt++) {
      const candidate = attempt === 0 ? `${baseStem}.ad` : `${baseStem}-${attempt + 1}.ad`
      const rawEnv = await readApiJson('/api/write_source_versioned', {
        path: candidate,
        expected_version: '',
        body: content,
        mode: 'create',
      })
      const status = String(rawEnv ?? '').split('\n')[0]?.trim() || ''
      if (status === 'saved') {
        createdPath = candidate
        break
      }
      if (status !== 'exists') {
        this.revGuardMsg = `另存为新笔记失败（${status || 'unknown'}）`
        this.render()
        return false
      }
    }

    if (!createdPath) {
      this.revGuardMsg = '目标文件名冲突过多，未能创建新笔记（已拒绝覆盖同名文件）。'
      this.render()
      return false
    }

    this.revGuardMsg = ''
    this.toastMsg = `已排他新建笔记：${createdPath}`
    const app = this.getApp()
    try {
      app?.NamesRefresh?.()
      app?.TreeRefresh?.()
      app?.OpenLink?.(createdPath)
    } catch {}
    this.render()
    return true
  }

  async copyProposalText(): Promise<void> {
    if (!this.binding) return
    const text = this.binding.result.proposed_text || this.binding.result.answer
    if (!text) return
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text)
      } else {
        const ta = document.createElement('textarea')
        ta.value = text
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        document.execCommand('copy')
        ta.remove()
      }
      this.toastMsg = '已复制到剪贴板'
      this.render()
    } catch {
      this.toastMsg = '复制失败，请手动选中复制'
      this.render()
    }
  }

  async applySuggestedTags(): Promise<boolean> {
    const tags = this.binding?.result.suggested_tags || []
    if (tags.length === 0) return false
    const doc = this.getActiveDocState()
    const boundPath = normSlash(this.binding?.doc_path || '')
    if (!boundPath) {
      this.tagsGuardMsg = '请先针对已保存的工作区文档生成推荐标签后再追加。'
      this.toastMsg = ''
      this.render()
      return false
    }

    // SAFETY GUARD 1 (F-03): Active document MUST match bound suggestion doc_path (never mutate another doc!)
    if (doc.path !== boundPath) {
      this.tagsGuardMsg = `已阻止写回：当前活动文档（${doc.path || '无'}）与标签建议归属文档（${boundPath}）不一致，请切回「${boundPath}」或重新生成推荐标签（零写盘）。`
      this.toastMsg = ''
      this.render()
      return false
    }

    // SAFETY GUARD 2 (F-03): Refuse read-only documents
    if (doc.ro !== '') {
      this.tagsGuardMsg = `已阻止写回：文档「${boundPath}」处于只读保护状态，无法修改 Frontmatter（零写盘）。`
      this.toastMsg = ''
      this.render()
      return false
    }

    const targetPath = boundPath

    // SAFETY GUARD 3: Refuse dirty open tabs FIRST — ZERO disk writes!
    if (this.isTabDirty(targetPath)) {
      this.tagsGuardMsg = `已阻止写回：文档「${targetPath}」存在未保存修改，请先保存（Ctrl+S）后再追加标签（零写盘）。`
      this.toastMsg = ''
      this.render()
      return false
    }

    // Read fresh disk version & existing frontmatter tags via PLAN-044
    const verEnvRaw = await readApiJson('/api/read_source_versioned', { path: targetPath })
    const envText = String(verEnvRaw ?? '')
    const parts: string[] = []
    let rest = envText
    for (let i = 0; i < 3; i++) {
      const nl = rest.indexOf('\n')
      if (nl >= 0) {
        parts.push(rest.slice(0, nl))
        rest = rest.slice(nl + 1)
      } else {
        parts.push(rest)
        rest = ''
      }
    }
    parts.push(rest)
    const rStatus = (parts[0] || '').trim()
    const expectedVersion = (parts[1] || '').trim()
    const diskContent = parts[3] || ''
    if (rStatus !== 'ok' || !expectedVersion) {
      this.tagsGuardMsg = `无法读取文档版本（${rStatus || 'unknown'}），已取消写回。`
      this.render()
      return false
    }

    const existing = extractExistingFmTags(diskContent)
    const merged = [...existing]
    for (const tg of tags) {
      const clean = tg.replace(/^#/, '').trim()
      if (clean && !merged.some((x) => x.toLowerCase() === clean.toLowerCase())) {
        merged.push(clean)
      }
    }

    const patchRes = await readApiJson('/api/base_patch_prop', {
      path: targetPath,
      expected_version: expectedVersion,
      key: 'tags',
      value: merged.join(', '),
    })

    if (!patchRes || !patchRes.ok) {
      this.tagsGuardMsg = `标签写回被拒绝（${patchRes?.status || 'error'}）：${patchRes?.error || '版本冲突或权限受限'}`
      this.toastMsg = ''
      this.render()
      return false
    }

    // Sync clean open tab via PLAN-063 BaseSyncCleanTab (keeps dirty=false, updates version & body)
    const st = this.getStore()
    if (typeof patchRes.content === 'string') {
      st?.BaseSyncCleanTab?.(targetPath, patchRes.content, String(patchRes.expected_version || ''))
      setTimeout(() => (globalThis as any).__autoJadeSyncProperties?.(), 30)
    }
    try {
      this.getApp()?.NamesRefresh?.()
    } catch {}

    this.tagsGuardMsg = ''
    this.toastMsg = `已无损追加标签至 Frontmatter（共 ${merged.length} 个标签，正文逐字节不变）`
    this.render()
    return true
  }

  render(): void {
    const host = this.lastHost || (document.querySelector('.jade-ai-host') as HTMLElement | null)
    if (!host) return
    ensureStyles()

    const doc = this.getActiveDocState()
    const st = this.status
    const isConnected = Boolean(st?.available)
    const isRejected = Boolean(st?.rejected_url)
    const statusCls = isConnected ? 'is-connected' : isRejected ? 'is-rejected' : ''
    const statusLabel = this.statusLoading
      ? '探测 AutoAI…'
      : isConnected
        ? `AutoAI 已连接 · ${st?.default_model || 'aaid'}`
        : isRejected
          ? '离线本地模式 · 已拦截非回环地址'
          : '离线本地模式'

    // Build transparent context sources strip
    const sources: AiContextSource[] =
      this.binding && this.binding.doc_path === doc.path && this.binding.result.context_sources.length > 0
        ? this.binding.result.context_sources
        : doc.path
          ? [
              {
                index: 1,
                path: doc.path,
                title: doc.title || fileStem(doc.path),
                role: 'active',
                chars: doc.body.length,
              },
            ]
          : []

    const totalChars = sources.reduce((acc, s) => acc + (Number(s.chars) || 0), 0)
    const sourcesHtml =
      sources.length > 0
        ? sources
            .map(
              (s) =>
                `<button type="button" class="jade-ai-src-chip ${s.role === 'neighbor' ? 'is-neighbor' : ''}" data-src-path="${escapeHtml(s.path)}" title="${escapeHtml(s.path)} (${s.chars} 字符)">[${s.index}] ${escapeHtml(s.title || fileStem(s.path))}</button>`,
            )
            .join('')
        : `<span class="jade-ai-budget-tag">请先打开文档以构建透明上下文</span>`

    // Render result sections
    let bodyHtml = ''
    if (st?.reason && !isConnected) {
      bodyHtml += `<div class="jade-ai-reason-note">${escapeHtml(st.reason)}</div>`
    }
    if (this.toastMsg) {
      bodyHtml += `<div class="jade-ai-toast">${escapeHtml(this.toastMsg)}</div>`
    }

    if (this.busy) {
      bodyHtml += `<div class="jade-ai-empty"><div class="jade-ai-empty-title">正在分析透明上下文…</div>不会修改你的文档或磁盘。</div>`
    } else if (!this.binding) {
      bodyHtml += `
        <div class="jade-ai-empty">
          <div class="jade-ai-empty-title">本地优先 AI 知识副驾驶</div>
          <div>· 绝不保存 API Key，仅消费本地 AutoAI (aaid) 或离线确定性分析。</div>
          <div>· 全部改写必须经行级 Diff 审查确认，一次 Ctrl+Z 完整撤销。</div>
        </div>`
    } else {
      const res = this.binding.result
      const modeBadge = res.mode === 'aaid' ? `AutoAI · ${res.model}` : '离线本地分析'
      bodyHtml += `
        <div class="jade-ai-answer-card">
          <div class="jade-ai-card-head">
            <span class="jade-ai-card-title">副驾驶回复</span>
            <span>${escapeHtml(modeBadge)}</span>
          </div>
          <div class="jade-ai-answer-body">${renderAnswerHtml(res.answer, res.context_sources)}</div>
        </div>`

      if (res.proposed_text) {
        let baseText = this.binding.base_body
        let nextText = res.proposed_text
        let scopeLabel = '全文润色'
        if (res.target_scope === 'selection' && this.binding.sel_text) {
          baseText = this.binding.sel_text
          scopeLabel = '选区润色'
        } else if (res.target_scope === 'append') {
          const tailLines = this.binding.base_body.replace(/\r\n/g, '\n').split('\n').slice(-2).join('\n')
          baseText = tailLines
          nextText = tailLines + res.proposed_text
          scopeLabel = '文末追加'
        }
        const diff = computeLineDiff(baseText, nextText)
        const diffLinesHtml = diff.lines
          .map((dl) => {
            if (dl.kind === 'sep') return `<div class="jade-ai-diff-sep">···</div>`
            const cls =
              dl.kind === 'del'
                ? 'jade-ai-diff-line jade-ai-diff-del'
                : dl.kind === 'add'
                  ? 'jade-ai-diff-line jade-ai-diff-add'
                  : 'jade-ai-diff-line jade-ai-diff-ctx'
            const g = dl.kind === 'del' ? '-' : dl.kind === 'add' ? '+' : ' '
            return `<div class="${cls}"><span class="jade-ai-diff-gutter">${g}</span><span>${escapeHtml(dl.text)}</span></div>`
          })
          .join('')

        const revGuardHtml = this.revGuardMsg
          ? `<div class="jade-ai-rev-guard">${escapeHtml(this.revGuardMsg)}</div>`
          : ''

        bodyHtml += `
          <div class="jade-ai-diff-card" data-base-rev="${res.base_rev}">
            <div class="jade-ai-diff-head">
              <span>修改建议审查 · 基准 rev ${res.base_rev}</span>
              <span class="jade-ai-diff-stats">
                <span>${escapeHtml(scopeLabel)}</span>
                <span class="jade-ai-diff-stat-add">+${diff.added}</span>
                <span class="jade-ai-diff-stat-del">-${diff.removed}</span>
              </span>
            </div>
            <div class="jade-ai-diff-body">${diffLinesHtml}</div>
            ${revGuardHtml}
            <div class="jade-ai-diff-actions">
              <button type="button" class="jade-ai-apply-btn">应用到编辑区 (单步撤销)</button>
              <button type="button" class="jade-ai-save-new-btn">另存为新笔记</button>
              <button type="button" class="jade-ai-copy-btn">复制</button>
            </div>
          </div>`
      }

      if (res.suggested_tags && res.suggested_tags.length > 0) {
        const pillsHtml = res.suggested_tags
          .map((t) => `<span class="jade-ai-tag-pill">#${escapeHtml(t)}</span>`)
          .join('')
        const dirtyGuardHtml = this.tagsGuardMsg
          ? `<div class="jade-ai-dirty-guard">${escapeHtml(this.tagsGuardMsg)}</div>`
          : ''
        bodyHtml += `
          <div class="jade-ai-tags-card">
            <div class="jade-ai-card-head">
              <span class="jade-ai-card-title">推荐标签（无损 Frontmatter）</span>
              <span>${res.suggested_tags.length} 项</span>
            </div>
            <div class="jade-ai-tags-list">${pillsHtml}</div>
            ${dirtyGuardHtml}
            <button type="button" class="jade-ai-apply-tags-btn">+ 追加标签 (无损 FM)</button>
          </div>`
      }
    }

    const prevFocused = document.activeElement?.classList?.contains('jade-ai-input')
    host.innerHTML = `
      <div class="jade-ai-root">
        <div class="jade-ai-header">
          <div class="jade-ai-status-row">
            <span class="jade-ai-status-badge ${statusCls}" title="${escapeHtml(st?.provider_url || st?.reason || statusLabel)}">
              <span class="jade-ai-status-dot"></span>
              <span class="jade-ai-status-text">${escapeHtml(statusLabel)}</span>
            </span>
            <button type="button" class="jade-ai-refresh-btn" title="刷新 AutoAI 连接状态">刷新</button>
          </div>
          <div class="jade-ai-ctx-row">
            <div class="jade-ai-ctx-toggle">
              <button type="button" class="jade-ai-ctx-btn jade-ai-ctx-active ${!this.includeNeighbors ? 'is-active' : ''}">当前文档</button>
              <button type="button" class="jade-ai-ctx-btn jade-ai-ctx-neighbors ${this.includeNeighbors ? 'is-active' : ''}">+1跳邻域</button>
            </div>
            <span class="jade-ai-budget-tag">${sources.length} 篇 · ${totalChars} 字符</span>
          </div>
        </div>
        <div class="jade-ai-context-sources">${sourcesHtml}</div>
        <div class="jade-ai-actions">
          <button type="button" class="jade-ai-action-btn jade-ai-action-summarize" data-ai-action="summarize" ${this.busy ? 'disabled' : ''}>摘要</button>
          <button type="button" class="jade-ai-action-btn jade-ai-action-polish" data-ai-action="polish" ${this.busy ? 'disabled' : ''}>润色</button>
          <button type="button" class="jade-ai-action-btn jade-ai-action-outline" data-ai-action="outline" ${this.busy ? 'disabled' : ''}>行动项</button>
          <button type="button" class="jade-ai-action-btn jade-ai-action-suggest_tags" data-ai-action="suggest_tags" ${this.busy ? 'disabled' : ''}>推荐标签</button>
        </div>
        <div class="jade-ai-scroll">${bodyHtml}</div>
        <div class="jade-ai-composer">
          <textarea class="jade-ai-input" placeholder="基于当前透明上下文提问… (Enter 发送，Esc 返回编辑)">${escapeHtml(this.promptText)}</textarea>
          <div class="jade-ai-composer-bar">
            <span class="jade-ai-composer-hint">只读快照 · 零自动覆写</span>
            <button type="button" class="jade-ai-send-btn" ${this.busy ? 'disabled' : ''}>发送</button>
          </div>
        </div>
      </div>
    `

    if (prevFocused) {
      const inp = host.querySelector('.jade-ai-input') as HTMLTextAreaElement | null
      if (inp) {
        inp.focus()
        inp.selectionStart = inp.selectionEnd = inp.value.length
      }
    }
  }
}

export function installAiCopilotBridge(): void {
  const g = globalThis as any
  if (g.__autoJadeAiCopilot) return
  g.__autoJadeAiCopilot = new AiCopilotController()
}
