// autoflash-client.ts — PLAN-073 AutoFlash Spaced Repetition Deck & Isolated SM-2 Review Engine.
//
// Drives the full-stage AutoFlash overlay (.jade-flash-overlay -> .jade-flash-host):
//   - GET  /api/flashcards_query  (100% read-only workspace scan + isolated SM-2 merge, ZERO disk writes)
//   - POST /api/flashcard_review  (deterministic fixed-point SM-2 -> <user_data_dir>/flashcards-sm2.json ONLY)
//   - POST /api/flashcard_reset   (clears single card or all SM-2 progress in <user_data_dir> ONLY)
//   - Top header: title, emerald zero-pollution badge, deck dropdown, KPI pills (待复习 / 新卡 / 已掌握), close
//   - Center elevated flashcard stage: kind badge, queue position, clickable source jump (filename : 第 L 行 ↗),
//     question front, Space reveal, highlighted answer back, SM-2 metadata (EF / repetitions), 4 color-coded
//     rating cards ([1] 重来 / [2] 困难 / [3] 良好 / [4] 简单) with live next-interval previews
//   - Bottom progress bar + completion celebration state + strict escapeHtml (zero XSS)
//   - Monotonic loadSeq + in-flight reviewing lock + guarded keyboard shortcuts (never hijacks inputs/modals)

export interface FlashcardItem {
  card_id: string
  kind: 'qa' | 'cloze'
  front: string
  back: string
  cloze_answer: string
  full_text: string
  path: string
  title: string
  deck: string
  line: number
  state: 'new' | 'due' | 'mastered' | 'scheduled'
  ease_x100: number
  interval_days: number
  repetitions: number
  due_date: string
  last_reviewed: string
  preview_intervals: [number, number, number, number]
}

export interface FlashcardDeckStat {
  name: string
  total: number
  due: number
  new_count?: number
}

export interface FlashcardsQueryResponse {
  ok: boolean
  today: string
  source?: string
  corrupt: boolean
  diagnostic: string
  total_cards: number
  due_count: number
  new_count: number
  mastered_count: number
  scheduled_count?: number
  decks: FlashcardDeckStat[]
  cards: FlashcardItem[]
  error?: string
}

export interface FlashcardReviewResponse {
  ok: boolean
  card_id?: string
  rating?: number
  ease_x100?: number
  interval_days?: number
  repetitions?: number
  due_date?: string
  last_reviewed?: string
  error?: string
}

const STYLE_ID = 'jade-autoflash-styles'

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

function baseNameOf(relPath: string): string {
  const clean = normPath(relPath)
  const parts = clean.split('/').filter(Boolean)
  return parts.length > 0 ? parts[parts.length - 1] : clean
}

function formatIntervalLabel(days: number): string {
  const d = Math.max(1, Number(days) || 1)
  return `${d} 天`
}

function formatEase(efx100: number): string {
  const v = Math.max(130, Number(efx100) || 250)
  return (v / 100).toFixed(2)
}

function renderClozeFrontHtml(front: string): string {
  const parts = String(front ?? '').split('[...]')
  return parts.map((p) => escapeHtml(p)).join('<span class="jade-flash-cloze-blank">[...]</span>')
}

function renderClozeBackHtml(card: FlashcardItem): string {
  const ans = String(card.cloze_answer ?? '').trim()
  const full = String(card.full_text ?? '').trim()
  if (!ans) return escapeHtml(card.back)
  if (!full || full === ans) {
    return `<span class="jade-flash-cloze-ans">${escapeHtml(ans)}</span>`
  }
  const idx = full.indexOf(ans)
  if (idx >= 0) {
    const pre = full.slice(0, idx)
    const post = full.slice(idx + ans.length)
    return `${escapeHtml(pre)}<span class="jade-flash-cloze-ans">${escapeHtml(ans)}</span>${escapeHtml(post)}`
  }
  return `<span class="jade-flash-cloze-ans">${escapeHtml(ans)}</span><span class="jade-flash-cloze-ctx"> — ${escapeHtml(full)}</span>`
}

function computeLineUtf16Range(text: string, line1: number): { from: number; to: number } {
  const raw = String(text ?? '')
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
  return { from: offset, to: Math.min(lineEnd, offset + 48) }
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
/* ==== PLAN-073 AutoFlash Light & Dark Theme Tokens ==== */
.jade-flash-overlay {
  --fc-bg: #f8fafc;
  --fc-header-bg: #ffffff;
  --fc-card-bg: #ffffff;
  --fc-card-border: #e2e8f0;
  --fc-card-shadow: 0 12px 32px -12px rgba(15, 23, 42, 0.12), 0 2px 6px rgba(15, 23, 42, 0.04);
  --fc-divider: #e2e8f0;
  --fc-surface-soft: #f1f5f9;
  --fc-surface-hover: #e2e8f0;
  --fc-border: #cbd5e1;
  --fc-text: #0f172a;
  --fc-text-soft: #334155;
  --fc-muted: #64748b;
  --fc-accent: #4f46e5;
  --fc-accent-hover: #4338ca;
  --fc-accent-fg: #ffffff;
  --fc-accent-soft: rgba(79, 70, 229, 0.10);
  --fc-accent-border: rgba(79, 70, 229, 0.34);
  --fc-emerald-bg: rgba(16, 185, 129, 0.11);
  --fc-emerald-border: rgba(16, 185, 129, 0.42);
  --fc-emerald-fg: #047857;
  --fc-answer-bg: linear-gradient(135deg, rgba(79, 70, 229, 0.06) 0%, rgba(16, 185, 129, 0.10) 100%);
  --fc-answer-border: rgba(16, 185, 129, 0.44);
  --fc-answer-fg: #0f172a;
  --fc-due-bg: rgba(244, 63, 94, 0.10);
  --fc-due-border: rgba(244, 63, 94, 0.30);
  --fc-due-fg: #be123c;
  --fc-due-dot: #f43f5e;
  --fc-new-bg: rgba(79, 70, 229, 0.10);
  --fc-new-border: rgba(79, 70, 229, 0.30);
  --fc-new-fg: #4338ca;
  --fc-new-dot: #6366f1;
  --fc-mas-bg: rgba(16, 185, 129, 0.10);
  --fc-mas-border: rgba(16, 185, 129, 0.32);
  --fc-mas-fg: #047857;
  --fc-mas-dot: #10b981;
  --fc-rate1-bg: rgba(244, 63, 94, 0.08);
  --fc-rate1-border: rgba(244, 63, 94, 0.38);
  --fc-rate1-fg: #be123c;
  --fc-rate1-hover: rgba(244, 63, 94, 0.16);
  --fc-rate2-bg: rgba(245, 158, 11, 0.09);
  --fc-rate2-border: rgba(245, 158, 11, 0.42);
  --fc-rate2-fg: #b45309;
  --fc-rate2-hover: rgba(245, 158, 11, 0.18);
  --fc-rate3-bg: rgba(16, 185, 129, 0.12);
  --fc-rate3-border: rgba(16, 185, 129, 0.65);
  --fc-rate3-fg: #047857;
  --fc-rate3-hover: rgba(16, 185, 129, 0.22);
  --fc-rate3-glow: 0 0 0 1px rgba(16, 185, 129, 0.25), 0 6px 18px -6px rgba(16, 185, 129, 0.35);
  --fc-rate4-bg: rgba(14, 165, 233, 0.09);
  --fc-rate4-border: rgba(14, 165, 233, 0.42);
  --fc-rate4-fg: #0369a1;
  --fc-rate4-hover: rgba(14, 165, 233, 0.18);
  --fc-track-bg: #e2e8f0;
  --fc-track-fill: linear-gradient(90deg, #6366f1 0%, #10b981 100%);
  --fc-warn-bg: #fffbeb;
  --fc-warn-border: rgba(245, 158, 11, 0.45);
  --fc-warn-fg: #92400e;
  background-color: var(--fc-bg);
  color: var(--fc-text);
}

.dark .jade-flash-overlay {
  --fc-bg: #0c0f17;
  --fc-header-bg: #101420;
  --fc-card-bg: #131825;
  --fc-card-border: #232b40;
  --fc-card-shadow: 0 22px 54px -20px rgba(0, 0, 0, 0.72), 0 1px 0 rgba(255, 255, 255, 0.03) inset;
  --fc-divider: #222a3e;
  --fc-surface-soft: #181f30;
  --fc-surface-hover: #212a40;
  --fc-border: #2d3752;
  --fc-text: #f1f5f9;
  --fc-text-soft: #cbd5e1;
  --fc-muted: #8b98b8;
  --fc-accent: #6366f1;
  --fc-accent-hover: #7578f8;
  --fc-accent-fg: #ffffff;
  --fc-accent-soft: rgba(99, 102, 241, 0.16);
  --fc-accent-border: rgba(129, 140, 248, 0.42);
  --fc-emerald-bg: rgba(16, 185, 129, 0.13);
  --fc-emerald-border: rgba(16, 185, 129, 0.38);
  --fc-emerald-fg: #34d399;
  --fc-answer-bg: linear-gradient(135deg, rgba(79, 70, 229, 0.18) 0%, rgba(16, 185, 129, 0.16) 100%);
  --fc-answer-border: rgba(52, 211, 153, 0.42);
  --fc-answer-fg: #f8fafc;
  --fc-due-bg: rgba(244, 63, 94, 0.13);
  --fc-due-border: rgba(244, 63, 94, 0.34);
  --fc-due-fg: #fda4af;
  --fc-due-dot: #fb7185;
  --fc-new-bg: rgba(99, 102, 241, 0.14);
  --fc-new-border: rgba(129, 140, 248, 0.36);
  --fc-new-fg: #c7d2fe;
  --fc-new-dot: #818cf8;
  --fc-mas-bg: rgba(16, 185, 129, 0.14);
  --fc-mas-border: rgba(16, 185, 129, 0.36);
  --fc-mas-fg: #6ee7b7;
  --fc-mas-dot: #34d399;
  --fc-rate1-bg: rgba(159, 18, 57, 0.22);
  --fc-rate1-border: rgba(244, 63, 94, 0.46);
  --fc-rate1-fg: #fda4af;
  --fc-rate1-hover: rgba(190, 18, 60, 0.34);
  --fc-rate2-bg: rgba(146, 64, 14, 0.22);
  --fc-rate2-border: rgba(245, 158, 11, 0.48);
  --fc-rate2-fg: #fcd34d;
  --fc-rate2-hover: rgba(180, 83, 9, 0.34);
  --fc-rate3-bg: rgba(6, 78, 59, 0.46);
  --fc-rate3-border: rgba(52, 211, 153, 0.78);
  --fc-rate3-fg: #6ee7b7;
  --fc-rate3-hover: rgba(4, 120, 87, 0.60);
  --fc-rate3-glow: 0 0 22px -4px rgba(16, 185, 129, 0.45), 0 0 0 1px rgba(52, 211, 153, 0.35);
  --fc-rate4-bg: rgba(12, 74, 110, 0.28);
  --fc-rate4-border: rgba(56, 189, 248, 0.46);
  --fc-rate4-fg: #7dd3fc;
  --fc-rate4-hover: rgba(7, 89, 133, 0.44);
  --fc-track-bg: #1a2134;
  --fc-track-fill: linear-gradient(90deg, #6366f1 0%, #34d399 100%);
  --fc-warn-bg: rgba(245, 158, 11, 0.13);
  --fc-warn-border: rgba(245, 158, 11, 0.44);
  --fc-warn-fg: #fcd34d;
}

.jade-flash-shell {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  width: 100%;
  background: var(--fc-bg);
  color: var(--fc-text);
  overflow: hidden;
}
.jade-flash-shell:focus {
  outline: none;
}

/* Top Header */
.jade-flash-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 12px 24px;
  border-bottom: 1px solid var(--fc-divider);
  background: var(--fc-header-bg);
  flex-shrink: 0;
  flex-wrap: wrap;
}
.jade-flash-header-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}
.jade-flash-title {
  font-size: 16px;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: var(--fc-text);
  white-space: nowrap;
}
.jade-flash-zero-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  background: var(--fc-emerald-bg);
  border: 1px solid var(--fc-emerald-border);
  color: var(--fc-emerald-fg);
  white-space: nowrap;
}
.jade-flash-header-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.jade-flash-deck-select {
  height: 30px;
  padding: 0 26px 0 11px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 500;
  background: var(--fc-surface-soft);
  color: var(--fc-text);
  border: 1px solid var(--fc-border);
  outline: none;
  cursor: pointer;
}
.jade-flash-deck-select:focus {
  border-color: var(--fc-accent);
}
.jade-flash-kpis {
  display: flex;
  align-items: center;
  gap: 6px;
}
.jade-flash-kpi {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 500;
  border: 1px solid transparent;
  white-space: nowrap;
}
.jade-flash-kpi strong {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.jade-flash-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  display: inline-block;
  flex-shrink: 0;
}
.jade-flash-kpi-due {
  background: var(--fc-due-bg);
  border-color: var(--fc-due-border);
  color: var(--fc-due-fg);
}
.jade-flash-kpi-due .jade-flash-dot { background: var(--fc-due-dot); }
.jade-flash-kpi-new {
  background: var(--fc-new-bg);
  border-color: var(--fc-new-border);
  color: var(--fc-new-fg);
}
.jade-flash-kpi-new .jade-flash-dot { background: var(--fc-new-dot); }
.jade-flash-kpi-mastered {
  background: var(--fc-mas-bg);
  border-color: var(--fc-mas-border);
  color: var(--fc-mas-fg);
}
.jade-flash-kpi-mastered .jade-flash-dot { background: var(--fc-mas-dot); }

.jade-flash-close-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 28px;
  padding: 0 10px;
  border-radius: 7px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  background: var(--fc-surface-soft);
  border: 1px solid var(--fc-border);
  color: var(--fc-muted);
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease;
}
.jade-flash-close-btn:hover {
  background: var(--fc-surface-hover);
  color: var(--fc-text);
}

/* Diagnostic Banner */
.jade-flash-banner {
  margin: 12px 24px 0;
  padding: 9px 14px;
  border-radius: 10px;
  font-size: 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background: var(--fc-warn-bg);
  border: 1px solid var(--fc-warn-border);
  color: var(--fc-warn-fg);
  flex-shrink: 0;
}

/* Center Stage */
.jade-flash-stage {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 24px 24px 20px;
  gap: 18px;
}

/* Elevated Card */
.jade-flash-card {
  width: 100%;
  max-width: 780px;
  background: var(--fc-card-bg);
  border: 1px solid var(--fc-card-border);
  border-radius: 16px;
  box-shadow: var(--fc-card-shadow);
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.jade-flash-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 22px;
  border-bottom: 1px solid var(--fc-divider);
}
.jade-flash-card-meta-left {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--fc-muted);
}
.jade-flash-kind-badge {
  font-weight: 600;
  color: var(--fc-text-soft);
}
.jade-flash-pos {
  font-variant-numeric: tabular-nums;
}
.jade-flash-jump-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 12px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 500;
  background: var(--fc-surface-soft);
  border: 1px solid var(--fc-border);
  color: var(--fc-text-soft);
  cursor: pointer;
  transition: background-color 120ms ease, border-color 120ms ease, color 120ms ease;
}
.jade-flash-jump-btn:hover {
  background: var(--fc-accent-soft);
  border-color: var(--fc-accent-border);
  color: var(--fc-text);
}

.jade-flash-card-body {
  padding: 26px 26px 24px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.jade-flash-section-label {
  font-size: 12px;
  font-weight: 500;
  color: var(--fc-muted);
  margin-bottom: 8px;
}
.jade-flash-front {
  font-size: 20px;
  font-weight: 700;
  line-height: 1.55;
  color: var(--fc-text);
  word-break: break-word;
}
.jade-flash-cloze-blank {
  display: inline-block;
  padding: 0 8px;
  margin: 0 2px;
  border-radius: 6px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.92em;
  background: var(--fc-accent-soft);
  border: 1px dashed var(--fc-accent-border);
  color: var(--fc-new-fg);
}
.jade-flash-cloze-ans {
  display: inline-block;
  padding: 1px 7px;
  border-radius: 6px;
  font-weight: 700;
  background: var(--fc-emerald-bg);
  border: 1px solid var(--fc-emerald-border);
  color: var(--fc-emerald-fg);
}

.jade-flash-reveal-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  padding: 18px 0 4px;
}
.jade-flash-reveal-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  height: 44px;
  padding: 0 28px;
  border-radius: 12px;
  font-size: 14px;
  font-weight: 600;
  background: var(--fc-accent);
  color: var(--fc-accent-fg);
  border: 1px solid transparent;
  cursor: pointer;
  box-shadow: 0 8px 22px -8px rgba(99, 102, 241, 0.55);
  transition: background-color 120ms ease, transform 120ms ease;
}
.jade-flash-reveal-btn:hover {
  background: var(--fc-accent-hover);
  transform: translateY(-1px);
}
.jade-flash-reveal-btn kbd {
  padding: 2px 7px;
  border-radius: 5px;
  font-size: 11px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  background: rgba(255, 255, 255, 0.18);
  color: #ffffff;
}

/* Answer Divider */
.jade-flash-answer-divider {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 4px 0;
}
.jade-flash-answer-divider::before,
.jade-flash-answer-divider::after {
  content: "";
  flex: 1;
  height: 1px;
  background: var(--fc-divider);
}
.jade-flash-answer-pill {
  padding: 3px 14px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  background: var(--fc-surface-soft);
  border: 1px solid var(--fc-border);
  color: var(--fc-muted);
}

/* Answer Box */
.jade-flash-back {
  padding: 18px 20px;
  border-radius: 12px;
  background: var(--fc-answer-bg);
  border: 1px solid var(--fc-answer-border);
  font-size: 15px;
  line-height: 1.65;
  color: var(--fc-answer-fg);
  word-break: break-word;
}

.jade-flash-sm2-meta {
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  padding: 4px 12px;
  border-radius: 999px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  background: var(--fc-surface-soft);
  border: 1px solid var(--fc-divider);
  color: var(--fc-muted);
}

/* 4-Tier SM-2 Rating Row */
.jade-flash-ratings {
  width: 100%;
  max-width: 780px;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}
.jade-flash-rate-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 13px 12px;
  border-radius: 12px;
  border: 1px solid transparent;
  cursor: pointer;
  transition: transform 120ms ease, background-color 120ms ease, box-shadow 120ms ease, opacity 120ms ease;
}
.jade-flash-rate-btn:hover:not(:disabled) {
  transform: translateY(-1px);
}
.jade-flash-rate-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.jade-flash-rate-key {
  width: 24px;
  height: 24px;
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 700;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  border: 1px solid currentColor;
  opacity: 0.85;
  flex-shrink: 0;
}
.jade-flash-rate-text {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  line-height: 1.25;
}
.jade-flash-rate-label {
  font-size: 14px;
  font-weight: 700;
}
.jade-flash-rate-iv {
  font-size: 11px;
  opacity: 0.82;
  font-variant-numeric: tabular-nums;
}
.jade-flash-rate-1 {
  background: var(--fc-rate1-bg);
  border-color: var(--fc-rate1-border);
  color: var(--fc-rate1-fg);
}
.jade-flash-rate-1:hover:not(:disabled) { background: var(--fc-rate1-hover); }
.jade-flash-rate-2 {
  background: var(--fc-rate2-bg);
  border-color: var(--fc-rate2-border);
  color: var(--fc-rate2-fg);
}
.jade-flash-rate-2:hover:not(:disabled) { background: var(--fc-rate2-hover); }
.jade-flash-rate-3 {
  background: var(--fc-rate3-bg);
  border-color: var(--fc-rate3-border);
  color: var(--fc-rate3-fg);
  box-shadow: var(--fc-rate3-glow);
}
.jade-flash-rate-3:hover:not(:disabled) { background: var(--fc-rate3-hover); }
.jade-flash-rate-4 {
  background: var(--fc-rate4-bg);
  border-color: var(--fc-rate4-border);
  color: var(--fc-rate4-fg);
}
.jade-flash-rate-4:hover:not(:disabled) { background: var(--fc-rate4-hover); }

/* Empty & Completion States */
.jade-flash-done {
  width: 100%;
  max-width: 600px;
  padding: 36px 28px;
  border-radius: 16px;
  background: var(--fc-card-bg);
  border: 1px solid var(--fc-card-border);
  box-shadow: var(--fc-card-shadow);
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 12px;
}
.jade-flash-done-icon {
  width: 48px;
  height: 48px;
  border-radius: 999px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 22px;
  background: var(--fc-emerald-bg);
  border: 1px solid var(--fc-emerald-border);
  color: var(--fc-emerald-fg);
}
.jade-flash-done-title {
  font-size: 18px;
  font-weight: 700;
  color: var(--fc-text);
}
.jade-flash-done-sub {
  font-size: 13px;
  color: var(--fc-muted);
  line-height: 1.6;
}
.jade-flash-done-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 8px;
}
.jade-flash-btn-secondary {
  height: 34px;
  padding: 0 14px;
  border-radius: 9px;
  font-size: 12px;
  font-weight: 600;
  background: var(--fc-surface-soft);
  border: 1px solid var(--fc-border);
  color: var(--fc-text);
  cursor: pointer;
}
.jade-flash-btn-secondary:hover {
  background: var(--fc-surface-hover);
}
.jade-flash-btn-primary {
  height: 34px;
  padding: 0 14px;
  border-radius: 9px;
  font-size: 12px;
  font-weight: 600;
  background: var(--fc-accent);
  border: 1px solid transparent;
  color: var(--fc-accent-fg);
  cursor: pointer;
}
.jade-flash-btn-primary:hover {
  background: var(--fc-accent-hover);
}

/* Bottom Progress Footer */
.jade-flash-footer {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px 24px;
  border-top: 1px solid var(--fc-divider);
  background: var(--fc-header-bg);
  flex-shrink: 0;
}
.jade-flash-progress-track {
  flex: 1;
  height: 7px;
  border-radius: 999px;
  background: var(--fc-track-bg);
  overflow: hidden;
}
.jade-flash-progress-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--fc-track-fill);
  transition: width 220ms ease;
}
.jade-flash-progress-label {
  font-size: 12px;
  font-weight: 500;
  color: var(--fc-muted);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.jade-flash-reset-link {
  font-size: 11px;
  color: var(--fc-muted);
  background: transparent;
  border: none;
  cursor: pointer;
  padding: 2px 6px;
  border-radius: 5px;
}
.jade-flash-reset-link:hover {
  color: var(--fc-text);
  background: var(--fc-surface-soft);
}
`
  document.head.appendChild(st)
}

class AutoFlashEngine {
  private data: FlashcardsQueryResponse | null = null
  private loading = false
  private reviewing = false
  private errorMsg = ''
  private selectedDeck = ''
  private revealed = false
  private sessionDone = 0
  private loadSeq = 0

  private getStore(): any {
    return (globalThis as any).__autoJadeStore ?? null
  }

  private getApp(): any {
    return (globalThis as any).__autoJadeApp ?? null
  }

  private getHost(): HTMLElement | null {
    return document.querySelector('.jade-flash-overlay .jade-flash-host') as HTMLElement | null
  }

  public isOpen(): boolean {
    const st = this.getStore()
    return Boolean(st && unrefVal<boolean>(st.flashcards_open))
  }

  public isExternalModalOrEditableFocused(e?: KeyboardEvent): boolean {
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
      const shell = document.querySelector('.jade-flash-overlay .jade-flash-shell') as HTMLElement | null
      if (shell) {
        shell.focus({ preventScroll: true })
      }
    } catch {}
  }

  public onOpenOrRefresh(isOpening: boolean): void {
    ensureStyles()
    if (isOpening) {
      this.revealed = false
      this.errorMsg = ''
      this.sessionDone = 0
      this.blurBackgroundEditor()
    }
    this.rerenderIfMounted()
    if (isOpening) {
      this.focusShell()
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => {
          if (this.isOpen() && !this.isExternalModalOrEditableFocused()) {
            this.focusShell()
          }
        })
      }
    }
    void this.refresh(isOpening)
  }

  public async refresh(resetReveal = false): Promise<void> {
    const seq = ++this.loadSeq
    this.loading = true
    if (resetReveal) this.revealed = false
    this.rerenderIfMounted()
    try {
      const resp = (await apiGetJson('/api/flashcards_query')) as FlashcardsQueryResponse
      if (seq !== this.loadSeq) return
      if (!resp || resp.ok === false) {
        this.errorMsg = resp?.error || '加载闪卡队列失败'
      } else {
        this.data = resp
        this.errorMsg = ''
        if (this.selectedDeck && !(resp.decks ?? []).some((d) => d.name === this.selectedDeck)) {
          this.selectedDeck = ''
        }
      }
    } catch (err: any) {
      if (seq !== this.loadSeq) return
      this.errorMsg = String(err?.message ?? err ?? '请求闪卡队列异常')
    } finally {
      if (seq === this.loadSeq) {
        this.loading = false
        this.rerenderIfMounted()
      }
    }
  }

  private getFilteredCards(): FlashcardItem[] {
    const all = this.data?.cards ?? []
    if (!this.selectedDeck) return all
    return all.filter((c) => c.deck === this.selectedDeck)
  }

  private getReviewQueue(): FlashcardItem[] {
    const list = this.getFilteredCards().filter((c) => c.state === 'due' || c.state === 'new')
    return list.slice().sort((a, b) => {
      const ra = a.state === 'due' ? 0 : 1
      const rb = b.state === 'due' ? 0 : 1
      if (ra !== rb) return ra - rb
      if (a.state === 'due' && b.state === 'due' && a.due_date !== b.due_date) {
        return a.due_date.localeCompare(b.due_date)
      }
      if (a.path !== b.path) return a.path.localeCompare(b.path)
      return a.line - b.line
    })
  }

  public reveal(): void {
    const queue = this.getReviewQueue()
    if (queue.length === 0) return
    if (!this.revealed) {
      this.revealed = true
      this.rerenderIfMounted()
    }
  }

  public async rateCurrent(rating: number): Promise<void> {
    if (this.reviewing) return
    if (rating < 1 || rating > 4) return
    const queue = this.getReviewQueue()
    const card = queue[0]
    if (!card || !this.revealed) return

    this.reviewing = true
    this.errorMsg = ''
    this.rerenderIfMounted()
    try {
      const resp = (await apiPostJson('/api/flashcard_review', {
        card_id: card.card_id,
        rating,
        date_override: '',
      })) as FlashcardReviewResponse
      if (!resp || resp.ok === false) {
        this.errorMsg = resp?.error || '评分写入失败'
      } else {
        this.sessionDone += 1
        this.revealed = false
        await this.refresh(true)
      }
    } catch (err: any) {
      this.errorMsg = String(err?.message ?? err ?? '评分请求异常')
    } finally {
      this.reviewing = false
      this.rerenderIfMounted()
    }
  }

  public async resetAll(): Promise<void> {
    if (this.reviewing) return
    this.reviewing = true
    this.errorMsg = ''
    this.rerenderIfMounted()
    try {
      const resp = await apiPostJson('/api/flashcard_reset', { card_id: '' })
      if (!resp || resp.ok === false) {
        this.errorMsg = resp?.error || '重置进度失败'
      } else {
        this.sessionDone = 0
        this.revealed = false
        await this.refresh(true)
      }
    } catch (err: any) {
      this.errorMsg = String(err?.message ?? err ?? '重置请求异常')
    } finally {
      this.reviewing = false
      this.rerenderIfMounted()
    }
  }

  public openDocAtLine(path: string, line1: number): void {
    const app = this.getApp()
    const st = this.getStore()
    if (!path || !app) return
    app.ActFlashcardsOpenDoc?.(path)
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
      const range = computeLineUtf16Range(activeBody, line1)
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

  public handleKeydown(e: KeyboardEvent): boolean {
    if (!this.isOpen()) return false
    if (this.isExternalModalOrEditableFocused(e)) return false
    if (e.ctrlKey || e.metaKey || e.altKey) return false

    // Defense-in-depth: never let hidden background CodeMirror retain focus while AutoFlash is open.
    this.blurBackgroundEditor()

    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      this.getApp()?.ActFlashcardsClose?.()
      return true
    }

    if (e.code === 'Space' || e.key === ' ') {
      e.preventDefault()
      e.stopPropagation()
      if (!this.revealed) {
        const queue = this.getReviewQueue()
        if (queue.length > 0) {
          this.reveal()
        }
      }
      return true
    }

    if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
      e.preventDefault()
      e.stopPropagation()
      if (this.revealed && !this.reviewing) {
        const queue = this.getReviewQueue()
        if (queue.length > 0) {
          void this.rateCurrent(Number(e.key))
        }
      }
      return true
    }

    return false
  }

  private rerenderIfMounted(): void {
    const host = this.getHost()
    if (!host) return
    this.renderInto(host)
  }

  private renderInto(host: HTMLElement): void {
    const d = this.data
    const filtered = this.getFilteredCards()
    const queue = this.getReviewQueue()
    const current = queue[0] ?? null

    const dueCount = filtered.filter((c) => c.state === 'due').length
    const newCount = filtered.filter((c) => c.state === 'new').length
    const masteredCount = filtered.filter((c) => c.state === 'mastered').length
    const totalCards = d?.total_cards ?? 0
    const decks = d?.decks ?? []

    const totalInSession = Math.max(this.sessionDone + queue.length, queue.length)
    const displayIdx = Math.min(totalInSession, this.sessionDone + 1)
    const pct =
      totalInSession > 0
        ? Math.min(100, Math.round((this.sessionDone / totalInSession) * 100))
        : filtered.length > 0
          ? 100
          : 0

    const deckOptionsHtml = [
      `<option value=""${this.selectedDeck === '' ? ' selected' : ''}>全部卡组 (${totalCards})</option>`,
      ...decks.map(
        (dk) =>
          `<option value="${escapeHtml(dk.name)}"${this.selectedDeck === dk.name ? ' selected' : ''}>${escapeHtml(dk.name)} (${dk.total})</option>`,
      ),
    ].join('')

    let bannerHtml = ''
    if (d?.corrupt) {
      bannerHtml = `
        <div class="jade-flash-banner" role="alert">
          <span>⚠ ${escapeHtml(d.diagnostic || 'SM-2 进度文件损坏，已安全回退为空进度（原文零修改）')}</span>
          <button type="button" class="jade-flash-btn-secondary jade-flash-reset-btn">重建空进度</button>
        </div>
      `
    } else if (this.errorMsg) {
      bannerHtml = `
        <div class="jade-flash-banner" role="alert">
          <span>⚠ ${escapeHtml(this.errorMsg)}</span>
          <button type="button" class="jade-flash-btn-secondary jade-flash-refresh-btn">重试</button>
        </div>
      `
    }

    let stageHtml = ''
    if (this.loading && !d) {
      stageHtml = `
        <div class="jade-flash-done">
          <div class="jade-flash-done-title">正在只读扫描工作区闪卡…</div>
          <div class="jade-flash-done-sub">严格跳过 Frontmatter 与代码块，零原文档写入</div>
        </div>
      `
    } else if (filtered.length === 0) {
      stageHtml = `
        <div class="jade-flash-done">
          <div class="jade-flash-done-icon">⚡</div>
          <div class="jade-flash-done-title">当前卡组暂无可抽取闪卡</div>
          <div class="jade-flash-done-sub">
            在任意笔记中写入 <code>问题 :: 答案</code>，或在带 <code>#flashcard</code> / <code>#复习</code> 标签的文档中使用 <code>==关键词==</code> 即可零污染生成闪卡。
          </div>
          <div class="jade-flash-done-actions">
            <button type="button" class="jade-flash-btn-primary jade-flash-refresh-btn">刷新队列</button>
          </div>
        </div>
      `
    } else if (!current) {
      stageHtml = `
        <div class="jade-flash-done">
          <div class="jade-flash-done-icon">✓</div>
          <div class="jade-flash-done-title">今日复习队列已全部完成！</div>
          <div class="jade-flash-done-sub">
            当前卡组共 ${filtered.length} 张卡片 · 已掌握 ${masteredCount} 张 · 原文档 0 字节写入，SM-2 状态独立保存于用户数据目录。
          </div>
          <div class="jade-flash-done-actions">
            <button type="button" class="jade-flash-btn-secondary jade-flash-refresh-btn">刷新队列</button>
            <button type="button" class="jade-flash-btn-primary jade-flash-reset-btn">重置复习进度</button>
          </div>
        </div>
      `
    } else {
      const kindLabel = current.kind === 'cloze' ? '挖空卡' : '问答卡'
      const frontCaption = current.kind === 'cloze' ? '正面挖空' : '正面问题'
      const frontHtml = current.kind === 'cloze' ? renderClozeFrontHtml(current.front) : escapeHtml(current.front)
      const backHtml = current.kind === 'cloze' ? renderClozeBackHtml(current) : escapeHtml(current.back)
      const piv = current.preview_intervals ?? [1, 1, 1, 4]
      const efStr = formatEase(current.ease_x100)
      const metaText = `EF ${efStr} · 重复 ${current.repetitions} 次`

      const cardContentHtml = this.revealed
        ? `
          <div class="jade-flash-answer-divider"><span class="jade-flash-answer-pill">答案</span></div>
          <div>
            <div class="jade-flash-section-label">背面答案</div>
            <div class="jade-flash-back">${backHtml}</div>
          </div>
          <div class="jade-flash-sm2-meta">${escapeHtml(metaText)}</div>
        `
        : `
          <div class="jade-flash-reveal-wrap">
            <button type="button" class="jade-flash-reveal-btn">
              <span>显示答案</span>
              <kbd>Space</kbd>
            </button>
            <div class="jade-flash-sm2-meta">${escapeHtml(metaText)}</div>
          </div>
        `

      const ratingsHtml = this.revealed
        ? `
          <div class="jade-flash-ratings" role="group" aria-label="SM-2 复习评分">
            <button type="button" class="jade-flash-rate-btn jade-flash-rate-1" data-rating="1" ${this.reviewing ? 'disabled' : ''}>
              <span class="jade-flash-rate-key">1</span>
              <span class="jade-flash-rate-text">
                <span class="jade-flash-rate-label">重来</span>
                <span class="jade-flash-rate-iv">${escapeHtml(formatIntervalLabel(piv[0]))}</span>
              </span>
            </button>
            <button type="button" class="jade-flash-rate-btn jade-flash-rate-2" data-rating="2" ${this.reviewing ? 'disabled' : ''}>
              <span class="jade-flash-rate-key">2</span>
              <span class="jade-flash-rate-text">
                <span class="jade-flash-rate-label">困难</span>
                <span class="jade-flash-rate-iv">${escapeHtml(formatIntervalLabel(piv[1]))}</span>
              </span>
            </button>
            <button type="button" class="jade-flash-rate-btn jade-flash-rate-3" data-rating="3" ${this.reviewing ? 'disabled' : ''}>
              <span class="jade-flash-rate-key">3</span>
              <span class="jade-flash-rate-text">
                <span class="jade-flash-rate-label">良好</span>
                <span class="jade-flash-rate-iv">${escapeHtml(formatIntervalLabel(piv[2]))}</span>
              </span>
            </button>
            <button type="button" class="jade-flash-rate-btn jade-flash-rate-4" data-rating="4" ${this.reviewing ? 'disabled' : ''}>
              <span class="jade-flash-rate-key">4</span>
              <span class="jade-flash-rate-text">
                <span class="jade-flash-rate-label">简单</span>
                <span class="jade-flash-rate-iv">${escapeHtml(formatIntervalLabel(piv[3]))}</span>
              </span>
            </button>
          </div>
        `
        : ''

      stageHtml = `
        <div class="jade-flash-card" data-card-id="${escapeHtml(current.card_id)}" data-card-kind="${escapeHtml(current.kind)}" data-revealed="${this.revealed ? 'true' : 'false'}">
          <div class="jade-flash-card-head">
            <div class="jade-flash-card-meta-left">
              <span class="jade-flash-kind-badge">${escapeHtml(kindLabel)}</span>
              <span aria-hidden="true">·</span>
              <span class="jade-flash-pos">第 ${displayIdx} / ${totalInSession} 张</span>
            </div>
            <button type="button"
                    class="jade-flash-jump-btn"
                    data-jump-path="${escapeHtml(current.path)}"
                    data-jump-line="${current.line}"
                    title="跳转到 ${escapeHtml(current.path)} 第 ${current.line} 行">
              <span>${escapeHtml(baseNameOf(current.path))} : 第 ${current.line} 行 ↗</span>
            </button>
          </div>
          <div class="jade-flash-card-body">
            <div>
              <div class="jade-flash-section-label">${escapeHtml(frontCaption)}</div>
              <div class="jade-flash-front">${frontHtml}</div>
            </div>
            ${cardContentHtml}
          </div>
        </div>
        ${ratingsHtml}
      `
    }

    host.innerHTML = `
      <div class="jade-flash-shell" tabindex="-1">
        <div class="jade-flash-header">
          <div class="jade-flash-header-left">
            <span class="jade-flash-title">AutoFlash 间隔重复闪卡复习</span>
            <span class="jade-flash-zero-badge">零原文污染 · SM-2 独立存储</span>
          </div>
          <div class="jade-flash-header-right">
            <select class="jade-flash-deck-select" aria-label="选择卡组">${deckOptionsHtml}</select>
            <div class="jade-flash-kpis">
              <span class="jade-flash-kpi jade-flash-kpi-due" data-kpi="due"><span class="jade-flash-dot"></span>待复习 <strong>${dueCount}</strong></span>
              <span class="jade-flash-kpi jade-flash-kpi-new" data-kpi="new"><span class="jade-flash-dot"></span>新卡 <strong>${newCount}</strong></span>
              <span class="jade-flash-kpi jade-flash-kpi-mastered" data-kpi="mastered"><span class="jade-flash-dot"></span>已掌握 <strong>${masteredCount}</strong></span>
            </div>
            <button type="button" class="jade-flash-close-btn" aria-label="关闭 AutoFlash">ESC</button>
          </div>
        </div>
        ${bannerHtml}
        <div class="jade-flash-stage">
          ${stageHtml}
        </div>
        <div class="jade-flash-footer">
          <div class="jade-flash-progress-track">
            <div class="jade-flash-progress-fill" style="width:${pct}%"></div>
          </div>
          <span class="jade-flash-progress-label">今日进度 ${this.sessionDone} / ${totalInSession}</span>
          ${filtered.length > 0 ? `<button type="button" class="jade-flash-reset-link jade-flash-reset-btn" title="仅清空独立 SM-2 状态文件，不改原文">重置进度</button>` : ''}
        </div>
      </div>
    `

    // Wire interactive events cleanly
    const deckSel = host.querySelector('.jade-flash-deck-select') as HTMLSelectElement | null
    deckSel?.addEventListener('change', () => {
      this.selectedDeck = deckSel.value
      this.revealed = false
      this.sessionDone = 0
      deckSel.blur()
      this.rerenderIfMounted()
      this.focusShell()
    })

    const closeBtn = host.querySelector('.jade-flash-close-btn') as HTMLButtonElement | null
    closeBtn?.addEventListener('click', () => {
      this.getApp()?.ActFlashcardsClose?.()
    })

    const revealBtn = host.querySelector('.jade-flash-reveal-btn') as HTMLButtonElement | null
    revealBtn?.addEventListener('click', () => {
      this.reveal()
    })

    const jumpBtn = host.querySelector('.jade-flash-jump-btn') as HTMLButtonElement | null
    jumpBtn?.addEventListener('click', () => {
      const jp = jumpBtn.getAttribute('data-jump-path') || ''
      const jl = Number(jumpBtn.getAttribute('data-jump-line') || '1')
      if (jp) this.openDocAtLine(jp, jl)
    })

    host.querySelectorAll('.jade-flash-rate-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const r = Number((btn as HTMLElement).getAttribute('data-rating') || '0')
        if (r >= 1 && r <= 4) void this.rateCurrent(r)
      })
    })

    host.querySelectorAll('.jade-flash-refresh-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        void this.refresh(false)
      })
    })

    host.querySelectorAll('.jade-flash-reset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        void this.resetAll()
      })
    })

    // Ensure focus never leaks back to hidden background .cm-editor after re-render
    if (this.isOpen() && !this.isExternalModalOrEditableFocused()) {
      const ae = document.activeElement as HTMLElement | null
      if (!ae || ae === document.body || Boolean(ae.closest('.cm-editor'))) {
        this.focusShell()
      }
    }
  }
}

export function installAutoFlashBridge(): void {
  const g = globalThis as any
  if (g.__autoJadeFlashEngine) return
  ensureStyles()
  g.__autoJadeFlashEngine = new AutoFlashEngine()
}
