import type { DegreeInfo, GraphAnalysis, GraphState } from './types'

export function analyzeGraph(state: GraphState): GraphAnalysis {
  const { nodes, edges, config } = state
  const nodeCount = nodes.length
  const edgeCount = edges.length

  if (nodeCount === 0) {
    return {
      nodeCount: 0,
      edgeCount: 0,
      density: 0,
      hasSelfLoop: false,
      hasMultiEdge: false,
      hasNegativeWeight: false,
      isConnected: true,
      componentCount: 0,
      isBipartite: true,
      hasCycle: false,
      isTree: false,
      isForest: true,
      isDAG: config.directed,
      diameter: null,
      degrees: [],
    }
  }

  const maxEdges = config.directed
    ? nodeCount * (nodeCount - 1)
    : (nodeCount * (nodeCount - 1)) / 2
  const density = maxEdges > 0 ? Math.min(1, edgeCount / maxEdges) : 0

  let hasSelfLoop = false
  let hasMultiEdge = false
  let hasNegativeWeight = false

  const seenPairs = new Set<string>()
  const undirAdj = new Map<string, { to: string; edgeId: string }[]>()
  const dirAdj = new Map<string, string[]>()
  const inDeg = new Map<string, number>()
  const outDeg = new Map<string, number>()
  const deg = new Map<string, number>()

  for (const n of nodes) {
    undirAdj.set(n.id, [])
    dirAdj.set(n.id, [])
    inDeg.set(n.id, 0)
    outDeg.set(n.id, 0)
    deg.set(n.id, 0)
  }

  for (const e of edges) {
    if (e.source === e.target) hasSelfLoop = true
    if (e.weight !== undefined && e.weight < 0) hasNegativeWeight = true

    const pairKey = config.directed
      ? `${e.source}->${e.target}`
      : [e.source, e.target].sort().join('--')
    if (seenPairs.has(pairKey)) hasMultiEdge = true
    seenPairs.add(pairKey)

    outDeg.set(e.source, (outDeg.get(e.source) ?? 0) + 1)
    inDeg.set(e.target, (inDeg.get(e.target) ?? 0) + 1)
    deg.set(e.source, (deg.get(e.source) ?? 0) + 1)
    if (e.source !== e.target) {
      deg.set(e.target, (deg.get(e.target) ?? 0) + 1)
    } else {
      deg.set(e.target, (deg.get(e.target) ?? 0) + 1)
    }

    dirAdj.get(e.source)?.push(e.target)
    undirAdj.get(e.source)?.push({ to: e.target, edgeId: e.id })
    if (e.source !== e.target) {
      undirAdj.get(e.target)?.push({ to: e.source, edgeId: e.id })
    }
  }

  // Weakly connected components (or connected components for undirected)
  const visited = new Set<string>()
  let componentCount = 0
  for (const n of nodes) {
    if (visited.has(n.id)) continue
    componentCount++
    const q = [n.id]
    visited.add(n.id)
    while (q.length > 0) {
      const u = q.shift()!
      for (const next of undirAdj.get(u) ?? []) {
        if (!visited.has(next.to)) {
          visited.add(next.to)
          q.push(next.to)
        }
      }
    }
  }
  const isConnected = componentCount === 1

  // Bipartite check (on underlying undirected graph)
  let isBipartite = !hasSelfLoop
  if (isBipartite) {
    const color = new Map<string, number>()
    for (const n of nodes) {
      if (color.has(n.id)) continue
      color.set(n.id, 0)
      const q = [n.id]
      while (q.length > 0 && isBipartite) {
        const u = q.shift()!
        const cu = color.get(u)!
        for (const next of undirAdj.get(u) ?? []) {
          if (!color.has(next.to)) {
            color.set(next.to, 1 - cu)
            q.push(next.to)
          } else if (color.get(next.to) === cu) {
            isBipartite = false
            break
          }
        }
      }
    }
  }

  // Cycle detection
  let hasCycle = hasSelfLoop
  if (!hasCycle) {
    if (config.directed) {
      // 0 = unvisited, 1 = visiting, 2 = done
      const stateMap = new Map<string, number>()
      const dfs = (u: string): boolean => {
        stateMap.set(u, 1)
        for (const v of dirAdj.get(u) ?? []) {
          const st = stateMap.get(v) ?? 0
          if (st === 1) return true
          if (st === 0 && dfs(v)) return true
        }
        stateMap.set(u, 2)
        return false
      }
      for (const n of nodes) {
        if ((stateMap.get(n.id) ?? 0) === 0 && dfs(n.id)) {
          hasCycle = true
          break
        }
      }
    } else {
      const seen = new Set<string>()
      const dfs = (u: string, prevEdgeId: string | null): boolean => {
        seen.add(u)
        for (const next of undirAdj.get(u) ?? []) {
          if (next.edgeId === prevEdgeId) continue
          if (seen.has(next.to)) return true
          if (dfs(next.to, next.edgeId)) return true
        }
        return false
      }
      for (const n of nodes) {
        if (!seen.has(n.id) && dfs(n.id, null)) {
          hasCycle = true
          break
        }
      }
    }
  }

  const isTree = !config.directed && isConnected && !hasCycle && edgeCount === nodeCount - 1
  const isForest = !config.directed && !hasCycle
  const isDAG = config.directed && !hasCycle

  // Unweighted diameter for connected graphs up to 80 nodes
  let diameter: number | null = null
  if (isConnected && nodeCount >= 2 && nodeCount <= 80) {
    let maxDist = 0
    for (const start of nodes) {
      const dist = new Map<string, number>([[start.id, 0]])
      const q = [start.id]
      while (q.length > 0) {
        const u = q.shift()!
        const du = dist.get(u)!
        if (du > maxDist) maxDist = du
        const neighbors = config.directed
          ? (dirAdj.get(u) ?? [])
          : (undirAdj.get(u) ?? []).map((x) => x.to)
        for (const v of neighbors) {
          if (!dist.has(v)) {
            dist.set(v, du + 1)
            q.push(v)
          }
        }
      }
      if (config.directed && dist.size < nodeCount) {
        diameter = null
        maxDist = -1
        break
      }
    }
    if (maxDist >= 0) diameter = maxDist
  }

  const degrees: DegreeInfo[] = nodes.map((n) => ({
    id: n.id,
    label: n.label,
    degree: deg.get(n.id) ?? 0,
    inDegree: inDeg.get(n.id) ?? 0,
    outDegree: outDeg.get(n.id) ?? 0,
  }))

  return {
    nodeCount,
    edgeCount,
    density,
    hasSelfLoop,
    hasMultiEdge,
    hasNegativeWeight,
    isConnected,
    componentCount,
    isBipartite,
    hasCycle,
    isTree,
    isForest,
    isDAG,
    diameter,
    degrees,
  }
}
