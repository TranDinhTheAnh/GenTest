import type { AlgoRunResult, AlgoStep, GraphAlgoId, GraphEdge, GraphState } from './types'

const INF_STR = '∞'

interface AdjItem {
  to: string
  edgeId: string
  weight: number
}

function buildAdj(state: GraphState, forceUndirected = false): Map<string, AdjItem[]> {
  const adj = new Map<string, AdjItem[]>()
  for (const n of state.nodes) adj.set(n.id, [])
  for (const e of state.edges) {
    const w = e.weight ?? 1
    adj.get(e.source)?.push({ to: e.target, edgeId: e.id, weight: w })
    if ((!state.config.directed || forceUndirected) && e.source !== e.target) {
      adj.get(e.target)?.push({ to: e.source, edgeId: e.id, weight: w })
    }
  }
  return adj
}

function fmtDistances(
  nodeIds: string[],
  dist: Map<string, number>,
): Record<string, number | string> {
  const out: Record<string, number | string> = {}
  for (const id of nodeIds) {
    const d = dist.get(id)
    out[id] = d === undefined || d === Infinity ? INF_STR : d
  }
  return out
}

function runBFS(state: GraphState, startId: string): AlgoRunResult {
  const adj = buildAdj(state)
  const nodeIds = state.nodes.map((n) => n.id)
  const dist = new Map<string, number>([[startId, 0]])
  const parents: Record<string, string | null> = { [startId]: null }
  const visited = new Set<string>([startId])
  const treeEdges = new Set<string>()
  const queue: string[] = [startId]
  const steps: AlgoStep[] = []

  const pushStep = (
    title: string,
    log: string,
    activeNodes: string[] = [],
    activeEdges: string[] = [],
  ) => {
    steps.push({
      index: steps.length,
      title,
      log,
      activeNodes,
      visitedNodes: Array.from(visited),
      frontierNodes: [...queue],
      activeEdges,
      treeEdges: Array.from(treeEdges),
      rejectedEdges: [],
      distances: fmtDistances(nodeIds, dist),
      parents: { ...parents },
      queueOrStackLabel: 'Queue (FIFO)',
      queueOrStack: [...queue],
    })
  }

  pushStep(
    'Khởi tạo BFS',
    `Đặt dist[${startId}] = 0 và đưa đỉnh nguồn ${startId} vào hàng đợi.`,
    [startId],
  )

  while (queue.length > 0) {
    const u = queue.shift()!
    pushStep('Lấy đỉnh từ Queue', `Đang xét đỉnh ${u} (dist = ${dist.get(u)}).`, [u])

    for (const item of adj.get(u) ?? []) {
      if (!visited.has(item.to)) {
        visited.add(item.to)
        dist.set(item.to, (dist.get(u) ?? 0) + 1)
        parents[item.to] = u
        treeEdges.add(item.edgeId)
        queue.push(item.to)
        pushStep(
          `Thăm đỉnh ${item.to}`,
          `Đi qua cạnh (${u}, ${item.to}), cập nhật dist[${item.to}] = ${dist.get(item.to)} và thêm vào Queue.`,
          [u, item.to],
          [item.edgeId],
        )
      }
    }
  }

  pushStep(
    'Hoàn tất BFS',
    `Đã duyệt xong ${visited.size}/${nodeIds.length} đỉnh liên thông từ ${startId}.`,
  )

  return { algo: 'bfs', steps }
}

function runDFS(state: GraphState, startId: string): AlgoRunResult {
  const adj = buildAdj(state)
  const nodeIds = state.nodes.map((n) => n.id)
  const visited = new Set<string>()
  const treeEdges = new Set<string>()
  const parents: Record<string, string | null> = { [startId]: null }
  const stack: string[] = [startId]
  const order: string[] = []
  const steps: AlgoStep[] = []

  const pushStep = (
    title: string,
    log: string,
    activeNodes: string[] = [],
    activeEdges: string[] = [],
    rejectedEdges: string[] = [],
  ) => {
    steps.push({
      index: steps.length,
      title,
      log,
      activeNodes,
      visitedNodes: Array.from(visited),
      frontierNodes: [...stack],
      activeEdges,
      treeEdges: Array.from(treeEdges),
      rejectedEdges,
      parents: { ...parents },
      queueOrStackLabel: 'Stack (LIFO)',
      queueOrStack: [...stack],
      topoOrder: [...order],
    })
  }

  pushStep('Khởi tạo DFS', `Đẩy đỉnh nguồn ${startId} vào ngăn xếp.`, [startId])

  const dfsVisit = (u: string) => {
    visited.add(u)
    order.push(u)
    pushStep('Thăm đỉnh', `Đánh dấu đã thăm đỉnh ${u} (thứ tự #${order.length}).`, [u])

    for (const item of adj.get(u) ?? []) {
      if (!visited.has(item.to)) {
        parents[item.to] = u
        treeEdges.add(item.edgeId)
        stack.push(item.to)
        pushStep(
          `Đi sâu sang ${item.to}`,
          `Theo cạnh (${u}, ${item.to}) tới đỉnh chưa thăm ${item.to}.`,
          [u, item.to],
          [item.edgeId],
        )
        dfsVisit(item.to)
        stack.pop()
        pushStep('Quay lui', `Quay lại đỉnh ${u} từ ${item.to}.`, [u])
      } else if (parents[u] !== item.to) {
        pushStep(
          'Bỏ qua cạnh',
          `Đỉnh ${item.to} đã thăm trước đó, bỏ qua cạnh (${u}, ${item.to}).`,
          [u],
          [],
          [item.edgeId],
        )
      }
    }
  }

  dfsVisit(startId)
  stack.pop()
  pushStep(
    'Hoàn tất DFS',
    `Thứ tự duyệt DFS: ${order.join(' → ')} (${visited.size}/${nodeIds.length} đỉnh).`,
  )

  return { algo: 'dfs', steps }
}

function runDijkstra(state: GraphState, startId: string): AlgoRunResult {
  const hasNegative = state.edges.some((e) => (e.weight ?? 1) < 0)
  const warning = hasNegative
    ? 'Đồ thị có cạnh trọng số âm: Dijkstra không đảm bảo kết quả đúng khi có trọng số âm.'
    : undefined

  const adj = buildAdj(state)
  const nodeIds = state.nodes.map((n) => n.id)
  const dist = new Map<string, number>()
  const parents: Record<string, string | null> = {}
  const settled = new Set<string>()
  const treeEdges = new Set<string>()
  const bestEdgeTo = new Map<string, string>()

  for (const id of nodeIds) {
    dist.set(id, id === startId ? 0 : Infinity)
    parents[id] = null
  }

  const pq: { node: string; d: number }[] = [{ node: startId, d: 0 }]
  const steps: AlgoStep[] = []

  const pqLabels = () =>
    [...pq]
      .sort((a, b) => a.d - b.d)
      .map((item) => `(${item.node}: ${item.d})`)

  const pushStep = (
    title: string,
    log: string,
    activeNodes: string[] = [],
    activeEdges: string[] = [],
  ) => {
    steps.push({
      index: steps.length,
      title,
      log,
      activeNodes,
      visitedNodes: Array.from(settled),
      frontierNodes: pq.map((x) => x.node),
      activeEdges,
      treeEdges: Array.from(bestEdgeTo.values()),
      rejectedEdges: [],
      distances: fmtDistances(nodeIds, dist),
      parents: { ...parents },
      queueOrStackLabel: 'Priority Queue',
      queueOrStack: pqLabels(),
      warning,
    })
  }

  pushStep(
    'Khởi tạo Dijkstra',
    `Đặt dist[${startId}] = 0, các đỉnh còn lại = ∞.`,
    [startId],
  )

  while (pq.length > 0) {
    pq.sort((a, b) => a.d - b.d)
    const cur = pq.shift()!
    if (settled.has(cur.node) || cur.d > (dist.get(cur.node) ?? Infinity)) {
      continue
    }
    settled.add(cur.node)
    pushStep(
      `Chốt đỉnh ${cur.node}`,
      `Khoảng cách ngắn nhất tới ${cur.node} là ${cur.d}.`,
      [cur.node],
    )

    for (const item of adj.get(cur.node) ?? []) {
      const nd = cur.d + item.weight
      const oldD = dist.get(item.to) ?? Infinity
      if (nd < oldD) {
        dist.set(item.to, nd)
        parents[item.to] = cur.node
        bestEdgeTo.set(item.to, item.edgeId)
        treeEdges.add(item.edgeId)
        pq.push({ node: item.to, d: nd })
        pushStep(
          `Relax (${cur.node} → ${item.to})`,
          `Cập nhật dist[${item.to}] = ${oldD === Infinity ? INF_STR : oldD} → ${nd} qua cạnh trọng số ${item.weight}.`,
          [cur.node, item.to],
          [item.edgeId],
        )
      }
    }
  }

  pushStep('Hoàn tất Dijkstra', `Đã tính xong đường đi ngắn nhất từ đỉnh ${startId}.`)
  return { algo: 'dijkstra', steps, warning }
}

function runKruskal(state: GraphState): AlgoRunResult {
  const warning = state.config.directed
    ? 'Đồ thị đang có hướng: Kruskal được chạy trên phiên bản vô hướng hóa.'
    : undefined

  const sortedEdges: GraphEdge[] = [...state.edges].sort(
    (a, b) => (a.weight ?? 1) - (b.weight ?? 1),
  )

  const parent = new Map<string, string>()
  for (const n of state.nodes) parent.set(n.id, n.id)

  const find = (x: string): string => {
    let r = x
    while (parent.get(r) !== r) r = parent.get(r)!
    let cur = x
    while (parent.get(cur) !== r) {
      const next = parent.get(cur)!
      parent.set(cur, r)
      cur = next
    }
    return r
  }

  const snapshotGroups = (): Record<string, string> => {
    const out: Record<string, string> = {}
    for (const n of state.nodes) out[n.id] = find(n.id)
    return out
  }

  const treeEdges: string[] = []
  const rejectedEdges: string[] = []
  const inTreeNodes = new Set<string>()
  let mstWeight = 0
  const steps: AlgoStep[] = []

  steps.push({
    index: 0,
    title: 'Khởi tạo Kruskal',
    log: `Sắp xếp ${sortedEdges.length} cạnh theo trọng số tăng dần. Khởi tạo DSU cho ${state.nodes.length} đỉnh.`,
    activeNodes: [],
    visitedNodes: [],
    frontierNodes: [],
    activeEdges: [],
    treeEdges: [],
    rejectedEdges: [],
    dsuGroups: snapshotGroups(),
    mstWeight: 0,
    warning,
  })

  for (const e of sortedEdges) {
    const w = e.weight ?? 1
    const ru = find(e.source)
    const rv = find(e.target)

    if (ru !== rv) {
      parent.set(rv, ru)
      treeEdges.push(e.id)
      inTreeNodes.add(e.source)
      inTreeNodes.add(e.target)
      mstWeight += w
      steps.push({
        index: steps.length,
        title: `Chọn cạnh (${e.source}, ${e.target})`,
        log: `Trọng số ${w}, khác thành phần DSU (${ru} ≠ ${rv}) → thêm vào MST. Tổng = ${mstWeight}.`,
        activeNodes: [e.source, e.target],
        visitedNodes: Array.from(inTreeNodes),
        frontierNodes: [],
        activeEdges: [e.id],
        treeEdges: [...treeEdges],
        rejectedEdges: [...rejectedEdges],
        dsuGroups: snapshotGroups(),
        mstWeight,
        warning,
      })
    } else {
      rejectedEdges.push(e.id)
      steps.push({
        index: steps.length,
        title: `Loại cạnh (${e.source}, ${e.target})`,
        log: `Trọng số ${w}, tạo chu trình vì cùng gốc DSU (${ru}) → bỏ qua.`,
        activeNodes: [e.source, e.target],
        visitedNodes: Array.from(inTreeNodes),
        frontierNodes: [],
        activeEdges: [e.id],
        treeEdges: [...treeEdges],
        rejectedEdges: [...rejectedEdges],
        dsuGroups: snapshotGroups(),
        mstWeight,
        warning,
      })
    }
  }

  steps.push({
    index: steps.length,
    title: 'Hoàn tất Kruskal',
    log: `Cây/rừng khung nhỏ nhất gồm ${treeEdges.length} cạnh, tổng trọng số = ${mstWeight}.`,
    activeNodes: [],
    visitedNodes: Array.from(inTreeNodes),
    frontierNodes: [],
    activeEdges: [],
    treeEdges: [...treeEdges],
    rejectedEdges: [...rejectedEdges],
    dsuGroups: snapshotGroups(),
    mstWeight,
    warning,
  })

  return { algo: 'kruskal', steps, warning }
}

function runTopo(state: GraphState): AlgoRunResult {
  const warning = !state.config.directed
    ? 'Sắp xếp Topo chỉ áp dụng cho đồ thị có hướng (DAG). Hãy bật chế độ "Có hướng".'
    : undefined

  if (!state.config.directed) {
    return {
      algo: 'topo',
      warning,
      steps: [
        {
          index: 0,
          title: 'Cần đồ thị có hướng',
          log: warning!,
          activeNodes: [],
          visitedNodes: [],
          frontierNodes: [],
          activeEdges: [],
          treeEdges: [],
          rejectedEdges: [],
          warning,
        },
      ],
    }
  }

  const adj = buildAdj(state)
  const inDeg: Record<string, number> = {}
  for (const n of state.nodes) inDeg[n.id] = 0
  for (const e of state.edges) {
    inDeg[e.target] = (inDeg[e.target] ?? 0) + 1
  }

  const queue: string[] = state.nodes
    .filter((n) => inDeg[n.id] === 0)
    .map((n) => n.id)
  const visited = new Set<string>()
  const topoOrder: string[] = []
  const usedEdges = new Set<string>()
  const steps: AlgoStep[] = []

  const pushStep = (
    title: string,
    log: string,
    activeNodes: string[] = [],
    activeEdges: string[] = [],
    stepWarning?: string,
  ) => {
    steps.push({
      index: steps.length,
      title,
      log,
      activeNodes,
      visitedNodes: Array.from(visited),
      frontierNodes: [...queue],
      activeEdges,
      treeEdges: Array.from(usedEdges),
      rejectedEdges: [],
      inDegree: { ...inDeg },
      topoOrder: [...topoOrder],
      queueOrStackLabel: 'Queue (in-deg = 0)',
      queueOrStack: [...queue],
      warning: stepWarning,
    })
  }

  pushStep(
    'Khởi tạo Kahn',
    `Các đỉnh ban đầu có bậc vào = 0: [${queue.join(', ') || 'không có'}].`,
    [...queue],
  )

  while (queue.length > 0) {
    const u = queue.shift()!
    visited.add(u)
    topoOrder.push(u)
    pushStep('Xuất đỉnh', `Đưa đỉnh ${u} vào thứ tự Topo (#${topoOrder.length}).`, [u])

    for (const item of adj.get(u) ?? []) {
      usedEdges.add(item.edgeId)
      inDeg[item.to] = Math.max(0, (inDeg[item.to] ?? 0) - 1)
      if (inDeg[item.to] === 0) {
        queue.push(item.to)
        pushStep(
          `Giảm bậc vào ${item.to}`,
          `in-deg[${item.to}] về 0 → thêm ${item.to} vào Queue.`,
          [u, item.to],
          [item.edgeId],
        )
      } else {
        pushStep(
          `Giảm bậc vào ${item.to}`,
          `Xóa cạnh (${u} → ${item.to}), in-deg[${item.to}] còn ${inDeg[item.to]}.`,
          [u, item.to],
          [item.edgeId],
        )
      }
    }
  }

  if (topoOrder.length < state.nodes.length) {
    const cycleWarn = `Đồ thị có chu trình! Chỉ sắp xếp được ${topoOrder.length}/${state.nodes.length} đỉnh.`
    pushStep('Phát hiện chu trình', cycleWarn, [], [], cycleWarn)
    return { algo: 'topo', steps, warning: cycleWarn }
  }

  pushStep('Hoàn tất Topo Sort', `Thứ tự Topo hợp lệ: ${topoOrder.join(' → ')}.`)
  return { algo: 'topo', steps }
}

export function runGraphAlgorithm(
  algo: GraphAlgoId,
  state: GraphState,
  startNode?: string,
): AlgoRunResult {
  if (state.nodes.length === 0) {
    return {
      algo,
      steps: [
        {
          index: 0,
          title: 'Đồ thị trống',
          log: 'Hãy thêm ít nhất một đỉnh trước khi chạy thuật toán.',
          activeNodes: [],
          visitedNodes: [],
          frontierNodes: [],
          activeEdges: [],
          treeEdges: [],
          rejectedEdges: [],
        },
      ],
    }
  }

  const start = startNode && state.nodes.some((n) => n.id === startNode)
    ? startNode
    : state.nodes[0].id

  switch (algo) {
    case 'bfs':
      return runBFS(state, start)
    case 'dfs':
      return runDFS(state, start)
    case 'dijkstra':
      return runDijkstra(state, start)
    case 'kruskal':
      return runKruskal(state)
    case 'topo':
      return runTopo(state)
  }
}

export const GRAPH_ALGO_META: Record<
  GraphAlgoId,
  { name: string; needsStart: boolean; hint: string }
> = {
  bfs: {
    name: 'BFS (Tìm kiếm theo chiều rộng)',
    needsStart: true,
    hint: 'Tìm đường đi ít cạnh nhất từ đỉnh nguồn.',
  },
  dfs: {
    name: 'DFS (Tìm kiếm theo chiều sâu)',
    needsStart: true,
    hint: 'Duyệt sâu theo nhánh và quay lui bằng ngăn xếp.',
  },
  dijkstra: {
    name: 'Dijkstra (Đường đi ngắn nhất)',
    needsStart: true,
    hint: 'Áp dụng cho đồ thị không có trọng số âm.',
  },
  kruskal: {
    name: 'Kruskal (Cây khung nhỏ nhất)',
    needsStart: false,
    hint: 'Sắp xếp cạnh tăng dần và dùng DSU tránh chu trình.',
  },
  topo: {
    name: 'Sắp xếp Topo (Kahn)',
    needsStart: false,
    hint: 'Áp dụng cho đồ thị có hướng không chu trình (DAG).',
  },
}
