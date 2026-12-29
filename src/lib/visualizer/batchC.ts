import {
  parseList,
  parseNum,
  type Algorithm,
  type ArrayView,
  type SegTreeNode,
  type SegTreeView,
  type Step,
  type TableDependency,
  type TableView,
} from './types'

/* ---------- 1. LIS (Longest Increasing Subsequence — DP 1D) ---------- */
const lisAlgo: Algorithm = {
  id: 'dp-lis',
  title: 'Dãy con tăng dài nhất (LIS)',
  group: 'Quy hoạch động',
  summary: 'Đặt dp[i] là độ dài dãy con tăng dài nhất kết thúc tại vị trí i (1..n). Với mọi j < i thỏa a[j] < a[i], ta thử nối a[i] vào sau dãy kết thúc tại j: dp[i] = max(dp[i], dp[j] + 1).',
  problem: 'Cho dãy n số nguyên a[1..n]. Hãy chọn ra một dãy con tăng nghiêm ngặt dài nhất (các phần tử giữ nguyên thứ tự ban đầu, không cần liên tiếp).',
  complexity: { time: 'O(n²)', space: 'O(n)', hint: 'Mỗi vị trí i kế thừa từ trạng thái j < i tối ưu nhất đứng trước nó' },
  code: [
    'for (int i = 1; i <= n; i++) dp[i] = 1;',
    'for (int i = 2; i <= n; i++) {',
    '    for (int j = 1; j < i; j++) {',
    '        if (a[j] < a[i] && dp[j] + 1 > dp[i]) {',
    '            dp[i] = dp[j] + 1;',
    '            trace[i] = j;',
    '        }',
    '    }',
    '}',
  ],
  params: [
    { key: 'arr', label: 'Dãy số a[1..n]', kind: 'list', value: '5 2 8 6 3 6 9 7', hint: '5–9 phần tử' },
  ],
  run: (p) => {
    const raw = parseList(p.arr, [5, 2, 8, 6, 3, 6, 9, 7], 9)
    const n = raw.length
    const a = [0, ...raw]
    const dp = Array(n + 1).fill(1)
    const trace = Array(n + 1).fill(0)
    let comparisons = 0
    let writes = n

    const makeArrays = (opts?: {
      i?: number
      j?: number
      cmpLabel?: string
      passed?: boolean
      lisIndices?: number[]
    }): { name: string; view: ArrayView }[] => [
      {
        name: 'a[] (giá trị)',
        view: {
          values: [...raw],
          indexBase: 1,
          pointers: [
            ...(opts?.j !== undefined ? [{ name: 'j', index: opts.j, tone: 'a' as const }] : []),
            ...(opts?.i !== undefined ? [{ name: 'i', index: opts.i, tone: 'c' as const }] : []),
          ],
          found: opts?.lisIndices,
          compare:
            opts?.i !== undefined && opts?.j !== undefined && opts.cmpLabel
              ? { indices: [opts.j, opts.i], label: opts.cmpLabel, passed: opts.passed }
              : undefined,
        },
      },
      {
        name: 'dp[] (độ dài max)',
        view: {
          values: dp.slice(1),
          indexBase: 1,
          pointers: opts?.i !== undefined ? [{ name: 'dp[i]', index: opts.i, tone: 'c' as const }] : [],
          done: opts?.i !== undefined ? Array.from({ length: opts.i - 1 }, (_, k) => k + 1) : Array.from({ length: n }, (_, k) => k + 1),
          found: opts?.lisIndices,
        },
      },
    ]

    const steps: Step[] = [
      {
        line: 0,
        action: 'init',
        headline: 'Khởi tạo mọi dp[i] = 1 (mỗi phần tử tự tạo dãy dài 1)',
        note: 'Hàng trên là giá trị mảng a[1..n], hàng dưới là bảng quy hoạch động dp[1..n].',
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { n },
        arrays: makeArrays(),
      },
    ]

    for (let i = 2; i <= n; i++) {
      let bestJ = 0
      for (let j = 1; j < i; j++) {
        comparisons++
        if (a[j] < a[i] && dp[j] + 1 > dp[i]) {
          const oldDp = dp[i]
          dp[i] = dp[j] + 1
          trace[i] = j
          bestJ = j
          writes++
          steps.push({
            line: 4,
            action: 'assign',
            headline: `Nối a[${i}] (${a[i]}) sau a[${j}] (${a[j]}) → dp[${i}] = ${dp[j]} + 1 = ${dp[i]}`,
            note: `Vì a[${j}] < a[${i}] và dp[${j}] + 1 = ${dp[i]} > ${oldDp}, cập nhật dp[${i}] = ${dp[i]}.`,
            reason: `Ta chỉ cần nối thêm a[${i}] vào dãy con tăng tốt nhất kết thúc tại ${j} mà không phải xét lại toàn bộ dãy phía trước.`,
            expr: { raw: 'a[j] < a[i] && dp[j]+1 > dp[i]', evaluated: `${a[j]} < ${a[i]} && ${dp[j]}+1 > ${oldDp}`, result: true },
            delta: [{ name: `dp[${i}]`, before: String(oldDp), after: String(dp[i]) }],
            question:
              i === 3 && j === 1
                ? {
                    prompt: `Xét a[3] = ${a[3]} với a[1] = ${a[1]} (dp[1] = ${dp[1]}). dp[3] có được cập nhật thành ${dp[1] + 1} không?`,
                    options: [`Có — vì ${a[1]} < ${a[3]} nên có thể nối tiếp`, 'Không — vì phải liền kề nhau mới được nối'],
                    correctIndex: 0,
                    explanation: 'Dãy con không cần liên tiếp! Chỉ cần vị trí j < i và giá trị a[j] < a[i] là nối được.',
                  }
                : undefined,
            metrics: { comparisons, swaps: 0, writes, calls: 0 },
            vars: { i, j, 'a[i]': a[i], [`dp[${i}]`]: dp[i] },
            arrays: makeArrays({ i, j, cmpLabel: `${a[j]} < ${a[i]} → dp[${i}]=${dp[i]}`, passed: true }),
          })
        }
      }
      if (bestJ === 0) {
        steps.push({
          line: 3,
          action: 'compare',
          headline: `Không có j < ${i} nào thỏa a[j] < a[${i}] (${a[i]})`,
          note: `Giữ nguyên dp[${i}] = 1.`,
          metrics: { comparisons, swaps: 0, writes, calls: 0 },
          vars: { i, 'a[i]': a[i], [`dp[${i}]`]: dp[i] },
          arrays: makeArrays({ i }),
        })
      }
    }

    let bestEnd = 1
    for (let i = 2; i <= n; i++) if (dp[i] > dp[bestEnd]) bestEnd = i
    const lisIdx: number[] = []
    for (let cur = bestEnd; cur !== 0; cur = trace[cur]) lisIdx.push(cur)
    lisIdx.reverse()
    const lisVals = lisIdx.map((idx) => a[idx])

    steps.push({
      line: 8,
      action: 'found',
      headline: `LIS dài nhất = ${dp[bestEnd]}: [${lisVals.join(', ')}]`,
      note: `Truy vết ngược qua mảng trace[] cho dãy con tăng dài nhất tại các vị trí [${lisIdx.join(', ')}].`,
      output: `Độ dài: ${dp[bestEnd]} | Dãy: ${lisVals.join(' ')}`,
      metrics: { comparisons, swaps: 0, writes, calls: 0 },
      vars: { LIS: dp[bestEnd], dãy: lisVals.join(' ') },
      arrays: makeArrays({ lisIndices: lisIdx }),
    })

    return steps
  },
}

/* ---------- 2. Coin Change (Đổi tiền tối thiểu — DP 1D) ---------- */
const coinChange: Algorithm = {
  id: 'dp-coin-change',
  title: 'Đổi tiền tối thiểu (Coin Change)',
  group: 'Quy hoạch động',
  summary: 'Tìm số lượng đồng xu ít nhất để tạo đúng tổng S. Công thức chuyển trạng thái: dp[x] = min(dp[x], dp[x - coin[i]] + 1) với từng mệnh giá coin[1..k].',
  problem: 'Cho k loại mệnh giá đồng xu (mỗi loại có vô hạn đồng) và tổng tiền S. Hãy tìm số lượng đồng xu ít nhất để ghép thành đúng tổng S.',
  complexity: { time: 'O(S × K)', space: 'O(S)', hint: 'K là số loại mệnh giá; tham lam thường sai nhưng DP luôn đúng' },
  code: [
    'dp[0] = 0;',
    'for (int x = 1; x <= S; x++) {',
    '    dp[x] = INF;',
    '    for (int i = 1; i <= k; i++) {',
    '        if (x >= coin[i] && dp[x - coin[i]] + 1 < dp[x]) {',
    '            dp[x] = dp[x - coin[i]] + 1;',
    '        }',
    '    }',
    '}',
  ],
  params: [
    { key: 'coins', label: 'Các mệnh giá xu', kind: 'list', value: '1 3 4', hint: 'thử 1 3 4 với S = 6 để thấy tham lam sai' },
    { key: 's', label: 'Tổng cần đổi S', kind: 'number', value: '6', min: 3, max: 12 },
  ],
  run: (p) => {
    const coins = parseList(p.coins, [1, 3, 4], 5).filter((c) => c > 0)
    const S = parseNum(p.s, 6, 3, 12)
    const INF = 99
    const dp = Array(S + 1).fill(INF)
    dp[0] = 0
    let comparisons = 0
    let writes = 1

    const displayDp = () => dp.map((v) => (v >= INF ? 0 : v))

    const steps: Step[] = [
      {
        line: 0,
        action: 'init',
        headline: `Đổi tổng S = ${S} từ các xu {${coins.join(', ')}}`,
        note: 'Khởi tạo dp[0] = 0 (cần 0 xu để tạo tổng 0). Các tổng x = 1..S ban đầu chưa tính (∞).',
        reason: 'Với xu {1, 3, 4} và S = 6: tham lam chọn 4 + 1 + 1 (3 xu), trong khi Quy hoạch động tìm ra 3 + 3 (chỉ 2 xu)!',
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { S, xu: coins.join(', '), 'dp[0]': 0 },
        array: { values: displayDp(), pointers: [{ name: '0', index: 0, tone: 'a' }], done: [0] },
      },
    ]

    for (let x = 1; x <= S; x++) {
      let bestCoin = -1
      for (let i = 1; i <= coins.length; i++) {
        const c = coins[i - 1]
        if (x < c) continue
        comparisons++
        const cand = dp[x - c] >= INF ? INF : dp[x - c] + 1
        const better = cand < dp[x]
        const prevText = dp[x] >= INF ? '∞' : String(dp[x])
        const srcText = dp[x - c] >= INF ? '∞' : String(dp[x - c])
        const candText = cand >= INF ? '∞' : String(cand)
        if (better) {
          dp[x] = cand
          bestCoin = c
          writes++
        }
        steps.push({
          line: 4,
          action: better ? 'assign' : 'compare',
          headline: better
            ? `Tổng ${x}: dùng xu ${c} từ dp[${x - c}] (${srcText}) + 1 = ${candText} ✓`
            : `Tổng ${x}: thử xu ${c} → dp[${x - c}] (${srcText}) + 1 = ${candText} ≥ ${prevText} (giữ cũ)`,
          note: better
            ? `Cập nhật dp[${x}]: ${prevText} → ${candText}.`
            : `Không tốt hơn phương án hiện tại (${prevText} xu).`,
          expr: { raw: 'dp[x - coin[i]] + 1 < dp[x]', evaluated: `dp[${x - c}] (${srcText}) + 1 < ${prevText}`, result: better },
          delta: better ? [{ name: `dp[${x}]`, before: prevText, after: candText }] : undefined,
          question:
            x === 6 && c === 3 && coins.includes(4)
              ? {
                  prompt: `Đang tính tổng 6 với xu {${coins.join(', ')}}. Nếu lấy xu 3 từ dp[3] = ${dp[3]}, tổng số xu cần dùng là bao nhiêu?`,
                  options: [`${dp[3] + 1} xu (tốt hơn 3 xu của cách chọn xu 4)`, `${dp[3] + 2} xu`],
                  correctIndex: 0,
                  explanation: `dp[3] = ${dp[3]}, cộng thêm 1 đồng mệnh giá 3 cho đúng ${dp[3] + 1} đồng xu!`,
                }
              : undefined,
          metrics: { comparisons, swaps: 0, writes, calls: 0 },
          vars: { x, i, 'coin[i]': c, [`dp[${x}]`]: dp[x] >= INF ? '∞' : dp[x], xu_tốt_nhất: bestCoin === -1 ? '—' : bestCoin },
          array: {
            values: displayDp(),
            pointers: [
              { name: `x-${c}`, index: x - c, tone: 'a' },
              { name: 'x', index: x, tone: 'c' },
            ],
            done: Array.from({ length: x }, (_, k) => k),
            compare: {
              indices: [x - c, x],
              label: better ? `+xu ${c} → ${cand}` : `+xu ${c} → ${cand} (bỏ)`,
              passed: better,
            },
          },
        })
      }
    }

    steps.push({
      line: 8,
      action: 'found',
      headline: `Cần tối thiểu dp[${S}] = ${dp[S] >= INF ? 'Không đổi được' : `${dp[S]} đồng xu`}`,
      note: `Bảng dp[0..${S}] = [${dp.map((v) => (v >= INF ? '∞' : v)).join(', ')}].`,
      output: dp[S] >= INF ? '-1' : String(dp[S]),
      metrics: { comparisons, swaps: 0, writes, calls: 0 },
      vars: { S, kết_quả: dp[S] >= INF ? -1 : dp[S] },
      array: { values: displayDp(), pointers: [{ name: 'S', index: S, tone: 'c' }], done: dp.map((_, k) => k), found: [S] },
    })
    return steps
  },
}

/* ---------- 3. 0/1 Knapsack (Bảng DP 2D 3D-nổi) ---------- */
const knapsack01: Algorithm = {
  id: 'dp-knapsack',
  title: 'Cái túi 0/1 (0/1 Knapsack — Bảng 2D)',
  group: 'Quy hoạch động',
  summary: 'Mỗi ô dp[i][w] là tổng giá trị lớn nhất khi xét i vật đầu với sức chứa w. Mỗi bước so sánh đúng 2 mũi tên: không lấy vật i (ô trên) vs lấy vật i (ô chéo trên-trái + giá trị).',
  problem: 'Có 4 đồ vật với khối lượng và giá trị cho trước, mỗi vật chỉ được chọn tối đa 1 lần. Cho ba-lô có sức chứa tối đa W, hãy chọn các đồ vật sao cho tổng giá trị lớn nhất.',
  complexity: { time: 'O(N × W)', space: 'O(N × W)', hint: '2 mũi tên phụ thuộc giúp học sinh thấy rõ bản chất chuyển trạng thái 2D' },
  code: [
    'for (int i = 1; i <= n; i++) {',
    '    for (int w = 0; w <= W; w++) {',
    '        dp[i][w] = dp[i - 1][w]; // không chọn vật i',
    '        if (w >= wt[i]) {',
    '            dp[i][w] = max(dp[i][w],',
    '                dp[i - 1][w - wt[i]] + val[i]);',
    '        }',
    '    }',
    '}',
  ],
  params: [{ key: 'cap', label: 'Sức chứa túi W', kind: 'number', value: '5', min: 3, max: 6 }],
  run: (p) => {
    const W = parseNum(p.cap, 5, 3, 6)
    const items = [
      { wt: 2, val: 3 },
      { wt: 3, val: 4 },
      { wt: 4, val: 5 },
      { wt: 1, val: 2 },
    ]
    const n = items.length
    const dp: (number | null)[][] = Array.from({ length: n + 1 }, (_, r) =>
      Array.from({ length: W + 1 }, () => (r === 0 ? 0 : null)),
    )
    const rowHeaders = ['0 vật', ...items.map((it, idx) => `#${idx + 1}(w=${it.wt},v=${it.val})`)]
    const colHeaders = Array.from({ length: W + 1 }, (_, w) => `w=${w}`)

    const cloneTable = (
      active?: [number, number],
      deps?: TableDependency[],
      path?: [number, number][],
    ): TableView => ({
      title: `Bảng DP Cái túi (W = ${W})`,
      rowHeaders,
      colHeaders,
      values: dp.map((row) => [...row]),
      active,
      deps,
      path,
    })

    let comparisons = 0
    let writes = W + 1

    const steps: Step[] = [
      {
        line: 0,
        action: 'init',
        headline: `Khởi tạo hàng 0 (chọn 0 vật → mọi dp[0][w] = 0)`,
        note: `Có ${n} vật, sức chứa tối đa W = ${W}. Chiều cao mỗi khối 3D tương ứng giá trị dp[i][w].`,
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { N: n, W },
        table: cloneTable(),
      },
    ]

    for (let i = 1; i <= n; i++) {
      const { wt, val } = items[i - 1]
      for (let w = 0; w <= W; w++) {
        const skip = dp[i - 1][w] ?? 0
        if (w < wt) {
          dp[i][w] = skip
          writes++
          steps.push({
            line: 2,
            action: 'assign',
            headline: `dp[${i}][${w}] = ${skip} (vật #${i} nặng ${wt} > sức chứa ${w})`,
            note: `Không đủ chỗ bỏ vật #${i}, kế thừa thẳng ô phía trên dp[${i - 1}][${w}] = ${skip}.`,
            metrics: { comparisons: ++comparisons, swaps: 0, writes, calls: 0 },
            vars: { i, w, 'wt[i]': wt, 'val[i]': val, [`dp[${i}][${w}]`]: skip },
            table: cloneTable([i, w], [{ from: [i - 1, w], label: `bỏ = ${skip}`, chosen: true }]),
          })
        } else {
          const take = (dp[i - 1][w - wt] ?? 0) + val
          const chooseTake = take > skip
          dp[i][w] = Math.max(skip, take)
          comparisons++
          writes++
          steps.push({
            line: 4,
            action: chooseTake ? 'found' : 'compare',
            headline: `dp[${i}][${w}] = max(bỏ: ${skip}, lấy: ${take}) = ${dp[i][w]}`,
            note: chooseTake
              ? `CHỌN vật #${i} (nặng ${wt}, trị giá ${val}): dp[${i - 1}][${w - wt}] + ${val} = ${take} > ${skip}.`
              : `KHÔNG chọn vật #${i}: giữ ô phía trên (${skip}) tốt hơn hoặc bằng phương án lấy (${take}).`,
            reason: `Mũi tên xanh chỉ bài toán con tối ưu được chọn để chuyển sang ô (${i}, ${w}).`,
            expr: { raw: 'max(dp[i-1][w], dp[i-1][w-wt]+val)', evaluated: `max(${skip}, ${dp[i - 1][w - wt]}+${val})`, result: `= ${dp[i][w]}` },
            question:
              i === 2 && w === W
                ? {
                    prompt: `Xét vật #${i} (nặng ${wt}, giá trị ${val}) với sức chứa w = ${w}. Chọn lấy hay bỏ?`,
                    options: [
                      `Lấy vật #${i} → giá trị ${take}`,
                      `Bỏ vật #${i} → giữ giá trị ${skip}`,
                    ],
                    correctIndex: chooseTake ? 0 : 1,
                    explanation: `So sánh bỏ (${skip}) và lấy (dp[${i - 1}][${w - wt}] + ${val} = ${take}), giá trị lớn hơn là ${dp[i][w]}.`,
                  }
                : undefined,
            metrics: { comparisons, swaps: 0, writes, calls: 0 },
            vars: { i, w, bỏ: skip, lấy: take, [`dp[${i}][${w}]`]: dp[i][w]! },
            table: cloneTable([i, w], [
              { from: [i - 1, w], label: `bỏ=${skip}`, chosen: !chooseTake },
              { from: [i - 1, w - wt], label: `+${val}=${take}`, chosen: chooseTake },
            ]),
          })
        }
      }
    }

    // Traceback chosen items
    const path: [number, number][] = []
    const chosenItems: number[] = []
    let cw = W
    for (let i = n; i >= 1; i--) {
      path.push([i, cw])
      if (dp[i][cw] !== dp[i - 1][cw]) {
        chosenItems.push(i)
        cw -= items[i - 1].wt
      }
    }
    path.push([0, cw])
    chosenItems.reverse()

    steps.push({
      line: 8,
      action: 'done',
      headline: `Giá trị tối đa = ${dp[n][W]} (chọn vật: ${chosenItems.map((k) => `#${k}`).join(', ')})`,
      note: `Đường xanh lá truy vết ngược từ góc dưới phải dp[${n}][${W}] cho thấy chính xác các vật được chọn.`,
      output: `Max value = ${dp[n][W]} | Vật: ${chosenItems.map((k) => `#${k}`).join(', ')}`,
      metrics: { comparisons, swaps: 0, writes, calls: 0 },
      vars: { tối_đa: dp[n][W]!, vật_đã_chọn: chosenItems.map((k) => `#${k}`).join(', ') },
      table: cloneTable([n, W], undefined, path),
    })

    return steps
  },
}

/* ---------- 4. LCS (Longest Common Subsequence — Bảng DP 2D & Truy vết) ---------- */
const lcsAlgo: Algorithm = {
  id: 'dp-lcs',
  title: 'Xâu con chung dài nhất (LCS)',
  group: 'Quy hoạch động',
  summary: 'Thêm dấu cách ở đầu để đánh chỉ số ký tự từ 1: so sánh s[i] với t[j], nếu khớp thì đi chéo dp[i-1][j-1] + 1; nếu khác thì lấy max giữa ô trên và ô trái.',
  problem: 'Cho hai xâu ký tự s và t. Hãy tìm độ dài xâu con chung dài nhất xuất hiện ở cả hai xâu theo đúng thứ tự (các ký tự không cần đứng liên tiếp).',
  complexity: { time: 'O(|s| × |t|)', space: 'O(|s| × |t|)', hint: 'Truy vết theo bước nhảy chéo để khôi phục xâu chung dài nhất' },
  code: [
    's = " " + s; t = " " + t; // đánh chỉ số từ 1',
    'for (int i = 1; i <= n; i++) {',
    '    for (int j = 1; j <= m; j++) {',
    '        if (s[i] == t[j])',
    '            dp[i][j] = dp[i - 1][j - 1] + 1;',
    '        else',
    '            dp[i][j] = max(dp[i - 1][j], dp[i][j - 1]);',
    '    }',
    '}',
  ],
  params: [],
  run: () => {
    const s = 'ABCB'
    const t = 'BDCAB'
    const n = s.length
    const m = t.length
    const s1 = ' ' + s
    const t1 = ' ' + t
    const dp: (number | null)[][] = Array.from({ length: n + 1 }, (_, r) =>
      Array.from({ length: m + 1 }, (_, c) => (r === 0 || c === 0 ? 0 : null)),
    )
    const rowHeaders = ['∅', ...[...s]]
    const colHeaders = ['∅', ...[...t]]

    const cloneTable = (
      active?: [number, number],
      deps?: TableDependency[],
      path?: [number, number][],
    ): TableView => ({
      title: `Bảng DP LCS("${s}", "${t}")`,
      rowHeaders,
      colHeaders,
      values: dp.map((r) => [...r]),
      active,
      deps,
      path,
    })

    let comparisons = 0
    let writes = n + m + 1
    const steps: Step[] = [
      {
        line: 0,
        action: 'init',
        headline: `Tìm xâu con chung dài nhất của "${s}" và "${t}"`,
        note: 'Thêm dấu cách ở đầu xâu để s[1..n] và t[1..m] khớp trực tiếp với hàng i và cột j. Hàng 0 và cột 0 bằng 0.',
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { s: `"${s}"`, t: `"${t}"` },
        table: cloneTable(),
      },
    ]

    for (let i = 1; i <= n; i++) {
      for (let j = 1; j <= m; j++) {
        const match = s1[i] === t1[j]
        comparisons++
        writes++
        if (match) {
          const prev = dp[i - 1][j - 1] ?? 0
          dp[i][j] = prev + 1
          steps.push({
            line: 4,
            action: 'found',
            headline: `Khớp ký tự s[${i}] ('${s1[i]}') == t[${j}] ('${t1[j]}') → dp[${i}][${j}] = ${prev} + 1 = ${dp[i][j]}`,
            note: `Hai ký tự khớp nhau nên kéo dài xâu chung thêm 1 từ bài toán con dp[${i - 1}][${j - 1}].`,
            expr: { raw: 's[i] == t[j]', evaluated: `'${s1[i]}' == '${t1[j]}'`, result: true },
            metrics: { comparisons, swaps: 0, writes, calls: 0 },
            vars: { i, j, ký_tự: `'${s1[i]}'`, [`dp[${i}][${j}]`]: dp[i][j]! },
            table: cloneTable([i, j], [{ from: [i - 1, j - 1], label: '+1 (khớp)', chosen: true }]),
          })
        } else {
          const up = dp[i - 1][j] ?? 0
          const left = dp[i][j - 1] ?? 0
          dp[i][j] = Math.max(up, left)
          steps.push({
            line: 6,
            action: 'compare',
            headline: `s[${i}] ('${s1[i]}') ≠ t[${j}] ('${t1[j]}') → max(trên: ${up}, trái: ${left}) = ${dp[i][j]}`,
            note: `Không khớp: giữ kết quả tốt hơn khi bỏ bớt một ký tự ở cuối s hoặc cuối t.`,
            expr: { raw: 's[i] == t[j]', evaluated: `'${s1[i]}' == '${t1[j]}'`, result: false },
            metrics: { comparisons, swaps: 0, writes, calls: 0 },
            vars: { i, j, trên: up, trái: left, [`dp[${i}][${j}]`]: dp[i][j]! },
            table: cloneTable([i, j], [
              { from: [i - 1, j], label: `trên=${up}`, chosen: up >= left },
              { from: [i, j - 1], label: `trái=${left}`, chosen: left > up },
            ]),
          })
        }
      }
    }

    // Traceback
    const path: [number, number][] = []
    const chars: string[] = []
    let r = n
    let c = m
    while (r > 0 && c > 0) {
      path.push([r, c])
      if (s1[r] === t1[c]) {
        chars.push(s1[r])
        r--
        c--
      } else if ((dp[r - 1][c] ?? 0) >= (dp[r][c - 1] ?? 0)) {
        r--
      } else {
        c--
      }
    }
    path.push([r, c])
    chars.reverse()
    const lcsStr = chars.join('')

    steps.push({
      line: 8,
      action: 'done',
      headline: `LCS dài nhất = ${dp[n][m]} → Xâu chung "${lcsStr}"`,
      note: `Truy vết đường xanh lá: mỗi bước đi chéo đóng góp một ký tự khớp vào "${lcsStr}".`,
      output: `"${lcsStr}" (độ dài ${dp[n][m]})`,
      metrics: { comparisons, swaps: 0, writes, calls: 0 },
      vars: { LCS: `"${lcsStr}"`, độ_dài: dp[n][m]! },
      table: cloneTable([n, m], undefined, path),
    })

    return steps
  },
}

/* ---------- 5. Segment Tree (Cây phân đoạn — Query [l..r] + Point Update) ---------- */
const segmentTreeAlgo: Algorithm = {
  id: 'segment-tree',
  title: 'Cây phân đoạn (Segment Tree)',
  group: 'Cấu trúc dữ liệu',
  summary: 'Mỗi nút quản lý tổng một đoạn [l..r] trong [1..n]. Truy vấn tổng đoạn [ql..qr] chỉ cần gom tối đa O(log n) nút nằm gọn trong khoảng; cập nhật 1 phần tử chỉ đi theo đúng 1 nhánh từ lá lên gốc.',
  problem: 'Cho dãy n số nguyên a[1..n]. Cần hỗ trợ nhanh hai thao tác trong O(log n): tính tổng các phần tử trên đoạn [ql..qr] và cập nhật giá trị tại một vị trí a[pos].',
  complexity: { time: 'O(log n) truy vấn & cập nhật', space: 'O(4n)', hint: 'Nút màu xanh lá nằm trọn trong [ql..qr] nên trả về ngay không đi sâu tiếp' },
  code: [
    'int query(int id, int l, int r, int ql, int qr) {',
    '    if (qr < l || r < ql) return 0; // rời nhau',
    '    if (ql <= l && r <= qr) return st[id]; // nằm trọn!',
    '    int mid = (l + r) / 2;',
    '    return query(2 * id, l, mid, ql, qr)',
    '         + query(2 * id + 1, mid + 1, r, ql, qr);',
    '}',
    '// Cập nhật a[pos] = newVal rồi cộng ngược lên gốc',
    'update(1, 1, n, pos, newVal);',
  ],
  params: [
    { key: 'arr', label: 'Mảng a[1..n] (4–8 phần tử)', kind: 'list', value: '3 5 2 7 4 6', hint: 'khuyên dùng 6–8 phần tử' },
    { key: 'ql', label: 'Truy vấn từ ql', kind: 'number', value: '2', min: 1, max: 8 },
    { key: 'qr', label: 'Truy vấn đến qr', kind: 'number', value: '5', min: 1, max: 8 },
  ],
  run: (p) => {
    const raw = parseList(p.arr, [3, 5, 2, 7, 4, 6], 8)
    const n = raw.length
    const a = [0, ...raw]
    const ql = Math.min(n, parseNum(p.ql, 2, 1, n))
    const qr = Math.max(ql, Math.min(n, parseNum(p.qr, Math.min(5, n), 1, n)))

    // Build tree layout (1-indexed [1..n])
    const rawNodes: { id: number; l: number; r: number; value: number; parent?: number; x: number; y: number }[] = []
    let leafCursor = 0
    const build = (id: number, l: number, r: number, depth: number, parent?: number): { x: number; sum: number } => {
      const idx = rawNodes.length
      rawNodes.push({ id, l, r, value: 0, parent, x: 0, y: -depth * 2.05 })
      if (l === r) {
        const x = leafCursor++ * 2.15
        rawNodes[idx].x = x
        rawNodes[idx].value = a[l]
        return { x, sum: a[l] }
      }
      const mid = Math.floor((l + r) / 2)
      const left = build(id * 2, l, mid, depth + 1, id)
      const right = build(id * 2 + 1, mid + 1, r, depth + 1, id)
      const x = (left.x + right.x) / 2
      const sum = left.sum + right.sum
      rawNodes[idx].x = x
      rawNodes[idx].value = sum
      return { x, sum }
    }
    build(1, 1, n, 0)

    const nodeStates = new Map<number, SegTreeNode['state']>()
    const makeTree = (title: string): SegTreeView => ({
      title,
      queryRange: [ql, qr],
      nodes: rawNodes.map((nd) => ({
        ...nd,
        state: nodeStates.get(nd.id) ?? 'idle',
      })),
    })

    let comparisons = 0
    let writes = 0
    let calls = 0
    let askedCovered = false
    const steps: Step[] = [
      {
        line: 0,
        action: 'init',
        headline: `Cây phân đoạn đã dựng cho mảng [${raw.join(', ')}] (chỉ số 1..${n})`,
        note: `Mỗi nút lưu tổng của đoạn [l..r]. Chuẩn bị truy vấn tổng đoạn [${ql}..${qr}].`,
        reason: 'Các nút lá chứa từng phần tử a[i]; mỗi nút cha bằng tổng 2 nút con.',
        metrics: { comparisons, swaps: 0, writes, calls },
        vars: { ql, qr, tổng_gốc: rawNodes[0].value },
        segTree: makeTree(`Truy vấn tổng [${ql}..${qr}]`),
      },
    ]

    const query = (id: number, l: number, r: number): number => {
      calls++
      comparisons++
      const nd = rawNodes.find((x) => x.id === id)!
      if (qr < l || r < ql) {
        nodeStates.set(id, 'idle')
        steps.push({
          line: 1,
          action: 'branch',
          headline: `Nút [${l}..${r}] nằm NGOÀI [${ql}..${qr}] → Trả về 0`,
          note: `Không giao với miền truy vấn, cắt nhánh ngay lập tức.`,
          expr: { raw: 'qr < l || r < ql', evaluated: `${qr} < ${l} || ${r} < ${ql}`, result: true },
          metrics: { comparisons, swaps: 0, writes, calls },
          vars: { nút: `[${l}..${r}]`, trả_về: 0 },
          segTree: makeTree(`Truy vấn tổng [${ql}..${qr}]`),
        })
        return 0
      }

      if (ql <= l && r <= qr) {
        nodeStates.set(id, 'covered')
        steps.push({
          line: 2,
          action: 'found',
          headline: `Nút [${l}..${r}] NẰM TRỌN trong [${ql}..${qr}] → Lấy ngay tổng = ${nd.value}!`,
          note: `Không cần đi xuống các nút con bên dưới nữa — trả về trực tiếp st[${id}] = ${nd.value}.`,
          reason: 'Chính cơ chế cắt nhánh khi đoạn nằm trọn giúp mỗi tầng cây chỉ lấy tối đa 2 nút → tổng số nút ghé thăm là O(log n).',
          expr: { raw: 'ql <= l && r <= qr', evaluated: `${ql} <= ${l} && ${r} <= ${qr}`, result: true },
          question:
            !askedCovered
              ? ((askedCovered = true),
                {
                  prompt: `Nút [${l}..${r}] nằm trọn bên trong đoạn truy vấn [${ql}..${qr}]. Segment Tree có cần gọi tiếp xuống 2 nút con không?`,
                  options: ['Không — trả về ngay giá trị tổng đã lưu ở nút này', 'Có — vẫn phải xuống tận các lá để cộng từng phần tử'],
                  correctIndex: 0,
                  explanation: `Nút [${l}..${r}] đã lưu sẵn tổng cả đoạn nên trả về ngay ${nd.value}, đó là lý do truy vấn đạt O(log n).`,
                })
              : undefined,
          metrics: { comparisons, swaps: 0, writes, calls },
          vars: { nút: `[${l}..${r}]`, lấy_tổng: nd.value },
          segTree: makeTree(`Truy vấn tổng [${ql}..${qr}]`),
        })
        return nd.value
      }

      nodeStates.set(id, 'partial')
      const mid = Math.floor((l + r) / 2)
      steps.push({
        line: 4,
        action: 'call',
        headline: `Nút [${l}..${r}] giao MỘT PHẦN với [${ql}..${qr}] → Tách xuống [${l}..${mid}] & [${mid + 1}..${r}]`,
        note: `Gọi đệ quy xuống cả con trái và con phải rồi cộng kết quả lại.`,
        metrics: { comparisons, swaps: 0, writes, calls },
        vars: { nút: `[${l}..${r}]`, mid },
        segTree: makeTree(`Truy vấn tổng [${ql}..${qr}]`),
      })
      return query(id * 2, l, mid) + query(id * 2 + 1, mid + 1, r)
    }

    const total = query(1, 1, n)
    steps.push({
      line: 5,
      action: 'found',
      headline: `Kết quả query([${ql}..${qr}]) = ${total} (chỉ qua ${calls} nút)`,
      note: `Cộng các nút màu xanh lá nằm trọn trong [${ql}..${qr}] thu được tổng = ${total}.`,
      output: `sum[${ql}..${qr}] = ${total}`,
      metrics: { comparisons, swaps: 0, writes, calls },
      vars: { [`sum[${ql}..${qr}]`]: total, số_nút_thăm: calls },
      segTree: makeTree(`Kết quả query [${ql}..${qr}] = ${total}`),
    })

    // Also demonstrate a single point update!
    const updPos = Math.min(n, Math.floor((ql + qr) / 2))
    const oldVal = a[updPos]
    const newVal = oldVal + 5
    nodeStates.clear()

    const update = (id: number, l: number, r: number) => {
      const nd = rawNodes.find((x) => x.id === id)!
      if (l === r) {
        nd.value = newVal
        nodeStates.set(id, 'updated')
        writes++
        steps.push({
          line: 8,
          action: 'assign',
          headline: `Cập nhật lá a[${updPos}]: ${oldVal} → ${newVal}`,
          note: `Sửa trực tiếp giá trị nút lá [${updPos}..${updPos}] rồi cộng ngược lại lên các nút tổ tiên.`,
          delta: [{ name: `a[${updPos}]`, before: String(oldVal), after: String(newVal) }],
          metrics: { comparisons, swaps: 0, writes, calls },
          vars: { pos: updPos, cũ: oldVal, mới: newVal },
          segTree: makeTree(`Point Update a[${updPos}] = ${newVal}`),
        })
        return
      }
      const mid = Math.floor((l + r) / 2)
      if (updPos <= mid) update(id * 2, l, mid)
      else update(id * 2 + 1, mid + 1, r)
      const leftSum = rawNodes.find((x) => x.id === id * 2)!.value
      const rightSum = rawNodes.find((x) => x.id === id * 2 + 1)!.value
      const prev = nd.value
      nd.value = leftSum + rightSum
      nodeStates.set(id, 'updated')
      writes++
      steps.push({
        line: 8,
        action: 'return',
        headline: `Cập nhật ngược tổ tiên [${l}..${r}]: ${prev} → ${nd.value}`,
        note: `Cộng lại 2 con (${leftSum} + ${rightSum} = ${nd.value}). Chỉ sửa đúng 1 đường đi từ lá lên gốc (O(log n)).`,
        delta: [{ name: `st[${l}..${r}]`, before: String(prev), after: String(nd.value) }],
        metrics: { comparisons, swaps: 0, writes, calls },
        vars: { tổ_tiên: `[${l}..${r}]`, tổng_mới: nd.value },
        segTree: makeTree(`Point Update a[${updPos}] = ${newVal}`),
      })
    }

    update(1, 1, n)
    return steps
  },
}

export const batchCAlgorithms: Algorithm[] = [
  lisAlgo,
  coinChange,
  knapsack01,
  lcsAlgo,
  segmentTreeAlgo,
]
