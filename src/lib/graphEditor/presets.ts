import type { BoardBackground, BoardElement, GraphPreset, GraphState, InkStroke } from './types'

export const GRAPH_DRAFT_STORAGE_KEY = 'codebase:graph-editor:draft:v1'

export const GRAPH_PRESETS: GraphPreset[] = [
  {
    id: 'undirected-sample',
    name: 'Đồ thị vô hướng mẫu',
    description: '6 đỉnh, 8 cạnh có trọng số, phù hợp thử BFS/DFS/Dijkstra/Kruskal.',
    config: {
      directed: false,
      weighted: true,
      indexMode: '1-based',
      inputFormat: 'edge-list',
      allowNegativeWeights: true,
    },
    layout: 'force',
    text: `1 2 4
1 3 2
2 3 1
2 4 5
3 4 8
3 5 10
4 5 2
4 6 6
5 6 3`,
  },
  {
    id: 'tree-sample',
    name: 'Cây phân cấp (8 đỉnh)',
    description: 'Cây vô hướng 8 đỉnh dạng danh sách cạnh.',
    config: {
      directed: false,
      weighted: false,
      indexMode: '1-based',
      inputFormat: 'edge-list',
      allowNegativeWeights: true,
    },
    layout: 'tree',
    text: `1 2
1 3
2 4
2 5
3 6
3 7
5 8`,
  },
  {
    id: 'dag-topo',
    name: 'DAG (Sắp xếp Topo)',
    description: 'Đồ thị có hướng không chu trình để chạy Kahn Topo Sort.',
    config: {
      directed: true,
      weighted: false,
      indexMode: '0-based',
      inputFormat: 'edge-list',
      allowNegativeWeights: true,
    },
    layout: 'tree',
    text: `0 1
0 2
1 3
2 3
2 4
3 5
4 5`,
  },
  {
    id: 'multi-self-loop',
    name: 'Đa cạnh & Khuyên',
    description: 'Đồ thị có hướng minh họa đa cạnh song song và khuyên tự nối.',
    config: {
      directed: true,
      weighted: true,
      indexMode: 'custom',
      inputFormat: 'edge-list',
      allowNegativeWeights: true,
    },
    layout: 'circle',
    text: `A B 3
A B 7
B A 2
B B 5
B C 4
C A 1
D`,
  },
  {
    id: 'weighted-complete-like',
    name: 'Đồ thị trọng số (5 đỉnh)',
    description: 'Đồ thị vô hướng 5 đỉnh có trọng số, dùng thử Kruskal / Dijkstra.',
    config: {
      directed: false,
      weighted: true,
      indexMode: '1-based',
      inputFormat: 'edge-list',
      allowNegativeWeights: true,
    },
    layout: 'circle',
    text: `1 2 2
1 4 6
2 3 3
2 4 8
2 5 5
3 5 7
4 5 9`,
  },
]

export interface StoredGraphDraft {
  state: GraphState
  text: string
  inkStrokes?: InkStroke[]
  elements?: BoardElement[]
  background?: BoardBackground
}

export function loadGraphDraft(): StoredGraphDraft | null {
  try {
    const raw = window.localStorage.getItem(GRAPH_DRAFT_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as StoredGraphDraft
    if (!parsed || !parsed.state || !Array.isArray(parsed.state.nodes) || !Array.isArray(parsed.state.edges)) {
      return null
    }
    const safeInk = Array.isArray(parsed.inkStrokes) ? parsed.inkStrokes : []
    const safeElements = Array.isArray(parsed.elements) ? parsed.elements : []
    return { ...parsed, inkStrokes: safeInk, elements: safeElements }
  } catch {
    return null
  }
}

export function saveGraphDraft(draft: StoredGraphDraft): void {
  try {
    window.localStorage.setItem(GRAPH_DRAFT_STORAGE_KEY, JSON.stringify(draft))
  } catch {
    // Ignore storage quota or privacy errors
  }
}
