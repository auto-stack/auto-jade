// transclusion-templates-client.ts — PLAN-064 Client Engine:
//   1. Live Block Transclusion (![[Target]], ![[Target#Heading]], ![[Target#^block]])
//      with in-memory dirty-buffer sync (Notion Synced Block style), cycle/depth guard,
//      missing target placeholder, and one-click jump-to-source (↗).
//   2. Smart Template Picker Modal (.jade-template-modal) with workspace + built-in templates,
//      live {{date}}/{{time}}/{{title}}/{{folder}} previews, single-step undo CM6 insertion,
//      and exclusive PLAN-044 document creation.
//   3. Independent Bookmarks System (Left Sidebar ★ 书签 tab, topbar star toggle, Outline
//      heading bookmark button, persisted strictly to <user_data_dir>/bookmarks.json).

export interface TemplateItem {
  id: string
  name: string
  source: 'workspace' | 'builtin' | string
  path: string
  fmt: 'ad' | 'md' | string
  content: string
  variables: string[]
}

export interface BookmarkItem {
  id: string
  path: string
  anchor: string
  title: string
  created_at: string
}

interface PageNameEntry {
  path: string
  title: string
  ext?: string
  dtitle?: string
  aliases?: string[]
}

interface TransclusionRef {
  raw: string
  target: string
  anchor: string
  alias: string
}

interface ResolvedTarget {
  found: boolean
  path: string
  displayName: string
  content: string
  isDirtyLive: boolean
  isOpenTab: boolean
}

const STYLE_ID = 'jade-plan064-styles'
const MAX_TRANSCLUSION_DEPTH = 3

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

function fileBasename(p: string): string {
  const n = normSlash(p)
  const parts = n.split('/').filter(Boolean)
  return parts.length > 0 ? parts[parts.length - 1] : n
}

function fileStem(p: string): string {
  const base = fileBasename(p)
  return base.replace(/\.(ad|md)$/i, '')
}

function folderOf(p: string): string {
  const n = normSlash(p)
  const idx = n.lastIndexOf('/')
  return idx > 0 ? n.slice(0, idx) : ''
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

function ensureStyles(): void {
  if (typeof document === 'undefined') return
  if (document.getElementById(STYLE_ID)) return
  const st = document.createElement('style')
  st.id = STYLE_ID
  st.textContent = `
/* ==== PLAN-064 Live Block Transclusion Cards ==== */
.jade-tc-source-hidden {
  display: none !important;
}
.jade-transclusion-host {
  margin: 10px 0;
  display: block;
  user-select: text;
}
.jade-transclusion-card {
  position: relative;
  border-radius: 10px;
  border: 1px solid rgba(99, 102, 241, 0.34);
  border-left: 3.5px solid #6366f1;
  background: #f8faff;
  color: #0f172a;
  overflow: hidden;
  box-shadow: 0 2px 10px rgba(79, 70, 229, 0.06);
  transition: border-color 150ms ease, box-shadow 150ms ease;
}
.dark .jade-transclusion-card {
  background: #141928;
  color: #e2e8f0;
  border-color: rgba(129, 140, 248, 0.35);
  border-left-color: #818cf8;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.32);
}
.jade-transclusion-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid rgba(99, 102, 241, 0.16);
  background: rgba(99, 102, 241, 0.05);
  font-size: 12px;
  line-height: 1.3;
}
.dark .jade-transclusion-header {
  border-bottom-color: rgba(129, 140, 248, 0.18);
  background: rgba(99, 102, 241, 0.09);
}
.jade-transclusion-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  color: #475569;
  font-weight: 500;
}
.dark .jade-transclusion-meta {
  color: #94a3b8;
}
.jade-transclusion-source-name {
  color: #1e293b;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dark .jade-transclusion-source-name {
  color: #e2e8f0;
}
.jade-transclusion-sync-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  font-weight: 500;
  white-space: nowrap;
}
.jade-transclusion-sync-badge.is-live {
  color: #4f46e5;
}
.dark .jade-transclusion-sync-badge.is-live {
  color: #a5b4fc;
}
.jade-transclusion-sync-dot {
  width: 7px;
  height: 7px;
  border-radius: 9999px;
  background: #94a3b8;
  display: inline-block;
  flex-shrink: 0;
}
.jade-transclusion-sync-badge.is-live .jade-transclusion-sync-dot {
  background: #818cf8;
  box-shadow: 0 0 0 3px rgba(129, 140, 248, 0.28);
}
.jade-transclusion-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}
.jade-transclusion-pill {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  padding: 2px 7px;
  border-radius: 5px;
  border: 1px solid rgba(99, 102, 241, 0.28);
  background: rgba(99, 102, 241, 0.08);
  color: #4338ca;
  max-width: 240px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dark .jade-transclusion-pill {
  border-color: rgba(129, 140, 248, 0.28);
  background: rgba(30, 41, 59, 0.72);
  color: #c7d2fe;
}
.jade-transclusion-jump {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  border: 1px solid rgba(99, 102, 241, 0.3);
  background: rgba(99, 102, 241, 0.08);
  color: #4338ca;
  cursor: pointer;
  font-size: 13px;
  line-height: 1;
  transition: background 140ms ease, color 140ms ease, border-color 140ms ease;
}
.jade-transclusion-jump:hover {
  background: #4f46e5;
  color: #ffffff;
  border-color: #4f46e5;
}
.dark .jade-transclusion-jump {
  border-color: rgba(129, 140, 248, 0.35);
  background: rgba(99, 102, 241, 0.14);
  color: #c7d2fe;
}
.dark .jade-transclusion-jump:hover {
  background: #6366f1;
  color: #ffffff;
}
.jade-transclusion-body {
  padding: 12px 14px;
  font-size: 13.5px;
  line-height: 1.65;
}
.jade-transclusion-body h1,
.jade-transclusion-body h2,
.jade-transclusion-body h3,
.jade-transclusion-body h4 {
  font-weight: 600;
  margin: 0 0 6px 0;
  line-height: 1.35;
  color: inherit;
}
.jade-transclusion-body h1 { font-size: 16px; }
.jade-transclusion-body h2 { font-size: 15px; }
.jade-transclusion-body h3 { font-size: 14px; }
.jade-transclusion-body p {
  margin: 0 0 6px 0;
}
.jade-transclusion-body p:last-child,
.jade-transclusion-body ul:last-child,
.jade-transclusion-body ol:last-child,
.jade-transclusion-body pre:last-child {
  margin-bottom: 0;
}
.jade-transclusion-body ul,
.jade-transclusion-body ol {
  margin: 4px 0 8px 0;
  padding-left: 20px;
}
.jade-transclusion-body ul {
  list-style-type: disc;
}
.jade-transclusion-body ol {
  list-style-type: decimal;
}
.jade-left-tabs {
  gap: 2px !important;
  padding-left: 4px !important;
  padding-right: 4px !important;
}
.jade-left-tabs > button:not(.jade-left-close) {
  padding-left: 4px !important;
  padding-right: 4px !important;
  font-size: 10.5px !important;
  min-width: 0 !important;
}
.jade-sidebar-tab-bookmarks.bg-primary:hover {
  background-color: hsl(var(--primary)) !important;
  color: hsl(var(--primary-foreground)) !important;
}
.jade-transclusion-body li {
  margin: 2px 0;
}
.jade-transclusion-body code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  padding: 1px 5px;
  border-radius: 4px;
  background: rgba(99, 102, 241, 0.1);
}
.jade-transclusion-body pre {
  margin: 6px 0;
  padding: 8px 10px;
  border-radius: 6px;
  background: rgba(15, 23, 42, 0.06);
  overflow-x: auto;
  font-size: 12px;
}
.dark .jade-transclusion-body pre {
  background: rgba(2, 6, 23, 0.55);
}
.jade-transclusion-body blockquote {
  margin: 6px 0;
  padding: 4px 10px;
  border-left: 3px solid rgba(99, 102, 241, 0.45);
  opacity: 0.9;
}

/* Cycle Warning Card */
.jade-transclusion-cycle {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 10px;
  border: 1px solid rgba(245, 158, 11, 0.55);
  background: #fffbeb;
  color: #92400e;
}
.dark .jade-transclusion-cycle {
  border-color: rgba(245, 158, 11, 0.45);
  background: linear-gradient(135deg, rgba(120, 53, 15, 0.34), rgba(69, 26, 3, 0.38));
  color: #fcd34d;
}
.jade-transclusion-cycle-icon {
  font-size: 16px;
  line-height: 1.2;
  color: #d97706;
  flex-shrink: 0;
  margin-top: 1px;
}
.dark .jade-transclusion-cycle-icon {
  color: #fbbf24;
}
.jade-transclusion-cycle-title {
  font-size: 13px;
  font-weight: 600;
  line-height: 1.4;
}
.jade-transclusion-cycle-sub {
  font-size: 11.5px;
  opacity: 0.85;
  margin-top: 2px;
}

/* Missing Target Placeholder Card */
.jade-transclusion-missing {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 14px;
  border-radius: 10px;
  border: 1px dashed rgba(148, 163, 184, 0.55);
  background: rgba(148, 163, 184, 0.08);
  color: #64748b;
  font-size: 12.5px;
}
.dark .jade-transclusion-missing {
  border-color: rgba(148, 163, 184, 0.32);
  background: rgba(30, 41, 59, 0.45);
  color: #94a3b8;
}

/* ==== PLAN-064 Smart Template Picker Modal ==== */
.jade-template-modal {
  width: 100%;
  border-radius: 14px;
  border: 1px solid #cbd5e1;
  background: #ffffff;
  color: #0f172a;
  box-shadow: 0 20px 50px rgba(15, 23, 42, 0.22);
  overflow: hidden;
  display: flex;
  flex-direction: column;
  font-size: 13px;
}
.dark .jade-template-modal {
  border-color: #2e374d;
  background: #171c28;
  color: #f1f5f9;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.58);
}
.jade-tpl-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid #e2e8f0;
}
.dark .jade-tpl-header {
  border-bottom-color: #262f42;
}
.jade-tpl-title {
  font-size: 14px;
  font-weight: 600;
  letter-spacing: -0.01em;
}
.jade-tpl-header-right {
  display: flex;
  align-items: center;
  gap: 8px;
}
.jade-tpl-esc-badge {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 10.5px;
  padding: 2px 6px;
  border-radius: 5px;
  border: 1px solid #cbd5e1;
  background: #f1f5f9;
  color: #475569;
}
.dark .jade-tpl-esc-badge {
  border-color: #334155;
  background: #1e293b;
  color: #94a3b8;
}
.jade-tpl-close {
  width: 26px;
  height: 26px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: #64748b;
  font-size: 16px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.jade-tpl-close:hover {
  background: rgba(148, 163, 184, 0.16);
  color: inherit;
}
.jade-tpl-search-wrap {
  padding: 10px 14px 8px 14px;
}
.jade-tpl-search {
  width: 100%;
  height: 34px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid #cbd5e1;
  background: #f8fafc;
  color: inherit;
  font-size: 13px;
  outline: none;
  box-sizing: border-box;
}
.jade-tpl-search:focus {
  border-color: #6366f1;
  box-shadow: 0 0 0 2px rgba(99, 102, 241, 0.18);
}
.dark .jade-tpl-search {
  border-color: #303b52;
  background: #111520;
  color: #f1f5f9;
}
.jade-tpl-list {
  padding: 4px 10px 8px 10px;
  max-height: 200px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.jade-tpl-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 8px 10px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
  font-size: 13px;
  transition: background 120ms ease;
}
.jade-tpl-item:hover {
  background: rgba(99, 102, 241, 0.08);
}
.jade-tpl-item.is-selected {
  background: #6366f1;
  color: #ffffff;
}
.jade-tpl-item-main {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.jade-tpl-item-name {
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.jade-tpl-badge {
  font-size: 10.5px;
  padding: 1px 6px;
  border-radius: 9999px;
  background: rgba(99, 102, 241, 0.12);
  color: #4f46e5;
  flex-shrink: 0;
}
.dark .jade-tpl-badge {
  background: rgba(129, 140, 248, 0.18);
  color: #c7d2fe;
}
.jade-tpl-item.is-selected .jade-tpl-badge {
  background: rgba(255, 255, 255, 0.22);
  color: #ffffff;
}
.jade-tpl-vars-box {
  padding: 10px 14px;
  border-top: 1px solid #e2e8f0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dark .jade-tpl-vars-box {
  border-top-color: #262f42;
}
.jade-tpl-section-lbl {
  font-size: 11px;
  font-weight: 600;
  color: #64748b;
}
.dark .jade-tpl-section-lbl {
  color: #94a3b8;
}
.jade-tpl-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.jade-tpl-chip {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  padding: 3px 8px;
  border-radius: 6px;
  border: 1px solid #cbd5e1;
  background: #f8fafc;
  color: #334155;
}
.dark .jade-tpl-chip {
  border-color: #303b52;
  background: #121722;
  color: #cbd5e1;
}
.jade-tpl-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.jade-tpl-title-input {
  flex: 1;
  height: 30px;
  padding: 0 9px;
  border-radius: 7px;
  border: 1px solid #cbd5e1;
  background: #f8fafc;
  color: inherit;
  font-size: 12px;
  outline: none;
}
.jade-tpl-title-input:focus {
  border-color: #6366f1;
}
.dark .jade-tpl-title-input {
  border-color: #303b52;
  background: #111520;
  color: #f1f5f9;
}
.jade-tpl-preview {
  max-height: 92px;
  overflow-y: auto;
  padding: 8px 10px;
  border-radius: 7px;
  border: 1px solid #e2e8f0;
  background: #f8fafc;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  line-height: 1.5;
  white-space: pre-wrap;
  color: #475569;
}
.dark .jade-tpl-preview {
  border-color: #262f42;
  background: #10141f;
  color: #94a3b8;
}
.jade-tpl-notice {
  padding: 7px 10px;
  border-radius: 7px;
  font-size: 12px;
  border: 1px solid rgba(245, 158, 11, 0.5);
  background: rgba(245, 158, 11, 0.12);
  color: #b45309;
}
.dark .jade-tpl-notice {
  color: #fcd34d;
}
.jade-tpl-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding: 12px 14px;
  border-top: 1px solid #e2e8f0;
  background: #f8fafc;
}
.dark .jade-tpl-footer {
  border-top-color: #262f42;
  background: #141925;
}
.jade-tpl-insert-btn {
  height: 32px;
  padding: 0 14px;
  border-radius: 8px;
  border: 1px solid #cbd5e1;
  background: #ffffff;
  color: #1e293b;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
}
.jade-tpl-insert-btn:hover {
  background: #f1f5f9;
}
.dark .jade-tpl-insert-btn {
  border-color: #36425a;
  background: #1e2536;
  color: #e2e8f0;
}
.dark .jade-tpl-insert-btn:hover {
  background: #273046;
}
.jade-tpl-new-btn {
  height: 32px;
  padding: 0 14px;
  border-radius: 8px;
  border: 1px solid #4f46e5;
  background: #6366f1;
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
}
.jade-tpl-new-btn:hover {
  background: #4f46e5;
}

/* ==== PLAN-064 Independent Bookmarks UI ==== */
.jade-bm-root {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
  font-size: 12px;
}
.jade-bm-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 2px 4px 6px 4px;
  border-bottom: 1px solid rgba(148, 163, 184, 0.22);
}
.jade-bm-head-title {
  font-size: 11.5px;
  font-weight: 600;
  color: #64748b;
  display: flex;
  align-items: center;
  gap: 5px;
}
.dark .jade-bm-head-title {
  color: #94a3b8;
}
.jade-bm-add-cur {
  height: 22px;
  padding: 0 7px;
  border-radius: 5px;
  border: 1px solid rgba(148, 163, 184, 0.35);
  background: transparent;
  color: inherit;
  font-size: 11px;
  cursor: pointer;
}
.jade-bm-add-cur:hover {
  background: rgba(99, 102, 241, 0.12);
  border-color: rgba(99, 102, 241, 0.45);
}
.jade-bm-diag {
  padding: 6px 8px;
  border-radius: 6px;
  border: 1px solid rgba(245, 158, 11, 0.45);
  background: rgba(245, 158, 11, 0.12);
  color: #b45309;
  font-size: 11px;
}
.dark .jade-bm-diag {
  color: #fcd34d;
}
.jade-bm-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.jade-bookmark-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 6px 8px;
  border-radius: 7px;
  cursor: pointer;
  transition: background 120ms ease;
}
.jade-bookmark-item:hover {
  background: rgba(148, 163, 184, 0.14);
}
.jade-bookmark-item-btn {
  display: flex;
  align-items: center;
  gap: 7px;
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  color: inherit;
  padding: 0;
  text-align: left;
  cursor: pointer;
}
.jade-bookmark-star-ico {
  color: #f59e0b;
  font-size: 13px;
  flex-shrink: 0;
}
.jade-bookmark-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.jade-bookmark-label {
  font-size: 12.5px;
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.jade-bookmark-sub {
  font-size: 10.5px;
  opacity: 0.65;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.jade-bookmark-remove {
  width: 20px;
  height: 20px;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: #94a3b8;
  font-size: 13px;
  cursor: pointer;
  opacity: 0.35;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.jade-bookmark-item:hover .jade-bookmark-remove,
.jade-bookmark-remove:focus {
  opacity: 1;
}
.jade-bookmark-remove:hover {
  background: rgba(239, 68, 68, 0.14);
  color: #ef4444;
}
.jade-bm-empty {
  padding: 16px 8px;
  text-align: center;
  font-size: 11.5px;
  color: #64748b;
  line-height: 1.5;
}
.dark .jade-bm-empty {
  color: #94a3b8;
}

/* Editor Topbar Bookmark Star Toggle */
.jade-bookmark-star {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 24px;
  padding: 0 8px;
  border-radius: 6px;
  border: 1px solid rgba(148, 163, 184, 0.35);
  background: transparent;
  color: #64748b;
  font-size: 12px;
  cursor: pointer;
  transition: all 140ms ease;
}
.jade-bookmark-star:hover {
  border-color: rgba(245, 158, 11, 0.55);
  color: #d97706;
}
.jade-bookmark-star.is-bookmarked {
  border-color: rgba(245, 158, 11, 0.55);
  background: rgba(245, 158, 11, 0.14);
  color: #d97706;
  font-weight: 600;
}
.dark .jade-bookmark-star {
  color: #94a3b8;
  border-color: rgba(148, 163, 184, 0.25);
}
.dark .jade-bookmark-star.is-bookmarked {
  color: #fbbf24;
  border-color: rgba(251, 191, 36, 0.45);
  background: rgba(245, 158, 11, 0.18);
}

/* Outline Heading Bookmark Button */
.jade-outline-bookmark-btn {
  width: 22px;
  height: 22px;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: #94a3b8;
  font-size: 12px;
  cursor: pointer;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  opacity: 0.45;
  transition: opacity 120ms ease, color 120ms ease, background 120ms ease;
}
.jade-outline-bookmark-btn:hover,
.jade-outline-bookmark-btn.is-bookmarked {
  opacity: 1;
  color: #f59e0b;
  background: rgba(245, 158, 11, 0.12);
}
`
  const mount = () => {
    if (document.head && !st.isConnected) document.head.appendChild(st)
  }
  if (document.head) mount()
  else window.addEventListener('DOMContentLoaded', mount, { once: true })
}

// ============================================================================
// Pure Slicing & Markdown Rendering Helpers for Live Transclusion
// ============================================================================

export function parseTransclusionRaw(raw: string): TransclusionRef | null {
  const inner = raw.trim()
  if (!inner || inner.includes('\n') || inner.includes('\r')) return null
  const pipeIdx = inner.indexOf('|')
  const linkPart = (pipeIdx >= 0 ? inner.slice(0, pipeIdx) : inner).trim()
  const alias = pipeIdx >= 0 ? inner.slice(pipeIdx + 1).trim() : ''
  if (!linkPart) return null
  const hashIdx = linkPart.indexOf('#')
  if (hashIdx < 0) {
    return { raw: inner, target: linkPart, anchor: '', alias }
  }
  const target = linkPart.slice(0, hashIdx).trim()
  const anchor = linkPart.slice(hashIdx + 1).trim()
  return { raw: inner, target, anchor, alias }
}

export function stripFrontmatter(raw: string): string {
  const s = String(raw ?? '').replace(/^\uFEFF/, '')
  const lines = s.split(/\r?\n/)
  if (lines.length > 0 && lines[0].trim() === '---') {
    for (let i = 1; i < lines.length; i++) {
      if (lines[i].trim() === '---') {
        return lines.slice(i + 1).join('\n').replace(/^\n+/, '')
      }
    }
  }
  return s
}

function normHeadingKey(s: string): string {
  return s
    .trim()
    .replace(/\s*\{#[^}]+\}\s*$/, '')
    .replace(/\s+#+\s*$/, '')
    .replace(/\s+/g, ' ')
    .toLowerCase()
}

export function sliceTransclusionContent(
  fullSource: string,
  anchor: string,
): { found: boolean; markdown: string } {
  const body = stripFrontmatter(fullSource)
  const anc = anchor.trim()
  if (!anc) {
    return { found: true, markdown: body.trim() }
  }

  const lines = body.split(/\r?\n/)

  // 1. Block anchor: ^blockId
  if (anc.startsWith('^')) {
    const idRaw = anc.slice(1).trim()
    if (!idRaw) return { found: false, markdown: '' }
    const idLower = idRaw.toLowerCase()
    const tokenRe = /(?:^|\s)\^([A-Za-z0-9_-]+)\s*$/
    let inFence = false
    let fenceChar = ''
    let hitLine = -1
    for (let i = 0; i < lines.length; i++) {
      const t = lines[i].trim()
      if (!inFence && (t.startsWith('```') || t.startsWith('~~~'))) {
        inFence = true
        fenceChar = t.slice(0, 3)
        continue
      }
      if (inFence) {
        if (t.startsWith(fenceChar)) inFence = false
        continue
      }
      const m = tokenRe.exec(lines[i])
      if (m && m[1].toLowerCase() === idLower) {
        hitLine = i
        break
      }
    }
    if (hitLine < 0) return { found: false, markdown: '' }

    // If the anchor is alone on its own line right below a paragraph/list, attach the preceding block
    const hitTrim = lines[hitLine].trim()
    if (hitTrim.toLowerCase() === '^' + idLower) {
      let end = hitLine - 1
      while (end >= 0 && lines[end].trim() === '') end--
      if (end < 0) return { found: false, markdown: '' }
      let start = end
      while (start > 0 && lines[start - 1].trim() !== '' && !/^#{1,6}\s/.test(lines[start - 1].trim())) {
        start--
      }
      return { found: true, markdown: lines.slice(start, end + 1).join('\n').trim() }
    }

    // Check if list item or single-line heading/blockquote
    const trimmedHit = lines[hitLine].trim()
    if (/^(?:[-*+]|\d+\.)\s+/.test(trimmedHit) || /^#{1,6}\s+/.test(trimmedHit) || trimmedHit.startsWith('>')) {
      const cleaned = lines[hitLine].replace(tokenRe, '').trimEnd()
      return { found: true, markdown: cleaned }
    }

    // Multi-line paragraph containing the ^block anchor
    let start = hitLine
    while (
      start > 0 &&
      lines[start - 1].trim() !== '' &&
      !/^#{1,6}\s/.test(lines[start - 1].trim()) &&
      !lines[start - 1].trim().startsWith('```') &&
      !lines[start - 1].trim().startsWith('~~~')
    ) {
      start--
    }
    let end = hitLine
    while (
      end + 1 < lines.length &&
      lines[end + 1].trim() !== '' &&
      !/^#{1,6}\s/.test(lines[end + 1].trim()) &&
      !lines[end + 1].trim().startsWith('```') &&
      !lines[end + 1].trim().startsWith('~~~')
    ) {
      end++
    }
    const blockLines = lines.slice(start, end + 1)
    blockLines[hitLine - start] = blockLines[hitLine - start].replace(tokenRe, '').trimEnd()
    return { found: true, markdown: blockLines.join('\n').trim() }
  }

  // 2. Heading section: #Heading
  const wantNorm = normHeadingKey(anc)
  let inFence = false
  let fenceChar = ''
  let matchStart = -1
  let matchLevel = 0

  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim()
    if (!inFence && (t.startsWith('```') || t.startsWith('~~~'))) {
      inFence = true
      fenceChar = t.slice(0, 3)
      continue
    }
    if (inFence) {
      if (t.startsWith(fenceChar)) inFence = false
      continue
    }
    const hm = /^(#{1,6})\s+(.+?)\s*$/.exec(t)
    if (!hm) continue
    const level = hm[1].length
    const rawHeading = hm[2]
    const explicitM = /\{#([^}]+)\}\s*$/.exec(rawHeading)
    const explicitId = explicitM ? explicitM[1].trim().toLowerCase() : ''
    const cleanNorm = normHeadingKey(rawHeading)
    if (matchStart < 0) {
      if (cleanNorm === wantNorm || (explicitId && explicitId === wantNorm)) {
        matchStart = i
        matchLevel = level
      }
    } else if (level <= matchLevel) {
      return { found: true, markdown: lines.slice(matchStart, i).join('\n').trim() }
    }
  }

  if (matchStart >= 0) {
    return { found: true, markdown: lines.slice(matchStart).join('\n').trim() }
  }
  return { found: false, markdown: '' }
}

function maskInlineCodeSpans(line: string): { masked: string; restore: (s: string) => string } {
  const spans: string[] = []
  let masked = ''
  let i = 0
  while (i < line.length) {
    if (line[i] === '`') {
      let tickLen = 0
      while (i + tickLen < line.length && line[i + tickLen] === '`') tickLen++
      const delim = '`'.repeat(tickLen)
      const closeIdx = line.indexOf(delim, i + tickLen)
      if (closeIdx >= 0) {
        const full = line.slice(i, closeIdx + tickLen)
        const idx = spans.push(full) - 1
        masked += `\u0001ICODE${idx}\u0001`
        i = closeIdx + tickLen
        continue
      }
      masked += delim
      i += tickLen
      continue
    }
    masked += line[i]
    i++
  }
  const restore = (s: string) => s.replace(/\u0001ICODE(\d+)\u0001/g, (_m, k) => spans[Number(k)] || '')
  return { masked, restore }
}

function renderInlineMarkdown(text: string): string {
  // Mask inline code spans (`...` and ``...``) first so inner syntax is never transformed
  const codes: string[] = []
  let out = ''
  let i = 0
  while (i < text.length) {
    if (text[i] === '`') {
      let tickLen = 0
      while (i + tickLen < text.length && text[i + tickLen] === '`') tickLen++
      const delim = '`'.repeat(tickLen)
      const closeIdx = text.indexOf(delim, i + tickLen)
      if (closeIdx >= 0) {
        const inner = text.slice(i + tickLen, closeIdx)
        const idx = codes.push(`<code>${escapeHtml(inner)}</code>`) - 1
        out += `\u0000CODE${idx}\u0000`
        i = closeIdx + tickLen
        continue
      }
      out += escapeHtml(delim)
      i += tickLen
      continue
    }
    out += escapeHtml(text[i])
    i++
  }
  // Bold & italic
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  out = out.replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
  // Wikilink pill (non-embed)
  out = out.replace(/(^|[^!])\[\[([^\[\]\n]+)\]\]/g, '$1<span class="jade-transclusion-pill">$2</span>')
  out = out.replace(/\u0000CODE(\d+)\u0000/g, (_m, k) => codes[Number(k)] || '')
  return out
}

// ============================================================================
// Main Client Controller
// ============================================================================

class Plan064Controller {
  private pageNamesCache: PageNameEntry[] = []
  private pageNamesFetchedAt = 0
  private diskSourceCache = new Map<string, { text: string; ts: number }>()
  private transclusionSeq = 0
  private transclusionTimer: ReturnType<typeof setTimeout> | null = null
  private transclusionRunning = false
  private transclusionPending = false
  private observer: MutationObserver | null = null
  private lastBookmarksHtml = ''

  // Template modal state
  private templates: TemplateItem[] = []
  private tplDate = ''
  private tplTime = ''
  private tplQuery = ''
  private tplSelectedIdx = 0
  private tplNewTitle = ''
  private tplNotice = ''
  private tplCapturedCaret: { key: string; fromRaw: number; toRaw: number } | null = null
  private tplRenderedPreview = ''
  private tplPreviewSeq = 0

  // Bookmarks state
  private bookmarks: BookmarkItem[] = []
  private bmCorrupt = false
  private bmDiag = ''
  private bmLoaded = false

  install(): void {
    if (typeof window === 'undefined' || typeof document === 'undefined') return
    ensureStyles()
    const g = globalThis as any
    g.__autoJadePlan064 = this

    this.attachGlobalEvents()
    this.startObserver()
    void this.loadBookmarks(false)
    this.scheduleTransclusions(60)
  }

  private getStore(): any {
    return (globalThis as any).__autoJadeStore
  }

  private getApp(): any {
    return (globalThis as any).__autoJadeApp
  }

  private getOpenTabs(): Array<{ path: string; title?: string; body: string; dirty?: boolean }> {
    const st = this.getStore()
    const tabs = st?.tabs?.value ?? st?.tabs ?? []
    return Array.isArray(tabs) ? tabs : []
  }

  private getActivePath(): string {
    const st = this.getStore()
    return normSlash(String(st?.active_path?.value ?? st?.active_path ?? ''))
  }

  private getActiveBody(): string {
    const st = this.getStore()
    return String(st?.active_body?.value ?? st?.active_body ?? '')
  }

  private async getPageNames(force = false): Promise<PageNameEntry[]> {
    const app = this.getApp()
    const appNames = app?.names?.value ?? app?.names
    if (!force && Array.isArray(appNames) && appNames.length > 0) {
      this.pageNamesCache = appNames
      return appNames
    }
    const now = Date.now()
    if (!force && this.pageNamesCache.length > 0 && now - this.pageNamesFetchedAt < 4000) {
      return this.pageNamesCache
    }
    try {
      const fetched = await readApiJson('/api/page_names')
      if (Array.isArray(fetched)) {
        this.pageNamesCache = fetched
        this.pageNamesFetchedAt = now
      }
    } catch {}
    return this.pageNamesCache
  }

  // ---- Target Resolution (In-Memory Dirty Buffer FIRST!) ----

  private async resolveTargetDoc(rawTarget: string, hostPath: string): Promise<ResolvedTarget> {
    const t = rawTarget.trim()
    const effectiveTarget = t === '' ? hostPath : t
    const normT = normSlash(effectiveTarget)
    const lowerT = normT.toLowerCase()
    const tabs = this.getOpenTabs()

    // 1. Check open tabs in memory FIRST (Notion Synced Block live dirty sync!)
    const matchTab = (pred: (tb: any) => boolean) => tabs.find((tb) => tb && pred(tb))
    let tabHit =
      matchTab((tb) => normSlash(tb.path) === normT) ||
      matchTab((tb) => fileBasename(tb.path) === normT) ||
      matchTab((tb) => fileStem(tb.path) === normT) ||
      matchTab((tb) => normSlash(tb.path).toLowerCase() === lowerT) ||
      matchTab((tb) => fileBasename(tb.path).toLowerCase() === lowerT) ||
      matchTab((tb) => fileStem(tb.path).toLowerCase() === lowerT)

    if (tabHit) {
      const p = normSlash(tabHit.path)
      return {
        found: true,
        path: p,
        displayName: fileBasename(p),
        content: String(tabHit.body ?? ''),
        isDirtyLive: Boolean(tabHit.dirty),
        isOpenTab: true,
      }
    }

    // 2. Resolve via page_names catalog / backend resolver
    const names = await this.getPageNames()
    const pickName = (pred: (n: PageNameEntry) => boolean) => names.find((n) => n && pred(n))
    const nameHit =
      pickName((n) => normSlash(n.path) === normT) ||
      pickName((n) => fileBasename(n.path) === normT) ||
      pickName((n) => String(n.title ?? '') === normT) ||
      pickName((n) => Array.isArray(n.aliases) && n.aliases.some((a) => String(a) === normT)) ||
      pickName((n) => normSlash(n.path).toLowerCase() === lowerT) ||
      pickName((n) => String(n.title ?? '').toLowerCase() === lowerT) ||
      pickName((n) => Array.isArray(n.aliases) && n.aliases.some((a) => String(a).toLowerCase() === lowerT))

    let resolvedPath = nameHit ? normSlash(nameHit.path) : ''
    if (!resolvedPath && normT) {
      try {
        const res = await readApiJson('/api/resolve_wiki_link', { target: normT })
        if (Array.isArray(res) && res[0]?.exists && res[0]?.target_path) {
          resolvedPath = normSlash(res[0].target_path)
        }
      } catch {}
    }

    if (!resolvedPath) {
      return { found: false, path: '', displayName: normT, content: '', isDirtyLive: false, isOpenTab: false }
    }

    // Re-check open tabs with the resolved canonical path!
    tabHit = matchTab((tb) => normSlash(tb.path) === resolvedPath)
    if (tabHit) {
      return {
        found: true,
        path: resolvedPath,
        displayName: fileBasename(resolvedPath),
        content: String(tabHit.body ?? ''),
        isDirtyLive: Boolean(tabHit.dirty),
        isOpenTab: true,
      }
    }

    // 3. Fallback to read-only /api/read_source (cached briefly to keep renders snappy)
    const cached = this.diskSourceCache.get(resolvedPath)
    if (cached && Date.now() - cached.ts < 1500) {
      return {
        found: true,
        path: resolvedPath,
        displayName: fileBasename(resolvedPath),
        content: cached.text,
        isDirtyLive: false,
        isOpenTab: false,
      }
    }
    try {
      const state = await readApiJson('/api/source_state', { path: resolvedPath })
      if (state !== 'ok') {
        return { found: false, path: resolvedPath, displayName: fileBasename(resolvedPath), content: '', isDirtyLive: false, isOpenTab: false }
      }
      const txt = await readApiJson('/api/read_source', { path: resolvedPath })
      const content = typeof txt === 'string' ? txt : ''
      this.diskSourceCache.set(resolvedPath, { text: content, ts: Date.now() })
      return {
        found: true,
        path: resolvedPath,
        displayName: fileBasename(resolvedPath),
        content,
        isDirtyLive: false,
        isOpenTab: false,
      }
    } catch {
      return { found: false, path: resolvedPath, displayName: fileBasename(resolvedPath), content: '', isDirtyLive: false, isOpenTab: false }
    }
  }

  // ---- Render Transclusion Card HTML (Recursive with Cycle & Depth Guard) ----

  private async renderMarkdownWithNestedTransclusions(
    markdown: string,
    hostPath: string,
    ancestors: string[],
    depth: number,
  ): Promise<string> {
    const lines = markdown.split(/\r?\n/)
    const out: string[] = []
    let inFence = false
    let fenceChar = ''
    let fenceBuf: string[] = []
    let inUl = false
    let inOl = false

    const closeLists = () => {
      if (inUl) {
        out.push('</ul>')
        inUl = false
      }
      if (inOl) {
        out.push('</ol>')
        inOl = false
      }
    }

    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i]
      const trimmed = ln.trim()

      if (!inFence && (trimmed.startsWith('```') || trimmed.startsWith('~~~'))) {
        closeLists()
        inFence = true
        fenceChar = trimmed.slice(0, 3)
        fenceBuf = []
        continue
      }
      if (inFence) {
        if (trimmed.startsWith(fenceChar)) {
          out.push(`<pre><code>${escapeHtml(fenceBuf.join('\n'))}</code></pre>`)
          inFence = false
          fenceChar = ''
          fenceBuf = []
        } else {
          fenceBuf.push(ln)
        }
        continue
      }

      if (trimmed === '') {
        closeLists()
        continue
      }

      // Standalone nested ![[...]]
      const standaloneM = /^!\[\[([^\[\]\r\n]+)\]\]$/.exec(trimmed)
      if (standaloneM) {
        closeLists()
        const nestedHtml = await this.renderTransclusionCardHtml(standaloneM[1], hostPath, ancestors, depth + 1)
        out.push(nestedHtml)
        continue
      }

      // Heading
      const hm = /^(#{1,6})\s+(.+?)\s*$/.exec(trimmed)
      if (hm) {
        closeLists()
        const lvl = Math.min(4, hm[1].length)
        const hText = hm[2].replace(/\s*\{#[^}]+\}\s*$/, '')
        out.push(`<h${lvl}>${renderInlineMarkdown(hText)}</h${lvl}>`)
        continue
      }

      // Unordered list
      const ulM = /^[-*+]\s+(.*)$/.exec(trimmed)
      if (ulM) {
        if (inOl) {
          out.push('</ol>')
          inOl = false
        }
        if (!inUl) {
          out.push('<ul>')
          inUl = true
        }
        out.push(`<li>${renderInlineMarkdown(ulM[1])}</li>`)
        continue
      }

      // Ordered list
      const olM = /^\d+\.\s+(.*)$/.exec(trimmed)
      if (olM) {
        if (inUl) {
          out.push('</ul>')
          inUl = false
        }
        if (!inOl) {
          out.push('<ol>')
          inOl = true
        }
        out.push(`<li>${renderInlineMarkdown(olM[1])}</li>`)
        continue
      }

      // Blockquote
      if (trimmed.startsWith('>')) {
        closeLists()
        out.push(`<blockquote>${renderInlineMarkdown(trimmed.replace(/^>\s?/, ''))}</blockquote>`)
        continue
      }

      closeLists()
      // F-03: Mask inline code spans (`...` / ``...``) before matching inline ![[...]] (SD-01)
      const { masked, restore } = maskInlineCodeSpans(trimmed)
      const inlineMatches = Array.from(masked.matchAll(/!\[\[([^\[\]\r\n]+)\]\]/g))
      if (inlineMatches.length > 0) {
        const cleanedLine = restore(masked.replace(/!\[\[([^\[\]\r\n]+)\]\]/g, '')).trim()
        if (cleanedLine) out.push(`<p>${renderInlineMarkdown(cleanedLine)}</p>`)
        for (const im of inlineMatches) {
          out.push(await this.renderTransclusionCardHtml(im[1], hostPath, ancestors, depth + 1))
        }
      } else {
        out.push(`<p>${renderInlineMarkdown(trimmed)}</p>`)
      }
    }

    closeLists()
    if (inFence && fenceBuf.length > 0) {
      out.push(`<pre><code>${escapeHtml(fenceBuf.join('\n'))}</code></pre>`)
    }
    return out.join('')
  }

  private async renderTransclusionCardHtml(
    rawInner: string,
    hostPath: string,
    ancestors: string[],
    depth: number,
  ): Promise<string> {
    const ref = parseTransclusionRaw(rawInner)
    if (!ref) {
      return `<div class="jade-transclusion-missing" data-tc-raw="${escapeHtml(rawInner)}">目标文档/锚点不存在: ${escapeHtml(rawInner)}</div>`
    }

    const resolved = await this.resolveTargetDoc(ref.target, hostPath)
    if (!resolved.found) {
      return `<div class="jade-transclusion-missing" data-tc-raw="${escapeHtml(ref.raw)}"><span>目标文档/锚点不存在: <code>![[${escapeHtml(ref.raw)}]]</code></span></div>`
    }

    const normTargetPath = normSlash(resolved.path).toLowerCase()
    const normAncestors = ancestors.map((a) => normSlash(a).toLowerCase())

    // Cycle detection (A -> B -> A or A -> A)
    const cycleIdx = normAncestors.indexOf(normTargetPath)
    if (cycleIdx >= 0) {
      const chainParts = [...ancestors.slice(cycleIdx), resolved.path].map((p) => fileStem(p) || p)
      const chain = chainParts.join(' → ')
      return (
        `<div class="jade-transclusion-cycle" data-tc-cycle="true" data-tc-raw="${escapeHtml(ref.raw)}">` +
        `<span class="jade-transclusion-cycle-icon" aria-hidden="true">⚠</span>` +
        `<div>` +
        `<div class="jade-transclusion-cycle-title">检测到循环转嵌: ${escapeHtml(chain)}</div>` +
        `<div class="jade-transclusion-cycle-sub">已阻断递归渲染</div>` +
        `</div>` +
        `</div>`
      )
    }

    // Depth overflow guard (depth <= 3)
    if (depth > MAX_TRANSCLUSION_DEPTH) {
      const chain = [...ancestors, resolved.path].map((p) => fileStem(p) || p).join(' → ')
      return (
        `<div class="jade-transclusion-cycle" data-tc-cycle="depth" data-tc-raw="${escapeHtml(ref.raw)}">` +
        `<span class="jade-transclusion-cycle-icon" aria-hidden="true">⚠</span>` +
        `<div>` +
        `<div class="jade-transclusion-cycle-title">超出最大转嵌深度 (${MAX_TRANSCLUSION_DEPTH}): ${escapeHtml(chain)}</div>` +
        `<div class="jade-transclusion-cycle-sub">已阻断递归渲染</div>` +
        `</div>` +
        `</div>`
      )
    }

    const sliced = sliceTransclusionContent(resolved.content, ref.anchor)
    if (!sliced.found) {
      return `<div class="jade-transclusion-missing" data-tc-raw="${escapeHtml(ref.raw)}"><span>目标文档/锚点不存在: <code>![[${escapeHtml(ref.raw)}]]</code></span></div>`
    }

    const nextAncestors = [...ancestors, resolved.path]
    const bodyHtml = await this.renderMarkdownWithNestedTransclusions(
      sliced.markdown,
      resolved.path,
      nextAncestors,
      depth,
    )

    const isLive = resolved.isDirtyLive
    const syncLabel = isLive ? '实时同步' : '只读转嵌'
    const syncCls = isLive ? 'jade-transclusion-sync-badge is-live' : 'jade-transclusion-sync-badge'
    const displayLabel = ref.alias ? `${ref.alias} (${resolved.displayName})` : resolved.displayName

    return (
      `<div class="jade-transclusion-card" data-tc-path="${escapeHtml(resolved.path)}" data-tc-anchor="${escapeHtml(ref.anchor)}" data-tc-alias="${escapeHtml(ref.alias)}" data-tc-live="${isLive ? 'true' : 'false'}" data-tc-raw="${escapeHtml(ref.raw)}">` +
      `<div class="jade-transclusion-header">` +
      `<div class="jade-transclusion-meta">` +
      `<span>来源:</span>` +
      `<span class="jade-transclusion-source-name">${escapeHtml(displayLabel)}</span>` +
      `<span>·</span>` +
      `<span class="${syncCls}"><span>${syncLabel}</span><span class="jade-transclusion-sync-dot"></span></span>` +
      `</div>` +
      `<div class="jade-transclusion-actions">` +
      `<span class="jade-transclusion-pill">![[${escapeHtml(ref.raw)}]]</span>` +
      `<button type="button" class="jade-transclusion-jump" title="跳转到源文档" data-tc-path="${escapeHtml(resolved.path)}" data-tc-anchor="${escapeHtml(ref.anchor)}">↗</button>` +
      `</div>` +
      `</div>` +
      `<div class="jade-transclusion-body">${bodyHtml || '<p>（空内容）</p>'}</div>` +
      `</div>`
    )
  }

  // ---- DOM Scanner for Read / Preview / Split / Block Rich Modes ----

  private extractEmbedRefsFromElement(el: HTMLElement): { refs: string[]; standalone: boolean } {
    const refs: string[] = []
    // Ignore code blocks and existing transclusion cards
    if (el.closest('pre, code, .jade-transclusion-host, .jade-transclusion-card')) {
      return { refs, standalone: false }
    }

    // 1. Check parsed wikilink spans preceded by "!" (.ad and .md literal spans).
    // Note: @autodown/engine wraps inline text nodes in <span class="... text-node"><span>!</span></span>,
    // so previousSibling may be either a TEXT_NODE or an ELEMENT_NODE (possibly separated by Vue comment nodes).
    const wikiSpans = Array.from(
      el.querySelectorAll(':scope .autodown-wikilink-label, :scope .autodown-wikilink-literal'),
    ) as HTMLElement[]
    for (const sp of wikiSpans) {
      if (sp.closest('code, pre, .jade-transclusion-host')) continue
      let prev: ChildNode | null = sp.previousSibling
      while (
        prev &&
        (prev.nodeType === Node.COMMENT_NODE || (prev.nodeType === Node.TEXT_NODE && (prev.textContent || '') === ''))
      ) {
        prev = prev.previousSibling
      }
      if (prev && (prev.textContent || '').endsWith('!')) {
        let rawText = (sp.textContent || '').trim()
        if (rawText.startsWith('[[') && rawText.endsWith(']]')) {
          rawText = rawText.slice(2, -2).trim()
        }
        const attrTitle = (sp.getAttribute('data-wikilink-title') || '').trim()
        const attrAnchor = (sp.getAttribute('data-wikilink-anchor') || '').trim()
        let inner = ''
        if (attrTitle) {
          if (attrAnchor) {
            inner = rawText && rawText !== attrTitle && !rawText.startsWith(attrTitle + '#')
              ? `${attrTitle}#${attrAnchor}|${rawText}`
              : `${attrTitle}#${attrAnchor}`
          } else if (
            rawText &&
            (rawText === attrTitle || rawText.startsWith(attrTitle + '#') || rawText.startsWith(attrTitle + '|'))
          ) {
            inner = rawText
          } else if (rawText && rawText !== attrTitle) {
            inner = `${attrTitle}|${rawText}`
          } else {
            inner = attrTitle
          }
        } else {
          inner = rawText
        }
        if (inner && !refs.includes(inner)) refs.push(inner)
      }
    }

    // 1b. Block Rich protected wiki_link block (<div class="autodown-protected-block" data-protected-kind="wiki_link"><pre>...</pre></div>)
    const protectedWikiPres = Array.from(
      el.querySelectorAll('.autodown-protected-block[data-protected-kind="wiki_link"] .autodown-protected-pre'),
    ) as HTMLElement[]
    for (const pre of protectedWikiPres) {
      const txt = (pre.textContent || '').trim()
      for (const m of txt.matchAll(/!\[\[([^\[\]\r\n]+)\]\]/g)) {
        const inner = m[1].trim()
        if (inner && !refs.includes(inner)) refs.push(inner)
      }
    }

    // 2. Check literal ![[...]] or Block Rich protected-inline "!🔒 [[...]]" text inside non-code descendants
    const clone = el.cloneNode(true) as HTMLElement
    clone.querySelectorAll('code, pre, .jade-transclusion-host, .autodown-block-gutter').forEach((n) => n.remove())
    const plain = (clone.textContent || '').trim()
    for (const m of plain.matchAll(/!\s*(?:🔒\s*)?\[\[([^\[\]\r\n]+)\]\]/g)) {
      const inner = m[1].trim()
      if (inner && !refs.includes(inner)) refs.push(inner)
    }

    // Determine whether this element is purely standalone embeds (e.g., "<p>!<span ...>Target</span></p>" or "<p>![[Target]]</p>")
    let standalone = false
    if (refs.length === 1) {
      const stripped = plain
        .replace(/!\s*(?:🔒\s*)?\[\[[^\[\]\r\n]+\]\]/g, '')
        .replace('!' + refs[0], '')
        .trim()
      if (stripped === '') standalone = true
    }
    return { refs, standalone }
  }

  private async processReadContainer(container: HTMLElement, hostPath: string, seq: number): Promise<void> {
    // Candidate block elements inside rendered autodown document
    const blocks = Array.from(
      container.querySelectorAll('p, li, blockquote, .autodown-paragraph'),
    ) as HTMLElement[]

    const activeHosts = new Set<HTMLElement>()
    const ancestors = hostPath ? [hostPath] : []

    for (const blk of blocks) {
      if (seq !== this.transclusionSeq) return
      if (blk.closest('.jade-transclusion-host, pre, code')) continue
      // Skip outer container if a child block already owns the embed
      if (blk.querySelector('p, li')) continue

      const { refs, standalone } = this.extractEmbedRefsFromElement(blk)
      const nextSib = blk.nextElementSibling as HTMLElement | null
      const existingHost =
        nextSib && nextSib.classList.contains('jade-transclusion-host') && nextSib.getAttribute('data-tc-mode') === 'read'
          ? nextSib
          : null

      if (refs.length === 0) {
        blk.classList.remove('jade-tc-source-hidden')
        if (existingHost) existingHost.remove()
        continue
      }

      const cards: string[] = []
      for (const r of refs) {
        cards.push(await this.renderTransclusionCardHtml(r, hostPath, ancestors, 1))
      }
      if (seq !== this.transclusionSeq) return

      const html = cards.join('')
      let host = existingHost
      if (!host) {
        host = document.createElement('div')
        host.className = 'jade-transclusion-host'
        host.setAttribute('data-tc-mode', 'read')
        host.setAttribute('contenteditable', 'false')
        blk.insertAdjacentElement('afterend', host)
      }
      if (host.innerHTML !== html) {
        host.innerHTML = html
      }
      if (standalone) {
        blk.classList.add('jade-tc-source-hidden')
      } else {
        blk.classList.remove('jade-tc-source-hidden')
      }
      this.observer?.takeRecords()
      activeHosts.add(host)
    }

    // Remove any orphaned hosts inside this container
    container.querySelectorAll('.jade-transclusion-host[data-tc-mode="read"]').forEach((el) => {
      if (!activeHosts.has(el as HTMLElement)) el.remove()
    })
    this.observer?.takeRecords()
  }

  private async processRichContainer(container: HTMLElement, hostPath: string, seq: number): Promise<void> {
    const rows = Array.from(container.querySelectorAll('.autodown-block-row')) as HTMLElement[]
    const activeHosts = new Set<HTMLElement>()
    const ancestors = hostPath ? [hostPath] : []

    for (const row of rows) {
      if (seq !== this.transclusionSeq) return
      const { refs } = this.extractEmbedRefsFromElement(row)
      const nextSib = row.nextElementSibling as HTMLElement | null
      const existingHost =
        nextSib && nextSib.classList.contains('jade-transclusion-host') && nextSib.getAttribute('data-tc-mode') === 'rich'
          ? nextSib
          : null

      if (refs.length === 0) {
        if (existingHost) {
          existingHost.remove()
          this.observer?.takeRecords()
        }
        continue
      }

      const cards: string[] = []
      for (const r of refs) {
        cards.push(await this.renderTransclusionCardHtml(r, hostPath, ancestors, 1))
      }
      if (seq !== this.transclusionSeq) return

      const html = cards.join('')
      let host = existingHost
      if (!host) {
        host = document.createElement('div')
        host.className = 'jade-transclusion-host'
        host.setAttribute('data-tc-mode', 'rich')
        host.setAttribute('contenteditable', 'false')
        row.insertAdjacentElement('afterend', host)
      }
      if (host.innerHTML !== html) {
        host.innerHTML = html
      }
      this.observer?.takeRecords()
      activeHosts.add(host)
    }

    container.querySelectorAll('.jade-transclusion-host[data-tc-mode="rich"]').forEach((el) => {
      if (!activeHosts.has(el as HTMLElement)) el.remove()
    })
    this.observer?.takeRecords()
  }

  scheduleTransclusions(delayMs = 25): void {
    if (this.transclusionRunning) {
      this.transclusionPending = true
      return
    }
    if (this.transclusionTimer) return
    this.transclusionTimer = setTimeout(() => {
      this.transclusionTimer = null
      void this.refreshTransclusions()
    }, delayMs)
  }

  async refreshTransclusions(): Promise<void> {
    if (this.transclusionRunning) {
      this.transclusionPending = true
      return
    }
    this.transclusionRunning = true
    this.transclusionPending = false
    const seq = ++this.transclusionSeq
    try {
      const activePath = this.getActivePath()
      const app = this.getApp()
      const splitPath = normSlash(String(app?.split_path?.value ?? app?.split_path ?? ''))

      // 1. Main Read / Preview pane
      const mainRead = document.querySelector('.jade-editor-stage .jade-read-inner') as HTMLElement | null
      if (mainRead) {
        await this.processReadContainer(mainRead, activePath, seq)
      }

      // 2. Split Pane Read view
      const splitRead = document.querySelector('.jade-split-pane .jade-read-inner') as HTMLElement | null
      if (splitRead) {
        await this.processReadContainer(splitRead, splitPath || activePath, seq)
      }

      // 3. Block Rich mode
      const richRoot = document.querySelector('.jade-editor-stage .jade-rich-inner') as HTMLElement | null
      if (richRoot) {
        await this.processRichContainer(richRoot, activePath, seq)
      }
    } finally {
      this.transclusionRunning = false
      if (this.transclusionPending) {
        this.transclusionPending = false
        this.scheduleTransclusions(15)
      }
    }
  }

  // ---- Jump to Source Document & Anchor ----

  async jumpToDocAnchor(targetPath: string, anchor: string): Promise<void> {
    const norm = normSlash(targetPath)
    if (!norm) return
    const app = this.getApp()
    const st = this.getStore()
    if (!app || !st) return

    const alreadyOpen = this.getActivePath() === norm
    if (!alreadyOpen) {
      app.OpenLink?.(norm)
      // Wait up to 600ms for active_path to switch
      for (let i = 0; i < 24; i++) {
        if (this.getActivePath() === norm) break
        await new Promise((r) => setTimeout(r, 25))
      }
    }

    const anc = anchor.trim().replace(/^#/, '')
    if (!anc) return

    // Give editor/read DOM a tick to mount before anchor reveal
    await new Promise((r) => setTimeout(r, 40))
    if (typeof app.AnchorJumpActive === 'function') {
      app.AnchorJumpActive(anc, !alreadyOpen)
    }
    const brick = (globalThis as any).__autoJadeEditorBrick
    if (brick && typeof brick.revealBlockId === 'function') {
      brick.revealBlockId(anc)
    }
  }

  // ============================================================================
  // Smart Template Picker Modal
  // ============================================================================

  captureCaretBeforeTemplateModal(): void {
    const st = this.getStore()
    const bridge = (globalThis as any).__autoEditorBridge
    const key = String(st?.active_key?.value ?? st?.active_key ?? '')
    if (!key || !bridge) {
      this.tplCapturedCaret = null
      return
    }
    try {
      const sel = typeof bridge.getSelection === 'function' ? bridge.getSelection(key) : null
      if (sel && typeof sel.from === 'number' && typeof sel.to === 'number') {
        this.tplCapturedCaret = { key, fromRaw: sel.from, toRaw: sel.to }
        return
      }
    } catch {}
    try {
      const ctx = typeof bridge.caretContext === 'function' ? bridge.caretContext(key) : null
      if (ctx && ctx.ok && typeof ctx.headRaw === 'number') {
        this.tplCapturedCaret = { key, fromRaw: ctx.headRaw, toRaw: ctx.headRaw }
        return
      }
    } catch {}
    const bodyLen = this.getActiveBody().length
    this.tplCapturedCaret = { key, fromRaw: bodyLen, toRaw: bodyLen }
  }

  async openTemplateModal(mode: 'insert' | 'new' = 'insert'): Promise<void> {
    this.captureCaretBeforeTemplateModal()
    this.tplQuery = ''
    this.tplSelectedIdx = 0
    this.tplNotice = ''
    this.tplNewTitle = ''
    this.tplRenderedPreview = ''

    const st = this.getStore()
    st?.TplOpen?.(mode)

    try {
      const res = await readApiJson('/api/templates_list')
      if (res && res.ok && Array.isArray(res.items)) {
        this.templates = res.items
        this.tplDate = String(res.date || '')
        this.tplTime = String(res.time || '')
      }
    } catch {
      this.tplNotice = '加载模板清单失败'
    }

    this.renderTemplateModal()
    await this.updateTemplatePreview()

    setTimeout(() => {
      const inp = document.querySelector('.jade-tpl-search') as HTMLInputElement | null
      if (inp) {
        inp.focus()
        inp.select()
      }
    }, 20)
  }

  private getFilteredTemplates(): TemplateItem[] {
    const q = this.tplQuery.trim().toLowerCase()
    if (!q) return this.templates
    return this.templates.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.path.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q),
    )
  }

  private getSelectedTemplate(): TemplateItem | null {
    const list = this.getFilteredTemplates()
    if (list.length === 0) return null
    const idx = Math.max(0, Math.min(this.tplSelectedIdx, list.length - 1))
    return list[idx]
  }

  private resolveTemplateContext(tpl: TemplateItem | null): { title: string; folder: string } {
    const activePath = this.getActivePath()
    const customTitle = this.tplNewTitle.trim()
    const activeStem = activePath ? fileStem(activePath) : ''
    const title = customTitle || activeStem || (tpl ? tpl.name : '新文档')
    const folder = activePath ? folderOf(activePath) : ''
    return { title, folder }
  }

  private async updateTemplatePreview(): Promise<void> {
    const tpl = this.getSelectedTemplate()
    const seq = ++this.tplPreviewSeq
    if (!tpl) {
      this.tplRenderedPreview = ''
      this.patchTemplatePreviewDom()
      return
    }
    const { title, folder } = this.resolveTemplateContext(tpl)
    try {
      const res = await readApiJson('/api/template_render', {
        template_id: tpl.id,
        content: '',
        title,
        folder,
        date_override: '',
        time_override: '',
      })
      if (seq !== this.tplPreviewSeq) return
      if (res && res.ok) {
        this.tplRenderedPreview = String(res.rendered ?? '')
        if (res.date) this.tplDate = String(res.date)
        if (res.time) this.tplTime = String(res.time)
      }
    } catch {}
    this.patchTemplatePreviewDom()
  }

  private patchTemplatePreviewDom(): void {
    const pre = document.querySelector('.jade-tpl-preview') as HTMLElement | null
    if (pre) {
      pre.textContent = this.tplRenderedPreview || '（选择模板以预览渲染结果）'
    }
  }

  renderTemplateModal(): void {
    const host = document.querySelector('.jade-template-modal-host') as HTMLElement | null
    if (!host) return
    const list = this.getFilteredTemplates()
    if (this.tplSelectedIdx >= list.length) this.tplSelectedIdx = Math.max(0, list.length - 1)
    const sel = this.getSelectedTemplate()
    const { title, folder } = this.resolveTemplateContext(sel)

    const itemsHtml =
      list.length === 0
        ? `<div class="jade-bm-empty">未找到匹配模板</div>`
        : list
            .map((t, i) => {
              const active = i === this.tplSelectedIdx
              const badge = t.source === 'workspace' ? '<span class="jade-tpl-badge">工作区</span>' : '<span class="jade-tpl-badge">内置</span>'
              return (
                `<button type="button" class="jade-tpl-item${active ? ' is-selected' : ''}" data-tpl-idx="${i}" data-tpl-id="${escapeHtml(t.id)}">` +
                `<span class="jade-tpl-item-main"><span aria-hidden="true">📄</span><span class="jade-tpl-item-name">${escapeHtml(t.name)}</span></span>` +
                `${badge}` +
                `</button>`
              )
            })
            .join('')

    const dateVal = this.tplDate || new Date().toISOString().slice(0, 10)
    const timeVal = this.tplTime || new Date().toTimeString().slice(0, 5)

    const noticeHtml = this.tplNotice
      ? `<div class="jade-tpl-notice" role="alert">${escapeHtml(this.tplNotice)}</div>`
      : ''

    host.innerHTML =
      `<div class="jade-template-modal" role="dialog" aria-label="插入模板">` +
      `<div class="jade-tpl-header">` +
      `<span class="jade-tpl-title">插入模板</span>` +
      `<div class="jade-tpl-header-right">` +
      `<span class="jade-tpl-esc-badge">ESC</span>` +
      `<button type="button" class="jade-tpl-close" aria-label="关闭">×</button>` +
      `</div>` +
      `</div>` +
      `<div class="jade-tpl-search-wrap">` +
      `<input type="text" class="jade-tpl-search" placeholder="搜索模板..." value="${escapeHtml(this.tplQuery)}" />` +
      `</div>` +
      `<div class="jade-tpl-list">${itemsHtml}</div>` +
      `<div class="jade-tpl-vars-box">` +
      `<div class="jade-tpl-section-lbl">动态变量</div>` +
      `<div class="jade-tpl-chips">` +
      `<span class="jade-tpl-chip">{{date}} → ${escapeHtml(dateVal)}</span>` +
      `<span class="jade-tpl-chip">{{time}} → ${escapeHtml(timeVal)}</span>` +
      `<span class="jade-tpl-chip">{{title}} → ${escapeHtml(title)}</span>` +
      `<span class="jade-tpl-chip">{{folder}} → ${escapeHtml(folder || '根目录')}</span>` +
      `</div>` +
      `<div class="jade-tpl-title-row">` +
      `<input type="text" class="jade-tpl-title-input" placeholder="自定义标题 / 新建文档名（可选，如 架构评审.ad）" value="${escapeHtml(this.tplNewTitle)}" />` +
      `</div>` +
      `<div class="jade-tpl-preview">${escapeHtml(this.tplRenderedPreview || '（加载预览中…）')}</div>` +
      noticeHtml +
      `</div>` +
      `<div class="jade-tpl-footer">` +
      `<button type="button" class="jade-tpl-insert-btn">插入当前光标</button>` +
      `<button type="button" class="jade-tpl-new-btn">从模板新建文档</button>` +
      `</div>` +
      `</div>`

    const searchInp = host.querySelector('.jade-tpl-search') as HTMLInputElement | null
    searchInp?.addEventListener('input', () => {
      this.tplQuery = searchInp.value
      this.tplSelectedIdx = 0
      this.tplNotice = ''
      this.renderTemplateModal()
      const nextInp = host.querySelector('.jade-tpl-search') as HTMLInputElement | null
      if (nextInp) {
        nextInp.focus()
        nextInp.setSelectionRange(nextInp.value.length, nextInp.value.length)
      }
      void this.updateTemplatePreview()
    })

    const titleInp = host.querySelector('.jade-tpl-title-input') as HTMLInputElement | null
    titleInp?.addEventListener('input', () => {
      this.tplNewTitle = titleInp.value
      this.tplNotice = ''
      void this.updateTemplatePreview()
    })

    host.querySelector('.jade-tpl-close')?.addEventListener('click', () => {
      this.getStore()?.TplClose?.()
    })

    host.querySelectorAll('.jade-tpl-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number((btn as HTMLElement).getAttribute('data-tpl-idx') || '0')
        this.tplSelectedIdx = idx
        this.tplNotice = ''
        this.renderTemplateModal()
        void this.updateTemplatePreview()
      })
    })

    host.querySelector('.jade-tpl-insert-btn')?.addEventListener('click', () => {
      void this.insertSelectedTemplateAtCaret()
    })

    host.querySelector('.jade-tpl-new-btn')?.addEventListener('click', () => {
      void this.createNewDocFromSelectedTemplate()
    })
  }

  async insertSelectedTemplateAtCaret(): Promise<boolean> {
    const tpl = this.getSelectedTemplate()
    if (!tpl) return false

    const st = this.getStore()
    const tabCount = Number(st?.tab_count?.value ?? st?.tab_count ?? 0)
    const isRead = Boolean(st?.read_mode?.value ?? st?.read_mode)
    const isPreview = Boolean(st?.preview?.value ?? st?.preview)
    const isRich = Boolean(st?.rich_mode?.value ?? st?.rich_mode)
    const activeRo = String(st?.active_ro?.value ?? st?.active_ro ?? '')
    const activeKey = String(st?.active_key?.value ?? st?.active_key ?? '')

    if (tabCount === 0 || isRead || isPreview || activeRo !== '') {
      this.tplNotice = '当前为只读或预览状态（或无活动文档），无法向正文插入模板。请切换至源码编辑模式或点击「从模板新建文档」。'
      this.renderTemplateModal()
      return false
    }
    if (isRich) {
      this.tplNotice = '请先切至源码模式以在光标处插入模板（支持一次 Ctrl+Z 整体撤销），或点击「从模板新建文档」。'
      this.renderTemplateModal()
      return false
    }

    const { title, folder } = this.resolveTemplateContext(tpl)
    const res = await readApiJson('/api/template_render', {
      template_id: tpl.id,
      content: '',
      title,
      folder,
      date_override: '',
      time_override: '',
    })
    if (!res || !res.ok) {
      this.tplNotice = '模板渲染失败：' + String(res?.error || 'unknown')
      this.renderTemplateModal()
      return false
    }
    const rendered = String(res.rendered ?? '')
    const bridge = (globalThis as any).__autoEditorBridge
    const cap = this.tplCapturedCaret && this.tplCapturedCaret.key === activeKey
      ? this.tplCapturedCaret
      : { key: activeKey, fromRaw: this.getActiveBody().length, toRaw: this.getActiveBody().length }

    // Close modal first so focus lands cleanly in CodeMirror 6
    st?.TplClose?.()

    // Single isolated CM6 transaction (isolateHistory.of('full')) -> single Ctrl+Z undoes the entire template!
    const ok = Boolean(bridge?.completeRange?.(activeKey, cap.fromRaw, cap.toRaw, rendered, true))
    if (!ok) {
      this.tplNotice = '编辑器尚未就绪，未能插入模板'
      return false
    }
    return true
  }

  async createNewDocFromSelectedTemplate(): Promise<boolean> {
    const tpl = this.getSelectedTemplate()
    if (!tpl) return false

    const rawName = this.tplNewTitle.trim()
    const baseName = rawName || `${tpl.name}-${this.tplDate || new Date().toISOString().slice(0, 10)}`
    const cleaned = baseName
      .replace(/\\/g, '/')
      .replace(/\.\./g, '')
      .replace(/^\/+/, '')
      .replace(/[\r\n\t:*?"<>|]/g, '-')
      .trim()
    if (!cleaned) {
      this.tplNotice = '请输入合法的新文档标题或文件名'
      this.renderTemplateModal()
      return false
    }
    const ext = tpl.fmt === 'md' ? 'md' : 'ad'
    const newPath = /\.(ad|md)$/i.test(cleaned) ? cleaned : `${cleaned}.${ext}`
    const title = fileStem(newPath)
    const folder = folderOf(newPath)

    const res = await readApiJson('/api/template_render', {
      template_id: tpl.id,
      content: '',
      title,
      folder,
      date_override: '',
      time_override: '',
    })
    if (!res || !res.ok) {
      this.tplNotice = '模板渲染失败：' + String(res?.error || 'unknown')
      this.renderTemplateModal()
      return false
    }
    const rendered = String(res.rendered ?? '')

    // Exclusive creation via PLAN-044 write_source_versioned(..., mode="create"): NEVER overwrites!
    const writeRes = await readApiJson('/api/write_source_versioned', {
      path: newPath,
      expected_version: '',
      body: rendered,
      mode: 'create',
    })
    const status = String(writeRes ?? '').split('\n')[0]?.trim() || ''
    if (status === 'exists') {
      this.tplNotice = `同名文档已存在（${newPath}），已拒绝覆盖。请更换文件名。`
      this.renderTemplateModal()
      return false
    }
    if (status !== 'saved') {
      this.tplNotice = `创建文档失败（${status || 'unknown'}）`
      this.renderTemplateModal()
      return false
    }

    const st = this.getStore()
    const app = this.getApp()
    st?.TplClose?.()
    this.diskSourceCache.delete(newPath)
    await this.getPageNames(true)
    app?.NamesRefresh?.()
    app?.OpenLink?.(newPath)
    return true
  }

  // ============================================================================
  // Independent Bookmarks System
  // ============================================================================

  async loadBookmarks(force = false): Promise<void> {
    if (this.bmLoaded && !force) return
    try {
      const res = await readApiJson('/api/bookmarks_get')
      if (res && res.ok) {
        this.bookmarks = Array.isArray(res.items) ? res.items : []
        this.bmCorrupt = Boolean(res.corrupt)
        this.bmDiag = String(res.diagnostic || '')
        this.bmLoaded = true
      }
    } catch {}
    this.renderBookmarksUI()
  }

  private async saveBookmarks(nextItems: BookmarkItem[]): Promise<boolean> {
    try {
      const res = await readApiJson('/api/bookmarks_set', {
        items_json: JSON.stringify(nextItems),
      })
      if (res && res.ok) {
        this.bookmarks = Array.isArray(res.items) ? res.items : nextItems
        this.bmCorrupt = false
        this.bmDiag = ''
        this.bmLoaded = true
        this.renderBookmarksUI()
        return true
      }
    } catch {}
    return false
  }

  isBookmarked(path: string, anchor = ''): boolean {
    const p = normSlash(path)
    const a = anchor.trim().replace(/^#/, '')
    return this.bookmarks.some((b) => normSlash(b.path) === p && (b.anchor || '') === a)
  }

  async toggleBookmark(path: string, anchor = '', customTitle = ''): Promise<boolean> {
    const p = normSlash(path)
    if (!p) return false
    const a = anchor.trim().replace(/^#/, '')
    const existsIdx = this.bookmarks.findIndex((b) => normSlash(b.path) === p && (b.anchor || '') === a)
    let next: BookmarkItem[]
    if (existsIdx >= 0) {
      next = this.bookmarks.filter((_b, idx) => idx !== existsIdx)
    } else {
      const label = customTitle.trim() || (a ? `${fileStem(p)}#${a}` : fileBasename(p))
      const item: BookmarkItem = {
        id: a ? `${p}#${a}` : p,
        path: p,
        anchor: a,
        title: label,
        created_at: new Date().toISOString(),
      }
      next = [...this.bookmarks, item]
    }
    return this.saveBookmarks(next)
  }

  async removeBookmark(path: string, anchor = ''): Promise<boolean> {
    const p = normSlash(path)
    const a = anchor.trim().replace(/^#/, '')
    const next = this.bookmarks.filter((b) => !(normSlash(b.path) === p && (b.anchor || '') === a))
    return this.saveBookmarks(next)
  }

  renderBookmarksUI(): void {
    this.renderBookmarksSidebar()
    this.renderTopbarBookmarkStars()
    this.enhanceOutlineBookmarkButtons()
    this.observer?.takeRecords()
  }

  private renderBookmarksSidebar(): void {
    const host = document.querySelector('.jade-bookmarks-host') as HTMLElement | null
    if (!host) return

    const activePath = this.getActivePath()
    const diagHtml =
      this.bmCorrupt && this.bmDiag
        ? `<div class="jade-bm-diag">⚠ ${escapeHtml(this.bmDiag)}</div>`
        : ''

    const listHtml =
      this.bookmarks.length === 0
        ? `<div class="jade-bm-empty">暂无书签<br/>点击顶部 ★ 收藏当前文档，或在大纲章节旁点击星标收藏章节锚点</div>`
        : `<div class="jade-bm-list">` +
          this.bookmarks
            .map((b, idx) => {
              const sub = b.anchor ? `${b.path} · #${b.anchor}` : b.path
              return (
                `<div class="jade-bookmark-item" data-bm-idx="${idx}" data-bm-path="${escapeHtml(b.path)}" data-bm-anchor="${escapeHtml(b.anchor || '')}">` +
                `<button type="button" class="jade-bookmark-item-btn">` +
                `<span class="jade-bookmark-star-ico" aria-hidden="true">★</span>` +
                `<span class="jade-bookmark-text">` +
                `<span class="jade-bookmark-label">${escapeHtml(b.title || b.path)}</span>` +
                `<span class="jade-bookmark-sub">${escapeHtml(sub)}</span>` +
                `</span>` +
                `</button>` +
                `<button type="button" class="jade-bookmark-remove" title="移除书签" aria-label="移除书签">×</button>` +
                `</div>`
              )
            })
            .join('') +
          `</div>`

    const nextHtml =
      `<div class="jade-bm-root">` +
      `<div class="jade-bm-head">` +
      `<span class="jade-bm-head-title"><span style="color:#f59e0b">★</span><span>书签 (${this.bookmarks.length})</span></span>` +
      (activePath
        ? `<button type="button" class="jade-bm-add-cur">${this.isBookmarked(activePath, '') ? '取消收藏' : '+ 收藏当前'}</button>`
        : '') +
      `</div>` +
      diagHtml +
      listHtml +
      `</div>`

    if (host.innerHTML === nextHtml && this.lastBookmarksHtml === nextHtml) return
    this.lastBookmarksHtml = nextHtml
    host.innerHTML = nextHtml

    host.querySelector('.jade-bm-add-cur')?.addEventListener('click', () => {
      if (activePath) void this.toggleBookmark(activePath, '')
    })

    host.querySelectorAll('.jade-bookmark-item').forEach((row) => {
      const p = row.getAttribute('data-bm-path') || ''
      const a = row.getAttribute('data-bm-anchor') || ''
      row.querySelector('.jade-bookmark-item-btn')?.addEventListener('click', () => {
        void this.jumpToDocAnchor(p, a)
      })
      row.querySelector('.jade-bookmark-remove')?.addEventListener('click', (ev) => {
        ev.stopPropagation()
        void this.removeBookmark(p, a)
      })
    })
  }

  private renderTopbarBookmarkStars(): void {
    const activePath = this.getActivePath()
    const marked = activePath !== '' && this.isBookmarked(activePath, '')
    const slots = Array.from(document.querySelectorAll('.jade-bookmark-star-slot')) as HTMLElement[]
    for (const slot of slots) {
      let btn = slot.querySelector('.jade-bookmark-star') as HTMLButtonElement | null
      if (!btn) {
        btn = document.createElement('button')
        btn.type = 'button'
        btn.className = 'jade-bookmark-star'
        btn.addEventListener('click', () => {
          const cur = this.getActivePath()
          if (cur) void this.toggleBookmark(cur, '')
        })
        slot.appendChild(btn)
      }
      btn.classList.toggle('is-bookmarked', marked)
      btn.setAttribute('aria-pressed', marked ? 'true' : 'false')
      btn.title = marked ? '取消收藏当前文档' : '收藏当前文档'
      btn.textContent = marked ? '★ 已收藏' : '☆ 收藏'
    }
  }

  private enhanceOutlineBookmarkButtons(): void {
    const activePath = this.getActivePath()
    if (!activePath) return
    const app = this.getApp()
    const rows: any[] = app?.outline_rows?.value ?? app?.outline_rows ?? []
    const itemBtns = Array.from(document.querySelectorAll('.outline-tree-list .jade-outline-item')) as HTMLElement[]
    itemBtns.forEach((btn, idx) => {
      const parent = btn.parentElement
      if (!parent) return
      const rowData = rows[idx]
      const anchor = String(rowData?.explicit_anchor || rowData?.text || btn.textContent || '').trim()
      if (!anchor) return
      let starBtn = parent.querySelector('.jade-outline-bookmark-btn') as HTMLButtonElement | null
      if (!starBtn) {
        starBtn = document.createElement('button')
        starBtn.type = 'button'
        starBtn.className = 'jade-outline-bookmark-btn'
        starBtn.addEventListener('click', (ev) => {
          ev.stopPropagation()
          const a = starBtn!.getAttribute('data-outline-anchor') || ''
          const p = this.getActivePath()
          if (p && a) void this.toggleBookmark(p, a, `${fileStem(p)}#${a}`)
        })
        parent.appendChild(starBtn)
      }
      const marked = this.isBookmarked(activePath, anchor)
      starBtn.setAttribute('data-outline-anchor', anchor)
      starBtn.classList.toggle('is-bookmarked', marked)
      starBtn.title = marked ? '取消收藏此章节' : '收藏此章节'
      starBtn.textContent = marked ? '★' : '☆'
    })
  }

  // ---- Global Event Delegation & MutationObserver ----

  private attachGlobalEvents(): void {
    // Jump-to-source click delegation for transclusion cards
    document.addEventListener('click', (e: MouseEvent) => {
      const t = e.target as HTMLElement | null
      const jumpBtn = t?.closest?.('.jade-transclusion-jump') as HTMLElement | null
      if (!jumpBtn) return
      e.preventDefault()
      e.stopPropagation()
      const p = jumpBtn.getAttribute('data-tc-path') || ''
      const a = jumpBtn.getAttribute('data-tc-anchor') || ''
      void this.jumpToDocAnchor(p, a)
    })

    // Keyboard shortcuts: Ctrl+Shift+T (Template Picker), Arrow/Enter/Escape inside Template Modal
    window.addEventListener(
      'keydown',
      (e: KeyboardEvent) => {
        if (e.isComposing || e.keyCode === 229) return
        const st = this.getStore()
        if (!st) return

        // Ctrl+Shift+T -> Open Smart Template Picker Modal
        if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === 't') {
          e.preventDefault()
          e.stopPropagation()
          void this.openTemplateModal('insert')
          return
        }

        const tplOpen = Boolean(st.tpl_open?.value ?? st.tpl_open)
        if (!tplOpen) return

        if (e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          st.TplClose?.()
          return
        }
        const list = this.getFilteredTemplates()
        if (e.key === 'ArrowDown' && list.length > 0) {
          e.preventDefault()
          e.stopPropagation()
          this.tplSelectedIdx = (this.tplSelectedIdx + 1) % list.length
          this.renderTemplateModal()
          void this.updateTemplatePreview()
          return
        }
        if (e.key === 'ArrowUp' && list.length > 0) {
          e.preventDefault()
          e.stopPropagation()
          this.tplSelectedIdx = (this.tplSelectedIdx - 1 + list.length) % list.length
          this.renderTemplateModal()
          void this.updateTemplatePreview()
          return
        }
      },
      true,
    )
  }

  private startObserver(): void {
    if (typeof MutationObserver === 'undefined') return
    if (this.observer) return
    let raf = 0
    this.observer = new MutationObserver((muts) => {
      const isOwnNode = (n: Node) => {
        if (n.nodeType !== Node.ELEMENT_NODE) return false
        const el = n as HTMLElement
        return (
          el.classList.contains('jade-transclusion-host') ||
          el.classList.contains('jade-bookmark-star') ||
          el.classList.contains('jade-outline-bookmark-btn') ||
          Boolean(el.closest?.('.jade-transclusion-host, .jade-bookmarks-host, .jade-template-modal-host, .jade-bookmark-star-slot'))
        )
      }
      let relevant = false
      for (const m of muts) {
        const tgt = m.target as HTMLElement | null
        if (!tgt) continue
        if (
          tgt.closest?.('.jade-transclusion-host, .jade-bookmarks-host, .jade-template-modal-host, .jade-bookmark-star-slot, .cm-editor')
        ) {
          continue
        }
        const nodes = [...Array.from(m.addedNodes), ...Array.from(m.removedNodes)]
        if (nodes.length > 0 && nodes.every(isOwnNode)) continue
        relevant = true
        break
      }
      if (!relevant) return
      if (raf) cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        raf = 0
        this.renderBookmarksUI()
        this.scheduleTransclusions(25)
      })
    })
    const start = () => {
      const root = document.getElementById('app') || document.body
      if (root) {
        this.observer!.observe(root, { childList: true, subtree: true })
      }
    }
    if (document.readyState === 'loading') {
      window.addEventListener('DOMContentLoaded', start, { once: true })
    } else {
      start()
    }
  }

  onReactiveUpdate(): void {
    this.renderBookmarksUI()
    this.scheduleTransclusions(20)
  }
}

export function installPlan064Bridge(): void {
  const ctrl = new Plan064Controller()
  ctrl.install()
}
