import {
  parseList,
  parseNum,
  type Algorithm,
  type ArrayView,
  type CallNode,
  type GridCell,
  type GridCellState,
  type GridView,
  type Step,
  type TableDependency,
  type TableView,
} from './types'

/* ============================================================================
 * BATCH D — Quay lui (N-Queens, Hoán vị), Mảng hiệu, Edit Distance, LIS O(n log n)
 * ============================================================================ */

/* ---------- 1. N-Quân hậu (N-Queens — Quay lui trên lưới 3D) ---------- */
const nQueensAlgo: Algorithm = {
  id: 'n-queens',
  title: 'Bài toán N-Quân hậu (N-Queens)',
  group: 'Đệ quy & Quay lui',
  summary:
    'Đặt lần lượt từng quân hậu trên mỗi hàng r = 1..n sao cho không có 2 quân hậu nào chung cột hay chung 2 đường chéo. Khi gặp bế tắc ở hàng hiện tại, thuật toán gỡ quân hậu vừa đặt và quay lui (backtrack) về hàng trước.',
  problem:
    'Cho bàn cờ kích thước n × n. Hãy đặt n quân hậu lên bàn cờ sao cho không có hai quân hậu nào ăn nhau (không cùng hàng, cùng cột, hoặc cùng đường chéo). Tìm một cách xếp hợp lệ đầu tiên.',
  complexity: {
    time: 'O(n!) (cắt nhánh sớm)',
    space: 'O(n)',
    hint: 'Dùng 3 mảng đánh dấu col[c], diag1[r - c + n], diag2[r + c] để kiểm tra an toàn trong O(1)',
  },
  code: [
    'bool solve(int r) {',
    '    if (r > n) return true; // Đặt đủ n quân hậu',
    '    for (int c = 1; c <= n; c++) {',
    '        if (col[c] || diag1[r - c + n] || diag2[r + c]) continue;',
    '        pos[r] = c; col[c] = diag1[r - c + n] = diag2[r + c] = true;',
    '        if (solve(r + 1)) return true;',
    '        col[c] = diag1[r - c + n] = diag2[r + c] = false; // Quay lui',
    '    }',
    '    return false;',
    '}',
  ],
  params: [
    {
      key: 'n',
      label: 'Kích thước bàn cờ n',
      kind: 'select',
      value: '4',
      options: [
        { value: '4', label: 'n = 4 (Bàn cờ 4×4 — thấy rõ quay lui)', shortLabel: '4×4' },
        { value: '5', label: 'n = 5 (Bàn cờ 5×5)', shortLabel: '5×5' },
      ],
    },
  ],
  run: (p) => {
    const n = parseNum(p.n, 4, 4, 5)
    const pos = Array(n + 1).fill(0)
    const col = Array(n + 1).fill(false)
    const diag1 = Array(2 * n + 2).fill(false) // r - c + n
    const diag2 = Array(2 * n + 2).fill(false) // r + c

    let comparisons = 0
    let writes = 0
    let calls = 0
    let backtracks = 0
    let askedConflict = false
    let askedBacktrack = false
    const steps: Step[] = []

    const isThreatened = (r: number, c: number) => col[c] || diag1[r - c + n] || diag2[r + c]

    const makeGrid = (opts?: {
      tryCell?: [number, number]
      conflict?: boolean
      removed?: [number, number]
      solved?: boolean
    }): GridView => {
      const cells: GridCell[] = []
      const placedList: string[] = []
      for (let r = 1; r <= n; r++) {
        if (pos[r] > 0) placedList.push(`Hàng ${r} → Cột ${pos[r]}`)
      }
      for (let r = 1; r <= n; r++) {
        for (let c = 1; c <= n; c++) {
          const isQueen = pos[r] === c
          const isTry = opts?.tryCell && opts.tryCell[0] === r && opts.tryCell[1] === c
          const isRemoved = opts?.removed && opts.removed[0] === r && opts.removed[1] === c
          let state: GridCellState = 'idle'
          let height = (r + c) % 2 === 0 ? 0.28 : 0.2
          let label = ''
          let subLabel: string | undefined

          if (isQueen) {
            state = opts?.solved ? 'path' : 'visited'
            height = opts?.solved ? 1.55 : 1.25
            label = 'Q'
            subLabel = `(${r},${c})`
          } else if (isTry) {
            state = opts?.conflict ? 'marked' : 'active'
            height = opts?.conflict ? 0.95 : 1.15
            label = opts?.conflict ? '✕' : 'Q?'
            subLabel = `(${r},${c})`
          } else if (isRemoved) {
            state = 'marked'
            height = 0.65
            label = '↩'
            subLabel = 'gỡ'
          } else if (!opts?.solved && isThreatened(r, c)) {
            state = 'composite'
            height = 0.16
            label = '·'
          }

          cells.push({ r: r - 1, c: c - 1, label, subLabel, height, state })
        }
      }
      return {
        rows: n,
        cols: n,
        cells,
        title: `Bàn cờ N-Quân hậu (${n}×${n})`,
        queueLabel: 'Hậu đã đặt (Stack)',
        queueItems: placedList,
      }
    }

    steps.push({
      line: 0,
      action: 'init',
      headline: `Bắt đầu giải N-Quân hậu cho bàn cờ ${n}×${n}`,
      note: 'Đặt từng quân hậu từ hàng 1 đến hàng n. Các ô tối màu là vùng đang bị hậu phía trên khống chế (cùng cột hoặc chéo).',
      reason: 'Vì mỗi hàng chứa đúng 1 quân hậu nên ta chỉ cần thử chọn cột c ∈ [1..n] cho từng hàng r.',
      metrics: { comparisons, swaps: 0, writes, calls },
      vars: { n, 'số_quay_lui': backtracks },
      grid: makeGrid(),
    })

    const solve = (r: number): boolean => {
      calls++
      if (r > n) {
        steps.push({
          line: 1,
          action: 'found',
          headline: `Tìm thấy cách xếp hợp lệ cho cả ${n} quân hậu!`,
          note: `Các vị trí (hàng, cột): ${Array.from({ length: n }, (_, i) => `(${i + 1},${pos[i + 1]})`).join(', ')}.`,
          output: Array.from({ length: n }, (_, i) => `(${i + 1},${pos[i + 1]})`).join(' '),
          metrics: { comparisons, swaps: 0, writes, calls },
          vars: { n, 'số_quay_lui': backtracks, lời_giải: pos.slice(1).join(' ') },
          grid: makeGrid({ solved: true }),
        })
        return true
      }

      for (let c = 1; c <= n; c++) {
        comparisons++
        const d1 = r - c + n
        const d2 = r + c
        const conflictCol = col[c]
        const conflictD1 = diag1[d1]
        const conflictD2 = diag2[d2]
        const conflict = conflictCol || conflictD1 || conflictD2

        if (conflict) {
          const why = [
            conflictCol ? `cột ${c}` : '',
            conflictD1 ? `chéo chính (r-c=${r - c})` : '',
            conflictD2 ? `chéo phụ (r+c=${r + c})` : '',
          ]
            .filter(Boolean)
            .join(', ')
          // Keep trace crisp: record conflicts on rows <= 3 or first few conflicts
          if (n === 4 || steps.length < 44) {
            steps.push({
              line: 3,
              action: 'compare',
              headline: `Ô (${r}, ${c}) bị ăn — trùng ${why}`,
              note: `Bỏ qua cột ${c} ở hàng ${r} mà không cần đi sâu thêm (cắt nhánh ngay lập tức).`,
              expr: { raw: 'col[c] || diag1 || diag2', evaluated: `trùng ${why}`, result: true },
              question:
                !askedConflict && r === 2 && c === 2
                  ? ((askedConflict = true),
                    {
                      prompt: `Hậu hàng 1 đang ở (1, 1). Tại sao ô (2, 2) bị loại ngay ở bước kiểm tra O(1)?`,
                      options: [
                        'Vì cùng đường chéo chính (r - c = 1 - 1 = 2 - 2 = 0)',
                        'Vì cùng cột 2',
                        'Vì cùng đường chéo phụ (r + c = 4)',
                      ],
                      correctIndex: 0,
                      explanation: 'Mọi ô nằm trên cùng đường chéo chính đều có chung hiệu r - c.',
                    })
                  : undefined,
              metrics: { comparisons, swaps: 0, writes, calls },
              vars: { hàng: r, cột: c, trạng_thái: 'bị ăn', 'số_quay_lui': backtracks },
              grid: makeGrid({ tryCell: [r, c], conflict: true }),
            })
          }
          continue
        }

        // Place queen
        pos[r] = c
        col[c] = true
        diag1[d1] = true
        diag2[d2] = true
        writes++
        steps.push({
          line: 4,
          action: 'assign',
          headline: `Đặt quân hậu tại (${r}, ${c}) → gọi đệ quy hàng ${r + 1}`,
          note: `Ô (${r}, ${c}) an toàn! Đánh dấu cột ${c}, chéo chính r-c=${r - c}, chéo phụ r+c=${r + c} rồi sang hàng ${r + 1}.`,
          delta: [{ name: `pos[${r}]`, before: '0', after: String(c) }],
          metrics: { comparisons, swaps: 0, writes, calls },
          vars: { hàng: r, cột: c, 'đã_đặt': r, 'số_quay_lui': backtracks },
          grid: makeGrid(),
        })

        if (solve(r + 1)) return true

        // Backtrack
        pos[r] = 0
        col[c] = false
        diag1[d1] = false
        diag2[d2] = false
        backtracks++
        writes++
        steps.push({
          line: 6,
          action: 'return',
          headline: `Quay lui (Backtrack): gỡ hậu khỏi (${r}, ${c})`,
          note: `Hàng ${r + 1} không còn cột nào an toàn. Khôi phục đánh dấu cột ${c} và 2 đường chéo để thử cột tiếp theo ở hàng ${r}.`,
          reason: 'Bản chất của Quay lui: khi nhánh con đi vào ngõ cụt, trả nguyên vẹn trạng thái đánh dấu rồi thử lựa chọn kế tiếp.',
          delta: [{ name: `pos[${r}]`, before: String(c), after: '0' }],
          question:
            !askedBacktrack && backtracks === 1
              ? ((askedBacktrack = true),
                {
                  prompt: `Khi hàng ${r + 1} không tìm được vị trí hợp lệ nào, thuật toán sẽ làm gì tiếp theo?`,
                  options: [
                    `Gỡ quân hậu ở (${r}, ${c}), bỏ đánh dấu cột/chéo và thử cột kế tiếp ở hàng ${r}`,
                    'Dừng toàn bộ chương trình và kết luận vô nghiệm',
                    'Xóa toàn bộ bàn cờ rồi thử lại ngẫu nhiên',
                  ],
                  correctIndex: 0,
                  explanation: 'Quay lui hoàn tác bước đi gần nhất (undo) rồi tiếp tục vòng for thử nhánh tiếp theo.',
                })
              : undefined,
          metrics: { comparisons, swaps: 0, writes, calls },
          vars: { hàng: r, cột_vừa_gỡ: c, 'số_quay_lui': backtracks },
          grid: makeGrid({ removed: [r, c] }),
        })
      }

      return false
    }

    solve(1)
    return steps
  },
}

/* ---------- 2. Quay lui sinh Hoán vị (Backtracking Permutations) ---------- */
function buildPermTree(n: number): CallNode[] {
  const nodes: CallNode[] = []
  let leaf = 0
  const used = Array(n + 1).fill(false)

  const rec = (depth: number, id: string, label: string, parent?: string): number => {
    const idx = nodes.length
    nodes.push({ id, label, parent, x: 0, y: -depth * 2.15 })
    if (depth === n) {
      const x = leaf++ * 1.95
      nodes[idx].x = x
      return x
    }
    const childXs: number[] = []
    for (let v = 1; v <= n; v++) {
      if (used[v]) continue
      used[v] = true
      childXs.push(rec(depth + 1, `${id}_${v}`, `x[${depth + 1}]=${v}`, id))
      used[v] = false
    }
    const x = (childXs[0] + childXs[childXs.length - 1]) / 2
    nodes[idx].x = x
    return x
  }

  rec(0, 'r', 'try(1)')
  return nodes
}

const backtrackPermAlgo: Algorithm = {
  id: 'backtrack-perm',
  title: 'Quay lui sinh Hoán vị (Backtracking)',
  group: 'Đệ quy & Quay lui',
  summary:
    'Xây dựng từng vị trí x[1..n] bằng cách thử mọi giá trị v chưa dùng (used[v] == 0). Quan sát đồng thời mảng x[], mảng đánh dấu used[] và cây trạng thái quay lui 3D.',
  problem:
    'Cho số nguyên dương n. Hãy liệt kê tất cả n! hoán vị của tập {1, 2, ..., n} theo thứ tự từ điển bằng kỹ thuật Quay lui.',
  complexity: {
    time: 'O(n × n!)',
    space: 'O(n) Stack',
    hint: 'Mỗi nhánh xuống chọn 1 giá trị mới (used[v] = 1); khi quay về phải khôi phục used[v] = 0',
  },
  code: [
    'void Try(int i) {',
    '    if (i > n) { print(x); return; }',
    '    for (int v = 1; v <= n; v++) {',
    '        if (used[v]) continue;',
    '        x[i] = v; used[v] = 1;',
    '        Try(i + 1);',
    '        used[v] = 0; // Quay lui',
    '    }',
    '}',
  ],
  params: [
    {
      key: 'n',
      label: 'Số phần tử n',
      kind: 'select',
      value: '3',
      options: [
        { value: '2', label: 'n = 2 (2! = 2 hoán vị — ngắn gọn)', shortLabel: 'n=2' },
        { value: '3', label: 'n = 3 (3! = 6 hoán vị — chuẩn giáo trình)', shortLabel: 'n=3' },
      ],
    },
  ],
  callTree: (p) => buildPermTree(parseNum(p.n, 3, 2, 3)),
  run: (p) => {
    const n = parseNum(p.n, 3, 2, 3)
    const x = Array(n + 1).fill(0)
    const used = Array(n + 1).fill(0)
    const entered: string[] = ['r']
    const stack: string[] = ['Try(1)']
    const done: Record<string, number | string> = {}
    const perms: string[] = []
    let comparisons = 0
    let writes = 0
    let calls = 1
    let maxStackDepth = 1
    let askedBacktrack = false

    const makeArrays = (activePos?: number, activeVal?: number, foundAll?: boolean): { name: string; view: ArrayView }[] => [
      {
        name: 'x[1..n] (hoán vị đang xây)',
        view: {
          values: x.slice(1),
          indexBase: 1,
          pointers: activePos ? [{ name: 'i', index: activePos, tone: 'c' }] : [],
          found: foundAll ? Array.from({ length: n }, (_, k) => k + 1) : undefined,
        },
      },
      {
        name: 'used[1..n] (0: chưa dùng, 1: đã dùng)',
        view: {
          values: used.slice(1),
          indexBase: 1,
          pointers: activeVal ? [{ name: 'v', index: activeVal, tone: 'a' }] : [],
          done: Array.from({ length: n }, (_, k) => k + 1).filter((v) => used[v] === 1),
        },
      },
    ]

    const steps: Step[] = [
      {
        line: 0,
        action: 'init',
        headline: `Khởi chạy Try(1) để sinh ${n === 2 ? 2 : 6} hoán vị của {1..${n}}`,
        note: 'Hàng trên là mảng hoán vị x[] đang điền và mảng đánh dấu used[]; bên dưới là cây quay lui 3D.',
        metrics: { comparisons, swaps: 0, writes, calls, maxStackDepth },
        vars: { n, i: 1, đã_sinh: 0 },
        arrays: makeArrays(1),
        calls: { active: 'r', entered: [...entered], stack: [...stack], done: { ...done } },
      },
    ]

    const rec = (i: number, nodeId: string) => {
      if (i > n) {
        const permStr = `[${x.slice(1).join(',')}]`
        perms.push(permStr)
        done[nodeId] = permStr
        steps.push({
          line: 1,
          action: 'found',
          headline: `Hoàn thành hoán vị #${perms.length}: ${permStr}`,
          note: `Đã điền đủ ${n} vị trí x[1..${n}]. In kết quả ${permStr} rồi quay về nhánh cha.`,
          output: perms.join(', '),
          metrics: { comparisons, swaps: 0, writes, calls, maxStackDepth },
          vars: { i, hoán_vị: permStr, đã_sinh: perms.length },
          arrays: makeArrays(undefined, undefined, true),
          calls: { active: nodeId, entered: [...entered], stack: [...stack], done: { ...done } },
        })
        return
      }

      for (let v = 1; v <= n; v++) {
        comparisons++
        if (used[v]) continue
        const childId = `${nodeId}_${v}`
        x[i] = v
        used[v] = 1
        writes += 2
        entered.push(childId)
        calls++
        const label = `x[${i}]=${v}`
        stack.push(`Try(${i + 1}) [${label}]`)
        if (stack.length > maxStackDepth) maxStackDepth = stack.length

        steps.push({
          line: 4,
          action: 'call',
          headline: `Chọn x[${i}] = ${v}, đánh dấu used[${v}] = 1 → gọi Try(${i + 1})`,
          note: `Giá trị ${v} chưa dùng nên gán vào x[${i}] và đi sâu xuống nhánh con.`,
          delta: [
            { name: `x[${i}]`, before: '0', after: String(v) },
            { name: `used[${v}]`, before: '0', after: '1' },
          ],
          metrics: { comparisons, swaps: 0, writes, calls, maxStackDepth },
          vars: { i, v, x: `[${x.slice(1).join(',')}]`, đã_sinh: perms.length },
          arrays: makeArrays(i, v),
          calls: {
            active: childId,
            entered: [...entered],
            stack: [...stack],
            done: { ...done },
            flow: { from: nodeId, to: childId, kind: 'call', label },
          },
        })

        rec(i + 1, childId)

        // Backtrack
        stack.pop()
        used[v] = 0
        x[i] = 0
        writes += 2
        if (!(childId in done)) done[childId] = '✓'

        steps.push({
          line: 6,
          action: 'return',
          headline: `Quay lui từ x[${i}] = ${v}: trả used[${v}] = 0`,
          note: `Đã duyệt xong mọi hoán vị bắt đầu từ nhánh x[${i}] = ${v}. Giải phóng số ${v} để các nhánh sau có thể dùng lại.`,
          reason: 'Nếu quên dòng used[v] = 0, số v sẽ bị khóa vĩnh viễn và các nhánh tiếp theo bị thiếu hoán vị!',
          delta: [{ name: `used[${v}]`, before: '1', after: '0' }],
          question:
            !askedBacktrack && i === n
              ? ((askedBacktrack = true),
                {
                  prompt: `Sau khi in xong hoán vị đầu tiên và quay về dòng 7, tại sao phải gán lại used[${v}] = 0?`,
                  options: [
                    `Để giải phóng giá trị ${v}, cho phép các nhánh hoán vị khác sử dụng lại ${v}`,
                    'Để xóa kết quả vừa in',
                    'Để kết thúc vòng lặp for ngay lập tức',
                  ],
                  correctIndex: 0,
                  explanation: 'Mảng used[] dùng chung cho toàn bộ cây đệ quy nên bắt buộc phải hoàn tác trạng thái khi quay lui.',
                })
              : undefined,
          metrics: { comparisons, swaps: 0, writes, calls, maxStackDepth },
          vars: { i, trả_về: v, đã_sinh: perms.length },
          arrays: makeArrays(i, v),
          calls: {
            active: nodeId,
            entered: [...entered],
            stack: [...stack],
            done: { ...done },
            flow: { from: childId, to: nodeId, kind: 'return', label: `used[${v}]=0` },
          },
        })
      }
    }

    rec(1, 'r')
    done['r'] = `${perms.length} HV`
    steps.push({
      line: 8,
      action: 'done',
      headline: `Hoàn tất! Đã sinh đủ ${perms.length} hoán vị`,
      note: `Tất cả ${n}! = ${perms.length} hoán vị theo thứ tự từ điển: ${perms.join(', ')}.`,
      output: perms.join('  '),
      metrics: { comparisons, swaps: 0, writes, calls, maxStackDepth },
      vars: { n, tổng_hoán_vị: perms.length },
      arrays: makeArrays(),
      calls: { active: 'r', entered: [...entered], stack: [], done: { ...done } },
    })

    return steps
  },
}

/* ---------- 3. Mảng hiệu (Difference Array — Cập nhật đoạn O(1)) ---------- */
const differenceArrayAlgo: Algorithm = {
  id: 'difference-array',
  title: 'Mảng hiệu (Difference Array — Cập nhật đoạn O(1))',
  group: 'Tìm kiếm & Mảng',
  summary:
    'Kỹ thuật nghịch đảo của Prefix Sum: để cộng thêm v vào mọi phần tử trên đoạn [l, r], chỉ cần sửa 2 ô diff[l] += v và diff[r + 1] -= v trong O(1), cuối cùng cộng dồn một lượt để thu mảng kết quả.',
  problem:
    'Cho mảng a[1..n] ban đầu và Q thao tác cập nhật đoạn: cộng thêm giá trị v vào mọi phần tử a[l..r]. Hãy tính mảng sau tất cả Q thao tác trong O(Q + n) thay vì O(Q × n).',
  complexity: {
    time: 'O(1) / cập nhật, O(n) khôi phục',
    space: 'O(n)',
    hint: 'Mảng hiệu là "đạo hàm rời rạc", còn cộng dồn là "tích phân" khôi phục lại mảng gốc',
  },
  code: [
    '// Khởi tạo mảng hiệu diff[1..n+1] = 0',
    'for (auto [l, r, v] : queries) {',
    '    diff[l] += v;',
    '    if (r + 1 <= n) diff[r + 1] -= v;',
    '}',
    'int cur = 0;',
    'for (int i = 1; i <= n; i++) {',
    '    cur += diff[i];',
    '    res[i] = a[i] + cur;',
    '}',
  ],
  params: [
    { key: 'arr', label: 'Mảng gốc a[1..n]', kind: 'list', value: '2 4 1 5 3 2 6', hint: '6–10 số' },
  ],
  run: (p) => {
    const raw = parseList(p.arr, [2, 4, 1, 5, 3, 2, 6], 10)
    const n = raw.length
    const diff = Array(n + 2).fill(0)
    const res = [...raw]

    // 3 classic overlapping range updates adapted to array length n (clamped to 1 <= l <= r <= n)
    const rawQueries: [number, number, number][] = [
      [2, 5, 3],
      [1, 3, 2],
      [4, 6, -1],
    ]
    const queries: [number, number, number][] = rawQueries.map(([l, r, v]) => {
      const cl = Math.max(1, Math.min(n, l))
      const cr = Math.max(cl, Math.min(n, r))
      return [cl, cr, v]
    })

    let writes = 0
    const steps: Step[] = []

    const makeArrays = (opts?: {
      diffPtrs?: { name: string; index: number; tone: 'a' | 'b' | 'c' }[]
      diffRange?: [number, number]
      resPtr?: number
      resDone?: number[]
      resFound?: number[]
    }): { name: string; view: ArrayView }[] => [
      {
        name: 'diff[1..n] (mảng hiệu đánh dấu biên)',
        view: {
          values: diff.slice(1, n + 1),
          indexBase: 1,
          pointers: opts?.diffPtrs ?? [],
          range: opts?.diffRange,
        },
      },
      {
        name: 'res[1..n] (mảng kết quả = a[i] + Σdiff)',
        view: {
          values: [...res],
          indexBase: 1,
          pointers: opts?.resPtr ? [{ name: 'i', index: opts.resPtr, tone: 'c' }] : [],
          range: opts?.diffRange,
          done: opts?.resDone,
          found: opts?.resFound,
        },
      },
    ]

    steps.push({
      line: 0,
      action: 'init',
      headline: `Khởi tạo diff[1..${n}] = 0, chuẩn bị xử lý ${queries.length} cập nhật đoạn`,
      note: `Các truy vấn: ${queries.map(([l, r, v]) => `[${l}..${r}] ${v >= 0 ? `+${v}` : v}`).join(' ; ')}.`,
      reason: 'Thay vì lặp từng phần tử từ l đến r, ta chỉ đánh dấu điểm bắt đầu cộng (+v tại l) và điểm triệt tiêu (-v tại r+1).',
      metrics: { comparisons: 0, swaps: 0, writes, calls: 0 },
      vars: { n, truy_vấn: queries.length },
      arrays: makeArrays(),
    })

    queries.forEach(([l, r, v], qi) => {
      const signV = v >= 0 ? `+${v}` : String(v)
      const oldL = diff[l]
      diff[l] += v
      writes++
      steps.push({
        line: 2,
        action: 'assign',
        headline: `Truy vấn #${qi + 1}: đoạn [${l}..${r}] ${signV} → diff[${l}] += ${v}`,
        note: `Đánh dấu đầu đoạn l = ${l}: mọi vị trí từ ${l} trở đi sẽ nhận thêm ${signV} khi cộng dồn.`,
        expr: { raw: 'diff[l] += v', evaluated: `diff[${l}] = ${oldL} + (${v}) = ${diff[l]}`, result: String(diff[l]) },
        delta: [{ name: `diff[${l}]`, before: String(oldL), after: String(diff[l]) }],
        question:
          qi === 0 && r + 1 <= n
            ? {
                prompt: `Để hiệu ứng +${v} chỉ tác dụng đến hết vị trí r = ${r} (không lan sang vị trí ${r + 1}), ta cần sửa ô nào của diff[]?`,
                options: [
                  `Trừ ${v} tại diff[${r + 1}] (tức diff[r + 1] -= ${v})`,
                  `Trừ ${v} tại diff[${r}] (tức diff[r] -= ${v})`,
                  `Cộng ${v} vào tất cả các ô từ ${l} đến ${r}`,
                ],
                correctIndex: 0,
                explanation: `Vị trí r = ${r} vẫn nằm trong đoạn nên phải giữ +${v}; sang r + 1 = ${r + 1} mới trừ ${v} để triệt tiêu!`,
              }
            : undefined,
        metrics: { comparisons: 0, swaps: 0, writes, calls: 0 },
        vars: { truy_vấn: `#${qi + 1}`, đoạn: `[${l}..${r}]`, v, [`diff[${l}]`]: diff[l] },
        arrays: makeArrays({
          diffPtrs: [{ name: 'l', index: l, tone: 'a' }],
          diffRange: [l, r],
        }),
      })

      if (r + 1 <= n) {
        const oldR1 = diff[r + 1]
        diff[r + 1] -= v
        writes++
        steps.push({
          line: 3,
          action: 'assign',
          headline: `Triệt tiêu sau cuối đoạn r = ${r} → diff[${r + 1}] -= ${v}`,
          note: `Cập nhật diff[${r + 1}] = ${diff[r + 1]} để hiệu ứng ${signV} dừng đúng sau vị trí ${r}. Chỉ tốn O(1) cho cả đoạn!`,
          expr: { raw: 'diff[r+1] -= v', evaluated: `diff[${r + 1}] = ${oldR1} - (${v}) = ${diff[r + 1]}`, result: String(diff[r + 1]) },
          delta: [{ name: `diff[${r + 1}]`, before: String(oldR1), after: String(diff[r + 1]) }],
          metrics: { comparisons: 0, swaps: 0, writes, calls: 0 },
          vars: { truy_vấn: `#${qi + 1}`, đoạn: `[${l}..${r}]`, [`diff[${r + 1}]`]: diff[r + 1] },
          arrays: makeArrays({
            diffPtrs: [
              { name: 'l', index: l, tone: 'a' },
              { name: 'r+1', index: r + 1, tone: 'b' },
            ],
            diffRange: [l, r],
          }),
        })
      }
    })

    // Prefix sum reconstruction
    let cur = 0
    const doneIndices: number[] = []
    for (let i = 1; i <= n; i++) {
      const prevCur = cur
      cur += diff[i]
      const oldVal = res[i - 1]
      res[i - 1] = raw[i - 1] + cur
      writes++
      doneIndices.push(i)
      steps.push({
        line: 8,
        action: 'assign',
        headline: `Khôi phục i = ${i}: cur = ${prevCur} + (${diff[i]}) = ${cur} → res[${i}] = ${raw[i - 1]} + (${cur}) = ${res[i - 1]}`,
        note: `Tổng tiền tố cur tại i = ${i} chính là tổng lượng thay đổi của mọi đoạn phủ qua vị trí ${i}.`,
        expr: { raw: 'res[i] = a[i] + cur', evaluated: `${raw[i - 1]} + (${cur}) = ${res[i - 1]}`, result: String(res[i - 1]) },
        delta: [
          { name: 'cur', before: String(prevCur), after: String(cur) },
          { name: `res[${i}]`, before: String(oldVal), after: String(res[i - 1]) },
        ],
        metrics: { comparisons: 0, swaps: 0, writes, calls: 0 },
        vars: { i, 'diff[i]': diff[i], cur, [`res[${i}]`]: res[i - 1] },
        arrays: makeArrays({
          diffPtrs: [{ name: 'i', index: i, tone: 'c' }],
          resPtr: i,
          resDone: [...doneIndices],
        }),
      })
    }

    steps.push({
      line: 9,
      action: 'done',
      headline: `Hoàn tất! Mảng sau ${queries.length} cập nhật: [${res.join(', ')}]`,
      note: `Chỉ tốn 2 phép ghi mỗi truy vấn và 1 lần quét cộng dồn O(n) duy nhất ở cuối.`,
      output: res.join(' '),
      metrics: { comparisons: 0, swaps: 0, writes, calls: 0 },
      vars: { kết_quả: res.join(' '), tổng_phép_ghi: writes },
      arrays: makeArrays({ resFound: Array.from({ length: n }, (_, k) => k + 1) }),
    })

    return steps
  },
}

/* ---------- 4. Khoảng cách biến đổi (Edit Distance / Levenshtein) ---------- */
const editDistanceAlgo: Algorithm = {
  id: 'dp-edit-distance',
  title: 'Khoảng cách biến đổi (Edit Distance)',
  group: 'Quy hoạch động',
  summary:
    'Tính số thao tác tối thiểu (Chèn, Xóa, Thay thế) để biến xâu s thành xâu t. Bảng DP 2D hiển thị rõ 3 mũi tên phụ thuộc: trên (Xóa), trái (Chèn), chéo (Giữ nguyên / Thay thế) và đường truy vết tối ưu.',
  problem:
    'Cho hai xâu s (độ dài n) và t (độ dài m). Mỗi bước được phép Chèn 1 ký tự, Xóa 1 ký tự, hoặc Thay thế 1 ký tự. Tìm số phép biến đổi ít nhất để đưa s về t.',
  complexity: {
    time: 'O(|s| × |t|)',
    space: 'O(|s| × |t|)',
    hint: 'Nếu s[i] == t[j] đi chéo (+0); nếu khác lấy 1 + min(xóa, chèn, thay thế)',
  },
  code: [
    'for (int i = 0; i <= n; i++) dp[i][0] = i;',
    'for (int j = 0; j <= m; j++) dp[0][j] = j;',
    'for (int i = 1; i <= n; i++) {',
    '    for (int j = 1; j <= m; j++) {',
    '        if (s[i] == t[j]) dp[i][j] = dp[i - 1][j - 1];',
    '        else dp[i][j] = 1 + min({dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]});',
    '    }',
    '}',
  ],
  params: [
    {
      key: 'pair',
      label: 'Cặp xâu mẫu (s → t)',
      kind: 'select',
      value: 'horse-ros',
      options: [
        { value: 'horse-ros', label: '"HORSE" → "ROS" (kinh điển)', shortLabel: 'HORSE→ROS' },
        { value: 'cat-care', label: '"CAT" → "CARE" (ngắn gọn)', shortLabel: 'CAT→CARE' },
        { value: 'baba-abba', label: '"BABA" → "ABBA"', shortLabel: 'BABA→ABBA' },
      ],
    },
  ],
  run: (p) => {
    const pairs: Record<string, [string, string]> = {
      'horse-ros': ['HORSE', 'ROS'],
      'cat-care': ['CAT', 'CARE'],
      'baba-abba': ['BABA', 'ABBA'],
    }
    const [s, t] = pairs[p.pair] ?? pairs['horse-ros']
    const n = s.length
    const m = t.length
    const s1 = ' ' + s
    const t1 = ' ' + t

    const dp: (number | null)[][] = Array.from({ length: n + 1 }, (_, r) =>
      Array.from({ length: m + 1 }, (_, c) => (r === 0 ? c : c === 0 ? r : null)),
    )
    const rowHeaders = ['∅', ...[...s]]
    const colHeaders = ['∅', ...[...t]]

    const cloneTable = (
      active?: [number, number],
      deps?: TableDependency[],
      path?: [number, number][],
    ): TableView => ({
      title: `Bảng Edit Distance("${s}" → "${t}")`,
      rowHeaders,
      colHeaders,
      values: dp.map((r) => [...r]),
      active,
      deps,
      path,
    })

    let comparisons = 0
    let writes = n + m + 1
    let askedMismatch = false
    const steps: Step[] = [
      {
        line: 0,
        action: 'init',
        headline: `Khởi tạo biên: biến đổi giữa xâu rỗng ∅ và tiền tố độ dài k tốn k bước`,
        note: `dp[i][0] = i (xóa i ký tự), dp[0][j] = j (chèn j ký tự). Ta cần tính dp[${n}][${m}] để biến "${s}" → "${t}".`,
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { s: `"${s}"`, t: `"${t}"` },
        table: cloneTable(),
      },
    ]

    for (let i = 1; i <= n; i++) {
      for (let j = 1; j <= m; j++) {
        comparisons++
        writes++
        if (s1[i] === t1[j]) {
          const diag = dp[i - 1][j - 1] ?? 0
          dp[i][j] = diag
          steps.push({
            line: 4,
            action: 'found',
            headline: `Khớp '${s1[i]}' == '${t1[j]}' → dp[${i}][${j}] = dp[${i - 1}][${j - 1}] = ${diag} (0 phép sửa)`,
            note: `Hai ký tự cuối giống nhau nên không tốn thêm thao tác nào.`,
            expr: { raw: 's[i] == t[j]', evaluated: `'${s1[i]}' == '${t1[j]}'`, result: true },
            metrics: { comparisons, swaps: 0, writes, calls: 0 },
            vars: { i, j, ký_tự: `'${s1[i]}'`, [`dp[${i}][${j}]`]: diag },
            table: cloneTable([i, j], [{ from: [i - 1, j - 1], label: '+0 (khớp)', chosen: true }]),
          })
        } else {
          const delCost = (dp[i - 1][j] ?? 0) + 1
          const insCost = (dp[i][j - 1] ?? 0) + 1
          const repCost = (dp[i - 1][j - 1] ?? 0) + 1
          const best = Math.min(delCost, insCost, repCost)
          dp[i][j] = best
          const chosenOp =
            best === repCost
              ? `Thay '${s1[i]}'→'${t1[j]}'`
              : best === delCost
                ? `Xóa '${s1[i]}'`
                : `Chèn '${t1[j]}'`

          steps.push({
            line: 5,
            action: 'compare',
            headline: `'${s1[i]}' ≠ '${t1[j]}' → min(Xóa:${delCost}, Chèn:${insCost}, Thay:${repCost}) = ${best} (${chosenOp})`,
            note: `Chọn phương án rẻ nhất: ${chosenOp} để đạt dp[${i}][${j}] = ${best}.`,
            expr: {
              raw: '1 + min(dp[i-1][j], dp[i][j-1], dp[i-1][j-1])',
              evaluated: `min(${delCost}, ${insCost}, ${repCost}) = ${best}`,
              result: String(best),
            },
            question:
              !askedMismatch && i === 1 && j === 1
                ? ((askedMismatch = true),
                  {
                    prompt: `Tại dp[1][1], '${s1[1]}' ≠ '${t1[1]}'. Các hướng Xóa=${delCost}, Chèn=${insCost}, Thay=${repCost}. Giá trị tối ưu là bao nhiêu?`,
                    options: [
                      `${best} (${chosenOp})`,
                      `${best + 1} (vì phải vừa xóa vừa chèn)`,
                      '0 (bỏ qua ký tự đầu)',
                    ],
                    correctIndex: 0,
                    explanation: `Thay trực tiếp '${s1[1]}' thành '${t1[1]}' chỉ tốn 1 bước, rẻ hơn Xóa + Chèn (2 bước).`,
                  })
                : undefined,
            metrics: { comparisons, swaps: 0, writes, calls: 0 },
            vars: { i, j, xóa: delCost, chèn: insCost, thay: repCost, [`dp[${i}][${j}]`]: best },
            table: cloneTable([i, j], [
              { from: [i - 1, j], label: `Xóa:${delCost}`, chosen: best === delCost && best !== repCost },
              { from: [i, j - 1], label: `Chèn:${insCost}`, chosen: best === insCost && best !== repCost && best !== delCost },
              { from: [i - 1, j - 1], label: `Thay:${repCost}`, chosen: best === repCost },
            ]),
          })
        }
      }
    }

    // Traceback optimal path
    const path: [number, number][] = []
    const ops: string[] = []
    let r = n
    let c = m
    while (r > 0 || c > 0) {
      path.push([r, c])
      if (r > 0 && c > 0 && s1[r] === t1[c]) {
        r--
        c--
      } else if (r > 0 && c > 0 && dp[r][c] === (dp[r - 1][c - 1] ?? 0) + 1) {
        ops.push(`Thay '${s1[r]}'→'${t1[c]}'`)
        r--
        c--
      } else if (r > 0 && dp[r][c] === (dp[r - 1][c] ?? 0) + 1) {
        ops.push(`Xóa '${s1[r]}'`)
        r--
      } else {
        ops.push(`Chèn '${t1[c]}'`)
        c--
      }
    }
    path.push([0, 0])
    ops.reverse()

    steps.push({
      line: 7,
      action: 'done',
      headline: `Hoàn tất! Edit Distance("${s}" → "${t}") = ${dp[n][m]}`,
      note: `Chuỗi biến đổi tối ưu theo đường truy vết xanh lá: ${ops.join(' → ') || 'Không cần sửa'}.`,
      output: `${dp[n][m]} bước: ${ops.join(' → ')}`,
      metrics: { comparisons, swaps: 0, writes, calls: 0 },
      vars: { khoảng_cách: dp[n][m]!, thao_tác: ops.join(', ') },
      table: cloneTable([n, m], undefined, path),
    })

    return steps
  },
}

/* ---------- 5. LIS tối ưu O(n log n) (Patience Sorting / tails[]) ---------- */
const lisNlogNAlgo: Algorithm = {
  id: 'dp-lis-nlogn',
  title: 'LIS tối ưu O(n log n) (tails[] + Lower Bound)',
  group: 'Quy hoạch động',
  summary:
    'Duy trì mảng tails[] luôn tăng dần, trong đó tails[k] là phần tử kết thúc nhỏ nhất có thể của một dãy con tăng độ dài k. Với mỗi x = a[i], dùng lower_bound tìm vị trí thay thế trong O(log n) — nhanh hơn hẳn LIS O(n²).',
  problem:
    'Cho dãy n số nguyên a[1..n] (có thể tới n = 2×10⁵). Hãy tìm độ dài dãy con tăng nghiêm ngặt dài nhất trong độ phức tạp O(n log n).',
  complexity: {
    time: 'O(n log n)',
    space: 'O(n)',
    hint: 'Giữ phần tử kết thúc nhỏ nhất có thể cho mỗi độ dài k giúp dễ nối thêm phần tử phía sau nhất',
  },
  code: [
    'vector<int> tails;',
    'for (int i = 1; i <= n; i++) {',
    '    int x = a[i];',
    '    auto it = lower_bound(tails.begin(), tails.end(), x);',
    '    if (it == tails.end()) tails.push_back(x);',
    '    else *it = x;',
    '}',
    '// Độ dài LIS = tails.size()',
  ],
  params: [
    { key: 'arr', label: 'Dãy số a[1..n]', kind: 'list', value: '5 2 8 6 3 6 9 7', hint: 'Cùng dãy mặc định với LIS O(n²) để đối chiếu' },
  ],
  run: (p) => {
    const raw = parseList(p.arr, [5, 2, 8, 6, 3, 6, 9, 7], 10)
    const n = raw.length
    const tails: number[] = []
    let comparisons = 0
    let writes = 0
    let askedReplace = false

    const makeArrays = (opts?: {
      i?: number
      pos?: number
      cmpLabel?: string
      passed?: boolean
      doneAll?: boolean
    }): { name: string; view: ArrayView }[] => [
      {
        name: 'a[1..n] (dãy đầu vào)',
        view: {
          values: [...raw],
          indexBase: 1,
          pointers: opts?.i !== undefined ? [{ name: 'i', index: opts.i, tone: 'c' }] : [],
          done: opts?.i !== undefined ? Array.from({ length: opts.i - 1 }, (_, k) => k + 1) : undefined,
        },
      },
      {
        name: `tails[1..${Math.max(1, tails.length)}] (đuôi nhỏ nhất theo độ dài)`,
        view: {
          values: tails.length > 0 ? [...tails] : [0],
          indexBase: 1,
          pointers: opts?.pos !== undefined ? [{ name: 'pos', index: opts.pos, tone: 'a' }] : [],
          compare:
            opts?.pos !== undefined && opts.cmpLabel
              ? { indices: [opts.pos], label: opts.cmpLabel, passed: opts.passed }
              : undefined,
          found: opts?.doneAll ? Array.from({ length: tails.length }, (_, k) => k + 1) : undefined,
          targetValue: opts?.i !== undefined ? raw[opts.i - 1] : undefined,
          targetLabel: opts?.i !== undefined ? `x=${raw[opts.i - 1]}` : undefined,
        },
      },
    ]

    const steps: Step[] = [
      {
        line: 0,
        action: 'init',
        headline: 'Khởi tạo mảng tails[] rỗng — luôn giữ tính tăng nghiêm ngặt',
        note: 'Mỗi phần tử tails[k] lưu giá trị kết thúc nhỏ nhất của một dãy con tăng độ dài k. Nhờ tăng dần, ta tìm vị trí chèn bằng lower_bound trong O(log n).',
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { n, 'tails.size()': 0 },
        arrays: makeArrays(),
      },
    ]

    for (let i = 1; i <= n; i++) {
      const x = raw[i - 1]
      // Binary search lower_bound on tails (0-indexed)
      let lo = 0
      let hi = tails.length
      while (lo < hi) {
        const mid = (lo + hi) >> 1
        comparisons++
        if (tails[mid] < x) lo = mid + 1
        else hi = mid
      }
      const pos1 = lo + 1 // 1-indexed position

      if (lo === tails.length) {
        tails.push(x)
        writes++
        steps.push({
          line: 4,
          action: 'found',
          headline: `x = a[${i}] = ${x} > mọi phần tử trong tails → nối cuối (độ dài mới = ${tails.length})`,
          note: `lower_bound(${x}) trả về cuối mảng: mở rộng dãy con tăng dài nhất lên độ dài ${tails.length}.`,
          reason:
            tails.length === 1
              ? `Khởi tạo phần tử đầu tiên của tails[] bằng ${x} (dãy con tăng dài 1).`
              : `Vì ${x} lớn hơn đuôi nhỏ nhất của dãy dài ${tails.length - 1}, ta chắc chắn tạo được dãy con tăng dài ${tails.length}.`,
          expr: {
            raw: 'it == tails.end()',
            evaluated: tails.length === 1 ? `tails rỗng → thêm ${x}` : `${x} > tails[${tails.length - 1}]`,
            result: true,
          },
          delta: [{ name: `tails[${pos1}]`, before: '∅', after: String(x) }],
          metrics: { comparisons, swaps: 0, writes, calls: 0 },
          vars: { i, x, vị_trí: pos1, 'tails.size()': tails.length },
          arrays: makeArrays({ i, pos: pos1, cmpLabel: `push(${x})`, passed: true }),
        })
      } else {
        const oldVal = tails[lo]
        tails[lo] = x
        writes++
        steps.push({
          line: 5,
          action: 'assign',
          headline: `lower_bound(${x}) tại pos = ${pos1} → thay tails[${pos1}]: ${oldVal} → ${x}`,
          note: `Ghi đè tails[${pos1}] từ ${oldVal} xuống ${x} (nhỏ hơn hoặc bằng). Độ dài hiện tại vẫn là ${tails.length} nhưng đuôi nhỏ hơn giúp dễ nối thêm về sau!`,
          reason: `Lưu ý quan trọng: tails[] KHÔNG nhất thiết là chính dãy LIS thực tế, nhưng tails.size() luôn ĐÚNG bằng độ dài LIS!`,
          expr: { raw: '*it = x', evaluated: `tails[${pos1}]: ${oldVal} → ${x}`, result: true },
          delta: [{ name: `tails[${pos1}]`, before: String(oldVal), after: String(x) }],
          question:
            !askedReplace && oldVal !== x
              ? ((askedReplace = true),
                {
                  prompt: `Khi thay tails[${pos1}] từ ${oldVal} xuống ${x}, tại sao việc ghi đè này KHÔNG làm giảm độ dài LIS đã tìm được?`,
                  options: [
                    `Độ dài tails.size() giữ nguyên = ${tails.length}, đồng thời đuôi mới (${x}) nhỏ hơn giúp tương lai dễ nối dài hơn`,
                    'Vì ta sẽ sắp xếp lại mảng a[] ngay sau bước này',
                    'Vì phần tử cũ bị xóa vĩnh viễn khỏi mọi dãy con độ dài lớn hơn',
                  ],
                  correctIndex: 0,
                  explanation: `tails[k] đại diện cho đuôi tốt nhất của dãy dài k; hạ tails[${pos1}] từ ${oldVal} xuống ${x} không đổi kích thước mảng mà chỉ cải thiện cơ hội mở rộng.`,
                })
              : undefined,
          metrics: { comparisons, swaps: 0, writes, calls: 0 },
          vars: { i, x, pos: pos1, 'tails.size()': tails.length },
          arrays: makeArrays({ i, pos: pos1, cmpLabel: `${oldVal} → ${x}`, passed: false }),
        })
      }
    }

    steps.push({
      line: 7,
      action: 'done',
      headline: `Hoàn tất! Độ dài LIS = tails.size() = ${tails.length} (chỉ ${comparisons} phép so sánh)`,
      note: `Mảng tails cuối cùng: [${tails.join(', ')}]. So với LIS O(n²), số phép so sánh giảm mạnh nhờ chặt nhị phân trên tails[].`,
      output: `Độ dài LIS = ${tails.length} | tails = [${tails.join(', ')}]`,
      metrics: { comparisons, swaps: 0, writes, calls: 0 },
      vars: { LIS: tails.length, so_sánh: comparisons, tails: tails.join(' ') },
      arrays: makeArrays({ doneAll: true }),
    })

    return steps
  },
}

export const batchDAlgorithms: Algorithm[] = [
  nQueensAlgo,
  backtrackPermAlgo,
  differenceArrayAlgo,
  editDistanceAlgo,
  lisNlogNAlgo,
]
