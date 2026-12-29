import type {
  CreateProjectInput,
  Project,
  UpdateProjectInput,
} from '../../../shared/src/project.js'

export interface ProjectRepository {
  list(ownerId?: string): Promise<Project[]>
  findById(id: string, ownerId?: string): Promise<Project | null>
  create(input: CreateProjectInput, ownerId?: string): Promise<Project>
  update(id: string, input: UpdateProjectInput, ownerId?: string): Promise<Project | null>
  delete(id: string, ownerId?: string): Promise<boolean>
}
