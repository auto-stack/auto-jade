// autopulse-client.ts — PLAN-071 AutoPulse Knowledge Base Analytics, 365-Day Writing Heatmap
// & Knowledge Centrality Dashboard Client Engine.
//
// Drives the full-stage AutoPulse overlay (.jade-pulse-overlay -> .jade-pulse-host):
//   - GET /api/vault_pulse (pure read-only workspace scan, ZERO disk writes)
//   - 4 KPI Cards: 总文档数 (.ad/.md), 累计字数, 连续写作 (current/longest streak), 知识网络 (links & task completion %)
//   - 365-Day Interactive Heatmap (.jade-pulse-heatmap): 52-53 week x 7-day emerald grid (level 0..4),
//     legend (少..多), hover readout (YYYY-MM-DD · N 篇 · W 字), click active cell -> expandable
//     .jade-pulse-day-detail listing that date's documents (click opens doc & closes overlay)
//   - Bottom 3-column insight grid:
//       1. 目录分布 (horizontal bar chart)
//       2. 高频标签云 (clickable .jade-pulse-tag-pill -> opens PLAN-068 HybridSearch with tag:<name>)
//       3. 知识核心枢纽 Top Hubs (clickable .jade-pulse-hub-row with in/out/degree badges -> opens doc)
//   - Monotonic loadSeq + loading placeholder; strict escapeHtml everywhere (zero XSS).

export interface PulseHeatmapCell {
  date: string
  docs: number
  words: number
  level: number
  paths: string[]
}

export interface PulseFolderStat {
  folder: string
  count: number
  words: number
  pct: number
}

export interface PulseTagStat {
  tag: string
  count: number
}

export interface PulseHubStat {
  path: string
  title: string
  in_degree: number
  out_degree: number
  degree: number
  words: number
}

export interface PulseDocBrief {
  path: string
  title: string
  fmt: string
  words: number
}

export interface VaultPulseResponse {
  ok: boolean
  today: string
  total_docs: number
  ad_docs: number
  md_docs: number
  total_words: number
  total_links: number
  tasks_open: number
  tasks_done: number
  task_completion_pct: number
  active_days: number
  current_streak: number
  longest_streak: number
  heatmap: PulseHeatmapCell[]
  folders: PulseFolderStat[]
  top_tags: PulseTagStat[]
  top_hubs: PulseHubStat[]
  docs_brief?: PulseDocBrief[]
  error?: string
}

const STYLE_ID = 'jade-autopulse-styles'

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

function formatNum(n: number): string {
  const v = Number(n) || 0
  return v.toLocaleString('en-US')
}

function stemOf(relPath: string): string {
  const clean = String(relPath ?? '').replace(/\\/g, '/')
  const parts = clean.split('/').filter(Boolean)
  const file = parts.length > 0 ? parts[parts.length - 1] : clean
  return file.replace(/\.(ad|md)$/i, '') || file
}

function extOf(relPath: string): string {
  const m = /\.(ad|md)$/i.exec(String(relPath ?? ''))
  return m ? m[1].toLowerCase() : ''
}

function weekdayMon0(ymd: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd ?? '').trim())
  if (!m) return 0
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  return (dt.getUTCDay() + 6) % 7 // Mon=0 .. Sun=6
}

function monthOf(ymd: string): number {
  const m = /^\d{4}-(\d{2})-\d{2}$/.exec(String(ymd ?? '').trim())
  return m ? Number(m[1]) : 0
}

async function apiGetJson(url: string): Promise<any> {
  const res = await fetch(url, { method: 'GET' })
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
/* ==== PLAN-071 AutoPulse Light & Dark Theme Tokens ==== */
.jade-pulse-overlay {
  --pl-bg: #f8fafc;
  --pl-surface: #ffffff;
  --pl-surface-soft: #f1f5f9;
  --pl-surface-hover: #f8fafc;
  --pl-border: #e2e8f0;
  --pl-border-strong: #cbd5e1;
  --pl-text: #0f172a;
  --pl-text-soft: #334155;
  --pl-muted: #64748b;
  --pl-accent: #059669;
  --pl-accent-soft: rgba(16, 185, 129, 0.12);
  --pl-accent-border: rgba(16, 185, 129, 0.36);
  --pl-accent-fg: #047857;
  --pl-indigo: #4f46e5;
  --pl-indigo-soft: rgba(79, 70, 229, 0.10);
  --pl-indigo-border: rgba(79, 70, 229, 0.32);
  --pl-indigo-fg: #4338ca;
  --pl-amber-soft: rgba(245, 158, 11, 0.14);
  --pl-amber-border: rgba(245, 158, 11, 0.38);
  --pl-amber-fg: #b45309;
  --pl-rose-bg: rgba(244, 63, 94, 0.10);
  --pl-rose-fg: #be123c;
  --pl-rose-border: rgba(244, 63, 94, 0.34);
  --pl-lvl-0: #e5e9f0;
  --pl-lvl-0-border: rgba(15, 23, 42, 0.08);
  --pl-lvl-1: #a7f3d0;
  --pl-lvl-2: #34d399;
  --pl-lvl-3: #10b981;
  --pl-lvl-4: #047857;
  --pl-bar-track: #e2e8f0;
  --pl-bar-fill: linear-gradient(90deg, #10b981 0%, #059669 100%);
  --pl-shadow: 0 1px 2px rgba(15, 23, 42, 0.05);
  background-color: var(--pl-bg);
  color: var(--pl-text);
}
.dark .jade-pulse-overlay {
  --pl-bg: #0c0f17;
  --pl-surface: #141926;
  --pl-surface-soft: #1b2234;
  --pl-surface-hover: #1f273c;
  --pl-border: #252e45;
  --pl-border-strong: #36415e;
  --pl-text: #f1f5f9;
  --pl-text-soft: #cbd5e1;
  --pl-muted: #8b98b8;
  --pl-accent: #10b981;
  --pl-accent-soft: rgba(16, 185, 129, 0.16);
  --pl-accent-border: rgba(16, 185, 129, 0.44);
  --pl-accent-fg: #6ee7b7;
  --pl-indigo: #818cf8;
  --pl-indigo-soft: rgba(129, 140, 248, 0.16);
  --pl-indigo-border: rgba(129, 140, 248, 0.38);
  --pl-indigo-fg: #c7d2fe;
  --pl-amber-soft: rgba(245, 158, 11, 0.16);
  --pl-amber-border: rgba(245, 158, 11, 0.42);
  --pl-amber-fg: #fcd34d;
  --pl-rose-bg: rgba(244, 63, 94, 0.16);
  --pl-rose-fg: #fda4af;
  --pl-rose-border: rgba(244, 63, 94, 0.42);
  --pl-lvl-0: #1e2638;
  --pl-lvl-0-border: rgba(255, 255, 255, 0.06);
  --pl-lvl-1: #064e3b;
  --pl-lvl-2: #047857;
  --pl-lvl-3: #10b981;
  --pl-lvl-4: #34d399;
  --pl-bar-track: #1e2638;
  --pl-bar-fill: linear-gradient(90deg, #10b981 0%, #34d399 100%);
  --pl-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
}

.jade-pulse-shell {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  width: 100%;
  outline: none;
  background: var(--pl-bg);
  color: var(--pl-text);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
}

.jade-pulse-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 22px;
  background: var(--pl-surface);
  border-bottom: 1px solid var(--pl-border);
  flex-shrink: 0;
}

.jade-pulse-header-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex-wrap: wrap;
}

.jade-pulse-logo {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: var(--pl-accent-soft);
  border: 1px solid var(--pl-accent-border);
  color: var(--pl-accent-fg);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 15px;
  font-weight: 700;
  flex-shrink: 0;
}

.jade-pulse-title {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: var(--pl-text);
  letter-spacing: -0.01em;
}

.jade-pulse-readonly-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  background: var(--pl-accent-soft);
  color: var(--pl-accent-fg);
  border: 1px solid var(--pl-accent-border);
}

.jade-pulse-header-sub {
  font-size: 12px;
  color: var(--pl-muted);
}

.jade-pulse-header-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.jade-pulse-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 11px;
  border-radius: 7px;
  border: 1px solid var(--pl-border-strong);
  background: var(--pl-surface-soft);
  color: var(--pl-text-soft);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background 120ms ease, border-color 120ms ease, color 120ms ease;
}
.jade-pulse-btn:hover {
  background: var(--pl-surface-hover);
  border-color: var(--pl-accent-border);
  color: var(--pl-text);
}
.jade-pulse-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.jade-pulse-close-btn {
  width: 30px;
  height: 30px;
  padding: 0;
  justify-content: center;
  font-size: 17px;
  line-height: 1;
}

.jade-pulse-kbd {
  font-size: 11px;
  color: var(--pl-muted);
  padding: 2px 7px;
  border-radius: 5px;
  background: var(--pl-surface-soft);
  border: 1px solid var(--pl-border);
}

.jade-pulse-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 18px 22px 26px;
}

.jade-pulse-container {
  max-width: 1160px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* KPI Grid */
.jade-pulse-kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}
@media (max-width: 920px) {
  .jade-pulse-kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.jade-pulse-kpi-card {
  background: var(--pl-surface);
  border: 1px solid var(--pl-border);
  border-radius: 12px;
  padding: 14px 16px;
  box-shadow: var(--pl-shadow);
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.jade-pulse-kpi-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.jade-pulse-kpi-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--pl-muted);
}

.jade-pulse-kpi-chip {
  font-size: 10px;
  font-weight: 600;
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--pl-surface-soft);
  color: var(--pl-text-soft);
  border: 1px solid var(--pl-border);
}
.jade-pulse-kpi-chip.emerald {
  background: var(--pl-accent-soft);
  color: var(--pl-accent-fg);
  border-color: var(--pl-accent-border);
}
.jade-pulse-kpi-chip.amber {
  background: var(--pl-amber-soft);
  color: var(--pl-amber-fg);
  border-color: var(--pl-amber-border);
}
.jade-pulse-kpi-chip.indigo {
  background: var(--pl-indigo-soft);
  color: var(--pl-indigo-fg);
  border-color: var(--pl-indigo-border);
}

.jade-pulse-kpi-val {
  font-size: 26px;
  font-weight: 800;
  line-height: 1.15;
  color: var(--pl-text);
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.02em;
}

.jade-pulse-kpi-sub {
  font-size: 12px;
  color: var(--pl-text-soft);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Heatmap Card */
.jade-pulse-card {
  background: var(--pl-surface);
  border: 1px solid var(--pl-border);
  border-radius: 12px;
  padding: 16px 18px;
  box-shadow: var(--pl-shadow);
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.jade-pulse-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.jade-pulse-card-title-group {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.jade-pulse-card-title {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
  color: var(--pl-text);
}

.jade-pulse-hover-tip {
  font-size: 12px;
  color: var(--pl-text-soft);
  padding: 2px 10px;
  border-radius: 999px;
  background: var(--pl-surface-soft);
  border: 1px solid var(--pl-border);
  font-variant-numeric: tabular-nums;
}

.jade-pulse-legend {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  color: var(--pl-muted);
}

.jade-pulse-legend-swatch {
  width: 11px;
  height: 11px;
  border-radius: 3px;
  display: inline-block;
}
.jade-pulse-legend-swatch.level-0 { background: var(--pl-lvl-0); border: 1px solid var(--pl-lvl-0-border); }
.jade-pulse-legend-swatch.level-1 { background: var(--pl-lvl-1); }
.jade-pulse-legend-swatch.level-2 { background: var(--pl-lvl-2); }
.jade-pulse-legend-swatch.level-3 { background: var(--pl-lvl-3); }
.jade-pulse-legend-swatch.level-4 { background: var(--pl-lvl-4); }

.jade-pulse-heatmap-wrap {
  overflow-x: auto;
  padding-bottom: 4px;
}

.jade-pulse-heatmap-inner {
  display: inline-flex;
  flex-direction: column;
  gap: 4px;
  min-width: max-content;
  padding-right: 18px;
}

.jade-pulse-months-row {
  display: grid;
  gap: 2px;
  padding-left: 24px;
  height: 15px;
  align-items: end;
}

.jade-pulse-month-label {
  font-size: 10px;
  color: var(--pl-muted);
  white-space: nowrap;
  overflow: visible;
  line-height: 1;
}

.jade-pulse-grid-body {
  display: flex;
  align-items: flex-start;
  gap: 6px;
}

.jade-pulse-weekdays {
  display: grid;
  grid-template-rows: repeat(7, 11px);
  gap: 2px;
  width: 18px;
  flex-shrink: 0;
}

.jade-pulse-weekday {
  font-size: 10px;
  line-height: 11px;
  color: var(--pl-muted);
  text-align: right;
  user-select: none;
}

.jade-pulse-heatmap {
  display: grid;
  grid-auto-flow: column;
  grid-template-rows: repeat(7, 11px);
  grid-auto-columns: 11px;
  gap: 2px;
}

.jade-pulse-pad {
  width: 11px;
  height: 11px;
  pointer-events: none;
}

.jade-pulse-cell {
  width: 11px;
  height: 11px;
  padding: 0;
  border-radius: 2.5px;
  border: 1px solid transparent;
  background: var(--pl-lvl-0);
  cursor: default;
  transition: transform 90ms ease, outline-color 90ms ease;
}
.jade-pulse-cell.level-0 {
  background: var(--pl-lvl-0);
  border-color: var(--pl-lvl-0-border);
}
.jade-pulse-cell.level-1 { background: var(--pl-lvl-1); }
.jade-pulse-cell.level-2 { background: var(--pl-lvl-2); }
.jade-pulse-cell.level-3 { background: var(--pl-lvl-3); }
.jade-pulse-cell.level-4 { background: var(--pl-lvl-4); }

.jade-pulse-cell.active {
  cursor: pointer;
}
.jade-pulse-cell.active:hover {
  transform: scale(1.22);
  outline: 1.5px solid var(--pl-text);
  outline-offset: 1px;
  position: relative;
  z-index: 2;
}
.jade-pulse-cell.selected {
  outline: 2px solid var(--pl-indigo);
  outline-offset: 1px;
  position: relative;
  z-index: 3;
}

/* Day Detail Strip */
.jade-pulse-day-detail {
  background: var(--pl-surface-soft);
  border: 1px solid var(--pl-border-strong);
  border-radius: 10px;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.jade-pulse-day-detail-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.jade-pulse-day-detail-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--pl-text);
  font-variant-numeric: tabular-nums;
}

.jade-pulse-day-detail-close {
  border: none;
  background: transparent;
  color: var(--pl-muted);
  cursor: pointer;
  font-size: 15px;
  line-height: 1;
  padding: 2px 6px;
  border-radius: 5px;
}
.jade-pulse-day-detail-close:hover {
  background: var(--pl-surface);
  color: var(--pl-text);
}

.jade-pulse-day-docs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.jade-pulse-day-doc-btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 11px;
  border-radius: 8px;
  border: 1px solid var(--pl-border-strong);
  background: var(--pl-surface);
  color: var(--pl-text);
  font-size: 12px;
  cursor: pointer;
  transition: border-color 120ms ease, background 120ms ease;
}
.jade-pulse-day-doc-btn:hover {
  border-color: var(--pl-accent);
  background: var(--pl-accent-soft);
}

.jade-pulse-doc-fmt {
  font-size: 10px;
  font-weight: 700;
  padding: 1px 5px;
  border-radius: 4px;
  text-transform: uppercase;
  background: var(--pl-indigo-soft);
  color: var(--pl-indigo-fg);
  border: 1px solid var(--pl-indigo-border);
}

.jade-pulse-doc-path {
  font-size: 11px;
  color: var(--pl-muted);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

/* Bottom 3-column Insights Grid */
.jade-pulse-insights-grid {
  display: grid;
  grid-template-columns: minmax(0, 0.95fr) minmax(0, 0.92fr) minmax(0, 1.18fr);
  gap: 14px;
}
@media (max-width: 1020px) {
  .jade-pulse-insights-grid {
    grid-template-columns: 1fr;
  }
}

.jade-pulse-folder-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.jade-pulse-folder-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.jade-pulse-folder-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
}

.jade-pulse-folder-name {
  font-weight: 600;
  color: var(--pl-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.jade-pulse-folder-stat {
  color: var(--pl-muted);
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

.jade-pulse-bar-track {
  height: 7px;
  width: 100%;
  border-radius: 999px;
  background: var(--pl-bar-track);
  overflow: hidden;
}

.jade-pulse-bar-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--pl-bar-fill);
  min-width: 4px;
}

/* Tags Cloud */
.jade-pulse-tag-cloud {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  align-content: flex-start;
}

.jade-pulse-tag-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  min-width: 0;
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid var(--pl-indigo-border);
  background: var(--pl-indigo-soft);
  color: var(--pl-indigo-fg);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: transform 90ms ease, background 120ms ease, border-color 120ms ease;
}
.jade-pulse-tag-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}
.jade-pulse-tag-pill:hover {
  transform: translateY(-1px);
  border-color: var(--pl-indigo);
  background: var(--pl-accent-soft);
  color: var(--pl-accent-fg);
}

.jade-pulse-tag-count {
  font-size: 10px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--pl-surface);
  color: var(--pl-text-soft);
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

/* Top Hubs */
.jade-pulse-hub-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.jade-pulse-hub-row {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 9px 11px;
  border-radius: 9px;
  border: 1px solid var(--pl-border);
  background: var(--pl-surface-soft);
  color: var(--pl-text);
  text-align: left;
  cursor: pointer;
  transition: border-color 120ms ease, background 120ms ease;
}
.jade-pulse-hub-row:hover {
  border-color: var(--pl-accent-border);
  background: var(--pl-accent-soft);
}

.jade-pulse-hub-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
  width: 100%;
}

.jade-pulse-hub-left {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  flex: 1;
}

.jade-pulse-hub-bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
  width: 100%;
  padding-left: 25px;
}

.jade-pulse-hub-rank {
  font-size: 11px;
  font-weight: 800;
  color: var(--pl-muted);
  width: 18px;
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}

.jade-pulse-hub-title {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--pl-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
  flex: 1;
}

.jade-pulse-hub-sub {
  font-size: 11px;
  color: var(--pl-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
  flex: 1;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.jade-pulse-hub-badges {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.jade-pulse-deg-badge {
  font-size: 10.5px;
  font-weight: 700;
  padding: 2px 6px;
  border-radius: 6px;
  font-variant-numeric: tabular-nums;
  background: var(--pl-surface);
  color: var(--pl-text-soft);
  border: 1px solid var(--pl-border-strong);
}
.jade-pulse-deg-badge.total {
  background: var(--pl-accent-soft);
  color: var(--pl-accent-fg);
  border-color: var(--pl-accent-border);
}

.jade-pulse-empty {
  padding: 18px 12px;
  text-align: center;
  font-size: 12.5px;
  color: var(--pl-muted);
  border-radius: 8px;
  background: var(--pl-surface-soft);
  border: 1px dashed var(--pl-border-strong);
}

.jade-pulse-loading {
  padding: 48px 20px;
  text-align: center;
  font-size: 13px;
  color: var(--pl-muted);
}

.jade-pulse-error {
  padding: 14px 16px;
  border-radius: 10px;
  background: var(--pl-rose-bg);
  color: var(--pl-rose-fg);
  border: 1px solid var(--pl-rose-border);
  font-size: 13px;
  font-weight: 600;
}
`
  document.head.appendChild(st)
}

class AutoPulseEngine {
  private data: VaultPulseResponse | null = null
  private loading = false
  private errorMsg = ''
  private loadSeq = 0
  private selectedDate = ''
  private hoverTip = ''

  private getStore(): any {
    return (globalThis as any).__autoJadeStore
  }

  private getApp(): any {
    return (globalThis as any).__autoJadeApp
  }

  public onOpenOrRefresh(justOpened = false): void {
    ensureStyles()
    const host = document.querySelector('.jade-pulse-host') as HTMLElement | null
    if (!host) return
    if (justOpened) {
      this.hoverTip = ''
      void this.refresh(true)
      setTimeout(() => {
        const sh = document.querySelector('.jade-pulse-shell') as HTMLElement | null
        sh?.focus?.({ preventScroll: true })
      }, 20)
      return
    }
    this.render(host)
  }

  public async refresh(showLoading = true): Promise<void> {
    ensureStyles()
    const mySeq = ++this.loadSeq
    if (showLoading) {
      this.loading = true
      this.errorMsg = ''
      this.rerenderIfMounted()
    }
    try {
      const resp = (await apiGetJson('/api/vault_pulse')) as VaultPulseResponse
      if (mySeq !== this.loadSeq) return
      if (!resp || resp.ok === false) {
        this.errorMsg = resp?.error || '知识库统计加载失败'
        this.data = null
      } else {
        this.data = resp
        this.errorMsg = ''
        if (this.selectedDate) {
          const stillActive = (resp.heatmap ?? []).some(
            (c) => c.date === this.selectedDate && c.docs > 0,
          )
          if (!stillActive) this.selectedDate = ''
        }
      }
    } catch (err: any) {
      if (mySeq !== this.loadSeq) return
      this.errorMsg = String(err?.message ?? err ?? '知识库统计请求失败')
    } finally {
      if (mySeq === this.loadSeq) {
        this.loading = false
        this.rerenderIfMounted()
      }
    }
  }

  public openDoc(path: string): void {
    const clean = String(path ?? '').trim()
    if (!clean) return
    const app = this.getApp()
    if (typeof app?.ActPulseOpenDoc === 'function') {
      app.ActPulseOpenDoc(clean)
      return
    }
    this.getStore()?.PulseClose?.()
    app?.OpenLink?.(clean)
  }

  public openTagInHybridSearch(tag: string): void {
    const clean = String(tag ?? '').trim()
    if (!clean) return
    const query = `tag:${clean}`
    const st = this.getStore()
    if (st && Boolean(unrefVal(st.pulse_open))) {
      st.PulseClose?.()
    }
    const hs = (globalThis as any).__autoJadeHybridSearchEngine
    if (hs && typeof hs.openWithQuery === 'function') {
      hs.openWithQuery(query)
      return
    }
    st?.HybridSearchOpen?.()
  }

  private rerenderIfMounted(): void {
    const host = document.querySelector('.jade-pulse-host') as HTMLElement | null
    if (host) this.render(host)
  }

  private render(host: HTMLElement): void {
    const d = this.data
    const subText = d
      ? `过去 365 天 · 活跃 ${d.active_days} 天 · 截至 ${d.today}`
      : '过去 365 天知识库全景统计'

    let bodyHtml = ''
    if (this.loading && !d) {
      bodyHtml = `<div class="jade-pulse-loading">正在只读扫描知识库统计、365 天热力图与双链中心度…</div>`
    } else if (this.errorMsg) {
      bodyHtml = `<div class="jade-pulse-error">${escapeHtml(this.errorMsg)}</div>`
    } else if (d) {
      const briefMap = new Map<string, PulseDocBrief>()
      for (const b of d.docs_brief ?? []) {
        briefMap.set(b.path, b)
      }
      for (const h of d.top_hubs ?? []) {
        if (!briefMap.has(h.path)) {
          briefMap.set(h.path, {
            path: h.path,
            title: h.title,
            fmt: extOf(h.path),
            words: h.words,
          })
        }
      }

      const tasksTotal = (d.tasks_open ?? 0) + (d.tasks_done ?? 0)
      const kpiHtml = `
        <div class="jade-pulse-kpi-grid">
          <div class="jade-pulse-kpi-card" data-kpi="docs">
            <div class="jade-pulse-kpi-head">
              <span class="jade-pulse-kpi-label">总文档数</span>
              <span class="jade-pulse-kpi-chip indigo">双格式全库</span>
            </div>
            <div class="jade-pulse-kpi-val">${formatNum(d.total_docs)}</div>
            <div class="jade-pulse-kpi-sub">.ad ${formatNum(d.ad_docs)} 篇 · .md ${formatNum(d.md_docs)} 篇</div>
          </div>
          <div class="jade-pulse-kpi-card" data-kpi="words">
            <div class="jade-pulse-kpi-head">
              <span class="jade-pulse-kpi-label">累计字数</span>
              <span class="jade-pulse-kpi-chip emerald">正文统计</span>
            </div>
            <div class="jade-pulse-kpi-val">${formatNum(d.total_words)}</div>
            <div class="jade-pulse-kpi-sub">CJK + 英文正文词数</div>
          </div>
          <div class="jade-pulse-kpi-card" data-kpi="streak">
            <div class="jade-pulse-kpi-head">
              <span class="jade-pulse-kpi-label">连续写作</span>
              <span class="jade-pulse-kpi-chip amber">Streak</span>
            </div>
            <div class="jade-pulse-kpi-val">${formatNum(d.current_streak)} 天</div>
            <div class="jade-pulse-kpi-sub">最长 ${formatNum(d.longest_streak)} 天 · 活跃 ${formatNum(d.active_days)} 天</div>
          </div>
          <div class="jade-pulse-kpi-card" data-kpi="network">
            <div class="jade-pulse-kpi-head">
              <span class="jade-pulse-kpi-label">知识网络</span>
              <span class="jade-pulse-kpi-chip">待办 ${d.task_completion_pct}%</span>
            </div>
            <div class="jade-pulse-kpi-val">${formatNum(d.total_links)} 链接</div>
            <div class="jade-pulse-kpi-sub">待办完成率 ${d.task_completion_pct}%（${formatNum(d.tasks_done)}/${formatNum(tasksTotal)}）</div>
          </div>
        </div>
      `

      const cells = Array.isArray(d.heatmap) ? d.heatmap : []
      const leadingPads = cells.length > 0 ? weekdayMon0(cells[0].date) : 0
      const totalSlots = leadingPads + cells.length
      const totalCols = Math.max(1, Math.ceil(totalSlots / 7))

      const monthByCol = new Map<number, string>()
      let lastMonth = -1
      let lastColPlaced = -4
      for (let i = 0; i < cells.length; i++) {
        const mo = monthOf(cells[i].date)
        const colIdx = Math.floor((leadingPads + i) / 7)
        if (mo > 0 && mo !== lastMonth) {
          if (colIdx - lastColPlaced >= 3) {
            monthByCol.set(colIdx, `${mo}月`)
            lastColPlaced = colIdx
          }
          lastMonth = mo
        }
      }
      const monthCellsHtml: string[] = []
      for (let c = 0; c < totalCols; c++) {
        monthCellsHtml.push(`<span class="jade-pulse-month-label">${escapeHtml(monthByCol.get(c) ?? '')}</span>`)
      }

      const padHtml = Array.from({ length: leadingPads }, () => `<div class="jade-pulse-pad" aria-hidden="true"></div>`).join('')
      const heatmapCellsHtml = cells
        .map((cell) => {
          const lvl = Math.max(0, Math.min(4, Number(cell.level) || 0))
          const isActive = (cell.docs ?? 0) > 0
          const isSel = isActive && this.selectedDate === cell.date
          const tip = `${cell.date} · ${cell.docs} 篇 · ${formatNum(cell.words)} 字`
          return `<button type="button" class="jade-pulse-cell level-${lvl}${isActive ? ' active' : ''}${isSel ? ' selected' : ''}" data-date="${escapeHtml(cell.date)}" data-docs="${cell.docs}" data-words="${cell.words}" data-level="${lvl}" title="${escapeHtml(tip)}" aria-label="${escapeHtml(tip)}"></button>`
        })
        .join('')

      const selectedCell = this.selectedDate
        ? cells.find((c) => c.date === this.selectedDate && c.docs > 0) ?? null
        : null

      const defaultTip = selectedCell
        ? `${selectedCell.date} · ${selectedCell.docs} 篇 · ${formatNum(selectedCell.words)} 字`
        : '悬停查看每日统计 · 点击活跃方格展开当天文档'
      const tipText = this.hoverTip || defaultTip

      let dayDetailHtml = ''
      if (selectedCell) {
        const docsButtons = (selectedCell.paths ?? [])
          .map((p) => {
            const meta = briefMap.get(p)
            const title = meta?.title || stemOf(p)
            const fmt = meta?.fmt || extOf(p)
            const words = meta?.words ?? 0
            return `
              <button type="button" class="jade-pulse-day-doc-btn" data-open-path="${escapeHtml(p)}">
                ${fmt ? `<span class="jade-pulse-doc-fmt">.${escapeHtml(fmt)}</span>` : ''}
                <strong>${escapeHtml(title)}</strong>
                <span class="jade-pulse-doc-path">${escapeHtml(p)}</span>
                <span class="jade-pulse-folder-stat">${formatNum(words)} 字</span>
              </button>
            `
          })
          .join('')
        dayDetailHtml = `
          <div class="jade-pulse-day-detail" data-date="${escapeHtml(selectedCell.date)}">
            <div class="jade-pulse-day-detail-head">
              <span class="jade-pulse-day-detail-title">${escapeHtml(selectedCell.date)} 活跃文档（${selectedCell.docs} 篇 · ${formatNum(selectedCell.words)} 字）</span>
              <button type="button" class="jade-pulse-day-detail-close" title="收起当日详情">×</button>
            </div>
            <div class="jade-pulse-day-docs">${docsButtons}</div>
          </div>
        `
      }

      const heatmapHtml = `
        <div class="jade-pulse-card jade-pulse-heatmap-card">
          <div class="jade-pulse-card-head">
            <div class="jade-pulse-card-title-group">
              <h3 class="jade-pulse-card-title">365 天写作热力图</h3>
              <span class="jade-pulse-hover-tip">${escapeHtml(tipText)}</span>
            </div>
            <div class="jade-pulse-legend" aria-label="热力图色阶图例">
              <span>少</span>
              <span class="jade-pulse-legend-swatch level-0"></span>
              <span class="jade-pulse-legend-swatch level-1"></span>
              <span class="jade-pulse-legend-swatch level-2"></span>
              <span class="jade-pulse-legend-swatch level-3"></span>
              <span class="jade-pulse-legend-swatch level-4"></span>
              <span>多</span>
            </div>
          </div>
          <div class="jade-pulse-heatmap-wrap">
            <div class="jade-pulse-heatmap-inner">
              <div class="jade-pulse-months-row" style="grid-template-columns: repeat(${totalCols}, 11px);">${monthCellsHtml.join('')}</div>
              <div class="jade-pulse-grid-body">
                <div class="jade-pulse-weekdays" aria-hidden="true">
                  <span class="jade-pulse-weekday">一</span>
                  <span class="jade-pulse-weekday"></span>
                  <span class="jade-pulse-weekday">三</span>
                  <span class="jade-pulse-weekday"></span>
                  <span class="jade-pulse-weekday">五</span>
                  <span class="jade-pulse-weekday"></span>
                  <span class="jade-pulse-weekday">日</span>
                </div>
                <div class="jade-pulse-heatmap" role="grid" aria-label="365 天写作热力图">${padHtml}${heatmapCellsHtml}</div>
              </div>
            </div>
          </div>
          ${dayDetailHtml}
        </div>
      `

      const folders = d.folders ?? []
      const maxFolderCount = folders.reduce((acc, f) => Math.max(acc, f.count), 1)
      const foldersBodyHtml =
        folders.length === 0
          ? `<div class="jade-pulse-empty">当前工作区暂无可统计的文档目录</div>`
          : `<div class="jade-pulse-folder-list">${folders
              .slice(0, 10)
              .map((f) => {
                const barW = Math.max(4, Math.round((f.count / maxFolderCount) * 100))
                return `
                  <div class="jade-pulse-folder-row" data-folder="${escapeHtml(f.folder)}">
                    <div class="jade-pulse-folder-meta">
                      <span class="jade-pulse-folder-name" title="${escapeHtml(f.folder)}">${escapeHtml(f.folder)}</span>
                      <span class="jade-pulse-folder-stat">${formatNum(f.count)} 篇 · ${formatNum(f.words)} 字 · ${f.pct}%</span>
                    </div>
                    <div class="jade-pulse-bar-track">
                      <div class="jade-pulse-bar-fill" style="width:${barW}%"></div>
                    </div>
                  </div>
                `
              })
              .join('')}</div>`

      const tags = d.top_tags ?? []
      const tagsBodyHtml =
        tags.length === 0
          ? `<div class="jade-pulse-empty">暂无标签，可在 Frontmatter 或正文添加 #标签</div>`
          : `<div class="jade-pulse-tag-cloud">${tags
              .map(
                (t) => `
                  <button type="button" class="jade-pulse-tag-pill" data-tag="${escapeHtml(t.tag)}" title="在高级检索中筛选 tag:${escapeHtml(t.tag)}">
                    <span class="jade-pulse-tag-text">#${escapeHtml(t.tag)}</span>
                    <span class="jade-pulse-tag-count">${formatNum(t.count)}</span>
                  </button>
                `,
              )
              .join('')}</div>`

      const hubs = d.top_hubs ?? []
      const hubsBodyHtml =
        hubs.length === 0
          ? `<div class="jade-pulse-empty">暂无知识枢纽文档，建立 [[双链]] 后将自动排序</div>`
          : `<div class="jade-pulse-hub-list">${hubs
              .map(
                (h, idx) => `
                  <button type="button" class="jade-pulse-hub-row" data-open-path="${escapeHtml(h.path)}" title="打开 ${escapeHtml(h.path)}">
                    <div class="jade-pulse-hub-top">
                      <div class="jade-pulse-hub-left">
                        <span class="jade-pulse-hub-rank">#${idx + 1}</span>
                        <span class="jade-pulse-hub-title">${escapeHtml(h.title)}</span>
                      </div>
                      <span class="jade-pulse-deg-badge total">度 ${h.degree}</span>
                    </div>
                    <div class="jade-pulse-hub-bottom">
                      <span class="jade-pulse-hub-sub">${escapeHtml(h.path)} · ${formatNum(h.words)} 字</span>
                      <div class="jade-pulse-hub-badges">
                        <span class="jade-pulse-deg-badge">入 ${h.in_degree}</span>
                        <span class="jade-pulse-deg-badge">出 ${h.out_degree}</span>
                      </div>
                    </div>
                  </button>
                `,
              )
              .join('')}</div>`

      const insightsHtml = `
        <div class="jade-pulse-insights-grid">
          <div class="jade-pulse-card jade-pulse-folders-card">
            <div class="jade-pulse-card-head">
              <h3 class="jade-pulse-card-title">目录分布</h3>
              <span class="jade-pulse-header-sub">${formatNum(folders.length)} 个目录</span>
            </div>
            ${foldersBodyHtml}
          </div>
          <div class="jade-pulse-card jade-pulse-tags-card">
            <div class="jade-pulse-card-head">
              <h3 class="jade-pulse-card-title">高频标签云</h3>
              <span class="jade-pulse-header-sub">点击联动高级检索</span>
            </div>
            ${tagsBodyHtml}
          </div>
          <div class="jade-pulse-card jade-pulse-hubs-card">
            <div class="jade-pulse-card-head">
              <h3 class="jade-pulse-card-title">知识核心枢纽 Top Hubs</h3>
              <span class="jade-pulse-header-sub">按入链 + 出链度数排序</span>
            </div>
            ${hubsBodyHtml}
          </div>
        </div>
      `

      bodyHtml = `
        <div class="jade-pulse-container">
          ${kpiHtml}
          ${heatmapHtml}
          ${insightsHtml}
        </div>
      `
    }

    host.innerHTML = `
      <div class="jade-pulse-shell" tabindex="-1">
        <div class="jade-pulse-header">
          <div class="jade-pulse-header-left">
            <span class="jade-pulse-logo" aria-hidden="true">🔥</span>
            <h2 class="jade-pulse-title">AutoPulse 写作热力图与知识仪表盘</h2>
            <span class="jade-pulse-readonly-badge">纯只读零写盘</span>
            <span class="jade-pulse-header-sub">${escapeHtml(subText)}</span>
          </div>
          <div class="jade-pulse-header-right">
            <button type="button" class="jade-pulse-btn jade-pulse-refresh-btn"${this.loading ? ' disabled' : ''}>${this.loading ? '扫描中…' : '刷新统计'}</button>
            <span class="jade-pulse-kbd">Esc 关闭</span>
            <button type="button" class="jade-pulse-btn jade-pulse-close-btn" title="关闭 (Esc)" aria-label="关闭 AutoPulse">×</button>
          </div>
        </div>
        <div class="jade-pulse-scroll">${bodyHtml}</div>
      </div>
    `

    this.bindEvents(host)
  }

  private bindEvents(host: HTMLElement): void {
    host.querySelector('.jade-pulse-refresh-btn')?.addEventListener('click', () => {
      void this.refresh(true)
    })
    host.querySelector('.jade-pulse-close-btn')?.addEventListener('click', () => {
      this.getStore()?.PulseClose?.()
    })

    const tipEl = host.querySelector('.jade-pulse-hover-tip') as HTMLElement | null
    const heatmapEl = host.querySelector('.jade-pulse-heatmap') as HTMLElement | null
    if (heatmapEl) {
      heatmapEl.addEventListener('mouseover', (e) => {
        const cell = (e.target as HTMLElement | null)?.closest?.('.jade-pulse-cell') as HTMLElement | null
        if (!cell) return
        const date = cell.getAttribute('data-date') || ''
        const docs = Number(cell.getAttribute('data-docs') || '0')
        const words = Number(cell.getAttribute('data-words') || '0')
        const nextTip = `${date} · ${docs} 篇 · ${formatNum(words)} 字`
        this.hoverTip = nextTip
        if (tipEl) tipEl.textContent = nextTip
      })
      heatmapEl.addEventListener('click', (e) => {
        const cell = (e.target as HTMLElement | null)?.closest?.('.jade-pulse-cell') as HTMLElement | null
        if (!cell) return
        const docs = Number(cell.getAttribute('data-docs') || '0')
        const date = cell.getAttribute('data-date') || ''
        if (docs <= 0 || !date) return
        this.selectedDate = this.selectedDate === date ? '' : date
        this.rerenderIfMounted()
      })
    }

    host.querySelector('.jade-pulse-day-detail-close')?.addEventListener('click', () => {
      this.selectedDate = ''
      this.rerenderIfMounted()
    })

    host.querySelectorAll('.jade-pulse-day-doc-btn, .jade-pulse-hub-row').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = btn.getAttribute('data-open-path') || ''
        if (p) this.openDoc(p)
      })
    })

    host.querySelectorAll('.jade-pulse-tag-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        const tg = pill.getAttribute('data-tag') || ''
        if (tg) this.openTagInHybridSearch(tg)
      })
    })
  }
}

export function installAutoPulseBridge(): void {
  const g = globalThis as any
  if (!g.__autoJadePulseEngine) {
    g.__autoJadePulseEngine = new AutoPulseEngine()
  }
}
