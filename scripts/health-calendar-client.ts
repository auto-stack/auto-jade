// health-calendar-client.ts — PLAN-067 Knowledge Network Self-Healing Center Client Engine
//
// Drives three integrated surfaces:
//   1. Unlinked Mentions (.jade-unlinked-mentions) inside Right Sidebar Backlinks tab:
//      - Calls POST /api/unlinked_mentions (read-only exact UTF-8 byte spans)
//      - Dirty-tab guard: refuses writeback with amber .jade-mention-dirty-guard banner when
//        source doc is open & dirty in EditorStore.tabs (ZERO disk writes)
//      - Atomic link conversion via POST /api/link_mention + BaseSyncCleanTab sync + live
//        Backlinks & Unlinked Mentions refresh
//   2. Periodic Calendar & Weekly Note Popover (.jade-calendar-popover -> .jade-calendar-host):
//      - Calls GET /api/calendar_overview (read-only) to mark dates with emerald dots
//      - Click any date -> POST /api/periodic_note { kind: "daily", key: "YYYY-MM-DD" }
//      - Click "本周复盘 (YYYY-Www)" -> POST /api/periodic_note { kind: "weekly", key: "YYYY-Www" }
//   3. Vault Health Dashboard (.jade-health-overlay -> .jade-health-host):
//      - Calls GET /api/vault_health (read-only)
//      - Renders score ring, 4 KPI cards, filter pills, and actionable rows:
//        broken links -> CreateConfirm safe page creation, orphans -> open doc,
//        missing meta -> AutoBase / open doc, ambiguous names -> clickable path pills.

export interface UnlinkedMentionItem {
  path: string
  title: string
  expected_version: string
  line: number
  byte_start: number
  byte_end: number
  matched_text: string
  target_stem: string
  is_alias: boolean
  snippet: string
}

export interface CalendarDateItem {
  date: string
  path: string
  fmt: string
}

export interface CalendarWeekItem {
  week: string
  path: string
  fmt: string
}

export interface CalendarOverviewData {
  ok: boolean
  today: string
  current_week: string
  daily_dates: CalendarDateItem[]
  weekly_notes: CalendarWeekItem[]
}

export interface BrokenLinkItem {
  target: string
  refs: Array<{ path: string; title: string }>
}

export interface OrphanDocItem {
  path: string
  title: string
  fmt: string
  suggested_path?: string
  suggested_title?: string
}

export interface MissingMetaItem {
  path: string
  title: string
  fmt: string
  missing_frontmatter: boolean
  missing_tags: boolean
}

export interface AmbiguousNameItem {
  stem: string
  paths: string[]
}

export interface VaultHealthData {
  ok: boolean
  total_docs: number
  health_score: number
  broken_links: BrokenLinkItem[]
  orphan_docs: OrphanDocItem[]
  missing_meta_docs: MissingMetaItem[]
  ambiguous_names: AmbiguousNameItem[]
}

type HealthFilter = 'all' | 'broken' | 'orphans' | 'missing_meta' | 'ambiguous'

const STYLE_ID = 'jade-health-cal-styles'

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

function highlightMatchInSnippet(snippet: string, matchText: string): string {
  const src = String(snippet ?? '')
  const needle = String(matchText ?? '')
  if (!needle) return escapeHtml(src)
  const idx = src.indexOf(needle)
  if (idx < 0) return escapeHtml(src)
  const before = escapeHtml(src.slice(0, idx))
  const hit = escapeHtml(src.slice(idx, idx + needle.length))
  const after = escapeHtml(src.slice(idx + needle.length))
  return `${before}<mark class="jade-mention-hl">${hit}</mark>${after}`
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`
}

function daysInMonth(year: number, month1: number): number {
  return new Date(year, month1, 0).getDate()
}

function firstWeekdayIso(year: number, month1: number): number {
  const d = new Date(year, month1 - 1, 1).getDay()
  return d === 0 ? 7 : d
}

function ensureStyles(): void {
  if (typeof document === 'undefined') return
  if (document.getElementById(STYLE_ID)) return
  const st = document.createElement('style')
  st.id = STYLE_ID
  st.textContent = `
/* ==== PLAN-067 Light & Dark Tokens ==== */
.jade-unlinked-mentions,
.jade-calendar-popover,
.jade-health-overlay {
  --jh-bg: #f8fafc;
  --jh-surface: #ffffff;
  --jh-surface-2: #f1f5f9;
  --jh-surface-hover: #eef2ff;
  --jh-border: #e2e8f0;
  --jh-border-strong: #cbd5e1;
  --jh-text: #0f172a;
  --jh-text-soft: #334155;
  --jh-muted: #64748b;
  --jh-accent: #4f46e5;
  --jh-accent-hover: #4338ca;
  --jh-accent-soft: rgba(79, 70, 229, 0.12);
  --jh-accent-border: rgba(79, 70, 229, 0.42);
  --jh-emerald: #059669;
  --jh-emerald-soft: rgba(5, 150, 105, 0.12);
  --jh-amber: #d97706;
  --jh-amber-bg: #fffbeb;
  --jh-amber-fg: #92400e;
  --jh-amber-border: #f59e0b;
  --jh-hl-bg: rgba(245, 158, 11, 0.22);
  --jh-hl-fg: #92400e;
  --jh-rose: #dc2626;
  --jh-ring-track: #e2e8f0;
  --jh-shadow: 0 1px 3px rgba(15, 23, 42, 0.06);
}
.dark .jade-unlinked-mentions,
.dark .jade-calendar-popover,
.dark .jade-health-overlay {
  --jh-bg: #12141c;
  --jh-surface: #181b26;
  --jh-surface-2: #1f2333;
  --jh-surface-hover: rgba(99, 102, 241, 0.14);
  --jh-border: #2a3044;
  --jh-border-strong: #39425c;
  --jh-text: #f1f5f9;
  --jh-text-soft: #cbd5e1;
  --jh-muted: #94a3b8;
  --jh-accent: #6366f1;
  --jh-accent-hover: #4f46e5;
  --jh-accent-soft: rgba(99, 102, 241, 0.22);
  --jh-accent-border: rgba(129, 140, 248, 0.48);
  --jh-emerald: #10b981;
  --jh-emerald-soft: rgba(16, 185, 129, 0.16);
  --jh-amber: #f59e0b;
  --jh-amber-bg: rgba(245, 158, 11, 0.14);
  --jh-amber-fg: #fde68a;
  --jh-amber-border: rgba(245, 158, 11, 0.55);
  --jh-hl-bg: rgba(245, 158, 11, 0.24);
  --jh-hl-fg: #fcd34d;
  --jh-rose: #f43f5e;
  --jh-ring-track: #262c40;
  --jh-shadow: 0 4px 16px rgba(0, 0, 0, 0.35);
}

/* ==== 1. Unlinked Mentions (Right Sidebar Backlinks Tab) ==== */
.jade-um-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 4px 10px 6px;
  user-select: none;
}
.jade-um-toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  background: transparent;
  border: none;
  padding: 2px 4px;
  border-radius: 5px;
  color: var(--jh-text-soft);
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
}
.jade-um-toggle:hover {
  color: var(--jh-text);
  background: var(--jh-surface-2);
}
.jade-um-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 16px;
  padding: 0 5px;
  border-radius: 999px;
  background: var(--jh-accent-soft);
  color: var(--jh-accent);
  font-size: 10px;
  font-weight: 700;
}
.jade-um-refresh {
  background: transparent;
  border: 1px solid var(--jh-border);
  border-radius: 5px;
  color: var(--jh-muted);
  font-size: 11px;
  height: 22px;
  padding: 0 7px;
  cursor: pointer;
}
.jade-um-refresh:hover {
  color: var(--jh-text);
  background: var(--jh-surface-2);
}
.jade-mention-dirty-guard {
  margin: 4px 10px 6px;
  padding: 7px 9px;
  border-radius: 7px;
  border: 1px solid var(--jh-amber-border);
  background: var(--jh-amber-bg);
  color: var(--jh-amber-fg);
  font-size: 11px;
  line-height: 1.45;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 6px;
}
.jade-mention-toast {
  margin: 4px 10px 6px;
  padding: 6px 9px;
  border-radius: 7px;
  border: 1px solid rgba(16, 185, 129, 0.45);
  background: var(--jh-emerald-soft);
  color: var(--jh-emerald);
  font-size: 11px;
  font-weight: 500;
}
.jade-um-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 2px 10px 10px;
}
.jade-um-empty {
  font-size: 11px;
  color: var(--jh-muted);
  padding: 4px 12px 10px;
}
.jade-mention-card {
  border-radius: 9px;
  border: 1px solid var(--jh-border);
  background: var(--jh-surface);
  padding: 9px 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  box-shadow: var(--jh-shadow);
  transition: border-color 140ms ease, box-shadow 140ms ease;
}
.jade-mention-card:hover {
  border-color: var(--jh-accent-border);
}
.jade-mention-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.jade-mention-doc-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  background: transparent;
  border: none;
  padding: 0;
  color: var(--jh-text);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  text-align: left;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.jade-mention-doc-btn:hover {
  color: var(--jh-accent);
  text-decoration: underline;
}
.jade-mention-meta {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}
.jade-mention-line {
  font-size: 10px;
  color: var(--jh-muted);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.jade-mention-alias-badge {
  font-size: 10px;
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--jh-accent-soft);
  color: var(--jh-accent);
  font-weight: 600;
}
.jade-mention-snippet {
  font-size: 11.5px;
  line-height: 1.5;
  color: var(--jh-text-soft);
  word-break: break-word;
}
.jade-mention-hl {
  background: var(--jh-hl-bg);
  color: var(--jh-hl-fg);
  padding: 0 3px;
  border-radius: 3px;
  font-weight: 600;
}
.jade-mention-actions {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  margin-top: 2px;
}
.jade-link-mention-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 10px;
  border-radius: 6px;
  border: none;
  background: var(--jh-accent);
  color: #ffffff;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 120ms ease, transform 80ms ease;
}
.jade-link-mention-btn:hover {
  background: var(--jh-accent-hover);
}
.jade-link-mention-btn:disabled {
  opacity: 0.6;
  cursor: wait;
}

/* ==== 2. Periodic Calendar Popover ==== */
.jade-cal-root {
  background: var(--jh-surface);
  color: var(--jh-text);
  padding: 14px 14px 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.jade-cal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.jade-cal-month-title {
  font-size: 14px;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: var(--jh-text);
}
.jade-cal-nav {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.jade-cal-nav-btn {
  height: 24px;
  min-width: 24px;
  padding: 0 6px;
  border-radius: 6px;
  border: 1px solid var(--jh-border);
  background: var(--jh-surface-2);
  color: var(--jh-text-soft);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.jade-cal-nav-btn:hover {
  color: var(--jh-text);
  border-color: var(--jh-accent-border);
}
.jade-cal-weekdays {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 2px;
  text-align: center;
  font-size: 11px;
  font-weight: 600;
  color: var(--jh-muted);
  padding: 2px 0;
}
.jade-cal-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 3px;
}
.jade-cal-cell-empty {
  height: 34px;
}
.jade-cal-day {
  position: relative;
  height: 34px;
  border-radius: 7px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--jh-text);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  transition: background-color 110ms ease, border-color 110ms ease;
}
.jade-cal-day:hover {
  background: var(--jh-surface-hover);
  border-color: var(--jh-accent-border);
}
.jade-cal-day.jade-cal-today {
  background: var(--jh-accent);
  color: #ffffff;
  font-weight: 700;
  box-shadow: 0 2px 8px rgba(99, 102, 241, 0.35);
}
.jade-cal-day.jade-cal-today .jade-cal-dot {
  background: #a7f3d0;
}
.jade-cal-dot {
  width: 5px;
  height: 5px;
  border-radius: 999px;
  background: var(--jh-emerald);
}
.jade-cal-weekly-btn {
  width: 100%;
  height: 34px;
  border-radius: 8px;
  border: 1px solid var(--jh-accent-border);
  background: var(--jh-accent-soft);
  color: var(--jh-accent);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  transition: background-color 120ms ease, color 120ms ease;
}
.dark .jade-cal-weekly-btn {
  color: #c7d2fe;
}
.jade-cal-weekly-btn:hover {
  background: var(--jh-accent);
  color: #ffffff;
}
.jade-cal-footer-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  color: var(--jh-muted);
  border-top: 1px solid var(--jh-border);
  padding-top: 8px;
}
.jade-cal-error {
  font-size: 11px;
  color: var(--jh-rose);
  padding: 4px 8px;
  border-radius: 6px;
  background: rgba(244, 63, 94, 0.12);
}

/* ==== 3. Vault Health Dashboard Overlay ==== */
.jade-health-root {
  display: flex;
  flex-direction: column;
  flex: 1 1 0%;
  min-height: 0;
  width: 100%;
  background: var(--jh-bg);
  color: var(--jh-text);
  overflow-y: auto;
}
.jade-health-container {
  width: 100%;
  max-width: 980px;
  margin: 0 auto;
  padding: 24px 28px 36px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.jade-health-hero {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  padding: 20px 24px;
  border-radius: 14px;
  border: 1px solid var(--jh-border);
  background: var(--jh-surface);
  box-shadow: var(--jh-shadow);
}
.jade-health-hero-left {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
.jade-health-title-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.jade-health-title {
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--jh-text);
  margin: 0;
}
.jade-health-ro-pill {
  font-size: 11px;
  font-weight: 600;
  padding: 2px 9px;
  border-radius: 999px;
  border: 1px solid rgba(16, 185, 129, 0.35);
  background: var(--jh-emerald-soft);
  color: var(--jh-emerald);
}
.jade-health-subtitle {
  font-size: 13px;
  color: var(--jh-muted);
  margin: 0;
}
.jade-health-hero-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
}
.jade-health-btn-ghost {
  height: 28px;
  padding: 0 10px;
  border-radius: 7px;
  border: 1px solid var(--jh-border);
  background: var(--jh-surface-2);
  color: var(--jh-text-soft);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.jade-health-btn-ghost:hover {
  color: var(--jh-text);
  border-color: var(--jh-accent-border);
}
.jade-health-score-ring {
  position: relative;
  width: 82px;
  height: 82px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}
.jade-health-score-ring svg {
  transform: rotate(-90deg);
  width: 82px;
  height: 82px;
}
.jade-health-score-inner {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  line-height: 1.1;
}
.jade-health-score-num {
  font-size: 18px;
  font-weight: 800;
  color: var(--jh-text);
}
.jade-health-score-label {
  font-size: 10px;
  color: var(--jh-muted);
  margin-top: 2px;
}
.jade-health-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}
@media (max-width: 760px) {
  .jade-health-stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
.jade-health-stat-card {
  border-radius: 12px;
  border: 1px solid var(--jh-border);
  background: var(--jh-surface);
  padding: 14px 16px;
  text-align: left;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 6px;
  box-shadow: var(--jh-shadow);
  transition: border-color 140ms ease, transform 100ms ease;
}
.jade-health-stat-card:hover {
  border-color: var(--jh-accent-border);
  transform: translateY(-1px);
}
.jade-health-stat-card.is-active {
  border-color: var(--jh-accent);
  box-shadow: 0 0 0 1px var(--jh-accent);
}
.jade-health-stat-icon {
  font-size: 16px;
  line-height: 1;
}
.jade-health-stat-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--jh-text);
}
.jade-health-stat-sub {
  font-size: 11.5px;
  color: var(--jh-muted);
}
.jade-health-filters {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.jade-health-filter-pill {
  height: 30px;
  padding: 0 14px;
  border-radius: 999px;
  border: 1px solid var(--jh-border);
  background: var(--jh-surface);
  color: var(--jh-text-soft);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: all 120ms ease;
}
.jade-health-filter-pill:hover {
  color: var(--jh-text);
  border-color: var(--jh-accent-border);
}
.jade-health-filter-pill.is-active {
  background: var(--jh-accent);
  border-color: var(--jh-accent);
  color: #ffffff;
  box-shadow: 0 2px 8px rgba(99, 102, 241, 0.32);
}
.jade-health-list {
  border-radius: 13px;
  border: 1px solid var(--jh-border);
  background: var(--jh-surface);
  overflow: hidden;
  box-shadow: var(--jh-shadow);
}
.jade-health-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 13px 18px;
  border-bottom: 1px solid var(--jh-border);
}
.jade-health-row:last-child {
  border-bottom: none;
}
.jade-health-row:hover {
  background: var(--jh-surface-2);
}
.jade-health-row-main {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  flex: 1 1 auto;
}
.jade-health-row-top {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.jade-health-row-name {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--jh-text);
}
.jade-health-row-kind {
  font-size: 11px;
  padding: 1px 7px;
  border-radius: 5px;
  background: var(--jh-surface-2);
  color: var(--jh-muted);
  border: 1px solid var(--jh-border);
}
.jade-health-row-sub {
  font-size: 11.5px;
  color: var(--jh-muted);
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.jade-health-row-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
.jade-health-create-btn {
  height: 30px;
  padding: 0 13px;
  border-radius: 7px;
  border: none;
  background: var(--jh-accent);
  color: #ffffff;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.jade-health-create-btn:hover {
  background: var(--jh-accent-hover);
}
.jade-health-sec-btn {
  height: 30px;
  padding: 0 12px;
  border-radius: 7px;
  border: 1px solid var(--jh-border-strong);
  background: var(--jh-surface-2);
  color: var(--jh-text);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}
.jade-health-sec-btn:hover {
  border-color: var(--jh-accent-border);
  background: var(--jh-surface-hover);
}
.jade-health-ambig-pill {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 6px;
  border: 1px solid var(--jh-border);
  background: var(--jh-surface-2);
  color: var(--jh-text-soft);
  cursor: pointer;
}
.jade-health-ambig-pill:hover {
  border-color: var(--jh-accent-border);
  color: var(--jh-accent);
}
.jade-health-empty {
  padding: 36px 20px;
  text-align: center;
  color: var(--jh-emerald);
  font-size: 13px;
  font-weight: 600;
}
`
  document.head.appendChild(st)
}

class HealthCalendarEngine {
  // Unlinked Mentions state
  private umCollapsed = false
  private umTargetPath = ''
  private umTargetStem = ''
  private umMentions: UnlinkedMentionItem[] = []
  private umLoading = false
  private umDirtyGuardMsg = ''
  private umDirtyGuardPath = ''
  private umToastMsg = ''
  private umReqSeq = 0
  private umLinkingKey = ''

  // Calendar state
  private calData: CalendarOverviewData | null = null
  private calViewYear = new Date().getFullYear()
  private calViewMonth = new Date().getMonth() + 1 // 1..12
  private calError = ''
  private calBusy = false
  private calReqSeq = 0
  private calInitializedMonth = false

  // Vault Health state
  private healthData: VaultHealthData | null = null
  private healthFilter: HealthFilter = 'all'
  private healthLoading = false
  private healthError = ''
  private healthReqSeq = 0

  private getStore(): any {
    return (globalThis as any).__autoJadeStore
  }

  private getApp(): any {
    return (globalThis as any).__autoJadeApp
  }

  private getActivePath(): string {
    const st = this.getStore()
    return normPath(String(unrefVal(st?.active_path) ?? ''))
  }

  private findOpenTab(relPath: string): any | null {
    const st = this.getStore()
    const tabs = unrefVal<any[]>(st?.tabs)
    if (!Array.isArray(tabs)) return null
    const target = normPath(relPath)
    for (const t of tabs) {
      if (t && normPath(String(t.path ?? '')) === target) {
        return t
      }
    }
    return null
  }

  // ===== 1. Unlinked Mentions =====
  public async refreshMentions(force = false): Promise<void> {
    ensureStyles()
    const host = document.querySelector('.jade-unlinked-mentions') as HTMLElement | null
    if (!host) return

    const active = this.getActivePath()
    if (!active) {
      this.umTargetPath = ''
      this.umTargetStem = ''
      this.umMentions = []
      this.umLoading = false
      this.renderMentions()
      return
    }
    if (!force && active === this.umTargetPath && !this.umLoading) {
      this.renderMentions()
      return
    }
    if (active !== this.umTargetPath) {
      this.umDirtyGuardMsg = ''
      this.umDirtyGuardPath = ''
      this.umToastMsg = ''
    }
    this.umTargetPath = active
    this.umLoading = true
    const seq = ++this.umReqSeq
    this.renderMentions()
    try {
      const data = await apiPostJson('/api/unlinked_mentions', { target_path: active })
      if (seq !== this.umReqSeq) return
      if (data && data.ok) {
        this.umTargetStem = String(data.target_stem ?? '')
        this.umMentions = Array.isArray(data.mentions) ? data.mentions : []
      } else {
        this.umMentions = []
      }
    } catch {
      if (seq !== this.umReqSeq) return
      this.umMentions = []
    } finally {
      if (seq === this.umReqSeq) {
        this.umLoading = false
        this.renderMentions()
      }
    }
  }

  private async linkMention(m: UnlinkedMentionItem): Promise<void> {
    const key = `${m.path}:${m.byte_start}:${m.byte_end}`
    if (this.umLinkingKey) return
    this.umDirtyGuardMsg = ''
    this.umDirtyGuardPath = ''
    this.umToastMsg = ''

    // Dirty-Tab Safety Guard: check EditorStore.tabs BEFORE calling backend!
    const openTab = this.findOpenTab(m.path)
    if (openTab && Boolean(unrefVal(openTab.dirty))) {
      this.umDirtyGuardPath = m.path
      this.umDirtyGuardMsg = '源文档有未保存修改，请先保存后再转为双链'
      this.renderMentions()
      return
    }

    this.umLinkingKey = key
    this.renderMentions()
    try {
      const res = await apiPostJson('/api/link_mention', {
        path: m.path,
        expected_version: m.expected_version,
        byte_start: m.byte_start,
        byte_end: m.byte_end,
        expected_match: m.matched_text,
        target_stem: m.target_stem,
      })
      if (!res || !res.ok) {
        this.umDirtyGuardPath = m.path
        this.umDirtyGuardMsg = String(res?.error ?? '转为双链失败，请刷新重试')
        this.umLinkingKey = ''
        await this.refreshMentions(true)
        return
      }

      // Clean-tab sync: update open clean tab in memory without turning falsely dirty
      const st = this.getStore()
      const freshTab = this.findOpenTab(m.path)
      if (freshTab && !Boolean(unrefVal(freshTab.dirty))) {
        st?.BaseSyncCleanTab?.(m.path, String(res.content ?? ''), String(res.expected_version ?? ''))
      }

      this.umToastMsg = `已转为双链 ${String(res.replacement ?? `[[${m.target_stem}]]`)}`
      this.umLinkingKey = ''

      // Refresh formal backlinks & link index so the converted mention promotes immediately
      const app = this.getApp()
      const active = this.getActivePath()
      if (app?.LinksRefreshOf) {
        app.LinksRefreshOf(active)
      } else {
        app?.LinksRefresh?.()
      }
      await this.refreshMentions(true)
      if (Boolean(unrefVal(st?.health_open))) {
        void this.refreshHealth(true)
      }
    } catch (err: any) {
      this.umDirtyGuardPath = m.path
      this.umDirtyGuardMsg = `转为双链请求异常: ${String(err?.message ?? err)}`
      this.umLinkingKey = ''
      this.renderMentions()
    }
  }

  public renderMentions(): void {
    const host = document.querySelector('.jade-unlinked-mentions') as HTMLElement | null
    if (!host) return
    ensureStyles()

    const count = this.umMentions.length
    const chev = this.umCollapsed ? '▸' : '▾'
    let bodyHtml = ''

    if (this.umDirtyGuardMsg) {
      bodyHtml += `
        <div class="jade-mention-dirty-guard" data-path="${escapeHtml(this.umDirtyGuardPath)}">
          <span>⚠ ${escapeHtml(this.umDirtyGuardMsg)}</span>
          <button type="button" class="jade-um-dismiss-guard" style="background:transparent;border:none;color:inherit;cursor:pointer;font-weight:700;padding:0 2px;">×</button>
        </div>`
    }
    if (this.umToastMsg) {
      bodyHtml += `<div class="jade-mention-toast">✓ ${escapeHtml(this.umToastMsg)}</div>`
    }

    if (!this.umCollapsed) {
      if (!this.umTargetPath) {
        bodyHtml += `<div class="jade-um-empty">打开已保存文档以检测未链接提及</div>`
      } else if (this.umLoading && count === 0) {
        bodyHtml += `<div class="jade-um-empty">正在扫描工作区未链接提及…</div>`
      } else if (count === 0) {
        bodyHtml += `<div class="jade-um-empty">（无未链接提及）</div>`
      } else {
        bodyHtml += `<div class="jade-um-list">`
        this.umMentions.forEach((m, idx) => {
          const btnLabel =
            m.matched_text === m.target_stem
              ? `转为双链 [[${m.target_stem}]]`
              : `转为双链 [[${m.target_stem}|${m.matched_text}]]`
          const busy = this.umLinkingKey === `${m.path}:${m.byte_start}:${m.byte_end}`
          bodyHtml += `
            <div class="jade-mention-card" data-mention-idx="${idx}" data-path="${escapeHtml(m.path)}">
              <div class="jade-mention-top">
                <button type="button" class="jade-mention-doc-btn" data-open-doc="${escapeHtml(m.path)}" title="${escapeHtml(m.path)}">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;opacity:0.75"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                  <span>${escapeHtml(m.path)}</span>
                </button>
                <span class="jade-mention-meta">
                  ${m.is_alias ? '<span class="jade-mention-alias-badge">别名</span>' : ''}
                  <span class="jade-mention-line">L${m.line}</span>
                </span>
              </div>
              <div class="jade-mention-snippet">${highlightMatchInSnippet(m.snippet, m.matched_text)}</div>
              <div class="jade-mention-actions">
                <button type="button" class="jade-link-mention-btn" data-link-idx="${idx}" ${busy ? 'disabled' : ''}>
                  ${escapeHtml(busy ? '转换中…' : btnLabel)}
                </button>
              </div>
            </div>`
        })
        bodyHtml += `</div>`
      }
    }

    host.innerHTML = `
      <div class="jade-um-header">
        <button type="button" class="jade-um-toggle" aria-expanded="${!this.umCollapsed}">
          <span>${chev}</span>
          <span>未链接提及</span>
          <span class="jade-um-count">${count}</span>
        </button>
        <button type="button" class="jade-um-refresh" title="刷新未链接提及">刷新</button>
      </div>
      ${bodyHtml}
    `

    host.querySelector('.jade-um-toggle')?.addEventListener('click', () => {
      this.umCollapsed = !this.umCollapsed
      this.renderMentions()
    })
    host.querySelector('.jade-um-refresh')?.addEventListener('click', () => {
      this.umDirtyGuardMsg = ''
      this.umToastMsg = ''
      void this.refreshMentions(true)
    })
    host.querySelector('.jade-um-dismiss-guard')?.addEventListener('click', () => {
      this.umDirtyGuardMsg = ''
      this.umDirtyGuardPath = ''
      this.renderMentions()
    })
    host.querySelectorAll<HTMLButtonElement>('[data-open-doc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = btn.getAttribute('data-open-doc') || ''
        if (p) this.getApp()?.OpenLink?.(p)
      })
    })
    host.querySelectorAll<HTMLButtonElement>('.jade-link-mention-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-link-idx'))
        const item = this.umMentions[idx]
        if (item) void this.linkMention(item)
      })
    })
  }

  // ===== 2. Periodic Calendar & Weekly Note Popover =====
  public async refreshCalendar(force = false): Promise<void> {
    ensureStyles()
    const host = document.querySelector('.jade-calendar-host') as HTMLElement | null
    if (!host) return
    if (!force && this.calData) {
      this.renderCalendar()
      return
    }
    const seq = ++this.calReqSeq
    this.calError = ''
    this.renderCalendar()
    try {
      const data = await apiGetJson('/api/calendar_overview')
      if (seq !== this.calReqSeq) return
      if (data && data.ok) {
        this.calData = data as CalendarOverviewData
        if (!this.calInitializedMonth && typeof data.today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.today)) {
          this.calViewYear = Number(data.today.slice(0, 4))
          this.calViewMonth = Number(data.today.slice(5, 7))
          this.calInitializedMonth = true
        }
      }
    } catch (err: any) {
      if (seq !== this.calReqSeq) return
      this.calError = `加载日历失败: ${String(err?.message ?? err)}`
    }
    if (seq === this.calReqSeq) {
      this.renderCalendar()
    }
  }

  private async openOrCreatePeriodic(kind: 'daily' | 'weekly', key: string): Promise<void> {
    if (this.calBusy) return
    this.calBusy = true
    this.calError = ''
    this.renderCalendar()
    try {
      const res = await apiPostJson('/api/periodic_note', { kind, key })
      if (!res || !res.ok || !res.path) {
        this.calError = String(res?.error ?? '打开或创建周期笔记失败')
        this.calBusy = false
        this.renderCalendar()
        return
      }
      this.calBusy = false
      const app = this.getApp()
      app?.ActCalendarOpenDoc?.(String(res.path))
      // Keep overview cache fresh for next open
      void this.refreshCalendar(true)
    } catch (err: any) {
      this.calError = `请求失败: ${String(err?.message ?? err)}`
      this.calBusy = false
      this.renderCalendar()
    }
  }

  public renderCalendar(): void {
    const host = document.querySelector('.jade-calendar-host') as HTMLElement | null
    if (!host) return
    ensureStyles()

    const today = this.calData?.today || `${new Date().getFullYear()}-${pad2(new Date().getMonth() + 1)}-${pad2(new Date().getDate())}`
    const currentWeek = this.calData?.current_week || `${this.calViewYear}-W01`
    const dailySet = new Set<string>((this.calData?.daily_dates || []).map((d) => d.date))
    const weeklySet = new Set<string>((this.calData?.weekly_notes || []).map((w) => w.week))

    const totalDays = daysInMonth(this.calViewYear, this.calViewMonth)
    const startOffset = firstWeekdayIso(this.calViewYear, this.calViewMonth) - 1 // 0=Mon..6=Sun

    let cellsHtml = ''
    for (let i = 0; i < startOffset; i++) {
      cellsHtml += `<div class="jade-cal-cell-empty"></div>`
    }
    for (let d = 1; d <= totalDays; d++) {
      const dateStr = `${this.calViewYear}-${pad2(this.calViewMonth)}-${pad2(d)}`
      const hasNote = dailySet.has(dateStr)
      const isToday = dateStr === today
      const cls = ['jade-cal-day', hasNote ? 'jade-cal-has-note' : '', isToday ? 'jade-cal-today' : ''].filter(Boolean).join(' ')
      cellsHtml += `
        <button type="button" class="${cls}" data-date="${dateStr}" title="${hasNote ? `${dateStr}（已有日记）` : `${dateStr}（点击创建日记）`}" ${this.calBusy ? 'disabled' : ''}>
          <span>${d}</span>
          ${hasNote ? '<span class="jade-cal-dot"></span>' : ''}
        </button>`
    }

    const dailyCount = this.calData?.daily_dates?.length ?? 0
    const weeklyCount = this.calData?.weekly_notes?.length ?? 0
    const hasCurWeek = weeklySet.has(currentWeek)

    host.innerHTML = `
      <div class="jade-cal-root">
        <div class="jade-cal-header">
          <div class="jade-cal-month-title">${this.calViewYear}年 ${this.calViewMonth}月</div>
          <div class="jade-cal-nav">
            <button type="button" class="jade-cal-nav-btn jade-cal-prev" title="上个月">‹</button>
            <button type="button" class="jade-cal-nav-btn jade-cal-today-btn" title="回到今天">今天</button>
            <button type="button" class="jade-cal-nav-btn jade-cal-next" title="下个月">›</button>
            <button type="button" class="jade-cal-nav-btn jade-cal-close" title="关闭">×</button>
          </div>
        </div>
        <div class="jade-cal-weekdays">
          <span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span>
        </div>
        <div class="jade-cal-grid">${cellsHtml}</div>
        ${this.calError ? `<div class="jade-cal-error">${escapeHtml(this.calError)}</div>` : ''}
        <button type="button" class="jade-cal-weekly-btn" data-week="${escapeHtml(currentWeek)}" ${this.calBusy ? 'disabled' : ''}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
          <span>本周复盘 (${escapeHtml(currentWeek)})${hasCurWeek ? ' · 已建' : ''}</span>
        </button>
        <div class="jade-cal-footer-meta">
          <span>已有日记 ${dailyCount} 篇</span>
          <span>周记 ${weeklyCount} 篇</span>
        </div>
      </div>
    `

    host.querySelector('.jade-cal-prev')?.addEventListener('click', () => {
      if (this.calViewMonth === 1) {
        this.calViewYear -= 1
        this.calViewMonth = 12
      } else {
        this.calViewMonth -= 1
      }
      this.renderCalendar()
    })
    host.querySelector('.jade-cal-next')?.addEventListener('click', () => {
      if (this.calViewMonth === 12) {
        this.calViewYear += 1
        this.calViewMonth = 1
      } else {
        this.calViewMonth += 1
      }
      this.renderCalendar()
    })
    host.querySelector('.jade-cal-today-btn')?.addEventListener('click', () => {
      if (/^\d{4}-\d{2}-\d{2}$/.test(today)) {
        this.calViewYear = Number(today.slice(0, 4))
        this.calViewMonth = Number(today.slice(5, 7))
      }
      this.renderCalendar()
    })
    host.querySelector('.jade-cal-close')?.addEventListener('click', () => {
      this.getStore()?.CalendarClose?.()
    })
    host.querySelectorAll<HTMLButtonElement>('.jade-cal-day').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dt = btn.getAttribute('data-date') || ''
        if (dt) void this.openOrCreatePeriodic('daily', dt)
      })
    })
    host.querySelector('.jade-cal-weekly-btn')?.addEventListener('click', () => {
      void this.openOrCreatePeriodic('weekly', currentWeek)
    })
  }

  // ===== 3. Vault Health Dashboard =====
  public async refreshHealth(force = false): Promise<void> {
    ensureStyles()
    const host = document.querySelector('.jade-health-host') as HTMLElement | null
    if (!host) return
    if (!force && this.healthData && !this.healthLoading) {
      this.renderHealth()
      return
    }
    this.healthLoading = true
    this.healthError = ''
    const seq = ++this.healthReqSeq
    this.renderHealth()
    try {
      const data = await apiGetJson('/api/vault_health')
      if (seq !== this.healthReqSeq) return
      if (data && data.ok) {
        this.healthData = data as VaultHealthData
      } else {
        this.healthError = String(data?.error ?? '健康巡检失败')
      }
    } catch (err: any) {
      if (seq !== this.healthReqSeq) return
      this.healthError = `健康巡检请求失败: ${String(err?.message ?? err)}`
    } finally {
      if (seq === this.healthReqSeq) {
        this.healthLoading = false
        this.renderHealth()
      }
    }
  }

  public renderHealth(): void {
    const host = document.querySelector('.jade-health-host') as HTMLElement | null
    if (!host) return
    ensureStyles()

    const d = this.healthData
    const score = d?.health_score ?? 100
    const broken = d?.broken_links ?? []
    const orphans = d?.orphan_docs ?? []
    const missing = d?.missing_meta_docs ?? []
    const ambig = d?.ambiguous_names ?? []
    const totalDocs = d?.total_docs ?? 0

    const radius = 33
    const circum = 2 * Math.PI * radius
    const dashOffset = circum * (1 - Math.max(0, Math.min(100, score)) / 100)
    const ringColor = score >= 80 ? 'var(--jh-emerald)' : score >= 50 ? 'var(--jh-amber)' : 'var(--jh-rose)'

    let rowsHtml = ''
    const showBroken = this.healthFilter === 'all' || this.healthFilter === 'broken'
    const showOrphans = this.healthFilter === 'all' || this.healthFilter === 'orphans'
    const showMissing = this.healthFilter === 'all' || this.healthFilter === 'missing_meta'
    const showAmbig = this.healthFilter === 'all' || this.healthFilter === 'ambiguous'

    if (showBroken) {
      for (const b of broken) {
        const refLinks = (b.refs || [])
          .slice(0, 3)
          .map(
            (rf) =>
              `<button type="button" class="jade-health-ambig-pill" data-open-doc="${escapeHtml(rf.path)}">${escapeHtml(rf.path)}</button>`,
          )
          .join('')
        rowsHtml += `
          <div class="jade-health-row jade-health-row-broken" data-broken-target="${escapeHtml(b.target)}">
            <div class="jade-health-row-main">
              <div class="jade-health-row-top">
                <span style="color:var(--jh-amber)">⚠</span>
                <span class="jade-health-row-name">[[${escapeHtml(b.target)}]]</span>
                <span class="jade-health-row-kind">悬空断链</span>
              </div>
              <div class="jade-health-row-sub">
                <span>被 ${b.refs?.length ?? 0} 篇文档引用：</span>
                ${refLinks}
              </div>
            </div>
            <div class="jade-health-row-actions">
              <button type="button" class="jade-health-create-btn" data-create-target="${escapeHtml(b.target)}">一键安全建页</button>
            </div>
          </div>`
      }
    }

    if (showOrphans) {
      for (const o of orphans) {
        const sugHtml = o.suggested_path
          ? `<span>· 推荐关联：</span><button type="button" class="jade-health-ambig-pill" data-open-doc="${escapeHtml(o.suggested_path)}">${escapeHtml(o.suggested_title || o.suggested_path)}</button>`
          : `<span>暂无入链与出链</span>`
        rowsHtml += `
          <div class="jade-health-row jade-health-row-orphan" data-orphan-path="${escapeHtml(o.path)}">
            <div class="jade-health-row-main">
              <div class="jade-health-row-top">
                <span style="color:var(--jh-amber)">●</span>
                <span class="jade-health-row-name">${escapeHtml(o.path)}</span>
                <span class="jade-health-row-kind">孤立文档</span>
              </div>
              <div class="jade-health-row-sub">${sugHtml}</div>
            </div>
            <div class="jade-health-row-actions">
              <button type="button" class="jade-health-sec-btn jade-health-open-btn" data-open-doc="${escapeHtml(o.path)}">打开文档</button>
            </div>
          </div>`
      }
    }

    if (showMissing) {
      for (const m of missing) {
        const badges: string[] = []
        if (m.missing_frontmatter) badges.push('缺少 Frontmatter')
        if (m.missing_tags) badges.push('缺少 tags')
        rowsHtml += `
          <div class="jade-health-row jade-health-row-meta" data-meta-path="${escapeHtml(m.path)}">
            <div class="jade-health-row-main">
              <div class="jade-health-row-top">
                <span style="color:var(--jh-amber)">⚠</span>
                <span class="jade-health-row-name">${escapeHtml(m.path)}</span>
                <span class="jade-health-row-kind">缺失属性</span>
              </div>
              <div class="jade-health-row-sub">${escapeHtml(badges.join(' · '))}</div>
            </div>
            <div class="jade-health-row-actions">
              <button type="button" class="jade-health-sec-btn jade-health-autobase-btn">在 AutoBase 补齐</button>
              <button type="button" class="jade-health-sec-btn jade-health-open-btn" data-open-doc="${escapeHtml(m.path)}">打开文档</button>
            </div>
          </div>`
      }
    }

    if (showAmbig) {
      for (const a of ambig) {
        const pills = (a.paths || [])
          .map(
            (p) =>
              `<button type="button" class="jade-health-ambig-pill" data-open-doc="${escapeHtml(p)}">${escapeHtml(p)}</button>`,
          )
          .join('')
        rowsHtml += `
          <div class="jade-health-row jade-health-row-ambiguous" data-ambig-stem="${escapeHtml(a.stem)}">
            <div class="jade-health-row-main">
              <div class="jade-health-row-top">
                <span style="color:var(--jh-amber)">⚠</span>
                <span class="jade-health-row-name">${escapeHtml(a.stem)}</span>
                <span class="jade-health-row-kind">重名歧义</span>
              </div>
              <div class="jade-health-row-sub">${pills}</div>
            </div>
          </div>`
      }
    }

    if (!rowsHtml) {
      rowsHtml = this.healthLoading
        ? `<div class="jade-health-empty" style="color:var(--jh-muted)">正在扫描知识库健康度…</div>`
        : `<div class="jade-health-empty">✓ 当前筛选维度下知识库状态完全健康</div>`
    }

    const filterBtns: Array<{ id: HealthFilter; label: string }> = [
      { id: 'all', label: '全部' },
      { id: 'broken', label: `悬空断链 (${broken.length})` },
      { id: 'orphans', label: `孤立文档 (${orphans.length})` },
      { id: 'missing_meta', label: `缺失属性 (${missing.length})` },
      { id: 'ambiguous', label: `重名歧义 (${ambig.length})` },
    ]

    host.innerHTML = `
      <div class="jade-health-root">
        <div class="jade-health-container">
          <div class="jade-health-hero">
            <div class="jade-health-hero-left">
              <div class="jade-health-title-row">
                <h2 class="jade-health-title">知识库健康巡检</h2>
                <span class="jade-health-ro-pill">纯只读巡检 · 共 ${totalDocs} 篇文档</span>
              </div>
              <p class="jade-health-subtitle">知识网络自愈中心 · 自动检测断链、孤立节点、属性缺失与重名歧义</p>
              <div class="jade-health-hero-actions">
                <button type="button" class="jade-health-btn-ghost jade-health-refresh-btn">↻ 重新扫描</button>
                <button type="button" class="jade-health-btn-ghost jade-health-close-btn">Esc 返回编辑</button>
              </div>
            </div>
            <div class="jade-health-score-ring" data-score="${score}">
              <svg viewBox="0 0 82 82">
                <circle cx="41" cy="41" r="${radius}" fill="none" stroke="var(--jh-ring-track)" stroke-width="7"></circle>
                <circle cx="41" cy="41" r="${radius}" fill="none" stroke="${ringColor}" stroke-width="7" stroke-linecap="round"
                  stroke-dasharray="${circum.toFixed(2)}" stroke-dashoffset="${dashOffset.toFixed(2)}"></circle>
              </svg>
              <div class="jade-health-score-inner">
                <span class="jade-health-score-num">${score} 分</span>
                <span class="jade-health-score-label">健康度</span>
              </div>
            </div>
          </div>

          ${this.healthError ? `<div class="jade-cal-error">${escapeHtml(this.healthError)}</div>` : ''}

          <div class="jade-health-stats">
            <button type="button" class="jade-health-stat-card ${this.healthFilter === 'broken' ? 'is-active' : ''}" data-stat-filter="broken">
              <div class="jade-health-stat-icon" style="color:var(--jh-amber)">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
              </div>
              <div class="jade-health-stat-title">悬空断链 · ${broken.length}</div>
              <div class="jade-health-stat-sub">${broken.length > 0 ? '待安全建页' : '无断链'}</div>
            </button>
            <button type="button" class="jade-health-stat-card ${this.healthFilter === 'orphans' ? 'is-active' : ''}" data-stat-filter="orphans">
              <div class="jade-health-stat-icon" style="color:var(--jh-amber)">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
              </div>
              <div class="jade-health-stat-title">孤立文档 · ${orphans.length}</div>
              <div class="jade-health-stat-sub">${orphans.length > 0 ? '无入/出链关联' : '网络全连通'}</div>
            </button>
            <button type="button" class="jade-health-stat-card ${this.healthFilter === 'missing_meta' ? 'is-active' : ''}" data-stat-filter="missing_meta">
              <div class="jade-health-stat-icon" style="color:var(--jh-amber)">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>
              </div>
              <div class="jade-health-stat-title">缺失属性 · ${missing.length}</div>
              <div class="jade-health-stat-sub">${missing.length > 0 ? '缺 Frontmatter/标签' : '属性完整'}</div>
            </button>
            <button type="button" class="jade-health-stat-card ${this.healthFilter === 'ambiguous' ? 'is-active' : ''}" data-stat-filter="ambiguous">
              <div class="jade-health-stat-icon" style="color:${ambig.length > 0 ? 'var(--jh-amber)' : 'var(--jh-emerald)'}">
                ${
                  ambig.length > 0
                    ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>'
                    : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>'
                }
              </div>
              <div class="jade-health-stat-title">重名歧义 · ${ambig.length}</div>
              <div class="jade-health-stat-sub">${ambig.length > 0 ? '跨目录重名待消歧' : '状态正常'}</div>
            </button>
          </div>

          <div class="jade-health-filters">
            ${filterBtns
              .map(
                (fb) =>
                  `<button type="button" class="jade-health-filter-pill ${this.healthFilter === fb.id ? 'is-active' : ''}" data-filter="${fb.id}">${escapeHtml(fb.label)}</button>`,
              )
              .join('')}
          </div>

          <div class="jade-health-list">${rowsHtml}</div>
        </div>
      </div>
    `

    host.querySelector('.jade-health-refresh-btn')?.addEventListener('click', () => {
      void this.refreshHealth(true)
    })
    host.querySelector('.jade-health-close-btn')?.addEventListener('click', () => {
      this.getStore()?.HealthClose?.()
    })
    host.querySelectorAll<HTMLButtonElement>('[data-stat-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const f = (btn.getAttribute('data-stat-filter') || 'all') as HealthFilter
        this.healthFilter = this.healthFilter === f ? 'all' : f
        this.renderHealth()
      })
    })
    host.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.healthFilter = (btn.getAttribute('data-filter') || 'all') as HealthFilter
        this.renderHealth()
      })
    })
    host.querySelectorAll<HTMLButtonElement>('[data-create-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tgt = btn.getAttribute('data-create-target') || ''
        if (tgt) this.getApp()?.ActHealthCreateGhost?.(tgt)
      })
    })
    host.querySelectorAll<HTMLButtonElement>('[data-open-doc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = btn.getAttribute('data-open-doc') || ''
        if (p) this.getApp()?.ActHealthOpenDoc?.(p)
      })
    })
    host.querySelectorAll<HTMLButtonElement>('.jade-health-autobase-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.getApp()?.ActHealthOpenBase?.()
      })
    })
  }

  public onReactiveUpdate(forceHealth = false, forceCalendar = false, forceMentions = false): void {
    const st = this.getStore()
    if (!st) return
    if (Boolean(unrefVal(st.health_open))) {
      void this.refreshHealth(forceHealth)
    }
    if (Boolean(unrefVal(st.calendar_open))) {
      void this.refreshCalendar(forceCalendar)
    }
    const rightOpen = Boolean(unrefVal(st.right_open)) || String(unrefVal(st.narrow_drawer) ?? '') === 'right'
    const rightTab = String(unrefVal(st.right_tab) ?? '')
    if (rightOpen && rightTab === 'backlinks') {
      void this.refreshMentions(forceMentions)
    }
  }
}

export function installHealthCalendarBridge(): void {
  const g = globalThis as any
  if (g.__autoJadeHealthEngine) return
  const engine = new HealthCalendarEngine()
  g.__autoJadeHealthEngine = engine
}
