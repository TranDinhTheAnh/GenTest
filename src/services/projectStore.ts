import type {
  CreateProjectInput,
  Project,
  UpdateProjectInput,
} from '../../test-generator/shared/src/project'
import { notifyWorkspaceUpdated } from './activityStore'

const STORAGE_KEY = 'testgen-projects'

function generateProjectId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID()
    }
  } catch {
    // Fallback for non-HTTPS LAN origins where randomUUID may be unavailable.
  }
  return `proj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function isValidProject(value: unknown): value is Project {
  if (!value || typeof value !== 'object') return false
  const item = value as Partial<Project>
  return (
    typeof item.id === 'string' &&
    typeof item.name === 'string' &&
    Array.isArray(item.tags) &&
    item.tags.every((tag) => typeof tag === 'string') &&
    typeof item.difficulty === 'string' &&
    typeof item.subtaskCount === 'number' &&
    Number.isFinite(item.subtaskCount) &&
    typeof item.testCount === 'number' &&
    Number.isFinite(item.testCount) &&
    typeof item.status === 'string' &&
    typeof item.updatedAt === 'string'
  )
}

function readRawProjects(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

export const projectStore = {
  list(): Project[] {
    try {
      const value = readRawProjects()
      if (!value) return []
      const parsed: unknown = JSON.parse(value)
      if (!Array.isArray(parsed)) return []
      return parsed.filter(isValidProject)
    } catch {
      return []
    }
  },

  get(id: string): Project {
    const project = this.list().find((item) => item.id === id)
    if (!project) throw new Error('Không tìm thấy dự án.')
    return project
  },

  create(input: CreateProjectInput): Project {
    const project: Project = {
      id: generateProjectId(),
      name: input.name,
      tags: input.tags,
      difficulty: input.difficulty,
      subtaskCount: 0,
      testCount: 0,
      status: 'draft',
      updatedAt: new Date().toISOString(),
    }
    this.save([project, ...this.list()])
    return project
  },

  update(id: string, input: UpdateProjectInput): Project {
    let updated: Project | undefined
    const projects = this.list().map((project) => {
      if (project.id !== id) return project
      updated = {
        ...project,
        ...input,
        updatedAt: new Date().toISOString(),
      } as Project
      return updated
    })
    if (!updated) throw new Error('Không tìm thấy dự án.')
    this.save(projects)
    return updated
  },

  duplicate(id: string): Project {
    const source = this.get(id)
    return this.create({
      name: `${source.name} (bản sao)`,
      tags: source.tags,
      difficulty: source.difficulty,
    })
  },

  delete(id: string): void {
    const projects = this.list()
    if (!projects.some((project) => project.id === id)) {
      throw new Error('Không tìm thấy dự án.')
    }
    this.save(projects.filter((project) => project.id !== id))
  },

  save(projects: Project[]): boolean {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(projects))
      notifyWorkspaceUpdated()
      return true
    } catch {
      return false
    }
  },
}
