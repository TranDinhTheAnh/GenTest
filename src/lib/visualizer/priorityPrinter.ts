import {
  parseList,
  parseNum,
  type Algorithm,
  type ArrayView,
  type DequeAnswer,
  type DequeItem,
  type DequeView,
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

  const sortedValues = sorted.map((item) => item.p)

  let cur = 0
  let ans = 0
  let l = 0 // 0-based index into sorted (represents 1-based l+1)
  let comparisons = 0
  let writes = 0

  const printedDocs = new Set<number>()
  const groupHistory: DequeAnswer[] = []

  let askedStackRule = false
  let askedWrapRule = false

  const makeOrigView = (opts?: {
    compare?: ArrayView['compare']
    range?: [number, number]
    found?: number[]
    extraPointers?: ArrayView['pointers']
  }): ArrayView => {
    const pointers: ArrayView['pointers'] = [{ name: 'm', index: m, tone: 'c' }]
    if (cur > 0) pointers.push({ name: 'cur', index: cur, tone: 'a' })
    if (opts?.extraPointers) pointers.push(...opts.extraPointers)
    return {
      values: raw,
      indexBase: 1,
      pointers,
      done: Array.from(printedDocs),
      found: opts?.found,
      compare: opts?.compare,
      range: opts?.range,
    }
  }

  const makeSortedView = (opts?: {
    range?: [number, number]
    activeIdx?: number
    compare?: ArrayView['compare']
    found?: number[]
  }): ArrayView => {
    const pointers: ArrayView['pointers'] = []
    if (l < n) pointers.push({ name: 'l', index: l + 1, tone: 'a' })
    if (opts?.activeIdx !== undefined) pointers.push({ name: 'r', index: opts.activeIdx, tone: 'b' })
    return {
      values: sortedValues,
      indexBase: 1,
      pointers,
      range: opts?.range,
      done: Array.from({ length: l }, (_, i) => i + 1),
      found: opts?.found,
      compare: opts?.compare,
    }
  }

  const makeStackView = (
    st: number[],
    opts?: {
      pushIdx?: number
      popIdx?: number
      answerIdx?: number
      frontOp?: string
      backOp?: string
      title?: string
      orderLabel?: string
    },
  ): DequeView => {
    const items: DequeItem[] = st.map((idxVal, pos) => {
      let state: DequeItem['state'] = 'idle'
      if (opts?.popIdx === idxVal) state = 'pop-back'
      else if (opts?.pushIdx === idxVal) state = 'push-back'
      else if (opts?.answerIdx === idxVal) state = 'answer'
      else if (pos === st.length - 1) state = 'back'
      return { index: idxVal, value: idxVal, state }
    })
    return {
      title: opts?.title ?? 'Stack st',
      orderLabel: opts?.orderLabel ?? 'idx tăng dần → đỉnh ở BACK',
      items,
      minVal: 0,
      maxVal: Math.max(1, n),
      capacity: Math.max(3, Math.min(n, 6)),
      frontOp: opts?.frontOp,
      backOp: opts?.backOp,
      answers: groupHistory.length ? [...groupHistory] : undefined,
      answerLabel: 'Nhóm đã in',
    }
  }

  const steps: Step[] = [
    {
      line: 0,
      action: 'init',
      headline: `Tìm thứ tự in của tài liệu #${m} (ưu tiên target = ${target})`,
      note: `Hàng trên là mảng gốc p[1..${n}] (coi như vòng tròn 1 → ${n} → 1). Hàng giữa là các tài liệu sau khi sắp xếp (p giảm dần, idx tăng dần). Hàng dưới là stack st lưu các vị trí idx của từng nhóm.`,
      reason:
        'Thay vì xoay hàng đợi O(n²), ta xử lý từng nhóm độ ưu tiên từ lớn xuống nhỏ và chỉ cần theo dõi vị trí vừa in xong ở nhóm trước (cur).',
      metrics: { comparisons, swaps: 0, writes, calls: 0 },
      vars: { n, m, target, cur: 0, ans: 0 },
      arrays: [
        { name: 'Gốc p[1..n]', view: makeOrigView() },
        { name: 'Đã sort (p ↓, idx ↑)', view: makeSortedView() },
      ],
      deque: makeStackView([]),
    },
  ]

  // Process every group with priority > target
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
    const groupStart1 = l + 1
    const groupEnd1 = r

    // Push group indices onto stack
    for (let k = 0; k < groupIndices.length; k++) {
      const idxVal = groupIndices[k]
      st.push(idxVal)
      writes++
      steps.push({
        line: 4,
        action: 'assign',
        headline: `Nhóm p = ${groupP}: đẩy vị trí #${idxVal} vào stack st`,
        note: `Thu thập đoạn liên tiếp [${groupStart1}..${groupEnd1}] có cùng độ ưu tiên ${groupP}. Đẩy idx = ${idxVal} vào stack → đỉnh stack giữ vị trí lớn nhất hiện tại.`,
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: {
          nhóm_p: groupP,
          cur,
          ans,
          đoạn: `[${groupStart1}..${groupEnd1}]`,
          st: `[${st.join(', ')}]`,
        },
        arrays: [
          {
            name: 'Gốc p[1..n]',
            view: makeOrigView({
              compare: { indices: [idxVal], label: `idx=${idxVal} (p=${groupP})`, passed: true },
            }),
          },
          {
            name: 'Đã sort (p ↓, idx ↑)',
            view: makeSortedView({ range: [groupStart1, groupEnd1], activeIdx: l + k + 1 }),
          },
        ],
        deque: makeStackView(st, { pushIdx: idxVal, backOp: `push(${idxVal})` }),
      })
    }

    // Default next_cur = st.top()
    let nextCur = st[st.length - 1]
    writes++
    const topVal = st[st.length - 1]

    steps.push({
      line: 5,
      action: 'assign',
      headline: `Mặc định next_cur = st.top() = #${nextCur}`,
      note:
        cur === 0
          ? `Vì chưa có nhóm nào in trước đó (cur = 0), máy in quét từ đầu hàng đến cuối và kết thúc ở vị trí lớn nhất #${nextCur}.`
          : `Gán tạm next_cur = #${topVal} (vị trí lớn nhất nhóm ${groupP}). Tiếp theo ta tìm vị trí lớn nhất NHỎ HƠN cur = #${cur} (nếu tồn tại).`,
      question:
        !askedStackRule && cur > 0 && st.length >= 2
          ? {
              prompt: `Khi nhóm p = ${groupP} có các vị trí [${groupIndices.join(', ')}] và cur = #${cur}, tài liệu nào được in cuối cùng?`,
              options: [
                'Vị trí lớn nhất của nhóm',
                'Vị trí lớn nhất nhỏ hơn cur (nếu có), ngược lại lấy lớn nhất',
                'Vị trí nhỏ nhất lớn hơn cur',
              ],
              correctIndex: 1,
              explanation:
                'Máy quét vòng tròn ngay sau cur: đi qua các phần tử > cur trước rồi vòng lại đầu đi qua các phần tử < cur. Do đó phần tử cuối cùng là max của nhóm < cur (nếu có).',
            }
          : undefined,
      metrics: { comparisons, swaps: 0, writes, calls: 0 },
      vars: { nhóm_p: groupP, cur, next_cur: nextCur, st: `[${st.join(', ')}]` },
      arrays: [
        { name: 'Gốc p[1..n]', view: makeOrigView() },
        { name: 'Đã sort (p ↓, idx ↑)', view: makeSortedView({ range: [groupStart1, groupEnd1] }) },
      ],
      deque: makeStackView(st, { answerIdx: nextCur, backOp: `top=${nextCur}` }),
    })
    if (cur > 0 && st.length >= 2) askedStackRule = true

    // Pop stack to find largest idx < cur
    while (st.length > 0) {
      const top = st[st.length - 1]
      comparisons++
      const isLess = top < cur
      if (isLess) {
        nextCur = top
        writes++
        steps.push({
          line: 7,
          action: 'found',
          headline: `st.top() = #${top} < cur = #${cur} → Chọn next_cur = #${top}!`,
          note: `Tìm thấy vị trí lớn nhất nằm bên trái cur = #${cur}. Khi quét vòng tròn từ sau #${cur}, tài liệu #${top} sẽ được in sau cùng trong nhóm p = ${groupP}.`,
          expr: {
            raw: 'st.top() < cur',
            evaluated: `${top} < ${cur}`,
            result: true,
          },
          metrics: { comparisons, swaps: 0, writes, calls: 0 },
          vars: { nhóm_p: groupP, cur, next_cur: nextCur, st: `[${st.join(', ')}]` },
          arrays: [
            {
              name: 'Gốc p[1..n]',
              view: makeOrigView({
                compare: { indices: [top, cur], label: `${top} < ${cur} ✓`, passed: true },
              }),
            },
            {
              name: 'Đã sort (p ↓, idx ↑)',
              view: makeSortedView({ range: [groupStart1, groupEnd1] }),
            },
          ],
          deque: makeStackView(st, { answerIdx: top, backOp: `next=${top}` }),
        })
        break
      } else {
        st.pop()
        steps.push({
          line: 8,
          action: 'compare',
          headline: `st.top() = #${top} ≥ cur = #${cur} → pop(${top})`,
          note: `#${top} không nằm bên trái cur = #${cur} nên nó được in ở lượt đầu (chưa quay vòng). Bỏ qua và xét phần tử kế dưới trong stack.`,
          expr: {
            raw: 'st.top() < cur',
            evaluated: `${top} < ${cur}`,
            result: false,
          },
          metrics: { comparisons, swaps: 0, writes, calls: 0 },
          vars: { nhóm_p: groupP, cur, next_cur: nextCur, st: `[${st.join(', ')}]` },
          arrays: [
            {
              name: 'Gốc p[1..n]',
              view: makeOrigView({
                compare: { indices: [top, cur], label: `${top} ≥ ${cur}`, passed: false },
              }),
            },
            {
              name: 'Đã sort (p ↓, idx ↑)',
              view: makeSortedView({ range: [groupStart1, groupEnd1] }),
            },
          ],
          deque: makeStackView([...st, top], { popIdx: top, backOp: `pop(${top})` }),
        })
      }
    }

    // Mark group printed & update cur
    const prevCur = cur
    const prevAns = ans
    cur = nextCur
    ans += groupLen
    writes++
    for (const id of groupIndices) printedDocs.add(id)
    groupHistory.push({
      window: `p=${groupP}`,
      value: groupLen,
      active: true,
    })

    steps.push({
      line: 10,
      action: 'assign',
      headline: `In xong nhóm p = ${groupP} (+${groupLen} tài liệu) → cur = #${cur}, ans = ${ans}`,
      note: `Tất cả ${groupLen} tài liệu ở vị trí {${groupIndices.join(', ')}} đã in xong. Hàng đợi giờ bắt đầu ngay sau #${cur}.`,
      delta: [
        { name: 'cur', before: String(prevCur), after: String(cur) },
        { name: 'ans', before: String(prevAns), after: String(ans) },
      ],
      metrics: { comparisons, swaps: 0, writes, calls: 0 },
      vars: { nhóm_p: groupP, cur, ans, l: r + 1 },
      arrays: [
        { name: 'Gốc p[1..n]', view: makeOrigView() },
        { name: 'Đã sort (p ↓, idx ↑)', view: makeSortedView({ range: [groupStart1, groupEnd1] }) },
      ],
      deque: makeStackView([], { backOp: `cur→#${cur}` }),
    })

    for (const g of groupHistory) g.active = false
    l = r
  }

  // Final group: p == target
  const targetStart = l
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
      ? `Vì m < cur (${m} < ${cur}), máy in phải in hết nửa phải (pos > ${cur}), quay vòng về đầu rồi in tới m (pos ≤ ${m}).`
      : `Vì m > cur (${m} > ${cur}), máy in chưa cần quay vòng: chỉ đếm các vị trí thỏa ${cur} < pos ≤ ${m}.`,
    expr: {
      raw: 'm > cur',
      evaluated: `${m} > ${cur}`,
      result: !wrapMode,
    },
    question:
      !askedWrapRule && targetIndices.length >= 2
        ? {
            prompt: `Với cur = #${cur} và m = #${m}, điều kiện nào đúng để vị trí pos cùng nhóm p = ${target} được in trước hoặc ngay tại m?`,
            options: [
              `pos > ${cur} && pos <= ${m}`,
              `pos > ${cur} || pos <= ${m}`,
              `pos <= ${m}`,
            ],
            correctIndex: wrapMode ? 1 : 0,
            explanation: wrapMode
              ? `Do m < cur nên ta phải quét từ sau ${cur} đến hết mảng (pos > ${cur}) rồi vòng lại từ 1 đến ${m} (pos <= ${m}).`
              : `Do m > cur nên m nằm ngay trên cung đầu từ sau ${cur} đến ${m}, không cần quay vòng.`,
          }
        : undefined,
    metrics: { comparisons: comparisons + 1, swaps: 0, writes, calls: 0 },
    vars: { target, m, cur, ans, kiểu_đếm: wrapMode ? 'pos>cur || pos<=m' : 'cur<pos<=m' },
    arrays: [
      { name: 'Gốc p[1..n]', view: makeOrigView() },
      {
        name: 'Đã sort (p ↓, idx ↑)',
        view: makeSortedView({ range: [targetStart + 1, targetEnd] }),
      },
    ],
    deque: makeStackView(targetIndices, {
      title: `Nhóm p = ${target}`,
      orderLabel: wrapMode ? `quay vòng: >${cur} rồi ≤${m}` : `thẳng: (${cur}..${m}]`,
    }),
  })
  askedWrapRule = true

  const countedInLast: number[] = []
  let idxInLast = 0
  while (l < targetEnd) {
    const pos = sorted[l].idx
    comparisons++
    const counted = m > cur ? pos > cur && pos <= m : pos > cur || pos <= m
    if (counted) {
      ans++
      writes++
      countedInLast.push(pos)
      printedDocs.add(pos)
    }

    const condLabel = m > cur ? `${cur} < ${pos} ≤ ${m}` : `${pos} > ${cur} || ${pos} ≤ ${m}`
    steps.push({
      line: counted ? 16 : 15,
      action: counted ? (pos === m ? 'found' : 'assign') : 'compare',
      headline: counted
        ? `Xét pos = #${pos}: thỏa điều kiện → ans = ${ans}${pos === m ? ' (chính là m!)' : ''}`
        : `Xét pos = #${pos}: in sau #${m} → bỏ qua`,
      note: counted
        ? `${condLabel} đúng, nên tài liệu #${pos} được in ${pos === m ? 'chính tại lượt' : 'trước'} #${m}.`
        : `${condLabel} sai, nên tài liệu #${pos} chỉ được in sau khi đã in xong #${m}.`,
      expr: {
        raw: m > cur ? 'pos > cur && pos <= m' : 'pos > cur || pos <= m',
        evaluated: condLabel,
        result: counted,
      },
      metrics: { comparisons, swaps: 0, writes, calls: 0 },
      vars: { pos, m, cur, ans, tính_vào_ans: counted ? 'Có' : 'Không' },
      arrays: [
        {
          name: 'Gốc p[1..n]',
          view: makeOrigView({
            compare: {
              indices: [pos],
              label: counted ? `+1 (#${pos})` : `bỏ qua #${pos}`,
              passed: counted,
            },
            found: pos === m ? [m] : undefined,
          }),
        },
        {
          name: 'Đã sort (p ↓, idx ↑)',
          view: makeSortedView({
            range: [targetStart + 1, targetEnd],
            activeIdx: l + 1,
            found: pos === m ? [l + 1] : undefined,
          }),
        },
      ],
      deque: makeStackView(targetIndices, {
        title: `Nhóm p = ${target}`,
        orderLabel: wrapMode ? `quay vòng: >${cur} rồi ≤${m}` : `thẳng: (${cur}..${m}]`,
        answerIdx: counted ? pos : undefined,
        popIdx: !counted ? pos : undefined,
        backOp: counted ? `ans=${ans}` : 'skip',
      }),
    })

    l++
    idxInLast++
    void idxInLast
  }

  groupHistory.push({ window: `p=${target}`, value: countedInLast.length, active: true })

  steps.push({
    line: 17,
    action: 'done',
    headline: `Hoàn tất! Tài liệu #${m} được in ở thứ tự ${ans}`,
    note: `Nhóm p > ${target} có ${ans - countedInLast.length} tài liệu, và nhóm p = ${target} có ${countedInLast.length} tài liệu ({${countedInLast.join(', ')}}) in trước hoặc ngay tại #${m}. Đáp án cuối cùng là ${ans}.`,
    output: `Thứ tự in của tài liệu #${m} = ${ans}`,
    metrics: { comparisons, swaps: 0, writes, calls: 0 },
    vars: { m, target, ans, cur },
    arrays: [
      { name: 'Gốc p[1..n]', view: makeOrigView({ found: [m] }) },
      { name: 'Đã sort (p ↓, idx ↑)', view: makeSortedView() },
    ],
    deque: makeStackView([], {
      title: `Kết quả`,
      orderLabel: `m = #${m} → in thứ ${ans}`,
    }),
  })

  return steps
}

function buildQueueSteps(raw: number[], m: number): Step[] {
  const n = raw.length
  const sortedP = [...raw].sort((a, b) => b - a)
  const queue: DocItem[] = raw.map((val, i) => ({ p: val, idx: i + 1 }))
  const minP = Math.min(...raw)
  const maxP = Math.max(...raw)

  let ptr = 0
  let printed = 0
  let comparisons = 0
  let writes = 0

  const printedDocs = new Set<number>()
  const printOrder: DequeAnswer[] = []

  const makeOrigView = (opts?: { compareIdx?: number; passed?: boolean; found?: number[] }): ArrayView => ({
    values: raw,
    indexBase: 1,
    pointers: [{ name: 'm', index: m, tone: 'c' }],
    done: Array.from(printedDocs),
    found: opts?.found,
    compare:
      opts?.compareIdx !== undefined
        ? {
            indices: [opts.compareIdx],
            label: opts.passed ? `in #${opts.compareIdx}` : `xoay #${opts.compareIdx}`,
            passed: opts.passed,
          }
        : undefined,
  })

  const makeQueueView = (opts?: {
    frontOp?: string
    backOp?: string
    popFrontIdx?: number
    pushBackIdx?: number
    answerIdx?: number
  }): DequeView => {
    const items: DequeItem[] = queue.map((item, pos) => {
      let state: DequeItem['state'] = 'idle'
      if (opts?.popFrontIdx === item.idx) state = 'pop-front'
      else if (opts?.pushBackIdx === item.idx) state = 'push-back'
      else if (opts?.answerIdx === item.idx) state = 'answer'
      else if (pos === 0) state = 'front'
      return { index: item.idx, value: item.p, state }
    })
    return {
      title: 'Queue máy in',
      orderLabel: `max hiện tại = ${sortedP[ptr] ?? '-'}`,
      items,
      minVal: minP,
      maxVal: maxP,
      capacity: Math.max(3, Math.min(n, 8)),
      frontOp: opts?.frontOp,
      backOp: opts?.backOp,
      answers: printOrder.length ? [...printOrder] : undefined,
      answerLabel: 'Thứ tự đã in',
    }
  }

  const steps: Step[] = [
    {
      line: 0,
      action: 'init',
      headline: `Mô phỏng trực tiếp hàng đợi — tìm thứ tự in của #${m}`,
      note: `Mỗi phần tử trong queue là một tài liệu (#idx, chiều cao = p[idx]). Máy in lấy đầu hàng: nếu nhỏ hơn max hiện tại (${sortedP[0]}) thì đẩy xuống cuối hàng; nếu bằng thì in ra!`,
      reason: 'Cách này trực quan nhưng trong trường hợp xấu nhất có thể xoay O(n²) lần.',
      metrics: { comparisons, swaps: 0, writes, calls: 0 },
      vars: { n, m, maxP: sortedP[0], printed: 0 },
      array: makeOrigView(),
      deque: makeQueueView(),
    },
  ]

  // Cap iterations defensively so custom inputs can never freeze UI
  const maxSteps = Math.max(60, n * n + 5)
  let iter = 0
  while (queue.length > 0 && iter < maxSteps) {
    iter++
    const head = queue.shift()!
    const needMax = sortedP[ptr]
    comparisons++

    if (head.p === needMax) {
      printed++
      ptr++
      writes++
      printedDocs.add(head.idx)
      printOrder.push({ window: `#${head.idx}`, value: printed, active: true })

      const isTarget = head.idx === m
      steps.push({
        line: isTarget ? 7 : 6,
        action: isTarget ? 'found' : 'assign',
        headline: isTarget
          ? `IN tài liệu #${head.idx} (p = ${head.p}) — ĐÂY LÀ m! Thứ tự = ${printed}`
          : `IN tài liệu #${head.idx} (p = ${head.p}) → lượt in thứ ${printed}`,
        note: isTarget
          ? `Đầu hàng có độ ưu tiên ${head.p} bằng max hiện tại (${needMax}) và đúng là tài liệu m = #${m}. Dừng mô phỏng với đáp án ${printed}.`
          : `Độ ưu tiên ${head.p} bằng max hiện tại (${needMax}), không còn tài liệu nào lớn hơn nên được in ngay.`,
        expr: {
          raw: 'pri == sorted_p[ptr]',
          evaluated: `${head.p} == ${needMax}`,
          result: true,
        },
        output: isTarget ? `Thứ tự in của tài liệu #${m} = ${printed}` : undefined,
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { pri: head.p, id: head.idx, maxP: needMax, printed },
        array: makeOrigView({
          compareIdx: head.idx,
          passed: true,
          found: isTarget ? [m] : undefined,
        }),
        deque: makeQueueView({
          frontOp: `in #${head.idx}`,
          answerIdx: head.idx,
        }),
      })

      for (const a of printOrder) a.active = false
      if (isTarget) {
        steps.push({
          line: 7,
          action: 'done',
          headline: `Hoàn tất! Tài liệu #${m} được in thứ ${printed}`,
          note: `Tổng cộng đã thực hiện ${comparisons} lượt lấy đầu hàng (${printed} lượt in, ${comparisons - printed} lượt xoay xuống cuối).`,
          output: `Thứ tự in của tài liệu #${m} = ${printed}`,
          metrics: { comparisons, swaps: 0, writes, calls: 0 },
          vars: { m, ans: printed, lượt_xoay: comparisons - printed },
          array: makeOrigView({ found: [m] }),
          deque: makeQueueView(),
        })
        break
      }
    } else {
      queue.push(head)
      writes++
      steps.push({
        line: 9,
        action: 'swap',
        headline: `Đẩy #${head.idx} (p = ${head.p} < ${needMax}) xuống cuối hàng`,
        note: `Trong hàng vẫn còn tài liệu có độ ưu tiên ${needMax} > ${head.p}, nên #${head.idx} phải nhường chỗ và quay về cuối hàng đợi.`,
        expr: {
          raw: 'pri == sorted_p[ptr]',
          evaluated: `${head.p} == ${needMax}`,
          result: false,
        },
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { pri: head.p, id: head.idx, maxP: needMax, printed },
        array: makeOrigView({ compareIdx: head.idx, passed: false }),
        deque: makeQueueView({
          frontOp: `pop #${head.idx}`,
          backOp: `push #${head.idx}`,
          pushBackIdx: head.idx,
        }),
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
  visualKind: '2 Mảng 3D + Stack',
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
    'Mô phỏng bài Máy in ưu tiên (htr_inuutien): so sánh cách xoay hàng đợi trực tiếp O(n²) với lời giải tối ưu O(n log n) dùng Sắp xếp giảm dần + Stack tìm con trỏ vòng.',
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
      hint: 'Mặc định là ví dụ n=8 trong editorial; thử 1 1 9 1 1 1 hoặc 2 4 3 4 1 (tối đa 12 phần tử)',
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
