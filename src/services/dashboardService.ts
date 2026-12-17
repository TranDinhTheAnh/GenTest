import type {
  Project,
  ProjectDifficulty,
  ProjectStatus,
} from '../../test-generator/shared/src/project'
import { activityStore, type LocalActivity } from './activityStore'
import { projectStore } from './projectStore'

export type { ProjectDifficulty, ProjectStatus }

export interface OverviewProjectItem {
  id: string
  name: string
  code: string
  tags: string[]
  difficulty: ProjectDifficulty
  subtaskCount: number
  testCount: number
  passedTests: number
  status: ProjectStatus
  updatedAt: string
  updatedLabel: string
  project: Project
}

export interface DashboardOverview {
  stats: {
    totalProjects: number
    needsAttention: number
    verifiedProjects: number
    recentActions: number
  }
  totalProjectCount: number
  projects: OverviewProjectItem[]
  activities: LocalActivity[]
}

const relativeTimeFormat = new Intl.RelativeTimeFormat('vi', {
  numeric: 'auto',
})

export function formatRelativeTimestamp(isoDate: string): string {
  const timestamp = Date.parse(isoDate)
  if (Number.isNaN(timestamp)) return 'không rõ'
  const diffSeconds = Math.round((timestamp - Date.now()) / 1000)
  const absSeconds = Math.abs(diffSeconds)
  if (absSeconds < 45) return 'vừa xong'
  if (absSeconds < 3600) {
    return relativeTimeFormat.format(Math.round(diffSeconds / 60), 'minute')
  }
  if (absSeconds < 86400) {
    return relativeTimeFormat.format(Math.round(diffSeconds / 3600), 'hour')
  }
  if (absSeconds < 86400 * 30) {
    return relativeTimeFormat.format(Math.round(diffSeconds / 86400), 'day')
  }
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(timestamp))
}

function buildOverview(): DashboardOverview {
  const allProjects = [...projectStore.list()].sort(
    (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
  )
  const activities = activityStore.list()

  const needsAttention = allProjects.filter(
    (project) => project.status === 'draft' || project.status === 'error',
  ).length
  const verifiedProjects = allProjects.filter(
    (project) => project.status === 'verified',
  ).length

  return {
    stats: {
      totalProjects: allProjects.length,
      needsAttention,
      verifiedProjects,
      recentActions: activities.length,
    },
    totalProjectCount: allProjects.length,
    projects: allProjects.slice(0, 6).map((project) => ({
      id: project.id,
      name: project.name,
      code: project.id.slice(0, 8).toUpperCase(),
      tags: project.tags,
      difficulty: project.difficulty,
      subtaskCount: project.subtaskCount,
      testCount: project.testCount,
      passedTests: project.status === 'verified' ? project.passedTests : 0,
      status: project.status,
      updatedAt: project.updatedAt,
      updatedLabel: formatRelativeTimestamp(project.updatedAt),
      project,
    })),
    activities,
  }
}

export const dashboardService = {
  getOverviewSync(): DashboardOverview {
    return buildOverview()
  },

  async getOverview(): Promise<DashboardOverview> {
    return buildOverview()
  },
}
