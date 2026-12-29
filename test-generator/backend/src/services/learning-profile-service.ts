import type {
  ImprovementStep,
  LearningProfile,
  LearningWeakness,
} from '../../../shared/src/learning-profile.js'
import type {
  LearningProfileRepository,
  SaveLearningProfileInput,
} from '../models/learning-profile-repository.js'

export type DebuggerSummaryIssue = {
  kind: string
  confidence: 'high' | 'medium' | 'low'
  explanation: string
}

export type DebuggerSummaryInput = {
  language: string
  kind: 'findings' | 'no-clear-findings' | 'unavailable'
  conclusion: string
  issues: DebuggerSummaryIssue[]
}

export type SynthesizedLearningProfile = {
  weaknesses: LearningWeakness[]
  improvementPlan: ImprovementStep[]
}

export type LearningProfileSynthesizer = (input: {
  previousProfile: LearningProfile | null
  language: string
  conclusion: string
  issues: DebuggerSummaryIssue[]
}) => Promise<SynthesizedLearningProfile>

export function createInMemoryLearningProfileRepository(): LearningProfileRepository {
  const store = new Map<string, LearningProfile>()
  return {
    async getByUserId(userId) {
      const existing = store.get(userId)
      if (!existing) return null
      return {
        ...existing,
        weaknesses: existing.weaknesses.map((w) => ({ ...w })),
        improvementPlan: existing.improvementPlan.map((step) => ({ ...step })),
      }
    },
    async upsert(input: SaveLearningProfileInput) {
      const record: LearningProfile = {
        userId: input.userId,
        weaknesses: input.weaknesses.map((w) => ({ ...w })),
        improvementPlan: input.improvementPlan.map((step) => ({ ...step })),
        analysisCount: input.analysisCount,
        updatedAt: input.updatedAt,
      }
      store.set(input.userId, record)
      return {
        ...record,
        weaknesses: record.weaknesses.map((w) => ({ ...w })),
        improvementPlan: record.improvementPlan.map((step) => ({ ...step })),
      }
    },
    async incrementAnalysisCount(userId, updatedAt) {
      const existing = store.get(userId)
      const record: LearningProfile = existing
        ? {
            ...existing,
            analysisCount: existing.analysisCount + 1,
            updatedAt,
          }
        : {
            userId,
            weaknesses: [],
            improvementPlan: [],
            analysisCount: 1,
            updatedAt,
          }
      store.set(userId, record)
      return {
        ...record,
        weaknesses: record.weaknesses.map((w) => ({ ...w })),
        improvementPlan: record.improvementPlan.map((step) => ({ ...step })),
      }
    },
    async deleteByUserId(userId) {
      store.delete(userId)
    },
  }
}

export type LearningProfileService = {
  getProfile(userId: string): Promise<LearningProfile | null>
  resetProfile(userId: string): Promise<void>
  recordDebuggerAnalysis(
    userId: string,
    summary: DebuggerSummaryInput,
  ): Promise<LearningProfile | null>
}

export function createLearningProfileService(
  repository: LearningProfileRepository,
  synthesize: LearningProfileSynthesizer,
  now: () => string = () => new Date().toISOString(),
): LearningProfileService {
  return {
    async getProfile(userId) {
      return repository.getByUserId(userId)
    },

    async resetProfile(userId) {
      await repository.deleteByUserId(userId)
    },

    async recordDebuggerAnalysis(userId, summary) {
      if (summary.kind === 'unavailable') return null

      const timestamp = now()
      const significantIssues =
        summary.kind === 'findings'
          ? summary.issues.filter(
              (issue) =>
                issue.confidence === 'high' || issue.confidence === 'medium',
            )
          : []

      // No clear findings or only low-confidence noise: bump analysisCount without calling AI
      if (significantIssues.length === 0) {
        return repository.incrementAnalysisCount(userId, timestamp)
      }

      const previousProfile = await repository.getByUserId(userId)
      const next = await synthesize({
        previousProfile,
        language: summary.language,
        conclusion: summary.conclusion,
        issues: significantIssues,
      })

      const latestProfile = await repository.getByUserId(userId)
      // Profile was deleted/reset while AI synthesis was running; do not resurrect it.
      if (previousProfile && !latestProfile) {
        return null
      }

      const concurrentUpdate =
        (previousProfile &&
          latestProfile &&
          (latestProfile.updatedAt !== previousProfile.updatedAt ||
            latestProfile.analysisCount !== previousProfile.analysisCount)) ||
        (!previousProfile && latestProfile !== null)

      if (concurrentUpdate && latestProfile) {
        const mergedWeaknesses = new Map<string, LearningWeakness>()
        for (const item of latestProfile.weaknesses) {
          mergedWeaknesses.set(item.kind, { ...item })
        }
        for (const item of next.weaknesses) {
          const existing = mergedWeaknesses.get(item.kind)
          if (existing) {
            mergedWeaknesses.set(item.kind, {
              ...item,
              count: Math.max(existing.count, item.count),
            })
          } else {
            mergedWeaknesses.set(item.kind, { ...item })
          }
        }
        return repository.upsert({
          userId,
          weaknesses: [...mergedWeaknesses.values()].slice(0, 6),
          improvementPlan: (next.improvementPlan.length > 0
            ? next.improvementPlan
            : latestProfile.improvementPlan
          ).slice(0, 5),
          analysisCount: latestProfile.analysisCount + 1,
          updatedAt: now(),
        })
      }

      return repository.upsert({
        userId,
        weaknesses: next.weaknesses.slice(0, 6),
        improvementPlan: next.improvementPlan.slice(0, 5),
        analysisCount: (previousProfile?.analysisCount ?? 0) + 1,
        updatedAt: timestamp,
      })
    },
  }
}
