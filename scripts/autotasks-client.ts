// autotasks-client.ts — PLAN-069 AutoTasks Global Checklist Hub Client Engine.
//
// Drives the full-stage AutoTasks overlay (.jade-tasks-overlay -> .jade-tasks-host):
//   - GET  /api/tasks_query    (pure read-only workspace scan, ZERO disk writes)
//   - POST /api/task_toggle    (exact 1-byte in-place `[ ]` <-> `[x]` atomic toggle via PLAN-044)
//   - POST /api/task_quick_add (safe single-line append / exclusive create in daily/YYYY-MM-DD.{ad,md})
//
// Safety invariants:
//   - Dirty-Tab Auto-Protection: inspects EditorStore.tabs; open dirty tabs disable their checkbox
//     with amber .jade-task-dirty-badge and refuse quick-add when today's daily note is open & dirty
//     with amber .jade-tasks-dirty-guard (ZERO backend requests, ZERO disk writes).
//   - Clean Open-Tab Sync: after toggle or quick-add, calls store.BaseSyncCleanTab(path, content, ver)
//     so clean open tabs stay dirty === false with fresh disk_version.
//   - Monotonic querySeq + in-flight toggle lock prevent stale-row actions.
//   - Strict HTML escaping on all task text, titles, tags, and paths (zero XSS).

export interface TaskItem {
  path: string
  title: string
  folder: string
  fmt: string
  expected_version: string
  line: number
  marker_byte_offset: number
  checked: boolean
  raw_marker: string
  text: string
  due: string
  priority: string
  tags: string[]
}

export interface TasksQueryResponse {
  ok: boolean
  today: string
  daily_path: string
  total: number
  open_count: number
  done_count: number
  today_count: number
  overdue_count: number
  high_priority_count: number
  tasks: TaskItem[]
  error?: string
}

export interface TaskToggleResponse {
  ok: boolean
  status?: string
  path?: string
  checked?: boolean
  marker_byte_offset?: number
  expected_version?: string
  content?: string
  error?: string
}

export interface TaskQuickAddResponse {
  ok: boolean
  status?: string
  path?: string
  created?: boolean
  expected_version?: string
  content?: string
  task_line?: string
  error?: string
}

type TasksFilterTab = 'all' | 'today' | 'overdue' | 'high' | 'grouped' | 'done'
type QuickDueMode = '' | 'today' | 'tomorrow' | 'custom'

const STYLE_ID = 'jade-autotasks-styles'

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

function baseNameOf(p: string): string {
  const clean = normPath(p)
  const parts = clean.split('/').filter(Boolean)
  return parts.length > 0 ? parts[parts.length - 1] : clean
}

function addDaysYmd(ymd: string, deltaDays: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd ?? '').trim())
  if (!m) return ''
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + deltaDays))
  const y = String(dt.getUTCFullYear()).padStart(4, '0')
  const mo = String(dt.getUTCMonth() + 1).padStart(2, '0')
  const d = String(dt.getUTCDate()).padStart(2, '0')
  return `${y}-${mo}-${d}`
}

async function apiGetJson(url: string): Promise<any> {
  const res = await fetch(url, { method: 'GET' })
  const txt = await res.text()
  let parsed = JSON.parse(txt)
  if (typeof parsed === 'string') parsed = JSON.parse(parsed)
  return parsed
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

/**
 * Strips extracted metadata tokens (due, priority, #tags) outside inline backticks
 * for clean card display so pills are not visually duplicated. Falls back to raw text
 * if stripping would yield an empty string.
 */
function formatTaskDisplayText(task: TaskItem): string {
  const raw = String(task.text ?? '').trim()
  if (!raw) return ''
  const parts = raw.split(/(`+[^`]*`+)/g)
  const cleaned = parts
    .map((seg, idx) => {
      if (idx % 2 === 1) return seg // preserve inline code verbatim
      let s = seg
      if (task.due) {
        const dueEsc = task.due.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        s = s.replace(new RegExp(`📅\\uFE0F?\\s*${dueEsc}(?!\\d)`, 'g'), '')
        s = s.replace(new RegExp(`(?<![A-Za-z0-9_#])due:${dueEsc}(?!\\d)`, 'gi'), '')
      }
      if (task.priority) {
        s = s.replace(/[⏫🔼🔽]/g, '')
        s = s.replace(new RegExp(`(?<![A-Za-z0-9_#])${task.priority}(?![A-Za-z0-9_])`, 'g'), '')
      }
      for (const tag of task.tags ?? []) {
        if (!tag) continue
        const tEsc = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        s = s.replace(new RegExp(`(^|[\\s(\\[,])#${tEsc}(?=$|[\\s#\\[\\](),.;:!?"'\`<>。，（）、「」；：【】])`, 'gi'), '$1')
      }
      return s
    })
    .join('')
    .replace(/\s{2,}/g, ' ')
    .trim()
  return cleaned || raw
}

function computeLineUtf16Range(text: string, line1: number, markerByteOffset?: number): { from: number; to: number } {
  const raw = String(text ?? '')
  if (typeof markerByteOffset === 'number' && markerByteOffset >= 1) {
    try {
      const enc = new TextEncoder()
      const fullBytes = enc.encode(raw)
      if (markerByteOffset + 2 <= fullBytes.length) {
        const dec = new TextDecoder('utf-8', { fatal: false })
        const prefixStr = dec.decode(fullBytes.subarray(0, markerByteOffset - 1))
        const endNl = raw.indexOf('\n', prefixStr.length)
        const lineEnd = endNl < 0 ? raw.length : endNl
        return { from: prefixStr.length, to: Math.min(lineEnd, prefixStr.length + 3) }
      }
    } catch {
      // fallback to line calculation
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
  return { from: offset, to: Math.min(lineEnd, offset + 32) }
}

function ensureStyles(): void {
  if (typeof document === 'undefined') return
  if (document.getElementById(STYLE_ID)) return
  const st = document.createElement('style')
  st.id = STYLE_ID
  st.textContent = `
/* ==== PLAN-069 AutoTasks Light & Dark Theme Tokens ==== */
.jade-tasks-overlay {
  --tk-bg: #f8fafc;
  --tk-surface: #ffffff;
  --tk-surface-hover: #f8fafc;
  --tk-input-bg: #ffffff;
  --tk-border: #e2e8f0;
  --tk-border-strong: #cbd5e1;
  --tk-text: #0f172a;
  --tk-text-soft: #334155;
  --tk-muted: #64748b;
  --tk-accent: #4f46e5;
  --tk-accent-hover: #4338ca;
  --tk-accent-fg: #ffffff;
  --tk-accent-soft: rgba(79, 70, 229, 0.10);
  --tk-accent-border: rgba(79, 70, 229, 0.34);
  --tk-accent-text: #4338ca;
  --tk-slate-pill-bg: #f1f5f9;
  --tk-slate-pill-fg: #334155;
  --tk-slate-pill-border: #cbd5e1;
  --tk-emerald-bg: rgba(16, 185, 129, 0.12);
  --tk-emerald-fg: #047857;
  --tk-emerald-border: rgba(16, 185, 129, 0.36);
  --tk-emerald-solid: #10b981;
  --tk-rose-bg: rgba(244, 63, 94, 0.10);
  --tk-rose-fg: #be123c;
  --tk-rose-border: rgba(244, 63, 94, 0.34);
  --tk-amber-bg: #fffbeb;
  --tk-amber-fg: #92400e;
  --tk-amber-border: rgba(245, 158, 11, 0.55);
  --tk-tag-bg: #f1f5f9;
  --tk-tag-fg: #475569;
  --tk-tag-border: #e2e8f0;
  --tk-check-border: #94a3b8;
  background-color: var(--tk-bg);
  color: var(--tk-text);
}
.dark .jade-tasks-overlay {
  --tk-bg: #0f111a;
  --tk-surface: #151824;
  --tk-surface-hover: #1a1e2e;
  --tk-input-bg: #141722;
  --tk-border: #25293b;
  --tk-border-strong: #323850;
  --tk-text: #f1f5f9;
  --tk-text-soft: #cbd5e1;
  --tk-muted: #8b95b0;
  --tk-accent: #5b63f6;
  --tk-accent-hover: #4f57e8;
  --tk-accent-fg: #ffffff;
  --tk-accent-soft: rgba(99, 102, 241, 0.16);
  --tk-accent-border: rgba(99, 102, 241, 0.44);
  --tk-accent-text: #a5b4fc;
  --tk-slate-pill-bg: #1c2030;
  --tk-slate-pill-fg: #cbd5e1;
  --tk-slate-pill-border: #2e344b;
  --tk-emerald-bg: rgba(16, 185, 129, 0.14);
  --tk-emerald-fg: #34d399;
  --tk-emerald-border: rgba(16, 185, 129, 0.38);
  --tk-emerald-solid: #10b981;
  --tk-rose-bg: rgba(244, 63, 94, 0.14);
  --tk-rose-fg: #fb7185;
  --tk-rose-border: rgba(244, 63, 94, 0.38);
  --tk-amber-bg: rgba(245, 158, 11, 0.13);
  --tk-amber-fg: #fbbf24;
  --tk-amber-border: rgba(245, 158, 11, 0.45);
  --tk-tag-bg: #1b2030;
  --tk-tag-fg: #94a3b8;
  --tk-tag-border: #2c3349;
  --tk-check-border: #475569;
}

.jade-tasks-shell {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  width: 100%;
  background: var(--tk-bg);
  color: var(--tk-text);
  overflow-y: auto;
}
.jade-tasks-inner {
  width: 100%;
  max-width: 1140px;
  margin: 0 auto;
  padding: 22px 28px 32px;
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-height: 0;
}

/* Header */
.jade-tasks-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}
.jade-tasks-title-group {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  flex-wrap: wrap;
}
.jade-tasks-title {
  margin: 0;
  font-size: 21px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--tk-text);
  line-height: 1.25;
}
.jade-tasks-lossless-badge {
  display: inline-flex;
  align-items: center;
  padding: 4px 12px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 500;
  background: var(--tk-accent-soft);
  border: 1px solid var(--tk-accent-border);
  color: var(--tk-accent-text);
  white-space: nowrap;
}
.jade-tasks-header-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.jade-tasks-kpi {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 12px;
  border-radius: 999px;
  font-size: 12.5px;
  font-weight: 600;
  white-space: nowrap;
  border: 1px solid var(--tk-slate-pill-border);
  background: var(--tk-slate-pill-bg);
  color: var(--tk-slate-pill-fg);
}
.jade-tasks-kpi-today {
  background: var(--tk-accent-soft);
  border-color: var(--tk-accent-border);
  color: var(--tk-accent-text);
}
.jade-tasks-kpi-overdue {
  background: var(--tk-rose-bg);
  border-color: var(--tk-rose-border);
  color: var(--tk-rose-fg);
}
.jade-tasks-kpi-rate {
  background: var(--tk-emerald-bg);
  border-color: var(--tk-emerald-border);
  color: var(--tk-emerald-fg);
}
.jade-tasks-close-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: 8px;
  border: 1px solid var(--tk-border);
  background: var(--tk-surface);
  color: var(--tk-muted);
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
  transition: background 120ms ease, color 120ms ease, border-color 120ms ease;
}
.jade-tasks-close-btn:hover {
  color: var(--tk-text);
  border-color: var(--tk-border-strong);
  background: var(--tk-surface-hover);
}

/* Quick-Add Bar */
.jade-tasks-quick-add {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 12px;
  border: 1px solid var(--tk-border);
  background: var(--tk-input-bg);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
  flex-wrap: wrap;
}
.jade-tasks-quick-add:focus-within {
  border-color: var(--tk-accent-border);
  box-shadow: 0 0 0 2px var(--tk-accent-soft);
}
.jade-tasks-quick-plus {
  font-size: 18px;
  font-weight: 400;
  color: var(--tk-muted);
  line-height: 1;
  user-select: none;
}
.jade-tasks-quick-input {
  flex: 1 1 240px;
  min-width: 180px;
  border: none;
  outline: none;
  background: transparent;
  color: var(--tk-text);
  font-size: 14px;
  line-height: 1.5;
}
.jade-tasks-quick-input::placeholder {
  color: var(--tk-muted);
}
.jade-tasks-quick-controls {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
  flex-wrap: wrap;
}
.jade-tasks-select,
.jade-tasks-date-input {
  height: 30px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid var(--tk-border-strong);
  background: var(--tk-slate-pill-bg);
  color: var(--tk-text-soft);
  font-size: 12px;
  font-weight: 500;
  outline: none;
  cursor: pointer;
}
.jade-tasks-select:focus,
.jade-tasks-date-input:focus {
  border-color: var(--tk-accent);
}
.jade-tasks-select.has-prio-p0 {
  background: var(--tk-rose-bg);
  border-color: var(--tk-rose-border);
  color: var(--tk-rose-fg);
}
.jade-tasks-select.has-prio-p1 {
  background: var(--tk-amber-bg);
  border-color: var(--tk-amber-border);
  color: var(--tk-amber-fg);
}
.jade-tasks-select.has-due {
  background: var(--tk-accent-soft);
  border-color: var(--tk-accent-border);
  color: var(--tk-accent-text);
}
.jade-tasks-quick-submit {
  height: 32px;
  padding: 0 16px;
  border-radius: 8px;
  border: none;
  background: var(--tk-accent);
  color: var(--tk-accent-fg);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: background 120ms ease, opacity 120ms ease;
}
.jade-tasks-quick-submit:hover:not(:disabled) {
  background: var(--tk-accent-hover);
}
.jade-tasks-quick-submit:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

/* Banners */
.jade-tasks-dirty-guard {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 14px;
  border-radius: 10px;
  border: 1px solid var(--tk-amber-border);
  background: var(--tk-amber-bg);
  color: var(--tk-amber-fg);
  font-size: 12.5px;
  font-weight: 500;
}
.jade-tasks-error-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 14px;
  border-radius: 10px;
  border: 1px solid var(--tk-rose-border);
  background: var(--tk-rose-bg);
  color: var(--tk-rose-fg);
  font-size: 12.5px;
  font-weight: 500;
}
.jade-tasks-toast {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  border-radius: 10px;
  border: 1px solid var(--tk-emerald-border);
  background: var(--tk-emerald-bg);
  color: var(--tk-emerald-fg);
  font-size: 12.5px;
  font-weight: 500;
}

/* Filter Tabs + Search */
.jade-tasks-filter-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  border-bottom: 1px solid var(--tk-border);
  padding-bottom: 8px;
  flex-wrap: wrap;
}
.jade-tasks-tabs {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}
.jade-tasks-tab {
  position: relative;
  padding: 6px 13px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--tk-muted);
  font-size: 13.5px;
  font-weight: 500;
  cursor: pointer;
  transition: color 120ms ease, background 120ms ease;
}
.jade-tasks-tab:hover {
  color: var(--tk-text);
  background: var(--tk-slate-pill-bg);
}
.jade-tasks-tab.active {
  color: var(--tk-accent-text);
  background: var(--tk-accent-soft);
  font-weight: 600;
}
.jade-tasks-tab.active::after {
  content: '';
  position: absolute;
  left: 6px;
  right: 6px;
  bottom: -9px;
  height: 2px;
  border-radius: 2px;
  background: var(--tk-accent);
}
.jade-tasks-search-wrap {
  display: flex;
  align-items: center;
  gap: 7px;
  height: 34px;
  width: 240px;
  max-width: 100%;
  padding: 0 11px;
  border-radius: 8px;
  border: 1px solid var(--tk-border);
  background: var(--tk-input-bg);
}
.jade-tasks-search-wrap:focus-within {
  border-color: var(--tk-accent-border);
}
.jade-tasks-search-icon {
  color: var(--tk-muted);
  font-size: 13px;
  user-select: none;
}
.jade-tasks-search-input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  color: var(--tk-text);
  font-size: 13px;
}
.jade-tasks-search-input::placeholder {
  color: var(--tk-muted);
}

/* Task List & Cards */
.jade-tasks-list-wrap {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-height: 120px;
}
.jade-tasks-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 6px;
}
.jade-tasks-group-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 4px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--tk-muted);
}
.jade-tasks-group-title {
  color: var(--tk-text-soft);
  font-weight: 600;
}
.jade-tasks-group-path {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 11.5px;
  color: var(--tk-muted);
  margin-left: 8px;
  font-weight: 400;
}
.jade-task-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 13px 16px;
  border-radius: 12px;
  border: 1px solid var(--tk-border);
  background: var(--tk-surface);
  transition: border-color 120ms ease, background 120ms ease;
}
.jade-task-row:hover {
  border-color: var(--tk-border-strong);
  background: var(--tk-surface-hover);
}
.jade-task-row.is-dirty {
  border-color: var(--tk-amber-border);
}
.jade-task-main {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  flex: 1;
  flex-wrap: wrap;
}
.jade-task-check-btn {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 5px;
  border: 1.5px solid var(--tk-check-border);
  background: transparent;
  color: #ffffff;
  cursor: pointer;
  flex-shrink: 0;
  padding: 0;
  transition: background 120ms ease, border-color 120ms ease, opacity 120ms ease;
}
.jade-task-check-btn:hover:not(:disabled) {
  border-color: var(--tk-accent);
}
.jade-task-check-btn.is-checked {
  background: var(--tk-emerald-solid);
  border-color: var(--tk-emerald-solid);
  color: #ffffff;
}
.jade-task-check-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.jade-task-lock-dot {
  position: absolute;
  right: -5px;
  bottom: -5px;
  font-size: 10px;
  line-height: 1;
}
.jade-task-text {
  font-size: 14.5px;
  font-weight: 500;
  color: var(--tk-text);
  line-height: 1.45;
  word-break: break-word;
}
.jade-task-row.is-checked .jade-task-text {
  text-decoration: line-through;
  color: var(--tk-muted);
}
.jade-task-pills {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.jade-task-due,
.jade-task-due-overdue,
.jade-task-prio,
.jade-task-tag,
.jade-task-dirty-badge,
.jade-task-synced-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1.5;
  white-space: nowrap;
}
.jade-task-due {
  background: var(--tk-accent-soft);
  border: 1px solid var(--tk-accent-border);
  color: var(--tk-accent-text);
}
.jade-task-due-overdue {
  background: var(--tk-rose-bg);
  border: 1px solid var(--tk-rose-border);
  color: var(--tk-rose-fg);
}
.jade-task-prio-p0 {
  background: var(--tk-rose-bg);
  border: 1px solid var(--tk-rose-border);
  color: var(--tk-rose-fg);
}
.jade-task-prio-p1 {
  background: var(--tk-amber-bg);
  border: 1px solid var(--tk-amber-border);
  color: var(--tk-amber-fg);
}
.jade-task-prio-p2 {
  background: var(--tk-slate-pill-bg);
  border: 1px solid var(--tk-slate-pill-border);
  color: var(--tk-slate-pill-fg);
}
.jade-task-tag {
  background: var(--tk-tag-bg);
  border: 1px solid var(--tk-tag-border);
  color: var(--tk-tag-fg);
  font-weight: 500;
}
.jade-task-dirty-badge {
  background: var(--tk-amber-bg);
  border: 1px solid var(--tk-amber-border);
  color: var(--tk-amber-fg);
}
.jade-task-synced-badge {
  background: var(--tk-emerald-bg);
  border: 1px solid var(--tk-emerald-border);
  color: var(--tk-emerald-fg);
}
.jade-task-source-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  border-radius: 7px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--tk-muted);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  cursor: pointer;
  flex-shrink: 0;
  white-space: nowrap;
  transition: color 120ms ease, background 120ms ease, border-color 120ms ease;
}
.jade-task-source-btn:hover {
  color: var(--tk-accent-text);
  background: var(--tk-accent-soft);
  border-color: var(--tk-accent-border);
}
.jade-tasks-empty {
  padding: 42px 20px;
  text-align: center;
  border-radius: 12px;
  border: 1px dashed var(--tk-border-strong);
  color: var(--tk-muted);
  font-size: 13.5px;
}
`
  document.head.appendChild(st)
}

class AutoTasksEngine {
  private data: TasksQueryResponse | null = null
  private loading = false
  private querySeq = 0
  private activeTab: TasksFilterTab = 'all'
  private searchQuery = ''
  private quickText = ''
  private quickDueMode: QuickDueMode = ''
  private quickDueCustom = ''
  private quickPriority = ''
  private adding = false
  private togglingKey = ''
  private lastSyncedKey = ''
  private dirtyGuardMsg = ''
  private errorMsg = ''
  private toastMsg = ''

  private getStore(): any {
    return (globalThis as any).__autoJadeStore
  }

  private getApp(): any {
    return (globalThis as any).__autoJadeApp
  }

  private getDirtyPathSet(): Set<string> {
    const out = new Set<string>()
    const st = this.getStore()
    const tabs = unrefVal<any[]>(st?.tabs) ?? []
    for (const t of tabs) {
      if (t && Boolean(t.dirty) && t.path) {
        out.add(normPath(String(t.path)))
      }
    }
    return out
  }

  public onOpenOrRefresh(justOpened: boolean): void {
    ensureStyles()
    if (justOpened) {
      this.dirtyGuardMsg = ''
      this.errorMsg = ''
      this.toastMsg = ''
      void this.refresh()
    } else {
      const host = document.querySelector('.jade-tasks-host') as HTMLElement | null
      if (host) {
        if (!this.data && !this.loading) {
          void this.refresh()
        } else {
          this.render(host)
        }
      }
    }
  }

  public async refresh(): Promise<void> {
    const mySeq = ++this.querySeq
    this.loading = true
    this.errorMsg = ''
    this.rerenderIfMounted()
    try {
      const resp = (await apiGetJson('/api/tasks_query')) as TasksQueryResponse
      if (mySeq !== this.querySeq) return
      if (!resp || resp.ok === false) {
        this.errorMsg = resp?.error || '任务扫描失败'
      } else {
        this.data = resp
      }
    } catch (err: any) {
      if (mySeq !== this.querySeq) return
      this.errorMsg = String(err?.message ?? err ?? '读取工作区任务失败')
    } finally {
      if (mySeq === this.querySeq) {
        this.loading = false
        this.rerenderIfMounted()
      }
    }
  }

  private resolveQuickDueValue(): string {
    const today = this.data?.today || ''
    if (this.quickDueMode === 'today') return today
    if (this.quickDueMode === 'tomorrow') return today ? addDaysYmd(today, 1) : ''
    if (this.quickDueMode === 'custom') return this.quickDueCustom.trim()
    return ''
  }

  public async submitQuickAdd(): Promise<void> {
    if (this.adding || this.loading) return
    const text = this.quickText.trim()
    if (!text) {
      this.errorMsg = '请输入待办任务内容'
      this.rerenderIfMounted()
      return
    }
    const due = this.resolveQuickDueValue()
    if (this.quickDueMode === 'custom' && !due) {
      this.errorMsg = '请选择有效的自定义截止日期'
      this.rerenderIfMounted()
      return
    }

    // Dirty-tab guard on today's daily note BEFORE calling backend!
    const dirtySet = this.getDirtyPathSet()
    const today = this.data?.today || ''
    const dailyPath = normPath(this.data?.daily_path || (today ? `daily/${today}.ad` : ''))
    const altAd = today ? `daily/${today}.ad` : ''
    const altMd = today ? `daily/${today}.md` : ''
    const dirtyTarget = [dailyPath, altAd, altMd].find((p) => p && dirtySet.has(p))
    if (dirtyTarget) {
      this.dirtyGuardMsg = `今日笔记（${dirtyTarget}）在编辑器中有未保存修改，已拒绝写回，请先保存后再快速收集。`
      this.errorMsg = ''
      this.toastMsg = ''
      this.rerenderIfMounted()
      return
    }

    this.adding = true
    this.dirtyGuardMsg = ''
    this.errorMsg = ''
    this.toastMsg = ''
    this.rerenderIfMounted()
    try {
      const resp = (await apiPostJson('/api/task_quick_add', {
        text,
        due,
        priority: this.quickPriority,
        date_override: '',
      })) as TaskQuickAddResponse
      if (!resp || resp.ok === false) {
        this.errorMsg = resp?.error || '快速收集待办失败'
      } else {
        this.quickText = ''
        this.toastMsg = `已收集至 ${resp.path}：${resp.task_line}`
        const st = this.getStore()
        const app = this.getApp()
        if (resp.path && resp.content !== undefined && resp.expected_version) {
          st?.BaseSyncCleanTab?.(resp.path, String(resp.content), String(resp.expected_version))
        }
        try {
          app?.TreeRefresh?.()
          app?.NamesRefresh?.()
          app?.LinksRefresh?.()
        } catch {}
        await this.refresh()
      }
    } catch (err: any) {
      this.errorMsg = String(err?.message ?? err ?? '快速收集请求异常')
    } finally {
      this.adding = false
      this.rerenderIfMounted()
    }
  }

  public async toggleTask(task: TaskItem): Promise<void> {
    if (this.loading || this.togglingKey) return
    const np = normPath(task.path)
    const dirtySet = this.getDirtyPathSet()
    if (dirtySet.has(np)) {
      this.dirtyGuardMsg = `文档（${task.path}）有未保存修改，已拒绝 1 字节写回，请先保存后再勾选。`
      this.rerenderIfMounted()
      return
    }

    const rowKey = `${np}:${task.marker_byte_offset}`
    this.togglingKey = rowKey
    this.dirtyGuardMsg = ''
    this.errorMsg = ''
    this.toastMsg = ''
    this.rerenderIfMounted()
    try {
      const resp = (await apiPostJson('/api/task_toggle', {
        path: task.path,
        expected_version: task.expected_version,
        marker_byte_offset: task.marker_byte_offset,
        expected_checked: task.checked,
      })) as TaskToggleResponse
      if (!resp || resp.ok === false) {
        this.errorMsg = resp?.error || '1 字节勾选写回失败，请刷新重试'
      } else {
        this.lastSyncedKey = rowKey
        this.toastMsg = `已同步 1 字节 · ${baseNameOf(task.path)}:${task.line}`
        const st = this.getStore()
        if (resp.path && resp.content !== undefined && resp.expected_version) {
          st?.BaseSyncCleanTab?.(resp.path, String(resp.content), String(resp.expected_version))
        }
        await this.refresh()
      }
    } catch (err: any) {
      this.errorMsg = String(err?.message ?? err ?? '勾选请求异常')
    } finally {
      this.togglingKey = ''
      this.rerenderIfMounted()
    }
  }

  public openDocAtLine(path: string, line1: number, markerOffset?: number): void {
    const app = this.getApp()
    const st = this.getStore()
    if (!path || !app) return
    app.ActTasksOpenDoc?.(path)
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
      const range = computeLineUtf16Range(activeBody, line1, markerOffset)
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

  private getFilteredTasks(): TaskItem[] {
    const all = this.data?.tasks ?? []
    const today = this.data?.today ?? ''
    const q = this.searchQuery.trim().toLowerCase()

    const filtered = all.filter((t) => {
      if (this.activeTab === 'done') {
        if (!t.checked) return false
      } else {
        if (t.checked) return false
        if (this.activeTab === 'today' && t.due !== today) return false
        if (this.activeTab === 'overdue' && !(t.due && today && t.due < today)) return false
        if (this.activeTab === 'high' && t.priority !== 'P0') return false
      }
      if (q) {
        const hay = [
          t.text,
          t.title,
          t.path,
          t.folder,
          t.due,
          t.priority,
          ...(t.tags ?? []).map((x) => `#${x}`),
        ]
          .join(' ')
          .toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })

    const prioRank = (p: string): number => (p === 'P0' ? 0 : p === 'P1' ? 1 : p === 'P2' ? 2 : 3)
    return filtered.slice().sort((a, b) => {
      if (this.activeTab === 'grouped') {
        if (a.path !== b.path) return a.path.localeCompare(b.path)
        return a.line - b.line
      }
      // Overdue first, then due ascending, then priority P0 > P1 > P2, then path & line
      const aOver = !a.checked && a.due && today && a.due < today ? 0 : 1
      const bOver = !b.checked && b.due && today && b.due < today ? 0 : 1
      if (aOver !== bOver) return aOver - bOver
      const aDue = a.due || '9999-99-99'
      const bDue = b.due || '9999-99-99'
      if (aDue !== bDue) return aDue.localeCompare(bDue)
      const pa = prioRank(a.priority)
      const pb = prioRank(b.priority)
      if (pa !== pb) return pa - pb
      if (a.path !== b.path) return a.path.localeCompare(b.path)
      return a.line - b.line
    })
  }

  private renderTaskRow(task: TaskItem, today: string, dirtySet: Set<string>): string {
    const np = normPath(task.path)
    const isDirty = dirtySet.has(np)
    const rowKey = `${np}:${task.marker_byte_offset}`
    const isToggling = this.togglingKey === rowKey
    const isJustSynced = this.lastSyncedKey === rowKey && !isDirty
    const isOverdue = !task.checked && Boolean(task.due) && Boolean(today) && task.due < today
    const displayText = formatTaskDisplayText(task)

    const pills: string[] = []
    if (isDirty) {
      pills.push(`<span class="jade-task-dirty-badge">🔒 文档有未保存修改 · 请先保存</span>`)
    } else {
      if (task.due) {
        if (isOverdue) {
          pills.push(`<span class="jade-task-due-overdue">已逾期 ${escapeHtml(task.due)}</span>`)
        } else {
          pills.push(`<span class="jade-task-due">📅 ${escapeHtml(task.due)}</span>`)
        }
      }
      if (task.priority) {
        const pCls =
          task.priority === 'P0'
            ? 'jade-task-prio-p0'
            : task.priority === 'P1'
              ? 'jade-task-prio-p1'
              : 'jade-task-prio-p2'
        pills.push(`<span class="jade-task-prio ${pCls}">${escapeHtml(task.priority)}</span>`)
      }
      for (const tg of task.tags ?? []) {
        pills.push(`<span class="jade-task-tag">#${escapeHtml(tg)}</span>`)
      }
      if (isJustSynced) {
        pills.push(`<span class="jade-task-synced-badge">已同步 1 字节</span>`)
      }
    }

    const checkIcon = task.checked
      ? `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3.5 8.5L6.5 11.5L12.5 4.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`
      : ''
    const lockDot = isDirty ? `<span class="jade-task-lock-dot" aria-hidden="true">🔒</span>` : ''

    return `
      <div class="jade-task-row${task.checked ? ' is-checked' : ''}${isDirty ? ' is-dirty' : ''}"
           data-path="${escapeHtml(task.path)}"
           data-line="${task.line}"
           data-offset="${task.marker_byte_offset}"
           data-checked="${task.checked ? 'true' : 'false'}"
           data-dirty="${isDirty ? 'true' : 'false'}">
        <div class="jade-task-main">
          <button type="button"
                  class="jade-task-check-btn${task.checked ? ' is-checked' : ''}"
                  data-toggle-path="${escapeHtml(task.path)}"
                  data-toggle-offset="${task.marker_byte_offset}"
                  aria-label="${task.checked ? '标记为未完成' : '标记为已完成'}"
                  aria-checked="${task.checked ? 'true' : 'false'}"
                  role="checkbox"
                  ${isDirty || isToggling || this.loading ? 'disabled' : ''}>
            ${checkIcon}${lockDot}
          </button>
          <span class="jade-task-text">${escapeHtml(displayText)}</span>
          ${pills.length > 0 ? `<span class="jade-task-pills">${pills.join('')}</span>` : ''}
        </div>
        <button type="button"
                class="jade-task-source-btn"
                data-open-path="${escapeHtml(task.path)}"
                data-open-line="${task.line}"
                data-marker-offset="${task.marker_byte_offset}"
                title="跳转到 ${escapeHtml(task.path)} 第 ${task.line} 行">
          <span>${escapeHtml(baseNameOf(task.path))}:${task.line}</span>
          <span aria-hidden="true">↗</span>
        </button>
      </div>
    `
  }

  private renderListHtml(): string {
    if (this.loading && !this.data) {
      return `<div class="jade-tasks-empty jade-tasks-loading">正在只读扫描工作区待办任务…</div>`
    }
    const today = this.data?.today ?? ''
    const dirtySet = this.getDirtyPathSet()
    const rows = this.getFilteredTasks()
    if (rows.length === 0) {
      const msg =
        this.searchQuery.trim() !== ''
          ? '没有匹配当前搜索条件的任务'
          : this.activeTab === 'done'
            ? '暂无已完成任务'
            : this.activeTab === 'overdue'
              ? '太棒了，当前没有已逾期任务'
              : this.activeTab === 'today'
                ? '今日暂无到期任务'
                : this.activeTab === 'high'
                  ? '当前没有高优先级（P0）待办'
                  : '工作区暂无待办任务，可在上方输入框快速收集至今日笔记'
      return `<div class="jade-tasks-empty">${escapeHtml(msg)}</div>`
    }

    if (this.activeTab === 'grouped') {
      const groups = new Map<string, { title: string; path: string; items: TaskItem[] }>()
      for (const t of rows) {
        const key = normPath(t.path)
        let g = groups.get(key)
        if (!g) {
          g = { title: t.title || baseNameOf(t.path), path: t.path, items: [] }
          groups.set(key, g)
        }
        g.items.push(t)
      }
      return Array.from(groups.values())
        .map(
          (g) => `
            <div class="jade-tasks-group" data-group-path="${escapeHtml(g.path)}">
              <div class="jade-tasks-group-head">
                <div>
                  <span class="jade-tasks-group-title">${escapeHtml(g.title)}</span>
                  <span class="jade-tasks-group-path">${escapeHtml(g.path)}</span>
                </div>
                <span>${g.items.length} 项待办</span>
              </div>
              ${g.items.map((t) => this.renderTaskRow(t, today, dirtySet)).join('')}
            </div>
          `,
        )
        .join('')
    }

    return rows.map((t) => this.renderTaskRow(t, today, dirtySet)).join('')
  }

  private bindListEvents(container: HTMLElement): void {
    const taskMap = new Map<string, TaskItem>()
    for (const t of this.data?.tasks ?? []) {
      taskMap.set(`${normPath(t.path)}:${t.marker_byte_offset}`, t)
    }

    container.querySelectorAll('.jade-task-check-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const el = btn as HTMLButtonElement
        if (el.disabled) return
        const p = normPath(el.dataset.togglePath ?? '')
        const off = Number(el.dataset.toggleOffset ?? '-1')
        const task = taskMap.get(`${p}:${off}`)
        if (task) void this.toggleTask(task)
      })
    })

    container.querySelectorAll('.jade-task-source-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const el = btn as HTMLElement
        const p = el.dataset.openPath ?? ''
        const ln = Number(el.dataset.openLine ?? '1') || 1
        const off = el.dataset.markerOffset !== undefined ? Number(el.dataset.markerOffset) : undefined
        if (p) this.openDocAtLine(p, ln, off)
      })
    })
  }

  private rerenderListOnly(host: HTMLElement): void {
    const listWrap = host.querySelector('.jade-tasks-list-wrap') as HTMLElement | null
    if (!listWrap) {
      this.render(host)
      return
    }
    listWrap.innerHTML = this.renderListHtml()
    this.bindListEvents(listWrap)
  }

  private rerenderIfMounted(): void {
    const host = document.querySelector('.jade-tasks-host') as HTMLElement | null
    if (host) this.render(host)
  }

  private render(host: HTMLElement): void {
    const total = this.data?.total ?? 0
    const openCount = this.data?.open_count ?? 0
    const doneCount = this.data?.done_count ?? 0
    const todayCount = this.data?.today_count ?? 0
    const overdueCount = this.data?.overdue_count ?? 0
    const rate = total > 0 ? Math.round((doneCount / total) * 100) : 0
    const dailyPath = this.data?.daily_path || (this.data?.today ? `daily/${this.data.today}.ad` : 'daily/today.ad')

    const tabs: Array<{ id: TasksFilterTab; label: string }> = [
      { id: 'all', label: '全部待办' },
      { id: 'today', label: '今日到期' },
      { id: 'overdue', label: '已逾期' },
      { id: 'high', label: '高优先级' },
      { id: 'grouped', label: '按文档分组' },
      { id: 'done', label: '已完成' },
    ]

    const prioCls =
      this.quickPriority === 'P0'
        ? ' has-prio-p0'
        : this.quickPriority === 'P1'
          ? ' has-prio-p1'
          : ''
    const dueCls = this.quickDueMode !== '' ? ' has-due' : ''

    host.innerHTML = `
      <div class="jade-tasks-shell">
        <div class="jade-tasks-inner">
          <div class="jade-tasks-header">
            <div class="jade-tasks-title-group">
              <h1 class="jade-tasks-title">AutoTasks 全局待办任务</h1>
              <span class="jade-tasks-lossless-badge">1 字节无损写回 · 零锁定纯文本</span>
            </div>
            <div class="jade-tasks-header-right">
              <span class="jade-tasks-kpi jade-tasks-kpi-open">待办 ${openCount}</span>
              <span class="jade-tasks-kpi jade-tasks-kpi-today">今日到期 ${todayCount}</span>
              <span class="jade-tasks-kpi jade-tasks-kpi-overdue">已逾期 ${overdueCount}</span>
              <span class="jade-tasks-kpi jade-tasks-kpi-rate">完成率 ${rate}%</span>
              <button type="button" class="jade-tasks-close-btn" title="关闭 (Esc)" aria-label="关闭 AutoTasks">×</button>
            </div>
          </div>

          <div class="jade-tasks-quick-add">
            <span class="jade-tasks-quick-plus" aria-hidden="true">+</span>
            <input type="text"
                   class="jade-tasks-quick-input"
                   placeholder="快速收集待办至今日笔记 ${escapeHtml(dailyPath)}..."
                   value="${escapeHtml(this.quickText)}" />
            <div class="jade-tasks-quick-controls">
              <select class="jade-tasks-select jade-tasks-quick-due${dueCls}" aria-label="截止日期">
                <option value=""${this.quickDueMode === '' ? ' selected' : ''}>📅 无截止</option>
                <option value="today"${this.quickDueMode === 'today' ? ' selected' : ''}>📅 今天</option>
                <option value="tomorrow"${this.quickDueMode === 'tomorrow' ? ' selected' : ''}>📅 明天</option>
                <option value="custom"${this.quickDueMode === 'custom' ? ' selected' : ''}>📅 自定义日期</option>
              </select>
              ${
                this.quickDueMode === 'custom'
                  ? `<input type="date" class="jade-tasks-date-input jade-tasks-quick-due-custom" value="${escapeHtml(this.quickDueCustom)}" aria-label="自定义截止日期" />`
                  : ''
              }
              <select class="jade-tasks-select jade-tasks-quick-prio${prioCls}" aria-label="优先级">
                <option value=""${this.quickPriority === '' ? ' selected' : ''}>无优先级</option>
                <option value="P0"${this.quickPriority === 'P0' ? ' selected' : ''}>P0</option>
                <option value="P1"${this.quickPriority === 'P1' ? ' selected' : ''}>P1</option>
                <option value="P2"${this.quickPriority === 'P2' ? ' selected' : ''}>P2</option>
              </select>
              <button type="button" class="jade-tasks-quick-submit"${this.adding || this.loading ? ' disabled' : ''}>${
                this.adding ? '添加中…' : '添加'
              }</button>
            </div>
          </div>

          ${this.dirtyGuardMsg ? `<div class="jade-tasks-dirty-guard">⚠ ${escapeHtml(this.dirtyGuardMsg)}</div>` : ''}
          ${this.errorMsg ? `<div class="jade-tasks-error-banner">⚠ ${escapeHtml(this.errorMsg)}</div>` : ''}
          ${this.toastMsg && !this.dirtyGuardMsg && !this.errorMsg ? `<div class="jade-tasks-toast">✓ ${escapeHtml(this.toastMsg)}</div>` : ''}

          <div class="jade-tasks-filter-bar">
            <div class="jade-tasks-tabs" role="tablist">
              ${tabs
                .map(
                  (tab) => `
                    <button type="button"
                            role="tab"
                            class="jade-tasks-tab${this.activeTab === tab.id ? ' active' : ''}"
                            data-tab="${tab.id}"
                            aria-selected="${this.activeTab === tab.id ? 'true' : 'false'}">
                      ${escapeHtml(tab.label)}
                    </button>
                  `,
                )
                .join('')}
            </div>
            <div class="jade-tasks-search-wrap">
              <span class="jade-tasks-search-icon" aria-hidden="true">🔍</span>
              <input type="text"
                     class="jade-tasks-search-input"
                     placeholder="搜索任务..."
                     value="${escapeHtml(this.searchQuery)}" />
            </div>
          </div>

          <div class="jade-tasks-list-wrap" data-tab="${this.activeTab}" data-loading="${this.loading ? 'true' : 'false'}">
            ${this.renderListHtml()}
          </div>
        </div>
      </div>
    `

    this.bindEvents(host)
  }

  private bindEvents(host: HTMLElement): void {
    host.querySelector('.jade-tasks-close-btn')?.addEventListener('click', () => {
      this.getStore()?.TasksClose?.()
    })

    const quickInp = host.querySelector('.jade-tasks-quick-input') as HTMLInputElement | null
    quickInp?.addEventListener('input', () => {
      this.quickText = quickInp.value
    })
    quickInp?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        void this.submitQuickAdd()
      }
    })

    const dueSel = host.querySelector('.jade-tasks-quick-due') as HTMLSelectElement | null
    dueSel?.addEventListener('change', () => {
      const v = dueSel.value
      this.quickDueMode = v === 'today' || v === 'tomorrow' || v === 'custom' ? v : ''
      this.rerenderIfMounted()
    })

    const dueCustom = host.querySelector('.jade-tasks-quick-due-custom') as HTMLInputElement | null
    dueCustom?.addEventListener('input', () => {
      this.quickDueCustom = dueCustom.value
    })

    const prioSel = host.querySelector('.jade-tasks-quick-prio') as HTMLSelectElement | null
    prioSel?.addEventListener('change', () => {
      const v = prioSel.value
      this.quickPriority = v === 'P0' || v === 'P1' || v === 'P2' ? v : ''
      this.rerenderIfMounted()
    })

    host.querySelector('.jade-tasks-quick-submit')?.addEventListener('click', () => {
      void this.submitQuickAdd()
    })

    host.querySelectorAll('.jade-tasks-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.tab as TasksFilterTab
        if (id && id !== this.activeTab) {
          this.activeTab = id
          this.rerenderIfMounted()
        }
      })
    })

    const searchInp = host.querySelector('.jade-tasks-search-input') as HTMLInputElement | null
    searchInp?.addEventListener('input', () => {
      this.searchQuery = searchInp.value
      this.rerenderListOnly(host)
    })

    const listWrap = host.querySelector('.jade-tasks-list-wrap') as HTMLElement | null
    if (listWrap) {
      this.bindListEvents(listWrap)
    }
  }
}

export function installAutoTasksBridge(): void {
  const g = globalThis as any
  if (!g.__autoJadeTasksEngine) {
    g.__autoJadeTasksEngine = new AutoTasksEngine()
  }
}
