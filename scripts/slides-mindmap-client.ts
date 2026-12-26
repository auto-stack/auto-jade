// slides-mindmap-client.ts — PLAN-070 AutoSlides Immersive Presentation Engine & Interactive Mindmap View.
//
// Strict invariants:
//   - 100% pure read-only in-memory projection over active EditorStore buffer (active_body / active_title / active_dirty).
//   - ZERO disk writes, ZERO backend mutations, ZERO active_rev or dirty mutations.
//   - Fence-aware parsing & strict HTML escaping (via ./slides-mindmap-core) -> zero XSS.
//   - Layered Escape: Overview grid closes first -> AutoSlides/Mindmap closes next -> focus returns cleanly to .cm-content.

import {
  escapeHtml,
  layoutMindmapTree,
  parseMindmapTree,
  parseSlidesDocument,
  type MindmapLayout,
  type MindmapNode,
  type SlidesDocument,
} from './slides-mindmap-core'

const STYLE_ID = 'jade-slides-mindmap-styles'

const BRANCH_COLORS_DARK = ['#10b981', '#6366f1', '#f59e0b', '#06b6d4', '#f43f5e', '#a855f7']
const BRANCH_COLORS_LIGHT = ['#059669', '#4f46e5', '#d97706', '#0891b2', '#e11d48', '#7c3aed']

function unrefVal<T>(v: any): T {
  if (v && typeof v === 'object' && 'value' in v) return v.value as T
  return v as T
}

function branchColor(branchIndex: number, isDark: boolean): string {
  const palette = isDark ? BRANCH_COLORS_DARK : BRANCH_COLORS_LIGHT
  if (branchIndex < 0) return isDark ? '#6366f1' : '#4f46e5'
  return palette[branchIndex % palette.length]
}

function formatElapsed(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  const mm = String(Math.floor(s / 60)).padStart(2, '0')
  const ss = String(s % 60).padStart(2, '0')
  return `${mm}:${ss}`
}

function computeLineUtf16RangeForCm(text: string, line1: number): { from: number; to: number } {
  // CodeMirror 6 normalizes CRLF to LF in its internal state.doc.
  const norm = String(text ?? '').replace(/\r\n/g, '\n')
  const targetLine = Math.max(1, Number(line1) || 1)
  let lineNo = 1
  let offset = 0
  while (lineNo < targetLine && offset < norm.length) {
    const nl = norm.indexOf('\n', offset)
    if (nl < 0) {
      offset = norm.length
      break
    }
    offset = nl + 1
    lineNo++
  }
  const endNl = norm.indexOf('\n', offset)
  const lineEnd = endNl < 0 ? norm.length : endNl
  return { from: offset, to: Math.min(lineEnd, offset + 48) }
}

function ensureStyles(): void {
  if (typeof document === 'undefined') return
  if (document.getElementById(STYLE_ID)) return
  const st = document.createElement('style')
  st.id = STYLE_ID
  st.textContent = `
/* ========== PLAN-070 AutoSlides Immersive Presentation Mode ========== */
.jade-slides-shell {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  user-select: text;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  transition: background-color 0.2s ease, color 0.2s ease;
}
.jade-slides-shell[data-slide-theme="dark"] {
  --sl-bg: #0f111a;
  --sl-bg-grad: radial-gradient(ellipse at 50% 0%, rgba(99, 102, 241, 0.12), transparent 62%);
  --sl-topbar-bg: rgba(15, 17, 26, 0.92);
  --sl-card-bg: #151826;
  --sl-card-border: #262b42;
  --sl-card-shadow: 0 24px 64px rgba(0, 0, 0, 0.55);
  --sl-text: #f1f5f9;
  --sl-text-muted: #94a3b8;
  --sl-text-soft: #cbd5e1;
  --sl-accent: #818cf8;
  --sl-accent-strong: #6366f1;
  --sl-accent-bg: rgba(99, 102, 241, 0.16);
  --sl-code-bg: #0c0e17;
  --sl-code-border: #242942;
  --sl-code-text: #e2e8f0;
  --sl-pill-bg: rgba(30, 35, 56, 0.9);
  --sl-pill-border: #2c3350;
  --sl-control-bg: rgba(21, 24, 38, 0.94);
  --sl-control-border: #2a314d;
  --sl-control-hover: rgba(99, 102, 241, 0.2);
  --sl-divider: #262c45;
  --sl-dirty-bg: rgba(16, 185, 129, 0.14);
  --sl-dirty-border: rgba(52, 211, 153, 0.36);
  --sl-dirty-text: #6ee7b7;
  --sl-dirty-dot: #10b981;
  --sl-notes-bg: rgba(12, 14, 23, 0.96);
  --sl-overview-backdrop: rgba(9, 11, 18, 0.88);
  --sl-thumb-bg: #171b2b;
  --sl-thumb-border: #28304d;
}
.jade-slides-shell[data-slide-theme="light"] {
  --sl-bg: #f4f6fb;
  --sl-bg-grad: radial-gradient(ellipse at 50% 0%, rgba(79, 70, 229, 0.08), transparent 62%);
  --sl-topbar-bg: rgba(255, 255, 255, 0.92);
  --sl-card-bg: #ffffff;
  --sl-card-border: #dce3f0;
  --sl-card-shadow: 0 20px 50px rgba(15, 23, 42, 0.08);
  --sl-text: #0f172a;
  --sl-text-muted: #64748b;
  --sl-text-soft: #334155;
  --sl-accent: #4f46e5;
  --sl-accent-strong: #4338ca;
  --sl-accent-bg: rgba(79, 70, 229, 0.1);
  --sl-code-bg: #f8fafc;
  --sl-code-border: #e2e8f0;
  --sl-code-text: #1e293b;
  --sl-pill-bg: #f1f5f9;
  --sl-pill-border: #cbd5e1;
  --sl-control-bg: rgba(255, 255, 255, 0.96);
  --sl-control-border: #cbd5e1;
  --sl-control-hover: rgba(79, 70, 229, 0.1);
  --sl-divider: #e2e8f0;
  --sl-dirty-bg: #ecfdf5;
  --sl-dirty-border: #6ee7b7;
  --sl-dirty-text: #047857;
  --sl-dirty-dot: #10b981;
  --sl-notes-bg: #ffffff;
  --sl-overview-backdrop: rgba(241, 245, 249, 0.92);
  --sl-thumb-bg: #ffffff;
  --sl-thumb-border: #cbd5e1;
}
.jade-slides-shell {
  background-color: var(--sl-bg);
  background-image: var(--sl-bg-grad);
  color: var(--sl-text);
}

.jade-slides-topbar {
  height: 48px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 20px;
  background: var(--sl-topbar-bg);
  border-bottom: 1px solid var(--sl-divider);
  gap: 12px;
}
.jade-slides-topbar-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.jade-slides-brand-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--sl-accent);
  flex-shrink: 0;
}
.jade-slides-brand-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--sl-text);
  white-space: nowrap;
}
.jade-slides-badge {
  font-size: 11px;
  font-weight: 500;
  padding: 2px 8px;
  border-radius: 6px;
  background: var(--sl-pill-bg);
  border: 1px solid var(--sl-pill-border);
  color: var(--sl-text-muted);
  white-space: nowrap;
}
.jade-slides-doc-name {
  font-size: 12px;
  color: var(--sl-text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 280px;
}
.jade-slides-topbar-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
.jade-slides-top-btn {
  height: 28px;
  padding: 0 10px;
  border-radius: 7px;
  border: 1px solid var(--sl-pill-border);
  background: var(--sl-pill-bg);
  color: var(--sl-text-soft);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  transition: background 0.15s, border-color 0.15s, color 0.15s;
}
.jade-slides-top-btn:hover {
  background: var(--sl-control-hover);
  border-color: var(--sl-accent);
  color: var(--sl-text);
}

.jade-slides-stage {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 24px 32px 16px;
  overflow: hidden;
  position: relative;
}
.jade-slides-card {
  position: relative;
  width: 100%;
  max-width: 960px;
  min-height: 420px;
  max-height: 100%;
  background: var(--sl-card-bg);
  border: 1px solid var(--sl-card-border);
  border-radius: 16px;
  box-shadow: var(--sl-card-shadow);
  padding: 44px 54px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  overflow-y: auto;
}
.jade-slides-dirty-pill {
  position: absolute;
  top: 20px;
  right: 22px;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 12px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 500;
  background: var(--sl-dirty-bg);
  border: 1px solid var(--sl-dirty-border);
  color: var(--sl-dirty-text);
  z-index: 2;
}
.jade-slides-dirty-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: var(--sl-dirty-dot);
  box-shadow: 0 0 8px var(--sl-dirty-dot);
}
.jade-slides-body {
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.jade-slide-h1 {
  font-size: 36px;
  line-height: 1.25;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--sl-text);
  margin: 0;
  padding-right: 170px;
}
.jade-slide-h2 {
  font-size: 30px;
  line-height: 1.3;
  font-weight: 700;
  letter-spacing: -0.015em;
  color: var(--sl-text);
  margin: 0;
  padding-right: 170px;
}
.jade-slide-h3 {
  font-size: 22px;
  line-height: 1.35;
  font-weight: 600;
  color: var(--sl-text);
  margin: 0;
}
.jade-slide-h4 {
  font-size: 18px;
  line-height: 1.4;
  font-weight: 600;
  color: var(--sl-accent);
  margin: 0;
}
.jade-slide-p {
  font-size: 18px;
  line-height: 1.7;
  color: var(--sl-text-soft);
  margin: 0;
}
.jade-slide-list,
.jade-slide-olist {
  margin: 0;
  padding-left: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 13px;
}
.jade-slide-li {
  position: relative;
  padding-left: 22px;
  font-size: 19px;
  line-height: 1.6;
  color: var(--sl-text-soft);
}
.jade-slide-li::before {
  content: "";
  position: absolute;
  left: 3px;
  top: 11px;
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: var(--sl-accent);
}
.jade-slide-li.jade-slide-task {
  padding-left: 0;
  display: flex;
  align-items: flex-start;
  gap: 10px;
}
.jade-slide-li.jade-slide-task::before {
  display: none;
}
.jade-slide-check {
  width: 19px;
  height: 19px;
  margin-top: 5px;
  border-radius: 5px;
  border: 1.5px solid var(--sl-accent);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 700;
  color: #fff;
  flex-shrink: 0;
}
.jade-slide-task.is-done .jade-slide-check {
  background: var(--sl-accent-strong);
  border-color: var(--sl-accent-strong);
}
.jade-slide-task.is-done > span:last-child {
  text-decoration: line-through;
  opacity: 0.7;
}
.jade-slide-olist {
  counter-reset: sl-ol;
}
.jade-slide-oli {
  counter-increment: sl-ol;
  position: relative;
  padding-left: 30px;
  font-size: 19px;
  line-height: 1.6;
  color: var(--sl-text-soft);
}
.jade-slide-oli::before {
  content: counter(sl-ol) ".";
  position: absolute;
  left: 0;
  top: 0;
  font-weight: 700;
  color: var(--sl-accent);
}
.jade-slide-quote {
  margin: 0;
  padding: 12px 18px;
  border-left: 3.5px solid var(--sl-accent);
  background: var(--sl-accent-bg);
  border-radius: 0 10px 10px 0;
  font-size: 17px;
  color: var(--sl-text);
}
.jade-slide-quote p {
  margin: 0;
  line-height: 1.6;
}
.jade-slide-code-wrap {
  position: relative;
  background: var(--sl-code-bg);
  border: 1px solid var(--sl-code-border);
  border-radius: 12px;
  overflow: hidden;
}
.jade-slide-code-lang {
  position: absolute;
  top: 8px;
  right: 12px;
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  padding: 2px 8px;
  border-radius: 5px;
  background: var(--sl-pill-bg);
  border: 1px solid var(--sl-pill-border);
  color: var(--sl-accent);
}
.jade-slide-code {
  margin: 0;
  padding: 20px 24px;
  overflow-x: auto;
  font-family: "JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 15px;
  line-height: 1.65;
  color: var(--sl-code-text);
}
.jade-slide-inline-code {
  font-family: "JetBrains Mono", ui-monospace, monospace;
  font-size: 0.88em;
  padding: 2px 6px;
  border-radius: 5px;
  background: var(--sl-code-bg);
  border: 1px solid var(--sl-code-border);
  color: var(--sl-accent);
}
.jade-slide-wikilink {
  display: inline-flex;
  align-items: center;
  padding: 1px 8px;
  border-radius: 999px;
  background: var(--sl-accent-bg);
  border: 1px solid rgba(129, 140, 248, 0.35);
  color: var(--sl-accent);
  font-weight: 500;
  font-size: 0.92em;
}
.jade-slide-link {
  color: var(--sl-accent);
  text-decoration: underline;
  text-underline-offset: 3px;
}
.jade-slide-table-wrap {
  overflow-x: auto;
  border: 1px solid var(--sl-code-border);
  border-radius: 10px;
}
.jade-slide-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 15px;
}
.jade-slide-table th,
.jade-slide-table td {
  padding: 10px 14px;
  text-align: left;
  border-bottom: 1px solid var(--sl-code-border);
}
.jade-slide-table th {
  background: var(--sl-code-bg);
  color: var(--sl-text);
  font-weight: 600;
}
.jade-slide-table td {
  color: var(--sl-text-soft);
}

/* Floating Presenter Control Bar */
.jade-slides-footer {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 4px 20px 14px;
}
.jade-slides-controls {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  background: var(--sl-control-bg);
  border: 1px solid var(--sl-control-border);
  border-radius: 12px;
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.22);
  font-size: 13px;
  color: var(--sl-text-soft);
}
.jade-slides-ctrl-btn {
  height: 30px;
  padding: 0 10px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--sl-text-soft);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
  transition: background 0.15s, color 0.15s;
}
.jade-slides-ctrl-btn:hover:not(:disabled) {
  background: var(--sl-control-hover);
  color: var(--sl-text);
}
.jade-slides-ctrl-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
.jade-slides-ctrl-btn.is-active {
  background: var(--sl-accent-bg);
  color: var(--sl-accent);
  font-weight: 600;
}
.jade-slides-ctrl-sep {
  width: 1px;
  height: 16px;
  background: var(--sl-divider);
  margin: 0 2px;
}
.jade-slides-page-ind {
  font-weight: 600;
  color: var(--sl-text);
  padding: 0 4px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.jade-slides-timer {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 0 6px;
  color: var(--sl-text-muted);
  font-variant-numeric: tabular-nums;
  font-size: 13px;
  white-space: nowrap;
}
.jade-slides-note-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: #10b981;
}

/* Speaker Notes Drawer */
.jade-slides-notes-drawer {
  width: 100%;
  flex-shrink: 0;
  background: var(--sl-notes-bg);
  border-top: 1px solid var(--sl-divider);
  padding: 12px 28px;
  display: flex;
  align-items: flex-start;
  gap: 10px;
  max-height: 132px;
  overflow-y: auto;
}
.jade-slides-notes-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--sl-accent);
  white-space: nowrap;
  flex-shrink: 0;
}
.jade-slides-notes-text {
  font-size: 13.5px;
  line-height: 1.6;
  color: var(--sl-text-soft);
  white-space: pre-wrap;
}

/* Bottom Progress Bar */
.jade-slides-progress-track {
  width: 100%;
  height: 3px;
  background: var(--sl-divider);
  flex-shrink: 0;
}
.jade-slides-progress-fill {
  height: 100%;
  background: linear-gradient(90deg, #6366f1, #8b5cf6, #10b981);
  transition: width 0.2s ease;
}

/* Slide Thumbnail Overview Grid */
.jade-slides-overview {
  position: absolute;
  inset: 48px 0 0 0;
  z-index: 20;
  background: var(--sl-overview-backdrop);
  backdrop-filter: blur(8px);
  display: flex;
  flex-direction: column;
  padding: 24px 36px;
  overflow-y: auto;
}
.jade-slides-overview-hdr {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 18px;
}
.jade-slides-overview-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--sl-text);
}
.jade-slides-overview-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 16px;
  width: 100%;
  max-width: 1120px;
  margin: 0 auto;
}
.jade-slides-thumb {
  display: flex;
  flex-direction: column;
  text-align: left;
  padding: 16px 18px;
  border-radius: 12px;
  background: var(--sl-thumb-bg);
  border: 1.5px solid var(--sl-thumb-border);
  cursor: pointer;
  min-height: 132px;
  gap: 8px;
  transition: border-color 0.15s, transform 0.15s, box-shadow 0.15s;
}
.jade-slides-thumb:hover {
  border-color: var(--sl-accent);
  transform: translateY(-2px);
}
.jade-slides-thumb.is-active {
  border-color: var(--sl-accent-strong);
  box-shadow: 0 0 0 3px var(--sl-accent-bg);
}
.jade-slides-thumb-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.jade-slides-thumb-num {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 6px;
  background: var(--sl-accent-bg);
  color: var(--sl-accent);
}
.jade-slides-thumb-note-tag {
  font-size: 11px;
  color: var(--sl-dirty-text);
}
.jade-slides-thumb-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--sl-text);
  line-height: 1.35;
}
.jade-slides-thumb-summary {
  font-size: 12.5px;
  color: var(--sl-text-muted);
  line-height: 1.5;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* ========== PLAN-070 Interactive Document Mindmap View ========== */
.jade-mm-shell {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  user-select: none;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
}
.jade-mm-shell[data-mm-theme="dark"] {
  --mm-bg: #0f111a;
  --mm-dot: rgba(148, 163, 184, 0.18);
  --mm-topbar-bg: rgba(15, 17, 26, 0.94);
  --mm-divider: #222840;
  --mm-text: #f1f5f9;
  --mm-text-muted: #94a3b8;
  --mm-node-bg: #151826;
  --mm-node-leaf-bg: #131624;
  --mm-node-leaf-border: #2c3350;
  --mm-node-shadow: 0 6px 20px rgba(0, 0, 0, 0.35);
  --mm-tooltip-bg: #1e2438;
  --mm-tooltip-border: #384166;
  --mm-tooltip-text: #e2e8f0;
  --mm-ctrl-bg: rgba(21, 24, 38, 0.94);
  --mm-ctrl-border: #2c3452;
  --mm-ctrl-hover: rgba(99, 102, 241, 0.2);
  --mm-dirty-bg: rgba(16, 185, 129, 0.14);
  --mm-dirty-border: rgba(52, 211, 153, 0.36);
  --mm-dirty-text: #6ee7b7;
}
.jade-mm-shell[data-mm-theme="light"] {
  --mm-bg: #f8fafc;
  --mm-dot: rgba(100, 116, 139, 0.24);
  --mm-topbar-bg: rgba(255, 255, 255, 0.94);
  --mm-divider: #e2e8f0;
  --mm-text: #0f172a;
  --mm-text-muted: #64748b;
  --mm-node-bg: #ffffff;
  --mm-node-leaf-bg: #ffffff;
  --mm-node-leaf-border: #cbd5e1;
  --mm-node-shadow: 0 4px 16px rgba(15, 23, 42, 0.08);
  --mm-tooltip-bg: #0f172a;
  --mm-tooltip-border: #1e293b;
  --mm-tooltip-text: #f8fafc;
  --mm-ctrl-bg: rgba(255, 255, 255, 0.96);
  --mm-ctrl-border: #cbd5e1;
  --mm-ctrl-hover: rgba(79, 70, 229, 0.1);
  --mm-dirty-bg: #ecfdf5;
  --mm-dirty-border: #6ee7b7;
  --mm-dirty-text: #047857;
}
.jade-mm-shell {
  background-color: var(--mm-bg);
  color: var(--mm-text);
}
.jade-mm-topbar {
  height: 48px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 20px;
  background: var(--mm-topbar-bg);
  border-bottom: 1px solid var(--mm-divider);
  gap: 12px;
  z-index: 5;
}
.jade-mm-topbar-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.jade-mm-brand-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--mm-text);
  white-space: nowrap;
}
.jade-mm-pill {
  font-size: 11px;
  font-weight: 500;
  padding: 2px 8px;
  border-radius: 6px;
  background: var(--mm-ctrl-bg);
  border: 1px solid var(--mm-ctrl-border);
  color: var(--mm-text-muted);
  white-space: nowrap;
}
.jade-mm-dirty-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
  font-weight: 500;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--mm-dirty-bg);
  border: 1px solid var(--mm-dirty-border);
  color: var(--mm-dirty-text);
  white-space: nowrap;
}
.jade-mm-dirty-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: #10b981;
  box-shadow: 0 0 7px rgba(16, 185, 129, 0.8);
  flex-shrink: 0;
}
.jade-mm-topbar-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
.jade-mm-top-btn {
  height: 28px;
  padding: 0 10px;
  border-radius: 7px;
  border: 1px solid var(--mm-ctrl-border);
  background: var(--mm-ctrl-bg);
  color: var(--mm-text);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  transition: background 0.15s, border-color 0.15s;
}
.jade-mm-top-btn:hover {
  background: var(--mm-ctrl-hover);
  border-color: #6366f1;
}

.jade-mm-viewport {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  cursor: grab;
  background-image: radial-gradient(var(--mm-dot) 1.25px, transparent 1.25px);
  background-size: 22px 22px;
}
.jade-mm-viewport.is-dragging {
  cursor: grabbing;
}
.jade-mm-stage {
  position: absolute;
  left: 0;
  top: 0;
  transform-origin: 0 0;
  will-change: transform;
}
.jade-mm-svg {
  position: absolute;
  left: 0;
  top: 0;
  pointer-events: none;
  overflow: visible;
}
.jade-mm-nodes {
  position: absolute;
  left: 0;
  top: 0;
}
.jade-mm-node {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 14px;
  border-radius: 999px;
  cursor: pointer;
  box-sizing: border-box;
  font-size: 13.5px;
  font-weight: 500;
  color: var(--mm-text);
  background: var(--mm-node-bg);
  border: 1.5px solid var(--mm-node-leaf-border);
  box-shadow: var(--mm-node-shadow);
  transition: transform 0.14s ease, box-shadow 0.14s ease, border-color 0.14s ease;
  white-space: nowrap;
}
.jade-mm-node-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 100%;
}
.jade-mm-node.is-root {
  background: linear-gradient(135deg, #6366f1 0%, #4f46e5 100%);
  border: 1.5px solid #818cf8;
  color: #ffffff;
  font-size: 15px;
  font-weight: 700;
  box-shadow: 0 8px 28px rgba(99, 102, 241, 0.38);
}
.jade-mm-node.is-branch {
  border-color: var(--mm-branch);
  font-weight: 600;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.02), var(--mm-node-shadow);
}
.jade-mm-node.is-leaf {
  background: var(--mm-node-leaf-bg);
  font-size: 13px;
}
.jade-mm-node:hover {
  transform: translateY(-1px);
  border-color: var(--mm-branch, #6366f1);
  box-shadow: 0 0 0 3px var(--mm-branch-glow, rgba(99, 102, 241, 0.25)), var(--mm-node-shadow);
  z-index: 10;
}
.jade-mm-tooltip {
  position: absolute;
  bottom: calc(100% + 9px);
  left: 50%;
  transform: translateX(-50%) translateY(2px);
  padding: 5px 10px;
  border-radius: 7px;
  background: var(--mm-tooltip-bg);
  border: 1px solid var(--mm-tooltip-border);
  color: var(--mm-tooltip-text);
  font-size: 11.5px;
  font-weight: 500;
  white-space: nowrap;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.14s ease, transform 0.14s ease;
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.28);
  z-index: 30;
}
.jade-mm-node:hover .jade-mm-tooltip {
  opacity: 1;
  transform: translateX(-50%) translateY(0);
}
.jade-mm-collapse-btn {
  position: absolute;
  height: 22px;
  min-width: 22px;
  padding: 0 6px;
  border-radius: 999px;
  border: 1.5px solid var(--mm-branch, #6366f1);
  background: var(--mm-node-bg);
  color: var(--mm-branch, #6366f1);
  font-size: 11px;
  font-weight: 700;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  z-index: 8;
  transition: transform 0.12s ease, background 0.12s ease, color 0.12s ease;
}
.jade-mm-collapse-btn:hover {
  transform: scale(1.08);
  background: var(--mm-branch, #6366f1);
  color: #ffffff;
}
.jade-mm-collapse-btn.is-collapsed {
  background: var(--mm-branch-soft, rgba(245, 158, 11, 0.18));
  color: var(--mm-branch, #f59e0b);
  padding: 0 8px;
}
.jade-mm-collapse-btn.is-collapsed:hover {
  background: var(--mm-branch, #f59e0b);
  color: #ffffff;
}

.jade-mm-zoom-bar {
  position: absolute;
  right: 20px;
  bottom: 20px;
  z-index: 15;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 10px;
  border-radius: 10px;
  background: var(--mm-ctrl-bg);
  border: 1px solid var(--mm-ctrl-border);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.22);
  font-size: 12.5px;
  color: var(--mm-text);
}
.jade-mm-zoom-btn {
  height: 26px;
  min-width: 26px;
  padding: 0 8px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--mm-text);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.jade-mm-zoom-btn:hover {
  background: var(--mm-ctrl-hover);
}
.jade-mm-zoom-pct {
  min-width: 44px;
  text-align: center;
  font-variant-numeric: tabular-nums;
  font-size: 12px;
  color: var(--mm-text-muted);
}
.jade-mm-zoom-sep {
  width: 1px;
  height: 14px;
  background: var(--mm-divider);
  margin: 0 3px;
}
.jade-mm-hint {
  position: absolute;
  left: 20px;
  bottom: 22px;
  z-index: 10;
  font-size: 12px;
  color: var(--mm-text-muted);
  background: var(--mm-ctrl-bg);
  border: 1px solid var(--mm-ctrl-border);
  padding: 5px 11px;
  border-radius: 8px;
}
`
  document.head.appendChild(st)
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return `rgba(99, 102, 241, ${alpha})`
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

class SlidesMindmapEngine {
  // AutoSlides state
  private slidesDoc: SlidesDocument | null = null
  private slideIndex = 0
  private overviewOpen = false
  private notesOpen = false
  private slideTheme: 'dark' | 'light' = 'dark'
  private slideThemeManual = false
  private lastAppDark: boolean | null = null
  private timerStartMs = 0
  private timerHandle: ReturnType<typeof setInterval> | null = null

  // Mindmap state
  private mmRoot: MindmapNode | null = null
  private mmLayout: MindmapLayout | null = null
  private mmDocKey = ''
  private mmCollapsedIds = new Set<string>()
  private mmScale = 1
  private mmPanX = 0
  private mmPanY = 0
  private mmAutoFitPending = true
  private mmDragging = false
  private mmDragStartX = 0
  private mmDragStartY = 0
  private mmDragOriginPanX = 0
  private mmDragOriginPanY = 0
  private mmDidDragMove = false

  private getStore(): any {
    return (globalThis as any).__autoJadeStore
  }

  private getApp(): any {
    return (globalThis as any).__autoJadeApp
  }

  private isAppDark(): boolean {
    if (typeof document !== 'undefined') {
      return document.documentElement.classList.contains('dark')
    }
    return true
  }

  private readActiveDocSnapshot(): { key: string; path: string; title: string; body: string; dirty: boolean } {
    const st = this.getStore()
    const key = String(unrefVal(st?.active_key) ?? '')
    const path = String(unrefVal(st?.active_path) ?? '')
    const title = String(unrefVal(st?.active_title) ?? '')
    const body = String(unrefVal(st?.active_body) ?? '')
    const dirty = Boolean(unrefVal(st?.active_dirty))
    const fallbackName = path ? path.replace(/\\/g, '/').split('/').pop() ?? path : '未命名文档'
    return {
      key,
      path,
      title: title || fallbackName,
      body,
      dirty,
    }
  }

  // ==================== AutoSlides ====================

  public onSlidesSync(justOpened: boolean): void {
    ensureStyles()
    const st = this.getStore()
    const isOpen = Boolean(unrefVal(st?.slides_open))
    if (!isOpen) {
      this.stopTimer()
      this.overviewOpen = false
      return
    }

    const appDark = this.isAppDark()
    if (justOpened) {
      this.slideIndex = 0
      this.overviewOpen = false
      this.notesOpen = false
      this.slideTheme = appDark ? 'dark' : 'light'
      this.slideThemeManual = false
      this.lastAppDark = appDark
      this.startTimer()
    } else if (this.lastAppDark !== null && this.lastAppDark !== appDark) {
      // Sync with host app theme toggle (e.g. Dark/Light mode switch)
      this.slideTheme = appDark ? 'dark' : 'light'
      this.slideThemeManual = false
      this.lastAppDark = appDark
    }

    const snap = this.readActiveDocSnapshot()
    this.slidesDoc = parseSlidesDocument(snap.body, snap.title)
    const count = this.slidesDoc.slides.length
    if (this.slideIndex >= count) this.slideIndex = Math.max(0, count - 1)
    if (this.slideIndex < 0) this.slideIndex = 0

    // Immediately blur hidden background editor so there is zero focus race before rAF
    if (
      justOpened &&
      typeof document !== 'undefined' &&
      document.activeElement instanceof HTMLElement &&
      !document.activeElement.closest('.jade-slides-overlay')
    ) {
      document.activeElement.blur()
    }

    // Retry once on next frame if Vue hasn't committed host DOM yet
    const focusSlidesShell = () => {
      const shell = document.querySelector('.jade-slides-overlay .jade-slides-shell') as HTMLElement | null
      if (shell) {
        shell.focus({ preventScroll: true })
      }
    }
    if (!this.renderSlides(snap)) {
      requestAnimationFrame(() => {
        if (Boolean(unrefVal(this.getStore()?.slides_open))) {
          this.renderSlides(this.readActiveDocSnapshot())
          if (justOpened) focusSlidesShell()
        }
      })
    } else if (justOpened) {
      focusSlidesShell()
    }
  }

  private startTimer(): void {
    this.stopTimer()
    this.timerStartMs = Date.now()
    this.timerHandle = setInterval(() => {
      const el = document.querySelector('.jade-slides-overlay .jade-slides-timer-val')
      if (el) {
        el.textContent = formatElapsed((Date.now() - this.timerStartMs) / 1000)
      }
    }, 1000)
  }

  private stopTimer(): void {
    if (this.timerHandle !== null) {
      clearInterval(this.timerHandle)
      this.timerHandle = null
    }
  }

  public slidesGoTo(idx: number): void {
    if (!this.slidesDoc) return
    const total = this.slidesDoc.slides.length
    const clamped = Math.max(0, Math.min(total - 1, idx))
    if (clamped !== this.slideIndex || this.overviewOpen) {
      this.slideIndex = clamped
      this.overviewOpen = false
      this.renderSlides(this.readActiveDocSnapshot())
    }
  }

  public slidesStep(delta: number): void {
    this.slidesGoTo(this.slideIndex + delta)
  }

  public slidesToggleOverview(): void {
    this.overviewOpen = !this.overviewOpen
    this.renderSlides(this.readActiveDocSnapshot())
  }

  public slidesToggleNotes(): void {
    this.notesOpen = !this.notesOpen
    this.renderSlides(this.readActiveDocSnapshot())
  }

  public slidesToggleTheme(): void {
    this.slideTheme = this.slideTheme === 'dark' ? 'light' : 'dark'
    this.slideThemeManual = true
    this.renderSlides(this.readActiveDocSnapshot())
  }

  private isExternalModalOrEditableFocused(e: KeyboardEvent, ownOverlaySelector: string): boolean {
    const st = this.getStore()
    const app = this.getApp()
    if (
      Boolean(unrefVal(st?.hybrid_open)) ||
      Boolean(unrefVal(st?.pub_open)) ||
      Boolean(unrefVal(st?.tpl_open)) ||
      Boolean(unrefVal(app?.cmd_open))
    ) {
      return true
    }

    if (typeof document !== 'undefined') {
      const dialogs = Array.from(document.querySelectorAll('[role="dialog"], [role="alertdialog"]')) as HTMLElement[]
      for (const dlg of dialogs) {
        if (dlg.closest(ownOverlaySelector)) continue
        if (dlg.getAttribute('data-state') === 'closed') continue
        const rect = dlg.getBoundingClientRect()
        if (rect.width > 0 && rect.height > 0) return true
      }
    }

    const isEditableEl = (el: EventTarget | null): boolean => {
      if (!(el instanceof HTMLElement)) return false
      const tag = el.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
      // Background .cm-content is covered beneath our overlay; any other contentEditable is live
      if (el.closest('.jade-editor-stage')) return false
      if (el.isContentEditable) return true
      return false
    }

    if (isEditableEl(e.target) || isEditableEl(typeof document !== 'undefined' ? document.activeElement : null)) {
      return true
    }
    return false
  }

  /**
   * Handles keyboard navigation while AutoSlides is open.
   * Returns true if the event was consumed.
   */
  public handleSlidesKeydown(e: KeyboardEvent): boolean {
    const st = this.getStore()
    if (!Boolean(unrefVal(st?.slides_open))) return false

    // Do not intercept when another modal/dialog is open or an editable input/control has focus
    if (this.isExternalModalOrEditableFocused(e, '.jade-slides-overlay')) return false

    // Do not intercept modifier shortcuts (except Escape)
    if (e.ctrlKey || e.metaKey || e.altKey) return false

    const key = e.key
    if (key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      if (this.overviewOpen) {
        this.overviewOpen = false
        this.renderSlides(this.readActiveDocSnapshot())
        return true
      }
      this.stopTimer()
      st?.SlidesClose?.()
      this.focusEditorSoon()
      return true
    }

    if (key === 'ArrowRight' || key === 'PageDown' || key === ' ') {
      e.preventDefault()
      e.stopPropagation()
      if (!this.overviewOpen) this.slidesStep(1)
      return true
    }
    if (key === 'ArrowLeft' || key === 'PageUp') {
      e.preventDefault()
      e.stopPropagation()
      if (!this.overviewOpen) this.slidesStep(-1)
      return true
    }
    if (key === 'Home') {
      e.preventDefault()
      e.stopPropagation()
      this.slidesGoTo(0)
      return true
    }
    if (key === 'End') {
      e.preventDefault()
      e.stopPropagation()
      if (this.slidesDoc) this.slidesGoTo(this.slidesDoc.slides.length - 1)
      return true
    }
    const low = key.toLowerCase()
    if (low === 'o') {
      e.preventDefault()
      e.stopPropagation()
      this.slidesToggleOverview()
      return true
    }
    if (low === 'n') {
      e.preventDefault()
      e.stopPropagation()
      this.slidesToggleNotes()
      return true
    }
    if (low === 't') {
      e.preventDefault()
      e.stopPropagation()
      this.slidesToggleTheme()
      return true
    }
    return false
  }

  private renderSlides(snap: { title: string; path: string; dirty: boolean }): boolean {
    const host = document.querySelector('.jade-slides-host') as HTMLElement | null
    if (!host || !this.slidesDoc) return false

    const slides = this.slidesDoc.slides
    const total = slides.length
    const cur = slides[this.slideIndex] ?? slides[0]
    const pct = total > 0 ? Math.round(((this.slideIndex + 1) / total) * 100) : 100
    const elapsedStr = formatElapsed((Date.now() - this.timerStartMs) / 1000)
    const splitLabel =
      this.slidesDoc.splitMode === 'hr'
        ? '--- 分页'
        : this.slidesDoc.splitMode === 'h2'
          ? 'H2 自动分页'
          : '单页模式'
    const themeLabel = this.slideTheme === 'dark' ? 'Dark' : 'Light'
    const hasNotes = Boolean(cur?.notes && cur.notes.trim().length > 0)

    const overviewHtml = this.overviewOpen
      ? `
        <div class="jade-slides-overview" role="dialog" aria-label="幻灯片总览">
          <div class="jade-slides-overview-hdr">
            <span class="jade-slides-overview-title">全部幻灯片总览（共 ${total} 页 · 点击跳转 · Esc 关闭总览）</span>
            <button type="button" class="jade-slides-top-btn jade-slides-overview-close">关闭总览</button>
          </div>
          <div class="jade-slides-overview-grid">
            ${slides
              .map(
                (s, idx) => `
                  <button type="button"
                          class="jade-slides-thumb${idx === this.slideIndex ? ' is-active' : ''}"
                          data-slide-idx="${idx}">
                    <div class="jade-slides-thumb-top">
                      <span class="jade-slides-thumb-num">${String(idx + 1).padStart(2, '0')}</span>
                      ${s.notes ? `<span class="jade-slides-thumb-note-tag">含演讲备注</span>` : ''}
                    </div>
                    <div class="jade-slides-thumb-title">${escapeHtml(s.title)}</div>
                    <div class="jade-slides-thumb-summary">${escapeHtml(s.summary || '（无正文摘要）')}</div>
                  </button>
                `,
              )
              .join('')}
          </div>
        </div>
      `
      : ''

    const notesDrawerHtml = this.notesOpen
      ? `
        <div class="jade-slides-notes-drawer" role="region" aria-label="演讲备注">
          <span class="jade-slides-notes-label">演讲备注：</span>
          <div class="jade-slides-notes-text">${
            hasNotes
              ? escapeHtml(cur.notes)
              : '（本页暂无演讲备注，可在源码中添加 &lt;!-- note: 备注内容 --&gt;）'
          }</div>
        </div>
      `
      : ''

    host.innerHTML = `
      <div class="jade-slides-shell"
           tabindex="-1"
           data-slide-theme="${this.slideTheme}"
           data-slide-index="${this.slideIndex}"
           data-slide-total="${total}"
           data-overview-open="${this.overviewOpen ? 'true' : 'false'}"
           data-notes-open="${this.notesOpen ? 'true' : 'false'}">
        <div class="jade-slides-topbar">
          <div class="jade-slides-topbar-left">
            <span class="jade-slides-brand-icon" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h20"/><path d="M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3"/><path d="m7 21 5-5 5 5"/></svg>
            </span>
            <span class="jade-slides-brand-title">AutoSlides 沉浸式演示</span>
            <span class="jade-slides-badge">${escapeHtml(themeLabel)}</span>
            <span class="jade-slides-badge">${escapeHtml(splitLabel)}</span>
            <span class="jade-slides-doc-name" title="${escapeHtml(snap.path || snap.title)}">${escapeHtml(snap.title)}</span>
          </div>
          <div class="jade-slides-topbar-right">
            <button type="button" class="jade-slides-top-btn jade-slides-switch-mm" title="切换至文档思维导图">思维导图</button>
            <button type="button" class="jade-slides-top-btn jade-slides-close-top" title="退出 (Esc)" aria-label="退出 AutoSlides">×</button>
          </div>
        </div>

        <div class="jade-slides-stage">
          <article class="jade-slides-card" data-start-line="${cur.startLine}">
            ${
              snap.dirty
                ? `<div class="jade-slides-dirty-pill"><span class="jade-slides-dirty-dot"></span><span>实时同步未保存草稿</span></div>`
                : ''
            }
            <div class="jade-slides-body">${cur.html}</div>
          </article>
        </div>

        <div class="jade-slides-footer">
          <div class="jade-slides-controls" role="toolbar" aria-label="演示控制栏">
            <button type="button" class="jade-slides-ctrl-btn jade-slides-btn-prev" title="上一页 (←)" ${
              this.slideIndex <= 0 ? 'disabled' : ''
            }>‹</button>
            <span class="jade-slides-page-ind">第 ${this.slideIndex + 1} / ${total} 页</span>
            <button type="button" class="jade-slides-ctrl-btn jade-slides-btn-next" title="下一页 (→ / Space)" ${
              this.slideIndex >= total - 1 ? 'disabled' : ''
            }>›</button>
            <span class="jade-slides-ctrl-sep"></span>
            <span class="jade-slides-timer" title="演示计时">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
              <span class="jade-slides-timer-val">${elapsedStr}</span>
            </span>
            <span class="jade-slides-ctrl-sep"></span>
            <button type="button" class="jade-slides-ctrl-btn jade-slides-btn-overview${
              this.overviewOpen ? ' is-active' : ''
            }" title="幻灯片总览 (O)">O 总览</button>
            <button type="button" class="jade-slides-ctrl-btn jade-slides-btn-notes${
              this.notesOpen ? ' is-active' : ''
            }" title="演讲备注 (N)">N 演讲备注${hasNotes ? '<span class="jade-slides-note-dot"></span>' : ''}</button>
            <button type="button" class="jade-slides-ctrl-btn jade-slides-btn-theme" title="切换演示明暗主题 (T)">主题切换</button>
            <span class="jade-slides-ctrl-sep"></span>
            <button type="button" class="jade-slides-ctrl-btn jade-slides-btn-exit" title="退出演示 (Esc)">ESC 退出</button>
          </div>
        </div>

        ${notesDrawerHtml}

        <div class="jade-slides-progress-track">
          <div class="jade-slides-progress-fill" style="width: ${pct}%"></div>
        </div>

        ${overviewHtml}
      </div>
    `

    this.bindSlidesEvents(host)
    return true
  }

  private bindSlidesEvents(host: HTMLElement): void {
    host.querySelector('.jade-slides-btn-prev')?.addEventListener('click', () => this.slidesStep(-1))
    host.querySelector('.jade-slides-btn-next')?.addEventListener('click', () => this.slidesStep(1))
    host.querySelector('.jade-slides-btn-overview')?.addEventListener('click', () => this.slidesToggleOverview())
    host.querySelector('.jade-slides-overview-close')?.addEventListener('click', () => this.slidesToggleOverview())
    host.querySelector('.jade-slides-btn-notes')?.addEventListener('click', () => this.slidesToggleNotes())
    host.querySelector('.jade-slides-btn-theme')?.addEventListener('click', () => this.slidesToggleTheme())

    const exit = () => {
      this.stopTimer()
      this.overviewOpen = false
      this.getStore()?.SlidesClose?.()
      this.focusEditorSoon()
    }
    host.querySelector('.jade-slides-btn-exit')?.addEventListener('click', exit)
    host.querySelector('.jade-slides-close-top')?.addEventListener('click', exit)

    host.querySelector('.jade-slides-switch-mm')?.addEventListener('click', () => {
      this.stopTimer()
      this.overviewOpen = false
      this.getApp()?.ActMindmapOpen?.()
    })

    host.querySelectorAll('.jade-slides-thumb').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number((btn as HTMLElement).dataset.slideIdx ?? '0')
        this.slidesGoTo(idx)
      })
    })
  }

  // ==================== Interactive Mindmap View ====================

  /**
   * Handles Escape key while Mindmap is open (guarded against external dialogs / editable inputs).
   */
  public handleMindmapKeydown(e: KeyboardEvent): boolean {
    const st = this.getStore()
    if (!Boolean(unrefVal(st?.mindmap_open))) return false
    if (this.isExternalModalOrEditableFocused(e, '.jade-mindmap-overlay')) return false
    if (e.ctrlKey || e.metaKey || e.altKey) return false
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      st?.MindmapClose?.()
      this.focusEditorSoon()
      return true
    }
    return false
  }

  public onMindmapSync(justOpened: boolean): void {
    ensureStyles()
    const st = this.getStore()
    const isOpen = Boolean(unrefVal(st?.mindmap_open))
    if (!isOpen) return

    const snap = this.readActiveDocSnapshot()
    const docId = `${snap.key}|${snap.path}`
    if (justOpened || docId !== this.mmDocKey) {
      this.mmDocKey = docId
      if (justOpened) {
        this.mmCollapsedIds.clear()
        this.mmAutoFitPending = true
      }
    }

    this.mmRoot = parseMindmapTree(snap.body, snap.title)
    this.mmLayout = layoutMindmapTree(this.mmRoot, this.mmCollapsedIds)

    // Immediately blur hidden background editor so Escape works without any rAF focus race
    if (
      justOpened &&
      typeof document !== 'undefined' &&
      document.activeElement instanceof HTMLElement &&
      !document.activeElement.closest('.jade-mindmap-overlay')
    ) {
      document.activeElement.blur()
    }

    const focusMmShell = () => {
      const shell = document.querySelector('.jade-mindmap-overlay .jade-mm-shell') as HTMLElement | null
      if (shell) shell.focus({ preventScroll: true })
    }
    if (!this.renderMindmap(snap)) {
      requestAnimationFrame(() => {
        if (Boolean(unrefVal(this.getStore()?.mindmap_open))) {
          this.renderMindmap(this.readActiveDocSnapshot())
          if (justOpened) focusMmShell()
        }
      })
    } else if (justOpened) {
      focusMmShell()
    }
  }

  public mindmapToggleCollapse(nodeId: string): void {
    if (!this.mmRoot || !nodeId) return
    if (this.mmCollapsedIds.has(nodeId)) {
      this.mmCollapsedIds.delete(nodeId)
    } else {
      this.mmCollapsedIds.add(nodeId)
    }
    this.mmLayout = layoutMindmapTree(this.mmRoot, this.mmCollapsedIds)
    this.renderMindmap(this.readActiveDocSnapshot())
  }

  public mindmapExpandAll(): void {
    if (!this.mmRoot) return
    this.mmCollapsedIds.clear()
    this.mmLayout = layoutMindmapTree(this.mmRoot, this.mmCollapsedIds)
    this.mmAutoFitPending = true
    this.renderMindmap(this.readActiveDocSnapshot())
  }

  public mindmapCollapseBranches(): void {
    if (!this.mmRoot) return
    this.mmCollapsedIds.clear()
    for (const ch of this.mmRoot.children) {
      if (ch.children.length > 0) this.mmCollapsedIds.add(ch.id)
    }
    this.mmLayout = layoutMindmapTree(this.mmRoot, this.mmCollapsedIds)
    this.mmAutoFitPending = true
    this.renderMindmap(this.readActiveDocSnapshot())
  }

  public mindmapZoomBy(factor: number, anchorClientX?: number, anchorClientY?: number): void {
    const vp = document.querySelector('.jade-mindmap-overlay .jade-mm-viewport') as HTMLElement | null
    const nextScale = Math.max(0.3, Math.min(2.2, Number((this.mmScale * factor).toFixed(3))))
    if (vp) {
      const rect = vp.getBoundingClientRect()
      const cx = anchorClientX !== undefined ? anchorClientX - rect.left : rect.width / 2
      const cy = anchorClientY !== undefined ? anchorClientY - rect.top : rect.height / 2
      const worldX = (cx - this.mmPanX) / this.mmScale
      const worldY = (cy - this.mmPanY) / this.mmScale
      this.mmScale = nextScale
      this.mmPanX = Math.round(cx - worldX * this.mmScale)
      this.mmPanY = Math.round(cy - worldY * this.mmScale)
    } else {
      this.mmScale = nextScale
    }
    this.applyMindmapTransform()
  }

  public mindmapFitToView(): void {
    const vp = document.querySelector('.jade-mindmap-overlay .jade-mm-viewport') as HTMLElement | null
    if (!vp || !this.mmLayout) return
    const rect = vp.getBoundingClientRect()
    const vw = Math.max(320, rect.width)
    const vh = Math.max(240, rect.height)
    const b = this.mmLayout.bounds
    const pad = 48
    const sx = (vw - pad * 2) / Math.max(1, b.width)
    const sy = (vh - pad * 2) / Math.max(1, b.height)
    const fitScale = Math.max(0.35, Math.min(1.15, Math.min(sx, sy)))
    this.mmScale = Number(fitScale.toFixed(3))
    const cx = b.minX + b.width / 2
    const cy = b.minY + b.height / 2
    this.mmPanX = Math.round(vw / 2 - cx * this.mmScale)
    this.mmPanY = Math.round(vh / 2 - cy * this.mmScale)
    this.mmAutoFitPending = false
    this.applyMindmapTransform()
  }

  private applyMindmapTransform(): void {
    const stage = document.querySelector('.jade-mindmap-overlay .jade-mm-stage') as HTMLElement | null
    if (stage) {
      stage.style.transform = `translate(${this.mmPanX}px, ${this.mmPanY}px) scale(${this.mmScale})`
    }
    const pctEl = document.querySelector('.jade-mindmap-overlay .jade-mm-zoom-pct')
    if (pctEl) {
      pctEl.textContent = `${Math.round(this.mmScale * 100)}%`
    }
  }

  /**
   * Closes Mindmap overlay and jumps the active source editor directly to the exact
   * 1-based source line of the clicked node. Strictly ZERO disk writes and ZERO doc mutation!
   */
  public mindmapJumpToLine(line1: number): void {
    const st = this.getStore()
    const targetLine = Math.max(1, Number(line1) || 1)
    const activeKey = String(unrefVal(st?.active_key) ?? '')
    const activeBody = String(unrefVal(st?.active_body) ?? '')

    st?.MindmapClose?.()

    // Ensure source view is visible if user opened Mindmap from read/preview mode, without mutating doc
    if (Boolean(unrefVal(st?.preview)) || Boolean(unrefVal(st?.read_mode))) {
      try {
        this.getApp()?.ActModeSource?.()
      } catch {}
    }

    const doJump = () => {
      const range = computeLineUtf16RangeForCm(activeBody, targetLine)
      const bridge = (globalThis as any).__autoEditorBridge
      try {
        bridge?.revealRange?.(activeKey, range.from, range.to)
      } catch {}
      try {
        st?.CursorUpdate?.(targetLine, 1)
      } catch {}
      this.focusEditorSoon()
      setTimeout(() => {
        const cmLines = Array.from(document.querySelectorAll('.jade-editor-stage .cm-content .cm-line')) as HTMLElement[]
        const activeLineEl =
          (document.querySelector('.jade-editor-stage .cm-activeLine') as HTMLElement | null) ||
          cmLines[Math.min(cmLines.length - 1, Math.max(0, targetLine - 1))] ||
          null
        if (activeLineEl) {
          activeLineEl.classList.remove('jade-block-pulse')
          void activeLineEl.offsetWidth
          activeLineEl.classList.add('jade-block-pulse')
        }
      }, 60)
    }
    setTimeout(doJump, 24)
  }

  private focusEditorSoon(): void {
    const attempt = () => {
      const cm = document.querySelector('.jade-editor-stage .cm-content') as HTMLElement | null
      if (cm) cm.focus()
    }
    setTimeout(attempt, 0)
    setTimeout(attempt, 45)
  }

  private renderMindmap(snap: { title: string; path: string; dirty: boolean }): boolean {
    const host = document.querySelector('.jade-mindmap-host') as HTMLElement | null
    if (!host || !this.mmLayout) return false

    const isDark = this.isAppDark()
    const theme = isDark ? 'dark' : 'light'
    const layout = this.mmLayout
    const svgW = Math.max(600, layout.bounds.maxX + 80)
    const svgH = Math.max(400, layout.bounds.maxY + 80)

    const edgesSvg = layout.edges
      .map((e) => {
        const color = branchColor(e.branchIndex, isDark)
        return `<path class="jade-mm-edge" data-edge-id="${escapeHtml(e.id)}" data-branch="${
          e.branchIndex
        }" d="${e.d}" stroke="${color}" stroke-width="2.2" fill="none" stroke-linecap="round" />`
      })
      .join('')

    const nodesHtml = layout.nodes
      .map((n) => {
        const color = branchColor(n.branchIndex, isDark)
        const glow = hexToRgba(color, isDark ? 0.28 : 0.2)
        const soft = hexToRgba(color, isDark ? 0.18 : 0.12)
        const roleCls = n.kind === 'root' ? 'is-root' : n.depth === 1 ? 'is-branch' : 'is-leaf'
        const topPx = Math.round(n.y - n.height / 2)

        const collapseBtn = n.hasChildren
          ? `<button type="button"
                     class="jade-mm-collapse-btn${n.collapsed ? ' is-collapsed' : ''}"
                     data-collapse-id="${escapeHtml(n.id)}"
                     data-hidden-count="${n.hiddenDescendantCount}"
                     style="left:${n.x + n.width + 6}px; top:${Math.round(n.y - 11)}px; --mm-branch:${color}; --mm-branch-soft:${soft};"
                     title="${n.collapsed ? `展开 ${n.hiddenDescendantCount} 个子节点` : '折叠子树'}"
                     aria-label="${n.collapsed ? `展开 ${n.hiddenDescendantCount} 个子节点` : '折叠子树'}">${
              n.collapsed ? `+${n.hiddenDescendantCount}` : '−'
            }</button>`
          : ''

        return `
          <div class="jade-mm-node ${roleCls}"
               role="button"
               tabindex="0"
               data-node-id="${escapeHtml(n.id)}"
               data-line="${n.line}"
               data-kind="${n.kind}"
               data-depth="${n.depth}"
               data-branch="${n.branchIndex}"
               style="left:${n.x}px; top:${topPx}px; width:${n.width}px; height:${n.height}px; --mm-branch:${color}; --mm-branch-glow:${glow};">
            <span class="jade-mm-node-label">${escapeHtml(n.label)}</span>
            <span class="jade-mm-tooltip">点击跳转第 ${n.line} 行 ↗</span>
          </div>
          ${collapseBtn}
        `
      })
      .join('')

    host.innerHTML = `
      <div class="jade-mm-shell"
           tabindex="-1"
           data-mm-theme="${theme}"
           data-visible-nodes="${layout.nodes.length}"
           data-total-nodes="${layout.totalNodeCount}">
        <div class="jade-mm-topbar">
          <div class="jade-mm-topbar-left">
            <span style="color:#6366f1;display:inline-flex" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="6" x2="6" y1="3" y2="15"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/></svg>
            </span>
            <span class="jade-mm-brand-title">Mindmap 交互式思维导图</span>
            <span class="jade-mm-pill">${escapeHtml(snap.title)}</span>
            <span class="jade-mm-pill jade-mm-node-count">${layout.nodes.length} / ${layout.totalNodeCount} 节点</span>
            ${
              snap.dirty
                ? `<span class="jade-mm-dirty-pill"><span class="jade-mm-dirty-dot"></span><span>实时同步未保存草稿</span></span>`
                : ''
            }
          </div>
          <div class="jade-mm-topbar-right">
            <button type="button" class="jade-mm-top-btn jade-mm-btn-expand-all">展开全部</button>
            <button type="button" class="jade-mm-top-btn jade-mm-btn-collapse-l1">折叠分支</button>
            <button type="button" class="jade-mm-top-btn jade-mm-switch-slides" title="切换至 AutoSlides 幻灯片演示">幻灯片演示</button>
            <button type="button" class="jade-mm-top-btn jade-mm-close-top" title="关闭 (Esc)" aria-label="关闭思维导图">×</button>
          </div>
        </div>

        <div class="jade-mm-viewport">
          <div class="jade-mm-stage" style="transform: translate(${this.mmPanX}px, ${this.mmPanY}px) scale(${this.mmScale});">
            <svg class="jade-mm-svg" width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}">
              ${edgesSvg}
            </svg>
            <div class="jade-mm-nodes">
              ${nodesHtml}
            </div>
          </div>

          <div class="jade-mm-hint">滚轮缩放 · 拖拽平移 · 点击节点跳转源码行 · Esc 返回编辑</div>

          <div class="jade-mm-zoom-bar" role="toolbar" aria-label="缩放控制">
            <button type="button" class="jade-mm-zoom-btn jade-mm-zoom-out" title="缩小" aria-label="缩小">−</button>
            <span class="jade-mm-zoom-pct">${Math.round(this.mmScale * 100)}%</span>
            <button type="button" class="jade-mm-zoom-btn jade-mm-zoom-in" title="放大" aria-label="放大">+</button>
            <span class="jade-mm-zoom-sep"></span>
            <button type="button" class="jade-mm-zoom-btn jade-mm-zoom-fit" title="适应居中">适应居中</button>
          </div>
        </div>
      </div>
    `

    this.bindMindmapEvents(host)

    if (this.mmAutoFitPending) {
      requestAnimationFrame(() => this.mindmapFitToView())
    }
    return true
  }

  private bindMindmapEvents(host: HTMLElement): void {
    host.querySelector('.jade-mm-close-top')?.addEventListener('click', () => {
      this.getStore()?.MindmapClose?.()
      this.focusEditorSoon()
    })
    host.querySelector('.jade-mm-btn-expand-all')?.addEventListener('click', () => this.mindmapExpandAll())
    host.querySelector('.jade-mm-btn-collapse-l1')?.addEventListener('click', () => this.mindmapCollapseBranches())
    host.querySelector('.jade-mm-switch-slides')?.addEventListener('click', () => {
      this.getApp()?.ActSlidesOpen?.()
    })

    host.querySelector('.jade-mm-zoom-out')?.addEventListener('click', () => this.mindmapZoomBy(0.85))
    host.querySelector('.jade-mm-zoom-in')?.addEventListener('click', () => this.mindmapZoomBy(1.18))
    host.querySelector('.jade-mm-zoom-fit')?.addEventListener('click', () => this.mindmapFitToView())

    // Collapse buttons (stop propagation so they never trigger jump-to-source)
    host.querySelectorAll('.jade-mm-collapse-btn').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => e.stopPropagation())
      btn.addEventListener('click', (e) => {
        e.stopPropagation()
        const id = (btn as HTMLElement).dataset.collapseId ?? ''
        this.mindmapToggleCollapse(id)
      })
    })

    // Node click -> close mindmap & jump to exact 1-based source line
    host.querySelectorAll('.jade-mm-node').forEach((nodeEl) => {
      nodeEl.addEventListener('click', (e) => {
        e.stopPropagation()
        if (this.mmDidDragMove) return
        const lineNo = Number((nodeEl as HTMLElement).dataset.line ?? '1')
        this.mindmapJumpToLine(lineNo)
      })
      nodeEl.addEventListener('keydown', (e) => {
        const ke = e as KeyboardEvent
        if (ke.key === 'Enter' || ke.key === ' ') {
          ke.preventDefault()
          const lineNo = Number((nodeEl as HTMLElement).dataset.line ?? '1')
          this.mindmapJumpToLine(lineNo)
        }
      })
    })

    // Wheel zoom & drag-to-pan on viewport
    const vp = host.querySelector('.jade-mm-viewport') as HTMLElement | null
    if (vp) {
      vp.addEventListener(
        'wheel',
        (e) => {
          e.preventDefault()
          const factor = e.deltaY < 0 ? 1.1 : 0.9
          this.mindmapZoomBy(factor, e.clientX, e.clientY)
        },
        { passive: false },
      )

      vp.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return
        const target = e.target as HTMLElement | null
        if (target?.closest('.jade-mm-zoom-bar') || target?.closest('.jade-mm-collapse-btn')) return
        this.mmDragging = true
        this.mmDidDragMove = false
        this.mmDragStartX = e.clientX
        this.mmDragStartY = e.clientY
        this.mmDragOriginPanX = this.mmPanX
        this.mmDragOriginPanY = this.mmPanY
        vp.classList.add('is-dragging')
      })

      const onMove = (e: PointerEvent) => {
        if (!this.mmDragging) return
        const dx = e.clientX - this.mmDragStartX
        const dy = e.clientY - this.mmDragStartY
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
          this.mmDidDragMove = true
        }
        this.mmPanX = Math.round(this.mmDragOriginPanX + dx)
        this.mmPanY = Math.round(this.mmDragOriginPanY + dy)
        this.applyMindmapTransform()
      }

      const onUp = () => {
        if (!this.mmDragging) return
        this.mmDragging = false
        vp.classList.remove('is-dragging')
        window.removeEventListener('pointerup', onUp)
        setTimeout(() => {
          this.mmDidDragMove = false
        }, 0)
      }

      vp.addEventListener('pointerdown', () => {
        if (this.mmDragging) {
          window.addEventListener('pointerup', onUp)
        }
      })
      vp.addEventListener('pointermove', onMove)
    }
  }
}

export function installSlidesMindmapBridge(): void {
  const g = globalThis as any
  if (!g.__autoJadeSlidesMindmapEngine) {
    g.__autoJadeSlidesMindmapEngine = new SlidesMindmapEngine()
  }
}
