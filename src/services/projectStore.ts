import type {
  CreateProjectInput,
  Project,
  UpdateProjectInput,
} from '../../test-generator/shared/src/project'
import { authService } from './authService'
import { notifyWorkspaceUpdated } from './activityStore'

function storageKey(userId: string) {
  return `testgen-projects-${userId}`
}

export const projectStore = {
  list(): Project[] {
    const user = authService.getSession()
    if (!user) return []
    try {
      const value = localStorage.getItem(storageKey(user.id))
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
    const user = authService.getSession()
    if (!user) throw new Error('Bạn cần đăng nhập để tạo dự án.')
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
    const user = authService.getSession()
    if (!user) throw new Error('Bạn cần đăng nhập để lưu dự án.')
    localStorage.setItem(storageKey(user.id), JSON.stringify(projects))
    notifyWorkspaceUpdated()
  },
}
