import type {
  CreateProjectInput,
  Project,
  UpdateProjectInput,
} from '../../../shared/src/project.js'

export interface ProjectRepository {
  list(): Promise<Project[]>
  findById(id: string): Promise<Project | null>
  create(input: CreateProjectInput): Promise<Project>
  update(id: string, input: UpdateProjectInput): Promise<Project | null>
  delete(id: string): Promise<boolean>
}
