import {
  parseList,
  parseNum,
  type Algorithm,
  type AnswerProbe,
  type AnswerSpaceView,
  type ArrayCompare,
  type ArraySwap,
  type ArrayView,
  type DequeAnswer,
  type DequeItem,
  type DequeView,
  type Step,
} from './types'

/* ---------- 1. Selection Sort ---------- */
const selectionSort: Algorithm = {
  id: 'selection-sort',
  title: 'Sắp xếp chọn (Selection Sort)',
  group: 'Sắp xếp',
  summary: 'Mỗi lượt tìm phần tử nhỏ nhất trong đoạn chưa sắp xếp [i..n] rồi hoán đổi đúng một lần về vị trí i.',
  problem: 'Cho dãy n số nguyên a[1..n]. Hãy sắp xếp dãy tăng dần bằng cách lần lượt chọn phần tử nhỏ nhất còn lại đưa về đầu đoạn chưa sắp xếp.',
  complexity: { time: 'O(n²)', space: 'O(1)', hint: 'Tối đa n - 1 phép hoán đổi' },
  code: [
    'for (int i = 1; i <= n - 1; i++) {',
    '    int minIdx = i;',
    '    for (int j = i + 1; j <= n; j++) {',
    '        if (a[j] < a[minIdx]) minIdx = j;',
    '    }',
    '    if (minIdx != i) swap(a[i], a[minIdx]);',
    '}',
  ],
  params: [
    { key: 'arr', label: 'Mảng cần sắp xếp', kind: 'list', value: '24 9 31 15 6 19', hint: '5–9 phần tử' },
  ],
  run: (p) => {
    const raw = parseList(p.arr, [24, 9, 31, 15, 6, 19], 10)
    const n = raw.length
    const a = [0, ...raw]
    const done: number[] = []
    let comparisons = 0
    let swaps = 0
    let writes = 0

    const view = (opts?: {
      i?: number
      j?: number
      minIdx?: number
      compare?: ArrayCompare
      swap?: ArraySwap
    }): ArrayView => {
      const pointers: ArrayView['pointers'] = []
      if (opts?.i !== undefined) pointers.push({ name: 'i', index: opts.i, tone: 'a' })
      if (opts?.minIdx !== undefined) pointers.push({ name: 'min', index: opts.minIdx, tone: 'c' })
      if (opts?.j !== undefined) pointers.push({ name: 'j', index: opts.j, tone: 'b' })
      return {
        values: a.slice(1),
        indexBase: 1,
        pointers,
        range: opts?.i !== undefined ? [opts.i, n] : [1, n],
        done: [...done],
        compare: opts?.compare,
        swap: opts?.swap,
      }
    }

    const steps: Step[] = [
      {
        line: 0,
        action: 'init',
        headline: `Bắt đầu Selection Sort trên ${n} phần tử`,
        note: 'Khác với Bubble Sort đổi chỗ liên tục, Selection Sort chỉ tìm vị trí nhỏ nhất rồi hoán đổi 1 lần cuối lượt.',
        metrics: { comparisons, swaps, writes, calls: 0 },
        vars: { n },
        array: view(),
      },
    ]

    for (let i = 1; i <= n - 1; i++) {
      let minIdx = i
      steps.push({
        line: 1,
        action: 'assign',
        headline: `Lượt ${i}: Giả sử minIdx = ${i} (a[${i}] = ${a[i]})`,
        note: `Quét đoạn chưa sắp xếp [${i}..${n}] để tìm giá trị nhỏ nhất.`,
        delta: [{ name: 'minIdx', after: String(minIdx) }],
        metrics: { comparisons, swaps, writes: ++writes, calls: 0 },
        vars: { i, minIdx, 'a[min]': a[minIdx] },
        array: view({ i, minIdx }),
      })

      for (let j = i + 1; j <= n; j++) {
        const smaller = a[j] < a[minIdx]
        const oldMin = minIdx
        steps.push({
          line: 3,
          action: 'compare',
          headline: `So sánh a[${j}] (${a[j]}) với a[${minIdx}] (${a[minIdx]})`,
          note: smaller
            ? `${a[j]} < ${a[minIdx]} → tìm thấy phần tử nhỏ hơn tại vị trí ${j}, cập nhật minIdx = ${j}.`
            : `${a[j]} >= ${a[minIdx]} → giữ nguyên minIdx = ${minIdx}.`,
          expr: { raw: 'a[j] < a[minIdx]', evaluated: `${a[j]} < ${a[minIdx]}`, result: smaller },
          question:
            i === 1 && j === 2
              ? {
                  prompt: `a[${j}] = ${a[j]} so với a[${minIdx}] = ${a[minIdx]}. minIdx có thay đổi không?`,
                  options: [`Có — cập nhật minIdx = ${j}`, `Không — giữ nguyên minIdx = ${minIdx}`],
                  correctIndex: smaller ? 0 : 1,
                  explanation: smaller
                    ? `Vì ${a[j]} < ${a[minIdx]} nên vị trí ${j} trở thành ứng viên nhỏ nhất mới.`
                    : `Vì ${a[j]} ≥ ${a[minIdx]} nên vị trí ${minIdx} vẫn nhỏ nhất.`,
                }
              : undefined,
          metrics: { comparisons: ++comparisons, swaps, writes, calls: 0 },
          vars: { i, j, minIdx: smaller ? j : minIdx },
          array: view({
            i,
            j,
            minIdx: oldMin,
            compare: {
              indices: [j, oldMin],
              label: smaller ? `${a[j]} < ${a[oldMin]} ✓` : `${a[j]} ≥ ${a[oldMin]}`,
              passed: smaller,
            },
          }),
        })
        if (smaller) {
          minIdx = j
          writes++
        }
      }

      if (minIdx !== i) {
        const vi = a[i]
        const vm = a[minIdx]
        ;[a[i], a[minIdx]] = [a[minIdx], a[i]]
        swaps++
        writes += 2
        steps.push({
          line: 5,
          action: 'swap',
          headline: `Đưa min = ${vm} về vị trí ${i}: swap(a[${i}], a[${minIdx}])`,
          note: `Hoán đổi ${vi} và ${vm}. Vị trí ${i} từ giờ cố định vĩnh viễn!`,
          reason: 'Mọi phần tử sau vị trí i đều lớn hơn hoặc bằng a[i].',
          delta: [
            { name: `a[${i}]`, before: String(vi), after: String(a[i]) },
            { name: `a[${minIdx}]`, before: String(vm), after: String(a[minIdx]) },
          ],
          metrics: { comparisons, swaps, writes, calls: 0 },
          vars: { i, minIdx },
          array: view({ i, minIdx, swap: { from: i, to: minIdx, label: `${vi} ↔ ${vm}` } }),
        })
      }
      done.push(i)
    }
    done.push(n)

    steps.push({
      line: 6,
      action: 'done',
      headline: `Hoàn tất Selection Sort (${comparisons} so sánh, chỉ ${swaps} hoán đổi)`,
      note: `Mảng đã tăng dần: [${a.slice(1).join(', ')}].`,
      metrics: { comparisons, swaps, writes, calls: 0 },
      vars: { n, so_sánh: comparisons, hoán_đổi: swaps },
      array: { values: a.slice(1), indexBase: 1, pointers: [], done: Array.from({ length: n }, (_, k) => k + 1) },
    })
    return steps
  },
}

/* ---------- 2. Insertion Sort ---------- */
const insertionSort: Algorithm = {
  id: 'insertion-sort',
  title: 'Sắp xếp chèn (Insertion Sort)',
  group: 'Sắp xếp',
  summary: 'Giữ phần bên trái [1..i-1] luôn đã sắp xếp; lấy key = a[i], dịch các phần tử lớn hơn key sang phải một ô rồi chèn key vào đúng khe.',
  problem: 'Cho dãy n số nguyên a[1..n]. Hãy sắp xếp dãy tăng dần bằng cách lần lượt chèn từng phần tử vào đúng vị trí trong đoạn đã sắp xếp đứng trước nó.',
  complexity: { time: 'O(n²) · O(n) gần sắp', space: 'O(1)', hint: 'Rất nhanh khi mảng gần có thứ tự' },
  code: [
    'for (int i = 2; i <= n; i++) {',
    '    int key = a[i], j = i - 1;',
    '    while (j >= 1 && a[j] > key) {',
    '        a[j + 1] = a[j];',
    '        j--;',
    '    }',
    '    a[j + 1] = key;',
    '}',
  ],
  params: [
    { key: 'arr', label: 'Mảng cần sắp xếp', kind: 'list', value: '18 7 25 12 4 21', hint: '5–9 phần tử' },
  ],
  run: (p) => {
    const raw = parseList(p.arr, [18, 7, 25, 12, 4, 21], 10)
    const n = raw.length
    const a = [0, ...raw]
    let comparisons = 0
    let swaps = 0
    let writes = 0

    const view = (opts?: {
      i?: number
      j?: number
      key?: number
      sortedCount?: number
      compare?: ArrayCompare
      inserted?: number
    }): ArrayView => {
      const pointers: ArrayView['pointers'] = []
      if (opts?.i !== undefined) pointers.push({ name: 'i', index: opts.i, tone: 'a' })
      if (opts?.j !== undefined && opts.j >= 1) pointers.push({ name: 'j', index: opts.j, tone: 'b' })
      const done = Array.from({ length: opts?.sortedCount ?? 1 }, (_, k) => k + 1)
      return {
        values: a.slice(1),
        indexBase: 1,
        pointers,
        done,
        found: opts?.inserted !== undefined ? [opts.inserted] : undefined,
        compare: opts?.compare,
        targetValue: opts?.key,
        targetLabel: opts?.key !== undefined ? `key = ${opts.key}` : undefined,
      }
    }

    const steps: Step[] = [
      {
        line: 0,
        action: 'init',
        headline: 'Phần tử đầu tiên a[1] coi như đã sắp xếp',
        note: 'Bắt đầu chèn từng phần tử từ i = 2 vào dãy tăng dần bên trái giống cách xếp bài trên tay.',
        metrics: { comparisons, swaps, writes, calls: 0 },
        vars: { n },
        array: view({ sortedCount: 1 }),
      },
    ]

    for (let i = 2; i <= n; i++) {
      const key = a[i]
      let j = i - 1
      writes += 2
      steps.push({
        line: 1,
        action: 'init',
        headline: `Rút thẻ key = a[${i}] = ${key}`,
        note: `Thanh mốc ngang ở độ cao ${key}. Ta tìm vị trí thích hợp cho ${key} trong đoạn đã sắp [1..${i - 1}].`,
        delta: [
          { name: 'key', after: String(key) },
          { name: 'j', after: String(j) },
        ],
        metrics: { comparisons, swaps, writes, calls: 0 },
        vars: { i, key, j },
        array: view({ i, j, key, sortedCount: i - 1 }),
      })

      while (j >= 1) {
        const gt = a[j] > key
        steps.push({
          line: 2,
          action: 'compare',
          headline: `Kiểm tra a[${j}] (${a[j]}) > key (${key})`,
          note: gt
            ? `${a[j]} > ${key} → dịch a[${j}] sang phải một ô để mở khe cho key.`
            : `${a[j]} <= ${key} → dừng dịch! Khe đúng để chèn key nằm ngay sau j (tại vị trí ${j + 1}).`,
          expr: { raw: 'a[j] > key', evaluated: `${a[j]} > ${key}`, result: gt },
          question:
            i === 2 && j === 1
              ? {
                  prompt: `a[${j}] = ${a[j]} và key = ${key}. Ta cần dịch a[${j}] sang phải hay dừng lại?`,
                  options: [`Dịch a[${j}] sang ô ${j + 1} vì ${a[j]} > ${key}`, `Dừng lại và chèn key vào ô ${j + 1}`],
                  correctIndex: gt ? 0 : 1,
                  explanation: gt
                    ? `Vì ${a[j]} > ${key}, phải đẩy ${a[j]} sang phải để nhường chỗ cho ${key}.`
                    : `Vì ${a[j]} ≤ ${key}, mọi phần tử bên trái nữa cũng ≤ ${key}, dừng vòng while ngay.`,
                }
              : undefined,
          metrics: { comparisons: ++comparisons, swaps, writes, calls: 0 },
          vars: { i, key, j },
          array: view({
            i,
            j,
            key,
            sortedCount: i - 1,
            compare: { indices: [j], label: gt ? `${a[j]} > ${key} → dịch phải` : `${a[j]} ≤ ${key} → dừng`, passed: !gt },
          }),
        })
        if (!gt) break
        const prevVal = a[j + 1]
        a[j + 1] = a[j]
        swaps++
        writes++
        steps.push({
          line: 3,
          action: 'assign',
          headline: `Dịch a[${j}] (${a[j]}) sang ô ${j + 1}`,
          note: `Gán a[${j + 1}] = ${a[j]} và lùi j về ${j - 1}.`,
          delta: [{ name: `a[${j + 1}]`, before: String(prevVal), after: String(a[j]) }],
          metrics: { comparisons, swaps, writes, calls: 0 },
          vars: { i, key, j: j - 1 },
          array: view({ i, j, key, sortedCount: i - 1 }),
        })
        j--
      }

      a[j + 1] = key
      writes++
      steps.push({
        line: 6,
        action: 'found',
        headline: `Chèn key = ${key} vào vị trí a[${j + 1}]`,
        note: `Đoạn [1..${i}] hiện đã tăng dần hoàn chỉnh.`,
        reason: `Bất biến vòng lặp: sau bước i = ${i}, tiền tố [1..${i}] luôn được sắp xếp.`,
        delta: [{ name: `a[${j + 1}]`, after: String(key) }],
        metrics: { comparisons, swaps, writes, calls: 0 },
        vars: { i, key, vị_trí_chèn: j + 1 },
        array: view({ sortedCount: i, inserted: j + 1 }),
      })
    }

    steps.push({
      line: 7,
      action: 'done',
      headline: `Hoàn tất Insertion Sort (${comparisons} so sánh, ${swaps} lượt dịch)`,
      note: `Mảng đã tăng dần: [${a.slice(1).join(', ')}].`,
      metrics: { comparisons, swaps, writes, calls: 0 },
      vars: { n, so_sánh: comparisons, dịch_chuyển: swaps },
      array: { values: a.slice(1), indexBase: 1, pointers: [], done: Array.from({ length: n }, (_, k) => k + 1) },
    })
    return steps
  },
}

/* ---------- 3. Merge Sort ---------- */
const mergeSort: Algorithm = {
  id: 'merge-sort',
  title: 'Sắp xếp trộn (Merge Sort)',
  group: 'Sắp xếp',
  summary: 'Chia để trị: liên tục chia đôi mảng đến khi mỗi đoạn còn 1 phần tử, sau đó trộn hai nửa tăng dần bằng hai con trỏ i, j.',
  problem: 'Cho dãy n số nguyên a[1..n]. Hãy sắp xếp dãy tăng dần theo chiến lược chia để trị: tách đôi dãy, sắp từng nửa rồi trộn hai nửa đã sắp thành một.',
  complexity: { time: 'O(n log n)', space: 'O(n)', hint: 'Luôn ổn định O(n log n) ở mọi trường hợp' },
  code: [
    'void mergeSort(int l, int r) {',
    '    if (l >= r) return;',
    '    int mid = (l + r) / 2;',
    '    mergeSort(l, mid);',
    '    mergeSort(mid + 1, r);',
    '    // Trộn 2 nửa [l..mid] và [mid+1..r]',
    '    merge(a, l, mid, r);',
    '}',
  ],
  params: [
    { key: 'arr', label: 'Mảng cần sắp xếp', kind: 'list', value: '34 12 25 8 19 5', hint: '4–8 phần tử' },
  ],
  run: (p) => {
    const raw = parseList(p.arr, [34, 12, 25, 8, 19, 5], 8)
    const n = raw.length
    const a = [0, ...raw]
    let comparisons = 0
    let writes = 0
    let calls = 0
    const steps: Step[] = [
      {
        line: 0,
        action: 'init',
        headline: `Bắt đầu Merge Sort trên [1..${n}]`,
        note: 'Mảng sẽ được chia nhỏ theo cây nhị phân rồi trộn ngược từ dưới lên.',
        metrics: { comparisons, swaps: 0, writes, calls },
        vars: { n },
        array: { values: a.slice(1), indexBase: 1, pointers: [], range: [1, n] },
      },
    ]

    const rec = (l: number, r: number, depth: number) => {
      calls++
      if (l >= r) return
      const mid = Math.floor((l + r) / 2)
      steps.push({
        line: 2,
        action: 'call',
        headline: `Chia đoạn [${l}..${r}] tại mid = ${mid}`,
        note: `Tách thành nửa trái [${l}..${mid}] và nửa phải [${mid + 1}..${r}] (độ sâu ${depth}).`,
        reason: 'Chia đôi cân bằng giúp chiều cao cây đệ quy chỉ bằng ⌈log₂ n⌉.',
        expr: { raw: '(l + r) / 2', evaluated: `(${l} + ${r}) / 2`, result: `= ${mid}` },
        metrics: { comparisons, swaps: 0, writes, calls, maxStackDepth: depth },
        vars: { l, mid, r, độ_sâu: depth },
        array: {
          values: a.slice(1),
          indexBase: 1,
          pointers: [
            { name: 'l', index: l, tone: 'a' },
            { name: 'mid', index: mid, tone: 'c' },
            { name: 'r', index: r, tone: 'b' },
          ],
          range: [l, r],
        },
      })

      rec(l, mid, depth + 1)
      rec(mid + 1, r, depth + 1)

      const left = a.slice(l, mid + 1)
      const right = a.slice(mid + 1, r + 1)
      const merged: number[] = []
      let i = 0
      let j = 0
      while (i < left.length && j < right.length) {
        comparisons++
        const takeLeft = left[i] <= right[j]
        steps.push({
          line: 6,
          action: 'compare',
          headline: `Trộn [${l}..${mid}] và [${mid + 1}..${r}]: so sánh ${left[i]} với ${right[j]}`,
          note: takeLeft
            ? `${left[i]} <= ${right[j]} → lấy ${left[i]} từ nửa trái đưa vào mảng trộn.`
            : `${left[i]} > ${right[j]} → lấy ${right[j]} từ nửa phải đưa vào mảng trộn.`,
          expr: { raw: 'L[i] <= R[j]', evaluated: `${left[i]} <= ${right[j]}`, result: takeLeft },
          metrics: { comparisons, swaps: 0, writes, calls },
          vars: { l, mid, r, chọn: takeLeft ? left[i] : right[j] },
          array: {
            values: a.slice(1),
            indexBase: 1,
            pointers: [
              { name: 'L', index: l + i, tone: 'a' },
              { name: 'R', index: mid + 1 + j, tone: 'b' },
            ],
            range: [l, r],
            compare: {
              indices: [l + i, mid + 1 + j],
              label: takeLeft ? `${left[i]} ≤ ${right[j]} → lấy trái` : `${left[i]} > ${right[j]} → lấy phải`,
              passed: takeLeft,
            },
          },
        })
        merged.push(takeLeft ? left[i++] : right[j++])
      }
      while (i < left.length) merged.push(left[i++])
      while (j < right.length) merged.push(right[j++])

      for (let k = 0; k < merged.length; k++) {
        a[l + k] = merged[k]
        writes++
      }
      steps.push({
        line: 6,
        action: 'return',
        headline: `Trộn xong đoạn [${l}..${r}] → [${merged.join(', ')}]`,
        note: `Ghi đè mảng đã trộn vào a[${l}..${r}]. Toàn bộ đoạn này đã tăng dần!`,
        reason: 'Mỗi tầng cây đệ quy trộn tổng cộng tối đa n phần tử, có log₂ n tầng nên tổng độ phức tạp là O(n log n).',
        metrics: { comparisons, swaps: 0, writes, calls },
        vars: { l, r },
        array: {
          values: a.slice(1),
          indexBase: 1,
          pointers: [],
          range: [l, r],
          done: Array.from({ length: r - l + 1 }, (_, k) => l + k),
        },
      })
    }

    rec(1, n, 1)

    steps.push({
      line: 7,
      action: 'done',
      headline: `Hoàn tất Merge Sort! (${comparisons} so sánh, ${writes} lần ghi)`,
      note: `Kết quả: [${a.slice(1).join(', ')}].`,
      metrics: { comparisons, swaps: 0, writes, calls },
      vars: { n, so_sánh: comparisons, lần_ghi: writes },
      array: { values: a.slice(1), indexBase: 1, pointers: [], done: Array.from({ length: n }, (_, k) => k + 1) },
    })
    return steps
  },
}

/* ---------- 4. Lower Bound ---------- */
const lowerBound: Algorithm = {
  id: 'lower-bound',
  title: 'Lower Bound (Tìm vị trí đầu tiên ≥ x)',
  group: 'Tìm kiếm & Mảng',
  summary: 'Tìm vị trí nhỏ nhất ans trong [1..n] sao cho a[ans] >= x. Khi a[mid] >= x ta lưu ans = mid rồi tiếp tục thu về bên trái r = mid - 1 để tìm vị trí sớm hơn.',
  problem: 'Cho dãy số nguyên không giảm a[1..n] (có thể có nhiều phần tử trùng nhau) và ngưỡng x. Hãy tìm vị trí đầu tiên có giá trị ≥ x.',
  complexity: { time: 'O(log n)', space: 'O(1)', hint: 'Ghi nhận ans = mid mỗi khi a[mid] >= x rồi tìm tiếp bên trái' },
  code: [
    'int l = 1, r = n, ans = -1;',
    'while (l <= r) {',
    '    int mid = (l + r) / 2;',
    '    if (a[mid] >= x) {',
    '        ans = mid;',
    '        r = mid - 1;',
    '    } else {',
    '        l = mid + 1;',
    '    }',
    '}',
    'return ans;',
  ],
  params: [
    { key: 'arr', label: 'Mảng (tự sắp xếp, có thể trùng)', kind: 'list', value: '3 7 12 12 12 18 25 31', hint: 'tối đa 14 phần tử' },
    { key: 'x', label: 'Ngưỡng x', kind: 'number', value: '12', min: -999, max: 999 },
  ],
  run: (p) => {
    const raw = parseList(p.arr, [3, 7, 12, 12, 12, 18, 25, 31]).sort((u, w) => u - w)
    const n = raw.length
    const a = [0, ...raw]
    const x = parseNum(p.x, 12, -999, 999)
    let l = 1
    let r = n
    let ans = -1
    let comparisons = 0
    let writes = 3

    const view = (opts?: { mid?: number; compare?: ArrayCompare; found?: number }): ArrayView => {
      const pointers: ArrayView['pointers'] = []
      if (l <= r) {
        pointers.push({ name: 'l', index: l, tone: 'a' }, { name: 'r', index: r, tone: 'b' })
      }
      if (opts?.mid !== undefined) pointers.push({ name: 'mid', index: opts.mid, tone: 'c' })
      return {
        values: raw,
        indexBase: 1,
        pointers,
        range: l <= r ? [l, r] : [2, 1],
        found: opts?.found !== undefined ? [opts.found] : ans !== -1 ? [ans] : undefined,
        compare: opts?.compare,
        targetValue: x,
        targetLabel: `ngưỡng ≥ ${x}`,
      }
    }

    const steps: Step[] = [
      {
        line: 0,
        action: 'init',
        headline: `Đặt đoạn tìm kiếm [1..${n}], ban đầu ans = -1`,
        note: `Tìm vị trí ĐẦU TIÊN có giá trị ≥ ${x}. Mỗi khi gặp phần tử đạt yêu cầu, ta lưu tạm vào ans rồi thử tìm tiếp bên trái.`,
        reason: 'Cách viết lưu biến ans trên đoạn đóng [l..r] rất dễ nhớ và áp dụng được ngay cho tìm kiếm nhị phân trên đáp án.',
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { x, l, r, ans },
        array: view(),
      },
    ]

    while (l <= r) {
      const mid = Math.floor((l + r) / 2)
      const ok = a[mid] >= x
      steps.push({
        line: 3,
        action: 'compare',
        headline: `Kiểm tra a[${mid}] (${a[mid]}) >= ${x}`,
        note: ok
          ? `${a[mid]} >= ${x}: vị trí ${mid} ĐẠT yêu cầu → lưu ans = ${mid} và thu r = ${mid - 1} để thử tìm vị trí nhỏ hơn.`
          : `${a[mid]} < ${x}: vị trí ${mid} và toàn bộ bên trái quá nhỏ → bỏ thẳng: l = ${mid + 1}.`,
        reason: ok
          ? 'Vì mảng tăng dần, ta không cần kiểm tra bên phải mid nữa mà dịch r = mid - 1 để tìm vị trí đầu tiên.'
          : 'Vì a[mid] < x nên chắc chắn đáp án chỉ có thể nằm từ mid + 1 trở đi.',
        expr: { raw: 'a[mid] >= x', evaluated: `a[${mid}] (${a[mid]}) >= ${x}`, result: ok },
        question:
          comparisons === 0
            ? {
                prompt: `a[${mid}] = ${a[mid]} ${ok ? '≥' : '<'} ${x}. Để tìm vị trí ĐẦU TIÊN ≥ ${x}, ta làm gì tiếp?`,
                options: [
                  `Lưu ans = ${mid} rồi thu sang trái: r = ${mid - 1}`,
                  `Bỏ nửa trái, dịch sang phải: l = ${mid + 1}`,
                ],
                correctIndex: ok ? 0 : 1,
                explanation: ok
                  ? `Vì a[${mid}] ≥ ${x}, ta ghi nhận ans = ${mid} rồi thử tìm vị trí sớm hơn ở bên trái (r = ${mid - 1}).`
                  : `Vì a[${mid}] < ${x}, vị trí ${mid} chưa đạt nên phải sang phải (l = ${mid + 1}).`,
              }
            : undefined,
        metrics: { comparisons: ++comparisons, swaps: 0, writes: ++writes, calls: 0 },
        vars: { x, l, r, mid, ans },
        array: view({
          mid,
          compare: { indices: [mid], label: ok ? `${a[mid]} ≥ ${x} → lưu ans=${mid}` : `${a[mid]} < ${x} → l=${mid + 1}`, passed: ok },
        }),
      })

      if (ok) {
        const oldAns = ans
        const oldR = r
        ans = mid
        r = mid - 1
        writes += 2
        steps.push({
          line: 5,
          action: 'assign',
          headline: `Cập nhật ans = ${ans}, thu biên phải r = ${oldR} → ${r}`,
          note: l <= r ? `Tìm tiếp trong đoạn [${l}..${r}] xem còn vị trí nào nhỏ hơn không.` : `Đoạn tìm kiếm đã rỗng (l = ${l} > r = ${r}).`,
          delta: [
            { name: 'ans', before: String(oldAns), after: String(ans) },
            { name: 'r', before: String(oldR), after: String(r) },
          ],
          metrics: { comparisons, swaps: 0, writes, calls: 0 },
          vars: { x, l, r, mid, ans },
          array: view(),
        })
      } else {
        const oldL = l
        l = mid + 1
        writes++
        steps.push({
          line: 7,
          action: 'assign',
          headline: `Đẩy biên trái: l = ${oldL} → ${l}`,
          note: l <= r ? `Thu hẹp miền xét còn [${l}..${r}].` : `Đoạn tìm kiếm đã rỗng (l = ${l} > r = ${r}).`,
          delta: [{ name: 'l', before: String(oldL), after: String(l) }],
          metrics: { comparisons, swaps: 0, writes, calls: 0 },
          vars: { x, l, r, mid, ans },
          array: view(),
        })
      }
    }

    steps.push({
      line: 10,
      action: 'found',
      headline: ans !== -1 ? `Lower Bound = vị trí ${ans} (a[${ans}] = ${a[ans]})` : `Mọi phần tử đều < ${x} → trả về -1`,
      note:
        ans !== -1
          ? `Vòng lặp kết thúc, ans = ${ans} chính là vị trí đầu tiên có giá trị ≥ ${x}.`
          : `Không có phần tử nào ≥ ${x} trong mảng.`,
      metrics: { comparisons, swaps: 0, writes, calls: 0 },
      vars: { x, l, r, kết_quả: ans },
      array: view({ found: ans !== -1 ? ans : undefined }),
    })
    return steps
  },
}

/* ---------- 5. Sliding Window ---------- */
const slidingWindow: Algorithm = {
  id: 'sliding-window',
  title: 'Cửa sổ trượt (Sliding Window)',
  group: 'Tìm kiếm & Mảng',
  summary: 'Tìm độ dài đoạn liên tiếp dài nhất có tổng ≤ S trong mảng số dương: mở rộng đầu phải r từ 1 đến n, khi tổng vượt S thì co đầu trái l lại.',
  problem: 'Cho dãy n số nguyên dương a[1..n] và giới hạn tổng S. Hãy tìm độ dài lớn nhất của một đoạn con liên tiếp a[l..r] có tổng không vượt quá S.',
  complexity: { time: 'O(n)', space: 'O(1)', hint: 'Cả l và r chỉ tiến sang phải tối đa n lần' },
  code: [
    'int l = 1, sum = 0, best = 0;',
    'for (int r = 1; r <= n; r++) {',
    '    sum += a[r];',
    '    while (sum > S) {',
    '        sum -= a[l];',
    '        l++;',
    '    }',
    '    best = max(best, r - l + 1);',
    '}',
  ],
  params: [
    { key: 'arr', label: 'Mảng số dương', kind: 'list', value: '4 2 6 3 1 5 2 4', hint: 'tối đa 12 phần tử' },
    { key: 's', label: 'Giới hạn tổng S', kind: 'number', value: '10', min: 1, max: 200 },
  ],
  run: (p) => {
    const raw = parseList(p.arr, [4, 2, 6, 3, 1, 5, 2, 4], 12).map((v) => Math.max(1, Math.abs(v)))
    const n = raw.length
    const a = [0, ...raw]
    const S = parseNum(p.s, 10, 1, 200)
    let l = 1
    let sum = 0
    let best = 0
    let bestRange: [number, number] = [1, 0]
    let comparisons = 0
    let writes = 3
    let askedShrink = false

    const view = (r: number, opts?: { compare?: ArrayCompare; found?: number[] }): ArrayView => ({
      values: raw,
      indexBase: 1,
      pointers: [
        ...(l <= n ? [{ name: 'l', index: l, tone: 'a' as const }] : []),
        ...(r >= 1 && r <= n ? [{ name: 'r', index: r, tone: 'b' as const }] : []),
      ],
      range: r >= l ? [l, r] : [2, 1],
      found: opts?.found,
      compare: opts?.compare,
    })

    const steps: Step[] = [
      {
        line: 0,
        action: 'init',
        headline: `Tìm đoạn liên tiếp dài nhất có tổng ≤ ${S}`,
        note: 'Khung màu xanh dưới chân mảng biểu diễn cửa sổ hiện tại [l..r].',
        reason: 'Vì mọi phần tử đều dương, mở r luôn làm tổng tăng và tăng l luôn làm tổng giảm (tính đơn điệu).',
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { S, l, sum, best },
        array: view(0),
      },
    ]

    for (let r = 1; r <= n; r++) {
      const prevSum = sum
      sum += a[r]
      writes++
      steps.push({
        line: 2,
        action: 'assign',
        headline: `Mở rộng đầu phải r = ${r}: cộng a[${r}] = ${a[r]} → sum = ${sum}`,
        note: `Cửa sổ hiện tại là [${l}..${r}] có tổng ${sum} (giới hạn S = ${S}).`,
        expr: { raw: 'sum += a[r]', evaluated: `${prevSum} + ${a[r]}`, result: `= ${sum}` },
        delta: [{ name: 'sum', before: String(prevSum), after: String(sum) }],
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { S, l, r, sum, best },
        array: view(r),
      })

      while (sum > S) {
        comparisons++
        const oldSum = sum
        const oldL = l
        steps.push({
          line: 3,
          action: 'compare',
          headline: `Tổng sum = ${sum} > S (${S}) → Phải co đầu trái l`,
          note: `Cửa sổ [${l}..${r}] vượt ngân sách ${S}. Bỏ a[${l}] = ${a[l]} và đẩy l sang ${l + 1}.`,
          expr: { raw: 'sum > S', evaluated: `${sum} > ${S}`, result: true },
          question:
            !askedShrink
              ? ((askedShrink = true),
                {
                  prompt: `Cửa sổ [${l}..${r}] có tổng ${sum} > ${S}. Bước tiếp theo làm gì?`,
                  options: [`Trừ a[${l}] = ${a[l]} và tăng l++`, `Dừng ngay vòng lặp for`],
                  correctIndex: 0,
                  explanation: `Vì tổng đang vượt ${S}, phải bỏ bớt phần tử ngoài cùng bên trái a[${l}] để cửa sổ hợp lệ trở lại.`,
                })
              : undefined,
          metrics: { comparisons, swaps: 0, writes, calls: 0 },
          vars: { S, l, r, sum, best },
          array: view(r, { compare: { indices: [l], label: `vượt ${S} → bỏ a[${l}]`, passed: false } }),
        })
        sum -= a[l]
        l++
        writes += 2
        steps.push({
          line: 5,
          action: 'assign',
          headline: `Co cửa sổ: l = ${oldL} → ${l}, sum = ${oldSum} → ${sum}`,
          note: `Cửa sổ mới [${l}..${r}] còn tổng ${sum}.`,
          delta: [
            { name: 'l', before: String(oldL), after: String(l) },
            { name: 'sum', before: String(oldSum), after: String(sum) },
          ],
          metrics: { comparisons, swaps: 0, writes, calls: 0 },
          vars: { S, l, r, sum, best },
          array: view(r),
        })
      }

      const len = r - l + 1
      const improved = len > best
      if (improved) {
        const oldBest = best
        best = len
        bestRange = [l, r]
        writes++
        steps.push({
          line: 7,
          action: 'found',
          headline: `Kỷ lục mới! Đoạn [${l}..${r}] dài ${best} (tổng ${sum} ≤ ${S})`,
          note: `Cập nhật best: ${oldBest} → ${best}.`,
          delta: [{ name: 'best', before: String(oldBest), after: String(best) }],
          metrics: { comparisons: ++comparisons, swaps: 0, writes, calls: 0 },
          vars: { S, l, r, sum, best },
          array: view(r, { found: Array.from({ length: len }, (_, k) => l + k) }),
        })
      }
    }

    steps.push({
      line: 8,
      action: 'done',
      headline:
        best > 0
          ? `Hoàn tất! Độ dài lớn nhất = ${best} (đoạn [${bestRange[0]}..${bestRange[1]}])`
          : `Hoàn tất! Không có đoạn nào có tổng ≤ ${S} (best = 0)`,
      note: `Mỗi phần tử chỉ vào cửa sổ 1 lần và rời cửa sổ tối đa 1 lần → tổng độ phức tạp O(n).`,
      metrics: { comparisons, swaps: 0, writes, calls: 0 },
      vars: { S, best },
      array: {
        values: raw,
        indexBase: 1,
        pointers: [],
        range: bestRange[1] >= bestRange[0] ? bestRange : [1, n],
        found: bestRange[1] >= bestRange[0] ? Array.from({ length: best }, (_, k) => bestRange[0] + k) : [],
      },
    })
    return steps
  },
}

/* ---------- 6. Prefix Sum ---------- */
const prefixSum: Algorithm = {
  id: 'prefix-sum',
  title: 'Mảng cộng dồn (Prefix Sum)',
  group: 'Tìm kiếm & Mảng',
  summary: 'Xây mảng pre[i] = pre[i - 1] + a[i] trong O(n) (chỉ số 1..n), sau đó trả lời mọi truy vấn tổng đoạn [l..r] trong O(1) bằng pre[r] - pre[l - 1].',
  problem: 'Cho dãy n số nguyên a[1..n] và một truy vấn đoạn [l..r]. Hãy tính nhanh tổng a[l] + a[l+1] + … + a[r] bằng kỹ thuật tiền xử lý mảng cộng dồn.',
  complexity: { time: 'O(n) dựng · O(1) truy vấn', space: 'O(n)', hint: 'Tổng a[l..r] = pre[r] - pre[l - 1]' },
  code: [
    'pre[0] = 0;',
    'for (int i = 1; i <= n; i++) {',
    '    pre[i] = pre[i - 1] + a[i];',
    '}',
    '// Truy vấn tổng đoạn [l..r]',
    'int ans = pre[r] - pre[l - 1];',
  ],
  params: [
    { key: 'arr', label: 'Mảng a[1..n]', kind: 'list', value: '3 1 4 2 5 2', hint: '4–8 phần tử' },
    { key: 'l', label: 'Đầu đoạn l', kind: 'number', value: '2', min: 1, max: 8 },
    { key: 'r', label: 'Cuối đoạn r', kind: 'number', value: '5', min: 1, max: 8 },
  ],
  run: (p) => {
    const raw = parseList(p.arr, [3, 1, 4, 2, 5, 2], 8)
    const n = raw.length
    const a = [0, ...raw]
    const l = Math.min(n, parseNum(p.l, 2, 1, n))
    const r = Math.max(l, Math.min(n, parseNum(p.r, Math.min(5, n), 1, n)))
    const pre = Array(n + 1).fill(0)
    let writes = 1

    const makeArrays = (opts?: { i?: number; query?: boolean }) => [
      {
        name: 'a[]',
        view: {
          values: [...raw],
          indexBase: 1,
          pointers: opts?.i !== undefined ? [{ name: 'i', index: opts.i, tone: 'a' as const }] : [],
          range: opts?.query ? ([l, r] as [number, number]) : undefined,
          found: opts?.query ? Array.from({ length: r - l + 1 }, (_, k) => l + k) : undefined,
        },
      },
      {
        name: 'pre[]',
        view: {
          values: [...pre],
          indexBase: 0,
          pointers: opts?.query
            ? [
                { name: 'l-1', index: l - 1, tone: 'a' as const },
                { name: 'r', index: r, tone: 'b' as const },
              ]
            : opts?.i !== undefined
              ? [{ name: 'i', index: opts.i, tone: 'c' as const }]
              : [],
          done: opts?.i !== undefined ? Array.from({ length: opts.i }, (_, k) => k) : opts?.query ? pre.map((_, k) => k) : [0],
          compare: opts?.query
            ? { indices: [l - 1, r] as [number, number], label: `${pre[r]} - ${pre[l - 1]} = ${pre[r] - pre[l - 1]}`, passed: true }
            : undefined,
        },
      },
    ]

    const steps: Step[] = [
      {
        line: 0,
        action: 'init',
        headline: 'Khởi tạo pre[0] = 0 (tổng của 0 phần tử đầu)',
        note: 'Mảng pre[] ở hàng dưới lưu tổng tích lũy từ a[1] đến a[i]. Đặt pre[0] = 0 để công thức pre[i] = pre[i - 1] + a[i] đúng ngay từ i = 1.',
        metrics: { comparisons: 0, swaps: 0, writes, calls: 0 },
        vars: { n, 'pre[0]': 0 },
        arrays: makeArrays(),
      },
    ]

    for (let i = 1; i <= n; i++) {
      pre[i] = pre[i - 1] + a[i]
      writes++
      steps.push({
        line: 2,
        action: 'assign',
        headline: `pre[${i}] = pre[${i - 1}] + a[${i}] = ${pre[i - 1]} + ${a[i]} = ${pre[i]}`,
        note: `Cột pre[${i}] lưu tổng từ a[1] đến a[${i}].`,
        expr: { raw: 'pre[i - 1] + a[i]', evaluated: `${pre[i - 1]} + ${a[i]}`, result: `= ${pre[i]}` },
        delta: [{ name: `pre[${i}]`, before: '0', after: String(pre[i]) }],
        metrics: { comparisons: 0, swaps: 0, writes, calls: 0 },
        vars: { i, [`a[${i}]`]: a[i], [`pre[${i}]`]: pre[i] },
        arrays: makeArrays({ i }),
      })
    }

    const ans = pre[r] - pre[l - 1]
    steps.push({
      line: 5,
      action: 'found',
      headline: `Truy vấn O(1) đoạn [${l}..${r}]: pre[${r}] - pre[${l - 1}] = ${ans}`,
      note: `Lấy tổng [1..${r}] (${pre[r]}) trừ đi phần thừa [1..${l - 1}] (${pre[l - 1]}) ra đúng tổng [${l}..${r}] = ${ans}.`,
      reason: 'Không cần vòng lặp cộng lại từng phần tử: dù có 10⁵ truy vấn thì mỗi truy vấn vẫn tốn đúng 1 phép trừ!',
      expr: { raw: 'pre[r] - pre[l - 1]', evaluated: `${pre[r]} - ${pre[l - 1]}`, result: `= ${ans}` },
      question: {
        prompt: `Để tính tổng các phần tử từ a[${l}] đến a[${r}], công thức đúng là gì?`,
        options: [`pre[${r}] - pre[${l - 1}] = ${ans}`, `pre[${r}] - pre[${l}] = ${pre[r] - pre[l]}`],
        correctIndex: 0,
        explanation: `pre[${r}] là tổng a[1..${r}], còn pre[${l - 1}] là tổng phần đứng trước l (a[1..${l - 1}]), nên trừ nhau cho đúng tổng a[${l}..${r}].`,
      },
      metrics: { comparisons: 0, swaps: 0, writes: ++writes, calls: 0 },
      vars: { l, r, [`pre[${r}]`]: pre[r], [`pre[${l - 1}]`]: pre[l - 1], ans },
      arrays: makeArrays({ query: true }),
    })

    return steps
  },
}

/* ---------- 7. Kadane's Algorithm ---------- */
const kadaneAlgo: Algorithm = {
  id: 'kadane',
  title: 'Kadane (Đoạn con tổng lớn nhất)',
  group: 'Tìm kiếm & Mảng',
  summary: 'Tại mỗi vị trí i từ 2 đến n, quyết định nối tiếp đoạn hiện tại (cur + a[i]) hay bỏ đoạn cũ bắt đầu lại từ a[i] nếu cur < 0.',
  problem: 'Cho dãy n số nguyên a[1..n] gồm cả số âm và số dương. Hãy tìm một đoạn con liên tiếp khác rỗng có tổng các phần tử lớn nhất.',
  complexity: { time: 'O(n)', space: 'O(1)', hint: 'Ý tưởng cốt lõi: tổng đoạn trước mà âm thì bỏ đi bắt đầu mới' },
  code: [
    'int cur = a[1], best = a[1];',
    'for (int i = 2; i <= n; i++) {',
    '    if (cur + a[i] > a[i]) cur = cur + a[i];',
    '    else cur = a[i]; // bắt đầu đoạn mới',
    '    best = max(best, cur);',
    '}',
  ],
  params: [
    { key: 'arr', label: 'Mảng (có số âm và dương)', kind: 'list', value: '-2 5 -3 7 -4 6 -5 2', hint: 'tối đa 12 phần tử' },
  ],
  run: (p) => {
    const raw = parseList(p.arr, [-2, 5, -3, 7, -4, 6, -5, 2], 12)
    const n = raw.length
    const a = [0, ...raw]
    let cur = a[1]
    let curL = 1
    let best = a[1]
    let bestL = 1
    let bestR = 1
    let comparisons = 0
    let writes = 2

    const steps: Step[] = [
      {
        line: 0,
        action: 'init',
        headline: `Khởi tạo tại a[1] = ${a[1]}: cur = ${cur}, best = ${best}`,
        note: 'Khung xanh dưới chân mảng biểu diễn đoạn đang kéo dài [curL..i].',
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { i: 1, cur, best },
        array: { values: raw, indexBase: 1, pointers: [{ name: 'i', index: 1, tone: 'c' }], range: [1, 1], targetValue: 0, targetLabel: 'mốc 0' },
      },
    ]

    for (let i = 2; i <= n; i++) {
      const extend = cur + a[i] > a[i]
      const oldCur = cur
      steps.push({
        line: 2,
        action: 'compare',
        headline: `Tại a[${i}] = ${a[i]}: Nối tiếp (${cur + a[i]}) hay Bắt đầu mới (${a[i]})?`,
        note: extend
          ? `Vì cur = ${cur} > 0 nên nối tiếp cho tổng ${cur + a[i]} lớn hơn đứng một mình (${a[i]}).`
          : `Vì cur = ${cur} ≤ 0 nên mang theo đoạn cũ chỉ làm giảm tổng → cắt bỏ đoạn cũ, bắt đầu mới từ vị trí ${i}!`,
        reason: extend
          ? 'Đoạn trước đang có tổng dương nên giữ lại giúp cộng thêm lợi ích cho a[i].'
          : 'Mọi đoạn tiền tố có tổng ≤ 0 đều vô ích cho các phần tử phía sau.',
        expr: { raw: 'cur + a[i] > a[i]', evaluated: `${cur} + (${a[i]}) = ${cur + a[i]} > ${a[i]}`, result: extend },
        question:
          i === 2
            ? {
                prompt: `Đang có cur = ${cur} và xét a[${i}] = ${a[i]}. Nên nối tiếp hay bắt đầu đoạn mới?`,
                options: [`Nối tiếp (tổng = ${cur + a[i]})`, `Bắt đầu đoạn mới từ a[${i}] = ${a[i]}`],
                correctIndex: extend ? 0 : 1,
                explanation: extend
                  ? `cur = ${cur} > 0 giúp tăng tổng lên ${cur + a[i]} > ${a[i]}.`
                  : `cur = ${cur} ≤ 0 làm giảm tổng nên bỏ đi và bắt đầu từ a[${i}] = ${a[i]}.`,
              }
            : undefined,
        metrics: { comparisons: ++comparisons, swaps: 0, writes, calls: 0 },
        vars: { i, 'a[i]': a[i], cur, best },
        array: {
          values: raw,
          indexBase: 1,
          pointers: [
            { name: 'curL', index: curL, tone: 'a' },
            { name: 'i', index: i, tone: 'c' },
          ],
          range: [curL, i],
          targetValue: 0,
          targetLabel: 'mốc 0',
          compare: { indices: [i], label: extend ? `nối tiếp → ${cur + a[i]}` : `cắt đoạn cũ → ${a[i]}`, passed: extend },
        },
      })

      if (extend) {
        cur = cur + a[i]
      } else {
        cur = a[i]
        curL = i
      }
      writes++

      if (cur > best) {
        const oldBest = best
        best = cur
        bestL = curL
        bestR = i
        writes++
        steps.push({
          line: 4,
          action: 'found',
          headline: `Kỷ lục mới! Đoạn [${bestL}..${bestR}] có tổng = ${best}`,
          note: `Cập nhật best: ${oldBest} → ${best}.`,
          delta: [
            { name: 'cur', before: String(oldCur), after: String(cur) },
            { name: 'best', before: String(oldBest), after: String(best) },
          ],
          metrics: { comparisons: ++comparisons, swaps: 0, writes, calls: 0 },
          vars: { i, cur, best },
          array: {
            values: raw,
            indexBase: 1,
            pointers: [
              { name: 'L', index: bestL, tone: 'a' },
              { name: 'R', index: bestR, tone: 'b' },
            ],
            range: [bestL, bestR],
            found: Array.from({ length: bestR - bestL + 1 }, (_, k) => bestL + k),
            targetValue: 0,
            targetLabel: 'mốc 0',
          },
        })
      }
    }

    steps.push({
      line: 5,
      action: 'done',
      headline: `Đoạn con tổng lớn nhất là [${bestL}..${bestR}] với tổng = ${best}`,
      note: `Chỉ cần 1 lần duyệt mảng O(n), không cần kiểm tra O(n²) cặp (l, r).`,
      metrics: { comparisons, swaps: 0, writes, calls: 0 },
      vars: { best, đoạn: `[${bestL}..${bestR}]` },
      array: {
        values: raw,
        indexBase: 1,
        pointers: [],
        range: [bestL, bestR],
        found: Array.from({ length: bestR - bestL + 1 }, (_, k) => bestL + k),
        targetValue: 0,
        targetLabel: 'mốc 0',
      },
    })
    return steps
  },
}

/* ---------- 8. Monotonic Stack ---------- */
const monotonicStack: Algorithm = {
  id: 'monotonic-stack',
  title: 'Ngăn xếp đơn điệu (Monotonic Stack)',
  group: 'Cấu trúc dữ liệu',
  summary: 'Tìm phần tử nhỏ hơn gần nhất bên trái cho mọi a[i]: giữ ngăn xếp luôn tăng dần, bật (pop) mọi phần tử ≥ a[i] vì chúng không bao giờ hữu ích nữa.',
  problem: 'Cho dãy n số nguyên a[1..n]. Với mỗi phần tử a[i], hãy tìm phần tử nhỏ hơn a[i] gần nhất nằm ở bên trái nó.',
  complexity: { time: 'O(n)', space: 'O(n)', hint: 'Mỗi phần tử chỉ được push 1 lần và pop tối đa 1 lần' },
  code: [
    'stack<int> st; // lưu giá trị tăng dần',
    'for (int i = 1; i <= n; i++) {',
    '    while (!st.empty() && st.top() >= a[i]) {',
    '        st.pop();',
    '    }',
    '    if (st.empty()) ans[i] = -1;',
    '    else ans[i] = st.top();',
    '    st.push(a[i]);',
    '}',
  ],
  params: [
    { key: 'arr', label: 'Mảng a[1..n]', kind: 'list', value: '6 2 5 4 5 1 6', hint: '5–9 phần tử' },
  ],
  run: (p) => {
    const raw = parseList(p.arr, [6, 2, 5, 4, 5, 1, 6], 10)
    const n = raw.length
    const a = [0, ...raw]
    const st: number[] = []
    const ans = Array(n + 1).fill(-1)
    let comparisons = 0
    let writes = 0

    const makeArrays = (i?: number, popped?: boolean, settled?: boolean) => {
      const views: { name: string; view: ArrayView }[] = [
        {
          name: 'a[]',
          view: {
            values: [...raw],
            indexBase: 1,
            pointers: i !== undefined ? [{ name: 'i', index: i, tone: 'c' }] : [],
            done: i !== undefined ? Array.from({ length: settled ? i : i - 1 }, (_, k) => k + 1) : Array.from({ length: n }, (_, k) => k + 1),
            found: settled && i !== undefined ? [i] : undefined,
          },
        },
        {
          name: 'Stack (tăng dần)',
          view: {
            values: st.length ? [...st] : [0],
            indexBase: 1,
            pointers: st.length ? [{ name: 'top', index: st.length, tone: popped ? 'b' : 'a' }] : [],
            found: !popped && st.length ? [st.length] : undefined,
            range: st.length ? [1, st.length] : [2, 1],
          },
        },
      ]
      return views
    }

    const steps: Step[] = [
      {
        line: 0,
        action: 'init',
        headline: 'Khởi tạo ngăn xếp đơn điệu rỗng',
        note: 'Hàng trên là mảng đầu vào a[1..n], hàng dưới là ngăn xếp st[] luôn duy trì thứ tự tăng dần từ đáy lên đỉnh.',
        reason: 'Nếu x đứng trước a[i] mà x ≥ a[i], thì với mọi phần tử phía sau a[i] vừa gần hơn vừa nhỏ hơn x → có thể xóa vĩnh viễn x!',
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { n, stack: '[]' },
        arrays: makeArrays(),
      },
    ]

    for (let i = 1; i <= n; i++) {
      while (st.length > 0 && st[st.length - 1] >= a[i]) {
        const top = st[st.length - 1]
        comparisons++
        steps.push({
          line: 2,
          action: 'compare',
          headline: `Đỉnh stack (${top}) >= a[${i}] (${a[i]}) → Bật ${top} khỏi stack!`,
          note: `${top} lớn hơn hoặc bằng ${a[i]} nên không thể là phần tử nhỏ hơn gần nhất cho a[${i}] hay bất kỳ phần tử nào sau này.`,
          expr: { raw: 'st.top() >= a[i]', evaluated: `${top} >= ${a[i]}`, result: true },
          question:
            i === 2 && st.length === 1
              ? {
                  prompt: `Đỉnh stack đang là ${top}, phần tử mới a[${i}] = ${a[i]}. Ta nên làm gì với ${top}?`,
                  options: [`Pop ${top} khỏi stack vì ${top} ≥ ${a[i]}`, `Giữ lại ${top} trong stack`],
                  correctIndex: 0,
                  explanation: `Vì ${top} ≥ ${a[i]}, phần tử ${a[i]} đứng sau (gần hơn) lại nhỏ hơn nên ${top} không bao giờ được chọn nữa.`,
                }
              : undefined,
          metrics: { comparisons, swaps: 0, writes, calls: 0 },
          vars: { i, 'a[i]': a[i], pop: top, stack: `[${st.join(', ')}]` },
          arrays: makeArrays(i, true),
        })
        st.pop()
        writes++
      }

      const foundVal = st.length > 0 ? st[st.length - 1] : -1
      ans[i] = foundVal
      st.push(a[i])
      writes += 2
      steps.push({
        line: 7,
        action: 'found',
        headline: `ans[${i}] = ${foundVal === -1 ? 'Không có (-1)' : foundVal} → Đẩy ${a[i]} vào stack`,
        note:
          foundVal === -1
            ? `Stack rỗng nên bên trái a[${i}] = ${a[i]} không có số nào nhỏ hơn.`
            : `Đỉnh stack hiện tại là ${foundVal} < ${a[i]} → chính là phần tử nhỏ hơn gần nhất bên trái!`,
        delta: [{ name: `ans[${i}]`, after: String(foundVal) }],
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { i, 'a[i]': a[i], [`ans[${i}]`]: foundVal, stack: `[${st.join(', ')}]` },
        arrays: makeArrays(i, false, true),
      })
    }

    steps.push({
      line: 8,
      action: 'done',
      headline: `Hoàn tất! Mảng kết quả ans = [${ans.slice(1).join(', ')}]`,
      note: `Mỗi phần tử chỉ vào và ra stack tối đa 1 lần nên dù có vòng while lồng trong for, tổng độ phức tạp vẫn là O(n).`,
      output: ans.slice(1).join(' '),
      metrics: { comparisons, swaps: 0, writes, calls: 0 },
      vars: { ans: `[${ans.slice(1).join(', ')}]` },
      arrays: makeArrays(undefined, false, true),
    })
    return steps
  },
}

/* ---------- 9. Monotonic Deque (Sliding Window Min / Max) ---------- */
function dequeCodeLines(isMax: boolean): string[] {
  return [
    `deque<int> dq; // lưu chỉ số, a[dq] ${isMax ? 'giảm dần' : 'tăng dần'}`,
    'for (int i = 1; i <= n; i++) {',
    '    while (!dq.empty() && dq.front() <= i - k)',
    '        dq.pop_front(); // quá hạn',
    `    while (!dq.empty() && a[dq.back()] ${isMax ? '<=' : '>='} a[i])`,
    `        dq.pop_back(); // loại ${isMax ? '≤' : '≥'} a[i]`,
    '    dq.push_back(i);',
    '    if (i >= k)',
    `        ans[i - k + 1] = a[dq.front()]; // ${isMax ? 'MAX' : 'MIN'}`,
    '}',
  ]
}

const monotonicDeque: Algorithm = {
  id: 'monotonic-deque',
  title: 'Deque tìm Min/Max đoạn tịnh tiến',
  group: 'Cấu trúc dữ liệu',
  summary:
    'Tìm giá trị nhỏ nhất (Min) hoặc lớn nhất (Max) trên mọi đoạn liên tiếp dài k trong O(n) bằng hàng đợi hai đầu (Deque đơn điệu) lưu chỉ số.',
  problem:
    'Cho dãy n số nguyên a[1..n] và độ dài cửa sổ k. Với mỗi đoạn tịnh tiến độ dài k từ trái sang phải ([1..k], [2..k+1], …, [n-k+1..n]), hãy tìm giá trị nhỏ nhất (Min) hoặc lớn nhất (Max) trong đoạn.',
  complexity: {
    time: 'O(n)',
    space: 'O(k)',
    hint: 'Mỗi chỉ số chỉ vào cuối deque 1 lần và rời đầu hoặc cuối deque tối đa 1 lần',
  },
  code: dequeCodeLines(false),
  getCode: (p) => dequeCodeLines(p.mode === 'max'),
  params: [
    {
      key: 'mode',
      label: 'Chế độ tìm kiếm',
      kind: 'select',
      value: 'min',
      options: [
        { value: 'min', label: 'Tìm Min (nhỏ nhất)', shortLabel: 'Min' },
        { value: 'max', label: 'Tìm Max (lớn nhất)', shortLabel: 'Max' },
      ],
    },
    {
      key: 'arr',
      label: 'Mảng a[1..n]',
      kind: 'list',
      value: '5 3 4 8 6 2 7 4',
      hint: '5–12 phần tử',
    },
    {
      key: 'k',
      label: 'Độ dài đoạn k',
      kind: 'number',
      value: '3',
      min: 1,
      max: 10,
    },
  ],
  run: (p) => {
    const isMax = p.mode === 'max'
    const modeLabel = isMax ? 'Max' : 'Min'
    const cmpOp = isMax ? '<=' : '>='
    const raw = parseList(p.arr, [5, 3, 4, 8, 6, 2, 7, 4], 12)
    const n = raw.length
    const a = [0, ...raw]
    const k = parseNum(p.k, Math.min(3, n), 1, n)
    const minVal = Math.min(...raw)
    const maxVal = Math.max(...raw)

    const dq: number[] = []
    const winCount = Math.max(0, n - k + 1)
    const ans: (number | null)[] = Array(winCount).fill(null)

    let comparisons = 0
    let writes = 0
    let askedPopFront = false
    let askedPopBack = false

    const formatDq = () => (dq.length ? `[${dq.map((idx) => `#${idx}(${a[idx]})`).join(', ')}]` : '[]')

    const buildAnswers = (activeWinIdx?: number): DequeAnswer[] =>
      ans.map((val, w) => ({
        window: `[${w + 1}..${w + k}]`,
        value: val,
        active: w === activeWinIdx,
      }))

    const makeArrayView = (
      i: number,
      opts?: { compare?: ArrayCompare; found?: number[]; hideFrontPointer?: boolean },
    ): ArrayView => {
      const winL = i > 0 ? Math.max(1, i - k + 1) : 1
      const winR = i > 0 ? i : n
      const pointers: ArrayView['pointers'] = []
      if (i > 0) pointers.push({ name: 'i', index: i, tone: 'c' })
      if (dq.length > 0 && !opts?.hideFrontPointer) {
        pointers.push({ name: 'front', index: dq[0], tone: 'a' })
      }
      return {
        values: raw,
        indexBase: 1,
        pointers,
        range: [winL, winR],
        found: opts?.found,
        compare: opts?.compare,
      }
    }

    const makeDequeView = (opts?: {
      popFrontIdx?: number
      popBackIdx?: number
      pushBackIdx?: number
      answerIdx?: number
      frontOp?: string
      backOp?: string
      activeWinIdx?: number
    }): DequeView => {
      const items: DequeItem[] = dq.map((idx, pos) => {
        let state: DequeItem['state'] = 'idle'
        if (opts?.popFrontIdx === idx) state = 'pop-front'
        else if (opts?.popBackIdx === idx) state = 'pop-back'
        else if (opts?.pushBackIdx === idx) state = 'push-back'
        else if (opts?.answerIdx === idx) state = 'answer'
        else if (pos === 0) state = 'front'
        return { index: idx, value: a[idx], state }
      })
      return {
        title: 'Deque',
        orderLabel: isMax ? 'giảm dần (Max)' : 'tăng dần (Min)',
        items,
        minVal,
        maxVal,
        capacity: Math.max(3, Math.min(k, n)),
        frontOp: opts?.frontOp,
        backOp: opts?.backOp,
        answers: buildAnswers(opts?.activeWinIdx),
        answerLabel: `${modeLabel} từng đoạn`,
      }
    }

    const steps: Step[] = [
      {
        line: 0,
        action: 'init',
        headline: `Tìm ${modeLabel} trên mọi đoạn tịnh tiến độ dài k = ${k}`,
        note: `Hàng trên là mảng a[1..${n}] với khung cửa sổ trượt [i-k+1..i]. Hàng dưới là Deque lưu chỉ số #idx, luôn giữ giá trị a[dq] ${isMax ? 'giảm dần' : 'tăng dần'} để a[dq.front()] luôn là ${modeLabel}!`,
        reason: `Lưu chỉ số thay vì giá trị giúp kiểm tra chính xác phần tử ở đầu deque đã trượt ra ngoài cửa sổ chưa (dq.front() <= i - k).`,
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { n, k, chế_độ: modeLabel, dq: '[]' },
        array: makeArrayView(0, { hideFrontPointer: true }),
        deque: makeDequeView(),
      },
    ]

    for (let i = 1; i <= n; i++) {
      const winL = Math.max(1, i - k + 1)

      // 1. Pop expired indices from the front of deque
      while (dq.length > 0 && dq[0] <= i - k) {
        const expired = dq[0]
        comparisons++
        const askFront = !askedPopFront
        askedPopFront = true
        steps.push({
          line: 2,
          action: 'compare',
          headline: `Chỉ số đầu deque #${expired} ≤ i - k (${i - k}) → Loại khỏi FRONT!`,
          note: `Cửa sổ hiện tại là [${winL}..${i}]. Phần tử a[${expired}] = ${a[expired]} đã nằm ngoài cửa sổ nên gọi dq.pop_front().`,
          reason: `Chỉ số hợp lệ phải nằm trong [${winL}..${i}]. Mọi chỉ số ≤ ${i - k} đều đã trượt qua khỏi đầu trái cửa sổ.`,
          expr: { raw: 'dq.front() <= i - k', evaluated: `${expired} <= ${i - k}`, result: true },
          question: askFront
            ? {
                prompt: `Đang xét i = ${i} (cửa sổ [${winL}..${i}]), đầu deque đang là chỉ số #${expired} (giá trị ${a[expired]}). Ta phải làm gì?`,
                options: [
                  `Gọi dq.pop_front() vì #${expired} nằm ngoài đoạn [${winL}..${i}]`,
                  `Giữ lại #${expired} vì giá trị ${a[expired]} vẫn tốt`,
                ],
                correctIndex: 0,
                explanation: `Dù a[${expired}] = ${a[expired]} có tối ưu đến đâu, vị trí #${expired} ≤ ${i - k} đã ra khỏi đoạn tịnh tiến [${winL}..${i}] nên bắt buộc phải loại ở FRONT.`,
              }
            : undefined,
          metrics: { comparisons, swaps: 0, writes, calls: 0 },
          vars: { i, 'a[i]': a[i], đoạn: `[${winL}..${i}]`, 'dq.front': `#${expired}`, dq: formatDq() },
          array: makeArrayView(i, {
            compare: { indices: [expired], label: `#${expired} ngoài đoạn → pop_front`, passed: false },
          }),
          deque: makeDequeView({
            popFrontIdx: expired,
            frontOp: `← pop_front(#${expired})`,
          }),
        })

        dq.shift()
        writes++
        steps.push({
          line: 3,
          action: 'assign',
          headline: `Đã loại #${expired} khỏi đầu deque (pop_front)`,
          note: dq.length
            ? `Đầu deque mới là #${dq[0]} (a[${dq[0]}] = ${a[dq[0]]}).`
            : `Deque tạm thời rỗng.`,
          delta: [{ name: 'dq.front', before: `#${expired}`, after: dq.length ? `#${dq[0]}` : 'rỗng' }],
          metrics: { comparisons, swaps: 0, writes, calls: 0 },
          vars: { i, 'a[i]': a[i], đoạn: `[${winL}..${i}]`, dq: formatDq() },
          array: makeArrayView(i),
          deque: makeDequeView(),
        })
      }

      // 2. Pop dominated elements from the back of deque to preserve monotonicity
      while (dq.length > 0 && (isMax ? a[dq[dq.length - 1]] <= a[i] : a[dq[dq.length - 1]] >= a[i])) {
        const backIdx = dq[dq.length - 1]
        const backVal = a[backIdx]
        comparisons++
        const askBack = !askedPopBack
        askedPopBack = true
        steps.push({
          line: 4,
          action: 'compare',
          headline: `Cuối deque a[${backIdx}] = ${backVal} ${cmpOp} a[${i}] = ${a[i]} → Loại ở BACK!`,
          note: `Phần tử a[${i}] = ${a[i]} vừa đứng sau (tồn tại lâu hơn) vừa ${isMax ? 'lớn hơn hoặc bằng' : 'nhỏ hơn hoặc bằng'} a[${backIdx}] = ${backVal} → gọi dq.pop_back().`,
          reason: `Từ giờ trở đi, bất kỳ cửa sổ nào chứa #${backIdx} cũng đều chứa #${i}, nên a[${backIdx}] không bao giờ có cơ hội làm ${modeLabel} nữa!`,
          expr: {
            raw: `a[dq.back()] ${cmpOp} a[i]`,
            evaluated: `${backVal} ${cmpOp} ${a[i]}`,
            result: true,
          },
          question: askBack
            ? {
                prompt: `Cuối deque có a[${backIdx}] = ${backVal}, phần tử mới a[${i}] = ${a[i]}. Vì sao ta loại #${backIdx} ở BACK?`,
                options: [
                  `Vì #${i} vừa mới hơn vừa ${isMax ? '≥' : '≤'} ${backVal}, nên #${backIdx} hết cơ hội làm ${modeLabel}`,
                  `Vì #${backIdx} đã nằm ngoài cửa sổ dài k = ${k}`,
                ],
                correctIndex: 0,
                explanation: `#${backIdx} vẫn trong cửa sổ, nhưng bị a[${i}] = ${a[i]} áp đảo hoàn toàn (${backVal} ${cmpOp} ${a[i]}) và lại hết hạn sớm hơn nên phải pop_back().`,
              }
            : undefined,
          metrics: { comparisons, swaps: 0, writes, calls: 0 },
          vars: { i, 'a[i]': a[i], đoạn: `[${winL}..${i}]`, 'dq.back': `#${backIdx}(${backVal})`, dq: formatDq() },
          array: makeArrayView(i, {
            compare: { indices: [backIdx, i], label: `${backVal} ${cmpOp} ${a[i]}`, passed: false },
          }),
          deque: makeDequeView({
            popBackIdx: backIdx,
            backOp: `pop_back(#${backIdx}) →`,
          }),
        })

        dq.pop()
        writes++
      }

      // 3. Push current index i to back of deque
      dq.push(i)
      writes++
      steps.push({
        line: 6,
        action: 'assign',
        headline: `Đẩy chỉ số #${i} (giá trị ${a[i]}) vào cuối deque`,
        note: `Deque hiện giữ tính đơn điệu ${isMax ? 'giảm dần' : 'tăng dần'}: ${formatDq()}.`,
        delta: [{ name: 'dq.back', after: `#${i}(${a[i]})` }],
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { i, 'a[i]': a[i], đoạn: `[${winL}..${i}]`, dq: formatDq() },
        array: makeArrayView(i),
        deque: makeDequeView({
          pushBackIdx: i,
          backOp: `← push_back(#${i})`,
        }),
      })

      // 4. Record answer once window has reached full size k
      if (i >= k) {
        const winIdx = i - k
        const bestIdx = dq[0]
        const bestVal = a[bestIdx]
        ans[winIdx] = bestVal
        writes++
        steps.push({
          line: 8,
          action: 'found',
          headline: `${modeLabel} đoạn [${winL}..${i}] = a[${bestIdx}] = ${bestVal}`,
          note: `Vì deque luôn ${isMax ? 'giảm dần' : 'tăng dần'}, đầu deque #${bestIdx} cho ngay kết quả ${modeLabel} = ${bestVal} trong O(1)!`,
          expr: {
            raw: 'ans[i - k + 1] = a[dq.front()]',
            evaluated: `ans[${winIdx + 1}] = a[${bestIdx}]`,
            result: `= ${bestVal}`,
          },
          delta: [{ name: `ans[${winIdx + 1}]`, after: String(bestVal) }],
          metrics: { comparisons, swaps: 0, writes, calls: 0 },
          vars: {
            i,
            đoạn: `[${winL}..${i}]`,
            'dq.front': `#${bestIdx}(${bestVal})`,
            [`ans[${winIdx + 1}]`]: bestVal,
            dq: formatDq(),
          },
          array: makeArrayView(i, { found: [bestIdx] }),
          deque: makeDequeView({
            answerIdx: bestIdx,
            activeWinIdx: winIdx,
          }),
        })
      }
    }

    const ansList = ans.map((v) => v ?? 0)
    steps.push({
      line: 9,
      action: 'done',
      headline: `Hoàn tất! ${modeLabel} trên ${winCount} đoạn dài ${k}: [${ansList.join(', ')}]`,
      note: `Mỗi chỉ số chỉ vào deque đúng 1 lần và ra khỏi deque tối đa 1 lần → tổng độ phức tạp O(n) thay vì O(n·k).`,
      output: ansList.join(' '),
      metrics: { comparisons, swaps: 0, writes, calls: 0 },
      vars: { n, k, chế_độ: modeLabel, ans: `[${ansList.join(', ')}]` },
      array: {
        values: raw,
        indexBase: 1,
        pointers: [],
        range: [1, n],
      },
      deque: makeDequeView(),
    })

    return steps
  },
}

/* ---------- 10. Binary Search on Answer (Cắt gỗ — EKO) ---------- */
const binarySearchAnswer: Algorithm = {
  id: 'binary-search-answer',
  title: 'Tìm kiếm nhị phân đáp án (Cắt gỗ)',
  group: 'Tìm kiếm & Mảng',
  topic: 'Tìm kiếm nhị phân',
  level: 'Trung bình',
  visualKind: 'Mảng 3D + Trục đáp án',
  tags: [
    'binary search on answer',
    'tim kiem nhi phan dap an',
    'chat nhi phan dap an',
    'cat go',
    'eko',
    'don dieu',
  ],
  summary:
    'Chặt nhị phân trên miền đáp án H ∈ [0..maxH]: đặt lưỡi cưa ở độ cao mid, kiểm tra tổng gỗ cắt được có ≥ M không rồi thu hẹp một nửa khoảng tìm kiếm.',
  problem:
    'Cho n cây gỗ có chiều cao h[1..n] và cần thu hoạch ít nhất M mét gỗ. Khi đặt lưỡi cưa ở độ cao H, phần ngọn cao hơn H của mỗi cây sẽ bị cắt (thu h[i] - H mét gỗ nếu h[i] > H). Hãy tìm độ cao đặt cưa H lớn nhất sao cho tổng lượng gỗ thu được ≥ M.',
  complexity: {
    time: 'O(n log maxH)',
    space: 'O(1)',
    hint: 'H càng cao thì lượng gỗ thu được càng giảm (đơn điệu) → chặt nhị phân được trên H',
  },
  code: [
    'long long l = 0, r = maxH, ans = 0;',
    'while (l <= r) {',
    '  long long mid = (l + r) / 2;',
    '  long long wood = 0;',
    '  for (int i = 1; i <= n; i++)',
    '    wood += max(0LL, h[i] - mid);',
    '  if (wood >= M) {',
    '    ans = mid;',
    '    l = mid + 1; // nâng cưa',
    '  } else {',
    '    r = mid - 1; // hạ cưa',
    '  }',
    '}',
  ],
  params: [
    {
      key: 'arr',
      label: 'Chiều cao các cây h[1..n]',
      kind: 'list',
      value: '20 15 10 17 12 18',
      hint: '4–10 cây gỗ (số dương)',
    },
    {
      key: 'm',
      label: 'Lượng gỗ cần thu M',
      kind: 'number',
      value: '20',
      min: 1,
      max: 500,
    },
  ],
  run: (p) => {
    const raw = parseList(p.arr, [20, 15, 10, 17, 12, 18], 10).map((v) => Math.max(1, Math.abs(v)))
    const n = raw.length
    const maxH = Math.max(...raw)
    const M = parseNum(p.m, 20, 1, 500)

    let l = 0
    let r = maxH
    let ans = 0
    let foundAny = false
    let bestWood = 0
    let comparisons = 0
    let writes = 3
    const probes: AnswerProbe[] = []
    let askedOk = false
    let askedFail = false

    const woodAt = (H: number) => {
      let total = 0
      const cutIndices: number[] = []
      const pieces: number[] = []
      for (let idx = 0; idx < n; idx++) {
        if (raw[idx] > H) {
          const piece = raw[idx] - H
          total += piece
          cutIndices.push(idx + 1)
          pieces.push(piece)
        }
      }
      return { total, cutIndices, pieces }
    }

    const makeArrayView = (opts?: {
      sawH?: number
      sawLabel?: string
      found?: number[]
      cutIndices?: number[]
    }): ArrayView => ({
      values: raw,
      indexBase: 1,
      pointers: [],
      targetValue: opts?.sawH,
      targetLabel: opts?.sawLabel,
      found: opts?.found,
      done: opts?.cutIndices,
    })

    const makeRuler = (opts?: {
      mid?: number
      status?: AnswerSpaceView['status']
      statusLabel?: string
    }): AnswerSpaceView => ({
      title: `Trục đáp án H ∈ [0..${maxH}]`,
      min: 0,
      max: maxH,
      l,
      r,
      mid: opts?.mid,
      ans: foundAny ? ans : undefined,
      status: opts?.status,
      statusLabel: opts?.statusLabel,
      probes: [...probes],
    })

    const steps: Step[] = [
      {
        line: 0,
        action: 'init',
        headline: `Tìm độ cao đặt cưa H lớn nhất để thu ≥ ${M} mét gỗ`,
        note: `Hàng trên là ${n} cây gỗ h[1..${n}] (cao nhất maxH = ${maxH}). Hàng dưới là trục đáp án H ∈ [0..${maxH}].`,
        reason:
          'Tính đơn điệu: đặt cưa H càng cao thì lượng gỗ thu được càng ít (✓✓✓… | ✗✗✗…), nên có thể chặt nhị phân trực tiếp trên đáp án H!',
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { M, l, r, maxH, ans },
        array: makeArrayView(),
        answerSpace: makeRuler(),
      },
    ]

    while (l <= r) {
      const mid = Math.floor((l + r) / 2)
      const { total: wood, cutIndices, pieces } = woodAt(mid)
      writes++

      steps.push({
        line: 2,
        action: 'assign',
        headline: `Thử đặt lưỡi cưa tại mid = (${l} + ${r}) / 2 = ${mid}`,
        note:
          cutIndices.length > 0
            ? `Mặt phẳng lưỡi cưa ngang H = ${mid} cắt qua ${cutIndices.length} cây cao hơn ${mid}.`
            : `Không có cây nào cao hơn ${mid} nên không cắt được gỗ.`,
        expr: { raw: 'mid = (l + r) / 2', evaluated: `(${l} + ${r}) / 2`, result: `= ${mid}` },
        delta: [{ name: 'mid', after: String(mid) }],
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { M, l, r, mid, ans: foundAny ? ans : '—' },
        array: makeArrayView({ sawH: mid, sawLabel: `cưa H = ${mid}` }),
        answerSpace: makeRuler({ mid, status: 'checking', statusLabel: 'đang cắt thử…' }),
      })

      const ok = wood >= M
      comparisons++
      const existingProbe = probes.find((pr) => pr.value === mid)
      if (!existingProbe) probes.push({ value: mid, ok })

      const pieceDesc = pieces.length > 0 ? `${pieces.join(' + ')} = ${wood}` : '0'
      const askThisOk = ok && !askedOk
      const askThisFail = !ok && !askedFail
      if (askThisOk) askedOk = true
      if (askThisFail) askedFail = true

      steps.push({
        line: 6,
        action: 'compare',
        headline: ok
          ? `H = ${mid} thu ${wood} ≥ ${M} mét gỗ (ĐẠT ✓) → Lưu ans và thử nâng cưa!`
          : `H = ${mid} chỉ thu ${wood} < ${M} mét gỗ (THIẾU ✗) → Phải hạ cưa xuống!`,
        note: `Tổng gỗ cắt từ các cây cao hơn ${mid}: ${pieceDesc} mét (yêu cầu ≥ ${M}).`,
        reason: ok
          ? `Vì H = ${mid} đã đủ gỗ, mọi H < ${mid} chắc chắn cũng đủ nhưng thấp hơn → chỉ cần tìm cao hơn ở [${mid + 1}..${r}].`
          : `Vì H = ${mid} đã thiếu gỗ, mọi H > ${mid} chắc chắn càng ít gỗ hơn → bỏ nửa phải, tìm ở [${l}..${mid - 1}].`,
        expr: { raw: 'wood >= M', evaluated: `${wood} >= ${M}`, result: ok },
        question: askThisOk
          ? {
              prompt: `Đặt cưa H = ${mid} thu được ${wood} ≥ ${M} mét gỗ. Để tìm H lớn nhất, ta cập nhật khoảng tìm kiếm thế nào?`,
              options: [
                `Lưu ans = ${mid} và nâng cưa: l = ${mid + 1}`,
                `Hạ cưa xuống: r = ${mid - 1}`,
              ],
              correctIndex: 0,
              explanation: `H = ${mid} đã đạt yêu cầu nên ta ghi nhận ans = ${mid}, rồi thử các độ cao lớn hơn bằng cách đặt l = mid + 1.`,
            }
          : askThisFail
            ? {
                prompt: `Đặt cưa H = ${mid} chỉ thu được ${wood} < ${M} mét gỗ. Bước tiếp theo là gì?`,
                options: [
                  `Hạ lưỡi cưa xuống để lấy thêm gỗ: r = ${mid - 1}`,
                  `Nâng lưỡi cưa lên: l = ${mid + 1}`,
                ],
                correctIndex: 0,
                explanation: `Nâng cưa cao hơn chỉ làm lượng gỗ giảm thêm. Muốn đủ ${M} mét gỗ, bắt buộc hạ cưa xuống: r = mid - 1.`,
              }
            : undefined,
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { M, l, r, mid, wood, ans: foundAny ? ans : '—' },
        array: makeArrayView({
          sawH: mid,
          sawLabel: `H=${mid} → ${wood}m`,
          found: ok ? cutIndices : undefined,
        }),
        answerSpace: makeRuler({
          mid,
          status: ok ? 'ok' : 'fail',
          statusLabel: ok ? `${wood} ≥ ${M} ✓` : `${wood} < ${M} ✗`,
        }),
      })

      if (ok) {
        const oldAns = foundAny ? String(ans) : '0'
        const oldL = l
        ans = mid
        foundAny = true
        bestWood = wood
        l = mid + 1
        writes += 2
        steps.push({
          line: 8,
          action: 'found',
          headline: `Cập nhật ans = ${ans} và thu hẹp sang phải: [${l}..${r}]`,
          note:
            l <= r
              ? `Tiếp tục kiểm tra xem có thể nâng lưỡi cưa cao hơn ${ans} trong [${l}..${r}] không.`
              : `Khoảng tìm kiếm rỗng (l = ${l} > r = ${r}) → chuẩn bị kết thúc!`,
          delta: [
            { name: 'ans', before: oldAns, after: String(ans) },
            { name: 'l', before: String(oldL), after: String(l) },
          ],
          metrics: { comparisons, swaps: 0, writes, calls: 0 },
          vars: { M, l, r, ans, gỗ_tốt_nhất: bestWood },
          array: makeArrayView({
            sawH: ans,
            sawLabel: `ans = ${ans}`,
            found: cutIndices,
          }),
          answerSpace: makeRuler(),
        })
      } else {
        const oldR = r
        r = mid - 1
        writes++
        steps.push({
          line: 10,
          action: 'branch',
          headline: `Bỏ nửa phải [${mid}..${oldR}] → Thu hẹp sang trái: [${l}..${r}]`,
          note:
            l <= r
              ? `Mọi độ cao ≥ ${mid} đều thiếu gỗ. Tiếp tục tìm trong [${l}..${r}].`
              : `Khoảng tìm kiếm rỗng (l = ${l} > r = ${r}) → chuẩn bị kết thúc!`,
          delta: [{ name: 'r', before: String(oldR), after: String(r) }],
          metrics: { comparisons, swaps: 0, writes, calls: 0 },
          vars: { M, l, r, ans: foundAny ? ans : '—' },
          array: makeArrayView({ sawH: foundAny ? ans : undefined, sawLabel: foundAny ? `ans = ${ans}` : undefined }),
          answerSpace: makeRuler(),
        })
      }
    }

    const finalCut = woodAt(ans)
    steps.push({
      line: 12,
      action: 'done',
      headline: foundAny
        ? `Hoàn tất! Độ cao đặt cưa lớn nhất H = ${ans} (thu ${bestWood} ≥ ${M} mét gỗ)`
        : `Không đủ gỗ! Ngay cả khi H = 0 tổng gỗ (${woodAt(0).total}) vẫn < ${M}`,
      note: foundAny
        ? `Chỉ cần ${probes.length} lần thử trên trục [0..${maxH}] để tìm đúng ranh giới đơn điệu (✓ | ✗), thay vì duyệt tuyến tính từng độ cao!`
        : `Tổng chiều cao tất cả cây nhỏ hơn yêu cầu M = ${M}.`,
      output: foundAny ? String(ans) : '-1',
      metrics: { comparisons, swaps: 0, writes, calls: 0 },
      vars: { M, ans: foundAny ? ans : -1, gỗ_thu_được: foundAny ? bestWood : woodAt(0).total },
      array: makeArrayView({
        sawH: foundAny ? ans : 0,
        sawLabel: foundAny ? `Tối ưu H = ${ans}` : 'H = 0',
        found: foundAny ? finalCut.cutIndices : undefined,
      }),
      answerSpace: makeRuler({
        mid: foundAny ? ans : undefined,
        status: 'done',
        statusLabel: foundAny ? `Tối ưu (${bestWood} ≥ ${M})` : undefined,
      }),
    })

    return steps
  },
}

export const batchAAlgorithms: Algorithm[] = [
  lowerBound,
  binarySearchAnswer,
  slidingWindow,
  prefixSum,
  kadaneAlgo,
  selectionSort,
  insertionSort,
  mergeSort,
  monotonicStack,
  monotonicDeque,
]
