import type {
  GraphConfig,
  GraphEdge,
  GraphNode,
  IndexMode,
  InputFormat,
  ParseError,
  ParseResult,
} from './types'

function defaultCoord(idx: number, total: number): { x: number; y: number; z: number } {
  const count = Math.max(1, total)
  const angle = (2 * Math.PI * idx) / count - Math.PI / 2
  const radius = Math.min(220, Math.max(90, count * 28))
  return {
    x: Math.round(Math.cos(angle) * radius),
    y: Math.round(Math.sin(angle) * radius),
    z: Math.round(Math.sin(angle * 2) * 40),
  }
}

function makeEdgeId(idx: number, source: string, target: string): string {
  return `e-${idx}-${source}-${target}`
}

function isValidNumber(token: string): boolean {
  if (!token) return false
  const n = Number(token)
  return Number.isFinite(n)
}

function compareNodeIds(a: string, b: string, indexMode: IndexMode): number {
  if (indexMode !== 'custom') {
    const na = Number(a)
    const nb = Number(b)
    if (Number.isFinite(na) && Number.isFinite(nb)) {
      return na - nb
    }
  }
  return a.localeCompare(b, 'vi', { numeric: true })
}

function preserveExistingNode(
  id: string,
  idx: number,
  total: number,
  existingMap: Map<string, GraphNode>,
): GraphNode {
  const prev = existingMap.get(id)
  if (prev) {
    return { ...prev, id }
  }
  const pos = defaultCoord(idx, total)
  return {
    id,
    label: id,
    x: pos.x,
    y: pos.y,
    z: pos.z,
  }
}

export function parseEdgeList(
  text: string,
  config: GraphConfig,
  existingNodes: GraphNode[],
  existingEdges: GraphEdge[],
): ParseResult {
  const errors: ParseError[] = []
  const nodeIdSet = new Set<string>()
  const nodeOrder: string[] = []
  const rawEdges: { source: string; target: string; weight?: number; line: number }[] = []
  let hasAnyWeight = false

  const lines = text.replace(/\r\n/g, '\n').split('\n')
  lines.forEach((rawLine, i) => {
    const lineNum = i + 1
    const clean = rawLine.replace(/(#|\/\/).*$/, '').trim()
    if (!clean) return

    const tokens = clean.split(/[\s,;]+/).filter(Boolean)
    if (tokens.length === 1) {
      const u = tokens[0]
      if (!nodeIdSet.has(u)) {
        nodeIdSet.add(u)
        nodeOrder.push(u)
      }
      return
    }

    if (tokens.length === 2 || tokens.length === 3) {
      const [u, v, wToken] = tokens
      if (!nodeIdSet.has(u)) {
        nodeIdSet.add(u)
        nodeOrder.push(u)
      }
      if (!nodeIdSet.has(v)) {
        nodeIdSet.add(v)
        nodeOrder.push(v)
      }
      let weight: number | undefined
      if (wToken !== undefined) {
        if (!isValidNumber(wToken)) {
          errors.push({ line: lineNum, message: `Trọng số "${wToken}" không hợp lệ.` })
          return
        }
        weight = Number(wToken)
        if (!config.allowNegativeWeights && weight < 0) {
          errors.push({
            line: lineNum,
            message: `Trọng số âm (${weight}) đang bị tắt trong cấu hình.`,
          })
        }
        hasAnyWeight = true
      }
      rawEdges.push({ source: u, target: v, weight, line: lineNum })
      return
    }

    errors.push({
      line: lineNum,
      message: `Cú pháp không hợp lệ (cần 1, 2 hoặc 3 giá trị: "u", "u v", hoặc "u v w").`,
    })
  })

  if (config.indexMode !== 'custom') {
    nodeOrder.sort((a, b) => compareNodeIds(a, b, config.indexMode))
  }

  const existingNodeMap = new Map(existingNodes.map((n) => [n.id, n]))
  const nodes = nodeOrder.map((id, idx) =>
    preserveExistingNode(id, idx, nodeOrder.length, existingNodeMap),
  )

  // Match existing edges by (source, target) occurrence order to preserve color/label
  const edgeBuckets = new Map<string, GraphEdge[]>()
  for (const e of existingEdges) {
    const key = config.directed
      ? `${e.source}->${e.target}`
      : [e.source, e.target].sort().join('--')
    const bucket = edgeBuckets.get(key) ?? []
    bucket.push(e)
    edgeBuckets.set(key, bucket)
  }

  const edges: GraphEdge[] = rawEdges.map((re, idx) => {
    const key = config.directed
      ? `${re.source}->${re.target}`
      : [re.source, re.target].sort().join('--')
    const bucket = edgeBuckets.get(key)
    const prev = bucket?.shift()
    return {
      id: prev?.id ?? makeEdgeId(idx + 1, re.source, re.target),
      source: re.source,
      target: re.target,
      weight: re.weight ?? (config.weighted ? 1 : undefined),
      color: prev?.color,
      label: prev?.label,
    }
  })

  return { nodes, edges, errors, detectedWeighted: hasAnyWeight }
}

export function parseParentArray(
  text: string,
  config: GraphConfig,
  existingNodes: GraphNode[],
  existingEdges: GraphEdge[],
): ParseResult {
  const errors: ParseError[] = []
  const clean = text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/(#|\/\/).*$/, '').trim())
    .filter(Boolean)
    .join(' ')

  if (!clean) {
    return { nodes: [], edges: [], errors: [] }
  }

  const tokens = clean.split(/[\s,;]+/).filter(Boolean)
  const base = config.indexMode === '0-based' ? 0 : 1
  const n = tokens.length
  const existingNodeMap = new Map(existingNodes.map((node) => [node.id, node]))

  const nodes: GraphNode[] = []
  for (let i = 0; i < n; i++) {
    const id = String(i + base)
    nodes.push(preserveExistingNode(id, i, n, existingNodeMap))
  }

  const edges: GraphEdge[] = []
  const seenEdgeMap = new Map<string, GraphEdge>()
  for (const e of existingEdges) {
    seenEdgeMap.set(`${e.source}->${e.target}`, e)
  }

  tokens.forEach((tok, i) => {
    const nodeIdx = i + base
    const normalized = tok.toLowerCase()
    if (
      normalized === '-' ||
      normalized === 'none' ||
      normalized === 'null' ||
      (base === 0 && normalized === '-1') ||
      (base === 1 && normalized === '0')
    ) {
      return
    }
    if (!/^-?\d+$/.test(tok)) {
      errors.push({
        line: 1,
        message: `Giá trị cha "${tok}" cho đỉnh ${nodeIdx} phải là số nguyên.`,
      })
      return
    }
    const parentIdx = Number(tok)
    if (parentIdx === -1 && base === 0) return
    if (parentIdx === 0 && base === 1) return
    if (parentIdx < base || parentIdx >= base + n) {
      errors.push({
        line: 1,
        message: `Cha ${parentIdx} của đỉnh ${nodeIdx} nằm ngoài phạm vi [${base}..${base + n - 1}].`,
      })
      return
    }
    const source = String(parentIdx)
    const target = String(nodeIdx)
    const prev = seenEdgeMap.get(`${source}->${target}`)
    edges.push({
      id: prev?.id ?? makeEdgeId(edges.length + 1, source, target),
      source,
      target,
      weight: config.weighted ? (prev?.weight ?? 1) : undefined,
      color: prev?.color,
      label: prev?.label,
    })
  })

  return { nodes, edges, errors }
}

export function parseAdjacencyMatrix(
  text: string,
  config: GraphConfig,
  existingNodes: GraphNode[],
  existingEdges: GraphEdge[],
): ParseResult {
  const errors: ParseError[] = []
  const rows: { line: number; values: string[] }[] = []

  text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .forEach((rawLine, i) => {
      const clean = rawLine.replace(/(#|\/\/).*$/, '').trim()
      if (!clean) return
      const values = clean.split(/[\s,;]+/).filter(Boolean)
      rows.push({ line: i + 1, values })
    })

  if (rows.length === 0) {
    return { nodes: [], edges: [], errors: [] }
  }

  const n = rows.length
  for (const row of rows) {
    if (row.values.length !== n) {
      errors.push({
        line: row.line,
        message: `Ma trận kề phải vuông (${n}×${n}), nhưng dòng ${row.line} có ${row.values.length} phần tử.`,
      })
    }
  }

  const base = config.indexMode === '0-based' ? 0 : 1
  const existingNodeMap = new Map(existingNodes.map((node) => [node.id, node]))
  const nodes: GraphNode[] = []
  for (let i = 0; i < n; i++) {
    const id = String(i + base)
    nodes.push(preserveExistingNode(id, i, n, existingNodeMap))
  }

  const edgeBuckets = new Map<string, GraphEdge[]>()
  for (const e of existingEdges) {
    const key = `${e.source}->${e.target}`
    const list = edgeBuckets.get(key) ?? []
    list.push(e)
    edgeBuckets.set(key, list)
  }

  const edges: GraphEdge[] = []
  let detectedWeighted = false

  for (let i = 0; i < n; i++) {
    const row = rows[i]
    for (let j = 0; j < Math.min(n, row.values.length); j++) {
      if (!config.directed && j < i) continue
      const tok = row.values[j]
      const lower = tok.toLowerCase()
      if (tok === '0' || tok === '.' || tok === '-' || lower === 'inf' || lower === '∞') {
        continue
      }
      if (!isValidNumber(tok)) {
        errors.push({
          line: row.line,
          message: `Ô (${i + 1}, ${j + 1}) có giá trị "${tok}" không hợp lệ.`,
        })
        continue
      }
      const val = Number(tok)
      if (val === 0) continue
      if (val !== 1) detectedWeighted = true

      const source = String(i + base)
      const target = String(j + base)
      const prev = edgeBuckets.get(`${source}->${target}`)?.shift()
      edges.push({
        id: prev?.id ?? makeEdgeId(edges.length + 1, source, target),
        source,
        target,
        weight: config.weighted || val !== 1 ? val : undefined,
        color: prev?.color,
        label: prev?.label,
      })
    }
  }

  return { nodes, edges, errors, detectedWeighted }
}

export function parseGraphText(
  text: string,
  config: GraphConfig,
  existingNodes: GraphNode[] = [],
  existingEdges: GraphEdge[] = [],
): ParseResult {
  switch (config.inputFormat) {
    case 'parent-array':
      return parseParentArray(text, config, existingNodes, existingEdges)
    case 'adjacency-matrix':
      return parseAdjacencyMatrix(text, config, existingNodes, existingEdges)
    case 'edge-list':
    default:
      return parseEdgeList(text, config, existingNodes, existingEdges)
  }
}

export function serializeGraph(
  nodes: GraphNode[],
  edges: GraphEdge[],
  config: GraphConfig,
  format: InputFormat = config.inputFormat,
): string {
  if (nodes.length === 0) return ''

  const sortedNodes = [...nodes].sort((a, b) => compareNodeIds(a.id, b.id, config.indexMode))

  if (format === 'edge-list') {
    const connected = new Set<string>()
    const lines: string[] = []
    for (const e of edges) {
      connected.add(e.source)
      connected.add(e.target)
      if (config.weighted || e.weight !== undefined) {
        lines.push(`${e.source} ${e.target} ${e.weight ?? 1}`)
      } else {
        lines.push(`${e.source} ${e.target}`)
      }
    }
    for (const n of sortedNodes) {
      if (!connected.has(n.id)) {
        lines.push(n.id)
      }
    }
    return lines.join('\n')
  }

  if (format === 'parent-array') {
    const base = config.indexMode === '0-based' ? 0 : 1
    const sentinel = base === 0 ? '-1' : '0'
    const idToIdx = new Map<string, number>()
    sortedNodes.forEach((n, idx) => idToIdx.set(n.id, idx))

    const parent = new Array<string>(sortedNodes.length).fill(sentinel)
    const adj = new Map<string, string[]>()
    for (const n of sortedNodes) adj.set(n.id, [])
    for (const e of edges) {
      if (config.directed) {
        const tIdx = idToIdx.get(e.target)
        if (tIdx !== undefined && parent[tIdx] === sentinel && e.source !== e.target) {
          parent[tIdx] = e.source
        }
      } else {
        adj.get(e.source)?.push(e.target)
        adj.get(e.target)?.push(e.source)
      }
    }
    if (!config.directed) {
      const visited = new Set<string>()
      for (const root of sortedNodes) {
        if (visited.has(root.id)) continue
        const queue = [root.id]
        visited.add(root.id)
        while (queue.length > 0) {
          const u = queue.shift()!
          for (const v of adj.get(u) ?? []) {
            if (visited.has(v)) continue
            visited.add(v)
            const vIdx = idToIdx.get(v)
            if (vIdx !== undefined) parent[vIdx] = u
            queue.push(v)
          }
        }
      }
    }
    return parent.join(' ')
  }

  // adjacency-matrix
  const n = sortedNodes.length
  const idToIdx = new Map<string, number>()
  sortedNodes.forEach((node, idx) => idToIdx.set(node.id, idx))
  const mat: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0))

  for (const e of edges) {
    const i = idToIdx.get(e.source)
    const j = idToIdx.get(e.target)
    if (i === undefined || j === undefined) continue
    const val = config.weighted || e.weight !== undefined ? (e.weight ?? 1) : 1
    mat[i][j] = val
    if (!config.directed) {
      mat[j][i] = val
    }
  }
  return mat.map((row) => row.join(' ')).join('\n')
}
