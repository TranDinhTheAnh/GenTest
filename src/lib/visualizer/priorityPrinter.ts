import {
  parseList,
  parseNum,
  type Algorithm,
  type PrinterDoc,
  type PrinterDocState,
  type PrinterGroupSummary,
  type PrinterStackItem,
  type PrinterView,
  type Step,
} from './types'

type DocItem = {
  p: number
  idx: number
}

const DEFAULT_ARR = [3, 5, 4, 5, 3, 4, 3, 5]
const DEFAULT_M = 1

function optimalCodeLines(): string[] {
  return [
    'sort(a + 1, a + n + 1, cmp); // p giảm dần, idx tăng dần',
    'int cur = 0, ans = 0, l = 1;',
    'while (l <= n && a[l].p > target) {',
    '    int r = l; stack<int> st;',
    '    while (r <= n && a[r].p == a[l].p) st.push(a[r++].idx);',
    '    int next_cur = st.top();',
    '    while (!st.empty()) {',
    '        if (st.top() < cur) { next_cur = st.top(); break; }',
    '        st.pop();',
    '    }',
    '    ans += (r - l); cur = next_cur; l = r;',
    '}',
    '// Đếm trong nhóm p == target theo vòng tròn từ sau cur',
    'while (l <= n && a[l].p == target) {',
    '    int pos = a[l++].idx;',
    '    if (m > cur ? (pos > cur && pos <= m) : (pos > cur || pos <= m))',
    '        ans++;',
    '}',
  ]
}

function queueCodeLines(): string[] {
  return [
    'queue<pair<int,int>> q; // (p[i], i)',
    'sort(sorted_p + 1, sorted_p + n + 1, greater<int>());',
    'int ptr = 1, printed = 0;',
    'while (!q.empty()) {',
    '    auto [pri, id] = q.front(); q.pop();',
    '    if (pri == sorted_p[ptr]) {',
    '        printed++; ptr++;',
    '        if (id == m) return printed;',
    '    } else {',
    '        q.push({pri, id}); // đẩy xuống cuối hàng',
    '    }',
    '}',
  ]
}

function buildOptimalSteps(raw: number[], m: number): Step[] {
  const n = raw.length
  const p = [0, ...raw]
  const target = p[m]

  const sorted: DocItem[] = raw
    .map((val, i) => ({ p: val, idx: i + 1 }))
    .sort((x, y) => (x.p !== y.p ? y.p - x.p : x.idx - y.idx))

  // Build ordered unique priority groups >= target for the bottom strip
  const groupDefs: { p: number; indices: number[] }[] = []
  for (const item of sorted) {
    if (item.p < target) break
    const last = groupDefs[groupDefs.length - 1]
    if (last && last.p === item.p) last.indices.push(item.idx)
    else groupDefs.push({ p: item.p, indices: [item.idx] })
  }

  let cur = 0
  let ans = 0
  let l = 0
  let comparisons = 0
  let writes = 0

  const printedDocs = new Map<number, number>() // idx -> order (or 0 if group-printed)
  const doneGroups = new Set<number>()
  let askedStackRule = false
  let askedWrapRule = false

  const makeGroups = (activeP?: number, targetActive = false): PrinterGroupSummary[] =>
    groupDefs.slice(0, 5).map((g) => ({
      p: g.p,
      count: g.indices.length,
      indices: g.indices,
      state: doneGroups.has(g.p)
        ? 'done'
        : targetActive && g.p === target
          ? 'target'
          : activeP === g.p
            ? 'active'
            : 'pending',
    }))

  const makePrinter = (opts?: {
    groupIndices?: number[]
    activeIdx?: number
    selectedIdx?: number
    countedIndices?: number[]
    skippedIndices?: number[]
    stack?: PrinterStackItem[]
    stackLabel?: string
    activeP?: number
    targetActive?: boolean
    arcFrom?: number
    arcTo?: number
    arcHighlight?: boolean
    title?: string
  }): PrinterView => {
    const groupSet = new Set(opts?.groupIndices ?? [])
    const countedSet = new Set(opts?.countedIndices ?? [])
    const skippedSet = new Set(opts?.skippedIndices ?? [])

    const docs: PrinterDoc[] = raw.map((val, i) => {
      const idx = i + 1
      let state: PrinterDocState = 'idle'
      if (printedDocs.has(idx)) state = 'printed'
      if (groupSet.has(idx)) state = 'group'
      if (skippedSet.has(idx)) state = 'skipped'
      if (countedSet.has(idx)) state = 'counted'
      if (opts?.selectedIdx === idx) state = 'selected'
      if (opts?.activeIdx === idx) state = 'active'
      return {
        idx,
        p: val,
        state,
        printOrder: printedDocs.get(idx) || undefined,
        isTarget: idx === m,
      }
    })

    return {
      mode: 'optimal',
      title: opts?.title ?? `Vòng tròn tài liệu (m = #${m}, target = ${target})`,
      docs,
      m,
      cur,
      ans,
      currentPriority: opts?.activeP,
      arcFrom: opts?.arcFrom,
      arcTo: opts?.arcTo,
      arcHighlight: opts?.arcHighlight,
      stack: opts?.stack ?? [],
      stackLabel: opts?.stackLabel ?? 'stack<int> st',
      groups: makeGroups(opts?.activeP, opts?.targetActive),
    }
  }

  const steps: Step[] = [
    {
      line: 0,
      action: 'init',
      headline: `Vòng tròn tài liệu — tìm thứ tự in của #${m} (ưu tiên target = ${target})`,
      note: `Mỗi khối đứng trên vòng tròn là một tài liệu (chiều cao = độ ưu tiên p). Kim giữa vòng tròn là con trỏ cur chỉ vị trí vừa in xong (ban đầu cur = 0 ở mốc START).`,
      reason:
        'Đưa phần tử đầu xuống cuối hàng thực chất là giữ nguyên vòng tròn 1 → n → 1 và chỉ xoay con trỏ cur theo chiều kim đồng hồ qua từng nhóm ưu tiên giảm dần.',
      metrics: { comparisons, swaps: 0, writes, calls: 0 },
      vars: { n, m, target, cur: 0, ans: 0 },
      printer: makePrinter(),
    },
  ]

  // Process groups with priority > target
  while (l < n && sorted[l].p > target) {
    const groupP = sorted[l].p
    let r = l
    const st: number[] = []
    const groupIndices: number[] = []

    while (r < n && sorted[r].p === groupP) {
      groupIndices.push(sorted[r].idx)
      r++
    }
    const groupLen = r - l

    for (let k = 0; k < groupIndices.length; k++) {
      const idxVal = groupIndices[k]
      st.push(idxVal)
      writes++
      const stackItems: PrinterStackItem[] = st.map((id, pos) => ({
        idx: id,
        state: pos === st.length - 1 ? 'push' : 'idle',
        label: pos === st.length - 1 ? 'push' : undefined,
      }))
      steps.push({
        line: 4,
        action: 'assign',
        headline: `Nhóm p = ${groupP}: đẩy vị trí #${idxVal} lên đỉnh stack st`,
        note: `Các tài liệu cùng độ ưu tiên ${groupP} trên vòng tròn là {${groupIndices.join(', ')}}. Đẩy lần lượt theo chỉ số tăng dần nên đỉnh stack luôn là vị trí lớn nhất của nhóm.`,
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { nhóm_p: groupP, cur, ans, st: `[${st.join(', ')}]` },
        printer: makePrinter({
          groupIndices,
          activeIdx: idxVal,
          activeP: groupP,
          stack: stackItems,
          stackLabel: `st (nhóm p = ${groupP})`,
        }),
      })
    }

    let nextCur = st[st.length - 1]
    writes++
    const topVal = st[st.length - 1]

    steps.push({
      line: 5,
      action: 'assign',
      headline: `Mặc định next_cur = st.top() = #${nextCur}`,
      note:
        cur === 0
          ? `Do cur = 0 (chưa in nhóm nào), máy quét từ mốc START đi hết nhóm ${groupP} và dừng ở vị trí lớn nhất #${nextCur}.`
          : `Gán tạm next_cur = #${topVal}. Tiếp theo pop dần từ đỉnh stack để tìm vị trí LỚN NHẤT nhỏ hơn cur = #${cur}.`,
      question:
        !askedStackRule && cur > 0 && st.length >= 2
          ? {
              prompt: `Khi nhóm p = ${groupP} có vị trí [${groupIndices.join(', ')}] và cur = #${cur}, tài liệu nào được in cuối cùng?`,
              options: [
                'Vị trí lớn nhất của nhóm',
                'Vị trí lớn nhất nhỏ hơn cur (nếu có), ngược lại lấy lớn nhất',
                'Vị trí nhỏ nhất lớn hơn cur',
              ],
              correctIndex: 1,
              explanation:
                'Máy quét vòng tròn bắt đầu ngay sau cur: đi hết phần > cur trước rồi quay vòng qua phần < cur, nên phần tử cuối cùng là max < cur (nếu có).',
            }
          : undefined,
      metrics: { comparisons, swaps: 0, writes, calls: 0 },
      vars: { nhóm_p: groupP, cur, next_cur: nextCur, st: `[${st.join(', ')}]` },
      printer: makePrinter({
        groupIndices,
        selectedIdx: nextCur,
        activeP: groupP,
        arcFrom: cur,
        arcTo: nextCur,
        stack: st.map((id, pos) => ({
          idx: id,
          state: pos === st.length - 1 ? 'top' : 'idle',
          label: pos === st.length - 1 ? 'top' : undefined,
        })),
        stackLabel: `st (tìm < cur=#${cur})`,
      }),
    })
    if (cur > 0 && st.length >= 2) askedStackRule = true

    while (st.length > 0) {
      const top = st[st.length - 1]
      comparisons++
      if (top < cur) {
        nextCur = top
        writes++
        steps.push({
          line: 7,
          action: 'found',
          headline: `st.top() = #${top} < cur = #${cur} → Chọn next_cur = #${top}!`,
          note: `Khối #${top} nằm bên trái cur nên là tài liệu in sau cùng khi quét vòng tròn từ sau #${cur}.`,
          expr: { raw: 'st.top() < cur', evaluated: `${top} < ${cur}`, result: true },
          metrics: { comparisons, swaps: 0, writes, calls: 0 },
          vars: { nhóm_p: groupP, cur, next_cur: nextCur, st: `[${st.join(', ')}]` },
          printer: makePrinter({
            groupIndices,
            selectedIdx: top,
            activeP: groupP,
            arcFrom: cur,
            arcTo: top,
            arcHighlight: true,
            stack: st.map((id, pos) => ({
              idx: id,
              state: pos === st.length - 1 ? 'match' : 'idle',
              label: pos === st.length - 1 ? `< ${cur} ✓` : undefined,
            })),
            stackLabel: `st (chốt #${top})`,
          }),
        })
        break
      } else {
        st.pop()
        steps.push({
          line: 8,
          action: 'compare',
          headline: `st.top() = #${top} ≥ cur = #${cur} → pop(${top})`,
          note: `#${top} không nằm bên trái cur = #${cur} nên được in ở lượt trước khi quay vòng. Rút khỏi stack và xét khối kế dưới.`,
          expr: { raw: 'st.top() < cur', evaluated: `${top} < ${cur}`, result: false },
          metrics: { comparisons, swaps: 0, writes, calls: 0 },
          vars: { nhóm_p: groupP, cur, next_cur: nextCur, st: `[${st.join(', ')}]` },
          printer: makePrinter({
            groupIndices,
            skippedIndices: [top],
            activeP: groupP,
            stack: [...st, top].map((id, pos, arr) => ({
              idx: id,
              state: pos === arr.length - 1 ? 'pop' : 'idle',
              label: pos === arr.length - 1 ? `≥ ${cur} ✕` : undefined,
            })),
            stackLabel: `st (loại #${top})`,
          }),
        })
      }
    }

    const prevCur = cur
    const prevAns = ans
    cur = nextCur
    ans += groupLen
    writes++
    for (const id of groupIndices) printedDocs.set(id, 0)
    doneGroups.add(groupP)

    steps.push({
      line: 10,
      action: 'assign',
      headline: `Xoay kim cur: #${prevCur} → #${cur}, in xong nhóm p = ${groupP} (ans = ${ans})`,
      note: `Tất cả ${groupLen} tài liệu nhóm p = ${groupP} hạ xuống mặt bàn (đã in xong). Lượt sau bắt đầu quét ngay sau kim cur = #${cur}.`,
      delta: [
        { name: 'cur', before: String(prevCur), after: String(cur) },
        { name: 'ans', before: String(prevAns), after: String(ans) },
      ],
      metrics: { comparisons, swaps: 0, writes, calls: 0 },
      vars: { nhóm_p: groupP, cur, ans, l: r + 1 },
      printer: makePrinter({
        activeP: groupP,
        arcFrom: prevCur,
        arcTo: cur,
        arcHighlight: true,
        stack: [],
        stackLabel: `Đã in nhóm p = ${groupP}`,
      }),
    })

    l = r
  }

  // Final group p == target
  let targetEnd = l
  const targetIndices: number[] = []
  while (targetEnd < n && sorted[targetEnd].p === target) {
    targetIndices.push(sorted[targetEnd].idx)
    targetEnd++
  }

  const wrapMode = m < cur
  steps.push({
    line: 13,
    action: 'branch',
    headline: `Nhóm cuối p = ${target}: m = #${m} ${wrapMode ? '<' : '>'} cur = #${cur}`,
    note: wrapMode
      ? `Do m < cur (${m} < ${cur}), cung quét màu xanh đi từ sau #${cur}, qua mốc START, quay vòng tới m = #${m}.`
      : `Do m > cur (${m} > ${cur}), cung quét màu xanh đi thẳng từ sau #${cur} đến m = #${m} (không quay vòng).`,
    expr: { raw: 'm > cur', evaluated: `${m} > ${cur}`, result: !wrapMode },
    question:
      !askedWrapRule && targetIndices.length >= 2
        ? {
            prompt: `Với cur = #${cur} và m = #${m}, điều kiện nào đếm đúng các vị trí pos cùng nhóm p = ${target} in trước hoặc tại m?`,
            options: [
              `pos > ${cur} && pos <= ${m}`,
              `pos > ${cur} || pos <= ${m}`,
              `pos <= ${m}`,
            ],
            correctIndex: wrapMode ? 1 : 0,
            explanation: wrapMode
              ? `Vì m < cur nên ta phải quét hết nửa phải (pos > ${cur}) rồi vòng lại từ 1 đến ${m} (pos <= ${m}).`
              : `Vì m > cur nên m nằm ngay trên cung đầu từ sau ${cur} tới ${m}.`,
          }
        : undefined,
    metrics: { comparisons: comparisons + 1, swaps: 0, writes, calls: 0 },
    vars: { target, m, cur, ans, kiểu_đếm: wrapMode ? 'pos>cur || pos<=m' : 'cur<pos<=m' },
    printer: makePrinter({
      groupIndices: targetIndices,
      targetActive: true,
      arcFrom: cur,
      arcTo: m,
      arcHighlight: true,
      stack: targetIndices.map((id) => ({ idx: id, state: id === m ? 'match' : 'idle', label: id === m ? 'm' : undefined })),
      stackLabel: `Nhóm cuối p = ${target}`,
    }),
  })
  askedWrapRule = true

  const countedInLast: number[] = []
  const skippedInLast: number[] = []
  while (l < targetEnd) {
    const pos = sorted[l].idx
    comparisons++
    const counted = m > cur ? pos > cur && pos <= m : pos > cur || pos <= m
    if (counted) {
      ans++
      writes++
      countedInLast.push(pos)
    } else {
      skippedInLast.push(pos)
    }

    const condLabel = m > cur ? `${cur} < ${pos} ≤ ${m}` : `${pos} > ${cur} || ${pos} ≤ ${m}`
    steps.push({
      line: counted ? 16 : 15,
      action: counted ? (pos === m ? 'found' : 'assign') : 'compare',
      headline: counted
        ? `Khối #${pos} nằm trong cung quét → ans = ${ans}${pos === m ? ' (chính là m!)' : ''}`
        : `Khối #${pos} nằm ngoài cung quét → in sau #${m}`,
      note: counted
        ? `${condLabel} đúng → tài liệu #${pos} được đếm vào thứ tự in của #${m}.`
        : `${condLabel} sai → tài liệu #${pos} chỉ in sau khi đã in xong #${m}.`,
      expr: {
        raw: m > cur ? 'pos > cur && pos <= m' : 'pos > cur || pos <= m',
        evaluated: condLabel,
        result: counted,
      },
      metrics: { comparisons, swaps: 0, writes, calls: 0 },
      vars: { pos, m, cur, ans, tính_vào_ans: counted ? 'Có' : 'Không' },
      printer: makePrinter({
        groupIndices: targetIndices,
        countedIndices: countedInLast,
        skippedIndices: skippedInLast,
        activeIdx: pos,
        targetActive: true,
        arcFrom: cur,
        arcTo: m,
        arcHighlight: true,
        stack: targetIndices.map((id) => ({
          idx: id,
          state: countedInLast.includes(id)
            ? 'match'
            : skippedInLast.includes(id)
              ? 'pop'
              : 'idle',
          label: countedInLast.includes(id) ? '+1' : skippedInLast.includes(id) ? 'sau m' : undefined,
        })),
        stackLabel: `Đếm nhóm p = ${target}`,
      }),
    })
    l++
  }

  doneGroups.add(target)
  printedDocs.set(m, ans)

  steps.push({
    line: 17,
    action: 'done',
    headline: `Hoàn tất! Tài liệu #${m} được in ở thứ tự ${ans}`,
    note: `Nhóm p > ${target} có ${ans - countedInLast.length} tài liệu, cộng thêm ${countedInLast.length} tài liệu ({${countedInLast.join(', ')}}) trên cung quét từ sau cur = #${cur} đến #${m}. Đáp án: ${ans}.`,
    output: `Thứ tự in của tài liệu #${m} = ${ans}`,
    metrics: { comparisons, swaps: 0, writes, calls: 0 },
    vars: { m, target, ans, cur },
    printer: makePrinter({
      countedIndices: countedInLast,
      selectedIdx: m,
      arcFrom: cur,
      arcTo: m,
      arcHighlight: true,
      stack: [{ idx: m, state: 'match', label: `in thứ ${ans}` }],
      stackLabel: 'Kết quả cuối cùng',
    }),
  })

  return steps
}

function buildQueueSteps(raw: number[], m: number): Step[] {
  const n = raw.length
  const sortedP = [...raw].sort((a, b) => b - a)
  const queue: DocItem[] = raw.map((val, i) => ({ p: val, idx: i + 1 }))
  let ptr = 0
  let printed = 0
  let cur = 0
  let comparisons = 0
  let writes = 0

  const printedDocs = new Map<number, number>()
  const printLog: { idx: number; order: number; isTarget?: boolean }[] = []

  const makePrinter = (opts?: {
    activeIdx?: number
    selectedIdx?: number
    skippedIdx?: number
    title?: string
  }): PrinterView => {
    const docs: PrinterDoc[] = raw.map((val, i) => {
      const idx = i + 1
      let state: PrinterDocState = 'idle'
      if (printedDocs.has(idx)) state = 'printed'
      if (opts?.skippedIdx === idx) state = 'skipped'
      if (opts?.selectedIdx === idx) state = 'selected'
      if (opts?.activeIdx === idx) state = 'active'
      return {
        idx,
        p: val,
        state,
        printOrder: printedDocs.get(idx),
        isTarget: idx === m,
      }
    })
    return {
      mode: 'queue',
      title: opts?.title ?? `Mô phỏng hàng đợi quay vòng (max = ${sortedP[ptr] ?? '-'})`,
      docs,
      m,
      cur,
      ans: printed,
      printLog: [...printLog],
    }
  }

  const steps: Step[] = [
    {
      line: 0,
      action: 'init',
      headline: `Mô phỏng trực tiếp hàng đợi — tìm thứ tự in của #${m}`,
      note: `Kim cur xoay theo chiều kim đồng hồ để xét lần lượt từng tài liệu ở đầu hàng. Nếu nhỏ hơn max hiện tại (${sortedP[0]}) thì bỏ qua (đẩy xuống cuối hàng); nếu bằng thì in vào khay bên phải!`,
      reason: 'Trực quan nhưng có thể phải xoay O(n²) lượt khi n lớn.',
      metrics: { comparisons, swaps: 0, writes, calls: 0 },
      vars: { n, m, maxP: sortedP[0], printed: 0 },
      printer: makePrinter(),
    },
  ]

  const maxSteps = Math.max(60, n * n + 5)
  let iter = 0
  while (queue.length > 0 && iter < maxSteps) {
    iter++
    const head = queue.shift()!
    const needMax = sortedP[ptr]
    comparisons++
    cur = head.idx

    if (head.p === needMax) {
      printed++
      ptr++
      writes++
      printedDocs.set(head.idx, printed)
      printLog.push({ idx: head.idx, order: printed, isTarget: head.idx === m })

      const isTarget = head.idx === m
      steps.push({
        line: isTarget ? 7 : 6,
        action: isTarget ? 'found' : 'assign',
        headline: isTarget
          ? `IN tài liệu #${head.idx} (p = ${head.p}) — ĐÂY LÀ m! Thứ tự = ${printed}`
          : `IN tài liệu #${head.idx} (p = ${head.p}) → lượt ${printed}`,
        note: isTarget
          ? `Tài liệu #${head.idx} có độ ưu tiên lớn nhất còn lại (${needMax}) và chính là m. Dừng mô phỏng với đáp án ${printed}.`
          : `Độ ưu tiên ${head.p} bằng max hiện tại (${needMax}) → đưa vào khay đã in.`,
        expr: { raw: 'pri == sorted_p[ptr]', evaluated: `${head.p} == ${needMax}`, result: true },
        output: isTarget ? `Thứ tự in của tài liệu #${m} = ${printed}` : undefined,
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { pri: head.p, id: head.idx, maxP: needMax, printed },
        printer: makePrinter({ selectedIdx: head.idx }),
      })

      if (isTarget) {
        steps.push({
          line: 7,
          action: 'done',
          headline: `Hoàn tất! Tài liệu #${m} được in thứ ${printed}`,
          note: `Đã kiểm tra ${comparisons} lượt (${printed} lượt in, ${comparisons - printed} lượt xoay bỏ qua).`,
          output: `Thứ tự in của tài liệu #${m} = ${printed}`,
          metrics: { comparisons, swaps: 0, writes, calls: 0 },
          vars: { m, ans: printed, lượt_xoay: comparisons - printed },
          printer: makePrinter({ selectedIdx: m }),
        })
        break
      }
    } else {
      queue.push(head)
      writes++
      steps.push({
        line: 9,
        action: 'swap',
        headline: `Bỏ qua #${head.idx} (p = ${head.p} < ${needMax}) → xoay tiếp`,
        note: `Vẫn còn tài liệu ưu tiên ${needMax} > ${head.p} trên vòng tròn, nên #${head.idx} phải nhường lượt.`,
        expr: { raw: 'pri == sorted_p[ptr]', evaluated: `${head.p} == ${needMax}`, result: false },
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { pri: head.p, id: head.idx, maxP: needMax, printed },
        printer: makePrinter({ skippedIdx: head.idx }),
      })
    }
  }

  return steps
}

export const priorityPrinterAlgo: Algorithm = {
  id: 'htr-inuutien',
  title: 'Máy in ưu tiên (htr_inuutien)',
  group: 'Sắp xếp',
  topic: 'Sắp xếp & Tham lam',
  level: 'Trung bình',
  visualKind: 'Vòng tròn 3D + Stack',
  tags: [
    'htr_inuutien',
    'may in uu tien',
    'sorting',
    'greedy',
    'sap xep',
    'tham lam',
    'stack',
    'queue',
    'con tro vong',
    'vnoj',
    'csp',
  ],
  summary:
    'Mô phỏng 3D vòng tròn máy in ưu tiên (htr_inuutien): kim cur xoay mượt theo chiều kim đồng hồ qua từng nhóm ưu tiên kết hợp tháp stack dọc O(n log n) và khay in trực tiếp O(n²).',
  problem:
    'Có n tài liệu xếp thành hàng đợi, tài liệu i có độ ưu tiên p[i]. Mỗi lượt lấy đầu hàng: nếu còn tài liệu nào có độ ưu tiên lớn hơn hẳn thì đẩy xuống cuối hàng, ngược lại thì in ra. Tìm thứ tự được in (từ 1) của tài liệu thứ m.',
  complexity: {
    time: 'O(n log n)',
    space: 'O(n)',
    hint: 'Subtask 1 xoay queue tốn O(n²); Subtask 3 sort giảm dần + stack tìm con trỏ vòng cur đạt O(n log n).',
  },
  code: optimalCodeLines(),
  getCode: (p) => (p.mode === 'queue' ? queueCodeLines() : optimalCodeLines()),
  params: [
    {
      key: 'mode',
      label: 'Chiến lược giải',
      kind: 'select',
      value: 'optimal',
      options: [
        {
          value: 'optimal',
          label: 'Subtask 3: Sort + Stack con trỏ vòng O(n log n)',
          shortLabel: 'Sort + Stack',
        },
        {
          value: 'queue',
          label: 'Subtask 1: Hàng đợi trực tiếp O(n²)',
          shortLabel: 'Queue O(n²)',
        },
      ],
    },
    {
      key: 'arr',
      label: 'Độ ưu tiên p[1..n]',
      kind: 'list',
      value: DEFAULT_ARR.join(' '),
      hint: 'Mặc định ví dụ n=8 trong editorial; thử 1 1 9 1 1 1 hoặc 2 4 3 4 1 (tối đa 12 phần tử)',
    },
    {
      key: 'm',
      label: 'Tài liệu cần tìm m (1..n)',
      kind: 'number',
      value: String(DEFAULT_M),
      min: 1,
      max: 12,
    },
  ],
  run: (p) => {
    const raw = parseList(p.arr, DEFAULT_ARR, 12)
    const n = raw.length
    const m = parseNum(p.m, Math.min(DEFAULT_M, n), 1, n)
    return p.mode === 'queue' ? buildQueueSteps(raw, m) : buildOptimalSteps(raw, m)
  },
}
