import type { AlgorithmGroup, AlgorithmLevel } from './types'

export interface VisualizerMetaItem {
  id: string
  title: string
  topic: string
  group: AlgorithmGroup
  tags: string[]
  summary: string
  level: AlgorithmLevel
  timeComplexity: string
}

/**
 * Lightweight metadata-only index of all 38 visualizer algorithms.
 * Keep this free of runtime `run()` functions, code arrays, flowcharts, and quizzes
 * so GlobalSearch does not pull `batchA..E` into the root bundle.
 */
export const visualizerMeta: VisualizerMetaItem[] = [
  // Cấu trúc cơ bản
  {
    id: 'if-else',
    title: 'Rẽ nhánh if / else',
    topic: 'Rẽ nhánh & Vòng lặp',
    group: 'Cấu trúc cơ bản',
    tags: ['if', 'else', 're nhanh', 'dieu kien', 'co ban'],
    summary:
      'Chương trình kiểm tra lần lượt từng điều kiện từ trên xuống và chỉ thực thi đúng một nhánh đầu tiên thỏa mãn.',
    level: 'Cơ bản',
    timeComplexity: 'O(1)',
  },
  {
    id: 'for-loop',
    title: 'Vòng lặp for',
    topic: 'Rẽ nhánh & Vòng lặp',
    group: 'Cấu trúc cơ bản',
    tags: ['for', 'vong lap', 'duyet mang', 'co ban'],
    summary:
      'Chu trình 4 pha của vòng for: Khởi tạo (1 lần) → Kiểm tra điều kiện → Chạy thân → Cập nhật biến đếm.',
    level: 'Cơ bản',
    timeComplexity: 'O(n)',
  },
  {
    id: 'while-loop',
    title: 'Vòng lặp while (Chia đôi)',
    topic: 'Rẽ nhánh & Vòng lặp',
    group: 'Cấu trúc cơ bản',
    tags: ['while', 'vong lap', 'chia doi', 'log'],
    summary:
      'While lặp khi chưa biết trước số lần chạy. Chia đôi n liên tiếp cho tới khi n = 1 minh họa trực tiếp tốc độ O(log n).',
    level: 'Cơ bản',
    timeComplexity: 'O(log n)',
  },

  // Tìm kiếm & Mảng
  {
    id: 'binary-search',
    title: 'Tìm kiếm nhị phân',
    topic: 'Tìm kiếm nhị phân',
    group: 'Tìm kiếm & Mảng',
    tags: ['binary search', 'nhi phan', 'chat nhi phan', 'tim kiem'],
    summary:
      'So sánh phần tử giữa a[mid] với mốc x rồi loại bỏ thẳng một nửa đoạn tìm kiếm. Thanh mốc ngang trong 3D cho thấy chiều cao x so với từng cột.',
    level: 'Cơ bản',
    timeComplexity: 'O(log n)',
  },
  {
    id: 'lower-bound',
    title: 'Lower Bound (Tìm vị trí đầu tiên ≥ x)',
    topic: 'Tìm kiếm nhị phân',
    group: 'Tìm kiếm & Mảng',
    tags: ['lower bound', 'nhi phan', 'tim vi tri dau tien'],
    summary:
      'Tìm vị trí nhỏ nhất ans trong [1..n] sao cho a[ans] >= x. Khi a[mid] >= x ta lưu ans = mid rồi tiếp tục thu về bên trái r = mid - 1 để tìm vị trí sớm hơn.',
    level: 'Cơ bản',
    timeComplexity: 'O(log n)',
  },
  {
    id: 'binary-search-answer',
    title: 'Tìm kiếm nhị phân đáp án (Cắt gỗ)',
    topic: 'Tìm kiếm nhị phân',
    group: 'Tìm kiếm & Mảng',
    tags: [
      'binary search on answer',
      'tim kiem nhi phan dap an',
      'chat nhi phan dap an',
      'cat go',
      'eko',
      'don dieu',
    ],
    summary:
      'Chặt nhị phân trên miền đáp án H ∈ [0..maxH]: đặt lưỡi cưa ở độ cao mid, kiểm tra tổng gỗ cắt được có ≥ M không rồi thu hẹp một nửa khoảng tìm kiếm.',
    level: 'Trung bình',
    timeComplexity: 'O(n log maxH)',
  },
  {
    id: 'two-pointers',
    title: 'Hai con trỏ (Two Sum)',
    topic: 'Hai con trỏ & Cửa sổ trượt',
    group: 'Tìm kiếm & Mảng',
    tags: ['two pointers', 'hai con tro', 'two sum'],
    summary:
      'Đặt hai con trỏ ở hai đầu mảng tăng dần. Mỗi bước tăng l hoặc giảm r loại bỏ toàn bộ một hàng/cột cặp vô ích, hạ độ phức tạp từ O(n²) xuống O(n).',
    level: 'Cơ bản',
    timeComplexity: 'O(n)',
  },
  {
    id: 'sliding-window',
    title: 'Cửa sổ trượt (Sliding Window)',
    topic: 'Hai con trỏ & Cửa sổ trượt',
    group: 'Tìm kiếm & Mảng',
    tags: ['sliding window', 'cua so truot', 'doan con'],
    summary:
      'Tìm độ dài đoạn liên tiếp dài nhất có tổng ≤ S trong mảng số dương: mở rộng đầu phải r từ 1 đến n, khi tổng vượt S thì co đầu trái l lại.',
    level: 'Trung bình',
    timeComplexity: 'O(n)',
  },
  {
    id: 'prefix-sum',
    title: 'Mảng cộng dồn (Prefix Sum)',
    topic: 'Mảng cộng dồn & Đoạn con',
    group: 'Tìm kiếm & Mảng',
    tags: ['prefix sum', 'mang cong don', 'tong doan'],
    summary:
      'Xây mảng pre[i] = pre[i - 1] + a[i] trong O(n) (chỉ số 1..n), sau đó trả lời mọi truy vấn tổng đoạn [l..r] trong O(1) bằng pre[r] - pre[l - 1].',
    level: 'Cơ bản',
    timeComplexity: 'O(n) dựng · O(1) truy vấn',
  },
  {
    id: 'kadane',
    title: 'Kadane (Đoạn con tổng lớn nhất)',
    topic: 'Mảng cộng dồn & Đoạn con',
    group: 'Tìm kiếm & Mảng',
    tags: ['kadane', 'doan con tong lon nhat', 'max subarray'],
    summary:
      'Tại mỗi vị trí i từ 2 đến n, quyết định nối tiếp đoạn hiện tại (cur + a[i]) hay bỏ đoạn cũ bắt đầu lại từ a[i] nếu cur < 0.',
    level: 'Trung bình',
    timeComplexity: 'O(n)',
  },
  {
    id: 'difference-array',
    title: 'Mảng hiệu (Difference Array — Cập nhật đoạn O(1))',
    topic: 'Mảng cộng dồn & Đoạn con',
    group: 'Tìm kiếm & Mảng',
    tags: [
      'difference array',
      'mang hieu',
      'cap nhat doan',
      'prefix sum',
      'range update',
    ],
    summary:
      'Kỹ thuật nghịch đảo của Prefix Sum: để cộng thêm v vào mọi phần tử trên đoạn [l, r], chỉ cần sửa 2 ô diff[l] += v và diff[r + 1] -= v trong O(1), cuối cùng cộng dồn một lượt để thu mảng kết quả.',
    level: 'Cơ bản',
    timeComplexity: 'O(1) / cập nhật, O(n) khôi phục',
  },

  // Sắp xếp
  {
    id: 'bubble-sort',
    title: 'Sắp xếp nổi bọt (Bubble Sort)',
    topic: 'Sắp xếp cơ bản O(n²)',
    group: 'Sắp xếp',
    tags: ['bubble sort', 'noi bot', 'sap xep', 'swap'],
    summary:
      'So sánh từng cặp kề nhau và hoán đổi nếu sai thứ tự. Sau mỗi lượt i, phần tử lớn nhất còn lại sẽ "nổi" về đúng vị trí cuối dãy.',
    level: 'Cơ bản',
    timeComplexity: 'O(n²)',
  },
  {
    id: 'selection-sort',
    title: 'Sắp xếp chọn (Selection Sort)',
    topic: 'Sắp xếp cơ bản O(n²)',
    group: 'Sắp xếp',
    tags: ['selection sort', 'sap xep chon', 'sap xep'],
    summary:
      'Mỗi lượt tìm phần tử nhỏ nhất trong đoạn chưa sắp xếp [i..n] rồi hoán đổi đúng một lần về vị trí i.',
    level: 'Cơ bản',
    timeComplexity: 'O(n²)',
  },
  {
    id: 'insertion-sort',
    title: 'Sắp xếp chèn (Insertion Sort)',
    topic: 'Sắp xếp cơ bản O(n²)',
    group: 'Sắp xếp',
    tags: ['insertion sort', 'sap xep chen', 'sap xep'],
    summary:
      'Giữ phần bên trái [1..i-1] luôn đã sắp xếp; lấy key = a[i], dịch các phần tử lớn hơn key sang phải một ô rồi chèn key vào đúng khe.',
    level: 'Cơ bản',
    timeComplexity: 'O(n²) · O(n) gần sắp',
  },
  {
    id: 'quicksort-partition',
    title: 'Quick Sort (Phân hoạch Lomuto)',
    topic: 'Sắp xếp chia để trị O(n log n)',
    group: 'Sắp xếp',
    tags: ['quicksort', 'quick sort', 'lomuto', 'phan hoach', 'pivot'],
    summary:
      'Chọn chốt pivot ở cuối đoạn, dùng hai con trỏ i và j gom toàn bộ phần tử ≤ pivot sang trái rồi đặt pivot vào đúng vị trí cuối cùng của nó.',
    level: 'Trung bình',
    timeComplexity: 'O(n log n)',
  },
  {
    id: 'merge-sort',
    title: 'Sắp xếp trộn (Merge Sort)',
    topic: 'Sắp xếp chia để trị O(n log n)',
    group: 'Sắp xếp',
    tags: ['merge sort', 'sap xep tron', 'chia de tri'],
    summary:
      'Chia để trị: liên tục chia đôi mảng đến khi mỗi đoạn còn 1 phần tử, sau đó trộn hai nửa tăng dần bằng hai con trỏ i, j.',
    level: 'Trung bình',
    timeComplexity: 'O(n log n)',
  },
  {
    id: 'htr-inuutien',
    title: 'Máy in ưu tiên (htr_inuutien)',
    topic: 'Sắp xếp & Tham lam',
    group: 'Sắp xếp',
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
    level: 'Trung bình',
    timeComplexity: 'O(n log n)',
  },

  // Cấu trúc dữ liệu
  {
    id: 'monotonic-stack',
    title: 'Ngăn xếp đơn điệu (Monotonic Stack)',
    topic: 'Ngăn xếp đơn điệu',
    group: 'Cấu trúc dữ liệu',
    tags: ['stack', 'monotonic stack', 'ngan xep don dieu'],
    summary:
      'Tìm phần tử nhỏ hơn gần nhất bên trái cho mọi a[i]: giữ ngăn xếp luôn tăng dần, bật (pop) mọi phần tử ≥ a[i] vì chúng không bao giờ hữu ích nữa.',
    level: 'Trung bình',
    timeComplexity: 'O(n)',
  },
  {
    id: 'monotonic-deque',
    title: 'Deque tìm Min/Max đoạn tịnh tiến',
    topic: 'Deque đơn điệu',
    group: 'Cấu trúc dữ liệu',
    tags: ['deque', 'monotonic deque', 'min max', 'doan tinh tien', 'cua so truot'],
    summary:
      'Tìm giá trị nhỏ nhất (Min) hoặc lớn nhất (Max) trên mọi đoạn liên tiếp dài k trong O(n) bằng hàng đợi hai đầu (Deque đơn điệu) lưu chỉ số.',
    level: 'Trung bình',
    timeComplexity: 'O(n)',
  },
  {
    id: 'segment-tree',
    title: 'Cây phân đoạn (Segment Tree)',
    topic: 'Truy vấn đoạn (Segment Tree & BIT)',
    group: 'Cấu trúc dữ liệu',
    tags: ['segment tree', 'cay phan doan', 'it', 'truy van doan'],
    summary:
      'Mỗi nút quản lý tổng một đoạn [l..r] trong [1..n]. Truy vấn tổng đoạn [ql..qr] chỉ cần gom tối đa O(log n) nút nằm gọn trong khoảng; cập nhật 1 phần tử chỉ đi theo đúng 1 nhánh từ lá lên gốc.',
    level: 'Nâng cao',
    timeComplexity: 'O(log n) truy vấn & cập nhật',
  },
  {
    id: 'fenwick-tree',
    title: 'Cây chỉ số nhị phân (Fenwick Tree / BIT)',
    topic: 'Truy vấn đoạn (Segment Tree & BIT)',
    group: 'Cấu trúc dữ liệu',
    tags: [
      'fenwick',
      'bit',
      'binary indexed tree',
      'cay chi so nhi phan',
      'lowbit',
      'truy van doan',
    ],
    summary:
      'Mỗi ô bit[i] quản lý tổng của đoạn [i - lowbit(i) + 1 .. i], với lowbit(i) = i & -i là bit 1 thấp nhất của i. Nhờ phép nhảy bit i -= i & -i (truy vấn tổng) và i += i & -i (cập nhật điểm), cả hai thao tác chỉ tốn O(log n).',
    level: 'Trung bình',
    timeComplexity: 'O(log n) / thao tác',
  },
  {
    id: 'dsu-union-find',
    title: 'DSU — Union-Find (Gộp theo kích thước & Nén đường)',
    topic: 'Tập hợp rời nhau (DSU)',
    group: 'Cấu trúc dữ liệu',
    tags: [
      'dsu',
      'union find',
      'disjoint set',
      'nen duong',
      'path compression',
      'tap hop roi nhau',
    ],
    summary:
      'Quản lý các tập hợp rời nhau bằng rừng cây trỏ lên cha parent[]. Kết hợp 2 tối ưu kinh điển: Union by Size (gắn cây nhỏ vào gốc cây lớn) và Path Compression (khi find(u), nối thẳng mọi đỉnh dọc đường về gốc).',
    level: 'Trung bình',
    timeComplexity: 'O(α(n)) ≈ O(1) / thao tác',
  },

  // Đệ quy & Quay lui
  {
    id: 'recursion',
    title: 'Đệ quy Fibonacci & Bài toán con lặp',
    topic: 'Đệ quy cơ bản & Cây gọi hàm',
    group: 'Đệ quy & Quay lui',
    tags: ['de quy', 'recursion', 'fibonacci', 'cay goi ham', 'stack'],
    summary:
      'Quan sát hạt dữ liệu đi xuống khi gọi hàm, đi ngược lên khi trả về, và các vòng cảnh báo bài toán con bị tính lặp lại — lý do cần Quy hoạch động (Memoization).',
    level: 'Cơ bản',
    timeComplexity: 'O(2ⁿ) → O(n) với DP',
  },
  {
    id: 'n-queens',
    title: 'Bài toán N-Quân hậu (N-Queens)',
    topic: 'Quay lui (Backtracking)',
    group: 'Đệ quy & Quay lui',
    tags: ['n queens', 'n quan hau', 'quay lui', 'backtracking', 'ban co', 'cat nhanh'],
    summary:
      'Đặt lần lượt từng quân hậu trên mỗi hàng r = 1..n sao cho không có 2 quân hậu nào chung cột hay chung 2 đường chéo. Khi gặp bế tắc ở hàng hiện tại, thuật toán gỡ quân hậu vừa đặt và quay lui (backtrack) về hàng trước.',
    level: 'Trung bình',
    timeComplexity: 'O(n!) (cắt nhánh sớm)',
  },
  {
    id: 'backtrack-perm',
    title: 'Quay lui sinh Hoán vị (Backtracking)',
    topic: 'Quay lui (Backtracking)',
    group: 'Đệ quy & Quay lui',
    tags: ['hoan vi', 'permutation', 'quay lui', 'backtracking', 'sinh hoan vi'],
    summary:
      'Xây dựng từng vị trí x[1..n] bằng cách thử mọi giá trị v chưa dùng (used[v] == 0). Quan sát đồng thời mảng x[], mảng đánh dấu used[] và cây trạng thái quay lui 3D.',
    level: 'Cơ bản',
    timeComplexity: 'O(n × n!)',
  },

  // Quy hoạch động
  {
    id: 'dp-lis',
    title: 'Dãy con tăng dài nhất (LIS)',
    topic: 'Quy hoạch động 1 chiều',
    group: 'Quy hoạch động',
    tags: ['dp', 'lis', 'day con tang dai nhat', 'quy hoach dong'],
    summary:
      'Đặt dp[i] là độ dài dãy con tăng dài nhất kết thúc tại vị trí i (1..n). Với mọi j < i thỏa a[j] < a[i], ta thử nối a[i] vào sau dãy kết thúc tại j: dp[i] = max(dp[i], dp[j] + 1).',
    level: 'Trung bình',
    timeComplexity: 'O(n²)',
  },
  {
    id: 'dp-lis-nlogn',
    title: 'LIS tối ưu O(n log n) (tails[] + Lower Bound)',
    topic: 'Quy hoạch động 1 chiều',
    group: 'Quy hoạch động',
    tags: [
      'dp',
      'lis',
      'n log n',
      'tails',
      'lower bound',
      'patience sorting',
      'day con tang dai nhat',
    ],
    summary:
      'Duy trì mảng tails[] luôn tăng dần, trong đó tails[k] là phần tử kết thúc nhỏ nhất có thể của một dãy con tăng độ dài k. Với mỗi x = a[i], dùng lower_bound tìm vị trí thay thế trong O(log n) — nhanh hơn hẳn LIS O(n²).',
    level: 'Nâng cao',
    timeComplexity: 'O(n log n)',
  },
  {
    id: 'dp-coin-change',
    title: 'Đổi tiền tối thiểu (Coin Change)',
    topic: 'Quy hoạch động 1 chiều',
    group: 'Quy hoạch động',
    tags: ['dp', 'coin change', 'doi tien', 'quy hoach dong'],
    summary:
      'Tìm số lượng đồng xu ít nhất để tạo đúng tổng S. Công thức chuyển trạng thái: dp[x] = min(dp[x], dp[x - coin[i]] + 1) với từng mệnh giá coin[1..k].',
    level: 'Trung bình',
    timeComplexity: 'O(S × K)',
  },
  {
    id: 'dp-knapsack',
    title: 'Cái túi 0/1 (0/1 Knapsack — Bảng 2D)',
    topic: 'Quy hoạch động bảng 2D',
    group: 'Quy hoạch động',
    tags: ['dp', 'knapsack', 'cai tui', 'ba lo', 'bang 2d'],
    summary:
      'Mỗi ô dp[i][w] là tổng giá trị lớn nhất khi xét i vật đầu với sức chứa w. Mỗi bước so sánh đúng 2 mũi tên: không lấy vật i (ô trên) vs lấy vật i (ô chéo trên-trái + giá trị).',
    level: 'Trung bình',
    timeComplexity: 'O(N × W)',
  },
  {
    id: 'dp-lcs',
    title: 'Xâu con chung dài nhất (LCS)',
    topic: 'Quy hoạch động bảng 2D',
    group: 'Quy hoạch động',
    tags: ['dp', 'lcs', 'xau con chung', 'chuoi', 'bang 2d'],
    summary:
      'Thêm dấu cách ở đầu để đánh chỉ số ký tự từ 1: so sánh s[i] với t[j], nếu khớp thì đi chéo dp[i-1][j-1] + 1; nếu khác thì lấy max giữa ô trên và ô trái.',
    level: 'Trung bình',
    timeComplexity: 'O(|s| × |t|)',
  },
  {
    id: 'dp-edit-distance',
    title: 'Khoảng cách biến đổi (Edit Distance)',
    topic: 'Quy hoạch động bảng 2D',
    group: 'Quy hoạch động',
    tags: [
      'dp',
      'edit distance',
      'levenshtein',
      'khoang cach bien doi',
      'xau',
      'bang 2d',
    ],
    summary:
      'Tính số thao tác tối thiểu (Chèn, Xóa, Thay thế) để biến xâu s thành xâu t. Bảng DP 2D hiển thị rõ 3 mũi tên phụ thuộc: trên (Xóa), trái (Chèn), chéo (Giữ nguyên / Thay thế) và đường truy vết tối ưu.',
    level: 'Trung bình',
    timeComplexity: 'O(|s| × |t|)',
  },

  // Đồ thị & Lưới 2D
  {
    id: 'dfs-graph',
    title: 'DFS trên đồ thị (Tìm kiếm theo chiều sâu)',
    topic: 'Duyệt đồ thị (DFS / BFS)',
    group: 'Đồ thị & Lưới 2D',
    tags: ['dfs', 'depth first search', 'do thi', 'duyet sau', 'stack', 'ngan xep', 'quay lui', 'tin', 'tout', 'lien thong'],
    summary:
      'Đi sâu theo từng nhánh cho tới khi gặp ngõ cụt rồi quay lui (backtrack) trên đồ thị 1..7. Hiển thị trực tiếp ngăn xếp đệ quy (Call Stack LIFO), thứ tự thăm, thời điểm vào/ra (tin/tout) và phân loại cạnh cây / cạnh ngược.',
    level: 'Cơ bản',
    timeComplexity: 'O(V + E)',
  },
  {
    id: 'bfs-grid',
    title: 'BFS trên lưới 2D (Đường đi ngắn nhất)',
    topic: 'Duyệt lưới 2D (BFS / DFS)',
    group: 'Đồ thị & Lưới 2D',
    tags: ['bfs', 'luoi 2d', 'duong di ngan nhat', 'queue', 'do thi'],
    summary:
      'Loang theo từng tầng khoảng cách bằng hàng đợi Queue (FIFO) trên lưới 1..R × 1..C. Các ô càng xa điểm xuất phát S(1,1) càng nâng cao như sóng lan tỏa, đảm bảo chạm đích T theo đường ngắn nhất.',
    level: 'Trung bình',
    timeComplexity: 'O(R × C)',
  },
  {
    id: 'dfs-grid',
    title: 'DFS loang trên lưới 2D',
    topic: 'Duyệt lưới 2D (BFS / DFS)',
    group: 'Đồ thị & Lưới 2D',
    tags: ['dfs', 'loang', 'luoi 2d', 'lien thong', 'do thi'],
    summary:
      'Đi sâu hết một nhánh bằng ngăn xếp Stack (LIFO) trước khi quay lui trên lưới 1..R × 1..C. Đối chiếu trực tiếp với BFS: DFS tìm ra đường đi rất sâu nhưng không đảm bảo ngắn nhất.',
    level: 'Cơ bản',
    timeComplexity: 'O(R × C)',
  },
  {
    id: 'dijkstra',
    title: 'Dijkstra (Đường đi ngắn nhất có trọng số)',
    topic: 'Đường đi ngắn nhất có trọng số',
    group: 'Đồ thị & Lưới 2D',
    tags: ['dijkstra', 'do thi', 'trong so', 'priority queue', 'ngan nhat'],
    summary:
      'Luôn chọn đỉnh u chưa cố định có khoảng cách nhỏ nhất từ Priority Queue rồi thử cập nhật (relax) mọi cạnh kề (u → v): nếu d[u] + w < d[v] thì giảm d[v].',
    level: 'Nâng cao',
    timeComplexity: 'O((V + E) log V)',
  },
  {
    id: 'bellman-ford',
    title: 'Bellman-Ford (Cạnh âm & Chu trình âm)',
    topic: 'Đường đi ngắn nhất có trọng số',
    group: 'Đồ thị & Lưới 2D',
    tags: [
      'bellman ford',
      'canh am',
      'chu trinh am',
      'duong di ngan nhat',
      'do thi',
    ],
    summary:
      'Lặp tối đa V - 1 vòng, mỗi vòng thử nới lỏng (relax) toàn bộ E cạnh có hướng. Xử lý được cạnh trọng số âm (nơi Dijkstra thất bại) và kiểm tra vòng thứ V để phát hiện chu trình âm.',
    level: 'Nâng cao',
    timeComplexity: 'O(V × E)',
  },
  {
    id: 'kruskal-mst',
    title: 'Kruskal (Cây khung nhỏ nhất — MST)',
    topic: 'Cây khung nhỏ nhất (MST)',
    group: 'Đồ thị & Lưới 2D',
    tags: ['kruskal', 'mst', 'cay khung nho nhat', 'dsu', 'tham lam', 'do thi'],
    summary:
      'Sắp xếp mọi cạnh theo trọng số tăng dần, rồi lần lượt xét từng cạnh (u, v): dùng DSU kiểm tra gốc find(u) ≠ find(v). Nếu khác thành phần liên thông thì chọn cạnh vào cây khung, nếu trùng thì loại vì sẽ tạo chu trình.',
    level: 'Nâng cao',
    timeComplexity: 'O(E log E)',
  },
  {
    id: 'topo-sort-kahn',
    title: 'Sắp xếp Topo (Thuật toán Kahn)',
    topic: 'Đồ thị có hướng (DAG & Topo)',
    group: 'Đồ thị & Lưới 2D',
    tags: [
      'topo',
      'topological sort',
      'sap xep topo',
      'kahn',
      'dag',
      'chu trinh',
      'bac vao',
    ],
    summary:
      'Tính bậc vào inDeg[v] của mọi đỉnh trên đồ thị có hướng. Đưa các đỉnh có inDeg == 0 vào Queue, lần lượt lấy ra và xóa các cạnh đi ra để giảm bậc vào của đỉnh kề — đồng thời phát hiện chu trình nếu còn đỉnh dư.',
    level: 'Trung bình',
    timeComplexity: 'O(V + E)',
  },
  {
    id: 'sieve-eratosthenes',
    title: 'Sàng nguyên tố Eratosthenes',
    topic: 'Số học trên lưới',
    group: 'Đồ thị & Lưới 2D',
    tags: ['sang nguyen to', 'eratosthenes', 'so nguyen to', 'sieve'],
    summary:
      'Duyệt các số nguyên tố p từ 2 đến √n và loại toàn bộ bội số của p bắt đầu từ p². Các hợp số bị loại sẽ chìm xuống để lại các cột số nguyên tố.',
    level: 'Cơ bản',
    timeComplexity: 'O(n log log n)',
  },
]
