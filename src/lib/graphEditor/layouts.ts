import type { GraphEdge, GraphNode, LayoutMode } from './types'

function seededOffset(idx: number, salt: number): number {
  const x = Math.sin((idx + 1) * 12.9898 + salt * 78.233) * 43758.5453
  return x - Math.floor(x) - 0.5
}

export function layoutCircle(nodes: GraphNode[]): GraphNode[] {
  const n = nodes.length
  if (n === 0) return nodes
  if (n === 1) return [{ ...nodes[0], x: 0, y: 0, z: 0 }]

  const radius = Math.min(240, Math.max(105, n * 30))
  const golden = Math.PI * (3 - Math.sqrt(5))

  return nodes.map((node, i) => {
    const angle = (2 * Math.PI * i) / n - Math.PI / 2
    // Distribute 3D positions smoothly on a sphere while keeping 2D as crisp circle
    const ySphere = 1 - (i / Math.max(1, n - 1)) * 2
    const rSphere = Math.sqrt(Math.max(0, 1 - ySphere * ySphere))
    const theta = golden * i
    const z3 = Math.round(Math.sin(theta) * rSphere * radius * 0.55)
    return {
      ...node,
      x: Math.round(Math.cos(angle) * radius),
      y: Math.round(Math.sin(angle) * radius),
      z: n <= 4 ? Math.round(Math.sin(angle) * 35) : z3,
    }
  })
}

export function layoutGrid(nodes: GraphNode[]): GraphNode[] {
  const n = nodes.length
  if (n === 0) return nodes
  const cols = Math.ceil(Math.sqrt(n))
  const rows = Math.ceil(n / cols)
  const spacingX = Math.min(130, Math.max(85, 520 / Math.max(1, cols)))
  const spacingY = Math.min(120, Math.max(80, 420 / Math.max(1, rows)))

  return nodes.map((node, i) => {
    const col = i % cols
    const row = Math.floor(i / cols)
    const x = Math.round((col - (cols - 1) / 2) * spacingX)
    const y = Math.round((row - (rows - 1) / 2) * spacingY)
    const z = Math.round(((col + row) % 2 === 0 ? 1 : -1) * 28)
    return { ...node, x, y, z }
  })
}

export function layoutTree(
  nodes: GraphNode[],
  edges: GraphEdge[],
  directed: boolean,
): GraphNode[] {
  const n = nodes.length
  if (n === 0) return nodes
  if (n === 1) return [{ ...nodes[0], x: 0, y: 0, z: 0 }]

  const adj = new Map<string, string[]>()
  const inDeg = new Map<string, number>()
  for (const node of nodes) {
    adj.set(node.id, [])
    inDeg.set(node.id, 0)
  }

  for (const e of edges) {
    if (e.source === e.target) continue
    if (!adj.has(e.source) || !adj.has(e.target)) continue
    adj.get(e.source)!.push(e.target)
    inDeg.set(e.target, (inDeg.get(e.target) ?? 0) + 1)
    if (!directed) {
      adj.get(e.target)!.push(e.source)
    }
  }

  const level = new Map<string, number>()
  const queue: string[] = []

  // Prefer nodes with in-degree 0 as roots
  const roots = directed
    ? nodes.filter((node) => (inDeg.get(node.id) ?? 0) === 0)
    : [nodes[0]]

  for (const r of roots) {
    if (!level.has(r.id)) {
      level.set(r.id, 0)
      queue.push(r.id)
    }
  }

  const processQueue = () => {
    while (queue.length > 0) {
      const u = queue.shift()!
      const lv = level.get(u) ?? 0
      for (const v of adj.get(u) ?? []) {
        if (!level.has(v)) {
          level.set(v, lv + 1)
          queue.push(v)
        }
      }
    }
  }

  processQueue()

  // Handle disconnected components or pure cycles
  for (const node of nodes) {
    if (!level.has(node.id)) {
      level.set(node.id, 0)
      queue.push(node.id)
      processQueue()
    }
  }

  const layers = new Map<number, GraphNode[]>()
  let maxLayer = 0
  for (const node of nodes) {
    const lv = level.get(node.id) ?? 0
    if (lv > maxLayer) maxLayer = lv
    const bucket = layers.get(lv) ?? []
    bucket.push(node)
    layers.set(lv, bucket)
  }

  const spacingY = maxLayer > 0 ? Math.min(125, Math.max(78, 420 / maxLayer)) : 0
  const posMap = new Map<string, { x: number; y: number; z: number }>()

  for (let lv = 0; lv <= maxLayer; lv++) {
    const group = layers.get(lv) ?? []
    const spacingX = Math.min(130, Math.max(78, 560 / Math.max(1, group.length)))
    group.forEach((node, idx) => {
      const x = Math.round((idx - (group.length - 1) / 2) * spacingX)
      const y = Math.round((lv - maxLayer / 2) * spacingY)
      const z = Math.round(seededOffset(idx + lv * 17, 3) * 55)
      posMap.set(node.id, { x, y, z })
    })
  }

  return nodes.map((node) => {
    const p = posMap.get(node.id)
    return p ? { ...node, ...p } : node
  })
}

export function layoutForce(nodes: GraphNode[], edges: GraphEdge[]): GraphNode[] {
  const n = nodes.length
  if (n === 0) return nodes
  if (n === 1) return [{ ...nodes[0], x: 0, y: 0, z: 0 }]

  // Initialize from circle to stay deterministic and avoid overlap
  const pos = nodes.map((_node, i) => {
    const angle = (2 * Math.PI * i) / n - Math.PI / 2
    const r = Math.max(95, n * 24)
    return {
      x: Math.cos(angle) * r + seededOffset(i, 1) * 18,
      y: Math.sin(angle) * r + seededOffset(i, 2) * 18,
      z: seededOffset(i, 3) * r * 0.65,
    }
  })

  const idToIdx = new Map<string, number>()
  nodes.forEach((node, i) => idToIdx.set(node.id, i))

  const area = 460 * 380
  const k = Math.sqrt(area / n) * 1.15
  const iterations = Math.min(140, Math.max(60, n * 8))

  for (let iter = 0; iter < iterations; iter++) {
    const disp = pos.map(() => ({ x: 0, y: 0, z: 0 }))
    const temp = (1 - iter / iterations) * 110 + 4

    // Repulsive force (3D)
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const dx = pos[i].x - pos[j].x
        const dy = pos[i].y - pos[j].y
        const dz = pos[i].z - pos[j].z
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.01
        const force = (k * k) / dist
        const fx = (dx / dist) * force
        const fy = (dy / dist) * force
        const fz = (dz / dist) * force
        disp[i].x += fx
        disp[i].y += fy
        disp[i].z += fz
        disp[j].x -= fx
        disp[j].y -= fy
        disp[j].z -= fz
      }
    }

    // Attractive force along edges
    for (const e of edges) {
      if (e.source === e.target) continue
      const u = idToIdx.get(e.source)
      const v = idToIdx.get(e.target)
      if (u === undefined || v === undefined) continue
      const dx = pos[u].x - pos[v].x
      const dy = pos[u].y - pos[v].y
      const dz = pos[u].z - pos[v].z
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.01
      const force = (dist * dist) / k
      const fx = (dx / dist) * force
      const fy = (dy / dist) * force
      const fz = (dz / dist) * force
      disp[u].x -= fx
      disp[u].y -= fy
      disp[u].z -= fz
      disp[v].x += fx
      disp[v].y += fy
      disp[v].z += fz
    }

    // Mild gravity toward center
    for (let i = 0; i < n; i++) {
      disp[i].x -= pos[i].x * 0.08
      disp[i].y -= pos[i].y * 0.08
      disp[i].z -= pos[i].z * 0.1

      const dLen = Math.sqrt(
        disp[i].x * disp[i].x + disp[i].y * disp[i].y + disp[i].z * disp[i].z,
      ) || 0.01
      const step = Math.min(dLen, temp)
      pos[i].x += (disp[i].x / dLen) * step
      pos[i].y += (disp[i].y / dLen) * step
      pos[i].z += (disp[i].z / dLen) * step
    }
  }

  // Re-center and clamp to comfortable viewport box
  const meanX = pos.reduce((s, p) => s + p.x, 0) / n
  const meanY = pos.reduce((s, p) => s + p.y, 0) / n
  const meanZ = pos.reduce((s, p) => s + p.z, 0) / n

  const maxAbs = Math.max(
    1,
    ...pos.flatMap((p) => [Math.abs(p.x - meanX), Math.abs(p.y - meanY)]),
  )
  const scale = maxAbs > 240 ? 240 / maxAbs : maxAbs < 120 ? 150 / maxAbs : 1

  return nodes.map((node, i) => ({
    ...node,
    x: Math.round((pos[i].x - meanX) * scale),
    y: Math.round((pos[i].y - meanY) * scale),
    z: Math.round(Math.max(-140, Math.min(140, (pos[i].z - meanZ) * scale * 0.75))),
  }))
}

export function applyLayout(
  nodes: GraphNode[],
  edges: GraphEdge[],
  mode: LayoutMode,
  directed: boolean,
): GraphNode[] {
  switch (mode) {
    case 'circle':
      return layoutCircle(nodes)
    case 'grid':
      return layoutGrid(nodes)
    case 'tree':
      return layoutTree(nodes, edges, directed)
    case 'force':
    default:
      return layoutForce(nodes, edges)
  }
}
