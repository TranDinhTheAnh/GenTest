export type ProjectDifficulty = 'easy' | 'medium' | 'hard' | 'very-hard'

export type ProjectStatus = 'draft' | 'running' | 'verified' | 'error'

type ProjectBase = {
  id: string
  name: string
  tags: string[]
  difficulty: ProjectDifficulty
  subtaskCount: number
  testCount: number
  updatedAt: string
}

export type Project = ProjectBase &
  (
    | { status: 'draft' }
    | {
        status: 'running'
        progress: { current: number; total: number; stage: string }
      }
    | { status: 'verified'; passedTests: number }
    | { status: 'error'; errorSummary: string }
  )

export type CreateProjectInput = {
  name: string
  difficulty: ProjectDifficulty
  tags: string[]
}

export type UpdateProjectInput = Partial<CreateProjectInput>
