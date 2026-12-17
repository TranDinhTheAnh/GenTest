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

import { projectStore } from './projectStore'

export interface DashboardOverview {
  sampleData: boolean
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

export function createEmptyOverview(): DashboardOverview {
  const projects = projectStore.list()
  return {
  sampleData: false,
  metrics: {
    projects: projects.length,
    suitesGenerated: 0,
    testsVerified: 0,
    falseSolutionsCaught: 0,
    falseSolutionRate: 0,
    rateChange: 0,
  },
  projects: projects.slice(0, 4).map((project) => ({
    id: project.id,
    name: project.name,
    code: project.id.slice(0, 8).toUpperCase(),
    updatedAt: 'vừa xong',
    generated: project.testCount,
    verified: project.status === 'verified' ? project.passedTests : 0,
    status:
      project.status === 'verified'
        ? 'verified'
        : project.status === 'error'
          ? 'review'
          : project.status === 'running'
            ? 'running'
            : 'review',
  })),
  weeklyGenerated: {
    '7d': [],
    '30d': [],
    '90d': [],
  },
  testGroups: [],
  activities: [],
  usage: {
    used: 0,
    limit: 0,
    unit: 'lượt tạo test',
  },
  }
}

const wait = (duration: number) =>
  new Promise<void>((resolve) => {
    window.setTimeout(resolve, duration)
  })

export const dashboardService = {
  async getOverview(): Promise<DashboardOverview> {
    await wait(280)
    return createEmptyOverview()
  },
}
