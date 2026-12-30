import {
  parseList,
  parseNum,
  type Algorithm,
  type ArrayView,
  type GraphEdge,
  type GraphNode,
  type GraphView,
  type Step,
} from './types'

/* ============================================================================
 * BATCH E — Đồ thị (Bellman-Ford, Kruskal MST, Topo Sort Kahn)
 *           & Cấu trúc dữ liệu (Fenwick Tree / BIT, DSU Union-Find)
 * ============================================================================ */

/* ---------- 1. Bellman-Ford (Cạnh âm & phát hiện chu trình âm) ---------- */
const bellmanFordAlgo: Algorithm = {
  id: 'bellman-ford',
  title: 'Bellman-Ford (Cạnh âm & Chu trình âm)',
  group: 'Đồ thị & Lưới 2D',
  summary:
    'Lặp tối đa V - 1 vòng, mỗi vòng thử nới lỏng (relax) toàn bộ E cạnh có hướng. Xử lý được cạnh trọng số âm (nơi Dijkstra thất bại) và kiểm tra vòng thứ V để phát hiện chu trình âm.',
  problem:
    'Cho đồ thị có hướng có trọng số cạnh (có thể âm) gồm V = 5 đỉnh. Hãy tìm khoảng cách ngắn nhất từ đỉnh nguồn 1 đến mọi đỉnh còn lại, hoặc báo hiệu nếu đồ thị tồn tại chu trình âm đi tới được từ đỉnh 1.',
  complexity: {
    time: 'O(V × E)',
    space: 'O(V + E)',
    hint: 'Sau k vòng, mọi đường đi ngắn nhất có tối đa k cạnh đều đã được tìm đúng; nếu vòng thứ V vẫn giảm được → có chu trình âm',
  },
  code: [
    'for (int i = 1; i <= V; i++) dist[i] = INF;',
    'dist[1] = 0;',
    'for (int round = 1; round <= V - 1; round++) {',
    '    for (auto [u, v, w] : edges) {',
    '        if (dist[u] < INF && dist[u] + w < dist[v]) {',
    '            dist[v] = dist[u] + w;',
    '        }',
    '    }',
    '}',
    '// Vòng thứ V: nếu vẫn còn cạnh relax được → có chu trình âm!',
    'for (auto [u, v, w] : edges)',
    '    if (dist[u] < INF && dist[u] + w < dist[v]) hasNegCycle = true;',
  ],
  params: [
    {
      key: 'scenario',
      label: 'Kịch bản đồ thị',
      kind: 'select',
      value: 'normal',
      options: [
        { value: 'normal', label: 'Có cạnh âm (không chu trình âm)', shortLabel: 'Cạnh âm hợp lệ' },
        { value: 'neg-cycle', label: 'Có chu trình âm (tổng trọng số < 0)', shortLabel: 'Chu trình âm' },
      ],
    },
  ],
  run: (p) => {
    const hasNegCycleScenario = p.scenario === 'neg-cycle'
    const nodeCoords: { id: string; x: number; y: number }[] = [
      { id: '1', x: -4.1, y: 0.2 },
      { id: '2', x: -1.2, y: 2.0 },
      { id: '3', x: -1.2, y: -1.7 },
      { id: '4', x: 1.7, y: 2.0 },
      { id: '5', x: 4.1, y: 0.2 },
    ]
    const rawEdges: [string, string, number][] = hasNegCycleScenario
      ? [
          ['4', '2', -4],
          ['3', '4', 2],
          ['2', '3', -3],
          ['1', '2', 4],
          ['1', '3', 2],
          ['4', '5', 2],
        ]
      : [
          ['4', '5', -2],
          ['3', '4', 2],
          ['2', '3', -3],
          ['1', '2', 4],
          ['1', '3', 2],
          ['2', '5', 5],
        ]

    const V = nodeCoords.length
    const INF = 1e9
    const dist: Record<string, number> = {}
    const parent: Record<string, string | null> = {}
    nodeCoords.forEach((n) => {
      dist[n.id] = INF
      parent[n.id] = null
    })
    dist['1'] = 0

    let comparisons = 0
    let writes = 1
    let askedNeg = false
    const steps: Step[] = []

    const makeGraph = (opts?: {
      activeNode?: string
      inspectEdge?: [string, string]
      edgeStatus?: 'inspect' | 'relaxed' | 'rejected'
      flow?: GraphView['flow']
      rejectedEdges?: Set<string>
      settledAll?: boolean
      roundLabel?: string
    }): GraphView => {
      const nodes: GraphNode[] = nodeCoords.map((nc) => ({
        id: nc.id,
        label: nc.id,
        x: nc.x,
        y: nc.y,
        dist: dist[nc.id] >= INF ? '∞' : String(dist[nc.id]),
        state:
          opts?.activeNode === nc.id
            ? 'active'
            : opts?.settledAll && dist[nc.id] < INF
              ? 'settled'
              : dist[nc.id] < INF
                ? 'frontier'
                : 'idle',
      }))
      const edges: GraphEdge[] = rawEdges.map(([u, v, w]) => {
        const key = `${u}->${v}`
        const isInspected = opts?.inspectEdge && opts.inspectEdge[0] === u && opts.inspectEdge[1] === v
        const isTree = parent[v] === u
        return {
          from: u,
          to: v,
          weight: w,
          directed: true,
          state: opts?.rejectedEdges?.has(key)
            ? 'rejected'
            : isInspected
              ? (opts?.edgeStatus ?? 'inspect')
              : isTree
                ? 'tree'
                : 'idle',
        }
      })
      return {
        directed: true,
        nodes,
        edges,
        flow: opts?.flow,
        pqLabel: opts?.roundLabel ?? 'Bảng khoảng cách dist[]',
        pqItems: nodeCoords.map((nc) => `dist[${nc.id}] = ${dist[nc.id] >= INF ? '∞' : dist[nc.id]}`),
      }
    }

    steps.push({
      line: 1,
      action: 'init',
      headline: `Khởi tạo dist[1] = 0, các đỉnh khác = ∞ (V = ${V}, E = ${rawEdges.length})`,
      note: hasNegCycleScenario
        ? 'Đồ thị có chu trình 2 → 3 → 4 → 2 với tổng trọng số (-3) + 2 + (-4) = -5 < 0. Hãy xem Bellman-Ford phát hiện nó ở vòng thứ V!'
        : 'Đồ thị có cạnh trọng số âm 2 → 3 (-3) và 4 → 5 (-2). Dijkstra sẽ chọn sai đỉnh 3 sớm, nhưng Bellman-Ford lặp V-1 = 4 vòng để cập nhật chuẩn xác.',
      reason: 'Mỗi vòng Bellman-Ford mở rộng tối ưu thêm ít nhất 1 cạnh trên đường đi ngắn nhất.',
      metrics: { comparisons, swaps: 0, writes, calls: 0 },
      vars: { V, E: rawEdges.length, nguồn: 1 },
      graph: makeGraph(),
    })

    for (let round = 1; round <= V - 1; round++) {
      let updatedInRound = false
      for (const [u, v, w] of rawEdges) {
        comparisons++
        if (dist[u] < INF && dist[u] + w < dist[v]) {
          const oldStr = dist[v] >= INF ? '∞' : String(dist[v])
          const nextD = dist[u] + w
          const isNegativeEdge = w < 0
          dist[v] = nextD
          parent[v] = u
          writes++
          updatedInRound = true

          steps.push({
            line: 5,
            action: 'assign',
            headline: `Vòng ${round}: Nới lỏng (${u} → ${v}, w=${w}): dist[${v}]: ${oldStr} → ${nextD}`,
            note: isNegativeEdge
              ? `Nhờ cạnh âm w = ${w}, đường đi qua ${u} (${dist[u]} + (${w}) = ${nextD}) ngắn hơn giá trị cũ ${oldStr}!`
              : `Đường đi từ 1 qua ${u} tới ${v} có tổng ${dist[u]} + ${w} = ${nextD} < ${oldStr}.`,
            reason: isNegativeEdge
              ? 'Đây là lý do Dijkstra không dùng được khi có cạnh âm: Dijkstra đã cố định đỉnh từ trước nên không quay lại sửa được.'
              : undefined,
            expr: {
              raw: 'dist[u] + w < dist[v]',
              evaluated: `${dist[u]} + (${w}) = ${nextD} < ${oldStr}`,
              result: true,
            },
            delta: [{ name: `dist[${v}]`, before: oldStr, after: String(nextD) }],
            question:
              !askedNeg && isNegativeEdge
                ? ((askedNeg = true),
                  {
                    prompt: `Cạnh (${u} → ${v}) có trọng số âm w = ${w}, kéo dist[${v}] từ ${oldStr} xuống ${nextD}. Tại sao Bellman-Ford cần lặp tối đa V - 1 vòng?`,
                    options: [
                      'Vì đường đi đơn ngắn nhất giữa 2 đỉnh có tối đa V - 1 cạnh',
                      'Vì mỗi đỉnh chỉ có tối đa V - 1 cạnh âm',
                      'Để sắp xếp các cạnh theo thứ tự giảm dần',
                    ],
                    correctIndex: 0,
                    explanation: 'Đường đi không chứa chu trình qua tối đa V đỉnh nên gồm tối đa V - 1 cạnh; mỗi vòng lan truyền tối ưu thêm ít nhất 1 cạnh.',
                  })
                : undefined,
            metrics: { comparisons, swaps: 0, writes, calls: 0 },
            vars: { vòng: `${round}/${V - 1}`, cạnh: `${u}→${v} (${w})`, [`dist[${v}]`]: nextD },
            graph: makeGraph({
              activeNode: v,
              inspectEdge: [u, v],
              edgeStatus: 'relaxed',
              flow: { from: u, to: v, label: `${dist[u]}${w >= 0 ? `+${w}` : w}=${nextD}`, good: true },
              roundLabel: `Vòng ${round}/${V - 1} — dist[]`,
            }),
          })
        }
      }

      if (!updatedInRound) {
        steps.push({
          line: 2,
          action: 'branch',
          headline: `Vòng ${round}: Không còn cạnh nào giảm được → Hội tụ sớm!`,
          note: `Mọi dist[] đã đạt giá trị ngắn nhất nên có thể dừng sớm trước vòng ${V - 1}.`,
          metrics: { comparisons, swaps: 0, writes, calls: 0 },
          vars: { vòng: round, trạng_thái: 'hội tụ' },
          graph: makeGraph({ roundLabel: `Vòng ${round} (Hội tụ)` }),
        })
        break
      }
    }

    // Round V: negative cycle check
    const negCycleEdges = new Set<string>()
    let detectedEdge: [string, string, number] | undefined
    for (const [u, v, w] of rawEdges) {
      comparisons++
      if (dist[u] < INF && dist[u] + w < dist[v]) {
        negCycleEdges.add(`${u}->${v}`)
        if (!detectedEdge) detectedEdge = [u, v, w]
      }
    }

    if (detectedEdge) {
      const [u, v, w] = detectedEdge
      // Highlight the entire cycle 2->3->4->2 for crystal clarity
      if (hasNegCycleScenario) {
        negCycleEdges.add('2->3')
        negCycleEdges.add('3->4')
        negCycleEdges.add('4->2')
      }
      steps.push({
        line: 11,
        action: 'done',
        headline: `Vòng thứ V = ${V}: PHÁT HIỆN CHU TRÌNH ÂM qua cạnh (${u} → ${v}, w=${w})!`,
        note: `Sau V - 1 vòng mà dist[${u}] + (${w}) = ${dist[u] + w} vẫn nhỏ hơn dist[${v}] = ${dist[v]}. Ta có thể đi vòng quanh chu trình đỏ mãi để giảm khoảng cách về -∞!`,
        output: 'Phát hiện chu trình âm (2 → 3 → 4 → 2, tổng = -5)',
        expr: {
          raw: 'dist[u] + w < dist[v]',
          evaluated: `${dist[u]} + (${w}) = ${dist[u] + w} < ${dist[v]}`,
          result: true,
        },
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { vòng: V, kết_luận: 'CÓ CHU TRÌNH ÂM' },
        graph: makeGraph({
          activeNode: v,
          inspectEdge: [u, v],
          edgeStatus: 'rejected',
          rejectedEdges: negCycleEdges,
          flow: { from: u, to: v, label: 'Chu trình âm!', good: false },
          roundLabel: `Vòng kiểm tra V=${V}`,
        }),
      })
    } else {
      const summary = nodeCoords.map((nc) => `${nc.id}:${dist[nc.id]}`).join(', ')
      steps.push({
        line: 11,
        action: 'done',
        headline: `Vòng kiểm tra V = ${V} an toàn — Không có chu trình âm!`,
        note: `Không cạnh nào có thể nới lỏng thêm. Khoảng cách ngắn nhất từ 1: ${summary}.`,
        output: summary,
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { kết_luận: 'Hợp lệ', 'dist[5]': dist['5'] },
        graph: makeGraph({ settledAll: true, roundLabel: 'Kết quả cuối cùng' }),
      })
    }

    return steps
  },
}

/* ---------- 2. Kruskal (Cây khung nhỏ nhất — MST + DSU) ---------- */
const kruskalAlgo: Algorithm = {
  id: 'kruskal-mst',
  title: 'Kruskal (Cây khung nhỏ nhất — MST)',
  group: 'Đồ thị & Lưới 2D',
  summary:
    'Sắp xếp mọi cạnh theo trọng số tăng dần, rồi lần lượt xét từng cạnh (u, v): dùng DSU kiểm tra gốc find(u) ≠ find(v). Nếu khác thành phần liên thông thì chọn cạnh vào cây khung, nếu trùng thì loại vì sẽ tạo chu trình.',
  problem:
    'Cho đồ thị vô hướng liên thông có trọng số gồm 6 đỉnh (1..6). Hãy chọn ra đúng V - 1 = 5 cạnh để kết nối tất cả các đỉnh sao cho tổng trọng số nhỏ nhất (Minimum Spanning Tree).',
  complexity: {
    time: 'O(E log E)',
    space: 'O(V + E)',
    hint: 'Thuật toán Tham lam theo trọng số cạnh kết hợp DSU để kiểm tra chu trình trong gần O(1)',
  },
  code: [
    'sort(edges.begin(), edges.end()); // Sắp xếp cạnh theo trọng số tăng dần',
    'for (int i = 1; i <= n; i++) parent[i] = i;',
    'for (auto [w, u, v] : edges) {',
    '    int ru = find(u), rv = find(v);',
    '    if (ru == rv) continue; // Cùng gốc → tạo chu trình → Bỏ qua',
    '    parent[ru] = rv; // Gộp 2 thành phần liên thông',
    '    mstWeight += w; mstEdges++;',
    '    if (mstEdges == n - 1) break;',
    '}',
  ],
  params: [
    {
      key: 'preset',
      label: 'Đồ thị mẫu',
      kind: 'select',
      value: 'classic',
      options: [
        { value: 'classic', label: 'Đồ thị chuẩn 6 đỉnh (9 cạnh)', shortLabel: 'Chuẩn' },
        { value: 'cycles', label: 'Đồ thị nhiều cạnh tạo chu trình', shortLabel: 'Nhiều chu trình' },
      ],
    },
  ],
  run: (p) => {
    const nodeCoords: { id: string; x: number; y: number }[] = [
      { id: '1', x: -4.1, y: 0.4 },
      { id: '2', x: -1.4, y: 2.1 },
      { id: '3', x: -1.4, y: -1.5 },
      { id: '4', x: 1.5, y: 2.1 },
      { id: '5', x: 1.5, y: -1.5 },
      { id: '6', x: 4.1, y: 0.4 },
    ]
    const n = nodeCoords.length
    const rawEdges: [string, string, number][] =
      p.preset === 'cycles'
        ? [
            ['1', '2', 2],
            ['2', '3', 3],
            ['1', '3', 4],
            ['2', '4', 5],
            ['3', '4', 6],
            ['4', '5', 2],
            ['3', '5', 7],
            ['5', '6', 3],
            ['4', '6', 4],
          ]
        : [
            ['3', '2', 1],
            ['4', '5', 2],
            ['1', '3', 2],
            ['5', '6', 3],
            ['1', '2', 4],
            ['2', '4', 5],
            ['4', '6', 6],
            ['3', '4', 7],
            ['3', '5', 8],
          ]

    const sortedEdges = [...rawEdges].sort((a, b) => a[2] - b[2])
    const parent = Array.from({ length: n + 1 }, (_, i) => i)
    const find = (x: number): number => {
      while (parent[x] !== x) x = parent[x]
      return x
    }

    const mstSet = new Set<string>()
    const skippedSet = new Set<string>()
    const inMstNodes = new Set<string>()
    let mstWeight = 0
    let mstCount = 0
    let comparisons = 0
    let writes = n
    let askedCycle = false
    const steps: Step[] = []

    const edgeKey = (u: string, v: string) => (u < v ? `${u}-${v}` : `${v}-${u}`)

    const makeScene = (opts?: {
      inspect?: [string, string]
      status?: 'inspect' | 'relaxed' | 'rejected'
      cursorIdx?: number
      flow?: GraphView['flow']
      highlightParents?: number[]
    }): { graph: GraphView; arrays: { name: string; view: ArrayView }[] } => {
      const nodes: GraphNode[] = nodeCoords.map((nc) => {
        const root = find(Number(nc.id))
        return {
          id: nc.id,
          label: nc.id,
          x: nc.x,
          y: nc.y,
          badge: `gốc=${root}`,
          state:
            opts?.inspect && (opts.inspect[0] === nc.id || opts.inspect[1] === nc.id)
              ? 'active'
              : inMstNodes.has(nc.id)
                ? 'settled'
                : 'idle',
        }
      })
      const edges: GraphEdge[] = sortedEdges.map(([u, v, w]) => {
        const key = edgeKey(u, v)
        const isInspect = opts?.inspect && edgeKey(opts.inspect[0], opts.inspect[1]) === key
        return {
          from: u,
          to: v,
          weight: w,
          state: isInspect
            ? (opts?.status ?? 'inspect')
            : mstSet.has(key)
              ? 'tree'
              : skippedSet.has(key)
                ? 'rejected'
                : 'idle',
        }
      })
      const startIdx = opts?.cursorIdx ?? 0
      const remaining = sortedEdges.slice(startIdx, startIdx + 6).map(([u, v, w]) => `(${u}-${v}) w=${w}`)

      return {
        graph: {
          nodes,
          edges,
          flow: opts?.flow,
          pqLabel: `Cạnh đã sort (MST=${mstWeight})`,
          pqItems: remaining,
        },
        arrays: [
          {
            name: 'parent[1..6] (DSU — gốc thành phần liên thông)',
            view: {
              values: parent.slice(1),
              indexBase: 1,
              pointers: (opts?.highlightParents ?? []).map((idx, k) => ({
                name: k === 0 ? 'ru' : 'rv',
                index: idx,
                tone: k === 0 ? ('a' as const) : ('c' as const),
              })),
            },
          },
        ],
      }
    }

    steps.push({
      line: 0,
      action: 'init',
      headline: `Sắp xếp ${sortedEdges.length} cạnh tăng dần & khởi tạo DSU parent[i] = i`,
      note: 'Ban đầu mỗi đỉnh là một thành phần liên thông riêng. Ta cần chọn đúng 5 cạnh nhẹ nhất không tạo chu trình.',
      metrics: { comparisons, swaps: 0, writes, calls: 0 },
      vars: { V: n, E: sortedEdges.length, cần_chọn: n - 1, tổng_MST: 0 },
      ...makeScene({ cursorIdx: 0 }),
    })

    for (let idx = 0; idx < sortedEdges.length; idx++) {
      const [uStr, vStr, w] = sortedEdges[idx]
      const u = Number(uStr)
      const v = Number(vStr)
      const ru = find(u)
      const rv = find(v)
      comparisons++

      if (ru === rv) {
        skippedSet.add(edgeKey(uStr, vStr))
        steps.push({
          line: 4,
          action: 'branch',
          headline: `Loại cạnh (${u}-${v}, w=${w}): find(${u}) == find(${v}) == ${ru} → Tạo chu trình!`,
          note: `Hai đỉnh ${u} và ${v} đã thuộc cùng thành phần có gốc ${ru}. Thêm cạnh này sẽ tạo chu trình dư thừa nên bỏ qua.`,
          reason: 'Cây khung không được có chu trình — DSU phát hiện điều này chỉ bằng một phép so sánh find(u) == find(v).',
          expr: { raw: 'find(u) == find(v)', evaluated: `find(${u})=${ru} == find(${v})=${rv}`, result: true },
          question:
            !askedCycle
              ? ((askedCycle = true),
                {
                  prompt: `Xét cạnh (${u}-${v}) trọng số ${w}. Vì find(${u}) = find(${v}) = ${ru}, Kruskal sẽ xử lý cạnh này thế nào?`,
                  options: [
                    'Bỏ qua ngay vì nối 2 đỉnh cùng thành phần sẽ tạo chu trình',
                    'Vẫn thêm vào MST rồi xóa cạnh lớn nhất sau',
                    'Dừng thuật toán vì đồ thị có chu trình',
                  ],
                  correctIndex: 0,
                  explanation: 'Hai đỉnh đã liên thông qua các cạnh nhẹ hơn trước đó, nên cạnh mới chắc chắn dư thừa và tạo chu trình.',
                })
              : undefined,
          metrics: { comparisons, swaps: 0, writes, calls: 0 },
          vars: { cạnh: `${u}-${v} (w=${w})`, ru, rv, tổng_MST: mstWeight },
          ...makeScene({
            inspect: [uStr, vStr],
            status: 'rejected',
            cursorIdx: idx,
            flow: { from: uStr, to: vStr, label: 'Chu trình!', good: false },
            highlightParents: [ru],
          }),
        })
        continue
      }

      const oldParent = parent[ru]
      parent[ru] = rv
      mstSet.add(edgeKey(uStr, vStr))
      inMstNodes.add(uStr)
      inMstNodes.add(vStr)
      mstWeight += w
      mstCount++
      writes++

      steps.push({
        line: 5,
        action: 'found',
        headline: `Chọn cạnh (${u}-${v}, w=${w}) vào MST! Gộp gốc ${ru} → ${rv} (tổng = ${mstWeight})`,
        note: `find(${u}) = ${ru} ≠ find(${v}) = ${rv} nên không tạo chu trình. Cập nhật parent[${ru}] = ${rv}. Đã chọn ${mstCount}/${n - 1} cạnh.`,
        expr: { raw: 'find(u) != find(v)', evaluated: `${ru} != ${rv}`, result: true },
        delta: [
          { name: `parent[${ru}]`, before: String(oldParent), after: String(rv) },
          { name: 'mstWeight', before: String(mstWeight - w), after: String(mstWeight) },
        ],
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { cạnh: `${u}-${v} (w=${w})`, đã_chọn: `${mstCount}/${n - 1}`, tổng_MST: mstWeight },
        ...makeScene({
          inspect: [uStr, vStr],
          status: 'relaxed',
          cursorIdx: idx,
          flow: { from: uStr, to: vStr, label: `+${w}`, good: true },
          highlightParents: [ru, rv],
        }),
      })

      if (mstCount === n - 1) break
    }

    steps.push({
      line: 7,
      action: 'done',
      headline: `Hoàn tất MST! Đã đủ ${n - 1} cạnh, tổng trọng số nhỏ nhất = ${mstWeight}`,
      note: `Tất cả ${n} đỉnh đã nối liền thành 1 cây khung duy nhất (các cạnh xanh lá) với tổng chi phí tối thiểu ${mstWeight}.`,
      output: `Tổng trọng số MST = ${mstWeight} (${mstCount} cạnh)`,
      metrics: { comparisons, swaps: 0, writes, calls: 0 },
      vars: { tổng_MST: mstWeight, số_cạnh: mstCount },
      ...makeScene({ cursorIdx: sortedEdges.length }),
    })

    return steps
  },
}

/* ---------- 3. Sắp xếp Topo (Thuật toán Kahn trên DAG) ---------- */
const topoSortKahnAlgo: Algorithm = {
  id: 'topo-sort-kahn',
  title: 'Sắp xếp Topo (Thuật toán Kahn)',
  group: 'Đồ thị & Lưới 2D',
  summary:
    'Tính bậc vào inDeg[v] của mọi đỉnh trên đồ thị có hướng. Đưa các đỉnh có inDeg == 0 vào Queue, lần lượt lấy ra và xóa các cạnh đi ra để giảm bậc vào của đỉnh kề — đồng thời phát hiện chu trình nếu còn đỉnh dư.',
  problem:
    'Cho đồ thị có hướng gồm 6 công việc (1..6), mỗi cạnh u → v nghĩa là phải làm xong u trước khi làm v. Hãy tìm một thứ tự thực hiện hợp lệ (Topological Order), hoặc kết luận có chu trình phụ thuộc.',
  complexity: {
    time: 'O(V + E)',
    space: 'O(V + E)',
    hint: 'Nếu kết thúc mà số đỉnh lấy ra < V thì đồ thị chắc chắn có chu trình có hướng',
  },
  code: [
    'for (auto [u, v] : edges) inDeg[v]++;',
    'for (int i = 1; i <= n; i++) if (inDeg[i] == 0) q.push(i);',
    'while (!q.empty()) {',
    '    int u = q.front(); q.pop();',
    '    topo.push_back(u);',
    '    for (int v : adj[u]) {',
    '        if (--inDeg[v] == 0) q.push(v);',
    '    }',
    '}',
    '// Hợp lệ nếu topo.size() == n; ngược lại đồ thị có chu trình!',
  ],
  params: [
    {
      key: 'scenario',
      label: 'Loại đồ thị',
      kind: 'select',
      value: 'dag',
      options: [
        { value: 'dag', label: 'Đồ thị DAG hợp lệ (ra thứ tự Topo)', shortLabel: 'DAG hợp lệ' },
        { value: 'cycle', label: 'Đồ thị có chu trình (3 → 5 → 3)', shortLabel: 'Có chu trình' },
      ],
    },
  ],
  run: (p) => {
    const hasCycle = p.scenario === 'cycle'
    const nodeCoords: { id: string; x: number; y: number }[] = [
      { id: '1', x: -4.2, y: 1.5 },
      { id: '2', x: -4.2, y: -1.4 },
      { id: '3', x: -1.1, y: 1.7 },
      { id: '4', x: -1.1, y: -1.3 },
      { id: '5', x: 1.8, y: 0.3 },
      { id: '6', x: 4.3, y: 0.3 },
    ]
    const rawEdges: [string, string][] = hasCycle
      ? [
          ['1', '3'],
          ['1', '4'],
          ['2', '4'],
          ['3', '5'],
          ['4', '5'],
          ['5', '3'],
          ['5', '6'],
        ]
      : [
          ['1', '3'],
          ['1', '4'],
          ['2', '4'],
          ['3', '5'],
          ['4', '5'],
          ['3', '6'],
          ['5', '6'],
        ]

    const n = nodeCoords.length
    const adj = new Map<string, string[]>()
    const inDeg: Record<string, number> = {}
    nodeCoords.forEach((nc) => {
      adj.set(nc.id, [])
      inDeg[nc.id] = 0
    })
    rawEdges.forEach(([u, v]) => {
      adj.get(u)!.push(v)
      inDeg[v]++
    })

    const queue: string[] = []
    nodeCoords.forEach((nc) => {
      if (inDeg[nc.id] === 0) queue.push(nc.id)
    })
    const topo: string[] = []
    const settled = new Set<string>()
    const removedEdges = new Set<string>()
    let comparisons = 0
    let writes = rawEdges.length
    let askedKahn = false
    const steps: Step[] = []

    const makeGraph = (opts?: {
      activeNode?: string
      inspectEdge?: [string, string]
      edgeStatus?: 'inspect' | 'relaxed' | 'rejected'
      rejectedEdges?: Set<string>
      flow?: GraphView['flow']
    }): GraphView => {
      const qSet = new Set(queue)
      const nodes: GraphNode[] = nodeCoords.map((nc) => ({
        id: nc.id,
        label: nc.id,
        x: nc.x,
        y: nc.y,
        badge: settled.has(nc.id) ? `#${topo.indexOf(nc.id) + 1}` : `in=${inDeg[nc.id]}`,
        state:
          opts?.activeNode === nc.id
            ? 'active'
            : settled.has(nc.id)
              ? 'settled'
              : qSet.has(nc.id)
                ? 'frontier'
                : 'idle',
      }))
      const edges: GraphEdge[] = rawEdges.map(([u, v]) => {
        const key = `${u}->${v}`
        const isInspect = opts?.inspectEdge && opts.inspectEdge[0] === u && opts.inspectEdge[1] === v
        return {
          from: u,
          to: v,
          directed: true,
          state: opts?.rejectedEdges?.has(key)
            ? 'rejected'
            : isInspect
              ? (opts?.edgeStatus ?? 'inspect')
              : removedEdges.has(key)
                ? 'tree'
                : 'idle',
        }
      })
      return {
        directed: true,
        nodes,
        edges,
        flow: opts?.flow,
        pqLabel: 'Queue (inDeg == 0)',
        pqItems: queue.length > 0 ? queue.map((id) => `Đỉnh ${id} (in=0)`) : ['(rỗng)'],
      }
    }

    steps.push({
      line: 1,
      action: 'init',
      headline: `Tính xong bậc vào inDeg[] & nạp các đỉnh bậc vào = 0 vào Queue: [${queue.join(', ')}]`,
      note: 'Chỉ các công việc có inDeg = 0 (không còn điều kiện tiên quyết nào) mới có thể làm ngay.',
      reason: 'Thuật toán Kahn bóc dần các lớp đỉnh không còn phụ thuộc từ trái sang phải.',
      metrics: { comparisons, swaps: 0, writes, calls: 0 },
      vars: { Queue: `[${queue.join(', ')}]`, topo: '[]' },
      graph: makeGraph(),
    })

    while (queue.length > 0) {
      const u = queue.shift()!
      settled.add(u)
      topo.push(u)
      writes++

      steps.push({
        line: 4,
        action: 'found',
        headline: `Lấy đỉnh ${u} từ Queue → ghi vào thứ tự Topo (vị trí #${topo.length})`,
        note: `Đỉnh ${u} đã có inDeg = 0 nên hoàn toàn hợp lệ để thực hiện lúc này. Topo hiện tại: [${topo.join(' → ')}].`,
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { u, vị_trí: `#${topo.length}`, topo: topo.join(' → ') },
        graph: makeGraph({ activeNode: u }),
      })

      for (const v of adj.get(u)!) {
        const prevDeg = inDeg[v]
        inDeg[v]--
        removedEdges.add(`${u}->${v}`)
        comparisons++
        writes++
        const unlocked = inDeg[v] === 0
        if (unlocked) queue.push(v)

        steps.push({
          line: 6,
          action: unlocked ? 'assign' : 'compare',
          headline: unlocked
            ? `Gỡ cạnh ${u} → ${v}: inDeg[${v}] giảm ${prevDeg} → 0 ⇒ Đẩy đỉnh ${v} vào Queue!`
            : `Gỡ cạnh ${u} → ${v}: inDeg[${v}] giảm ${prevDeg} → ${inDeg[v]} (vẫn chờ ${inDeg[v]} điều kiện)`,
          note: unlocked
            ? `Đỉnh ${v} không còn cạnh phụ thuộc nào nữa nên sẵn sàng được xử lý!`
            : `Đỉnh ${v} vẫn còn ${inDeg[v]} mũi tên trỏ vào nên chưa thể đẩy vào Queue.`,
          expr: { raw: '--inDeg[v] == 0', evaluated: `inDeg[${v}] = ${inDeg[v]} == 0`, result: unlocked },
          delta: [{ name: `inDeg[${v}]`, before: String(prevDeg), after: String(inDeg[v]) }],
          question:
            !askedKahn && !unlocked
              ? ((askedKahn = true),
                {
                  prompt: `Sau khi gỡ cạnh ${u} → ${v}, inDeg[${v}] giảm từ ${prevDeg} xuống ${inDeg[v]}. Đỉnh ${v} có được đưa vào Queue ngay không?`,
                  options: [
                    `Chưa — vẫn còn ${inDeg[v]} công việc tiên quyết khác chưa làm xong`,
                    'Có — cứ giảm bậc vào là đưa vào Queue ngay',
                    'Bỏ qua đỉnh này vĩnh viễn',
                  ],
                  correctIndex: 0,
                  explanation: 'Chỉ khi inDeg[v] giảm về đúng 0 (mọi công việc đứng trước đều đã hoàn thành) mới đẩy v vào Queue.',
                })
              : undefined,
          metrics: { comparisons, swaps: 0, writes, calls: 0 },
          vars: { cạnh: `${u}→${v}`, [`inDeg[${v}]`]: inDeg[v], Queue: `[${queue.join(', ')}]` },
          graph: makeGraph({
            activeNode: u,
            inspectEdge: [u, v],
            edgeStatus: unlocked ? 'relaxed' : 'inspect',
            flow: { from: u, to: v, label: unlocked ? 'in=0!' : `in=${inDeg[v]}`, good: unlocked },
          }),
        })
      }
    }

    if (topo.length < n) {
      const stuckNodes = nodeCoords.filter((nc) => !settled.has(nc.id)).map((nc) => nc.id)
      const cycleEdges = new Set(
        rawEdges.filter(([u, v]) => !settled.has(u) && !settled.has(v)).map(([u, v]) => `${u}->${v}`),
      )
      steps.push({
        line: 9,
        action: 'done',
        headline: `Queue rỗng nhưng mới xử lý ${topo.length}/${n} đỉnh → PHÁT HIỆN CHU TRÌNH!`,
        note: `Các đỉnh [${stuckNodes.join(', ')}] vẫn có inDeg > 0 vì phụ thuộc vòng tròn lẫn nhau (cạnh đỏ). Không tồn tại thứ tự Topo!`,
        output: `Có chu trình! Kẹt ở các đỉnh: ${stuckNodes.join(', ')}`,
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { đã_xử_lý: `${topo.length}/${n}`, đỉnh_kẹt: stuckNodes.join(', ') },
        graph: makeGraph({ rejectedEdges: cycleEdges }),
      })
    } else {
      steps.push({
        line: 9,
        action: 'done',
        headline: `Hoàn tất! Thứ tự Topo hợp lệ: ${topo.join(' → ')}`,
        note: `Đã sắp xếp đủ cả ${n} đỉnh sao cho mọi cạnh u → v đều có u đứng trước v.`,
        output: topo.join(' → '),
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { thứ_tự_Topo: topo.join(' → ') },
        graph: makeGraph(),
      })
    }

    return steps
  },
}

/* ---------- 4. Cây chỉ số nhị phân (Fenwick Tree / BIT) ---------- */
const fenwickTreeAlgo: Algorithm = {
  id: 'fenwick-tree',
  title: 'Cây chỉ số nhị phân (Fenwick Tree / BIT)',
  group: 'Cấu trúc dữ liệu',
  summary:
    'Mỗi ô bit[i] quản lý tổng của đoạn [i - lowbit(i) + 1 .. i], với lowbit(i) = i & -i là bit 1 thấp nhất của i. Nhờ phép nhảy bit i -= i & -i (truy vấn tổng) và i += i & -i (cập nhật điểm), cả hai thao tác chỉ tốn O(log n).',
  problem:
    'Cho mảng a[1..n] (1-indexed). Cần hỗ trợ nhanh 2 thao tác trong O(log n): (1) getSum(idx): tính tổng tiền tố a[1..idx], và (2) add(idx, delta): cộng thêm delta vào a[idx].',
  complexity: {
    time: 'O(log n) / thao tác',
    space: 'O(n)',
    hint: 'lowbit(i) = i & -i chính là độ dài đoạn mà nút bit[i] phụ trách',
  },
  code: [
    '// lowbit(i) = i & -i (bit 1 thấp nhất của i)',
    'int getSum(int idx) {',
    '    int s = 0;',
    '    for (int i = idx; i > 0; i -= i & -i)',
    '        s += bit[i];',
    '    return s;',
    '}',
    'void add(int idx, int delta) {',
    '    for (int i = idx; i <= n; i += i & -i)',
    '        bit[i] += delta;',
    '}',
  ],
  params: [
    {
      key: 'op',
      label: 'Thao tác mô phỏng',
      kind: 'select',
      value: 'prefix-sum',
      options: [
        { value: 'prefix-sum', label: 'Truy vấn getSum(idx) — nhảy lùi i -= i & -i', shortLabel: 'getSum' },
        { value: 'point-update', label: 'Cập nhật add(idx, +delta) — nhảy tiến i += i & -i', shortLabel: 'add' },
      ],
    },
    { key: 'arr', label: 'Mảng a[1..n]', kind: 'list', value: '3 2 5 1 4 6 2 3', hint: '6–8 phần tử' },
    { key: 'idx', label: 'Vị trí idx', kind: 'number', value: '7', min: 1, max: 8 },
    { key: 'delta', label: 'Giá trị delta (khi add)', kind: 'number', value: '4', min: -5, max: 10 },
  ],
  run: (p) => {
    const raw = parseList(p.arr, [3, 2, 5, 1, 4, 6, 2, 3], 8)
    const n = raw.length
    const a = [...raw]
    const op = p.op === 'point-update' ? 'point-update' : 'prefix-sum'
    const idx = parseNum(p.idx, Math.min(7, n), 1, n)
    const delta = parseNum(p.delta, 4, -5, 10)

    // Build initial BIT[1..n]
    const bit = Array(n + 1).fill(0)
    for (let i = 1; i <= n; i++) {
      let k = i
      while (k <= n) {
        bit[k] += a[i - 1]
        k += k & -k
      }
    }

    const toBin = (x: number) => x.toString(2).padStart(4, '0')
    let writes = 0
    let jumps = 0
    const steps: Step[] = []

    const makeArrays = (opts?: {
      activeI?: number
      segRange?: [number, number]
      usedBitIndices?: number[]
      foundBitIndices?: number[]
      targetA?: number
    }): { name: string; view: ArrayView }[] => [
      {
        name: 'a[1..n] (mảng gốc — khung vàng là đoạn bit[i] quản lý)',
        view: {
          values: [...a],
          indexBase: 1,
          pointers: opts?.targetA ? [{ name: 'idx', index: opts.targetA, tone: 'b' }] : [],
          range: opts?.segRange,
        },
      },
      {
        name: 'bit[1..n] (Fenwick Tree — mỗi ô lưu tổng 2^k phần tử)',
        view: {
          values: bit.slice(1),
          indexBase: 1,
          pointers: opts?.activeI ? [{ name: 'i', index: opts.activeI, tone: 'c' }] : [],
          range: opts?.segRange,
          done: opts?.usedBitIndices,
          found: opts?.foundBitIndices,
        },
      },
    ]

    if (op === 'prefix-sum') {
      const used: number[] = []
      let sum = 0
      steps.push({
        line: 1,
        action: 'init',
        headline: `Truy vấn tổng tiền tố getSum(${idx}) trên Fenwick Tree`,
        note: `Thay vì cộng từng phần tử từ 1 đến ${idx}, ta phân rã ${idx} = (${toBin(idx)})₂ thành các khối độ dài lũy thừa của 2 bằng i -= i & -i.`,
        reason: 'Mỗi bước xóa đúng 1 bit 1 ở cuối i, nên số bước nhảy tối đa chỉ bằng số bit của n (≤ log₂ n).',
        metrics: { comparisons: 0, swaps: 0, writes, calls: 0 },
        vars: { idx, nhị_phân: `${toBin(idx)}₂`, tổng: 0 },
        arrays: makeArrays({ targetA: idx }),
      })

      let i = idx
      while (i > 0) {
        const lowbit = i & -i
        const segL = i - lowbit + 1
        const segR = i
        const prevSum = sum
        sum += bit[i]
        used.push(i)
        jumps++
        const nextI = i - lowbit

        steps.push({
          line: 4,
          action: 'assign',
          headline: `i = ${i} (${toBin(i)}₂), lowbit = ${lowbit} → cộng bit[${i}] = ${bit[i]} (đoạn [${segL}..${segR}])`,
          note: `bit[${i}] đại diện cho tổng a[${segL}..${segR}] = ${bit[i]}. Tổng s = ${prevSum} + ${bit[i]} = ${sum}. Bước tiếp theo nhảy i = ${i} - ${lowbit} = ${nextI}.`,
          expr: {
            raw: 'i & -i ; s += bit[i]',
            evaluated: `lowbit(${i})=${lowbit}, s = ${prevSum} + ${bit[i]} = ${sum}`,
            result: String(sum),
          },
          delta: [
            { name: 's', before: String(prevSum), after: String(sum) },
            { name: 'i (kế tiếp)', before: String(i), after: String(nextI) },
          ],
          question:
            jumps === 1 && nextI > 0
              ? {
                  prompt: `Đang ở i = ${i} (${toBin(i)}₂) với lowbit = ${lowbit} (đã cộng xong đoạn [${segL}..${segR}]). Bước nhảy tiếp theo i -= i & -i sẽ đưa i tới đâu?`,
                  options: [
                    `i = ${nextI} (ngay sát bên trái đoạn [${segL}..${segR}])`,
                    nextI !== i - 1 ? `i = ${i - 1} (lùi từng bước một)` : `i = ${Math.max(0, i - 2)} (nhảy lùi 2 bước)`,
                    `i = ${Math.floor(i / 2)} (chia đôi i)`,
                  ],
                  correctIndex: 0,
                  explanation: `Vì bit[${i}] đã phủ trọn [${segL}..${i}], ta nhảy thẳng sang ${segL - 1} = ${i} - ${lowbit} = ${nextI} mà không bỏ sót hay trùng phần tử nào!`,
                }
              : undefined,
          metrics: { comparisons: jumps, swaps: 0, writes, calls: 0 },
          vars: { i, nhị_phân: `${toBin(i)}₂`, 'i & -i': lowbit, đoạn: `[${segL}..${segR}]`, s: sum },
          arrays: makeArrays({
            activeI: i,
            segRange: [segL, segR],
            usedBitIndices: [...used],
            targetA: idx,
          }),
        })
        i = nextI
      }

      steps.push({
        line: 5,
        action: 'found',
        headline: `Hoàn tất! getSum(${idx}) = ${sum} chỉ sau ${jumps} bước nhảy bit`,
        note: `Đã cộng gộp đúng ${jumps} nút BIT: [${used.map((k) => `bit[${k}]`).join(' + ')}] = ${sum}.`,
        output: `getSum(${idx}) = ${sum}`,
        metrics: { comparisons: jumps, swaps: 0, writes, calls: 0 },
        vars: { kết_quả: sum, số_bước_nhảy: jumps },
        arrays: makeArrays({ foundBitIndices: used, targetA: idx }),
      })
    } else {
      // Point update: add(idx, delta)
      const signDelta = delta >= 0 ? `+${delta}` : String(delta)
      const updated: number[] = []
      const oldA = a[idx - 1]
      a[idx - 1] += delta
      writes++

      steps.push({
        line: 7,
        action: 'init',
        headline: `Cập nhật điểm add(${idx}, ${signDelta}): a[${idx}]: ${oldA} → ${a[idx - 1]}`,
        note: `Ta cần cộng ${signDelta} vào mọi nút bit[i] có đoạn quản lý chứa vị trí ${idx}. Bắt đầu từ i = ${idx} và nhảy tiến i += i & -i đến khi vượt quá n = ${n}.`,
        reason: 'Bằng cách cộng thêm lowbit(i), mỗi bước đưa ta tới nút cha trực tiếp trên Fenwick Tree bao trùm đoạn vừa rồi.',
        metrics: { comparisons: 0, swaps: 0, writes, calls: 0 },
        vars: { idx, delta: signDelta, nhị_phân: `${toBin(idx)}₂` },
        arrays: makeArrays({ targetA: idx }),
      })

      let i = idx
      while (i <= n) {
        const lowbit = i & -i
        const segL = i - lowbit + 1
        const segR = i
        const oldBit = bit[i]
        bit[i] += delta
        updated.push(i)
        writes++
        jumps++
        const nextI = i + lowbit

        steps.push({
          line: 9,
          action: 'assign',
          headline: `i = ${i} (${toBin(i)}₂), đoạn [${segL}..${segR}] chứa ${idx} → bit[${i}]: ${oldBit} → ${bit[i]}`,
          note: `Cộng ${signDelta} vào bit[${i}]. Nhảy tiến tới nút bao trùm lớn hơn: i = ${i} + ${lowbit} = ${nextI}${nextI > n ? ` (> ${n}, dừng)` : ''}.`,
          expr: {
            raw: 'bit[i] += delta ; i += i & -i',
            evaluated: `bit[${i}] = ${oldBit} + (${delta}) = ${bit[i]}, next i = ${nextI}`,
            result: String(bit[i]),
          },
          delta: [{ name: `bit[${i}]`, before: String(oldBit), after: String(bit[i]) }],
          question:
            jumps === 1 && nextI <= n
              ? {
                  prompt: `Đang cập nhật tại i = ${i} (${toBin(i)}₂, lowbit = ${lowbit}). Nút BIT tiếp theo bao trùm vị trí ${idx} là gì?`,
                  options: [
                    `i = ${i} + ${lowbit} = ${nextI}`,
                    lowbit !== 1 ? `i = ${i} + 1 = ${i + 1}` : `i = ${i} + 2 = ${i + 2}`,
                    `i = ${i} × 2 = ${i * 2}`,
                  ],
                  correctIndex: 0,
                  explanation: 'Trong Fenwick Tree, quy tắc leo lên nút cha quản lý đoạn lớn hơn luôn là i += i & -i.',
                }
              : undefined,
          metrics: { comparisons: jumps, swaps: 0, writes, calls: 0 },
          vars: { i, nhị_phân: `${toBin(i)}₂`, 'i & -i': lowbit, đoạn: `[${segL}..${segR}]`, [`bit[${i}]`]: bit[i] },
          arrays: makeArrays({
            activeI: i,
            segRange: [segL, segR],
            usedBitIndices: [...updated],
            targetA: idx,
          }),
        })
        i = nextI
      }

      steps.push({
        line: 10,
        action: 'done',
        headline: `Hoàn tất add(${idx}, ${signDelta}) — chỉ sửa ${jumps} ô trên BIT!`,
        note: `Các nút đã cập nhật: [${updated.map((k) => `bit[${k}]`).join(', ')}].`,
        output: `Cập nhật ${jumps} nút BIT: ${updated.map((k) => `bit[${k}]=${bit[k]}`).join(', ')}`,
        metrics: { comparisons: jumps, swaps: 0, writes, calls: 0 },
        vars: { số_nút_sửa: jumps },
        arrays: makeArrays({ foundBitIndices: updated, targetA: idx }),
      })
    }

    return steps
  },
}

/* ---------- 5. DSU — Tập hợp rời nhau (Union-Find & Path Compression) ---------- */
const dsuUnionFindAlgo: Algorithm = {
  id: 'dsu-union-find',
  title: 'DSU — Union-Find (Gộp theo kích thước & Nén đường)',
  group: 'Cấu trúc dữ liệu',
  summary:
    'Quản lý các tập hợp rời nhau bằng rừng cây trỏ lên cha parent[]. Kết hợp 2 tối ưu kinh điển: Union by Size (gắn cây nhỏ vào gốc cây lớn) và Path Compression (khi find(u), nối thẳng mọi đỉnh dọc đường về gốc).',
  problem:
    'Cho 6 phần tử {1..6} ban đầu tách rời. Thực hiện chuỗi thao tác unite(u, v) để gộp nhóm và find(u) để tìm đại diện, giữ độ sâu cây cực thấp (độ phức tạp gần O(1) — O(α(n))).',
  complexity: {
    time: 'O(α(n)) ≈ O(1) / thao tác',
    space: 'O(n)',
    hint: 'α(n) là hàm Ackermann ngược — với n ≤ 10¹⁸ thì α(n) ≤ 4',
  },
  code: [
    'int find(int u) {',
    '    if (parent[u] == u) return u;',
    '    return parent[u] = find(parent[u]); // Path Compression',
    '}',
    'void unite(int u, int v) {',
    '    u = find(u); v = find(v);',
    '    if (u == v) return;',
    '    if (sz[u] < sz[v]) swap(u, v); // Union by Size',
    '    parent[v] = u; sz[u] += sz[v];',
    '}',
  ],
  params: [
    {
      key: 'demo',
      label: 'Kịch bản minh họa',
      kind: 'select',
      value: 'standard',
      options: [
        { value: 'standard', label: 'Gộp theo kích thước + Nén đường find(2)', shortLabel: 'Chuẩn' },
        { value: 'deep-compress', label: 'Nén chuỗi sâu 1 → 2 → 3 → 4 → 5 trong 1 lệnh find(1)', shortLabel: 'Nén chuỗi sâu' },
      ],
    },
  ],
  run: (p) => {
    const deepMode = p.demo === 'deep-compress'
    const nodeCoords: { id: string; x: number; y: number }[] = [
      { id: '1', x: -4.1, y: -1.4 },
      { id: '2', x: -2.1, y: 1.5 },
      { id: '3', x: -0.2, y: -1.4 },
      { id: '4', x: 1.0, y: 1.5 },
      { id: '5', x: 3.1, y: -1.4 },
      { id: '6', x: 4.1, y: 1.5 },
    ]
    const n = nodeCoords.length
    const parent = Array.from({ length: n + 1 }, (_, i) => i)
    const sz = Array(n + 1).fill(1)

    let comparisons = 0
    let writes = n
    let askedCompress = false
    const steps: Step[] = []

    const makeScene = (opts?: {
      activeNode?: number
      frontierNodes?: number[]
      settledNodes?: number[]
      highlightEdge?: [number, number]
      edgeStatus?: 'inspect' | 'relaxed'
      flow?: GraphView['flow']
      opLog?: string[]
    }): { graph: GraphView; arrays: { name: string; view: ArrayView }[] } => {
      const fSet = new Set(opts?.frontierNodes ?? [])
      const sSet = new Set(opts?.settledNodes ?? [])
      const nodes: GraphNode[] = nodeCoords.map((nc) => {
        const idNum = Number(nc.id)
        const isRoot = parent[idNum] === idNum
        return {
          id: nc.id,
          label: nc.id,
          x: nc.x,
          y: nc.y,
          badge: isRoot ? `gốc (sz=${sz[idNum]})` : `p=${parent[idNum]}`,
          state:
            opts?.activeNode === idNum
              ? 'active'
              : sSet.has(idNum)
                ? 'settled'
                : fSet.has(idNum)
                  ? 'frontier'
                  : 'idle',
        }
      })
      const edges: GraphEdge[] = []
      for (let u = 1; u <= n; u++) {
        if (parent[u] !== u) {
          const isHL = opts?.highlightEdge && opts.highlightEdge[0] === u && opts.highlightEdge[1] === parent[u]
          edges.push({
            from: String(u),
            to: String(parent[u]),
            directed: true,
            state: isHL ? (opts?.edgeStatus ?? 'relaxed') : 'tree',
          })
        }
      }
      return {
        graph: {
          directed: true,
          nodes,
          edges,
          flow: opts?.flow,
          pqLabel: 'Nhật ký thao tác DSU',
          pqItems: opts?.opLog ?? ['Khởi tạo 6 tập rời nhau'],
        },
        arrays: [
          {
            name: 'parent[1..6] (cha của mỗi đỉnh)',
            view: {
              values: parent.slice(1),
              indexBase: 1,
              pointers: opts?.activeNode ? [{ name: 'u', index: opts.activeNode, tone: 'c' }] : [],
              done: Array.from({ length: n }, (_, k) => k + 1).filter((i) => parent[i] === i),
            },
          },
        ],
      }
    }

    const opLog: string[] = []
    const pushLog = (entry: string) => {
      opLog.unshift(entry)
      if (opLog.length > 6) opLog.pop()
    }

    const findRootSilent = (u: number): number => {
      let cur = u
      while (parent[cur] !== cur) cur = parent[cur]
      return cur
    }

    if (deepMode) {
      // Pre-build a naive chain 1 -> 2 -> 3 -> 4 -> 5 to vividly showcase Path Compression
      parent[1] = 2
      parent[2] = 3
      parent[3] = 4
      parent[4] = 5
      sz[5] = 5
      pushLog('Chuỗi: 1→2→3→4→5')
      steps.push({
        line: 0,
        action: 'init',
        headline: 'Giả sử chưa nén đường: có chuỗi sâu 1 → 2 → 3 → 4 → 5 (gốc = 5)',
        note: 'Bây giờ gọi một lệnh find(1) duy nhất để xem Path Compression kéo phẳng toàn bộ chuỗi về thẳng gốc 5!',
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { thao_tác: 'find(1)', chuỗi: '1→2→3→4→5' },
        ...makeScene({ activeNode: 1, frontierNodes: [2, 3, 4], settledNodes: [5], opLog: [...opLog] }),
      })

      // Climb up from 1 to root 5
      const chain = [1, 2, 3, 4, 5]
      for (let k = 0; k < chain.length - 1; k++) {
        const u = chain[k]
        const pu = parent[u]
        comparisons++
        steps.push({
          line: 2,
          action: 'call',
          headline: `find(${u}): parent[${u}] = ${pu} ≠ ${u} → đệ quy leo lên find(${pu})`,
          note: `Chưa chạm gốc, tiếp tục đi theo mũi tên cha ${u} → ${pu}.`,
          metrics: { comparisons, swaps: 0, writes, calls: k + 1 },
          vars: { u, 'parent[u]': pu, hướng: 'leo lên gốc' },
          ...makeScene({
            activeNode: u,
            frontierNodes: chain.slice(0, k + 2),
            highlightEdge: [u, pu],
            edgeStatus: 'inspect',
            flow: { from: String(u), to: String(pu), label: `find(${pu})`, good: false },
            opLog: [...opLog],
          }),
        })
      }

      steps.push({
        line: 1,
        action: 'found',
        headline: 'Chạm gốc 5 (parent[5] == 5) → trả về 5 và bắt đầu NÉN ĐƯỜNG!',
        note: 'Khi đệ quy quay ngược xuống 4 → 3 → 2 → 1, mọi đỉnh sẽ gán trực tiếp parent[u] = 5.',
        question: {
          prompt: 'Khi đệ quy find(1) trả về gốc 5, kỹ thuật Path Compression sẽ thay đổi parent[] của những đỉnh nào?',
          options: [
            'Mọi đỉnh trên đường đi (3, 2, 1) đều gán trực tiếp parent[u] = 5',
            'Chỉ sửa duy nhất parent[1] = 5',
            'Không sửa parent[] mà chỉ trả về số 5',
          ],
          correctIndex: 0,
          explanation: 'Dòng `return parent[u] = find(parent[u])` nén toàn bộ các đỉnh dọc đường về thẳng gốc 5!',
        },
        metrics: { comparisons, swaps: 0, writes, calls: 5 },
        vars: { gốc: 5, trạng_thái: 'bắt đầu nén đường' },
        ...makeScene({ activeNode: 5, settledNodes: [5], opLog: [...opLog] }),
      })

      // Compress back down: 3, 2, 1 (4 already points to 5)
      for (const u of [3, 2, 1]) {
        const oldP = parent[u]
        parent[u] = 5
        writes++
        pushLog(`Nén: parent[${u}] = 5`)
        steps.push({
          line: 2,
          action: 'return',
          headline: `Nén đường: parent[${u}] đổi từ ${oldP} → 5 (trỏ thẳng về gốc!)`,
          note: `Lần sau gọi find(${u}) sẽ chỉ tốn đúng 1 bước thay vì leo qua nhiều tầng.`,
          delta: [{ name: `parent[${u}]`, before: String(oldP), after: '5' }],
          metrics: { comparisons, swaps: 0, writes, calls: 5 },
          vars: { u, 'parent[u]': 5 },
          ...makeScene({
            activeNode: u,
            settledNodes: [5, 4, ...[3, 2, 1].filter((x) => parent[x] === 5)],
            highlightEdge: [u, 5],
            edgeStatus: 'relaxed',
            flow: { from: String(u), to: '5', label: 'nén → 5', good: true },
            opLog: [...opLog],
          }),
        })
      }

      steps.push({
        line: 3,
        action: 'done',
        headline: 'Hoàn tất nén đường! Toàn bộ cây phẳng thành độ sâu = 1',
        note: 'Mọi đỉnh 1, 2, 3, 4 nay đều trỏ thẳng về gốc 5. Truy vấn sau này tốn O(1).',
        output: 'parent = [5, 5, 5, 5, 5, 6]',
        metrics: { comparisons, swaps: 0, writes, calls: 5 },
        vars: { độ_sâu_mới: 1, gốc: 5 },
        ...makeScene({ settledNodes: [1, 2, 3, 4, 5], opLog: [...opLog] }),
      })

      return steps
    }

    // Standard scenario: Union by Size + Path Compression
    steps.push({
      line: 0,
      action: 'init',
      headline: 'Khởi tạo 6 tập hợp rời nhau: parent[i] = i, sz[i] = 1',
      note: 'Mỗi đỉnh tự làm gốc của chính nó. Ta sẽ thực hiện các lệnh unite() theo Union by Size rồi gọi find(1) để xem Path Compression.',
      metrics: { comparisons, swaps: 0, writes, calls: 0 },
      vars: { số_tập: 6 },
      ...makeScene({ opLog: ['Khởi tạo 6 tập'] }),
    })

    const unions: [number, number][] = [
      [1, 2],
      [3, 4],
      [4, 5],
      [2, 5],
      [5, 6],
    ]

    for (const [u, v] of unions) {
      let ru = findRootSilent(u)
      let rv = findRootSilent(v)
      comparisons += 2
      if (ru === rv) continue

      let swapped = false
      if (sz[ru] < sz[rv]) {
        const tmp = ru
        ru = rv
        rv = tmp
        swapped = true
      }

      const oldParentRv = parent[rv]
      parent[rv] = ru
      const oldSzRu = sz[ru]
      sz[ru] += sz[rv]
      writes += 2
      pushLog(`unite(${u},${v}): ${rv}→${ru}`)

      steps.push({
        line: 8,
        action: 'assign',
        headline: `unite(${u}, ${v}): Gắn gốc nhỏ ${rv} (sz=${sz[rv]}) vào gốc lớn ${ru} (sz=${oldSzRu} → ${sz[ru]})`,
        note: swapped
          ? `Vì sz[${rv}] < sz[${ru}] nên đổi vai trò để luôn gắn cây nhỏ dưới cây lớn (Union by Size), giữ chiều cao cây ≤ log₂(n).`
          : `Cây gốc ${ru} có kích thước ≥ cây gốc ${rv}, nên nối parent[${rv}] = ${ru} và tăng sz[${ru}] = ${sz[ru]}.`,
        reason: 'Union by Size đảm bảo độ sâu cây luôn nhỏ (≤ log₂ n) ngay cả trước khi nén đường.',
        expr: {
          raw: 'parent[v] = u; sz[u] += sz[v]',
          evaluated: `parent[${rv}] = ${ru}, sz[${ru}] = ${sz[ru]}`,
          result: true,
        },
        delta: [
          { name: `parent[${rv}]`, before: String(oldParentRv), after: String(ru) },
          { name: `sz[${ru}]`, before: String(oldSzRu), after: String(sz[ru]) },
        ],
        question:
          !askedCompress && u === 2 && v === 5
            ? ((askedCompress = true),
              {
                prompt: `Khi gộp cây gốc ${rv} (sz=${sz[rv]}) và cây gốc ${ru} (sz=${oldSzRu}), tại sao Union by Size gắn cây nhỏ vào gốc cây lớn?`,
                options: [
                  'Để chiều cao cây sau gộp tăng ít nhất có thể (luôn ≤ log₂ n)',
                  'Để tổng kích thước 2 cây giảm đi một nửa',
                  'Để đỉnh có số thứ tự lớn hơn luôn làm gốc',
                ],
                correctIndex: 0,
                explanation: 'Mỗi lần độ sâu của một đỉnh tăng thêm 1, kích thước tập chứa nó ít nhất tăng gấp đôi → tối đa log₂(n) lần!',
              })
            : undefined,
        metrics: { comparisons, swaps: swapped ? 1 : 0, writes, calls: 0 },
        vars: { lệnh: `unite(${u}, ${v})`, gốc_lớn: ru, gốc_nhỏ: rv, [`sz[${ru}]`]: sz[ru] },
        ...makeScene({
          activeNode: rv,
          settledNodes: [ru],
          highlightEdge: [rv, ru],
          edgeStatus: 'relaxed',
          flow: { from: String(rv), to: String(ru), label: `gộp → ${ru}`, good: true },
          opLog: [...opLog],
        }),
      })
    }

    // Now run find(2) or find(1) to showcase Path Compression on the deepest node!
    // Check which node has depth >= 2 (parent[parent[x]] !== parent[x])
    let deepNode = 1
    for (let i = 1; i <= n; i++) {
      if (parent[i] !== i && parent[parent[i]] !== parent[i]) {
        deepNode = i
        break
      }
    }
    const root = findRootSilent(deepNode)
    const oldP = parent[deepNode]
    if (oldP !== root) {
      parent[deepNode] = root
      writes++
      pushLog(`find(${deepNode}): nén → ${root}`)
      steps.push({
        line: 2,
        action: 'found',
        headline: `Gọi find(${deepNode}) → Nén đường: parent[${deepNode}] đổi ${oldP} → ${root}!`,
        note: `Đỉnh ${deepNode} trước đó đi qua trung gian ${oldP} mới tới gốc ${root}. Path Compression nối thẳng ${deepNode} → ${root} để mọi truy vấn sau tốn O(1).`,
        delta: [{ name: `parent[${deepNode}]`, before: String(oldP), after: String(root) }],
        metrics: { comparisons: comparisons + 2, swaps: 0, writes, calls: 2 },
        vars: { lệnh: `find(${deepNode})`, gốc: root, [`parent[${deepNode}]`]: root },
        ...makeScene({
          activeNode: deepNode,
          settledNodes: [root],
          highlightEdge: [deepNode, root],
          edgeStatus: 'relaxed',
          flow: { from: String(deepNode), to: String(root), label: `nén → ${root}`, good: true },
          opLog: [...opLog],
        }),
      })
    }

    steps.push({
      line: 9,
      action: 'done',
      headline: `Hoàn tất DSU! Tất cả 6 đỉnh hội tụ về 1 gốc ${root} với độ sâu phẳng`,
      note: `Mảng parent[1..6] cuối cùng: [${parent.slice(1).join(', ')}].`,
      output: `parent = [${parent.slice(1).join(', ')}] (gốc = ${root}, sz = ${sz[root]})`,
      metrics: { comparisons, swaps: 0, writes, calls: 0 },
      vars: { gốc: root, kích_thước: sz[root], parent: parent.slice(1).join(' ') },
      ...makeScene({ settledNodes: [1, 2, 3, 4, 5, 6], opLog: [...opLog] }),
    })

    return steps
  },
}

/* ---------- 6. DFS trên đồ thị (Tìm kiếm theo chiều sâu) ---------- */
const dfsGraphAlgo: Algorithm = {
  id: 'dfs-graph',
  title: 'DFS trên đồ thị (Tìm kiếm theo chiều sâu)',
  group: 'Đồ thị & Lưới 2D',
  summary:
    'Đi sâu theo từng nhánh cho tới khi gặp ngõ cụt rồi quay lui (backtrack) trên đồ thị 1..7. Hiển thị trực tiếp ngăn xếp đệ quy (Call Stack LIFO), thứ tự thăm, thời điểm vào/ra (tin/tout) và phân loại cạnh cây / cạnh ngược.',
  problem:
    'Cho đồ thị gồm 7 đỉnh (1..7) và đỉnh xuất phát s. Hãy chạy thuật toán DFS để tìm thứ tự duyệt các đỉnh, cây DFS và ghi nhận thời điểm vào tin[u] / thoát tout[u] của mỗi đỉnh.',
  complexity: {
    time: 'O(V + E)',
    space: 'O(V)',
    hint: 'Mỗi đỉnh thăm tối đa 1 lần; với đồ thị vô hướng mỗi cạnh xét 2 lần, đồ thị có hướng xét 1 lần',
  },
  code: [
    'void dfs(int u) {',
    '    visited[u] = true;',
    '    tin[u] = ++timer;',
    '    order.push_back(u);',
    '    for (int v : adj[u]) {',
    '        if (!visited[v]) {',
    '            parent[v] = u;',
    '            dfs(v);',
    '        }',
    '    }',
    '    tout[u] = timer;',
    '}',
  ],
  params: [
    {
      key: 'start',
      label: 'Đỉnh xuất phát s',
      kind: 'select',
      value: '1',
      options: ['1', '2', '3', '4', '5', '6', '7'].map((v) => ({
        value: v,
        label: `Đỉnh ${v}`,
        shortLabel: v,
      })),
    },
    {
      key: 'directed',
      label: 'Loại đồ thị',
      kind: 'select',
      value: 'undirected',
      options: [
        { value: 'undirected', label: 'Vô hướng', shortLabel: 'Vô hướng' },
        { value: 'directed', label: 'Có hướng', shortLabel: 'Có hướng' },
      ],
    },
    {
      key: 'scenario',
      label: 'Cấu trúc đồ thị',
      kind: 'select',
      value: 'connected',
      options: [
        { value: 'connected', label: 'Đồ thị 7 đỉnh cân đối', shortLabel: 'Cân đối' },
        { value: 'cycle', label: 'Có chu trình & nhánh cụt', shortLabel: 'Chu trình' },
      ],
    },
  ],
  run: (p) => {
    const startId = ['1', '2', '3', '4', '5', '6', '7'].includes(p.start) ? p.start : '1'
    const isDirected = p.directed === 'directed'
    const isCycle = p.scenario === 'cycle'

    const nodeCoords: { id: string; x: number; y: number }[] = [
      { id: '1', x: -3.8, y: 1.5 },
      { id: '2', x: -1.1, y: 2.2 },
      { id: '3', x: -1.3, y: -0.2 },
      { id: '4', x: -3.7, y: -1.6 },
      { id: '5', x: 1.6, y: 1.7 },
      { id: '6', x: 1.7, y: -1.3 },
      { id: '7', x: 4.1, y: 0.2 },
    ]

    const rawEdges: [string, string][] = isCycle
      ? [
          ['1', '2'],
          ['2', '5'],
          ['5', '7'],
          ['7', '6'],
          ['6', '3'],
          ['3', '1'],
          ['1', '4'],
          ['3', '4'],
        ]
      : [
          ['1', '2'],
          ['1', '3'],
          ['1', '4'],
          ['2', '5'],
          ['3', '5'],
          ['3', '6'],
          ['4', '6'],
          ['5', '7'],
          ['6', '7'],
        ]

    const adj = new Map<string, { to: string; key: string }[]>()
    nodeCoords.forEach((nc) => adj.set(nc.id, []))

    const edgeKey = (u: string, v: string) => (isDirected ? `${u}->${v}` : [u, v].sort().join('-'))

    rawEdges.forEach(([u, v]) => {
      const k = edgeKey(u, v)
      adj.get(u)!.push({ to: v, key: k })
      if (!isDirected) {
        adj.get(v)!.push({ to: u, key: k })
      }
    })
    adj.forEach((neighbors) => neighbors.sort((a, b) => Number(a.to) - Number(b.to)))

    const visited = new Set<string>()
    const settled = new Set<string>()
    const parent: Record<string, string | null> = { [startId]: null }
    const tin: Record<string, number> = {}
    const tout: Record<string, number> = {}
    const treeEdges = new Set<string>()
    const rejectedEdges = new Set<string>()
    const callStack: string[] = []
    const order: string[] = []

    let timer = 0
    let comparisons = 0
    let writes = 0
    let calls = 0
    let maxStackDepth = 0
    let askedBacktrack = false
    const steps: Step[] = []

    const makeGraph = (opts?: {
      activeNode?: string
      inspectEdge?: string
      edgeStatus?: 'inspect' | 'relaxed' | 'rejected'
      flow?: GraphView['flow']
    }): GraphView => {
      const stackSet = new Set(callStack)
      const nodes: GraphNode[] = nodeCoords.map((nc) => {
        const id = nc.id
        const inTime = tin[id]
        const outTime = tout[id]
        const badge =
          outTime !== undefined
            ? `${inTime}/${outTime}`
            : inTime !== undefined
              ? `in=${inTime}`
              : undefined
        return {
          id,
          label: id,
          x: nc.x,
          y: nc.y,
          badge,
          state:
            opts?.activeNode === id
              ? 'active'
              : settled.has(id)
                ? 'settled'
                : stackSet.has(id)
                  ? 'frontier'
                  : 'idle',
        }
      })

      const edges: GraphEdge[] = rawEdges.map(([u, v]) => {
        const k = edgeKey(u, v)
        const isInspect = opts?.inspectEdge === k
        return {
          from: u,
          to: v,
          directed: isDirected,
          state: isInspect
            ? (opts?.edgeStatus ?? 'inspect')
            : treeEdges.has(k)
              ? 'tree'
              : rejectedEdges.has(k)
                ? 'rejected'
                : 'idle',
        }
      })

      const stackTopFirst = [...callStack].reverse()
      return {
        directed: isDirected,
        nodes,
        edges,
        flow: opts?.flow,
        pqLabel: 'Call Stack (LIFO)',
        pqItems:
          stackTopFirst.length > 0
            ? stackTopFirst.map((id, idx) =>
                idx === 0 ? `▶ dfs(${id}) [in=${tin[id] ?? '?'}]` : `  dfs(${id}) [in=${tin[id] ?? '?'}]`,
              )
            : ['(rỗng)'],
      }
    }

    steps.push({
      line: 0,
      action: 'init',
      headline: `Khởi tạo DFS từ đỉnh nguồn s = ${startId}`,
      note: `Tất cả 7 đỉnh đều chưa thăm (visited = false). Chuẩn bị gọi dfs(${startId}) trên đồ thị ${isDirected ? 'có hướng' : 'vô hướng'}.`,
      reason: 'DFS sử dụng ngăn xếp đệ quy (LIFO): luôn đi sâu nhất có thể theo một nhánh trước khi quay lui.',
      metrics: { comparisons, swaps: 0, writes, calls, maxStackDepth },
      vars: {
        s: startId,
        timer: 0,
        stack: '[]',
        order: '[]',
      },
      graph: makeGraph({ activeNode: startId }),
    })

    const dfs = (u: string) => {
      calls++
      callStack.push(u)
      maxStackDepth = Math.max(maxStackDepth, callStack.length)

      visited.add(u)
      timer++
      tin[u] = timer
      order.push(u)
      writes += 3

      steps.push({
        line: 2,
        action: 'call',
        headline: `Gọi dfs(${u}) → đánh dấu visited[${u}], tin[${u}] = ${tin[u]}`,
        note: `Đẩy dfs(${u}) vào đỉnh Call Stack. Thứ tự duyệt hiện tại: [${order.join(' → ')}].`,
        reason: 'Thời điểm vào tin[u] giúp xác định quan hệ tổ tiên–con cháu trên cây DFS.',
        delta: [
          { name: `visited[${u}]`, before: 'false', after: 'true' },
          { name: `tin[${u}]`, after: String(tin[u]) },
        ],
        metrics: { comparisons, swaps: 0, writes, calls, maxStackDepth },
        vars: {
          u,
          timer,
          [`tin[${u}]`]: tin[u],
          stack: `[${callStack.join(', ')}]`,
          order: order.join(' → '),
        },
        graph: makeGraph({ activeNode: u }),
      })

      for (const { to: v, key } of adj.get(u) ?? []) {
        comparisons++
        if (!visited.has(v)) {
          parent[v] = u
          treeEdges.add(key)
          writes++

          steps.push({
            line: 6,
            action: 'branch',
            headline: `Xét cạnh (${u} → ${v}): đỉnh ${v} chưa thăm → đi sâu!`,
            note: `Đặt parent[${v}] = ${u}, đánh dấu cạnh cây (${u}, ${v}) và gọi đệ quy dfs(${v}).`,
            expr: { raw: `!visited[${v}]`, evaluated: `!false`, result: true },
            metrics: { comparisons, swaps: 0, writes, calls, maxStackDepth },
            vars: {
              u,
              v,
              timer,
              stack: `[${callStack.join(', ')}]`,
              order: order.join(' → '),
            },
            graph: makeGraph({
              activeNode: u,
              inspectEdge: key,
              edgeStatus: 'relaxed',
              flow: { from: u, to: v, label: 'dfs', good: true },
            }),
          })

          dfs(v)

          steps.push({
            line: 7,
            action: 'return',
            headline: `Quay lui từ dfs(${v}) về lại dfs(${u})`,
            note: `Nhánh bắt đầu từ ${v} đã duyệt xong; tiếp tục kiểm tra các đỉnh kề còn lại của ${u}.`,
            metrics: { comparisons, swaps: 0, writes, calls, maxStackDepth },
            vars: {
              u,
              timer,
              stack: `[${callStack.join(', ')}]`,
              order: order.join(' → '),
            },
            graph: makeGraph({
              activeNode: u,
              flow: { from: v, to: u, label: 'ret', good: true },
            }),
          })
        } else {
          const isParentBack = !isDirected && parent[u] === v
          if (!isParentBack) {
            rejectedEdges.add(key)
            const isAncestor = !settled.has(v)
            const edgeLabel = isAncestor ? 'cạnh ngược (chu trình)' : 'đã thăm'
            const question =
              !askedBacktrack && isAncestor
                ? {
                    prompt: `Đỉnh ${v} vẫn đang nằm trong Call Stack (chưa thoát). Cạnh (${u} → ${v}) cho biết điều gì?`,
                    options: [
                      `Có chu trình trong đồ thị (cạnh ngược / back edge)`,
                      `Đỉnh ${v} không liên thông với ${u}`,
                    ],
                    correctIndex: 0,
                    explanation: `Khi DFS từ ${u} gặp đỉnh ${v} đang ở trên Call Stack (visited && chưa tout), tức là tồn tại đường đi từ ${v} tới ${u} rồi quay lại ${v} — tạo thành chu trình!`,
                  }
                : undefined
            if (question) askedBacktrack = true

            steps.push({
              line: 5,
              action: 'compare',
              headline: `Xét cạnh (${u} → ${v}): đỉnh ${v} đã thăm (${edgeLabel})`,
              note: isAncestor
                ? `Cạnh (${u} → ${v}) quay ngược về tổ tiên ${v} đang ở trong Stack → phát hiện chu trình!`
                : `Đỉnh ${v} đã hoàn tất trước đó nên bỏ qua cạnh (${u} → ${v}).`,
              expr: { raw: `!visited[${v}]`, evaluated: `!true`, result: false },
              question,
              metrics: { comparisons, swaps: 0, writes, calls, maxStackDepth },
              vars: {
                u,
                v,
                timer,
                stack: `[${callStack.join(', ')}]`,
                order: order.join(' → '),
              },
              graph: makeGraph({
                activeNode: u,
                inspectEdge: key,
                edgeStatus: 'rejected',
                flow: { from: u, to: v, label: isAncestor ? 'cycle' : 'skip', good: false },
              }),
            })
          }
        }
      }

      tout[u] = timer
      writes++
      settled.add(u)
      callStack.pop()

      steps.push({
        line: 10,
        action: 'return',
        headline: `Kết thúc dfs(${u}) → gán tout[${u}] = ${tout[u]} & rút khỏi Stack`,
        note: `Đã xét hết mọi đỉnh kề của ${u}. Khoảng thời gian DFS của đỉnh ${u} là [${tin[u]}, ${tout[u]}].`,
        delta: [{ name: `tout[${u}]`, after: String(tout[u]) }],
        metrics: { comparisons, swaps: 0, writes, calls, maxStackDepth },
        vars: {
          u,
          timer,
          [`tin/tout[${u}]`]: `${tin[u]}/${tout[u]}`,
          stack: `[${callStack.join(', ')}]`,
          order: order.join(' → '),
        },
        graph: makeGraph({ activeNode: callStack[callStack.length - 1] }),
      })
    }

    dfs(startId)

    const unreachable = nodeCoords.map((nc) => nc.id).filter((id) => !visited.has(id))
    steps.push({
      line: 11,
      action: 'done',
      headline: `Hoàn tất DFS từ ${startId}: đã thăm ${order.length}/7 đỉnh`,
      note:
        unreachable.length > 0
          ? `Thứ tự duyệt: ${order.join(' → ')}. Các đỉnh không đi tới được từ ${startId}: [${unreachable.join(', ')}].`
          : `Thứ tự duyệt: ${order.join(' → ')}. Độ sâu Stack tối đa: ${maxStackDepth}.`,
      output: order.join(' → '),
      metrics: { comparisons, swaps: 0, writes, calls, maxStackDepth },
      vars: {
        thứ_tự: order.join(' → '),
        đã_thăm: `${order.length}/7`,
        maxStack: maxStackDepth,
      },
      graph: makeGraph(),
    })

    return steps
  },
}

export const batchEAlgorithms: Algorithm[] = [
  bellmanFordAlgo,
  kruskalAlgo,
  topoSortKahnAlgo,
  fenwickTreeAlgo,
  dsuUnionFindAlgo,
  dfsGraphAlgo,
]
