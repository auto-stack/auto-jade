// autoquery-client.ts — PLAN-076 AutoQuery Live Embedded Queries & No-Code Visual Query Builder.
//
// Two integrated capabilities:
//   Part A — Live Embedded ```autoquery Block Hydrator:
//     - Automatically detects rendered fenced ```autoquery blocks in Preview, Reading Mode,
//       Split Preview, and Block Rich views (NEVER mutates .cm-editor Source view or document bytes!).
//     - Evaluates via pure read-only POST /api/autoquery_eval with monotonic hydrateSeq guard.
//     - Renders interactive AutoQuery Live Cards (KPI strip + Table / List / Tasks / Metrics views,
//       client-side column sort, clickable document & task-line jumps, amber syntax diagnostic card).
//     - Auto-rehydrates on tab switch, mode toggle, and document save.
//   Part B — No-Code Visual AutoQuery Builder Overlay (.jade-query-overlay -> .jade-query-host):
//     - Opened via Ribbon (.jade-ribbon-autoquery), Ctrl+Shift+X, View menu, Command Palette, or
//       embedded card 「编辑查询」 / 「在构建器中修复」.
//     - Left visual builder form (View Type, Folder Scope, Filter Chips + quick-add, Column checkboxes,
//       Sort, Limit, Metric Field, Group By) + live monospace ```autoquery DSL code preview.
//     - Right live workspace evaluation preview pane showing real KPI strip & query results.
//     - Single-step Ctrl+Z undo insertion via CM6 bridge.completeRange(..., true) in Source mode;
//       blocked with explicit amber notice in Read-only / Preview mode (ZERO writes).
//     - Strict focus/keystroke isolation (.jade-query-shell tabindex="-1", immediate .cm-editor blur,
//       Escape returns focus to .cm-content) and strict escapeHtml everywhere (ZERO XSS).

export type AqViewType = 'table' | 'list' | 'tasks' | 'metrics'

export interface AqErrorItem {
  line: number
  code: string
  message: string
}

export interface AqQueryMeta {
  view: AqViewType
  from: string
  where: string
  fields: string[]
  sort: string
  sort_field: string
  sort_dir: 'asc' | 'desc'
  limit: number
  metric_field: string
  group_by: string
}

export interface AqStats {
  scanned_docs: number
  truncated: boolean
  total_matched: number
  returned_count: number
  total_tasks_matched: number
  returned_tasks_count: number
}

export interface AqMetrics {
  doc_count: number
  total_words: number
  tasks_open: number
  tasks_done: number
  tasks_total: number
  task_completion_pct: number
  high_priority_count: number
  total_in_links: number
  total_out_links: number
  metric_field: string
  metric_count: number
  metric_sum: number
  metric_avg: number
  metric_min: number
  metric_max: number
}

export interface AqRow {
  path: string
  folder: string
  ext: string
  title: string
  status: string
  priority: string
  tags: string[]
  updated: string
  words: number
  tasks: string
  tasks_open: number
  tasks_done: number
  tasks_total: number
  task_pct: number
  in_links: number
  out_links: number
  props: Record<string, string>
  cells: Record<string, string>
}

export interface AqTaskItem {
  path: string
  title: string
  line: number
  text: string
  done: boolean
  priority: string
  due: string
  tags: string[]
}

export interface AqGroupItem {
  key: string
  count: number
  words: number
  tasks_open: number
  tasks_done: number
}

export interface AqFacets {
  folders: string[]
  statuses: string[]
  priorities: string[]
  tags: string[]
  custom_fields: string[]
}

export interface AqEvalResponse {
  ok: boolean
  errors: AqErrorItem[]
  query: AqQueryMeta
  stats: AqStats
  metrics: AqMetrics
  rows: AqRow[]
  tasks: AqTaskItem[]
  groups: AqGroupItem[]
  facets: AqFacets
}

export interface AqBuilderState {
  view: AqViewType
  from: string
  filters: string[]
  fields: string[]
  sortField: string
  sortDir: 'asc' | 'desc'
  limit: number
  metricField: string
  groupBy: string
}

const STYLE_ID = 'jade-autoquery-styles'

const BUILTIN_FIELD_OPTIONS: Array<{ key: string; label: string }> = [
  { key: 'title', label: 'title' },
  { key: 'status', label: 'status' },
  { key: 'priority', label: 'priority' },
  { key: 'tags', label: 'tags' },
  { key: 'updated', label: 'updated' },
  { key: 'words', label: 'words' },
  { key: 'tasks', label: 'tasks' },
  { key: 'in_links', label: 'in_links' },
  { key: 'out_links', label: 'out_links' },
]

const FIELD_HEADER_LABELS: Record<string, string> = {
  title: '文档标题',
  path: '路径',
  folder: '目录',
  ext: '格式',
  status: '状态 (status)',
  priority: '优先级',
  tags: '标签',
  updated: '更新时间',
  words: '字数',
  tasks: '待办进度',
  tasks_open: '未完成',
  tasks_done: '已完成',
  in_links: '入链',
  out_links: '出链',
}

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

function fileBasename(p: string): string {
  const n = normPath(p)
  const parts = n.split('/').filter(Boolean)
  return parts.length > 0 ? parts[parts.length - 1] : n
}

function formatWordsCompact(n: number): string {
  const v = Number(n) || 0
  if (v >= 10000) return `${(v / 1000).toFixed(1)}k`
  if (v >= 1000) return `${(v / 1000).toFixed(1)}k`
  return String(v)
}

function formatNumberNice(n: number): string {
  if (!Number.isFinite(n)) return '0'
  if (Math.abs(n - Math.round(n)) < 0.0005) return String(Math.round(n))
  return String(Number(n.toFixed(2)))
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

async function apiEvalAutoQuery(payload: Record<string, any>): Promise<AqEvalResponse> {
  const reqBody = {
    query_text: String(payload.query_text ?? ''),
    view_type: String(payload.view_type ?? payload.view ?? ''),
    from: String(payload.from ?? ''),
    where_expr: String(payload.where_expr ?? payload.where ?? ''),
    fields: String(payload.fields ?? ''),
    sort: String(payload.sort ?? ''),
    limit: Number(payload.limit ?? 0) || 0,
    metric_field: String(payload.metric_field ?? ''),
    group_by: String(payload.group_by ?? ''),
  }
  const res = await fetch('/api/autoquery_eval', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(reqBody),
  })
  const txt = await res.text()
  let parsed = JSON.parse(txt)
  if (typeof parsed === 'string') parsed = JSON.parse(parsed)
  return parsed as AqEvalResponse
}

export function buildDslFromState(st: AqBuilderState): string {
  const lines: string[] = []
  lines.push(`view: ${st.view}`)
  if (st.from.trim()) {
    const cleanFrom = st.from.trim().replace(/\/+$/, '') + '/'
    lines.push(`from: ${cleanFrom}`)
  }
  const activeFilters = st.filters.map((f) => f.trim()).filter(Boolean)
  if (activeFilters.length > 0) {
    lines.push(`where: ${activeFilters.join(', ')}`)
  }
  const cols = st.fields.length > 0 ? st.fields : ['title', 'status', 'priority', 'updated', 'words']
  lines.push(`fields: ${cols.join(', ')}`)
  if (st.sortField.trim()) {
    lines.push(`sort: ${st.sortField.trim()} ${st.sortDir}`)
  }
  const lim = Math.min(200, Math.max(1, Math.round(Number(st.limit) || 50)))
  if (lim !== 50) {
    lines.push(`limit: ${lim}`)
  }
  if (st.metricField.trim()) {
    lines.push(`metric_field: ${st.metricField.trim()}`)
  }
  if (st.groupBy.trim()) {
    lines.push(`group_by: ${st.groupBy.trim()}`)
  }
  return lines.join('\n')
}

export function parseDslToBuilderState(dsl: string): AqBuilderState {
  const st: AqBuilderState = {
    view: 'table',
    from: '',
    filters: [],
    fields: ['title', 'status', 'priority', 'updated', 'words'],
    sortField: 'updated',
    sortDir: 'desc',
    limit: 50,
    metricField: '',
    groupBy: '',
  }
  const rawLines = String(dsl ?? '').replace(/^\uFEFF/, '').split(/\r?\n/)
  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const idx = trimmed.indexOf(':')
    if (idx < 0) continue
    const key = trimmed.slice(0, idx).trim().toLowerCase()
    const val = trimmed.slice(idx + 1).trim()
    if (key === 'view') {
      const vl = val.toLowerCase()
      if (vl === 'table' || vl === 'list' || vl === 'tasks' || vl === 'metrics') {
        st.view = vl
      }
    } else if (key === 'from') {
      st.from = val
    } else if (key === 'where' && val) {
      const parts = val.split(/[;,]/).map((p) => p.trim()).filter(Boolean)
      for (const p of parts) {
        if (!st.filters.includes(p)) st.filters.push(p)
      }
    } else if (key === 'fields' && val) {
      const cols = val.split(',').map((c) => c.trim()).filter(Boolean)
      if (cols.length > 0) st.fields = cols
    } else if (key === 'sort' && val) {
      const sp = val.split(/\s+/).filter(Boolean)
      if (sp[0]) st.sortField = sp[0].toLowerCase()
      if (sp[1] && (sp[1].toLowerCase() === 'asc' || sp[1].toLowerCase() === 'desc')) {
        st.sortDir = sp[1].toLowerCase() as 'asc' | 'desc'
      } else {
        st.sortDir = 'asc'
      }
    } else if (key === 'limit' && val) {
      const n = parseInt(val, 10)
      if (Number.isFinite(n)) st.limit = Math.min(200, Math.max(1, n))
    } else if (key === 'metric_field') {
      st.metricField = val
    } else if (key === 'group_by') {
      st.groupBy = val
    }
  }
  return st
}

function statusPillMeta(raw: string): { label: string; cls: string } {
  const s = String(raw ?? '').trim()
  const l = s.toLowerCase()
  if (!s) return { label: '—', cls: 'is-muted' }
  if (l === 'in-progress' || l === 'in_progress' || l === 'active' || l === 'doing' || l === '进行中') {
    return { label: s === 'in-progress' ? '进行中' : s, cls: 'is-emerald' }
  }
  if (l === 'review' || l === 'pending' || l === 'todo' || l === '待评审' || l === '待办') {
    return { label: s === 'review' ? '待评审' : s, cls: 'is-amber' }
  }
  if (l === 'done' || l === 'completed' || l === 'shipped' || l === '已完成') {
    return { label: s === 'done' ? '已完成' : s, cls: 'is-slate' }
  }
  if (l === 'blocked' || l === 'failed' || l === '已阻塞') {
    return { label: s, cls: 'is-rose' }
  }
  return { label: s, cls: 'is-sky' }
}

function priorityPillMeta(raw: string): { label: string; cls: string } {
  const s = String(raw ?? '').trim()
  const l = s.toLowerCase()
  if (!s) return { label: '—', cls: 'is-muted' }
  if (l === 'high' || l === 'p0' || l === 'urgent' || l === '高') {
    return { label: l === 'high' ? '高' : s, cls: 'is-high' }
  }
  if (l === 'medium' || l === 'p1' || l === '中') {
    return { label: l === 'medium' ? '中' : s, cls: 'is-med' }
  }
  if (l === 'low' || l === 'p2' || l === '低') {
    return { label: l === 'low' ? '低' : s, cls: 'is-low' }
  }
  return { label: s, cls: 'is-med' }
}

function compareRowsClient(a: AqRow, b: AqRow, field: string, dir: 'asc' | 'desc'): number {
  const f = field.toLowerCase()
  let cmp = 0
  if (f === 'words' || f === 'tasks_open' || f === 'tasks_done' || f === 'in_links' || f === 'out_links') {
    cmp = Number((a as any)[f] || 0) - Number((b as any)[f] || 0)
  } else if (f === 'tasks') {
    cmp = Number(a.task_pct || 0) - Number(b.task_pct || 0)
  } else {
    const sa = String(a.cells?.[field] ?? (a as any)[f] ?? a.props?.[field] ?? '')
    const sb = String(b.cells?.[field] ?? (b as any)[f] ?? b.props?.[field] ?? '')
    const na = Number(sa)
    const nb = Number(sb)
    if (sa !== '' && sb !== '' && Number.isFinite(na) && Number.isFinite(nb)) {
      cmp = na - nb
    } else {
      const al = sa.toLowerCase()
      const bl = sb.toLowerCase()
      cmp = al < bl ? -1 : al > bl ? 1 : 0
    }
  }
  if (cmp !== 0) return dir === 'desc' ? -cmp : cmp
  return a.path.localeCompare(b.path)
}

// ============================================================================
// Styles (Dark & Light Theme Tokens matching PLAN-076 UI Mockup)
// ============================================================================

function ensureStyles(): void {
  if (typeof document === 'undefined') return
  if (document.getElementById(STYLE_ID)) return
  const st = document.createElement('style')
  st.id = STYLE_ID
  st.textContent = `
/* ==== PLAN-076 AutoQuery Light & Dark Theme Tokens ==== */
.jade-aq-embed-host,
.jade-query-overlay {
  --aq-bg: #f8fafc;
  --aq-panel-bg: #ffffff;
  --aq-sub-bg: #f1f5f9;
  --aq-card-bg: #ffffff;
  --aq-kpi-bg: #f8fafc;
  --aq-row-hover: #f1f5f9;
  --aq-divider: #e2e8f0;
  --aq-border: #cbd5e1;
  --aq-text: #0f172a;
  --aq-text-soft: #334155;
  --aq-muted: #64748b;
  --aq-input-bg: #ffffff;
  --aq-code-bg: #0f172a;
  --aq-code-border: #1e293b;
  --aq-code-text: #e2e8f0;
  --aq-code-key: #34d399;
  --aq-emerald: #059669;
  --aq-emerald-hover: #047857;
  --aq-emerald-fg: #ffffff;
  --aq-emerald-soft: rgba(16, 185, 129, 0.12);
  --aq-emerald-border: rgba(16, 185, 129, 0.42);
  --aq-emerald-text: #047857;
  --aq-sky: #2563eb;
  --aq-sky-soft: rgba(59, 130, 246, 0.12);
  --aq-sky-border: rgba(59, 130, 246, 0.35);
  --aq-sky-text: #1d4ed8;
  --aq-amber-soft: rgba(245, 158, 11, 0.13);
  --aq-amber-border: rgba(245, 158, 11, 0.48);
  --aq-amber-text: #b45309;
  --aq-rose-soft: rgba(244, 63, 94, 0.12);
  --aq-rose-border: rgba(244, 63, 94, 0.38);
  --aq-rose-text: #be123c;
  --aq-slate-soft: rgba(100, 116, 139, 0.12);
  --aq-slate-border: rgba(100, 116, 139, 0.32);
  --aq-slate-text: #475569;
  --aq-bar-track: #e2e8f0;
  --aq-bar-fill: #3b82f6;
  --aq-shadow: 0 6px 22px rgba(15, 23, 42, 0.08);
  color: var(--aq-text);
  font-family: system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
}

.dark .jade-aq-embed-host,
.dark .jade-query-overlay {
  --aq-bg: #0c111a;
  --aq-panel-bg: #111723;
  --aq-sub-bg: #161e2e;
  --aq-card-bg: #121826;
  --aq-kpi-bg: #0f1522;
  --aq-row-hover: #192234;
  --aq-divider: #1f2a3e;
  --aq-border: #2c3952;
  --aq-text: #f1f5f9;
  --aq-text-soft: #cbd5e1;
  --aq-muted: #8b9bb8;
  --aq-input-bg: #0e1420;
  --aq-code-bg: #0a0f18;
  --aq-code-border: #222f46;
  --aq-code-text: #e2e8f0;
  --aq-code-key: #34d399;
  --aq-emerald: #10b981;
  --aq-emerald-hover: #34d399;
  --aq-emerald-fg: #042f2e;
  --aq-emerald-soft: rgba(16, 185, 129, 0.15);
  --aq-emerald-border: rgba(52, 211, 153, 0.42);
  --aq-emerald-text: #34d399;
  --aq-sky: #60a5fa;
  --aq-sky-soft: rgba(96, 165, 250, 0.16);
  --aq-sky-border: rgba(96, 165, 250, 0.36);
  --aq-sky-text: #60a5fa;
  --aq-amber-soft: rgba(245, 158, 11, 0.16);
  --aq-amber-border: rgba(251, 191, 36, 0.45);
  --aq-amber-text: #fbbf24;
  --aq-rose-soft: rgba(244, 63, 94, 0.16);
  --aq-rose-border: rgba(251, 113, 133, 0.42);
  --aq-rose-text: #fb7185;
  --aq-slate-soft: rgba(148, 163, 184, 0.16);
  --aq-slate-border: rgba(148, 163, 184, 0.32);
  --aq-slate-text: #cbd5e1;
  --aq-bar-track: #233047;
  --aq-bar-fill: #60a5fa;
  --aq-shadow: 0 10px 30px rgba(0, 0, 0, 0.42);
}

.jade-aq-source-hidden {
  display: none !important;
}

.jade-aq-embed-host {
  display: block;
  margin: 14px 0;
  user-select: text;
}

/* ==== Live Embedded Card (Mockup Left Half) ==== */
.jade-aq-card {
  border-radius: 12px;
  border: 1px solid var(--aq-border);
  border-left: 3.5px solid var(--aq-emerald);
  background: var(--aq-card-bg);
  color: var(--aq-text);
  box-shadow: var(--aq-shadow);
  overflow: hidden;
}

.jade-aq-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--aq-divider);
  background: var(--aq-panel-bg);
  flex-wrap: wrap;
}

.jade-aq-live-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 11px;
  border-radius: 9999px;
  font-size: 12px;
  font-weight: 600;
  background: var(--aq-emerald-soft);
  border: 1px solid var(--aq-emerald-border);
  color: var(--aq-emerald-text);
  white-space: nowrap;
}

.jade-aq-card-actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.jade-aq-btn-sm {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 10px;
  border-radius: 7px;
  border: 1px solid var(--aq-border);
  background: var(--aq-sub-bg);
  color: var(--aq-text-soft);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: all 120ms ease;
}
.jade-aq-btn-sm:hover {
  border-color: var(--aq-emerald-border);
  color: var(--aq-text);
  background: var(--aq-row-hover);
}

/* Compact 4-Card KPI Strip */
.jade-aq-kpi-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  padding: 12px 16px;
}
@media (max-width: 640px) {
  .jade-aq-kpi-strip {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.jade-aq-kpi-box {
  padding: 10px 12px;
  border-radius: 9px;
  border: 1px solid var(--aq-divider);
  background: var(--aq-kpi-bg);
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.jade-aq-kpi-label {
  font-size: 11.5px;
  color: var(--aq-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.jade-aq-kpi-val {
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.15;
  color: var(--aq-text);
}
.jade-aq-kpi-val.is-emerald { color: var(--aq-emerald-text); }
.jade-aq-kpi-val.is-sky { color: var(--aq-sky-text); }
.jade-aq-kpi-sub {
  font-size: 11px;
  color: var(--aq-muted);
}

/* Interactive Table View */
.jade-aq-table-wrap {
  width: 100%;
  overflow-x: auto;
  border-top: 1px solid var(--aq-divider);
}

.jade-aq-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  line-height: 1.4;
}

.jade-aq-table thead th {
  text-align: left;
  padding: 9px 14px;
  font-size: 12px;
  font-weight: 600;
  color: var(--aq-muted);
  background: var(--aq-sub-bg);
  border-bottom: 1px solid var(--aq-divider);
  white-space: nowrap;
  cursor: pointer;
  user-select: none;
  transition: color 120ms ease;
}
.jade-aq-table thead th:hover {
  color: var(--aq-text);
}
.jade-aq-sort-ind {
  display: inline-block;
  margin-left: 4px;
  font-size: 11px;
  color: var(--aq-emerald-text);
}

.jade-aq-table tbody tr {
  border-bottom: 1px solid var(--aq-divider);
  transition: background-color 110ms ease;
}
.jade-aq-table tbody tr:last-child {
  border-bottom: none;
}
.jade-aq-table tbody tr:hover {
  background: var(--aq-row-hover);
}
.jade-aq-table tbody td {
  padding: 10px 14px;
  vertical-align: middle;
  color: var(--aq-text-soft);
}

.jade-aq-doc-link {
  border: none;
  background: transparent;
  padding: 0;
  color: var(--aq-sky-text);
  font-weight: 600;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
  text-decoration: none;
}
.jade-aq-doc-link:hover {
  text-decoration: underline;
}

.jade-aq-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 9px;
  border-radius: 9999px;
  font-size: 11.5px;
  font-weight: 600;
  border: 1px solid transparent;
  white-space: nowrap;
}
.jade-aq-pill.is-emerald {
  background: var(--aq-emerald-soft);
  border-color: var(--aq-emerald-border);
  color: var(--aq-emerald-text);
}
.jade-aq-pill.is-amber {
  background: var(--aq-amber-soft);
  border-color: var(--aq-amber-border);
  color: var(--aq-amber-text);
}
.jade-aq-pill.is-slate {
  background: var(--aq-slate-soft);
  border-color: var(--aq-slate-border);
  color: var(--aq-slate-text);
}
.jade-aq-pill.is-rose {
  background: var(--aq-rose-soft);
  border-color: var(--aq-rose-border);
  color: var(--aq-rose-text);
}
.jade-aq-pill.is-sky {
  background: var(--aq-sky-soft);
  border-color: var(--aq-sky-border);
  color: var(--aq-sky-text);
}
.jade-aq-pill.is-muted {
  background: transparent;
  color: var(--aq-muted);
}

.jade-aq-prio {
  font-size: 12.5px;
  font-weight: 600;
}
.jade-aq-prio.is-high { color: var(--aq-rose-text); }
.jade-aq-prio.is-med { color: var(--aq-amber-text); }
.jade-aq-prio.is-low { color: var(--aq-muted); }

.jade-aq-tags-cell {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
}
.jade-aq-tag-chip {
  font-size: 11px;
  padding: 2px 7px;
  border-radius: 9999px;
  background: var(--aq-sub-bg);
  border: 1px solid var(--aq-divider);
  color: var(--aq-text-soft);
  white-space: nowrap;
}

.jade-aq-prog-wrap {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 96px;
}
.jade-aq-prog-bar {
  width: 58px;
  height: 6px;
  border-radius: 9999px;
  background: var(--aq-bar-track);
  overflow: hidden;
  flex-shrink: 0;
}
.jade-aq-prog-fill {
  height: 100%;
  border-radius: 9999px;
  background: var(--aq-bar-fill);
}
.jade-aq-prog-fill.is-done {
  background: var(--aq-emerald);
}
.jade-aq-prog-pct {
  font-size: 12px;
  font-weight: 600;
  color: var(--aq-text-soft);
  font-variant-numeric: tabular-nums;
}

/* List View */
.jade-aq-list-view {
  border-top: 1px solid var(--aq-divider);
  padding: 8px 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.jade-aq-list-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 8px;
  transition: background-color 110ms ease;
}
.jade-aq-list-row:hover {
  background: var(--aq-row-hover);
}
.jade-aq-list-main {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.jade-aq-list-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--aq-muted);
  flex-shrink: 0;
}

/* Tasks View */
.jade-aq-tasks-view {
  border-top: 1px solid var(--aq-divider);
  padding: 8px 12px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.jade-aq-task-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--aq-divider);
  background: var(--aq-kpi-bg);
}
.jade-aq-task-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.jade-aq-task-check {
  width: 16px;
  height: 16px;
  border-radius: 4px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 700;
  border: 1.5px solid var(--aq-border);
  color: var(--aq-muted);
  flex-shrink: 0;
}
.jade-aq-task-check.is-done {
  background: var(--aq-emerald);
  border-color: var(--aq-emerald);
  color: var(--aq-emerald-fg);
}
.jade-aq-task-text {
  font-size: 13px;
  color: var(--aq-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.jade-aq-task-text.is-done {
  text-decoration: line-through;
  color: var(--aq-muted);
}
.jade-aq-task-jump {
  border: 1px solid var(--aq-border);
  background: var(--aq-sub-bg);
  color: var(--aq-sky-text);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11.5px;
  padding: 3px 8px;
  border-radius: 6px;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
}
.jade-aq-task-jump:hover {
  border-color: var(--aq-sky-border);
  background: var(--aq-sky-soft);
}

/* Metrics Detail & Group Breakdown */
.jade-aq-metrics-extra {
  border-top: 1px solid var(--aq-divider);
  padding: 12px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.jade-aq-metric-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 8px;
}
.jade-aq-group-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.jade-aq-group-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 7px 10px;
  border-radius: 8px;
  background: var(--aq-kpi-bg);
  border: 1px solid var(--aq-divider);
  font-size: 12.5px;
}

/* Amber Syntax Diagnostic Card */
.jade-aq-diag-card {
  border-radius: 12px;
  border: 1px solid var(--aq-amber-border);
  border-left: 3.5px solid #f59e0b;
  background: var(--aq-amber-soft);
  color: var(--aq-amber-text);
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.jade-aq-diag-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.jade-aq-diag-title {
  font-size: 13.5px;
  font-weight: 700;
}
.jade-aq-diag-list {
  margin: 0;
  padding-left: 18px;
  font-size: 12.5px;
  line-height: 1.55;
}
.jade-aq-diag-fix-btn {
  height: 28px;
  padding: 0 12px;
  border-radius: 7px;
  border: 1px solid var(--aq-amber-border);
  background: var(--aq-panel-bg);
  color: var(--aq-amber-text);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.jade-aq-diag-fix-btn:hover {
  filter: brightness(1.06);
}

.jade-aq-empty {
  padding: 20px 16px;
  text-align: center;
  font-size: 12.5px;
  color: var(--aq-muted);
  border-top: 1px solid var(--aq-divider);
}

/* ==== Part B: No-Code Visual AutoQuery Builder Overlay ==== */
.jade-query-overlay {
  background: var(--aq-bg);
}
.jade-query-shell {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  width: 100%;
  background: var(--aq-bg);
  color: var(--aq-text);
  overflow: hidden;
}
.jade-query-shell:focus { outline: none; }

.jade-ribbon {
  scrollbar-width: none;
}
.jade-ribbon::-webkit-scrollbar {
  display: none;
}

.jade-query-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 18px;
  border-bottom: 1px solid var(--aq-divider);
  background: var(--aq-panel-bg);
  flex-shrink: 0;
}
.jade-query-brand {
  display: flex;
  align-items: center;
  gap: 10px;
}
.jade-query-brand-ico {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--aq-emerald-soft);
  border: 1px solid var(--aq-emerald-border);
  color: var(--aq-emerald-text);
  font-size: 14px;
}
.jade-query-title {
  font-size: 16px;
  font-weight: 700;
  letter-spacing: -0.01em;
}
.jade-query-subtitle {
  font-size: 12px;
  color: var(--aq-muted);
}
.jade-query-close-btn {
  height: 30px;
  padding: 0 11px;
  border-radius: 7px;
  border: 1px solid var(--aq-border);
  background: var(--aq-sub-bg);
  color: var(--aq-muted);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  cursor: pointer;
}
.jade-query-close-btn:hover {
  color: var(--aq-text);
  border-color: var(--aq-emerald-border);
}

.jade-query-banner {
  padding: 9px 18px;
  font-size: 12.5px;
  font-weight: 500;
  border-bottom: 1px solid var(--aq-divider);
  flex-shrink: 0;
}
.jade-query-banner.is-ok {
  background: var(--aq-emerald-soft);
  color: var(--aq-emerald-text);
}
.jade-query-banner.is-warn {
  background: var(--aq-amber-soft);
  color: var(--aq-amber-text);
}
.jade-query-banner.is-err {
  background: var(--aq-rose-soft);
  color: var(--aq-rose-text);
}

.jade-query-body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(380px, 470px) minmax(0, 1fr);
  overflow: hidden;
}
@media (max-width: 960px) {
  .jade-query-body {
    grid-template-columns: 1fr;
    overflow-y: auto;
  }
}

.jade-query-form-col {
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-right: 1px solid var(--aq-divider);
  background: var(--aq-panel-bg);
}

.jade-query-form-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 12px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.jade-query-section {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.jade-query-lbl {
  font-size: 12px;
  font-weight: 600;
  color: var(--aq-muted);
}

.jade-query-seg {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  padding: 3px;
  border-radius: 9px;
  background: var(--aq-sub-bg);
  border: 1px solid var(--aq-divider);
  gap: 3px;
}
.jade-query-seg-btn {
  height: 32px;
  padding: 0 6px;
  border-radius: 7px;
  border: none;
  background: transparent;
  color: var(--aq-muted);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: all 120ms ease;
}
.jade-query-seg-btn:hover { color: var(--aq-text); }
.jade-query-seg-btn.is-active {
  background: var(--aq-emerald);
  color: var(--aq-emerald-fg);
}

.jade-query-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.jade-query-input,
.jade-query-select {
  height: 31px;
  padding: 0 9px;
  border-radius: 7px;
  border: 1px solid var(--aq-border);
  background: var(--aq-input-bg);
  color: var(--aq-text);
  font-size: 12px;
  outline: none;
  min-width: 0;
}
.jade-query-input:focus,
.jade-query-select:focus {
  border-color: var(--aq-emerald);
}

.jade-query-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.jade-query-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 8px;
  border: 1px solid var(--aq-border);
  background: var(--aq-sub-bg);
  color: var(--aq-text);
  font-size: 12px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
.jade-query-chip-rm {
  border: none;
  background: transparent;
  color: var(--aq-muted);
  cursor: pointer;
  padding: 0 2px;
  font-size: 13px;
  line-height: 1;
}
.jade-query-chip-rm:hover { color: var(--aq-rose-text); }

.jade-query-add-filter-btn {
  height: 34px;
  padding: 0 11px;
  border-radius: 8px;
  border: 1px solid var(--aq-emerald-border);
  background: var(--aq-emerald-soft);
  color: var(--aq-emerald-text);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
}
.jade-query-add-filter-btn:hover {
  background: var(--aq-emerald);
  color: var(--aq-emerald-fg);
}

.jade-query-fields-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
}
.jade-query-field-chk {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12.5px;
  color: var(--aq-text-soft);
  cursor: pointer;
  user-select: none;
}
.jade-query-field-chk input {
  accent-color: var(--aq-emerald);
  width: 14px;
  height: 14px;
  cursor: pointer;
}

.jade-query-code-box {
  border-radius: 9px;
  border: 1px solid var(--aq-code-border);
  background: var(--aq-code-bg);
  color: var(--aq-code-text);
  padding: 10px 12px;
  font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11.5px;
  line-height: 1.48;
  white-space: pre;
  overflow-x: auto;
}
.jade-query-code-fence {
  color: #64748b;
}
.jade-query-code-key {
  color: var(--aq-code-key);
  font-weight: 600;
}

.jade-query-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 16px;
  border-top: 1px solid var(--aq-divider);
  background: var(--aq-panel-bg);
  flex-shrink: 0;
}

.jade-query-btn-secondary {
  height: 36px;
  padding: 0 14px;
  border-radius: 8px;
  border: 1px solid var(--aq-border);
  background: var(--aq-sub-bg);
  color: var(--aq-text);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.jade-query-btn-secondary:hover {
  background: var(--aq-row-hover);
}

.jade-query-btn-primary {
  height: 36px;
  padding: 0 16px;
  border-radius: 8px;
  border: none;
  background: var(--aq-emerald);
  color: var(--aq-emerald-fg);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  transition: background-color 120ms ease;
}
.jade-query-btn-primary:hover {
  background: var(--aq-emerald-hover);
}

/* Right Live Preview Pane */
.jade-query-preview-col {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow-y: auto;
  padding: 18px 22px;
  gap: 14px;
  background: var(--aq-bg);
}
.jade-query-preview-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.jade-query-preview-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--aq-text);
}
.jade-query-preview-meta {
  font-size: 12px;
  color: var(--aq-muted);
}
`
  const mount = () => {
    if (document.head && !st.isConnected) document.head.appendChild(st)
  }
  if (document.head) mount()
  else window.addEventListener('DOMContentLoaded', mount, { once: true })
}

// ============================================================================
// Shared Card Renderer (Used by both Part A Embedded Hydrator & Part B Preview)
// ============================================================================

function renderKpiStripHtml(metrics: AqMetrics): string {
  const fourthCard = metrics.metric_field
    ? `
      <div class="jade-aq-kpi-box">
        <div class="jade-aq-kpi-label">${escapeHtml(metrics.metric_field)} 均值</div>
        <div class="jade-aq-kpi-val is-sky">${escapeHtml(formatNumberNice(metrics.metric_avg))}</div>
        <div class="jade-aq-kpi-sub">总和 ${escapeHtml(formatNumberNice(metrics.metric_sum))} · 样本 ${metrics.metric_count}</div>
      </div>
    `
    : `
      <div class="jade-aq-kpi-box">
        <div class="jade-aq-kpi-label">高优先级</div>
        <div class="jade-aq-kpi-val is-sky">${metrics.high_priority_count}</div>
      </div>
    `

  return `
    <div class="jade-aq-kpi-strip">
      <div class="jade-aq-kpi-box">
        <div class="jade-aq-kpi-label">文档数</div>
        <div class="jade-aq-kpi-val">${metrics.doc_count}</div>
      </div>
      <div class="jade-aq-kpi-box">
        <div class="jade-aq-kpi-label">总字数</div>
        <div class="jade-aq-kpi-val">${escapeHtml(formatWordsCompact(metrics.total_words))}</div>
      </div>
      <div class="jade-aq-kpi-box">
        <div class="jade-aq-kpi-label">待办完成</div>
        <div class="jade-aq-kpi-val is-emerald">${metrics.task_completion_pct}%</div>
      </div>
      ${fourthCard}
    </div>
  `
}

function renderCellHtml(row: AqRow, field: string): string {
  const f = field.toLowerCase()
  if (f === 'title') {
    return `<button type="button" class="jade-aq-doc-link" data-aq-open-doc="${escapeHtml(row.path)}">${escapeHtml(row.title)}</button>`
  }
  if (f === 'path') {
    return `<button type="button" class="jade-aq-doc-link" data-aq-open-doc="${escapeHtml(row.path)}">${escapeHtml(row.path)}</button>`
  }
  if (f === 'status') {
    const pm = statusPillMeta(row.status)
    return `<span class="jade-aq-pill ${pm.cls}">${escapeHtml(pm.label)}</span>`
  }
  if (f === 'priority') {
    const pm = priorityPillMeta(row.priority)
    return `<span class="jade-aq-prio ${pm.cls}">${escapeHtml(pm.label)}</span>`
  }
  if (f === 'tags') {
    if (!row.tags || row.tags.length === 0) return `<span class="jade-aq-pill is-muted">—</span>`
    return `<span class="jade-aq-tags-cell">${row.tags
      .slice(0, 4)
      .map((t) => `<span class="jade-aq-tag-chip">#${escapeHtml(t)}</span>`)
      .join('')}</span>`
  }
  if (f === 'tasks') {
    const pct = Math.min(100, Math.max(0, Number(row.task_pct) || 0))
    const doneCls = pct >= 100 && row.tasks_total > 0 ? ' is-done' : ''
    return `
      <span class="jade-aq-prog-wrap" title="${row.tasks_done}/${row.tasks_total}">
        <span class="jade-aq-prog-bar"><span class="jade-aq-prog-fill${doneCls}" style="width:${pct}%"></span></span>
        <span class="jade-aq-prog-pct">${pct}%</span>
      </span>
    `
  }
  if (f === 'words') {
    return escapeHtml(String(row.words ?? 0))
  }
  const val = row.cells?.[field] ?? (row as any)[f] ?? row.props?.[field] ?? ''
  return val !== '' && val !== undefined ? escapeHtml(String(val)) : '—'
}

function renderBodyViewHtml(
  resp: AqEvalResponse,
  clientSort?: { field: string; dir: 'asc' | 'desc' },
): string {
  const view = resp.query?.view || 'table'
  const fields = resp.query?.fields?.length ? resp.query.fields : ['title', 'status', 'priority', 'updated', 'words']
  const sortField = clientSort?.field || resp.query?.sort_field || 'updated'
  const sortDir = clientSort?.dir || resp.query?.sort_dir || 'desc'

  const rows = [...(resp.rows || [])]
  if (clientSort) {
    rows.sort((a, b) => compareRowsClient(a, b, sortField, sortDir))
  }

  if (view === 'tasks') {
    const tasks = resp.tasks || []
    if (tasks.length === 0) {
      return `<div class="jade-aq-empty">当前筛选条件下暂无待办任务。</div>`
    }
    return `
      <div class="jade-aq-tasks-view">
        ${tasks
          .map(
            (tk) => `
              <div class="jade-aq-task-row" data-aq-task-line="${tk.line}">
                <div class="jade-aq-task-left">
                  <span class="jade-aq-task-check${tk.done ? ' is-done' : ''}">${tk.done ? '✓' : ''}</span>
                  <span class="jade-aq-task-text${tk.done ? ' is-done' : ''}">${escapeHtml(tk.text)}</span>
                  ${tk.priority ? `<span class="jade-aq-pill is-amber">${escapeHtml(tk.priority)}</span>` : ''}
                  ${tk.due ? `<span class="jade-aq-tag-chip">📅 ${escapeHtml(tk.due)}</span>` : ''}
                </div>
                <button type="button" class="jade-aq-task-jump" data-aq-jump-path="${escapeHtml(tk.path)}" data-aq-jump-line="${tk.line}">
                  ${escapeHtml(fileBasename(tk.path))} : 第 ${tk.line} 行 ↗
                </button>
              </div>
            `,
          )
          .join('')}
      </div>
    `
  }

  if (view === 'list') {
    if (rows.length === 0) {
      return `<div class="jade-aq-empty">当前筛选条件下暂无匹配文档。</div>`
    }
    return `
      <div class="jade-aq-list-view">
        ${rows
          .map((row) => {
            const sp = statusPillMeta(row.status)
            return `
              <div class="jade-aq-list-row">
                <div class="jade-aq-list-main">
                  <button type="button" class="jade-aq-doc-link" data-aq-open-doc="${escapeHtml(row.path)}">${escapeHtml(row.title)}</button>
                  ${row.status ? `<span class="jade-aq-pill ${sp.cls}">${escapeHtml(sp.label)}</span>` : ''}
                  ${(row.tags || []).slice(0, 3).map((t) => `<span class="jade-aq-tag-chip">#${escapeHtml(t)}</span>`).join('')}
                </div>
                <div class="jade-aq-list-meta">
                  <span>${row.words} 字</span>
                  <span>${escapeHtml(row.updated || '—')}</span>
                </div>
              </div>
            `
          })
          .join('')}
      </div>
    `
  }

  if (view === 'metrics') {
    const m = resp.metrics
    const extraMetric = m.metric_field
      ? `
        <div class="jade-aq-metric-grid">
          <div class="jade-aq-kpi-box"><div class="jade-aq-kpi-label">指标字段</div><div class="jade-aq-kpi-val" style="font-size:15px">${escapeHtml(m.metric_field)}</div></div>
          <div class="jade-aq-kpi-box"><div class="jade-aq-kpi-label">样本数</div><div class="jade-aq-kpi-val" style="font-size:17px">${m.metric_count}</div></div>
          <div class="jade-aq-kpi-box"><div class="jade-aq-kpi-label">总和 sum</div><div class="jade-aq-kpi-val is-emerald" style="font-size:17px">${escapeHtml(formatNumberNice(m.metric_sum))}</div></div>
          <div class="jade-aq-kpi-box"><div class="jade-aq-kpi-label">均值 avg</div><div class="jade-aq-kpi-val is-sky" style="font-size:17px">${escapeHtml(formatNumberNice(m.metric_avg))}</div></div>
          <div class="jade-aq-kpi-box"><div class="jade-aq-kpi-label">区间 min/max</div><div class="jade-aq-kpi-val" style="font-size:15px">${escapeHtml(formatNumberNice(m.metric_min))} ~ ${escapeHtml(formatNumberNice(m.metric_max))}</div></div>
        </div>
      `
      : ''
    const groupsHtml =
      resp.groups && resp.groups.length > 0
        ? `
          <div class="jade-aq-group-list">
            ${resp.groups
              .map(
                (g) => `
                  <div class="jade-aq-group-row">
                    <span><strong>${escapeHtml(g.key)}</strong></span>
                    <span>${g.count} 篇 · ${g.words} 字 · 待办 ${g.tasks_done}/${g.tasks_open + g.tasks_done}</span>
                  </div>
                `,
              )
              .join('')}
          </div>
        `
        : ''
    return `
      <div class="jade-aq-metrics-extra">
        ${extraMetric}
        <div class="jade-aq-group-row">
          <span>双链活跃度：入链 <strong>${m.total_in_links}</strong> · 出链 <strong>${m.total_out_links}</strong></span>
          <span>待办明细：已完成 <strong>${m.tasks_done}</strong> / 未完成 <strong>${m.tasks_open}</strong></span>
        </div>
        ${groupsHtml}
      </div>
    `
  }

  // Default: table view
  if (rows.length === 0) {
    return `<div class="jade-aq-empty">当前筛选条件下暂无匹配文档。</div>`
  }
  return `
    <div class="jade-aq-table-wrap">
      <table class="jade-aq-table">
        <thead>
          <tr>
            ${fields
              .map((col) => {
                const label = FIELD_HEADER_LABELS[col.toLowerCase()] || col
                const active = sortField.toLowerCase() === col.toLowerCase()
                const ind = active ? (sortDir === 'desc' ? '↓' : '↑') : ''
                return `<th data-aq-sort-col="${escapeHtml(col)}">${escapeHtml(label)}${ind ? `<span class="jade-aq-sort-ind">${ind}</span>` : ''}</th>`
              })
              .join('')}
          </tr>
        </thead>
        <tbody>
          ${rows
            .map(
              (row) => `
                <tr data-aq-row-path="${escapeHtml(row.path)}">
                  ${fields.map((col) => `<td>${renderCellHtml(row, col)}</td>`).join('')}
                </tr>
              `,
            )
            .join('')}
        </tbody>
      </table>
    </div>
  `
}

function renderCardHtml(
  resp: AqEvalResponse,
  rawDsl: string,
  opts: { embedded: boolean; clientSort?: { field: string; dir: 'asc' | 'desc' } },
): string {
  if (!resp.ok) {
    const errs = resp.errors && resp.errors.length > 0
      ? resp.errors
      : [{ line: 1, code: 'syntax', message: '查询语法无效，请检查 AutoQuery 块格式。' }]
    return `
      <div class="jade-aq-diag-card" role="alert" data-aq-error="true">
        <div class="jade-aq-diag-head">
          <span class="jade-aq-diag-title">⚠ AutoQuery 查询语法诊断（${errs.length} 处错误）</span>
          ${opts.embedded ? `<button type="button" class="jade-aq-diag-fix-btn" data-aq-edit-dsl="${escapeHtml(rawDsl)}">在构建器中修复</button>` : ''}
        </div>
        <ul class="jade-aq-diag-list">
          ${errs.map((e) => `<li>${escapeHtml(e.message)}</li>`).join('')}
        </ul>
      </div>
    `
  }

  const m = resp.metrics
  const badgeText = `⚡ AutoQuery · 实时同步 · ${m.doc_count} 篇文档`
  const actionsHtml = opts.embedded
    ? `
      <div class="jade-aq-card-actions">
        <button type="button" class="jade-aq-btn-sm jade-aq-refresh-btn" title="立即重新求值">↻ 刷新</button>
        <button type="button" class="jade-aq-btn-sm jade-aq-edit-btn" data-aq-edit-dsl="${escapeHtml(rawDsl)}">⚙ 编辑查询</button>
      </div>
    `
    : `<span class="jade-query-preview-meta">扫描 ${resp.stats.scanned_docs} 篇 · 命中 ${resp.stats.total_matched} 篇</span>`

  return `
    <div class="jade-aq-card" data-aq-view="${escapeHtml(resp.query.view)}">
      <div class="jade-aq-card-header">
        <span class="jade-aq-live-badge">${escapeHtml(badgeText)}</span>
        ${actionsHtml}
      </div>
      ${renderKpiStripHtml(m)}
      ${renderBodyViewHtml(resp, opts.clientSort)}
    </div>
  `
}

// ============================================================================
// Main AutoQuery Controller (Embedded Hydrator + Visual Query Builder Overlay)
// ============================================================================

interface HydratedBlockState {
  dsl: string
  resp: AqEvalResponse | null
  clientSort?: { field: string; dir: 'asc' | 'desc' }
}

class AutoQueryEngine {
  private observer: MutationObserver | null = null
  private hydrateSeq = 0
  private hydrateTimer: ReturnType<typeof setTimeout> | null = null
  private hydrateRunning = false
  private hydratePending = false
  private lastDocSignature = ''
  private blockStateMap = new WeakMap<HTMLElement, HydratedBlockState>()
  private pollTimer: ReturnType<typeof setInterval> | null = null

  // Builder state
  private mountedOverlay = false
  private lastBuilderRefreshSeq = -1
  private builderEvalSeq = 0
  private builderState: AqBuilderState = {
    view: 'table',
    from: '',
    filters: [],
    fields: ['title', 'status', 'priority', 'updated', 'words'],
    sortField: 'updated',
    sortDir: 'desc',
    limit: 50,
    metricField: '',
    groupBy: '',
  }
  private newFilterField = 'status'
  private newFilterOp = '='
  private newFilterVal = ''
  private previewResp: AqEvalResponse | null = null
  private previewClientSort: { field: string; dir: 'asc' | 'desc' } | undefined = undefined
  private toastText = ''
  private toastKind: 'ok' | 'warn' | 'err' = 'ok'
  private facets: AqFacets = { folders: [], statuses: [], priorities: [], tags: [], custom_fields: [] }

  constructor() {
    this.installObservers()
  }

  private getStore(): any {
    return (globalThis as any).__autoJadeStore
  }

  private getApp(): any {
    return (globalThis as any).__autoJadeApp
  }

  private getHost(): HTMLElement | null {
    return document.querySelector('.jade-query-overlay .jade-query-host') as HTMLElement | null
  }

  private isOpen(): boolean {
    const st = this.getStore()
    return Boolean(unrefVal(st?.autoquery_open))
  }

  private isExternalModalFocused(e?: KeyboardEvent): boolean {
    const app = this.getApp()
    const st = this.getStore()
    if (app && Boolean(unrefVal(app.cmd_open))) return true
    if (st && Boolean(unrefVal(st.doc_find_open))) return true
    const dialogs = Array.from(document.querySelectorAll('[role="dialog"], [role="alertdialog"]')) as HTMLElement[]
    if (
      dialogs.some((el) => {
        if (el.closest('.jade-query-overlay')) return false
        if (el.getAttribute('data-state') === 'closed') return false
        const r = el.getBoundingClientRect()
        return r.width > 0 && r.height > 0
      })
    ) {
      return true
    }
    const target = (e?.target as HTMLElement | null) || (document.activeElement as HTMLElement | null)
    if (target) {
      if (
        target.closest(
          '.jade-cmd-palette, .jade-tpl-modal, .jade-hybrid-shell, .jade-snap-shell, .jade-cite-shell',
        )
      ) {
        return true
      }
      if (
        !target.closest('.jade-query-overlay') &&
        !target.closest('.cm-editor') &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return true
      }
    }
    return false
  }

  private focusShell(): void {
    const active = document.activeElement as HTMLElement | null
    if (active && active.closest('.cm-editor')) {
      active.blur()
    }
    const cmContent = document.querySelector('.cm-editor .cm-content') as HTMLElement | null
    if (cmContent && document.activeElement === cmContent) {
      cmContent.blur()
    }
    const shell = document.querySelector('.jade-query-shell') as HTMLElement | null
    if (shell) {
      shell.focus({ preventScroll: true })
    }
  }

  private installObservers(): void {
    if (typeof window === 'undefined' || typeof document === 'undefined') return

    const tick = () => {
      const host = this.getHost()
      const open = this.isOpen()
      if (host && open) {
        const st = this.getStore()
        const seq = Number(unrefVal(st?.autoquery_refresh_seq) ?? 0)
        if (!this.mountedOverlay || seq !== this.lastBuilderRefreshSeq) {
          this.mountedOverlay = true
          this.lastBuilderRefreshSeq = seq
          this.toastText = ''
          this.renderBuilderInto(host)
          this.focusShell()
          void this.evalBuilderPreview()
        }
      } else if (!open && this.mountedOverlay) {
        this.mountedOverlay = false
      }

      // Check if active doc/mode/save state changed -> re-hydrate embedded autoquery blocks
      const st = this.getStore()
      if (st) {
        const sig = [
          String(unrefVal(st.active_path) ?? ''),
          String(unrefVal(st.active_rev) ?? ''),
          String(Boolean(unrefVal(st.active_dirty))),
          String(Boolean(unrefVal(st.preview))),
          String(Boolean(unrefVal(st.read_mode))),
          String(Boolean(unrefVal(st.rich_mode))),
        ].join('|')
        if (sig !== this.lastDocSignature) {
          this.lastDocSignature = sig
          this.scheduleHydrate(30)
        }
      }
    }

    this.observer = new MutationObserver((muts) => {
      let relevant = false
      for (const m of muts) {
        const t = m.target as HTMLElement | null
        if (t?.closest?.('.jade-aq-embed-host, .jade-query-shell')) continue
        relevant = true
        break
      }
      if (relevant) {
        tick()
        this.scheduleHydrate(35)
      }
    })

    const attach = () => {
      if (document.body) {
        this.observer?.observe(document.body, { childList: true, subtree: true })
        tick()
        this.scheduleHydrate(60)
      }
    }
    if (document.body) attach()
    else window.addEventListener('DOMContentLoaded', attach, { once: true })

    // Lightweight fallback watcher for store ref changes (e.g., save clearing dirty without DOM rebuild)
    this.pollTimer = setInterval(tick, 350)

    // Guarded global Escape handler for Builder Overlay
    window.addEventListener(
      'keydown',
      (e: KeyboardEvent) => {
        if (e.isComposing || e.keyCode === 229) return
        if (e.ctrlKey || e.metaKey || e.altKey) return
        if (!this.isOpen()) return
        if (this.isExternalModalFocused(e)) return
        if (e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          this.getApp()?.ActAutoQueryClose?.()
        }
      },
      true,
    )
  }

  // ============================================================================
  // Navigation & Insertion Helpers
  // ============================================================================

  openDocAtLine(targetPath: string, line1 = 0): void {
    const norm = normPath(targetPath)
    if (!norm) return
    const app = this.getApp()
    const st = this.getStore()
    if (!app || !st) return

    if (this.isOpen()) {
      app.ActAutoQueryClose?.()
    }

    const activeNow = normPath(String(unrefVal(st.active_path) ?? ''))
    if (activeNow !== norm) {
      app.OpenLink?.(norm)
    }

    if (line1 > 0) {
      const jump = async () => {
        for (let i = 0; i < 40; i++) {
          if (normPath(String(unrefVal(st.active_path) ?? '')) === norm) break
          await new Promise((r) => setTimeout(r, 25))
        }
        // Switch to source mode if currently in read/preview so line jump is visible in editor
        if (Boolean(unrefVal(st.read_mode)) || Boolean(unrefVal(st.preview))) {
          app.ActModeSource?.()
          await new Promise((r) => setTimeout(r, 40))
        }
        const key = String(unrefVal(st.active_key) ?? '')
        const bridge = (globalThis as any).__autoEditorBridge
        if (key && bridge) {
          // Wait briefly for CM6 editor view to mount after mode/tab switch
          for (let j = 0; j < 20; j++) {
            const rawSel = typeof bridge.getSelection === 'function' ? bridge.getSelection(key) : null
            let mounted = true
            try {
              const parsed = typeof rawSel === 'string' ? JSON.parse(rawSel) : rawSel
              if (parsed && parsed.status === 'unmounted') mounted = false
            } catch {}
            if (mounted && String(unrefVal(st.active_body) ?? '').length > 0) break
            await new Promise((r) => setTimeout(r, 25))
          }
          const body = String(unrefVal(st.active_body) ?? '')
          const rng = computeLineUtf16Range(body, line1)
          if (typeof bridge.setSelection === 'function') {
            bridge.setSelection(key, rng.from, rng.from, true)
          }
          if (typeof bridge.revealRange === 'function') {
            bridge.revealRange(key, rng.from, rng.to)
          }
          if (typeof bridge.focus === 'function') {
            bridge.focus(key)
          }
        }
      }
      void jump()
    }
  }

  openBuilderWithDsl(rawDsl: string): void {
    this.builderState = parseDslToBuilderState(rawDsl)
    this.previewClientSort = undefined
    this.toastText = ''
    const app = this.getApp()
    if (app?.ActAutoQueryOpen) {
      app.ActAutoQueryOpen()
    } else {
      this.getStore()?.AutoQueryOpen?.()
    }
    setTimeout(() => {
      const host = this.getHost()
      if (host) {
        this.renderBuilderInto(host)
        this.focusShell()
        void this.evalBuilderPreview()
      }
    }, 20)
  }

  private copyDslBlock(): void {
    const dsl = buildDslFromState(this.builderState)
    const block = '```autoquery\n' + dsl + '\n```'
    const g = globalThis as any
    g.__autoJadeLastCopied = block
    if (typeof g.__autoJadeCopyText === 'function') {
      g.__autoJadeCopyText(block)
    } else {
      try {
        navigator.clipboard?.writeText?.(block).catch(() => {})
      } catch {}
    }
    this.toastKind = 'ok'
    this.toastText = '已复制 ```autoquery 查询源码块到剪贴板'
    this.rerenderBuilder()
  }

  private insertDslBlockIntoEditor(): void {
    const st = this.getStore()
    const app = this.getApp()
    if (!st) return

    const tabCount = Number(unrefVal(st.tab_count) ?? 0)
    const isRead = Boolean(unrefVal(st.read_mode))
    const isPreview = Boolean(unrefVal(st.preview))
    const activeRo = String(unrefVal(st.active_ro) ?? '')
    const isRich = Boolean(unrefVal(st.rich_mode))

    if (tabCount <= 0 || isRead || isPreview || activeRo !== '' || isRich) {
      this.toastKind = 'warn'
      this.toastText = '当前处于只读/预览模式或未打开可编辑源码文档，已拦截写入（零改写）。请先切回源码模式或点击「复制查询源码」。'
      this.rerenderBuilder()
      return
    }

    const key = String(unrefVal(st.active_key) ?? '')
    const body = String(unrefVal(st.active_body) ?? '')
    const bridge = (globalThis as any).__autoEditorBridge
    if (!key || !bridge || typeof bridge.completeRange !== 'function') {
      this.toastKind = 'warn'
      this.toastText = '源码编辑器尚未就绪，已拦截写入。可点击「复制查询源码」。'
      this.rerenderBuilder()
      return
    }

    let from = body.length
    let to = body.length
    try {
      const rawSel = typeof bridge.getSelection === 'function' ? bridge.getSelection(key) : null
      const parsed = typeof rawSel === 'string' ? JSON.parse(rawSel) : rawSel
      if (
        parsed &&
        parsed.status !== 'unmounted' &&
        typeof parsed.from === 'number' &&
        typeof parsed.to === 'number'
      ) {
        from = Math.max(0, Math.min(body.length, parsed.from))
        to = Math.max(from, Math.min(body.length, parsed.to))
      }
    } catch {}

    const dsl = buildDslFromState(this.builderState)
    const prefix =
      from === 0
        ? ''
        : body[from - 1] !== '\n'
          ? '\n\n'
          : from > 1 && body[from - 2] !== '\n'
            ? '\n'
            : ''
    const suffix = to < body.length && body[to] !== '\n' ? '\n\n' : '\n'
    const snippet = prefix + '```autoquery\n' + dsl + '\n```' + suffix

    // Single-step isolated CM6 transaction (one Ctrl+Z restores exact prior buffer)
    bridge.completeRange(key, from, to, snippet, true)
    app?.ActAutoQueryClose?.()
  }

  // ============================================================================
  // Part A: Live Embedded ```autoquery Block Hydrator
  // ============================================================================

  scheduleHydrate(delayMs = 30): void {
    if (this.hydrateRunning) {
      this.hydratePending = true
      return
    }
    if (this.hydrateTimer) return
    this.hydrateTimer = setTimeout(() => {
      this.hydrateTimer = null
      void this.hydrateAll(false)
    }, delayMs)
  }

  private findAutoQueryBlocks(container: HTMLElement, mode: 'read' | 'rich'): Array<{ anchorEl: HTMLElement; hideEl: HTMLElement | null; dsl: string }> {
    const found: Array<{ anchorEl: HTMLElement; hideEl: HTMLElement | null; dsl: string }> = []
    if (mode === 'rich') {
      const rows = Array.from(container.querySelectorAll('.autodown-block-row')) as HTMLElement[]
      for (const row of rows) {
        const cb = row.querySelector('.autodown-lossless-codeblock[data-language]') as HTMLElement | null
        if (!cb) continue
        const lang = (cb.getAttribute('data-language') || '').trim().toLowerCase()
        if (lang !== 'autoquery') continue
        const ta = cb.querySelector('textarea.autodown-lossless-code-textarea') as HTMLTextAreaElement | null
        const dsl = ta ? ta.value : (cb.textContent || '')
        found.push({ anchorEl: row, hideEl: null, dsl })
      }
      return found
    }

    // Read / Preview / Split Preview containers
    const seen = new Set<HTMLElement>()
    const containers = Array.from(container.querySelectorAll('.code-block-container')) as HTMLElement[]
    for (const box of containers) {
      if (box.closest('.jade-aq-embed-host, .cm-editor')) continue
      const pre = box.querySelector('pre[data-language], pre') as HTMLElement | null
      const code = box.querySelector('code') as HTMLElement | null
      const langAttr = (pre?.getAttribute('data-language') || box.getAttribute('data-language') || '').trim().toLowerCase()
      const langCls = code && /\blanguage-autoquery\b/i.test(code.className)
      if (langAttr === 'autoquery' || langCls) {
        const dsl = (code?.textContent ?? pre?.textContent ?? '').replace(/\n$/, '')
        seen.add(box)
        if (pre) seen.add(pre)
        found.push({ anchorEl: box, hideEl: box, dsl })
      }
    }

    const pres = Array.from(container.querySelectorAll('pre')) as HTMLElement[]
    for (const pre of pres) {
      if (seen.has(pre) || pre.closest('.jade-aq-embed-host, .cm-editor, .code-block-container')) continue
      const code = pre.querySelector('code') as HTMLElement | null
      const langAttr = (pre.getAttribute('data-language') || '').trim().toLowerCase()
      const langCls = code && /\blanguage-autoquery\b/i.test(code.className)
      if (langAttr === 'autoquery' || langCls) {
        const dsl = (code?.textContent ?? pre.textContent ?? '').replace(/\n$/, '')
        found.push({ anchorEl: pre, hideEl: pre, dsl })
      }
    }

    return found
  }

  private wireCardEvents(host: HTMLElement, rawDsl: string, isEmbedded: boolean, onRefresh?: () => void, onSort?: (col: string) => void): void {
    host.querySelectorAll('[data-aq-open-doc]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault()
        e.stopPropagation()
        const p = (btn as HTMLElement).getAttribute('data-aq-open-doc') || ''
        if (p) this.openDocAtLine(p, 0)
      })
    })
    host.querySelectorAll('[data-aq-jump-path]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault()
        e.stopPropagation()
        const p = (btn as HTMLElement).getAttribute('data-aq-jump-path') || ''
        const ln = Number((btn as HTMLElement).getAttribute('data-aq-jump-line') || '1')
        if (p) this.openDocAtLine(p, ln)
      })
    })
    if (isEmbedded) {
      host.querySelectorAll('[data-aq-edit-dsl]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.preventDefault()
          e.stopPropagation()
          this.openBuilderWithDsl(rawDsl)
        })
      })
      host.querySelector('.jade-aq-refresh-btn')?.addEventListener('click', (e) => {
        e.preventDefault()
        e.stopPropagation()
        onRefresh?.()
      })
    }
    host.querySelectorAll('th[data-aq-sort-col]').forEach((th) => {
      th.addEventListener('click', () => {
        const col = (th as HTMLElement).getAttribute('data-aq-sort-col') || ''
        if (col) onSort?.(col)
      })
    })
  }

  private renderEmbeddedHost(host: HTMLElement): void {
    const state = this.blockStateMap.get(host)
    if (!state || !state.resp) return
    host.innerHTML = renderCardHtml(state.resp, state.dsl, {
      embedded: true,
      clientSort: state.clientSort,
    })
    this.wireCardEvents(
      host,
      state.dsl,
      true,
      () => {
        void this.hydrateAll(true)
      },
      (col) => {
        const cur = state.clientSort
        const nextDir: 'asc' | 'desc' =
          cur && cur.field.toLowerCase() === col.toLowerCase()
            ? cur.dir === 'asc'
              ? 'desc'
              : 'asc'
            : 'asc'
        state.clientSort = { field: col, dir: nextDir }
        this.renderEmbeddedHost(host)
      },
    )
    this.observer?.takeRecords()
  }

  private async hydrateContainer(container: HTMLElement, mode: 'read' | 'rich', seq: number, force: boolean): Promise<void> {
    const blocks = this.findAutoQueryBlocks(container, mode)
    const activeHosts = new Set<HTMLElement>()
    const pending: Array<{
      blk: { anchorEl: HTMLElement; hideEl: HTMLElement | null; dsl: string }
      host: HTMLElement
      prev: HydratedBlockState | undefined
    }> = []

    for (const blk of blocks) {
      if (seq !== this.hydrateSeq) return
      const nextSib = blk.anchorEl.nextElementSibling as HTMLElement | null
      let host =
        nextSib &&
        nextSib.classList.contains('jade-aq-embed-host') &&
        nextSib.getAttribute('data-aq-mode') === mode
          ? nextSib
          : null

      if (!host) {
        host = document.createElement('div')
        host.className = 'jade-aq-embed-host'
        host.setAttribute('data-aq-mode', mode)
        host.setAttribute('contenteditable', 'false')
        blk.anchorEl.insertAdjacentElement('afterend', host)
      }
      if (blk.hideEl) {
        blk.hideEl.classList.add('jade-aq-source-hidden')
      }
      activeHosts.add(host)

      const prev = this.blockStateMap.get(host)
      if (!force && prev && prev.dsl === blk.dsl && prev.resp) {
        continue
      }
      pending.push({ blk, host, prev })
    }

    // Remove orphaned hosts inside this container
    container.querySelectorAll(`.jade-aq-embed-host[data-aq-mode="${mode}"]`).forEach((el) => {
      if (!activeHosts.has(el as HTMLElement)) {
        const prevSib = el.previousElementSibling as HTMLElement | null
        prevSib?.classList.remove('jade-aq-source-hidden')
        el.remove()
      }
    })
    this.observer?.takeRecords()

    if (pending.length === 0) return

    await Promise.all(
      pending.map(async ({ blk, host, prev }) => {
        try {
          const resp = await apiEvalAutoQuery({ query_text: blk.dsl })
          if (seq !== this.hydrateSeq) return
          const nextState: HydratedBlockState = {
            dsl: blk.dsl,
            resp,
            clientSort: prev?.dsl === blk.dsl ? prev.clientSort : undefined,
          }
          this.blockStateMap.set(host, nextState)
          this.renderEmbeddedHost(host)
        } catch {
          if (seq !== this.hydrateSeq) return
          host.innerHTML = `
            <div class="jade-aq-diag-card" role="alert">
              <div class="jade-aq-diag-title">⚠ AutoQuery 求值服务暂时不可用</div>
            </div>
          `
        }
      }),
    )
    this.observer?.takeRecords()
  }

  async hydrateAll(force = false): Promise<void> {
    if (this.hydrateRunning && !force) {
      this.hydratePending = true
      return
    }
    this.hydrateRunning = true
    this.hydratePending = false
    const seq = ++this.hydrateSeq
    try {
      const mainRead = document.querySelector('.jade-editor-stage .jade-read-inner') as HTMLElement | null
      if (mainRead) {
        await this.hydrateContainer(mainRead, 'read', seq, force)
      }
      const splitRead = document.querySelector('.jade-split-pane .jade-read-inner') as HTMLElement | null
      if (splitRead) {
        await this.hydrateContainer(splitRead, 'read', seq, force)
      }
      const richRoot = document.querySelector('.jade-editor-stage .jade-rich-inner') as HTMLElement | null
      if (richRoot) {
        await this.hydrateContainer(richRoot, 'rich', seq, force)
      }
    } finally {
      this.hydrateRunning = false
      if (this.hydratePending) {
        this.hydratePending = false
        this.scheduleHydrate(20)
      }
    }
  }

  // ============================================================================
  // Reactive Hooks (called from Vue watch in App.vue)
  // ============================================================================

  onOpenOrRefresh(justOpened: boolean): void {
    const host = this.getHost()
    if (!host || !this.isOpen()) return
    this.mountedOverlay = true
    const st = this.getStore()
    this.lastBuilderRefreshSeq = Number(unrefVal(st?.autoquery_refresh_seq) ?? 0)
    if (justOpened) {
      this.toastText = ''
    }
    this.renderBuilderInto(host)
    if (justOpened) {
      this.focusShell()
    }
    void this.evalBuilderPreview()
  }

  onReactiveHydrate(force = false): void {
    if (force) {
      void this.hydrateAll(true)
    } else {
      this.scheduleHydrate(20)
    }
  }

  // ============================================================================
  // Part B: No-Code Visual AutoQuery Builder Overlay
  // ============================================================================

  private async evalBuilderPreview(): Promise<void> {
    const seq = ++this.builderEvalSeq
    const dsl = buildDslFromState(this.builderState)
    try {
      const resp = await apiEvalAutoQuery({ query_text: dsl })
      if (seq !== this.builderEvalSeq) return
      this.previewResp = resp
      if (resp.ok && resp.facets) {
        this.facets = resp.facets
      }
      this.rerenderBuilder()
    } catch {
      if (seq !== this.builderEvalSeq) return
      this.previewResp = null
      this.rerenderBuilder()
    }
  }

  private renderHighlightedDsl(dsl: string): string {
    const bodyLines = dsl
      .split('\n')
      .map((ln) => {
        const idx = ln.indexOf(':')
        if (idx < 0) return escapeHtml(ln)
        return `<span class="jade-query-code-key">${escapeHtml(ln.slice(0, idx + 1))}</span>${escapeHtml(ln.slice(idx + 1))}`
      })
      .join('\n')
    return `<span class="jade-query-code-fence">\`\`\`autoquery</span>\n${bodyLines}\n<span class="jade-query-code-fence">\`\`\`</span>`
  }

  private rerenderBuilder(): void {
    const host = this.getHost()
    if (!host || !this.isOpen()) return
    this.renderBuilderInto(host)
  }

  private renderBuilderInto(host: HTMLElement): void {
    const bs = this.builderState
    const dsl = buildDslFromState(bs)

    // Preserve focused builder input across re-renders
    const prevAe = document.activeElement as HTMLInputElement | HTMLSelectElement | null
    const prevKey = prevAe?.getAttribute?.('data-aq-input') || ''
    const prevSel = prevAe && 'selectionStart' in prevAe ? (prevAe as HTMLInputElement).selectionStart : null

    const allFieldOpts = [...BUILTIN_FIELD_OPTIONS]
    for (const cf of this.facets.custom_fields || []) {
      if (!allFieldOpts.some((f) => f.key.toLowerCase() === cf.toLowerCase())) {
        allFieldOpts.push({ key: cf, label: cf })
      }
    }
    for (const curF of bs.fields) {
      if (!allFieldOpts.some((f) => f.key.toLowerCase() === curF.toLowerCase())) {
        allFieldOpts.push({ key: curF, label: curF })
      }
    }

    const folderOpts = Array.from(new Set(['', ...(this.facets.folders || []), bs.from ? bs.from.replace(/\/+$/, '') + '/' : '']))
      .filter((v, idx, arr) => arr.indexOf(v) === idx)

    const bannerHtml = this.toastText
      ? `<div class="jade-query-banner is-${this.toastKind}" role="status">${escapeHtml(this.toastText)}</div>`
      : ''

    const previewHtml = this.previewResp
      ? renderCardHtml(this.previewResp, dsl, { embedded: false, clientSort: this.previewClientSort })
      : `<div class="jade-aq-card"><div class="jade-aq-empty">正在实时求值工作区文档…</div></div>`

    host.innerHTML = `
      <div class="jade-query-shell" tabindex="-1">
        <div class="jade-query-topbar">
          <div class="jade-query-brand">
            <span class="jade-query-brand-ico" aria-hidden="true">⚡</span>
            <div>
              <div class="jade-query-title">AutoQuery 无代码查询构建器</div>
              <div class="jade-query-subtitle">纯只读工作区实时求值 · 声明式 \`\`\`autoquery 活视图</div>
            </div>
          </div>
          <button type="button" class="jade-query-close-btn" aria-label="关闭 AutoQuery">ESC</button>
        </div>
        ${bannerHtml}
        <div class="jade-query-body">
          <div class="jade-query-form-col">
            <div class="jade-query-form-scroll">
              <div class="jade-query-section">
                <span class="jade-query-lbl">视图类型 View Type</span>
                <div class="jade-query-seg" role="tablist">
                  <button type="button" class="jade-query-seg-btn${bs.view === 'table' ? ' is-active' : ''}" data-aq-view-btn="table">表格 Table</button>
                  <button type="button" class="jade-query-seg-btn${bs.view === 'list' ? ' is-active' : ''}" data-aq-view-btn="list">列表 List</button>
                  <button type="button" class="jade-query-seg-btn${bs.view === 'tasks' ? ' is-active' : ''}" data-aq-view-btn="tasks">任务 Tasks</button>
                  <button type="button" class="jade-query-seg-btn${bs.view === 'metrics' ? ' is-active' : ''}" data-aq-view-btn="metrics">指标卡 Metrics</button>
                </div>
              </div>

              <div class="jade-query-section">
                <span class="jade-query-lbl">数据源范围 Folder Scope (from)</span>
                <div class="jade-query-row">
                  <select class="jade-query-select" data-aq-input="from-select" style="flex:1">
                    ${folderOpts
                      .map((f) => `<option value="${escapeHtml(f)}"${f === (bs.from ? bs.from.replace(/\/+$/, '') + '/' : '') ? ' selected' : ''}>${escapeHtml(f || '全部工作区 (root)')}</option>`)
                      .join('')}
                  </select>
                  <input type="text" class="jade-query-input" data-aq-input="from-text" value="${escapeHtml(bs.from)}" placeholder="自定义目录，如 projects/" style="flex:1" />
                </div>
              </div>

              <div class="jade-query-section">
                <span class="jade-query-lbl">筛选条件 Filters (where)</span>
                <div class="jade-query-chips">
                  ${bs.filters.length === 0
                    ? `<span class="jade-query-preview-meta">暂无筛选条件（匹配范围内全部文档）</span>`
                    : bs.filters
                        .map(
                          (flt, idx) => `
                            <span class="jade-query-chip" data-aq-filter-chip="${escapeHtml(flt)}">
                              <span>${escapeHtml(flt)}</span>
                              <button type="button" class="jade-query-chip-rm" data-aq-rm-filter="${idx}" aria-label="移除筛选">×</button>
                            </span>
                          `,
                        )
                        .join('')}
                </div>
                <div class="jade-query-row">
                  <select class="jade-query-select" data-aq-input="flt-field" style="width:112px">
                    ${['status', 'tag', 'priority', 'ext', 'min_words', 'contains', '-path', 'has:tasks', 'has:links', ...(this.facets.custom_fields || [])]
                      .filter((v, i, a) => a.indexOf(v) === i)
                      .map((k) => `<option value="${escapeHtml(k)}"${k === this.newFilterField ? ' selected' : ''}>${escapeHtml(k)}</option>`)
                      .join('')}
                  </select>
                  <select class="jade-query-select" data-aq-input="flt-op" style="width:62px"${this.newFilterField.startsWith('has:') ? ' disabled' : ''}>
                    ${['=', '!=', '>=', '<=', '>', '<']
                      .map((op) => `<option value="${escapeHtml(op)}"${op === this.newFilterOp ? ' selected' : ''}>${escapeHtml(op)}</option>`)
                      .join('')}
                  </select>
                  <input type="text" class="jade-query-input" data-aq-input="flt-val" value="${escapeHtml(this.newFilterVal)}" placeholder="${this.newFilterField.startsWith('has:') ? '布尔条件无需填值' : '值，如 in-progress / #pkm'}" style="flex:1"${this.newFilterField.startsWith('has:') ? ' disabled' : ''} />
                  <button type="button" class="jade-query-add-filter-btn">+ 添加</button>
                </div>
              </div>

              <div class="jade-query-section">
                <span class="jade-query-lbl">显示字段 Columns (fields)</span>
                <div class="jade-query-fields-grid">
                  ${allFieldOpts
                    .map((f) => {
                      const checked = bs.fields.some((c) => c.toLowerCase() === f.key.toLowerCase())
                      return `
                        <label class="jade-query-field-chk">
                          <input type="checkbox" data-aq-field-chk="${escapeHtml(f.key)}"${checked ? ' checked' : ''} />
                          <span>${escapeHtml(f.label)}</span>
                        </label>
                      `
                    })
                    .join('')}
                </div>
              </div>

              <div class="jade-query-section">
                <span class="jade-query-lbl">排序与聚合 Sort / Limit / Metrics</span>
                <div class="jade-query-row">
                  <select class="jade-query-select" data-aq-input="sort-field" style="flex:1">
                    ${['updated', 'words', 'title', 'status', 'priority', 'tasks', 'in_links', 'out_links', ...(this.facets.custom_fields || [])]
                      .filter((v, i, a) => a.indexOf(v) === i)
                      .map((sf) => `<option value="${escapeHtml(sf)}"${sf.toLowerCase() === bs.sortField.toLowerCase() ? ' selected' : ''}>${escapeHtml(sf)}</option>`)
                      .join('')}
                  </select>
                  <button type="button" class="jade-query-btn-secondary jade-query-sort-dir-btn" style="height:34px;padding:0 12px;font-size:12px">
                    ${bs.sortDir === 'desc' ? '降序 ↓' : '升序 ↑'}
                  </button>
                  <input type="number" class="jade-query-input" data-aq-input="limit" value="${bs.limit}" min="1" max="200" style="width:74px" title="最多返回条数 (1-200)" />
                </div>
                <div class="jade-query-row">
                  <input type="text" class="jade-query-input" data-aq-input="metric-field" value="${escapeHtml(bs.metricField)}" placeholder="指标字段 metric_field (如 score)" style="flex:1" />
                  <input type="text" class="jade-query-input" data-aq-input="group-by" value="${escapeHtml(bs.groupBy)}" placeholder="分组字段 group_by (如 status)" style="flex:1" />
                </div>
              </div>

              <div class="jade-query-section">
                <span class="jade-query-lbl">实时生成源码 Live DSL Preview</span>
                <div class="jade-query-code-box" data-aq-dsl-preview="true">${this.renderHighlightedDsl(dsl)}</div>
              </div>
            </div>

            <div class="jade-query-footer">
              <button type="button" class="jade-query-btn-secondary jade-query-copy-btn">复制查询源码</button>
              <button type="button" class="jade-query-btn-primary jade-query-insert-btn">插入查询块到当前文档</button>
            </div>
          </div>

          <div class="jade-query-preview-col">
            <div class="jade-query-preview-head">
              <span class="jade-query-preview-title">实时查询结果预览（纯只读 · 零写盘）</span>
              <span class="jade-query-preview-meta">点击文档标题或任务行可直达跳转</span>
            </div>
            <div class="jade-query-preview-card-host">${previewHtml}</div>
          </div>
        </div>
      </div>
    `

    // Wire close & footer buttons
    host.querySelector('.jade-query-close-btn')?.addEventListener('click', () => {
      this.getApp()?.ActAutoQueryClose?.()
    })
    host.querySelector('.jade-query-copy-btn')?.addEventListener('click', () => {
      this.copyDslBlock()
    })
    host.querySelector('.jade-query-insert-btn')?.addEventListener('click', () => {
      this.insertDslBlockIntoEditor()
    })

    // Wire View Type segmented pills
    host.querySelectorAll('[data-aq-view-btn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const v = (btn as HTMLElement).getAttribute('data-aq-view-btn') as AqViewType
        if (v === 'table' || v === 'list' || v === 'tasks' || v === 'metrics') {
          this.builderState.view = v
          this.previewClientSort = undefined
          this.rerenderBuilder()
          void this.evalBuilderPreview()
        }
      })
    })

    // Wire Folder Scope
    const fromSel = host.querySelector('[data-aq-input="from-select"]') as HTMLSelectElement | null
    fromSel?.addEventListener('change', () => {
      this.builderState.from = fromSel.value
      this.rerenderBuilder()
      void this.evalBuilderPreview()
    })
    const fromTxt = host.querySelector('[data-aq-input="from-text"]') as HTMLInputElement | null
    fromTxt?.addEventListener('input', () => {
      this.builderState.from = fromTxt.value
      this.rerenderBuilder()
      void this.evalBuilderPreview()
    })

    // Wire Filter chips remove & quick-add
    host.querySelectorAll('[data-aq-rm-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number((btn as HTMLElement).getAttribute('data-aq-rm-filter'))
        if (Number.isFinite(idx) && idx >= 0 && idx < this.builderState.filters.length) {
          this.builderState.filters.splice(idx, 1)
          this.rerenderBuilder()
          void this.evalBuilderPreview()
        }
      })
    })
    const fltField = host.querySelector('[data-aq-input="flt-field"]') as HTMLSelectElement | null
    const fltOp = host.querySelector('[data-aq-input="flt-op"]') as HTMLSelectElement | null
    const fltVal = host.querySelector('[data-aq-input="flt-val"]') as HTMLInputElement | null
    fltField?.addEventListener('change', () => {
      this.newFilterField = fltField.value
      this.rerenderBuilder()
    })
    fltOp?.addEventListener('change', () => {
      this.newFilterOp = fltOp.value
    })
    fltVal?.addEventListener('input', () => {
      this.newFilterVal = fltVal.value
    })
    const commitFilter = () => {
      const f = this.newFilterField.trim()
      if (!f) return
      let expr = ''
      if (f === 'has:tasks' || f === 'has:links') {
        expr = f
      } else {
        const v = this.newFilterVal.trim()
        if (!v) return
        expr = `${f}${this.newFilterOp}${v}`
      }
      if (!this.builderState.filters.includes(expr)) {
        this.builderState.filters.push(expr)
      }
      this.newFilterVal = ''
      this.rerenderBuilder()
      void this.evalBuilderPreview()
    }
    host.querySelector('.jade-query-add-filter-btn')?.addEventListener('click', commitFilter)
    fltVal?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        commitFilter()
      }
    })

    // Wire Field checkboxes
    host.querySelectorAll('[data-aq-field-chk]').forEach((chk) => {
      chk.addEventListener('change', () => {
        const key = (chk as HTMLInputElement).getAttribute('data-aq-field-chk') || ''
        if (!key) return
        const checked = (chk as HTMLInputElement).checked
        if (checked) {
          if (!this.builderState.fields.some((c) => c.toLowerCase() === key.toLowerCase())) {
            this.builderState.fields.push(key)
          }
        } else {
          const next = this.builderState.fields.filter((c) => c.toLowerCase() !== key.toLowerCase())
          if (next.length > 0) this.builderState.fields = next
        }
        this.rerenderBuilder()
        void this.evalBuilderPreview()
      })
    })

    // Wire Sort / Limit / Metric Field / Group By
    const sortSel = host.querySelector('[data-aq-input="sort-field"]') as HTMLSelectElement | null
    sortSel?.addEventListener('change', () => {
      this.builderState.sortField = sortSel.value
      this.previewClientSort = undefined
      this.rerenderBuilder()
      void this.evalBuilderPreview()
    })
    host.querySelector('.jade-query-sort-dir-btn')?.addEventListener('click', () => {
      this.builderState.sortDir = this.builderState.sortDir === 'desc' ? 'asc' : 'desc'
      this.previewClientSort = undefined
      this.rerenderBuilder()
      void this.evalBuilderPreview()
    })
    const limitInp = host.querySelector('[data-aq-input="limit"]') as HTMLInputElement | null
    limitInp?.addEventListener('change', () => {
      const n = parseInt(limitInp.value, 10)
      if (Number.isFinite(n)) {
        this.builderState.limit = Math.min(200, Math.max(1, n))
        this.rerenderBuilder()
        void this.evalBuilderPreview()
      }
    })
    const mfInp = host.querySelector('[data-aq-input="metric-field"]') as HTMLInputElement | null
    mfInp?.addEventListener('input', () => {
      this.builderState.metricField = mfInp.value
      this.rerenderBuilder()
      void this.evalBuilderPreview()
    })
    const gbInp = host.querySelector('[data-aq-input="group-by"]') as HTMLInputElement | null
    gbInp?.addEventListener('input', () => {
      this.builderState.groupBy = gbInp.value
      this.rerenderBuilder()
      void this.evalBuilderPreview()
    })

    // Wire preview card interactions
    const previewHost = host.querySelector('.jade-query-preview-card-host') as HTMLElement | null
    if (previewHost) {
      this.wireCardEvents(previewHost, dsl, false, undefined, (col) => {
        const cur = this.previewClientSort
        const nextDir: 'asc' | 'desc' =
          cur && cur.field.toLowerCase() === col.toLowerCase()
            ? cur.dir === 'asc'
              ? 'desc'
              : 'asc'
            : 'asc'
        this.previewClientSort = { field: col, dir: nextDir }
        this.rerenderBuilder()
      })
    }

    // Restore focus cleanly without leaking to background .cm-editor
    if (prevKey) {
      const target = host.querySelector(`[data-aq-input="${prevKey}"]`) as HTMLInputElement | HTMLSelectElement | null
      if (target) {
        target.focus({ preventScroll: true })
        if (prevSel !== null && target.tagName === 'INPUT') {
          try {
            ;(target as HTMLInputElement).setSelectionRange(prevSel, prevSel)
          } catch {}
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

export function installAutoQueryBridge(): void {
  const g = globalThis as any
  if (g.__autoJadeQueryEngine) return
  ensureStyles()
  g.__autoJadeQueryEngine = new AutoQueryEngine()
}
