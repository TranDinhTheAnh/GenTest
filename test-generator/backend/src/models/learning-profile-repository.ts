import type {
  ImprovementStep,
  LearningProfile,
  LearningWeakness,
} from '../../../shared/src/learning-profile.js'

export type SaveLearningProfileInput = {
  userId: string
  weaknesses: LearningWeakness[]
  improvementPlan: ImprovementStep[]
  analysisCount: number
  updatedAt: string
}

export interface LearningProfileRepository {
  getByUserId(userId: string): Promise<LearningProfile | null>
  upsert(input: SaveLearningProfileInput): Promise<LearningProfile>
  incrementAnalysisCount(userId: string, updatedAt: string): Promise<LearningProfile>
  deleteByUserId(userId: string): Promise<void>
}
