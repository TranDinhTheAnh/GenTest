export type DashboardRange = '7d' | '30d' | '90d'
export type ProjectStatus = 'verified' | 'running' | 'review'

export interface ProjectSummary {
  id: string
  name: string
  code: string
  updatedAt: string
  generated: number
  verified: number
  status: ProjectStatus
}

export interface WeeklyPoint {
  label: string
  generated: number
}

export interface TestGroup {
  id: string
  label: string
  count: number
  color: string
}

export interface DashboardActivity {
  id: string
  title: string
  project: string
  time: string
  status: 'verified' | 'created' | 'review'
}

export interface DashboardOverview {
  sampleData: true
  metrics: {
    projects: number
    suitesGenerated: number
    testsVerified: number
    falseSolutionsCaught: number
    falseSolutionRate: number
    rateChange: number
  }
  projects: ProjectSummary[]
  weeklyGenerated: Record<DashboardRange, WeeklyPoint[]>
  testGroups: TestGroup[]
  activities: DashboardActivity[]
  usage: {
    used: number
    limit: number
    unit: string
  }
}

const mockOverview: DashboardOverview = {
  sampleData: true,
  metrics: {
    projects: 9,
    suitesGenerated: 142,
    testsVerified: 1284,
    falseSolutionsCaught: 37,
    falseSolutionRate: 94.2,
    rateChange: 3.8,
  },
  projects: [
    {
      id: 'lis',
      name: 'Dãy con tăng dài nhất',
      code: 'LIS-2026',
      updatedAt: '8 phút trước',
      generated: 126,
      verified: 118,
      status: 'verified',
    },
    {
      id: 'graph',
      name: 'Đường đi ít tốn kém',
      code: 'GRAPH-014',
      updatedAt: '32 phút trước',
      generated: 84,
      verified: 71,
      status: 'review',
    },
    {
      id: 'range-query',
      name: 'Truy vấn đoạn động',
      code: 'DS-028',
      updatedAt: '1 giờ trước',
      generated: 64,
      verified: 64,
      status: 'verified',
    },
    {
      id: 'grid-path',
      name: 'Robot trong mê cung',
      code: 'GRID-009',
      updatedAt: '3 giờ trước',
      generated: 48,
      verified: 36,
      status: 'running',
    },
  ],
  weeklyGenerated: {
    '7d': [
      { label: 'T2', generated: 32 },
      { label: 'T3', generated: 46 },
      { label: 'T4', generated: 39 },
      { label: 'T5', generated: 62 },
      { label: 'T6', generated: 54 },
      { label: 'T7', generated: 76 },
      { label: 'CN', generated: 58 },
    ],
    '30d': [
      { label: '03–09/11', generated: 214 },
      { label: '10–16/11', generated: 286 },
      { label: '17–23/11', generated: 248 },
      { label: '24–30/11', generated: 342 },
      { label: '01–07/12', generated: 367 },
    ],
    '90d': [
      { label: '08/09', generated: 186 },
      { label: '15/09', generated: 224 },
      { label: '22/09', generated: 208 },
      { label: '29/09', generated: 274 },
      { label: '06/10', generated: 251 },
      { label: '13/10', generated: 318 },
      { label: '20/10', generated: 292 },
      { label: '27/10', generated: 346 },
      { label: '03/11', generated: 314 },
      { label: '10/11', generated: 382 },
      { label: '17/11', generated: 356 },
      { label: '24/11', generated: 428 },
      { label: '01/12', generated: 391 },
    ],
  },
  testGroups: [
    { id: 'boundary', label: 'Biên', count: 318, color: 'var(--app-chart-boundary)' },
    { id: 'random', label: 'Ngẫu nhiên', count: 426, color: 'var(--app-chart-random)' },
    { id: 'wrong-answer', label: 'Chống sai', count: 246, color: 'var(--app-chart-wrong)' },
    { id: 'slow', label: 'Chống chậm', count: 182, color: 'var(--app-chart-slow)' },
    { id: 'special', label: 'Đặc biệt', count: 112, color: 'var(--app-chart-special)' },
  ],
  activities: [
    {
      id: 'activity-1',
      title: 'Đã kiểm chứng 118 test',
      project: 'Dãy con tăng dài nhất',
      time: '8 phút trước',
      status: 'verified',
    },
    {
      id: 'activity-2',
      title: 'Sinh thêm 24 test ngẫu nhiên',
      project: 'Đường đi ít tốn kém',
      time: '32 phút trước',
      status: 'created',
    },
    {
      id: 'activity-3',
      title: 'Phát hiện thiếu trường hợp biên',
      project: 'Robot trong mê cung',
      time: '1 giờ trước',
      status: 'review',
    },
    {
      id: 'activity-4',
      title: 'Cập nhật tiêu chí subtask 3',
      project: 'Truy vấn đoạn động',
      time: '3 giờ trước',
      status: 'created',
    },
  ],
  usage: {
    used: 320,
    limit: 500,
    unit: 'lượt tạo test',
  },
}

const wait = (duration: number) =>
  new Promise<void>((resolve) => {
    window.setTimeout(resolve, duration)
  })

export const dashboardService = {
  async getOverview(): Promise<DashboardOverview> {
    await wait(280)
    return mockOverview
  },
}
