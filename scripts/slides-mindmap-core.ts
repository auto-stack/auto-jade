// slides-mindmap-core.ts — Pure fence-aware AutoSlides & Mindmap parser + deterministic tree layout.
//
// Zero DOM dependencies: directly importable by both Vite/Vue (scripts/slides-mindmap-client.ts)
// and Node.js unit tests (tests/default-editor/070/v01-slides-mindmap-parser-unit.test.mjs).

export interface SourceLine {
  text: string
  lineNo: number // exact 1-based original line number in sourceText
}

export interface StrippedDocument {
  bodyLines: SourceLine[]
  frontmatterEndLine: number // 0 if no frontmatter, else 1-based line of closing delimiter
  titleFromFrontmatter: string
  totalLines: number
}

export interface SlideItem {
  index: number
  title: string
  startLine: number
  endLine: number
  rawMarkdown: string
  notes: string
  html: string
  summary: string
}

export interface SlidesDocument {
  docTitle: string
  splitMode: 'hr' | 'h2' | 'single'
  slides: SlideItem[]
}

export type MindmapNodeKind = 'root' | 'heading' | 'item'

export interface MindmapNode {
  id: string
  label: string
  depth: number
  headingLevel: number // 0 = synthetic root, 1..6 = ATX heading, 7 = list item
  line: number // exact 1-based original source line
  kind: MindmapNodeKind
  branchIndex: number // -1 for root, 0..N-1 for top-level branches
  children: MindmapNode[]
}

export interface MindmapLayoutNode {
  id: string
  label: string
  depth: number
  headingLevel: number
  line: number
  kind: MindmapNodeKind
  branchIndex: number
  x: number
  y: number
  width: number
  height: number
  hasChildren: boolean
  collapsed: boolean
  hiddenDescendantCount: number
}

export interface MindmapLayoutEdge {
  id: string
  fromId: string
  toId: string
  branchIndex: number
  x1: number
  y1: number
  cx1: number
  cy1: number
  cx2: number
  cy2: number
  x2: number
  y2: number
  d: string
}

export interface MindmapLayoutBounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
  width: number
  height: number
}

export interface MindmapLayout {
  nodes: MindmapLayoutNode[]
  edges: MindmapLayoutEdge[]
  bounds: MindmapLayoutBounds
  totalNodeCount: number
}

export function escapeHtml(s: string): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

interface FenceState {
  char: '`' | '~'
  len: number
}

function matchFenceOpen(line: string): { char: '`' | '~'; len: number; lang: string } | null {
  const m = /^[ \t]{0,3}(`{3,}|~{3,})(.*)$/.exec(line)
  if (!m) return null
  const marker = m[1]
  const char = marker[0] as '`' | '~'
  const rest = m[2] ?? ''
  // CommonMark: backtick fence info string may not contain backticks
  if (char === '`' && rest.includes('`')) return null
  return { char, len: marker.length, lang: rest.trim() }
}

function matchFenceClose(line: string, fence: FenceState): boolean {
  const m = /^[ \t]{0,3}(`{3,}|~{3,})[ \t]*$/.exec(line)
  if (!m) return false
  return m[1][0] === fence.char && m[1].length >= fence.len
}

/**
 * Splits source text into 1-based line records, strips a leading UTF-8 BOM (\uFEFF)
 * and leading YAML Frontmatter ([0, fmEnd)), while preserving exact 1-based line numbers
 * for every remaining line. Supports both CRLF and LF.
 */
export function stripBomAndFrontmatter(sourceText: string): StrippedDocument {
  let raw = String(sourceText ?? '')
  if (raw.charCodeAt(0) === 0xfeff) {
    raw = raw.slice(1)
  }
  const rawLines = raw.split(/\r?\n/)
  const allLines: SourceLine[] = rawLines.map((text, idx) => ({
    text,
    lineNo: idx + 1,
  }))

  let frontmatterEndLine = 0
  let titleFromFrontmatter = ''
  let bodyStartIdx = 0

  if (allLines.length >= 2 && /^---[ \t]*$/.test(allLines[0].text)) {
    for (let i = 1; i < allLines.length; i++) {
      if (/^(---|(\.\.\.))[ \t]*$/.test(allLines[i].text)) {
        frontmatterEndLine = allLines[i].lineNo
        bodyStartIdx = i + 1
        for (let j = 1; j < i; j++) {
          const tm = /^[ \t]*title[ \t]*:[ \t]*(.+?)[ \t]*$/i.exec(allLines[j].text)
          if (tm && !titleFromFrontmatter) {
            let val = tm[1].trim()
            if (
              (val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
              (val.startsWith("'") && val.endsWith("'") && val.length >= 2)
            ) {
              val = val.slice(1, -1)
            }
            titleFromFrontmatter = val
          }
        }
        break
      }
    }
  }

  return {
    bodyLines: allLines.slice(bodyStartIdx),
    frontmatterEndLine,
    titleFromFrontmatter,
    totalLines: allLines.length,
  }
}

function isSafeHref(rawHref: string): boolean {
  const trimmed = rawHref.trim().toLowerCase()
  return (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('#')
  )
}

function renderInlineHtml(raw: string): string {
  const str = String(raw ?? '')
  // Split inline code spans (`...`) first so inner text is strictly escaped verbatim
  const segments = str.split(/(`+[^`]*`+)/g)
  return segments
    .map((seg, idx) => {
      if (idx % 2 === 1) {
        const m = /^(`+)([\s\S]*?)\1$/.exec(seg)
        if (m) {
          return `<code class="jade-slide-inline-code">${escapeHtml(m[2])}</code>`
        }
        return escapeHtml(seg)
      }
      // Escape ALL raw user HTML first -> zero XSS
      let out = escapeHtml(seg)
      // [[target|alias]] or [[target]] wikilink capsules
      out = out.replace(/\[\[([^\]|]+?)(?:\|([^\]]+?))?\]\]/g, (_all, target: string, alias?: string) => {
        const label = (alias ?? target).trim()
        return `<span class="jade-slide-wikilink">${label}</span>`
      })
      // Markdown links [label](href) — strictly allow only safe schemes
      out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_all, label: string, href: string) => {
        if (isSafeHref(href)) {
          return `<a class="jade-slide-link" href="${href}" target="_blank" rel="noopener noreferrer">${label}</a>`
        }
        return label
      })
      // Bold **...** and __...__
      out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      out = out.replace(/__([^_]+)__/g, '<strong>$1</strong>')
      // Strikethrough ~~...~~
      out = out.replace(/~~([^~]+)~~/g, '<del>$1</del>')
      // Italic *...*
      out = out.replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '<em>$1</em>')
      return out
    })
    .join('')
}

function splitTableCells(line: string): string[] {
  let trimmed = line.trim()
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1)
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1)
  return trimmed.split('|').map((c) => c.trim())
}

function isTableSeparatorRow(line: string): boolean {
  const cells = splitTableCells(line)
  if (cells.length === 0) return false
  return cells.every((c) => /^:?-{3,}:?$/.test(c))
}

/**
 * XSS-safe Markdown renderer tailored for AutoSlides presentation cards.
 * Supports H1–H4, unordered/ordered lists, task checklists, blockquotes,
 * fenced code blocks (with language pill), GFM tables, inline code,
 * bold/italic/strikethrough, and [[wikilink]] capsules.
 */
export function renderSlideHtml(markdown: string): string {
  const lines = String(markdown ?? '').split(/\r?\n/)
  const out: string[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]
    if (/^[ \t]*$/.test(line)) {
      i++
      continue
    }

    // 1. Fenced code block
    const fenceOpen = matchFenceOpen(line)
    if (fenceOpen) {
      const codeLines: string[] = []
      i++
      while (i < lines.length && !matchFenceClose(lines[i], fenceOpen)) {
        codeLines.push(lines[i])
        i++
      }
      if (i < lines.length) i++ // consume closing fence
      const langBadge = fenceOpen.lang
        ? `<div class="jade-slide-code-lang">${escapeHtml(fenceOpen.lang)}</div>`
        : ''
      out.push(
        `<div class="jade-slide-code-wrap">${langBadge}<pre class="jade-slide-code"><code>${escapeHtml(
          codeLines.join('\n'),
        )}</code></pre></div>`,
      )
      continue
    }

    // 2. ATX Heading (H1-H6, styled H1-H4)
    const hm = /^[ \t]{0,3}(#{1,6})[ \t]+(.+?)(?:[ \t]+#+[ \t]*)?$/.exec(line)
    if (hm) {
      const lvl = Math.min(4, hm[1].length)
      out.push(`<h${lvl} class="jade-slide-h${lvl}">${renderInlineHtml(hm[2].trim())}</h${lvl}>`)
      i++
      continue
    }

    // 3. Blockquote
    if (/^[ \t]{0,3}>/.test(line)) {
      const qLines: string[] = []
      while (i < lines.length && /^[ \t]{0,3}>/.test(lines[i])) {
        qLines.push(lines[i].replace(/^[ \t]{0,3}>[ \t]?/, ''))
        i++
      }
      out.push(
        `<blockquote class="jade-slide-quote">${qLines
          .map((ql) => `<p>${renderInlineHtml(ql)}</p>`)
          .join('')}</blockquote>`,
      )
      continue
    }

    // 4. GFM Table
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      lines[i + 1].includes('|') &&
      isTableSeparatorRow(lines[i + 1])
    ) {
      const headers = splitTableCells(line)
      i += 2
      const rows: string[][] = []
      while (i < lines.length && lines[i].includes('|') && !/^[ \t]*$/.test(lines[i])) {
        rows.push(splitTableCells(lines[i]))
        i++
      }
      const thead = `<thead><tr>${headers
        .map((h) => `<th>${renderInlineHtml(h)}</th>`)
        .join('')}</tr></thead>`
      const tbody = `<tbody>${rows
        .map((r) => `<tr>${headers.map((_, ci) => `<td>${renderInlineHtml(r[ci] ?? '')}</td>`).join('')}</tr>`)
        .join('')}</tbody>`
      out.push(`<div class="jade-slide-table-wrap"><table class="jade-slide-table">${thead}${tbody}</table></div>`)
      continue
    }

    // 5. Unordered list & task checklist
    if (/^[ \t]*[-*+][ \t]+/.test(line)) {
      const items: string[] = []
      while (i < lines.length && /^[ \t]*[-*+][ \t]+/.test(lines[i])) {
        const content = lines[i].replace(/^[ \t]*[-*+][ \t]+/, '')
        const taskM = /^\[([ xX])\][ \t]+([\s\S]*)$/.exec(content)
        if (taskM) {
          const done = taskM[1].toLowerCase() === 'x'
          items.push(
            `<li class="jade-slide-li jade-slide-task${done ? ' is-done' : ''}"><span class="jade-slide-check" aria-hidden="true">${
              done ? '✓' : ''
            }</span><span>${renderInlineHtml(taskM[2])}</span></li>`,
          )
        } else {
          items.push(`<li class="jade-slide-li">${renderInlineHtml(content)}</li>`)
        }
        i++
      }
      out.push(`<ul class="jade-slide-list">${items.join('')}</ul>`)
      continue
    }

    // 6. Ordered list
    if (/^[ \t]*\d+[.)][ \t]+/.test(line)) {
      const items: string[] = []
      while (i < lines.length && /^[ \t]*\d+[.)][ \t]+/.test(lines[i])) {
        const content = lines[i].replace(/^[ \t]*\d+[.)][ \t]+/, '')
        items.push(`<li class="jade-slide-oli">${renderInlineHtml(content)}</li>`)
        i++
      }
      out.push(`<ol class="jade-slide-olist">${items.join('')}</ol>`)
      continue
    }

    // 7. Paragraph
    const pLines: string[] = []
    while (
      i < lines.length &&
      !/^[ \t]*$/.test(lines[i]) &&
      !matchFenceOpen(lines[i]) &&
      !/^[ \t]{0,3}#{1,6}[ \t]+/.test(lines[i]) &&
      !/^[ \t]{0,3}>/.test(lines[i]) &&
      !/^[ \t]*[-*+][ \t]+/.test(lines[i]) &&
      !/^[ \t]*\d+[.)][ \t]+/.test(lines[i])
    ) {
      pLines.push(lines[i])
      i++
    }
    if (pLines.length > 0) {
      out.push(`<p class="jade-slide-p">${renderInlineHtml(pLines.join(' '))}</p>`)
    } else {
      i++
    }
  }

  return out.join('\n')
}

/**
 * Extracts `<!-- note: ... -->` (single-line or multi-line) OUTSIDE fenced code blocks.
 * Returns cleaned markdown lines and extracted speaker notes text.
 */
function extractSpeakerNotesFromChunk(chunk: SourceLine[]): { cleanLines: SourceLine[]; notes: string } {
  const cleanLines: SourceLine[] = []
  const noteBlocks: string[] = []
  let fence: FenceState | null = null
  let inNote = false
  let curNoteLines: string[] = []

  for (const item of chunk) {
    const line = item.text
    if (fence) {
      cleanLines.push(item)
      if (matchFenceClose(line, fence)) {
        fence = null
      }
      continue
    }

    if (inNote) {
      const closeIdx = line.indexOf('-->')
      if (closeIdx >= 0) {
        const beforeClose = line.slice(0, closeIdx)
        if (beforeClose.trim()) curNoteLines.push(beforeClose.trim())
        const joined = curNoteLines.join('\n').trim()
        if (joined) noteBlocks.push(joined)
        curNoteLines = []
        inNote = false
        const afterClose = line.slice(closeIdx + 3)
        if (afterClose.trim()) {
          cleanLines.push({ text: afterClose, lineNo: item.lineNo })
        }
      } else {
        curNoteLines.push(line.trim())
      }
      continue
    }

    const open = matchFenceOpen(line)
    if (open) {
      fence = { char: open.char, len: open.len }
      cleanLines.push(item)
      continue
    }

    // Check for one or more <!-- note: ... --> on this line (outside fences)
    const noteStartRe = /<!--\s*note\s*:/i
    if (!noteStartRe.test(line)) {
      cleanLines.push(item)
      continue
    }

    let remaining = line
    let rebuilt = ''
    while (remaining.length > 0) {
      const m = noteStartRe.exec(remaining)
      if (!m) {
        rebuilt += remaining
        break
      }
      rebuilt += remaining.slice(0, m.index)
      const afterPrefix = remaining.slice(m.index + m[0].length)
      const endIdx = afterPrefix.indexOf('-->')
      if (endIdx >= 0) {
        const body = afterPrefix.slice(0, endIdx).trim()
        if (body) noteBlocks.push(body)
        remaining = afterPrefix.slice(endIdx + 3)
      } else {
        inNote = true
        curNoteLines = afterPrefix.trim() ? [afterPrefix.trim()] : []
        remaining = ''
      }
    }
    if (rebuilt.trim().length > 0) {
      cleanLines.push({ text: rebuilt, lineNo: item.lineNo })
    }
  }

  if (inNote && curNoteLines.length > 0) {
    const joined = curNoteLines.join('\n').trim()
    if (joined) noteBlocks.push(joined)
  }

  return {
    cleanLines,
    notes: noteBlocks.join('\n\n'),
  }
}

function deriveSlideTitleAndSummary(cleanLines: SourceLine[], fallbackTitle: string): { title: string; summary: string } {
  let fence: FenceState | null = null
  let firstHeading = ''
  const previewPieces: string[] = []

  for (const l of cleanLines) {
    const text = l.text
    if (fence) {
      if (matchFenceClose(text, fence)) fence = null
      continue
    }
    const open = matchFenceOpen(text)
    if (open) {
      fence = { char: open.char, len: open.len }
      continue
    }
    const trimmed = text.trim()
    if (!trimmed) continue
    const hm = /^#{1,6}[ \t]+(.+?)(?:[ \t]+#+[ \t]*)?$/.exec(trimmed)
    if (hm) {
      if (!firstHeading) firstHeading = hm[1].trim()
      else if (previewPieces.length < 3) previewPieces.push(hm[1].trim())
      continue
    }
    if (previewPieces.length < 3) {
      const cleaned = trimmed
        .replace(/^[-*+][ \t]+(?:\[[ xX]\][ \t]+)?/, '')
        .replace(/^\d+[.)][ \t]+/, '')
        .replace(/^>[ \t]?/, '')
        .trim()
      if (cleaned) previewPieces.push(cleaned)
    }
  }

  const title = firstHeading || previewPieces[0] || fallbackTitle
  const summary = previewPieces.join(' · ').slice(0, 96)
  return { title, summary }
}

/**
 * Pure fence-aware AutoSlides parser.
 * 1. Strips UTF-8 BOM & leading YAML Frontmatter while preserving exact 1-based line numbers.
 * 2. Splits on standalone `---` outside code fences if any exist; otherwise splits before `## ` H2 headings
 *    (keeping non-empty intro before the first `## ` as Slide 1).
 * 3. Extracts `<!-- note: ... -->` outside fences into `slide.notes`.
 * 4. Always produces at least 1 slide (clean empty-state slide for blank documents).
 */
export function parseSlidesDocument(sourceText: string, docTitle = ''): SlidesDocument {
  const stripped = stripBomAndFrontmatter(sourceText)
  const effectiveTitle = String(docTitle || stripped.titleFromFrontmatter || '未命名演示').trim()
  const bodyLines = stripped.bodyLines

  // Pass 1: find standalone `---` dividers outside fences
  const hrIndices: number[] = []
  const h2Indices: number[] = []
  let fence: FenceState | null = null

  for (let i = 0; i < bodyLines.length; i++) {
    const text = bodyLines[i].text
    if (fence) {
      if (matchFenceClose(text, fence)) fence = null
      continue
    }
    const open = matchFenceOpen(text)
    if (open) {
      fence = { char: open.char, len: open.len }
      continue
    }
    if (/^[ \t]{0,3}---[ \t]*$/.test(text)) {
      hrIndices.push(i)
    } else if (/^[ \t]{0,3}##[ \t]+\S/.test(text)) {
      h2Indices.push(i)
    }
  }

  let splitMode: 'hr' | 'h2' | 'single' = 'single'
  const rawChunks: SourceLine[][] = []

  if (hrIndices.length > 0) {
    splitMode = 'hr'
    let start = 0
    for (const hrIdx of hrIndices) {
      rawChunks.push(bodyLines.slice(start, hrIdx))
      start = hrIdx + 1
    }
    rawChunks.push(bodyLines.slice(start))
  } else if (h2Indices.length > 0) {
    splitMode = 'h2'
    const intro = bodyLines.slice(0, h2Indices[0])
    if (intro.some((l) => l.text.trim().length > 0)) {
      rawChunks.push(intro)
    }
    for (let k = 0; k < h2Indices.length; k++) {
      const s = h2Indices[k]
      const e = k + 1 < h2Indices.length ? h2Indices[k + 1] : bodyLines.length
      rawChunks.push(bodyLines.slice(s, e))
    }
  } else {
    splitMode = 'single'
    rawChunks.push(bodyLines)
  }

  // Filter out empty chunks (only whitespace)
  const nonEmptyChunks = rawChunks.filter((ch) => ch.some((l) => l.text.trim().length > 0))

  if (nonEmptyChunks.length === 0) {
    const fallbackLine = bodyLines.length > 0 ? bodyLines[0].lineNo : 1
    return {
      docTitle: effectiveTitle,
      splitMode: 'single',
      slides: [
        {
          index: 0,
          title: effectiveTitle,
          startLine: fallbackLine,
          endLine: fallbackLine,
          rawMarkdown: '',
          notes: '',
          html: `<div class="jade-slide-empty"><h1 class="jade-slide-h1">${escapeHtml(
            effectiveTitle,
          )}</h1><p class="jade-slide-p">当前文档暂无演示内容，在编辑器中输入 Markdown 标题或 <code>---</code> 分页线后将实时投影。</p></div>`,
          summary: '空白演示页',
        },
      ],
    }
  }

  const slides: SlideItem[] = nonEmptyChunks.map((chunk, idx) => {
    const { cleanLines, notes } = extractSpeakerNotesFromChunk(chunk)
    const nonBlank = cleanLines.filter((l) => l.text.trim().length > 0)
    const startLine = (nonBlank[0] ?? chunk[0]).lineNo
    const endLine = (nonBlank[nonBlank.length - 1] ?? chunk[chunk.length - 1]).lineNo
    const rawMarkdown = cleanLines.map((l) => l.text).join('\n').trim()
    const fallbackTitle = idx === 0 ? effectiveTitle : `第 ${idx + 1} 页`
    const { title, summary } = deriveSlideTitleAndSummary(cleanLines, fallbackTitle)
    const html =
      rawMarkdown.length > 0
        ? renderSlideHtml(rawMarkdown)
        : `<div class="jade-slide-empty"><h2 class="jade-slide-h2">${escapeHtml(
            fallbackTitle,
          )}</h2><p class="jade-slide-p">（本页仅包含演讲备注）</p></div>`

    return {
      index: idx,
      title,
      startLine,
      endLine,
      rawMarkdown,
      notes,
      html,
      summary,
    }
  })

  return {
    docTitle: effectiveTitle,
    splitMode,
    slides,
  }
}

/**
 * Pure fence-aware Document Mindmap Tree Parser.
 * Extracts H1–H6 headings (ignoring `#` inside fenced code blocks, preserving skipped levels cleanly)
 * and attaches top-level list items under their owning heading as leaf child nodes,
 * each carrying its exact 1-based original source line number.
 */
export function parseMindmapTree(sourceText: string, docTitle = ''): MindmapNode {
  const stripped = stripBomAndFrontmatter(sourceText)
  const effectiveTitle = String(docTitle || stripped.titleFromFrontmatter || '文档思维导图').trim()
  const bodyLines = stripped.bodyLines

  interface ParsedHeading {
    level: number
    text: string
    lineNo: number
  }
  interface ParsedItem {
    text: string
    lineNo: number
    ownerHeadingIdx: number // -1 if before any heading
  }

  const headings: ParsedHeading[] = []
  const items: ParsedItem[] = []
  let fence: FenceState | null = null

  for (const item of bodyLines) {
    const line = item.text
    if (fence) {
      if (matchFenceClose(line, fence)) fence = null
      continue
    }
    const open = matchFenceOpen(line)
    if (open) {
      fence = { char: open.char, len: open.len }
      continue
    }
    // ATX Heading H1-H6
    const hm = /^[ \t]{0,3}(#{1,6})[ \t]+(.+?)(?:[ \t]+#+[ \t]*)?$/.exec(line)
    if (hm) {
      headings.push({
        level: hm[1].length,
        text: hm[2].trim(),
        lineNo: item.lineNo,
      })
      continue
    }
    // Top-level list item (`- `, `* `, `+ `, `1. ` with at most 1 leading space)
    const lm = /^([ ]?)(?:[-*+]|\d+[.)])[ \t]+(?:\[[ xX]\][ \t]+)?(.+?)[ \t]*$/.exec(line)
    if (lm) {
      const label = lm[2].trim()
      if (label.length > 0) {
        items.push({
          text: label,
          lineNo: item.lineNo,
          ownerHeadingIdx: headings.length - 1,
        })
      }
    }
  }

  // Decide whether single leading H1 acts as the root node directly
  const h1Count = headings.filter((h) => h.level === 1).length
  const useSingleH1AsRoot = h1Count === 1 && headings.length > 0 && headings[0].level === 1

  const firstContentLine =
    headings.length > 0
      ? headings[0].lineNo
      : items.length > 0
        ? items[0].lineNo
        : bodyLines.find((l) => l.text.trim().length > 0)?.lineNo ?? 1

  const root: MindmapNode = useSingleH1AsRoot
    ? {
        id: `mm-h-${headings[0].lineNo}`,
        label: headings[0].text,
        depth: 0,
        headingLevel: 1,
        line: headings[0].lineNo,
        kind: 'root',
        branchIndex: -1,
        children: [],
      }
    : {
        id: 'mm-root',
        label: effectiveTitle,
        depth: 0,
        headingLevel: 0,
        line: firstContentLine,
        kind: 'root',
        branchIndex: -1,
        children: [],
      }

  const headingNodes: MindmapNode[] = []
  const stack: MindmapNode[] = [root]

  for (let idx = 0; idx < headings.length; idx++) {
    if (useSingleH1AsRoot && idx === 0) {
      headingNodes.push(root)
      continue
    }
    const h = headings[idx]
    // Pop until top of stack has strictly smaller headingLevel (cleanly supports skipped levels!)
    while (stack.length > 1 && stack[stack.length - 1].headingLevel >= h.level) {
      stack.pop()
    }
    const parent = stack[stack.length - 1]
    const node: MindmapNode = {
      id: `mm-h-${h.lineNo}`,
      label: h.text,
      depth: parent.depth + 1,
      headingLevel: h.level,
      line: h.lineNo,
      kind: 'heading',
      branchIndex: -1,
      children: [],
    }
    parent.children.push(node)
    stack.push(node)
    headingNodes.push(node)
  }

  // Attach top-level list items under their owning heading (or root if before any heading)
  for (const it of items) {
    const owner = it.ownerHeadingIdx >= 0 ? headingNodes[it.ownerHeadingIdx] : root
    owner.children.push({
      id: `mm-i-${it.lineNo}`,
      label: it.text,
      depth: owner.depth + 1,
      headingLevel: 7,
      line: it.lineNo,
      kind: 'item',
      branchIndex: -1,
      children: [],
    })
  }

  // Assign deterministic depth & branchIndex
  function assignMeta(node: MindmapNode, depth: number, branchIdx: number): void {
    node.depth = depth
    node.branchIndex = branchIdx
    for (let ci = 0; ci < node.children.length; ci++) {
      const childBranch = depth === 0 ? ci : branchIdx
      assignMeta(node.children[ci], depth + 1, childBranch)
    }
  }
  assignMeta(root, 0, -1)

  return root
}

function estimateLabelWidth(label: string, kind: MindmapNodeKind, depth: number): number {
  let px = 0
  const maxChars = kind === 'root' ? 26 : kind === 'heading' ? 28 : 30
  const display = label.length > maxChars ? label.slice(0, maxChars - 1) + '…' : label
  for (let i = 0; i < display.length; i++) {
    const cp = display.charCodeAt(i)
    px += cp > 0x2e80 ? 13.5 : 7.8
  }
  const pad = kind === 'root' ? 48 : depth === 1 ? 40 : 32
  const minW = kind === 'root' ? 132 : depth === 1 ? 104 : 92
  const maxW = kind === 'root' ? 270 : 256
  return Math.round(Math.max(minW, Math.min(maxW, px + pad)))
}

function countDescendants(node: MindmapNode): number {
  let total = 0
  for (const ch of node.children) {
    total += 1 + countDescendants(ch)
  }
  return total
}

/**
 * Deterministic left-to-right horizontal tree layout with colored cubic Bezier edges
 * and per-node collapse support (`collapsedIds`). All coordinates are guaranteed finite.
 */
export function layoutMindmapTree(
  root: MindmapNode,
  collapsedIds: Set<string> = new Set<string>(),
): MindmapLayout {
  const nodes: MindmapLayoutNode[] = []
  const edges: MindmapLayoutEdge[] = []
  const nodeMap = new Map<string, MindmapLayoutNode>()
  const totalNodeCount = 1 + countDescendants(root)

  const H_GAP_ROOT = 76
  const H_GAP_CHILD = 64
  const V_GAP_BRANCH = 22
  const V_GAP_LEAF = 12

  function nodeHeight(n: MindmapNode): number {
    if (n.kind === 'root') return 44
    if (n.depth === 1) return 38
    if (n.kind === 'heading') return 34
    return 30
  }

  interface SubtreeMetric {
    width: number
    height: number
    subtreeHeight: number
    collapsed: boolean
    hiddenCount: number
  }
  const metrics = new Map<string, SubtreeMetric>()

  function measure(n: MindmapNode): SubtreeMetric {
    const width = estimateLabelWidth(n.label, n.kind, n.depth)
    const height = nodeHeight(n)
    const hasChildren = n.children.length > 0
    const collapsed = hasChildren && collapsedIds.has(n.id)
    const hiddenCount = collapsed ? countDescendants(n) : 0
    let subtreeHeight = height

    if (hasChildren && !collapsed) {
      const gap = n.depth === 0 ? V_GAP_BRANCH : V_GAP_LEAF
      let sum = 0
      for (let i = 0; i < n.children.length; i++) {
        const cm = measure(n.children[i])
        sum += cm.subtreeHeight
        if (i > 0) sum += gap
      }
      subtreeHeight = Math.max(height, sum)
    }

    const m: SubtreeMetric = { width, height, subtreeHeight, collapsed, hiddenCount }
    metrics.set(n.id, m)
    return m
  }

  const rootMetric = measure(root)

  function place(n: MindmapNode, x: number, topY: number): MindmapLayoutNode {
    const m = metrics.get(n.id)!
    const hasChildren = n.children.length > 0

    let centerY = topY + m.subtreeHeight / 2
    const placedChildren: MindmapLayoutNode[] = []

    if (hasChildren && !m.collapsed) {
      const gap = n.depth === 0 ? V_GAP_BRANCH : V_GAP_LEAF
      const hGap = n.depth === 0 ? H_GAP_ROOT : H_GAP_CHILD
      const childX = x + m.width + hGap

      // Total height of children block
      let childrenTotalH = 0
      for (let i = 0; i < n.children.length; i++) {
        childrenTotalH += metrics.get(n.children[i].id)!.subtreeHeight
        if (i > 0) childrenTotalH += gap
      }

      let curY = topY + (m.subtreeHeight - childrenTotalH) / 2
      for (let i = 0; i < n.children.length; i++) {
        const ch = n.children[i]
        const cm = metrics.get(ch.id)!
        const placed = place(ch, childX, curY)
        placedChildren.push(placed)
        curY += cm.subtreeHeight + gap
      }

      if (placedChildren.length > 0) {
        centerY = (placedChildren[0].y + placedChildren[placedChildren.length - 1].y) / 2
      }
    }

    const layoutNode: MindmapLayoutNode = {
      id: n.id,
      label: n.label,
      depth: n.depth,
      headingLevel: n.headingLevel,
      line: n.line,
      kind: n.kind,
      branchIndex: n.branchIndex,
      x: Math.round(x),
      y: Math.round(centerY),
      width: m.width,
      height: m.height,
      hasChildren,
      collapsed: m.collapsed,
      hiddenDescendantCount: m.hiddenCount,
    }
    nodes.push(layoutNode)
    nodeMap.set(layoutNode.id, layoutNode)

    for (const ch of placedChildren) {
      const x1 = layoutNode.x + layoutNode.width
      const y1 = layoutNode.y
      const x2 = ch.x
      const y2 = ch.y
      const dx = Math.max(24, Math.round((x2 - x1) * 0.52))
      const cx1 = x1 + dx
      const cy1 = y1
      const cx2 = x2 - dx
      const cy2 = y2
      const d = `M ${x1} ${y1} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${y2}`
      edges.push({
        id: `${layoutNode.id}->${ch.id}`,
        fromId: layoutNode.id,
        toId: ch.id,
        branchIndex: ch.branchIndex,
        x1,
        y1,
        cx1,
        cy1,
        cx2,
        cy2,
        x2,
        y2,
        d,
      })
    }

    return layoutNode
  }

  place(root, 48, 48)

  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity

  for (const n of nodes) {
    const left = n.x
    const right = n.x + n.width + (n.hasChildren ? 38 : 0)
    const top = n.y - n.height / 2
    const bottom = n.y + n.height / 2
    if (left < minX) minX = left
    if (right > maxX) maxX = right
    if (top < minY) minY = top
    if (bottom > maxY) maxY = bottom
  }

  if (!Number.isFinite(minX)) {
    minX = 0
    minY = 0
    maxX = rootMetric.width + 96
    maxY = rootMetric.height + 96
  }

  const PAD = 56
  const bounds: MindmapLayoutBounds = {
    minX: Math.round(minX - PAD),
    minY: Math.round(minY - PAD),
    maxX: Math.round(maxX + PAD),
    maxY: Math.round(maxY + PAD),
    width: Math.max(320, Math.round(maxX - minX + PAD * 2)),
    height: Math.max(240, Math.round(maxY - minY + PAD * 2)),
  }

  return {
    nodes,
    edges,
    bounds,
    totalNodeCount,
  }
}
