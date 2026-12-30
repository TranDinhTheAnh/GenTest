export type InputFormat = 'edge-list' | 'parent-array' | 'adjacency-matrix'
export type IndexMode = '0-based' | '1-based' | 'custom'
export type LayoutMode = 'force' | 'tree' | 'circle' | 'grid'
export type ViewMode = '2d' | '3d'
export type CanvasTool = 'select' | 'add-edge' | 'delete'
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
