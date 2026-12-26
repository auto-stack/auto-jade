// autosnap-client.ts — PLAN-074 AutoSnap Content-Addressed Vault Snapshots & Visual Multi-File Diff UI.
//
// Drives the full-stage AutoSnap overlay (.jade-snap-overlay -> .jade-snap-host):
//   - GET  /api/snapshots_list        (100% read-only; zero dir creation when store missing)
//   - POST /api/snapshot_create       (deduplicated SHA-256 blobs + atomic manifest; zero doc writes)
//   - POST /api/snapshot_diff         (100% read-only multi-file & unified line diff + SHA-256 verify)
//   - POST /api/snapshot_restore_file (copy via PLAN-044 create; overwrite via PLAN-044 lock + PLAN-055 history)
//   - POST /api/snapshot_delete       (removes manifest + safe unreferenced blob GC)
//
// Safety & UX Invariants:
//   - Focus & keystroke isolation: .jade-snap-shell has tabindex="-1"; immediately blurs background
//     .cm-editor/.cm-content on open; guarded global keydown; Escape closes and returns focus to .cm-content.
//   - Dirty tab protection: if the selected file is open & dirty in editor_store, blocks "安全恢复到当前文件"
//     with an explicit warning banner (zero silent overwrite).
//   - Clean tab live sync: after overwrite restore of an open clean tab, syncs via store.BaseSyncCleanTab
//     (zero dirty flag) and refreshes workspace tree/links/names.
//   - Strict escapeHtml everywhere (zero XSS).

export interface SnapDeltaSummary {
  added: number
  modified: number
  deleted: number
  unchanged: number
  changed?: number
}

export interface SnapItem {
  snap_id: string
  label: string
  created_at_ms: number
  created_at: string
  file_count: number
  total_bytes: number
  delta: SnapDeltaSummary
}

export interface SnapListResponse {
  ok: boolean
  snapshots: SnapItem[]
  corrupt_count: number
  corrupt_files: string[]
  storage_bytes: number
  blob_count: number
  latest_delta: SnapDeltaSummary
  error?: string
}

export interface SnapDiffFileItem {
  path: string
  status: 'added' | 'modified' | 'deleted' | 'unchanged'
  old_sha256: string
  new_sha256: string
  old_bytes: number
  new_bytes: number
  added_lines: number
  deleted_lines: number
  blob_corrupt: boolean
}

export interface SnapDiffLine {
  kind: 'context' | 'del' | 'add'
  old_line: number
  new_line: number
  text: string
}

export interface SnapFileDetail {
  path: string
  status: 'added' | 'modified' | 'deleted' | 'unchanged' | 'not-found'
  in_snapshot: boolean
  exists_on_disk: boolean
  current_version: string
  old_sha256: string
  new_sha256: string
  old_bytes: number
  new_bytes: number
  blob_verified: boolean
  blob_corrupt: boolean
  error: string
  added_lines: number
  deleted_lines: number
  lines: SnapDiffLine[]
}

export interface SnapDiffResponse {
  ok: boolean
  snap_id: string
  label: string
  created_at_ms: number
  created_at: string
  compare_snap_id: string
  target_kind: string
  summary: SnapDeltaSummary
  files: SnapDiffFileItem[]
  blob_verified: boolean
  blob_corrupt: boolean
  diff_lines: SnapDiffLine[]
  file_detail: SnapFileDetail | null
  error?: string
  status?: string
}

const STYLE_ID = 'jade-autosnap-styles'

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

function formatBytes(b: number): string {
  const n = Math.max(0, Number(b) || 0)
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(2)} MB`
}

function formatSnapTime(createdAt: string, createdAtMs: number): string {
  if (createdAt && createdAt.length >= 16) {
    return createdAt.slice(5, 10) + ' ' + createdAt.slice(11, 16)
  }
  if (createdAtMs > 0) {
    try {
      const d = new Date(createdAtMs)
      const mm = String(d.getMonth() + 1).padStart(2, '0')
      const dd = String(d.getDate()).padStart(2, '0')
      const hh = String(d.getHours()).padStart(2, '0')
      const mi = String(d.getMinutes()).padStart(2, '0')
      return `${mm}-${dd} ${hh}:${mi}`
    } catch {}
  }
  return '--:--'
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

function ensureStyles(): void {
  if (typeof document === 'undefined') return
  if (document.getElementById(STYLE_ID)) return
  const st = document.createElement('style')
  st.id = STYLE_ID
  st.textContent = `
/* ==== PLAN-074 AutoSnap Light & Dark Theme Tokens ==== */
.jade-snap-overlay {
  --sn-bg: #f8fafc;
  --sn-panel-bg: #ffffff;
  --sn-sub-bg: #f1f5f9;
  --sn-card-bg: #ffffff;
  --sn-card-hover: #f1f5f9;
  --sn-card-active-bg: rgba(16, 185, 129, 0.08);
  --sn-card-active-border: #10b981;
  --sn-divider: #e2e8f0;
  --sn-border: #cbd5e1;
  --sn-text: #0f172a;
  --sn-text-soft: #334155;
  --sn-muted: #64748b;
  --sn-input-bg: #ffffff;
  --sn-emerald: #059669;
  --sn-emerald-hover: #047857;
  --sn-emerald-fg: #ffffff;
  --sn-emerald-soft: rgba(16, 185, 129, 0.12);
  --sn-emerald-border: rgba(16, 185, 129, 0.44);
  --sn-emerald-text: #047857;
  --sn-amber-soft: rgba(245, 158, 11, 0.13);
  --sn-amber-border: rgba(245, 158, 11, 0.42);
  --sn-amber-text: #b45309;
  --sn-rose-soft: rgba(244, 63, 94, 0.11);
  --sn-rose-border: rgba(244, 63, 94, 0.38);
  --sn-rose-text: #be123c;
  --sn-diff-bg: #ffffff;
  --sn-diff-gutter: #94a3b8;
  --sn-diff-add-bg: rgba(16, 185, 129, 0.13);
  --sn-diff-add-fg: #065f46;
  --sn-diff-add-num: #059669;
  --sn-diff-del-bg: rgba(244, 63, 94, 0.12);
  --sn-diff-del-fg: #9f1239;
  --sn-diff-del-num: #e11d48;
  --sn-warn-bg: #fffbeb;
  --sn-warn-border: rgba(245, 158, 11, 0.45);
  --sn-warn-fg: #92400e;
  --sn-ok-bg: #ecfdf5;
  --sn-ok-border: rgba(16, 185, 129, 0.45);
  --sn-ok-fg: #065f46;
  background-color: var(--sn-bg);
  color: var(--sn-text);
}

.dark .jade-snap-overlay {
  --sn-bg: #0c1017;
  --sn-panel-bg: #111621;
  --sn-sub-bg: #161c2a;
  --sn-card-bg: #141a26;
  --sn-card-hover: #1b2232;
  --sn-card-active-bg: rgba(16, 185, 129, 0.11);
  --sn-card-active-border: #34d399;
  --sn-divider: #1f2738;
  --sn-border: #2c364d;
  --sn-text: #f1f5f9;
  --sn-text-soft: #cbd5e1;
  --sn-muted: #8492ad;
  --sn-input-bg: #0f141e;
  --sn-emerald: #10b981;
  --sn-emerald-hover: #34d399;
  --sn-emerald-fg: #052e16;
  --sn-emerald-soft: rgba(16, 185, 129, 0.15);
  --sn-emerald-border: rgba(52, 211, 153, 0.44);
  --sn-emerald-text: #34d399;
  --sn-amber-soft: rgba(245, 158, 11, 0.16);
  --sn-amber-border: rgba(251, 191, 36, 0.40);
  --sn-amber-text: #fbbf24;
  --sn-rose-soft: rgba(244, 63, 94, 0.16);
  --sn-rose-border: rgba(251, 113, 133, 0.42);
  --sn-rose-text: #fb7185;
  --sn-diff-bg: #0d121b;
  --sn-diff-gutter: #55627c;
  --sn-diff-add-bg: rgba(16, 185, 129, 0.16);
  --sn-diff-add-fg: #a7f3d0;
  --sn-diff-add-num: #34d399;
  --sn-diff-del-bg: rgba(244, 63, 94, 0.17);
  --sn-diff-del-fg: #fecdd3;
  --sn-diff-del-num: #fb7185;
  --sn-warn-bg: rgba(245, 158, 11, 0.13);
  --sn-warn-border: rgba(245, 158, 11, 0.44);
  --sn-warn-fg: #fcd34d;
  --sn-ok-bg: rgba(16, 185, 129, 0.14);
  --sn-ok-border: rgba(52, 211, 153, 0.44);
  --sn-ok-fg: #6ee7b7;
}

.jade-snap-shell {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  width: 100%;
  background: var(--sn-bg);
  color: var(--sn-text);
  overflow: hidden;
  font-family: system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
}
.jade-snap-shell:focus {
  outline: none;
}

/* Top Header */
.jade-snap-header {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 20px 13px;
  border-bottom: 1px solid var(--sn-divider);
  background: var(--sn-panel-bg);
  flex-shrink: 0;
}
.jade-snap-header-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.jade-snap-brand {
  display: flex;
  align-items: center;
  gap: 10px;
}
.jade-snap-brand-icon {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--sn-emerald-soft);
  border: 1px solid var(--sn-emerald-border);
  color: var(--sn-emerald-text);
  flex-shrink: 0;
}
.jade-snap-title {
  font-size: 16px;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: var(--sn-text);
}
.jade-snap-header-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.jade-snap-create-group {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1 1 320px;
  max-width: 520px;
}
.jade-snap-label-input {
  flex: 1;
  min-width: 180px;
  height: 34px;
  padding: 0 12px;
  border-radius: 8px;
  font-size: 13px;
  background: var(--sn-input-bg);
  color: var(--sn-text);
  border: 1px solid var(--sn-border);
  outline: none;
  transition: border-color 120ms ease;
}
.jade-snap-label-input:focus {
  border-color: var(--sn-emerald);
}
.jade-snap-label-input::placeholder {
  color: var(--sn-muted);
}
.jade-snap-create-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 34px;
  padding: 0 14px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 600;
  background: var(--sn-emerald);
  color: var(--sn-emerald-fg);
  border: 1px solid transparent;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 120ms ease, opacity 120ms ease;
}
.jade-snap-create-btn:hover:not(:disabled) {
  background: var(--sn-emerald-hover);
}
.jade-snap-create-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.jade-snap-kpis {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.jade-snap-kpi {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 500;
  background: var(--sn-sub-bg);
  border: 1px solid var(--sn-divider);
  color: var(--sn-text-soft);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.jade-snap-kpi .sn-c-add { color: var(--sn-emerald-text); font-weight: 600; }
.jade-snap-kpi .sn-c-mod { color: var(--sn-amber-text); font-weight: 600; }
.jade-snap-kpi .sn-c-del { color: var(--sn-rose-text); font-weight: 600; }
.jade-snap-close-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 28px;
  padding: 0 10px;
  border-radius: 7px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  background: var(--sn-sub-bg);
  border: 1px solid var(--sn-border);
  color: var(--sn-muted);
  cursor: pointer;
}
.jade-snap-close-btn:hover {
  color: var(--sn-text);
  border-color: var(--sn-emerald-border);
}

/* Status Banners */
.jade-snap-banner {
  margin: 8px 20px 0;
  padding: 8px 13px;
  border-radius: 8px;
  font-size: 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-shrink: 0;
}
.jade-snap-banner.is-warn {
  background: var(--sn-warn-bg);
  border: 1px solid var(--sn-warn-border);
  color: var(--sn-warn-fg);
}
.jade-snap-banner.is-ok {
  background: var(--sn-ok-bg);
  border: 1px solid var(--sn-ok-border);
  color: var(--sn-ok-fg);
}
.jade-snap-banner.is-err {
  background: var(--sn-rose-soft);
  border: 1px solid var(--sn-rose-border);
  color: var(--sn-rose-text);
}
.jade-snap-banner-link {
  height: 24px;
  padding: 0 9px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 600;
  background: var(--sn-panel-bg);
  border: 1px solid var(--sn-border);
  color: var(--sn-text);
  cursor: pointer;
  white-space: nowrap;
}

/* 3-Column Workspace */
.jade-snap-body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 228px 268px minmax(0, 1fr);
  overflow: hidden;
}

/* Column 1: Snapshot Timeline */
.jade-snap-timeline-col {
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-right: 1px solid var(--sn-divider);
  background: var(--sn-panel-bg);
  overflow: hidden;
}
.jade-snap-col-head {
  padding: 12px 16px 10px;
  font-size: 13px;
  font-weight: 600;
  color: var(--sn-text-soft);
  border-bottom: 1px solid var(--sn-divider);
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-shrink: 0;
}
.jade-snap-timeline-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 14px 12px 16px 14px;
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.jade-snap-tl-row {
  display: flex;
  align-items: stretch;
  gap: 10px;
  position: relative;
}
.jade-snap-tl-rail {
  width: 14px;
  display: flex;
  flex-direction: column;
  align-items: center;
  flex-shrink: 0;
  padding-top: 15px;
}
.jade-snap-tl-dot {
  width: 9px;
  height: 9px;
  border-radius: 999px;
  background: var(--sn-border);
  flex-shrink: 0;
  z-index: 1;
}
.jade-snap-tl-row.is-active .jade-snap-tl-dot {
  background: var(--sn-emerald);
  box-shadow: 0 0 0 3px var(--sn-emerald-soft);
}
.jade-snap-tl-line {
  width: 1.5px;
  flex: 1;
  background: var(--sn-divider);
  margin-top: 4px;
  margin-bottom: -18px;
}
.jade-snap-tl-row:last-child .jade-snap-tl-line {
  display: none;
}
.jade-snap-card {
  flex: 1;
  min-width: 0;
  padding: 11px 12px;
  border-radius: 10px;
  background: var(--sn-card-bg);
  border: 1px solid var(--sn-divider);
  cursor: pointer;
  transition: background-color 120ms ease, border-color 120ms ease;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.jade-snap-card:hover {
  background: var(--sn-card-hover);
}
.jade-snap-tl-row.is-active .jade-snap-card {
  background: var(--sn-card-active-bg);
  border-color: var(--sn-card-active-border);
}
.jade-snap-card-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 6px;
}
.jade-snap-card-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--sn-text);
  line-height: 1.35;
  word-break: break-word;
}
.jade-snap-del-trigger {
  width: 24px;
  height: 24px;
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  border: none;
  color: var(--sn-muted);
  cursor: pointer;
  flex-shrink: 0;
}
.jade-snap-del-trigger:hover {
  background: var(--sn-rose-soft);
  color: var(--sn-rose-text);
}
.jade-snap-card-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  color: var(--sn-muted);
  font-variant-numeric: tabular-nums;
}
.jade-snap-count-pill {
  padding: 1px 6px;
  border-radius: 5px;
  background: var(--sn-sub-bg);
  border: 1px solid var(--sn-divider);
  color: var(--sn-text-soft);
  font-weight: 500;
}
.jade-snap-del-confirm-bar {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  margin-top: 4px;
  padding-top: 6px;
  border-top: 1px dashed var(--sn-divider);
}
.jade-snap-del-confirm {
  height: 24px;
  padding: 0 9px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 600;
  background: var(--sn-rose-soft);
  border: 1px solid var(--sn-rose-border);
  color: var(--sn-rose-text);
  cursor: pointer;
}
.jade-snap-del-cancel {
  height: 24px;
  padding: 0 9px;
  border-radius: 6px;
  font-size: 11px;
  background: var(--sn-sub-bg);
  border: 1px solid var(--sn-border);
  color: var(--sn-muted);
  cursor: pointer;
}

/* Column 2: Changed Files */
.jade-snap-files-col {
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-right: 1px solid var(--sn-divider);
  background: var(--sn-bg);
  overflow: hidden;
}
.jade-snap-files-controls {
  padding: 12px 12px 10px;
  border-bottom: 1px solid var(--sn-divider);
  display: flex;
  flex-direction: column;
  gap: 9px;
  flex-shrink: 0;
}
.jade-snap-filters {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}
.jade-snap-filter-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 27px;
  padding: 0 9px;
  border-radius: 7px;
  font-size: 12px;
  font-weight: 500;
  background: var(--sn-panel-bg);
  border: 1px solid var(--sn-divider);
  color: var(--sn-muted);
  cursor: pointer;
  transition: all 120ms ease;
}
.jade-snap-filter-btn:hover {
  color: var(--sn-text);
  border-color: var(--sn-border);
}
.jade-snap-filter-btn.is-active {
  background: var(--sn-emerald-soft);
  border-color: var(--sn-emerald-border);
  color: var(--sn-emerald-text);
  font-weight: 600;
}
.jade-snap-filter-cnt {
  font-size: 11px;
  padding: 0 5px;
  border-radius: 999px;
  background: var(--sn-sub-bg);
  color: var(--sn-text-soft);
  font-variant-numeric: tabular-nums;
}
.jade-snap-filter-btn.is-active .jade-snap-filter-cnt {
  background: var(--sn-emerald);
  color: var(--sn-emerald-fg);
}
.jade-snap-file-search {
  width: 100%;
  height: 32px;
  padding: 0 11px;
  border-radius: 8px;
  font-size: 12px;
  background: var(--sn-input-bg);
  color: var(--sn-text);
  border: 1px solid var(--sn-border);
  outline: none;
  box-sizing: border-box;
}
.jade-snap-file-search:focus {
  border-color: var(--sn-emerald);
}
.jade-snap-file-search::placeholder {
  color: var(--sn-muted);
}
.jade-snap-files-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 10px 10px 14px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.jade-snap-file-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 10px;
  border-radius: 8px;
  background: transparent;
  border: 1px solid transparent;
  cursor: pointer;
  text-align: left;
  width: 100%;
  box-sizing: border-box;
  transition: background-color 100ms ease, border-color 100ms ease;
}
.jade-snap-file-row:hover {
  background: var(--sn-card-hover);
}
.jade-snap-file-row.is-active {
  background: var(--sn-panel-bg);
  border-color: var(--sn-border);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06);
}
.jade-snap-badge {
  width: 20px;
  height: 20px;
  border-radius: 5px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 700;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  flex-shrink: 0;
}
.jade-snap-badge.is-A {
  background: var(--sn-emerald-soft);
  color: var(--sn-emerald-text);
  border: 1px solid var(--sn-emerald-border);
}
.jade-snap-badge.is-M {
  background: var(--sn-amber-soft);
  color: var(--sn-amber-text);
  border: 1px solid var(--sn-amber-border);
}
.jade-snap-badge.is-D {
  background: var(--sn-rose-soft);
  color: var(--sn-rose-text);
  border: 1px solid var(--sn-rose-border);
}
.jade-snap-badge.is-U {
  background: var(--sn-sub-bg);
  color: var(--sn-muted);
  border: 1px solid var(--sn-divider);
}
.jade-snap-file-path {
  flex: 1;
  min-width: 0;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--sn-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.jade-snap-file-stats {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11.5px;
  font-weight: 600;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}
.jade-snap-file-stats .sn-s-add { color: var(--sn-emerald-text); }
.jade-snap-file-stats .sn-s-del { color: var(--sn-rose-text); }

/* Column 3: Visual Diff Viewer */
.jade-snap-diff-col {
  display: flex;
  flex-direction: column;
  min-height: 0;
  min-width: 0;
  background: var(--sn-diff-bg);
  overflow: hidden;
}
.jade-snap-diff-head {
  padding: 12px 16px;
  border-bottom: 1px solid var(--sn-divider);
  background: var(--sn-panel-bg);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: nowrap;
  flex-shrink: 0;
}
.jade-snap-diff-file-meta {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
.jade-snap-diff-path {
  font-size: 14px;
  font-weight: 600;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: var(--sn-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.jade-snap-sha-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  align-self: flex-start;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
}
.jade-snap-sha-badge.is-ok {
  background: var(--sn-emerald-soft);
  border: 1px solid var(--sn-emerald-border);
  color: var(--sn-emerald-text);
}
.jade-snap-sha-badge.is-bad {
  background: var(--sn-rose-soft);
  border: 1px solid var(--sn-rose-border);
  color: var(--sn-rose-text);
}
.jade-snap-sha-badge.is-neutral {
  background: var(--sn-sub-bg);
  border: 1px solid var(--sn-divider);
  color: var(--sn-muted);
}
.jade-snap-diff-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
.jade-snap-restore-copy-btn {
  height: 32px;
  padding: 0 13px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 600;
  background: var(--sn-sub-bg);
  border: 1px solid var(--sn-border);
  color: var(--sn-text);
  cursor: pointer;
  white-space: nowrap;
}
.jade-snap-restore-copy-btn:hover:not(:disabled) {
  background: var(--sn-card-hover);
  border-color: var(--sn-text-soft);
}
.jade-snap-restore-overwrite-btn {
  height: 32px;
  padding: 0 13px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 600;
  background: var(--sn-emerald-soft);
  border: 1px solid var(--sn-emerald-border);
  color: var(--sn-emerald-text);
  cursor: pointer;
  white-space: nowrap;
}
.jade-snap-restore-overwrite-btn:hover:not(:disabled) {
  background: var(--sn-emerald);
  color: var(--sn-emerald-fg);
}
.jade-snap-restore-copy-btn:disabled,
.jade-snap-restore-overwrite-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.jade-snap-dirty-banner {
  margin: 10px 18px 0;
  padding: 9px 13px;
  border-radius: 8px;
  font-size: 12px;
  background: var(--sn-warn-bg);
  border: 1px solid var(--sn-warn-border);
  color: var(--sn-warn-fg);
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.jade-snap-diff-view {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 12px 0 20px;
  font-family: "JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12.5px;
  line-height: 1.65;
}
.jade-snap-diff-row {
  display: grid;
  grid-template-columns: 44px 44px 22px minmax(0, 1fr);
  align-items: baseline;
  padding: 1px 16px 1px 8px;
  min-height: 22px;
}
.jade-snap-diff-row.is-del {
  background: var(--sn-diff-del-bg);
  color: var(--sn-diff-del-fg);
}
.jade-snap-diff-row.is-add {
  background: var(--sn-diff-add-bg);
  color: var(--sn-diff-add-fg);
}
.jade-snap-diff-row.is-context {
  color: var(--sn-text-soft);
}
.jade-snap-ln {
  text-align: right;
  padding-right: 10px;
  color: var(--sn-diff-gutter);
  user-select: none;
  font-variant-numeric: tabular-nums;
  font-size: 11.5px;
}
.jade-snap-diff-row.is-del .jade-snap-ln { color: var(--sn-diff-del-num); }
.jade-snap-diff-row.is-add .jade-snap-ln { color: var(--sn-diff-add-num); }
.jade-snap-sign {
  text-align: center;
  font-weight: 700;
  user-select: none;
}
.jade-snap-diff-row.is-del .jade-snap-sign { color: var(--sn-diff-del-num); }
.jade-snap-diff-row.is-add .jade-snap-sign { color: var(--sn-diff-add-num); }
.jade-snap-code {
  white-space: pre-wrap;
  word-break: break-word;
}

/* Empty States */
.jade-snap-empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 36px 24px;
  gap: 10px;
  color: var(--sn-muted);
}
.jade-snap-empty-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--sn-text);
}
.jade-snap-empty-sub {
  font-size: 12.5px;
  max-width: 380px;
  line-height: 1.6;
}
`
  document.head.appendChild(st)
}

class AutoSnapEngine {
  private listData: SnapListResponse | null = null
  private diffData: SnapDiffResponse | null = null
  private selectedSnapId = ''
  private selectedFile = ''
  private filterKind: 'all' | 'added' | 'modified' | 'deleted' = 'all'
  private searchQuery = ''
  private labelDraft = ''
  private pendingDeleteId = ''
  private loadingList = false
  private loadingDiff = false
  private creating = false
  private restoring = false
  private toastKind: '' | 'ok' | 'err' | 'warn' = ''
  private toastText = ''
  private toastOpenPath = ''
  private listSeq = 0
  private diffSeq = 0

  private getStore(): any {
    return (globalThis as any).__autoJadeStore ?? null
  }

  private getApp(): any {
    return (globalThis as any).__autoJadeApp ?? null
  }

  private getHost(): HTMLElement | null {
    return document.querySelector('.jade-snap-overlay .jade-snap-host') as HTMLElement | null
  }

  public isOpen(): boolean {
    const st = this.getStore()
    return Boolean(st && unrefVal<boolean>(st.snapshots_open))
  }

  private isFileOpenAndDirty(relPath: string): boolean {
    const target = normPath(relPath)
    if (!target) return false
    const st = this.getStore()
    if (!st) return false
    const activePath = normPath(String(unrefVal(st.active_path) ?? ''))
    const activeDirty = Boolean(unrefVal(st.active_dirty))
    if (activePath === target && activeDirty) return true
    const tabs: any[] = unrefVal(st.tabs) ?? []
    if (Array.isArray(tabs)) {
      for (const tb of tabs) {
        if (tb && normPath(String(tb.path ?? '')) === target && Boolean(tb.dirty)) {
          return true
        }
      }
    }
    return false
  }

  private isFileOpenClean(relPath: string): boolean {
    const target = normPath(relPath)
    if (!target) return false
    const st = this.getStore()
    if (!st) return false
    const tabs: any[] = unrefVal(st.tabs) ?? []
    if (Array.isArray(tabs)) {
      for (const tb of tabs) {
        if (tb && normPath(String(tb.path ?? '')) === target && !Boolean(tb.dirty)) {
          return true
        }
      }
    }
    return false
  }

  public isExternalModalFocused(e?: KeyboardEvent): boolean {
    const st = this.getStore()
    const app = this.getApp()
    if (st) {
      if (Boolean(unrefVal(st.pub_open))) return true
      if (Boolean(unrefVal(st.tpl_open))) return true
      if (Boolean(unrefVal(st.hybrid_open))) return true
      if (Boolean(unrefVal(st.migrate_open))) return true
      if (Boolean(unrefVal(st.doc_find_open))) return true
    }
    if (app && Boolean(unrefVal(app.cmd_open))) return true
    if (app && Boolean(unrefVal(app.ctx_open))) return true
    const dialogs = Array.from(document.querySelectorAll('[role="dialog"], [role="alertdialog"]')) as HTMLElement[]
    for (const dlg of dialogs) {
      if (dlg.getAttribute('data-state') === 'closed') continue
      const r = dlg.getBoundingClientRect()
      if (r.width > 0 && r.height > 0) return true
    }
    const targets: (HTMLElement | null)[] = [
      document.activeElement as HTMLElement | null,
      (e?.target as HTMLElement | null) ?? null,
    ]
    for (const el of targets) {
      if (!el) continue
      if (el.closest('.jade-snap-overlay')) continue
      const tag = String(el.tagName || '').toUpperCase()
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
      if (el.isContentEditable && !el.closest('.cm-editor')) return true
    }
    return false
  }

  private blurBackgroundEditor(): void {
    try {
      const ae = document.activeElement as HTMLElement | null
      if (ae && ae.closest('.cm-editor')) {
        ae.blur()
      }
    } catch {}
  }

  private focusShell(): void {
    this.blurBackgroundEditor()
    try {
      const shell = document.querySelector('.jade-snap-overlay .jade-snap-shell') as HTMLElement | null
      if (shell) {
        shell.focus({ preventScroll: true })
      }
    } catch {}
  }

  public onOpenOrRefresh(isOpening: boolean): void {
    ensureStyles()
    if (isOpening) {
      this.toastKind = ''
      this.toastText = ''
      this.toastOpenPath = ''
      this.pendingDeleteId = ''
      this.blurBackgroundEditor()
    }
    this.rerenderIfMounted()
    if (isOpening) {
      this.focusShell()
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => {
          if (this.isOpen() && !this.isExternalModalFocused()) {
            const ae = document.activeElement as HTMLElement | null
            if (!ae || ae === document.body || Boolean(ae.closest('.cm-editor'))) {
              this.focusShell()
            }
          }
        })
      }
    }
    void this.refreshList(isOpening)
  }

  public async refreshList(preserveSelection = true): Promise<void> {
    const seq = ++this.listSeq
    this.loadingList = true
    this.rerenderIfMounted()
    try {
      const resp = (await apiGetJson('/api/snapshots_list')) as SnapListResponse
      if (seq !== this.listSeq) return
      if (!resp || resp.ok === false) {
        this.toastKind = 'err'
        this.toastText = resp?.error || '读取快照时间轴失败'
      } else {
        this.listData = resp
        const snaps = resp.snapshots ?? []
        if (snaps.length === 0) {
          this.selectedSnapId = ''
          this.selectedFile = ''
          this.diffData = null
        } else {
          if (!preserveSelection || !snaps.some((s) => s.snap_id === this.selectedSnapId)) {
            this.selectedSnapId = snaps[0].snap_id
          }
          await this.loadDiff(this.selectedSnapId, this.selectedFile)
        }
      }
    } catch (err: any) {
      if (seq !== this.listSeq) return
      this.toastKind = 'err'
      this.toastText = String(err?.message ?? err ?? '读取快照时间轴异常')
    } finally {
      if (seq === this.listSeq) {
        this.loadingList = false
        this.rerenderIfMounted()
      }
    }
  }

  public async loadDiff(snapId: string, filePath: string): Promise<void> {
    if (!snapId) {
      this.diffData = null
      this.selectedFile = ''
      this.rerenderIfMounted()
      return
    }
    const seq = ++this.diffSeq
    this.loadingDiff = true
    this.rerenderIfMounted()
    try {
      const firstResp = (await apiPostJson('/api/snapshot_diff', {
        snap_id: snapId,
        compare_snap_id: '',
        file_path: filePath || '',
      })) as SnapDiffResponse
      if (seq !== this.diffSeq) return
      if (!firstResp || firstResp.ok === false) {
        this.diffData = null
        this.toastKind = 'err'
        this.toastText = firstResp?.error || '读取快照差异失败'
        return
      }
      this.diffData = firstResp
      const changedFiles = (firstResp.files ?? []).filter((f) => f.status !== 'unchanged')
      // Auto-select first changed file if none selected or previously selected file is no longer present
      const targetFile =
        filePath && (firstResp.files ?? []).some((f) => f.path === filePath)
          ? filePath
          : changedFiles[0]?.path ?? firstResp.files?.[0]?.path ?? ''

      this.selectedFile = targetFile
      if (targetFile && (!firstResp.file_detail || firstResp.file_detail.path !== targetFile)) {
        const detailResp = (await apiPostJson('/api/snapshot_diff', {
          snap_id: snapId,
          compare_snap_id: '',
          file_path: targetFile,
        })) as SnapDiffResponse
        if (seq !== this.diffSeq) return
        if (detailResp && detailResp.ok) {
          this.diffData = detailResp
        }
      }
    } catch (err: any) {
      if (seq !== this.diffSeq) return
      this.toastKind = 'err'
      this.toastText = String(err?.message ?? err ?? '计算差异异常')
    } finally {
      if (seq === this.diffSeq) {
        this.loadingDiff = false
        this.rerenderIfMounted()
      }
    }
  }

  public async createSnapshot(): Promise<void> {
    if (this.creating) return
    this.creating = true
    this.toastKind = ''
    this.toastText = ''
    this.toastOpenPath = ''
    this.rerenderIfMounted()
    try {
      const resp = await apiPostJson('/api/snapshot_create', { label: this.labelDraft })
      if (!resp || resp.ok === false) {
        this.toastKind = 'err'
        this.toastText = resp?.error || '创建快照失败'
      } else {
        this.labelDraft = ''
        this.selectedSnapId = String(resp.snap_id || '')
        this.selectedFile = ''
        this.toastKind = 'ok'
        this.toastText = `已创建快照「${resp.label}」（捕获 ${resp.file_count} 篇文档，复用 ${resp.reused_blobs} 个去重块）`
        await this.refreshList(true)
      }
    } catch (err: any) {
      this.toastKind = 'err'
      this.toastText = String(err?.message ?? err ?? '创建快照异常')
    } finally {
      this.creating = false
      this.rerenderIfMounted()
      this.focusShell()
    }
  }

  public async deleteSnapshot(snapId: string): Promise<void> {
    if (!snapId) return
    this.pendingDeleteId = ''
    try {
      const resp = await apiPostJson('/api/snapshot_delete', { snap_id: snapId })
      if (!resp || resp.ok === false) {
        this.toastKind = 'err'
        this.toastText = resp?.error || '删除快照失败'
      } else {
        this.toastKind = 'ok'
        this.toastText = resp.gc_skipped
          ? '已删除快照清单（存在损坏清单，已安全跳过数据块回收）'
          : `已删除快照并回收 ${resp.gc_removed} 个无引用数据块（释放 ${formatBytes(resp.gc_freed_bytes || 0)}）`
        if (this.selectedSnapId === snapId) {
          this.selectedSnapId = ''
          this.selectedFile = ''
        }
        await this.refreshList(true)
      }
    } catch (err: any) {
      this.toastKind = 'err'
      this.toastText = String(err?.message ?? err ?? '删除快照异常')
    } finally {
      this.rerenderIfMounted()
    }
  }

  public async restoreCopy(): Promise<void> {
    if (this.restoring || !this.selectedSnapId || !this.selectedFile) return
    const det = this.diffData?.file_detail
    if (!det || !det.in_snapshot || det.blob_corrupt) return
    this.restoring = true
    this.toastKind = ''
    this.toastText = ''
    this.toastOpenPath = ''
    this.rerenderIfMounted()
    try {
      const resp = await apiPostJson('/api/snapshot_restore_file', {
        snap_id: this.selectedSnapId,
        path: this.selectedFile,
        mode: 'copy',
        target_path: '',
        expected_version: '',
      })
      if (!resp || resp.ok === false) {
        this.toastKind = 'err'
        this.toastText = resp?.error || '恢复为新副本失败'
      } else {
        const rp = String(resp.restored_path || '')
        this.toastKind = 'ok'
        this.toastText = `已通过 SHA-256 校验并排他创建新副本：${rp}`
        this.toastOpenPath = rp
        this.getApp()?.ActSnapshotsRefreshWs?.()
        await this.refreshList(true)
      }
    } catch (err: any) {
      this.toastKind = 'err'
      this.toastText = String(err?.message ?? err ?? '恢复副本请求异常')
    } finally {
      this.restoring = false
      this.rerenderIfMounted()
    }
  }

  public async restoreOverwrite(): Promise<void> {
    if (this.restoring || !this.selectedSnapId || !this.selectedFile) return
    const det = this.diffData?.file_detail
    if (!det || !det.in_snapshot || det.blob_corrupt) return

    // STRICT DIRTY TAB PROTECTION: NEVER silently overwrite an open dirty editor tab!
    if (this.isFileOpenAndDirty(this.selectedFile)) {
      this.toastKind = 'warn'
      this.toastText = `已拦截覆盖恢复：「${this.selectedFile}」在编辑器中存在未保存修改，请先保存/放弃或使用「恢复为新副本」`
      this.toastOpenPath = ''
      this.rerenderIfMounted()
      return
    }

    this.restoring = true
    this.toastKind = ''
    this.toastText = ''
    this.toastOpenPath = ''
    this.rerenderIfMounted()
    try {
      const resp = await apiPostJson('/api/snapshot_restore_file', {
        snap_id: this.selectedSnapId,
        path: this.selectedFile,
        mode: 'overwrite',
        target_path: '',
        expected_version: det.exists_on_disk ? det.current_version : '',
      })
      if (!resp || resp.ok === false) {
        this.toastKind = 'err'
        this.toastText =
          resp?.status === 'conflict'
            ? '磁盘文件已发生变化（expected_version 冲突），已安全中止覆盖并刷新差异'
            : resp?.error || '安全恢复到当前文件失败'
        await this.loadDiff(this.selectedSnapId, this.selectedFile)
      } else {
        const rp = String(resp.restored_path || this.selectedFile)
        const newVer = String(resp.version || '')
        const newBody = typeof resp.content === 'string' ? resp.content : null
        // Sync open clean tab without setting dirty flag!
        if (newBody !== null && this.isFileOpenClean(rp)) {
          this.getStore()?.BaseSyncCleanTab?.(rp, newBody, newVer)
        }
        this.getApp()?.ActSnapshotsRefreshWs?.()
        this.toastKind = 'ok'
        this.toastText =
          resp.status === 'restored-recreated'
            ? `已通过 SHA-256 校验并重建已删除文件：${rp}`
            : `已安全恢复「${rp}」（覆写前版本已自动暂存至本地版本历史）`
        this.toastOpenPath = rp
        await this.refreshList(true)
      }
    } catch (err: any) {
      this.toastKind = 'err'
      this.toastText = String(err?.message ?? err ?? '安全恢复请求异常')
    } finally {
      this.restoring = false
      this.rerenderIfMounted()
    }
  }

  public handleKeydown(e: KeyboardEvent): boolean {
    if (!this.isOpen()) return false
    if (this.isExternalModalFocused(e)) return false
    if (e.ctrlKey || e.metaKey || e.altKey) return false

    this.blurBackgroundEditor()

    const ae = document.activeElement as HTMLElement | null
    const inSnapInput = Boolean(
      ae &&
        ae.closest('.jade-snap-overlay') &&
        (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA'),
    )

    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      if (this.pendingDeleteId) {
        this.pendingDeleteId = ''
        this.rerenderIfMounted()
        this.focusShell()
        return true
      }
      this.getApp()?.ActSnapshotsClose?.()
      return true
    }

    if (inSnapInput) {
      // Allow typing normally inside AutoSnap's own inputs
      return false
    }
    return false
  }

  private getFilteredFiles(): SnapDiffFileItem[] {
    const all = (this.diffData?.files ?? []).filter((f) => f.status !== 'unchanged')
    const q = this.searchQuery.trim().toLowerCase()
    return all.filter((f) => {
      if (this.filterKind !== 'all' && f.status !== this.filterKind) return false
      if (q && !f.path.toLowerCase().includes(q)) return false
      return true
    })
  }

  private renderFilesListHtml(): string {
    const snaps = this.listData?.snapshots ?? []
    if (snaps.length === 0) {
      return `<div class="jade-snap-empty"><div class="jade-snap-empty-title">暂无快照</div><div class="jade-snap-empty-sub">在顶部输入里程碑备注并点击「+ 创建快照」，即可生成 SHA-256 去重整库快照。</div></div>`
    }
    if (this.loadingDiff && !this.diffData) {
      return `<div class="jade-snap-empty"><div class="jade-snap-empty-sub">正在计算多文件差异…</div></div>`
    }
    const changed = (this.diffData?.files ?? []).filter((f) => f.status !== 'unchanged')
    const filtered = this.getFilteredFiles()
    if (changed.length === 0) {
      return `<div class="jade-snap-empty"><div class="jade-snap-empty-title">工作区完全一致</div><div class="jade-snap-empty-sub">当前工作区所有文档与该快照 SHA-256 逐字节一致，无任何变更。</div></div>`
    }
    if (filtered.length === 0) {
      return `<div class="jade-snap-empty"><div class="jade-snap-empty-sub">无匹配当前筛选条件的变更文件</div></div>`
    }
    return filtered
      .map((f) => {
        const badge = f.status === 'added' ? 'A' : f.status === 'modified' ? 'M' : 'D'
        const activeCls = f.path === this.selectedFile ? ' is-active' : ''
        const statsParts: string[] = []
        if (f.added_lines > 0) statsParts.push(`<span class="sn-s-add">+${f.added_lines}</span>`)
        if (f.deleted_lines > 0) statsParts.push(`<span class="sn-s-del">-${f.deleted_lines}</span>`)
        if (f.blob_corrupt) statsParts.push(`<span class="sn-s-del">损坏</span>`)
        return `
          <button type="button" class="jade-snap-file-row${activeCls}" data-file-path="${escapeHtml(f.path)}" data-file-status="${escapeHtml(f.status)}">
            <span class="jade-snap-badge is-${badge}">${badge}</span>
            <span class="jade-snap-file-path" title="${escapeHtml(f.path)}">${escapeHtml(f.path)}</span>
            <span class="jade-snap-file-stats">${statsParts.join('')}</span>
          </button>
        `
      })
      .join('')
  }

  private wireFileRowClicks(host: HTMLElement): void {
    host.querySelectorAll('.jade-snap-file-row').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fp = (btn as HTMLElement).getAttribute('data-file-path') || ''
        if (fp && this.selectedSnapId) {
          this.selectedFile = fp
          void this.loadDiff(this.selectedSnapId, fp)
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
    const list = this.listData
    const snaps = list?.snapshots ?? []
    const storageLabel = formatBytes(list?.storage_bytes ?? 0)
    const ld = list?.latest_delta ?? { added: 0, modified: 0, deleted: 0, unchanged: 0 }
    const sum = this.diffData?.summary ?? { added: 0, modified: 0, deleted: 0, unchanged: 0, changed: 0 }
    const changedTotal = sum.added + sum.modified + sum.deleted
    const detail = this.diffData?.file_detail ?? null
    const selectedDirty = this.selectedFile ? this.isFileOpenAndDirty(this.selectedFile) : false

    // Preserve focus state if user is currently typing in AutoSnap input
    const prevAe = document.activeElement as HTMLInputElement | null
    const prevFocusClass = prevAe?.classList.contains('jade-snap-label-input')
      ? 'label'
      : prevAe?.classList.contains('jade-snap-file-search')
        ? 'search'
        : ''
    const prevSelStart = prevFocusClass ? prevAe?.selectionStart ?? null : null

    const banners: string[] = []
    if (list && list.corrupt_count > 0) {
      banners.push(`
        <div class="jade-snap-banner is-warn" role="alert">
          <span>⚠ 检测到 ${list.corrupt_count} 份损坏快照清单，已自动隔离跳过，不影响其余有效快照与工作区文档。</span>
        </div>
      `)
    }
    if (this.toastText) {
      const cls = this.toastKind === 'ok' ? 'is-ok' : this.toastKind === 'warn' ? 'is-warn' : 'is-err'
      const openBtn = this.toastOpenPath
        ? `<button type="button" class="jade-snap-banner-link" data-open-doc="${escapeHtml(this.toastOpenPath)}">打开文档 ↗</button>`
        : ''
      banners.push(`
        <div class="jade-snap-banner ${cls}" role="status">
          <span>${escapeHtml(this.toastText)}</span>
          ${openBtn}
        </div>
      `)
    }

    const timelineHtml =
      snaps.length === 0
        ? `<div class="jade-snap-empty"><div class="jade-snap-empty-title">尚无快照记录</div><div class="jade-snap-empty-sub">零 .git 污染，内容寻址 SHA-256 自动去重，随时创建首个知识库里程碑。</div></div>`
        : snaps
            .map((s) => {
              const isActive = s.snap_id === this.selectedSnapId
              const isConfirming = this.pendingDeleteId === s.snap_id
              const confirmBar = isConfirming
                ? `
                  <div class="jade-snap-del-confirm-bar">
                    <button type="button" class="jade-snap-del-cancel" data-del-cancel="${escapeHtml(s.snap_id)}">取消</button>
                    <button type="button" class="jade-snap-del-confirm" data-del-confirm="${escapeHtml(s.snap_id)}">确认删除</button>
                  </div>
                `
                : ''
              return `
                <div class="jade-snap-tl-row${isActive ? ' is-active' : ''}" data-snap-id="${escapeHtml(s.snap_id)}">
                  <div class="jade-snap-tl-rail">
                    <span class="jade-snap-tl-dot"></span>
                    <span class="jade-snap-tl-line"></span>
                  </div>
                  <div class="jade-snap-card" data-select-snap="${escapeHtml(s.snap_id)}">
                    <div class="jade-snap-card-top">
                      <span class="jade-snap-card-label">${escapeHtml(s.label)}</span>
                      <button type="button" class="jade-snap-del-trigger" data-del-trigger="${escapeHtml(s.snap_id)}" title="删除此快照（不触碰工作区文档）" aria-label="删除快照">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>
                      </button>
                    </div>
                    <div class="jade-snap-card-meta">
                      <span>${escapeHtml(formatSnapTime(s.created_at, s.created_at_ms))}</span>
                      <span class="jade-snap-count-pill">${s.file_count} 篇</span>
                    </div>
                    ${confirmBar}
                  </div>
                </div>
              `
            })
            .join('')

    let diffColHtml = ''
    if (!detail) {
      diffColHtml = `
        <div class="jade-snap-empty">
          <div class="jade-snap-empty-title">选择变更文件查看可视化 Diff</div>
          <div class="jade-snap-empty-sub">在左侧选择快照并在中间栏点击任意变更文件，即可核验 SHA-256 完整性、逐行审阅差异并执行安全恢复。</div>
        </div>
      `
    } else {
      let shaBadgeHtml = ''
      if (detail.in_snapshot) {
        if (detail.blob_corrupt) {
          shaBadgeHtml = `<span class="jade-snap-sha-badge is-bad" data-sha-status="corrupt">⚠ SHA-256 校验失败 · 已阻断恢复</span>`
        } else if (detail.blob_verified) {
          shaBadgeHtml = `<span class="jade-snap-sha-badge is-ok" data-sha-status="verified">✓ SHA-256 校验通过</span>`
        }
      } else {
        shaBadgeHtml = `<span class="jade-snap-sha-badge is-neutral" data-sha-status="added-only">快照后新增 · 该快照无历史版本</span>`
      }

      const canRestore = detail.in_snapshot && !detail.blob_corrupt && !this.restoring
      const canOverwrite = canRestore && !selectedDirty
      const actionsHtml = detail.in_snapshot
        ? `
          <div class="jade-snap-diff-actions">
            <button type="button" class="jade-snap-restore-copy-btn" ${canRestore ? '' : 'disabled'}>恢复为新副本</button>
            <button type="button" class="jade-snap-restore-overwrite-btn" ${canOverwrite ? '' : 'disabled'} title="${selectedDirty ? '当前文件有未保存修改，已禁止覆盖恢复' : '先暂存本地版本历史再经 PLAN-044 乐观锁原子恢复'}">安全恢复到当前文件</button>
          </div>
        `
        : ''

      const dirtyBannerHtml =
        selectedDirty && detail.in_snapshot
          ? `
            <div class="jade-snap-dirty-banner" role="alert">
              <span>⚠ 当前文件在编辑器中有未保存修改，已拦截「安全恢复到当前文件」以防数据丢失。请先保存/放弃草稿，或点击「恢复为新副本」。</span>
            </div>
          `
          : ''

      let diffBodyHtml = ''
      if (detail.blob_corrupt) {
        diffBodyHtml = `
          <div class="jade-snap-empty">
            <div class="jade-snap-empty-title">快照数据块完整性校验失败</div>
            <div class="jade-snap-empty-sub">${escapeHtml(detail.error || '快照数据块已损坏或被外部篡改，为防止静默恢复坏数据已拒绝读取。')}</div>
          </div>
        `
      } else if (!detail.lines || detail.lines.length === 0) {
        diffBodyHtml = `<div class="jade-snap-empty"><div class="jade-snap-empty-sub">空文件（0 行）</div></div>`
      } else {
        diffBodyHtml = `
          <div class="jade-snap-diff-view">
            ${detail.lines
              .map((ln) => {
                const sign = ln.kind === 'add' ? '+' : ln.kind === 'del' ? '-' : ' '
                const oldNum = ln.old_line > 0 ? String(ln.old_line) : ''
                const newNum = ln.new_line > 0 ? String(ln.new_line) : ''
                return `
                  <div class="jade-snap-diff-row is-${ln.kind}" data-diff-kind="${ln.kind}">
                    <span class="jade-snap-ln">${oldNum}</span>
                    <span class="jade-snap-ln">${newNum}</span>
                    <span class="jade-snap-sign">${sign}</span>
                    <span class="jade-snap-code">${escapeHtml(ln.text)}</span>
                  </div>
                `
              })
              .join('')}
          </div>
        `
      }

      diffColHtml = `
        <div class="jade-snap-diff-head">
          <div class="jade-snap-diff-file-meta">
            <div class="jade-snap-diff-path" title="${escapeHtml(detail.path)}">${escapeHtml(detail.path)}</div>
            ${shaBadgeHtml}
          </div>
          ${actionsHtml}
        </div>
        ${dirtyBannerHtml}
        ${diffBodyHtml}
      `
    }

    host.innerHTML = `
      <div class="jade-snap-shell" tabindex="-1">
        <div class="jade-snap-header">
          <div class="jade-snap-header-top">
            <div class="jade-snap-brand">
              <span class="jade-snap-brand-icon" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>
              </span>
              <span class="jade-snap-title">AutoSnap 知识库安全快照</span>
            </div>
            <button type="button" class="jade-snap-close-btn" aria-label="关闭 AutoSnap">ESC</button>
          </div>
          <div class="jade-snap-header-bar">
            <div class="jade-snap-create-group">
              <input type="text" class="jade-snap-label-input" value="${escapeHtml(this.labelDraft)}" placeholder="输入快照里程碑备注（如：重构知识架构前）…" aria-label="快照里程碑备注" />
              <button type="button" class="jade-snap-create-btn" ${this.creating ? 'disabled' : ''}>+ 创建快照</button>
            </div>
            <div class="jade-snap-kpis">
              <span class="jade-snap-kpi jade-snap-kpi-storage">${snaps.length} 个快照 · 去重占用 ${escapeHtml(storageLabel)}</span>
              <span class="jade-snap-kpi jade-snap-kpi-delta">相对最新 <span class="sn-c-add">+${ld.added} 新增</span> · <span class="sn-c-mod">~${ld.modified} 修改</span> · <span class="sn-c-del">-${ld.deleted} 删除</span></span>
            </div>
          </div>
        </div>
        ${banners.join('')}
        <div class="jade-snap-body">
          <div class="jade-snap-timeline-col">
            <div class="jade-snap-col-head"><span>快照时间轴 (${snaps.length})</span></div>
            <div class="jade-snap-timeline-list">${timelineHtml}</div>
          </div>
          <div class="jade-snap-files-col">
            <div class="jade-snap-files-controls">
              <div class="jade-snap-filters" role="tablist">
                <button type="button" class="jade-snap-filter-btn${this.filterKind === 'all' ? ' is-active' : ''}" data-filter="all">全部 <span class="jade-snap-filter-cnt">${changedTotal}</span></button>
                <button type="button" class="jade-snap-filter-btn${this.filterKind === 'added' ? ' is-active' : ''}" data-filter="added">新增 <span class="jade-snap-filter-cnt">${sum.added}</span></button>
                <button type="button" class="jade-snap-filter-btn${this.filterKind === 'modified' ? ' is-active' : ''}" data-filter="modified">修改 <span class="jade-snap-filter-cnt">${sum.modified}</span></button>
                <button type="button" class="jade-snap-filter-btn${this.filterKind === 'deleted' ? ' is-active' : ''}" data-filter="deleted">删除 <span class="jade-snap-filter-cnt">${sum.deleted}</span></button>
              </div>
              <input type="text" class="jade-snap-file-search" value="${escapeHtml(this.searchQuery)}" placeholder="搜索变更文件..." aria-label="搜索变更文件" />
            </div>
            <div class="jade-snap-files-list">${this.renderFilesListHtml()}</div>
          </div>
          <div class="jade-snap-diff-col">
            ${diffColHtml}
          </div>
        </div>
      </div>
    `

    // Wire events
    const closeBtn = host.querySelector('.jade-snap-close-btn') as HTMLButtonElement | null
    closeBtn?.addEventListener('click', () => {
      this.getApp()?.ActSnapshotsClose?.()
    })

    const labelInp = host.querySelector('.jade-snap-label-input') as HTMLInputElement | null
    labelInp?.addEventListener('input', () => {
      this.labelDraft = labelInp.value
    })
    labelInp?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && !ev.isComposing) {
        ev.preventDefault()
        void this.createSnapshot()
      }
    })

    const createBtn = host.querySelector('.jade-snap-create-btn') as HTMLButtonElement | null
    createBtn?.addEventListener('click', () => {
      void this.createSnapshot()
    })

    host.querySelectorAll('.jade-snap-banner-link').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dp = (btn as HTMLElement).getAttribute('data-open-doc') || ''
        if (dp) this.getApp()?.ActSnapshotsOpenDoc?.(dp)
      })
    })

    host.querySelectorAll('.jade-snap-card').forEach((card) => {
      card.addEventListener('click', (ev) => {
        const t = ev.target as HTMLElement | null
        if (t?.closest('.jade-snap-del-trigger, .jade-snap-del-confirm, .jade-snap-del-cancel')) return
        const sid = (card as HTMLElement).getAttribute('data-select-snap') || ''
        if (sid && sid !== this.selectedSnapId) {
          this.selectedSnapId = sid
          this.selectedFile = ''
          this.pendingDeleteId = ''
          void this.loadDiff(sid, '')
        }
      })
    })

    host.querySelectorAll('.jade-snap-del-trigger').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation()
        const sid = (btn as HTMLElement).getAttribute('data-del-trigger') || ''
        this.pendingDeleteId = this.pendingDeleteId === sid ? '' : sid
        this.rerenderIfMounted()
      })
    })

    host.querySelectorAll('.jade-snap-del-cancel').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation()
        this.pendingDeleteId = ''
        this.rerenderIfMounted()
      })
    })

    host.querySelectorAll('.jade-snap-del-confirm').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation()
        const sid = (btn as HTMLElement).getAttribute('data-del-confirm') || ''
        if (sid) void this.deleteSnapshot(sid)
      })
    })

    host.querySelectorAll('.jade-snap-filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fk = (btn as HTMLElement).getAttribute('data-filter') as any
        if (fk === 'all' || fk === 'added' || fk === 'modified' || fk === 'deleted') {
          this.filterKind = fk
          this.rerenderIfMounted()
        }
      })
    })

    const searchInp = host.querySelector('.jade-snap-file-search') as HTMLInputElement | null
    searchInp?.addEventListener('input', () => {
      this.searchQuery = searchInp.value
      const listEl = host.querySelector('.jade-snap-files-list') as HTMLElement | null
      if (listEl) {
        listEl.innerHTML = this.renderFilesListHtml()
        this.wireFileRowClicks(host)
      }
    })

    this.wireFileRowClicks(host)

    const copyBtn = host.querySelector('.jade-snap-restore-copy-btn') as HTMLButtonElement | null
    copyBtn?.addEventListener('click', () => {
      void this.restoreCopy()
    })

    const owBtn = host.querySelector('.jade-snap-restore-overwrite-btn') as HTMLButtonElement | null
    owBtn?.addEventListener('click', () => {
      void this.restoreOverwrite()
    })

    // Restore focus cleanly without leaking back to hidden background .cm-editor
    if (prevFocusClass === 'label' && labelInp) {
      labelInp.focus({ preventScroll: true })
      if (prevSelStart !== null) {
        try { labelInp.setSelectionRange(prevSelStart, prevSelStart) } catch {}
      }
    } else if (prevFocusClass === 'search' && searchInp) {
      searchInp.focus({ preventScroll: true })
      if (prevSelStart !== null) {
        try { searchInp.setSelectionRange(prevSelStart, prevSelStart) } catch {}
      }
    } else if (this.isOpen() && !this.isExternalModalFocused()) {
      const ae = document.activeElement as HTMLElement | null
      if (!ae || ae === document.body || Boolean(ae.closest('.cm-editor'))) {
        this.focusShell()
      }
    }
  }
}

export function installAutoSnapBridge(): void {
  const g = globalThis as any
  if (g.__autoJadeSnapEngine) return
  ensureStyles()
  g.__autoJadeSnapEngine = new AutoSnapEngine()
}
