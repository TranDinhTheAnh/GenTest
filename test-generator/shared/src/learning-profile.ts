export const LEARNING_ISSUE_KINDS = [
  'Sai thuật toán',
  'Sai cài đặt',
  'Tràn số',
  'Chỉ số mảng',
  'Chưa khởi tạo',
  'Quá thời gian (TLE)',
  'Quá bộ nhớ (MLE)',
  'Sai định dạng vào/ra',
] as const

export type LearningIssueKind = (typeof LEARNING_ISSUE_KINDS)[number]

export type LearningSeverity = 'low' | 'medium' | 'high'

export interface LearningWeakness {
  kind: LearningIssueKind
  description: string
  severity: LearningSeverity
  count: number
  improving?: boolean
}

export interface ImprovementStep {
  title: string
  action: string
  relatedKind: LearningIssueKind
}

export interface LearningProfile {
  userId: string
  weaknesses: LearningWeakness[]
  improvementPlan: ImprovementStep[]
  analysisCount: number
  updatedAt: string
}
