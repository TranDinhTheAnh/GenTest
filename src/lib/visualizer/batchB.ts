import {
  parseNum,
  type Algorithm,
  type GraphEdge,
  type GraphNode,
  type GraphView,
  type GridCell,
  type GridCellState,
  type GridView,
  type Step,
} from './types'

/* ---------- 1. Sàng nguyên tố Eratosthenes ---------- */
const sieveEratosthenes: Algorithm = {
  id: 'sieve-eratosthenes',
  title: 'Sàng nguyên tố Eratosthenes',
  group: 'Đồ thị & Lưới 2D',
  summary: 'Duyệt các số nguyên tố p từ 2 đến √n và loại toàn bộ bội số của p bắt đầu từ p². Các hợp số bị loại sẽ chìm xuống để lại các cột số nguyên tố.',
  problem: 'Cho số nguyên dương n. Hãy liệt kê tất cả các số nguyên tố nằm trong đoạn từ 2 đến n bằng thuật toán sàng lọc bội số.',
  complexity: { time: 'O(n log log n)', space: 'O(n)', hint: 'Chỉ cần lặp p đến √n và bắt đầu gạch từ p × p' },
  code: [
    'vector<bool> isPrime(n + 1, true);',
    'isPrime[0] = isPrime[1] = false;',
    'for (int p = 2; p * p <= n; p++) {',
    '    if (isPrime[p]) {',
    '        for (int j = p * p; j <= n; j += p)',
    '            isPrime[j] = false;',
    '    }',
    '}',
  ],
  params: [{ key: 'n', label: 'Giới hạn n', kind: 'number', value: '30', min: 10, max: 36 }],
  run: (p) => {
    const n = parseNum(p.n, 30, 10, 36)
    const cols = 6
    const rows = Math.ceil(n / cols)
    const isPrime = Array(n + 1).fill(true)
    isPrime[0] = false
    isPrime[1] = false
    let writes = 2
    let comparisons = 0

    const buildGrid = (activeP?: number, marking?: number[], finalMode = false): GridView => {
      const cells: GridCell[] = []
      const markSet = new Set(marking ?? [])
      for (let num = 1; num <= n; num++) {
        const r = Math.floor((num - 1) / cols)
        const c = (num - 1) % cols
        let state: GridCellState = 'idle'
        let height = 0.72
        if (num === 1) {
          state = 'composite'
          height = 0.22
        } else if (num === activeP) {
          state = 'active'
          height = 1.35
        } else if (markSet.has(num)) {
          state = 'marked'
          height = 0.95
        } else if (!isPrime[num]) {
          state = 'composite'
          height = 0.22
        } else if (finalMode || (activeP !== undefined && num < activeP)) {
          state = 'prime'
          height = 1.15
        }
        cells.push({ r, c, label: String(num), height, state })
      }
      return { rows, cols, cells, title: `Lưới số 1..${n}` }
    }

    const steps: Step[] = [
      {
        line: 1,
        action: 'init',
        headline: `Khởi tạo bảng sàng 1..${n} (gạch số 1 trước)`,
        note: `Ban đầu giả sử mọi số từ 2 đến ${n} đều là số nguyên tố. Ta chỉ cần xét p ≤ ⌊√${n}⌋ = ${Math.floor(Math.sqrt(n))}.`,
        reason: 'Mọi hợp số ≤ n chắc chắn có ít nhất một ước nguyên tố ≤ √n.',
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { n, '⌊√n⌋': Math.floor(Math.sqrt(n)) },
        grid: buildGrid(),
      },
    ]

    for (let prime = 2; prime * prime <= n; prime++) {
      comparisons++
      if (!isPrime[prime]) {
        steps.push({
          line: 3,
          action: 'branch',
          headline: `Bỏ qua p = ${prime} (đã bị gạch là hợp số)`,
          note: `Mọi bội số của ${prime} đều đã bị gạch trước đó bởi các ước nguyên tố nhỏ hơn của ${prime}.`,
          expr: { raw: 'isPrime[p]', evaluated: `isPrime[${prime}]`, result: false },
          metrics: { comparisons, swaps: 0, writes, calls: 0 },
          vars: { p: prime },
          grid: buildGrid(prime),
        })
        continue
      }

      const mults: number[] = []
      for (let j = prime * prime; j <= n; j += prime) mults.push(j)
      steps.push({
        line: 4,
        action: 'compare',
        headline: `p = ${prime} là số nguyên tố → Bắt đầu gạch từ p² = ${prime * prime}`,
        note: `Các bội cần gạch: ${mults.join(', ')}.`,
        reason: `Vì sao không gạch từ ${prime * 2}? Vì mọi bội k × ${prime} với k < ${prime} đều có ước nhỏ hơn ${prime} nên đã bị gạch ở các lượt trước rồi!`,
        expr: { raw: 'j = p * p', evaluated: `${prime} * ${prime}`, result: `= ${prime * prime}` },
        question:
          prime === 3
            ? {
                prompt: `Khi xét số nguyên tố p = 3, vòng trong bắt đầu gạch hợp số từ số nào?`,
                options: ['Từ 9 (tức p × p = 3 × 3)', 'Từ 6 (tức 2 × 3)'],
                correctIndex: 0,
                explanation: 'Số 6 = 2 × 3 đã bị gạch từ lượt p = 2, nên với mọi p ta luôn bắt đầu từ p × p.',
              }
            : undefined,
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { p: prime, bắt_đầu: prime * prime, số_bội: mults.length },
        grid: buildGrid(prime, mults),
      })

      for (const m of mults) {
        isPrime[m] = false
        writes++
      }
      steps.push({
        line: 5,
        action: 'assign',
        headline: `Đã loại ${mults.length} bội số của ${prime}`,
        note: `Các ô ${mults.join(', ')} chìm xuống thành hợp số.`,
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { p: prime, đã_gạch: mults.join(', ') },
        grid: buildGrid(prime),
      })
    }

    const primes: number[] = []
    for (let i = 2; i <= n; i++) if (isPrime[i]) primes.push(i)
    steps.push({
      line: 7,
      action: 'done',
      headline: `Hoàn tất! Có ${primes.length} số nguyên tố ≤ ${n}`,
      note: `Tất cả các cột xanh còn nổi lên chính là số nguyên tố: ${primes.join(', ')}.`,
      output: primes.join(' '),
      metrics: { comparisons, swaps: 0, writes, calls: 0 },
      vars: { n, số_lượng_nguyên_tố: primes.length },
      grid: buildGrid(undefined, [], true),
    })
    return steps
  },
}

/* ---------- Shared 2D Grid Maze ---------- */
const MAZE_TEMPLATE = [
  'S..#..',
  '.#.#..',
  '.#....',
  '...##.',
  '.#...T',
]

/* ---------- 2. BFS trên lưới 2D ---------- */
const bfsGrid: Algorithm = {
  id: 'bfs-grid',
  title: 'BFS trên lưới 2D (Đường đi ngắn nhất)',
  group: 'Đồ thị & Lưới 2D',
  summary: 'Loang theo từng tầng khoảng cách bằng hàng đợi Queue (FIFO) trên lưới 1..R × 1..C. Các ô càng xa điểm xuất phát S(1,1) càng nâng cao như sóng lan tỏa, đảm bảo chạm đích T theo đường ngắn nhất.',
  problem: 'Cho mê cung lưới 2D gồm các ô trống và tường chắn (#). Từ ô xuất phát S(1, 1), mỗi bước chỉ đi sang 4 ô kề cạnh. Hãy tìm đường đi ít bước nhất tới đích T(R, C).',
  complexity: { time: 'O(R × C)', space: 'O(R × C)', hint: 'Đồ thị không trọng số: lần đầu chạm đích luôn là đường ngắn nhất' },
  code: [
    'queue<pair<int, int>> q;',
    'q.push({1, 1}); dist[1][1] = 0;',
    'while (!q.empty()) {',
    '    int r = q.front().first, c = q.front().second;',
    '    q.pop();',
    '    if (r == R && c == C) break;',
    '    for (int k = 1; k <= 4; k++) {',
    '        int nr = r + dr[k], nc = c + dc[k];',
    '        if (1 <= nr && nr <= R && 1 <= nc && nc <= C && dist[nr][nc] == -1) {',
    '            dist[nr][nc] = dist[r][c] + 1;',
    '            q.push({nr, nc});',
    '        }',
    '    }',
    '}',
  ],
  params: [],
  run: () => {
    const rows = MAZE_TEMPLATE.length
    const cols = MAZE_TEMPLATE[0].length
    const dist = Array.from({ length: rows + 1 }, () => Array(cols + 1).fill(-1))
    const parent: ([number, number] | null)[][] = Array.from({ length: rows + 1 }, () => Array(cols + 1).fill(null))
    const start: [number, number] = [1, 1]
    const goal: [number, number] = [rows, cols]
    const queue: [number, number][] = [start]
    dist[1][1] = 0
    const cellAt = (r: number, c: number) => MAZE_TEMPLATE[r - 1][c - 1]

    let comparisons = 0
    let writes = 1

    const makeGrid = (active?: [number, number], pathSet?: Set<string>): GridView => {
      const qSet = new Set(queue.map(([r, c]) => `${r},${c}`))
      const cells: GridCell[] = []
      for (let r = 1; r <= rows; r++) {
        for (let c = 1; c <= cols; c++) {
          const ch = cellAt(r, c)
          const key = `${r},${c}`
          let state: GridCellState = 'idle'
          let height = 0.25
          let label = ''
          if (ch === '#') {
            state = 'wall'
            height = 1.45
            label = '#'
          } else if (pathSet?.has(key)) {
            state = 'path'
            height = 0.45 + Math.max(0, dist[r][c]) * 0.14
            label = ch === 'S' ? 'S' : ch === 'T' ? `T:${dist[r][c]}` : String(dist[r][c])
          } else if (active && active[0] === r && active[1] === c) {
            state = 'active'
            height = 0.55 + Math.max(0, dist[r][c]) * 0.14
            label = ch === 'S' ? 'S:0' : ch === 'T' ? `T:${dist[r][c]}` : String(dist[r][c])
          } else if (ch === 'T' && dist[r][c] === -1) {
            state = 'goal'
            height = 0.52
            label = 'T'
          } else if (ch === 'S') {
            state = 'start'
            height = 0.45
            label = 'S:0'
          } else if (qSet.has(key)) {
            state = 'queued'
            height = 0.35 + dist[r][c] * 0.14
            label = String(dist[r][c])
          } else if (dist[r][c] >= 0) {
            state = 'visited'
            height = 0.32 + dist[r][c] * 0.14
            label = String(dist[r][c])
          }
          cells.push({ r: r - 1, c: c - 1, label, height, state })
        }
      }
      return {
        rows,
        cols,
        cells,
        queueLabel: 'Queue (FIFO)',
        queueItems: queue.slice(0, 7).map(([r, c]) => `(${r},${c}) d=${dist[r][c]}`),
      }
    }

    const steps: Step[] = [
      {
        line: 1,
        action: 'init',
        headline: 'Đẩy ô xuất phát S(1,1) vào Queue với dist = 0',
        note: `Lưới kích thước ${rows}×${cols} đánh số từ (1,1) đến (${rows},${cols}). Các trụ tối là tường (#).`,
        reason: 'Hàng đợi FIFO đảm bảo ta xử lý xong toàn bộ tầng khoảng cách d rồi mới sang tầng d + 1.',
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { queue: '(1,1)', dist: 0 },
        grid: makeGrid(),
      },
    ]

    const dirs = [
      [0, 1],
      [1, 0],
      [0, -1],
      [-1, 0],
    ]
    let reached = false
    let poppedCount = 0

    while (queue.length > 0) {
      const [r, c] = queue.shift()!
      poppedCount++
      if (r === goal[0] && c === goal[1]) {
        reached = true
        break
      }

      const newlyAdded: string[] = []
      for (const [dr, dc] of dirs) {
        const nr = r + dr
        const nc = c + dc
        comparisons++
        if (nr >= 1 && nr <= rows && nc >= 1 && nc <= cols && cellAt(nr, nc) !== '#' && dist[nr][nc] === -1) {
          dist[nr][nc] = dist[r][c] + 1
          parent[nr][nc] = [r, c]
          queue.push([nr, nc])
          writes++
          newlyAdded.push(`(${nr},${nc})`)
        }
      }

      steps.push({
        line: newlyAdded.length ? 10 : 3,
        action: newlyAdded.length ? 'assign' : 'branch',
        headline: `Lấy (${r},${c}) [d = ${dist[r][c]}] → ${newlyAdded.length ? `Mở rộng ${newlyAdded.join(', ')}` : 'Không còn ô kề mới'}`,
        note: newlyAdded.length
          ? `Gán dist = ${dist[r][c] + 1} cho ${newlyAdded.join(', ')} và đẩy vào cuối Queue.`
          : `Mọi ô kề hợp lệ của (${r},${c}) đều đã được thăm trước đó.`,
        question:
          poppedCount === 2
            ? {
                prompt: 'Vì sao BFS dùng Queue (vào trước ra trước) luôn tìm được đường đi ngắn nhất trên lưới không trọng số?',
                options: [
                  'Vì mọi ô tầng khoảng cách d được xét xong trước khi mở sang tầng d + 1',
                  'Vì BFS luôn ưu tiên đi xuống dưới và sang phải trước',
                ],
                correctIndex: 0,
                explanation: 'Tính chất FIFO của Queue giữ các ô theo thứ tự dist không giảm, nên lần đầu tiên gặp T chắc chắn có dist nhỏ nhất.',
              }
            : undefined,
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { đang_xét: `(${r},${c})`, dist: dist[r][c], kích_thước_queue: queue.length },
        grid: makeGrid([r, c]),
      })
    }

    const pathSet = new Set<string>()
    if (reached) {
      let cur: [number, number] | null = goal
      while (cur) {
        pathSet.add(`${cur[0]},${cur[1]}`)
        cur = parent[cur[0]][cur[1]]
      }
    }

    steps.push({
      line: 5,
      action: 'found',
      headline: `Tìm thấy đường đi ngắn nhất từ S(1,1) đến T(${rows},${cols}): độ dài = ${dist[goal[0]][goal[1]]}!`,
      note: `Truy vết ngược qua mảng parent để tô sáng lộ trình tối ưu gồm ${pathSet.size} ô.`,
      reason: 'Không thể tồn tại đường nào ngắn hơn vì mọi ô có khoảng cách nhỏ hơn đã được duyệt hết.',
      output: `dist = ${dist[goal[0]][goal[1]]}`,
      metrics: { comparisons, swaps: 0, writes, calls: 0 },
      vars: { độ_dài_ngắn_nhất: dist[goal[0]][goal[1]], số_ô_đã_thăm: writes },
      grid: makeGrid(goal, pathSet),
    })

    return steps
  },
}

/* ---------- 3. DFS loang trên lưới 2D ---------- */
const dfsGrid: Algorithm = {
  id: 'dfs-grid',
  title: 'DFS loang trên lưới 2D',
  group: 'Đồ thị & Lưới 2D',
  summary: 'Đi sâu hết một nhánh bằng ngăn xếp Stack (LIFO) trước khi quay lui trên lưới 1..R × 1..C. Đối chiếu trực tiếp với BFS: DFS tìm ra đường đi rất sâu nhưng không đảm bảo ngắn nhất.',
  problem: 'Cho mê cung lưới 2D có tường chắn (#). Xuất phát từ ô S(1, 1), hãy duyệt theo chiều sâu (đi sâu hết một nhánh rồi mới quay lui) để thăm các ô đi tới được và ghi nhận thứ tự thăm.',
  complexity: { time: 'O(R × C)', space: 'O(R × C)', hint: 'Phù hợp đếm thành phần liên thông, kiểm tra chu trình, quay lui' },
  code: [
    'stack<pair<int, int>> st;',
    'st.push({1, 1}); vis[1][1] = true;',
    'while (!st.empty()) {',
    '    int r = st.top().first, c = st.top().second;',
    '    st.pop();',
    '    order[r][c] = ++timer;',
    '    for (int k = 1; k <= 4; k++) {',
    '        int nr = r + dr[k], nc = c + dc[k];',
    '        if (1 <= nr && nr <= R && 1 <= nc && nc <= C && !vis[nr][nc]) {',
    '            vis[nr][nc] = true; st.push({nr, nc});',
    '        }',
    '    }',
    '}',
  ],
  params: [],
  run: () => {
    const rows = MAZE_TEMPLATE.length
    const cols = MAZE_TEMPLATE[0].length
    const vis = Array.from({ length: rows + 1 }, () => Array(cols + 1).fill(false))
    const order = Array.from({ length: rows + 1 }, () => Array(cols + 1).fill(0))
    const stack: [number, number][] = [[1, 1]]
    vis[1][1] = true
    const cellAt = (r: number, c: number) => MAZE_TEMPLATE[r - 1][c - 1]
    let timer = 0
    let comparisons = 0
    let writes = 1

    const makeGrid = (active?: [number, number]): GridView => {
      const sSet = new Set(stack.map(([r, c]) => `${r},${c}`))
      const cells: GridCell[] = []
      for (let r = 1; r <= rows; r++) {
        for (let c = 1; c <= cols; c++) {
          const ch = cellAt(r, c)
          const key = `${r},${c}`
          let state: GridCellState = 'idle'
          let height = 0.25
          let label = ''
          if (ch === '#') {
            state = 'wall'
            height = 1.45
            label = '#'
          } else if (active && active[0] === r && active[1] === c) {
            state = 'active'
            height = 1.05
            label = `#${order[r][c]}`
          } else if (order[r][c] > 0) {
            state = 'visited'
            height = 0.52 + Math.min(0.7, order[r][c] * 0.03)
            label = `#${order[r][c]}`
          } else if (sSet.has(key)) {
            state = 'queued'
            height = 0.42
            label = 'chờ'
          } else if (ch === 'T') {
            state = 'goal'
            height = 0.5
            label = 'T'
          }
          cells.push({ r: r - 1, c: c - 1, label, height, state })
        }
      }
      return {
        rows,
        cols,
        cells,
        queueLabel: 'Stack (LIFO)',
        queueItems: [...stack].reverse().slice(0, 7).map(([r, c]) => `(${r},${c})`),
      }
    }

    const steps: Step[] = [
      {
        line: 1,
        action: 'init',
        headline: 'Đẩy ô bắt đầu (1,1) vào Stack (vào sau ra trước)',
        note: 'Mỗi ô khi rút khỏi đỉnh Stack sẽ được đánh số thứ tự duyệt #1, #2, #3…',
        reason: 'Khác với BFS lan đều ra xung quanh, DFS luôn rút ô mới nhất trên đỉnh Stack nên đi sâu thành từng vệt dài.',
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { timer: 0, stack: '(1,1)' },
        grid: makeGrid(),
      },
    ]

    const dirs = [
      [-1, 0],
      [0, -1],
      [1, 0],
      [0, 1],
    ]

    while (stack.length > 0) {
      const [r, c] = stack.pop()!
      order[r][c] = ++timer
      writes++
      const pushed: string[] = []
      for (const [dr, dc] of dirs) {
        const nr = r + dr
        const nc = c + dc
        comparisons++
        if (nr >= 1 && nr <= rows && nc >= 1 && nc <= cols && cellAt(nr, nc) !== '#' && !vis[nr][nc]) {
          vis[nr][nc] = true
          stack.push([nr, nc])
          writes++
          pushed.push(`(${nr},${nc})`)
        }
      }

      steps.push({
        line: 5,
        action: pushed.length ? 'call' : 'return',
        headline: `Thăm ô #${timer} tại (${r},${c})${pushed.length ? ` → đẩy ${pushed.join(', ')}` : ' → cụt, quay lui!'}`,
        note: pushed.length
          ? `Đẩy các ô kề chưa thăm lên đỉnh Stack để đi sâu tiếp ở bước sau.`
          : `Không còn hướng đi mới từ (${r},${c}), DFS rút đỉnh Stack tiếp theo để quay lui sang nhánh khác.`,
        metrics: { comparisons, swaps: 0, writes, calls: timer },
        vars: { thứ_tự: timer, đang_xét: `(${r},${c})`, kích_thước_stack: stack.length },
        grid: makeGrid([r, c]),
      })
    }

    steps.push({
      line: 12,
      action: 'done',
      headline: `DFS loang xong toàn bộ miền liên thông gồm ${timer} ô!`,
      note: 'Toàn bộ các ô thông với S(1,1) đã được đánh số thứ tự duyệt.',
      metrics: { comparisons, swaps: 0, writes, calls: timer },
      vars: { tổng_ô_liên_thông: timer },
      grid: makeGrid(),
    })
    return steps
  },
}

/* ---------- 4. Dijkstra (Weighted Shortest Path) ---------- */
const dijkstraAlgo: Algorithm = {
  id: 'dijkstra',
  title: 'Dijkstra (Đường đi ngắn nhất có trọng số)',
  group: 'Đồ thị & Lưới 2D',
  summary: 'Luôn chọn đỉnh u chưa cố định có khoảng cách nhỏ nhất từ Priority Queue rồi thử cập nhật (relax) mọi cạnh kề (u → v): nếu d[u] + w < d[v] thì giảm d[v].',
  problem: 'Cho đồ thị vô hướng có trọng số cạnh dương gồm 6 đỉnh (đánh số 1..6). Hãy tìm độ dài đường đi ngắn nhất từ đỉnh nguồn 1 đến mọi đỉnh còn lại (đặc biệt tới đích 6).',
  complexity: { time: 'O((V + E) log V)', space: 'O(V + E)', hint: 'Yêu cầu mọi trọng số cạnh không âm (w ≥ 0)' },
  code: [
    'for (int i = 1; i <= n; i++) dist[i] = INF;',
    'dist[1] = 0; pq.push({0, 1});',
    'while (!pq.empty()) {',
    '    int d = pq.top().first, u = pq.top().second;',
    '    pq.pop();',
    '    if (d > dist[u]) continue;',
    '    for (auto e : adj[u]) {',
    '        int v = e.first, w = e.second;',
    '        if (dist[u] + w < dist[v]) {',
    '            dist[v] = dist[u] + w;',
    '            pq.push({dist[v], v});',
    '        }',
    '    }',
    '}',
  ],
  params: [],
  run: () => {
    const nodeCoords: { id: string; x: number; y: number }[] = [
      { id: '1', x: -4.2, y: 0.4 },
      { id: '2', x: -1.4, y: 2.3 },
      { id: '3', x: -1.4, y: -1.6 },
      { id: '4', x: 1.6, y: 2.1 },
      { id: '5', x: 1.6, y: -1.6 },
      { id: '6', x: 4.3, y: 0.3 },
    ]
    const rawEdges: [string, string, number][] = [
      ['1', '2', 4],
      ['1', '3', 2],
      ['3', '2', 1],
      ['2', '4', 5],
      ['3', '5', 8],
      ['3', '4', 7],
      ['4', '5', 2],
      ['4', '6', 6],
      ['5', '6', 3],
    ]
    const adj = new Map<string, { to: string; w: number }[]>()
    nodeCoords.forEach((n) => adj.set(n.id, []))
    rawEdges.forEach(([u, v, w]) => {
      adj.get(u)!.push({ to: v, w })
      adj.get(v)!.push({ to: u, w })
    })

    const INF = 1e9
    const dist: Record<string, number> = {}
    const parent: Record<string, string | null> = {}
    nodeCoords.forEach((n) => {
      dist[n.id] = INF
      parent[n.id] = null
    })
    dist['1'] = 0
    const settled = new Set<string>()
    const pq: { d: number; u: string }[] = [{ d: 0, u: '1' }]
    let comparisons = 0
    let writes = 1

    const makeGraph = (opts?: {
      active?: string
      inspectEdge?: [string, string]
      relaxed?: boolean
      flow?: GraphView['flow']
    }): GraphView => {
      const nodes: GraphNode[] = nodeCoords.map((nc) => ({
        id: nc.id,
        label: nc.id,
        x: nc.x,
        y: nc.y,
        dist: dist[nc.id] >= INF ? '∞' : String(dist[nc.id]),
        state:
          opts?.active === nc.id
            ? 'active'
            : settled.has(nc.id)
              ? 'settled'
              : dist[nc.id] < INF
                ? 'frontier'
                : 'idle',
      }))
      const edges: GraphEdge[] = rawEdges.map(([u, v, w]) => {
        const isInspected =
          opts?.inspectEdge &&
          ((opts.inspectEdge[0] === u && opts.inspectEdge[1] === v) ||
            (opts.inspectEdge[0] === v && opts.inspectEdge[1] === u))
        const isTree = parent[v] === u || parent[u] === v
        return {
          from: u,
          to: v,
          weight: w,
          state: isInspected ? (opts?.relaxed ? 'relaxed' : 'inspect') : isTree ? 'tree' : 'idle',
        }
      })
      const sortedPq = [...pq].sort((a, b) => a.d - b.d)
      return {
        nodes,
        edges,
        flow: opts?.flow,
        pqLabel: 'Priority Queue (min d)',
        pqItems: sortedPq.slice(0, 6).map((item) => `đỉnh ${item.u}: d=${item.d}`),
      }
    }

    const steps: Step[] = [
      {
        line: 1,
        action: 'init',
        headline: 'Khởi tạo nguồn 1 có dist[1] = 0, các đỉnh khác = ∞',
        note: 'Đẩy cặp (0, đỉnh 1) vào Priority Queue. Dijkstra luôn cố định đỉnh có khoảng cách nhỏ nhất hiện tại.',
        reason: 'Vì mọi cạnh có trọng số ≥ 0, khi lấy ra đỉnh u nhỏ nhất từ PQ thì không có đường vòng nào có thể làm dist[u] nhỏ hơn nữa.',
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { nguồn: 1, 'dist[1]': 0 },
        graph: makeGraph(),
      },
    ]

    while (pq.length > 0) {
      pq.sort((a, b) => a.d - b.d)
      const { d, u } = pq.shift()!
      comparisons++
      if (d > dist[u]) continue
      settled.add(u)

      steps.push({
        line: 3,
        action: 'found',
        headline: `Cố định đỉnh ${u} với khoảng cách tối ưu dist[${u}] = ${d}`,
        note: `Lấy đỉnh ${u} nhỏ nhất từ Priority Queue. Bắt đầu xét các cạnh xuất phát từ ${u} để cập nhật (relax).`,
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { u, [`dist[${u}]`]: d, đã_chốt: settled.size },
        graph: makeGraph({ active: u }),
      })

      for (const { to: v, w } of adj.get(u)!) {
        if (settled.has(v)) continue
        const cand = dist[u] + w
        const oldV = dist[v]
        const better = cand < oldV
        comparisons++
        const oldText = oldV >= INF ? '∞' : String(oldV)

        steps.push({
          line: 8,
          action: better ? 'assign' : 'compare',
          headline: better
            ? `Relax cạnh (${u} → ${v}, w=${w}): giảm dist[${v}] từ ${oldText} → ${cand}`
            : `Thử cạnh (${u} → ${v}, w=${w}): ${cand} ≥ ${oldText} → giữ nguyên`,
          note: better
            ? `Đi qua đỉnh ${u} tới ${v} chỉ tốn ${dist[u]} + ${w} = ${cand}, tốt hơn mức cũ (${oldText}).`
            : `Đi qua ${u} tốn ${cand}, không tốt hơn đường hiện có (${oldText}).`,
          expr: { raw: 'dist[u] + w < dist[v]', evaluated: `${dist[u]} + ${w} (${cand}) < ${oldText}`, result: better },
          delta: better ? [{ name: `dist[${v}]`, before: oldText, after: String(cand) }] : undefined,
          question:
            u === '3' && v === '2'
              ? {
                  prompt: `Đỉnh 2 đang có dist[2] = ${oldText}. Đi vòng 1 → 3 → 2 tốn ${dist[u]} + ${w} = ${cand}. Dijkstra có cập nhật dist[2] không?`,
                  options: [`Có — cập nhật dist[2] = ${cand} và đẩy lại vào PQ`, 'Không — vì đỉnh 2 đã được nhìn thấy trước đó'],
                  correctIndex: 0,
                  explanation: `Đỉnh 2 chưa bị chốt khỏi PQ và ${cand} < ${oldText}, nên đường 1 → 3 → 2 ngắn hơn đường thẳng 1 → 2 (trọng số 4)!`,
                }
              : undefined,
          metrics: { comparisons, swaps: 0, writes: better ? ++writes : writes, calls: 0 },
          vars: { u, v, w, [`dist[${v}]`]: better ? cand : oldText },
          graph: makeGraph({
            active: u,
            inspectEdge: [u, v],
            relaxed: better,
            flow: { from: u, to: v, label: better ? `${cand} < ${oldText} ✓` : `${cand} ≥ ${oldText}`, good: better },
          }),
        })

        if (better) {
          dist[v] = cand
          parent[v] = u
          pq.push({ d: cand, u: v })
        }
      }
    }

    steps.push({
      line: 13,
      action: 'done',
      headline: 'Hoàn tất Dijkstra! Đã tìm đường ngắn nhất từ đỉnh 1 tới mọi đỉnh',
      note: `Khoảng cách tối ưu: ${nodeCoords.map((n) => `d[${n.id}]=${dist[n.id]}`).join(', ')}. Các cạnh xanh tạo thành cây đường đi ngắn nhất.`,
      output: nodeCoords.map((n) => `${n.id}:${dist[n.id]}`).join('  '),
      metrics: { comparisons, swaps: 0, writes, calls: 0 },
      vars: Object.fromEntries(nodeCoords.map((n) => [`d[${n.id}]`, dist[n.id]])),
      graph: makeGraph(),
    })

    return steps
  },
}

export const batchBAlgorithms: Algorithm[] = [
  sieveEratosthenes,
  bfsGrid,
  dfsGrid,
  dijkstraAlgo,
]
