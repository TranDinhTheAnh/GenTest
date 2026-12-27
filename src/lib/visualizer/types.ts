export type ParamOption = {
  value: string
  label: string
  shortLabel?: string
}

export type Param = {
  key: string
  label: string
  kind: 'number' | 'list' | 'select'
  value: string
  min?: number
  max?: number
  hint?: string
  options?: ParamOption[]
}

export type FlowNode = {
  id: string
  label: string
  kind: 'start' | 'process' | 'decision' | 'end'
  x: number
  y: number
}

export type PointerTone = 'a' | 'b' | 'c'

export type StepAction =
  | 'init'
  | 'compare'
  | 'swap'
  | 'assign'
  | 'branch'
  | 'call'
  | 'return'
  | 'found'
  | 'output'
  | 'done'

export type StepExpr = {
  raw: string
  evaluated: string
  result?: boolean | string
}

export type VarDelta = {
  name: string
  before?: string
  after: string
}

export type StepQuestion = {
  prompt: string
  options: string[]
  correctIndex: number
  explanation: string
}

export type StepMetrics = {
  comparisons: number
  swaps: number
  writes: number
  calls: number
  maxStackDepth?: number
}

export type ArrayCompare = {
  indices: [number, number] | [number]
  label: string
  passed?: boolean
}

export type ArraySwap = {
  from: number
  to: number
  label?: string
}

export type ArrayView = {
  values: number[]
  indexBase?: number
  pointers: { name: string; index: number; tone: PointerTone }[]
  range?: [number, number]
  done?: number[]
  found?: number[]
  compare?: ArrayCompare
  swap?: ArraySwap
  targetValue?: number
  targetLabel?: string
  pivot?: number
}

export type CallNode = {
  id: string
  label: string
  parent?: string
  x: number
  y: number
}

export type CallFlow = {
  from: string
  to: string
  kind: 'call' | 'return'
  label: string
}

export type CallState = {
  active: string
  entered: string[]
  stack: string[]
  done: Record<string, number | string>
  flow?: CallFlow
  repeated?: string[]
}

/* ---------- New 3D structure views (Batch B & C) ---------- */
export type GridCellState =
  | 'idle'
  | 'wall'
  | 'start'
  | 'goal'
  | 'active'
  | 'queued'
  | 'visited'
  | 'path'
  | 'prime'
  | 'composite'
  | 'marked'

export type GridCell = {
  r: number
  c: number
  label: string
  subLabel?: string
  height: number
  state: GridCellState
}

export type GridView = {
  rows: number
  cols: number
  cells: GridCell[]
  queueLabel?: string
  queueItems?: string[]
  title?: string
}

export type GraphNode = {
  id: string
  label: string
  x: number
  y: number
  dist?: string
  badge?: string
  state: 'idle' | 'active' | 'frontier' | 'settled' | 'path'
}

export type GraphEdge = {
  from: string
  to: string
  weight?: number | string
  directed?: boolean
  state?: 'idle' | 'inspect' | 'relaxed' | 'tree' | 'rejected'
}

export type GraphView = {
  title?: string
  directed?: boolean
  nodes: GraphNode[]
  edges: GraphEdge[]
  flow?: { from: string; to: string; label?: string; good?: boolean }
  pqLabel?: string
  pqItems?: string[]
}

export type TableDependency = {
  from: [number, number]
  label?: string
  chosen?: boolean
}

export type TableView = {
  title?: string
  rowHeaders: string[]
  colHeaders: string[]
  values: (number | null)[][]
  active?: [number, number]
  deps?: TableDependency[]
  path?: [number, number][]
}

export type SegTreeNode = {
  id: number
  l: number
  r: number
  value: number
  x: number
  y: number
  parent?: number
  state: 'idle' | 'active' | 'covered' | 'partial' | 'updated'
}

export type SegTreeView = {
  nodes: SegTreeNode[]
  queryRange?: [number, number]
  title?: string
}

export type DequeItemState = 'idle' | 'front' | 'back' | 'pop-front' | 'pop-back' | 'push-back' | 'answer'

export type DequeItem = {
  index: number
  value: number
  state?: DequeItemState
}

export type DequeAnswer = {
  window: string
  value: number | null
  active?: boolean
}

export type DequeView = {
  title: string
  orderLabel?: string
  items: DequeItem[]
  minVal: number
  maxVal: number
  capacity?: number
  frontOp?: string
  backOp?: string
  answers?: DequeAnswer[]
  answerLabel?: string
}

export type AnswerProbe = {
  value: number
  ok: boolean
}

export type AnswerSpaceView = {
  title: string
  min: number
  max: number
  l: number
  r: number
  mid?: number
  ans?: number
  status?: 'checking' | 'ok' | 'fail' | 'done'
  statusLabel?: string
  probes: AnswerProbe[]
}

export type PrinterDocState = 'idle' | 'group' | 'active' | 'counted' | 'selected' | 'printed' | 'skipped'

export type PrinterDoc = {
  idx: number
  p: number
  state: PrinterDocState
  printOrder?: number
  isTarget?: boolean
}

export type PrinterGroupSummary = {
  p: number
  count: number
  indices: number[]
  state: 'pending' | 'active' | 'done' | 'target'
}

export type PrinterStackItem = {
  idx: number
  state: 'idle' | 'top' | 'push' | 'pop' | 'match'
  label?: string
}

export type PrinterView = {
  mode: 'optimal' | 'queue'
  title: string
  docs: PrinterDoc[]
  m: number
  cur: number // 0 means before doc #1
  nextCur?: number
  ans: number
  currentPriority?: number
  arcFrom?: number // 1-based doc idx start
  arcTo?: number // 1-based doc idx end
  arcHighlight?: boolean
  stack?: PrinterStackItem[]
  stackLabel?: string
  groups?: PrinterGroupSummary[]
  printLog?: { idx: number; order: number; isTarget?: boolean }[]
}

export type Step = {
  line: number
  action?: StepAction
  headline?: string
  note: string
  reason?: string
  expr?: StepExpr
  delta?: VarDelta[]
  question?: StepQuestion
  metrics?: StepMetrics
  vars: Record<string, string | number>
  node?: string
  edge?: [string, string]
  array?: ArrayView
  calls?: CallState
  scalars?: { name: string; value: string; changed: boolean }[]
  arrays?: { name: string; view: ArrayView }[]
  grid?: GridView
  graph?: GraphView
  table?: TableView
  segTree?: SegTreeView
  printer?: PrinterView
  deque?: DequeView
  answerSpace?: AnswerSpaceView
  output?: string
}

export type AlgorithmGroup =
  | 'Cấu trúc cơ bản'
  | 'Tìm kiếm & Mảng'
  | 'Sắp xếp'
  | 'Cấu trúc dữ liệu'
  | 'Đệ quy & Quay lui'
  | 'Quy hoạch động'
  | 'Đồ thị & Lưới 2D'

export type AlgorithmLevel = 'Cơ bản' | 'Trung bình' | 'Nâng cao'

export type Algorithm = {
  id: string
  title: string
  group: AlgorithmGroup
  topic?: string
  level?: AlgorithmLevel
  visualKind?: string
  tags?: string[]
  summary: string
  problem?: string
  complexity: {
    time: string
    space: string
    hint?: string
  }
  code: string[]
  getCode?: (params: Record<string, string>) => string[]
  params: Param[]
  flow?: { nodes: FlowNode[]; edges: [string, string, string?][] }
  callTree?: (params: Record<string, string>) => CallNode[]
  run: (params: Record<string, string>) => Step[]
}

export type CatalogTopic = {
  id: string
  name: string
  items: Algorithm[]
}

export type CatalogCategory = {
  group: AlgorithmGroup
  topics: CatalogTopic[]
  count: number
}

export function parseNum(value: string | undefined, fallback: number, min: number, max: number) {
  const parsed = Math.trunc(Number(value))
  if (!Number.isFinite(parsed)) return fallback
  return Math.min(max, Math.max(min, parsed))
}

export function parseList(value: string | undefined, fallback: number[], max = 14) {
  const parsed = (value ?? '')
    .split(/[\s,;]+/)
    .filter(Boolean)
    .map(Number)
    .filter(Number.isFinite)
    .map((n) => Math.trunc(n))
    .slice(0, max)
  return parsed.length ? parsed : fallback
}
