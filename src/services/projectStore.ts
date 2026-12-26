import type {
  CreateProjectInput,
  Project,
  UpdateProjectInput,
} from '../../test-generator/shared/src/project'
import { notifyWorkspaceUpdated } from './activityStore'

const STORAGE_KEY = 'testgen-projects'
const LEGACY_PREFIX = 'testgen-projects-'
const LEGACY_SESSION_KEY = 'testgen-auth-session'

function readLegacyArray(key: string): string | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? raw : null
  } catch {
    return null
  }
}

function readRawProjects(): string | null {
  try {
    const current = localStorage.getItem(STORAGE_KEY)
    if (current !== null) return current

    const candidates: string[] = []
    try {
      const sessionRaw = localStorage.getItem(LEGACY_SESSION_KEY)
      if (sessionRaw) {
        const session = JSON.parse(sessionRaw) as { id?: unknown }
        if (typeof session.id === 'string' && session.id) {
          candidates.push(`${LEGACY_PREFIX}${session.id}`)
        }
      }
    } catch {
      // Bỏ qua nếu dữ liệu session cũ không hợp lệ.
    }

    candidates.push(`${LEGACY_PREFIX}local-guest`)
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i)
      if (key && key.startsWith(LEGACY_PREFIX) && !candidates.includes(key)) {
        candidates.push(key)
      }
    }

    let firstValid: string | null = null
    for (const key of candidates) {
      const raw = readLegacyArray(key)
      if (!raw) continue
      if (firstValid === null) firstValid = raw
      const parsed = JSON.parse(raw) as unknown[]
      if (parsed.length > 0) {
        localStorage.setItem(STORAGE_KEY, raw)
        return raw
      }
    }

    if (firstValid !== null) {
      localStorage.setItem(STORAGE_KEY, firstValid)
      return firstValid
    }
    return null
  } catch {
    return null
  }
}

export const projectStore = {
  list(): Project[] {
    try {
      const value = readRawProjects()
      return value ? (JSON.parse(value) as Project[]) : []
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
      id: crypto.randomUUID(),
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

  save(projects: Project[]) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(projects))
    notifyWorkspaceUpdated()
  },
}
