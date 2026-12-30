import type {
  Algorithm,
  AlgorithmGroup,
  AlgorithmLevel,
  CatalogCategory,
  CatalogTopic,
} from './types'

export const algorithmLevels: AlgorithmLevel[] = ['Cơ bản', 'Trung bình', 'Nâng cao']

type AlgorithmCatalogMeta = {
  topic: string
  level: AlgorithmLevel
  visualKind: string
  tags: string[]
}

const CATALOG_META: Record<string, AlgorithmCatalogMeta> = {
  // Cấu trúc cơ bản
  'if-else': {
    topic: 'Rẽ nhánh & Vòng lặp',
    level: 'Cơ bản',
    visualKind: 'Lưu đồ 3D',
    tags: ['if', 'else', 're nhanh', 'dieu kien', 'co ban'],
  },
  'for-loop': {
    topic: 'Rẽ nhánh & Vòng lặp',
    level: 'Cơ bản',
    visualKind: 'Lưu đồ & Mảng 3D',
    tags: ['for', 'vong lap', 'duyet mang', 'co ban'],
  },
  'while-loop': {
    topic: 'Rẽ nhánh & Vòng lặp',
    level: 'Cơ bản',
    visualKind: 'Lưu đồ 3D',
    tags: ['while', 'vong lap', 'chia doi', 'log'],
  },

  // Tìm kiếm & Mảng
  'binary-search': {
    topic: 'Tìm kiếm nhị phân',
    level: 'Cơ bản',
    visualKind: 'Mảng 3D',
    tags: ['binary search', 'nhi phan', 'chat nhi phan', 'tim kiem'],
  },
  'lower-bound': {
    topic: 'Tìm kiếm nhị phân',
    level: 'Cơ bản',
    visualKind: 'Mảng 3D',
    tags: ['lower bound', 'nhi phan', 'tim vi tri dau tien'],
  },
  'two-pointers': {
    topic: 'Hai con trỏ & Cửa sổ trượt',
    level: 'Cơ bản',
    visualKind: 'Mảng 3D',
    tags: ['two pointers', 'hai con tro', 'two sum'],
  },
  'sliding-window': {
    topic: 'Hai con trỏ & Cửa sổ trượt',
    level: 'Trung bình',
    visualKind: 'Mảng 3D',
    tags: ['sliding window', 'cua so truot', 'doan con'],
  },
  'prefix-sum': {
    topic: 'Mảng cộng dồn & Đoạn con',
    level: 'Cơ bản',
    visualKind: '2 Mảng 3D',
    tags: ['prefix sum', 'mang cong don', 'tong doan'],
  },
  kadane: {
    topic: 'Mảng cộng dồn & Đoạn con',
    level: 'Trung bình',
    visualKind: 'Mảng 3D',
    tags: ['kadane', 'doan con tong lon nhat', 'max subarray'],
  },
  'difference-array': {
    topic: 'Mảng cộng dồn & Đoạn con',
    level: 'Cơ bản',
    visualKind: '2 Mảng 3D',
    tags: ['difference array', 'mang hieu', 'cap nhat doan', 'prefix sum', 'range update'],
  },

  // Sắp xếp
  'bubble-sort': {
    topic: 'Sắp xếp cơ bản O(n²)',
    level: 'Cơ bản',
    visualKind: 'Mảng 3D',
    tags: ['bubble sort', 'noi bot', 'sap xep', 'swap'],
  },
  'selection-sort': {
    topic: 'Sắp xếp cơ bản O(n²)',
    level: 'Cơ bản',
    visualKind: 'Mảng 3D',
    tags: ['selection sort', 'sap xep chon', 'sap xep'],
  },
  'insertion-sort': {
    topic: 'Sắp xếp cơ bản O(n²)',
    level: 'Cơ bản',
    visualKind: 'Mảng 3D',
    tags: ['insertion sort', 'sap xep chen', 'sap xep'],
  },
  'quicksort-partition': {
    topic: 'Sắp xếp chia để trị O(n log n)',
    level: 'Trung bình',
    visualKind: 'Mảng 3D',
    tags: ['quicksort', 'quick sort', 'lomuto', 'phan hoach', 'pivot'],
  },
  'merge-sort': {
    topic: 'Sắp xếp chia để trị O(n log n)',
    level: 'Trung bình',
    visualKind: '2 Mảng 3D',
    tags: ['merge sort', 'sap xep tron', 'chia de tri'],
  },
  'htr-inuutien': {
    topic: 'Sắp xếp & Tham lam',
    level: 'Trung bình',
    visualKind: 'Vòng tròn 3D + Stack',
    tags: ['htr_inuutien', 'may in uu tien', 'sorting', 'greedy', 'sap xep', 'tham lam', 'stack', 'queue'],
  },

  // Cấu trúc dữ liệu
  'monotonic-stack': {
    topic: 'Ngăn xếp đơn điệu',
    level: 'Trung bình',
    visualKind: '2 Mảng 3D',
    tags: ['stack', 'monotonic stack', 'ngan xep don dieu'],
  },
  'monotonic-deque': {
    topic: 'Deque đơn điệu',
    level: 'Trung bình',
    visualKind: 'Deque 3D',
    tags: ['deque', 'monotonic deque', 'min max', 'doan tinh tien', 'cua so truot'],
  },
  'segment-tree': {
    topic: 'Truy vấn đoạn (Segment Tree & BIT)',
    level: 'Nâng cao',
    visualKind: 'Cây phân đoạn 3D',
    tags: ['segment tree', 'cay phan doan', 'it', 'truy van doan'],
  },
  'fenwick-tree': {
    topic: 'Truy vấn đoạn (Segment Tree & BIT)',
    level: 'Trung bình',
    visualKind: '2 Mảng 3D',
    tags: ['fenwick', 'bit', 'binary indexed tree', 'cay chi so nhi phan', 'lowbit', 'truy van doan'],
  },
  'dsu-union-find': {
    topic: 'Tập hợp rời nhau (DSU)',
    level: 'Trung bình',
    visualKind: 'Đồ thị 3D + Mảng',
    tags: ['dsu', 'union find', 'disjoint set', 'nen duong', 'path compression', 'tap hop roi nhau'],
  },

  // Đệ quy & Quay lui
  recursion: {
    topic: 'Đệ quy cơ bản & Cây gọi hàm',
    level: 'Cơ bản',
    visualKind: 'Cây gọi hàm 3D',
    tags: ['de quy', 'recursion', 'fibonacci', 'cay goi ham', 'stack'],
  },
  'n-queens': {
    topic: 'Quay lui (Backtracking)',
    level: 'Trung bình',
    visualKind: 'Lưới 3D + Stack',
    tags: ['n queens', 'n quan hau', 'quay lui', 'backtracking', 'ban co', 'cat nhanh'],
  },
  'backtrack-perm': {
    topic: 'Quay lui (Backtracking)',
    level: 'Cơ bản',
    visualKind: 'Cây gọi hàm & Mảng 3D',
    tags: ['hoan vi', 'permutation', 'quay lui', 'backtracking', 'sinh hoan vi'],
  },

  // Quy hoạch động
  'dp-lis': {
    topic: 'Quy hoạch động 1 chiều',
    level: 'Trung bình',
    visualKind: '2 Mảng 3D',
    tags: ['dp', 'lis', 'day con tang dai nhat', 'quy hoach dong'],
  },
  'dp-lis-nlogn': {
    topic: 'Quy hoạch động 1 chiều',
    level: 'Nâng cao',
    visualKind: '2 Mảng 3D',
    tags: ['dp', 'lis', 'n log n', 'tails', 'lower bound', 'patience sorting', 'day con tang dai nhat'],
  },
  'dp-coin-change': {
    topic: 'Quy hoạch động 1 chiều',
    level: 'Trung bình',
    visualKind: 'Mảng 3D',
    tags: ['dp', 'coin change', 'doi tien', 'quy hoach dong'],
  },
  'dp-knapsack': {
    topic: 'Quy hoạch động bảng 2D',
    level: 'Trung bình',
    visualKind: 'Bảng DP 3D',
    tags: ['dp', 'knapsack', 'cai tui', 'ba lo', 'bang 2d'],
  },
  'dp-lcs': {
    topic: 'Quy hoạch động bảng 2D',
    level: 'Trung bình',
    visualKind: 'Bảng DP 3D',
    tags: ['dp', 'lcs', 'xau con chung', 'chuoi', 'bang 2d'],
  },
  'dp-edit-distance': {
    topic: 'Quy hoạch động bảng 2D',
    level: 'Trung bình',
    visualKind: 'Bảng DP 3D',
    tags: ['dp', 'edit distance', 'levenshtein', 'khoang cach bien doi', 'xau', 'bang 2d'],
  },

  // Đồ thị & Lưới 2D
  'dfs-graph': {
    topic: 'Duyệt đồ thị (DFS / BFS)',
    level: 'Cơ bản',
    visualKind: 'Đồ thị 3D + Stack',
    tags: ['dfs', 'depth first search', 'do thi', 'duyet sau', 'stack', 'ngan xep', 'quay lui', 'tin', 'tout', 'lien thong'],
  },
  'bfs-grid': {
    topic: 'Duyệt lưới 2D (BFS / DFS)',
    level: 'Trung bình',
    visualKind: 'Lưới 3D + Queue',
    tags: ['bfs', 'luoi 2d', 'duong di ngan nhat', 'queue', 'do thi'],
  },
  'dfs-grid': {
    topic: 'Duyệt lưới 2D (BFS / DFS)',
    level: 'Cơ bản',
    visualKind: 'Lưới 3D',
    tags: ['dfs', 'loang', 'luoi 2d', 'lien thong', 'do thi'],
  },
  dijkstra: {
    topic: 'Đường đi ngắn nhất có trọng số',
    level: 'Nâng cao',
    visualKind: 'Đồ thị 3D',
    tags: ['dijkstra', 'do thi', 'trong so', 'priority queue', 'ngan nhat'],
  },
  'bellman-ford': {
    topic: 'Đường đi ngắn nhất có trọng số',
    level: 'Nâng cao',
    visualKind: 'Đồ thị có hướng 3D',
    tags: ['bellman ford', 'canh am', 'chu trinh am', 'duong di ngan nhat', 'do thi'],
  },
  'kruskal-mst': {
    topic: 'Cây khung nhỏ nhất (MST)',
    level: 'Nâng cao',
    visualKind: 'Đồ thị 3D + Mảng',
    tags: ['kruskal', 'mst', 'cay khung nho nhat', 'dsu', 'tham lam', 'do thi'],
  },
  'topo-sort-kahn': {
    topic: 'Đồ thị có hướng (DAG & Topo)',
    level: 'Trung bình',
    visualKind: 'Đồ thị có hướng 3D',
    tags: ['topo', 'topological sort', 'sap xep topo', 'kahn', 'dag', 'chu trinh', 'bac vao'],
  },
  'sieve-eratosthenes': {
    topic: 'Số học trên lưới',
    level: 'Cơ bản',
    visualKind: 'Lưới 3D',
    tags: ['sang nguyen to', 'eratosthenes', 'so nguyen to', 'sieve'],
  },
}

export { normalizeSearchText } from '../search'

export function enrichAlgorithms(list: Algorithm[]): Algorithm[] {
  return list.map((algo) => {
    const fallback = CATALOG_META[algo.id]
    return {
      ...algo,
      topic: algo.topic ?? fallback?.topic ?? algo.group,
      level: algo.level ?? fallback?.level ?? 'Cơ bản',
      visualKind: algo.visualKind ?? fallback?.visualKind,
      tags: algo.tags ?? fallback?.tags,
    }
  })
}

export function buildCatalogTree(list: Algorithm[], groups: AlgorithmGroup[]): CatalogCategory[] {
  return groups
    .map((group) => {
      const inGroup = list.filter((a) => a.group === group)
      const topicMap = new Map<string, Algorithm[]>()
      for (const algo of inGroup) {
        const topicName = algo.topic ?? group
        const bucket = topicMap.get(topicName)
        if (bucket) bucket.push(algo)
        else topicMap.set(topicName, [algo])
      }
      const topics: CatalogTopic[] = Array.from(topicMap.entries()).map(([name, items]) => ({
        id: `${group}::${name}`,
        name,
        items,
      }))
      return {
        group,
        topics,
        count: inGroup.length,
      }
    })
    .filter((cat) => cat.count > 0)
}

export function getTopicSiblings(
  list: Algorithm[],
  algoId: string,
): { group: AlgorithmGroup; topic: string; items: Algorithm[]; index: number } | undefined {
  const current = list.find((a) => a.id === algoId)
  if (!current) return undefined
  const topic = current.topic ?? current.group
  const items = list.filter((a) => a.group === current.group && (a.topic ?? a.group) === topic)
  const index = items.findIndex((a) => a.id === algoId)
  return { group: current.group, topic, items, index }
}
