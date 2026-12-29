import type {
  CreateProjectInput,
  Project,
  UpdateProjectInput,
} from '../../../shared/src/project.js'
import type { ProjectRepository } from '../models/project-repository.js'

export class ProjectNotFoundError extends Error {
  constructor() {
    super('Không tìm thấy dự án.')
    this.name = 'ProjectNotFoundError'
  }
}

export class InvalidProjectInputError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'InvalidProjectInputError'
  }
}

function normalizeInput<T extends CreateProjectInput | UpdateProjectInput>(
  input: T,
): T {
  const normalized = { ...input }

  if (typeof normalized.name === 'string') {
    normalized.name = normalized.name.trim()
    if (!normalized.name) {
      throw new InvalidProjectInputError('Tên dự án không được để trống.')
    }
  }

  if (normalized.tags) {
    normalized.tags = normalized.tags.map((tag) => tag.trim())
  }

  return normalized
}

export function createProjectService(repository: ProjectRepository) {
  return {
    list(ownerId?: string): Promise<Project[]> {
      return repository.list(ownerId)
    },

    async get(id: string, ownerId?: string): Promise<Project> {
      const project = await repository.findById(id, ownerId)
      if (!project) throw new ProjectNotFoundError()
      return project
    },

    create(input: CreateProjectInput, ownerId?: string): Promise<Project> {
      return repository.create(normalizeInput(input), ownerId)
    },

    async update(
      id: string,
      input: UpdateProjectInput,
      ownerId?: string,
    ): Promise<Project> {
      const project = await repository.update(id, normalizeInput(input), ownerId)
      if (!project) throw new ProjectNotFoundError()
      return project
    },

    async delete(id: string, ownerId?: string): Promise<void> {
      const deleted = await repository.delete(id, ownerId)
      if (!deleted) throw new ProjectNotFoundError()
    },
  }
}

export type ProjectService = ReturnType<typeof createProjectService>
