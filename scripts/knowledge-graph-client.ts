// knowledge-graph-client.ts — PLAN-062 Pure Client-Side Force-Directed Knowledge Graph Engine
//
// Consumes read-only GET /api/link_index + GET /api/tags_index.
// ZERO backend writes, ZERO external network requests, ZERO document mutations.
// Supports Global Knowledge Graph (.jade-graph-global) & Right Sidebar Local Star Graph (.jade-graph-local).

export type GraphColorMode = 'folder' | 'tag' | 'format'

export interface RawLinkItem {
  target?: string
  anchor?: string
  exists?: boolean
  target_path?: string
  ambiguous?: boolean
}

export interface RawLinkPage {
  path?: string
  title?: string
  ext?: string
  dtitle?: string
  links?: RawLinkItem[]
}

export interface RawTagRow {
  tag?: string
  paths?: string[]
}

export interface GraphNode {
  id: string
  path: string
  title: string
  stem: string
  folder: string
  format: 'ad' | 'md' | 'ghost'
  tags: string[]
  inDeg: number
  outDeg: number
  isOrphan: boolean
  isGhost: boolean
  x: number
  y: number
  r: number
  color: string
  clusterLabel: string
}

export interface GraphEdge {
  id: string
  source: string
  target: string
  isGhost: boolean
}

export interface GraphModel {
  nodes: GraphNode[]
  edges: GraphEdge[]
  byId: Map<string, GraphNode>
  adj: Map<string, Set<string>>
}

export interface LegendEntry {
  label: string
  color: string
  isGhost?: boolean
}

const SVG_NS = 'http://www.w3.org/2000/svg'
const GOLDEN_ANGLE = 2.399963229728653
const CLUSTER_PALETTE = [
  '#6366f1', // indigo
  '#10b981', // emerald
  '#f59e0b', // amber
  '#ec4899', // pink
  '#06b6d4', // cyan
  '#8b5cf6', // violet
  '#f97316', // orange
  '#14b8a6', // teal
]

function basenameOf(p: string): string {
  const norm = String(p || '').replace(/\\/g, '/')
  const parts = norm.split('/').filter(Boolean)
  const last = parts.pop() || norm
  return last.replace(/\.(ad|md)$/i, '')
}

function folderOf(p: string): string {
  const norm = String(p || '').replace(/\\/g, '/')
  const idx = norm.lastIndexOf('/')
  if (idx <= 0) return '根目录'
  return norm.slice(0, idx)
}

function formatOf(ext: string | undefined, relPath: string): 'ad' | 'md' {
  const e = String(ext || '').toLowerCase()
  if (e === 'md' || relPath.toLowerCase().endsWith('.md')) return 'md'
  return 'ad'
}

export function buildKnowledgeGraph(linkPages: RawLinkPage[], tagsIndex: RawTagRow[]): GraphModel {
  const tagsByPath = new Map<string, string[]>()
  if (Array.isArray(tagsIndex)) {
    for (const row of tagsIndex) {
      const tg = String(row?.tag ?? '').trim()
      if (!tg) continue
      const paths = Array.isArray(row?.paths) ? row.paths : []
      for (const rawP of paths) {
        const p = String(rawP ?? '')
        if (!p) continue
        let list = tagsByPath.get(p)
        if (!list) {
          list = []
          tagsByPath.set(p, list)
        }
        if (!list.includes(tg)) list.push(tg)
      }
    }
  }
  for (const list of tagsByPath.values()) list.sort((a, b) => a.localeCompare(b))

  const byId = new Map<string, GraphNode>()
  const nodes: GraphNode[] = []

  if (Array.isArray(linkPages)) {
    for (const pg of linkPages) {
      const rel = String(pg?.path ?? '').trim()
      if (!rel || byId.has(rel)) continue
      const stem = String(pg?.title ?? '').trim() || basenameOf(rel)
      const dtitle = String(pg?.dtitle ?? '').trim() || stem
      const node: GraphNode = {
        id: rel,
        path: rel,
        title: dtitle,
        stem,
        folder: folderOf(rel),
        format: formatOf(pg?.ext, rel),
        tags: tagsByPath.get(rel) ? [...tagsByPath.get(rel)!] : [],
        inDeg: 0,
        outDeg: 0,
        isOrphan: false,
        isGhost: false,
        x: 0,
        y: 0,
        r: 7,
        color: '#6366f1',
        clusterLabel: '',
      }
      byId.set(rel, node)
      nodes.push(node)
    }
  }

  const edgeKeys = new Set<string>()
  const edges: GraphEdge[] = []

  if (Array.isArray(linkPages)) {
    for (const pg of linkPages) {
      const src = String(pg?.path ?? '').trim()
      if (!src || !byId.has(src)) continue
      const links = Array.isArray(pg?.links) ? pg.links : []
      for (const lk of links) {
        if (!lk) continue
        if (lk.exists && lk.target_path) {
          const dst = String(lk.target_path).trim()
          if (!dst || dst === src || !byId.has(dst)) continue
          const ek = src + '->' + dst
          if (edgeKeys.has(ek)) continue
          edgeKeys.add(ek)
          edges.push({ id: ek, source: src, target: dst, isGhost: false })
        } else if (!lk.exists && !lk.ambiguous) {
          const targetName = String(lk.target ?? '').trim()
          if (!targetName) continue
          const ghostId = 'ghost:' + targetName
          if (!byId.has(ghostId)) {
            const gNode: GraphNode = {
              id: ghostId,
              path: '',
              title: targetName,
              stem: targetName,
              folder: '悬空未建',
              format: 'ghost',
              tags: [],
              inDeg: 0,
              outDeg: 0,
              isOrphan: false,
              isGhost: true,
              x: 0,
              y: 0,
              r: 6.5,
              color: '#94a3b8',
              clusterLabel: '悬空未建页',
            }
            byId.set(ghostId, gNode)
            nodes.push(gNode)
          }
          const ek = src + '->' + ghostId
          if (edgeKeys.has(ek)) continue
          edgeKeys.add(ek)
          edges.push({ id: ek, source: src, target: ghostId, isGhost: true })
        }
      }
    }
  }

  const adj = new Map<string, Set<string>>()
  for (const n of nodes) adj.set(n.id, new Set())

  for (const e of edges) {
    const u = byId.get(e.source)
    const v = byId.get(e.target)
    if (u && v) {
      u.outDeg += 1
      v.inDeg += 1
      adj.get(u.id)!.add(v.id)
      adj.get(v.id)!.add(u.id)
    }
  }

  for (const n of nodes) {
    const deg = n.inDeg + n.outDeg
    n.isOrphan = !n.isGhost && deg === 0
    if (n.isGhost) {
      n.r = Math.min(11, Math.max(6, 5.5 + Math.sqrt(n.inDeg) * 1.8))
    } else {
      n.r = Math.min(14, Math.max(5.5, 5.5 + Math.sqrt(deg) * 2.45))
    }
  }

  nodes.sort((a, b) => a.id.localeCompare(b.id))
  return { nodes, edges, byId, adj }
}

export function applyClusterColors(
  nodes: GraphNode[],
  colorMode: GraphColorMode,
  isDark: boolean,
): LegendEntry[] {
  const ghostColor = isDark ? '#94a3b8' : '#64748b'
  const mutedColor = isDark ? '#64748b' : '#94a3b8'
  const legendMap = new Map<string, LegendEntry>()

  if (colorMode === 'format') {
    for (const n of nodes) {
      if (n.isGhost) {
        n.color = ghostColor
        n.clusterLabel = '悬空未建页'
        legendMap.set('__ghost', { label: '悬空未建', color: ghostColor, isGhost: true })
      } else if (n.format === 'md') {
        n.color = '#10b981'
        n.clusterLabel = 'Markdown (.md)'
        legendMap.set('md', { label: '.md', color: '#10b981' })
      } else {
        n.color = '#6366f1'
        n.clusterLabel = 'AutoDown (.ad)'
        legendMap.set('ad', { label: '.ad', color: '#6366f1' })
      }
    }
    return Array.from(legendMap.values()).slice(0, 6)
  }

  if (colorMode === 'tag') {
    const tagSet = new Set<string>()
    for (const n of nodes) {
      if (!n.isGhost && n.tags.length > 0) tagSet.add(n.tags[0])
    }
    const sortedTags = Array.from(tagSet).sort((a, b) => a.localeCompare(b))
    const tagColor = new Map<string, string>()
    sortedTags.forEach((tg, i) => tagColor.set(tg, CLUSTER_PALETTE[i % CLUSTER_PALETTE.length]))

    for (const n of nodes) {
      if (n.isGhost) {
        n.color = ghostColor
        n.clusterLabel = '悬空未建页'
        legendMap.set('__ghost', { label: '悬空未建', color: ghostColor, isGhost: true })
      } else if (n.tags.length > 0) {
        const t0 = n.tags[0]
        const c = tagColor.get(t0) || CLUSTER_PALETTE[0]
        n.color = c
        n.clusterLabel = '#' + t0
        legendMap.set(t0, { label: '#' + t0, color: c })
      } else {
        n.color = mutedColor
        n.clusterLabel = '无标签'
        legendMap.set('__untagged', { label: '无标签', color: mutedColor })
      }
    }
    return Array.from(legendMap.values()).slice(0, 6)
  }

  // Default: folder
  const folderSet = new Set<string>()
  for (const n of nodes) {
    if (!n.isGhost) folderSet.add(n.folder)
  }
  const sortedFolders = Array.from(folderSet).sort((a, b) => {
    if (a === '根目录') return -1
    if (b === '根目录') return 1
    return a.localeCompare(b)
  })
  const folderColor = new Map<string, string>()
  sortedFolders.forEach((f, i) => folderColor.set(f, CLUSTER_PALETTE[i % CLUSTER_PALETTE.length]))

  for (const n of nodes) {
    if (n.isGhost) {
      n.color = ghostColor
      n.clusterLabel = '悬空未建页'
      legendMap.set('__ghost', { label: '悬空未建', color: ghostColor, isGhost: true })
    } else {
      const c = folderColor.get(n.folder) || CLUSTER_PALETTE[0]
      n.color = c
      n.clusterLabel = n.folder
      legendMap.set(n.folder, { label: n.folder, color: c })
    }
  }
  return Array.from(legendMap.values()).slice(0, 6)
}

export function extractLocalSubgraph(
  full: GraphModel,
  centerPath: string,
  depth: 1 | 2,
): GraphModel {
  const byId = new Map<string, GraphNode>()
  const adj = new Map<string, Set<string>>()
  if (!centerPath || !full.byId.has(centerPath)) {
    return { nodes: [], edges: [], byId, adj }
  }
  const visited = new Set<string>([centerPath])
  let frontier: string[] = [centerPath]
  const maxDepth = depth === 2 ? 2 : 1
  for (let hop = 0; hop < maxDepth; hop++) {
    const next: string[] = []
    for (const cur of frontier) {
      const nbrs = full.adj.get(cur)
      if (!nbrs) continue
      for (const nb of nbrs) {
        if (!visited.has(nb)) {
          visited.add(nb)
          next.push(nb)
        }
      }
    }
    frontier = next
    if (frontier.length === 0) break
  }

  const nodes: GraphNode[] = []
  for (const id of visited) {
    const orig = full.byId.get(id)
    if (!orig) continue
    const cloned: GraphNode = { ...orig, tags: [...orig.tags] }
    nodes.push(cloned)
    byId.set(id, cloned)
    adj.set(id, new Set())
  }

  const edges: GraphEdge[] = []
  for (const e of full.edges) {
    if (visited.has(e.source) && visited.has(e.target)) {
      edges.push({ ...e })
      adj.get(e.source)!.add(e.target)
      adj.get(e.target)!.add(e.source)
    }
  }

  // Deterministic order with center node first
  nodes.sort((a, b) => {
    if (a.id === centerPath) return -1
    if (b.id === centerPath) return 1
    return a.id.localeCompare(b.id)
  })
  return { nodes, edges, byId, adj }
}

export function runForceLayout(
  nodes: GraphNode[],
  edges: GraphEdge[],
  width: number,
  height: number,
  opts: { centerId?: string; iterations?: number; compact?: boolean } = {},
): { iterations: number; layoutMs: number } {
  const t0 = performance.now()
  const n = nodes.length
  const w = Math.max(200, width)
  const h = Math.max(180, height)
  const cx = w * 0.5
  const cy = h * 0.5

  if (n === 0) {
    return { iterations: 0, layoutMs: 0 }
  }
  if (n === 1) {
    nodes[0].x = cx
    nodes[0].y = cy
    return { iterations: 1, layoutMs: Number((performance.now() - t0).toFixed(2)) }
  }

  const idxOf = new Map<string, number>()
  const xs = new Float64Array(n)
  const ys = new Float64Array(n)
  const dx = new Float64Array(n)
  const dy = new Float64Array(n)
  const isOrphan = new Uint8Array(n)

  const baseR = Math.min(w, h) * (opts.compact ? 0.34 : 0.36)
  let centerIdx = -1

  for (let i = 0; i < n; i++) {
    const nd = nodes[i]
    idxOf.set(nd.id, i)
    isOrphan[i] = nd.isOrphan ? 1 : 0
    if (opts.centerId && nd.id === opts.centerId) {
      centerIdx = i
      xs[i] = cx
      ys[i] = cy
    } else {
      const rank = centerIdx >= 0 ? i : i + 1
      const angle = rank * GOLDEN_ANGLE
      const rad = baseR * Math.sqrt(rank / Math.max(1, n))
      xs[i] = cx + Math.cos(angle) * rad
      ys[i] = cy + Math.sin(angle) * rad
    }
  }

  const edgeU: number[] = []
  const edgeV: number[] = []
  const edgeGhost: number[] = []
  for (const e of edges) {
    const u = idxOf.get(e.source)
    const v = idxOf.get(e.target)
    if (u !== undefined && v !== undefined && u !== v) {
      edgeU.push(u)
      edgeV.push(v)
      edgeGhost.push(e.isGhost ? 1 : 0)
    }
  }
  const m = edgeU.length

  const iterations = opts.iterations ?? (n <= 60 ? 90 : n <= 140 ? 68 : 50)
  const area = w * h * 0.78
  const k = Math.min(opts.compact ? 92 : 165, Math.max(opts.compact ? 56 : 74, Math.sqrt(area / n) * 0.85))
  const k2 = k * k
  const idealEdgeLen = opts.compact ? Math.min(88, k * 0.92) : Math.min(150, k * 0.96)
  const tStart = Math.min(w, h) * 0.14
  const minDist = 20

  for (let iter = 0; iter < iterations; iter++) {
    dx.fill(0)
    dy.fill(0)

    // Pairwise repulsion (O(n^2) tight Float64Array loop; <10ms for 200 nodes x 50 iters)
    for (let i = 0; i < n; i++) {
      const xi = xs[i]
      const yi = ys[i]
      const orphI = isOrphan[i]
      for (let j = i + 1; j < n; j++) {
        let vx = xi - xs[j]
        let vy = yi - ys[j]
        let d2 = vx * vx + vy * vy
        if (d2 < 0.01) {
          vx = (i - j) * 0.05
          vy = 0.05
          d2 = vx * vx + vy * vy
        }
        const dist = Math.sqrt(d2)
        const effDist = dist < minDist ? minDist : dist
        // Softer long-range repulsion when orphans are involved so they orbit neatly instead of flying to corners
        const pairScale = orphI || isOrphan[j] ? 0.55 : 1.0
        const rep = (k2 * pairScale) / effDist
        const fx = (vx / dist) * rep
        const fy = (vy / dist) * rep
        dx[i] += fx
        dy[i] += fy
        dx[j] -= fx
        dy[j] -= fy
      }
    }

    // Hooke-like spring attraction along edges with comfortable ideal length so labels stay uncrowded
    for (let ei = 0; ei < m; ei++) {
      const u = edgeU[ei]
      const v = edgeV[ei]
      const vx = xs[u] - xs[v]
      const vy = ys[u] - ys[v]
      const dist = Math.sqrt(vx * vx + vy * vy) || 0.01
      const targetLen = edgeGhost[ei] ? idealEdgeLen * 0.9 : idealEdgeLen
      const spring = (dist - targetLen) * 0.52 + (dist * dist) / (k * 4.5)
      const fx = (vx / dist) * spring
      const fy = (vy / dist) * spring
      dx[u] -= fx
      dy[u] -= fy
      dx[v] += fx
      dy[v] += fy
    }

    // Balanced center gravity (stronger on orphans so they frame the graph harmoniously)
    for (let i = 0; i < n; i++) {
      const grav = isOrphan[i] ? 0.22 : 0.075
      dx[i] += (cx - xs[i]) * grav
      dy[i] += (cy - ys[i]) * grav
    }

    // Apply cooled displacement
    const progress = iter / iterations
    const temp = Math.max(0.5, tStart * (1 - progress) * (1 - progress * 0.35))
    for (let i = 0; i < n; i++) {
      if (i === centerIdx) {
        xs[i] = cx
        ys[i] = cy
        continue
      }
      const dLen = Math.sqrt(dx[i] * dx[i] + dy[i] * dy[i])
      if (dLen > 0.001) {
        const step = dLen < temp ? dLen : temp
        xs[i] += (dx[i] / dLen) * step
        ys[i] += (dy[i] / dLen) * step
      }
    }
  }

  // Fit cleanly into viewport with generous padding so labels never clip at container edges
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (let i = 0; i < n; i++) {
    if (xs[i] < minX) minX = xs[i]
    if (xs[i] > maxX) maxX = xs[i]
    if (ys[i] < minY) minY = ys[i]
    if (ys[i] > maxY) maxY = ys[i]
  }
  const padX = opts.compact ? 48 : 88
  const padTop = opts.compact ? 36 : 56
  const padBot = opts.compact ? 46 : 68
  const availW = Math.max(80, w - padX * 2)
  const availH = Math.max(80, h - padTop - padBot)
  const spanX = Math.max(1, maxX - minX)
  const spanY = Math.max(1, maxY - minY)
  const fitScale = Math.min(opts.compact ? 1.15 : 1.35, Math.min(availW / spanX, availH / spanY))
  const midX = (minX + maxX) * 0.5
  const midY = (minY + maxY) * 0.5
  const targetMidX = w * 0.5
  const targetMidY = padTop + availH * 0.5

  for (let i = 0; i < n; i++) {
    nodes[i].x = Number((targetMidX + (xs[i] - midX) * fitScale).toFixed(2))
    nodes[i].y = Number((targetMidY + (ys[i] - midY) * fitScale).toFixed(2))
  }

  return { iterations, layoutMs: Number((performance.now() - t0).toFixed(2)) }
}

interface MountedCanvas {
  mode: 'global' | 'local'
  host: HTMLElement
  svg: SVGSVGElement
  viewportG: SVGGElement
  tooltipEl: HTMLDivElement
  tx: number
  ty: number
  scale: number
  resetTransform: () => void
  destroy: () => void
}

function createSvgEl<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag)
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v))
  }
  return el
}

function truncateLabel(s: string, maxChars: number): string {
  const arr = Array.from(s)
  if (arr.length <= maxChars) return s
  return arr.slice(0, maxChars - 1).join('') + '…'
}

function shortenSegment(x1: number, y1: number, x2: number, y2: number, trimEnd: number): { x2: number; y2: number } {
  const vx = x2 - x1
  const vy = y2 - y1
  const len = Math.sqrt(vx * vx + vy * vy)
  if (len <= trimEnd + 2) return { x2, y2 }
  const ratio = (len - trimEnd) / len
  return { x2: x1 + vx * ratio, y2: y1 + vy * ratio }
}

function renderInteractiveSvg(opts: {
  mode: 'global' | 'local'
  host: HTMLElement
  nodes: GraphNode[]
  edges: GraphEdge[]
  adj: Map<string, Set<string>>
  activePath: string
  colorMode: GraphColorMode
  showLabels: boolean
  searchQuery: string
  isDark: boolean
  layoutMs: number
  localDepth?: number
  onOpenDoc: (path: string) => void
  onCreateGhost: (target: string) => void
}): MountedCanvas {
  const {
    mode,
    host,
    nodes,
    edges,
    adj,
    activePath,
    colorMode,
    showLabels,
    searchQuery,
    isDark,
    layoutMs,
    localDepth,
    onOpenDoc,
    onCreateGhost,
  } = opts

  host.innerHTML = ''
  const rect = host.getBoundingClientRect()
  const width = Math.max(mode === 'local' ? 230 : 560, Math.round(rect.width || (mode === 'local' ? 260 : 960)))
  const height = Math.max(mode === 'local' ? 250 : 420, Math.round(rect.height || (mode === 'local' ? 320 : 620)))

  const q = searchQuery.trim().toLowerCase()
  const matchedIds = new Set<string>()
  if (q) {
    for (const nd of nodes) {
      const hay = (nd.title + ' ' + nd.path + ' ' + nd.folder + ' ' + nd.tags.join(' ')).toLowerCase()
      if (hay.includes(q)) matchedIds.add(nd.id)
    }
  }

  const orphanCount = nodes.filter((n) => n.isOrphan).length
  const ghostCount = nodes.filter((n) => n.isGhost).length

  const svg = createSvgEl('svg', {
    class: `jade-graph-svg jade-graph-svg-${mode} w-full h-full block select-none cursor-grab`,
    viewBox: `0 0 ${width} ${height}`,
    'data-mode': mode,
    'data-color-mode': colorMode,
    'data-node-count': nodes.length,
    'data-edge-count': edges.length,
    'data-orphan-count': orphanCount,
    'data-ghost-count': ghostCount,
    'data-matched-count': q ? matchedIds.size : nodes.length,
    'data-layout-ms': layoutMs,
    'data-zoom': '1',
    'data-center-path': activePath || '',
    'data-local-depth': localDepth ?? 0,
  })

  const uid = `jg-${mode}`
  const edgeStroke = isDark ? 'rgba(148, 163, 184, 0.36)' : 'rgba(100, 116, 139, 0.38)'
  const edgeGhostStroke = isDark ? 'rgba(148, 163, 184, 0.32)' : 'rgba(100, 116, 139, 0.34)'
  const edgeHiStroke = isDark ? '#818cf8' : '#4f46e5'
  const gridDotColor = isDark ? 'rgba(148, 163, 184, 0.13)' : 'rgba(100, 116, 139, 0.16)'
  const labelColor = isDark ? '#cbd5e1' : '#334155'
  const ghostLabelColor = isDark ? '#94a3b8' : '#64748b'
  const activeRingColor = isDark ? '#818cf8' : '#4f46e5'

  const defs = createSvgEl('defs')
  const pattern = createSvgEl('pattern', {
    id: `${uid}-grid`,
    width: 24,
    height: 24,
    patternUnits: 'userSpaceOnUse',
  })
  pattern.appendChild(createSvgEl('circle', { cx: 1.5, cy: 1.5, r: 1, fill: gridDotColor }))
  defs.appendChild(pattern)

  const addArrowMarker = (id: string, color: string) => {
    const marker = createSvgEl('marker', {
      id,
      viewBox: '0 0 8 8',
      refX: 6.5,
      refY: 4,
      markerWidth: 5.5,
      markerHeight: 5.5,
      orient: 'auto-start-reverse',
    })
    marker.appendChild(createSvgEl('path', { d: 'M 0 1 L 7 4 L 0 7 z', fill: color }))
    defs.appendChild(marker)
  }
  addArrowMarker(`${uid}-arrow`, edgeStroke)
  addArrowMarker(`${uid}-arrow-hi`, edgeHiStroke)
  svg.appendChild(defs)

  // Subtle dot-grid background rect (handles background pan)
  const bgRect = createSvgEl('rect', {
    class: 'jade-graph-bg',
    x: 0,
    y: 0,
    width,
    height,
    fill: `url(#${uid}-grid)`,
  })
  svg.appendChild(bgRect)

  const viewportG = createSvgEl('g', {
    class: 'jade-graph-viewport',
    transform: 'translate(0, 0) scale(1)',
  })
  const edgesG = createSvgEl('g', { class: 'jade-graph-edges' })
  const nodesG = createSvgEl('g', { class: 'jade-graph-nodes' })
  const labelsG = createSvgEl('g', { class: 'jade-graph-labels' })
  viewportG.appendChild(edgesG)
  viewportG.appendChild(nodesG)
  viewportG.appendChild(labelsG)
  svg.appendChild(viewportG)

  const byId = new Map<string, GraphNode>()
  for (const nd of nodes) byId.set(nd.id, nd)

  // Render directed edges
  const edgeEls: Array<{ edge: GraphEdge; el: SVGLineElement }> = []
  for (const e of edges) {
    const src = byId.get(e.source)
    const dst = byId.get(e.target)
    if (!src || !dst) continue
    const end = shortenSegment(src.x, src.y, dst.x, dst.y, dst.r + 3.5)
    const line = createSvgEl('line', {
      class: e.isGhost ? 'jade-graph-edge jade-graph-edge-ghost' : 'jade-graph-edge',
      x1: src.x,
      y1: src.y,
      x2: end.x2,
      y2: end.y2,
      stroke: e.isGhost ? edgeGhostStroke : edgeStroke,
      'stroke-width': e.isGhost ? 1.2 : 1.35,
      'stroke-dasharray': e.isGhost ? '4 3' : '',
      'marker-end': `url(#${uid}-arrow)`,
      'data-source': e.source,
      'data-target': e.target,
      'data-ghost': e.isGhost ? 'true' : 'false',
    })
    if (!e.isGhost) line.removeAttribute('stroke-dasharray')
    edgesG.appendChild(line)
    edgeEls.push({ edge: e, el: line })
  }

  // Render nodes & labels
  const nodeEls = new Map<string, SVGGElement>()
  const labelEls = new Map<string, SVGTextElement>()

  for (const nd of nodes) {
    const isActive = !nd.isGhost && activePath !== '' && nd.path === activePath
    const isSearchMatch = q ? matchedIds.has(nd.id) : true

    const g = createSvgEl('g', {
      class: [
        'jade-graph-node',
        nd.isGhost ? 'jade-graph-node-ghost' : 'jade-graph-node-doc',
        nd.isOrphan ? 'jade-graph-node-orphan' : '',
        isActive ? 'jade-graph-node-active' : '',
      ]
        .filter(Boolean)
        .join(' '),
      transform: `translate(${nd.x}, ${nd.y})`,
      style: 'cursor: pointer; transition: opacity 120ms ease;',
      'data-node-id': nd.id,
      'data-node-path': nd.path,
      'data-node-title': nd.title,
      'data-node-ghost': nd.isGhost ? 'true' : 'false',
      'data-node-orphan': nd.isOrphan ? 'true' : 'false',
      'data-node-color': nd.color,
      'data-node-folder': nd.folder,
      'data-node-format': nd.format,
      'data-in-deg': nd.inDeg,
      'data-out-deg': nd.outDeg,
      'data-search-match': isSearchMatch ? 'true' : 'false',
    })

    // Subtle glowing accent ring for active document
    if (isActive) {
      g.appendChild(
        createSvgEl('circle', {
          class: 'jade-graph-active-ring',
          cx: 0,
          cy: 0,
          r: nd.r + 5,
          fill: 'none',
          stroke: activeRingColor,
          'stroke-width': 2,
          'stroke-opacity': 0.55,
        }),
      )
      g.appendChild(
        createSvgEl('circle', {
          cx: 0,
          cy: 0,
          r: nd.r + 9,
          fill: 'none',
          stroke: activeRingColor,
          'stroke-width': 1,
          'stroke-opacity': 0.22,
        }),
      )
    }

    // Search match highlight ring
    if (q && isSearchMatch) {
      g.appendChild(
        createSvgEl('circle', {
          class: 'jade-graph-search-ring',
          cx: 0,
          cy: 0,
          r: nd.r + 4,
          fill: 'none',
          stroke: '#f59e0b',
          'stroke-width': 2,
        }),
      )
    }

    if (nd.isGhost) {
      g.appendChild(
        createSvgEl('circle', {
          class: 'jade-graph-node-circle',
          cx: 0,
          cy: 0,
          r: nd.r,
          fill: isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(100, 116, 139, 0.12)',
          stroke: nd.color,
          'stroke-width': 1.6,
          'stroke-dasharray': '3 2',
        }),
      )
      const plus = createSvgEl('text', {
        class: 'jade-graph-ghost-plus',
        x: 0,
        y: 3.3,
        'text-anchor': 'middle',
        fill: nd.color,
        'font-size': '10px',
        'font-weight': '700',
        style: 'pointer-events: none;',
      })
      plus.textContent = '+'
      g.appendChild(plus)
    } else {
      g.appendChild(
        createSvgEl('circle', {
          class: 'jade-graph-node-circle',
          cx: 0,
          cy: 0,
          r: nd.r,
          fill: nd.color,
          stroke: isActive ? '#ffffff' : isDark ? '#0f172a' : '#ffffff',
          'stroke-width': isActive ? 2.2 : 1.5,
        }),
      )
    }

    if (q && !isSearchMatch) {
      g.setAttribute('opacity', '0.16')
      g.setAttribute('data-search-dimmed', 'true')
    }

    nodesG.appendChild(g)
    nodeEls.set(nd.id, g)

    // Label below node
    const lbl = createSvgEl('text', {
      class: 'jade-graph-label',
      x: nd.x,
      y: nd.y + nd.r + (mode === 'local' ? 11.5 : 13),
      'text-anchor': 'middle',
      fill: nd.isGhost ? ghostLabelColor : labelColor,
      'font-size': mode === 'local' ? '10px' : '11px',
      'font-weight': isActive ? '600' : '500',
      'font-style': nd.isGhost ? 'italic' : 'normal',
      style: 'pointer-events: none; transition: opacity 120ms ease;',
      'data-node-id': nd.id,
    })
    lbl.textContent = truncateLabel(nd.title, mode === 'local' ? 13 : 18)
    const shouldShowLabel = showLabels || isActive || (q !== '' && isSearchMatch)
    lbl.setAttribute('opacity', shouldShowLabel ? (q && !isSearchMatch ? '0.14' : '0.92') : '0')
    labelsG.appendChild(lbl)
    labelEls.set(nd.id, lbl)
  }

  // Empty state note inside SVG if 0 visible nodes
  if (nodes.length === 0) {
    const emptyText = createSvgEl('text', {
      x: width * 0.5,
      y: height * 0.5,
      'text-anchor': 'middle',
      fill: ghostLabelColor,
      'font-size': '12px',
    })
    emptyText.textContent = '当前筛选条件下暂无节点'
    svg.appendChild(emptyText)
  }

  // Floating tooltip card
  const tooltipEl = document.createElement('div')
  tooltipEl.className =
    'jade-graph-tooltip pointer-events-none absolute z-40 hidden min-w-[180px] max-w-[260px] rounded-lg border border-border bg-card/95 text-foreground shadow-xl px-3 py-2 text-[11px] backdrop-blur-sm'
  host.appendChild(svg)
  host.appendChild(tooltipEl)

  // Pan / zoom state
  let tx = 0
  let ty = 0
  let scale = 1

  const applyTransform = () => {
    viewportG.setAttribute('transform', `translate(${tx.toFixed(1)}, ${ty.toFixed(1)}) scale(${scale.toFixed(3)})`)
    svg.setAttribute('data-zoom', scale.toFixed(3))
  }

  const resetTransform = () => {
    tx = 0
    ty = 0
    scale = 1
    applyTransform()
  }

  // Hover 1-hop neighborhood highlight + tooltip
  let hoveredId: string | null = null

  const applyBaseOpacities = () => {
    svg.removeAttribute('data-hovered-node')
    for (const nd of nodes) {
      const g = nodeEls.get(nd.id)!
      const lbl = labelEls.get(nd.id)!
      const isActive = !nd.isGhost && activePath !== '' && nd.path === activePath
      const isMatch = q ? matchedIds.has(nd.id) : true
      g.removeAttribute('data-highlight')
      g.removeAttribute('data-dimmed')
      g.setAttribute('opacity', q && !isMatch ? '0.16' : '1')
      const visLbl = showLabels || isActive || (q !== '' && isMatch)
      lbl.setAttribute('opacity', visLbl ? (q && !isMatch ? '0.14' : '0.92') : '0')
    }
    for (const { edge, el } of edgeEls) {
      el.removeAttribute('data-highlight')
      el.removeAttribute('data-dimmed')
      const dimBySearch = q && !(matchedIds.has(edge.source) || matchedIds.has(edge.target))
      el.setAttribute('opacity', dimBySearch ? '0.14' : '1')
      el.setAttribute('stroke', edge.isGhost ? edgeGhostStroke : edgeStroke)
      el.setAttribute('stroke-width', edge.isGhost ? '1.2' : '1.35')
      el.setAttribute('marker-end', `url(#${uid}-arrow)`)
    }
    tooltipEl.classList.add('hidden')
  }

  const showHover = (nd: GraphNode) => {
    hoveredId = nd.id
    svg.setAttribute('data-hovered-node', nd.id)
    const nbrs = adj.get(nd.id) || new Set<string>()
    for (const other of nodes) {
      const isNbr = other.id === nd.id || nbrs.has(other.id)
      const g = nodeEls.get(other.id)!
      const lbl = labelEls.get(other.id)!
      if (isNbr) {
        g.setAttribute('opacity', '1')
        g.setAttribute('data-highlight', 'true')
        g.removeAttribute('data-dimmed')
        lbl.setAttribute('opacity', '1')
      } else {
        g.setAttribute('opacity', '0.2')
        g.setAttribute('data-dimmed', 'true')
        g.removeAttribute('data-highlight')
        lbl.setAttribute('opacity', showLabels ? '0.2' : '0')
      }
    }
    for (const { edge, el } of edgeEls) {
      const incident = edge.source === nd.id || edge.target === nd.id
      if (incident) {
        el.setAttribute('opacity', '0.95')
        el.setAttribute('data-highlight', 'true')
        el.removeAttribute('data-dimmed')
        el.setAttribute('stroke', edgeHiStroke)
        el.setAttribute('stroke-width', '2.2')
        el.setAttribute('marker-end', `url(#${uid}-arrow-hi)`)
      } else {
        el.setAttribute('opacity', '0.2')
        el.setAttribute('data-dimmed', 'true')
        el.removeAttribute('data-highlight')
        el.setAttribute('stroke', edge.isGhost ? edgeGhostStroke : edgeStroke)
        el.setAttribute('stroke-width', edge.isGhost ? '1.2' : '1.35')
        el.setAttribute('marker-end', `url(#${uid}-arrow)`)
      }
    }

    // Build crisp tooltip content (safe textContent via DOM elements)
    tooltipEl.innerHTML = ''
    const titleRow = document.createElement('div')
    titleRow.className = 'font-semibold text-[12px] text-foreground truncate'
    titleRow.textContent = nd.title
    tooltipEl.appendChild(titleRow)

    const subRow = document.createElement('div')
    subRow.className = nd.isGhost
      ? 'text-[10px] text-amber-600 dark:text-amber-400 mt-0.5 font-medium'
      : 'text-[10px] font-mono text-muted-foreground truncate mt-0.5'
    subRow.textContent = nd.isGhost ? '悬空未建页 · 点击创建' : nd.path
    tooltipEl.appendChild(subRow)

    const degRow = document.createElement('div')
    degRow.className = 'text-[10px] text-muted-foreground mt-1 tabular-nums'
    degRow.textContent = `入链 ${nd.inDeg} · 出链 ${nd.outDeg}` + (nd.isOrphan ? ' · 孤页' : '')
    tooltipEl.appendChild(degRow)

    if (nd.tags.length > 0) {
      const tagsRow = document.createElement('div')
      tagsRow.className = 'flex flex-wrap gap-1 mt-1.5'
      for (const tg of nd.tags.slice(0, 5)) {
        const pill = document.createElement('span')
        pill.className = 'px-1.5 py-0.5 rounded bg-primary/15 text-primary text-[10px]'
        pill.textContent = '#' + tg
        tagsRow.appendChild(pill)
      }
      tooltipEl.appendChild(tagsRow)
    }

    // Position tooltip near node, clamped inside host
    const screenX = nd.x * scale + tx
    const screenY = nd.y * scale + ty
    const hostW = host.clientWidth || width
    const hostH = host.clientHeight || height
    const tipX = Math.max(8, Math.min(hostW - 220, Math.round(screenX + nd.r * scale + 12)))
    const tipY = Math.max(8, Math.min(hostH - 96, Math.round(screenY - 24)))
    tooltipEl.style.left = tipX + 'px'
    tooltipEl.style.top = tipY + 'px'
    tooltipEl.classList.remove('hidden')
  }

  // Update edges connected to a dragged node live
  const updateIncidentEdges = (nodeId: string) => {
    for (const { edge, el } of edgeEls) {
      if (edge.source !== nodeId && edge.target !== nodeId) continue
      const src = byId.get(edge.source)
      const dst = byId.get(edge.target)
      if (!src || !dst) continue
      const end = shortenSegment(src.x, src.y, dst.x, dst.y, dst.r + 3.5)
      el.setAttribute('x1', String(src.x))
      el.setAttribute('y1', String(src.y))
      el.setAttribute('x2', String(end.x2))
      el.setAttribute('y2', String(end.y2))
    }
  }

  // Interactive pointer drag (nodes + canvas pan) & wheel zoom
  let draggingNode: { nd: GraphNode; startClientX: number; startClientY: number; origX: number; origY: number; moved: boolean } | null = null
  let panning: { startClientX: number; startClientY: number; origTx: number; origTy: number } | null = null

  for (const nd of nodes) {
    const g = nodeEls.get(nd.id)!
    g.addEventListener('pointerenter', () => {
      if (!panning) showHover(nd)
    })
    g.addEventListener('pointerleave', () => {
      if (!draggingNode && hoveredId === nd.id) {
        hoveredId = null
        applyBaseOpacities()
      }
    })
    g.addEventListener('pointerdown', (e: PointerEvent) => {
      if (e.button !== 0) return
      e.stopPropagation()
      draggingNode = {
        nd,
        startClientX: e.clientX,
        startClientY: e.clientY,
        origX: nd.x,
        origY: nd.y,
        moved: false,
      }
      try { g.setPointerCapture(e.pointerId) } catch {}
    })
  }

  const onSvgPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return
    if ((e.target as Element)?.closest?.('.jade-graph-node')) return
    panning = { startClientX: e.clientX, startClientY: e.clientY, origTx: tx, origTy: ty }
    svg.style.cursor = 'grabbing'
    try { svg.setPointerCapture(e.pointerId) } catch {}
  }

  const onWindowPointerMove = (e: PointerEvent) => {
    if (draggingNode) {
      const dClientX = e.clientX - draggingNode.startClientX
      const dClientY = e.clientY - draggingNode.startClientY
      if (!draggingNode.moved && Math.hypot(dClientX, dClientY) > 4) {
        draggingNode.moved = true
      }
      if (draggingNode.moved) {
        const nd = draggingNode.nd
        nd.x = Number((draggingNode.origX + dClientX / scale).toFixed(2))
        nd.y = Number((draggingNode.origY + dClientY / scale).toFixed(2))
        const g = nodeEls.get(nd.id)!
        const lbl = labelEls.get(nd.id)!
        g.setAttribute('transform', `translate(${nd.x}, ${nd.y})`)
        lbl.setAttribute('x', String(nd.x))
        lbl.setAttribute('y', String(nd.y + nd.r + (mode === 'local' ? 11.5 : 13)))
        updateIncidentEdges(nd.id)
      }
      return
    }
    if (panning) {
      tx = panning.origTx + (e.clientX - panning.startClientX)
      ty = panning.origTy + (e.clientY - panning.startClientY)
      applyTransform()
    }
  }

  const onWindowPointerUp = () => {
    if (draggingNode) {
      const finished = draggingNode
      draggingNode = null
      if (!finished.moved) {
        if (finished.nd.isGhost) {
          onCreateGhost(finished.nd.title)
        } else if (finished.nd.path) {
          onOpenDoc(finished.nd.path)
        }
      }
    }
    if (panning) {
      panning = null
      svg.style.cursor = 'grab'
    }
  }

  const onWheel = (e: WheelEvent) => {
    e.preventDefault()
    const svgRect = svg.getBoundingClientRect()
    const mx = e.clientX - svgRect.left
    const my = e.clientY - svgRect.top
    const factor = e.deltaY < 0 ? 1.12 : 0.89
    const nextScale = Math.min(3.2, Math.max(0.35, scale * factor))
    const ratio = nextScale / scale
    tx = mx - (mx - tx) * ratio
    ty = my - (my - ty) * ratio
    scale = nextScale
    applyTransform()
  }

  svg.addEventListener('pointerdown', onSvgPointerDown)
  svg.addEventListener('wheel', onWheel, { passive: false })
  window.addEventListener('pointermove', onWindowPointerMove)
  window.addEventListener('pointerup', onWindowPointerUp)
  window.addEventListener('pointercancel', onWindowPointerUp)

  return {
    mode,
    host,
    svg,
    viewportG,
    tooltipEl,
    tx,
    ty,
    scale,
    resetTransform,
    destroy: () => {
      svg.removeEventListener('pointerdown', onSvgPointerDown)
      svg.removeEventListener('wheel', onWheel)
      window.removeEventListener('pointermove', onWindowPointerMove)
      window.removeEventListener('pointerup', onWindowPointerUp)
      window.removeEventListener('pointercancel', onWindowPointerUp)
    },
  }
}

// ===== Global Controller wired to AutoJade store & app =====

let cachedModel: GraphModel | null = null
let lastRefreshSeq = -1
let fetchCount = 0
let lastLayoutMs = 0
let globalCanvas: MountedCanvas | null = null
let localCanvas: MountedCanvas | null = null
let renderSeq = 0

async function fetchReadOnlyJson(url: string): Promise<any> {
  const res = await fetch(url, { method: 'GET' })
  const txt = await res.text()
  try {
    const parsed = JSON.parse(txt)
    if (typeof parsed === 'string') {
      try {
        return JSON.parse(parsed)
      } catch {
        return parsed
      }
    }
    return parsed
  } catch {
    return []
  }
}

async function ensureFreshModel(forceFetch: boolean): Promise<GraphModel> {
  const st = (globalThis as any).__autoJadeStore
  const seq = Number(st?.graph_refresh_seq?.value ?? st?.graph_refresh_seq ?? 0)
  if (!forceFetch && cachedModel && seq === lastRefreshSeq) {
    return cachedModel
  }
  const [linkPages, tagsIndex] = await Promise.all([
    fetchReadOnlyJson('/api/link_index?path=&depth=8'),
    fetchReadOnlyJson('/api/tags_index?path=&depth=8'),
  ])
  fetchCount += 1
  lastRefreshSeq = seq
  cachedModel = buildKnowledgeGraph(
    Array.isArray(linkPages) ? linkPages : [],
    Array.isArray(tagsIndex) ? tagsIndex : [],
  )
  return cachedModel
}

function updateLegendDom(entries: LegendEntry[]) {
  const el = document.querySelector('.jade-graph-legend') as HTMLElement | null
  if (!el) return
  el.innerHTML = ''
  for (const item of entries) {
    const span = document.createElement('span')
    span.className = 'inline-flex items-center gap-1 text-[10px] text-muted-foreground'
    const dot = document.createElement('span')
    dot.className = 'inline-block w-2.5 h-2.5 rounded-full shrink-0'
    if (item.isGhost) {
      dot.style.border = `1.5px dashed ${item.color}`
      dot.style.backgroundColor = 'transparent'
    } else {
      dot.style.backgroundColor = item.color
    }
    const lbl = document.createElement('span')
    lbl.textContent = item.label
    span.appendChild(dot)
    span.appendChild(lbl)
    el.appendChild(span)
  }
}

export async function syncKnowledgeGraphs(forceFetch = false): Promise<void> {
  const st = (globalThis as any).__autoJadeStore
  const app = (globalThis as any).__autoJadeApp
  if (!st || !app || typeof document === 'undefined') return

  const globalOpen = Boolean(st.graph_open?.value ?? st.graph_open)
  const rightOpen = Boolean(st.right_open?.value ?? st.right_open) || String(st.narrow_drawer?.value ?? st.narrow_drawer ?? '') === 'right'
  const rightTab = String(st.right_tab?.value ?? st.right_tab ?? '')
  const activePath = String(st.active_path?.value ?? st.active_path ?? '')
  const standalone = Boolean(st.standalone_mode?.value ?? st.standalone_mode)
  const localVisible = rightOpen && rightTab === 'graph' && activePath !== '' && !standalone

  if (!globalOpen && globalCanvas) {
    globalCanvas.destroy()
    globalCanvas = null
  }
  if (!localVisible && localCanvas) {
    localCanvas.destroy()
    localCanvas = null
  }
  if (!globalOpen && !localVisible) return

  const mySeq = ++renderSeq
  const full = await ensureFreshModel(forceFetch)
  if (mySeq !== renderSeq) return

  const isDark = Boolean(app.dark_mode?.value ?? app.dark_mode ?? true)
  const colorModeRaw = String(st.graph_color_mode?.value ?? st.graph_color_mode ?? 'folder')
  const colorMode: GraphColorMode = colorModeRaw === 'tag' || colorModeRaw === 'format' ? colorModeRaw : 'folder'
  const showOrphans = Boolean(st.graph_show_orphans?.value ?? st.graph_show_orphans ?? true)
  const showGhosts = Boolean(st.graph_show_ghosts?.value ?? st.graph_show_ghosts ?? true)
  const showLabels = Boolean(st.graph_show_labels?.value ?? st.graph_show_labels ?? true)
  const searchQuery = String(st.graph_search?.value ?? st.graph_search ?? '')
  const localDepth: 1 | 2 = Number(st.graph_local_depth?.value ?? st.graph_local_depth ?? 1) === 2 ? 2 : 1

  let globalStatsStr = ''
  let topHubTitle = ''
  let topHubPath = ''
  let topHubDeg = 0
  let localStatsStr = ''

  // Compute Top Hub from full graph (real docs only)
  const existingDocs = full.nodes.filter((n) => !n.isGhost)
  existingDocs.sort((a, b) => {
    const da = a.inDeg + a.outDeg
    const db = b.inDeg + b.outDeg
    if (db !== da) return db - da
    if (b.inDeg !== a.inDeg) return b.inDeg - a.inDeg
    return a.path.localeCompare(b.path)
  })
  if (existingDocs.length > 0) {
    const top = existingDocs[0]
    const deg = top.inDeg + top.outDeg
    if (deg > 0) {
      topHubTitle = top.title
      topHubPath = top.path
      topHubDeg = deg
    }
  }

  const onOpenDoc = (p: string) => {
    ;(globalThis as any).__autoJadeApp?.ActGraphOpenDoc?.(p)
  }
  const onCreateGhost = (target: string) => {
    ;(globalThis as any).__autoJadeApp?.ActGraphCreateGhost?.(target)
  }

  // 1. Render Global Knowledge Graph
  if (globalOpen) {
    const host = document.querySelector('.jade-graph-global-host') as HTMLElement | null
    if (host) {
      const visNodes: GraphNode[] = full.nodes
        .filter((n) => (showOrphans || !n.isOrphan) && (showGhosts || !n.isGhost))
        .map((n) => ({ ...n, tags: [...n.tags] }))
      const visSet = new Set(visNodes.map((n) => n.id))
      const visEdges = full.edges.filter((e) => visSet.has(e.source) && visSet.has(e.target)).map((e) => ({ ...e }))
      const visAdj = new Map<string, Set<string>>()
      for (const n of visNodes) visAdj.set(n.id, new Set())
      for (const e of visEdges) {
        visAdj.get(e.source)!.add(e.target)
        visAdj.get(e.target)!.add(e.source)
      }

      const legend = applyClusterColors(visNodes, colorMode, isDark)
      const rect = host.getBoundingClientRect()
      const w = Math.max(560, Math.round(rect.width || 960))
      const h = Math.max(420, Math.round(rect.height || 620))
      const perf = runForceLayout(visNodes, visEdges, w, h, { compact: false })
      lastLayoutMs = perf.layoutMs

      const nOrphans = visNodes.filter((n) => n.isOrphan).length
      const nGhosts = visNodes.filter((n) => n.isGhost).length
      globalStatsStr = `${visNodes.length} 节点 · ${visEdges.length} 连接 · ${nOrphans} 孤页 · ${nGhosts} 悬空`

      if (globalCanvas) globalCanvas.destroy()
      globalCanvas = renderInteractiveSvg({
        mode: 'global',
        host,
        nodes: visNodes,
        edges: visEdges,
        adj: visAdj,
        activePath,
        colorMode,
        showLabels,
        searchQuery,
        isDark,
        layoutMs: perf.layoutMs,
        onOpenDoc,
        onCreateGhost,
      })
      updateLegendDom(legend)
    }
  }

  // 2. Render Local Star Graph in Right Sidebar
  if (localVisible) {
    const host = document.querySelector('.jade-graph-local-host') as HTMLElement | null
    if (host) {
      const sub = extractLocalSubgraph(full, activePath, localDepth)
      applyClusterColors(sub.nodes, colorMode, isDark)
      const rect = host.getBoundingClientRect()
      const w = Math.max(220, Math.round(rect.width || 256))
      const h = Math.max(250, Math.round(rect.height || 340))
      const perf = runForceLayout(sub.nodes, sub.edges, w, h, { centerId: activePath, compact: true })
      lastLayoutMs = perf.layoutMs
      localStatsStr = `${sub.nodes.length} 节点 · ${sub.edges.length} 连接`

      if (localCanvas) localCanvas.destroy()
      localCanvas = renderInteractiveSvg({
        mode: 'local',
        host,
        nodes: sub.nodes,
        edges: sub.edges,
        adj: sub.adj,
        activePath,
        colorMode,
        showLabels: true,
        searchQuery: '',
        isDark,
        layoutMs: perf.layoutMs,
        localDepth,
        onOpenDoc: (p) => {
          // Local Graph click opens doc without needing to toggle Global Graph
          ;(globalThis as any).__autoJadeApp?.OpenLink?.(p)
        },
        onCreateGhost,
      })
    }
  }

  if (globalStatsStr || localStatsStr) {
    st.GraphStatsUpdate?.(globalStatsStr, topHubTitle, topHubPath, topHubDeg, localStatsStr)
  }
}

export function benchmarkForceLayout(nodeCount = 200): {
  nodeCount: number
  edgeCount: number
  iterations: number
  layoutMs: number
} {
  const folders = ['arch', 'notes', 'specs', 'journal', 'guide']
  const tags = ['核心', '算法', '设计', '笔记', '图谱']
  const pages: RawLinkPage[] = []
  const tagMap = new Map<string, string[]>()

  for (let i = 0; i < nodeCount; i++) {
    const folder = folders[i % folders.length]
    const stem = `doc_${String(i).padStart(3, '0')}`
    const rel = `${folder}/${stem}.ad`
    const links: RawLinkItem[] = []
    if (i > 0) {
      // Deterministic spanning tree + small-world hub edges
      const p1 = (i - 1) >> 1
      const p1Rel = `${folders[p1 % folders.length]}/doc_${String(p1).padStart(3, '0')}.ad`
      links.push({ target: `doc_${String(p1).padStart(3, '0')}`, exists: true, target_path: p1Rel })
      if (i % 5 === 0 && i > 5) {
        const hub = i % 15
        const hubRel = `${folders[hub % folders.length]}/doc_${String(hub).padStart(3, '0')}.ad`
        links.push({ target: `doc_${String(hub).padStart(3, '0')}`, exists: true, target_path: hubRel })
      }
    }
    pages.push({ path: rel, title: stem, ext: i % 4 === 0 ? 'md' : 'ad', dtitle: stem, links })
    const tg = tags[i % tags.length]
    if (!tagMap.has(tg)) tagMap.set(tg, [])
    tagMap.get(tg)!.push(rel)
  }

  const tagRows: RawTagRow[] = Array.from(tagMap.entries()).map(([tag, paths]) => ({ tag, paths }))
  const model = buildKnowledgeGraph(pages, tagRows)
  applyClusterColors(model.nodes, 'folder', true)
  const perf = runForceLayout(model.nodes, model.edges, 1080, 680, { compact: false })
  return {
    nodeCount: model.nodes.length,
    edgeCount: model.edges.length,
    iterations: perf.iterations,
    layoutMs: perf.layoutMs,
  }
}

export function installKnowledgeGraphBridge(): void {
  const g = globalThis as any
  g.__autoJadeGraphEngine = {
    refresh: (forceFetch = false) => syncKnowledgeGraphs(forceFetch),
    resetView: (which?: 'global' | 'local') => {
      if (!which || which === 'global') globalCanvas?.resetTransform()
      if (!which || which === 'local') localCanvas?.resetTransform()
    },
    benchmarkLayout: (n = 200) => benchmarkForceLayout(n),
    getState: () => ({
      lastLayoutMs,
      fetchCount,
      globalMounted: Boolean(globalCanvas),
      localMounted: Boolean(localCanvas),
      cachedNodeCount: cachedModel?.nodes.length ?? 0,
      cachedEdgeCount: cachedModel?.edges.length ?? 0,
    }),
  }
}
