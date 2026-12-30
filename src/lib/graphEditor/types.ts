export type InputFormat = 'edge-list' | 'parent-array' | 'adjacency-matrix'
export type IndexMode = '0-based' | '1-based' | 'custom'
export type LayoutMode = 'force' | 'tree' | 'circle' | 'grid'
export type ViewMode = '2d' | '3d'
export type BoardBackground = 'blank' | 'grid' | 'dots'
export type CanvasTool =
  | 'select'
  | 'add-edge'
  | 'delete'
  | 'pen'
  | 'eraser'
  | 'ink-select'
  | 'hand'
export type InkKind = 'pen'

export type InkShape =
  | { type: 'line'; x1: number; y1: number; x2: number; y2: number }
  | { type: 'ellipse'; cx: number; cy: number; rx: number; ry: number }
  | { type: 'polygon'; points: { x: number; y: number }[]; closed: true }

export interface InkPoint {
  x: number
  y: number
  p: number
}

export interface InkStroke {
  id: string
  kind: InkKind
  color: string
  size: number
  points: InkPoint[]
  shape?: InkShape
}

export const INK_COLORS = [
  { id: 'ink', label: 'Mực đen / trắng', value: 'adaptive' },
  { id: 'red', label: 'Đỏ', value: '#ef4444' },
  { id: 'blue', label: 'Xanh dương', value: '#2563eb' },
  { id: 'green', label: 'Xanh lá', value: '#10b981' },
  { id: 'amber', label: 'Vàng cam', value: '#f59e0b' },
] as const

export const INK_SIZES = [1.4, 2.2, 3.8] as const

export type CodeLang = 'cpp' | 'python' | 'js'
export type DsKind = 'array' | 'stack' | 'queue'

export interface CodeBoardElement {
  id: string
  kind: 'code'
  x: number
  y: number
  lang: CodeLang
  content: string
  fontSize?: number
  scaleX?: number
  scaleY?: number
}

export interface ImageBoardElement {
  id: string
  kind: 'image'
  x: number
  y: number
  width: number
  height: number
  dataUrl: string
  alt?: string
}

export interface DsBoardElement {
  id: string
  kind: 'ds'
  dsKind: DsKind
  x: number
  y: number
  title?: string
  items: string[]
  indexBase: 0 | 1
  showIndex: boolean
  scale?: number
  scaleX?: number
  scaleY?: number
}

export type BoardElement = CodeBoardElement | ImageBoardElement | DsBoardElement

export type GraphAlgoId = 'bfs' | 'dfs' | 'dijkstra' | 'kruskal' | 'topo'

export interface GraphNode {
  id: string
  label: string
  x: number
  y: number
  z: number
  color?: string
  note?: string
  pinned?: boolean
}

export interface GraphEdge {
  id: string
  source: string
  target: string
  weight?: number
  color?: string
  label?: string
}

export interface GraphConfig {
  directed: boolean
  weighted: boolean
  indexMode: IndexMode
  inputFormat: InputFormat
  allowNegativeWeights: boolean
}

export interface GraphState {
  nodes: GraphNode[]
  edges: GraphEdge[]
  config: GraphConfig
}

export interface ParseError {
  line: number
  message: string
}

export interface ParseResult {
  nodes: GraphNode[]
  edges: GraphEdge[]
  errors: ParseError[]
  detectedWeighted?: boolean
}

export interface DegreeInfo {
  id: string
  label: string
  degree: number
  inDegree: number
  outDegree: number
}

export interface GraphAnalysis {
  nodeCount: number
  edgeCount: number
  density: number
  hasSelfLoop: boolean
  hasMultiEdge: boolean
  hasNegativeWeight: boolean
  isConnected: boolean
  componentCount: number
  isBipartite: boolean | null
  hasCycle: boolean
  isTree: boolean
  isForest: boolean
  isDAG: boolean
  diameter: number | null
  degrees: DegreeInfo[]
}

export interface AlgoStep {
  index: number
  title: string
  log: string
  activeNodes: string[]
  visitedNodes: string[]
  frontierNodes: string[]
  activeEdges: string[]
  treeEdges: string[]
  rejectedEdges: string[]
  distances?: Record<string, number | string>
  parents?: Record<string, string | null>
  queueOrStackLabel?: string
  queueOrStack?: string[]
  inDegree?: Record<string, number>
  topoOrder?: string[]
  dsuGroups?: Record<string, string>
  mstWeight?: number
  warning?: string
}

export interface AlgoRunResult {
  algo: GraphAlgoId
  steps: AlgoStep[]
  warning?: string
}

export interface GraphPreset {
  id: string
  name: string
  description: string
  config: GraphConfig
  text: string
  layout: LayoutMode
}

export const NODE_COLORS = [
  { id: 'default', label: 'Mặc định', value: '' },
  { id: 'cobalt', label: 'Cobalt', value: '#2563eb' },
  { id: 'emerald', label: 'Xanh ngọc', value: '#059669' },
  { id: 'amber', label: 'Vàng hổ phách', value: '#d97706' },
  { id: 'coral', label: 'Đỏ san hô', value: '#dc2626' },
  { id: 'violet', label: 'Tím than', value: '#7c3aed' },
  { id: 'slate', label: 'Xám đá', value: '#475569' },
] as const
