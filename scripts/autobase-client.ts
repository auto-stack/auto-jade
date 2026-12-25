// autobase-client.ts — PLAN-063 AutoBase Interactive Table / Kanban / Gallery Engine
//
// Consumes:
//   - GET  /api/base_query        (read-only workspace scan)
//   - POST /api/base_patch_prop   (lossless [0, fmEnd) frontmatter writeback w/ expected_version)
//   - GET  /api/base_views_get    (isolated <user_data_dir>/base-views.json load)
//   - POST /api/base_views_set    (isolated <user_data_dir>/base-views.json save)
//   - POST /api/write_source_versioned (mode="create" exclusive Kanban card creation)
//
// Safety invariants:
//   - Refuses writeback when target document is open & dirty in editor (zero disk writes,
//     shows amber .jade-base-dirty-guard warning banner).
//   - Syncs clean open tabs cleanly via store.BaseSyncCleanTab(path, content, version)
//     so open clean tabs never turn falsely dirty or go stale.

export type BaseViewMode = 'table' | 'kanban' | 'gallery'
export type BaseSortBy = 'title' | 'status' | 'priority' | 'folder' | 'fmt' | 'updated' | 'size'
export type BaseSortDir = 'asc' | 'desc'

export interface BaseDocItem {
  path: string
  folder: string
  fmt: 'ad' | 'md' | string
  size: number
  mtime: number
  expected_version: string
  has_frontmatter: boolean
  title: string
  fm_title: string
  stem: string
  status: string
  priority: string
  tags: string[]
  aliases: string[]
  updated: string
  custom_props: Record<string, string>
  excerpt: string
}

export interface BaseViewPrefs {
  view_mode: BaseViewMode
  folder: string
  status: string
  tag: string
  search: string
  sort_by: BaseSortBy
  sort_dir: BaseSortDir
}

const DEFAULT_STATUS_COLUMNS = ['待办', '进行中', '已完成', '']
const PRIORITIES = ['P0', 'P1', 'P2', '']

const PRIORITY_RANK: Record<string, number> = {
  P0: 0,
  P1: 1,
  P2: 2,
  '': 3,
}

const STATUS_RANK: Record<string, number> = {
  待办: 0,
  进行中: 1,
  已完成: 2,
  归档: 3,
  '': 4,
}

const STYLE_ID = 'jade-autobase-styles'

function ensureStyles(): void {
  if (typeof document === 'undefined') return
  if (document.getElementById(STYLE_ID)) return
  const st = document.createElement('style')
  st.id = STYLE_ID
  st.textContent = `
.jade-base-root {
  display: flex;
  flex-direction: column;
  flex: 1 1 0%;
  min-height: 0;
  width: 100%;
  overflow: hidden;
  font-size: 13px;
  --jb-surface: #ffffff;
  --jb-surface-2: #f8fafc;
  --jb-surface-3: #f1f5f9;
  --jb-border: #e2e8f0;
  --jb-border-strong: #cbd5e1;
  --jb-text: #0f172a;
  --jb-muted: #64748b;
  --jb-accent: #4f46e5;
  --jb-accent-soft: rgba(79, 70, 229, 0.12);
  --jb-accent-border: rgba(79, 70, 229, 0.35);
  --jb-card-shadow: 0 1px 2px rgba(15, 23, 42, 0.06);
  --jb-card-hover-shadow: 0 4px 12px rgba(15, 23, 42, 0.09);
  --jb-p0-bg: #fef2f2; --jb-p0-fg: #dc2626; --jb-p0-bd: #fecaca;
  --jb-p1-bg: #fffbeb; --jb-p1-fg: #b45309; --jb-p1-bd: #fde68a;
  --jb-p2-bg: #ecfdf5; --jb-p2-fg: #047857; --jb-p2-bd: #a7f3d0;
  --jb-st-todo-bg: #f1f5f9; --jb-st-todo-fg: #334155; --jb-st-todo-bd: #cbd5e1;
  --jb-st-prog-bg: #eff6ff; --jb-st-prog-fg: #1d4ed8; --jb-st-prog-bd: #bfdbfe;
  --jb-st-done-bg: #ecfdf5; --jb-st-done-fg: #047857; --jb-st-done-bd: #a7f3d0;
  --jb-st-arch-bg: #f5f3ff; --jb-st-arch-fg: #6d28d9; --jb-st-arch-bd: #ddd6fe;
  --jb-st-none-bg: #f8fafc; --jb-st-none-fg: #64748b; --jb-st-none-bd: #e2e8f0;
  --jb-tag-bg: #eef2ff; --jb-tag-fg: #4338ca; --jb-tag-bd: #c7d2fe;
  --jb-warn-bg: #fffbeb; --jb-warn-fg: #92400e; --jb-warn-bd: #f59e0b;
  --jb-ok-bg: #ecfdf5; --jb-ok-fg: #065f46; --jb-ok-bd: #34d399;
}
.dark .jade-base-root {
  --jb-surface: #141821;
  --jb-surface-2: #191e2a;
  --jb-surface-3: #202736;
  --jb-border: #2a3245;
  --jb-border-strong: #39445c;
  --jb-text: #f1f5f9;
  --jb-muted: #94a3b8;
  --jb-accent: #6366f1;
  --jb-accent-soft: rgba(99, 102, 241, 0.22);
  --jb-accent-border: rgba(129, 140, 248, 0.45);
  --jb-card-shadow: 0 2px 6px rgba(0, 0, 0, 0.28);
  --jb-card-hover-shadow: 0 6px 18px rgba(0, 0, 0, 0.42);
  --jb-p0-bg: rgba(239, 68, 68, 0.16); --jb-p0-fg: #fca5a5; --jb-p0-bd: rgba(248, 113, 113, 0.35);
  --jb-p1-bg: rgba(245, 158, 11, 0.16); --jb-p1-fg: #fcd34d; --jb-p1-bd: rgba(251, 191, 36, 0.35);
  --jb-p2-bg: rgba(16, 185, 129, 0.16); --jb-p2-fg: #6ee7b7; --jb-p2-bd: rgba(52, 211, 153, 0.35);
  --jb-st-todo-bg: rgba(148, 163, 184, 0.14); --jb-st-todo-fg: #cbd5e1; --jb-st-todo-bd: rgba(148, 163, 184, 0.3);
  --jb-st-prog-bg: rgba(99, 102, 241, 0.2); --jb-st-prog-fg: #a5b4fc; --jb-st-prog-bd: rgba(129, 140, 248, 0.42);
  --jb-st-done-bg: rgba(16, 185, 129, 0.18); --jb-st-done-fg: #6ee7b7; --jb-st-done-bd: rgba(52, 211, 153, 0.38);
  --jb-st-arch-bg: rgba(139, 92, 246, 0.18); --jb-st-arch-fg: #c4b5fd; --jb-st-arch-bd: rgba(167, 139, 250, 0.38);
  --jb-st-none-bg: rgba(100, 116, 139, 0.12); --jb-st-none-fg: #94a3b8; --jb-st-none-bd: rgba(100, 116, 139, 0.28);
  --jb-tag-bg: rgba(99, 102, 241, 0.18); --jb-tag-fg: #a5b4fc; --jb-tag-bd: rgba(129, 140, 248, 0.32);
  --jb-warn-bg: rgba(245, 158, 11, 0.15); --jb-warn-fg: #fde68a; --jb-warn-bd: rgba(245, 158, 11, 0.55);
  --jb-ok-bg: rgba(16, 185, 129, 0.15); --jb-ok-fg: #6ee7b7; --jb-ok-bd: rgba(16, 185, 129, 0.45);
}
.jade-base-toolbar {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--jb-border);
  background: var(--jb-surface);
  flex-shrink: 0;
}
.jade-base-toolbar-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.jade-base-view-switcher {
  display: inline-flex;
  align-items: center;
  padding: 2px;
  gap: 2px;
  border-radius: 8px;
  background: var(--jb-surface-3);
  border: 1px solid var(--jb-border);
}
.jade-base-view-btn {
  height: 28px;
  padding: 0 12px;
  border-radius: 6px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--jb-muted);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  transition: all 120ms ease;
}
.jade-base-view-btn:hover {
  color: var(--jb-text);
  background: var(--jb-surface-2);
}
.jade-base-view-btn.is-active {
  background: var(--jb-accent);
  color: #ffffff;
  font-weight: 600;
  box-shadow: 0 1px 4px rgba(79, 70, 229, 0.35);
}
.jade-base-select, .jade-base-search-input {
  height: 30px;
  padding: 0 8px;
  border-radius: 7px;
  border: 1px solid var(--jb-border);
  background: var(--jb-surface-2);
  color: var(--jb-text);
  font-size: 12px;
  outline: none;
  transition: border-color 120ms ease;
}
.jade-base-select:focus, .jade-base-search-input:focus {
  border-color: var(--jb-accent);
}
.jade-base-search-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
  min-width: 145px;
  flex: 1 1 155px;
  max-width: 225px;
}
.jade-base-search-input {
  width: 100%;
  padding-right: 26px;
}
.jade-base-search-clear {
  position: absolute;
  right: 6px;
  width: 18px;
  height: 18px;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--jb-muted);
  cursor: pointer;
  font-size: 13px;
  line-height: 1;
}
.jade-base-search-clear:hover {
  color: var(--jb-text);
  background: var(--jb-surface-3);
}
.jade-base-sort-dir {
  height: 30px;
  padding: 0 9px;
  border-radius: 7px;
  border: 1px solid var(--jb-border);
  background: var(--jb-surface-2);
  color: var(--jb-text);
  font-size: 12px;
  cursor: pointer;
}
.jade-base-sort-dir:hover {
  border-color: var(--jb-border-strong);
  background: var(--jb-surface-3);
}
.jade-base-count {
  font-size: 12px;
  color: var(--jb-muted);
  margin-left: auto;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.jade-base-new-btn {
  height: 30px;
  padding: 0 12px;
  border-radius: 7px;
  border: 1px solid transparent;
  background: var(--jb-accent);
  color: #ffffff;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
  box-shadow: 0 1px 4px rgba(79, 70, 229, 0.3);
}
.jade-base-new-btn:hover {
  filter: brightness(1.08);
}
.jade-base-dirty-guard {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 16px;
  background: var(--jb-warn-bg);
  color: var(--jb-warn-fg);
  border-bottom: 1px solid var(--jb-warn-bd);
  font-size: 12px;
  font-weight: 500;
  flex-shrink: 0;
}
.jade-base-dirty-guard-actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}
.jade-base-dirty-guard-btn {
  height: 24px;
  padding: 0 8px;
  border-radius: 5px;
  border: 1px solid var(--jb-warn-bd);
  background: transparent;
  color: inherit;
  font-size: 11px;
  cursor: pointer;
}
.jade-base-toast {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 16px;
  background: var(--jb-ok-bg);
  color: var(--jb-ok-fg);
  border-bottom: 1px solid var(--jb-ok-bd);
  font-size: 12px;
  flex-shrink: 0;
}
.jade-base-body {
  flex: 1 1 0%;
  min-height: 0;
  overflow: auto;
  padding: 16px;
  background: var(--jb-surface-2);
}
/* Pills */
.jade-base-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 22px;
  padding: 0 8px;
  border-radius: 9999px;
  font-size: 11px;
  font-weight: 600;
  border: 1px solid transparent;
  white-space: nowrap;
}
.jade-base-pill-p0 { background: var(--jb-p0-bg); color: var(--jb-p0-fg); border-color: var(--jb-p0-bd); }
.jade-base-pill-p1 { background: var(--jb-p1-bg); color: var(--jb-p1-fg); border-color: var(--jb-p1-bd); }
.jade-base-pill-p2 { background: var(--jb-p2-bg); color: var(--jb-p2-fg); border-color: var(--jb-p2-bd); }
.jade-base-pill-none { background: var(--jb-st-none-bg); color: var(--jb-st-none-fg); border-color: var(--jb-st-none-bd); font-weight: 500; }
.jade-base-st-todo { background: var(--jb-st-todo-bg); color: var(--jb-st-todo-fg); border-color: var(--jb-st-todo-bd); }
.jade-base-st-prog { background: var(--jb-st-prog-bg); color: var(--jb-st-prog-fg); border-color: var(--jb-st-prog-bd); }
.jade-base-st-done { background: var(--jb-st-done-bg); color: var(--jb-st-done-fg); border-color: var(--jb-st-done-bd); }
.jade-base-st-arch { background: var(--jb-st-arch-bg); color: var(--jb-st-arch-fg); border-color: var(--jb-st-arch-bd); }
.jade-base-st-none { background: var(--jb-st-none-bg); color: var(--jb-st-none-fg); border-color: var(--jb-st-none-bd); }
.jade-base-tag-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 21px;
  padding: 0 7px;
  border-radius: 9999px;
  font-size: 11px;
  font-weight: 500;
  background: var(--jb-tag-bg);
  color: var(--jb-tag-fg);
  border: 1px solid var(--jb-tag-bd);
  white-space: nowrap;
}
.jade-base-tag-remove {
  border: none;
  background: transparent;
  color: inherit;
  opacity: 0.7;
  cursor: pointer;
  padding: 0;
  font-size: 12px;
  line-height: 1;
}
.jade-base-tag-remove:hover { opacity: 1; }
.jade-base-tag-add-btn {
  height: 21px;
  padding: 0 6px;
  border-radius: 9999px;
  border: 1px dashed var(--jb-border-strong);
  background: transparent;
  color: var(--jb-muted);
  font-size: 11px;
  cursor: pointer;
}
.jade-base-tag-add-btn:hover {
  color: var(--jb-text);
  border-color: var(--jb-accent);
}
.jade-base-tag-input {
  height: 22px;
  width: 96px;
  padding: 0 6px;
  border-radius: 5px;
  border: 1px solid var(--jb-accent);
  background: var(--jb-surface);
  color: var(--jb-text);
  font-size: 11px;
  outline: none;
}
.jade-base-fmt-badge {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 6px;
  border-radius: 5px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  background: var(--jb-surface-3);
  color: var(--jb-muted);
  border: 1px solid var(--jb-border);
}
/* Table View */
.jade-base-table-wrap {
  background: var(--jb-surface);
  border: 1px solid var(--jb-border);
  border-radius: 10px;
  overflow: auto;
  box-shadow: var(--jb-card-shadow);
}
.jade-base-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
  font-size: 12.5px;
}
.jade-base-table thead th {
  position: sticky;
  top: 0;
  z-index: 1;
  background: var(--jb-surface-3);
  color: var(--jb-muted);
  font-weight: 600;
  font-size: 11.5px;
  padding: 9px 12px;
  border-bottom: 1px solid var(--jb-border);
  white-space: nowrap;
  user-select: none;
}
.jade-base-table thead th.is-sortable {
  cursor: pointer;
}
.jade-base-table thead th.is-sortable:hover {
  color: var(--jb-text);
}
.jade-base-table tbody tr {
  border-bottom: 1px solid var(--jb-border);
  transition: background-color 100ms ease;
}
.jade-base-table tbody tr:last-child {
  border-bottom: none;
}
.jade-base-table tbody tr:hover {
  background: var(--jb-surface-2);
}
.jade-base-table td {
  padding: 9px 12px;
  vertical-align: middle;
  color: var(--jb-text);
}
.jade-base-cell-select {
  height: 24px;
  padding: 0 20px 0 8px;
  border-radius: 9999px;
  font-size: 11.5px;
  font-weight: 600;
  border: 1px solid var(--jb-border);
  cursor: pointer;
  outline: none;
}
.jade-base-cell-select option {
  background: var(--jb-surface);
  color: var(--jb-text);
}
.jade-base-row-title-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 160px;
}
.jade-base-row-title {
  background: transparent;
  border: none;
  padding: 0;
  color: var(--jb-text);
  font-weight: 600;
  font-size: 13px;
  cursor: pointer;
  text-align: left;
}
.jade-base-row-title:hover {
  color: var(--jb-accent);
  text-decoration: underline;
}
.jade-base-title-edit-btn {
  opacity: 0.45;
  border: none;
  background: transparent;
  color: var(--jb-muted);
  cursor: pointer;
  font-size: 11px;
  padding: 2px 4px;
  border-radius: 4px;
}
.jade-base-table tbody tr:hover .jade-base-title-edit-btn { opacity: 1; }
.jade-base-title-edit-btn:hover { background: var(--jb-surface-3); color: var(--jb-text); }
.jade-base-open-btn {
  height: 25px;
  padding: 0 10px;
  border-radius: 6px;
  border: 1px solid var(--jb-border);
  background: var(--jb-surface-2);
  color: var(--jb-text);
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
}
.jade-base-open-btn:hover {
  border-color: var(--jb-accent);
  color: var(--jb-accent);
}
/* Kanban View */
.jade-base-kanban {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  min-height: 100%;
  overflow-x: auto;
  padding-bottom: 8px;
}
.jade-base-kanban-col {
  flex: 1 0 250px;
  min-width: 248px;
  max-width: 300px;
  background: var(--jb-surface);
  border: 1px solid var(--jb-border);
  border-radius: 12px;
  display: flex;
  flex-direction: column;
  max-height: calc(100vh - 200px);
  box-shadow: var(--jb-card-shadow);
  transition: border-color 140ms ease, box-shadow 140ms ease;
}
.jade-base-kanban-col.jade-base-col-dragover {
  border-color: var(--jb-accent);
  box-shadow: 0 0 0 2px var(--jb-accent-soft);
}
.jade-base-kanban-col-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 11px 13px;
  border-bottom: 1px solid var(--jb-border);
  font-weight: 600;
  font-size: 13px;
  color: var(--jb-text);
}
.jade-base-kanban-col-count {
  font-size: 11.5px;
  color: var(--jb-muted);
  background: var(--jb-surface-3);
  padding: 1px 7px;
  border-radius: 9999px;
  font-variant-numeric: tabular-nums;
}
.jade-base-kanban-cards {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 10px;
  overflow-y: auto;
  min-height: 76px;
}
.jade-base-kanban-drop-hint {
  display: none;
  padding: 14px 10px;
  border: 1.5px dashed var(--jb-accent);
  border-radius: 9px;
  text-align: center;
  font-size: 12px;
  color: var(--jb-accent);
  background: var(--jb-accent-soft);
}
.jade-base-kanban-col.jade-base-col-dragover .jade-base-kanban-drop-hint {
  display: block;
}
.jade-base-kanban-card {
  background: var(--jb-surface-2);
  border: 1px solid var(--jb-border);
  border-radius: 9px;
  padding: 11px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  cursor: grab;
  box-shadow: var(--jb-card-shadow);
  transition: transform 120ms ease, border-color 120ms ease, box-shadow 120ms ease;
}
.jade-base-kanban-card:hover {
  border-color: var(--jb-border-strong);
  box-shadow: var(--jb-card-hover-shadow);
}
.jade-base-kanban-card.is-dragging {
  opacity: 0.55;
  border-color: var(--jb-accent);
  box-shadow: 0 0 0 2px var(--jb-accent-soft);
}
.jade-base-card-title {
  font-weight: 600;
  font-size: 13px;
  color: var(--jb-text);
  line-height: 1.35;
  background: transparent;
  border: none;
  padding: 0;
  text-align: left;
  cursor: pointer;
}
.jade-base-card-title:hover {
  color: var(--jb-accent);
}
.jade-base-card-excerpt {
  font-size: 11.5px;
  line-height: 1.45;
  color: var(--jb-muted);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.jade-base-card-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-wrap: wrap;
}
.jade-base-card-pills {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}
.jade-base-kanban-footer {
  padding: 8px 10px 10px;
  border-top: 1px solid var(--jb-border);
}
.jade-base-kanban-add-btn {
  width: 100%;
  height: 30px;
  border-radius: 7px;
  border: 1px dashed var(--jb-border-strong);
  background: transparent;
  color: var(--jb-muted);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: all 120ms ease;
}
.jade-base-kanban-add-btn:hover {
  color: var(--jb-accent);
  border-color: var(--jb-accent);
  background: var(--jb-accent-soft);
}
.jade-base-kanban-create-form {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 8px;
  border-radius: 8px;
  background: var(--jb-surface-2);
  border: 1px solid var(--jb-accent-border);
}
.jade-base-create-title-input {
  width: 100%;
  height: 30px;
  padding: 0 8px;
  border-radius: 6px;
  border: 1px solid var(--jb-border);
  background: var(--jb-surface);
  color: var(--jb-text);
  font-size: 12px;
  outline: none;
}
.jade-base-create-title-input:focus {
  border-color: var(--jb-accent);
}
.jade-base-create-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
/* Gallery View */
.jade-base-gallery {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(270px, 1fr));
  gap: 14px;
}
.jade-base-gallery-card {
  background: var(--jb-surface);
  border: 1px solid var(--jb-border);
  border-radius: 12px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  cursor: pointer;
  box-shadow: var(--jb-card-shadow);
  transition: transform 130ms ease, border-color 130ms ease, box-shadow 130ms ease;
}
.jade-base-gallery-card:hover {
  transform: translateY(-2px);
  border-color: var(--jb-accent-border);
  box-shadow: var(--jb-card-hover-shadow);
}
.jade-base-gallery-accent {
  height: 4px;
  width: 100%;
}
.jade-base-gallery-body {
  padding: 13px 14px;
  display: flex;
  flex-direction: column;
  gap: 9px;
  flex: 1;
}
.jade-base-gallery-footer {
  padding: 9px 14px;
  border-top: 1px solid var(--jb-border);
  background: var(--jb-surface-2);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 11px;
  color: var(--jb-muted);
}
.jade-base-empty {
  padding: 48px 20px;
  text-align: center;
  color: var(--jb-muted);
  background: var(--jb-surface);
  border: 1px dashed var(--jb-border-strong);
  border-radius: 12px;
}
.jade-base-create-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  background: var(--jb-surface-3);
  border-bottom: 1px solid var(--jb-border);
  flex-wrap: wrap;
}
`
  document.head.appendChild(st)
}

function statusPillClass(st: string): string {
  if (st === '待办') return 'jade-base-st-todo'
  if (st === '进行中') return 'jade-base-st-prog'
  if (st === '已完成') return 'jade-base-st-done'
  if (st === '归档') return 'jade-base-st-arch'
  if (!st) return 'jade-base-st-none'
  return 'jade-base-st-prog'
}

function statusAccentColor(st: string): string {
  if (st === '待办') return '#94a3b8'
  if (st === '进行中') return '#6366f1'
  if (st === '已完成') return '#10b981'
  if (st === '归档') return '#8b5cf6'
  if (!st) return '#64748b'
  return '#06b6d4'
}

function priorityPillClass(p: string): string {
  const u = (p || '').toUpperCase()
  if (u === 'P0') return 'jade-base-pill-p0'
  if (u === 'P1') return 'jade-base-pill-p1'
  if (u === 'P2') return 'jade-base-pill-p2'
  return 'jade-base-pill-none'
}

function sanitizeFileStem(title: string): string {
  return String(title || '')
    .trim()
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^\.+|\.+$/g, '')
    .replace(/^-+|-+$/g, '')
}

function yamlScalar(v: string): string {
  const s = String(v || '').replace(/[\r\n]+/g, ' ').trim()
  if (!s) return ''
  if (/[:#"\[\]{}*&!|>%@`']|^\s|\s$|^(true|false|null|~)$/i.test(s)) {
    return '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"'
  }
  return s
}

function unwrapRef<T>(v: any): T {
  if (v && typeof v === 'object' && 'value' in v) return v.value as T
  return v as T
}

function findOpenTab(relPath: string): { path: string; dirty: boolean } | null {
  const st = (globalThis as any).__autoJadeStore
  if (!st) return null
  const tabs = unwrapRef<any[]>(st.tabs)
  if (!Array.isArray(tabs)) return null
  const norm = String(relPath || '').replace(/\\/g, '/')
  for (const t of tabs) {
    if (!t) continue
    const tp = String(t.path || '').replace(/\\/g, '/')
    if (tp === norm) {
      return { path: tp, dirty: Boolean(t.dirty) }
    }
  }
  return null
}

async function apiGetJson(url: string): Promise<any> {
  const res = await fetch(url, { method: 'GET' })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const txt = await res.text()
  const outer = JSON.parse(txt)
  return typeof outer === 'string' ? JSON.parse(outer) : outer
}

async function apiPostJson(url: string, payload: Record<string, any>): Promise<any> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const txt = await res.text()
  try {
    const outer = JSON.parse(txt)
    if (typeof outer === 'string') {
      try {
        return JSON.parse(outer)
      } catch {
        return outer
      }
    }
    return outer
  } catch {
    return txt
  }
}

class AutoBaseController {
  private items: BaseDocItem[] = []
  private allFolders: string[] = []
  private allStatuses: string[] = []
  private allTags: string[] = []
  private prefs: BaseViewPrefs = {
    view_mode: 'table',
    folder: '',
    status: '',
    tag: '',
    search: '',
    sort_by: 'title',
    sort_dir: 'asc',
  }
  private prefsLoaded = false
  private loading = false
  private dirtyGuardMsg = ''
  private dirtyGuardPath = ''
  private toastMsg = ''
  private toastTimer: any = null
  private savePrefsTimer: any = null
  private draggingPath = ''
  private addingTagPath = ''
  private editingTitlePath = ''
  private kanbanCreateCol: string | null = null // null = closed; "" = 未分类; other = status
  private topCreateOpen = false
  private createFormat: 'ad' | 'md' = 'ad'
  private createError = ''
  private lastHost: HTMLElement | null = null

  public isInlineEditing(): boolean {
    return this.addingTagPath !== '' || this.editingTitlePath !== '' || this.kanbanCreateCol !== null || this.topCreateOpen
  }

  public cancelInlineEditing(): boolean {
    if (!this.isInlineEditing()) return false
    this.addingTagPath = ''
    this.editingTitlePath = ''
    this.kanbanCreateCol = null
    this.topCreateOpen = false
    this.createError = ''
    this.render()
    return true
  }

  public getState() {
    return {
      prefs: { ...this.prefs },
      totalCount: this.items.length,
      filteredCount: this.filteredItems().length,
      dirtyGuardMsg: this.dirtyGuardMsg,
      dirtyGuardPath: this.dirtyGuardPath,
      toastMsg: this.toastMsg,
    }
  }

  public async refresh(forceReloadPrefs = false): Promise<void> {
    const st = (globalThis as any).__autoJadeStore
    const isOpen = Boolean(unwrapRef(st?.base_open))
    if (!isOpen) return
    ensureStyles()
    const host = document.querySelector('.jade-base-host') as HTMLElement | null
    if (!host) {
      setTimeout(() => this.refresh(forceReloadPrefs), 20)
      return
    }
    this.lastHost = host
    this.loading = true
    if (this.items.length === 0) this.render()

    try {
      const reqs: Promise<any>[] = [apiGetJson('/api/base_query')]
      const shouldLoadPrefs = !this.prefsLoaded || forceReloadPrefs
      if (shouldLoadPrefs) reqs.push(apiGetJson('/api/base_views_get'))
      const [qRes, vRes] = await Promise.all(reqs)

      if (qRes && qRes.ok && Array.isArray(qRes.items)) {
        this.items = qRes.items
        this.allFolders = Array.isArray(qRes.folders) ? qRes.folders : []
        this.allStatuses = Array.isArray(qRes.statuses) ? qRes.statuses : []
        this.allTags = Array.isArray(qRes.tags) ? qRes.tags : []
      }
      if (shouldLoadPrefs && vRes && vRes.ok) {
        this.prefsLoaded = true
        this.prefs = {
          view_mode: (vRes.view_mode === 'kanban' || vRes.view_mode === 'gallery') ? vRes.view_mode : 'table',
          folder: String(vRes.folder || ''),
          status: String(vRes.status || ''),
          tag: String(vRes.tag || ''),
          search: String(vRes.search || ''),
          sort_by: vRes.sort_by || 'title',
          sort_dir: vRes.sort_dir === 'desc' ? 'desc' : 'asc',
        }
        if (vRes.corrupt && vRes.diagnostic) {
          this.showToast(String(vRes.diagnostic))
        }
      }
    } catch (err) {
      this.showDirtyGuard('加载 AutoBase 数据失败：' + String(err), '')
    } finally {
      this.loading = false
      this.render()
    }
  }

  private persistPrefs(debounceMs = 0): void {
    const send = () => {
      apiPostJson('/api/base_views_set', {
        view_mode: this.prefs.view_mode,
        folder: this.prefs.folder,
        status: this.prefs.status,
        tag: this.prefs.tag,
        search: this.prefs.search,
        sort_by: this.prefs.sort_by,
        sort_dir: this.prefs.sort_dir,
      }).catch(() => {})
    }
    if (this.savePrefsTimer) clearTimeout(this.savePrefsTimer)
    if (debounceMs > 0) {
      this.savePrefsTimer = setTimeout(send, debounceMs)
    } else {
      send()
    }
  }

  private showToast(msg: string): void {
    this.toastMsg = msg
    if (this.toastTimer) clearTimeout(this.toastTimer)
    this.toastTimer = setTimeout(() => {
      this.toastMsg = ''
      this.render()
    }, 3200)
    this.render()
  }

  private showDirtyGuard(msg: string, path: string): void {
    this.dirtyGuardMsg = msg
    this.dirtyGuardPath = path
    this.render()
  }

  private clearDirtyGuard(): void {
    this.dirtyGuardMsg = ''
    this.dirtyGuardPath = ''
    this.render()
  }

  public setViewMode(mode: BaseViewMode): void {
    if (this.prefs.view_mode === mode) return
    this.prefs.view_mode = mode
    this.kanbanCreateCol = null
    this.persistPrefs(0)
    this.render()
  }

  private statusOptions(): string[] {
    const out = ['待办', '进行中', '已完成']
    for (const s of this.allStatuses) {
      if (s && !out.includes(s)) out.push(s)
    }
    for (const it of this.items) {
      if (it.status && !out.includes(it.status)) out.push(it.status)
    }
    out.push('')
    return out
  }

  private kanbanColumns(): string[] {
    const cols = [...DEFAULT_STATUS_COLUMNS]
    const extras: string[] = []
    for (const s of this.allStatuses) {
      if (s && !cols.includes(s) && !extras.includes(s)) extras.push(s)
    }
    for (const it of this.items) {
      if (it.status && !cols.includes(it.status) && !extras.includes(it.status)) extras.push(it.status)
    }
    // Insert custom statuses right before 未分类 ("")
    return ['待办', '进行中', '已完成', ...extras, '']
  }

  private filteredItems(): BaseDocItem[] {
    const q = this.prefs.search.trim().toLowerCase()
    const fld = this.prefs.folder
    const st = this.prefs.status
    const tg = this.prefs.tag

    const list = this.items.filter((it) => {
      if (fld) {
        if (fld === '__root__') {
          if (it.folder !== '') return false
        } else if (it.folder !== fld && !it.folder.startsWith(fld + '/')) {
          return false
        }
      }
      if (st) {
        if (st === '__none__') {
          if (it.status !== '') return false
        } else if (it.status !== st) {
          return false
        }
      }
      if (tg) {
        if (!Array.isArray(it.tags) || !it.tags.includes(tg)) return false
      }
      if (q) {
        const hay = [it.title, it.path, it.status, it.priority, it.excerpt, ...(it.tags || [])].join(' ').toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })

    const dir = this.prefs.sort_dir === 'desc' ? -1 : 1
    const by = this.prefs.sort_by
    list.sort((a, b) => {
      let cmp = 0
      if (by === 'priority') {
        const ra = PRIORITY_RANK[a.priority] ?? 3
        const rb = PRIORITY_RANK[b.priority] ?? 3
        cmp = ra - rb
      } else if (by === 'status') {
        const ra = STATUS_RANK[a.status] ?? 2.5
        const rb = STATUS_RANK[b.status] ?? 2.5
        cmp = ra - rb
      } else if (by === 'size') {
        cmp = (a.size || 0) - (b.size || 0)
      } else if (by === 'folder') {
        cmp = (a.folder || '').localeCompare(b.folder || '', 'zh-CN')
      } else if (by === 'fmt') {
        cmp = (a.fmt || '').localeCompare(b.fmt || '')
      } else if (by === 'updated') {
        cmp = (a.updated || String(a.mtime || 0)).localeCompare(b.updated || String(b.mtime || 0))
      } else {
        cmp = (a.title || a.path).localeCompare(b.title || b.path, 'zh-CN')
      }
      if (cmp === 0) cmp = a.path.localeCompare(b.path)
      return cmp * dir
    })
    return list
  }

  private recomputeFacets(): void {
    const fSet = new Set<string>()
    const sSet = new Set<string>()
    const tSet = new Set<string>()
    for (const it of this.items) {
      if (it.folder) fSet.add(it.folder)
      if (it.status) sSet.add(it.status)
      for (const tg of it.tags || []) {
        if (tg) tSet.add(tg)
      }
    }
    this.allFolders = Array.from(fSet).sort((a, b) => a.localeCompare(b, 'zh-CN'))
    this.allStatuses = Array.from(sSet)
    this.allTags = Array.from(tSet).sort((a, b) => a.localeCompare(b, 'zh-CN'))
  }

  private async patchProp(item: BaseDocItem, key: string, value: string): Promise<boolean> {
    // SAFETY GUARD: Check if target document has unsaved dirty modifications in editor
    const openTab = findOpenTab(item.path)
    if (openTab && openTab.dirty) {
      this.showDirtyGuard(
        `已阻止写回：文档「${item.path}」在编辑器中存在未保存修改，请先保存（Ctrl+S）后再从 AutoBase 修改属性。`,
        item.path,
      )
      return false
    }

    try {
      const res = await apiPostJson('/api/base_patch_prop', {
        path: item.path,
        expected_version: item.expected_version,
        key,
        value,
      })

      if (!res || !res.ok) {
        const msg = res?.error || '属性更新失败（版本冲突或权限受限）'
        this.showDirtyGuard(`写回被拒绝（${res?.status || 'error'}）：${msg}`, item.path)
        if (res?.status === 'conflict') {
          await this.refresh(false)
        } else {
          this.render()
        }
        return false
      }

      this.dirtyGuardMsg = ''
      this.dirtyGuardPath = ''
      if (res.item) {
        const idx = this.items.findIndex((x) => x.path === item.path)
        if (idx >= 0) this.items[idx] = res.item
      } else {
        item.expected_version = String(res.expected_version || item.expected_version)
      }
      this.recomputeFacets()

      // CLEAN OPEN-TAB SYNC: sync in-memory content & disk_version without turning dirty
      if (openTab && !openTab.dirty && typeof res.content === 'string') {
        const st = (globalThis as any).__autoJadeStore
        st?.BaseSyncCleanTab?.(item.path, res.content, String(res.expected_version || ''))
        setTimeout(() => (globalThis as any).__autoJadeSyncProperties?.(), 30)
      }

      if (res.status === 'saved') {
        this.showToast(`已更新「${item.title}」的 ${key}（正文逐字节无损）`)
        const app = (globalThis as any).__autoJadeApp
        app?.NamesRefresh?.()
      } else {
        this.render()
      }
      return true
    } catch (err) {
      this.showDirtyGuard('写回失败：' + String(err), item.path)
      return false
    }
  }

  private async createDocInStatus(titleRaw: string, targetStatus: string, fmt: 'ad' | 'md'): Promise<boolean> {
    const title = titleRaw.trim()
    if (!title) {
      this.createError = '请输入文档标题'
      this.render()
      return false
    }
    const safe = sanitizeFileStem(title)
    if (!safe) {
      this.createError = '标题包含无效文件名字符'
      this.render()
      return false
    }
    const folderPrefix = this.prefs.folder && this.prefs.folder !== '__root__' ? `${this.prefs.folder}/` : ''
    const relPath = `${folderPrefix}${safe}.${fmt}`

    const fmLines: string[] = ['---', `title: ${yamlScalar(title)}`]
    if (targetStatus) {
      fmLines.push(`status: ${yamlScalar(targetStatus)}`)
    }
    if (this.prefs.tag) {
      fmLines.push('tags:')
      fmLines.push(`  - ${yamlScalar(this.prefs.tag)}`)
    }
    fmLines.push('---', `# ${title}`, '', '')
    const content = fmLines.join('\n')

    try {
      const rawEnv = await apiPostJson('/api/write_source_versioned', {
        path: relPath,
        expected_version: '',
        body: content,
        mode: 'create',
      })
      const envStr = typeof rawEnv === 'string' ? rawEnv : String(rawEnv ?? '')
      const statusLine = envStr.split('\n')[0] || ''
      if (statusLine === 'exists') {
        this.createError = `文档「${relPath}」已存在，未覆盖`
        this.render()
        return false
      }
      if (statusLine !== 'saved') {
        this.createError = `创建失败（${statusLine || 'unknown'}）`
        this.render()
        return false
      }

      this.kanbanCreateCol = null
      this.topCreateOpen = false
      this.createError = ''
      this.showToast(`已创建文档「${relPath}」`)
      await this.refresh(false)
      const app = (globalThis as any).__autoJadeApp
      app?.NamesRefresh?.()
      return true
    } catch (err) {
      this.createError = '创建失败：' + String(err)
      this.render()
      return false
    }
  }

  private openDoc(relPath: string): void {
    const app = (globalThis as any).__autoJadeApp
    app?.ActBaseOpenDoc?.(relPath)
  }

  private render(): void {
    const host = document.querySelector('.jade-base-host') as HTMLElement | null
    if (!host) return
    this.lastHost = host

    // Preserve search input focus & caret across re-renders
    const activeEl = document.activeElement as HTMLElement | null
    const wasSearchFocused = Boolean(activeEl && activeEl.classList.contains('jade-base-search-input'))
    const searchSelStart = wasSearchFocused ? (activeEl as HTMLInputElement).selectionStart : null
    const searchSelEnd = wasSearchFocused ? (activeEl as HTMLInputElement).selectionEnd : null

    const filtered = this.filteredItems()

    const root = document.createElement('div')
    root.className = 'jade-base-root'
    root.setAttribute('data-view-mode', this.prefs.view_mode)
    root.setAttribute('data-total-count', String(this.items.length))
    root.setAttribute('data-filtered-count', String(filtered.length))

    // 1. Toolbar (View switcher + Filters + Sort + New Record)
    root.appendChild(this.buildToolbar(filtered.length))

    // Optional top-bar create form
    if (this.topCreateOpen) {
      root.appendChild(this.buildTopCreateBar())
    }

    // 2. Dirty-Tab Guard / Conflict Warning Banner
    if (this.dirtyGuardMsg) {
      const warn = document.createElement('div')
      warn.className = 'jade-base-dirty-guard'
      warn.setAttribute('role', 'alert')
      const txt = document.createElement('span')
      txt.textContent = '⚠ ' + this.dirtyGuardMsg
      warn.appendChild(txt)

      const acts = document.createElement('div')
      acts.className = 'jade-base-dirty-guard-actions'
      if (this.dirtyGuardPath) {
        const openBtn = document.createElement('button')
        openBtn.type = 'button'
        openBtn.className = 'jade-base-dirty-guard-btn'
        openBtn.textContent = '前往保存'
        openBtn.addEventListener('click', () => this.openDoc(this.dirtyGuardPath))
        acts.appendChild(openBtn)
      }
      const dismissBtn = document.createElement('button')
      dismissBtn.type = 'button'
      dismissBtn.className = 'jade-base-dirty-guard-btn'
      dismissBtn.textContent = '关闭'
      dismissBtn.addEventListener('click', () => this.clearDirtyGuard())
      acts.appendChild(dismissBtn)
      warn.appendChild(acts)
      root.appendChild(warn)
    }

    // 3. Toast notification
    if (this.toastMsg) {
      const toast = document.createElement('div')
      toast.className = 'jade-base-toast'
      toast.textContent = '✓ ' + this.toastMsg
      root.appendChild(toast)
    }

    // 4. Main View Body
    const body = document.createElement('div')
    body.className = 'jade-base-body'
    if (this.loading && this.items.length === 0) {
      const empty = document.createElement('div')
      empty.className = 'jade-base-empty'
      empty.textContent = '正在扫描工作区文档…'
      body.appendChild(empty)
    } else if (this.prefs.view_mode === 'table') {
      body.appendChild(this.buildTableView(filtered))
    } else if (this.prefs.view_mode === 'kanban') {
      body.appendChild(this.buildKanbanView(filtered))
    } else {
      body.appendChild(this.buildGalleryView(filtered))
    }
    root.appendChild(body)

    host.innerHTML = ''
    host.appendChild(root)

    if (wasSearchFocused) {
      const nextSearch = host.querySelector('.jade-base-search-input') as HTMLInputElement | null
      if (nextSearch) {
        nextSearch.focus()
        if (searchSelStart !== null && searchSelEnd !== null) {
          try {
            nextSearch.setSelectionRange(searchSelStart, searchSelEnd)
          } catch {}
        }
      }
    }
  }

  private buildToolbar(filteredCount: number): HTMLElement {
    const bar = document.createElement('div')
    bar.className = 'jade-base-toolbar'

    // Row 1: View switcher + filters + sort + count + new button
    const row1 = document.createElement('div')
    row1.className = 'jade-base-toolbar-row'

    const switcher = document.createElement('div')
    switcher.className = 'jade-base-view-switcher'
    const modes: { id: BaseViewMode; label: string; icon: string }[] = [
      { id: 'table', label: '表格', icon: '▦' },
      { id: 'kanban', label: '看板', icon: '▥' },
      { id: 'gallery', label: '画廊', icon: '❖' },
    ]
    for (const m of modes) {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = `jade-base-view-btn jade-base-view-${m.id}${this.prefs.view_mode === m.id ? ' is-active' : ''}`
      btn.setAttribute('data-view', m.id)
      btn.textContent = `${m.icon} ${m.label}`
      btn.addEventListener('click', () => this.setViewMode(m.id))
      switcher.appendChild(btn)
    }
    row1.appendChild(switcher)

    // Folder filter
    const fldSel = document.createElement('select')
    fldSel.className = 'jade-base-select jade-base-filter-folder'
    fldSel.setAttribute('aria-label', '按目录筛选')
    const optAllFld = document.createElement('option')
    optAllFld.value = ''
    optAllFld.textContent = '目录: 全部'
    fldSel.appendChild(optAllFld)
    const optRoot = document.createElement('option')
    optRoot.value = '__root__'
    optRoot.textContent = '目录: / (根)'
    fldSel.appendChild(optRoot)
    for (const f of this.allFolders) {
      const o = document.createElement('option')
      o.value = f
      o.textContent = `目录: /${f}`
      fldSel.appendChild(o)
    }
    fldSel.value = this.prefs.folder
    fldSel.addEventListener('change', () => {
      this.prefs.folder = fldSel.value
      this.persistPrefs(0)
      this.render()
    })
    row1.appendChild(fldSel)

    // Status filter
    const stSel = document.createElement('select')
    stSel.className = 'jade-base-select jade-base-filter-status'
    stSel.setAttribute('aria-label', '按状态筛选')
    const optAllSt = document.createElement('option')
    optAllSt.value = ''
    optAllSt.textContent = '状态: 全部'
    stSel.appendChild(optAllSt)
    for (const s of this.statusOptions()) {
      const o = document.createElement('option')
      o.value = s || '__none__'
      o.textContent = s ? `状态: ${s}` : '状态: 未分类'
      stSel.appendChild(o)
    }
    stSel.value = this.prefs.status
    stSel.addEventListener('change', () => {
      this.prefs.status = stSel.value
      this.persistPrefs(0)
      this.render()
    })
    row1.appendChild(stSel)

    // Tag filter
    const tgSel = document.createElement('select')
    tgSel.className = 'jade-base-select jade-base-filter-tag'
    tgSel.setAttribute('aria-label', '按标签筛选')
    const optAllTg = document.createElement('option')
    optAllTg.value = ''
    optAllTg.textContent = '标签: 全部'
    tgSel.appendChild(optAllTg)
    for (const t of this.allTags) {
      const o = document.createElement('option')
      o.value = t
      o.textContent = `标签: #${t}`
      tgSel.appendChild(o)
    }
    tgSel.value = this.prefs.tag
    tgSel.addEventListener('change', () => {
      this.prefs.tag = tgSel.value
      this.persistPrefs(0)
      this.render()
    })
    row1.appendChild(tgSel)

    // Search input
    const searchWrap = document.createElement('div')
    searchWrap.className = 'jade-base-search-wrap'
    const searchInp = document.createElement('input')
    searchInp.type = 'text'
    searchInp.className = 'jade-base-search-input jade-base-filter-search'
    searchInp.placeholder = '搜索文档标题 / 路径 / 标签…'
    searchInp.value = this.prefs.search
    searchInp.addEventListener('input', () => {
      this.prefs.search = searchInp.value
      this.persistPrefs(120)
      this.render()
    })
    searchWrap.appendChild(searchInp)
    if (this.prefs.search) {
      const clr = document.createElement('button')
      clr.type = 'button'
      clr.className = 'jade-base-search-clear'
      clr.textContent = '×'
      clr.addEventListener('click', () => {
        this.prefs.search = ''
        this.persistPrefs(0)
        this.render()
      })
      searchWrap.appendChild(clr)
    }
    row1.appendChild(searchWrap)

    // Sort controls
    const sortSel = document.createElement('select')
    sortSel.className = 'jade-base-select jade-base-sort-by'
    sortSel.setAttribute('aria-label', '排序字段')
    const sortOpts: [BaseSortBy, string][] = [
      ['title', '排序: 标题'],
      ['status', '排序: 状态'],
      ['priority', '排序: 优先级'],
      ['folder', '排序: 目录'],
      ['fmt', '排序: 格式'],
      ['size', '排序: 大小'],
    ]
    for (const [val, label] of sortOpts) {
      const o = document.createElement('option')
      o.value = val
      o.textContent = label
      sortSel.appendChild(o)
    }
    sortSel.value = this.prefs.sort_by
    sortSel.addEventListener('change', () => {
      this.prefs.sort_by = sortSel.value as BaseSortBy
      this.persistPrefs(0)
      this.render()
    })
    row1.appendChild(sortSel)

    const sortDirBtn = document.createElement('button')
    sortDirBtn.type = 'button'
    sortDirBtn.className = 'jade-base-sort-dir'
    sortDirBtn.textContent = this.prefs.sort_dir === 'asc' ? '↑ 升序' : '↓ 降序'
    sortDirBtn.addEventListener('click', () => {
      this.prefs.sort_dir = this.prefs.sort_dir === 'asc' ? 'desc' : 'asc'
      this.persistPrefs(0)
      this.render()
    })
    row1.appendChild(sortDirBtn)

    // Record count
    const cnt = document.createElement('span')
    cnt.className = 'jade-base-count'
    cnt.textContent = `显示 ${filteredCount} / ${this.items.length} 条记录`
    row1.appendChild(cnt)

    // Primary "+ 新建记录" button
    const newBtn = document.createElement('button')
    newBtn.type = 'button'
    newBtn.className = 'jade-base-new-btn'
    newBtn.textContent = '+ 新建记录'
    newBtn.addEventListener('click', () => {
      this.topCreateOpen = !this.topCreateOpen
      this.kanbanCreateCol = null
      this.createError = ''
      this.render()
      setTimeout(() => {
        const inp = document.querySelector('.jade-base-top-create-input') as HTMLInputElement | null
        inp?.focus()
      }, 10)
    })
    row1.appendChild(newBtn)

    bar.appendChild(row1)
    return bar
  }

  private buildTopCreateBar(): HTMLElement {
    const bar = document.createElement('div')
    bar.className = 'jade-base-create-bar'

    const inp = document.createElement('input')
    inp.type = 'text'
    inp.className = 'jade-base-create-title-input jade-base-top-create-input'
    inp.style.maxWidth = '280px'
    inp.placeholder = '输入新文档标题…'

    const stSel = document.createElement('select')
    stSel.className = 'jade-base-select'
    for (const s of this.statusOptions()) {
      const o = document.createElement('option')
      o.value = s
      o.textContent = s || '未分类'
      stSel.appendChild(o)
    }
    stSel.value = this.prefs.status && this.prefs.status !== '__none__' ? this.prefs.status : '待办'

    const fmtSel = document.createElement('select')
    fmtSel.className = 'jade-base-select'
    fmtSel.innerHTML = '<option value="ad">.ad</option><option value="md">.md</option>'
    fmtSel.value = this.createFormat
    fmtSel.addEventListener('change', () => {
      this.createFormat = fmtSel.value === 'md' ? 'md' : 'ad'
    })

    const submit = document.createElement('button')
    submit.type = 'button'
    submit.className = 'jade-base-new-btn'
    submit.textContent = '确认创建'
    const doSubmit = () => this.createDocInStatus(inp.value, stSel.value, this.createFormat)
    submit.addEventListener('click', doSubmit)
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        doSubmit()
      } else if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        this.cancelInlineEditing()
      }
    })

    const cancel = document.createElement('button')
    cancel.type = 'button'
    cancel.className = 'jade-base-open-btn'
    cancel.textContent = '取消'
    cancel.addEventListener('click', () => this.cancelInlineEditing())

    bar.appendChild(inp)
    bar.appendChild(stSel)
    bar.appendChild(fmtSel)
    bar.appendChild(submit)
    bar.appendChild(cancel)

    if (this.createError) {
      const err = document.createElement('span')
      err.style.color = '#ef4444'
      err.style.fontSize = '12px'
      err.textContent = this.createError
      bar.appendChild(err)
    }
    return bar
  }

  private buildTableView(items: BaseDocItem[]): HTMLElement {
    if (items.length === 0) {
      const empty = document.createElement('div')
      empty.className = 'jade-base-empty'
      empty.textContent = '没有符合当前筛选条件的文档记录'
      return empty
    }

    const wrap = document.createElement('div')
    wrap.className = 'jade-base-table-wrap'

    const table = document.createElement('table')
    table.className = 'jade-base-table'

    const thead = document.createElement('thead')
    const headRow = document.createElement('tr')
    const cols: { label: string; sortKey?: BaseSortBy }[] = [
      { label: '标题', sortKey: 'title' },
      { label: '状态', sortKey: 'status' },
      { label: '优先级', sortKey: 'priority' },
      { label: '标签' },
      { label: '目录', sortKey: 'folder' },
      { label: '格式', sortKey: 'fmt' },
      { label: '操作' },
    ]
    for (const c of cols) {
      const th = document.createElement('th')
      if (c.sortKey) {
        th.className = 'is-sortable'
        th.setAttribute('data-sort-col', c.sortKey)
        const arrow = this.prefs.sort_by === c.sortKey ? (this.prefs.sort_dir === 'asc' ? ' ↑' : ' ↓') : ''
        th.textContent = c.label + arrow
        th.addEventListener('click', () => {
          if (this.prefs.sort_by === c.sortKey) {
            this.prefs.sort_dir = this.prefs.sort_dir === 'asc' ? 'desc' : 'asc'
          } else {
            this.prefs.sort_by = c.sortKey!
            this.prefs.sort_dir = 'asc'
          }
          this.persistPrefs(0)
          this.render()
        })
      } else {
        th.textContent = c.label
      }
      headRow.appendChild(th)
    }
    thead.appendChild(headRow)
    table.appendChild(thead)

    const tbody = document.createElement('tbody')
    const statusOpts = this.statusOptions()

    for (const it of items) {
      const tr = document.createElement('tr')
      tr.className = 'jade-base-row'
      tr.setAttribute('data-path', it.path)

      // 1. Title cell (click opens, pencil edits title frontmatter)
      const tdTitle = document.createElement('td')
      const titleWrap = document.createElement('div')
      titleWrap.className = 'jade-base-row-title-wrap'
      if (this.editingTitlePath === it.path) {
        const inp = document.createElement('input')
        inp.type = 'text'
        inp.className = 'jade-base-create-title-input jade-base-title-input'
        inp.style.height = '24px'
        inp.value = it.fm_title || it.title
        const commitTitle = () => {
          this.editingTitlePath = ''
          this.patchProp(it, 'title', inp.value.trim())
        }
        inp.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            commitTitle()
          } else if (e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            this.cancelInlineEditing()
          }
        })
        inp.addEventListener('blur', () => {
          if (this.editingTitlePath === it.path) {
            this.editingTitlePath = ''
            this.render()
          }
        })
        titleWrap.appendChild(inp)
        setTimeout(() => { inp.focus(); inp.select() }, 10)
      } else {
        const titleBtn = document.createElement('button')
        titleBtn.type = 'button'
        titleBtn.className = 'jade-base-row-title'
        titleBtn.textContent = it.title
        titleBtn.title = it.path
        titleBtn.addEventListener('click', () => this.openDoc(it.path))
        titleWrap.appendChild(titleBtn)

        const editBtn = document.createElement('button')
        editBtn.type = 'button'
        editBtn.className = 'jade-base-title-edit-btn'
        editBtn.title = '编辑标题属性'
        editBtn.textContent = '✎'
        editBtn.addEventListener('click', (e) => {
          e.stopPropagation()
          this.editingTitlePath = it.path
          this.addingTagPath = ''
          this.render()
        })
        titleWrap.appendChild(editBtn)
      }
      tdTitle.appendChild(titleWrap)
      tr.appendChild(tdTitle)

      // 2. Status cell (colored pill dropdown)
      const tdStatus = document.createElement('td')
      const stSel = document.createElement('select')
      stSel.className = `jade-base-cell-select jade-base-cell-status ${statusPillClass(it.status)}`
      stSel.setAttribute('data-path', it.path)
      for (const s of statusOpts) {
        const o = document.createElement('option')
        o.value = s
        o.textContent = s || '未分类'
        stSel.appendChild(o)
      }
      stSel.value = it.status || ''
      stSel.addEventListener('change', () => {
        this.patchProp(it, 'status', stSel.value)
      })
      tdStatus.appendChild(stSel)
      tr.appendChild(tdStatus)

      // 3. Priority cell
      const tdPrio = document.createElement('td')
      const prSel = document.createElement('select')
      prSel.className = `jade-base-cell-select jade-base-cell-priority ${priorityPillClass(it.priority)}`
      prSel.setAttribute('data-path', it.path)
      for (const p of PRIORITIES) {
        const o = document.createElement('option')
        o.value = p
        o.textContent = p || '无'
        prSel.appendChild(o)
      }
      prSel.value = it.priority || ''
      prSel.addEventListener('change', () => {
        this.patchProp(it, 'priority', prSel.value)
      })
      tdPrio.appendChild(prSel)
      tr.appendChild(tdPrio)

      // 4. Tags cell (inline chips + add/remove)
      const tdTags = document.createElement('td')
      const tagsBox = document.createElement('div')
      tagsBox.className = 'jade-base-card-pills'
      for (const tg of it.tags || []) {
        const chip = document.createElement('span')
        chip.className = 'jade-base-tag-chip'
        const lbl = document.createElement('span')
        lbl.textContent = `#${tg}`
        chip.appendChild(lbl)
        const rm = document.createElement('button')
        rm.type = 'button'
        rm.className = 'jade-base-tag-remove'
        rm.setAttribute('data-tag', tg)
        rm.title = `移除标签 #${tg}`
        rm.textContent = '×'
        rm.addEventListener('click', (e) => {
          e.stopPropagation()
          const next = (it.tags || []).filter((x) => x !== tg)
          this.patchProp(it, 'tags', next.join(','))
        })
        chip.appendChild(rm)
        tagsBox.appendChild(chip)
      }
      if (this.addingTagPath === it.path) {
        const tinp = document.createElement('input')
        tinp.type = 'text'
        tinp.className = 'jade-base-tag-input'
        tinp.placeholder = '输入标签…'
        const commitTag = () => {
          const val = tinp.value.trim().replace(/^#+/, '')
          this.addingTagPath = ''
          if (!val) {
            this.render()
            return
          }
          const next = Array.from(new Set([...(it.tags || []), val]))
          this.patchProp(it, 'tags', next.join(','))
        }
        tinp.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            commitTag()
          } else if (e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            this.cancelInlineEditing()
          }
        })
        tinp.addEventListener('blur', () => {
          if (this.addingTagPath === it.path) {
            this.addingTagPath = ''
            this.render()
          }
        })
        tagsBox.appendChild(tinp)
        setTimeout(() => tinp.focus(), 10)
      } else {
        const addBtn = document.createElement('button')
        addBtn.type = 'button'
        addBtn.className = 'jade-base-tag-add-btn'
        addBtn.textContent = '+ 标签'
        addBtn.addEventListener('click', (e) => {
          e.stopPropagation()
          this.addingTagPath = it.path
          this.editingTitlePath = ''
          this.render()
        })
        tagsBox.appendChild(addBtn)
      }
      tdTags.appendChild(tagsBox)
      tr.appendChild(tdTags)

      // 5. Folder cell
      const tdFolder = document.createElement('td')
      tdFolder.style.color = 'var(--jb-muted)'
      tdFolder.style.fontSize = '12px'
      tdFolder.textContent = it.folder ? `/${it.folder}` : '/'
      tr.appendChild(tdFolder)

      // 6. Format cell
      const tdFmt = document.createElement('td')
      const fmtBadge = document.createElement('span')
      fmtBadge.className = 'jade-base-fmt-badge'
      fmtBadge.textContent = `.${it.fmt}`
      tdFmt.appendChild(fmtBadge)
      tr.appendChild(tdFmt)

      // 7. Actions cell
      const tdAct = document.createElement('td')
      const openBtn = document.createElement('button')
      openBtn.type = 'button'
      openBtn.className = 'jade-base-open-btn'
      openBtn.textContent = '打开'
      openBtn.addEventListener('click', () => this.openDoc(it.path))
      tdAct.appendChild(openBtn)
      tr.appendChild(tdAct)

      tbody.appendChild(tr)
    }

    table.appendChild(tbody)
    wrap.appendChild(table)
    return wrap
  }

  private buildKanbanView(items: BaseDocItem[]): HTMLElement {
    const board = document.createElement('div')
    board.className = 'jade-base-kanban'

    const cols = this.kanbanColumns()
    const statusOpts = this.statusOptions()

    for (const colStatus of cols) {
      const colItems = items.filter((it) => (it.status || '') === colStatus)
      const colLabel = colStatus || '未分类'

      const colEl = document.createElement('div')
      colEl.className = 'jade-base-kanban-col'
      colEl.setAttribute('data-status', colStatus)
      colEl.setAttribute('data-col-label', colLabel)

      // Drag-and-drop column target handlers
      colEl.addEventListener('dragover', (e) => {
        e.preventDefault()
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
        colEl.classList.add('jade-base-col-dragover')
      })
      colEl.addEventListener('dragleave', (e) => {
        const rel = e.relatedTarget as Node | null
        if (!rel || !colEl.contains(rel)) {
          colEl.classList.remove('jade-base-col-dragover')
        }
      })
      colEl.addEventListener('drop', (e) => {
        e.preventDefault()
        colEl.classList.remove('jade-base-col-dragover')
        const dragged = (e.dataTransfer && e.dataTransfer.getData('text/plain')) || this.draggingPath
        this.draggingPath = ''
        if (!dragged) return
        const targetItem = this.items.find((x) => x.path === dragged)
        if (!targetItem) return
        if ((targetItem.status || '') === colStatus) return
        this.patchProp(targetItem, 'status', colStatus)
      })

      // Column header
      const head = document.createElement('div')
      head.className = 'jade-base-kanban-col-head'
      const headLeft = document.createElement('div')
      headLeft.style.display = 'flex'
      headLeft.style.alignItems = 'center'
      headLeft.style.gap = '7px'
      const dot = document.createElement('span')
      dot.style.width = '8px'
      dot.style.height = '8px'
      dot.style.borderRadius = '9999px'
      dot.style.background = statusAccentColor(colStatus)
      headLeft.appendChild(dot)
      const labelSpan = document.createElement('span')
      labelSpan.textContent = colLabel
      headLeft.appendChild(labelSpan)
      head.appendChild(headLeft)

      const countSpan = document.createElement('span')
      countSpan.className = 'jade-base-kanban-col-count'
      countSpan.textContent = String(colItems.length)
      head.appendChild(countSpan)
      colEl.appendChild(head)

      // Cards container
      const cardsWrap = document.createElement('div')
      cardsWrap.className = 'jade-base-kanban-cards'

      for (const it of colItems) {
        const card = document.createElement('div')
        card.className = 'jade-base-kanban-card'
        card.draggable = true
        card.setAttribute('data-path', it.path)

        card.addEventListener('dragstart', (e) => {
          this.draggingPath = it.path
          card.classList.add('is-dragging')
          if (e.dataTransfer) {
            e.dataTransfer.effectAllowed = 'move'
            e.dataTransfer.setData('text/plain', it.path)
          }
        })
        card.addEventListener('dragend', () => {
          this.draggingPath = ''
          card.classList.remove('is-dragging')
          document.querySelectorAll('.jade-base-col-dragover').forEach((el) => el.classList.remove('jade-base-col-dragover'))
        })

        const titleBtn = document.createElement('button')
        titleBtn.type = 'button'
        titleBtn.className = 'jade-base-card-title'
        titleBtn.textContent = it.title
        titleBtn.addEventListener('click', () => this.openDoc(it.path))
        card.appendChild(titleBtn)

        if (it.excerpt) {
          const ex = document.createElement('div')
          ex.className = 'jade-base-card-excerpt'
          ex.textContent = it.excerpt
          card.appendChild(ex)
        }

        const metaRow = document.createElement('div')
        metaRow.className = 'jade-base-card-meta'
        const pills = document.createElement('div')
        pills.className = 'jade-base-card-pills'
        if (it.priority) {
          const pPill = document.createElement('span')
          pPill.className = `jade-base-pill ${priorityPillClass(it.priority)}`
          pPill.textContent = it.priority
          pills.appendChild(pPill)
        }
        for (const tg of (it.tags || []).slice(0, 3)) {
          const tChip = document.createElement('span')
          tChip.className = 'jade-base-tag-chip'
          tChip.textContent = `#${tg}`
          pills.appendChild(tChip)
        }
        metaRow.appendChild(pills)

        const fmtBadge = document.createElement('span')
        fmtBadge.className = 'jade-base-fmt-badge'
        fmtBadge.textContent = `.${it.fmt}`
        metaRow.appendChild(fmtBadge)
        card.appendChild(metaRow)

        // Subtle footer with folder + quick status switcher
        const footRow = document.createElement('div')
        footRow.style.display = 'flex'
        footRow.style.alignItems = 'center'
        footRow.style.justifyContent = 'space-between'
        footRow.style.gap = '6px'
        footRow.style.paddingTop = '4px'
        footRow.style.borderTop = '1px solid var(--jb-border)'

        const fld = document.createElement('span')
        fld.style.fontSize = '11px'
        fld.style.color = 'var(--jb-muted)'
        fld.textContent = it.folder ? `/${it.folder}` : '/'
        footRow.appendChild(fld)

        const quickSel = document.createElement('select')
        quickSel.className = `jade-base-cell-select jade-base-card-status ${statusPillClass(it.status)}`
        quickSel.style.height = '22px'
        quickSel.style.fontSize = '10.5px'
        quickSel.style.padding = '0 14px 0 7px'
        quickSel.title = '快捷切换状态'
        for (const s of statusOpts) {
          const o = document.createElement('option')
          o.value = s
          o.textContent = s || '未分类'
          quickSel.appendChild(o)
        }
        quickSel.value = it.status || ''
        quickSel.addEventListener('click', (e) => e.stopPropagation())
        quickSel.addEventListener('change', () => {
          this.patchProp(it, 'status', quickSel.value)
        })
        footRow.appendChild(quickSel)
        card.appendChild(footRow)

        cardsWrap.appendChild(card)
      }

      const dropHint = document.createElement('div')
      dropHint.className = 'jade-base-kanban-drop-hint'
      dropHint.textContent = '拖拽到此处…'
      cardsWrap.appendChild(dropHint)

      colEl.appendChild(cardsWrap)

      // Column footer: "+ 新建文档"
      const footer = document.createElement('div')
      footer.className = 'jade-base-kanban-footer'
      if (this.kanbanCreateCol === colStatus) {
        const form = document.createElement('div')
        form.className = 'jade-base-kanban-create-form'

        const inp = document.createElement('input')
        inp.type = 'text'
        inp.className = 'jade-base-create-title-input'
        inp.placeholder = `在「${colLabel}」新建文档标题…`

        const acts = document.createElement('div')
        acts.className = 'jade-base-create-actions'

        const fmtSel = document.createElement('select')
        fmtSel.className = 'jade-base-select'
        fmtSel.style.height = '26px'
        fmtSel.innerHTML = '<option value="ad">.ad</option><option value="md">.md</option>'
        fmtSel.value = this.createFormat
        fmtSel.addEventListener('change', () => {
          this.createFormat = fmtSel.value === 'md' ? 'md' : 'ad'
        })

        const btnGroup = document.createElement('div')
        btnGroup.style.display = 'flex'
        btnGroup.style.gap = '5px'

        const cancelBtn = document.createElement('button')
        cancelBtn.type = 'button'
        cancelBtn.className = 'jade-base-open-btn jade-base-create-cancel'
        cancelBtn.textContent = '取消'
        cancelBtn.addEventListener('click', () => this.cancelInlineEditing())

        const submitBtn = document.createElement('button')
        submitBtn.type = 'button'
        submitBtn.className = 'jade-base-new-btn jade-base-create-submit'
        submitBtn.style.height = '26px'
        submitBtn.textContent = '创建'
        const doCreate = () => this.createDocInStatus(inp.value, colStatus, this.createFormat)
        submitBtn.addEventListener('click', doCreate)
        inp.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            doCreate()
          } else if (e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            this.cancelInlineEditing()
          }
        })

        btnGroup.appendChild(cancelBtn)
        btnGroup.appendChild(submitBtn)
        acts.appendChild(fmtSel)
        acts.appendChild(btnGroup)

        form.appendChild(inp)
        form.appendChild(acts)
        if (this.createError) {
          const err = document.createElement('div')
          err.style.color = '#ef4444'
          err.style.fontSize = '11px'
          err.textContent = this.createError
          form.appendChild(err)
        }
        footer.appendChild(form)
        setTimeout(() => inp.focus(), 10)
      } else {
        const addBtn = document.createElement('button')
        addBtn.type = 'button'
        addBtn.className = 'jade-base-kanban-add-btn'
        addBtn.setAttribute('data-status', colStatus)
        addBtn.textContent = '+ 新建文档'
        addBtn.addEventListener('click', () => {
          this.kanbanCreateCol = colStatus
          this.topCreateOpen = false
          this.createError = ''
          this.render()
        })
        footer.appendChild(addBtn)
      }
      colEl.appendChild(footer)

      board.appendChild(colEl)
    }

    return board
  }

  private buildGalleryView(items: BaseDocItem[]): HTMLElement {
    if (items.length === 0) {
      const empty = document.createElement('div')
      empty.className = 'jade-base-empty'
      empty.textContent = '没有符合当前筛选条件的文档记录'
      return empty
    }

    const grid = document.createElement('div')
    grid.className = 'jade-base-gallery'

    for (const it of items) {
      const card = document.createElement('div')
      card.className = 'jade-base-gallery-card'
      card.setAttribute('data-path', it.path)
      card.addEventListener('click', () => this.openDoc(it.path))

      const accent = document.createElement('div')
      accent.className = 'jade-base-gallery-accent'
      accent.style.background = statusAccentColor(it.status)
      card.appendChild(accent)

      const body = document.createElement('div')
      body.className = 'jade-base-gallery-body'

      const topRow = document.createElement('div')
      topRow.className = 'jade-base-card-meta'
      const pills = document.createElement('div')
      pills.className = 'jade-base-card-pills'
      const stPill = document.createElement('span')
      stPill.className = `jade-base-pill ${statusPillClass(it.status)}`
      stPill.textContent = it.status || '未分类'
      pills.appendChild(stPill)
      if (it.priority) {
        const prPill = document.createElement('span')
        prPill.className = `jade-base-pill ${priorityPillClass(it.priority)}`
        prPill.textContent = it.priority
        pills.appendChild(prPill)
      }
      topRow.appendChild(pills)

      const fmtBadge = document.createElement('span')
      fmtBadge.className = 'jade-base-fmt-badge'
      fmtBadge.textContent = `.${it.fmt}`
      topRow.appendChild(fmtBadge)
      body.appendChild(topRow)

      const title = document.createElement('div')
      title.style.fontSize = '15px'
      title.style.fontWeight = '600'
      title.style.color = 'var(--jb-text)'
      title.style.lineHeight = '1.35'
      title.textContent = it.title
      body.appendChild(title)

      const excerpt = document.createElement('div')
      excerpt.className = 'jade-base-card-excerpt'
      excerpt.textContent = it.excerpt || '（暂无正文摘要）'
      body.appendChild(excerpt)

      if (it.tags && it.tags.length > 0) {
        const tagsRow = document.createElement('div')
        tagsRow.className = 'jade-base-card-pills'
        for (const tg of it.tags) {
          const chip = document.createElement('span')
          chip.className = 'jade-base-tag-chip'
          chip.textContent = `#${tg}`
          tagsRow.appendChild(chip)
        }
        body.appendChild(tagsRow)
      }

      card.appendChild(body)

      const foot = document.createElement('div')
      foot.className = 'jade-base-gallery-footer'
      const fld = document.createElement('span')
      fld.textContent = it.folder ? `/${it.folder}` : '/'
      foot.appendChild(fld)
      const pathSpan = document.createElement('span')
      pathSpan.style.fontFamily = 'ui-monospace, SFMono-Regular, Menlo, monospace'
      pathSpan.textContent = it.path
      foot.appendChild(pathSpan)
      card.appendChild(foot)

      grid.appendChild(card)
    }

    return grid
  }
}

export function installAutoBaseBridge(): void {
  const g = globalThis as any
  if (g.__autoJadeBaseEngine) return
  g.__autoJadeBaseEngine = new AutoBaseController()
}
