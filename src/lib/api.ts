import { strToU8, zipSync } from 'fflate'
import type { CodeLanguage } from './codeFile'

export type ProjectDifficulty = 'easy' | 'medium' | 'hard' | 'very-hard'
export type ProjectStatus = 'draft' | 'running' | 'verified' | 'error'

type ProjectBase = {
  id: string
  name: string
  tags: string[]
  difficulty: ProjectDifficulty
  subtaskCount: number
  testCount: number
  updatedAt: string
}

export type Project = ProjectBase &
  (
    | { status: 'draft' }
    | {
        status: 'running'
        progress: { current: number; total: number; stage: string }
      }
    | { status: 'verified'; passedTests: number }
    | { status: 'error'; errorSummary: string }
  )

export type SolverLanguage = 'cpp17' | 'python' | 'pascal'
export type SolverConfidence = 'high' | 'medium' | 'low'
export type SolverExampleStatus = 'passed' | 'failed' | 'unverified'

export type DebuggerConfidence = 'high' | 'medium' | 'low'
export type DebuggerIssueKind =
  | 'Sai thuật toán'
  | 'Sai cài đặt'
  | 'Tràn số'
  | 'Chỉ số mảng'
  | 'Chưa khởi tạo'
  | 'Quá thời gian (TLE)'
  | 'Quá bộ nhớ (MLE)'
  | 'Sai định dạng vào/ra'

export type DebuggerIssue = {
  id: string
  kind: DebuggerIssueKind
  line: number
  anchor: string
  confidence: DebuggerConfidence
  explanation: string
  reproduction: string
  fix: { before: string; after: string }
}

export type DebuggerTestCase = {
  input: string
  expected: string
  actual: string
}

export type DebuggerSample = {
  language: CodeLanguage
  code: string
  statement: string
  failedTests: DebuggerTestCase[]
  issues: DebuggerIssue[]
  notes: string[]
}

export type DebuggerAnalysis =
  | {
      kind: 'findings'
      conclusion: string
      issues: DebuggerIssue[]
      notes: string[]
      basis: 'provided-test-and-code' | 'code-only'
      isMock: true
    }
  | {
      kind: 'no-clear-findings'
      conclusion: string
      notes: string[]
    }
  | { kind: 'unavailable'; message: string }

export type SolverExampleCheck = {
  id: string
  input: string
  expected: string
  actual: string
  status: SolverExampleStatus
}

export type SolverResult = {
  summary: string
  constraints: { label: string; value: string }[]
  targetComplexity: string
  idea: string[]
  proof: string
  complexity: { time: string; memory: string }
  code: Record<SolverLanguage, string>
  bruteForceCode: Record<SolverLanguage, string>
  examples: SolverExampleCheck[]
  confidence: SolverConfidence
  confidenceReasons: string[]
  bruteForceStatus: 'passed' | 'not-run'
}

export type SolverStageUpdate = {
  index: number
  status: 'active' | 'complete'
  result: SolverResult
}

export type SolverResponse =
  | { kind: 'result'; result: SolverResult }
  | { kind: 'clarification'; questions: string[] }

type SolverInput = {
  statement: string
  language: SolverLanguage
  timeLimit: number
  memoryLimit: number
  demoConfidence?: 'high' | 'low'
}

const shortestPathSample = `# Đường đi ngắn nhất

Cho đồ thị có hướng gồm n đỉnh và m cạnh có trọng số không âm. Hãy tìm
độ dài đường đi ngắn nhất từ đỉnh s đến đỉnh t. Nếu không tồn tại đường đi,
in ra -1.

## Input
- Dòng đầu gồm n, m.
- m dòng tiếp theo gồm u, v, w, mô tả cạnh có hướng u -> v trọng số w.
- Dòng cuối gồm s, t.

## Output
In độ dài đường đi ngắn nhất, hoặc -1 nếu không thể tới t.

## Ràng buộc
1 ≤ n ≤ 100 000; 0 ≤ m ≤ 200 000; 0 ≤ w ≤ 10⁹.

Ví dụ:
\`\`\`text
5 7
1 2 4
1 3 1
3 2 2
2 5 1
3 4 5
4 5 1
2 4 1
1 5
\`\`\`

Kết quả: 4`

const debuggerCppSample = `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    int n;
    cin >> n;
    vector<int> values(n);
    for (int i = 1; i <= n; ++i) {
        cin >> values[i];
    }

    int total = 0;
    for (int value : values) total += value;

    int risingPairs = 0;
    for (int i = 0; i < n - 2; ++i) {
        if (values[i] < values[i + 1]) ++risingPairs;
    }

    cout << total << ' ' << risingPairs << '\\n';
    return 0;
}`

const debuggerSample: DebuggerSample = {
  language: 'cpp',
  code: debuggerCppSample,
  statement:
    'Cho n số nguyên với 1 ≤ n ≤ 200 000 và |aᵢ| ≤ 10⁹. In tổng dãy và số cặp liền kề tăng nghiêm ngặt.',
  failedTests: [
    {
      input: '3\n1 2 3',
      expected: '6 2',
      actual: 'Không xác định (truy cập ngoài mảng)',
    },
  ],
  issues: [
    {
      id: 'array-index',
      kind: 'Chỉ số mảng',
      line: 12,
      anchor: '        cin >> values[i];',
      confidence: 'high',
      explanation:
        'Mảng có n phần tử nhưng vòng lặp chạy từ 1 đến n. Khi i = n, chương trình ghi vào values[n], nằm ngoài chỉ số hợp lệ 0 đến n - 1.',
      reproduction: '1\n7',
      fix: {
        before: '    for (int i = 1; i <= n; ++i) {\n        cin >> values[i];\n    }',
        after: '    for (int i = 0; i < n; ++i) {\n        cin >> values[i];\n    }',
      },
    },
    {
      id: 'integer-overflow',
      kind: 'Tràn số',
      line: 16,
      anchor: '    for (int value : values) total += value;',
      confidence: 'medium',
      explanation:
        'Với tối đa 200 000 phần tử, tổng có thể lớn hơn giới hạn của int 32-bit. Dùng long long cho biến tổng để giữ đủ miền giá trị.',
      reproduction: '3\n1000000000 1000000000 1000000000',
      fix: {
        before: '    int total = 0;',
        after: '    long long total = 0;',
      },
    },
    {
      id: 'boundary-condition',
      kind: 'Sai thuật toán',
      line: 19,
      anchor: '    for (int i = 0; i < n - 2; ++i) {',
      confidence: 'low',
      explanation:
        'Điều kiện hiện tại bỏ qua cặp cuối cùng. Nếu mục tiêu là đếm mọi cặp liền kề tăng, vòng lặp phải chạy đến i = n - 2.',
      reproduction: '3\n1 2 3',
      fix: {
        before: '    for (int i = 0; i < n - 2; ++i) {',
        after: '    for (int i = 0; i < n - 1; ++i) {',
      },
    },
  ],
  notes: [
    'Kết quả và các lỗi trên là dữ liệu minh họa, không phải kết quả chạy compiler thật.',
  ],
}

const debuggerFixedCppSample = debuggerCppSample
  .replace(
    `for (int i = 1; i <= n; ++i) {
        cin >> values[i];
    }`,
    `for (int i = 0; i < n; ++i) {
        cin >> values[i];
    }`,
  )
  .replace('int total = 0;', 'long long total = 0;')
  .replace('i < n - 2;', 'i < n - 1;')

const dijkstraCpp = `#include <bits/stdc++.h>
using namespace std;
using int64 = long long;
using GraphEdge = pair<int, int64>;
using QueueItem = pair<int64, int>;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    int n, m;
    cin >> n >> m;
    vector<vector<GraphEdge>> graph(n + 1);
    for (int i = 0; i < m; ++i) {
        int u, v;
        int64 w;
        cin >> u >> v >> w;
        graph[u].push_back({v, w});
    }

    int source, target;
    cin >> source >> target;
    const int64 INF = numeric_limits<int64>::max();
    vector<int64> distance(n + 1, INF);
    priority_queue<QueueItem, vector<QueueItem>, greater<QueueItem>> queue;
    distance[source] = 0;
    queue.push({0, source});

    while (!queue.empty()) {
        auto [currentDistance, u] = queue.top();
        queue.pop();
        if (currentDistance != distance[u]) continue;

        for (auto [v, weight] : graph[u]) {
            if (currentDistance <= INF - weight &&
                currentDistance + weight < distance[v]) {
                distance[v] = currentDistance + weight;
                queue.push({distance[v], v});
            }
        }
    }

    cout << (distance[target] == INF ? -1 : distance[target]) << '\\n';
}`

const dijkstraPython = `import heapq
import sys

input = sys.stdin.readline
n, m = map(int, input().split())
graph = [[] for _ in range(n + 1)]

for _ in range(m):
    u, v, weight = map(int, input().split())
    graph[u].append((v, weight))

source, target = map(int, input().split())
infinity = 10**30
distance = [infinity] * (n + 1)
distance[source] = 0
queue = [(0, source)]

while queue:
    current_distance, u = heapq.heappop(queue)
    if current_distance != distance[u]:
        continue

    for v, weight in graph[u]:
        next_distance = current_distance + weight
        if next_distance < distance[v]:
            distance[v] = next_distance
            heapq.heappush(queue, (next_distance, v))

print(-1 if distance[target] == infinity else distance[target])`

const bruteForceCpp = `#include <bits/stdc++.h>
using namespace std;
using int64 = long long;
using Edge = pair<int, int64>;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    int n, m;
    cin >> n >> m;
    vector<vector<Edge>> graph(n + 1);
    for (int i = 0; i < m; ++i) {
        int u, v;
        int64 w;
        cin >> u >> v >> w;
        graph[u].push_back({v, w});
    }

    int source, target;
    cin >> source >> target;
    const int64 INF = numeric_limits<int64>::max();
    int64 best = INF;
    vector<bool> visited(n + 1, false);

    function<void(int, int64)> search = [&](int u, int64 cost) {
        if (u == target) {
            best = min(best, cost);
            return;
        }
        visited[u] = true;
        for (auto [v, weight] : graph[u]) {
            if (!visited[v] && cost <= best - weight) {
                search(v, cost + weight);
            }
        }
        visited[u] = false;
    };

    search(source, 0);
    cout << (best == INF ? -1 : best) << '\\n';
}`

const bruteForcePython = `import sys

input = sys.stdin.readline
n, m = map(int, input().split())
graph = [[] for _ in range(n + 1)]

for _ in range(m):
    u, v, weight = map(int, input().split())
    graph[u].append((v, weight))

source, target = map(int, input().split())
best = float('inf')
visited = [False] * (n + 1)

def search(u, cost):
    global best
    if u == target:
        best = min(best, cost)
        return
    visited[u] = True
    for v, weight in graph[u]:
        if not visited[v] and cost + weight < best:
            search(v, cost + weight)
    visited[u] = False

search(source, 0)
print(-1 if best == float('inf') else best)`

const dijkstraPascal = `program ShortestPath;
type
  THeapItem = record
    Distance: Int64;
    Vertex: LongInt;
  end;
var
  N, M, U, V, I, Source, Target, HeapSize, Parent, Child: LongInt;
  Head, NextEdge, ToVertex: array of LongInt;
  Weight, Distance: array of Int64;
  Heap: array of THeapItem;
  Current, Candidate, Last: THeapItem;
  TempDistance: Int64;

procedure Push(Item: THeapItem);
var
  Index, ParentIndex: LongInt;
begin
  Inc(HeapSize);
  Index := HeapSize;
  while Index > 1 do
  begin
    ParentIndex := Index div 2;
    if Heap[ParentIndex].Distance <= Item.Distance then Break;
    Heap[Index] := Heap[ParentIndex];
    Index := ParentIndex;
  end;
  Heap[Index] := Item;
end;

function Pop: THeapItem;
var
  Index, ChildIndex: LongInt;
begin
  Pop := Heap[1];
  Last := Heap[HeapSize];
  Dec(HeapSize);
  Index := 1;
  while Index * 2 <= HeapSize do
  begin
    ChildIndex := Index * 2;
    if (ChildIndex < HeapSize) and
       (Heap[ChildIndex + 1].Distance < Heap[ChildIndex].Distance) then
      Inc(ChildIndex);
    if Last.Distance <= Heap[ChildIndex].Distance then Break;
    Heap[Index] := Heap[ChildIndex];
    Index := ChildIndex;
  end;
  if HeapSize > 0 then Heap[Index] := Last;
end;

begin
  ReadLn(N, M);
  SetLength(Head, N + 1);
  SetLength(NextEdge, M + 1);
  SetLength(ToVertex, M + 1);
  SetLength(Weight, M + 1);
  for U := 1 to N do Head[U] := 0;
  for I := 1 to M do
  begin
    ReadLn(U, V, Weight[I]);
    ToVertex[I] := V;
    NextEdge[I] := Head[U];
    Head[U] := I;
  end;
  ReadLn(Source, Target);

  SetLength(Distance, N + 1);
  SetLength(Heap, M + 2);
  for U := 1 to N do Distance[U] := High(Int64);
  Distance[Source] := 0;
  HeapSize := 0;
  Candidate.Distance := 0;
  Candidate.Vertex := Source;
  Push(Candidate);

  while HeapSize > 0 do
  begin
    Current := Pop;
    if Current.Distance <> Distance[Current.Vertex] then Continue;
    I := Head[Current.Vertex];
    while I <> 0 do
    begin
      V := ToVertex[I];
      if Current.Distance <= High(Int64) - Weight[I] then
      begin
        TempDistance := Current.Distance + Weight[I];
        if TempDistance < Distance[V] then
        begin
          Distance[V] := TempDistance;
          Candidate.Distance := TempDistance;
          Candidate.Vertex := V;
          Push(Candidate);
        end;
      end;
      I := NextEdge[I];
    end;
  end;

  if Distance[Target] = High(Int64) then WriteLn(-1)
  else WriteLn(Distance[Target]);
end.`

const bruteForcePascal = `program ShortestPathBruteForce;
type
  TEdge = record
    ToVertex: LongInt;
    Weight: Int64;
  end;
var
  N, M, U, V, I, Source, Target: LongInt;
  Graph: array of array of TEdge;
  Visited: array of Boolean;
  Best: Int64;
  Edge: TEdge;

procedure Search(Vertex: LongInt; Cost: Int64);
var
  Index: LongInt;
begin
  if Vertex = Target then
  begin
    if Cost < Best then Best := Cost;
    Exit;
  end;
  Visited[Vertex] := True;
  for Index := 0 to High(Graph[Vertex]) do
  begin
    Edge := Graph[Vertex][Index];
    if not Visited[Edge.ToVertex] and (Cost <= Best - Edge.Weight) then
      Search(Edge.ToVertex, Cost + Edge.Weight);
  end;
  Visited[Vertex] := False;
end;

begin
  ReadLn(N, M);
  SetLength(Graph, N + 1);
  for I := 1 to M do
  begin
    ReadLn(U, V, Edge.Weight);
    Edge.ToVertex := V;
    SetLength(Graph[U], Length(Graph[U]) + 1);
    Graph[U][High(Graph[U])] := Edge;
  end;
  ReadLn(Source, Target);
  SetLength(Visited, N + 1);
  Best := High(Int64);
  Search(Source, 0);
  if Best = High(Int64) then WriteLn(-1)
  else WriteLn(Best);
end.`

const highConfidenceResult: SolverResult = {
  summary:
    'Bài toán cho đồ thị có hướng với trọng số cạnh không âm. Cần tìm tổng trọng số nhỏ nhất trên đường đi từ s tới t; nếu t không tới được thì in -1.',
  constraints: [
    { label: 'Số đỉnh', value: '1 ≤ n ≤ 100 000' },
    { label: 'Số cạnh', value: '0 ≤ m ≤ 200 000' },
    { label: 'Trọng số', value: '0 ≤ w ≤ 10⁹' },
    { label: 'Đồ thị', value: 'Có hướng; có thể không liên thông' },
  ],
  targetComplexity: 'O((n + m) log n)',
  idea: [
    'Vét cạn mọi đường đi đơn là đúng nhưng số đường có thể tăng theo cấp số nhân.',
    'Vì mọi trọng số không âm, khi lấy đỉnh có khoảng cách nhỏ nhất ra khỏi hàng đợi ưu tiên, khoảng cách đó đã tối ưu.',
    'Dijkstra chỉ cập nhật các đỉnh kề khi tìm được đường đi ngắn hơn; dùng hàng đợi ưu tiên để chọn đỉnh kế tiếp.',
  ],
  proof:
    'Gọi δ(x) là khoảng cách ngắn nhất thật sự từ s tới x. Lấy u là đỉnh chưa xét có nhãn nhỏ nhất, và x là đỉnh chưa xét đầu tiên trên một đường đi ngắn nhất tới u. Vì các trọng số không âm, ta có $d[u] \\le d[x] \\le \\delta(x) \\le \\delta(u)$. Mặt khác, mọi nhãn d[u] đều là độ dài của một đường đi nên $d[u] \\ge \\delta(u)$. Suy ra $d[u] = \\delta(u)$: khi được lấy ra khỏi hàng đợi, u đã có khoảng cách tối ưu. Lặp lại lập luận cho các đỉnh còn lại chứng minh thuật toán đúng.',
  complexity: { time: 'O((n + m) log n)', memory: 'O(n + m)' },
  code: { cpp17: dijkstraCpp, python: dijkstraPython, pascal: dijkstraPascal },
  bruteForceCode: {
    cpp17: bruteForceCpp,
    python: bruteForcePython,
    pascal: bruteForcePascal,
  },
  examples: [
    {
      id: 'sample-1',
      input: '5 7\n1 2 4\n1 3 1\n3 2 2\n2 5 1\n3 4 5\n4 5 1\n2 4 1\n1 5',
      expected: '4',
      actual: '4',
      status: 'passed',
    },
    {
      id: 'sample-2',
      input: '3 3\n1 2 5\n2 3 2\n1 3 4\n1 3',
      expected: '4',
      actual: '4',
      status: 'passed',
    },
  ],
  confidence: 'high',
  confidenceReasons: [
    'Các ví dụ trong đề đều khớp với kết quả dự kiến.',
    'Lập luận dùng đúng điều kiện trọng số không âm và đã đối chiếu bằng cách vét cạn trên dữ liệu nhỏ.',
    'Độ phức tạp đáp ứng giới hạn n, m đã nêu.',
  ],
  bruteForceStatus: 'passed',
}

const lowConfidenceResult: SolverResult = {
  ...highConfidenceResult,
  examples: highConfidenceResult.examples.map((example) => ({
    ...example,
    actual: 'Chưa chạy',
    status: 'unverified',
  })),
  confidence: 'low',
  confidenceReasons: [
    'Bản minh họa này chưa được chạy bằng compiler hoặc môi trường thực thi thật.',
    'Chưa hoàn tất đối chiếu độc lập với lời giải vét cạn; kết quả ví dụ chưa được xác nhận.',
  ],
  bruteForceStatus: 'not-run',
}

const solverStages = [
  'Hiểu đề',
  'Phân tích ràng buộc',
  'Viết lời giải',
  'Kiểm tra với ví dụ',
  'Viết lời giải vét cạn đối chiếu',
]

const savedSolverSolutions: {
  id: string
  projectId: string
  statement: string
  language: SolverLanguage
  code: string
}[] = []

const minutesAgo = (minutes: number) =>
  new Date(Date.now() - minutes * 60 * 1000).toISOString()

let mockProjects: Project[] = [
  {
    id: 'segment-tree',
    name: 'Truy vấn đoạn động',
    tags: ['Cấu trúc dữ liệu', 'Segment tree'],
    difficulty: 'medium',
    subtaskCount: 3,
    testCount: 28,
    updatedAt: minutesAgo(12),
    status: 'draft',
  },
  {
    id: 'maze-transit',
    name: 'Mê cung nhiều tầng với cửa dịch chuyển và cổng kiểm soát',
    tags: ['Đồ thị', 'BFS'],
    difficulty: 'very-hard',
    subtaskCount: 4,
    testCount: 32,
    updatedAt: minutesAgo(120),
    status: 'running',
    progress: { current: 3, total: 5, stage: 'Validate' },
  },
  {
    id: 'lis',
    name: 'Dãy con tăng dài nhất',
    tags: ['QHĐ', 'Dãy con'],
    difficulty: 'medium',
    subtaskCount: 3,
    testCount: 24,
    updatedAt: minutesAgo(24 * 60),
    status: 'verified',
    passedTests: 24,
  },
  {
    id: 'min-cost-path',
    name: 'Đường đi ít tốn kém',
    tags: ['Đồ thị', 'Dijkstra'],
    difficulty: 'hard',
    subtaskCount: 5,
    testCount: 40,
    updatedAt: minutesAgo(2 * 24 * 60),
    status: 'error',
    errorSummary: 'Không thể biên dịch lời giải mẫu.',
  },
  {
    id: 'prime-rings',
    name: 'Vòng số nguyên tố',
    tags: ['Quay lui', 'Số học'],
    difficulty: 'easy',
    subtaskCount: 2,
    testCount: 16,
    updatedAt: minutesAgo(3 * 24 * 60),
    status: 'draft',
  },
  {
    id: 'range-minimum',
    name: 'Cập nhật và tìm giá trị nhỏ nhất',
    tags: ['Cấu trúc dữ liệu', 'RMQ'],
    difficulty: 'hard',
    subtaskCount: 4,
    testCount: 36,
    updatedAt: minutesAgo(4 * 24 * 60),
    status: 'running',
    progress: { current: 2, total: 5, stage: 'Sinh test' },
  },
  {
    id: 'grid-paths',
    name: 'Đếm đường đi trên lưới',
    tags: ['QHĐ', 'Lưới'],
    difficulty: 'easy',
    subtaskCount: 3,
    testCount: 20,
    updatedAt: minutesAgo(7 * 24 * 60),
    status: 'verified',
    passedTests: 20,
  },
  {
    id: 'colored-tree',
    name: 'Truy vấn màu trên cây',
    tags: ['Cây', 'Heavy-light'],
    difficulty: 'very-hard',
    subtaskCount: 6,
    testCount: 48,
    updatedAt: minutesAgo(9 * 24 * 60),
    status: 'error',
    errorSummary: 'Bộ kiểm tra phát hiện đầu vào không hợp lệ.',
  },
  {
    id: 'interval-scheduling',
    name: 'Lịch hoạt động không giao nhau',
    tags: ['Tham lam', 'Sắp xếp'],
    difficulty: 'medium',
    subtaskCount: 2,
    testCount: 18,
    updatedAt: minutesAgo(14 * 24 * 60),
    status: 'verified',
    passedTests: 18,
  },
]

const wait = (duration: number) =>
  new Promise<void>((resolve) => window.setTimeout(resolve, duration))

function waitForSolverStage(duration: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Đã dừng quá trình giải.', 'AbortError'))
      return
    }
    const timeout = window.setTimeout(() => {
      signal.removeEventListener('abort', onAbort)
      resolve()
    }, duration)
    const onAbort = () => {
      window.clearTimeout(timeout)
      reject(new DOMException('Đã dừng quá trình giải.', 'AbortError'))
    }
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

function waitForDebuggerStage(duration: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Đã dừng quá trình tìm lỗi.', 'AbortError'))
      return
    }
    const timeout = window.setTimeout(() => {
      signal.removeEventListener('abort', onAbort)
      resolve()
    }, duration)
    const onAbort = () => {
      window.clearTimeout(timeout)
      reject(new DOMException('Đã dừng quá trình tìm lỗi.', 'AbortError'))
    }
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

export const api = {
  async getProjects(): Promise<Project[]> {
    await wait(240)
    return mockProjects.map((project) => ({
      ...project,
      tags: [...project.tags],
      ...(project.status === 'running'
        ? { progress: { ...project.progress } }
        : {}),
    }))
  },

  async createProject(input: {
    name: string
    difficulty: ProjectDifficulty
    tags: string[]
  }): Promise<Project> {
    await wait(120)
    const project: Project = {
      id: crypto.randomUUID(),
      name: input.name.trim(),
      tags: [...input.tags],
      difficulty: input.difficulty,
      subtaskCount: 0,
      testCount: 0,
      updatedAt: new Date().toISOString(),
      status: 'draft',
    }
    mockProjects = [project, ...mockProjects]
    return project
  },

  async duplicateProject(id: string): Promise<Project> {
    await wait(120)
    const source = mockProjects.find((project) => project.id === id)
    if (!source) throw new Error('Không tìm thấy dự án cần nhân bản.')
    const duplicate: Project = {
      id: crypto.randomUUID(),
      name: `${source.name} (bản sao)`,
      tags: [...source.tags],
      difficulty: source.difficulty,
      subtaskCount: source.subtaskCount,
      testCount: source.testCount,
      updatedAt: new Date().toISOString(),
      status: 'draft',
    }
    mockProjects = [duplicate, ...mockProjects]
    return duplicate
  },

  async deleteProject(id: string): Promise<void> {
    await wait(120)
    const existing = mockProjects.some((project) => project.id === id)
    if (!existing) throw new Error('Không tìm thấy dự án cần xóa.')
    mockProjects = mockProjects.filter((project) => project.id !== id)
  },

  async retryProject(id: string): Promise<Project> {
    await wait(180)
    const source = mockProjects.find((project) => project.id === id)
    if (!source) throw new Error('Không tìm thấy dự án cần thử lại.')
    const project: Project = {
      id: source.id,
      name: source.name,
      tags: [...source.tags],
      difficulty: source.difficulty,
      subtaskCount: source.subtaskCount,
      testCount: source.testCount,
      updatedAt: new Date().toISOString(),
      status: 'running',
      progress: { current: 1, total: 5, stage: 'Phân tích' },
    }
    mockProjects = mockProjects.map((item) => (item.id === id ? project : item))
    return project
  },

  async exportProject(id: string): Promise<Blob> {
    await wait(100)
    const project = mockProjects.find((item) => item.id === id)
    if (!project) throw new Error('Không tìm thấy dự án cần xuất.')
    const archive = zipSync({
      'project.json': strToU8(JSON.stringify(project, null, 2)),
    })
    return new Blob([archive], { type: 'application/zip' })
  },

  async getSolverSample(): Promise<string> {
    await wait(100)
    return shortestPathSample
  },

  async getDebuggerSample(): Promise<DebuggerSample> {
    await wait(160)
    return {
      ...debuggerSample,
      failedTests: debuggerSample.failedTests.map((test) => ({ ...test })),
      issues: debuggerSample.issues.map((issue) => ({
        ...issue,
        fix: { ...issue.fix },
      })),
      notes: [...debuggerSample.notes],
    }
  },

  async analyzeDebuggerCode(
    input: {
      code: string
      language: CodeLanguage
      statement: string
      failedTests: DebuggerTestCase[]
    },
    signal: AbortSignal,
  ): Promise<DebuggerAnalysis> {
    if (!input.code.trim()) throw new Error('Hãy nhập code trước khi tìm lỗi.')
    await waitForDebuggerStage(760, signal)

    if (
      input.language === 'cpp' &&
      input.code.trim() === debuggerCppSample.trim()
    ) {
      return {
        kind: 'findings',
        conclusion:
          'Có ba vị trí cần kiểm tra: một lỗi chỉ số mảng, nguy cơ tràn số và điều kiện biên có thể bỏ sót cặp cuối.',
        issues: debuggerSample.issues.map((issue) => ({
          ...issue,
          fix: { ...issue.fix },
        })),
        notes: [...debuggerSample.notes],
        basis: input.failedTests.some(
          (test) =>
            test.input.trim() ||
            test.expected.trim() ||
            test.actual.trim(),
        )
          ? 'provided-test-and-code'
          : 'code-only',
        isMock: true,
      }
    }

    if (
      input.language === 'cpp' &&
      input.code.trim() === debuggerFixedCppSample.trim()
    ) {
      return {
        kind: 'no-clear-findings',
        conclusion:
          'Không tìm thấy lỗi rõ ràng trong bản ví dụ đã sửa bằng các gợi ý bên trên.',
        notes: [
          'Đây chỉ là kết quả minh họa, không chứng minh code đúng.',
          'Bản demo chưa chạy compiler; hãy cung cấp test thất bại hoặc stress test để kiểm tra thêm.',
        ],
      }
    }

    return {
      kind: 'unavailable',
      message:
        'Bản demo chỉ có kết quả dựng sẵn cho ví dụ C++ đi kèm. Chưa có AI thật để phân tích code này; code của bạn vẫn được giữ nguyên.',
    }
  },

  async solveProblem(
    input: SolverInput,
    signal: AbortSignal,
    onUpdate: (update: SolverStageUpdate) => void,
  ): Promise<SolverResponse> {
    const statement = input.statement.trim()
    if (!statement) throw new Error('Hãy nhập đề bài trước khi bắt đầu.')

    const hasConcreteBounds =
      /(?:\d+\s*(?:≤|<=|<)\s*[a-z])|(?:[a-z]\s*(?:≤|<=|<)\s*\d+)|(?:tối đa|không quá)\s+\d/i.test(
        statement,
      )
    if (statement.length > 6000 || !hasConcreteBounds) {
      await waitForSolverStage(320, signal)
      return {
        kind: 'clarification',
        questions:
          statement.length > 6000
            ? [
                'Bạn có thể rút gọn đề hoặc gửi riêng phần giới hạn n, m và số test không?',
                'Dữ liệu có trường hợp đặc biệt nào (trọng số âm, đường đi không tồn tại) cần giữ lại không?',
              ]
            : [
                'Giới hạn tối đa của n, m và số lượng bộ test là bao nhiêu?',
                'Trọng số có thể âm không, và đồ thị là có hướng hay vô hướng?',
                'Khi không có đường đi tới đích, đề yêu cầu in giá trị nào?',
              ],
      }
    }

    const result =
      input.demoConfidence === 'low'
        ? lowConfidenceResult
        : highConfidenceResult

    for (let index = 0; index < solverStages.length; index += 1) {
      onUpdate({ index, status: 'active', result })
      await waitForSolverStage(440, signal)
      onUpdate({ index, status: 'complete', result })
    }

    return { kind: 'result', result }
  },

  async saveSolverSolution(input: {
    projectId: string
    statement: string
    language: SolverLanguage
    code: string
  }): Promise<{ id: string; projectName: string }> {
    await wait(140)
    const project = mockProjects.find((item) => item.id === input.projectId)
    if (!project) throw new Error('Không tìm thấy dự án cần lưu lời giải.')
    const saved = {
      id: crypto.randomUUID(),
      projectId: input.projectId,
      statement: input.statement,
      language: input.language,
      code: input.code,
    }
    savedSolverSolutions.push(saved)
    return { id: saved.id, projectName: project.name }
  },
}
