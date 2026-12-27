export * from './types'
import {
  parseList as list,
  parseNum as num,
  type Algorithm,
  type AlgorithmGroup,
  type ArrayCompare,
  type ArraySwap,
  type ArrayView,
  type CallFlow,
  type CallNode,
  type Step,
  type StepAction,
  type StepExpr,
  type StepQuestion,
} from './types'
import { batchAAlgorithms } from './batchA'
import { batchBAlgorithms } from './batchB'
import { batchCAlgorithms } from './batchC'
import { batchDAlgorithms } from './batchD'
import { batchEAlgorithms } from './batchE'
import { priorityPrinterAlgo } from './priorityPrinter'
import {
  algorithmLevels,
  buildCatalogTree,
  enrichAlgorithms,
  getTopicSiblings,
  normalizeSearchText,
} from './catalog'

export { algorithmLevels, getTopicSiblings, normalizeSearchText }

/* ---------- if / else ---------- */
const ifElse: Algorithm = {
  id: 'if-else',
  title: 'Rẽ nhánh if / else',
  group: 'Cấu trúc cơ bản',
  summary: 'Chương trình kiểm tra lần lượt từng điều kiện từ trên xuống và chỉ thực thi đúng một nhánh đầu tiên thỏa mãn.',
  problem: 'Cho một số nguyên x. Hãy phân loại x là số dương, số âm hay bằng 0 và in ra nhãn tương ứng.',
  complexity: { time: 'O(1)', space: 'O(1)', hint: 'Tối đa 2 phép so sánh' },
  code: [
    'int x = ...;',
    'if (x > 0) {',
    '    cout << "Dương";',
    '} else if (x < 0) {',
    '    cout << "Âm";',
    '} else {',
    '    cout << "Bằng 0";',
    '}',
  ],
  params: [{ key: 'x', label: 'Giá trị x', kind: 'number', value: '-3', min: -99, max: 99 }],
  flow: {
    nodes: [
      { id: 'start', label: 'Bắt đầu', kind: 'start', x: 0, y: 3 },
      { id: 'd1', label: 'x > 0 ?', kind: 'decision', x: 0, y: 1.8 },
      { id: 'pos', label: 'In "Dương"', kind: 'process', x: 3.6, y: 1.8 },
      { id: 'd2', label: 'x < 0 ?', kind: 'decision', x: 0, y: 0.4 },
      { id: 'neg', label: 'In "Âm"', kind: 'process', x: 3.6, y: 0.4 },
      { id: 'zero', label: 'In "Bằng 0"', kind: 'process', x: 3.6, y: -1 },
      { id: 'end', label: 'Kết thúc', kind: 'end', x: 7, y: 0.4 },
    ],
    edges: [
      ['start', 'd1'],
      ['d1', 'pos', 'Đúng'],
      ['d1', 'd2', 'Sai'],
      ['d2', 'neg', 'Đúng'],
      ['d2', 'zero', 'Sai'],
      ['pos', 'end'],
      ['neg', 'end'],
      ['zero', 'end'],
    ],
  },
  run: (p) => {
    const x = num(p.x, -3, -99, 99)
    const v = { x }
    let comparisons = 0
    const steps: Step[] = [
      {
        line: 0,
        action: 'init',
        headline: `Khởi tạo biến x = ${x}`,
        note: `Chương trình bắt đầu với đầu vào x = ${x}.`,
        reason: 'Biến x sẽ đi qua chuỗi bộ lọc điều kiện từ trên xuống dưới.',
        delta: [{ name: 'x', after: String(x) }],
        metrics: { comparisons, swaps: 0, writes: 1, calls: 0 },
        node: 'start',
        vars: v,
      },
      {
        line: 1,
        action: 'branch',
        headline: `Kiểm tra nhánh đầu: x > 0`,
        note: `So sánh ${x} > 0 để quyết định có vào nhánh if đầu tiên hay không.`,
        reason: 'Nếu điều kiện này đúng, mọi nhánh else if / else phía sau đều bị bỏ qua ngay lập tức.',
        expr: { raw: 'x > 0', evaluated: `${x} > 0`, result: x > 0 },
        question: {
          prompt: `Với x = ${x}, điều kiện (x > 0) trả về kết quả nào?`,
          options: ['Đúng — in "Dương" và kết thúc', 'Sai — chuyển xuống kiểm tra else if (x < 0)'],
          correctIndex: x > 0 ? 0 : 1,
          explanation: x > 0 ? `${x} lớn hơn 0 nên nhánh if chạy và bỏ qua toàn bộ các nhánh còn lại.` : `${x} không lớn hơn 0 nên luồng đi theo nhánh Sai xuống else if.`,
        },
        metrics: { comparisons: ++comparisons, swaps: 0, writes: 1, calls: 0 },
        node: 'd1',
        edge: ['start', 'd1'],
        vars: v,
      },
    ]
    if (x > 0) {
      steps.push({
        line: 2,
        action: 'output',
        headline: 'Vào nhánh if → In "Dương"',
        note: `${x} > 0 là ĐÚNG nên thực thi lệnh in "Dương".`,
        reason: 'Cấu trúc if/else if/else mang tính loại trừ nhau: chỉ chạy nhánh đầu tiên đúng.',
        output: 'Dương',
        metrics: { comparisons, swaps: 0, writes: 1, calls: 0 },
        node: 'pos',
        edge: ['d1', 'pos'],
        vars: v,
      })
      steps.push({
        line: 7,
        action: 'done',
        headline: 'Thoát khỏi khối rẽ nhánh',
        note: 'Hoàn tất lệnh trong nhánh đúng, luồng nhảy thẳng tới cuối khối if/else.',
        output: 'Dương',
        metrics: { comparisons, swaps: 0, writes: 1, calls: 0 },
        node: 'end',
        edge: ['pos', 'end'],
        vars: v,
      })
    } else {
      steps.push({
        line: 3,
        action: 'branch',
        headline: 'Kiểm tra nhánh thứ hai: x < 0',
        note: `Vì ${x} > 0 là SAI, chương trình tiếp tục xét điều kiện else if (x < 0).`,
        reason: 'Nhánh else if chỉ được kiểm tra khi mọi điều kiện đứng trước nó đều sai.',
        expr: { raw: 'x < 0', evaluated: `${x} < 0`, result: x < 0 },
        metrics: { comparisons: ++comparisons, swaps: 0, writes: 1, calls: 0 },
        node: 'd2',
        edge: ['d1', 'd2'],
        vars: v,
      })
      if (x < 0) {
        steps.push({
          line: 4,
          action: 'output',
          headline: 'Vào nhánh else if → In "Âm"',
          note: `${x} < 0 là ĐÚNG nên in "Âm" và bỏ qua nhánh else cuối.`,
          output: 'Âm',
          metrics: { comparisons, swaps: 0, writes: 1, calls: 0 },
          node: 'neg',
          edge: ['d2', 'neg'],
          vars: v,
        })
        steps.push({
          line: 7,
          action: 'done',
          headline: 'Thoát khỏi khối rẽ nhánh',
          note: 'Chương trình kết thúc sau khi thực thi nhánh else if.',
          output: 'Âm',
          metrics: { comparisons, swaps: 0, writes: 1, calls: 0 },
          node: 'end',
          edge: ['neg', 'end'],
          vars: v,
        })
      } else {
        steps.push({
          line: 6,
          action: 'output',
          headline: 'Vào nhánh else → In "Bằng 0"',
          note: `Cả ${x} > 0 và ${x} < 0 đều SAI nên chạy nhánh mặc định else.`,
          reason: 'Khi loại trừ hết hai khả năng > 0 và < 0, số nguyên x chắc chắn bằng 0.',
          output: 'Bằng 0',
          metrics: { comparisons, swaps: 0, writes: 1, calls: 0 },
          node: 'zero',
          edge: ['d2', 'zero'],
          vars: v,
        })
        steps.push({
          line: 7,
          action: 'done',
          headline: 'Thoát khỏi khối rẽ nhánh',
          note: 'Chương trình kết thúc sau nhánh else.',
          output: 'Bằng 0',
          metrics: { comparisons, swaps: 0, writes: 1, calls: 0 },
          node: 'end',
          edge: ['zero', 'end'],
          vars: v,
        })
      }
    }
    return steps
  },
}

/* ---------- for ---------- */
const forLoop: Algorithm = {
  id: 'for-loop',
  title: 'Vòng lặp for',
  group: 'Cấu trúc cơ bản',
  summary: 'Chu trình 4 pha của vòng for: Khởi tạo (1 lần) → Kiểm tra điều kiện → Chạy thân → Cập nhật biến đếm.',
  problem: 'Cho số nguyên dương n. Hãy tính tổng các số nguyên liên tiếp từ 1 đến n: s = 1 + 2 + … + n.',
  complexity: { time: 'O(n)', space: 'O(1)', hint: 'Lặp đúng n lần + 1 lần kiểm tra thoát' },
  code: [
    'int s = 0;',
    'for (int i = 1; i <= n; i++) {',
    '    s += i;',
    '}',
    'cout << s;',
  ],
  params: [{ key: 'n', label: 'Số lần lặp n', kind: 'number', value: '5', min: 1, max: 12 }],
  flow: {
    nodes: [
      { id: 'start', label: 's = 0', kind: 'start', x: 0, y: 3 },
      { id: 'init', label: 'i = 1', kind: 'process', x: 0, y: 1.8 },
      { id: 'cond', label: 'i <= n ?', kind: 'decision', x: 0, y: 0.4 },
      { id: 'body', label: 's += i', kind: 'process', x: 3.6, y: 0.4 },
      { id: 'inc', label: 'i++', kind: 'process', x: 3.6, y: 1.8 },
      { id: 'end', label: 'In s', kind: 'end', x: 0, y: -1 },
    ],
    edges: [
      ['start', 'init'],
      ['init', 'cond'],
      ['cond', 'body', 'Đúng'],
      ['body', 'inc'],
      ['inc', 'cond', 'Quay lại'],
      ['cond', 'end', 'Sai'],
    ],
  },
  run: (p) => {
    const n = num(p.n, 5, 1, 12)
    const values = Array.from({ length: n }, (_, k) => k + 1)
    const view = (i: number): ArrayView => ({
      values,
      indexBase: 1,
      pointers: i >= 1 && i <= n ? [{ name: 'i', index: i, tone: 'a' }] : [],
      done: values.slice(0, Math.max(0, Math.min(i - 1, n))).map((_, k) => k + 1),
    })
    let s = 0
    let comparisons = 0
    let writes = 1
    const steps: Step[] = [
      {
        line: 0,
        action: 'init',
        headline: 'Khởi tạo tổng tích lũy s = 0',
        note: 'Đặt biến tổng s = 0 trước khi bước vào vòng lặp.',
        reason: 'Phải khởi tạo bằng phần tử đơn vị của phép cộng (0) để tránh giá trị rác.',
        delta: [{ name: 's', after: '0' }],
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        node: 'start',
        vars: { n, s },
        array: view(0),
      },
      {
        line: 1,
        action: 'init',
        headline: 'Khởi tạo biến đếm i = 1',
        note: 'Phần khởi tạo (int i = 1) chỉ chạy duy nhất 1 lần khi mới bắt đầu vòng for.',
        delta: [{ name: 'i', after: '1' }],
        metrics: { comparisons, swaps: 0, writes: ++writes, calls: 0 },
        node: 'init',
        edge: ['start', 'init'],
        vars: { n, s, i: 1 },
        array: view(1),
      },
    ]
    for (let i = 1; i <= n; i++) {
      steps.push({
        line: 1,
        action: 'compare',
        headline: `Kiểm tra điều kiện lặp: ${i} <= ${n}`,
        note: `Điều kiện i <= n đúng, chương trình đi vào thân vòng lặp lần thứ ${i}.`,
        expr: { raw: 'i <= n', evaluated: `${i} <= ${n}`, result: true },
        metrics: { comparisons: ++comparisons, swaps: 0, writes, calls: 0 },
        node: 'cond',
        edge: i === 1 ? ['init', 'cond'] : ['inc', 'cond'],
        vars: { n, s, i },
        array: view(i),
      })
      const before = s
      s += i
      steps.push({
        line: 2,
        action: 'assign',
        headline: `Cộng dồn vào tổng: s = ${before} + ${i} = ${s}`,
        note: `Cột thứ ${i} (giá trị ${i}) được cộng vào tổng tích lũy s.`,
        reason: `Bất biến vòng lặp: sau bước thứ ${i}, s luôn bằng tổng 1 + 2 + … + ${i}.`,
        expr: { raw: 's += i', evaluated: `${before} + ${i}`, result: `= ${s}` },
        delta: [{ name: 's', before: String(before), after: String(s) }],
        metrics: { comparisons, swaps: 0, writes: ++writes, calls: 0 },
        node: 'body',
        edge: ['cond', 'body'],
        vars: { n, s, i },
        array: view(i),
      })
      steps.push({
        line: 1,
        action: 'assign',
        headline: `Tăng biến đếm: i = ${i} → ${i + 1}`,
        note: `Thực hiện i++ rồi quay ngược về kiểm tra điều kiện i <= n.`,
        delta: [{ name: 'i', before: String(i), after: String(i + 1) }],
        metrics: { comparisons, swaps: 0, writes: ++writes, calls: 0 },
        node: 'inc',
        edge: ['body', 'inc'],
        vars: { n, s, i: i + 1 },
        array: view(i + 1),
      })
    }
    steps.push({
      line: 1,
      action: 'branch',
      headline: `Điều kiện ${n + 1} <= ${n} SAI → Thoát lặp`,
      note: `Biến i đã vượt quá n, vòng lặp kết thúc an toàn.`,
      expr: { raw: 'i <= n', evaluated: `${n + 1} <= ${n}`, result: false },
      metrics: { comparisons: ++comparisons, swaps: 0, writes, calls: 0 },
      node: 'cond',
      edge: ['inc', 'cond'],
      vars: { n, s, i: n + 1 },
      array: view(n + 1),
    })
    steps.push({
      line: 4,
      action: 'done',
      headline: `Hoàn tất: In kết quả s = ${s}`,
      note: `Tổng các số từ 1 đến ${n} bằng ${s}.`,
      output: String(s),
      metrics: { comparisons, swaps: 0, writes, calls: 0 },
      node: 'end',
      edge: ['cond', 'end'],
      vars: { n, s, i: n + 1 },
      array: view(n + 1),
    })
    return steps
  },
}

/* ---------- while ---------- */
const whileLoop: Algorithm = {
  id: 'while-loop',
  title: 'Vòng lặp while (Chia đôi)',
  group: 'Cấu trúc cơ bản',
  summary: 'While lặp khi chưa biết trước số lần chạy. Chia đôi n liên tiếp cho tới khi n = 1 minh họa trực tiếp tốc độ O(log n).',
  problem: 'Cho số nguyên dương n. Mỗi bước thay n bằng phần nguyên của n / 2 cho đến khi n = 1. Đếm số lần chia đã thực hiện.',
  complexity: { time: 'O(log n)', space: 'O(1)', hint: 'Mỗi vòng giảm n đi một nửa' },
  code: [
    'int cnt = 0;',
    'while (n > 1) {',
    '    n /= 2;',
    '    cnt++;',
    '}',
    'cout << cnt;',
  ],
  params: [{ key: 'n', label: 'Giá trị n', kind: 'number', value: '37', min: 1, max: 100000 }],
  flow: {
    nodes: [
      { id: 'start', label: 'cnt = 0', kind: 'start', x: 0, y: 3 },
      { id: 'cond', label: 'n > 1 ?', kind: 'decision', x: 0, y: 1.6 },
      { id: 'div', label: 'n /= 2', kind: 'process', x: 3.6, y: 1.6 },
      { id: 'inc', label: 'cnt++', kind: 'process', x: 3.6, y: 0.2 },
      { id: 'end', label: 'In cnt', kind: 'end', x: 0, y: 0.2 },
    ],
    edges: [
      ['start', 'cond'],
      ['cond', 'div', 'Đúng'],
      ['div', 'inc'],
      ['inc', 'cond', 'Quay lại'],
      ['cond', 'end', 'Sai'],
    ],
  },
  run: (p) => {
    const startN = num(p.n, 37, 1, 100000)
    let n = startN
    let cnt = 0
    let comparisons = 0
    let writes = 1
    const steps: Step[] = [
      {
        line: 0,
        action: 'init',
        headline: `Khởi tạo n = ${n}, cnt = 0`,
        note: `Đếm số lần chia đôi nguyên để đưa n = ${n} về 1.`,
        reason: 'Đây chính là trực giác của log₂(n) — nền tảng của Tìm kiếm nhị phân và Chia để trị.',
        delta: [{ name: 'cnt', after: '0' }],
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        node: 'start',
        vars: { n, cnt },
      },
    ]
    while (true) {
      if (n > 1) {
        steps.push({
          line: 1,
          action: 'compare',
          headline: `Kiểm tra n > 1 (${n} > 1 → ĐÚNG)`,
          note: `n = ${n} vẫn lớn hơn 1 nên tiếp tục chia đôi.`,
          expr: { raw: 'n > 1', evaluated: `${n} > 1`, result: true },
          metrics: { comparisons: ++comparisons, swaps: 0, writes, calls: 0 },
          node: 'cond',
          edge: cnt === 0 ? ['start', 'cond'] : ['inc', 'cond'],
          vars: { n, cnt },
        })
        const old = n
        n = Math.trunc(n / 2)
        steps.push({
          line: 2,
          action: 'assign',
          headline: `Chia đôi nguyên: n = ${old} → ${n}`,
          note: `n /= 2 giảm giá trị xuống ít nhất một nửa (${old} / 2 = ${n}).`,
          expr: { raw: 'n /= 2', evaluated: `${old} / 2`, result: `= ${n}` },
          delta: [{ name: 'n', before: String(old), after: String(n) }],
          metrics: { comparisons, swaps: 0, writes: ++writes, calls: 0 },
          node: 'div',
          edge: ['cond', 'div'],
          vars: { n, cnt },
        })
        const oldCnt = cnt
        cnt++
        steps.push({
          line: 3,
          action: 'assign',
          headline: `Tăng bộ đếm: cnt = ${oldCnt} → ${cnt}`,
          note: `Đã thực hiện ${cnt} lần chia đôi. Quay lại kiểm tra điều kiện.`,
          delta: [{ name: 'cnt', before: String(oldCnt), after: String(cnt) }],
          metrics: { comparisons, swaps: 0, writes: ++writes, calls: 0 },
          node: 'inc',
          edge: ['div', 'inc'],
          vars: { n, cnt },
        })
      } else {
        steps.push({
          line: 1,
          action: 'branch',
          headline: `Điều kiện ${n} > 1 SAI → Dừng vòng while`,
          note: `n đã giảm về ${n}, không thể chia đôi tiếp.`,
          expr: { raw: 'n > 1', evaluated: `${n} > 1`, result: false },
          metrics: { comparisons: ++comparisons, swaps: 0, writes, calls: 0 },
          node: 'cond',
          edge: cnt === 0 ? ['start', 'cond'] : ['inc', 'cond'],
          vars: { n, cnt },
        })
        break
      }
    }
    steps.push({
      line: 5,
      action: 'done',
      headline: `Hoàn tất: ⌊log₂(${startN})⌋ = ${cnt}`,
      note: `Chỉ cần ${cnt} bước chia đôi để đưa ${startN} về 1.`,
      output: String(cnt),
      metrics: { comparisons, swaps: 0, writes, calls: 0 },
      node: 'end',
      edge: ['cond', 'end'],
      vars: { n, cnt },
    })
    return steps
  },
}

/* ---------- binary search ---------- */
const binarySearch: Algorithm = {
  id: 'binary-search',
  title: 'Tìm kiếm nhị phân',
  group: 'Tìm kiếm & Mảng',
  summary: 'So sánh phần tử giữa a[mid] với mốc x rồi loại bỏ thẳng một nửa đoạn tìm kiếm. Thanh mốc ngang trong 3D cho thấy chiều cao x so với từng cột.',
  problem: 'Cho dãy số nguyên a[1..n] đã sắp xếp tăng dần và một giá trị x. Hãy tìm vị trí (chỉ số từ 1) của x trong dãy.',
  complexity: { time: 'O(log n)', space: 'O(1)', hint: 'Mỗi vòng cắt 50% không gian tìm kiếm' },
  code: [
    'int l = 1, r = n;',
    'while (l <= r) {',
    '    int mid = (l + r) / 2;',
    '    if (a[mid] == x) return mid;',
    '    if (a[mid] < x) l = mid + 1;',
    '    else r = mid - 1;',
    '}',
    'return -1;',
  ],
  params: [
    { key: 'arr', label: 'Mảng (tự sắp xếp tăng dần)', kind: 'list', value: '2 5 8 12 16 23 38 56 72 91', hint: 'tối đa 14 phần tử' },
    { key: 'x', label: 'Giá trị cần tìm x', kind: 'number', value: '23', min: -999, max: 999 },
  ],
  run: (p) => {
    const raw = list(p.arr, [2, 5, 8, 12, 16, 23, 38, 56, 72, 91]).sort((u, w) => u - w)
    const n = raw.length
    const a = [0, ...raw] // 1-indexed: a[1..n]
    const x = num(p.x, 23, -999, 999)
    let comparisons = 0
    let writes = 2

    const view = (
      l: number,
      r: number,
      opts?: { mid?: number; found?: number; compare?: ArrayCompare },
    ): ArrayView => {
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
        found: opts?.found === undefined ? [] : [opts.found],
        compare: opts?.compare,
        targetValue: x,
        targetLabel: `x = ${x}`,
      }
    }

    let l = 1
    let r = n
    const maxStepsLog = Math.ceil(Math.log2(n + 1))
    const steps: Step[] = [
      {
        line: 0,
        action: 'init',
        headline: `Đặt khung tìm kiếm ban đầu [1..${r}]`,
        note: `Cần tìm x = ${x} trong mảng tăng dần gồm ${n} phần tử (tối đa khoảng ${maxStepsLog} vòng).`,
        reason: 'Thanh mốc ngang ở độ cao x giúp bạn so sánh trực tiếp a[mid] cao hay thấp hơn mục tiêu.',
        delta: [
          { name: 'l', after: '1' },
          { name: 'r', after: String(r) },
        ],
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { x, l, r },
        array: view(l, r),
      },
    ]

    while (l <= r) {
      const mid = Math.floor((l + r) / 2)
      steps.push({
        line: 2,
        action: 'assign',
        headline: `Chọn điểm giữa mid = ${mid} (a[${mid}] = ${a[mid]})`,
        note: `Đoạn [${l}..${r}] còn ${r - l + 1} phần tử. Chia đôi tại vị trí giữa mid = (${l} + ${r}) / 2 = ${mid}.`,
        reason: 'Chọn đúng điểm chính giữa đảm bảo dù rẽ nhánh nào ta cũng loại được tối đa một nửa số phần tử.',
        expr: { raw: '(l + r) / 2', evaluated: `(${l} + ${r}) / 2`, result: `= ${mid}` },
        delta: [{ name: 'mid', after: String(mid) }],
        metrics: { comparisons: ++comparisons, swaps: 0, writes: ++writes, calls: 0 },
        vars: { x, l, r, mid },
        array: view(l, r, { mid }),
      })

      if (a[mid] === x) {
        steps.push({
          line: 3,
          action: 'found',
          headline: `Khớp chính xác! a[${mid}] = ${a[mid]} == x`,
          note: `Tìm thấy x = ${x} tại vị trí ${mid} chỉ sau ${comparisons} phép so sánh!`,
          reason: `So với duyệt tuần tự phải xét tới ${mid} phần tử, tìm kiếm nhị phân thu hẹp theo lũy thừa 2.`,
          expr: { raw: 'a[mid] == x', evaluated: `a[${mid}] (${a[mid]}) == ${x}`, result: true },
          metrics: { comparisons: ++comparisons, swaps: 0, writes, calls: 0 },
          vars: { x, l, r, mid, kết_quả: mid },
          array: view(l, r, {
            mid,
            found: mid,
            compare: { indices: [mid], label: `${a[mid]} == ${x} ✓`, passed: true },
          }),
        })
        return steps
      }

      const goRight = a[mid] < x
      steps.push({
        line: goRight ? 4 : 5,
        action: 'compare',
        headline: `So sánh a[${mid}] (${a[mid]}) với x (${x})`,
        note: goRight
          ? `a[${mid}] = ${a[mid]} nhỏ hơn x = ${x} → loại bỏ toàn bộ nửa trái [${l}..${mid}].`
          : `a[${mid}] = ${a[mid]} lớn hơn x = ${x} → loại bỏ toàn bộ nửa phải [${mid}..${r}].`,
        reason: goRight
          ? `Vì mảng tăng dần, mọi phần tử từ vị trí ${l} đến ${mid} đều ≤ ${a[mid]} < ${x}, chắc chắn không thể bằng ${x}.`
          : `Vì mảng tăng dần, mọi phần tử từ vị trí ${mid} đến ${r} đều ≥ ${a[mid]} > ${x}, chắc chắn không thể bằng ${x}.`,
        expr: {
          raw: 'a[mid] < x',
          evaluated: `a[${mid}] (${a[mid]}) < ${x}`,
          result: goRight,
        },
        question: {
          prompt: `Hiện tại a[${mid}] = ${a[mid]} và cần tìm x = ${x}. Bước kế tiếp cập nhật biên nào?`,
          options: [
            `Tăng biên trái: l = mid + 1 = ${mid + 1} (bỏ nửa trái)`,
            `Giảm biên phải: r = mid - 1 = ${mid - 1} (bỏ nửa phải)`,
          ],
          correctIndex: goRight ? 0 : 1,
          explanation: goRight
            ? `Vì ${a[mid]} < ${x} và mảng tăng dần, x chỉ có thể nằm bên phải mid nên đặt l = ${mid + 1}.`
            : `Vì ${a[mid]} > ${x} và mảng tăng dần, x chỉ có thể nằm bên trái mid nên đặt r = ${mid - 1}.`,
        },
        metrics: { comparisons: ++comparisons, swaps: 0, writes, calls: 0 },
        vars: { x, l, r, mid },
        array: view(l, r, {
          mid,
          compare: {
            indices: [mid],
            label: goRight ? `${a[mid]} < ${x} → đi phải` : `${a[mid]} > ${x} → đi trái`,
            passed: goRight,
          },
        }),
      })

      if (goRight) {
        const oldL = l
        l = mid + 1
        steps.push({
          line: 4,
          action: 'assign',
          headline: `Dời biên trái: l = ${oldL} → ${l}`,
          note: `Khung tìm kiếm thu hẹp còn [${l}..${r}]. Các cột bên trái chìm xuống (đã bị loại).`,
          delta: [{ name: 'l', before: String(oldL), after: String(l) }],
          metrics: { comparisons, swaps: 0, writes: ++writes, calls: 0 },
          vars: { x, l, r, mid },
          array: view(l, r),
        })
      } else {
        const oldR = r
        r = mid - 1
        steps.push({
          line: 5,
          action: 'assign',
          headline: `Dời biên phải: r = ${oldR} → ${r}`,
          note: `Khung tìm kiếm thu hẹp còn [${l}..${r}]. Các cột bên phải chìm xuống (đã bị loại).`,
          delta: [{ name: 'r', before: String(oldR), after: String(r) }],
          metrics: { comparisons, swaps: 0, writes: ++writes, calls: 0 },
          vars: { x, l, r, mid },
          array: view(l, r),
        })
      }
    }

    steps.push({
      line: 7,
      action: 'done',
      headline: `Khung tìm kiếm rỗng (l = ${l} > r = ${r}) → Trả về -1`,
      note: `Mọi phần tử đã bị loại trừ hợp lệ. Không tồn tại ${x} trong mảng.`,
      expr: { raw: 'l <= r', evaluated: `${l} <= ${r}`, result: false },
      metrics: { comparisons: ++comparisons, swaps: 0, writes, calls: 0 },
      vars: { x, l, r, kết_quả: -1 },
      array: view(l, r),
    })
    return steps
  },
}

/* ---------- two pointers ---------- */
const twoPointers: Algorithm = {
  id: 'two-pointers',
  title: 'Hai con trỏ (Two Sum)',
  group: 'Tìm kiếm & Mảng',
  summary: 'Đặt hai con trỏ ở hai đầu mảng tăng dần. Mỗi bước tăng l hoặc giảm r loại bỏ toàn bộ một hàng/cột cặp vô ích, hạ độ phức tạp từ O(n²) xuống O(n).',
  problem: 'Cho dãy số nguyên a[1..n] đã sắp xếp tăng dần và số nguyên x. Hãy tìm một cặp chỉ số (l, r) với l < r sao cho tổng a[l] + a[r] = x.',
  complexity: { time: 'O(n)', space: 'O(1)', hint: 'Tổng số bước di chuyển l và r không quá n' },
  code: [
    'int l = 1, r = n;',
    'while (l < r) {',
    '    int s = a[l] + a[r];',
    '    if (s == x) return {l, r};',
    '    if (s < x) l++;',
    '    else r--;',
    '}',
    'return {-1, -1};',
  ],
  params: [
    { key: 'arr', label: 'Mảng (tự sắp xếp tăng dần)', kind: 'list', value: '1 3 4 6 8 11 14 19', hint: 'tối đa 14 phần tử' },
    { key: 'x', label: 'Tổng cần tìm x', kind: 'number', value: '17', min: -999, max: 999 },
  ],
  run: (p) => {
    const raw = list(p.arr, [1, 3, 4, 6, 8, 11, 14, 19]).sort((u, w) => u - w)
    const n = raw.length
    const a = [0, ...raw]
    const x = num(p.x, 17, -999, 999)
    let l = 1
    let r = n
    let comparisons = 0
    let writes = 2

    const view = (opts?: { found?: boolean; compare?: ArrayCompare }): ArrayView => ({
      values: raw,
      indexBase: 1,
      pointers: l <= n && r >= 1 ? [{ name: 'l', index: l, tone: 'a' }, { name: 'r', index: r, tone: 'b' }] : [],
      range: l <= r ? [l, r] : [2, 1],
      found: opts?.found ? [l, r] : [],
      compare: opts?.compare,
    })

    const steps: Step[] = [
      {
        line: 0,
        action: 'init',
        headline: `Đặt 2 con trỏ ở hai đầu: l = 1, r = ${r}`,
        note: `Tìm cặp (l, r) sao cho a[l] + a[r] = ${x}.`,
        reason: 'Con trỏ l giữ số nhỏ nhất còn lại, con trỏ r giữ số lớn nhất còn lại — giúp điều chỉnh tổng tăng hoặc giảm có chủ đích.',
        delta: [
          { name: 'l', after: '1' },
          { name: 'r', after: String(r) },
        ],
        metrics: { comparisons, swaps: 0, writes, calls: 0 },
        vars: { x, l, r },
        array: view(),
      },
    ]

    while (l < r) {
      const s = a[l] + a[r]
      const cmpLabel = `${a[l]} + ${a[r]} = ${s}`
      if (s === x) {
        steps.push({
          line: 3,
          action: 'found',
          headline: `Tìm thấy cặp (${a[l]}, ${a[r]}) có tổng = ${x}!`,
          note: `a[${l}] + a[${r}] = ${a[l]} + ${a[r]} = ${x}. Dừng thuật toán.`,
          reason: `Chỉ cần ${comparisons + 1} phép thử thay vì duyệt O(n²) = ${(n * (n - 1)) / 2} cặp.`,
          expr: { raw: 'a[l] + a[r] == x', evaluated: `${a[l]} + ${a[r]} == ${x}`, result: true },
          metrics: { comparisons: ++comparisons, swaps: 0, writes: ++writes, calls: 0 },
          vars: { x, l, r, s },
          array: view({
            found: true,
            compare: { indices: [l, r], label: `${cmpLabel} == ${x} ✓`, passed: true },
          }),
        })
        return steps
      }

      const tooSmall = s < x
      steps.push({
        line: 2,
        action: 'compare',
        headline: `Tổng hiện tại s = ${s} ${tooSmall ? '<' : '>'} ${x}`,
        note: tooSmall
          ? `a[${l}] + a[${r}] = ${s} còn nhỏ hơn ${x} → cần tăng tổng bằng cách dịch l sang phải.`
          : `a[${l}] + a[${r}] = ${s} lớn hơn ${x} → cần giảm tổng bằng cách dịch r sang trái.`,
        reason: tooSmall
          ? `Ngay cả khi ghép a[${l}] = ${a[l]} với phần tử lớn nhất còn lại a[${r}] = ${a[r]}, tổng vẫn nhỏ hơn ${x}. Nên a[${l}] không thể ghép với bất kỳ phần tử nào khác trong [${l}..${r}].`
          : `Ngay cả khi ghép a[${r}] = ${a[r]} với phần tử nhỏ nhất còn lại a[${l}] = ${a[l]}, tổng vẫn lớn hơn ${x}. Nên a[${r}] bị loại vĩnh viễn.`,
        expr: {
          raw: 'a[l] + a[r] < x',
          evaluated: `${a[l]} + ${a[r]} (${s}) < ${x}`,
          result: tooSmall,
        },
        question: {
          prompt: `Tổng a[${l}] + a[${r}] = ${s}, mục tiêu x = ${x}. Nên dịch con trỏ nào?`,
          options: [
            `Tăng l++ (l = ${l + 1}) để tổng lớn hơn`,
            `Giảm r-- (r = ${r - 1}) để tổng nhỏ hơn`,
          ],
          correctIndex: tooSmall ? 0 : 1,
          explanation: tooSmall
            ? `Vì ${s} < ${x}, ta cần số lớn hơn ở đầu trái nên tăng l++.`
            : `Vì ${s} > ${x}, ta cần số nhỏ hơn ở đầu phải nên giảm r--.`,
        },
        metrics: { comparisons: ++comparisons, swaps: 0, writes: ++writes, calls: 0 },
        vars: { x, l, r, s },
        array: view({
          compare: {
            indices: [l, r],
            label: tooSmall ? `${cmpLabel} < ${x}` : `${cmpLabel} > ${x}`,
            passed: false,
          },
        }),
      })

      if (tooSmall) {
        const old = l
        l++
        steps.push({
          line: 4,
          action: 'assign',
          headline: `Dịch con trỏ trái: l = ${old} → ${l}`,
          note: `Loại a[${old}] = ${a[old]} khỏi miền xét.`,
          delta: [{ name: 'l', before: String(old), after: String(l) }],
          metrics: { comparisons, swaps: 0, writes: ++writes, calls: 0 },
          vars: { x, l, r, s },
          array: view(),
        })
      } else {
        const old = r
        r--
        steps.push({
          line: 5,
          action: 'assign',
          headline: `Dịch con trỏ phải: r = ${old} → ${r}`,
          note: `Loại a[${old}] = ${a[old]} khỏi miền xét.`,
          delta: [{ name: 'r', before: String(old), after: String(r) }],
          metrics: { comparisons, swaps: 0, writes: ++writes, calls: 0 },
          vars: { x, l, r, s },
          array: view(),
        })
      }
    }

    steps.push({
      line: 7,
      action: 'done',
      headline: `Hai con trỏ gặp nhau (l = ${l}, r = ${r}) → Không có đáp án`,
      note: `Không tồn tại hai phần tử khác vị trí nào có tổng bằng ${x}.`,
      expr: { raw: 'l < r', evaluated: `${l} < ${r}`, result: false },
      metrics: { comparisons: ++comparisons, swaps: 0, writes, calls: 0 },
      vars: { x, l, r },
      array: view(),
    })
    return steps
  },
}

/* ---------- bubble sort ---------- */
const bubbleSort: Algorithm = {
  id: 'bubble-sort',
  title: 'Sắp xếp nổi bọt (Bubble Sort)',
  group: 'Sắp xếp',
  summary: 'So sánh từng cặp kề nhau và hoán đổi nếu sai thứ tự. Sau mỗi lượt i, phần tử lớn nhất còn lại sẽ "nổi" về đúng vị trí cuối dãy.',
  problem: 'Cho dãy n số nguyên a[1..n] chưa có thứ tự. Hãy sắp xếp dãy theo thứ tự tăng dần bằng cách liên tục so sánh và đổi chỗ các cặp phần tử đứng kề nhau.',
  complexity: { time: 'O(n²)', space: 'O(1)', hint: 'Tối đa n(n-1)/2 phép so sánh' },
  code: [
    'for (int i = 1; i <= n - 1; i++) {',
    '    for (int j = 1; j <= n - i; j++) {',
    '        if (a[j] > a[j + 1]) {',
    '            swap(a[j], a[j + 1]);',
    '        }',
    '    }',
    '}',
  ],
  params: [
    { key: 'arr', label: 'Mảng cần sắp xếp', kind: 'list', value: '29 10 14 37 13 6', hint: 'khuyên dùng 5–9 phần tử' },
  ],
  run: (p) => {
    const raw = list(p.arr, [29, 10, 14, 37, 13, 6], 10)
    const n = raw.length
    const a = [0, ...raw]
    const done: number[] = []
    let comparisons = 0
    let swaps = 0
    let writes = 0

    const view = (opts?: {
      j?: number
      compare?: ArrayCompare
      swap?: ArraySwap
      unsortedEnd?: number
    }): ArrayView => {
      const pointers: ArrayView['pointers'] = []
      if (opts?.j !== undefined) {
        pointers.push({ name: 'j', index: opts.j, tone: 'a' })
        if (opts.j + 1 <= n) pointers.push({ name: 'j+1', index: opts.j + 1, tone: 'b' })
      }
      return {
        values: a.slice(1),
        indexBase: 1,
        pointers,
        range: opts?.unsortedEnd !== undefined ? [1, opts.unsortedEnd] : [1, n],
        done: [...done],
        compare: opts?.compare,
        swap: opts?.swap,
      }
    }

    const steps: Step[] = [
      {
        line: 0,
        action: 'init',
        headline: `Bắt đầu sắp xếp mảng ${n} phần tử`,
        note: 'Mỗi lượt duyệt đẩy phần tử lớn nhất của đoạn chưa sắp xếp về cuối mảng.',
        reason: 'Các cột màu xanh lá ở bên phải là phần đã cố định đúng vị trí cuối cùng.',
        metrics: { comparisons, swaps, writes, calls: 0 },
        vars: { n },
        array: view(),
      },
    ]

    for (let i = 1; i <= n - 1; i++) {
      let swappedInPass = false
      const end = n - i + 1
      for (let j = 1; j <= n - i; j++) {
        const needSwap = a[j] > a[j + 1]
        steps.push({
          line: 2,
          action: 'compare',
          headline: `Lượt ${i}: So sánh a[${j}] (${a[j]}) và a[${j + 1}] (${a[j + 1]})`,
          note: needSwap
            ? `${a[j]} > ${a[j + 1]}: nghịch thế! Cần hoán đổi để đẩy số lớn hơn sang phải.`
            : `${a[j]} <= ${a[j + 1]}: đã đúng thứ tự tăng dần, giữ nguyên.`,
          expr: {
            raw: 'a[j] > a[j + 1]',
            evaluated: `${a[j]} > ${a[j + 1]}`,
            result: needSwap,
          },
          question:
            i === 1 && j <= 2
              ? {
                  prompt: `So sánh cặp kề a[${j}] = ${a[j]} và a[${j + 1}] = ${a[j + 1]}. Thuật toán sẽ làm gì?`,
                  options: ['Hoán đổi hai cột vì a[j] > a[j + 1]', 'Giữ nguyên vì đã đúng thứ tự'],
                  correctIndex: needSwap ? 0 : 1,
                  explanation: needSwap
                    ? `${a[j]} > ${a[j + 1]} là nghịch thế nên phải gọi swap(a[${j}], a[${j + 1}]).`
                    : `${a[j]} ≤ ${a[j + 1]} nên không cần đổi chỗ.`,
                }
              : undefined,
          metrics: { comparisons: ++comparisons, swaps, writes, calls: 0 },
          vars: { i, j, 'a[j]': a[j], 'a[j+1]': a[j + 1] },
          array: view({
            j,
            unsortedEnd: end,
            compare: {
              indices: [j, j + 1],
              label: needSwap ? `${a[j]} > ${a[j + 1]} → đổi` : `${a[j]} ≤ ${a[j + 1]} ✓`,
              passed: !needSwap,
            },
          }),
        })

        if (needSwap) {
          const leftVal = a[j]
          const rightVal = a[j + 1]
          ;[a[j], a[j + 1]] = [a[j + 1], a[j]]
          swaps++
          writes += 2
          swappedInPass = true
          steps.push({
            line: 3,
            action: 'swap',
            headline: `Hoán đổi a[${j}] ↔ a[${j + 1}] (${leftVal} ↔ ${rightVal})`,
            note: `Đưa ${leftVal} sang vị trí ${j + 1} và ${rightVal} về vị trí ${j}.`,
            reason: 'Mỗi phép đổi chỗ kề nhau giảm đúng 1 cặp nghịch thế trong mảng.',
            delta: [
              { name: `a[${j}]`, before: String(leftVal), after: String(a[j]) },
              { name: `a[${j + 1}]`, before: String(rightVal), after: String(a[j + 1]) },
            ],
            metrics: { comparisons, swaps, writes, calls: 0 },
            vars: { i, j, 'a[j]': a[j], 'a[j+1]': a[j + 1] },
            array: view({
              j,
              unsortedEnd: end,
              swap: { from: j, to: j + 1, label: `${leftVal} ↔ ${rightVal}` },
            }),
          })
        }
      }
      done.push(end)
      if (!swappedInPass) {
        for (let k = 1; k < end; k++) done.push(k)
        break
      }
    }
    if (!done.includes(1)) done.push(1)

    steps.push({
      line: 6,
      action: 'done',
      headline: `Sắp xếp hoàn tất! (${comparisons} so sánh, ${swaps} hoán đổi)`,
      note: `Mảng đã tăng dần: [${a.slice(1).join(', ')}].`,
      metrics: { comparisons, swaps, writes, calls: 0 },
      vars: { n, so_sánh: comparisons, hoán_đổi: swaps },
      array: { values: a.slice(1), indexBase: 1, pointers: [], done: Array.from({ length: n }, (_, idx) => idx + 1) },
    })
    return steps
  },
}

/* ---------- quick sort partition (HSG) ---------- */
const quickSortPartition: Algorithm = {
  id: 'quicksort-partition',
  title: 'Quick Sort (Phân hoạch Lomuto)',
  group: 'Sắp xếp',
  summary: 'Chọn chốt pivot ở cuối đoạn, dùng hai con trỏ i và j gom toàn bộ phần tử ≤ pivot sang trái rồi đặt pivot vào đúng vị trí cuối cùng của nó.',
  problem: 'Cho mảng a[l..r] và chọn chốt pivot = a[r]. Hãy phân hoạch mảng sao cho mọi phần tử ≤ pivot nằm bên trái, mọi phần tử > pivot nằm bên phải chốt.',
  complexity: { time: 'O(n log n)', space: 'O(log n)', hint: 'Trung bình O(n log n); mỗi bước phân hoạch mất O(độ dài đoạn)' },
  code: [
    'int pivot = a[r], i = l - 1;',
    'for (int j = l; j <= r - 1; j++) {',
    '    if (a[j] <= pivot) {',
    '        i++;',
    '        swap(a[i], a[j]);',
    '    }',
    '}',
    'swap(a[i + 1], a[r]);',
    'return i + 1; // vị trí cố định của pivot',
  ],
  params: [
    { key: 'arr', label: 'Mảng cần phân hoạch', kind: 'list', value: '38 14 27 9 42 18 22', hint: 'phần tử cuối làm pivot' },
  ],
  run: (p) => {
    const raw = list(p.arr, [38, 14, 27, 9, 42, 18, 22], 12)
    const n = raw.length
    const a = [0, ...raw]
    const l = 1
    const r = n
    const pivot = a[r]
    let i = l - 1
    let comparisons = 0
    let swaps = 0
    let writes = 2

    const view = (opts?: {
      j?: number
      compare?: ArrayCompare
      swap?: ArraySwap
      settled?: number
    }): ArrayView => {
      const pointers: ArrayView['pointers'] = []
      if (i >= 1 && i <= n) pointers.push({ name: 'i', index: i, tone: 'a' })
      if (opts?.j !== undefined) pointers.push({ name: 'j', index: opts.j, tone: 'b' })
      if (opts?.settled === undefined) pointers.push({ name: 'pivot', index: r, tone: 'c' })
      const done = opts?.settled !== undefined ? [opts.settled] : []
      return {
        values: a.slice(1),
        indexBase: 1,
        pointers,
        range: [l, r],
        done,
        found: opts?.settled !== undefined ? [opts.settled] : undefined,
        compare: opts?.compare,
        swap: opts?.swap,
        targetValue: pivot,
        targetLabel: `pivot = ${pivot}`,
        pivot: opts?.settled ?? r,
      }
    }

    const steps: Step[] = [
      {
        line: 0,
        action: 'init',
        headline: `Chọn chốt pivot = a[${r}] = ${pivot}`,
        note: `Thanh mốc ngang ở độ cao ${pivot} chia các cột thành hai nhóm: thấp hơn (≤ pivot) và cao hơn (> pivot).`,
        reason: 'Bất biến Lomuto: trong suốt vòng lặp, mọi phần tử trong [l..i] đều ≤ pivot và mọi phần tử trong [i+1..j-1] đều > pivot.',
        delta: [
          { name: 'pivot', after: String(pivot) },
          { name: 'i', after: String(i) },
        ],
        metrics: { comparisons, swaps, writes, calls: 0 },
        vars: { pivot, i, l, r },
        array: view(),
      },
    ]

    for (let j = l; j <= r - 1; j++) {
      const le = a[j] <= pivot
      steps.push({
        line: 2,
        action: 'compare',
        headline: `Xét a[${j}] = ${a[j]} so với pivot = ${pivot}`,
        note: le
          ? `${a[j]} <= ${pivot}: thuộc nhóm bên trái → mở rộng vùng ≤ pivot (tăng i và đổi chỗ).`
          : `${a[j]} > ${pivot}: thuộc nhóm bên phải → giữ nguyên vị trí, tiếp tục tăng j.`,
        reason: le
          ? 'Tăng i lên vị trí đầu tiên của vùng (> pivot) rồi hoán đổi a[i] với a[j] để duy trì bất biến phân vùng.'
          : 'Không cần đổi chỗ vì a[j] đang nằm sẵn ở cuối vùng (> pivot).',
        expr: { raw: 'a[j] <= pivot', evaluated: `a[${j}] (${a[j]}) <= ${pivot}`, result: le },
        question:
          j <= 3
            ? {
                prompt: `a[${j}] = ${a[j]} so với chốt pivot = ${pivot}. Có hoán đổi vào vùng bên trái không?`,
                options: ['Có — vì a[j] ≤ pivot, tăng i rồi swap(a[i], a[j])', 'Không — vì a[j] > pivot, bỏ qua'],
                correctIndex: le ? 0 : 1,
                explanation: le
                  ? `${a[j]} ≤ ${pivot} nên phải đưa về nửa trái [l..i].`
                  : `${a[j]} > ${pivot} nên nằm lại nửa phải [i+1..j].`,
              }
            : undefined,
        metrics: { comparisons: ++comparisons, swaps, writes, calls: 0 },
        vars: { pivot, i, j, 'a[j]': a[j] },
        array: view({
          j,
          compare: {
            indices: [j],
            label: le ? `${a[j]} ≤ ${pivot} → sang trái` : `${a[j]} > ${pivot} → giữ phải`,
            passed: le,
          },
        }),
      })

      if (le) {
        const oldI = i
        i++
        writes++
        if (i !== j) {
          const vi = a[i]
          const vj = a[j]
          ;[a[i], a[j]] = [a[j], a[i]]
          swaps++
          writes += 2
          steps.push({
            line: 4,
            action: 'swap',
            headline: `Tăng i (${oldI} → ${i}) & Hoán đổi a[${i}] ↔ a[${j}]`,
            note: `Đưa ${vj} (≤ ${pivot}) vào vùng trái tại vị trí ${i}, đẩy ${vi} (> ${pivot}) sang vị trí ${j}.`,
            delta: [
              { name: 'i', before: String(oldI), after: String(i) },
              { name: `a[${i}]`, before: String(vi), after: String(a[i]) },
              { name: `a[${j}]`, before: String(vj), after: String(a[j]) },
            ],
            metrics: { comparisons, swaps, writes, calls: 0 },
            vars: { pivot, i, j },
            array: view({
              j,
              swap: { from: i, to: j, label: `${vi} ↔ ${vj}` },
            }),
          })
        } else {
          steps.push({
            line: 3,
            action: 'assign',
            headline: `Tăng i (${oldI} → ${i}) — a[${i}] đã ở sẵn vùng trái`,
            note: `Vì i == j == ${i}, phần tử ${a[i]} đã nằm đúng đầu vùng ≤ pivot mà không cần đổi chỗ.`,
            delta: [{ name: 'i', before: String(oldI), after: String(i) }],
            metrics: { comparisons, swaps, writes, calls: 0 },
            vars: { pivot, i, j },
            array: view({ j }),
          })
        }
      }
    }

    const pos = i + 1
    const oldAtPos = a[pos]
    ;[a[pos], a[r]] = [a[r], a[pos]]
    swaps++
    writes += 2
    steps.push({
      line: 7,
      action: 'swap',
      headline: `Đặt chốt pivot = ${pivot} vào đúng ranh giới a[${pos}]`,
      note: `Hoán đổi a[${pos}] (${oldAtPos}) với a[${r}] (pivot = ${pivot}).`,
      reason: `Mọi phần tử trong [1..${pos - 1}] đều ≤ ${pivot} và mọi phần tử trong [${pos + 1}..${r}] đều > ${pivot}. Vị trí ${pos} của ${pivot} là cố định vĩnh viễn trong mảng đã sắp xếp!`,
      delta: [
        { name: `a[${pos}]`, before: String(oldAtPos), after: String(a[pos]) },
        { name: `a[${r}]`, before: String(pivot), after: String(a[r]) },
      ],
      metrics: { comparisons, swaps, writes, calls: 0 },
      vars: { pivot, vị_trí_pivot: pos },
      array: view({
        swap: pos !== r ? { from: pos, to: r, label: `đặt pivot ${pivot}` } : undefined,
        settled: pos,
      }),
    })

    steps.push({
      line: 8,
      action: 'found',
      headline: `Phân hoạch xong! Trả về vị trí pivot = ${pos}`,
      note: `Quick Sort sẽ gọi đệ quy độc lập lên nửa trái [1..${pos - 1}] và nửa phải [${pos + 1}..${r}].`,
      metrics: { comparisons, swaps, writes, calls: 0 },
      vars: { pivot, vị_trí_pivot: pos, so_sánh: comparisons, hoán_đổi: swaps },
      array: view({ settled: pos }),
    })

    return steps
  },
}

/* ---------- recursion (Fibonacci with repeated subproblem highlight) ---------- */
function buildFibTree(n: number): CallNode[] {
  const nodes: CallNode[] = []
  let leaf = 0
  const rec = (k: number, id: string, depth: number, parent?: string): number => {
    let x: number
    const index = nodes.length
    nodes.push({ id, label: `fib(${k})`, parent, x: 0, y: -depth * 2.3 })
    if (k <= 1) {
      x = leaf++ * 1.9
    } else {
      const left = rec(k - 1, `${id}L`, depth + 1, id)
      const right = rec(k - 2, `${id}R`, depth + 1, id)
      x = (left + right) / 2
    }
    nodes[index].x = x
    return x
  }
  rec(n, 'r', 0)
  return nodes
}

const recursion: Algorithm = {
  id: 'recursion',
  title: 'Đệ quy Fibonacci & Bài toán con lặp',
  group: 'Đệ quy & Quay lui',
  summary: 'Quan sát hạt dữ liệu đi xuống khi gọi hàm, đi ngược lên khi trả về, và các vòng cảnh báo bài toán con bị tính lặp lại — lý do cần Quy hoạch động (Memoization).',
  problem: 'Cho số nguyên không âm n. Hãy tính số Fibonacci thứ n theo định nghĩa đệ quy: F(0) = 0, F(1) = 1 và F(n) = F(n - 1) + F(n - 2).',
  complexity: { time: 'O(2ⁿ) → O(n) với DP', space: 'O(n) Stack', hint: 'Các nút có vòng đỏ bị tính lặp nhiều lần' },
  code: [
    'int fib(int n) {',
    '    if (n <= 1) return n;',
    '    return fib(n - 1) + fib(n - 2);',
    '}',
  ],
  params: [{ key: 'n', label: 'Giá trị n', kind: 'number', value: '4', min: 1, max: 6 }],
  callTree: (p) => buildFibTree(num(p.n, 4, 1, 6)),
  run: (p) => {
    const n = num(p.n, 4, 1, 6)
    const steps: Step[] = []
    const entered: string[] = []
    const stack: string[] = []
    const done: Record<string, number> = {}
    const seenLabels = new Map<string, string[]>()
    const repeated = new Set<string>()
    let comparisons = 0
    let calls = 0
    let maxStackDepth = 0

    const snap = (
      line: number,
      action: StepAction,
      headline: string,
      note: string,
      active: string,
      kVal: number,
      extra?: { reason?: string; expr?: StepExpr; flow?: CallFlow; question?: StepQuestion },
    ): Step => ({
      line,
      action,
      headline,
      note,
      reason: extra?.reason,
      expr: extra?.expr,
      question: extra?.question,
      metrics: { comparisons, swaps: 0, writes: 0, calls, maxStackDepth },
      vars: { n: kVal, 'độ sâu stack': stack.length, 'tổng lời gọi': calls },
      calls: {
        active,
        entered: [...entered],
        stack: [...stack],
        done: { ...done },
        flow: extra?.flow,
        repeated: [...repeated],
      },
    })

    const rec = (kVal: number, id: string, parent?: string): number => {
      const label = `fib(${kVal})`
      const prevIds = seenLabels.get(label) ?? []
      const isDuplicate = prevIds.length > 0
      prevIds.push(id)
      seenLabels.set(label, prevIds)
      if (isDuplicate) {
        prevIds.forEach((pid) => repeated.add(pid))
      }

      entered.push(id)
      stack.push(label)
      calls++
      if (stack.length > maxStackDepth) maxStackDepth = stack.length

      steps.push(
        snap(
          0,
          'call',
          isDuplicate ? `Gọi lại ${label} (Bị tính lặp lần ${prevIds.length}!)` : `Gọi ${label} → Đẩy vào Call Stack`,
          isDuplicate
            ? `Bài toán con ${label} đã từng được tính trước đó nhưng đệ quy thường vẫn phải tính lại từ đầu.`
            : `Tạo khung ngăn xếp mới cho ${label} ở độ sâu ${stack.length}.`,
          id,
          kVal,
          {
            reason: isDuplicate
              ? 'Đây là hiện tượng "bài toán con gối nhau" (Overlapping Subproblems). Lưu kết quả vào mảng memo[] sẽ cắt bỏ toàn bộ nhánh lặp này!'
              : 'Hàm cha tạm dừng trên Stack để chờ hàm con hoàn thành.',
            flow: parent ? { from: parent, to: id, kind: 'call', label } : undefined,
          },
        ),
      )

      comparisons++
      if (kVal <= 1) {
        done[id] = kVal
        stack.pop()
        steps.push(
          snap(
            1,
            'return',
            `Trường hợp cơ sở: ${label} trả về ${kVal}`,
            `n = ${kVal} <= 1 nên không gọi đệ quy nữa; trả kết quả ${kVal} lên nút cha và rút khỏi Stack.`,
            parent ?? id,
            kVal,
            {
              expr: { raw: 'n <= 1', evaluated: `${kVal} <= 1`, result: true },
              flow: parent ? { from: id, to: parent, kind: 'return', label: `= ${kVal}` } : undefined,
            },
          ),
        )
        return kVal
      }

      steps.push(
        snap(
          2,
          'branch',
          `${label} chưa dừng → Gọi nhánh trái fib(${kVal - 1}) trước`,
          `Cần tính cả fib(${kVal - 1}) và fib(${kVal - 2}). Theo thứ tự đánh giá, máy tính đi sâu xuống nhánh trái trước (DFS).`,
          id,
          kVal,
          {
            expr: { raw: 'n <= 1', evaluated: `${kVal} <= 1`, result: false },
            question:
              id === 'r'
                ? {
                    prompt: `Tại nút gốc fib(${kVal}), lời gọi nào được đẩy vào Call Stack tiếp theo?`,
                    options: [`fib(${kVal - 1}) — đi sâu nhánh trái trước`, `fib(${kVal - 2}) — đi nhánh phải trước`],
                    correctIndex: 0,
                    explanation: `Biểu thức fib(${kVal - 1}) + fib(${kVal - 2}) gọi nhánh trái fib(${kVal - 1}) trước và giữ fib(${kVal}) chờ trên Stack.`,
                  }
                : undefined,
          },
        ),
      )
      const a = rec(kVal - 1, `${id}L`, id)

      steps.push(
        snap(
          2,
          'branch',
          `Đã có fib(${kVal - 1}) = ${a} → Gọi tiếp nhánh phải fib(${kVal - 2})`,
          `Quay lại ${label} trên đỉnh Stack, tiếp tục tính vế phải fib(${kVal - 2}).`,
          id,
          kVal,
        ),
      )
      const b = rec(kVal - 2, `${id}R`, id)

      const res = a + b
      done[id] = res
      stack.pop()
      steps.push(
        snap(
          2,
          parent ? 'return' : 'done',
          `${label} = ${a} + ${b} = ${res} → Rút khỏi Stack`,
          parent
            ? `Cộng kết quả 2 nhánh con (${a} + ${b} = ${res}) rồi gửi ngược lên nút cha.`
            : `Hoàn tất toàn bộ cây đệ quy! fib(${kVal}) = ${res} sau tổng cộng ${calls} lời gọi hàm.`,
          parent ?? id,
          kVal,
          {
            expr: { raw: 'fib(n-1) + fib(n-2)', evaluated: `${a} + ${b}`, result: `= ${res}` },
            flow: parent ? { from: id, to: parent, kind: 'return', label: `= ${res}` } : undefined,
            reason: !parent && repeated.size > 0
              ? `Có ${repeated.size} nút nằm trong nhóm bị tính lặp (vòng màu cam). Với Quy hoạch động chỉ cần tính ${n + 1} trạng thái thay vì ${calls} lời gọi!`
              : undefined,
          },
        ),
      )
      return res
    }

    rec(n, 'r')
    return steps
  },
}

export const algorithmGroups: AlgorithmGroup[] = [
  'Tìm kiếm & Mảng',
  'Sắp xếp',
  'Cấu trúc dữ liệu',
  'Đệ quy & Quay lui',
  'Quy hoạch động',
  'Đồ thị & Lưới 2D',
  'Cấu trúc cơ bản',
]

export const algorithms: Algorithm[] = enrichAlgorithms([
  binarySearch,
  twoPointers,
  bubbleSort,
  quickSortPartition,
  recursion,
  ifElse,
  forLoop,
  whileLoop,
  ...batchAAlgorithms,
  ...batchBAlgorithms,
  ...batchCAlgorithms,
  ...batchDAlgorithms,
  ...batchEAlgorithms,
  priorityPrinterAlgo,
])

export const catalogTree = buildCatalogTree(algorithms, algorithmGroups)

export function defaultParams(algorithm: Algorithm) {
  return Object.fromEntries(algorithm.params.map((param) => [param.key, param.value]))
}
