// autocanvas-client.ts — PLAN-066 AutoCanvas Spatial Whiteboard (JSON Canvas 1.0) Client Engine.
//
// Consumes:
//   - GET  /api/canvas_list             (read-only scan of workspace *.canvas files)
//   - POST /api/canvas_read             (read .canvas + PLAN-044 expected_version + corrupt detection)
//   - POST /api/canvas_save             (mode="create" exclusive / mode="replace" versioned atomic save)
//   - GET  /api/link_index              (1-hop knowledge graph import into canvas)
//   - GET  /api/page_names              (workspace .md/.ad picker for file cards)
//   - POST /api/read_source             (fallback read-only preview for unopened file cards)
//   - POST /api/write_source_versioned  (mode="create" exclusive Card-to-Note .ad promotion)
//
// Invariants:
//   - Full JSON Canvas 1.0 fidelity: preserves unknown top-level, node-level, and edge-level fields.
//   - Corrupt JSON guard: displays amber warning banner and locks Save (zero silent overwrite).
//   - Live dirty-buffer preview: file cards read EditorStore.tabs in-memory body first.
//   - All rendered markdown/text/labels are HTML-escaped (strict XSS defense).

export type CanvasSide = 'top' | 'right' | 'bottom' | 'left'

export interface CanvasNode {
  id: string
  type: string
  x: number
  y: number
  width: number
  height: number
  color?: string
  text?: string
  file?: string
  subpath?: string
  label?: string
  url?: string
  background?: string
  backgroundStyle?: string
  [extra: string]: unknown
}

export interface CanvasEdge {
  id: string
  fromNode: string
  fromSide?: CanvasSide
  fromEnd?: string
  toNode: string
  toSide?: CanvasSide
  toEnd?: string
  color?: string
  label?: string
  [extra: string]: unknown
}

export interface CanvasDocument {
  nodes: CanvasNode[]
  edges: CanvasEdge[]
  [extra: string]: unknown
}

export interface CanvasListItem {
  path: string
  name: string
  size: number
  mtime: number
}

interface WorkspacePageName {
  path: string
  title: string
  ext?: string
  dtitle?: string
}

interface LinkIndexPage {
  path: string
  title?: string
  dtitle?: string
  links?: Array<{ target?: string; exists?: boolean; target_path?: string }>
}

const COLOR_MAP: Record<string, { hex: string; softDark: string; softLight: string; name: string }> = {
  '1': { hex: '#f43f5e', softDark: 'rgba(244,63,94,0.16)', softLight: 'rgba(244,63,94,0.10)', name: '红' },
  '2': { hex: '#f59e0b', softDark: 'rgba(245,158,11,0.16)', softLight: 'rgba(245,158,11,0.11)', name: '橙' },
  '3': { hex: '#eab308', softDark: 'rgba(234,179,8,0.16)', softLight: 'rgba(234,179,8,0.11)', name: '黄' },
  '4': { hex: '#10b981', softDark: 'rgba(16,185,129,0.16)', softLight: 'rgba(16,185,129,0.11)', name: '绿' },
  '5': { hex: '#06b6d4', softDark: 'rgba(6,182,212,0.16)', softLight: 'rgba(6,182,212,0.11)', name: '青' },
  '6': { hex: '#8b5cf6', softDark: 'rgba(139,92,246,0.18)', softLight: 'rgba(139,92,246,0.11)', name: '紫' },
}

const DEFAULT_ACCENT = '#6366f1'
const STYLE_ID = 'jade-autocanvas-styles'
const MIN_ZOOM = 0.25
const MAX_ZOOM = 2.5

function escapeHtml(s: string): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function safeFiniteNum(v: unknown, fallback: number): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v)
    if (Number.isFinite(n)) return n
  }
  return fallback
}

function safeCoord(v: unknown, fallback = 40): number {
  const n = safeFiniteNum(v, fallback)
  return Math.max(-100000, Math.min(100000, n))
}

function safeDim(v: unknown, fallback = 240, min = 60): number {
  const n = safeFiniteNum(v, fallback)
  return Math.max(min, Math.min(20000, n))
}

function sanitizeCanvasNode(raw: unknown, idx: number): CanvasNode | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const obj = raw as Record<string, unknown>
  return {
    ...obj,
    id: typeof obj.id === 'string' && obj.id.length > 0 ? obj.id : `node-${idx}`,
    type: typeof obj.type === 'string' && obj.type.length > 0 ? obj.type : 'text',
    x: safeCoord(obj.x, 40 + (idx % 6) * 40),
    y: safeCoord(obj.y, 40 + (idx % 6) * 40),
    width: safeDim(obj.width, 260, 80),
    height: safeDim(obj.height, 150, 60),
  }
}

function sanitizeCanvasEdge(raw: unknown, idx: number): CanvasEdge | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const obj = raw as Record<string, unknown>
  if (typeof obj.fromNode !== 'string' || typeof obj.toNode !== 'string') return null
  const validSides: CanvasSide[] = ['top', 'right', 'bottom', 'left']
  const out: CanvasEdge = {
    ...obj,
    id: typeof obj.id === 'string' && obj.id.length > 0 ? obj.id : `edge-${idx}`,
    fromNode: obj.fromNode,
    toNode: obj.toNode,
  }
  if (typeof obj.fromSide === 'string' && validSides.includes(obj.fromSide as CanvasSide)) {
    out.fromSide = obj.fromSide as CanvasSide
  } else {
    delete out.fromSide
  }
  if (typeof obj.toSide === 'string' && validSides.includes(obj.toSide as CanvasSide)) {
    out.toSide = obj.toSide as CanvasSide
  } else {
    delete out.toSide
  }
  return out
}

function validateAdNoteRelPath(rawFilename: string): { ok: true; path: string } | { ok: false; error: string } {
  const raw = String(rawFilename ?? '')
  if (/[\x00-\x1f\x7f]/.test(raw) || raw.includes('\\')) {
    return { ok: false, error: '文件名不允许包含反斜杠或控制字符' }
  }
  let fname = raw.trim()
  if (!fname) return { ok: false, error: '请输入目标笔记文件名' }
  if (fname.startsWith('/') || fname.endsWith('/') || fname.includes(':') || /[*?"<>|]/.test(fname)) {
    return { ok: false, error: '文件名不允许包含绝对路径、盘符或非法字符' }
  }
  if (!fname.toLowerCase().endsWith('.ad')) {
    fname = fname.replace(/\.md$/i, '') + '.ad'
  }
  const segs = fname.split('/')
  for (const seg of segs) {
    if (!seg || seg === '.' || seg === '..' || seg.startsWith('.')) {
      return { ok: false, error: '路径不允许包含空段、穿越段或隐藏点目录/点文件（如 .auto-jade / .hidden.ad）' }
    }
  }
  const last = segs[segs.length - 1]
  const stem = last.slice(0, -3)
  if (!stem || stem.startsWith('.')) {
    return { ok: false, error: '目标 .ad 笔记文件名必须包含非空主名且不能以点开头' }
  }
  return { ok: true, path: fname }
}

function resolveColorHex(c?: string): string {
  if (!c) return DEFAULT_ACCENT
  const trimmed = String(c).trim()
  if (COLOR_MAP[trimmed]) return COLOR_MAP[trimmed].hex
  if (/^#[0-9a-fA-F]{3,8}$/.test(trimmed)) return trimmed
  return DEFAULT_ACCENT
}

function stripFrontmatter(raw: string): string {
  let s = raw.replace(/^\uFEFF/, '')
  if (s.startsWith('---\r\n') || s.startsWith('---\n')) {
    const idx = s.indexOf('\n---', 3)
    if (idx >= 0) {
      const end = s.indexOf('\n', idx + 4)
      s = end >= 0 ? s.slice(end + 1) : ''
    }
  }
  return s.trim()
}

function renderInlineSafe(line: string): string {
  let h = escapeHtml(line)
  h = h.replace(/`([^`]+)`/g, '<code class="jc-code">$1</code>')
  h = h.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  h = h.replace(/\*([^*]+)\*/g, '<em>$1</em>')
  h = h.replace(/\[\[([^\]]+)\]\]/g, '<span class="jc-wikilink">[[$1]]</span>')
  return h
}

function renderCardMarkdown(raw: string, maxLines = 8): string {
  const lines = String(raw ?? '').replace(/\r\n/g, '\n').split('\n')
  const out: string[] = []
  let shown = 0
  let inList = false
  for (const rawLine of lines) {
    if (shown >= maxLines) break
    const line = rawLine.trim()
    if (!line) {
      if (inList) {
        out.push('</ul>')
        inList = false
      }
      continue
    }
    const hMatch = /^(#{1,3})\s+(.+)$/.exec(line)
    if (hMatch) {
      if (inList) {
        out.push('</ul>')
        inList = false
      }
      const lvl = hMatch[1].length
      out.push(`<div class="jc-md-h${lvl}">${renderInlineSafe(hMatch[2])}</div>`)
      shown++
      continue
    }
    const liMatch = /^[-*•]\s+(.+)$/.exec(line)
    if (liMatch) {
      if (!inList) {
        out.push('<ul class="jc-md-list">')
        inList = true
      }
      out.push(`<li>${renderInlineSafe(liMatch[1])}</li>`)
      shown++
      continue
    }
    if (inList) {
      out.push('</ul>')
      inList = false
    }
    out.push(`<p class="jc-md-p">${renderInlineSafe(line)}</p>`)
    shown++
  }
  if (inList) out.push('</ul>')
  if (out.length === 0) {
    return '<p class="jc-md-empty">双击输入思考内容…</p>'
  }
  return out.join('')
}

function makeId(prefix: string): string {
  const rand = Math.random().toString(16).slice(2, 10)
  return `${prefix}-${Date.now().toString(36)}-${rand}`
}

function cloneDoc(doc: CanvasDocument): CanvasDocument {
  return JSON.parse(JSON.stringify(doc)) as CanvasDocument
}

function sanitizeNoteStem(raw: string): string {
  const firstLine = String(raw || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.replace(/^#+\s*/, '').replace(/^[-*•]\s*/, '').trim())
    .find((l) => l.length > 0) || '新思考笔记'
  const cleaned = firstLine
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48)
  return cleaned || '新思考笔记'
}

function parseEnvelope(raw: string): [string, string, string, string] {
  const out: string[] = []
  let rest = String(raw ?? '')
  for (let i = 0; i < 3; i++) {
    const idx = rest.indexOf('\n')
    if (idx < 0) {
      out.push(rest)
      rest = ''
    } else {
      out.push(rest.slice(0, idx))
      rest = rest.slice(idx + 1)
    }
  }
  out.push(rest)
  return [out[0] ?? '', out[1] ?? '', out[2] ?? '', out[3] ?? '']
}

function ensureStyles(): void {
  if (typeof document === 'undefined') return
  if (document.getElementById(STYLE_ID)) return
  const st = document.createElement('style')
  st.id = STYLE_ID
  st.textContent = `
.jade-canvas-root {
  position: relative;
  display: flex;
  flex-direction: column;
  flex: 1 1 0%;
  min-height: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
  user-select: none;
  font-size: 13px;
  --jc-bg: #f4f6fb;
  --jc-dot: rgba(100, 116, 139, 0.25);
  --jc-bar-bg: rgba(255, 255, 255, 0.92);
  --jc-bar-border: rgba(148, 163, 184, 0.32);
  --jc-bar-shadow: 0 8px 28px rgba(15, 23, 42, 0.10);
  --jc-card-bg: #ffffff;
  --jc-card-border: rgba(148, 163, 184, 0.38);
  --jc-card-shadow: 0 4px 18px rgba(15, 23, 42, 0.08);
  --jc-text: #0f172a;
  --jc-muted: #64748b;
  --jc-subtle: #94a3b8;
  --jc-hover: rgba(15, 23, 42, 0.06);
  --jc-group-bg: rgba(99, 102, 241, 0.07);
  --jc-group-border: rgba(99, 102, 241, 0.34);
  --jc-group-tab-bg: rgba(238, 242, 255, 0.96);
  --jc-group-tab-fg: #3730a3;
  --jc-edge-stroke: #64748b;
  --jc-edge-pill-bg: #ffffff;
  --jc-edge-pill-border: rgba(148, 163, 184, 0.45);
  --jc-edge-pill-fg: #334155;
  --jc-minimap-bg: rgba(255, 255, 255, 0.94);
  --jc-modal-bg: #ffffff;
  --jc-input-bg: #f8fafc;
  --jc-accent: #4f46e5;
  --jc-accent-pill-bg: linear-gradient(135deg, #4f46e5, #6366f1);
  --jc-accent-pill-fg: #ffffff;
  --jc-accent-pill-border: rgba(79, 70, 229, 0.45);
  --jc-warn-bg: #fffbeb;
  --jc-warn-border: #f59e0b;
  --jc-warn-fg: #92400e;
  --jc-minibar-bg: #ffffff;
  --jc-minibar-border: rgba(148, 163, 184, 0.42);
  --jc-mm-card-fill: rgba(255, 255, 255, 0.92);
  --jc-mm-card-stroke: rgba(100, 116, 139, 0.45);
  background-color: var(--jc-bg);
  color: var(--jc-text);
}
.dark .jade-canvas-root {
  --jc-bg: #0c0f18;
  --jc-dot: rgba(148, 163, 184, 0.22);
  --jc-bar-bg: rgba(22, 26, 40, 0.88);
  --jc-bar-border: rgba(148, 163, 184, 0.20);
  --jc-bar-shadow: 0 10px 32px rgba(0, 0, 0, 0.48);
  --jc-card-bg: #151926;
  --jc-card-border: rgba(148, 163, 184, 0.22);
  --jc-card-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
  --jc-text: #f1f5f9;
  --jc-muted: #94a3b8;
  --jc-subtle: #64748b;
  --jc-hover: rgba(255, 255, 255, 0.08);
  --jc-group-bg: rgba(56, 62, 118, 0.20);
  --jc-group-border: rgba(129, 140, 248, 0.36);
  --jc-group-tab-bg: rgba(34, 38, 66, 0.94);
  --jc-group-tab-fg: #c7d2fe;
  --jc-edge-stroke: #8b95b3;
  --jc-edge-pill-bg: #181d2e;
  --jc-edge-pill-border: rgba(148, 163, 184, 0.30);
  --jc-edge-pill-fg: #cbd5e1;
  --jc-minimap-bg: rgba(20, 24, 38, 0.92);
  --jc-modal-bg: #171b2a;
  --jc-input-bg: #0f1320;
  --jc-accent: #818cf8;
  --jc-accent-pill-bg: linear-gradient(135deg, rgba(79, 70, 229, 0.42), rgba(99, 102, 241, 0.32));
  --jc-accent-pill-fg: #e0e7ff;
  --jc-accent-pill-border: rgba(129, 140, 248, 0.50);
  --jc-warn-bg: rgba(120, 53, 15, 0.32);
  --jc-warn-border: rgba(245, 158, 11, 0.65);
  --jc-warn-fg: #fde68a;
  --jc-minibar-bg: #1b2033;
  --jc-minibar-border: rgba(148, 163, 184, 0.28);
  --jc-mm-card-fill: rgba(30, 41, 59, 0.78);
  --jc-mm-card-stroke: rgba(148, 163, 184, 0.45);
}

.jade-canvas-toolbar {
  position: absolute;
  top: 14px;
  left: 16px;
  right: 16px;
  z-index: 25;
  display: flex;
  align-items: center;
  gap: 8px;
  pointer-events: none;
  flex-wrap: wrap;
}
.jade-canvas-toolbar-pill {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border-radius: 12px;
  background: var(--jc-bar-bg);
  border: 1px solid var(--jc-bar-border);
  box-shadow: var(--jc-bar-shadow);
  backdrop-filter: blur(12px);
  max-width: 100%;
  flex-wrap: wrap;
}
.jade-canvas-file-wrap {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 8px;
  border-radius: 8px;
  border: 1px solid var(--jc-bar-border);
  background: var(--jc-hover);
}
.jade-canvas-status-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  flex-shrink: 0;
  background: #10b981;
  box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.22);
}
.jade-canvas-status-dot.is-dirty {
  background: #f59e0b;
  box-shadow: 0 0 0 2px rgba(245, 158, 11, 0.28);
}
.jade-canvas-status-dot.is-corrupt {
  background: #f43f5e;
  box-shadow: 0 0 0 2px rgba(244, 63, 94, 0.28);
}
.jade-canvas-select {
  background: transparent;
  color: var(--jc-text);
  border: none;
  outline: none;
  font-size: 12.5px;
  font-weight: 500;
  max-width: 185px;
  cursor: pointer;
}
.jade-canvas-select option {
  background: var(--jc-modal-bg);
  color: var(--jc-text);
}
.jc-sep {
  width: 1px;
  height: 18px;
  background: var(--jc-bar-border);
  margin: 0 2px;
}
.jc-tb-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 28px;
  padding: 0 9px;
  border-radius: 7px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--jc-text);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: background 120ms ease, border-color 120ms ease, opacity 120ms ease;
  white-space: nowrap;
}
.jc-tb-btn:hover:not(:disabled) {
  background: var(--jc-hover);
  border-color: var(--jc-bar-border);
}
.jc-tb-btn:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}
.jade-canvas-import-graph {
  background: var(--jc-accent-pill-bg);
  color: var(--jc-accent-pill-fg);
  border: 1px solid var(--jc-accent-pill-border);
  padding: 0 11px;
}
.jade-canvas-import-graph:hover:not(:disabled) {
  filter: brightness(1.08);
  background: var(--jc-accent-pill-bg);
  border-color: var(--jc-accent-pill-border);
}
.jade-canvas-zoom-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 48px;
  height: 26px;
  padding: 0 8px;
  border-radius: 7px;
  border: 1px solid var(--jc-bar-border);
  background: var(--jc-hover);
  color: var(--jc-text);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}
.jade-canvas-save-btn.is-dirty {
  background: rgba(245, 158, 11, 0.16);
  border-color: rgba(245, 158, 11, 0.45);
  color: #f59e0b;
}
.jade-canvas-save-btn.is-clean {
  color: #10b981;
}

.jade-canvas-corrupt-banner {
  position: absolute;
  top: 66px;
  left: 16px;
  right: 16px;
  z-index: 26;
  max-width: 680px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 14px;
  border-radius: 10px;
  background: var(--jc-warn-bg);
  border: 1px solid var(--jc-warn-border);
  color: var(--jc-warn-fg);
  box-shadow: var(--jc-bar-shadow);
  font-size: 12.5px;
}
.jade-canvas-toast {
  position: absolute;
  top: 66px;
  right: 20px;
  z-index: 28;
  padding: 7px 12px;
  border-radius: 9px;
  background: var(--jc-bar-bg);
  border: 1px solid var(--jc-bar-border);
  color: var(--jc-text);
  box-shadow: var(--jc-bar-shadow);
  font-size: 12px;
  backdrop-filter: blur(10px);
}
.jade-canvas-toast.is-error {
  border-color: rgba(244, 63, 94, 0.6);
  color: #f43f5e;
}
.jade-canvas-toast.is-ok {
  border-color: rgba(16, 185, 129, 0.55);
  color: #10b981;
}

.jade-canvas-stage {
  position: relative;
  flex: 1 1 0%;
  width: 100%;
  height: 100%;
  overflow: hidden;
  cursor: grab;
  background-image: radial-gradient(var(--jc-dot) 1.25px, transparent 1.25px);
}
.jade-canvas-stage.is-panning {
  cursor: grabbing;
}
.jade-canvas-world {
  position: absolute;
  left: 0;
  top: 0;
  width: 0;
  height: 0;
  transform-origin: 0 0;
}
.jade-canvas-edges-svg {
  position: absolute;
  left: 0;
  top: 0;
  width: 1px;
  height: 1px;
  overflow: visible;
  z-index: 2;
  pointer-events: none;
}
.jade-canvas-edge-hit {
  fill: none;
  stroke: transparent;
  stroke-width: 16;
  pointer-events: stroke;
  cursor: pointer;
}
.jade-canvas-edge-path {
  fill: none;
  stroke-width: 2;
  pointer-events: none;
  transition: stroke-width 100ms ease;
}
.jade-canvas-edge-group.is-selected .jade-canvas-edge-path {
  stroke-width: 2.8;
}
.jade-canvas-edge-labels {
  position: absolute;
  left: 0;
  top: 0;
  z-index: 4;
  pointer-events: none;
}
.jade-canvas-edge-label {
  position: absolute;
  transform: translate(-50%, -50%);
  pointer-events: auto;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 500;
  background: var(--jc-edge-pill-bg);
  border: 1px solid var(--jc-edge-pill-border);
  color: var(--jc-edge-pill-fg);
  cursor: pointer;
  white-space: nowrap;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.16);
}
.jade-canvas-edge-label.is-selected {
  border-color: var(--jc-accent);
  color: var(--jc-accent);
  box-shadow: 0 0 0 2px rgba(99, 102, 241, 0.25);
}

.jade-canvas-node {
  position: absolute;
  box-sizing: border-box;
  border-radius: 10px;
  transition: box-shadow 120ms ease;
}
.jade-canvas-group {
  z-index: 1;
  background: var(--jc-group-bg);
  border: 1.5px solid var(--jc-group-border);
  border-radius: 12px;
  cursor: move;
}
.jade-canvas-group.is-selected {
  border-color: var(--jc-accent);
  box-shadow: 0 0 0 2px rgba(99, 102, 241, 0.25);
}
.jade-canvas-group-tab {
  position: absolute;
  top: -27px;
  left: -1.5px;
  height: 27px;
  padding: 0 13px;
  display: inline-flex;
  align-items: center;
  border-radius: 8px 8px 0 0;
  background: var(--jc-group-tab-bg);
  border: 1.5px solid var(--jc-group-border);
  border-bottom: none;
  color: var(--jc-group-tab-fg);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.01em;
  cursor: move;
}
.jade-canvas-group-input {
  background: var(--jc-input-bg);
  color: var(--jc-text);
  border: 1px solid var(--jc-accent);
  border-radius: 4px;
  padding: 1px 6px;
  font-size: 12px;
  outline: none;
  width: 140px;
}

.jade-canvas-card {
  z-index: 3;
  display: flex;
  flex-direction: column;
  background: var(--jc-card-bg);
  border: 1px solid var(--jc-card-border);
  box-shadow: var(--jc-card-shadow);
  overflow: visible;
  cursor: grab;
}
.jade-canvas-card:active {
  cursor: grabbing;
}
.jade-canvas-card.is-selected {
  z-index: 5;
  border-color: var(--jc-accent);
  box-shadow: 0 0 0 2px rgba(99, 102, 241, 0.32), var(--jc-card-shadow);
}
.jade-canvas-card-clip {
  display: flex;
  flex-direction: column;
  flex: 1 1 0%;
  min-height: 0;
  border-radius: 9px;
  overflow: hidden;
}
.jade-canvas-accent-bar {
  height: 4px;
  width: 100%;
  flex-shrink: 0;
}
.jade-canvas-file-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 12px 4px 12px;
}
.jade-canvas-file-title-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.jade-canvas-file-title {
  font-size: 14px;
  font-weight: 650;
  color: var(--jc-text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.jade-canvas-jump-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--jc-muted);
  cursor: pointer;
  flex-shrink: 0;
  font-size: 13px;
}
.jade-canvas-jump-btn:hover {
  background: var(--jc-hover);
  border-color: var(--jc-bar-border);
  color: var(--jc-text);
}
.jade-canvas-live-sync {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 0 12px 4px 28px;
  font-size: 11px;
  font-weight: 500;
  color: #10b981;
}
.jade-canvas-live-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: #10b981;
}
.jade-canvas-card-body {
  flex: 1 1 0%;
  min-height: 0;
  padding: 10px 13px 12px 13px;
  overflow: hidden;
  line-height: 1.55;
  color: var(--jc-text);
}
.jade-canvas-file .jade-canvas-card-body {
  padding-top: 4px;
  color: var(--jc-muted);
}
.jc-md-h1 { font-size: 14.5px; font-weight: 700; margin: 0 0 6px 0; color: var(--jc-text); }
.jc-md-h2 { font-size: 13.5px; font-weight: 650; margin: 0 0 5px 0; color: var(--jc-text); }
.jc-md-h3 { font-size: 12.5px; font-weight: 600; margin: 0 0 4px 0; color: var(--jc-text); }
.jc-md-p { margin: 0 0 5px 0; font-size: 12.5px; word-break: break-word; }
.jc-md-list { list-style-type: disc; margin: 2px 0 4px 0; padding-left: 17px; font-size: 12.5px; }
.jc-md-list li { display: list-item; margin-bottom: 3px; word-break: break-word; }
.jc-md-empty { margin: 0; font-size: 12px; color: var(--jc-subtle); font-style: italic; }
.jc-code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11.5px;
  padding: 1px 4px;
  border-radius: 4px;
  background: var(--jc-hover);
}
.jc-wikilink {
  color: var(--jc-accent);
  font-weight: 500;
}

.jade-canvas-inline-editor {
  width: 100%;
  height: 100%;
  min-height: 90px;
  resize: none;
  border: none;
  outline: none;
  background: var(--jc-input-bg);
  color: var(--jc-text);
  padding: 8px 10px;
  font-family: inherit;
  font-size: 12.5px;
  line-height: 1.55;
  border-radius: 6px;
  user-select: text;
}

.jade-canvas-port {
  position: absolute;
  width: 12px;
  height: 12px;
  border-radius: 999px;
  background: var(--jc-accent);
  border: 2px solid var(--jc-card-bg);
  opacity: 0;
  transition: opacity 120ms ease, transform 120ms ease;
  cursor: crosshair;
  z-index: 8;
}
.jade-canvas-node:hover .jade-canvas-port,
.jade-canvas-node.is-selected .jade-canvas-port,
.jade-canvas-stage.is-connecting .jade-canvas-port {
  opacity: 0.92;
}
.jade-canvas-port:hover {
  transform: scale(1.25);
  opacity: 1 !important;
}
.jade-canvas-port[data-side="top"] { top: -6px; left: calc(50% - 6px); }
.jade-canvas-port[data-side="right"] { right: -6px; top: calc(50% - 6px); }
.jade-canvas-port[data-side="bottom"] { bottom: -6px; left: calc(50% - 6px); }
.jade-canvas-port[data-side="left"] { left: -6px; top: calc(50% - 6px); }

.jade-canvas-resize-se {
  position: absolute;
  right: -4px;
  bottom: -4px;
  width: 12px;
  height: 12px;
  border-radius: 3px;
  background: var(--jc-accent);
  border: 2px solid var(--jc-card-bg);
  cursor: nwse-resize;
  opacity: 0;
  z-index: 9;
}
.jade-canvas-node.is-selected .jade-canvas-resize-se,
.jade-canvas-node:hover .jade-canvas-resize-se {
  opacity: 0.95;
}

.jade-canvas-node-minibar {
  position: absolute;
  top: -40px;
  left: 50%;
  transform: translateX(-50%);
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 4px 6px;
  border-radius: 9px;
  background: var(--jc-minibar-bg);
  border: 1px solid var(--jc-minibar-border);
  box-shadow: var(--jc-bar-shadow);
  white-space: nowrap;
  z-index: 15;
}
.jc-mb-btn {
  height: 24px;
  padding: 0 8px;
  border-radius: 6px;
  border: none;
  background: transparent;
  color: var(--jc-text);
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
}
.jc-mb-btn:hover {
  background: var(--jc-hover);
}
.jc-mb-btn.is-danger:hover {
  color: #f43f5e;
  background: rgba(244, 63, 94, 0.12);
}
.jc-mb-sep {
  width: 1px;
  height: 14px;
  background: var(--jc-bar-border);
  margin: 0 2px;
}
.jade-canvas-color-pop {
  position: absolute;
  top: -36px;
  left: 50%;
  transform: translateX(-50%);
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 8px;
  border-radius: 999px;
  background: var(--jc-minibar-bg);
  border: 1px solid var(--jc-minibar-border);
  box-shadow: var(--jc-bar-shadow);
  z-index: 20;
}
.jc-swatch {
  width: 16px;
  height: 16px;
  border-radius: 999px;
  border: 2px solid transparent;
  cursor: pointer;
}
.jc-swatch.is-active {
  border-color: var(--jc-text);
  transform: scale(1.12);
}

.jade-canvas-edge-bar {
  position: absolute;
  bottom: 18px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 25;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 12px;
  border-radius: 11px;
  background: var(--jc-bar-bg);
  border: 1px solid var(--jc-bar-border);
  box-shadow: var(--jc-bar-shadow);
  backdrop-filter: blur(10px);
}
.jade-canvas-edge-input {
  width: 150px;
  height: 26px;
  padding: 0 8px;
  border-radius: 6px;
  border: 1px solid var(--jc-bar-border);
  background: var(--jc-input-bg);
  color: var(--jc-text);
  font-size: 12px;
  outline: none;
  user-select: text;
}

.jade-canvas-minimap-box {
  position: absolute;
  right: 18px;
  bottom: 18px;
  z-index: 24;
  width: 184px;
  border-radius: 12px;
  background: var(--jc-minimap-bg);
  border: 1px solid var(--jc-bar-border);
  box-shadow: var(--jc-bar-shadow);
  backdrop-filter: blur(12px);
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.jade-canvas-minimap-svg {
  width: 184px;
  height: 98px;
  display: block;
  cursor: pointer;
  border-bottom: 1px solid var(--jc-bar-border);
}
.jade-canvas-minimap-ctrl {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 5px 8px;
  gap: 4px;
  font-size: 11.5px;
}
.jc-mm-btn {
  height: 22px;
  min-width: 24px;
  padding: 0 6px;
  border-radius: 5px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--jc-text);
  font-size: 12px;
  cursor: pointer;
}
.jc-mm-btn:hover {
  background: var(--jc-hover);
  border-color: var(--jc-bar-border);
}

.jade-canvas-modal-backdrop {
  position: absolute;
  inset: 0;
  z-index: 35;
  background: rgba(15, 23, 42, 0.42);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}
.jade-canvas-modal {
  width: 100%;
  max-width: 420px;
  border-radius: 12px;
  background: var(--jc-modal-bg);
  border: 1px solid var(--jc-bar-border);
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.35);
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  color: var(--jc-text);
}
.jade-canvas-modal-title {
  font-size: 14px;
  font-weight: 650;
}
.jade-canvas-modal-input {
  width: 100%;
  height: 34px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid var(--jc-bar-border);
  background: var(--jc-input-bg);
  color: var(--jc-text);
  font-size: 13px;
  outline: none;
  user-select: text;
}
.jade-canvas-modal-input:focus {
  border-color: var(--jc-accent);
}
.jade-canvas-modal-list {
  max-height: 220px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.jade-canvas-picker-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 7px 10px;
  border-radius: 7px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--jc-text);
  font-size: 12.5px;
  text-align: left;
  cursor: pointer;
}
.jade-canvas-picker-item:hover {
  background: var(--jc-hover);
  border-color: var(--jc-bar-border);
}
.jade-canvas-modal-err {
  font-size: 12px;
  color: #f43f5e;
  padding: 6px 9px;
  border-radius: 7px;
  background: rgba(244, 63, 94, 0.12);
  border: 1px solid rgba(244, 63, 94, 0.35);
}
.jade-canvas-modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 4px;
}
.jc-btn-primary {
  height: 30px;
  padding: 0 14px;
  border-radius: 7px;
  border: none;
  background: #4f46e5;
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
}
.jc-btn-primary:hover {
  background: #4338ca;
}
.jc-btn-ghost {
  height: 30px;
  padding: 0 12px;
  border-radius: 7px;
  border: 1px solid var(--jc-bar-border);
  background: transparent;
  color: var(--jc-text);
  font-size: 12.5px;
  cursor: pointer;
}
.jc-btn-ghost:hover {
  background: var(--jc-hover);
}
.jade-canvas-empty-hint {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  pointer-events: none;
  color: var(--jc-muted);
}
.jade-canvas-empty-card {
  pointer-events: auto;
  padding: 20px 26px;
  border-radius: 14px;
  background: var(--jc-bar-bg);
  border: 1px solid var(--jc-bar-border);
  box-shadow: var(--jc-bar-shadow);
  text-align: center;
  max-width: 380px;
}
`
  document.head.appendChild(st)
}

async function apiGet(url: string): Promise<any> {
  const res = await fetch(url, { method: 'GET' })
  const txt = await res.text()
  try {
    const first = JSON.parse(txt)
    if (typeof first === 'string') {
      try {
        return JSON.parse(first)
      } catch {
        return first
      }
    }
    return first
  } catch {
    return txt
  }
}

async function apiPost(url: string, body: Record<string, unknown>): Promise<any> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const txt = await res.text()
  try {
    const first = JSON.parse(txt)
    if (typeof first === 'string') {
      try {
        return JSON.parse(first)
      } catch {
        return first
      }
    }
    return first
  } catch {
    return txt
  }
}

async function apiPostText(url: string, body: Record<string, unknown>): Promise<string> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const txt = await res.text()
  try {
    const first = JSON.parse(txt)
    return typeof first === 'string' ? first : txt
  } catch {
    return txt
  }
}

function getSidePoint(node: CanvasNode, side: CanvasSide): { x: number; y: number } {
  const nx = safeCoord(node.x, 0)
  const ny = safeCoord(node.y, 0)
  const nw = safeDim(node.width, 260, 80)
  const nh = safeDim(node.height, 150, 60)
  if (side === 'top') return { x: nx + nw / 2, y: ny }
  if (side === 'right') return { x: nx + nw, y: ny + nh / 2 }
  if (side === 'bottom') return { x: nx + nw / 2, y: ny + nh }
  return { x: nx, y: ny + nh / 2 }
}

function autoBestSides(from: CanvasNode, to: CanvasNode): { fromSide: CanvasSide; toSide: CanvasSide } {
  const fx = safeCoord(from.x, 0)
  const fy = safeCoord(from.y, 0)
  const fw = safeDim(from.width, 260, 80)
  const fh = safeDim(from.height, 150, 60)
  const tx = safeCoord(to.x, 0)
  const ty = safeCoord(to.y, 0)
  const tw = safeDim(to.width, 260, 80)
  const th = safeDim(to.height, 150, 60)
  const fc = { x: fx + fw / 2, y: fy + fh / 2 }
  const tc = { x: tx + tw / 2, y: ty + th / 2 }
  const dx = tc.x - fc.x
  const dy = tc.y - fc.y
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0 ? { fromSide: 'right', toSide: 'left' } : { fromSide: 'left', toSide: 'right' }
  }
  return dy >= 0 ? { fromSide: 'bottom', toSide: 'top' } : { fromSide: 'top', toSide: 'bottom' }
}

function bezierControlOffset(side: CanvasSide, dist: number): { dx: number; dy: number } {
  const k = Math.max(48, Math.min(180, dist * 0.42))
  if (side === 'right') return { dx: k, dy: 0 }
  if (side === 'left') return { dx: -k, dy: 0 }
  if (side === 'bottom') return { dx: 0, dy: k }
  return { dx: 0, dy: -k }
}

function computeBezier(
  p1: { x: number; y: number },
  s1: CanvasSide,
  p2: { x: number; y: number },
  s2: CanvasSide,
): { d: string; midX: number; midY: number } {
  const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y)
  const o1 = bezierControlOffset(s1, dist)
  const o2 = bezierControlOffset(s2, dist)
  const c1x = p1.x + o1.dx
  const c1y = p1.y + o1.dy
  const c2x = p2.x + o2.dx
  const c2y = p2.y + o2.dy
  const midX = 0.125 * p1.x + 0.375 * c1x + 0.375 * c2x + 0.125 * p2.x
  const midY = 0.125 * p1.y + 0.375 * c1y + 0.375 * c2y + 0.125 * p2.y
  return {
    d: `M ${p1.x} ${p1.y} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p2.x} ${p2.y}`,
    midX,
    midY,
  }
}

class AutoCanvasController {
  private host: HTMLElement | null = null
  private items: CanvasListItem[] = []
  private currentPath = ''
  private expectedVersion = ''
  private doc: CanvasDocument = { nodes: [], edges: [] }
  private dirty = false
  private corrupt = false
  private corruptError = ''
  private zoom = 1
  private panX = 120
  private panY = 96
  private selectedNodeId = ''
  private selectedEdgeId = ''
  private editingNodeId = ''
  private colorPopoverNodeId = ''
  private undoStack: CanvasDocument[] = []
  private redoStack: CanvasDocument[] = []
  private filePreviewCache = new Map<string, string>()
  private modal: null | 'new' | 'save-new' | 'pick-file' | 'promote' = null
  private modalError = ''
  private modalInput = ''
  private modalPages: WorkspacePageName[] = []
  private toastMsg = ''
  private toastKind: 'info' | 'ok' | 'error' = 'info'
  private toastTimer: ReturnType<typeof setTimeout> | null = null
  private initialized = false
  private connecting: null | {
    fromNode: string
    fromSide: CanvasSide
    curX: number
    curY: number
  } = null

  private getStore(): any {
    return (globalThis as any).__autoJadeStore
  }

  private getApp(): any {
    return (globalThis as any).__autoJadeApp
  }

  private isOpen(): boolean {
    const st = this.getStore()
    return Boolean(st?.canvas_open?.value ?? st?.canvas_open)
  }

  private showToast(msg: string, kind: 'info' | 'ok' | 'error' = 'info'): void {
    this.toastMsg = msg
    this.toastKind = kind
    if (this.toastTimer) clearTimeout(this.toastTimer)
    this.toastTimer = setTimeout(() => {
      this.toastMsg = ''
      this.render()
    }, 3200)
    this.render()
  }

  private pushUndoSnapshot(): void {
    this.undoStack.push(cloneDoc(this.doc))
    if (this.undoStack.length > 60) this.undoStack.shift()
    this.redoStack = []
    this.dirty = true
  }

  private findLiveTab(relPath: string): { body: string; dirty: boolean } | null {
    const st = this.getStore()
    const tabs: any[] = st?.tabs?.value ?? st?.tabs ?? []
    const norm = String(relPath || '').replace(/\\/g, '/')
    for (const t of tabs) {
      const tp = String(t?.path ?? '').replace(/\\/g, '/')
      if (tp === norm) {
        return {
          body: String(t?.body ?? ''),
          dirty: Boolean(t?.dirty),
        }
      }
    }
    return null
  }

  private async ensureFilePreviews(): Promise<void> {
    let changed = false
    for (const node of this.doc.nodes) {
      if (node.type === 'file' && node.file) {
        if (this.findLiveTab(node.file)) continue
        if (!this.filePreviewCache.has(node.file)) {
          try {
            const raw = await apiPostText('/api/read_source', { path: node.file })
            this.filePreviewCache.set(node.file, raw)
            changed = true
          } catch {
            this.filePreviewCache.set(node.file, '')
          }
        }
      }
    }
    if (changed) this.render()
  }

  public async refresh(forceReload = false): Promise<void> {
    if (!this.isOpen()) return
    ensureStyles()
    const host = document.querySelector('.jade-canvas-host') as HTMLElement | null
    if (!host) return
    this.host = host

    try {
      const res = await apiGet('/api/canvas_list')
      if (res && res.ok && Array.isArray(res.items)) {
        this.items = res.items
      }
    } catch {
      // keep existing items on transient error
    }

    if (!this.initialized || forceReload || (this.currentPath === '' && this.items.length > 0)) {
      this.initialized = true
      if (this.currentPath && this.items.some((i) => i.path === this.currentPath)) {
        await this.loadCanvas(this.currentPath, false)
      } else if (this.items.length > 0) {
        await this.loadCanvas(this.items[0].path, true)
      } else {
        this.render()
      }
    } else {
      await this.ensureFilePreviews()
      this.render()
    }
  }

  public async loadCanvas(relPath: string, fit = true): Promise<void> {
    if (!relPath) return
    this.editingNodeId = ''
    this.selectedNodeId = ''
    this.selectedEdgeId = ''
    this.colorPopoverNodeId = ''
    this.undoStack = []
    this.redoStack = []
    const res = await apiPost('/api/canvas_read', { path: relPath })
    if (!res || !res.ok) {
      this.showToast(res?.error || '读取白板失败', 'error')
      return
    }
    this.currentPath = String(res.path || relPath)
    this.expectedVersion = String(res.expected_version || '')
    this.dirty = false
    if (res.corrupt) {
      this.corrupt = true
      this.corruptError = String(res.error || 'Invalid JSON Canvas format')
      this.doc = { nodes: [], edges: [] }
      this.render()
      return
    }
    this.corrupt = false
    this.corruptError = ''
    try {
      const parsed = JSON.parse(String(res.content || '{}'))
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const rawNodes: unknown[] = Array.isArray(parsed.nodes) ? parsed.nodes : []
        const rawEdges: unknown[] = Array.isArray(parsed.edges) ? parsed.edges : []
        const nodes: CanvasNode[] = []
        rawNodes.forEach((rn, idx) => {
          const sn = sanitizeCanvasNode(rn, idx)
          if (sn) nodes.push(sn)
        })
        const edges: CanvasEdge[] = []
        rawEdges.forEach((re, idx) => {
          const se = sanitizeCanvasEdge(re, idx)
          if (se) edges.push(se)
        })
        this.doc = { ...parsed, nodes, edges }
      } else {
        this.corrupt = true
        this.corruptError = 'Invalid JSON Canvas format'
        this.doc = { nodes: [], edges: [] }
      }
    } catch {
      this.corrupt = true
      this.corruptError = 'Invalid JSON Canvas format'
      this.doc = { nodes: [], edges: [] }
    }
    if (fit) this.fitView(false)
    this.render()
    await this.ensureFilePreviews()
  }

  public async createCanvas(rawName: string, preserveCurrentDoc = false): Promise<{ ok: boolean; error?: string; path?: string }> {
    let name = String(rawName || '').trim()
    if (!name) return { ok: false, error: '请输入白板文件名' }
    if (!name.toLowerCase().endsWith('.canvas')) name += '.canvas'
    const initial: CanvasDocument = preserveCurrentDoc ? cloneDoc(this.doc) : { nodes: [], edges: [] }
    const content = JSON.stringify(initial, null, 2) + '\n'
    const res = await apiPost('/api/canvas_save', {
      path: name,
      content,
      expected_version: '',
      mode: 'create',
    })
    if (!res || !res.ok) {
      return { ok: false, error: res?.error || '新建白板失败' }
    }
    const createdPath = String(res.path || name)
    this.currentPath = createdPath
    this.expectedVersion = String(res.expected_version || '')
    this.doc = initial
    this.dirty = false
    this.corrupt = false
    this.corruptError = ''
    if (!preserveCurrentDoc) {
      this.undoStack = []
      this.redoStack = []
      this.selectedNodeId = ''
      this.selectedEdgeId = ''
      this.panX = 120
      this.panY = 100
      this.zoom = 1
    }
    this.modal = null
    this.modalError = ''
    const listRes = await apiGet('/api/canvas_list')
    if (listRes?.ok && Array.isArray(listRes.items)) this.items = listRes.items
    this.showToast(preserveCurrentDoc ? `已保存白板 ${createdPath}` : `已创建白板 ${createdPath}`, 'ok')
    return { ok: true, path: createdPath }
  }

  private flushPendingEdits(): void {
    if (this.editingNodeId) {
      this.commitInlineEdit()
    }
    const edgeInp = this.host?.querySelector('[data-edge-label-input]') as HTMLInputElement | null
    if (edgeInp) {
      const eid = edgeInp.getAttribute('data-edge-label-input') || ''
      if (eid) this.setEdgeLabel(eid, edgeInp.value)
    }
  }

  public async save(): Promise<{ ok: boolean; error?: string }> {
    if (this.corrupt) {
      this.showToast('当前白板 JSON 已损坏，保存已锁定（零覆写原文件）', 'error')
      return { ok: false, error: 'corrupt-locked' }
    }
    this.flushPendingEdits()
    if (!this.currentPath) {
      this.openModal('save-new')
      return { ok: false, error: 'no-active-canvas' }
    }
    const content = JSON.stringify(this.doc, null, 2) + '\n'
    const res = await apiPost('/api/canvas_save', {
      path: this.currentPath,
      content,
      expected_version: this.expectedVersion,
      mode: 'replace',
    })
    if (!res || !res.ok) {
      const msg = res?.status === 'conflict'
        ? '保存冲突：磁盘文件已被外部修改（零覆写），请重新读取'
        : (res?.error || '保存白板失败')
      this.showToast(msg, 'error')
      return { ok: false, error: msg }
    }
    this.expectedVersion = String(res.expected_version || this.expectedVersion)
    this.dirty = false
    this.showToast(`已保存 ${this.currentPath}`, 'ok')
    return { ok: true }
  }

  public undo(): boolean {
    if (this.undoStack.length === 0) return false
    const prev = this.undoStack.pop()!
    this.redoStack.push(cloneDoc(this.doc))
    this.doc = prev
    this.dirty = true
    this.selectedNodeId = ''
    this.selectedEdgeId = ''
    this.editingNodeId = ''
    this.render()
    return true
  }

  public redo(): boolean {
    if (this.redoStack.length === 0) return false
    const next = this.redoStack.pop()!
    this.undoStack.push(cloneDoc(this.doc))
    this.doc = next
    this.dirty = true
    this.selectedNodeId = ''
    this.selectedEdgeId = ''
    this.editingNodeId = ''
    this.render()
    return true
  }

  public fitView(shouldRender = true): void {
    const stage = this.host?.querySelector('.jade-canvas-stage') as HTMLElement | null
    const vw = stage?.clientWidth || 1000
    const vh = stage?.clientHeight || 640
    if (this.doc.nodes.length === 0) {
      this.zoom = 1
      this.panX = Math.round(vw * 0.14)
      this.panY = 96
      if (shouldRender) this.render()
      return
    }
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const n of this.doc.nodes) {
      if (!n || typeof n !== 'object') continue
      const nx = safeCoord(n.x, 0)
      const ny = safeCoord(n.y, 0)
      const nw = safeDim(n.width, 260, 80)
      const nh = safeDim(n.height, 150, 60)
      minX = Math.min(minX, nx)
      minY = Math.min(minY, ny - (n.type === 'group' ? 30 : 0))
      maxX = Math.max(maxX, nx + nw)
      maxY = Math.max(maxY, ny + nh)
    }
    const bw = Math.max(200, maxX - minX)
    const bh = Math.max(160, maxY - minY)
    const padX = 110
    const padTop = 96
    const padBottom = 100
    const scaleX = (vw - padX * 2) / bw
    const scaleY = (vh - padTop - padBottom) / bh
    this.zoom = Math.max(MIN_ZOOM, Math.min(1.1, Math.min(scaleX, scaleY)))
    this.panX = Math.round((vw - bw * this.zoom) / 2 - minX * this.zoom)
    this.panY = Math.round(padTop + (vh - padTop - padBottom - bh * this.zoom) / 2 - minY * this.zoom)
    if (shouldRender) this.render()
  }

  private setZoom(nextZoom: number, pivotClientX?: number, pivotClientY?: number): void {
    const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(nextZoom * 100) / 100))
    const stage = this.host?.querySelector('.jade-canvas-stage') as HTMLElement | null
    if (stage) {
      const rect = stage.getBoundingClientRect()
      const sx = (pivotClientX ?? (rect.left + rect.width / 2)) - rect.left
      const sy = (pivotClientY ?? (rect.top + rect.height / 2)) - rect.top
      const wx = (sx - this.panX) / this.zoom
      const wy = (sy - this.panY) / this.zoom
      this.zoom = clamped
      this.panX = Math.round(sx - wx * this.zoom)
      this.panY = Math.round(sy - wy * this.zoom)
    } else {
      this.zoom = clamped
    }
    this.render()
  }

  private nextSpawnPos(): { x: number; y: number } {
    const stage = this.host?.querySelector('.jade-canvas-stage') as HTMLElement | null
    const vw = stage?.clientWidth || 960
    const vh = stage?.clientHeight || 620
    const offset = (this.doc.nodes.length % 6) * 28
    const wx = Math.round((vw * 0.42 - this.panX) / this.zoom + offset)
    const wy = Math.round((vh * 0.36 - this.panY) / this.zoom + offset)
    return { x: wx, y: wy }
  }

  public addTextNode(initialText = '### 离线优先原则\n- 本地优先写入队列\n- 后台冲突自动合并', color = '6'): CanvasNode {
    this.pushUndoSnapshot()
    const pos = this.nextSpawnPos()
    const node: CanvasNode = {
      id: makeId('text'),
      type: 'text',
      x: pos.x,
      y: pos.y,
      width: 268,
      height: 164,
      color,
      text: initialText,
    }
    this.doc.nodes.push(node)
    this.selectedNodeId = node.id
    this.selectedEdgeId = ''
    this.render()
    return node
  }

  public addGroupNode(label = '核心架构分组', color = '6'): CanvasNode {
    this.pushUndoSnapshot()
    const pos = this.nextSpawnPos()
    const node: CanvasNode = {
      id: makeId('group'),
      type: 'group',
      x: pos.x - 40,
      y: pos.y - 40,
      width: 460,
      height: 360,
      color,
      label,
    }
    // Insert group at beginning so it naturally renders behind cards
    this.doc.nodes.unshift(node)
    this.selectedNodeId = node.id
    this.selectedEdgeId = ''
    this.render()
    return node
  }

  public async addFileNode(relPath: string, color = '4'): Promise<CanvasNode> {
    this.pushUndoSnapshot()
    const pos = this.nextSpawnPos()
    const node: CanvasNode = {
      id: makeId('file'),
      type: 'file',
      x: pos.x,
      y: pos.y,
      width: 276,
      height: 172,
      color,
      file: relPath,
    }
    this.doc.nodes.push(node)
    this.selectedNodeId = node.id
    this.selectedEdgeId = ''
    this.render()
    await this.ensureFilePreviews()
    return node
  }

  public connectNodes(
    fromNode: string,
    toNode: string,
    opts?: { fromSide?: CanvasSide; toSide?: CanvasSide; label?: string; color?: string },
  ): CanvasEdge | null {
    if (!fromNode || !toNode || fromNode === toNode) return null
    const fn = this.doc.nodes.find((n) => n.id === fromNode)
    const tn = this.doc.nodes.find((n) => n.id === toNode)
    if (!fn || !tn) return null
    const best = autoBestSides(fn, tn)
    this.pushUndoSnapshot()
    const edge: CanvasEdge = {
      id: makeId('edge'),
      fromNode,
      fromSide: opts?.fromSide || best.fromSide,
      toNode,
      toSide: opts?.toSide || best.toSide,
      label: opts?.label ?? '',
      ...(opts?.color ? { color: opts.color } : {}),
    }
    this.doc.edges.push(edge)
    this.selectedEdgeId = edge.id
    this.selectedNodeId = ''
    this.render()
    return edge
  }

  public async importOneHopGraph(): Promise<{ addedNodes: number; addedEdges: number }> {
    if (this.corrupt) {
      this.showToast('损坏的白板已锁定，请先新建或修复白板', 'error')
      return { addedNodes: 0, addedEdges: 0 }
    }
    const pagesRaw = await apiGet('/api/link_index?path=&depth=8')
    const pages: LinkIndexPage[] = Array.isArray(pagesRaw) ? pagesRaw : []
    if (pages.length === 0) {
      this.showToast('当前工作区暂无可导入的知识图谱文档', 'info')
      return { addedNodes: 0, addedEdges: 0 }
    }
    const st = this.getStore()
    const activePath = String(st?.active_path?.value ?? st?.active_path ?? '')
    const centerPage = pages.find((p) => p.path === activePath) || pages[0]
    const centerPath = centerPage.path

    const outgoing = new Set<string>()
    for (const lnk of centerPage.links || []) {
      if (lnk.exists && lnk.target_path && lnk.target_path !== centerPath) {
        outgoing.add(lnk.target_path)
      }
    }
    const incoming = new Set<string>()
    for (const pg of pages) {
      if (pg.path === centerPath) continue
      for (const lnk of pg.links || []) {
        if (lnk.exists && lnk.target_path === centerPath) {
          incoming.add(pg.path)
        }
      }
    }

    const neighbors = Array.from(new Set([...outgoing, ...incoming]))
    const existingByFile = new Map<string, CanvasNode>()
    for (const n of this.doc.nodes) {
      if (n.type === 'file' && n.file) existingByFile.set(n.file, n)
    }

    let addedNodes = 0
    let addedEdges = 0
    const nextDoc = cloneDoc(this.doc)
    const nextByFile = new Map<string, CanvasNode>()
    for (const n of nextDoc.nodes) {
      if (n.type === 'file' && n.file) nextByFile.set(n.file, n)
    }

    const centerX = 120
    const centerY = 140
    let centerNode = nextByFile.get(centerPath)
    if (!centerNode) {
      centerNode = {
        id: makeId('file'),
        type: 'file',
        x: centerX,
        y: centerY,
        width: 276,
        height: 176,
        color: '4',
        file: centerPath,
      }
      nextDoc.nodes.push(centerNode)
      nextByFile.set(centerPath, centerNode)
      addedNodes++
    }

    const radiusX = 390
    const radiusY = 230
    neighbors.forEach((nPath, idx) => {
      let nNode = nextByFile.get(nPath)
      if (!nNode) {
        const angle = (2 * Math.PI * idx) / Math.max(1, neighbors.length) - Math.PI / 5
        const nx = Math.round(centerNode!.x + Math.cos(angle) * radiusX)
        const ny = Math.round(centerNode!.y + Math.sin(angle) * radiusY)
        nNode = {
          id: makeId('file'),
          type: 'file',
          x: nx,
          y: ny,
          width: 268,
          height: 164,
          color: outgoing.has(nPath) ? '2' : '5',
          file: nPath,
        }
        nextDoc.nodes.push(nNode)
        nextByFile.set(nPath, nNode)
        addedNodes++
      }
      if (outgoing.has(nPath)) {
        const dup = nextDoc.edges.some((e) => e.fromNode === centerNode!.id && e.toNode === nNode!.id)
        if (!dup) {
          const sides = autoBestSides(centerNode!, nNode)
          nextDoc.edges.push({
            id: makeId('edge'),
            fromNode: centerNode!.id,
            fromSide: sides.fromSide,
            toNode: nNode.id,
            toSide: sides.toSide,
            label: '引用',
          })
          addedEdges++
        }
      }
      if (incoming.has(nPath)) {
        const dup = nextDoc.edges.some((e) => e.fromNode === nNode!.id && e.toNode === centerNode!.id)
        if (!dup) {
          const sides = autoBestSides(nNode, centerNode!)
          nextDoc.edges.push({
            id: makeId('edge'),
            fromNode: nNode.id,
            fromSide: sides.fromSide,
            toNode: centerNode!.id,
            toSide: sides.toSide,
            label: '反链',
          })
          addedEdges++
        }
      }
    })

    if (addedNodes === 0 && addedEdges === 0) {
      this.showToast('当前文档及其 1 跳邻居均已在白板中（零重复导入）', 'info')
      return { addedNodes: 0, addedEdges: 0 }
    }

    this.pushUndoSnapshot()
    this.doc = nextDoc
    this.fitView(false)
    this.render()
    await this.ensureFilePreviews()
    this.showToast(`已导入 ${addedNodes} 张文档卡与 ${addedEdges} 条图谱连线`, 'ok')
    return { addedNodes, addedEdges }
  }

  public async promoteNodeToAd(nodeId: string, rawFilename: string): Promise<{ ok: boolean; path?: string; error?: string }> {
    const idx = this.doc.nodes.findIndex((n) => n.id === nodeId)
    if (idx < 0) return { ok: false, error: '未找到选中的文本卡' }
    const node = this.doc.nodes[idx]
    if (node.type !== 'text') return { ok: false, error: '仅支持将文本卡转为独立 .ad 笔记' }

    const checked = validateAdNoteRelPath(rawFilename)
    if (!checked.ok) {
      return { ok: false, error: checked.error }
    }
    const fname = checked.path

    const body = String(node.text ?? '')
    const rawResp = await apiPostText('/api/write_source_versioned', {
      path: fname,
      expected_version: '',
      body,
      mode: 'create',
    })
    const [st, , note] = parseEnvelope(rawResp)
    if (st === 'exists') {
      return { ok: false, error: `同名笔记 ${fname} 已存在，已安全拒绝覆盖` }
    }
    if (st !== 'saved') {
      return { ok: false, error: `创建独立笔记失败：${note || st || 'unknown'}` }
    }

    this.pushUndoSnapshot()
    const targetNode = this.doc.nodes[idx]
    const promoted: CanvasNode = { ...targetNode }
    delete promoted.text
    promoted.type = 'file'
    promoted.file = fname
    this.doc.nodes[idx] = promoted
    this.filePreviewCache.set(fname, body)
    this.modal = null
    this.modalError = ''
    this.selectedNodeId = promoted.id
    this.getApp()?.NamesRefresh?.()
    this.render()
    this.showToast(`已升格为独立笔记 ${fname}`, 'ok')
    return { ok: true, path: fname }
  }

  private openModal(kind: 'new' | 'save-new' | 'pick-file' | 'promote'): void {
    this.modal = kind
    this.modalError = ''
    if (kind === 'new' || kind === 'save-new') {
      this.modalInput = '架构思考.canvas'
    } else if (kind === 'promote') {
      const node = this.doc.nodes.find((n) => n.id === this.selectedNodeId)
      this.modalInput = sanitizeNoteStem(node?.text || '') + '.ad'
    } else if (kind === 'pick-file') {
      this.modalInput = ''
      void apiGet('/api/page_names').then((res) => {
        this.modalPages = Array.isArray(res) ? res : []
        this.render()
      })
    }
    this.render()
    setTimeout(() => {
      const inp = this.host?.querySelector('.jade-canvas-modal-input') as HTMLInputElement | null
      if (inp) {
        inp.focus()
        inp.select()
      }
    }, 0)
  }

  public handleEscape(): boolean {
    if (!this.isOpen()) return false
    if (this.modal) {
      this.modal = null
      this.modalError = ''
      this.render()
      return true
    }
    if (this.editingNodeId) {
      this.commitInlineEdit()
      return true
    }
    if (this.colorPopoverNodeId) {
      this.colorPopoverNodeId = ''
      this.render()
      return true
    }
    if (this.selectedNodeId || this.selectedEdgeId) {
      this.selectedNodeId = ''
      this.selectedEdgeId = ''
      this.render()
      return true
    }
    return false
  }

  public handleKeyDown(e: KeyboardEvent): boolean {
    if (!this.isOpen()) return false
    const tag = ((e.target as HTMLElement | null)?.tagName || '').toLowerCase()
    const inTextField = tag === 'input' || tag === 'textarea' || tag === 'select'

    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 's') {
      e.preventDefault()
      e.stopPropagation()
      void this.save()
      return true
    }
    if (inTextField) return false

    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z') {
      e.preventDefault()
      e.stopPropagation()
      this.undo()
      return true
    }
    if (
      ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'y') ||
      ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z')
    ) {
      e.preventDefault()
      e.stopPropagation()
      this.redo()
      return true
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (this.selectedNodeId) {
        e.preventDefault()
        e.stopPropagation()
        this.deleteNode(this.selectedNodeId)
        return true
      }
      if (this.selectedEdgeId) {
        e.preventDefault()
        e.stopPropagation()
        this.deleteEdge(this.selectedEdgeId)
        return true
      }
    }
    return false
  }

  private commitInlineEdit(): void {
    if (!this.editingNodeId) return
    const nid = this.editingNodeId
    const ta = this.host?.querySelector('.jade-canvas-inline-editor, .jade-canvas-group-input') as HTMLTextAreaElement | HTMLInputElement | null
    const val = ta ? ta.value : null
    this.editingNodeId = ''
    if (val !== null) {
      const node = this.doc.nodes.find((n) => n.id === nid)
      if (node) {
        if (node.type === 'group') {
          if (val !== (node.label ?? '')) {
            this.pushUndoSnapshot()
            const target = this.doc.nodes.find((n) => n.id === nid)
            if (target) target.label = val
          }
        } else if (node.type === 'text') {
          if (val !== (node.text ?? '')) {
            this.pushUndoSnapshot()
            const target = this.doc.nodes.find((n) => n.id === nid)
            if (target) target.text = val
          }
        }
      }
    }
    this.render()
  }

  private deleteNode(nodeId: string): void {
    this.pushUndoSnapshot()
    this.doc.nodes = this.doc.nodes.filter((n) => n.id !== nodeId)
    this.doc.edges = this.doc.edges.filter((e) => e.fromNode !== nodeId && e.toNode !== nodeId)
    if (this.selectedNodeId === nodeId) this.selectedNodeId = ''
    if (this.editingNodeId === nodeId) this.editingNodeId = ''
    if (this.colorPopoverNodeId === nodeId) this.colorPopoverNodeId = ''
    this.render()
  }

  private deleteEdge(edgeId: string): void {
    this.pushUndoSnapshot()
    this.doc.edges = this.doc.edges.filter((e) => e.id !== edgeId)
    if (this.selectedEdgeId === edgeId) this.selectedEdgeId = ''
    this.render()
  }

  private setNodeColor(nodeId: string, colorCode: string): void {
    this.pushUndoSnapshot()
    const node = this.doc.nodes.find((n) => n.id === nodeId)
    if (node) {
      if (colorCode) node.color = colorCode
      else delete node.color
    }
    this.colorPopoverNodeId = ''
    this.render()
  }

  private setEdgeColor(edgeId: string, colorCode: string): void {
    this.pushUndoSnapshot()
    const edge = this.doc.edges.find((e) => e.id === edgeId)
    if (edge) {
      if (colorCode) edge.color = colorCode
      else delete edge.color
    }
    this.render()
  }

  private setEdgeLabel(edgeId: string, label: string): void {
    const edge = this.doc.edges.find((e) => e.id === edgeId)
    if (!edge || (edge.label ?? '') === label) return
    this.pushUndoSnapshot()
    const target = this.doc.edges.find((e) => e.id === edgeId)
    if (target) target.label = label
    this.render()
  }

  public getState(): Record<string, unknown> {
    return {
      currentPath: this.currentPath,
      expectedVersion: this.expectedVersion,
      dirty: this.dirty,
      corrupt: this.corrupt,
      corruptError: this.corruptError,
      zoom: this.zoom,
      panX: this.panX,
      panY: this.panY,
      nodeCount: this.doc.nodes.length,
      edgeCount: this.doc.edges.length,
      selectedNodeId: this.selectedNodeId,
      selectedEdgeId: this.selectedEdgeId,
      undoDepth: this.undoStack.length,
      redoDepth: this.redoStack.length,
      items: this.items,
      doc: cloneDoc(this.doc),
    }
  }

  private renderMinimapSvg(): string {
    const W = 184
    const H = 98
    const nodes = this.doc.nodes
    if (nodes.length === 0) {
      return `<svg class="jade-canvas-minimap-svg" viewBox="0 0 ${W} ${H}"><rect x="14" y="14" width="156" height="70" rx="6" fill="none" stroke="rgba(148,163,184,0.22)" stroke-dasharray="4 4"/></svg>`
    }
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const n of nodes) {
      if (!n || typeof n !== 'object') continue
      const nx = safeCoord(n.x, 0)
      const ny = safeCoord(n.y, 0)
      const nw = safeDim(n.width, 260, 80)
      const nh = safeDim(n.height, 150, 60)
      minX = Math.min(minX, nx)
      minY = Math.min(minY, ny)
      maxX = Math.max(maxX, nx + nw)
      maxY = Math.max(maxY, ny + nh)
    }
    if (!Number.isFinite(minX)) {
      return `<svg class="jade-canvas-minimap-svg" viewBox="0 0 ${W} ${H}"><rect x="14" y="14" width="156" height="70" rx="6" fill="none" stroke="rgba(148,163,184,0.22)" stroke-dasharray="4 4"/></svg>`
    }
    const pad = 60
    minX -= pad
    minY -= pad
    maxX += pad
    maxY += pad
    const bw = Math.max(200, maxX - minX)
    const bh = Math.max(120, maxY - minY)
    const scale = Math.min((W - 16) / bw, (H - 16) / bh)
    const offX = (W - bw * scale) / 2
    const offY = (H - bh * scale) / 2

    const rects = nodes
      .filter((n) => n && typeof n === 'object')
      .map((n) => {
        const nx = safeCoord(n.x, 0)
        const ny = safeCoord(n.y, 0)
        const nw = safeDim(n.width, 260, 80)
        const nh = safeDim(n.height, 150, 60)
        const x = offX + (nx - minX) * scale
        const y = offY + (ny - minY) * scale
        const w = Math.max(6, nw * scale)
        const h = Math.max(4, nh * scale)
        const hex = resolveColorHex(n.color)
        if (n.type === 'group') {
          return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="rgba(99,102,241,0.16)" stroke="rgba(129,140,248,0.65)" stroke-width="1"/>`
        }
        return `<g><rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="var(--jc-mm-card-fill)" stroke="var(--jc-mm-card-stroke)" stroke-width="0.9"/><rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="2.2" rx="1" fill="${escapeHtml(hex)}"/></g>`
      })
      .join('')

    const stage = this.host?.querySelector('.jade-canvas-stage') as HTMLElement | null
    const vw = stage?.clientWidth || 1000
    const vh = stage?.clientHeight || 640
    const vx = offX + (-this.panX / this.zoom - minX) * scale
    const vy = offY + (-this.panY / this.zoom - minY) * scale
    const vrw = (vw / this.zoom) * scale
    const vrh = (vh / this.zoom) * scale

    return `<svg class="jade-canvas-minimap-svg" data-minx="${minX}" data-miny="${minY}" data-scale="${scale}" data-offx="${offX}" data-offy="${offY}" viewBox="0 0 ${W} ${H}">${rects}<rect x="${vx.toFixed(1)}" y="${vy.toFixed(1)}" width="${Math.max(12, vrw).toFixed(1)}" height="${Math.max(10, vrh).toFixed(1)}" rx="3" fill="rgba(99,102,241,0.08)" stroke="rgba(129,140,248,0.8)" stroke-width="1"/></svg>`
  }

  private renderModalHtml(): string {
    if (!this.modal) return ''
    const errHtml = this.modalError
      ? `<div class="jade-canvas-modal-err">${escapeHtml(this.modalError)}</div>`
      : ''
    if (this.modal === 'new' || this.modal === 'save-new') {
      const isSaveScratch = this.modal === 'save-new'
      return `<div class="jade-canvas-modal-backdrop" data-modal-bg="1">
        <div class="jade-canvas-modal jade-canvas-new-modal">
          <div class="jade-canvas-modal-title">${isSaveScratch ? '保存当前白板为 .canvas' : '新建 JSON Canvas 白板'}</div>
          <input class="jade-canvas-modal-input" data-modal-input="new" value="${escapeHtml(this.modalInput)}" placeholder="例如：架构思考.canvas" />
          ${errHtml}
          <div class="jade-canvas-modal-actions">
            <button type="button" class="jc-btn-ghost" data-modal-cancel="1">取消</button>
            <button type="button" class="jc-btn-primary" data-modal-confirm="new">${isSaveScratch ? '排他保存' : '排他创建'}</button>
          </div>
        </div>
      </div>`
    }
    if (this.modal === 'promote') {
      return `<div class="jade-canvas-modal-backdrop" data-modal-bg="1">
        <div class="jade-canvas-modal jade-canvas-promote-modal">
          <div class="jade-canvas-modal-title">将思考卡转为独立笔记（.ad）</div>
          <div style="font-size:12px;color:var(--jc-muted)">使用 PLAN-044 排他新建：重名时自动拒绝覆盖，创建成功后卡片原地切换为关联文档卡。</div>
          <input class="jade-canvas-modal-input" data-modal-input="promote" value="${escapeHtml(this.modalInput)}" placeholder="例如：离线优先原则.ad" />
          ${errHtml}
          <div class="jade-canvas-modal-actions">
            <button type="button" class="jc-btn-ghost" data-modal-cancel="1">取消</button>
            <button type="button" class="jc-btn-primary jade-canvas-promote-confirm" data-modal-confirm="promote">确认转为 .ad 笔记</button>
          </div>
        </div>
      </div>`
    }
    // pick-file
    const q = this.modalInput.trim().toLowerCase()
    const filtered = this.modalPages.filter(
      (p) => !q || p.path.toLowerCase().includes(q) || (p.dtitle || p.title || '').toLowerCase().includes(q),
    )
    const listHtml =
      filtered.length === 0
        ? `<div style="padding:12px;text-align:center;color:var(--jc-muted);font-size:12px">工作区暂无匹配文档</div>`
        : filtered
            .slice(0, 40)
            .map(
              (p) =>
                `<button type="button" class="jade-canvas-picker-item" data-pick-doc="${escapeHtml(p.path)}"><span>${escapeHtml(p.dtitle || p.title || p.path)}</span><span style="font-size:11px;color:var(--jc-muted)">${escapeHtml(p.path)}</span></button>`,
            )
            .join('')
    return `<div class="jade-canvas-modal-backdrop" data-modal-bg="1">
      <div class="jade-canvas-modal jade-canvas-file-picker">
        <div class="jade-canvas-modal-title">选择工作区文档加入白板</div>
        <input class="jade-canvas-modal-input" data-modal-input="pick-file" value="${escapeHtml(this.modalInput)}" placeholder="筛选 .md / .ad 文档…" />
        <div class="jade-canvas-modal-list">${listHtml}</div>
        <div class="jade-canvas-modal-actions">
          <button type="button" class="jc-btn-ghost" data-modal-cancel="1">关闭</button>
        </div>
      </div>
    </div>`
  }

  public render(): void {
    if (!this.isOpen()) return
    const host = this.host || (document.querySelector('.jade-canvas-host') as HTMLElement | null)
    if (!host) return
    this.host = host

    const statusDotCls = this.corrupt
      ? 'is-corrupt'
      : this.dirty
        ? 'is-dirty'
        : ''
    const selectOptions =
      this.items.length === 0
        ? `<option value="">（无 .canvas 白板）</option>`
        : this.items
            .map(
              (it) =>
                `<option value="${escapeHtml(it.path)}" ${it.path === this.currentPath ? 'selected' : ''}>${escapeHtml(it.path)}</option>`,
            )
            .join('')

    const zoomPct = `${Math.round(this.zoom * 100)}%`
    const dotStep = Math.max(12, Math.round(24 * this.zoom))
    const bgPos = `${Math.round(this.panX)}px ${Math.round(this.panY)}px`

    // Render SVG edges + label pills
    const nodeById = new Map<string, CanvasNode>()
    for (const n of this.doc.nodes) {
      if (n && typeof n === 'object' && typeof n.id === 'string') nodeById.set(n.id, n)
    }

    const markerDefs: string[] = [
      `<marker id="jc-arrow-default" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse"><path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="var(--jc-edge-stroke)"/></marker>`,
    ]
    for (const [k, v] of Object.entries(COLOR_MAP)) {
      markerDefs.push(
        `<marker id="jc-arrow-${k}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse"><path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="${v.hex}"/></marker>`,
      )
    }

    const edgeSvgs: string[] = []
    const edgeLabels: string[] = []
    for (const edge of this.doc.edges) {
      if (!edge || typeof edge !== 'object') continue
      const fn = nodeById.get(edge.fromNode)
      const tn = nodeById.get(edge.toNode)
      if (!fn || !tn) continue
      const best = autoBestSides(fn, tn)
      const fs = edge.fromSide || best.fromSide
      const ts = edge.toSide || best.toSide
      const p1 = getSidePoint(fn, fs)
      const p2 = getSidePoint(tn, ts)
      const { d, midX, midY } = computeBezier(p1, fs, p2, ts)
      const selected = edge.id === this.selectedEdgeId
      const stroke = edge.color ? resolveColorHex(edge.color) : 'var(--jc-edge-stroke)'
      const markerId = edge.color && COLOR_MAP[edge.color] ? `jc-arrow-${edge.color}` : 'jc-arrow-default'
      edgeSvgs.push(
        `<g class="jade-canvas-edge-group ${selected ? 'is-selected' : ''}" data-edge-id="${escapeHtml(edge.id)}">
          <path class="jade-canvas-edge-hit" d="${d}" data-edge-hit="${escapeHtml(edge.id)}"/>
          <path class="jade-canvas-edge-path" d="${d}" stroke="${escapeHtml(stroke)}" marker-end="url(#${markerId})"/>
        </g>`,
      )
      if (edge.label || selected) {
        edgeLabels.push(
          `<div class="jade-canvas-edge-label ${selected ? 'is-selected' : ''}" data-edge-label="${escapeHtml(edge.id)}" style="left:${midX.toFixed(1)}px;top:${midY.toFixed(1)}px">${escapeHtml(edge.label || '连线')}</div>`,
        )
      }
    }

    if (this.connecting) {
      const fn = nodeById.get(this.connecting.fromNode)
      if (fn) {
        const p1 = getSidePoint(fn, this.connecting.fromSide)
        const p2 = { x: this.connecting.curX, y: this.connecting.curY }
        const opp: CanvasSide =
          this.connecting.fromSide === 'right'
            ? 'left'
            : this.connecting.fromSide === 'left'
              ? 'right'
              : this.connecting.fromSide === 'bottom'
                ? 'top'
                : 'bottom'
        const { d } = computeBezier(p1, this.connecting.fromSide, p2, opp)
        edgeSvgs.push(
          `<path class="jade-canvas-edge-path" d="${d}" stroke="var(--jc-accent)" stroke-dasharray="6 4" marker-end="url(#jc-arrow-default)"/>`,
        )
      }
    }

    // Render Nodes (groups first, then cards) — filter out any invalid non-object entries
    const safeNodes = this.doc.nodes.filter((n) => n && typeof n === 'object')
    const orderedNodes = [
      ...safeNodes.filter((n) => n.type === 'group'),
      ...safeNodes.filter((n) => n.type !== 'group'),
    ]

    const nodesHtml = orderedNodes
      .map((node) => {
        const nx = safeCoord(node.x, 40)
        const ny = safeCoord(node.y, 40)
        const nw = safeDim(node.width, 260, 80)
        const nh = safeDim(node.height, 150, 60)
        const selected = node.id === this.selectedNodeId
        const editing = node.id === this.editingNodeId
        const colorPop = node.id === this.colorPopoverNodeId
        const hex = resolveColorHex(node.color)
        const groupBorderStyle = node.color && /^#[0-9a-fA-F]{6}$/.test(hex) ? `border-color:${escapeHtml(hex)}88;` : ''
        const portsHtml = (['top', 'right', 'bottom', 'left'] as CanvasSide[])
          .map(
            (side) =>
              `<div class="jade-canvas-port" data-port-node="${escapeHtml(node.id)}" data-side="${side}" title="拖拽连线"></div>`,
          )
          .join('')
        const resizeHtml = `<div class="jade-canvas-resize-se" data-resize-node="${escapeHtml(node.id)}" title="拖拽缩放"></div>`

        const swatchHtml = colorPop
          ? `<div class="jade-canvas-color-pop">
              ${Object.entries(COLOR_MAP)
                .map(
                  ([k, v]) =>
                    `<button type="button" class="jc-swatch ${node.color === k ? 'is-active' : ''}" data-set-node-color="${escapeHtml(node.id)}" data-color="${k}" style="background:${v.hex}" title="${v.name}"></button>`,
                )
                .join('')}
            </div>`
          : ''

        if (node.type === 'group') {
          const tabInner = editing
            ? `<input class="jade-canvas-group-input" data-group-edit="${escapeHtml(node.id)}" value="${escapeHtml(node.label || '')}" />`
            : `<span>${escapeHtml(node.label || '分组')}</span>`
          const miniBar = selected
            ? `<div class="jade-canvas-node-minibar" style="top:-62px">
                <button type="button" class="jc-mb-btn jade-canvas-color-btn" data-toggle-color="${escapeHtml(node.id)}">配色</button>
                <span class="jc-mb-sep"></span>
                <button type="button" class="jc-mb-btn is-danger jade-canvas-delete-btn" data-delete-node="${escapeHtml(node.id)}">删除</button>
              </div>`
            : ''
          return `<div class="jade-canvas-node jade-canvas-group ${selected ? 'is-selected' : ''}" data-node-id="${escapeHtml(node.id)}" data-node-type="group" style="left:${nx}px;top:${ny}px;width:${nw}px;height:${nh}px;${groupBorderStyle}">
            <div class="jade-canvas-group-tab" data-group-tab="${escapeHtml(node.id)}">${tabInner}</div>
            ${miniBar}
            ${swatchHtml}
            ${portsHtml}
            ${resizeHtml}
          </div>`
        }

        if (node.type === 'file') {
          const relPath = String(node.file || '')
          const fname = relPath.split('/').pop() || relPath || '未指定文档'
          const live = this.findLiveTab(relPath)
          const rawPreview = live ? live.body : (this.filePreviewCache.get(relPath) ?? '')
          const previewHtml = renderCardMarkdown(stripFrontmatter(rawPreview), 6)
          const liveBadge = live
            ? `<div class="jade-canvas-live-sync" data-live-dirty="${live.dirty ? '1' : '0'}"><span class="jade-canvas-live-dot"></span><span>${live.dirty ? '实时同步 · 未保存' : '实时同步'}</span></div>`
            : ''
          const miniBar = selected
            ? `<div class="jade-canvas-node-minibar">
                <button type="button" class="jc-mb-btn" data-jump-file="${escapeHtml(relPath)}">打开源文档 ↗</button>
                <span class="jc-mb-sep"></span>
                <button type="button" class="jc-mb-btn jade-canvas-color-btn" data-toggle-color="${escapeHtml(node.id)}">配色</button>
                <span class="jc-mb-sep"></span>
                <button type="button" class="jc-mb-btn is-danger jade-canvas-delete-btn" data-delete-node="${escapeHtml(node.id)}">删除</button>
              </div>`
            : ''
          return `<div class="jade-canvas-node jade-canvas-card jade-canvas-file ${selected ? 'is-selected' : ''}" data-node-id="${escapeHtml(node.id)}" data-node-type="file" data-file-path="${escapeHtml(relPath)}" style="left:${nx}px;top:${ny}px;width:${nw}px;height:${nh}px">
            ${miniBar}
            ${swatchHtml}
            <div class="jade-canvas-card-clip">
              <div class="jade-canvas-accent-bar" style="background:${escapeHtml(hex)}"></div>
              <div class="jade-canvas-file-header">
                <div class="jade-canvas-file-title-wrap">
                  <span style="opacity:0.75;font-size:13px">📄</span>
                  <span class="jade-canvas-file-title" title="${escapeHtml(relPath)}">${escapeHtml(fname)}</span>
                </div>
                <button type="button" class="jade-canvas-jump-btn" data-jump-file="${escapeHtml(relPath)}" title="跳转到源文档">↗</button>
              </div>
              ${liveBadge}
              <div class="jade-canvas-card-body">${previewHtml}</div>
            </div>
            ${portsHtml}
            ${resizeHtml}
          </div>`
        }

        // text card (default)
        const miniBar = selected
          ? `<div class="jade-canvas-node-minibar">
              <button type="button" class="jc-mb-btn jade-canvas-promote-btn" data-promote-node="${escapeHtml(node.id)}">转为独立笔记 .ad</button>
              <span class="jc-mb-sep"></span>
              <button type="button" class="jc-mb-btn jade-canvas-color-btn" data-toggle-color="${escapeHtml(node.id)}">配色</button>
              <span class="jc-mb-sep"></span>
              <button type="button" class="jc-mb-btn is-danger jade-canvas-delete-btn" data-delete-node="${escapeHtml(node.id)}">删除</button>
            </div>`
          : ''
        const bodyInner = editing
          ? `<textarea class="jade-canvas-inline-editor" data-text-edit="${escapeHtml(node.id)}">${escapeHtml(node.text || '')}</textarea>`
          : renderCardMarkdown(node.text || '', 9)
        return `<div class="jade-canvas-node jade-canvas-card jade-canvas-text ${selected ? 'is-selected' : ''}" data-node-id="${escapeHtml(node.id)}" data-node-type="text" style="left:${nx}px;top:${ny}px;width:${nw}px;height:${nh}px">
          ${miniBar}
          ${swatchHtml}
          <div class="jade-canvas-card-clip">
            <div class="jade-canvas-accent-bar" style="background:${escapeHtml(hex)}"></div>
            <div class="jade-canvas-card-body" data-card-body="${escapeHtml(node.id)}">${bodyInner}</div>
          </div>
          ${portsHtml}
          ${resizeHtml}
        </div>`
      })
      .join('')

    // Corrupt banner
    const corruptBannerHtml = this.corrupt
      ? `<div class="jade-canvas-corrupt-banner">
          <div><strong>⚠ 白板 JSON 已损坏（${escapeHtml(this.corruptError)}）</strong> — 已保护原文件零覆写，保存按钮已锁定。</div>
          <div style="display:flex;gap:6px;flex-shrink:0">
            <button type="button" class="jc-btn-ghost" data-action="reload-canvas">重新读取</button>
            <button type="button" class="jc-btn-primary" data-action="new-canvas">新建白板</button>
          </div>
        </div>`
      : ''

    // Selected edge inspector bar
    const selEdge = this.selectedEdgeId ? this.doc.edges.find((e) => e.id === this.selectedEdgeId) : null
    const edgeBarHtml = selEdge
      ? `<div class="jade-canvas-edge-bar">
          <span style="font-size:12px;color:var(--jc-muted)">连线标签</span>
          <input class="jade-canvas-edge-input" data-edge-label-input="${escapeHtml(selEdge.id)}" value="${escapeHtml(selEdge.label || '')}" placeholder="引用 / 依赖 / 推导" />
          ${Object.entries(COLOR_MAP)
            .map(
              ([k, v]) =>
                `<button type="button" class="jc-swatch ${selEdge.color === k ? 'is-active' : ''}" data-set-edge-color="${escapeHtml(selEdge.id)}" data-color="${k}" style="background:${v.hex}" title="${v.name}"></button>`,
            )
            .join('')}
          <button type="button" class="jc-mb-btn is-danger" data-delete-edge="${escapeHtml(selEdge.id)}">删除连线</button>
        </div>`
      : ''

    const emptyHintHtml =
      !this.corrupt && this.doc.nodes.length === 0
        ? `<div class="jade-canvas-empty-hint">
            <div class="jade-canvas-empty-card">
              <div style="font-size:14px;font-weight:650;color:var(--jc-text);margin-bottom:6px">${this.currentPath ? escapeHtml(this.currentPath) : 'AutoCanvas 无限空间白板'}</div>
              <div style="font-size:12px;line-height:1.6;margin-bottom:12px">兼容开放 JSON Canvas 1.0 纯文本标准。可添加思考文本卡、关联工作区文档卡，或一键导入当前文档的 1 跳知识图谱。</div>
              <div style="display:flex;gap:8px;justify-content:center">
                ${!this.currentPath ? `<button type="button" class="jc-btn-primary" data-action="new-canvas">+ 新建白板</button>` : `<button type="button" class="jc-btn-primary" data-action="add-text">+ 添加文本卡</button>`}
                <button type="button" class="jc-btn-ghost" data-action="import-graph">从 1 跳图谱导入</button>
              </div>
            </div>
          </div>`
        : ''

    const toastHtml = this.toastMsg
      ? `<div class="jade-canvas-toast ${this.toastKind === 'error' ? 'is-error' : this.toastKind === 'ok' ? 'is-ok' : ''}">${escapeHtml(this.toastMsg)}</div>`
      : ''

    host.innerHTML = `
      <div class="jade-canvas-root">
        <div class="jade-canvas-toolbar">
          <div class="jade-canvas-toolbar-pill">
            <div class="jade-canvas-file-wrap">
              <span class="jade-canvas-status-dot ${statusDotCls}" title="${this.corrupt ? 'JSON 损坏（只读保护）' : this.dirty ? '有未保存更改' : '已同步落盘'}"></span>
              <select class="jade-canvas-select" aria-label="选择白板">${selectOptions}</select>
            </div>
            <button type="button" class="jc-tb-btn jade-canvas-new-btn" data-action="new-canvas">+ 新建白板</button>
            <span class="jc-sep"></span>
            <button type="button" class="jc-tb-btn jade-canvas-add-text" data-action="add-text" ${this.corrupt ? 'disabled' : ''}>+ 文本卡</button>
            <button type="button" class="jc-tb-btn jade-canvas-add-file" data-action="add-file" ${this.corrupt ? 'disabled' : ''}>+ 文档卡</button>
            <button type="button" class="jc-tb-btn jade-canvas-add-group" data-action="add-group" ${this.corrupt ? 'disabled' : ''}>+ 分组</button>
            <button type="button" class="jc-tb-btn jade-canvas-import-graph" data-action="import-graph" ${this.corrupt ? 'disabled' : ''}>从 1 跳图谱导入</button>
            <span class="jc-sep"></span>
            <button type="button" class="jade-canvas-zoom-badge" data-action="zoom-reset" title="复位 100%">${zoomPct}</button>
            <button type="button" class="jc-tb-btn jade-canvas-undo" data-action="undo" ${this.undoStack.length === 0 ? 'disabled' : ''} title="撤销 (Ctrl+Z)">↶</button>
            <button type="button" class="jc-tb-btn jade-canvas-redo" data-action="redo" ${this.redoStack.length === 0 ? 'disabled' : ''} title="重做 (Ctrl+Y)">↷</button>
            <button type="button" class="jc-tb-btn jade-canvas-save-btn ${this.dirty ? 'is-dirty' : 'is-clean'}" data-action="save" ${this.corrupt ? 'disabled' : ''} title="保存白板 (Ctrl+S)">${this.dirty ? '保存*' : '保存'}</button>
            <button type="button" class="jc-tb-btn jade-canvas-close-btn" data-action="close" title="关闭白板 (Esc)">×</button>
          </div>
        </div>
        ${corruptBannerHtml}
        ${toastHtml}
        <div class="jade-canvas-stage ${this.connecting ? 'is-connecting' : ''}" style="background-size:${dotStep}px ${dotStep}px;background-position:${bgPos}">
          <div class="jade-canvas-world" style="transform:translate(${this.panX}px, ${this.panY}px) scale(${this.zoom})">
            <svg class="jade-canvas-edges-svg">
              <defs>${markerDefs.join('')}</defs>
              ${edgeSvgs.join('')}
            </svg>
            ${nodesHtml}
            <div class="jade-canvas-edge-labels">${edgeLabels.join('')}</div>
          </div>
          ${emptyHintHtml}
        </div>
        ${edgeBarHtml}
        <div class="jade-canvas-minimap-box">
          ${this.renderMinimapSvg()}
          <div class="jade-canvas-minimap-ctrl">
            <button type="button" class="jc-mm-btn" data-action="zoom-out" title="缩小">−</button>
            <span style="font-variant-numeric:tabular-nums;color:var(--jc-text)">${zoomPct}</span>
            <button type="button" class="jc-mm-btn" data-action="zoom-in" title="放大">+</button>
            <span class="jc-mb-sep"></span>
            <button type="button" class="jc-mm-btn" data-action="fit-view" title="居中适应视图">居中</button>
          </div>
        </div>
        ${this.renderModalHtml()}
      </div>
    `

    this.bindEvents()
    if (this.editingNodeId) {
      const ed = host.querySelector('.jade-canvas-inline-editor, .jade-canvas-group-input') as HTMLElement | null
      if (ed) ed.focus()
    }
  }

  private bindEvents(): void {
    const host = this.host
    if (!host) return

    const selectEl = host.querySelector('.jade-canvas-select') as HTMLSelectElement | null
    if (selectEl) {
      selectEl.onchange = () => {
        if (selectEl.value) void this.loadCanvas(selectEl.value, true)
      }
    }

    host.querySelectorAll('[data-action]').forEach((el) => {
      ;(el as HTMLElement).onclick = (ev) => {
        ev.stopPropagation()
        const act = el.getAttribute('data-action')
        if (act === 'new-canvas') this.openModal('new')
        else if (act === 'reload-canvas' && this.currentPath) void this.loadCanvas(this.currentPath, true)
        else if (act === 'add-text') this.addTextNode()
        else if (act === 'add-file') this.openModal('pick-file')
        else if (act === 'add-group') this.addGroupNode()
        else if (act === 'import-graph') void this.importOneHopGraph()
        else if (act === 'zoom-reset') this.setZoom(1)
        else if (act === 'zoom-in') this.setZoom(this.zoom + 0.15)
        else if (act === 'zoom-out') this.setZoom(this.zoom - 0.15)
        else if (act === 'fit-view') this.fitView(true)
        else if (act === 'undo') this.undo()
        else if (act === 'redo') this.redo()
        else if (act === 'save') void this.save()
        else if (act === 'close') this.getStore()?.CanvasClose?.()
      }
    })

    // Node actions (jump, promote, color, delete)
    host.querySelectorAll('[data-jump-file]').forEach((el) => {
      ;(el as HTMLElement).onclick = (ev) => {
        ev.stopPropagation()
        const p = el.getAttribute('data-jump-file') || ''
        if (p) this.getApp()?.ActCanvasOpenDoc?.(p)
      }
    })
    host.querySelectorAll('[data-promote-node]').forEach((el) => {
      ;(el as HTMLElement).onclick = (ev) => {
        ev.stopPropagation()
        this.selectedNodeId = el.getAttribute('data-promote-node') || ''
        this.openModal('promote')
      }
    })
    host.querySelectorAll('[data-toggle-color]').forEach((el) => {
      ;(el as HTMLElement).onclick = (ev) => {
        ev.stopPropagation()
        const nid = el.getAttribute('data-toggle-color') || ''
        this.colorPopoverNodeId = this.colorPopoverNodeId === nid ? '' : nid
        this.render()
      }
    })
    host.querySelectorAll('[data-set-node-color]').forEach((el) => {
      ;(el as HTMLElement).onclick = (ev) => {
        ev.stopPropagation()
        const nid = el.getAttribute('data-set-node-color') || ''
        const color = el.getAttribute('data-color') || ''
        this.setNodeColor(nid, color)
      }
    })
    host.querySelectorAll('[data-delete-node]').forEach((el) => {
      ;(el as HTMLElement).onclick = (ev) => {
        ev.stopPropagation()
        const nid = el.getAttribute('data-delete-node') || ''
        if (nid) this.deleteNode(nid)
      }
    })

    // Edge selection & editing
    host.querySelectorAll('[data-edge-hit], [data-edge-label]').forEach((el) => {
      ;(el as HTMLElement).onclick = (ev) => {
        ev.stopPropagation()
        const eid = el.getAttribute('data-edge-hit') || el.getAttribute('data-edge-label') || ''
        this.selectedEdgeId = eid
        this.selectedNodeId = ''
        this.colorPopoverNodeId = ''
        this.render()
      }
    })
    const edgeInp = host.querySelector('[data-edge-label-input]') as HTMLInputElement | null
    if (edgeInp) {
      const eid = edgeInp.getAttribute('data-edge-label-input') || ''
      edgeInp.onchange = () => this.setEdgeLabel(eid, edgeInp.value)
      edgeInp.onkeydown = (ev) => {
        if (ev.key === 'Enter') {
          ev.preventDefault()
          this.setEdgeLabel(eid, edgeInp.value)
        }
      }
    }
    host.querySelectorAll('[data-set-edge-color]').forEach((el) => {
      ;(el as HTMLElement).onclick = (ev) => {
        ev.stopPropagation()
        const eid = el.getAttribute('data-set-edge-color') || ''
        const color = el.getAttribute('data-color') || ''
        this.setEdgeColor(eid, color)
      }
    })
    host.querySelectorAll('[data-delete-edge]').forEach((el) => {
      ;(el as HTMLElement).onclick = (ev) => {
        ev.stopPropagation()
        const eid = el.getAttribute('data-delete-edge') || ''
        if (eid) this.deleteEdge(eid)
      }
    })

    // Inline editor commit on blur / Enter (group)
    const ta = host.querySelector('.jade-canvas-inline-editor') as HTMLTextAreaElement | null
    if (ta) {
      ta.onmousedown = (ev) => ev.stopPropagation()
      ta.onblur = () => this.commitInlineEdit()
    }
    const gInp = host.querySelector('.jade-canvas-group-input') as HTMLInputElement | null
    if (gInp) {
      gInp.onmousedown = (ev) => ev.stopPropagation()
      gInp.onblur = () => this.commitInlineEdit()
      gInp.onkeydown = (ev) => {
        if (ev.key === 'Enter') {
          ev.preventDefault()
          this.commitInlineEdit()
        }
      }
    }

    // Modal handlers
    const modalBg = host.querySelector('[data-modal-bg]') as HTMLElement | null
    if (modalBg) {
      modalBg.onclick = (ev) => {
        if (ev.target === modalBg) {
          this.modal = null
          this.modalError = ''
          this.render()
        }
      }
    }
    host.querySelectorAll('[data-modal-cancel]').forEach((el) => {
      ;(el as HTMLElement).onclick = () => {
        this.modal = null
        this.modalError = ''
        this.render()
      }
    })
    const mInp = host.querySelector('[data-modal-input]') as HTMLInputElement | null
    if (mInp) {
      const mKind = mInp.getAttribute('data-modal-input')
      mInp.oninput = () => {
        this.modalInput = mInp.value
        if (mKind === 'pick-file') {
          const listEl = host.querySelector('.jade-canvas-modal-list') as HTMLElement | null
          if (listEl) {
            const q = this.modalInput.trim().toLowerCase()
            const filtered = this.modalPages.filter(
              (p) => !q || p.path.toLowerCase().includes(q) || (p.dtitle || p.title || '').toLowerCase().includes(q),
            )
            listEl.innerHTML =
              filtered.length === 0
                ? `<div style="padding:12px;text-align:center;color:var(--jc-muted);font-size:12px">工作区暂无匹配文档</div>`
                : filtered
                    .slice(0, 40)
                    .map(
                      (p) =>
                        `<button type="button" class="jade-canvas-picker-item" data-pick-doc="${escapeHtml(p.path)}"><span>${escapeHtml(p.dtitle || p.title || p.path)}</span><span style="font-size:11px;color:var(--jc-muted)">${escapeHtml(p.path)}</span></button>`,
                    )
                    .join('')
            this.bindFilePickerButtons()
          }
        }
      }
      mInp.onkeydown = (ev) => {
        if (ev.key === 'Enter' && (mKind === 'new' || mKind === 'promote')) {
          ev.preventDefault()
          const btn = host.querySelector(`[data-modal-confirm="${mKind}"]`) as HTMLButtonElement | null
          btn?.click()
        }
      }
    }
    const newBtn = host.querySelector('[data-modal-confirm="new"]') as HTMLButtonElement | null
    if (newBtn) {
      newBtn.onclick = async () => {
        const preserveDoc = this.modal === 'save-new'
        const res = await this.createCanvas(this.modalInput, preserveDoc)
        if (!res.ok) {
          this.modalError = res.error || '新建失败'
          this.render()
        }
      }
    }
    const promoteBtn = host.querySelector('[data-modal-confirm="promote"]') as HTMLButtonElement | null
    if (promoteBtn) {
      promoteBtn.onclick = async () => {
        const res = await this.promoteNodeToAd(this.selectedNodeId, this.modalInput)
        if (!res.ok) {
          this.modalError = res.error || '转换失败'
          this.render()
        }
      }
    }
    this.bindFilePickerButtons()

    // Minimap click-to-pan
    const mmSvg = host.querySelector('.jade-canvas-minimap-svg') as SVGSVGElement | null
    if (mmSvg && mmSvg.getAttribute('data-scale')) {
      mmSvg.onclick = (ev) => {
        const rect = mmSvg.getBoundingClientRect()
        const mx = ev.clientX - rect.left
        const my = ev.clientY - rect.top
        const scale = Number(mmSvg.getAttribute('data-scale') || '1')
        const minX = Number(mmSvg.getAttribute('data-minx') || '0')
        const minY = Number(mmSvg.getAttribute('data-miny') || '0')
        const offX = Number(mmSvg.getAttribute('data-offx') || '0')
        const offY = Number(mmSvg.getAttribute('data-offy') || '0')
        const wx = (mx - offX) / scale + minX
        const wy = (my - offY) / scale + minY
        const stage = host.querySelector('.jade-canvas-stage') as HTMLElement | null
        const vw = stage?.clientWidth || 1000
        const vh = stage?.clientHeight || 640
        this.panX = Math.round(vw / 2 - wx * this.zoom)
        this.panY = Math.round(vh / 2 - wy * this.zoom)
        this.render()
      }
    }

    // Stage wheel zoom & pan
    const stage = host.querySelector('.jade-canvas-stage') as HTMLElement | null
    if (stage) {
      stage.onwheel = (ev) => {
        ev.preventDefault()
        const factor = ev.deltaY < 0 ? 1.1 : 0.9
        this.setZoom(this.zoom * factor, ev.clientX, ev.clientY)
      }

      stage.onmousedown = (ev) => {
        if (ev.button !== 0) return
        const target = ev.target as HTMLElement
        if (target.closest('.jade-canvas-node-minibar, .jade-canvas-color-pop, button, input, textarea, select')) {
          return
        }

        // 1. Port drag to create directed edge
        const portEl = target.closest('[data-port-node]') as HTMLElement | null
        if (portEl) {
          ev.stopPropagation()
          const fromNode = portEl.getAttribute('data-port-node') || ''
          const fromSide = (portEl.getAttribute('data-side') || 'right') as CanvasSide
          const rect = stage.getBoundingClientRect()
          this.connecting = {
            fromNode,
            fromSide,
            curX: (ev.clientX - rect.left - this.panX) / this.zoom,
            curY: (ev.clientY - rect.top - this.panY) / this.zoom,
          }
          const onMove = (me: MouseEvent) => {
            if (!this.connecting) return
            this.connecting.curX = (me.clientX - rect.left - this.panX) / this.zoom
            this.connecting.curY = (me.clientY - rect.top - this.panY) / this.zoom
            this.render()
          }
          const onUp = (ue: MouseEvent) => {
            window.removeEventListener('mousemove', onMove)
            window.removeEventListener('mouseup', onUp)
            const conn = this.connecting
            this.connecting = null
            if (conn) {
              const hit = document.elementFromPoint(ue.clientX, ue.clientY) as HTMLElement | null
              const hitPort = hit?.closest('[data-port-node]') as HTMLElement | null
              const hitNode = hit?.closest('[data-node-id]') as HTMLElement | null
              const toNode = hitPort?.getAttribute('data-port-node') || hitNode?.getAttribute('data-node-id') || ''
              const toSide = (hitPort?.getAttribute('data-side') || undefined) as CanvasSide | undefined
              if (toNode && toNode !== conn.fromNode) {
                this.connectNodes(conn.fromNode, toNode, {
                  fromSide: conn.fromSide,
                  toSide,
                  label: '引用',
                })
                return
              }
            }
            this.render()
          }
          window.addEventListener('mousemove', onMove)
          window.addEventListener('mouseup', onUp)
          this.render()
          return
        }

        // 2. Corner resize handle
        const resizeEl = target.closest('[data-resize-node]') as HTMLElement | null
        if (resizeEl) {
          ev.stopPropagation()
          const nid = resizeEl.getAttribute('data-resize-node') || ''
          const node = this.doc.nodes.find((n) => n.id === nid)
          if (!node) return
          const startX = ev.clientX
          const startY = ev.clientY
          const origW = node.width
          const origH = node.height
          let pushed = false
          const onMove = (me: MouseEvent) => {
            const dx = (me.clientX - startX) / this.zoom
            const dy = (me.clientY - startY) / this.zoom
            if (!pushed && (Math.abs(dx) > 2 || Math.abs(dy) > 2)) {
              this.pushUndoSnapshot()
              pushed = true
            }
            const cur = this.doc.nodes.find((n) => n.id === nid)
            if (cur) {
              cur.width = Math.max(160, Math.round(origW + dx))
              cur.height = Math.max(100, Math.round(origH + dy))
              this.render()
            }
          }
          const onUp = () => {
            window.removeEventListener('mousemove', onMove)
            window.removeEventListener('mouseup', onUp)
          }
          window.addEventListener('mousemove', onMove)
          window.addEventListener('mouseup', onUp)
          return
        }

        // 3. Node drag move
        const nodeEl = target.closest('[data-node-id]') as HTMLElement | null
        if (nodeEl) {
          ev.stopPropagation()
          const nid = nodeEl.getAttribute('data-node-id') || ''
          const node = this.doc.nodes.find((n) => n.id === nid)
          if (!node) return
          if (this.editingNodeId && this.editingNodeId !== nid) this.commitInlineEdit()
          if (this.selectedNodeId !== nid || this.selectedEdgeId !== '') {
            this.selectedNodeId = nid
            this.selectedEdgeId = ''
            this.colorPopoverNodeId = ''
            this.render()
          }
          const startX = ev.clientX
          const startY = ev.clientY
          const origX = node.x
          const origY = node.y
          let pushed = false
          const onMove = (me: MouseEvent) => {
            const dx = (me.clientX - startX) / this.zoom
            const dy = (me.clientY - startY) / this.zoom
            if (!pushed && (Math.abs(dx) > 3 || Math.abs(dy) > 3)) {
              this.pushUndoSnapshot()
              pushed = true
            }
            if (pushed) {
              const cur = this.doc.nodes.find((n) => n.id === nid)
              if (cur) {
                cur.x = Math.round(origX + dx)
                cur.y = Math.round(origY + dy)
                this.render()
              }
            }
          }
          const onUp = () => {
            window.removeEventListener('mousemove', onMove)
            window.removeEventListener('mouseup', onUp)
          }
          window.addEventListener('mousemove', onMove)
          window.addEventListener('mouseup', onUp)
          return
        }

        // 4. Empty space click -> deselect & pan canvas
        if (this.editingNodeId) this.commitInlineEdit()
        if (this.selectedNodeId || this.selectedEdgeId || this.colorPopoverNodeId) {
          this.selectedNodeId = ''
          this.selectedEdgeId = ''
          this.colorPopoverNodeId = ''
          this.render()
        }
        const startX = ev.clientX
        const startY = ev.clientY
        const origPanX = this.panX
        const origPanY = this.panY
        stage.classList.add('is-panning')
        const onMove = (me: MouseEvent) => {
          this.panX = Math.round(origPanX + (me.clientX - startX))
          this.panY = Math.round(origPanY + (me.clientY - startY))
          this.render()
        }
        const onUp = () => {
          stage.classList.remove('is-panning')
          window.removeEventListener('mousemove', onMove)
          window.removeEventListener('mouseup', onUp)
        }
        window.addEventListener('mousemove', onMove)
        window.addEventListener('mouseup', onUp)
      }

      // Double-click text card or group tab for inline edit
      stage.ondblclick = (ev) => {
        const target = ev.target as HTMLElement
        const gTab = target.closest('[data-group-tab]') as HTMLElement | null
        if (gTab) {
          ev.stopPropagation()
          this.editingNodeId = gTab.getAttribute('data-group-tab') || ''
          this.selectedNodeId = this.editingNodeId
          this.render()
          return
        }
        const cardBody = target.closest('[data-card-body]') as HTMLElement | null
        if (cardBody) {
          ev.stopPropagation()
          this.editingNodeId = cardBody.getAttribute('data-card-body') || ''
          this.selectedNodeId = this.editingNodeId
          this.render()
        }
      }
    }
  }

  private bindFilePickerButtons(): void {
    if (!this.host) return
    this.host.querySelectorAll('[data-pick-doc]').forEach((el) => {
      ;(el as HTMLElement).onclick = () => {
        const p = el.getAttribute('data-pick-doc') || ''
        this.modal = null
        this.modalError = ''
        if (p) void this.addFileNode(p)
      }
    })
  }
}

export function installAutoCanvasBridge(): void {
  const g = globalThis as any
  if (g.__autoJadeCanvasEngine) return
  const ctrl = new AutoCanvasController()
  g.__autoJadeCanvasEngine = ctrl
  if (typeof window !== 'undefined') {
    window.addEventListener(
      'keydown',
      (e: KeyboardEvent) => {
        ctrl.handleKeyDown(e)
      },
      true,
    )
  }
}
