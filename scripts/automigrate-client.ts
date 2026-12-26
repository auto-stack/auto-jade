// automigrate-client.ts — PLAN-072 AutoMigrate 3-Tab Knowledge Asset Migration,
// Offline Static HTML Knowledge Site Export & Reversible Orphan Asset Cleanup Engine.
//
// Drives the modal workspace (.jade-migrate-overlay -> .jade-migrate-host):
//   - Tab 1: Notion / Markdown 导入
//       POST /api/migrate_preview (pure read-only, ZERO disk writes)
//       POST /api/migrate_import  (PLAN-044 exclusive create, ZERO overwrite)
//   - Tab 2: 离线静态 HTML 站导出
//       POST /api/export_static_site (workspace ZERO disk writes, isolated out_dir)
//   - Tab 3: 孤儿附件安全清理
//       GET  /api/orphan_assets (pure read-only, ZERO disk writes)
//       POST /api/orphan_assets_trash (reversible archive to .auto-jade/trash/assets/)
//
// Security: strict escapeHtml on every rendered string, monotonic request sequence
// guards against out-of-order responses, and clean Escape focus return to .cm-content.

export interface MigratePreviewItem {
  src_rel: string
  dest_path: string
  conflict: boolean
  conflict_reason: string
  links_converted: number
  bytes: number
}

export interface MigratePreviewResp {
  ok: boolean
  source_dir?: string
  target_subdir?: string
  target_fmt?: string
  total_files?: number
  importable_count?: number
  conflict_count?: number
  items?: MigratePreviewItem[]
  error?: string
}

export interface MigrateImportItem {
  src_rel: string
  dest_path: string
  status: 'imported' | 'conflict' | 'error'
  links_converted: number
  error: string
}

export interface MigrateImportResp {
  ok: boolean
  source_dir?: string
  target_subdir?: string
  imported_count?: number
  skipped_count?: number
  items?: MigrateImportItem[]
  error?: string
}

export interface StaticSiteExportResp {
  ok: boolean
  out_dir?: string
  index_path?: string
  page_count?: number
  total_bytes?: number
  files_written?: number
  error?: string
}

export interface OrphanAssetItem {
  path: string
  name: string
  size: number
  mtime: number
}

export interface OrphanAssetsResp {
  ok: boolean
  total_assets?: number
  referenced_count?: number
  orphan_count?: number
  orphan_bytes?: number
  items?: OrphanAssetItem[]
  error?: string
}

export interface OrphanTrashResultItem {
  path: string
  status: 'archived' | 'invalid' | 'error'
  trash_path: string
  size: number
  error: string
}

export interface OrphanTrashResp {
  ok: boolean
  archived_count?: number
  failed_count?: number
  archived_bytes?: number
  results?: OrphanTrashResultItem[]
  error?: string
}

type MigrateTab = 'import' | 'export' | 'assets'

const STYLE_ID = 'jade-automigrate-styles'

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

function formatBytes(n: number): string {
  const b = Math.max(0, Number(n) || 0)
  if (b < 1024) return `${b} B`
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`
  return `${(b / (1024 * 1024)).toFixed(2)} MB`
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
/* ==== PLAN-072 AutoMigrate Light & Dark Theme Tokens ==== */
.jade-migrate-overlay {
  --mg-backdrop: rgba(15, 23, 42, 0.42);
  --mg-modal-bg: #ffffff;
  --mg-card-bg: #f8fafc;
  --mg-track-bg: #f1f5f9;
  --mg-input-bg: #ffffff;
  --mg-row-hover: #f1f5f9;
  --mg-border: #e2e8f0;
  --mg-border-strong: #cbd5e1;
  --mg-text: #0f172a;
  --mg-text-soft: #334155;
  --mg-muted: #64748b;
  --mg-indigo: #4f46e5;
  --mg-indigo-2: #6366f1;
  --mg-indigo-soft: rgba(79, 70, 229, 0.10);
  --mg-indigo-border: rgba(79, 70, 229, 0.34);
  --mg-indigo-fg: #4338ca;
  --mg-safe-bg: rgba(16, 185, 129, 0.12);
  --mg-safe-border: rgba(16, 185, 129, 0.36);
  --mg-safe-fg: #047857;
  --mg-warn-bg: rgba(245, 158, 11, 0.14);
  --mg-warn-border: rgba(245, 158, 11, 0.40);
  --mg-warn-fg: #b45309;
  --mg-teal-bg: rgba(6, 182, 212, 0.11);
  --mg-teal-border: rgba(6, 182, 212, 0.34);
  --mg-teal-fg: #0e7490;
  --mg-err-bg: rgba(244, 63, 94, 0.10);
  --mg-err-border: rgba(244, 63, 94, 0.35);
  --mg-err-fg: #be123c;
  --mg-shadow: 0 24px 64px rgba(15, 23, 42, 0.22), 0 4px 16px rgba(15, 23, 42, 0.08);
  background: var(--mg-backdrop);
  backdrop-filter: blur(6px);
}
.dark .jade-migrate-overlay {
  --mg-backdrop: rgba(4, 6, 12, 0.74);
  --mg-modal-bg: #12151f;
  --mg-card-bg: #171b28;
  --mg-track-bg: #0d1018;
  --mg-input-bg: #0f131d;
  --mg-row-hover: #1c2233;
  --mg-border: #252c40;
  --mg-border-strong: #343d58;
  --mg-text: #f1f5f9;
  --mg-text-soft: #cbd5e1;
  --mg-muted: #8b96b4;
  --mg-indigo: #6366f1;
  --mg-indigo-2: #7c7ff5;
  --mg-indigo-soft: rgba(99, 102, 241, 0.18);
  --mg-indigo-border: rgba(129, 140, 248, 0.44);
  --mg-indigo-fg: #c7d2fe;
  --mg-safe-bg: rgba(16, 185, 129, 0.15);
  --mg-safe-border: rgba(16, 185, 129, 0.38);
  --mg-safe-fg: #34d399;
  --mg-warn-bg: rgba(245, 158, 11, 0.15);
  --mg-warn-border: rgba(245, 158, 11, 0.40);
  --mg-warn-fg: #fbbf24;
  --mg-teal-bg: rgba(20, 184, 166, 0.14);
  --mg-teal-border: rgba(45, 212, 191, 0.36);
  --mg-teal-fg: #5eead4;
  --mg-err-bg: rgba(244, 63, 94, 0.16);
  --mg-err-border: rgba(244, 63, 94, 0.42);
  --mg-err-fg: #fda4af;
  --mg-shadow: 0 28px 80px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(255, 255, 255, 0.04);
}

.jade-migrate-modal {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-height: 86vh;
  background: var(--mg-modal-bg);
  color: var(--mg-text);
  border: 1px solid var(--mg-border);
  border-radius: 16px;
  box-shadow: var(--mg-shadow);
  overflow: hidden;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
}

.jade-mg-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 22px;
  border-bottom: 1px solid var(--mg-border);
  flex-shrink: 0;
}

.jade-mg-header-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.jade-mg-brand-icon {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: var(--mg-indigo-soft);
  border: 1px solid var(--mg-indigo-border);
  color: var(--mg-indigo-2);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.jade-mg-brand-title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--mg-text);
  letter-spacing: -0.01em;
}

.jade-mg-brand-sub {
  font-size: 13px;
  color: var(--mg-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.jade-migrate-close-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 28px;
  padding: 0 10px;
  border-radius: 7px;
  border: 1px solid var(--mg-border-strong);
  background: var(--mg-card-bg);
  color: var(--mg-muted);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  cursor: pointer;
  transition: all 120ms ease;
}
.jade-migrate-close-btn:hover {
  color: var(--mg-text);
  border-color: var(--mg-indigo-border);
}

.jade-mg-tabs-wrap {
  padding: 14px 22px 0;
  flex-shrink: 0;
}

.jade-mg-tabs {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
  padding: 4px;
  border-radius: 12px;
  background: var(--mg-track-bg);
  border: 1px solid var(--mg-border);
}

.jade-mg-tab {
  height: 36px;
  border: none;
  border-radius: 9px;
  background: transparent;
  color: var(--mg-muted);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 140ms ease;
}
.jade-mg-tab:hover {
  color: var(--mg-text);
}
.jade-mg-tab.is-active {
  background: linear-gradient(135deg, var(--mg-indigo) 0%, var(--mg-indigo-2) 100%);
  color: #ffffff;
  box-shadow: 0 3px 12px rgba(99, 102, 241, 0.34);
}

.jade-mg-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 16px 22px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.jade-mg-card {
  background: var(--mg-card-bg);
  border: 1px solid var(--mg-border);
  border-radius: 12px;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.jade-mg-form-row {
  display: grid;
  grid-template-columns: 1.35fr 1fr auto;
  gap: 12px;
  align-items: end;
}

.jade-mg-form-row-2 {
  display: grid;
  grid-template-columns: 1.35fr 1fr auto;
  gap: 12px;
  align-items: end;
}

.jade-mg-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.jade-mg-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--mg-muted);
}

.jade-mg-input-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.jade-mg-input-icon {
  position: absolute;
  left: 11px;
  color: var(--mg-muted);
  pointer-events: none;
  display: inline-flex;
}

.jade-mg-input {
  width: 100%;
  height: 36px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid var(--mg-border-strong);
  background: var(--mg-input-bg);
  color: var(--mg-text);
  font-size: 13px;
  outline: none;
  transition: border-color 120ms ease;
}
.jade-mg-input.has-icon {
  padding-left: 34px;
}
.jade-mg-input:focus {
  border-color: var(--mg-indigo);
}

.jade-mg-seg {
  display: inline-flex;
  padding: 3px;
  border-radius: 9px;
  background: var(--mg-track-bg);
  border: 1px solid var(--mg-border);
  height: 36px;
  align-items: center;
}

.jade-mg-seg-btn {
  height: 28px;
  padding: 0 12px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--mg-muted);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: all 120ms ease;
}
.jade-mg-seg-btn.is-active {
  background: var(--mg-indigo);
  color: #ffffff;
}

.jade-mg-options-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.jade-mg-checks {
  display: flex;
  align-items: center;
  gap: 18px;
  flex-wrap: wrap;
}

.jade-mg-check-label {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 13px;
  color: var(--mg-text-soft);
  cursor: pointer;
  user-select: none;
}

.jade-mg-check-label input[type="checkbox"] {
  width: 15px;
  height: 15px;
  accent-color: var(--mg-indigo);
  cursor: pointer;
}

.jade-mg-btn-outline {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 34px;
  padding: 0 14px;
  border-radius: 8px;
  border: 1px solid var(--mg-border-strong);
  background: var(--mg-modal-bg);
  color: var(--mg-text);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 120ms ease;
}
.jade-mg-btn-outline:hover:not(:disabled) {
  border-color: var(--mg-indigo);
  color: var(--mg-indigo-fg);
}
.jade-mg-btn-outline:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.jade-mg-btn-primary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 36px;
  padding: 0 18px;
  border-radius: 9px;
  border: none;
  background: linear-gradient(135deg, var(--mg-indigo) 0%, var(--mg-indigo-2) 100%);
  color: #ffffff;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 4px 14px rgba(99, 102, 241, 0.30);
  transition: all 120ms ease;
}
.jade-mg-btn-primary:hover:not(:disabled) {
  filter: brightness(1.06);
}
.jade-mg-btn-primary:disabled {
  opacity: 0.45;
  cursor: not-allowed;
  box-shadow: none;
}

.jade-mg-table-card {
  background: var(--mg-card-bg);
  border: 1px solid var(--mg-border);
  border-radius: 12px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.jade-mg-table-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 11px 16px;
  border-bottom: 1px solid var(--mg-border);
  font-size: 12.5px;
  color: var(--mg-text-soft);
  flex-wrap: wrap;
}

.jade-mg-summary-line {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.jade-mg-dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 999px;
  margin-right: 4px;
}
.jade-mg-dot-safe { background: #10b981; }
.jade-mg-dot-warn { background: #f59e0b; }

.jade-mg-list {
  max-height: 270px;
  overflow-y: auto;
}

.jade-mg-preview-row {
  display: grid;
  grid-template-columns: 152px minmax(0, 1fr) 22px minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--mg-border);
  font-size: 12.5px;
}
.jade-mg-preview-row:last-child {
  border-bottom: none;
}
.jade-mg-preview-row:hover {
  background: var(--mg-row-hover);
}

.jade-mg-badge-safe {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--mg-safe-bg);
  border: 1px solid var(--mg-safe-border);
  color: var(--mg-safe-fg);
  font-size: 11.5px;
  font-weight: 700;
  width: fit-content;
}

.jade-mg-badge-conflict {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--mg-warn-bg);
  border: 1px solid var(--mg-warn-border);
  color: var(--mg-warn-fg);
  font-size: 11px;
  font-weight: 700;
  width: fit-content;
  white-space: nowrap;
}

.jade-mg-path-cell {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  color: var(--mg-text-soft);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
}

.jade-mg-path-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.jade-mg-arrow {
  text-align: center;
  color: var(--mg-muted);
  font-weight: 600;
}

.jade-mg-links-pill {
  display: inline-flex;
  align-items: center;
  padding: 3px 9px;
  border-radius: 999px;
  background: var(--mg-teal-bg);
  border: 1px solid var(--mg-teal-border);
  color: var(--mg-teal-fg);
  font-size: 11.5px;
  font-weight: 600;
  white-space: nowrap;
}

.jade-mg-conflict-note {
  color: var(--mg-warn-fg);
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}

.jade-mg-muted-pill {
  color: var(--mg-muted);
  font-size: 11.5px;
  white-space: nowrap;
}

.jade-mg-banner-err {
  padding: 10px 14px;
  border-radius: 10px;
  background: var(--mg-err-bg);
  border: 1px solid var(--mg-err-border);
  color: var(--mg-err-fg);
  font-size: 12.5px;
  font-weight: 600;
}

.jade-mg-banner-ok {
  padding: 12px 15px;
  border-radius: 10px;
  background: var(--mg-safe-bg);
  border: 1px solid var(--mg-safe-border);
  color: var(--mg-safe-fg);
  font-size: 12.5px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.jade-mg-doc-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.jade-mg-doc-chip {
  border: 1px solid var(--mg-safe-border);
  background: var(--mg-modal-bg);
  color: var(--mg-text);
  border-radius: 7px;
  padding: 3px 9px;
  font-size: 12px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  cursor: pointer;
}
.jade-mg-doc-chip:hover {
  border-color: var(--mg-indigo);
  color: var(--mg-indigo-fg);
}

.jade-mg-kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
}

.jade-mg-kpi {
  background: var(--mg-card-bg);
  border: 1px solid var(--mg-border);
  border-radius: 10px;
  padding: 11px 14px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.jade-mg-kpi-label {
  font-size: 11.5px;
  color: var(--mg-muted);
  font-weight: 600;
}

.jade-mg-kpi-val {
  font-size: 19px;
  font-weight: 700;
  color: var(--mg-text);
}

.jade-mg-orphan-row {
  display: grid;
  grid-template-columns: 24px minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--mg-border);
  font-size: 12.5px;
}
.jade-mg-orphan-row:last-child {
  border-bottom: none;
}
.jade-mg-orphan-row:hover {
  background: var(--mg-row-hover);
}

.jade-mg-empty {
  padding: 28px 18px;
  text-align: center;
  color: var(--mg-muted);
  font-size: 13px;
}

.jade-mg-features-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}

.jade-mg-feat-item {
  padding: 11px 13px;
  border-radius: 10px;
  background: var(--mg-card-bg);
  border: 1px solid var(--mg-border);
  font-size: 12.5px;
  color: var(--mg-text-soft);
}
.jade-mg-feat-item strong {
  display: block;
  color: var(--mg-text);
  margin-bottom: 3px;
}

.jade-mg-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 13px 22px;
  border-top: 1px solid var(--mg-border);
  background: var(--mg-card-bg);
  flex-shrink: 0;
}

.jade-mg-safety-note {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
  color: var(--mg-muted);
}

@media (max-width: 780px) {
  .jade-mg-form-row, .jade-mg-form-row-2 { grid-template-columns: 1fr; }
  .jade-mg-kpi-grid { grid-template-columns: repeat(2, 1fr); }
  .jade-mg-features-grid { grid-template-columns: 1fr; }
  .jade-mg-preview-row { grid-template-columns: 1fr; gap: 5px; }
  .jade-mg-arrow { display: none; }
}
`
  document.head.appendChild(st)
}

class AutoMigrateEngine {
  private activeTab: MigrateTab = 'import'

  // Tab 1: Notion / Markdown import state
  private sourceDir = ''
  private targetSubdir = 'imported/notion'
  private targetFmt: 'ad' | 'md' = 'ad'
  private stripNotionId = true
  private convertLinks = true
  private previewLoading = false
  private previewError = ''
  private previewResp: MigratePreviewResp | null = null
  private importLoading = false
  private importError = ''
  private importResp: MigrateImportResp | null = null
  private previewSeq = 0
  private importSeq = 0

  // Tab 2: Offline Static HTML Site export state
  private outDir = ''
  private siteTitle = 'AutoJade 知识站'
  private defaultTheme: 'dark' | 'light' = 'dark'
  private exportLoading = false
  private exportError = ''
  private exportResp: StaticSiteExportResp | null = null
  private exportSeq = 0

  // Tab 3: Orphan Assets cleanup state
  private assetsLoading = false
  private assetsError = ''
  private assetsResp: OrphanAssetsResp | null = null
  private selectedOrphans: Set<string> = new Set()
  private trashLoading = false
  private trashError = ''
  private trashResp: OrphanTrashResp | null = null
  private assetsSeq = 0
  private trashSeq = 0

  private getStore(): any {
    return (globalThis as any).__autoJadeStore ?? null
  }

  private getApp(): any {
    return (globalThis as any).__autoJadeApp ?? null
  }

  private isOpen(): boolean {
    const st = this.getStore()
    return Boolean(unrefVal(st?.migrate_open))
  }

  public onOpenOrRefresh(justOpened: boolean): void {
    ensureStyles()
    const host = document.querySelector('.jade-migrate-host') as HTMLElement | null
    if (!host) return
    if (justOpened) {
      this.previewError = ''
      this.importError = ''
      this.exportError = ''
      this.assetsError = ''
      this.trashError = ''
    }
    this.render(host)
  }

  public switchTab(tab: MigrateTab): void {
    this.activeTab = tab
    const host = document.querySelector('.jade-migrate-host') as HTMLElement | null
    if (host) this.render(host)
    if (tab === 'assets' && !this.assetsResp && !this.assetsLoading) {
      void this.scanOrphanAssets()
    }
  }

  public async runPreview(): Promise<void> {
    const mySeq = ++this.previewSeq
    this.previewLoading = true
    this.previewError = ''
    this.importResp = null
    this.importError = ''
    this.rerenderIfOpen()
    try {
      const resp = (await apiPostJson('/api/migrate_preview', {
        source_dir: this.sourceDir.trim(),
        target_subdir: this.targetSubdir.trim(),
        strip_notion_id: this.stripNotionId,
        convert_links: this.convertLinks,
        target_fmt: this.targetFmt,
      })) as MigratePreviewResp
      if (mySeq !== this.previewSeq) return
      this.previewLoading = false
      if (!resp || resp.ok === false) {
        this.previewResp = null
        this.previewError = String(resp?.error ?? '预览生成失败')
      } else {
        this.previewResp = resp
      }
    } catch (e: any) {
      if (mySeq !== this.previewSeq) return
      this.previewLoading = false
      this.previewResp = null
      this.previewError = String(e?.message ?? e ?? '预览请求异常')
    }
    this.rerenderIfOpen()
  }

  public async runImport(): Promise<void> {
    const mySeq = ++this.importSeq
    this.importLoading = true
    this.importError = ''
    this.rerenderIfOpen()
    try {
      const resp = (await apiPostJson('/api/migrate_import', {
        source_dir: this.sourceDir.trim(),
        target_subdir: this.targetSubdir.trim(),
        strip_notion_id: this.stripNotionId,
        convert_links: this.convertLinks,
        target_fmt: this.targetFmt,
      })) as MigrateImportResp
      if (mySeq !== this.importSeq) return
      this.importLoading = false
      if (!resp || resp.ok === false) {
        this.importResp = null
        this.importError = String(resp?.error ?? '导入执行失败')
      } else {
        this.importResp = resp
        if ((resp.imported_count ?? 0) > 0) {
          this.getApp()?.ActMigrateRefreshWs?.()
        }
        // Re-preview silently so conflict badges reflect newly created files
        void this.refreshPreviewAfterImport()
      }
    } catch (e: any) {
      if (mySeq !== this.importSeq) return
      this.importLoading = false
      this.importResp = null
      this.importError = String(e?.message ?? e ?? '导入请求异常')
    }
    this.rerenderIfOpen()
  }

  private async refreshPreviewAfterImport(): Promise<void> {
    const mySeq = ++this.previewSeq
    try {
      const resp = (await apiPostJson('/api/migrate_preview', {
        source_dir: this.sourceDir.trim(),
        target_subdir: this.targetSubdir.trim(),
        strip_notion_id: this.stripNotionId,
        convert_links: this.convertLinks,
        target_fmt: this.targetFmt,
      })) as MigratePreviewResp
      if (mySeq !== this.previewSeq) return
      if (resp && resp.ok) {
        this.previewResp = resp
        this.rerenderIfOpen()
      }
    } catch {}
  }

  public async runExportSite(): Promise<void> {
    const mySeq = ++this.exportSeq
    this.exportLoading = true
    this.exportError = ''
    this.exportResp = null
    this.rerenderIfOpen()
    try {
      const resp = (await apiPostJson('/api/export_static_site', {
        out_dir: this.outDir.trim(),
        site_title: this.siteTitle.trim() || 'AutoJade 知识站',
        default_theme: this.defaultTheme,
      })) as StaticSiteExportResp
      if (mySeq !== this.exportSeq) return
      this.exportLoading = false
      if (!resp || resp.ok === false) {
        this.exportResp = null
        this.exportError = String(resp?.error ?? '静态站点导出失败')
      } else {
        this.exportResp = resp
      }
    } catch (e: any) {
      if (mySeq !== this.exportSeq) return
      this.exportLoading = false
      this.exportResp = null
      this.exportError = String(e?.message ?? e ?? '静态站点导出请求异常')
    }
    this.rerenderIfOpen()
  }

  public async scanOrphanAssets(): Promise<void> {
    const mySeq = ++this.assetsSeq
    this.assetsLoading = true
    this.assetsError = ''
    this.rerenderIfOpen()
    try {
      const resp = (await apiGetJson('/api/orphan_assets')) as OrphanAssetsResp
      if (mySeq !== this.assetsSeq) return
      this.assetsLoading = false
      if (!resp || resp.ok === false) {
        this.assetsResp = null
        this.assetsError = String(resp?.error ?? '扫描孤儿附件失败')
      } else {
        this.assetsResp = resp
        this.selectedOrphans = new Set((resp.items ?? []).map((it) => it.path))
      }
    } catch (e: any) {
      if (mySeq !== this.assetsSeq) return
      this.assetsLoading = false
      this.assetsResp = null
      this.assetsError = String(e?.message ?? e ?? '孤儿附件扫描请求异常')
    }
    this.rerenderIfOpen()
  }

  public async trashSelectedOrphans(): Promise<void> {
    const paths = Array.from(this.selectedOrphans)
    if (paths.length === 0) return
    const mySeq = ++this.trashSeq
    this.trashLoading = true
    this.trashError = ''
    this.trashResp = null
    this.rerenderIfOpen()
    try {
      const resp = (await apiPostJson('/api/orphan_assets_trash', {
        paths_json: JSON.stringify(paths),
      })) as OrphanTrashResp
      if (mySeq !== this.trashSeq) return
      this.trashLoading = false
      if (!resp || resp.ok === false) {
        this.trashResp = null
        this.trashError = String(resp?.error ?? '安全归档失败')
      } else {
        this.trashResp = resp
        if ((resp.archived_count ?? 0) > 0) {
          this.getApp()?.ActMigrateRefreshWs?.()
          await this.scanOrphanAssets()
          return
        }
      }
    } catch (e: any) {
      if (mySeq !== this.trashSeq) return
      this.trashLoading = false
      this.trashResp = null
      this.trashError = String(e?.message ?? e ?? '安全归档请求异常')
    }
    this.rerenderIfOpen()
  }

  private rerenderIfOpen(): void {
    if (!this.isOpen()) return
    const host = document.querySelector('.jade-migrate-host') as HTMLElement | null
    if (host) this.render(host)
  }

  private renderTabImport(): string {
    const pv = this.previewResp
    const items = pv?.items ?? []
    const total = pv?.total_files ?? 0
    const importable = pv?.importable_count ?? 0
    const conflicts = pv?.conflict_count ?? 0

    let rowsHtml = ''
    if (this.previewLoading) {
      rowsHtml = `<div class="jade-mg-empty">正在纯只读扫描源目录并计算链接转换预览…</div>`
    } else if (!pv) {
      rowsHtml = `<div class="jade-mg-empty">输入外部 Notion / Markdown 目录路径后，点击「生成迁移预览」查看逐文件映射、双链转换与同名冲突检查。</div>`
    } else if (items.length === 0) {
      rowsHtml = `<div class="jade-mg-empty">源目录中未发现合法的 UTF-8 .md / .ad 文档。</div>`
    } else {
      rowsHtml = items
        .map((it) => {
          const badge = it.conflict
            ? `<span class="jade-mg-badge-conflict">🔒 同名冲突 · 零覆写跳过</span>`
            : `<span class="jade-mg-badge-safe">安全新建</span>`
          const right = it.conflict
            ? `<span class="jade-mg-conflict-note">${escapeHtml(it.conflict_reason || '目标文件已存在')}</span>`
            : it.links_converted > 0
              ? `<span class="jade-mg-links-pill">${it.links_converted} 处转 [[双链]]</span>`
              : `<span class="jade-mg-muted-pill">${formatBytes(it.bytes)}</span>`
          return `
            <div class="jade-mg-preview-row" data-conflict="${it.conflict ? '1' : '0'}">
              <div>${badge}</div>
              <div class="jade-mg-path-cell" title="${escapeHtml(it.src_rel)}">
                <span>📄</span>
                <span class="jade-mg-path-text">${escapeHtml(it.src_rel)}</span>
              </div>
              <div class="jade-mg-arrow">→</div>
              <div class="jade-mg-path-cell" title="${escapeHtml(it.dest_path)}">
                <span class="jade-mg-path-text">${escapeHtml(it.dest_path)}</span>
              </div>
              <div>${right}</div>
            </div>
          `
        })
        .join('')
    }

    let importReceiptHtml = ''
    if (this.importResp && this.importResp.ok) {
      const impItems = (this.importResp.items ?? []).filter((x) => x.status === 'imported')
      const chips = impItems
        .slice(0, 12)
        .map(
          (x) =>
            `<button type="button" class="jade-mg-doc-chip" data-open-doc="${escapeHtml(x.dest_path)}">↗ ${escapeHtml(x.dest_path)}</button>`,
        )
        .join('')
      importReceiptHtml = `
        <div class="jade-mg-banner-ok jade-mg-import-receipt">
          <div>✅ 安全导入完成：成功排他新建 <strong>${this.importResp.imported_count ?? 0}</strong> 篇，安全跳过冲突/异常 <strong>${this.importResp.skipped_count ?? 0}</strong> 篇（零覆写）。</div>
          ${chips ? `<div class="jade-mg-doc-chips">${chips}</div>` : ''}
        </div>
      `
    }

    return `
      <div class="jade-mg-card">
        <div class="jade-mg-form-row">
          <div class="jade-mg-field">
            <label class="jade-mg-label">源目录</label>
            <div class="jade-mg-input-wrap">
              <span class="jade-mg-input-icon">📁</span>
              <input type="text" class="jade-mg-input has-icon jade-mg-source-dir" value="${escapeHtml(this.sourceDir)}" placeholder="/path/to/Notion-Export/" />
            </div>
          </div>
          <div class="jade-mg-field">
            <label class="jade-mg-label">目标子目录</label>
            <input type="text" class="jade-mg-input jade-mg-target-subdir" value="${escapeHtml(this.targetSubdir)}" placeholder="imported/notion" />
          </div>
          <div class="jade-mg-field">
            <label class="jade-mg-label">输出格式</label>
            <div class="jade-mg-seg">
              <button type="button" class="jade-mg-seg-btn jade-mg-fmt-btn ${this.targetFmt === 'ad' ? 'is-active' : ''}" data-fmt="ad">.ad</button>
              <button type="button" class="jade-mg-seg-btn jade-mg-fmt-btn ${this.targetFmt === 'md' ? 'is-active' : ''}" data-fmt="md">.md</button>
            </div>
          </div>
        </div>
        <div class="jade-mg-options-row">
          <div class="jade-mg-checks">
            <label class="jade-mg-check-label">
              <input type="checkbox" class="jade-mg-strip-uuid" ${this.stripNotionId ? 'checked' : ''} />
              <span>剥离 Notion 32位 UUID</span>
            </label>
            <label class="jade-mg-check-label">
              <input type="checkbox" class="jade-mg-convert-links" ${this.convertLinks ? 'checked' : ''} />
              <span>相对链接转 [[双链]]</span>
            </label>
          </div>
          <button type="button" class="jade-mg-btn-outline jade-mg-preview-btn" ${this.previewLoading ? 'disabled' : ''}>
            ${this.previewLoading ? '扫描中…' : '生成迁移预览'}
          </button>
        </div>
      </div>

      ${this.previewError ? `<div class="jade-mg-banner-err">${escapeHtml(this.previewError)}</div>` : ''}
      ${this.importError ? `<div class="jade-mg-banner-err">${escapeHtml(this.importError)}</div>` : ''}
      ${importReceiptHtml}

      <div class="jade-mg-table-card">
        <div class="jade-mg-table-head">
          <div class="jade-mg-summary-line">
            ${
              pv
                ? `<span>发现 <strong>${total}</strong> 个文档</span>
                   <span>·</span>
                   <span><i class="jade-mg-dot jade-mg-dot-safe"></i><strong>${importable}</strong> 个可安全排他导入</span>
                   <span>·</span>
                   <span><i class="jade-mg-dot jade-mg-dot-warn"></i><strong>${conflicts}</strong> 个同名冲突已自动跳过</span>`
                : `<span>迁移预览清单（纯只读 · 零写盘）</span>`
            }
          </div>
        </div>
        <div class="jade-mg-list">${rowsHtml}</div>
      </div>
    `
  }

  private renderTabExport(): string {
    const exp = this.exportResp
    return `
      <div class="jade-mg-card">
        <div class="jade-mg-form-row-2">
          <div class="jade-mg-field">
            <label class="jade-mg-label">输出目录（必须位于当前工作区外部）</label>
            <div class="jade-mg-input-wrap">
              <span class="jade-mg-input-icon">🌐</span>
              <input type="text" class="jade-mg-input has-icon jade-mg-out-dir" value="${escapeHtml(this.outDir)}" placeholder="/tmp/my-knowledge-site" />
            </div>
          </div>
          <div class="jade-mg-field">
            <label class="jade-mg-label">站点标题</label>
            <input type="text" class="jade-mg-input jade-mg-site-title" value="${escapeHtml(this.siteTitle)}" placeholder="AutoJade 知识站" />
          </div>
          <div class="jade-mg-field">
            <label class="jade-mg-label">默认主题</label>
            <div class="jade-mg-seg">
              <button type="button" class="jade-mg-seg-btn jade-mg-theme-btn ${this.defaultTheme === 'dark' ? 'is-active' : ''}" data-theme="dark">Dark</button>
              <button type="button" class="jade-mg-seg-btn jade-mg-theme-btn ${this.defaultTheme === 'light' ? 'is-active' : ''}" data-theme="light">Light</button>
            </div>
          </div>
        </div>
      </div>

      ${this.exportError ? `<div class="jade-mg-banner-err">${escapeHtml(this.exportError)}</div>` : ''}

      ${
        exp && exp.ok
          ? `
            <div class="jade-mg-banner-ok jade-mg-export-receipt">
              <div>✅ 离线静态 HTML 知识站导出成功（源工作区零写盘）</div>
              <div style="display:flex;gap:14px;flex-wrap:wrap;">
                <span>导出页面：<strong>${exp.page_count ?? 0}</strong> 篇</span>
                <span>写出文件：<strong>${exp.files_written ?? 0}</strong> 个</span>
                <span>总大小：<strong>${formatBytes(exp.total_bytes ?? 0)}</strong></span>
              </div>
              <div style="font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;word-break:break-all;">
                入口文件：${escapeHtml(exp.index_path ?? '')}
              </div>
            </div>
          `
          : ''
      }

      <div class="jade-mg-features-grid">
        <div class="jade-mg-feat-item">
          <strong>⚡ 零依赖纯离线浏览</strong>
          生成的 <code>index.html</code> 与 <code>pages/*.html</code> 内联样式与搜索索引，本地 <code>file://</code> 双击即可浏览。
        </div>
        <div class="jade-mg-feat-item">
          <strong>🔗 双链互联与每页反链</strong>
          自动解析工作区 <code>[[双链]]</code> 为相对页面跳转，并在每页底部生成反向链接索引。
        </div>
        <div class="jade-mg-feat-item">
          <strong>🔎 站内即时全文搜索</strong>
          同步生成 <code>search-index.json</code> 并安全内嵌至侧边栏搜索框，即时过滤标题、路径与摘要。
        </div>
        <div class="jade-mg-feat-item">
          <strong>🛡️ 严格防 XSS 与目录隔离</strong>
          所有正文、标题与 JSON 索引经严格 HTML/Script 转义，且拒绝输出至当前工作区内部。
        </div>
      </div>
    `
  }

  private renderTabAssets(): string {
    const resp = this.assetsResp
    const items = resp?.items ?? []
    const totalAssets = resp?.total_assets ?? 0
    const refCount = resp?.referenced_count ?? 0
    const orphanCount = resp?.orphan_count ?? 0
    const orphanBytes = resp?.orphan_bytes ?? 0
    const allChecked = items.length > 0 && items.every((it) => this.selectedOrphans.has(it.path))

    let listHtml = ''
    if (this.assetsLoading) {
      listHtml = `<div class="jade-mg-empty">正在纯只读扫描 assets/ 与全库引用关系…</div>`
    } else if (!resp) {
      listHtml = `<div class="jade-mg-empty">点击「扫描孤儿附件」识别工作区 assets/ 中未被任何 .md/.ad 引用的附件。</div>`
    } else if (items.length === 0) {
      listHtml = `<div class="jade-mg-empty">🎉 太棒了！当前工作区 assets/ 下没有孤儿附件。</div>`
    } else {
      listHtml = items
        .map((it) => {
          const checked = this.selectedOrphans.has(it.path) ? 'checked' : ''
          return `
            <label class="jade-mg-orphan-row">
              <input type="checkbox" class="jade-mg-orphan-chk" data-asset-path="${escapeHtml(it.path)}" ${checked} />
              <div class="jade-mg-path-cell" title="${escapeHtml(it.path)}">
                <span>🖼️</span>
                <span class="jade-mg-path-text">${escapeHtml(it.path)}</span>
              </div>
              <span class="jade-mg-muted-pill">${formatBytes(it.size)}</span>
            </label>
          `
        })
        .join('')
    }

    let trashReceiptHtml = ''
    if (this.trashResp && this.trashResp.ok) {
      const archived = (this.trashResp.results ?? []).filter((r) => r.status === 'archived')
      const pathsPreview = archived
        .slice(0, 6)
        .map((r) => `<code>${escapeHtml(r.trash_path)}</code>`)
        .join(' · ')
      trashReceiptHtml = `
        <div class="jade-mg-banner-ok jade-mg-trash-receipt">
          <div>✅ 可逆归档完成：已安全移入回收站 <strong>${this.trashResp.archived_count ?? 0}</strong> 项（释放 <strong>${formatBytes(this.trashResp.archived_bytes ?? 0)}</strong>），失败/拒绝 <strong>${this.trashResp.failed_count ?? 0}</strong> 项。</div>
          ${pathsPreview ? `<div style="font-size:11.5px;word-break:break-all;">归档路径：${pathsPreview}</div>` : ''}
        </div>
      `
    }

    return `
      <div class="jade-mg-kpi-grid">
        <div class="jade-mg-kpi">
          <span class="jade-mg-kpi-label">总附件数</span>
          <span class="jade-mg-kpi-val">${totalAssets}</span>
        </div>
        <div class="jade-mg-kpi">
          <span class="jade-mg-kpi-label">已引用附件</span>
          <span class="jade-mg-kpi-val">${refCount}</span>
        </div>
        <div class="jade-mg-kpi">
          <span class="jade-mg-kpi-label">孤儿附件</span>
          <span class="jade-mg-kpi-val">${orphanCount}</span>
        </div>
        <div class="jade-mg-kpi">
          <span class="jade-mg-kpi-label">可释放空间</span>
          <span class="jade-mg-kpi-val">${formatBytes(orphanBytes)}</span>
        </div>
      </div>

      ${this.assetsError ? `<div class="jade-mg-banner-err">${escapeHtml(this.assetsError)}</div>` : ''}
      ${this.trashError ? `<div class="jade-mg-banner-err">${escapeHtml(this.trashError)}</div>` : ''}
      ${trashReceiptHtml}

      <div class="jade-mg-table-card">
        <div class="jade-mg-table-head">
          <label class="jade-mg-check-label" style="font-size:12.5px;">
            <input type="checkbox" class="jade-mg-orphan-select-all" ${allChecked ? 'checked' : ''} ${items.length === 0 ? 'disabled' : ''} />
            <span>未引用孤儿附件清单（${items.length} 项）</span>
          </label>
          <button type="button" class="jade-mg-btn-outline jade-mg-scan-assets-btn" ${this.assetsLoading ? 'disabled' : ''}>
            ${this.assetsLoading ? '扫描中…' : '扫描孤儿附件'}
          </button>
        </div>
        <div class="jade-mg-list">${listHtml}</div>
      </div>
    `
  }

  private renderFooter(): string {
    if (this.activeTab === 'import') {
      const importable = this.previewResp?.importable_count ?? 0
      const disabled = this.importLoading || this.previewLoading || !this.previewResp || importable <= 0
      return `
        <div class="jade-mg-footer">
          <span class="jade-mg-safety-note">🛡️ 严格排他新建 (PLAN-044) · 源目录纯只读</span>
          <button type="button" class="jade-mg-btn-primary jade-mg-import-btn" ${disabled ? 'disabled' : ''}>
            ${this.importLoading ? '正在安全导入…' : `执行安全导入 (${importable} 篇)`}
          </button>
        </div>
      `
    }
    if (this.activeTab === 'export') {
      const disabled = this.exportLoading || !this.outDir.trim()
      return `
        <div class="jade-mg-footer">
          <span class="jade-mg-safety-note">🛡️ 工作区全程纯只读零写盘 · 输出目录严格隔离</span>
          <button type="button" class="jade-mg-btn-primary jade-mg-export-btn" ${disabled ? 'disabled' : ''}>
            ${this.exportLoading ? '正在导出静态站…' : '导出离线静态站点'}
          </button>
        </div>
      `
    }
    const selCount = this.selectedOrphans.size
    const disabled = this.trashLoading || this.assetsLoading || selCount <= 0
    return `
      <div class="jade-mg-footer">
        <span class="jade-mg-safety-note">🛡️ 可逆归档至 .auto-jade/trash/assets/ · 严禁不可逆硬删</span>
        <button type="button" class="jade-mg-btn-primary jade-mg-trash-btn" ${disabled ? 'disabled' : ''}>
          ${this.trashLoading ? '正在安全归档…' : `安全移入回收站 (${selCount} 项)`}
        </button>
      </div>
    `
  }

  public render(host: HTMLElement): void {
    const bodyHtml =
      this.activeTab === 'import'
        ? this.renderTabImport()
        : this.activeTab === 'export'
          ? this.renderTabExport()
          : this.renderTabAssets()

    host.innerHTML = `
      <div class="jade-migrate-modal" role="dialog" aria-modal="true" aria-label="AutoMigrate 知识资产迁移、静态站导出与附件清理">
        <div class="jade-mg-header">
          <div class="jade-mg-header-left">
            <span class="jade-mg-brand-icon" aria-hidden="true">⇄</span>
            <h2 class="jade-mg-brand-title">AutoMigrate</h2>
            <span class="jade-mg-brand-sub">知识资产迁移、静态站导出与附件清理</span>
          </div>
          <button type="button" class="jade-migrate-close-btn" title="关闭 (Escape)">ESC</button>
        </div>

        <div class="jade-mg-tabs-wrap">
          <div class="jade-mg-tabs" role="tablist">
            <button type="button" role="tab" class="jade-mg-tab ${this.activeTab === 'import' ? 'is-active' : ''}" data-tab="import">Notion / Markdown 导入</button>
            <button type="button" role="tab" class="jade-mg-tab ${this.activeTab === 'export' ? 'is-active' : ''}" data-tab="export">离线静态 HTML 站导出</button>
            <button type="button" role="tab" class="jade-mg-tab ${this.activeTab === 'assets' ? 'is-active' : ''}" data-tab="assets">孤儿附件安全清理</button>
          </div>
        </div>

        <div class="jade-mg-body">${bodyHtml}</div>
        ${this.renderFooter()}
      </div>
    `

    this.bindEvents(host)
  }

  private bindEvents(host: HTMLElement): void {
    const closeBtn = host.querySelector('.jade-migrate-close-btn') as HTMLButtonElement | null
    if (closeBtn) {
      closeBtn.onclick = () => this.getStore()?.MigrateClose?.()
    }

    host.querySelectorAll<HTMLButtonElement>('.jade-mg-tab').forEach((btn) => {
      btn.onclick = () => {
        const t = btn.getAttribute('data-tab') as MigrateTab | null
        if (t === 'import' || t === 'export' || t === 'assets') {
          this.switchTab(t)
        }
      }
    })

    // Tab 1 bindings
    const srcInput = host.querySelector('.jade-mg-source-dir') as HTMLInputElement | null
    if (srcInput) {
      srcInput.oninput = () => {
        this.sourceDir = srcInput.value
      }
    }
    const subInput = host.querySelector('.jade-mg-target-subdir') as HTMLInputElement | null
    if (subInput) {
      subInput.oninput = () => {
        this.targetSubdir = subInput.value
      }
    }
    host.querySelectorAll<HTMLButtonElement>('.jade-mg-fmt-btn').forEach((btn) => {
      btn.onclick = () => {
        const f = btn.getAttribute('data-fmt')
        if (f === 'ad' || f === 'md') {
          this.targetFmt = f
          this.rerenderIfOpen()
        }
      }
    })
    const stripChk = host.querySelector('.jade-mg-strip-uuid') as HTMLInputElement | null
    if (stripChk) {
      stripChk.onchange = () => {
        this.stripNotionId = stripChk.checked
      }
    }
    const linkChk = host.querySelector('.jade-mg-convert-links') as HTMLInputElement | null
    if (linkChk) {
      linkChk.onchange = () => {
        this.convertLinks = linkChk.checked
      }
    }
    const prevBtn = host.querySelector('.jade-mg-preview-btn') as HTMLButtonElement | null
    if (prevBtn) {
      prevBtn.onclick = () => void this.runPreview()
    }
    const impBtn = host.querySelector('.jade-mg-import-btn') as HTMLButtonElement | null
    if (impBtn) {
      impBtn.onclick = () => void this.runImport()
    }
    host.querySelectorAll<HTMLButtonElement>('.jade-mg-doc-chip').forEach((btn) => {
      btn.onclick = () => {
        const p = btn.getAttribute('data-open-doc') || ''
        if (p) this.getApp()?.ActMigrateOpenDoc?.(p)
      }
    })

    // Tab 2 bindings
    const outInput = host.querySelector('.jade-mg-out-dir') as HTMLInputElement | null
    if (outInput) {
      outInput.oninput = () => {
        this.outDir = outInput.value
        const btn = host.querySelector('.jade-mg-export-btn') as HTMLButtonElement | null
        if (btn) btn.disabled = this.exportLoading || !this.outDir.trim()
      }
    }
    const titleInput = host.querySelector('.jade-mg-site-title') as HTMLInputElement | null
    if (titleInput) {
      titleInput.oninput = () => {
        this.siteTitle = titleInput.value
      }
    }
    host.querySelectorAll<HTMLButtonElement>('.jade-mg-theme-btn').forEach((btn) => {
      btn.onclick = () => {
        const th = btn.getAttribute('data-theme')
        if (th === 'dark' || th === 'light') {
          this.defaultTheme = th
          this.rerenderIfOpen()
        }
      }
    })
    const expBtn = host.querySelector('.jade-mg-export-btn') as HTMLButtonElement | null
    if (expBtn) {
      expBtn.onclick = () => void this.runExportSite()
    }

    // Tab 3 bindings
    const scanBtn = host.querySelector('.jade-mg-scan-assets-btn') as HTMLButtonElement | null
    if (scanBtn) {
      scanBtn.onclick = () => void this.scanOrphanAssets()
    }
    const selAll = host.querySelector('.jade-mg-orphan-select-all') as HTMLInputElement | null
    if (selAll) {
      selAll.onchange = () => {
        const items = this.assetsResp?.items ?? []
        if (selAll.checked) {
          this.selectedOrphans = new Set(items.map((it) => it.path))
        } else {
          this.selectedOrphans.clear()
        }
        this.rerenderIfOpen()
      }
    }
    host.querySelectorAll<HTMLInputElement>('.jade-mg-orphan-chk').forEach((chk) => {
      chk.onchange = () => {
        const p = chk.getAttribute('data-asset-path') || ''
        if (!p) return
        if (chk.checked) this.selectedOrphans.add(p)
        else this.selectedOrphans.delete(p)
        this.rerenderIfOpen()
      }
    })
    const trashBtn = host.querySelector('.jade-mg-trash-btn') as HTMLButtonElement | null
    if (trashBtn) {
      trashBtn.onclick = () => void this.trashSelectedOrphans()
    }

    // Click on backdrop outside modal closes cleanly
    const overlay = host.closest('.jade-migrate-overlay') as HTMLElement | null
    if (overlay && !(overlay as any).__mgBackdropBound) {
      ;(overlay as any).__mgBackdropBound = true
      overlay.addEventListener('mousedown', (ev) => {
        if (ev.target === overlay) {
          this.getStore()?.MigrateClose?.()
        }
      })
    }
  }
}

export function installAutoMigrateBridge(): void {
  const g = globalThis as any
  if (!g.__autoJadeMigrateEngine) {
    g.__autoJadeMigrateEngine = new AutoMigrateEngine()
  }
}
