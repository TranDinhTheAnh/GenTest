export type Param = {
  key: string
  label: string
  kind: 'number' | 'list'
  value: string
  min?: number
  max?: number
  hint?: string
}

export type FlowNode = {
  id: string
  label: string
  kind: 'start' | 'process' | 'decision' | 'end'
  x: number
  y: number
}

export type PointerTone = 'a' | 'b' | 'c'

export type ArrayView = {
  values: number[]
  pointers: { name: string; index: number; tone: PointerTone }[]
  range?: [number, number]
  done?: number[]
  found?: number[]
}

export type CallNode = {
  id: string
  label: string
  parent?: string
  x: number
  y: number
}

export type CallState = {
  active: string
  entered: string[]
  stack: string[]
  done: Record<string, number>
}

export type Step = {
  line: number
  note: string
  vars: Record<string, string | number>
  node?: string
  array?: ArrayView
  calls?: CallState
  scalars?: { name: string; value: string; changed: boolean }[]
  arrays?: { name: string; view: ArrayView }[]
  output?: string
}

export type Algorithm = {
  id: string
  title: string
  group: 'Cấu trúc điều khiển' | 'Giải thuật'
  summary: string
  code: string[]
  params: Param[]
  flow?: { nodes: FlowNode[]; edges: [string, string, string?][] }
  callTree?: (params: Record<string, string>) => CallNode[]
  run: (params: Record<string, string>) => Step[]
}

function num(value: string | undefined, fallback: number, min: number, max: number) {
  const parsed = Math.trunc(Number(value))
  if (!Number.isFinite(parsed)) return fallback
  return Math.min(max, Math.max(min, parsed))
}

function list(value: string | undefined, fallback: number[], max = 14) {
  const parsed = (value ?? '')
    .split(/[\s,;]+/)
    .filter(Boolean)
    .map(Number)
    .filter(Number.isFinite)
    .map((n) => Math.trunc(n))
    .slice(0, max)
  return parsed.length ? parsed : fallback
}

/* ---------- if / else ---------- */
const ifElse: Algorithm = {
  id: 'if-else',
  title: 'Rẽ nhánh if / else',
  group: 'Cấu trúc điều khiển',
  summary: 'Chương trình kiểm tra từng điều kiện theo thứ tự và chỉ đi vào nhánh đầu tiên đúng.',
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
    const steps: Step[] = [
      { line: 0, node: 'start', note: `Chương trình bắt đầu với x = ${x}.`, vars: v },
      { line: 1, node: 'd1', note: `Kiểm tra điều kiện x > 0, tức ${x} > 0.`, vars: v },
    ]
    if (x > 0) {
      steps.push({ line: 2, node: 'pos', note: `${x} > 0 là ĐÚNG nên vào nhánh đầu tiên và in "Dương". Các nhánh còn lại bị bỏ qua.`, vars: v })
    } else {
      steps.push({ line: 3, node: 'd2', note: `${x} > 0 là SAI nên xuống nhánh else if. Kiểm tra x < 0, tức ${x} < 0.`, vars: v })
      if (x < 0) {
        steps.push({ line: 4, node: 'neg', note: `${x} < 0 là ĐÚNG nên in "Âm".`, vars: v })
      } else {
        steps.push({ line: 6, node: 'zero', note: `${x} < 0 cũng SAI nên chạy nhánh else cuối cùng và in "Bằng 0".`, vars: v })
      }
    }
    steps.push({ line: 7, node: 'end', note: 'Thoát khỏi khối if/else, chương trình kết thúc.', vars: v })
    return steps
  },
}

/* ---------- for ---------- */
const forLoop: Algorithm = {
  id: 'for-loop',
  title: 'Vòng lặp for',
  group: 'Cấu trúc điều khiển',
  summary: 'Vòng for gồm khởi tạo, điều kiện, thân và bước tăng. Ví dụ này cộng các số từ 1 đến n.',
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
      pointers: i >= 1 && i <= n ? [{ name: 'i', index: i - 1, tone: 'a' }] : [],
      done: values.slice(0, Math.max(0, Math.min(i - 1, n))).map((_, k) => k),
    })
    let s = 0
    const steps: Step[] = [
      { line: 0, node: 'start', note: 'Khởi tạo tổng s = 0 trước khi lặp.', vars: { n, s }, array: view(0) },
      { line: 1, node: 'init', note: 'Khởi tạo biến đếm i = 1. Bước này chỉ chạy một lần.', vars: { n, s, i: 1 }, array: view(1) },
    ]
    for (let i = 1; i <= n; i++) {
      steps.push({ line: 1, node: 'cond', note: `Kiểm tra i <= n, tức ${i} <= ${n}: ĐÚNG, vào thân vòng lặp.`, vars: { n, s, i }, array: view(i) })
      const before = s
      s += i
      steps.push({ line: 2, node: 'body', note: `s += i nên s = ${before} + ${i} = ${s}.`, vars: { n, s, i }, array: view(i) })
      steps.push({ line: 1, node: 'inc', note: `Hết thân vòng lặp, thực hiện i++ nên i = ${i + 1}.`, vars: { n, s, i: i + 1 }, array: view(i + 1) })
    }
    steps.push({ line: 1, node: 'cond', note: `Kiểm tra i <= n, tức ${n + 1} <= ${n}: SAI, thoát vòng lặp.`, vars: { n, s, i: n + 1 }, array: view(n + 1) })
    steps.push({ line: 4, node: 'end', note: `In kết quả s = ${s}.`, vars: { n, s, i: n + 1 }, array: view(n + 1) })
    return steps
  },
}

/* ---------- while ---------- */
const whileLoop: Algorithm = {
  id: 'while-loop',
  title: 'Vòng lặp while',
  group: 'Cấu trúc điều khiển',
  summary: 'While lặp khi điều kiện còn đúng. Ví dụ này đếm số lần chia đôi n cho đến khi n còn 1.',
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
    let n = num(p.n, 37, 1, 100000)
    let cnt = 0
    const steps: Step[] = [{ line: 0, node: 'start', note: `Bắt đầu với n = ${n}, đặt cnt = 0.`, vars: { n, cnt } }]
    while (true) {
      if (n > 1) {
        steps.push({ line: 1, node: 'cond', note: `Kiểm tra n > 1, tức ${n} > 1: ĐÚNG, vào thân vòng lặp.`, vars: { n, cnt } })
        const old = n
        n = Math.trunc(n / 2)
        steps.push({ line: 2, node: 'div', note: `n /= 2 nên n = ${old} / 2 = ${n} (chia nguyên).`, vars: { n, cnt } })
        cnt++
        steps.push({ line: 3, node: 'inc', note: `Tăng bộ đếm: cnt = ${cnt}. Rồi quay lại kiểm tra điều kiện.`, vars: { n, cnt } })
      } else {
        steps.push({ line: 1, node: 'cond', note: `Kiểm tra n > 1, tức ${n} > 1: SAI, thoát vòng lặp.`, vars: { n, cnt } })
        break
      }
    }
    steps.push({ line: 5, node: 'end', note: `In cnt = ${cnt}.`, vars: { n, cnt } })
    return steps
  },
}

/* ---------- binary search ---------- */
const binarySearch: Algorithm = {
  id: 'binary-search',
  title: 'Tìm kiếm nhị phân',
  group: 'Giải thuật',
  summary: 'Mỗi bước so sánh phần tử giữa rồi loại bỏ một nửa đoạn tìm kiếm. Mảng phải được sắp xếp tăng dần.',
  code: [
    'int lo = 0, hi = n - 1;',
    'while (lo <= hi) {',
    '    int mid = (lo + hi) / 2;',
    '    if (a[mid] == x) return mid;',
    '    if (a[mid] < x) lo = mid + 1;',
    '    else hi = mid - 1;',
    '}',
    'return -1;',
  ],
  params: [
    { key: 'arr', label: 'Mảng (tự sắp xếp tăng dần)', kind: 'list', value: '2 5 8 12 16 23 38 56 72 91', hint: 'tối đa 14 phần tử' },
    { key: 'x', label: 'Giá trị cần tìm x', kind: 'number', value: '23', min: -999, max: 999 },
  ],
  run: (p) => {
    const a = list(p.arr, [1, 3, 5, 7, 9]).sort((u, w) => u - w)
    const x = num(p.x, 23, -999, 999)
    const n = a.length
    const view = (lo: number, hi: number, mid?: number, found?: number): ArrayView => {
      const pointers: ArrayView['pointers'] = []
      if (lo <= hi) {
        pointers.push({ name: 'lo', index: lo, tone: 'a' }, { name: 'hi', index: hi, tone: 'b' })
      }
      if (mid !== undefined) pointers.push({ name: 'mid', index: mid, tone: 'c' })
      return { values: a, pointers, range: lo <= hi ? [lo, hi] : [1, 0], found: found === undefined ? [] : [found] }
    }
    let lo = 0
    let hi = n - 1
    const steps: Step[] = [
      { line: 0, note: `Cần tìm x = ${x} trong mảng đã sắp xếp. Đặt lo = 0, hi = ${hi} để cả mảng là đoạn tìm kiếm.`, vars: { x, lo, hi }, array: view(lo, hi) },
    ]
    while (lo <= hi) {
      steps.push({ line: 1, note: `Điều kiện lo <= hi, tức ${lo} <= ${hi}: ĐÚNG. Đoạn tìm kiếm vẫn còn phần tử.`, vars: { x, lo, hi }, array: view(lo, hi) })
      const mid = Math.floor((lo + hi) / 2)
      steps.push({ line: 2, note: `mid = (${lo} + ${hi}) / 2 = ${mid}. Phần tử giữa là a[${mid}] = ${a[mid]}.`, vars: { x, lo, hi, mid }, array: view(lo, hi, mid) })
      if (a[mid] === x) {
        steps.push({ line: 3, note: `a[${mid}] = ${a[mid]} bằng x = ${x}. Tìm thấy tại vị trí ${mid}!`, vars: { x, lo, hi, mid }, array: view(lo, hi, mid, mid) })
        return steps
      }
      steps.push({ line: 3, note: `a[${mid}] = ${a[mid]} khác x = ${x}, chưa tìm thấy.`, vars: { x, lo, hi, mid }, array: view(lo, hi, mid) })
      if (a[mid] < x) {
        lo = mid + 1
        steps.push({ line: 4, note: `${a[mid]} < ${x} nên x nằm bên phải. Loại bỏ nửa trái: lo = mid + 1 = ${lo}.`, vars: { x, lo, hi, mid }, array: view(lo, hi) })
      } else {
        hi = mid - 1
        steps.push({ line: 5, note: `${a[mid]} > ${x} nên x nằm bên trái. Loại bỏ nửa phải: hi = mid - 1 = ${hi}.`, vars: { x, lo, hi, mid }, array: view(lo, hi) })
      }
    }
    steps.push({ line: 1, note: `Điều kiện lo <= hi, tức ${lo} <= ${hi}: SAI. Đoạn tìm kiếm đã rỗng.`, vars: { x, lo, hi }, array: view(lo, hi) })
    steps.push({ line: 7, note: `Không có phần tử nào bằng ${x}, trả về -1.`, vars: { x, lo, hi, kết_quả: -1 }, array: view(lo, hi) })
    return steps
  },
}

/* ---------- two pointers ---------- */
const twoPointers: Algorithm = {
  id: 'two-pointers',
  title: 'Hai con trỏ',
  group: 'Giải thuật',
  summary: 'Tìm hai phần tử có tổng bằng x trong mảng đã sắp xếp: con trỏ trái tăng khi tổng nhỏ, con trỏ phải giảm khi tổng lớn.',
  code: [
    'int l = 0, r = n - 1;',
    'while (l < r) {',
    '    int s = a[l] + a[r];',
    '    if (s == x) return {l, r};',
    '    if (s < x) l++;',
    '    else r--;',
    '}',
    'return không có đáp án;',
  ],
  params: [
    { key: 'arr', label: 'Mảng (tự sắp xếp tăng dần)', kind: 'list', value: '1 3 4 6 8 11 14 19', hint: 'tối đa 14 phần tử' },
    { key: 'x', label: 'Tổng cần tìm x', kind: 'number', value: '17', min: -999, max: 999 },
  ],
  run: (p) => {
    const a = list(p.arr, [1, 2, 3, 4]).sort((u, w) => u - w)
    const x = num(p.x, 17, -999, 999)
    let l = 0
    let r = a.length - 1
    const view = (found?: boolean): ArrayView => ({
      values: a,
      pointers: l < a.length && r >= 0 ? [{ name: 'l', index: l, tone: 'a' }, { name: 'r', index: r, tone: 'b' }] : [],
      range: l <= r ? [l, r] : [1, 0],
      found: found ? [l, r] : [],
    })
    const steps: Step[] = [
      { line: 0, note: `Cần tìm hai phần tử có tổng ${x}. Đặt l ở đầu mảng (0) và r ở cuối mảng (${r}).`, vars: { x, l, r }, array: view() },
    ]
    while (l < r) {
      steps.push({ line: 1, note: `Điều kiện l < r, tức ${l} < ${r}: ĐÚNG, hai con trỏ chưa gặp nhau.`, vars: { x, l, r }, array: view() })
      const s = a[l] + a[r]
      steps.push({ line: 2, note: `s = a[${l}] + a[${r}] = ${a[l]} + ${a[r]} = ${s}.`, vars: { x, l, r, s }, array: view() })
      if (s === x) {
        steps.push({ line: 3, note: `s = ${s} bằng x = ${x}. Tìm được cặp (${a[l]}, ${a[r]}) tại vị trí ${l} và ${r}!`, vars: { x, l, r, s }, array: view(true) })
        return steps
      }
      steps.push({ line: 3, note: `s = ${s} khác x = ${x}.`, vars: { x, l, r, s }, array: view() })
      if (s < x) {
        l++
        steps.push({ line: 4, note: `${s} < ${x}: tổng quá nhỏ. Vì mảng tăng dần, ta cần số lớn hơn ở bên trái nên l++ (l = ${l}).`, vars: { x, l, r, s }, array: view() })
      } else {
        r--
        steps.push({ line: 5, note: `${s} > ${x}: tổng quá lớn. Cần số nhỏ hơn ở bên phải nên r-- (r = ${r}).`, vars: { x, l, r, s }, array: view() })
      }
    }
    steps.push({ line: 1, note: `Điều kiện l < r, tức ${l} < ${r}: SAI. Hai con trỏ đã gặp nhau.`, vars: { x, l, r }, array: view() })
    steps.push({ line: 7, note: `Không có cặp nào có tổng ${x}.`, vars: { x, l, r }, array: view() })
    return steps
  },
}

/* ---------- recursion ---------- */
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
  title: 'Đệ quy (Fibonacci)',
  group: 'Giải thuật',
  summary: 'Hàm gọi chính nó với bài toán nhỏ hơn. Cây bên dưới là các lời gọi, còn ngăn xếp (stack) bên trái là các lời gọi đang chờ.',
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
    const snap = (line: number, note: string, active: string, kVal: number): Step => ({
      line,
      note,
      vars: { n: kVal, 'độ sâu stack': stack.length },
      calls: { active, entered: [...entered], stack: [...stack], done: { ...done } },
    })
    const rec = (kVal: number, id: string): number => {
      entered.push(id)
      stack.push(`fib(${kVal})`)
      steps.push(snap(0, `Gọi fib(${kVal}). Lời gọi này được đẩy vào ngăn xếp.`, id, kVal))
      if (kVal <= 1) {
        steps.push(snap(1, `n = ${kVal} <= 1 là trường hợp cơ sở, dừng đệ quy và trả về ${kVal}.`, id, kVal))
        done[id] = kVal
        stack.pop()
        steps.push(snap(1, `fib(${kVal}) trả về ${kVal} và bị lấy ra khỏi ngăn xếp.`, id, kVal))
        return kVal
      }
      steps.push(snap(1, `n = ${kVal} > 1 nên chưa phải trường hợp cơ sở.`, id, kVal))
      steps.push(snap(2, `Gọi fib(${kVal - 1}) trước, fib(${kVal}) phải chờ kết quả.`, id, kVal))
      const a = rec(kVal - 1, `${id}L`)
      steps.push(snap(2, `Đã có fib(${kVal - 1}) = ${a}. Tiếp theo gọi fib(${kVal - 2}).`, id, kVal))
      const b = rec(kVal - 2, `${id}R`)
      done[id] = a + b
      stack.pop()
      steps.push(snap(2, `fib(${kVal}) = fib(${kVal - 1}) + fib(${kVal - 2}) = ${a} + ${b} = ${a + b}. Trả về và lấy khỏi ngăn xếp.`, id, kVal))
      return a + b
    }
    rec(n, 'r')
    return steps
  },
}

export const algorithms: Algorithm[] = [ifElse, forLoop, whileLoop, binarySearch, twoPointers, recursion]

export function defaultParams(algorithm: Algorithm) {
  return Object.fromEntries(algorithm.params.map((param) => [param.key, param.value]))
}
